import type { Game } from '../game/game';
import { patternName, rareFind } from '../game/gear';
import { firstCombination, fitsWish } from '../game/leads';
import { VIRTUES } from '../game/properties';
import { MAT_NAMES, type Item, type Mat } from '../game/types';
import { el, img } from './dom';
import { itemArtSmall, miscIcon } from './icons';

/** 素材一つで装備の知らせを押し出さない。画面に一度に載せるのは三点まで。
 * 細工を一つずつ読めるよう、持ち主の名は袋の中にだけ出す。 */
export class Pickups {
  private readonly finds = el('div', 'finds');
  private readonly rest = el('div', 'ln small');
  private readonly stock = el('div', 'ln small gains');
  private readonly notices = el('div');
  readonly root = el('div', 'log', this.notices, this.finds, this.rest, this.stock);
  private readonly goods: { row: HTMLElement; priority: number; id: number }[] = [];
  private readonly gains = new Map<Mat, { n: number; row: HTMLElement }>();

  clear(): void {
    this.goods.length = 0;
    this.gains.clear();
    for (const part of [this.finds, this.rest, this.stock, this.notices]) part.replaceChildren();
  }

  item(g: Game, it: Item, bag: string): void {
    const sought = fitsWish(it, g.wish), fresh = firstCombination(g, it);
    const priority = sought ? 7 : it.unique ? 6 : rareFind(it) ? 5 : fresh ? 4 : it.rank;
    const name = el('div', 'find-name', img(itemArtSmall(it), 'mi'), (sought ? '◇ ' : '') + patternName(it));
    const marks = it.virtues.map(id => el('span', '', VIRTUES[id].label));
    if (fresh) marks.unshift(el('span', 'engraved', '新しい組'));
    if (it.rank === 0 && it.virtues.length) marks.unshift(el('span', 'engraved', '掘り出し物'));
    const row = el('div', `ln rank${it.rank}`, name, marks.length ? el('div', 'find-marks', ...marks) : null);
    const entry = { row, priority, id: it.id };
    this.goods.push(entry);
    this.goods.sort((a, b) => b.priority - a.priority || b.id - a.id);
    const show = () => {
      // 上から時間順。優先度で入れ替わっても、残った品の並びを変えない。
      const visible = this.goods.slice(0, 3).sort((a, b) => a.id - b.id);
      this.finds.replaceChildren(...visible.map(q => q.row));
      this.rest.textContent = this.goods.length > 3 ? `ほか${this.goods.length - 3}点　${bag} で確認` : '';
    };
    show();
    setTimeout(() => {
      const i = this.goods.indexOf(entry);
      if (i < 0) return;
      this.goods.splice(i, 1);
      show();
    }, 5200);
  }

  material(kind: Mat, count: number): void {
    const prev = this.gains.get(kind);
    const n = count + (prev?.n ?? 0);
    const icon = img(miscIcon(kind), 'mi');
    icon.alt = MAT_NAMES[kind];
    const row = el('span', '', icon, `+${n}`);
    if (prev) prev.row.replaceWith(row); else this.stock.append(row);
    this.gains.set(kind, { n, row });
    setTimeout(() => {
      if (this.gains.get(kind)?.row !== row) return;
      this.gains.delete(kind);
      row.remove();
    }, 5200);
  }

  notice(icon: string | null, t: string, c: string): void {
    const row = el('div', `ln ${c}`, icon ? img(icon, 'mi') : null, t);
    for (const q of this.notices.children) if (q.textContent === t) q.remove();
    this.notices.append(row);
    while (this.notices.children.length > 3) this.notices.firstChild!.remove();
    setTimeout(() => row.remove(), 5200);
  }
}
