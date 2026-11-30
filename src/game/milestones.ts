// 節目の問い（設計書 §26 K）。5・15・30・45・60 歳で、立ち止まって振り返る短い問いを出す。
//   答えは振り返りに残り、その後の小さな出来事の出方（何を大事にするか）に少しだけ効く。正解はない。
//   選択肢は、その人の一生で本当にあったこと（家族・集落・出来事）から作る（§15 の 5）。
import type { Game } from './game';
import type { Resident, ValueId } from './types';
import { dist } from '../core/math';
import { SKILL_NAMES, best } from './skills';
import { altarUp } from './miasma';

export const MILESTONE_AGES = [5, 15, 30, 45, 60];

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
      ch.push({ label: `遠くに見えた、${t ? t.name + 'の' : '落ちた町の'}煙`, value: 'wander' });
      return { age, q: 'いちばん古い記憶は？', choices: ch };
    }
    case 15:
      ch.push({ label: f.parents.some((p) => p.alive) ? '家族のために' : '亡くした家族の分まで', value: 'family' });
      ch.push({ label: `${home}を守るために`, value: 'duty' });
      ch.push({ label: '祈りと弔いのために', value: 'faith' });
      ch.push({ label: 'まだ見ぬ土地を見るために', value: 'wander' });
      return { age, q: '大人になった。何のために生きる？', choices: ch };
    case 30: {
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
    case 45: {
      const young = f.kids.find((k) => k.alive && k.age < 15);
      ch.push({ label: young ? `${young.name}が大人になるのを見届けること` : '孫の顔を見ること', value: 'family' });
      const site = g.world.sites.filter((o) => altarUp(g, o) && s).sort((a, b) => dist(a.x, a.y, s!.x, s!.y) - dist(b.x, b.y, s!.x, s!.y))[0];
      ch.push({ label: site ? `${site.name}を鎮めること` : `${home}に石の壁を巡らせること`, value: 'duty' });
      const lost = f.parents.find((p) => !p.alive);
      ch.push({ label: lost ? `${lost.sex === 'f' ? '母' : '父'}の墓に、もう一度参ること` : '弔われずにいる者を弔うこと', value: 'faith' });
      ch.push({ label: '世界の果てを見ること', value: 'wander' });
      return { age, q: 'やり残したことは？', choices: ch };
    }
    default: {
      const heir = f.kids.find((k) => k.alive);
      const b = best(r);
      ch.push({ label: heir ? `${heir.name}に、${b ? SKILL_NAMES[b] + 'の技を' : '名を'}` : '誰かの記憶に、自分の名を', value: 'family' });
      ch.push({ label: `${home}に、明日の蓄えを`, value: 'duty' });
      ch.push({ label: 'この世界に、静かな墓をひとつ', value: 'faith' });
      ch.push({ label: '旅の話を、流れ者たちに', value: 'wander' });
      return { age, q: '誰に、何を遺したい？', choices: ch };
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
  r.record.push({ day: g.clock.day, age: q.age, text: `（${q.age}歳の問い）${q.q}――${c.label}。` });
}

/** いちばん大事にしていること（なければ undefined）。 */
export function mainValue(r: Resident): ValueId | undefined {
  let b: ValueId | undefined, bv = 0;
  for (const [k, v] of Object.entries(r.values ?? {}) as [ValueId, number][]) if (v > bv) { bv = v; b = k; }
  return b;
}

export const VALUE_NAMES: Record<ValueId, string> = { family: '家族', faith: '祈り', duty: '務め', wander: '旅' };
