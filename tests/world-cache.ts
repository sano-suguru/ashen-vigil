// テストを速くするための、世界のキャッシュ（テスト用のコードだけで使う。ゲームの中身は変えない）。
// 同じシードの世界が残っていれば、作り直す代わりにそのコピーを渡す。
// コピーは、型付きの配列・配列・Map・Set・オブジェクトを、元のクラスを保ったままディープコピーしたもの。
// コピーと作り直した世界で、遊びの結果がまったく同じになることは tests/seeds/world-cache.test.ts で確かめている。

/** キャッシュ専用。元を外に渡さず、最初にコピーした後は書き換えないこと。 */
export function copier<T>(source: T): () => T {
  // 道の点や木・岩などは数が多い。ほかに参照がなく、中身が数や文字列などだけなら、
  // 次からは各要素の参照先をたどらず、一つずつ新しいオブジェクトにコピーできる。
  const flat = new Set<unknown>();
  let first = true;
  return () => {
    if (!first) return clone(source, new Map(), flat);
    const memo = new Map<unknown, unknown>(), shared = new Set<unknown>();
    const copy = clone(source, memo, flat, shared);
    // 後から別の場所でも同じ要素を見つけることがあるので、全体をコピーし終えてから判定する。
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

/** オブジェクトをディープコピーする（クラス・型付きの配列・Map・Set・互いの参照を保つ）。関数はそのまま渡す。 */
export function deepClone<T>(v: T): T {
  return clone(v, new Map(), new Set());
}

function clone<T>(v: T, memo: Map<unknown, unknown>, flat: Set<unknown>, shared?: Set<unknown>): T {
  if (v === null || typeof v !== 'object') return v;
  if (memo.has(v)) {
    shared?.add(v);
    return memo.get(v) as T;
  }
  let out: unknown;
  if (ArrayBuffer.isView(v)) {
    out = (v as unknown as { slice(): unknown }).slice();
  } else if (Array.isArray(v)) {
    const a: unknown[] = new Array(v.length);
    memo.set(v, a);
    if (flat.has(v)) {
      for (let i = 0; i < v.length; i++) a[i] = { ...v[i] };
    } else {
      for (let i = 0; i < v.length; i++) a[i] = clone(v[i], memo, flat, shared);
    }
    return a as T;
  } else if (v instanceof Map) {
    const m = new Map();
    memo.set(v, m);
    for (const [k, x] of v) m.set(clone(k, memo, flat, shared), clone(x, memo, flat, shared));
    return m as T;
  } else if (v instanceof Set) {
    const s = new Set();
    memo.set(v, s);
    for (const x of v) s.add(clone(x, memo, flat, shared));
    return s as T;
  } else {
    const o = Object.create(Object.getPrototypeOf(v)) as Record<string, unknown>;
    memo.set(v, o);
    for (const k of Object.keys(v as object)) o[k] = clone((v as Record<string, unknown>)[k], memo, flat, shared);
    return o as T;
  }
  memo.set(v, out);
  return out as T;
}
