// 鍛冶・穢れ・売り買い。狙って作れる基本の道具と、野でしか得られない細工を分ける。
import type { Game } from './game';
import type { Item, ItemKind, Mat, Mats, StatKey } from './types';
import { Rng } from '../core/rng';
import { AFFIXES, BASES, BY_KIND, makeItem, pattern, affixBounds, suitable, rollValue, workedPlain } from './gear';
import { UNIQUES, UNIQUE_IDS } from './uniques';
import { traced, traceOf, TRACES } from './heirlooms';
import { regionOf } from './rewards';
import { TAINT_LIMIT, TAINTS, wornTaints } from './taints';
import { fitsWish, leads, type Wish } from './leads';
import { compatible, rollVirtues, virtuesFor, type Virtue } from './properties';
import { afford, pay } from './base';

/** 選べる効果の束。作る時は、選んだ束から優先して数値を二つ付ける。 */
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
  { id: 'journey', name: '旅支度', keys: ['move', 'luck'] },
];
export const canAim = (a: Aim, kind: ItemKind): boolean => AFFIXES.filter((x) => a.keys.includes(x.key) && x.kinds.includes(kind)).length > 0;

const tier = (g: Game): number => 1 + g.level * 0.09;
const c = (o: Partial<Mats>, k: number): Partial<Mats> => Object.fromEntries(Object.entries(o).map(([m, n]) => [m, Math.ceil((n as number) * k)])) as Partial<Mats>;
export const forgeCost = (g: Game): Partial<Mats> => c({ iron: 4, dust: 14 }, tier(g));
export const temperCost = (g: Game, it: Item): Partial<Mats> => c({ iron: 1 + it.rank, dust: 5 + it.rank * 5 }, tier(g) * (0.5 + Math.min(1.5, (g.level - it.level) * 0.12)));
export const changeCost = (g: Game, it: Item): Partial<Mats> => c({ dust: 5 }, tier(g) * (1 + (it.forged ?? 0) * 0.35));
export const uniqueCost = (g: Game): Partial<Mats> => c({ iron: 26, dust: 70 }, tier(g));

const spend = (g: Game, cost: Partial<Mats>): boolean => { if (!afford(g.store, cost)) return false; pay(g.store, cost); return true; };

// 鍛冶屋が手元で打てる細工を先に決め、その細工と相性の良い仕上げを選んでもらう。
// 同じ仕上げを得意とする細工が複数ある。表の先頭しか作れない場合をなくす。
export interface Order { gift: Virtue; aims: readonly Aim[] }
export function orders(base: string): Order[] {
  const b = BASES[base];
  if (!b) return [];
  const gifts = virtuesFor(b.kind, undefined, b.fam).filter(v => !v.foundOnly);
  const out = gifts.map(gift => ({gift, aims: [] as Aim[]}));
  for (const a of AIMS) if (a.keys.some(k => AFFIXES.some(d => d.key === k && suitable(d, base)))) {
    const matches = out.filter(o => o.gift.aims.includes(a.id));
    if (matches.length) for (const o of matches) o.aims.push(a);
    else out[0]?.aims.push(a);
  }
  return out.filter(o => o.aims.length);
}
export function smithGift(base: string, aim: string): Virtue {
  const options = orders(base);
  return (options.find(o => o.aims.some(a => a.id === aim)) ?? options[0]).gift;
}
export function forge(g: Game, base: string, aimId: string, make?: number, giftId?: string): Item | null {
  const aim = AIMS.find(a => a.id === aimId), b = BASES[base];
  if (make !== undefined && (!b?.fam || !Number.isInteger(make) || !b.names[make])) return null;
  const order = orders(base).find(o => (giftId === undefined || o.gift.id === giftId) && !!aim && o.aims.includes(aim));
  if (!order || !aim || !spend(g, forgeCost(g))) return null;
  const it = makeItem(g.rng, { level: g.level, base, kind: b.kind, make, rank: 1, source: 'smith' });
  const pool = AFFIXES.filter((a) => aim.keys.includes(a.key) && suitable(a, base));
  const got: [StatKey, number][] = [];
  while (pool.length && got.length < 2) { const a = pool.splice(g.rng.int(0, pool.length - 1), 1)[0]; got.push([a.key, rollValue(g.rng, a, g.level)]); }
  it.affixes = [...got, ...it.affixes.filter((x) => !got.some((q) => q[0] === x[0]))].slice(0, it.affixes.length);
  it.virtues = [order.gift.id];
  g.addItem(it); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 2 });
  return it;
}
// 序盤に拾った品の当たり外れは残す。平均の比で伸ばすと、体力などは同じ段階の上限を大幅に超える。
function raiseStat(k: StatKey, v: number, from: number, to: number): number {
  const d = AFFIXES.find(a => a.key === k);
  if (!d) return v;
  const [lo, hi] = affixBounds(d, from), [low, high] = affixBounds(d, to);
  // 数値を毎回丸めると、小刻みに鍛えた時に端数が消える。範囲内での位置を一定の精度に保つ。
  const part = hi > lo ? Math.round((v - lo) / (hi - lo) * 1e9) / 1e9 : 0.5;
  return Math.max(v, low + (high - low) * Math.max(0, Math.min(1, part)));
}

/** 完成後の見本。実物の細工と穢れ、元の型を保ち、抽選も支払いもしない。 */
export function tempered(it: Item, level: number): Item {
  if (level <= it.level) return it;
  const affixes: Item['affixes'] = it.unique ? pattern(it.unique, level).affixes :
    it.affixes.map(([key, n]) => [key, raiseStat(key, n, it.level, level)]);
  return { ...it, affixes, level, tempered: true };
}

export function temper(g: Game, it: Item): boolean {
  if (it.level >= g.level || !spend(g, temperCost(g, it))) return false;
  Object.assign(it, tempered(it, g.level));
  g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 1 });
  return true;
}
/** 細工入りの並だけが、数値の一枠を二つ目の細工に回せる。現物を探す余地を残す。 */
export const affixRoom = (it: Item, level = it.level): number => it.unique ? 0 :
  Math.max(0, (level > 22 ? 5 : 4) - it.affixes.length - Number(workedPlain(it) && it.virtues.length > 1));
export const openWork = (it: Item): boolean => workedPlain(it) && it.virtues.length === 1 && affixRoom(it) > 0;

export function inlays(it: Item): Virtue[] {
  if (!openWork(it)) return [];
  return orders(it.base).map(o => o.gift).filter(v => compatible(v.id, it.virtues));
}
/** 手持ちの並から目当ての組に届く最後の一手。完成前に地面や袋で二つ揃った扱いにはしない。 */
export function wishInlay(it: Item, wish: Wish | null): Virtue | undefined {
  if (!wish?.pair || !openWork(it)) return;
  const first = it.virtues[0];
  if (first !== wish.id && first !== wish.pair) return;
  if (!fitsWish(it, { ...wish, id: first, pair: undefined })) return;
  const add = first === wish.id ? wish.pair : wish.id;
  return inlays(it).find(v => v.id === add);
}

export function inlay(g: Game, it: Item, id: string): boolean {
  if (!g.items.includes(it) && !Object.values(g.gear).includes(it)) return false;
  if (!inlays(it).some(v => v.id === id) || !spend(g, forgeCost(g))) return false;
  it.virtues.push(id); it.seen = true;
  it.forged = (it.forged ?? 0) + 1;
  g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 2 });
  return true;
}

/** 選んだ束から実際に入るものだけを示す。埋まった束を選んで関係のない効果が付くのを防ぐ。 */
export function choices(it: Item, i: number | null, aim: Aim) {
  if (it.unique || (i === null ? affixRoom(it) === 0 : !it.affixes[i] || it.reworked != null && it.reworked !== i)) return [];
  return AFFIXES.filter(a => aim.keys.includes(a.key) && suitable(a, it.base) && !it.affixes.some((q, j) => j !== i && q[0] === a.key));
}
/** 同じ種類をもう一度打てるか。現物だけで得た自然回復などを、選択後に失うことを先に知らせる。 */
export function canRefit(it: Item, i: number): boolean {
  if (!it.affixes[i]) return false;
  const key = it.affixes[i][0];
  return AIMS.some(aim => aim.keys.includes(key) && choices(it, i, aim).some(a => a.key === key));
}

function rework(g: Game, it: Item, i: number | null, aimId: string): boolean {
  const aim = AIMS.find(a => a.id === aimId);
  if (!aim) return false;
  const pool = choices(it, i, aim);
  if (!pool.length || !spend(g, changeCost(g, it))) return false;
  const a = g.rng.pick(pool), pair: [StatKey, number] = [a.key, rollValue(g.rng, a, it.level)];
  if (i === null) it.affixes.push(pair);
  else { it.reworked = i; it.affixes[i] = pair; }
  it.forged = (it.forged ?? 0) + 1;
  g.refresh(); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 1 });
  return true;
}
export const change = (g: Game, it: Item, i: number, aim: string): boolean => rework(g, it, i, aim);
export const engrave = (g: Game, it: Item, aim: string): boolean => rework(g, it, null, aim);

/** 原物を落とさなくても、持ち主の記録か、持っていた主の討伐から形が分かる。 */
export const canCommission = (g: Game, id: string): boolean => traced(g, id) && UNIQUES[id].from <= g.level;
export const commissions = (g: Game): string[] => UNIQUE_IDS.filter((id) => canCommission(g, id));
/**
 * 作れる前の型も残す。初めの土地ではどの手にも一つ手掛かりを出せる。
 * 遠い土地の名や主の遺品は、そこまで行った者だけに明かす。
 */
export function orderBook(g: Game) {
  const known = UNIQUE_IDS.filter(id => traced(g, id));
  const wants = TRACES.filter(t => !traced(g, t.id) &&
    (g.flags[`seen:${t.place}`] || (UNIQUES[t.id].kind === 'weapon' && regionOf(t.place) === 'field')));
  const hand = g.family();
  const score = (id: string) => Number(BASES[UNIQUES[id].base].fam === hand);
  const byHand = (a: string, b: string) => score(b) - score(a) || UNIQUES[a].from - UNIQUES[b].from;
  const ready = (id: string) => Number(g.level >= UNIQUES[id].from);
  known.sort((a, b) => ready(b) - ready(a) || byHand(a, b));
  return { known, wanted: wants.map(t => t.id).sort(byHand) };
}
export function commission(g: Game, id: string): Item | null {
  if (!canCommission(g, id) || !spend(g, uniqueCost(g))) return null;
  const it = makeItem(g.rng, { level: g.level, unique: id, source: 'smith' });
  g.found.add(id); g.addItem(it); g.fx({ k: 'forge', x: g.hero.x, y: g.hero.y, n: 3 });
  return it;
}
/** 穢れを装備に宿す。一つの装備に一つ。前の穢れは戻ってくる。 */
export function bind(g: Game, it: Item, taint: string): boolean {
  const i = g.taints.indexOf(taint);
  if (i < 0 || !TAINTS[taint] || it.taint === taint) return false;
  if (Object.values(g.gear).includes(it) && wornTaints(g.gear, taint) >= TAINT_LIMIT) return false;
  g.taints.splice(i, 1); if (it.taint) g.taints.push(it.taint);
  it.taint = taint; g.refresh(); g.fx({ k: 'bind', x: g.hero.x, y: g.hero.y, text: taint });
  return true;
}
export function unbind(g: Game, it: Item): void { if (it.taint) { g.taints.push(it.taint); delete it.taint; g.refresh(); } }

/** 売り買い。人の残る場所ごとに、品ぞろえは日で変わる（同じ日には同じ物）。残滓で払う。 */
export interface Ware { id: string; item?: Item; mats?: Mat; n?: number; cost: number }
export const STALLS: Record<string, { name: string; land: string; stock: readonly string[] }> = {
  market: { name: '橋の市', land: 'field', stock: ['sword', 'spear', 'mail', 'bow'] },
  stilts: { name: '高床の船着き場', land: 'marsh', stock: ['bow', 'rite', 'leather', 'spear'] },
  mine: { name: '坑口の荷車', land: 'high', stock: ['great', 'mace', 'helm', 'gauntlets'] },
  ward: { name: '石壁の小窓', land: 'city', stock: ['rite', 'sword', 'robe', 'charm'] },
};
const turn = (g: Game): number => Math.floor(g.day / 2);
export const restockDay = (g: Game): number => (turn(g) + 1) * 2;

/** 残滓を集めて戻った時に品が変わらないよう、最初に見た時の強さを控える。
 * レベルによって使う乱数の数まで変わる。開き直しただけでは更新しない。 */
export function visitStall(g: Game, shop: string): void {
  if (g.flags['stock:' + shop] === turn(g) + 1) return;
  g.flags['stock:' + shop] = turn(g) + 1;
  g.flags['price:' + shop] = g.zoneLevel();
}

/** 店先の一品と一緒に使える物があれば、時々その隣で扱う。
 * 同じ部位を替える必要がある物や、野の細工は選ばない。 */
function companion(rng: Rng, first: Item) {
  const wants = leads(first).filter(l => l.from && !l.together).map(l => l.id);
  if (!wants.length || !rng.chance(0.5)) return;
  const offers = Object.keys(BASES).flatMap(base => {
    const { kind, fam } = BASES[base];
    if (first.kind === kind) return [];
    return virtuesFor(kind, undefined, fam)
      .filter(v => !v.foundOnly && wants.includes(v.id)).map(v => ({ base, gift: v.id }));
  });
  return offers.length ? rng.pick(offers) : undefined;
}

export function wares(g: Game, shop: string): Ware[] {
  const half = turn(g), rng = new Rng((g.seed ^ (half * 7919) ^ (shop.charCodeAt(0) * 65537 + shop.charCodeAt(1) * 257)) >>> 0);
  const stall = STALLS[shop], lv = g.flags['stock:' + shop] === half + 1 ? g.flags['price:' + shop] : g.zoneLevel();
  const out: Ware[] = [];
  function put(i: number, item: Item, cost: number): void {
    const id = `sold:${shop}:${half}:${i}`;
    if (!g.flags[id]) out.push({ id, item, cost });
  }
  // 売れた物も含めて四品を揃える。武器は一、二本。防具と飾りは別々の部位にする。
  const stock: Item[] = [], used: string[] = [];
  const kinds = Object.keys(BY_KIND) as ItemKind[];
  for (let i = 0; i < 4; i++) {
    const pair = i === 1 ? companion(rng, stock[0]) : undefined;
    let base = i === 0 && stall ? rng.pick(stall.stock) : pair?.base;
    if (!base) {
      const weapons = stock.filter(s => s.kind === 'weapon').length;
      const kind = i === 3 && !weapons ? 'weapon'
        : rng.pick(kinds.filter(k => k === 'weapon' ? weapons < 2 : !stock.some(s => s.kind === k)));
      base = rng.pick(BY_KIND[kind].filter(b => !stock.some(s => s.base === b)));
    }
    const it = makeItem(rng, { base, level: lv, source: 'shop', rank: 1 });
    if (pair) it.virtues = [pair.gift];
    else if (used.includes(it.virtues[0])) it.virtues = rollVirtues(rng, it.kind, BASES[base].fam, 1, undefined, true, used);
    stock.push(it); used.push(...it.virtues);
    put(i, it, Math.round(7 * (1 + lv * 0.07)));
  }
  const pool = UNIQUE_IDS.filter(id => !UNIQUES[id].boss && UNIQUES[id].from <= Math.max(6, lv));
  const local = stall ? pool.filter(id => regionOf(traceOf[id].place) === stall.land) : [];
  const u = rng.pick(local.length && rng.chance(0.65) ? local : pool);
  put(4, makeItem(rng, { level: lv, source: 'shop', unique: u }), Math.round(46 * (1 + lv * 0.05)));
  for (const [k, n] of [['iron', 6], ['stone', 16], ['wood', 20]] as const) out.push({ id: '', mats: k, n, cost: 5 });
  return out;
}
export const purse = (g: Game): number => g.bag.dust + g.store.dust;
export function payDust(g: Game, n: number): boolean { if (purse(g) < n) return false; const b = Math.min(g.bag.dust, n); g.bag.dust -= b; g.store.dust -= n - b; return true; }
export function buy(g: Game, w: Ware): boolean {
  if (w.id && g.flags[w.id] || !payDust(g, w.cost)) return false;
  if (w.id) g.flags[w.id] = 1;
  if (w.item) { g.addItem({ ...w.item }); if (w.item.unique) g.found.add(w.item.unique); } else g.gain(w.mats!, w.n!);
  return true;
}
