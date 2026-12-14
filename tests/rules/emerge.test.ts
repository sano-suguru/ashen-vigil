// 地面から這い出す死者：墓所から来る屍者と骸骨兵・野をさまよう死者・弔い鐘が呼ぶ屍者は、土の下からせり上がり、這い出しきるまで動かない。
// 人の形でない者（死霊・獣・鎧）は土の下から出てこないので、伏せた姿から起き上がる。
import { describe, expect, test } from 'vitest';
import * as UndeadSys from '../../src/game/undead';
import { EMERGE_KINDS, GRAVE_EMERGE } from '../../src/game/undead';
import { newGame, run, toDusk } from '../helpers/game';

describe('地面から這い出す', () => {
  test('人の形の屍は這い出しきるまで動かず、這い出しきると構えを崩さずに立つ', () => {
    const g = newGame();
    const u = g.spawnUndead('skeleton', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 1.5);
    expect(u.rising).toBe(true);
    expect(u.emerge).toBe(1.5);
    run(g, 1.3);
    expect(u.rising).toBe(true);
    run(g, 0.4);
    expect(u.rising).toBeUndefined();
    expect(u.emerge).toBeUndefined();
    expect(u.guard).toBe(u.maxGuard);
  });

  test('這い出す間に、土が割れて土くれが何度か跳ねる', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.body.x + 30, g.body.y, -1);
    const soil = () => g.fx.filter((f) => f.kind === 'chips' && f.color === 'soil').length;
    g.fx.length = 0;
    UndeadSys.riseFromGround(g, u, 2);
    const first = soil();
    expect(first).toBeGreaterThan(0);
    g.fx.length = 0;
    run(g, 1.4);
    expect(soil()).toBeGreaterThan(0);
  });

  test('死霊は土の下から出てこず、伏せた姿から起き上がる', () => {
    const g = newGame();
    const u = g.spawnUndead('wraith', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 1.5);
    expect(u.rising).toBe(true);
    expect(u.emerge).toBeUndefined();
  });

  test('墓所から来る屍者と骸骨兵は、墓所の土から這い出す', () => {
    const g = newGame();
    const sites = UndeadSys.raidSites(g, g.home);
    expect(sites.length).toBeGreaterThan(0);
    // 世界は試しの間で使い回すので、場所の種類は終わりに戻す。
    const kinds = sites.map((s) => s.kind);
    try {
      for (const s of sites) s.kind = 'graveyard';
      toDusk(g);
      const from = () => g.undead.filter((u) => sites.some((s) => s.id === u.siteId) && EMERGE_KINDS.has(u.kind) && !u.hang && u.variant !== 'thorn');
      run(g, 60, { until: () => from().length > 0 });
      const [u] = from();
      expect(u).toBeDefined();
      expect(u.rising).toBe(true);
      expect(u.emerge).toBe(GRAVE_EMERGE);
      const x0 = u.x, y0 = u.y;
      run(g, GRAVE_EMERGE - 0.3);
      expect(Math.hypot(u.x - x0, u.y - y0)).toBe(0);
      run(g, 0.5);
      expect(u.rising).toBeUndefined();
    } finally {
      sites.forEach((s, i) => { s.kind = kinds[i]; });
    }
  });
});
