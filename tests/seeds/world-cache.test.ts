// 確かめの道具の確かめ：世界の作り置き（tests/world-cache.ts・tests/setup.ts）が、作り直した世界と同じ物を渡すか。
// 写しが元とまったく同じ中身・同じ形（クラス）で、写しを書き換えても作り置きに響かなければ、
// 世界の関数は中身だけを見て動くので、遊びの結果も作り直した時と同じになる。
import { expect, test } from 'vitest';
import * as WorldMod from '../../src/world/world';
import { Game } from '../../src/game/game';

const RealWorld = (WorldMod as unknown as { RealWorld: typeof WorldMod.World }).RealWorld;

test.each([[12345, undefined], [1, undefined], [2, 4]] as const)('種 %i（作り方 %s）：写しは作り直した世界と同じ中身と形を持つ', (seed, gen) => {
  new WorldMod.World(seed, gen); // 作り置きを作る
  const copy = new WorldMod.World(seed, gen);
  const fresh = new RealWorld(seed, gen);
  expect(Object.getPrototypeOf(copy)).toBe(Object.getPrototypeOf(fresh));
  expect(Object.getPrototypeOf(copy.terrain)).toBe(Object.getPrototypeOf(fresh.terrain));
  expect(copy).toStrictEqual(fresh);
});

test('写しを書き換えても、作り置きと次の写しには響かない', () => {
  const a = new WorldMod.World(12345);
  a.sites[0].purified = true;
  a.nav[0] = 99;
  a.props.push({ ...a.props[0] });
  a.terrain.biome[0] = 99;
  a.history.towns[0].name = '書き換え';
  const b = new WorldMod.World(12345);
  expect(b.sites[0].purified).toBe(false);
  expect(b.nav[0]).not.toBe(99);
  expect(b.props.length).toBe(a.props.length - 1);
  expect(b.terrain.biome[0]).not.toBe(99);
  expect(b.history.towns[0].name).not.toBe('書き換え');
});

test('写しの世界で始めたゲームは、作り直した世界で始めたゲームと同じ状態で始まる', () => {
  // 一つ目は世界を作り直し（作り置きに入れ）、二つ目は写しを受け取る。
  const first = JSON.stringify(new Game(777).save());
  const second = JSON.stringify(new Game(777).save());
  expect(second).toBe(first);
});
