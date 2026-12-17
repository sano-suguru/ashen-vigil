// テストの世界の作り置き・開発中の撮影で使う。ゲームの保存データの形式にはしない。

/** 本体の外で、ある物をキーに覚えている状態も、写した物の方に引き継ぐ。 */
export type CopyMemory = <K extends object>(key: K, ...tables: (WeakMap<K, unknown> | WeakSet<K>)[]) => void;

/** クラスの形・型付き配列・Map・Set・互いの参照を保つ。元のゲームを参照する関数は bind で写し用に作り直す。 */
export function deepClone<T>(v: T, memo = new Map<unknown, unknown>(), bind?: (key: string) => unknown): T {
  if (v === null || typeof v !== 'object') return v;
  if (memo.has(v)) return memo.get(v) as T;
  let out: unknown;
  if (ArrayBuffer.isView(v)) {
    out = (v as unknown as { slice(): unknown }).slice();
  } else if (Array.isArray(v)) {
    const a: unknown[] = new Array(v.length);
    memo.set(v, a);
    for (let i = 0; i < v.length; i++) a[i] = deepClone(v[i], memo, bind);
    return a as T;
  } else if (v instanceof Map) {
    const m = new Map();
    memo.set(v, m);
    for (const [k, x] of v) m.set(deepClone(k, memo, bind), deepClone(x, memo, bind));
    return m as T;
  } else if (v instanceof Set) {
    const s = new Set();
    memo.set(v, s);
    for (const x of v) s.add(deepClone(x, memo, bind));
    return s as T;
  } else {
    if (bind && (v instanceof WeakMap || v instanceof WeakSet)) {
      throw new Error('キーが分からない WeakMap・WeakSet は写せません。参照する人物などのキーごとに複製してください。');
    }
    const o = Object.create(Object.getPrototypeOf(v)) as Record<string, unknown>;
    memo.set(v, o);
    for (const k of Object.keys(v)) {
      const x = (v as Record<string, unknown>)[k];
      o[k] = bind && typeof x === 'function' ? bind(k) : deepClone(x, memo, bind);
    }
    return o as T;
  }
  memo.set(v, out);
  return out as T;
}
