// 文字を読まなくても、動かせるものと危ない場所が分かる足元の痕跡。
import { heroFacing } from '../game/handling';
import { boltLane } from '../game/shot-path';
import { jammed } from '../game/siege';
import { front, pressure } from '../game/paths/downwind';
import { watch } from '../game/paths/workshops';
import { BRIDGE_FUSE, mirrorAligned, starChart } from '../game/paths/descent';
import { canal } from '../game/paths/depths';
import { ROOMS } from '../game/paths/escarpment';
import { ABBEY_POOLS } from '../game/paths/floodplain';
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
  if (k === 'home') {
    for (const b of g.structs) if (b.hp > 0 && close(b, 360)) {
      if (b.kind === 'ballista' && b.aim) {
        const a = b.aim, locked = a.t <= 0.21;
        stroke([point(b, a.dir, 16, 0), point(b, a.dir, boltLane(g, b, a.dir), 0)], [205, 196, 141], locked ? 0.68 : 0.31, 8);
        if (locked) for (const side of [-1, 1]) stroke([point(b, a.dir, 29, side * 7), point(b, a.dir, 39, 0)], rope, 0.86);
      }
      if (b.kind === 'holylamp' && g.flags['salvage:city'] && g.horde && !jammed(g, b)) {
        const d = Math.hypot(h.x - b.x, h.y - b.y);
        if (b.echo && b.echo > 4.14) stroke(circlePts(b.x, b.y, 149 * (4.5 - b.echo) / 0.36), [233, 215, 186], (b.echo - 4.14) * 2, 0);
        if (d <= 150 && !(b.echo && b.echo > 0) && !(h.cds.purged > 0)) stroke(circlePts(b.x, b.y, 123), rope, d <= 123 ? 0.55 : 0.28, 6);
      }
    }
    for (const f of g.foes) if (f.hp > 0 && f.root > 0 && f.cds.untied > 2.4 && close(f, 10)) {
      // 網の交点を足の脇に残す。撒いた火に埋もれないよう、投げ込んだ時は一回り広い。
      const w = f.r + 5 + Math.max(0, f.root - 1) * 4;
      for (const a of [0.46, 2.1]) for (const v of [-1, -0.5, 0, 0.5, 1]) {
        stroke([point(f, a, -w, v * w), point(f, a, 0, v * w * 0.6), point(f, a, w, v * w)], rope, Math.min(0.89, 0.42 + f.root));
      }
    }
    return;
  }
  if (k === 'high') {
    const b = front(g);
    if (b) {
      for (let i = 0; i < 94; i++) {
        const x = (i * 83.71 + t * 107) % 173 - 88;
        const p = point(b.c, b.d, b.u + x, (i * 95) % (b.w * 2) - b.w + Math.sin(i + t * 4) * 6);
        const q = pressure(g, b, p);
        if (q <= 0.02) continue;
        stroke([p, point(p, b.d, 4 + q * (i % 26), Math.cos(i + t) * 2)], b.ash ? [219, 183, 126] : [206, 212, 219], q * 0.59);
      }
    }
  }
  if (k === 'field' && close(z.mark('muzzle'), 510)) {
    // 地面を抉った太矢の筋。見張り台や術の範囲と誤認しないよう、かすれを残す。
    const p = z.mark('muzzle');
    for (let i = 0; i < 12; i++) {
      const a = point(p, 0, i * 43 + 5, Math.cos(i * 3.2) * 8);
      if (z.blocksShot(a.x, a.y)) break;
      for (const off of [0, 2, 3]) stroke([point(a, 0, 0, off), point(a, 0, 25 + 9 * Math.sin(i), off - 2)], off === 3 ? rope : mud, off === 3 ? 0.26 : 0.66);
    }
  }
  if (k === 'marsh' && close(z.mark('fishnet'), 540)) {
    const start = z.mark('pier'), end = z.mark('lock');
    const d = Math.atan2(end.y - start.y, end.x - start.x);
    for (const s of [-1, 1]) {
      for (const off of [0, 1]) {
        const lane = 34 * s + off;
        stroke([point(start, d, 3, -52), point(start, d, 18, lane), point(end, d, -18, lane), point(end, d, -3, 52)], off ? mud : [168, 149, 109], off ? 0.56 : 0.44);
      }
    }
    if (g.mechState.aboard) for (const boat of g.movingProps) {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const a = boat.dir + Math.PI / 2, offset = ((t * 2.6 + i) % 3) * 16;
        stroke([point(boat, a, -23 - offset, s * (16 + offset * 0.2)), point(boat, a, -43 - offset, s * (25 + offset * 0.24))], [179, 206, 207], 0.63 - offset * 0.011);
      }
    }
  }
  if (k === 'cathedral' && !flag('stirred:patrol') && !g.flags['won:cathedral/wing'] && close(z.mark('wing'), 250)) {
    const q = watch(g), p = z.mark('tool');
    stroke([q, p], rope, 0.42, 5);
    fillPoly(scene, project(cam, circlePts(q.x, q.y, 71)), px, 218, 148, 65, 0.18);
    stroke(circlePts(q.x, q.y, 71), rope, 0.54, 5);
    stroke(circlePts(p.x, p.y, 79), rope, 0.33, 7);
  }
  if (k === 'cryptdeep') {
    const p = g.boss?.carving;
    if (p) {
      stroke(circlePts(p.x, p.y, 68), rope, 0.68, 5);
      // 四画は画面の奥で石に隠れないよう、手前の細い弧に。
      const d = Math.PI / 2 - cam.angle;
      for (let i = 0; i < 4; i++) {
        const q = point(p, d, 54, i * 12 - 18);
        stroke([point(q, d, 8, -2), point(q, d, -9, 2)], i < p.count ? rope : mud, 1);
      }
    }
    for (const q of z.posts) if (q.erased && close(q, 60)) {
      const d = Math.PI / 2 - cam.angle;
      stroke([point(q, d, 38, -13), point(q, d, 38, 13)], mud, 0.86);
    }
  }
  if (k === 'quarry' && g.mechState.winding > 0) {
    const q = z.mark('tool');
    for (let j = 0; j < 18; j++) {
      const d = -Math.PI * 0.5 + Math.PI * j / 9;
      stroke([point(q, d, 41, -4), point(q, d, 41, 4)], j < (1 - g.mechState.winding / 3.4) * 18 ? rope : mud, 0.91);
    }
  }
  if (k === 'eelhouse' && !flag('landed')) {
    // まだ揚がらない籠が岸から見えなくても、手繰る綱と水紋で近づいた距離が分かる。
    const winch = z.spots.find(s => s.id === 'haul')!, basket = g.movingProps[0];
    const sign = Math.sign(z.mark('z').y - winch.y);
    const post = { x: winch.x + 57, y: winch.y + sign * 58 };
    const end = basket ?? { x: post.x + 10, y: post.y + sign * 128 };
    const taut = basket ? Math.min(1, Math.abs(end.y - post.y) / 120) : 0;
    const path = [winch, post];
    const n = Math.max(2, Math.floor(Math.abs(end.y - post.y) / 52));
    for (let i = 1; i < n; i++) {
      const u = i / n;
      path.push({ x: post.x + (end.x - post.x) * u + Math.sin(Math.PI * u) * (taut ? 3 * Math.sin(i - 12 * t) : 17),
        y: post.y + (end.y - post.y) * u });
    }
    path.push(end);
    stroke(path.map(p => ({ x: p.x + 1, y: p.y + 2 })), mud, 0.75);
    stroke(path, rope, basket ? 0.86 : 0.6);
    stroke(path, [133, 94, 53], 0.86, 4);
    if (basket && close(basket, 95) && z.wade(basket.x, basket.y) > 0.2) {
      for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
        const a = (t * 1.86 + i * 0.5) % 1;
        const q = (u: number, v: number) => ({ x: basket.x + side * (u + a * 13), y: basket.y + sign * (v + a * 53) });
        stroke([q(6, -19), q(15, -6), q(21, 26), q(29, 44)], [183, 210, 192], (1 - a) * 0.71);
      }
    }
  } else if (k === 'inndeep') {
    const c = z.mark('c'), sign = Math.sign(z.mark('a').y - c.y);
    if (!close(c, 670)) return;
    for (let i = 0; i < 118; i++) {
      const dx = (i * 93 % 239) - 119, v = canal(t, dx);
      const y = c.y + sign * ((i * 553 + v.travel) % 1284 - 642);
      if (Math.abs(y - h.y) > 570) continue;
      const x = c.x + dx + 2 * Math.sin(t + i), len = 3 + v.speed * 0.19;
      stroke([{ x, y }, { x: x + 2, y: y + sign * len }], [162, 203, 205], 0.18 + v.speed * 0.003);
      if (len > 14 && (i % 4 === 0)) stroke([{ x: x + 4, y }, { x: x + 6, y: y + sign * 7 }], flood, 0.48);
    }
  } else if (k === 'cathedral' && !g.flags['slain:firstkeeper']) {
    for (let i = 0; i < 3; i++) if (flag('seat' + i) && !flag('spent' + i)) {
      const p = z.mark('seat' + i);
      if (close(p, 80)) stroke(circlePts(p.x, p.y, 39), rope, 0.54 + Math.sin(t * 3) * 0.22, 3);
    }
  } else if (k === 'tower') {
    for (const s of z.spots) if (s.kind === 'statue' && close(s, 170)) {
      const p = { x: s.x, y: s.y - 50 }, face = g.flags['tower/' + s.id + 'v'] ?? 0;
      const gold: Color = [219, 187, 113], dark: Color = [54, 51, 54];
      stroke(circlePts(p.x, p.y, 62), dark, 0.72);
      for (let i = 0; i < 4; i++) {
        const d = (1 + i) * Math.PI / 2, q = point(p, d, 83, 0), lit = i === face;
        const c = cam.toScreen(q.x, q.y);
        fillPoly(scene, project(cam, circlePts(q.x, q.y, 17)), px, 39, 39, 46, lit ? 0.95 : 0.65);
        stroke(circlePts(q.x, q.y, 17), lit ? gold : dark, 0.95);
        if (lit) {
          stroke([point(p, d, 29, 0), point(p, d, 66, 0)], gold, 0.96);
          stroke([point(p, d, 53, -5), point(p, d, 63, 0), point(p, d, 53, 5)], gold, 1);
        }
        // どの向きから見ても正立する門・炎・墓碑・星。
        const glyphs = [
          [[-5, 5], [-5, -5], [5, -5], [5, 5], [2, 5], [2, -1], [0, -3], [-2, -1], [-2, 5], [-5, 5]],
          [[0, -6], [3, -1], [4, -2], [5, 2], [2, 5], [0, 2], [-2, 5], [-5, 2], [-3, -2], [-2, -1], [0, -6]],
          [[-5, 5], [5, 5], [3, 4], [3, -3], [0, -5], [-3, -3], [-3, 4], [-5, 5]],
          [[0, -6], [1, -1], [5, 0], [1, 1], [0, 6], [-1, 1], [-5, 0], [-1, -1], [0, -6]],
        ];
        const ink: Color = lit ? [253, 221, 154] : [193, 183, 163];
        strokePoly(scene, glyphs[i].flatMap(([x, y]) => [c.x + x * cam.zoom, c.y + y * cam.zoom]), px, ...ink, lit ? 1 : 0.74, 0, false);
      }
    }
  } else if (k === 'manor' && !g.boss) {
    for (let i = 0; i < ROOMS.length; i++) if (flag('well' + i)) {
      for (const id of ROOMS[i]) {
        const p = z.mark(id);
        if (!close(p, 210)) continue;
        for (let j = 0; j < 18; j++) {
          const life = (t * 0.5 + j * 0.456) % 1;
          const q = point(p, j * 2.4, 28 + Math.sqrt(j / 18) * 126, life * 18);
          stroke([q, point(q, 0.37, 18, 3)], [119, 148, 152], 0.54 * Math.sin(Math.PI * life));
        }
      }
    }
  } else if (k === 'bridgemid') {
    const oil = z.spots.find(s => s.id === 'oil')!, fuse = BRIDGE_FUSE;
    const since = !flag('spent') ? -1 : g.mechState.fuse == null ? fuse.tower : (g.tick - g.mechState.fuse) / 60;
    for (const way of ['b', 'd']) {
      const p = z.mark(way), d = Math.atan2(p.y - oil.y, p.x - oil.x), r = Math.hypot(p.y - oil.y, p.x - oil.x);
      if (!close(oil, r)) continue;
      const tip = since < fuse.barrel ? 0 : since < fuse.deck ? (since - fuse.barrel) / (fuse.deck - fuse.barrel) * r : r;
      const lead = (offset: number) => [oil, point(oil, d, r * 0.32, offset + 4), point(oil, d, r * 0.74, offset - 4), p];
      stroke(lead(1), mud, 0.9);
      if (tip === r) continue;
      stroke(lead(0), rope, 0.69);
      stroke(lead(-1), [135, 80, 41], 0.8, 6);
      if (since >= 0) {
        const a = tip || 30 + Math.sin(Math.PI * since / fuse.barrel) * 49;
        stroke([point(oil, d, Math.max(0, a - 29), 0), point(oil, d, a, 0)], [255, 142, 46], 1);
        for (let i = 0; i < 3; i++) {
          const u = (since * 4.7 + i / 3) % 1;
          stroke([point(oil, d, a, 0), point(oil, d, a + u * 11, (i - 1) * u * 12)], [255, 229, 156], 1 - u * 0.7);
        }
      }
    }
  } else if (k === 'bridge' && g.mechState.on) {
    const p = { x: g.mechState.x, y: g.mechState.y }, n = Math.floor(g.mechState.t);
    if (!close(p, 240)) return;
    for (let i = 0; i < 22; i++) {
      const d = -Math.PI / 2 + i * Math.PI / 11;
      stroke([point(p, d, 62, -5), point(p, d, 62, 6)], i <= n ? rope : mud, 0.9);
      if (i === 7 || i === 14) stroke([point(p, d, 58, -6), point(p, d, 72, -6)], rope, 1);
    }
    stroke(circlePts(p.x, p.y, 244), rope, 0.4, 5);
  } else if (k === 'abbey' && g.mechState.tide > 0) {
    const tide = g.mechState.tide;
    for (const [id, r] of ABBEY_POOLS) {
      const p = z.mark(id);
      if (!close(p, r)) continue;
      const rim = circlePts(p.x, p.y, r);
      fillPoly(scene, project(cam, rim), px, 46, 116, 132, 0.28 * tide, 2);
      stroke(rim, flood, 0.42 * tide, 7);
      for (let i = 0; i < 25; i++) {
        const life = (t * 0.36 + i * 0.374) % 1;
        const q = point(p, 2.4 * i, (r - 14) * Math.sqrt(i / 25), life * 15);
        stroke([q, point(q, -0.88, 7 + (i % 4) * 4, 1)], [193, 209, 204], 0.55 * tide * Math.sin(life * Math.PI));
      }
    }
  } else if (k === 'inn') {
    for (const s of z.spots) if (s.kind === 'light' && flag(s.id) && close(s, 310)) {
      for (let i = 0; i < 54; i++) {
        const a = i * 2 * Math.PI / 54;
        stroke([point(s, a, 303, -5), point(s, a, 306, 8)], [192, 147, 83], 0.42);
      }
    }
    const n = g.mechState.breath ?? 0;
    if (n > 1) for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.56 + Math.PI / 2;
      stroke([point(h, a, 21, -4), point(h, a, 21, 4)], i + 1 > n - 1 ? [173, 186, 145] : [92, 74, 40], 0.84);
    }
  } else if (k === 'towermid') {
    const mirror = z.spots.find(s => s.id === 'aim')!, dst = z.mark('star'), lit = flag('sky');
    if (lit) {
      const { dir, r, w } = starChart(g);
      const at = (u: number, v: number) => point(dst, dir, u, v);
      const ink: Color = [146, 207, 255];
      fillPoly(scene, project(cam, [at(0, -w), at(r, -w), at(r, w), at(0, w)]), px, 59, 122, 187, 0.43);
      for (const edge of [-w, w]) stroke([at(0, edge), at(r, edge)], ink, 0.68, 5);
      // 破れた頁の針穴。大きな星ごとに、星座の折れ線を辿って明滅する。
      const stars = [0, -11, -8, 14, -5, 10, 12, -10, 1, 10, -14, 0];
      const path = stars.map((v, i) => at(i * r / (stars.length - 1), v));
      stroke(path, ink, 0.86);
      for (let i = 1; i < path.length; i++) {
        const p = path[i], s = i % 3 ? 4 : 7, glow = 0.83 + Math.cos(i - t * 2.8) * 0.16;
        fillPoly(scene, project(cam, circlePts(p.x, p.y, 2)), px, 207, 236, 255, 1);
        for (const a of [dir, dir + Math.PI / 2]) stroke([point(p, a, -s, 0), point(p, a, s, 0)], [211, 231, 251], glow);
      }
    }
    if (!close(mirror, 230)) return;
    const near = Math.hypot(mirror.x - h.x, mirror.y - h.y) < 69;
    const aligned = lit || near && mirrorAligned(g);
    if (near || lit) {
      const p1 = cam.toScreen(mirror.x, mirror.y, 52);
      const origin = lit ? dst : point(mirror, h.aim, Math.hypot(dst.y - mirror.y, dst.x - mirror.x), 0);
      const p2 = cam.toScreen(origin.x, origin.y, 0);
      for (const sign of [-1, 1]) strokePoly(scene, [p1.x, p1.y, p2.x + sign * px, p2.y], px, 177, 208, 237, aligned ? 0.75 : 0.4, 0, false);
    }
    for (let i = 0; i < 6; i++) {
      const d = i * Math.PI / 3;
      stroke([point(dst, d, 15, -4), point(dst, d, 22, 0), point(dst, d, 15, 4)], aligned ? [243, 225, 160] : [120, 180, 240], 0.92);
    }
  } else if (k === 'barrows' && !flag('seventh')) {
    const p = z.mark('bed'), a = Math.atan2(p.y - z.mark('c').y, p.x - z.mark('c').x);
    if (!close(p, 70)) return;
    const corners = [-1, 1].flatMap(u => [point(p, a, -17 * u, 39 * u), point(p, a, 17 * u, 39 * u)]);
    fillPoly(scene, project(cam, corners), px, 37, 31, 23, 0.43, 2);
    const quiet = g.mechState.still ?? 0;
    for (let i = 0; i < 12; i++) {
      const q = point(p, a, -17 + i * 3, -39 - 16 * Math.sin(i * 0.5 + t * 0.6));
      stroke([q, point(q, a, 1, 4)], [231, 214, 158], 0.44 + quiet * 0.28);
    }
  } else if (k === 'saltcellar') {
    const p = z.mark('c');
    if (g.mechState.carry > 0) {
      const n = g.mechState.carry * 8, d = heroFacing(h);
      for (let i = 0; i < n; i++) {
        const q = point(h, d, -9 - ((t * 44 + i * 6) % 38), Math.cos(i * 10) * 6);
        stroke([q, point(q, d, 2, 1)], [233, 231, 216], 0.81);
      }
    }
    if (!close(p, 720)) return;
    for (const side of [-1, 1]) for (let i = -12; i < 12; i++) {
      const a = side * 111 + 2 * Math.sin(t * 1.7 + i);
      const q = { x: p.x + a, y: p.y + i * 48 };
      stroke([q, point(q, 0, Math.sin(i * 8) * 9, 22), point(q, 0, 0, 48)], [171, 202, 196], 0.48, 7);
    }
  } else if (k === 'cistern' && !flag('bottom')) {
    const p = z.mark('c'), flow = g.mechState.run ?? 0;
    if (!close(p, 660)) return;
    for (let i = 0; i < (flow > 0 ? 125 : 43); i++) {
      const life = (t * (flow > 0 ? 0.7 : 0.036) + i * 0.137) % 1;
      const d = i * 2.39996 + life * 1.3, radius = 460 - 430 * life;
      const q = point(p, d, radius, 0);
      if (z.pass(q.x, q.y)) stroke([q, point(q, d, flow > 0 ? -13 : -2, 6), point(q, d, flow > 0 ? -19 : -2, 15)], [145, 203, 219], Math.sin(life * Math.PI) * 0.62);
    }
  } else if (k === 'gallowsdeep') {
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
    if (k === 'wagonyard' && (!flag('chock') || g.mechState.recoil > 0)) {
      const p = z.mark('knot'), pull = flag('chock') ? 1 - g.mechState.recoil / 0.48 : 0;
      const bend = { x: p.x - Math.cos(d) * 38, y: from.y + (p.y - from.y) * 0.62 };
      const wheel = { x: from.x, y: from.y + Math.sign(p.y - from.y) * 14 };
      const at = (u: number, sway: number) => ({ x: bend.x + u * (wheel.x - bend.x), y: bend.y + u * (wheel.y - bend.y) + sway });
      const path = pull <= 0 ? [p, bend, wheel] : [
        at(pull, Math.sin(14 * pull) * 11), at(0.07 + 0.93 * pull, -5), at(0.18 + 0.82 * pull, 2), wheel,
      ];
      stroke(path.map(q => ({ x: q.x, y: q.y + 2 })), mud, 0.93);
      stroke(path, rope, 0.89);
      stroke(path, [128, 78, 42], 0.81, 5);
      if (!pull) {
        const wind = Math.sin(t * 4) * 1.2;
        for (const u of [0.04, 0.89]) stroke([at(u, -2), at(u + 0.004, 4), at(u, 10 + wind)], [199, 62, 29], 0.94);
      }
    }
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
    const d = fort || sunk ? Math.atan2(dst.y - src.y, dst.x - src.x) : Math.sign(dst.y - src.y) * Math.PI / 2;
    const current = sunk ? (g.mechState.speed ?? 0) / 124 : 1;
    for (const room of fort ? ['a', 'b', 'd', 'e', 'z'] : ['c']) {
      const p = z.mark(room), r = fort ? (room === 'b' ? 451 : 294) : 680;
      if (!close(p, r)) continue;
      if (fort) fillPoly(scene, project(cam, circlePts(p.x, p.y, r)), px, 39, 99, 118, high * 0.24, 2);
      // 沈み道だけは東西に細長い。水が止まる間は泡も川底に引っかかったままになる。
      const narrow = sunk ? 136 : 146;
      if (sunk) {
        const front = (g.tick + (z.seed & 255)) % 350;
        const dir = Math.sign(Math.sin(d));
        for (const side of [-1, 1]) {
          const strip: P[] = [];
          for (let i = -22; i <= 22; i++) strip.push({ x: p.x + i * 31, y: p.y + (side * narrow + 5 * Math.cos(1.3 * i)) * dir });
          fillPoly(scene, project(cam, [...strip, { x: p.x + 682, y: p.y }, { x: p.x - 682, y: p.y }]), px, 28, 99, 108, 0.24 + current * 0.1, 2);
          stroke(strip, flood, 0.34, 9);
        }
        if (front < 224) for (let i = -23; i < 23; i++) {
          const q = { x: p.x + i * 29, y: p.y + dir * (front * 1.16 - 130 + Math.sin(i * 0.61 + t) * 6) };
          if (z.pass(q.x, q.y)) stroke([q, point(q, d, -4, 8), point(q, d, -3, 24)], [197, 219, 210], current * 0.61, i % 3 ? 4 : 0);
        }
      }
      for (let i = 0; i < (fort ? 105 : 159); i++) {
        const a = (i * 0.73 + t * (0.081 + (i % 3) * 0.021)) % 1;
        const u = Math.sin(3.77 * i) * r * (sunk ? 0.97 : 0.88) + (sunk ? 0 : 58 * (a - 0.5));
        const v = (i * 423 % 613 / 306.5 - 1) * (fort ? r : narrow);
        const q = fort ? point(p, d, u, v) : sunk ? { x: p.x + u, y: p.y + v } : { x: p.x + v, y: p.y + u };
        if (fort && u * u + v * v > r * r || !z.pass(q.x, q.y)) continue;
        stroke([q, point(q, d, 2, 11 + i % 7)], flood, (0.24 + current * 0.54) * high * Math.sin(a * Math.PI));
      }
    }
  }
}
