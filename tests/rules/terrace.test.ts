import { describe, expect, test } from 'vitest';
import { LiftField, TERRACE, TERRACE_NEAR } from '../../src/render/lift';
import { CLIFF_RISE, CLIFF_STEP, type CliffMap, type CliffWall } from '../../src/world/cliffs';

// 坂を段々の平らな所に見せる（groundgl.ts）。人・物の足元（LiftField.stepped）も同じ段に立つ。

/** 傾き k で北へ上る坂（壁なし）。 */
function slope(k: number, base = 0): CliffMap {
  return {
    lift: (_x: number, y: number, w?: CliffWall) => {
      if (w) { w.d = -48; w.a = 0; w.v = 48; w.nx = 0; w.ny = 0; w.hard = 0.5; }
      return base + y * k;
    },
  } as unknown as CliffMap;
}

describe('坂の段', () => {
  test('段の高さは、崖一段の高さを割り切り、またいで見える高さより低い', () => {
    expect(Math.abs(CLIFF_RISE / TERRACE - Math.round(CLIFF_RISE / TERRACE))).toBeLessThan(1e-9);
    expect(TERRACE).toBeLessThan(CLIFF_STEP);
  });

  test('坂では足元が段の高さに乗り、なめらかな高さから半段より離れない', () => {
    const lift = new LiftField(slope(0.3), 2000, 2000);
    for (let y = 300; y < 500; y += 0.7) {
      const z = lift.stepped(500, y);
      expect(Math.abs(z / TERRACE - Math.round(z / TERRACE))).toBeLessThan(1e-6);
      expect(Math.abs(z - lift.at(500, y))).toBeLessThanOrEqual(TERRACE / 2 + 1e-6);
    }
  });

  test('坂を上る足元は、一段ずつ上がる（またいで見える高さを一度に越えない）', () => {
    const lift = new LiftField(slope(0.3), 2000, 2000);
    let prev = lift.stepped(500, 300), steps = 0;
    for (let y = 300.25; y < 500; y += 0.25) {
      const z = lift.stepped(500, y);
      expect(z - prev).toBeGreaterThanOrEqual(-1e-6);
      expect(z - prev).toBeLessThan(CLIFF_STEP);
      if (z - prev > 1e-6) steps++;
      prev = z;
    }
    expect(steps).toBeGreaterThan(10);
  });

  test('平らな所は段に丸めない（土台をならした高さは段の高さとは限らない）', () => {
    const lift = new LiftField(slope(0, 13.3), 2000, 2000);
    expect(lift.stepped(500, 500)).toBeCloseTo(13.3, 6);
  });

  test('崖の壁と土台の石積みの近くは段に丸めない（壁の縁の絵と足元が食い違わない）', () => {
    // y < 600 の坂の途中に、立ち具合 1 の壁の等高線（y = 600）がある。
    const map = {
      lift: (_x: number, y: number, w?: CliffWall) => {
        if (w) { w.d = -48; w.a = 1; w.v = y - 600; w.nx = 0; w.ny = -1; w.hard = 0.5; }
        return 1.3 + y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map, 2000, 2000);
    for (let y = 600 - TERRACE_NEAR + 1; y < 600 + TERRACE_NEAR - 1; y += 0.5) expect(lift.stepped(500, y)).toBeCloseTo(lift.at(500, y), 6);
  });
});
