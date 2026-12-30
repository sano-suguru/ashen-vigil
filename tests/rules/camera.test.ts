// カメラの寄せ具合：騎士の背丈が画面の高さに占める割合で決める。
import { describe, expect, test } from 'vitest';
import { Camera, FRAME_STD, FRAME_MIN, FRAME_MAX, inView } from '../../src/render/camera';
import { focusApproach } from '../../src/render/approach';
import { SUN_DIR } from '../../src/render/sun';

/** 見る向きを 45° の r 倍だけ回した向きと、世界の軸・斜めの向き。どの向きでも計算が崩れないことを見る。 */
function turned(rots: number[]): number[] {
  const at = new Camera().aim();
  return rots.flatMap((r) => [at + (r * Math.PI) / 4, (r * Math.PI) / 4]);
}

/** 騎士（背丈 30）の頭と足の、画面での高さの差。 */
function knightOnScreen(cam: Camera): number {
  return cam.toScreen(cam.x, cam.y, 0).y - cam.toScreen(cam.x, cam.y, 30).y;
}

describe('寄せ具合', () => {
  test('標準では、騎士の背丈が画面の高さの約 10%', () => {
    const cam = new Camera();
    cam.fit(900);
    expect(FRAME_STD).toBe(0.098);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(0.098, 5);
  });

  test('ウィンドウの大きさが変わっても、騎士の見える割合は変わらない', () => {
    for (const h of [540, 900, 1300]) {
      const cam = new Camera();
      cam.fit(h);
      expect(knightOnScreen(cam) / h).toBeCloseTo(FRAME_STD, 5);
    }
  });

  test('ホイールで 7〜13% の間を寄せ・引きでき、その外へは出ない', () => {
    const cam = new Camera();
    cam.fit(900);
    for (let i = 0; i < 40; i++) cam.zoomBy(1, 900); // 引き切る
    expect(FRAME_MIN).toBe(0.07);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MIN, 5);
    for (let i = 0; i < 40; i++) cam.zoomBy(-1, 900); // 寄せ切る
    expect(FRAME_MAX).toBe(0.13);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MAX, 5);
  });

  test('寄せ・引きした割合は、ウィンドウの大きさを変えても保たれる', () => {
    const cam = new Camera();
    cam.fit(900);
    cam.zoomBy(-2, 900);
    const share = knightOnScreen(cam) / 900;
    expect(share).toBeGreaterThan(FRAME_STD);
    cam.fit(1300);
    expect(knightOnScreen(cam) / 1300).toBeCloseTo(share, 5);
  });
});

test('カメラは目当てに近づき切ると、目当てに合って止まる（止まった画面で、画面の位置でキャッシュした画像を描き直さない）', () => {
  const cam = new Camera();
  cam.x = 100; cam.y = 200;
  let n = 0;
  while ((cam.x !== 130.37 || cam.y !== 180.11) && n < 400) { cam.update(1 / 60, 130.37, 180.11); n++; }
  expect(cam.x).toBe(130.37);
  expect(cam.y).toBe(180.11);
  expect(n).toBeLessThan(150);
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
  test('画面に映る地面の点はどの向きでも inView に入り、斜めの時に囲む四角の隅は入らない', () => {
    const cam = new Camera();
    cam.w = 1600; cam.h = 900; cam.fit(900); cam.x = 3000; cam.y = 1500;
    for (const angle of turned([0, 1, 2, 5])) {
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
    for (const angle of turned([0, 3, 6])) {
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

test('回転・寄せ・足元の高さを変えても地面と人物と文字が同じピクセルに来る', () => {
  const cam = new Camera();
  cam.ground = (x, y) => (x + y) % 11;
  for (const angle of turned([0, 1, 3, 5, 7])) {
    cam.angle = angle;
    cam.jump(705.5 + angle, 911.3);
    for (const dpr of [1, 2]) {
      cam.w = 1280 * dpr;
      cam.h = 721 * dpr;
      cam.fit(cam.h);
      const [a, b, c, d, e, f] = cam.matrix();
      const x = 711, y = 902;
      expect(cam.toScreen(x, y, 3)).toEqual({
        x: a * x + c * y + e, y: b * x + d * y + f - (3 + cam.groundAt(x, y)) * cam.zoom,
      });
    }
  }
});

test('建築で敵を辿る時、寄せ具合を変えず、長い跡でも灯への初撃が建築欄の上にある', () => {
  const cam = new Camera();
  for (const [w, h, floor] of [[800,450,227], [960,540,303], [1920,1080,707]]) {
    cam.w = w; cam.h = h;
    for (const a of turned([0, 1, 2, 3, 4, 5, 6, 7])) for (const frame of [FRAME_MIN, FRAME_STD, FRAME_MAX]) {
      cam.frame = frame;
      cam.fit(h);
      const zoom = cam.zoom;
      cam.angle = a;
      const path = Array.from({length:46}, (_, i) => ({ x: 1728 + 7*i, y: 2467 - 8*i }));
      const last = path[path.length - 1];
      focusApproach(cam, { kind:'dog', path, damage:43, bout:1 }, w, h, floor);
      const p = cam.toScreen(last.x, last.y);
      expect(cam.zoom).toBe(zoom);
      expect(p.y).toBeLessThan(floor-10);
      expect(p.y).toBeGreaterThan(24*zoom);
      expect(p.x).toBeGreaterThan(w*0.15);
      expect(p.x).toBeLessThan(w*0.85);
    }
  }
});

test('弓を引く間に、マウスを止めた小鳥の上から照準を滑らせない', () => {
  for (const hz of [10, 30, 60, 144]) {
    const cam = new Camera();
    cam.w=1000; cam.h=600; cam.fit(600); cam.jump(2100,1200);
    const screen = () => cam.toScreen(2268,1200,28);
    const p = screen();
    for (let i=0; i<hz; i++) cam.follow(1/hz,2100,1200,cam.toWorld(p.x,p.y),true);
    expect(screen()).toEqual(p);
    for (let i=0; i<hz; i++) cam.follow(1/hz,2100,1200,cam.toWorld(p.x,p.y),false);
    expect(screen().x).toBeLessThan(p.x-20);
    cam.jump(1700,1000);
    for (let i=0; i<hz; i++) cam.follow(1/hz,2100,1200,cam.toWorld(p.x,p.y),true);
    expect(Math.hypot(cam.x-2100,cam.y-1200)).toBeLessThanOrEqual(34);
  }
});
