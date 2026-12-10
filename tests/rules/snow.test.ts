// 冬の地面の雪と、雪の上の足跡（設計書 §50）：冬の進みで深さが変わる・原因のある所で薄い・水と氷には積もらない・
// 足跡は雪の上にだけ残り、すぐに消える。
import { describe, expect, test } from 'vitest';
import { makeCalendar } from '../../src/game/time';
import { snowStep, snowDepth, driftAt, warmthAt, SNOW_STEPS } from '../../src/render/snow';
import { SnowPrints, type Walker } from '../../src/render/prints';
import { Ground } from '../../src/render/ground';
import { CHUNK } from '../../src/render/chunk';
import { G_GRASS, G_FOREST, G_ROAD, G_VILLAGE, G_WATER, G_FORD, G_BRIDGE, G_FIELD, G_ROCK, G_WASTE } from '../../src/world/world';
import { GRID_W, CELL } from '../../src/game/constants';
import { newGame } from '../helpers/game';

describe('雪の深さは冬の進みで変わる', () => {
  test('冬の外では雪がない', () => {
    const cal = makeCalendar([5, 5, 5, 5], 9);
    for (let day = 1; day <= 15; day++) expect(snowStep(cal, day)).toBe(0);
  });

  test('冬の入りと終わりは浅く、真ん中で深い（短い冬でも、長い冬でも）', () => {
    for (const w of [5, 12]) {
      const cal = makeCalendar([5, 5, 5, w], 9);
      const steps = Array.from({ length: w }, (_, i) => snowStep(cal, 16 + i));
      expect(steps.every((s) => s >= 1 && s <= SNOW_STEPS)).toBe(true);
      expect(Math.max(...steps)).toBe(SNOW_STEPS);
      expect(steps[0]).toBeLessThan(SNOW_STEPS);
      expect(steps.at(-1)).toBeLessThan(SNOW_STEPS);
      // 積もっていく間は減らず、溶けていく間は増えない。
      const top = steps.indexOf(SNOW_STEPS);
      for (let i = 1; i <= top; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]);
      for (let i = steps.lastIndexOf(SNOW_STEPS) + 1; i < w; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1]);
    }
  });
});

describe('雪の残り方', () => {
  /** 吹き溜まりのむらを一様に並べて、雪の積もった割合を数える。 */
  const cover = (g: number, level: number, warm = 0) => {
    let n = 0;
    for (let i = 0; i <= 100; i++) if (snowDepth(g, level, i / 100, warm) > 0) n++;
    return n / 101;
  };

  test('水・浅瀬・橋の下には積もらない（凍った川が雪原に紛れないように）', () => {
    for (const g of [G_WATER, G_FORD, G_BRIDGE]) expect(cover(g, 1)).toBe(0);
  });

  test('深いほど積もる所が広がる', () => {
    for (const g of [G_GRASS, G_ROAD, G_VILLAGE, G_ROCK]) {
      expect(cover(g, 0.25)).toBeLessThanOrEqual(cover(g, 0.5));
      expect(cover(g, 0.5)).toBeLessThanOrEqual(cover(g, 1));
    }
    expect(cover(G_GRASS, 1)).toBeGreaterThan(cover(G_GRASS, 0.25));
  });

  test('踏み固めた道と広場・岩場・灰の地は、野や畑の跡より薄い', () => {
    for (const level of [0.5, 0.75, 1]) {
      for (const thin of [G_ROAD, G_VILLAGE, G_ROCK, G_WASTE]) expect(cover(thin, level)).toBeLessThan(cover(G_GRASS, level));
      expect(cover(G_FIELD, level)).toBe(cover(G_GRASS, level));
    }
  });

  test('森の中は日陰で、野より残る', () => {
    for (const level of [0.25, 0.5, 0.75]) expect(cover(G_FOREST, level)).toBeGreaterThanOrEqual(cover(G_GRASS, level));
    expect(cover(G_FOREST, 0.25)).toBeGreaterThan(cover(G_GRASS, 0.25));
  });

  test('暖かい所のそばは溶ける', () => {
    expect(cover(G_GRASS, 1, 1)).toBeLessThan(cover(G_GRASS, 1, 0));
    const warm = [{ x: 100, y: 100, r: 20 }];
    expect(warmthAt(warm, 100, 100)).toBe(1);
    expect(warmthAt(warm, 110, 100)).toBeCloseTo(0.5);
    expect(warmthAt(warm, 130, 100)).toBe(0);
  });

  test('むらはシードで決まる', () => {
    expect(driftAt(123.5, 456.25, 7)).toBe(driftAt(123.5, 456.25, 7));
    expect(driftAt(123.5, 456.25, 7)).not.toBe(driftAt(123.5, 456.25, 8));
  });
});

describe('地面を焼く', () => {
  type Inner = { startBake(w: unknown, cx: number, cy: number): { img: ImageData; py: number }; bakeRows(job: unknown, end: number): boolean };
  const bake = (ground: Ground, world: unknown, cx: number, cy: number) => {
    const inner = ground as unknown as Inner, job = inner.startBake(world, cx, cy);
    inner.bakeRows(job, Infinity);
    return job.img.data;
  };

  test('冬は地面が雪の色になり、水のドットは冬でも雪にならない', () => {
    const g = newGame(), w = g.world;
    // 水のかかる塊を探す。
    let ck = -1;
    for (let k = 0; k < w.ground.length && ck < 0; k++) if (w.ground[k] === G_WATER) ck = k;
    const x = (ck % GRID_W) * CELL, y = Math.floor(ck / GRID_W) * CELL, cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const ground = new Ground(w);
    const before = bake(ground, w, cx, cy);
    ground.setSnow(SNOW_STEPS, []);
    const after = bake(ground, w, cx, cy);
    let snowy = 0, land = 0;
    for (let py = 0; py < CHUNK; py++)
      for (let px = 0; px < CHUNK; px++) {
        const i = (px + py * CHUNK) * 4, gx = Math.floor((cx * CHUNK + px) / CELL), gy = Math.floor((cy * CHUNK + py) / CELL);
        const cell = w.ground[gx + gy * GRID_W];
        // 境目はぎざぎざに揺れるので、まわりも同じ水のマスの真ん中だけを見る。
        const deep = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => w.ground[gx + dx + (gy + dy) * GRID_W] === G_WATER));
        if (deep) for (let c = 0; c < 3; c++) expect(after[i + c]).toBe(before[i + c]);
        if (cell === G_GRASS) { land++; if (after[i] > 140 && after[i + 2] > after[i + 1] - 4) snowy++; }
      }
    expect(land).toBeGreaterThan(0);
    expect(snowy / land).toBeGreaterThan(0.5);
  });

  test('雪の深さか暖かい所が変わった時だけ、塊を焼き直す', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world);
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    [...ground.warm(view)];
    const chunks = (ground as unknown as { chunks: Map<number, { stale?: boolean }> }).chunks;
    const stale = () => [...chunks.values()].filter((e) => e.stale).length;
    ground.setSnow(0, []);
    expect(stale()).toBe(0);
    ground.setSnow(2, [{ x: 1, y: 2, r: 3 }]);
    expect(stale()).toBe(chunks.size);
    for (const e of chunks.values()) e.stale = false;
    ground.setSnow(2, [{ x: 1, y: 2, r: 3 }]);
    expect(stale()).toBe(0);
    ground.setSnow(3, [{ x: 1, y: 2, r: 3 }]);
    expect(stale()).toBe(chunks.size);
  });

  test('深さが同じで暖かい所だけが変わった時は、その所にかかる塊だけを焼き直す', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world);
    const view = { x0: k.x - 600, y0: k.y - 400, x1: k.x + 600, y1: k.y + 400 };
    [...ground.warm(view)];
    const chunks = (ground as unknown as { chunks: Map<number, { stale?: boolean }>; cols: number });
    const spot = { x: k.x, y: k.y, r: 20 };
    ground.setSnow(2, []);
    for (const e of chunks.chunks.values()) e.stale = false;
    ground.setSnow(2, [spot]);
    const stale = [...chunks.chunks.entries()].filter(([, e]) => e.stale).map(([key]) => key);
    // 暖かい所の四角にかかる塊（一つから四つ）だけ。
    expect(stale.length).toBeGreaterThanOrEqual(1);
    expect(stale.length).toBeLessThanOrEqual(4);
    expect(stale.length).toBeLessThan(chunks.chunks.size);
  });
});

describe('雪の上の足跡', () => {
  type Inner = { prints: { x: number; y: number; t: number }[] };
  const walk = (pr: SnowPrints, w: Walker, to: number, snowAt: (x: number, y: number) => number, t0 = 0) => {
    for (let i = 0; w.x < to; i++) { w.x += 1; pr.update(t0 + i / 60, [w], snowAt); }
  };

  test('歩いた分だけ、左右交互に残る', () => {
    const pr = new SnowPrints(), w: Walker = { key: {}, x: 0, y: 0 };
    walk(pr, w, 45, () => 1);
    const ps = (pr as unknown as Inner).prints;
    expect(ps.length).toBe(9); // 初めのフレームで足を覚え、そこから 44 歩いて一歩 4.5 ずつ
    for (let i = 1; i < ps.length; i++) expect(Math.sign(ps[i].y)).toBe(-Math.sign(ps[i - 1].y));
  });

  test('一フレームに何歩も進んでも、歩いた分だけ残る', () => {
    const pr = new SnowPrints(), w: Walker = { key: {}, x: 0, y: 0 };
    pr.update(0, [w], () => 1);
    w.x = 27;
    pr.update(0.1, [w], () => 1);
    expect((pr as unknown as Inner).prints.length).toBe(6);
  });

  test('雪のない所と、遠くへ移った時には残さない', () => {
    const pr = new SnowPrints(), w: Walker = { key: {}, x: 0, y: 0 };
    walk(pr, w, 45, (x) => (x < 20 ? 0 : 1));
    const ps = (pr as unknown as Inner).prints;
    expect(ps.length).toBeGreaterThan(0);
    expect(ps.every((p) => p.x >= 20)).toBe(true);
    const n = ps.length;
    w.x += 200;
    pr.update(1, [w], () => 1);
    expect(ps.length).toBe(n);
  });

  test('すぐに薄れて消える', () => {
    const pr = new SnowPrints(), w: Walker = { key: {}, x: 0, y: 0 };
    walk(pr, w, 20, () => 1);
    expect((pr as unknown as Inner).prints.length).toBeGreaterThan(0);
    pr.update(10, [], () => 1);
    expect((pr as unknown as Inner).prints.length).toBe(0);
  });
});
