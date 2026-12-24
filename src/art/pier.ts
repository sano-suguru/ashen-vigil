// 渡し場の桟橋（art/landmarks.ts の ferryPier）の形の決めのうち、描く側（render/renderer.ts）も使う物。
// モデルを組む所と描く所の両方から import するので、ほかを import しない（models.ts と landmarks.ts は互いに import し合い、import の順によっては値がまだない）。

/** モデルの幅と奥行きと高さ（ボクセル）。桟橋はモデルの南（+y）へ水の上に張り出し、モデルの真ん中が水際に来る。 */
export const PIER_W = 11, PIER_D = 36, PIER_H = 10;
/** 陸の端（モデルの行）。 */
export const PIER_LAND_ROW = 8;
/** 両脇の桁の列と、水の上の先の行。 */
export const PIER_X0 = 2, PIER_X1 = 8, PIER_Y1 = 35;
/** 板の層。人は板の上を歩くので、板とその下は地面と同じく人より先に描き、板の上に出る杭と綱は杭ごとに分けて、その所で前後を決める。 */
export const PIER_DECK_Z = 3;
/** 舟を繋いだ杭の綱（一本目の杭から、陸の端の板の縁まで）の、モデルの x の端と層。 */
export const PIER_ROPE_X1 = 2, PIER_ROPE_Z = 5;

/**
 * 杭：[x, y, てっぺんの層]。初めの二本は陸の端の両脇の、舟を繋いだ杭（綱は一本目に結ぶ）。残りは両脇の桁を支える二列で、一本は折れて短い。
 */
export const PIER_POSTS: readonly (readonly [number, number, number])[] = [
  [0, PIER_LAND_ROW, 7], [10, PIER_LAND_ROW, 6],
  ...Array.from({ length: Math.floor((PIER_Y1 - PIER_LAND_ROW - 2) / 5) + 1 }, (_, i) => PIER_LAND_ROW + 2 + i * 5).flatMap((y) =>
    [PIER_X0, PIER_X1].map((x) => [x, y, x === PIER_X1 && y === PIER_LAND_ROW + 17 ? 2 : 4 + (y % 3)] as const)),
];




