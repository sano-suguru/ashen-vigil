// 生まれの問い（設計書 §26 K）。一生を始める時に二つだけ問う。年齢を迎えて問う形はやめた（人生の途中の問いが強さに効くと、答えが損得の計算になる）。
//   - 「いちばん古い記憶は？」（これまでの早送りの五つの年）：向き（戦う・村を育てる・弔う・運ぶ）一つに一つの選択肢で、伸びやすい技が一つ決まる。
//   - 「何のために生きる？」（今の年に着いた所。15 歳は成人の日）：家族・旅は縁の一人、守る・祈りは始まりの持ち物。
//   選択肢の文は、その人の一生で本当にあったこと（家族・集落・歴史）から作る（§15 の 5）。
//   答えは何を大事にするか（家族・祈り・務め・旅）に数え、小さな出来事の出方と手帳に効く。
import type { Game } from './game';
import type { Resident, SkillId, ValueId } from './types';
import type { Job } from '../art/kinds';
import type { Lean } from './candidates';
import { townLabel } from '../world/history';
import { JOB_SKILL } from './skills';
import { personLabel } from './lines';
import * as Hero from './hero';
import { AGE_DAYS } from './time';

/** 「いちばん古い記憶は？」を問う年（これまでの早送りで止まる年）。 */
export const MEMORY_AGE = 5;

export type QuestionId = 'memory' | 'purpose';

/** 「何のために生きる？」の答えで得る物。 */
export type Gift = 'kinBond' | 'farBond' | 'shield' | 'herb';

export interface Choice {
  label: string;
  value: ValueId;
  /** 古い記憶の向きと、伸びやすくなる技。 */
  lean?: Lean;
  skill?: SkillId;
  gift?: Gift;
}

export interface Question {
  id: QuestionId;
  age: number;
  q: string;
  choices: Choice[];
}

/** 「祈りと弔いのために」で持って始める薬草の数・縁の人がいない時に代わりに持つ食べ物の数。 */
export const GIFT_HERBS = 2;
export const GIFT_FOOD = 4;

const TEND_DEED: Partial<Record<Job, string>> = {
  farmer: '畑を耕す', gatherer: '薪を背負って帰る', hunter: '弓の弦を張る', carpenter: '槌を振るう', blacksmith: '炉に鉄を入れる', priest: '聖堂の畑を耕す',
};
const TEND_SKILLS: SkillId[] = ['farm', 'gather', 'hunt', 'build', 'smith'];

function family(g: Game, r: Resident) {
  const get = (id: number | null) => (id == null ? undefined : g.resident(id));
  const parents = r.parents.map(get).filter((p): p is Resident => !!p);
  return { parents, mother: parents.find((p) => p.sex === 'f'), father: parents.find((p) => p.sex === 'm') };
}

/** 幼い日に仕事をしていた大人（親。徒弟は鍛冶屋の親方、捨て子は育ての司祭）。 */
function elder(g: Game, r: Resident): { who: string; job: Job; id?: number } | null {
  const s = g.settlement(r.sid);
  if (r.birth === 'apprentice') return { who: '親方', job: 'blacksmith' };
  if (r.birth === 'foundling') {
    const pr = s ? g.rOf(s).find((o) => o.job === 'priest' && o.age >= 15 && o.id !== r.id) : undefined;
    return { who: pr ? `司祭の${pr.name}` : '司祭', job: 'priest' };
  }
  const { parents } = family(g, r);
  const p = parents.find((o) => o.job !== 'none' && TEND_DEED[o.job]) ?? parents.find((o) => o.job !== 'none');
  return p ? { who: `${p.sex === 'f' ? '母' : '父'}の${p.name}`, job: p.job, id: p.id } : null;
}

/** 「いちばん古い記憶は？」。向き一つに一つ（§26 K）。 */
export function memoryQuestion(g: Game, r: Resident): Question {
  const ch: Choice[] = [];
  // 村を育てる：幼い日に見た大人の仕事。技はその仕事の技（なければ集める）。
  const e = elder(g, r);
  const sk = e ? JOB_SKILL[e.job] : undefined;
  const tendSkill = sk && TEND_SKILLS.includes(sk) ? sk : sk === 'rite' ? 'farm' : 'gather';
  ch.push({ label: e ? `${e.who}が${TEND_DEED[e.job] ?? '働く'}背中` : '誰かが畑を耕す背中', value: 'family', lean: 'tend', skill: tendSkill });
  // 戦う：夜の音。
  ch.push({ label: '柵の外を、何かが歩く夜の音', value: 'duty', lean: 'fight', skill: 'fight' });
  // 弔う：家族を弔った鐘（生まれてから五つの年までに亡くした親がいれば。それより後の死は、まだ覚えていない）。
  const { parents } = family(g, r);
  const born = r.bornDay ?? 0;
  // 仕事の背中と同じ親は避ける（同じ人が二つの選択肢に並ばないように）。
  const gone = parents.filter((p) => !p.alive && (p.deathDay ?? 0) > born && (p.deathDay ?? 0) <= born + MEMORY_AGE * AGE_DAYS);
  const lost = gone.find((p) => p.id !== e?.id) ?? (gone.length && parents.length < 2 ? gone[0] : undefined);
  ch.push({ label: lost ? `${lost.sex === 'f' ? '母' : '父'}の${lost.name}を送る、弔いの鐘` : '朝と夕べの、聖堂の鐘の音', value: 'faith', lean: 'rite', skill: 'rite' });
  // 運ぶ：遠くの煙。
  const t = g.world.history.towns.find((o) => !o.home);
  ch.push({ label: `遠くに見えた、${t ? townLabel(t) + 'の' : '落ちた町の'}煙`, value: 'wander', lean: 'carry', skill: 'carry' });
  return { id: 'memory', age: MEMORY_AGE, q: 'いちばん古い記憶は？', choices: ch };
}

/** 「何のために生きる？」（§26 K）。 */
export function purposeQuestion(g: Game, r: Resident): Question {
  const { parents } = family(g, r);
  const home = g.settlement(r.sid)?.name ?? 'この集落';
  return {
    id: 'purpose', age: Math.floor(r.age), q: '何のために生きる？',
    choices: [
      { label: parents.some((p) => p.alive) ? '家族のために' : '亡くした家族の分まで', value: 'family', gift: 'kinBond' },
      { label: `${home}を守るために`, value: 'duty', gift: 'shield' },
      { label: '祈りと弔いのために', value: 'faith', gift: 'herb' },
      { label: 'まだ見ぬ土地を見るために', value: 'wander', gift: 'farBond' },
    ],
  };
}

/** 親・連れ合い・子・兄弟（縁は家族の外の人と結ぶ。兄弟は家族のための縁で別に選ぶ）。 */
function kinOf(r: Resident, o: Resident): boolean {
  if (r.parents.includes(o.id) || r.spouseId === o.id || r.children.includes(o.id)) return true;
  return o.parents.some((id) => id != null && r.parents.includes(id));
}

/** 縁にできる人：生きている大人で、主人公でなく、騎士の体で動いていない人。 */
function bondable(g: Game, r: Resident, o: Resident | undefined): o is Resident {
  const s = o ? g.settlement(o.sid) : undefined;
  return !!o && o !== r && o.alive && o.age >= 15 && !!s && !s.fallen && !s.holy && o.job !== 'knight' && o.id !== g.heroRid;
}

/** 家族のために：別の集落に暮らす兄弟、いなければ別の集落の、年の近い幼なじみ。 */
function kinBond(g: Game, r: Resident): { o: Resident; as: string } | null {
  const ps = r.parents.map((id) => g.resident(id)).filter((p): p is Resident => !!p);
  const sibs = [...new Set(ps.flatMap((p) => p.children))].map((id) => g.resident(id)).filter((o) => bondable(g, r, o) && o!.sid !== r.sid) as Resident[];
  if (sibs.length) {
    const o = sibs[0];
    return { o, as: o.sex === 'm' ? (o.age > r.age ? '兄' : '弟') : o.age > r.age ? '姉' : '妹' };
  }
  const near = g.residents.filter((o) => bondable(g, r, o) && !kinOf(r, o) && o.sid !== r.sid && Math.abs(o.age - r.age) <= 3).sort((a, b) => Math.abs(a.age - r.age) - Math.abs(b.age - r.age) || a.id - b.id);
  return near[0] ? { o: near[0], as: '幼なじみ' } : null;
}

/** 落ちた町から逃げ延びてきた人か（始まりの集落の人たち・陥落を生き延びた人）。 */
const FLED = /落ちた夜を生き延びた|逃げ延び/;

/**
 * まだ見ぬ土地のために：よその土地を知っている人。行商人、流れ着いた人、落ちた町から逃げ延びてきた人の順
 * （世界の一日目には行商人も流れ者もいないので、前の夜に町から逃げてきた人たちが残る）。
 */
function farBond(g: Game, r: Resident): { o: Resident; as: string } | null {
  const rank = (o: Resident) => (o.job === 'peddler' ? 0 : o.origin === 'wanderer' ? 1 : o.record.some((n) => FLED.test(n.text)) ? 2 : -1);
  const pool = g.residents.filter((o) => bondable(g, r, o) && !kinOf(r, o) && rank(o) >= 0);
  pool.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  const o = pool[0];
  return o ? { o, as: ['行商人', '流れ者', '落ち延びてきた人'][rank(o)] } : null;
}

/**
 * 答える前に見せる、その答えで得る物の一言（縁なら相手の名前。縁にできる人がいなければ、代わりの持ち物）。
 * 縁の人は答えた時と同じ決まりで選ぶので、見せた人と縁ができる。
 */
export function giftNote(g: Game, r: Resident, gift: Gift): string {
  if (gift === 'kinBond' || gift === 'farBond') {
    const b = gift === 'kinBond' ? kinBond(g, r) : farBond(g, r);
    if (b) return `${g.settlement(b.o.sid)?.name ?? ''}の${b.as}、${b.o.name}と縁がある`;
    return gift === 'kinBond' ? `縁のある人はいない。薬草を${GIFT_HERBS}つ持って始める` : `縁のある人はいない。旅の糧を${GIFT_FOOD}つ持って始める`;
  }
  return gift === 'shield' ? '補強した盾を持って始める' : `薬草を${GIFT_HERBS}つ持って始める`;
}

/** 答える。答えの効き（伸びやすい技・縁・持ち物）もここで決まる。主人公でない人に答えさせると持ち物は渡らない。 */
export function answer(g: Game, r: Resident, q: Question, i: number): string {
  const c = q.choices[i] ?? q.choices[0];
  if (!r.answers) r.answers = [];
  r.answers = r.answers.filter((a) => a.age !== q.age);
  r.answers.push({ age: q.age, q: q.q, a: c.label });
  if (!r.values) r.values = {};
  r.values[c.value] = (r.values[c.value] ?? 0) + 1;
  // 年の順に差し込む。古い記憶は、これまで（今の年までの思い出の行）を記した後に答えるので、後ろに足すと後の年の行より後に並ぶ。
  let at = r.record.length;
  while (at > 0 && (r.record[at - 1].age ?? 0) > q.age) at--;
  r.record.splice(at, 0, { day: g.clock.day, age: q.age, text: `（${q.q}）${c.label}。` });
  // 記録の上限（g.note と同じく、最初の行は残して古い方から）。
  if (r.record.length > 60) r.record.splice(1, r.record.length - 60);
  if (q.id === 'memory') { r.aptPlus = c.skill; return ''; }
  r.purpose = c.value;
  return give(g, r, c.gift);
}

/** 「何のために」の答えの物を渡す。知らせる文を返す。縁の人がいなければ、代わりの持ち物にする（§26 K）。 */
function give(g: Game, r: Resident, gift: Gift | undefined): string {
  const hero = r.id === g.heroRid;
  const k = g.body;
  if (gift === 'kinBond' || gift === 'farBond') {
    const b = gift === 'kinBond' ? kinBond(g, r) : farBond(g, r);
    if (b) {
      r.bondId = b.o.id;
      const place = g.settlement(b.o.sid)?.name ?? '';
      g.note(r, `${place}の${b.as}、${b.o.name}（${personLabel(b.o.age, b.o.job, b.o.sex, b.o.role)}）とは縁がある。`);
      g.note(b.o, `${r.name}とは縁がある。`);
      return `${place}の${b.as}、${b.o.name}とは縁がある。（手帳に載る）`;
    }
    // 縁にできる人がいない：家族のためなら薬草、旅のためなら食べ物を持って始める。
    gift = gift === 'kinBond' ? 'herb' : undefined;
    if (!gift) {
      if (hero) k.carrying.food = (k.carrying.food ?? 0) + GIFT_FOOD;
      return hero ? `旅の糧を${GIFT_FOOD}つ持っている。` : '';
    }
  }
  if (!hero) return '';
  if (gift === 'shield') {
    k.gear.shield = Math.max(k.gear.shield, 1);
    // 狩人は生まれの問いの前に弓と装備を持つ。持ち替えても補強が残るよう、本人の盾に反映する。
    const shield = r.outfit?.worn.shield;
    if (shield?.type === 'shield') shield.tier = k.gear.shield;
    return '補強した盾を持っている。';
  }
  if (gift === 'herb') {
    k.carrying.herb = (k.carrying.herb ?? 0) + GIFT_HERBS;
    return `薬草を${GIFT_HERBS}つ持っている。`;
  }
  return '';
}

/** 古い記憶に答えたか。 */
export function rememberedOldest(r: Resident): boolean {
  return (r.answers ?? []).some((a) => a.age === MEMORY_AGE);
}

/** 主人公がまだ答えていない生まれの問い（時が流れていない時。古い記憶が先）。 */
export function pendingQuestion(g: Game): QuestionId | null {
  const r = Hero.heroOf(g);
  if (!r || !r.alive || g.flowing || g.lifeOver) return null;
  if (!rememberedOldest(r)) return 'memory';
  if (r.purpose == null) return 'purpose';
  return null;
}

/** いちばん大事にしていること（なければ undefined）。 */
export function mainValue(r: Resident): ValueId | undefined {
  let b: ValueId | undefined, bv = 0;
  for (const [k, v] of Object.entries(r.values ?? {}) as [ValueId, number][]) if (v > bv) { bv = v; b = k; }
  return b;
}

export const VALUE_NAMES: Record<ValueId, string> = { family: '家族', faith: '祈り', duty: '務め', wander: '旅' };

/**
 * 15 歳で始まり、まだ務めを選んでいない人生か。成人の節目の場面から始め、分かれ道を選ぶ（§33 の 22）。
 * 始まった日では見ない（夜明け前に始まった人生は、生まれの問いに答える前に日が変わる）。
 */
export function startsAtAdulthood(r: Resident): boolean {
  return r.age < 16 && r.job === 'none';
}

/** 成人の節目の場面：集落の人に迎えられ、大人と認められる。いま生きている人の名前で書く（§15 の 5）。 */
export function comingOfAge(g: Game, r: Resident): string[] {
  const s = g.settlement(r.sid);
  const out = [`${s ? s.name + 'の' : ''}聖堂の前に、集落の人たちが集まった。`];
  const priest = s ? g.rOf(s).find((o) => o.job === 'priest' && o.age >= 15 && o.id !== r.id) : undefined;
  out.push(priest ? `司祭の${priest.name}が、${r.name}の額に灰で印をつけ、大人として迎えた。` : `皆が、${r.name}を大人として迎えた。`);
  const parent = r.parents.map((id) => g.resident(id)).find((p) => p?.alive);
  if (parent) out.push(`${parent.sex === 'm' ? '父' : '母'}の${parent.name}が、少し誇らしげにうなずいた。`);
  else out.push('見せたかった人たちは、もういない。');
  return out;
}
