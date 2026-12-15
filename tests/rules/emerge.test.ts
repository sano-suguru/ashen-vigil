// 地面から這い出す死者：墓所から来る屍者と骸骨兵・野をさまよう死者・弔い鐘が呼ぶ屍者は、土の下から這い出し、這い出しきるまで動かない。
// 這い出す姿は、片手が土を突き破る → 土の縁をつかむ → 頭と肩 → 腰 → 片膝で脚を引き抜く → 前かがみに立つ。
// 足元の土は、閉じたこぶが盛り上がり（手はこれを突き破る）、土の縁をつかむと割れた輪になり、立ち上がる間に沈んで消える。
// 人の形でない者（死霊・獣・鎧）は土の下から出てこないので、伏せた姿から起き上がる。
import { describe, expect, test } from 'vitest';

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
import * as UndeadSys from '../../src/game/undead';
import { EMERGE_SECONDS } from '../../src/game/undead';
import { HIT } from '../../src/game/arms';
import { EMERGE_KINDS } from '../../src/art/kinds';
import { emergeAt, emergeMound } from '../../src/art/figures';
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

  test('這い出す途中で構えを崩されると、ふつうに崩された時と同じく構えが半ばで立つ', () => {
    const g = newGame();
    const u = g.spawnUndead('skeleton', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 0);
    run(g, 1);
    // 主人公・住民の一撃で構えが尽きた時と同じ状態（body.ts・residents.ts）。
    u.guard = 0;
    u.staggerT = HIT.melee.broke;
    expect(UndeadSys.emergeProgress(u)).toBeGreaterThan(0.3); // 崩されても、這い出しは土の中へ戻らない
    run(g, HIT.melee.broke + 0.2);
    expect(u.rising).toBeUndefined();
    expect(u.guard).toBeGreaterThanOrEqual(u.maxGuard * 0.5);
    expect(u.guard).toBeLessThan(u.maxGuard * 0.5 + 2); // 立ち直ってからの 0.2 秒に、少し構えが戻る分
  });

  test('這い出す間は打たれても押し戻されない（まだ土の中にいる）', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 0);
    const x = u.x, y = u.y;
    u.kbX = 10; u.kbY = 4;
    run(g, 0.3);
    expect(u.x).toBe(x);
    expect(u.y).toBe(y);
  });

  test('向かう集落があれば、そちらを向いて這い出す', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x + 600, g.home.y, -1);
    u.sid = g.home.id;
    UndeadSys.riseFromGround(g, u, 0);
    expect(Math.abs(angleDiff(u.heading, Math.PI))).toBeLessThanOrEqual(Math.PI / 6 + 1e-9); // 集落は西
  });

  test('一体ごとに向きが少しずつずれ、群れが一斉に同じ向きで出ない', () => {
    const g = newGame();
    const hs = Array.from({ length: 8 }, (_, i) => {
      const u = g.spawnUndead('zombie', g.home.x + 600, g.home.y + i, -1);
      u.sid = g.home.id;
      UndeadSys.riseFromGround(g, u, 0);
      return u.heading;
    });
    for (const h of hs) expect(Math.abs(angleDiff(h, Math.PI))).toBeLessThanOrEqual(Math.PI / 6 + 0.01);
    expect(Math.max(...hs) - Math.min(...hs)).toBeGreaterThan(0.3);
  });

  test('向かう集落のない野の死者は、いちばん近い生きた集落の方を向いて這い出す', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x, g.home.y - 80, -1);
    UndeadSys.riseFromGround(g, u, 0);
    expect(Math.abs(angleDiff(u.heading, Math.PI / 2))).toBeLessThanOrEqual(Math.PI / 6 + 1e-9); // 主人公の集落は南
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

  test('這い出している者は、重なったほかの死者に押されない（押されるのは相手だけ）', () => {
    const g = newGame();
    const u = g.spawnUndead('zombie', g.home.x + 900, g.home.y, -1);
    UndeadSys.riseFromGround(g, u, 0);
    const o = g.spawnUndead('zombie', u.x + 4, u.y, -1);
    o.staggerT = 1; // 押される側も、自分では歩かない
    const x0 = u.x, y0 = u.y, ox = o.x;
    run(g, 0.2);
    expect([u.x, u.y]).toEqual([x0, y0]);
    expect(o.x).toBeGreaterThan(ox);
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
      // 先に枝絡み（数えない）が来る夜もあるので、這い出す者が来るまで長めに待つ（来た所で止まるので、這い出しの途中は見逃さない）。
      run(g, 300, { until: () => from().length > 0 });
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

describe('足元で盛り上がる土', () => {
  const ps = Array.from({ length: 201 }, (_, i) => i / 200);
  test('閉じたこぶが盛り上がり、手が土の縁をつかむ姿から割れた輪になる', () => {
    for (const k of EMERGE_KINDS) {
      const at = ps.map((p) => ({ e: emergeAt(k, p), m: emergeMound(k, p) }));
      for (const { e, m } of at.slice(0, -1)) expect(m?.stage).toBe(e.frame === 0 ? 'swell' : 'open');
      const swell = at.filter((a) => a.m?.stage === 'swell').map((a) => a.m!.lift);
      for (let i = 1; i < swell.length; i++) expect(swell[i]).toBeGreaterThanOrEqual(swell[i - 1]);
      expect(swell.at(-1)).toBe(1);
    }
  });
  test('立ち上がる間に地面へ沈み、這い出しきると残らない', () => {
    for (const k of EMERGE_KINDS) {
      const stand = ps.filter((p) => p < 1 && emergeAt(k, p).frame === 5).map((p) => emergeMound(k, p)!.lift);
      for (let i = 1; i < stand.length; i++) expect(stand[i]).toBeLessThanOrEqual(stand[i - 1]);
      expect(stand.at(-1)).toBeLessThan(0.5);
      expect(emergeMound(k, 1)).toBeNull();
    }
  });
  test('土の縁をつかむ間、体は輪の縁の分だけ浅く沈み、手が輪の上に着く', () => {
    for (const k of EMERGE_KINDS) {
      const grip = ps.filter((p) => emergeAt(k, p).frame === 1).map((p) => emergeMound(k, p)!);
      for (const m of grip) { expect(m.lift).toBe(1); expect(m.rim).toBeGreaterThan(0); }
    }
  });
});
