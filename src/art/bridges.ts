// 橋のモデル（設計書 §48「渡る所」）：丸太橋・欄干のある木の橋・石のアーチ橋。
// 川幅に合わせて並べられるよう、たもと・橋桁の一区間・橋脚・欄干を部品にし、焼く画像の数を種類×部品に抑える。
// 欄干を桁から分けるのは、手前の欄干が橋の上の人の足を隠し、奥の欄干が人の後ろに来るよう、別々に並べて描くため（render/bridges.ts）。
// どの部品も x の向きに架かり、y が橋の幅、真ん中が置く点。歩く決まりは平面のままで、桁の高さは見た目だけ。
import { VoxelModel, shade, pick, MAT, withMat } from '../render/voxel';
import { C, hh, jit, mix, vn, masonry, timberC, woodC } from './models';

export type BridgeKind = 'log' | 'wood' | 'stone';
export type BridgePart = 'end' | 'span' | 'pier' | 'rail' | 'broken' | 'patch';
export const BRIDGE_KINDS: readonly BridgeKind[] = ['log', 'wood', 'stone'];
/** broken は落ちた所の手前の、崩れかけた桁（崩れた側が +x）。patch は落ちた所に渡した板（石の桁の高さ）。崩れた大橋が使う。 */
export const BRIDGE_PARTS: readonly BridgePart[] = ['end', 'span', 'pier', 'rail', 'broken', 'patch'];
/** モデルのマス一つのワールドでの大きさ（建物と同じ）。 */
export const BRIDGE_SCALE = 2.5;
/** 橋桁の一区間の長さ・たもとの長さ・桁の幅（モデルのマス）。欄干は桁の両端の列に立つ。 */
export const SPAN_LEN = 8, END_LEN = 6, DECK_W = 9;
/** 桁の上の面の高さ（モデルのマス）。種類ごと。 */
export const DECK_H: Record<BridgeKind, number> = { log: 2, wood: 3, stone: 4 };

export function bridgeVariant(kind: BridgeKind, part: BridgePart): number {
  return BRIDGE_KINDS.indexOf(kind) * BRIDGE_PARTS.length + BRIDGE_PARTS.indexOf(part);
}

export const BRIDGE_VARIANTS = BRIDGE_KINDS.length * BRIDGE_PARTS.length;

export function buildBridge(v: number): VoxelModel {
  const kind = BRIDGE_KINDS[Math.floor(v / BRIDGE_PARTS.length)] ?? 'wood';
  const part = BRIDGE_PARTS[v % BRIDGE_PARTS.length];
  const none = () => new VoxelModel(1, 1, 1);
  if (part === 'broken') return stoneBroken();
  if (part === 'patch') return plankPatch();
  if (kind === 'log') return part === 'end' ? logEnd() : part === 'span' ? logSpan() : none();
  if (kind === 'wood') return part === 'end' ? woodEnd() : part === 'span' ? woodSpan() : part === 'pier' ? woodPier() : woodRail();
  return part === 'end' ? stoneEnd() : part === 'span' ? stoneSpan() : part === 'pier' ? stonePier() : stoneRail();
}

const WET = 0x2a3230;
/** 水に浸かる所は暗く湿って見える。 */
function wet(c: number, z: number, line = 1): number {
  return z < line ? mix(c, WET, 0.45) : c;
}

/** たもとの坂：x（岸の側が 0）での上の面の高さ。 */
function ramp(x: number, h: number): number {
  return Math.max(1, Math.round(((x + 1) / END_LEN) * h));
}

// ---- 丸太橋：太い丸太を三本渡し、上を削って歩けるようにした物。欄干はない。----

function logC(x: number, y: number, z: number, top: boolean): number {
  let c = pick(C.bark, x >> 1, y, z);
  if (top) c = mix(pick(C.wood, x, y, z), 0x8a7a60, 0.45); // 踏まれて削れた明るい上の面
  if (hh(x, y, z, 11) < 0.05) c = shade(c, 0.72); // 節
  return wet(jit(c, x, y, z, 0.05), z);
}

function logs(m: VoxelModel, x0: number, x1: number): void {
  for (const [yc, r] of [[1.5, 1.4], [4, 1.6], [6.5, 1.4]] as const)
    for (let x = x0; x <= x1; x++)
      for (let y = 0; y < DECK_W; y++)
        for (let z = 0; z <= 2; z++) {
          const dy = y - yc, dz = z - 0.8;
          if (dy * dy + dz * dz > r * r) continue;
          let c = logC(x, y, z, z === 2);
          if (vn(x, y, z, 3, 41) > 0.82) c = mix(c, pick(C.moss, x, y, z), 0.5);
          m.put(x, y, z, withMat(c, MAT.beam));
        }
}

function logSpan(): VoxelModel {
  const m = new VoxelModel(SPAN_LEN, DECK_W, 3);
  logs(m, 0, SPAN_LEN - 1);
  return m;
}

function logEnd(): VoxelModel {
  // 岸に乗せた丸太の端と、それを押さえる石。x = 0 が岸の側。
  const m = new VoxelModel(END_LEN, DECK_W, 3);
  logs(m, 2, END_LEN - 1);
  for (let y = 0; y < DECK_W; y++) for (let z = 0; z <= 2; z++) if (m.get(2, y, z)) m.put(2, y, z, jit(0x7a6650, 2, y, z, 0.06)); // 切り口
  for (const [x, y] of [[0, 0], [1, 3], [0, 6], [1, 8]] as const)
    m.box(x, y, 0, x + 1, y, x === 0 ? 1 : 0, (xx, yy, zz) => withMat(jit(pick(C.stone, xx, yy, zz), xx, yy, zz, 0.06), MAT.stone));
  return m;
}

// ---- 木の橋：板を並べた桁と、両側の欄干。橋脚は水に立てた丸太の組。----

function plankC(x: number, y: number, z: number): number {
  // 板は橋の幅の向きに渡す（x ごとに一枚）。明るい色で、上から見て道の続きと読めるように。
  let c = mix(pick(C.wood, x, 0, 7), 0x9a8566, 0.45);
  if (hh(x, 0, 0, 12) < 0.15) c = mix(pick(C.woodGrey, x, y, z), 0x8a8070, 0.3); // 古い板
  if (x % 3 === 2) c = shade(c, 0.78); // 板の継ぎ目
  if (hh(x, y, z, 13) < 0.04) c = shade(c, 0.75);
  return withMat(jit(c, x, y, z, 0.04), MAT.board);
}

function woodDeck(m: VoxelModel, x: number, top: number): void {
  for (let y = 0; y < DECK_W; y++) m.put(x, y, top - 1, plankC(x, y, top - 1));
  for (const y of [1, DECK_W - 2]) for (let z = 0; z < top - 1; z++) m.put(x, y, z, wet(timberC(x, y, z), z)); // 桁の下の梁
}

function woodSpan(): VoxelModel {
  const m = new VoxelModel(SPAN_LEN, DECK_W, DECK_H.wood);
  for (let x = 0; x < SPAN_LEN; x++) woodDeck(m, x, DECK_H.wood);
  return m;
}

function woodRail(): VoxelModel {
  // 桁の高さから上の欄干：柱と、上と中ほどの横木。
  const h = DECK_H.wood, m = new VoxelModel(SPAN_LEN, 1, h + 4);
  for (let z = h; z <= h + 3; z++) m.put(0, 0, z, timberC(0, 0, z));
  for (let x = 0; x < SPAN_LEN; x++) {
    m.put(x, 0, h + 3, withMat(woodC(x, 0, h + 3, C.woodGrey), MAT.beam));
    if (x % 2 === 0) m.put(x, 0, h + 1, withMat(shade(woodC(x, 0, h + 1, C.woodGrey), 0.85), MAT.beam));
  }
  return m;
}

function woodEnd(): VoxelModel {
  // 岸の石積みの台から桁へ上る板と、橋の入り口の太い柱。x = 0 が岸の側。
  const h = DECK_H.wood, m = new VoxelModel(END_LEN, DECK_W, h + 5);
  m.box(0, 0, 0, 2, DECK_W - 1, 0, (x, y, z) => masonry(x + y, z, 3700, x, y, { moss: 0.6 }));
  for (let x = 0; x < END_LEN; x++) woodDeck(m, x, ramp(x, h));
  for (const y of [0, DECK_W - 1]) for (let z = 0; z <= h + 4; z++) m.put(END_LEN - 1, y, z, timberC(END_LEN - 1, y, z));
  return m;
}

function woodPier(): VoxelModel {
  // 水に立てた丸太の組と、それを結ぶ斜めの筋交い。
  const h = DECK_H.wood, m = new VoxelModel(2, DECK_W + 2, h);
  for (const y of [0, 2, DECK_W - 1, DECK_W + 1]) for (let z = 0; z < h - 1; z++) m.put(0, y, z, wet(timberC(0, y, z), z));
  m.beam([1, 2, 0], [1, DECK_W - 1, h - 2], 0.4, (x, y, z) => wet(timberC(x, y, z), z));
  return m;
}

// ---- 石のアーチ橋：敷石の桁と低い胸壁。橋脚は上流と下流へ尖った水切りつき。----

function pavingC(x: number, y: number, z: number): number {
  // 敷石は道と同じ明るい土色に寄せ、横の石積みと見分けられるようにする。
  let c = mix(pick(C.stoneLight, x >> 1, y >> 1, 9), 0x8c826e, 0.55);
  if (hh(x >> 1, y >> 1, 0, 15) < 0.18) c = shade(c, 0.9);
  if ((x + (y >> 1)) % 3 === 0 && y % 2 === 0) c = shade(c, 0.86); // 目地
  return withMat(jit(c, x, y, z, 0.04), MAT.stone);
}

function stoneSide(x: number, y: number, z: number, s: number): number {
  return wet(masonry(x, z, s, x, y, { moss: 0.55 }), z);
}

function stoneSpan(): VoxelModel {
  const h = DECK_H.stone, m = new VoxelModel(SPAN_LEN, DECK_W, h);
  for (let x = 0; x < SPAN_LEN; x++) {
    // アーチ：区間の真ん中ほど、両側の面の下が開く（水面の近くに暗い穴が見える）。継ぎ目は橋脚の上。
    const t = Math.abs(x - (SPAN_LEN - 1) / 2) / ((SPAN_LEN - 1) / 2);
    const zb = Math.round((1 - t * t) * (h - 2));
    for (const y of [0, DECK_W - 1]) {
      for (let z = zb; z < h - 1; z++) m.put(x, y, z, stoneSide(x, y, z, 3800));
      if (zb > 0) m.put(x, y, zb, shade(stoneSide(x, y, zb, 3801), 0.8)); // 迫石の縁
    }
    for (let y = 1; y < DECK_W - 1; y++) m.put(x, y, Math.max(zb, 1), shade(masonry(x, zb, 3801, x, y, { dark: true }), 0.6)); // アーチの内（暗い）
    for (let y = 0; y < DECK_W; y++) m.put(x, y, h - 1, pavingC(x, y, h - 1));
  }
  return m;
}

function stoneRail(): VoxelModel {
  // 低い胸壁：笠石を一段明るく。
  const h = DECK_H.stone, m = new VoxelModel(SPAN_LEN, 1, h + 2);
  for (let x = 0; x < SPAN_LEN; x++) {
    m.put(x, 0, h, masonry(x, h, 3802, x, 0, { moss: 0.35 }));
    m.put(x, 0, h + 1, withMat(jit(pick(C.stoneLight, x >> 1, 0, 3), x, 0, h + 1, 0.04), MAT.stone));
  }
  return m;
}

function stoneEnd(): VoxelModel {
  // 岸の石積みのたもと：桁へ上る敷石と、外へ少し開く胸壁、岸の側の端に低い柱。x = 0 が岸の側。
  const h = DECK_H.stone, m = new VoxelModel(END_LEN, DECK_W + 2, h + 3);
  for (let x = 0; x < END_LEN; x++) {
    const top = ramp(x, h);
    for (let y = 1; y <= DECK_W; y++) for (let z = 0; z < top; z++) m.put(x, y, z, z === top - 1 ? pavingC(x, y, z) : masonry(x + y, z, 3803, x, y, { moss: 0.7 }));
    const out = x < 2 ? 1 : 0; // 岸の側で開く
    for (const y of [1 - out, DECK_W + out]) {
      for (let z = 0; z < top; z++) m.put(x, y, z, masonry(x + y, z, 3803, x, y, { moss: 0.7 }));
      for (let z = top; z <= top + 1; z++) m.put(x, y, z, masonry(x, z, 3804, x, y, { moss: 0.4 }));
    }
  }
  for (const y of [0, DECK_W + 1]) for (let z = 0; z <= 4; z++) m.put(0, y, z, z === 4 ? withMat(pick(C.stoneLight, 0, y, 4), MAT.stone) : masonry(0, z, 3805, 0, y, { moss: 0.3 }));
  return m;
}

function stonePier(): VoxelModel {
  // 区間の継ぎ目の下の太い橋脚。上流と下流（y の両端）へ尖った水切り。
  const h = DECK_H.stone, m = new VoxelModel(3, DECK_W + 4, h - 1);
  for (let y = 0; y < DECK_W + 4; y++) {
    const tip = Math.min(y, DECK_W + 3 - y);
    for (let x = 0; x < 3; x++) {
      if (tip < 2 && x !== 1) continue;
      for (let z = 0; z < h - 1; z++) m.put(x, y, z, wet(masonry(x + y, z, 3806, x, y, { moss: 0.8 }), z, 2));
    }
  }
  return m;
}

// ---- 崩れた大橋（設計書 §19 の特別な場所）：石のアーチ橋の真ん中の一区間が落ちた姿と、直した後の板。----

function stoneBroken(): VoxelModel {
  // 石の桁の一区間で、+x の側が崩れている：敷石は端ほど欠け、横の面はもっと深く欠けて、ぎざぎざの端になる。
  const m = stoneSpan(), h = DECK_H.stone;
  for (let x = 3; x < SPAN_LEN; x++)
    for (let y = 0; y < DECK_W; y++)
      for (let z = 0; z < h; z++) {
        if (!m.get(x, y, z)) continue;
        const keep = 1 - (x - 3) / 4.5 - (z < h - 1 ? 0.25 : 0) + (hh(x, y, z, 3900) - 0.5) * 0.7;
        if (keep < 0.35) m.put(x, y, z, 0);
      }
  return m;
}

function plankPatch(): VoxelModel {
  // 落ちた所に渡した板：両側の石の桁に乗る二本の太い梁と、その上の板（石の桁と同じ高さ）。縄の手すり代わりの杭。
  const h = DECK_H.stone, m = new VoxelModel(SPAN_LEN, DECK_W, h + 3);
  for (let x = 0; x < SPAN_LEN; x++) {
    for (const y of [1, DECK_W - 2]) m.put(x, y, h - 2, timberC(x, y, h - 2));
    for (let y = 1; y < DECK_W - 1; y++) if (hh(x, y, 0, 3901) > 0.06) m.put(x, y, h - 1, plankC(x, y, h - 1));
  }
  for (const [x, y] of [[0, 0], [SPAN_LEN - 1, 0], [0, DECK_W - 1], [SPAN_LEN - 1, DECK_W - 1]] as const) for (let z = h - 2; z <= h + 2; z++) m.put(x, y, z, timberC(x, y, z));
  return m;
}
