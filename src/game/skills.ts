// 技（設計書 §26 E）。行動そのもので育ち、上がるほど伸びにくい。住民も主人公も同じ仕組み。
//   伸び方：一回の練習で dv = A ×（1 − v/100）^3 × 倍率。目安は 20 まで数日・50 で 1 年ほど・80 で 10 年ほど（毎日その仕事をした時）。
//   倍率：子ども 1.5・老い 0.7、生まれと職業で伸びやすい技 1.5・伸びにくい技 0.6。使わない技は落ちない。
import type { Game } from './game';
import type { Resident, SkillId, BirthKind } from './types';
import type { Job } from '../art/pixels';

export const SKILLS: SkillId[] = ['farm', 'gather', 'hunt', 'build', 'smith', 'heal', 'rite', 'fight', 'carry', 'talk'];

export const SKILL_NAMES: Record<SkillId, string> = {
  farm: '耕す', gather: '集める', hunt: '狩る', build: '建てる', smith: '鍛える',
  heal: '治す', rite: '弔う', fight: '戦う', carry: '運ぶ', talk: '話す',
};

/** 30 と 60 でできるようになること（手帳と振り返りに出す）。 */
export const SKILL_UNLOCKS: Record<SkillId, [string, string]> = {
  farm: ['刈り入れが多くなる', '冬でも畑の世話ができる'],
  gather: ['一度に多く集める', '薬草が遠くからでも見分けられる'],
  hunt: ['獲物から多く肉を取る', '獣の居場所が地図に見える'],
  build: ['自分で建てる・直すのが速い', '掲示板で次に建てる物を選べる'],
  smith: ['鍛冶場で自分で武具を打てる', '少ない鉄で打てる'],
  heal: ['薬草なしでも傷を診られる', '薬草で感染を治せる'],
  rite: ['担いできた亡骸を自分で弔える', '祭壇のない地を清められる'],
  fight: ['骸骨兵の構えを崩しやすい', '振りが続けて出しやすい'],
  carry: ['運べる量が 12 に', '運べる量が 15 に・4 人を連れていける'],
  talk: ['ほかの集落の人にも頼み事ができる', '流れ者の迎え入れを決められる'],
};

/** 職業ごとに伸びやすい技（1.5 倍）と伸びにくい技（0.6 倍）。 */
const JOB_APT: Partial<Record<Job, { up: SkillId[]; down: SkillId[] }>> = {
  farmer: { up: ['farm', 'gather'], down: ['smith'] },
  gatherer: { up: ['gather', 'carry'], down: ['talk'] },
  hunter: { up: ['hunt', 'fight'], down: ['farm'] },
  carpenter: { up: ['build', 'gather'], down: ['hunt'] },
  blacksmith: { up: ['smith', 'build'], down: ['talk'] },
  priest: { up: ['rite', 'heal'], down: ['fight'] },
  watchman: { up: ['fight', 'talk'], down: ['farm'] },
  gravekeeper: { up: ['rite', 'gather'], down: ['talk'] },
  herbalist: { up: ['heal', 'gather'], down: ['fight'] },
  peddler: { up: ['carry', 'talk'], down: ['farm'] },
  bellringer: { up: ['talk', 'rite'], down: ['hunt'] },
  exorcist: { up: ['rite', 'fight'], down: ['farm'] },
};

/** 生まれで伸びやすい技・伸びにくい技（§26 A）。 */
const BIRTH_APT: Partial<Record<BirthKind, { up: SkillId[]; down: SkillId[] }>> = {
  farmer: { up: ['farm'], down: [] },
  hunter: { up: ['hunt'], down: [] },
  gatherer: { up: ['gather'], down: [] },
  carpenter: { up: ['build'], down: [] },
  priest: { up: ['rite', 'heal'], down: [] },
  apprentice: { up: ['smith'], down: [] },
  pioneer: { up: ['gather', 'build'], down: [] },
  orphan: { up: ['carry'], down: ['talk'] },
  infected: { up: ['heal'], down: ['talk'] },
  foundling: { up: ['rite', 'heal'], down: [] },
  scion: { up: ['fight'], down: [] },
  bound: { up: ['fight'], down: ['farm'] },
};

/** 練習一秒あたりの伸び（倍率 1・技 0 の時）。 */
export const GAIN_RATE = 0.11;
/** 一年、その仕事をした時の練習の秒（目安）。 */
export const YEAR_PRACTICE = 1400;

/**
 * v から、練習 p 秒（倍率を掛けた後）で育った後の技。dv/dp = A(1 − v/100)^3 を解いた形なので、
 * 一度に長く進めても（時が流れる時）細かく刻んだ時と同じになる。
 */
export function grown(v: number, p: number): number {
  const x0 = 1 / ((1 - Math.min(99.999, v) / 100) ** 2);
  const x = x0 + (2 * GAIN_RATE * p) / 100;
  return Math.min(100, 100 * (1 - 1 / Math.sqrt(x)));
}

export function skill(r: Resident | undefined, id: SkillId): number {
  return r?.skills?.[id] ?? 0;
}

/** 伸び方の倍率。 */
export function aptitude(r: Resident, id: SkillId): number {
  let m = r.age < 15 ? 1.5 : r.age >= 55 ? 0.7 : 1;
  const j = JOB_APT[r.job];
  if (j?.up.includes(id)) m *= 1.5;
  else if (j?.down.includes(id)) m *= 0.6;
  const b = r.birth ? BIRTH_APT[r.birth] : undefined;
  if (b?.up.includes(id)) m *= 1.5;
  else if (b?.down.includes(id)) m *= 0.6;
  return m;
}

/** 練習した（sec は練習の秒）。技が 30・60 を越えたら記録に残す。 */
export function practice(g: Game, r: Resident, id: SkillId, sec: number): void {
  if (sec <= 0 || !r.alive) return;
  const v = skill(r, id);
  if (v >= 100) return;
  // 周りから怖がられている間は、「話す」が育ちにくい（感染者の子・感染を匿った。§26 A・K）。
  const shun = id === 'talk' && (r.stigmaUntil ?? -1) > g.clock.day ? 0.5 : 1;
  const nv = grown(v, sec * aptitude(r, id) * shun);
  if (!r.skills) r.skills = {};
  r.skills[id] = nv;
  for (const [i, at] of [30, 60].entries()) {
    if (v < at && nv >= at) {
      g.note(r, `「${SKILL_NAMES[id]}」の技が身についてきた。（${SKILL_UNLOCKS[id][i]}）`);
      if (r.id === g.knight.rid) g.toasts.push(`「${SKILL_NAMES[id]}」が ${at} を越えた。${SKILL_UNLOCKS[id][i]}。`);
    }
  }
}

/** 取れ高・速さの倍率（住民の仕事）。技 0 で 0.8、ふつうの働き手（60 前後）で 1.0 ほど、100 で 1.08。 */
export function yieldMul(r: Resident | undefined, id: SkillId): number {
  return 0.8 + skill(r, id) * 0.0028;
}

/** 人々の技の平均の倍率（数字で進める集落の仕事）。 */
export function avgMul(list: Resident[], id: SkillId): number {
  if (!list.length) return 1;
  let t = 0;
  for (const r of list) t += yieldMul(r, id);
  return t / list.length;
}

/**
 * 夜明けごと：住民はその日の務めで技を磨く（主人公は自分の行いで磨くので、ここでは数えない）。
 * 子どもは家の仕事を手伝って、少しずつ覚える。
 */
export function daily(g: Game): void {
  const hero = g.heroRid;
  for (const r of g.residents) {
    if (!r.alive || r.id === hero || r.trip) continue;
    if (r.age >= 15) {
      const main = JOB_SKILL[r.job];
      if (main) practice(g, r, main, YEAR_PRACTICE / 8);
      const j = JOB_APT[r.job];
      if (j) for (const id of j.up) if (id !== main) practice(g, r, id, YEAR_PRACTICE / 40);
      if (r.sworn) practice(g, r, 'fight', YEAR_PRACTICE / 10);
    } else if (r.age >= 5) {
      const p = r.parents.map((id) => (id == null ? undefined : g.resident(id))).find((o) => o?.alive);
      const id = p ? JOB_SKILL[p.job] : undefined;
      if (id) practice(g, r, id, YEAR_PRACTICE / 40);
    }
  }
}

/** 練習した年月の分だけの技（始まりの住民・始まる前の歴史を生きた人に）。years 年、その仕事をした時の目安。 */
export function seed(r: Resident, id: SkillId, years: number): void {
  // 一年（昼 8 日・その半分ほどを仕事）を YEAR_PRACTICE 秒の練習とみなす。
  if (years <= 0) return;
  if (!r.skills) r.skills = {};
  r.skills[id] = Math.round(grown(skill(r, id), years * YEAR_PRACTICE * aptitude(r, id)));
}

/** 職業ごとの主な技。 */
export const JOB_SKILL: Partial<Record<Job, SkillId>> = {
  farmer: 'farm', gatherer: 'gather', hunter: 'hunt', carpenter: 'build', blacksmith: 'smith',
  priest: 'rite', watchman: 'fight', gravekeeper: 'rite', herbalist: 'heal', peddler: 'carry', bellringer: 'talk', exorcist: 'rite',
};

/** 始まりの住民に、年齢と職業から技を持たせる。 */
export function seedFromLife(r: Resident): void {
  const main = JOB_SKILL[r.job];
  const workYears = Math.max(0, Math.min(30, r.age - 15));
  if (main) seed(r, main, Math.max(1, Math.round(workYears * 0.3)));
  const j = JOB_APT[r.job];
  if (j) for (const id of j.up) if (id !== main) seed(r, id, Math.round(workYears * 0.1));
  if (r.age >= 15) seed(r, 'fight', 1);
  if (r.job === 'watchman') seed(r, 'fight', Math.round(workYears * 0.25));
}

/** 一番高い技。 */
export function best(r: Resident): SkillId | null {
  let b: SkillId | null = null, bv = 0;
  for (const id of SKILLS) if (skill(r, id) > bv) { bv = skill(r, id); b = id; }
  return b;
}
