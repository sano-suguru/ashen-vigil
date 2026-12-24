// 集落の柵の輪。輪は小さく始まり、手狭になると外へ広げる。
// 集落の土地（RING_R）は輪が最も広がった時の広さで、世界の置き方はそちらで決める。
// 輪の大きさは集落ごとに持つ（ringRadii：これまでに立てた輪の半径を、小さい順に。ringLv・ringGrow・壁の ringLv はその添え字）。
// 輪の形（区画・門・見張り台の数など）は、すべてこのファイルの関数で求める。
// 柵の線は、集落の真ん中から見た向きごとの半径（rimR）で表す。手狭になると一方に区画を囲い足すので、
// 線の上の点・内か外か・線までの近さは、向きを添えて rimR から求め、ringR（輪の丸い所の半径）を直に使わない。
import { RING_R, RING_RADII, RING_SEGMENTS, HOLY_R, HOLY_WALL } from './constants';
import type { Building, Gate, Settlement } from './types';

/** いまの輪の段（ringRadii の添え字）。 */
export function ringLv(s: Settlement): number {
  return s.ringLv;
}

/** 輪の丸い所の半径（囲い足した区画を除く）。聖都は柵の輪を持たず、市壁の線のおおよその半径。 */
export function ringR(s: Settlement, lv = ringLv(s)): number {
  return s.holy ? HOLY_R : s.ringRadii[lv];
}

/**
 * 段 lv の、土台の輪の区画ごとの半径（丸い輪なら undefined）。土台の区画は segsOf(土台の半径) 個で、区画 k は向き
 * [k, k + 1) × 2π / n。囲い足すと、門の向きの何区画かの半径が大きくなる。
 */
export function ringCells(s: Settlement, lv = ringLv(s)): number[] | undefined {
  return s.holy ? undefined : s.ringShapes?.[lv];
}

/** 向き a の土台の区画（n は土台の区画の数）。 */
export function cellOf(a: number, n: number): number {
  const t = (a / (Math.PI * 2)) % 1;
  return Math.min(n - 1, Math.floor((t < 0 ? t + 1 : t) * n));
}

/** 向き a（集落の真ん中から見た角度）の柵の線までの半径。 */
export function rimR(s: Settlement, a: number, lv = ringLv(s)): number {
  const cells = ringCells(s, lv);
  return cells ? cells[cellOf(a, cells.length)] : ringR(s, lv);
}

/** 柵の線のいちばん遠い所までの半径（線を包む円。土を塗る広さ・近くにいるかの粗い見分けに使う）。 */
export function reachR(s: Settlement, lv = ringLv(s)): number {
  const cells = ringCells(s, lv);
  return cells ? Math.max(...cells) : ringR(s, lv);
}

/** (x, y) から見た、柵の線の半径（x, y の向きの rimR）。丸い輪なら向きを測らない（毎フレーム多く呼ばれるため）。 */
export function rimAt(s: Settlement, x: number, y: number, lv = ringLv(s)): number {
  return ringCells(s, lv) ? rimR(s, Math.atan2(y - s.y, x - s.x), lv) : ringR(s, lv);
}

/** 向き a で、柵の線から内へ inset だけ入った点（inset が負なら外）。 */
export function rimPoint(s: Settlement, a: number, inset: number, lv = ringLv(s)): { x: number; y: number } {
  const r = rimR(s, a, lv) - inset;
  return { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r };
}

/** (x, y) が柵の線の内側（margin だけ広げて。負なら線から margin だけ内に入った所まで）にあるか。 */
export function insideRim(s: Settlement, x: number, y: number, margin = 0, lv = ringLv(s)): boolean {
  const dx = x - s.x, dy = y - s.y, out = reachR(s, lv) + margin;
  if (Math.abs(dx) >= out || Math.abs(dy) >= out) return false;
  return Math.hypot(dx, dy) < rimAt(s, x, y, lv) + margin;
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
  // 囲い足した輪は、線の長さが同じ丸い輪の大きさで数える（守る線の長さで見張り台や持ち場の数を決める）。
  const r = lineLength(s, lv) / (Math.PI * 2);
  let t = 0;
  while (t + 1 < RING_RADII.length && RING_RADII[t + 1] <= r) t++;
  return t;
}

/** 半径 r の輪の区画の数（どの輪でも一区画の長さがほぼ同じになるように）。 */
function segsOf(r: number): number {
  return Math.round((RING_SEGMENTS * r) / RING_R);
}

/** 区画 i の真ん中の向き（n は輪の区画の数）。 */
function angleOf(i: number, n: number): number {
  return ((i + 0.5) / n) * Math.PI * 2;
}

/** 向き a に最も近い区画（n は輪の区画の数）。 */
function segOf(a: number, n: number): number {
  return ((Math.round((a / (Math.PI * 2)) * n - 0.5) % n) + n) % n;
}

/**
 * 柵の線の一区画：真ん中から見た向き a・半径 r・柵の向き rot。side は囲い足した区画の脇（真ん中から外へ向かう線）の区画。
 * 線は土台の区画ごとに、その半径の弧を一区画の長さほどに分け、隣と半径が違う所には脇の線を足して作る。
 * 土台のままの区画は、丸い輪と同じ所に一区画ずつ並ぶ（囲い足しても、そこの柵は建て直さずに使い続ける）。
 */
export interface Seg { a: number; r: number; rot: number; side: boolean }

/** 段の線を、区画の形の配列ごとに一度だけ作ってキャッシュする（形は囲い足す時に配列ごと替わる）。丸い輪は半径ごとにキャッシュする。 */
const lineMemo = new WeakMap<number[], Seg[]>();
const roundMemo = new Map<number, Seg[]>();

/**
 * 長さ len の線を、何枚の柵で埋めるか（unit は土台の輪の一区画の長さ）。柵一枚は一区画より少し長く、隣と重なって隙間を作らない。
 * 一枚が埋める長さを一区画の 1.15 倍までにする（それより長いと、柵と柵の間に隙間が開く）。
 */
function piecesOf(len: number, unit: number): number {
  return Math.max(1, Math.ceil(len / (unit * 1.15)));
}

/** 段 lv の柵の線の区画（並びの順が区画の番号）。 */
export function lineOf(s: Settlement, lv = ringLv(s)): Seg[] {
  const cells = ringCells(s, lv);
  if (!cells) {
    const r = ringR(s, lv), had = roundMemo.get(r);
    if (had) return had;
    const n = segsOf(r);
    const out: Seg[] = [];
    for (let i = 0; i < n; i++) { const a = angleOf(i, n); out.push({ a, r, rot: a + Math.PI / 2, side: false }); }
    roundMemo.set(r, out);
    return out;
  }
  const memo = lineMemo.get(cells);
  if (memo) return memo;
  const n = cells.length, da = (Math.PI * 2) / n, unit = ringR(s, lv) * da;
  const out: Seg[] = [];
  for (let k = 0; k < n; k++) {
    const r = cells[k], m = piecesOf(r * da, unit);
    for (let j = 0; j < m; j++) { const a = (k + (j + 0.5) / m) * da; out.push({ a, r, rot: a + Math.PI / 2, side: false }); }
    // 次の区画と半径が違えば、その境に、真ん中から外へ向かう脇の線を立てる。
    const r2 = cells[(k + 1) % n];
    if (r2 === r) continue;
    const a = (k + 1) * da, lo = Math.min(r, r2), len = Math.abs(r2 - r), ms = piecesOf(len, unit);
    for (let j = 0; j < ms; j++) out.push({ a, r: lo + ((j + 0.5) / ms) * len, rot: a, side: true });
  }
  lineMemo.set(cells, out);
  return out;
}

/**
 * 段 from と段 to の線で同じ所に立つ区画（to の番号 → from の番号）。囲い足す時、土台のままの所の柵は建て直さず、
 * 新しい段の柵として使い続ける。
 */
export function sharedSegs(s: Settlement, from: number, to: number): Map<number, number> {
  const a = lineOf(s, from), b = lineOf(s, to), out = new Map<number, number>();
  const key = (g: Seg) => `${g.a.toFixed(6)}:${g.r.toFixed(3)}:${g.side ? 1 : 0}`;
  const at = new Map<string, number>();
  a.forEach((g, i) => at.set(key(g), i));
  b.forEach((g, i) => { const j = at.get(key(g)); if (j != null) out.set(i, j); });
  return out;
}

/** 段 lv の柵の線の長さ（区画の数に一区画の長さを掛けたもの）。 */
export function lineLength(s: Settlement, lv = ringLv(s)): number {
  const n = segsOf(ringR(s, lv));
  return lineOf(s, lv).length * ((Math.PI * 2 * ringR(s, lv)) / n);
}

/** その段の輪の区画の数。 */
export function ringSegs(s: Settlement, lv = ringLv(s)): number {
  return lineOf(s, lv).length;
}

/** 段 lv の区画 i に柵を立てないか（ふだん渡れない深さの水・崖の上）。輪が閉じたかは、ここを除いて見る。 */
export function isOpenSeg(s: Settlement, i: number, lv = ringLv(s)): boolean {
  return !!s.openSegs?.[lv]?.includes(i);
}

/** 段 lv の、柵を立てる区画の数。 */
export function wallSegs(s: Settlement, lv = ringLv(s)): number {
  return ringSegs(s, lv) - (s.openSegs?.[lv]?.length ?? 0);
}

/** 区画 i の真ん中の向き。 */
export function segAngle(s: Settlement, i: number, lv = ringLv(s)): number {
  return lineOf(s, lv)[i].a;
}

/** 向き a に最も近い、弧の上の区画（脇の区画は選ばない。門を開く所に使う）。 */
export function segAt(s: Settlement, a: number, lv = ringLv(s)): number {
  const line = lineOf(s, lv);
  if (!ringCells(s, lv)) return segOf(a, line.length);
  let best = 0, bd = Infinity;
  for (let i = 0; i < line.length; i++) {
    if (line[i].side) continue;
    const d = Math.abs(Math.atan2(Math.sin(line[i].a - a), Math.cos(line[i].a - a)));
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** 柵・石壁がどの段の輪の物か。段を持たない古い物は、いまの輪。 */
export function wallLv(b: Building, s: Settlement): number {
  return b.ringLv ?? ringLv(s);
}

/** 囲い足した時に内に残した石壁・石の門か（今の輪より前の段の線に立つ物）。 */
export function innerWall(b: Building, s: Settlement): boolean {
  return b.ring != null && b.ringLv != null && b.ringLv < ringLv(s);
}

/** 見張り台の真ん中から柵の線までの距離（柵の内側にぴったり接して建てる）。 */
export const TOWER_INSET = 28;

/** 今の輪に接した見張り台か（輪を広げた後の古い見張り台は、灯りとして残るだけ）。 */
export function onRing(s: Settlement, b: Pick<Building, 'x' | 'y'>): boolean {
  return Math.abs(Math.hypot(b.x - s.x, b.y - s.y) - (rimAt(s, b.x, b.y) - TOWER_INSET)) < 16;
}

/** 区画 i が門か（門は東西の向きで決まり、輪が広がっても同じ向きに開く）。 */
export function isGateSeg(s: Settlement, i: number, lv: number): boolean {
  // 門の区画は、その段の門（makeGates）と同じ決め方で選ぶ（建てる時と、閉じて門を移す時で食い違わないように）。
  return gateSegs(s, lv).includes(i);
}

/** 段 lv の門の区画（東・西の順）。 */
function gateSegs(s: Settlement, lv: number): number[] {
  return [0, Math.PI].map((target) => (ringCells(s, lv) ? segAt(s, target, lv) : segOf(target, segsOf(ringR(s, lv)))));
}

/** 中心 (x, y)・半径 r の輪の門（東西に一つずつ）。 */
export function gatesAt(x: number, y: number, r: number): Gate[] {
  const n = segsOf(r);
  return [0, Math.PI].map((target) => {
    const i = segOf(target, n), a = angleOf(i, n);
    return { ring: i, angle: a, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
  });
}

/** 集落の、その段の輪の門（東西の向きの、弧の上の区画）。 */
export function makeGates(s: Settlement, lv = ringLv(s)): Gate[] {
  if (!ringCells(s, lv)) return gatesAt(s.x, s.y, ringR(s, lv));
  const line = lineOf(s, lv);
  return gateSegs(s, lv).map((i) => {
    const g = line[i];
    return { ring: i, angle: g.a, x: s.x + Math.cos(g.a) * g.r, y: s.y + Math.sin(g.a) * g.r };
  });
}
