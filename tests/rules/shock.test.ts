import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { hitFoe, kill } from '../../src/game/combat';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';

const other = { dodge: 0.71, autoward: 8, purged: 1.92, scald: 0.45, 'v.cross': 2.5, 'v.window': 15 };
const prime = (g: Game) => { g.hero.cds = { ...other, knell: 8, smite: 0.4, rain: 1.5 }; };
const breakStance = (g: Game, f: Foe) =>
  hitFoe(g, f, { dmg: 1, poise: 2000, type: 'blunt', skill: 'crush' }, g.hero.x, g.hero.y);

test('響きは立ち直った相手をもう一度崩しても働き、同じ崩れに重ねた追い打ちには働かない', () => {
  const g = arena();
  g.statFlags.staggercd = 1;
  const f = foe(g, 'zombie', 185, 0, { hp: 1e5, rank: 1 });
  f.speed = 0;
  run(g, 1);
  for (let i = 0; i < 4; i++) {
    expect(f.state).not.toBe('stagger');
    prime(g);
    breakStance(g, f);
    expect(f.state).toBe('stagger');
    expect(g.hero.cds).toEqual({ ...other, knell: 7, smite: 0, rain: 0.5 });
    breakStance(g, f);
    expect(g.hero.cds.knell).toBe(7);
    run(g, 114);
  }
});

test('賞金首の印を回収しても回避・装備・防衛の火と危険な床の時計を進めない', () => {
  const g = arena();
  wear(g, 'helm', 'head', { virtues: ['bounty'] });
  const f = foe(g, 'deadknight', 150, 0, { still: true });
  run(g, 40);
  expect(g.works.bounty).toBe(f.id);
  prime(g);
  kill(g, f, { dmg: 10, type: 'cut' }, 0);
  expect(g.hero.cds).toEqual({ ...other, knell: 0, smite: 0, rain: 0, 'v.bounty': 2.5 });
  const next = foe(g, 'zombie', 190, 0, { still: true });
  run(g, 180);
  expect(g.works.bounty).toBe(next.id);
  wear(g, 'hood', 'head');
  expect(g.works.bounty).toBe(0);
  prime(g);
  kill(g, next, { dmg: 10, type: 'cut' }, 0);
  expect(g.hero.cds.knell).toBe(8);
});

test('重なった衝撃波で崩した敵から次の波を出さない。離れた二か所とその間には届く', () => {
  const g = arena();
  g.statFlags.staggercd = g.statFlags.staggerwave = 1;
  const foes = [65, 85, 105, 125, 145, 165, 185, 205, 225, 245, 265].map(dx => {
    const f = foe(g, 'zombie', dx, 0, { hp: 1e5 });
    f.speed = 0; f.poiseMax = f.poise = 20;
    return f;
  });
  run(g, 1);
  g.takeFx();
  prime(g);
  for (const i of [0, 2, 4]) breakStance(g, foes[i]);
  expect(g.hero.cds.knell).toBe(5);
  g.takeFx();
  run(g, 72);
  const fx = g.takeFx();
  const hits = fx.filter(q => q.k === 'hit').map(q => q.id).sort();
  expect(hits).toEqual(foes.slice(0, 8).map(f => f.id).sort());
  expect(fx.filter(q => q.k === 'ring' && q.type === 'blunt')).toHaveLength(2);
  expect(g.hero.cds.knell).toBeCloseTo(3.8);
  expect(g.shocks).toHaveLength(0);
});

function thirdStrike(weapon: string, temper = '', automatic = false) {
  const g = arena(), h = g.hero;
  wear(g, 'helm', 'head', { virtues: ['bounty'] });
  wear(g, weapon, 'weapon', { virtues: automatic ? [] : temper ? ['gale', temper] : ['gale'] });
  if (automatic) wear(g, 'gauntlets', 'hands', { virtues: ['knives'] });
  const f = foe(g, 'archer', automatic ? 0 : 196, automatic ? 196 : 0, { rank: 2, still: true, hp: temper ? 1e5 : 1 });
  foe(g, 'zombie', 25, 0, { still: true, hp: 700 });
  f.mark = 4;
  run(g, 2);
  expect(g.works.bounty).toBe(f.id);
  expect(f.mark).toBeGreaterThan(3.9);
  h.cds.smite = 8;
  h.comboT = 1.3; h.combo = 2;
  f.oil = 6;
  run(g, 80, i => ({ attack: i === 0 }));
  expect(f.hp).toBeLessThan(f.max);
  return { g, f };
}
test.each(['great', 'sword', 'spear', 'mace'])('%s の飛ぶ斬撃で前衛の先の賞金首を討ち、武器の加工も通せる', weapon => {
  const { g, f } = thirdStrike(weapon);
  expect(f.state).toBe('dead');
  expect(g.hero.cds.smite).toBeLessThanOrEqual(0);
  expect(g.takeFx().filter(e => e.art === 'payout')).toHaveLength(1);
  expect(thirdStrike(weapon, 'flame').f.burnT).toBeGreaterThan(0);
  expect(thirdStrike(weapon, 'blight').f.rotT).toBeGreaterThan(0);
  expect(thirdStrike(weapon, 'hallow').f.cds.hallow).toBeGreaterThan(0);
});
test('自動で敵を選ぶ投げナイフのとどめでは賞金を受け取らない', () => {
  const { g, f } = thirdStrike('sword', '', true);
  expect(f.state).toBe('dead');
  expect(g.hero.cds.smite).toBeGreaterThan(6);
  expect(g.takeFx().some(e => e.art === 'payout')).toBe(false);
});
