// 町の跡の骨組み（設計書 §15「置き場所の決まり」の 1）。生前の町の形から、大きい物から順に決める：
//   入ってくる道 → 本通り（と、町によっては横の通り）→ 広場と聖堂の跡（祭壇はここに立つ）→ 町の目印 →
//   通りに沿った家の区画（戸口は通りへ向く）→ 家の跡の瓦礫の置き場所。
// 骨は戸口・広場・祭壇のまわりに寄せる（アンカーとして返し、場面と地面の小物が使う）。
import { Rng } from '../core/rng';
import { TOWN_NEAR_RIVER, type TownKind } from './history';
import { CELL as CELL_ } from '../game/constants';
import { type Anchor, type Seg, segDistance as segDistance_ } from './place';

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
}

const TAU = Math.PI * 2;
// 水車小屋の置き場と、水車を向ける水を探す繰り返しで使う（読み込んだ値は、テストでは使うたびに問い合わせる形になり重いので、手元に写す）。
const CELL = CELL_, segDistance = segDistance_;
/** 向き φ へ戸口を向ける時の、モデルの回転（モデルの戸口は南を向いて作ってある）。 */
export const doorRot = (phi: number): number => phi - Math.PI / 2;

/** 水車小屋の回転：水車のある面（模型の南）を向き φ へ向ける。戸口は反対の北の面にある。 */
const millRot = (phi: number): number => doorRot(phi);

/**
 * reach の内に水があれば、いちばん近い水の向き（ワールドの角度）。置き場を決めた後・通りを避けて寄せた後に、水車を向ける川を測り直す。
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
 * 町の跡の骨組みを作る。entry は入ってくる道の向き（中心から見て）、far は祭壇を置く奥の向き。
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
  if (kind === 'mill' || kind === 'ferry') {
    const w = riverward(cx, cy, R, env);
    if (w) cross = w.a;
  }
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
  // 町の目印。穢れて、穢れの元になる（設計書 §51）。
  const mark = offStreet(markSpot(rng, kind, cx, cy, R, entry, M, chapel, market, streets, env), kind, cx, cy, R, chapel, streets, env);
  const square = { x: Q.x, y: Q.y, r: sqR };
  const anchors: Anchor[] = [
    { kind: 'square', x: Q.x, y: Q.y, dir: entry, r: 0, site: siteId },
    { kind: 'altar', x: mark.x, y: mark.y, dir: Math.atan2(Q.y - mark.y, Q.x - mark.x), r: 10, site: siteId },
    { kind: 'chapel', x: chapel.x, y: chapel.y, dir: chapel.door, r: HOUSE_R, site: siteId },
  ];
  if (market) anchors.push({ kind: 'square', x: market.x, y: market.y, dir: entry, r: 0, site: siteId });
  // 区画：通りに沿って両側に。
  const blocked = (x: number, y: number, m: number): boolean => {
    if ((x - cx) ** 2 + (y - cy) ** 2 > (R * 0.95 - m * 0.4) ** 2) return true;
    if (env.water(x, y) < m) return true;
    // 家の区画は家の半径（m より広い）だけ広場から離す（m だけだと、家の壁が広場に掛かる）。
    if (Math.hypot(x - Q.x, y - Q.y) < sqR + Math.max(m, HOUSE_R)) return true;
    if (market && Math.hypot(x - market.x, y - market.y) < market.r + m) return true;
    if (Math.hypot(x - chapel.x, y - chapel.y) < HOUSE_R + 20 + m) return true;
    if (Math.hypot(x - mark.x, y - mark.y) < 66 + m) return true;
    for (const s of streets) if (segDistance(x, y, s) < STREET_HALF + m) return true;
    return false;
  };
  const cand: Lot[] = [];
  const faced = new Set<Lot>();
  const tryLot = (x: number, y: number, gap: number): Lot | null => {
    if (blocked(x, y, 26)) return null;
    if (cand.some((o) => Math.hypot(o.x - x, o.y - y) < gap * 0.85)) return null;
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
      const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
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
      const d = Math.hypot(p.x - l.x, p.y - l.y);
      if (d < bd) { bd = d; bx = p.x; by = p.y; }
    }
    l.door = Math.atan2(by - l.y, bx - l.x);
  }
  // 区画の三割ほどは焼け落ちた跡（区画が四つ以上なら少なくとも一つ）。町の真ん中ほど家が残りやすい。
  // 立っている家は三つは残す（区画の少ない狭い町で、二つだけでは町の跡に見えない）。
  const far2 = new Map(cand.map((l) => [l, Math.hypot(l.x - cx, l.y - cy) + rng.range(-50, 50)]));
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
  // 通りの縁（崩れた壁が通りへ倒れ込んだ跡）。区画のある所ほど先に。
  const edge: { x: number; y: number; w: number }[] = [];
  for (const s of streets) {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    if (len < 1) continue;
    const ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len;
    for (let t = 12; t < len - 8; t += 20) {
      const side = rng.chance(0.5) ? 1 : -1, off = rng.range(10, 20) * side;
      const x = s.ax + ux * t - uy * off, y = s.ay + uy * t + ux * off;
      const nearLot = Math.min(...lots.map((l) => Math.hypot(l.x - x, l.y - y)), 999);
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
  for (const s of streets) {
    const a = Math.atan2(s.by - s.ay, s.bx - s.ax), side = rng.chance(0.5) ? 1 : -1, n = a + side * Math.PI / 2;
    const t = rng.range(0.3, 0.7), x = s.ax + (s.bx - s.ax) * t + Math.cos(n) * (STREET_HALF + 4), y = s.ay + (s.by - s.ay) * t + Math.sin(n) * (STREET_HALF + 4);
    anchors.push({ kind: 'road', x, y, dir: n, r: 0, site: siteId });
  }
  return { siteId, kind, streets, square, market, chapel, mark, lots, pileSpots, anchors };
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

/** 目印の体（26）が通りに掛かるか。 */
const MARK_R = 26;
const onStreet = (x: number, y: number, streets: Seg[]) => streets.some((s) => segDistance(x, y, s) < MARK_R + STREET_HALF + 4);

/**
 * 目印が通りに掛かったら、町の中心のまわりに少しずつ回して、通りから離れた所へ寄せる（通りを塞がないように）。
 * 市（通りの交わる広場）と修道院（聖堂の跡）は、そこに立つ物なので動かさない。
 */
function offStreet(m: MarkSpot, kind: TownKind, cx: number, cy: number, R: number, chapel: TownPlan['chapel'], streets: Seg[], env: TownEnv): { x: number; y: number; rot: number } {
  if (kind === 'market' || kind === 'abbey' || !onStreet(m.x, m.y, streets)) return { x: m.x, y: m.y, rot: m.rot };
  const a0 = Math.atan2(m.y - cy, m.x - cx), d0 = Math.min(Math.hypot(m.x - cx, m.y - cy), R * 0.8);
  for (let k = 1; k <= 12; k++) {
    for (const sg of [1, -1]) {
      for (const d of [d0, d0 + 20, d0 - 20]) {
        const a = a0 + sg * k * 0.18, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (d > R * 0.9 || onStreet(x, y, streets) || env.water(x, y) < MARK_R) continue;
        if (Math.hypot(x - chapel.x, y - chapel.y) < 70) continue;
        // 水車小屋は、寄せた先も川の向こう岸にしない（置き場を決めた時と同じ）。
        if (kind === 'mill' && !dryLine(cx, cy, a, d, env)) continue;
        // 水車小屋は、水車を川へ向けたまま寄せる。ほかは、いちばん近い通りへ正面を向ける。
        // 向け直すのは、置いた時に見た遠さ（m.reach）の内で、寄せる前の水車の向き（m.rot + π/2）から 90° の内の水だけ
        // （町の向こう側や、置いた時に見なかった遠くの水へ向けると、水車が町の中や川のない方を向く）。
        let bd = 1e9, phi = 0;
        for (const s of streets) { const p = closest(x, y, s); const dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; phi = Math.atan2(p.y - y, p.x - x); } }
        if (kind === 'mill') {
          // 川のない町の水車小屋は、寄せた先でも戸口を通りへ、水車をその反対へ向け直す。
          if (!m.reach) return { x, y, rot: doorRot(phi) + Math.PI };
          const w = waterDir(x, y, env, m.reach);
          return { x, y, rot: w != null && Math.cos(w - (m.rot + Math.PI / 2)) > 0 ? millRot(w) : m.rot };
        }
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
 * どの候補も濡れているか向こう岸だった時の置き場所：入口の脇の外れ（向き a）から中心へ寄せて、乾いた手前の所を探す。
 * それもなければ中心のすぐ脇（町の中心は乾いた所に選んである）。
 */
function lastResort(cx: number, cy: number, R: number, a: number, env: TownEnv): { x: number; y: number } {
  for (let i = 15; i >= 4; i--) {
    const f = i * 0.05, x = cx + Math.cos(a) * R * f, y = cy + Math.sin(a) * R * f;
    if (env.water(x, y) >= MARK_R && dryLine(cx, cy, a, R * f, env)) return { x, y };
  }
  return { x: cx + Math.cos(a) * R * 0.2, y: cy + Math.sin(a) * R * 0.2 };
}

/**
 * 水車小屋の置き場所と向き。町の外れに候補を並べ、守ること（乾いている・中心との間に水がない・聖堂の跡から離れている・
 * 通りの上でない）をどの候補にも同じに当て、残った中から選ぶ。川べりの町は中心から TOWN_NEAR_RIVER の内に水がある所から
 * 選ぶので、その川の側で水に近い所を選び、水車を川の側のいちばん近い水へ向ける。川がなければ、いちばん低い所に建て、
 * 戸口を通りへ、水車をその反対へ向ける。どこも残らなければ、通り・聖堂の跡の順に緩める（乾いていることと向こう岸でないことは緩めない）。
 * 置き方を何段にも重ねると、段ごとに守ることが少しずつ違い、一つ直すと別の段の隙が出たので、一つの探し方にした。
 */
function millSpot(
  cx: number, cy: number, R: number, perp: number, chapel: TownPlan['chapel'], streets: Seg[], env: TownEnv,
  facing: (x: number, y: number) => number,
): MarkSpot {
  // 川の向き：町を選んだ時（中心から水までの近さ）と同じく見落とさないよう、細かい向きで、水までの距離ずつ進んで探す。
  const river = waterDir(cx, cy, env, TOWN_NEAR_RIVER, 64, R * 0.3), reach = TOWN_NEAR_RIVER + R;
  for (const level of [2, 1, 0]) {
    let best: { x: number; y: number } | null = null, bs = Infinity;
    for (let i = 0; i < MILL_ANGLES; i++) {
      const a = i * (TAU / MILL_ANGLES);
      for (const f of [0.55, 0.65, 0.75, 0.85]) {
        const x = cx + Math.cos(a) * R * f, y = cy + Math.sin(a) * R * f, e = env.water(x, y);
        if (e < MARK_R) continue;
        if (Math.hypot(x - chapel.x, y - chapel.y) < (level >= 1 ? 90 : 70)) continue;
        if (level >= 2 && onStreet(x, y, streets)) continue;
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
    return { ...best, rot: millRot(phi != null && Math.cos(phi - river) > 0 ? phi : river), reach };
  }
  const p = lastResort(cx, cy, R, perp, env);
  return { ...p, rot: river != null ? millRot(river) : facing(p.x, p.y) + Math.PI, reach: river != null ? reach : 0 };
}

/** 目印の置き場所と向き。reach は、水車を向ける水を探した遠さ（通りを避けて寄せた後に、同じ遠さで向け直す。省くか 0 なら向け直さない）。 */
interface MarkSpot { x: number; y: number; rot: number; reach?: number }

/** 町の目印の置き場所（その種類らしい所。§15 の置き場所の決まり 1）。 */
function markSpot(
  rng: Rng, kind: TownKind, cx: number, cy: number, R: number, entry: number,
  M: { x: number; y: number }, chapel: TownPlan['chapel'], market: TownPlan['market'], streets: Seg[], env: TownEnv,
): MarkSpot {
  const facing = (x: number, y: number) => {
    // いちばん近い通りへ正面を向ける。
    let bd = 1e9, phi = 0;
    for (const s of streets) {
      const p = closest(x, y, s);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; phi = Math.atan2(p.y - y, p.x - x); }
    }
    return doorRot(phi);
  };
  const side = rng.chance(0.5) ? 1 : -1;
  const perp = entry + side * Math.PI / 2;
  const at = (a: number, d: number, x = cx, y = cy) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  switch (kind) {
    case 'mill':
      return millSpot(cx, cy, R, perp, chapel, streets, env, facing);
    case 'ferry': {
      // 川べり：最初に水に当たった所から町の中心へ戻り、川の手前の岸に置く（向こう岸には置かない）。正面は町へ向ける。
      const w = riverward(cx, cy, R, env);
      if (w) {
        for (let d = w.d; d >= R * 0.2; d -= 8) {
          const p = at(w.a, d);
          if (env.water(p.x, p.y) >= 26) return { ...p, rot: doorRot(w.a + Math.PI) };
        }
      }
      // 岸に置けなければ、町の外れのいちばん低い所（水の集まる所）。中心との間に水がある所（川の向こう岸）には建てない。
      let best: { x: number; y: number } | null = null, bh = 1e9;
      for (let i = 0; i < 12; i++) {
        const a = i * (TAU / 12);
        const p = at(a, R * 0.75);
        if (Math.hypot(p.x - chapel.x, p.y - chapel.y) < 90 || env.water(p.x, p.y) < MARK_R || !dryLine(cx, cy, a, R * 0.75, env)) continue;
        const h = env.height(p.x, p.y);
        if (h < bh) { bh = h; best = p; }
      }
      const p = best ?? lastResort(cx, cy, R, perp, env);
      return { ...p, rot: facing(p.x, p.y) };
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
        if (Math.hypot(p.x - chapel.x, p.y - chapel.y) < 100) continue;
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
