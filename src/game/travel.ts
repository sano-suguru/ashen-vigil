// 旅：開拓者・移り住む人・流れ者が、集落の外を歩いて行き来する。主人公は案内・護衛できる。設計書 §3・§5・§14。
// 旅人は、主人公の近くでは経路の上を一歩ずつ歩き、遠くでは同じ経路を数字で進む（描かないだけで、歩く速さは同じ）。
import type { Game } from './game';
import type { Resident, Settlement, Trip, TripKind, PersonRecord } from './types';
import { dist } from '../core/math';
import { PathJob, findPath, cellCenter, sameLand, residentPassable, N_GATE } from '../world/nav';
import * as Gate from './gate';
import { ringR } from './ring';
import { RING_R, DETAIL_NEAR, MAX_SETTLEMENTS, WORLD_W, WORLD_H, CELL, AREA_K } from './constants';
import { personLabel, JOB_NAMES, WANDERER_STORIES } from './lines';
import { chapelOf, inRing, settlementAt, nearestSettlement, found, roomFor, canReach } from './settlement';
import { housingCapacity, tier } from './village';
import { isStanding } from './buildings';
import * as Residents from './residents';
import * as Holy from './holy';
import { dropResident } from './watch';
import type { Job } from '../art/kinds';
import { wandererStory, townLabel, type Town } from '../world/history';
import * as Records from './records';
import * as Hero from './hero';
import * as Jobs from './jobs';
import { practice } from './skills';
import { skill } from './skills';
import { swornCount, isKnight, distrusted } from './oath';
import * as Miasma from './miasma';
import * as Kin from './kin';
import * as Werewolf from './werewolf';
import { tally } from './tally';
import * as Wander from './wander';
import { nightRisk } from './wander';

/** 一度に連れていける人数（設計書 §14）。 */
export const FOLLOW_MAX = 3;

/** 一度に連れていける人数（「運ぶ」60 で 4 人。§26 E）。 */
export function followMax(g: Game): number {
  return skill(Hero.heroOf(g), 'carry') >= 60 ? 4 : FOLLOW_MAX;
}
const SPEED = 30;

export const TRIP_NAMES: Record<TripKind, string> = { pioneer: '開拓者', migrant: '移り住む人', wanderer: '流れ者', peddler: '行商人' };

export function followers(g: Game): Resident[] {
  return g.residents.filter((r) => r.alive && r.trip?.follow);
}

/** 川を渡れずに足止めされた旅人が、行き先を変えるまで待つ日数。 */
export const WAIT_DAYS = 3;

/** 旅の道を探すマスの上限（地図のほぼ全体）。 */
const PATH_MAX = Math.round(400000 * AREA_K);
/** 旅の経路探索で、1 フレームに調べるマスの数。遠い道は何フレームかに分けて引く。 */
const PLAN_NODES = 2000;
/** 道を待つ旅人が多い時に、1 フレームの量を何人分まで増やすか。 */
const PLAN_SHARE_MAX = 4;

/**
 * 旅の道を引くのを、旅人の 1 フレーム（update）まで待たせる印（r.pathFor）。遠い道は一本で数 ms かかり、夜明けに何人もが
 * 一度に発つと、その 1 フレームが重くなる。印のある人は、並びの順に一人ずつ、1 フレームに PLAN_NODES マスずつ道を探してもらい、
 * 引き終えるまではその場で待つ。道が見つからなければ空の道（同じ陸の上なら、まっすぐ歩く。別の陸なら岸で待つ）。
 */
const PLAN = 'trip?';

/** 旅の道を、旅人の 1 フレームで引かせる（旅に出る時・行き先を変えた時・道が塞がった時）。 */
function planLater(r: Resident): void {
  r.path = [];
  r.pathFor = PLAN;
}

/** 旅に出す。 */
export function startTrip(g: Game, r: Resident, kind: TripKind, to: Settlement | undefined, tx: number, ty: number, opts: { siteId?: number; follow?: boolean } = {}): void {
  const from = r.sid;
  // 見張り台・石壁の上にいる者（朝まだ降りていない夜番など）は、登り口に下ろしてから旅に出す。
  //   旅の間は住民の 1 フレームが走らず、自分では降りないので、高い所の記録を残すと台の上に描かれ続ける（§36）。
  dropResident(g, r);
  r.attackT = 0; // 射ていた・構えていた弓は下ろして出る（旅の間は住民の 1 フレームが走らず、引いたままの姿で歩かない）
  Residents.leave(g, r);
  if (r.carrying) Residents.deposit(g, r);
  r.trip = { kind, from, to: to ? to.id : -1, tx, ty, siteId: opts.siteId, follow: opts.follow, day: g.clock.day };
  r.sid = -1;
  r.task = null;
  r.homeId = null;
  planLater(r);
  g.residentsChanged();
}

/** 行き先を変える。 */
function retarget(r: Resident, to: Settlement): void {
  const t = r.trip!;
  t.to = to.id;
  t.tx = to.x;
  t.ty = to.y;
  t.stuck = undefined;
  planLater(r);
  checkedAt.delete(t);
}

/** 集落の住民になる。 */
export function join(g: Game, r: Resident, s: Settlement, how: string): void {
  const t = r.trip;
  if (t && t.kind !== 'pioneer') tally(s, 'joined');
  Residents.leave(g, r);
  r.sid = s.id;
  if (s.holy) { joinHoly(g, r, s, how); return; }
  Holy.clearRole(r); // 聖都を出た人は、ほかの集落の務めで暮らす

  r.trip = null;
  r.task = null;
  r.path = [];
  r.pathFor = '';
  r.homeId = null;
  g.residentsChanged();
  if (!g.detailed.has(s.id)) {
    const ch = chapelOf(g, s);
    r.x = (ch?.doorX ?? s.x) + g.rng.range(-20, 20);
    r.y = (ch?.doorY ?? s.y) + 12;
  }
  g.note(r, how);
  Residents.assignHomes(g, s);
  Residents.assignJobs(g, s);
  const from = t && t.from >= 0 ? g.settlement(t.from) : undefined;
  const label = t?.kind === 'wanderer' ? '流れ者の' : '';
  const text = `${label}${r.name}が${from && from !== s ? from.name + 'から' : ''}${s.name}に移り住んだ。`;
  if (t?.follow || s.id === g.homeSid || g.detailed.has(s.id)) g.addLog(text, 'good', true);
  else g.addChronicle(text, 'good');
}

/** 聖都に着いた：門前に身を寄せる（聖都は迎え入れ、空いた家を得るまで門前で暮らす。設計書 §55）。 */
function joinHoly(g: Game, r: Resident, s: Settlement, how: string): void {
  const t = r.trip;
  r.trip = null;
  r.task = null;
  r.path = [];
  r.pathFor = '';
  g.residentsChanged();
  g.note(r, how);
  Holy.admit(g, r);
  const from = t && t.from >= 0 ? g.settlement(t.from) : undefined;
  const text = `${t?.kind === 'wanderer' ? '流れ者の' : ''}${r.name}が${from ? from.name + 'から' : ''}${s.name}にたどり着き、門前に身を寄せた。`;
  if (t?.follow || g.detailed.has(s.id)) g.addLog(text, 'good', true);
  else g.addChronicle(text, 'good');
}

/** 行き先の集落が受け入れるか（主人公が決めない集落では住民が決める。設計書 §6）。 */
function residentsAccept(g: Game, s: Settlement): boolean {
  const pop = g.rOf(s).length;
  return s.stock.food >= pop * 2 && (housingCapacity(g, s) > pop || pop < 6);
}

/** 流れ者を、ほかの集落へ向かわせる（なければ闇へ去る）。 */
function moveOn(g: Game, r: Resident, not: Settlement | undefined): void {
  const t = r.trip!;
  t.waitAt = undefined;
  // 聖都も迎え入れる（§55）。
  const near = g.settlements.filter((o) => !o.fallen && o !== not && dist(o.x, o.y, r.x, r.y) < 3000 && canReach(g, r.x, r.y, o));
  // 人狼と疑われて追い出された集落へは、ほかに行く先があれば向かわない（設計書 §28）。
  const open = near.filter((o) => !r.banishedFrom?.includes(o.id));
  const others = open.length ? open : near;
  // 生き残りの集落が一つもなければ、廃村に身を寄せる（§30）。
  const ruin = !others.length && !g.settlements.some((o) => !o.fallen && !o.holy) ? pickRuin(g, r.x, r.y) : undefined;
  if (ruin) { toRuin(g, r, ruin); return; }
  if (!others.length) {
    r.alive = false;
    r.deathDay = g.clock.day;
    r.deathCause = '闇の中へ去った';
    g.residentsChanged();
    return;
  }
  retarget(r, g.rng.pick(others));
}

/** 着いた。 */
function arrive(g: Game, r: Resident): void {
  const t = r.trip!;
  if (t.kind === 'pioneer') {
    const here = settlementAt(g, t.tx, t.ty, 60);
    if (here) { join(g, r, here, `${here.name}を開いた仲間に加わった。`); return; }
    const living = g.settlements.filter((s) => !s.fallen && !s.holy).length;
    const site = t.siteId != null ? g.world.sites[t.siteId] : undefined;
    const ok = living < MAX_SETTLEMENTS && (site ? site.purified : roomFor(g, t.tx, t.ty));
    if (ok) {
      const group = g.residents.filter((o) => o.alive && o.trip?.kind === 'pioneer' && o.trip.tx === t.tx && o.trip.ty === t.ty && dist(o.x, o.y, t.tx, t.ty) < 160);
      if (!group.includes(r)) group.push(r);
      found(g, t.tx, t.ty, group, g.settlement(t.from), t.siteId);
      return;
    }
    // 開けなかった：近くの集落に身を寄せる。
    t.kind = 'migrant';
    const s = nearestSettlement(g, r.x, r.y, (o) => !o.fallen && !o.holy && canReach(g, r.x, r.y, o)) ?? nearestSettlement(g, r.x, r.y);
    if (s) retarget(r, s);
    return;
  }
  const s = g.settlement(t.to);
  if (!s || s.fallen) {
    const o = nearestSettlement(g, r.x, r.y, (x) => !x.fallen && !x.holy && x.id !== t.from && canReach(g, r.x, r.y, x));
    if (o) retarget(r, o);
    else moveOn(g, r, undefined);
    return;
  }
  // 門前で家を待つ人がいっぱいなら、聖都はそれ以上迎えない。ほかを当たる（§55）。
  if (s.holy && Holy.gateFull(g, s)) { moveOn(g, r, s); return; }
  if (t.kind === 'migrant') {
    // 行商の途中で行き先を変えた人は、背負ってきた荷を移り住む集落に納める。
    if (r.carrying) { s.stock[r.carrying.res] += r.carrying.amt; r.carrying = null; }
    join(g, r, s, `${s.name}に移り住んだ。`);
    return;
  }
  if (t.kind === 'peddler') { peddlerArrive(g, r, s); return; }
  if (s.holy) { join(g, r, s, `${s.name}にたどり着いた。`); return; }
  // 人狼と疑って追い出した者は、住民が門の外で追い返す（主人公が決める集落では、主人公が決める。設計書 §28）。
  if (r.banishedFrom?.includes(s.id) && !(s.id === g.homeSid && heroDecides(g))) {
    g.report(s, `${s.name}の住民は、かつて人狼として追い出した${r.name}を、門の外で追い返した。`, 'bad');
    moveOn(g, r, s);
    return;
  }
  // 流れ者：主人公の集落では、主人公が決められる時（騎士か、「話す」60 以上。§26 I）は門の外で待つ。ほかは住民が決める。
  if (s.id === g.homeSid && heroDecides(g)) {
    if (t.waitAt == null) {
      t.waitAt = s.id;
      const gate = g.rng.pick(s.gates);
      t.tx = gate.x + Math.cos(gate.angle) * 34;
      t.ty = gate.y + Math.sin(gate.angle) * 34;
      r.x = t.tx;
      r.y = t.ty;
      r.path = [];
      g.addLog(`門の外に流れ者が立っている。（${JOB_NAMES[r.job] || personLabel(r.age, r.job, r.sex, r.role)}の${r.name}）`, 'info');
    }
    return;
  }
  if (residentsAccept(g, s)) join(g, r, s, `流れ者として${s.name}に迎えられた。`);
  else {
    // 迎え入れられなかった：うなだれて門を離れる（主人公のそばなら一言。設計書 §41）。
    if (dist(r.x, r.y, g.body.x, g.body.y) < 300) { r.sayText = '……そうか。ほかを当たるよ。'; r.sayT = 4.5; }
    moveOn(g, r, s);
  }
}

// ---- 行商人（§26 G） ----

/** 夜明け：行商人が、余っている物を足りない集落へ運びに出る（三日に一度ほど）。同じ行き先へ移り住む人は連れ立つ。 */
export function peddle(g: Game): void {
  for (const s of g.settlements) {
    if (s.fallen || s.holy) continue;
    for (const r of Jobs.workers(g, s, 'peddler')) {
      if ((r.deedsOf?.tradeDay ?? -99) > g.clock.day - 3 || !g.rng.chance(0.6)) continue;
      const plan = Jobs.tradePlan(g, s);
      if (!plan) continue;
      if (!r.deedsOf) r.deedsOf = {};
      r.deedsOf.tradeDay = g.clock.day;
      s.stock[plan.res] -= plan.amt;
      startTrip(g, r, 'peddler', plan.to, plan.to.x, plan.to.y);
      r.carrying = { res: plan.res, amt: plan.amt };
      for (const o of g.residents) if (o.alive && o.trip?.kind === 'migrant' && o.trip.from === s.id && o.trip.to === plan.to.id) o.trip.guarded = true;
    }
  }
}

function peddlerArrive(g: Game, r: Resident, s: Settlement): void {
  const t = r.trip!;
  const home = g.settlement(t.from);
  if (!t.back) {
    // 荷を納め、礼の物を受け取る。遠くの集落の様子を持ち帰る。
    const c = r.carrying;
    if (c) s.stock[c.res] += c.amt;
    const back = c ? Jobs.gift(g, s, c.res, c.amt) : null;
    if (back) s.stock[back.res] -= back.amt;
    r.carrying = back;
    // 荷を下ろして、礼の荷を担ぎ直す（担ぐ荷の色が変わる）。主人公のそばなら一言（設計書 §41）。
    g.addFx({ kind: 'dust', x: r.x, y: r.y, z: 2, life: 0.8 });
    g.play('pick_up', r.x, r.y, 0.5);
    if (dist(r.x, r.y, g.body.x, g.body.y) < 300) { r.sayText = home ? `${home.name}からの荷だ。確かに届けたよ。` : '荷を届けに来た。'; r.sayT = 4.5; }
    practice(g, r, 'carry', 80);
    practice(g, r, 'talk', 30);
    g.note(r, `${s.name}へ荷を運んだ。`);
    if (home && !home.fallen) {
      t.back = true;
      t.kind = 'peddler';
      retarget(r, home);
      // 伝え聞いた様子は、家の集落の誰もが知る（主人公の集落なら、手帳の「知っている集落」に届く）。
      if (home.id === g.homeSid) s.seen = { day: g.clock.day, pop: g.rOf(s).length, stage: s.fallen ? -1 : tier(g, s).index, heard: true, watch: 0, knight: swornCount(g, s) > 0, fallen: s.fallen };
    } else {
      join(g, r, s, `帰る集落を失い、${s.name}に住みついた。`);
    }
    return;
  }
  // 家に戻った。
  const gift = r.carrying;
  r.carrying = null;
  if (gift) s.stock[gift.res] += gift.amt;
  join(g, r, s, `行商から戻った。`);
  r.job = 'peddler';
}

/**
 * 主人公が、自分の集落の流れ者の迎え入れを決められるか（§29）：「話す」60 以上。騎士は敬われるので「話す」40 で。
 * 誓いを破って信頼を失っている間と、時が流れている間は、住民が決める。
 */
export function heroDecides(g: Game): boolean {
  if (g.flowing || g.lifeOver) return false;
  const r = Hero.heroOf(g);
  if (!r || distrusted(g, r)) return false;
  return skill(r, 'talk') >= (isKnight(r) ? KNIGHT_TALK : 60);
}

/** 騎士が迎え入れを決められる「話す」の技（敬われる分、低い。§29）。 */
export const KNIGHT_TALK = 40;

/** 主人公が流れ者を迎え入れる（主人公の集落の門の外で）。 */
export function acceptWanderer(g: Game, r: Resident): void {
  const s = g.settlement(r.trip?.waitAt);
  if (!s) return;
  const story = r.record.find((n) => n.text.startsWith('「'))?.text ?? '';
  join(g, r, s, `流れ者として${s.name}に迎えられた。${story}`);
}

export function refuseWanderer(g: Game, r: Resident): void {
  g.addLog(`流れ者の${r.name}を追い返した。`, 'bad');
  moveOn(g, r, g.settlement(r.trip?.waitAt));
}

/** 案内する：主人公の後をついて歩かせる。 */
export function follow(g: Game, r: Resident, on: boolean): string {
  if (!r.trip) return '';
  if (on && followers(g).length >= followMax(g)) return `一度に連れていけるのは${followMax(g)}人までだ。`;
  r.trip.follow = on;
  r.trip.waitAt = undefined;
  r.path = [];
  r.pathFor = '';
  if (!on) planLater(r);
  return on ? `${r.name}は${Hero.heroCall(g)}の後についてくる。（連れている人 ${followers(g).length}/${followMax(g)}）` : `${r.name}は一人で旅を続ける。`;
}

/** 主人公の集落の住民に、ほかの集落へ移り住んでくれと頼む。主人公が連れていく。 */
export function askToMove(g: Game, r: Resident, to: Settlement): string {
  if (r.job === 'knight') return `${r.name}は騎士だ。誓った集落を離れない。`;
  if (followers(g).length >= followMax(g)) return `一度に連れていけるのは${followMax(g)}人までだ。`;
  const from = g.settlement(r.sid);
  startTrip(g, r, 'migrant', to, to.x, to.y, { follow: true });
  g.note(r, `${Hero.heroCall(g)}に頼まれ、${from?.name ?? ''}を発って${to.name}へ向かった。`);
  g.addLog(`${r.name}が、${to.name}へ移り住むために${from?.name ?? '村'}を発った。${Hero.heroCall(g)}が連れていく。`, 'info', true);
  return `${r.name}は${to.name}へ移り住む。${Hero.heroCall(g)}の後についてくる。（連れている人 ${followers(g).length}/${followMax(g)}）`;
}

/** 流れ者の生まれた町を、くじ袋から引く（同じ町の生き残りばかりにしない）。 */
function drawTown(g: Game): Town | undefined {
  const towns = g.world.history.towns.filter((t) => !t.home);
  if (!towns.length) return undefined;
  if (!g.townBag.length) g.townBag = g.rng.shuffle(towns.map((t) => t.id));
  const id = g.townBag.pop()!;
  return towns.find((t) => t.id === id);
}

/** 流れ者の一人を作る：務めと身の上（設計書 §17・§19）。 */
function makeWanderer(g: Game, x: number, y: number, minAge: number, maxAge: number, story?: string): Resident {
  // 身の上は、始まる前の歴史のどの町から来たかで決める（くじ袋。設計書 §17）。
  const town = drawTown(g);
  const jobs: Job[] = ['farmer', 'gatherer', 'hunter', 'carpenter', 'watchman', 'priest', 'blacksmith'];
  const byKind: Partial<Record<string, Job>> = { smith: 'blacksmith', abbey: 'priest', mill: 'farmer', market: 'farmer', charcoal: 'gatherer', quarry: 'gatherer', fort: 'watchman', inn: 'carpenter', ferry: 'hunter' };
  const job = town && g.rng.chance(0.6) ? byKind[town.kind] ?? g.rng.pick(jobs) : g.rng.pick(jobs);
  const r = g.makeResident(-1, g.rng.chance(0.5) ? 'm' : 'f', g.rng.int(minAge, maxAge), job, 'wanderer', x, y);
  // 滅んだ町の生まれは、半分ほどがその町の名で呼ばれる（§32）。
  if (town) Kin.fromTown(g, r, townLabel(town), 0.5);
  // 身の上：半分ほどは、遊んでいる間に起きたことから（設計書 §19）。残りは始まる前の歴史から。
  const ev = story ?? (g.rng.chance(0.5) ? Records.eventStory(g) : null);
  if (ev) {
    if (town) g.note(r, `滅んだ${town.name}の生まれ。`);
    g.note(r, `「${ev}」`);
  } else if (town) {
    g.note(r, `滅んだ${town.name}の生まれ。`);
    g.note(r, `「${wandererStory(g.rng, g.world.history, town)}」`);
  } else g.note(r, `「${g.rng.pick(WANDERER_STORIES)}」`);
  return r;
}

/** 流れ者を世界のどこかに生む。 */
export function spawnWanderer(g: Game): Resident | null {
  const living = g.settlements.filter((s) => !s.fallen && !s.holy);
  if (!living.length) return null;
  // 聖都を目指す流れ者もいる（聖都は迎え入れる。§55）。生き残りの集落が一つもない世界の流れ者は、廃村へ向かう（§30）。
  const to = g.rng.pick([...living, ...g.settlements.filter((s) => s.holy)]);
  for (let t = 0; t < 30; t++) {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(900, 1700);
    const x = to.x + Math.cos(a) * d, y = to.y + Math.sin(a) * d * 0.7;
    if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) continue;
    const k = g.world.cellOf(x, y);
    if (g.world.baseNav[k] !== 0) continue;
    if (g.settlements.some((s) => !s.fallen && dist(s.x, s.y, x, y) < ringR(s) + 200)) continue;
    // 行き先の集落へ歩いて行ける所に生む（川向こうの、渡れない側には生まない）。
    if (!sameLand(g.world, x, y, to.x, to.y)) continue;
    const r = makeWanderer(g, x, y, 17, 37);
    // 呪われた流れ者（傷を隠して門に来る。設計書 §28）。
    Werewolf.maybeCursedWanderer(g, r);
    r.trip = { kind: 'wanderer', from: -1, to: to.id, tx: to.x, ty: to.y, day: g.clock.day };
    planLater(r);
    g.residentsChanged();
    return r;
  }
  return null;
}

/** 旅人ごとに、道を引き直した時の地面の版（保存しない）。同じ地面のうちは何度も引き直さない。 */
const replannedAt = new WeakMap<Resident, number>();

/** 経路の上を進む（経路は通れるマスをつなぐので、当たり判定なしでたどる）。着いたら true。 */
function advance(g: Game, r: Resident, dt: number): boolean {
  const t = r.trip!;
  const w = g.world;
  let budget = SPEED * dt * (r.age < 15 ? 0.9 : 1);
  let moved = false;
  while (budget > 0.01) {
    let px: number, py: number;
    if (r.path.length) {
      const c = cellCenter(r.path[0]);
      px = c.x; py = c.y;
    } else { px = t.tx; py = t.ty; }
    const d = dist(r.x, r.y, px, py);
    if (d < 1.5) {
      if (r.path.length) { r.path.shift(); continue; }
      return true;
    }
    const step = Math.min(budget, d);
    const dx = (px - r.x) / d, dy = (py - r.y) / d;
    // 閉じた門の前では、開けてもらうまで待つ。少し開いた門は、通り終えるまで開けたままにしてもらう（設計書 §31）。
    Gate.knockAhead(g, r.x, r.y, dx, dy, dt);
    const here = w.cellOf(r.x, r.y);
    const ahead = w.cellOf(r.x + dx * (step + 3), r.y + dy * (step + 3));
    if (w.nav[ahead] === N_GATE && here !== ahead) break;
    // 道を引いた後に建った建物や柵には入らない（設計書 §31）。地面が変わってから初めてなら道を引き直す。
    // 引き直しても塞がっていれば（道が見つからず、まっすぐ歩いている時など）、x か y の通れる方だけ進んで壁に沿い、
    // どちらも塞がっていれば止まる。足元が塞がっている（建物に押し込まれた）時は、出られるように歩かせる。
    const next = w.cellOf(r.x + dx * step, r.y + dy * step);
    const open = (k: number) => residentPassable(w, k) || w.nav[k] === N_GATE;
    if (next !== here && residentPassable(w, here) && !open(next)) {
      if (replannedAt.get(r) !== w.navVersion) {
        replannedAt.set(r, w.navVersion);
        // 渡れない川の岸へ向かう途中なら、行き先（川向こう）ではなく岸までの短い道をその場で引き直す。
        if (t.stuck != null && r.path.length) {
          const bank = cellCenter(r.path[r.path.length - 1]);
          r.path = findPath(w, r.x, r.y, bank.x, bank.y) ?? [];
          continue;
        }
        planLater(r);
        break;
      }
      const sx = open(w.cellOf(r.x + dx * step, r.y)) ? dx * step : 0;
      const sy = !sx && open(w.cellOf(r.x, r.y + dy * step)) ? dy * step : 0;
      if (!sx && !sy) break;
      r.x += sx;
      r.y += sy;
      budget -= step;
      moved = true;
      continue;
    }
    // 道はマスの真ん中をつなぐので、水際では角を切って水の上を通ることがある。水際に沿って回る（回れなければそのまま進む）。
    if (!w.canWade(r.x, r.y, r.x + dx * step, r.y + dy * step)) {
      const s = w.shoreSlide(r.x, r.y, dx * step, dy * step);
      // 沿った先が塞がっている（岸の木・建物）なら沿わない（ほかの歩く者の水際の沿い方と同じ）。
      if (s && open(w.cellOf(s.x, s.y))) { r.x = s.x; r.y = s.y; budget -= step; moved = true; continue; }
    }
    r.x += dx * step;
    r.y += dy * step;
    budget -= step;
    moved = true;
    if (dx || dy) r.heading = Math.atan2(dy, dx);
  }
  r.moving = moved;
  if (moved) r.anim += dt * 6;
  return dist(r.x, r.y, t.tx, t.ty) < 40;
}

/** 連れている人は、目的の集落（行き先のない流れ者はどの集落でも）の柵の内側に入ると、その集落の住民になる。 */
function joinsHere(r: Resident, s: Settlement): boolean {
  const t = r.trip!;
  if (t.kind === 'migrant') return t.to === s.id || t.to < 0;
  if (t.kind === 'pioneer') return false;
  return s.id !== t.from;
}

// ---- 川を渡れない時（足止め） ----

/** 旅ごとに、どの地形の版で行き先までのつながりを確かめたか（保存しない。読み込んだ旅は最初のフレームで確かめ直す）。 */
const checkedAt = new WeakMap<Trip, number>();

/**
 * 行き先へ歩いて行けるか確かめる（地形の版が変わった時と、旅の始めだけ）。
 * 行けなければ岸で待ち、WAIT_DAYS 日待っても渡れなければ行き先を変える。歩いてよければ true。
 */
function roadOpen(g: Game, r: Resident): boolean {
  const t = r.trip!, w = g.world;
  if (checkedAt.get(t) !== w.baseVersion) {
    checkedAt.set(t, w.baseVersion);
    if (!sameLand(w, r.x, r.y, t.tx, t.ty)) {
      if (t.stuck == null) stopAtBank(g, r);
    } else if (t.stuck != null) {
      // 水が引いた・川が凍った：また歩き出す。
      t.stuck = undefined;
      g.note(r, '川を渡れるようになり、また歩き出した。');
      planLater(r);
    } else if (r.path.some((k) => w.cellBlocks(k))) {
      // 経路の浅瀬が渡れなくなったが、橋で回り道できる。
      planLater(r);
    }
  }
  if (t.stuck == null) return true;
  // 待ちくたびれたら行き先を変える（歩き出すのは次のフレームから）。
  if (g.clock.day - t.stuck >= WAIT_DAYS) giveUp(g, r);
  return false;
}

/**
 * 足止めされた：渡れない所の手前（岸）まで経路を切り詰めて、そこで待つ。
 * 陸のつながりは木や岩などの物でも切れるが（設計書 §31「住民も物をすり抜けない」）、物で切れて足止めされることはないとみて、
 * 知らせは川のものだけにしている：最初の世界では集落と場所は物で切り離されず（tests/seeds/worldgen.test.ts）、
 * 木は元の切り株にしか生え直さず、集落の輪の内や人の立つ所では生え直さない。
 */
function stopAtBank(g: Game, r: Resident): void {
  const t = r.trip!, w = g.world;
  t.stuck = g.clock.day;
  const cut = r.path.findIndex((k) => w.baseNav[k] !== 0);
  if (cut >= 0) r.path = r.path.slice(0, cut);
  else r.path = [];
  const dest = t.to >= 0 ? g.settlement(t.to)?.name ?? '行き先' : '行き先';
  g.note(r, `${dest}へ向かう途中、川を渡れずに足止めされた。`);
  // 川べりで立ち止まって一言（主人公のそばだけ。設計書 §41）。
  if (dist(r.x, r.y, g.body.x, g.body.y) < 300) { r.sayText = '水が深い……ここは渡れない。'; r.sayT = 4.5; }
}

/** 待っても渡れなかった：行ける別の集落へ行き先を変える。どこにもなければ出てきた集落へ戻り、それもなければ闇へ去る。 */
function giveUp(g: Game, r: Resident): void {
  const t = r.trip!;
  t.stuck = undefined;
  // 聖都も、流れ者と移り住む人を迎える（§55）。開拓者は聖都に身を寄せない。
  const reach = (o: Settlement | undefined): o is Settlement => !!o && !o.fallen && !(o.holy && t.kind === 'pioneer') && canReach(g, r.x, r.y, o);
  const home = g.settlement(t.from);
  // 行商人は、荷を届けに行く途中なら家へ戻る。
  let to: Settlement | undefined = t.kind === 'peddler' && !t.back && reach(home) ? home : undefined;
  to ??= nearestSettlement(g, r.x, r.y, (o) => o.id !== t.to && o.id !== t.from && reach(o));
  if (!to && reach(home) && home.id !== t.to) to = home;
  if (!to) {
    r.alive = false;
    r.deathDay = g.clock.day;
    r.deathCause = '川を渡れず、闇の中へ去った';
    g.residentsChanged();
    return;
  }
  if (t.kind === 'peddler' && to === home) t.back = true;
  else if (t.kind === 'peddler' || t.kind === 'pioneer') { t.kind = 'migrant'; t.back = undefined; t.siteId = undefined; }
  g.note(r, `川の水は引かず、${to.name}へ向かうことにした。`);
  retarget(r, to);
}

export function update(g: Game, dt: number): void {
  const k = g.body;
  // 夜が明けた 1 フレーム（時刻が1 フレームぶんより前）は、夜明けの仕事で重いので、道は次のフレームから引く。
  // 1 フレームの量は、フレームの長さに比べる（時を流す間の長いフレームでも、待つ時間が延びないように）。
  const plan = planState;
  // 道を待つ旅人が多い時は、待つ人数に合わせて（PLAN_SHARE_MAX 人分まで）量を増やす（長い経路探索の後ろで何秒も待たせない）。
  let waiting = 0;
  for (const r of g.residents) {
    const t = r.trip;
    if (r.pathFor === PLAN && r.alive && t && !t.follow && t.shelter == null && !t.camp && t.waitAt == null) waiting++;
  }
  plan.budget = g.clock.t < dt ? 0 : PLAN_NODES * Math.max(1, Math.round(dt * 60)) * Math.min(PLAN_SHARE_MAX, Math.max(1, waiting));
  plan.held = false;
  // 引きかけの道の持ち主が、もう道を待っていなければ（死んだ・聖堂に入った・連れられて歩く）、先に放す。
  const owner = g.tripPlan ? g.resident(g.tripPlan.rid) : undefined;
  if (g.tripPlan && (!owner || !owner.alive || !owner.trip || owner.pathFor !== PLAN || owner.trip.shelter != null || owner.trip.follow)) g.tripPlan = null;
  for (const r of g.residents) {
    if (!r.alive || !r.trip) continue;
    const t = r.trip;
    if (r.sayT > 0) { r.sayT -= dt; if (r.sayT <= 0) r.sayText = null; }
    r.hurtT = Math.max(0, r.hurtT - dt);
    if (t.shelter != null) { r.state = 'inside'; continue; }
    // 主人公について歩く人は、旅の道が要らない。
    if (r.pathFor === PLAN && t.follow) { r.path = []; r.pathFor = 'trip'; }
    // 誰もいない世界の流れ者（§30）：廃村へ歩き、着いたらそこで待つ。
    if (t.ruin != null) {
      if (t.camp) { r.moving = false; r.state = 'idle'; continue; }
      if (!ready(g, r, plan)) continue;
      if (!roadOpen(g, r)) {
        if (r.path.length) { advance(g, r, dt); r.state = 'walk'; }
        else { r.moving = false; r.state = 'idle'; }
        continue;
      }
      if (r.pathFor === PLAN) { r.moving = false; r.state = 'idle'; continue; }
      r.state = 'walk';
      if (advance(g, r, dt)) camp(g, r);
      continue;
    }
    // 夜：近くの集落の聖堂に逃げ込む（主人公の近くにいる時。遠くでは夕方に数字で決める）。
    // 逃げ始めたら、主人公から離れても聖堂まで逃げ切る。近さの境目で決め直すと、境目の上で逃げる（主人公から離れる）と
    // 旅を続ける（近づく）を繰り返し、またぐたびに旅の道を引き直して、その日じゅう重くなっていた。
    if (g.night && (t.flee || dist(r.x, r.y, k.x, k.y) < DETAIL_NEAR) && t.waitAt == null) {
      const s = nearestSettlement(g, r.x, r.y, (o) => !o.fallen && !o.holy && canReach(g, r.x, r.y, o));
      const ch = s ? chapelOf(g, s) : undefined;
      if (s && ch && isStanding(ch) && dist(r.x, r.y, s.x, s.y) < 900) {
        t.flee = true;
        if (Residents.walkToDoor(g, r, ch, dt, 6)) {
          t.flee = undefined;
          if (t.follow && joinsHere(r, s)) { join(g, r, s, `夜を逃れて${s.name}に身を寄せ、そのまま住みついた。`); continue; }
          Residents.enter(g, r, ch);
          t.shelter = s.id;
        }
        r.state = 'flee';
        continue;
      }
    }
    // 夜が明けた・逃げ込める聖堂がなくなった：逃げるのをやめて旅に戻る。
    t.flee = undefined;
    if (t.follow) {
      if (k.dead || dist(r.x, r.y, k.x, k.y) > 600) {
        g.addLog(`${r.name}は${Hero.heroCall(g)}を見失い、一人で旅を続ける。`, 'bad');
        follow(g, r, false);
        continue;
      }
      const s = settlementAt(g, r.x, r.y, -20);
      if (s && joinsHere(r, s)) {
        join(g, r, s, `${Hero.heroCall(g)}に連れられて${s.name}に着いた。`);
        g.toasts.push(`${r.name}が${s.name}の住民になった。`);
        continue;
      }
      const d = dist(r.x, r.y, k.x, k.y);
      // 主人公の後ろに、一人ずつ少しずらして並ぶ。
      const idx = followers(g).indexOf(r);
      const spot = 24 + idx * 14;
      if (d > spot + 4) {
        const bx = k.x - Math.cos(k.facing) * (spot - 10) + (idx - 1) * 8, by = k.y - Math.sin(k.facing) * (spot - 10);
        const qx = Math.round(bx / 16) * 16, qy = Math.round(by / 16) * 16;
        Residents.walkToSpot(g, r, qx, qy, dt, 10);
        r.state = 'walk';
      } else { r.moving = false; r.state = 'idle'; }
      continue;
    }
    if (t.waitAt != null) {
      // 門の外で待つ。
      r.moving = false;
      r.state = 'idle';
      const s = g.settlement(t.waitAt);
      if (!s || s.fallen) moveOn(g, r, s);
      else { r.heading = Math.atan2(s.y - r.y, s.x - r.x); }
      continue;
    }
    // 夜に聖堂へ逃げかけてやめた旅人は、聖堂への道を持っている：旅の道を引き直させる。
    if (r.pathFor !== 'trip' && r.pathFor !== PLAN) planLater(r);
    if (!ready(g, r, plan)) continue;
    if (!roadOpen(g, r)) {
      // 岸で待つ（足止めに気づいた時に経路が残っていれば、岸までは歩く）。
      if (r.path.length) { advance(g, r, dt); r.state = 'walk'; }
      else { r.moving = false; r.state = 'idle'; }
      continue;
    }
    // 川を渡れるようになった・浅瀬が塞がった：道を引き直す間は待つ（道のないまま、まっすぐ歩かない）。
    if (r.pathFor === PLAN) { r.moving = false; r.state = 'idle'; continue; }
    r.state = 'walk';
    if (advance(g, r, dt) || (t.to >= 0 && inRing(g.settlement(t.to)!, r.x, r.y, -40))) arrive(g, r);
  }
  if (!plan.held) g.tripPlan = null;
}

/**
 * 1 フレームの旅の経路探索の量の残りと、引きかけの道の持ち主がこのフレームに道を待つ所まで来たか
 * （聖堂に入った・門の外で待つなどで来なければ、ほかの人に譲る）。update の間だけ使う入れ物。
 */
const planState = { budget: 0, held: false };

/**
 * 道を待っている旅人：引きかけの道があればその人、なければ並びの順の最初の人の道を、1 フレームに残りの量ずつ探す。
 * 引き終えていれば true。まだなら、その場で待たせて false（夜に聖堂へ逃げる・門の外で待つなどは、道を待つ間も先に済ませる）。
 */
function ready(g: Game, r: Resident, plan: typeof planState): boolean {
  if (r.pathFor !== PLAN) return true;
  const t = r.trip!;
  let p = g.tripPlan;
  if (p && p.rid === r.id) plan.held = true;
  if (plan.budget > 0 && (!p || p.rid === r.id)) {
    // 待つ間に行き先が変わった・大きく動かされたら、引き直す（数マスのずれなら、道の初めのマスへ歩けばよい）。
    if (p) {
      const c = cellCenter(p.job.start);
      if (p.tx !== t.tx || p.ty !== t.ty || dist(c.x, c.y, r.x, r.y) > CELL * 3) p = null;
    }
    if (!p) p = g.tripPlan = { rid: r.id, tx: t.tx, ty: t.ty, job: new PathJob(g.world, r.x, r.y, t.tx, t.ty, -1, PATH_MAX) };
    p.job.step(plan.budget);
    // 調べた分だけ量を減らす（すぐに答えが出た経路探索なら、次の人も同じフレームで引ける）。
    plan.budget -= p.job.spent;
    plan.held = true;
    if (p.job.done) {
      r.path = p.job.result ?? [];
      r.pathFor = 'trip';
      g.tripPlan = null;
      return true;
    }
  }
  r.moving = false;
  r.state = 'idle';
  return false;
}

export function onDusk(g: Game): void {
  for (const r of g.residents) {
    if (!r.alive || !r.trip) continue;
    const t = r.trip;
    // 門の外で待っていた流れ者は、闇の中へ去る（ほかの集落を目指す）。
    if (t.waitAt != null) {
      g.addLog(`流れ者の${r.name}は、闇の中へ去っていった。`, 'bad');
      moveOn(g, r, g.settlement(t.waitAt));
      continue;
    }
    if (t.follow) continue;
    // 廃村で待つ流れ者は、夜ごとに確率で死ぬ（祭壇が立っていれば倍。§30）。主人公の近くでも同じ。
    if (t.camp) {
      const ruin = g.settlement(t.ruin);
      const altar = !!ruin && ruinAltar(g, ruin);
      if (g.rng.chance(altar ? CAMP_DEATH_ALTAR : CAMP_DEATH)) Residents.die(g, r, `${ruin?.name ?? '廃村'}の跡で、夜を越せなかった`);
      continue;
    }
    // 主人公から遠くを旅している者は、夜を越せないことがある。集落のそばなら身を寄せられる。
    if (dist(r.x, r.y, g.body.x, g.body.y) < DETAIL_NEAR) continue;
    const s = nearestSettlement(g, r.x, r.y);
    if (s && dist(r.x, r.y, s.x, s.y) < RING_R + 300) continue;
    // 行商人と連れ立っていれば、襲われにくい（§26 I）。
    // 野の濃さで変わる：濃い野の夜は危なく、清められた土地では襲われにくい（§53）。
    if (g.rng.chance((t.guarded ? 0.05 : 0.15) * nightRisk(Wander.wildAt(g, r.x, r.y)))) Residents.die(g, r, '旅の夜に屍者に襲われた');
  }
}

export function onDawn(g: Game): void {
  for (const r of g.residents) {
    if (!r.alive || !r.trip || r.trip.shelter == null) continue;
    Residents.leave(g, r);
    r.trip.shelter = undefined;
    if (!r.trip.follow) planLater(r);
  }
}

/** 前の世界・書き出した記録から来る人を、主人公の集落の門へ向かう流れ者として生む（設計書 §19）。 */
export function spawnLegacy(g: Game, rec: PersonRecord): Resident | null {
  const to = g.home && !g.home.fallen ? g.home : g.settlements.find((s) => !s.fallen && !s.holy);
  // 生き残りの集落がなければ、廃村へ向かう流れ者として来る（4 人の上限には数えない。§30）。
  if (!to) return spawnToRuin(g, rec);
  const p = Records.nearGate(g, to);
  const r = Records.residentFrom(g, rec, p.x, p.y);
  r.trip = { kind: 'wanderer', from: -1, to: to.id, tx: to.x, ty: to.y, day: g.clock.day };
  planLater(r);
  g.residentsChanged();
  g.addLog(`遠い土地から、${r.name}という${JOB_NAMES[r.job] || '流れ者'}が${to.name}へ向かってくる。`, 'info', true);
  return r;
}

/** 集落が落ちる最後の夜に逃げ延びた人を、流れ者にする（設計書 §19）。 */
export function flee(g: Game, r: Resident, s: Settlement, story: string): void {
  const to = nearestSettlement(g, s.x, s.y, (o) => !o.fallen && o.id !== s.id && canReach(g, s.x, s.y, o));
  g.note(r, `${s.name}が落ちる最後の夜に逃げ延びた。`);
  g.note(r, `「${story}」`);
  startTrip(g, r, 'wanderer', to, to?.x ?? r.x, to?.y ?? r.y);
  r.trip!.from = -1;
  r.origin = 'wanderer';
}

// ---- 誰もいない世界の流れ者と住み直し（§30） ----

/** 生き残りの集落が一つもない間、夜明けに流れ者が来る確率（世界の性格の「流れ者の多さ」を掛ける）。 */
export const EMPTY_WANDERER_CHANCE = 0.3;
/** 廃村へ向かう・廃村で待つ流れ者の上限。 */
export const RUIN_WANDERERS_MAX = 4;
/** 住み直すのに要る、同じ廃村にそろった 15 歳以上の人数。 */
export const RESETTLE_AT = 3;
/** 廃村で待つ流れ者が、一晩に死ぬ確率（祭壇が立っていれば ALTAR の方）。 */
export const CAMP_DEATH = 0.1;
export const CAMP_DEATH_ALTAR = 0.2;

/** 身を寄せられる廃村（落ちた集落の跡）。同じ所にあとから集落ができた・また落ちた時は、新しい方だけ。 */
export function ruinsOf(g: Game): Settlement[] {
  return g.settlements.filter((s) => s.fallen && !g.settlements.some((o) => o.id > s.id && dist(o.x, o.y, s.x, s.y) < RING_R));
}

function ruinSite(g: Game, s: Settlement) {
  return s.ruinSiteId != null ? g.world.sites[s.ruinSiteId] : undefined;
}

/** 廃村の跡の穢れ。 */
function ruinMiasma(g: Game, s: Settlement): number {
  const site = ruinSite(g, s);
  return site ? Miasma.miasma(g, site) : 0;
}

/** 廃村の跡に祭壇が立っているか。 */
export function ruinAltar(g: Game, s: Settlement): boolean {
  const site = ruinSite(g, s);
  return !!site && Miasma.sourceUp(g, site);
}

/** 家のない主人公が、この廃村の中にいるか（住み直す仲間に数える）。 */
function heroAt(g: Game, s: Settlement): Resident | undefined {
  const r = Hero.heroOf(g);
  if (!r || !r.alive || g.body.dead || g.lifeOver || r.age < 15 || Hero.housed(g)) return undefined;
  return dist(g.body.x, g.body.y, s.x, s.y) < RING_R ? r : undefined;
}

/** この廃村に向かっている・待っている流れ者。 */
export function ruinGroup(g: Game, s: Settlement, campedOnly = false): Resident[] {
  return g.residents.filter((r) => r.alive && r.trip?.ruin === s.id && (!campedOnly || r.trip.camp));
}

/** 流れ者が向かう廃村：誰かがいる所（多い方・近い方）。いなければ、たどり着ける中で穢れの一番薄い所。 */
export function pickRuin(g: Game, x: number, y: number): Settlement | undefined {
  const all = ruinsOf(g).filter((s) => sameLand(g.world, x, y, s.x, s.y));
  const people = (s: Settlement) => ruinGroup(g, s).length + (heroAt(g, s) ? 1 : 0);
  const busy = all.filter((s) => people(s) > 0).sort((a, b) => people(b) - people(a) || dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y));
  if (busy.length) return busy[0];
  return all.sort((a, b) => ruinMiasma(g, a) - ruinMiasma(g, b) || dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y))[0];
}

/** 廃村の手前、地図の端の側で歩ける所（流れ者が地図の外から来る所）。 */
export function edgeSpot(g: Game, s: Settlement, far: number): { x: number; y: number } | null {
  const edges = [
    { dx: -1, dy: 0, d: s.x }, { dx: 1, dy: 0, d: WORLD_W - s.x },
    { dx: 0, dy: -1, d: s.y }, { dx: 0, dy: 1, d: WORLD_H - s.y },
  ].sort((a, b) => a.d - b.d);
  for (const e of edges) {
    for (let t = 0; t < 12; t++) {
      const along = Math.min(far, e.d - 80) * (1 - t * 0.06);
      if (along < RING_R + 60) break;
      const side = (t % 2 ? -1 : 1) * t * 30;
      const x = s.x + e.dx * along + (e.dx === 0 ? side : 0), y = s.y + e.dy * along + (e.dy === 0 ? side : 0);
      if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) continue;
      if (g.world.baseNav[g.world.cellOf(x, y)] !== 0) continue;
      if (!sameLand(g.world, x, y, s.x, s.y)) continue;
      return { x, y };
    }
  }
  // 端の側に歩ける所がなければ、廃村のまわりのどこか。
  for (let t = 0; t < 40; t++) {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(RING_R + 80, far);
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d * 0.7;
    if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) continue;
    if (g.world.baseNav[g.world.cellOf(x, y)] !== 0 || !sameLand(g.world, x, y, s.x, s.y)) continue;
    return { x, y };
  }
  return null;
}

/** 廃村へ向かう旅に出す。 */
function toRuin(g: Game, r: Resident, s: Settlement): void {
  r.sid = -1;
  r.trip = { kind: 'wanderer', from: -1, to: -1, tx: s.x, ty: s.y, ruin: s.id, day: g.clock.day };
  planLater(r);
  g.residentsChanged();
}

/** 滅びた土地へ来た理由（年代記の、いちばん新しい陥落から）。 */
export function ruinStory(g: Game): string {
  const last = g.settlements.filter((s) => s.fallen).sort((a, b) => (b.fallenDay ?? 0) - (a.fallenDay ?? 0))[0];
  return last
    ? `遠い土地で、${last.name}の灯が消えたと聞いた。この辺りには、もう誰も住んでいないという。それでも、屋根の跡くらいはあるだろうと思って来た。`
    : 'この辺りには、もう誰も住んでいないという。それでも来た。';
}

/** 誰もいない世界に、地図の外から流れ者が一人来る（記録の人なら、その人として）。 */
export function spawnToRuin(g: Game, rec?: PersonRecord): Resident | null {
  const any = ruinsOf(g)[0];
  if (!any) return null;
  // まず、誰かがいる廃村・穢れの薄い廃村を選び、その手前の地図の端から来る。
  const target = pickRuin(g, any.x, any.y) ?? any;
  const spot = edgeSpot(g, target, 900);
  if (!spot) return null;
  const s = pickRuin(g, spot.x, spot.y) ?? target;
  const r = rec ? Records.residentFrom(g, rec, spot.x, spot.y) : makeWanderer(g, spot.x, spot.y, 17, 37, g.rng.chance(0.5) ? ruinStory(g) : undefined);
  toRuin(g, r, s);
  if (rec) g.addLog(`遠い土地から、${r.name}という${JOB_NAMES[r.job] || '流れ者'}が、${s.name}の跡へ向かってくる。`, 'info', true);
  return r;
}

/** 廃村に着いた：そこで待つ。 */
function camp(g: Game, r: Resident): void {
  const t = r.trip!;
  const s = g.settlement(t.ruin);
  t.camp = true;
  r.path = [];
  r.moving = false;
  r.x = t.tx + g.rng.range(-40, 40);
  r.y = t.ty + g.rng.range(-10, 40);
  g.note(r, `${s?.name ?? '廃村'}の跡に身を寄せた。`);
}

/** 廃村に人がそろった：その跡に住み直す（浄化していなくてもよい。§30）。 */
export function resettle(g: Game, s: Settlement, group: Resident[]): Settlement {
  const hero = group.find((r) => Hero.isHero(g, r));
  const n = found(g, s.x, s.y, group, undefined, s.ruinSiteId, true);
  n.stock = { food: 6 * group.length, wood: 20, stone: 0, iron: 0, herb: 0 };
  if (hero) {
    g.homeSid = n.id;
    g.banner = { text: `${n.name}に住み直した`, sub: `${group.filter((r) => r !== hero).map((r) => r.name).join('と')}と共に、灰の中に火を焚いた。`, t: 0 };
  }
  return n;
}

/**
 * 夜明け（§30）：
 *   - 生き残りの集落があれば、廃村の流れ者はそこへ向かう。
 *   - なければ、そろった廃村に住み直し、地図の外からまれに流れ者が来る。
 */
export function ruinDawn(g: Game): void {
  const living = g.settlements.some((s) => !s.fallen && !s.holy);
  const wanderers = g.residents.filter((r) => r.alive && r.trip?.ruin != null);
  if (living) {
    for (const r of wanderers) {
      const to = nearestSettlement(g, r.x, r.y, (o) => !o.fallen && !o.holy && canReach(g, r.x, r.y, o));
      if (!to) continue;
      const t = r.trip!;
      t.ruin = undefined;
      t.camp = undefined;
      g.note(r, `${to.name}に灯がともったと聞き、そちらへ向かった。`);
      retarget(r, to);
    }
    return;
  }
  for (const s of ruinsOf(g)) {
    const group = ruinGroup(g, s, true).filter((r) => r.age >= 15);
    const h = heroAt(g, s);
    if (h) group.unshift(h);
    if (group.length >= RESETTLE_AT) { resettle(g, s, group); return; }
  }
  if (g.clock.day >= 2 && wanderers.length < RUIN_WANDERERS_MAX && g.rng.chance(EMPTY_WANDERER_CHANCE * g.world.mods.wandererMul)) spawnToRuin(g);
}

/** 遠くから流れ着いた誰か（§30）：続けられる人がいない時に、主人公として始める大人の流れ者。 */
export function drifter(g: Game): Resident {
  const k = g.body;
  const ruins = ruinsOf(g).sort((a, b) => dist(a.x, a.y, k.x, k.y) - dist(b.x, b.y, k.x, k.y));
  const s = ruins[0];
  const spot = (s && edgeSpot(g, s, 520)) ?? { x: k.x, y: k.y };
  const r = makeWanderer(g, spot.x, spot.y, 18, 37, ruinStory(g));
  r.sid = -1;
  g.note(r, `地図の外から、${s ? s.name + 'の跡の近くへ' : '滅びた土地へ'}ひとりで流れ着いた。`);
  g.residentsChanged();
  return r;
}
