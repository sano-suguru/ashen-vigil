// 冬の地面の雪と、雪の上の足跡（設計書 §50）：冬の進みで深さが変わる・原因のある所で薄い・水と氷には積もらない・
// 足跡は雪の上にだけ残り、すぐに消える。
import { describe, expect, test, vi } from 'vitest';
import { buildModel, snowCover } from '../../src/art/models';
import { MAT, matOf } from '../../src/render/voxel';
import { makeCalendar } from '../../src/game/time';
import { snowStep, snowDepth, driftAt, warmthAt, shadeAt, scorchMelt, SNOW_STEPS } from '../../src/render/snow';
import { shadeMask, hasShadeMask, clearShadeMasks, bakedFor, getBaked, beginBakeFrame, setSnow as setObjectSnow, snowState, restoreSnow } from '../../src/render/stack';
import { BUILDING_SCALE } from '../../src/game/constants';
import { SnowPrints, RUSH_SEC, type Walker, type Feet } from '../../src/render/prints';
import { Ground, bakedGroundAt, MicroShape, microAt, SNOW_FADE_MS, SNOW_FADE_QUICK_MS } from '../../src/render/ground';
import { CHUNK } from '../../src/render/chunk';
import { G_GRASS, G_FOREST, G_ROAD, G_VILLAGE, G_WATER, G_FORD, G_BRIDGE, G_FIELD, G_ROCK, G_WASTE, REGROW_DAYS } from '../../src/world/world';
import { GRID_W, CELL } from '../../src/game/constants';
import { newGame } from '../helpers/game';
import { Misses } from '../helpers/misses';

// 十万を超える点を見るループで使う、import した関数（ローカル変数にコピーする）。
const microAt_ = microAt;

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

  test('建物の陰は日と反対の側に落ち、陰の中は暖かい家のそばでも雪が残る', () => {
    // キャッシュはモジュールに持つので、このテストの中だけで使う。
    clearShadeMasks();
    // 日と反対（東・北）へ、高さ 1 あたり 1 単位伸びる陰。
    const m = shadeMask('house', 0, 0, BUILDING_SCALE, 0.8, -0.6);
    const shade = [{ x: 0, y: 0, m }];
    // 陰の重心は建物の中心から陰の向きにずれ、建物の先の陰の側には陰があり、日なたの側にはない。
    let sx = 0, sy = 0, sk = 0;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const v = m.k[x + y * m.w]; sx += (x + m.x0) * v; sy += (y + m.y0) * v; sk += v; }
    expect(sx / sk).toBeGreaterThan(5);
    expect(sy / sk).toBeLessThan(-4);
    expect(shadeAt(shade, 40, -35)).toBeGreaterThan(0.5);
    expect(shadeAt(shade, -40, 60)).toBe(0);
    expect(shadeAt(shade, 500, 500)).toBe(0);
    // 同じ形と向きなら、キャッシュを返す（地面は形が同じかで焼き直しを決める）。
    expect(shadeMask('house', 0, 0, BUILDING_SCALE, 0.8, -0.6)).toBe(m);
    // キャッシュがあるかは、作る前に分かる（冬の前に一つずつ作っておく。向きは刻みに丸めて同じ形とみる）。
    expect(hasShadeMask('house', 0, 0.001, BUILDING_SCALE, 0.8, -0.6)).toBe(true);
    expect(hasShadeMask('house', 0, 0, BUILDING_SCALE, 0.8, -0.61)).toBe(false);
    clearShadeMasks();
    const depth = (warm: number, sh: number) => snowDepth(G_VILLAGE, 0.75, 0.5, warm, sh);
    expect(depth(0.6, 0)).toBe(0);
    expect(depth(0.6, 1)).toBeGreaterThan(0);
    expect(depth(0, 1)).toBeGreaterThan(depth(0, 0));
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
    // 水と草地がどちらもかかるチャンクを探す（水のチャンクが森の中にあると、雪の積もる草地がない）。
    // 重いループなので、import した値をローカル変数にコピーする（AGENTS.md）。
    const per = CHUNK / CELL, seen = new Set<number>(), W = GRID_W, WATER = G_WATER, GRASS = G_GRASS, gr = w.ground;
    let cx = -1, cy = -1;
    for (let k = 0; k < gr.length && cx < 0; k++) {
      if (gr[k] !== WATER) continue;
      const ccx = Math.floor((k % W) / per), ccy = Math.floor(Math.floor(k / W) / per), key = ccx + ccy * 4096;
      if (seen.has(key)) continue;
      seen.add(key);
      let grass = 0;
      for (let gy = ccy * per; gy < (ccy + 1) * per; gy++) for (let gx = ccx * per; gx < (ccx + 1) * per; gx++) if (gr[gx + gy * W] === GRASS) grass++;
      if (grass > per * per * 0.1) { cx = ccx; cy = ccy; }
    }
    expect(cx).toBeGreaterThanOrEqual(0);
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
    // 焼く時の外で引いた地面の種類（足跡が見る）は、ぎざぎざの境目でも焼いた地面と同じ：水と引いたドットは、冬でも色が変わらない。
    let water = 0;
    for (let py = 0; py < CHUNK; py++)
      for (let px = 0; px < CHUNK; px++) {
        if (bakedGroundAt(w, cx * CHUNK + px, cy * CHUNK + py) !== G_WATER) continue;
        water++;
        const i = (px + py * CHUNK) * 4;
        for (let c = 0; c < 3; c++) expect(after[i + c]).toBe(before[i + c]);
      }
    expect(water).toBeGreaterThan(0);
  });

  test('焼く時の外で引いた草の房と小石（足跡が見る）は、焼く時と同じ', () => {
    const seed = 4242, x0 = CHUNK * 3, ms = new MicroShape(seed, x0);
    // 点ごとに expect を呼ばず、違う点を集めて一度に確かめる（十万を超える点を見るので、expect の一回ごとの重さが効く）。
    const diff = new Misses();
    let shaped = 0;
    for (let g = 0; g < 32; g++) {
      for (let y = 500; y < 560; y++) {
        ms.row(y);
        for (let px = 0; px < 80; px++) {
          const a = ms.at(g, px, y), b = microAt_(seed, g, x0 + px, y);
          if (!Object.is(b, a)) diff.add(`房 ${g} (${x0 + px},${y})：${b}（焼く時は ${a}）`);
          if (a !== 1) shaped++;
        }
      }
    }
    diff.expectNone('焼く時と違う点');
    expect(shaped).toBeGreaterThan(0);
  });

  test('焦げ跡は、焦げの残るうちは雪がなく、草が戻るにつれて雪がかぶる', () => {
    const g = newGame(), w = g.world;
    // 草のマスが続く所を探して、真ん中に焦げ跡を置く。
    let at = -1;
    for (let k = GRID_W * 4; k < w.ground.length - GRID_W * 4 && at < 0; k++)
      if ([-3, 0, 3].every((dy) => [-3, 0, 3].every((dx) => w.ground[k + dx + dy * GRID_W] === G_GRASS))) at = k;
    expect(at).toBeGreaterThanOrEqual(0);
    const x = (at % GRID_W) * CELL + CELL / 2, y = Math.floor(at / GRID_W) * CELL + CELL / 2;
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), had = w.scorches;
    const snowyIn = (age: number) => {
      w.scorches = [{ x, y, r: 20, age }];
      const ground = new Ground(w);
      ground.setSnow(SNOW_STEPS, []);
      const d = bake(ground, w, cx, cy);
      let n = 0, all = 0;
      for (let py = -10; py <= 10; py++)
        for (let px = -10; px <= 10; px++) {
          const qx = Math.floor(x) + px - cx * CHUNK, qy = Math.floor(y) + py - cy * CHUNK;
          if (qx < 0 || qy < 0 || qx >= CHUNK || qy >= CHUNK) continue;
          const i = (qx + qy * CHUNK) * 4;
          all++;
          if (d[i] > 140 && d[i + 2] > d[i + 1] - 4) n++;
        }
      return n / all;
    };
    try {
      expect(snowyIn(0)).toBe(0);
      expect(snowyIn(REGROW_DAYS * 0.5)).toBeGreaterThan(0);
      expect(snowyIn(REGROW_DAYS * 0.95)).toBeGreaterThan(snowyIn(REGROW_DAYS * 0.5));
      expect(snowyIn(REGROW_DAYS * 0.95)).toBeGreaterThan(0.4);
      // 浄めた集落の跡（焦げを描かず、草が戻るのを待つ所）は、焼いたばかりでも雪を溶かさない。
      expect(scorchMelt({ age: 0, regrow: true })).toBe(0);
      expect(scorchMelt({ age: 0 })).toBe(1);
    } finally {
      w.scorches = had;
    }
  });

  test('雪の深さか暖かい所が変わった時だけ、チャンクを焼き直す', () => {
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

  test('深さが同じで暖かい所だけが変わった時は、その所にかかるチャンクだけを焼き直す', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world);
    const view = { x0: k.x - 600, y0: k.y - 400, x1: k.x + 600, y1: k.y + 400 };
    [...ground.warm(view)];
    const chunks = (ground as unknown as { chunks: Map<number, { stale?: boolean }>; cols: number });
    const spot = { x: k.x, y: k.y, r: 20 };
    ground.setSnow(2, []);
    for (const e of chunks.chunks.values()) e.stale = false;
    ground.setSnow(2, [spot]);
    const stale = [...chunks.chunks.entries()].filter(([, e]) => e.stale).map(([key]) => key);
    // 暖かい所の四角にかかるチャンク（一つから四つ）だけ。
    expect(stale.length).toBeGreaterThanOrEqual(1);
    expect(stale.length).toBeLessThanOrEqual(4);
    expect(stale.length).toBeLessThan(chunks.chunks.size);
    // 建物の陰が増えた時も同じ。
    for (const e of chunks.chunks.values()) e.stale = false;
    ground.setSnow(2, [spot], [{ x: k.x, y: k.y, m: shadeMask('house', 0, 0, BUILDING_SCALE, 0.8, -0.6) }]);
    const shaded = [...chunks.chunks.values()].filter((e) => e.stale).length;
    expect(shaded).toBeGreaterThanOrEqual(1);
    expect(shaded).toBeLessThanOrEqual(4);
  });
});

describe('雪の段の替わり目', () => {
  type Pic = { c: unknown; n?: unknown; stale?: boolean };
  type Inner = { chunks: Map<number, Pic>; swap: { from: number; fade: number } | null; cols: number };
  const M = [1, 0, 0, 1, 0, 0];
  /** 時刻を読むたびに 1ms 進む時計：焼き直しに使う時間が、実時間によらず 1 フレームに数行ぶんになる。 */
  const steppingClock = () => { let t = 1000; return vi.spyOn(performance, 'now').mockImplementation(() => t++); };
  /** 見えているチャンクのキー。 */
  const keysIn = (ground: Ground, v: { x0: number; y0: number; x1: number; y1: number }) => {
    const out: number[] = [];
    for (let cy = Math.floor(v.y0 / CHUNK); cy <= Math.floor(v.y1 / CHUNK); cy++)
      for (let cx = Math.floor(v.x0 / CHUNK); cx <= Math.floor(v.x1 / CHUNK); cx++) out.push(cx + cy * ground.cols);
    return out;
  };
  const setup = () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world), inner = ground as unknown as Inner;
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    ground.setSnow(1, []);
    [...ground.warm(view)];
    return { ground, inner, view, keys: keysIn(ground, view) };
  };

  test('初めて焼く地面は、その日の雪のテクスチャをそのまま描く', () => {
    const { ground, inner } = setup();
    expect(inner.swap).toBeNull();
    expect(ground.snowShown).toBe(1);
  });

  test('見えているチャンクの新しいテクスチャが揃うまで前のテクスチャを描き、揃ったら全体を同時に溶かして替える', () => {
    const { ground, inner, view, keys } = setup();
    const old = new Map(keys.map((key) => [key, inner.chunks.get(key)!.c]));
    ground.setSnow(3, []);
    expect(ground.snowShown).toBe(1);
    const clock = steppingClock();
    try {
      let frames = 0;
      // 焼き直す間は、焼き終えたチャンクも前のテクスチャのまま。
      while (keys.some((key) => inner.chunks.get(key)!.stale) && frames < 5000) {
        ground.draw(M, view, 0);
        frames++;
        expect(keys.every((key) => inner.chunks.get(key)!.c === old.get(key))).toBe(true);
        expect(inner.swap!.fade).toBeNaN();
      }
      expect(frames).toBeGreaterThan(1);
      expect(keys.every((key) => inner.chunks.get(key)!.n)).toBe(true);
      // 揃った次のフレームで溶かし始める。溶かす間も地面のテクスチャは前のテクスチャで、新しいテクスチャを重ねる。
      ground.draw(M, view, 100);
      expect(inner.swap!.fade).toBe(100);
      ground.draw(M, view, 100 + SNOW_FADE_MS / 2);
      expect(keys.every((key) => inner.chunks.get(key)!.c === old.get(key))).toBe(true);
      expect(ground.snowShown).toBe(1);
      const next = new Map(keys.map((key) => [key, inner.chunks.get(key)!.n]));
      // 溶かし終えたら、どのチャンクも同じフレームで新しいテクスチャに替わる。
      ground.draw(M, view, 100 + SNOW_FADE_MS);
      expect(inner.swap).toBeNull();
      expect(ground.snowShown).toBe(3);
      expect(keys.every((key) => inner.chunks.get(key)!.c === next.get(key) && !inner.chunks.get(key)!.n)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('焼くべきチャンクがなくなったフレームで、延ばした焼く時間を戻す', () => {
    const { ground, inner, view } = setup();
    const hurried = inner as unknown as { hurry: boolean };
    // 見えている所と、そのまわりの輪のチャンク。
    const ring: number[] = [];
    const cx0 = Math.floor(view.x0 / CHUNK) - 1, cx1 = Math.floor(view.x1 / CHUNK) + 1;
    const cy0 = Math.floor(view.y0 / CHUNK) - 1, cy1 = Math.floor(view.y1 / CHUNK) + 1;
    for (let cy = Math.max(0, cy0); cy <= Math.min(ground.rows - 1, cy1); cy++)
      for (let cx = Math.max(0, cx0); cx <= Math.min(ground.cols - 1, cx1); cx++) ring.push(cx + cy * ground.cols);
    const done = () => ring.every((key) => { const e = inner.chunks.get(key); return !!e && !e.stale; });
    ground.setSnow(3, []);
    // チャンクを焼き終えるたびに、そのフレームの時間を使い切る（最後のチャンクを焼き終えた所で時間が切れる）。
    let t = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => t++);
    const baker = inner as unknown as { finishBake: (job: unknown) => unknown };
    const real = baker.finishBake.bind(ground);
    const finish = vi.spyOn(baker, 'finishBake').mockImplementation((job) => { t += 100; return real(job); });
    try {
      let frames = 0, hurried0 = false;
      while (!done() && frames < 5000) {
        ground.draw(M, view, 0);
        frames++;
        hurried0 ||= hurried.hurry;
      }
      expect(hurried0).toBe(true);
      expect(done()).toBe(true);
      expect(hurried.hurry).toBe(false);
    } finally {
      finish.mockRestore();
      clock.mockRestore();
    }
  });

  test('溶かしている途中でまた替わったら、溶かしている先のテクスチャまで替えてから次の段を待つ', () => {
    const { ground, inner, view, keys } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 5000) { ground.draw(M, view, 0); frames++; }
      const next = new Map(keys.map((key) => [key, inner.chunks.get(key)!.n]));
      ground.setSnow(4, []);
      expect(inner.swap!.from).toBe(3);
      expect(inner.swap!.fade).toBeNaN();
      expect(keys.every((key) => inner.chunks.get(key)!.c === next.get(key) && inner.chunks.get(key)!.stale)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('新しいテクスチャが揃う前にまた替わったら、前のテクスチャのまま次の段のテクスチャが揃うのを待つ', () => {
    const { ground, inner, view, keys } = setup();
    const old = new Map(keys.map((key) => [key, inner.chunks.get(key)!.c]));
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      for (let i = 0; i < 20; i++) ground.draw(M, view, 0);
      ground.setSnow(4, []);
      expect(inner.swap!.from).toBe(1);
      expect(ground.snowShown).toBe(1);
      expect(keys.every((key) => inner.chunks.get(key)!.c === old.get(key) && inner.chunks.get(key)!.stale)).toBe(true);
      let frames = 0;
      while (inner.swap && frames < 5000) { ground.draw(M, view, frames * 100); frames++; }
      expect(ground.snowShown).toBe(4);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('雪の段の替わり目（見えてくるチャンク・世界の変化・早送り）', () => {
  type Pic = { c: unknown; n?: unknown; stale?: boolean };
  type Inner = { chunks: Map<number, Pic>; swap: { from: number; fade: number } | null; cols: number };
  const M = [1, 0, 0, 1, 0, 0];
  const steppingClock = () => { let t = 1000; return vi.spyOn(performance, 'now').mockImplementation(() => t++); };
  const setup = () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world), inner = ground as unknown as Inner;
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    ground.setSnow(1, []);
    [...ground.warm(view)];
    return { g, ground, inner, view };
  };

  test('替わり目に初めて見えてきたチャンクは、前の段のテクスチャで焼き、新しいテクスチャが揃うのを一緒に待つ', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      // 見る所を、まだ焼いていない所まで広げる。
      const wide = { x0: view.x0, y0: view.y0, x1: view.x1 + 3 * CHUNK, y1: view.y1 };
      const had = new Set(inner.chunks.keys());
      ground.draw(M, wide, 0);
      const fresh = [...inner.chunks.keys()].filter((key) => !had.has(key));
      expect(fresh.length).toBeGreaterThan(0);
      // 前の段のテクスチャなので、新しい段のテクスチャを待つ。
      expect(fresh.every((key) => inner.chunks.get(key)!.stale)).toBe(true);
      let frames = 0;
      while (inner.swap && frames < 20000) { ground.draw(M, wide, frames * 50); frames++; }
      expect(inner.swap).toBeNull();
      expect(ground.snowShown).toBe(3);
    } finally {
      clock.mockRestore();
    }
  });

  test('替わり目を待つ間に地面が変わったチャンクは、前の段のテクスチャもすぐ描き直す', () => {
    const { g, ground, inner, view } = setup();
    ground.setSnow(3, []);
    const k = g.body, key = Math.floor(k.x / CHUNK) + Math.floor(k.y / CHUNK) * inner.cols;
    const old = inner.chunks.get(key)!.c;
    const clock = steppingClock();
    try {
      g.world.groundDirty.push({ x0: k.x - 5, y0: k.y - 5, x1: k.x + 5, y1: k.y + 5 });
      let frames = 0;
      while (inner.chunks.get(key)!.c === old && frames < 5000) { ground.draw(M, view, 0); frames++; }
      // 前の段のテクスチャが描き直され、まだ替わり目を待っている。
      expect(inner.chunks.get(key)!.c).not.toBe(old);
      expect(inner.swap!.fade).toBeNaN();
      expect(ground.snowShown).toBe(1);
    } finally {
      clock.mockRestore();
    }
  });

  test('替わり目に、まわりのまだないチャンクを、焼き直しを待つチャンクより先に焼く', () => {
    const { g, ground, inner, view } = setup();
    // まわりの輪まで焼いてから、輪のチャンクを一つ捨てる。
    const ring = { x0: view.x0 - CHUNK, y0: view.y0 - CHUNK, x1: view.x1 + CHUNK, y1: view.y1 + CHUNK };
    [...ground.warm(ring)];
    const k = g.body, cx = Math.floor(ring.x1 / CHUNK), cy = Math.floor(k.y / CHUNK), key = cx + cy * inner.cols;
    inner.chunks.delete(key);
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (!inner.chunks.has(key) && frames < 20000) { ground.draw(M, view, 0); frames++; }
      // まだないチャンクを焼いた時、輪の焼き直しを待つチャンクが残っている。
      const ringStale = [...inner.chunks.entries()].filter(([kk, e]) => e.stale && kk !== key).length;
      expect(ringStale).toBeGreaterThan(0);
    } finally {
      clock.mockRestore();
    }
  });

  test('溶かしている間に地面が変わったチャンクも、新しい段のテクスチャへ替わる', () => {
    const { g, ground, inner, view } = setup();
    ground.setSnow(3, []);
    const k = g.body, key = Math.floor(k.x / CHUNK) + Math.floor(k.y / CHUNK) * inner.cols;
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      g.world.groundDirty.push({ x0: k.x - 5, y0: k.y - 5, x1: k.x + 5, y1: k.y + 5 });
      ground.draw(M, view, 0);
      expect(inner.chunks.get(key)!.stale).toBe(true);
      frames = 0;
      while (inner.chunks.get(key)!.stale !== false && frames < 20000) { ground.draw(M, view, 0); frames++; }
      ground.draw(M, view, 0);
      ground.draw(M, view, SNOW_FADE_MS);
      expect(inner.swap).toBeNull();
      expect(inner.chunks.get(key)!.stale).toBeFalsy();
      expect(inner.chunks.get(key)!.n).toBeUndefined();
      // 替わり目を終えた後の焼き直しはない（前の段のまま残っていない）。
      const baked = ground.baked;
      ground.draw(M, view, SNOW_FADE_MS + 10);
      expect(ground.baked).toBeLessThanOrEqual(baked + 1);
    } finally {
      clock.mockRestore();
    }
  });

  test('溶かす間に見えてきたチャンクも、前の段のテクスチャで焼いて一緒に溶かす', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      const had = new Set(inner.chunks.keys());
      const wide = { x0: view.x0, y0: view.y0, x1: view.x1 + 3 * CHUNK, y1: view.y1 };
      ground.draw(M, wide, 10);
      const fresh = [...inner.chunks.keys()].filter((key) => !had.has(key));
      expect(fresh.length).toBeGreaterThan(0);
      // 新しい段の雪でいきなり描かず、前の段のテクスチャで新しいテクスチャを待つ。
      expect(fresh.every((key) => inner.chunks.get(key)!.stale)).toBe(true);
      frames = 0;
      while (inner.swap && frames < 20000) { ground.draw(M, wide, SNOW_FADE_MS); frames++; }
      expect(fresh.every((key) => !inner.chunks.get(key)!.stale && !inner.chunks.get(key)!.n)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('溶かし終えた時に、前の段の雪で焼きかけのチャンクは捨てる', () => {
    const { g, ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      const x = inner as unknown as { job: { old: boolean } | null; startBake: (w: unknown, cx: number, cy: number, old: boolean) => { old: boolean } };
      const cx = Math.floor(view.x1 / CHUNK) + 5, cy = Math.floor(g.body.y / CHUNK);
      x.job = x.startBake(g.world, cx, cy, true);
      ground.draw(M, view, SNOW_FADE_MS);
      expect(inner.swap).toBeNull();
      expect(x.job?.old ?? false).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  test('溶かす途中でまた替わったら、新しいテクスチャのなかったチャンクは前の段のテクスチャも焼き直す', () => {
    const { g, ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      const k = g.body, key = Math.floor(k.x / CHUNK) + Math.floor(k.y / CHUNK) * inner.cols;
      const e = inner.chunks.get(key)! as Pic & { redo?: boolean };
      e.stale = true; e.n = undefined;
      ground.setSnow(4, []);
      expect(inner.swap!.from).toBe(3);
      expect(e.redo).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('溶かし終える時に見えているチャンクが焼き直しを待っていれば、焼けるまで終えない', () => {
    const { g, ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      const k = g.body, key = Math.floor(k.x / CHUNK) + Math.floor(k.y / CHUNK) * inner.cols;
      inner.chunks.get(key)!.stale = true;
      inner.chunks.get(key)!.n = undefined;
      ground.draw(M, view, SNOW_FADE_MS);
      expect(inner.swap).not.toBeNull();
      frames = 0;
      while (inner.swap && frames < 20000) { ground.draw(M, view, SNOW_FADE_MS); frames++; }
      expect(inner.chunks.get(key)!.stale).toBeFalsy();
    } finally {
      clock.mockRestore();
    }
  });

  test('新しいテクスチャが揃う前にまた替わったら、焼いてあった新しいテクスチャは捨てる', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (![...inner.chunks.values()].some((e) => e.n) && frames < 5000) { ground.draw(M, view, 0); frames++; }
      expect(inner.swap!.fade).toBeNaN();
      ground.setSnow(4, []);
      expect([...inner.chunks.values()].some((e) => e.n)).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  test('キャッシュできる数より多くのチャンクが見えている時は、替わり目を待たない', () => {
    const { g, ground, inner } = setup();
    ground.setSnow(3, []);
    const k = g.body, wide = { x0: k.x - 6 * CHUNK, y0: k.y - 5 * CHUNK, x1: k.x + 6 * CHUNK, y1: k.y + 5 * CHUNK };
    const clock = steppingClock();
    try {
      const had = new Set(inner.chunks.keys());
      ground.draw(M, wide, 0);
      expect(inner.swap).toBeNull();
      // 前の段の雪で焼いてから焼き直すことはしない。
      const fresh = [...inner.chunks.keys()].filter((key) => !had.has(key));
      expect(fresh.length).toBeGreaterThan(0);
      expect(fresh.every((key) => !inner.chunks.get(key)!.stale)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('物は替わり目の間は前の段で、新しい段のテクスチャを地面と同じ濃さで重ねる', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, []);
    expect(ground.snowObjects).toBe(1);
    expect(ground.snowFade).toEqual({ to: 3, a: 0 });
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, 0); frames++; }
      ground.draw(M, view, SNOW_FADE_MS / 2);
      expect(ground.snowObjects).toBe(1);
      expect(ground.snowFade!.to).toBe(3);
      expect(ground.snowFade!.a).toBeCloseTo(0.5, 1);
      ground.draw(M, view, SNOW_FADE_MS);
      expect(ground.snowObjects).toBe(3);
      expect(ground.snowFade).toBeNull();
    } finally {
      clock.mockRestore();
    }
  });

  test('物の新しい段のテクスチャが揃うまで溶かし始めず、揃わなくても長くは待たない', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, []);
    const clock = steppingClock();
    try {
      let frames = 0;
      ground.objectsPending = true;
      while ([...inner.chunks.values()].some((e) => e.stale) && frames < 20000) { ground.draw(M, view, 0); frames++; }
      ground.draw(M, view, 100);
      expect(inner.swap!.fade).toBeNaN();
      ground.objectsPending = false;
      ground.draw(M, view, 200);
      expect(inner.swap!.fade).toBe(200);
      // 揃わないままでも、待つ長さには上限がある。
      ground.setSnow(4, []);
      ground.objectsPending = true;
      frames = 0;
      while ([...inner.chunks.values()].some((e) => e.stale) && frames < 20000) { ground.draw(M, view, 1000); frames++; }
      ground.draw(M, view, 1000);
      expect(inner.swap!.fade).toBeNaN();
      ground.draw(M, view, 1000 + 60_000);
      expect(inner.swap!.fade).toBe(61_000);
    } finally {
      clock.mockRestore();
    }
  });

  test('物の新しい段のテクスチャは、前の段のテクスチャと別に焼いてキャッシュし、崩れ落ちる途中の物には重ねない', () => {
    // 焼いたテクスチャの入れ物（ブラウザにしかない）を、このテストの間だけ用意する。
    const G = globalThis as unknown as { ImageData?: unknown };
    const had = G.ImageData;
    const st = snowState();
    G.ImageData ??= class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} };
    setObjectSnow(1);
    try {
      beginBakeFrame();
      const old = getBaked('house', 0, 0, 0, 1, 1);
      beginBakeFrame();
      const next = bakedFor('house', 0, 0, 0, 1, 1, 3);
      expect(next).toBeTruthy();
      expect(next).not.toBe(old);
      beginBakeFrame();
      expect(bakedFor('house', 0, 0, 0, 1, 1, 3)).toBe(next);
      // いまの段と同じなら、いまのテクスチャ。
      expect(bakedFor('house', 0, 0, 0, 1, 1, 1)).toBe(old);
      expect(bakedFor('house', 0, 0, 1.6, 1, 1, 3)).toBe(false);
      // 新しい段に替えると、前もって焼いたテクスチャをそのまま使う。
      setObjectSnow(3);
      expect(getBaked('house', 0, 0, 0, 1, 1)).toBe(next);
    } finally {
      restoreSnow(st);
      if (had === undefined) delete G.ImageData;
      else G.ImageData = had;
    }
  });

  test('時が流れる間も、見えているチャンクの新しいテクスチャが揃うまで前のテクスチャを描き、揃ったら同時に替える', () => {
    const { ground, inner, view } = setup();
    const keys = [...inner.chunks.keys()].filter((key) => {
      const cx = key % inner.cols, cy = Math.floor(key / inner.cols);
      return cx >= Math.floor(view.x0 / CHUNK) && cx <= Math.floor(view.x1 / CHUNK) && cy >= Math.floor(view.y0 / CHUNK) && cy <= Math.floor(view.y1 / CHUNK);
    });
    const old = new Map(keys.map((key) => [key, inner.chunks.get(key)!.c]));
    ground.setSnow(3, [], [], true);
    expect(inner.swap).not.toBeNull();
    const clock = steppingClock();
    try {
      let frames = 0, now = 0;
      // 焼けたチャンクから替えると、替わったチャンクと替わっていないチャンクの境目がまっすぐな線で見える。
      while (inner.swap && frames < 20000) {
        ground.draw(M, view, now);
        frames++;
        now += 16;
        const same = keys.filter((key) => inner.chunks.get(key)!.c === old.get(key)).length;
        expect(same === 0 || same === keys.length).toBe(true);
      }
      expect(inner.swap).toBeNull();
      expect(ground.snowShown).toBe(3);
      expect(keys.every((key) => inner.chunks.get(key)!.c !== old.get(key))).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('時が流れる間は、待つ間に見えている所の地面が変わり続けても、新しいテクスチャが揃って替わる', () => {
    const { g, ground, inner, view } = setup();
    const k = g.body;
    ground.setSnow(3, [], [], true);
    const clock = steppingClock();
    try {
      let frames = 0;
      while (inner.swap && frames < 20000) {
        // 早送りで建物が建つように、数フレームごとに見えている所のどこかが変わる。
        if (frames % 8 === 0) { const x = k.x + ((frames / 8) % 5 - 2) * 120; g.world.groundDirty.push({ x0: x, y0: k.y, x1: x + 10, y1: k.y + 10 }); }
        ground.draw(M, view, frames * 16);
        frames++;
      }
      expect(inner.swap).toBeNull();
      expect(ground.snowShown).toBe(3);
    } finally {
      clock.mockRestore();
    }
  });

  test('時が流れる間に、新しいテクスチャが揃う前にまた段が替わったら、待っている段に替え終えてから今の段へ進む', () => {
    const { ground, inner, view } = setup();
    ground.setSnow(3, [], [], true);
    const clock = steppingClock();
    try {
      let frames = 0, now = 0;
      while (![...inner.chunks.values()].some((e) => e.n) && frames < 5000) { ground.draw(M, view, now); frames++; }
      // 焼いた新しいテクスチャを捨てると、段が替わり続ける間はいつまでも揃わない。
      ground.setSnow(4, [], [], true);
      expect(inner.swap!.from).toBe(1);
      expect(ground.snowFade!.to).toBe(3);
      expect([...inner.chunks.values()].some((e) => e.n)).toBe(true);
      // 呼ぶ側は毎フレーム今の段を渡す。
      while (inner.swap && frames < 20000) { ground.setSnow(4, [], [], true); ground.draw(M, view, now); frames++; now += 16; }
      expect(ground.snowShown).toBe(3);
      ground.setSnow(4, [], [], true);
      expect(inner.swap!.from).toBe(3);
      expect(ground.snowFade!.to).toBe(4);
      // 溶かす長さは、ふだんより短い。
      while (inner.swap!.fade !== inner.swap!.fade && frames < 20000) { ground.draw(M, view, now); frames++; }
      const t0 = inner.swap!.fade;
      ground.draw(M, view, t0 + SNOW_FADE_QUICK_MS);
      expect(inner.swap).toBeNull();
      expect(ground.snowShown).toBe(4);
      expect(SNOW_FADE_QUICK_MS).toBeLessThan(SNOW_FADE_MS);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('雪の上の足跡', () => {
  type Inner = { prints: { x: number; y: number; t: number; feet: Feet; ux: number; uy: number; len: number; dots: number[] }[] };
  const prints = (pr: SnowPrints) => (pr as unknown as Inner).prints;
  /** 揺れのない乱数（歩幅・開き・向きを決まった値にする）。 */
  const even = () => 0.5;
  /** 一単位ずつ、pace（単位／秒）の速さで x の正の向きへ歩く。 */
  const walk = (pr: SnowPrints, w: Walker, to: number, snowAt: (x: number, y: number) => number = () => 1, pace = 30, jitter = even) => {
    for (let i = 0; w.x < to; i++) { w.x += 1; pr.update(i / pace, [w], snowAt, jitter); }
  };
  const boot = (): Walker => ({ key: {}, x: 0, y: 0, feet: 'boot' });

  test('歩いた分だけ、左右交互に残る', () => {
    const pr = new SnowPrints(), w = boot();
    walk(pr, w, 45);
    const ps = prints(pr);
    expect(ps.length).toBe(6); // 初めのフレームで足を記録し、そこから 44 歩いて一歩 7 ずつ
    for (let i = 1; i < ps.length; i++) expect(Math.sign(ps[i].y)).toBe(-Math.sign(ps[i - 1].y));
  });

  test('靴の跡は歩いた向きに沿い、つま先を外へ開く', () => {
    const pr = new SnowPrints(), w = boot();
    walk(pr, w, 45);
    for (const p of prints(pr)) {
      expect(p.ux).toBeGreaterThan(0.9);
      // 左の足（y が負）は左へ、右の足は右へ、つま先が開く。
      expect(Math.sign(p.uy)).toBe(Math.sign(p.y));
    }
  });

  test('一フレームに何歩も進んでも、歩いた分だけ残る', () => {
    const pr = new SnowPrints(), w = boot();
    pr.update(0, [w], () => 1, even);
    w.x = 27;
    pr.update(0.9, [w], () => 1, even);
    expect(prints(pr).length).toBe(3);
  });

  test('重い画面で一フレームにゲームを数回進めても、歩いた分だけ残る', () => {
    // ふだんのループは 1/60 秒刻みで、フレームを 0.05 秒で切るので、一フレームに 4 回（4/60 秒）まで進む。
    expect(RUSH_SEC).toBeGreaterThan(4 / 60);
    const pr = new SnowPrints(), w = boot();
    pr.update(0, [w], () => 1, even);
    w.x = 27;
    pr.update(0.9, [w], () => 1, even, 4 / 60);
    expect(prints(pr).length).toBe(3);
  });

  describe('休む間の早送りで一フレームにゲームを何秒も進めた時は、その間の道を一直線の跡で埋めない', () => {
    // 建物を回り込んで戻ってきても、描く側には前の所と今の所しか見えない。
    test('夕方まで早送りする間（一フレームに 1/30 秒を 360 回）', () => {
      const pr = new SnowPrints(), w = boot();
      pr.update(0, [w], () => 1, even);
      w.x = 27;
      pr.update(1 / 30, [w], () => 1, even, 360 / 30);
      expect(prints(pr).length).toBe(0);
      // 次に残す時は、早送りの後の所から歩き始める（早送りの前の所からつながない）。
      w.x = 41;
      pr.update(2 / 30, [w], () => 1, even, 1 / 60);
      expect(prints(pr).length).toBe(0);
      w.x = 50;
      pr.update(3 / 30, [w], () => 1, even, 1 / 60);
      expect(prints(pr).length).toBe(1);
      expect(prints(pr)[0].x).toBeGreaterThan(41);
    });

    test('夕方の間際に休み、三回で起きた時も（休む間の一回はふだんより長い）', () => {
      const pr = new SnowPrints(), w = boot();
      pr.update(0, [w], () => 1, even);
      w.x = 27;
      pr.update(1 / 60, [w], () => 1, even, 3 / 30);
      expect(prints(pr).length).toBe(0);
      expect(RUSH_SEC).toBeLessThan(3 / 30);
    });

    test('早送りの前に残した足跡も消す（歩いた者はとうに離れている）', () => {
      const pr = new SnowPrints(), w = boot();
      walk(pr, w, 45);
      expect(prints(pr).length).toBeGreaterThan(0);
      pr.update(2, [w], () => 1, even, 360 / 30);
      expect(prints(pr).length).toBe(0);
    });
  });

  test('走ると歩幅が広がる', () => {
    const slow = new SnowPrints(), fast = new SnowPrints();
    // 遅い方も消える前に数えられる長さだけ歩く。
    walk(slow, boot(), 60, () => 1, 30);
    walk(fast, boot(), 60, () => 1, 120);
    expect(prints(fast).length).toBeLessThan(prints(slow).length);
  });

  test('歩幅と開きは一歩ずつ少し揺れ、ミシン目のように並ばない', () => {
    const pr = new SnowPrints(), w = boot();
    walk(pr, w, 200, () => 1, 30, Math.random);
    const xs = prints(pr).map((p) => p.x), gaps = xs.slice(1).map((x, i) => +(x - xs[i]).toFixed(3));
    expect(new Set(gaps).size).toBeGreaterThan(3);
    for (const d of gaps) { expect(d).toBeGreaterThan(6); expect(d).toBeLessThan(8); }
  });

  test('歩く者で跡が変わる：兎は左右に分けず、屍者は前の一歩からつながる筋を残す', () => {
    const hop = new SnowPrints(), drag = new SnowPrints();
    walk(hop, { key: {}, x: 0, y: 0, feet: 'hop' }, 60);
    walk(drag, { key: {}, x: 0, y: 0, feet: 'drag' }, 60);
    expect(prints(hop).every((p) => p.y === 0)).toBe(true);
    expect(prints(hop).every((p) => p.feet === 'hop')).toBe(true);
    // 筋は同じ足の前の一歩まで届く（左右交互なので二歩ぶん）。
    // 最初の一歩の筋は、現れた所（初めのフレームの x = 1）まで届く。
    expect(prints(drag)[0].len).toBeCloseTo(prints(drag)[0].x - 1);
    for (const p of prints(drag).slice(1)) expect(p.len).toBeCloseTo(10);
  });

  test('引きずった筋は、現れた所より後ろへ伸びない（起き上がった・見え始めた・遠くへ移った直後）', () => {
    /** 筋の点のどれもが from より前にある。 */
    const ahead = (ps: ReturnType<typeof prints>, from: number) => {
      expect(ps.length).toBeGreaterThan(0);
      for (const p of ps) for (let i = 0; i < p.dots.length; i += 4) expect(p.dots[i]).toBeGreaterThanOrEqual(Math.floor(from));
    };
    // 現れた直後（初めのフレームの所は 1.5）。
    const first = new SnowPrints();
    walk(first, { key: {}, x: 0.5, y: 0, feet: 'drag' }, 30);
    ahead(prints(first), 1.5);
    // 現れてすぐ曲がった時（x = 6.5 まで東へ歩き、北へ曲がる）。
    const turn = new SnowPrints(), tw: Walker = { key: {}, x: 0.5, y: 0.5, feet: 'drag' };
    walk(turn, tw, 6.5);
    for (let i = 0; i < 10; i++) { tw.y -= 1; turn.update((7 + i) / 30, [tw], () => 1, even); }
    expect(prints(turn).length).toBeGreaterThan(0);
    // 筋はまっすぐ後ろへ引くので、歩いた道のりではなく、現れた所（1.5, 0.5）からのまっすぐな距離までにする（左右の開きの分だけ見逃す）。
    for (const p of prints(turn)) expect(p.len).toBeLessThanOrEqual(Math.hypot(p.x - 1.5, p.y - 0.5) + 2);
    // 離れた後に、現れた所へ戻ってきて通る時は、筋を短くしない（途切れない筋のまま）。
    const ret = new SnowPrints(), rw: Walker = { key: {}, x: 0.5, y: 0, feet: 'drag' };
    walk(ret, rw, 30);
    const r0 = prints(ret).length;
    for (let i = 0; i < 40; i++) { rw.x -= 1; ret.update((30 + i) / 30, [rw], () => 1, even); }
    const back2 = prints(ret).slice(r0 + 1);
    expect(back2.some((p) => Math.abs(p.x - 1.5) < 5)).toBe(true);
    for (const p of back2) expect(p.len).toBeCloseTo(10);
    // 遠くへ移った直後。
    const jump = new SnowPrints(), w: Walker = { key: {}, x: 0.5, y: 0, feet: 'drag' };
    let t = 0;
    const go = (pr: SnowPrints, to: number) => { while (w.x < to) { w.x += 1; t += 1 / 30; pr.update(t, [w], () => 1, even); } };
    go(jump, 20);
    w.x += 100;
    jump.update(t += 1 / 30, [w], () => 1, even);
    const n = prints(jump).length;
    go(jump, 150);
    ahead(prints(jump).slice(n), 120.5);
    // 見えない間（起き上がる前・門の内・画面の外）を挟んで、近くでまた見え始めた直後。
    const back = new SnowPrints();
    w.x = 0.5;
    go(back, 20);
    for (let i = 0; i < 5; i++) back.update(t += 1 / 30, [], () => 1, even);
    w.x += 4;
    back.update(t += 1 / 30, [w], () => 1, even);
    const m = prints(back).length, from = w.x;
    go(back, 60);
    ahead(prints(back).slice(m), from);
    // 足跡を残さない間（雪のない日・時の流れる間・景色だけを描く間）を挟んで、近くでまた残し始めた直後。
    const skip = new SnowPrints();
    w.x = 0.5;
    go(skip, 20);
    skip.skip();
    w.x += 4;
    skip.update(t += 1 / 30, [w], () => 1, even);
    const k = prints(skip).length, at = w.x;
    go(skip, 60);
    ahead(prints(skip).slice(k), at);
  });

  test('虫は細かい点を、人より狭い歩幅で左右二列に残す', () => {
    const bug = new SnowPrints(), man = new SnowPrints();
    walk(bug, { key: {}, x: 0, y: 0, feet: 'bug' }, 40);
    walk(man, boot(), 40);
    const ps = prints(bug);
    expect(ps.length).toBeGreaterThan(prints(man).length * 2);
    expect(ps.some((p) => p.y > 0) && ps.some((p) => p.y < 0)).toBe(true);
  });

  test('雪のない所と、遠くへ移った時には残さない', () => {
    const pr = new SnowPrints(), w = boot();
    walk(pr, w, 45, (x) => (x < 20 ? 0 : 1));
    const ps = prints(pr);
    expect(ps.length).toBeGreaterThan(0);
    // 跡の中心ではなく、描く点のどれもが雪のある所にある（形の端が雪のない所にはみ出さない）。
    for (const p of ps) for (let i = 0; i < p.dots.length; i += 4) expect(p.dots[i]).toBeGreaterThanOrEqual(20);
    // 引きずった筋の尾も、雪のない所で切れる。
    const drag = new SnowPrints();
    walk(drag, { key: {}, x: 0, y: 0, feet: 'drag' }, 45, (x) => (x < 20 ? 0 : 1));
    const ds = prints(drag);
    expect(ds.some((p) => p.x - p.len < 20)).toBe(true);
    for (const p of ds) for (let i = 0; i < p.dots.length; i += 4) expect(p.dots[i]).toBeGreaterThanOrEqual(20);
    const n = ps.length;
    w.x += 200;
    pr.update(2, [w], () => 1, even);
    expect(ps.length).toBe(n);
  });

  test('ごく薄い雪のまだらには残さない', () => {
    const pr = new SnowPrints();
    walk(pr, boot(), 60, () => 0.15);
    expect(prints(pr).length).toBe(0);
    walk(pr, boot(), 60, () => 0.5);
    expect(prints(pr).length).toBeGreaterThan(0);
  });

  test('すぐに薄れて消える', () => {
    const pr = new SnowPrints(), w = boot();
    walk(pr, w, 20);
    expect(prints(pr).length).toBeGreaterThan(0);
    pr.update(10, [], () => 1);
    expect(prints(pr).length).toBe(0);
  });
});

test('積雪後も石の小屋の板屋根を斜面として描ける', () => {
  const m = buildModel('house', 1);
  const before = m.vox.slice();
  snowCover(m, 42);
  let covered = 0;
  for (let i = 0; i < before.length; i++) {
    if (matOf(before[i]) !== MAT.shingle || before[i] === m.vox[i]) continue;
    expect(matOf(m.vox[i])).toBe(MAT.snowShingle);
    covered++;
  }
  expect(covered).toBeGreaterThan(0);
});
