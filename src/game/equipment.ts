// 身に着けた物と荷。同じ種類でも、別々に受け渡せる一品として扱う。
import type { Game } from './game';
import type { Drop, GearSlot, Resident, Resource, Kit, Settlement } from './types';
import { armsOf } from './arms';
import { RELICS, type RelicId } from '../world/specials';
import { GEAR, carryMax, load, relicName, trimGifts } from './expedition';

export const slots = {
  sword: '利き手', shield: '反対の手', head: '頭', armor: '胴',
  feet: '足', back: '背中', belt: '腰', charm: '装飾品',
};
export type Slot = keyof typeof slots;
// 荷は重さの整数で数える（自分で並べ替える手間を省く）。身に着けた分は数えない。
export const weights: Record<Resource, number> = { iron: 2, stone: 2, wood: 2, food: 1, herb: 1 };
export const qualities = ['粗悪', '普通', '上質', '傑作'] as const;

interface Definition {
  slot: Slot | null;
  name: string;
  material: string;
  weight: number;
  level?: number;
  capacity?: number;
}
const goods = {
  bow: ['sword', '狩り弓', '木', 3],
  arrow: [null, '矢', '木', 1],
  stick: ['sword', '棒', '木', 2],
  spear: ['sword', '見張りの槍', '鉄', 6],
  tool: ['sword', '仕事道具', '鉄', 3],
  shield: ['shield', '丸盾', '木', 4],
  clothes: ['armor', '普段着', '麻', 2],
  cap: ['head', '頭巾', '麻', 1],
  boots: ['feet', '革靴', '革', 2],
  belt: ['belt', '道具帯', '革', 1],
  charm: ['charm', '聖印', '銀', 1],
  cloth: ['back', '粗末な布袋', '麻', 1, 20],
  hide: ['back', '狩人の背嚢', '革', 3, 30],
  crate: ['back', '行商人の背負い箱', '木', 6, 40],
} as const;
type Kind = keyof typeof goods;
export type Item = {
  type: Kind | GearSlot | RelicId;
  tier?: number;
  quality?: typeof qualities[number];
  chapel?: boolean;
  maker?: string;
  former?: string;
};
// 持ち方は武器の種類で決まる。個々の品やセーブには記録しない。
const weaponHands: Partial<Record<Item['type'], 1 | 2>> = {
  sword: 1, knightsword: 1, stick: 1, spear: 1, tool: 1,
  bow: 2, headsman: 2,
};

export function handsRequired(item: Item): 1 | 2 | undefined {
  return weaponHands[item.type];
}

export function gripLabel(item: Item): string {
  const hands = handsRequired(item);
  return hands === 2 ? '両手' : hands === 1 ? '片手' : '';
}

// 反対の手の選択は保持し、片手武器に戻したらそのまま使えるようにする。
export function activeOffhand(g: Game): 'shield' | 'torch' | 'both' {
  const outfit = g.resident(g.heroRid)?.outfit;
  const weapon = outfit ? outfit.worn.sword?.type : g.body.equip?.sword;
  return weapon && weaponHands[weapon] === 2 ? 'both' : g.body.offhand;
}

export interface Outfit {
  worn: Partial<Record<Slot, Item>>;
  pack: Item[];
}

export function definition(i: Item): Definition {
  if (i.tier && (i.type === 'sword' || i.type === 'armor' || i.type === 'shield')) {
    const slot = i.type;
    const name = i.chapel ? (slot === 'sword' ? '聖堂の剣' : '聖堂の鎧') : GEAR[slot][i.tier].name;
    return { slot, name, material: i.tier > 1 ? '鋼' : '鉄', weight: { sword: 5, armor: 10, shield: 6 }[slot], level: i.tier };
  }
  if (i.type in RELICS) {
    const { slot, name } = RELICS[i.type as RelicId];
    return { slot, name, material: i.type === 'ribshield' ? '骨' : '鋼', weight: slot === 'armor' ? 10 : 8 };
  }
  const [slot, name, material, weight, capacity] = goods[i.type as Kind];
  return { slot, name, material, weight, capacity };
}

export function nameOf(g: Game, item: Item): string {
  return item.type in RELICS ? relicName(g, item.type as RelicId) : definition(item).name;
}

export function contentsHeading(back?: Item): string {
  if (!back) return 'ポケット';
  switch (back.type) {
    case 'cloth': return '布袋の中';
    case 'hide': return '背嚢の中';
    case 'crate': return '背負い箱の中';
    default: return definition(back).name + 'の中';
  }
}

export function details(i: Item): string {
  const d = definition(i);
  const effect = i.type === 'bow' ? '左長押しで引き、印が明るくなったら離す。右で中断。'
    : i.type in RELICS ? RELICS[i.type as RelicId].desc : d.level ? GEAR[d.slot as GearSlot][d.level].desc : '';
  return [gripLabel(i), d.material, i.quality ?? '普通', '重さ ' + d.weight, d.capacity && '容量 ' + d.capacity, i.type === 'hide' && '狩りに使う革の背負い袋',
    i.former && i.former + 'の遺品', i.maker && i.maker + 'の作', effect].filter(Boolean).join('・');
}

function bagFor(r: Resident): 'cloth' | 'hide' | 'crate' {
  return r.job === 'peddler' ? 'crate' : r.job === 'hunter' ? 'hide' : 'cloth';
}

export function capacity(r?: Resident): number {
  if (!r) return 20;
  if (!r.outfit) return goods[bagFor(r)][4];
  const bag = r.outfit.worn.back;
  return bag ? definition(bag).capacity! : 10;
}

export function packedWeight(r?: Resident): number {
  return r?.outfit?.pack.reduce((n, i) => n + definition(i).weight, 0) ?? 0;
}

// 着替えるまでは務めの道具と武具の段だけで表し、遠い集落の全員分を保存しない。
function initial(g: Game, r: Resident): Outfit {
  const knight = r.job === 'knight' ? g.npcs.find(n => n.rid === r.id) : undefined;
  const kit: Kit | undefined = g.body.rid === r.id ? g.body : r.kit;
  const gear = knight?.gear ?? kit?.gear;
  const worn: Outfit['worn'] = {
    sword: { type: armsOf(r.job, r.age).kind as Kind }, armor: { type: 'clothes' },
    shield: { type: 'shield' }, back: { type: bagFor(r) },
  };
  if (r.job === 'hunter') worn.feet = { type: 'boots' };
  if (r.job === 'priest') worn.charm = { type: 'charm' };
  if (r.job === 'blacksmith') worn.belt = { type: 'belt' };
  if (r.job === 'gravekeeper') worn.head = { type: 'cap' };
  const pack: Item[] = [];
  if (r.job === 'hunter' && r.age >= 15) pack.push({ type: 'bow' }, ...arrows());
  for (const slot of ['sword', 'armor', 'shield'] as const) {
    const tier = gear?.[slot];
    if (tier) {
      const chapel = slot !== 'shield' && tier === 1 && (r.oathGear?.[slot] != null || (!!knight && !r.oathGear));
      worn[slot] = { type: slot, tier, chapel: chapel || undefined };
    }
    const id = kit?.equip[slot];
    if (id) {
      pack.push(worn[slot]!);
      worn[slot] = { type: id };
    }
  }
  for (const id of kit?.relics ?? []) if (kit?.equip[RELICS[id].slot] !== id) pack.push({ type: id });
  return { worn, pack };
}

export function outfit(g: Game, r: Resident): Outfit {
  return r.outfit ?? initial(g, r);
}

export function bareBack(g: Game): boolean {
  const o = g.resident(g.heroRid)?.outfit;
  return !!o && !o.worn.back;
}

export function own(g: Game): Outfit {
  const r = g.resident(g.heroRid)!;
  return r.outfit ??= initial(g, r);
}

// 戦闘と鍛冶が参照する武具の段を、持ち替えと同時に更新する。
function refresh(g: Game, o: Outfit): void {
  const k = g.body;
  if (o.worn.sword?.type !== 'bow') g.bowAim = null;
  k.relics = [];
  for (const item of [...Object.values(o.worn), ...o.pack]) {
    if (item.type in RELICS) k.relics.push(item.type as RelicId);
  }
  for (const slot of ['sword', 'armor', 'shield'] as const) {
    const item = o.worn[slot];
    k.gear[slot] = item?.tier ?? 0;
    k.equip[slot] = item && item.type in RELICS ? item.type as RelicId : null;
  }
  if (!o.worn.shield) k.offhand = 'torch';
  k.blocking = false;
  k.parryT = k.parryBuf = k.comboGapT = 0;
  k.comboQ = false;
}

export function ground(g: Game, x: number, y: number, items: Item[]): void {
  if (!items.length) return;
  const here = g.drops.find(d => d.items && !d.bag && d.x === x && d.y === y);
  if (here) here.items!.push(...items);
  else g.drops.push({ id: g.id(), x, y, load: {}, items });
}

export function busy(g: Game): boolean {
  const k = g.body;
  return k.dead || !!k.down || !!k.channel || k.action !== 'none' || k.inside != null || !!g.resting;
}

export function hasBow(g: Game): boolean {
  return g.resident(g.heroRid)?.outfit?.worn.sword?.type === 'bow';
}

export function spare(o?: Outfit): Item | undefined {
  return o?.pack.find(i => definition(i).slot === 'sword');
}

export function readyWeapon(g: Game, item: Item): string {
  const o = own(g), i = o.pack.indexOf(item);
  if (i < 0 || definition(item).slot !== 'sword') return '予備の武器を選ぼう。';
  o.pack.splice(i, 1);
  o.pack.unshift(item);
  return nameOf(g, item) + 'を予備にした。X で持ち替える。';
}

export function quickSwap(g: Game): void {
  if (busy(g)) return;
  const item = spare(g.resident(g.heroRid)?.outfit);
  if (!item) { g.toasts.push('予備の武器がない。自分の集落の倉庫か聖堂で弓を作れる。'); return; }
  const msg = switchItem(g, item, 'wear');
  if (own(g).worn.sword !== item) g.toasts.push(msg);
  else g.play('torch_swap');
}

export const ARROW_BATCH = 5;
export const BOW_WOOD = 3;

function arrows(): Item[] {
  return Array.from({ length: ARROW_BATCH }, () => ({ type: 'arrow' }));
}

export function arrowCount(items?: Item[]): number {
  return items?.reduce((n, i) => n + Number(i.type === 'arrow'), 0) ?? 0;
}

// 野で使う矢は個人の荷。見張り台の備蓄は減らさない。
export function makeArchery(g: Game, s: Settlement, bow: boolean): string {
  if (s.id !== g.homeSid || s.fallen || busy(g)) return '今は作れない。';
  const cost = bow ? BOW_WOOD : 1;
  if (s.stock.wood < cost) return '木材が足りない。';
  const items: Item[] = bow ? [{ type: 'bow' }] : arrows();
  if (load(g) + items.reduce((n, i) => n + definition(i).weight, 0) > carryMax(g)) return '荷が重すぎる。先に荷を減らそう。';
  const o = own(g);
  s.stock.wood -= cost;
  o.pack.push(...items);
  if (!bow) return '矢を' + ARROW_BATCH + '本作った。';
  return spare(o) === items[0] ? '狩り弓を作った。X で持ち替える。矢も用意しよう。' : '狩り弓を作った。I で装備を選ぼう。';
}

export function moveArrows(g: Game, drop?: Drop): string {
  if (busy(g)) return '手が離せない。';
  const o = own(g);
  if (drop) {
    let n = 0;
    for (const i of [...(drop.items ?? [])]) if (i.type === 'arrow' && pickItem(g, drop, i)) n++;
    return n ? '矢を' + n + '本拾った。' : 'これ以上は持てない。';
  }
  const items = o.pack.filter(i => i.type === 'arrow');
  o.pack = o.pack.filter(i => i.type !== 'arrow');
  ground(g, g.body.x, g.body.y, items);
  return '矢を' + items.length + '本置いた。';
}

export function switchItem(g: Game, selection: Item | Slot, action: 'wear' | 'remove' | 'drop'): string {
  if (busy(g)) return '手が離せない。';
  const o = own(g);
  const item = typeof selection === 'string' ? o.worn[selection] : selection;
  if (!item) return '持っていない。';
  const d = definition(item), slot = d.slot;
  if (!slot) return '矢は弓で射る時に使う。';
  const old = o.worn[slot], index = o.pack.indexOf(item);
  if (index < 0 && old !== item) return '持っていない。';
  if (action === 'wear' && index < 0) return 'すでに身に着けている。';
  if (action === 'remove' && old !== item) return '身に着けていない。';
  if (action === 'drop' && item.chapel) return '聖堂から授かった物は手放せない。';
  if (action === 'drop' && old === item && slot === 'back') {
    const bound = o.pack.reduce((n, i) => n + (i.chapel ? definition(i).weight : 0), 0);
    if (bound > carryMax(g) - d.capacity! + 10) return '聖堂の武具を身に着けてから下ろそう。';
    dropBag(g);
    return '荷物ごと下ろした。';
  }
  const wearing = action === 'wear';
  const limit = carryMax(g) + (slot === 'back' && (wearing || old === item)
    ? (wearing ? d.capacity! : 10) - (old ? definition(old).capacity! : 10) : 0);
  const next = load(g) - (index >= 0 ? d.weight : 0) + (wearing && old ? definition(old).weight : action === 'remove' ? d.weight : 0);
  if (action !== 'drop' && next > limit) return '重すぎる。先に荷を減らそう。';
  if (index >= 0) o.pack.splice(index, 1);
  if (wearing) {
    // 予備の武器の先頭を持ち替え先にする。保存しても順番は変わらない。
    if (old) o.pack.unshift(old);
    o.worn[slot] = item;
    if (slot === 'shield') g.body.offhand = 'shield';
  } else {
    if (old === item) delete o.worn[slot];
    if (action === 'remove') o.pack.push(item);
    else ground(g, g.body.x, g.body.y, [item]);
  }
  refresh(g, o);
  return nameOf(g, item) + (wearing ? 'を装備した。' : action === 'remove' ? 'を外した。' : 'を置いた。');
}

// 鍛冶・遺物の受け取り。満杯でも元の品を失わせない。
export function receive(g: Game, item: Item): boolean {
  const slot = definition(item).slot;
  if (!slot) return false;
  const o = own(g), old = o.worn[slot];
  if (old) {
    if (load(g) + definition(old).weight <= carryMax(g)) o.pack.unshift(old);
    else if (old.chapel) {
      ground(g, g.body.x, g.body.y, [item]);
      return false;
    } else {
      ground(g, g.body.x, g.body.y, [old]);
      g.toasts.push(nameOf(g, old) + 'を足元に置いた。');
    }
  }
  o.worn[slot] = item;
  refresh(g, o);
  return true;
}

export function returnLoan(r: Resident, kit: Kit): void {
  const o = r.outfit;
  if (!o) return;
  o.pack = o.pack.filter(i => !i.chapel);
  for (const slot of ['sword', 'armor'] as const) {
    if (o.worn[slot]?.chapel) delete o.worn[slot];
    kit.gear[slot] = o.worn[slot]?.tier ?? 0;
  }
}

export function takeLoan(g: Game, r: Resident): void {
  if (!r.outfit) return;
  for (const slot of ['sword', 'armor'] as const) if (r.oathGear?.[slot] != null) {
    receive(g, { type: slot, tier: 1, chapel: true });
  }
}

function dropBag(g: Game, at = { x: g.body.x, y: g.body.y }): void {
  const k = g.body, o = own(g);
  trimGifts(g);
  const items = o.pack.filter(i => !i.chapel);
  const bag = o.worn.back;
  if (bag || items.length || Object.values(k.carrying).some(Boolean)) {
    g.drops.push({ id: g.id(), x: at.x, y: at.y, load: k.carrying, gifts: k.gifts, bag, items });
  }
  delete o.worn.back;
  o.pack = o.pack.filter(i => i.chapel);
  k.carrying = {};
  k.gifts = undefined;
  refresh(g, o);
}

// 死者の身に着けた物は本人に紐づけたままにする。起き上がり、骨になっても同じ人をたどれる。
export function death(g: Game, r: Resident, at: { x: number; y: number }): void {
  const o = r.outfit ??= initial(g, r);
  if (r.id === g.heroRid) dropBag(g, at);
  else {
    const cargo = r.carrying;
    const items = o.pack.filter(i => !i.chapel);
    if (cargo || o.worn.back || items.length) {
      g.drops.push({ id: g.id(), x: at.x, y: at.y, load: cargo ? { [cargo.res]: cargo.amt } : {}, bag: o.worn.back, items });
    }
    r.carrying = null;
    delete o.worn.back;
  }
  o.pack = [];
}

// 弔った場所に、身に着けていた物を残す。家族として続けても自動では渡さない（運んで帰るか、後で足を運ぶかを選べるように）。
export function release(g: Game, r: Resident, at: { x: number; y: number }): void {
  if (!r.outfit || r.alive) return;
  const items = Object.values(r.outfit.worn).filter(i => !i.chapel);
  for (const i of items) i.former = r.name;
  ground(g, at.x, at.y, items);
  r.outfit = undefined;
  r.kit = undefined;
}

export function nearby(g: Game, d: Drop): boolean {
  return Math.hypot(d.x - g.body.x, d.y - g.body.y) < 22;
}

export function take(g: Game, d: Drop, item: Item): string {
  if (busy(g)) return '手が離せない。';
  if (!pickItem(g, d, item)) return 'これ以上は持てない。';
  g.play('pick_up', d.x, d.y);
  return nameOf(g, item) + 'を拾った。';
}

export function pickItem(g: Game, d: Drop, item: Item): boolean {
  if (!g.drops.includes(d) || !nearby(g, d)) return false;
  const o = own(g), bag = item === d.bag;
  const index = d.items?.indexOf(item) ?? -1;
  if (!bag && index < 0) return false;
  if (bag && !o.worn.back) {
    o.worn.back = item;
  } else {
    if (load(g) + definition(item).weight > carryMax(g)) return false;
    o.pack.push(item);
  }
  if (bag) delete d.bag;
  else d.items!.splice(index, 1);
  if (!d.bag && !d.items?.length && !Object.values(d.load).some(Boolean)) g.drops = g.drops.filter(x => x !== d);
  refresh(g, o);
  if (item.former) {
    const r = g.resident(g.heroRid)!;
    const text = item.former + 'の形見（' + nameOf(g, item) + '）を拾った。';
    if (!r.record.some(n => n.text === text)) g.note(r, text);
  }
  return true;
}

export function setDown(g: Game, res: Resource): void {
  const k = g.body, n = k.carrying[res];
  if (!n || busy(g)) return;
  trimGifts(g);
  const gifts = k.gifts?.filter(t => t.res === res);
  g.drops.push({ id: g.id(), x: k.x, y: k.y, load: { [res]: n }, gifts });
  delete k.carrying[res];
  k.gifts = k.gifts?.filter(t => t.res !== res);
  if (!k.gifts?.length) k.gifts = undefined;
}
