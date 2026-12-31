// 技・装備・素材の絵。技は「何が起きるか」の一場面、装備は手に取った一つの物。どちらも、沈めた色の縁と五段の面だけで描く。
import { BASES, gradeOf } from '../game/gear';
import type { Item } from '../game/types';
import { UNIQUES } from '../game/uniques';
import { KEEPS_ART } from './keeps-art';
import type { Belonging } from '../world/land/belongings';
import { NAMED } from './named-art';
import { WEAR } from './wear-art';
import { WEAPON } from './weapon-art';
import { Brush } from './brush';
import type { Pix } from './draw';
import { C, type Draw, ROCK } from './shapes';
import { field, SKILL } from './skill-art';

/** 技の絵の一辺。 */
const SKILL_SIZE = 26;
/** 装備の絵の一辺。 */
const ITEM_SIZE = 28;

const cache = new Map<string, string>();
const once = (k: string, f: () => string): string => { let u = cache.get(k); if (!u) cache.set(k, (u = f())); return u; };
const FAM: Record<string, string> = {};
/** 技の系統を教える（起動時に一度。技の表は規則の側にあるので、絵の側に写しを持たない）。 */
export function skillFamilies(list: Record<string, { fam: string }>): void { for (const id in list) FAM[id] = list[id].fam; }
export const skillIcon = (id: string, fam?: string): string => once(`s:${id}`, () => { const p = new Brush(SKILL_SIZE); field(p, fam ?? FAM[id] ?? 'sword'); SKILL[id]?.(p); return p.url(); });

export const keepIcon = (id: Belonging): string => once(`keeps:${id}`, () => {
  const p = new Brush(ITEM_SIZE);
  KEEPS_ART[id](p);
  return p.url();
});

// ───── 装備

type Shown = Pick<Item, 'base' | 'level' | 'make' | 'unique'>;
function itemPix(it: Shown, half: boolean): Pix {
  const b = BASES[it.base], u = it.unique, g = gradeOf(it), arm = u && WEAPON[u] ? u : !u && b.fam ? `${b.fam}${g}` : '';
  const p = new Brush(ITEM_SIZE); if (arm) WEAPON[arm](p); else if (u) NAMED[u](p); else WEAR[it.base](p, g); return half ? p.half() : p;
}
export const itemArt = (it: Shown): string => once(`i:${it.base}:${gradeOf(it)}:${it.unique ?? ''}`, () => itemPix(it, false).url());
/** 拾った知らせの行に出す、半分の大きさの絵。 */
export const itemArtSmall = (it: Shown): string => once(`j:${it.base}:${gradeOf(it)}:${it.unique ?? ''}`, () => itemPix(it, true).url());
export const uniqueArt = (id: string): string => itemArt({ base: UNIQUES[id].base, level: 36, unique: id });
export const baseIcon = (id: string): string => itemArt({ base: id, level: 24 });

// ───── 素材と薬

const flask = (p: Brush, x: number, y: number, r: number): void => { p.solid([[x - r * 0.42, y - r * 1.6], [x + r * 0.42, y - r * 1.6], [x + r * 0.42, y - r * 0.6], [x - r * 0.42, y - r * 0.6]], C.blue, { r: 1.6, base: 1 }); p.solid([[x - r * 0.62, y - r * 2.06], [x + r * 0.62, y - r * 2.06], [x + r * 0.62, y - r * 1.5], [x - r * 0.62, y - r * 1.5]], C.wood, { r: 1.4, base: 1.4 }); p.orb(x, y, r, C.blue); p.blob([[x - r * 0.8, y - r * 0.24, 1], [x, y - r * 0.1], [x + r * 0.8, y - r * 0.24, 1], [x + r * 0.62, y + r * 0.5], [x, y + r * 0.84], [x - r * 0.62, y + r * 0.5]], C.blood, { r: r * 0.6, base: 1.6, ink: false }); p.sweep([[x - r * 0.5, y - r * 0.6], [x - r * 0.66, y - r * 0.1]], r * 0.28, C.blue, { k: 0, base: 0, w0: 1 }); };
const MISC: Record<string, [number, Draw]> = {
  wood: [14, (p) => { for (const [x, y] of [[2.6, 11], [2, 6.4]] as const) { p.rod(x, y, x + 7.4, y - 3, 4.2, C.wood); p.orb(x + 8, y - 3.2, 2.2, C.bone); } }],
  stone: [14, (p) => { p.solid([[1.4, 11.4], [2.4, 5], [7, 2], [11.4, 4.6], [12.6, 11], [7, 12.4]], ROCK, { r: 3, base: 1.5, k: 1.9 }); p.flat([[7, 2], [8, 7], [6.4, 12], [7.4, 12], [9, 7]], ROCK[3], true); }],
  iron: [14, (p) => { p.solid([[1, 11.4], [3.4, 6], [10.4, 6], [13, 11.4]], C.steel, { r: 2, base: 1.9 }); p.solid([[3.4, 6], [5, 3], [9, 3], [10.4, 6]], C.steel, { r: 1.4, base: 0.8, ink: false }); }],
  dust: [14, (p) => { for (const [x, y, h, w] of [[3.2, 12, 6.4, 3.6], [11, 12, 7, 3.6], [7, 12.8, 11.4, 5]] as const) p.solid([[x - w / 2, y - h * 0.6], [x, y - h], [x + w / 2, y - h * 0.6], [x + w * 0.36, y], [x - w * 0.36, y]], C.dusk, { r: w * 0.6, base: 1.5, k: 2 }); }],
  flask: [26, (p) => { field(p, 'fire'); flask(p, 13, 16, 7.6); }],
  phial: [14, (p) => flask(p, 7, 8.8, 4)],
  taint: [14, (p) => { p.orb(7, 7, 5.6, C.rot); p.orb(7, 7, 2, [C.rot[5], C.rot[5], C.rot[5], C.rot[5], C.rot[5], C.rot[3]]); }],
};
export const miscIcon = (id: string): string => once(`m:${id}`, () => { const [n, f] = MISC[id], p = new Brush(n); f(p); return p.url(); });
