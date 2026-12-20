// NPC の騎士（聖堂で誓いを立てた住民。§29）。夜は自分の集落を守り、昼は集落の近くの番人を減らしに行く。設計書 §14・§26・§29。
// 一つの聖堂に誓える人数は oath.ts。倒れればその場で死に、年を取り、腹が減り、病む（住民と同じ）。
// 主人公の近くの集落（住民一人ずつ動かしている集落）にいる時だけ動く。遠くでは、集落の守りの数字に効く（life.ts）。
import type { Game } from './game';
import type { NpcKnight, Settlement, Site, Undead } from './types';
import { dist, angleDiff, awayFrom } from '../core/math';
import { findPath, cellCenter, residentPassable, wallBetween } from '../world/nav';
import * as Gate from './gate';
import { dayLen, mendRate } from './time';
import { RING_R, PROWLING as PROWLING_ } from './constants';
import { chapelOf, settlementAt } from './settlement';
import { sourceUp } from './miasma';
import * as Miasma from './miasma';
import { leashRadius, lordOf, lordName, hasLord, siteGuards, quellBy, lordDeathText, lordSiteNear, smithy, hasBlacksmith, GEAR, forgeIron, FORGE_TIME, pileLeft, PYRE_LIGHT_TIME, SMITHY_UPGRADE, knightsNeedTier, heroNextIron, KNIGHT_FORGE_SPARE } from './expedition';
import type { Resident, GearSlot, Gear } from './types';
import { Rng } from '../core/rng';
import { RAID_RANGE, DETAIL_FAR } from './constants';
import { forgeMul } from './character';
import { practice, skill as skillOf } from './skills';
import { maybeInfect } from './funeral';
import { CHAPEL_GEAR, knightsOf, oathRoom, swornCount, swearerBlocker } from './oath';
import * as Residents from './residents';
import * as Werewolf from './werewolf';
import * as Watch from './watch';
import * as Brawl from './brawl';
import { knightBody, npcPresent as npcPresent_ } from './whereabouts';
import { COMBO, CHAIN as CHAIN_, STAMINA, bodyOf, chainGap as chainGap_, nextStep as nextStep_, recover as recover_, fresh as fresh_, spend as spend_, dodgeSafe as dodgeSafe_, HIT, GUARD_BITE, type ComboStep } from './arms';
// 騎士ごとに毎フレーム使うので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。
const SWORD = COMBO.sword, CHAIN = CHAIN_, chainGap = chainGap_, nextStep = nextStep_, recover = recover_, fresh = fresh_, spend = spend_, dodgeSafe = dodgeSafe_;
/** 騎士の体（主人公の騎士と同じ。§44）。 */
const KNIGHT_BODY = bodyOf('knight', 30), ATTACK_COST = STAMINA.attack;
import type { Fighter } from './brawl';
import { hits as hits_, W_KNIGHT as W_KNIGHT_ } from './height';
import { hasSourceThing as hasSourceThing_ } from '../world/source';
import { patrolSpot } from '../world/execution';
const hasSourceThing = hasSourceThing_;
/** 敵の高さに届くか（height.ts）。騎士ごとに敵の数だけ呼ぶのでローカル変数にコピーする。 */
const hits = hits_, W_KNIGHT = W_KNIGHT_, PROWLING = PROWLING_, npcPresent = npcPresent_;
import { BEAT as BEAT_, WORK_RATE as WORK_RATE_, beatHit as beatHit_, workFrame as workFrame_ } from './beat';
const BEAT = BEAT_, WORK_RATE = WORK_RATE_, beatHit = beatHit_, workFrame = workFrame_;
/** いまの刻み（residents.ts。騎士ごと・フレームごとに呼ぶのでローカル変数にコピーする。循環 import の途中でコピーしないよう、初回の呼び出し時にコピーする）。 */
let nowOfL: typeof Residents.nowOf | undefined;
const nowOf = (g: Game): number => (nowOfL ??= Residents.nowOf)(g);
// 騎士ごと・敵ごとに毎フレーム呼ぶので、ローカル変数にコピーする（brawl.ts は undead.ts を import するので、使う時にコピーする。AGENTS.md「テストを書く時」）。
let brawlL: { aim: typeof Brawl.aimScore; answer: typeof Brawl.answerTell; approach: typeof Brawl.approach; mates: typeof Brawl.matesNear; gap: typeof Brawl.swingGap; step: typeof Brawl.stepDodge; braced: typeof Brawl.braced; torch: typeof Brawl.torchHand; flank: number } | undefined;
const brawl = () => (brawlL ??= { aim: Brawl.aimScore, answer: Brawl.answerTell, approach: Brawl.approach, mates: Brawl.matesNear, gap: Brawl.swingGap, step: Brawl.stepDodge, braced: Brawl.braced, torch: Brawl.torchHand, flank: Brawl.FLANK_SKILL });

const NAMES = ['ヴァルト', 'ラーデグンデ', 'ゼーバルト', 'ルートガー', 'ハーデヴィヒ', 'ゲーアハルト', 'イルムガルト', 'ヴィガント'];
const SPEED = 50;
const DAMAGE = 34;
export const REACH = 30;
/** 一振りが敵に届く距離。狙う敵を選ぶ時も、振った剣が届くかを決める時も、これを使う（ずれると、選んだ敵に空振りする）。 */
const SWING_REACH = REACH + 8;

/**
 * 騎士が誓いを立てる。from を渡せば、その住民が誓って騎士になる（§26 I・§29）。渡さなければ、世界の始まる前から誓っていた騎士
 * （名前と身の上を持つ住民として作る。世界の成り行きを変えないよう、自分の乱数で）。
 */
export function create(g: Game, s: Settlement, from?: Resident, gear?: Gear): NpcKnight {
  const used = new Set([...g.npcs.map((n) => n.name), ...g.residents.filter((r) => r.alive).map((r) => r.name)]);
  const name = from?.name ?? NAMES.find((n) => !used.has(n)) ?? NAMES[g.npcs.length % NAMES.length];
  const ch = chapelOf(g, s);
  let r = from;
  if (!r) {
    const rng = new Rng((g.world.seed ^ 0x3c6ef372) + g.npcs.length * 977);
    r = g.makeResident(s.id, rng.chance(0.7) ? 'm' : 'f', rng.int(22, 35), 'knight', 'founder', s.x, s.y, name, rng);
    g.note(r, `${s.name}の聖堂で誓いを立てた騎士。誓う前のことは、ほとんど語らない。`);
    r.skills = { ...r.skills, fight: rng.int(25, 40) };
  }
  r.job = 'knight';
  r.look = { ...r.look, job: 'knight' };
  r.task = null;
  // 夜明けの誓いは、家や聖堂・見張り台で夜を明かした人が立てる。騎士の住民は体が動き、住民の規則では動かさないので、
  // 中にいる・高い所にいる記録を残すと、ずっとそこにいることになる。
  Residents.leave(g, r);
  Watch.dropResident(g, r);
  g.residentsChanged();
  const body = KNIGHT_BODY.hp;
  const n: NpcKnight = {
    id: g.id(), name, sid: s.id, x: ch ? ch.doorX : s.x, y: ch ? ch.doorY + 10 : s.y, facing: Math.PI / 2,
    hp: body, maxHp: body, action: 'none', actionT: 0, hitDone: false, cooldown: 0, anim: 0, moving: false,
    dead: false, gone: false, gear: gear ? { ...gear } : { sword: CHAPEL_GEAR.sword, armor: CHAPEL_GEAR.armor, shield: 0 }, patrol: -1, patrolDay: 0, pathFor: '', path: [], healedDay: 0,
    rid: r.id,
  };
  g.npcs.push(n);
  return n;
}

/** 騎士の住民の、NPC の騎士の体（主人公が離れた時に集落が落ちていた騎士などは、体を持たない。騎士の住民は描かないので、体のない騎士は見えない）。 */
export function npcOf(g: Game, r: Resident): NpcKnight | undefined {
  return knightBody(g, r);
}

/** 出立する騎士を見送る住民（そばで外に立ち、話していない大人。主人公・騎士（騎士の住民は描かない）・倒れ伏した・獣の姿・眠る人狼・匿われている・感染した・追われた人は見送らない）。 */
export function seerOff(g: Game, s: Settlement, n: NpcKnight): Resident | undefined {
  return g.rOf(s).find((o) => o.alive && o.age >= 15 && o.inside == null && o.sayT <= 0 && o.id !== g.heroRid && o.job !== 'knight' && o.beast == null && o.slumberT == null && !o.down && !o.hidden && o.infectedDay == null && o.exiled == null && dist(o.x, o.y, n.x, n.y) < 160);
}

/** 騎士の住民。 */
export function residentOf(g: Game, n: NpcKnight): Resident | undefined {
  return n.rid == null ? undefined : g.resident(n.rid);
}

/** 騎士が死ぬ（体が倒れ、住民の一生も終わる。亡骸は倒れた所に）。foe は、夜の敵に討たれたか（集落が夜に人を失ったと数える）。 */
export function fall(g: Game, n: NpcKnight, cause: string, text?: string, foe = false, captureAbstract?: boolean): void {
  if (n.gone) return;
  const s = g.settlement(n.sid);
  if (text) g.report(s, text, 'death', true);
  g.markYear(4, `騎士${n.name}が倒れた`);
  const r = residentOf(g, n);
  if (r && r.alive) Residents.die(g, r, cause, false, foe, false, captureAbstract);
  n.gone = n.dead = true;
  n.action = 'down';
  n.duel = undefined;
  n.assault = undefined;
  // 担いでいた鉄は、倒れた所に落ちる（世界から消さない）。
  if (n.haul?.got) g.drops.push({ id: g.id(), x: n.x, y: n.y + 2, load: { iron: n.haul.got } });
  n.haul = undefined;
  n.guardRid = undefined;
  if (s) s.knightGoneDay = g.clock.day;
}

/** from は打った者の場所（血はそこから離れる向きへ飛ぶ）。 */
export function hurtNpc(g: Game, n: NpcKnight, dmg: number, by = 'zombie', from?: { x: number; y: number }): void {
  // 眠り込んだ騎士も傷を負う。跳び退いた始めの間は打たれない（主人公の回避と同じ）。
  if (!npcPresent(n) || dodgeSafe(n.dodge)) return;
  n.hp = Math.max(0, n.hp - dmg * (GEAR.armor[n.gear.armor]?.take ?? 1));
  if (n.action !== 'attack') { n.action = 'hurt'; n.actionT = 0; }
  g.play('hurt', n.x, n.y, 0.6);
  g.addBlood(n.x, n.y, 10, 0.5, awayFrom(n.x, n.y, from));
  // 屍者に噛まれれば、住民と同じく感染することがある（§29）。
  const r = residentOf(g, n);
  if (r && (by === 'zombie' || by === 'bloated' || by === 'hanged' || by === 'dog')) maybeInfect(g, r, GEAR.armor[n.gear.armor]?.take ?? 1);
  // 獣の姿の人狼に裂かれると、3 割で呪われる（設計書 §28）。
  if (r && by === 'werewolf') Werewolf.maybeCurse(g, r);
  if (n.hp <= 0) {
    g.play('knight_down', n.x, n.y, 0.8);
    const s = g.settlement(n.sid);
    fall(g, n, by === 'sourcelord' ? lordDeathText(g, lordSiteNear(g, n.x, n.y)) : DEATH_BY[by] ?? '戦いの中で倒れた', `${s?.name ?? ''}の騎士${n.name}が倒れた。もう起き上がらない。`, true, false);
  }
}

/** 盾で受けて通った傷（§44。主人公が盾で受けた時と同じく、噛まれても感染せず、怯まない）。これで倒れるなら、ふつうの傷として倒れる。 */
export function chipNpc(g: Game, n: NpcKnight, dmg: number, by: string, from?: { x: number; y: number }): void {
  const x = dmg * (GEAR.armor[n.gear.armor]?.take ?? 1);
  if (n.hp - x <= 0) hurtNpc(g, n, dmg, by, from);
  else n.hp -= x;
}

const DEATH_BY: Record<string, string> = {
  zombie: '屍者に襲われ、騎士として斃れた', skeleton: '骸骨兵に斬られ、騎士として斃れた', wraith: '死霊に命を啜られた', deadknight: '屍騎士に斬られた', werewolf: '獣に裂かれ、騎士として斃れた',
};

export function onDusk(g: Game): void {
  for (const n of g.npcs) n.patrol = -1;
}

export function onDawn(g: Game): void {
  g.npcDug.clear(); // 掘る途中で止めた騎士（倒れた・戻った）の分も残さない
  for (const n of g.npcs) {
    if (n.dead || n.gone) continue;
    n.assault = undefined;
    // 司祭がいれば傷を診てもらう。
    const s = g.settlement(n.sid);
    if (s && n.hp < n.maxHp && g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15)) {
      n.hp = Math.min(n.maxHp, n.hp + 60);
      n.healedDay = g.clock.day;
    }
  }
}

/** 祭壇に挑めるか（数日に一度・傷が浅い。§20）。 */
function readyToAssault(g: Game, n: NpcKnight, s: Settlement): boolean {
  if (n.dead || n.gone || n.hp < n.maxHp * 0.8 || g.clock.day - (n.assaultDay ?? -99) < 3) return false;
  return canLeave(g, s);
}

/** 留守にしてよいか（§26 J）：前の夜に人を失ったばかり・感染者がいる時は出ない。 */
function canLeave(g: Game, s: Settlement): boolean {
  if (s.lossDay != null && g.clock.day - s.lossDay <= 1) return false;
  if (g.rOf(s).some((r) => r.infectedDay != null)) return false;
  return true;
}

/** 主人公が祭壇の主と戦える近さ。NPC の騎士はこの内なら数字でなく本当に斬り合い、見張りと遠くの騎士は数字で挑まない。 */
const DUEL_NEAR = 400;

/**
 * 主人公が祭壇に挑みに来ているか（数字の挑戦を見送る時）。起きている主のそばにいるか、集落の柵の外で穢れの元のそばにいる。
 * 柵の内にいるだけなら数えない（祭壇の近い集落で暮らす主人公が、その祭壇への挑戦を止め続けないように）。
 */
export function heroAtAltar(g: Game, st: Site): boolean {
  if (g.body.dead) return false;
  const lord = lordOf(g, st.id);
  // 通りを巡るだけの騎手は、町の外からそばを通っても挑みに来たのではない（§51）。町の中にいれば、目の前で数字の挑戦に消えないよう、いると見る。
  if (lord && lord.patrol != null) { if (dist(g.body.x, g.body.y, st.x, st.y) < st.r + 40) return true; }
  else if (lord && dist(g.body.x, g.body.y, lord.x, lord.y) < DUEL_NEAR) return true;
  return !settlementAt(g, g.body.x, g.body.y) && dist(g.body.x, g.body.y, st.sourceX, st.sourceY) < DUEL_NEAR;
}

/** 騎士のいない集落の見張りが挑むなら、率いる者・連れていく者・挑む先・強さ。挑めなければ undefined。 */
export function watchPlan(g: Game, s: Settlement): { lead: Resident; others: Resident[]; st: Site; power: number } | undefined {
  const lead = watchLeader(g, s);
  if (!lead) return undefined;
  const others = escortOf(g, s).filter((w) => w !== lead).slice(0, 2);
  const power = Miasma.npcPower(g, s, { sword: 0, armor: 0, shield: 0 }, { rid: lead.id, escort: others.length });
  const st = Miasma.assaultTarget(g, s, power);
  return st ? { lead, others, st, power } : undefined;
}

/** 連れていく見張り（二人まで。夜の守りのため、見張りが三人以上いる時だけ）。 */
function escortOf(g: Game, s: Settlement): Resident[] {
  const w = g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15 && r.hp > 60 && r.id !== g.heroRid);
  return w.length >= 3 ? w.slice(0, 2) : w.length === 2 ? w.slice(0, 1) : [];
}

/** NPC の騎士が挑む先（自分の強さで勝てそうで、挑む要のある祭壇）。 */
export function knightTarget(g: Game, n: NpcKnight, s: Settlement): Site | undefined {
  return Miasma.assaultTarget(g, s, powerOf(g, n, s));
}

function powerOf(g: Game, n: NpcKnight, s: Settlement): number {
  n.escort = escortOf(g, s).length;
  return Miasma.npcPower(g, s, n.gear, n);
}

/** 見張りの挑戦と騎士への同行は、どちらも数字で決まる。 */
function watchFell(g: Game, w: Resident, cause: string): void {
  Residents.die(g, w, cause, false, false, false, true);
}

/** 祭壇の主との戦いを数字で決める。勝てば主を討ち、骸をその場で火に送る。負ければ半ば（LOSS_DEATH）は斃れ、残りは深手を負って戻る（§29）。 */
function resolveAssault(g: Game, n: NpcKnight, s: Settlement, st: import('./types').Site): void {
  n.assault = undefined;
  const escort = escortOf(g, s);
  const win = Miasma.assaultWins(g, powerOf(g, n, s), st);
  // 連れていった見張りは、負ければ 4 人に 1 人、勝っても 20 人に 1 人が戻らない。
  for (const w of escort) {
    practice(g, w, 'fight', 120);
    if (g.rng.chance(win ? 0.05 : 0.25)) watchFell(g, w, `騎士${n.name}と${st.name}の${lordName(g, st)}に挑み、斃れた`);
  }
  const r = residentOf(g, n);
  if (r) practice(g, r, 'fight', 200);
  if (win) {
    const lordful = hasLord(g, st); // 討って浄めると系統の主の場所は主のいない場所に変わるので、先に見る
    n.hp = Math.max(20, n.hp - g.rng.range(20, 45));
    g.addFx({ kind: 'impact', x: n.x, y: n.y, z: 12, life: 0.3 });
    Miasma.lordFellAndSent(g, st, n.name, n.rid);
    if (r) g.note(r, `${Miasma.sourceTitle(st)}を${Miasma.quell(st).did}。${lordful ? '主の骸' : Miasma.sourceName(st)}は火に送った。${escort.length ? `見張りの${escort.map((w) => w.name).join('と')}が共にいた。` : ''}`);
  } else lostAssault(g, n, s, st);
}

/** 祭壇の主に負けた：半ば（LOSS_DEATH）は斃れ、残りは深手を負って戻る（§29：もう聖堂では目覚めない）。 */
export function lostAssault(g: Game, n: NpcKnight, s: Settlement, st: import('./types').Site): void {
  const lord = lordName(g, st);
  if (g.rng.chance(LOSS_DEATH)) {
    fall(g, n, `${st.name}の${lord}に挑み、斃れた`, `${s.name}の騎士${n.name}は、${st.name}の${lord}に挑み、斃れた。`, false, true);
  } else {
    g.report(s, `${s.name}の騎士${n.name}は、${st.name}の${lord}に敗れ、深手を負って戻った。`, 'bad', true);
    n.hp = Math.round(n.maxHp * 0.2);
  }
}

/** 負けた時に斃れる確率（§29 で作る時に決めた。残りは深手で戻る）。 */
export const LOSS_DEATH = 0.5;
/** 見張りが率いて祭壇に挑める「戦う」の技（§29：騎士のいない集落）。 */
export const WATCH_LEAD = 60;

/** 騎士のいない集落で、祭壇に挑む見張り（「戦う」60 以上で一番強い者）。 */
export function watchLeader(g: Game, s: Settlement): Resident | undefined {
  return g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15 && r.hp > 60 && r.id !== g.heroRid && skillOf(r, 'fight') >= WATCH_LEAD)
    .sort((a, b) => skillOf(b, 'fight') - skillOf(a, 'fight'))[0];
}

/**
 * 騎士のいない集落の見張りが、ほかの見張りを率いて祭壇に挑む（§29）。騎士の剣と鎧がない分、一段弱く数える。
 * 近くの集落でも数字だけで決める。負ければ率いた見張りは半ば斃れる。
 */
export function watchAssault(g: Game): void {
  for (const s of g.settlements) {
    if (s.fallen || s.holy || knightsOf(g, s).length || swornCount(g, s) > 0) continue;
    if (g.clock.day - (s.watchAssaultDay ?? -99) < 3 || !canLeave(g, s)) continue;
    const plan = watchPlan(g, s);
    if (!plan) continue;
    const { lead, others, st, power } = plan;
    if (g.rng.chance(0.4)) continue;
    // 主人公が挑む先にいる間は、数字で決めない（主が急に消えて焼け跡になり、火の場面が飛ぶ）。次の日に回す。
    if (heroAtAltar(g, st)) continue;
    s.watchAssaultDay = g.clock.day;
    const lord = lordName(g, st);
    const win = Miasma.assaultWins(g, power, st);
    for (const w of others) {
      practice(g, w, 'fight', 120);
      if (g.rng.chance(win ? 0.05 : 0.25)) watchFell(g, w, `見張りの${lead.name}と${st.name}の${lord}に挑み、斃れた`);
    }
    practice(g, lead, 'fight', 200);
    if (win) {
      Miasma.lordFellAndSent(g, st, lead.name, lead.id, true);
      g.note(lead, `見張りを率いて、${Miasma.sourceTitle(st)}を${Miasma.quell(st).did}。`);
    } else if (g.rng.chance(LOSS_DEATH)) {
      watchFell(g, lead, `見張りを率いて${st.name}の${lord}に挑み、斃れた`);
    } else {
      g.report(s, `${s.name}の見張り${lead.name}は、${st.name}の${lord}に敗れ、深手を負って戻った。`, 'bad', true);
      lead.hp = 30;
    }
  }
}

/** 遠くの集落の騎士：朝に、挑むかどうかと結果を数字で決める。 */
export function abstractAssault(g: Game): void {
  for (const n of g.npcs) {
    const s = g.settlement(n.sid);
    if (!s || s.fallen || g.detailed.has(s.id) || !readyToAssault(g, n, s)) continue;
    const target = knightTarget(g, n, s);
    if (!target || g.rng.chance(0.4)) continue;
    // 主人公が挑む先にいる間は、数字で決めない（見張りと同じ）。次の日に回す。
    if (heroAtAltar(g, target)) continue;
    n.assaultDay = g.clock.day;
    resolveAssault(g, n, s, target);
  }
}

/** 集落を畳む時（life.ts の fold）：鉄取り（担いでいた分は納めたことにする）と付き添いを終える。数字で進める間は持ち越さない。 */
export function fold(g: Game, s: Settlement): void {
  for (const n of knightsOf(g, s)) {
    if (n.haul?.got) s.stock.iron += n.haul.got;
    n.haul = undefined;
    n.guardRid = undefined;
    // 止まる騎士は、歩く姿・振りかけの剣のまま立たせない（挑みに出ている騎士は、主人公の近くでは歩き続けるので触らない）。
    if (!n.dead && n.assault == null && n.duel == null) { n.moving = false; n.action = 'none'; n.actionT = 0; }
  }
}

/** 集落が住民一人ずつ動き出した時：騎士を聖堂の前に置く。 */
export function unfold(g: Game, s: Settlement): void {
  const ch = chapelOf(g, s);
  if (!ch) return;
  for (const n of knightsOf(g, s)) {
    if (n.dead) continue;
    n.x = ch.doorX + g.rng.range(-10, 10);
    n.y = ch.doorY + 12;
    n.patrol = -1;
    n.path = [];
    n.pathFor = '';
    n.action = 'none';
    n.moving = false;
  }
}

function move(g: Game, n: NpcKnight, dx: number, dy: number, dt: number): boolean {
  const w = g.world;
  const ox = n.x, oy = n.y;
  // 閉じた門に突き当たったら、開けてもらう（設計書 §31）。夜に柵の内から出る時は、門の外に群れがいれば開けてもらえない。
  Gate.knockAhead(g, n.x, n.y, dx, dy, dt, g.night);
  const trapped = !residentPassable(w, w.cellOf(n.x, n.y));
  if (dx !== 0 && (trapped || residentPassable(w, w.cellOf(n.x + dx, n.y)))) n.x += dx;
  if (dy !== 0 && (trapped || residentPassable(w, w.cellOf(n.x, n.y + dy)))) n.y += dy;
  return n.x !== ox || n.y !== oy;
}

/** 追っても近づけない敵を諦める（設計書 §31）：経路が見つからない時はすぐ、近づけないまま CHASE_STUCK 秒たった時。 */
export const CHASE_STUCK = 6;
/** 諦めた敵を、追う相手に選ばない秒数。 */
export const CHASE_SKIP = 20;
/**
 * 追う歩みの記録（保存しない。読み込み直せば数え直す）：経路が見つからなかったか・一番近づいた距離と一番短かった残りの経路・
 * 近づけずにいる秒数・追っている敵・諦めた敵と残りの秒数。
 */
interface ChaseMem { noPath: boolean; best: number; bestLen: number; t: number; foe: number; skip: Map<number, number> }
const chaseMem = new WeakMap<NpcKnight, ChaseMem>();
function chaseOf(n: NpcKnight): ChaseMem {
  let m = chaseMem.get(n);
  if (!m) { m = { noPath: false, best: Infinity, bestLen: Infinity, t: 0, foe: -1, skip: new Map() }; chaseMem.set(n, m); }
  return m;
}

/** 騎士がその敵を、近づけずに諦めているか。 */
export function gaveUpOn(n: NpcKnight, id: number): boolean {
  return !!chaseMem.get(n)?.skip.has(id);
}

/** 目的地へ歩く。着いたら true。 */
function walk(g: Game, n: NpcKnight, x: number, y: number, dt: number, near = 6, knock = true): boolean {
  const d = dist(n.x, n.y, x, y);
  if (d <= near) { n.moving = false; return true; }
  const key = `${Math.round(x / 16)},${Math.round(y / 16)},${g.world.navVersion}`;
  if (n.pathFor !== key) {
    n.pathFor = key;
    const p = findPath(g.world, n.x, n.y, x, y, -1, 20000);
    n.path = p ?? [];
    // 立っているマスが歩けない（建物に押し込まれた）時は経路が求められないだけなので、経路がないとは数えない（まっすぐ歩いて出る）。
    const cm = chaseOf(n);
    cm.noPath = !p && residentPassable(g.world, g.world.cellOf(n.x, n.y));
    cm.bestLen = Infinity; // 求め直した経路の長さから、進みを測り直す

  }
  let tx = x, ty = y;
  while (n.path.length) {
    const c = cellCenter(n.path[0]);
    if (dist(n.x, n.y, c.x, c.y) < 4) n.path.shift();
    else { tx = c.x; ty = c.y; break; }
  }
  const dx = tx - n.x, dy = ty - n.y, l = Math.hypot(dx, dy) || 1;
  // 深手（体力 4 割未満）は歩みが重い（§40）。
  const step = Math.min(SPEED * (n.hp < n.maxHp * 0.4 ? 0.8 : 1) * dt, l);
  n.moving = move(g, n, (dx / l) * step, (dy / l) * step, knock ? dt : 0);
  // 閉じた門の前で止まっている時は、経路を求め直さない（求め直しても同じ経路になる）。
  if (!n.moving && !Gate.gateAhead(g, n.x, n.y, dx, dy)) n.pathFor = '';
  n.facing = Math.atan2(dy, dx);
  n.anim += dt * 7;
  return false;
}

/** 騎士の「戦う」の技（§47：予兆への応じ方と回り込みは、技に関わらず技の高い人と同じにできる。振りの間は技のまま）。 */
function knightSkill(g: Game, n: NpcKnight): { skill: number; wits: number } {
  const skill = skillOf(residentOf(g, n), 'fight');
  return { skill, wits: Math.max(skill, brawl().flank) };
}

/**
 * 騎士が狙う敵：近さに加えて、倒れた者・仲間を襲う敵や構えの崩れた敵を先に（§47）。追っている敵は目移りしない。
 * 騎士は剣で構えを崩せるので、盾の向きでは後回しにしない（回り込める技として測る）。
 */
function aimFoe(g: Game, n: NpcKnight, s: Settlement, night: boolean, wits: number): Undead | null {
  const me: Fighter = { kind: 'npc', id: n.id, x: n.x, y: n.y };
  const cur = chaseMem.get(n)?.foe ?? -1;
  const aimScore = brawl().aim;
  let best: Undead | null = null, bd = 1e9;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || !hits(W_KNIGHT, u)) continue; // 吊られている屍・潜む枝絡みには届かない（height.ts）
    const dn = dist(u.x, u.y, n.x, n.y);
    const near = dn < (n.patrol >= 0 || n.duel != null ? 170 : 120) || (night && u.sid === s.id && dist(u.x, u.y, s.x, s.y) < RING_R + 160);
    if (!near) continue;
    // 祭壇の主には挑まない（主人公と共に挑んでいる時だけ斬り合う。§26 J）。
    if (u.kind === 'sourcelord' && !(n.duel != null && u.leash === n.duel)) continue;
    // 近づけずに諦めた敵は、しばらく追わない。
    if (chaseMem.get(n)?.skip.has(u.id)) continue;
    const sc = aimScore(g, u, me, wits, cur, dn);
    if (sc < bd) { bd = sc; best = u; }
  }
  return best;
}

/** 騎士の一振りが敵に届く（テストからも呼ぶ）。st は連撃の段（§44。省けば一段目の重さのない一振り）。 */
export function swing(g: Game, n: NpcKnight, u: Undead, st: ComboStep = PLAIN): void {
  if (dist(n.x, n.y, u.x, u.y) > SWING_REACH + st.range || wallBetween(g.world, n.x, n.y, u.x, u.y)) { g.play('swing', n.x, n.y, 0.4); return; }
  // 当たり方（空の鎧・盾の向き・構えを重い段で大きく削る・押し戻し）は、誰の手の武器でも同じ（§28）。
  const sw = GEAR.sword[n.gear.sword]; // 持っている剣で傷と構えを削る強さが変わる（主人公と同じ）
  Residents.strikeFoe(g, u, DAMAGE * (sw?.dmg ?? 1) * st.dmg, Math.atan2(u.y - n.y, u.x - n.x), 'cut', { st, hit: HIT.melee, guardMul: GUARD_BITE.sword * (sw?.guardDmg ?? 1), torch: brawl().torch(g, { kind: 'npc', id: n.id, x: n.x, y: n.y }) });
}
const PLAIN: ComboStep = { t: 1, dmg: 1, arc: 1, range: 0, knock: 1, cost: 1 };

/** 騎士の剣の連撃の段（§44）。 */
function stepOf(n: NpcKnight): ComboStep {
  return SWORD[Math.min(SWORD.length - 1, n.combo ?? 0)];
}

/** 騎士の一振りの拍子（振りの長さに対する割合）：溜めを終えて振り出す所・当たる所。 */
export const KNIGHT_WIND = 0.2, KNIGHT_HIT = 0.28;

/**
 * 騎士が剣を振り出す（§44）：間が明けてすぐなら連撃の次の段。連撃の中の段は詰め、最後の段の後に長く休む。base は一振りずつの間。
 */
function startSwing(g: Game, n: NpcKnight, base: number): void {
  if (!fresh(n)) return; // スタミナが尽きていれば振れない（主人公と同じ）
  const now = Residents.nowOf(g);
  n.combo = nextStep(SWORD, n.combo, n.comboUntil, now);
  spend(n, KNIGHT_BODY.stamina, ATTACK_COST * SWORD[n.combo].cost);
  n.action = 'attack';
  n.actionT = 0;
  n.hitDone = false;
  n.cooldown = chainGap(SWORD, n.combo, base);
  n.comboUntil = n.combo + 1 < SWORD.length ? now + n.cooldown + CHAIN.window : undefined;
}

/**
 * 騎士の一振りが当たる（§44）。剣の三段目は広く重い薙ぎで、主人公の三段目と同じく、届く所の正面の敵をまとめて斬る。ほかの段は正面の一体だけ。
 */
function swingHit(g: Game, n: NpcKnight): void {
  const st = stepOf(n), reach = SWING_REACH + st.range, arc = 1.2 * st.arc;
  for (const o of g.undead) {
    if (o.deadT > 0 || o.burnT > 0 || dist(o.x, o.y, n.x, n.y) > reach || Math.abs(angleDiff(n.facing, Math.atan2(o.y - n.y, o.x - n.x))) >= arc || wallBetween(g.world, n.x, n.y, o.x, o.y)) continue;
    swing(g, n, o, st);
    if (st.arc <= 1) return;
  }
}

/** 深手：これより浅い体力の騎士は、聖堂の前に退く。 */
const DEEP = 28;

/**
 * 騎士の傷も、腹が満ちていれば住民と同じ速さで癒える（設計書 §39）。籠もらない騎士は外の速さだが、
 * 深手で聖堂の前に退いている間と、時が流れる間（家に籠もっている。§26 D）は、家の中と同じ速さ。
 */
function mend(g: Game, n: NpcKnight, s: Settlement, dt: number): void {
  if (n.hp >= n.maxHp) return;
  const r = residentOf(g, n);
  // 腹は一人ずつ動かす集落でしか減らない（数字で進める集落と時が流れる間は減らないので、見ない）。
  if (r && g.detailed.has(s.id) && !g.flowing && r.satiety <= 30) return;
  const ch = chapelOf(g, s);
  const resting = g.flowing != null || (n.hp < DEEP && !!ch && dist(n.x, n.y, ch.doorX, ch.doorY) < 50);
  const wolf = r?.curseDay != null ? Werewolf.WOLF.heal : 1;
  n.hp = Math.min(n.maxHp, n.hp + dt * n.maxHp * mendRate(g.cal, g.clock.day, g.night, resting) * wolf);
}

export function update(g: Game, dt: number): void {
  for (const n of g.npcs) {
    if (n.gone) continue;
    if (n.sayT) { n.sayT = Math.max(0, n.sayT - dt); if (n.sayT <= 0) n.sayText = null; }
    if (n.inside === PROWLING) continue; // 獣の姿で出ている（§28）。体はどこにもいない
    const s = g.settlement(n.sid);
    if (!s || s.fallen) continue;
    if (!n.dead) mend(g, n, s, dt);
    // 挑みに出た騎士は、主人公の近くにいる間は集落が畳まれても歩き続ける。主人公が遠ければ、数字で決める（§26 J）。
    if (!g.detailed.has(n.sid)) {
      if (n.assault == null && n.duel == null) continue;
      if (dist(n.x, n.y, g.body.x, g.body.y) > DETAIL_FAR) {
        const st = g.world.sites[n.assault ?? n.duel!];
        n.duel = undefined;
        if (st && sourceUp(g, st) && !n.dead) resolveAssault(g, n, s, st);
        else n.assault = undefined;
        continue;
      }
    }
    if (n.dead) { n.actionT += dt; continue; }
    // 夜明けに人へ戻った騎士は、ほかの人狼と同じくその場で眠り込む（werewolf.ts の unturn）。
    if (residentOf(g, n)?.slumberT != null) { n.moving = false; n.action = 'none'; n.dodge = undefined; continue; }
    const cm = chaseOf(n);
    for (const [id, t] of cm.skip) { if (t - dt > 0) cm.skip.set(id, t - dt); else cm.skip.delete(id); }
    n.cooldown = Math.max(0, n.cooldown - dt);
    // スタミナは主人公の騎士と同じ速さで戻る。
    if (n.stamina != null) recover(n, KNIGHT_BODY.stamina, dt, brawl().braced(g, { kind: 'npc', id: n.id, x: n.x, y: n.y }) ? STAMINA.guard : 1);
    // 跳び退いている間は、ほかに何もしない（主人公の回避と同じ。§44）。
    // 鳴り続ける鐘の音の輪の中で、すくんで動けない（主人公と同じ。打たれても縮まない）。
    if (n.cowT) { n.cowT = Math.max(0, n.cowT - dt); n.moving = false; continue; }
    if (n.dodge) { brawl().step(g, n, dt, (x, y) => residentPassable(g.world, g.world.cellOf(x, y))); n.moving = false; continue; }
    if (n.action !== 'none') {
      const was = n.actionT;
      n.actionT += n.action === 'attack' ? dt / stepOf(n).t : dt; // 連撃の段ごとに振りの長さが違う（§44）
      if (n.action === 'attack') {
        // 風を切る音は、溜めの後に振り出す瞬間に（主人公・住民と同じ）。
        if (was < KNIGHT_WIND && n.actionT >= KNIGHT_WIND) g.play('swing', n.x, n.y, 0.5);
        if (!n.hitDone && n.actionT >= KNIGHT_HIT) {
          n.hitDone = true;
          swingHit(g, n);
        }
        if (n.actionT >= 0.7) n.action = 'none';
        continue;
      }
      if (n.action === 'hurt' && n.actionT >= 0.28) n.action = 'none';
      if (n.action === 'hurt') continue;
    }
    // 手当てを受けている間は、立ち止まって手当てする者の方を向く（§40）。
    const hb = Residents.heldBy(g, n);
    if (hb) { n.moving = false; n.facing = Math.atan2(hb.y - n.y, hb.x - n.x); continue; }
    const night = g.night;
    const ch = chapelOf(g, s);
    // 同じ聖堂の騎士が何人もいれば、少しずつ離れて立つ（§29）。
    const slot = knightsOf(g, s).indexOf(n);
    const home = ch ? { x: ch.doorX + 14 - slot * 22, y: ch.doorY + 16 + slot * 4 } : { x: s.x, y: s.y };
    // 深手なら聖堂の前に退く。
    if (n.hp < DEEP) {
      n.patrol = -1;
      walk(g, n, home.x, home.y, dt, 8);
      continue;
    }
    const ks = knightSkill(g, n);
    const me: Fighter = { kind: 'npc', id: n.id, x: n.x, y: n.y };
    const B = brawl();
    // 自分に来る一撃の予兆に気づいたら、弾くか跳び退くか盾で受けるかを決めて応じる（住民と同じ。§44・§47）。
    //   狙う敵を選ぶ前に見る（遠くで嘶いた屍馬のように、まだ狙っていない敵の一撃も自分に来る）。
    const th = B.answer(g, me, n, ks.wits, n.hp < n.maxHp * 0.4, KNIGHT_BODY.stamina);
    if (th) {
      n.moving = false;
      n.facing = Math.atan2(th.y - n.y, th.x - n.x);
      continue;
    }
    const foe = aimFoe(g, n, s, night, ks.wits);
    if (foe) {
      const d = dist(n.x, n.y, foe.x, foe.y);
      // 柵の外の敵には、門を開けさせて打って出る（見張りが少し開けて通し、すぐ閉める。§31）。
      // 柵・石壁・閉じた門越しには剣が届かないので、門を回って敵のそばまで行く。
      const walled = wallBetween(g.world, n.x, n.y, foe.x, foe.y);
      if (d > REACH - 4 || walled) {
        if (cm.foe !== foe.id) { cm.foe = foe.id; cm.best = d; cm.bestLen = Infinity; cm.t = 0; cm.noPath = false; }
        walk(g, n, foe.x, foe.y, dt, walled ? 4 : REACH - 6);
        // 近づけない敵（経路がない・柵や建物に突き当たったまま近づけない）は諦めて、ほかの敵か持ち場へ向かう。
        // 敵に近づくか、残りの経路が短くなれば進んでいる（門へ回り込む間は敵から離れても、経路は短くなる）。
        // 門が開くのを待つ間（半秒と戸の動く間）は進まないが、CHASE_STUCK より短い。
        const len = n.path.length;
        if (d < cm.best - 2 || (len > 0 && len < cm.bestLen)) { cm.best = Math.min(cm.best, d); if (len > 0) cm.bestLen = Math.min(cm.bestLen, len); cm.t = 0; }
        else cm.t += dt;
        if (cm.noPath || cm.t > CHASE_STUCK) { cm.skip.set(foe.id, CHASE_SKIP); cm.foe = -1; cm.t = 0; n.path = []; n.pathFor = ''; }
      }
      else {
        // 狙われていない構えの敵には、盾の向いていない側へ回り込む。同じ敵に寄るほかの者のいない向きへ寄る（§47）。
        const ap = B.approach(foe, me, ks.wits, B.mates(g, s, foe, me), REACH - 8);
        const apOk = residentPassable(g.world, g.world.cellOf(ap.x, ap.y)) && !wallBetween(g.world, n.x, n.y, ap.x, ap.y);
        if (apOk && (ap.flank || ((n.cooldown > 0.2 || !fresh(n)) && dist(n.x, n.y, ap.x, ap.y) > 8))) { walk(g, n, ap.x, ap.y, dt, 3, false); continue; }
        n.moving = false;
        n.facing = Math.atan2(foe.y - n.y, foe.x - n.x);
        if (n.cooldown <= 0) startSwing(g, n, B.gap(1.0, ks.skill, n.hp < n.maxHp * 0.4)); // 技が高いほど短く、深手で長い（§47）
      }
      continue;
    }
    // 昼：数日に一度、近くの弱い祭壇に挑む（§20）。
    const dl = dayLen(g.cal, g.clock.day);
    if (!night && n.assault == null && n.guardRid == null && !n.haul && g.clock.t > 20 && g.clock.t < dl * 0.35 && readyToAssault(g, n, s)) {
      const target = Miasma.assaultTarget(g, s, powerOf(g, n, s));
      if (target) {
        n.assault = target.id;
        n.assaultDay = g.clock.day;
        n.patrol = -1;
        // 出立：騎士が一言残し、近くの住民が見送る（設計書 §41）。
        n.sayText = hasLord(g, target) ? `${target.name}の主を討ってくる。門を頼む。` : `${target.name}の${Miasma.sourceName(target)}を火に送ってくる。門を頼む。`;
        n.sayT = 5;
        const by = seerOff(g, s, n);
        if (by) { by.sayText = '武運を。必ず戻ってくれ。'; by.sayT = 4.5; }
        // 主人公が近くにいれば、ついて行ける（§26 J）。
        if (dist(n.x, n.y, g.body.x, g.body.y) < 400 && !g.body.dead) {
          g.toasts.push(`騎士${n.name}が${target.name}の${lordName(g, target)}に挑みに出る。後を追えば、共に戦える。`);
        }
      }
    }
    if (n.duel != null) { if (duel(g, n, s, dt)) continue; }
    if (n.assault != null) {
      const st = g.world.sites[n.assault];
      if (!st || night || g.clock.t > dl * 0.7 || !sourceUp(g, st)) { n.assault = undefined; }
      else {
        const a = Math.atan2(s.y - st.sourceY, s.x - st.sourceX);
        const f = hasSourceThing(st) ? g.world.sourceFront(st) : { x: st.sourceX + Math.cos(a) * 40, y: st.sourceY + Math.sin(a) * 40 };
        if (walk(g, n, f.x, f.y, dt, 16)) {
          // 主人公がそばにいれば、本当に斬り合う。いなければ数字で決める（§26 J）。
          if (!g.body.dead && dist(g.body.x, g.body.y, st.sourceX, st.sourceY) < DUEL_NEAR) {
            n.duel = st.id;
            n.assault = undefined;
            n.pyreT = 0;
            n.sayText = '共に来てくれたか。主を討つぞ';
            n.sayT = 5;
          } else resolveAssault(g, n, s, st);
        }
        continue;
      }
    }
    // 昼：朝のうちに、集落の近くの浄化していない場所へ番人を減らしに行く。
    if (!night && n.patrol < 0 && !n.haul && n.guardRid == null && g.clock.t > 20 && g.clock.t < dl * 0.4 && n.hp >= 60 && n.patrolDay !== g.clock.day) {
      let best = -1, bd = 900;
      for (const st of g.world.sites) {
        if (!sourceUp(g, st)) continue;
        const d = dist(st.x, st.y, s.x, s.y);
        if (d < bd && g.siteState[st.id].guardDay !== g.clock.day) { bd = d; best = st.id; }
      }
      n.patrol = best;
      n.patrolDay = g.clock.day;
    }
    if (n.patrol >= 0) {
      const st = g.world.sites[n.patrol];
      const late = night || g.clock.t > dl * 0.62;
      // 柵と堀に囲まれた丘の番人は持ち場のまわりしか追わないので、待つ所（門の外）に来られる番人だけを数える。
      const spot = st.enclosure ? patrolSpot(st) : null;
      const guards = g.undead.some((u) => u.leash === st.id && u.kind !== 'sourcelord' && u.deadT <= 0 && u.burnT <= 0
        && (!spot || !u.anchor || dist(u.anchor.x, u.anchor.y, spot.x, spot.y) < u.anchor.r));
      if (late || !sourceUp(g, st) || (g.siteState[st.id].guardDay === g.clock.day && !guards)) {
        n.patrol = -1;
      } else {
        // 祭壇には近づかず、場所の手前の縁まで行く。柵と堀に囲まれた丘は、番人の並ぶ門の外へ（設計書 §60）。
        const a = Math.atan2(s.y - st.y, s.x - st.x);
        const at = st.enclosure ? patrolSpot(st) : { x: st.x + Math.cos(a) * leashRadius(st) * 0.55, y: st.y + Math.sin(a) * leashRadius(st) * 0.55 };
        walk(g, n, at.x, at.y, dt, 20);
        continue;
      }
    }
    // 警鐘が鳴っていれば破れ目へ、家の中で死霊に襲われた人の叫びが届けばそこへ駆けつける（§36）。鉄を担いで戻る途中でも、こちらが先。
    const alarm = night ? Watch.callOf(g, s, n.x, n.y) : null;
    if (alarm) { walk(g, n, alarm.x, alarm.y, dt, 20); continue; }
    // 手が空いていれば、集落を出ていく人に、道の危ない辺りまで付き添う（§26 I）。
    if (n.patrol < 0 && n.assault == null && n.duel == null && !n.haul && guardTraveler(g, n, s, dt, dl)) continue;
    // 午後：集落の鍛冶場で武具を打つ鉄が足りなければ、鎮まった廃村へ取りに行く（§26 I）。日が暮れたら、持っている分だけ担いで戻る。
    if (n.patrol < 0 && n.assault == null && n.duel == null && (n.haul || !night) && fetchIron(g, n, s, dt, dl)) continue;
    // 聖堂の前で番をする。
    if (walk(g, n, home.x, home.y, dt, 10)) n.facing = Math.PI / 2;
  }
}

// ---- 主人公と共に、祭壇の主と斬り合う（§26 J） ----

/** 共に挑んでいる間。主を討てば、その骸を火に送る。夜になる・深手を負う・主人公が離れたら退く。扱ったら true。 */
function duel(g: Game, n: NpcKnight, _s: Settlement, dt: number): boolean {
  const st = g.world.sites[n.duel!];
  const lord = g.undead.find((u) => u.kind === 'sourcelord' && u.leash === n.duel && u.deadT <= 0 && u.burnT <= 0);
  // 主を討った後は、骸がまだ火に送られていなければ送りに行く（主人公が先に火を付けたら、そこで退く）。
  const rm = g.siteState[st.id].remains;
  const send = !sourceUp(g, st) && !!rm && rm.pyre == null;
  if ((!sourceUp(g, st) && !send) || g.night || n.hp < DEEP || (!lord && !send && dist(g.body.x, g.body.y, st.sourceX, st.sourceY) > 500)) {
    n.duel = undefined;
    n.pyreT = 0;
    return false;
  }
  if (lord) {
    const d = dist(n.x, n.y, lord.x, lord.y);
    if (d > REACH - 2) walk(g, n, lord.x, lord.y, dt, REACH - 6);
    else {
      n.moving = false;
      n.facing = Math.atan2(lord.y - n.y, lord.x - n.x);
      if (n.cooldown <= 0) startSwing(g, n, 1.0);
    }
    return true;
  }
  if (!send) {
    // 主がまだ起きていない：穢れの元へ近づいて起こす。主のいない場所では、番人がいなくなれば鎮まりかけにし、
    // 次から穢れの元の前に木を積んで火を付ける（下の、骸を送るのと同じ。番人は近づけば斬り合う。斬り合いは duel より先に扱われる）。
    const f = g.world.sourceFront(st);
    // 手の届かない所（持ち場や場所の奥）に残った番人へは、こちらから向かう。
    const left = hasLord(g, st) ? [] : siteGuards(g, st);
    if (left.length) {
      const u = left.reduce((a, b) => (dist(n.x, n.y, a.x, a.y) <= dist(n.x, n.y, b.x, b.y) ? a : b));
      walk(g, n, u.x, u.y, dt, REACH - 6);
      return true;
    }
    if (walk(g, n, f.x, f.y + 6, dt, 10) && !hasLord(g, st)) quellBy(g, st, { x: f.x, y: f.y, rot: 0 }, false);
    return true;
  }
  // 主を討った：骸のそばで木を積み、火を付ける。
  if (walk(g, n, rm!.x, rm!.y + 10, dt, 12)) {
    n.facing = Math.atan2(rm!.y - n.y, rm!.x - n.x);
    n.pyreT = (n.pyreT ?? 0) + dt;
    if (n.pyreT >= PYRE_LIGHT_TIME) {
      n.duel = undefined;
      n.pyreT = 0;
      Miasma.lightPyre(g, st, `騎士${n.name}`, n.rid);
    }
  }
  return true;
}

// ---- 夜明け：儀式・武具・鉄（§26 I・J） ----

/** 聖堂に空きのある集落で、戦う技の高い独り身の大人が、まれに自分から誓いを立てる（§26 I・§29）。 */
export function ritual(g: Game): void {
  for (const s of g.settlements) {
    if (s.fallen || s.holy || !oathRoom(g, s)) continue;
    const since = Math.max(s.knightGoneDay ?? s.foundedDay, s.oathDay ?? -99);
    if (g.clock.day - since < 2) continue;
    const pop = g.rOf(s).length;
    if (pop < 6) continue;
    const cands = g.rOf(s).filter((r) => r.age >= 18 && r.age <= 36 && r.greyDay == null && r.id !== g.heroRid && r.job !== 'knight' && !swearerBlocker(g, r))
      .sort((a, b) => skillOf(b, 'fight') - skillOf(a, 'fight'));
    const r = cands[0];
    if (!r || skillOf(r, 'fight') < 30 && r.job !== 'watchman') continue;
    if (!g.rng.chance(0.15)) continue;
    const k = create(g, s, r);
    s.oathDay = g.clock.day;
    g.note(r, `${s.name}の聖堂で誓いを立て、騎士となった。`);
    g.report(s, `${s.name}の${r.name}が聖堂で誓いを立て、騎士${k.name}となった。`, 'good', true);
    g.markYear(4, `${s.name}に騎士${k.name}が生まれた`);
    if (g.detailed.has(s.id)) unfold(g, s);
  }
}

/** 鍛冶場のある集落は、鉄が余れば騎士の武具を打つ（§26 J：騎士も強くなっていく）。 */
export function armKnights(g: Game): void {
  for (const n of g.npcs) {
    if (n.gone || n.dead) continue;
    const s = g.settlement(n.sid);
    if (!s || s.fallen || s.forge || !smithy(g, s) || !hasBlacksmith(g, s)) continue;
    const tier = smithy(g, s)?.tier ?? 1;
    // 自分の集落では、主人公が自分で打っている間は炉を使わず、主人公が次に頼める物の鉄は残しておく（主人公の頼みを待たせない）。
    if (s.id === g.homeSid && g.body.channel?.kind === 'forge' && g.body.channel.id === s.id) continue;
    const keep = s.id === g.homeSid ? heroNextIron(g, s, tier) : 0;
    for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
      const level = n.gear[slot] + 1;
      const def = GEAR[slot][level];
      if (!def || def.tier > tier) continue;
      const iron = forgeIron(s, slot, level);
      if (s.stock.iron < iron + KNIGHT_FORGE_SPARE + keep) continue;
      s.stock.iron -= iron;
      s.forge = { npc: n.id, slot, level, t: 0, total: Math.round(FORGE_TIME * forgeMul(s).time) };
      break;
    }
  }
}

/**
 * 集落の鍛冶場で騎士の次の武具を打つ（今の段で打てなければ、鍛冶場を増築する）のに、あとどれだけ鉄が要るか（要らなければ 0）。
 * 鍛冶場と鍛冶屋がなければ 0。
 */
export function ironWanted(g: Game, s: Settlement): number {
  if (s.fallen || !smithy(g, s) || !hasBlacksmith(g, s)) return 0;
  // 打っている最中は、打ち上がるまで待つ（騎士の武具がまだ上がっておらず、同じ物の鉄を数えてしまうため）。
  if (s.forge) return 0;
  const sm = smithy(g, s)!;
  const tier = sm.tier ?? 1;
  // 自分の集落では、主人公が次に頼める物の鉄も残す分に数える（armKnights と同じ）。
  const keep = s.id === g.homeSid ? heroNextIron(g, s, tier) : 0;
  let need = Infinity;
  for (const n of g.npcs) {
    if (n.gone || n.dead || n.sid !== s.id) continue;
    for (const slot of ['sword', 'armor', 'shield'] as GearSlot[]) {
      const level = n.gear[slot] + 1;
      const def = GEAR[slot][level];
      if (!def || def.tier > tier) continue;
      need = Math.min(need, forgeIron(s, slot, level) + KNIGHT_FORGE_SPARE + keep - s.stock.iron);
    }
  }
  // 今の段で打てる物がなく、上の段なら打てる物がある：増築に要る鉄（village の smithyup）。
  //   増築は主人公がどれを頼んでも払える鉄を残してから始めるので（village の upgradeReady）、その分まで取ってくる。
  if (need === Infinity && !sm.upgrade && knightsNeedTier(g, s)) need = (SMITHY_UPGRADE[tier + 1]?.iron ?? 0) + (s.id === g.homeSid ? heroNextIron(g, s, tier, true) : 0) - s.stock.iron;
  return need === Infinity ? 0 : Math.max(0, need);
}

/** 騎士が鉄を取りに行ける、鎮まった廃村（鉄の山が残っている、集落にいちばん近い所）。 */
function ironSite(g: Game, s: Settlement): number | null {
  let best: number | null = null, bd = RAID_RANGE;
  for (const o of g.world.sites) {
    if (sourceUp(g, o)) continue;
    const d = dist(o.x, o.y, s.x, s.y);
    if (d < bd && g.world.piles.some((p, i) => p.siteId === o.id && pileLeft(g, i) > 0)) { bd = d; best = o.id; }
  }
  return best;
}

/** 廃村の山から鉄を取る（一度に IRON_HAUL まで）。取れた量を返す。 */
function takeIron(g: Game, site: number): number {
  let take = IRON_HAUL;
  g.world.piles.forEach((p, i) => {
    if (take <= 0 || p.siteId !== site) return;
    const t = Math.min(take, pileLeft(g, i));
    g.piles[i] -= t;
    take -= t;
  });
  // 掘り尽くしたら、主人公が掘り尽くした時と同じく年代記に残す（§41）。
  const got = IRON_HAUL - take;
  if (got > 0 && g.world.piles.every((p, i) => p.siteId !== site || pileLeft(g, i) <= 0)) g.addChronicle(`${g.world.sites[site].name}の鉄は掘り尽くした。`, 'info');
  return got;
}
/** 鉄を取りに行くかを調べ直す間（秒）と、最後に調べた時刻（騎士ごと。保存しない）。 */
const IRON_CHECK = 8;
const ironChecked = new WeakMap<NpcKnight, number>();
/** 経路の長さ（マスの真ん中を順にたどる。斜めの歩みも数える）。 */
function pathLength(x: number, y: number, path: number[]): number {
  let d = 0;
  for (const k of path) { const c = cellCenter(k); d += Math.hypot(c.x - x, c.y - y); x = c.x; y = c.y; }
  return d;
}
/** 騎士が一度に持ち帰る鉄。 */
const IRON_HAUL = 10;
/** 鉄を掘る秒。 */
const DIG_TIME = 5;

/**
 * 廃村の瓦礫を掘っている騎士の、働く姿のフレーム（住民の働く姿と同じ 4 フレーム）。いまの刻みに掘っていなければ -1
 * （山のそばで敵と戦っている間は、掘る途中のまま手を止めている）。
 */
export function digFrame(g: Game, n: NpcKnight): number {
  const h = n.haul;
  return h && h.phase === 1 && g.npcDug.get(n.id) === nowOf(g) ? workFrame(h.t * WORK_RATE) : -1;
}

/** 付き添う旅（行商人・移り住む人・開拓者。流れ者と、主人公が連れていく人は除く）。 */
const GUARDED_TRIPS = new Set(['peddler', 'migrant', 'pioneer']);
/** 集落からこの遠さまで付き添って、戻る。 */
const GUARD_FAR = 650;
/** 付き添いを始める、集落を出たばかりの旅人の遠さ。 */
const GUARD_NEAR = RING_R + 120;
/** 付き添う旅人を探し直す間（秒）と、次に探す時刻（騎士ごと。保存しない）。 */
const GUARD_CHECK = 2;
const guardChecked = new WeakMap<NpcKnight, number>();

/**
 * 集落を出ていく人に付き添う（§26 I）：その日に集落を出た旅人がまだ集落のそばにいれば、手の空いた騎士がそばを歩き、
 * 集落から離れた道の危ない辺りまで来たら、一言かけて戻る。付き添う間に敵に会えば、ほかの時と同じく斬り合う。
 * 付き添っている刻みは true。
 */
function guardTraveler(g: Game, n: NpcKnight, s: Settlement, dt: number, dl: number): boolean {
  let r = n.guardRid != null ? g.resident(n.guardRid) : undefined;
  if (n.guardRid == null) {
    if (g.night || n.hp < 60 || g.clock.t < 20 || g.clock.t > dl * 0.75) return false;
    // 探すのは数秒おき（世界の住民を見渡すので重い）。
    const next = guardChecked.get(n) ?? -1;
    if (next > g.clock.t && next - g.clock.t < GUARD_CHECK) return false;
    guardChecked.set(n, g.clock.t + GUARD_CHECK);
    const sx = s.x, sy = s.y, near2 = GUARD_NEAR * GUARD_NEAR, day = g.clock.day;
    r = g.residents.find((o) => {
      const t = o.trip;
      if (!o.alive || !t || t.from !== s.id || t.day !== day || t.follow || t.back || !GUARDED_TRIPS.has(t.kind)) return false;
      const dx = o.x - sx, dy = o.y - sy;
      return dx * dx + dy * dy < near2 && !g.npcs.some((m) => m !== n && m.guardRid === o.id);
    });
    if (!r) return false;
    n.guardRid = r.id;
    n.sayText = '道の悪い所まで送ろう。';
    n.sayT = 4;
    return true;
  }
  // 着いた・倒れた・十分離れた・日が傾いた：一言かけて戻る。
  const done = !r || !r.alive || !r.trip || r.trip.follow || r.trip.back || r.trip.shelter != null || dist(r.x, r.y, s.x, s.y) > GUARD_FAR || g.night || g.clock.t > dl * 0.85;
  if (done) {
    if (r?.alive && r.trip) { n.sayText = '気をつけて行け。'; n.sayT = 4; }
    n.guardRid = undefined;
    return false;
  }
  // 旅人の少し後ろ、横に並んで歩く。行き先は粗いマスに丸めて、旅人が少し動くたびに経路を求め直さない。
  const a = Math.atan2(r!.y - s.y, r!.x - s.x);
  const tx = r!.x - Math.cos(a) * 14 + Math.sin(a) * 12, ty = r!.y - Math.sin(a) * 14 - Math.cos(a) * 12;
  if (dist(n.x, n.y, tx, ty) > 18) walk(g, n, Math.round(tx / 40) * 40, Math.round(ty / 40) * 40, dt, 10);
  else n.moving = false;
  return true;
}

/**
 * 数字で進める集落の騎士の鉄（§26 I）：夜明けに、武具を打つ鉄が足りなければ、ときどき鎮まった廃村から持ち帰ったことにする。
 * 一人ずつ動かしている集落では、騎士が午後に本当に歩いて取りに行く（fetchIron）。
 */
export function haulIron(g: Game): void {
  for (const n of g.npcs) {
    if (n.gone || n.dead) continue;
    const s = g.settlement(n.sid);
    if (!s || s.fallen || g.detailed.has(s.id) || ironWanted(g, s) <= 0 || !g.rng.chance(0.25)) continue;
    const site = ironSite(g, s);
    if (site == null) continue;
    s.stock.iron += takeIron(g, site);
  }
}

/**
 * 一人ずつ動かしている集落の騎士（§26 I）：午後、集落の鍛冶場で武具を打つ鉄が足りず、夜までに往復できる鎮まった廃村があれば、
 * 歩いて行って瓦礫を掘り、鉄を担いで戻り、蓄えに納める。歩いている間に敵に会えば、ほかの時と同じく斬り合う。
 * 動いたら true（この刻みはほかのことをしない）。
 */
function fetchIron(g: Game, n: NpcKnight, s: Settlement, dt: number, dl: number): boolean {
  const h = n.haul;
  if (!h) {
    if (g.night || n.guardRid != null || n.ironDay === g.clock.day || n.hp < 60 || g.clock.t < dl * 0.35 || g.clock.t > dl * 0.7) return false;
    // 調べるのは数秒おき（集落のすべての騎士の武具と、すべての鉄の山を見るので重い）。
    if ((ironChecked.get(n) ?? -1) > g.clock.t && ironChecked.get(n)! - g.clock.t < IRON_CHECK) return false;
    ironChecked.set(n, g.clock.t + IRON_CHECK);
    if (ironWanted(g, s) <= 0) return false;
    const site = ironSite(g, s);
    if (site == null) return false;
    // 往復と掘る間が、日暮れの少し前までに収まる所だけ。騎士の立つ所から山までを、まっすぐの距離でまず見て、
    // 収まりそうなら経路の長さ（斜めの歩みも数える）で確かめる（川で回り道が要る所がある）。深手なら歩みが重い分も見る。
    const pi = g.world.piles.findIndex((p, j) => p.siteId === site && pileLeft(g, j) > 0);
    const pile = g.world.piles[pi];
    const speed = SPEED * (n.hp < n.maxHp * 0.4 ? 0.8 : 1);
    const fits = (d: number) => g.clock.t + (d * 2) / speed + DIG_TIME <= dl * 0.85;
    if (!pile || !fits(dist(pile.x, pile.y, n.x, n.y))) { n.ironDay = g.clock.day; return false; } // その日はもう間に合わない
    const path = findPath(g.world, n.x, n.y, pile.x, pile.y + 10, -1, 20000);
    if (!path || !fits(pathLength(n.x, n.y, path))) { n.ironDay = g.clock.day; return false; }
    n.haul = { site, phase: 0, t: 0, got: 0 };
    n.ironDay = g.clock.day;
    return false;
  }
  const late = g.night || g.clock.t > dl * 0.92;
  // 日が暮れかける：着く前なら掘らずに戻る（掘り始めていれば、押し離されても戻って掘り終える）。夜になったら、掘りかけでも戻る。
  if (h.phase === 0 && (g.night || (late && h.t <= 0))) { h.phase = 2; return false; }
  if (h.phase === 0) {
    const i = g.world.piles.findIndex((p, j) => p.siteId === h.site && pileLeft(g, j) > 0);
    if (i < 0) { h.phase = 2; return false; } // 先に掘り尽くされていた
    const p = g.world.piles[i];
    if (walk(g, n, p.x, p.y + 10, dt, 14)) h.phase = 1; // 押し離されて戻った時は、掘った分を続ける（新しく取りに来た時は h.t が 0）
    return true;
  }
  if (h.phase === 1) {
    // 敵を追って山から離れていたら、山へ戻ってから掘る。
    const pi = g.world.piles.findIndex((p, j) => p.siteId === h.site && pileLeft(g, j) > 0);
    if (pi < 0) { h.phase = 2; return false; }
    const pp = g.world.piles[pi];
    if (dist(n.x, n.y, pp.x, pp.y + 10) > 24) { h.phase = 0; return false; }
    n.moving = false;
    g.npcDug.set(n.id, nowOf(g));
    const was = h.t;
    h.t += dt;
    // つるはしで瓦礫を崩す：住民と同じ拍子で振り（描く姿は digFrame）、打つ瞬間に音と石片。掘り終えるのも打った時。
    const hit = beatHit(was * WORK_RATE, h.t * WORK_RATE);
    if (hit) {
      g.play('mine', n.x, n.y, 0.4);
      g.addFx({ kind: 'chips', x: n.x + Math.cos(n.facing) * 8, y: n.y + Math.sin(n.facing) * 8, z: 3, life: 0.5, color: 'stone', angle: n.facing + Math.PI });
    }
    if (h.t >= DIG_TIME && (hit || h.t >= DIG_TIME + BEAT / WORK_RATE)) { h.got = takeIron(g, h.site); h.phase = 2; g.npcDug.delete(n.id); }
    return true;
  }
  // 戻る：倉（なければ聖堂）の戸口へ。
  const store = g.nearestStore(s, n.x, n.y) ?? chapelOf(g, s);
  const tx = store ? store.doorX : s.x, ty = store ? store.doorY + 6 : s.y;
  if (walk(g, n, tx, ty, dt, 12)) {
    if (h.got > 0) { s.stock.iron += h.got; g.play('pick_up', n.x, n.y, 0.5); }
    n.haul = undefined;
    return false;
  }
  return true;
}

/** 復元した騎士に追跡対象と再探索時刻を引き継ぐ。 */
export function copyKnightMemory(g: Game, copy: import('../core/deep-clone').CopyMemory): void {
  for (const n of g.npcs) copy(n, chaseMem, ironChecked, guardChecked);
}
