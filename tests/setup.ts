// ゲームの状態部分は描画を使わないが、モジュールの読み込みで触れるものだけ用意する（tools/sim/run.mjs と同じ最小限の土台）。
// localStorage は覚える物にする（人物の記録の書き出し・世界の終わりの引き継ぎを確かめるため）。テストごとに空にする。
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

// 同じ種の世界は一度だけ作り、二度目からは写しを渡す（tests/world-cache.ts）。元の World は RealWorld として残す。
vi.mock('../src/world/world', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/world/world')>();
  const { deepClone } = await import('./world-cache');
  const Real = mod.World;
  const made = new Map<string, InstanceType<typeof Real>>();
  class World extends Real {
    // 派生クラスの constructor が物を返すと、それが new の結果になる（super は呼ばない）。
    // @ts-expect-error super を呼ばずに写しを返す
    constructor(seed: number, stepwise = false) {
      // 段ごとに作る世界（起動の画面）は、写しを渡さず、作る前の物を返す（build() を回して作るため）。
      if (stepwise) return new Real(seed, true);
      const key = `${seed}`;
      let w = made.get(key);
      if (!w) { w = new Real(seed); made.set(key, deepClone(w)); return w; }
      return deepClone(w);
    }
  }
  return { ...mod, World, RealWorld: Real };
});

// 同じ種・同じ始め方の新しいゲームも一度だけ作り、二度目からは写しを渡す（世界の作り置きと同じ方式）。
// ゲームの始まりには、世界の写しのほかに集落や住民を置く手間（setupNew）が、作るたびにかかっていた。
// 読み込み（save）と、世界を渡して作るゲームは写さない。localStorage に何かある時（前の世界から来る人の記録）も、
// 始まりがそれで変わるので写さない。元の Game は RealGame として残す。
vi.mock('../src/game/game', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../src/game/game')>();
  const { deepClone } = await import('./world-cache');
  const Real = mod.Game;
  // 鍵ごとに：一度目は作るだけ（'seen'）、二度目に作った物の写しを作り置く。一度しか作らない種で写す手間をかけない。
  // null は作り置きにしない鍵（作る間に localStorage へ書いた）。
  // setup.ts はファイルごとに読み直される（この差し替えも作り直される）ので、作り置きは globalThis に置いて、ファイルをまたいで使う。
  // 写しは世界ごと持つので重い。持つのは最近使った GAME_KEEP 個までにする（追い出した鍵は、また二度目から作り置く）。
  const GAME_KEEP = 6;
  type Entry = InstanceType<typeof Real> | 'seen' | null;
  const box = globalThis as unknown as { __gameCache?: Map<string, Entry>; __gameCacheForget?: (seed: number, opts?: object) => void };
  const made = (box.__gameCache ??= new Map<string, Entry>());
  const keyOf = (seed: number, opts: object) => `${seed}:${JSON.stringify(opts)}`;
  box.__gameCacheForget = (seed, opts = {}) => { made.delete(keyOf(seed, opts)); };
  const keep = (key: string, g: InstanceType<typeof Real>) => {
    made.delete(key);
    made.set(key, g);
    const held = [...made].filter(([, v]) => v && v !== 'seen');
    for (const [k] of held.slice(0, Math.max(0, held.length - GAME_KEEP))) made.set(k, 'seen');
  };
  class Game extends Real {
    // @ts-expect-error super を呼ばずに写しを返す（World の作り置きと同じ）
    constructor(seed: number, save?: import('../src/game/game').SaveData, opts: import('../src/game/game').GameOpts = {}, world?: import('../src/world/world').World) {
      if (save || world || localStorage.length) return new Real(seed, save, opts, world);
      const key = keyOf(seed, opts);
      const g = made.get(key);
      if (g && g !== 'seen') { keep(key, g); return deepClone(g); }
      const fresh = new Real(seed, undefined, opts);
      // 作る間に localStorage へ書いたなら、写しではそれが起きないので、作り置きにしない。
      // （store ではなく localStorage を見る。この差し替えはファイルごとに作り直され、前のファイルで読み込んだ所は古い store を持つ）
      if (localStorage.length) made.set(key, null);
      else if (g === undefined) made.set(key, 'seen');
      else if (g === 'seen') keep(key, deepClone(fresh));
      return fresh;
    }
  }
  return { ...mod, Game, RealGame: Real };
});
