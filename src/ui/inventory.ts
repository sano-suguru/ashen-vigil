import type { Item } from '../game/types';
import type { Game } from '../game/game';
import { FAMILY_NAMES } from '../game/types';
import { familyOf, itemName, materialsOf, SLOTS } from '../game/gear';
import { WEAPONS } from '../game/weapons';
import { VIRTUES } from '../game/properties';
import { el, btn } from './dom';
import { itemIcon, itemCard } from './describe';

export const details = (it: Item): string =>
  it.virtues.length ? it.virtues.map(id => VIRTUES[id].label).join('・') : it.unique ? '専用能力' : '細工なし';

export function bagPages(current: number, count: number, jump: (page: number) => void): HTMLElement | null {
  return count <= 1 ? null : el('div', 'bag-pages',
    btn('前へ', () => jump(current - 1), 'chip', current === 0),
    el('span', 'small', (current + 1) + ' / ' + count),
    btn('次へ', () => jump(current + 1), 'chip', current + 1 >= count));
}

export function familyMenu(pool: readonly Item[], selected: string, change: (id: string) => void): HTMLElement {
  const menu = document.createElement('select'); menu.className = 'by-effect';
  menu.setAttribute('aria-label', '武器の種類で絞り込む');
  menu.append(new Option(`すべての武器（${pool.length}）`, ''));
  for (const fam of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) {
    const count = pool.filter(i => familyOf(i) === fam).length;
    if (count) menu.append(new Option(`${FAMILY_NAMES[fam]}（${count}）`, fam));
  }
  menu.value = selected;
  menu.onchange = () => change(menu.value);
  return menu;
}

/** 袋と鍛冶場で比べる相手をそろえる。指輪は空き、同じ固有品、左の順。 */
export function replaced(g: Game, it: Item): Item | null {
  const slots = SLOTS.filter(s => s.kind === it.kind).map(s => g.gear[s.slot]);
  if (slots.includes(it) || slots.some(t => !t)) return null;
  return (it.unique ? slots.find(t => t?.unique === it.unique) : undefined) ?? slots[0] ?? null;
}

export function returns(items: readonly Item[]): string {
  let dust = 0, iron = 0;
  for (const it of items) { const m = materialsOf(it); dust += m.dust; iron += m.iron; }
  return `残滓 +${dust}${iron ? `　鉄 +${iron}` : ''}`;
}

/** 部位やページをまたいで選んだ物は、確定前に必ず一か所に並べる。 */
export function checkScrap(g: Game, box: HTMLElement, items: Item[], unmark: (it: Item) => void, execute: () => void): void {
  const col = el('div', 'mid'), list = el('div', 'scroll list goods'), detailsBox = el('div', 'scroll cards');
  box.append(col, detailsBox);
  items.sort((a, b) => Number(!!(b.tempered || b.forged)) - Number(!!(a.tempered || a.forged)) || b.rank - a.rank || b.level - a.level);
  const size = 24;
  let pick = 0;
  function draw(): void {
    const it = items[pick], page = Math.floor(pick / size);
    const focus = (at: number) => { const jump = Math.floor(at / size) !== page; pick = at; draw(); if (jump) list.scrollTop = 0; };
    const top = list.scrollTop;
    list.replaceChildren(...items.slice(page * size, page * size + size).map((q, i) =>
      btn([itemIcon(q), el('span', 'nm', el('span', `rank${q.rank}`, itemName(q)), el('span', 'small', details(q))),
        el('span', 'small', 'Lv.' + q.level)], () => focus(page * size + i), q === it ? 'sel' : '')));
    col.replaceChildren(el('h3', '', `分解する品　${items.length}点`), list);
    const pages = bagPages(page, Math.ceil(items.length / size), n => focus(n * size));
    if (pages) col.append(pages);
    const omit = () => {
      unmark(it);
      items.splice(pick, 1);
      if (!items.length) return;
      focus(Math.min(pick, items.length - 1));
    };
    const actions = el('div', 'acts', btn('この品を残す', omit), btn('保護する', () => { it.lock = true; omit(); }));
    detailsBox.replaceChildren(actions, itemCard(it, replaced(g, it), g));
    detailsBox.scrollTop = 0;
    list.scrollTop = top;
    col.append(el('div', 'gold', returns(items)),
      el('div', 'small', '分解した品は取り戻せない。'),
      el('div', 'acts', btn(`${items.length}点を分解する`, execute, 'main')));
  }
  draw();
}

export interface Rack { tab: string; page: number }
export function rack(g: Game, state: Rack, current: Item | null, choose: (it: Item | null) => void) {
  const worn = SLOTS.map(s => g.gear[s.slot]).filter((it): it is Item => !!it);
  const bag = g.items.slice().sort((a, b) => b.id - a.id);
  const groups = new Map<string, [string, Item[]]>();
  const section = (key: string, name: string, items: Item[]) => { if (items.length) groups.set(key, [name, items]); };
  section('on', '装備中', worn);
  section('safe', '保護した品', bag.filter(i => i.lock));
  section('bag', '袋の中・新着順', bag);
  section('made', '鍛えた品', bag.filter(i => i.tempered || i.forged || i.reworked != null));
  for (const fam of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) section(fam, FAMILY_NAMES[fam], bag.filter(i => i.kind === 'weapon' && familyOf(i) === fam));
  for (const { kind, name } of SLOTS) if (kind !== 'weapon' && !groups.has(kind)) section(kind, name, bag.filter(i => i.kind === kind));
  if (!groups.has(state.tab)) state.tab = 'on';
  const menu = document.createElement('select'); menu.className = 'by-effect'; menu.setAttribute('aria-label', '鍛える品を絞り込む');
  for (const [id, [title, items]] of groups) menu.append(new Option(`${title}（${items.length}）`, id));
  menu.value = state.tab;
  const jump = (page: number) => { state.page = page; choose(null); };
  menu.onchange = () => { state.tab = menu.value; jump(0); };
  const all = groups.get(state.tab)![1], size = 24, count = Math.ceil(all.length / size);
  state.page = Math.min(state.page, count - 1);
  const showing = all.slice(size * state.page, size * (state.page + 1));
  const picked = current && showing.includes(current) ? current : showing[0];
  const list = el('div', 'mid', el('div', 'sort', menu), el('div', 'scroll list goods', ...showing.map(it =>
    btn([itemIcon(it), el('span', 'nm', el('span', `rank${it.rank}`, itemName(it)), el('span', 'small', details(it))), el('span', 'small', `Lv.${it.level}`)],
      () => choose(it), it === picked ? 'sel' : ''))), bagPages(state.page, count, jump));
  return { list, picked };
}
