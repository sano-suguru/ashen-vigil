// 文の代わりに見せる物（設計書 §41）：倒した屍者の跡・揺れる鐘・刈り入れ・荒らされた畑。
import { describe, expect, test } from 'vitest';
import * as Undead from '../../src/game/undead';
import * as Places from '../../src/game/settlement';
import { dayLen } from '../../src/game/time';
import * as Residents from '../../src/game/residents';
import * as Ex from '../../src/game/expedition';
import { newGame, noRaids, toDay, jumpToDusk, jumpToDawn } from '../helpers/game';

describe('倒した屍者の跡（§41）', () => {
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
    expect(d.clear).toBeLessThan(dayLen(g.cal, g.clock.day + 1) * 0.5);
    // 二度目の夜明けには、記録からも消える。
    jumpToDusk(g); jumpToDawn(g);
    jumpToDusk(g); jumpToDawn(g);
    expect(g.debris.length).toBe(0);
  });

  test('跡を残しても、ゲームのくじは進まない（同じシードなら同じ成り行き）', () => {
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

describe('揺れる鐘（§41）', () => {
  test('自分の集落の聖堂の鐘が鳴ると、鐘が左右へ揺れ、打ち終えたら収まって外れる', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 3);
    const frames = new Set<number>();
    for (let i = 0; i < 200 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); frames.add(Places.bellFrame(g, s.id)); }
    // 両側へ大きく傾く（1・2 が片側、3・4 が反対側）。
    expect(frames.has(2) && frames.has(4)).toBe(true);
    expect(g.bells.has(s.id)).toBe(false);
    expect(Places.bellFrame(g, s.id)).toBe(0);
  });

  test('人が鳴らした鐘の揺れの最中に、ひとりでに鳴る鐘が来たら、揺れが収まってから揺らす', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 3);
    Places.swingBell(g, s, 1, true);
    expect(g.bells.get(s.id)!.cold).toBe(false);
    let sawCold = false;
    for (let i = 0; i < 400 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); if (g.bells.get(s.id)?.cold) sawCold = true; }
    expect(sawCold).toBe(true);
  });

  test('ひとりでに鳴る鐘は、小さく揺れる（大きく傾かない）', () => {
    const g = newGame();
    const s = g.home;
    Places.swingBell(g, s, 3, true);
    const frames = new Set<number>();
    for (let i = 0; i < 300 && g.bells.has(s.id); i++) { Places.stepBells(g, 0.05); frames.add(Places.bellFrame(g, s.id)); }
    expect(frames.has(1) || frames.has(3)).toBe(true);
    expect(frames.has(2) || frames.has(4)).toBe(false);
  });
});

describe('刈り入れ・荒らされた畑（§41）', () => {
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
    // 荒らされるのは三割の確率なので、何晩か重ねる。
    for (let i = 0; i < 8; i++) Ex.trampleOutsideFarms(g, s, 10);
    expect(farms.some((b) => b.trampledDay === g.clock.day)).toBe(true);
    expect(g.log.length - before).toBeLessThanOrEqual(8);
  });
});
