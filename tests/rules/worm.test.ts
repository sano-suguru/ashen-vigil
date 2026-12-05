// 背骨の長虫（設計書 §28）：背骨 10 節の低く長い骨の虫。胴は頭の通った跡をなぞる。噛みつきは盾の下から来る（盾で受けられない）。
// 胴の途中を斬るとその節で二つに分かれる。頭に当てた一撃は倍効く。短い長虫は分かれない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, WORM } from '../../src/game/undead';
import { B_BATTLE, B_FARM } from '../../src/world/terrain';
import { newGame, run, addAdults, noRaids, toDay } from '../helpers/game';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

/** 集落から離れた所を平らにして、長虫を一体（東向きに尾をのばして）出す。主人公は遠くへ。 */
function wormAt(g: Game): Undead {
  noRaids(g);
  toDay(g);
  const x = g.home.x + 900, y = g.home.y, w = g.world;
  for (let dy = -100; dy <= 100; dy += 4) for (let dx = -120; dx <= 120; dx += 4) {
    const k = w.cellOf(x + dx, y + dy);
    w.baseNav[k] = 0; w.nav[k] = 0; w.navOwner[k] = -1; w.propCell[k] = -1;
  }
  w.baseVersion++;
  w.landVersion++;
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  return g.spawnUndead('worm', x, y, -1);
}

const worms = (g: Game) => g.undead.filter((u) => u.kind === 'worm' && u.deadT <= 0);

describe('背骨の長虫', () => {
  test('背骨 10 節で、体力は一節 8（全部で 80）。屍者より速い', () => {
    expect(USTATS.worm.hp).toBe(WORM.segs * WORM.segHp);
    expect(USTATS.worm.speed).toBeGreaterThan(USTATS.zombie.speed);
    const g = newGame();
    const u = wormAt(g);
    expect(UndeadSys.wormLen(u)).toBe(WORM.segs);
  });

  test('胴は頭の通った跡をなぞってついてくる（節の間はあかない）', () => {
    const g = newGame();
    const u = wormAt(g);
    const [r] = addAdults(g, g.home, 1);
    r.x = u.x - 100; r.y = u.y + 40; r.task = null;
    u.targetKind = 'resident'; u.targetId = r.id;
    run(g, 2, { each: () => { keepNight(g)(); r.x = u.x - 100; r.y = u.y + 40; r.task = null; } });
    expect(u.x).toBeLessThan(g.home.x + 900 - 20);
    for (let i = 1; i < UndeadSys.wormLen(u); i++) {
      const a = UndeadSys.wormNode(u, i - 1), b = UndeadSys.wormNode(u, i);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(WORM.gap + 0.01);
    }
  });

  test('噛みつきは盾の下から来て、正面で構えていても受けられない', () => {
    const g = newGame();
    const u = wormAt(g);
    const k = g.body;
    k.x = u.x - 12; k.y = u.y; k.facing = 0; k.blocking = true;
    u.targetKind = 'body';
    const hp = k.hp;
    const st = k.stamina;
    run(g, 1.2, { keepKnight: false, each: () => { keepNight(g)(); k.blocking = true; k.facing = 0; k.invulnT = 0; } });
    // 盾で受けた時（一撃の 8% ほど・スタミナが減る）ではなく、まともに噛まれる
    expect(hp - k.hp).toBeGreaterThan(USTATS.worm.dmg * 0.5);
    expect(k.stamina).toBeGreaterThanOrEqual(st);
  });

  test('噛まれた住民は傷を負うが、骨なので感染しない', () => {
    const g = newGame();
    const u = wormAt(g);
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100; r.task = null;
    run(g, 3, { each: () => { keepNight(g)(); r.x = u.x - 10; r.y = u.y; r.task = null; r.inside = null; u.targetKind = 'resident'; u.targetId = r.id; } });
    expect(r.hp).toBeLessThan(100);
    expect(r.infectedDay).toBeUndefined();
  });

  test('胴の途中を斬ると、その節で二つに分かれ、体力は節の数で分ける', () => {
    const g = newGame();
    const u = wormAt(g);
    const o = UndeadSys.strikeWorm(g, u, 8, 5)!;
    expect(o).toBeTruthy();
    expect(UndeadSys.wormLen(u)).toBe(5);
    expect(UndeadSys.wormLen(o)).toBe(5);
    expect(u.hp + o.hp).toBe(USTATS.worm.hp - 8);
    expect(worms(g).length).toBe(2);
  });

  test('頭や尾の近くを斬っても分かれない。6 節より短い長虫は分かれない', () => {
    const g = newGame();
    const u = wormAt(g);
    for (const i of [1, 2, 7, 8, 9]) expect(UndeadSys.strikeWorm(g, u, 1, i)).toBeNull();
    expect(worms(g).length).toBe(1);
    const half = UndeadSys.strikeWorm(g, u, 1, 5)!;
    expect(UndeadSys.wormLen(half)).toBeLessThan(WORM.minSplit);
    for (let i = 0; i < UndeadSys.wormLen(half); i++) expect(UndeadSys.strikeWorm(g, half, 0.1, i)).toBeNull();
  });

  test('頭に当てた一撃は倍効く', () => {
    const g = newGame();
    const u = wormAt(g);
    UndeadSys.strikeWorm(g, u, 10, 0);
    expect(USTATS.worm.hp - u.hp).toBe(10 * WORM.headMul);
  });

  test('主人公が胴の真ん中を斬ると、長虫は二つに分かれる', () => {
    const g = newGame();
    const u = wormAt(g);
    const mid = UndeadSys.wormNode(u, 5);
    const k = g.body;
    k.x = mid.x; k.y = mid.y + 14; k.facing = -Math.PI / 2;
    u.staggerT = 5; // 動かないように
    const input = (): BodyInput => ({ mx: 0, my: 0, aimX: mid.x, aimY: mid.y, attack: k.action !== 'attack', block: false, dodge: false, swap: false });
    run(g, 0.05, { input, each: keepNight(g) });
    run(g, 1, { each: () => { keepNight(g)(); u.staggerT = 5; }, until: () => worms(g).length > 1 });
    expect(worms(g).length).toBe(2);
  });

  test('骸骨兵の枠から、古戦場の群れでは 1 割ほどが長虫になる。5 日目から、一つの群れに二体まで', () => {
    const g = newGame();
    const N = 4000;
    let battle = 0, farm = 0, early = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.promoteWorm(g, {}, { biome: B_BATTLE }, 6, 'skeleton') === 'worm') battle++;
      if (UndeadSys.promoteWorm(g, {}, { biome: B_FARM }, 6, 'skeleton') === 'worm') farm++;
      if (UndeadSys.promoteWorm(g, {}, { biome: B_BATTLE }, 4, 'skeleton') === 'worm') early++;
    }
    expect(battle / N).toBeGreaterThan(0.07); expect(battle / N).toBeLessThan(0.13);
    expect(farm).toBe(0);
    expect(early).toBe(0);
    expect(UndeadSys.promoteWorm(g, {}, { biome: B_BATTLE }, 6, 'zombie')).toBe('zombie');
    const raid = {};
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.promoteWorm(g, raid, { biome: B_BATTLE }, 6, 'skeleton') === 'worm') n++;
    expect(n).toBe(WORM.max);
  });
});
