import * as Eq from './equipment';
// 第2段階：遠征・鉄・鍛冶場・浄化。第3段階で、運ぶ・届ける・儀式を足した。
//   - 主人公は廃村の瓦礫を漁って鉄を運び、自分の集落の柵の内側に入ると蓄えに納める。
//   - ほかの集落には、聖堂か倉庫で手渡しで納める。
//   - 倒れると運んでいた物をその場に落とす。拾いに戻れる。
//   - 浄化していない場所には、昼も番人（アンデッド数体）がいる。祭壇（穢れの元）に近づくと主が現れる。
//   - 主を討つと場所は鎮まりかけになり、骸が残る。骸を火に送って穢れが引けば浄化。その場所からは湧かず、住民が資材を回収し畑を作れる。
//   - 鍛冶場は三段。主人公が鉄を払って頼むと、鍛冶屋が半日かけて打つ。
import type { Game } from './game';
import type { Building, Gear, GearSlot, Site, Stock, Undead, Settlement, Body, Drop } from './types';
import { RELICS, SPECIALS, KNIGHTGRAVE_BOSS, ORIGIN_BOSS, type BossDef, type RelicDef, type RelicId } from '../world/specials';
import { B_SWAMP, B_BATTLE } from '../world/terrain';
import { guardPosts, POST_R, HEADSMAN_POST_R, EX_BLOCK, PLAZA_R } from '../world/execution';
import { forgeMul } from './character';
import { reveal } from './lore';
import type { UndeadKind } from '../art/kinds';
import { dist as dist_ } from '../core/math';
import { FIELD_R } from './constants';
import { BUILD_DEFS, isStanding, isRemnant } from './buildings';
import { clearStep, clearYields } from './fallen';
import { inRing } from './settlement';
import { N_FREE as N_FREE_, IRON_PER_PILE as IRON_PER_PILE_ } from '../world/world';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const N_FREE = N_FREE_, IRON_PER_PILE = IRON_PER_PILE_;
import { variantFor, applyVariant, hasTree, spawnTree, chooseTarget, FAMISHED, PLAGUE, RIDER, WARDEN, TOLLER, OSSUARY, HEADSMAN } from './undead';
import { Rng } from '../core/rng';
import { townLabel } from '../world/history';
import * as Miasma from './miasma';
import * as Funeral from './funeral';
import { BEAT as BEAT_, CHANNEL_RATE as CHANNEL_RATE_, beatHit as beatHit_, prayChime as prayChime_ } from './beat';
/** 手作業の拍子（重いループで import した値を直接使わないよう、ローカル変数にコピーする）。 */
const BEAT = BEAT_, CHANNEL_RATE = CHANNEL_RATE_, beatHit = beatHit_, prayChime = prayChime_;
import { skill, practice } from './skills';
import * as Work from './work';
import * as Jobs from './jobs';
import { heroOf as heroOfGame, mark as heroMark } from './hero';
import { holdFor } from './residents';
import { tally } from './tally';
import { npcAfoot as npcAfoot_ } from './whereabouts';
/** 毎フレーム騎士ごとに使うのでローカル変数にコピーする（AGENTS.md）。 */
const npcAfoot = npcAfoot_;
// 毎フレーム場所の数だけ回る所（updateSites）で使うので、ローカル変数にコピーする（AGENTS.md）。
// miasma.ts とは循環 import なので、sourceUp は初回の呼び出し時にコピーする。
const dist = dist_;
let sourceUp_: typeof Miasma.sourceUp | undefined;

/** 布袋に鉄だけを詰めた時の基本量。 */
export const CARRY_MAX = 10;

/** 主人公が運べる重さ。 */
export function carryMax(g: Game): number {
  const r = heroOfGame(g);
  const v = skill(r, 'carry');
  return Eq.capacity(r) + (v >= 60 ? 10 : v >= 30 ? 4 : 0);
}
/** 聖堂を移す儀式にかかる秒。 */

/** 鍛冶屋が一つ打つのにかかる秒（昼の半分）。 */
export const FORGE_TIME = 180;
/** 主の骸のまわりに木を積んで火を付けるまでの秒（燃える長さは Miasma.PYRE_TIME）。 */
export const PYRE_LIGHT_TIME = 3;
/** 瓦礫を漁るのにかかる秒。 */
export const SALVAGE_TIME = 2.8;
/** 祭壇の主が起き上がる、祭壇からの距離。 */
export const LORD_WAKE = 80;
/** 場所の目印の縁（モデルが塞ぐマス）から、主が起きる所までの幅。 */
const MARK_WAKE = 40;

export interface GearDef {
  name: string;
  /** 打つのに要る鍛冶場の段階（0 = 初めから持っている）。 */
  tier: number;
  iron: number;
  /** 攻撃の倍率（剣）。 */
  dmg?: number;
  /** 骸骨兵の構えを崩す倍率（剣）。 */
  guardDmg?: number;
  /** 受ける傷の倍率（鎧）。 */
  take?: number;
  /** 盾で受けた時のスタミナの減りの倍率（盾）。 */
  block?: number;
  desc: string;
}

export const GEAR: Record<GearSlot, GearDef[]> = {
  sword: [
    { name: '古い剣', tier: 0, iron: 0, dmg: 1, desc: '使い古した剣。' },
    { name: '鉄の剣', tier: 1, iron: 8, dmg: 1.25, desc: '攻撃 +25%。' },
    { name: '鍛えた長剣', tier: 3, iron: 15, dmg: 1.5, guardDmg: 1.4, desc: '攻撃 +50%。骸骨兵の構えを崩しやすい。' },
  ],
  armor: [
    { name: '古い鎧', tier: 0, iron: 0, take: 1, desc: '傷だらけの鎧。' },
    { name: '鎖帷子', tier: 2, iron: 10, take: 0.8, desc: '受ける傷 -20%。' },
    { name: '板金鎧', tier: 3, iron: 18, take: 0.65, desc: '受ける傷 -35%。' },
  ],
  shield: [
    { name: '古い盾', tier: 0, iron: 0, block: 1, desc: '縁の欠けた盾。' },
    { name: '補強した盾', tier: 2, iron: 8, block: 0.7, desc: '盾で受けた時のスタミナの減りが少ない。' },
  ],
};

export const SLOT_NAMES: Record<GearSlot, string> = { sword: '剣', armor: '鎧', shield: '盾' };

/** いま使っている武具（特別な場所の武具を持ち替えていればそれ）。 */
export function gearDef(k: Body, slot: GearSlot): GearDef & Partial<RelicDef> {
  const r = k.equip?.[slot];
  if (r) return { ...RELICS[r], tier: 0, iron: 0 };
  return GEAR[slot][k.gear[slot]];
}

/** 特別な武具の名前（騎士の剣は、その騎士の名で呼ぶ）。 */
export function relicName(g: Game, id: RelicId): string {
  if (id === 'knightsword') {
    const k = g.world.history.knights.find((o) => o.fate === 'grave');
    return k ? `騎士${k.name}の剣` : RELICS[id].name;
  }
  if (id === 'lostshield') {
    const k = g.world.history.knights.find((o) => o.fate === 'missing');
    return k ? `騎士${k.name}の盾` : RELICS[id].name;
  }
  return RELICS[id].name;
}

/** 武具の名前（いま使っている物）。 */
export function gearName(g: Game, slot: GearSlot): string {
  const r = heroOfGame(g);
  if (!r) return '';
  const item = Eq.outfit(g, r).worn[slot];
  return item ? Eq.nameOf(g, item) : 'なし';
}

/** 特別な武具を手に入れる（すぐに持ち替える）。 */
export function grantRelic(g: Game, id: RelicId): void {
  if (g.body.dead) {
    Eq.ground(g, g.body.x, g.body.y, [{ type: id, quality: '傑作' }]);
    return;
  }
  if (g.body.relics.includes(id)) return;
  const name = relicName(g, id);
  if (!Eq.receive(g, { type: id, quality: '傑作' })) {
    g.toasts.push(name + 'は荷に入らず、足元に置いた。');
    return;
  }
  g.addLog(`${name}を手に入れ、身に着けた。（${RELICS[id].desc}）`, 'good', true);
  g.toasts.push(`${name}を手に入れた。I で装備を持ち替える。`);
}

/** 持ち替える（null で鍛冶場の武具に戻す）。 */
export function equipRelic(g: Game, slot: GearSlot, id: RelicId | null): void {
  const o = Eq.own(g);
  const item = o.pack.find(i => id ? i.type === id : !(i.type in RELICS) && Eq.definition(i).slot === slot);
  if (item) Eq.switchItem(g, item, 'wear');
}

/** 鍛冶場の増築（to 段目へ）の費用。 */
export const SMITHY_UPGRADE: Record<number, Partial<Stock>> = { 2: { stone: 30, iron: 10 }, 3: { stone: 40, iron: 20 } };
export const SMITHY_UPGRADE_WORK = 50;

// ---- 鍛冶場 ----

/** 立っている鍛冶場（なければ undefined）。 */
export function smithy(g: Game, s: Settlement): Building | undefined {
  return g.bOf(s).find((b) => b.type === 'smithy' && b.progress >= 1);
}

/**
 * 集落の騎士の次の武具に、鍛冶場の上の段が要るか：今の段で打てる物がなく、上の段なら打てる物がある。
 * 騎士が増築の鉄を取りに行くか（npc の ironWanted）で使う。
 */
export function knightsNeedTier(g: Game, s: Settlement): boolean {
  const tier = smithy(g, s)?.tier ?? 1;
  let better = false;
  const hero = heroKnightGear(g, s);
  for (const gear of knightGears(g, s)) {
    for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
      const def = GEAR[slot][gear[slot] + 1];
      if (!def) continue;
      // NPC の騎士に今の段で打てる物があれば、まずそれを打つ。主人公の武具は頼まれた時だけ打つので、上の段が要るかだけを見る。
      if (def.tier <= tier) { if (gear !== hero) return false; continue; }
      better = true;
    }
  }
  return better && tier < 3;
}

/** 主人公が今の段で次に頼める物のうち、いちばん少ない鉄（頼める物がなければ 0）。most なら、いちばん多い鉄（どれを頼んでも払えるだけ）。 */
export function heroNextIron(g: Game, s: Settlement, tier: number, most = false): number {
  // 主人公がいない（倒れた・ほかの集落に住む）なら、残す分はない。
  const hr = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  if (g.body.dead || !hr || !hr.alive || hr.sid !== s.id) return 0;
  let need = 0;
  for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
    const level = g.body.gear[slot] + 1;
    const def = GEAR[slot][level];
    if (!def || def.tier > tier) continue;
    const iron = forgeIron(s, slot, level);
    if (need === 0 || (most ? iron > need : iron < need)) need = iron;
  }
  return need;
}

/** 騎士が武具を打ち始める時に、打つ物の鉄のほかに蓄えに残す鉄（npc.ts の armKnights・ironWanted と、増築の残す分で同じ値を使う）。 */
export const KNIGHT_FORGE_SPARE = 6;

/** NPC の騎士が今の段で次に打つ物に要る鉄（いちばん少ない物。打つ物がなければ 0）。打ち始める時の余りも含める。増築で、この鉄を使わない。 */
export function knightNextIron(g: Game, s: Settlement, tier: number): number {
  let need = 0;
  for (const n of g.npcs) {
    // 打っている最中の騎士は、その鉄をもう払っている（武具は打ち上がるまで変わらないので、数えると二重になる）。
    if (n.gone || n.dead || n.sid !== s.id || s.forge?.npc === n.id) continue;
    for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
      const level = n.gear[slot] + 1;
      const def = GEAR[slot][level];
      if (!def || def.tier > tier) continue;
      const iron = forgeIron(s, slot, level) + KNIGHT_FORGE_SPARE;
      if (need === 0 || iron < need) need = iron;
    }
  }
  return need;
}

/** その集落に誓った騎士の武具（騎士の主人公も含む。主人公の武具は頼まれて打つので、増築が要るかを見るためだけに使う）。 */
export function knightGears(g: Game, s: Settlement): Gear[] {
  const out = g.npcs.filter((n) => !n.gone && !n.dead && n.sid === s.id).map((n) => n.gear);
  const hero = heroKnightGear(g, s);
  if (hero) out.push(hero);
  return out;
}

/** 主人公がその集落に誓った騎士なら、主人公の武具。 */
function heroKnightGear(g: Game, s: Settlement): Gear | null {
  const hr = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  return hr && hr.alive && hr.job === 'knight' && hr.sid === s.id && !g.body.dead ? g.body.gear : null;
}

export function smithyTier(g: Game, s: Settlement): number {
  const b = smithy(g, s);
  return b && isStanding(b) ? b.tier ?? 1 : 0;
}

/** 鍛冶場の炉を使っているか：頼まれた武具を打っている間と、主人公が自分で打っている間。 */
export function forging(g: Game, s: Settlement): boolean {
  return !!s.forge || (g.body.channel?.kind === 'forge' && g.body.channel.id === s.id);
}

export function hasBlacksmith(g: Game, s: Settlement): boolean {
  return g.rOf(s).some((r) => r.job === 'blacksmith' && r.age >= 15);
}

/** 打てるか。打てない理由を返す（打てるなら null）。 */
export function forgeBlocker(g: Game, s: Settlement, slot: GearSlot, level: number): string | null {
  const def = GEAR[slot][level];
  if (g.body.gear[slot] >= level) return '持っている';
  const iron = forgeIron(s, slot, level);
  if (smithyTier(g, s) < def.tier) return `鍛冶場が${def.tier}段目になれば打てる`;
  // 自分の集落の鍛冶屋が騎士の物を打っている最中なら、後回しにして主人公の物を先に打つ（騎士の物の鉄は蔵に戻る）。
  // ほかの集落では、その集落の騎士の物を待つ。
  if (s.forge && !(s.forge.npc != null && s.id === g.homeSid)) return 'いま打っている物がある';
  // 主人公が自分でこの炉を使っている間は、鍛冶屋には頼めない（打っている物の鉄を取り合わない）。
  if (g.body.channel?.kind === 'forge' && g.body.channel.id === s.id) return 'いま自分で打っている';
  if (!hasBlacksmith(g, s)) return '鍛冶屋がいない';
  if (s.stock.iron + knightForgeIron(g, s) < iron) return '鉄が足りない';
  return null;
}

/** 打つのに要る鉄（鉄掘りの野営地は少なくて済む）。 */
export function forgeIron(s: Settlement, slot: GearSlot, level: number): number {
  return Math.round(GEAR[slot][level].iron * forgeMul(s).iron);
}

/** 主人公の頼みで後回しにできる、騎士のために打っている物の鉄（自分の集落だけ。後回しにすると蔵に戻る）。 */
export function knightForgeIron(g: Game, s: Settlement): number {
  return s.id === g.homeSid && s.forge && s.forge.npc != null ? forgeIron(s, s.forge.slot, s.forge.level) : 0;
}

/** 自分の集落で騎士のために打っている物を後回しにする（鉄は蔵に戻り、騎士の物は後で打ち直す）。主人公が鍛冶場を使う時。 */
export function postponeKnightForge(g: Game, s: Settlement): void {
  if (s.forge?.npc == null || s.id !== g.homeSid) return;
  s.stock.iron += knightForgeIron(g, s);
  s.forge = null;
}

export function orderForge(g: Game, s: Settlement, slot: GearSlot, level: number): void {
  const iron = forgeIron(s, slot, level);
  s.stock.iron += knightForgeIron(g, s) - iron;
  s.forge = { slot, level, t: 0, total: Math.round(FORGE_TIME * forgeMul(s).time) };
}

/** 鍛冶屋が働いた分だけ進める。打ち上がったら true。 */
export function forgeWork(g: Game, s: Settlement, dt: number): boolean {
  const f = s.forge;
  if (!f) return false;
  // 自分の集落で主人公が炉を使って自分で打っている間は、騎士の物は手を止めて待つ（その鉄は主人公が使えるまま）。
  if (f.npc != null && s.id === g.homeSid && g.body.channel?.kind === 'forge' && g.body.channel.id === s.id) return false;
  f.t += dt;
  if (f.t < f.total) return false;
  const def = GEAR[f.slot][f.level];
  s.forge = null;
  tally(s, 'forged');
  // NPC の騎士のための武具。
  if (f.npc != null) {
    const n = g.npc(f.npc);
    if (n) { n.gear[f.slot] = Math.max(n.gear[f.slot], f.level); g.report(s, `${s.name}の鍛冶屋が、騎士${n.name}の${def.name}を打ち上げた。`, 'good', true); }
    return true;
  }
  const made = { type: f.slot, tier: f.level, maker: g.rOf(s).find(r => r.job === 'blacksmith')?.name };
  if (g.body.dead) {
    Eq.ground(g, s.x, s.y, [made]);
    return true;
  }
  if (!Eq.receive(g, made)) {
    g.toasts.push(def.name + 'は荷に入らず、足元に置いた。');
    return true;
  }
  g.addLog(`${s.id === g.homeSid ? '' : s.name + 'で、'}${def.name}が打ち上がり、身に着けた。`, 'good', true);
  g.toasts.push(`${def.name}が打ち上がった。（${def.desc}）`);
  return true;
}

// ---- 運ぶ・落とす・納める ----

export const RES_NAMES: Record<keyof Stock, string> = { food: '食料', wood: '木材', stone: '石', iron: '鉄', herb: '薬草' };
/** 運ぶ物の並び（運ぶ欄・納めた記録・印で同じ順）。 */
export const RES_ORDER: readonly (keyof Stock)[] = ['iron', 'food', 'herb', 'wood', 'stone'];

/** 運んでいる鉄。 */
export function carried(g: Game): number {
  return g.body.carrying.iron ?? 0;
}

/** 資源と身に着けていない道具の重さ。 */
export function load(g: Game): number {
  let weight = Eq.packedWeight(heroOfGame(g));
  for (const res of RES_ORDER) weight += (g.body.carrying[res] ?? 0) * Eq.weights[res];
  return weight;
}

export function roomFor(g: Game, res: keyof Stock): number {
  return Math.max(0, Math.floor((carryMax(g) - load(g)) / Eq.weights[res]));
}

export function carryText(g: Game): string {
  const c = g.body.carrying;
  const parts: string[] = [];
  const items = heroOfGame(g)?.outfit?.pack;
  const arrows = Eq.arrowCount(items);
  if (arrows) parts.push('矢 ' + arrows);
  const count = (items?.length ?? 0) - arrows;
  if (count) parts.push('装備 ' + count);
  if (c.iron) parts.push(`鉄 ${c.iron}`);
  if (c.food) parts.push(`食料 ${c.food}`);
  if (c.herb) parts.push(`薬草 ${c.herb}`);
  if (c.wood) parts.push(`木材 ${c.wood}`);
  if (c.stone) parts.push(`石 ${c.stone}`);
  return `${parts.join('・') || 'なし'}（${load(g)}/${carryMax(g)}）`;
}

/** 一つの物を詰めた袋を落とす（地下蔵の食料）。 */
export function dropAt(g: Game, x: number, y: number, res: keyof Stock, amt: number): void {
  g.drops.push({ id: g.id(), x, y, load: { [res]: amt } });
}

/** 落とし物の中身の量（物を合わせて）。 */
export function dropAmount(d: Drop): number {
  let n = 0;
  for (const res of RES_ORDER) n += d.load[res] ?? 0;
  return n;
}

/** 落とし物でいちばん多い物（袋の脇にこぼして見せる物。同じなら運ぶ欄の並びで先の物）。 */
export function dropMain(d: Drop): keyof Stock {
  let best: keyof Stock = 'iron', n = 0;
  for (const res of RES_ORDER) if ((d.load[res] ?? 0) > n) { n = d.load[res]!; best = res; }
  return best;
}

/** 落とし物を拾う言葉の中身（一つの物なら「鉄」と量、幾つもなら「荷」と内訳）。 */
export function dropText(d: Drop): { what: string; amount: string } {
  const parts = RES_ORDER.filter((res) => d.load[res]).map((res) => `${RES_NAMES[res]} ${d.load[res]}`);
  if (parts.length === 1) { const res = dropMain(d); return { what: RES_NAMES[res], amount: String(d.load[res]) }; }
  return { what: '荷', amount: parts.join('・') };
}

/**
 * 倒れた時：運んでいた物を、その場に一つの袋にまとめて落とす（物ごとに袋を分けると、同じ所に重なって何が落ちているか見分けられない）。
 * 礼にもらった分は、くれた集落を記録したまま落とす（拾い直しても、くれた集落には納め直せない）。
 */
export function dropCarried(g: Game): void {
  const k = g.body;
  trimGifts(g);
  const bag: Drop = { id: g.id(), x: k.x, y: k.y, load: {} };
  for (const res of RES_ORDER) if (k.carrying[res]) bag.load[res] = k.carrying[res];
  if (k.gifts?.length) bag.gifts = k.gifts.map((e) => ({ ...e }));
  if (dropAmount(bag) > 0) g.drops.push(bag);
  k.carrying = {};
  k.gifts = undefined;
}

/** 新しく物を持てない理由（満ちている）。持てるなら null。伐る・割る・摘む・捌く・漁る前の言葉に添える（interact.ts）。 */
export function carryBlock(g: Game, res: keyof Stock): string | null {
  if (!roomFor(g, res)) return 'これ以上は持てない';
  return null;
}

/** 落とした物を拾う（運ぶ欄の並びで、持てるだけ。持ちきれない分は袋に残る）。 */
export function pickDrop(g: Game, id: number, resourcesOnly = false): string {
  const d = g.drops.find((o) => o.id === id);
  if (!d) return '';
  const took: string[] = [];
  if (!resourcesOnly) {
    const items = [...(d.items ?? [])];
    if (d.bag && Eq.bareBack(g)) items.unshift(d.bag);
    let arrows = 0;
    for (const item of items) if (Eq.pickItem(g, d, item)) {
      if (item.type === 'arrow') arrows++;
      else took.push(Eq.nameOf(g, item));
    }
    if (arrows) took.push('矢 ' + arrows + '本');
  }
  let room = carryMax(g) - load(g);
  for (const res of RES_ORDER) {
    const have = d.load[res] ?? 0;
    if (!have || room <= 0) continue;
    const t = Math.min(Math.floor(room / Eq.weights[res]), have);
    if (!t) continue;
    room -= t * Eq.weights[res];
    if (have - t > 0) d.load[res] = have - t; else delete d.load[res];
    g.body.carrying[res] = (g.body.carrying[res] ?? 0) + t;
    // 礼の分は袋に残しておき、礼でない分から先に拾う（拾った礼の分は、くれた集落を記録したまま持つ）。
    const giftN = (d.gifts ?? []).reduce((a, e) => a + (e.res === res ? e.n : 0), 0);
    let fromGift = Math.max(0, t - (have - giftN));
    for (const e of d.gifts ?? []) {
      if (e.res !== res || fromGift <= 0) continue;
      const m = Math.min(e.n, fromGift);
      e.n -= m;
      fromGift -= m;
      (g.body.gifts ??= []).push({ sid: e.sid, res, n: m });
    }
    took.push(`${RES_NAMES[res]} ${t}`);
  }
  d.gifts = d.gifts?.filter((e) => e.n > 0);
  if (!d.gifts?.length) d.gifts = undefined;
  if (!took.length) return 'これ以上は持てない。';
  if (!d.items?.length && !d.bag && dropAmount(d) <= 0) g.drops = g.drops.filter((o) => o !== d);
  g.play('pick_up', d.x, d.y);
  return `${took.join('・')}を拾った。（運んでいる物 ${carryText(g)}）`;
}

/** 主人公の集落の柵の内側に入ると、運んできた物を自動で納める。食料は手渡しだけ（蓄えから受け取った食料が、柵の内側で勝手に戻らないように）。 */
function depositIfHome(g: Game): void {
  const k = g.body;
  if (k.dead || (!carried(g) && !k.carrying.herb && !k.carrying.wood && !k.carrying.stone)) return;
  const home = g.home;
  if (home.fallen || !inRing(home, k.x, k.y, -8)) return;
  const parts: string[] = [];
  for (const res of RES_ORDER) {
    if (res === 'food') continue;
    const n = k.carrying[res] ?? 0;
    if (!n) continue;
    home.stock[res] += n;
    k.carrying[res] = 0;
    parts.push(`${RES_NAMES[res]} +${n}`);
  }
  trimGifts(g);
  g.play('pick_up', k.x, k.y);
  g.addFx({ kind: 'text', x: k.x, y: k.y, z: 34, life: 1.4, text: parts.join(' ') });
}

/** 運んでいる物のうち、この集落から礼にもらった量（手に残っている分まで）。くれた集落には納め直せない。 */
export function giftedFrom(g: Game, sid: number, res: keyof Stock): number {
  const k = g.body;
  const n = (k.gifts ?? []).reduce((a, e) => a + (e.sid === sid && e.res === res ? e.n : 0), 0);
  return Math.min(n, k.carrying[res] ?? 0);
}

/** この集落に納められる量（運んでいる量から、この集落にもらった分を除く）。 */
export function deliverable(g: Game, sid: number, res: keyof Stock): number {
  return (g.body.carrying[res] ?? 0) - giftedFrom(g, sid, res);
}

/** この集落に納められる物の文（礼にもらった物は除く）。 */
export function deliverText(g: Game, sid: number): string {
  const parts = RES_ORDER.filter((r) => deliverable(g, sid, r) > 0).map((r) => `${RES_NAMES[r]} ${deliverable(g, sid, r)}`);
  return parts.join('・') || 'なし';
}

/** 礼の記録を、手に残っている量に合わせる（使った・手放した分を古い方から消す）。keep の集落の分は最後に消す。 */
export function trimGifts(g: Game, keep = -1): void {
  const k = g.body;
  if (!k.gifts) return;
  for (const res of RES_ORDER) {
    let over = k.gifts.reduce((a, e) => a + (e.res === res ? e.n : 0), 0) - (k.carrying[res] ?? 0);
    for (const pass of [false, true]) {
      for (const e of k.gifts) {
        if (over <= 0) break;
        if (e.res !== res || (e.sid === keep) !== pass) continue;
        const d = Math.min(e.n, over);
        e.n -= d;
        over -= d;
      }
    }
  }
  k.gifts = k.gifts.filter((e) => e.n > 0);
  if (!k.gifts.length) k.gifts = undefined;
}

/** 運んできた物を、その集落に納める（手渡し）。 */
export function deliver(g: Game, s: Settlement): string {
  const c = g.body.carrying;
  const parts: string[] = [];
  let total = 0;
  for (const res of RES_ORDER) {
    const n = deliverable(g, s.id, res);
    if (n <= 0) continue;
    s.stock[res] += n;
    c[res] = (c[res] ?? 0) - n;
    total += n;
    parts.push(`${RES_NAMES[res]} +${n}`);
  }
  // 手放した分の礼の記録を消す（この集落にもらった分は手に残る）。
  trimGifts(g, s.id);
  if (!parts.length) return Object.values(c).some(Boolean) ? `${s.name}から礼にもらった物は、納め直せない。` : '納める物を持っていない。';
  const hr = heroOfGame(g);
  if (hr && s.id !== hr.sid) { practice(g, hr, 'carry', 60); heroMark(g, 'deliver'); }
  // 行商人なら、礼の物を受け取る。
  if (hr && hr.job === 'peddler' && s.id !== hr.sid) {
    const gift = Jobs.gift(g, s, 'food', Math.max(4, total));
    if (gift) {
      const n = Math.min(gift.amt, roomFor(g, gift.res));
      if (n > 0) {
        s.stock[gift.res] -= n;
        g.body.carrying[gift.res] = (g.body.carrying[gift.res] ?? 0) + n;
        (g.body.gifts ??= []).push({ sid: s.id, res: gift.res, n });
        parts.push(`礼に${RES_NAMES[gift.res]} ${n}を受け取った`);
      }
    }
  }
  g.play('pick_up', g.body.x, g.body.y);
  if (s.id !== g.homeSid) g.addChronicle(`${s.name}の蓄えに、運んできた物を納めた。（${parts.join('・')}）`, 'good');
  g.addFx({ kind: 'text', x: g.body.x, y: g.body.y, z: 34, life: 1.4, text: parts.join(' ') });
  return `${s.name}の蓄えに納めた。（${parts.join('・')}）`;
}

/** 主人公の集落の蓄えから食料を受け取る。 */
export function takeFood(g: Game, s: Settlement, want: number): string {
  if (s.id !== g.homeSid) return '自分の集落の蓄えからしか受け取れない。';
  const room = roomFor(g, 'food');
  if (room <= 0) return 'これ以上は持てない。';
  const n = Math.min(room, want, Math.floor(s.stock.food));
  if (n <= 0) return '蓄えに食料がない。';
  s.stock.food -= n;
  g.body.carrying.food = (g.body.carrying.food ?? 0) + n;
  g.play('pick_up', g.body.x, g.body.y);
  return `蓄えから食料を受け取った。（運んでいる物 ${carryText(g)}）`;
}

// ---- 瓦礫 ----

export function pileLeft(g: Game, i: number): number {
  return g.piles[i] ?? 0;
}

export function startSalvage(g: Game, i: number): string | null {
  if (pileLeft(g, i) <= 0) return 'もう何も残っていない。';
  if (!roomFor(g, 'iron')) return `これ以上は持てない。（${carryText(g)}）`;
  // 山の方を向いて掘る（住民と同じつるはしの姿。updateChannel）。
  const p = g.world.piles[i];
  g.body.facing = Math.atan2(p.y - g.body.y, p.x - g.body.x);
  g.body.channel = { kind: 'salvage', id: i, t: 0, total: SALVAGE_TIME };
  return null;
}

function finishSalvage(g: Game, i: number): void {
  const p = g.world.piles[i];
  const take = Math.min(pileLeft(g, i), Math.max(IRON_PER_PILE, p.iron ?? 0), roomFor(g, 'iron'));
  if (take <= 0) return;
  g.piles[i] -= take;
  g.body.carrying.iron = carried(g) + take;
  g.play('pick_up', p.x, p.y);
  g.addFx({ kind: 'text', x: p.x, y: p.y, z: 20, life: 1.4, text: `鉄 +${take}` });
  g.toasts.push(`${p.kind === 'scrap' ? '錆びた残骸から' : p.kind === 'arms' ? '武具の残骸から' : '瓦礫から'}鉄を掘り出した。（運んでいる物 ${carryText(g)}）`);
  const site = g.world.sites[p.siteId];
  if (site && g.world.piles.every((q, j) => q.siteId !== p.siteId || g.piles[j] <= 0)) g.addChronicle(`${site.name}の鉄は掘り尽くした。`, 'info'); // 山が消えるので、できごとには出さない
}

// ---- 落ちた町の跡 ----

/** 跡を一度片付けるのにかかる秒。 */
export const CLEAR_TIME = 3.2;

export function startClear(g: Game, b: Building): string | null {
  if (!isRemnant(b.type) || !g.building(b.id)) return null;
  const yields = clearYields(b);
  if (yields && !roomFor(g, yields)) return `これ以上は持てない。（${carryText(g)}）`;
  g.body.facing = Math.atan2(b.y - g.body.y, b.x - g.body.x);
  g.body.channel = { kind: 'clear', id: b.id, t: 0, total: CLEAR_TIME };
  return null;
}

function finishClear(g: Game, id: number): void {
  const b = g.building(id);
  if (!b || !isRemnant(b.type)) return;
  const name = BUILD_DEFS[b.type].name;
  const yields = clearYields(b);
  const room = yields ? roomFor(g, yields) : 0;
  if (yields && !room) return;
  const got = clearStep(g, b, room);
  if (!got) { g.play('pick_up', b.x, b.y, 0.5); g.toasts.push(`${name}を片付けた。`); return; }
  g.body.carrying[got.res] = (g.body.carrying[got.res] ?? 0) + got.amt;
  g.play('pick_up', b.x, b.y);
  g.addFx({ kind: 'text', x: b.x, y: b.y, z: 20, life: 1.4, text: `${RES_NAMES[got.res]} +${got.amt}` });
  const done = !g.building(id);
  g.toasts.push(`${name}${done ? 'を片付けた' : 'を片付けている'}。（運んでいる物 ${carryText(g)}）`);
}

// ---- 壺と木箱 ----

/** 壺・木箱が見えているか（あとから建った集落の柵の中に呑まれたものは、片付けられて無い）。 */
export function cacheShown(g: Game, i: number): boolean {
  const c = g.world.caches[i];
  if (!c) return false;
  for (const s of g.settlements) if (!s.fallen && inRing(s, c.x, c.y, 10)) return false;
  return true;
}

/** 壺・木箱を調べる。中身があれば運ぶ物に入れる。一度調べたら壊れた姿で残り、戻らない。返すのは知らせの一言。 */
export function openCache(g: Game, i: number): string {
  const c = g.world.caches[i];
  if (!c || g.cacheOpen[i] || !cacheShown(g, i)) return '';
  const what = c.kind === 'pot' ? '壺' : '木箱';
  if (c.res) {
    // 中身を全部持てる時だけ開ける（一度開けたら戻らないので、持ちきれない分を失わないように）。
    if (roomFor(g, c.res) < c.amt) return `これ以上は持てない。（${carryText(g)}）`;
    const take = c.amt;
    g.cacheOpen[i] = true;
    g.play(c.kind === 'pot' ? 'pot_break' : 'crate_break', c.x, c.y);
    g.body.carrying[c.res] = (g.body.carrying[c.res] ?? 0) + take;
    g.play('pick_up', c.x, c.y, 0.8, 0.12); // 割れた中から拾い上げる
    g.addFx({ kind: 'text', x: c.x, y: c.y, z: 12, life: 1.4, text: `${RES_NAMES[c.res]} +${take}` });
    return `${what}の中に${RES_NAMES[c.res]}が残っていた。（運んでいる物 ${carryText(g)}）`;
  }
  g.cacheOpen[i] = true;
  g.play(c.kind === 'pot' ? 'pot_break' : 'crate_break', c.x, c.y);
  return `${what}は空だった。`;
}

// ---- 主の骸を火に送る ----

/** 主の骸に火を付けられるか（骸があり、まだ火を付けていない）。 */
export function canLightPyre(g: Game, s: Site): boolean {
  const rm = g.siteState[s.id]?.remains;
  return !!rm && rm.pyre == null;
}

/** 骸の前にかがみ、まわりの崩れた家の木や枯れ枝を積んで火を付ける（その場の物で送るので、運ぶ物は要らない）。 */
export function startPyre(g: Game, s: Site): void {
  const rm = g.siteState[s.id].remains!;
  if (g.body.corpse != null) g.toasts.push(Funeral.lowerCorpse(g)); // かがんで積むので、担いだ亡骸は下ろす
  g.body.facing = Math.atan2(rm.y - g.body.y, rm.x - g.body.x);
  g.body.channel = { kind: 'pyre', id: s.id, t: 0, total: PYRE_LIGHT_TIME };
}

/** 主のいない場所で、穢れの元の前に木を積んで火を付けはじめる（積みはじめた時に番人を退けたとして鎮まりかける）。 */
export function startKindle(g: Game, s: Site): void {
  if (kindleBlocker(g, s)) return;
  const f = g.world.sourceFront(s);
  quellBy(g, s, { x: f.x, y: f.y, rot: 0 }, true);
  startPyre(g, s);
}

/** 特別な場所・歴史の場所の報酬。浄化の表示に出す一言を返す。 */
export function rewardOf(g: Game, s: Site): string | null {
  if (!s.special) return null;
  reveal(g, `after:${s.id}`);
  if (s.kind === 'origin') {
    g.addLog('疫病の出どころを断った。世界じゅうの死者の勢いが、いくらか衰えた。', 'good', true);
    return '最初の穢れを断った。世界じゅうの死者の襲撃が弱まる。';
  }
  if (s.kind === 'knightgrave') {
    grantRelic(g, 'knightsword');
    return `${relicName(g, 'knightsword')}を受け継いだ。`;
  }
  const def = SPECIALS[s.special as keyof typeof SPECIALS];
  if (!def) return null;
  const rw = def.reward;
  if (rw.kind === 'gear') grantRelic(g, rw.relic);
  else if (rw.kind === 'blessing') {
    g.addLog(`${s.name}の恵み：${def.rewardText}`, 'good', true);
  } else {
    if (rw.food) {
      // 宿の地下蔵の食料：袋にして置く（運べる分ずつ拾える）。
      for (let i = 0; i < Math.ceil(rw.food / 10); i++) dropAt(g, s.x + (i - 1) * 14, s.y + 30, 'food', 10);
    }
    g.addLog(`${s.name}の記録：${def.rewardText}`, 'good', true);
  }
  return `${s.name}は静まった。${def.rewardText}`;
}

// ---- 薬草（沼地） ----

export const HERB_TIME = 2;

export function startHerb(g: Game, i: number): string | null {
  const p = g.world.props[i];
  if (!p || p.amount <= 0) return 'もう摘める物がない。';
  if (load(g) >= carryMax(g)) return `これ以上は持てない。（${carryText(g)}）`;
  g.body.facing = Math.atan2(p.y - g.body.y, p.x - g.body.x); // 草の方を向いて摘む
  g.body.channel = { kind: 'herb', id: i, t: 0, total: HERB_TIME };
  return null;
}

function finishHerb(g: Game, i: number): void {
  const p = g.world.props[i];
  if (!p || p.amount <= 0 || load(g) >= carryMax(g)) return;
  p.amount--;
  g.body.carrying.herb = (g.body.carrying.herb ?? 0) + 1;
  const hr = heroOfGame(g);
  if (hr) practice(g, hr, 'gather', 20);
  g.play('pick_up', p.x, p.y);
  g.addFx({ kind: 'text', x: p.x, y: p.y, z: 14, life: 1.4, text: '薬草 +1' });
  g.toasts.push(`薬草を摘んだ。集落の蓄えに納めれば、司祭の治療がよく効く。（運んでいる物 ${carryText(g)}）`);
}

function finishChannel(g: Game): void {
  const c = g.body.channel!;
  g.body.channel = null;
  if (c.kind === 'salvage') finishSalvage(g, c.id);
  else if (c.kind === 'clear') finishClear(g, c.id);
  else if (c.kind === 'herb') finishHerb(g, c.id);
  else if (Work.finish(g, c)) {
    /* 住民の仕事 */
  } else {
    const s = g.world.sites[c.id];
    if (s && canLightPyre(g, s)) Miasma.lightPyre(g, s);
  }
}

/**
 * 手作業の打つ先・向かう先（木・岩・瓦礫の山・建物・鍛冶場・畑・獲物・手当ての相手・亡骸・祭壇）。
 * 打つ先がもうなければ null（その時は手を止める）。打つ先を持たない作業（清める・誓い・鐘）は体の場所。
 */
function workTarget(g: Game, c: NonNullable<Game['body']['channel']>): { x: number; y: number } | null {
  switch (c.kind) {
    case 'chop': case 'mine': case 'herb': { const p = g.world.props[c.id]; return p && p.amount > 0 ? p : null; }
    case 'salvage': return pileLeft(g, c.id) > 0 ? g.world.piles[c.id] ?? null : null;
    case 'build': case 'tend': case 'clear': return g.building(c.id) ?? null;
    // 刈り入れは、実った穂がもうなければ（住民が先に刈った）手を止める。
    case 'harvest': { const b = g.building(c.id); return b && (b.growth ?? 0) >= 1 ? b : null; }
    case 'forge': { const s = g.settlement(c.id); const b = s && smithy(g, s); return b && isStanding(b) ? b : null; }
    case 'butcher': return g.animals.find((a) => a.id === c.id && a.state === 'down') ?? null;
    // 手当ての相手が歩み去った（住民の手当てで追い直す隔たりより離れた）ら、手を止める。
    case 'tendwound': { const o = g.resident(c.id); return o && o.alive && o.inside == null && dist(o.x, o.y, g.body.x, g.body.y) <= TEND_REACH ? o : null; }
    case 'keep': return g.corpses.find((o) => o.id === c.id && o.carrier == null) ?? null;
    case 'bury': return c.corpse == null ? g.body : g.corpses.find((o) => o.id === c.corpse && o.carrier == null) ?? null;
    case 'pyre': { const rm = g.siteState[c.id]?.remains; return rm && rm.pyre == null ? rm : null; }
    default: return g.body;
  }
}

/** 手当ての相手がこれより離れたら手を止める（住民の手当てが追い直す隔たりと同じ。residents.ts）。 */
const TEND_REACH = 24;

/** 静かな祈りの音の間（住民の弔い・清め・手当てと同じ）。 */
const PRAY_SOUND = 2;

/** 作業を進める（body.ts から毎 tick）。動く・斬る・避けると止まる。 */
export function updateChannel(g: Game, dt: number, interrupted: boolean): void {
  const c = g.body.channel;
  if (!c) return;
  if (interrupted || g.body.dead) {
    // 長さを越えて最後の一振りを待つ間に手を止めたら、そこで仕上げる（満ちた仕事を失わない）。
    if (!g.body.dead && c.t >= c.total && workTarget(g, c)) finishChannel(g);
    else g.body.channel = null;
    return;
  }
  const prev = c.t;
  c.t += dt;
  // 住民と同じ物を持ち、同じ拍子で動き、打つ瞬間（描く姿の「打つ」フレーム。motion.ts の heroWork）に住民と同じ音と屑を出す。
  // 打つ先がなくなった（住民が先に伐り尽くした・掘り尽くした・獲物や亡骸が運ばれた・建物が消えた）ら手を止める。
  const at = workTarget(g, c);
  if (!at) { g.body.channel = null; return; }
  const k = g.body, rate = CHANNEL_RATE[c.kind];
  const hit = rate != null && beatHit(prev * rate, c.t * rate);
  if (hit) {
    const back = Math.atan2(k.y - at.y, k.x - at.x);
    const ahead = (d: number) => ({ x: k.x + Math.cos(k.facing) * d, y: k.y + Math.sin(k.facing) * d });
    switch (c.kind) {
      case 'chop': g.play('chop', at.x, at.y, 0.5); g.addFx({ kind: 'chips', x: at.x, y: at.y, z: 9, life: 0.55, color: 'wood', angle: back }); break;
      case 'mine': case 'salvage': g.play('mine', at.x, at.y, 0.5); g.addFx({ kind: 'chips', x: at.x, y: at.y, z: c.kind === 'mine' ? 4 : 3, life: 0.55, color: 'stone', angle: back }); break;
      case 'clear': g.play('mine', at.x, at.y, 0.5); g.addFx({ kind: 'chips', x: at.x, y: at.y, z: 3, life: 0.55, color: (at as Building).type === 'wallstub' ? 'stone' : 'wood', angle: back }); break;
      case 'build': g.play('hammer', at.x, at.y, 0.45); break;
      case 'forge': {
        const b = at as Building;
        g.play('anvil', b.x, b.y, 0.35);
        g.addFx({ kind: 'spark', x: b.x + b.w * 0.1, y: b.y + b.d * 0.15, z: 8, life: 0.3 });
        break;
      }
      case 'tend': { const p = ahead(7); g.play('hoe', k.x, k.y, 0.3); g.addFx({ kind: 'chips', x: p.x, y: p.y, z: 1, life: 0.45, color: 'soil', angle: k.facing + Math.PI }); break; }
      case 'harvest': { const p = ahead(4); g.play('reap', k.x, k.y, 0.3); g.addFx({ kind: 'chips', x: p.x, y: p.y, z: 3, life: 0.45, color: 'straw', angle: k.facing + Math.PI }); break; }
      case 'herb': g.play('pick_up', at.x, at.y, 0.5); g.addFx({ kind: 'chips', x: at.x, y: at.y, z: 2, life: 0.4, color: 'leaf', angle: back }); break;
      case 'butcher': g.play('whittle', at.x, at.y, 0.35); break;
      case 'pyre': g.play('pick_up', at.x, at.y, 0.45); g.addFx({ kind: 'chips', x: at.x, y: at.y, z: 3, life: 0.5, color: 'wood', angle: back }); break;
    }
  }
  // 手当ての相手は、住民の手当てと同じく、手当ての間その場に立ち止まってこちらを向く。
  if (c.kind === 'tendwound') holdFor(g, at, k.x, k.y);
  if (c.kind === 'swear' || c.kind === 'unbind') {
    if (Math.floor(prev / 1.5) !== Math.floor(c.t / 1.5)) g.play('heal', k.x, k.y, 0.5);
  } else if (c.kind === 'tendwound' || c.kind === 'bury' || c.kind === 'cleanse' || c.kind === 'keep') {
    // 司祭の弔い・清めは、司祭の祈りの姿（motion.ts の heroWork）で両手を掲げた時に鳴らす。
    const priest = (c.kind === 'bury' || c.kind === 'cleanse') && heroOfGame(g)?.job === 'priest';
    if (priest ? prayChime(prev, c.t, true) : Math.floor(prev / PRAY_SOUND) !== Math.floor(c.t / PRAY_SOUND)) g.play('heal', at.x, at.y, 0.25);
  }
  // 鐘は、綱を引いて揺れを付けてから、終わりに鳴る（work.ts の finishBell）。
  // 道具を振る作業は、長さを越えた後の最初の打つ瞬間に仕上がる（振り上げた姿のまま、木が倒れたり品が出たりしない）。
  // 拍子がどうずれても一振り分を越えて待たない。
  const strikes = rate != null && c.kind !== 'tendwound'; // 手当ては手をかざすだけで、打つ瞬間がない
  if (c.t >= c.total && (!strikes || hit || c.t >= c.total + BEAT / rate)) finishChannel(g);
}

// ---- 番人と祭壇の主 ----

export function lordOf(g: Game, siteId: number): Undead | undefined {
  return g.undead.find((u) => u.kind === 'sourcelord' && u.leash === siteId && u.deadT <= 0 && u.burnT <= 0);
}

/**
 * 場所の強さ（0.8..1.4）：穢れの濃さで決める（遠さでは決めない）。始まりの濃さ（町の落ち方・古戦場・特別な場所）と、いまの濃さを半分ずつ効かせる。
 * 穢れは夜ごとに増えるので、いまの濃さだけで決めると、しばらく経った世界ではどの場所も一番強くなり、危なさが歴史から読めなくなる。
 * 再び穢れた場所は、その時の濃さが始まりより薄かった分を足す（戻った主が始まりの主より弱くならず、骨を弔えばそこから弱まるように）。
 */
export function sitePower(g: Game, s: Site): number {
  const from = Miasma.initialMiasma(g, s), now = Miasma.miasma(g, s);
  const over = (m: number) => Math.max(0, Math.min(1, (m - Miasma.ALTAR_AT) / (Miasma.MIASMA_MAX - Miasma.ALTAR_AT)));
  const back = g.siteState[s.id]?.defiledAt;
  return 0.8 + 0.3 * over(from) + 0.3 * over(back == null ? now : now + Math.max(0, from - back));
}

/** 場所の祭壇の主（特別な場所・歴史の場所は固有の主）。 */
export function bossOf(s: Site): BossDef | null {
  if (!s.special) return null;
  if (s.kind === 'knightgrave') return KNIGHTGRAVE_BOSS;
  if (s.kind === 'origin') return ORIGIN_BOSS;
  return SPECIALS[s.special as keyof typeof SPECIALS]?.boss ?? null;
}

/**
 * 生成した時の、ある落ち方の町の跡から、シードで一つを選ぶ（世界の乱数は使わない）。
 * 浄めた跡を候補から外すと並びが縮んで別の跡を指すので、浄めたかどうかは選んだ後に見る。
 */
function causeHome(g: Game, cause: string, salt: number, add: number): Site | undefined {
  const all = g.world.sites.slice(0, g.world.genSiteCount).filter((s) => s.kind === 'ruin' && s.source?.cause === cause);
  if (!all.length) return undefined;
  return all[new Rng((g.world.seed * salt + add) >>> 0).int(0, all.length - 1)];
}
/** 浄めた後は、獣や塊の骸はもう火に送られているので、再び穢れても戻らない。 */
function unpurified(g: Game, s: Site | undefined): Site | undefined {
  return s && !s.purified && !g.siteState[s.id]?.everPurified ? s : undefined;
}

/** 飢えの獣の生まれた場所：飢えで落ちた町の跡のうち、世界に一つ。浄めた後も同じ場所を返す。 */
export function famishedHome(g: Game): Site | undefined {
  return causeHome(g, 'famine', 48271, 977);
}
/** 飢えの獣のいる場所（浄めた後は undefined）。 */
export function famishedSite(g: Game): Site | undefined {
  return unpurified(g, famishedHome(g));
}

/** 疫病の塊の生まれた場所：疫病で落ちた町の跡のうち、世界に一つ。浄めた後も同じ場所を返す。 */
export function plagueHome(g: Game): Site | undefined {
  return causeHome(g, 'plague', 69621, 383);
}
/** 疫病の塊のいる場所（浄めた後は undefined）。 */
export function plagueSite(g: Game): Site | undefined {
  return unpurified(g, plagueHome(g));
}

/** 火を放った騎手の生まれた場所：大火で落ちた町の跡のうち、世界に一つ。浄めた後も同じ場所を返す。 */
export function riderHome(g: Game): Site | undefined {
  return causeHome(g, 'fire', 16807, 211);
}
/** 火を放った騎手のいる場所（浄めた後は undefined）。 */
export function riderSite(g: Game): Site | undefined {
  return unpurified(g, riderHome(g));
}

/** 守りを率いた者の生まれた場所：夜の群れで落ちた町の跡のうち、世界に一つ。浄めた後も同じ場所を返す。 */
export function wardenHome(g: Game): Site | undefined {
  return causeHome(g, 'horde', 39373, 571);
}
/** 守りを率いた者のいる場所（浄めた後は undefined）。 */
export function wardenSite(g: Game): Site | undefined {
  return unpurified(g, wardenHome(g));
}

/** 鳴り続ける鐘の生まれた場所：見捨てられた町の跡のうち、世界に一つ。浄めた後も同じ場所を返す。 */
export function tollerHome(g: Game): Site | undefined {
  return causeHome(g, 'abandoned', 44497, 727);
}
/** 鳴り続ける鐘のいる場所（浄めた後は undefined）。 */
export function tollerSite(g: Game): Site | undefined {
  return unpurified(g, tollerHome(g));
}
/** 家からこれより近い墓所には、墓所の主を置かない（暮らしはじめてすぐの近場に、主を置かない）。 */
const OSSUARY_HOME_R = 1100;
const ossuaryOf = new WeakMap<object, Site | null>();
/**
 * あふれた骨の眠る墓所：最初に落ちた町の墓所のうち、家の近くでないものから、シードで一つを選ぶ（世界に一つ）。
 * その町の墓所がどれも家の近くなら、次に落ちた町の墓所から選ぶ。浄めた後も同じ場所を返す。
 */
export function ossuaryHome(g: Game): Site | undefined {
  const w = g.world;
  let s = ossuaryOf.get(w);
  if (s === undefined) {
    s = null;
    const gen = w.sites.slice(0, w.genSiteCount);
    for (const t of w.history.towns.filter((o) => !o.home).sort((a, b) => a.order - b.order)) {
      const all = gen.filter((o) => o.kind === 'graveyard' && o.town === t.id && dist(o.x, o.y, w.vx, w.vy) > OSSUARY_HOME_R);
      if (!all.length) continue;
      s = all[new Rng((w.seed * 22861 + 419) >>> 0).int(0, all.length - 1)];
      break;
    }
    ossuaryOf.set(w, s);
  }
  return s ?? undefined;
}
/** あふれた骨のいる場所（浄めた後は undefined）。 */
export function ossuarySite(g: Game): Site | undefined {
  return unpurified(g, ossuaryHome(g));
}
/**
 * 主のいる場所：特別な場所・歴史の場所と、落ち方ごとの系統が生まれた町の跡と、あふれた骨の墓所（どれも世界に一つ）。
 * ほかの場所に主はいない。番人を退け、穢れの元を火に送って鎮める（kindleBlocker）。
 */
export function hasLord(g: Game, s: Site): boolean {
  return !!bossOf(s) || s === famishedSite(g) || s === plagueSite(g) || s === riderSite(g) || s === wardenSite(g) || s === tollerSite(g) || s === ossuarySite(g);
}

/** 主のいない場所の番人（倒れていない者。穢れの樹は数えない）。 */
export function siteGuards(g: Game, s: Site): Undead[] {
  return g.undead.filter((u) => u.leash === s.id && u.kind !== 'tree' && u.kind !== 'sourcelord' && u.deadT <= 0 && u.burnT <= 0);
}

/** 主人公が穢れの元の前に木を積める、前の立てる所からの距離。 */
const KINDLE_REACH = 30;

/** 主のいない場所で、主人公が穢れの元を火に送れない訳（送れれば null）。 */
export function kindleBlocker(g: Game, s: Site): string | null {
  if (hasLord(g, s) || !Miasma.sourceUp(g, s)) return '火に送る穢れの元はない';
  if (siteGuards(g, s).length) return '番人がまだいる';
  const f = g.world.sourceFront(s);
  if (dist(g.body.x, g.body.y, f.x, f.y) > KINDLE_REACH) return `${Miasma.sourceName(s)}の前まで寄る`;
  return null;
}

/** s の主が首切り役人か：処刑場の丘で、まだ一度も浄めていない間（浄めた後は骸がもう火に送られている。unpurified と同じ）。 */
export function headsmanSite(g: Game, s: Site): boolean {
  return s.special === 'gallows' && !s.purified && !g.siteState[s.id]?.everPurified;
}

/**
 * 首切り役人が首切り台の前に跪いて、自分の番を待っているか（寄れば立つ。描く時も同じ決めで見る）。
 */
export function headsmanWaits(g: Game, s: Site): boolean {
  if (!headsmanSite(g, s)) return false;
  const st = g.siteState[s.id];
  if (st?.calming || st?.remains || st?.lordDownDay === g.clock.day) return false;
  return hasLord(g, s) && Miasma.sourceUp(g, s) && !lordOf(g, s.id);
}

/**
 * 首切り役人の跪く所：首切り台の門の側（自分の番を待つ罪人の位置）。台がなければ穢れの元の前。
 * a は台から跪く所への向き（役人は台の方を向いて跪く）。
 */
export function headsmanKneel(g: Game, s: Site): { x: number; y: number; a: number } {
  const b = g.world.props.find((p) => p.kind === 'execution' && p.variant === EX_BLOCK && dist(p.x, p.y, s.x, s.y) < s.r);
  if (!b || !s.enclosure) { const f = g.world.sourceFront(s); return { ...f, a: Math.PI / 2 }; }
  const a = s.enclosure.gate;
  return { x: b.x + Math.cos(a) * 16, y: b.y + Math.sin(a) * 16, a };
}

/** 鐘の台の場所（穢れの元の脇の場面の物。なければ穢れの元の前）。鐘を背負う骸はここから起き上がる。 */
export function tollerFrame(g: Game, s: Site): { x: number; y: number } {
  const it = g.world.sceneItems.find((o) => o.thing === 'bellframe' && o.site === s.id && !o.cleared); // 集落に覆われて片付いた台は使わない
  return it ? { x: it.x, y: it.y } : g.world.sourceFront(s);
}

/**
 * 騎手が起きる前に巡る道のり：町の跡の通りを一本ずつ、広場から通りの先まで行って広場へ戻る。
 * 通りをなぞるのは、家の跡を突き抜けずに、通りの先から騎手の姿が見えるように。通りのない町は、穢れの元のまわりを回る。
 */
export function riderPatrol(g: Game, s: Site): { x: number; y: number }[] {
  const plan = g.world.towns.find((t) => t.siteId === s.id);
  const hub = plan ? { x: plan.square.x, y: plan.square.y } : { x: s.sourceX, y: s.sourceY };
  const out: { x: number; y: number }[] = [];
  for (const st of plan?.streets ?? []) {
    const da = dist(st.ax, st.ay, hub.x, hub.y), db = dist(st.bx, st.by, hub.x, hub.y);
    const far = da > db ? { x: st.ax, y: st.ay } : { x: st.bx, y: st.by };
    if (dist(far.x, far.y, s.x, s.y) > s.r) continue; // 町の外へ出る道（渡し場への下り道など）は巡らない
    out.push(far, hub);
  }
  if (out.length) return out;
  const R = s.r * 0.5;
  for (let i = 0; i < 6; i++) out.push({ x: s.sourceX + Math.cos((i / 6) * Math.PI * 2) * R, y: s.sourceY + Math.sin((i / 6) * Math.PI * 2) * R });
  return out;
}

/** 疫病の塊になる亡骸の山の真ん中（穢れの元の前に運び積まれた包みの場面。なければ undefined）。塊はここに起き上がる。 */
export function plagueHeap(g: Game, s: Site): { x: number; y: number } | undefined {
  const heap = g.world.sceneItems.filter((it) => it.thing === 'shrouded' && it.site === s.id);
  if (!heap.length) return undefined;
  return { x: heap.reduce((a, it) => a + it.x, 0) / heap.length, y: heap.reduce((a, it) => a + it.y, 0) / heap.length };
}
/** 疫病の塊の山が呻き声で気づかせる間（山からの距離）と、呻く間（秒）。 */
export const HEAP_NOTICE = 320, HEAP_GROAN = 4.5;

/** 祭壇の主の名前。 */
export function lordName(g: Game, s: Site): string {
  if (famishedSite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    return t ? `${townLabel(t)}の獣` : '飢えの獣';
  }
  // 首切り役人は、首の代わりに山羊の頭蓋を載せていて、倒すまでは悪魔のような姿でしか分からない（正体は一度倒して分かる）。
  if (headsmanSite(g, s)) return g.siteState[s.id]?.lordKnown ? '首切り役人' : '山羊の頭をした者';
  if (ossuarySite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    return t ? `${townLabel(t)}のあふれた骨` : 'あふれた骨';
  }
  if (tollerSite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    return t ? `${townLabel(t)}の鳴り続ける鐘` : '鳴り続ける鐘';
  }
  if (wardenSite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    return t ? `${townLabel(t)}の守りを率いた者` : '守りを率いた者';
  }
  if (riderSite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    // 大火が人の仕業だったことは、一度倒して分かる。それまでは燃える姿だけで呼ぶ。
    const known = !!g.siteState[s.id]?.lordKnown;
    const name = known ? '火を放った騎手' : '燃える騎手';
    return t ? `${townLabel(t)}${known ? 'に' : 'の'}${name}` : name;
  }
  if (plagueSite(g) === s) {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    return t ? `${townLabel(t)}に積まれた者たち` : '積まれた者たち';
  }
  if (!hasLord(g, s)) return '番人'; // 主のいない場所で挑む相手
  if (!s.special) return Miasma.hasSource(s) ? '穢れの主' : '祭壇の主';
  return g.world.loreOf(s)?.boss ?? bossOf(s)?.name ?? '祭壇の主';
}

/**
 * (x, y) で打ち倒した主のいる場所：いちばん近い、生きている主の場所。主が見つからなければ、(x, y) を番人の範囲に含む場所。
 */
export function lordSiteNear(g: Game, x: number, y: number): Site | undefined {
  let lord: Undead | undefined, ld = Infinity;
  for (const u of g.undead) {
    if (u.kind !== 'sourcelord' || u.leash == null || u.deadT > 0 || u.burnT > 0) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < ld) { ld = d; lord = u; }
  }
  if (lord && ld < 300) return g.world.sites[lord.leash!];
  let best: Site | undefined, bd = Infinity;
  for (const s of g.world.sites) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < leashRadius(s) + 60 && d < bd) { bd = d; best = s; }
  }
  return best;
}

/** 主に打ち倒された時の死因の文：どの場所の、何という主か（人物の記録に一生の終わりとして残るので、場所と主の名前で書く）。 */
export function lordDeathText(g: Game, s: Site | undefined): string {
  return s ? `${s.name}の${lordName(g, s)}に打ち倒された` : '穢れの主に打ち倒された';
}

/** 番人が離れない範囲（場所の中心から）。 */
export function leashRadius(s: Site): number {
  return s.r + 50;
}

function spawnAt(g: Game, kind: UndeadKind, x: number, y: number, siteId: number, power = 1): Undead | null {
  if (kind !== 'wraith' && g.world.nav[g.world.cellOf(x, y)] !== N_FREE) return null;
  const u = g.spawnUndead(kind, x, y, siteId);
  u.leash = siteId;
  if (power !== 1) {
    u.maxHp = Math.round(u.maxHp * power);
    u.hp = u.maxHp;
    u.power = power;
  }
  return u;
}

/** 祭壇の主が呼ぶ配下。 */
export function summonMinions(g: Game, lord: Undead): void {
  const s = g.world.sites[lord.leash!];
  const boss = bossOf(s);
  const n = boss ? boss.summonN : (lord.power ?? 1) > 1.1 ? 3 : 2;
  const kind = boss?.summon ?? 'zombie';
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 8; t++) {
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(18, 34);
      const x = lord.x + Math.cos(a) * d, y = lord.y + Math.sin(a) * d;
      if (spawnAt(g, kind, x, y, s.id)) {
        // 呼ばれた屍が地面から這い出す土埃（文字では書かない）。
        g.addFx({ kind: 'dust', x, y, z: 2, life: 0.9 });
        g.addFx({ kind: 'dust', x: x + 4, y: y + 1, z: 6, life: 0.7 });
        break;
      }
    }
  }
  g.play('undead_groan', lord.x, lord.y, 1.2);
}

/** 主人公や、昼に番人を減らしに行く NPC の騎士が近づくと、番人が出る。 */
function updateSites(g: Game): void {
  const sourceUp = (sourceUp_ ??= Miasma.sourceUp);
  const k = g.body;
  const day = g.clock.day;
  const knights: { x: number; y: number }[] = [];
  if (!k.dead) knights.push(k);
  for (const n of g.npcs) if (npcAfoot(g, n) && (n.patrol >= 0 || n.duel != null)) knights.push(n);
  if (!knights.length) return;
  // 主人公と共に祭壇の主に挑んでいる騎士（場所ごとに騎士の一覧をなめ直さない）。
  let duels: { x: number; y: number; duel: number }[] | null = null;
  for (const n of g.npcs) if (n.duel != null && !n.dead) (duels ??= []).push({ x: n.x, y: n.y, duel: n.duel });
  const far = Math.max(110 + LORD_WAKE, RIDER.hear, WARDEN.see, TOLLER.hear, OSSUARY.hear, HEADSMAN.wake + PLAZA_R);
  for (const s of g.world.sites) {
    // 騎士が届き得る所だけ、どの主がいるかを調べる。祭壇のずれは縦と横を足せば直線距離を覆える。
    // 一騎打ちの騎士は下で別に調べるので、ここで遠い場所を除かない。
    let closest = Infinity;
    if (!duels) {
      const x = s.x, y = s.y;
      for (let i = 0; i < knights.length; i++) {
        const kn = knights[i];
        closest = Math.min(closest, Math.max(Math.abs(kn.x - x), Math.abs(kn.y - y)));
      }
      if (closest > s.r + far + Math.abs(s.sourceX - x) + Math.abs(s.sourceY - y)) continue;
    }
    visit(s, closest);
  }

  // 主の判定で使う関数が場所を参照する。遠い場所にまで毎フレームその参照を残す領域を作らずに済むよう、ここで分ける。
  function visit(s: Site, closest: number): void {
    const cause = s.kind === 'ruin' ? s.source?.cause : undefined;
    const rider = cause === 'fire' && riderSite(g) === s;
    const warden = cause === 'horde' && wardenSite(g) === s;
    const bell = cause === 'abandoned' && tollerSite(g) === s;
    const bones = s.kind === 'graveyard' && ossuarySite(g) === s;
    if (!duels) {
      const reach = rider ? s.r + RIDER.hear : warden ? s.r + WARDEN.see : bell ? s.r + TOLLER.hear : bones ? s.r + OSSUARY.hear + Math.hypot(s.sourceX - s.x, s.sourceY - s.y) : s.r + 110 + LORD_WAKE + Math.hypot(s.sourceX - s.x, s.sourceY - s.y);
      if (closest >= reach) return;
    }
    if (!sourceUp(g, s)) return;
    const st = g.siteState[s.id];
    let dSite = 1e9;
    for (const kn of knights) dSite = Math.min(dSite, dist(kn.x, kn.y, s.x, s.y));
    // 番人：近づいた日に一度だけ出る。前の日の番人は土に還る。飢えの獣は一騎打ちなので番人を出さない。
    const famished = cause === 'famine' && famishedSite(g) === s;
    const plague = cause === 'plague' && plagueSite(g) === s;
    if (dSite < s.r + 110 && st.guardDay !== day && !famished && !plague && !rider && !warden && !bell && !bones) { // 疫病の塊は自分で膨れ屍を生むので、番人を出さない
      st.guardDay = day;
      for (const u of g.undead) if (u.leash === s.id && u.kind !== 'sourcelord' && u.kind !== 'tree' && u.deadT <= 0) u.deadT = 2.4;
      // 穢れの樹：場所のおよそ半分に一本。倒すまで、昼も夜も立っている。
      if (hasTree(g, s) && !st.treeDown && !g.undead.some((u) => u.kind === 'tree' && u.leash === s.id && u.deadT <= 0)) spawnTree(g, s);
      const n = Math.min(5, 2 + Math.floor(day / 3)) + (s.special ? 1 : 0);
      const b = s.biome ?? -1;
      // 古戦場は骸骨兵が、沼は死霊が多い。
      const pSkel = (b === B_BATTLE || s.special === 'swords' ? 0.7 : 0.35) * Math.min(1.6, g.world.mods.skeletonMul);
      const pWraith = b === B_SWAMP || s.special === 'lamp' || s.special === 'hangtree' ? 0.25 : 0;
      for (let i = 0; i < n; i++) {
        const r = g.rng.next();
        const kind: UndeadKind = day >= 3 && r < pWraith ? 'wraith' : day >= 4 - g.world.mods.earlySkeleton && r < pWraith + pSkel ? 'skeleton' : 'zombie';
        // 柵と堀に囲まれた丘は、番人を門の外・門の内・頂の手前の持ち場に順に置く（裏手の切れ目には置かない）。
        const posts = s.enclosure ? guardPosts(s, headsmanSite(g, s)) : null, post = posts ? posts[i % posts.length] : null;
        for (let t = 0; t < 10; t++) {
          // 持ち場の際に物がある時（首切り台・絞首台・水）は、少し離れた所まで探す。
          const a = g.rng.range(0, Math.PI * 2), d = post ? g.rng.range(0, t < 5 ? 14 : 44) : g.rng.range(s.r * 0.2, s.r * 0.7);
          const cx = post ? post.x : s.x, cy = post ? post.y : s.y;
          const u = spawnAt(g, kind, cx + Math.cos(a) * d, cy + Math.sin(a) * d, s.id);
          if (u) {
            // 土地ごとの変わり種（枝絡みは番人にはしない）。
            if (kind === 'zombie') { const v = variantFor(g, s.biome, u.x, u.y); if (v !== 'thorn') applyVariant(g, u, v); }
            // 持ち場の番人は、持ち場のまわりだけを追い、追い終えたら持ち場へ戻る。
            // 首切り役人の丘の門の外の番人は、柵の手前までしか追わない（門を抜けた先は役人との一騎打ち）。
            if (post) u.anchor = { x: post.x, y: post.y, r: headsmanSite(g, s) ? HEADSMAN_POST_R : POST_R };
            break;
          }
        }
      }
    }
    // 祭壇の主：祭壇に近づくと現れる（倒した日のうちは現れない）。主人公と共に挑む NPC の騎士が近づいても。
    // 場所の目印は大きく（巨人の肋骨は半径が LORD_WAKE を超える）、その真ん中からは測れない。目印のどの側から近づいても、
    // 縁に寄れば起きる（調べるのも、どの側の縁からでもできる）。前の立てる所（主が現れる所）に近づいても起きる。
    // 縁は外接する円でなくモデルの形で見る（細長い目印の短い辺の側では、外接する円は形よりずっと外にある）。
    const mReach = g.world.markReach(s), front = mReach > 0 ? g.world.sourceFront(s) : null, mi = g.world.markIndex(s);
    const nearSource = (x: number, y: number) => front
      ? (dist(x, y, s.x, s.y) < mReach + MARK_WAKE && g.world.nearProp(mi, x, y, MARK_WAKE)) || dist(x, y, front.x, front.y) < LORD_WAKE
      : dist(x, y, s.sourceX, s.sourceY) < LORD_WAKE;
    // 疫病の塊の山は、起きる前、近づく者に低く呻く（夜、灯りの外でも気づける印）。山の方から、決まった間で聞こえる。
    if (plague && !k.dead && !lordOf(g, s.id) && st.lordDownDay !== day) {
      const h = plagueHeap(g, s), d = h ? dist(k.x, k.y, h.x, h.y) : 1e9;
      const n = Math.floor(g.clock.t / HEAP_GROAN);
      if (h && d < HEAP_NOTICE && n !== g.heapGroan) { g.heapGroan = n; g.play('undead_groan', h.x, h.y, 0.5 + 0.6 * (1 - d / HEAP_NOTICE)); }
    }
    // 首切り役人は、起きる前から首切り台の前に跪いて自分の番を待っていて、遠くから見える（気づける印）。
    // 台か目印に寄ると立ち上がる。手下は呼ばない一騎打ち（門と刑場の番人は持ち場に残る）。
    if (headsmanSite(g, s)) {
      if (headsmanWaits(g, s)) {
        // 首切り台に寄るか、ほかの主と同じく目印のどの側の縁に寄っても立つ（目印を調べに来た者を見逃さない）。
        // 台に寄るのは柵の内からだけ数える（門の外で番人と戦う間に立たない）。
        const kn = headsmanKneel(g, s), fenceR = s.enclosure?.r ?? s.r;
        const wakeBy = (x: number, y: number) => (dist(x, y, kn.x, kn.y) < HEADSMAN.wake && dist(x, y, s.x, s.y) < fenceR) || nearSource(x, y);
        const who = !k.dead && wakeBy(k.x, k.y) ? k : duels?.find((o) => o.duel === s.id && wakeBy(o.x, o.y));
        if (who) {
          const pw = sitePower(g, s);
          const lord = spawnAt(g, 'sourcelord', kn.x, kn.y, s.id, pw) ?? spawnAt(g, 'sourcelord', g.world.sourceFront(s).x, g.world.sourceFront(s).y, s.id, pw);
          if (lord) {
            lord.form = 'headsman';
            lord.maxHp = lord.hp = Math.round(lord.maxHp * HEADSMAN.hp);
            lord.spd = HEADSMAN.speed;
            lord.heading = Math.atan2(who.y - lord.y, who.x - lord.x);
            // 跪いた姿から立ち上がる間は動かない。
            lord.rising = true;
            lord.staggerT = HEADSMAN.stand;
            g.play('creak', lord.x, lord.y, 1);
            announceLord(g, lord, s);
          }
        }
      }
      return;
    }
    // 鳴り続ける鐘は、起きる前から台の鐘がひとりでに決まった間で鳴り、遠くから聞こえる（気づける印）。
    // 台に寄ると、綱を握ったまま倒れていた骸が、鐘を背負って起き上がる。
    if (bell) {
      const fr = tollerFrame(g, s);
      if (st.lordDownDay !== day && !lordOf(g, s.id)) {
        const d = k.dead ? 1e9 : dist(k.x, k.y, fr.x, fr.y), n = Math.floor(g.clock.t / TOLLER.every);
        if (d < s.r + TOLLER.hear && n !== g.bellToll) { g.bellToll = n; g.play('great_bell', fr.x, fr.y, 0.4 + 0.6 * (1 - d / (s.r + TOLLER.hear))); }
        const wakeBy = (x: number, y: number) => dist(x, y, fr.x, fr.y) < TOLLER.wake;
        if ((!k.dead && wakeBy(k.x, k.y)) || duels?.some((o) => o.duel === s.id && wakeBy(o.x, o.y))) {
          const pw = sitePower(g, s);
          const lord = spawnAt(g, 'sourcelord', fr.x, fr.y + 12, s.id, pw) ?? spawnAt(g, 'sourcelord', g.world.sourceFront(s).x, g.world.sourceFront(s).y, s.id, pw);
          if (lord) {
            lord.form = 'toller';
            lord.maxHp = lord.hp = Math.round(lord.maxHp * TOLLER.hp);
            lord.spd = TOLLER.speed;
            lord.heaveCd = 1.5; // 起き上がってすぐには鳴らさない
            announceLord(g, lord, s);
          }
        }
      }
      return;
    }
    // あふれた骨は、起きる前、霊廟の戸口からあふれた骨の山が、近くに人がいるとときどき崩れ動き、乾いた骨の音を立てる（気づける印）。
    // 山に寄ると、骨が寄り集まって大きな人の形に立ち上がる。
    if (bones) {
      const f = g.world.sourceFront(s);
      if (st.lordDownDay !== day && !lordOf(g, s.id)) {
        const d = k.dead ? 1e9 : dist(k.x, k.y, f.x, f.y), n = Math.floor(g.clock.t / OSSUARY.every);
        if (d < OSSUARY.hear && n !== g.boneRattle) {
          g.boneRattle = n;
          g.play('skeleton_rattle', f.x, f.y, 0.4 + 0.6 * (1 - d / OSSUARY.hear));
          g.addFx({ kind: 'dust', x: f.x + g.rng.range(-8, 8), y: f.y + g.rng.range(-3, 3), z: 2, life: 0.7 });
        }
        const wakeBy = (x: number, y: number) => dist(x, y, f.x, f.y) < OSSUARY.wake;
        if ((!k.dead && wakeBy(k.x, k.y)) || duels?.some((o) => o.duel === s.id && wakeBy(o.x, o.y))) {
          const pw = sitePower(g, s);
          const lord = spawnAt(g, 'sourcelord', f.x, f.y, s.id, pw) ?? spawnAt(g, 'sourcelord', s.x, s.y, s.id, pw);
          if (lord) {
            lord.form = 'ossuary';
            lord.maxHp = lord.hp = Math.round(lord.maxHp * OSSUARY.hp);
            lord.spd = OSSUARY.speed;
            lord.spillCd = OSSUARY.spillFirst;
            // 骨が寄り集まって立ち上がる間は動かない。
            lord.rising = true;
            lord.staggerT = OSSUARY.stand;
            g.play('skeleton_rattle', f.x, f.y, 1.2);
            g.addFx({ kind: 'dust', x: f.x, y: f.y, z: 4, life: 1.1 });
            announceLord(g, lord, s);
          }
        }
      }
      return;
    }
    // 守りを率いた者は、近づく者がいると、穢れの元の前に列を組んだ骸骨兵と長が現れ、遠くから見える（気づける印）。起きるのは寄った時。
    if (warden) {
      const see = (x: number, y: number) => dist(x, y, s.x, s.y) < s.r + WARDEN.see;
      // 列は、来た者のうち町にいちばん近い者の方を向く（主人公が遠くにいて、挑む騎士だけが来た時も）。
      const comers = [...(!k.dead && see(k.x, k.y) ? [k] : []), ...(duels ?? []).filter((n) => n.duel === s.id && see(n.x, n.y))];
      const from = comers.sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0];
      if (from && st.lordDownDay !== day && !lordOf(g, s.id)) spawnWarden(g, s, from);
      return;
    }
    // 火を放った騎手は、近づく者がいると焼けた町の通りを巡りはじめ、蹄の音が聞こえる（気づける印）。起きるのは騎手が見つけた時。
    if (rider) {
      // 現れるのは、主人公か、共に挑む騎士が来た時だけ（巡回の騎士だけでは起きない。ほかの主と同じ）。
      const hear = (x: number, y: number) => dist(x, y, s.x, s.y) < s.r + RIDER.hear;
      const come = (!k.dead && hear(k.x, k.y)) || !!duels?.some((n) => n.duel === s.id && hear(n.x, n.y));
      if (come && st.lordDownDay !== day && !lordOf(g, s.id)) {
        // 道のりのどこかに立てなければ、穢れの元の前、穢れの元の順に試す（通りの先が塞がれていても現れる）。
        const path = riderPatrol(g, s), pw = sitePower(g, s);
        let lord: Undead | null = null, at = 0;
        for (; at < path.length && !lord; at++) lord = spawnAt(g, 'sourcelord', path[at].x, path[at].y, s.id, pw);
        const f = g.world.sourceFront(s);
        lord ??= spawnAt(g, 'sourcelord', f.x, f.y, s.id, pw) ?? spawnAt(g, 'sourcelord', s.sourceX, s.sourceY, s.id, pw);
        if (lord) {
          lord.form = 'rider';
          lord.maxHp = lord.hp = Math.round(lord.maxHp * RIDER.hp);
          lord.patrol = path.length ? at % path.length : 0;
        }
      }
      return;
    }
    // 飢えの獣は、起きる前から穢れの元の前で骸を食らっていて、遠くから見える（気づける印）。
    const seen = famished && dist(k.x, k.y, s.sourceX, s.sourceY) < FAMISHED.see;
    const wake = (!k.dead && nearSource(k.x, k.y)) || !!duels?.some((n) => n.duel === s.id && nearSource(n.x, n.y)) || seen;
    if (wake && st.lordDownDay !== day && !lordOf(g, s.id) && hasLord(g, s)) {
      const boss = bossOf(s);
      const pw = sitePower(g, s) * (boss?.dmg ?? 1);
      const f = g.world.sourceFront(s);
      // 飢えの獣は、穢れの元に近い骸のそばで食らっている。
      const meal = famished ? Miasma.bonesOf(g, s).filter((r) => r.starved).sort((a, b) => dist(a.x, a.y, f.x, f.y) - dist(b.x, b.y, f.x, f.y))[0] : undefined;
      // 疫病の塊は、穢れの元の前の亡骸の山があった所（山の真ん中）に起き上がる（穢れの元のすぐ前だと、大きな体が穢れの元に隠れた）。
      const at = meal ? { x: meal.x, y: meal.y + FAMISHED.reach } : (plague ? plagueHeap(g, s) : null) ?? f; // 獣は頭が骸に届く所
      const lord = spawnAt(g, 'sourcelord', at.x, at.y, s.id, pw) ?? spawnAt(g, 'sourcelord', f.x, f.y, s.id, pw) ?? spawnAt(g, 'sourcelord', s.sourceX, s.sourceY, s.id, pw);
      if (lord && famished) {
        lord.form = 'famished';
        lord.maxHp = lord.hp = Math.round(lord.maxHp * FAMISHED.hp);
        lord.spd = FAMISHED.speed;
        lord.feeding = !nearSource(k.x, k.y);
        lord.fedAt = FAMISHED.eatAt[0];
        lord.power = (lord.power ?? 1) * (1 + FAMISHED.fedDmg) ** (st.fed ?? 0); // 前に食べた分の強さは残る
        if (meal) lord.heading = Math.atan2(meal.y - lord.y, meal.x - lord.x);
      }
      if (lord && plague) {
        lord.form = 'plague';
        lord.maxHp = lord.hp = Math.round(lord.maxHp * PLAGUE.hp);
        lord.spd = PLAGUE.speed;
        lord.spawnT = PLAGUE.spawnFirst;
      }
      if (lord) {
        if (boss && !famished && !plague) {
          lord.boss = s.special;
          lord.maxHp = Math.round(lord.maxHp * (boss.hp / boss.dmg));
          lord.hp = lord.maxHp;
          lord.spd = boss.speed;
          if (boss.guard) lord.guard = lord.maxGuard = boss.guard;
        }
        if (!lord.feeding) announceLord(g, lord, s);
      }
    }
  }
}

/** 守りを率いた者と、その列を穢れの元の前に置く。列は来る者の方を向き、長はその後ろに立つ。 */
function spawnWarden(g: Game, s: Site, from: { x: number; y: number }): void {
  const f = g.world.sourceFront(s), pw = sitePower(g, s);
  const a = Math.atan2(from.y - f.y, from.x - f.x);
  const lord = spawnAt(g, 'sourcelord', f.x, f.y, s.id, pw) ?? spawnAt(g, 'sourcelord', s.sourceX, s.sourceY, s.id, pw);
  if (!lord) return;
  lord.form = 'warden';
  lord.maxHp = lord.hp = Math.round(lord.maxHp * WARDEN.hp);
  lord.post = { x: lord.x, y: lord.y, a };
  lord.guard = lord.maxGuard = WARDEN.guard; // 前に掲げた扉で、正面からの一撃を受ける
  lord.standing = true;
  lord.heading = a;
  // 列の数は、場所の穢れの濃さで増える（従える主は手下が多い）。
  const n = Math.max(WARDEN.min, Math.min(WARDEN.max, Math.round(WARDEN.min + ((Miasma.miasma(g, s) - 40) / 60) * (WARDEN.max - WARDEN.min))));
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * WARDEN.gap;
    const x = lord.x + Math.cos(a) * WARDEN.front - Math.sin(a) * off, y = lord.y + Math.sin(a) * WARDEN.front + Math.cos(a) * off;
    const u = spawnAt(g, 'skeleton', x, y, s.id) ?? spawnAt(g, 'skeleton', lord.x + Math.cos(a) * 12, lord.y + Math.sin(a) * 12, s.id);
    if (!u) continue;
    u.rank = { lord: lord.id, slot: i, n };
    u.heading = a;
  }
}

/** 主が起きて、名前と叫びで知らせる。 */
export function announceLord(g: Game, lord: Undead, s: Site): void {
  // 飢えの獣では、出現と、食事を止めて主人公に気づく瞬間が異なる。
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'lordAwake', kind: lord.form ?? lord.boss ?? lord.kind, actor: lord.id, x: lord.x, y: lord.y });
  g.play('wraith_shriek', lord.x, lord.y, 1.2);
  g.shake = Math.max(g.shake, 0.4);
  g.addFx({ kind: 'text', x: lord.x, y: lord.y, z: 48, life: 2, text: lordName(g, s), color: '#c8b0a0' });
  // 起こした者をすぐ狙う。標的は決まった間ごとに選び直すが、その間の始まりは死者ごとに乱数でずらしてあるので、
  // 待たせると、起きてから向かってくるまでの間が乱数の流れ次第になる。
  // 起こした者を先に狙わせた主（騎手・長）は、選び直す間合いの外で見つけた者を追うので、その狙いは消さない。
  if (lord.targetKind === 'none') chooseTarget(g, lord);
}

/**
 * 主が討たれた（手で倒された時だけ。浄化で焼け崩れた時は呼ばない）。at は骸が滑り終えて止まる所、byHero は主人公のとどめか。
 * 共に挑んでいた NPC の騎士がとどめを刺したら、その騎士が討ったことにする（主人公は「共に討った」）。
 */
export function onLordDown(g: Game, u: Undead, at: { x: number; y: number }, byHero: boolean): void {
  const s = g.world.sites[u.leash!];
  // 同じフレームで鎮まっていれば、骸は残らない（lordFell も何もしない）ので、手柄も知らせも出さない。
  if (!s || !Miasma.sourceUp(g, s)) return;
  g.siteState[s.id].lordDownDay = g.clock.day;
  quellBy(g, s, { x: at.x, y: at.y, rot: u.heading }, byHero);
  if (dist(g.body.x, g.body.y, at.x, at.y) < s.r + 200) g.toasts.push(`${lordName(g, s)}の骸が残った。F で火に送れ。`);
}

/**
 * 主を討った・番人を退けた場所を鎮まりかけにし、手柄を残す。斬り合いの騎士がいれば、とどめや火を付けはじめたのが主人公の手でも、
 * 騎士と共に鎮めた手柄にする（主人公が離れていれば、騎士が一人で）。
 */
export function quellBy(g: Game, s: Site, at: { x: number; y: number; rot: number }, byHero: boolean): void {
  const lordful = hasLord(g, s);
  const duel = g.npcs.find((n) => n.duel === s.id && !n.dead);
  const r = duel?.rid != null ? g.resident(duel.rid) : undefined;
  Miasma.lordFell(g, s, at, duel ? duel.name : byHero ? null : false, duel ? r?.id : undefined);
  if (!duel) return;
  const what = lordful ? `${s.name}の主を` : `${s.name}の番人を`, did = lordful ? '討った' : '退けた';
  if (r) { practice(g, r, 'fight', 200); g.note(r, `${what}、共に戦った者と${did}。`); }
  const h = heroOfGame(g);
  if (h && dist(g.body.x, g.body.y, at.x, at.y) < s.r + 500) {
    heroMark(g, 'altarWith');
    g.note(h, `騎士${duel.name}と共に、${what}${did}。`);
    const d = g.deeds[g.deeds.length - 1];
    if (d?.kind === 'altar' && d.site === s.id) d.withHero = true;
  }
}

// ---- 浄化した場所の畑 ----

/** 柵の外の畑（浄化した場所に作った物）か。 */
export function isOutsideFarm(g: Game, b: Building): boolean {
  const s = g.settlement(b.sid);
  return b.type === 'farm' && !!s && dist(b.x, b.y, s.x, s.y) > FIELD_R;
}

/** 夜明け：昨夜その集落にアンデッドが来ていれば、柵の外の畑が荒らされることがある。 */
export function trampleOutsideFarms(g: Game, st: Settlement, spawned: number): void {
  if (spawned <= 0) return;
  let n = 0;
  for (const b of g.bOf(st)) {
    if (!isOutsideFarm(g, b) || b.progress < 1) continue;
    if (!g.rng.chance(0.3)) continue;
    b.growth = Math.max(0, (b.growth ?? 0) - 0.6);
    b.hp = Math.max(1, b.hp - b.maxHp * 0.4);
    // 踏み荒らした跡を、次の日の終わりまで畑に残す。
    b.trampledDay = g.clock.day;
    n++;
  }
  // できごとには、一晩に一行だけ（荒らされた畑の数）。
  if (n) g.report(st, `柵の外の畑が${n > 1 ? `${KANJI_N[Math.min(n, KANJI_N.length - 1)]}面` : ''}、夜のうちに荒らされていた。`, 'bad');
}
const KANJI_N = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function update(g: Game): void {
  depositIfHome(g);
  updateSites(g);
}
