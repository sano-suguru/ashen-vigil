// 主が何に手を伸ばしたか。重みで弛む鎖と縄、飛び交う骨片、鏡が拾う一筋の光。
import type { Fx } from '../game/types';
import type { Scene } from './scene';
import type { Camera } from './camera';

export interface Thread { at: Fx; t: number; life: number }
export function drawThread(scene: Scene, cam: Camera, px: number, { at, t, life }: Thread) {
  const { x, y, text } = at, a = at.a!, d = at.r!, z = at.z!, end = at.n!;
  const metal = text === 'shackle', rope = text === 'rope' || text === 'panel', slack = metal || rope;
  const spark = text === 'lamp' || text === 'glass';
  const u = t / life, n = Math.min(320, Math.ceil(d * cam.zoom / px)), peak = Math.min(1, u * 3.4);
  const dx = d * Math.cos(a), dy = d * Math.sin(a);
  if (at.art === 'filament') {
    // 糸が張った瞬間だけ芯まで白くなり、ほどけた両端から細く切れる。
    const k = Math.max(0,u-0.46)*0.9, flash = 1 - Math.min(1,u*2.5);
    const peak = Math.min(1,u*14+0.5);
    for (let i = 0; i <= n; i++) {
      const q = i/n;
      if (q < k || q > peak-k || u > 0.46 && i%12 < k*18) continue;
      const wave = Math.sin(Math.PI*q)*Math.sin(u*15.7+q*9)*Math.min(6,d*0.042)*u;
      const p = cam.toScreen(x+dx*q, y+dy*q, z+wave);
      const X = Math.round(p.x/px)*px, Y = Math.round(p.y/px)*px;
      const knot = Math.abs(q-u*1.42) < 0.05;
      scene.dot(X,Y+px,px,0.29,0.17,0.09,(1-u)*0.91);
      scene.dot(X,Y,px,1,0.79+flash*0.2,knot ? 1 : 0.46+flash*0.37,1-u*0.68);
      if (knot) scene.dot(X,Y-px,px,1,0.92,0.81,1-u);
    }
    return;
  }
  const tension = Math.abs(Math.cos(4.6 * u)) * 0.09 * d;
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    if (q > peak || (!slack && !spark && (q < u - 0.1 || i % 17 > 6))) continue;
    const arc = 4 * q * (1 - q);
    const pos = cam.toScreen(x + dx * q, y + dy * q, Math.max(1, z + (end - z) * q + arc * (slack ? -tension : spark ? 0 : 19)));
    const X = Math.round(pos.x / px) * px, Y = Math.round(pos.y / px) * px;
    const fade = Math.min(1, (1 - u) * 2.3);
    if (slack) {
      if (metal && i % 4 === 0) continue;
      scene.dot(X, Y + px, px, 0.12, 0.1, 0.09, fade);
      const value = (i % (metal ? 4 : 3) === 1 ? 0.89 : 0.54);
      scene.dot(X, Y, px, value, value * (rope ? 0.79 : 0.96), value * (rope ? 0.55 : 0.92), fade);
    } else if (spark) {
      const hi = text === 'lamp';
      scene.dot(X, Y, px, hi ? 0.98 : 0.69, 0.85, hi ? 0.53 : 1, fade * (q < peak - 0.11 ? 0.38 : 0.95));
    } else {
      if (text === 'iron') scene.dot(X, Y + px, px, 0.13, 0.12, 0.09, fade);
      scene.dot(X, Y, px, 0.98, 0.93, 0.8, fade);
      if (text === 'bone') scene.dot(X, Y + px, px, 0.65, 0.58, 0.41, fade);
    }
  }
}
