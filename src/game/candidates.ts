// 生まれの候補。新しく始める時と、死んだ後に「生まれを選ぶ誰か」を選んだ時に、三、四人の候補を出す。
//   - 先に取り組み方の向き（戦う・村を育てる・弔う・運ぶ）を重ならないように引き、その向きに合う生まれ・務め・集落を選ぶ。
//   - 務めは土地の条件だけで決める（墓・近くの集落・穢れ・修道院・聖堂）。住民の決まりの人数の条件まで見ると、
//     世界の一日目にはどこにも墓守・行商人・祓い手がいないので、弔う・運ぶの候補がほとんど出ない（ユーザーと決めた）。
//   - 候補は一人ずつ本当に世界に置いて（birth.realize）見せる物を拾い、すぐに置く前の世界へ戻す。選んだ候補は、同じシードから置き直すので、見せた人と同じになる。
//   - 候補は世界の状態とシードから決まるので、開き直しても同じ顔ぶれになる（引き直しはない）。
//   - 向きを生まれだけで分けると、よくある生まれはどれも村を育てる向きなので、たまに・まれの生まれが毎回出る。務めと集落にも向きを載せる。
//   - 世界に合う務めや集落がない向きは抜く（候補のために作ると、世界の成り行きと食い違う）。
import type { Game } from './game';
import type { Resident, Settlement, BirthKind } from './types';
import type { Job } from '../art/kinds';
import { Rng } from '../core/rng';
import { dist } from '../core/math';
import { BIRTHS, available, drawAge, realize, type Rarity } from './birth';
import { JOB_NAMES, personLabel } from './lines';
import { SKILLS, SKILL_NAMES, aptitude } from './skills';
import { chapelStanding } from './settlement';
import * as Miasma from './miasma';
import * as Oath from './oath';

export type Lean = 'fight' | 'tend' | 'rite' | 'carry';
export const LEANS: readonly Lean[] = ['tend', 'fight', 'rite', 'carry'];
export const LEAN_NAMES: Record<Lean, string> = { fight: '戦う', tend: '村を育てる', rite: '弔う', carry: '運ぶ' };

type Kind = Exclude<BirthKind, 'legacy'>;

/** 生まれの型の向き（よくある生まれは、どの向きにもなれる）。 */
const KIND_LEAN: Partial<Record<Kind, Lean>> = {
  priest: 'rite', foundling: 'rite', infected: 'rite', apprentice: 'fight', scion: 'fight', pioneer: 'tend', orphan: 'carry',
};
const COMMON: Kind[] = ['farmer', 'hunter', 'gatherer', 'carpenter'];

/** 集落の大人に、その務めの人がもういるか。 */
function hasJob(g: Game, s: Settlement, job: Job): boolean {
  return g.rOf(s).some((r) => r.job === job && r.age >= 15);
}

function palisaded(g: Game, s: Settlement): boolean {
  return g.bOf(s).some((b) => b.type === 'palisade' && b.progress >= 1);
}

/** 穢れた地（主が起きている・穢れが残る）が近いか。いちばん近い物を返す。 */
function taintNear(g: Game, s: Settlement, r: number): { name: string; d: number } | null {
  let best: { name: string; d: number } | null = null;
  for (const o of g.world.sites) {
    if (!Miasma.sourceUp(g, o) && Miasma.miasma(g, o) <= 0) continue;
    const d = dist(o.x, o.y, s.x, s.y);
    if (d < r && (!best || d < best.d)) best = { name: o.name, d };
  }
  return best;
}

/**
 * その集落で、その向きの候補が就ける務め（null は就けない）。村を育てる向きは家の仕事なので undefined（realize が決める）。
 * 弔う・運ぶの務めは、その集落にまだいない物だけ（一つの集落に二人目を置かない）。
 */
function leanJob(g: Game, s: Settlement, lean: Lean, kind: Kind, rng: Rng): Job | undefined | null {
  switch (lean) {
    case 'tend': return undefined;
    // 鍛冶屋の徒弟は、家の仕事（鍛冶屋）のまま戦う向き（武具を打つ生き方。ユーザーと決めた）。
    case 'fight': return kind === 'apprentice' ? undefined : palisaded(g, s) ? 'watchman' : null;
    case 'rite': {
      const fits: Job[] = [];
      if (!hasJob(g, s, 'gravekeeper') && g.bOf(s).some((b) => b.type === 'graveplot')) fits.push('gravekeeper');
      if (!hasJob(g, s, 'exorcist') && (s.kind === 'abbey' || taintNear(g, s, 900))) fits.push('exorcist');
      if (!hasJob(g, s, 'bellringer') && chapelStanding(g, s)) fits.push('bellringer');
      // 司祭の子と捨て子は、家の仕事（司祭）も弔う向き。
      if (kind === 'priest' || kind === 'foundling') return fits.length ? rng.pick(fits) : undefined;
      return fits.length ? rng.pick(fits) : null;
    }
    case 'carry': {
      const others = g.settlements.some((o) => !o.fallen && !o.holy && o !== s && dist(o.x, o.y, s.x, s.y) < 2600);
      return !hasJob(g, s, 'peddler') && others ? 'peddler' : null;
    }
  }
}

/** 生まれで集落が決まる型（司祭の子・開拓者の子・捨て子）の集落。それ以外は undefined（どこでもよい）。 */
function kindPlace(g: Game, kind: Kind): Settlement[] | undefined {
  const live = g.settlements.filter((s) => !s.fallen && !s.holy);
  const priestIn = (s: Settlement) => g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15);
  if (kind === 'priest') return live.filter(priestIn).slice(0, 1);
  if (kind === 'foundling') return live.filter((s) => s.kind === 'abbey' && priestIn(s)).slice(0, 1);
  if (kind === 'pioneer') {
    const camp = live.find((s) => g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1).length <= 1 && !palisaded(g, s));
    return camp ? [camp] : [];
  }
  return undefined;
}

/** 落ち着いた集落（よくある生まれの置き場所。野営地は開拓者の子だけ）。落ち着いた集落が一つもなければ、残っている集落のどこでも。 */
function settled(g: Game): Settlement[] {
  const live = g.settlements.filter((s) => !s.fallen && !s.holy);
  const calm = live.filter((s) => g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1).length > 1 || palisaded(g, s));
  return calm.length ? calm : live;
}

export interface CandidateCard {
  name: string;
  sex: 'm' | 'f';
  age: number;
  birth: string;
  rarity: Rarity;
  hard: string;
  place: string;
  /** 守りの固さ（柵・騎士・見張り）。 */
  defense: string;
  /** 近くの穢れ。 */
  taint: string;
  family: string[];
  job: string;
  apt: string[];
}

export interface Candidate {
  kind: Kind;
  lean: Lean;
  age: number;
  sid: number;
  job?: Job;
  /** 置く時の乱数のシード（選んだ時に同じ人を置き直す）。 */
  seed: number;
  /** はじめての人向けの印。 */
  mark?: boolean;
  card: CandidateCard;
}

interface Plan { kind: Kind; lean: Lean; sid: number; job?: Job; age: number; seed: number; mark?: boolean }

/** 一人の候補の置き方を決める（置けなければ null）。used は、ほかの候補がもう使った集落。 */
function plan(g: Game, rng: Rng, lean: Lean, kind: Kind, first: boolean, used: Set<number>, avoid: Set<number> = new Set()): Plan | null {
  const forced = kindPlace(g, kind);
  const pool = (forced ?? settled(g)).filter((s) => !avoid.has(s.id));
  const opts: { s: Settlement; job: Job | undefined; w: number }[] = [];
  for (const s of pool) {
    const job = leanJob(g, s, lean, kind, rng);
    if (job === null) continue;
    // 重み（一様にしない）：まだ候補のいない集落、戦う向きは穢れの近い集落、弔う向きは修道院を重く。
    let w = used.has(s.id) ? 0.25 : 1;
    if (lean === 'fight' && taintNear(g, s, 1500)) w *= 2;
    if (lean === 'rite' && s.kind === 'abbey') w *= 2;
    opts.push({ s, job, w });
  }
  if (!opts.length) return null;
  let x = rng.next() * opts.reduce((a, o) => a + o.w, 0);
  let pick = opts[opts.length - 1];
  for (const o of opts) { x -= o.w; if (x <= 0) { pick = o; break; } }
  let age = drawAge(rng, first, kind);
  // 務めに就いているのは大人になった後（15 歳は成人の日に務めを選ぶ）。
  if (pick.job && age < 16) age = 16;
  return { kind, lean, sid: pick.s.id, job: pick.job, age, seed: rng.int(1, 0x7fffffff) };
}

/** 初めての人向けの印を付けられる集落（柵が閉じ、騎士がいる。昼の仕事から仕組みを覚え、最初の夜と大群を住民と越えられる）。 */
function sheltered(g: Game, s: Settlement | undefined): boolean {
  return !!s && palisaded(g, s) && Oath.knightsOf(g, s).length > 0;
}

/** 候補の置き方を決める（まだ世界に置かない）。 */
function plans(g: Game, rng: Rng, first: boolean): Plan[] {
  const leans = rng.shuffle([...LEANS]);
  // たまに・まれは一つの画面に一人まで（候補ごとに重みで引くと、型の数が多いたまにの方が、よくある生まれより目につく）。
  // 初めての時は、よくある生まれだけ（厳しい始まりでつまずかせない。選ぶ楽しさは向きと集落の違いで残す）。
  const rare = !first && available(g, 'scion') && rng.chance(0.1);
  const uncommon = !first && !rare && rng.chance(0.5);
  const odd: Kind[] = (Object.keys(BIRTHS) as Kind[]).filter((k) => BIRTHS[k].rarity === (rare ? 'rare' : 'uncommon') && available(g, k));
  const oddKind = rare || uncommon ? (odd.length ? rng.pick(odd) : null) : null;
  const out: Plan[] = [];
  const used = new Set<number>();
  let oddDone = !oddKind;
  // 変わった生まれの向きの候補を先に作る（その向きで置けなければ、よくある生まれのまま）。
  const order = oddKind ? [KIND_LEAN[oddKind]!, ...leans.filter((l) => l !== KIND_LEAN[oddKind])] : leans;
  for (const lean of order) {
    let p: Plan | null = null;
    if (!oddDone && KIND_LEAN[oddKind!] === lean) {
      p = plan(g, rng, lean, oddKind!, first, used);
      if (p) oddDone = true;
    }
    if (!p) {
      // 初めての時の、村を育てる向き：柵が閉じ騎士のいる集落に置いて、印を付ける。
      if (first && lean === 'tend') {
        const notSheltered = new Set(g.settlements.filter((s) => !sheltered(g, s)).map((s) => s.id));
        p = plan(g, rng, lean, rng.pick(COMMON), first, used, notSheltered);
        if (p) p.mark = true;
      }
      if (!p) p = plan(g, rng, lean, rng.pick(COMMON), first, used);
    }
    if (!p) continue;
    used.add(p.sid);
    out.push(p);
  }
  // 三人に満たなければ、別の集落の同じ向きの候補で埋める。
  for (const lean of leans) {
    if (out.length >= 3) break;
    const same = new Set(out.filter((p) => p.lean === lean).map((p) => p.sid));
    if (!same.size) continue;
    const p = plan(g, rng, lean, rng.pick(COMMON), first, used, same);
    if (p) { used.add(p.sid); out.push(p); }
  }
  // 別の集落にも置けなければ（集落が一つしか残っていない）、同じ集落・同じ向きの別の生まれで埋める（候補は三人から）。
  for (let i = 0; out.length > 0 && out.length < 3 && i < 6; i++) {
    const p = plan(g, rng, out[i % out.length].lean, rng.pick(COMMON), first, used);
    if (p) out.push(p);
  }
  // 並びは向きの順（画面で、毎回同じ所に同じ向きがある）。
  return out.sort((a, b) => LEANS.indexOf(a.lean) - LEANS.indexOf(b.lean));
}

// ---- 試しに置いて、戻す ----

/**
 * 置く前の世界のコピー（realize が書き換える物だけ）。住民は、置く集落に暮らす人だけをコピーする（realize が手を入れるのは、その集落の親・連れ合い・
 * 親方・司祭と、新しく加える人だけ。長く続いた世界の全員を候補ごとにコピーすると重い）。
 * 記録の一覧は長さではなく中身ごとコピーする（上限を超えると先頭から捨てるので、長さでは戻せない）。
 */
interface Snap {
  n: number;
  res: [Resident, Resident][];
  nextId: number;
  rng: number;
  lore: string[];
  log: Game['log'];
  newLog: Game['newLog'];
  chronicle: Game['chronicle'];
  toasts: string[];
}

function snap(g: Game, sid: number): Snap {
  return {
    n: g.residents.length, res: g.residents.filter((r) => r.sid === sid).map((r) => [r, structuredClone(r)]), nextId: g.nextId, rng: g.rng.state,
    lore: [...g.loreSeen], log: [...g.log], newLog: [...g.newLog], chronicle: [...g.chronicle], toasts: [...g.toasts],
  };
}

/** 一覧の中身をコピーに戻す（一覧そのものは、ほかの所が持っているかもしれないので取り替えない）。 */
function refill<T>(a: T[], b: T[]): void {
  a.length = 0;
  a.push(...b);
}

/**
 * コピーへ戻す。住民は同じ物のまま、変わった項目だけをコピーに戻す（務め・旅・倒れた様子などの持ち物を、ほかの所が持っているかもしれないので、
 * 変わっていない物は取り替えない）。
 */
function restore(g: Game, s: Snap): void {
  for (const r of g.residents.splice(s.n)) g.forgetResident(r.id);
  for (const [live, was] of s.res) {
    const r = live as unknown as Record<string, unknown>, o = was as unknown as Record<string, unknown>;
    for (const k of Object.keys(r)) if (!(k in o)) delete r[k];
    for (const k of Object.keys(o)) if (JSON.stringify(r[k]) !== JSON.stringify(o[k])) r[k] = o[k];
  }
  g.nextId = s.nextId;
  g.rng.state = s.rng;
  refill(g.loreSeen, s.lore);
  refill(g.log, s.log);
  refill(g.newLog, s.newLog);
  refill(g.chronicle, s.chronicle);
  refill(g.toasts, s.toasts);
  g.residentsChanged();
}

/**
 * 候補を置く（選んだ時と、見せる物を拾う時の両方）。名前などは世界の乱数（g.rng）でも引くので、候補ごとのシードから世界の乱数を
 * 決め直す（どの候補も置く前の世界から同じ乱数で置くと、同じ名前が並ぶ）。いまの世界の乱数の進みには寄せない（画面を開き直すまでに
 * 世界の乱数が進んでいても、同じ候補になるように）。
 */
function place(g: Game, p: Plan): Resident {
  g.rng.state = Math.imul(p.seed, 0x9e3779b1) >>> 0 || 1;
  return realize(g, p.kind, p.age, new Rng(p.seed), { sid: p.sid, job: p.job });
}

function cardOf(g: Game, r: Resident, p: Plan): CandidateCard {
  const def = BIRTHS[p.kind];
  const s = g.settlement(r.sid)!;
  const knights = Oath.knightsOf(g, s).length;
  const watch = g.rOf(s).filter((o) => o.job === 'watchman' && o.age >= 15 && o !== r).length;
  const defense = palisaded(g, s)
    ? `柵が閉じている。${knights ? '騎士がいる。' : '騎士はいない。'}${watch ? `見張り${watch}人。` : ''}`
    : `柵はない。${knights ? '騎士がいる。' : ''}`;
  const t = taintNear(g, s, 1500);
  const taint = t ? `近くに穢れた地（${t.name}）` : '穢れた地は遠い';
  const family: string[] = [];
  for (const id of r.parents) {
    const o = g.resident(id);
    if (o) family.push(`${o.sex === 'm' ? '父' : '母'}${o.alive ? `（${personLabel(o.age, o.job, o.sex, o.role)}）` : '（故人）'}`);
  }
  if (!r.parents.some((id) => id != null)) family.push('親はいない');
  const sp = g.resident(r.spouseId);
  if (sp) family.push(sp.alive ? `${sp.sex === 'm' ? '夫' : '妻'}` : `${sp.sex === 'm' ? '夫' : '妻'}（故人）`);
  const kids = r.children.map((id) => g.resident(id)).filter((o): o is Resident => !!o && o.alive);
  if (kids.length) family.push(`子${kids.length}人`);
  if (r.parents.some((id) => g.resident(id)?.alive && g.resident(id)?.infectedDay != null)) family.push('親が噛まれている');
  const job = r.age < 16 ? 'まだ務めはない（成人の日に選ぶ）' : JOB_NAMES[r.job];
  const apt = SKILLS.filter((id) => aptitude({ ...r, age: 20 }, id) > 1).map((id) => SKILL_NAMES[id]);
  return { name: r.name, sex: r.sex, age: Math.floor(r.age), birth: def.name, rarity: def.rarity, hard: def.hard, place: s.name, defense, taint, family, job, apt };
}

/** 候補を作る（世界は変えない）。first は初めて遊ぶプレイヤーの最初の一生。 */
export function candidates(g: Game, first: boolean, seed: number): Candidate[] {
  const rng = new Rng(seed >>> 0);
  const ps = plans(g, rng, first);
  const names = new Set<string>();
  const out: Candidate[] = [];
  for (const p of ps) {
    // 名前は世界の名前の残りから引くので、候補どうしで重なることがある。重なればシードを変えて置き直す（同じ名の二人を並べない）。
    for (let tries = 0; tries < 6; tries++) {
      const before = snap(g, p.sid);
      const r = place(g, p);
      const card = cardOf(g, r, p);
      restore(g, before);
      if (!names.has(card.name) || tries === 5) { names.add(card.name); out.push({ ...p, card }); break; }
      p.seed = (p.seed * 48271 + 11) % 0x7fffffff || 1;
    }
  }
  return out;
}

/** 世界の一日目の候補のシード（世界のシードから）。 */
export function firstSeed(g: Game): number {
  return g.world.seed ^ 0x51ed27a3;
}

/** 死んだ後に「生まれを選ぶ誰か」を選んだ時の候補のシード（その日と、亡くなった人から）。 */
export function laterSeed(g: Game): number {
  return (g.world.seed ^ 0x2f6e2b1) + g.clock.day * 7 + (g.lifeOver?.rid ?? 0);
}

/** 選んだ候補を世界に置く（見せた時と同じ人になる）。主人公にするのは呼ぶ側（birth.beginAs）。 */
export function realizeCandidate(g: Game, c: Candidate): Resident {
  return place(g, c);
}
