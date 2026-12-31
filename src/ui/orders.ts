import { afford } from '../game/base';
import { canCommission, orderBook, uniqueCost } from '../game/craft';
import type { Game } from '../game/game';
import { BASES, pattern, SLOTS } from '../game/gear';
import { traceOf } from '../game/heirlooms';
import { levelFor, WORLD } from '../game/places';
import { NOTES } from '../game/story';
import { UNIQUES } from '../game/uniques';
import { btn, el, img, onChoice } from './dom';
import { costRow, itemCard } from './describe';
import { baseIcon } from './icons';
import { replaced } from './inventory';
import { owner, seal } from './journal';

/** 読んでいない書き置きの中身や品の正体は、古い注文からは分からない。 */
function workOrder(g: Game, id: string, page: HTMLElement) {
  const t = traceOf[id], u = UNIQUES[id], where = WORLD[t.place];
  const place = t.place === 'gallowsmid' ? WORLD.gallows.name + 'を抜けて　' + where.name : where.name;
  page.append(el('div', 'parch', el('h3', '', '鍛冶屋の注文控え　' + BASES[u.base].name),
    el('p', '', t.order), el('div', 'small trace', '届け先　' + place)),
    el('h3', '', `「${NOTES[t.note].title}」を探す`),
    el('div', '', `${place}　レベル ${levelFor(where, g.level, g.depth)} ほど`),
    el('p', 'small', g.flags[`seen:${t.place}`] ? '立ち寄った場所だ。まだ読んでいない書き置きがある。' : '農地と古戦場から向かえる。'),
    el('p', 'small', `書き置きで形が分かれば、レベル ${u.from} から作れる。`));
}

function sample(g: Game, id: string, page: HTMLElement, make: (id: string) => void) {
  const u = UNIQUES[id], cost = uniqueCost(g);
  if (canCommission(g, id)) page.append(btn(['この品を作る', costRow(cost, g.store)],
    () => make(id), 'main', !afford(g.store, cost)));
  else page.append(el('h3', '', `レベル ${u.from} から作れる`));
  const it = pattern(id, Math.max(g.level, u.from));
  page.append(el('div', 'small', '専用の力は残る。野で拾う品だけに、ほかの細工が一つ付く。'),
    itemCard(it, replaced(g, it), g));
  const trace = traceOf[id];
  if (trace && g.flags[`read:${trace.note}`]) page.append(el('div', 'parch',
    el('h3', '', NOTES[trace.note].title), el('p', '', trace.line)));
}

export function ledger(g: Game, box: HTMLElement, initial: string, remember: (id: string) => void,
                       make: (id: string) => void, notes: () => void): void {
  const { known, wanted } = orderBook(g), row = el('div', 'sort'), sort = el('div', 'sort');
  const list = el('div', 'scroll list goods'), page = el('div', 'scroll list');
  box.append(el('div', 'mid', row, sort, list, btn('手記を開く', notes, 'chip')), page);
  let ask = wanted.includes(initial) || !known.length, current = initial, kind = '';
  function draw(orders: boolean, pick = ''): void {
    const top = list.scrollTop;
    if (ask !== orders) kind = '';
    ask = orders;
    const ids = ask ? wanted : known;
    const tab = (v: boolean, title: string, count: number) =>
      btn(title + ' ' + count, () => draw(v), v === ask ? 'chip sel' : 'chip', !count);
    row.replaceChildren(tab(false, '型', known.length), tab(true, '注文控え', wanted.length));
    const menu = document.createElement('select');
    menu.className = 'by-effect small'; menu.setAttribute('aria-label', '鍛冶場の品を部位で絞り込む');
    menu.append(new Option('全部位', ''));
    for (const s of SLOTS) {
      if (s.slot === 'ring2') continue;
      const n = ids.filter(id => UNIQUES[id].kind === s.kind).length;
      if (n) menu.append(new Option(s.name + '（' + n + '）', s.kind));
    }
    menu.value = kind;
    onChoice(menu, () => { kind = menu.value; draw(ask); });
    sort.replaceChildren(...(menu.length > 2 ? [menu] : []));
    const matches = ids.filter(id => !kind || UNIQUES[id].kind === kind);
    current = matches.includes(pick) ? pick : matches[0];
    remember(current);
    list.replaceChildren(...matches.map(id => {
      const u = UNIQUES[id];
      const title = ask ? owner(id) : u.name;
      const hint = ask ? BASES[u.base].name + '　「' + NOTES[traceOf[id].note].title + '」'
        : owner(id) + (g.level < u.from ? `　レベル ${u.from} から` : g.found.has(id) ? '' : '　未入手');
      const ico = ask ? el('span', 'cell', img(baseIcon(u.base), 'art')) : seal(id);
      return btn([ico, el('span', 'nm', el('span', ask ? '' : 'rank3', title), el('span', 'small', hint))],
        () => draw(ask, id), id === current ? 'sel' : '');
    }));
    page.replaceChildren(el('p', 'small', '書き置きを読むか、主を討つか、品そのものを手に入れると型が分かる。'));
    if (ask) workOrder(g, current, page); else sample(g, current, page, make);
    list.scrollTop = pick ? top : 0;
    list.querySelector('.sel')?.scrollIntoView({block:'nearest'});
    page.scrollTop = 0;
  }
  draw(ask, initial);
}
