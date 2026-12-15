// 集落の柵の輪（設計書 §6）。輪は小さく始まり、手狭になると外へ広げる。
// 集落の土地（RING_R）は輪が最も広がった時の広さで、世界の置き方はそちらで決める。
import { RING_R, RING_RADII, RING_SEGMENTS, HOLY_R, HOLY_WALL } from './constants';
import type { Building, Gate, Settlement } from './types';

/** いまの輪の段（0 が最も小さい）。 */
export function ringLv(s: Settlement): number {
  return s.ringLv;
}

/** 輪の半径。聖都は柵の輪を持たず、市壁の線のおおよその半径。 */
export function ringR(s: Settlement, lv = ringLv(s)): number {
  return s.holy ? HOLY_R : RING_RADII[lv];
}

/** 集落の土地の半径（輪が最も広がった時の広さ。聖都は市壁のいちばん外）。 */
export function landR(s: Settlement): number {
  return s.holy ? HOLY_WALL : RING_R;
}

/** その段の輪の区画の数（どの段でも一区画の長さがほぼ同じになるように）。 */
export function ringSegs(lv: number): number {
  return Math.round((RING_SEGMENTS * RING_RADII[lv]) / RING_R);
}

/** 区画 i の真ん中の向き。 */
export function segAngle(i: number, lv: number): number {
  return ((i + 0.5) / ringSegs(lv)) * Math.PI * 2;
}

/** 向き a に最も近い区画。 */
export function segAt(a: number, lv: number): number {
  const n = ringSegs(lv);
  return ((Math.round((a / (Math.PI * 2)) * n - 0.5) % n) + n) % n;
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
  return s.gates.some((gt) => segAt(gt.angle, lv) === i);
}

/** 集落の門（東西に一つずつ）。 */
export function makeGates(x: number, y: number, lv: number): Gate[] {
  return [0, Math.PI].map((target) => {
    const i = segAt(target, lv), a = segAngle(i, lv), r = RING_RADII[lv];
    return { ring: i, angle: a, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
}
