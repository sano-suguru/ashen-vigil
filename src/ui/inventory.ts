import type { Item, SlotName } from '../game/types';
import { fitsWish, discoveries, newCombinations, quickScrap, unreadGifts } from '../game/leads';
import type { Game } from '../game/game';
import { FAMILY_NAMES } from '../game/types';
import { TAINTS } from '../game/taints';
import { alternatives, familyOf, itemName, materialsOf, patternName, slotFor, SLOTS, workedPlain } from '../game/gear';
import { affixRoom, temperCost, wishInlay } from '../game/craft';
import { WEAPONS } from '../game/weapons';
import { VIRTUES } from '../game/properties';
import { el, btn, onChoice } from './dom';
import { costRow, lockLabel, itemIcon, itemCard, itemLabel } from './describe';

// 三つの細工を持つ品も、袋の幅に合わせて名前の切れ目で折り返す。
export function details(it: Item): string | HTMLElement {
  if (!it.virtues.length) return it.unique ? '専用能力' : '細工なし';
  return el('span', 'gift-names', ...it.virtues.map(id => el('span', '', VIRTUES[id].label)));
}

export function bagPages(current: number, count: number, jump: (page: number) => void): HTMLElement | null {
  if (count <= 1) return null;
  const many = count > 3;
  const pages = el('div', 'bag-pages',
    many && btn('先頭', () => jump(0), 'chip small', current === 0),
    btn('前へ', () => jump(current - 1), 'chip', current === 0));
  if (many) {
    // 何千ページあっても、選択肢をページ数だけ作らない。欄を離れただけでは移動しない。
    const field = document.createElement('input');
    field.type = 'text'; field.inputMode = 'numeric'; field.value = String(current + 1);
    field.setAttribute('aria-label', 'ページ番号'); field.title = '番号を入力し Enter で移動';
    field.maxLength = String(count).length;
    field.onfocus = () => field.select();
    field.onblur = () => { field.value = String(current + 1); };
    field.onkeydown = e => {
      if (e.isComposing || e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      e.preventDefault();
      const value = field.value.normalize('NFKC').trim();
      const n = /^\d+$/.test(value) ? Number(value) : 0;
      if (!n || n > count || n === current + 1) {
        field.value = String(current + 1); field.select(); return;
      }
      const panel = field.closest('.panel');
      jump(n - 1);
      panel?.querySelector<HTMLInputElement>('.bag-pages input')?.focus({ preventScroll: true });
    };
    pages.append(field, el('span', 'small', '/ ' + count));
  } else pages.append(el('span', 'small', (current + 1) + ' / ' + count));
  pages.append(btn('次へ', () => jump(current + 1), 'chip', current + 1 >= count));
  if (many) pages.append(btn('最後', () => jump(count - 1), 'chip small', current + 1 >= count));
  return pages;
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
  onChoice(menu, () => change(menu.value));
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
  const receipt = el('div', 'receipt');
  box.append(col, el('div', 'review', detailsBox, receipt));
  items.sort((a, b) => Number(!!(b.tempered || b.forged)) - Number(!!(a.tempered || a.forged)) || b.rank - a.rank || b.level - a.level);
  const size = 24;
  let pick = 0;
  function draw(): void {
    const it = items[pick], page = Math.floor(pick / size);
    const focus = (at: number) => { const jump = Math.floor(at / size) !== page; pick = at; draw(); if (jump) list.scrollTop = 0; };
    const top = list.scrollTop;
    list.replaceChildren(...items.slice(page * size, page * size + size).map((q, i) =>
      btn([itemIcon(q), el('span', 'nm', itemLabel(q), el('span', 'small', details(q))),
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
    // 開く時のクリックが続いたり、決定キーを重ねて押したりしても分解しない。
    // 全身表示・二品の比較のどちらから来ても離れた位置に置き、既定の決定先から外す。
    const what = it.unique ? `「${itemName(it)}」` : `${items.length}点`;
    receipt.replaceChildren(el('div', 'gold', returns(items)),
      el('div', 'small', '分解した品は取り戻せない。'),
      el('div', 'acts', btn(`${what}を分解する`, execute, 'down')));
  }
  draw();
}

/** 同型か、同じ細工を揃えた品を着替えず比べる。数値は選んだ二品の差。 */
export function compareCopies(g: Game, box: HTMLElement, sample: Item, stock: Item[],
                              choose: (it: Item) => void, locked: (it: Item) => void): void {
  const bag = new Set(g.items);
  const wearing = (it: Item) => !bag.has(it);
  const left = el('div', 'mid'), list = el('div', 'goods list scroll');
  const reference = el('div', 'cards scroll current'), choice = el('div', 'cards scroll');
  box.append(left, reference, choice);
  stock.sort((a, b) => Number(wearing(b)) - Number(wearing(a)) || b.id - a.id);
  let base = sample, selected = sample, shown: Item | undefined;
  let same = false, preview = false;
  function render(keep = false): void {
    // 並べた相手を新しい基準にすると、同じ細工の頁では型が、同型の頁では細工が変わりうる。
    const { patterns, gifts, count } = alternatives(base, stock);
    if (patterns.length < 2) same = true;
    const identical = patterns.length === count && gifts.length === count;
    if (gifts.length < 2 || identical) same = false;
    const copies = same ? gifts : patterns;
    const heading = el('h3', '', patternName(base));
    const tabs = el('div', 'sort');
    const tab = (name: string, n: number, eq: boolean) => {
      if (n > 1) tabs.append(btn(name + ' ' + n + '点', () => { same = eq; render(true); },
        same === eq ? 'chip sel' : 'chip'));
    };
    tab(base.unique ? '同名' : '同型', patterns.length, false);
    if (!identical) tab('同じ細工', gifts.length, true);
    const all = copies.filter(it => it !== base);
    if (!all.includes(selected)) selected = all[0];
    const size = 24, page = Math.floor(all.indexOf(selected) / size);
    const focus = (q: Item) => { selected = q; render(); };
    const flip = () => { [selected, base] = [base, selected]; render(); };
    const top = list.scrollTop, refTop = reference.scrollTop, viewTop = choice.scrollTop;
    list.replaceChildren(...all.slice(page * size, (page + 1) * size).map(q =>
      btn([itemIcon(q), el('span', 'nm', el('span', 'rank' + q.rank,
        wearing(q) ? '装備中　' : g.reserved.has(q.id) ? '支度　' : q.lock ? '保護　' : '', 'Lv.' + q.level),
        same ? el('span', 'small', patternName(q)) : null,
        el('span', 'small engraved', details(q)),
        q.taint ? el('span', 'small taint', TAINTS[q.taint].name) : null)],
        () => focus(q), q === selected ? 'sel' : '')));
    left.replaceChildren(heading, tabs, list);
    const pages = bagPages(page, Math.ceil(all.length / size), n => focus(all[n * size]));
    if (pages) left.append(pages);
    const compareAtLevel = preview || base.level < g.level || selected.level < g.level;
    if (compareAtLevel) left.append(btn(preview ? '現在の性能に戻す' : `鍛えた場合を比べる　Lv.${g.level}`, () => {
      preview = !preview; shown = undefined; render();
    }, preview ? 'chip sel' : 'chip gold'));
    const cost = (it: Item) => preview ? [estimate(g, it)] : [];
    const position = (it: Item) => wearing(it) ? '装備中' : '袋の品';
    reference.replaceChildren(
      el('div', 'acts', el('span', 'compared', '基準　' + position(base))),
      ...cost(base), itemCard(base, null, g, { copies: true, preview }));
    const actions = el('div', 'acts', btn('基準にする', flip));
    if (bag.has(selected)) {
      actions.append(btn('袋で選ぶ', () => choose(selected), 'main'),
        btn(lockLabel(g,selected), () => {
          selected.lock = !selected.lock; selected.seen = true;
          locked(selected); render(true);
        }, 'chip'));
    } else actions.append(el('span', 'compared', position(selected)));
    choice.replaceChildren(actions, ...cost(selected), itemCard(selected, base, g, { copies: true, preview }));
    list.scrollTop = top;
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    reference.scrollTop = shown === base ? refTop : 0;
    shown = base;
    choice.scrollTop = keep ? viewTop : 0;
  }
  render();
}

export function estimate(g: Game, it: Item): HTMLElement {
  const room = affixRoom(it, Math.max(it.level, g.level));
  return el('div', 'small cost-guide', it.level < g.level ? 'Lv.' + it.level + ' から鍛える　' : '現在の性能',
    it.level < g.level ? costRow(temperCost(g, it), g.store) : null,
    room ? el('div', 'up', `数値を追加できる枠　${room}`) : null);
}

export interface Rack { tab: string; page: number }
export function rack(g: Game, state: Rack, current: Item | null, choose: (it: Item | null) => void) {
  const worn = SLOTS.map(s => g.gear[s.slot]).filter((it): it is Item => !!it);
  const bag = g.items.slice().sort((a, b) => b.id - a.id);
  const groups = new Map<string, [string, Item[]]>();
  const section = (key: string, name: string, items: Item[]) => { if (items.length) groups.set(key, [name, items]); };
  section('on', '装備中', worn);
  // 追加後にも同じ場所で、出来上がりと費用を見直せるようにする。
  if (g.wish) section('wish', '◇ 探す品・細工を足せる並',
    [...worn, ...bag].filter(i => fitsWish(i, g.wish) || wishInlay(i, g.wish)));
  section('safe', '保護した品', bag.filter(i => i.lock || g.reserved.has(i.id)));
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
  onChoice(menu, () => { state.tab = menu.value; jump(0); });
  const all = groups.get(state.tab)![1], size = 24, count = Math.ceil(all.length / size);
  state.page = Math.min(state.page, count - 1);
  const showing = all.slice(size * state.page, size * (state.page + 1));
  const picked = current && showing.includes(current) ? current : showing[0];
  const mark = (q: Item) => {
    if (fitsWish(q, g.wish)) return el('span', 'small gold', '◇ 探す品');
    const gift = wishInlay(q, g.wish);
    return gift ? el('span', 'small up', '◇ ' + gift.label + 'を足せる') : null;
  };
  const capacity = (it: Item) => {
    const room = affixRoom(it), raise = it.level < g.level;
    return el('span', 'small item-mark',
      el('span', raise ? 'gold' : '', `Lv.${it.level}${raise ? ' ↑' : ''}`),
      room ? el('span', 'up', `空き ${room}`) : null);
  };
  const list = el('div', 'mid', el('div', 'sort', menu), el('div', 'scroll list goods', ...showing.map(it =>
    btn([itemIcon(it), el('span', 'nm', itemLabel(it), el('span', 'small', details(it)), mark(it)), capacity(it)],
      () => choose(it), it === picked ? 'sel' : ''))), bagPages(state.page, count, jump));
  return { list, picked };
}

export interface FindPosition { tab: string; index: number; id?: number }

/** 画面を開く・部位を絞るだけでは確認済みにしない。保護や比較のあとも、手を付けていない品は残る。 */
export function newFinds(g: Game, box: HTMLElement, compare: (it: Item, slot: SlotName) => void,
                         protect: (it: Item) => void, done: () => void, recycle: Set<number>,
                         review: (at: FindPosition) => void, at?: FindPosition): void {
  const all = discoveries(g);
  const unread = { label: '未読の細工', list: all, note: '装備中・確認済みの品にない細工を、一種類につき一点で紹介。' };
  const sets = { label: '新しい組', list: all, note: '一品の細工同士、または固有品と細工の組。装備中・確認済みにない組を系統・部位ごとに。' };
  const tabs = [
    { label: 'すべて', list: all, note: '全部位の未確認品。拾った順に、新しいものから。' },
    unread, sets,
    { label: '連携', list: all.filter(d => d.pair), note: '今の装備を一点替えると、新たに組める細工の例。' },
    { label: '掘り出し物', list: all.filter(d => d.rare), note: '細工のある並と、細工が三つの逸品。並は鍛冶場で基本の細工を一つ足せる。' },
    { label: '固有', list: all.filter(d => d.it.unique), note: '同じ固有品でも、細工が違うことがある。' },
  ];
  if (g.wish) tabs.push({ label: '◇', list: all.filter(d => d.sought), note: '地図や袋から手掛かりを追っている品。' });
  const col = el('div', 'mid'), goods = el('div', 'goods list scroll'), card = el('div', 'scroll cards');
  box.append(col, card);
  let tab = tabs.find(t => t.label === at?.tab) ?? tabs[0], index = at?.index ?? 0;
  const size = 6;
  let gifts: ReturnType<typeof unreadGifts>;
  function refresh(): void {
    gifts = unreadGifts(g, all);
    unread.list = all.filter(d => gifts.has(d.it));
    sets.list = newCombinations(g, all);
  }
  function draw(): void {
    if (!all.some(d => !d.it.seen)) { done(); return; }
    const list = tab.list.filter(d => !d.it.seen);
    const focus = (i: number) => { index = i; draw(); goods.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); };
    const filters = el('div', 'sort');
    for (const t of tabs) {
      const n = t.list.filter(d => !d.it.seen).length;
      filters.append(btn(t.label + ' ' + n, () => { tab = t; focus(0); }, t === tab ? 'chip sel' : 'chip', !n));
    }
    const check = () => {
      if (!recycle.size) return;
      const b = btn(`分解を確認　${recycle.size}点`, () => review({ tab: tab.label, index, id: list[index]?.it.id }), 'chip');
      b.title = '装備欄で選んだ品も含む。分解する前に一点ずつ確かめられる。';
      col.append(el('div', 'acts', b));
    };
    // 「次へ」を続けて押しても、別の条件で集めた品まで確認済みにしない。
    if (!list.length) {
      col.replaceChildren(filters, el('div', 'small', tab.note));
      check();
      card.replaceChildren(el('h3', '', `「${tab.label}」をすべて確認した。`),
        btn('ほかの未確認品を見る', () => { tab = tabs[0]; focus(0); }));
      return;
    }
    index = Math.min(index, list.length - 1);
    const { it, slot, pair } = list[index], now = g.gear[slot];
    const top = goods.scrollTop, page = Math.floor(index / size);
    const shown = list.slice(page * size, (page + 1) * size);
    // 一覧で分解に印を付けても、読み終える前に品が動いたり、次の品に操作が移ったりしない。
    const toggle = (q: Item) => {
      const offset = card.scrollTop;
      if (recycle.has(q.id)) recycle.delete(q.id); else if (quickScrap(q, g.wish, g.reserved)) recycle.add(q.id);
      draw();
      card.scrollTop = offset;
    };
    goods.replaceChildren(...shown.map(({ it: q, sought, pair: link }, i) => {
      const marked = recycle.has(q.id);
      const row = btn([itemIcon(q), el('span', 'nm', el('span', '', sought ? '◇ ' : '', itemLabel(q)),
        el('span', q.virtues.length ? 'small engraved' : 'small', details(q))),
        el('span', 'small item-mark', link ? el('span', 'gold', '連携') : null,
          marked ? el('span', 'down', '分解') : 'Lv.' + q.level)], () => focus(page * size + i), it === q ? 'sel' : '');
      if (marked || quickScrap(q, g.wish, g.reserved)) {
        row.title = marked ? '右ボタンで分解から外す' : '右ボタンで分解に加える';
      }
      row.oncontextmenu = e => { e.preventDefault(); toggle(q); };
      return row;
    }));
    col.replaceChildren(filters, el('div', 'small', tab.note), goods);
    const pages = bagPages(page, Math.ceil(list.length / size), i => focus(i * size));
    if (pages) col.append(pages);
    check();
    if (shown.length > 1) col.append(btn(`このページの${shown.length}点を確認済みに`, () => {
      for (const q of shown) q.it.seen = true;
      refresh(); focus(page * size);
    }, 'chip small'));
    goods.scrollTop = top;
    const read = () => { it.seen = true; refresh(); focus(index); };
    const compareInBag = () => { it.seen = true; compare(it, slot); };
    card.replaceChildren(el('div', 'acts',
      btn('装備欄で比べる', compareInBag, 'main'),
      btn('保護して次へ', () => { protect(it); read(); }),
      btn('確認して次へ', read),
      recycle.has(it.id) ? btn('分解から外す', () => toggle(it), 'chip gold') :
        quickScrap(it, g.wish, g.reserved) ? btn('分解に加える', () => toggle(it), 'chip') : null));
    const ids = gifts.get(it);
    if (ids) card.append(el('div', 'small engraved', '未読の細工　' + ids.map(id => VIRTUES[id].label).join('・')));
    if (pair) {
      const name = (id: string) => VIRTUES[id].label;
      const from = it.virtues.includes(pair.lhs) ? pair.rhs : pair.lhs;
      const source = it.virtues.includes(from) ? 'この一品で' : '装備中の細工と';
      card.append(el('div', 'small gold', source + '　' + name(pair.lhs) + ' ＋ ' + name(pair.rhs)),
        el('div', 'small', pair.use));
    }
    const which = slot === 'ring1' ? '左手の' : slot === 'ring2' ? '右手の' : '';
    if (now) card.append(el('div', 'small', which, itemLabel(now), ' と比較'));
    card.append(itemCard(it, now, g));
    card.scrollTop = 0;
  }
  refresh();
  // 候補から前の品を分解すると、読んでいた品のページが繰り上がる。
  if (at?.id !== undefined) {
    const kept = tab.list.findIndex(d => d.it.id === at.id);
    if (kept >= 0) index = kept;
  }
  draw();
}
