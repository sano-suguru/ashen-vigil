// 鍛冶場と薬草台：狙った効果の装備を作る・鍛え直す・効果を替える・穢れを宿す。運だけで決まる物を置かない（設計書「ビルド」）。
import type { Game } from './game';
import type { Item, ItemKind, Mat, Mats, StatKey } from './types';
import { Rng } from '../core/rng';
import { AFFIXES, BASES, makeItem, rollAffix, rollValue } from './gear';
import { MOD_IDS } from './mods';
import { UNIQUES, UNIQUE_IDS } from './uniques';
import { TAINTS } from './taints';
import { knownKey, rollVirtue, VIRTUES, virtuesFor } from './virtues';
import { afford, pay } from './base';

/** 選べる効果の束。作る時は、選んだ束の効果が必ず二つ付く。 */
export interface Aim { id: string; name: string; keys: readonly StatKey[] }
export const AIMS: readonly Aim[] = [
  { id: 'steel', name: '刃と槌', keys: ['cut', 'pierce', 'blunt', 'poiseDmg', 'dmg'] },
  { id: 'fire', name: '火', keys: ['fire', 'burn', 'dur', 'dmg'] },
  { id: 'holy', name: '祈り', keys: ['holy', 'heal', 'area', 'spirit'] },
  { id: 'taint', name: '穢れ', keys: ['taint', 'rot', 'leech', 'ally'] },
  { id: 'edge', name: 'クリティカル', keys: ['crit', 'critDmg', 'speed', 'bleed'] },
  { id: 'wall', name: '防御', keys: ['armor', 'hp', 'hpPct', 'resist', 'thorns'] },
  { id: 'breath', name: '気力', keys: ['spiritRegen', 'spirit', 'spiritHit', 'cdr'] },
  { id: 'hands', name: '仲間と罠', keys: ['ally', 'area', 'dur', 'cdr'] },
];
export const canAim = (a: Aim, kind: ItemKind): boolean => AFFIXES.filter((x) => a.keys.includes(x.key) && x.kinds.includes(kind)).length > 0;

const tier = (g: Game): number => 1 + g.level * 0.09;
const c = (o: Partial<Mats>, k: number): Partial<Mats> => Object.fromEntries(Object.entries(o).map(([m, n]) => [m, Math.ceil((n as number) * k)])) as Partial<Mats>;
export const forgeCost = (g: Game): Partial<Mats> => c({ iron: 6, dust: 8 }, tier(g));
export const temperCost = (g: Game, it: Item): Partial<Mats> => c({ iron: 2 + it.rank * 2, dust: 3 + it.rank * 3 }, tier(g) * (0.5 + Math.min(1.5, (g.level - it.level) * 0.12)));
export const changeCost = (g: Game, it: Item): Partial<Mats> => c({ dust: 5 }, tier(g) * (1 + (it.forged ?? 0) * 0.35));
export const uniqueCost = (g: Game): Partial<Mats> => c({ iron: 26, dust: 70 }, tier(g));

const spend = (g: Game, cost: Partial<Mats>): boolean => { if (!afford(g.store, cost)) return false; pay(g.store, cost); return true; };

/** 作る：いまのレベルの逸品。選んだ束の能力が二つと、その束の特別な効果が一つ付き、残りは運で決まる。 */
export function forge(g: Game, base: string, aimId: string): Item | null {
  const aim = AIMS.find((a) => a.id === aimId), b = BASES[base];
  if (!aim || !b || !canAim(aim, b.kind) || !spend(g, forgeCost(g))) return null;
  const it = makeItem(g.rng, { level: g.level, base, kind: b.kind, rank: 2 });
  const pool = AFFIXES.filter((a) => aim.keys.includes(a.key) && a.kinds.includes(b.kind)).map((a) => a);
  const got: [StatKey, number][] = [];
  while (pool.length && got.length < 2) { const a = pool.splice(g.rng.int(0, pool.length - 1), 1)[0]; got.push([a.key, rollValue(g.rng, a, g.level)]); }
  it.affixes = [...got, ...it.affixes.filter((x) => !got.some((q) => q[0] === x[0]))].slice(0, it.affixes.length);
  const gift = virtuesFor(b.kind, aim.id); it.virtue = gift.length ? g.rng.pick(gift).id : rollVirtue(g.rng, b.kind);
  g.addItem(it); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 2 });
  return it;
}
/** 特別な効果を移す：手に入れたことのある効果なら、選んで付けられる。前の効果は消える。 */
export const imbueCost = (g: Game, it: Item): Partial<Mats> => c({ iron: 4, dust: 14 }, tier(g) * (it.virtue ? 1.3 : 1));
export function imbue(g: Game, it: Item, id: string): boolean {
  if (it.unique || it.virtue === id || !VIRTUES[id]?.kinds.includes(it.kind) || !g.flags[knownKey(id)] || !spend(g, imbueCost(g, it))) return false;
  it.virtue = id; g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 2 });
  return true;
}
/** 鍛え直す：古い装備を、いまの段階の強さまで引き上げる。 */
export function temper(g: Game, it: Item): boolean {
  if (it.level >= g.level || !spend(g, temperCost(g, it))) return false;
  if (it.unique) it.affixes = makeItem(g.rng, { level: g.level, unique: it.unique }).affixes; else for (const a of it.affixes) { const d = AFFIXES.find((x) => x.key === a[0]); if (d) { const mid = (d.lo + d.hi) / 2, was = mid + d.grow * (it.level - 1), now = mid + d.grow * (g.level - 1); a[1] = Math.max(a[1], a[1] * (now / Math.max(0.01, was))); } }
  it.level = g.level; g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 1 });
  return true;
}
/** 効果を一つ、選んだ束の効果に替える。固有装備の効果は替えられない。 */
export function change(g: Game, it: Item, i: number, aimId: string): boolean {
  const aim = AIMS.find((a) => a.id === aimId);
  if (!aim || it.unique || !it.affixes[i] || !canAim(aim, it.kind)) return false;
  const pool = AFFIXES.filter((a) => aim.keys.includes(a.key) && a.kinds.includes(it.kind) && !it.affixes.some((q, j) => j !== i && q[0] === a.key));
  if (!pool.length || !spend(g, changeCost(g, it))) return false;
  const a = g.rng.pick(pool);
  it.affixes[i] = [a.key, rollValue(g.rng, a, it.level)]; it.forged = (it.forged ?? 0) + 1;
  g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 1 });
  return true;
}
/** 空きのある装備に、効果を一つ足す（並の物も育てられる）。 */
export const affixRoom = (it: Item): number => (it.unique ? 0 : it.level > 22 ? 5 : 4) - it.affixes.length;
export function engrave(g: Game, it: Item, aimId: string): boolean {
  const aim = AIMS.find((a) => a.id === aimId);
  if (!aim || affixRoom(it) <= 0 || !canAim(aim, it.kind) || !afford(g.store, changeCost(g, it))) return false;
  const a = rollAffix(g.rng, it.kind, it.level, it.affixes.map((x) => x[0]), aim.keys);
  if (!a) return false;
  pay(g.store, changeCost(g, it)); it.affixes.push(a); it.forged = (it.forged ?? 0) + 1; it.rank = Math.max(it.rank, it.affixes.length >= 4 ? 2 : it.affixes.length >= 2 ? 1 : 0);
  g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 1 });
  return true;
}
/** 名のある品を打つ。出会ったことのない物も作れるので、戦い方を選んでから揃えられる。主の品は、その主を倒した後に。 */
export const canCommission = (g: Game, id: string): boolean => { const u = UNIQUES[id]; return u.from <= g.level && (!u.boss || !!g.flags[`known:${u.boss}`]); };
export const commissions = (g: Game): string[] => UNIQUE_IDS.filter((id) => canCommission(g, id));
export function commission(g: Game, id: string): Item | null {
  if (!canCommission(g, id) || !spend(g, uniqueCost(g))) return null;
  const it = makeItem(g.rng, { level: g.level, unique: id });
  g.found.add(id); g.addItem(it); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 3 });
  return it;
}
/** 穢れを装備に宿す。一つの装備に一つ。前の穢れは戻ってくる。 */
export function bind(g: Game, it: Item, taint: string): boolean {
  const i = g.taints.indexOf(taint);
  if (i < 0 || !TAINTS[taint]) return false;
  g.taints.splice(i, 1); if (it.taint) g.taints.push(it.taint);
  it.taint = taint; g.refresh(); g.fx({ k: 'bind', x: g.hero.x, y: g.hero.y, text: taint });
  return true;
}
export function unbind(g: Game, it: Item): void { if (it.taint) { g.taints.push(it.taint); delete it.taint; g.refresh(); } }

/** 売り買い。人の残る場所ごとに、品ぞろえは日で変わる（同じ日には同じ物）。残滓で払う。 */
export interface Ware { id: string; item?: Item; mod?: string; mats?: Mat; n?: number; cost: number }
export function wares(g: Game, shop: string): Ware[] {
  const half = Math.floor(g.day / 2), rng = new Rng((g.seed ^ (half * 7919) ^ (shop.charCodeAt(0) * 65537 + shop.charCodeAt(1) * 257)) >>> 0), lv = Math.max(g.zone.level, Math.min(g.level, g.zone.cap || 99)), out: Ware[] = [], key = (i: number): string => `sold:${shop}:${half}:${i}`;
  const add = (w: Omit<Ware, 'id'>): void => { const id = key(out.length + gone); if (g.flags[id]) gone++; else out.push({ ...w, id }); };
  let gone = 0;
  for (let i = 0; i < 4; i++) { const rank = i === 0 ? 2 : rng.chance(0.5) ? 2 : 1; add({ item: makeItem(rng, { level: lv, rank }), cost: Math.round((rank === 2 ? 14 : 7) * (1 + lv * 0.07)) }); }
  const u = rng.pick(UNIQUE_IDS.filter((q) => !UNIQUES[q].boss)); add({ item: makeItem(rng, { level: lv, unique: u }), cost: Math.round(46 * (1 + lv * 0.05)) });
  const m = rng.pick(MOD_IDS); if (!g.mods.has(m)) add({ mod: m, cost: 24 });
  for (const [k, n] of [['iron', 6], ['stone', 16], ['wood', 20]] as const) out.push({ id: '', mats: k, n, cost: 5 });
  return out;
}
export const purse = (g: Game): number => g.bag.dust + g.store.dust;
export function payDust(g: Game, n: number): boolean { if (purse(g) < n) return false; const b = Math.min(g.bag.dust, n); g.bag.dust -= b; g.store.dust -= n - b; return true; }
export function buy(g: Game, w: Ware): boolean {
  if (!payDust(g, w.cost)) return false;
  if (w.id) g.flags[w.id] = 1;
  if (w.item) { g.addItem({ ...w.item }); if (w.item.unique) g.found.add(w.item.unique); } else if (w.mod) g.mods.add(w.mod); else g.gain(w.mats!, w.n!);
  return true;
}
