// 見下ろした時にどこで切れるか分かるように、鎖を地面近くに弛ませる。水と縄は土の上、鎖と荷は体に重ねる。
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Siege } from '../game/siege';
import type { Game } from '../game/game';
import { runOn } from '../game/ground-path';
import { wetPath, CHANT, TAUT, UNTIE, WET } from '../game/siege';
import { circlePts, fillPoly, project, strokePoly } from './brush';

export function wetGround(g: Game, q: Siege, scene: Scene, cam: Camera, px: number, time: number) {
  for (const p of q.pools) {
    const live = Math.min(1, (WET - p.t) * 1.6), r = p.r * Math.min(1, 0.51 + p.t * 3.1);
    const cs = circlePts(0, 0, r);
    for (const a of cs) {
      const k = 0.95 + 0.06 * Math.sin(a.x * 0.26 + a.y * 0.11) + 0.04 * Math.cos(0.53 * a.y);
      const u = runOn(g, p.x, p.y, Math.atan2(a.y, a.x), r * k) / r;
      a.x = p.x + a.x * u; a.y = p.y + a.y * u;
    }
    const points = project(cam, cs);
    fillPoly(scene, points, px, 35, 73, 87, live * 0.7, 0.18);
    strokePoly(scene, points, px, 120, 146, 155, live * 0.67, 5);
    const c = p.current;
    if (c) {
      // 前縁に細く泡が集まり、押し出す方向を水自体が示す。
      const lift = Math.min(1, p.t / 0.27);
      for (let i = -5; i <= 5; i++) {
        const side = i * 0.16, swell = Math.sqrt(1 - side * side) * (0.67 + 0.25 * lift);
        const x = p.x + r * (c.dx * swell - c.dy * side);
        const y = p.y + r * (c.dy * swell + c.dx * side);
        if (!wetPath(g, p, x, y)) continue;
        const v = cam.toScreen(x, y, lift * (1.7 + 1.7 * Math.sin(time * 8 + i * 1.4)));
        scene.dot(v.x, v.y, px, 0.81, 0.85, 0.81, live * 0.91);
        if (i % 3 === 0) scene.dot(v.x, v.y + px, px, 0.44, 0.61, 0.69, live * 0.86);
      }
    }
    for (let i = -1; i <= 1; i++) {
      const wave = Math.sin(3 * time + p.x + i * 3), x = p.x + 0.42 * r * i, y = p.y + Math.cos(i * 4) * 0.46 * r + wave;
      if (!wetPath(g, p, x - 5 - 3 * wave, y) || !wetPath(g, p, x + 4, y)) continue;
      strokePoly(scene, project(cam, [{ x: x - 5 - 3 * wave, y }, { x: x + 4, y }]), px, 180, 199, 193, live * 0.58, 0, false);
    }
  }
  for (const { corpse: b, t } of q.dirges) {
    const r = 20 - t / CHANT * 11;
    strokePoly(scene, project(cam, circlePts(b.x, b.y, r)), px, 215, 195, 156, 0.85, 3);
  }
}

const GRAIN = [
  '  10231 ', '  1212  ', '  0110  ', '  3333  ', ' 0132110', '01233210', '01232210', '01212120', '01121110', ' 011110 ', '  0000  ',
];
const DYES = [[0.13, 0.08, 0.04], [0.45, 0.32, 0.16], [0.68, 0.51, 0.26], [0.98, 0.82, 0.51]] as const;

export function siegeLines(q: Siege, scene: Scene, cam: Camera, px: number, time: number) {
  for (const { miner: f, target: b, t } of q.chains) {
    const slung = Math.min(1, t * 3.8), pull = Math.min(1, t / TAUT);
    const n = Math.max(1, Math.floor(Math.hypot(f.x - b.x, f.y - b.y) * cam.zoom / px));
    for (let i = 0; i <= n * slung; i++) {
      const u = i / n, sag = 4 * u * (1 - u), z = (12 - u * 4) - (7.7 - pull * 5) * sag;
      const p = cam.toScreen(f.x + u * (b.x - f.x), f.y + u * (b.y - f.y), z);
      const k = (i + Math.floor(time * (pull < 1 ? 10 : 2))) % 5;
      scene.dot(p.x, p.y + px, px, 0.13, 0.1, 0.08, 0.83);
      if (k < 4) {
        const v = k === 1 ? 0.93 : k === 3 ? 0.32 : 0.64;
        scene.dot(p.x, p.y, px, v, v * (pull < 1 ? 0.9 : 0.61), v * (pull < 1 ? 0.76 : 0.33), 0.93);
      }
    }
  }
  for (const { organ: f, corpse: b, t } of q.dirges) {
    for (let i = 0; i < 12; i++) {
      const u = (i / 12 + t * 0.78) % 1, arc = 4 * u * (1 - u);
      const p = cam.toScreen(f.x + u * (b.x - f.x), f.y + u * (b.y - f.y), (1 - u) * 28 + arc * 19);
      scene.dot(p.x, p.y, px, 0.86, 0.9, 0.78, 0.77);
      scene.dot(p.x + px, p.y + px, px, 0.42, 0.48, 0.36, 0.63);
    }
  }
  for (const { bearer: f, left } of q.sacks) {
    const shake = Math.sin(f.walk * 6.28);
    const a = cam.toScreen(f.x - Math.cos(f.heading) * 8, f.y - Math.sin(f.heading) * 8, 12 + 1.4 * shake);
    for (let y = 0; y < GRAIN.length; y++) {
      const row = GRAIN[y];
      for (let x = 0; x < row.length; x++) if (row[x] !== ' ') {
        const c = DYES[+row[x]];
        scene.dot(a.x + (x - 4) * px, a.y + (y - 6) * px, px, c[0], c[1], c[2], 1);
      }
    }
    if (left >= UNTIE) continue;
    const n = Math.ceil((1 - left / UNTIE) * 10);
    for (let i = 0; i < n; i++) {
      const u = (time * 2 + i * 0.12) % 1;
      scene.dot(a.x + Math.sin(i * 4) * px * u * 7, a.y + (u * u * 14 - 5) * px, px, 0.93, 0.76, 0.32, 0.9);
    }
  }
}
