import type { Game } from '../game/game';
import type { Item } from '../game/types';
import { afford } from '../game/base';
import { AIMS, affixRoom, change, changeCost, choices, engrave } from '../game/craft';
import { affixText, affixRange } from '../game/gear';
import { costRow } from './describe';
import { el, btn } from './dom';

/** 一枠の選択が戻せないので、候補と費用を見てから打てるようにする。 */
export function refit(g: Game, it: Item, pay: (ok: boolean) => void): HTMLElement {
  const cost = changeCost(g, it), options = el('div', 'forge-picks'), list = el('div'), room = affixRoom(it);
  const label = it.reworked != null ? '打ち替えられるのは、前に選んだ一枠だけ。' : '初めて打ち替えた一枠だけが、次からも選べる。';
  const frame = el('div', 'swap', el('h3', '', '数値の打ち替えと追加'), el('div', 'small',
    it.affixes.length ? label : '空いた枠に効果を追加できる。', '細工は替わらない。'), options, list);
  const add = (i: number | null, name: string) => {
    const mod = i !== null, verb = mod ? '打ち替える' : '追加する';
    const button = btn(name, () => {
      options.querySelector('.sel')?.classList.remove('sel'); button.classList.add('sel');
      const categories = el('div', 'forge-picks'), results = el('div', 'results');
      list.replaceChildren(el('h3', '', mod ? `${name}を打ち替える` : '空き枠に追加する'), categories, results);
      for (const a of AIMS) {
        const rolls = choices(it, i, a);
        if (!rolls.length) continue;
        const tag = btn(a.name, () => {
          categories.querySelector('.sel')?.classList.remove('sel'); tag.classList.add('sel');
          const rows = rolls.map(d => el('div', '', affixRange(d, it.level)));
          const ok = btn([verb, costRow(cost, g.store)], () => {
            pay(i === null ? engrave(g, it, a.id) : change(g, it, i, a.id));
          }, 'main', !afford(g.store, cost));
          results.replaceChildren(el('div', 'small', rolls.length > 1 ? '次のうち一つが付く。' : '次の効果が付く。'), ...rows, el('div', 'acts', ok));
          ok.scrollIntoView({ block: 'nearest' });
        }, 'chip');
        categories.append(tag);
      }
      if (!categories.children.length) list.append(el('div', 'small', 'この枠に付けられる効果はもうない。'));
      list.scrollIntoView({ block: 'nearest' });
    }, 'chip');
    options.append(button);
  };
  it.affixes.forEach(([q, v], i) => { if (it.reworked == null || it.reworked === i) add(i, affixText(q, v)); });
  if (room) add(null, `追加（空き ${room}）`);
  return frame;
}
