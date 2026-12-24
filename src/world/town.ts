// 町の跡のレイアウト（設計書「置き場所の決まり」）。生前の町の形から、大きい物から順に決める：
//   入ってくる道 → 本通り（と、町によっては横の通り）→ 広場と聖堂の跡（祭壇はここに立つ）→ 町の目印 →
//   通りに沿った家の区画（戸口は通りへ向く）→ 家の跡の瓦礫の置き場所。
// 骨は戸口・広場・祭壇のまわりに寄せる（アンカーとして返し、場面と地面の小物が使う）。
import { hypot as hypot_ } from '../core/math';
import { Rng } from '../core/rng';
import { TOWN_NEAR_RIVER, type TownKind } from './history';
import { CELL as CELL_ } from '../game/constants';
import { type Anchor, type Seg, segDistance as segDistance_ } from './place';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする

/** 崩れた家の当たりの半径と、区画の決まり（崩れた家のモデルはおよそ 75×65）。 */
export const HOUSE_R = 30;
const LOT_OFF = 47; // 通りの中心から家の中心まで
const LOT_GAP = 80; // 通りに沿った家の間隔
/** 通りの半分の幅（地面を踏み固めた色に塗る）。 */
export const STREET_HALF = 8;

export interface Lot {
  x: number;
  y: number;
  /** 戸口の向き（家から通りへ）。 */
  door: number;
  /** 家が立っているか（立っていなければ焼け落ちた跡で、瓦礫の山になる）。 */
  house: boolean;
}

/** (x, y) が町の跡の通りか広場（市）の上か（地面を道の色に塗る所）。 */
export function onTownStreet(t: TownPlan, x: number, y: number): boolean {
  if (Math.hypot(x - t.square.x, y - t.square.y) < t.square.r) return true;
  if (t.market != null && Math.hypot(x - t.market.x, y - t.market.y) < t.market.r) return true;
  return t.streets.some((st) => segDistance(x, y, st) < STREET_HALF + 1);
}

export interface TownPlan {
  siteId: number;
  kind: TownKind;
  streets: Seg[];
  square: { x: number; y: number; r: number };
  /** 市の立つ広場（市の町だけ。通りの交わる所）。 */
  market: { x: number; y: number; r: number } | null;
  /** 聖堂の跡（修道院の町では、修道院の目印がここに立つ）。door は広場へ向く。 */
  chapel: { x: number; y: number; door: number };
  /** 町の目印の置き場所と向き。 */
  mark: { x: number; y: number; rot: number };
  /** 渡し場の桟橋（渡し場の町で、川べりに置けた時だけ。飾りで、穢れの元は mark。穢れの元を町の円の外へ出すと、番人・巡回・骨・言い伝えなど、円の内にあると決めた仕組みと食い違う）。置き場は水際で、陸の端は岸の上。向きは桟橋の先（モデルの南）が水へ向く回転。 */
  landing: { x: number; y: number; rot: number } | null;
  /** 桟橋へ下りる道（一つか、聖堂の跡・目印を回る二つの区間。streets にも入っている）。町の円の外へも出るので、世界の道と同じく地面を塗り、木を避ける。 */
  lane: Seg[];
  lots: Lot[];
  /** 瓦礫の置き場所の候補（よい順）。 */
  pileSpots: { x: number; y: number }[];
  /** 場面と小物を寄せるアンカー（戸口・広場・祭壇・聖堂・壁ぎわ・通り）。 */
  anchors: Anchor[];
}

export interface TownEnv {
  /** 水（川）の縁までの距離（負なら水の中）。 */
  water(x: number, y: number): number;
  /** 高さ。 */
  height(x: number, y: number): number;
  /**
   * 町の円の外に物（川べりの渡し場の桟橋）を置いてよい所か（世界の端・ほかの場所・世界の道から離れている）。省けばどこでもよい。
   * roads が false なら世界の道は見ない（桟橋へ下りる道は、世界の道を横切ってよい）。
   */
  free?(x: number, y: number, roads?: boolean): boolean;
}

const TAU = Math.PI * 2;
// 水車小屋の置き場と、水車を向ける水を探すループで使う（import した値は、Vitest では使うたびにプロパティ参照に変換されて遅いので、ローカル変数にコピーする）。
const CELL = CELL_, segDistance = segDistance_, NEAR_RIVER = TOWN_NEAR_RIVER;
/** 向き φ へ戸口を向ける時の、モデルの回転（モデルの戸口は南を向いて作ってある）。 */
export const doorRot = (phi: number): number => phi - Math.PI / 2;

/** 水車小屋の回転：水車のある面（モデルの南）を向き φ へ向ける。戸口は反対の北の面にある。 */
const millRot = (phi: number): number => doorRot(phi);

/**
 * reach の内に水があれば、いちばん近い水の向き（ワールドの角度）。水車小屋の置き場を決めた後に、水車を向ける川を測る。
 * 川べりの町は中心から TOWN_NEAR_RIVER の内に水がある所から選ぶので、町の円の外の川も見る（見ないと、川に背を向けて建った）。
 * 各向きは水までの距離（env.water）ずつ進むので、細い川も飛ばさない。足もとの水は数えない（立つ所は乾いた所）。
 */
function waterDir(x: number, y: number, env: TownEnv, reach: number, rays = 32, from = MARK_R): number | null {
  let bd = Infinity, phi: number | null = null;
  for (let i = 0; i < rays; i++) {
    const a = i * (TAU / rays), wet = (d: number) => env.water(x + Math.cos(a) * d, y + Math.sin(a) * d) < 0;
    // 打ち切るのは、手前の乾いた所が今までの一番より遠くなってから（進む幅は境目を越えうるので、d で打ち切ると近い向きを取りこぼす）。
    // reach の所も必ず確かめる（町を選んだ時の「中心から TOWN_NEAR_RIVER の内に水」を、ここでも見落とさないように）。
    for (let prev = from, d = from; prev < bd;) {
      const e = env.water(x + Math.cos(a) * d, y + Math.sin(a) * d);
      if (e < 0) {
        // 水に入った所と手前の乾いた所の間を詰める（進む幅は粗いので、詰めないと隣り合う向きが同じ遠さで並び、岸を斜めに向いた）。
        let lo = prev, hi = d;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (wet(m)) hi = m; else lo = m; }
        if (hi < bd) { bd = hi; phi = a; }
        break;
      }
      if (d >= reach) break;
      prev = d;
      // 水までの距離はマスの真ん中から測った値を混ぜた物で、本当より最大でマスほど大きく出るので、その分を控えて進む（細い川を飛び越さない）。
      d = Math.min(reach, d + Math.max(4, e - CELL));
    }
  }
  return phi;
}

/**
 * 町の跡のレイアウトを作る。entry は入ってくる道の向き（中心から見て）、far は祭壇を置く奥の向き。
 */
export function planTown(rng: Rng, siteId: number, kind: TownKind, cx: number, cy: number, R: number, entry: number, env: TownEnv): TownPlan {
  const dir = (a: number, d: number, x = cx, y = cy) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  const far = entry + Math.PI;
  // 本通り：入口 → 中心（少し曲がる）→ 広場。
  const bend = rng.range(-0.12, 0.12) * R;
  const E = dir(entry, R * 1.02);
  const M = { x: cx - Math.sin(entry) * bend, y: cy + Math.cos(entry) * bend };
  const sqR = rng.range(28, 34);
  const Q = dir(far + rng.range(-0.25, 0.25), R * 0.38);
  const streets: Seg[] = [
    { ax: E.x, ay: E.y, bx: M.x, by: M.y },
    { ax: M.x, ay: M.y, bx: Q.x, by: Q.y },
  ];
  // 横の通り：市と宿場はかならず十字、ほかは半分ほど。水車と渡し場は川へ向かう。
  let cross: number | null = null;
  if (kind === 'market' || kind === 'inn' || rng.chance(0.5)) cross = entry + Math.PI / 2 + rng.range(-0.3, 0.3);
  if (kind === 'mill') {
    const w = riverward(cx, cy, R, env);
    if (w) cross = w.a;
  }
  // 渡し場の桟橋は町の円の外の川べりにも置く（ferryLanding）ので、町を選んだ時と同じ遠さまで川を探し、その向きへ通りを引く。
  if (kind === 'ferry') cross = waterDir(cx, cy, env, NEAR_RIVER, 64, R * 0.3) ?? cross;
  let market: TownPlan['market'] = null;
  if (cross != null) {
    const both = kind === 'market' || kind === 'inn' || rng.chance(0.4);
    const L1 = R * rng.range(0.7, 0.85), L0 = both ? R * rng.range(0.55, 0.8) : 0;
    const A = dir(cross, L1, M.x, M.y), B = dir(cross + Math.PI, L0, M.x, M.y);
    streets.push({ ax: B.x, ay: B.y, bx: A.x, by: A.y });
    if (kind === 'market') market = { x: M.x, y: M.y, r: rng.range(30, 36) };
  }
  // 聖堂の跡：広場の奥。
  const cd = sqR + 30;
  const chapel = { ...dir(far + rng.range(-0.2, 0.2), cd, Q.x, Q.y), door: 0 };
  chapel.door = Math.atan2(Q.y - chapel.y, Q.x - chapel.x);
  // 横の通りが聖堂の跡に掛かれば、聖堂の跡の側の端を、掛からない所まで縮める（水車と渡し場の町は横の通りを川へ向けるので、
  // 入口が川の反対の町では、川の側の奥に建つ聖堂の跡を通りが貫いた）。
  if (cross != null) {
    const s = streets[2];
    // 縮めるのは、聖堂の跡が交わる所（M）から見てある側の端（片側だけの通りで、聖堂の跡が M に近くても、伸びた側を縮める）。
    const nearA = (chapel.x - M.x) * Math.cos(cross) + (chapel.y - M.y) * Math.sin(cross) >= 0;
    // 交わる所（M）の手前で止める（聖堂の跡が交わる所のすぐそばにあっても、その側の通りを消さない）。
    for (let k = 0; k < 40 && segDistance(chapel.x, chapel.y, s) < CHAPEL_CLEAR; k++) {
      const ex = nearA ? s.bx : s.ax, ey = nearA ? s.by : s.ay, l = hypot(ex - M.x, ey - M.y);
      if (l < 8 + CROSS_MIN) break;
      const f = (l - 8) / l, nx = M.x + (ex - M.x) * f, ny = M.y + (ey - M.y) * f;
      if (nearA) { s.bx = nx; s.by = ny; } else { s.ax = nx; s.ay = ny; }
    }
  }
  // 町の目印。穢れて、穢れの元になる。
  const mark = offStreet(markSpot(rng, kind, cx, cy, R, entry, M, chapel, market, streets, env), kind, cx, cy, R, chapel, streets, env);
  // 渡し場の町は、川べりに桟橋を置き、町の通りから道を下ろす（川が町の円の外にあっても）。
  const ferry = kind === 'ferry' ? ferryLanding(cx, cy, R, mark, chapel, { x: Q.x, y: Q.y, r: sqR }, market, streets, env) : null;
  const landing = ferry?.landing ?? null, lane = ferry?.lane ?? [];
  streets.push(...lane);
  // 桟橋の芯（陸の端から水の上の先まで）。
  const pier = landing ? pierSeg(landing) : null;
  const square = { x: Q.x, y: Q.y, r: sqR };
  const anchors: Anchor[] = [
    { kind: 'square', x: Q.x, y: Q.y, dir: entry, r: 0, site: siteId },
    { kind: 'source', x: mark.x, y: mark.y, dir: Math.atan2(Q.y - mark.y, Q.x - mark.x), r: 10, site: siteId },
    { kind: 'chapel', x: chapel.x, y: chapel.y, dir: chapel.door, r: HOUSE_R, site: siteId },
  ];
  if (market) anchors.push({ kind: 'square', x: market.x, y: market.y, dir: entry, r: 0, site: siteId });
  // 区画：通りに沿って両側に。
  const blocked = (x: number, y: number, m: number): boolean => {
    if ((x - cx) ** 2 + (y - cy) ** 2 > (R * 0.95 - m * 0.4) ** 2) return true;
    if (env.water(x, y) < m) return true;
    // 家の区画は家の半径（m より広い）だけ広場から離す（m だけだと、家の壁が広場に掛かる）。
    if (hypot(x - Q.x, y - Q.y) < sqR + Math.max(m, HOUSE_R)) return true;
    if (market && hypot(x - market.x, y - market.y) < market.r + m) return true;
    if (hypot(x - chapel.x, y - chapel.y) < HOUSE_R + 20 + m) return true;
    if (hypot(x - mark.x, y - mark.y) < MARK_CLEAR + m) return true;
    // 桟橋（陸の端から水の上の先まで）の上に家を建てない。
    if (pier && segDistance(x, y, pier) < PIER_HALF_W + m) return true;
    for (const s of streets) if (segDistance(x, y, s) < STREET_HALF + m) return true;
    return false;
  };
  const cand: Lot[] = [];
  const faced = new Set<Lot>();
  const tryLot = (x: number, y: number, gap: number): Lot | null => {
    if (blocked(x, y, 26)) return null;
    if (cand.some((o) => hypot(o.x - x, o.y - y) < gap * 0.85)) return null;
    const l = { x, y, door: 0, house: true };
    cand.push(l);
    return l;
  };
  // 広場に面した家（戸口は広場へ）。
  for (let a = rng.range(0, TAU), k = 0; k < 7; k++, a += TAU / 7) {
    const l = tryLot(Q.x + Math.cos(a) * (sqR + 44), Q.y + Math.sin(a) * (sqR + 44), LOT_GAP);
    if (l) { l.door = Math.atan2(Q.y - l.y, Q.x - l.x); faced.add(l); }
  }
  // 通りに面した列と、その裏の列（裏の列は半分ほど）。区画が少なければ、間隔を詰めてもう一度。
  for (const [gap, back] of [[LOT_GAP, 0.5], [LOT_GAP * 0.9, 1]] as const) {
    if (gap !== LOT_GAP && cand.length >= 5) break;
    for (const s of streets) {
      const len = hypot(s.bx - s.ax, s.by - s.ay);
      if (len < 20) continue;
      const ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len;
      for (const [side, off, p] of [[1, LOT_OFF, 1], [-1, LOT_OFF, 1], [1, LOT_OFF + 74, back], [-1, LOT_OFF + 74, back]]) {
        for (let t = rng.range(10, 40); t < len; t += gap * rng.range(0.95, 1.1)) {
          if (!rng.chance(p)) continue;
          tryLot(s.ax + ux * t - uy * off * side, s.ay + uy * t + ux * off * side, gap);
        }
      }
    }
  }
  // 戸口は、いちばん近い通りの点へ向ける（広場に面した家は広場へ）。
  for (const l of cand) {
    if (faced.has(l)) continue;
    let bd = 1e9, bx = l.x, by = l.y;
    for (const s of streets) {
      const p = closest(l.x, l.y, s);
      const d = hypot(p.x - l.x, p.y - l.y);
      if (d < bd) { bd = d; bx = p.x; by = p.y; }
    }
    l.door = Math.atan2(by - l.y, bx - l.x);
  }
  // 区画の三割ほどは焼け落ちた跡（区画が四つ以上なら少なくとも一つ）。町の真ん中ほど家が残りやすい。
  // 立っている家は三つは残す（区画の少ない狭い町で、二つだけでは町の跡に見えない）。
  const far2 = new Map(cand.map((l) => [l, hypot(l.x - cx, l.y - cy) + rng.range(-50, 50)]));
  cand.sort((a, b) => far2.get(a)! - far2.get(b)!);
  const burned = cand.length >= 3 ? Math.min(cand.length - 3, Math.max(1, Math.round(cand.length * rng.range(0.22, 0.38)))) : 0;
  cand.forEach((l, i) => (l.house = i < cand.length - burned));
  const lots = cand;
  // 瓦礫の置き場所：焼け落ちた区画の真ん中と、そのまわり → 立っている家の脇（壁ぎわ。戸口の前は空ける）→ 通りの上。
  const pileSpots: { x: number; y: number }[] = [];
  for (const l of lots.filter((o) => !o.house)) {
    pileSpots.push({ x: l.x, y: l.y });
    for (let k = 0; k < 2; k++) {
      const a = rng.range(0, TAU), d = rng.range(18, 30);
      pileSpots.push({ x: l.x + Math.cos(a) * d, y: l.y + Math.sin(a) * d });
    }
  }
  for (const l of lots.filter((o) => o.house)) {
    for (const s of [1, -1]) {
      const a = l.door + s * Math.PI / 2;
      pileSpots.push({ x: l.x + Math.cos(a) * 52 + Math.cos(l.door) * rng.range(-10, 14), y: l.y + Math.sin(a) * 52 + Math.sin(l.door) * rng.range(-10, 14) });
    }
  }
  for (const l of lots.filter((o) => o.house)) {
    // 家の裏（通りから見えない側）。
    const a = l.door + Math.PI;
    pileSpots.push({ x: l.x + Math.cos(a) * 46 + rng.range(-12, 12), y: l.y + Math.sin(a) * 46 + rng.range(-12, 12) });
  }
  // 通りの縁（崩れた壁が通りへ倒れ込んだ跡）。区画のある所ほど先に。桟橋へ下りる道は町の外へ続くので、縁にも脇にも数えない
  // （数えると、町の外の森の道の上に瓦礫や場面が置かれた）。
  const inTown = streets.filter((s) => !lane.includes(s));
  const edge: { x: number; y: number; w: number }[] = [];
  for (const s of inTown) {
    const len = hypot(s.bx - s.ax, s.by - s.ay);
    if (len < 1) continue;
    const ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len;
    for (let t = 12; t < len - 8; t += 20) {
      const side = rng.chance(0.5) ? 1 : -1, off = rng.range(10, 20) * side;
      const x = s.ax + ux * t - uy * off, y = s.ay + uy * t + ux * off;
      const nearLot = Math.min(...lots.map((l) => hypot(l.x - x, l.y - y)), 999);
      edge.push({ x, y, w: nearLot + rng.range(0, 30) });
    }
  }
  edge.sort((a, b) => a.w - b.w);
  for (const e of edge) pileSpots.push({ x: e.x, y: e.y });
  // アンカー：戸口（前は通りへ）、家の壁ぎわ、焼け落ちた区画、通り。
  for (const l of lots) {
    if (l.house) {
      anchors.push({ kind: 'door', x: l.x + Math.cos(l.door) * 24, y: l.y + Math.sin(l.door) * 24, dir: l.door, r: 4, site: siteId });
      const s = rng.chance(0.5) ? 1 : -1, a = l.door + s * Math.PI / 2;
      anchors.push({ kind: 'wall', x: l.x + Math.cos(a) * 36, y: l.y + Math.sin(a) * 36, dir: a, r: 2, site: siteId });
    } else anchors.push({ kind: 'wall', x: l.x, y: l.y, dir: l.door, r: 16, site: siteId });
  }
  // 通りの脇（前は通りから離れる向き）。
  for (const s of inTown) {
    const a = Math.atan2(s.by - s.ay, s.bx - s.ax), side = rng.chance(0.5) ? 1 : -1, n = a + side * Math.PI / 2;
    const t = rng.range(0.3, 0.7), x = s.ax + (s.bx - s.ax) * t + Math.cos(n) * (STREET_HALF + 4), y = s.ay + (s.by - s.ay) * t + Math.sin(n) * (STREET_HALF + 4);
    anchors.push({ kind: 'road', x, y, dir: n, r: 0, site: siteId });
  }
  return { siteId, kind, streets, square, market, chapel, mark, landing, lane, lots, pileSpots, anchors };
}

function closest(x: number, y: number, s: Seg): { x: number; y: number } {
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / l2)) : 0;
  return { x: s.ax + dx * t, y: s.ay + dy * t };
}

/** 町から川の見える向きと、最初に水に当たる遠さ（町の円の中か、すぐ外に川があれば）。 */
function riverward(cx: number, cy: number, R: number, env: TownEnv): { a: number; d: number } | null {
  let best: { a: number; d: number } | null = null;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    for (let d = R * 0.3; d <= R * 1.25; d += 16) {
      const w = env.water(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      if (w < 0 && (!best || d < best.d)) best = { a, d };
      if (w < 0) break;
    }
  }
  return best;
}

/** 水車小屋の置き場の候補を並べる向きの数。 */
const MILL_ANGLES = 48;
/** 水車小屋の置き場で、聖堂の跡から離す間合い。前から順に試し、残る候補がなければ次へ緩める（通りの上は緩めない）。 */
const MILL_GAPS = [90, 70];

/** 町の目印（穢れの元）のまわりで、家の区画と桟橋への道を置かない広さ（穢れの元の前の場面の建つ所）。 */
const MARK_CLEAR = 66;
/** 横の通りを聖堂の跡の手前で止める時の、交わる所から残す長さ。 */
const CROSS_MIN = 24;
/** 通り・道を聖堂の跡から離す間合い（聖堂の跡の中心から）。 */
const CHAPEL_CLEAR = HOUSE_R + STREET_HALF + 4;

/** 目印の体（26）が通りに掛かるか。 */
const MARK_R = 26;
const onStreet = (x: number, y: number, streets: Seg[]) => streets.some((s) => segDistance(x, y, s) < MARK_R + STREET_HALF + 4);

/**
 * 目印が通りに掛かったら、町の中心のまわりに少しずつ回して、通りから離れた所へ寄せる（通りを塞がないように）。
 * 市（通りの交わる広場）と修道院（聖堂の跡）は、そこに立つ物なので動かさない。
 */
function offStreet(m: MarkSpot, kind: TownKind, cx: number, cy: number, R: number, chapel: TownPlan['chapel'], streets: Seg[], env: TownEnv): { x: number; y: number; rot: number } {
  if (kind === 'market' || kind === 'abbey' || !onStreet(m.x, m.y, streets)) return { x: m.x, y: m.y, rot: m.rot };
  const a0 = Math.atan2(m.y - cy, m.x - cx), d0 = Math.min(hypot(m.x - cx, m.y - cy), R * 0.8);
  for (let k = 1; k <= 12; k++) {
    for (const sg of [1, -1]) {
      for (const d of [d0, d0 + 20, d0 - 20]) {
        const a = a0 + sg * k * 0.18, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (d > R * 0.9 || onStreet(x, y, streets) || env.water(x, y) < MARK_R) continue;
        if (hypot(x - chapel.x, y - chapel.y) < 70) continue;
        // 水車小屋は向きを保つ（通りに掛かるのは、置き場の候補がどこも残らなかった時だけ。millSpot）。
        if (kind === 'mill') return { x, y, rot: m.rot };
        // 渡し舟は、寄せた所から近い川へ舟を繋いだ杭（モデルの北）を向け直す（町の中心のまわりに回すので、もとの向きのままだと杭が川から外れた）。
        if (kind === 'ferry') {
          // 川の側の水だけ（町の向こう側の池へ向けると、杭が川と桟橋から外れる。millSpot と同じ）。
          const river = waterDir(cx, cy, env, NEAR_RIVER, 64, R * 0.3), w = waterDir(x, y, env, NEAR_RIVER);
          const to = w != null && (river == null || Math.cos(w - river) > 0) ? w : river;
          if (to != null) return { x, y, rot: doorRot(to) + Math.PI };
        }
        let bd = 1e9, phi = 0;
        for (const s of streets) { const p = closest(x, y, s); const dd = hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; phi = Math.atan2(p.y - y, p.x - x); } }
        return { x, y, rot: doorRot(phi) };
      }
    }
  }
  return { x: m.x, y: m.y, rot: m.rot };
}

/** 中心から向き a へ len まで、水に掛からないか（目印を川の向こう岸に建てない）。 */
function dryLine(cx: number, cy: number, a: number, len: number, env: TownEnv): boolean {
  for (let d = 0; d <= len; d += 8) if (env.water(cx + Math.cos(a) * d, cy + Math.sin(a) * d) < 0) return false;
  return true;
}

/**
 * どの候補も濡れているか向こう岸だった時の置き場所：入口の脇の外れ（向き a）とその反対から中心へ寄せて、乾いた手前の所を、
 * 聖堂の跡と通りから離れた所を先に探す。それもなければ乾いた手前の所（通りに掛かれば offStreet が寄せる）、
 * それもなければ中心のすぐ脇（町の中心は乾いた所に選んである）。
 */
function lastResort(cx: number, cy: number, R: number, a: number, env: TownEnv, chapel: TownPlan['chapel'], streets: Seg[]): { x: number; y: number } {
  let dry: { x: number; y: number } | null = null;
  for (const b of [a, a + Math.PI])
    for (let i = 15; i >= 4; i--) {
      const f = i * 0.05, x = cx + Math.cos(b) * R * f, y = cy + Math.sin(b) * R * f;
      if (env.water(x, y) < MARK_R || !dryLine(cx, cy, b, R * f, env)) continue;
      if (hypot(x - chapel.x, y - chapel.y) >= 70 && !onStreet(x, y, streets)) return { x, y };
      dry ??= { x, y };
    }
  return dry ?? { x: cx + Math.cos(a) * R * 0.2, y: cy + Math.sin(a) * R * 0.2 };
}

/**
 * 水車小屋の置き場所と向き。町の外れに候補を並べ、守ること（乾いている・中心との間に水がない・聖堂の跡から離れている・
 * 通りの上でない）をどの候補にも同じに当て、残った中から選ぶ。川べりの町は中心から TOWN_NEAR_RIVER の内に水がある所から
 * 選ぶので、その川の側で水に近い所を選び、水車を川の側のいちばん近い水へ向ける。川がなければ、いちばん低い所に建て、
 * 戸口を通りへ、水車をその反対へ向ける。どこも残らなければ、聖堂の跡の間合いを緩める（乾いていること・向こう岸でないこと・
 * 通りの上でないことは緩めない）。通りを避けるのもここで済ませる（後から寄せると守ることがずれ、川の側から外れたり向きが合わなくなったりした）。
 * 置き方を何段にも重ねると、段ごとに守ることが少しずつ違い、一つ直すと別の段の隙が出たので、一つの探し方にした。
 */
function millSpot(
  cx: number, cy: number, R: number, perp: number, chapel: TownPlan['chapel'], streets: Seg[], env: TownEnv,
  facing: (x: number, y: number) => number,
): MarkSpot {
  // 川の向き：町を選んだ時（中心から水までの近さ）と同じく見落とさないよう、細かい向きで、水までの距離ずつ進んで探す。
  const river = waterDir(cx, cy, env, TOWN_NEAR_RIVER, 64, R * 0.3), reach = TOWN_NEAR_RIVER + R;
  for (const gap of MILL_GAPS) {
    let best: { x: number; y: number } | null = null, bs = Infinity;
    for (let i = 0; i < MILL_ANGLES; i++) {
      const a = i * (TAU / MILL_ANGLES);
      for (const f of [0.55, 0.65, 0.75, 0.85]) {
        const x = cx + Math.cos(a) * R * f, y = cy + Math.sin(a) * R * f, e = env.water(x, y);
        if (e < MARK_R) continue;
        if (hypot(x - chapel.x, y - chapel.y) < gap) continue;
        if (onStreet(x, y, streets)) continue;
        if (!dryLine(cx, cy, a, R * f, env)) continue;
        // 川があれば、川の側ほど（脇へずれるほど悪く）、水に近いほど良い。なければ、低いほど良い（水の集まる所）。
        const score = river != null ? (1 - Math.cos(a - river)) * R * 2 + e : env.height(x, y);
        if (score < bs) { bs = score; best = { x, y }; }
      }
    }
    if (!best) continue;
    if (river == null) return { ...best, rot: facing(best.x, best.y) + Math.PI };
    // 水車は置いた所からいちばん近い水へ。ただし川の側の水だけ（町の向こう側の池へ向けると、水車が町の中を向く）。
    const phi = waterDir(best.x, best.y, env, reach);
    return { ...best, rot: millRot(phi != null && Math.cos(phi - river) > 0 ? phi : river) };
  }
  const p = lastResort(cx, cy, R, perp, env, chapel, streets);
  return { ...p, rot: river != null ? millRot(river) : facing(p.x, p.y) + Math.PI };
}

/** 桟橋の置き場の候補を並べる向きの数。 */
const FERRY_ANGLES = 48;
/** 桟橋の置き場で、聖堂の跡から離す間合い。前から順に試し、残る候補がなければ次へ緩める（通りの上は緩めない）。 */
const FERRY_GAPS = [90, 70];
/** 道の引ける置き場を探して試す、岸の候補の数（良い順）。 */
const FERRY_TRIES = 8;
/** 岸とみなす、水までの遠さの幅（置き場の水までの遠さが MARK_R から、この幅の内）。桟橋がこの先の水へ張り出す。 */
const BANK = 12;
/** 桟橋の置き場（モデルの真ん中。水際に置く）から、陸の端（舟を繋いだ杭）までの遠さ（art/pier.ts の桟橋の形から測った値。形を変えたら合わせる）。 */
export const PIER_LAND = 25;
/** 桟橋の、置き場から水の上の先までの遠さと、芯から脇の杭までの幅（art/pier.ts の桟橋の形から測った値）。 */
const PIER_WATER = 45, PIER_HALF_W = 14;
/** 細い流れで桟橋を陸の側へずらす、いちばん大きな遠さ（これより細い流れでは、板が水の上にほとんど出ないので置かない）。 */
const PIER_BACK_MAX = 30;
/** 桟橋（芯から脇の杭まで）が通りに掛かるか。芯の上を細かく見る。 */
function pierOnStreet(pier: Seg, streets: Seg[]): boolean {
  for (let k = 0; k <= 10; k++) {
    const x = pier.ax + ((pier.bx - pier.ax) * k) / 10, y = pier.ay + ((pier.by - pier.ay) * k) / 10;
    if (streets.some((s) => segDistance(x, y, s) < STREET_HALF + PIER_HALF_W)) return true;
  }
  return false;
}
/**
 * 桟橋が収まるか：陸の端から水際（wx, wy）までは乾いた岸、水際の少し先から水の上の先までは水（向こう岸に届かない）。
 * 町の円の外では、どこもほかの場所・世界の道（浅瀬・橋）・世界の端から離れている。
 */
function pierFits(wx: number, wy: number, pier: Seg, env: TownEnv): boolean {
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    const lx = pier.ax + (wx - pier.ax) * t, ly = pier.ay + (wy - pier.ay) * t;
    if ((k < 8 && env.water(lx, ly) < 0) || !(env.free?.(lx, ly) ?? true)) return false;
    if (k === 0) continue;
    const ox = wx + (pier.bx - wx) * t, oy = wy + (pier.by - wy) * t;
    if (env.water(ox, oy) >= 0 || !(env.free?.(ox, oy) ?? true)) return false;
  }
  return true;
}
/** 桟橋の芯：陸の端から水の上の先まで。 */
function pierSeg(l: MarkSpot): Seg {
  const a = l.rot + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return { ax: l.x - c * PIER_LAND, ay: l.y - s * PIER_LAND, bx: l.x + c * PIER_WATER, by: l.y + s * PIER_WATER };
}
/** 桟橋を、町の目印（穢れの元の渡し舟）から離す間合い。 */
const LANDING_MARK_GAP = 80;

/**
 * 渡し場の桟橋と、町から下りる道。渡し場の町は中心から TOWN_NEAR_RIVER の内に水がある所から選ぶので、町の円の外でも、
 * その川の手前の岸に置く（町の円の内でしか探さないと、川が少し外にある町で川べりにならなかった）。
 * 中心から外へ、いろいろな向きに水の手前まで進み、岸に着いた所を候補にする。守ること（乾いている・中心との間に水がない・
 * 聖堂の跡と目印から離れている・通りの上でない・町の円の外ならほかの場所や世界の道から離れている）は、どの候補にも同じに当てる。
 * 川の側ほど、中心に近いほど良い。良い順に、町の通りから道の引ける所を選ぶ。川がないか、どこにも置けなければ null。
 * 穢れの元は町の中の目印のままにする（桟橋は飾り）。穢れの元を町の円の外へ出すと、場所の円の内に穢れの元があると決めた仕組み
 * （番人・巡回・骨・言い伝えなど）が一度に食い違う。
 */
function ferryLanding(
  cx: number, cy: number, R: number, mark: MarkSpot, chapel: TownPlan['chapel'], square: { x: number; y: number; r: number }, market: TownPlan['market'],
  streets: Seg[], env: TownEnv,
): { landing: MarkSpot; lane: Seg[] } | null {
  const river = waterDir(cx, cy, env, NEAR_RIVER, 64, R * 0.3);
  if (river == null) return null;
  const ok = (x: number, y: number, gap: number) => hypot(x - chapel.x, y - chapel.y) >= gap && hypot(x - mark.x, y - mark.y) >= LANDING_MARK_GAP &&
    !onStreet(x, y, streets) && (env.free?.(x, y) ?? true);
  for (const gap of FERRY_GAPS) {
    const cand: { x: number; y: number; score: number }[] = [];
    for (let i = 0; i < FERRY_ANGLES; i++) {
      const a = i * (TAU / FERRY_ANGLES), c = Math.cos(a), s = Math.sin(a);
      // 外へ進み、岸（水の手前 BANK の内）に着いた所を候補にする。水までの遠さずつ進むので、間の水を飛び越さない（向こう岸に置かない）。
      for (let d = R * 0.5, end = NEAR_RIVER + R; d <= end;) {
        const x = cx + c * d, y = cy + s * d, e = env.water(x, y);
        if (e < MARK_R) break;
        if (e < MARK_R + BANK) {
          if (ok(x, y, gap) && dryLine(cx, cy, a, d, env)) {
            // 川の側ほど（脇へずれるほど悪く）、中心に近いほど良い。
            cand.push({ x, y, score: d + (1 - Math.cos(a - river)) * R * 2 });
            break;
          }
          d += 4;
          continue;
        }
        d += Math.max(4, e - MARK_R - BANK - CELL);
      }
    }
    cand.sort((p, q) => p.score - q.score);
    for (const p of cand.slice(0, FERRY_TRIES)) {
      // 桟橋は、置いた所が面した岸の水（いちばん近い水）へ張り出す。水までの遠さは最大でマスほど大きく出るので、
      // 目印の体（MARK_R）より手前から探す（手前の向きが皆、水から始まらないように）。
      const phi = waterDir(p.x, p.y, env, MARK_R + BANK + CELL * 2, 32, MARK_R - CELL - 2);
      if (phi == null) continue;
      // 桟橋の真ん中を水際に置き、板を水の上へ張り出す（岸の候補の所に置くと、板のほとんどが陸に乗り、先しか水に出なかった）。
      // 川が桟橋より細ければ、板の先が向こう岸に届かない所まで陸の側へずらす（渡りきると橋に見え、向こう岸のマスを塞いだ）。
      // ずらしても水の上に板がほとんど出ないほど細い流れには置かない。陸の端（杭と綱）は岸の上。
      const c = Math.cos(phi), sn = Math.sin(phi), e = env.water(p.x, p.y), wx = p.x + c * e, wy = p.y + sn * e;
      let width = 0;
      while (width < PIER_WATER + 8 && env.water(wx + c * (width + 2), wy + sn * (width + 2)) < 0) width += 2;
      const back = Math.max(0, PIER_WATER - (width - 4));
      if (back > PIER_BACK_MAX) continue;
      const landing = { x: wx - c * back, y: wy - sn * back, rot: doorRot(phi) }, pier = pierSeg(landing);
      if (!pierFits(wx, wy, pier, env)) continue;
      if (hypot(landing.x - chapel.x, landing.y - chapel.y) < gap || hypot(landing.x - mark.x, landing.y - mark.y) < LANDING_MARK_GAP) continue;
      // 桟橋は置き場から陸へも伸びるので、置き場だけでなく桟橋の芯で、陸の端（杭と綱）が広場・市・聖堂の跡・目印・通りに掛からないか見る。
      if ([square, market].some((q) => q && segDistance(q.x, q.y, pier) < q.r + PIER_HALF_W + 10)) continue;
      if (segDistance(chapel.x, chapel.y, pier) < HOUSE_R + PIER_HALF_W + 8 || segDistance(mark.x, mark.y, pier) < MARK_R + PIER_HALF_W + 8) continue;
      if (pierOnStreet(pier, streets)) continue;
      const lane = ferryLane(landing, mark, chapel, square, market, streets, env);
      if (lane) return { landing, lane };
    }
  }
  return null;
}

/**
 * 桟橋へ下りる道：通りの上の点から、桟橋の陸の端の前まで。守ること（水に掛からない・聖堂の跡と目印に掛からない・
 * 桟橋の脇をかすめない）を満たす中でいちばん短い道を選ぶ。まっすぐ引けなければ、聖堂の跡か目印の脇を回る（入口が川の反対の町では、
 * 聖堂の跡が通りと川べりの間に建つ）。通りがすでに桟橋の前まで来ているなら引かない（空の並び）。引けなければ null。
 */
function ferryLane(
  landing: MarkSpot, mark: MarkSpot, chapel: TownPlan['chapel'], square: { x: number; y: number; r: number }, market: TownPlan['market'],
  streets: Seg[], env: TownEnv,
): Seg[] | null {
  // 陸の側は、桟橋の先（モデルの南。doorRot の逆）の反対。
  const land = landing.rot - Math.PI / 2, off = PIER_LAND + STREET_HALF + 4;
  const fx = landing.x + Math.cos(land) * off, fy = landing.y + Math.sin(land) * off;
  if (streets.some((s) => segDistance(fx, fy, s) < 24)) return [];
  // 避ける物：聖堂の跡・目印・広場と市（骨や場面の寄る所を道が横切らない）・桟橋の陸の端の杭。
  const sx = -Math.sin(land), sy = Math.cos(land), lx = landing.x + Math.cos(land) * PIER_LAND, ly = landing.y + Math.sin(land) * PIER_LAND;
  const blocks = [
    // 目印のまわりは、家の区画と同じく空ける（穢れの元の前の跡の建物（蔵・鐘の台・閉ざした家）は通りに建てないので、道が脇を通ると建たない）。
    { x: chapel.x, y: chapel.y, r: CHAPEL_CLEAR }, { x: mark.x, y: mark.y, r: MARK_CLEAR },
    { x: square.x, y: square.y, r: square.r + STREET_HALF }, ...(market ? [{ x: market.x, y: market.y, r: market.r + STREET_HALF }] : []),
    ...[1, -1].map((k) => ({ x: lx + sx * PIER_HALF_W * k, y: ly + sy * PIER_HALF_W * k, r: STREET_HALF + 4 })),
  ];
  const clear = (ax: number, ay: number, bx: number, by: number): boolean => {
    const lane = { ax, ay, bx, by }, l = hypot(bx - ax, by - ay);
    if (segDistance(landing.x, landing.y, lane) < off - 0.5) return false;
    if (blocks.some((b) => segDistance(b.x, b.y, lane) < b.r)) return false;
    for (let t = 0; t <= 1; t += 8 / Math.max(8, l)) {
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      // 町の円の外では、ほかの場所・集落・世界の端に掛からない。世界の道は横切ってよい（川沿いに道がある所で、道が引けなくなった）。
      if (env.water(x, y) < STREET_HALF || !(env.free?.(x, y, false) ?? true)) return false;
    }
    return true;
  };
  // 回り道の曲がり角：聖堂の跡・目印・広場・市の両脇（杭の脇は回らない）。
  const bends: { x: number; y: number }[] = [];
  for (const b of blocks.slice(0, market ? 4 : 3)) {
    const ca = Math.atan2(fy - b.y, fx - b.x), turn = b.r + 12;
    for (const sg of [1, -1]) {
      const w = { x: b.x + Math.cos(ca + sg * Math.PI / 2) * turn, y: b.y + Math.sin(ca + sg * Math.PI / 2) * turn };
      if (env.water(w.x, w.y) >= STREET_HALF && clear(w.x, w.y, fx, fy)) bends.push(w);
    }
  }
  let best: Seg[] | null = null, bl = Infinity;
  for (const s of streets) {
    const len = hypot(s.bx - s.ax, s.by - s.ay), n = Math.max(1, Math.ceil(len / 12));
    for (let k = 0; k <= n; k++) {
      const ax = s.ax + ((s.bx - s.ax) * k) / n, ay = s.ay + ((s.by - s.ay) * k) / n;
      const l = hypot(fx - ax, fy - ay);
      if (l < bl && clear(ax, ay, fx, fy)) { bl = l; best = [{ ax, ay, bx: fx, by: fy }]; }
      for (const w of bends) {
        const lw = hypot(w.x - ax, w.y - ay) + hypot(fx - w.x, fy - w.y);
        if (lw < bl && clear(ax, ay, w.x, w.y)) { bl = lw; best = [{ ax, ay, bx: w.x, by: w.y }, { ax: w.x, ay: w.y, bx: fx, by: fy }]; }
      }
    }
  }
  return best;
}

/** いちばん近い通りへ正面を向ける回転。 */
function streetFacing(streets: Seg[]): (x: number, y: number) => number {
  return (x, y) => {
    let bd = 1e9, phi = 0;
    for (const s of streets) {
      const p = closest(x, y, s);
      const d = hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; phi = Math.atan2(p.y - y, p.x - x); }
    }
    return doorRot(phi);
  };
}

/** 目印の置き場所と向き。 */
interface MarkSpot { x: number; y: number; rot: number }

/** 町の目印の置き場所（その種類らしい所）。 */
function markSpot(
  rng: Rng, kind: TownKind, cx: number, cy: number, R: number, entry: number,
  M: { x: number; y: number }, chapel: TownPlan['chapel'], market: TownPlan['market'], streets: Seg[], env: TownEnv,
): MarkSpot {
  const facing = streetFacing(streets);
  const side = rng.chance(0.5) ? 1 : -1;
  const perp = entry + side * Math.PI / 2;
  const at = (a: number, d: number, x = cx, y = cy) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  switch (kind) {
    case 'mill':
      return millSpot(cx, cy, R, perp, chapel, streets, env, facing);
    case 'ferry': {
      // 渡し場の目印（岸に引き上げた渡し舟）も、町の中の川の側の外れ（水車小屋と同じ守り）。桟橋は川べりに別に置く（ferryLanding）。
      // 舟を繋いだ杭と綱はモデルの北（-y）にあるので、水車小屋（水車は南）の反対に回し、杭を川へ向ける。
      const m = millSpot(cx, cy, R, perp, chapel, streets, env, facing);
      return { ...m, rot: m.rot + Math.PI };
    }
    case 'inn': {
      // 通りの入口の脇。
      const p = at(entry, R * 0.72);
      const q = at(perp, 56, p.x, p.y);
      return { ...q, rot: facing(q.x, q.y) };
    }
    case 'market':
      return market ? { x: market.x, y: market.y, rot: rng.range(-0.3, 0.3) } : { x: M.x, y: M.y, rot: rng.range(-0.3, 0.3) };
    case 'smith': {
      // 通りの真ん中あたり（炉の煙が町の中心に立つ）。
      const q = at(perp, 58, M.x, M.y);
      return { ...q, rot: facing(q.x, q.y) };
    }
    case 'abbey':
      return { x: chapel.x, y: chapel.y, rot: doorRot(chapel.door) };
    case 'fort': {
      // 高い所で、町の外れ。
      let best = at(perp, R * 0.72), bh = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        if (Math.abs(Math.atan2(Math.sin(a - entry), Math.cos(a - entry))) < 0.6) continue; // 入口は塞がない
        const p = at(a, R * 0.74);
        if (hypot(p.x - chapel.x, p.y - chapel.y) < 100) continue;
        const h = env.height(p.x, p.y) + rng.range(0, 0.01);
        if (h > bh) { bh = h; best = p; }
      }
      return { ...best, rot: facing(best.x, best.y) };
    }
    default: {
      // 石切り場・炭焼き：町の外れ（入口と聖堂から離れた脇）。
      const p = at(perp + rng.range(-0.3, 0.3), R * 0.78);
      return { ...p, rot: rng.range(-0.3, 0.3) };
    }
  }
}
