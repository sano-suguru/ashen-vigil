// どこにでもある物（火鉢・柵・墓の入口・墓石）の、土地ごとの型。土地ごとに、手に入る材料と作った人が違う。
// 番号は、元の型の後ろに土地の順で続ける。元の型は本拠地と聖都、そのほかの土地は自分の型だけを使う。
const LANDS = ['field', 'marsh', 'high'] as const;
/** 種類ごとの、[元の型の数, 土地ごとの型の数]。 */
export const LOCAL = { brazier: [2, 1], palisade: [4, 2], stonewall: [3, 2], hedge: [3, 2], barricade: [2, 2], cryptgate: [1, 1], saint: [3, 1], gravestone: [7, 3] } as const;
export type LocalKind = keyof typeof LOCAL;
export const localCount = (kind: LocalKind): number => LOCAL[kind][0] + LOCAL[kind][1] * LANDS.length;
/** 元の型 v を、土地 land の型へ。土地の型がない物・土地では、そのまま返す。 */
export function local(kind: string, v: number, land: string | undefined): number {
  const l = LOCAL[kind as LocalKind] as readonly [number, number] | undefined, i = LANDS.indexOf(land as typeof LANDS[number]);
  if (!l || i < 0 || v >= l[0]) return v;
  // 墓石の 4 番から後ろは、割れた墓と掘り返した墓。土地の型でも、最後の一つを荒れた墓にしている。
  return l[0] + i * l[1] + (kind === 'gravestone' ? (v >= 4 ? 2 : v % 2) : v % l[1]);
}
/** 型の番号から、土地の順（0 農地・1 沼・2 高地）と、その中の番号へ。元の型なら null。 */
export function localOf(kind: LocalKind, v: number): readonly [number, number] | null {
  const [n, per] = LOCAL[kind];
  return v < n ? null : [Math.floor((v - n) / per), (v - n) % per];
}
