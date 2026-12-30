// 支度は持ち物の番号、技の並び、振った点だけを覚える。数値・細工・穢れは常に現物から読む。
import type { Game } from './game';
import type { Item, SlotName } from './types';
import { familyOf, slotFor, SLOTS } from './gear';
import { knows, skillSlots, skillsWith } from './learn';
import { SKILLS } from './skills';
import { WEAPONS } from './weapons';
import { missingPoints, pointTotal, TALENTS } from './talents';

export const OUTFIT_COUNT = 6;
export const TITLE_LENGTH = 14;
export interface Outfit {
  name: string;
  slots: Partial<Record<SlotName, number>>;
  skills: (string | null)[];
  talents: Record<string, number>;
}

const indexOk = (i: number) => Number.isInteger(i) && i >= 0 && i < OUTFIT_COUNT;
const clean = (name: string) => name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);

function catalog(g: Game): Map<number, Item> | null {
  if (!Number.isSafeInteger(g.itemSeq) || g.itemSeq<1) return null;
  const all = new Map<number, Item>();
  for (const it of [...Object.values(g.gear), ...g.items]) {
    if (!it || !Number.isSafeInteger(it.id) || it.id<1 || it.id>=g.itemSeq || all.has(it.id)) return null;
    all.set(it.id,it);
  }
  return all;
}

function valid(g: Game, kit: Outfit, items: Map<number, Item>): boolean {
  if (!record(kit) || typeof kit.name !== 'string' || !kit.name || clean(kit.name) !== kit.name ||
      Array.from(kit.name).length > TITLE_LENGTH || !record(kit.slots) || !record(kit.talents) || !Array.isArray(kit.skills)) return false;
  const weapon = items.get(kit.slots.weapon ?? 0);
  if (!weapon || weapon.kind!=='weapon' || kit.skills.length < 2 || kit.skills.length > skillSlots(g.level)) return false;
  const used = new Set<number>();
  for (const [key,id] of Object.entries(kit.slots)) {
    const slot = SLOTS.find(s => s.slot === key);
    if (!slot || used.has(id) || items.get(id)?.kind !== slot.kind) return false;
    used.add(id);
  }
  const fam = familyOf(weapon);
  for (const [i,id] of kit.skills.entries()) {
    if (id === null) continue;
    if (typeof id !== 'string' || !Object.hasOwn(SKILLS,id) || kit.skills.indexOf(id)!==i || !knows(g,id)) return false;
    if (SKILLS[id].fam in WEAPONS && SKILLS[id].fam !== fam) return false;
  }
  let left = pointTotal(g);
  for (const [id,n] of Object.entries(kit.talents)) {
    if (!Object.hasOwn(TALENTS,id) || !Number.isSafeInteger(n) || n<1 || n>TALENTS[id].max ||
        missingPoints(kit.talents,TALENTS[id])) return false;
    left -= n;
  }
  return left >= 0;
}

/** 手動の「保護」とは別に持つ。最後の一組を消した時だけ、分解を許す。 */
function indexOutfits(g: Game): void {
  g.reserved.clear();
  for (const saved of g.outfits) if (saved) for (const id of Object.values(saved.slots)) g.reserved.add(id);
}

export function restoreOutfits(g: Game): boolean {
  if (!Array.isArray(g.outfits) || g.outfits.length > OUTFIT_COUNT) return false;
  if (g.outfits.some(kit => kit !== null)) {
    const items = catalog(g);
    if (!items || g.outfits.some(kit => kit !== null && !valid(g,kit,items))) return false;
  }
  indexOutfits(g);
  return true;
}

function outfitName(name: string, i: number): string {
  return Array.from(clean(name)).slice(0,TITLE_LENGTH).join('').trim() || `支度 ${i+1}`;
}

export function renameOutfit(g: Game, i: number, title: string): boolean {
  const saved = g.outfits[i];
  if (!indexOk(i) || !saved) return false;
  saved.name = outfitName(title,i);
  return true;
}

export function recordOutfit(g: Game, i: number, title: string): boolean {
  if (!indexOk(i)) return false;
  const items = catalog(g);
  if (!items) return false;
  const saved: Outfit = {
    slots: {}, name: outfitName(title,i),
    skills: g.skillBar.slice(0,skillSlots(g.level)).map(s => s?.id ?? null),
    talents: Object.fromEntries(Object.entries(g.talents).filter(([,n]) => n>0)),
  };
  for (const {slot} of SLOTS) {
    const it = g.gear[slot];
    if (it) saved.slots[slot] = it.id;
  }
  if (!valid(g,saved,items)) return false;
  while (g.outfits.length <= i) g.outfits.push(null);
  g.outfits[i] = saved;
  indexOutfits(g);
  return true;
}

export function forgetOutfit(g: Game, i: number): void {
  if (!indexOk(i) || !g.outfits[i]) return;
  g.outfits[i] = null;
  indexOutfits(g);
}

export function reservations(g: Game, it: Item): string[] {
  if (!g.reserved.has(it.id)) return [];
  return g.outfits.flatMap(q => q && Object.values(q.slots).includes(it.id) ? [q.name] : []);
}

export interface Change {
  gear: Game['gear'];
  skills: Game['skillBar'];
  talents: Game['talents'];
  points: number;
  wearing: boolean;
  trained: boolean;
}

/** 空き部位は現在のものを使う。片手分だけ残した指輪が逆の指に移っていれば交換する。 */
export function fitOutfit(g: Game, i: number, abilities = true): Change | null {
  const saved = g.outfits[i];
  if (!indexOk(i) || !saved) return null;
  const items = catalog(g);
  if (!items || !valid(g,saved,items)) return null;
  const gear = { ...g.gear };
  for (const {slot} of SLOTS) {
    const id = saved.slots[slot];
    if (id !== undefined) gear[slot] = items.get(id)!;
  }
  if (gear.ring1 && gear.ring1 === gear.ring2) {
    const missing = saved.slots.ring1 ? 'ring2' : 'ring1';
    const extra = g.gear[missing==='ring1'?'ring2':'ring1'];
    if (extra) gear[missing] = extra; else delete gear[missing];
  }
  // 後で開いた技の欄は、共通の力と今回も使える技だけを残す。
  const fam = familyOf(gear.weapon);
  const skills = g.skillBar.map((slot,n) => {
    if (n<saved.skills.length) return saved.skills[n] ? { id:saved.skills[n] } : null;
    if (!slot || saved.skills.includes(slot.id)) return null;
    const kind = SKILLS[slot.id].fam;
    return kind in WEAPONS && kind !== fam ? null : slot;
  });
  const talents = { ...(abilities ? saved.talents : g.talents) };
  const points = pointTotal(g)-Object.values(talents).reduce((sum,n)=>sum+n,0);
  const wearing = SLOTS.every(s => gear[s.slot]===g.gear[s.slot]) && skills.every((s,n) => s?.id===g.skillBar[n]?.id);
  const trained = points===g.points && Object.keys(talents).every(id => talents[id]===(g.talents[id]??0));
  return { gear, skills, talents, points, wearing, trained };
}

/** 二品を同時に試す。支度には記録せず、元の品が左右どちらかにあればその指は動かさない。
 * 指を指定できるのは袋から出す最初の指輪。二つを同時に着ける時は反対の手も使う。 */
export function fitPair(g: Game, a: Item, b: Item, hand?: 'ring1' | 'ring2') {
  if (a === b || a.id === b.id || a.kind === b.kind && a.kind !== 'ring') return null;
  const gear = { ...g.gear };
  const worn = Object.values(gear);
  if (![a,b].every(q => worn.includes(q) || g.items.includes(q))) return null;
  const places = new Map<Item, SlotName>();
  for (const q of [a,b]) if (worn.includes(q)) places.set(q,slotFor(gear,q));
  const other = (slot:SlotName) => slot === 'ring1' ? 'ring2' : 'ring1';
  let choose: 'ring1' | 'ring2' | undefined;
  for (const q of [a,b]) {
    if (places.has(q)) continue;
    let slot = slotFor(gear,q);
    if (q.kind === 'ring') {
      const used = places.get(q === a ? b : a);
      if (used === 'ring1' || used === 'ring2') slot = other(used);
      else {
        choose = hand ?? (slot === 'ring1' ? 'ring1' : 'ring2');
        slot = choose;
      }
    }
    places.set(q,slot);
    gear[slot] = q;
  }
  const changed = SLOTS.filter(({slot}) => g.gear[slot] !== gear[slot]).map(s=>s.slot);
  return { gear, skills: skillsWith(g,familyOf(gear.weapon)), changed, places, choose };
}
