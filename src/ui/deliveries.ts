import type { Item } from '../game/types';
import type { Game } from '../game/game';
import { knownOrder, promised, type Order } from '../game/orders';
import { artStep } from '../game/relic-arts';
import { SKILLS } from '../game/skills';
import { FAMILY_NAMES } from '../game/types';
import { BASES } from '../game/gear';
import { UNIQUES } from '../game/uniques';
import type { Wish } from '../game/leads';
import { VIRTUES } from '../game/properties';
import { WINGS } from '../world/gen/sites/wing';
import { el, btn } from './dom';

const label = (q: Order) => BASES[q.base].name + '　' + q.pair.map(id => VIRTUES[id].label).join(' ＋ ');

export function requirement(g: Game, q: Order) {
  if (q.token) {
    const u = UNIQUES[q.token.unique];
    if (g.boss?.boss === q.boss) return q.active
      ? `「${u.name}」に気づいた。持ち替えても、すでに構えは変わった。`
      : `「${u.name}」を見せずに対面した。仕切り直せば選べる。`;
    const place = q.active ? '装備中' : g.items.some(i => i.unique === u.id) ? '袋の中' : '鍛冶場で作れる';
    return `「${u.name}」を身につけて主に会う（${place}）。`;
  }
  return `${WINGS[q.zone].owner}の一団を残して、先に主を討つ。`;
}

export function showOrder(g: Game, open: (w: Wish) => void, compare: (it: Item) => void, skills: (it: Item) => void): HTMLElement | null {
  const q = knownOrder(g, g.zone.id);
  if (!q) return null;
  if (!q.token && q.lost)
    return el('div', 'pair-trail small', el('div', '', WINGS[q.zone].fell), '仕事場を止めた。戦いを始める時、主の体力が15％減る。');
  const extra = q.token ? '主の記憶に残る品' : '仕事場からの届け物';
  const head = el('h3', '', extra);
  if (q.lost) return el('div', 'pair-trail', head, el('div', 'small', requirement(g,q)));
  const box = el('div', 'pair-trail', head, el('div', 'small', requirement(g,q)),
    el('div', '', q.risk),
    el('div', 'small', '討つと、この細工がそろった逸品をもう一つ。'),
    btn(label(q), () => open(promised(q)), 'gold delivery'));
  if (!q.token && !g.boss) box.append(el('div','small','仕事場を先に潰せば、主の体力と技が弱まる。固有品と通常の逸品は残る。'));
  if (q.token && !q.active && !g.boss) {
    const it = g.items.find(i => i.unique === q.token!.unique);
    if (it) {
      const u = UNIQUES[q.token.unique];
      box.append(btn('袋の「' + u.name + '」を比べる', () => compare(it), 'delivery'));
    }
  }
  if (q.token && q.active && !g.boss) {
    const it = Object.values(g.gear).find(i => i?.unique === q.token!.unique);
    const u = UNIQUES[q.token.unique];
    if (it && u.skill) {
      const step = artStep(g,u.skill);
      const title = step.kind==='ready' ? '技 ' + (step.slot+1) + ' にセット済み' :
        step.kind==='weapon' ? FAMILY_NAMES[step.family] + 'で使える' :
        step.kind==='learn' ? 'レベル ' + step.level + ' から' : '技を選ぶ';
      box.append(btn('「' + SKILLS[u.skill].name + '」　' + title, () => skills(it), 'delivery lesson'));
    } else if (it) box.append(el('div','small',u.text));
  }
  return box;
}

/** 最初に用件を一言。詳しい手順を移動や戦闘の最中に読ませない。 */
export function atDoor(g: Game, key: string): string {
  const q = knownOrder(g, g.zone.id);
  if (!q || q.lost) return '';
  return '　' + key + ' 地図で' + (q.token ? '遺品' : '届け物') + 'を確認';
}
