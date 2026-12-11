// 崖の段差を地面の絵に描き込む（開発中の見比べ。window.__cliffLook）。
// 'voxel'：今の岩の壁のモデルだけ。'paint'：地面の絵の段差だけ（モデルを描かない）。'both'：絵の段差の上にモデルも描く。
// 段差は崖の物（world の cliff）の塞ぐ形の帯に描く。高い側の縁を明るく、帯は岩肌の面として暗く縦の筋を入れ、低い側の足元に影を落とす。
import type { Prop } from '../game/types';
import { hash2 as hash2__, valueNoise as valueNoise__ } from '../core/rng';
import { PROP_SCALE } from '../game/constants';
const hash2 = hash2__, valueNoise = valueNoise__;

export type CliffLook = 'voxel' | 'paint' | 'both';
export function cliffLook(): CliffLook {
  const v = (globalThis as { __cliffLook?: string }).__cliffLook;
  return v === 'paint' || v === 'both' ? v : 'voxel';
}

/** 崖のモデル（22×12）の大きさ。帯の長さの半分と、幅の半分。 */
const HL = 11 * PROP_SCALE.cliff + 3, HT = 6 * PROP_SCALE.cliff;
/** 足元の影の幅。 */
const SHADOW = 11;
/** 帯にかかるかを見る広さ。 */
export const CLIFF_REACH = HL + SHADOW + 4;

export interface CliffSeg { x: number; y: number; ax: number; ay: number; nx: number; ny: number; }

/** 塊にかかる崖の帯。 */
export function cliffSegs(props: readonly Prop[], x0: number, y0: number, x1: number, y1: number): CliffSeg[] {
  const out: CliffSeg[] = [];
  for (const p of props) {
    if (p.kind !== 'cliff' || p.hidden) continue;
    if (p.x < x0 - CLIFF_REACH || p.x > x1 + CLIFF_REACH || p.y < y0 - CLIFF_REACH || p.y > y1 + CLIFF_REACH) continue;
    const r = p.rot ?? 0;
    // 向きは等高線に沿う（world.ts）。帯に直角の (−sin, cos) が低い側。
    out.push({ x: p.x, y: p.y, ax: Math.cos(r), ay: Math.sin(r), nx: -Math.sin(r), ny: Math.cos(r) });
  }
  return out;
}

/**
 * (x, y) の色に崖の段差を描き込む。rgb を書き換える。
 * 帯どうしは重なるので、いちばん内側に入る帯を選ぶ（隣の帯の影が、別の帯の面に落ちないように）。
 */
export function paintCliff(segs: readonly CliffSeg[], x: number, y: number, seed: number, rgb: number[]): void {
  let best = -1, bv = 0, bu = 0, bd = -1e9;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const dx = x - s.x, dy = y - s.y;
    if (dx > CLIFF_REACH || dx < -CLIFF_REACH || dy > CLIFF_REACH || dy < -CLIFF_REACH) continue;
    const u = dx * s.ax + dy * s.ay, v = dx * s.nx + dy * s.ny;
    const au = Math.abs(u);
    if (au > HL) continue;
    // 帯の内に入る深さ（縁で 0、外で負）。端は短く丸め、隣の帯とつながるようにする。
    const depth = Math.min(HL - au, HT + SHADOW - Math.abs(v));
    if (depth > bd) { bd = depth; best = i; bv = v; bu = u; }
  }
  if (best < 0) return;
  const s = segs[best];
  // 縁を岩らしく欠けさせる。
  const wob = (valueNoise(x / 7, y / 7, seed + 611) - 0.5) * 4;
  const top = -HT + wob, bot = HT + wob * 0.6;
  let k: number, lift: number;
  if (bv < top - 10) return;
  if (bv < top) {
    // 高い側の地面：縁に向かって少し明るく（台地の上に光が当たる）。
    lift = 0.06 * (1 - (top - bv) / 10);
    k = 1 + lift;
  } else if (bv < top + 2) {
    k = 1.45; // 縁の明るい線
  } else if (bv < bot) {
    // 岩肌：下ほど暗く、帯を横切る向きの縦の筋。向きで明るさを少し変える（光は画面の上から）。
    const t = (bv - top) / (bot - top);
    const along = bu + s.x * s.ax + s.y * s.ay;
    const streak = valueNoise(along / 2.2, (bv + along * 0.15) / 14, seed + 613);
    k = (0.62 - t * 0.26) * (0.8 + streak * 0.4) * (0.94 + s.ny * 0.1);
    if (hash2(x, y, seed + 617) > 0.97) k *= 1.2;
  } else if (bv < bot + SHADOW) {
    // 足元の影。
    const t = (bv - bot) / SHADOW;
    k = 0.5 + 0.5 * t * t;
  } else return;
  rgb[0] *= k; rgb[1] *= k; rgb[2] *= k;
}
