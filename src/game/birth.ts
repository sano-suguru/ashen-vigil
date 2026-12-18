// 生まれ（設計書 §26 A）。新しく始めるたびに、世界のどこかの集落の誰かとして生まれる。誰になるかは、候補（candidates.ts）からプレイヤーが選ぶ。
//   - ここは、生まれの型（農夫の子・孤児など）の人を世界に置く所。親・集落は、その世界にいる人と集落から選ぶ
//     （いなければ、その集落の暮らしに加える。架空の物語だけで終わらせない）。
//   - 年齢はランダムに決まる（15〜40 歳。最初の一生は 18〜25 歳。設計書 §33 の 21）。子どもとして遊ぶ人生はない。
//   - 新しい世界の最初の一生は「始まる前の歴史」の中で生まれ、その年齢で世界の一日目を迎える（幼いころは物語として見せる）。
//   - 死んだ後に「生まれを選ぶ誰か」を選ぶと、いまの世界のどこかの集落の誰かの候補が出る。
import * as Miasma from './miasma';
import type { Game, GameOpts } from './game';
import type { Resident, Settlement, BirthKind } from './types';
import type { Job } from '../art/kinds';
import { Rng } from '../core/rng';
import { JOB_NAMES, MALE_NAMES, FEMALE_NAMES } from './lines';
import * as Kin from './kin';
import { chapelOf } from './settlement';
import { kanjiNum, causeShort, townLabel } from '../world/history';
import { BIOME_NAMES, B_SWAMP, B_HIGH, B_ASH, B_BATTLE, B_FOREST } from '../world/terrain';
import { KIND_NAMES } from '../world/names';
import * as Npc from './npc';
import * as Hero from './hero';
import * as Residents from './residents';
import * as Skills from './skills';
import * as Funeral from './funeral';
import * as Lore from './lore';
import { AGE_DAYS, eraOf, eraText, seasonName } from './time';
import { OLD_AGE_MIN } from './constants';
import * as Events from './events';
import * as Calendar from './calendar';
import * as Oath from './oath';
import * as Cands from './candidates';
import * as Life from './life';
import type { Candidate } from './candidates';

export type Rarity = 'common' | 'uncommon' | 'rare';

export interface BirthDef {
  name: string;
  rarity: Rarity;
  /** 始まりの難しさ（生まれの画面に一言）。 */
  hard: '穏やか' | 'ふつう' | '厳しい' | '楽';
  /** 一行の説明。 */
  desc: string;
}

export const BIRTHS: Record<Exclude<BirthKind, 'legacy'>, BirthDef> = {
  farmer: { name: '農夫の子', rarity: 'common', hard: '穏やか', desc: '土の匂いのする家に、両親とともに。' },
  hunter: { name: '狩人の子', rarity: 'common', hard: '穏やか', desc: '弓の弦の音を子守唄に。' },
  gatherer: { name: '採集人の子', rarity: 'common', hard: '穏やか', desc: '薪と石を運ぶ親の背を見て。' },
  carpenter: { name: '大工の子', rarity: 'common', hard: '穏やか', desc: '槌の音の絶えない家に。' },
  priest: { name: '司祭の子', rarity: 'uncommon', hard: 'ふつう', desc: '鐘と祈りのそばで。皆から一目置かれる。' },
  apprentice: { name: '鍛冶屋の徒弟', rarity: 'uncommon', hard: 'ふつう', desc: '親を亡くし、鍛冶屋に預けられた。' },
  pioneer: { name: '開拓者の子', rarity: 'uncommon', hard: '厳しい', desc: 'まだ柵もない野営地に。' },
  orphan: { name: '落ちた町の孤児', rarity: 'uncommon', hard: '厳しい', desc: '親はいない。ひとりで門を叩いた。' },
  infected: { name: '感染者の子', rarity: 'uncommon', hard: '厳しい', desc: '親が噛まれた。周りの目が冷たい。' },
  foundling: { name: '修道院の捨て子', rarity: 'uncommon', hard: 'ふつう', desc: '聖堂の戸口に置かれていた。司祭に育てられた。' },
  scion: { name: '名のある騎士の末裔', rarity: 'rare', hard: 'ふつう', desc: '歴史に名を残した騎士の血を引く。' },
};

/** 始まりに選べる生まれ（開発の ?birth= とツールの --birth=）：乱数で引く生まれのどれか・既定の騎士・ランダム（lottery）。 */
export type StartBirth = Exclude<NonNullable<GameOpts['birth']>, 'legacy'>;
export const START_BIRTHS: readonly StartBirth[] = [...(Object.keys(BIRTHS) as (keyof typeof BIRTHS)[]), 'knight', 'lottery'];

/** 始まりに選べる生まれか（知らない生まれを通すと、名前の無い生まれの主人公ができる）。 */
export function isStartBirth(k: string): k is StartBirth {
  return (START_BIRTHS as readonly string[]).includes(k);
}

/** 出やすさ（§26 A）：よくある 6・たまに 3・まれ 1。 */
function weightOf(k: Exclude<BirthKind, 'legacy'>): number {
  return BIRTHS[k].rarity === 'common' ? 6 : BIRTHS[k].rarity === 'uncommon' ? 3 : 1;
}

/** 生きている親や育ての親がそばにいて初めて成り立つ生まれ。若い年齢（15〜19 歳）だけで引く。 */
const YOUNG: BirthKind[] = ['priest', 'pioneer', 'infected', 'foundling'];

/**
 * ランダムに決める年齢（設計書 §33 の 21）。一様にせず、15〜24 歳 45%・25〜34 歳 35%・35〜40 歳 20%。
 * 最初の一生（初めて遊ぶプレイヤー）は 18〜25 歳。親がそばにいて成り立つ生まれは 15〜19 歳。
 */
export function drawAge(rng: Rng, first: boolean, kind: BirthKind): number {
  if (YOUNG.includes(kind)) return rng.int(15, 19);
  if (first) return rng.int(18, 25);
  const x = rng.next();
  return x < 0.45 ? rng.int(15, 24) : x < 0.8 ? rng.int(25, 34) : rng.int(35, 40);
}

/** 親が生きていられる年の上限（老いが来る頃。これより上の親は、もう亡くなっている）。 */
const PARENT_ALIVE_MAX = OLD_AGE_MIN + 1;

/** 最初の一生で引ける、穏やかな生まれ（よくある・両親がそろう）。 */
export const GENTLE: BirthKind[] = ['farmer', 'hunter', 'gatherer', 'carpenter'];

const PARENT_JOB: Partial<Record<BirthKind, Job>> = { farmer: 'farmer', hunter: 'hunter', gatherer: 'gatherer', carpenter: 'carpenter', priest: 'priest' };

/** いまの世界で引ける生まれ。 */
export function available(g: Game, k: Exclude<BirthKind, 'legacy'>): boolean {
  const live = g.settlements.filter((s) => !s.fallen && !s.holy);
  if (!live.length) return false;
  if (k === 'foundling') return live.some((s) => s.kind === 'abbey' && priestOf(g, s));
  if (k === 'pioneer') return live.some((s) => isCamp(g, s));
  if (k === 'priest') return live.some((s) => priestOf(g, s));
  if (k === 'scion') return g.world.history.knights.length > 0;
  return true;
}

/** 生まれを乱数で引く。 */
export function draw(g: Game, rng: Rng, first: boolean): Exclude<BirthKind, 'legacy'> {
  const kinds = (Object.keys(BIRTHS) as Exclude<BirthKind, 'legacy'>[]).filter((k) => (first ? GENTLE.includes(k) : true) && available(g, k));
  let total = 0;
  for (const k of kinds) total += weightOf(k);
  let x = rng.next() * total;
  for (const k of kinds) {
    x -= weightOf(k);
    if (x <= 0) return k;
  }
  return kinds[kinds.length - 1] ?? 'farmer';
}

function priestOf(g: Game, s: Settlement): Resident | undefined {
  return g.rOf(s).find((r) => r.job === 'priest' && r.age >= 15);
}

/** 野営地（柵も家も少ない）。 */
function isCamp(g: Game, s: Settlement): boolean {
  return g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1).length <= 1 && !g.bOf(s).some((b) => b.type === 'palisade' && b.progress >= 1);
}

/** 一年のふつうの日数（§27）。 */
function yearDays(_g: Game): number {
  return AGE_DAYS;
}

// ---- 人を用意する ----

/** 始まる前の歴史で亡くなった人（亡骸は残らない。家系にだけ載る）。 */
function ghost(g: Game, sex: 'm' | 'f', age: number, job: Job, yearsAgo: number, cause: string, near: Settlement): Resident {
  const r = g.makeResident(-1, sex, age, job, 'founder', near.x, near.y);
  r.alive = false;
  r.hp = 0;
  r.deathDay = g.clock.day - Math.round(yearsAgo * yearDays(g));
  r.deathCause = cause;
  r.rest = 'burned';
  r.bornDay = r.deathDay - age * yearDays(g);
  g.residentsChanged();
  return r;
}

function marry(g: Game, a: Resident, b: Resident): void {
  a.spouseId = b.id;
  b.spouseId = a.id;
  g.note(a, `${b.name}と夫婦である。`);
  g.note(b, `${a.name}と夫婦である。`);
}

/** 集落に新しく大人を加える（親としてその集落に暮らしていた人）。 */
function addAdult(g: Game, s: Settlement, sex: 'm' | 'f', job: Job, age: number): Resident {
  const ch = chapelOf(g, s);
  const r = g.makeResident(s.id, sex, age, job, 'founder', (ch?.doorX ?? s.x) + g.rng.range(-40, 40), (ch?.doorY ?? s.y) + 40 + g.rng.range(-10, 20));
  g.note(r, `${s.name}で暮らしてきた。`);
  return r;
}

/** 生まれる前に亡くなった人の死に方。 */
export type PastCause = '疫病で死んだ' | '夜の襲撃で死んだ' | '冬を越せずに死んだ' | '噛まれて死んだ' | '産褥で死んだ';

/**
 * 生まれる前に亡くなった人の死に方を、その集落の土地と歴史から選ぶ（§15 の 5：別々に引かず、一つの歴史から）。
 * 沼は疫病、高地は冬、灰の荒野と古戦場は夜の襲撃、森は噛まれることが多い。近くの町が落ちた訳（疫病・死者の群れと火・飢え）も同じ死に方を増やす。
 * その頃にその集落で本当に死んだ人がいれば、その死に方をいちばん重く見る（同じ冬・同じ疫病で亡くなった、と読めるように）。
 * pool は、その人に起こりうる死に方（産褥は連れ合いだけなど）。
 */
export function pastCause(g: Game, s: Settlement, yearsAgo: number, rng: Rng, pool: readonly PastCause[]): PastCause {
  const w = new Map<PastCause, number>(pool.map((c) => [c, c === '噛まれて死んだ' ? 0.6 : c === '産褥で死んだ' ? 0.5 : 1]));
  const add = (c: PastCause, m: number) => { const v = w.get(c); if (v != null) w.set(c, v * m); };
  if (s.biome === B_SWAMP) add('疫病で死んだ', 2.5);
  else if (s.biome === B_HIGH) add('冬を越せずに死んだ', 2.5);
  else if (s.biome === B_ASH || s.biome === B_BATTLE) add('夜の襲撃で死んだ', 2);
  else if (s.biome === B_FOREST) add('噛まれて死んだ', 2);
  const town = g.world.history.towns.filter((t) => !t.home && Math.hypot(t.x - s.x, t.y - s.y) < 1100).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
  if (town?.cause === 'plague') add('疫病で死んだ', 2);
  else if (town?.cause === 'horde' || town?.cause === 'fire') add('夜の襲撃で死んだ', 2);
  else if (town?.cause === 'famine') add('冬を越せずに死んだ', 2);
  // その頃（前後一年）に、その集落で本当に死んだ人の死に方。
  const day = g.clock.day - yearsAgo * yearDays(g), span = yearDays(g);
  for (const r of g.residents) {
    if (r.alive || r.deathDay == null || Math.abs(r.deathDay - day) > span || (r.sid !== s.id && r.restSid !== s.id) || !r.deathCause) continue;
    const c = r.deathCause;
    // 夜襲・襲われた（屍者に襲われたも）は夜の襲撃、感染（噛まれた傷から）は噛まれて（なければ疫病）、飢えと冬は冬。
    const bit: PastCause = w.has('噛まれて死んだ') ? '噛まれて死んだ' : '疫病で死んだ';
    const k: PastCause | null = /夜襲|襲撃|襲われ|斬|啜|裂|貫/.test(c) ? '夜の襲撃で死んだ' : /感染|噛ま|屍者/.test(c) ? bit : /疫病|病/.test(c) ? '疫病で死んだ' : /飢え|冬|凍/.test(c) ? '冬を越せずに死んだ' : null;
    if (k && w.has(k)) w.set(k, w.get(k)! + 3);
  }
  let t = rng.next() * [...w.values()].reduce((a, b) => a + b, 0);
  for (const [c, v] of w) { t -= v; if (t < 0) return c; }
  return pool[pool.length - 1];
}

/**
 * もう亡くなった両親（大人になった子の親）。亡くなった年と訳は、その親の年から決める
 * （老いの頃を越えていれば老衰、そうでなければ、この世界でよくある死に方）。
 */
function lostParents(g: Game, s: Settlement, job: Job, childAge: number): [Resident, Resident] {
  const gap = g.rng.int(18, 26);
  // 子が 8〜(今の年 - 1) 歳の頃に亡くなった。
  const at = g.rng.int(Math.min(8, childAge - 1), childAge - 1);
  const yearsAgo = childAge - at;
  const age = Math.min(42, at + gap);
  const cause = age >= OLD_AGE_MIN ? '老衰で死んだ' : pastCause(g, s, yearsAgo, g.rng, ['疫病で死んだ', '夜の襲撃で死んだ', '冬を越せずに死んだ', '噛まれて死んだ']);
  const a = ghost(g, g.rng.chance(0.5) ? 'm' : 'f', age, job, yearsAgo, cause, s);
  // もう一人は、少し前か後に。
  const yb = Math.max(0.5, yearsAgo + g.rng.int(-3, 3));
  const ageB = Math.max(18, Math.min(42, age + g.rng.int(-3, 3) - (yb - yearsAgo)));
  const causeB = ageB >= OLD_AGE_MIN ? '老衰で死んだ' : pastCause(g, s, yb, g.rng, ['疫病で死んだ', '夜の襲撃で死んだ', '冬を越せずに死んだ']);
  const b = ghost(g, a.sex === 'm' ? 'f' : 'm', ageB, job === 'farmer' ? 'gatherer' : 'farmer', yb, causeB, s);
  a.spouseId = b.id; b.spouseId = a.id;
  return [a, b];
}

/** その集落の、job の親を一組（いなければ作る）。both なら両親がそろう。親が生きていられない年の子なら、もう亡くなった両親。 */
function parentsIn(g: Game, s: Settlement, job: Job, both: boolean, childAge: number): [Resident, Resident | null] {
  if (childAge + 17 > PARENT_ALIVE_MAX) return lostParents(g, s, job, childAge);
  const fits = (r: Resident) => r.age >= childAge + 17 && r.age <= PARENT_ALIVE_MAX && r.job !== 'knight';
  const adults = g.rOf(s).filter((r) => r.age >= 15);
  // 夫婦で、どちらかが job の人。
  for (const a of adults) {
    if (a.job !== job || !fits(a)) continue;
    const sp = g.resident(a.spouseId);
    if (sp && sp.alive && sp.sid === s.id && fits(sp)) return [a, sp];
  }
  const single = adults.find((a) => a.job === job && fits(a) && a.spouseId == null);
  if (single && both) {
    const sp = addAdult(g, s, single.sex === 'm' ? 'f' : 'm', single.sex === 'm' ? 'gatherer' : 'farmer', Math.min(PARENT_ALIVE_MAX, Math.max(childAge + 17, single.age + g.rng.int(-4, 4))));
    marry(g, single, sp);
    return [single, sp];
  }
  if (single) return [single, null];
  const age = g.rng.int(childAge + 17, Math.max(childAge + 17, Math.min(PARENT_ALIVE_MAX, childAge + 30)));
  const a = addAdult(g, s, g.rng.chance(0.5) ? 'm' : 'f', job, age);
  if (!both) return [a, null];
  const b = addAdult(g, s, a.sex === 'm' ? 'f' : 'm', job === 'farmer' ? 'gatherer' : 'farmer', Math.max(childAge + 17, Math.min(PARENT_ALIVE_MAX, age + g.rng.int(-4, 3))));
  marry(g, a, b);
  return [a, b];
}

/** 子を作る（その家の子として）。 */
function child(g: Game, s: Settlement | null, sex: 'm' | 'f', age: number, parents: (Resident | null)[], x: number, y: number): Resident {
  // 親や兄弟と同じ名にはしない（亡くなった人も含めて）。
  const kin = new Set<string>();
  for (const p of parents) if (p) { kin.add(p.name); for (const c of p.children) { const o = g.resident(c); if (o) kin.add(o.name); } }
  const used = new Set(g.residents.filter((o) => o.alive).map((o) => o.name));
  const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !kin.has(n) && !used.has(n));
  const r = g.makeResident(s ? s.id : -1, sex, age, 'none', 'born', x, y, pool.length ? g.rng.pick(pool) : undefined);
  const [p0, p1] = parents;
  const father = [p0, p1].find((p) => p?.sex === 'm') ?? null;
  const mother = [p0, p1].find((p) => p?.sex === 'f') ?? null;
  r.parents = [father?.id ?? null, mother?.id ?? null];
  for (const p of [father, mother]) if (p) p.children.push(r.id);
  Kin.inherit(father, mother, r);
  r.bornDay = g.clock.day - Math.round(age * yearDays(g));
  if (p0?.homeId != null) r.homeId = p0.homeId;
  const names = [father, mother].filter((p): p is Resident => !!p).map((p) => p.name);
  r.record.push({ day: r.bornDay, age: 0, text: names.length ? `${names.join('と')}の子として生まれた。` : '生まれた。' });
  // 親の見た目を少し受け継ぐ。
  const pl = (father ?? mother)?.look;
  if (pl && g.rng.chance(0.6)) r.look = { ...r.look, hair: pl.hair, skin: (mother ?? father)!.look.skin };
  return r;
}

/** 生まれる集落を選ぶ（落ち着いた集落）。at があれば、その集落（候補を作る時に決めた所。candidates.ts）。 */
function settledPlace(g: Game, rng: Rng, at?: number): Settlement {
  const forced = g.settlement(at);
  if (forced && !forced.fallen && !forced.holy) return forced;
  const live = g.settlements.filter((s) => !s.fallen && !s.holy && !isCamp(g, s));
  const pool = live.length ? live : g.settlements.filter((s) => !s.fallen && !s.holy);
  return pool[rng.int(0, pool.length - 1)];
}

/** 候補を作る時に決めた集落（落ちておらず聖都でなく、生まれの型の条件 ok に合う時だけ）。 */
function plannedPlace(g: Game, sid: number | undefined, ok: (s: Settlement) => boolean): Settlement | undefined {
  const s = g.settlement(sid);
  return s && !s.fallen && !s.holy && ok(s) ? s : undefined;
}

/** 候補を作る時に決めた、生まれる集落と務め（candidates.ts）。生まれで決まる所（司祭の子・開拓者の子・捨て子）は、その条件に合う時だけ使う。 */
export interface BirthAt {
  sid?: number;
  job?: Job;
}

/** 主人公を、その生まれで世界に置く。age は生まれてからの年（世界の一日目に 10、いまの世界で生まれる時は 0）。 */
export function realize(g: Game, kind: Exclude<BirthKind, 'legacy'>, age: number, rng: Rng, place: BirthAt = {}): Resident {
  const h = g.world.history;
  const sex: 'm' | 'f' = rng.chance(0.5) ? 'm' : 'f';
  let r: Resident;
  const at = (s: Settlement) => {
    const ch = chapelOf(g, s);
    return { x: (ch?.doorX ?? s.x) + rng.range(-30, 30), y: (ch?.doorY ?? s.y) + 30 + rng.range(0, 20) };
  };
  const homeTown = h.towns.find((t) => t.home);
  switch (kind) {
    case 'priest': {
      const s = plannedPlace(g, place.sid, (o) => !!priestOf(g, o)) ?? g.settlements.filter((o) => !o.fallen && !o.holy && priestOf(g, o))[0];
      const pr = priestOf(g, s)!;
      const p = at(s);
      // もう一人の親は、町が落ちた頃に亡くなっている。
      const other = ghost(g, pr.sex === 'm' ? 'f' : 'm', Math.max(25, pr.age - 12), 'none', Math.max(1, age - 2), homeTown ? `${townLabel(homeTown)}で、${causeShort(homeTown.cause)}死んだ` : '疫病で死んだ', s);
      other.spouseId = pr.id;
      if (pr.spouseId == null) pr.spouseId = other.id;
      r = child(g, s, sex, age, [pr, other], p.x, p.y);
      break;
    }
    case 'apprentice': {
      const s = settledPlace(g, rng, place.sid);
      const p = at(s);
      // 鍛冶屋に預けられた（親は亡くなった）。
      let smith = g.rOf(s).find((o) => o.job === 'blacksmith');
      if (!smith) {
        smith = g.rOf(s).find((o) => o.age >= 25 && (o.job === 'gatherer' || o.job === 'farmer')) ?? addAdult(g, s, 'm', 'gatherer', 36);
        smith.job = 'blacksmith';
        smith.look = { ...smith.look, job: 'blacksmith' };
        Skills.seed(smith, 'smith', 6);
        g.note(smith, '鍛冶の町で炉に立っていた。いまは鉄を待っている。');
      }
      const town = h.towns.filter((t) => !t.home).sort((a, b) => b.year - a.year)[0];
      // 六つの頃に親を亡くした（亡くなった時の親の年で作る）。
      const ya = Math.max(1, age - 6), was = age - ya;
      const f = ghost(g, 'm', was + 26, 'gatherer', ya, town ? `${townLabel(town)}で、${causeShort(town.cause)}死んだ` : '疫病で死んだ', s);
      if (town) f.house = townLabel(town);
      const m = ghost(g, 'f', was + 24, 'farmer', ya, f.deathCause!, s);
      f.spouseId = m.id; m.spouseId = f.id;
      r = child(g, s, sex, age, [f, m], p.x, p.y);
      r.homeId = smith.homeId;
      g.note(smith, `${r.name}を徒弟として預かった。`);
      break;
    }
    case 'pioneer': {
      const s = plannedPlace(g, place.sid, (o) => isCamp(g, o)) ?? g.settlements.find((o) => !o.fallen && !o.holy && isCamp(g, o))!;
      const job: Job = g.rOf(s).some((o) => o.job === 'farmer') ? 'farmer' : g.rOf(s).some((o) => o.job === 'hunter') ? 'hunter' : 'carpenter';
      const [a, b] = parentsIn(g, s, job, true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
      break;
    }
    case 'orphan': {
      const s = settledPlace(g, rng, place.sid);
      const town = h.towns.filter((t) => !t.home).sort((a, b) => b.year - a.year)[rng.int(0, 1)] ?? homeTown;
      const cause = town ? `${townLabel(town)}で、${causeShort(town.cause)}死んだ` : '疫病で死んだ';
      const yearsAgo = Math.max(0.5, age - 7), was = age - yearsAgo;
      const f = ghost(g, 'm', was + 27, 'hunter', yearsAgo, cause, s);
      // 生まれの町の名で呼ぶのは、よそへ出た家だけ（始まりの集落の町なら、そこに暮らす家なので付けない）。
      if (town && !town.home) f.house = townLabel(town);
      const m = ghost(g, 'f', was + 25, 'gatherer', yearsAgo, cause, s);
      f.spouseId = m.id; m.spouseId = f.id;
      // 門の外から歩いてきて、迎えられた。
      const gate = s.gates[rng.int(0, s.gates.length - 1)];
      r = child(g, s, sex, age, [f, m], gate.x + Math.cos(gate.angle) * 30, gate.y + Math.sin(gate.angle) * 30);
      r.origin = 'wanderer';
      r.homeId = null;
      break;
    }
    case 'infected': {
      const s = settledPlace(g, rng, place.sid);
      const [a, b] = parentsIn(g, s, rng.pick(['farmer', 'gatherer', 'hunter'] as Job[]), true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
      // 母（か父）が噛まれている。三日目の夕暮れに死ぬ。薬草があれば治る。
      const sick = b && b.sex === 'f' ? b : a;
      Funeral.infect(g, sick);
      g.note(sick, '夜の畑で、屍者に噛まれた。');
      // 周りの目が冷たいのは、始まりの数日（親が三日目の夕暮れに死ぬか治るまでと、その少し後）。日数で数える。
      r.stigmaUntil = g.clock.day + 6;
      break;
    }
    case 'foundling': {
      const s = plannedPlace(g, place.sid, (o) => o.kind === 'abbey' && !!priestOf(g, o)) ?? g.settlements.find((o) => !o.fallen && !o.holy && o.kind === 'abbey' && priestOf(g, o))!;
      const pr = priestOf(g, s)!;
      const p = at(s);
      r = child(g, s, sex, age, [null, null], p.x, p.y);
      r.homeId = pr.homeId;
      g.note(pr, `聖堂の戸口に置かれていた赤子、${r.name}を育てた。`);
      break;
    }
    case 'scion': {
      const s = settledPlace(g, rng, place.sid);
      const [a, b] = parentsIn(g, s, rng.pick(['farmer', 'gatherer', 'carpenter', 'hunter'] as Job[]), true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
      const kn = h.knights[rng.int(0, h.knights.length - 1)];
      r.deedsOf = { ...r.deedsOf, scion: 1 };
      r.lineage = kn.name;
      g.note(r, `祖は、名のある騎士${kn.title}${kn.name}。家には、その騎士の指輪が伝わる。`);
      // 一族に伝わる話：その騎士の墓（あれば）の場所を知っている。
      if (kn.fate === 'grave') Lore.reveal(g, 'knightgrave', true);
      break;
    }
    default: {
      // 農夫・狩人・採集人・大工の子（両親がそろう）。
      const s = settledPlace(g, rng, place.sid);
      const [a, b] = parentsIn(g, s, PARENT_JOB[kind]!, true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
    }
  }
  r.birth = kind;
  // 老いが来るのは、少なくとも一年は先（もう老いの頃を越えた年で始まる人生は作らない。§33 の 21）。
  if (Residents.oldAgeOf(g, r).age <= age) r.oldAge = Math.floor(age) + 1;
  if (age >= 16) {
    // 大人として始まる：家の仕事をしてきた（15 歳ちょうどなら、成人の節目で分かれ道を選ぶ。§33 の 22）。
    const j = place.job ?? Events.familyJob(g, r) ?? 'gatherer';
    r.job = j;
    r.look = { ...r.look, job: j };
    Skills.seedFromLife(r);
    if (age >= 22) family(g, r, rng);
  }
  if (age > 0) {
    // 幼いころに覚えたこと：家の仕事を手伝ってきた。
    const job = (g.resident(r.parents[0])?.alive ? g.resident(r.parents[0]) : g.resident(r.parents[1]))?.job;
    const main = kind === 'apprentice' ? 'smith' : kind === 'foundling' ? 'rite' : job ? Skills.JOB_SKILL[job] : undefined;
    if (main) Skills.seed(r, main, 0.15);
    if (kind === 'pioneer' || kind === 'orphan') Skills.seed(r, 'carry', 0.08);
  }
  const s = g.settlement(r.sid);
  if (s) Residents.assignHomes(g, s);
  g.residentsChanged();
  return r;
}

/**
 * 大人で生まれた人生の家族（§33 の 25：家族は自分で作るより先に、生まれとともにランダムに与えられる）。
 * 年の近い連れ合いと、年に応じた子。連れ合いを先に亡くしていることもある。
 */
function family(g: Game, r: Resident, rng: Rng): void {
  const s = g.settlement(r.sid);
  if (!s || r.vow || r.spouseId != null) return;
  // 22 歳で半分ほど、30 歳を越えるとたいてい結ばれている。
  if (!rng.chance(Math.min(0.85, 0.45 + (r.age - 22) * 0.05))) return;
  const sex = r.sex === 'm' ? 'f' : 'm';
  const sAge = Math.max(18, Math.min(PARENT_ALIVE_MAX, r.age + rng.int(-4, 4)));
  // 連れ合いは、その集落にいる連れ合いのいない人か、新しく加える人。
  let sp = g.rOf(s).find((o) => o.sex === sex && o.spouseId == null && o.id !== r.id && !o.vow && o.job !== 'knight' && Math.abs(o.age - r.age) <= 6 && !r.parents.includes(o.id));
  const widowed = rng.chance(0.2);
  if (!sp) {
    if (widowed) {
      const ago = rng.int(1, 5);
      sp = ghost(g, sex, Math.max(18, sAge - rng.int(1, 5)), rng.pick(['farmer', 'gatherer', 'hunter'] as Job[]), ago, pastCause(g, s, ago, rng, sex === 'f' ? ['疫病で死んだ', '夜の襲撃で死んだ', '産褥で死んだ', '冬を越せずに死んだ'] : ['疫病で死んだ', '夜の襲撃で死んだ', '冬を越せずに死んだ']), s);
    } else sp = addAdult(g, s, sex, rng.pick(['farmer', 'gatherer', 'hunter', 'carpenter'] as Job[]), sAge);
  }
  r.spouseId = sp.id;
  sp.spouseId = r.id;
  g.note(r, sp.alive ? `${sp.name}と夫婦である。` : `連れ合いの${sp.name}を亡くした。`);
  // 子：結ばれてからの年に応じて 0〜3 人。
  const years = Math.max(0, Math.floor(r.age) - 20);
  const n = Math.min(3, years <= 1 ? 0 : rng.int(years >= 8 ? 1 : 0, years >= 6 ? 3 : 2));
  const father = r.sex === 'm' ? r : sp, mother = r.sex === 'f' ? r : sp;
  const ages: number[] = [];
  for (let i = 0; i < n; i++) ages.push(rng.int(0, Math.max(0, years - 1)));
  for (const a of ages.sort((x, y) => y - x)) {
    // 亡くした連れ合いの子は、連れ合いが亡くなる前に生まれた子だけ。
    if (!sp.alive && sp.deathDay != null && g.clock.day - a * yearDays(g) > sp.deathDay) continue;
    child(g, s, rng.chance(0.5) ? 'm' : 'f', a, [father, mother], r.x + rng.range(-20, 20), r.y + rng.range(-10, 10));
  }
}

// ---- 幼いころの物語 ----

export interface StoryLine {
  age: number;
  text: string;
  /** 思い出を選ぶ時の種類（memories が使う）。always：生まれを形作る行で、いつも残す。family：家族の出来事。town：歴史の町が落ちた。 */
  cat?: 'always' | 'family' | 'town';
  /** 起きた日（分かる物だけ）。同じ年の行を、起きた順に並べるため。分からない行は、その年の初めに置く。「昨夜」の行は、いまより後ろ（その年の最後）。 */
  day?: number;
}

/** 家族の死の一行。死因が無くても句点が重ならないように。 */
function deathLine(kin: string, o: Resident): string {
  const cause = (o.deathCause ?? '').replace(/。$/, '');
  return `${kin}の${o.name}が死んだ。${cause ? cause + '。' : ''}`;
}

/** 生まれた場面の一枚（土地・集落・家族・生まれた時）。 */
export function birthScene(g: Game, r: Resident): { title: string; lines: string[] } {
  const def = BIRTHS[(r.birth ?? 'farmer') as Exclude<BirthKind, 'legacy'>] ?? BIRTHS.farmer;
  const s = g.settlement(r.sid);
  const f = g.resident(r.parents[0]), m = g.resident(r.parents[1]);
  const lines: string[] = [];
  const now = eraOf(g.cal, g.clock.day), era = Calendar.bornEra(g, r);
  const yearsAgo = Math.max(0, now - era);
  {
    const when = yearsAgo > 0 ? `いまから${kanjiNum(yearsAgo)}年前、${Calendar.yearLabel(g, era, kanjiNum)}。` : `${eraText(era, kanjiNum)}の${seasonName(g.cal, g.clock.day)}。世界の${g.clock.day}日目。`;
    lines.push(when);
    const place = s ? `${s.name}（${BIOME_NAMES[s.biome] ?? ''}の${KIND_NAMES[s.kind]}）` : 'どこかの集落';
    const parents = [f, m].filter((p): p is Resident => !!p);
    const ptext = parents.map((p) => `${p.sex === 'm' ? '父' : '母'}${p.name}（${p.job !== 'none' ? JOB_NAMES[p.job] : '村人'}${p.alive ? '' : '・故人'}）`).join('と');
    if (r.birth === 'foundling') lines.push(`${place}の聖堂の戸口に、布にくるまれた赤子が置かれていた。名は、司祭がつけた。`);
    else if (r.birth === 'orphan') lines.push(`${parents.length ? ptext + 'の子として生まれた。' : ''}今は、${place}に身を寄せている。`);
    else lines.push(`${place}に、${ptext || '名も知れぬ親'}の子として生まれた。`);
  }
  lines.push(`名は${r.name}。${r.sex === 'm' ? '男' : '女'}の子。`);
  lines.push(`（${def.name}・${def.hard}。${def.desc}）`);
  return { title: def.name, lines };
}

/**
 * これまでの歩み（生まれてから、この人生が始まるまで）の物語。本当に起きたこと（歴史の町の陥落・親の死・兄弟と子の誕生）から作る。
 * 人生はもう 15〜40 歳から始まるので、新しく時を流さず、過ぎた時として見せる（§33 の 31）。
 */
export function childhood(g: Game, r: Resident): StoryLine[] {
  const out: StoryLine[] = [];
  const h = g.world.history;
  const now = g.clock.day;
  const years = Math.max(0, Math.round((now - (r.bornDay ?? now)) / yearDays(g)));
  if (years <= 0) return out;
  // 歴史の年は世界の一日目から数えているので、いまとの差を足す。
  const since = eraOf(g.cal, now) - eraOf(g.cal, 1);
  const f = g.resident(r.parents[0]), m = g.resident(r.parents[1]);
  const call = m?.alive ? '母さん' : f?.alive ? '父さん' : '鐘';
  out.push({ age: 1, text: '初めて歩いた。', cat: 'always' });
  out.push({ age: 2, text: `初めての言葉は「${call}」だった。`, cat: 'always' });
  // 本当に起きたこと：町が落ちていく。
  const byAge = new Map<number, typeof h.towns>();
  for (const t of h.towns.filter((o) => !o.home).sort((a, b) => a.order - b.order)) {
    const a = years - (h.yearsAgo - t.year) - since;
    if (a < 1 || a >= years) continue;
    byAge.set(a, [...(byAge.get(a) ?? []), t]);
  }
  for (const [a, ts] of byAge) {
    if (a >= 15) { out.push({ age: a, text: `${ts.slice(0, 3).map(townLabel).join('、')}が落ちた。`, cat: 'town' }); continue; }
    if (ts.length === 1) out.push({ age: a, text: `${townLabel(ts[0])}が${causeShort(ts[0].cause)}落ちた、と大人たちが囁いていた。`, cat: 'town' });
    else out.push({ age: a, text: `${ts.slice(0, 3).map(townLabel).join('、')}${ts.length > 3 ? `ほか${kanjiNum(ts.length - 3)}つ` : ''}が落ちた年。大人たちは、夜ごとに声をひそめていた。`, cat: 'town' });
  }
  // 親の死（始まる前の歴史）。
  for (const p of [f, m]) {
    if (!p || p.alive || p.deathDay == null || p.deathDay > now) continue;
    const a = years - Math.round((now - p.deathDay) / yearDays(g));
    if (a >= 0 && a < years) out.push({ age: Math.max(1, a), text: deathLine(p.sex === 'm' ? '父' : '母', p), cat: 'family', day: p.deathDay });
  }
  // 兄弟の誕生。
  for (const sid of [...new Set([...(f?.children ?? []), ...(m?.children ?? [])])]) {
    const sib = g.resident(sid);
    if (!sib || sib === r) continue;
    const a = Math.round(years - sib.age);
    if (a >= 1 && a < years) out.push({ age: a, text: `${sib.sex === 'm' ? '弟' : '妹'}の${sib.name}が生まれた。`, cat: 'family', day: sib.bornDay });
  }
  // 大人になってから（大人で始まる人生）。
  if (years >= 16) {
    out.push({ age: 15, text: '大人になった。', cat: 'always' });
    if (r.job !== 'none') out.push({ age: 15, text: `${JOB_NAMES[r.job]}の務めについた。`, cat: 'always' });
    const sp = g.resident(r.spouseId);
    if (sp) {
      const kids = r.children.map((id) => g.resident(id)).filter((c): c is Resident => !!c);
      const first = kids.reduce((m, c) => Math.max(m, c.age), 0);
      out.push({ age: Math.max(16, Math.min(years - 1, Math.floor(years - first - 1))), text: `${sp.name}と結ばれた。`, cat: 'family' });
      if (!sp.alive && sp.deathDay != null) out.push({ age: Math.max(16, years - Math.round((now - sp.deathDay) / yearDays(g))), text: deathLine('連れ合い', sp), cat: 'family', day: sp.deathDay });
      for (const c of kids) out.push({ age: Math.max(16, Math.round(years - c.age)), text: `${c.sex === 'm' ? '息子' : '娘'}の${c.name}が生まれた。`, cat: 'family', day: c.bornDay });
    }
  }
  switch (r.birth) {
    case 'apprentice': out.push({ age: Math.min(6, years), text: '鍛冶屋に預けられた。炉の火が怖くて、毎晩泣いた。', cat: 'always' }); break;
    case 'pioneer': out.push({ age: years - 1, text: '一家は火を焚ける土地を探して歩いた。新しい野営地には、まだ柵もない。', cat: 'always' }); break;
    case 'orphan': out.push({ age: years, text: 'ひとりで歩き、灯りの見える門を叩いた。', cat: 'always' }); break;
    case 'infected': out.push({ age: years, text: '昨夜、親が屍者に噛まれた。皆が、こちらを見ないようにしている。', cat: 'always', day: now + 0.5 }); break;
    case 'scion': out.push({ age: 4, text: '祖の騎士の話を、何度もせがんだ。', cat: 'always' }); break;
    case 'foundling': out.push({ age: 3, text: '聖堂の鐘の綱に、初めて手が届いた。', cat: 'always' }); break;
  }
  const home = h.towns.find((t) => t.home);
  if (home && years >= 2 && now <= 1) out.push({ age: years, text: `昨夜、この辺りで最後まで持ちこたえていた${townLabel(home)}が落ちた。`, cat: 'always', day: now + 0.5 });
  out.sort((a, b) => a.age - b.age);
  return out;
}

// ---- 年代記から作るこれまで（§33 の 31。C3） ----

/** 思い出の行の多さの上限（「初めて歩いた」など、どの人にもある行は数えない）。 */
const MEMORY_MAX = 8;

/** r から見た o の続き柄（家族でなければ undefined）。 */
export function kinLabel(g: Game, r: Resident, o: Resident): string | undefined {
  if (o.id === r.id) return undefined;
  if (r.parents.includes(o.id)) return o.sex === 'm' ? '父' : '母';
  for (const pid of r.parents) {
    const p = g.resident(pid);
    if (p?.parents.includes(o.id)) return o.sex === 'm' ? '祖父' : '祖母';
  }
  if (r.spouseId === o.id) return '連れ合い';
  if (r.children.includes(o.id)) return o.sex === 'm' ? '息子' : '娘';
  if (r.parents.some((id) => id != null && o.parents.includes(id))) {
    const older = (o.bornDay ?? 0) < (r.bornDay ?? 0);
    return o.sex === 'm' ? (older ? '兄' : '弟') : older ? '姉' : '妹';
  }
  return undefined;
}

/**
 * これまでの歩み（§33 の 31）。始まる前の歴史から作る行（childhood）に、遊んでいる間に本当に起きたこと（年代記）を足す。
 * 選ぶ順（ユーザーと決めた）：家族の出来事 → 前の主人公の行い → 自分の集落の出来事 → 世界の大きな出来事。一つの年に一つ、MEMORY_MAX 行まで。
 * 前の主人公は続き柄で呼ぶ（「祖父の◯◯が、◯◯の祭壇を鎮めた」）。縁がなければ「騎士◯◯が」。
 */
export function memories(g: Game, r: Resident): StoryLine[] {
  const now = g.clock.day, yd = yearDays(g);
  const born = r.bornDay ?? now;
  const years = Math.max(0, Math.round((now - born) / yd));
  // 行の年は、いまの年齢（画面に出る、切り捨ての歳）を越えない。一つになる前の子には、まだ思い出がない。
  const cap = Math.floor(r.age);
  if (cap < 1) return [];
  const ageAt = (day: number) => Math.max(0, Math.floor((day - born) / yd));
  const inLife = (day: number | undefined) => day != null && day >= Math.max(1, born) && day <= now && ageAt(day) <= years;
  type Cand = StoryLine & { pri: number; day: number };
  // 日の分からない行は、その年の初め。いまの年の行は、いまの年の初めより後ろにしない（年齢の四捨五入で、いまを越えないように）。
  const yearStart = born + Math.floor((now - born) / yd) * yd;
  const cands: Cand[] = [];
  // 生まれを形作る行（初めて歩いた・大人になった・生まれごとの行・故郷が落ちた夜）は、いつも残す（pri -1）。
  const PRI = { always: -1, family: 0, town: 3 } as const;
  for (const l of childhood(g, r)) cands.push({ age: l.age, text: l.text, pri: l.cat ? PRI[l.cat] : 1, day: l.day ?? Math.min(born + l.age * yd, yearStart) });
  const have = new Set(cands.map((c) => c.text));
  const add = (day: number, text: string, pri: number) => {
    if (!inLife(day) || have.has(text)) return;
    have.add(text);
    cands.push({ age: Math.max(1, ageAt(day)), text, pri, day });
  };
  // 1 家族の死（childhood が書かなかった物。親の死が直前だと childhood の年の数え方では落ちるので、ここで拾う）。
  for (const o of g.residents) {
    if (o.alive || o.deathDay == null) continue;
    const k = kinLabel(g, r, o);
    if (k) add(o.deathDay, deathLine(k, o), 0);
  }
  // 2 前の主人公の行い。
  const callOf = (h: { rid: number; name: string; knight: boolean }) => {
    const o = g.resident(h.rid);
    const k = o ? kinLabel(g, r, o) : undefined;
    return k ? `${k}の${h.name}` : h.knight ? `騎士${h.name}` : h.name;
  };
  for (const d of g.deeds) {
    if (!d.hero || d.hero.rid === r.id) continue;
    const site = d.site != null ? g.world.sites[d.site] : undefined;
    if (d.kind === 'altar' && site) add(d.day, `${callOf(d.hero)}が、${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}。`, 1);
    else if (d.kind === 'slain') { const v = g.resident(d.rid ?? null); if (v) add(d.day, `${callOf(d.hero)}が、${v.job === 'knight' ? '屍騎士' : '屍者'}となった${v.name}を討った。`, 1); }
  }
  // 3 自分の集落：開かれた・段階が上がった・守って倒れた騎士。
  const s = g.settlement(r.sid);
  if (s) {
    // 世界の一日目からある集落は、その日に開かれたのではない（始まる前の歴史の集落）。
    if (s.foundedDay > Math.max(1, born)) add(s.foundedDay, `${s.name}が開かれた。`, 2);
    const what = ['', '柵が巡った', '石垣が立ち始めた', '石の壁が輪を巡った'];
    for (const e of s.stages) if (e.i > 0 && e.day > s.foundedDay) add(e.day, `${s.name}に、${what[Math.min(3, e.i)]}。`, 2);
    for (const w of s.swords) {
      const o = g.resident(w.rid);
      const k = o ? kinLabel(g, r, o) : undefined;
      add(w.day, k ? `${k}の${w.name}が、${w.where}で倒れた。集落を守る騎士だった。` : `騎士${w.name}様が、${w.where}で倒れた。`, k ? 0 : 2);
    }
  }
  // 4 世界の大きな出来事（年の名前の候補：集落が落ちた・祭壇が砕かれた・集落が開かれた）。
  for (const m of g.yearMarks) if (m.rank <= 3) add(m.day, `${m.text}。`, 3);
  // 一つの年に一つ（いつも残す行は別）。同じ年なら、選ぶ順の早い物。
  const always = cands.filter((c) => c.pri < 0);
  const byAge = new Map<number, Cand>();
  for (const c of cands.filter((o) => o.pri >= 0).sort((a, b) => a.pri - b.pri)) if (!byAge.has(c.age)) byAge.set(c.age, c);
  const picked = [...byAge.values()].sort((a, b) => a.pri - b.pri || b.age - a.age).slice(0, MEMORY_MAX);
  return [...always, ...picked].sort((a, b) => a.age - b.age || a.day - b.day).map(({ age, text, day }) => ({ age: Math.min(cap, age), text, day }));
}

/** 記録を年の順に（同じ年なら記した順のまま）。生まれを置く時に記した今の暮らしの行（連れ合いなど）より、後から記す思い出の行が幼い年になる。 */
function byAge(r: Resident): void {
  r.record.sort((a, b) => (a.age ?? 0) - (b.age ?? 0));
}

// ---- 世界の一日目に生まれを置く ----

/** 世界の一日目の支度：この辺りで最後まで持ちこたえた町の聖堂には、誓いを立てた騎士がいる（§26）。生まれの候補を作る前に置く。 */
export function prepareWorld(g: Game, first: boolean): void {
  const home = g.settlements[0];
  if (home && !Oath.knightsOf(g, home).length) Npc.create(g, home);
  g.life = { lives: [], flowDay: -99, peers: [], since: g.clock.day, gentle: first || undefined };
}

/** 新しい世界の最初の一生を、生まれの型を決めて始める（開発の ?birth= とツールの --birth=。候補の画面を通さない）。 */
export function beginWorld(g: Game, kind: Exclude<BirthKind, 'legacy'>, first: boolean): Resident {
  const rng = new Rng(g.world.seed ^ 0x51ed27a3);
  prepareWorld(g, first);
  return beginAt(g, realize(g, kind, drawAge(rng, first, kind), rng));
}

/** 候補の中から一人を、ランダムに選ぶ（画面のない所：テストとツール。遊ぶ時はプレイヤーが選ぶ）。 */
export function pickByLot(cands: Candidate[], seed: number): Candidate | undefined {
  return cands.length ? cands[new Rng(seed ^ 0x3c6ef372).int(0, cands.length - 1)] : undefined;
}

/** 世界の一日目の候補（§26 A）。prepareWorld の後に呼ぶ。 */
export function firstCandidates(g: Game): Candidate[] {
  return Cands.candidates(g, !!g.life.gentle, Cands.firstSeed(g));
}

/** 死んだ後に「生まれを選ぶ誰か」を選んだ時の候補（§33 の 23）。 */
export function laterCandidates(g: Game): Candidate[] {
  return Cands.candidates(g, false, Cands.laterSeed(g));
}

/** 選んだ候補として一生を始める。世界の一日目なら始まる前の歴史から、そうでなければ年代記から、これまでを記す（§33 の 31）。 */
export function beginAs(g: Game, c: Candidate): Resident {
  return beginAt(g, Cands.realizeCandidate(g, c));
}

/** 置いた人を主人公にして、一生を始める。 */
function beginAt(g: Game, r: Resident): Resident {
  const worldStart = !g.life.lives.length;
  for (const s of worldStart ? childhood(g, r) : memories(g, r)) r.record.push({ day: g.clock.day, age: s.age, text: s.text });
  byAge(r);
  Hero.possess(g, r);
  g.lifeOver = null;
  g.life.interlude = undefined;
  g.life.lives.push(r.id);
  g.life.since = g.clock.day;
  g.life.lastDay = undefined;
  pickPeers(g, r);
  if (!worldStart) g.addLog(`${g.settlement(r.sid)?.name ?? ''}の${r.name}として、一生が始まる。`, 'good', true);
  // 世界の一日目に候補から選んだ（作り終えた世界に後から置いた）：一日目の朝を始め、主人公のそばの集落を細かく動かし直す。
  else if (g.ready) { g.openFirstDay(); Life.updateDetail(g, true); }
  return r;
}

/** 死んだ後に「生まれを選ぶ誰か」を、画面を通さずに始める（テストとツール）。force は生まれの型を決める（候補を通さない）。 */
export function lotteryLife(g: Game, force?: Exclude<BirthKind, 'legacy'>): Resident {
  if (!force) {
    const c = pickByLot(laterCandidates(g), Cands.laterSeed(g));
    if (c) return beginAs(g, c);
  }
  const dead = g.resident(g.lifeOver?.rid ?? null);
  const rng = new Rng((g.world.seed ^ 0x2f6e2b1) + g.clock.day * 7 + (dead?.id ?? 0));
  const kind = force ?? draw(g, rng, false);
  return beginAt(g, realize(g, kind, drawAge(rng, false, kind), rng));
}

/** 同じ季節に生まれた子を、ほかの集落から三人まで選ぶ（いなければ、その集落の夫婦の子として）（§26 K）。 */
export function pickPeers(g: Game, r: Resident): void {
  const born = r.bornDay ?? g.clock.day;
  const yd = yearDays(g);
  const peers: Resident[] = [];
  const others = g.settlements.filter((s) => !s.fallen && !s.holy && s.id !== r.sid);
  for (const s of [...others, g.settlement(r.sid)].filter((s): s is Settlement => !!s)) {
    if (peers.length >= 3) break;
    let c = g.rOf(s).find((o) => o !== r && !Oath.isKnight(o) && Math.abs((o.bornDay ?? -1e9) - born) <= yd / 4 + 0.5 && !peers.includes(o));
    if (!c && r.age > 0 && s.id !== r.sid) {
      const mom = g.rOf(s).find((o) => o.sex === 'f' && o.age >= r.age + 17 && o.age <= r.age + 40 && o.spouseId != null);
      const sex = g.rng.chance(0.5) ? 'm' : 'f';
      if (mom) {
        const dad = g.resident(mom.spouseId);
        c = child(g, s, sex, r.age, [dad ?? null, mom], mom.x, mom.y);
      } else {
        // 親がもういない年なら、その集落で暮らしてきた同い年の大人として。
        c = addAdult(g, s, sex, g.rng.pick(['farmer', 'gatherer', 'hunter'] as Job[]), r.age);
      }
      c.bornDay = born;
      Residents.assignHomes(g, s);
    }
    if (c) { c.bornDay = born; peers.push(c); }
  }
  g.life.peers = peers.map((p) => p.id);
  for (const p of peers) g.note(p, `${r.name}と同じ季節に生まれた。`);
}

/** 生まれの名前。 */
export function birthName(k: BirthKind | undefined): string {
  if (!k) return '';
  if (k === 'legacy') return '前の世界から来た人';
  return BIRTHS[k].name;
}

/**
 * 開発とテストの既定の始まり：始まりの町の聖堂で誓いを立てた、身寄りのない大人の騎士（§29）。
 * 乱数で引く生まれには無い（遊ぶ時は、いつも乱数で生まれを引く）。世界の成り行き（g.rng）を変えないよう、自分の乱数で決める。
 */
export function startKnight(g: Game): Resident {
  const s = g.settlements[0];
  const rng = new Rng(g.world.seed ^ 0x6b1d2f37);
  const sex = rng.chance(0.75) ? 'm' : 'f';
  const used = new Set(g.residents.filter((o) => o.alive).map((o) => o.name));
  const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !used.has(n));
  const k = g.body;
  const r = g.makeResident(s.id, sex, 25, 'knight', 'founder', k.x, k.y, rng.pick(pool.length ? pool : MALE_NAMES), rng);
  r.skills = { ...r.skills, fight: 25 };
  // 開発とテストの始まりなので、生まれの問いは問わない（§26 K）。
  r.answers = [{ age: 5, q: '', a: '' }];
  r.purpose = 'duty';
  g.note(r, `${s.name}の焼け残った聖堂で誓いを立て、騎士となった。`);
  Residents.assignHomes(g, s);
  Hero.possess(g, r, false);
  r.oathGear = Oath.grantGear(k.gear);
  g.homeSid = s.id;
  g.life = { lives: [r.id], flowDay: -99, peers: [], since: g.clock.day };
  return r;
}

