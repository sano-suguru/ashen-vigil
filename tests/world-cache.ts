// テストを速くするための、世界の作り置き（テストの道具だけで使う。ゲームの中身は変えない）。
// 世界を作るのに 0.3 秒ほどかかり、テストのたびに作り直すと全体の半分近くがそれに費やされる。
// そこで、同じシード・同じ作り方の版の世界は一度だけ作り、二度目からはその写しを渡す。
// 写しは、型付きの配列・配列・Map・Set・物を、元の形（クラス）を保ったまま深く写したもの。
// 写しと作り直した世界で、遊びの結果がまったく同じになることは tests/seeds/world-cache.test.ts で確かめている。

/** 物を深く写す（クラスの形・型付きの配列・Map・Set・互いの参照を保つ）。関数はそのまま渡す。 */
export function deepClone<T>(v: T, memo = new Map<unknown, unknown>()): T {
  if (v === null || typeof v !== 'object') return v;
  if (memo.has(v)) return memo.get(v) as T;
  let out: unknown;
  if (ArrayBuffer.isView(v)) {
    out = (v as unknown as { slice(): unknown }).slice();
  } else if (Array.isArray(v)) {
    const a: unknown[] = new Array(v.length);
    memo.set(v, a);
    for (let i = 0; i < v.length; i++) a[i] = deepClone(v[i], memo);
    return a as T;
  } else if (v instanceof Map) {
    const m = new Map();
    memo.set(v, m);
    for (const [k, x] of v) m.set(deepClone(k, memo), deepClone(x, memo));
    return m as T;
  } else if (v instanceof Set) {
    const s = new Set();
    memo.set(v, s);
    for (const x of v) s.add(deepClone(x, memo));
    return s as T;
  } else {
    const o = Object.create(Object.getPrototypeOf(v)) as Record<string, unknown>;
    memo.set(v, o);
    for (const k of Object.keys(v as object)) o[k] = deepClone((v as Record<string, unknown>)[k], memo);
    return o as T;
  }
  memo.set(v, out);
  return out as T;
}
