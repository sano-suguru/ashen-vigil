// 鍛冶場で宿す時と、既に穢れのある品を装備する時で同じ上限を見せる。
import type { Game } from '../game/game';
import type { Item, Stats } from '../game/types';
import { slotFor, SLOTS } from '../game/gear';
import { TAINT_LIMIT, TAINTS } from '../game/taints';
import { statsFor } from '../game/hero';
import { btn, el, img } from './dom';
import { miscIcon } from './icons';

function otherSlots(g: Game, id: string, except?: Item | null): string[] {
  return SLOTS.filter(({slot}) => g.gear[slot]?.taint === id && g.gear[slot] !== except)
    .map(s => s.slot === 'ring1' ? '指輪1' : s.slot === 'ring2' ? '指輪2' : s.name);
}

export function taintNote(g: Game, it: Item, vs?: Item | null): HTMLElement | null {
  if (!it.taint) return null;
  const other = otherSlots(g, it.taint, vs ?? it);
  if (!other.length) return null;
  const worn = g.gear[slotFor(g.gear, it)] === it;
  const note = other.length >= TAINT_LIMIT
    ? worn ? 'この品を外しても効き目は同じ' : '持ち替えてもこの分は増えない'
    : worn ? '合わせて2つ分' : '重ねると力も代償も2つ分';
  return el('span', 'small gold', `${other.join('・')}にも宿る。${note}。`);
}

// 持てる本数や最大体力が減ると、直後に外しても中身は戻らない。
export function overLimit(g: Game, stats: Stats): string {
  const { flasks, hp } = g.hero;
  const cut = [];
  if (flasks > stats.flask) cut.push(`薬${flasks - stats.flask}本`);
  const lost = Math.round(hp) - Math.round(stats.hp);
  if (lost > 0) cut.push(`体力${lost}`);
  return cut.length ? `上限を超える${cut.join('と')}を失う` : '';
}

function limitChange(g: Game, it: Item, taint?: string): HTMLElement | null {
  const slot = slotFor(g.gear, it);
  const { stats } = statsFor(g, { ...g.gear, [slot]: { ...it, taint } });
  const changes = [];
  if (stats.flask !== g.stats.flask) changes.push(`薬の上限 ${g.stats.flask} → ${stats.flask}本`);
  if (Math.round(stats.hp) !== Math.round(g.stats.hp)) changes.push(`最大体力 ${Math.round(g.stats.hp)} → ${Math.round(stats.hp)}`);
  if (!changes.length) return null;
  const lost = overLimit(g, stats);
  return el('span', 'small gold', changes.join('、'), lost ? el('span','small down', `　${lost}`) : null);
}

export function stainChoices(g: Game, it: Item | null, choose: (id?: string) => void): HTMLElement {
  const list = el('div', 'scroll list', el('div', 'small', `一品に一つ。同じ穢れは全身で${TAINT_LIMIT}つ分まで。外すと手元に戻る。`));
  if (it?.taint) {
    const t = TAINTS[it.taint], note = taintNote(g,it);
    list.append(btn(el('span', 'nm', `「${t.name}」を外す`, el('span','small',`${t.gain}／${t.loss}`),
      note, limitChange(g,it)), () => choose()));
  }
  if (!g.taints.length) {
    list.append(el('div', 'small', '手元に穢れがない。強敵の亡骸に残る。'));
    return list;
  }
  const counts = new Map<string,number>();
  for (const id of g.taints) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id,count] of counts) {
    const t = TAINTS[id], other = otherSlots(g,id,it);
    const same = it?.taint === id, full = other.length >= TAINT_LIMIT;
    const which = same ? 'この品に宿っている' : full ? `${other.join('・')}で上限` :
      other.length ? `${other.join('・')}と重ねる` : '';
    list.append(btn([img(miscIcon('taint'), 'mi'), el('span','nm',
      `${t.name}${count > 1 ? ` ×${count}` : ''}`,
      which ? el('span','small gold', `　${which}`) : null,
      el('span','small up', t.gain), el('span','small down', t.loss),
      it && !same && !full ? limitChange(g,it,id) : null)], () => choose(id), '', !it || same || full));
  }
  return list;
}
