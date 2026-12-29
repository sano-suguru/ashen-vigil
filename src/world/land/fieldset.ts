// 農地と古戦場の小物の番号。置く側（world/gen）・規則・描画（art/land/fieldset.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const FIELDSET = {
  hayrack: 0, haystack: 1, scarecrow: 2, sheaves: 3, threshing: 4, skeps: 5, shields: 6, spikes: 7, horsebones: 8, trebuchet: 9,
  wellsweep: 10, cidermill: 11, plough: 12, pavises: 13, gabions: 14, wargrave: 15, manger: 16, appletree: 17, shepwagon: 18, tent: 19,
  orthostat: 20, slabtomb: 21, tun: 22, skullcrates: 23,
  shuthouse: 24, shuthouse2: 25, hurdle: 26,
  wax: 27, thorns: 28, straw: 29, burntHives: 30, joiner: 31, cell: 32, spoils: 33,
} as const;
/** 型の数。 */
export const FIELDSET_N = Object.keys(FIELDSET).length;
