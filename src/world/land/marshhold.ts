// 沼と森の、主の間の物の番号。置く側（world/gen）・規則・描画（art/land/marshhold.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const MARSHHOLD = {
  // 鐘の沈んだ堂（鐘守り）
  pier: 0, pierDown: 1, belfry: 2, belfryDown: 3, apse: 4, pews: 5, ropes: 6,
  // 水に浸かった宿（宿に沈んだ者たち）
  raft: 7, raftDown: 8, door: 9, counter: 10, bedstead: 11, stair: 12,
  // 首吊りの巨木
  prop: 13, propDown: 14, cairn: 15, cairnDown: 16, rootarch: 17, stools: 18,
  // 五つの灯の内陣（灯守り）
  screen: 19, screenDown: 20, stand: 21, standDown: 22, lampaltar: 23, jars: 24,
  // 溜まった水（上を歩く）
  pool: 25, poolWide: 26,
  // 沈んだ聖歌隊席（水の下の聖歌隊）
  lectern: 27, lecternDown: 28, stalls: 29, organ: 30, arch: 31,
  // 地下の渡し場（渡し守）
  mooring: 32, mooringDown: 33, quay: 34, toll: 35, hulk: 36, hulkDown: 37,
  // 根の寝床（根を食う母）
  clutch: 38, clutchDown: 39, taproot: 40, nest: 41, cocoon: 42,
  // 油の蔵（灯芯になった者）
  jar: 43, jarDown: 44, vat: 45, vatDown: 46, rushlight: 47, rushlightDown: 48, roster: 49, wicks: 50,
} as const;
export type Marshhold = keyof typeof MARSHHOLD;
/** 型の数。 */
export const MARSHHOLD_N = 51;
