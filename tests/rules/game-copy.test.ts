// テスト用のキャッシュ。最初のコピーと二度目以降で、参照のつながりと独立性が変わらないことを確かめる。
import { expect, test } from 'vitest';
import { copier, makeRoomForWorld } from '../world-cache';

test('点を並べた配列は、要素も配列もコピーごとに書き換えられる', () => {
  const path = [{ x: 1, y: 2 }, { x: 3, y: 4 }];
  const copy = copier({ path, road: path });
  for (let i = 0; i < 3; i++) {
    const g = copy();
    expect(g.path).toBe(g.road);
    expect(g.path).toEqual([{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    g.path[0].x = 10;
    g.path.pop();
  }
});

test('複数の場所から同じ物を指すときは、コピーの中でも同じ物を指す', () => {
  const a = { x: 1 }, b = { x: 2 }, c = { x: 3 };
  const copy = copier({ path: [a], pair: [b, b], points: [c], labels: new Map([[a, new Set([c])]]) });
  for (let i = 0; i < 3; i++) {
    const g = copy();
    expect(g.labels.get(g.path[0])?.has(g.points[0])).toBe(true);
    expect(g.pair[0]).toBe(g.pair[1]);
    expect(g.pair[0]).not.toBe(b);
    expect(g.path[0]).not.toBe(a);
    expect(g.points[0]).not.toBe(c);
  }
});

test('入れ子・クラス・空いた要素を持つ配列も構造を保ってコピーする', () => {
  class Point { x = 1; }
  const sparse = new Array<Point>(2);
  sparse[1] = new Point();
  const copy = copier({ sparse, trees: [{ cells: new Uint8Array([4]) }] });
  for (let i = 0; i < 3; i++) {
    const g = copy();
    expect(g.sparse[0]).toBeUndefined();
    expect(g.sparse[1]).toBeInstanceOf(Point);
    expect(g.trees[0].cells[0]).toBe(4);
    g.trees[0].cells[0] = 5;
  }
});

test('点の配列に別の属性やキーの順の違いがあれば、そのまま写す', () => {
  const path = [{ x: 1, y: 2 }, { y: 3, x: 4 }, { x: 5, y: 6, w: 7 }];
  const copy = copier({ path });
  for (let i = 0; i < 3; i++) {
    const g = copy();
    expect(g.path).toEqual(path);
    expect(Object.keys(g.path[1])).toEqual(['y', 'x']);
    g.path[2].w = 0;
    expect(path[2].w).toBe(7);
  }
});

test('世界の作り置きはシード1〜8を残し、ほかは古い物から入れ替えて12個に収める', () => {
  const cache = new Map<number, number>();
  for (let seed = 1; seed <= 20; seed++) {
    makeRoomForWorld(cache);
    cache.set(seed, seed);
    expect(cache.size).toBe(Math.min(seed, 12));
  }
  expect([...cache.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 17, 18, 19, 20]);
});
