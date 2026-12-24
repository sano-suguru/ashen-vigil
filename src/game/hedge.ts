// 家ごとの垣。
// 柵で村を囲わない数人の村で、大工が家の菜園の側（戸口の反対の北の側）に腰ほどの高さの垣を、家から人が一人立てるだけ離して立てる。
// 垣の両端と戸口の側は開けておく（住民の歩く道と、道を探す重さを増やさない）。村が柵を立て始めたら取り払い、木材の半分が蔵に戻る。
// 屍者は越えられず叩く。攻撃は柵と同じく垣を越えないが、長い槍だけは越えて届く（spearOver）。
import type { Game } from './game';
import type { Building, Settlement } from './types';
import { BUILD_DEFS, bodyRect, isStanding, isWall } from './buildings';
import { enclosing, overlapsAny, blockedGround } from './village';
import { G_ROAD as G_ROAD_, G_BRIDGE as G_BRIDGE_, G_FORD as G_FORD_, N_WALL as N_WALL_, N_GATE as N_GATE_ } from '../world/world';
import { CELL } from './constants';

// world.ts から import した値は、テストでは Proxy を通るのでローカル変数にコピーする（AGENTS.md）。
const G_ROAD = G_ROAD_, G_BRIDGE = G_BRIDGE_, G_FORD = G_FORD_, N_WALL = N_WALL_, N_GATE = N_GATE_;

/**
 * 家の体（軒を含む）の北の縁から、垣の線までの離れ。菜園の畝の外に、人が一人立って垣越しに突ける幅を残す
 * （狭いと、垣の内に立つ所がなく、槍が垣を越える意味がなくなる）。
 */
export const HEDGE_GAP = 20;
/** 垣の敷地と、ほかの建物の敷地との間（戸口の前と、建物の間の道を塞がない）。 */
const HEDGE_CLEAR = 12;
/**
 * 垣が歩行グリッドで塞ぐ、線から横への幅（village.ts の buildingCells は線から 5.7 の内のセルを塞ぐ。長さの向きは敷地の内に収める）。
 * 道に掛からないかは、敷地でなくこの幅で見る。
 */
const HEDGE_SIDE = CELL;

/** 家 h にめぐらせた垣（建てかけも）。 */
export function hedgeOf(g: Game, h: Building): Building | undefined {
  return g.bOf(g.settlement(h.sid)!).find((b) => b.type === 'hedge' && b.house === h.id);
}

/** 家 h の垣を立てる所（真ん中）。h は回さずに建つ（村の家は北を背にする）。 */
export function hedgeSpot(h: Building): { x: number; y: number } {
  const r = bodyRect(h);
  return { x: (r.x0 + r.x1) / 2, y: r.y0 - HEDGE_GAP };
}

/** 垣を立てる村か：柵で囲わない村（聖都は除く）。 */
export function hedging(g: Game, s: Settlement): boolean {
  return !s.holy && !s.fallen && !enclosing(g, s);
}

/** まだ垣のない、建ち上がった家（建つ順に）。 */
export function hedgeless(own: Building[]): Building[] {
  return own.filter((b) => b.type === 'house' && isStanding(b) && !own.some((o) => o.type === 'hedge' && o.house === b.id));
}

/**
 * 家 h の北に垣を計画する。ほかの建物の敷地に近い・道や水や物の上にかかる所には立てない（垣が道を塞いで回り道を増やさないように）。
 * 立てられなければ null。
 */
export function planHedge(g: Game, s: Settlement, h: Building, own: Building[]): Building | null {
  const def = BUILD_DEFS.hedge;
  const { x, y } = hedgeSpot(h);
  // ほかの敷地（ほかの集落の畑なども）とは、間（HEDGE_CLEAR）を空ける。家との間（人が立って垣越しに突く所）も、物や水で塞がっていない所だけ。
  const near = (b: Building) => b !== h && Math.abs(b.x - x) < def.w + 120 && Math.abs(b.y - y) < 120;
  const list = own.filter(near).concat(g.buildings.filter((b) => b.sid !== s.id && near(b)));
  if (overlapsAny(g, s, x, y, def.w, def.d, HEDGE_CLEAR, list)) return null;
  const gapY = (y + bodyRect(h).y0) / 2, gapD = HEDGE_GAP - def.d;
  if (overlapsAny(g, s, x, gapY, def.w, gapD, 0, list) || blockedGround(g, x, gapY, def.w, gapD)) return null;
  const w = def.w, d = HEDGE_SIDE * 2;
  if (blockedGround(g, x, y, w, d)) return null;
  for (let t = -w / 2; t <= w / 2; t += CELL / 2)
    for (let e = -d / 2; e <= d / 2; e += CELL / 2) {
      const gr = g.world.groundAt(x + t, y + e);
      if (gr === G_ROAD || gr === G_BRIDGE || gr === G_FORD) return null;
    }
  // バリエーション（編み方）は家ごとに決まる。
  const b = g.addBuilding(s, 'hedge', x, y, 0, false, undefined, h.id % 3);
  b.house = h.id;
  return b;
}

/** 村が柵か石壁を立て始めたか（付け柵は数えない）。 */
function walled(g: Game, s: Settlement): boolean {
  return g.bOf(s).some((b) => isWall(b.type) && !b.winter && b.progress > 0);
}

/**
 * 要らなくなった垣を片づける：村が柵を立て始めた時と、めぐらせた家が無くなった時。払った資材の半分が蓄えに戻る
 * （付け柵・踏み台と同じ）。柵の輪の内に残すと、柵の内で待って破れ目で戦う夜の守りの邪魔になる。
 */
export function tidyHedges(g: Game, s: Settlement): void {
  const own = g.bOf(s);
  if (!own.some((b) => b.type === 'hedge')) return;
  const keep = !s.holy && !walled(g, s);
  for (const b of own) {
    if (b.type !== 'hedge') continue;
    const h = g.building(b.house ?? null);
    if (keep && h && h.type === 'house') continue;
    if (b.progress >= 1 || b.supplied) s.stock.wood += Math.floor((BUILD_DEFS.hedge.cost.wood ?? 0) / 2);
    g.removeBuilding(b);
  }
}

/**
 * (x0, y0) と (x1, y1) の間を塞ぐのが、立っている垣だけか（柵・石壁・閉じた門をはさまない）。長い槍は垣を越えて届き、
 * 腰ほどの垣は見通せて両端から回り込めるので、倒れた者を起こしに行く相手にもなる。
 * nav.ts の wallBetween と同じ間隔で線分上のセルを調べる。
 */
export function hedgesOnly(g: Game, x0: number, y0: number, x1: number, y1: number): boolean {
  const w = g.world, k0 = w.cellOf(x0, y0), k1 = w.cellOf(x1, y1);
  if (k0 === k1) return false;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 3));
  let hedge = false;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const k = w.cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (k === k0 || k === k1) continue;
    const v = w.nav[k];
    if (v !== N_WALL && v !== N_GATE) continue;
    if (v === N_GATE || g.building(w.navOwner[k])?.type !== 'hedge') return false;
    hedge = true;
  }
  return hedge;
}
