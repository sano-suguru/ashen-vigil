// 世界に時の流れが見える物（§33 の 32。人生と人生の間の早送りで、景色が移り変わるように）。
// - 木：切り株から若木が生え、何季節もかけて育ち、育ちきるとまた切れる。
// - 数字で進める集落も、採った木材の分だけ、集落に近い木から実際に切る（森の縁が集落から退いていく）。
// - 家：住む人がいなくなった家は、夜明けごとに空き家の日を数える（描く時に傷んで見せる）。
import type { Game } from './game';
import type { Prop, Settlement } from './types';
import { RING_R as RING_R_ } from './constants';
import { dist as dist_ } from '../core/math';
import { seasonOf } from './time';
import { regrowOccupied as regrowOccupied_, regrowCover as regrowCover_ } from './residents';

const RING_R = RING_R_, dist = dist_, regrowOccupied = regrowOccupied_, regrowCover = regrowCover_;

/** 切り株から若木が生える確率（夜明けごと）。 */
const SPROUT = 0.05;
/** 生えたばかりの若木の育ち。 */
const SAPLING = 0.12;
/** 一日に育つ分（冬は育たない）。若木から育ちきるまで 30 日ほど（一年半）。 */
const GROW_PER_DAY = 1 / 30;
/** 数字で進める集落が、木を一本切るのに当たる木材（一人ずつ動く時と同じ：3 回切って 5 ずつ）。 */
export const WOOD_PER_TREE = 15;
/** 数字で進める集落が一日に切る木の数の上限。 */
const FELL_PER_DAY = 2;
/** 数字で進める集落が木を切る範囲（集落の真ん中から）。輪の内の木は開く時に片付けてある。 */
const FELL_R = RING_R + 320;
/** 木の数（若木・育ちきった木の amount）。 */
const TREE_AMOUNT = 3;

export function onDawn(g: Game): void {
  growTrees(g);
  fellAbstract(g);
  countEmptyHouses(g);
}

/** 切り株から若木が生え、若木が育つ。 */
function growTrees(g: Game): void {
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  const props = g.world.props;
  // 建物と柵の輪はこの間変わらない。最初に木の場所を調べる時にだけ近くの建物を探す準備をする。
  let covered: ReturnType<typeof regrowCover> | undefined;
  let grown = false;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.kind === 'stump') {
      if (p.hidden || !g.rng.chance(SPROUT)) continue;
      covered ??= regrowCover(g);
      if (covered(p.x, p.y, p.r) || regrowOccupied(g, p.x, p.y, p.r)) continue;
      p.kind = 'tree';
      p.amount = 0;
      p.grow = SAPLING;
      p.variant = regrowVariant(g, p.variant);
    } else if (p.kind === 'tree' && p.grow != null && p.grow < 1 && !p.hidden) {
      // 若木の上に建物が建った・柵の輪が広がった：若木は片付けられた（描かず、もう生えない）。
      covered ??= regrowCover(g);
      if (covered(p.x, p.y, p.r)) { p.hidden = true; continue; }
      if (winter) continue;
      const next = Math.min(1, p.grow + GROW_PER_DAY);
      if (next < 1) { p.grow = next; continue; }
      // 育ちきった木は、また道を塞ぐ。その間に建物が建った・輪が広がった・人や獣が立っている所では、育ちきるのを待つ。
      if (regrowOccupied(g, p.x, p.y, p.r)) continue;
      p.grow = 1;
      p.amount = TREE_AMOUNT;
      // 若木は通れる（amount が 0）。切り株もマスを塞がない。育ちきった時に、その木のマスだけを塞ぐ。
      g.world.propSolidified(i);
      grown = true;
    }
  }
  // 屍者の進路（フローフィールド）も、塞がった木を避けるよう計算し直す。
  if (grown) g.flowDirty = true;
}

/** 生え直す木の姿：切られた木と同じ仲間（広葉樹・針葉樹・枯れ木）から選ぶ。焼けた木の跡からは枯れ木が生える。 */
function regrowVariant(g: Game, was: number): number {
  if (was <= 2) return g.rng.int(0, 2);
  if (was <= 4) return g.rng.int(3, 4);
  return g.rng.int(5, 6);
}

// 木と切り株は位置が変わらず、同じ番号のまま生え直す。育ちや残量は毎朝調べる。
const woods = new WeakMap<Settlement, { props: Prop[]; count: number; x: number; y: number; order: number[] }>();

/** 集落から伐採できる範囲の木と切り株を近い順に。距離が同じなら物の番号が小さい方から。 */
function nearbyTrees(g: Game, s: Settlement): readonly number[] {
  const props = g.world.props, { x, y } = s;
  const old = woods.get(s);
  if (old && old.props === props && old.count === props.length && old.x === x && old.y === y) return old.order;
  const trees: { i: number; d: number }[] = [];
  g.world.eachPropNear(x - FELL_R, y - FELL_R, x + FELL_R, y + FELL_R, (i) => {
    const p = props[i];
    if (p.kind !== 'tree' && p.kind !== 'stump') return;
    const d = dist(p.x, p.y, x, y);
    if (d < FELL_R) trees.push({ i, d });
  });
  trees.sort((a, b) => a.d - b.d || a.i - b.i);
  const order = trees.map((t) => t.i);
  woods.set(s, { props, count: props.length, x, y, order });
  return order;
}

/** 数字で進める集落は、採った木材の分だけ、集落に近い育ちきった木から切る。 */
function fellAbstract(g: Game): void {
  const props = g.world.props;
  for (const s of g.settlements) {
    if (s.fallen || g.detailed.has(s.id) || (s.woodCut ?? 0) < WOOD_PER_TREE) continue;
    const n = Math.min(FELL_PER_DAY, Math.floor((s.woodCut ?? 0) / WOOD_PER_TREE));
    s.woodCut = (s.woodCut ?? 0) - n * WOOD_PER_TREE;
    // 溜めすぎない（切れる木がない間に採った分を、後でまとめて切らない）。
    s.woodCut = Math.min(s.woodCut, WOOD_PER_TREE);
    // 先の集落が切った木はここではもう切り株になっている。
    let cut = 0;
    for (const i of nearbyTrees(g, s)) {
      const p = props[i];
      if (p.kind !== 'tree' || p.amount <= 0 || p.hidden) continue;
      p.amount = 0;
      p.kind = 'stump';
      p.grow = undefined;
      g.world.clearProp(i);
      g.flowDirty = true; // 屍者の進路も、開いた所を通るよう計算し直す
      if (++cut === n) break;
    }
  }
}

/** 住む人のいない家の、空き家の日を数える。 */
function countEmptyHouses(g: Game): void {
  const lived = new Set<number>();
  for (const r of g.residents) if (r.alive && r.homeId != null) lived.add(r.homeId);
  for (const b of g.buildings) {
    if (b.type !== 'house') continue;
    if (lived.has(b.id) || b.progress < 1) b.emptyDays = undefined;
    else b.emptyDays = (b.emptyDays ?? 0) + 1;
  }
}

/** 空き家の傷み（描く時の傷みに足す。0..0.6）。空いて 3 日から少しずつ、15 日ほどで崩れかけに見える。 */
export function emptyWear(days: number | undefined): number {
  return days == null || days < 3 ? 0 : Math.min(0.6, (days - 2) * 0.05);
}

/** 若木・若い木の大きさ（描く時の倍率。焼き込みの数を抑えるため 4 段に）。 */
export function growScale(grow: number | undefined): number {
  if (grow == null || grow >= 1) return 1;
  return grow < 0.3 ? 0.32 : grow < 0.55 ? 0.5 : grow < 0.8 ? 0.68 : 0.85;
}
