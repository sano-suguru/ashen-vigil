// 主ごとの薙ぎの跡と、跳んで落ちた時の絵。何で打たれたのかを、跡の材質だけで言えるようにする。
// 同じ鋼の三日月を使い回すと、どの主も同じ剣を振っているように見える。
import { GLOW, Sheet, dith, noise, rand, type P3 } from './cels';
import { BLOOD, BONE, EARTH, FIRE, SMOKE, STONE, STRIKES, WOOD, bone, chip, dust, slab, slash, spray, turned, type Strike } from './strikes';
import { GUTTER, MURK, TALLOW } from './foestrikes';

const G = GLOW;
const at4 = (f: number, a: readonly number[]): number => a[Math.min(a.length - 1, f)];
/** 薙ぎの跡を描く間の道具。u は弧に沿った割合（0 が振り出し、1 が振り終わり）。 */
interface Path { s: Sheet; f: number; r: number; h: number; t: number; half: number; /** 弧の上の点。 */ at(u: number, d: number, z: number): P3; /** u の所に、いま跡が残っている濃さ（通っていない所は 0）。 */ left(u: number): number; /** 帯。 */ band(w: number, ramp: readonly number[], o?: { r?: number; z?: number; seed?: number; keep?: number; a?: number; b?: number }): void }
type Trail = (p: Path) => void;
/** 振り出しから振り終わりまで n 個を、奥の物から順に置く。 */
const each = (p: Path, n: number, draw: (u: number, k: number, i: number) => void): void => { for (const i of Array.from({ length: n }, (_, i) => i).sort((a, b) => p.s.at(p.at((a + 0.5) / n, 1, 0))[1] - p.s.at(p.at((b + 0.5) / n, 1, 0))[1])) { const u = (i + 0.2 + 0.6 * rand(i, 77)) / n, k = p.left(u); if (k > 0) draw(u, k, i); } };
const cut = (half: number, air: Trail, ground?: Trail): Strike => {
  const path = (s: Sheet, f: number, r: number): Path => {
    const h = at4(f, [0.62, 1, 1, 1, 1, 1]), t = at4(f, [0, 0.02, 0.2, 0.45, 0.7, 0.88]);
    return { s, f, r, h, t, half, at: (u, d, z) => { const a = -half + u * half * 2; return [Math.cos(a) * d, Math.sin(a) * d, z]; }, left: (u) => (u > h || u < t ? 0 : 0.35 + 0.65 * ((u - t) / Math.max(0.05, h - t))),
      band: (w, ramp, o = {}) => { const a = o.a ?? 0, b = o.b ?? 1; if (a > h || b < t) return; slash(s, { r: o.r ?? r, w, a0: -half + a * half * 2, a1: -half + b * half * 2, head: Math.min(1, (h - a) / (b - a)), tail: Math.max(0, (t - a) / (b - a)), z: o.z ?? 12, ky: -0.1, keep: (o.keep ?? 1) * at4(f, [1, 1, 0.9, 0.7, 0.5, 0.35]), glow: 0, ramp, seed: o.seed ?? 5 }); } };
  };
  return { n: 6, fps: 18, turn: 32, reach: (r) => r * 1.14 + 10, up: 58, down: 4, ahead: 8, ...(ground ? { ground: (s: Sheet, f: number, r: number) => ground(path(s, f, r)) } : {}), air: (s, f, r) => air(path(s, f, r)) };
};
/** 弧の下の土が、掃かれて薄く舞う。 */
const swept: Trail = (p) => each(p, 7, (u, k, i) => p.s.puff(p.at(u, p.r * (0.84 + 0.12 * rand(i, 5)), 2 + p.f), 5.5 - p.f * 0.6, EARTH, 0.8 * k - p.f * 0.08, i));

/** 炎の尾：帯の上に舌が立ち、振り切った側へなびく。wax は垂れる蝋の数、thin は槍の先のように細い跡。 */
const flame = (tall: number, thin: number, wax: number): Trail => (p) => {
  const { s, f, r } = p; p.band(r * 0.24 * thin, [0x2c1712, 0x20120e, 0x180f0c, 0x120c0a], { z: 7, seed: 3 }); p.band(r * 0.15 * thin, [FIRE[2] + G, FIRE[3] + G, FIRE[4], FIRE[5]], { z: 9 });
  each(p, Math.round((r * p.half) / 7.5), (u, k, i) => { const h = (7 + 15 * rand(i, 1)) * tall * k * at4(f, [0.8, 1, 0.9, 0.75, 0.55, 0.4]); s.tongue(p.at(u, r * (0.99 - 0.17 * thin * rand(i, 2)), 8), h, 5 + 2.6 * k, FIRE, rand(i, f), (rand(i, 3) - 0.75) * 0.5); });
  each(p, 11, (u, k, i) => { const q = p.at(u, r * (1.02 + 0.03 * f * rand(i, 9)), 10 + (6 + 14 * rand(i, 6)) * (0.3 + f * 0.2)); s.put(q, FIRE[k > 0.7 ? 0 : 2] + G, 1, 1 + (i % 2), 1 + (i % 3 === 0 ? 1 : 0)); });
  if (f > 1) each(p, 5, (u, _k, i) => s.puff(p.at(u, r * 0.92, 20 + f * 4), 4 + f * 0.6, SMOKE, 0.75 - f * 0.08, i));
  each(p, wax, (u, _k, i) => { const l = 3 + 6 * rand(i, 8) + f; s.stroke([{ p: p.at(u, r * 0.93, 9), w: 3.2 }, { p: p.at(u, r * 0.95, Math.max(0, 9 - l)), w: 1.6 }], (t, e) => (e > 0.7 ? TALLOW[3] : t > 0.6 ? TALLOW[0] : TALLOW[1])); });
};
/** 溝になった土の跡。黒い溝は、次の予兆の割れ目と紛れるので引かない。 */
const scraped = (n: number, w: number): Trail => (p) => { for (let i = 0; i < n; i++) { const d = p.r * (0.97 - i * 0.105); p.s.stroke(Array.from({ length: 15 }, (_, j) => { const u = p.t + (p.h - p.t) * (j / 14); return { p: p.at(u, d + Math.sin(j * 1.7 + i) * 1.2, 0), w: w * Math.sin(Math.min(1, j / 13 + 0.03) * 3.1) + 0.5 }; }), (t, e) => (e > 0.55 ? EARTH[0] : rand(Math.floor(t * 20), i, 4) < 0.3 ? EARTH[2] : EARTH[1])); } };

const ribbon = (p: Path, hue: readonly number[], w: number): void => { const { s, f, r, h, t, half } = p; s.plane(12, 0, -0.1, r * 1.08, (x, y) => { const d = Math.hypot(x, y), u = (Math.atan2(y, x) + half) / (half * 2); if (u > h || u < t) return 0; const v = (u - t) / Math.max(0.01, h - t), wave = Math.sin(v * 9 + f * 1.3) * 4 * (1 - v * 0.7), e = (d - r * 0.9 - wave) / (r * w * (0.35 + 0.65 * v)); if (Math.abs(e) > 1) return 0; if (noise(d * 0.6 + 9, u * 20 + 30, 4) > 0.5 + v * 0.7) return 0; if (Math.abs(e) > 0.72) return hue[0]; const fold = Math.cos(v * 9 + f * 1.3 + e * 0.7); return fold > 0.45 ? hue[1] : fold > -0.4 ? hue[2] : hue[3]; }); };

const TRAILS: Record<string, readonly [Trail, Trail?]> = {
  // 灯芯の腕：高い炎と、滴る蝋
  wick: [flame(2, 1.15, 9), swept],
  // 火を付けた槍：細く長い炎の筋
  lance: [flame(0.8, 0.45, 0), swept],
  // 蝋燭の短刀：低い炎が切れ切れに並ぶ
  candle: [flame(0.5, 0.7, 12), swept],
  // 骨の頭の撞木：重い玉の残像が、土を巻いて続く
  clapper: [(p) => { const { s, r, h, f } = p; each(p, 13, (u, k, i) => s.puff(p.at(u, r * (0.78 + 0.16 * rand(i, 4)), 7 + 4 * rand(i, 6)), (6 + 5 * k) * at4(f, [1, 1, 0.95, 0.85, 0.7, 0.6]), EARTH, 0.95 * k - f * 0.06, i)); if (f < 5) for (let j = 3; j >= 0; j--) { const u = h - j * 0.15 - f * 0.012; if (u < p.t || f > 2 && j) continue; const b = p.at(u, r * 0.84, 13), n = 9.5 - j * 1.5; s.puff(b, n + 1.4, [0x1c1810, 0x1c1810, 0x1c1810], j ? 0.7 : 1, 3); s.puff(b, n, j > 1 ? [BONE[2], BONE[2], BONE[3], BONE[3]] : BONE, j ? 0.85 - j * 0.16 : 1, 3); } each(p, 8, (u, _k, i) => chip(s, ...s.at(p.at(u, r * (1 + 0.04 * f), 4 + 16 * rand(i, 2) * Math.sin(Math.min(3, 0.6 + f * 0.6)))), 1.2 + 1.4 * rand(i, 3), i, i % 3 ? EARTH : [0x7c8a4e, 0x566036, 0x343c22])); }, scraped(2, 7)],
  // 蟲の胴：土が波になってめくれる
  bodywave: [(p) => { const { s, r, f } = p, k0 = at4(f, [0.7, 1, 0.95, 0.75, 0.5, 0.25]); each(p, Math.round((r * p.half) / 9), (u, k, i) => { const a = -p.half + u * p.half * 2, q = p.at(u, r * (0.9 + 0.06 * rand(i, 2)), 0); slab(s, q[0], q[1], a + 1.571, 6 + 3 * rand(i, 3), (9 + 13 * rand(i, 4)) * k * k0, -0.5, EARTH, i); if (i % 2 === 0) s.puff(p.at(u, r * 0.98, 6 + f * 3), 6 + f * 0.6, EARTH, 0.85 - f * 0.12, i); }); each(p, 9, (u, _k, i) => chip(s, ...s.at(p.at(u, r * (1 + 0.03 * f), 8 + 22 * rand(i, 5) * Math.sin(Math.min(3.1, 0.5 + f * 0.55)))), 1.4 + 2 * rand(i, 6), i, EARTH)); }, scraped(3, 9)],
  // 館の主の爪：四本の裂け目が、少しずつ遅れて走る
  rend: [(p) => { for (let i = 0; i < 4; i++) p.band(p.r * 0.07, [0xf0e2cc, 0xc9a68c, BLOOD[1], BLOOD[2]], { r: p.r * (1 - i * 0.125), z: 13 - i, a: i * 0.05, b: 1 - (3 - i) * 0.03, seed: 11 + i }); each(p, 7, (u, k, i) => p.s.line(p.at(u, p.r * 0.95, 11), p.at(u + 0.02, p.r * (1.02 + 0.03 * p.f), 11 - 2 * p.f * rand(i, 2) + 4 * k), BLOOD[i % 2], 1.8, 0.7)); }, scraped(4, 3)],
  // 司教の杖：煤が帯を引き、消えかけの火と蝋が飛ぶ
  crozier: [(p) => { const { s, r, f } = p; p.band(r * 0.3, [0x3a3340, 0x2b2530, 0x1f1a22, 0x151117], { z: 9, seed: 3 }); p.band(r * 0.1, [GUTTER[1], GUTTER[2], GUTTER[3], 0x2b2530], { seed: 8 }); each(p, 9, (u, k, i) => s.tongue(p.at(u, r * (0.95 - 0.08 * rand(i, 1)), 11), (4 + 8 * rand(i, 2)) * k * at4(f, [1, 1, 0.9, 0.7, 0.4, 0.2]), 4, GUTTER, rand(i, f), -0.25)); each(p, 13, (u, _k, i) => { const d = r * (0.94 + (0.05 + 0.05 * rand(i, 3)) * f), z = 12 + 8 * rand(i, 4) * Math.sin(Math.min(3.1, 0.5 + f * 0.6)), n = 1.6 + 2 * rand(i, 5); s.stroke([{ p: p.at(u - 0.02, d - 5, z), w: n * 0.5 }, { p: p.at(u, d, z), w: n + 1 }], (_t, e) => (e > 0.7 ? TALLOW[4] : e > 0.3 ? TALLOW[1] : TALLOW[0])); }); }, swept],
  // 最初の番人の古い剣：細く欠けた刃の跡に、夜を数える刻み目が立つ
  tally: [(p) => { const { s, r, f } = p; p.band(r * 0.16, [0x8c8672, 0x6a6556, 0x4a463c, 0x302d27], { z: 10, seed: 5 }); for (let i = 0; i < 5; i++) p.band(r * 0.07, [0xe6dfca, 0xb4ac96, 0x7e7867, 0x4a463c], { a: i / 5, b: i / 5 + 0.17, r: r - 2 * rand(i, 4), seed: 9 + i }); for (let i = 0; i < 5; i++) { const u = 0.14 + i * 0.18, k = p.left(u); if (!k) continue; const sl = i === 4 ? 0.09 : 0, z = 9 + f; s.stroke([{ p: p.at(u - sl, r * 0.74, z), w: 1 }, { p: p.at(u, r * 0.9, z + 1), w: 3.6 - f * 0.4 }, { p: p.at(u + sl, r * 1.06, z), w: 1 }], (_t, e) => (e > 0.6 ? 0x3a352c : e > 0.3 ? 0xa79f8a : 0xeee7d2)); } spray(s, 8, p.at(0.6, r * 0.8, 6), 0, 1.2, r * 0.35, 12, f / 6, STONE, 3, 1.8); }, scraped(1, 3)],
  // 牢番の鍵束：真鍮の細い筋が何本も並び、先に鍵の歯が残る
  keys: [(p) => { const { s, r, f, h } = p, BR = [0xe0bc62, 0xa47a34, 0x64481e, 0x2c200f]; p.band(r * 0.34, [0x2a251c, 0x231e18, 0x1b1712, 0x14110d], { z: 9, seed: 5, keep: 0.8 }); for (let i = 0; i < 6; i++) { const d = r * (1 - i * 0.062); p.band(3.4, [BR[0], BR[1], BR[2], BR[3]], { r: d, a: 0.04 * rand(i, 1), b: 1 - 0.09 * rand(i, 2), seed: 20 + i, z: 12 + (i % 2) }); if (f < 3) { const u = h - 0.09 * rand(i, 2) - 0.02, q = p.at(u, d, 13); s.stroke([{ p: p.at(u - 0.05, d, 13), w: 2.6 }, { p: q, w: 2.6 }], (_t, e) => (e > 0.6 ? BR[3] : BR[0])); s.put(q, BR[3], 0, 5, 5); s.put(q, BR[0], 0, 3, 3); s.put(p.at(u - 0.03, d, 10.4), BR[1], 0, 2, 3); } } if (f < 5) spray(s, 9, p.at(0.7, r * 0.8, 10), 0, 1.4, r * 0.4, 14, f / 6, [0xffe09a, 0xd89a48, 0x6a4030], 4, 1.6); }, swept],
  // 渡し守の竿：掬い上げた泥水が、幕になって倒れる
  oar: [(p) => { const { s, r, f } = p, k0 = at4(f, [0.75, 1, 1, 0.8, 0.5, 0.25]); p.band(r * 0.2, [MURK[2], MURK[3], MURK[3], MURK[4]], { z: 6, seed: 3 }); each(p, Math.round((r * p.half) / 7), (u, k, i) => { const h = (8 + 18 * rand(i, 1)) * k * k0, d = r * (0.88 + 0.08 * rand(i, 2)); s.stroke([{ p: p.at(u, d, 1), w: 7 }, { p: p.at(u + 0.012, d + 3, h * 0.75), w: 4.4 }, { p: p.at(u + 0.03, d + 7 + f * 2, h), w: 1.4 }], (t, e) => (e > 0.74 ? MURK[4] : t > 0.82 ? MURK[1] : e > 0.36 ? MURK[3] : rand(Math.floor(t * 8), i) < 0.3 ? MURK[1] : MURK[2])); }); each(p, 16, (u, _k, i) => s.put(p.at(u, r * (0.98 + 0.05 * f * rand(i, 3)), 6 + 24 * rand(i, 4) * Math.sin(Math.min(3.1, 0.6 + f * 0.55))), MURK[i % 3], 0, 2, 1 + (i % 2))); }, (p) => each(p, 8, (u, _k, i) => { const [X, Y] = p.s.at(p.at(u, p.r * (0.9 + 0.1 * rand(i, 1)), 0)), w = 6 + 4 * rand(i, 2); for (let j = -4; j <= 4; j++) for (let v = -10; v <= 10; v++) { const d = Math.hypot(v / w, j / (w * 0.42)) * (0.8 + 0.4 * rand(i, v >> 2)); if (d < 1 && dith(X + v, Y + j, 1.7 - d - p.f * 0.12)) p.s.dot(Math.round(X) + v, Math.round(Y) + j, d > 0.7 ? MURK[4] : MURK[3]); } })],
  // 名を消された番人の鑿：石の粉と、削り出された石片。跡は刃でなく、彫られた線
  chisel: [(p) => { const { s, r, f } = p; for (let i = 0; i < 3; i++) p.band(4.6 - i, [STONE[0], STONE[1], STONE[2], STONE[3]], { r: r * (1 - i * 0.07) + Math.sin(i * 3) * 2, a: 0.05 * i, b: 1 - 0.12 * i, z: 9 - i * 2, seed: 30 + i, keep: 0.85 }); each(p, 10, (u, k, i) => s.puff(p.at(u, r * (0.9 + 0.1 * rand(i, 1)), 5 + f * 2.4), 4.5 + 2.5 * k, [STONE[0], STONE[1], STONE[2], STONE[2]], 0.8 * k - f * 0.07, i)); each(p, 12, (u, _k, i) => { const z = 5 + 26 * rand(i, 2) * Math.sin(Math.min(3.1, 0.5 + f * 0.6)), q = p.at(u, r * (0.96 + 0.04 * f * rand(i, 3)), z), a = i * 1.3; s.stroke([{ p: q, w: 4.6 }, { p: [q[0] + Math.cos(a) * 5, q[1] + Math.sin(a) * 5, q[2] + 3], w: 1.6 }], (_t, e) => (e > 0.66 ? 0x1b1815 : e > 0.3 ? STONE[1] : STONE[0])); }); }, (p) => { for (let i = 0; i < 6; i++) { const u = 0.08 + i * 0.16; if (p.left(u) <= 0) continue; const w = 0.045; p.s.line(p.at(u, p.r * 0.8, 0), p.at(u + w * (i % 2 ? 1 : -1), p.r * 1.02, 0), STONE[1], 2.4, 1.4); p.s.line(p.at(u - w, p.r * 0.91, 0), p.at(u + w, p.r * 0.91, 0), STONE[2], 2, 1.2); } }],
  // 胸の骨の番のあばらの刀：反った骨が、扇の骨のように残る
  ribs: [(p) => { const { s, r, f, h } = p; p.band(r * 0.1, [BONE[1], BONE[2], BONE[3], 0x2e281e], { z: 8, seed: 4 }); const n = 8; for (let i = 0; i < n; i++) { const u = h - i * 0.115, k = p.left(u); if (k <= 0 || f > 2 && i % 2) continue; const w = (5.4 - i * 0.42) * at4(f, [1, 1, 0.9, 0.75, 0.6, 0.4]), pts = [0.34, 0.6, 0.82, 1].map((d, j) => ({ p: p.at(u - (1 - j / 3) ** 2 * 0.14, r * d, 9 + 7 * Math.sin(j * 1.05)), w: w * [0.7, 1.05, 0.9, 0.3][j] })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c1810); s.stroke(pts, (_t, e) => (e > 0.6 ? BONE[i > 2 ? 3 : 2] : e > 0.28 || i > 3 ? BONE[i > 3 ? 2 : 1] : BONE[0])); } spray(s, 9, p.at(0.6, r * 0.8, 10), 0, 1.3, r * 0.35, 12, f / 6, BONE, 5, 1.8); }, swept],
  // 骨の谷の王の拳：束ねた骨が、振るたびに崩れて飛ぶ
  bonefist: [(p) => { const { s, r, f, h } = p; each(p, 12, (u, k, i) => s.puff(p.at(u, r * (0.76 + 0.2 * rand(i, 4)), 5 + f * 1.4), 6 + 4 * k, [BONE[1], BONE[2], BONE[3], EARTH[3]], 0.72 * k - f * 0.05, i)); each(p, 15, (u, k, i) => { const a = i * 2.1 + f * 0.7, q = p.at(u, r * (0.8 + 0.2 * rand(i, 1) + 0.02 * f), 7 + 13 * rand(i, 2) * Math.sin(Math.min(3.1, 0.7 + f * 0.5))); bone(s, q, [Math.cos(a), Math.sin(a) * 0.7, Math.sin(a * 1.7) * 0.6], 9 + 8 * rand(i, 3), 2.6 + k); }); if (f < 3) { const q = p.at(h - 0.03, r * 0.88, 14); s.puff(q, 11, [0x1c1810, 0x1c1810], 1, 2); s.puff(q, 9.6, BONE, 1, 2); const [X, Y] = s.at(q); for (const v of [-3, 3]) for (let j = -2; j <= 1; j++) for (let i = -1; i <= 1; i++) s.dot(Math.round(X) + v + i, Math.round(Y) + j, 0x17120c); s.dot(Math.round(X), Math.round(Y) + 4, 0x17120c); } }, scraped(2, 6)],
  // 積まれた聖者の腕：巻いた緋の布と、ほどけて飛ぶ金の珠
  relic: [(p) => { const { s, r, f } = p; ribbon(p, [0xc89a44, 0x9c3a2e, 0x6e2420, 0x431614], 0.13); each(p, 12, (u, _k, i) => { const q = p.at(u, r * (0.95 + 0.05 * f * rand(i, 1)), 9 + 18 * rand(i, 2) * Math.sin(Math.min(3.1, 0.5 + f * 0.55))); s.put(q, 0x3a2810, 0, 4, 4); s.put(q, i % 3 ? 0xd6a850 : 0xb8b09a, 0, 2, 2); }); each(p, 4, (u, _k, i) => bone(s, p.at(u, r * (0.8 + 0.05 * f), 9 + 6 * rand(i, 3)), [Math.cos(i * 2 + f), Math.sin(i * 2 + f), 0.4], 9, 2.4)); }, swept],
};
/** 主ごとの薙ぎの跡。書かない敵は strikes.ts の foeCut を使う。 */
export const TRAIL_OF: Readonly<Record<string, string>> = { wickman: 'wick', rider: 'lance', nurse: 'candle', toller: 'clapper', quarry: 'bodywave', manor: 'rend', bishop: 'crozier', firstkeeper: 'tally', turnkey: 'keys', ferryman: 'oar', nameless: 'chisel', heartward: 'ribs', bones: 'bonefist', reliquary: 'relic' };
for (const [k, [air, ground]] of Object.entries(TRAILS)) { STRIKES[`${k}swing`] = cut(1.1, air, ground); STRIKES[`${k}wide`] = cut(1.6, air, ground); }

type Debris = (s: Sheet, x: number, y: number, a: number, k: number, i: number, q: number) => void;
/** 着地：落ちた者の体から出る物が、輪になって外へ跳ねる。k は飛んだ割合（0〜1）。 */
const land = (n: number, draw: Debris, o: { ramp?: readonly number[]; smoke?: number; early?: (s: Sheet, f: number, r: number, q: number) => void } = {}): Strike => ({ n: 7, fps: 16, turn: 1, reach: (r) => r * 1.3 + 14, up: 52, seeds: 3,
  ground(s, f, r, q) { turned(s, r * at4(f, [0.6, 0.85, 0.95]), q, o.ramp); },
  air(s, f, r, q) { const k = (f + 0.6) / 7.6; if (f < 5) dust(s, o.smoke ?? 7, r * (0.55 + f * 0.13), 5.5 + r * 0.03 + f * 0.6, 0.85 - f * 0.17, q, o.ramp ?? EARTH); for (const [x, y, a, i] of Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + rand(i, q) * 0.5, d = r * (0.3 + (0.55 + 0.35 * rand(i, q, 1)) * k); return [Math.cos(a) * d, Math.sin(a) * d, a, i] as const; }).sort((u, v) => u[1] - v[1])) draw(s, x, y, a, k, i, q); o.early?.(s, f, r, q); } });
const hop = (k: number, h: number): number => Math.max(0, 4 * h * k * (1 - k));
const coal = (s: Sheet, x: number, y: number, k: number, i: number, q: number, ramp: readonly number[], n = 2.4): void => chip(s, ...s.at([x, y, hop(k, 14 + 14 * rand(i, q, 3)) + 1]), n * (0.6 + 0.7 * rand(i, q, 4)), i + q, ramp);
const LANDS: Record<string, Strike> = {
  // 処刑台の板が跳ね、血が散る
  headsman: land(11, (s, x, y, a, k, i, q) => { const z = hop(k, 16 + 12 * rand(i, q, 3)), b = a + 1.2 + k * 3; if (i % 3) s.blade([x - Math.cos(b) * 7, y - Math.sin(b) * 7, z], [x + Math.cos(b) * 7, y + Math.sin(b) * 7, z + 3], () => 2.2, (_t, v) => (v < -0.2 ? WOOD[0] : WOOD[2]), 0x140e08); else s.line([x, y, z], [x * 1.12, y * 1.12, z * 0.7], BLOOD[i % 2], 2.6, 1); }),
  // 門扉の鋲と、割れた厚板
  warden: land(12, (s, x, y, a, k, i, q) => { const z = hop(k, 18 * rand(i, q, 3) + 6); if (i % 2) { s.put([x, y, z], 0x15161a, 0, 5, 5); s.put([x, y, z], 0x8d94a2, 0, 3, 2); } else slab(s, x, y, a + 1.57, 5, 12 * (1 - k) + 2, -0.7, WOOD, i + q); }),
  // 鐘が落ちて、草の付いた土の畝が押し出される
  toller: land(14, (s, x, y, a, k, i, q) => { const h = (15 * (1 - k) + 2) * (0.7 + 0.5 * rand(i, q, 3)); slab(s, x, y, a + 1.57, 7, h, -0.6, EARTH, i + q); for (let j = 0; j < 3; j++) s.line([x - 3 + j * 3, y, h - 1], [x - 4 + j * 4, y, h + 4], j % 2 ? 0x7c8a4e : 0x566036, 1.2); }, { smoke: 4 }),
  // 骨が外れて転がる
  bones: land(16, (s, x, y, a, k, i, q) => bone(s, [x, y, hop(k, 14 + 16 * rand(i, q, 3)) + 2], [Math.cos(a * 2 + k * 4), Math.sin(a * 2 + k * 4), 0.4], 9 + 8 * rand(i, q, 4), 3), { ramp: [BONE[1], EARTH[0], EARTH[1], EARTH[2]] }),
  // 爪で滑り込む：前へ掻いた爪跡と、千切れた毛
  manor: { ...land(9, (s, x, y, a, k, i, q) => { const z = hop(k, 12 * rand(i, q, 3) + 4); s.line([x, y, z], [x + Math.cos(a) * 6, y + Math.sin(a) * 6, z + 3], i % 2 ? 0x5e2a52 : 0x3c2a22, 2, 0.8); }, { smoke: 5 }), ground(s, f, r, q) { for (const g of [0, 1.7, 3.3, 4.9]) for (let i = -1; i <= 1; i++) { const a = g + q + i * 0.13; s.stroke([0.34, 0.6, 0.85, 1].map((d, j) => ({ p: [Math.cos(a) * r * d, Math.sin(a) * r * d, 0] as P3, w: [1, 4, 3, 0.8][j] * at4(f, [0.7, 1]) })), (_t, e) => (e > 0.55 ? EARTH[0] : EARTH[2])); } } },
  // 礼拝堂の床石が割れて起きる
  firstkeeper: land(11, (s, x, y, a, k, i, q) => slab(s, x, y, a + 1.57, 6 + 2 * rand(i, q, 5), 17 * (1 - k) + 2, -0.8, [STONE[0], STONE[1], STONE[2], STONE[3], 0x1c1a17], i + q), { ramp: STONE, smoke: 5 }),
  // 掘り屑：大きな切石と火花
  foreman: land(12, (s, x, y, _a, k, i, q) => coal(s, x, y, k, i, q, STONE, 4.6), { ramp: [STONE[1], STONE[2], EARTH[1]], early: (s, f, r, q) => { if (f < 4) spray(s, 10, [0, 0, 4], 0, 3.14, r * 0.8, 22, (f + 0.5) / 5, [0xffe09a, 0xd89a48, 0x6a4030], q, 1.6, 1); } }),
  // 冷えた殻が砕ける
  fallenstar: land(14, (s, x, y, a, k, i, q) => { const h = (18 * (1 - k) + 3) * (0.6 + 0.6 * rand(i, q, 3)); s.blade([x, y, 0], [x + Math.cos(a) * h * 0.6, y + Math.sin(a) * h * 0.6, h], (t) => 3 * (1 - t) + 0.3, (t, v) => (t > 0.75 ? 0xf4f9ff + G : v < 0 ? 0xb8d2f6 : 0x5c76a8), 0x161c2c); }, { ramp: [0x8a9cc0, 0x5c6c92, 0x3a4664], smoke: 4 }),
  // 太鼓の革が鳴り、あばらが輪になって起きる
  heartward: land(12, (s, x, y, a, k, i, q) => { const h = (17 * (1 - k) + 3) * (0.7 + 0.5 * rand(i, q, 3)), pts = [0, 0.4, 0.75, 1].map((t) => ({ p: [x + Math.cos(a) * h * 0.7 * t * (1 - t) * 2, y + Math.sin(a) * h * 0.7 * t * (1 - t) * 2, h * t] as P3, w: 4.4 * (1 - t * 0.75) })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c1810); s.stroke(pts, (_t, e) => (e > 0.6 ? BONE[2] : e > 0.3 ? BONE[1] : BONE[0])); }, { smoke: 5 }),
  // 名の彫られた石板が割れる
  nameless: land(9, (s, x, y, a, k, i, q) => { slab(s, x, y, a + 1.57, 8, 19 * (1 - k) + 2, -0.5, [0xa7a69c, 0x7c7b73, 0x55544f, 0x35342f], i + q); if (k < 0.6) s.line([x - 3, y, 9 * (1 - k)], [x + 3, y, 9 * (1 - k) + 2], 0x23221e, 1.4); }, { ramp: STONE, smoke: 5 }),
  // 背の剣がこぼれ、外へ滑る
  swordchild: land(9, (s, x, y, a, k, i, q) => { const z = hop(k, 14 * rand(i, q, 3) + 4) + 1, b = a + (1 - k) * 2, c = Math.cos(b), n = Math.sin(b); s.blade([x - c * 9, y - n * 9, z], [x + c * 9, y + n * 9, z], (t) => (t < 0.24 ? 1 : t < 0.3 ? 3.4 : 2 * Math.min(1, (1 - t) * 5) + 0.2), (t, v) => (t < 0.24 ? WOOD[1] : t < 0.3 ? 0x8a7a5c : v < 0 ? 0xc2ccd0 : 0x586168), 0x100d10); }),
};
for (const [k, s] of Object.entries(LANDS)) STRIKES[`slam:${k}`] = s;
