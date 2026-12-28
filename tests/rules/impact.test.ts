import { expect, test } from 'vitest';
import { arena, foe, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import { GIANTS } from '../../src/game/giants';
import { BOSSES } from '../../src/game/deep-bosses';
import type { Foe } from '../../src/game/types';

const first = { dmg: 18, crit: -2, type: 'cut', basic: true, step: 0, poise: 10 } as const;
const last = { ...first, step: 2 };
const wind = (f: Foe) => {
  f.state = 'act'; f.poseHit = 0.44; f.poseT = 0.14; f.poise = f.poiseMax = 300;
};

test('割り込みは雑兵の出ばなを止める。速い剣でも同じ敵から次の攻撃まで奪わない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'sword', 'weapon', { virtues: ['disarm'] });
  const f = foe(g, 'zombie', 30, 0, { hp: 9999 });
  wind(f); f.poseT = f.poseHit;
  hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('act');
  wind(f); hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('stagger');
  expect(f.cds.disarm).toBe(2.5);
  expect(g.takeFx().some(e => e.k === 'clang')).toBe(true);
  wind(f); hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('act');
  expect(f.poise).toBeGreaterThan(280);
  for (const kind of Object.keys(GIANTS)) {
    const q = foe(g, kind, 42, 0, { hp: 9999 });
    wind(q); hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('act');
    expect(q.poise).toBeLessThan(250);
    q.poise = 2; q.cds.steady = 1;
    hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('act');
    expect(q.poise).toBe(2);
    q.cds.steady = 0;
    hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('stagger');
  }
});

test('断頭も断ちも雑兵を仕留める。通常の群れに混じる巨体には出血を負わせて戦い続ける', () => {
  const g = arena(), h = g.hero;
  for (const cut of [true, false]) {
    wear(g, 'great', 'weapon', { virtues: cut ? ['cleave'] : [] });
    for (const kind of [...Object.keys(GIANTS), 'zombie']) {
      const f = foe(g, kind, 34, 0, { hp: 9999 });
      if (cut) f.state = 'stagger';
      else { g.statFlags.execute = 1; f.hp = 1900; }
      hitFoe(g, f, last, h.x, h.y);
      expect(f.hp > 0, kind).toBe(kind !== 'zombie');
      expect(f.bleed > 0, kind).toBe(cut && kind !== 'zombie');
    }
  }
});

test('巨人狩りは全地域の主と道中の巨体に正面からは効かず、横や背を取ると効く', () => {
  const g = arena(), h = g.hero;
  wear(g, 'spear', 'weapon', { virtues: ['giant'] });
  for (const kind of [...Object.keys(GIANTS), ...Object.keys(BOSSES), 'zombie']) {
    const f = foe(g, kind, 49, 0, { hp: 9999, rank: BOSSES[kind] ? 3 : 0 });
    for (const a of [Math.PI, Math.PI / 2, 0]) {
      f.poise = 200; f.heading = a; f.slow = 0;
      hitFoe(g, f, first, h.x, h.y);
      const flank = kind !== 'zombie' && a !== Math.PI;
      expect(f.slow > 0, kind).toBe(flank);
      expect(f.poise < 180, kind).toBe(flank);
    }
  }
});
