// 技・装備・素材の絵。技は「何が起きるか」の一場面、武器は手に持つ物と同じ立体から焼く（絵と実物がずれないように）。
import { BASES } from '../game/gear';
import type { Item } from '../game/types';
import { UNIQUES } from '../game/uniques';
import { ARM_MATS, ARMS, arm, shield, stringOf } from '../art/stack/arms';
import { Model, Part, paintFigure, shadeFigure, type V3 } from '../art/stack/kit';
import { NAMED } from './named-art';
import { WEAR } from './wear-art';
import { Fine, tone } from './draw';
import { ground, G as T, SKILL, type Draw } from './skill-art';

/** 技の絵の一辺。 */
const SKILL_SIZE = 26;
/** 装備の絵の一辺。 */
const ITEM_SIZE = 28;

const cache = new Map<string, string>();
const once = (k: string, f: () => string): string => { let u = cache.get(k); if (!u) cache.set(k, (u = f())); return u; };
const FAM: Record<string, string> = {};
/** 技の系統を教える（起動時に一度。技の表は規則の側にあるので、絵の側に写しを持たない）。 */
export function skillFamilies(list: Record<string, { fam: string }>): void { for (const id in list) FAM[id] = list[id].fam; }
export const skillIcon = (id: string, fam?: string): string => once(`s:${id}`, () => { const p = new Fine(SKILL_SIZE, ground(fam ?? FAM[id] ?? 'sword')); SKILL[id]?.(p); return p.settle().url(); });

// ───── 装備

/** 武器の立体を焼く細かさ。仕上がりの何倍で焼き、1 画素へまとめるか。 */
const DENSE = 2;
/** 武器：実際に持つ立体を、斜めに立てて焼く。 */
function weaponFine(id: string, size: number): Fine {
  const A = ARMS[id], two = id.startsWith('sword'), bow = /^(bow|murder|starfall)/.test(id), d: V3 = [0.68, 0, 0.73], e: V3 = [0.73, 0, -0.68], full = (size - 1) * DENSE;
  // 荒く一度焼いて大きさを測り、枠に収まる細かさを求めて焼く。立体は細かさの三乗で重くなるので、少しずつ縮めて試さない。
  const cast = (r: number): { im: ImageData; x: number; y: number; w: number; h: number } => {
    const m = new Model(r, ARM_MATS, 34, 64), o: V3 = bow ? [0, 0, 22] : [-6, 0, 14 + A.back * 0.73]; arm(m, id, Part.ItemR, o, d, e);
    if (bow) { const [p, q] = stringOf(id, o, d, e); m.cap(Part.ItemL, p, q, Math.max(0.8, 1 / r), 6, true); }
    if (two) shield(m, +id[5], Part.ItemL, [6, 4, 14], [0, 1, 0], 9);
    const b = shadeFigure(m, 0), im = new ImageData(b.width, b.height); paintFigure(b, im, ARM_MATS);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) if (im.data[(x + y * im.width) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { im, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const top = 1.35 * DENSE; let r = 0.7, b = cast(r); for (let i = 0; i < 4; i++) { r = Math.min(top, (r * full) / Math.max(b.w, b.h) * (i ? 0.985 : 1)); b = cast(r); if (Math.max(b.w, b.h) <= full) break; }
  return new Fine(size).dense(b.im, Math.round((size * DENSE - b.w) / 2) - b.x, Math.round((size * DENSE - b.h) / 2) - b.y, DENSE);
}
export const gradeOf = (it: { level: number }): number => Math.min(3, Math.floor(it.level / 12));
function itemFine(base: string, grade: number, unique?: string): Fine {
  if (unique && ARMS[unique]) return weaponFine(unique, ITEM_SIZE);
  const b = BASES[base]; if (b.fam) return weaponFine(`${b.fam}${grade}`, ITEM_SIZE);
  const p = new Fine(ITEM_SIZE); (unique ? NAMED[unique] : (q: Fine): void => WEAR[base](q, grade))(p);
  return p;
}
type Shown = Pick<Item, 'base' | 'level' | 'unique'>;
export const itemArt = (it: Shown): string => once(`i:${it.base}:${gradeOf(it)}:${it.unique ?? ''}`, () => itemFine(it.base, gradeOf(it), it.unique).settle().url());
/** 拾った知らせの行に出す、半分の大きさの絵。 */
export const itemArtSmall = (it: Shown): string => once(`j:${it.base}:${gradeOf(it)}:${it.unique ?? ''}`, () => itemFine(it.base, gradeOf(it), it.unique).settle(true).url());
export const uniqueArt = (id: string): string => itemArt({ base: UNIQUES[id].base, level: 36, unique: id });
export const baseIcon = (id: string): string => itemArt({ base: id, level: 24 });

// ───── 素材と薬

const flask = (p: Fine, x: number, y: number, r: number): void => { p.poly([[x - r * 0.36, y - r * 1.8], [x + r * 0.36, y - r * 1.8], [x + r * 0.36, y - r * 0.7], [x - r * 0.36, y - r * 0.7]], T.blue, 0.4); p.ball(x, y, r, [0xa6b6bf, 0x647c8c, 0x354450, 0x24303a, 0x161d25]); p.fill(x - r, y - r * 0.24, x + r, y + r, (X, Y) => (Math.hypot(X - x, Y - y) < r * 0.8 ? tone(T.blood, 0.34 + ((X - x) / r) * 0.24 + ((Y - y) / r) * 0.2, X, Y) : -1)); p.bar(x - r * 0.44, y - r * 1.9, x + r * 0.44, y - r * 1.9, r * 0.36, T.leather); p.ball(x - r * 0.42, y - r * 0.38, r * 0.15, [0xf4f6f4, 0xf4f6f4]); };
const MISC: Record<string, [number, Draw]> = {
  wood: [14, (p) => { for (const [x, y] of [[3.4, 11], [2.4, 6.6]] as const) { p.bar(x, y, x + 7, y - 3, 3.8, T.wood); p.ball(x + 7.2, y - 3.1, 1.9, T.bone); p.ball(x + 7.2, y - 3.1, 0.8, [T.wood[1], T.wood[1]]); } }],
  stone: [14, (p) => { p.face([[1.4, 11.6], [2.6, 5.4], [7.4, 2.6], [8, 7], [6.4, 12]], T.stone[1]); p.face([[2.6, 5.4], [7.4, 2.6], [11, 5], [8, 7]], T.stone[0]); p.face([[8, 7], [11, 5], [12.6, 11], [6.4, 12]], T.stone[3]); }],
  iron: [14, (p) => { p.face([[0.8, 11.4], [3, 6], [9, 6], [9.6, 11.4]], T.steel[2]); p.face([[3, 6], [5.6, 3.4], [11, 3.4], [9, 6]], T.steel[0]); p.face([[9, 6], [11, 3.4], [12.8, 8.4], [9.6, 11.4]], T.steel[3]); }],
  dust: [14, (p) => { for (const [x, y, h, w] of [[3, 12, 6, 3], [10.8, 12, 7, 3.2], [6.8, 12.6, 11.4, 4.6]] as const) { p.face([[x - w / 2, y - h * 0.62], [x, y - h], [x + w * 0.1, y], [x - w * 0.36, y]], T.violet[0]); p.face([[x, y - h], [x + w / 2, y - h * 0.62], [x + w * 0.36, y], [x + w * 0.1, y]], T.violet[2]); } }],
  flask: [26, (p) => { p.glow(13, 15, 11, 0x7a2c28, 0.4); flask(p, 13, 15.4, 7); }],
  phial: [14, (p) => flask(p, 6.6, 8.4, 4)],
  taint: [14, (p) => { p.ball(6.5, 6.8, 5.6, T.taint); p.ball(6.5, 6.8, 2, [T.taint[4], T.taint[4]]); p.ball(4.6, 4.6, 0.8, [0xf0f4c8, 0xf0f4c8]); }],
};
export const miscIcon = (id: string): string => once(`m:${id}`, () => { const [n, f] = MISC[id], p = new Fine(n, id === 'flask' ? ground('fire') : null); f(p); return p.settle().url(); });
