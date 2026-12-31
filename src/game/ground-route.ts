import { CELL as CELL_ } from './constants';
import { hypot as hypot_ } from '../core/math';
import type { Zone } from '../world/zone';
import type { Foe } from './types';
import type { Flow } from './flow';

const CELL = CELL_, hypot = hypot_;
type Fits = (x: number, y: number) => boolean;

// 人の道を下れる間は共通の距離地図を使う。肩が引っかかる角だけ、足場を確かめて少し先まで引き直す。
// ひとつの壁が壊れるたびに重い全域の地図を体幅ごとに作る必要はない。
const SIDE = 39, START = (SIDE * SIDE - 1) / 2;
const STEPS = [1, -1, SIDE, -SIDE, SIDE + 1, SIDE - 1, -SIDE + 1, -SIDE - 1];
type Step = { x: number; y: number };

function pass(fits: Fits, x: number, y: number, tx: number, ty: number) {
  const n = Math.ceil(Math.max(Math.abs(tx - x), Math.abs(ty - y)) / 2);
  for (let i = 1; i <= n; i++) if (!fits(x + (tx - x) * i / n, y + (ty - y) * i / n)) return false;
  return true;
}

function corner(f: Foe, tx: number, ty: number, fits: Fits, flow?: Flow, align = false, span = CELL) {
  const first = align ? { x: Math.round(f.x / CELL) * CELL, y: Math.round(f.y / CELL) * CELL } : f;
  if (align && !pass(fits, f.x, f.y, first.x, first.y)) return [];
  const queue = new Int16Array(SIDE * SIDE), from = new Int16Array(queue.length).fill(-1);
  let head = 0, end = 1;
  queue[0] = START; from[START] = START;
  const ox = first.x - (START % SIDE) * span, oy = first.y - Math.floor(START / SIDE) * span;
  // 追っている間は道のりを使う。自分の居場所に戻る主や川を渡れる船底は直接の距離を見る。
  const value = (x: number, y: number) => {
    const d = flow?.dist(x, y) ?? 65535;
    return d < 65535 ? d : hypot(tx - x, ty - y) * 5 / CELL;
  };
  let best = START;
  const start = value(f.x, f.y);
  let score = start;
  // 細かく踏み直す時は、元の地図に戻れる所まででいい。
  const limit = start - (span < CELL ? 10 : 62);
  while (head < end && score > limit) {
    const k = queue[head++], u = k % SIDE, v = Math.floor(k / SIDE);
    if (!u || !v || u === SIDE - 1 || v === SIDE - 1) continue;
    for (const d of STEPS) {
      const j = k + d;
      if (from[j] !== -1) continue;
      const x = ox + j % SIDE * span, y = oy + Math.floor(j / SIDE) * span;
      if (!fits(x, y)) { from[j] = -2; continue; }
      if (span > 1 && !pass(fits, ox + u * span, oy + v * span, x, y)) continue;
      from[j] = k; queue[end++] = j;
      const s = value(x, y);
      if (s < score) { score = s; best = j; }
    }
  }
  if (best === START) return [];
  const steps: Step[] = [];
  for (let i = best; i !== START; i = from[i]) steps.push({ x: ox + i % SIDE * span, y: oy + Math.floor(i / SIDE) * span });
  if (align) steps.push(first);
  return steps;
}

export function aroundCorner(z: Zone, f: Foe, dir: number, x: number, y: number, fits: Fits, flow?: Flow, mayStart = true) {
  if (f.detour && (hypot(f.detour.x - x, f.detour.y - y) > 56 || f.detour.stamp !== z.navStamp || f.detour.left <= 0)) f.detour = undefined;
  if (f.checkTurn) f.checkTurn = false;
  if (!f.detour && !(f.reroute > 0)) {
    const u = Math.cos(dir), v = Math.sin(dir);
    if (fits(f.x + u, f.y + v) && fits(f.x + 8 * u, f.y + 8 * v) && fits(f.x + 19 * u, f.y + 19 * v)) return dir;
    // 密集しても一度に全員の道は引き直さない。次の更新で、なお塞がっていたら調べる。
    if (!mayStart) { f.checkTurn = true; return dir; }
    let steps = corner(f, x, y, fits, flow);
    // 幅が二マスの間口では、どちらのマスの中央にも体が収まらない。境目を通る道も探す。
    if (!steps.length) steps = corner(f, x, y, fits, flow, true);
    // 崩れた壁の入り隅では、いったん横に一歩ずれてからでないと列へ出られない。
    if (!steps.length) steps = corner(f, x, y, fits, flow, false, 1);
    f.reroute = 0.31;
    if (steps.length) {
      f.detour = { x, y, left: 3.2, stamp: z.navStamp, steps };
    }
  }
  if (!f.detour) return dir;
  const a = f.detour.steps;
  // 角の手前で次の点に切り替えると、まだ肩が壁に残っている。
  // 曲がりきるまでは真下の点だけを捨て、その先をまとめて歩けるかは足幅で調べる。
  while (a.length && hypot(a[a.length - 1].x - f.x, a[a.length - 1].y - f.y) < (a.length === 1 ? 5 : 1.25)) a.pop();
  // 次に踏み出せる点をまとめる。内側の角を抜けて列の向こう側へ出ない。
  if (!a.length) { f.detour = undefined; return dir; }
  let i = a.length - 1;
  // すでに数マス先まで見通した直線では、次の角まで来てから向こうを調べる。
  if (i > 0 && hypot(f.x - a[i].x, f.y - a[i].y) < 12) {
    while (i > 0 && a.length - i < 5 && pass(fits, f.x, f.y, a[i - 1].x, a[i - 1].y)) i--;
  }
  a.length = i + 1;
  return Math.atan2(a[i].y - f.y, a[i].x - f.x);
}
