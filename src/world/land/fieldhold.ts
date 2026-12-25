// 農地と古戦場の、主の間の物の番号。置く側（world/gen）・規則・描画（art/land/fieldhold.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
// 折れる物は、すぐ次の番号が折れた後の型。
export const FIELDHOLD = {
  GATEHOUSE: 0, GATEPOST: 1, GATEPOST_DOWN: 2, GRILLE: 3, GRILLE_DOWN: 4, WINDLASS: 5, WINDLASS_DOWN: 6, BEACON: 7,
  BLADEWALL: 8, BLADEWALL_DOWN: 9, STANDARD: 10, HELMCAIRN: 11, OPENBARROW: 12, SWORDTUFT: 13,
  PARAPET: 14, PARAPET_DOWN: 15, KEGS: 16, KEGS_BLOWN: 17, BRIDGEGATE: 18, DECK: 19,
  CHAINPOST: 20, CHAINPOST_DOWN: 21, CAGE: 22, CAGE_DOWN: 23, CELLBLOCK: 24, KEYBOARD: 25, WARDERDESK: 26,
} as const;
/** 型の数。 */
export const FIELDHOLD_N = Object.keys(FIELDHOLD).length;
