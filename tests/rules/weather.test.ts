// 天候と川・季節・アンデッドの変わり種（設計書 §17・§19）。
import { describe, expect, onTestFinished, test } from 'vitest';
import type { Game } from '../../src/game/game';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { seasonOf, setSeasonPlan } from '../../src/game/time';
import { variantFor, applyVariant, USTATS } from '../../src/game/undead';
import { B_SWAMP, B_ASH, B_FOREST, B_HIGH } from '../../src/world/terrain';
import { G_WATER, G_FORD, N_BLOCK } from '../../src/world/world';
import { GRID_W, GRID_H } from '../../src/game/constants';
import { newGame, toDusk, run } from '../helpers/game';

/** 世界の端から離れた、川と浅瀬の格子。 */
function riverCells(g: Game): { water: number; ford: number } {
  const inner = (k: number) => { const gx = k % GRID_W, gy = Math.floor(k / GRID_W); return gx > 4 && gy > 4 && gx < GRID_W - 5 && gy < GRID_H - 5; };
  return { water: g.world.ground.findIndex((v, k) => v === G_WATER && inner(k)), ford: g.world.ground.findIndex((v, k) => v === G_FORD && inner(k)) };
}

describe('天候', () => {
  test('霧の日がある', () => {
    const g = newGame();
    let fogs = 0;
    for (let i = 0; i < 200; i++) { g.clock.day = 1 + (i % 20); g.rollWeather(); if (g.weather === 'fog') fogs++; }
    expect(fogs).toBeGreaterThan(4);
  });

  test('雨の日は篝火・松明の照らす範囲が 0.75 倍', () => {
    const g = newGame();
    toDusk(g);
    run(g, 120, { until: () => g.night }); // 篝火が燃えるのは夜だけ
    g.addBuilding(g.home, 'brazier', g.body.x + 30, g.body.y, 0, true); // 主人公のそばに篝火を一つ置く
    g.weather = 'clear'; nextLightFrame();
    const lit0 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
    g.weather = 'rain'; nextLightFrame();
    const lit1 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
    expect(lit0.length).toBeGreaterThan(0);
    expect(lit1[0] / lit0[0]).toBeCloseTo(0.75, 2);
  });

  test('雪の日は歩みが 0.85 倍', () => {
    const g = newGame();
    g.weather = 'snow'; g.applyWeather();
    expect(g.world.walkMul(g.home.x, g.home.y)).toBeCloseTo(0.85, 2);
  });
});

describe('川', () => {
  test('冬は川が凍り、どこでも歩いて渡れる', () => {
    const g = newGame();
    const { water } = riverCells(g);
    g.clock.day = 16; g.weather = 'cloudy'; g.applyWeather();
    expect(g.world.riverMode).toBe('frozen');
    expect(g.world.baseNav[water]).not.toBe(N_BLOCK);
  });

  test('春（と嵐の日）は浅瀬が渡れない', () => {
    const g = newGame();
    const { ford } = riverCells(g);
    g.clock.day = 1; g.weather = 'cloudy'; g.applyWeather();
    expect(g.world.riverMode).toBe('flood');
    if (ford >= 0) expect(g.world.baseNav[ford]).toBe(N_BLOCK);
  });

  test('ふだんは浅瀬が渡れ、川は渡れない', () => {
    const g = newGame();
    const { water, ford } = riverCells(g);
    g.clock.day = 8; g.weather = 'clear'; g.applyWeather();
    expect(g.world.riverMode).toBe('normal');
    expect(g.world.baseNav[water]).toBe(N_BLOCK);
    if (ford >= 0) expect(g.world.baseNav[ford]).not.toBe(N_BLOCK);
  });
});

describe('季節', () => {
  test('長い冬の世界では冬が 8 日', () => {
    newGame();
    setSeasonPlan([5, 5, 5, 8]);
    onTestFinished(() => setSeasonPlan([5, 5, 5, 5])); // 確かめが落ちても戻す（ほかのファイルへ漏らさない）
    expect(seasonOf(16)).toBe(3);
    expect(seasonOf(23)).toBe(3);
    expect(seasonOf(24)).toBe(0);
  });
});

describe('アンデッドの変わり種', () => {
  const count = (g: Game, b: number, winter = false) => {
    g.clock.day = winter ? 16 : 8;
    const m = new Map<string, number>();
    for (let i = 0; i < 300; i++) { const v = variantFor(g, b, 0, 0) ?? 'なし'; m.set(v, (m.get(v) ?? 0) + 1); }
    return m;
  };

  test('土地ごとの変わり種：沼は溺れ屍・灰の荒野は灰被り・深い森は枝絡み・高地と冬は凍え屍', () => {
    const g = newGame();
    expect(count(g, B_SWAMP).get('drowned') ?? 0).toBeGreaterThan(60);
    expect(count(g, B_ASH).get('ashen') ?? 0).toBeGreaterThan(60);
    expect(count(g, B_FOREST).get('thorn') ?? 0).toBeGreaterThan(50);
    const high = count(g, B_HIGH).get('frost') ?? 0;
    expect(high).toBeGreaterThan(50);
    expect(count(g, B_HIGH, true).get('frost') ?? 0).toBeGreaterThan(high);
  });

  test('凍え屍は硬くて遅い', () => {
    const g = newGame();
    const z = g.spawnUndead('zombie', g.home.x + 500, g.home.y, -1);
    applyVariant(g, z, 'frost');
    expect(z.maxHp).toBeGreaterThan(USTATS.zombie.hp * 1.3);
    expect(z.spd ?? 1).toBeLessThan(1);
  });
});
