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
  if (at.art === 'scourge') {
    // 飛び散った病がそれぞれの傷へ潜る。矢や、敵の攻撃を示す線と間違えないように。
    const foul=at.type==='taint';
    for (let i=0; i<8; i++) {
      const k=u*1.44-i*0.063;
      if (k<0 || k>1) continue;
      const t=i*2.4+k*7, h=Math.sin(Math.PI*k), v=3+h*(4+i), l=4.5+i*1.8;
      const p=cam.toScreen(x+dx*k+Math.cos(t)*v,y+dy*k+Math.sin(t)*v,z+(end-z)*k+l*h);
      const X=Math.round(p.x/px)*px, Y=Math.round(p.y/px)*px;
      const ink=Math.min(1,0.45+h*1.35);
      scene.dot(X,Y,px*2,0.12,0.06,0.05,ink);
      scene.dot(X,Y,px,foul?0.77:0.96,foul?0.84:0.28,foul?0.31:0.14,ink);
      if (i%3===0) scene.dot(X+px,Y-px,px,0.94,0.86,0.67,ink);
    }
    return;
  }
  if (at.art === 'mourningLink') {
    // 先に張った鎖が倒れた足場の方へ戻る。輪の交互の向きと、地面に落ちた弛み。
    const reach = Math.pow(1-u,0.74), flash = Math.max(0,1-u*3.5);
    const n = Math.max(4,Math.min(200,Math.ceil(d*reach*cam.zoom/px)));
    for (let i=0; i<=n; i++) {
      const q = i/n, k = q*reach, link = (i+Math.floor(u*11))%7;
      const sag = Math.sin(q*Math.PI)*Math.sin(q*7+u*8)*4*u;
      const p = cam.toScreen(x+dx*k - Math.sin(a)*sag,y+dy*k + Math.cos(a)*sag,1+q*end+Math.sin(Math.PI*q)*flash*6);
      const X = Math.round(p.x/px)*px, Y = Math.round(p.y/px)*px;
      const light = link===1 || link===4;
      const fade = Math.min(1,(1-u)*3);
      scene.dot(X,Y+px,px,0.1,0.08,0.06,fade);
      scene.dot(X,Y,px,light?0.94:0.36+flash*0.26,light?0.87:0.33+flash*0.27,light?0.69:0.4+flash*0.28,fade);
      if (link>0 && link<4) scene.dot(X,Y-px,px,0.5,0.54,0.59,fade);
    }
    return;
  }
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
