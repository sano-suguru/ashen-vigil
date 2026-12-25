// 大技の予兆。図形を塗らず、これから起きることの兆し（ひび・落ちてくる影・滲む血・火種）を、危ない所の地面に絵の部品で敷く。
// 縁から先に現れて、危ない範囲がすぐ読める。中は当たる時へ向けて満ち、当たる直前に部品そのものが変わる。
import type { Omen, Tell } from '../game/types';
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Emission } from './layers';
import { GLOW, Sheet, cel, noise, rand, sizeOf, turnOf, dith, type Cel } from './cels';
import { BLOOD, BONE, EARTH, FIRE, HOLY, ROT, STEEL, STONE, WOOD } from './strikes';

const STAGES = 4;
interface Look { /** 部品の間隔（中・縁）。 */ gap: number; rim: number; size: number; /** 部品の絵。k は満ちた段 0..3、edge は縁の部品か。x は縁に沿う向き。 */ draw(s: Sheet, k: number, q: number, edge: boolean): void }
/** 稲妻に折れた短いひび。 */
const fissure = (s: Sheet, len: number, w: number, q: number, lip: number, core = 0): void => { const pts = [-1, -0.4, 0.15, 0.6, 1].map((t, i) => ({ p: [t * len, i === 0 || i === 4 ? 0 : (rand(i, q, 5) - 0.5) * len * 0.7, 0] as const, w: (1 - Math.abs(t) * 0.75) * w + 0.5 })); s.stroke(pts.map((o) => ({ p: [o.p[0], o.p[1], 1] as const, w: o.w })), lip); s.stroke(pts, 0x0e0a08); if (core) s.stroke(pts.map((o) => ({ p: o.p, w: o.w * 0.4 })), core + GLOW); };
const blot = (s: Sheet, r: number, q: number, f: (d: number, X: number, Y: number) => number): void => s.plane(0, 0, 0, r * 1.3, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.75 + 0.5 * noise(Math.cos(a) * 1.6 + 7, Math.sin(a) * 1.6 + 7, q))); return d < 1 ? f(d, X, Y) : 0; });
export const LOOKS: Record<Omen, Look> = {
  // 地が割れていく
  crack: { gap: 19, rim: 13, size: 12, draw(s, k, q, edge) { if (edge) { fissure(s, 9, 2.6 + k * 0.5, q, EARTH[0]); if (k > 1) s.puff([0, 0, 2 + k], 2 + k * 0.5, EARTH, 0.6, q); } else { fissure(s, 5 + k * 2, 1 + k * 0.7, q, EARTH[1]); if (k === 3) for (let i = 0; i < 3; i++) s.put([(rand(i, q) - 0.5) * 14, (rand(i, q, 2) - 0.5) * 14, 5 + rand(i, q, 3) * 7], STONE[i % 2], 0, 2, 2); } } },
  // 上から落ちてくる物の影。濃くなるほど近い
  shadow: { gap: 13, rim: 10, size: 12, draw(s, k, q, edge) { blot(s, edge ? 6 : 10, q, (d, X, Y) => (dith(X, Y, (edge ? 0.7 : 0.22) + k * 0.2 - d * 0.18) ? 0x0a0a0e : 0)); if (edge && k > 1) for (let i = 0; i < 2; i++) s.put([(rand(i, q) - 0.5) * 10, 0, 1 + k * rand(i, q, 1) * 2], STONE[0], 0, 2, 1); } },
  // 刃が通る筋。土が裂けて血が滲む
  blood: { gap: 15, rim: 14, size: 13, draw(s, k, q, edge) {
    if (edge) { // 縁は線にせず、大小の滴と、土に吸われた筋が並ぶ
      const l = 3 + 6 * rand(q, 1); s.stroke([{ p: [-l, 0, 0], w: 1 }, { p: [l * 0.4, (rand(q, 2) - 0.5) * 3, 0], w: 2.4 + k * 0.6 + rand(q, 3) * 2 }, { p: [l * 0.8, 0, 0], w: 1 }], (_t, e) => (e > 0.62 ? BLOOD[3] : BLOOD[k > 2 ? 1 : 2])); s.put([l + 3, (rand(q, 5) - 0.5) * 6, 0], BLOOD[2], 0, 2, 1); if (rand(q, 6) < 0.5) s.put([-l - 2, (rand(q, 7) - 0.5) * 8, 0], BLOOD[1], 0, 1, 1);
    } else { // 中は、刃の落ちる向きに裂けた溝へ血が溜まる
      blot(s, 4 + k * 2.2 + rand(q, 4) * 3, q, (d, X, Y) => (d > 0.8 ? (dith(X, Y, 0.6) ? BLOOD[2] : 0) : d > 0.45 ? BLOOD[3] : 0x240a0c)); if (k > 0) s.stroke([{ p: [-9 - k, 0, 0], w: 0.6 }, { p: [0, (rand(q, 8) - 0.5) * 4, 0], w: 1.6 + k * 0.6 }, { p: [9 + k, 0, 0], w: 0.6 }], (_t, e) => (e > 0.6 ? BLOOD[2] : 0x120608)); if (k > 1) s.put([rand(q, 9) * 6 - 3, -1, 0], BLOOD[0], 0, 2, 1);
    } } },
  // 地の下から熱が上がり、火種が覗く
  ember: { gap: 17, rim: 11, size: 12, draw(s, k, q, edge) { if (edge) { fissure(s, 8, 3, q, 0x2a1a12, k > 0 ? FIRE[k > 2 ? 1 : 2] : FIRE[4]); if (k > 0) s.tongue([(rand(q, 2) - 0.5) * 6, 0, 0], 3 + k * 2.6, 3 + k * 0.5, FIRE, rand(q, k)); } else { blot(s, 4 + k * 1.8, q, (d, X, Y) => (dith(X, Y, 1 - d * 0.7) ? 0x17100d : 0)); s.put([0, 0, 0], FIRE[3 - Math.min(2, k)], 1, 2, 1); if (k > 1) s.tongue([rand(q, 3) * 4 - 2, 0, 0], 2 + k * 2, 3, FIRE, rand(q, k)); } } },
  // 金の灯が地に点り、上から来る裁きの縁を示す
  holy: { gap: 21, rim: 11, size: 10, draw(s, k, q, edge) { if (edge) { s.line([-5, 0, 0], [5, 0, 0], HOLY[3], 1.6); s.line([0, 0, 0], [0, 0, 3 + k * 1.6], 0xd8ccb0, 1.8); s.put([0, 0, 5 + k * 1.6], HOLY[1], 1, 2, 2 + (k >> 1)); s.put([0, 0, 4 + k * 1.6], HOLY[0], 1, 1, 1); } else { const l = 3 + k * 1.4; s.line([-l, 0, 0], [l, 0, 0], HOLY[4 - k] + GLOW, 1); s.line([0, -l, 0], [0, l, 0], HOLY[4 - k] + GLOW, 1); if (rand(q, 1) < 0.4) s.put([l + 1, l * 0.6, 0], HOLY[2], 0.8, 1, 1); } } },
  // 泥が泡立ち、草が黒く枯れる
  rot: { gap: 17, rim: 11, size: 11, draw(s, k, q, edge) { if (edge) { s.stroke([{ p: [0, 0, 0], w: 3 }, { p: [1, 0, 4 + k], w: 2.6 }, { p: [4 + k, 0, 6 + k * 2], w: 1 }], (t, e) => (t > 0.8 ? ROT[1] : e > 0.55 ? ROT[2] : ROT[4])); s.puff([-4, 0, 0], 3, [ROT[2], ROT[3], ROT[4]], 1, q); } else { blot(s, 4 + k * 2, q, (d) => (d > 0.8 ? ROT[3] : ROT[5])); if ((q + k) % 2) s.puff([2, 0, 1], 1.4 + k * 0.7, [ROT[0], ROT[1], ROT[2]], 1, q); } } },
  // 水が引き、泡と渦が寄る
  water: { gap: 19, rim: 11, size: 12, draw(s, k, q, edge) { const c = [0x9fb8bc, 0xc8dcdc, 0xe8f2f0]; if (edge) { s.stroke([{ p: [-8, 2, 0], w: 1 }, { p: [0, -2, 0], w: 2.4 + k * 0.4 }, { p: [8, 2, 0], w: 1 }], (_t, e) => (e > 0.6 ? 0x3c565c : c[Math.min(2, k)])); if (k > 1) s.put([(rand(q, 2) - 0.5) * 8, 0, 3 + k], c[2], 0, 2, 2); } else { blot(s, 5 + k * 1.6, q, (d) => (d > 0.8 ? c[Math.min(1, k)] : d > 0.62 ? 0x24383e : 0x31484e)); } } },
  // 走り抜ける道。蹄と轍の跡が前へ伸びる
  track: { gap: 15, rim: 12, size: 11, draw(s, k, q, edge) { if (edge) { s.line([-8, 1, 1], [8, 1, 1], EARTH[0], 1.4 + k * 0.4); s.line([-8, 0, 0], [8, 0, 0], 0x100c08, 2.2 + k * 0.5); if (k > 1) s.puff([0, 0, 2], 2 + k * 0.6, EARTH, 0.55, q); } else { const o = q % 2 ? 1 : -1; s.stroke([{ p: [-3, 2 * o, 0], w: 3 + k * 0.4 }, { p: [2, 3 * o, 0], w: 3.4 + k * 0.4 }, { p: [4, o, 0], w: 1 }], (_t, e) => (e > 0.7 ? EARTH[1] : 0x130e0a)); if (k > 1) s.put([0, 0, 3 + k], EARTH[0], 0, 2, 1); } } },
  // 星の落ちる所。青白い霜が目を結ぶ
  star: { gap: 21, rim: 12, size: 11, draw(s, k, q, edge) { const c = [0x4a5f8c, 0x7f9cd0, 0xb8d2f6, 0xf4f9ff], n = edge ? 3 + k : 2 + k; for (const [a, b] of [[1, 0], [0, 1], [0.6, 0.6], [0.6, -0.6]]) s.line([-a * n, -b * n, 0], [a * n, b * n, 0], c[Math.max(0, k - (a === b || a === -b ? 1 : 0))] + (k > 1 ? GLOW : 0), 1); if (edge) s.line([-6, 0, 0], [6, 0, 0], c[Math.min(2, k)], 1); if (rand(q, 3) < 0.3) s.put([6, 3, 0], c[k], 0.6, 1, 1); } },
  // 根が土を持ち上げる
  root: { gap: 18, rim: 12, size: 12, draw(s, k, q, edge) { const h = 1.5 + k * (edge ? 2 : 1.2), pts = [-1, -0.4, 0.3, 1].map((t, i) => ({ p: [t * 9, (rand(i, q) - 0.5) * 6, Math.sin((t + 1) * 1.57) * h] as const, w: 3.4 - Math.abs(t) * 2 + k * 0.3 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x140e08); s.stroke(pts, (_t, e) => (e < 0.45 ? WOOD[0] : WOOD[1])); if (k > 1 && edge) s.line([0, 0, h], [2, 0, h + k * 2], WOOD[0], 1.4); } },
  // 鎖や縄が張る線
  chain: { gap: 12, rim: 10, size: 9, draw(s, k, _q, edge) { const c = edge ? STONE : [STEEL[2], STEEL[3], STEEL[4]]; s.line([-5, 0, 0], [5, 0, 0], 0x0e0c0c, 4.4); s.stroke([{ p: [-4, 0, k * 0.6], w: 2.4 }, { p: [0, 0, k * 0.6], w: 1 }, { p: [4, 0, k * 0.6], w: 2.4 }], (_t, e) => (e > 0.5 ? c[2] : c[k > 2 ? 0 : 1])); } },
  // 撚った縄。斜めの撚り目で、鎖と見分ける
  rope: { gap: 13, rim: 10, size: 9, draw(s, k, _q, edge) { const c = edge ? [0x5c4a2c, 0x9a8150, 0xc9b27a] : [0x7a6238, 0xb89c62, 0xe6d29a]; s.line([-5, 0, 0], [5, 0, 0], 0x14100a, edge ? 4.6 : 3.6); s.line([-5, 0, k * 0.5], [5, 0, k * 0.5], c[1], edge ? 2.8 : 2); for (const x of [-4, -1, 2]) s.line([x, -1.2, k * 0.5 + 0.4], [x + 1.6, 1.2, k * 0.5 + 0.4], x === -1 && k > 1 ? c[2] : c[0], 1); } },
  // 墓が開く。骨と爪が土を押す
  bone: { gap: 19, rim: 12, size: 11, draw(s, k, q, edge) { if (edge) { s.stroke([{ p: [0, 0, 0], w: 3 }, { p: [1, 0, 3 + k * 2.4], w: 2 }, { p: [3 + k, 0, 5 + k * 3], w: 0.8 }], (_t, e) => (e > 0.55 ? BONE[2] : BONE[k > 1 ? 0 : 1])); s.puff([-2, 0, 0], 2.6, EARTH, 0.9, q); } else { fissure(s, 4 + k * 1.6, 1 + k * 0.5, q, EARTH[1]); if (k > 1) s.put([rand(q, 1) * 6 - 3, 0, 2 + k], BONE[0], 0, 1, 3); } } },
  // 立っていてよい所：乾いた石が輪に起き、中の地が明るい
  safe: { gap: 15, rim: 11, size: 11, draw(s, k, q, edge) { if (edge) { s.stroke([{ p: [0, 0, 0], w: 8 }, { p: [0.5, 0, 7 + 2 * rand(q, 1)], w: 5 }], (t, e) => (e > 0.76 ? 0x1c2028 : t > 0.7 ? 0xf0f4f2 : e > 0.2 ? 0x9aa8b4 : 0xd2dce0)); s.put([0, 0, 5], 0xa8dcff, 1, 2, 2); } else blot(s, 9, q, (d, X, Y) => (dith(X, Y, 0.62 - d * 0.4 + k * 0.03) ? 0xb4ccd4 : 0)); } },
};

/** ふつうの一打の補い：縁の土と草が、まばらに細く跳ねるだけ。線に見せない。 */
const HINT: Look = { gap: 99, rim: 15, size: 9, draw(s, k, q, edge) { if (!edge) return; const h = 3 + rand(q, 1) * 5 + (k > 2 ? 3 : 0); s.line([0, 0, 0], [(rand(q, 2) - 0.5) * 6, 0, h], 0xb8a078, 1.4); s.line([3, 0, 0], [3 + rand(q, 3) * 4, 0, h * 0.6], 0x8a7450, 1.2); s.put([-3, 0, h * 0.8], 0xe0d0a8, 0, 1, 1); s.line([-4, 1, 0], [5, 1, 0], 0x18120c, 1); } };
/** 部品の置き方：形の中に均した点と、縁に沿った点。at は現れる早さ（0 で最初から）。 */
interface Spot { x: number; y: number; a: number; edge: boolean; at: number; q: number }
function lay(t: Tell, L: Look): Spot[] {
  const out: Spot[] = [], q0 = t.id * 13;
  const span = t.shape === 'line' ? t.r * t.w * 2 : t.shape === 'arc' ? (t.w / 2) * t.r * t.r : Math.PI * (t.r * t.r - (t.shape === 'ring' ? t.w * t.w : 0));
  const gap = Math.max(L.gap, Math.sqrt(span / 170)), rim = Math.max(L.rim, L.rim * Math.sqrt(t.r / 130)); // 大きい技でも部品の数を抑える
  const push = (x: number, y: number, a: number, edge: boolean, at: number): void => { const q = out.length + q0; out.push({ x: t.x + x, y: t.y + y, a, edge, at, q }); };
  const c = Math.cos(t.dir), s = Math.sin(t.dir), turn = (u: number, v: number): [number, number] => [u * c - v * s, u * s + v * c];
  // 縁は、わずかに波打たせて切れ目を入れる（コンパスで引いた円や扇に見せない）。揺れは当たりの判定より内へだけ寄せる
  const wob = (a: number): number => 1 - 0.05 * noise(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, q0);
  const torn = t.omen === 'crack'; // 割れ目の縁は、つながって輪に見えないよう、向きも間もばらす
  const arcEdge = (r: number, a0: number, a1: number): void => { const n = Math.max(3, Math.round((Math.abs(a1 - a0) * r) / rim)); for (let i = 0; i < n; i++) { if (rand(i, q0, 9) < (torn ? 0.38 : 0.14)) continue; const a = a0 + ((a1 - a0) * (i + 0.5)) / n, d = r * wob(a); push(Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2 + (rand(i, q0, 8) - 0.5) * (torn ? 2.4 : 0.5), true, 0); } };
  const lineEdge = (u0: number, v0: number, u1: number, v1: number): void => { const len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / rim)), sg = Math.sign(v0) || 1, side = v0 === v1; for (let i = 0; i < n; i++) { if (side && rand(i, sg, q0) < 0.2) continue; const k = (i + 0.3 + 0.4 * rand(i, sg, q0 + 1)) / n, [x, y] = turn(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k - (side ? sg * rand(i, sg, q0 + 2) * Math.min(5, t.w * 0.3) : 0)); push(x, y, t.dir + Math.atan2(v1 - v0, u1 - u0) + (rand(i, sg, q0 + 3) - 0.5) * 0.55, true, side ? k * 0.35 : 0); } };
  if (t.shape === 'line') { lineEdge(4, -t.w, t.r, -t.w); lineEdge(4, t.w, t.r, t.w); /* 先の辺は引かない。中の跡がそこで切れる */ const rows = Math.max(1, Math.round((t.w * 2) / gap)), cols = Math.max(2, Math.round(t.r / gap)); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const u = ((i + 0.5) / cols) * t.r + (rand(i, j, q0) - 0.5) * gap * 0.6, v = ((j + 0.5) / rows - 0.5) * 2 * t.w * 0.8 + (rand(i, j, q0 + 1) - 0.5) * 4, [x, y] = turn(u, v); push(x, y, t.dir, false, (u / t.r) * 0.8); } return out; }
  if (t.shape === 'arc' && t.w < 6.2) {
    // 溝は一枚の絵（grooveCel）で描く。ここでは、溝に沿って起きる火種や骨だけをまばらに置く
    if (!t.omen) { arcEdge(t.r, t.dir - t.w / 2, t.dir + t.w / 2); return out; }
    const n = Math.max(4, Math.round((t.w * t.r) / 20)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = t.dir + (u - 0.5) * t.w * 0.94, r = t.r * (0.95 - 0.5 * rand(i, q0, 4) ** 2); push(Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2, rand(i, q0, 6) < 0.6, u * 0.7); }
    return out;
  }
  arcEdge(t.r, 0, 6.2832);
  const inner = t.shape === 'ring' ? t.w : 0;
  if (inner > 6) arcEdge(inner, 0, 6.2832);
  const n = Math.max(3, Math.round(span / (gap * gap)));
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, r = Math.sqrt(inner * inner + (t.r * t.r - inner * inner) * u * 0.94), a = i * 2.39996 + q0; push(Math.cos(a) * r, Math.sin(a) * r, a, false, ((r - inner) / (t.r - inner)) * 0.85); }
  return out;
}

/** 落ちてくる物の影：丸く塗らず、降ってくる者の形そのものが、当たる時へ向けて大きく濃くなる。届く広さは、縁で割れて跳ねる土が示す。 */
type Cast = NonNullable<Tell['cast']>;
const BODY: Record<Cast, (s: Sheet, n: number, col: (t: number, e: number) => number) => void> = {
  // 得物を振りかぶって落ちてくる者
  man(s, n, c) { s.stroke([{ p: [-n * 0.16, 0, 0], w: n * 0.5 }, { p: [n * 0.2, 0, 0], w: n * 0.62 }, { p: [n * 0.36, 0, 0], w: n * 0.4 }], c); s.stroke([{ p: [n * 0.46, 0, 0], w: n * 0.3 }, { p: [n * 0.58, 0, 0], w: n * 0.12 }], c); for (const v of [-1, 1]) { s.stroke([{ p: [n * 0.2, v * n * 0.26, 0], w: n * 0.22 }, { p: [n * 0.52, v * n * 0.36, 0], w: n * 0.18 }, { p: [n * 0.74, v * n * 0.06, 0], w: n * 0.16 }], c); s.stroke([{ p: [-n * 0.1, v * n * 0.12, 0], w: n * 0.26 }, { p: [-n * 0.46, v * n * 0.3, 0], w: n * 0.2 }, { p: [-n * 0.72, v * n * 0.2, 0], w: n * 0.13 }], c); } s.stroke([{ p: [n * 0.6, 0, 0], w: n * 0.07 }, { p: [n * 0.8, 0, 0], w: n * 0.19 }, { p: [n * 1.3, 0, 0], w: n * 0.21 }, { p: [n * 1.34, 0, 0], w: n * 0.08 }], c); },
  // 四つ足で跳ぶ獣
  beast(s, n, c) { s.stroke([{ p: [-n * 0.5, 0, 0], w: n * 0.3 }, { p: [n * 0.1, 0, 0], w: n * 0.52 }, { p: [n * 0.5, 0, 0], w: n * 0.3 }, { p: [n * 0.84, 0, 0], w: n * 0.1 }], c); for (const v of [-1, 1]) { s.stroke([{ p: [n * 0.24, v * n * 0.16, 0], w: n * 0.2 }, { p: [n * 0.6, v * n * 0.46, 0], w: n * 0.13 }, { p: [n * 0.92, v * n * 0.42, 0], w: n * 0.05 }], c); s.stroke([{ p: [-n * 0.36, v * n * 0.12, 0], w: n * 0.22 }, { p: [-n * 0.6, v * n * 0.46, 0], w: n * 0.13 }, { p: [-n * 0.96, v * n * 0.38, 0], w: n * 0.05 }], c); } s.stroke([{ p: [-n * 0.6, 0, 0], w: n * 0.12 }, { p: [-n * 1.1, n * 0.14, 0], w: n * 0.05 }], c); },
  // 翼を畳みかけた鳥
  bird(s, n, c) { s.stroke([{ p: [-n * 0.8, 0, 0], w: n * 0.42 }, { p: [n * 0.2, 0, 0], w: n * 0.34 }, { p: [n * 0.9, 0, 0], w: n * 0.06 }], c); for (const v of [-1, 1]) s.stroke([{ p: [n * 0.1, 0, 0], w: n * 0.5 }, { p: [n * 0.16, v * n * 0.6, 0], w: n * 0.42 }, { p: [-n * 0.5, v * n * 1.1, 0], w: n * 0.1 }], c); },
  // 角ばった石や鉄の塊
  rock(s, n, c) { s.stroke([{ p: [-n * 0.66, -n * 0.1, 0], w: n * 0.5 }, { p: [-n * 0.1, n * 0.06, 0], w: n * 1.1 }, { p: [n * 0.5, -n * 0.06, 0], w: n * 0.86 }, { p: [n * 0.76, n * 0.04, 0], w: n * 0.3 }], c); s.stroke([{ p: [0, n * 0.4, 0], w: n * 0.5 }, { p: [n * 0.2, n * 0.72, 0], w: n * 0.16 }], c); },
};
const fallCel = (cast: Cast, r: number, k: number, q: number, turn: number): Cel | null => { const R = sizeOf(r); return cel(`fall|${cast}|${R}|${k}|${q}|${turn}`, () => {
  const s = new Sheet((turn / 16) * 6.283185, R * 1.12 + 10, 14), n = R * (0.44 + k * 0.1);
  // 縁の土：割れ目が外から中へ走り、近づくほど石が跳ねる
  const m = Math.max(7, Math.round(R / 5.5));
  for (let i = 0; i < m; i++) { const a = ((i + rand(i, q) * 0.7) / m) * 6.283, d = R * (0.99 - 0.06 * rand(i, q, 1)), l = (5 + R * 0.12 * rand(i, q, 2)) * (0.7 + k * 0.22), b = a + (rand(i, q, 3) - 0.5) * 0.9, x = Math.cos(a) * d, y = Math.sin(a) * d, x1 = x - Math.cos(b) * l, y1 = y - Math.sin(b) * l, mx = (x + x1) / 2 - Math.sin(a) * 3 * (rand(i, q, 4) - 0.5), my = (y + y1) / 2 + Math.cos(a) * 3 * (rand(i, q, 4) - 0.5), w = 1.6 + k * 0.6 + rand(i, q, 5) * 1.6;
    s.stroke([{ p: [x, y, 1], w }, { p: [mx, my, 1], w: w * 0.8 }, { p: [x1, y1, 1], w: 0.6 }], EARTH[0]); s.stroke([{ p: [x, y, 0], w }, { p: [mx, my, 0], w: w * 0.8 }, { p: [x1, y1, 0], w: 0.6 }], 0x0e0a08);
    if (k > 0 && i % 2 === 0) { const z = k * 3.4 * rand(i, q, 6); s.put([x, y, z + 1], STONE[0], 0, 2, 1); s.put([x, y, z], STONE[2], 0, 2, 1); } }
  const c = [0.5, 0.68, 0.86, 1][k];
  BODY[cast](s, n * 1.12, (t, e) => (e > 0.5 && rand(Math.floor(t * 40), Math.floor(e * 9), q) < 0.55 ? 0x14110f : 0)); // 半影はまばらに
  BODY[cast](s, n, (t, e) => (rand(Math.floor(t * 60), Math.floor(e * 7), q + 3) < c ? 0x08080c : 0));
  return s; }); };
/** 薙ぐ刃の道：弧に沿った長い溝が、刃の来る側から先へ何本も削れていく。扇の辺や縁の線は引かない。 */
const GROOVE: Partial<Record<Omen, readonly [number, number, number]>> = { blood: [0x1c080a, BLOOD[3], BLOOD[2]], ember: [0x17100d, 0x3a2014, FIRE[2] + GLOW], holy: [0x2a2418, 0x6a5a38, HOLY[1] + GLOW], rot: [ROT[5], ROT[3], ROT[2]], water: [0x24383e, 0x3c565c, 0xb8d0d2], star: [0x161c2c, 0x4a5f8c, 0xb8d2f6 + GLOW], chain: [0x0e0c0c, STONE[2], STEEL[1]], root: [0x140e08, WOOD[1], WOOD[0]], bone: [0x130e0a, EARTH[1], BONE[1]] };
const grooveCel = (omen: Omen, r: number, w: number, k: number, q: number, turn: number): Cel | null => { const R = sizeOf(r), W = Math.round(w * 5) / 5; return cel(`groove|${omen}|${R}|${W}|${k}|${q}|${turn}`, () => {
  const s = new Sheet((turn / 32) * 6.283185, R + 6, 12), [deep, lip, hot] = GROOVE[omen] ?? [0x120d09, EARTH[1], EARTH[0]], n = Math.max(5, Math.round(R / 11));
  for (let i = 0; i < n; i++) {
    const far = i < 2, d = R * (far ? 0.965 - i * 0.07 : 0.9 - 0.62 * ((i - 1) / (n - 1))) - rand(i, q, 1) * 3, half = W / 2, a0 = -half * (far ? 1 : 0.98 - 0.5 * rand(i, q, 2)), full = far ? half : half * (0.5 + 0.5 * rand(i, q, 3)), a1 = a0 + (full - a0) * [0.42, 0.7, 0.9, 1][k], m = Math.max(6, Math.round(((a1 - a0) * d) / 9)), fat = (far ? 3.4 : 1.8) + k * 0.5 + rand(i, q, 4) * 1.8;
    const pts = Array.from({ length: m + 1 }, (_, j) => { const t = j / m, a = a0 + (a1 - a0) * t, e = d + (rand(j, i, q) - 0.5) * 3 + Math.sin(t * 5 + i) * 1.6; return { p: [Math.cos(a) * e, Math.sin(a) * e, 0] as const, w: Math.sin(Math.min(1, t * 1.12 + 0.03) * 3.0) * fat * (0.7 + 0.6 * rand(j, i, q + 5)) + 0.5 }; });
    s.stroke(pts.map((o) => ({ p: [o.p[0], o.p[1], 1.2] as const, w: o.w })), lip); s.stroke(pts, deep);
    s.stroke(pts.map((o) => ({ p: o.p, w: o.w * 0.34 })), (t) => (rand(Math.floor(t * 26), i, q + 7) < 0.3 + k * 0.12 ? hot : 0));
    for (let j = 1; j < pts.length; j += 2) if (rand(j, i, q + 9) < 0.5) { const o = pts[j].p; s.put([o[0] * 1.02, o[1] * 1.02, 1 + (k > 1 ? rand(j, i, 3) * k * 2 : 0)], lip, 0, 2, 2); }
  }
  return s; }); };
const LAID = new WeakMap<Tell, Spot[]>();
/** 予兆を地面に描く。only は、ふつうの攻撃にも印を出すか（設定）。 */
export function drawOmens(ctx: Scene, e: Emission, cam: Camera, sc: number, night: number, tells: readonly Tell[], o: { all: boolean; glow: boolean; hidden: (t: Tell) => boolean }): void {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = cam.zoom;
  for (const t of tells) {
    const at = Math.min(1, t.t / Math.max(0.01, t.dur));
    if (!t.omen) { // ふつうの一打：構えが隠れる時（か設定で出す時）だけ、当たる直前に縁の草と土が細く跳ねる
      if (!o.all && !(t.dur - t.t < 0.28 && o.hidden(t))) continue;
    }
    const L = t.omen ? LOOKS[t.omen] : HINT, p0 = cam.toScreen(t.x, t.y), R = (t.r + 20) * k;
    if (p0.x < -R || p0.y < -R || p0.x > W + R || p0.y > H + R) continue;
    let spots = LAID.get(t); if (!spots) LAID.set(t, (spots = lay(t, L)));
    const stage = Math.min(STAGES - 1, Math.floor(at * STAGES));
    ctx.globalAlpha = 1;
    if (t.omen === 'shadow' && t.shape === 'circle') { const c = fallCel(t.cast ?? 'rock', t.r, stage, t.id % 3, turnOf(t.dir + cam.angle, 16)); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, 0); continue; }
    if (t.omen && t.shape === 'arc' && t.w < 6.2) { const c = grooveCel(t.omen, t.r, t.w, stage, t.id % 3, turnOf(t.dir + cam.angle, 32)); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, o.glow ? 0.25 + 0.75 * night : 0); if (t.omen === 'track') continue; }
    for (const s of spots) {
      if (!t.omen && !s.edge) continue;
      if (s.at > at * 1.15 && (!s.edge || t.shape === 'arc')) continue;
      const p = cam.toScreen(s.x, s.y); if (p.x < -40 || p.y < -40 || p.x > W + 40 || p.y > H + 40) continue;
      const st = s.edge ? stage : Math.min(stage, Math.max(0, Math.floor((at - s.at * 0.8) * STAGES * 1.3))), c = stamp(L, t.omen ?? 'hint', st, s, cam.angle);
      if (c) put(ctx, e, c, p.x, p.y, k, sc, t.omen ? 1 : 0.85, o.glow ? 0.25 + 0.75 * night : 0);
    }
    ctx.globalAlpha = 1;
  }
}
function stamp(L: Look, name: string, st: number, s: Spot, angle: number): Cel | null { const q = Math.abs(s.q) % 4, a = turnOf(s.a + angle, 16); return cel(`o|${name}|${st}|${q}|${a}|${s.edge ? 1 : 0}`, () => { const h = new Sheet((a / 16) * 6.283185, L.size + 4, 26); L.draw(h, st, q + 1, s.edge); return h; }); }

/** コマを画面に置く。glow は光る画素の強さ。 */
export function put(ctx: Scene, e: Emission, c: Cel, x: number, y: number, k: number, sc: number, a: number, glow: number): void {
  const dx = Math.round(x - c.ax * k), dy = Math.round(y - c.ay * k), w = c.tile.width * k, h = c.tile.height * k;
  if (dx + w < 0 || dy + h < 0 || dx > ctx.canvas.width || dy > ctx.canvas.height) return;
  ctx.globalAlpha = a; c.tile.draw(ctx, dx, dy, w, h); ctx.globalAlpha = 1;
  if (c.glow && glow > 0) e.tile(c.glow, dx * sc, dy * sc, w * sc, h * sc, a * glow);
}
export { sizeOf };
