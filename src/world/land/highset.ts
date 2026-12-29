// 高地と灰の荒野の小物の番号。置く側（world/gen）・規則・描画（art/land/highset.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const HIGHSET = {
  cairn: 0, oresled: 1, winch: 2, bloomery: 3, bellmould: 4, windwall: 5, ramskulls: 6, pitprops: 7, chimney: 8, burntgate: 9,
  pitframe: 10, oretub: 11, quarryblock: 12, statue: 13, bellows: 14, ashcart: 15, urnsteps: 16, windpoles: 17, armillary: 18, giantbone: 19,
  lyejars: 20, slabpillar: 21,
  ashroof: 22, greatoven: 23, minehouse: 24, minehouse2: 25,
  shoring: 26, fallen: 27, testBell: 28, clapper: 29,
  bread: 30, eaten: 31, ration: 32, burnt: 33, tomb: 34, waiting: 35, epitaph: 36, jar: 37, broken: 38, braked: 39, toolcart: 40,
} as const;
/** 型の数。 */
export const HIGHSET_N = Object.keys(HIGHSET).length;
