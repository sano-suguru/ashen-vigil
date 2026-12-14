// 地面から這い出す死者：墓所から来る屍者と骸骨兵・野をさまよう死者・弔い鐘が呼ぶ屍者は、土の下から這い出し、這い出しきるまで動かない。
// 這い出す姿は、片手が土を突き破る → 土の縁をつかむ → 頭と肩 → 腰 → 片膝で脚を引き抜く → 前かがみに立つ。
// 人の形でない者（死霊・獣・鎧）は土の下から出てこないので、伏せた姿から起き上がる。
import { describe, expect, test } from 'vitest';
import * as UndeadSys from '../../src/game/undead';
import { EMERGE_SECONDS } from '../../src/game/undead';
import { EMERGE_KINDS } from '../../src/art/kinds';
import { emergeAt } from '../../src/art/figures';
import { risenEmergeGrip } from '../../src/art/stack/resgear';
import { newGame, run, toDusk } from '../helpers/game';

const ZOMBIE = { sex: 'm', age: 'adult', job: 'none', hair: 0, skin: 0, cloth: 0, zombie: true, risen: true } as never;

describe('地面から這い出す', () => {
  test('人の形の屍は這い出しきるまで動かず、這い出しきると構えを崩さずに立つ', () => {
    const g = newGame();
    const u = g.spawnUndead('skeleton', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 1.5);
    expect(u.rising).toBe(true);
    expect(u.emerge).toBe(EMERGE_SECONDS);
    run(g, EMERGE_SECONDS - 0.2);
    expect(u.rising).toBe(true);
    run(g, 0.4);
    expect(u.rising).toBeUndefined();
    expect(u.emerge).toBeUndefined();
    expect(u.guard).toBe(u.maxGuard);
  });

  test('向かう集落があれば、そちらを向いて這い出す', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x + 600, g.home.y, -1);
    u.sid = g.home.id;
    UndeadSys.riseFromGround(g, u, 0);
    expect(Math.abs(Math.cos(u.heading) + 1)).toBeLessThan(0.01); // 集落は西
  });

  test('這い出す間に、土が割れて土くれが何度か跳ねる', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.body.x + 30, g.body.y, -1);
    const soil = () => g.fx.filter((f) => f.kind === 'chips' && f.color === 'soil').length;
    g.fx.length = 0;
    UndeadSys.riseFromGround(g, u, 0);
    expect(soil()).toBeGreaterThan(0);
    g.fx.length = 0;
    run(g, EMERGE_SECONDS * 0.6);
    expect(soil()).toBeGreaterThan(0);
  });

  test('死霊は土の下から出てこず、伏せた姿から起き上がる', () => {
    const g = newGame();
    const u = g.spawnUndead('wraith', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 1.5);
    expect(u.rising).toBe(true);
    expect(u.emerge).toBeUndefined();
    expect(u.staggerT).toBe(1.5);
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
      expect(u.emerge).toBe(EMERGE_SECONDS);
      const x0 = u.x, y0 = u.y;
      run(g, EMERGE_SECONDS - 0.3);
      expect(Math.hypot(u.x - x0, u.y - y0)).toBe(0);
      run(g, 0.5);
      expect(u.rising).toBeUndefined();
    } finally {
      sites.forEach((s, i) => { s.kind = kinds[i]; });
    }
  });
});

describe('這い出す姿の流れ', () => {
  const ps = Array.from({ length: 101 }, (_, i) => i / 100);

  test('這い出せる種類はどれも、六つの姿を順に通り、はじめは土の中で、終わりには立っている', () => {
    for (const k of EMERGE_KINDS) {
      const at = ps.map((p) => emergeAt(k, p));
      expect(at.map((a) => a.frame)).toEqual([...at.map((a) => a.frame)].sort((a, b) => a - b));
      expect(new Set(at.map((a) => a.frame)).size).toBe(6);
      expect(at[0].sink).toBeGreaterThan(20); // 手の先まで土の中
      expect(at[100].sink).toBe(0);
    }
  });

  test('土の縁をつかんでから頭と肩・腰が出るまで、両手は土の線に着いている（もがいて少し沈む分を除く）', () => {
    for (let f = 1; f <= 3; f++) {
      const held = ps.map((p) => emergeAt('zombie', p)).filter((a) => a.frame === f);
      const grip = risenEmergeGrip(ZOMBIE, f);
      expect(held.some((a) => Math.abs(a.sink - grip) < 1e-9)).toBe(true);
      expect(held.every((a) => a.sink >= grip - 1e-9)).toBe(true);
    }
  });

  test('体は少しずつ出る：姿が進むたびに沈めが浅くなる', () => {
    for (const k of EMERGE_KINDS) {
      const deepest = [0, 1, 2, 3, 4, 5].map((f) => Math.min(...ps.map((p) => emergeAt(k, p)).filter((a) => a.frame === f).map((a) => a.sink)));
      for (let f = 1; f < 6; f++) expect(deepest[f]).toBeLessThan(deepest[f - 1]);
    }
  });
});
