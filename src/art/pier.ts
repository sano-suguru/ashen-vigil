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

/** 板の上に出る杭（綱を結んだ杭は綱ごと）。一本ずつ別の型（landing の 2 番から）で描く。 */
export const PIER_TOPS = PIER_POSTS.filter((p) => p[2] > PIER_DECK_Z);

/** 舟を繋いだ杭か（陸の端の、板の脇に立つ杭。板の下に入らないので、根元から一本ごと描く）。 */
const moored = (p: readonly [number, number, number]) => p[1] === PIER_LAND_ROW && (p[0] < PIER_X0 || p[0] > PIER_X1);

/**
 * モデルのマス (x, y, z) を描く型：1 は板とその下（杭の板より下の所を含む）、2 + k は PIER_TOPS の k 本目の杭
 * （舟を繋いだ杭は根元から、ほかは板より上だけ。一本目の杭は結んだ綱も）。
 */
export function pierPartOf(x: number, y: number, z: number): number {
  for (let k = 0; k < PIER_TOPS.length; k++) {
    const p = PIER_TOPS[k];
    if (y !== p[1]) continue;
    if (x === p[0] && (z > PIER_DECK_Z || moored(p))) return 2 + k;
    if (k === 0 && z === PIER_ROPE_Z && x > p[0] && x <= PIER_ROPE_X1) return 2;
  }
  return 1;
}

/** 型ごとの、モデルの中の四角（x0..x1、y0..y1 の手前まで。高さは全体と同じ）。型 0 は全体。 */
export const PIER_BOXES: readonly (readonly [number, number, number, number])[] = (() => {
  const out: [number, number, number, number][] = [[0, PIER_W, 0, PIER_D]];
  for (let v = 1; v < 2 + PIER_TOPS.length; v++) out.push([PIER_W, 0, PIER_D, 0]);
  for (let z = 0; z < PIER_H; z++)
    for (let y = PIER_LAND_ROW; y < PIER_D; y++)
      for (let x = 0; x < PIER_W; x++) {
        const b = out[pierPartOf(x, y, z)];
        b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x + 1); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y + 1);
      }
  return out;
})();
