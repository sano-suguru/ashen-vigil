// 高地と灰の荒野の、主の間の物の番号。置く側（world/gen）・規則・描画（art/land/highhold.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
// 名前が _DOWN で終わる物は、主の大技で折れた後の姿。
export const HIGHHOLD = {
  // 奈落の底：石を吊った櫓・底から生えた石の牙・切り残した段・橇に載せた床石・残された弁当箱と兜
  DERRICK: 0, DERRICK_DOWN: 1, FANG: 2, FANG_LOW: 3, BENCH: 4, SLEDGE: 5, SUPPER: 6,
  // 骨の谷の奥：立ったあばら・名札を結んだ骨の束・束ねた玉座・名札の綱・地から出た巨人の手
  RIB: 7, RIB_DOWN: 8, BUNDLE: 9, BUNDLE_DOWN: 10, THRONE: 11, TAGS: 12, HAND: 13,
  // 星見の塔の頂：天球儀・立て鏡・大筒・星図の棚・破れた円屋根の骨・落ちた石
  ORRERY: 14, LENS: 15, LENS_DOWN: 16, SCOPE: 17, SHELF: 18, VAULT: 19, METEOR: 20,
  // 館の広間：晩餐の長机・燭台・暖炉・焼けた柱・倒れた椅子
  TABLE: 21, TABLE_DOWN: 22, CANDLES: 23, CANDLES_DOWN: 24, HEARTH: 25, PILLAR: 26, CHAIRS: 27,
  // 掘り場：坑木の枠・段数を刻んだ壁・石を積んだ台車・掘りかけの階段・外された梯子
  PROP: 28, PROP_DOWN: 29, FACE: 30, CART: 31, STAIR: 32, LADDERS: 33,
  // 落ちた所：黒い石の破片・割れた殻・見上げたまま灰になった人・埋め戻しかけた土と鋤
  SHARD: 34, SHARD_DOWN: 35, SHELL: 36, GAZER: 37, GAZERS: 38, SPOIL: 39,
  // 子ども部屋：天蓋の寝台・揺り籠・外から焼けた戸・衝立・木馬
  BED: 40, BED_DOWN: 41, CRADLE: 42, DOOR: 43, SCREEN: 44, SCREEN_DOWN: 45, HORSE: 46,
  // 胸の中：あばらの柱・合図の太鼓・吊った心の太鼓・背骨の塊・鳥の籠
  CHESTRIB: 47, DRUM: 48, DRUM_DOWN: 49, HEART: 50, SPINE: 51, BIRDCAGE: 52,
} as const;
/** 型の数。 */
export const HIGHHOLD_N = 53;
