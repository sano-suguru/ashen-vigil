import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { wornTick } from '../../src/game/accessories';
import { bindFeet } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

function sentry() {
  const g = arena();
  wear(g, 'sword');
  wear(g, 'helm', 'head', { virtues: ['watcher'] });
  g.hero.heading = g.hero.aim = 0;
  return g;
}

test('盾で正面を守るとき、背中に近づいた一体を止める。正面の敵や二体目は止まらない', () => {
  const g = sentry();
  const fore = foe(g, 'zombie', 68), back = foe(g, 'zombie', -75), next = foe(g, 'zombie', -92, 30);
  fore.heading = fore.moveDir = Math.PI;
  for (const f of [back, next]) f.heading = f.moveDir = 0;
  back.mark = 6;
  run(g, 24);
  expect(back.root).toBeGreaterThan(0.8);
  expect(back.mark).toBeGreaterThan(5.5);
  expect(fore.root).toBeLessThanOrEqual(0);
  expect(next.root).toBeLessThanOrEqual(0);
  expect(g.takeFx().filter(e => e.k === 'noticed')).toHaveLength(1);
  wear(g, 'helm', 'head');
  wear(g, 'helm', 'head', { virtues: ['watcher'] });
  run(g, 23);
  expect(next.root).toBeLessThanOrEqual(0);
  expect(g.hero.cds['v.watcher']).toBeGreaterThan(3);
});

test('壁越し、背後から遠ざかる敵、拘束明けの敵には看破を使わない', () => {
  const g = sentry(), f = foe(g, 'zombie', -85);
  const z = g.zone, cell = z.cellOf(g.hero.x - 40, g.hero.y), nav = z.nav[cell];
  run(g, 1);
  f.moving = true;
  for (const mode of ['wall', 'away', 'bound', 'clear']) {
    z.nav[cell] = mode === 'wall' ? SOLID : nav;
    f.moveDir = mode === 'away' ? Math.PI : 0;
    f.cds.binding = mode === 'bound' ? 0.46 : 0;
    g.works.reveal = 0;
    wornTick(g, 1 / 60);
    expect(f.root > 0, mode).toBe(mode === 'clear');
    expect(g.hero.cds['v.watcher'] > 0).toBe(mode === 'clear');
  }
  f.cds.binding = 0.46; f.root = 0;
  bindFeet(f, 2);
  expect(f.root).toBe(0);
});

test('地中から一度引きずり出しても、次の潜行には地上の主人公を襲う機会がある', () => {
  const g = sentry(), f = foe(g, 'worm', 75);
  f.moveDir = f.heading = Math.PI;
  g.hero.hp = g.stats.hp = 10000;
  let emerged = 0, took = 0;
  for (let i = 1; i <= 420; i++) {
    run(g, 1);
    for (const e of g.takeFx()) {
      if (e.k === 'noticed') {
        expect(f.hidden).toBe(false);
        expect(f.root).toBeGreaterThan(0);
        if (emerged) expect(i - emerged).toBeGreaterThanOrEqual(240);
        emerged = i;
      }
      if (e.k === 'hurt') took++;
    }
  }
  expect(emerged).toBeGreaterThan(0);
  expect(took).toBeGreaterThan(0);
});
