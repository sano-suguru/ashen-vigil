import * as Eq from './equipment';
// 主人公が、住民の仕事を自分でする。行いそのものが技を育てる。
//   耕す（畑の世話・刈り入れ）・集める（木を伐る・石を割る）・狩る（獲物を捌く）・建てる（建てる・直す）・
//   鍛える（自分で武具を打つ）・治す（手当て）・弔う（自分で弔う・清める）・墓守の見守り・鐘つきの鐘。
//   誓いを立てる・立て直す・解くもここ。どれも手を動かす作業（チャンネル）で、動くと止まる。
import { capOf } from './downed';
import type { Game } from './game';
import type { Building, Settlement, Corpse, GearSlot, Resident, Site } from './types';
import { dist } from '../core/math';
import { seasonOf } from './time';
import { BUILD_DEFS, isStanding, isHall, nameOf } from './buildings';
import { workMul } from './character';
import { practice, skill, yieldMul } from './skills';
import { GEAR, forgeIron, smithyTier, roomFor, carryText, RES_NAMES, trimGifts, knightForgeIron, postponeKnightForge, smithy } from './expedition';
import { chapelOf, chapelStanding, hallOf, settlementAt, ringBell } from './settlement';
import * as Hero from './hero';
import * as Funeral from './funeral';
import * as Miasma from './miasma';
import * as Residents from './residents';
import { repairCost, repairRes, afterHarvest, kindle } from './village';
import * as Events from './events';
import * as Oath from './oath';
import { tally } from './tally';
import * as Keepsakes from './keepsakes';

export const WORK_TIME: Record<string, number> = {
  tend: 4, harvest: 5, chop: 5, mine: 5, butcher: 3, build: 5, forge: 30, tendwound: 4, bury: 8, cleanse: 8, keep: 4, bell: 3, unbind: 6, swear: 6,
};

/** 技の名前つきの「できない」理由。 */
function need(_id: Parameters<typeof skill>[1], at: number, name: string): string {
  return `「${name}」が ${at} になればできる`;
}

function hero(g: Game): Resident | undefined {
  return Hero.heroOf(g);
}

/** 打つ先・向かう先の方を向く（手作業の姿は、住民と同じく相手の方へ振る）。 */
function face(g: Game, x: number, y: number): void {
  if (Math.hypot(x - g.body.x, y - g.body.y) > 0.5) g.body.facing = Math.atan2(y - g.body.y, x - g.body.x);
}

function start(g: Game, kind: NonNullable<Game['body']['channel']>['kind'], id: number, extra: Partial<NonNullable<Game['body']['channel']>> = {}): void {
  g.body.channel = { kind, id, t: 0, total: WORK_TIME[kind] ?? 4, ...extra };
}

// ---- 耕す ----

/** 畑でできること。 */
export function farmBlocker(g: Game, b: Building): string | null {
  if (b.type !== 'farm' || b.progress < 1 || b.broken) return 'まだ畑になっていない。';
  if (g.night) return '夜は畑に出られない。';
  if ((b.growth ?? 0) >= 1) return null;
  if (seasonOf(g.cal, g.clock.day) === 3 && skill(hero(g), 'farm') < 60) return `冬の畑は凍っている（${need('farm', 60, '耕す')}）`;
  if (g.world.blightAt(b.x, b.y)) return '穢れた地面では何も実らない。';
  return null;
}

export function startFarm(g: Game, b: Building): string | null {
  const why = farmBlocker(g, b);
  if (why) return why;
  // 住民と同じく、畝に沿って畑の真ん中の側を向く（畝は畑のモデルの横の向き）。
  const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
  const side = (b.x - g.body.x) * ca + (b.y - g.body.y) * sa >= 0 ? 1 : -1;
  g.body.facing = Math.atan2(sa * side, ca * side);
  start(g, (b.growth ?? 0) >= 1 ? 'harvest' : 'tend', b.id);
  return null;
}

function finishFarm(g: Game, b: Building | undefined, harvest: boolean): void {
  const r = hero(g);
  if (!b || !r) return;
  const s = g.settlement(b.sid);
  if (harvest && (b.growth ?? 0) >= 1 && s) {
    const bonus = skill(r, 'farm') >= 30 ? 1.25 : 1;
    const amt = Math.round((seasonOf(g.cal, g.clock.day) === 2 ? 12 : 9) * workMul(g, s, 'farm') * yieldMul(r, 'farm') * bonus);
    b.growth = 0;
    Residents.harvestFx(g, b.x, b.y);
    s.stock.food += amt;
    tally(s, 'harvest', amt);
    practice(g, r, 'farm', 60);
    g.addFx({ kind: 'text', x: b.x, y: b.y, z: 20, life: 1.4, text: `食料 +${amt}` });
    Hero.mark(g, 'harvest');
    first(g, r, 'harvest', '初めて、自分の手で畑を刈り入れた。');
    afterHarvest(g, b);
    return;
  }
  b.growth = Math.min(1, (b.growth ?? 0) + 0.07 * (1 + skill(r, 'farm') / 200));
  practice(g, r, 'farm', 40);
  // 鍬の音は一振りごとに鳴っている（expedition.ts の updateChannel）ので、終わりには重ねない。
}

// ---- 集める ----

export function startGather(g: Game, i: number): string | null {
  const p = g.world.props[i];
  if (!p || p.amount <= 0) return 'もう何も取れない。';
  if (!roomFor(g, p.kind === 'rock' ? 'stone' : 'wood')) return `これ以上は持てない。（${carryText(g)}）`;
  // 幹（岩）の方を向いて振る。
  g.body.facing = Math.atan2(p.y - g.body.y, p.x - g.body.x);
  start(g, p.kind === 'rock' ? 'mine' : 'chop', i);
  return null;
}

function finishGather(g: Game, i: number, rock: boolean): void {
  const r = hero(g);
  const p = g.world.props[i];
  if (!r || !p || p.amount <= 0) return;
  const s = settlementOf(g);
  const base = rock ? 3 : 5;
  const m = (s ? workMul(g, s, rock ? 'stone' : 'wood') : 1) * yieldMul(r, 'gather') * (skill(r, 'gather') >= 30 ? 1.5 : 1);
  // 持ちきれない分は失う（木は一振り分減る）。地面に残して拾い直す仕組みは持たない（木も岩もそばにあり、袋を空けて戻って伐り直せば同じ）。
  // 満ちていれば伐り始められない（startGather）。
  const amt = Math.min(roomFor(g, rock ? 'stone' : 'wood'), Math.max(1, Math.round(base * m)));
  if (amt <= 0) return;
  p.amount--;
  if (p.amount <= 0) {
    if (p.kind === 'tree') p.kind = 'stump';
    const idx = i;
    g.world.clearProp(idx);
    g.flowDirty = true; // 屍者の進路も、開いた所を通るよう計算し直す
  }
  const res = rock ? 'stone' : 'wood';
  g.body.carrying[res] = (g.body.carrying[res] ?? 0) + amt;
  practice(g, r, 'gather', 50);
  // 一振りごとに斧・つるはしの音が鳴っている（updateChannel）ので、伐り終わりには重ねない（溜めの姿で音が鳴らないように）。
  g.addFx({ kind: 'text', x: p.x, y: p.y, z: 20, life: 1.4, text: `${RES_NAMES[res]} +${amt}` });
  first(g, r, rock ? 'mine' : 'chop', rock ? '初めて、自分の手で石を割った。' : '初めて、自分の手で木を伐った。');
}

// ---- 狩る ----

export function startButcher(g: Game, id: number): string | null {
  const a = g.animals.find((o) => o.id === id);
  if (!a || a.state !== 'down') return '獲物はもうない。';
  if (!roomFor(g, 'food')) return `これ以上は持てない。（${carryText(g)}）`;
  face(g, a.x, a.y);
  start(g, 'butcher', id);
  return null;
}

function finishButcher(g: Game, id: number): void {
  const r = hero(g);
  const a = g.animals.find((o) => o.id === id);
  if (!r || !a) return;
  const s = settlementOf(g);
  const base = a.kind === 'boar' ? 10 : a.kind === 'deer' ? 8 : 3;
  const m = (s ? workMul(g, s, 'hunt') : 1) * yieldMul(r, 'hunt') * (skill(r, 'hunt') >= 30 ? 1.4 : 1);
  const amt = Math.min(roomFor(g, 'food'), Math.max(1, Math.round(base * m))); // 持ちきれない分は置いていく
  if (amt <= 0) return;
  g.animals = g.animals.filter((o) => o !== a);
  g.body.carrying.food = (g.body.carrying.food ?? 0) + amt;
  practice(g, r, 'hunt', 60);
  Hero.mark(g, 'hunt');
  g.addFx({ kind: 'text', x: a.x, y: a.y, z: 20, life: 1.4, text: `食料 +${amt}` });
  g.play('pick_up', a.x, a.y);
  first(g, r, 'hunt', `初めて、自分の手で獲物を仕留めた。（${a.kind === 'boar' ? '猪' : a.kind === 'deer' ? '鹿' : '兎'}）`);
}

/** 獲物に攻撃を当てた（body.ts から）：「狩る」が少し育つ。 */
export function onHuntHit(g: Game): void {
  const r = hero(g);
  if (r) practice(g, r, 'hunt', 4);
}

// ---- 建てる ----

export function buildBlocker(g: Game, b: Building): string | null {
  const s = g.settlement(b.sid);
  if (!s || s.fallen) return '';
  if (g.night) return '夜は建てられない。';
  if (b.progress < 1) {
    if (!b.supplied && !Residents.payFor(g, s, b, null)) return '資材が足りない。';
    return null;
  }
  if (b.upgrade) return '増築は大工に任せる。';
  if (!b.broken && b.hp >= b.maxHp) return '傷んでいない。';
  if (b.broken && b.type === 'wallstub') return '崩れ切った壁は、もう積み直せない。';
  if (s.stock[repairRes(b)] < repairCost(b)) return repairRes(b) === 'stone' ? '直す石が足りない。' : '直す木材が足りない。';
  return null;
}

export function startBuild(g: Game, b: Building): string | null {
  const why = buildBlocker(g, b);
  if (why != null) return why || '手が出せない。';
  // 建物の方を向いて槌を振る（住民と同じ。updateChannel）。
  g.body.facing = Math.atan2(b.y - g.body.y, b.x - g.body.x);
  start(g, 'build', b.id);
  return null;
}

function finishBuild(g: Game, b: Building | undefined): void {
  const r = hero(g);
  if (!r || !b) return;
  const s = g.settlement(b.sid);
  if (!s) return;
  const work = BUILD_DEFS[b.type].work;
  const m = yieldMul(r, 'build') * (skill(r, 'build') >= 60 ? 2 : skill(r, 'build') >= 30 ? 1.5 : 1);
  if (b.progress < 1) {
    if (!b.supplied && !Residents.payFor(g, s, b, null)) return;
    b.progress = Math.min(1, b.progress + (WORK_TIME.build / work) * m * 1.5);
    if (b.progress >= 1) {
      Residents.completed(g, b, r);
      Hero.mark(g, 'built');
      first(g, r, 'build', `初めて、自分の手で${nameOf(b)}を建てた。`);
    }
  } else {
    const c = repairCost(b), res = repairRes(b);
    if (s.stock[res] < c) return;
    s.stock[res] -= c;
    b.hp = Math.min(b.maxHp, b.hp + (b.maxHp / (work * 0.8)) * WORK_TIME.build * m * 1.5);
    if (b.hp >= b.maxHp && b.broken) { b.broken = false; g.navDirty = true; Keepsakes.patched(g, b); kindle(g, b); }
    // 急ごしらえで塞いだ破れ目は、直し切れば建て直した壁（継ぎはぎ）になる。
    if (b.hp >= b.maxHp && b.plug) { b.plug = undefined; Keepsakes.patched(g, b); }
  }
  practice(g, r, 'build', 50);
  // 一振りごとに槌の音が鳴っている（updateChannel）ので、終わりには重ねない。
}

// ---- 鍛える ----

/** 自分で武具を打てるか（「鍛える」30、鍛冶屋なら誰でも）。 */
export function selfForgeBlocker(g: Game, s: Settlement, slot: GearSlot, level: number): string | null {
  const r = hero(g);
  const def = GEAR[slot][level];
  if (g.body.gear[slot] >= level) return '持っている';
  if (skill(r, 'smith') < 30 && r?.job !== 'blacksmith') return need('smith', 30, '鍛える');
  if (smithyTier(g, s) < def.tier) return `鍛冶場が${def.tier}段目になれば打てる`;
  if (g.night) return '夜は炉に火を入れない';
  // 騎士の物を打っていれば、後回しにしてその鉄も使える（鍛冶屋に頼む時と同じ）。
  if (s.stock.iron + knightForgeIron(g, s) < selfIron(g, s, slot, level)) return '鉄が足りない';
  return null;
}

export function selfIron(g: Game, s: Settlement, slot: GearSlot, level: number): number {
  return Math.round(forgeIron(s, slot, level) * (skill(hero(g), 'smith') >= 60 ? 0.8 : 1));
}

export function startForge(g: Game, s: Settlement, slot: GearSlot, level: number): string | null {
  const why = selfForgeBlocker(g, s, slot, level);
  if (why) return why;
  const sm = smithy(g, s);
  if (sm) face(g, sm.x, sm.y);
  start(g, 'forge', s.id, { slot, level, total: WORK_TIME.forge * (1.2 - skill(hero(g), 'smith') / 250) });
  return null;
}

function finishForge(g: Game, s: Settlement | undefined, slot: GearSlot | undefined, level: number | undefined): void {
  const r = hero(g);
  if (!r || !s || slot == null || level == null) return;
  const why = selfForgeBlocker(g, s, slot, level);
  if (why) { g.toasts.push(`打ち上げられなかった。（${why}）`); return; }
  // 蔵の鉄で足りなければ、打ち上がる時に騎士の物を後回しにして（その鉄は蔵に戻る）払う。
  if (s.stock.iron < selfIron(g, s, slot, level)) postponeKnightForge(g, s);
  s.stock.iron -= selfIron(g, s, slot, level);
  if (!Eq.receive(g, { type: slot, tier: level, maker: r.name })) g.toasts.push('荷に入らず、足元に置いた。');
  practice(g, r, 'smith', 300);
  Hero.mark(g, 'forged');
  g.note(r, `自分の手で${GEAR[slot][level].name}を打った。`);
  g.addLog(`${r.name}は${GEAR[slot][level].name}を打ち上げた。`, 'good', true);
  g.toasts.push(`${GEAR[slot][level].name}を打ち上げた。（${GEAR[slot][level].desc}）`);
}

// ---- 治す ----

/** 住民の手当て（「治す」30、司祭・薬師なら誰でも）。感染は「治す」60 か司祭・薬師が、薬草で治す。 */
export function tendBlocker(g: Game, o: Resident): string | null {
  const r = hero(g);
  if (!r) return '';
  const healer = r.job === 'priest' || r.job === 'herbalist';
  if (o.infectedDay != null) {
    if (!healer && skill(r, 'heal') < 60) return need('heal', 60, '治す');
    const s = g.settlement(o.sid);
    if ((g.body.carrying.herb ?? 0) < 1 && (!s || s.stock.herb < 1)) return '薬草がない';
    return null;
  }
  if (o.hp >= 90) return '傷はない';
  if (!healer && skill(r, 'heal') < 30) return need('heal', 30, '治す');
  return null;
}

export function startTend(g: Game, o: Resident): string | null {
  const why = tendBlocker(g, o);
  if (why) return why;
  face(g, o.x, o.y);
  start(g, 'tendwound', o.id);
  return null;
}

function finishTend(g: Game, o: Resident | undefined): void {
  const r = hero(g);
  if (!r || !o || !o.alive || tendBlocker(g, o)) return;
  if (o.infectedDay != null) {
    if ((g.body.carrying.herb ?? 0) >= 1) { g.body.carrying.herb! -= 1; trimGifts(g); }
    else g.settlement(o.sid)!.stock.herb -= 1;
    o.infectedDay = undefined;
    o.treatedDay = undefined;
    tally(g.settlement(o.sid), 'heals');
    g.addFx({ kind: 'herb', x: o.x, y: o.y, z: 10, life: 1.6 });
    g.note(o, `${r.name}が薬草を煎じ、感染を治した。`);
    g.addLog(`${r.name}が薬草で${o.name}の感染を治した。`, 'good', true);
    Hero.mark(g, 'healed');
    practice(g, r, 'heal', 80);
  } else {
    o.hp = Math.min(capOf(o), o.hp + 30 * yieldMul(r, 'heal'));
    practice(g, r, 'heal', 40);
  }
  g.addFx({ kind: 'heal', x: o.x, y: o.y, z: 10, life: 1 });
  g.play('heal', o.x, o.y, 0.5);
  g.bandaged.set(o.id, g.clock.day);
  first(g, r, 'heal', `初めて、${o.name}の傷を手当てした。`);
}

// ---- 弔う ----

/** 担いできた亡骸を、自分で弔えるか（「弔う」30、司祭・墓守なら誰でも）。 */
export function buryBlocker(g: Game, s: Settlement | undefined, c = Funeral.corpseOf(g, g.body.corpse)): string | null {
  const r = hero(g);
  if (!r || !c || !s) return '';
  if (r.job !== 'priest' && r.job !== 'gravekeeper' && skill(r, 'rite') < 30) return need('rite', 30, '弔う');
  if (!Funeral.riteKind(g, s, c, r.job === 'priest')) return '墓地は埋まり、焼く木材もない';
  return null;
}

export function startBury(g: Game, s: Settlement): string | null {
  const why = buryBlocker(g, s);
  if (why != null) return why || 'できない。';
  // 弔いの場に下ろしてから、亡骸の前で祈る（担いだまま膝をつかない）。途中でやめれば、下ろした亡骸は集落の者が弔う。
  const id = g.body.corpse!;
  Funeral.lowerCorpse(g, s);
  const c = Funeral.corpseOf(g, id);
  if (c) face(g, c.x, c.y);
  start(g, 'bury', s.id, { corpse: id });
  return null;
}

function finishBury(g: Game, s: Settlement | undefined, id: number | undefined): void {
  const r = hero(g);
  const c = Funeral.corpseOf(g, id ?? null);
  if (!r || !c || !s || c.carrier != null || buryBlocker(g, s, c)) return;
  if (Funeral.finishRite(g, s, c, r)) {
    practice(g, r, 'rite', 80);
    Hero.mark(g, 'buried');
    first(g, r, 'bury', `初めて、自分の手で死者を弔った。（${Funeral.corpseName(g, c)}）`);
  }
}

/** 祭壇のない地を清められるか（「弔う」60、司祭・祓い手なら誰でも。司祭の清めと同じ）。 */
export function cleanseBlocker(g: Game, site: Site): string | null {
  const r = hero(g);
  if (!r) return '';
  if (Miasma.sourceUp(g, site)) return Miasma.hasSource(site) ? '穢れの元が鎮まるまでは清められない' : '祭壇がある間は清められない';
  if (!Miasma.calming(g, site) && Miasma.miasma(g, site) <= 0) return '清める穢れはない';
  if (r.job !== 'priest' && r.job !== 'exorcist' && skill(r, 'rite') < 60) return need('rite', 60, '弔う');
  if (g.night) return '夜は清められない';
  return null;
}

export function startCleanse(g: Game, site: Site): string | null {
  const why = cleanseBlocker(g, site);
  if (why != null) return why || 'できない。';
  start(g, 'cleanse', site.id);
  return null;
}

function finishCleanse(g: Game, site: Site | undefined): void {
  const r = hero(g);
  if (!r || !site || cleanseBlocker(g, site)) return;
  Miasma.cleanse(g, site, r);
  if (r.job === 'exorcist') Miasma.cleanse(g, site, null);
  practice(g, r, 'rite', 80);
  Hero.mark(g, 'cleansed');
  g.addFx({ kind: 'heal', x: g.body.x, y: g.body.y, z: 10, life: 1.5 });
}

// ---- 墓守・鐘つき ----

/** 墓守：弔いを待つ亡骸を見守って、起き上がりを一晩遅らせる（一人一度）。 */
export function keepBlocker(g: Game, c: Corpse): string | null {
  const r = hero(g);
  if (!r) return '';
  if (r.job !== 'gravekeeper' && skill(r, 'rite') < 45) return '墓守でなければできない';
  if (c.kept) return 'もう見守った';
  if (c.bones || c.riseDay >= 1e8) return '起き上がることはない';
  return null;
}

export function startKeep(g: Game, c: Corpse): string | null {
  const why = keepBlocker(g, c);
  if (why != null) return why || 'できない。';
  face(g, c.x, c.y);
  start(g, 'keep', c.id);
  return null;
}

function finishKeep(g: Game, c: Corpse | undefined): void {
  const r = hero(g);
  if (!r || !c || keepBlocker(g, c)) return;
  c.kept = true;
  c.riseDay += 1;
  practice(g, r, 'rite', 30);
  Funeral.saltFx(g, c);
  g.toasts.push(`${Funeral.corpseName(g, c)}の亡骸に塩を撒き、祈りを結んだ。起き上がりが一晩遅れる。`);
}

/** 鐘つき：夕方に鐘を鳴らす（住民が早く籠もり、兆しを掴みやすい。代わりに鐘の音が死者を寄せる）。 */
export function bellBlocker(g: Game, s: Settlement): string | null {
  const r = hero(g);
  if (!r) return '';
  if (r.job !== 'bellringer') return '鐘つきでなければ鳴らさない';
  if (s.belledDay === g.clock.day) return '今日はもう鳴らした';
  if (!hallOf(g, s)) return chapelOf(g, s) && !isHall(chapelOf(g, s)!) ? '祈りの場には鐘がない' : '鐘楼が壊れている';
  return null;
}

export function startBell(g: Game, s: Settlement): string | null {
  const why = bellBlocker(g, s);
  if (why != null) return why || 'できない。';
  const ch = chapelOf(g, s);
  if (ch) face(g, ch.x, ch.y);
  start(g, 'bell', s.id);
  return null;
}

function finishBell(g: Game, s: Settlement | undefined): void {
  const r = hero(g);
  if (!r || !s || bellBlocker(g, s)) return;
  s.belledDay = g.clock.day;
  Keepsakes.rang(g, s);
  practice(g, r, 'rite', 30);
  ringBell(g, s, 'ring');
}

// ---- 誓いを立てる・立て直す・解く ----

/** この聖堂で誓いを立てられるか（騎士なら、立て直して仕える集落を移せるか）。 */
export function swearBlocker(g: Game, s: Settlement): string | null {
  const r = hero(g);
  if (!r) return '';
  if (Oath.isKnight(r) && r.sid === s.id) return 'すでにこの聖堂に誓っている';
  const ch = chapelOf(g, s);
  if (ch && !isHall(ch)) return '祈りの場では誓いを立てられない（木の礼拝堂が建ってから）';
  if (s.fallen || !chapelStanding(g, s)) return '聖堂が壊れている';
  const why = Oath.swearerBlocker(g, r);
  if (why) return why;
  if (Oath.swornCount(g, s) >= Oath.oathCap(g, s)) return `この聖堂には、もう騎士が足りている（${Oath.oathCap(g, s)}人まで）`;
  if (g.night) return '誓いは昼にしか立てられない';
  return null;
}

export function startSwear(g: Game, s: Settlement): string | null {
  const why = swearBlocker(g, s);
  if (why != null) return why || 'できない。';
  const ch = chapelOf(g, s);
  if (ch) face(g, ch.doorX, ch.doorY);
  start(g, 'swear', s.id);
  return null;
}

function finishSwear(g: Game, s: Settlement | undefined): void {
  const r = hero(g);
  if (!r || !s || swearBlocker(g, s)) return;
  const k = g.body;
  const old = Oath.isKnight(r) ? g.settlement(r.sid) : undefined;
  if (old) {
    // 誓いを立て直す：前の聖堂の剣と鎧は返し、新しい聖堂の物を授かる。住む集落も移る。
    Oath.returnGear(k.gear, r.oathGear);
    Eq.returnLoan(r, k);
    old.knightGoneDay = g.clock.day;
  }
  r.oathGear = Oath.grantGear(k.gear);
  Eq.takeLoan(g, r);
  r.job = 'knight';
  r.look = { ...r.look, job: 'knight' };
  if (r.sid !== s.id) {
    r.sid = s.id;
    r.homeId = null;
    Residents.assignHomes(g, s);
  }
  g.homeSid = s.id;
  s.oathDay = g.clock.day;
  g.residentsChanged();
  Hero.refreshBody(g);
  Hero.mark(g, 'sworn');
  g.play('bell_dawn');
  g.shake = Math.max(g.shake, 0.3);
  if (old) {
    g.note(r, `${old.name}の誓いを解き、${s.name}の聖堂で誓いを立て直した。`);
    g.addLog(`${r.name}は${s.name}の聖堂で誓いを立て直した。これからは${s.name}を守る。`, 'good', true);
    g.banner = { text: '誓いを立て直す', sub: `${r.name}は、${s.name}に仕える騎士となった。`, t: 0 };
    return;
  }
  g.note(r, `${s.name}の聖堂で誓いを立て、騎士となった。聖堂の剣と鎧を授かった。`);
  g.addLog(`${r.name}は${s.name}の聖堂で誓いを立て、騎士となった。`, 'good', true);
  g.markYear(4, `${s.name}に騎士${r.name}が生まれた`);
  g.banner = { text: '誓い', sub: `${r.name}は聖堂の剣と鎧を授かった。夜は門に立ち、${s.name}を守る。`, t: 0 };
}

/** 誓いを解けるか（誓った聖堂で、昼に）。 */
export function unbindBlocker(g: Game): string | null {
  if (!Hero.sworn(g)) return '誓いを立てていない';
  if (g.night) return '誓いは昼にしか解けない';
  const ch = chapelOf(g, g.home);
  if (!ch || dist(g.body.x, g.body.y, ch.doorX, ch.doorY) > 90) return '誓った聖堂でなければ解けない';
  return null;
}

export function startUnbind(g: Game): string | null {
  const why = unbindBlocker(g);
  if (why) return why;
  const ch = chapelOf(g, g.home);
  if (ch) face(g, ch.doorX, ch.doorY);
  start(g, 'unbind', g.homeSid);
  return null;
}

function finishUnbind(g: Game): void {
  const r = hero(g);
  if (!r || unbindBlocker(g)) return;
  const s = g.home;
  Oath.release(g, r, s);
  Hero.mark(g, 'unbound');
  g.note(r, `${s.name}の聖堂で誓いを解いた。剣と鎧は聖堂に返した。`);
  g.addLog(`${r.name}は誓いを解き、剣と鎧を${s.name}の聖堂に返した。`, 'info', true);
  g.banner = { text: '誓いを解く', sub: `${r.name}は、ふたたび人の暮らしに戻った。`, t: 0 };
}

// ---- 仕上げ ----

/** 作業が終わった（expedition.updateChannel から）。扱ったら true。 */
export function finish(g: Game, c: NonNullable<Game['body']['channel']>): boolean {
  switch (c.kind) {
    case 'tend': finishFarm(g, g.building(c.id), false); return true;
    case 'harvest': finishFarm(g, g.building(c.id), true); return true;
    case 'chop': finishGather(g, c.id, false); return true;
    case 'mine': finishGather(g, c.id, true); return true;
    case 'butcher': finishButcher(g, c.id); return true;
    case 'build': finishBuild(g, g.building(c.id)); return true;
    case 'forge': finishForge(g, g.settlement(c.id), c.slot, c.level); return true;
    case 'tendwound': finishTend(g, g.resident(c.id)); return true;
    case 'bury': finishBury(g, g.settlement(c.id), c.corpse); return true;
    case 'cleanse': finishCleanse(g, g.world.sites[c.id]); return true;
    case 'keep': finishKeep(g, Funeral.corpseOf(g, c.id)); return true;
    case 'bell': finishBell(g, g.settlement(c.id)); return true;
    case 'swear': finishSwear(g, g.settlement(c.id)); return true;
    case 'unbind': finishUnbind(g); return true;
    default: return false;
  }
}

/** 作業の名前（手を動かしている間の表示）。 */
export const WORK_NAMES: Record<string, string> = {
  tend: '畑の世話', harvest: '刈り入れ', chop: '木を伐る', mine: '石を割る', butcher: '獲物を捌く', build: '建てる', forge: '鉄を打つ',
  tendwound: '手当て', bury: '弔い', cleanse: '清め', keep: '見守り', bell: '鐘', swear: '誓い', unbind: '誓いを解く',
};

/** 主人公がいる集落（いなければ自分の集落）。 */
function settlementOf(g: Game): Settlement | undefined {
  return settlementAt(g, g.body.x, g.body.y, 200) ?? g.settlement(hero(g)?.sid ?? null);
}

/** 初めての出来事を記録する。 */
export function first(g: Game, r: Resident, key: string, text: string): void {
  Events.first(g, r, key, text);
}

void isStanding;
