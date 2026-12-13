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

  test('坂では足元が段の高さに乗り、なめらかな高さより高くならず、一段より下がらない', () => {
    const lift = new LiftField(slope(0.3), 2000, 2000);
    for (let y = 300; y < 500; y += 0.7) {
      const z = lift.stepped(500, y), at = lift.at(500, y);
      // 段の高さの倍のすぐ下は、割り算の誤差のための足し分（TERRACE_EPS）だけ、切り下げずに残る。
      expect(Math.abs(z / TERRACE - Math.round(z / TERRACE))).toBeLessThan(2e-3);
      expect(z).toBeLessThanOrEqual(at + 1e-9);
      expect(at - z).toBeLessThan(TERRACE);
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

  test('崖が坂へ消える先でも、壁の近くの段は急に切り替わらない', () => {
    // 壁の等高線 y = 600 の立ち具合が、x とともに 0.3 から 0 へ下がる（崖の消える先）。
    const map = {
      lift: (x: number, y: number, w?: CliffWall) => {
        if (w) { w.d = -48; w.a = Math.max(0, 0.3 - x / 2000); w.v = y - 600; w.nx = 0; w.ny = -1; w.hard = 0.5; }
        return 1.3 + y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map, 2000, 2000);
    let jump = 0, prev = lift.stepped(100, 603);
    for (let x = 100.5; x < 700; x += 0.5) { const z = lift.stepped(x, 603); jump = Math.max(jump, Math.abs(z - prev)); prev = z; }
    expect(jump).toBeLessThan(0.3);
  });
});

test('坂に据えた土台の石積みの外で、段は急に入らない（坂の段の縁のほかで足元が跳ばない）', () => {
  const map = slope(0.3);
  const lift = new LiftField(map, 2000, 2000);
  lift.setPads([{ id: 1, x: 500, y: 500, rot: 0, w: 40, d: 30, field: false }]);
  let bad = 0, prev = lift.stepped(500, 500), prevAt = lift.at(500, 500);
  for (let y = 499.95; y > 380; y -= 0.05) {
    const z = lift.stepped(500, y), at = lift.at(500, y);
    // 坂の段の縁（なめらかな高さが段の高さをまたぐ所）のほかで、なめらかな高さの変わりより大きく跳ぶ所を数える。
    if (Math.abs(z - prev - (at - prevAt)) > 0.3 && Math.floor(at / TERRACE + 1e-3) === Math.floor(prevAt / TERRACE + 1e-3)) bad++;
    prev = z; prevAt = at;
  }
  expect(bad).toBe(0);
});
