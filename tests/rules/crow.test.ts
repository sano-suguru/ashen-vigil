// 屍喰い鴉（設計書 §28）：弔われない亡骸が 30 秒ほど野ざらしになると、三〜五羽の群れが降りてくる（昼でも夜でも）。
// 亡骸をついばむと、その晩に起き上がる。亡骸のまわりに来た者へ急降下してつつく（感染しない）。
// 一羽は一太刀で落ち、斬られると残りは散って舞う。亡骸が弔われると飛び去る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Corpse, Undead } from '../../src/game/types';
import * as UndeadSys from '../../src/game/undead';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import { USTATS, CROW } from '../../src/game/undead';
import { BODY } from '../../src/game/body';
import { newGame, run, addAdults, noRaids, toDay, toDusk } from '../helpers/game';

/** 集落から離れた野に、弔われていない亡骸を置く（主人公は少し離れた所に）。 */
function bareCorpse(g: Game, dx = 900, dy = 0): Corpse {
  const [r] = addAdults(g, g.home, 1);
  r.task = null; r.inside = null;
  // 野の、場所（町の跡・墓所など）の外で、人が立てる所（亡骸とそのまわり 40）に置く。
  let x = g.home.x + dx;
  const y = g.home.y + dy;
  const clear = (x: number) => !g.world.sites.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 60) && [0, 30, -30].every((o) => Residents.canStand(g, x + o, y));
  for (let k = 0; k < 40 && !clear(x); k++) x += 40;
  r.x = x; r.y = y;
  r.alive = false;
  g.body.x = x - 300; g.body.y = g.home.y;
  return Funeral.addCorpse(g, r, false);
}

const crowsOf = (g: Game, c: Corpse): Undead[] => g.undead.filter((u) => u.kind === 'crow' && u.flock === c.id && u.deadT <= 0);

describe('屍喰い鴉', () => {
  test('一羽は弱く、主人公の一太刀で落ちる', () => {
    expect(USTATS.crow.hp).toBe(8);
    expect(BODY.damage).toBeGreaterThanOrEqual(USTATS.crow.hp);
  });

  test('亡骸が 30 秒ほど野ざらしになると、昼でも三〜五羽の群れが降りてくる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    run(g, CROW.wait - 2);
    expect(crowsOf(g, c).length).toBe(0);
    run(g, 3);
    const n = crowsOf(g, c).length;
    expect(n).toBeGreaterThanOrEqual(CROW.min);
    expect(n).toBeLessThanOrEqual(CROW.max);
  });

  test('夜明けの光でも崩れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    const flock = UndeadSys.spawnFlock(g, c, 4);
    UndeadSys.endNight(g);
    run(g, 3);
    expect(flock.every((u) => u.burnT === 0 && u.deadT <= 0)).toBe(true);
  });

  test('一つの集落のまわりに群れは三つまで', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const cs = [0, 1, 2, 3].map((i) => bareCorpse(g, 900, -300 + i * 200));
    run(g, CROW.wait + 1);
    expect(cs.filter((c) => crowsOf(g, c).length > 0).length).toBe(CROW.flocks);
  });

  test('ついばまれた亡骸は傷み、翌晩ではなくその晩に起き上がる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    expect(c.riseDay).toBe(g.clock.day + 1);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 45, { until: () => !!c.rotted });
    expect(c.rotted).toBe(true);
    expect(c.riseDay).toBe(g.clock.day);
  });

  test('夜についばまれて傷めば、その場で起き上がる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    toDusk(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 45, { until: () => !!c.rotted, each: () => { for (const u of g.undead) u.burnT = 0; } });
    expect(c.rotted).toBe(true);
    expect(g.corpses.includes(c)).toBe(false);
    expect(g.undead.some((u) => u.kind === 'zombie' && u.rid === c.rid)).toBe(true);
  });

  test('亡骸のまわりに来た住民に急降下してつつく。一撃は弱く、噛まないので感染しない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    // 一撃の強さを一コマの減りで測るので、鴉は一羽にする（群れだと二羽が同じコマにつつくことがある）。
    const flock = UndeadSys.spawnFlock(g, c, 1);
    // 舞い降りてくる遠さはくじで決まるので、亡骸の上まで来た所から始める。
    for (const u of flock) { u.cooldown = 0; u.x = c.x; u.y = c.y - 20; }
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    let worst = 0, last = 100;
    run(g, 4, {
      each: () => {
        r.x = c.x + 30; r.y = c.y; r.task = null; r.inside = null;
        worst = Math.max(worst, last - r.hp); last = r.hp;
      },
    });
    expect(r.hp).toBeLessThan(100);
    expect(r.alive).toBe(true);
    expect(worst).toBeLessThanOrEqual(CROW.hit);
    expect(r.infectedDay).toBeUndefined();
  });

  test('亡骸から離れた者は襲わない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    // 一撃の強さを一コマの減りで測るので、鴉は一羽にする（群れだと二羽が同じコマにつつくことがある）。
    const flock = UndeadSys.spawnFlock(g, c, 1);
    for (const u of flock) u.cooldown = 0;
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    run(g, 4, { each: () => { r.x = c.x + CROW.r + 30; r.y = c.y; r.task = null; r.inside = null; } });
    expect(r.hp).toBe(100);
  });

  test('一羽が斬られると、群れの残りは散って高く舞い、しばらくして亡骸へ戻る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    const flock = UndeadSys.spawnFlock(g, c, 4);
    run(g, 8);
    UndeadSys.damageUndead(g, flock[0], BODY.damage, 0, 0);
    expect(flock[0].deadT).toBeGreaterThan(0);
    const rest = flock.slice(1);
    expect(rest.every((u) => (u.scatterT ?? 0) > 0)).toBe(true);
    run(g, 1.5);
    expect(rest.every((u) => (u.fly ?? 0) > 20)).toBe(true);
    run(g, CROW.scatter + 4);
    expect(rest.every((u) => (u.scatterT ?? 0) <= 0)).toBe(true);
    expect(rest.every((u) => Math.hypot(u.x - c.x, u.y - c.y) < 30)).toBe(true);
  });

  test('亡骸が担がれると、群れは飛び去っていなくなる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 3);
    g.body.x = c.x; g.body.y = c.y;
    expect(Funeral.shoulder(g, c)).toBeNull();
    run(g, CROW.leave + 1);
    expect(crowsOf(g, c).length).toBe(0);
  });

  test('亡骸が弔われてなくなると、群れは飛び去る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 3);
    g.corpses = g.corpses.filter((o) => o !== c);
    run(g, CROW.leave + 1);
    expect(crowsOf(g, c).length).toBe(0);
  });
});
