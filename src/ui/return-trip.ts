// 倒れている間に長い説明は読ませない。荷と帰り道は地図を開いた時に読める。
import type { Game } from '../game/game';
import { WORLD } from '../game/places';
import { FOES } from '../game/foes';
import { MAT_NAMES, WOUND_NAMES, type Mat } from '../game/types';
import { posts } from '../game/spots';
import { wayBack, type Fall } from '../game/return-trip';
import { el, cls } from './dom';

function wound({ cause, type }: Fall) {
  return [cause && (cause.name ?? FOES[cause.kind].name), type && WOUND_NAMES[type]].filter(Boolean).join('　');
}

export function darken(g: Game, veil: HTMLElement): void {
  const t = g.hero.dead;
  cls(veil, 'on', t > 0);
  if (t <= 0 || t >= 2.4) {
    if (veil.firstChild) veil.replaceChildren();
    return;
  }
  const f = g.lastFall;
  // 倒れている間にも大群が去ることがある。
  const state = g.horde ? 'raid' : 'quiet';
  if (veil.firstChild && veil.dataset.state === state) return;
  veil.dataset.state = state;
  const note = g.horde ? '立ち上がるたび、灯が弱る'
    : f?.dropped && g.lost ? g.lost.dock ? '荷は船出した桟橋にある' : WORLD[g.lost.zone].name + 'に荷を落とした'
    : f && !f.raid && g.lost ? '前に落とした荷は残っている' : '';
  veil.replaceChildren(el('div', 'fall', el('div', 'cause gold', f && wound(f)), '倒れた', el('div', 'where', note)));
}

/** いまいる所から歩く方が近い時は、遠回りの前哨を勧めない。 */
export function nearestPost(g: Game): string | undefined {
  if (!g.lost) return;
  const [id] = wayBack(g, [g.zone.id, 'home', ...posts(g)]);
  if (id !== g.zone.id && id !== 'home') return id;
}

export function baggage(g: Game, key: (id: string, t: string) => HTMLElement): HTMLElement | null {
  const { lost, lastFall: last } = g;
  if (!lost) return null;
  const loc = WORLD[lost.zone].name;
  const pieces = (Object.keys(MAT_NAMES) as Mat[]).filter(m => lost.mats[m] > 0);
  const route = wayBack(g).slice(1);
  const here = g.zone.id === lost.zone;
  const place = here ? 'この土地' : loc;
  const note = last?.replaced ? '前の荷は失われた。' : '新たに荷を落とすと、今の分は失われる。';
  const short = g.zone.id === 'home' && nearestPost(g);
  return el('div', 'baggage',
    el('h3', '', key('lost', '落とした荷　' + place + (lost.dock ? '・乗った桟橋' : ''))),
    el('div', '', pieces.map(m => MAT_NAMES[m] + ' ' + lost.mats[m]).join('　')),
    route.length ? el('div', 'small return-route', ...route.map((id, i) =>
      el('span', '', (i ? ' → ' : '徒歩　') + WORLD[id].name))) : null,
    short ? el('div', 'small gold', '門から「' + WORLD[short].name + '」の前哨へ行ける。') : null,
    el('div', 'small', note));
}
