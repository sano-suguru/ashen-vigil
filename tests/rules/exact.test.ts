// 世界づくりを速くするための置き換えが、元の求め方と寸分違わない値を返すこと（違えば、同じシードで世界が変わる）。
// hypot は Math.hypot と、biomeShare は円の中の点を一つずつ数えた数と、edt2dBox は世界全体の距離変換と比べる。
import { describe, expect, test } from 'vitest';
import { hypot, hypotFinite } from '../../src/core/math';
import { Rng, valueNoise } from '../../src/core/rng';
import { TCELL, TW, TH } from '../../src/world/terrain';
import { CELL, GRID_W, GRID_H } from '../../src/game/constants';
import { Carver } from '../../src/world/gen/carve';
import { Zone } from '../../src/world/zone';
import { edt2d, edt2dBox, WaterField } from '../../src/world/water';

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
  const cell = CELL;
  for (let k = 0; k < water.lake.length; k++) {
    const d = water.lake[k] >= 0 ? -(Math.sqrt(inside[k]) - 0.5) * cell : (Math.sqrt(outside[k]) - 0.5) * cell;
    const expected = Math.fround(Math.min(64, d));
    if (water.lakeEdge[k] !== expected) expect(water.lakeEdge[k], String(k)).toBe(expected);
  }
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


test('道のすぐ外まで測った内側の距離は、全域で測った値とマスごとに一致する', () => {
  const c = new Carver(new Zone({id:'road', seed:47, name:'道', level:1}), new Rng(47)), unit=CELL;
  c.room(951,371,272,0.13,1.27);
  c.box(216,963,260,112,0.46,21);
  c.path({x:216,y:963},{x:951,y:371},36);
  c.open[0]=1;
  c.measure();
  const inside = Float64Array.from(c.open,x=>x?1e9:0), outside = Float64Array.from(c.open,x=>x?0:1e9);
  edt2d(inside, GRID_W, GRID_H);
  edt2d(outside, GRID_W, GRID_H);
  const diff = c.sd.findIndex((v,k)=>v!==Math.fround(unit*(c.open[k]?0.5-Math.sqrt(inside[k]):Math.sqrt(outside[k])-0.5)));
  expect(diff).toBe(-1);
});

test('湖を掘った直後に陸だけの区画へ変えても、前の浅瀬や岸が残らない', () => {
  const w=new WaterField(), h=new Float32Array(TW*TH), comp=new Int32Array(h.length).fill(-1);
  for (let y=0;y<6;y++) comp.fill(0,y*TW,y*TW+8);
  w.build([], [{x:51,y:42,r:55,level:0.004,comp:0,seed:8}], h, comp);
  expect(w.edge.some(d=>d<0)).toBe(true);
  w.build([], [], h, comp);
  const dry=Math.fround(Math.sqrt(1e9)*CELL);
  expect(w.lakeBounds).toEqual([]);
  expect(w.edge.every(d=>d===dry)).toBe(true);
  expect(w.lakeEdge.every(d=>d===64)).toBe(true);
  expect(w.dry.every(d=>d===1)).toBe(true);
  expect(w.lake.every(d=>d===-1)).toBe(true);
  expect(w.near.every(d=>d===0x7fffffff)).toBe(true);
  expect(w.shoal.every(d=>d===0)).toBe(true);
});

test('崖をならす五点の高さと稜線は、四隅も含めて毎回座標から引いたものと同じ', () => {
  const z = new Zone({ id:'test', seed:71, name:'崖', level:1 });
  const c = new Carver(z, new Rng(z.seed));
  c.room(40,70,97);
  c.room(GRID_W*CELL-88,GRID_H*CELL-96,174);
  c.box(1743,2100,2450,174,0.33);
  c.measure();
  const dx = [0,10,-10,0,0], dy = [0,0,0,10,-10], h = new Float32Array(TW*TH);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    let d = 0;
    for (let i = 0; i < 5; i++) d += c.at((x+0.5)*TCELL+dx[i], (y+0.5)*TCELL+dy[i]);
    h[y*TW+x] = 0.5 + Math.max(-120, Math.min(220, d/5-12)) / 900;
  }
  c.cliffs();
  expect(z.terrain.h.findIndex((v,k) => v !== h[k])).toBe(-1);
  const ridge = [];
  for (let y = 1; y < TH-2; y++) for (let x = 1; x < TW-2; x++) {
    const k = x+y*TW, a = h[k]-0.5;
    for (const [step,sx,sy] of [[1,TCELL,0],[TW,0,TCELL]]) {
      const b = h[k+step]-0.5;
      if ((a<0) === (b<0)) continue;
      ridge.push([(x+0.5)*TCELL + sx*(a/(a-b)), (y+0.5)*TCELL + sy*(a/(a-b))]);
    }
  }
  expect(z.props.map(p => [p.x,p.y])).toEqual(ridge);
});
