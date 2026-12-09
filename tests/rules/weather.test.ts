// 天候と川・季節・アンデッドの変わり種（設計書 §17・§19）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { seasonOf, makeCalendar, dayLen, nightLen } from '../../src/game/time';
import { variantFor, applyVariant, USTATS } from '../../src/game/undead';
import { B_SWAMP, B_ASH, B_FOREST, B_HIGH } from '../../src/world/terrain';
import { G_WATER, G_FORD, N_BLOCK } from '../../src/world/world';
import { GRID_W, GRID_H } from '../../src/game/constants';
import * as Village from '../../src/game/village';
import { newGame, toDusk, run, STEP } from '../helpers/game';

/** 世界の端から離れた、川と浅瀬のグリッド。 */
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
    g.weather = 'clear'; nextLightFrame(g);
    const lit0 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
    g.weather = 'rain'; nextLightFrame(g);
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

  test('夜明けに天候を決め、川の様子は続くフレームで変え、獣はその後に増やす（夜明けのフレームを軽くする）', () => {
    const g = newGame();
    const d = g.clock.day;
    g.clock.t = dayLen(g.cal, d) + nightLen(g.cal, d) - STEP / 2;
    // 獣を減らしておく（夜明けの仕事で増える。増やすのは川を変えた後）。
    g.animals = g.animals.slice(0, 10);
    g.update(STEP, null);
    expect(g.clock.day).toBe(d + 1);
    expect(g.weatherDay).toBe(d + 1);
    expect(g.animals.length).toBe(10);
    const s = seasonOf(g.cal, g.clock.day);
    const want = s === 3 ? 'frozen' : s === 0 || g.weather === 'storm' ? 'flood' : 'normal';
    // 川を変えるより先に、天候を決めた時に、雪の日の歩みの重さは効いている。
    expect(g.world.snowMul).toBe(g.weather === 'snow' ? 0.85 : 1);
    // 必ず川の様子が変わるように、いまの様子をずらしておく。
    if (g.world.riverMode === want) g.world.setRiverMode(want === 'frozen' ? 'normal' : 'frozen');
    // 次のフレームは木の伐採と育ち。川はまだ変えない。
    g.update(STEP, null);
    expect(g.world.riverMode).not.toBe(want);
    // その次のフレームの終わりに川を変える（同じフレームの住民に、陸のつながりを数え直させない）。獣はまだ増やさない。
    g.update(STEP, null);
    expect(g.world.riverMode).toBe(want);
    expect(g.dawnStage).toBe(2);
    // 歩行グリッドは作り直さない（水のマスだけ直したグリッドが、作り直したグリッドと同じ）。
    expect(g.navDirty).toBe(false);
    const nav = g.world.nav.slice(), owner = g.world.navOwner.slice();
    Village.rebuildNav(g);
    let diff = 0;
    for (let k = 0; k < nav.length; k++) if (nav[k] !== g.world.nav[k] || owner[k] !== g.world.navOwner[k]) diff++;
    expect(diff).toBe(0);
    // 次のフレームで陸のつながりを数え直し、その次のフレームで獣を増やす（重い二つを 1 フレームに重ねない）。
    g.update(STEP, null);
    expect(g.dawnStage).toBe(1);
    const before = g.animals.length;
    g.update(STEP, null);
    expect(g.dawnStage).toBe(0);
    expect(g.animals.length).toBeGreaterThan(before);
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
    const g = newGame();
    g.cal = makeCalendar([5, 5, 5, 8], g.world.history.yearsAgo);
    expect(seasonOf(g.cal, 16)).toBe(3);
    expect(seasonOf(g.cal, 23)).toBe(3);
    expect(seasonOf(g.cal, 24)).toBe(0);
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
