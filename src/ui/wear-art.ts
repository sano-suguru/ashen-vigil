// ふつうの防具と飾りの絵（一辺 28）。等級（0..3）で、材だけでなく形も変わる。
import { type Brush, curve, type Ramp } from './brush';
import { belt, boots, C, cord, cuff, hand, hoop, pair, skull, torso } from './shapes';

const VOID: Ramp = [0x120c10, 0x120c10, 0x120c10, 0x120c10, 0x120c10, 0x120c10];
const hollow = (t: Ramp): Ramp => [0x120c10, 0x120c10, 0x120c10, 0x120c10, 0x120c10, t[5]];
export const LINEN: Ramp = [0xf2e6c8, 0xccb894, 0x9c8a70, 0x6e6054, 0x4a4040, 0x261f24], MOSS: Ramp = [0xc4cc80, 0x8a9a50, 0x5e7440, 0x425438, 0x2c3a30, 0x141c1a], PLUM: Ramp = [0xd4b4ec, 0x9c78c4, 0x6c5098, 0x483670, 0x30244e, 0x18112a], IRON: Ramp = [0xd8dad4, 0x9aa0aa, 0x686c7c, 0x44455a, 0x2c2a3c, 0x16131f];
/** 鎖の目。 */
export const chain = (x: number, y: number): number => ((Math.floor(x) + (Math.floor(y) & 2)) & 3) < 2 === ((Math.floor(y) & 1) === 0) ? 0.7 : -0.5;
/** 縦のひだ。 */
const fold = (n: number) => (x: number, y: number): number => (y > 9 && Math.abs((((x - 14) * (1 - (y - 9) * 0.012)) / n) % 1) < 0.24 ? 0.9 : 0);
const rivets = (p: Brush, l: readonly (readonly [number, number])[], c: number = C.gold[0]): void => { p.dots(l, c); };
const cloak = (p: Brush, t: Ramp, peak = 1.6): void => { p.blob(pair([[0.6, peak, 1], [6, 4.4], [8.6, 10], [8, 16], [11.4, 21], [12.2, 26.2, 1], [0, 26.8]]), t, { r: 4.4, base: 1.8, k: 2, g: fold(4) }); p.blob(pair([[0.4, peak + 4, 1], [4, 8], [5, 13], [3, 18.4], [0, 20, 1]]), hollow(t), {}); };
/** 肩当て。 */
const pauldron = (p: Brush, t: Ramp, k: number, trim?: Ramp): void => { for (const s of [-1, 1]) for (const [d, m] of [[3.4, 0.86], [0, 1]] as const) p.blob([[14 + s * 5.4, 3.4 + d], [14 + s * (8.6 + k * 0.4), 2.4 + d], [14 + s * (10 + k), 6.4 + d], [14 + s * (9.6 + k), 10 * m + d, 1], [14 + s * 5.4, 9.4 * m + d, 1]], d || !trim ? t : trim, { r: 3.4, base: 1.5, k: 1.9 }); };
const plate = (p: Brush, t: Ramp): void => { p.blob(pair([[3.4, 3, 1], [6, 3.4], [7.8, 6, 1], [8, 11], [6, 17, 1], [0, 18]]), t, { r: 5, base: 1.4, k: 1.7, g: (x) => (x > 14.6 ? 0.8 : x > 13.4 ? -0.8 : 0) }); p.blob(pair([[3.6, 2.4, 1], [2.6, 4.4], [0, 5.4]]), hollow(t), {}); };
/** 腰から下の、重ねた板。 */
const faulds = (p: Brush, t: Ramp, n = 3): void => { for (let i = n - 1; i >= 0; i--) { const y = 17 + i * 2.8, w = 6.4 + i * 0.9; p.solid(curve([[14 - w, y, 1], [14, y + 1], [14 + w, y, 1], [14 + w + 0.6, y + 3, 1], [14, y + 4.2], [14 - w - 0.6, y + 3, 1]]), t, { r: 1.8, base: 1.7, k: 1.8 }); } };
/** 磨いた石。 */
export const stone = (p: Brush, x: number, y: number, r: number, t: Ramp): void => { p.solid([[x - r, y - r * 0.3], [x - r * 0.5, y - r], [x + r * 0.5, y - r], [x + r, y - r * 0.3], [x, y + r]], t, { r: r * 0.9, k: 1.9, base: 1.4 }); p.dots([[Math.round(x - r * 0.4 - 0.5), Math.round(y - r * 0.5 - 0.5)]], 0xffffff); };

export const WEAR: Record<string, (p: Brush, g: number) => void> = {
  helm(p, g) {
    if (g === 0) { p.blob(pair([[0, 2.4], [6, 4], [9, 9.6], [8.6, 16], [9.6, 23], [7, 25.6, 1], [0, 26.6]]), IRON, { r: 4.4, base: 1.8, k: 1.8, g: chain }); p.blob(pair([[0, 7.4], [4, 8.8], [5.2, 13], [4, 18], [0, 20]]), hollow(IRON), {}); p.solid(curve(pair([[0, 6], [5, 7.6], [6.6, 13, 1], [5.2, 13, 1], [4, 8.8], [0, 7.4]])), C.earth, { ink: false }); return; }
    if (g === 1) { p.blob(pair([[0, 21.6], [7, 21], [13, 17.4], [11, 15], [0, 13.6]]), IRON, { r: 2.6, base: 1.6, k: 2 }); p.blob(pair([[0, 3], [5, 4.6], [7.8, 9.6], [8.2, 15.4, 1], [0, 17]]), IRON, { r: 5, base: 1.5, k: 1.9 }); p.solid(curve([[13.2, 3], [14.8, 3], [15.2, 16], [12.8, 16]]), IRON, { base: 0.6, ink: false }); p.solid(curve([[5.8, 14, 1], [14, 15.6], [22.2, 14, 1], [22.4, 16.4, 1], [14, 18], [5.6, 16.4, 1]]), C.earth, { r: 1.2, base: 1.4 }); rivets(p, [[8, 15], [14, 16], [19, 15]]); return; }
    if (g === 2) { p.blob([[5, 20, 1], [10, 21], [19, 21, 1], [21, 26.4, 1], [12, 27], [3.4, 26.4, 1]], IRON, { r: 3, base: 1.9, g: chain }); p.blob([[13, 1, 1], [18.4, 4.4], [20.4, 10], [19, 20], [12, 22.6], [5, 20], [3.8, 11], [7.4, 4]], C.steel, { r: 5, base: 1.5, k: 1.9 }); p.blob([[12, 8.4, 1], [19.4, 8], [27.4, 14.4, 1], [21, 20.6], [13.6, 21, 1], [11, 15]], C.steel, { r: 3.4, base: 1.3, k: 1.8 }); p.solid([[14.4, 10.6], [21.4, 11], [22, 12.4], [14.4, 12.2]], VOID, { ink: false }); for (const [x, y] of [[16, 15], [18, 15], [20, 15], [17, 17], [19, 17]] as const) p.dots([[x, y]], C.steel[4]); p.orb(11.4, 11.6, 2, C.gold); return; }
    p.blob(pair([[0, 5], [8, 5.6, 1], [8.8, 12], [8, 20], [0, 26.4, 1]]), C.steel, { r: 5, base: 1.4, k: 1.7, g: (x) => (x > 14.6 ? 0.7 : 0) }); for (const s of [-1, 1]) p.solid([[14 + s * 1.6, 11.6], [14 + s * 7.6, 11], [14 + s * 7.6, 12.8], [14 + s * 1.6, 13.4]], VOID, { ink: false }); p.solid([[12.8, 7], [15.2, 7], [15.2, 25], [14, 26], [12.8, 25]], C.gold, { r: 1.2, ink: false }); p.solid([[5.6, 9], [22.4, 9], [22.4, 10.8], [5.6, 10.8]], C.gold, { r: 1.2, base: 1.4, ink: false }); for (const s of [-1, 1]) for (const [x, y] of [[4, 16], [6, 17], [4, 19]] as const) p.dots([[Math.floor(14 + s * x), y]], C.steel[4]); p.solid([[4.6, 8], [4, 1.4], [7.8, 4], [10, 0.4], [14, 3.6], [18, 0.4], [20.2, 4], [24, 1.4], [23.4, 8]], C.gold, { r: 2, base: 1.4 }); p.dots([[13, 6], [14, 6]], C.blood[1]); p.dots([[8, 6], [19, 6]], C.blue[1]);
  },
  hood(p, g) {
    if (g < 2) { cloak(p, g ? MOSS : LINEN, g ? 0.6 : 2.4); if (g) { p.solid(curve([[7, 19.4, 1], [14, 23], [21, 19.4, 1], [21.4, 21.4, 1], [14, 25.2], [6.6, 21.4, 1]]), MOSS, { base: 0.8, k: 0.6, ink: false }); p.orb(14, 22.8, 2, C.gold); } else p.sweep([[13.4, 20], [12, 24], [13, 27]], 1.6, C.wood, { w0: 1.4, w1: 1, ink: true }); return; }
    if (g === 2) { p.blob(pair([[0, 1.6], [6.4, 3], [9.4, 9], [10, 17], [12.4, 26, 1], [0, 26.8]]), LINEN, { r: 4.4, base: 1.2, k: 2, g: fold(4.4) }); p.blob(pair([[0, 5], [4.6, 6.4], [6.2, 12], [4.6, 19], [0, 21.4]]), C.bone, { r: 2, base: 0.8 }); p.blob(pair([[0, 7.4], [3.4, 8.4], [4.4, 12.6], [3, 17], [0, 18.6]]), hollow(LINEN), {}); p.solid(curve([[7.4, 5.4, 1], [14, 3.6], [20.6, 5.4, 1], [20.8, 7.2, 1], [14, 5.4], [7.2, 7.2, 1]]), C.gold, { r: 1, base: 1, ink: false }); p.orb(14, 23.4, 1.8, C.gold); return; }
    for (const s of [-1, 1]) p.solid([[14 + s * 3, 20], [14 + s * 6.4, 20], [14 + s * 8.4, 27.6], [14 + s * 4, 27.6]], C.blood, { r: 1.8 }); p.blob(pair([[0, 0.4, 1], [5, 5], [8.4, 11.4, 1], [7.4, 21.6, 1], [0, 22.8]]), C.bone, { r: 4.6, base: 1.1, k: 1.9 }); p.solid([[12.6, 3], [15.4, 3], [15.4, 20], [12.6, 20]], C.gold, { r: 1.4, base: 1.3, ink: false }); p.solid(curve([[6.2, 18, 1], [14, 19.4], [21.8, 18, 1], [21.6, 22, 1], [14, 23.4], [6.4, 22, 1]]), C.gold, { r: 1.8, base: 1.4 }); stone(p, 14, 9.6, 2.6, C.blood); rivets(p, [[9, 20], [18, 20]], C.blue[1]); rivets(p, [[13, 21], [14, 21]], C.blood[1]);
  },
  mail(p, g) {
    if (g === 0) { torso(p, IRON, { sleeve: 10, w: 8, g: chain }); belt(p, 16.4, 6.9, C.earth); p.solid(curve([[6, 24, 1], [14, 25], [22, 24, 1], [22.2, 26, 1], [14, 27], [5.8, 26, 1]]), C.gold, { r: 1, base: 1.8, ink: false }); return; }
    if (g === 1) { faulds(p, IRON, 2); plate(p, IRON); for (const s of [-1, 1]) p.sweep([[14 + s * 4.4, 1], [14 + s * 5.4, 4], [14 + s * 5.4, 8]], 3, C.earth, { w0: 2.6, w1: 2.4, ink: true }); belt(p, 15.6, 6.6, C.earth); return; }
    if (g === 2) { faulds(p, C.steel); plate(p, C.steel); pauldron(p, C.steel, 1.4); belt(p, 15.6, 6.4, C.earth); return; }
    faulds(p, C.steel); p.solid([[11, 17], [17, 17], [17.6, 26.8], [14, 25], [10.4, 26.8]], C.blood, { r: 2.4 }); plate(p, C.steel); p.burst(14, 10.6, 5.4, [C.gold[3], C.gold[1], C.gold[0]], 4, 1.57, 3); pauldron(p, C.steel, 2, C.gold); belt(p, 15.6, 6.4, C.gold);
  },
  leather(p, g) {
    const HIDE: Ramp = [0xe0a86c, 0xac7444, 0x7c4e34, 0x54342e, 0x382226, 0x1c1016];
    if (g === 0) { torso(p, HIDE); for (const y of [8, 11, 14]) p.rod(11.6, y, 16.4, y + 1, 1, C.bone, { ink: false }); p.flat([[13.6, 6], [14.5, 6], [14.5, 25], [13.6, 25]], HIDE[4], true); belt(p, 17.4, 7.2, C.earth); return; }
    if (g === 1) { torso(p, LINEN, { sleeve: 11, g: (x, y) => (Math.abs(((x - 14 + 1.5) / 3) % 1) < 0.3 ? 1 : 0) + (y > 24 ? 1 : 0) }); for (const y of [7, 10, 13, 20, 23]) p.rod(12.4, y, 15.6, y, 1.2, C.earth, { ink: false }); belt(p, 15.8, 6.9, C.earth); return; }
    if (g === 2) { torso(p, C.blood, { w: 8.2 }); for (let y = 7; y < 25; y += 3) for (let x = 8; x < 21; x += 3) if (p.at(x + ((y / 3) & 1), y) >= 0) p.dots([[x + ((y / 3) & 1), y]], C.gold[1]); for (const s of [-1, 1]) p.sweep([[14 + s * 4.4, 1.4], [14 + s * 6, 4], [14 + s * 6, 7]], 3, HIDE, { w0: 2.6, w1: 2.4, ink: true }); belt(p, 16.4, 7, C.earth); return; }
    for (let i = 0; i < 6; i++) p.solid([[6 + i * 2.8, 17], [8.8 + i * 2.8, 17], [8.9 + (i - 0.2) * 2.9, 26.6], [7.4 + (i - 0.2) * 2.9, 27.6], [5.8 + (i - 0.2) * 2.9, 26.6]], HIDE, { r: 1.4, base: 1.8 }); p.blob(pair([[3.4, 2.6, 1], [6.4, 3], [8.2, 6, 1], [8.4, 12], [7.4, 17.6, 1], [0, 18.4]]), HIDE, { r: 4.4, base: 1.5, k: 1.9 }); p.blob(pair([[3.6, 2, 1], [2.6, 4.4], [0, 5.4]]), hollow(HIDE), {}); p.sweep([[8, 11], [11, 12.4], [14, 10.6], [17, 12.4], [20, 11]], 1.6, HIDE, { k: 0, base: 3, w0: 1, w1: 1 }); p.flat([[13.5, 11], [14.5, 11], [14.5, 17], [13.5, 17]], HIDE[3], true); for (const s of [-1, 1]) p.sweep([[14 + s * 4.6, 1.4], [14 + s * 6, 4], [14 + s * 6, 7.4]], 2.8, C.earth, { w0: 2.4, w1: 2.2, ink: true }); belt(p, 16.2, 7.6, C.gold, 2.2, C.blood);
  },
  robe(p, g) {
    if (g === 0) { torso(p, LINEN, { sleeve: 10, w: 9.4, waist: 6.2, g: fold(3.6) }); p.sweep([[7.6, 15], [14, 16.6], [20.4, 15]], 2, C.wood, { w0: 1.8, w1: 1.8, ink: true }); p.sweep([[12.4, 16.6], [11.6, 20], [12.4, 24]], 1.7, C.wood, { w0: 1.6, ink: true }); return; }
    if (g === 1) { torso(p, MOSS, { sleeve: 13, w: 10, waist: 6, g: fold(4) }); p.flat([[13.6, 6], [14.6, 6], [14.6, 26], [13.6, 26]], MOSS[4], true); rivets(p, [[14, 7], [14, 10], [14, 13], [14, 19], [14, 22]]); belt(p, 15.4, 6.2, C.earth, 2, null); p.solid(curve(pair([[3.4, 1.6, 1], [4.4, 3.4], [0, 7.4, 1], [0, 5.8, 1], [2.6, 3.4]])), LINEN, { base: 1, ink: false }); return; }
    if (g === 2) { torso(p, PLUM, { sleeve: 14, w: 10, waist: 7, g: fold(4.4) }); for (const s of [-1, 1]) { p.solid([[14 + s * 2.4, 5], [14 + s * 4.4, 4], [14 + s * 5, 26], [14 + s * 2.8, 26.4]], C.gold, { r: 1, base: 1.5, ink: false }); p.solid([[14 + s * 8.2, 16.4], [14 + s * 12.6, 15.2], [14 + s * 12.8, 17.4], [14 + s * 8.2, 18.8]], C.gold, { r: 1.2, base: 1.4 }); } p.solid(curve([[4.6, 23.6, 1], [14, 24.6], [23.4, 23.6, 1], [23.8, 26, 1], [14, 27], [4.2, 26, 1]]), C.gold, { r: 1.4, base: 1.4 }); return; }
    p.blob(pair([[3.4, 2, 1], [8, 4.4], [12.4, 12], [12.6, 18], [8, 24], [0, 27.4]]), C.bone, { r: 5, base: 1, k: 1.9, g: fold(5) }); p.solid([[12.2, 6], [15.8, 6], [15.8, 27], [14, 27.6], [12.2, 27]], C.blood, { r: 1.8, base: 1.5 }); for (const s of [-1, 1]) p.solid([[14 + s * 5.6, 2.6], [14 + s * 8, 4.4], [14 + s * 1.4, 12.4], [14, 9.4]], C.blood, { r: 1.6, base: 1.5 }); stone(p, 14, 11, 2.4, C.gold); p.solid(curve(pair([[0, 25.6], [8.6, 22], [12, 17, 1], [12.4, 18.6, 1], [9, 23.8], [0, 27.6]])), C.gold, { base: 1.2, ink: false }); p.blob(pair([[3.4, 1.6, 1], [2.6, 4], [0, 5.4]]), hollow(C.bone), {});
  },
  gauntlets(p, g) {
    const HIDE: Ramp = [0xe0a86c, 0xac7444, 0x7c4e34, 0x54342e, 0x382226, 0x1c1016];
    if (g === 0) { hand(p, 13.4, 17.4, HIDE); cuff(p, 13, 18.4, 7, HIDE); p.solid(curve([[7.2, 23.4, 1], [13, 24.6], [18.8, 23.4, 1], [19.2, 26, 1], [13, 27.2], [6.8, 26, 1]]), LINEN, { r: 1.4 }); return; }
    if (g === 1) { p.blob([[7, 18, 1], [6, 10], [7.6, 3.6], [13, 1.4], [18, 3.6], [19, 10], [18.4, 18, 1]], IRON, { r: 4, base: 1.7, g: chain }); p.blob([[17.6, 16, 1], [22.4, 12], [23.6, 8], [21.4, 7.4], [18.4, 11, 1]], IRON, { r: 1.8, base: 1.6, g: chain }); cuff(p, 13, 18, 8, IRON, 5, 6.4, { g: chain }); p.solid(curve([[7.4, 17, 1], [13, 18.2], [18.6, 17, 1], [18.8, 19.4, 1], [13, 20.6], [7.2, 19.4, 1]]), C.earth, { r: 1.4 }); return; }
    const t = g === 2 ? C.steel : C.gold; hand(p, 13.4, 17, t); for (const [x, y] of [[8, 8], [11, 6], [14, 6], [17, 7]] as const) p.flat([[x, y], [x + 2.8, y], [x + 2.8, y + 1], [x, y + 1]], t[3], true); p.solid(curve([[7.4, 10, 1], [13.4, 8.4], [19.2, 10, 1], [19, 12, 1], [13.4, 10.6], [7.6, 12, 1]]), t, { r: 1.4, base: 0.9 }); cuff(p, 13, 17.4, 8.6, t, 4, 7); if (g === 3) { p.solid(curve([[5.8, 24, 1], [13, 25.4], [20.2, 24, 1], [20.6, 26.4, 1], [13, 27.6], [5.4, 26.4, 1]]), C.steel, { r: 1.4 }); stone(p, 13.4, 14.2, 2.4, C.blood); } else p.solid(curve([[8.2, 18.6, 1], [13, 19.8], [17.8, 18.6, 1], [18.2, 20.8, 1], [13, 22], [7.8, 20.8, 1]]), C.earth, { r: 1.2 });
  },
  boots(p, g) {
    if (g === 0) { boots(p, C.wood, LINEN, 5.6); return; }
    if (g === 1) { boots(p, C.earth, C.wood, 7); for (const y of [12, 15]) p.rod(13.6, y, 16.6, y + 0.8, 1.1, C.bone, { ink: false }); rivets(p, [[13, 26], [16, 26], [19, 26], [22, 26]], C.steel[2]); return; }
    const t = g === 2 ? C.steel : C.gold; boots(p, t, g === 2 ? IRON : C.blood, 7.4); p.orb(13.4, 11.6, 2.4, t); for (const x of [18, 20.4]) p.flat([[x, 19.6], [x + 0.9, 19.6], [x + 1.2, 23], [x + 0.3, 23]], t[4], true); if (g === 3) p.blob([[16.4, 7, 1], [19, 4], [24, 2.4, 1], [23, 7], [17, 10.4, 1]], C.bone, { r: 1.8, base: 1 });
  },
  ring(p, g) {
    const t = [IRON, [0xf0b088, 0xc47850, 0x8e5038, 0x5e3430, 0x3e2228, 0x1e0f16] as Ramp, C.steel, C.gold][g]; hoop(p, 14, g ? 17.4 : 15, g ? 8.2 : 9, g ? 3 : 3.4, t);
    if (g === 0) { p.sweep([[6, 11], [10, 6], [17, 5], [23, 9]], 3.6, t, { w0: 3, w1: 1, ink: true, r: 1.8 }); return; }
    if (g === 1) { p.orb(14, 8, 4.4, t); p.orb(14, 7.4, 3.2, MOSS); p.dots([[13, 6]], 0xfcffe0); return; }
    if (g === 2) { p.solid([[9.4, 9], [18.6, 9], [16.4, 12], [11.6, 12]], t, { r: 1.6 }); stone(p, 14, 6.6, 5.4, C.blue); return; }
    p.solid(curve([[7.4, 8], [14, 11.6], [20.6, 8], [19, 12.4], [14, 13.6], [9, 12.4]]), t, { r: 2 }); p.blob([[7.6, 5.4], [14, 1], [20.4, 5.4], [18.8, 9.8], [14, 11.6], [9.2, 9.8]], t, { r: 2 }); p.blob([[9.6, 5.8], [14, 2.8], [18.4, 5.8], [14, 9.8]], C.blood, { r: 3, base: 1.5 }); p.dots([[12, 4], [13, 4], [12, 5]], C.blood[0]); p.flat([[13.5, 5], [14.5, 5], [14.5, 9], [13.5, 9]], C.gold[0], true); p.flat([[12.4, 6], [15.6, 6], [15.6, 7], [12.4, 7]], C.gold[0], true);
  },
  charm(p, g) {
    if (g === 0) { cord(p, 9.6, C.earth); skull(p, 14, 17.6, 7.2); return; }
    if (g === 1) { cord(p, 7, C.earth); p.blob(pair([[0, 6], [5, 8], [6.4, 14], [5, 21], [0, 26.6, 1]]), C.wood, { r: 4, base: 1.5, g: (x, y) => (Math.abs(((x + y * 0.2) / 3) % 1) < 0.2 ? 0.7 : 0) }); p.flat([[13.2, 10], [14.8, 10], [14.8, 21], [13.2, 21]], C.wood[4], true); p.flat([[10.6, 12.6], [17.4, 12.6], [17.4, 14.2], [10.6, 14.2]], C.wood[4], true); return; }
    if (g === 2) { cord(p, 6, IRON); hoop(p, 14, 8, 2.6, 1.3, C.steel); p.solid([[12.2, 9.6], [15.8, 9.6], [15.4, 13], [20.6, 12.4], [20.6, 16.4], [15.4, 15.8], [16, 26.6], [12, 26.6], [12.6, 15.8], [7.4, 16.4], [7.4, 12.4], [12.6, 13]], C.steel, { r: 1.9, base: 1.5, k: 1.9 }); return; }
    cord(p, 7, C.gold); hoop(p, 14, 16.8, 9.6, 2.6, C.gold); for (const [a, b, c, d] of [[14, 9, 14, 24.6], [6.2, 16.8, 21.8, 16.8]] as const) p.rod(a, b, c, d, 2.8, C.gold); p.orb(14, 16.8, 3.4, C.blood); p.dots([[12, 15], [13, 15]], 0xffe4d0);
  },
};
