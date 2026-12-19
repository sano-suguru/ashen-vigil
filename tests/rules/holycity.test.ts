// 聖都のレイアウト（src/world/holycity.ts）：持ちこたえている都と落ちた都の違い。
import { describe, expect, test } from 'vitest';
import { Rng } from '../../src/core/rng';
import { planHolyCity, type CityState } from '../../src/world/holycity';
import { segDistance } from '../../src/world/place';
import { cityLot } from '../../src/game/buildings';

const plan = (state: CityState, seed = 9) => planHolyCity(new Rng(seed), 0, 0, 500, 0.4, {
  ok: () => true,
  lot: cityLot,
}, state);
/** 町家の傷み（0 無事・1 屋根が抜けた・2 焼け殻）。 */
const harm = (v: number) => Math.floor(v / 8);

describe('聖都の二つの姿', () => {
  test('どちらも同じ襲撃の跡（破れ目の向き）から決まる。持ちこたえている都は破れ目を塞ぎ、落ちた都は破られたまま', () => {
    for (const seed of [3, 9, 21]) {
      const hold = plan('holding', seed), fall = plan('fallen', seed);
      expect(hold.breach).toEqual(fall.breach);
      const walls = (p: typeof hold) => p.pieces.filter((q) => q.type === 'citywall').map((q) => q.variant);
      expect(walls(hold)).toContain(5);
      expect(walls(hold)).not.toContain(1);
      expect(walls(fall)).toContain(1);
      expect(walls(fall)).not.toContain(5);
    }
  });

  test('町家の四隅と中心は通りを避ける。広い参道も含め、全ての線分との距離で確かめる', () => {
    const distance = segDistance;
    for (const state of ['holding', 'fallen'] as const) {
      const p = plan(state);
      const houses = p.pieces.filter((q) => q.type === 'townhouse');
      expect(houses.length).toBeGreaterThan(0);
      for (const h of houses) {
        const { w, d } = cityLot(h.type, h.variant);
        const c = Math.cos(h.rot), s = Math.sin(h.rot);
        for (const [u, v] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) {
          const x = h.x + c * u - s * v, y = h.y + s * u + c * v;
          expect(p.streets.some((st) => distance(x, y, st) < 14)).toBe(false);
          expect(p.avenue.some((st) => distance(x, y, st) < 26)).toBe(false);
          expect(p.lanes.some((st) => distance(x, y, st) < 10)).toBe(false);
        }
      }
    }
  });

  test('落ちた都には、聖域の火のほかに灯る物がない', () => {
    expect(plan('fallen').pieces.filter((q) => q.lit)).toEqual([]);
  });

  test('持ちこたえている都では、人の住む無事な家だけが灯り、襲撃の跡の近くほど空き家が多い', () => {
    let nearLit = 0, near = 0, farLit = 0, far = 0;
    for (const seed of [3, 9, 21, 33]) {
      const p = plan('holding', seed);
      const houses = p.pieces.filter((q) => q.type === 'townhouse');
      for (const h of houses) {
        if (h.lit) expect(harm(h.variant!)).toBe(0);
        const d = Math.hypot(h.x - p.breach.x, h.y - p.breach.y);
        if (d < p.R * 0.85) { near++; if (h.lit) nearLit++; } else if (d > p.R * 1.3) { far++; if (h.lit) farLit++; }
      }
      // 門には門番の灯、参道の無事な像には巡礼の蝋燭。
      expect(p.pieces.filter((q) => q.type === 'citygate').every((q) => q.lit)).toBe(true);
      expect(p.pieces.filter((q) => q.type === 'saint').every((q) => q.lit === (q.variant !== 2))).toBe(true);
    }
    expect(near).toBeGreaterThan(10);
    expect(far).toBeGreaterThan(10);
    expect(nearLit / near).toBeLessThan(farLit / far - 0.15);
  });
});
