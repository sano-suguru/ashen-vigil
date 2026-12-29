// 沼と森の小物の番号。置く側（world/gen）・規則・描画（art/land/marshset.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const MARSHSET = {
  boathouse: 0, eelpots: 1, reeds: 2, duckboard: 3, sunkboat: 4, signpost: 5, ragtree: 6, kiln: 7, mushlog: 8, bogstakes: 9,
  nets: 10, stiltroot: 11, peat: 12, lamppole: 13, sluice: 14, saltpan: 15, holestone: 16, snare: 17, keelup: 18, waxstump: 19,
  rootpillar: 20, boatcoffin: 21, saltcasks: 22,
  stilthouse: 23, stilthouse2: 24,
  creel: 25, beached: 26, drained: 27, cutSnare: 28, sprung: 29, wire: 30,
  waxChain: 31, melted: 32,
  brine: 33, dry: 34, valve: 35, sluiced: 36, lockhouse: 37, skiff: 38,
} as const;
/** 型の数。 */
export const MARSHSET_N = Object.keys(MARSHSET).length;
