// 橋の模型（設計書 §48「渡る所」）：丸太橋・欄干のある木の橋・石のアーチ橋。
// 川幅に合わせて並べられるよう、たもと・橋桁の一区間・橋脚を部品にし、焼く絵の数を種類×部品に抑える（§48「負荷」）。
// どの部品も x の向きに架かり、y が橋の幅、真ん中が置く点。歩く決まりは平面のままで、橋桁の高さは見た目だけ
// （人は render/bridges.ts の deckLift で桁の上に持ち上げて描く）。
import { VoxelModel, shade, pick, MAT, withMat } from '../render/voxel';
import { C, hh, jit, mix, vn, masonry, timberC, woodC } from './models';

export type BridgeKind = 'log' | 'wood' | 'stone';
export type BridgePart = 'end' | 'span' | 'pier';
export const BRIDGE_KINDS: readonly BridgeKind[] = ['log', 'wood', 'stone'];
export const BRIDGE_PARTS: readonly BridgePart[] = ['end', 'span', 'pier'];
/** 模型のマス一つのワールドでの大きさ（建物と同じ）。 */
export const BRIDGE_SCALE = 2.5;
/** 橋桁の一区間の長さ・たもとの長さ・橋の幅（模型のマス）。 */
export const SPAN_LEN = 8, END_LEN = 6, DECK_W = 8;
/** 橋桁の上の高さ（模型のマス）。種類ごと。 */
export const DECK_H: Record<BridgeKind, number> = { log: 2, wood: 3, stone: 4 };

/** 部品の番号（MODEL_VARIANTS の 'bridge'）。 */
export function bridgeVariant(kind: BridgeKind, part: BridgePart): number {
  return BRIDGE_KINDS.indexOf(kind) * BRIDGE_PARTS.length + BRIDGE_PARTS.indexOf(part);
}

export const BRIDGE_VARIANTS = BRIDGE_KINDS.length * BRIDGE_PARTS.length;

export function buildBridge(v: number): VoxelModel {
  const kind = BRIDGE_KINDS[Math.floor(v / BRIDGE_PARTS.length)] ?? 'wood';
  const part = BRIDGE_PARTS[v % BRIDGE_PARTS.length];
  if (kind === 'log') return part === 'end' ? logEnd() : part === 'span' ? logSpan() : new VoxelModel(1, 1, 1);
  if (kind === 'wood') return part === 'end' ? woodEnd() : part === 'span' ? woodSpan() : woodPier();
  return part === 'end' ? stoneEnd() : part === 'span' ? stoneSpan() : stonePier();
}

const WET = 0x2a3230;
/** 水に浸かる所は暗く湿って見える。 */
function wet(c: number, z: number, line = 1): number {
  return z < line ? mix(c, WET, 0.45) : c;
}

// ---- 丸太橋：太い丸太を二、三本渡し、上を少し削って歩けるようにした物。欄干はない。----

function logC(x: number, y: number, z: number, top: boolean): number {
  let c = pick(C.bark, x >> 1, y, z);
  if (top) c = mix(pick(C.wood, x, y, z), C.woodGrey[1], 0.3); // 踏まれて削れた上の面
  if (hh(x, y, z, 11) < 0.05) c = shade(c, 0.72); // 節
  return wet(jit(c, x, y, z, 0.05), z);
}

function logSpan(): VoxelModel {
  const m = new VoxelModel(SPAN_LEN, DECK_W, 3);
  // 丸太は三本（真ん中が太い）。ところどころ苔。
  for (const [yc, r] of [[2, 1.2], [4, 1.5], [6, 1.2]] as const)
    for (let x = 0; x < SPAN_LEN; x++)
      for (let y = 0; y < DECK_W; y++)
        for (let z = 0; z <= 2; z++) {
          const dy = y - yc, dz = z - 1;
          if (dy * dy + dz * dz > r * r) continue;
          let c = logC(x, y, z, z === 2);
          if (vn(x, y, z, 3, 41) > 0.8) c = mix(c, pick(C.moss, x, y, z), 0.5);
          m.put(x, y, z, withMat(c, MAT.beam));
        }
  return m;
}

function logEnd(): VoxelModel {
  // 岸に乗せた丸太の端と、それを押さえる石。x = 0 が岸の側、x = END_LEN - 1 が橋桁につながる。
  const m = new VoxelModel(END_LEN, DECK_W + 2, 3);
  for (const [yc, r] of [[3, 1.2], [5, 1.5], [7, 1.2]] as const)
    for (let x = 1; x < END_LEN; x++)
      for (let y = 0; y < DECK_W + 2; y++)
        for (let z = 0; z <= 2; z++) {
          const dy = y - yc, dz = z - 1;
          if (dy * dy + dz * dz > r * r) continue;
          m.put(x, y, z, withMat(logC(x, y, z, z === 2), MAT.beam));
        }
  // 丸太の切り口（年輪の明るい面）
  for (let y = 0; y < DECK_W + 2; y++) for (let z = 0; z <= 2; z++) if (m.get(1, y, z)) m.put(1, y, z, jit(0x7a6650, 1, y, z, 0.06));
  // 押さえの石
  for (const [x, y] of [[0, 1], [0, 8], [2, 0], [2, 9]] as const) m.box(x, y, 0, x + 1, y, 1, (xx, yy, zz) => withMat(jit(pick(C.stone, xx, yy, zz), xx, yy, zz, 0.06), MAT.stone));
  return m;
}

// ---- 木の橋：板を並べた桁と、両側の欄干。橋脚は水に立てた丸太の組。----

function plankC(x: number, y: number, z: number): number {
  // 板は橋の幅の向きに渡す（x ごとに一枚）。板の間は暗い。
  let c = pick(C.wood, x, 0, 7);
  if (hh(x, 0, 0, 12) < 0.12) c = pick(C.woodGrey, x, y, z); // 古い板
  if (hh(x, y, z, 13) < 0.04) c = shade(c, 0.7);
  return withMat(jit(c, x, y, z, 0.04), MAT.board);
}

function woodDeck(m: VoxelModel, x0: number, x1: number, h: number, posts: number[]): void {
  // 桁の下の二本の梁
  for (let x = x0; x <= x1; x++) for (const y of [1, DECK_W - 2]) m.put(x, y, h - 2, timberC(x, y, h - 2));
  // 板
  for (let x = x0; x <= x1; x++) for (let y = 0; y < DECK_W; y++) m.put(x, y, h - 1, x % 2 === 0 && hh(x, y, 1, 14) < 0.5 ? shade(plankC(x, y, h - 1), 0.88) : plankC(x, y, h - 1));
  // 欄干：柱と、上の横木
  for (const y of [0, DECK_W - 1]) {
    for (const x of posts) for (let z = h; z <= h + 3; z++) m.put(x, y, z, timberC(x, y, z));
    for (let x = x0; x <= x1; x++) m.put(x, y, h + 3, withMat(woodC(x, y, h + 3, C.woodGrey), MAT.beam));
  }
}

function woodSpan(): VoxelModel {
  const h = DECK_H.wood;
  const m = new VoxelModel(SPAN_LEN, DECK_W, h + 4);
  woodDeck(m, 0, SPAN_LEN - 1, h, [0]);
  return m;
}

function woodEnd(): VoxelModel {
  // 岸の石積みの台と、そこから下る板。x = 0 が岸の側。
  const h = DECK_H.wood;
  const m = new VoxelModel(END_LEN, DECK_W, h + 4);
  m.box(0, 0, 0, END_LEN - 1, DECK_W - 1, 0, (x, y, z) => masonry(x + y, z, 3700, x, y, { moss: 0.6 }));
  for (let x = 0; x < END_LEN; x++) {
    const top = Math.max(1, Math.round(((x + 1) / END_LEN) * h)); // 岸から桁へ上る
    for (let y = 0; y < DECK_W; y++) m.put(x, y, top - 1, plankC(x, y, top - 1));
    for (const y of [1, DECK_W - 2]) for (let z = 1; z < top - 1; z++) m.put(x, y, z, timberC(x, y, z));
  }
  // 橋の入り口の太い柱
  for (const y of [0, DECK_W - 1]) for (let z = 0; z <= h + 4; z++) m.put(END_LEN - 1, y, z, timberC(END_LEN - 1, y, z));
  for (const y of [0, DECK_W - 1]) for (let x = 2; x < END_LEN; x++) m.put(x, y, Math.round(((x + 1) / END_LEN) * h) + 2, withMat(woodC(x, y, 0, C.woodGrey), MAT.beam));
  return m;
}

function woodPier(): VoxelModel {
  // 水に立てた二本一組の丸太と、それを結ぶ斜めの筋交い。
  const h = DECK_H.wood;
  const m = new VoxelModel(2, DECK_W, h);
  for (const y of [1, DECK_W - 2]) for (let z = 0; z < h - 2; z++) m.put(0, y, z, wet(timberC(0, y, z), z));
  m.beam([1, 1, 0], [1, DECK_W - 2, h - 3], 0.4, (x, y, z) => wet(timberC(x, y, z), z));
  return m;
}

// ---- 石のアーチ橋：切り石の桁と低い胸壁。橋脚は上流へ尖った水切りつき。----

function stoneDeckC(x: number, y: number, z: number): number {
  let c = pick(C.stoneLight, x >> 1, y >> 1, 9);
  if (hh(x >> 1, y >> 1, 0, 15) < 0.15) c = pick(C.stone, x, y, z);
  if ((x >> 1) % 2 === 0 && y % 3 === 0) c = shade(c, 0.9); // 敷石の目地
  return withMat(jit(c, x, y, z, 0.04), MAT.stone);
}

function stoneSpan(): VoxelModel {
  const h = DECK_H.stone;
  const m = new VoxelModel(SPAN_LEN, DECK_W, h + 2);
  for (let x = 0; x < SPAN_LEN; x++) {
    // アーチ：両側の面は、区間の真ん中ほど下が開く（水面の近くに暗い穴が見える）。
    const t = Math.abs(x - (SPAN_LEN - 1) / 2) / ((SPAN_LEN - 1) / 2);
    const zb = Math.round((1 - t * t) * (h - 2));
    for (const y of [0, DECK_W - 1]) for (let z = zb; z < h; z++) m.put(x, y, z, wet(masonry(x, z, 3800, x, y, { moss: 0.5 }), z));
    // アーチの内側の天井（暗い）
    for (let y = 1; y < DECK_W - 1; y++) m.put(x, y, Math.max(zb, 1), shade(masonry(x, zb, 3801, x, y, { dark: true, moss: 0 }), 0.7));
    for (let y = 0; y < DECK_W; y++) m.put(x, y, h - 1, stoneDeckC(x, y, h - 1));
    // 胸壁
    for (const y of [0, DECK_W - 1]) for (let z = h; z <= h + 1; z++) m.put(x, y, z, masonry(x, z, 3802, x, y, { moss: 0.3 }));
  }
  return m;
}

function stoneEnd(): VoxelModel {
  // 岸の石積みのたもと：胸壁が外へ開き、端に低い柱。x = 0 が岸の側。
  const h = DECK_H.stone;
  const m = new VoxelModel(END_LEN, DECK_W + 2, h + 3);
  for (let x = 0; x < END_LEN; x++) {
    const top = Math.max(1, Math.round(((x + 2) / (END_LEN + 1)) * h));
    for (let y = 1; y <= DECK_W; y++) for (let z = 0; z < top; z++) m.put(x, y, z, z === top - 1 ? stoneDeckC(x, y, z) : masonry(x + y, z, 3803, x, y, { moss: 0.7 }));
    // 外へ開く胸壁
    const spread = x < 2 ? 1 : 0;
    for (const y of [1 - spread, DECK_W + spread]) for (let z = top; z <= top + 1; z++) m.put(x, y, z, masonry(x, z, 3804, x, y, { moss: 0.4 }));
  }
  for (const y of [0, DECK_W + 1]) for (let z = 0; z <= h + 2; z++) m.put(0, y, z, masonry(0, z, 3805, 0, y, { moss: 0.3 }));
  return m;
}

function stonePier(): VoxelModel {
  // 区間の継ぎ目の下の太い橋脚。上流と下流（y の両端）へ尖った水切り。
  const h = DECK_H.stone;
  const m = new VoxelModel(3, DECK_W + 4, h);
  for (let y = 0; y < DECK_W + 4; y++) {
    const tip = Math.min(y, DECK_W + 3 - y); // 両端ほど細い
    for (let x = 0; x < 3; x++) {
      if (tip < 2 && x !== 1) continue;
      for (let z = 0; z < h - 1; z++) m.put(x, y, z, wet(masonry(x + y, z, 3806, x, y, { moss: 0.8 }), z, 2));
    }
  }
  return m;
}
