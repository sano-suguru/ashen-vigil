// 広い道に出る巨体。胴の当たり、踏み入れられる道幅、攻撃時に突き出す弱点は別々に扱う。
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
  const name = f.pose;
  const frame = hasCenser(name) ? gripFrame(name, f.poseT - f.poseHit) : contactFrame(f, 4);
  return { name, frame };
}

export function joint(f: Foe) {
  const { name, frame } = giantPose(f);
  const def = GIANTS[f.kind], [u, v, h] = def.rig(name, frame).clasp;
  const turn = angleIndex(f.heading) * (Math.PI * 2 / ANGLE_STEPS) - Math.PI / 2;
  const c = Math.cos(turn) * GIANT_SIZE, s = Math.sin(turn) * GIANT_SIZE;
  const out = f.cds.expose > 0 || f.state === 'stagger';
  return { x: f.x + u*c - v*s, y: f.y + u*s + v*c, z: f.z + h*GIANT_SIZE, r: def.weak + (out ? 5 : 0) };
}

/** 先に当たるのが継ぎ目か胴か。広い薙ぎでも向こう側の継ぎ目までは狙えない。 */
export function jointFaces(f: Foe, p: { x: number; y: number }, fx: number, fy: number): boolean {
  return (p.x - f.x) * (fx - f.x) + (p.y - f.y) * (fy - f.y) >= -2 || f.state === 'stagger';
}

export function openJoint(g: Game, f: Foe, h: Hit, p = joint(f)): Hit {
  if (!(f.cds.clink > 0)) {
    g.fx({ k: 'joint', x: p.x, y: p.y, z: p.z, text: f.kind, a: f.heading });
    f.cds.clink = 0.16;
  }
  return { ...h, impact: p, dmg: h.dmg * (f.cds.expose > 0 ? 1.7 : 1.28), poise: (h.poise ?? 0) * 1.7 + 7, bypass: true };
}

// 船底だけ深い水に踏み入れる。外周の数点だけでは、斜めの角や一本の杭を
// 脚の間に挟んだまま通れてしまう。足場の円と重なるマスを内側まで調べる。
export function foothold(z: Zone, kind: string, x: number, y: number): boolean {
  const w = GIANTS[kind].width;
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

/** 立てる狭い隙間へ強引に押し込まず、同じ広場で足場の続く所を選ぶ。 */
export function standingRoom(z: Zone, kind: string, x: number, y: number) {
  for (let r = 0; r <= 136; r += 16) {
    for (let i = 0; i < (r ? 16 : 1); i++) {
      const a = i * Math.PI / 8 + r * 0.017, u = x + r * Math.cos(a), v = y + r * Math.sin(a);
      if (z.fits(u, v, 7) && foothold(z, kind, u, v) && z.sees(x, y, u, v)) return { x: u, y: v };
    }
  }
  return null;
}

// 人の道を下れる間は共通の距離地図を使う。肩が引っかかる角だけ、足場を確かめて少し先まで引き直す。
// ひとつの壁が壊れるたびに重い全域の地図を体幅ごとに作る必要はない。
const SIDE = 39, START = (SIDE * SIDE - 1) / 2;
const STEPS = [1, -1, SIDE, -SIDE, SIDE + 1, SIDE - 1, -SIDE + 1, -SIDE - 1];
type Step = { x: number; y: number };

function pass(z: Zone, kind: string, x: number, y: number, q: Step) {
  const n = Math.ceil(Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) / 5);
  for (let i = 1; i <= n; i++) if (!foothold(z, kind, x + (q.x - x) * i / n, y + (q.y - y) * i / n)) return false;
  return true;
}

function corner(g: Game, f: Foe, tx: number, ty: number, siege: boolean) {
  const z = g.zone, flow = siege ? g.hordeFlow : g.heroFlow;
  const queue = new Int16Array(SIDE * SIDE), from = new Int16Array(queue.length).fill(-1);
  let head = 0, end = 1;
  queue[0] = START; from[START] = START;
  const ox = f.x - (START % SIDE) * CELL, oy = f.y - Math.floor(START / SIDE) * CELL;
  // 船底は橋に回らず、渡れる川ならまっすぐ下る。
  const value = (x: number, y: number) => {
    const d = flow.dist(x, y);
    return d < 65535 && f.kind !== 'keel' ? d : hypot(tx - x, ty - y) * 5 / CELL;
  };
  let best = START;
  const start = value(f.x, f.y);
  let score = start;
  while (head < end && score > start - 62) {
    const k = queue[head++], u = k % SIDE, v = Math.floor(k / SIDE);
    if (!u || !v || u === SIDE - 1 || v === SIDE - 1) continue;
    for (const d of STEPS) {
      const j = k + d;
      if (from[j] !== -1) continue;
      const x = ox + j % SIDE * CELL, y = oy + Math.floor(j / SIDE) * CELL;
      if (!foothold(z, f.kind, x, y)) { from[j] = -2; continue; }
      if (!foothold(z, f.kind, (ox + u * CELL + x) * 0.5, (oy + v * CELL + y) * 0.5)) continue;
      from[j] = k; queue[end++] = j;
      const s = value(x, y);
      if (s < score) { score = s; best = j; }
    }
  }
  const steps: Step[] = [];
  for (let i = best; i !== START; i = from[i]) steps.push({ x: ox + i % SIDE * CELL, y: oy + Math.floor(i / SIDE) * CELL });
  return steps;
}

export function stride(g: Game, f: Foe, dir: number, x: number, y: number, siege: boolean) {
  const z = g.zone;
  if (f.detour && (hypot(f.detour.x - x, f.detour.y - y) > 56 || f.detour.stamp !== z.navStamp || !(f.cds.steer > 0))) delete f.detour;
  if (!f.detour && !(f.cds.reroute > 0)) {
    const u = Math.cos(dir), v = Math.sin(dir);
    if (foothold(z, f.kind, f.x + 8 * u, f.y + 8 * v) && foothold(z, f.kind, f.x + 19 * u, f.y + 19 * v)) return dir;
    const steps = corner(g, f, x, y, siege);
    f.cds.reroute = 0.31;
    if (steps.length) {
      f.cds.steer = 3.2;
      f.detour = { x, y, stamp: z.navStamp, steps };
    }
  }
  if (!f.detour) return dir;
  const a = f.detour.steps;
  while (a.length && hypot(a[a.length - 1].x - f.x, a[a.length - 1].y - f.y) < 5) a.pop();
  // 次に踏み出せる点をまとめる。内側の角を抜けて列の向こう側へ出ない。
  if (!a.length) { delete f.detour; return dir; }
  let i = a.length - 1;
  while (i > 0 && a.length - i < 5 && pass(z, f.kind, f.x, f.y, a[i - 1])) i--;
  a.length = i + 1;
  return Math.atan2(a[i].y - f.y, a[i].x - f.x);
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
  return foeStrike(g, f, s, dmg, type, { push, heavy, walls: 1.55, incoming: f.heading + Math.PI });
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

/** 船の両脇から網の綱を曳き、中央の顎へ引き寄せる。綱の間なら最初の一打は来ない。 */
function* nets(g: Game, f: Foe): Script {
  const dir = face(g, f);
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
  const p = place(f, 59, 0), bite = circle(p.x, p.y, 44);
  pose(f, 'grab', 1.62, 0.68);
  g.tell(f, bite, 0.68, false, false, 'water');
  yield 0.68;
  impact(g, f, bite, 28, 'pierce', 250, 'splash');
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
    impact(g, f, lane, 26, 'blunt', 260, 'crack');
    g.foePatch('fire', fist.x, fist.y, 25, 3.5, 5 * f.dmgK, f.id);
  }
  f.cds.expose = 1.3;
  yield 1.26;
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
      { id: 'harvest', min: 25, max: 122, cd: 3.1, run: reap },
      { id: 'trample', min: 0, max: 45, cd: 2.8, *run(g, f) {
        const p = place(f, 14, -10), s = circle(p.x, p.y, 34);
        pose(f, 'stomp', 1.3, 0.72);
        g.tell(f, s, 0.72); yield 0.72;
        impact(g, f, s, 18, 'blunt', 220, 'stomp', false);
        yield 0.58;
      } },
      { id: 'furrow', min: 103, max: 245, cd: 6.4, *run(g, f) {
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
        yield 0.68;
      } },
    ] },
    keel: { name: '沼を歩く難破船', hp: 284, dmg: 21, speed: 57, r: 27, poise: 116, sound: 'wood', near: 48, ai: 'melee', weak: { fire: 0.22, pierce: 0.2 }, xp: 3.4, moves: [
      { id: 'net', min: 12, max: 196, cd: 4, run: nets },
      { id: 'hull', min: 0, max: 66, cd: 3.1, *run(g, f) {
        const s = arc(f.x, f.y, face(g, f) + Math.PI, 96, Math.PI * 1.35);
        pose(f, 'rear', 1.84, 0.88);
        g.tell(f, s, 0.88, false, false, 'water'); yield 0.88;
        impact(g, f, s, 25, 'blunt', 270, 'splash');
        yield 0.96;
      } },
    ] },
    kiln: { name: '歩く熔鉱炉', hp: 310, dmg: 24, speed: 42, r: 27, poise: 138, sound: 'metal', near: 36, ai: 'melee', walls: 'break', weak: { blunt: 0.28, fire: -0.4 }, xp: 3.6, moves: [
      { id: 'hammer', min: 34, max: 204, cd: 4.6, run: crush },
      { id: 'slag', min: 0, max: 57, cd: 3, *run(g, f) {
        const s = arc(f.x, f.y, face(g, f), 88, 3.65);
        pose(f, 'spill', 1.98, 0.94);
        g.tell(f, s, 0.94, false, false, 'ember'); yield 0.94;
        impact(g, f, s, 25, 'fire', 140, 'blast', false);
        f.cds.expose = 1;
        yield 1.04;
      } },
    ] },
    shrinebearer: { name: '聖遺物を負う囚人', hp: 348, dmg: 26, speed: 45, r: 23, poise: 129, sound: 'armor', near: 40, ai: 'melee', walls: 'break', weak: { taint: 0.26, cut: -0.18 }, xp: 4, moves: [
      { id: 'swinging', min: 26, max: 180, cd: 4, run: pendulum },
      { id: 'vigil', min: 0, max: 68, cd: 2.8, *run(g, f) {
        // 跪いて地に香炉を置く。近づくと身を守るために香炉を引くので、後ろに抜ければ火の道だけが残る。
        face(g, f);
        f.censer = { x: f.x, y: f.y, heading: f.heading };
        const s = censerLine(f.censer, 'kneel');
        pose(f, 'kneel', 2, 0.9);
        g.tell(f, s, 0.9, false, false, 'ember'); yield 0.9;
        impact(g, f, s, 20, 'holy', -160, 'censer', false);
        g.foePatch('fire', s.x, s.y, 24, 4, 5 * f.dmgK, f.id);
        f.cds.expose = 1;
        yield 1.1;
      } },
    ] },
  };
}
