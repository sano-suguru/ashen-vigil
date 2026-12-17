// テストの世界の作り置き・開発中の撮影で使う。ゲームの保存データの形式にはしない。

/** 本体の外で、ある物をキーに覚えている状態も、写した物の方に引き継ぐ。 */
export type CopyMemory = <K extends object>(key: K, ...tables: (WeakMap<K, unknown> | WeakSet<K>)[]) => void;

interface CopyOptions {
  /** 撮影中、元のゲームを参照する関数を写し用に作り直す。 */
  bind?: (key: string) => unknown;
  /** テストの作り置きで、参照が共有されている要素と、一つずつ浅く写せる配列を覚える。 */
  shared?: Set<unknown>;
  flat?: ReadonlySet<unknown>;
}

/** クラスの形・型付き配列・Map・Set・互いの参照を保つ。 */
export function deepClone<T>(v: T, memo = new Map<unknown, unknown>(), options?: CopyOptions): T {
  if (v === null || typeof v !== 'object') return v;
  if (memo.has(v)) {
    options?.shared?.add(v);
    return memo.get(v) as T;
  }
  let out: unknown;
  if (ArrayBuffer.isView(v)) {
    out = (v as unknown as { slice(): unknown }).slice();
  } else if (Array.isArray(v)) {
    const a: unknown[] = new Array(v.length);
    memo.set(v, a);
    if (options?.flat?.has(v)) {
      for (let i = 0; i < v.length; i++) a[i] = { ...v[i] };
    } else {
      for (let i = 0; i < v.length; i++) a[i] = deepClone(v[i], memo, options);
    }
    return a as T;
  } else if (v instanceof Map) {
    const m = new Map();
    memo.set(v, m);
    for (const [k, x] of v) m.set(deepClone(k, memo, options), deepClone(x, memo, options));
    return m as T;
  } else if (v instanceof Set) {
    const s = new Set();
    memo.set(v, s);
    for (const x of v) s.add(deepClone(x, memo, options));
    return s as T;
  } else {
    const bind = options?.bind;
    if (bind && (v instanceof WeakMap || v instanceof WeakSet)) {
      throw new Error('キーが分からない WeakMap・WeakSet は写せません。参照する人物などのキーごとに複製してください。');
    }
    const o = Object.create(Object.getPrototypeOf(v)) as Record<string, unknown>;
    memo.set(v, o);
    for (const k of Object.keys(v)) {
      const x = (v as Record<string, unknown>)[k];
      o[k] = bind && typeof x === 'function' ? bind(k) : deepClone(x, memo, options);
    }
    return o as T;
  }
  memo.set(v, out);
  return out as T;
}
