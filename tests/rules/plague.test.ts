// 疫病の塊（主の系統の二つ目。設計書 §51）：世界に一つ・番人を出さず膨れ屍を生む・近い者を腹の腕で掴んで引き寄せる・
// 離れた者にのしかかる（盾で受けられない）・受けても打たれても感染しうる・剣で斬ると瘴気が漏れ、松明で焼けば漏れない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Hero from '../../src/game/hero';
import { PLAGUE, damageUndead, strikeByHero } from '../../src/game/undead';
import { newGame, run, teleport, toDay, idle, guardsOf } from '../helpers/game';
import { N_FREE } from '../../src/world/world';

/** 塊を起こす（疫病の町の穢れの元のそばへ行き、起きた塊を返す）。 */
function wake(g: Game): { s: Site; u: Undead } {
  toDay(g);
  const s = Ex.plagueSite(g)!;
  teleport(g, s.sourceX, s.sourceY + 60);
  run(g, 0.5);
  return { s, u: Ex.lordOf(g, s.id)! };
}

/** 主人公を塊の正面 d に、塊の方を向けて置き、塊の動きを止めておく。間がひらけている向きを選ぶ（のしかかりは物を越えない）。 */
function face(g: Game, u: Undead, d: number): void {
  const w = g.world, open = (a: number) => { for (let t = 0; t <= d + 10; t += 4) if (w.nav[w.cellOf(u.x + Math.cos(a) * t, u.y + Math.sin(a) * t)] !== N_FREE) return false; return true; };
  const a = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.PI / 2 + (i * Math.PI) / 4).find(open) ?? Math.PI / 2;
  g.body.x = u.x + Math.cos(a) * d; g.body.y = u.y + Math.sin(a) * d; g.body.facing = a + Math.PI;
  u.heading = a; u.grabT = 0; u.slamT = 0; u.landT = 0; u.cooldown = 0; u.spawnT = 99;
  g.undead = g.undead.filter((o) => o === u || o.leash !== u.leash);
}

/** 確率を一時的に変えて試す（モジュールの値なので、終わりに戻す）。 */
function withInfect<T>(v: number, f: () => T): T {
  const was = PLAGUE.infect;
  PLAGUE.infect = v;
  try { return f(); } finally { PLAGUE.infect = was; }
}

describe('疫病の塊', () => {
  test('世界に一つだけ、疫病で落ちた町の跡にいて、町の名で「〜に積まれた者たち」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.plagueSite(g)!;
    expect(s.source?.cause).toBe('plague');
    expect(Ex.plagueSite(newGame())?.id).toBe(s.id);
    expect(Ex.lordName(g, s)).toMatch(/に積まれた者たち$/);
  });

  test('ほかの疫病の町の跡を浄めても、塊の場所は移らない。塊の場所を浄めると、塊はもういない', () => {
    const g = newGame();
    const s = Ex.plagueSite(g)!;
    const others = g.world.sites.filter((o) => o !== s && o.kind === 'ruin' && o.source?.cause === 'plague');
    expect(others.length).toBeGreaterThan(0);
    for (const o of others) {
      o.purified = true; g.siteState[o.id].everPurified = true;
      expect(Ex.plagueSite(g)).toBe(s);
      o.purified = false; g.siteState[o.id].everPurified = false;
    }
    s.purified = true; g.siteState[s.id].everPurified = true;
    expect(Ex.plagueSite(g)).toBeUndefined();
    expect(Ex.plagueHome(g)).toBe(s); // 山を描かない場所は、浄めた後も同じ
  });

  test('近づくと亡骸の山が起き上がって塊になる。番人は出さない', () => {
    const g = newGame();
    const { s, u } = wake(g);
    expect(u.form).toBe('plague');
    expect(guardsOf(g, s)).toEqual([]);
  });

  test('起きる前の山は、近づく者に決まった間で呻く（夜でも気づける印）', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.plagueSite(g)!, h = Ex.plagueHeap(g, s)!;
    const groans: number[] = [];
    const play = g.play.bind(g);
    g.play = (name, x, y, v, d) => { if (name === 'undead_groan' && x === h.x) groans.push(g.clock.t); play(name, x, y, v, d); };
    teleport(g, h.x, h.y + Ex.HEAP_NOTICE - 40);
    run(g, Ex.HEAP_GROAN * 2.2);
    expect(Ex.lordOf(g, s.id)).toBeUndefined(); // まだ起きていない
    expect(groans.length).toBeGreaterThanOrEqual(2);
    expect(groans.length).toBeLessThanOrEqual(3);
  });

  test('近い者は、膨らむ予兆の後に腹の腕で掴まれて引き寄せられる', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 34);
    const hp = g.body.hp;
    withInfect(0, () => run(g, PLAGUE.grabWind + 0.2, { keepKnight: false, input: () => idle(g) }));
    expect(g.body.hp).toBeLessThan(hp);
    expect(Math.hypot(g.body.x - u.x, g.body.y - u.y)).toBeLessThan(30);
  });

  test('腕を盾で受けると引き寄せられないが、病は移りうる', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 34);
    const hero = Hero.heroOf(g)!;
    withInfect(2, () => run(g, PLAGUE.grabWind + 0.2, { input: () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y }) }));
    expect(Math.hypot(g.body.x - u.x, g.body.y - u.y)).toBeGreaterThan(32);
    expect(hero.infectedDay).toBeDefined();
  });

  test('離れた者には、落ちる影の後にのしかかる。盾では受けられず、のしかかった後は崩れて隙ができる', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 80);
    const at = { x: g.body.x, y: g.body.y }, hp = g.body.hp;
    withInfect(0, () => run(g, PLAGUE.slamWind + 0.2, { keepKnight: false, input: () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y }), until: () => (u.landT ?? 0) > 0 }));
    expect(g.body.hp).toBeLessThan(hp - 10);
    expect(Math.hypot(u.x - at.x, u.y - at.y)).toBeLessThan(4);
    expect(u.landT).toBeGreaterThan(0);
  });

  test('剣で斬ると瘴気が漏れ、松明で焼けば漏れず、よく焼ける', () => {
    const g = newGame();
    const { u } = wake(g);
    g.gas = [];
    strikeByHero(g, true, false, true);
    damageUndead(g, u, 5, 0, 0);
    strikeByHero(g, false);
    expect(g.gas.length).toBe(1);
    g.gas = []; u.gasCd = 0;
    strikeByHero(g, true, true, true);
    damageUndead(g, u, 5, 0, 0);
    strikeByHero(g, false);
    expect(g.gas.length).toBe(0);
  });

  test('戦う間、膨れ屍を生む（連れる数まで）', () => {
    const g = newGame();
    const { s, u } = wake(g);
    face(g, u, 200);
    u.spawnT = 0.01; u.cooldown = 99;
    const bloated = () => g.undead.filter((o) => o.kind === 'bloated' && o.leash === u.leash && o.deadT <= 0).length;
    // 主人公は持ち場の前に留める（塊について行くと、二人とも持ち場から離れて、塊が狙いを外す）。
    const f = g.world.sourceFront(s);
    run(g, PLAGUE.spawnEvery * (PLAGUE.spawnMax + 1) + 1, { each: () => { u.cooldown = 99; g.body.x = f.x; g.body.y = f.y + 100; } });
    expect(bloated()).toBe(PLAGUE.spawnMax); // 塞がった向きを避けて生むので、空振りせずに連れる数までそろう
  });
});
