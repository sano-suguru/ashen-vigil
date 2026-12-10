// 地面の塊の大きさ（ground.ts が焼き、post.ts の水の模様がそのドットに揃える）。

/** 塊の一辺（ワールドの単位。地面は 1 単位 1 ドットで焼く）。 */
export const CHUNK = 256;
/** 塊は継ぎ目が見えないよう、この分だけ大きく引き伸ばして描く（ドットの幅は CHUNK / (CHUNK + CHUNK_OVER) だけ広がる）。 */
export const CHUNK_OVER = 0.6;
