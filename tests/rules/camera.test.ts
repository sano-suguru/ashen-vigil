// カメラの寄せ具合（設計書 §10）：騎士の背丈が画面の高さに占める割合で決める。
import { describe, expect, test } from 'vitest';
import { Camera, FRAME_STD, FRAME_MIN, FRAME_MAX, inView } from '../../src/render/camera';
import { SUN_DIR } from '../../src/render/sun';
import { LiftField } from '../../src/render/lift';
import { CLIFF_LIFT_MAX } from '../../src/world/cliffs';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame } from '../helpers/game';
import { liftedBox, shadeBox } from '../../src/render/ground';
import { CHUNK } from '../../src/render/chunk';
import { Misses } from '../helpers/misses';

/** 止まる向き（aim）と、回る途中に通る世界の軸・斜めの向き（rotIndex × 45°）。 */
function restAndTurning(rots: number[]): number[] {
  const cam = new Camera();
  return rots.flatMap((r) => { cam.rotIndex = r; return [cam.aim(), (r * Math.PI) / 4]; });
}

/** 騎士（背丈 30）の頭と足の、画面での高さの差。 */
function knightOnScreen(cam: Camera): number {
  return cam.toScreen(cam.x, cam.y, 0).y - cam.toScreen(cam.x, cam.y, 30).y;
}

describe('寄せ具合', () => {
  test('標準では、騎士の背丈が画面の高さの約 12%', () => {
    const cam = new Camera();
    cam.fit(900);
    expect(FRAME_STD).toBe(0.12);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(0.12, 5);
  });

  test('窓の大きさが変わっても、騎士の見える割合は変わらない', () => {
    for (const h of [540, 900, 1300]) {
      const cam = new Camera();
      cam.fit(h);
      expect(knightOnScreen(cam) / h).toBeCloseTo(FRAME_STD, 5);
    }
  });

  test('ホイールで 9〜15% の間を寄せ・引きでき、その外へは出ない', () => {
    const cam = new Camera();
    cam.fit(900);
    for (let i = 0; i < 40; i++) cam.zoomBy(1, 900); // 引き切る
    expect(FRAME_MIN).toBe(0.09);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MIN, 5);
    for (let i = 0; i < 40; i++) cam.zoomBy(-1, 900); // 寄せ切る
    expect(FRAME_MAX).toBe(0.15);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MAX, 5);
  });

  test('寄せ・引きした割合は、窓の大きさを変えても保たれる', () => {
    const cam = new Camera();
    cam.fit(900);
    cam.zoomBy(-2, 900);
    const share = knightOnScreen(cam) / 900;
    expect(share).toBeGreaterThan(FRAME_STD);
    cam.fit(1300);
    expect(knightOnScreen(cam) / 1300).toBeCloseTo(share, 5);
  });

  test('箱庭のぼかしは、標準より引いた時だけかかり、いちばん引くと最大', () => {
    const cam = new Camera();
    cam.fit(900);
    expect(cam.miniature()).toBe(0);
    cam.zoomBy(-3, 900); // 寄せる
    expect(cam.miniature()).toBe(0);
    for (let i = 0; i < 40; i++) cam.zoomBy(1, 900); // 引き切る
    expect(cam.miniature()).toBe(1);
    cam.frame = (FRAME_STD + FRAME_MIN) / 2;
    expect(cam.miniature()).toBeCloseTo(0.5, 5);
  });
});

describe('向き', () => {
  test('Q/E で回る 8 つの向きは、どれも世界の縦横の軸と斜め 45° の間（22.5° ずれ）にあり、始めの向きもその一つ', () => {
    const cam = new Camera();
    expect(cam.angle).toBeCloseTo(cam.aim(), 9);
    const seen = new Set<number>();
    for (let i = 0; i < 8; i++) {
      const a = cam.aim(), q = Math.PI / 4;
      const off = ((a % q) + q) % q;
      expect(off).toBeCloseTo(q / 2, 9);
      seen.add(Math.round((((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * 1000));
      cam.rotate(1);
    }
    expect(seen.size).toBe(8);
  });

  test('回り終えると angle は aim() に揃う（回り終えたかの見分けがこれに頼る）', () => {
    const cam = new Camera();
    cam.fit(900);
    cam.rotate(-1);
    for (let i = 0; i < 600 && cam.angle !== cam.aim(); i++) cam.update(1 / 60, 0, 0);
    expect(Math.abs(cam.angle - cam.aim())).toBeLessThan(1e-6);
  });
});

test('台に隠れる所は、地面の高さの上限で測り飛ばしても、たどって測った時と同じ（崖のそばでは隠れる）', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  // 描く時と同じく、足元は坂の段に切り下げた高さ（LiftField.stepped）。上限は段に切り下げる前の高さの上限のまま。
  cam.ground = (x, y) => lift.stepped(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  let n = 0, hid = 0;
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden || n >= 600) continue;
    for (const angle of restAndTurning([0, 3, 5])) {
      cam.angle = angle;
      for (const [dx, dy] of [[6, 0], [0, -7], [-5, 5], [40, 30]]) {
        const x = p.x + dx, y = p.y + dy;
        cam.groundMax = null;
        const slow = [cam.buried(x, y), cam.buryEdge(x, y, 0, 20)];
        cam.groundMax = (x0, y0, x1, y1) => lift.maxIn(x0, y0, x1, y1);
        expect([cam.buried(x, y), cam.buryEdge(x, y, 0, 20)]).toEqual(slow);
        if (slow[1]) hid++;
        n++;
      }
    }
  }
  expect(n).toBeGreaterThan(400);
  expect(hid).toBeGreaterThan(20);
});

test('足元より高い所（橋の床の上など）から測ると、台に隠れる高さはその分だけ減り、隠れる所の上の端は足元から測った時と同じ所に来る', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  cam.ground = (x, y) => lift.at(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  cam.groundMax = (x0, y0, x1, y1) => lift.maxIn(x0, y0, x1, y1);
  let n = 0;
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden || n >= 200) continue;
    for (const angle of restAndTurning([0, 3, 5])) {
      cam.angle = angle;
      for (const [dx, dy] of [[6, 0], [0, -7], [-5, 5]]) {
        const x = p.x + dx, y = p.y + dy, h = cam.buried(x, y);
        if (h < 8) continue;
        n++;
        // 6 だけ高い所から測ると、隠れる高さは 6 減る（隠す地面は同じなので、上の端は画面で同じ高さ）。
        expect(cam.buried(x, y, 6)).toBeCloseTo(h - 6, 0);
        const e0 = cam.buryEdge(x, y, 0, 0), e1 = cam.buryEdge(x, y, 6, 0);
        expect(e1).not.toBeNull();
        expect(e1![1]).toBeCloseTo(e0![1], 0);
      }
    }
  }
  expect(n).toBeGreaterThan(20);
});

test('画面に写る地面の点は、どれも見えている範囲（viewRect）の中にある（持ち上がった地面・低い地面・どの向きでも）', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  cam.w = 1600; cam.h = 900;
  cam.ground = (x, y) => lift.at(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  let n = 0, high = 0;
  // 点ごとに expect を呼ばず、外れた点を集めて一度に確かめる（何十万の点を見るので、expect の一回ごとの重さが効く）。
  const bad = new Misses();
  const cliffs = g.world.props.filter((p) => p.kind === 'cliff' && !p.hidden && p.x > 500 && p.y > 500 && p.x < WORLD_W - 500 && p.y < WORLD_H - 500);
  for (let k = 0; k < 24; k++) {
    const o = cliffs[Math.floor((k * cliffs.length) / 24)];
    for (const angle of restAndTurning([0, 1, 3, 6])) {
      cam.angle = angle;
      cam.x = o.x; cam.y = o.y; cam.gz = lift.at(o.x, o.y);
      const v = cam.viewRect(0);
      // 地面の点を広く取り、画面に写るものだけ確かめる。
      for (let dy = -700; dy <= 700; dy += 9)
        for (let dx = -700; dx <= 700; dx += 9) {
          const x = o.x + dx, y = o.y + dy, s = cam.toScreen(x, y);
          if (s.x < 0 || s.y < 0 || s.x > cam.w || s.y > cam.h) continue;
          n++;
          if (lift.at(x, y) > cam.gz + 10) high++;
          if (!(x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1)) bad.add(`(${x}, ${y}) 向き ${angle.toFixed(3)}`);
        }
    }
  }
  bad.expectNone('見えている範囲の外に写る地面の点');
  expect(n).toBeGreaterThan(100000);
  expect(high).toBeGreaterThan(1000);
});

test('カメラは目当てに近づき切ると、目当てに合って止まる（止まった画面で、画面の位置で覚えた絵を描き直さない）', () => {
  const cam = new Camera();
  cam.x = 100; cam.y = 200;
  let n = 0;
  while ((cam.x !== 130.37 || cam.y !== 180.11) && n < 400) { cam.update(1 / 60, 130.37, 180.11); n++; }
  expect(cam.x).toBe(130.37);
  expect(cam.y).toBe(180.11);
  expect(n).toBeLessThan(150);
});

test('崖の日の影を写す四角（liftedBox）は、影のある地面を持ち上げて写した所をすべて囲む（どの向きでも）', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  cam.w = 1600; cam.h = 900;
  cam.ground = (x, y) => lift.at(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  const cliffs = g.world.props.filter((p) => p.kind === 'cliff' && !p.hidden && p.x > 500 && p.y > 500 && p.x < WORLD_W - 500 && p.y < WORLD_H - 500);
  let n = 0, high = 0;
  // 点ごとに expect を呼ばず、外れた点を集めて一度に確かめる（何十万の点を見るので、expect の一回ごとの重さが効く）。
  const bad = new Misses();
  for (let k = 0; k < 12; k++) {
    const o = cliffs[Math.floor((k * cliffs.length) / 12)];
    // 崖のある塊の、影があるとみなす四角（塊の中の一部）。
    const cx = Math.floor(o.x / CHUNK), cy = Math.floor(o.y / CHUNK);
    const d = new Uint8ClampedArray(CHUNK * CHUNK * 4);
    const ax = 40 + k * 5, ay = 30 + k * 7, bx = ax + 120, by = ay + 90;
    for (let py = ay; py < by; py++) for (let px = ax; px < bx; px++) d[(px + py * CHUNK) * 4 + 3] = 200;
    const hb = shadeBox(d, cx * CHUNK, cy * CHUNK)!;
    expect(hb).toEqual([cx * CHUNK + ax, cy * CHUNK + ay, cx * CHUNK + bx, cy * CHUNK + by]);
    for (const angle of restAndTurning([0, 1, 3, 6])) {
      cam.angle = angle;
      cam.x = o.x; cam.y = o.y; cam.gz = lift.at(o.x, o.y);
      const rect: number[] = [];
      liftedBox(hb, cam.matrix(), lift, rect);
      const [rx, ry, rw, rh] = rect;
      for (let y = hb[1]; y <= hb[3]; y += 1.5)
        for (let x = hb[0]; x <= hb[2]; x += 1.5) {
          const s = cam.toScreen(x, y);
          n++;
          if (lift.at(x, y) > 10) high++;
          if (!(s.x >= rx && s.x <= rx + rw && s.y >= ry && s.y <= ry + rh)) bad.add(`(${x}, ${y}) 向き ${angle.toFixed(3)}`);
        }
    }
  }
  bad.expectNone('四角の外に写る、影のある地面の点');
  expect(n).toBeGreaterThan(20000);
  expect(high).toBeGreaterThan(1000);
  expect(shadeBox(new Uint8ClampedArray(CHUNK * CHUNK * 4), 0, 0)).toBeNull();
});

test('カメラを一度に跳ばすと、見ている地面の高さも跳んだ先に合い、続けて動かしても画面は上下に滑らない', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cliffs = g.world.props.filter((p) => p.kind === 'cliff' && !p.hidden);
  // 持ち上がった所と、平らな所。
  let hi: { x: number; y: number } | null = null;
  for (const c of cliffs) for (const [dx, dy] of [[0, -40], [0, 40], [-40, 0], [40, 0]]) if (!hi && lift.at(c.x + dx, c.y + dy) > 30) hi = { x: c.x + dx, y: c.y + dy };
  expect(hi).not.toBeNull();
  const lo = { x: 300, y: 300 };
  expect(lift.at(lo.x, lo.y)).toBeLessThan(1);
  const cam = new Camera();
  cam.fit(900);
  cam.ground = (x, y) => lift.at(x, y);
  cam.jump(hi!.x, hi!.y);
  expect(cam.gz).toBe(lift.at(hi!.x, hi!.y));
  cam.jump(lo.x, lo.y);
  expect(cam.gz).toBe(lift.at(lo.x, lo.y));
  const before = cam.toScreen(lo.x + 10, lo.y + 10);
  cam.update(1 / 60, lo.x, lo.y);
  const after = cam.toScreen(lo.x + 10, lo.y + 10);
  expect(Math.abs(after.y - before.y)).toBeLessThan(0.01);
});

test('画面の点から地面の点へ戻すと、そこに写っている地面の点になる（崖の壁の面・台の上・どの向きでも）', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  cam.w = 1600; cam.h = 900;
  cam.ground = (x, y) => lift.at(x, y);
  cam.groundMax = (x0, y0, x1, y1) => lift.maxIn(x0, y0, x1, y1);
  cam.liftMax = CLIFF_LIFT_MAX;
  const cliffs = g.world.props.filter((p) => p.kind === 'cliff' && !p.hidden && p.x > 500 && p.y > 500 && p.x < WORLD_W - 500 && p.y < WORLD_H - 500);
  let n = 0, wall = 0;
  // 点ごとに expect を呼ばず、外れた点を集めて一度に確かめる（何十万の点を見るので、expect の一回ごとの重さが効く）。
  const bad = new Misses();
  for (let k = 0; k < 12; k++) {
    const o = cliffs[Math.floor((k * cliffs.length) / 12)];
    for (const angle of restAndTurning([0, 2, 5])) {
      cam.angle = angle;
      cam.x = o.x; cam.y = o.y; cam.gz = lift.at(o.x, o.y);
      for (let dy = -60; dy <= 60; dy += 1.5)
        for (let dx = -60; dx <= 60; dx += 1.5) {
          const x = o.x + dx, y = o.y + dy;
          if (cam.buried(x, y) > 0.2) continue; // 手前の地面に隠れた点は写っていない
          const s = cam.toScreen(x, y), p = cam.toWorld(s.x, s.y);
          n++;
          if (Math.abs(lift.at(x + 1, y) - lift.at(x - 1, y)) + Math.abs(lift.at(x, y + 1) - lift.at(x, y - 1)) > 4) wall++;
          // 写る位置が同じ点（壁の面では、画面の 1 画素に写る地面の幅は狭い）。
          const b = cam.toScreen(p.x, p.y);
          const off = Math.hypot(b.x - s.x, b.y - s.y);
          if (!(off < 1.5)) bad.add(`(${x}, ${y}) 向き ${angle.toFixed(3)}：${off}`);
        }
    }
  }
  bad.expectNone('戻した点が違う所に写る地面の点');
  expect(n).toBeGreaterThan(50000);
  expect(wall).toBeGreaterThan(500);
});

test('既定の向きのカメラから見た太陽の向きは、カメラのずれによらず画面の左手前', () => {
  const cam = new Camera();
  // 画面の向き＝ワールドの向きをカメラの angle だけ回したもの（toScreen と同じ回し方）。
  const c = Math.cos(cam.angle), s = Math.sin(cam.angle);
  const sx = SUN_DIR[0] * c - SUN_DIR[1] * s, sy = SUN_DIR[0] * s + SUN_DIR[1] * c;
  const l = Math.hypot(0.75, 0.45);
  expect(sx).toBeCloseTo(-0.75 / l, 9);
  expect(sy).toBeCloseTo(0.45 / l, 9);
});

describe('見えている範囲', () => {
  test('画面に写る地面の点はどの向きでも inView に入り、斜めの時に囲む四角の隅は入らない', () => {
    const cam = new Camera();
    cam.w = 1600; cam.h = 900; cam.fit(900); cam.x = 3000; cam.y = 1500;
    for (const angle of restAndTurning([0, 1, 2, 5])) {
      cam.angle = angle;
      const v = cam.viewRect(0);
      for (let i = 0; i <= 10; i++)
        for (let j = 0; j <= 10; j++) {
          const p = cam.toWorld((cam.w * i) / 10, (cam.h * j) / 10);
          expect(inView(v, p.x, p.y, 0.01)).toBe(true);
        }
      const tilted = Math.abs(Math.sin(4 * angle)) > 0.1 || Math.abs(Math.sin(2 * angle)) > 0.1;
      if (tilted) expect([[v.x0, v.y0], [v.x1, v.y0], [v.x0, v.y1], [v.x1, v.y1]].some(([x, y]) => !inView(v, x + Math.sign(cam.x - x), y + Math.sign(cam.y - y)))).toBe(true);
    }
  });

  test('囲む軸の四角は、inView が入れる所の四隅をちょうど囲む（角度が軸に沿えば、画面の四隅に margin を足した四角）', () => {
    const cam = new Camera();
    cam.w = 1600; cam.h = 900; cam.fit(900); cam.x = 3000; cam.y = 1500;
    for (const angle of restAndTurning([0, 3, 6])) {
      cam.angle = angle;
      const v = cam.viewRect(50);
      const pts = [[v.hx, v.ry0], [-v.hx, v.ry0], [v.hx, v.ry1], [-v.hx, v.ry1]].map(([u, w]) => ({ x: v.cx + u * v.c + w * v.s, y: v.cy - u * v.s + w * v.c }));
      for (const p of pts) expect(inView(v, p.x * 0.999 + v.cx * 0.001, p.y * 0.999 + v.cy * 0.001)).toBe(true);
      expect(v.x0).toBeCloseTo(Math.min(...pts.map((p) => p.x)), 6);
      expect(v.x1).toBeCloseTo(Math.max(...pts.map((p) => p.x)), 6);
      expect(v.y0).toBeCloseTo(Math.min(...pts.map((p) => p.y)), 6);
      expect(v.y1).toBeCloseTo(Math.max(...pts.map((p) => p.y)), 6);
    }
    cam.angle = 0;
    const v = cam.viewRect(50), a = cam.toWorld(0, 0), b = cam.toWorld(cam.w, cam.h);
    expect([v.x0, v.y0, v.x1, v.y1].map((n) => Math.round(n))).toEqual([a.x - 50, a.y - 50, b.x + 50, b.y + 50].map((n) => Math.round(n)));
  });
});

test('坂を歩く間、画面の真ん中に写す高さは段ごとに跳ばず、なめらかな高さへ寄せる', () => {
  const slope = { lift: (_x: number, y: number) => y * 0.3 } as unknown as import('../../src/world/cliffs').CliffMap;
  const lift = new LiftField(slope, 2000, 2000);
  const cam = new Camera();
  cam.ground = (x, y) => lift.stepped(x, y);
  cam.focus = (x, y) => lift.at(x, y);
  cam.jump(500, 300);
  let jump = 0;
  for (let y = 300; y < 500; y += 0.5) {
    const before = cam.gz;
    cam.update(1 / 60, 500, y);
    jump = Math.max(jump, Math.abs(cam.gz - before));
  }
  // 一コマに 0.5 歩く間の、なめらかな高さの変わり（0.15）を大きく超えない。段の高さへ寄せると、段の縁で一段の高さに寄って跳ぶ。
  expect(jump).toBeLessThan(0.3);
});
