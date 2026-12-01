// 弔い鐘（設計書 §28）：墓所と集落の間に現れ、動かず攻撃しない。20 秒ごとに鳴り、そのたびに地面から屍者を二体呼び寄せる（一晩に 12 体まで）。
// 番の屍者が三体付く。壊すまで鳴り続け、夜明けに沈んで消える。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, BELL } from '../../src/game/undead';
import { ringR } from '../../src/game/ring';
import { newGame, run, noRaids, toDay } from '../helpers/game';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

/** 集落から東へ 900 の所を墓所として、鐘を出す（騎士は西の遠くに）。 */
function bellOut(g: Game): Undead {
  noRaids(g);
  toDay(g);
  g.knight.x = g.home.x - 900; g.knight.y = g.home.y;
  return UndeadSys.spawnBell(g, g.home, { x: g.home.x + 900, y: g.home.y });
}

const called = (g: Game, b: Undead) => g.undead.filter((u) => u.kind === 'zombie' && u.anchor == null && u.deadT <= 0 && u.siteId === b.siteId);

describe('弔い鐘', () => {
  test('体力 200。動かず、攻撃しない', () => {
    expect(USTATS.bell.hp).toBe(200);
    expect(USTATS.bell.speed).toBe(0);
    expect(USTATS.bell.dmg).toBe(0);
  });

  test('墓所と集落の間、柵から 250〜350 ほど外に現れ、番の屍者が三体付く', () => {
    const g = newGame();
    const b = bellOut(g);
    const d = Math.hypot(b.x - g.home.x, b.y - g.home.y) - ringR(g.home);
    expect(d).toBeGreaterThan(BELL.near - 90);
    expect(d).toBeLessThan(BELL.far + 90);
    expect(b.x).toBeGreaterThan(g.home.x); // 墓所の側
    const guards = g.undead.filter((u) => u.anchor && u.anchor.x === b.x && u.anchor.y === b.y);
    expect(guards.length).toBe(BELL.guards);
  });

  test('20 秒ごとに鳴る。鳴る前の 2 秒は揺れて、鳴ると地面から屍者が二体這い出し、集落へ向かう', () => {
    const g = newGame();
    const b = bellOut(g);
    const x0 = b.x, y0 = b.y;
    run(g, BELL.every - BELL.warn + 0.5, { each: keepNight(g) });
    expect(UndeadSys.bellSwinging(b)).toBe(true);
    expect(called(g, b).length).toBe(0);
    run(g, BELL.warn, { each: keepNight(g) });
    const zs = called(g, b);
    expect(zs.length).toBe(BELL.call);
    expect(zs.every((z) => z.rising && z.sid === g.home.id)).toBe(true);
    expect(UndeadSys.bellSwinging(b)).toBe(false);
    // 這い出した屍者は、起き上がると集落へ向かう
    const d0 = Math.hypot(zs[0].x - g.home.x, zs[0].y - g.home.y);
    run(g, BELL.rise + 4, { each: keepNight(g) });
    expect(Math.hypot(zs[0].x - g.home.x, zs[0].y - g.home.y)).toBeLessThan(d0 - 10);
    expect(b.x).toBe(x0); expect(b.y).toBe(y0);
  });

  test('一晩に呼び寄せるのは 12 体まで', () => {
    const g = newGame();
    const b = bellOut(g);
    for (let i = 0; i < 9; i++) { b.tollT = BELL.every; UndeadSys.update(g, 1 / 30); }
    expect(b.called).toBe(BELL.max);
  });

  test('そばに立っても攻撃しない', () => {
    const g = newGame();
    const b = bellOut(g);
    g.undead = g.undead.filter((u) => u === b);
    g.knight.x = b.x + 10; g.knight.y = b.y;
    const hp = g.knight.hp;
    run(g, 3, { keepKnight: false, each: keepNight(g) });
    expect(g.knight.hp).toBe(hp);
  });

  test('斬っても呼び寄せない。壊すともう鳴らない', () => {
    const g = newGame();
    const b = bellOut(g);
    UndeadSys.damageUndead(g, b, 30, 0, 0);
    expect(b.called).toBe(0);
    expect(b.tollT).toBe(0);
    UndeadSys.damageUndead(g, b, 999, 0, 0);
    expect(b.deadT).toBeGreaterThan(0);
    run(g, BELL.every + 1, { each: keepNight(g) });
    expect(called(g, b).length).toBe(0);
  });

  test('夜明けには地に沈んで消える', () => {
    const g = newGame();
    const b = bellOut(g);
    UndeadSys.endNight(g);
    run(g, 6);
    expect(g.undead.includes(b)).toBe(false);
  });

  test('墓所から来る群れがある夜の 1 割ほどに出る。7 日目から、一夜に一つまで', () => {
    const g = newGame();
    const grave = [{ kind: 'graveyard', x: 0, y: 0 }, { kind: 'ruin', x: 9, y: 9 }];
    const ruin = [{ kind: 'ruin', x: 9, y: 9 }];
    const N = 4000;
    let n = 0, none = 0, early = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.bellRoll(g, {}, grave, 8)) n++;
      if (UndeadSys.bellRoll(g, {}, ruin, 8)) none++;
      if (UndeadSys.bellRoll(g, {}, grave, 6)) early++;
    }
    expect(n / N).toBeGreaterThan(0.07); expect(n / N).toBeLessThan(0.13);
    expect(none).toBe(0);
    expect(early).toBe(0);
    const raid = {};
    let once = 0;
    for (let i = 0; i < 200; i++) if (UndeadSys.bellRoll(g, raid, grave, 8)) once++;
    expect(once).toBeLessThanOrEqual(1);
  });
});
