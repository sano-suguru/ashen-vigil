// 残る物・飛ぶ物の絵：矢・槍・骨・血の玉、地に広がる火・油・沼・煙、据えた鐘、仕掛け、巡る灯。
// 色の付いた玉や輪で済ませず、それぞれの物の形で描く。
import { GLOW, Sheet, cel, dith, noise, rand, sizeOf, turnOf, type Cel, type P3 } from './cels';
import { BLOOD, BONE, EARTH, FIRE, HOLY, ROT, STEEL, STONE, WOOD, drop } from './strikes';
import { bellFrame, bellModel, jawModel, kegModel, lanternModel, potModel } from '../art/stack/fxprops';
import type { Patch } from '../game/types';

const G = GLOW, INK = 0x100d0b;
const shaft = (s: Sheet, a: number, b: number, w: number, col: readonly number[]): void => { s.line([a, 0, 0], [b, 0, 0], INK, w + 2); s.line([a, 0, 0.4], [b, 0, 0.4], col[0], w); if (w > 1.4) s.line([a, 0, -0.6], [b, 0, -0.6], col[1], w * 0.5); };
const head = (s: Sheet, x: number, len: number, w: number, col: readonly number[]): void => { s.stroke([{ p: [x, 0, 0], w: w + 2 }, { p: [x + len, 0, 0], w: 1.6 }], INK); s.stroke([{ p: [x, 0, 0], w }, { p: [x + len, 0, 0], w: 0.8 }], (t, e) => (e > 0.5 ? col[2] : t > 0.4 ? col[0] : col[1])); };
const fletch = (s: Sheet, x: number, len: number, w: number, a: number, b: number): void => { for (const v of [-1, 1]) s.stroke([{ p: [x, 0, 0], w: 1 }, { p: [x - len, w * v, w * 0.5 * v], w: 2.2 }, { p: [x - len - 2, w * v, w * 0.5 * v], w: 1 }], v < 0 ? a : b); };
/** 速さの筋。玉の尾の代わりに、切れた細い線を引く。 */
const wake = (s: Sheet, x: number, len: number, f: number, cols: readonly number[], wide = 3): void => { for (let i = 0; i < 4; i++) { const y = (i - 1.5) * wide * 0.7, a = x - len * (0.15 + 0.5 * rand(i, f)), b = a - len * (0.25 + 0.3 * rand(i, f, 2)); s.line([a, y, 0], [b, y, 0], cols[i % cols.length], 1, 0.6); } };

type Fly = { reach: number; up: number; n: number; fps: number; draw(s: Sheet, f: number): void };
const AIRS = [0xdcd6c4, 0x9c9684, 0x6c675a];
/** 回りながら飛ぶ物の軸。地面に近い面で回す：縦の面で回すと、立った瞬間のコマが、宙に浮いた柱に見えた。k は 0〜1 で一回り。 */
const spin = (k: number) => { const a = k * 6.283, c = Math.cos(a), d = Math.sin(a); return (u: number): P3 => [c * u, d * u * 0.9, d * u * 0.22]; };
const FLY: Record<string, Fly> = {
  arrow: { reach: 30, up: 8, n: 2, fps: 20, draw(s, f) { wake(s, -8, 18, f, AIRS, 2); fletch(s, -8, 4, 2, 0xe8e2d0, 0xb8b09a); shaft(s, -11, 3, 1, WOOD); head(s, 2, 5, 2.4, STEEL); } },
  greatarrow: { reach: 46, up: 14, n: 2, fps: 24, draw(s, f) { wake(s, -16, 30, f, [0xf6eed6, 0xc8bc98, 0x8a8064], 5); fletch(s, -14, 7, 3.4, 0xa03a30, 0x702620); shaft(s, -20, 8, 1.8, WOOD); head(s, 7, 10, 5, STEEL); for (const v of [-1, 1]) s.stroke([{ p: [18, 0, 0], w: 1 }, { p: [8, 6 * v, 2 * v], w: 1.6 }, { p: [-4, 9 * v, 3 * v], w: 0.7 }], 0xf6eed6); } },
  foearrow: { reach: 28, up: 8, n: 2, fps: 20, draw(s, f) { wake(s, -8, 16, f, [0xc07a5c, 0x7c3a30], 2); fletch(s, -8, 4, 2.4, 0x7c3a30, 0x48201e); shaft(s, -11, 3, 1.2, [0xb8a47c, 0x7a6a4c]); head(s, 2, 6, 3, [0xf0cdb0, 0xc07a5c, 0x7c3a30]); } },
  spear: { reach: 44, up: 12, n: 2, fps: 22, draw(s, f) { wake(s, -18, 24, f, [0xf4e2dc, 0xc89a90, 0x8a4a44], 4); shaft(s, -26, 8, 1.6, WOOD); s.line([4, 0, 0], [8, 0, 0], 0x8a3028, 3); head(s, 8, 12, 4.6, STEEL); } },
  bone: { reach: 20, up: 14, n: 8, fps: 26, draw(s, f) { const at = spin(f / 16), A = at(-7), B = at(7); s.stroke([{ p: A, w: 4.4 }, { p: B, w: 4.4 }], INK); for (const e of [A, B]) s.puff(e, 3.2, [INK, INK, INK], 1, 1); s.stroke([{ p: A, w: 2 }, { p: B, w: 2 }], BONE[1]); for (const u of [-7, 7]) for (const v of [-1.5, 1.5]) { const q = at(u), h = at(0.001), k = at(1); s.put([q[0] - (k[1] - h[1]) * v, q[1] + (k[0] - h[0]) * v, q[2]], BONE[0], 0, 2, 2); } wake(s, -8, 10, f, [BONE[1], BONE[2]], 2); } },
  blood: { reach: 40, up: 14, n: 3, fps: 16, draw(s, f) { s.stroke([{ p: [-24, 0, 0], w: 1 }, { p: [-8, Math.sin(f * 2) * 2, 0], w: 4 }, { p: [4, 0, 0], w: 7 }, { p: [20, 0, 0], w: 0.8 }], (t, e) => (e > 0.7 ? BLOOD[3] : e > 0.35 ? BLOOD[1] : t > 0.55 ? 0xe86a5c : BLOOD[0])); for (let i = 0; i < 5; i++) s.put([-10 - i * 5, (rand(i, f) - 0.5) * 9, -rand(i, f, 2) * 5], BLOOD[i % 3], 0, 2, 2); } },
  bile: { reach: 24, up: 14, n: 3, fps: 12, draw(s, f) { s.puff([0, 0, 0], 6.5, [ROT[0], ROT[1], ROT[2], ROT[4]], 1, f); for (let i = 0; i < 4; i++) s.puff([-7 - i * 3.4, (rand(i, f) - 0.5) * 5, -i * 0.6], 3 - i * 0.5, [ROT[1], ROT[2], ROT[4]], 1, i); s.rim(ROT[5]); } },
  wisp: { reach: 26, up: 22, n: 4, fps: 10, draw(s, f) { const c = [0xf2f8ff, 0xb4cdf0, 0x6e90c4, 0x3c5484]; s.puff([0, 0, 0], 5, [c[0], c[1], c[1], c[2]], 1, f, 1); for (let i = 0; i < 5; i++) s.puff([-5 - i * 3.6, Math.sin(i + f) * 2.4, 1 + i * 0.7], 3.6 - i * 0.6, [c[1], c[2], c[3]], 1, i + f, 0.7); s.put([2, -1.6, 0.6], 0x141c30, 0, 1, 2); s.put([2, 1.6, 0.6], 0x141c30, 0, 1, 2); } },
  foemote: { reach: 24, up: 20, n: 4, fps: 12, draw(s, f) { const c = [0xffe0b0, 0xe8764c, 0xa03228, 0x4a1418]; s.puff([0, 0, 0], 5.4, [c[0], c[1], c[2], c[3]], 1, f, 0.9); for (let i = 0; i < 4; i++) { const a = i * 1.57 + f * 0.4; s.stroke([{ p: [Math.cos(a) * 4, 0, Math.sin(a) * 4], w: 3 }, { p: [Math.cos(a) * 9 - 3, 0, Math.sin(a) * 9], w: 0.8 }], c[2]); } wake(s, -6, 12, f, [c[1], c[3]], 3); } },
  mote: { reach: 26, up: 18, n: 4, fps: 12, draw(s, f) { drop(s, [0, 0, 0], 1.15, [-16, Math.sin(f * 1.6) * 3, 1]); } },
  ember: { reach: 26, up: 20, n: 4, fps: 14, draw(s, f) { s.puff([0, 0, 0], 4.6, [FIRE[0], FIRE[1], FIRE[2], FIRE[3]], 1, f, 1); for (let i = 0; i < 4; i++) s.tongue([-4 - i * 3.6, Math.sin(i + f) * 2, -2], 8 - i, 5 - i * 0.8, FIRE, rand(i, f), -0.3); } },
  rotmote: { reach: 24, up: 16, n: 3, fps: 12, draw(s, f) { s.puff([0, 0, 0], 5, [ROT[1], ROT[3], ROT[4], ROT[5]], 1, f); s.put([1, 0, 1], ROT[0], 1, 2, 2); for (let i = 0; i < 3; i++) s.stroke([{ p: [-3, 0, 0], w: 3 }, { p: [-10, (i - 1) * 4, Math.sin(f + i) * 3], w: 2 }, { p: [-18, (i - 1) * 6 * Math.cos(f), 0], w: 0.8 }], ROT[4]); } },
  sword: { reach: 24, up: 20, n: 8, fps: 26, draw(s, f) { const at = spin(f / 8); s.stroke([{ p: at(-9), w: 3 }, { p: at(-4), w: 3 }], WOOD[2]); s.stroke([{ p: at(-4), w: 5.4 }, { p: at(15), w: 2 }], INK); s.stroke([{ p: at(-4), w: 3.4 }, { p: at(15), w: 0.8 }], (_t, e) => STEEL[e > 0.5 ? 2 : 0]); s.put(at(-4), 0x8a7a54, 0, 5, 3); } },
  gale: { reach: 34, up: 14, n: 3, fps: 18, draw(s, f) { // 刃の形の風：弓なりの鋼と、吹かれる草の切れ端
    for (const [d, w, c] of [[0, 5, 0], [-5, 3.4, 1], [-10, 2.2, 2]] as const) s.stroke(Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return { p: [d + 9 * (1 - t * t) - 4, t * (19 - c * 2), 0] as P3, w: w * (1 - t * t) + 0.5 }; }), (t, e) => (c && rand(Math.floor(t * 16), f, c) < 0.35 ? 0 : e > 0.62 ? STEEL[2] : STEEL[c] + (c ? 0 : G)));
    for (let i = 0; i < 6; i++) { const y = (rand(i, 3) - 0.5) * 34, x = -12 - rand(i, f) * 16; s.line([x, y, 0], [x - 5, y, (rand(i, f, 2) - 0.5) * 5], i % 2 ? 0x7c8a54 : AIRS[0], 1); } } },
  knife: { reach: 20, up: 12, n: 8, fps: 34, draw(s, f) { const at = spin(f / 8); s.line(at(-8), at(-3), INK, 4); s.line(at(-8), at(-3), 0x7a3a2a, 2); s.stroke([{ p: at(-3), w: 4.6 }, { p: at(9), w: 1.6 }], INK); s.stroke([{ p: at(-3), w: 2.8 }, { p: at(9), w: 0.8 }], (_t, e) => STEEL[e > 0.5 ? 2 : 0]); wake(s, -6, 14, f, AIRS, 2); } },
  stick: { reach: 22, up: 18, n: 8, fps: 22, draw(s, f) { const at = spin(f / 8); s.line(at(-11), at(11), INK, 4.4); s.line(at(-11), at(11), WOOD[1], 2.6); s.put(at(11), WOOD[0], 0, 3, 3); } },
  pot: { reach: 14, up: 20, n: 4, fps: 12, draw(s, f) { s.model(potModel(false), [0, 0, -5], f * 1.57); } },
  firepot: { reach: 16, up: 30, n: 4, fps: 12, draw(s, f) { s.model(potModel(true), [0, 0, -5], f * 1.57); s.tongue([0, 0, 8], 9 + f % 2 * 3, 6, FIRE, rand(f, 3), -0.35); } },
  keg: { reach: 14, up: 26, n: 4, fps: 8, draw(s, f) { s.model(kegModel(), [0, 0, -6], f * 1.57); } },
  rock: { reach: 16, up: 16, n: 4, fps: 10, draw(s, f) { s.puff([0, 0, 0], 8, STONE, 1, 3 + f); s.rim(INK); s.line([-3, 0, 3], [2, 0, -2], STONE[3], 1); } },
  star: { reach: 22, up: 44, n: 3, fps: 14, draw(s, f) { for (let i = 0; i < 6; i++) s.puff([-i * 1.2, 0, i * 6], 5.4 - i * 0.8, [0xf4f9ff, 0xb8d2f6, 0x7f9cd0, 0x4a5f8c], 1 - i * 0.1, i + f, 0.9); for (let k = -8; k <= 8; k++) { s.put([k, 0, 0], 0xf4f9ff, 1); s.put([0, 0, k], 0xf4f9ff, 1); } } },
};
Object.assign(FLY, { stone: FLY.rock });
const BY_TYPE: Record<string, string> = { fire: 'ember', holy: 'mote', taint: 'rotmote' };
/** 飛ぶ物。look が無い時は力の種類で決める。 */
export function flyCel(look: string, type: string, dir: number, t: number): Cel | null {
  if (look === 'lamp') return lanternCel(type, Math.floor(t * 12)); // 投げつけた巡る灯は、巡っていた時と同じ姿で飛ぶ
  const id = look === 'mote' ? BY_TYPE[type] ?? 'mote' : FLY[look] ? look : BY_TYPE[type] ?? 'mote', d = FLY[id], f = Math.floor(t * d.fps) % d.n, a = turnOf(dir, 32);
  return cel(`fly|${id}|${f}|${a}`, () => { const s = new Sheet((a / 32) * 6.283185, d.reach, d.up, d.up * 0.5); d.draw(s, f); return s; });
}
/** 地に刺さった槍。 */
export const stuckCel = (dir: number): Cel | null => { const a = turnOf(dir, 16); return cel(`stuck|${a}`, () => { const s = new Sheet((a / 16) * 6.283185, 20, 34); s.stroke([{ p: [0, 0, 0], w: 6 }, { p: [1, 0, 1], w: 4 }], EARTH[3]); s.line([0, 0, 0], [-13, 0, 24], INK, 3.4); s.line([0, 0, 0], [-13, 0, 24], WOOD[0], 1.6); s.line([-1, 0, 2], [-3, 0, 6], STEEL[0], 3); s.line([-3.4, 0, 7], [-4.6, 0, 9], 0x8a3028, 3); return s; }); };

// ───── 残る物

const PF: Record<Patch['kind'], { n: number; fps: number }> = { fire: { n: 4, fps: 7 }, oil: { n: 2, fps: 2 }, holy: { n: 3, fps: 4 }, rot: { n: 4, fps: 4 }, smoke: { n: 6, fps: 5 }, blood: { n: 1, fps: 1 }, bell: { n: 1, fps: 1 }, ghost: { n: 3, fps: 4 }, caltrops: { n: 1, fps: 1 } };
/** 縁の欠けた、地形に沿う形。種ごとに違う。 */
const lobe = (x: number, y: number, r: number, q: number): number => { const a = Math.atan2(y, x); return Math.hypot(x, y) / (r * (0.8 + 0.34 * noise(Math.cos(a) * 1.8 + 11, Math.sin(a) * 1.8 + 11, q))); };
/** 地面に広がった所。keep は消え際に減る。 */
export function patchCel(kind: Patch['kind'], r0: number, id: number, t: number, keep: number, foe: boolean): Cel | null {
  const P = PF[kind], f = Math.floor(t * P.fps + id) % P.n, q = id % 4, r = sizeOf(r0), k = Math.ceil(keep * 4) / 4; if (k <= 0) return null;
  return cel(`patch|${kind}|${r}|${q}|${f}|${k}|${foe ? 1 : 0}`, () => {
    const s = new Sheet(0, r + 6, 4), cut = (X: number, Y: number): boolean => k < 1 && !dith(X, Y, k);
    if (kind === 'fire') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const v = noise(x * 0.16 + 40, y * 0.16 + 40 + f * 0.4, q); if (d > 0.86) return dith(X, Y, 0.7) ? (v > 0.56 ? FIRE[4] + G : 0x1c1310) : 0; return v > 0.7 ? FIRE[2] + G : v > 0.6 ? FIRE[3] + G : v > 0.52 ? FIRE[5] : dith(X, Y, 0.8) ? 0x17110e : 0x241812; });
    else if (kind === 'oil') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const v = noise(x * 0.07 + 10 + f * 0.1, y * 0.13 + 10, q); if (d > 0.93) return 0x37302a; return v > 0.71 ? 0x5a5650 : v > 0.68 ? 0x3c4248 : v < 0.25 && dith(X, Y, 0.4) ? 0x2c2428 : 0x14110f; });
    else if (kind === 'rot') { s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const v = noise(x * 0.11 + 30, y * 0.17 + 30 + f * 0.12, q); if (d > 0.92) return dith(X, Y, 0.8) ? ROT[3] : 0; return v > 0.68 ? ROT[2] : v > 0.55 ? ROT[3] : v > 0.4 ? ROT[4] : ROT[5]; }); for (let i = 0; i < r / 9; i++) { const a = i * 2.4 + q, d = r * 0.75 * Math.sqrt((i + 0.5) / (r / 9)), g = (f + i) % 4; if (g < 3) s.puff([Math.cos(a) * d, Math.sin(a) * d, 0], 1.4 + g * 0.9, [ROT[0], ROT[1], ROT[2]], 1, i); else for (const o of [-3, 3]) s.put([Math.cos(a) * d + o, Math.sin(a) * d, 1], ROT[1], 0, 1, 2); } }
    else if (kind === 'blood') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); return d > 1 || cut(X, Y) ? 0 : d > 0.9 ? BLOOD[1] : noise(x * 0.1 + 5, y * 0.16 + 5, q) > 0.66 ? BLOOD[1] : d > 0.5 ? BLOOD[2] : BLOOD[3]; });
    else if (kind === 'holy') { s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); return d < 1 && !cut(X, Y) && noise(x * 0.2 + 5, y * 0.2 + 5, q) > 0.52 && dith(X, Y, 0.36) ? HOLY[3] : 0; }); for (let i = 0; i < r * r / 150; i++) { const a = i * 2.4 + q, d = r * 0.92 * Math.sqrt((i + 0.5) / (r * r / 150)), h = 3 + 4 * rand(i, q), sw = Math.sin(f * 2 + i) * 1.4; if (rand(i, q, 4) > k) continue; const p: P3 = [Math.cos(a) * d, Math.sin(a) * d, 0]; s.line(p, [p[0] + sw, p[1], h], HOLY[3], 1); s.put([p[0] + sw, p[1], h], i % 3 ? HOLY[1] : HOLY[0], 1, i % 3 ? 1 : 2, i % 3 ? 1 : 2); } }
    else if (kind === 'ghost') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); const v = noise(x * 0.09 + 5 + f * 0.2, y * 0.18 + 5, q); return d < 1 && !cut(X, Y) && v > 0.5 && dith(X, Y, (v - 0.4) * 2.4) ? (v > 0.68 ? 0xc8dcf4 + G : 0x6c88b0) : 0; });
    else if (kind === 'caltrops') for (const [x, y, i] of Array.from({ length: Math.round(r * r / 48) }, (_, i) => { const a = i * 2.4 + q, d = r * 0.94 * Math.sqrt((i + 0.5) / (r * r / 48)); return [Math.cos(a) * d, Math.sin(a) * d, i] as const; }).sort((a, b) => a[1] - b[1])) { // 三本足で立つ鉄菱。上を向いた一本だけが光る
      if (rand(i, q, 6) > k) continue; const t = rand(i, q, 7) * 2; for (let j = 0; j < 3; j++) { const b = t + j * 2.094; s.line([x, y, 2.4], [x + Math.cos(b) * 3.4, y + Math.sin(b) * 3.4, 0], INK, 2.6); s.line([x, y, 2.4], [x + Math.cos(b) * 3.2, y + Math.sin(b) * 3.2, 0.4], STEEL[3], 1.2); } s.line([x, y, 2], [x, y, 7], INK, 2.6); s.line([x, y, 2.4], [x, y, 6.6], STEEL[1], 1.2); s.put([x, y, 7], STEEL[0], 0, 1, 1); }
    else if (kind === 'bell') s.plane(0, 0, 0, 24, (x, y, X, Y) => (Math.hypot(x, y) < 22 && dith(X, Y, 1.1 - Math.hypot(x, y) / 22) ? 0x15110c : 0));
    if (foe && kind !== 'fire') s.plane(0, 0, 0, r + 4, (x, y) => { const d = lobe(x, y, r, q); return d > 0.94 && d < 1.03 && noise(x * 0.3 + 5, y * 0.3 + 5, q) > 0.45 ? 0x8c2c24 : 0; });
    return s;
  });
}
/** 煙の塊（人の背丈の層に置く）。 */
export const smokeCel = (i: number, f: number, k: number): Cel | null => { const kk = Math.ceil(k * 4) / 4; return cel(`smk|${i % 5}|${f % 6}|${kk}`, () => { const s = new Sheet(0, 20, 26); s.puff([0, 0, 8 + (f % 6) * 0.8], 13 + (i % 3) * 2, [0xb6bc98, 0x8b9474, 0x646e54, 0x464e3c], 0.62 * kk, i * 7 + f); return s; }); };
/** 立った炎。 */
export const fireCel = (i: number, f: number, h: number): Cel | null => { const H = Math.round(h); return cel(`fl|${i % 6}|${f % 6}|${H}`, () => { const s = new Sheet(0, 12, 40), g = f % 6; s.tongue([-2, 0, 0], H * (0.7 + 0.2 * Math.sin(g + i)), H * 0.42 + 2, FIRE, rand(i, g), 0.12); s.tongue([2, 0, 0], H * (0.8 + 0.25 * Math.sin(g * 1.7 + i)), H * 0.5 + 2, FIRE, rand(i, g, 2), -0.08); return s; }); };
/** 据えた鐘。ring は鳴ってからの時間（揺れ）。 */
export const bellCel = (angle: number, ring: number): Cel | null => { const w = ring < 0.6 ? Math.round(Math.sin(ring * 16) * (1 - ring / 0.6) * 5) / 10 : 0, a = turnOf(angle, 8); return cel(`bell|${a}|${w}`, () => { const s = new Sheet((a / 8) * 6.283185, 30, 66); s.model(bellFrame(26, true), [0, 0, 0], 0); s.model(bellModel(26, true, w, false), [0, 0, 1], 0, 0.55); return s; }); };
export const lanternCel = (type: string, f: number): Cel | null => cel(`lan|${type}|${f % 4}`, () => { const s = new Sheet(0, 14, 30, 6); if (type === 'fire') { s.tongue([0, 0, -4], 13 + f % 4, 8, FIRE, rand(f, 1)); } else if (type === 'taint') { s.puff([0, 0, 0], 6, [ROT[0], ROT[1], ROT[3], ROT[5]], 1, f % 4, 0.5); s.rim(ROT[5]); s.put([-2, 0, 1], ROT[5], 0, 2, 2); s.put([2, 0, 1], ROT[5], 0, 2, 2); } else s.model(lanternModel(), [0, 0, -5 + (f % 4 === 1 ? 1 : 0)], f * 0.3); return s; });
export const kegCel = (angle: number, f: number): Cel | null => { const a = turnOf(angle, 8); return cel(`kegs|${a}|${f % 3}`, () => { const s = new Sheet((a / 8) * 6.283185, 14, 34); s.model(kegModel(), [0, 0, 0]); s.put([1.6, 0, 20 + f % 3], FIRE[0], 1, 2, 2); s.put([1.6 + (f % 3) - 1, 0, 23], FIRE[2], 1, 1, 1); return s; }); };
/** 仕掛け：虎挟み・縄の輪・刻んだ札。 */
export const trapCel = (look: string, r: number, k: number): Cel | null => { const R = sizeOf(r), g = Math.ceil(k * 3); return cel(`trap|${look}|${R}|${g}`, () => {
  const s = new Sheet(0.6, Math.max(18, R), 16);
  if (look === 'rune') { for (let i = 0; i < 6; i++) { const a = i * 1.047; s.line([Math.cos(a) * 9, Math.sin(a) * 9, 0], [Math.cos(a + 2.094) * 9, Math.sin(a + 2.094) * 9, 0], HOLY[3], 1); s.stroke([{ p: [Math.cos(a) * 12, Math.sin(a) * 12, 0], w: 4 }, { p: [Math.cos(a) * 12, Math.sin(a) * 12, 3], w: 3 }], STONE[1]); s.put([Math.cos(a) * 12, Math.sin(a) * 12, 4], HOLY[1], g > 2 ? 1 : 0, 2, 1); } }
  else if (look === 'snare') { s.stroke(Array.from({ length: 22 }, (_, i) => { const a = (i / 21) * 6.283; return { p: [Math.cos(a) * 11, Math.sin(a) * 11, 1] as P3, w: 2.4 }; }), (t) => (Math.floor(t * 40) % 2 ? 0xa07e4a : 0x6e5230)); s.line([11, 0, 1], [20, 3, 0], 0x6e5230, 1.6); }
  else s.model(jawModel(g / 3), [0, 0, 0]);
  return s;
}); };
/** 穢れの衣：まとった者のまわりを這う触手の輪。 */
export const shroudCel = (r: number, f: number): Cel | null => { const R = sizeOf(r); return cel(`shr|${R}|${f % 6}`, () => { const s = new Sheet(0, R + 10, 20); const n = Math.round(R / 4.5); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + (f % 6) * 0.05, d = R * (0.84 + 0.16 * rand(i, 3)), h = 5 + 7 * Math.abs(Math.sin(i * 1.7 + (f % 6) * 1.05)); s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 4.4 }, { p: [Math.cos(a + 0.08) * (d - 2), Math.sin(a + 0.08) * (d - 2), h * 0.7], w: 3 }, { p: [Math.cos(a + 0.2) * (d - 5), Math.sin(a + 0.2) * (d - 5), h], w: 1 }], (t, e) => (t > 0.85 ? ROT[1] : e > 0.6 ? ROT[3] : ROT[5])); } return s; }); };
/** 刃の光：打つ直前に、振り上げた刃へ一瞬だけ走る。 */
export const glintCel = (f: number, blade = true): Cel | null => cel(`glint|${f}|${blade}`, () => { if (!blade) { const s = new Sheet(0, 8, 8, 6), n = [1, 2, 3, 2, 1][Math.min(4, f)]; for (const v of [-2, 1]) { s.put([v, 0, 0], 0xffe0a0, 1, 2, 1 + (n > 1 ? 1 : 0)); if (n > 2) s.put([v + Math.sign(v), 0, 2], 0xd88040, 1, 1, 1); } return s; } const s = new Sheet(0, 10, 10, 6), n = [3, 6, 8, 5, 2][Math.min(4, f)]; for (let i = -n; i <= n; i++) { s.put([i, 0, 0], Math.abs(i) > n * 0.5 ? 0xe8b48c : 0xfff4e4, 1); s.put([0, 0, i * 0.8], Math.abs(i) > n * 0.5 ? 0xe8b48c : 0xfff4e4, 1); } if (n > 4) s.put([0, 0, 0], 0xffffff, 1, 3, 3); return s; });
/** 印（続く一打が深くなる）：頭上の割れた兜の徴。 */
/** 印：頭の上に浮く、焼き鏝で押したような小さな聖印。線だけの記号にせず、角の広がった十字に縁を付ける。 */
export const markCel = (f: number): Cel | null => cel(`mk|${f % 2}`, () => { const s = new Sheet(0, 9, 14, 12), arm = (w: number, c: number): void => { for (const [x, z] of [[1, 0], [-1, 0], [0, 1.15], [0, -1.9]] as const) s.stroke([{ p: [0, 0, 0], w: w * 0.55 }, { p: [x * 4.4, 0, z * 4.4], w }], c); }; arm(4.6, INK); arm(2.4, HOLY[f % 2 ? 1 : 2]); s.put([0, 0, 0], HOLY[0], f % 2 ? 1 : 0, 2, 2); return s; });
