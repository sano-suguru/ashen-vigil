// テストを速くするための、世界の作り置き（テストの道具だけで使う。ゲームの中身は変えない）。
// 同じシードの世界が残っていれば、作り直す代わりにその写しを渡す。
// 写しは、型付きの配列・配列・Map・Set・物を、元の形（クラス）を保ったまま深く写したもの。
// 写しと作り直した世界で、遊びの結果がまったく同じになることは tests/seeds/world-cache.test.ts で確かめている。

import { deepClone } from '../src/core/deep-clone';
export { deepClone };

/** 作り置き専用。元を外に渡さず、最初に写した後は書き換えないこと。 */
export function copier<T>(source: T): () => T {
  // 道の点や木・岩などは数が多い。ほかに参照がなく、中身が数や文字列などだけなら、
  // 次からは各要素の参照先をたどらず、一つずつ新しい物に写せる。
  const flat = new Set<unknown>();
  let first = true;
  return () => {
    if (!first) return deepClone(source, new Map(), { flat });
    const memo = new Map<unknown, unknown>(), shared = new Set<unknown>();
    const copy = deepClone(source, memo, { flat, shared });
    // 後から別の場所でも同じ要素を見つけることがあるので、全体を写し終えてから判定する。
    for (const v of memo.keys()) {
      if (Array.isArray(v) && v.length && independent(v, shared)) flat.add(v);
    }
    first = false;
    return copy;
  };
}

function independent(items: unknown[], shared: Set<unknown>): boolean {
  for (const x of items) {
    if (!x || typeof x !== 'object' || Object.getPrototypeOf(x) !== Object.prototype || shared.has(x)) return false;
    if (Reflect.ownKeys(x).some(k => typeof k === 'symbol')) return false;
    if (Object.values(x).some(y => y !== null && typeof y === 'object')) return false;
  }
  return true;
}
