// 空の鎧（設計書 §28）：中身のない古い鎧。構え（100）が残る間は、斬っても傷は 1 割しか通らず構えが削れる（前からでも横からでも）。
// 構えが尽きると膝をついて 3 秒動けず、その間は傷が倍で通る。立ち直ると構えも戻る。倒すと鉄くずが残る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import type { KnightInput } from '../../src/game/knight';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, ARMOR } from '../../src/game/undead';
import { B_BATTLE, B_FARM } from '../../src/world/terrain';
import { newGame, run, noRaids, toDay } from '../helpers/game';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

/** 集落から離れた所に空の鎧を一体置く（騎士は遠くへ）。 */
function armorAt(g: Game): Undead {
  noRaids(g);
  toDay(g);
  g.knight.x = g.home.x - 900; g.knight.y = g.home.y;
  return g.spawnUndead('armor', g.home.x + 900, g.home.y, -1);
}

describe('空の鎧', () => {
  test('体力 120・構え 100。屍者ほどに遅く、一撃は重い', () => {
    expect(USTATS.armor.hp).toBe(120);
    expect(USTATS.armor.guard).toBe(100);
    expect(USTATS.armor.speed).toBeLessThanOrEqual(USTATS.zombie.speed);
    expect(USTATS.armor.dmg).toBeGreaterThan(USTATS.zombie.dmg);
  });

  test('構えが残る間は、斬っても傷は 1 割しか通らず、構えが削れる', () => {
    const g = newGame();
    const u = armorAt(g);
    UndeadSys.strikeArmor(g, u, 30);
    expect(USTATS.armor.hp - u.hp).toBeCloseTo(30 * ARMOR.through, 5);
    expect(u.guard).toBe(USTATS.armor.guard - 30);
    expect(u.staggerT).toBe(0);
  });

  test('構えが尽きると膝をついて 3 秒動けず、その間は傷が倍で通る', () => {
    const g = newGame();
    const u = armorAt(g);
    UndeadSys.strikeArmor(g, u, USTATS.armor.guard);
    expect(u.guard).toBe(0);
    expect(u.staggerT).toBe(ARMOR.down);
    const hp = u.hp;
    UndeadSys.strikeArmor(g, u, 20);
    expect(hp - u.hp).toBe(20 * ARMOR.brokenMul);
  });

  test('立ち直ると、構えも元に戻る', () => {
    const g = newGame();
    const u = armorAt(g);
    UndeadSys.strikeArmor(g, u, USTATS.armor.guard);
    run(g, ARMOR.down + 0.2, { each: keepNight(g) });
    expect(u.staggerT).toBeLessThanOrEqual(0);
    expect(u.guard).toBe(USTATS.armor.guard);
  });

  test('騎士が横や後ろから斬っても、構えで受ける（盾の骸骨兵と違い、回り込んでも通らない）', () => {
    const g = newGame();
    const u = armorAt(g);
    const k = g.knight;
    u.heading = Math.PI / 2; // 騎士と反対の南を向かせ、騎士は背の側（北）から斬る
    k.x = u.x; k.y = u.y - 14; k.facing = Math.PI / 2;
    u.staggerT = 0;
    const input = (): KnightInput => ({ mx: 0, my: 0, aimX: u.x, aimY: u.y, attack: k.action !== 'attack', block: false, dodge: false, swap: false });
    const hold = () => { keepNight(g)(); u.x = g.home.x + 900; u.y = g.home.y; u.cooldown = 9; u.winding = false; };
    run(g, 0.05, { input, each: hold });
    run(g, 1, { each: hold, until: () => k.action !== 'attack' });
    expect(u.guard).toBeLessThan(USTATS.armor.guard);
    expect(USTATS.armor.hp - u.hp).toBeLessThan(USTATS.armor.guard - u.guard);
  });

  test('倒すと鉄くず（鉄 2）が残る。夜明けに崩れた時は残らない', () => {
    const g = newGame();
    const u = armorAt(g);
    const n = g.drops.length;
    UndeadSys.strikeArmor(g, u, USTATS.armor.guard);
    UndeadSys.strikeArmor(g, u, 999);
    expect(u.deadT).toBeGreaterThan(0);
    expect(g.drops.length).toBe(n + 1);
    expect(g.drops[g.drops.length - 1]).toMatchObject({ res: 'iron', amt: ARMOR.iron });
    const v = g.spawnUndead('armor', g.home.x + 950, g.home.y, -1);
    UndeadSys.endNight(g);
    run(g, 7);
    expect(g.undead.includes(v)).toBe(false);
    expect(g.drops.length).toBe(n + 1);
  });

  test('骸骨兵の枠から、古戦場と廃村の群れでは 8% ほどが空の鎧になる。6 日目から、一つの群れに一体まで', () => {
    const g = newGame();
    const N = 4000;
    let battle = 0, ruin = 0, farm = 0, early = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.promoteArmor(g, {}, { biome: B_BATTLE, kind: 'graveyard' }, 7, 'skeleton') === 'armor') battle++;
      if (UndeadSys.promoteArmor(g, {}, { biome: B_FARM, kind: 'ruin' }, 7, 'skeleton') === 'armor') ruin++;
      if (UndeadSys.promoteArmor(g, {}, { biome: B_FARM, kind: 'graveyard' }, 7, 'skeleton') === 'armor') farm++;
      if (UndeadSys.promoteArmor(g, {}, { biome: B_BATTLE }, 5, 'skeleton') === 'armor') early++;
    }
    expect(battle / N).toBeGreaterThan(0.06); expect(battle / N).toBeLessThan(0.1);
    expect(ruin / N).toBeGreaterThan(0.06); expect(ruin / N).toBeLessThan(0.1);
    expect(farm).toBe(0);
    expect(early).toBe(0);
    expect(UndeadSys.promoteArmor(g, {}, { biome: B_BATTLE }, 7, 'zombie')).toBe('zombie');
    const raid = {};
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.promoteArmor(g, raid, { biome: B_BATTLE }, 7, 'skeleton') === 'armor') n++;
    expect(n).toBe(ARMOR.max);
  });
});
