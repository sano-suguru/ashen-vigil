// 農地と古戦場の、主の間の物の番号。置く側（world/gen）・規則・描画（art/land/fieldhold.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
// 折れる物は、すぐ次の番号が折れた後の型。
export const FIELDHOLD = {
  GATEHOUSE: 0, GATEPOST: 1, GATEPOST_DOWN: 2, GRILLE: 3, GRILLE_DOWN: 4, WINDLASS: 5, WINDLASS_DOWN: 6, BEACON: 7,
  BLADEWALL: 8, BLADEWALL_DOWN: 9, STANDARD: 10, HELMCAIRN: 11, OPENBARROW: 12, SWORDTUFT: 13,
} as const;
/** 型の数。 */
export const FIELDHOLD_N = Object.keys(FIELDHOLD).length;
