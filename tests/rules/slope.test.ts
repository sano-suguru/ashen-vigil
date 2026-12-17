// 集落と建物は平らな所を少し好む（設計書 §17「平らな所を少し好む」）。
import { afterEach, describe, expect, test, vi } from 'vitest';
import { findSpot } from '../../src/game/village';
import { rampLift, CLIFF_RISE, CLIFF_RAMP } from '../../src/world/cliffs';
import { RING_RADII } from '../../src/game/constants';
import { lotOf } from '../../src/game/buildings';
import { newGame } from '../helpers/game';

describe('平らな所を少し好む（§17）', () => {
  const g = newGame();
  const w = g.world, s = g.home;
  afterEach(() => { vi.restoreAllMocks(); });

  /** 足場の四隅と真ん中の、見た目の高さの差。 */
  const rise = (lift: (x: number, y: number) => number, x: number, y: number, ww: number, d: number) => {
    const hs = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => lift(x + (i * ww) / 2, y + (j * d) / 2));
    return Math.max(...hs) - Math.min(...hs);
  };
  /** x0 を真ん中にした、南北に走る一本の坂（等高線をまたぐ帯）。 */
  const ramp = (x0: number) => (x: number) => CLIFF_RISE * Math.min(1, Math.max(0, 0.5 + (x - x0) / (2 * CLIFF_RAMP)));

  test('家は、いちばん好む所が坂にかかれば、輪の中の平らな所へずれる', () => {
    // 型は一つに決めて比べる（大きい型ほど、平らな所まで遠くずれる）。
    const lot = lotOf('house', 4);
    const flat = findSpot(g, s, 'house', false, lot)!;
    const f = ramp(flat.x);
    vi.spyOn(w.cliffs, 'lift').mockImplementation(f);
    const at = findSpot(g, s, 'house', false, lot);
    expect(at, '坂があっても置ける').not.toBeNull();
    expect(rise(f, flat.x, flat.y, lot.w, lot.d), '平らな時の一番は坂の上').toBeGreaterThan(10);
    expect(rise(f, at!.x, at!.y, lot.w, lot.d), '坂の時の一番は平ら').toBeLessThan(1);
  });

  test('どこも同じ傾きなら、坂のない時と同じ所に建てる（避けるのではなく、好むだけ）', () => {
    const flat = findSpot(g, s, 'storehouse')!;
    vi.spyOn(w.cliffs, 'lift').mockImplementation((x: number) => x * 0.3);
    expect(findSpot(g, s, 'storehouse')).toEqual(flat);
  });

  test('畑と墓地は坂を気にしない（坂の草の段は、耕すうちにできた景色）', () => {
    const farm = findSpot(g, s, 'farm')!, grave = findSpot(g, s, 'graveplot')!;
    vi.spyOn(w.cliffs, 'lift').mockImplementation(ramp(farm.x));
    expect(findSpot(g, s, 'farm')).toEqual(farm);
    vi.spyOn(w.cliffs, 'lift').mockImplementation(ramp(grave.x));
    expect(findSpot(g, s, 'graveplot')).toEqual(grave);
  });

  test('崖を置く前に測る坂は、崖から離れた所の見た目の高さと同じ', () => {
    const levels = w.terrain.cliffLevels, cliffs = w.props.filter((p) => p.kind === 'cliff');
    let near = 0;
    for (let y = 300; y < 6000 && near < 200; y += 37)
      for (let x = 300; x < 9000 && near < 200; x += 41) {
        if (cliffs.some((p) => Math.abs(p.x - x) < 200 && Math.abs(p.y - y) < 200)) continue;
        // 盛り土の丘（処刑場の丘）は、集落の置き場を選んだ後に足すので、坂を測る時にはない。見た目の高さから引いて比べる。
        const a = rampLift(w.terrain, levels, x, y), b = w.cliffs.lift(x, y) - w.cliffs.moundAt(x, y);
        if (a > 0.5 && a < CLIFF_RISE * levels.length - 0.5) near++;
        // 違うのは崖の張り出し（CLIFF_JUT）で等高線がずれる分だけ。
        expect(Math.abs(a - b), `(${x}, ${y})`).toBeLessThan(2);
      }
    expect(near, '坂の上の点を見た').toBeGreaterThan(20);
  });

  test('集落の坂の重さは、真ん中が坂にかかると重く、平らなら 0', () => {
    const levels = w.terrain.cliffLevels;
    expect(w.slopeCost(s.x, s.y) >= 0).toBe(true);
    // 等高線の上の点を探し、そこを真ん中にした集落と、等高線から輪の半径ほど離した集落を比べる。
    let on: { x: number; y: number } | null = null;
    for (let y = 400; y < 6000 && !on; y += 23)
      for (let x = 400; x < 9000 && !on; x += 23) { const h = rampLift(w.terrain, levels, x, y); if (Math.abs(h - CLIFF_RISE / 2) < 1) on = { x, y }; }
    expect(on, '等高線がある').not.toBeNull();
    expect(w.slopeCost(on!.x, on!.y), '真ん中が坂').toBeGreaterThanOrEqual(1);
    // 平らな所（輪の中に等高線がない）は 0。
    let flat: { x: number; y: number } | null = null;
    for (let y = 400; y < 6000 && !flat; y += 97)
      for (let x = 400; x < 9000 && !flat; x += 97) {
        let lo = Infinity, hi = -Infinity;
        for (let a = 0; a < 16; a++) for (const r of [0, RING_RADII[0] / 2, RING_RADII[0]]) { const h = rampLift(w.terrain, levels, x + Math.cos(a) * r, y + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (hi - lo < 1e-6) flat = { x, y };
      }
    expect(flat, '平らな所がある').not.toBeNull();
    expect(w.slopeCost(flat!.x, flat!.y)).toBeLessThan(0.05);
  });
});
