// 確かめの道具の確かめ：世界の作り置き（tests/world-cache.ts・tests/setup.ts）が、作り直した世界と同じ物を渡すか。
// 写しが元とまったく同じ中身・同じ形（クラス）で、写しを書き換えても作り置きに響かなければ、
// 世界の関数は中身だけを見て動くので、遊びの結果も作り直した時と同じになる。
import { expect, test, vi } from 'vitest';
import * as WorldMod from '../../src/world/world';
import * as GameMod from '../../src/game/game';
import { Game } from '../../src/game/game';

const RealWorld = (WorldMod as unknown as { RealWorld: typeof WorldMod.World }).RealWorld;

test.each([12345, 1, 2])('種 %i：写しは作り直した世界と同じ中身と形を持つ', (seed) => {
  new WorldMod.World(seed); // 作り置きを作る
  const copy = new WorldMod.World(seed);
  const fresh = new RealWorld(seed);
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

// ゲームの作り置き（tests/setup.ts）：同じ種・同じ始め方の新しいゲームは、写しを渡す。
const RealGame = (GameMod as unknown as { RealGame: typeof Game }).RealGame;

test.each([[12345, {}], [3, { birth: 'hunter' as const, first: false }]])('種 %i %o：写しのゲームは、作り直したゲームと同じ状態で始まり、進めても同じになる', (seed, opts) => {
  new Game(seed, undefined, opts); // 作り置きを作る
  const copy = new Game(seed, undefined, opts);
  const fresh = new RealGame(seed, undefined, opts);
  expect(Object.getPrototypeOf(copy)).toBe(Object.getPrototypeOf(fresh));
  expect(JSON.stringify(copy.save())).toBe(JSON.stringify(fresh.save()));
  // しばらく進めても、同じ（住民の動き・偶然の引き方まで、写しが元と同じに振る舞う）。
  for (let i = 0; i < 20 * 20; i++) { copy.update(1 / 20, null); fresh.update(1 / 20, null); }
  expect(JSON.stringify(copy.save())).toBe(JSON.stringify(fresh.save()));
});

test('ゲームの写しを書き換えても、作り置きと次の写しには響かない', () => {
  const a = new Game(12345);
  a.residents[0].name = '書き換え';
  a.home.stock.wood += 999;
  a.world.sites[0].purified = true;
  const b = new Game(12345);
  expect(b.residents[0].name).not.toBe('書き換え');
  expect(b.home.stock.wood).toBe(a.home.stock.wood - 999);
  expect(b.world.sites[0].purified).toBe(false);
});

test('localStorage に前の世界からの記録がある時は、写さずに作り直す（記録を受け取る）', () => {
  new Game(12345);
  // 作り直したかは、ゲームの始まりを置く手間（setupNew）が呼ばれたかで見る。
  const setup = vi.spyOn(RealGame.prototype as unknown as { setupNew(): void }, 'setupNew');
  try {
    new Game(12345);
    expect(setup, '何もない時は写す').not.toHaveBeenCalled();
    localStorage.setItem('x-test', '1');
    new Game(12345);
    expect(setup, '記録がある時は作り直す').toHaveBeenCalledTimes(1);
  } finally {
    setup.mockRestore();
  }
});
