// 時が流れる（設計書 §26 D）。一人の人生の中で年を飛ばすことはやめた（§33 の 1）。ここに残るのは、数年を流す仕組みそのもの
//   （テストと道具が使う。人生と人生の間の早送り（§33 の 7・20）の土台になる）と、結婚の申し出・申し込み・務めの決まり。
//   - 流れる間は、どの集落も数字で進める（LODで、すべてを畳む）。主人公は自分の家に籠もっている（騎士も同じ。§29）。
//   - 代償：流れる間に起きることに立ち会えない。親の死・集落の陥落・夜襲の被害は止めずに、後でまとめて知る。
//   - 自分の人生の分かれ目（子の誕生・結婚の申し出・年齢の問い・騎士の儀式の機会・老いの最期）では必ず止めて見せる。
//   - 流れる間、主人公は死なない。自分の集落が落ちたら、逃げ延びた一人として近くの集落で戻る。
import type { Game } from './game';
import type { Resident, Settlement } from './types';
import type { Job } from '../art/kinds';
import { JOB_NAMES } from './lines';
import { dayLen, nightLen, yearStart, calendarText, eraOf, AGE_DAYS } from './time';
import { MILESTONE_AGES } from './milestones';
import { SKILLS, SKILL_NAMES, skill, practice, JOB_SKILL } from './skills';
import { chapelOf, nearestSettlement } from './settlement';
import { isKnight, oathRoom, swearerBlocker } from './oath';
import { tier } from './village';
import { stageName } from '../world/names';
import { BUILD_DEFS, isStanding } from './buildings';
import { Rng } from '../core/rng';
import * as Hero from './hero';
import * as Miasma from './miasma';
import * as Residents from './residents';

/** 流れる間の 1 フレームの長さ（秒）。遠くの集落を数字で進める間隔と同じ。 */
const FLOW_DT = 5;

export type StopKind = 'milestone' | 'birth' | 'proposal' | 'rite' | 'oldage' | 'infected';

export interface Stop {
  kind: StopKind;
  text: string;
  /** 年齢の問い（milestone）の年。 */
  age?: number;
  /** 関わる住民（子・申し出た人）。 */
  rid?: number;
}

interface Snap {
  day: number;
  age: number;
  family: Map<number, { name: string; alive: boolean; rel: string; age: number; spouse: number | null; sid: number }>;
  sid: number;
  pop: number;
  /** 時が流れる前の段階（§32）。落ちていれば -1。 */
  stage: number;
  buildings: Map<string, number>;
  skills: Record<string, number>;
  settlements: Map<number, { name: string; fallen: boolean }>;
  purified: Set<number>;
}

/** 流れる間に起きたことの一行。big は、早送りの景色でゆっくりにして読ませる大きな出来事（家族の死・子の誕生・集落の陥落。§33 の 32）。 */
export interface FlowLine {
  day: number;
  text: string;
  big?: 'death' | 'birth' | 'fall';
}

export interface FlowState {
  /** 流し終えるまでに残っている年（年が変わるたびに一つ減る。§27）。 */
  left: number;
  years: number;
  startDay: number;
  /** 流れる間に起きたこと（一行ずつ流す）。長くなると前から捨てる（最後の LINES_KEEP 行だけ残る）。 */
  lines: FlowLine[];
  /** 前から捨てた行の数。lines[i] は、流れ始めてから dropped + i 番目の行（画面は、この通し番号で新しい行を探す）。 */
  dropped: number;
  /** 止まった理由（あれば）。 */
  stop: Stop | null;
  done: boolean;
  chronicleAt: number;
  snap: Snap;
  /** 人生と人生の間の流れか（§33 の 20）。主人公はもういないので、止まらずに流し切る。 */
  between?: boolean;
  /** 人生と人生の間：もう行にした家族の死と誕生（住民の番号）と、亡くなった人の集落の陥落。 */
  told?: number[];
  homeFell?: boolean;
}

/** 人生と人生の間に流れた時の結び（保存に残し、読み込み直した後も続ける人を選ぶ前に見せる）。 */
export interface InterludeResult {
  title: string;
  lines: string[];
}

/** 人生と人生の間の時（g.life.interlude に保存する）。done が無いうちは、流す前の状態のまま保存されている。 */
export interface Interlude {
  years: number;
  done?: InterludeResult;
}

function familyOf(g: Game, r: Resident): Resident[] {
  const ids = [r.spouseId, ...r.parents, ...r.children];
  for (const c of r.children) ids.push(...(g.resident(c)?.children ?? []));
  return ids.map((id) => (id == null ? undefined : g.resident(id))).filter((o): o is Resident => !!o);
}

/** 一年のふつうの日数（日数で決める待ち時間のため）。流す年数そのものは、年が変わった回数で数える（§27）。 */
function yearDays(_g: Game): number {
  return AGE_DAYS;
}

// ---- 流す ----

function snap(g: Game, r: Resident): Snap {
  const s = g.settlement(r.sid);
  const family = new Map<number, { name: string; alive: boolean; rel: string; age: number; spouse: number | null; sid: number }>();
  const relOf = (o: Resident): string => {
    if (r.parents.includes(o.id)) return o.sex === 'm' ? '父' : '母';
    if (o.id === r.spouseId) return o.sex === 'm' ? '夫' : '妻';
    if (r.children.includes(o.id)) return o.sex === 'm' ? '息子' : '娘';
    return '孫';
  };
  for (const o of familyOf(g, r)) family.set(o.id, { name: o.name, alive: o.alive, rel: relOf(o), age: o.age, spouse: o.spouseId, sid: o.sid });
  const buildings = new Map<string, number>();
  if (s) for (const b of g.bOf(s)) if (b.progress >= 1 && isStanding(b) && b.type !== 'palisade' && b.type !== 'stonewall') buildings.set(b.type, (buildings.get(b.type) ?? 0) + 1);
  const skills: Record<string, number> = {};
  for (const id of SKILLS) skills[id] = skill(r, id);
  return {
    day: g.clock.day, age: r.age, family, sid: r.sid, pop: s && !s.fallen ? g.rOf(s).length : 0, stage: s && !s.fallen ? tier(g, s).index : -1, buildings, skills,
    settlements: new Map(g.settlements.map((o) => [o.id, { name: o.name, fallen: o.fallen }])),
    purified: new Set(g.world.sites.filter((o) => o.purified).map((o) => o.id)),
  };
}

/**
 * 人生と人生の間に流れる年数（§33 の 20）：3〜8 年、4〜5 年が出やすい（§15：一様にしない）。
 * 亡くなった人と世界のシードから決まる（同じ死なら同じ年数）。
 */
const BETWEEN_YEARS: [number, number][] = [[3, 12], [4, 25], [5, 25], [6, 17], [7, 12], [8, 9]];
export function betweenYears(g: Game, deadRid: number): number {
  const rng = new Rng((g.world.seed ^ (deadRid * 7919)) + g.clock.day * 131);
  let x = rng.next() * BETWEEN_YEARS.reduce((n, [, w]) => n + w, 0);
  for (const [y, w] of BETWEEN_YEARS) if ((x -= w) < 0) return y;
  return 5;
}

/**
 * 人生と人生の間に時を流し始める（§33 の 7・20）。主人公はもう死んでいるので、家に籠もらず、止まらずに流し切る。
 * 流れる間はどの集落も数字で進める（life.ts）。流れる行には年代記を拾い、終わりに亡くなった人の家族の消息をまとめる。
 */
export function startBetween(g: Game, years: number): FlowState {
  const dead = g.resident(g.lifeOver?.rid ?? null)!;
  g.flowing = {
    left: Math.max(1, Math.round(years)),
    years, startDay: g.clock.day, lines: [], dropped: 0, stop: null, done: false,
    chronicleAt: g.chronicle.length, snap: snap(g, dead), between: true,
  };
  g.life.flowDay = g.clock.day;
  g.resting = false;
  g.undead = g.undead.filter((u) => u.leash != null);
  Miasma.settlePyres(g); // 燃えている主の骸は、時を流す前に燃え尽きさせる（流す間は一歩ずつ進めない）
  return g.flowing;
}

/** 人生と人生の間の時を、止まらずに一気に流す（読み込み直した時と、テストのため）。 */
export function runBetween(g: Game, years: number): FlowState {
  const f = startBetween(g, years);
  while (!step(g, 1e9)) { /* 進める */ }
  return f;
}

/** 流し始める。主人公は自分の家に籠もる（騎士も同じ。§29）。 */
export function start(g: Game, years: number): FlowState {
  const r = Hero.heroOf(g)!;
  const place = Hero.restPlace(g);
  if (place) Hero.shelter(g, place.id);
  g.flowing = {
    left: Math.max(1, Math.round(years)),
    years, startDay: g.clock.day, lines: [], dropped: 0, stop: null, done: false,
    chronicleAt: g.chronicle.length, snap: snap(g, r),
  };
  g.life.flowDay = g.clock.day;
  g.resting = false;
  g.undead = g.undead.filter((u) => u.leash != null);
  Miasma.settlePyres(g); // 燃えている主の骸は、時を流す前に燃え尽きさせる（流す間は一歩ずつ進めない）
  return g.flowing;
}

/** budgetMs のあいだ進める（画面が止まらないように、毎フレーム少しずつ）。終わったか止まったら true。 */
export function step(g: Game, budgetMs = 12): boolean {
  const f = g.flowing;
  if (!f || f.done) return true;
  const t0 = performance.now();
  while (performance.now() - t0 < budgetMs) {
    const day = g.clock.day;
    const wasNight = g.night;
    // 夜明けと夕暮れの直前で止まるよう、刻みを合わせる。
    const left = (g.night ? dayLen(g.cal, day) + nightLen(g.cal, day) : dayLen(g.cal, day)) - g.clock.t;
    g.update(Math.max(0.05, Math.min(FLOW_DT, left + 0.01)), null);
    collect(g, f);
    if (g.clock.day !== day) onDawn(g, f);
    else if (!wasNight && g.night) onDusk(g, f);
    if (f.stop || f.left <= 0) {
      finish(g, f);
      return true;
    }
  }
  return false;
}

/**
 * 早送りの景色の速さで進める（§33 の 32）：世界の時を、およそ gameSec 秒ぶんだけ（budgetMs の内で）進め、進めた秒を返す。
 * 1 フレームの長さは世界の状態だけで決まる（step と同じ）ので、画面の速さが変わっても、流れた結果は同じになる。
 */
export function advance(g: Game, budgetMs: number, gameSec: number): number {
  const f = g.flowing;
  if (!f || f.done) return 0;
  const t0 = performance.now();
  let spent = 0;
  while (spent < gameSec && performance.now() - t0 < budgetMs) {
    const day = g.clock.day;
    const wasNight = g.night;
    const left = (g.night ? dayLen(g.cal, day) + nightLen(g.cal, day) : dayLen(g.cal, day)) - g.clock.t;
    const dt = Math.max(0.05, Math.min(FLOW_DT, left + 0.01));
    g.update(dt, null);
    spent += dt;
    collect(g, f);
    if (g.clock.day !== day) onDawn(g, f);
    else if (!wasNight && g.night) onDusk(g, f);
    if (f.stop || f.left <= 0) {
      finish(g, f);
      break;
    }
  }
  return spent;
}

/** 止まるまで一気に流す（テストと道具のため）。 */
export function run(g: Game, years: number): FlowState {
  const f = start(g, years);
  while (!step(g, 1e9)) { /* 進める */ }
  return f;
}

/** 流れる行を残す数。 */
export const LINES_KEEP = 400;

function collect(g: Game, f: FlowState): void {
  const r = Hero.heroOf(g);
  // 年代記に載ったこと（世界の出来事）と、家族の出来事を拾う。
  for (let i = f.chronicleAt; i < g.chronicle.length; i++) {
    const e = g.chronicle[i];
    f.lines.push({ day: e.day, text: e.text });
  }
  f.chronicleAt = g.chronicle.length;
  if (f.between) tellFamily(g, f);
  if (f.lines.length > LINES_KEEP) {
    const n = f.lines.length - LINES_KEEP;
    f.lines.splice(0, n);
    f.dropped += n;
  }
  void r;
}

/** 人生と人生の間：亡くなった人の家族の死と、家族に生まれた子、亡くなった人の集落の陥落を、起きた時に大きな行にする。 */
function tellFamily(g: Game, f: FlowState): void {
  const told = (f.told ??= []);
  for (const [id, was] of f.snap.family) {
    if (!was.alive || told.includes(id)) continue;
    const o = g.resident(id);
    if (!o || o.alive) continue;
    told.push(id);
    f.lines.push({ day: g.clock.day, text: `${was.rel}の${was.name}が死んだ。${o.deathCause ? `${o.deathCause}。` : ''}`, big: 'death' });
  }
  const dead = g.resident(g.lifeOver?.rid ?? null);
  if (dead) {
    for (const cid of dead.children) {
      const c = g.resident(cid);
      if (!c) continue;
      for (const gc of c.children) {
        if (f.snap.family.has(gc) || told.includes(gc)) continue;
        const o = g.resident(gc);
        if (!o || (o.bornDay ?? -1e9) <= f.snap.day) continue;
        told.push(gc);
        f.lines.push({ day: g.clock.day, text: `${c.name}に子が生まれた。${o.name}と名づけられた。（${dead.name}の孫）`, big: 'birth' });
      }
    }
  }
  const home = g.settlement(f.snap.sid);
  if (home && home.fallen && f.snap.stage >= 0 && !f.homeFell) {
    f.homeFell = true;
    f.lines.push({ day: g.clock.day, text: `${home.name}が落ちた。`, big: 'fall' });
  }
}

function onDusk(g: Game, f: FlowState): void {
  // 篝火の薪など夕暮れの決まりは、g.update の中（Village.update と Game.onDusk の kindleIfDue）で済む。ここで重ねない。
  void g; void f;
}

function onDawn(g: Game, f: FlowState): void {
  // 狩人が諦めた獲物・司祭が諦めた骨と向かう骨は、その日の内だけ（Game.onDawn・Residents.onDawn と同じ）。
  g.boneSkip.clear(); g.boneAim.clear();
  for (const r of g.residents) r.huntGaveUp = undefined;
  // 人生と人生の間は、主人公がいないので、年を数えるだけ（§33 の 20）。
  if (f.between) {
    if (yearStart(g.cal, g.clock.day)) f.left--;
    return;
  }
  const r = Hero.heroOf(g);
  if (!r) return;
  if (yearStart(g.cal, g.clock.day)) f.left--;
  // 流れる間も、その時の仕事の技は少しずつ育つ（§26 E）。
  const main = JOB_SKILL[r.job];
  if (main) practice(g, r, main, 150);
  // 自分の集落が落ちた（自分しか残っていない）：逃げ延びた一人として、近くの集落へ。
  const s = g.settlement(r.sid);
  if (s && !s.fallen && g.rOf(s).filter((o) => o.id !== r.id).length === 0) flee(g, r, s, f);
  if (f.stop) return;
  // 老いの最期：最期の日が来たら（residents.lastDays が決める）止めて、最期の一日を自分で迎える。
  if (g.life.lastDay === g.clock.day) { f.stop = { kind: 'oldage', text: `${r.name}の体は、もう長くはもたない。今日が最期の一日になるだろう。` }; return; }
  // 年齢の問い。
  const pending = MILESTONE_AGES.find((a) => r.age >= a && !(r.answers ?? []).some((x) => x.age === a) && a > f.snap.age - 0.01);
  if (pending != null) { f.stop = { kind: 'milestone', age: pending, text: `${r.name}は${pending}歳になった。` }; return; }
  // 子の誕生。
  const baby = r.children.map((id) => g.resident(id)).find((c) => c && c.alive && (c.bornDay ?? -1e9) > f.startDay && !f.snap.family.has(c.id));
  if (baby) { f.stop = { kind: 'birth', rid: baby.id, text: `子が生まれた。名は${baby.name}。` }; return; }
  // 誓いの機会：自分の集落の騎士がいなくなり、聖堂に空きがある（§26 D・§29）。
  const riteKey = s ? `${s.id}:${s.knightGoneDay ?? 0}` : '';
  if (!isKnight(r) && s && !s.fallen && oathRoom(g, s) && !swearerBlocker(g, r) && !(g.life.riteSeen ?? []).includes(riteKey)) {
    g.life.riteSeen = [...(g.life.riteSeen ?? []), riteKey];
    f.stop = { kind: 'rite', text: `${s.name}の聖堂に、仕える騎士の空きがある。誓いを立てれば、騎士としてこの集落を守れる。` };
    return;
  }
  // 結婚の申し出。
  const prop = proposal(g, r);
  if (prop) { g.life.proposalDay = g.clock.day; f.stop = { kind: 'proposal', rid: prop.id, text: `${prop.name}（${Math.floor(prop.age)}歳）が、連れ合いにと申し出てきた。` }; return; }
}


function flee(g: Game, r: Resident, s: Settlement, f: FlowState): void {
  // 聖都には身を寄せない（主人公はまだ聖都に住まない。設計書 §13・§56）。
  const to = nearestSettlement(g, s.x, s.y, (o) => !o.fallen && !o.holy && o !== s);
  g.note(r, `${s.name}が落ちる最後の夜に逃げ延びた。`);
  Hero.mark(g, 'fled');
  if (to) {
    r.sid = to.id;
    r.homeId = null;
    g.residentsChanged();
    Residents.assignHomes(g, to);
    Hero.unshelter(g);
    const ch = chapelOf(g, to);
    g.body.x = ch?.doorX ?? to.x;
    g.body.y = (ch?.doorY ?? to.y) + 8;
    g.homeSid = to.id;
    const place = Hero.restPlace(g) ?? (ch ? { id: ch.id } : undefined);
    if (place) Hero.shelter(g, place.id);
    g.note(r, `${to.name}に身を寄せた。`);
  }
  f.lines.push({ day: g.clock.day, text: `${s.name}は落ちた。${r.name}は逃げ延び、${to ? to.name + 'に身を寄せた' : '野をさまよった'}。` });
  g.checkFall(s);
}

/** 結婚の申し出：同じ集落の、連れ合いのいない年の近い大人から（三年に一度ほど。一年は二十日なので六十日に一度ほど。§33 の 35）。§26 B。 */
export function proposal(g: Game, r: Resident): Resident | undefined {
  if (isKnight(r) || r.vow || r.spouseId != null || r.age < 17 || r.greyDay != null || r.sid < 0) return undefined;
  // 三年（年齢）に一度ほど。断った後も、しばらくは来ない。
  if (g.clock.day < (g.life.proposalDay ?? -99) + 3 * yearDays(g)) return undefined;
  const rng = new Rng((g.world.seed ^ r.id * 40503) + g.clock.day * 31);
  if (!rng.chance(1 / (3 * yearDays(g)))) return undefined;
  const s = g.settlement(r.sid);
  if (!s) return undefined;
  // 墓守は避けられる（申し出が来にくい）。
  if (r.job === 'gravekeeper' && rng.chance(0.5)) return undefined;
  const pool = g.rOf(s).filter((o) => o !== r && o.sex !== r.sex && o.spouseId == null && o.age >= 17 && o.greyDay == null && Math.abs(o.age - r.age) < 12 && !isKnight(o) && !r.parents.includes(o.id) && !o.parents.some((p) => p != null && r.parents.includes(p)));
  return pool.length ? pool[rng.int(0, pool.length - 1)] : undefined;
}

function finish(g: Game, f: FlowState): void {
  f.done = true;
  if (f.between) {
    if (!g.night && g.clock.t < 25) g.clock.t = 25;
    return;
  }
  const r = Hero.heroOf(g);
  if (!f.stop && r) {
    // 止まらずに流し終えた：昼の初めで戻る。
  }
  Hero.unshelter(g);
  // 戻ったら、少し昼を進めた所から（夜明けの闇を抜ける）。
  if (!g.night && g.clock.t < 25) g.clock.t = 25;
}

/** 流し終えた（または止まった）後の「◯年後……」のまとめ。 */
export function summary(g: Game, f: FlowState): { title: string; lines: string[] } {
  const r = Hero.heroOf(g);
  const s0 = f.snap;
  const lines: string[] = [];
  if (!r) return { title: '', lines };
  const days = g.clock.day - s0.day;
  // 年は、年が変わった回数で数える（長い冬の世界でも、年齢と同じ数になる。§27）。
  const years = Math.max(0, eraOf(g.cal, g.clock.day) - eraOf(g.cal, s0.day));
  const yText = years >= 1 ? `${years}年` : `${days}日`;
  lines.push(`${yText}が過ぎた。いまは${calendarText(g.cal, g.clock.day).replace('・', '、')}。世界の${g.clock.day}日目。${r.name}は${Math.floor(r.age)}歳になった。`);
  // 家族。
  const now = familyOf(g, r);
  for (const [id, was] of s0.family) {
    const o = g.resident(id);
    if (was.alive && o && !o.alive) lines.push(`${was.rel}の${was.name}が死んだ。${o.deathCause ?? ''}。（${o.deathDay}日目）`);
  }
  for (const o of now) {
    if (s0.family.has(o.id)) continue;
    if (o.id === r.spouseId) lines.push(`${o.name}と結ばれた。`);
    else if ((o.bornDay ?? -1e9) > s0.day) lines.push(`${r.children.includes(o.id) ? '子' : '孫'}の${o.name}が生まれた。${o.alive ? '' : `だが、${o.deathCause ?? '幼くして'}死んだ。`}`);
  }
  for (const id of r.children) {
    const c = g.resident(id);
    if (c?.alive && c.age >= 15 && s0.age - (r.age - c.age) < 15 && (r.age - c.age) >= 0 && c.age - (r.age - s0.age) < 15) lines.push(`${c.name}が大人になった。`);
  }
  // 集落。
  const s = g.settlement(r.sid);
  if (s && s.id !== s0.sid) lines.push(`いまは${s.name}で暮らしている。`);
  if (s && !s.fallen) {
    const pop = g.rOf(s).length;
    const t = tier(g, s);
    // 段階の名前は文の中の言葉として使う（§32）。
    const grew = s0.sid === s.id && s0.stage >= 0 && t.index > s0.stage ? `。${stageName(s.kind, s0.stage)}だった${s.name}が、${t.name}になった` : '';
    lines.push(`${s.name}：住民 ${s0.sid === s.id ? `${s0.pop}人 → ` : ''}${pop}人${grew}。`);
    const added: string[] = [];
    for (const b of g.bOf(s)) {
      if (b.progress < 1 || !isStanding(b) || b.type === 'palisade' || b.type === 'stonewall') continue;
      const n = g.bOf(s).filter((o) => o.type === b.type && o.progress >= 1 && isStanding(o)).length;
      if (n > (s0.sid === s.id ? s0.buildings.get(b.type) ?? 0 : n) && !added.includes(BUILD_DEFS[b.type].name)) added.push(BUILD_DEFS[b.type].name);
    }
    if (added.length) lines.push(`新しく建った物：${added.join('、')}。`);
  }
  // 技。
  const grew = SKILLS.filter((id) => skill(r, id) - (s0.skills[id] ?? 0) >= 3).map((id) => `${SKILL_NAMES[id]} ${Math.floor(s0.skills[id] ?? 0)}→${Math.floor(skill(r, id))}`);
  if (grew.length) lines.push(`技：${grew.join('・')}`);
  // 世界。
  const fell = g.settlements.filter((o) => o.fallen && s0.settlements.get(o.id) && !s0.settlements.get(o.id)!.fallen).map((o) => o.name);
  const born = g.settlements.filter((o) => !s0.settlements.has(o.id) && !o.fallen).map((o) => o.name);
  const pur = g.world.sites.filter((o) => o.purified && !s0.purified.has(o.id)).map((o) => o.name);
  if (fell.length) lines.push(`落ちた集落：${fell.join('、')}。`);
  if (born.length) lines.push(`新しく開かれた集落：${born.join('、')}。`);
  if (pur.length) lines.push(`鎮まった地：${pur.join('、')}。`);
  return { title: f.stop ? `${yText}後……（${stopTitle(f.stop.kind)}）` : `${yText}後……`, lines };
}

/**
 * 人生と人生の間に流れた時の結び（§33 の 7・20）：「◯年後……」と、亡くなった人の家族の消息・集落・世界。
 * 幼くてまだ続ける人に選べない子の消息も、ここで伝える（次の人生の中で出会うことがある）。
 */
export function betweenSummary(g: Game, f: FlowState): InterludeResult {
  const dead = g.resident(g.lifeOver?.rid ?? null);
  const s0 = f.snap;
  const years = Math.max(0, eraOf(g.cal, g.clock.day) - eraOf(g.cal, s0.day));
  const yText = years >= 1 ? `${years}年` : `${g.clock.day - s0.day}日`;
  const lines: string[] = [];
  if (!dead) return { title: `${yText}後……`, lines };
  lines.push(`${dead.name}の死から、${yText}が過ぎた。いまは${calendarText(g.cal, g.clock.day).replace('・', '、')}。`);
  // 家族の消息。
  for (const [id, was] of s0.family) {
    const o = g.resident(id);
    if (!o || !was.alive) continue;
    const who = `${was.rel}の${was.name}`;
    if (!o.alive) { lines.push(`${who}が死んだ。${o.deathCause ? `${o.deathCause}。` : ''}`); continue; }
    const sp = o.spouseId != null && o.spouseId !== was.spouse ? g.resident(o.spouseId) : undefined;
    if (sp && o.spouseId !== dead.id) lines.push(`${who}が、${sp.name}と結ばれた。`);
    if (was.age < 15 && o.age >= 15) lines.push(`${who}が大人になった。${Math.floor(o.age)}歳。`);
    else if (o.age < 15) lines.push(`${who}は${Math.floor(o.age)}歳になった。${o.sid >= 0 ? `${g.settlement(o.sid)?.name ?? ''}で暮らしている。` : ''}`);
    if (o.sid !== was.sid && o.sid >= 0 && o.age >= 15 && g.settlement(o.sid)) lines.push(`${who}は、${g.settlement(o.sid)!.name}へ移った。`);
  }
  // 新しく生まれた孫。
  for (const id of dead.children) {
    for (const gc of g.resident(id)?.children ?? []) {
      const o = g.resident(gc);
      if (!o || s0.family.has(o.id) || (o.bornDay ?? -1e9) <= s0.day) continue;
      lines.push(`孫の${o.name}が生まれた。${o.alive ? '' : `だが、${o.deathCause ?? '幼くして'}死んだ。`}`);
    }
  }
  // 亡くなった人の集落。
  const home = g.settlement(s0.sid);
  if (home) {
    if (home.fallen && s0.stage >= 0) lines.push(`${home.name}は落ちた。`);
    else if (!home.fallen) lines.push(`${home.name}：住民 ${s0.pop}人 → ${g.rOf(home).length}人。`);
  }
  // 世界。
  // 同じ名の場所がいくつもある（開かれてすぐ落ちた集落の跡など）時は、一度だけ並べる。
  const uniq = (xs: string[]): string[] => [...new Set(xs)];
  const fell = uniq(g.settlements.filter((o) => o.id !== s0.sid && o.fallen && s0.settlements.get(o.id) && !s0.settlements.get(o.id)!.fallen).map((o) => o.name));
  const born = uniq(g.settlements.filter((o) => !s0.settlements.has(o.id) && !o.fallen).map((o) => o.name));
  const pur = uniq(g.world.sites.filter((o) => o.purified && !s0.purified.has(o.id)).map((o) => o.name));
  if (fell.length) lines.push(`落ちた集落：${fell.join('、')}。`);
  if (born.length) lines.push(`新しく開かれた集落：${born.join('、')}。`);
  if (pur.length) lines.push(`鎮まった地：${pur.join('、')}。`);
  return { title: `${yText}後……`, lines };
}

/** 人生と人生の間の流れを終える：結びを保存に残し、流れを閉じる。 */
export function endBetween(g: Game): InterludeResult | null {
  const f = g.flowing;
  if (!f?.between || !f.done) return null;
  const res = betweenSummary(g, f);
  g.life.interlude = { years: f.years, done: res };
  g.flowing = null;
  return res;
}

export function stopTitle(k: StopKind): string {
  return { milestone: '節目', birth: '子の誕生', proposal: '結婚の申し出', rite: '聖堂', oldage: '最期の日', infected: '感染' }[k];
}

/** 結ばれる（結婚の申し出を受けた・話して申し込んだ）。 */
export function marry(g: Game, r: Resident, o: Resident): void {
  r.spouseId = o.id;
  o.spouseId = r.id;
  g.note(r, `${o.name}と結ばれた。`);
  g.note(o, `${r.name}と結ばれた。`);
  const s = g.settlement(r.sid);
  g.report(s, `${r.name}と${o.name}が、聖堂で夫婦の誓いを立てた。`, 'good', true);
  if (s) Residents.assignHomes(g, s);
}

// ---- 結婚・務め・話す（§26 B・E） ----

/** 連れ合いに申し込めるか。 */
export function canPropose(_g: Game, r: Resident, o: Resident): boolean {
  if (isKnight(r) || isKnight(o) || r.vow || o.vow || r.spouseId != null || o.spouseId != null) return false;
  if (r.age < 17 || o.age < 17 || r.sex === o.sex || Math.abs(r.age - o.age) >= 15) return false;
  if (r.sid !== o.sid || o.trip || !o.alive) return false;
  if (r.parents.includes(o.id) || o.parents.includes(r.id)) return false;
  if (r.parents.some((p) => p != null && o.parents.includes(p))) return false;
  return true;
}

/** 申し込みを受けてもらえる見込み。「話す」が 30・60 に届くと一段ずつ上がる（技の段。skills.ts の SKILL_UNLOCKS）。怖がられている時・墓守は下がる。 */
export function acceptChance(g: Game, r: Resident): number {
  const talk = skill(r, 'talk');
  let p = 0.4 + (talk >= 60 ? 0.3 : talk >= 30 ? 0.15 : 0);
  if ((r.stigmaUntil ?? 0) > g.clock.day) p -= 0.2;
  if (r.job === 'gravekeeper') p -= 0.15;
  return p;
}

/** 申し込む。「話す」が高いほど受けてもらいやすい。怖がられている時・墓守は受けてもらいにくい。 */
export function propose(g: Game, r: Resident, o: Resident): string {
  const key = `ask${o.id}`;
  if ((r.deedsOf?.[key] ?? -99) > g.clock.day - 2) return `${o.name}は、まだ返事を考えている。`;
  if (!r.deedsOf) r.deedsOf = {};
  r.deedsOf[key] = g.clock.day;
  const p = acceptChance(g, r);
  practice(g, r, 'talk', 30);
  const rng = new Rng((g.world.seed ^ (r.id * 9176 + o.id * 331)) + g.clock.day);
  if (!rng.chance(Math.max(0.05, p))) {
    g.note(r, `${o.name}に申し込んだが、断られた。`);
    return `${o.name}は、目を伏せて首を振った。`;
  }
  marry(g, r, o);
  return `${o.name}と結ばれた。`;
}

/** 話した（一人に一日一度、「話す」が育つ）。 */
export function talked(g: Game, r: Resident, o: Resident): void {
  const key = `t${o.id}`;
  if (r.deedsOf?.[key] === g.clock.day) return;
  if (!r.deedsOf) r.deedsOf = {};
  r.deedsOf[key] = g.clock.day;
  practice(g, r, 'talk', 12);
}

/** 主人公の務めを変える。 */
export function setHeroJob(g: Game, j: Job): void {
  const r = Hero.heroOf(g);
  if (!r) return;
  r.job = j;
  r.look = { ...r.look, job: j };
  g.note(r, `${JOB_NAMES[j]}の務めを負った。`);
  Hero.refreshBody(g);
}
