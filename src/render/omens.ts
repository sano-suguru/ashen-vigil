// 大技の予兆。図形を塗らず、これから起きることの兆し（ひび・落ちてくる影・滲む血・火種）を、危ない所の地面に絵の部品で敷く。
// 縁から先に現れて、危ない範囲がすぐ読める。中は当たる時へ向けて満ち、当たる直前に部品そのものが変わる。
import { tokenCel, sweepLight, listening } from './challenge-signs';
import { holdingSill } from '../game/calls/common';
import { starAt } from '../game/observatory';
import { seesFlame } from '../game/holds';
import type { Game } from '../game/game';
import type { Omen, Tell } from '../game/types';
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Emission } from './layers';
import { GLOW, Sheet, cel, noise, rand, sizeOf, turnOf, dith, type Cel } from './cels';
import { BLOOD, BONE, EARTH, FIRE, ROT, STEEL, STONE, WOOD, chip as chipAt, deck, gibbet, hangRope } from './strikes';
import { GUTTER, MURK, TALLOW } from './foestrikes';
import { flyCel } from './hazards';
import { inShape } from '../game/combat';

const STAGES = 4;
const chip = (s: Sheet, p: readonly [number, number, number], k: number, ramp: readonly number[], q: number): void => { const [X, Y] = s.at(p as [number, number, number]); chipAt(s, X, Y, k, q, ramp); };
interface Look { /** 部品の間隔（中・縁）。 */ gap: number; rim: number; size: number; /** 部品の絵。k は満ちた段 0..3、edge は縁の部品か。x は縁に沿う向き。 */ draw(s: Sheet, k: number, q: number, edge: boolean): void }
/** 稲妻に折れた短いひび。 */
const fissure = (s: Sheet, len: number, w: number, q: number, lip: number, core = 0): void => { const pts = [-1, -0.4, 0.15, 0.6, 1].map((t, i) => ({ p: [t * len, i === 0 || i === 4 ? 0 : (rand(i, q, 5) - 0.5) * len * 0.7, 0] as const, w: (1 - Math.abs(t) * 0.75) * w + 0.5 })); s.stroke(pts.map((o) => ({ p: [o.p[0], o.p[1], 1] as const, w: o.w })), lip); s.stroke(pts, 0x0e0a08); if (core) s.stroke(pts.map((o) => ({ p: o.p, w: o.w * 0.4 })), core + GLOW); };
const blot = (s: Sheet, r: number, q: number, f: (d: number, X: number, Y: number) => number): void => s.plane(0, 0, 0, r * 1.3, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.75 + 0.5 * noise(Math.cos(a) * 1.6 + 7, Math.sin(a) * 1.6 + 7, q))); return d < 1 ? f(d, X, Y) : 0; });
/** 揃って浮き出る床の板。どの主の間でも、平らで揃った面が「立っていてよい所」。人物より明るくすると、主人公が沈む。mark は面の上の細工。 */
const floor = (c: readonly [number, number, number], o: { w?: number; h?: number; ink?: number; mark?(x: number, y: number, q: number, edge: boolean): number } = {}): Look => ({ gap: 13, rim: 13, size: 12, draw(s, k, q, edge) { const w = (o.w ?? 5.6) + (edge ? 1 : 0), h = (o.h ?? 4.6) + (edge ? 0.4 : 0), z = edge ? 2.4 : 0.8, dim = k > 1 ? 0 : 1;
  s.plane(0, 0, 0, 12, (x, y) => (Math.abs(x) < w + 0.8 && Math.abs(y) < h + 1 ? o.ink ?? 0x2b3236 : 0)); s.plane(z, 0, 0, 12, (x, y, X, Y) => { const e = 0.7 * noise(x * 0.5 + 9, y * 0.5 + 9, q); if (Math.abs(x) > w - e || Math.abs(y) > h - e) return 0; const m = o.mark?.(x, y, q, edge); if (m) return m; return x * s.s + y * s.c < -h * 0.45 ? c[dim] : noise(X * 0.3 + 40, Y * 0.4 + 40, q) > 0.66 ? c[2] : c[1]; }); } });
/** noose は部品を敷かず、台ごとに一枚の絵（nooseCel）で描く。 */
export const LOOKS: Record<Exclude<Omen, 'noose'>, Look> = {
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
  // 地の下から熱が上がり、火種が覗く。縁は光る線でつながず、焦げた塊と高さの揃わない火に切る
  ember: { gap: 17, rim: 12, size: 13, draw(s, k, q, edge) {
    // 黒い焦げを主にして、熾きは割れ目にだけ覗かせる。面を黄色い粒で埋めると、砂目の図形に見える
    const seam = 0.8 - k * 0.03, coal = (X: number, Y: number): number => { const v = noise(X * 0.34 + 40, Y * 0.5 + 40, q); return v > seam + 0.1 && k > 1 ? FIRE[2] + GLOW : v > seam ? FIRE[k > 0 ? 3 : 4] + GLOW : v > seam - 0.07 ? 0x4a1c12 : v < 0.3 ? 0x251a14 : 0x130e0b; };
    if (edge) { const x = (rand(q, 6) - 0.5) * 6, y = (rand(q, 7) - 0.5) * 7; blot(s, 4.5 + k * 0.8 + rand(q, 8) * 2, q, (d, X, Y) => (d > 0.75 ? (dith(X, Y, 0.6) ? 0x2a1a12 : 0) : coal(X, Y))); chip(s, [x, y, 1], 2 + rand(q, 9) * 1.6, [0x4a3a30, 0x2a201a, 0x17110d], q); if (k > 0 && q % 4 !== 1) s.tongue([x, y, 1], (2 + k * 3.4) * (0.5 + 0.9 * rand(q, 10)), 3 + k * 0.8, FIRE, rand(q, k)); }
    else { blot(s, 5 + k * 1.7, q, (d, X, Y) => (dith(X, Y, 1.1 - d * 0.7) ? coal(X, Y) : 0)); if (k > 0 && q % 3) s.tongue([rand(q, 3) * 8 - 4, 0, 0], (2 + k * 2.6) * (0.5 + 0.9 * rand(q, 4)), 3.2 + k * 0.4, FIRE, rand(q, k)); } } },
  // 逆さに突き立った黒い蝋燭：火は根元でくすぶり、煤けた蝋が流れる。金の灯を立てる主人公の祈りと、色でも形でも取り違えないようにする
  holy: { gap: 20, rim: 14, size: 13, draw(s, k, q, edge) {
    if (edge) { const h = 7 + k * 1.7 + 3 * rand(q, 3), l = (rand(q, 4) - 0.5) * 5; blot(s, 5.4 + k * 0.7, q, (d, X, Y) => (d > 0.74 ? (dith(X, Y, 0.7) ? 0x17131a : 0) : d > 0.5 ? TALLOW[3] : TALLOW[2])); for (const v of [-1, 1]) s.tongue([v * 1.6, 0, 0], 2.4 + k * 1.5 + rand(q, v + 5), 3.4, GUTTER, rand(q, k + v)); s.blade([0, 0, 0.5], [l, 0, h], (t) => 0.8 + t * 1.7, (t, v) => (t > 0.88 ? 0x7c7288 : v < -0.35 ? 0x564c60 : v < 0.35 ? 0x2c2632 : 0x19151d), 0x08070a); s.line([l - 1, 0, h - 1], [l * 0.5 - 1, 0, h * (0.62 - k * 0.1)], TALLOW[1], 1.3); }
    else { const n = 4 + k * 2.4; s.stroke([{ p: [-n, 0, 0], w: 2 }, { p: [-n * 0.2, (rand(q, 5) - 0.5) * 5, 0], w: 3.4 + k * 1.2 }, { p: [n * 0.6, (rand(q, 6) - 0.5) * 4, 0], w: 2.6 + k * 0.6 }, { p: [n, (rand(q, 7) - 0.5) * 6, 0], w: 1 }], (t, e) => (e > 0.72 ? 0x17131a : e > 0.4 ? TALLOW[3] : t > 0.3 && k > 1 ? TALLOW[1] : TALLOW[2])); if (k > 1 && q % 2) s.tongue([rand(q, 8) * 4 - 2, 0, 1], 1 + k * 1.6, 3, GUTTER, rand(q, k)); } } },
  // 泥が泡立ち、草が黒く枯れる
  rot: { gap: 17, rim: 11, size: 11, draw(s, k, q, edge) { if (edge) { s.stroke([{ p: [0, 0, 0], w: 3 }, { p: [1, 0, 4 + k], w: 2.6 }, { p: [4 + k, 0, 6 + k * 2], w: 1 }], (t, e) => (t > 0.8 ? ROT[1] : e > 0.55 ? ROT[2] : ROT[4])); s.puff([-4, 0, 0], 3, [ROT[2], ROT[3], ROT[4]], 1, q); } else { blot(s, 4 + k * 2, q, (d) => (d > 0.8 ? ROT[3] : ROT[5])); if ((q + k) % 2) s.puff([2, 0, 1], 1.4 + k * 0.7, [ROT[0], ROT[1], ROT[2]], 1, q); } } },
  // 地の下から濁った水が滲み、泡立って盛り上がる。白い波の線で囲まない
  water: { gap: 17, rim: 12, size: 13, draw(s, k, q, edge) {
    blot(s, (edge ? 5.4 : 6.4) + k * 1.3, q, (d, X, Y) => (d > 0.82 ? (dith(X, Y, 0.65) ? MURK[4] : 0) : noise(X * 0.22 + 40, Y * 0.5 + 40 + k, q) > 0.68 ? MURK[2] : dith(X, Y, 0.55) ? MURK[4] : MURK[3]));
    if (edge && k > 0) s.puff([0, 0, k * 0.8], 2.4 + k * 1.1, [MURK[1], MURK[2], MURK[3], MURK[4]], 1, q);
    const n = edge ? 2 + k : 1 + (k >> 1); for (let i = 0; i < n; i++) { const [X, Y] = s.at([(rand(i, q, 2) - 0.5) * 13, (rand(i, q, 3) - 0.5) * 9, (edge ? k * 2 : k * 0.7) * rand(i, q, 4)]), x = Math.round(X), y = Math.round(Y); s.dot(x, y, MURK[i % 2]); if (rand(i, q, 5) < 0.6) { s.dot(x + 1, y, MURK[1]); s.dot(x, y + 1, MURK[2]); s.dot(x + 1, y + 1, MURK[3]); } } } },
  // 走り抜ける道：蹄の跡が互い違いに前へ伸びる。荷車と虫は SPECIAL が別の跡を描く
  track: { gap: 16, rim: 19, size: 11, draw(s, k, q, edge) { if (edge) { for (let i = 0; i < 2; i++) chip(s, [(rand(i, q) - 0.5) * 12, (rand(i, q, 2) - 0.5) * 5, k * 1.6 * rand(i, q, 3)], 1.6 + rand(i, q, 4) * 1.4, EARTH, q + i); } else hoof(s, 4.4 + k * 0.5, k); } },
  // 星の落ちる所。土が凍り、薄い氷の板が起きる
  star: { gap: 14, rim: 15, size: 11, draw(s, k, q, edge) { const c = [0xf4f9ff, 0xb8d2f6, 0x7f9cd0, 0x4a5f8c, 0x26324c]; blot(s, 3.6 + k * 1.4, q, (d, X, Y) => (d > 0.7 ? (dith(X, Y, 0.7) ? c[3] : 0) : noise(X * 0.4 + 9, Y * 0.6 + 9, q) > 0.5 ? c[3] : c[4])); const n = edge ? 3 : 1; for (let i = 0; i < n; i++) { const a = rand(i, q) * 6.283, h = (edge ? 3 : 1.6) + k * (edge ? 2.2 : 1.4) * (0.5 + rand(i, q, 2)); s.blade([(i - 1) * 3.4, (rand(i, q, 3) - 0.5) * 4, 0], [(i - 1) * 3.4 + Math.cos(a) * h * 0.5, Math.sin(a) * h * 0.4, h], (t) => 1.9 * (1 - t) + 0.3, (t, v) => (t > 0.75 && k > 1 ? c[0] + GLOW : v < 0 ? c[1] : c[2])); } } },
  // 根が土を持ち上げる
  root: { gap: 18, rim: 12, size: 12, draw(s, k, q, edge) { const h = 1.5 + k * (edge ? 2 : 1.2), pts = [-1, -0.4, 0.3, 1].map((t, i) => ({ p: [t * 9, (rand(i, q) - 0.5) * 6, Math.sin((t + 1) * 1.57) * h] as const, w: 3.4 - Math.abs(t) * 2 + k * 0.3 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x140e08); s.stroke(pts, (_t, e) => (e < 0.45 ? WOOD[0] : WOOD[1])); if (k > 1 && edge) s.line([0, 0, h], [2, 0, h + k * 2], WOOD[0], 1.4); } },
  // 鎖や縄が張る線
  chain: { gap: 12, rim: 10, size: 9, draw(s, k, _q, edge) { const c = edge ? STONE : [STEEL[2], STEEL[3], STEEL[4]]; s.line([-5, 0, 0], [5, 0, 0], 0x0e0c0c, 4.4); s.stroke([{ p: [-4, 0, k * 0.6], w: 2.4 }, { p: [0, 0, k * 0.6], w: 1 }, { p: [4, 0, k * 0.6], w: 2.4 }], (_t, e) => (e > 0.5 ? c[2] : c[k > 2 ? 0 : 1])); } },
  // 撚った縄。斜めの撚り目で、鎖と見分ける
  rope: { gap: 13, rim: 10, size: 9, draw(s, k, _q, edge) { const c = edge ? [0x5c4a2c, 0x9a8150, 0xc9b27a] : [0x7a6238, 0xb89c62, 0xe6d29a]; s.line([-5, 0, 0], [5, 0, 0], 0x14100a, edge ? 4.6 : 3.6); s.line([-5, 0, k * 0.5], [5, 0, k * 0.5], c[1], edge ? 2.8 : 2); for (const x of [-4, -1, 2]) s.line([x, -1.2, k * 0.5 + 0.4], [x + 1.6, 1.2, k * 0.5 + 0.4], x === -1 && k > 1 ? c[2] : c[0], 1); } },
  // 墓が開く。骨と爪が土を押す
  bone: { gap: 19, rim: 12, size: 11, draw(s, k, q, edge) { if (edge) { s.stroke([{ p: [0, 0, 0], w: 3 }, { p: [1, 0, 3 + k * 2.4], w: 2 }, { p: [3 + k, 0, 5 + k * 3], w: 0.8 }], (_t, e) => (e > 0.55 ? BONE[2] : BONE[k > 1 ? 0 : 1])); s.puff([-2, 0, 0], 2.6, EARTH, 0.9, q); } else { fissure(s, 4 + k * 1.6, 1 + k * 0.5, q, EARTH[1]); if (k > 1) s.put([rand(q, 1) * 6 - 3, 0, 2 + k], BONE[0], 0, 1, 3); } } },
  // 立っていてよい所：荒れない地に、乾いた敷石が揃って浮き出る。兆しの物（蝋燭・ひび・火）と違い、平らで動かない
  safe: floor([0xa6b0b2, 0x7d8a90, 0x5f6b72]),
};

/** 蹄の跡：後ろの開いた半月の窪みと、前へ押された土。 */
function hoof(s: Sheet, n: number, k: number): void { const pts = Array.from({ length: 9 }, (_, i) => { const a = -2.3 + (i / 8) * 4.6; return { p: [Math.cos(a) * n, Math.sin(a) * n * 0.86, 0] as const, w: n * 0.52 * (0.6 + 0.4 * Math.cos(a * 0.6)) }; }); s.stroke(pts.map((o) => ({ p: [o.p[0] + 1.4, o.p[1], 0] as const, w: o.w + 1.2 })), EARTH[k > 1 ? 0 : 1]); s.stroke(pts, 0x120d09); }
/** 足跡の並び。縁には蹴り上げた土くれを散らす。 */
const FEET = (print: (s: Sheet, k: number, q: number) => void): Look => ({ gap: 17, rim: 19, size: 15, draw(s, k, q, edge) { if (edge) LOOKS.track.draw(s, k, q, true); else print(s, k, q); } });
/** 敵ごとの、道と踏み跡の絵。同じ絵を使い回すと、何が来るのかを地面から読めない。 */
const SPECIAL: Record<string, Look> = {
  // 難破船が顎を開ける前、小さな空気の泡が外から噛み跡の中へ集まる。
  'water:keel': { gap: 15, rim: 10, size: 12, draw(s, k, q, edge) {
    const d = 3.5 + rand(q, 7) * 2 + k * 0.95;
    blot(s, d + 1, q, (r, x, y) => r > 0.79 && !dith(x, y, 0.45) ? 0 : r > 0.58 ? 0x183036 : 0x244749);
    if (edge) {
      const w = d * 0.92;
      s.stroke([{p:[-w,1,0],w:1},{p:[0,-1,0],w:1.5+0.39*k},{p:[w,1,0],w:0.3}],
        k < 2 ? 0x76aba6 : 0xb2dacf);
    }
    for (let i = 0; i < 1 + k; i++) {
      const x = (rand(q, i) - 0.5) * d, y = (rand(i, q) - 0.5) * d, z = (i + 1) * (k * 0.56 + 0.33);
      s.put([x,y,z], 0x628e87, 0, 2);
      s.put([x-0.5,y,z+1], 0xd5f2dc, 0.09, 1);
    }
  } },
  // 拳が砕く二本の帯。縁に鉄滓が立ち、踏み残した地面との境を白い小口で示す。
  'crack:kiln': { gap: 18, rim: 12, size: 13, draw(s, k, q, edge) {
    LOOKS.crack.draw(s,k,q,edge);
    if (!edge && k < 2) return;
    const h = 2.5 + k * 1.4 + rand(q, 3) * 2;
    const u = (rand(q, 8) - 0.5) * 4;
    s.line([-3, 0, 0], [3, 0, 0], 0x221b17, 4, 4);
    s.line([0,0,0], [u,0,h], 0x584137, 4.5, 3.1);
    s.line([u-1,0,h], [u+1,0,h], k>1 ? 0xffdea2 : 0xbf9a6a, 1.5, 1.5);
    if (k >= 2) s.line([u+1,0,h-1], [3,0,0], FIRE[2] + GLOW, 1, 2);
  } },
  // 炉の口から飛んだ燠。赤い筋を縁に置き、拳の跡と混ぜない。
  'ember:kiln': { gap: 17, rim: 12, size: 13, draw(s, k, q, edge) {
    LOOKS.ember.draw(s,k,q,edge);
    if (edge) {
      s.line([-5,0,0], [4,1,0], 0x391909, 4, 2.5);
      s.line([-4,0,1], [4,1,1], FIRE[k>=2 ? 1 : 2]+GLOW, 0.7, 1.9);
    } else if (q%3 !== 0) {
      s.tongue([0,0,0], 3 + k*2, 4, FIRE, rand(q,k));
    }
  } },
  // 仕掛けた火薬。火の走る先は床の導火線で読めるように、内側は煙の下にわずかな火花を散らす。
  'ember:powder': { gap: 39, rim: 14, size: 11, draw(s, k, q, edge) {
    if (edge) { LOOKS.ember.draw(s, k, q, true); return; }
    blot(s, 3 + k * 0.72, q, (d, x, y) => d < 0.75 && dith(x, y, 0.83 - d * 0.31) ? 0x251a17 : 0);
    if (k > 0) {
      const x = rand(q, 1) * 4 - 2;
      s.line([0, 0, 0], [x, -1, 1], FIRE[3] + GLOW, 1.35, 0.5);
      if (k === 3 && q % 3 === 0) s.tongue([x, 0, 1], 3.3, 2.6, FIRE, rand(q, k));
    }
  } },
  // 運河にだけ張る薄い鏡。端のさざ波から、返す刃の幅と向きを先に知らせる。
  'water:wraith': {gap:12,rim:8,size:10,draw(s,k,q,edge){
    blot(s,(edge?4:6)+0.4*k,q,(d,X,Y)=>{
      if (d>0.83 && !dith(X,Y,0.5))return 0;
      const glint=(Y+q+k+Math.round(X*0.2))%5===0;
      if (glint && d<0.72 && !edge)return k>1?GLOW+0x61969b:0x578486;
      return dith(X,Y,0.52)?0x19303a:0x0c1925;
    });
    if (edge) {
      const z=k+rand(q,3)*1.5;
      s.line([-3,-1,0],[0,0,z],0x274e60,1.6);
      s.line([0,0,z],[3,0,0],GLOW+(k>1?0xafe2d8:0x619ea5),1.1);
    }
  }},
  // 足で駆ける者は、その足の形で跡を残す。蹄は馬だけ
  ...Object.fromEntries(['warden', 'firstkeeper', 'nameless', 'swordchild', 'rammer', 'wickman'].map((who) => [`track:${who}`, FEET((s, k, q) => { // 引きずった靴：踵と爪先が分かれ、前へ土が寄る
    for (const [x, n] of [[-4.6, 4.4], [2.4, 6]] as const) { s.stroke([{ p: [x - 1, 0, 1.2], w: n + 1.6 }, { p: [x + 2, 0, 1.2], w: n + 1.6 }], EARTH[k > 1 ? 0 : 1]); s.stroke([{ p: [x - 1, 0, 0], w: n }, { p: [x + 2, 0, 0], w: n }], 0x120d09); } s.line([-14, rand(q, 1) * 2 - 1, 0], [-8, 0, 0], 0x1c150e, 1.6); })])),
  'track:manor': FEET((s, k) => { const n = 1 + k * 0.05; s.stroke([{ p: [-3, 0, 0], w: 7 * n }, { p: [1, 0, 0], w: 8 * n }], (_t, e) => (e > 0.8 ? EARTH[0] : 0x120d09)); for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.5, c = Math.cos(a), t = Math.sin(a); s.stroke([{ p: [c * 7, t * 8, 0], w: 3.4 }, { p: [c * 9, t * 9, 0], w: 3 }], 0x120d09); s.line([c * 10, t * 10, 0], [c * (14 + k), t * 12, 0], k > 1 ? 0x5a1516 : 0x120d09, 1.4, 0.6); } }),
  // 蜘蛛の脚：尖った先が、斜めに深く刺さった穴
  'track:broodmother': FEET((s, k, q) => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 9 + rand(i, q) * 3, y = (rand(i, q, 1) - 0.5) * 9; s.stroke([{ p: [x - 4, y, 1.4], w: 1.4 }, { p: [x + 1, y, 1.4], w: 5 + k * 0.5 }], EARTH[k > 1 ? 0 : 1]); s.stroke([{ p: [x - 4, y, 0], w: 1 }, { p: [x + 1.4, y, 0], w: 4.4 + k * 0.5 }], 0x0e0a07); } }),
  // 渡し守：舳先が分ける水
  // 荷車：板の継ぎ目が残る二本の轍
  'track:cart': { gap: 11, rim: 11, size: 13, draw(s, k, q, edge) { if (!edge) { if (k > 1) chip(s, [0, 0, k * rand(q, 1) * 2], 1.6 + rand(q, 2) * 1.2, WOOD, q); return; } const w = 3 + k * 0.8; s.plane(0, 0, 0, 14, (x, y, X, Y) => { const e = (y + 1.4 * (noise(x * 0.3 + 40, 9, q) - 0.5)) / w; if (Math.abs(x) > 6.5) return 0; const a = Math.abs(e); if (a > 1.7) return 0; if (a > 1) return noise(x * 0.35 + 9, e + 9, q + 3) > 0.5 ? EARTH[e < 0 ? 0 : 1] : 0; return q % 2 && Math.abs(x - e * 2) < 0.8 ? EARTH[2] : a > 0.6 && e > 0 ? (dith(X, Y, 0.5) ? EARTH[2] : 0x1c150e) : 0x120d09; }); if (k > 1 && q % 3 === 0) chip(s, [0, w + 3, 2 + k * rand(q, 4)], 1.4 + rand(q, 5) * 1.4, EARTH, q); } },
  // 虫：転がる殻が土を均した、幅いっぱいの圧し跡。殻の節の形が三日月に並ぶ
  'track:beetle': { gap: 8, rim: 99, size: 18, draw(s, k, q) { const W = 12; s.plane(0, 0, 0, 18, (x, y, X, Y) => { const e = Math.abs(y) / W; if (e > 1.2) return 0; const u = x + e * e * 6; if (Math.abs(u) > 4.2) return 0; if (e > 0.94) return noise(x * 0.5 + 9, y + 9, q) > 0.4 ? EARTH[y < 0 ? 0 : 1] : 0; return u > 2.4 ? EARTH[k > 1 ? 0 : 1] : u > 1 ? EARTH[2] : dith(X, Y, 0.45 + k * 0.18) ? 0x17110b : 0; }); } },
  // 剣の塚：割れ目から、錆びた切っ先が突き出てくる
  'crack:swordheap': { gap: 18, rim: 13, size: 12, draw(s, k, q, edge) { fissure(s, 5 + k, 1.6 + k * 0.5, q, EARTH[1]); const n = edge ? 2 : 1; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 7 + (rand(i, q) - 0.5) * 3, l = (rand(i, q, 2) - 0.5) * 6, h = (edge ? 3 : 1.5) + k * (edge ? 3.6 : 2.4) * (0.6 + 0.6 * rand(i, q, 3)); s.blade([x, 0, 0], [x + l, 0, h], (t) => 1.9 * (1 - t) ** 0.8 + 0.2, (t, v) => (t > 0.78 && k > 2 ? 0xe4ece8 : v < -0.25 ? 0x9ca4a2 : rand(Math.floor(t * 9), q, i) < 0.3 ? 0x7a4232 : v < 0.3 ? 0x666c6c : 0x434748), 0x14100d); } } },
  // 鐘守り：鐘の音に押され、草の付いた土が畝になって持ち上がる
  'crack:toller': { gap: 17, rim: 13, size: 13, draw(s, k, q, edge) { const h = edge ? 2 + k * 2.4 + 2 * rand(q, 1) : 0; if (edge) { s.stroke([{ p: [-8, 2, 0], w: 3 }, { p: [0, 2, 0], w: 6 }, { p: [8, 2, 0], w: 3 }], 0x120d09); s.stroke([{ p: [-7, 0, 0], w: 3 }, { p: [-2, 0, h * 0.8], w: 6 }, { p: [3, 0, h], w: 6 }, { p: [7, 0, 0], w: 3 }], (_t, e) => (e > 0.74 ? 0x1c150f : e > 0.4 ? EARTH[2] : EARTH[1])); for (let i = 0; i < 5; i++) s.line([-5 + i * 2.4, 0, h + 1], [-5 + i * 2.4 + (rand(i, q, 2) - 0.5) * 3, 0, h + 3.5 + 2 * rand(i, q, 3)], i % 2 ? 0x7c8a4e : 0x566036, 1); } else for (let i = 0; i < 2 + (k >> 1); i++) { const x = (rand(i, q, 4) - 0.5) * 16, y = (rand(i, q, 5) - 0.5) * 12; s.put([x, y, 0], 0x17110b, 0, 3, 1); chip(s, [x, y, k * 2.2 * rand(i, q, 6)], 1.4 + rand(i, q, 7) * 1.4, rand(i, q, 8) < 0.5 ? STONE : EARTH, q + i); } } },
  // 最初の番人：夜を数えて、床に彫り込んだ長い溝
  'crack:firstkeeper': { gap: 17, rim: 17, size: 14, draw(s, k, q, edge) { if (edge) { for (let i = 0; i < 2; i++) chip(s, [(rand(i, q) - 0.5) * 14, (rand(i, q, 2) - 0.5) * 5, k * 1.8 * rand(i, q, 3)], 1.4 + rand(i, q, 4) * 1.5, STONE, q + i); return; } const w = 3 + k * 1.1; s.stroke([{ p: [-12, 0, 1.2], w }, { p: [0, rand(q, 1) - 0.5, 1.2], w: w * 1.2 }, { p: [12, 0, 1.2], w }], STONE[k > 1 ? 0 : 1]); s.stroke([{ p: [-13, 0, 0], w }, { p: [0, rand(q, 1) - 0.5, 0], w: w * 1.2 }, { p: [13, 0, 0], w }], (_t, e) => (e > 0.7 ? STONE[3] : 0x0e0b0a)); } },
  // 鐘：音に震えて跳ねる砂利。輪の線にせず、粒の群れが波のように並ぶ
  'crack:bell': { gap: 17, rim: 10, size: 10, draw(s, k, q, edge) { if (!edge && q % 3) { for (let i = 0; i < 3; i++) s.put([(rand(i, q, 6) - 0.5) * 16, (rand(i, q, 7) - 0.5) * 12, 0], rand(i, q, 8) < 0.5 ? EARTH[1] : EARTH[0], 0, 1 + (k > 1 ? 1 : 0), 1); return; } /* 内側まで石で埋めると、どこまで届くかが読めない。中は砂の震えにして、石は縁に集める */ const n = edge ? 6 : 1; for (let i = 0; i < n; i++) { const x = (rand(i, q) - 0.5) * 15, y = (rand(i, q, 2) - 0.5) * 6, z = k * (1 + (edge ? 3.4 : 1.6) * rand(i, q, 3)); s.put([x, y, 0], 0x17110b, 0, 3, 1); chip(s, [x, y, z], 1.3 + rand(i, q, 4) * (edge ? 1.6 : 0.8), rand(i, q, 5) < 0.5 ? STONE : EARTH, q + i); } } },
};
Object.assign(SPECIAL, {
  // 牢番：鍵の開いた房の、藁を敷いた床板
  'safe:turnkey': floor([0xa89468, 0x7c6a48, 0x584a34], { ink: 0x2e2517, w: 6.4, h: 3.4, mark: (x, y, q) => (Math.abs(y - Math.sin(x * 0.5 + q) * 1.6) < 0.5 && q % 2 ? 0xc0a864 : Math.abs(y) < 0.35 ? 0x3c3122 : 0) }),
  // 司教：柱の陰に残る、市松の大理石
  'safe:bishop': floor([0x8d92a6, 0x666b80, 0x4a4e62], { ink: 0x272a36, mark: (_x, y, q) => (q % 2 ? (y < -2.6 ? 0x575b6c : 0x3a3d4c) : 0) }),
  // 星読み：星図の彫られた青い板。真鍮の点が星
  'safe:stargazer': floor([0x9db0c6, 0x71869f, 0x54688a], { ink: 0x232c3c, mark: (x, y, q) => (Math.hypot(x - ((q * 1.7) % 5) + 2.4, y - ((q * 2.3) % 4) + 2) < 1.2 ? 0xc9a75a : Math.abs(y - x * (q % 2 ? 0.6 : -0.5)) < 0.45 ? 0x8aa0bc : 0) }),
  // 落ちて来た光：冷えた石の陰に入って、光に焼かれていない板。黒くすると穴に見える
  'safe:fallenstar': floor([0x9aa4a6, 0x747f86, 0x59646c], { ink: 0x2a3138 }),
  // 灯芯の者：葦の灯の足元に敷いた筵
  'safe:wickman': floor([0xb09a62, 0x8a7646, 0x655431], { ink: 0x352a18, w: 6.4, h: 4.4, mark: (x, y) => (((Math.floor(x + 20) >> 1) + (Math.floor(y + 20) >> 1)) % 2 ? 0x6a5a36 : 0) }),
  // 宿：浮き床の板
  'safe:plague': floor([0x9a7e58, 0x725a3c, 0x523f2a], { ink: 0x2c2115, w: 7, h: 3.2, mark: (x, y) => (Math.abs(Math.abs(x) - 5.4) < 0.7 && Math.abs(y) < 0.7 ? 0x2a1f14 : 0) }),
  // 三列が同時に並ぶ。床の左右の継ぎ目が先に鳴る列から開き、管がせり出す。
  'holy:organ': { gap:29, rim:24, size:14, draw(s,k,q,edge) {
    if(!edge) {
      for(let j=0;j<3;j++) {
        const x=rand(j,q,2)*16-8, y=(j-1)*4, n=2+rand(j,q,8)*4;
        s.line([x-n,y,0],[x+n,y,0],0x372423,2);
        if (k>=2) s.line([x-1,y,0],[x+n,y,0],k===2?0x97533c:0xda975d,1);
      }
      return;
    }
    const w=1+rand(q,1)*2;
    s.line([-10,0,0],[9,w,0],0x1d161a,4,3);
    s.line([-10,0,1],[9,w,1],[0x856154,0xad8564,0xd27442,0xf9a451][k],1);
    const n=q%3+1;
    for(let j=0;j<n;j++) {
      const x=(j-(n-1)/2)*4,y=w*0.5,h=1+k*(0.83+rand(j,q,7)*1.86);
      s.line([x,y,0],[x,y,h+1],0x211920,5);
      s.line([x,y,1],[x,y,h],j%2?0x725449:0x97785a,3);
      s.put([x,y,h],k>1?0xffca82:0xc49752,0,4,2);
      s.put([x,y,h],k>1?0xe75f34:0x372229,k>1?0.2:0,2,1);
      if(k>2 && j===0)s.line([x,y,h+1],[x-1,y,h+4],0xffdfb4,1);
    }
  } },
  // 灯守り：油を張った黒い溜まりに、燃え残りの芯が立つ。蝋燭を立てる司教と分ける
  'holy:lampkeeper': { gap: 19, rim: 14, size: 13, draw(s, k, q, edge) {
    const w = (edge ? 5 : 4) + k * 1.3; blot(s, w, q, (d, X, Y) => (d > 0.82 ? (dith(X, Y, 0.65) ? 0x3a3344 : 0) : noise(X * 0.26 + 40, Y * 0.5 + 40, q) > 0.7 ? 0x5a4e6c : 0x1f1a27)); if (edge) { const l = (rand(q, 4) - 0.5) * 4, h = 3.4 + k * 0.5; s.line([0, 0, 0], [l, 0, h], 0x15121a, 3.6, 2.6); s.line([0, 0, 0], [l, 0, h], 0x6e6478, 1.6, 1); s.tongue([l, 0, h], 3 + k * 2.6 + 2 * rand(q, 5), 4 + k * 0.4, GUTTER, rand(q, k)); } else if (k > 0 && q % 3) s.tongue([rand(q, 8) * 6 - 3, 0, 0], 1.4 + k * 2.2 * rand(q, 9), 3, GUTTER, rand(q, k)); } },
  // 積まれた聖者：床の割れ目から、金箔の指が覗く。縁の指ほど高く起きる
  'holy:reliquary': { gap: 20, rim: 13, size: 14, draw(s, k, q, edge) {
    if (!edge) { fissure(s, 7 + k * 1.6, 1.5 + k * 0.7, q, EARTH[0]); if (k > 0 && q % 2) { const x = rand(q, 1) * 6 - 3; s.put([x, 0, 1.6], 0x2c1f0c, 0, 3, 3); s.put([x, 0, 2], 0xc89a44, 0, 1, 2); } return; }
    // 蝋燭に見えないよう、節で折れ曲がった骨の指にする。金箔は付け根の輪だけ
    s.stroke([{ p: [-6, 0, 0], w: 1 }, { p: [0, 0, 0], w: 4.4 }, { p: [6, 0, 0], w: 1 }], 0x120d08); const d = q % 2 ? 1 : -1, h = 5 + k * 2.6 + 2 * rand(q, 3), pts = [{ p: [-d, 0, 0] as const, w: 2.8 }, { p: [-d * 2, 0, h * 0.45] as const, w: 2.4 }, { p: [-d * 1.2, 0, h * 0.86] as const, w: 2.8 }, { p: [d * (1.6 + k * 0.4), 0, h] as const, w: 2 }, { p: [d * (3.4 + k * 0.5), 0, h * 0.74] as const, w: 1 }];
    s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c1408); s.stroke(pts, (t, e) => (t < 0.2 ? (e > 0.5 ? 0x7a5424 : 0xd6a850) : e > 0.6 ? BONE[2] : e > 0.3 ? BONE[1] : BONE[0])); } },
} satisfies Record<string, Look>);
SPECIAL['track:pierman'] = SPECIAL['track:cart']; // 橋を渡る荷車の轍
/** 真下を打つ大技の、体そのものの押し跡。 */
const PRESS: Record<string, (s: Sheet, R: number, k: number, q: number) => void> = {
  // 馬：並んだ二つの大きな蹄が沈み、土の塊が前へ押し出される
  horse(s, R, k, q) { for (const v of [-1, 1]) hoofAt(s, R * 0.1, v * R * 0.36, R * (0.24 + k * 0.025), k); for (let i = 0; i < 13; i++) { const a = i * 2.4 + q, d = R * (0.74 + 0.24 * rand(i, q)); s.put([Math.cos(a) * d, Math.sin(a) * d, 0], 0x120d09, 0, 4, 2); chip(s, [Math.cos(a) * d, Math.sin(a) * d, k * 2.4 * rand(i, q, 2)], 2 + 2 * rand(i, q, 3), EARTH, q + i); } },
  // 荷車：落ちてくる車輪の影。輻と轂の形が沈み、割れた板が散る
  cart(s, R, k, q) { const w = R * (0.1 + k * 0.012); for (let i = 0; i < 8; i++) { if (i === q % 8) continue; const a = (i / 8) * 6.283 + 0.2; s.blade([Math.cos(a) * R * 0.16, Math.sin(a) * R * 0.16, 0], [Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, 0], () => w * 0.42, (_t, v) => (v < -0.6 ? EARTH[0] : 0x17110b)); } s.plane(0, 0, 0, R, (x, y) => { const h = Math.hypot(x, y), a = Math.atan2(y, x); if (h < R * 0.2) return h < R * 0.09 ? EARTH[1] : 0x120d09; const e = (h - R * 0.84) / w; if (Math.abs(e) > 1.3 || Math.abs(((a + 7) % 0.785) - 0.4) < 0.05) return 0; return Math.abs(e) > 0.95 ? (y < 0 ? EARTH[2] : EARTH[0]) : 0x120d09; }); for (let i = 0; i < 9; i++) { const a = i * 2.4 + q, d = R * (0.55 + 0.42 * rand(i, q)), b = a + rand(i, q, 1) * 3, l = 4 + 4 * rand(i, q, 2), z = k * 2 * rand(i, q, 3); s.blade([Math.cos(a) * d, Math.sin(a) * d, z], [Math.cos(a) * d + Math.cos(b) * l, Math.sin(a) * d + Math.sin(b) * l, z + 1], () => 1.3, (_t, v) => (v < 0 ? WOOD[0] : WOOD[2]), 0x120c08); } },
  // 墓蟲：下から押されて盛り上がる土。真ん中から裂け、牙が覗く
  worm(s, R, k, q) { const n = R * (0.5 + k * 0.14), h = 3 + k * 3; s.plane(0, 0, 0, R, (x, y, X, Y) => { const d = Math.hypot(x, y) / (R * (0.86 + 0.12 * noise(x * 0.1 + 9, y * 0.1 + 9, q))); return d < 1 && d > 0.6 && dith(X, Y, 1.5 - d * 1.1) ? EARTH[2] : 0; }); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rand(i, q) * 0.3, c = Math.cos(a), t = Math.sin(a); s.blade([c * n, t * n, 0], [c * n * 0.34, t * n * 0.34, h * (1 + 0.4 * rand(i, q, 2))], (u) => n * 0.36 * (1 - u * 0.62), (u, v) => (u > 0.86 ? EARTH[0] : noise(u * 5 + i, v * 2 + 9, q) > 0.6 ? EARTH[2] : t < 0 ? EARTH[2] : v < 0 ? EARTH[0] : EARTH[1]), 0x120d09); } if (k > 1) for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4; s.blade([Math.cos(a) * n * 0.26, Math.sin(a) * n * 0.26, h * 0.6], [Math.cos(a) * n * 0.1, Math.sin(a) * n * 0.1, h + k * 2.4], (u) => 1.8 * (1 - u) + 0.3, (_u, v) => (v < 0 ? BONE[0] : BONE[2]), 0x120d09); } },
};
function hoofAt(s: Sheet, x0: number, y0: number, n: number, k: number): void { s.plane(0, 0, 0, Math.hypot(x0, y0) + n * 1.6, (x, y, X, Y) => { x -= x0; y -= y0; const d = Math.hypot(x, y * 1.12) / n, a = Math.atan2(y, x); if (d > 1.24) return 0; if (d > 1) return x > -n * 0.4 ? EARTH[Math.sin(a) < 0 ? 1 : 0] : 0; if (Math.abs(a) > 2.55 && d > 0.2) return 0; if (d > 0.56) return 0x120d09; return dith(X, Y, 0.35 + k * 0.12) ? EARTH[2] : 0; }); }
const pressCel = (who: string, r: number, k: number, q: number, turn: number): Cel | null => { const R = sizeOf(r); return cel(`press|${who}|${R}|${k}|${q}|${turn}`, () => { const s = new Sheet((turn / 16) * 6.283185, R + 10, 26); PRESS[who](s, R, k, q); return s; }); };

/** ふつうの一打の補い：縁の土と草が、まばらに細く跳ねるだけ。線に見せない。 */
const HINT: Look = { gap: 99, rim: 15, size: 9, draw(s, k, q, edge) { if (!edge) return; const h = 3 + rand(q, 1) * 5 + (k > 2 ? 3 : 0); s.line([0, 0, 0], [(rand(q, 2) - 0.5) * 6, 0, h], 0xb8a078, 1.4); s.line([3, 0, 0], [3 + rand(q, 3) * 4, 0, h * 0.6], 0x8a7450, 1.2); s.put([-3, 0, h * 0.8], 0xe0d0a8, 0, 1, 1); s.line([-4, 1, 0], [5, 1, 0], 0x18120c, 1); } };
/** 幅の広い水の輪。 */
const wide = (t: Tell): boolean => t.omen === 'water' && t.shape === 'ring' && t.r - t.w > 90;
/** 部品の置き方：形の中に均した点と、縁に沿った点。at は現れる早さ（0 で最初から）。 */
interface Spot { x: number; y: number; a: number; edge: boolean; at: number; q: number }
function lay(t: Tell, L: Look, who: string, eye: { x: number; y: number }, all: readonly Tell[]): Spot[] {
  const out: Spot[] = [], q0 = t.id * 13;
  const span = t.shape === 'line' ? t.r * t.w * 2 : t.shape === 'arc' ? (t.w / 2) * t.r * t.r : Math.PI * (t.r * t.r - (t.shape === 'ring' ? t.w * t.w : 0));
  const gap = Math.max(L.gap, Math.sqrt(span / 170)), rim = Math.max(L.rim, L.rim * Math.sqrt(t.r / 130)); // 大きい技でも部品の数を抑える
  const push = (x: number, y: number, a: number, edge: boolean, at: number): void => { const q = out.length + q0; out.push({ x: t.x + x, y: t.y + y, a, edge, at, q }); };
  const c = Math.cos(t.dir), s = Math.sin(t.dir), turn = (u: number, v: number): [number, number] => [u * c - v * s, u * s + v * c];
  // 縁は、わずかに波打たせて切れ目を入れる（コンパスで引いた円や扇に見せない）。揺れは当たりの判定より内へだけ寄せる
  const wob = (a: number): number => 1 - 0.05 * noise(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, q0);
  const torn = t.omen === 'crack' || t.omen === 'root' || t.omen === 'chain'; // 割れ目の縁は、つながって輪に見えないよう、向きも間もばらす
  const arcEdge = (r: number, a0: number, a1: number): void => { const n = Math.max(3, Math.round((Math.abs(a1 - a0) * r) / rim)); for (let i = 0; i < n; i++) { if (rand(i, q0, 9) < (torn ? 0.38 : 0.14)) continue; const a = a0 + ((a1 - a0) * (i + 0.5)) / n, d = r * wob(a); push(Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2 + (rand(i, q0, 8) - 0.5) * (torn ? 2.4 : 0.5), true, 0); } };
  const lineEdge = (u0: number, v0: number, u1: number, v1: number): void => { const len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / rim)), sg = Math.sign(v0) || 1, side = v0 === v1; for (let i = 0; i < n; i++) { if (side && rand(i, sg, q0) < 0.2) continue; const k = (i + 0.3 + 0.4 * rand(i, sg, q0 + 1)) / n, [x, y] = turn(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k - (side ? sg * rand(i, sg, q0 + 2) * Math.min(5, t.w * 0.3) : 0)); push(x, y, t.dir + Math.atan2(v1 - v0, u1 - u0) + (rand(i, sg, q0 + 3) - 0.5) * 0.55, true, side ? k * 0.35 : 0); } };
  if (who==='organ' && t.shape==='line' && t.omen==='holy') {
    const count=Math.max(1,Math.round(t.r/25));
    for(let i=0;i<count;i++) {
      for(const side of [-1,1]) {
        const [x,y]=turn((i+0.5)*t.r/count,(t.w-2)*side);
        push(x,y,t.dir+(side===1?Math.PI:0),true,0);
      }
      const [x,y]=turn((i+0.5)*t.r/count,0);
      push(x,y,t.dir,false,i/count);
    }
    return out;
  }
  if (t.shape === 'line' && t.omen === 'track') { // 走る者の跡は、体の幅のままに並べる
    const n = Math.max(2, Math.round(t.r / L.gap)), put1 = (u: number, v: number, edge: boolean, da = 0): void => { const [x, y] = turn(u, v); push(x, y, t.dir + da, edge, (u / t.r) * 0.75); };
    for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n) * t.r; if (who === 'cart' || who === 'pierman') { for (const v of [-1, 1]) put1(u, v * t.w * 0.72, true); if (rand(i, q0) < 0.3) put1(u, (rand(i, q0, 1) - 0.5) * t.w, false); } else if (who === 'beetle') put1(u, 0, false); else { put1(u, (i % 2 ? 1 : -1) * t.w * 0.42 + (rand(i, q0) - 0.5) * 3, false, (rand(i, q0, 1) - 0.5) * 0.3); if (rand(i, q0, 2) < 0.7) put1(u + L.gap / 2, (i % 2 ? -1 : 1) * t.w * 0.92, true, rand(i, q0, 3) * 6); } }
    return out;
  }
  if (wide(t)) { arcEdge(t.w + L.size * 0.3, 0, 6.2832); return out; } // 面は tideCel が描く。部品は、乾いた所との際にだけ置く
  // 主の間を覆う技：形の全体へ均すと部品がまばらになり、危ない側が分からない。見えている所だけに、ふだんの間隔で敷く
  if (span > 130000 || (t.shape === 'arc' && t.r >= 280)) {
    const g = Math.max(L.gap, 15) * (t.shape === 'arc' ? 1.3 : 1.75), N = Math.ceil(420 / g), near = (x: number, y: number): boolean => Math.abs(x - eye.x) < 430 && Math.abs(y - eye.y) < 430, side = (x0: number, y0: number, x1: number, y1: number): void => { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.round(l / L.rim), a = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i < n; i++) { const k = (i + 0.3 + 0.4 * rand(i, q0, 21)) / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k; if (near(x, y) && rand(i, q0, 22) > 0.16) push(x - t.x, y - t.y, a + (rand(i, q0, 23) - 0.5) * 0.5, true, 0); } };
    if (t.shape === 'ring' && t.w > 6) arcEdge(t.w + L.size * 0.4, 0, 6.2832); if (t.r < 420 && (t.shape === 'circle' || t.shape === 'ring')) arcEdge(t.r, 0, 6.2832);
    if (t.shape === 'arc') for (const v of [-1, 1]) { const a = t.dir + (v * t.w) / 2; if (all.some((q) => q !== t && !q.safe && q.shape === 'arc' && q.t === t.t && q.x === t.x && q.y === t.y && Math.cos(q.dir - (v * q.w) / 2 - a) > 0.9995)) continue; /* 同時に来る隣の扇との境は引かない。危ない所の外の縁だけを見せる */ side(t.x, t.y, t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r); }
    if (t.shape === 'line') for (const v of [-1, 1]) { const [x0, y0] = turn(4, v * t.w), [x1, y1] = turn(t.r, v * t.w); side(t.x + x0, t.y + y0, t.x + x1, t.y + y1); }
    const bx = Math.round(eye.x / g), by = Math.round(eye.y / g);
    for (let j = by - N; j <= by + N; j++) for (let i = bx - N; i <= bx + N; i++) { const x = (i + (j & 1) * 0.5 + (rand(i, j, q0) - 0.5) * 0.7) * g, y = (j + (rand(i, j, q0 + 1) - 0.5) * 0.7) * g; if (inShape(t, x, y, -L.size * 0.6)) push(x - t.x, y - t.y, t.shape === 'line' ? t.dir : rand(i, j, q0 + 2) * 6.283, t.shape !== 'arc' && rand(i, j, q0 + 3) < 0.3, rand(i, j, q0 + 4) * 0.5); }
    return out;
  }
  // 細い輪：内と外の縁を引くと、二重の線の円が並んで見える。輪の幅いっぱいに互い違いに置き、一本の帯にする
  if (t.shape === 'ring' && t.r - t.w < 46) { const B = t.r - t.w, n = Math.max(6, Math.round(((t.r - B / 2) * 6.2832) / (rim * 0.7))); for (let i = 0; i < n; i++) { if (rand(i, q0, 9) < 0.08) continue; const a = ((i + 0.5 * rand(i, q0, 10)) / n) * 6.2832, d = t.w + B * ((i % 2 ? 0.74 : 0.26) + (rand(i, q0, 11) - 0.5) * 0.3); push(Math.cos(a) * d, Math.sin(a) * d, a + Math.PI / 2 + (rand(i, q0, 8) - 0.5) * 0.7, i % 3 !== 2, i % 3 === 2 ? 0.1 : 0); } return out; }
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
  // 切っ先から落ちてくる剣
  sword(s, n, c) { s.stroke([{ p: [-n * 0.5, 0, 0], w: n * 0.26 }, { p: [n * 0.9, 0, 0], w: n * 0.22 }, { p: [n * 1.3, 0, 0], w: n * 0.04 }], c); s.stroke([{ p: [-n * 0.52, -n * 0.42, 0], w: n * 0.16 }, { p: [-n * 0.52, n * 0.42, 0], w: n * 0.16 }], c); s.stroke([{ p: [-n * 1.02, 0, 0], w: n * 0.22 }, { p: [-n * 0.96, 0, 0], w: n * 0.13 }, { p: [-n * 0.5, 0, 0], w: n * 0.13 }], c); },
  // 地に寝た剣：影でなく、鋼の色で見せる。切っ先は手元を向く
  lain(s, n) { s.blade([n * 1.2, 0, 1], [-n, 0, 1], (t) => (t < 0.26 ? (t > 0.2 ? n * 0.3 : n * 0.07) : n * 0.12 * Math.min(1, (1 - t) * 5) + 0.2), (t, v) => (t < 0.2 ? WOOD[1] : t < 0.26 ? 0x8a7a5c : v < -0.3 ? 0xa3adb2 : v < 0.3 ? 0x6e7880 : 0x40474e), 0x100c0a); },
  // 角ばった石や鉄の塊
  rock(s, n, c) { s.stroke([{ p: [-n * 0.66, -n * 0.1, 0], w: n * 0.5 }, { p: [-n * 0.1, n * 0.06, 0], w: n * 1.1 }, { p: [n * 0.5, -n * 0.06, 0], w: n * 0.86 }, { p: [n * 0.76, n * 0.04, 0], w: n * 0.3 }], c); s.stroke([{ p: [0, n * 0.4, 0], w: n * 0.5 }, { p: [n * 0.2, n * 0.72, 0], w: n * 0.16 }], c); },
};
/** 中で打つ点を、網点の濃さ a で間引く。 */
function shade(s: Sheet, a: number, f: () => void): void { const dot = s.dot; s.dot = function (this: Sheet, X: number, Y: number, c: number, g?: number) { if (dith(X + 512, Y + 512, a)) dot.call(this, X, Y, c, g); }; f(); s.dot = dot; }
const fallCel = (cast: Cast, r: number, k: number, q: number, turn: number): Cel | null => { const R = sizeOf(r); return cel(`fall|${cast}|${R}|${k}|${q}|${turn}`, () => {
  const s = new Sheet((turn / 16) * 6.283185, R * 1.12 + 10, 14), n = R * (0.44 + k * 0.1);
  // 剣は一度に何本も落ちる。遠いうちは薄い影だけにし、いま落ちる物だけを濃く、土の縁を付けて見せる
  if (cast === 'sword' || cast === 'lain') {
    if (cast === 'lain') { for (let i = 0; i < 3 && k > 1; i++) s.put([(rand(i, q) - 0.5) * R * 1.6, (rand(i, q, 1) - 0.5) * 9, 2 + k * 2 * rand(i, q, 2)], EARTH[0], 0, 2, 2); s.stroke([{ p: [-R * 0.8, 0, 0], w: 1 }, { p: [0, 0, 0], w: 5 + k }, { p: [R * 0.8, 0, 0], w: 1 }], (_t, e) => (e > 0.6 ? EARTH[0] : 0x17110b)); BODY.lain(s, R * (0.56 + 0.03 * k), () => 0); return s; }
    const m = R * [0.36, 0.44, 0.56, 0.66][k]; if (k === 3) for (const v of [-1, 1]) s.stroke([-0.9, -0.3, 0.4, 1.25].map((t, i) => ({ p: [m * t, v * m * (0.62 - 0.1 * i), 0] as const, w: [1, 3, 3, 0.6][i] })), (t, e) => (e < 0.7 && rand(Math.floor(t * 9), q, v + 2) < 0.75 ? EARTH[0] : 0)); shade(s, [0.26, 0.42, 0.7, 1][k], () => BODY.sword(s, m, () => 0x0a0a0e)); return s;
  }
  // 影の風に押された土：届く縁へ寄るほど濃い、切れ切れの砂の吹き溜まり。割れ目や放射の線は引かない
  s.plane(0, 0, 0, R * 1.05, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / R, e = 1 - Math.abs(d - 0.9 + 0.06 * noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, q)) / (0.1 + 0.03 * k); if (e < 0) return 0; const v = noise(Math.cos(a) * 5 + 20, Math.sin(a) * 5 + 20, q + 2); return v > 0.4 && dith(X, Y, e * (0.4 + k * 0.16) * (v > 0.55 ? 1.4 : 0.8)) ? (v > 0.6 ? EARTH[0] : EARTH[1]) : 0; });
  // 小石は向きも間もばらばらに転がる
  const m = Math.round(5 + R / 9); for (let i = 0; i < m; i++) { const a = rand(i, q, 1) * 6.283, d = R * (0.7 + 0.3 * Math.sqrt(rand(i, q, 2))), z = k * 3 * rand(i, q, 3) ** 2; chip(s, [Math.cos(a) * d, Math.sin(a) * d, z], 1.2 + 2 * rand(i, q, 4) ** 2, rand(i, q, 5) < 0.4 ? STONE : EARTH, q + i); }
  // 影：芯だけが濃く、外へ行くほど網点が粗い。近づくほど芯が広がる
  for (const [g, a] of [[1.34, 0.16], [1.2, 0.34], [1.08, 0.58], [0.96, 0.86]] as const) shade(s, a * (0.55 + 0.15 * k), () => BODY[cast](s, n * g, () => 0x0a0a0e));
  return s; }); };
/** 寄せて来る水：濡れた土が外から内へ広がり、筋になった先が乾いた所の際で止まる。内と外のどちらが危ないかを、始めから面の違いで見せる。 */
const tideCel = (r: number, w: number, k: number): Cel | null => { const R = Math.round(r), D0 = Math.round(w); return cel(`tide|${R}|${D0}|${k}`, () => { const s = new Sheet(0, R + 8, 12), full = 0.34 + k * 0.15;
  s.plane(0, 0, 0, R, (x, y, X, Y) => { const h = Math.hypot(x, y); if (h < D0) return 0; const a = Math.atan2(y, x), u = (h - D0) / (R - D0), tip = 0.05 + 0.13 * noise(Math.cos(a) * 9 + 20, Math.sin(a) * 9 + 20, 3) - k * 0.035; if (u < tip) return 0; const v = noise(x * 0.055 + 40, y * 0.1 + 40, 5), lip = u - tip < 0.035; if (lip) return noise(X * 0.4 + 40, Y * 0.4 + 40, 2) > 0.46 - k * 0.05 ? (k > 1 ? MURK[1] : MURK[2]) : MURK[4]; if (v > full + 0.3) return 0; return v < full * 0.62 ? (v < full * 0.3 ? MURK[3] : MURK[4]) : dith(X, Y, 0.5 + k * 0.1) ? 0x1e2b2c : 0; }); return s; }); };
/** 絞首台：吊り台の床板に落とし戸、奥の縁に柱と腕木。輪縄が上から下りてきて、落ちる間際に落とし戸がずれて暗い穴が覗く。奥に柱を置くので、台の上に立つ者の後ろに隠れない。 */
const nooseCel = (r: number, k: number, q: number): Cel | null => { const R = sizeOf(r); return cel(`noose|${R}|${k}|${q}`, () => { const s = new Sheet(0, R * 1.05 + 6, 96); deck(s, R, k * 0.05, q); gibbet(s, R, q); hangRope(s, R, [74, 56, 42, 34][k], q, k); return s; }); };
/** 薙ぐ刃の道：弧に沿った長い溝が、刃の来る側から先へ何本も削れていく。扇の辺や縁の線は引かない。 */
const GROOVE: Partial<Record<Omen | 'scrape', readonly [number, number, number]>> = { scrape: [0x15120f, STONE[2], STEEL[1]], blood: [0x1c080a, BLOOD[3], BLOOD[2]], ember: [0x17100d, 0x3a2014, FIRE[2] + GLOW], holy: [0x17131a, TALLOW[3], GUTTER[1] + GLOW], rot: [ROT[5], ROT[3], ROT[2]], water: [MURK[4], MURK[3], MURK[1]], star: [0x161c2c, 0x4a5f8c, 0xb8d2f6 + GLOW], chain: [0x0e0c0c, STONE[2], STEEL[1]], root: [0x140e08, WOOD[1], WOOD[0]], bone: [0x130e0a, EARTH[1], BONE[1]] };
const grooveCel = (omen: Omen | 'scrape', r: number, w: number, k: number, q: number, turn: number): Cel | null => { const R = sizeOf(r), W = Math.round(w * 5) / 5; return cel(`groove|${omen}|${R}|${W}|${k}|${q}|${turn}`, () => {
  const s = new Sheet((turn / 32) * 6.283185, R + 6, 12), [deep, lip, hot] = GROOVE[omen] ?? [0x120d09, EARTH[1], EARTH[0]], n = Math.max(5, Math.min(17, Math.round(R / 11)));
  for (let i = 0; i < n; i++) {
    const round = omen === 'scrape', far = i < 2 && !round, d = R * (far ? 0.965 - i * 0.07 : (round ? 0.97 : 0.9) - 0.62 * ((round ? i : i - 1) / (n - 1))) - rand(i, q, 1) * 3, half = W / 2, a0 = round ? i * 2.4 + q : -half * (far ? 1 : 0.98 - 0.5 * rand(i, q, 2)), full = round ? a0 + 1.1 + 1.3 * rand(i, q, 3) : far ? half : half * (0.5 + 0.5 * rand(i, q, 3)), a1 = a0 + (full - a0) * [0.42, 0.7, 0.9, 1][k], m = Math.max(6, Math.round(((a1 - a0) * d) / 9)), fat = (far ? 3.4 : 1.8) + k * 0.5 + rand(i, q, 4) * 1.8;
    const pts = Array.from({ length: m + 1 }, (_, j) => { const t = j / m, a = a0 + (a1 - a0) * t, e = d + (rand(j, i, q) - 0.5) * 3 + Math.sin(t * 5 + i) * 1.6; return { p: [Math.cos(a) * e, Math.sin(a) * e, 0] as const, w: Math.sin(Math.min(1, t * 1.12 + 0.03) * 3.0) * fat * (0.7 + 0.6 * rand(j, i, q + 5)) + 0.5 }; });
    s.stroke(pts.map((o) => ({ p: [o.p[0], o.p[1], 1.2] as const, w: o.w })), lip); s.stroke(pts, deep);
    s.stroke(pts.map((o) => ({ p: o.p, w: o.w * 0.34 })), (t) => (rand(Math.floor(t * 26), i, q + 7) < 0.3 + k * 0.12 ? hot : 0));
    for (let j = 1; j < pts.length; j += 2) if (rand(j, i, q + 9) < 0.5) { const o = pts[j].p; s.put([o[0] * 1.02, o[1] * 1.02, 1 + (k > 1 ? rand(j, i, 3) * k * 2 : 0)], lip, 0, 2, 2); }
  }
  return s; }); };
// 一本分の間を埋めないように、剣先の走る方に土が捲れる。深い轍の両端が欠けた刃の隣。
const fanMark = (w:number, r:number, stage:number, turn:number): Cel | null =>
  cel(`swordfan|${r}|${w}|${turn}|${stage}`, () => {
    const s = new Sheet(turn/64*Math.PI*2, r+8, 10);
    for (let i=0;i<11;i++) {
      const angle = (i-5)*w/11;
      const edge = i===0 || i===10;
      const l = edge ? 5.5 : 2.7+0.44*stage;
      const pts = [0.94,0.79,0.54,0.34,0.17].map((t,k) => {
        const a = angle + (rand(i,k,4)-0.5)*0.049;
        return {p: [Math.cos(a)*r*t,Math.sin(a)*r*t,0] as const, w:k===4?0.6:l};
      });
      s.stroke(pts,(_t,e) => e>0.58?0x9a7853:0x1d1512);
      const arc = [-1,-0.55,0.1,0.65,1].map(t => {
        const a=angle+t*w/23, d=r*(0.968+0.009*t);
        return {p:[d*Math.cos(a),d*Math.sin(a),0] as const, w:Math.abs(t)<0.96?3.8:1.4};
      });
      s.stroke(arc,(_t,e)=>e>0.6?0x191211:stage<2?0x8b7970:0xd4bd94);
    }
    return s;
  });

// 巨木の横木。中心には太る枝影、折れる向きと垂直に逃げる両側には剝がれた白い木肌が降る。
const boughMark = (r: number, width: number, turn: number, step: number) =>
  cel(`bough-fall|${r}|${width}|${turn}|${step}`, () => {
    const s = new Sheet(turn / 64 * Math.PI * 2, r+width+3, 44);
    const shade = step > 5 ? 0x0e0907 : 0x19140f;
    s.line([-r,-3,0],[0,2,0],shade,3+step,5+step);
    s.line([0,2,0],[r,-2,0],shade,5+step,2+step);
    for (const d of [-1,1]) {
      s.line([r*d*0.46,0,0],[r*d*0.78,d*width*0.84,0],shade,4+step*0.34,0.4);
      const light = step < 4 ? 0xbd8c57 : 0xf1cb86;
      for (let i=0; i<=8; i++) {
        const x = r*(i/4-1), y = d*(width-2+rand(i,d,0)*3);
        s.line([x-6,y,1],[x+5,y+d,0],0x1c0d06,3,1);
        s.line([x-5,y,1.5],[x+2+step*0.4,y+d,1],i%3 ? light : 0x995e2a,2,1);
        if (i === 8 || (i+step)%3 === 0) continue;
        const z = ((i+7-step)%6)*6+3;
        s.line([x+3+Math.sin(z)*3,y*0.85,z],[x+7,y*0.9,z-3],light,1,2);
      }
    }
    return s;
  });

const LAID = new WeakMap<Tell, { dir: number; x: number; y: number; r: number; spots: Spot[] }>();
/** 予兆を地面に描く。only は、ふつうの攻撃にも印を出すか（設定）。 */
// 一枚絵の溝は壁の向こうへはみ出し得る。遮られた時だけ、残った縁を小さい跡で辿る。
// 持ち主を押す・盾で石壁を立てる・柵が崩れる、いずれも構えの途中で起きる。
function cutRim(t: Tell): Spot[] | null {
  if (!t.reaches || !t.omen || t.shape !== 'arc' && t.shape !== 'circle') return null;
  const w = t.shape === 'arc' ? t.w : 2 * Math.PI, n = Math.max(5, Math.ceil(w * t.r / 9));
  let kept: Spot[] | null = null;
  for (let i = 0; i <= n; i++) {
    const a = t.dir + (i / n - 0.5) * w;
    if (!t.reaches(t.x + t.r * Math.cos(a), t.y + t.r * Math.sin(a))) { kept = []; break; }
  }
  if (!kept) return null;
  for (let i = 0; i < n; i++) {
    const a = t.dir + ((i + 0.5) / n - 0.5) * w;
    const x = t.x + t.r * Math.cos(a), y = t.y + t.r * Math.sin(a);
    if (t.reaches(x, y)) kept.push({ x, y, a: a + Math.PI / 2, q: t.id + i, at: 0, edge: true });
  }
  return kept;
}

export function drawOmens(ctx: Scene, e: Emission, cam: Camera, sc: number, night: number, tells: readonly Tell[], o: { all: boolean; glow: boolean; hidden: (t: Tell) => boolean }): void {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = cam.zoom;
  for (const t of tells) {
    const at = Math.min(1, t.t / Math.max(0.01, t.dur));
    if (!t.omen) { // ふつうの一打：構えが隠れる時（か設定で出す時）だけ、当たる直前に縁の草と土が細く跳ねる
      if (!o.all && !(t.dur - t.t < 0.28 && o.hidden(t))) continue;
    }
    if (t.glare) continue;
    if (t.sign==='lantern') { sweepLight(t,ctx,cam); continue; }
    if (t.by === 'ferryman' && t.shape === 'line' && t.omen === 'track') {
      drawBowWave(t, ctx, e, cam, sc, o.glow ? 0.24 + 0.46 * night : 0);
      continue;
    }
    if (t.by==='eel' && t.omen==='water' && t.shape==='line') {
      if (t.w<20) drawCrossing(t,ctx,e,cam,sc);
      else drawCurrent(t,ctx,e,cam,sc);
      continue;
    }
    if (t.transit) { drawStarTrack(t,ctx,e,cam,sc); continue; }
    if (t.fuel === 'wax') {
      drawTallow(t,ctx,e,cam,sc);
      continue;
    }
    if (t.tow) {
      if (t.tow !== 'slack') drawCrossing(t,ctx,e,cam,sc);
      continue;
    }
    if (t.omen === 'noose') { const p = cam.toScreen(t.x, t.y), c = nooseCel(t.r, Math.min(STAGES - 1, Math.floor(at * STAGES)), t.id % 3); if (c) put(ctx, e, c, p.x, p.y, k, sc, 1, 0); continue; }
    const who = t.fuel === 'powder' ? 'powder' : t.by ?? '', L = t.omen ? SPECIAL[`${t.omen}:${who}`] ?? LOOKS[t.omen] : HINT, p0 = cam.toScreen(t.x, t.y), R = (t.r + 20) * k;
    if (p0.x < -R || p0.y < -R || p0.x > W + R || p0.y > H + R) continue;
    let bed = LAID.get(t);
    if (!bed || bed.dir !== t.dir) {
      bed = { dir:t.dir, x: t.x, y: t.y, r: t.r, spots: lay(t, L, who, cam, tells) };
      LAID.set(t, bed);
    }
    const stage = Math.min(STAGES - 1, Math.floor(at * STAGES));
    ctx.globalAlpha = 1;
    if (who === 'rootheart' && t.omen === 'shadow' && t.shape === 'line') {
      const h = t.r/2, p = cam.toScreen(t.x+Math.cos(t.dir)*h,t.y+Math.sin(t.dir)*h);
      const mark = boughMark(h, t.w, turnOf(t.dir + cam.angle,64), Math.min(7,Math.floor(at*8)));
      if (mark) put(ctx,e,mark,p.x,p.y,k,sc,1,0);
      continue;
    }
    // 筋に沿って落ちる（または引き戻される）剣：剣の形を筋の上に並べる。割れ目で縁取ると、筋どうしが重なって一面のひびに見える
    if (t.omen === 'shadow' && t.shape === 'line' && t.cast) { for (let d = 34, i = 0; d < t.r; d += 50, i++) { const p = cam.toScreen(t.x + Math.cos(t.dir) * d, t.y + Math.sin(t.dir) * d); if (p.x < -50 || p.y < -50 || p.x > W + 50 || p.y > H + 50) continue; const c = fallCel(t.cast, 31, stage, (t.id + i) % 3, turnOf(t.dir + cam.angle, 32) / 2); if (c) put(ctx, e, c, p.x, p.y, k, sc, 1, 0); } continue; }
    if (t.safe && t.by === 'swordchild' && t.shape === 'arc') continue;
    // 扇の抜けた方角は空ける。拾い物の剣が土の中で横たわる向きも振り抜きに揃える。
    if (t.omen === 'shadow' && t.cast === 'lain' && t.shape === 'arc') {
      const fan = fanMark(t.w,t.r,stage,turnOf(t.dir + cam.angle,64));
      if (fan) put(ctx,e,fan,p0.x,p0.y,k,sc,1,0);
      for (let i = 0; i < 11; i++) {
        const a = t.dir + t.w * ((i + 0.5)/11 - 0.5), d = t.r * (i % 2 ? 0.62 : 0.83);
        const p = cam.toScreen(t.x + Math.cos(a)*d, t.y + Math.sin(a)*d);
        const c = fallCel('lain', 33, stage, i%3, turnOf(a + cam.angle, 32)/2);
        if (c) put(ctx, e, c, p.x, p.y, k, sc, 1, 0);
      }
      continue;
    }
    if (wide(t)) { const c = tideCel(t.r, t.w, stage); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, 0); }
    if (t.omen === 'shadow' && t.shape === 'circle') { const c = fallCel(t.cast ?? 'rock', t.r, stage, t.id % 3, turnOf((t.cast === 'sword' ? t.id * 2.4 : t.dir) + cam.angle, 16)); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, 0); continue; }
    const rim = cutRim(t);
    if (!rim && t.omen === 'crack' && t.shape === 'circle' && t.foe && (PRESS[who] || who === 'armor')) { const c = who === 'armor' ? grooveCel('scrape', t.r, 6.2, stage, t.id % 3, 0) : pressCel(who, t.r, stage, t.id % 3, turnOf(t.dir + cam.angle, 16)); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, 0); continue; }
    if (!rim && t.omen && t.shape === 'arc' && t.w < 6.2 && t.r < 280) { const c = grooveCel(t.omen, t.r, t.w, stage, t.id % 3, turnOf(t.dir + cam.angle, 32)); if (c) put(ctx, e, c, p0.x, p0.y, k, sc, 1, o.glow ? 0.25 + 0.75 * night : 0); if (t.omen === 'track') continue; }
    // 蹄や舟の通った後ろは空ける。印の配置は構え始めのものを使っているので、今の先頭で切る。
    const moving = t.shape === 'line' && !!t.stay && at === 1;
    const u = moving ? Math.cos(t.dir) : 0, v = moving ? Math.sin(t.dir) : 0;
    // 構えたまま横へ押された分は地面の印も移す。走り出してから進んだ分は印を削るだけ。
    const advance = moving ? bed.r - t.r : 0;
    const dx = t.grip ? t.x - bed.x - u * advance : 0, dy = t.grip ? t.y - bed.y - v * advance : 0;
    for (const s of rim && t.shape === 'arc' ? bed.spots.concat(rim) : bed.spots) {
      if (!t.omen && !s.edge) continue;
      if (moving && (s.x+dx-t.x)*u + (s.y+dy-t.y)*v < 0) continue;
      if (s.at > at * 1.15 && (!s.edge || t.shape === 'arc' || t.r > 400)) continue;
      const p = cam.toScreen(s.x + dx, s.y + dy); if (p.x < -40 || p.y < -40 || p.x > W + 40 || p.y > H + 40) continue;
      if (t.reaches && !t.reaches(s.x + dx, s.y + dy)) continue;
      const st = s.edge ? stage : Math.min(stage, Math.max(0, Math.floor((at - s.at * 0.8) * STAGES * 1.3))), c = stamp(L, SPECIAL[`${t.omen}:${who}`] ? `${t.omen}:${who}` : t.omen ?? 'hint', st, s, cam.angle);
      if (c) put(ctx, e, c, p.x, p.y, k, sc, t.omen ? 1 : 0.85, o.glow ? 0.25 + 0.75 * night : 0);
    }
    if (t.spin) { // 薙ぐ光が回る側へだけ、兆しが先へ流れていく。最初の筋と回る向きを、打つ前に読ませる
      const sg = Math.sign(t.spin); for (let r = 34; r < t.r; r += 30) for (let j = 1; j < 7; j++) { const q = Math.round(r) + j * 7 + t.id, f = j / 7; if (f > at * 1.25 || rand(q, 31) < f * 0.75) continue; const a = t.dir + sg * (j * 0.085 + 0.03 * rand(q, 32)), p = cam.toScreen(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r), c = stamp(L, t.omen ?? 'hint', Math.max(0, stage - (j >> 1)), { x: 0, y: 0, a: a + (sg * Math.PI) / 2, edge: false, at: 0, q }, cam.angle); if (c) put(ctx, e, c, p.x, p.y, k, sc, 1, o.glow ? 0.25 + 0.75 * night : 0); }
    }
    ctx.globalAlpha = 1;
  }
}
/** 飛び道具の構え：放つ物が、放つ向きの体の脇で育つ。何本がどちらへ来るかを、地に線を引かずに読ませる。 */
export function drawBrews(ctx: Scene, e: Emission, cam: Camera, sc: number, g: Game, time: number): void {
  for (const t of g.tells) {
    if (t.sign && t.t <= t.dur+(t.stay ?? 0) && (!t.active || t.active())) {
      if (t.sign==='lantern') listening(t,ctx,cam);
      const item = tokenCel(t,cam.angle);
      if (item) {
        const p=cam.toScreen(item.x,item.y,item.z);
        put(ctx,e,item.c,p.x,p.y,cam.zoom,sc,item.alpha,item.glow);
      }
    }
    if (t.by==='turnkey' && t.safe && t.t<t.dur) {
      const p=cam.toScreen(t.x,t.y), h=g.hero, d=Math.hypot(h.x-t.x,h.y-t.y);
      const lit = t.sill ? holdingSill(g, t, t.r) : d <= t.r+5;
      const c=cellKey(Math.min(4,Math.floor(t.t*11)),lit);
      if (c) put(ctx,e,c,p.x,p.y,cam.zoom,sc,d<32?0.54:0.9,0.16);
      continue;
    }
    if (t.cord && t.t < t.dur) drawCord(t,ctx,e,cam,sc);
    if (t.transit) { drawComet(t,ctx,e,cam,sc); continue; }
    if (t.glare) {
      if (t.t<t.dur) drawGlare(t,g,ctx,e,cam,sc);
      continue;
    }
    if (t.tow) {
      const at = Math.min(1,t.t/t.dur), paying = Math.round(Math.min(1,at*2.7)*5);
      const p = cam.toScreen(t.x,t.y), stage = Math.floor(t.t*11)%5;
      const c = towCel(t.w,turnOf(t.dir+cam.angle,64),stage,paying,t.tow==='slack');
      if (c) put(ctx,e,c,p.x,p.y,cam.zoom,sc,t.tow==='slack'?0.56:1,0);
      continue;
    }
    if (!t.brew || t.t >= t.dur) continue; const at = t.t / t.dur; if (at < 0.3) continue;
    const c = flyCel(t.brew.look, t.brew.type, t.dir + cam.angle, time), big = t.brew.big ? 1 : 0, d = t.brew.r + 16 + 14 * ((at - 0.3) / 0.7) + big * 16, p = cam.toScreen(t.x + Math.cos(t.dir) * d, t.y + Math.sin(t.dir) * d, t.brew.mouth ?? 20 + big * 24); if (!c) continue;
    const n = Math.min(1, 0.45 + 0.55 * ((at - 0.3) / 0.45)) * (t.brew.mouth ? 1.8 : 1 + big * 0.2) * cam.zoom; /* 主の体は当たりの円よりずっと大きい。同じ高さと大きさでは裾に紛れる */ put(ctx, e, c, p.x, p.y, n, sc, 1, 1);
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

// 渦の先を判別できるよう、舳先の形の波が静かな泡を追い越す。角をいくつも曲がっても
// 一番先に白く立つのは、次に船体が通る所。通過した水路には澱だけが残る。
function drawBowWave(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number, light: number): void {
  const u = Math.cos(t.dir), v = Math.sin(t.dir), turn = turnOf(t.dir + cam.angle, 32);
  const at = Math.min(1, t.t / t.dur), press = Math.max(0, (at - 0.22) / 0.78);
  const foam = cel(`wake:foam:${turn}`, () => {
    const s = new Sheet(turn * Math.PI / 16, 14, 6);
    s.stroke([{p:[-11,1,0],w:2},{p:[-3,-1,0],w:6},{p:[9,0,0],w:2}], MURK[4]);
    s.line([-9,2,0],[-2,0,1], MURK[2],1,4);
    s.line([-5,1,1],[7,0,1], MURK[1],2.8,1.6);
    s.put([2,0,2],MURK[0],0.7,4,2);
    s.put([-7,-2,1],MURK[0],0.5,2,2);
    return s;
  });
  if (foam) {
    const count = Math.max(1, Math.round(t.r / 23));
    for (const side of [-1,1]) for (let i=0; i<count; i++) {
      const d = (i + 0.4 + 0.2*rand(i,t.id,side))*t.r/count;
      const w = side * (t.w - 1.5 - 2.5*rand(i,side,t.id));
      const p = cam.toScreen(t.x + u*d - v*w, t.y + v*d + u*w);
      put(ctx,e,foam,p.x,p.y,cam.zoom,sc,0.6 + 0.4*at,light);
    }
  }
  if (press <= 0) return;
  const crest = cel(`wake:crest:${turn}`, () => {
    const s = new Sheet(turn * Math.PI / 16, 24, 8);
    for (const side of [-1,1]) {
      s.stroke([{p:[-12,17*side,0],w:3},{p:[-2,7*side,0],w:9},{p:[6,0,0],w:5}],MURK[4]);
      s.stroke([{p:[-13,17*side,1],w:1},{p:[-1,7*side,2],w:5},{p:[8,0,2],w:2}],MURK[2]);
      s.line([-8,13*side,1],[3,4*side,3],MURK[1],1,3);
      s.line([0,6*side,3],[7,1*side,2],MURK[0]+GLOW,3,1.6);
      s.put([-1,6*side,5],MURK[0],0.9,2,1);
      s.put([-7,6*side,1],MURK[1],0,2,2);
      s.put([-10,3*side,0],MURK[2],0,3,2);
    }
    return s;
  });
  if (crest) {
    const spacing = Math.min(59,t.r);
    for (let d = t.t * 104 % spacing; d < t.r; d += spacing) {
      const p = cam.toScreen(t.x + u*d,t.y + v*d);
      put(ctx,e,crest,p.x,p.y,cam.zoom,sc,press,light);
    }
  }
}

// 水面に泡を二筋だけ立てる。綱を下ろす向きに波頭が進み、帰りは進行方向が逆になる。
function drawCrossing(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const u = Math.cos(t.dir), v = Math.sin(t.dir), step = turnOf(t.dir+cam.angle,32);
  const wake = cel(`haul|${step}`, () => {
    const s = new Sheet(step*Math.PI/16,16,6);
    for (const side of [-1,1]) {
      s.line([-10,side*5,0],[6,0,0],0x19231f,1,6);
      s.line([-8,side*5,0],[6,0,0],0xa7b6a0,0.9,2);
      s.put([0,side*4,1],0xdbd9bd,0,2,1);
    }
    return s;
  });
  if (!wake) return;
  for (let d = t.t*69%29; d<=t.r; d+=29) for (const w of [-t.w,t.w]) {
    const p = cam.toScreen(t.x+u*d-v*w,t.y+v*d+u*w);
    put(ctx,e,wake,p.x,p.y,cam.zoom,sc,0.83,0);
  }
}
function towCel(width: number, turn: number, step: number, paying: number, loose: boolean): Cel | null {
  return cel(`fare|${width}|${turn}|${step}|${paying}|${+loose}`, () => {
    const s = new Sheet(turn*Math.PI/32,width+15,25), w=width*(0.12+paying*0.176);
    const at = (u:number) => [loose ? -13*(1-u*u) : 0,w*u,loose ? 1 : 6+5*u*u+Math.sin(u*7+step*1.256)] as const;
    const line = Array.from({length:21},(_,i)=>({p:at(i/10-1),w:4}));
    if (!loose) {
      // 曳かれる綱の影と水が分かれる筋。柱や板の色と重なっても進行方向が読める。
      for (let i=1;i<14;i++) {
        const y=w*(i/7-1), x=1+Math.sin(i+step*1.256)*2;
        s.line([x+2,y-5,0],[x+2,y+4,0],0x191618,4,5);
        s.line([x,y-5,1],[x,y+3,1],i%3 ? 0x708786 : 0xadbea8,0.7,2);
        s.line([x,y+3,1],[x-7,y+2,2],0x87938a,2.2,0.9);
        if ((i+step)%3===0) s.put([x-2,y,4],0xe1dbc3,0,2);
      }
    }
    s.stroke(line,0x140f0b);
    s.stroke(line.map(q=>({...q,w:2.1})), t=>Math.floor(t*w*0.57)%2 ? 0x91704b : 0xe7cf96);
    for (const side of [-1,1]) {
      const [,y,z] = at(side), angle = step * 0.63;
      const d=Math.max(0.34,Math.abs(Math.cos(angle)));
      for (let a=-6;a<=6;a++)for(let b=-6;b<=6;b++){
        const q=Math.hypot(a,b);
        if(q>6) continue;
        const c=q>5 ? 0x21110c : q>4 ? a+b<=0 ? 0xffdc8b : 0x8b5224 : Math.abs(a)<1 || (b===-1 && Math.abs(a)<=2)?0x6e3e21:0xca8239;
        s.put([s.c*a*d,y-s.s*a*d,z+b],c,0,2,2);
      }
      s.put([0,y,z+5],0xffedb2,0,4,1);
      for (let j=0;j<4;j++) {
        const x=-2-j*2, v=side*(1+rand(step,j)*8);
        s.line([x,y,1],[x-6,y+v,2],j%2 ? 0xd9e0c9 : 0x738478,2,0.66);
      }
    }
    return s;
  });
}

// 先に垂れた所から芯が赤らむ。蝋溜まりは歩幅に合わせて繋ぎ、両脇に飛沫を残す。
function drawTallow(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const u = Math.cos(t.dir), v = Math.sin(t.dir), line = t.shape === 'line';
  const d = line ? t.r/2 : 0, half = Math.round(d/3)*3, q = line ? t.id%3 : t.id%5;
  const stage = t.dur-t.t < 0.21 ? 2 : t.dur-t.t < 0.57 ? 1 : 0;
  const turn = line ? turnOf(t.dir+cam.angle,32) : 0;
  const c = cel(`wax|${half}|${stage}|${turn}|${q}`, () => {
    const s = new Sheet(turn*Math.PI/16,half+24,8);
    // 一滴ずつ輪郭を描くと節のある虫に見える。歩幅ごとに一面を描き、斜面には光を残す。
    s.plane(0,0,0,half+22,(x,y,X,Y) => {
      const bend = line ? Math.sin(0.24*x+q)*1.9 : 0;
      const a = Math.max(0,Math.abs(x)-half);
      const r = Math.hypot(a,y-bend)/((line?10:15)*(0.72+0.59*noise(x*0.15+33,y*0.17+33,q)));
      if (r>1) return 0;
      if (r>0.94 && (!line || X*s.s+Y*s.c>3)) return 0x5a3820;
      if (r>0.78) return (y-bend)*s.c>0 ? 0xac8861 : 0xf0d199;
      if (stage===2 && r<0.55) return (r<0.23 ? 0xffdb7a : 0xe54a16)+GLOW;
      if (stage===1 && r<0.33) return 0xc9692d;
      return noise(X*0.26+7,Y*0.53+8,q)>0.61 ? 0xffecbd : 0xd9c191;
    });
    for (let j=0;j<7;j++) {
      const a=j*2.4+q, r=(line?12:16)+4*rand(j,q);
      const x=line ? half*(2*rand(q,j,1)-1) : Math.cos(a)*r;
      const y=line ? (j%2 ? -r : r) : Math.sin(a)*r;
      s.put([x,y,0],0x574637,0,4,3);
      s.put([x,y,1],stage===2 ? 0xea7842 : 0xf1dbad,0,2,2);
    }
    return s;
  });
  if (!c) return;
  const p = cam.toScreen(t.x+u*d, t.y+v*d);
  put(ctx,e,c,p.x,p.y,cam.zoom,sc,0.94,0.4);
}

// 灯と一緒に目が開く。主人公の頭上にも瞼を一枚出し、目が合わなくなった瞬間に閉じる。
function drawGlare(t:Tell,g:Game,ctx:Scene,e:Emission,cam:Camera,sc:number):void {
  const h=g.hero,k=cam.zoom, exposed=seesFlame(g,t), stage=Math.min(5,Math.floor(t.t/t.dur*6));
  const at=cam.toScreen(t.x,t.y,t.glare==='stand'?92:68), here=cam.toScreen(h.x,h.y,h.z+48);
  const flare=cel(`unveil:${stage}`,()=>{
    const s=new Sheet(0,40,32,32);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6, c=Math.cos(a), v=Math.sin(a);
      const len=(i%3===0?14:9)+stage*(i%2?1:3);
      s.line([c*6,0,v*6],[c*len,0,v*len],0xf5c865+GLOW,1.27,0.23);
    }
    s.put([0,0,0],0xffefc1,0.74,4+stage,4+stage);
    return s;
  });
  if (flare) put(ctx,e,flare,at.x,at.y,k,sc,0.79,0.55);
  if (h.dead>0 || Math.hypot(h.x-t.x,h.y-t.y)>t.r) return;
  const toward=Math.atan2((t.y-h.y),(t.x-h.x))+cam.angle;
  const dir=turnOf(Math.atan2(0.5*Math.sin(toward),Math.cos(toward)),16);
  // 燭台の上が画面から切れても、柱を伝う火の粉で二度目の光の出所が見える。
  if (t.glare==='stand') {
    const spark=cel('candle-dust',()=>{
      const s=new Sheet(0,3,6,4);
      s.put([0,0,0],0x4d2721,0,5,5);
      s.put([0,0,1],0xffdc89,1,3,4);
      return s;
    });
    if (spark) for (let i=0;i<11;i++) {
      const a=i*2.4+t.t*4, rise=(i*17+t.t*83)%85;
      const p=cam.toScreen(t.x+15*Math.sin(a),t.y+15*Math.cos(a),rise+8);
      put(ctx,e,spark,p.x,p.y,k,sc,0.83,0.22);
    }
  }
  const eye=cel(`watch:${dir}|${exposed?stage:6}`,()=>{
    const s=new Sheet(0,21,12,12), a=dir*Math.PI/8;
    // 輪郭を先に描き、白目と瞳は一画素ずつ。隣の列の縁に白目が隠れないようにする。
    for (let x=-10;x<=10;x++) {
      const r=Math.abs(x/10), h=Math.round(4.8*(1-r**1.53));
      for (let y=-h-1;y<=h+1;y++) {
        if (exposed) {
          const a=Math.abs(y), d=x*x+y*y;
          const color=a>h?0x1e1419:a===h?0xc26937:d>16?0xffe7b6:d>7?0xd44826:0x220e11;
          s.dot(x,y,color);
        } else if (y>=h-2) s.dot(x,y,y===h-1||y===h?0xb2d5de:0x14181e);
      }
      if (!exposed && x%4===0) s.dot(x,h+2,0x14181e);
    }
    if (exposed) {
      s.dot(-2,-2,0xfff4ca);
      s.dot(-1,-2,0xfff4ca);
      const x=Math.cos(a), y=Math.sin(a), outer=15+stage*0.56;
      s.line([12*x,0,-8*y],[x*outer,0,-11*y],0x241319,2.6,1.48);
      s.line([12*x,0,-8*y],[x*outer,0,-11*y],0xffb34c,1.7,0.7);
    }
    return s;
  });
  if (eye) put(ctx,e,eye,here.x,here.y,k,sc,1,0);
}

// 書きつけた星図。真鍮の小さな鋲に光が順に移っていく。通り過ぎた所には線を残さない。
function drawStarTrack(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const q = t.transit!, k = cam.zoom;
  if (q.tick >= q.steps) return;
  const pins: (Cel|null)[] = [];
  for (let i=0; i<5; i++) pins.push(cel(`star-pin:${i}`,() => {
    const s = new Sheet(0,10,8,8);
    const size = [3,4,5,6,7][i], c = [0xffc076,0xffebc6,0x87cbff,0xf3faff,0xfad48d][i];
    s.put([0,0,0],0x17151e,0,size+2,size+1);
    if (i>=2) {
      s.line([-size,0,0],[size,0,0],c+GLOW,1.03,0.65);
      s.line([0,0,1-size],[0,0,size-1],c+GLOW,1.2,0.62);
    }
    s.put([0,0,0],c,0.64,size,Math.ceil(size*0.66));
    return s;
  }));
  const now = Math.max(0,q.tick/q.steps);
  const first = Math.max(now,q.next/q.steps);
  for (let i=Math.ceil(first*108); i<108; i++) {
    const d = i/108, ahead = d-now;
    const p = starAt(q,d), a = cam.toScreen(p.x,p.y);
    const rank = ahead < 0.043 ? 3 : ahead < 0.12 ? 2 : i%27 === 0 ? 4 : (i - Math.floor(t.t*20))%9 === 0 ? 1 : 0;
    const pin = pins[rank];
    if (pin) put(ctx,e,pin,a.x,a.y,k,sc,rank ? 1 : 0.92,rank>1 ? 0.56 : 0.32);
  }
}

// 先頭の石だけが当たる。尾は反対の輪に残さず、当たり終わると石も尾も消える。
function drawComet(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const q = t.transit!, k = cam.zoom;
  if (q.tick>=q.steps || q.tick>=0 && q.tick<q.next) return;
  const alive = q.tick>=0, progress = Math.min(1,t.t/t.dur);
  const high = alive ? 0 : 94*(1-progress*progress);
  const bead = cel('star-tail', () => {
    const s = new Sheet(0,6,6,6);
    s.put([0,0,0],0x5686b3,0.6,5);
    s.put([0,0,0],0xccecff,0.77,3);
    return s;
  });
  if (bead) for (let i=13; i>=1; i--) {
    const p = starAt(q,Math.max(q.next,q.tick-i*0.66)/q.steps);
    const a = cam.toScreen(p.x,p.y,high+13+i*(alive ? 0.11 : 4));
    put(ctx,e,bead,a.x,a.y,k*(1.65-i/12),sc,0.85-i*0.054,0.36);
  }
  const point = cam.toScreen(t.x,t.y,high+12);
  const head = cel('blue-meteor', () => {
    const s = new Sheet(0,27,27,27);
    s.line([-22,0,0],[22,0,0],0x76d2ff+GLOW,1.7,0.65);
    s.line([0,0,-21],[0,0,21],0x9feeff+GLOW,1.56,0.72);
    s.puff([0,0,0],13,[0x1d293e,0x38496a,0x8696a7,0x5f6d85],1,8);
    for (let i=0;i<14;i++) {
      const d = i*2.4, r = 5+i*0.57;
      s.put([Math.cos(d)*r,0,Math.sin(d)*r],i%3 ? 0x73ccf9 : 0xffce85,0.72,3,2);
    }
    s.put([0,0,0],0x9ad9ff,0.68,16,5);
    s.put([0,0,0],0x9ad9ff,0.68,5,16);
    s.put([0,0,0],0xfaffff,1,7,7);
    return s;
  });
  if (head) put(ctx,e,head,point.x,point.y,k,sc,1,0.74);
}


// 地上の欠片を鏡が隠す時も、星読みがたぐる糸の向きは見失わない。
function drawCord(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const k = cam.zoom, a = Math.min(1,Math.max(0,(t.t-0.19)*60/34)), u = (1-Math.cos(Math.PI*a))/2;
  const stage = t.t/t.dur, length = t.r * u;
  if (!length) return;
  const yarn = cel('plumb-line',() => {
    const s = new Sheet(0,4,4,4);
    s.put([0,0,0],0x382127,0,5,5);
    s.put([0,0,0],0xffc061,0.54,3,3);
    return s;
  });
  const bead = cel('star-knot',() => {
    const s = new Sheet(0,10,11,11);
    s.put([0,0,0],0x202643,0,7,7);
    s.line([-7,0,0],[7,0,0],0xffe9b5+GLOW,1.9,1);
    s.line([0,0,-9],[0,0,9],0xffe9b5+GLOW,1.9,1);
    s.put([0,0,0],0xfafafa,1,4,4);
    return s;
  });
  const n = Math.ceil(length/3.1);
  for (let i=0; i<=n; i++) {
    const p = i/n, d = p*length, z = 14 + Math.sin(p*Math.PI)*(stage-1)*15;
    const b = i===0 || i===n || (i+Math.floor(t.t*36))%13 === 0;
    const at = cam.toScreen(t.x+Math.cos(t.dir)*d,t.y+Math.sin(t.dir)*d,z);
    const c = b ? bead : yarn;
    if (c) put(ctx,e,c,at.x,at.y,k,sc,b ? 0.98 : 0.47+0.46*stage,0.36);
  }
}

// 牢番が開けた一房。手前の壁が藁を隠す時にも、外れた鎖と鍵を辿れる。
// 足が入れば鍵は消えて、両端の割れた鎖だけが残る。
function cellKey(step: number, inside: boolean): Cel | null {
  return cel(`freed|${step}|${+inside}`,()=>{
    const s = new Sheet(0,54,22), iron=0x242426, gold=0xe8c87a;
    for (const side of [-1,1]) {
      const at=(i:number,z=0) => {
        const a = (i+1.95)*0.142;
        return [side*Math.sin(a)*46,Math.cos(a)*46,z] as const;
      };
      for (let i=0; i<18; i++) {
        if (i%6===4) continue;
        s.line(at(i),at(i+1.1),iron,3.6);
        s.line(at(i,0.8),at(i+0.94,0.8),i%2?0xb7a171:gold,1.4);
        if (i%3===0) s.put(at(i+0.36,0.8),0xffedba,0,2,1);
      }
      const origin = at(0,0.5);
      s.line(origin,[origin[0]+side*(1+step),origin[1],4],iron,4);
      s.line(origin,[origin[0]+side*(1+step),origin[1],5],gold,2);
    }
    if (!inside) {
      // 鍵の輪を上にして落ち、歯が床板に当たる。閂と同じ真鍮の地と白く擦れた角。
      const lean = 0.35+step*0.075, c=Math.cos(lean), v=Math.sin(lean);
      const place=(x:number,y:number)=>[0.87*(x*c-y*v),0,6+2*(4-step)-0.87*(x*v+y*c)] as const;
      const bow = Array.from({length:19},(_,i)=>place(6.6*Math.sin(i*Math.PI/9)-11,6.6*Math.cos(i*Math.PI/9)));
      for (let pass=0;pass<3;pass++) {
        const paint = [iron,0xab8746,0xf2d99c+GLOW][pass], w=[6,3.7,1.65][pass];
        const shaft=(x:number,y:number,u:number,b:number) => s.line(place(x,y),place(u,b),paint,w);
        s.stroke(bow.map(p=>({p,w})),paint);
        shaft(-5,0,18,0); shaft(-1,-2,-1,2);
        shaft(16,1,16,6); shaft(10,1,10,5);
      }
    }
    return s;
  });
}

// 濡れた泥では水しぶきだけだと攻撃の向きが消える。白い背から泡の縁を伝い、先で枝分かれする。
function drawCurrent(t: Tell, ctx: Scene, e: Emission, cam: Camera, sc: number): void {
  const dir=turnOf(t.dir+cam.angle,32), u=Math.cos(t.dir), v=Math.sin(t.dir);
  const ahead=t.t/t.dur, arc=cel(`gal:${dir}`,()=>{
    const s=new Sheet(dir*Math.PI/16,14,4);
    s.line([-9,2,0],[1,-1,0],0x10201e,0,4);
    s.line([0,-1,0],[9,1,0],0x10201e,0,4);
    s.line([-9,2,1],[1,-1,1],0x92c0ad,0.55,2);
    s.line([0,-1,1],[9,1,1],0x95b6a9,0.43,2);
    s.line([0,-1,2],[3,-4,3],0xbed7ca,0.75,1);
    s.put([1,-1,1],0xffefc5,0.82,2,1);
    s.put([-6,4,0],0x98baae,0.75,2,1);
    return s;
  });
  if (!arc) return;
  for (const side of [-1,0,1]) {
    const off=(t.w-2)*side;
    for(let d=side?11:8+t.t*133%34;d<t.r;d+=side?22:34) {
      if (!side && d/t.r>ahead*1.25) break;
      const p=cam.toScreen(t.x+u*d-v*off,t.y+v*d+u*off);
      const bright=side && d>t.r*ahead;
      put(ctx,e,arc,p.x,p.y,cam.zoom,sc,bright?0.7:0.97,bright?0.31:0.77);
    }
  }
}
