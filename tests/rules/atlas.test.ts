import { expect, test } from 'vitest';
import { Atlas, nextAtlasFrame, Shelf } from '../../src/render/atlas';

test('棚の端まで使い、入らない画像を試しても残りの空きを使える', () => {
  const s = new Shelf();
  expect(s.fit(8, 3, 3)).toEqual({ x: 0, y: 0 });
  expect(s.fit(8, 8, 5)).toBeNull();
  expect(s.fit(8, 4, 3)).toEqual({ x: 4, y: 0 });
  expect(s.fit(8, 8, 4)).toEqual({ x: 0, y: 4 });
});

test('今の画像と一つ前の姿を守り、詰め直したら古い切れを無効にする', () => {
  const atlas = new Atlas(8, 1);
  const a = atlas.allocate(8, 8);
  nextAtlasFrame();
  const b = atlas.allocate(8, 8);
  expect(atlas.stats().pages).toBe(2);
  nextAtlasFrame();
  const c = atlas.allocate(8, 8);
  expect(a.touch()).toBe(false);
  expect(b.touch()).toBe(true);
  nextAtlasFrame();
  nextAtlasFrame();
  atlas.trim();
  expect(atlas.stats().pages).toBe(1);
  atlas.clear();
  expect(c.touch()).toBe(false);
});
