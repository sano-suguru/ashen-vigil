import { expect, test } from 'vitest';
import { chamber, nearby, reflection, buildingSound } from '../../src/audio/air';
import { buildZone } from '../../src/game/places';
import { Game } from '../../src/game/game';
import { regionOf } from '../../src/game/rewards';

test.each([
  ['city', 'street'], ['cathedral', 'vault'], ['fortmid', 'drain'], ['swordsmid', 'bones'],
  ['gallowsdeep', 'timber'], ['treedeep', 'earth'], ['quarrydeep', 'shaft'],
  ['towerdeep', 'kiln'], ['chapelmid', 'brick'], ['namestore', 'paper'], ['field', undefined],
] as const)('%s では土の上でも屋根や壁に応じて響きが変わる', (id, expected) => {
  const z = buildZone(id, 42);
  expect(chamber(z, regionOf(id) === 'city')).toBe(expected);
});

test.each([
  ['field', 'string', 'tendon', 'field/slack'], ['marsh', 'fishnet', 'floats', 'salvage:marsh'], ['high', 'brick', 'grit', 'salvage:high'],
])('%s の仕掛けの位置と残り方が聞こえる', (id, at, kind, stopped) => {
  const g = new Game({ seed: 42 });
  g.enter(id);
  const p = g.zone.mark(at), hear = () => nearby(g, x => Math.sign(x - g.hero.x));
  g.hero.y = p.y;
  g.hero.x = p.x + 500;
  expect(hear()).toBeUndefined();
  g.hero.x = p.x - 265;
  const far = hear()!;
  expect(far.kind).toBe(kind);
  expect(far.pan).toBeGreaterThan(0);
  g.hero.x = p.x + 67;
  expect(hear()!.volume).toBeGreaterThan(far.volume);
  expect(hear()!.pan).toBeLessThan(0);
  g.flags[stopped] = 1;
  expect(hear()).toBeUndefined();
});

test('各環境音の発音とフィルタは有効な値で、次の一音に重ならない', () => {
  const names = [...Object.keys(reflection) as (keyof typeof reflection)[], 'tendon', 'floats', 'grit'] as const;
  for (const name of names) {
    let size = 0;
    buildingSound(name, p => {
      expect(p.q).toBeGreaterThan(0);
      expect((p.start ?? 0) + p.dur).toBeLessThan(3);
      size++;
    }, p => {
      expect(p.f0).toBeGreaterThan(0);
      expect((p.start ?? 0) + p.dur).toBeLessThan(3);
      size++;
    });
    expect(size, name).toBeGreaterThan(0);
  }
});
