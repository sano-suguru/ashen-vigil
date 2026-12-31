// 巨人の手から二本の鎖を伸ばす。握り直す手は立体のコマ、錘は予兆と同じ時計に従う。
import { FIG_STEPS, viewStep, worldStep } from '../art/figures';
import { GIANT_SIZE } from '../core/colossi';
import { GRIPS, grip, gripFrame, type Swing } from '../core/censer';
import { shrineCenser } from '../art/stack/fxprops';
import type { V3 } from '../art/stack/kit';
import { CENSER } from '../game/giants';
import type { Foe } from '../game/types';
import { cel, Sheet, turnOf } from './cels';

const tau = 2 * Math.PI;
const blend = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

// 前、脇、高さ。横振りは一撃目の判定と同時に返しの予兆が始まる。
// 返しの最初の 0.11 秒まで、一撃目の錘を反対側へ通す。
export function weightAt(pose: Swing, t: number): V3 {
  const a = CENSER.heave, b = CENSER.trail;
  if (pose === 'kneel') {
    const end = CENSER.kneel.ahead;
    if (t < -0.1) {
      const k = ease((t + 0.9) / 0.68);
      return [blend(27, end, k), -13 * Math.sin(k * Math.PI), blend(22, 10, k) + 21 * Math.sin(k * Math.PI)];
    }
    if (t < 0.11) return [blend(end, 21, ease((t + 0.1) / 0.21)), 0, 10];
    const u = ease((t - 0.11) / 0.93);
    return [21 + 6 * u, 4 * Math.sin(u * tau), 10 + 12 * u * u];
  }
  if (pose === 'heave' && t < -0.11) {
    const k = ease((t + 1.08) / 0.97);
    return [blend(27, a.ahead, k) - Math.sin(k * Math.PI) * 19, a.side * k, 22 + 21 * Math.sin(k * Math.PI)];
  }
  if (pose === 'heave' || t < -0.61) {
    const k = ease(((pose === 'heave' ? t : t + 0.72) + 0.11) / 0.22);
    return [a.ahead, a.side + k * a.length, 22 - 9 * Math.sin(k * Math.PI)];
  }
  if (t < -0.13) {
    const k = ease((t + 0.61) / 0.48);
    return [blend(a.ahead, b.ahead, k), b.side + 12 * Math.sin(k * Math.PI), 22 + 8 * Math.sin(k * Math.PI)];
  }
  if (t < 0.13) {
    const k = ease((t + 0.13) / 0.26);
    return [b.ahead, b.side - k * b.length, 22 - 10 * Math.sin(k * Math.PI)];
  }
  const k = ease((t - 0.13) / 1.1);
  return [blend(b.ahead, 27, k), (b.side - b.length) * (1 - k) - Math.sin(k * Math.PI) * 13, 22 - 11 * Math.sin(k * Math.PI)];
}

export function censerAt(pose: Swing, t: number, x: number, y: number, a: number, cam: number, from?: Foe['censer']) {
  const [d, side, z] = weightAt(pose, t);
  const draw = pose === 'heave' ? 0 : ease((t - 0.13) / (pose === 'kneel' ? 0.9 : 1.1));
  const dir = from?.heading ?? a;
  const end: V3 = [blend(from?.x ?? x, x, draw) + d * Math.cos(dir) - side * Math.sin(dir),
    blend(from?.y ?? y, y, draw) + d * Math.sin(dir) + side * Math.cos(dir), z];
  const key = GRIPS[pose][gripFrame(pose, t)];
  const turn = viewStep(worldStep(a), cam) * tau / FIG_STEPS - cam;
  const c = Math.cos(turn) * GIANT_SIZE, s = Math.sin(turn) * GIANT_SIZE;
  function hand(dir: number): V3 {
    const [u, v, h] = grip(key, dir);
    return [x + u * c - v * s, y + u * s + v * c, h * GIANT_SIZE];
  }
  return { end, left: hand(-1), right: hand(1) };
}

export function censerCel(angle: number) {
  const i = turnOf(angle, 12);
  return cel(`shrine:censer:${i}`, () => {
    const s = new Sheet(0, 17, 26, 12);
    s.model(shrineCenser(), [0, 0, -10], tau * i / 12);
    return s;
  });
}
