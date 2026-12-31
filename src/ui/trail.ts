// 一品の目印は旅の記録に、どの手掛かりを追うかは地図の旗と同じく今の旅の間だけ残す。
import { knownOrder } from '../game/orders';
import { requirement } from './deliveries';
import type { Game } from '../game/game';
import { blockedStair, itinerary, stopsFor, type Itinerary, type Stop } from '../game/itinerary';
import { BOSSES } from '../game/deep-bosses';
import { FOES } from '../game/foes';
import { HUNTS } from '../game/hunts';
import { WORLD } from '../game/places';
import { UNIQUES } from '../game/uniques';
import { VIRTUES } from '../game/properties';
import { spotShown, usablePortal } from '../game/spots';
import type { Portal, Spot } from '../world/zone';
import { fromStop } from './opponents';
import { btn, el, onChoice } from './dom';

const name = (s: Stop) => s.kind === 'order' ? '細工のそろう逸品' : s.kind === 'hunt' ? HUNTS.find(v => v.id === s.key)!.name :
  s.kind === 'relic' ? UNIQUES[s.key].name : s.kind === 'chance' ? '細工が出やすい土地' :
  s.kind === 'land' ? '地方の戦利品' : BOSSES[s.key]?.title ?? FOES[s.key].name;
const label = (id: string) => VIRTUES[id].label;
const place = (id: string) => WORLD[id].name;

function orderGone(g: Game, s: Stop): boolean {
  // 再抽選は夜の深さが変わった時だけ。地図を閉じた後の毎フレームに再計算は要らない。
  return g.depth !== s.depth || !!g.flags['slain:' + s.key] || !!g.flags['won:' + s.zone + '/wing']
    || g.boss?.boss === s.key && g.boss.recognized === false;
}

export class Trail {
  stop?: Stop;
  route?: Itinerary;
  step?: Portal | Spot;
  private stamp = -1;
  private post = 0;
  private day = -1;
  private wish: Game['wish'] = null;

  set(g?: Game, stop?: Stop) {
    this.wish = g?.wish ?? null;
    this.stop = stop;
    this.stamp = -1;
    this.step = this.route = undefined;
  }

  update(g: Game) {
    const s = this.stop;
    if (!s) return;
    // 以前戦った相手を別の場所で倒した時は、新しい足跡を勝手に追わない。
    if (g.wish !== this.wish || (s.kind === 'foe' || s.kind === 'giant') && g.tracks[s.key] !== s.zone ||
        s.kind === 'order' && orderGone(g,s) ||
        s.kind === 'lord' && g.flags['slain:' + s.key] ||
        s.kind === 'hunt' && g.flags['won:hunt/' + s.key]) {
      this.set();
      return;
    }
    const z = g.zone, post = g.flags['post:' + z.id] ?? 0;
    // 門・前哨への移動は区画に入る時に計算し、歩いている最中には全経路を検索しない。
    // 夜明けに別の前哨が落ちることもある。
    if (this.stamp !== g.zoneStamp || post !== this.post || this.day !== g.day) {
      this.day = g.day;
      this.stamp = g.zoneStamp;
      this.post = post;
      this.route = itinerary(g, s.zone);
    }
    this.step = undefined;
    if (g.horde || g.boss || !this.route || z.id === s.zone) return;
    const { walk, via } = this.route;
    if (via.length && (z.id === 'home' || post === 1) && via[0] !== z.id) {
      const kind = z.id === 'home' ? 'gate' : 'post';
      this.step = z.spots.find(q => q.kind === kind && spotShown(g, q));
    }
    this.step ??= z.portals.find(q => q.to === walk[1]);
  }

  heading(g: Game): string {
    const s = this.stop;
    if (!s || g.horde || g.boss) return '';
    if (s.zone === g.zone.id) return '◇ ' + (s.kind === 'land' || s.kind === 'chance' || s.kind === 'order' ? s.find.map(label).join('・')
      : s.kind === 'hunt' ? '夜に探す　' + name(s) : s.kind === 'lord' || s.kind === 'relic' ? name(s) : '遭遇地　' + name(s));
    const p = this.step;
    if (!p) return '◇ ' + place(s.zone) + 'への道';
    if ('to' in p) return usablePortal(g, p) ? '◇ ' + place(p.to) + '　道を開く' : '◇ ' + place(p.to) + 'へ';
    const start = this.route!.via[0];
    if (start === 'home') return '◇ 前哨から聖堂へ';
    return '◇ ' + (p.kind === 'gate' ? '門から' : '前哨から') + place(start) + 'へ';
  }
}

const line = (path: string[]) => path.map(place).join(' → ');

export function directions(g: Game, trail: Trail, pick: (s?: Stop) => void, compare: (id: string) => void): HTMLElement | null {
  if (!g.wish || g.horde) return null;
  const options = stopsFor(g, g.wish);
  if (!options.length) return null;
  const current = trail.stop;
  const menu = document.createElement('select');
  menu.className = 'by-effect';
  menu.setAttribute('aria-label', '細工を探す行き先');
  menu.append(new Option(current ? '道案内を外す' : '歩いた所から選ぶ', '', false, !current));
  for (const row of options) {
    const title = place(row.zone) + '　' + name(row);
    const hit = current && row.kind === current.kind && row.key === current.key && row.zone === current.zone;
    menu.append(new Option(title, row.kind + '/' + row.key, false, !!hit));
  }
  onChoice(menu, () => pick(options[menu.selectedIndex - 1]));
  const box = el('div', 'itinerary small', el('label', 'sort versus', '行き先', menu));
  if (!current || !trail.route) return box;
  const s = current, { walk, via } = trail.route;
  const from = s.unique ? s.kind === 'chance' ? '細工が出やすい' : s.kind === 'relic' ? 'ゆかりの土地' : name(s) :
    s.kind === 'order' ? name(s) : s.kind === 'hunt' ? '夜の頼まれ事' : s.kind === 'lord' ? '主の戦利品' :
    s.kind === 'land' ? '出やすい細工' : '以前の遭遇地';
  const foe = fromStop(g, s);
  box.append(el('div', 'loot-links gold', from + '　' + (s.unique && s.kind !== 'chance' ? UNIQUES[s.unique].name : s.find.map(label).join('・')) +
    (s.local && s.find.length === 1 ? '　土地　' + label(s.local) : ''),
    foe ? btn('武器を比べる', () => compare(foe)) : null));
  if (s.kind === 'order') {
    const q = knownOrder(g,s.zone);
    if (q) box.append(el('div', '', requirement(g,q)));
  }
  if (s.kind === 'chance') box.append(el('div', '', '品そのものは珍しい。'));
  if (s.kind === 'lord' && s.unique) box.append(el('div', '', '付く細工は一つ。どれになるかは分からない。'));
  if (walk.length > 1) box.append(el('div', '', '徒歩　' + line(walk.slice(1))));
  if (via.length) {
    const start = via[0];
    const how = start === 'home' ? '門へ戻る' :
      g.zone.id === 'home' ? '門から前哨へ' : g.flags['post:' + g.zone.id] === 1 ? '前哨から' : '帰還後、門から';
    box.append(el('div', 'up', how + '　' + line(via)));
  }
  const p = trail.step;
  if (p && 'to' in p) {
    const gate = usablePortal(g, p);
    if (gate) box.append(el('div', 'gold', gate));
  }
  // 歩く道と前哨経由で同じ階段を通る時は、どちらからでも必要な支度を一度だけ示す。
  const gate = blockedStair(g, via.length ? via : walk);
  if (gate && gate.zone !== g.zone.id) {
    const who = gate.keeper ? '「' + FOES[gate.keeper].name + '」' : '主';
    box.append(el('div', 'gold', place(gate.zone) + 'で' + who + 'を倒して階段を開く'));
  }
  if (s.kind === 'giant' || s.kind === 'foe') box.append(el('div', '', '今もいるとは限らない。'));
  if (g.zone.id === s.zone) box.append(el('div', 'up', 'この辺りを探す。'));
  if (!walk.length && !via.length) box.append(el('div', '', '歩いた道がつながっていない。'));
  return box;
}
