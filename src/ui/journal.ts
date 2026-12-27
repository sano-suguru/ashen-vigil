import type { Game } from '../game/game';
import { UNIQUES, UNIQUE_IDS } from '../game/uniques';
import { BASES } from '../game/gear';
import { WORLD } from '../game/places';
import { BOSSES } from '../game/deep-bosses';
import { NOTES } from '../game/story';
import { ORIGINS, readInscription } from '../game/origins';
import { beside, TRACES, traceOf, traced } from '../game/heirlooms';
import { el, btn, img } from './dom';
import { uniqueArt, baseIcon } from './icons';

export const seal = (id: string): HTMLElement => el('span', 'cell rank3', img(uniqueArt(id), 'art'));
const level = (g: Game, id: string): string =>
  g.level >= UNIQUES[id].from ? '鍛冶場で作れる' : `レベル ${UNIQUES[id].from} で製作可`;
export const owner = (id: string): string => {
  const u = UNIQUES[id];
  return u.boss ? BOSSES[u.boss].title : WORLD[traceOf[id].place].name;
};

/** 引用した文字と、読み手の目に入った物を同じ書き手の言葉に見せない。 */
export function inscription(g: Game, key: string): HTMLElement {
  const n = NOTES[key], t = beside[key];
  const paper = el('div', 'parch', el('h3', '', n.title), el('p', 'pre', readInscription(g.origin, key, n.text)));
  if (t) paper.append(el('p', 'trace', t.line));
  const doc = el('div', '', paper);
  if (t) doc.append(el('div', 'relic finding', seal(t.id), el('div', 'nm',
    el('span', 'rank3', UNIQUES[t.id].name), el('span', 'small gold', level(g, t.id)), el('span', 'small', UNIQUES[t.id].text))));
  return doc;
}

function rumor(place: string, id: string, note: string): HTMLElement {
  return el('div', 'relic finding', el('span', 'cell', img(baseIcon(UNIQUES[id].base), 'art')),
    el('div', 'nm', el('span', '', WORLD[place].name), el('span', 'small', `「${NOTES[note].title}」を探す　${BASES[UNIQUES[id].base].name}の手掛かり`)));
}

export function journal(g: Game, box: HTMLElement): void {
  const left = el('div', 'scroll parch'), right = el('div', 'index'), list = el('div', 'scroll');
  box.append(left, right);
  left.append(el('h3', '', ORIGINS[g.origin].name), el('p', 'pre', ORIGINS[g.origin].past));
  const read = Object.keys(g.flags).filter(k => k.startsWith('read:') && g.flags[k]).reverse().map(k => k.slice(5)).filter(n => NOTES[n]);
  if (!read.length) left.append(el('p', '', '拾った書き置きは、後でここから読み返せる。'));
  const entries = new Map<string, HTMLElement>();
  for (const n of read) {
    const t = beside[n], title = el('h3', '', NOTES[n].title);
    left.append(title, el('p', 'pre', readInscription(g.origin, n, NOTES[n].text)));
    if (t) {
      left.append(el('p', 'trace', t.line), el('p', 'small', `${owner(t.id)}　${UNIQUES[t.id].name}`));
      entries.set(t.id, title);
    }
  }

  const learn = UNIQUE_IDS.filter(id => traced(g, id) && !g.found.has(id));
  const lost = TRACES.filter(t => g.flags[`seen:${t.place}`] && !g.flags[`read:${t.note}`] && !g.found.has(t.id));
  const tabs = el('div', 'tabs');
  right.append(tabs, list);
  function line(id: string): HTMLElement {
    const u = UNIQUES[id], page = entries.get(id);
    const children = [seal(id), el('span', 'nm', el('span', 'rank3', u.name),
      el('span', 'small gold', owner(id), '　', level(g, id)), el('span', 'small', u.text))];
    if (!page) return el('div', 'relic finding', ...children);
    const link = btn(children, () => {
      left.querySelector('.target')?.classList.remove('target'); page.classList.add('target');
      page.scrollIntoView({ block: 'start', inline: 'nearest' });
    }, 'relic finding');
    link.title = `「${page.textContent}」を読み返す`;
    return link;
  }
  function draw(found: boolean): void {
    tabs.replaceChildren(btn(`手掛かり ${learn.length + lost.length}`, () => draw(false), found ? '' : 'sel'),
      btn(`固有装備 ${g.found.size}/${UNIQUE_IDS.length}`, () => draw(true), found ? 'sel' : ''));
    list.replaceChildren();
    list.scrollTop = 0;
    if (found) {
      list.append(...[...g.found].reverse().map(line));
      if (!g.found.size) list.append(el('p', 'small', '主を討つと、最初の一度はその主ゆかりの品が手に入る。'));
      return;
    }
    if (learn.length) list.append(el('h3', '', '形の分かった品'), ...learn.map(line));
    if (lost.length) list.append(el('h3', '', '見落とした書き置き'), ...lost.map(t => rumor(t.place, t.id, t.note)));
    if (!learn.length && !lost.length) list.append(el('h3', '', '名のある品'), el('p', 'small', '書き置きのそばに持ち主の痕跡が残ることがある。形が分かれば鍛冶場で作れる。'));
    list.append(el('p', 'small', '野で拾う品には専用の力のほかに細工が一つ付く。土地の名が残る品は、その地で探すと見つけやすい。'));
  }
  draw(!learn.length && !lost.length && !!g.found.size);
}
