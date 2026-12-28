import type { Item, SlotName } from '../game/types';
import { workedPlain } from '../game/craft';
import { discoveries } from '../game/leads';
import type { Game } from '../game/game';
import { FAMILY_NAMES } from '../game/types';
import { TAINTS } from '../game/taints';
import { familyOf, itemName, materialsOf, patternName, slotFor, SLOTS } from '../game/gear';
import { WEAPONS } from '../game/weapons';
import { VIRTUES } from '../game/properties';
import { el, btn } from './dom';
import { itemIcon, itemCard } from './describe';

// 三つの細工を持つ品も、袋の幅に合わせて名前の切れ目で折り返す。
export function details(it: Item): string | HTMLElement {
  if (!it.virtues.length) return it.unique ? '専用能力' : '細工なし';
  return el('span', 'gift-names', ...it.virtues.map(id => el('span', '', VIRTUES[id].label)));
}

export function bagPages(current: number, count: number, jump: (page: number) => void): HTMLElement | null {
  return count <= 1 ? null : el('div', 'bag-pages',
    btn('前へ', () => jump(current - 1), 'chip', current === 0),
    el('span', 'small', (current + 1) + ' / ' + count),
    btn('次へ', () => jump(current + 1), 'chip', current + 1 >= count));
}

export function familyMenu(pool: readonly Item[], selected: string, change: (id: string) => void): HTMLElement {
  const menu = document.createElement('select'); menu.className = 'by-effect small';
  menu.setAttribute('aria-label', '武器の種類で絞り込む');
  menu.append(new Option('全系統', ''));
  for (const fam of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) {
    const count = pool.filter(i => familyOf(i) === fam).length;
    if (count) menu.append(new Option(`${FAMILY_NAMES[fam]}（${count}）`, fam));
  }
  menu.value = selected;
  menu.onchange = () => change(menu.value);
  return menu;
}

export function replaced(g: Game, it: Item): Item | null {
  const old = g.gear[slotFor(g.gear, it)];
  return old && old !== it ? old : null;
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

/** 同じ形の二品を着替えず比べる。装備中の別の品を比較の数値に混ぜない。 */
export function compareCopies(g: Game, box: HTMLElement, sample: Item, copies: Item[],
                              choose: (it: Item) => void, locked: (it: Item) => void): void {
  const bag = new Set(g.items);
  const wearing = (it: Item) => !bag.has(it);
  const left = el('div', 'mid'), list = el('div', 'goods list scroll');
  const reference = el('div', 'cards scroll current'), choice = el('div', 'cards scroll');
  const heading = el('h3', '', patternName(sample) + '　' + copies.length + '点');
  box.append(left, reference, choice);

  copies.sort((a,b) => Number(wearing(b)) - Number(wearing(a)) || b.id - a.id);
  let base = sample, selected = copies.find(it => it !== base)!, shown: Item | undefined;
  function render(keep = false): void {
    const all = copies.filter(it => it !== base), size = 24, page = Math.floor(all.indexOf(selected) / size);
    const focus = (q: Item) => { selected = q; render(); };
    const flip = () => { [selected, base] = [base, selected]; render(); };
    const top = list.scrollTop, refTop = reference.scrollTop, viewTop = choice.scrollTop;
    list.replaceChildren(...all.slice(page * size, (page + 1) * size).map(q =>
      btn([itemIcon(q), el('span', 'nm', el('span', 'rank' + q.rank,
        wearing(q) ? '装備中　' : q.lock ? '保護　' : '', 'Lv.' + q.level),
        el('span', 'small engraved', details(q)),
        q.taint ? el('span', 'small taint', TAINTS[q.taint].name) : null)],
        () => focus(q), q === selected ? 'sel' : '')));
    left.replaceChildren(heading, list);
    const pages = bagPages(page, Math.ceil(all.length / size), n => focus(all[n * size]));
    if (pages) left.append(pages);
    const position = (it: Item) => wearing(it) ? '装備中' : '袋の品';
    reference.replaceChildren(
      el('div', 'acts', el('span', 'compared', '基準　' + position(base))),
      itemCard(base, null, g, true));
    const actions = el('div', 'acts', btn('基準にする', flip));
    if (bag.has(selected)) {
      actions.append(btn('袋で選ぶ', () => choose(selected), 'main'),
        btn(selected.lock ? '保護を外す' : '保護する', () => {
          selected.lock = !selected.lock; selected.seen = true;
          locked(selected); render(true);
        }, 'chip'));
    } else actions.append(el('span', 'compared', position(selected)));
    choice.replaceChildren(actions, itemCard(selected, base, g, true));
    list.scrollTop = top;
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    reference.scrollTop = shown === base ? refTop : 0;
    shown = base;
    choice.scrollTop = keep ? viewTop : 0;
  }
  render();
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
  section('bare', '細工のある並', [...worn, ...bag].filter(workedPlain));
  section('made', '鍛えた品', bag.filter(i => i.tempered || i.forged || i.reworked != null));
  for (const fam of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) section(fam, FAMILY_NAMES[fam], bag.filter(i => i.kind === 'weapon' && familyOf(i) === fam));
  for (const { kind, name } of SLOTS) if (kind !== 'weapon' && !groups.has(kind)) section(kind, name, bag.filter(i => i.kind === kind));
  if (!groups.has(state.tab)) state.tab = 'on';
  const menu = document.createElement('select'); menu.className = 'by-effect small'; menu.setAttribute('aria-label', '鍛える品を絞り込む');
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

/** 画面を開く・部位を絞るだけでは確認済みにしない。保護や比較のあとも、手を付けていない品は残る。 */
export function newFinds(g: Game, box: HTMLElement, compare: (it: Item, slot: SlotName) => void,
                         protect: (it: Item) => void, done: () => void): void {
  const all = discoveries(g);
  const tabs = [
    { label: 'すべて', list: all, note: '全部位の未確認品。拾った順に、新しいものから。' },
    { label: '連携', list: all.filter(d => d.pair), note: '今の装備を一点替えると、新たに組める細工の例。' },
    { label: '掘り出し物', list: all.filter(d => d.rare), note: '細工のある並と、細工が三つの逸品。並は鍛冶場で基本の細工を一つ足せる。' },
    { label: '固有', list: all.filter(d => d.it.unique), note: '同じ固有品でも、細工が違うことがある。' },
  ];
  if (g.wish) tabs.push({ label: '◇', list: all.filter(d => d.sought), note: '地図や袋から手掛かりを追っている品。' });
  const col = el('div', 'mid'), goods = el('div', 'goods list scroll'), card = el('div', 'scroll cards');
  box.append(col, card);
  let tab = tabs[0], index = 0;
  const size = 6;
  function draw(): void {
    if (!all.some(d => !d.it.seen)) { done(); return; }
    const list = tab.list.filter(d => !d.it.seen);
    if (!list.length) { tab = tabs[0]; index = 0; draw(); return; }
    index = Math.min(index, list.length - 1);
    const { it, slot, pair } = list[index], now = g.gear[slot];
    const top = goods.scrollTop, page = Math.floor(index / size);
    const focus = (i: number) => { index = i; draw(); goods.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); };
    const filters = el('div', 'sort');
    for (const t of tabs) {
      const n = t.list.filter(d => !d.it.seen).length;
      filters.append(btn(t.label + ' ' + n, () => { tab = t; focus(0); }, t === tab ? 'chip sel' : 'chip', !n));
    }
    const shown = list.slice(page * size, (page + 1) * size);
    goods.replaceChildren(...shown.map(({ it: q, sought, pair: link }, i) =>
      btn([itemIcon(q), el('span', 'nm', el('span', 'rank' + q.rank, sought ? '◇ ' : '', itemName(q)),
        el('span', q.virtues.length ? 'small engraved' : 'small', details(q))),
        el('span', 'small', link ? el('div', 'gold', '連携') : null, 'Lv.' + q.level)], () => focus(page * size + i), it === q ? 'sel' : '')));
    col.replaceChildren(filters, el('div', 'small', tab.note), goods);
    const pages = bagPages(page, Math.ceil(list.length / size), i => focus(i * size));
    if (pages) col.append(pages);
    if (shown.length > 1) col.append(btn(`このページの${shown.length}点を確認済みに`, () => {
      for (const q of shown) q.it.seen = true;
      focus(page * size);
    }, 'chip small'));
    goods.scrollTop = top;
    const read = () => { it.seen = true; focus(index); };
    const compareInBag = () => { it.seen = true; compare(it, slot); };
    card.replaceChildren(el('div', 'acts',
      btn('装備欄で比べる', compareInBag, 'main'),
      btn('保護して次へ', () => { protect(it); read(); }),
      btn('確認して次へ', read)));
    if (pair) {
      const name = (id: string) => VIRTUES[id].label;
      const from = it.virtues.includes(pair.lhs) ? pair.rhs : pair.lhs;
      const source = it.virtues.includes(from) ? 'この一品で' : '装備中の細工と';
      card.append(el('div', 'small gold', source + '　' + name(pair.lhs) + ' ＋ ' + name(pair.rhs)),
        el('div', 'small', pair.use));
    }
    const which = slot === 'ring1' ? '左手の' : slot === 'ring2' ? '右手の' : '';
    if (now) card.append(el('div', 'small', which + itemName(now) + ' と比較'));
    card.append(itemCard(it, now, g));
    card.scrollTop = 0;
  }
  draw();
}
