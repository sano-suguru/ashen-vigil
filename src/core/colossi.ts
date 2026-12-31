// 立体の座標は右へ x、正面へ y、足元から上へ z。弱点をそこに留め、描画なしでも同じ部位に当てられるようにする。
import { GRIPS, hasCenser } from './censer';
export const GIANT_SIZE = 1.56;
type V3 = [number, number, number];

export const beat = (p: string, f: number) => p === 'walk' || p === 'run' ? (f * Math.PI / 2) : 0;
export const action = (p: string, f: number) => p === 'idle' || p === 'walk' || p === 'down' || p === 'stagger' || p === 'run' ? 0 : [0.24, 1, -0.86, -0.38][f];

function fall(p: string, f: number) {
  return p === 'down' ? [0.25, 0.67, 1][f] : p === 'stagger' ? 0.18 + f * 0.1 : 0;
}

// 片方の脚だけ、支えの鋤を細い縄がつなぐ。
export function harrowRig(p: string, f: number) {
  const tilt = fall(p, f), v = beat(p, f), wind = action(p, f);
  const z = Math.max(5, 24 - tilt * 18 - Math.abs(wind) * 2 - Math.abs(Math.sin(v)) * 1.3);
  const leg = (side: number) => {
    const step = Math.sin(v) * side;
    const raise = p === 'stomp' && side === 1 ? Math.max(0, wind) * 11 : Math.max(0, Math.cos(v) * side) * (p === 'walk' ? 4.5 : 0);
    const knee: V3 = [side * (10 + tilt * 4), -1 + step * 4 - tilt * 7, z * 0.53 + raise * 0.5];
    return { step, raise, knee };
  };
  const right = leg(-1);
  const [x, y, h] = right.knee;
  const clasp: V3 = [x, y + 3.44, h + 0.57];
  return { tilt, v, wind, z, right, leg, clasp };
}

// 舳先の輪は水を吐くときも、獲物を咥えて船体ごと傾くときも顎に付いている。
export function keelRig(p: string, f: number) {
  // 船首を上げ、脚を縮めたまま獲物へ滑り込む。脚がついてから船首を落とす。
  const lunge = p === 'run', glide = lunge && f >= 1 && f <= 4;
  const sink = fall(p, f), act = lunge ? [0.51, 0.76, 0.88, 0.76, 0.88, -0.91, -0.39][f] : action(p, f);
  const leg = glide ? beat('walk', f - 1) : lunge ? 0 : beat(p, f);
  const forward = p === 'grab' || lunge, net = p === 'chain';
  const z = 23 - sink * 17 + Math.sin(leg * 2 + 0.7) * 1.57 - (glide ? 4.2 : 0);
  const list = p === 'rear' ? -act * 0.4 : forward ? 0.27 * act : 0.075 * Math.cos(leg);
  const at = (x: number, y: number, h: number): V3 => [x + h * 0.63 * sink, y, z + h - sink * (x * 0.28 + h * 0.43) + list * y];
  const head = at(0, 17.4, -5.36 + (forward ? act * 6 : 0));
  const clasp: V3 = [head[0], head[1] + 6.2, head[2] - 2];
  return { sink, act, leg, forward, glide, net, z, at, head, clasp };
}

// 背面の通風口。左右の腕が交互に落ちるたび、炉がわずかにねじれる。
export function kilnRig(p: string, f: number) {
  const fallK = fall(p, f), w = beat(p, f);
  const q = action(p, f), throwFire = p === 'spill' ? q : 0;
  const x0 = (p === 'bash' ? 1 : p === 'chop' ? -1 : 0) * -q * 3;
  const z0 = 14.5 - fallK * 9 + Math.cos(w + 0.7) * 0.83;
  const point = (x: number, y: number, z: number): V3 => [x + x0 * (z / 36), y + z * (0.55 * fallK - throwFire * 0.17), z0 + z * (1 - fallK * 0.78)];
  const grate = point(0, -12.65, 3.6);
  const clasp: V3 = [grate[0], grate[1] - 2, grate[2]];
  return { fallK, w, q, throwFire, point, grate, clasp };
}

// 左の枷は、膝を折って重みを支える時に腰から下がる。
export function prisonerRig(p: string, f: number) {
  const bowed = fall(p, f), w = beat(p, f), s = Math.sin(w);
  const key = hasCenser(p) ? GRIPS[p][f] : null;
  const bend = key?.[1] ?? 0, swing = key?.[2] ?? s * 0.12;
  const drop = bowed * 45 + bend * 14 + Math.abs(s) * 1.7;
  const z = Math.max(5, 27 - drop), back = Math.max(9, 46 - drop);
  const clasp: V3 = [13, 2, Math.max(2, z * 0.46)];
  return { bowed, w, s, key, bend, swing, z, back, clasp };
}
