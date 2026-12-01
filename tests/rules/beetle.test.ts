// 墓虫（設計書 §28）：墓所の土から湧く大きな甲虫の群れ。人より建物を狙い、土台をかじる。噛みつきは盾で受けられない。
// 一匹は一太刀で潰れ、騎士の一振りは届く所の虫をまとめて潰す。墓が多いのに墓守のいない集落では、夜に墓地から湧く。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building } from '../../src/game/types';
import type { KnightInput } from '../../src/game/knight';
import * as UndeadSys from '../../src/game/undead';
import * as Funeral from '../../src/game/funeral';
import { USTATS, BEETLE } from '../../src/game/undead';
import { KNIGHT } from '../../src/game/knight';
import { GRAVE_SLOTS } from '../../src/game/buildings';
import { newGame, run, addAdults, noRaids, toDay } from '../helpers/game';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };
const beetles = (g: Game) => g.undead.filter((u) => u.kind === 'beetle' && u.deadT <= 0);

/** 集落の建物（家など、柵でない物）のそばに群れを出す（騎士は遠くへ）。 */
function swarmAtHouse(g: Game, n = 8): { b: Building } {
  noRaids(g);
  toDay(g);
  g.knight.x = g.home.x - 900; g.knight.y = g.home.y;
  const b = g.bOf(g.home).find((o) => o.type === 'house' && o.progress >= 1)!;
  UndeadSys.spawnSwarm(g, g.home, { x: b.doorX, y: b.doorY + 10 }, n);
  return { b };
}

describe('墓虫', () => {
  test('一匹は一太刀で潰れるほど弱く、屍者の倍ほど速い', () => {
    expect(USTATS.beetle.hp).toBeLessThan(KNIGHT.damage);
    expect(USTATS.beetle.speed).toBeGreaterThanOrEqual(USTATS.zombie.speed * 1.8);
  });

  test('人より建物を狙い、取りついて土台をかじる', () => {
    const g = newGame();
    const { b } = swarmAtHouse(g);
    const hp = b.hp;
    run(g, 6, { each: keepNight(g) });
    expect(b.hp).toBeLessThan(hp - BEETLE.gnaw * 8);
  });

  test('南から一匹で来た虫も、戸口に着けば土台をかじる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    g.knight.x = g.home.x - 900; g.knight.y = g.home.y;
    const b = g.bOf(g.home).find((o) => o.type === 'house' && o.progress >= 1)!;
    UndeadSys.spawnSwarm(g, g.home, { x: b.doorX, y: b.doorY + 30 }, 1);
    const hp = b.hp;
    run(g, 6, { each: keepNight(g) });
    expect(b.hp).toBeLessThan(hp);
  });

  test('すぐそばの騎士には噛みつき、盾で構えていても受けられない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const k = g.knight;
    const [u] = UndeadSys.spawnSwarm(g, g.home, { x: g.home.x + 900, y: g.home.y }, 1);
    k.x = u.x - 8; k.y = u.y; k.facing = 0;
    const hp = k.hp, st = k.stamina;
    run(g, 0.3, { keepKnight: false, each: () => { keepNight(g)(); k.blocking = true; k.facing = 0; k.invulnT = 0; u.x = k.x + 8; u.y = k.y; } });
    expect(hp - k.hp).toBeGreaterThan(USTATS.beetle.dmg * 0.5);
    expect(k.stamina).toBeGreaterThanOrEqual(st);
  });

  test('噛まれた住民は感染しない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [u] = UndeadSys.spawnSwarm(g, g.home, { x: g.home.x + 900, y: g.home.y }, 1);
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    g.knight.x = g.home.x - 900;
    run(g, 3, { each: () => { keepNight(g)(); r.x = u.x + 6; r.y = u.y; r.task = null; r.inside = null; } });
    expect(r.hp).toBeLessThan(100);
    expect(r.infectedDay).toBeUndefined();
  });

  test('騎士の一振りは、届く所の虫をまとめて潰す', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const k = g.knight;
    const x = g.home.x + 900, y = g.home.y;
    k.x = x; k.y = y; k.facing = 0;
    const sw = UndeadSys.spawnSwarm(g, g.home, { x: x + 12, y }, 3);
    sw.forEach((u, i) => { u.x = x + 12; u.y = y - 4 + i * 4; u.cooldown = 99; });
    const input = (): KnightInput => ({ mx: 0, my: 0, aimX: x + 20, aimY: y, attack: k.action !== 'attack', block: false, dodge: false, swap: false });
    // 虫が這い去らないよう、その場に留めて斬る。
    const hold = () => { for (const u of sw) { u.cooldown = 99; u.staggerT = 5; } };
    run(g, 0.05, { input, each: hold });
    run(g, 0.8, { each: hold });
    expect(sw.filter((u) => u.deadT > 0).length).toBeGreaterThanOrEqual(2);
  });

  test('墓所から来る群れの屍者の枠の 1 割ほどが、六〜十匹の群れになる。4 日目から、一つの襲撃に二つまで', () => {
    const g = newGame();
    const N = 4000;
    let grave = 0, ruin = 0, early = 0;
    const sizes = new Set<number>();
    for (let i = 0; i < N; i++) {
      const n = UndeadSys.swarmSize(g, {}, { kind: 'graveyard' }, 5);
      if (n) { grave++; sizes.add(n); }
      if (UndeadSys.swarmSize(g, {}, { kind: 'ruin' }, 5)) ruin++;
      if (UndeadSys.swarmSize(g, {}, { kind: 'graveyard' }, 3)) early++;
    }
    expect(grave / N).toBeGreaterThan(0.07); expect(grave / N).toBeLessThan(0.13);
    expect(ruin).toBe(0);
    expect(early).toBe(0);
    expect(Math.min(...sizes)).toBe(BEETLE.min);
    expect(Math.max(...sizes)).toBe(BEETLE.most);
    const raid = {};
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.swarmSize(g, raid, { kind: 'graveyard' }, 5)) n++;
    expect(n).toBe(BEETLE.max);
  });

  test('墓が 6 つ以上あって墓守のいない集落では、三晩に一度ほど墓地から湧く。墓守がいれば湧かない', () => {
    const g = newGame();
    const gp = Funeral.graveplots(g, g.home)[0];
    gp.graves = [];
    for (const r of g.rOf(g.home)) if (r.job === 'gravekeeper') r.job = null as never;
    // 墓が少なければ湧かない
    gp.graves.push(-99, -99, -99);
    expect(UndeadSys.graveSwarmAt(g, g.home)).toBeNull();
    while (gp.graves.length < Math.min(BEETLE.graves, GRAVE_SLOTS)) gp.graves.push(-99);
    let n = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) if (UndeadSys.graveSwarmAt(g, g.home)) n++;
    expect(n / N).toBeGreaterThan(0.27); expect(n / N).toBeLessThan(0.4);
    const [keeper] = addAdults(g, g.home, 1);
    keeper.job = 'gravekeeper';
    for (let i = 0; i < 300; i++) expect(UndeadSys.graveSwarmAt(g, g.home)).toBeNull();
  });

  test('夜明けには土に潜って消える', () => {
    const g = newGame();
    swarmAtHouse(g, 5);
    UndeadSys.endNight(g);
    run(g, 0.5);
    expect(beetles(g).length).toBe(0);
  });
});
