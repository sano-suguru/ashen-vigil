// 崖の段差を地面の絵に描き込む（設計書 §17）。モデルは立てない：壁を立てると、どちらが高いかが形から読めなかった。
// 段差は崖の物（world の cliff）の帯に描く。高い側の縁を明るく、帯は岩肌の面として暗く縦の筋を入れ、低い側の足元を薄く暗くする。
// 日の影は地面の色に焼かない：濃さは時刻・天気・雲で変わるので、影の形（cliffShade）だけを塊ごとの型に焼き、
// ほかの物の影と同じ層に、同じ濃さで重ねる（renderer.ts の drawSunShadows）。太陽は世界に決まった向きなので、形は変わらない。
// 帯の形は塞ぐマス（world.ts の eachCliffCell）と同じなので、描いた岩肌の所だけが通れない。
// 絵は地面に焼くので、カメラを回すと一緒に回る。崖の面がこちらを向く向きでは段に、奥を向く向きでは縁と溝に見えるが、
// どの向きでも明るい縁の側が高いと読める。
import type { Prop } from '../game/types';
import { hash2 as hash2__, valueNoise as valueNoise__ } from '../core/rng';
import { CLIFF_HALF_LEN, CLIFF_HALF_W } from '../game/constants';
import { SUN_DIR, SUN_ELEV, SUN_TUNE } from './sun';
const hash2 = hash2__, valueNoise = valueNoise__;

const HL = CLIFF_HALF_LEN, HT = CLIFF_HALF_W;
/** 足元の暗がりの幅。 */
const SHADOW = 5;
/** 崖の高さ（日の影の長さを決める。ワールドの単位）。 */
const RISE = 22;
/** 日と反対の向き（世界の単位ベクトル）と、縁から影が伸びる長さ（ほかの物の影と同じ長さの倍率で）。 */
const AWAY_X = -SUN_DIR[0], AWAY_Y = -SUN_DIR[1];
const SHADE_LEN = (RISE * SUN_TUNE.len) / Math.tan(SUN_ELEV);
/** 帯と影にかかるかを見る広さ。 */
export const CLIFF_REACH = HL + HT + SHADE_LEN + 4;

/** away は、低い側の向きが日と反対の向きにどれだけ沿うか（0 以下なら日を向いた崖で、低い側に影を落とさない）。 */
export interface CliffSeg { x: number; y: number; ax: number; ay: number; nx: number; ny: number; away: number; }

/** 世界ごとの崖の物（物の並びは作った後に増えるが、崖は増えないので一度だけ拾う）。 */
const cliffsOf = new WeakMap<readonly Prop[], Prop[]>();
export function cliffProps(props: readonly Prop[]): readonly Prop[] {
  let all = cliffsOf.get(props);
  if (!all) cliffsOf.set(props, (all = props.filter((p) => p.kind === 'cliff')));
  return all;
}

/** 塊にかかる崖の帯（集落を開いて片付けた崖は描かない）。 */
export function cliffSegs(props: readonly Prop[], x0: number, y0: number, x1: number, y1: number): CliffSeg[] {
  const out: CliffSeg[] = [];
  for (const p of cliffProps(props)) {
    if (p.hidden) continue;
    if (p.x < x0 - CLIFF_REACH || p.x > x1 + CLIFF_REACH || p.y < y0 - CLIFF_REACH || p.y > y1 + CLIFF_REACH) continue;
    const r = p.rot ?? 0;
    // 向きは等高線に沿う（world.ts）。帯に直角の (−sin, cos) が低い側。
    const nx = -Math.sin(r), ny = Math.cos(r);
    out.push({ x: p.x, y: p.y, ax: Math.cos(r), ay: Math.sin(r), nx, ny, away: nx * AWAY_X + ny * AWAY_Y });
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
    if (au > HL || Math.abs(v) > HT + SHADOW + 10) continue;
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
    // 岩肌：下ほど暗く、帯を横切る向きの縦の筋。日の当たり方は描く時の影で変わるので、ここでは向きで変えない。
    const t = (bv - top) / (bot - top);
    const along = bu + s.x * s.ax + s.y * s.ay;
    const streak = valueNoise(along / 2.2, (bv + along * 0.15) / 14, seed + 613);
    k = (0.66 - t * 0.22) * (0.8 + streak * 0.4);
    if (hash2(x, y, seed + 617) > 0.97) k *= 1.2;
  } else if (bv < bot + SHADOW) {
    // 足元の暗がり（窪みに光が届きにくい分。日の影ではない）。
    const t = (bv - bot) / SHADOW;
    k = 0.72 + 0.28 * t;
  } else return;
  rgb[0] *= k; rgb[1] *= k; rgb[2] *= k;
}

/**
 * (x, y) が崖の日の影に入るか。縁（高い側の台の端）から日の方へ見上げて、崖の高さに遮られるかで決める。
 * 崖を区切りごとの四角い影にすると、曲がった所で区切りの角が飛び出して縁がぎざぎざになったので、ドットごとに求める。
 * 縁は帯ごとの直線とし、日へ向かう線が縁を横切る所が、その帯の長さの内にあれば遮られる（帯の端の先の影は斜めに伸びる）。
 * 岩肌の上の点は、自分の高さ（下ほど低い）より上を通る縁にだけ遮られる。台の上の点は影にしない。
 */
export function cliffShade(segs: readonly CliffSeg[], x: number, y: number, seed: number): boolean {
  const wob = (valueNoise(x / 7, y / 7, seed + 611) - 0.5) * 4;
  const top = -HT + wob, bot = HT + wob * 0.6;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.away <= 0.02) continue;
    const dx = x - s.x, dy = y - s.y;
    if (dx > CLIFF_REACH || dx < -CLIFF_REACH || dy > CLIFF_REACH || dy < -CLIFF_REACH) continue;
    const v = dx * s.nx + dy * s.ny;
    if (v <= top + 1) continue;
    // 日へ向かって縁までの道のり（水平）と、その時の縁の上の位置。
    const t = (v - top) / s.away;
    if (t > SHADE_LEN) continue;
    const u = dx * s.ax + dy * s.ay - t * (AWAY_X * s.ax + AWAY_Y * s.ay);
    if (u > HL || u < -HL) continue;
    // 自分の高さ（崖の高さを 1 として）。縁から t 進むと、日の線は t / SHADE_LEN だけ下がる。
    const h = v < bot ? (bot - v) / (bot - top) : 0;
    if (1 - t / SHADE_LEN > h) return true;
  }
  return false;
}
