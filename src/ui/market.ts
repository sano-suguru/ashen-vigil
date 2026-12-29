import { buy, purse, restockDay, wares, type Ware } from '../game/craft';
import type { Game } from '../game/game';
import { MAT_NAMES } from '../game/types';
import { patternName } from '../game/gear';
import { leads } from '../game/leads';
import { VIRTUES } from '../game/properties';
import { btn, el, img } from './dom';
import { itemCard, itemIcon, itemLabel } from './describe';
import { miscIcon } from './icons';
import { details, replaced } from './inventory';
import { owner } from './journal';

/** 品定めと支払いのボタンを離し、買った直後に次の品を同じ位置へ繰り上げない。 */
export function market(g: Game, body: HTMLElement, shop: string, sound: (paid: boolean) => void): void {
  const table = wares(g, shop);
  const pocket = el('div', 'balance'), list = el('div', 'scroll goods'), right = el('div', 'scroll cards');
  const paid = (w: Ware) => !!(w.id && g.flags[w.id]);
  const stock = el('div', 'mid', pocket, list, el('div', 'small', `次の入荷　${restockDay(g)} 日目`));
  body.append(el('div', 'page two', stock, right));

  function draw(q: Ware, keep = false): void {
    const top = list.scrollTop, y = right.scrollTop;
    pocket.replaceChildren(el('span', '', '残滓 ', el('span', 'gold', String(purse(g)))),
      el('span', 'small', `荷 ${g.bag.dust}　蔵 ${g.store.dust}`));
    list.replaceChildren(...table.map(w => {
      const i = w.item;
      const name = i ? el('span', 'nm', itemLabel(i), el('span', 'small engraved', details(i)))
        : el('span', 'nm', `${MAT_NAMES[w.mats!]} ${w.n}`);
      return btn([i ? itemIcon(i) : el('span', 'cell', img(miscIcon(w.mats!), 'mi')), name,
        paid(w) ? el('span', 'small', '購入済') : el('span', 'small item-mark',
          i ? 'Lv.' + i.level : '', el('span', w.cost > purse(g) ? 'down' : 'gold', '残滓 ' + w.cost))],
      () => draw(w), w === q ? 'sel' : '');
    }));
    const it = q.item, now = it && replaced(g, it);
    const cost = q.cost, short = cost - purse(g);
    const sale = el('div', 'acts');
    if (paid(q)) sale.append(el('span', 'up', '袋に入れた'));
    else {
      sale.append(btn('買う　残滓 ' + cost, () => {
        sound(buy(g, q)); draw(q, true);
      }, 'main', short > 0));
      sale.append(short > 0 ? el('span', 'small down', `あと ${short} 足りない`)
        : el('span', 'small', `残り ${-short}`));
    }
    right.replaceChildren(sale);
    if (it) {
      right.append(itemCard(it, now, g));
      // 着替えても残る品を優先。店にある相手は、残滓を払わず行き来できる。
      const pair = leads(it).filter(l => l.from && !l.together);
      const worn = Object.values(g.gear).filter(s => s && s !== now);
      const mate = worn.find(s => pair.some(l => s.virtues.includes(l.id)));
      const other = !mate && table.find(w => w.item && w.item.kind !== it.kind && pair.some(l => w.item!.virtues.includes(l.id)));
      const partner = mate || (other && other.item);
      if (partner) {
        const link = pair.find(l => partner.virtues.includes(l.id))!;
        const name = patternName(partner);
        right.append(el('div', 'pairing',
          el('span', 'gold', VIRTUES[link.from!].label + ' × ' + VIRTUES[link.id].label),
          other ? btn(name + 'を見る' + (paid(other) ? '（購入済）' : ''), () => draw(other), 'chip')
            : el('span', 'small', '装備中　' + name),
          el('div', 'small', link.use)));
      }
      if (it.unique) right.append(el('p', 'small', `${owner(it.unique)}にゆかりのある品。野で拾ったものには細工も一つ付く。`));
      if (now) right.append(el('div', 'small', 'いまの装備'), itemCard(now, null, g));
    } else {
      const mat = q.mats!;
      const uses = { wood: '柵や見張り台を建てる。', iron: '鍛冶場で武具を打つ。', stone: '石壁で道を絞る。', dust: '' };
      right.append(el('h3', '', `${MAT_NAMES[mat]} ${q.n}`), el('p', '', uses[mat]),
        el('div', 'gold', `荷 ${g.bag[mat]}　蔵 ${g.store[mat]}`),
        el('p', 'small', '買った素材は持ち帰ると蔵に入る。途中で倒れたら、落とした荷を拾いに戻れる。'));
    }
    list.scrollTop = top; right.scrollTop = keep ? y : 0;
  }
  draw(table[0]);
}
