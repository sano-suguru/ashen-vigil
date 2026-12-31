// 敵と主の、力で打つ大技の当たりの絵。主人公の祈り（金の灯・白い花）と取り違えないよう、煤けた蝋・泥水・焼け跡で描く。
// 予兆（omens.ts）で地に置いた物が、そのまま噴き上がる形にして、兆しと当たりを一続きに見せる。
import { installFragments } from './fragments';
import { BLADE_FAN } from '../game/constants';
import { GLOW, Sheet, dith, noise, rand, type P3 } from './cels';
import { BONE, EARTH, FIRE, SMOKE, STRIKES, WOOD, cracks, dust, rocks, spray, turned, type Strike } from './strikes';

const G = GLOW, INK = 0x100d10;
/** 主の溶けた蝋。灰の混じった白で、縁は煤ける。 */
export const TALLOW = [0xeee8dc, 0xc6bcaa, 0x8f8576, 0x574f49, 0x2b262a] as const;
/** くすぶる灯：芯は白く、縁は紫がかった灰。金にすると主人公の灯に見える。 */
export const GUTTER = [0xf6f0fa, 0xc3b6d2, 0x837796, 0x453d54] as const;
/** 濁った水。白い線で縁取らず、頭の泡だけを明るくする。 */
export const MURK = [0xd4e2de, 0x8ca8a8, 0x537277, 0x2f474e, 0x182930] as const;

/** 腐った泥。 */
const BOG = [0xaea67e, 0x77704c, 0x514c34, 0x322f22, 0x191711] as const;

const at4 = (f: number, a: readonly number[]): number => a[Math.min(a.length - 1, f)];
/** 奥の物から順に描く。 */
const back = (n: number, f: (i: number) => { x: number; y: number }, draw: (x: number, y: number, i: number) => void): void => { for (const [x, y, i] of Array.from({ length: n }, (_, i) => { const p = f(i); return [p.x, p.y, i] as const; }).sort((a, b) => a[1] - b[1])) draw(x, y, i); };
/** 縁の欠けた溜まり。 */
const pool = (s: Sheet, x: number, y: number, r: number, q: number, f: (d: number, X: number, Y: number) => number): void => s.plane(0, 0, 0, Math.hypot(x, y) + r * 1.4, (u, v, X, Y) => { u -= x; v -= y; if (Math.abs(u) > r * 1.3 || Math.abs(v) > r * 1.3) return 0; const a = Math.atan2(v, u), d = Math.hypot(u, v) / (r * (0.72 + 0.5 * noise(Math.cos(a) * 1.7 + 7, Math.sin(a) * 1.7 + 7, q))); return d < 1 ? f(d, X, Y) : 0; });
/** 噴き上がって固まる蝋の柱。先が丸く、脇に垂れが付く。 */
function gush(s: Sheet, x: number, y: number, h: number, w: number, lean: number, q: number, ramp: readonly number[] = TALLOW): void {
  if (h < 1.5) return; const P = (t: number): P3 => [x + lean * t * t, y, h * t], pts = [0, 0.3, 0.6, 0.85, 1].map((t, i) => ({ p: P(t), w: w * [1.35, 0.9, 0.7, 0.85, 0.5][i] }));
  s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), INK); s.stroke(pts, (t, e) => (e > 0.7 ? ramp[3] : t > 0.8 && e < 0.5 ? ramp[0] : e > 0.38 ? ramp[2] : rand(Math.floor(t * 8), q) < 0.4 ? ramp[0] : ramp[1]));
}
/** 突き上げた水。太い柱にすると瓶が並んで見えるので、低い芯のまわりへ、細い筋が冠の形に割れて倒れる。 */
function spout(s: Sheet, x: number, y: number, h: number, w: number, lean: number, q: number, M: readonly number[] = MURK): void {
  if (h < 1.5) return; const jet = (dx: number, dy: number, k: number, w0: number): void => s.stroke([0, 0.35, 0.7, 1].map((t, i) => ({ p: [x + lean * t + dx * t * t, y + dy * t * t, h * k * Math.sin(t * 2.1) * 1.1] as P3, w: w0 * [1.5, 1, 0.7, 0.35][i] })), (t, e) => (e > 0.74 ? M[4] : t > 0.8 ? M[1] : e > 0.42 ? M[3] : rand(Math.floor(t * 9), q) < 0.3 ? M[1] : M[2]));
  back(5, (i) => ({ x: 0, y: Math.sin(i * 1.26 + q) }), (_x, _y, i) => jet(Math.cos(i * 1.26 + q) * h * 0.55, Math.sin(i * 1.26 + q) * h * 0.55, 0.6 + 0.35 * rand(i, q, 7), w * 0.3)); jet(0, 0, 1, w * 0.42);
  for (let i = 0; i < 6; i++) { const c = i * 2.4 + q, d = h * (0.25 + 0.5 * rand(i, q)); s.put([x + lean + Math.cos(c) * d, y + Math.sin(c) * d, h * (0.45 + 0.7 * rand(i, q, 2))], M[i % 3], 0, 1 + (i % 2), 1 + (i % 2)); }
}
/** 錆びて刃こぼれした剣。base が柄頭の側、tip が切っ先。hilt がなければ、地から突き出た刃だけになる。 */
const RUSTED = [0xc2ccd0, 0x87929a, 0x586168, 0x343a40] as const;
function blade(s: Sheet, base: P3, tip: P3, w: number, q: number, hilt = true): void {
  s.blade(base, tip, (t) => (hilt && t < 0.26 ? (t < 0.05 ? w * 0.7 : t > 0.2 ? w * 1.7 : w * 0.42) : t > 0.82 ? w * ((1 - t) / 0.18) + 0.3 : w), (t, v) => (hilt && t < 0.2 ? (t < 0.05 ? 0x9a7a44 : v < 0 ? WOOD[1] : WOOD[2]) : hilt && t < 0.26 ? (v < 0 ? 0x8a7a5c : 0x4c4234) : v < -0.45 ? RUSTED[0] : rand(Math.floor(t * 15), q, v < 0.2 ? 3 : 4) < 0.26 ? (v < 0.2 ? 0x8a5238 : 0x54302a) : v < 0.2 ? RUSTED[1] : v < 0.5 ? RUSTED[3] : RUSTED[2]), INK);
}
/** 内へ曲がったあばら。a は曲がる向き。 */
function rib(s: Sheet, x: number, y: number, a: number, h: number, w: number): void {
  if (h < 2) return; const pts = [0, 0.3, 0.6, 0.85, 1].map((t) => ({ p: [x + Math.cos(a) * h * 0.55 * t * t, y + Math.sin(a) * h * 0.55 * t * t, h * Math.sin(t * 1.9) / 0.95] as P3, w: w * (1 - t * 0.75) + 0.6 }));
  s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c1810); s.stroke(pts, (t, e) => (e > 0.62 ? BONE[2] : t > 0.7 ? BONE[0] : e > 0.3 ? BONE[1] : BONE[0]));
}
/** 筋に沿って、手前の物が奥の物を隠す順に描く。 */
const along = (s: Sheet, m: number, draw: (i: number) => void): void => { for (const i of Array.from({ length: m }, (_, i) => i).sort((a, b) => (a - b) * (s.s >= 0 ? 1 : -1))) draw(i); };

/** 輪に並ぶ物の数と場所。間を抜き、内外へばらして、円の線に見せない。 */
const belt = (s: Sheet, r: number, gap: number, deep: number, q: number, draw: (x: number, y: number, a: number, i: number) => void): void => { const n = Math.max(7, Math.round((r * 6.283) / gap)), A = (i: number): number => ((i + 0.5 * rand(i, q, 41)) / n) * 6.283; back(n, (i) => { const d = r - deep * (0.15 + 0.8 * rand(i, q, 42)); return { x: Math.cos(A(i)) * d, y: Math.sin(A(i)) * d }; }, (x, y, i) => { if (rand(i, q, 43) > 0.12) draw(x, y, A(i), i); }); void s; };
/** 円の中へ均して散らす。 */
const strewn = (n: number, r: number, q: number, draw: (x: number, y: number, a: number, i: number) => void): void => back(n, (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt((i + 0.4) / n); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => draw(x, y, i * 2.39996 + q, i));

/** 寄せる水。dry は乾いたままの内側の割合で、当たらない所まで水を描かない。 */
const flood = (dry: number): Strike => ({ n: 8, fps: 14, turn: 1, reach: (r) => r + 10, up: 46, seeds: 2,
  ground(s, f, r, q) { s.plane(0, 0, 0, r + 6, (x, y, X, Y) => { const a = Math.atan2(y, x), n = noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, q), d = Math.hypot(x, y) / (r * (0.94 + 0.08 * n)), e = d - dry - 0.05 * n; if (d > 1 || e < 0 || !dith(X, Y, 1.25 - f * 0.13 - Math.max(0, 0.06 - e) * 8)) return 0; const v = noise(x * 0.07 + 40, y * 0.13 + 40 + f * 0.3, q); return v > 0.68 ? MURK[2] : v > 0.42 ? MURK[3] : MURK[4]; }); },
  air(s, f, r, q) { const k = at4(f, [0.55, 1, 1.05, 0.85, 0.6, 0.36, 0.18, 0.08]), n = Math.min(80, Math.round((r * r * (1 - dry * dry)) / 230)), in2 = (dry + 0.05) ** 2; back(n, (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt(in2 + (0.96 - in2) * ((i + 0.5) / n)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => spout(s, x, y, (10 + 20 * rand(i, q)) * k, 9, (rand(i, q, 2) - 0.5) * 8, i + q)); } });

export const FOE_STRIKES: Record<string, Strike> = {
  // 頭の上から煮えた蝋が落ち、冠の形に跳ねて、そのまま固まる
  waxfall: { n: 8, fps: 14, turn: 1, reach: (r) => r * 1.3 + 4, up: 96, seeds: 3, light: [[214, 200, 235], 0.12],
    ground(s, f, r, q) { pool(s, 0, 0, r * at4(f, [0.5, 0.85, 1, 1]), q, (d, X, Y) => (d > 0.88 ? (dith(X, Y, 0.7) ? 0x17131a : 0) : d > 0.68 ? TALLOW[3] : f > 5 ? (dith(X, Y, 1.5 - f * 0.12) ? TALLOW[3] : 0x17131a) : noise(X * 0.18 + 40, Y * 0.3 + 40, q) > 0.55 ? TALLOW[1] : TALLOW[2])); },
    air(s, f, r, q) {
      const k = at4(f, [0.3, 0.9, 1.1, 1, 0.75, 0.5, 0.32, 0.2]), n = 11;
      // 落ちる蝋は一本の棒にせず、太さの違う筋がちぎれながら落ち、先に重い滴が付く
      if (f < 3) for (const [i, x] of [-5, 5, 0].entries()) { const lo = [14, 0, 0][f] + i * 5 * (f ? 0 : 1), hi = [92, 66, 30][f] - i * 9, m = 9; if (hi - lo < 8) continue; const pts = Array.from({ length: m + 1 }, (_, j) => ({ p: [x * (1 - (j / m) * 0.5) + (rand(j, i, q) - 0.5) * 2.4, 0, lo + ((hi - lo) * j) / m] as P3, w: (i === 2 ? 6 : 3.4) * (1.25 - j / m) * (0.65 + 0.7 * rand(j, i, q + 5)) + 0.8 })), gap = (t: number): boolean => t > 0.35 && rand(Math.floor(t * m), i, q + 9) < 0.28;
        s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), (t) => (gap(t) ? 0 : INK)); s.stroke(pts, (t, e) => (gap(t) ? 0 : e > 0.6 ? TALLOW[3] : e > 0.3 ? TALLOW[2] : rand(Math.floor(t * 14), q, i) < 0.4 ? TALLOW[0] : TALLOW[1])); }
      back(n, (i) => { const a = (i / n) * 6.283 + q, d = r * (0.42 + 0.13 * Math.min(3, f) + 0.12 * rand(i, q)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => gush(s, x, y, (13 + 11 * rand(i, q, 2)) * k, 5.4, x * 0.16, i + q));
      if (f > 0 && f < 6) spray(s, 9, [0, 0, 6], 0, 3.14, r * 1.05, 22, f / 6, [TALLOW[0], TALLOW[1], TALLOW[2]], q, 2.6); if (f > 1) for (let i = 0; i < 4; i++) s.puff([(rand(i, q, 5) - 0.5) * r, 0, 14 + f * 4 + i * 4], 5 + f * 0.5, SMOKE, 0.75 - f * 0.08, i + q);
    } },
  // 筋に沿って、蝋が床の目から噴いて固まる。手前から奥へ走る
  waxline: { n: 7, fps: 14, turn: 64, reach: (r) => r + 10, up: 34, ahead: 16, light: [[214, 200, 235], 0.1],
    ground(s, _f, r) { const m = Math.round(r / 13); for (let i = 0; i < m; i++) { const x = 10 + ((i + 0.5) / m) * (r - 10); if (rand(i, 11) < 0.2) continue; s.stroke([{ p: [x - 6 - 5 * rand(i, 12), (rand(i, 3) - 0.5) * 12, 0], w: 1.6 }, { p: [x, (rand(i, 4) - 0.5) * 12, 0], w: 5 + 7 * rand(i, 5) }, { p: [x + 5 + 5 * rand(i, 13), (rand(i, 6) - 0.5) * 12, 0], w: 1.6 }], (_t, e) => (e > 0.76 ? 0x17131a : e > 0.5 ? TALLOW[3] : TALLOW[2])); } },
    air(s, f, r) { const m = Math.round(r / 12), c = s.c; along(s, m, (i) => { const x = 12 + ((i + 0.5) / m) * (r - 12), t = f - (i / m) * 0.9; if (t < 0) return; const y = (rand(i, 7) - 0.5) * 13, h = (9 + 15 * rand(i, 8)) * at4(Math.floor(t), [0.75, 1.05, 1, 0.8, 0.55, 0.35]); gush(s, x, y, h, 4 + 2.4 * rand(i, 9), (rand(i, 10) - 0.5) * 7 + c * 2, i); if (t < 3 && i % 3 === 0) s.tongue([x, y, h], 7 - t * 1.6, 4.4, GUTTER, rand(i, f)); if (t > 1 && i % 4 === 1) s.puff([x, y, h + 4 + t * 3], 4 + t * 0.7, SMOKE, 0.7 - t * 0.1, i); }); } },
  // 水を伝う。向かい合う二筋の間に、最初の一瞬だけ芯が通り、両岸の泡が一拍遅れて弾ける。
  discharge: { n:5,fps:24,turn:64,reach:r=>r+12,up:20,down:6,ahead:20,
    air(s,f,r) {
      const n=Math.max(1,Math.ceil(r/12));
      let p:P3=[0,0,8];
      for (let i=1;i<=n;i++) {
        const d=r*i/n, y=12*(rand(i,f,42)-0.5), h=2+rand(i,f)*4;
        const end:P3=[d,y,h];
        if (f<2 || f<4 && rand(i,f,19)>0.64) {
          s.line(p,end,0x162935,0,4);
          s.line(p,end,f===0?0xe5f4da:0x8bbcbb,0.84,f===0?2:1);
        }
        if (i%2===f%2) {
          const side=i%4<2?1:-1, tip:P3=[d,side*(16+rand(i,f)*6),2];
          const fork:P3=[d-10,side*12,h];
          if(f<3){s.line(p,fork,0x74aab2,0.54,1);s.line(fork,tip,0xb9ddce,0.78,1);}
          if(f>=1) {
            s.put([d,tip[1],f*1.6],f===4?MURK[1]:MURK[0],0.72,2,1);
            s.put([d+2,tip[1]+1,3],MURK[2],0.3,3,2);
          }
        }
        p=end;
      }
    } },
  // 薙ぐ光：煮えた蝋の流れ。煤の縁が付き、下へ垂れ続ける
  waxray: { n: 3, fps: 20, turn: 64, reach: (r) => r + 6, up: 24, down: 4, ahead: 20,
    air(s, f, r) {
      // 白い管に見せない：太さを節ごとに変え、煤の皮を割って芯の熱だけを覗かせ、上に火、下に垂れを付ける
      const m = Math.max(5, Math.round(r / 8)), P = (t: number): P3 => [8 + (r - 8) * t, Math.sin(t * r * 0.045 + f * 2.1) * 2 + (rand(Math.round(t * m), f, 8) - 0.5) * 2, 12], pts = Array.from({ length: m + 1 }, (_, i) => ({ p: P(i / m), w: at4(f, [9, 7, 4]) * (0.45 + 0.95 * rand(i, f + 5, 3)) + 1 }));
      s.stroke(pts.map((o) => ({ p: [o.p[0], o.p[1], o.p[2] - 1] as P3, w: o.w + 3 })), 0x1b1720); s.stroke(pts, (t, e) => { const n = rand(Math.floor(t * r * 0.3), f, 4); return e > 0.62 ? TALLOW[3] : e > 0.3 ? (n < 0.35 ? TALLOW[2] : TALLOW[1]) : n < 0.3 ? TALLOW[1] : n < 0.7 ? GUTTER[1] + G : GUTTER[0] + G; });
      along(s, Math.round(r / 17), (i) => { const t = (i + rand(i, f)) / (r / 17), p = P(Math.min(1, t)), l = 5 + 7 * rand(i, f, 2); if (i % 2) s.tongue([p[0], p[1], 14], (5 + 8 * rand(i, f, 7)) * at4(f, [1, 0.8, 0.4]), 5, GUTTER, rand(i, f, 9), (rand(i, 6) - 0.5) * 0.6); s.stroke([{ p: [p[0], p[1], 11], w: 3 }, { p: [p[0], p[1], Math.max(0, 11 - l)], w: 1.4 }], (u) => (u > 0.6 ? TALLOW[1] : TALLOW[2])); });
    } },
  // 灯台が弾ける：煤けた火が膨れ、溶けた蝋の塊が四方へ飛ぶ
  waxburst: { n: 8, fps: 15, turn: 1, reach: (r) => r * 1.15 + 8, up: 62, seeds: 2, light: [[214, 200, 235], 0.22],
    ground(s, f, r, q) { strewn(Math.round(r / 4), r * at4(f, [0.4, 0.75, 1, 1]), q, (x, y, _a, i) => pool(s, x, y, 5 + 5 * rand(i, q), i + q, (d) => (d > 0.74 ? 0x17131a : f > 5 ? TALLOW[3] : TALLOW[2]))); },
    air(s, f, r, q) {
      const k = at4(f, [0.5, 0.85, 1, 1, 0.9, 0.7, 0.5, 0.3]);
      if (f < 6) strewn(Math.round(r / 3.4), r * 0.92 * at4(f, [0.35, 0.7, 0.95, 1, 1, 1]), q, (x, y, _a, i) => s.tongue([x, y, 0], (12 + 18 * rand(i, q)) * k * (f > 3 ? 0.6 : 1), 7 - f * 0.6, GUTTER.slice(1), rand(i, f), x * 0.004));
      strewn(9, r * at4(f, [0.3, 0.6, 0.85, 0.9]), q + 3, (x, y, _a, i) => spout(s, x, y, (13 + 12 * rand(i, q, 3)) * k, 7, x * 0.1, i + q, TALLOW)); rocks(s, 9, r * 0.2, r, 26, 0.1 + f * 0.13, q, [TALLOW[1], TALLOW[2], TALLOW[3]], 2.2); if (f > 1) dust(s, 8, r * (0.3 + f * 0.08), 8 + f, 0.8 - f * 0.1, q, SMOKE, 14 + f * 4);
    } },
  // 輪の幅だけ、蝋が噴いて固まる
  waxring: { n: 8, fps: 14, turn: 1, reach: (r) => r + 10, up: 40, seeds: 2, light: [[214, 200, 235], 0.1],
    ground(s, f, r, q) { belt(s, r, 17, 30, q, (x, y, _a, i) => { const [X, Y] = s.at([x, y, 0]), w = 7 + 4 * rand(i, q, 5); for (let j = -5; j <= 5; j++) for (let u = -10; u <= 10; u++) { const d = Math.hypot(u / w, j / (w * 0.5)) * (0.8 + 0.4 * rand(i, u >> 2, q)); if (d < 1) s.dot(Math.round(X) + u, Math.round(Y) + j, d > 0.72 ? 0x17131a : f > 5 ? TALLOW[3] : TALLOW[2]); } }); },
    air(s, f, r, q) { const k = at4(f, [0.5, 1, 1.1, 1, 0.8, 0.58, 0.38, 0.24]); belt(s, r, 17, 30, q, (x, y, a, i) => { const h = (10 + 13 * rand(i, q, 2)) * k; gush(s, x, y, h, 5.4, Math.cos(a) * 4, i + q); if (f < 5 && i % 3 === 0) s.tongue([x + Math.cos(a) * 4, y, h], 8 - f, 5, GUTTER, rand(i, f)); }); } },
  // 泥水の波が、輪になって立ち、外へ崩れる
  wash: { n: 8, fps: 15, turn: 1, reach: (r) => r + 16, up: 34, seeds: 2,
    ground(s, f, r, q) { const R = r - 14 + f * 2; s.plane(0, 0, 0, r + 8, (x, y, X, Y) => { const a = Math.atan2(y, x), d = (Math.hypot(x, y) - R) / (15 + 5 * noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, q)); if (Math.abs(d) > 1 || !dith(X, Y, 1.6 - Math.abs(d) - f * 0.13)) return 0; return noise(x * 0.12 + 40, y * 0.2 + 40 + f * 0.3, q) > 0.7 ? MURK[2] : Math.abs(d) > 0.6 ? MURK[4] : MURK[3]; }); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.05, 0.9, 0.65, 0.42, 0.24, 0.12]); belt(s, r + f * 1.6, 9, 24, q, (x, y, a, i) => { const h = (9 + 12 * noise(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9, q)) * k; spout(s, x, y, h, 9, Math.cos(a) * (3 + f * 1.4), i + q); if (f < 6 && i % 3 === 0) { const [X, Y] = s.at([x + Math.cos(a) * f * 2, y + Math.sin(a) * f * 2, h + 3 + 8 * rand(i, f)]); s.dot(Math.round(X), Math.round(Y), MURK[0]); s.dot(Math.round(X) + 1, Math.round(Y), MURK[1]); } }); } },
  // 筋に沿って水が噴く
  waterline: { n: 7, fps: 14, turn: 64, reach: (r) => r + 10, up: 40, ahead: 16,
    ground(s, f, r) { const m = Math.round(r / 12); for (let i = 0; i < m; i++) { const x = ((i + 0.5) / m) * r; if (rand(i, 2) < f * 0.09) continue; s.stroke([{ p: [x - 10, (rand(i, 3) - 0.5) * 12, 0], w: 4 }, { p: [x, (rand(i, 4) - 0.5) * 12, 0], w: 13 + 6 * rand(i, 5) }, { p: [x + 10, (rand(i, 6) - 0.5) * 12, 0], w: 4 }], (t, e) => (e > 0.8 ? 0 : e > 0.45 ? MURK[4] : rand(Math.floor(t * 9), i) < 0.25 ? MURK[2] : MURK[3])); } },
    air(s, f, r) { const m = Math.round(r / 9); along(s, m, (i) => { const x = ((i + 0.5) / m) * r, y = (rand(i, 7) - 0.5) * 22, h = (10 + 20 * rand(i, 8)) * at4(f, [0.6, 1, 1.05, 0.85, 0.55, 0.3, 0.14]); spout(s, x, y, h, 6 + 4 * rand(i, 9), (rand(i, 10) - 0.5) * 10, i); if (f < 6 && i % 2 === 0) s.put([x + (rand(i, f) - 0.5) * 14, y, h + 4 + 8 * rand(i, f, 2)], MURK[i % 4 ? 1 : 0], 0, 2, 2); }); } },
  // 足もとの水が、いくつもの柱になって突き上げる
  upwell: { n: 8, fps: 15, turn: 1, reach: (r) => r * 1.1 + 6, up: 58, seeds: 3,
    ground(s, f, r, q) { pool(s, 0, 0, r * at4(f, [0.7, 0.95, 1.05]), q, (d, X, Y) => (!dith(X, Y, 1.9 - d - f * 0.12) ? 0 : d > 0.86 ? MURK[4] : noise(X * 0.14 + 40, Y * 0.3 + 40 + f * 0.4, q) > 0.68 ? MURK[2] : MURK[3])); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.1, 0.95, 0.7, 0.42, 0.22, 0.1]); strewn(Math.max(7, Math.round(r / 4)), r * 0.86, q, (x, y, _a, i) => spout(s, x, y, (14 + 24 * rand(i, q)) * k * (1.15 - (Math.hypot(x, y) / r) * 0.5), 9, x * 0.1, i + q)); if (f < 7) spray(s, 14, [0, 0, 12], 0, 3.14, r, 30, (f + 0.5) / 8, [MURK[0], MURK[1], MURK[2]], q, 2.4); } },
  // 輪の幅だけ、床の下の火が噴く
  firering: { n: 8, fps: 14, turn: 1, reach: (r) => r + 10, up: 46, seeds: 2, light: [[255, 150, 60], 0.16],
    ground(s, f, r, q) { const R = r - 15; s.plane(0, 0, 0, r + 6, (x, y, X, Y) => { const a = Math.atan2(y, x), d = (Math.hypot(x, y) - R) / (13 + 6 * noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, q)); if (Math.abs(d) > 1 || !dith(X, Y, 1.7 - Math.abs(d) - f * 0.1)) return 0; const v = noise(x * 0.18 + 40, y * 0.24 + 40, q); return v > 0.68 && f < 6 ? FIRE[v > 0.76 ? 2 : 4] + G : v < 0.4 ? EARTH[4] : 0x15100d; }); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.05, 0.9, 0.7, 0.48, 0.3, 0.16]); belt(s, r, 13, 28, q, (x, y, _a, i) => { if (rand(i, q, 6) < f * 0.09) return; s.tongue([x, y, 0], (12 + 20 * rand(i, q, 2)) * k + 2, 8 - f * 0.5, FIRE, rand(i, f), (rand(i, f, 3) - 0.5) * 0.3); if (f > 2 && i % 4 === 0) s.puff([x, y, 18 + f * 4], 5 + f * 0.5, SMOKE, 0.8 - f * 0.09, i); }); } },
  // 広い輪の中を、寄せた水が一面に突き上げる。乾いた内側の広さは技で違う
  flood: flood(0.45), floodfar: flood(0.61),
  // 天から落ちた剣が、切っ先から刺さって立つ
  sword: { n: 9, fps: 17, turn: 1, reach: (r) => r * 1.25 + 8, up: 104, seeds: 4,
    ground(s, f, r, q) { if (f > 2) { turned(s, r * 0.5, q); return; } cracks(s, r * 0.9, at4(f, [0.4, 0.8, 1]), 6, q + 13, { wide: 2.6 }); },
    air(s, f, r, q) {
      const n = r < 45 ? 1 : Math.round(r / 11), keep = f < 7 ? 1 : 0.6;
      strewn(n, n === 1 ? 0 : r * 0.88, q, (x, y, _a, i) => { const late = n === 1 ? 0 : Math.floor(rand(i, q) * 2), t = f - late; if (t < 0) return; const z = at4(t, [34, 0]), l = (rand(i, q, 2) - 0.5) * 12, h = (n === 1 ? 40 : 30 + 12 * rand(i, q, 3)) * keep; if (t < 2) for (const v of [-4, 0, 5]) s.line([x + l + v, y, z + h + 6], [x + l * 1.6 + v, y, z + h + 24 + 9 * rand(v + 9, i)], RUSTED[2], 1.3, 0.5); blade(s, [x + l * at4(t, [1, 1, 0.7, 1.15, 0.95, 1]), y, z + h], [x, y, z - 3], n === 1 ? 2.8 : 2.4, i + q); });
      if (f > 0 && f < 6) { dust(s, 7, r * (0.3 + f * 0.12), 5 + f * 0.8, 0.85 - f * 0.14, q); rocks(s, 7, r * 0.15, r, 16, 0.05 + f * 0.15, q, [0xb8b0a0, EARTH[1], EARTH[2]], 2.6); }
    } },
  // 地に埋もれた剣が、筋に沿って次々と突き上がる
  swords: { n: 8, fps: 14, turn: 64, reach: (r) => r + 10, up: 44, ahead: 14,
    ground(s, f, r) { const m = Math.round(r / 15); for (let i = 0; i < m; i++) { const x = 8 + ((i + 0.5) / m) * (r - 8); if (i / m > at4(f, [0.6, 1])) continue; s.stroke([{ p: [x - 9, (rand(i, 3) - 0.5) * 9, 0], w: 1.4 }, { p: [x, (rand(i, 4) - 0.5) * 9, 0], w: 5 }, { p: [x + 9, (rand(i, 6) - 0.5) * 9, 0], w: 1.4 }], (_t, e) => (e > 0.7 ? EARTH[1] : 0x0e0b08)); } },
    air(s, f, r) { const m = Math.round(r / 11); along(s, m, (i) => { const x = 12 + ((i + 0.5) / m) * (r - 12), t = Math.floor(f - (i / m) * 1.8); if (t < 0) return; const y = (rand(i, 7) - 0.5) * 15, h = (16 + 16 * rand(i, 8)) * at4(t, [0.7, 1.08, 1, 1, 0.8, 0.45, 0.2]), a = (rand(i, 10) - 0.5) * 12; blade(s, [x, y, 0], [x + a + s.c * 3, y, h], 2.4 + rand(i, 9), i, false); if (t < 3 && i % 2) s.puff([x, y, 2 + t * 2], 4 + t, EARTH, 0.8 - t * 0.2, i); }); } },
  // 腰を起こす反動で、背負った剣が扇状に滑り出る。外側の二本から順に地面に刺さる。
  bladefan: { n: 7, fps: 17, turn: 32, reach: r => r + 10, up: 44,
    ground(s, f, r) {
      for (let i = 0; i < 11; i++) {
        const a = (i-5)*BLADE_FAN/11, u = Math.cos(a), v = Math.sin(a);
        const reach = r * (i%2 ? 0.69 : 0.91);
        for (const d of [0.56,0.95]) {
          const x = reach*d;
          if (f + d*2 > 7 || x > (0.55 + f*0.25)*r) continue;
          s.stroke([-17,0,9].map(t => ({ p: [(x+t)*u,(x+t)*v,0] as P3, w:t?1:4 })),(_t,e) => e > 0.62 ? EARTH[1] : INK);
        }
      }
    },
    air(s, f, r) {
      const indices = Array.from({length:11}, (_,i) => {
        const a = (i-5)*BLADE_FAN/11, u = Math.cos(a), v = Math.sin(a);
        return {u,v,i,depth:u*s.s+v*s.c};
      });
      for (const {u,v,i} of indices.sort((a,b) => a.depth-b.depth)) {
        const travel = f + Math.abs(i-5)*0.17, k = Math.min(1,travel*0.31);
        const reach = r * (i%2 ? 0.69 : 0.91), d = 44 + (reach-44)*k;
        const h = Math.max(0,1-(travel-4)*0.39);
        if (!h) continue;
        const drop = 18*(1-k) + Math.sin(k*Math.PI)*8, len = 28 + (i%4)*3;
        const x = d*u, y = d*v, ox = x - len*u*h, oy = y - len*v*h, z = (drop+17*k)*h;
        blade(s,[ox,oy,z],[x,y,drop],2.4+i%2*0.6,i);
        if (i%3!==1) {
          s.stroke([{p:[ox,oy,z],w:0.9},{p:[ox-4*v,oy+4*u,z+4],w:0.9}],0x52372a);
          s.put([ox-5*v,oy+5*u,z+5],0xdabd88,0,3);
        }
        if (travel>3 && travel<5) s.puff([x,y,4],6,EARTH,0.52,i);
      }
    } },
  // まわりの剣が、切っ先を中へ向けて一斉に飛び込む
  swordring: { n: 7, fps: 16, turn: 1, reach: (r) => r + 14, up: 40, seeds: 2,
    ground(s, f, r, q) { back(Math.round(r / 7), (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt(0.2 + 0.78 * rand(i, q, 3)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => { if (rand(i, 4) < f * 0.1) return; const a = Math.atan2(y, x); s.stroke([{ p: [x, y, 0], w: 0.8 }, { p: [x - Math.cos(a) * 9, y - Math.sin(a) * 9, 0], w: 3.4 }, { p: [x - Math.cos(a) * 20, y - Math.sin(a) * 20, 0], w: 0.8 }], (_t, e) => (e > 0.7 ? EARTH[1] : 0x120d09)); }); },
    air(s, f, r, q) { const n = Math.max(12, Math.round(r / 6)); back(n, (i) => { const a = (i / n) * 6.283 + 0.4 * rand(i, q), d = Math.max(16, r * (0.5 + 0.5 * rand(i, q, 2)) + 16 - f * r * 0.09); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => { if (rand(i, q, 5) < f * 0.1 - 0.15) return; const a = Math.atan2(y, x) + (rand(i, q, 6) - 0.5) * 0.3, z = 9 + 12 * rand(i, q, 7), c = Math.cos(a), n1 = Math.sin(a); blade(s, [x + c * 15, y + n1 * 15, z + 3], [x - c * 15, y - n1 * 15, z], 2.6, i); if (f < 4) for (const v of [-2, 2]) s.line([x + c * 19, y + n1 * 19, z + 3 + v], [x + c * (28 + 9 * rand(i, f)), y + n1 * (28 + 9 * rand(i, f)), z + 4 + v], RUSTED[2], 1, 0.5); }); } },
  // 谷の下のあばらが、筋の両脇から起きて閉じる
  ribline: { n: 8, fps: 13, turn: 64, reach: (r) => r + 10, up: 40, ahead: 14,
    ground(s, f, r) { const m = Math.round(r / 18); for (let i = 0; i < m; i++) { const x = 8 + ((i + 0.5) / m) * (r - 8); if (i / m > at4(f, [0.6, 1])) continue; s.stroke([{ p: [x - 11, (rand(i, 3) - 0.5) * 8, 0], w: 1.4 }, { p: [x, (rand(i, 4) - 0.5) * 8, 0], w: 7 }, { p: [x + 11, (rand(i, 6) - 0.5) * 8, 0], w: 1.4 }], (_t, e) => (e > 0.74 ? EARTH[1] : 0x0e0b08)); } },
    air(s, f, r) { const m = Math.round(r / 15); for (const v of s.c >= 0 ? [-1, 1] : [1, -1]) along(s, m, (i) => { const x = 14 + ((i + 0.5) / m) * (r - 14), t = Math.floor(f - (i / m) * 1.6); if (t < 0) return; rib(s, x + (rand(i, v + 3) - 0.5) * 5, v * 14, -v * 1.5708 + (rand(i, v + 5) - 0.5) * 0.4, (19 + 9 * rand(i, v + 7)) * at4(t, [0.6, 1.05, 1, 1, 0.85, 0.5, 0.2]), 4.6); if (t < 3 && i % 2) s.puff([x, v * 12, 2 + t * 2], 4 + t, EARTH, 0.8 - t * 0.2, i); }); } },
  // 輪の内から、あばらが何重にも起きて沈む
  ribring: { n: 8, fps: 14, turn: 1, reach: (r) => r + 12, up: 44, seeds: 2,
    ground(s, f, r, q) { back(Math.round(r / 6), (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt(0.28 + 0.7 * rand(i, q, 3)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => { if (rand(i, 4) < f * 0.08) return; s.stroke([{ p: [x - 9, y + 2, 0], w: 1 }, { p: [x, y, 0], w: 4.6 }, { p: [x + 9, y - 2, 0], w: 1 }], (_t, e) => (e > 0.7 ? EARTH[1] : 0x120d09)); }); },
    air(s, f, r, q) { const k = at4(f, [0.55, 1.06, 1, 1, 0.9, 0.66, 0.36, 0.14]), n = Math.min(70, Math.round((r * r) / 420)); back(n, (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt(0.28 + 0.7 * ((i + 0.5) / n)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => rib(s, x, y, Math.atan2(y, x) + Math.PI, (17 + 13 * rand(i, q)) * k, 4.6)); if (f < 5) dust(s, 14, r * (0.75 + f * 0.05), 6 + f, 0.75 - f * 0.14, q); } },
  // 枝から縄が切れ、頭に袋を被せた体が落ちて崩れる
  hangfall: { n: 9, fps: 13, turn: 1, reach: (r) => r * 1.2 + 10, up: 76, seeds: 3,
    ground(s, f, r, q) { if (f > 0) strewn(7, r * at4(f, [0, 0.5, 0.75, 0.9]), q, (x, y, _a, i) => pool(s, x, y, 5 + 4 * rand(i, q), i + q, (d, X, Y) => (dith(X, Y, 1.2 - d * 0.6 - f * 0.08) ? EARTH[d > 0.6 ? 2 : 3] : 0))); },
    air(s, f, r, q) {
      const z = at4(f, [16, 2, 1]), flat = at4(f, [0, 0.45, 0.9, 1]), v = q % 2 ? 1 : -1, K = 1 - flat, tuck = (h: number): number => (h < 14 ? (14 - h) * 0.5 * flat : 0), P = (u: number, h: number): P3 => [v * (u * K + h * flat * 0.85 - 12 * flat), u * flat * 1.2 + tuck(h), z + h * K + 3 * flat];
      // 縄で巻いた布の包み。袖や服の線を引くと人形に見えるので、肩から足へ細る一つの塊にし、垂れた足と傾いた頭だけを出す
      const C = [[0x5a566c, 0x3a384c, 0x232234, 0x15151f], [0x566050, 0x384238, 0x222a26, 0x141916], [0x6c5644, 0x483829, 0x2c221c, 0x191410]][q % 3], wrap = (t: number, e: number): number => (e > 0.76 ? C[3] : Math.abs(((t * 5 + e * 0.5) % 1) - 0.5) < 0.1 && e < 0.6 ? 0x7e6844 : rand(Math.floor(t * 12), Math.floor(e * 3), q) < 0.2 ? C[2] : e > 0.45 ? C[2] : e > 0.2 ? C[1] : C[0]), body = (pts: readonly [number, number, number][], c: (t: number, e: number) => number): void => { const L = pts.map(([u, h, w]) => ({ p: P(u, h), w })); s.stroke(L.map((o) => ({ p: o.p, w: o.w + 2 })), INK); s.stroke(L, c); };
      for (const u of [-1.6, 2]) body([[u * 1.4, u > 0 ? 1 : -1, 1.6], [u, 5, 2.4], [u * 0.6, 9, 3]], (_t, e) => (e > 0.55 ? 0x4e4f42 : 0x868870)); body([[0, 7, 4.4], [0, 14, 6.6], [0, 20, 8], [0, 25, 10.4], [0, 28, 7]], wrap);
      body([[0.6, 29, 3], [1.8, 31.5, 6], [2.6, 34, 6], [2.8, 36, 3.4]], (t, e) => (t < 0.14 ? 0x9c8252 : e > 0.6 ? 0x473c2c : e > 0.3 ? 0x716248 : 0x94835f));
      const n = P(1, 30); s.stroke([0, 1, 2, 3].map((i) => ({ p: (f < 2 ? [n[0] - v * (1 + i * 1.5 + Math.sin(i * 2) * 2), 0, n[2] + i * 7] : [n[0] + v * (3 + i * 5), Math.sin(i * 2 + q) * 5, 1]) as P3, w: 1.5 })), (t) => (Math.floor(t * 12) % 2 ? 0x9c8252 : 0x6e5a38));
      if (f > 0 && f < 6) { dust(s, 9, r * (0.35 + f * 0.1), 6 + f, 0.85 - f * 0.14, q); rocks(s, 6, r * 0.2, r, 12, 0.05 + f * 0.16, q, EARTH, 2.4); }
    } },
  // 芯の火が、筋になって走る。油の煤が後を引く
  fireray: { n: 3, fps: 20, turn: 64, reach: (r) => r + 8, up: 34, ahead: 20, light: [[255, 150, 60], 0.1],
    air(s, f, r) { const m = Math.round(r / 11); s.stroke(Array.from({ length: 14 }, (_, i) => ({ p: [8 + (r - 8) * (i / 13), Math.sin(i * 1.3 + f * 2) * 1.6, 9] as P3, w: at4(f, [9, 7, 4]) * (0.8 + 0.5 * rand(i, f)) })), (t, e) => (e > 0.72 ? FIRE[4] : e > 0.4 ? FIRE[2] + G : rand(Math.floor(t * r * 0.2), f) < 0.3 ? FIRE[2] + G : FIRE[1] + G)); along(s, m, (i) => { const x = 14 + ((i + rand(i, f)) / m) * (r - 14); s.tongue([x, (rand(i, f, 2) - 0.5) * 7, 7], (8 + 11 * rand(i, f, 3)) * at4(f, [1, 0.8, 0.5]), 6, FIRE, rand(i, f, 4), (rand(i, 6) - 0.5) * 0.5); if (i % 5 === f) s.puff([x, 0, 22], 5, SMOKE, 0.6, i); }); } },
  // 広い輪の中が、一面に燃え上がる
  pyre: { n: 8, fps: 14, turn: 1, reach: (r) => r + 8, up: 46, seeds: 2, light: [[255, 150, 60], 0.16],
    ground(s, f, r, q) { s.plane(0, 0, 0, r + 6, (x, y, X, Y) => { const d = Math.hypot(x, y) / r; if (d > 1 || d < 0.34 || !dith(X, Y, 1.3 - f * 0.11 - Math.max(0, d - 0.85) * 4)) return 0; const v = noise(x * 0.12 + 40, y * 0.18 + 40, q); return v > 0.72 && f < 6 ? FIRE[3] + G : v > 0.64 && f < 6 ? FIRE[4] + G : v > 0.36 ? 0x15100d : 0; }); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.05, 0.9, 0.7, 0.48, 0.3, 0.16]), n = Math.min(90, Math.round((r * r) / 260)); back(n, (i) => { const a = i * 2.39996 + q, d = r * Math.sqrt(0.14 + 0.84 * ((i + 0.5) / n)); return { x: Math.cos(a) * d, y: Math.sin(a) * d }; }, (x, y, i) => { if (rand(i, q, 6) < f * 0.09) return; s.tongue([x, y, 0], (12 + 20 * rand(i, q, 2)) * k + 2, 8 - f * 0.5, FIRE, rand(i, f), (rand(i, f, 3) - 0.5) * 0.3); if (f > 2 && i % 5 === 0) s.puff([x, y, 18 + f * 4], 5 + f * 0.5, SMOKE, 0.8 - f * 0.09, i); }); } },
  // 沼に沈んだ寝床の底が抜け、腐った泥が泡になって膨れ、割れて飛び散る。筋にすると草の茂みに見える
  mire: { n: 8, fps: 14, turn: 1, reach: (r) => r * 1.1 + 8, up: 40, seeds: 3,
    ground(s, f, r, q) { pool(s, 0, 0, r * at4(f, [0.6, 0.9, 1, 1]), q, (d, X, Y) => (!dith(X, Y, 1.5 - f * 0.14) ? 0 : d > 0.84 ? BOG[4] : noise(X * 0.2 + 40, Y * 0.4 + 40 + f * 0.4, q) > 0.62 ? BOG[2] : BOG[3])); },
    air(s, f, r, q) {
      strewn(Math.max(6, Math.round(r / 5)), r * 0.8, q, (x, y, _a, i) => { const t = f - (i % 3 === 2 ? 1 : 0), w = 6 + 5 * rand(i, q, 2); if (t < 0) return; if (t < 3) { const h = w * [0.8, 1, 1.15][t]; s.puff([x, y, h * 0.7], h, [BOG[0], BOG[1], BOG[2], BOG[4]], 1, i + q); if (t > 0) s.put([x - h * 0.3, y, h * 1.2], 0xd6d0ae, 0, 2, 1); } else if (t < 6) for (let k = 0; k < 7; k++) { const a = k * 0.9 + i, d = w * (0.7 + (t - 3) * 0.35), z = Math.max(0, w * (1.1 - (t - 3) * 0.5) * (0.6 + rand(k, i))); s.line([x + Math.cos(a) * d * 0.7, y + Math.sin(a) * d * 0.7, z * 0.6], [x + Math.cos(a) * d * 1.2, y + Math.sin(a) * d * 1.2, z], BOG[k % 3], 3 - (t - 3) * 0.7, 1); } });
      if (f < 6) rocks(s, 12, r * 0.1, r * 1.05, 26, 0.12 + f * 0.15, q, [BOG[1], BOG[2], BOG[4]], 2.6);
    } },
  // 掴んだ腕が引き戻す跡。腕は主の体が振るので、ここでは掻き起こされた泥だけを描く
  drag: { n: 7, fps: 14, turn: 64, reach: (r) => r + 12, up: 34, ahead: 12,
    ground(s, f, r) { const m = Math.round(r / 9); along(s, m, (i) => pool(s, 8 + ((i + 0.5) / m) * (r - 10), (rand(i, 5) - 0.5) * 12, 6 + 4 * rand(i, 6), i, (d, X, Y) => (!dith(X, Y, 1.6 - f * 0.16) ? 0 : d > 0.8 ? BOG[4] : BOG[3]))); },
    air(s, f, r) { const m = Math.round(r / 12), k = at4(f, [1, 0.95, 0.75, 0.5, 0.3, 0.14, 0.06]); along(s, m, (i) => { const x = 10 + ((i + rand(i, 3)) / m) * (r - 12); spout(s, x, (rand(i, 2) - 0.5) * 16, (9 + 12 * rand(i, 4)) * k * (0.6 + 0.6 * (x / r)), 8, -10 * k, i, BOG); }); if (f < 4) for (const v of [-6, 0, 6]) s.line([r * 0.95, v, 8], [r * (0.62 - f * 0.12), v * 0.7, 11], BOG[1], 1.8, 0.5); } },
};
/** 金箔を張った骨の指が、束になって床を突き破る。積まれた聖者の体と同じ、緋の布と金の珠が付く。 */
function fingers(s: Sheet, x: number, y: number, h: number, a: number, q: number): void {
  if (h < 2) return; for (const v of [-1, 0, 1]) { const b = a + v * 0.7, l = h * (v ? 0.8 : 1), pts = [0, 0.4, 0.75, 1].map((t, i) => ({ p: [x + v * 2.4 + Math.cos(b) * l * 0.34 * t * t, y + Math.sin(b) * l * 0.34 * t * t, l * t] as P3, w: [4, 3.6, 3.2, 1.2][i] })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c1408); s.stroke(pts, (t, e) => (Math.abs(t - 0.38) < 0.06 || Math.abs(t - 0.7) < 0.05 ? 0x6a4418 : e > 0.6 ? 0x7a5424 : t > 0.8 ? BONE[0] : e > 0.28 ? 0xb4863a : 0xe6c270)); }
  s.stroke([{ p: [x - 4, y, h * 0.16], w: 4 }, { p: [x + 4, y, h * 0.16], w: 4 }], (_t, e) => (e > 0.6 ? 0x3c1210 : rand(q, 3) < 0.5 ? 0x8e2f28 : 0x74241f));
}
Object.assign(STRIKES, {
  // 積まれた聖者：蝋でなく、聖者の指が起きて掴む。早く引っ込み、次の兆しに重ならない
  'bonerise:reliquary': { n: 6, fps: 15, turn: 1, reach: (r) => r + 14, up: 46, seeds: 3, ground(s, f, r, q) { if (f > 2) turned(s, r * 0.75, q); else cracks(s, r, at4(f, [0.6, 1]), 6, q + 60, { wide: 2.8 }); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1.06, 1, 0.8, 0.45, 0.15]); strewn(Math.max(4, Math.round(r / 6)), r * 0.8, q, (x, y, a, i) => fingers(s, x, y, (18 + 12 * rand(i, q)) * k, a, i + q)); if (f < 4) dust(s, 6, r * (0.5 + f * 0.12), 5 + f, 0.75 - f * 0.18, q); } },
  'waxfall:reliquary': { n: 7, fps: 15, turn: 1, reach: (r) => r * 1.2 + 10, up: 56, seeds: 3, ground(s, f, r, q) { if (f > 3) turned(s, r * 0.7, q); else cracks(s, r * 0.9, at4(f, [0.6, 1]), 6, q + 60, { wide: 2.6 }); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1.08, 1, 0.95, 0.7, 0.35, 0.12]); strewn(6, r * 0.6, q, (x, y, a, i) => fingers(s, x, y, (22 + 14 * rand(i, q)) * k, a + 3.14, i + q)); for (let i = 0; i < 9; i++) { const a = i * 2.4 + q, d = r * (0.3 + 0.14 * f), z = 26 * Math.sin(Math.min(3.1, 0.6 + f * 0.45)) * (0.4 + rand(i, q)); s.put([Math.cos(a) * d, Math.sin(a) * d, z], 0x3a2810, 0, 4, 4); s.put([Math.cos(a) * d, Math.sin(a) * d, z], 0xd6a850, 0, 2, 2); } } },
  'waxline:reliquary': { n: 7, fps: 14, turn: 64, reach: (r) => r + 10, up: 38, ahead: 16,
    ground(s, f, r) { const m = Math.round(r / 15); for (let i = 0; i < m; i++) { const x = 8 + ((i + 0.5) / m) * (r - 8); s.stroke([{ p: [x - 9, (rand(i, 3) - 0.5) * 9, 0], w: 1.4 }, { p: [x, (rand(i, 4) - 0.5) * 9, 0], w: 6 }, { p: [x + 9, (rand(i, 6) - 0.5) * 9, 0], w: 1.4 }], (_t, e) => (f > 3 ? EARTH[e > 0.5 ? 0 : 1] : e > 0.7 ? EARTH[1] : 0x0e0b08)); } },
    air(s, f, r) { const m = Math.round(r / 19); along(s, m, (i) => { const t = f - Math.floor((i / m) * 1.6); if (t < 0) return; fingers(s, 14 + ((i + 0.5) / m) * (r - 16), (rand(i, 7) - 0.5) * 12, (16 + 9 * rand(i, 8)) * at4(t, [0.7, 1.08, 1, 0.8, 0.45, 0.2]), i * 2.1, i); }); } },
  // 灯守り：吊っていた灯籠が落ちて割れ、黒い油に、消えかけの火が走る
  'waxfall:lampkeeper': { n: 8, fps: 14, turn: 1, reach: (r) => r * 1.25 + 8, up: 92, seeds: 3, light: [[200, 180, 235], 0.12],
    ground(s, f, r, q) { pool(s, 0, 0, r * at4(f, [0.4, 0.8, 1, 1.04]), q, (d, X, Y) => (!dith(X, Y, 1.7 - d - Math.max(0, f - 4) * 0.25) ? 0 : d > 0.86 ? 0x3a3344 : noise(X * 0.16 + 40, Y * 0.34 + 40, q) > 0.66 ? 0x5a4e6c : 0x201b28)); },
    air(s, f, r, q) {
      const IR = [0x8d8794, 0x5a5562, 0x37333e, 0x17141b], lamp = (z: number, t: number): void => { s.stroke([{ p: [0, 0, z], w: 9 }, { p: [0, 0, z + 11], w: 11 }], IR[3]); s.stroke([{ p: [0, 0, z + 1], w: 7 }, { p: [0, 0, z + 10], w: 9 }], (_t, e) => (e > 0.7 ? IR[2] : e > 0.34 ? GUTTER[2] : GUTTER[0] + G)); for (const h of [0, 11]) s.stroke([{ p: [-5.4, 0, z + h], w: 3 }, { p: [5.4, 0, z + h], w: 3 }], (_t, e) => (e > 0.5 ? IR[2] : IR[0])); s.line([0, 0, z + 12], [t, 0, z + 20], IR[1], 2); };
      if (f < 2) { lamp([40, 6][f], 2); for (const v of [-5, 5]) s.line([v, 0, [58, 26][f]], [v, 0, [84, 52][f]], IR[2], 1.2, 0.5); return; }
      const k = at4(f - 2, [0.8, 1, 0.9, 0.7, 0.45, 0.22]); strewn(Math.round(r / 2.8), r * 0.92 * at4(f - 2, [0.6, 0.9, 1]), q, (x, y, _a, i) => s.tongue([x, y, 0], (7 + 13 * rand(i, q)) * k, 6, GUTTER, rand(i, f), x * 0.004)); rocks(s, 8, r * 0.1, r, 22, 0.05 + (f - 2) * 0.17, q, IR, 2.6); for (let i = 0; i < 7; i++) { const a = i * 0.9 + q, d = r * (0.2 + 0.16 * (f - 2)), z = 18 * Math.sin(Math.min(3.1, 0.6 + (f - 2) * 0.55)); s.blade([Math.cos(a) * d, Math.sin(a) * d, z], [Math.cos(a) * d + 4, Math.sin(a) * d, z + 5], (t) => 2 * (1 - t) + 0.4, (_t, v) => (v < 0 ? 0xd8d2ea : 0x7c7098)); }
    } },
} satisfies Record<string, Strike>);
Object.assign(STRIKES, FOE_STRIKES, installFragments());
