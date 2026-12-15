// 集落の柵の輪（設計書 §6）。輪は小さく始まり、手狭になると外へ広げる。
// 集落の土地（RING_R）は輪が最も広がった時の広さで、世界の置き方はそちらで決める。
// 輪の大きさは集落ごとに持つ（ringRadii：これまでに立てた輪の半径を、小さい順に。ringLv・ringGrow・壁の ringLv はその添え字）。
// 輪の形（区画・門・見張り台の数など）は、すべてこのファイルの関数で半径から求める。
import { RING_R, RING_RADII, RING_SEGMENTS, HOLY_R, HOLY_WALL } from './constants';
import type { Building, Gate, Settlement } from './types';

/** いまの輪の段（ringRadii の添え字）。 */
export function ringLv(s: Settlement): number {
  return s.ringLv;
}

/** 輪の半径。聖都は柵の輪を持たず、市壁の線のおおよその半径。 */
export function ringR(s: Settlement, lv = ringLv(s)): number {
  return s.holy ? HOLY_R : s.ringRadii[lv];
}

/** 集落の土地の半径（輪が最も広がった時の広さ。聖都は市壁のいちばん外）。 */
export function landR(s: Settlement): number {
  return s.holy ? HOLY_WALL : RING_R;
}

/**
 * 輪の大きさの格（0 が最も小さい輪）。見張り台・篝火・踏み台・見張りの持ち場の数を、輪の大きさに合わせて決める時に使う。
 * 決まった三つの大きさ（RING_RADII）のどれに当たるかで決める。
 */
export function ringTier(s: Settlement, lv = ringLv(s)): number {
  const r = ringR(s, lv);
  let t = 0;
  while (t + 1 < RING_RADII.length && RING_RADII[t + 1] <= r) t++;
  return t;
}

/** 次に広げる輪の半径（もう広げられなければ null）。 */
export function nextRingR(s: Settlement): number | null {
  const t = ringTier(s);
  return t + 1 < RING_RADII.length ? RING_RADII[t + 1] : null;
}

/** 半径 r の輪の区画の数（どの輪でも一区画の長さがほぼ同じになるように）。 */
export function segsOf(r: number): number {
  return Math.round((RING_SEGMENTS * r) / RING_R);
}

/** その段の輪の区画の数。 */
export function ringSegs(s: Settlement, lv = ringLv(s)): number {
  return segsOf(ringR(s, lv));
}

/** 区画 i の真ん中の向き（n は輪の区画の数）。 */
function angleOf(i: number, n: number): number {
  return ((i + 0.5) / n) * Math.PI * 2;
}

/** 向き a に最も近い区画（n は輪の区画の数）。 */
function segOf(a: number, n: number): number {
  return ((Math.round((a / (Math.PI * 2)) * n - 0.5) % n) + n) % n;
}

/** 区画 i の真ん中の向き。 */
export function segAngle(s: Settlement, i: number, lv = ringLv(s)): number {
  return angleOf(i, ringSegs(s, lv));
}

/** 向き a に最も近い区画。 */
export function segAt(s: Settlement, a: number, lv = ringLv(s)): number {
  return segOf(a, ringSegs(s, lv));
}

/** 柵・石壁がどの段の輪の物か。段を持たない古い物は、いまの輪。 */
export function wallLv(b: Building, s: Settlement): number {
  return b.ringLv ?? ringLv(s);
}

/** 見張り台の真ん中から柵の線までの距離（柵の内側にぴったり接して建てる。設計書 §36）。 */
export const TOWER_INSET = 28;

/** 今の輪に接した見張り台か（輪を広げた後の古い見張り台は、灯りとして残るだけ）。 */
export function onRing(s: Settlement, b: Pick<Building, 'x' | 'y'>): boolean {
  return Math.abs(Math.hypot(b.x - s.x, b.y - s.y) - (ringR(s) - TOWER_INSET)) < 16;
}

/** 区画 i が門か（門は東西の向きで決まり、輪が広がっても同じ向きに開く）。 */
export function isGateSeg(s: Settlement, i: number, lv: number): boolean {
  return s.gates.some((gt) => segAt(s, gt.angle, lv) === i);
}

/** 中心 (x, y)・半径 r の輪の門（東西に一つずつ）。 */
export function gatesAt(x: number, y: number, r: number): Gate[] {
  const n = segsOf(r);
  return [0, Math.PI].map((target) => {
    const i = segOf(target, n), a = angleOf(i, n);
    return { ring: i, angle: a, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
}

/** 集落の、その段の輪の門。 */
export function makeGates(s: Settlement, lv = ringLv(s)): Gate[] {
  return gatesAt(s.x, s.y, ringR(s, lv));
}
