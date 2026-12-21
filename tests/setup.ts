// ゲームの状態部分は描画を使わないが、モジュールの import 時に参照するものだけ用意する（tools/sim/run.mjs と同じ最小限の土台）。
// localStorage は値を保持する物にする（人物の記録のエクスポート・世界の終わりの引き継ぎを確かめるため）。テストごとに空にする。
import { beforeEach, vi } from 'vitest';

export const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
} as Storage;

const ctx2d = new Proxy({}, {
  get: (_t, p) => (p === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : p === 'measureText' ? () => ({ width: 10 }) : () => {}),
  set: () => true,
});
(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

beforeEach(() => store.clear());

// 同じシードの世界が残っていればコピーを渡す（tests/world-cache.ts）。元の World は RealWorld として残す。
vi.mock('../src/world/world', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/world/world')>();
  const { copier, deepClone, makeRoomForWorld } = await import('./world-cache');
  const Real = mod.World;
  // ファイルごとに差し替えが作り直されても、同じワーカーでは作った世界を使えるようにする。
  // シードを順に試す時も、古い世界を際限なく抱え込まない。
  type Copy = () => InstanceType<typeof Real>;
  const box = globalThis as unknown as { __worldCache?: Map<number, Copy> };
  const made = (box.__worldCache ??= new Map<number, Copy>());
  class World extends Real {
    // 派生クラスの constructor がオブジェクトを返すと、それが new の結果になる（super は呼ばない）。
    // @ts-expect-error super を呼ばずにコピーを返す
    constructor(seed: number, stepwise = false) {
      // 段ごとに作る世界（起動の画面）は、コピーを渡さず、作る前の物を返す（build() を回して作るため）。
      if (stepwise) return new Real(seed, true);
      const cached = made.get(seed);
      if (cached) {
        made.delete(seed);
        made.set(seed, cached);
        return cached();
      }
      makeRoomForWorld(made);
      const w = new Real(seed);
      // 初回は作った世界をそのまま渡す。手元の複製だけを、次からのコピーの元にする。
      made.set(seed, copier(deepClone(w)));
      return w;
    }
  }
  return { ...mod, World, RealWorld: Real };
});

// 同じシード・同じ始め方の新しいゲームも一度だけ作り、コピーを渡す（世界のキャッシュと同じ方式）。
// ゲームの始まりには、世界のコピーのほかに集落や住民を置く手間（setupNew）が、作るたびにかかっていた。
// 一度目も作った物そのものではなくコピーを渡す。モジュールがオブジェクトごとに持つキャッシュ（WeakMap）はコピーに付いて来ないので、
// どのテストも同じ物（作りたてのゲームのコピー）を受け取り、ファイルの並びで振る舞いが変わらない。
// 読み込み（save）と、世界を渡して作るゲームはコピーしない。localStorage に何かある時（前の世界から来る人の記録）も、
// 始まりがそれで変わるのでコピーしない。元の Game は RealGame として残す。
vi.mock('../src/game/game', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/game/game')>();
  const { copier } = await import('./world-cache');
  const Real = mod.Game;
  type G = InstanceType<typeof Real>;
  type Copy = () => G;
  // setup.ts はファイルごとに読み直される（この差し替えも作り直される）ので、キャッシュは globalThis に置いて、ファイルをまたいで使う。
  // null はキャッシュにしないキー（作る間に localStorage へ書いた）。コピーは世界ごと持つので重く、持つのは最近使った GAME_KEEP 個まで。
  const GAME_KEEP = 6;
  const box = globalThis as unknown as { __gameCache?: Map<string, Copy | null>; __gameCacheForget?: (seed: number, opts?: object) => void };
  const made = (box.__gameCache ??= new Map<string, Copy | null>());
  // キーはシードと始め方（書いた順に左右されないよう、名前の順に並べる）。
  const keyOf = (seed: number, opts: object) => `${seed}:${JSON.stringify(Object.entries(opts).sort(([a], [b]) => (a < b ? -1 : 1)))}`;
  box.__gameCacheForget = (seed, opts = {}) => { made.delete(keyOf(seed, opts)); };
  const hold = (key: string, copy: Copy) => {
    made.delete(key);
    made.set(key, copy); // Map は入れた順に並ぶので、頭がいちばん前に使った物
    let held = 0;
    for (const v of made.values()) if (v) held++;
    for (const [k, v] of made) {
      if (held <= GAME_KEEP) break;
      if (v) { made.delete(k); held--; }
    }
  };
  // new の結果がコピーでも元の形（Real.prototype）なので、差し替えも同じ prototype を持たせる（instanceof・vi.spyOn がそのまま効く）。
  function Game(seed: number, save?: import('../src/game/game').SaveData, opts: import('../src/game/game').GameOpts = {}, world?: import('../src/world/world').World): G {
    if (save || world || localStorage.length) return new Real(seed, save, opts, world);
    const key = keyOf(seed, opts);
    const cached = made.get(key);
    if (cached) { hold(key, cached); return cached(); }
    const fresh = new Real(seed, undefined, opts);
    // 作る間に localStorage へ書いたなら、コピーではそれが起きないので、キャッシュにせず毎回作り直す。
    // （store ではなく localStorage を見る。この差し替えはファイルごとに作り直され、前のファイルで読み込んだ所は古い store を持つ）
    if (cached === null || localStorage.length) { made.set(key, null); return fresh; }
    const copy = copier(fresh);
    hold(key, copy);
    return copy();
  }
  Game.prototype = Real.prototype;
  Object.setPrototypeOf(Game, Real);
  return { ...mod, Game: Game as unknown as typeof Real, RealGame: Real };
});
