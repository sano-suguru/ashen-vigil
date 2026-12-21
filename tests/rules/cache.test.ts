// 壺と木箱：町の跡と道ばたに置かれ、調べると少しの食料か木材が出るか空で、一度きり（設計書 §10）。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import { findTarget } from '../../src/interact';
import * as Places from '../../src/game/settlement';
import { isWall, isGate } from '../../src/game/buildings';
import { newGame, reload, teleport, run } from '../helpers/game';
import type { Game } from '../../src/game/game';

const fullIdx = (g: Game, kind: 'pot' | 'crate') => g.world.caches.findIndex((c, i) => c.kind === kind && c.res && Ex.cacheShown(g, i));
const emptyIdx = (g: Game) => g.world.caches.findIndex((c, i) => !c.res && Ex.cacheShown(g, i));

describe('壺と木箱の置き場所', () => {
  test('町の跡の崩れた家のそばと道ばたにあり、集落の柵の中と祭壇のそばにはない', () => {
    const g = newGame();
    const cs = g.world.caches;
    expect(cs.length).toBeGreaterThan(10);
    const ruins = g.world.sites.filter((s) => s.kind === 'ruin');
    const inRuin = cs.filter((c) => ruins.some((s) => Math.hypot(c.x - s.x, c.y - s.y) < s.r + 40));
    expect(inRuin.length).toBeGreaterThan(0);
    expect(cs.length - inRuin.length).toBeGreaterThan(0); // 道ばた
    for (const c of cs) {
      expect(Math.hypot(c.x - g.home.x, c.y - g.home.y)).toBeGreaterThan(260);
      for (const s of g.world.sites) expect(Math.hypot(c.x - s.sourceX, c.y - s.sourceY)).toBeGreaterThanOrEqual(40);
    }
  });

  test('中身は壺なら食料・木箱なら木材が 1〜3、空のものもある', () => {
    const g = newGame();
    for (const c of g.world.caches) {
      if (c.res) {
        expect(c.res).toBe(c.kind === 'pot' ? 'food' : 'wood');
        expect(c.amt).toBeGreaterThanOrEqual(1);
        expect(c.amt).toBeLessThanOrEqual(3);
      } else expect(c.amt).toBe(0);
    }
    expect(g.world.caches.some((c) => !c.res)).toBe(true);
    expect(g.world.caches.some((c) => c.res)).toBe(true);
  });

  test('同じシードの世界なら同じ所に同じ中身', () => {
    const a = newGame(), b = newGame();
    expect(a.world.caches).toEqual(b.world.caches);
  });
});

describe('調べる', () => {
  test('近づくと F で調べる対象になり、中身が運ぶ物に入って、一度きり', () => {
    const g = newGame();
    const i = fullIdx(g, 'pot');
    const c = g.world.caches[i];
    teleport(g, c.x + 4, c.y);
    const t = findTarget(g);
    expect(t?.kind).toBe('cache');
    const before = g.body.carrying.food ?? 0;
    expect(Ex.openCache(g, i)).toContain('食料');
    expect(g.body.carrying.food).toBe(before + c.amt);
    expect(g.cacheOpen[i]).toBe(true);
    // もう一度は調べられず、対象にもならない。
    expect(Ex.openCache(g, i)).toBe('');
    const t2 = findTarget(g);
    expect(t2?.kind === 'cache' && t2.i === i).toBe(false);
  });

  test('木箱からは木材が出る', () => {
    const g = newGame();
    const i = fullIdx(g, 'crate');
    Ex.openCache(g, i);
    expect(g.body.carrying.wood).toBe(g.world.caches[i].amt);
  });

  test('空の物は空と知らせ、調べた印は残る', () => {
    const g = newGame();
    const i = emptyIdx(g);
    expect(Ex.openCache(g, i)).toContain('空');
    expect(g.cacheOpen[i]).toBe(true);
  });

  test('開けると、空でも中身があっても割れる音がする（壺は焼き物、木箱は木）', () => {
    const g = newGame();
    const pot = fullIdx(g, 'pot'), crate = fullIdx(g, 'crate'), empty = emptyIdx(g);
    const breakOf = (i: number) => (g.world.caches[i].kind === 'pot' ? 'pot_break' : 'crate_break');
    for (const i of [pot, crate, empty]) {
      const c = g.world.caches[i];
      teleport(g, c.x + 4, c.y);
      g.body.carrying = {};
      g.sfx.length = 0;
      Ex.openCache(g, i);
      const names = g.sfx.map((e) => e.name);
      expect(names).toContain(breakOf(i));
      // 中身があれば、割れた後に少し遅れて拾う音が重なる。空なら拾う音はしない。
      const pick = g.sfx.find((e) => e.name === 'pick_up');
      if (g.world.caches[i].res) {
        expect(names.indexOf('pick_up')).toBeGreaterThan(names.indexOf(breakOf(i)));
        expect(pick?.delay ?? 0).toBeGreaterThan(0);
      } else expect(pick).toBeUndefined();
    }
  });

  test('持てない時は開けない（調べた印も付かない）。亡骸を担いでいても開けられる', () => {
    const g = newGame();
    const i = fullIdx(g, 'pot');
    g.body.carrying.food = Ex.carryMax(g);
    expect(Ex.openCache(g, i)).toContain('持てない');
    expect(g.cacheOpen[i]).toBe(false);
    // 中身の一部しか持てない時も開けない（残りを失わないように）。
    g.body.carrying.food = Ex.carryMax(g) - g.world.caches[i].amt + 1;
    expect(Ex.openCache(g, i)).toContain('持てない');
    expect(g.cacheOpen[i]).toBe(false);
    g.body.carrying.food = 0;
    g.body.corpse = 1;
    expect(Ex.openCache(g, i)).not.toContain('亡骸');
    expect(g.cacheOpen[i]).toBe(true);
  });

  test('調べた印は保存して読み込んでも残る', () => {
    const g = newGame();
    const i = fullIdx(g, 'crate');
    Ex.openCache(g, i);
    const h = reload(g);
    expect(h.cacheOpen[i]).toBe(true);
    expect(h.cacheOpen.filter(Boolean)).toHaveLength(1);
  });

  test('あとから建った集落の柵の中に呑まれた物は、見えず調べられない', () => {
    const g = newGame();
    const i = fullIdx(g, 'pot');
    const c = g.world.caches[i];
    const s = g.home;
    const ox = s.x, oy = s.y;
    s.x = c.x; s.y = c.y;
    expect(Ex.cacheShown(g, i)).toBe(false);
    expect(Ex.openCache(g, i)).toBe('');
    s.x = ox; s.y = oy;
  });
});

describe('落ちた集落の跡', () => {
  test('集落が落ちると、崩れた家のそばに壺・木箱が残り、調べられ、保存して読み込んでも残る', () => {
    const g = newGame();
    run(g, 0.1);
    const s = g.home;
    const houses = g.bOf(s).filter((b) => !isWall(b.type) && !isGate(b.type) && b.progress >= 1);
    expect(houses.length).toBeGreaterThan(0);
    const before = g.world.caches.length;
    Places.fall(g, s);
    const added = g.world.caches.slice(before);
    expect(added.length).toBeGreaterThan(0);
    expect(g.cacheOpen).toHaveLength(g.world.caches.length);
    for (const c of added) expect(Math.min(...houses.map((b) => Math.hypot(c.x - b.x, c.y - b.y)))).toBeLessThan(50);
    const i = before + added.findIndex((c) => c.res);
    expect(Ex.cacheShown(g, i)).toBe(true);
    Ex.openCache(g, i);
    const h = reload(g);
    expect(h.world.caches.slice(before)).toEqual(added);
    expect(h.cacheOpen[i]).toBe(true);
    expect(h.cacheOpen.filter(Boolean)).toHaveLength(1);
  });
});
