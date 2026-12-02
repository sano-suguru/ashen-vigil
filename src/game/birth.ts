// 生まれのくじ（設計書 §26 A）。新しく始めるたびに、世界のどこかの集落の誰かとして生まれる。
//   - 親・集落は、その世界にいる人と集落から選ぶ（いなければ、その集落の暮らしに加える。架空の物語だけで終わらせない）。
//   - 新しい世界の最初の一生は「始まる前の歴史」の中で生まれ、十の年に世界の一日目を迎える（幼いころは物語として流れる）。
//   - 死んだ後に「新しく生まれる誰か」を選ぶと、いまの世界で赤子として生まれ、幼いころは時が流れる（flow.ts）。
import type { Game } from './game';
import type { Resident, Settlement, BirthKind } from './types';
import type { Job } from '../art/kinds';
import { Rng } from '../core/rng';
import { JOB_NAMES, MALE_NAMES, FEMALE_NAMES } from './lines';
import * as Kin from './kin';
import { chapelOf } from './settlement';
import { kanjiNum, causeShort, TOWN_KIND_NAMES } from '../world/history';
import { BIOME_NAMES } from '../world/terrain';
import { KIND_NAMES } from '../world/names';
import * as Npc from './npc';
import * as Hero from './hero';
import * as Residents from './residents';
import * as Skills from './skills';
import * as Funeral from './funeral';
import * as Lore from './lore';
import { AGE_DAYS, eraOf, eraText, eraYearName } from './time';
import * as Calendar from './calendar';
import * as Oath from './oath';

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

/** 出やすさ（§26 A）：よくある 6・たまに 3・まれ 1。 */
function weightOf(k: Exclude<BirthKind, 'legacy'>): number {
  return BIRTHS[k].rarity === 'common' ? 6 : BIRTHS[k].rarity === 'uncommon' ? 3 : 1;
}

/** 最初の一生で引ける、穏やかな生まれ（よくある・両親がそろう）。 */
export const GENTLE: BirthKind[] = ['farmer', 'hunter', 'gatherer', 'carpenter'];

const PARENT_JOB: Partial<Record<BirthKind, Job>> = { farmer: 'farmer', hunter: 'hunter', gatherer: 'gatherer', carpenter: 'carpenter', priest: 'priest' };

/** いまの世界で引ける生まれ。 */
export function available(g: Game, k: Exclude<BirthKind, 'legacy'>): boolean {
  const live = g.settlements.filter((s) => !s.fallen);
  if (!live.length) return false;
  if (k === 'foundling') return live.some((s) => s.kind === 'abbey' && priestOf(g, s));
  if (k === 'pioneer') return live.some((s) => isCamp(g, s));
  if (k === 'priest') return live.some((s) => priestOf(g, s));
  if (k === 'scion') return g.world.history.knights.length > 0;
  return true;
}

/** くじを引く。 */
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
  r.deathDay = 1 - Math.round(yearsAgo * yearDays(g));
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

/** その集落の、job の親を一組（いなければ作る）。both なら両親がそろう。 */
function parentsIn(g: Game, s: Settlement, job: Job, both: boolean, childAge: number): [Resident, Resident | null] {
  const fits = (r: Resident) => r.age >= childAge + 17 && r.age <= childAge + 42 && r.job !== 'knight';
  const adults = g.rOf(s).filter((r) => r.age >= 15);
  // 夫婦で、どちらかが job の人。
  for (const a of adults) {
    if (a.job !== job || !fits(a)) continue;
    const sp = g.resident(a.spouseId);
    if (sp && sp.alive && sp.sid === s.id && fits(sp)) return [a, sp];
  }
  const single = adults.find((a) => a.job === job && fits(a) && a.spouseId == null);
  if (single && both) {
    const sp = addAdult(g, s, single.sex === 'm' ? 'f' : 'm', single.sex === 'm' ? 'gatherer' : 'farmer', Math.max(childAge + 18, single.age + g.rng.int(-4, 4)));
    marry(g, single, sp);
    return [single, sp];
  }
  if (single) return [single, null];
  const age = childAge + g.rng.int(20, 32);
  const a = addAdult(g, s, g.rng.chance(0.5) ? 'm' : 'f', job, age);
  if (!both) return [a, null];
  const b = addAdult(g, s, a.sex === 'm' ? 'f' : 'm', job === 'farmer' ? 'gatherer' : 'farmer', age + g.rng.int(-4, 3));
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

/** 生まれる集落を選ぶ（落ち着いた集落）。 */
function settledPlace(g: Game, rng: Rng): Settlement {
  const live = g.settlements.filter((s) => !s.fallen && !isCamp(g, s));
  const pool = live.length ? live : g.settlements.filter((s) => !s.fallen);
  return pool[rng.int(0, pool.length - 1)];
}

/** 主人公を、その生まれで世界に置く。age は生まれてからの年（世界の一日目に 10、いまの世界で生まれる時は 0）。 */
export function realize(g: Game, kind: Exclude<BirthKind, 'legacy'>, age: number, rng: Rng): Resident {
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
      const s = g.settlements.filter((o) => !o.fallen && priestOf(g, o))[0];
      const pr = priestOf(g, s)!;
      const p = at(s);
      // もう一人の親は、町が落ちた頃に亡くなっている。
      const other = ghost(g, pr.sex === 'm' ? 'f' : 'm', Math.max(25, pr.age - 12), 'none', Math.max(1, age - 2), homeTown ? `${homeTown.name}${causeShort(homeTown.cause)}死んだ` : '疫病で死んだ', s);
      other.spouseId = pr.id;
      if (pr.spouseId == null) pr.spouseId = other.id;
      r = child(g, s, sex, age, [pr, other], p.x, p.y);
      break;
    }
    case 'apprentice': {
      const s = settledPlace(g, rng);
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
      const f = ghost(g, 'm', age + 26, 'gatherer', Math.max(1, age - 6), town ? `${town.name}${causeShort(town.cause)}死んだ` : '疫病で死んだ', s);
      if (town) f.house = town.name;
      const m = ghost(g, 'f', age + 24, 'farmer', Math.max(1, age - 6), f.deathCause!, s);
      f.spouseId = m.id; m.spouseId = f.id;
      r = child(g, s, sex, age, [f, m], p.x, p.y);
      r.homeId = smith.homeId;
      g.note(smith, `${r.name}を徒弟として預かった。`);
      break;
    }
    case 'pioneer': {
      const s = g.settlements.find((o) => !o.fallen && isCamp(g, o))!;
      const job: Job = g.rOf(s).some((o) => o.job === 'farmer') ? 'farmer' : g.rOf(s).some((o) => o.job === 'hunter') ? 'hunter' : 'carpenter';
      const [a, b] = parentsIn(g, s, job, true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
      break;
    }
    case 'orphan': {
      const s = settledPlace(g, rng);
      const town = h.towns.filter((t) => !t.home).sort((a, b) => b.year - a.year)[rng.int(0, 1)] ?? homeTown;
      const cause = town ? `${town.name}${causeShort(town.cause)}死んだ` : '疫病で死んだ';
      const yearsAgo = Math.max(0.5, age - 7);
      const f = ghost(g, 'm', age + 27, 'hunter', yearsAgo, cause, s);
      // 生まれの町の名で呼ぶのは、よそへ出た家だけ（始まりの集落の町なら、そこに暮らす家なので付けない）。
      if (town && !town.home) f.house = town.name;
      const m = ghost(g, 'f', age + 25, 'gatherer', yearsAgo, cause, s);
      f.spouseId = m.id; m.spouseId = f.id;
      // 門の外から歩いてきて、迎えられた。
      const gate = s.gates[rng.int(0, s.gates.length - 1)];
      r = child(g, s, sex, age, [f, m], gate.x + Math.cos(gate.angle) * 30, gate.y + Math.sin(gate.angle) * 30);
      r.origin = 'wanderer';
      r.homeId = null;
      break;
    }
    case 'infected': {
      const s = settledPlace(g, rng);
      const [a, b] = parentsIn(g, s, rng.pick(['farmer', 'gatherer', 'hunter'] as Job[]), true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
      // 母（か父）が噛まれている。三日目の夕暮れに死ぬ。薬草があれば治る。
      const sick = b && b.sex === 'f' ? b : a;
      Funeral.infect(g, sick);
      g.note(sick, '夜の畑で、屍者に噛まれた。');
      r.stigmaUntil = g.clock.day + 3 * yearDays(g);
      break;
    }
    case 'foundling': {
      const s = g.settlements.find((o) => !o.fallen && o.kind === 'abbey' && priestOf(g, o))!;
      const pr = priestOf(g, s)!;
      const p = at(s);
      r = child(g, s, sex, age, [null, null], p.x, p.y);
      r.homeId = pr.homeId;
      g.note(pr, `聖堂の戸口に置かれていた赤子、${r.name}を育てた。`);
      break;
    }
    case 'scion': {
      const s = settledPlace(g, rng);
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
      const s = settledPlace(g, rng);
      const [a, b] = parentsIn(g, s, PARENT_JOB[kind]!, true, age);
      const p = at(s);
      r = child(g, s, sex, age, [a, b], p.x, p.y);
    }
  }
  r.birth = kind;
  if (age > 0) {
    // 幼いころに覚えたこと：家の仕事を手伝ってきた。
    const job = (g.resident(r.parents[0])?.alive ? g.resident(r.parents[0]) : g.resident(r.parents[1]))?.job;
    const main = kind === 'apprentice' ? 'smith' : kind === 'foundling' ? 'rite' : job ? Skills.JOB_SKILL[job] : undefined;
    if (main) Skills.seed(r, main, 0.15);
    Skills.seed(r, 'talk', 0.05);
    if (kind === 'pioneer' || kind === 'orphan') Skills.seed(r, 'carry', 0.08);
  }
  const s = g.settlement(r.sid);
  if (s) Residents.assignHomes(g, s);
  g.residentsChanged();
  return r;
}

// ---- 幼いころの物語 ----

export interface StoryLine {
  age: number;
  text: string;
}

/** 生まれた場面の一枚（土地・集落・家族・生まれた時）。 */
export function birthScene(g: Game, r: Resident): { title: string; lines: string[] } {
  const def = BIRTHS[(r.birth ?? 'farmer') as Exclude<BirthKind, 'legacy'>] ?? BIRTHS.farmer;
  const s = g.settlement(r.sid);
  const f = g.resident(r.parents[0]), m = g.resident(r.parents[1]);
  const lines: string[] = [];
  const now = eraOf(g.clock.day), era = Calendar.bornEra(g, r);
  const yearsAgo = Math.max(0, now - era);
  {
    const when = yearsAgo > 0 ? `いまから${kanjiNum(yearsAgo)}年前、${Calendar.yearLabel(g, era, kanjiNum, '、')}。` : `${eraText(era, kanjiNum)}、${eraYearName(era)}。世界の${g.clock.day}日目。`;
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

/** 幼いころ（生まれてから、一日目を迎えるまで）の物語。本当に起きたこと（歴史の町の陥落・兄弟の誕生）から作る。 */
export function childhood(g: Game, r: Resident): StoryLine[] {
  const out: StoryLine[] = [];
  const h = g.world.history;
  const years = Math.max(0, Math.round((g.clock.day - (r.bornDay ?? g.clock.day)) / yearDays(g)));
  if (years <= 0) return out;
  const f = g.resident(r.parents[0]), m = g.resident(r.parents[1]);
  const call = m?.alive ? '母さん' : f?.alive ? '父さん' : '鐘';
  out.push({ age: 1, text: '初めて歩いた。' });
  out.push({ age: 2, text: `初めての言葉は「${call}」だった。` });
  // 本当に起きたこと：町が落ちていく。
  const byAge = new Map<number, typeof h.towns>();
  for (const t of h.towns.filter((o) => !o.home).sort((a, b) => a.order - b.order)) {
    const a = years - (h.yearsAgo - t.year);
    if (a < 1 || a >= years) continue;
    byAge.set(a, [...(byAge.get(a) ?? []), t]);
  }
  for (const [a, ts] of byAge) {
    if (ts.length === 1) out.push({ age: a, text: `${ts[0].name}（${TOWN_KIND_NAMES[ts[0].kind]}）が${causeShort(ts[0].cause)}落ちた、と大人たちが囁いていた。` });
    else out.push({ age: a, text: `${ts.slice(0, 3).map((t) => t.name).join('、')}${ts.length > 3 ? `ほか${kanjiNum(ts.length - 3)}つ` : ''}の町が落ちた年。大人たちは、夜ごとに声をひそめていた。` });
  }
  // 親の死（始まる前の歴史）。
  for (const p of [f, m]) {
    if (!p || p.alive || p.deathDay == null || p.deathDay > 1) continue;
    const a = years - Math.round((1 - p.deathDay) / yearDays(g));
    if (a >= 0 && a < years) out.push({ age: Math.max(1, a), text: `${p.sex === 'm' ? '父' : '母'}の${p.name}が死んだ。${p.deathCause ?? ''}。` });
  }
  // 兄弟の誕生。
  for (const sid of [...new Set([...(f?.children ?? []), ...(m?.children ?? [])])]) {
    const sib = g.resident(sid);
    if (!sib || sib === r) continue;
    const a = Math.round(years - sib.age);
    if (a >= 1 && a < years) out.push({ age: a, text: `${sib.sex === 'm' ? '弟' : '妹'}の${sib.name}が生まれた。` });
  }
  switch (r.birth) {
    case 'apprentice': out.push({ age: Math.max(3, years - 3), text: '鍛冶屋に預けられた。炉の火が怖くて、毎晩泣いた。' }); break;
    case 'pioneer': out.push({ age: years - 1, text: '一家は火を焚ける土地を探して歩いた。新しい野営地には、まだ柵もない。' }); break;
    case 'orphan': out.push({ age: years, text: 'ひとりで歩き、灯りの見える門を叩いた。' }); break;
    case 'infected': out.push({ age: years, text: '昨夜、親が屍者に噛まれた。皆が、こちらを見ないようにしている。' }); break;
    case 'scion': out.push({ age: 4, text: '祖の騎士の話を、何度もせがんだ。' }); break;
    case 'foundling': out.push({ age: 3, text: '聖堂の鐘の綱に、初めて手が届いた。' }); break;
  }
  const home = h.towns.find((t) => t.home);
  if (home && years >= 2) out.push({ age: years, text: `昨夜、最後まで持ちこたえていた${home.name}が落ちた。` });
  out.sort((a, b) => a.age - b.age);
  return out;
}

// ---- 世界の一日目に生まれを置く ----

/** 新しい世界の最初の一生（§26 A・B）。10 歳で一日目を迎える。 */
export function beginWorld(g: Game, birth: BirthKind | 'lottery', first: boolean): Resident {
  const rng = new Rng(g.world.seed ^ 0x51ed27a3);
  const kind = (birth === 'lottery' ? draw(g, rng, first) : birth === 'legacy' ? 'farmer' : birth) as Exclude<BirthKind, 'legacy'>;
  // 最後まで持ちこたえた町の聖堂には、誓いを立てた騎士がいる（§26）。
  const home = g.settlements[0];
  if (home && !Oath.knightsOf(g, home).length) Npc.create(g, home);
  const r = realize(g, kind, 10, rng);
  for (const s of childhood(g, r)) r.record.push({ day: 1, age: s.age, text: s.text });
  Hero.possess(g, r);
  g.life = { lives: [r.id], flowDay: -99, peers: [], since: g.clock.day };
  pickPeers(g, r);
  return r;
}

/** 同じ季節に生まれた子を、ほかの集落から三人まで選ぶ（いなければ、その集落の夫婦の子として）（§26 K）。 */
export function pickPeers(g: Game, r: Resident): void {
  const born = r.bornDay ?? g.clock.day;
  const yd = yearDays(g);
  const peers: Resident[] = [];
  const others = g.settlements.filter((s) => !s.fallen && s.id !== r.sid);
  for (const s of [...others, g.settlement(r.sid)].filter((s): s is Settlement => !!s)) {
    if (peers.length >= 3) break;
    let c = g.rOf(s).find((o) => o !== r && !Oath.isKnight(o) && Math.abs((o.bornDay ?? -1e9) - born) <= yd / 4 + 0.5 && !peers.includes(o));
    if (!c && r.age > 0 && s.id !== r.sid) {
      const mom = g.rOf(s).find((o) => o.sex === 'f' && o.age >= r.age + 17 && o.age <= r.age + 40 && o.spouseId != null);
      if (mom) {
        const dad = g.resident(mom.spouseId);
        c = child(g, s, g.rng.chance(0.5) ? 'm' : 'f', r.age, [dad ?? null, mom], mom.x, mom.y);
        c.bornDay = born;
        Residents.assignHomes(g, s);
      }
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
 * 開発と確かめの既定の始まり：始まりの町の聖堂で誓いを立てた、身寄りのない大人の騎士（§29）。
 * 生まれのくじには無い（遊ぶ時は、いつもくじで生まれる）。世界の成り行き（g.rng）を変えないよう、自分のくじで決める。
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
  // 誓う前のことは、年齢の問いとしてはもう過ぎた物として。
  r.answers = [5, 15].map((x) => ({ age: x, q: '', a: '（覚えていない）' }));
  g.note(r, `${s.name}の焼け残った聖堂で誓いを立て、騎士となった。`);
  Residents.assignHomes(g, s);
  Hero.possess(g, r, false);
  r.oathGear = Oath.grantGear(k.gear);
  g.homeSid = s.id;
  g.life = { lives: [r.id], flowDay: -99, peers: [], since: g.clock.day };
  return r;
}

