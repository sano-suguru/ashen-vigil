// 柵の輪：小さく始まり、手狭になると外へ広げる（設計書 §6）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Village from '../../src/game/village';
import { isWall } from '../../src/game/buildings';
import { RING_RADII, FIELD_R } from '../../src/game/constants';
import { ringLv, ringR, ringSegs, wallLv } from '../../src/game/ring';
import { inRing } from '../../src/game/settlement';
import { isOutsideFarm } from '../../src/game/expedition';
import { newGame } from '../helpers/game';

/** いま建てている輪（広げている最中ならその輪）の柵を、残らず建て終える。 */
function buildRing(g: Game, s: Settlement): void {
  for (let b = Village.plan(g, s, 'palisade'); b; b = Village.plan(g, s, 'palisade')) b.progress = 1;
}

const walls = (g: Game, s: Settlement, lv: number) => g.bOf(s).filter((b) => isWall(b.type) && b.ring != null && wallLv(b, s) === lv);

describe('柵の輪', () => {
  test('プレイヤーの集落は最も小さい輪から始まり、柵はその輪の上に立つ', () => {
    const g = newGame();
    const s = g.home;
    expect(ringLv(s)).toBe(0);
    buildRing(g, s);
    expect(Village.ringComplete(g, s)).toBe(true);
    expect(walls(g, s, 0)).toHaveLength(ringSegs(0));
    for (const b of walls(g, s, 0)) expect(Math.hypot(b.x - s.x, b.y - s.y)).toBeCloseTo(RING_RADII[0], 0);
    // 輪の内側かどうかは、いまの輪で決まる。
    expect(inRing(s, s.x + RING_RADII[0] - 10, s.y)).toBe(true);
    expect(inRing(s, s.x + RING_RADII[0] + 10, s.y)).toBe(false);
  });

  test('輪が閉じていて手狭なら、外に一回り大きな輪を立て、閉じたら古い輪を取り払って資材の半分が戻る', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    // 手狭でなければ広げない。
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(1);
    // 新しい柵は外の輪に立つ（古い輪はまだ残る）。
    buildRing(g, s);
    expect(walls(g, s, 1)).toHaveLength(ringSegs(1));
    for (const b of walls(g, s, 1)) expect(Math.hypot(b.x - s.x, b.y - s.y)).toBeCloseTo(RING_RADII[1], 0);
    expect(walls(g, s, 0)).toHaveLength(ringSegs(0));
    const old = walls(g, s, 0);
    const refund = old.filter((b) => b.type === 'palisade').length * 2 + old.filter((b) => b.type === 'palisade_gate').length * 5;
    const wood = s.stock.wood;
    Village.growRing(g, s);
    expect(ringLv(s)).toBe(1);
    expect(s.ringGrow).toBeUndefined();
    expect(walls(g, s, 0)).toHaveLength(0);
    expect(s.stock.wood).toBe(wood + refund);
    expect(ringR(s)).toBe(RING_RADII[1]);
    // 門は同じ東西の向きのまま、新しい輪の上に。
    for (const gt of s.gates) expect(Math.hypot(gt.x - s.x, gt.y - s.y)).toBeCloseTo(RING_RADII[1], 0);
  });

  test('最も広い輪からは、もう広げない', () => {
    const g = newGame();
    const s = g.home;
    s.ringLv = RING_RADII.length - 1;
    buildRing(g, s);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
  });

  test('畑は柵の外（集落の田畑の内）にも作られ、そこは夜に荒らされる「柵の外の畑」に数えない', () => {
    const g = newGame();
    const s = g.home;
    const spot = Village.findSpot(g, s, 'farm')!;
    expect(spot).toBeTruthy();
    const d = Math.hypot(spot.x - s.x, spot.y - s.y);
    expect(d).toBeGreaterThan(ringR(s));
    expect(d).toBeLessThan(FIELD_R);
    const farm = g.addBuilding(s, 'farm', spot.x, spot.y, 0, true);
    expect(isOutsideFarm(g, farm)).toBe(false);
  });

  test('段を持たない古い保存の集落は、最も広い輪として扱う', () => {
    const g = newGame();
    const s = g.home;
    delete s.ringLv;
    expect(ringLv(s)).toBe(RING_RADII.length - 1);
    expect(ringR(s)).toBe(RING_RADII[RING_RADII.length - 1]);
  });
});
