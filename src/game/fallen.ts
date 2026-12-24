// 落ちた町から始める。プレイヤーの集落は、昨夜、群れに門を破られて落ちた町の跡に開く。
// 焼け残った聖堂のまわりの柵の輪の外、田畑の内に、町の跡を落ち方から置く：群れの来た側（疫病の出どころの側）の古い町の壁は破られ、
// 門の通り沿いの家々は焼け落ち、破れ目から聖堂へ逃げる途中で荷車が倒れ、壁の内の囲いの家畜が死んでいる。
// 跡は建物として持ち（保存され、道を塞ぎ、ほかの建物の置き場から外れる）、住民と主人公が片付けると消えて木と石が戻る。
import type { Game } from './game';
import type { Building, BuildingType, Resource, Settlement } from './types';
import type { Job } from '../art/kinds';
import { standCell } from '../world/nav';
import { Rng } from '../core/rng';
import { dist } from '../core/math';
import { FIELD_R, CELL } from './constants';
import { BUILD_DEFS, bodyBox, lotOf, turnedHalf, isRemnant } from './buildings';
import { buildCost } from './village';
import { MALE_NAMES, FEMALE_NAMES } from './lines';
import { ringR, ringSegs, segAt, isOpenSeg, isGateSeg } from './ring';
import { blockedGround } from './village';
import { G_ROAD, G_BRIDGE, G_FORD, CACHE_LEAN } from '../world/world';

/** 門の通りに沿って並べる焼け落ちた家の数（両側の通りを合わせて）。 */
const HOUSES = 6;
/** 通りの真ん中の線から家の真ん中までの横のずれ（家の奥行きの半分と、通りの半分の幅）。 */
const STREET_SIDE = 40;
/** 柵の輪の外に空ける幅（夜に守り手と篝火が立ち、囲い足しの区画の内側が埋まらない）。 */
const RING_GAP = 30;
/** 跡どうし・ほかの建物との間。 */
const GAP = 12;

/**
 * 跡の置き場：中心 (x, y)・向き rot の、型 type の跡が置けるか。柵の輪の外、田畑の内だけ
 * （輪の内は最初の建物の置き場をふさぎ、田畑の外では町の跡に見えない）。
 */
function fits(g: Game, s: Settlement, type: BuildingType, x: number, y: number, rot: number): boolean {
  const { w, d } = lotOf(type);
  const { hw, hd } = turnedHalf(w, d, rot);
  const r = dist(x, y, s.x, s.y);
  if (r - Math.max(hw, hd) < ringR(s) + RING_GAP || r + Math.max(hw, hd) > FIELD_R) return false;
  if (blockedGround(g, x, y, hw * 2, hd * 2)) return false;
  // 道は敷地のどこを通っていても塞ぐので、敷地じゅうをマスの間隔で見る（四隅と真ん中の間を斜めに抜ける道を見落とさない）。
  for (let dy = -hd; dy <= hd; dy += CELL)
    for (let dx = -hw; dx <= hw; dx += CELL) {
      const gr = g.world.groundAt(x + dx, y + dy);
      if (gr === G_ROAD || gr === G_BRIDGE || gr === G_FORD) return false;
    }
  for (const b of g.buildings) {
    if (Math.abs(b.x - x) > 160 || Math.abs(b.y - y) > 160) continue;
    const o = turnedHalf(b.w, b.d, b.rot);
    if (Math.abs(b.x - x) < o.hw + hw + GAP && Math.abs(b.y - y) < o.hd + hd + GAP) return false;
  }
  return true;
}

/** (x, y) のそばで、置ける所を探して跡を置く（置けなければ null）。 */
function place(g: Game, rng: Rng, s: Settlement, type: BuildingType, x: number, y: number, rot: number, spread: number, variant?: number): Building | null {
  for (let t = 0; t < 12; t++) {
    const px = x + (t ? rng.range(-spread, spread) : 0), py = y + (t ? rng.range(-spread, spread) : 0);
    if (!fits(g, s, type, px, py, rot)) continue;
    const b = g.addBuilding(s, type, px, py, rot, true, undefined, variant ?? 0);
    b.left = { ...BUILD_DEFS[type].salvage };
    // 昨夜できた物なので、これまでの早送りの昔の年には描かない（past.ts は建った日から見せる）。
    b.builtDay = g.clock.day;
    return b;
  }
  return null;
}

/**
 * 落ちた町の跡を置く。集落を開く時に決まった所に建つ物・最初の畑・墓地を置いた後に呼ぶ（それらの置き場を塞がない）。
 * 置き場は集落の世界の乱数と別の乱数で決め、ほかの成り行きを変えない。
 */
export function layFallenTown(g: Game, s: Settlement): void {
  const rng = new Rng(g.world.seed ^ 0x6fa11e);
  const origin = g.world.sites[g.world.history.originSiteId];
  // 群れの来た側：疫病の出どころの向き。古い町の壁はその側で破られた。
  const breach = origin ? Math.atan2(origin.y - s.y, origin.x - s.x) : rng.range(0, Math.PI * 2);
  const R0 = ringR(s) + RING_GAP;
  layWall(g, s, breach);
  // 破れ目から聖堂へ逃げる途中で倒れた荷車。
  for (const off of [-0.25, 0.18]) {
    const a = breach + off, r = (R0 + FIELD_R) / 2;
    place(g, rng, s, 'wreckcart', s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, a, 20);
  }
  // 町の囲いで死んだ家畜：破れ目の側の田畑に。
  for (let i = 0, n = 0; i < 8 && n < 3; i++) {
    const a = breach + rng.range(-1, 1), r = FIELD_R - 80 + rng.range(-30, 30);
    if (place(g, rng, s, 'deadstock', s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, rng.range(0, Math.PI * 2), 24, n % 2)) n++;
  }
  // 門の通り（東西）の両側に、焼け落ちた家を並べる（破れ目の側の跡の後。家が場所を取り切らないように）。
  // 通りの近い方の列から埋め、塞がれていれば（畑・墓地・水など）通りから少し外れた路地の家へ回す。
  let houses = 0;
  const spots: { x: number; y: number }[] = [];
  for (const row of [0, 1])
    for (const dir of [0, Math.PI])
      for (const side of [-1, 1]) spots.push({ x: s.x + Math.cos(dir) * (R0 + 48 + row * 76), y: s.y + side * STREET_SIDE });
  for (const dir of [0, Math.PI])
    for (const off of [-0.75, 0.75]) { const a = dir + off, r = R0 + 70; spots.push({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r }); }
  for (const p of spots) {
    if (houses >= HOUSES) break;
    if (place(g, rng, s, 'burnthouse', p.x, p.y, 0, 18, rng.int(0, 2))) houses++;
  }
  // 焼けた家の脇と倒れた荷車のそばに、持ち出せずに散らばった家財（壺と木箱）。蓄えを抱えたまま破られた町なので、中身が残りやすい。
  // 建物の体の下と、柵の輪のそば（夜に守り手と篝火が立つ所）には置かない。
  const ringIn = ringR(s) + RING_GAP * 2;
  const under = (x: number, y: number) => dist(x, y, s.x, s.y) < ringIn
    || g.buildings.some((b) => { const r = bodyBox(b); return x > r.x0 - 6 && x < r.x1 + 6 && y > r.y0 - 6 && y < r.y1 + 6; });
  for (const b of remnantsOf(g, s)) {
    if (b.type !== 'burnthouse' && b.type !== 'wreckcart') continue;
    if (!rng.chance(0.6)) continue;
    const a = rng.range(0, Math.PI * 2), d = rng.range(22, 30);
    const n = g.world.placeCaches(rng, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, rng.int(1, 2), true, under, CACHE_LEAN.horde);
    for (let i = 0; i < n; i++) g.cacheOpen.push(false);
  }
  layDead(g, rng, s, under);
  // 昨夜の群れに踏み荒らされた畑（踏み跡は次の日の終わりまで残る）。
  for (const b of g.bOf(s)) if (b.type === 'farm') b.trampledDay = g.clock.day;
  g.navDirty = true;
}

/** 破れ目の区画から見た、壁の残りの立つ区画（破れ目の片側に二片、もう片側に一片）。 */
const WALL_SEGS = [-2, -1, 1];

/**
 * 破られた古い町の壁：村が最初に囲う輪の線の上に、群れの来た側の破れ目を挟んで置く。
 * 壁のある区画には柵を立てず、破れ目だけを柵でふさぐ。破れ目が門の向きにかかれば、破れ目を門の区画にする。
 * 輪より外に置くと、柵の線が届かず、壁を背にできない。
 */
export function layWall(g: Game, s: Settlement, breach: number): void {
  const lv = 0, n = ringSegs(s, lv);
  let c = segAt(s, breach, lv);
  const near = [...WALL_SEGS, 0].map((k) => (c + k + n) % n);
  const gate = near.find((i) => isGateSeg(s, i, lv));
  if (gate != null) c = gate;
  for (const k of WALL_SEGS) {
    const i = (c + k + n) % n;
    if (isOpenSeg(s, i, lv) || isGateSeg(s, i, lv)) continue;
    const p = g.ringPos(s, i, lv);
    if (!wallFits(g, s, p.x, p.y, p.rot)) continue;
    const b = g.addBuilding(s, 'wallstub', p.x, p.y, p.rot, true, undefined, k < 0 ? 0 : 1);
    b.left = { ...BUILD_DEFS.wallstub.salvage };
    b.builtDay = g.clock.day;
    b.ring = i;
    b.ringLv = lv;
  }
}

/** 壁の残りを輪の線の上の (x, y) に置けるか（道・水・ほかの建物にかからない。隣の壁の残りとは重なってよい）。 */
function wallFits(g: Game, s: Settlement, x: number, y: number, rot: number): boolean {
  const { w, d } = lotOf('wallstub');
  const { hw, hd } = turnedHalf(w, d, rot);
  if (blockedGround(g, x, y, hw * 2, hd * 2)) return false;
  for (let dy = -hd; dy <= hd; dy += CELL)
    for (let dx = -hw; dx <= hw; dx += CELL) {
      const gr = g.world.groundAt(x + dx, y + dy);
      if (gr === G_ROAD || gr === G_BRIDGE || gr === G_FORD) return false;
    }
  return !g.bOf(s).some((b) => {
    if (b.type === 'wallstub') return false;
    const o = turnedHalf(b.w, b.d, b.rot);
    return Math.abs(b.x - x) < o.hw + hw + GAP && Math.abs(b.y - y) < o.hd + hd + GAP;
  });
}

/**
 * 住民が町の壁の残りを崩してよいか：資材を待っている建てかけの物に、石が足りない時だけ。
 * ふだんは、後で背にする壁として残す。
 */
export function stoneShort(g: Game, s: Settlement): boolean {
  return g.bOf(s).some((b) => b.progress < 1 && !b.supplied && !b.upgrade && (buildCost(g, s, b.type).stone ?? 0) > s.stock.stone);
}

/** 住民がいま片付けてよい跡か（町の壁の残りは、石が足りない時だけ）。主人公一人に任せると、最初の昼に弔いと重なって手が足りない。 */
export function clearable(g: Game, s: Settlement, b: Building, short = stoneShort(g, s)): boolean {
  return isRemnant(b.type) && (b.type !== 'wallstub' || short);
}

/** 夜明け：破られて崩れ切った町の壁の残りを取り払う。戻らないので、その区画は柵でふさぐことになる。 */
export function onDawn(g: Game): void {
  for (const b of g.buildings.filter((o) => o.type === 'wallstub' && o.broken)) g.removeBuilding(b);
}

/** 昨夜倒れた町の人の数（墓地を広げたくなる数より少なく。最初の昼に弔い切れる数）。 */
const DEAD_MIN = 2, DEAD_MAX = 4;
const DEAD_JOBS: Job[] = ['farmer', 'farmer', 'carpenter', 'hunter', 'gatherer'];
/** 町の落ちた夜に倒れた人の死に方（記録に残る）。 */
export const FALL_NIGHT_CAUSE = '町が落ちた夜、屍者の群れに襲われた';

/**
 * 昨夜倒れた町の人を、名と記録を持つ亡骸として置く。焼けた家の戸口と倒れた荷車のそば、破れ目から聖堂へ逃げる途中に倒れている。
 * 最初の昼に弔わなければ、その夜に起き上がる。名のない骸にはしない（弔う理由が薄れる）。
 */
function layDead(g: Game, rng: Rng, s: Settlement, under: (x: number, y: number) => boolean): void {
  const spots = rng.shuffle(remnantsOf(g, s).filter((b) => b.type === 'burnthouse' || b.type === 'wreckcart'));
  const n = rng.int(DEAD_MIN, DEAD_MAX);
  let laid = 0;
  // 名は、生きている人とも、先に置いた亡骸とも重ねない（makeResident は生きている人の名だけを避ける）。
  const used = new Set(g.residents.filter((r) => r.alive).map((r) => r.name));
  // 跡ごとに戸口のまわりを何か所か試し、置けた跡を一巡してもまだ足りなければ、二人目を同じ跡のそばに置く（狭い世界でも二人を下回らない）。
  for (let pass = 0; pass < 2 && laid < DEAD_MIN; pass++) {
    for (const b of spots) {
      if (laid >= (pass ? DEAD_MIN : n)) break;
      let x = 0, y = 0, ok = false;
      for (let t = 0; t < 8 && !ok; t++) {
        x = b.doorX + rng.range(-8 - t * 4, 8 + t * 4);
        y = b.doorY + rng.range(2, 8 + t * 4);
        ok = !under(x, y) && standCell(g.world, x, y) >= 0 && !g.corpses.some((c) => Math.abs(c.x - x) < 8 && Math.abs(c.y - y) < 8);
      }
      if (!ok) continue;
      const sex = rng.chance(0.5) ? 'm' : 'f';
      const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((nm) => !used.has(nm));
      const r = g.makeResident(s.id, sex, rng.int(16, 62), rng.pick(DEAD_JOBS), 'founder', x, y, pool.length ? rng.pick(pool) : undefined, rng);
      used.add(r.name);
      r.alive = false;
      r.hp = 0;
      r.deathDay = g.clock.day;
      r.deathCause = FALL_NIGHT_CAUSE;
      g.note(r, `${FALL_NIGHT_CAUSE}。享年${Math.floor(r.age)}。`);
      g.corpses.push({ id: g.id(), rid: r.id, x, y, sid: s.id, riseDay: g.clock.day });
      laid++;
    }
  }
  g.residentsChanged();
}

/** 集落の、まだ片付けていない落ちた町の跡。 */
export function remnantsOf(g: Game, s: Settlement): Building[] {
  return g.bOf(s).filter((b) => isRemnant(b.type));
}

/** 片付けて一度に取る物の上限（住民が一度に運ぶ量）。 */
export const CLEAR_TAKE = 5;

/**
 * 跡を一度片付ける：残りから room までを取り（木を先に）、取り切ったら跡を取り払う。
 * 取った物を返す（死んだ家畜のように何も出ない跡は、取り払うだけで null）。
 */
export function clearStep(g: Game, b: Building, room: number): { res: Resource; amt: number } | null {
  const left = b.left ?? {};
  const res = clearYields(b);
  const amt = res ? Math.min(room, left[res]!) : 0;
  if (res && amt > 0) left[res]! -= amt;
  if (!((left.wood ?? 0) > 0 || (left.stone ?? 0) > 0)) g.removeBuilding(b);
  return res && amt > 0 ? { res, amt } : null;
}

/** 片付けて次に出る物（何も出ない跡は、手ぶらでも片付けられる）。 */
export function clearYields(b: Building): Resource | null {
  return (b.left?.wood ?? 0) > 0 ? 'wood' : (b.left?.stone ?? 0) > 0 ? 'stone' : null;
}

/** 跡を一度に取り払い、残りの木と石を集落の蓄えに入れる（数字で進める片付けの仕上げと、新しい柵の線にかかった時）。 */
export function clearAll(g: Game, s: Settlement, b: Building): void {
  s.stock.wood += b.left?.wood ?? 0;
  s.stock.stone += b.left?.stone ?? 0;
  g.removeBuilding(b);
}

/** 数字で進める集落で、手の空いた一人が跡を一つ片付けるのにかかる秒。焼けた家の焼け残りを、採集と同じほどの速さで蓄えに入れる（片付けは採集の代わりなので、遅いと蓄えが減る）。 */
const CLEAR_WORK = 60;

/**
 * 数字で進める集落の片付け（life.ts）。手の空いた大工と採集人の働きを貯め、貯まるごとに近い跡から一つ取り払って木と石を蓄えに入れる。
 * 主人公が離れた間や時が流れる間にも、跡が燃えたまま残り続けない。
 */
export function abstractClear(g: Game, s: Settlement, hands: number, dt: number): void {
  if (hands <= 0) return;
  const short = stoneShort(g, s);
  const rs = remnantsOf(g, s).filter((b) => clearable(g, s, b, short));
  if (!rs.length) { s.clearWork = undefined; return; }
  s.clearWork = (s.clearWork ?? 0) + hands * dt;
  if (s.clearWork < CLEAR_WORK) return;
  s.clearWork -= CLEAR_WORK;
  rs.sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y));
  clearAll(g, s, rs[0]);
}
