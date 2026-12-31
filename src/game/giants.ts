// 広い道に出る巨体。胴の当たり、踏み入れられる道幅、攻撃時に突き出す弱点は別々に扱う。
import { across } from './return-path';
import { aroundCorner } from './ground-route';
import type { Game } from './game';
import type { Foe, Hit, Wound } from './types';
import { type Zone, FREE as FREE_, WATERY as WATERY_ } from '../world/zone';
import { CELL as CELL_, GRID_W as GRID_W_, WORLD_W, WORLD_H } from './constants';
import { arc, circle, foeStrike, inShape, line, ring, type Shape } from './combat';
import { face, pose, type FoeDef, type Script } from './foes';
import { hypot } from '../core/math';
import { angleIndex, ANGLE_STEPS } from '../core/facing';
import { gripFrame, hasCenser } from '../core/censer';
import { GIANT_SIZE, harrowRig, keelRig, kilnRig, prisonerRig } from '../core/colossi';
import { contactFrame } from '../core/ticks';

const CELL = CELL_, GRID_W = GRID_W_, FREE = FREE_, WATERY = WATERY_;

interface Giant {
  step: number;
  width: number;
  height: number;
  weak: number;
  rig: (pose: string, frame: number) => { clasp: [number, number, number] };
}
export const GIANTS: Readonly<Record<string, Giant>> = {
  harrow: { step: 51, width: 14, height: 97, weak: 9, rig: harrowRig },
  keel: { step: 68, width: 18, height: 79, weak: 12, rig: keelRig },
  kiln: { step: 62, width: 17, height: 102, weak: 11, rig: kilnRig },
  shrinebearer: { step: 54, width: 13, height: 119, weak: 9, rig: prisonerRig },
};

function place(f: Pick<Foe, 'x' | 'y' | 'heading'>, ahead: number, side: number) {
  const c = Math.cos(f.heading), s = Math.sin(f.heading);
  return { x: f.x + ahead * c - side * s, y: f.y + ahead * s + side * c };
}

// 関節の当たりと画面の姿は同じ一歩、同じ手の動きから取る。カメラを回しても当たる場所は変えない。
export function giantPose(f: Foe) {
  if (f.state === 'stagger') return { name: 'stagger', frame: Math.min(1, Math.floor(f.poseT * 6)) };
  if (f.state !== 'act' || f.pose === 'idle' || f.pose === 'walk') {
    return f.moving ? { name: 'walk', frame: Math.floor(f.walk * 4) % 4 } : { name: 'idle', frame: 0 };
  }
  if (f.kind === 'keel' && f.pose === 'run') {
    const phase = contactFrame(f, 4);
    const frame = phase > 1 ? 3 + phase : f.poseT < 0.2 ? 0 : 1 + Math.floor(f.walk * 4) % 4;
    return { name: 'run', frame };
  }
  const name = f.pose;
  const frame = hasCenser(name) ? gripFrame(name, f.poseT - f.poseHit) : contactFrame(f, 4);
  return { name, frame };
}

export function joint(f: Foe) {
  const { name, frame } = giantPose(f);
  const def = GIANTS[f.kind], [u, v, h] = def.rig(name, frame).clasp;
  const turn = angleIndex(f.heading) * (Math.PI * 2 / ANGLE_STEPS) - Math.PI / 2;
  const c = Math.cos(turn) * GIANT_SIZE, s = Math.sin(turn) * GIANT_SIZE;
  const out = !f.loosed && (f.cds.expose > 0 || f.state === 'stagger');
  return { x: f.x + u*c - v*s, y: f.y + u*s + v*c, z: f.z + h*GIANT_SIZE, r: def.weak + (out ? 5 : 0) };
}

/** 先に当たるのが継ぎ目か胴か。広い薙ぎでも向こう側の継ぎ目までは狙えない。 */
export function jointFaces(f: Foe, p: { x: number; y: number }, fx: number, fy: number): boolean {
  return (p.x - f.x) * (fx - f.x) + (p.y - f.y) * (fy - f.y) >= -2 || f.state === 'stagger';
}

export function openJoint(g: Game, f: Foe, h: Hit, p = joint(f)): Hit {
  // 跡は体の一部として当たる。外れた金具を繰り返し弱点にできない。
  if (f.loosed) return { ...h, impact: p };
  if (!(f.cds.clink > 0)) {
    g.fx({ k: 'joint', x: p.x, y: p.y, z: p.z, text: f.kind, a: f.heading });
    f.cds.clink = 0.16;
  }
  return { ...h, joint: f.id, impact: p, dmg: h.dmg * (f.cds.expose > 0 ? 1.7 : 1.28), poise: (h.poise ?? 0) * 1.7 + 7, bypass: true };
}

/** 荷を支えたままでは、小さな連打で踏ん張った足を浮かせにくい。
 * 体を投げ出した直後は誰でも崩せる。鎧砕きで早く開ける手もある。 */
export function braced(f: Foe): boolean {
  return !!f.giant && !f.loosed && f.state !== 'stagger' && !(f.cds.expose > 0 || f.cds.shatter > 0);
}

export function shell(f: Foe, h: Hit, dir: number): number {
  // 正面からも輪を狙える船と違い、炉の通風口は背へ回った褒美。
  if (h.joint === f.id) return f.kind === 'kiln' ? 1 : 0.76;
  if (h.bypass) return 0.84;
  const rear = Math.cos(dir - f.heading) > 0.4;
  if (f.kind === 'harrow' && h.type === 'fire') return 0.92;
  if (f.kind === 'shrinebearer' && rear) return 0.85;
  return rear ? 0.67 : 0.48;
}

// 船底だけ深い水に踏み入れる。外周の数点だけでは、斜めの角や一本の杭を
// 脚の間に挟んだまま通れてしまう。足場の円と重なるマスを内側まで調べる。
export function foothold(z: Zone, kind: string, x: number, y: number, margin = 0): boolean {
  const w = GIANTS[kind].width + margin;
  if (x - w < CELL || y - w < CELL || x + w >= WORLD_W - CELL || y + w >= WORLD_H - CELL) return false;
  const sx = Math.floor((x-w)/CELL), ex = Math.ceil((x+w)/CELL);
  const sy = Math.floor((y-w)/CELL), ey = Math.ceil((y+w)/CELL);
  const nav = z.nav;
  for (let row = sy; row < ey; row++) {
    const offset = row * GRID_W;
    for (let col = sx; col < ex; col++) {
      const tile = nav[offset+col];
      if (tile === FREE || tile === WATERY && kind === 'keel') continue;
      const dx = Math.max(0, col*CELL-x, x-(col+1)*CELL);
      const dy = Math.max(0, row*CELL-y, y-(row+1)*CELL);
      if (dx * dx + dy * dy < w * w) return false;
    }
  }
  return true;
}

/** 立てても出られない岩の隙間を避ける。街道が途切れる時は同じ広場で最も歩ける所を選ぶ。
 * 大群の出発点は橋の中央や、プレイヤーが囲った道。最初の壁を壊すのも役目なので動かさない。 */
export function standingRoom(z: Zone, kind: string, x: number, y: number, road = false) {
  const reach = GIANTS[kind].step * 2;
  let best: { x: number; y: number } | null = null, most = 0;
  for (let r = 0; r <= 128; r += 16) {
    for (let i = 0; i < (r ? 16 : 1); i++) {
      const a = i * Math.PI / 8 + r * 0.017, u = x + r * Math.cos(a), v = y + r * Math.sin(a);
      if (!z.fits(u, v, 7) || !foothold(z, kind, u, v) || !z.sees(x, y, u, v)) continue;
      if (!road) return { x: u, y: v };
      for (let j = 0; j < 16; j++) {
        const dx = Math.cos(j * Math.PI/8), dy = Math.sin(j * Math.PI/8);
        let d = 4;
        while (d <= reach && foothold(z, kind, u + d*dx, v + d*dy)) d += 4;
        if (d > reach) return { x: u, y: v };
        if (d > most) { best = { x: u, y: v }; most = d; }
      }
    }
  }
  return best;
}

// 曲がり角を見通せず人の道へ大回りする時、足先に合わせ、腰の向きは少し遅れて変える。
export function crossing(g: Game, f: Foe, target: { x: number; y: number }, sees: boolean, free: boolean): { x: number; y: number } | false | null {
  const z = g.zone;
  const dx = target.x - f.x, dy = target.y - f.y;
  if (sees) {
    const d = Math.max(1, hypot(dx, dy)), k = Math.min(1, 36 / d);
    if (foothold(z, f.kind, f.x + dx*k, f.y + dy*k) &&
        foothold(z, f.kind, f.x + dx*k/2, f.y + dy*k/2) && foothold(z, f.kind, f.x + dx*k/6, f.y + dy*k/6)) {
      if (!f.crossing) return false;
      // 迂回する前に相手が岸を渡った時、曲がり角へ背を向けたまま追わない。
      let step = 6;
      for (; step < d - 54; step += 4) if (!foothold(z, f.kind, f.x + dx*step/d, f.y + dy*step/d, 0.8)) break;
      if (step >= d - 54) {
        f.crossing = undefined;
        return false;
      }
    }
  }
  const fits = (x: number, y: number) => foothold(z, f.kind, x, y);
  const roomy = (x: number, y: number) => foothold(z, f.kind, x, y, 0.8);
  // 岸へ辿れるなら、山を一周して殴りに行く前に、岸から届く技を構える。
  // 網には踏み込む場所が要るので、ここでは杭を越えない顎の間合いを選ぶ。
  let reach = 65;
  if (free && f.delays.recover <= 0) {
    for (const m of f.def.moves) if ((f.delays.get(m.id) ?? 0) <= 0 && !(f.loosed && (m.id === 'net' || m.id === 'harvest'))) {
      reach = Math.max(reach, m.id === 'net' ? 98 : m.id === 'swinging' ? 130 : m.max);
    }
  }
  return across(z, f, target, fits, roomy, GIANTS[f.kind].width > 2 * CELL ? CELL / 2 : 0, reach);
}

export function stride(g: Game, f: Foe, dir: number, x: number, y: number, siege: boolean) {
  const flow = f.kind === 'keel' ? undefined : siege ? g.hordeFlow : g.heroFlow;
  return aroundCorner(g.zone, f, dir, x, y, (u, v) => foothold(g.zone, f.kind, u, v), flow);
}

export function tread(g: Game, f: Foe, dx: number, dy: number): void {
  const z = g.zone, ox = f.x, oy = f.y;
  if (foothold(z, f.kind, ox + dx, oy + dy)) { f.x += dx; f.y += dy; return; }
  // 弾かれた勢いで障害物の裏へ回らない。歩行時だけ、肩が抜けるまで片側に寄る。
  if (f.state !== 'chase' || Math.abs(f.vx) + Math.abs(f.vy) > 2) return;
  const d = hypot(dx, dy), dir = Math.atan2(dy, dx);
  const side = f.cds.skirtL > 0 ? -1 : 1;
  for (const turn of [0.66, 1.18, 1.58, -0.84, -1.58]) {
    const a = dir + turn * side, u = Math.cos(a), v = Math.sin(a);
    if (!foothold(z, f.kind, ox + u * d, oy + v * d) || !foothold(z, f.kind, ox + u * 4, oy + v * 4)) continue;
    f.x += u * d; f.y += v * d;
    if (turn * side < 0) f.cds.skirtL = 0.55;
    return;
  }
}

export function footfall(g: Game, f: Foe, before: number): void {
  // 膝が伸び、前足が下りた絵で鳴らす。
  const step = Math.floor(f.walk * 2 - 0.5);
  if (step === Math.floor(before * 2 - 0.5)) return;
  const p = place(f, 6, step % 2 === 0 ? 11 : -11);
  g.fx({ k: 'footfall', ...p, text: f.kind, a: f.heading, r: GIANTS[f.kind].width });
  g.breakPots(circle(p.x, p.y, 13));
}

function impact(g: Game, f: Foe, s: Shape, dmg: number, type: Wound, push: number, k: string, heavy = true) {
  g.breakPots(s);
  g.fx({ k, x: s.x, y: s.y, a: s.dir, n: s.w, r: s.r, type, text: f.kind });
  const incoming = s.shape === 'ring' || s.shape === 'arc'
    ? Math.atan2(s.y - g.hero.y, s.x - g.hero.x)
    : f.heading + Math.PI;
  return foeStrike(g, f, s, dmg, type, { push, heavy, walls: 1.55, incoming });
}

/** 刈り手の柄は懐を素通りする。刃を巻き終えるまで、膝の縄が弛む。 */
function* reap(g: Game, f: Foe): Script {
  face(g, f);
  const s = ring(f.x, f.y, 106, 41);
  pose(f, 'sweep', 2.2, 1.05);
  g.tell(f, s, 1.05, false, false, 'blood');
  yield 1.05;
  impact(g, f, s, 26, 'cut', 290, 'sickle');
  f.cds.expose = 1;
  yield 1.15;
}

const JAW = 59, BITE = 44;

function slipway(z: Zone, f: Foe, range: number, dir: number): number {
  if (range < 154 || f.root > 0) return 0;
  const reach = Math.min(124, range - 65), dx = Math.cos(dir), dy = Math.sin(dir);
  let run = 0;
  for (let d = 3; d <= reach; d += 3) {
    if (!foothold(z, f.kind, f.x + d * dx, f.y + d * dy)) break;
    run = d;
  }
  return run;
}

// 網を一度見せた後、迂回するたびに同じ杭へ引き返して踏み込み直さない。
// 綱の予兆が出てから相手が動いた時や壁が置かれた時は、そのまま空振りする。
function canCast(g: Game, f: Foe): boolean {
  if (f.loosed) return false;
  if (!f.crossing || f.horde || f.tgt !== g.hero || f.delays.get('net') === undefined) return true;
  const h = g.hero, dx = h.x - f.x, dy = h.y - f.y, range = hypot(dx, dy);
  return range <= JAW + BITE + h.r + slipway(g.zone, f, range, Math.atan2(dy, dx));
}

/** 船の両脇から網の綱を曳き、中央の顎へ引き寄せる。綱の間なら最初の一打は来ない。 */
function* nets(g: Game, f: Foe): Script {
  const dir = face(g, f);
  const prey = g.targetOf(f);
  const range = hypot(prey.x - f.x, prey.y - f.y);
  const ropes = [-1, 1].map((sign) => {
    const p = place(f, 14, sign * 24);
    return line(p.x, p.y, dir + sign * 0.18, 176, 17);
  });
  pose(f, 'chain', 1.3, 0.84);
  for (const s of ropes) g.tell(f, s, 0.84, false, false, 'rope');
  yield 0.84;
  for (const s of ropes) {
    const h = g.hero;
    const toward = Math.atan2(f.y - h.y, f.x - h.x);
    foeStrike(g, f, s, 12, 'cut', { push: -630, slow: 0.55, incoming: toward });
    g.fx({ k: 'towline', x: s.x, y: s.y, a: s.dir, r: s.r });
  }
  yield 0.25;
  // 遠くの獲物には、綱を張った向きへ船底を滑らせる。正面の間合いを保てば顎だけが空を噛む。
  const run = slipway(g.zone, f, range, f.heading);
  const p = place(f, run + JAW, 0), bite = circle(p.x, p.y, BITE);
  pose(f, run > 0 ? 'run' : 'grab', 1.64, 0.68);
  g.tell(f, bite, 0.68, false, false, 'water');
  if (run > 0) {
    // 追ってきた道はここで終わる。踏み込み前の角に向けて後退しない。
    f.detour = f.crossing = undefined;
    // 沼の杭や後から置かれた壁で止まる。止めた顎を予兆の先に飛ばさない。
    yield 0.2;
    // 一歩の途中も杭と水際を確かめる。俊足で一度に三つ進む時も合計は10px未満。
    const steps = 60;
    let last = 0;
    for (let i = 1; i <= steps; i++) {
      yield 0.48 / steps;
      const next = run * (1 - Math.cos(i * Math.PI / steps)) / 2;
      const step = next - last; last = next;
      if (f.root > 0) continue;
      const q = place(f, step, 0);
      if (!foothold(g.zone, f.kind, q.x, q.y)) continue;
      const was = f.walk;
      f.x = q.x; f.y = q.y; f.walk += step / GIANTS.keel.step;
      footfall(g, f, was);
    }
  } else yield 0.68;
  if (hypot(bite.x - f.x, bite.y - f.y) <= 76) impact(g, f, bite, 28, 'pierce', 250, 'splash');
  else g.fx({ k: 'footfall', ...place(f, 25, 0), text: f.kind, a: dir, r: 18 });
  f.cds.expose = 0.96;
  yield 0.96;
}

function* crush(g: Game, f: Foe): Script {
  const dir = face(g, f);
  // 二つの拳の間は安全。拳の跡はほんの少し遅れて燃える。
  for (const sign of [-1, 1]) {
    if (sign > 0) yield 0.16;
    const fist = place(f, 62, 42 * sign), lane = line(fist.x, fist.y, dir, 126, 20);
    pose(f, sign < 0 ? 'chop' : 'bash', 1, sign < 0 ? 0.9 : 0.56);
    const t = sign < 0 ? 0.9 : 0.56;
    g.tell(f, lane, t, false, false, 'crack');
    yield t;
    impact(g, f, lane, 26, 'blunt', 260, 'kilnstrike');
    if (!f.loosed) g.foePatch('fire', fist.x, fist.y, 25, 3.5, 5 * f.dmgK, f.id);
  }
  if (f.loosed) { yield 0.7; return; }
  // 通風口を開けて息を継ぐ。中央に留まると炉から炎を浴びるが、ここで崩せば止まる。
  const p = place(f, 30, 0), vent = line(p.x, p.y, dir, 180, 24);
  f.cds.expose = 1.3;
  pose(f, 'spill', 1.96, 1.04);
  g.tell(f, vent, 1.04, false, false, 'ember');
  g.fx({ k: 'inhale', x: p.x, y: p.y, a: dir });
  yield 1.04;
  if (!f.loosed) impact(g, f, vent, 21, 'fire', 210, 'bellows', false);
  yield 0.92;
}

// 前と脇の距離。予兆、判定、両手で引き回す香炉の軌道を同じ端点から取る。
export const CENSER = {
  heave: { ahead: 55, side: -85, length: 170, width: 21, turn: Math.PI / 2 },
  trail: { ahead: 130, side: 85, length: 190, width: 23, turn: -Math.PI / 2 },
  kneel: { ahead: 90, side: 0, length: 108, width: 19, turn: Math.PI },
} as const;

function censerLine(f: NonNullable<Foe['censer']>, pose: keyof typeof CENSER) {
  const q = CENSER[pose], p = place(f, q.ahead, q.side);
  return line(p.x, p.y, f.heading + q.turn, q.length, q.width);
}

function* pendulum(g: Game, f: Foe): Script {
  face(g, f);
  const from = f.censer = { x: f.x, y: f.y, heading: f.heading };
  pose(f, 'heave', 2.8, 1.08);
  const s = censerLine(from, 'heave');
  g.tell(f, s, 1.08, false, false, 'chain');
  yield 1.08;
  impact(g, f, s, 30, 'blunt', 310, 'censer');
  if (f.loosed) { yield 0.89; return; }
  // 大きく振り切った後は進行方向を横切って戻る。振り子の反対側に立つか、背面へ。
  const t = censerLine(from, 'trail');
  g.tell(f, t, 0.72, false, false, 'ember');
  pose(f, 'trail', 1.95, 0.72);
  yield 0.72;
  impact(g, f, t, 24, 'fire', 140, 'censer', false);
  f.cds.expose = 1.24;
  yield 1.24;
}

export function greatFoes(): Record<string, FoeDef> {
  return {
    harrow: { name: '麦刈りの巨人', hp: 230, dmg: 20, speed: 49, r: 21, poise: 94, sound: 'wood', near: 32, ai: 'melee', walls: 'break', weak: { fire: 0.32, cut: 0.12 }, xp: 3, moves: [
      { id: 'harvest', min: 25, max: 105, cd: 3.1, when: (_g,f) => !f.loosed, run: reap },
      { id: 'trample', min: 0, max: 45, cd: 2.8, *run(g, f) {
        const p = place(f, 14, -10), s = circle(p.x, p.y, 34);
        pose(f, 'stomp', 1.3, 0.72);
        g.tell(f, s, 0.72); yield 0.72;
        impact(g, f, s, 18, 'blunt', 220, 'stomp', false);
        f.cds.expose = 0.58;
        yield 0.58;
      } },
      { id: 'furrow', min: 103, max: 226, cd: 6.4, *run(g, f) {
        const a = face(g, f);
        pose(f, 'chop', 2.3, 0.96);
        // 地中に入った根は刈り手から離れる。構えた時に塞がれていた先へは後で伸ばさない。
        const path: Shape[] = [];
        for (let i = 0; i < 4; i++) {
          const p = place(f, 42 + i * 52, 0), s = circle(p.x, p.y, 29);
          if (g.zone.blocksShot(p.x, p.y)) break;
          path.push(s);
          g.tell(f, s, 0.96 + i * 0.17, false, false, 'root');
        }
        yield 0.96;
        let hit = false;
        for (const s of path) {
          if (g.zone.blocksShot(s.x, s.y)) break;
          g.breakPots(s);
          const got = foeStrike(g, f, s, 19, 'pierce', { push: 170, spare: hit, incoming: a + Math.PI });
          if (got && inShape(s, g.hero.x, g.hero.y, g.hero.r)) hit = true;
          g.fx({ k: 'roots', x: s.x, y: s.y, r: s.r });
          yield 0.17;
        }
        f.cds.expose = 0.68;
        yield 0.68;
      } },
    ] },
    keel: { name: '沼を歩く難破船', hp: 284, dmg: 21, speed: 57, r: 27, poise: 116, sound: 'wood', near: 48, ai: 'melee', weak: { fire: 0.22, pierce: 0.2 }, xp: 3.4, moves: [
      { id: 'net', min: 12, max: 206, cd: 4, when: canCast, run: nets },
      { id: 'hull', min: 0, max: 66, cd: 3.1, *run(g, f) {
        // 頭を潜らせ、尾部を相手に向けて水を打つ。
        const a = face(g, f);
        const s = arc(f.x, f.y, a, 96, Math.PI * 1.35);
        pose(f, 'rear', 1.84, 0.88);
        g.tell(f, s, 0.88, false, false, 'water');
        for (let i = 1; i <= 24; i++) {
          yield 0.03;
          f.heading = a + Math.PI * (0.5 - 0.5 * Math.cos(i * Math.PI / 24));
        }
        yield 0.16;
        impact(g, f, s, 25, 'blunt', 270, 'splash');
        f.cds.expose = 0.96;
        yield 0.96;
      } },
    ] },
    kiln: { name: '歩く熔鉱炉', hp: 310, dmg: 24, speed: 42, r: 27, poise: 138, sound: 'metal', near: 36, ai: 'melee', walls: 'break', weak: { blunt: 0.28, fire: -0.4 }, xp: 3.6, moves: [
      { id: 'hammer', min: 46, max: 186, cd: 4.6, run: crush },
      { id: 'slag', min: 0, max: 57, cd: 3, *run(g, f) {
        const s = arc(f.x, f.y, face(g, f), 88, 3.65);
        pose(f, 'spill', 1.98, 0.94);
        g.tell(f, s, 0.94, false, false, f.loosed ? 'crack' : 'ember'); yield 0.94;
        if (f.loosed) impact(g, f, s, 18, 'blunt', 195, 'stomp');
        else impact(g, f, s, 25, 'fire', 140, 'blast', false);
        f.cds.expose = 1;
        yield 1.04;
      } },
    ] },
    shrinebearer: { name: '聖遺物を負う囚人', hp: 348, dmg: 26, speed: 45, r: 23, poise: 129, sound: 'armor', near: 40, ai: 'melee', walls: 'break', weak: { taint: 0.26, cut: -0.18 }, xp: 4, moves: [
      { id: 'swinging', min: 26, max: 152, cd: 4, run: pendulum },
      { id: 'vigil', min: 0, max: 68, cd: 2.8, *run(g, f) {
        // 跪いて地に香炉を置く。近づくと身を守るために香炉を引くので、後ろに抜ければ火の道だけが残る。
        face(g, f);
        f.censer = { x: f.x, y: f.y, heading: f.heading };
        const s = censerLine(f.censer, 'kneel');
        pose(f, 'kneel', 2, 0.9);
        g.tell(f, s, 0.9, false, false, 'ember'); yield 0.9;
        impact(g, f, s, 20, 'holy', -160, 'censer', false);
        if (!f.loosed) g.foePatch('fire', s.x, s.y, 24, 4, 5 * f.dmgK, f.id);
        f.cds.expose = 1;
        yield 1.1;
      } },
    ] },
  };
}
