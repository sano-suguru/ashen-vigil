// 地面の小鳥（設計書 §10「地面の小鳥」）。昼、畑・草地・集落の地面で小さな群れが跳ねてついばみ、人や獣や亡者が近づくと一斉に飛び立つ。
// 鴉（黒い群れが空を舞う。兆しと敵）と紛れないよう、小さく明るい色で、ふだんは地面にいて、飛ぶのは飛び立って去る間だけ。
// 置き場所は §15 に従い、原因から決める：農地の畑の跡（草の種）に多く、森の縁の草地と集落の地面にもいる。森の奥（梢にいて見えない）・道・水・灰の荒野・穢れた地面にはいない。
// 大きなうねりで濃い所と何もない所を作り、季節（冬は少なく、群れは大きい）・天気（雨と嵐の日はいない）・昼の明るさで数が変わる。
// 環境音（§19）の、農地の昼の雲雀・森の昼の鳥と同じ所に姿を置く。
// 群れのいる所は世界のマスごとに決まり（保持しない）、飛び立った・降りてくる間の動きだけを描画側が保持する（ゲームの状態にはアクセスしない）。
import { G_FIELD as G_FIELD_, G_GRASS as G_GRASS_, G_FOREST as G_FOREST_, G_VILLAGE as G_VILLAGE_, G_GRAVE as G_GRAVE_, G_RUIN as G_RUIN_, G_SWAMP as G_SWAMP_ } from '../world/world';
import { B_ASH as B_ASH_, B_BATTLE as B_BATTLE_, B_HIGH as B_HIGH_, B_SWAMP as B_SWAMP_ } from '../world/terrain';
import type { Weather } from '../game/types';
// マスごとに何度も読むので、ローカル変数にコピーする（AGENTS.md）。
const G_FIELD = G_FIELD_, G_GRASS = G_GRASS_, G_FOREST = G_FOREST_, G_VILLAGE = G_VILLAGE_, G_GRAVE = G_GRAVE_, G_RUIN = G_RUIN_, G_SWAMP = G_SWAMP_;
const B_ASH = B_ASH_, B_BATTLE = B_BATTLE_, B_HIGH = B_HIGH_, B_SWAMP = B_SWAMP_;

/** 群れを置くマスの大きさ（ワールド単位）。一つのマスに群れは一つまで（群れの間に空白が残る）。 */
export const CELL = 160;
/** 濃い所と何もない所のうねりの大きさ（マスの数）。 */
const WAVE = 5;
/** 季節（春・夏・秋・冬）ごとの多さ。 */
const SEASON = [1, 1, 0.8, 0.4];
/** 天気ごとの多さ。雨と嵐の日は地面に出ない。 */
const WEATHER: Record<Weather, number> = { clear: 1, cloudy: 0.8, fog: 0.35, rain: 0, storm: 0, snow: 0.4 };
/** 飛び立って見えなくなるまで（秒）。 */
export const FLY = 1.7;
/** 飛び立たせる近さ（ワールド単位）。亡者には遠くから逃げる。 */
export const SHY = 55, SHY_UNDEAD = 110;

/** 小鳥の種類：畑の跡と草地の雲雀・森の縁の鶸・集落の雀。 */
export type BirdKind = 'lark' | 'finch' | 'sparrow';

export interface Flock {
  x: number;
  y: number;
  kind: BirdKind;
  n: number;
  /** 群れごとの 0..1（跳ね方と飛び立つ向きを変える）。 */
  seed: number;
}

/** 群れの置き場所を決めるのに読む土地（World が満たす）。 */
export interface BirdLand {
  groundAt(x: number, y: number): number;
  biomeAt(x: number, y: number): number;
  blightAt(x: number, y: number): boolean;
  /** 歩ける所か（建物・柵・木の上には置かない）。 */
  freeAt(x: number, y: number): boolean;
}

export function hash(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, -2048144777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** マスより大きなうねり 0..1（なめらかにつないだ値のグリッド）。 */
function wave(ix: number, iy: number): number {
  const fx = ix / WAVE, fy = iy / WAVE, x0 = Math.floor(fx), y0 = Math.floor(fy);
  const u = fx - x0, v = fy - y0, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash(x0, y0, 7), b = hash(x0 + 1, y0, 7), c = hash(x0, y0 + 1, 7), d = hash(x0 + 1, y0 + 1, 7);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

/** 昼の空の、小鳥の多さ 0..1（季節・天気・明るさ）。0 なら一羽も地面にいない。 */
export function birdSky(s: { season: number; weather: Weather; dk: number }): number {
  const day = 1 - Math.min(1, Math.max(0, (s.dk - 0.12) / 0.2));
  return SEASON[s.season] * WEATHER[s.weather] * day;
}

/** マス (ix, iy) の群れ。sky が下がると、濃さの低い群れから先にいなくなる（夕暮れに一つずつ去る）。 */
export function flockAt(land: BirdLand, ix: number, iy: number, season: number, sky: number): Flock | null {
  if (sky <= 0) return null;
  const pick = hash(ix, iy, 2);
  // いちばん濃い所（畑の跡）でも、乱数がこれより上のマスには来ない。重い判定の前に除く。
  if (pick >= sky * 0.62 * 1.7) return null;
  const x = (ix + 0.15 + 0.7 * hash(ix, iy, 0)) * CELL, y = (iy + 0.15 + 0.7 * hash(ix, iy, 1)) * CELL;
  const g = land.groundAt(x, y);
  let w: number, kind: BirdKind;
  if (g === G_FIELD) { w = season === 3 ? 0.3 : 0.62; kind = 'lark'; } // 冬の畑の跡は種が尽きて少ない。
  else if (g === G_VILLAGE) { w = 0.3; kind = 'sparrow'; }
  else if (g === G_GRASS) {
    // 森の縁の草地は、梢と地面を行き来する鳥が多い。
    const e = 70, edge = land.groundAt(x + e, y) === G_FOREST || land.groundAt(x - e, y) === G_FOREST || land.groundAt(x, y + e) === G_FOREST || land.groundAt(x, y - e) === G_FOREST;
    w = edge ? 0.4 : 0.13; kind = edge ? 'finch' : 'lark';
  }
  else if (g === G_GRAVE || g === G_RUIN) { w = 0.08; kind = 'sparrow'; }
  else if (g === G_SWAMP) { w = 0.06; kind = 'finch'; }
  else return null;
  const b = land.biomeAt(x, y);
  w *= b === B_ASH ? 0 : b === B_BATTLE ? 0.3 : b === B_HIGH ? 0.5 : b === B_SWAMP ? 0.6 : 1;
  w *= 0.3 + 1.4 * wave(ix, iy);
  if (pick >= w * sky) return null;
  if (!land.freeAt(x, y) || land.blightAt(x, y)) return null;
  // 冬は群れを作って大きくなる。
  const base = kind === 'lark' ? 3 + Math.floor(hash(ix, iy, 3) * 4) : kind === 'sparrow' ? 3 + Math.floor(hash(ix, iy, 3) * 3) : 2 + Math.floor(hash(ix, iy, 3) * 3);
  const n = Math.min(9, Math.round(base * (season === 3 ? 1.5 : 1)));
  return { x, y, kind, n, seed: hash(ix, iy, 4) };
}

/** 群れの見え方：地面にいる・飛び立つ・降りてくる。t は飛ぶ道のりの 0..1（0 で地面）。ang は飛んでいく向き（ワールド）。 */
export interface FlockState {
  st: 'ground' | 'up' | 'down' | 'gone';
  t: number;
  ang: number;
  /** 去った群れが戻ってよくなる時刻。 */
  until: number;
  /** 最後に見たフレーム。 */
  frame: number;
  /** 群れの形（日が暮れてマスから群れがいなくなっても、飛び去る間は描く）。 */
  flock: Flock | null;
}

/** 近づく者（ワールドの位置と、飛び立たせる近さの二乗）。 */
export type Shy = [x: number, y: number, r2: number];

/**
 * 飛び立った・降りてくる間の動きを保持する。描画側が持ち、世界が変わったら作り直す。
 * 画面のそばのマスだけを毎フレーム見る（visit）。見なくなったマスは破棄する（画面の外で戻っている）。
 */
export class Birds {
  time = 0;
  private dt = 0;
  private frame = 0;
  private map = new Map<number, FlockState>();

  /** フレームの初めに。止まっている間は dt = 0。 */
  step(dt: number): void {
    this.dt = dt;
    this.time += dt;
    this.frame++;
  }

  /**
   * マスの群れ（いなければ null）を、近づく者と照らして進め、描く物を返す（描く物がなければ null）。
   * 画面に入ったばかりのマスは、地面にいる所から始める（画面の外で降りていた）。
   */
  visit(key: number, f: Flock | null, shy: readonly Shy[]): FlockState | null {
    let s = this.map.get(key);
    if (!s || s.frame < this.frame - 1) {
      // いないマスも保持しておく（朝や晴れ間に群れが来る時、画面の中なら降りてくる）。
      s = f ? { st: 'ground', t: 0, ang: 0, until: 0, frame: this.frame, flock: f } : { st: 'gone', t: 1, ang: 0, until: this.time, frame: this.frame, flock: null };
      this.map.set(key, s);
    }
    s.frame = this.frame;
    if (f) s.flock = f;
    const dt = this.dt;
    const near = f ? nearest(f.x, f.y, shy, 1) : null;
    switch (s.st) {
      case 'ground':
        if (!f) { s.st = 'up'; s.t = 0; s.ang = hashAng(key, this.time); break; } // 日が暮れた・天気が崩れた：群れごと去る。
        if (near) { s.st = 'up'; s.t = 0; s.ang = Math.atan2(f.y - near[1], f.x - near[0]); }
        break;
      case 'down':
        if (!f || near) { s.st = 'up'; break; } // 降りる途中で驚くと、来た道を戻っていく。
        s.t -= dt / FLY;
        if (s.t <= 0) { s.st = 'ground'; s.t = 0; }
        break;
      case 'up':
        s.t += dt / FLY;
        if (s.t >= 1) { s.st = 'gone'; s.t = 1; s.until = this.time + 25 + 40 * hash(key, Math.floor(this.time), 5); }
        break;
      case 'gone':
        // しばらくして、誰もそばにいなければ、どこかから降りてくる。
        if (f && this.time >= s.until && !nearest(f.x, f.y, shy, 2)) { s.st = 'down'; s.t = 1; s.ang = hashAng(key, this.time); }
        break;
    }
    return s.st === 'gone' || !s.flock ? null : s;
  }

  /** シミュレーションを進めず、現在の表示範囲にいる群れを取得する。 */
  shown(key: number): FlockState | null {
    const s = this.map.get(key);
    return s && s.st !== 'gone' ? s : null;
  }

  /** このフレームに見なかったマスを破棄する。 */
  sweep(): void {
    for (const [k, s] of this.map) if (s.frame !== this.frame) this.map.delete(k);
  }
}

function hashAng(key: number, time: number): number {
  return hash(key, Math.floor(time), 6) * Math.PI * 2;
}

/** k 倍の近さの内にいる、いちばん近い者。 */
function nearest(x: number, y: number, shy: readonly Shy[], k: number): Shy | null {
  let best: Shy | null = null, bd = Infinity;
  const kk = k * k;
  for (const p of shy) {
    const dx = p[0] - x, dy = p[1] - y, d = dx * dx + dy * dy;
    if (d < p[2] * kk && d < bd) { bd = d; best = p; }
  }
  return best;
}

/** 地面の i 番目の小鳥の位置（ワールド）・跳ねる高さ・ついばんでいるか。跳ねる先は時刻から決める。 */
export function birdOnGround(f: Flock, i: number, time: number): { x: number; y: number; z: number; peck: boolean; dx: number } {
  const h = (k: number) => hash(Math.floor(f.seed * 1e6), i, k);
  const hx = f.x + (h(1) - 0.5) * 30, hy = f.y + (h(2) - 0.5) * 22;
  const P = 0.9 + h(3) * 1.5, ph = h(4) * P;
  const k = Math.floor((time + ph) / P), u = (time + ph) / P - k;
  const spot = (k: number) => [hx + (hash(Math.floor(f.seed * 1e6), i * 977 + k, 8) - 0.5) * 12, hy + (hash(Math.floor(f.seed * 1e6), i * 977 + k, 9) - 0.5) * 9];
  const a = spot(k - 1), b = spot(k);
  const hop = Math.min(1, u / 0.16), s = hop * hop * (3 - 2 * hop);
  return {
    x: a[0] + (b[0] - a[0]) * s,
    y: a[1] + (b[1] - a[1]) * s,
    z: u < 0.16 ? Math.sin(Math.PI * hop) * 2 : 0,
    peck: (u > 0.35 && u < 0.5) || (u > 0.68 && u < 0.78 && h(5) < 0.6),
    dx: b[0] - a[0],
  };
}

/** 飛んでいる i 番目の小鳥（飛び立つ道のり t の所）。少しずつ遅れて飛び立ち、扇に広がって高く去る。alpha は遠ざかって薄れる分。 */
export function birdInFlight(f: Flock, i: number, s: FlockState, time: number): { x: number; y: number; z: number; alpha: number; wing: number; dx: number } {
  const h = (k: number) => hash(Math.floor(f.seed * 1e6), i, k);
  // 地面で跳ねていた所から飛び立つ（降りる時は、降りた先で跳ね始める）。
  const start = birdOnGround(f, i, time);
  const delay = h(6) * 0.25, t = Math.min(1, Math.max(0, (s.t - delay) / (1 - delay)));
  const ang = s.ang + (h(7) - 0.5) * 0.7, d = 230 * Math.pow(t, 1.6) * (0.85 + 0.3 * h(8));
  const dx = Math.cos(ang);
  return {
    x: start.x + dx * d,
    y: start.y + Math.sin(ang) * d,
    z: 75 * Math.pow(t, 1.3) + 5 * t,
    alpha: 1 - Math.min(1, Math.max(0, (t - 0.55) / 0.45)),
    wing: t > 0 ? Math.sin(time * 70 + i * 2.3) > 0 ? 1 : 0 : 0,
    dx: s.st === 'down' ? -dx : dx,
  };
}
