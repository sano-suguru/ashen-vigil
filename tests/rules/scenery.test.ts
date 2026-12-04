// 文の代わりに見せる物（設計書 §40）：倒した屍者の跡・鐘の音の輪。
import { describe, expect, test } from 'vitest';
import * as Undead from '../../src/game/undead';
import * as Places from '../../src/game/settlement';
import { dayLen } from '../../src/game/time';
import * as Residents from '../../src/game/residents';
import * as Ex from '../../src/game/expedition';
import { newGame, noRaids, toDay, jumpToDusk, jumpToDawn } from '../helpers/game';

describe('倒した屍者の跡（§40）', () => {
  test('手で倒した屍者は骨を残し、次の日のうちに片付いて消える', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'skeleton', g.body.x + 40, g.body.y, 0);
    Undead.damageUndead(g, u, 9999, g.body.x, g.body.y);
    expect(g.debris.length).toBe(1);
    const d = g.debris[0];
    expect(d.bone).toBe(true);
    // 片付く時刻は次の日の朝のうち。
    expect(d.clear).toBeGreaterThan(0);
    expect(d.clear).toBeLessThan(dayLen(g.clock.day + 1) * 0.5);
    // 二度目の夜明けには、記録からも消える。
    jumpToDusk(g); jumpToDawn(g);
    jumpToDusk(g); jumpToDawn(g);
    expect(g.debris.length).toBe(0);
  });

  test('跡を残しても、ゲームのくじは進まない（同じ種なら同じ成り行き）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = Undead.spawn(g, 'zombie', g.body.x + 40, g.body.y, 0);
    const before = g.rng.state;
    Undead.damageUndead(g, u, 9999, g.body.x, g.body.y);
    expect(g.debris.length).toBe(1);
    expect(g.rng.state).toEqual(before);
  });
});

describe('鐘の音の輪（§40）', () => {
  test('自分の集落の聖堂の鐘が鳴ると、鐘楼から打つ数だけの音の輪が広がる', () => {
    const g = newGame();
    const n = g.fx.length;
    Places.pealFx(g, g.home, 3);
    const f = g.fx[n];
    expect(f.kind).toBe('peal');
    expect(f.angle).toBe(3);
    expect(Math.hypot(f.x - Places.chapelOf(g, g.home)!.x, f.y - Places.chapelOf(g, g.home)!.y)).toBeLessThan(80);
  });
});

describe('刈り入れ・荒らされた畑（§40）', () => {
  test('刈り入れた瞬間に、刈った穂が舞う', () => {
    const g = newGame();
    const n = g.fx.length;
    Residents.harvestFx(g, g.home.x, g.home.y);
    expect(g.fx.slice(n).some((f) => f.kind === 'chips' && f.color === 'straw')).toBe(true);
  });

  test('柵の外の畑が荒らされると足跡の日が残り、できごとは一晩に一行だけ', () => {
    const g = newGame();
    const s = g.home;
    const farms = [0, 1, 2, 3, 4, 5].map((i) => g.addBuilding(s, 'farm', s.x + 600 + i * 50, s.y + 600, 0, true));
    for (const b of farms) { b.progress = 1; b.growth = 1; }
    const before = g.log.length;
    // 荒らされるのは三割の見込みなので、何晩か重ねる。
    for (let i = 0; i < 8; i++) Ex.trampleOutsideFarms(g, s, 10);
    expect(farms.some((b) => b.trampledDay === g.clock.day)).toBe(true);
    expect(g.log.length - before).toBeLessThanOrEqual(8);
  });
});
