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
