// テストツールのテスト：世界のキャッシュ（tests/world-cache.ts・tests/setup.ts）が、作り直した世界と同じ物を渡すか。
// コピーが元とまったく同じ中身・同じクラスで、コピーを書き換えてもキャッシュに響かなければ、
// 世界の関数は中身だけを見て動くので、遊びの結果も作り直した時と同じになる。
import { deepStrictEqual } from 'node:assert/strict';
import { expect, test, vi } from 'vitest';
import * as WorldMod from '../../src/world/world';
import * as GameMod from '../../src/game/game';
import { Game } from '../../src/game/game';
import { newGame, run, jumpToDusk, jumpToDawn } from '../helpers/game';

const RealWorld = (WorldMod as unknown as { RealWorld: typeof WorldMod.World }).RealWorld;

test.each([12345, 1, 2])('シード %i：コピーは作り直した世界と同じ中身と形を持つ', (seed) => {
  new WorldMod.World(seed); // キャッシュを作る
  new WorldMod.World(seed); // 一度写し、二度目以降のコピーを作り直した世界と比べる
  const copy = new WorldMod.World(seed);
  const fresh = new RealWorld(seed);
  expect(Object.getPrototypeOf(copy)).toBe(Object.getPrototypeOf(fresh));
  expect(Object.getPrototypeOf(copy.terrain)).toBe(Object.getPrototypeOf(fresh.terrain));
  // 地形などの大きな型付き配列も含め、世界全体を Node の厳密比較で調べる。
  deepStrictEqual(copy, fresh);
});

test('コピーを書き換えても、キャッシュと次のコピーには響かない', () => {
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

test('何度世界を写しても、崖はその世界の物を参照し、物を書き換えても次の世界には漏れない', () => {
  const first = new WorldMod.World(12345);
  const x = first.props[0].x;
  // キャッシュから一度写した後は、ほかで個々の物を参照していない配列をまとめて写す。
  for (let i = 0; i < 3; i++) {
    const w = new WorldMod.World(12345);
    expect(w.cliffs.props).toBe(w.props);
    expect(w.props[0].x).toBe(x);
    w.props[0].x++;
    expect(first.props[0].x).toBe(x);
  }
});

test('コピーの世界で始めたゲームは、作り直した世界で始めたゲームと同じ状態で始まる', () => {
  // 一つ目は世界を作り直し（キャッシュに入れ）、二つ目はコピーを受け取る。
  const first = JSON.stringify(new Game(777).save());
  const second = JSON.stringify(new Game(777).save());
  expect(second).toBe(first);
});

// ゲームのキャッシュ（tests/setup.ts）：同じシード・同じ始め方の新しいゲームは、コピーを渡す。
const RealGame = (GameMod as unknown as { RealGame: typeof Game }).RealGame;

/** キャッシュのコピーを受け取ったことを確かめて返す（ゲームの始まりを置く手間 setupNew が呼ばれない）。 */
function fromCache(make: () => Game): Game {
  const setup = vi.spyOn(RealGame.prototype as unknown as { setupNew(): void }, 'setupNew');
  try {
    const g = make();
    expect(setup, 'キャッシュのコピー').not.toHaveBeenCalled();
    return g;
  } finally {
    setup.mockRestore();
  }
}

test.each([[12345, {}], [12345, { birth: 'farmer' as const }], [3, { birth: 'hunter' as const, first: false }]])('シード %i %o：コピーしたゲームは、作り直したゲームと同じ状態で始まり、進めても同じになる', (seed, opts) => {
  new Game(seed, undefined, opts); // キャッシュを作る
  const copy = fromCache(() => new Game(seed, undefined, opts));
  const fresh = new RealGame(seed, undefined, opts);
  expect(Object.getPrototypeOf(copy)).toBe(Object.getPrototypeOf(fresh));
  expect(JSON.stringify(copy.save())).toBe(JSON.stringify(fresh.save()));
  // 進めても、同じ（住民の動き・偶然の引き方まで、コピーが元と同じに振る舞う）。コピーは、モジュールがオブジェクトごとに持つ
  // キャッシュ（WeakMap）を持たずに始まるので、それが答えを変えないことも見る。朝・夕暮れ（onDusk）・夜・夜明け（onDawn）を通す。
  // 一つずつ最後まで進める（交互に進めると、モジュールがフレームごとに保持する物が毎回入れ替わり、一つで進めた時と道筋が変わる）。
  const story = (g: Game): string[] => {
    const out: string[] = [];
    run(g, 20, { keepKnight: false });
    out.push(JSON.stringify(g.save()));
    jumpToDusk(g, { keepKnight: false });
    run(g, 30, { keepKnight: false });
    out.push(JSON.stringify(g.save()));
    jumpToDawn(g, { keepKnight: false });
    out.push(JSON.stringify(g.save()));
    return out;
  };
  const a = story(copy), b = story(fresh);
  expect(a[0], '朝').toBe(b[0]);
  expect(a[1], '夕暮れから夜').toBe(b[1]);
  expect(a[2], '夜明け').toBe(b[2]);
});

test('ゲームのコピーを書き換えても、キャッシュと次のコピーには響かない', () => {
  new Game(12345);
  const a = fromCache(() => new Game(12345));
  a.residents[0].name = '書き換え';
  a.home.stock.wood += 999;
  const purified = a.world.sites[0].purified;
  a.world.sites[0].purified = !purified;
  const b = fromCache(() => new Game(12345));
  expect(b.residents[0].name).not.toBe('書き換え');
  expect(b.home.stock.wood).toBe(a.home.stock.wood - 999);
  expect(b.world.sites[0].purified).toBe(purified);
});

test('localStorage に前の世界からの記録がある時は、コピーせずに作り直す（記録を受け取る）', () => {
  new Game(12345);
  // 作り直したかは、ゲームの始まりを置く手間（setupNew）が呼ばれたかで見る。
  const setup = vi.spyOn(RealGame.prototype as unknown as { setupNew(): void }, 'setupNew');
  try {
    new Game(12345);
    expect(setup, '何もない時は写す').not.toHaveBeenCalled();
    localStorage.setItem('x-test', '1');
    new Game(12345);
    expect(setup, '記録がある時は作り直す').toHaveBeenCalledTimes(1);
    // セットアップ（newGame）を通しても同じ。
    newGame(12345);
    expect(setup, 'セットアップを通しても作り直す').toHaveBeenCalledTimes(2);
  } finally {
    setup.mockRestore();
  }
});

test('作る間に localStorage へ書いたゲームは、キャッシュにしない（コピーでは書かれないため）', () => {
  const proto = RealGame.prototype as unknown as { setupNew(opts: object): void };
  const orig = proto.setupNew;
  const setup = vi.spyOn(proto, 'setupNew').mockImplementation(function (this: unknown, opts: object) {
    localStorage.setItem('x-written', '1');
    return orig.call(this, opts);
  });
  // キャッシュはファイルをまたいで残るので、このキーのキャッシュを前後で消す（ほかのファイルに響かせない）。
  const forget = (globalThis as unknown as { __gameCacheForget: (seed: number) => void }).__gameCacheForget;
  forget(4242);
  try {
    for (let i = 0; i < 3; i++) { localStorage.clear(); new Game(4242); }
    expect(setup, '毎回作り直す').toHaveBeenCalledTimes(3);
  } finally {
    setup.mockRestore();
    forget(4242);
  }
});

test('差し替えた Game で作った物も、Game の形を持つ（instanceof・prototype へのスパイが効く）', () => {
  expect(new Game(12345)).toBeInstanceOf(Game);
  expect(newGame()).toBeInstanceOf(Game);
  expect(Game.prototype).toBe(RealGame.prototype);
});
