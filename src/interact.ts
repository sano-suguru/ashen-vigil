// F キー：調べる・拾う・話す。近くの対象を選び、対話を開く。
import * as Downed from './game/downed';
import type { Game } from './game/game';
import type { Building, Resident, BuildingType, Drop, Site, GearSlot, NpcKnight, Settlement, Corpse, Remains } from './game/types';
import { townLabel } from './world/history';
import type { UI, DialogOption } from './ui/ui';
import { BUILD_DEFS, CHOOSABLE, costText, isStanding, isWall, bodyDist } from './game/buildings';
import { priorityBlocker, canAfford, priorityCost, priorityName } from './game/village';
import { GEAR, SLOT_NAMES, canBreakAltar, forgeBlocker, lordOf, orderForge, pickDrop, pileLeft, smithyTier, startBreakAltar, startSalvage, hasBlacksmith, SMITHY_UPGRADE, deliver, deliverText, takeFood, load, carryText, carryMax, carryBlock, dropText, startHerb, lordName, forgeIron, gearName, cacheShown, openCache } from './game/expedition';
import { SPECIALS } from './world/specials';
import { reveal } from './game/lore';
import { personLabel } from './game/lines';
import { eat, herbalistCure, priestHeal } from './game/body';
import { canDeliverAt } from './game/marks';
import { acceptWanderer, refuseWanderer, follow, followers, askToMove, followMax, TRIP_NAMES } from './game/travel';
import { chapelOf, watchCount } from './game/settlement';
import { JOB_NAMES } from './game/lines';
import { dist } from './core/math';
import { lineFor } from './game/residents';
import * as Funeral from './game/funeral';
import * as Miasma from './game/miasma';
import { sourceTell, markSource as markSource_, litByShape as litByShape_ } from './world/source';
const markSource = markSource_, litByShape = litByShape_; // 調べる物を探す繰り返しで呼ぶので、手元に写す
import { settlementAt, canReach } from './game/settlement';
import * as Hero from './game/hero';
import * as Work from './game/work';
import * as Flow from './game/flow';
import { skill } from './game/skills';
import { JOB_SKILL, SKILL_NAMES } from './game/skills';
import type { Job } from './art/kinds';
import { settlementAge } from './game/calendar';
import * as Oath from './game/oath';
import * as Gate from './game/gate';
import * as Kin from './game/kin';
import * as Keepsakes from './game/keepsakes';
import * as Werewolf from './game/werewolf';
import { heroDecides } from './game/travel';
import * as Watch from './game/watch';
import * as Sortie from './game/sortie';
import * as Residents from './game/residents';
import * as Jobs from './game/jobs';
import { npcPresent } from './game/whereabouts';

export type Target =
  | { kind: 'resident'; r: Resident }
  | { kind: 'npc'; n: NpcKnight }
  | { kind: 'building'; b: Building }
  | { kind: 'gate'; b: Building }
  | { kind: 'drop'; d: Drop }
  | { kind: 'pile'; i: number; x: number; y: number }
  | { kind: 'cache'; i: number; x: number; y: number }
  | { kind: 'altar'; s: Site }
  | { kind: 'herb'; i: number; x: number; y: number }
  | { kind: 'place'; s: Site; x: number; y: number }
  | { kind: 'corpse'; c: Corpse }
  | { kind: 'remains'; r: Remains }
  | { kind: 'lower'; s?: Settlement }
  | { kind: 'camp'; x: number; y: number }
  | { kind: 'sword'; s: Settlement; i: number; x: number; y: number }
  | { kind: 'carcass'; id: number; x: number; y: number }
  | { kind: 'gather'; i: number; x: number; y: number; rock: boolean }
  /** 見張り台・石段に登る（up）・降りる（§36）。 */
  | { kind: 'perch'; up: boolean; x: number; y: number }
  /** 倒れた住民をつかむ（止まれば傷を縛り、歩けば引きずる。§45）・つかんだ手を放す・倒れた主人公が助けを呼ぶ。 */
  | { kind: 'downed'; r: Resident }
  | { kind: 'release'; r: Resident }
  | { kind: 'call' };

export interface InteractHooks {
  rest: () => void;
  shelter: (buildingId: number) => void;
}

function buildingReach(k: { x: number; y: number }, b: Building): number {
  if (isWall(b.type)) return dist(k.x, k.y, b.x, b.y) - b.w / 2;
  return bodyDist(b, k.x, k.y);
}

export function findTarget(g: Game): Target | null {
  const k = g.body;
  if (k.dead) return null;
  // 倒れ伏している間は、助けを呼ぶだけ。つかんでいる間は、放すだけ（§45）。
  if (k.down) return { kind: 'call' };
  if (k.grip != null) { const r = g.resident(k.grip); return r ? { kind: 'release', r } : null; }
  if (k.channel) return null;
  // 高い所の上（登り降りの途中も）では、F は降りるだけ。梯子・石段の下では登る（亡骸を担いでいる間は登れない。§36）。
  // 登り口のそばにほかの相手（物・人・戸口・門など）があれば、F はそちらが先。登るのが先なのは、登る台・壁そのものを調べる時、
  //   木や岩を切り出す時、夜に持ち場に立つ見張り・夜番（梯子の下に夜通し立つので、話すが先だと登れなくなる）だけ。
  const hp = Watch.heroAloft(g);
  if (hp) return hp.up === false ? null : { kind: 'perch', up: false, x: k.x, y: k.y }; // 降りている間は何もしない
  const t = findTargetInner(g);
  const c = k.corpse == null ? Watch.heroClimbAt(g, k.x, k.y) : null;
  const climbFirst = !t || t.kind === 'gather'
    || (t.kind === 'building' && !!c && t.b.id === c.perch.bid) // 登る台・壁そのもの（ほかの柵・門は、調べるのが先）
    || (t.kind === 'resident' && g.night && (t.r.job === 'watchman' || Watch.onWatch(g, t.r))) // onWatch は夜にだけ呼ぶ（夜番を選んでしまう）
    || (g.night && (t.kind === 'corpse' || t.kind === 'remains' || t.kind === 'drop')); // 上で倒れた見張りは梯子の下に落ちる。夜は登るのが先
  if (c && climbFirst) return { kind: 'perch', up: true, x: c.perch.foot.x, y: c.perch.foot.y };
  // 亡骸を担いでいる時（設計書 §19）：集落の墓地・灰の碑・聖堂のそばでは、下ろして弔いを頼むのが先。
  //   ほかの所では目の前の物（拾う・漁る・調べる）が先で、何もなければその場に下ろす。
  if (k.corpse != null) {
    const rs = riteAt(g);
    if (rs || !t) return { kind: 'lower', s: rs ?? undefined };
  }
  return t;
}

/** 主人公のそばで、担いできた亡骸を弔ってもらえる集落（墓地・灰の碑・聖堂のそば）。 */
function riteAt(g: Game): Settlement | null {
  const k = g.body;
  const s = settlementAt(g, k.x, k.y, 10);
  return s && g.bOf(s).some((b) => (b.type === 'graveplot' || b.type === 'ashstele' || b.type === 'chapel') && buildingReach(k, b) < 50) ? s : null;
}

function findTargetInner(g: Game): Target | null {
  const k = g.body;
  let best: Target | null = null, bd = 22;
  // 満ちていれば落とし物は拾えないので狙わない（拾えない落とし物が、倉庫・戸口・人を隠さないように）。
  if (load(g) < carryMax(g)) for (const d of g.drops) {
    const dd = dist(k.x, k.y, d.x, d.y);
    if (dd < bd) { bd = dd; best = { kind: 'drop', d }; }
  }
  if (best) return best;
  bd = 20;
  g.world.piles.forEach((p, i) => {
    if (Math.abs(p.x - k.x) > 30 || pileLeft(g, i) <= 0) return;
    const dd = dist(k.x, k.y, p.x, p.y);
    if (dd < bd) { bd = dd; best = { kind: 'pile', i, x: p.x, y: p.y }; }
  });
  // 壺・木箱は瓦礫より小さいので、少し近くまで寄ってから。瓦礫と近い時は近い方。
  bd = Math.min(bd, 16);
  g.world.caches.forEach((c, i) => {
    if (g.cacheOpen[i] || Math.abs(c.x - k.x) > 20 || Math.abs(c.y - k.y) > 20) return;
    const dd = dist(k.x, k.y, c.x, c.y);
    if (dd < bd && cacheShown(g, i)) { bd = dd; best = { kind: 'cache', i, x: c.x, y: c.y }; }
  });
  if (best) return best;
  for (const s of g.world.sites) {
    // 穢れの元は大きいので、その前の立てる所からも調べられる。
    // 前の立てる所は、穢れの元（大きな目印なら、その外接する円）から 120 より内。
    const far = 160 + g.world.markReach(s);
    if (Math.abs(k.x - s.sourceX) > far || Math.abs(k.y - s.sourceY) > far) continue;
    const f = Miasma.hasSource(s) ? g.world.sourceFront(s) : null;
    if (dist(k.x, k.y, s.sourceX, s.sourceY) > 34 && (!f || dist(k.x, k.y, f.x, f.y) > 30)) continue;
    return { kind: 'altar', s };
  }
  // 倒れ伏した住民（亡骸より先。§45）。
  bd = 22;
  if (k.corpse == null) for (const r of g.residents) {
    if (!r.down || !r.alive || Math.abs(r.x - k.x) > 30) continue;
    const dd = dist(k.x, k.y, r.x, r.y);
    if (dd < bd) { bd = dd; best = { kind: 'downed', r }; }
  }
  if (best) return best;
  // 亡骸（運ばれていない物）と骨。
  bd = 22;
  for (const c of g.corpses) {
    if (c.carrier != null || Math.abs(c.x - k.x) > 30) continue;
    const dd = dist(k.x, k.y, c.x, c.y);
    if (dd < bd) { bd = dd; best = { kind: 'corpse', c }; }
  }
  if (best) return best;
  bd = 16;
  for (const r of g.remains) {
    if (Math.abs(r.x - k.x) > 24) continue;
    const dd = dist(k.x, k.y, r.x, r.y);
    if (dd < bd) { bd = dd; best = { kind: 'remains', r }; }
  }
  if (best) return best;
  const camp = g.world.camp;
  if (camp && dist(k.x, k.y, camp.x, camp.y) < 34) return { kind: 'camp', x: camp.x, y: camp.y };
  // 聖堂の前に立つ、守って倒れた騎士の剣（§32）。
  for (const s of g.settlements) {
    if (!s.swords.length || dist(k.x, k.y, s.x, s.y) > 400) continue;
    const spots = Keepsakes.swordSpots(g, s);
    for (let i = 0; i < spots.length; i++) if (dist(k.x, k.y, spots[i].x, spots[i].y) < 20) return { kind: 'sword', s, i, x: spots[i].x, y: spots[i].y };
  }
  // 薬草（沼地）。
  bd = 16;
  for (let i = 0; i < g.world.props.length; i++) {
    const p = g.world.props[i];
    if (p.kind !== 'herb' || p.amount <= 0 || Math.abs(p.x - k.x) > 20 || Math.abs(p.y - k.y) > 20) continue;
    const dd = dist(k.x, k.y, p.x, p.y);
    if (dd < bd) { bd = dd; best = { kind: 'herb', i, x: p.x, y: p.y }; }
  }
  if (best) return best;
  // 仕留めた獲物（§26 E）。
  bd = 22;
  for (const a of g.animals) {
    if (a.state !== 'down' || Math.abs(a.x - k.x) > 30) continue;
    const dd = dist(k.x, k.y, a.x, a.y);
    if (dd < bd) { bd = dd; best = { kind: 'carcass', id: a.id, x: a.x, y: a.y }; }
  }
  if (best) return best;
  // 場所の目印（特別な場所・歴史の場所・町の跡）を調べる。
  for (let i = 0; i < g.world.props.length; i++) {
    const p = g.world.props[i];
    if ((p.kind !== 'landmark' && p.kind !== 'townmark') || p.hidden || Math.abs(p.x - k.x) > 140 || Math.abs(p.y - k.y) > 140) continue;
    const s = g.world.sites.find((o) => dist(o.x, o.y, p.x, p.y) < o.r);
    // 大きな目印は、どの側の縁からも調べられる（主はどの側の縁に寄っても起きるので、鎮めるのもどの側からでも）。縁は模型の形で見る。
    const big = !!s && p.kind === 'landmark' && g.world.markIndex(s) === i;
    if (dist(k.x, k.y, p.x, p.y) > p.r + 22 && !(big && g.world.nearProp(i, k.x, k.y, 22))) continue;
    // 目印が穢れの元の場所（特別な場所・歴史の場所）は、言い伝えも穢れの元を調べる一つの窓で読む（§58）。
    if (s && markSource(s) && p.kind === 'landmark') return { kind: 'altar', s };
    if (s) return { kind: 'place', s, x: p.x, y: p.y };
  }
  bd = 26;
  for (const n of g.npcs) {
    if (!npcPresent(n)) continue; // 眠り込んだ騎士にも話しかけられる（正体が知られた騎士を言い渡すため）
    const d = dist(k.x, k.y, n.x, n.y);
    if (d < bd) { bd = d; best = { kind: 'npc', n }; }
  }
  for (const r of g.residents) {
    // 高い所に上がっている（登り降りの途中も）者とは、地面からは話せない。
    if (!r.alive || r.inside != null || r.id === g.heroRid || r.job === 'knight' || Math.abs(r.x - k.x) > 40 || g.watchPerch.has(r.id)) continue;
    // 門の外で待つ流れ者は、少し遠くからでも話せる。
    const reach = r.trip?.waitAt != null ? 34 : 26;
    const d = dist(k.x, k.y, r.x, r.y);
    if (d < reach && (best == null || d < bd)) { bd = d; best = { kind: 'resident', r }; }
  }
  if (best) return best;
  // 木を伐る・石を割る（§26 E）。
  {
    bd = 18;
    for (let i = 0; i < g.world.props.length; i++) {
      const p = g.world.props[i];
      if ((p.kind !== 'tree' && p.kind !== 'rock') || p.amount <= 0 || p.hidden || Math.abs(p.x - k.x) > 30 || Math.abs(p.y - k.y) > 30) continue;
      const dd = dist(k.x, k.y, p.x, p.y) - p.r;
      if (dd < bd) { bd = dd; best = { kind: 'gather', i, x: p.x, y: p.y, rock: p.kind === 'rock' }; }
    }
  }
  const gatherT = best;
  best = null;
  bd = 12;
  for (const b of g.buildings) {
    if (b.progress <= 0 || Math.abs(b.x - k.x) > 120 || Math.abs(b.y - k.y) > 120) continue;
    const d = buildingReach(k, b);
    if (d < bd) { bd = d; best = { kind: 'building', b }; }
  }
  // 門の前では、開け閉めする（§31）。
  if (best?.kind === 'building' && Gate.workingGate(best.b)) return { kind: 'gate', b: best.b };
  return best ?? gatherT;
}

export function promptText(t: Target, g: Game): { x: number; y: number; z: number; text: string } {
  if (t.kind === 'perch') {
    const p = Watch.heroPose(g);
    return p ? { x: p.x, y: p.y, z: p.z + 34, text: 'F：降りる' } : { x: t.x, y: t.y, z: 30, text: 'F：登る' };
  }
  if (t.kind === 'downed') return { x: t.r.x, y: t.r.y, z: 16, text: `F：倒れた${t.r.name}をつかむ（止まれば傷を縛る・歩けば引きずる）` };
  if (t.kind === 'release') {
    const k = g.body, pct = Math.floor((t.r.down?.raise ?? 0) * 100);
    return { x: k.x, y: k.y, z: 36, text: k.binding ? `F：放す（${t.r.name}の傷を縛っている…${pct}%）` : `F：放す（${t.r.name}を引きずっている）` };
  }
  if (t.kind === 'call') {
    const k = g.body;
    return { x: k.x, y: k.y, z: 20, text: (k.down?.callT ?? 0) > 0 ? 'F：助けを呼んだ…' : 'F：助けを呼ぶ（這うには移動キー）' };
  }
  // 漁る・摘む・捌く・伐る前に、満ちていて持てないなら言葉に添える（押してから断られないように）。
  const block = (): string => { const why = carryBlock(g); return why ? `（${why}）` : ''; };
  if (t.kind === 'drop') { const { what, amount } = dropText(t.d); return { x: t.d.x, y: t.d.y, z: 14, text: `F：落とした${what}を拾う（${amount}）` }; }
  if (t.kind === 'corpse') return { x: t.c.x, y: t.c.y, z: 12, text: t.c.bones ? `F：${Funeral.corpseName(g, t.c)}を調べる` : `F：${Funeral.corpseName(g, t.c)}の亡骸を調べる` };
  if (t.kind === 'remains') return { x: t.r.x, y: t.r.y, z: 10, text: `F：骨を調べる` };
  if (t.kind === 'camp') return { x: t.x, y: t.y, z: 20, text: 'F：野営の跡を調べる' };
  if (t.kind === 'sword') return { x: t.x, y: t.y, z: 22, text: 'F：地に立つ剣を調べる' };
  if (t.kind === 'lower') return { x: g.body.x, y: g.body.y, z: 34, text: t.s ? `F：亡骸を下ろす（${t.s.name}で弔ってもらう）` : 'F：亡骸を下ろす' };
  if (t.kind === 'pile') {
    const k = g.world.piles[t.i]?.kind;
    return { x: t.x, y: t.y, z: 18, text: (k === 'scrap' ? 'F：錆びた残骸を漁る' : k === 'arms' ? 'F：武具の残骸を漁る' : 'F：瓦礫を漁る') + block() };
  }
  // 壺・木箱には添えない（空の物は満ちていても開けられ、添えると中身の有る無しが分かってしまう）。
  if (t.kind === 'cache') return { x: t.x, y: t.y, z: 12, text: g.world.caches[t.i]?.kind === 'pot' ? 'F：壺を調べる' : 'F：木箱を調べる' };
  if (t.kind === 'herb') return { x: t.x, y: t.y, z: 10, text: 'F：薬草を摘む' + block() };
  if (t.kind === 'carcass') return { x: t.x, y: t.y, z: 12, text: 'F：獲物を捌く' + block() };
  if (t.kind === 'gather') return { x: t.x, y: t.y, z: 24, text: (t.rock ? 'F：石を割る' : 'F：木を伐る') + block() };
  if (t.kind === 'place') return { x: t.x, y: t.y, z: 40, text: `F：${t.s.name}を調べる` };
  if (t.kind === 'altar') {
    // 目印が穢れの元の場所は、目印の名（「処刑場の丘」）で調べる（言い伝えも同じ窓で読むので）。崩れた大橋は、案内を目印の上に出す。
    const mk = markSource(t.s);
    return { x: mk ? t.s.x : t.s.sourceX, y: mk ? t.s.y : t.s.sourceY, z: mk ? 40 : 30, text: mk ? `F：${t.s.name}を調べる` : t.s.source ? `F：${t.s.source.name}を調べる` : Miasma.sourceUp(g, t.s) ? 'F：穢れた祭壇を調べる' : 'F：祭壇の跡を調べる' };
  }
  if (t.kind === 'npc') return { x: t.n.x, y: t.n.y, z: 34, text: `F：騎士${t.n.name}と話す` };
  if (t.kind === 'resident') {
    const r = t.r;
    const what = r.trip?.waitAt != null ? '流れ者' : r.trip ? TRIP_NAMES[r.trip.kind] : '';
    return { x: r.x, y: r.y, z: 30, text: `F：${what ? what + 'の' : ''}${r.name}と話す` };
  }
  if (t.kind === 'gate') return { x: t.b.x, y: t.b.y, z: 24, text: t.b.open ? 'F：門を閉める' : mustKnock(g, t.b) ? 'F：門を叩く' : 'F：門を開ける' };
  // 運んでいる間に、納められる倉庫・聖堂へ近づいたら、何ができるかの言葉にする（§31）。
  if (canDeliverAt(g, t.b)) return { x: t.b.x, y: t.b.y, z: 20, text: `F：${BUILD_DEFS[t.b.type].name}に納める` };
  return { x: t.b.x, y: t.b.y, z: 20, text: `F：${BUILD_DEFS[t.b.type].name}を調べる` };
}

export function interact(g: Game, ui: UI, t: Target, hooks: InteractHooks): void {
  if (t.kind === 'perch') { if (t.up) Watch.heroClimb(g); else Watch.heroDescend(g); return; }
  if (t.kind === 'downed') { const why = Downed.grip(g, t.r); if (why) ui.toast(why); return; }
  if (t.kind === 'release') { Downed.release(g); return; }
  if (t.kind === 'call') { const m = Downed.call(g); if (m) ui.toast(m); return; }
  g.play('ui_open');
  if (t.kind === 'drop') { ui.toast(pickDrop(g, t.d.id)); return; }
  if (t.kind === 'corpse') return inspectCorpse(g, ui, t.c);
  if (t.kind === 'remains') return inspectRemains(g, ui, t.r);
  if (t.kind === 'camp') return inspectCamp(g, ui);
  if (t.kind === 'sword') {
    const sw = t.s.swords[t.i];
    if (!sw) return;
    ui.dialog(`${sw.name}の剣`, [Keepsakes.swordText(sw), `${t.s.name}の者が、聖堂の前に立てた。`], [{ label: '立ち去る', action: () => close(ui, g) }]);
    return;
  }
  if (t.kind === 'lower') return lowerChoice(g, ui, t.s);
  if (t.kind === 'carcass') { const why = Work.startButcher(g, t.id); if (why) ui.toast(why); return; }
  if (t.kind === 'gather') { const why = Work.startGather(g, t.i); if (why) ui.toast(why); return; }
  if (t.kind === 'pile') {
    const why = startSalvage(g, t.i);
    if (why) ui.toast(why);
    return;
  }
  if (t.kind === 'cache') { const msg = openCache(g, t.i); if (msg) ui.toast(msg); return; }
  if (t.kind === 'altar') return inspectAltar(g, ui, t.s);
  if (t.kind === 'herb') {
    const why = startHerb(g, t.i);
    if (why) ui.toast(why);
    return;
  }
  if (t.kind === 'place') return inspectPlace(g, ui, t.s);
  if (t.kind === 'npc') return talkNpc(g, ui, t.n);
  if (t.kind === 'gate') { ui.toast(toggleGate(g, t.b)); return; }
  if (t.kind === 'resident') {
    if (t.r.trip?.waitAt != null) return talkWanderer(g, ui, t.r);
    if (t.r.trip) return talkTraveler(g, ui, t.r);
    return talkResident(g, ui, t.r);
  }
  return inspectBuilding(g, ui, t.b, hooks);
}

/**
 * 閉じた門を、主人公が開けずに叩くか（§31）：門の外にいて、中に開ける者がいる時。閂は内側にあるので、外からは開けられない。
 * 落ちた・住民が一人もいない集落の門は、閂を掛ける者もいないので、外からも開けられる。
 */
export function mustKnock(g: Game, b: Building): boolean {
  if (b.open) return false;
  return Gate.openable(g, b) && Gate.outside(g, b, g.body.x, g.body.y);
}

/** 門を開ける・閉める・叩く（§31）。夜に開ければ、開いている間はアンデッドも通れる（離れれば見張りが閉める。§45）。 */
export function toggleGate(g: Game, b: Building): string {
  if (mustKnock(g, b)) {
    if (Gate.passableNow(g, b)) { Gate.call(g, b); return '門は少し開いている。通るまで開けておいてくれる。'; }
    if (Gate.called(g, b)) return '門の内で、閂の外れる音がする。';
    g.play('wall_hit', b.x, b.y, 0.5);
    return Gate.call(g, b) ? '門を叩いた。見張りが閂を外し、少しだけ開けて通してくれる。' : '門を叩いた。応える者はいない。';
  }
  const open = !b.open;
  Gate.setOpen(g, b, open);
  b.heroOpen = open && g.night ? true : undefined; // 夜に開けた門は、離れれば見張りが閉める（§45）
  if (open) return !g.night ? '門を開けた。' : Gate.openable(g, b) ? '門を開けた。開いている間は闇の者も入ってこられる。離れれば、見張りが閉める。' : '門を開けた。閉める者はいない。闇の者も入ってこられる。';
  return Gate.passableNow(g, b) ? '門を閉める。門の中の者が出たら閉まる。' : '門を閉めた。';
}

/** 亡骸を下ろす：弔いの場なら、司祭に任せるか、自分で弔うか（「弔う」30。§26 E）。 */
function lowerChoice(g: Game, ui: UI, s: Settlement | undefined): void {
  const why = s ? Work.buryBlocker(g, s) : '';
  if (!s || why === '') { ui.toast(Funeral.lowerCorpse(g, s)); return; }
  ui.dialog('亡骸を下ろす', [`${s.name}の弔いの場。`], [
    { label: '下ろして、弔いを任せる', action: () => { ui.toast(Funeral.lowerCorpse(g, s)); close(ui, g); } },
    { label: '自分で弔う', disabled: !!why, note: why ? `　― ${why}` : '（しばらく手が離せない）', action: () => { const w = Work.startBury(g, s); if (w) ui.toast(w); close(ui, g); } },
    { label: 'やめる', action: () => close(ui, g) },
  ]);
}

/** 亡骸を調べる：誰の亡骸か、いつ起き上がるか。担いで運べる（設計書 §19）。 */
function inspectCorpse(g: Game, ui: UI, c: Corpse): void {
  const name = Funeral.corpseName(g, c);
  const r = g.resident(c.rid);
  const body: string[] = [];
  if (c.bones) body.push('運ばれてきた骨。弔えば、元の場所の穢れが減る。');
  else if (c.knight) body.push('錆びた鎧の騎士の亡骸。兜の奥は空っぽで、色褪せた陣羽織にだけ、かつての紋章が残っている。');
  else if (r) body.push(`${personLabel(r.age, r.job, r.sex, r.role)}の${r.name}。${r.deathDay}日目に死んだ。${r.deathCause ?? ''}。`);
  if (c.infected) body.push('傷口が黒ずんでいる。感染で死んだ者は、焼かなければならない。');
  const day = g.clock.day;
  if (c.riseDay >= 1e8) body.push(c.bones ? '弔う者を待っている。' : 'もう起き上がることはない。だが、弔う者を待っている。');
  else if (c.riseDay <= day) body.push(g.night ? '……指が、動いた気がする。' : '今日の夕暮れには起き上がるだろう。急いで弔わなければ。');
  else body.push('明日の夕暮れまでに弔わなければ、起き上がる。');
  const s = g.settlement(c.sid);
  if (c.staged && s) body.push(`（${s.name}の弔いの場に置かれている。司祭が弔うのを待っている。）`);
  const opts: DialogOption[] = [];
  const why = g.body.corpse != null ? 'もう一人を担いでいる' : '';
  opts.push({
    label: '亡骸を担ぐ',
    note: why ? `　― ${why}` : '（集落の墓地か聖堂で下ろすと、そこで弔ってもらえる）',
    disabled: !!why,
    action: () => { const m = Funeral.shoulder(g, c); ui.toast(m ?? `${name}の亡骸を担いだ。`); close(ui, g); },
  });
  // 墓守は、起き上がりを一晩遅らせられる（§26 G）。
  const kb = Work.keepBlocker(g, c);
  if (kb !== '墓守でなければできない' && kb !== '起き上がることはない') opts.push({ label: '塩を撒き、見守る', disabled: !!kb, note: kb ? `　― ${kb}` : '（起き上がりが一晩遅れる）', action: () => { const w = Work.startKeep(g, c); if (w) ui.toast(w); close(ui, g); } });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(c.bones ? name : `${name}の亡骸`, body, opts);
}

function inspectRemains(g: Game, ui: UI, rm: Remains): void {
  const r = g.resident(rm.rid);
  const t = g.world.history.towns.find((o) => o.id === rm.town);
  const body = r ? [`${r.name}の骨。${personLabel(r.age, r.job, r.sex, r.role)}だった。${r.deathDay}日目に死んだ。`, Funeral.restText(g, r) || '弔われないまま、ここで崩れた。'] : [t ? `${townLabel(t)}が落ちた頃の、名もない骨。誰にも弔われなかった。` : '誰の骨か、もう分からない。'];
  const site = rm.site != null ? g.world.sites[rm.site] : undefined;
  if (site) body.push(`（弔えば、${site.name}の穢れが ${Miasma.BONE_SUB} 減る。司祭もここへ来て弔える。）`);
  const why = g.body.corpse != null ? 'もう一人を担いでいる' : '';
  ui.dialog(Miasma.boneName(g, rm), body, [
    {
      label: '骨を担ぐ',
      note: why ? `　― ${why}` : '（集落の墓地か聖堂で下ろすと、そこで弔ってもらえる）',
      disabled: !!why,
      action: () => {
        g.remains = g.remains.filter((o) => o !== rm);
        const c = { id: g.id(), rid: rm.rid, x: rm.x, y: rm.y, sid: -1, riseDay: 1e9, bones: true, site: rm.site, town: rm.town };
        g.corpses.push(c);
        ui.toast(Funeral.shoulder(g, c) ?? `${Miasma.boneName(g, rm)}を担いだ。`);
        close(ui, g);
      },
    },
    { label: '立ち去る', action: () => close(ui, g) },
  ]);
}

/** 行方知れずの騎士の最期の野営地（設計書 §19）。 */
function inspectCamp(g: Game, ui: UI): void {
  reveal(g, 'missing');
  reveal(g, 'missing:camp');
  const rec = g.world.lore.find((r) => r.id === 'missing:camp');
  const body = [rec?.text ?? '冷えた焚き火の跡がある。'];
  if (!g.missingRest) body.push(g.night ? '（鎧の擦れる音が、どこかでする。）' : '（夜になれば、ここに何かが戻ってくるのだろう。）');
  else body.push('（騎士は、もうここにはいない。）');
  ui.dialog('野営の跡', body, [{ label: '立ち去る', action: () => close(ui, g) }]);
}

/** 特別な場所・歴史の場所の言い伝え（浄めた後は続き、浄める前は報酬の一言）を body に足し、古い記録に書き加える。 */
function placeLore(g: Game, s: Site, body: string[]): void {
  const lore = g.world.loreOf(s);
  if (lore) body.push(lore.lore);
  if (s.purified && lore) body.push(lore.after);
  else if (s.kind === 'special') {
    const def = SPECIALS[s.special as keyof typeof SPECIALS];
    if (def) body.push(`（浄化すれば：${def.rewardText}）`);
  }
  reveal(g, s.kind === 'special' ? `special:${s.id}` : s.kind === 'knightgrave' ? 'knightgrave' : 'origin');
}

/** 場所の目印を調べる：言い伝えや町の記録を読む（古い記録に書き加えられる）。 */
function inspectPlace(g: Game, ui: UI, s: Site): void {
  const body: string[] = [];
  // 特別な場所・歴史の場所の目印は穢れの元として調べる（inspectAltar が言い伝えも読む）。ここへ来るのは町の目印だけ。
  {
    const rec = g.world.lore.find((r) => r.id === `town:${s.town}`);
    if (rec) body.push(rec.text);
    if (s.town != null) reveal(g, `town:${s.town}`);
  }
  if (!body.length) body.push('崩れた石の間に、かつての暮らしの名残がある。');
  ui.dialog(s.name, body, [{ label: '立ち去る', action: () => close(ui, g) }]);
}

function inspectAltar(g: Game, ui: UI, s: Site): void {
  if (!Miasma.sourceUp(g, s)) return inspectAltarRuin(g, ui, s);
  const lordN = lordName(g, s);
  const an = Miasma.sourceName(s), q = Miasma.quell(s);
  const body = [s.source ? `${s.name}の${s.source.name}。${sourceTell(s.source)}病んだ光が脈打っている。` : markSource(s) ? `${s.name}の${an}。黒い染みが伝い、夜の闇にも沈まずに浮かんでいる。` : `${s.name}の奥に据えられた、穢れた祭壇。黒い染みが石を伝い、刻まれた輪が病んだ光を放っている。`];
  if (markSource(s)) placeLore(g, s, body);
  const opts: DialogOption[] = [];
  if (canBreakAltar(g, s)) {
    body.push(`${lordN}は斃れた。いまなら${an}を${q.can}。`);
    opts.push({ label: Miasma.hasSource(s) ? `${an}を鎮める` : '祭壇を壊す', note: Miasma.hasSource(s) ? '（ひざまずいて祈る。しばらく手が離せない）' : '（しばらく手が離せない）', action: () => { startBreakAltar(g, s); close(ui, g); } });
  } else if (lordOf(g, s.id)) {
    body.push(`${lordN}が立ちはだかっている。主を討たねば、${an}には触れられない。`);
  } else {
    body.push(`近づけば、${lordN}が起き上がるだろう。`);
  }
  body.push(`（この地の穢れ ${Math.round(Miasma.miasma(g, s))}。${an}を${q.now}と ${Miasma.BREAK_SUB} 減り、${Miasma.CLEAN_BELOW} を切れば鎮まる。）`);
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(markSource(s) ? s.name : s.source ? an : '穢れた祭壇', body, opts);
}

/** 祭壇の跡（鎮まりかけ・浄化された場所。§20）：穢れの残りと、残された報酬。 */
function inspectAltarRuin(g: Game, ui: UI, s: Site): void {
  const st = g.siteState[s.id];
  const m = Math.round(Miasma.miasma(g, s));
  const bones = Miasma.bonesOf(g, s).length;
  const was = litByShape(s) ? (s.purified ? `${Miasma.sourceName(s)}を覆っていた穢れは引いた。` : `${Miasma.sourceName(s)}を覆っていた穢れは薄れた。`) : Miasma.hasSource(s) ? `${Miasma.sourceName(s)}の病んだ光は消えた。` : '砕かれた祭壇の跡。';
  const body = [s.purified ? `${was}${s.name}は鎮まっている。` : `${was}だが、土にはまだ穢れが残っている。`];
  if (markSource(s)) placeLore(g, s, body);
  body.push(`（この地の穢れ ${m}。${s.purified ? `${Miasma.ALTAR_AT} に戻れば、${Miasma.hasSource(s) ? 'また穢れる' : 'また祭壇ができる'}。` : `${Miasma.CLEAN_BELOW} を切れば鎮まる。骨を弔えば一つ ${Miasma.BONE_SUB}、司祭が清めれば ${Miasma.CLEANSE_SUB} 減る。`}）`);
  if (bones) body.push(`弔われていない骨が、まだ ${bones} つ残っている。担いで集落の墓地へ運べば弔える。`);
  const last = g.deeds.slice().reverse().find((d) => d.kind === 'altar' && d.site === s.id);
  if (last?.by) body.push(`${Miasma.sourceName(s)}を${Miasma.quell(s).did}のは、騎士${last.by}だったという。`);
  const opts: DialogOption[] = [];
  const cw = Work.cleanseBlocker(g, s);
  if (cw !== '清める穢れはない') opts.push({ label: 'この地を清める', disabled: !!cw, note: cw ? `　― ${cw}` : `（穢れ -${Miasma.CLEANSE_SUB}・しばらく手が離せない）`, action: () => { const w = Work.startCleanse(g, s); if (w) ui.toast(w); close(ui, g); } });
  if (st.rewardLeft) {
    body.push(Miasma.hasSource(s) ? `${Miasma.sourceName(s)}のそばに、何かが残されている。` : '祭壇の跡に、何かが残されている。');
    opts.push({ label: '残された物を受け取る', action: () => { const t = Miasma.claimReward(g, s); ui.toast(t ?? '何も残っていなかった。'); close(ui, g); } });
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(markSource(s) ? s.name : s.source ? s.source.name : '祭壇の跡', body, opts);
}

/** 鍛冶場：武具を頼む（その集落の蓄えの鉄で払う）。 */
function smithyOptions(g: Game, ui: UI, s: Settlement, b: Building, body: string[]): DialogOption[] {
  const tierN = smithyTier(g, s);
  body.push(`段階：${['', '一', '二', '三'][tierN] ?? '一'}段目${b.upgrade ? `（${['', '', '二', '三'][b.upgrade.to]}段目へ増築中 ${Math.floor(b.upgrade.progress * 100)}%）` : ''}　蓄えの鉄：${Math.floor(s.stock.iron)}`);
  if (tierN < 3 && !b.upgrade && s.id === g.homeSid) body.push(`掲示板で選べば増築する。（${['', '', '二', '三'][tierN + 1]}段目：${costText(SMITHY_UPGRADE[tierN + 1])}）`);
  if (!hasBlacksmith(g, s)) body.push('鍛冶屋がいない。');
  if (s.forge) {
    const f = s.forge;
    const forWhom = f.npc != null ? `騎士${g.npc(f.npc)?.name ?? ''}の` : '';
    body.push(`鍛冶屋が${forWhom}${GEAR[f.slot][f.level].name}を打っている。（${Math.floor((f.t / f.total) * 100)}%・昼のうちだけ進む${f.npc != null && s.id === g.homeSid ? '・頼めば後回しにして先に打つ' : ''}）`);
  }
  const k = g.body;
  body.push(`身に着けた物：${(['sword', 'armor', 'shield'] as GearSlot[]).map((sl) => gearName(g, sl)).join('・')}`);
  if (s.kind === 'ironcamp') body.push('鉄掘りの野営地の鍛冶屋は腕がいい。早く、少ない鉄で打つ。');
  const opts: DialogOption[] = [];
  for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
    GEAR[slot].forEach((def, level) => {
      if (level === 0 || k.gear[slot] >= level) return;
      const why = forgeBlocker(g, s, slot, level);
      opts.push({
        label: `${def.name}を頼む`,
        note: `　${SLOT_NAMES[slot]}・鉄${forgeIron(s, slot, level)}・${def.desc}${why ? `　― ${why}` : ''}`,
        disabled: !!why,
        action: () => {
          orderForge(g, s, slot, level);
          g.play('ui_select');
          ui.toast(`鍛冶屋に${def.name}を頼んだ。昼のうちに、半日ほどで打ち上がる。`);
          ui.closeModal();
        },
      });
      // 自分で打つ（「鍛える」30。§26 E）。
      const sw = Work.selfForgeBlocker(g, s, slot, level);
      if (sw !== '持っている' && !sw?.startsWith('「鍛える」')) opts.push({
        label: `${def.name}を自分で打つ`,
        note: `　鉄${Work.selfIron(g, s, slot, level)}${sw ? `　― ${sw}` : '　（しばらく炉の前を離れられない）'}`,
        disabled: !!sw,
        action: () => { const w = Work.startForge(g, s, slot, level); if (w) ui.toast(w); ui.closeModal(); },
      });
    });
  }
  return opts;
}

function close(ui: UI, g: Game): void {
  g.play('ui_close');
  ui.closeModal();
}

function storyOf(r: Resident): string {
  return r.record.find((n) => n.text.startsWith('「'))?.text ?? '「……」';
}

function talkWanderer(g: Game, ui: UI, r: Resident): void {
  const s = g.settlement(r.trip?.waitAt)!;
  const pop = g.rOf(s).length;
  ui.dialog(`流れ者　${Kin.fullName(r)}`, [
    `${JOB_NAMES[r.job] || '働き手'}だという、${Math.floor(r.age)}歳の${r.sex === 'm' ? '男' : '女'}。`,
    storyOf(r),
    // 呪われた流れ者は、腕の噛み傷を布で隠している（呪われていない者が巻いていることもある。設計書 §28）。
    ...(Werewolf.bandaged(g, r) ? ['（腕に、汚れた布をきつく巻いている）'] : []),
    ...(r.banishedFrom?.includes(s.id) ? ['（かつて人狼と疑われ、この集落を追い出された者だ）'] : []),
    `受け入れれば働き手が増えるが、食い扶持も増える。（${s.name}の食料 ${Math.floor(s.stock.food)}・住民 ${pop}人）`,
  ], [
    { label: '村に迎え入れる', action: () => { acceptWanderer(g, r); close(ui, g); } },
    { label: '追い返す', action: () => { refuseWanderer(g, r); close(ui, g); } },
    {
      label: 'ついて来い（ほかの集落へ連れていく）',
      disabled: followers(g).length >= followMax(g),
      note: followers(g).length >= followMax(g) ? `（連れていけるのは${followMax(g)}人まで）` : '',
      action: () => { ui.toast(follow(g, r, true)); close(ui, g); },
    },
    { label: 'まだ決めない', action: () => close(ui, g) },
  ]);
}

/** 旅の途中の者（開拓者・移り住む人・流れ者）。案内・護衛できる。 */
function talkTraveler(g: Game, ui: UI, r: Resident): void {
  const t = r.trip!;
  const to = g.settlement(t.to);
  const from = g.settlement(t.from);
  const body: string[] = [];
  if (t.kind === 'wanderer') {
    body.push(`${JOB_NAMES[r.job] || '働き手'}だという、${Math.floor(r.age)}歳の${r.sex === 'm' ? '男' : '女'}の流れ者。`, storyOf(r));
    body.push(to ? `「${to.name}に行けば、迎えてもらえるかもしれない」` : '「どこか、受け入れてくれる所を探している」');
  } else if (t.kind === 'migrant') {
    body.push(`${from ? from.name + 'から' : ''}${to ? to.name + 'へ' : ''}移り住む途中の${personLabel(r.age, r.job, r.sex, r.role)}。`);
    body.push(t.follow ? `「${Hero.youCall(g)}の後に、遅れずについていきます」` : '「夜が来る前に着きたいものです」');
  } else {
    body.push(`${from ? from.name + 'を発った' : ''}開拓者。新しい集落を開く土地へ向かっている。`);
    body.push('「火を焚ける場所が見つかれば、そこが新しい村になる」');
  }
  if (t.follow) body.push(`（${Hero.heroCall(g)}の後についてきている。目的の集落の柵の内側に入ると、その集落の住民になる。）`);
  const opts: DialogOption[] = [];
  if (t.kind !== 'pioneer') {
    if (!t.follow) {
      const full = followers(g).length >= followMax(g);
      opts.push({
        label: 'ついて来い（案内する）',
        disabled: full,
        note: full ? `（連れていけるのは${followMax(g)}人まで）` : `（連れている人 ${followers(g).length}/${followMax(g)}）`,
        action: () => { ui.toast(follow(g, r, true)); close(ui, g); },
      });
    } else opts.push({ label: '一人で行け', action: () => { ui.toast(follow(g, r, false)); close(ui, g); } });
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(`${TRIP_NAMES[t.kind]}　${Kin.fullName(r)}`, body, opts);
}

const NPC_LINES = [
  '「誓ったのは、この柵の内の者たちにだ。倒れれば、それまでの身だがな」',
  '「昼のうちに墓所の番人を減らしておけば、夜は少しは楽になる」',
  '「誓いを立ててから、夜を家で過ごしたことはない」',
  '「祭壇の主には、見張りを連れて挑む。一人では勝てぬ相手だ」',
];

function talkNpc(g: Game, ui: UI, n: NpcKnight): void {
  const s = g.settlement(n.sid);
  const r = g.resident(n.rid ?? null);
  // 夜明けに人へ戻って眠り込んでいる騎士（§28）は、話さない。
  const asleep = r?.slumberT != null;
  const body = [`${s?.name ?? ''}の聖堂で誓いを立てた騎士。${r ? `${Math.floor(r.age)}歳。` : ''}`, asleep ? '（泥と血にまみれて、深く眠り込んでいる。揺すっても目を覚まさない）' : g.rng.pick(NPC_LINES)];
  if (r?.infectedDay != null) body.push('（傷が黒ずんでいる。噛まれたのだ）');
  if (n.hp < n.maxHp * 0.6) body.push('（深い傷を負っている）');
  const opts: DialogOption[] = [];
  // 正体が知られた騎士も、主人公が迎え入れを決められる自分の集落では、主人公が追い出しを言い渡す（皆が迫り続けるので、言い渡す手を残す。§28）。
  // 疑いだけで騎士を追い出す手は出さない（住民の疑いのくじも騎士を疑わない）。
  if (r && s && s.id === g.homeSid && heroDecides(g) && r.exposedDay != null && Werewolf.cursed(r)) {
    opts.push({ label: '人狼として追い出す', note: '（皆が追い出せと迫っている。誓いは終わる）', action: () => { ui.toast(Werewolf.banish(g, r, true)); close(ui, g); } });
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(`騎士　${n.name}`, body, opts);
}

function talkResident(g: Game, ui: UI, r: Resident): void {
  const s = g.settlement(r.sid)!;
  const bound = s.id === g.homeSid;
  // 打って出て柵の外で斃れた家族のことは、翌朝から最初に一度だけ言う（§45）。
  const line = Sortie.griefLine(g, r) ?? lineFor(g, r);
  const opts: DialogOption[] = [];
  if (r.job === 'priest' && r.age >= 15) {
    const ch = chapelOf(g, s);
    const nearChapel = ch && isStanding(ch) && dist(r.x, r.y, ch.doorX, ch.doorY) < 90;
    opts.push({
      label: '傷を診てもらう',
      disabled: !nearChapel,
      note: nearChapel ? '' : '（聖堂のそばでなければできない）',
      action: () => { ui.toast(priestHeal(g, s)); close(ui, g); },
    });
  }
  // 薬師に感染を治してもらう（§40。司祭のいない集落でも助かるように）。
  if (r.job === 'herbalist' && r.age >= 15 && Hero.heroOf(g)?.infectedDay != null) {
    const why = !Residents.inHealRange(r.x, r.y, s) ? '（集落のそばでなければできない）' : s.stock.herb < Jobs.herbCost(g, s) ? '（薬草が足りない）' : '';
    opts.push({ label: '感染を診てもらう', disabled: !!why, note: why, action: () => { ui.toast(herbalistCure(g, s, r)); close(ui, g); } });
  }
  // 手当てする（「治す」。§26 E）。
  const tw = Work.tendBlocker(g, r);
  if (tw !== '傷はない' && !(tw ?? '').startsWith('「治す」')) opts.push({ label: r.infectedDay != null ? '薬草で感染を治す' : '傷を手当てする', disabled: !!tw, note: tw ? `　― ${tw}` : '', action: () => { const w = Work.startTend(g, r); if (w) ui.toast(w); close(ui, g); } });
  // 連れ合いに申し込む（§26 B）。
  const hero = Hero.heroOf(g);
  if (hero && Flow.canPropose(g, hero, r)) opts.push({ label: '連れ合いに申し込む', note: `（「話す」${Math.floor(skill(hero, 'talk'))}）`, action: () => { ui.toast(Flow.propose(g, hero, r)); close(ui, g); } });
  if (hero) Flow.talked(g, hero, r);
  const asks = (bound || skill(hero, 'talk') >= 30) && r.age >= 15;
  if (asks) {
    // 頼む：ほかの集落へ移り住んでくれ（主人公が連れていく）。
    const known = g.settlements.filter((o) => !o.fallen && !o.holy && o.id !== s.id && o.seen && !o.seen.fallen);
    const full = followers(g).length >= followMax(g);
    const sworn = r.job === 'knight';
    opts.push({
      label: 'ほかの集落へ移り住んでくれ',
      disabled: sworn || !known.length || full,
      note: sworn ? '（騎士は誓った集落を離れない）' : !known.length ? '（ほかの集落をまだ知らない）' : full ? `（連れていけるのは${followMax(g)}人まで）` : `（${Hero.heroCall(g)}が連れていく）`,
      action: () => askMove(g, ui, r, known),
    });
  }
  // 人狼と疑い、追い出す：主人公が迎え入れを決められる自分の集落で（濡れ衣かもしれない。設計書 §28）。
  if (bound && heroDecides(g) && r.age >= 15 && r.id !== g.heroRid && r.job !== 'knight') {
    opts.push({ label: '人狼と疑い、追い出す', note: r.exposedDay != null ? '（皆が追い出せと迫っている）' : '（濡れ衣かもしれない）', action: () => { ui.toast(Werewolf.banish(g, r, true)); close(ui, g); } });
  }
  opts.push({ label: '住民手帳で見る', disabled: !bound, action: () => ui.notebook(g, r.id) });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  const status: string[] = [];
  if (r.exposedDay != null && r.curseDay != null) status.push('人狼だと知られている');
  if (r.hp < 50) status.push('傷を負っている');
  if (r.infectedDay != null) status.push(`感染している（${Funeral.infectionLeft(g, r) <= 1 ? '今日の夕暮れに死ぬ' : `あと${Funeral.infectionLeft(g, r)}日`}。司祭と薬草で治る）`);
  if (r.satiety < 30) status.push('飢えている');
  const where = bound ? '' : `${s.name}の`;
  ui.dialog(`${Kin.fullName(r)}　${where}${personLabel(r.age, r.job, r.sex, r.role)}・${Math.floor(r.age)}歳`, [`「${line}」`, ...(status.length ? [`（${status.join('・')}）`] : []), ...(asks ? [] : ['（頼み事ができるのは、自分の集落の住民だけだ。「話す」が 30 になれば、ほかの集落でも頼める。）'])], opts);
}

function askMove(g: Game, ui: UI, r: Resident, known: Settlement[]): void {
  const opts: DialogOption[] = known.map((o) => {
    // 主人公も歩いて行けない集落（川向こう）は、理由を添えて選べないようにする。
    const cut = !canReach(g, r.x, r.y, o);
    return {
      label: `${o.name}へ`,
      disabled: cut,
      note: cut ? '　（今は川を渡れない）' : `　${o.seen!.pop}人（${o.seen!.day}日目に${o.seen!.heard ? '聞いた' : '見た'}）・ここから${Math.round(dist(r.x, r.y, o.x, o.y) / 100) * 100}歩ほど`,
      action: () => { ui.toast(askToMove(g, r, o)); close(ui, g); },
    };
  });
  opts.push({ label: 'やめる', action: () => close(ui, g) });
  ui.dialog(`${r.name}に頼む`, [`どの集落へ移り住んでもらうか。${Hero.heroCall(g)}が道中を連れていく。`, '（目的の集落の柵の内側に入ると、その集落の住民になる。夜になれば近くの集落へ逃げ込む。）'], opts);
}

function inspectBuilding(g: Game, ui: UI, b: Building, hooks: InteractHooks): void {
  const s = g.settlement(b.sid)!;
  const def = BUILD_DEFS[b.type];
  if (s.fallen) {
    // 陥落した集落の跡：最後の記録が「この世界の記録」に入る（設計書 §19）。
    const body = [`${s.name}の${def.name}だったもの。焼け焦げた梁が、灰の中に突き出している。`];
    if (b.type === 'graveplot' || b.type === 'ashstele') body.push(...Funeral.graveBody(g, b).slice(1));
    const fr = s.fallRecord;
    if (fr) {
      body.push(`${s.name}は${s.fallenDay}日目に落ちた（${settlementAge(g, s)}）。死んだ者 ${fr.deaths}人。${fr.last ? `最後に死んだのは${fr.last}（${fr.lastCause}）。` : ''}${fr.fled.length ? `${fr.fled.join('と')}が逃げ延びた。` : ''}`);
      if (!g.fallSeen.includes(s.id)) {
        g.fallSeen.push(s.id);
        g.toasts.push(`「この世界の記録」に${s.name}の最後が書き加えられた。（Tab で手帳）`);
      }
    }
    ui.dialog(`${s.name}の${def.name}の跡`, body, [{ label: '立ち去る', action: () => close(ui, g) }]);
    return;
  }
  const bound = s.id === g.homeSid;
  if (b.type === 'noticeboard') return Oath.canDirect(g, s) ? priorityBoard(g, ui, s) : settlementBoard(g, ui, s);
  if (b.type === 'graveplot' || b.type === 'ashstele') {
    const body = Funeral.graveBody(g, b);
    if (!bound) body.unshift(`${s.name}の${def.name}。`);
    const un = Funeral.unburiedText(g, s);
    if (un) body.push(`（${un}）`);
    ui.dialog(bound ? def.name : `${s.name}の${def.name}`, body, [{ label: '立ち去る', action: () => close(ui, g) }]);
    return;
  }
  const body: string[] = [def.desc];
  if (!bound) body.unshift(`${s.name}の${def.name}。`);
  if (b.progress < 1) body.push(`建設中（${Math.floor(b.progress * 100)}%）`);
  else if (b.maxHp < 9000) {
    const pct = Math.round((b.hp / b.maxHp) * 100);
    body.push(b.broken ? '壊れていて使えない。大工が直すのを待つしかない。' : `傷み具合：${pct >= 95 ? 'しっかりしている' : pct >= 70 ? '少し傷んでいる' : pct >= 40 ? 'ひどく傷んでいる' : '今にも崩れそうだ'}（${pct}%）`);
  }
  if (b.type === 'farm') body.push(`実り：${Math.floor((b.growth ?? 0) * 100)}%`);
  if (b.type === 'farm' && b.evict) body.push('新しい柵の線に縄が張られている。次の刈り入れを済ませたら取り払われる。');
  const opts: DialogOption[] = [];
  // 畑の世話・刈り入れ（§26 E）。
  if (b.type === 'farm' && b.progress >= 1) {
    const why = Work.farmBlocker(g, b);
    const ripe = (b.growth ?? 0) >= 1;
    opts.push({ label: ripe ? '刈り入れる' : '畑の世話をする', disabled: !!why, note: why ? `　― ${why}` : `（「耕す」${Math.floor(skill(Hero.heroOf(g), 'farm'))}）`, action: () => { const w = Work.startFarm(g, b); if (w) ui.toast(w); close(ui, g); } });
  }
  // 建てるのを手伝う・直す（§26 E）。
  if (b.type !== 'farm' && b.maxHp < 9000 && (b.progress < 1 || b.broken || b.hp < b.maxHp) && !b.upgrade) {
    const why = Work.buildBlocker(g, b);
    opts.push({ label: b.progress < 1 ? '建てるのを手伝う' : '直す', disabled: !!why, note: why ? `　― ${why}` : `（「建てる」${Math.floor(skill(Hero.heroOf(g), 'build'))}）`, action: () => { const w = Work.startBuild(g, b); if (w) ui.toast(w); close(ui, g); } });
  }
  if (b.occupants.length) {
    const names = b.occupants.map((id) => g.resident(id)).filter((r): r is Resident => !!r).map((r) => `${r.name}（${personLabel(r.age, r.job, r.sex, r.role)}）`);
    body.push(`中にいる者：${names.join('、')}`);
  } else if (b.type === 'house' || b.type === 'chapel' || b.type === 'storehouse') body.push('中には誰もいない。');
  if (b.type === 'house') {
    const dwellers = g.rOf(s).filter((r) => r.homeId === b.id).map((r) => r.name);
    body.push(`住んでいる者：${dwellers.length ? dwellers.join('、') : 'なし'}`);
  }
  const usable = isStanding(b);
  if (b.type === 'smithy' && usable) opts.push(...smithyOptions(g, ui, s, b, body));
  if ((b.type === 'chapel' || b.type === 'storehouse') && usable) {
    const own = bound ? s : null;
    const food = (g.body.carrying.food ?? 0) + (own ? own.stock.food : 0);
    // 運ぶ・届ける（設計書 §14）。表示が「納める」なので、一番上に置く（§31）。
    if (canDeliverAt(g, b)) {
      opts.push({ label: `運んできた物を${s.name}に納める`, note: `（${deliverText(g, s.id)}）`, action: () => { ui.toast(deliver(g, s)); close(ui, g); } });
    }
    opts.push({ label: '食料を口にする', note: `（${bound ? '蓄えの' : '運んでいる'}食料 ${Math.floor(food)}）`, disabled: food < 1, action: () => { ui.toast(eat(g, own)); close(ui, g); } });
    if (bound) {
      const room = carryMax(g) - load(g);
      opts.push({
        label: '食料を受け取る（5）',
        note: `（運んでいる物 ${carryText(g)}・蓄え ${Math.floor(s.stock.food)}）`,
        disabled: room <= 0 || s.stock.food < 1,
        action: () => { ui.toast(takeFood(g, s, 5)); close(ui, g); },
      });
    }
  }
  if (b.type === 'chapel' && usable) {
    const priest = g.rOf(s).find((r) => r.job === 'priest' && r.age >= 15 && (r.inside === b.id || dist(r.x, r.y, b.doorX, b.doorY) < 90));
    opts.push({
      label: '司祭に傷を診てもらう',
      disabled: !priest,
      note: priest ? '' : '（司祭が近くにいない）',
      action: () => { ui.toast(priestHeal(g, s)); close(ui, g); },
    });
    // 誓いを立てる・立て直す・解く（§29）。
    const hr0 = Hero.heroOf(g);
    const knights = Oath.knightsOf(g, s).map((n) => n.name);
    body.push(`誓った騎士：${knights.length || (Hero.sworn(g) && hr0?.sid === s.id) ? [...(Hero.sworn(g) && hr0?.sid === s.id ? [hr0.name] : []), ...knights].join('、') : 'いない'}（${Oath.oathCap(g, s)}人まで）`);
    if (Hero.sworn(g) && hr0?.sid === s.id) {
      const why = Work.unbindBlocker(g);
      opts.push({ label: '誓いを解く', disabled: !!why, note: why ? `　― ${why}` : '（剣と鎧は聖堂に返す）', action: () => unbindDialog(g, ui) });
    } else if (hr0 && hr0.age >= 15) {
      const why = Work.swearBlocker(g, s);
      const label = Hero.sworn(g) ? 'この聖堂で誓いを立て直す' : '誓いを立て、この集落を守る騎士になる';
      opts.push({ label, disabled: !!why, note: why ? `　― ${why}` : Hero.sworn(g) ? '（仕える集落を移す）' : '', action: () => swearDialog(g, ui, s) });
    }
    const hr = Hero.heroOf(g);
    if (hr?.job === 'bellringer' && hr.sid === s.id) {
      const why = Work.bellBlocker(g, s);
      opts.push({ label: '鐘を鳴らす', disabled: !!why, note: why ? `　― ${why}` : '（皆が早く籠もる。だが鐘の音は死者も寄せる）', action: () => { const w = Work.startBell(g, s); if (w) ui.toast(w); close(ui, g); } });
    }
  }
  if ((b.type === 'chapel' || b.type === 'house') && usable) {
    const commoner = !Hero.sworn(g);
    if (g.night && commoner) {
      // 騎士でなければ、夜は家に籠もって朝を待てる（騎士は夜は籠もらず守りに立つ誓い。§29）。
      opts.push({ label: '戸を閉ざして朝を待つ', note: '（家が破られれば、外へ放り出される）', action: () => { ui.closeModal(); hooks.shelter(b.id); } });
    } else {
      opts.push({
        label: '夕方まで休む',
        disabled: g.night,
        note: g.night ? '（夜は休めない）' : '',
        action: () => { ui.closeModal(); hooks.rest(); },
      });
    }
  }
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(bound ? def.name : `${s.name}の${def.name}`, body, opts);
}

/** 誓いの前に、得る物と手放す物を確かめる（§22 の表：騎士になる。§29）。 */
function swearDialog(g: Game, ui: UI, s: Settlement): void {
  const again = Hero.sworn(g);
  ui.dialog(again ? '誓いを立て直す' : '誓い', again ? [
    `${g.home.name}の誓いを解き、${s.name}の聖堂で誓いを立て直す。`,
    `${g.home.name}の聖堂の剣と鎧は返し、${s.name}の聖堂の物を授かる。これからは${s.name}に住み、${s.name}を守る。`,
  ] : [
    `${s.name}の聖堂で、この集落を守る誓いを立てる。`,
    '得る物：聖堂に伝わる剣と鎧。「戦う」が伸びやすくなる。皆に頼られ、敬われる。',
    '手放す物：独り身を守り、結ばれることも子を持つこともない。夜は籠もらず、門に立つ。この集落を夜に空けて被害が出れば、信頼を失う。群れや主には、真っ先に立たされる。',
    '倒れれば、ほかの人と同じく、それが最期になる。',
  ], [
    { label: again ? '誓いを立て直す' : '誓いを立てる', action: () => { const w = Work.startSwear(g, s); if (w) ui.toast(w); close(ui, g); } },
    { label: 'やめる', action: () => close(ui, g) },
  ], 1);
}

function unbindDialog(g: Game, ui: UI): void {
  ui.dialog('誓いを解く', [
    '誓いを解けば、ふたたび人の暮らしに戻る。結ばれることも、夜に家へ籠もることもできる。',
    '聖堂の剣と鎧は返す。この集落の守り手は、一人減る。',
  ], [
    { label: '誓いを解く', action: () => { const w = Work.startUnbind(g); if (w) ui.toast(w); close(ui, g); } },
    { label: 'やめる', action: () => close(ui, g) },
  ], 1);
}

/** 務めを選ぶ（騎士でない大人。§26 E）。 */
const JOB_CHOICES: Job[] = ['farmer', 'gatherer', 'hunter', 'carpenter', 'blacksmith', 'priest', 'watchman', 'gravekeeper', 'herbalist', 'peddler', 'bellringer', 'exorcist'];
export const JOB_DESC: Partial<Record<Job, string>> = {
  farmer: '畑を耕し、刈り入れる', gatherer: '木と石と薬草を集める', hunter: '獣を狩る', carpenter: '建てて直す', blacksmith: '鉄を打つ（鍛冶場があれば）',
  priest: '弔い、治し、清める', watchman: '夜の門を守る', gravekeeper: '墓を守り、起き上がりを遅らせる。皆に少し避けられる', herbalist: '沼で薬草を摘み、煎じる。薬草一つで二人を治す',
  peddler: '集落の間で物を運び、礼を受け取る。家を空けがち', bellringer: '夕方に鐘を鳴らす。皆が早く籠もるが、死者も寄る', exorcist: '穢れを清め、主を弱らせる。穢れに触れて病みやすい',
};
export function jobBoard(g: Game, ui: UI, after?: () => void): void {
  const r = Hero.heroOf(g)!;
  const opts: DialogOption[] = JOB_CHOICES.map((j) => ({
    label: `${JOB_NAMES[j]}${r.job === j ? '（いまの務め）' : ''}`,
    note: `　${JOB_DESC[j] ?? ''}・${SKILL_NAMES[JOB_SKILL[j]!]} ${Math.floor(skill(r, JOB_SKILL[j]!))}`,
    disabled: r.job === j,
    action: () => { Flow.setHeroJob(g, j); ui.toast(`${r.name}は${JOB_NAMES[j]}の務めを負った。`); if (after) after(); else close(ui, g); },
  }));
  const body = ['何をして暮らすか。務めによって、伸びやすい技と見た目、できることが変わる。'];
  // 分かれ道から来た時（after がある時）は、選ぶまで閉じられない。
  if (after) { ui.ask('務めを選ぶ', body, opts, -1); return; }
  opts.push({ label: 'やめる', action: () => close(ui, g) });
  ui.dialog('務めを選ぶ', body, opts);
}

function settlementBoard(g: Game, ui: UI, s: Settlement): void {
  const knights = Oath.knightsOf(g, s).map((n) => n.name);
  const hr0 = Hero.heroOf(g);
  const why = hr0 && Oath.distrusted(g, hr0) ? '（誓いを破ったあなたの言葉には、いまは誰も耳を貸さない。）' : '（ほかの集落の掲示板で示すには、「建てる」60 が要る。）';
  const body = [
    `${s.name}の掲示板。何を建てるかは、この集落の住民が決めている。${why}`,
    `住民 ${g.rOf(s).length}人・見張り ${watchCount(g, s)}人・騎士 ${knights.length ? knights.join('、') : 'いない'}`,
    `蓄え：食料 ${Math.floor(s.stock.food)}・木材 ${Math.floor(s.stock.wood)}・石 ${Math.floor(s.stock.stone)}・鉄 ${Math.floor(s.stock.iron)}・薬草 ${Math.floor(s.stock.herb)}`,
  ];
  const un = Funeral.unburiedText(g, s);
  if (un) body.push(un);
  const r = Hero.heroOf(g);
  const opts: DialogOption[] = [];
  if (r && !Hero.sworn(g) && r.sid === s.id && r.age >= 15) opts.push({ label: '務めを選ぶ', action: () => jobBoard(g, ui) });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog(`${s.name}の掲示板`, body, opts);
}

function priorityBoard(g: Game, ui: UI, s: Settlement): void {
  const body = ['村の大工に、次に何を建てるかを示す。示せるのは一つだけ。他のことは住民に任せる。'];
  body.push(`いまの優先：${s.priority ? priorityName(g, s, s.priority) : 'なし（住民に任せる）'}`);
  body.push(`蓄え：木材 ${Math.floor(s.stock.wood)}・石 ${Math.floor(s.stock.stone)}・鉄 ${Math.floor(s.stock.iron)}・薬草 ${Math.floor(s.stock.herb)}`);
  const un = Funeral.unburiedText(g, s);
  if (un) body.push(un);
  const pending = g.bOf(s).filter((b) => b.progress < 1 || b.upgrade).map((b) => (b.upgrade ? '鍛冶場の増築' : BUILD_DEFS[b.type].name));
  if (pending.length) body.push(`建設中：${pending.join('、')}`);
  const opts: DialogOption[] = CHOOSABLE.map((t: BuildingType) => {
    const blocker = priorityBlocker(g, s, t);
    const afford = canAfford(g, s, t);
    return {
      label: `${priorityName(g, s, t)}${s.priority === t ? '（選択中）' : ''}`,
      note: `　${costText(priorityCost(g, s, t))}${blocker ? `　― ${blocker}` : !afford ? '　― 資材が足りない' : ''}`,
      disabled: !!blocker,
      action: () => {
        s.priority = t;
        g.play('ui_select');
        ui.toast(`次は${priorityName(g, s, t)}に取りかかるよう伝えた。`);
        ui.closeModal();
      },
    };
  });
  opts.push({ label: '住民に任せる', action: () => { s.priority = null; ui.toast('建てる物は住民に任せた。'); ui.closeModal(); } });
  const hr = Hero.heroOf(g);
  if (hr && !Hero.sworn(g) && hr.sid === s.id && hr.age >= 15) opts.push({ label: '務めを選ぶ', action: () => jobBoard(g, ui) });
  opts.push({ label: '立ち去る', action: () => close(ui, g) });
  ui.dialog('掲示板', body, opts);
}
