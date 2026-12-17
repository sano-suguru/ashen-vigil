// 橋を部品から組んで並べる（設計書 §48「渡る所」）。部品のモデルは art/bridges.ts。
// 歩く決まりは平面のままなので、桁の高さの分だけ橋の上の人を持ち上げて描く（deckLift）。
// 描く順：橋脚は水の高さなので地面のすぐ後。桁とたもとは奥の縁をソートキーにし、桁の上の人も、橋の向こうの物も正しく前後する。
// 欄干は一本ずつ自分の位置をソートキーにするので、奥の欄干は人の後ろ、手前の欄干は人の足の前に来る。
import type { Bridge } from '../world/world';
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

/** 持ち上げない区間（崩れた大橋の落ちた所。橋に沿った距離 at から ±half）。 */
export interface LiftGap { at: number; half: number }
export type LiftBridge = Bridge & { gap?: LiftGap };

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
  const railed = b.kind !== 'log';
  for (let i = 0; i < n; i++) {
    const a = -j + step * (i + 0.5);
    if (railed && i > 0) add('pier', at(a - step / 2), b.ang, 2, HALF_W);
    add('span', at(a), b.ang, SPAN / 2, HALF_W);
    if (railed) for (const c of [-RAIL_OFF, RAIL_OFF]) add('rail', at(a, c), b.ang, SPAN / 2, 1);
  }
  // たもとは x = 0 が岸の側なので、向こう岸のたもとは逆向きに置く。
  add('end', at(-j - END / 2 + 1), b.ang, END / 2, HALF_W);
  add('end', at(j + END / 2 - 1), b.ang + Math.PI, END / 2, HALF_W);
  cache.set(b, out);
  return out;
}

/** (x, y) に立つ人を、橋の上なら桁の高さだけ持ち上げる（ワールドの単位）。たもとでは坂に沿って下がる。 */
export function deckLift(bridges: readonly LiftBridge[], x: number, y: number): number {
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const dx = x - b.x, dy = y - b.y, reach = b.half + END;
    if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
    const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
    const across = -dx * ay + dy * ax;
    if (across > HALF_W || across < -HALF_W) continue;
    const a = dx * ax + dy * ay;
    if (b.gap && Math.abs(a - b.gap.at) < b.gap.half) continue; // 落ちた所（凍った川の上を歩く人は、水の高さのまま）
    const along = Math.abs(a), j = joint(b), h = DECK_H[b.kind] * BRIDGE_SCALE;
    if (along <= j) return h;
    if (along < j + END) return h * (1 - (along - j) / END);
  }
  return 0;
}

type BrokenBridge = NonNullable<import('../world/world').World['brokenBridge']>;
interface Broken { as: LiftBridge; asShut: LiftBridge; open: BridgePiece[]; shut: BridgePiece[] }
const brokenCache = new WeakMap<BrokenBridge, Broken>();

/**
 * 崩れた大橋（設計書 §19）：石のアーチ橋と同じ部品で、川幅に合わせて組み、真ん中の一区間を落とす。
 * 落ちた所の両側の桁は崩れかけた姿で、胸壁もない。浄化して渡れるようになると（open）、落ちた所に板を渡す。
 * as・asShut は、桁の上の人を持ち上げる時（deckLift）に使う、ふつうの橋としての形（崩れている間は、落ちた所と崩れかけた桁を除く）。
 * 大橋の half は川の半分の幅 + 30 で、道の橋（+ 12）より長い：岸の上にも石の桁が続く（大きな橋の取り付けの道）。
 * 落ちた所の両隣に崩れかけた桁を置けるよう、桁は三区間以上になる。
 */
export function brokenBridgeOf(bb: BrokenBridge): Broken {
  const got = brokenCache.get(bb);
  if (got) return got;
  const as: LiftBridge = { x: bb.x, y: bb.y, ang: bb.ang, half: bb.half, kind: 'stone', river: -1, i: -1, roads: 0, link: false };
  const all = bridgePieces(as);
  cache.delete(as);
  const spans = all.filter((p) => p.part === 'span'), n = spans.length, m = Math.floor(n / 2), gap = spans[m];
  const half = gap.hl, ax = Math.cos(bb.ang), ay = Math.sin(bb.ang);
  // 落ちた区間からの、橋に沿った距離（どの区間の物かを見分ける）。
  const from = (p: BridgePiece) => (p.x - gap.x) * ax + (p.y - gap.y) * ay;
  const shut: BridgePiece[] = [];
  for (const p of all) {
    const d = from(p);
    if ((p.part === 'span' || p.part === 'rail') && Math.abs(d) < half) continue; // 落ちた区間
    if (p.part === 'rail' && Math.abs(d) < half * 3) continue; // 両隣の胸壁も落ちた
    if (p.part === 'span' && Math.abs(d) < half * 3 && n >= 3) {
      // 崩れかけた桁：崩れた側（+x）を落ちた所へ向ける。
      shut.push({ ...p, part: 'broken', variant: bridgeVariant('stone', 'broken'), ang: d < 0 ? bb.ang : bb.ang + Math.PI });
      continue;
    }
    shut.push(p);
  }
  const open = [...shut, { ...gap, part: 'patch' as const, variant: bridgeVariant('stone', 'patch') }];
  const asShut: LiftBridge = { ...as, gap: { at: (gap.x - bb.x) * ax + (gap.y - bb.y) * ay, half: half * (n >= 3 ? 3 : 1) } };
  const out = { as, asShut, open, shut };
  brokenCache.set(bb, out);
  return out;
}
