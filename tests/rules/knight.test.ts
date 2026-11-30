// 騎士：倒れる・落とす・目覚める・歩み・運べる上限・作業（設計書 §5・§14・§17・§19）。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import { KNIGHT, priestHeal } from '../../src/game/knight';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport, toDay, knockDown, nearestRuin, walk, fieldSpot } from '../helpers/game';

describe('倒れる・目覚める', () => {
  test('昼に倒れると、運んでいた物をその場に落とし、昼に倒れたと覚える', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    teleport(g, ruin.x - ruin.r - 60, ruin.y);
    g.undead = [];
    g.knight.carrying = { iron: Ex.CARRY_MAX };
    const x = g.knight.x, y = g.knight.y;
    expect(knockDown(g)).toBe(true); // S2-07 倒れた
    // S2-08 運んでいた鉄を落とした
    expect(Ex.carried(g)).toBe(0);
    expect(g.drops).toHaveLength(1);
    expect(g.drops[0].amt).toBe(Ex.CARRY_MAX);
    expect(Math.hypot(g.drops[0].x - x, g.drops[0].y - y)).toBeLessThan(40);
    expect(g.knight.downByDay).toBe(true); // S2-09 昼に倒れたと覚えている
  });

  test('昼に倒れると、その日の夕方に縛られた聖堂で目覚める', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    teleport(g, ruin.x - ruin.r - 60, ruin.y);
    g.undead = [];
    expect(knockDown(g)).toBe(true);
    const day = g.clock.day;
    run(g, dayLen(day) + 5, { keepKnight: false, until: () => !g.knight.dead });
    // S2-10 夕方に聖堂で目覚めた
    expect(g.knight.dead).toBe(false);
    expect(g.night).toBe(true);
    expect(g.clock.day).toBe(day);
    const ch = g.chapel!;
    expect(Math.hypot(g.knight.x - ch.doorX, g.knight.y - ch.doorY)).toBeLessThan(30);
  });

  test('聖堂を移す儀式の後に倒れると、移った聖堂で目覚める', () => {
    const g = newGame();
    const camp = g.settlements.find((s) => s !== g.home && s.knightId == null)!;
    toDay(g);
    teleport(g, camp.x, camp.y + 40);
    Ex.startRite(g, camp);
    run(g, Ex.RITE_TIME + 0.5);
    expect(g.boundSid).toBe(camp.id);
    g.undead = [];
    expect(knockDown(g)).toBe(true); // S3-30 倒れた
    run(g, dayLen(g.clock.day) + 5, { keepKnight: false, until: () => !g.knight.dead });
    // S3-31 移った聖堂で目覚める
    const ch = g.chapel!;
    expect(g.knight.dead).toBe(false);
    expect(Math.hypot(g.knight.x - ch.doorX, g.knight.y - ch.doorY)).toBeLessThan(30);
  });
});

describe('歩み', () => {
  test('沼では騎士の歩みが遅い', () => {
    // S4-21
    const g = newGame();
    const w = g.world;
    let spot: { x: number; y: number } | null = null;
    for (let i = 0; i < 200000 && !spot; i++) {
      const x = 100 + ((i * 7919) % 5900), y = 100 + ((i * 104729) % 2850);
      if (w.groundAt(x, y) === 9 && w.nav[w.cellOf(x, y)] === 0 && w.nav[w.cellOf(x + 40, y)] === 0 && w.groundAt(x + 40, y) === 9) spot = { x, y };
    }
    expect(spot, '沼の地面が見つからない').not.toBeNull();
    teleport(g, spot!.x, spot!.y);
    const x0 = g.knight.x;
    run(g, 0.5, { input: () => walk(g, 1, 0) });
    const moved = g.knight.x - x0;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(KNIGHT.speed * 0.5 * 0.85);
  });
});

describe('運ぶ・作業', () => {
  test('瓦礫を漁ると鉄を運べ、上限（10）に達したらもう漁れない', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    const piles = g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id);
    for (const { p, i } of piles.slice(0, 4)) {
      g.undead = [];
      teleport(g, p.x, p.y + 6);
      g.undead = [];
      expect(Ex.startSalvage(g, i)).toBeNull();
      run(g, Ex.SALVAGE_TIME + 0.5, { each: () => { g.undead = []; } });
    }
    expect(Ex.CARRY_MAX).toBe(10); // 設計書 §5：騎士が運べる鉄は 10 まで
    expect(Ex.carried(g)).toBe(10); // S2-04 鉄を運べる（上限まで）
    expect(Ex.startSalvage(g, piles[5].i)).not.toBeNull(); // S2-05 上限なら漁れない
  });

  test('沼に薬草が生えていて、摘める', () => {
    // S4-23
    const g = newGame();
    toDay(g);
    const i = g.world.props.findIndex((p) => p.kind === 'herb' && p.amount > 0);
    expect(i).toBeGreaterThanOrEqual(0); // S4-22 沼に薬草が生えている
    const hp = g.world.props[i];
    teleport(g, hp.x, hp.y + 4);
    g.undead = [];
    expect(Ex.startHerb(g, i)).toBeNull();
    run(g, Ex.HERB_TIME + 0.3, { each: () => { g.undead = []; } });
    expect(g.knight.carrying.herb ?? 0).toBe(1);
  });

  test('亡骸を担いでいる間は、ほかの物を拾えない', () => {
    // S5-13
    const g = newGame();
    toDay(g);
    const v = g.rOf(g.home).find((r) => r.age >= 15 && r.job !== 'priest')!;
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    const spot = fieldSpot(g, g.home, 600);
    c.x = spot.x; c.y = spot.y; c.sid = -1;
    teleport(g, c.x, c.y);
    expect(Funeral.shoulder(g, c)).toBeNull();
    const herbI = g.world.props.findIndex((p) => p.kind === 'herb' && p.amount > 0);
    expect(Ex.startHerb(g, Math.max(0, herbI))).not.toBeNull();
    expect(Ex.startSalvage(g, 0)).not.toBeNull();
    expect(Ex.takeFood(g, g.home, 1)).toContain('亡骸');
  });
});

describe('傷を癒す', () => {
  test('薬草があると司祭の治療がよく効く', () => {
    // S4-25
    const g = newGame();
    g.home.stock.herb = 1;
    g.knight.hp = 10;
    g.knight.healedDay = 0;
    const msg = priestHeal(g, g.home);
    expect(g.knight.hp).toBeGreaterThan(70);
    expect(msg).toContain('薬草');
  });

  test('薬草がない時の治療は、薬草がある時ほど効かない', () => {
    // S4-25（裏側）
    const g = newGame();
    g.home.stock.herb = 0;
    g.knight.hp = 10;
    g.knight.healedDay = 0;
    const msg = priestHeal(g, g.home);
    expect(g.knight.hp).toBeLessThanOrEqual(70);
    expect(msg).not.toContain('薬草');
  });
});
