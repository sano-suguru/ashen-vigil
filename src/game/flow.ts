// 時が流れる（設計書 §26 D）。人生の節目に、穏やかな時に家か聖堂で「数年が過ぎる」を選ぶ。
//   - 流れる間は、どの集落も数字で進める（詳しさの切り替えで、すべてを畳む）。主人公は家（騎士なら聖堂）に籠もっている。
//   - 代償：流れる間に起きることに立ち会えない。親の死・集落の陥落・夜襲の被害は止めずに、後でまとめて知る。
//   - 自分の人生の分かれ目（子の誕生・結婚の申し出・年齢の問い・騎士の儀式の機会・老いの最期）では必ず止めて見せる。
//   - 流れる間、主人公は死なない。自分の集落が落ちたら、逃げ延びた一人として近くの集落で戻る。
import type { Game } from './game';
import type { Resident, Settlement, SkillId } from './types';
import type { Job } from '../art/pixels';
import { JOB_NAMES } from './lines';
import { dist } from '../core/math';
import { dayLen, nightLen, seasonStart, calendarText, eraOf, AGE_DAYS } from './time';
import { MILESTONE_AGES } from './milestones';
import { SKILLS, SKILL_NAMES, skill, practice, JOB_SKILL } from './skills';
import { chapelOf, chapelStanding, nearestSettlement } from './settlement';
import { tier } from './village';
import { BUILD_DEFS, isStanding } from './buildings';
import { Rng } from '../core/rng';
import * as Hero from './hero';
import * as Residents from './residents';
import * as Birth from './birth';

/** 流れる間の一コマの長さ（秒）。遠くの集落を数字で進める間隔と同じ。 */
const FLOW_DT = 5;
/** 一度に流せる最長の年数。 */
export const FLOW_MAX = 10;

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
  family: Map<number, { name: string; alive: boolean; rel: string }>;
  sid: number;
  pop: number;
  tier: string;
  buildings: Map<string, number>;
  skills: Record<string, number>;
  settlements: Map<number, { name: string; fallen: boolean }>;
  purified: Set<number>;
}

export interface FlowState {
  /** 流し終えるまでに残っている年（年が変わるたびに一つ減る。§27）。 */
  left: number;
  years: number;
  startDay: number;
  /** 子どものころを流している（新しく生まれた主人公）。答える問いは 5 歳だけ。 */
  childhood?: boolean;
  /** 流れる間に起きたこと（一行ずつ流す）。 */
  lines: { day: number; text: string }[];
  /** 止まった理由（あれば）。 */
  stop: Stop | null;
  done: boolean;
  chronicleAt: number;
  snap: Snap;
}

// ---- 流せるか ----

/** 流せない理由（流せるなら null）。§26 D1。 */
export function blocker(g: Game): string | null {
  const k = g.knight;
  const r = Hero.heroOf(g);
  if (!r || !r.alive || k.dead) return '倒れている。';
  if (g.night) return '夜は流せない。穏やかな昼に、家で。';
  const place = Hero.restPlace(g);
  if (!place) return Hero.sworn(g) ? '縛られた聖堂がない。' : '帰る家がない。';
  if (dist(k.x, k.y, place.x, place.y) > 70) return Hero.sworn(g) ? '縛られた聖堂でなければ流せない。' : '自分の家でなければ流せない。';
  if (k.corpse != null) return '亡骸を担いでいる。';
  if (g.undead.some((u) => u.deadT <= 0 && u.burnT <= 0 && dist(u.x, u.y, k.x, k.y) < 600)) return '近くに死者がいる。';
  if (r.infectedDay != null) return '感染している。';
  if (familyOf(g, r).some((o) => o.alive && o.infectedDay != null)) return '家族が感染している。';
  const s = g.settlement(r.sid);
  if (s && g.corpses.some((c) => c.sid === s.id && !c.bones)) return '弔いを待つ亡骸がある。';
  if (g.clock.day < g.life.flowDay + 2) return `一年を自分で暮らすまでは流せない（${g.life.flowDay + 2}日目から）。`;
  return null;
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

/** 次の節目まで（年）。主人公の年齢の問い、子が大人になる年。最長 10 年。 */
export function yearsToNext(g: Game): number {
  const r = Hero.heroOf(g);
  if (!r) return 1;
  let best = FLOW_MAX;
  for (const a of MILESTONE_AGES) if (a > r.age) { best = Math.min(best, a - Math.floor(r.age)); break; }
  for (const id of r.children) {
    const c = g.resident(id);
    if (c?.alive && c.age < 15) best = Math.min(best, 15 - Math.floor(c.age));
  }
  return Math.max(1, Math.min(FLOW_MAX, best));
}

/** 流せる年数の選択肢（56 歳を過ぎたら 1 年だけ）。 */
export function choices(g: Game): { label: string; years: number }[] {
  const r = Hero.heroOf(g);
  if (r && r.age >= 56 && !r.sworn) return [{ label: '一年が過ぎる', years: 1 }];
  const nx = yearsToNext(g);
  const out = [{ label: '一年が過ぎる', years: 1 }, { label: '三年が過ぎる', years: 3 }, { label: '五年が過ぎる', years: 5 }];
  if (![1, 3, 5].includes(nx)) out.push({ label: `次の節目まで（${nx}年）`, years: nx });
  else out.push({ label: `次の節目まで（${nx}年）`, years: nx });
  return out;
}

// ---- 流す ----

function snap(g: Game, r: Resident): Snap {
  const s = g.settlement(r.sid);
  const family = new Map<number, { name: string; alive: boolean; rel: string }>();
  const relOf = (o: Resident): string => {
    if (r.parents.includes(o.id)) return o.sex === 'm' ? '父' : '母';
    if (o.id === r.spouseId) return o.sex === 'm' ? '夫' : '妻';
    if (r.children.includes(o.id)) return o.sex === 'm' ? '息子' : '娘';
    return '孫';
  };
  for (const o of familyOf(g, r)) family.set(o.id, { name: o.name, alive: o.alive, rel: relOf(o) });
  const buildings = new Map<string, number>();
  if (s) for (const b of g.bOf(s)) if (b.progress >= 1 && isStanding(b) && b.type !== 'palisade' && b.type !== 'stonewall') buildings.set(b.type, (buildings.get(b.type) ?? 0) + 1);
  const skills: Record<string, number> = {};
  for (const id of SKILLS) skills[id] = skill(r, id);
  return {
    day: g.clock.day, age: r.age, family, sid: r.sid, pop: s && !s.fallen ? g.rOf(s).length : 0, tier: s && !s.fallen ? tier(g, s).name : '廃村', buildings, skills,
    settlements: new Map(g.settlements.map((o) => [o.id, { name: o.name, fallen: o.fallen }])),
    purified: new Set(g.world.sites.filter((o) => o.purified).map((o) => o.id)),
  };
}

/** 流し始める。主人公は家（騎士なら聖堂）に籠もる。 */
export function start(g: Game, years: number, childhood = false): FlowState {
  const r = Hero.heroOf(g)!;
  const place = Hero.restPlace(g);
  if (place) Hero.shelter(g, place.id);
  g.flowing = {
    left: Math.max(1, Math.round(years)),
    years, startDay: g.clock.day, childhood, lines: [], stop: null, done: false,
    chronicleAt: g.chronicle.length, snap: snap(g, r),
  };
  g.life.flowDay = g.clock.day;
  g.resting = false;
  g.undead = g.undead.filter((u) => u.leash != null);
  return g.flowing;
}

/** budgetMs のあいだ進める（画面が止まらないように、毎コマ少しずつ）。終わったか止まったら true。 */
export function step(g: Game, budgetMs = 12): boolean {
  const f = g.flowing;
  if (!f || f.done) return true;
  const t0 = performance.now();
  while (performance.now() - t0 < budgetMs) {
    const day = g.clock.day;
    const wasNight = g.night;
    // 夜明けと夕暮れの直前で止まるよう、刻みを合わせる。
    const left = (g.night ? dayLen(day) + nightLen(day) : dayLen(day)) - g.clock.t;
    g.update(Math.max(0.05, Math.min(FLOW_DT, left + 0.01)), null);
    collect(g, f);
    if (g.clock.day !== day) onDawn(g, f);
    else if (!wasNight && g.night) onDusk(g, f);
    if (f.stop || f.left <= 0 || g.fallen) {
      finish(g, f);
      return true;
    }
  }
  return false;
}

/** 止まるまで一気に流す（確かめと道具のため）。 */
export function run(g: Game, years: number, childhood = false): FlowState {
  const f = start(g, years, childhood);
  while (!step(g, 1e9)) { /* 進める */ }
  return f;
}

function collect(g: Game, f: FlowState): void {
  const r = Hero.heroOf(g);
  // 年代記に載ったこと（世界の出来事）と、家族の出来事を拾う。
  for (let i = f.chronicleAt; i < g.chronicle.length; i++) {
    const e = g.chronicle[i];
    f.lines.push({ day: e.day, text: e.text });
  }
  f.chronicleAt = g.chronicle.length;
  if (f.lines.length > 400) f.lines.splice(0, f.lines.length - 400);
  void r;
}

function onDusk(g: Game, f: FlowState): void {
  void g; void f;
}

function onDawn(g: Game, f: FlowState): void {
  const r = Hero.heroOf(g);
  if (!r) return;
  if (seasonStart(g.clock.day)) f.left--;
  // 流れる間も、その時の仕事の技は少しずつ育つ（§26 E）。
  const main = r.age < 15 ? childSkill(g, r) : JOB_SKILL[r.job];
  if (main) practice(g, r, main, 150);
  // 自分の集落が落ちた（自分しか残っていない）：逃げ延びた一人として、近くの集落へ。
  const s = g.settlement(r.sid);
  if (!Hero.sworn(g) && s && !s.fallen && g.rOf(s).filter((o) => o.id !== r.id).length === 0) flee(g, r, s, f);
  if (Hero.sworn(g) && g.home.fallen && !f.stop) {
    f.stop = { kind: 'rite', text: `${g.home.name}は落ち、縛られた聖堂は崩れた。次に倒れる前に、別の聖堂で儀式を行わねばならない。` };
  }
  if (f.stop) return;
  // 老いの最期：老衰の見込みが来たら（residents.ageUp が最期の日を決める）止めて、最期の一日を自分で迎える。
  if (g.life.lastDay === g.clock.day) { f.stop = { kind: 'oldage', text: `${r.name}の体は、もう長くはもたない。今日が最期の一日になるだろう。` }; return; }
  // 年齢の問い。
  const pending = MILESTONE_AGES.find((a) => r.age >= a && !(r.answers ?? []).some((x) => x.age === a) && (!f.childhood || a === 5) && a > f.snap.age - 0.01);
  if (pending != null) { f.stop = { kind: 'milestone', age: pending, text: `${r.name}は${pending}歳になった。` }; return; }
  if (f.childhood) return;
  // 子の誕生。
  const baby = r.children.map((id) => g.resident(id)).find((c) => c && c.alive && (c.bornDay ?? -1e9) > f.startDay && !f.snap.family.has(c.id));
  if (baby) { f.stop = { kind: 'birth', rid: baby.id, text: `子が生まれた。名は${baby.name}。` }; return; }
  // 騎士の儀式の機会：自分の集落の騎士がいなくなった（§26 D）。
  const riteKey = s ? `${s.id}:${s.knightGoneDay ?? 0}` : '';
  if (!Hero.sworn(g) && r.age >= 15 && s && !s.fallen && chapelStanding(g, s) && !knightOf(g, s) && !(g.life.riteSeen ?? []).includes(riteKey)) {
    g.life.riteSeen = [...(g.life.riteSeen ?? []), riteKey];
    f.stop = { kind: 'rite', text: `${s.name}の聖堂に、縛られた騎士がいなくなった。儀式を行えば、その聖堂に縛られる騎士になれる。` };
    return;
  }
  // 結婚の申し出（年に一度ほど）。
  const prop = proposal(g, r);
  if (prop) { g.life.proposalDay = g.clock.day; f.stop = { kind: 'proposal', rid: prop.id, text: `${prop.name}（${Math.floor(prop.age)}歳）が、連れ合いにと申し出てきた。` }; return; }
}

function knightOf(g: Game, s: Settlement): boolean {
  const n = g.npc(s.knightId);
  return !!n && !n.gone;
}

function childSkill(g: Game, r: Resident): SkillId | undefined {
  const p = r.parents.map((id) => (id == null ? undefined : g.resident(id))).find((o) => o?.alive);
  return p ? JOB_SKILL[p.job] : undefined;
}

function flee(g: Game, r: Resident, s: Settlement, f: FlowState): void {
  const to = nearestSettlement(g, s.x, s.y, (o) => !o.fallen && o !== s);
  g.note(r, `${s.name}が落ちる最後の夜に逃げ延びた。`);
  Hero.mark(g, 'fled');
  if (to) {
    r.sid = to.id;
    r.homeId = null;
    g.residentsChanged();
    Residents.assignHomes(g, to);
    Hero.unshelter(g);
    const ch = chapelOf(g, to);
    g.knight.x = ch?.doorX ?? to.x;
    g.knight.y = (ch?.doorY ?? to.y) + 8;
    g.boundSid = to.id;
    const place = Hero.restPlace(g) ?? (ch ? { id: ch.id } : undefined);
    if (place) Hero.shelter(g, place.id);
    g.note(r, `${to.name}に身を寄せた。`);
  }
  f.lines.push({ day: g.clock.day, text: `${s.name}は落ちた。${r.name}は逃げ延び、${to ? to.name + 'に身を寄せた' : '野をさまよった'}。` });
  g.checkFall(s);
}

/** 結婚の申し出：同じ集落の、連れ合いのいない年の近い大人から（年に一度ほど）。§26 B。 */
export function proposal(g: Game, r: Resident): Resident | undefined {
  if (r.sworn || r.vow || r.spouseId != null || r.age < 17 || r.age > 50 || r.sid < 0) return undefined;
  // 三年（年齢）に一度ほど。断った後も、しばらくは来ない。
  if (g.clock.day < (g.life.proposalDay ?? -99) + 3 * yearDays(g)) return undefined;
  const rng = new Rng((g.world.seed ^ r.id * 40503) + g.clock.day * 31);
  if (!rng.chance(1 / (3 * yearDays(g)))) return undefined;
  const s = g.settlement(r.sid);
  if (!s) return undefined;
  // 墓守は避けられる（申し出が来にくい）。
  if (r.job === 'gravekeeper' && rng.chance(0.5)) return undefined;
  const pool = g.rOf(s).filter((o) => o !== r && o.sex !== r.sex && o.spouseId == null && o.age >= 17 && Math.abs(o.age - r.age) < 12 && !o.sworn && !r.parents.includes(o.id) && !o.parents.some((p) => p != null && r.parents.includes(p)));
  return pool.length ? pool[rng.int(0, pool.length - 1)] : undefined;
}

function finish(g: Game, f: FlowState): void {
  f.done = true;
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
  const years = Math.max(0, eraOf(g.clock.day) - eraOf(s0.day));
  const yText = years >= 1 ? `${years}年` : `${days}日`;
  lines.push(`${yText}が過ぎた。いまは${calendarText(g.clock.day).replace('・', '、')}。世界の${g.clock.day}日目。${r.name}は${Math.floor(r.age)}歳になった。`);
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
    const t = tier(g, s).name;
    lines.push(`${s.name}：住民 ${s0.sid === s.id ? `${s0.pop}人 → ` : ''}${pop}人${t !== s0.tier && s0.sid === s.id ? `。「${t}」になった` : ''}。`);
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

export function stopTitle(k: StopKind): string {
  return { milestone: '節目', birth: '子の誕生', proposal: '結婚の申し出', rite: '聖堂', oldage: '最期の日', infected: '感染' }[k];
}

// ---- 新しく生まれる誰か（§26 C ④） ----

/** いまの世界で、生まれのくじを引いて赤子として生まれる。幼いころは、時が流れる（画面が流す）。 */
export function newborn(g: Game, force?: Exclude<import('./types').BirthKind, 'legacy'>): Resident {
  const dead = g.resident(g.lifeOver?.rid ?? null);
  const rng = new Rng((g.world.seed ^ 0x2f6e2b1) + g.clock.day * 7 + (dead?.id ?? 0));
  let kind = force ?? Birth.draw(g, rng, false);
  // 生まれつき縛られた者は、生まれてすぐ騎士として立つ（15 歳の姿で）。
  const r = Birth.realize(g, kind, kind === 'bound' ? 15 : 0, rng);
  if (dead && dead.kit && dead.kit.relics.length) {
    // 他人には形見は渡らない：祭壇の跡に返る……のではなく、亡骸と共に葬られる。
  }
  Hero.possess(g, r);
  g.lifeOver = null;
  g.life.lives.push(r.id);
  g.life.since = g.clock.day;
  g.life.lastDay = undefined;
  Birth.pickPeers(g, r);
  g.addLog(`${g.settlement(r.sid)?.name ?? ''}で、${r.name}が生まれた。`, 'good', true);
  kind = r.birth as typeof kind;
  void kind;
  return r;
}

/** 赤子の主人公の幼いころを流す（10 歳まで。5 歳で問いに止まる）。 */
export function startChildhood(g: Game): FlowState | null {
  const r = Hero.heroOf(g);
  if (!r || r.age >= 10) return null;
  const years = 10 - Math.floor(r.age);
  return start(g, years, true);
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
  if (r.sworn || o.sworn || r.vow || o.vow || r.spouseId != null || o.spouseId != null) return false;
  if (r.age < 17 || o.age < 17 || r.sex === o.sex || Math.abs(r.age - o.age) >= 15) return false;
  if (r.sid !== o.sid || o.trip || !o.alive) return false;
  if (r.parents.includes(o.id) || o.parents.includes(r.id)) return false;
  if (r.parents.some((p) => p != null && o.parents.includes(p))) return false;
  return true;
}

/** 申し込む。「話す」が高いほど受けてもらいやすい。怖がられている時・墓守は受けてもらいにくい。 */
export function propose(g: Game, r: Resident, o: Resident): string {
  const key = `ask${o.id}`;
  if ((r.deedsOf?.[key] ?? -99) > g.clock.day - 2) return `${o.name}は、まだ返事を考えている。`;
  if (!r.deedsOf) r.deedsOf = {};
  r.deedsOf[key] = g.clock.day;
  let p = 0.35 + skill(r, 'talk') / 200;
  if ((r.stigmaUntil ?? 0) > g.clock.day) p -= 0.2;
  if (r.job === 'gravekeeper') p -= 0.15;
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
