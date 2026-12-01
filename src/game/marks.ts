// 行き先の印（設計書 §31）。
// 運んでいる資源・担いでいる亡骸・連れている人を、どこへ持っていけば終わるかを返す。描くのは renderer。
//   - 資源：納められる倉庫・聖堂。自分の集落では柵の門にも（柵に入れば食料のほかは納まる。柵のない集落では聖堂）。
//   - 亡骸・骨：弔ってもらえる集落の墓地の入り口・灰の碑（どちらもなければ聖堂）。
//   - 連れている人：行き先の集落の門（柵のない集落では聖堂）。開拓者は新しい集落を開く地点。
// 画面端の矢印は一つだけ、一番行くべき所に向ける（亡骸 → 連れている人 → 資源の順）。
import type { Game } from './game';
import type { Building, Settlement, Stock } from './types';
import { isStanding, isGate } from './buildings';
import { graveplots, freePlot, ashStele, corpseOf } from './funeral';
import { followers } from './travel';
import { dist } from '../core/math';
import { deliverable } from './expedition';

export type MarkIcon = keyof Stock | 'corpse' | 'people';

export interface Mark {
  x: number;
  y: number;
  /** 絵を浮かべる高さ（建物の上）。 */
  z: number;
  icons: MarkIcon[];
  sid: number;
  what: 'gate' | 'store' | 'rite';
}

export interface Destinations {
  marks: Mark[];
  /** 画面端の矢印を向ける印（marks の一つ）。 */
  arrow: Mark | null;
}

const RES_ORDER: (keyof Stock)[] = ['iron', 'food', 'herb', 'wood', 'stone'];

/** 印を浮かべる高さ（建物の絵の上）。 */
const Z: Partial<Record<Building['type'], number>> = { chapel: 74, storehouse: 50, graveplot: 22, ashstele: 34 };
const GATE_Z = 44;

/** 印を出してよい集落：落ちておらず、主人公の集落か、見たことのある集落。 */
function known(g: Game, s: Settlement): boolean {
  return !s.fallen && (s.id === g.boundSid || !!s.seen);
}

/** 集落の入り口：主人公に近い方の門（建った門がなければ、柵のない集落なので聖堂。それもなければ集落の真ん中）。 */
function entrance(g: Game, s: Settlement): { x: number; y: number; z: number } {
  const k = g.knight;
  let best: Building | undefined, bd = Infinity;
  for (const b of g.bOf(s)) {
    if (!isGate(b.type) || b.progress < 1) continue;
    const d = dist(k.x, k.y, b.x, b.y);
    if (d < bd) { bd = d; best = b; }
  }
  if (best) return { x: best.x, y: best.y, z: GATE_Z };
  const ch = g.bOf(s).find((b) => b.type === 'chapel');
  return ch ? { x: ch.x, y: ch.y, z: Z.chapel! } : { x: s.x, y: s.y, z: 20 };
}

function nearest(g: Game, ms: Mark[]): Mark | null {
  const k = g.knight;
  let best: Mark | null = null, bd = Infinity;
  for (const m of ms) {
    const d = dist(k.x, k.y, m.x, m.y);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}

/** 運んでいる資源（運ぶ欄と同じ順）。 */
export function carriedRes(g: Game): (keyof Stock)[] {
  const c = g.knight.carrying;
  return RES_ORDER.filter((r) => (c[r] ?? 0) > 0);
}

/** 運んできた物を、この倉庫・聖堂で納められるか（自分の集落では食料がある時だけ。ほかは柵で納まる。礼にもらった物はくれた集落には納めない）。 */
export function canDeliverAt(g: Game, b: Building): boolean {
  if ((b.type !== 'chapel' && b.type !== 'storehouse') || !isStanding(b)) return false;
  const res = deliverableRes(g, b.sid);
  if (!res.length) return false;
  return b.sid !== g.boundSid || res.includes('food');
}

/** この集落に納められる物（礼にもらった物は、くれた集落には納め直せない。§26）。 */
export function deliverableRes(g: Game, sid: number): (keyof Stock)[] {
  return RES_ORDER.filter((r) => deliverable(g, sid, r) > 0);
}

/** 連れている人の行き先の集落（決まっていなければ、着けば住みつく集落のうち一番近い所。travel の joinsHere と同じ決まり：
 *  移り住む人はどこでもよく、ほかの旅の人は出てきた集落のほか）。開拓者は集落でなく地点へ向かうので undefined。 */
export function followerDest(g: Game, rid: number): Settlement | undefined {
  const r = g.resident(rid);
  const t = r?.trip;
  if (!r || !t) return undefined;
  if (t.to >= 0) {
    const s = g.settlement(t.to);
    return s && !s.fallen ? s : undefined;
  }
  if (t.kind === 'pioneer') return undefined;
  let best: Settlement | undefined, bd = Infinity;
  for (const s of g.settlements) {
    if (s.fallen || (t.kind !== 'migrant' && s.id === t.from)) continue;
    const d = dist(r.x, r.y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export function destinations(g: Game): Destinations {
  const k = g.knight;
  const marks: Mark[] = [];
  if (k.dead) return { marks, arrow: null };
  /** 同じ場所の印は一つにまとめ、絵を並べる。 */
  const add = (m: Mark): Mark => {
    const same = marks.find((o) => o.x === m.x && o.y === m.y);
    if (!same) { marks.push(m); return m; }
    for (const i of m.icons) if (!same.icons.includes(i)) same.icons.push(i);
    return same;
  };
  let arrow: Mark | null = null;

  // 亡骸・骨。
  const corpse = corpseOf(g, k.corpse);
  if (corpse) {
    const bySid = new Map<number, Mark[]>();
    for (const s of g.settlements) {
      if (!known(g, s)) continue;
      const ms: Mark[] = [];
      const gp = freePlot(g, s) ?? graveplots(g, s)[0];
      if (gp) ms.push(add({ x: gp.x, y: gp.y + gp.d / 2, z: Z.graveplot!, icons: ['corpse'], sid: s.id, what: 'rite' }));
      const st = ashStele(g, s);
      if (st) ms.push(add({ x: st.x, y: st.y, z: Z.ashstele!, icons: ['corpse'], sid: s.id, what: 'rite' }));
      if (!ms.length) {
        const ch = g.bOf(s).find((b) => b.type === 'chapel');
        if (ch) ms.push(add({ x: ch.x, y: ch.y, z: Z.chapel!, icons: ['corpse'], sid: s.id, what: 'rite' }));
      }
      if (ms.length) bySid.set(s.id, ms);
    }
    // 矢印：その人の集落へ（落ちた・知らない集落なら、一番近い弔いの場へ）。
    const own = bySid.get(corpse.sid);
    arrow = nearest(g, own ?? [...bySid.values()].flat());
  }

  // 連れている人。
  let followArrow: Mark | null = null;
  for (const r of followers(g)) {
    const s = followerDest(g, r.id);
    // 開拓者は、新しい集落を開く地点の上に出す。
    const m = s ? add({ ...entrance(g, s), icons: ['people'], sid: s.id, what: 'gate' })
      : r.trip?.kind === 'pioneer' ? add({ x: r.trip.tx, y: r.trip.ty, z: 20, icons: ['people'], sid: -1, what: 'gate' })
      : null;
    if (m) followArrow ??= m;
  }
  arrow ??= followArrow;

  // 資源。
  const res = carriedRes(g);
  if (res.length) {
    const nonFood = res.filter((r) => r !== 'food');
    let homeGate: Mark | null = null;
    const stores: Mark[] = [];
    for (const s of g.settlements) {
      if (!known(g, s)) continue;
      const bound = s.id === g.boundSid;
      if (bound && nonFood.length) {
        homeGate = add({ ...entrance(g, s), icons: nonFood, sid: s.id, what: 'gate' });
      }
      for (const b of g.bOf(s)) {
        if (!canDeliverAt(g, b)) continue;
        const m = add({ x: b.x, y: b.y, z: Z[b.type]!, icons: bound ? ['food'] : deliverableRes(g, s.id), sid: s.id, what: 'store' });
        stores.push(m);
      }
    }
    // 矢印：食料のほかを運んでいれば自分の集落の門へ。食料だけなら、一番近い倉庫・聖堂へ（自分の集落でも、ほかの集落でも）。
    const resArrow = homeGate ?? nearest(g, stores);
    arrow ??= resArrow;
  }
  return { marks, arrow };
}
