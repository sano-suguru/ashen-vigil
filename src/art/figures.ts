// 積み重ねの立体で描く人物（設計書 §12：16 方向）。立体を角度ごとに焼き、振りの軌跡と松明の炎を重ねて、
// ドット絵と同じ形の Sprite（画像と足元の位置）にして返す。1 単位＝1 画素なので、ドット絵と同じ拡大率で描ける。
//
// 角度：ワールドの向き（atan2(dy, dx)）とカメラの回りから、画面の上での向きを 16 方向に丸める。番号 0 がこちら（画面の下）を向く。
import { bake, bakeTrail, flameSprite, project, type Baked } from './stack/kit';
import { skeleton, skTrail, type SkPose } from './stack/skeleton';
import { knight, knTrail, knFlame, knightCorpse, KN_POSES, type KnPose, type Off, type KnGear } from './stack/knight';
import { SK_POSES } from './stack/skeleton';
import { angleIndex, ANGLE_STEPS } from '../render/stack';
import type { Sprite } from './pixels';

/** 描く向きの数（積み重ねの立体）。 */
export const FIG_STEPS = ANGLE_STEPS;
const STEP = (Math.PI * 2) / FIG_STEPS;

/** ワールドの角度を、ワールドの 16 方向の番号へ（描く向きを落ち着かせる時に使う）。 */
export function worldStep(worldAngle: number): number {
  return angleIndex(worldAngle);
}
/** ワールドの向きの番号とカメラの回りから、立体を焼く角度の番号（0 でこちらを向く）。 */
export function viewStep(worldStepIndex: number, camAngle: number): number {
  return angleIndex(worldStepIndex * STEP + camAngle - Math.PI / 2);
}

// 骸骨兵の軌跡はドット絵の ARC_FOE、騎士はドット絵の ARC と同じ色。
const FOE_ARC = 'rgba(216,176,160,0.62)';
const KNIGHT_ARC = 'rgba(239,233,216,0.59)';
const HURT: [number, number] = [0xc84a38, 0.16];
const CORPSE_TINT: [number, number, boolean] = [0x6c6a64, 0.22, true];

const frames = (list: [string, number][], pose: string) => list.find((p) => p[0] === pose)?.[1] ?? 1;
const wrap = (f: number, n: number) => ((Math.trunc(f) % n) + n) % n;

interface Layer { b: Baked; dx: number; dy: number }
const sprites = new Map<string, Sprite>();
const MAX_SPRITES = 2000;

/** 何枚かの絵を、足元を揃えて 1 枚にまとめる（足元は最初の絵の原点）。 */
function compose(key: string, layers: Layer[]): Sprite {
  const hit = sprites.get(key);
  if (hit) { sprites.delete(key); sprites.set(key, hit); return hit; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const { b, dx, dy } of layers) {
    x0 = Math.min(x0, dx - b.ax); y0 = Math.min(y0, dy - b.ay);
    x1 = Math.max(x1, dx - b.ax + b.canvas.width); y1 = Math.max(y1, dy - b.ay + b.canvas.height);
  }
  let sp: Sprite;
  if (layers.length === 1) sp = { canvas: layers[0].b.canvas, ax: layers[0].b.ax, ay: layers[0].b.ay };
  else {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(x1 - x0); cv.height = Math.ceil(y1 - y0);
    const ctx = cv.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    for (const { b, dx, dy } of layers) ctx.drawImage(b.canvas, Math.round(dx - b.ax - x0), Math.round(dy - b.ay - y0));
    sp = { canvas: cv, ax: -x0, ay: -y0 };
  }
  sprites.set(key, sp);
  if (sprites.size > MAX_SPRITES) sprites.delete(sprites.keys().next().value!);
  return sp;
}

/** 骸骨兵。step は viewStep の番号。 */
export function skeletonFigure(step: number, pose: SkPose, frame: number): Sprite {
  const f = wrap(frame, frames(SK_POSES, pose)), a = step * STEP;
  const key = `sk|${step}|${pose}|${f}`;
  if (sprites.has(key)) return compose(key, []);
  const layers: Layer[] = [{ b: bake(`sk:${pose}:${f}`, skeleton(pose, f), a), dx: 0, dy: 0 }];
  const tr = skTrail(pose, f);
  if (tr) layers.push({ b: bakeTrail(`sk:${pose}:${f}`, tr, a, 1, FOE_ARC), dx: 0, dy: 0 });
  return compose(key, layers);
}

/** 騎士（主人公の騎士・NPC の騎士）。松明の炎は止まった姿勢でも生の frame でゆらぐ（ドット絵と同じ）。 */
export function knightFigure(off: Off, step: number, pose: KnPose, frame: number, gear: KnGear): Sprite {
  const f = wrap(frame, frames(KN_POSES, pose)), a = step * STEP;
  const phase = off === 'torch' ? wrap(frame, 4) : 0;
  const g = `${Math.max(0, Math.min(2, gear.sword))}${Math.max(0, Math.min(2, gear.armor))}`;
  const key = `kn|${off}|${step}|${pose}|${f}|${phase}|${g}`;
  if (sprites.has(key)) return compose(key, []);
  const layers: Layer[] = [{ b: bake(`kn:${off}:${pose}:${f}:${g}`, knight(off, pose, f, 1, gear), a, pose === 'hurt' ? HURT : undefined), dx: 0, dy: 0 }];
  const fl = knFlame(off, pose, f);
  if (fl) { const [px, py] = project(fl, a); layers.push({ b: flameSprite(phase), dx: Math.round(px), dy: Math.round(py) }); }
  const tr = knTrail(pose, f);
  if (tr) layers.push({ b: bakeTrail(`kn:${pose}:${f}`, tr, a, 1, KNIGHT_ARC), dx: 0, dy: 0 });
  return compose(key, layers);
}

/** 騎士の亡骸（行方知れずの騎士）。錆びて色の抜けた鎧で仰向けに横たわる。 */
export function knightCorpseFigure(step: number): Sprite {
  const key = `knc|${step}`;
  if (sprites.has(key)) return compose(key, []);
  return compose(key, [{ b: bake('knc', knightCorpse(), step * STEP, CORPSE_TINT), dx: 0, dy: 0 }]);
}
