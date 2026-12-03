// 世界の一日目の朝（設計書 §6）：一日目に開かれた集落は一夜を越した家・聖堂の中から、
// 前からある集落は持ち場に着いたところから始まる（全員が一か所から一斉に歩き出さない）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import { dist } from '../../src/core/math';
import { newGame, run, teleport, fencedOf, campOf } from '../helpers/game';

/** 主人公と騎士を除いた住民。 */
const folk = (g: Game, s: Settlement): Resident[] => g.rOf(s).filter((r) => r.id !== g.heroRid && r.job !== 'knight');

describe('一日目の朝', () => {
  test('始まりの集落の生き残りは、家・聖堂の中から始まる', () => {
    const g = newGame();
    const s = g.settlements[0];
    const rs = folk(g, s);
    expect(rs.length).toBeGreaterThan(0);
    for (const r of rs) {
      expect(r.inside).not.toBeNull();
      expect(g.building(r.inside)!.sid).toBe(s.id);
    }
  });

  test('始まりの集落の生き残りは、一人ずつずれて外へ出てくる', () => {
    const g = newGame();
    const s = g.settlements[0];
    teleport(g, s.x, s.y + 30);
    const rs = folk(g, s);
    const out = new Map<number, number>();
    let t = 0;
    run(g, 20, {
      each: () => {
        t += 1 / 20;
        for (const r of rs) if (r.inside == null && !out.has(r.id)) out.set(r.id, t);
      },
    });
    expect(out.size).toBe(rs.length);
    expect(new Set([...out.values()].map((v) => Math.round(v))).size).toBeGreaterThan(1);
  });

  test('小屋だけの集落の住民も、中から始まる', () => {
    const g = newGame();
    for (const r of folk(g, campOf(g))) expect(r.inside).not.toBeNull();
  });

  test('前からある集落は、持ち場に散ったところから始まる。見張りは眠っている', () => {
    const g = newGame();
    const s = fencedOf(g);
    const rs = folk(g, s);
    for (const r of rs.filter((r) => r.job === 'watchman')) expect(r.inside).not.toBeNull();
    const day = rs.filter((r) => r.job !== 'watchman');
    expect(day.length).toBeGreaterThan(3);
    for (const r of day) {
      expect(r.inside).toBeNull();
      expect(r.task).not.toBeNull();
      // 持ち場のそばにいる（もう着いている）。
      expect(dist(r.x, r.y, r.task!.x, r.task!.y)).toBeLessThan(r.task!.kind === 'hunt' ? 60 : 30);
    }
    // 中心のひとかたまりではない。
    const far = day.filter((r) => dist(r.x, r.y, s.x, s.y) > 120);
    expect(far.length).toBeGreaterThan(0);
  });
});
