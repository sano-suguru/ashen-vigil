// 橋を部品から組んで並べる（設計書 §48「渡る所」）。部品の模型は art/bridges.ts。
// 歩く決まりは平面のままなので、橋は地面の印のすぐ後・物と人物より先に描き、人はいつも橋の上に見える。
// 桁の高さの分だけ、橋の上の人を持ち上げて描く（deckLift）。
import type { Bridge } from '../world/world';
import { BRIDGE_SCALE, DECK_H, DECK_W, END_LEN, SPAN_LEN, bridgeVariant, type BridgePart } from '../art/bridges';

export interface BridgePiece { part: BridgePart; x: number; y: number; ang: number }

const SPAN = SPAN_LEN * BRIDGE_SCALE, END = END_LEN * BRIDGE_SCALE;

/** 桁とたもとの継ぎ目（真ん中からの距離）。橋の床のマス（world.ts の eachBridgeCell）の端より少し内側。 */
function joint(b: Bridge): number {
  return Math.max(SPAN / 2, b.half + 4 - END * 0.4);
}

/** 橋の部品を並べる。橋桁は継ぎ目と継ぎ目の間を少しずつ重ねて埋め、区間の継ぎ目の下に橋脚を立てる。 */
export function bridgePieces(b: Bridge): BridgePiece[] {
  const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
  const at = (a: number) => ({ x: b.x + ax * a, y: b.y + ay * a });
  const j = joint(b), n = Math.max(1, Math.ceil((2 * j) / SPAN)), step = (2 * j) / n;
  const out: BridgePiece[] = [];
  if (b.kind !== 'log') for (let i = 1; i < n; i++) out.push({ part: 'pier', ...at(-j + step * i), ang: b.ang });
  for (let i = 0; i < n; i++) out.push({ part: 'span', ...at(-j + step * (i + 0.5)), ang: b.ang });
  // たもとは x = 0 が岸の側なので、向こう岸のたもとは逆向きに置く。
  out.push({ part: 'end', ...at(-j - END / 2 + 1), ang: b.ang });
  out.push({ part: 'end', ...at(j + END / 2 - 1), ang: b.ang + Math.PI });
  return out;
}

export function pieceVariant(b: Bridge, p: BridgePiece): number {
  return bridgeVariant(b.kind, p.part);
}

/** (x, y) に立つ人を、橋の上なら桁の高さだけ持ち上げる（ワールドの単位）。たもとでは坂に沿って下がる。 */
export function deckLift(bridges: readonly Bridge[], x: number, y: number): number {
  for (const b of bridges) {
    const dx = x - b.x, dy = y - b.y, reach = b.half + 4 + END;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
    const across = -dx * ay + dy * ax;
    if (across > (DECK_W / 2) * BRIDGE_SCALE || across < -(DECK_W / 2) * BRIDGE_SCALE) continue;
    const along = Math.abs(dx * ax + dy * ay), j = joint(b), h = DECK_H[b.kind] * BRIDGE_SCALE;
    if (along <= j) return h;
    if (along < j + END) return h * (1 - (along - j) / END);
  }
  return 0;
}
