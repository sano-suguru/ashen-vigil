// カメラ：見下ろしの位置・向き（45° 刻み）・寄せ具合。ワールドと画面の座標を行き来する。
import { clamp, lerp } from '../core/math';
import { SQ } from './stack';

/** 騎士の背丈（単位）。寄せ具合の目安にする。 */
const KNIGHT_TALL = 30;
/** 寄せ具合：騎士の背丈が画面の高さに占める割合の標準・下限・上限と、ホイール 1 目盛りの変化（設計書 §10）。 */
export const FRAME_STD = 0.12, FRAME_MIN = 0.09, FRAME_MAX = 0.15;
const FRAME_WHEEL = 0.0075;
/**
 * 見張り台・石壁の上に登っている間の寄せ具合（§45）。射手の目で、矢の届く所とその先から来る群れを見渡せるよう、自動で引く。
 * ホイールで決めた寄せ具合は変えず、それより引いた所まで寄せ具合を移す（降りれば戻る）。LIFT_RATE は移る速さ。
 */
export const FRAME_PERCH = 0.075;
const LIFT_RATE = 2.5;

export class Camera {
  x = 0;
  y = 0;
  /** 0..7（45° 刻み）。 */
  rotIndex = 0;
  angle = 0;
  /** 1 単位を何 CSS 画素で描くか。frame と窓の高さから fit で決める。 */
  zoom = 2.6;
  /** 騎士の背丈が画面の高さに占める割合（設計書 §10）。ホイールで FRAME_MIN〜FRAME_MAX。 */
  frame = FRAME_STD;
  w = 800;
  h = 600;
  /** 高い所に登って引いている度合い 0..1（§45）。 */
  lift = 0;

  /** 窓の高さ（CSS 画素）に合わせて寄せ具合を決め直す。高い所では引いた寄せ具合へ移る。 */
  fit(viewH: number): void {
    const f = this.frame + (Math.min(this.frame, FRAME_PERCH) - this.frame) * this.lift;
    this.zoom = (f * viewH) / KNIGHT_TALL;
  }

  /** 高い所に登っているか（aloft）で、引いている度合いを滑らかに移す。 */
  liftTo(aloft: boolean, dt: number, viewH: number): void {
    const to = aloft ? 1 : 0;
    if (this.lift === to) return;
    const k = 1 - Math.exp(-dt * LIFT_RATE);
    this.lift += (to - this.lift) * k;
    if (Math.abs(to - this.lift) < 0.002) this.lift = to;
    this.fit(viewH);
  }

  /** 箱庭のぼかしの強さ 0..1：標準より引いた分だけ強くなり、いちばん引くと最大（設計書 §10）。標準とそれより寄せた時は 0。 */
  miniature(): number {
    return clamp((FRAME_STD - this.frame) / (FRAME_STD - FRAME_MIN), 0, 1);
  }

  /** ホイールで寄せ・引き（d > 0 で引く）。 */
  zoomBy(d: number, viewH: number): void {
    this.frame = clamp(this.frame - d * FRAME_WHEEL, FRAME_MIN, FRAME_MAX);
    this.fit(viewH);
  }

  rotate(d: number): void {
    this.rotIndex = (this.rotIndex + d + 8) % 8;
  }

  update(dt: number, tx: number, ty: number): void {
    this.x = lerp(this.x, tx, 1 - Math.exp(-dt * 8));
    this.y = lerp(this.y, ty, 1 - Math.exp(-dt * 8));
    const target = (this.rotIndex * Math.PI) / 4;
    let d = target - this.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.angle += d * (1 - Math.exp(-dt * 14));
    if (Math.abs(d) < 0.002) this.angle = target;
  }

  /** ワールド→画面。 */
  toScreen(x: number, y: number, z = 0): { x: number; y: number } {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const dx = x - this.x, dy = y - this.y;
    const rx = dx * c - dy * s, ry = dx * s + dy * c;
    return { x: this.w / 2 + rx * this.zoom, y: this.h / 2 + ry * this.zoom * SQ - z * this.zoom };
  }

  /** 画面→ワールド（地面の高さ 0）。 */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    const rx = (sx - this.w / 2) / this.zoom, ry = (sy - this.h / 2) / (this.zoom * SQ);
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: this.x + rx * c + ry * s, y: this.y - rx * s + ry * c };
  }

  /** 画面上の方向ベクトルをワールドの方向へ。 */
  screenDirToWorld(dx: number, dy: number): { x: number; y: number } {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }

  matrix(): number[] {
    const c = Math.cos(this.angle), s = Math.sin(this.angle), z = this.zoom;
    const a = z * c, b = z * SQ * s, cc = -z * s, d = z * SQ * c;
    const e = this.w / 2 - (a * this.x + cc * this.y);
    const f = this.h / 2 - (b * this.x + d * this.y);
    return [a, b, cc, d, e, f];
  }

  /** 見えている範囲のワールド矩形。 */
  viewRect(margin = 80): { x0: number; y0: number; x1: number; y1: number } {
    const pts = [this.toWorld(0, 0), this.toWorld(this.w, 0), this.toWorld(0, this.h), this.toWorld(this.w, this.h)];
    return {
      x0: Math.min(...pts.map((p) => p.x)) - margin,
      y0: Math.min(...pts.map((p) => p.y)) - margin,
      x1: Math.max(...pts.map((p) => p.x)) + margin,
      y1: Math.max(...pts.map((p) => p.y)) + margin,
    };
  }
}
