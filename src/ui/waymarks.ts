import type { Game } from '../game/game';
import { levelFor, WORLD } from '../game/places';
import { wayBack } from '../game/return-trip';
import { huntClues } from '../game/leads';
import { usablePortal } from '../game/spots';
import { handover } from '../game/keeps';
import { PEOPLE, KEEPS } from '../game/story';
import { beside } from '../game/heirlooms';
import { UNIQUES } from '../game/uniques';
import { BASES } from '../game/gear';
import { VIRTUES } from '../game/properties';
import { FOES } from '../game/foes';
import { BOSSES } from '../game/deep-bosses';
import { btn, el } from './dom';
import { mark, type MapPin, type MapView } from './map';

function flag(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 11;
  cv.getContext('2d')!.drawImage(mark('way'), 0, 0);
  return cv;
}

/** 発見した入口と探し物、未読の物を指して行き先を読む。地図を開いたまま歩けないので、一本だけ旗を立てておける。 */
export function waymarks(g: Game, map: MapView) {
  const cv = document.createElement('canvas');
  cv.className = 'bigmap'; cv.width = cv.height = 326;
  const points: MapPin[] = [];
  map.update(g);
  map.draw(g, cv, 0, true, points);
  const pins = el('div', 'road-pins'), tip = el('div', 'road-tip');
  tip.hidden = true;
  const sheet = el('div', 'bigmap-wrap', cv, pins);
  const buttons = new Map<HTMLButtonElement, MapPin>();
  const guide = el('div', 'road-guide small');
  function refresh() {
    for (const [b, row] of buttons) b.setAttribute('aria-pressed', String(row.point === map.way));
    guide.replaceChildren();
    if (!points.length) return;
    const p = map.way;
    const name = p && ('to' in p ? WORLD[p.to].name : p.kind === 'npc' ? PEOPLE[p.data!].name : p.label);
    guide.append(flag(), name ? name + '　もう一度選ぶと旗を外す' : '道・階段・未読・探し物の印を選ぶと、小地図に旗が立つ');
  }
  const next = wayBack(g)[1];
  function describe(p: MapPin['point']) {
    if (!('to' in p)) {
      if (p.kind === 'npc') {
        const id = handover(g, p.data!);
        return { title: PEOPLE[p.data!].name, status: id ? KEEPS[id] : '', clues: [], quarry: false, sought: false };
      }
      if (p.kind === 'keep') return { title: p.label, status: '探し物', clues: [], quarry: false, sought: false };
      const t = beside[p.data!];
      const status = t ? '固有品の手掛かり　' + BASES[UNIQUES[t.id].base].name : '未読';
      return { title: p.label, status, clues: [], quarry: false, sought: false };
    }
    const site = WORLD[p.to];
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
    if (clues.length) clues.unshift('戦った相手と出やすい細工');
    const sought = !!g.lost && p.to === next;
    if (sought) clues.unshift('落とした荷に通じる道');
    if (map.trail.step === p) clues.unshift('◇ 探す品の行き先へ');
    return { title, status: stop || status, clues, quarry: past.size > 0, sought };
  }
  let current: HTMLButtonElement | null = null;
  for (const row of points) {
    const { point: p, x, y } = row;
    const { title, status, clues, quarry, sought } = describe(p);
    const show = () => {
      current = b;
      tip.hidden = false;
      tip.style.left = `clamp(34%, ${x * 100}%, 66%)`;
      tip.style.top = `${y * 100}%`;
      tip.classList.toggle('above', y > 0.5);
      tip.replaceChildren(el('div', 'gold', title), status ? el('div', 'small', status) : '',
        ...clues.map(c => el('div', 'small', c)), el('div', 'small', map.way === p ? '旗を外す' : 'ここに旗を立てる'));
    };
    const b = btn(flag(), () => {
      map.way = map.way === p ? undefined : p;
      refresh(); show();
    }, 'road-pin');
    if (!('to' in p)) b.classList.add('unread');
    b.style.left = `${x * 100}%`;
    b.style.top = `${y * 100}%`;
    b.classList.toggle('quarry-road', quarry);
    if (sought) b.classList.add('baggage-road');
    b.setAttribute('aria-label', [title, status, ...clues].filter(Boolean).join('。'));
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
