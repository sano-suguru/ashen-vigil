// 主人公の一撃（src/game/body.ts の swingHit）：槍は幅を狭く遠くまで突き、剣・道具は広く薙ぐ（設計書 §38）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import { BODY, comboStep } from '../../src/game/body';
import { noRaids, toDay } from '../helpers/game';

function hero(job: 'watchman' | 'farmer'): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25; r.job = job; Hero.refreshBody(g);
  g.undead.length = 0;
  return g;
}

/** 主人公の向きから角度 ang・距離 d に屍者を置いて一振りし、当たったか。 */
function hits(g: Game, ang: number, d: number): boolean {
  const k = g.body;
  k.facing = 0; k.stamina = 100;
  const u = g.spawnUndead('zombie', k.x + Math.cos(ang) * d, k.y + Math.sin(ang) * d, -1);
  u.hp = 1e5;
  const hp = u.hp;
  // 当たる直前から 1 フレームだけ進める（屍者が歩み寄って間合いが変わらないように）。
  k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
  g.update(1 / 30, null);
  const hit = u.hp < hp;
  g.undead.length = 0;
  return hit;
}

describe('槍と剣の届き方', () => {
  test('見張り生まれの主人公は槍：正面なら剣より遠くまで届き、斜めには届かない', () => {
    const g = hero('watchman');
    expect(Hero.weaponOf(g).kind).toBe('spear');
    expect(hits(g, 0, BODY.attackRange + 7)).toBe(true); // 剣では届かない所
    expect(hits(g, 0.8, 24)).toBe(false); // 剣なら当たる斜め
    expect(hits(g, 0.3, 24)).toBe(true);
  });

  test('仕事道具（と剣）は広く薙ぐ：斜めにも当たり、槍ほど遠くへは届かない', () => {
    const g = hero('farmer');
    expect(Hero.weaponOf(g).kind).toBe('tool');
    expect(hits(g, 0.8, 24)).toBe(true);
    expect(hits(g, 0, BODY.attackRange + 7)).toBe(false);
  });
});

describe('当たりの手応え（§38）', () => {
  test('当たった敵は、打たれた向きへ一度にではなく数フレームかけて滑り、0.3 秒ほどで止まる', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1e5;
    const x0 = u.x;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    const x1 = u.x;
    expect(x1 - x0).toBeLessThan(8 * comboStep(g).knock); // 当たったフレームで全部は動かない（仕事道具は重い一振りで、押し戻しも大きい。§44）
    const xs: number[] = [];
    for (let i = 0; i < 10; i++) { g.update(1 / 30, null); xs.push(u.x); }
    expect(xs[2]).toBeGreaterThan(x1 + 2); // 続くフレームで滑る
    expect(u.kbX).toBeUndefined(); // 止まった
  });

  test('止めの一撃でも、亡骸は打たれた向きへ滑り、打たれた光は引く（倒れた後も白いままにならない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1;
    const x0 = u.x;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    expect(u.deadT).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) g.update(1 / 30, null);
    expect(u.x).toBeGreaterThan(x0 + 4);
    expect(u.hurtT).toBe(0);
  });

  test('当たりの閃きは当たり方で形を変える：剣・道具は斬る、槍は突く。血は打った向きへ飛び、地面に跡が残る', () => {
    for (const [job, style] of [['farmer', 'cut'], ['watchman', 'pierce']] as const) {
      const g = hero(job);
      const k = g.body;
      k.facing = 0; k.stamina = 100;
      const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
      u.hp = 1e5;
      g.fx.length = 0;
      k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
      g.update(1 / 30, null);
      const imp = g.fx.find((f) => f.kind === 'impact')!;
      expect(imp.style).toBe(style);
      expect(Math.abs(imp.angle!)).toBeLessThan(0.3); // 主人公から敵へ（右）
      expect(g.fx.find((f) => f.kind === 'blood')?.angle).toBeCloseTo(imp.angle!, 5);
      expect(g.fx.some((f) => f.kind === 'stain')).toBe(true);
    }
  });

  test('主人公の一撃が当たるとヒットストップを求め、外れたら求めない。止めるのは描画側で、世界の進みはそのまま', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    expect(g.hitStop).toBe(0);
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1e5;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    const t = g.clock.t;
    g.update(1 / 30, null);
    expect(g.hitStop).toBeGreaterThan(0);
    g.update(1 / 30, null);
    expect(g.clock.t).toBeGreaterThan(t);
  });
});
