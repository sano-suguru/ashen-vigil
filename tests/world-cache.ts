// テストを速くするための、世界のキャッシュ（テスト用のコードだけで使う。ゲームの中身は変えない）。
// 同じシードの世界が残っていれば、作り直す代わりにそのコピーを渡す。
// コピーは、型付きの配列・配列・Map・Set・オブジェクトを、元のクラスを保ったままディープコピーしたもの。
// コピーと作り直した世界で、遊びの結果がまったく同じになることは tests/seeds/world-cache.test.ts で確かめている。

import { deepClone } from '../src/core/deep-clone';
export { deepClone };

/** 条件に合う世界はシード1から探す（helpers/worlds.ts）。先頭の8個を優先し、
 * 残りの少なくとも4枠は最後に使ってから一番長く経った物から入れ替える。 */
export function makeRoomForWorld(cache: Map<number, unknown>): void {
  if (cache.size < 12) return;
  for (const seed of cache.keys()) {
    if (Number.isInteger(seed) && seed >= 1 && seed <= 8) continue;
    cache.delete(seed);
    return;
  }
}

/** キャッシュ専用。元を外に渡さず、最初にコピーした後は書き換えないこと。 */
export function copier<T>(source: T): () => T {
  // 道の点や木・岩などは数が多い。ほかに参照がなく、中身が数や文字列などだけなら、
  // 次からは各要素の参照先をたどらず、一つずつ新しいオブジェクトにコピーできる。
  const flat: object[][] = [];
  const paths: { x: number; y: number }[][] = [];
  let first = true;
  return () => {
    const memo = new Map<unknown, unknown>();
    if (!first) {
      // 配列そのものがほかの場所からも参照されていれば、そこでも同じコピーを使う。
      for (const path of paths) memo.set(path, path.map((p) => ({ x: p.x, y: p.y })));
      for (const items of flat) memo.set(items, items.map((x) => ({ ...x })));
      return deepClone(source, memo);
    }
    const shared = new Set<unknown>();
    const copy = deepClone(source, memo, { shared });
    for (const v of memo.keys()) {
      if (!Array.isArray(v) || !v.length || Object.getPrototypeOf(v) !== Array.prototype || !independent(v, shared)) continue;
      // 道などの点は数万個ある。x, y だけがこの順で並ぶ配列なら、毎回キーを列挙しない。
      if (v.every((p) => {
        const keys = Object.keys(p);
        return keys.length === 2 && keys[0] === 'x' && keys[1] === 'y' && typeof p.x === 'number' && typeof p.y === 'number';
      })) paths.push(v);
      else flat.push(v);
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
