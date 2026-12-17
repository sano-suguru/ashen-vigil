// 膨れ屍（設計書 §28）：硬く遅い。手で倒すと破れて瘴気を撒き、中の住民が感染しうる。火で焼けば破れない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, GAS } from '../../src/game/undead';
import { B_SWAMP, B_FARM } from '../../src/world/terrain';
import { newGame, run, addAdults, noRaids, toDay, fencedOf, knightOf } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import { chapelOf } from '../../src/game/settlement';

/** 集落から離れた空き地に膨れ屍を一体置く。 */
function bloatedAt(g: Game): ReturnType<Game['spawnUndead']> {
  return g.spawnUndead('bloated', g.home.x + 500, g.home.y, -1);
}

describe('膨れ屍', () => {
  test('屍者より硬く遅く、柵や扉を押し破る力が強い', () => {
    expect(USTATS.bloated.hp).toBeGreaterThan(USTATS.zombie.hp);
    expect(USTATS.bloated.speed).toBeLessThan(USTATS.zombie.speed);
    expect(USTATS.bloated.bdmg).toBeGreaterThan(USTATS.zombie.bdmg);
  });

  test('手で倒されると破れて瘴気が広がり、中にいた住民は一つの瘴気につき一度だけ、4 割ほどで感染する', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = bloatedAt(g);
    const people = addAdults(g, g.home, 40);
    for (const r of people) { r.x = u.x + 10; r.y = u.y; r.task = null; r.infectedDay = undefined; }
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    expect(g.gas).toHaveLength(1);
    expect(g.gas[0].r).toBe(GAS.r);
    UndeadSys.updateGas(g, 0.1);
    const sick = people.filter((r) => r.infectedDay != null).length;
    expect(g.gas[0].hit).toHaveLength(people.length);
    expect(sick).toBeGreaterThan(people.length * 0.2);
    expect(sick).toBeLessThan(people.length * 0.6);
    // もう引いた住民は、瘴気の中にい続けても引き直さない。
    for (const r of people) r.infectedDay = undefined;
    UndeadSys.updateGas(g, 0.1);
    expect(people.every((r) => r.infectedDay == null)).toBe(true);
    // 瘴気は 8 秒で消える。
    UndeadSys.updateGas(g, GAS.life);
    expect(g.gas).toHaveLength(0);
  });

  test('瘴気の縁にいる住民には、靄が広がって届いてから、感染するかを乱数で決める', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = bloatedAt(g);
    const [r] = addAdults(g, g.home, 1);
    r.x = u.x + GAS.r - 4; r.y = u.y; r.task = null; r.infectedDay = undefined;
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    UndeadSys.updateGas(g, 0.1);
    expect(g.gas[0].hit).not.toContain(r.id); // 破れた所に湧いた靄は、まだ縁まで来ていない
    UndeadSys.updateGas(g, GAS.life / 6);
    expect(g.gas[0].hit).toContain(r.id);
  });

  test('瘴気の外の住民は感染しない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = bloatedAt(g);
    const people = addAdults(g, g.home, 10);
    for (const r of people) { r.x = u.x + GAS.r + 30; r.y = u.y; r.task = null; }
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    UndeadSys.updateGas(g, 0.1);
    expect(people.every((r) => r.infectedDay == null)).toBe(true);
  });

  test('松明を持った騎士がとどめを刺すと、破れずに焼け崩れる', () => {
    const g = newGame();
    const u = bloatedAt(g);
    UndeadSys.strikeByHero(g, true, true);
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    UndeadSys.strikeByHero(g, false);
    expect(u.hp).toBeLessThanOrEqual(0);
    expect(g.gas).toHaveLength(0);
  });

  test('盾を持った騎士のとどめでは破れる', () => {
    const g = newGame();
    const u = bloatedAt(g);
    UndeadSys.strikeByHero(g, true, false);
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    UndeadSys.strikeByHero(g, false);
    expect(g.gas).toHaveLength(1);
  });

  test('夜明けの光で崩れる時は、破れない', () => {
    const g = newGame();
    const u = bloatedAt(g);
    u.burnT = 0.01;
    run(g, 4);
    expect(u.deadT).toBeGreaterThan(0);
    expect(g.gas).toHaveLength(0);
  });

  test('NPC の騎士は、住民の記録の所ではなく体の所で瘴気を受ける', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    // 記録が建物の中に残っていても、体の所で受ける。
    Residents.enter(g, kr, chapelOf(g, s)!); kr.infectedDay = undefined;
    // 記録は瘴気の中、体は遠く：届かない。
    kr.x = s.x; kr.y = s.y; n.x = s.x + 400; n.y = s.y;
    g.gas = [{ x: s.x, y: s.y, r: GAS.r, t: 0, life: 5, hit: [] }];
    UndeadSys.updateGas(g, 0.1);
    expect(g.gas[0].hit).not.toContain(kr.id);
    // 体が瘴気の中：届く。
    n.x = s.x + 5;
    UndeadSys.updateGas(g, 0.1);
    expect(g.gas[0].hit).toContain(kr.id);
  });

  test('騎士は瘴気の中で足が遅くなるが、感染しない', () => {
    const g = newGame();
    const u = bloatedAt(g);
    g.body.x = u.x + 5; g.body.y = u.y; g.body.slowT = 0;
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    UndeadSys.updateGas(g, 0.1);
    expect(g.body.slowT).toBeGreaterThan(0);
  });

  test('沼から来る群れでは屍者の枠の 2 割ほどが膨れ屍になり、ほかの土地では早いうちは出ない', () => {
    const g = newGame();
    const s = g.home;
    s.foundedDay = g.clock.day; // 開いたばかり（骸骨兵・死霊はまだ出ない）
    let swamp = 0, farm = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.spawnPlan(g, s, { biome: B_SWAMP }) === 'bloated') swamp++;
      if (UndeadSys.spawnPlan(g, s, { biome: B_FARM }) === 'bloated') farm++;
    }
    expect(swamp / N).toBeGreaterThan(0.15);
    expect(swamp / N).toBeLessThan(0.25);
    expect(farm).toBe(0);
    // 6 日目からは、ほかの土地でもまれに出る。
    s.foundedDay = g.clock.day - 10;
    let late = 0;
    for (let i = 0; i < N; i++) if (UndeadSys.spawnPlan(g, s, { biome: B_FARM }) === 'bloated') late++;
    expect(late).toBeGreaterThan(0);
    expect(late / N).toBeLessThan(0.1);
  });
});
