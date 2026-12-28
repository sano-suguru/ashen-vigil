import { expect, test } from 'vitest';
import { WORLD_W } from '../../src/game/constants';
import { Game } from '../../src/game/game';
import { loadGame, saveGame } from '../../src/game/save';
import { deepen } from '../../src/game/spots';
import { MAP_SIDE, Survey } from '../../src/game/survey';
import { run } from '../helpers/game';

test('歩いた地図は、端を通っても行をまたがず、離れた道の間を塗り潰さない', () => {
  const n = MAP_SIDE, k = WORLD_W / n, s = new Survey();
  const visits = [[0, 0], [255, 255], [255, 0], [2, 120], [62, 120], [172, 45], [108, 104]];
  for (const [x, y] of visits) s.visit('field', x * k, y * k);
  const expected = Uint8Array.from({ length: n * n }, (_, i) =>
    Number(visits.some(([x, y]) => (i % n - x) ** 2 + (Math.floor(i / n) - y) ** 2 < 25 ** 2)));
  const restored = new Survey(JSON.parse(JSON.stringify(s.snapshot())));
  restored.visit('field', 0, 0);
  expect(restored.seen.findIndex((v, i) => v !== expected[i])).toBe(-1);
  const stamp = restored.stamp;
  restored.visit('field', k * 108, k * 104);
  expect(restored.stamp).toBe(stamp);
  restored.visit('field', k * 120, k * 255);
  expect(restored.stamp).toBeGreaterThan(stamp);
  expect(restored.snapshot()).not.toEqual(s.snapshot());
});

test('同じ種でも旅ごとに道を覚える。移動と読み直し、深い夜でも見た範囲だけが残る', () => {
  const g = new Game({ seed: 42 });
  g.enter('home');
  expect(g.survey.seen.includes(0)).toBe(false);
  g.enter('field'); g.foes = [];
  const entry = g.survey.snapshot();
  run(g, 110, { mx: 1, my: 0 });
  expect(g.survey.snapshot()).not.toEqual(entry);
  g.placeHero(g.zone.mark('plain'));
  g.enter('orchard');
  g.placeHero(g.zone.mark('c'));
  const data = saveGame(g);
  expect(Object.keys(data.maps).sort()).toEqual(['field', 'orchard']);
  const before = JSON.stringify(data);
  g.enter('marsh'); g.placeHero(g.zone.mark('in'));
  expect(JSON.stringify(data)).toBe(before);
  const q = loadGame(JSON.parse(before))!;
  expect(q.survey.snapshot()).toEqual(data.maps);
  deepen(q);
  q.enter('field');
  expect(q.survey.snapshot()).toEqual(data.maps);
  const r = new Game({ seed: 42 }); r.enter('field');
  expect(r.survey.snapshot()).toEqual(entry);
  expect(q.survey.seen.filter(Boolean).length).toBeGreaterThan(r.survey.seen.filter(Boolean).length);
});
