// 聖都の、主の間の物の番号。置く側（world/gen）・規則・描画（art/land/cityhold.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const CITYHOLD = {
  // 身廊（大司教）：束ね柱と折れた後、寄せて積んだ長椅子、説教壇、司教座、門の当番の表。
  pier: 0, pierDown: 1, pews: 2, pulpit: 3, throne: 4, rota: 5,
  // 大聖堂の奥（最初の番人）：夜を数えた石と折れた後、空の棺台、閂のない門、使われなかった腰掛け、火の絶えた灯の列。
  tally: 6, tallyDown: 7, bier: 8, gate: 9, seat: 10, lamps: 11,
  // 宝物庫（積まれた聖者）：骨の棚と崩れた後、三人の聖遺物台と壊れた後、癒えた者の納め物。
  shelf: 12, shelfDown: 13, helm: 14, lamp: 15, sword: 16, casketDown: 17, votive: 18,
  // 地下墓所の底（名を消された番人）：削られた名の石、割れた後、白い札の箱、石工の台、まだ名のない石。
  names: 19, namesDown: 20, lots: 21, bench: 22, blank: 23,
} as const;
/** 型の数。 */
export const CITYHOLD_N = 24;
