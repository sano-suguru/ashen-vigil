// 農地と古戦場の主の、最後の形。
import type { Game } from '../game';
import type { Foe } from '../types';
import { charge, pose, face, dmgOf, reachOf, type Move } from '../foes';
import { chargeLength, committed } from '../return-path';
import { crash, leapTo, loads } from '../bosses';
import { circle, line, ring, foeStrike, inShape, type Shape } from '../combat';
import { FAR, steps, strew } from './steps';

type Place = { x: number; y: number };
const cellWidth = 108;

/** 手前の縁を一歩越すまで、壁・格子の柱・牢番を通り抜けずに歩ける房。
 * 見てから歩く間を残す。選び直しで乱数は進めない。 */
function openCell(g: Game, f: Foe, at: (i:number,j:number)=>Place, i:number, j:number): Place {
  const h = g.hero;
  const path = (p: Place) => {
    const dx = p.x-h.x, dy = p.y-h.y, d = Math.hypot(dx,dy);
    if (d<62 || d>134 || !g.zone.fits(p.x,p.y,14)) return false;
    const gap = Math.min(f.r+h.r+2, Math.hypot(h.x-f.x,h.y-f.y));
    for (let w = 1; w<=d-34; w++) {
      const x = h.x+dx*w/d, y = h.y+dy*w/d;
      if (!g.zone.fits(x,y,h.r) || Math.hypot(x-f.x,y-f.y)<gap) return false;
    }
    return true;
  };
  const sides = [at(i+1,j),at(i-1,j),at(i,j+1),at(i,j-1)].filter(path);
  if (sides.length) return g.rng.pick(sides);
  const corners = [at(i+1,j+1),at(i-1,j-1),at(i+1,j-1),at(i-1,j+1),at(i,j)].filter(path);
  if (corners.length) return g.rng.pick(corners);

  // 狭い袋小路では、落ちた格子の途中に残る隙間を使う。どちらにも出られない時だけ足元を残す。
  for (const d of [cellWidth,72]) {
    const holes: Place[] = [];
    for (let k=0; k<16; k++) {
      const a = k*Math.PI/8, p = {x:h.x+Math.cos(a)*d,y:h.y+Math.sin(a)*d};
      if (path(p)) holes.push(p);
    }
    if (holes.length) return g.rng.pick(holes);
  }
  return {x:h.x,y:h.y};
}

export const FIELD_FORMS: Record<string, Move['run']> = {
  // 門が両側から閉じ、挟まれた柱を砕く。残った細い所を、門番が通る。
  *warden(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), nx = -Math.sin(a), ny = Math.cos(a), leaf = (d: number, w: number): Shape => line(x + nx * d - Math.cos(a) * FAR, y + ny * d - Math.sin(a) * FAR, a, FAR * 2, w);
    for (const [i, [d, w]] of ([[430, 180], [192, 58], [94, 38]] as const).entries()) { const s = [leaf(d, w), leaf(-d, w)]; yield* steps(g, f, [{ s, wind: i ? 0.75 : 1 }], { type: 'blunt', fx: 'doorbreak', pose: 'guard', rec: i < 2 ? 0 : 0.1, show: strew(g, f, 'rock', 28, 56, 'blunt') /* 門扉の根元は画面の外にあるので、打った絵は閉じた側の床へ散らす */ }); for (const q of s) g.smash(q); }
    yield* charge(g, f, { wind: 0.8, dist: 420, speed: 420, rec: 0.05, dmg: 1.3, w: 26, heavy: true, pose: 'crouch' }); if (crash(g, f, 2.8)) return; pose(f, 'stagger', 1.7); yield 1.7;
  },
  // 塚の剣が、中から外へ渦を巻いて立ち上がる。立っていた剣の列も、渦に呑まれる。
  *swordheap(g, f) {
    pose(f, 'rise', 3); const { x, y } = f, a0 = face(g, f) - ((reachOf(g, f) - 34) / 15) * 0.5; // 渦の腕が、いま立っている所を通る
    for (let i = 0; i < 16; i++) { for (const arm of [0, 3.1416]) { const a = a0 + arm + i * 0.5, d = 40 + i * 15, c = circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 34); g.tell(f, c, 0.85, true, false, 'shadow').cast = 'sword'; g.foeAfter(f, 0.85, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f), 'cut', { push: 90 }); g.fx({ k: 'sword', x: c.x, y: c.y, r: 34, type: 'cut' }); g.smash(circle(c.x, c.y, 20)); }); } yield 0.13; }
    yield 0.8; pose(f, 'stagger', 1.9); yield 1.9;
  },
  // 橋板が一枚おきに焼け落ち、次に残りが落ちる。欄干も樽も、板と一緒に落ちてなくなる。
  *rider(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), c = Math.cos(a), n = Math.sin(a), plank = (i: number): Shape => line(x + c * i * 62 + n * FAR, y + n * i * 62 - c * FAR, a + Math.PI / 2, FAR * 2, 25);
    const odd = [-9, -7, -5, -3, -1, 1, 3, 5, 7, 9].map(plank), even = [-8, -6, -4, -2, 0, 2, 4, 6, 8].map(plank);
    yield* steps(g, f, [{ s: odd, wind: 1.1 }, { s: even, wind: 0.8 }, { s: odd, wind: 0.8 }], { type: 'fire', fx: 'blast', pose: 'rear', rec: 0.2, show: (q) => { const mx = q.x + Math.cos(q.dir) * FAR, my = q.y + Math.sin(q.dir) * FAR; for (const k of [-1, 0, 1]) { const d = k * 150 + Math.sin(mx + my) * 40; g.fx({ k: 'blast', x: mx + Math.cos(q.dir) * d, y: my + Math.sin(q.dir) * d, r: 28, type: 'fire' }); } } }); for (const q of [...odd, ...even]) g.smash(q);
    yield* charge(g, f, { wind: 0.7, dist: 460, speed: 540, rec: 1.9, dmg: 1.2, w: 23, heavy: true, pose: 'rear' });
  },
  // 床じゅうに牢の格子が下り、房が一つずつ閉まる。開いている房は、いつも一つだけ。隣へ移り、また格子が下りる。
  *turnkey(g, f) {
    const W = cellWidth, a = face(g, f), c = Math.cos(a), n = Math.sin(a), { x: X, y: Y } = g.hero, at = (i: number, j: number) => ({ x: X + (c * i - n * j) * W, y: Y + (n * i + c * j) * W });
    // 初めの格子は、いま立っている所を通る。
    const ks = [-4, -3, -2, -1, 0, 1, 2, 3, 4], bars = ks.flatMap((k) => { const p = at(-4.5, k), q = at(k, -4.5); return [line(p.x, p.y, a, W * 9, 13), line(q.x, q.y, a + Math.PI / 2, W * 9, 13)]; });
    const grid = (q: Shape): void => { for (const s of [0, 0.5]) g.fx({ k: 'chain', x: q.x + Math.cos(q.dir) * q.r * s, y: q.y + Math.sin(q.dir) * q.r * s, a: q.dir, r: q.r / 2 }); };
    const shut = (_q: Shape, safe: readonly Shape[]): void => { for (const i of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) for (const j of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) { const p = at(i, j); if (!safe.some((s) => inShape(s, p.x, p.y, 28))) g.fx({ k: 'doorbreak', x: p.x, y: p.y, a, r: 40 }); } };
    for (let r = 0; r < 2 + (f.phase > 2 ? 1 : 0); r++) {
      f.heading = a;
      g.fx({k:'stir',text:'shackle',x:f.x,y:f.y,z:34});
      yield* steps(g, f, [{ s: bars, wind: r ? 0.85 : 1.1 }], { type: 'blunt', fx: 'chain', pose: 'grab', rec: 0.05, show: grid });
      const h = g.hero, u = ((h.x - X) * c + (h.y - Y) * n) / W, v = (-(h.x - X) * n + (h.y - Y) * c) / W, i = Math.floor(u) + 0.5, j = Math.floor(v) + 0.5;
      const open = openCell(g,f,at,i,j);
      // 目を離しても、鎖が下りた後に残る一房の方から錠の音がする。鍵束もそちらに向ける。
      f.heading = Math.atan2(open.y-f.y,open.x-f.x);
      g.fx({k:'stir',text:'coin',x:open.x,y:open.y,z:8});
      yield* steps(g, f, [{ s: [circle(open.x, open.y, FAR)], safe: circle(open.x, open.y, 48), wind: 1.25 }], { type: 'blunt', fx: 'doorbreak', pose: 'lock', rec: 0.05, show: shut });
    }
    pose(f, 'stagger', 2.3); yield 2.3; // 呑んだ鍵を吐き戻す
  },  // 天井に掛けた自分の縄で、部屋の端から端へ揺れて渡る。行き先は、いつも主人公の立つ所の向こう。五つ目で縄が伸びきり、ただ吊られる。
  *ropewife(g, f) {
    for (let i = 0; i < 5; i++) {
      // 壁際から空振りを五度重ねず、縄が垂れる回は部屋の中央へ振り戻す。
      const x = f.x, y = f.y, W = 32, wind = i ? 0.75 : 1.05;
      const length = (a: number) => {
        const end = chargeLength(f, a, 480);
        let far = 0;
        while (far < end) {
          const d = Math.min(end, far + 4);
          if (!g.zone.fits(x + Math.cos(a) * d, y + Math.sin(a) * d, 8)) break;
          far = d;
        }
        return far;
      };
      let a = face(g, f), far = length(a);
      if (far < 60 && f.boss) {
        a = f.heading = Math.atan2(f.homeY - y, f.homeX - x);
        far = length(a);
      }
      if (far < 1) break;
      const c = Math.cos(a), n = Math.sin(a);
      const s = line(x, y, a, far, W), lane = g.tell(f, s, wind, false, false, 'rope');
      const T = 0.34 + far / 1100, N = Math.round(T * 60);
      lane.stay = T;
      pose(f, i % 2 ? 'grab' : 'attack', wind + T, wind); yield wind;
      g.fx({ k: 'rope', x, y, a, r: far });
      let hit = false; f.immune = T;
      for (let k = 1; k <= N; k++) {
        const u = k / N, q = (1 - Math.cos(u * Math.PI)) / 2;
        f.x = x + c * far * q; f.y = y + n * far * q; f.z = (1 - Math.sin(u * Math.PI)) * 46;
        committed(f);
        // 予兆の筋の外にいれば当てない。
        hit ||= inShape(circle(f.x, f.y, W), g.hero.x, g.hero.y, g.hero.r) && foeStrike(g, f, s, dmgOf(f) * 1.1, 'blunt', { push: 200 });
        yield 1 / 60;
      }
      f.z = 0; f.immune = 0; g.tells = g.tells.filter((t) => t !== lane); loads(g, f, s); yield 0.12;
    }
    pose(f, 'stagger', 2.4); yield 2.4;
  },  // 束をほどいて残らず放り、塚の底いっぱいに剣の扇を開く。二度目は間を埋め、三度目は手元へ帰る。足りない一本は、天井から自分の上へ落ちて来る。
  *swordchild(g, f) {
    yield* leapTo(g, f, { r: 46, air: 0.35, rec: 0.1, at: f.horde ? { x: g.hero.x, y: g.hero.y } : { x: f.homeX, y: f.homeY }, type: 'cut', pose: 'chop' });
    const { x, y } = f, a0 = face(g, f), fan = (o: number): Shape[] => Array.from({ length: 10 }, (_, i) => line(x, y, a0 + ((i + o) / 10) * 6.283, 330, 18)), [A, B] = [fan(0), fan(0.5)];
    const fall = (q: Shape): void => { for (const d of [95, 185, 285]) g.fx({ k: 'sword', x: x + Math.cos(q.dir) * d, y: y + Math.sin(q.dir) * d, r: 26, type: 'cut' }); }, home = (q: Shape): void => { g.fx({ k: 'thrust', x: x + Math.cos(q.dir) * q.r, y: y + Math.sin(q.dir) * q.r, a: q.dir + Math.PI, r: q.r, type: 'cut' }); };
    for (const [i, s] of [A, B, A].entries()) { yield* steps(g, f, [{ s, wind: i ? 0.95 : 1.15 }], { type: 'cut', fx: 'sword', pose: i < 2 ? 'chop' : 'guard', rec: 0.05, omen: 'shadow', cast: i < 2 ? 'sword' : 'lain', show: i < 2 ? fall : home }); }
    pose(f, 'guard', 1.4); const c = circle(x, y, 118); g.tell(f, c, 1.1, false, false, 'shadow').cast = 'rock'; yield 1.1;
    foeStrike(g, f, c, dmgOf(f) * 1.4, 'pierce', { push: 240, heavy: true }); g.fx({ k: 'sword', x, y, r: 118, type: 'cut' }); g.fx({ k: 'quake', x, y }); g.smash(c); pose(f, 'stagger', 2.6); yield 2.6;
  },  // 上を荷車が通る。轍は三筋で、車輪の間に立てば踏まれない。三台が渡ると橋が落ち、柱の足もとだけが空く。支えきれずに、柱も膝をつく。
  *pierman(g, f) {
    const a0 = face(g, f), h = g.hero, turn = g.rng.pick([-1, 1]);
    for (let i = 0; i < 3; i++) {
      const a = a0 + turn * i * 1.05, nx = -Math.sin(a), ny = Math.cos(a), k = g.rng.pick([-1, 1]), rut = (d: number): Shape => line(h.x + nx * d - Math.cos(a) * 420, h.y + ny * d - Math.sin(a) * 420, a, 840, 16);
      const roll = (q: Shape): void => { for (let d = 150; d < 800; d += 90) g.fx({ k: 'rock', x: q.x + Math.cos(q.dir) * d, y: q.y + Math.sin(q.dir) * d, r: 18, type: 'blunt' }); };
      yield* steps(g, f, [{ s: [rut(0), rut(k * 82), rut(-k * 82)], wind: i ? 0.85 : 1.1 }], { type: 'blunt', fx: 'rock', pose: 'rise', rec: 0.05, omen: 'track', show: roll });
    }
    const { x, y } = f, wind = Math.min(2.4, Math.max(1.4, 0.9 + reachOf(g, f) / 150)), under = circle(x, y, 74), out = ring(x, y, FAR, 0);
    const fall = (): void => { for (let i = 0; i < 26; i++) { const q = i * 2.4, d = 96 + Math.sqrt(i / 26) * 230; g.fx({ k: 'rock', x: x + Math.cos(q) * d, y: y + Math.sin(q) * d, r: 44, type: 'blunt' }); } g.fx({ k: 'quake', x, y }); };
    yield* steps(g, f, [{ s: [out], safe: under, wind }], { type: 'blunt', fx: 'rock', pose: 'heave', dmg: 1.4, rec: 0.1, omen: 'shadow', show: fall }); g.smash(out);
    pose(f, 'stagger', 2.8); yield 2.8;
  },
};
