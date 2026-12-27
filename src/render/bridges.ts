// 橋を部品から組んで並べる。部品のモデルは art/bridges.ts。
// 歩く決まりは平面のままなので、桁の高さの分だけ橋の上の人を持ち上げて描く（deckLift）。
// 描く順：橋脚は水の高さなので地面のすぐ後。桁とたもとは奥の縁をソートキーにし、桁の上の人も、橋の向こうの物も正しく前後する。
// 欄干は一本ずつ自分の位置をソートキーにするので、奥の欄干は人の後ろ、手前の欄干は人の足の前に来る。
import type { Bridge } from '../world/surface';
import { BRIDGE_SCALE, DECK_H, DECK_W, END_LEN, SPAN_LEN, bridgeVariant, type BridgePart } from '../art/bridges';

export interface BridgePiece {
  part: BridgePart;
  variant: number;
  x: number;
  y: number;
  ang: number;
  /** 足元の長さと幅の半分（ワールドの単位）。ソートキーに奥の縁を取るため。 */
  hl: number;
  hw: number;
}

const SPAN = SPAN_LEN * BRIDGE_SCALE, END = END_LEN * BRIDGE_SCALE, HALF_W = (DECK_W / 2) * BRIDGE_SCALE;
const RAIL_OFF = ((DECK_W - 1) / 2) * BRIDGE_SCALE;

/**
 * 桁とたもとの継ぎ目（真ん中からの距離）：水の縁のあたり（道の橋の half は川の半分の幅 + 12）。
 * 桁は水の上にだけ架け、陸の上はたもとの坂にする。陸に桁があると、橋の脇から来た人が胸壁を突き抜けて桁へ上がって見える。
 */
function joint(b: Bridge): number {
  return Math.max(SPAN / 2, b.half - 10);
}

/** 聖堂へ続く道だけは、中央の桁の両脇にも桁を架ける。欄干の内側と歩ける幅を揃える。 */
const extra = (b: Bridge) => b.broad ? RAIL_OFF * 2 : 0;

const cache = new WeakMap<Bridge, BridgePiece[]>();

/** 橋の部品を並べる。橋桁は継ぎ目と継ぎ目の間を少しずつ重ねて埋め、区間の継ぎ目の下に橋脚を立てる。 */
export function bridgePieces(b: Bridge): BridgePiece[] {
  const got = cache.get(b); // 橋の形と種類は世界を作る時に決まり、あとで変わらない
  if (got) return got;
  const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
  const at = (a: number, c = 0) => ({ x: b.x + ax * a - ay * c, y: b.y + ay * a + ax * c });
  const j = joint(b), n = Math.max(1, Math.ceil((2 * j) / SPAN)), step = (2 * j) / n;
  const out: BridgePiece[] = [];
  const add = (part: BridgePart, p: { x: number; y: number }, ang: number, hl: number, hw: number) =>
    out.push({ part, variant: bridgeVariant(b.kind, part), ...p, ang, hl, hw });
  const railed = b.kind !== 'log', w = extra(b);
  const rows = w ? [-w, 0, w] : [0];
  for (let i = 0; i < n; i++) {
    const a = -j + step * (i + 0.5);
    for (const offset of rows) {
      if (railed && i > 0) add('pier', at(a - step / 2, offset), b.ang, 2, HALF_W);
      add('span', at(a, offset), b.ang, SPAN / 2, HALF_W);
    }
    if (railed) for (const c of [-RAIL_OFF - w, RAIL_OFF + w]) add('rail', at(a, c), b.ang, SPAN / 2, 1);
  }
  // たもとは x = 0 が岸の側なので、向こう岸のたもとは逆向きに置く。
  for (const offset of rows) {
    add('end', at(-j - END / 2 + 1, offset), b.ang, END / 2, HALF_W);
    add('end', at(j + END / 2 - 1, offset), b.ang + Math.PI, END / 2, HALF_W);
  }
  cache.set(b, out);
  return out;
}

/** (x, y) に立つ人を、橋の上なら桁の高さだけ持ち上げる（ワールドの単位）。たもとでは坂に沿って下がる。 */
export function deckLift(bridges: readonly Bridge[], x: number, y: number): number {
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const dx = x - b.x, dy = y - b.y, reach = b.half + END;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
    const across = -dx * ay + dy * ax;
    if (Math.abs(across) > HALF_W + extra(b)) continue;
    const a = dx * ax + dy * ay;
    const along = Math.abs(a), j = joint(b), h = DECK_H[b.kind] * BRIDGE_SCALE;
    if (along <= j) return h;
    if (along < j + END) return h * (1 - (along - j) / END);
  }
  return 0;
}
