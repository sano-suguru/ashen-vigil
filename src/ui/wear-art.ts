// ふつうの防具と飾りの絵（一辺 28）。等級（0..3）で、材だけでなく形も変わる。左から光が当たり、布はひだ、金属は稜で丸みを見せる。
import { type Fine, tone, type Tones } from './draw';
import { G as T, skull, type Pt } from './stuff';

const VOID = 0x0e0b0d;
/** 左右対称の形。右半分の点を上から並べる。 */
const both = (half: readonly Pt[], c = 14): Pt[] => [...half.map(([x, y]): Pt => [c + x, y]), ...half.map(([x, y]): Pt => [c - x, y]).reverse()];
/** 円柱の丸み。 */
const round = (c: number, w: number, base = 0.36, d = 0.3) => (x: number): number => { const u = (x - c) / w; return base + (u + 0.36) ** 2 * d * (u < -0.36 ? 0.7 : 1); };
/** 裾へ広がるひだ。 */
const folds = (c: number, top: number, n: number, k = 0.13) => (x: number, y: number): number => (y < top ? 0 : Math.max(0, Math.sin(((x - c) / (1 + (y - top) * 0.03)) * n)) * k * Math.min(1, (y - top) / 5));

/** 鎖の編み目。画素の格子に合わせ、一段ごとに半分ずらす（細かい輪を描くと、まとめた時に消える）。 */
const links = (x: number, y: number): number => { const X = Math.round(x), Y = Math.round(y); return Y & 1 ? -0.1 : (X + (Y >> 1)) & 1 ? 0.24 : -0.12; };

const BODY: readonly Pt[] = [[3.4, 3.6], [7.4, 5], [10.6, 8], [12.6, 14.6], [9, 16.4], [7, 12.4], [6, 17], [7.8, 25.8]];
const collar = (p: Fine, w = 3.2, d = 3): void => { p.fill(9, 1, 19, 9, (x, y) => (y > 2.6 && Math.hypot((x - 14) / w, (y - 3.2) / d) < 1 ? VOID : -1)); };
/** 上着の胴と袖。 */
export const coat = (p: Fine, t: Tones, half: readonly Pt[] = BODY, extra: (x: number, y: number) => number = () => 0): void => { const r = round(14, 9), f = folds(14, 16, 1.5); p.poly(both(half), t, (x, y) => r(x) + f(x, y) + extra(x, y) + (Math.abs(x - 14) > 6.6 && y > 9 ? 0.1 : 0)); for (const s of [-1, 1]) p.line(14 + s * 7, 12.6, 14 + s * 6.8, 9, t[4], 0.8); collar(p); };
const belt = (p: Fine, y: number, w: number, t: Tones, buckle: Tones = T.bronze): void => { p.bar(14 - w, y, 14 + w, y, 2, t); p.ball(14, y, 1.4, buckle); };
/** 手袋。(x, y) は甲の中ほど、s は親指の側。 */
export const glove = (p: Fine, x: number, y: number, s: number, t: Tones, cuff: Tones = t, k = 1): void => {
  const q = (a: number, b: number): Pt => [x + a * k, y + b * k]; p.poly([q(-3, 3), q(3, 3), q(5, 11.6), q(-5, 11.6)], cuff, round(x, 5 * k, 0.34)); p.bar(...q(s * 2.6, 3), ...q(s * 6, -1.4), 2.5 * k, t, 1.9 * k);
  for (const [a, b, c, d] of [[-3.1, -1, -4, -6.6], [-1.05, -1.6, -1.4, -8.6], [1.05, -1.6, 1.3, -8.4], [3.1, -1, 3.8, -6.2]] as const) p.bar(...q(a, b), ...q(c, d), 2.05 * k, t, 1.6 * k);
  p.poly([q(-4, -2), q(-2, -2.8), q(2, -2.8), q(4, -2), q(4.1, 2), q(3, 4.6), q(-3, 4.6), q(-4.1, 2)], t, round(x, 4.4 * k, 0.32)); for (const a of [-2, 0, 2]) p.line(...q(a, -2.6), ...q(a * 0.94, -0.6), t[3], 0.6);
};
/** 横から見た長靴。(x, y) はかかとの後ろの底。 */
export const boot = (p: Fine, x: number, y: number, t: Tones, h = 18, k = 1): void => {
  const q = (a: number, b: number): Pt => [x + a * k, y + b * k]; p.poly([q(0.4, -h), q(7.6, -h), q(7.4, -7.6), q(8.8, -4.8), q(12.8, -3), q(14.2, -0.4), q(14.2, 0.4), q(0, 0.4), q(0, -4), q(0.8, -8.6)], t, (X, Y) => round(x + 4 * k, 5 * k, 0.32, 0.3)(Y > y - 6 * k ? Math.min(X, x + 7 * k) : X) + (Math.abs(Y - (y - 7.4 * k) - (X - x - 4 * k) * 0.2) < 0.5 ? 0.16 : 0));
  p.bar(...q(0.4, 0.9), ...q(13.8, 0.9), 1.5, T.ink); p.fill(x, y, x + 4 * k, y + 2, () => T.ink[3]);
};
/** 奥の一足を沈めて重ね、手前の一足を主役にする。 */
export const boots = (p: Fine, t: Tones, h = 18): void => { boot(p, 2, 21.8, [t[1], t[2], t[3], t[4], t[4]], h - 1.4, 0.92); p.layer((q) => boot(q, 11.4, 25, t, h)); };
export const band = (p: Fine, t: Tones, r = 9, y = 17): void => { p.fill(2, 4, 26, 28, (x, Y) => { const d = Math.hypot(x - 14, Y - y); return d < r && d > r - 3 ? tone(t, 0.32 + (x + Y - 14 - y) * 0.032 + Math.abs(d - r + 1.7) * 0.13, x, Y) : -1; }); };
export const cord = (p: Fine, t: Tones = T.leather, y = 9): void => { for (let i = 0; i < 26; i++) { const f = (k: number): Pt => [4 + k * 20, y - 6.6 + Math.sin(k * 3.1416) * 8]; p.line(...f(i / 26), ...f((i + 1) / 26), t[i % 3 ? 1 : 3], 1.25); } };

export const WEAR: Record<string, (p: Fine, g: number) => void> = {
  helm(p, g) {
    if (g === 0) { // コイフ：耳当てを顎で結ぶ革の頭巾
      p.poly(both([[3, 3.4], [7, 6], [8.6, 11], [8.2, 17], [6.4, 22.4], [3.4, 24.6]]), T.leather, round(14, 8.6, 0.3)); p.fill(8, 10, 20, 25, (x, y) => (Math.hypot((x - 14) / 5, (y - 17) / 6.6) < 1 ? VOID : -1)); p.line(14, 3.6, 14, 10.4, T.leather[3], 0.9); p.bar(6.4, 10, 21.6, 10, 1.5, T.wood); p.line(11.6, 24, 13, 27, T.linen[1], 1); p.line(16.4, 24, 15, 27, T.linen[1], 1); return;
    }
    if (g === 1) { p.fill(5, 3, 23, 16, (x, y) => (Math.hypot((x - 14) / 8.2, (y - 14.6) / 10.6) < 1 && y < 15.4 ? tone(T.iron, 0.12 + Math.hypot(x - 10.6, y - 8) * 0.062, x, y) : -1)); p.poly([[1.6, 18.6], [5, 15], [14, 13.8], [23, 15], [26.4, 18.6], [21, 20.4], [14, 21], [7, 20.4]], T.iron, (x) => 0.2 + (x - 3) * 0.02); p.bar(14, 4, 14, 13.8, 1.7, T.steel); for (const x of [6.4, 11, 17, 21.6]) p.ball(x, 15.4, 0.8, T.bronze); return; }
    if (g === 2) { // バシネット：犬の鼻のように尖った面頬を、横から見る
      p.poly([[7, 25], [4.6, 19], [5, 10], [9, 4], [14, 2], [18, 5.4], [19, 10], [26.4, 15.4], [19.4, 20.4], [17, 25]], T.steel, (x, y) => 0.3 + (y - 12) * 0.018 + (x > 17 ? 0.06 : 0)); p.line(18.4, 9.4, 11, 11.4, T.steel[3], 0.9); p.line(11, 11.4, 12, 20.6, T.steel[3], 0.9); p.line(12, 20.6, 19.4, 20.4, T.steel[3], 0.9); p.poly([[14, 11.4], [20.4, 12], [20.4, 13.6], [14, 13]], [VOID, VOID], 0); for (const [x, y] of [[16.6, 16], [19, 16.4], [21.4, 16.2], [17.6, 18.2], [20, 18]] as const) p.ball(x, y, 0.6, [VOID, VOID]); p.ball(11, 11.6, 1.5, T.gold); p.poly([[6, 24], [18, 24], [19.6, 27], [4.6, 27]], T.iron, 0.4); return;
    }
    p.poly(both([[4, 4.6], [8.6, 7], [9.2, 17], [6.4, 24], [0.1, 26.4]]), T.steel, round(14, 9, 0.3)); p.fill(5, 12, 23, 14, (x, y) => (Math.abs(x - 14) > 1.6 && Math.abs(x - 14) < 7.8 && Math.abs(y - 13) < 0.85 ? VOID : -1)); p.bar(14, 5.4, 14, 25, 2, T.gold); p.bar(5.6, 10.4, 22.4, 10.4, 1.7, T.gold); for (const s of [-1, 1]) for (const [x, y] of [[3.4, 17.6], [5.8, 17.6], [4.6, 20]] as const) p.ball(14 + s * x, y, 0.6, [VOID, VOID]);
    p.poly([[5, 7.6], [5, 2.4], [8, 4.6], [10.6, 1.4], [14, 4], [17.4, 1.4], [20, 4.6], [23, 2.4], [23, 7.6]], T.gold, 0.34); p.ball(14, 6, 1.1, T.red);
  },
  hood(p, g) {
    if (g === 2) { // ウィンプル：頭と喉を包む白い布。額の帯から、薄い垂れ布が肩へ落ちる。
      p.poly(both([[4, 3], [8.4, 7], [9.4, 14], [11.4, 25.6]]), T.cloth, (x, y) => round(14, 11, 0.4)(x) + folds(14, 10, 1.1)(x, y)); p.poly(both([[3.4, 5.4], [6.4, 8.4], [6.6, 15], [7.4, 21], [3.4, 26], [0.1, 26.6]]), T.linen, (x, y) => round(14, 7, 0.26)(x) + (y > 19 ? Math.max(0, Math.sin(y * 1.9 + Math.abs(x - 14) * 0.4)) * 0.14 : 0));
      p.fill(9, 8, 19, 20, (x, y) => (Math.hypot((x - 14) / 4, (y - 14) / 5) < 1 ? VOID : -1)); p.bar(8.4, 8.6, 19.6, 8.6, 1.8, T.linen); p.ball(14, 22.4, 1.2, T.gold); return;
    }
    if (g === 3) { // ミトラ：前後に尖った二枚の板。金の帯が額と中央を走り、後ろから二本の房が下がる。
      for (const s of [-1, 1]) { p.poly([[14 + s * 3, 20], [14 + s * 6, 20], [14 + s * 7, 27], [14 + s * 4, 27]], T.red, 0.44); p.bar(14 + s * 4.2, 26.6, 14 + s * 6.8, 26.6, 1.4, T.gold); }
      p.poly(both([[0.1, 1.4], [5.4, 7], [8, 13], [7.6, 21]]), T.linen, round(14, 8, 0.28)); p.bar(6.6, 20, 21.4, 20, 2.8, T.gold); p.bar(14, 3.4, 14, 19, 2.2, T.gold); for (const x of [9, 14, 19]) p.ball(x, 20, 1.05, T.red); for (const s of [-1, 1]) p.ball(14 + s * 4.2, 13.4, 1.4, T.gold); return;
    }
    const t = g === 0 ? T.cloth : T.green, r = round(14, 9.6, 0.36); p.poly(both([[2.6, 17], [6.6, 17.6], [10.6, 21], [11.6, 26]]), t, (x, y) => r(x) + folds(14, 19, 1.3)(x, y) + 0.1);
    p.poly(g === 0 ? both([[2.4, 3], [6.4, 5.4], [8, 11], [7.4, 17], [4.4, 21.6]]) : [[9.6, 21.6], [6.4, 17], [6, 10.6], [9.4, 5.4], [16.4, 1], [18.4, 4.6], [21.6, 9.6], [21.8, 16.6], [18.4, 21.6]], t, r); p.fill(8, 7, 20, 22, (x, y) => (Math.hypot((x - 14) / 4.7, (y - 14) / 6) < 1 ? VOID : -1)); if (g === 1) p.ball(14, 22, 1.4, T.bronze);
  },
  mail(p, g) {
    if (g === 0) { // 鎖。段ごとに半分ずれる輪を、明暗だけで見せる
      coat(p, T.iron, [[3.4, 3.6], [7.4, 5], [11, 9], [12, 16], [8.4, 17], [7.2, 12.6], [7, 18], [7.6, 25.6]], links); p.bar(6.6, 25.4, 21.4, 25.4, 1.3, T.bronze); return;
    }
    const t = g === 1 ? T.iron : T.steel, r = round(14, 7.4, 0.3, 0.34); for (let i = 2; i >= 0; i--) { const y = 17 + i * 2.6, w = 6.4 + i * 0.7; p.poly([[14 - w, y], [14 + w, y], [14 + w + 0.5, y + 3.2], [14 - w - 0.5, y + 3.2]], t, r); }
    p.poly(both([[3, 5.4], [5.4, 4], [6.2, 7.6], [8, 11], [7.4, 15], [6, 18.4], [0.1, 19.4]]), t, (x, y) => r(x) + (y - 11) * 0.012); p.line(14, 6, 14, 19, t[0], 0.8); p.line(14.8, 6, 14.8, 19, t[3], 0.7);
    if (g === 1) { for (const s of [-1, 1]) p.bar(14 + s * 4.4, 3, 14 + s * 5, 7.4, 1.8, T.leather); belt(p, 17.4, 6.6, T.leather); return; }
    for (const s of [-1, 1]) { p.layer((q) => q.poly([[14 + s * 7.4, 10], [14 + s * 12.4, 10], [14 + s * 12, 16.6], [14 + s * 8, 16.6]], t, r)); p.layer((q) => q.ball(14 + s * 9, 8, 4.6, t, 4.2)); }
    if (g === 2) { belt(p, 17.6, 6.4, T.leather); return; }
    for (const s of [-1, 1]) { p.bar(14 + s * 5, 11.6, 14 + s * 13, 11.6, 1.4, T.gold); } p.bar(10.4, 5.8, 17.6, 5.8, 1.3, T.gold); p.layer((q) => q.poly([[14, 7.6], [15.4, 11.4], [18, 12.4], [15.4, 13.4], [14, 17], [12.6, 13.4], [10, 12.4], [12.6, 11.4]], T.gold, 0.3)); belt(p, 18.4, 6.2, T.gold, T.red);
  },
  leather(p, g) {
    if (g === 0) { p.poly(both([[3, 3.6], [6.6, 4], [7, 8], [8.4, 11], [7, 17], [8.6, 25.6], [0.6, 25.6]]), T.leather, (x, y) => round(14, 8.6, 0.32)(x) + folds(14, 18, 1.4)(x, y)); collar(p, 3, 3.6); p.line(14, 6.6, 14, 25.4, T.leather[4], 1); for (let i = 0; i < 4; i++) { const y = 8.4 + i * 2.2; p.line(12.4, y, 15.6, y + 1.4, T.linen[1], 0.8); p.line(15.6, y, 12.4, y + 1.4, T.linen[2], 0.8); } belt(p, 18, 6.8, T.wood); return; }
    if (g === 1) { // ギャンベゾン：綿を詰めて縦に刺した、襟の高い布鎧。
      coat(p, T.linen, [[3.4, 2.6], [7.6, 5], [11.4, 8.6], [13, 16], [9.4, 17.6], [7.4, 12.6], [7, 17], [9, 26.6]], (x) => Math.abs(Math.sin((x - 14) * 1.05)) ** 0.5 * -0.2 + 0.14); p.bar(10.4, 3.6, 17.6, 3.6, 2.6, T.cloth); for (let y = 7.4; y < 17; y += 3) p.bar(12.4, y, 15.6, y, 1.3, T.leather); belt(p, 18.6, 7, T.leather); return;
    }
    if (g === 2) { // ブリガンダイン：布の裏に鉄の小札を打ち、表には鋲だけが並ぶ。
      p.poly(both([[3, 3.8], [6.6, 4], [7.2, 8], [8.6, 11], [7.4, 17], [9, 25.4], [0.1, 26]]), T.red, (x) => round(14, 8.6, 0.42)(x)); collar(p, 3, 3.4); for (const y of [10, 13.4, 16.8, 20.2, 23.6]) for (const x of [-6, -3.6, -1.2, 1.2, 3.6, 6]) p.ball(14 + x * (y > 18 ? 1.06 : 0.98), y, 0.72, T.bronze); for (const s of [-1, 1]) p.bar(14 + s * 4.6, 3.4, 14 + s * 5.4, 7.6, 1.9, T.leather); belt(p, 18.4, 7, T.leather); return;
    }
    // キュイラス：煮固めた革を、胸と腹の形に打ち出した胴。裾には革の短冊が下がる。
    for (let i = 0; i < 6; i++) { const x = 6.6 + i * 2.55; p.poly([[x, 18], [x + 2.2, 18], [x + 2.2 + (i - 2.5) * 0.3, 26], [x + (i - 2.5) * 0.3, 26]], T.leather, 0.34 + i * 0.03); } p.poly(both([[3.4, 4.4], [6.2, 4], [6.6, 8], [8.4, 11], [7.2, 15], [6.6, 20], [0.1, 20.4]]), T.wood, (x, y) => { const s = Math.abs(x - 14); return round(14, 8.4, 0.34)(x) + (Math.abs(Math.hypot((s - 3.5) / 3.6, (y - 10) / 3.4) - 1) < 0.16 && y > 10 ? 0.24 : 0) + (s < 0.5 && y > 8 ? 0.2 : 0) + (Math.abs(y - 16) < 0.4 && s < 3.6 ? 0.18 : 0); }); p.fill(9, 2, 19, 9, (x, y) => (Math.hypot((x - 14) / 3.2, (y - 4) / 3) < 1 ? VOID : -1)); for (const s of [-1, 1]) { p.bar(14 + s * 5, 3, 14 + s * 5.2, 7, 1.9, T.leather); p.ball(14 + s * 5.2, 7.4, 1.1, T.bronze); } p.bar(7.6, 19.6, 20.4, 19.6, 1.7, T.bronze);
  },
  robe(p, g) {
    if (g === 0) { coat(p, T.cloth); belt(p, 16.6, 6, [T.linen[1], T.linen[2], T.linen[3]], T.linen); p.line(14.6, 17, 15.6, 22, T.linen[1], 1.1); return; }
    if (g === 1) { // カソック：足もとまでの長い前開き。小さなボタンが縦に並ぶ。
      coat(p, T.green, [[2.8, 2.8], [6.4, 4.4], [9.4, 8], [11.4, 15.6], [8.4, 16.8], [6, 11], [5.4, 15], [8.6, 27]]); p.line(14, 5.4, 14, 26.4, T.green[4], 0.8); for (let y = 7.4; y < 25; y += 2.8) p.ball(14.9, y, 0.7, T.bronze); p.bar(11.4, 3.6, 16.6, 3.6, 1.7, T.linen); belt(p, 15.4, 5.4, T.leather); return;
    }
    if (g === 2) { // ダルマティカ：袖の広い祭服。肩から裾へ金の帯が二本。
      coat(p, T.violet, [[3.4, 3.6], [7, 4.6], [13, 9], [13, 16.6], [8.4, 16.6], [7, 13.4], [7.6, 26.4]]); for (const s of [-1, 1]) { p.bar(14 + s * 4, 4.6, 14 + s * 4.6, 25.6, 1.6, T.gold); p.line(14 + s * 12.4, 10, 14 + s * 12.4, 16, T.gold[1], 1.2); } p.bar(6.6, 25.8, 21.4, 25.8, 1.6, T.gold); return;
    }
    // カズラ：袖のない、体を包んで垂れる祭服。赤い帯が肩から合わさって下りる。
    p.poly(both([[3.4, 3.6], [8, 6], [11.6, 13], [12, 19], [8, 25], [0.1, 27]]), T.linen, (x, y) => round(14, 12, 0.26)(x) + Math.max(0, Math.sin(Math.hypot(x - 14, (y - 2) * 0.9) * 0.95)) * (y > 12 ? 0.12 : 0)); for (const s of [-1, 1]) p.bar(14 + s * 7, 5.4, 14, 13, 2.2, T.red); p.bar(14, 12.6, 14, 26, 2.4, T.red); p.ball(14, 13, 1.9, T.gold); collar(p);
  },
  gauntlets(p, g) {
    if (g === 1) { // チェインミトン：指を分けない袋の形に編んだ鎖。手首は革で締める。
      const r = round(14, 5.4, 0.34); p.bar(17, 15, 21.4, 9.4, 3.4, T.iron, 2.8); p.poly(both([[2.6, 3], [4.6, 6], [5, 12], [3.8, 18], [6, 26], [0.1, 26.4]], 13), T.iron, (x, y) => r(x) + links(x, y)); p.bar(8.8, 18.4, 17.2, 18.4, 2, T.leather); p.ball(13, 18.4, 1.2, T.bronze); return;
    }
    const t = [T.leather, T.iron, T.steel, T.gold][g]; glove(p, 13, 13, 1, t, t, 1.14);
    if (g === 0) { p.bar(9.4, 18, 16.6, 18, 1.8, T.wood); p.line(8.4, 25, 17.8, 25, t[3], 0.8); return; }
    for (const [y, w] of [[18, 3.7], [21, 4.6], [24, 5.5]] as const) p.line(13 - w, y, 13 + w, y, T.ink[3], 0.9); for (const y of [7.6, 10]) for (const a of [-3.6, -1.2, 1.2, 3.4]) p.line(13 + a - 0.9, y, 13 + a + 0.9, y, T.ink[3], 0.7); p.poly([[8.8, 11], [17.2, 11], [16, 15.6], [13, 17], [10, 15.6]], t, 0.24); if (g === 3) p.ball(13, 13.2, 1.7, T.red);
  },
  boots(p, g) {
    const t = [T.leather, T.iron, T.steel, T.gold][g], h = g === 0 ? 13 : 19; if (g === 1) { boots(p, T.wood, 17); for (const [x, y] of [[11.4, 25]] as const) for (let i = 0; i < 4; i++) p.line(x + 3, y - 14.6 + i * 2.6, x + 7.4, y - 13.8 + i * 2.6, T.linen[1], 0.9); for (let i = 0; i < 6; i++) p.ball(12.4 + i * 2.4, 26.6, 0.8, T.steel); return; }
    boots(p, t, h); if (g === 0) { p.bar(11.8, 12.4, 19, 12.4, 2.6, T.cloth); p.bar(2.4, 11.4, 8.6, 11.4, 2.2, [T.cloth[2], T.cloth[3]]); return; }
    for (let i = 0; i < 3; i++) p.line(19.6 + i * 1.9, 20.6 + i * 0.8, 18.8 + i * 1.9, 25, T.ink[3], 0.8); p.line(11.8, 17.4, 18.6, 18.2, T.ink[3], 0.8); p.line(15.4, 6.6, 15.2, 17, t[0], 0.8); p.ball(15.6, 6.8, 2.7, t); if (g === 3) { p.poly([[18, 5], [22.4, 3], [19, 9]], t, 0.3); p.bar(11.6, 17, 18.8, 17.6, 1.3, T.red); }
  },
  ring(p, g) {
    const t = [T.iron, T.bronze, T.steel, T.gold][g]; band(p, t, 8.6, 18);
    if (g === 0) { p.poly([[10.4, 6.6], [17.6, 6.6], [16.6, 11], [11.4, 11]], T.iron, 0.36); p.line(12.4, 8.8, 15.6, 8.8, T.iron[4], 0.9); return; }
    p.layer((q) => { q.poly([[9.6, 9], [18.4, 9], [16.8, 12], [11.2, 12]], t, 0.36); if (g === 1) q.ball(14, 7, 3.7, T.green, 3.2); if (g === 2) { q.face([[14, 1], [9.6, 6], [14, 10.4]], T.blue[1]); q.face([[14, 1], [18.4, 6], [14, 10.4]], T.blue[2]); q.face([[14, 1], [12, 5.8], [9.6, 6]], T.blue[0]); q.face([[12, 5.8], [16, 5.8], [14, 10.4]], T.blue[1]); }
    if (g === 3) { q.ball(14, 6.2, 4.4, T.red); for (const s of [-1, 1]) q.poly([[14 + s * 5, 9.4], [14 + s * 5.6, 4.6], [14 + s * 3, 8.4]], T.gold, 0.3); } }); p.ball(12.8, 5, 0.8, [0xfff8e8, 0xfff8e8]);
  },
  charm(p, g) {
    cord(p, g > 1 ? T.steel : T.leather); if (g === 0) { skull(p, 14, 16.6, 5); } else if (g === 1) { p.poly(both([[5, 11.4], [6, 18], [3.4, 25], [0.1, 26.6]]), T.wood, round(14, 6, 0.34)); p.bar(14, 14.4, 14, 22.4, 1.5, [T.wood[4], T.wood[3]]); p.bar(10.8, 17, 17.2, 17, 1.5, [T.wood[4], T.wood[3]]); } else if (g === 2) { p.poly([[12.6, 11], [15.4, 11], [15.4, 15.6], [20, 15.6], [20, 18.4], [15.4, 18.4], [15.4, 27], [12.6, 27], [12.6, 18.4], [8, 18.4], [8, 15.6], [12.6, 15.6]], T.steel, 0.34); p.ball(14, 17, 1.7, T.blue); } else { band(p, T.gold, 8.4, 18); p.bar(14, 11, 14, 25, 1.9, T.gold); p.bar(7, 18, 21, 18, 1.9, T.gold); p.ball(14, 18, 2.5, T.fire); }
  },
};
