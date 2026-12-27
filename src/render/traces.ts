// 文字を読まなくても、動かせるものと危ない場所が分かる足元の痕跡。
import type { Game } from '../game/game';
import type { Scene } from './scene';
import type { Camera } from './camera';
import { circlePts, fillPoly, project, strokePoly, type Color } from './brush';

type P = { x: number; y: number };
const flood: Color = [103, 157, 168], mud: Color = [57, 49, 34], rope: Color = [222, 194, 135];
const point = (p: P, angle: number, u: number, v: number): P => ({
  x: p.x + Math.cos(angle) * u - Math.sin(angle) * v, y: p.y + Math.sin(angle) * u + Math.cos(angle) * v,
});

export function traces(g: Game, scene: Scene, cam: Camera, px: number) {
  const z = g.zone, h = g.hero, k = z.id, t = g.tick / 60;
  const close = (p: P, r: number) => Math.abs(h.x - p.x) + Math.abs(h.y - p.y) < r + 970;
  const stroke = (p: P[], c: Color, a: number, gap = 0) => strokePoly(scene, project(cam, p), px, ...c, a, gap, false);
  const flag = (name: string) => !!g.flags[k + '/' + name];
  if (k === 'gallowsdeep') {
    for (let i = 0; i < 4; i++) {
      if (flag('loom' + i)) continue;
      const q = z.mark('post' + i);
      if (!close(q, 319)) continue;
      const p = z.spots.find(s => s.id === 'loom' + i)!;
      const p1 = cam.toScreen(p.x, p.y, 4), p2 = cam.toScreen(q.x, q.y, 14);
      const m = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 + (6 + Math.sin(t * 2 + i)) * cam.zoom };
      stroke([p, q], mud, 0.77);
      for (const [c, a, y] of [[mud, 0.84, 1], [rope, 0.87, 0], [[120, 83, 44], 0.8, 0]] as const) {
        strokePoly(scene, [p1.x, p1.y + y * px, m.x, m.y + y * px, p2.x, p2.y + y * px], px, c[0], c[1], c[2], a, a === 0.8 ? 4 : 0, false);
      }
    }
  } else if (k === 'wagonyard' || k === 'quarrymid') {
    const from = z.mark('b'), to = z.mark('z'), d = Math.atan2(to.y - from.y, to.x - from.x);
    const end = Math.hypot(from.x - to.x, from.y - to.y);
    for (let u = 21; u < end - 80; u += 43) {
      const p = point(from, d, u, Math.cos(u / 88) * 1.7);
      if (!close(p, 76)) continue;
      const mine = k === 'quarrymid';
      for (const side of [-1, 1]) {
        const margin = side * (mine ? 24 : 16) + Math.sin(u / 76);
        stroke([point(p, d, 0, margin), point(p, d, 44, margin)], mud, 0.7);
        stroke([point(p, d, 1, margin + 2), point(p, d, 42, margin + 2)], mine ? [156, 139, 120] : [179, 143, 92], 0.56, mine ? 0 : 9);
        if (mine) stroke([point(p, d, 0, 0), point(p, d, 0, side * 29)], mud, 0.8);
      }
    }
  } else if (k === 'manordeep') {
    const p = z.mark('stable');
    if (!close(p, 150)) return;
    const q = project(cam, circlePts(p.x, p.y, 34));
    strokePoly(scene, q, px, 191, 173, 131, 0.55, 6);
    const start = z.mark('horse');
    if (!flag('bed')) stroke([start, p], [122, 84, 51], 0.74, 4);
  } else if (k === 'towerdeep' && !g.boss) {
    const p = z.mark('mass');
    if (!close(p, 621)) return;
    // 削れた鉄片が内へ寄っていく。
    for (let i = 0; i < 43; i++) {
      const life = (t * 0.23 + i * 0.3721) % 1, d = i * 2.399 + life * 0.54, r = 436 - 392 * life;
      stroke([point(p, d, r, 0), point(p, d, r + 11, -2)], [159, 199, 227], Math.sin(life * Math.PI) * 0.59);
    }
  } else if (k === 'fortmid' || k === 'sunkway' || k === 'inndeep') {
    const fort = k === 'fortmid', sunk = k === 'sunkway', high = fort ? g.mechState.high ?? 0 : 1;
    if (high < 0.02) return;
    const src = z.mark(fort ? 'b' : 'c'), dst = z.mark(sunk ? 'y' : 'a');
    const d = Math.atan2(dst.y - src.y, dst.x - src.x);
    for (const room of fort ? ['a', 'b', 'd', 'e', 'z'] : ['c']) {
      const p = z.mark(room), r = fort ? (room === 'b' ? 451 : 294) : 680;
      if (!close(p, r)) continue;
      if (fort) fillPoly(scene, project(cam, circlePts(p.x, p.y, r)), px, 39, 99, 118, high * 0.24, 2);
      const narrow = sunk ? 137 : 146;
      for (let i = 0; i < (fort ? 105 : 159); i++) {
        const a = (i * 0.73 + t * (0.081 + (i % 3) * 0.021)) % 1;
        const u = Math.sin(3.77 * i) * r * 0.88 + 58 * (a - 0.5);
        const v = (i * 423 % 613 / 306.5 - 1) * (fort ? r : narrow);
        const q = fort ? point(p, d, u, v) : { x: p.x + v, y: p.y + u };
        if (fort && u * u + v * v > r * r || !z.pass(q.x, q.y)) continue;
        stroke([q, point(q, d, 2, 11 + i % 7)], flood, 0.68 * high * Math.sin(a * Math.PI));
      }
    }
  }
}
