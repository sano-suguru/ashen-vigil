import type { Game } from '../game/game';
import { levelFor, WORLD } from '../game/places';
import { wayBack } from '../game/return-trip';
import { huntClues } from '../game/leads';
import { usablePortal } from '../game/spots';
import { VIRTUES } from '../game/properties';
import { FOES } from '../game/foes';
import { BOSSES } from '../game/deep-bosses';
import { btn, el } from './dom';
import { mark, type MappedRoad, type MapView } from './map';

function flag(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 11;
  cv.getContext('2d')!.drawImage(mark('way'), 0, 0);
  return cv;
}

/** 発見した入口を指して行き先を読む。地図を開いたまま歩けないので、一本だけ旗を立てておける。 */
export function waymarks(g: Game, map: MapView) {
  const cv = document.createElement('canvas');
  cv.className = 'bigmap'; cv.width = cv.height = 326;
  const roads: MappedRoad[] = [];
  map.update(g);
  map.draw(g, cv, 0, true, roads);
  const pins = el('div', 'road-pins'), tip = el('div', 'road-tip');
  tip.hidden = true;
  const sheet = el('div', 'bigmap-wrap', cv, pins);
  const buttons = new Map<HTMLButtonElement, MappedRoad>();
  const guide = el('div', 'road-guide small');
  function refresh() {
    for (const [b, row] of buttons) b.setAttribute('aria-pressed', String(row.portal === map.way));
    guide.replaceChildren();
    if (!roads.length) return;
    guide.append(flag(), map.way ? WORLD[map.way.to].name + '　もう一度選ぶと旗を外す' : '地図で道や階段を選ぶと、小地図に旗が立つ');
  }
  const next = wayBack(g)[1];
  let current: HTMLButtonElement | null = null;
  for (const row of roads) {
    const { portal: p, x, y } = row, site = WORLD[p.to];
    const lv = levelFor(site, g.level, g.depth);
    const stop = usablePortal(g, p);
    const first = !g.flags['seen:' + p.to];
    const status = first ? '未踏' : g.flags['site:' + p.to] ? '主は眠った' : '';
    const title = site.name + (p.to === 'home' ? '' : '　レベル ' + lv);
    const past = new Map<string, string[]>();
    for (const { effect, kind } of huntClues(g, p.to)) {
      const name = BOSSES[kind]?.title ?? FOES[kind].name;
      past.set(name, [...(past.get(name) ?? []), VIRTUES[effect].label]);
    }
    const clues = Array.from(past, ([name, effects]) => name + '　' + effects.join('・'));
    if (clues.length) clues.unshift('前に倒した敵と出やすい細工');
    const sought = !!g.lost && p.to === next;
    if (sought) clues.unshift('落とした荷に通じる道');
    const show = () => {
      current = b;
      tip.hidden = false;
      tip.style.left = `clamp(34%, ${x * 100}%, 66%)`;
      tip.style.top = `${y * 100}%`;
      tip.classList.toggle('above', y > 0.5);
      tip.replaceChildren(el('div', 'gold', title), stop ? el('div', 'small', stop) : status ? el('div', 'small', status) : '',
        ...clues.map(c => el('div', 'small', c)), el('div', 'small', map.way === p ? '旗を外す' : 'ここに旗を立てる'));
    };
    const b = btn(flag(), () => {
      map.way = map.way === p ? undefined : p;
      refresh(); show();
    }, 'road-pin');
    b.style.left = `${x * 100}%`;
    b.style.top = `${y * 100}%`;
    b.classList.toggle('quarry-road', past.size > 0);
    if (sought) b.classList.add('baggage-road');
    b.setAttribute('aria-label', [title, stop || status, ...clues].filter(Boolean).join('。'));
    const hide = () => { if (current === b) { tip.hidden = true; current = null; } };
    b.addEventListener('mouseenter', show); b.addEventListener('mouseleave', hide);
    b.addEventListener('focus', show); b.addEventListener('blur', hide);
    buttons.set(b, row);
    pins.append(b);
  }
  pins.append(tip);
  refresh();
  return { sheet, guide };
}
