// 節目の問い（設計書 §26 K）。5・15・30 歳で、立ち止まって振り返る短い問いを出す。
//   答えは振り返りに残り、その後の小さな出来事の出方（何を大事にするか）に少しだけ効く。正解はない。
//   選択肢は、その人の一生で本当にあったこと（家族・集落・出来事）から作る（§15 の 5）。
//   寿命が 40 歳前後になったので、45・60 歳の問いはやめた（出来事をきっかけにした問いに変えるのは、あとで。§33 の 6）。
//   5 歳の問いは、これまでの歩み（birth.childhood）の中で答える。
import type { Game } from './game';
import type { Resident, ValueId } from './types';
import { townLabel } from '../world/history';

export const MILESTONE_AGES = [5, 15, 30];

export interface Choice {
  label: string;
  value: ValueId;
}

export interface Question {
  age: number;
  q: string;
  choices: Choice[];
}

function family(g: Game, r: Resident) {
  const get = (id: number | null) => (id == null ? undefined : g.resident(id));
  const parents = r.parents.map(get).filter((p): p is Resident => !!p);
  const spouse = get(r.spouseId);
  const kids = r.children.map(get).filter((p): p is Resident => !!p);
  return { parents, spouse, kids, mother: parents.find((p) => p.sex === 'f'), father: parents.find((p) => p.sex === 'm') };
}

/** その年の問い。 */
export function questionFor(g: Game, r: Resident, age: number): Question {
  const f = family(g, r);
  const s = g.settlement(r.sid);
  const home = s?.name ?? 'この集落';
  const ch: Choice[] = [];
  switch (age) {
    case 5: {
      const p = f.mother ?? f.father;
      ch.push({ label: p ? `${p.sex === 'f' ? '母' : '父'}の${p.name}が口ずさむ歌` : '誰かが口ずさんでいた歌', value: 'family' });
      ch.push({ label: '朝と夕べの、聖堂の鐘の音', value: 'faith' });
      ch.push({ label: '柵の外を、何かが歩く夜の音', value: 'duty' });
      const t = g.world.history.towns.find((o) => !o.home);
      ch.push({ label: `遠くに見えた、${t ? townLabel(t) + 'の' : '落ちた町の'}煙`, value: 'wander' });
      return { age, q: 'いちばん古い記憶は？', choices: ch };
    }
    case 15:
      ch.push({ label: f.parents.some((p) => p.alive) ? '家族のために' : '亡くした家族の分まで', value: 'family' });
      ch.push({ label: `${home}を守るために`, value: 'duty' });
      ch.push({ label: '祈りと弔いのために', value: 'faith' });
      ch.push({ label: 'まだ見ぬ土地を見るために', value: 'wander' });
      return { age, q: '大人になった。何のために生きる？', choices: ch };
    default: {
      if (f.spouse) ch.push({ label: `${f.spouse.name}と過ごした日々`, value: 'family' });
      else if (f.kids[0]) ch.push({ label: `${f.kids[0].name}の寝顔`, value: 'family' });
      else ch.push({ label: '家族の食卓', value: 'family' });
      ch.push({ label: `${home}の柵の内の暮らし`, value: 'duty' });
      const rite = r.record.find((n) => n.text.includes('弔'));
      ch.push({ label: rite ? '死者を弔ってきたこと' : '鐘の鳴る朝ごとの祈り', value: 'faith' });
      const seen = g.settlements.filter((o) => o.seen).length;
      ch.push({ label: seen > 1 ? `${seen}つの集落を見てきたこと` : '一度も柵の外を知らないこと', value: 'wander' });
      return { age, q: 'ここまでで、いちばん大事だったものは？', choices: ch };
    }

  }
}

/** 答える。 */
export function answer(g: Game, r: Resident, q: Question, i: number): void {
  const c = q.choices[i] ?? q.choices[0];
  if (!r.answers) r.answers = [];
  r.answers = r.answers.filter((a) => a.age !== q.age);
  r.answers.push({ age: q.age, q: q.q, a: c.label });
  if (!r.values) r.values = {};
  r.values[c.value] = (r.values[c.value] ?? 0) + 1;
  // 年の順に差し込む。5 歳の問いは、これまで（今の年までの思い出の行）を記した後に答えるので、後ろに足すと後の年の行より後に並ぶ。
  let at = r.record.length;
  while (at > 0 && (r.record[at - 1].age ?? -Infinity) > q.age) at--;
  r.record.splice(at, 0, { day: g.clock.day, age: q.age, text: `（${q.age}歳の問い）${q.q}――${c.label}。` });
  // 記録の上限（g.note と同じく、最初の行は残して古い方から）。
  if (r.record.length > 60) r.record.splice(1, r.record.length - 60);
}

/** いちばん大事にしていること（なければ undefined）。 */
export function mainValue(r: Resident): ValueId | undefined {
  let b: ValueId | undefined, bv = 0;
  for (const [k, v] of Object.entries(r.values ?? {}) as [ValueId, number][]) if (v > bv) { bv = v; b = k; }
  return b;
}

export const VALUE_NAMES: Record<ValueId, string> = { family: '家族', faith: '祈り', duty: '務め', wander: '旅' };

/** 15 歳で始まった人生か（始まった日に、まだ 16 にならない）。成人の節目の場面から始める（§33 の 22）。 */
export function startsAtAdulthood(g: Game, r: Resident): boolean {
  return r.age < 16 && g.life.since === g.clock.day;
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
