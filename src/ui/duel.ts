// 主に挑んだ後だけ地図から開く。命中と技の発動を混ぜず、装備を替えても過去の数は変えない。
import type { Game } from '../game/game';
import { BOSSES } from '../game/deep-bosses';
import type { Defeat } from '../game/duel';
import { FOES } from '../game/foes';
import { lastOpponent } from '../game/return-trip';
import { forecast } from '../game/skill-forecast';
import { SKILLS } from '../game/skills';
import { WOUND_NAMES, type Wound } from '../game/types';
import { btn, el, img } from './dom';
import { skillPrice } from './skill-support';
import { observed } from './duel-notes';
import { skillIcon } from './icons';
import { remembered, weakness } from './opponents';

const amount = (n: number) => n > 0 && n < 1 ? '1未満' : String(Math.round(n));

export function lastDuel(g: Game): Defeat | undefined {
  if (g.zone.id === 'home' && !g.horde && !g.lastFall?.raid) return g.lastFall?.duel;
}

export function matchDuel(g: Game, d: Defeat) {
  const last = lastOpponent(g);
  if (last?.kind === d.lord) return { id: 'last', foe: last };
  return remembered(g, d.lord);
}

function order(table: Defeat['wounds']): [Wound, number][] {
  return (Object.entries(table) as [Wound, number][]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]);
}

/** 弱い技の決めつけや、装備していなかった技の勧めは避ける。
 * 気力不足は押し直して断られた場合だけ。押しっぱなしで待つ時間から推測しない。 */
export function prepare(g: Game, d: Defeat) {
  const slot = (id: string) => g.skillBar.findIndex(s => s?.id === id);
  const short = Object.keys(d.short).filter(id => slot(id) >= 0).sort((a, b) => d.short[b] - d.short[a])[0];
  const reserve = d.bar.find(id => slot(id) >= 0 && SKILLS[id].tags.includes('guard') && (d.skills[id] ?? 0) <= 1);
  const id = short ?? reserve;
  if (id) {
    const { spirit } = forecast(g, id);
    if (spirit > 0 && spirit <= g.stats.spirit) {
      const price = `今の「${SKILLS[id].name}」に気力${skillPrice(spirit)}。`;
      const timing = !short && id === 'aegis' && d.skills.aegis && !d.ward
        ? '護りで防いだ傷はない。敵が振りかぶる時に唱えてみる。'
        : short ? '気力が戻るまで通常攻撃でつなぐ。' : '攻撃に使い切らず、一回分を残す。';
      return { slot: slot(id), note: price + timing };
    }
  }
  if (d.lingering > 0 && d.flasks > 0) return { note: '薬は残り火や腐りも消す。飲み始めに回避すると薬は口に届かない。' };
  if (d.flasks && d.seconds > 5) return { note: '重い一撃をよけた後は、反撃の代わりに薬を飲む隙がある。' };
  return undefined;
}

function damage(d: Defeat, dealt: boolean): HTMLElement {
  const values = order(dealt ? d.strikes : d.wounds);
  const total = values.reduce((n, q) => n + q[1], 0);
  const root = el('div', '', el('h3', '', dealt ? '主に与えた傷' : '受けた傷',
    el('span', 'total', amount(total))));
  for (const [t, n] of values) {
    const line = el('i');
    line.style.width = (n * 100 / total) + '%';
    const stopped = dealt && d.resisted[t];
    root.append(el('div', 'foe-loss', WOUND_NAMES[t], el('div', 'gash', line), el('span', '', amount(n))));
    if (stopped) root.append(el('div', 'small down', (stopped === n ? WOUND_NAMES[t] : 'うち ' + amount(stopped)) + 'に耐性が効いた'));
  }
  if (dealt && d.ailments) root.append(el('div', 'small', `うち火傷・出血・腐り　${amount(d.ailments)}`));
  if (!dealt && d.lingering) root.append(el('div', 'small', `うち残り火・腐り　${amount(d.lingering)}`));
  if (!dealt && (d.ward || d.skills.aegis)) root.append(el('div', d.ward ? 'small up' : 'small', `護りで防いだ傷　${amount(d.ward)}`));
  return root;
}

export function review(body: HTMLElement, g: Game, d: Defeat, acts: {
  compare(id: string): void;
  skills(id: string, slot: number): void;
  train(): void;
}): void {
  const match = matchDuel(g, d), plan = prepare(g, d), note = observed(d.lord, d.moves);
  const last = g.lastFall!, cause = last.cause, title = BOSSES[d.lord].title;
  const name = cause && (cause.name ?? FOES[cause.kind].name);
  const clock = d.seconds >= 60 ? `${Math.floor(d.seconds / 60)}分${d.seconds % 60}秒` : `${d.seconds}秒`;
  const blows = el('div', 'blows',
    el('div', 'balance', el('span', 'gold', title), el('span', '', `主の体力　残り ${d.remaining}%`), el('span', '', clock)),
    el('div', 'balance', el('span', '', ['致命傷', name, last.type && WOUND_NAMES[last.type]].filter(Boolean).join('　')),
      el('span', '', `薬 ${d.drinks}本使用　残り ${d.flasks}本`)),
    el('div', 'balance', `通常攻撃 ${d.swings}回　回避 ${d.dodges}回`, d.blocks ? el('span', 'up', `盾で受けた回数　${d.blocks}回`) : null),
    el('div', 'duel-damage', damage(d, false), damage(d, true)),
    el('div', 'small', '左は他の敵や地形も含む。右は自分や仲間の攻撃のみ。'),
    match && el('div', 'match', weakness(match.foe)));
  const lines = el('div', 'attempts', el('h3', '', '出した技'));
  const arts = el('div', 'duel-arts');
  for (const id of new Set([...d.bar, ...Object.keys(d.skills), ...Object.keys(d.short)])) {
    const n = d.skills[id] ?? 0, missed = d.short[id];
    arts.append(el('div', 'duel-art', img(skillIcon(id)),
      el('div', '', SKILLS[id].name, missed ? el('div', 'small down', `気力不足 ${missed}回`) : null),
      el('span', n ? '' : 'gold', n ? `${n}回` : '未使用')));
  }
  if (arts.childElementCount) lines.append(arts,
    el('div', 'small', '連撃で一回。指示と空振りも含む。',
      Object.keys(d.short).length ? '気力不足は押した時だけ数える。' : ''));
  else lines.append(el('div', 'small', '技の欄は空だった。'));
  if (plan) lines.append(el('div', 'counsel', plan.note));
  if (note) {
    const text = el('div', 'counsel', note); text.hidden = true;
    const toggle = btn(['主の動き', el('span', '', '手掛かりを読む')], () => {
      text.hidden = !text.hidden;
      toggle.setAttribute('aria-expanded', String(!text.hidden));
      toggle.lastElementChild!.textContent = text.hidden ? '手掛かりを読む' : 'たたむ';
      if (!text.hidden) text.scrollIntoView({ block: 'nearest' });
    }, 'trace');
    toggle.setAttribute('aria-expanded', 'false');
    blows.append(toggle, text);
  }
  const ledger = el('div', 'ledger', el('div', 'duel-columns', blows, lines));
  body.append(ledger, el('div', 'acts', match && btn('武器を比べる', () => acts.compare(match.id), 'main'),
    btn('技を選ぶ', () => acts.skills(match?.id ?? '', plan?.slot ?? 0)), btn('能力を見直す', acts.train)),
    el('div', 'small', '主の名が出てから倒れるまでの記録。次の遠出で消える。'));
}
