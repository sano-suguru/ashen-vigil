// 聖都の小物の番号。置く側（world/gen）・規則・描画（art/land/cityset.ts）が同じ番号を読むので、描画の側を import せずに済むよう、ここに置く。
export const CITYSET = {
  // 祈りと行列：巡礼の献灯台、行列の輿、聖句の石板、葬列の旗、割れた聖人像の台座、水盤、香炉の台、懺悔の箱、路上に固まった蝋。
  votives: 0, litter: 1, psalm: 2, banner: 3, feet: 4, basin: 5, censer: 6, confess: 7, waxfield: 8,
  // くじと名：くじの箱と札、尋ね人の柱、名簿の棚。
  lotbox: 9, seekers: 10, ledgers: 11,
  // 門と、締め出された人々：門番の詰所、置いていかれた荷、閉ざされた施しの窓口、列を仕切る綱。
  sentry: 12, baggage: 13, dole: 14, queue: 15,
  // 死者の置き場：棺の積み場、白布に包まれた者の列、白布の干し場。
  coffins: 16, wrapped: 17, sheets: 18,
  // 仕事場：共同の竈、織りかけの機、騎士の盾掛け、岸に上げた小舟、革なめしの桶、貨幣打ちの台、習い字の長机、施療院の寝台、ひび割れた鐘、鐘の綱受け。
  oven: 19, loom: 20, shields: 21, skiff: 22, vats: 23, press: 24, slates: 25, cots: 26, bell: 27, ropes: 28,
  gathered: 29, tonic: 30, cutRope: 31, wicket: 32,
} as const;
/** 小窓の開閉は同じ石壁の上。止まっている時の一枚目の形が通れない所を決める。 */
export const WICKET_FRAMES = 8;
export const WICKET_SCALE = 1.64;
/** 風を受ける白布の差分は通常の小物の後ろ。支柱は固定。 */
export const LINEN_START = CITYSET.wicket + WICKET_FRAMES;
export const LINEN_FRAMES = 12;
export const CITYSET_N = LINEN_START + LINEN_FRAMES;
