// 世界づくりを速くするための置き換えが、元の求め方と寸分違わない値を返すこと（違えば、同じシードで世界が変わる）。
// hypot は Math.hypot と、selectKth は並べた配列と、biomeShare は円の中の点を一つずつ数えた数と、edt2dBox は世界全体の距離変換と比べる。
import { describe, expect, test } from 'vitest';
import { Heap } from '../../src/core/heap';
import { hypot, hypotFinite, segDist } from '../../src/core/math';
import { Rng, valueNoise } from '../../src/core/rng';
import { selectKth, TCELL, TW, TH } from '../../src/world/terrain';
import { CELL, GRID_W, GRID_H, WORLD_W, WORLD_H } from '../../src/game/constants';
import { edt2d, edt2dBox, lakeInlets, smoothRiver, WaterField } from '../../src/world/water';
import { propRoadTest } from '../../src/world/world';
import { newGame } from '../helpers/game';

describe('二つの値の hypot', () => {
  test('端の値（0・-0・無限・NaN・とても小さい値・とても大きい値・同じ値）で Math.hypot と同じ', () => {
    const vals = [0, -0, 1, -1, 3, 4, 0.1, 1e-200, 1e-320, 5e-324, 1e308, -1e308, Infinity, -Infinity, NaN];
    for (const a of vals) for (const b of vals) {
      const ref = Math.hypot(a, b);
      expect(Object.is(hypot(a, b), ref), `${a}, ${b}`).toBe(true);
      if (Number.isFinite(a) && Number.isFinite(b)) expect(hypotFinite(a, b)).toBe(ref);
    }
  });

  test('いろいろな大きさの値で Math.hypot と同じ', () => {
    const rng = new Rng(11);
    for (let i = 0; i < 200000; i++) {
      const a = (rng.next() - 0.5) * 10 ** rng.range(-4, 8), b = i % 7 === 0 ? -a : (rng.next() - 0.5) * 10 ** rng.range(-4, 8);
      if (!Object.is(hypot(a, b), Math.hypot(a, b))) expect([a, b, hypot(a, b)]).toEqual([a, b, Math.hypot(a, b)]);
    }
  });
});

describe('k 番目の値を選ぶ', () => {
  test('並べ替えた配列の k 番目と同じ（同じ値が多い時・並んだ時も）', () => {
    const rng = new Rng(5);
    for (const make of [() => rng.next(), () => Math.floor(rng.next() * 4), () => 1]) {
      const src = Float64Array.from({ length: 2001 }, make);
      const sorted = Float64Array.from(src).sort();
      for (const k of [0, 1, 500, 1000, 1999, 2000]) expect(selectKth(Float64Array.from(src), k)).toBe(sorted[k]);
      const asc = Float64Array.from(sorted);
      expect(selectKth(asc, 777)).toBe(sorted[777]);
    }
  });
});

describe('円の中の土地の種類', () => {
  test('行ごとの数の表から数えても、円の中の点を一つずつ数えた時と同じ種類と割合', () => {
    const t = newGame().world.terrain;
    // 元の求め方：TCELL おきに円の中の点を取り、落ちたマスの種類を数える。
    const slow = (x: number, y: number, r: number) => {
      const cnt = [0, 0, 0, 0, 0, 0];
      for (let dy = -r; dy <= r; dy += TCELL)
        for (let dx = -r; dx <= r; dx += TCELL) {
          if (dx * dx + dy * dy > r * r) continue;
          const tx = Math.floor((x + dx) / TCELL), ty = Math.floor((y + dy) / TCELL);
          if (tx < 0 || ty < 0 || tx >= TW || ty >= TH) continue;
          cnt[t.cb[tx + ty * TW]]++;
        }
      let best = 0, all = 0;
      for (let i = 0; i < 6; i++) all += cnt[i];
      for (let i = 1; i < 6; i++) if (cnt[i] > cnt[best]) best = i;
      return { biome: best, share: all ? cnt[best] / all : 0 };
    };
    const rng = new Rng(3);
    for (let i = 0; i < 3000; i++) {
      // 世界の外にはみ出す円と、マスの境目にちょうど乗る中心も混ぜる。
      const x = i % 5 === 0 ? Math.round(rng.range(-300, TW * TCELL + 300) / TCELL) * TCELL : rng.range(-300, TW * TCELL + 300);
      const y = i % 5 === 0 ? Math.round(rng.range(-300, TH * TCELL + 300) / TCELL) * TCELL : rng.range(-300, TH * TCELL + 300);
      const r = [10, 16, 200, 330, 700][i % 5];
      expect(t.biomeShare(x, y, r), `${x}, ${y}, ${r}`).toEqual(slow(x, y, r));
    }
  });
});

describe('四角の中だけの距離変換', () => {
  test('縦横の端・同距離・水のない列を含め、全ての水のマスから測った最短の二乗距離と一致する', () => {
    const rng = new Rng(41);
    for (const [w, h] of [[1, 1], [1, 9], [13, 1], [12, 7]]) {
      for (const rate of [0, 0.1, 0.5, 1]) {
        const f = Float64Array.from({ length: w * h }, () => rng.chance(rate) ? 0 : 1e9);
        const water = Array.from(f.keys()).filter((i) => !f[i]);
        const expected = f.map((d, i) => Math.min(d, ...water.map((j) =>
          (i % w - j % w) ** 2 + (Math.floor(i / w) - Math.floor(j / w)) ** 2)));
        edt2d(f, w, h);
        expect(f).toEqual(expected);
      }
    }
  });

  test('水が横に続く列では、両隣と同じ距離でも自分の列の水が一番近い', () => {
    const f = new Float64Array(21).fill(1e9);
    f.fill(0, 8, 13);
    edt2d(f, 7, 3);
    expect(Array.from(f)).toEqual([
      2, 1, 1, 1, 1, 1, 2,
      1, 0, 0, 0, 0, 0, 1,
      2, 1, 1, 1, 1, 1, 2,
    ]);
  });

  test('四角の外に 0 がなく、四角の中の値が外の値より遠くない時、世界全体で変換した四角の中の値と同じ', () => {
    const W = 120, H = 80, x0 = 20, y0 = 10, x1 = 90, y1 = 60;
    const rng = new Rng(9);
    const f = new Float64Array(W * H).fill(1e9);
    // 0 は四角の一つ内側の輪より内にだけ置く（湖と、それを囲む余白の形）。
    for (let i = 0; i < 40; i++) f[Math.floor(rng.range(x0 + 1, x1)) + Math.floor(rng.range(y0 + 1, y1)) * W] = 0;
    const whole = Float64Array.from(f), box = Float64Array.from(f);
    edt2d(whole, W, H);
    edt2dBox(box, W, x0, y0, x1, y1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) expect(box[x + y * W]).toBe(whole[x + y * W]);
  });
});

test('離れた湖も岸が近い湖も、世界全体で求めた岸からの距離と一致する', () => {
  // 左端の二つは岸の余白が重なる。右下の湖は世界の角にかかる。
  const comp = new Int32Array(TW * TH).fill(-1);
  const lakes = [[0, 10], [9, 10], [TW - 7, TH - 7], [100, 100]].map(([tx, ty], i) => {
    for (let y = ty; y < ty + 7; y++) comp.fill(i, y * TW + tx, y * TW + tx + 7);
    return { x: (tx + 3.5) * TCELL, y: (ty + 3.5) * TCELL, r: 50, level: 1, comp: i, seed: i };
  });
  const water = new WaterField();
  // 最後の窪みは中心の高さだけなら全て水面より上。隣の低い土地に近い縁だけが水になる。
  const h = Float32Array.from(comp, (c) => c === 3 ? 1.1 : 0);
  water.build([], lakes, h, comp);
  for (let i = 0; i < lakes.length; i++) expect(water.lake.includes(i)).toBe(true);
  // 描き直す範囲は、端や近い湖も含めて最後の湖の番号から求めた範囲に一致する。
  const width = GRID_W, bounds = lakes.map(() => ({ x0: width, y0: GRID_H, x1: -1, y1: -1 }));
  for (let k = 0; k < water.lake.length; k++) {
    const b = bounds[water.lake[k]];
    if (!b) continue;
    const x = k % width, y = Math.floor(k / width);
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  expect(water.lakeBounds).toEqual(bounds);
  const outside = Float64Array.from(water.lake, (i) => i >= 0 ? 0 : 1e9);
  const inside = Float64Array.from(water.lake, (i) => i < 0 ? 0 : 1e9);
  edt2d(outside, GRID_W, GRID_H);
  edt2d(inside, GRID_W, GRID_H);
  const cell = CELL, height = GRID_H;
  for (let k = 0; k < water.lake.length; k++) {
    const d = water.lake[k] >= 0 ? -(Math.sqrt(inside[k]) - 0.5) * cell : (Math.sqrt(outside[k]) - 0.5) * cell;
    const expected = Math.fround(Math.min(64, d));
    if (water.lakeEdge[k] !== expected) expect(water.lakeEdge[k], String(k)).toBe(expected);
    // 湖の外では最も近い湖の番号も全候補から選んだ結果と一致する。同じ距離なら上、次に左。
    if (d <= 0 || d >= 64) continue;
    const x = k % width, y = Math.floor(k / width), radius = Math.ceil(d / cell) + 1;
    let best = Infinity, lake = -1;
    for (let yy = Math.max(0, y - radius); yy <= Math.min(height - 1, y + radius); yy++)
      for (let xx = Math.max(0, x - radius); xx <= Math.min(width - 1, x + radius); xx++) {
        const id = water.lake[xx + yy * width], dist = (xx - x) ** 2 + (yy - y) ** 2;
        if (id >= 0 && dist < best) { best = dist; lake = id; }
      }
    expect(water.nearLake((x + 0.5) * cell, (y + 0.5) * cell), String(k)).toBe(lake);
  }
});

test('湖ごとに水面より低いマスと外からの流れを集め、水量が同じ入り口はマスの番号順にする', () => {
  // 窪みの番号と湖の並びは異なる。窪み 3 は湖にならず、7 から 2 にも水が流れる。
  const comp = Int32Array.of(-1, 2, 2, 7, 7, 3, -1, -1, 7, -1);
  const rec = Int32Array.of(1, 2, -2, 2, 3, 4, 4, 1, 4, -1);
  const acc = Float32Array.of(2, 9, 20, 4, 3, 1, 2, 2, 1, 0);
  const h = Float32Array.of(5, 2, 1, 2, 3, 1, 4, 3, 1, 5);
  const lake = (comp: number, level: number) => ({ comp, level, x: 0, y: 0, r: 60, seed: 1 });
  const lakes = [lake(7, 3), lake(2, 2)];
  const result = lakeInlets(acc, rec, new Int32Array(h.length).fill(-1), h, comp, lakes);
  expect(result.map((il) => [...il.water])).toEqual([[3, 8], [2]]);
  expect(result.map((il) => il.entries)).toEqual([[6, 5], [3, 0, 7]]);
});

test('湖を作り直すと、浅瀬は今の湖の底の高さで決まり、前の浅瀬は残らない', () => {
  const water = new WaterField();
  const comp = new Int32Array(TW * TH).fill(-1);
  for (let y = 0; y < 8; y++) comp.fill(0, y * TW, y * TW + 8);
  const h = new Float32Array(TW * TH);
  const lake = { x: 4 * TCELL, y: 4 * TCELL, r: 50, level: 0.003, comp: 0, seed: 42 };
  water.build([], [lake], h, comp);
  // 湖の端で、ずらした位置と浅さをマスごとに求める。湖の底はどこでも高さ 0。
  const noise = valueNoise;
  let shallow = 0;
  for (let gy = 0; gy * CELL < 10 * TCELL; gy++) {
    for (let gx = 0; gx * CELL < 10 * TCELL; gx++) {
      const x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL, k = gy * GRID_W + gx;
      const wx = x + (noise(x / 37, y / 37, lake.seed + 2) - 0.5) * 3 * TCELL;
      const wy = y + (noise(x / 37, y / 37, lake.seed + 3) - 0.5) * 3 * TCELL;
      const level = (noise(x / 40, y / 40, lake.seed) - 0.5) * 0.008 + (noise(x / 13, y / 13, lake.seed + 1) - 0.5) * 0.003;
      const inside = wx < 8 * TCELL && wy < 8 * TCELL && level < lake.level;
      const d = lake.level + (noise(x / 31, y / 31, lake.seed + 7) - 0.5) * 0.004;
      const expected = inside ? Math.fround(Math.min(1, Math.max(0, (0.004 - d) / 0.002 + 0.5))) : 0;
      if (water.lake[k] !== (inside ? 0 : -1)) expect(water.lake[k], String(k)).toBe(inside ? 0 : -1);
      if (water.shoal[k] !== expected) expect(water.shoal[k], String(k)).toBe(expected);
      if (expected > 0 && expected < 1) shallow++;
    }
  }
  expect(shallow).toBeGreaterThan(0);
  water.build([], [{ ...lake, level: 1 }], h, comp);
  expect(water.lakeBounds).toHaveLength(1);
  expect(water.lake.includes(0)).toBe(true);
  expect(water.shoal.every((v) => v === 0)).toBe(true);
});

test('水面の上下と岸の近くで、高さのむらを常に足した時と同じ湖になる', () => {
  const water = new WaterField(), h = new Float32Array(TW * TH);
  const comp = new Int32Array(h.length).fill(-1);
  const lake = { x: 18 * TCELL, y: 4 * TCELL, r: 50, level: 0.5, comp: 0, seed: 42 };
  // 高さの違う平らな帯を並べる。位置をずらしても同じ高さにとどまる、帯の真ん中を調べる。
  const offsets = [-0.0061, -0.0059, 0, 0.0059, 0.0061, 0];
  for (let y = 0; y < 8; y++) {
    comp.fill(0, y * TW, y * TW + offsets.length * 6);
    offsets.forEach((v, i) => h.fill(lake.level + v, y * TW + 6 * i, y * TW + 6 * (i + 1)));
  }
  water.build([], [lake], h, comp);
  for (let i = 0; i < offsets.length; i++) {
    const floor = h[6 * i + 3];
    for (let gy = 5; gy < 11; gy++) {
      const gx = (6 * i + 3) * TCELL / CELL, x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL;
      const level = floor + (valueNoise(x / 40, y / 40, lake.seed) - 0.5) * 0.008 + (valueNoise(x / 13, y / 13, lake.seed + 1) - 0.5) * 0.003;
      expect(water.lake[gx + gy * GRID_W]).toBe(level < lake.level ? 0 : -1);
    }
  }
});

test('川と道筋の探索では優先度が同じ子なら左を選び、親と同じなら入れ替えない', () => {
  const heap = new Heap();
  for (const [tail, order] of [[2, [0, 1, 2, 3]], [1, [0, 3, 2, 1]]] as const) {
    [0, 1, 1, tail].forEach((pri, i) => heap.push(i, pri));
    for (const i of order) {
      expect(heap.pop()).toBe(i);
      expect(heap.topPri).toBe([0, 1, 1, tail][i]);
    }
  }
});

test('探索の候補を取り出す時、右の子が軽ければ右へ下り、左しかない段でも順を保つ', () => {
  const heap = new Heap();
  const priorities = [0, 3, 1, 4, 5, 2];
  priorities.forEach((p, i) => heap.push(i, p));
  for (const i of [0, 2, 5, 1, 3, 4]) {
    expect(heap.pop()).toBe(i);
    expect(heap.topPri).toBe(priorities[i]);
  }
  expect(heap.size).toBe(0);
});

test('川の角を落とすたびに別の配列を作る場合と、等間隔に取り直した点と距離が一致する', () => {
  const rng = new Rng(23);
  const points = [{ x: 10, y: -60 }, { x: 10, y: -60 }, { x: 46, y: -60 }];
  for (let i = 0; i < 60; i++) points.push({ x: rng.range(0, 240), y: rng.range(0, 240) });
  for (const n of [1, 2, 3, 4, points.length]) for (const rounds of [2, 3] as const) {
    const line = points.slice(0, n);
    let p = line;
    for (let t = 0; t < rounds && p.length >= 3; t++) {
      const q = [p[0]];
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        q.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        q.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      p = [...q, p[p.length - 1]];
    }
    const expected = [{ ...p[0], s: 0 }];
    let length = 0, next = 12;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], d = Math.hypot(b.x - a.x, b.y - a.y);
      while (d > 0 && length + d >= next) {
        const t = (next - length) / d;
        expected.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: next });
        next += 12;
      }
      length += d;
    }
    const end = p[p.length - 1], last = expected[expected.length - 1];
    if (Math.hypot(end.x - last.x, end.y - last.y) > 12 * 0.3) expected.push({ ...end, s: length });
    expect(smoothRiver(line, rounds)).toEqual(expected);
  }
});

test('物と道との近さは、始点が周囲のマスにある区間を一つずつ調べた時と一致する', () => {
  // マスの境を通る道、同じ点が続く道、端からはみ出す道、隣のマスより遠くまで延びる区間。
  const roads = [
    [{ x: 127, y: 128 }, { x: 128, y: 128 }, { x: 128, y: 128 }, { x: 152, y: 110 }],
    [{ x: 10, y: 512 }, { x: 460, y: 512 }],
    [{ x: -6, y: 9 }, { x: 4, y: 14 }],
    [{ x: WORLD_W + 1, y: WORLD_H }, { x: WORLD_W - 12, y: WORLD_H - 20 }],
  ];
  const onRoad = propRoadTest(roads);
  const bin = (v: number, size: number) => Math.min(Math.ceil(size / 128) - 1, Math.max(0, Math.floor(v / 128)));
  for (const x of [-6, 0, 64, 94, 112, 127, 128, 152, 255.9, 256, 400, WORLD_W]) {
    for (const y of [-1, 0, 94, 110, 127, 128, 144, 161.9, 162, 512, WORLD_H + 1]) {
      for (const m of [9, 12, 14, 16, 34] as const) {
        const near = roads.some((road) => road.some((a, i) => {
          const b = road[i + 1];
          return b && Math.abs(bin(a.x, WORLD_W) - Math.floor(x / 128)) <= 1 &&
            Math.abs(bin(a.y, WORLD_H) - Math.floor(y / 128)) <= 1 &&
            segDist(x, y, a.x, a.y, b.x, b.y) < m;
        }));
        expect(onRoad(x, y, m), [x, y, m].join(',')).toBe(near);
      }
    }
  }
});
