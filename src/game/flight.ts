import type { Shot, Sight } from './types';

/** 放した一射の絵を、狙った時点の胸の高さへ向ける。扇の外の一本や十字の横には乗せない。
 * 弾速は重い矢・ホーミングの補正を済ませた後の値を使い、通り過ぎたら通常の高さへ戻す。 */
export function liftShot(s: Shot, aim?: Sight): Shot {
  if (!aim || Math.abs(aim.z - s.z) < 1) return s;
  const vx = s.vx, vy = s.vy, dx = aim.x - s.x, dy = aim.y - s.y;
  const speed = Math.hypot(vx, vy), dot = dx*vx + dy*vy;
  if (dot <= 0 || Math.abs(dx*vy - dy*vx) > (aim.r + s.r) * speed) return s;
  const peak = Math.max(12, dot / speed - aim.r - s.r) / speed;
  s.rise = { lift: aim.z - s.z, peak, fall: Math.max(96, (aim.r + s.r) * 4) / speed };
  return s;
}

/** 飛ぶ姿の高さと、画面での接線。矢の位置・判定・通過できる壁の種類は変えない。 */
export function shotPose(s: Shot, dir: number, squish: number) {
  const arc = s.rise;
  if (!arc || s.t >= arc.peak + arc.fall) return;
  const up = s.t < arc.peak;
  const progress = up ? s.t / arc.peak : 1 - (s.t - arc.peak) / arc.fall;
  const slope = arc.lift / ((up ? arc.peak : -arc.fall) * Math.hypot(s.vx, s.vy));
  return { z: s.z + arc.lift * progress, angle: Math.atan2(Math.sin(dir) - slope / squish, Math.cos(dir)) };
}
