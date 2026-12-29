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

function pass(fits: Fits, x: number, y: number, q: Step) {
  const n = Math.ceil(Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) / 5);
  for (let i = 1; i <= n; i++) if (!fits(x + (q.x - x) * i / n, y + (q.y - y) * i / n)) return false;
  return true;
}

function corner(f: Foe, tx: number, ty: number, fits: Fits, flow?: Flow) {
  const queue = new Int16Array(SIDE * SIDE), from = new Int16Array(queue.length).fill(-1);
  let head = 0, end = 1;
  queue[0] = START; from[START] = START;
  const ox = f.x - (START % SIDE) * CELL, oy = f.y - Math.floor(START / SIDE) * CELL;
  // 追っている間は道のりを使う。自分の居場所に戻る主や川を渡れる船底は直接の距離を見る。
  const value = (x: number, y: number) => {
    const d = flow?.dist(x, y) ?? 65535;
    return d < 65535 ? d : hypot(tx - x, ty - y) * 5 / CELL;
  };
  let best = START;
  const start = value(f.x, f.y);
  let score = start;
  while (head < end && score > start - 62) {
    const k = queue[head++], u = k % SIDE, v = Math.floor(k / SIDE);
    if (!u || !v || u === SIDE - 1 || v === SIDE - 1) continue;
    for (const d of STEPS) {
      const j = k + d;
      if (from[j] !== -1) continue;
      const x = ox + j % SIDE * CELL, y = oy + Math.floor(j / SIDE) * CELL;
      if (!fits(x, y)) { from[j] = -2; continue; }
      if (!fits((ox + u * CELL + x) * 0.5, (oy + v * CELL + y) * 0.5)) continue;
      from[j] = k; queue[end++] = j;
      const s = value(x, y);
      if (s < score) { score = s; best = j; }
    }
  }
  const steps: Step[] = [];
  for (let i = best; i !== START; i = from[i]) steps.push({ x: ox + i % SIDE * CELL, y: oy + Math.floor(i / SIDE) * CELL });
  return steps;
}

export function aroundCorner(z: Zone, f: Foe, dir: number, x: number, y: number, fits: Fits, flow?: Flow) {
  if (f.detour && (hypot(f.detour.x - x, f.detour.y - y) > 56 || f.detour.stamp !== z.navStamp || !(f.cds.steer > 0))) delete f.detour;
  if (!f.detour && !(f.cds.reroute > 0)) {
    const u = Math.cos(dir), v = Math.sin(dir);
    if (fits(f.x + 8 * u, f.y + 8 * v) && fits(f.x + 19 * u, f.y + 19 * v)) return dir;
    const steps = corner(f, x, y, fits, flow);
    f.cds.reroute = 0.31;
    if (steps.length) {
      f.cds.steer = 3.2;
      f.detour = { x, y, stamp: z.navStamp, steps };
    }
  }
  if (!f.detour) return dir;
  const a = f.detour.steps;
  while (a.length && hypot(a[a.length - 1].x - f.x, a[a.length - 1].y - f.y) < 5) a.pop();
  // 次に踏み出せる点をまとめる。内側の角を抜けて列の向こう側へ出ない。
  if (!a.length) { delete f.detour; return dir; }
  let i = a.length - 1;
  while (i > 0 && a.length - i < 5 && pass(fits, f.x, f.y, a[i - 1])) i--;
  a.length = i + 1;
  return Math.atan2(a[i].y - f.y, a[i].x - f.x);
}
