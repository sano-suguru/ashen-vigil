import type { Game } from '../game/game';
import type { Item, StatKey } from '../game/types';
import { afford } from '../game/base';
import { AIMS, affixRoom, canRefit, temper, temperCost, tempered, change, changeCost, choices, engrave, forgeCost, inlay, inlays, wishInlay } from '../game/craft';
import { VIRTUES } from '../game/properties';
import { replaced } from './inventory';
import { changeLabel, changeUnit, affixText, affixRange, shownValue, itemTotals, overlaps, workedPlain } from '../game/gear';
import { costRow } from './describe';
import { el, btn } from './dom';

function amount(key: StatKey, n: number): string {
  return shownValue(key, n) + changeUnit(key);
}

/** 袋の品も装備中の品も、この一品を鍛えた前後を比べる。防具は元の防御力と追加分を合算する。 */
export function improvement(g: Game, it: Item, pay: (ok: boolean) => void): HTMLElement {
  const next = tempered(it, g.level), cost = temperCost(g, it), now = itemTotals(it);
  const panel = el('div', 'reheat'), rows = el('div', 'changes small');
  for (const [k, n] of itemTotals(next)) {
    const before = amount(k, now.get(k) ?? 0), after = amount(k, n);
    if (before === after) continue;
    // 小さい書体では数字が半角。長い名に二列を使い、語尾だけが次の行へ落ちるのを防ぐ。
    const name = changeLabel(k), wide = name.length * 2 + before.length + after.length > 28;
    rows.append(el('div', wide ? 'gain wide' : 'gain', el('span', '', name), el('span', '', before, el('span', 'up', ' → ' + after))));
  }
  const room = affixRoom(next) - affixRoom(it);
  if (room > 0) rows.append(el('div', 'gain', '数値の空き枠', el('span', 'up', '+' + room)));
  if (rows.childElementCount) panel.append(el('div', 'small gold', '鍛える前 → 鍛えた後'), rows);
  else panel.append(el('div', 'small', it.unique ? '今は数値が変わらない。' : '今の数値は変わらない。打ち替えと追加は新しいレベルで行う。'));
  panel.append(btn([el('span', 'nm', `レベル ${g.level} まで鍛える`), costRow(cost, g.store)],
    () => pay(temper(g, it)), 'main', !afford(g.store, cost) || (!rows.childElementCount && !!it.unique)));
  return panel;
}

/** 一度きりの追加。元の細工と合わせた結果と、他の部位との重複を確定前に見せる。 */
function extraGift(g: Game, it: Item, pay: (ok: boolean) => void): HTMLElement {
  const frame = el('div', 'swap inlay'), gifts = inlays(it), first = VIRTUES[it.virtues[0]].label;
  if (!gifts.length) {
    frame.append(el('div', 'small', it.virtues.length > 1 ? '基本の細工を追加済み。' : '空き枠がないため、基本の細工は足せない。'));
    return frame;
  }
  const menu = el('div', 'forge-picks'), show = el('div', 'results');
  const cost = forgeCost(g), other = overlaps(g.gear, replaced(g, it) ?? it);
  frame.append(el('h3', '', '細工を足す'), el('div', 'small', '数値の空き枠を一つ使う。一度決めると替えられない。'), menu, show);
  const wanted = wishInlay(it, g.wish);
  for (const gift of gifts) {
    const b = btn(gift === wanted ? '◇ ' + gift.label : gift.label, () => {
      menu.querySelector('.sel')?.classList.remove('sel'); b.classList.add('sel');
      const ok = btn([`${gift.label}を足す`, costRow(cost, g.store)], () => pay(inlay(g, it, gift.id)), 'main', !afford(g.store, cost));
      show.replaceChildren(el('div', 'gold', `${first} ＋ ${gift.label}`), el('div', 'small', gift.text));
      if (other.gifts.has(gift.id)) show.append(el('div', 'down small', 'ほかの装備と重複。二つ着けても働きは一つ。'));
      show.append(el('div', 'acts', ok));
      ok.scrollIntoView({ block: 'nearest' });
    }, gift === wanted ? 'chip gold' : 'chip');
    menu.append(b);
  }
  return frame;
}

/** 一枠の選択が戻せないので、候補と費用を見てから打てるようにする。 */
export function refit(g: Game, it: Item, pay: (ok: boolean) => void): HTMLElement {
  const cost = changeCost(g, it), options = el('div', 'forge-picks'), list = el('div'), room = affixRoom(it);
  const label = it.reworked != null ? '打ち替えは前に選んだ一枠だけ。' : '打ち替えは、初めに選んだ一枠だけ。';
  const frame = el('div', 'swap', el('h3', '', room ? '数値の追加と打ち替え' : '数値の打ち替え'),
    el('div', 'small', room ? '追加は空きの分だけ。' : null, it.affixes.length ? label : '細工は替わらない。'), options, list);
  let loss = false;
  const add = (i: number | null, name: string) => {
    const mod = i !== null, verb = mod ? '打ち替える' : '追加する';
    const warn = mod && !canRefit(it, i);
    if (warn) loss = true;
    const button = btn(warn ? name + ' ※' : name, () => {
      options.querySelector('.sel')?.classList.remove('sel'); button.classList.add('sel');
      const categories = el('div', 'forge-picks'), results = el('div', 'results');
      const notice = `「${name}」を消すと、鍛冶場では戻せない。`;
      list.replaceChildren(el('h3', '', mod ? `${name}を打ち替える` : '空き枠に追加する'), categories, results);
      if (warn) results.append(el('div', 'small down', notice));
      for (const a of AIMS) {
        const rolls = choices(it, i, a);
        if (!rolls.length) continue;
        const tag = btn(a.name, () => {
          categories.querySelector('.sel')?.classList.remove('sel'); tag.classList.add('sel');
          const rows = rolls.map(d => el('div', '', affixRange(d, it.level)));
          if (warn) rows.push(el('div', 'small down', notice));
          if (i === null && room === 1 && inlays(it).length) rows.push(el('div', 'small down', '最後の空き枠を使うと、細工を足せなくなる。'));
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
    }, !mod ? 'chip up' : warn ? 'chip down' : 'chip');
    options.append(button);
  };
  if (room) add(null, `追加（空き ${room}）`);
  it.affixes.forEach(([q, v], i) => { if (it.reworked == null || it.reworked === i) add(i, affixText(q, v)); });
  if (loss) options.before(el('div', 'small down', '※ 消すと鍛冶場で戻せない。'));
  return workedPlain(it) ? el('div', '', extraGift(g, it, pay), frame) : frame;
}
