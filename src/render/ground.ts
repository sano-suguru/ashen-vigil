// 地面。地形を 1 単位 1 画素で焼き、256 四方の塊に分けて描く。
// 世界全体を始めに焼くと重いので、見えている所（と少し先）だけを必要な時に焼き、遠い塊は捨てる。
import { World, REGROW_DAYS, SCORCH_REACH as SCORCH_REACH__, scorchEdge as scorchEdge__, scorchTouches, G_GRASS, G_ROAD, G_FOREST, G_WATER, G_GRAVE, G_RUIN, G_VILLAGE, G_FORD, G_BRIDGE, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, FIELD_AT, fieldNoise, BLIGHT_REACH, blightDepth as blightDepth__, SAFE_OUT as SAFE_OUT__, safeDepth as safeDepth__ } from '../world/world';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';
import { hash2, valueNoise } from '../core/rng';
import { B_ASH } from '../world/terrain';
import { SHORE as SHORE__, OUT as OUT__, shoreAt as shoreAt__, waterColor as waterColor__, bankColor as bankColor__, iceColor as iceColor__, moonSheen as moonSheen__, newShore, type Shore } from './shore';

export const CHUNK = 256;
// 塊を焼く重い繰り返しで使うので、読み込んだ値を手元に写す（Vitest で読み込んだ値を使うたびに問い合わせる形にされないように）。
const SHORE = SHORE__, OUT = OUT__, shoreAt = shoreAt__, waterColor = waterColor__, bankColor = bankColor__, iceColor = iceColor__, moonSheen = moonSheen__;
/** 水面が照り返す月の光の色。 */
const SHEEN: RGB = [150, 170, 215];
/** 焼いた塊：地面の絵と、夜の水面の照り返しの絵（水のない塊では null）。 */
type Chunk = { c: HTMLCanvasElement; s: HTMLCanvasElement | null; used: number; stale?: boolean };
const blightDepth_ = blightDepth__, safeDepth_ = safeDepth__, SAFE_OUT_ = SAFE_OUT__, SCORCH_REACH_ = SCORCH_REACH__, scorchEdge_ = scorchEdge__;

/**
 * 穢れた土と草地が混ざり合う帯の、縁から片側の幅。縁の外には小さな穢れのしみが散り（縁に近いほど多い）、縁の内には枯れかけた草の島が残る（奥ほど少ない）。
 * 色はくっきりした塊のまま、塊の多い少ないで移り変わる（影のようにぼかさない）。
 */
const FRINGE = 22;
/** 穢れた土の色（病んだ紫黒。灰の荒野の土と見分けられるように）と、その上で枯れた草の房の色。 */
const BL_PAL: RGB[] = [[38, 33, 39], [33, 29, 35], [44, 38, 44], [30, 26, 32]];
const WITHER: RGB = [76, 66, 54];
/** 穢れた土の中に残る、元の地面の名残（踏み固められた道・広場・墓の区画・瓦礫の地面）。 */
// 名残の地面では、その地面の色を少し残す（踏み固められた土の色。草地の色は残さない）。形はその地面の境のままくっきり。
const REMNANT: Record<number, number> = { [G_ROAD]: 0.42, [G_VILLAGE]: 0.36, [G_GRAVE]: 0.3, [G_RUIN]: 0.2, [G_BATTLE]: 0.18 };
/** 穢れの縁のすぐ外の、枯れかけた草の帯の幅のいちばん広い所と、黄ばんだ草の色・まぜる強さ。 */
const BAND_MAX = 40;
const DRY: RGB = [120, 108, 60];
const DRY_K = 0.5;

type RGB = [number, number, number];
/** 草の房が生える地面と、その濃さ（6 ドット四方に一つ置く割合）。 */
const TUFT_DENSITY: Record<number, number> = { [G_GRASS]: 0.42, [G_FOREST]: 0.5, [G_VILLAGE]: 0.16, [G_SWAMP]: 0.36, [G_GRAVE]: 0.18, [G_BATTLE]: 0.12, [G_FIELD]: 0.2 };
const TUFT_GROUND = new Set(Object.keys(TUFT_DENSITY).map(Number));
/** 小石が転がる地面と、その濃さ（9 ドット四方に一つ置く割合）。 */
const PEBBLE_DENSITY: Record<number, number> = {
  [G_ROAD]: 0.4, [G_VILLAGE]: 0.22, [G_GRASS]: 0.05, [G_FOREST]: 0.05, [G_ROCK]: 0.5, [G_WASTE]: 0.3, [G_BATTLE]: 0.25, [G_GRAVE]: 0.2, [G_RUIN]: 0.25, [G_FIELD]: 0.1, [G_SWAMP]: 0.06,
};
/** 草の房の形（4×3。2 は葉の明るい所、1 は葉、-1 は根元の影）。 */
const TUFTS = [
  [[0, 2, 0, 2], [2, 1, 0, 1], [0, -1, -1, 0]],
  [[2, 0, 2, 0], [1, 2, 1, 0], [-1, -1, -1, 0]],
  [[0, 2, 0, 0], [2, 1, 2, 0], [-1, -1, -1, -1]],
];
const TUFT_F = [1, 1.18, 1.36];

/**
 * 地面の 1 ドットにかける明るさの倍率（1 なら何もない）。
 * でたらめなむらではなく、形のある小さな物を、格子ごとに一つまで置いて描く：草の房（葉の筋と根元の影）、小石（明るい上の縁・暗い下の縁・下に落ちる影）。
 */
function microShape(g: number, x: number, y: number, seed: number): number {
  let td = TUFT_DENSITY[g];
  if (td) {
    const ci = Math.floor(x / 6), cj = Math.floor(y / 6);
    // 古い畑の跡は、草が戻ってきた所と、まだ土の多い所のむらがある（一様に散らさない。§15）。
    // 房の形が途中で切れないよう、濃さは房を置くマスごとに一つに決める。
    if (g === G_FIELD) td *= 0.3 + valueNoise(ci / 9, cj / 9, seed + 163) * 1.4;
    const hc = hash2(ci, cj, seed + 101);
    if (hc < td) {
      const ox = ci * 6 + ((hash2(ci, cj, seed + 102) * 3) | 0), oy = cj * 6 + ((hash2(ci, cj, seed + 103) * 4) | 0);
      const lx = x - ox, ly = y - oy;
      if (lx >= 0 && lx < 4 && ly >= 0 && ly < 3) {
        const v = TUFTS[((hc / td) * 3) | 0][ly][lx];
        if (v > 0) return TUFT_F[v];
        if (v < 0) return 0.72;
      }
    }
  }
  const pd = PEBBLE_DENSITY[g];
  if (pd) {
    const ci = Math.floor(x / 9), cj = Math.floor(y / 9);
    const hc = hash2(ci, cj, seed + 111);
    if (hc < pd) {
      const w = hc < pd * 0.5 ? 3 : 2;
      const ox = ci * 9 + ((hash2(ci, cj, seed + 112) * 5) | 0), oy = cj * 9 + ((hash2(ci, cj, seed + 113) * 5) | 0);
      const lx = x - ox, ly = y - oy;
      if (lx >= 0 && lx <= w && ly >= 0 && ly <= 2) {
        if (ly === 2) return lx === 0 ? 1 : 0.62; // 下に落ちる影（右へずれる）
        if (lx === w) return ly === 0 ? 1 : 0.7; // 右の縁の影
        return ly === 0 ? 1.34 : 1.08; // 上の縁は明るく
      }
    }
  }
  return 1;
}

/** 細かい割れ目（なめらかなノイズの等高線を細かい大きさで取る。画面をまたぐ大きなうねりにならないように）。 */
function crack(x: number, y: number, seed: number): boolean {
  return Math.abs(valueNoise(x / 5, y / 5, seed) - 0.5) < 0.026;
}

/** 灰の吹きだまり：格子ごとに一つ、横に長い短い筋（1 明るい・-1 その下の影・0 なし）。 */
function ashDrift(x: number, y: number, seed: number): number {
  const ci = Math.floor(x / 10), cj = Math.floor(y / 7);
  if (hash2(ci, cj, seed + 121) > 0.3) return 0;
  const len = 2 + ((hash2(ci, cj, seed + 122) * 4) | 0);
  const ox = ci * 10 + ((hash2(ci, cj, seed + 123) * (10 - len)) | 0), oy = cj * 7 + ((hash2(ci, cj, seed + 124) * 5) | 0);
  const lx = x - ox, ly = y - oy;
  if (lx < 0 || lx >= len) return 0;
  if (ly === 0 && lx > 0 && lx < len - 1) return 1;
  if (ly === 1) return lx === 0 || lx === len - 1 ? 1 : -1;
  return 0;
}

/**
 * 畑の区画の分け方。土地を大きな塊（SB 四方）に分け、塊ごとに区画の列を横に並べるか縦に並べるかを決める。
 * 列の幅は ROW、列の中の区画の長さは列ごとに PLOT_MIN〜PLOT_MIN+PLOT_SPAN で、列ごとにずらす
 * （同じ大きさの区画が碁盤の目に並ぶと、境の線が一直線に通って整いすぎて見えるため。境は T 字にぶつかる）。
 */
const SB = 520, ROW = 130, PLOT_MIN = 90, PLOT_SPAN = 150;
/** 畑の跡のゆっくり変わる値（区画のゆがみ・崩れの大きなむらと畑の縁で薄れる量）を先に計算しておく間隔。 */
const LOW_STEP = 4, LOW_N = CHUNK / LOW_STEP + 1;
/** 1 ドットぶんの、畑の跡のゆっくり変わる値と、いま描いている区画の値（向きと幅。区画が変わった時だけ計算し直す）。 */
interface FieldLow {
  ox: number; oy: number; k: number; soil: number;
  pi: number; pj: number; c: number; s: number; period: number;
  /** いまの大きな塊（si, sj）の主な向きと、列を並べる軸。 */
  si: number; sj: number; base: number; vert: boolean;
  /** いまの列（塊と列の番号 rk）の区画の長さとずれ。 */
  rk: number; len: number; shift: number;
}
/**
 * 塊の畑の跡のゆっくり変わる値を、LOW_STEP おきの粗い表に計算する（1 ドットごとに引くと、畑の多い塊を焼くのが倍ほど重くなるため）。
 * 表の並びは [ox, oy, k, soil] の繰り返し。k は崩れ具合（大きなむら・すっかり均された斑・畑の縁で薄れる量）、soil は土の見える所の濃さ。
 */
function fieldLowTable(x0: number, y0: number, seed: number): Float32Array {
  const t = new Float32Array(LOW_N * LOW_N * 4);
  for (let j = 0; j < LOW_N; j++)
    for (let i = 0; i < LOW_N; i++) {
      const x = x0 + i * LOW_STEP, y = y0 + j * LOW_STEP, o = (i + j * LOW_N) * 4;
      t[o] = (valueNoise(x / 110, y / 110, seed + 161) - 0.5) * 28;
      t[o + 1] = (valueNoise(x / 110, y / 110, seed + 162) - 0.5) * 28;
      t[o + 2] = (0.5 + valueNoise(x / 60, y / 60, seed + 155) * 0.5)
        * Math.min(1, Math.max(0, (valueNoise(x / 26, y / 26, seed + 156) - 0.12) * 3))
        * Math.min(1, Math.max(0, (fieldNoise(x, y, seed) - FIELD_AT) / 0.06));
      t[o + 3] = valueNoise(x / 16, y / 16, seed + 157);
    }
  return t;
}
/** 粗い表から、塊の中の (px, py) の値をなめらかに引く。 */
function fieldLowAt(t: Float32Array, px: number, py: number, out: FieldLow): FieldLow {
  const fx = px / LOW_STEP, fy = py / LOW_STEP;
  const i = Math.min(LOW_N - 2, Math.floor(fx)), j = Math.min(LOW_N - 2, Math.floor(fy));
  const u = fx - i, v = fy - j;
  const a = (i + j * LOW_N) * 4, b = a + 4, c = a + LOW_N * 4, d = c + 4;
  const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v;
  out.ox = t[a] * w0 + t[b] * w1 + t[c] * w2 + t[d] * w3;
  out.oy = t[a + 1] * w0 + t[b + 1] * w1 + t[c + 1] * w2 + t[d + 1] * w3;
  out.k = t[a + 2] * w0 + t[b + 2] * w1 + t[c + 2] * w2 + t[d + 2] * w3;
  out.soil = t[a + 3] * w0 + t[b + 3] * w1 + t[c + 3] * w2 + t[d + 3] * w3;
  return out;
}
/** fieldRidge が畦（区画の境の、耕さなかった細い帯）を表す値。BALK に畦の濃さ（0..1）を足して返す。 */
const BALK = 2;
/**
 * 大崩れの前に耕され、十年あまり捨てられた畑の跡の起伏：畝の背なら正、溝なら負（-1..1）、畦なら BALK 以上。
 * 細い畝はもう崩れて草に覆われ、残っているのは幅の広いゆるい起伏だけ。それも崩れ方にむらがあり、畑の縁ほど消えている。
 * 大きな塊ごとに主に耕した向きがあり、区画はその向きか、直角の向き（少ない）に耕してある。区画は畝の線に沿って細長く伸びる。
 * 塊の主な向きは 45° の倍数から 14〜31° ずらし、区画ごとに ±3° 傾ける（合わせて 11〜34°）。カメラは 45° ずつ回るので、
 * どの向きから見ても起伏が画面の真横・真縦に並ばない（真横に同じ間隔で並ぶと、画面の走査線や描画の乱れに見える）。
 */
function fieldRidge(x: number, y: number, seed: number, lo: FieldLow): number {
  // 区画は、少しゆがめたグリッドで分ける（境が定規で引いたように真っ直ぐにならないように）。
  const wx = x + lo.ox, wy = y + lo.oy;
  const si = Math.floor(wx / SB), sj = Math.floor(wy / SB);
  const sbEdge = Math.min(wx - si * SB, (si + 1) * SB - wx, wy - sj * SB, (sj + 1) * SB - wy);
  // 塊の主な向き（45° の倍数から 14〜31° ずらす）。区画の列は、畝の線に近い方の軸に沿って並べる（畝に沿って細長い区画になる）。
  // 塊・列・区画ごとに決まる値は、変わった時だけ計算し直す。
  if (si !== lo.si || sj !== lo.sj) {
    lo.si = si; lo.sj = sj; lo.rk = NaN;
    lo.base = ((hash2(si, sj, seed + 151) * 4) | 0) * 45 + 14 + hash2(si, sj, seed + 152) * 17;
    // 畝の線は耕す向き（base）と直角に走るので、base が横に近ければ畝は縦に近く、区画の列は縦に長く伸ばす。
    lo.vert = !(lo.base % 180 > 45 && lo.base % 180 < 135);
  }
  const base = lo.base, vert = lo.vert;
  // 列に沿う向きを a、列を横切る向きを b とする。
  const a = vert ? wy : wx, bb = vert ? wx : wy;
  const row = Math.floor(bb / ROW);
  const rk = row * 2 + (vert ? 1 : 0);
  if (rk !== lo.rk) {
    // 区画の長さは中ほどが多く、ごく短い・ごく長いのは少ない（二つのくじの平均）。
    lo.rk = rk;
    lo.len = PLOT_MIN + (hash2(rk, si * 31 + sj, seed + 145) + hash2(rk, si * 31 + sj, seed + 147)) * 0.5 * PLOT_SPAN;
    lo.shift = hash2(rk, si * 31 + sj, seed + 146) * lo.len;
  }
  const len = lo.len, shift = lo.shift;
  const col = Math.floor((a + shift) / len), start = col * len - shift;
  const edge = Math.min(sbEdge, a - start, start + len - a, bb - row * ROW, (row + 1) * ROW - bb);
  // 区画を見分ける番号（大きな塊・並べる向き・列・列の中の位置）。
  const pi = ((col * 2 + (vert ? 1 : 0)) << 5) + (si & 31), pj = (row << 5) + (sj & 31);
  // 畦の幅もところどころで変わる（草と土が寄って、太い所と途切れかけた所がある）。
  // 畦も、畝と同じく畑の縁と均された所では消える（縁がグリッドの線で終わらないように）。
  if (edge < 4.5 && lo.k > 0.08 && edge < 1.5 + valueNoise(x / 9, y / 9, seed + 143) * 3) return BALK + Math.min(1, lo.k * 2.5);
  if (pi !== lo.pi || pj !== lo.pj) {
    // 区画の向きは塊の主な向き。三割ほどは直角に耕してあり、どれも少しずつ傾きが違う（±3°）。
    const ang = (base + (hash2(pi, pj, seed + 148) < 0.3 ? 90 : 0) + (hash2(pi, pj, seed + 149) - 0.5) * 6) * (Math.PI / 180);
    lo.pi = pi; lo.pj = pj; lo.c = Math.cos(ang); lo.s = Math.sin(ang);
    // 起伏の幅は 14〜20 で、中ほどが多い。
    lo.period = 14 + (hash2(pi, pj, seed + 154) + hash2(pi, pj, seed + 158)) * 3;
  }
  const c = lo.c, s = lo.s, period = lo.period;
  const along = -x * s + y * c;
  // 起伏は大きくゆるく曲がる。
  const u = x * c + y * s + (valueNoise(along / 70, pi * 13 + pj * 7, seed + 153) - 0.5) * 12;
  // 崩れ具合（大きなむらと、すっかり均された斑。畑の縁ほど薄い）は粗い表から。
  return Math.cos((u / period) * Math.PI * 2) * lo.k;
}

const PAL: Record<number, RGB[]> = {
  [G_GRASS]: [[74, 82, 58], [80, 88, 62], [68, 76, 54], [88, 92, 66], [62, 70, 50]],
  [G_FOREST]: [[52, 60, 44], [58, 64, 46], [46, 54, 40], [64, 66, 48]],
  [G_ROAD]: [[104, 96, 80], [96, 88, 74], [112, 104, 86], [90, 84, 70]],
  [G_WATER]: [[38, 50, 58], [42, 56, 64], [34, 46, 54]],
  [G_GRAVE]: [[78, 74, 64], [72, 68, 58], [84, 80, 68], [66, 64, 56]],
  // 廃村と落ちた集落の跡：踏み荒らされた暗い土（灰ではない）。瓦礫の欠片と焦げの点は下で足す。
  [G_RUIN]: [[70, 61, 49], [63, 55, 45], [77, 67, 53], [57, 51, 43]],
  [G_VILLAGE]: [[96, 88, 70], [88, 84, 64], [80, 84, 62], [102, 94, 74], [76, 80, 58]],
  [G_FORD]: [[62, 72, 74], [70, 78, 78], [56, 66, 70]],
  [G_BRIDGE]: [[92, 72, 52], [84, 66, 48], [100, 78, 56]],
  // 第4段階の土地（設計書 §17）。
  [G_SWAMP]: [[56, 66, 54], [50, 60, 50], [62, 70, 56], [46, 56, 48]],
  [G_WASTE]: [[44, 40, 38], [38, 35, 34], [50, 45, 42], [34, 31, 30]],
  [G_ROCK]: [[96, 94, 86], [88, 86, 80], [104, 100, 92], [80, 80, 76], [92, 90, 78]],
  [G_BATTLE]: [[86, 74, 58], [78, 68, 54], [92, 80, 62], [72, 62, 50]],
  // 古い畑の跡：草に覆われかけた、草地より乾いた黄土色の地面。土の見える所は下で足す。
  [G_FIELD]: [[92, 86, 58], [86, 82, 55], [98, 90, 62], [80, 77, 53]],
};

/** 覚えておく塊の数（256 四方 × 4 バイト = 1 塊 256KB）。 */
const KEEP = 96;
/** 1 フレームに焼く塊の数（見えているのに焼けていない塊は、この数を超えても焼く）。 */
const PREFETCH_PER_FRAME = 1;
/**
 * 焼き直しを待つ塊（夜明けの穢れの広がりの変化など）を、1 フレームに焼き直す数。
 * 焼き直す範囲が広く、見えている塊を一度にすべて焼き直すと引っかかるので、待つ間は前の絵を描いておき、少しずつ焼き直す。
 */
const REBAKE_PER_FRAME = 2;

export class Ground {
  readonly cols = Math.ceil(WORLD_W / CHUNK);
  readonly rows = Math.ceil(WORLD_H / CHUNK);
  private chunks = new Map<number, Chunk>();
  /** このフレームで、まだ焼き直してよい塊の数。 */
  private rebake = 0;
  private frame = 0;
  /** これまでに焼いた塊の数（テスト用）。 */
  baked = 0;

  constructor(private world: World) {}

  get count(): number {
    return this.chunks.size;
  }

  /** 焼き直す範囲を捨てる。 */
  private takeDirty(): void {
    const d = this.world.groundDirty;
    if (!d.length) return;
    for (const r of d) {
      const cx0 = Math.max(0, Math.floor(r.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(r.x1 / CHUNK));
      const cy0 = Math.max(0, Math.floor(r.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(r.y1 / CHUNK));
      for (let cy = cy0; cy <= cy1; cy++)
        for (let cx = cx0; cx <= cx1; cx++) {
          const e = this.chunks.get(cx + cy * this.cols);
          if (e) e.stale = true;
        }
    }
    d.length = 0;
  }

  private get(cx: number, cy: number): HTMLCanvasElement {
    const key = cx + cy * this.cols;
    let e = this.chunks.get(key);
    if (!e) {
      e = { ...this.bakeChunk(this.world, cx, cy), used: this.frame };
      this.chunks.set(key, e);
      this.baked++;
    } else if (e.stale && this.rebake > 0) {
      this.rebake--;
      Object.assign(e, this.bakeChunk(this.world, cx, cy));
      e.stale = false;
      this.baked++;
    }
    e.used = this.frame;
    return e.c;
  }

  /**
   * 夜の水面の照り返し（moonSheen）を、灯りの地図へ明るい方を取って重ねる。描くのは焼いてある塊だけ（この時のために焼かない）。
   * m は灯りの地図の画素へ写す行列。
   */
  drawSheen(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): boolean {
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    let drew = false;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const s = this.chunks.get(cx + cy * this.cols)?.s;
        if (!s) continue;
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        ctx.drawImage(s, 0, 0, CHUNK + 0.6, CHUNK + 0.6);
        drew = true;
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return drew;
  }

  /** 起動の画面で、見える範囲の塊を前もって焼く。一つ焼くたびに、焼いた数と全部の数を返す（最初のフレームが重くならないように）。 */
  *warm(view: { x0: number; y0: number; x1: number; y1: number }): Generator<{ done: number; total: number }> {
    this.takeDirty();
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    const total = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
    let done = 0;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        this.get(cx, cy);
        yield { done: ++done, total };
      }
  }

  /** 使っていない塊を捨てる。 */
  private evict(): void {
    if (this.chunks.size <= KEEP) return;
    const list = [...this.chunks.entries()].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < list.length - KEEP; i++) this.chunks.delete(list[i][0]);
  }

  private bakeChunk(world: World, cx: number, cy: number): { c: HTMLCanvasElement; s: HTMLCanvasElement | null } {
    const c = document.createElement('canvas');
    c.width = CHUNK;
    c.height = CHUNK;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(CHUNK, CHUNK);
    const d = img.data;
    const seed = world.seed;
    // 第5段階：穢れの広がり・焦げ跡・凍った川と増した浅瀬（設計書 §19）。この塊にかかる物だけを見る。
    const X0 = cx * CHUNK, Y0 = cy * CHUNK, X1 = X0 + CHUNK, Y1 = Y0 + CHUNK;
    const hit = (o: { x: number; y: number; r: number }) => o.x + o.r > X0 && o.x - o.r < X1 && o.y + o.r > Y0 && o.y - o.r < Y1;
    // 穢れの縁は半径の BLIGHT_REACH 倍まで外へ揺れ、そのすぐ外に枯れかけた草の帯が出るので、そこまでを拾う。
    const blights = world.blights
      .filter((b) => hit({ x: b.x, y: b.y, r: b.r * BLIGHT_REACH + BAND_MAX }))
      .map((b) => ({ ...b, reach: b.r * BLIGHT_REACH + BAND_MAX }));
    // 穢れの入らない所の縁は、決まった半径から SAFE_OUT まで外へ揺れる。
    const safe = world.blightSafe.filter((z) => hit({ x: z.x, y: z.y, r: z.r + SAFE_OUT_ + 30 }));
    // 焦げ跡の縁は半径の SCORCH_REACH 倍まで揺れるので、そこまでを拾う（半径までだと、隣の塊にはみ出した所が塊の境で直線に切れる）。
    const scorches = world.scorches.filter((s) => scorchTouches(s, X0, Y0, X1, Y1));
    const frozen = world.riverMode === 'frozen', flood = world.riverMode === 'flood';
    const wedge = world.water.edge, shoreTmp: Shore = newShore();
    // 畑の跡のゆっくり変わる値の表は、塊の中で初めて畑の跡のドットを描く時に作る。
    let low: Float32Array | null = null;
    // 月の照り返しの絵（半分の細かさ。灯りの地図は粗いので）。水のかかる塊でだけ作る。
    let sheen: ImageData | null = null;
    const lo: FieldLow = { ox: 0, oy: 0, k: 0, soil: 0, pi: NaN, pj: NaN, c: 0, s: 0, period: 1, si: NaN, sj: NaN, base: 0, vert: false, rk: NaN, len: 1, shift: 0 };
    for (let py = 0; py < CHUNK; py++) {
      const y = cy * CHUNK + py;
      for (let px = 0; px < CHUNK; px++) {
        const x = cx * CHUNK + px;
        // 境目をぎざぎざにする。
        const h = hash2(x, y, seed);
        const jx = x + (hash2(x >> 1, y >> 1, seed + 1) - 0.5) * 9;
        const jy = y + (hash2(x >> 1, y >> 1, seed + 2) - 0.5) * 9;
        const gx = Math.min(GRID_W - 1, Math.max(0, Math.floor(jx / CELL)));
        const gy = Math.min(GRID_H - 1, Math.max(0, Math.floor(jy / CELL)));
        // 灰の荒野の跡（焼けた館や荒野の廃村）は、荒れた土ではなく荒野の灰の地面で描く（焼けた跡なので）。
        const g0 = world.ground[gx + gy * GRID_W];
        const g = g0 === G_RUIN && world.terrain.biome[gx + gy * GRID_W] === B_ASH ? G_WASTE : g0;
        const pal = PAL[g] ?? PAL[G_GRASS];
        // 色の濃淡は小さな斑（数ドット）で。大きなうねりは弱く残すだけ（画面いっぱいの模様に見えないように）。
        // 色は土地の色の間をなめらかに移り（色の段の境目で迷彩の斑に見えないように）、小さな斑とごく弱い粒で揺らす。
        const cn = valueNoise(x / 23, y / 23, seed + 5), ci = cn * (pal.length - 1), c0 = Math.floor(ci), ct = ci - c0;
        let col = pal[c0];
        const c1 = pal[Math.min(pal.length - 1, c0 + 1)];
        let r = col[0] + (c1[0] - col[0]) * ct, gg = col[1] + (c1[1] - col[1]) * ct, b = col[2] + (c1[2] - col[2]) * ct;
        const m = (0.95 + valueNoise(x / 140, y / 140, seed + 9) * 0.08) * (0.94 + valueNoise(x / 6, y / 6, seed + 7) * 0.12) * (0.98 + h * 0.04);
        r *= m; gg *= m; b *= m;
        // 古い畑の跡：溝には水が溜まるので草が濃く青く、背は乾いて黄ばみ、ところどころ土が見える。畦は草の筋になる。
        // 違いは色だけで見せる（草の房の濃さをドットごとに変えると、房の形が途中で切れるため）。
        if (g === G_FIELD) {
          low ??= fieldLowTable(X0, Y0, seed);
          const rd = fieldRidge(x, y, seed, fieldLowAt(low, px, py, lo));
          if (rd >= BALK) {
            const bk = (rd - BALK) * 0.4;
            r = r * (1 - bk) + 62 * bk; gg = gg * (1 - bk) + 74 * bk; b = b * (1 - bk) + 50 * bk;
          } else if (rd < 0) {
            const t = -rd * 0.6;
            r = r * (1 - t) + 58 * t; gg = gg * (1 - t) + 70 * t; b = b * (1 - t) + 47 * t;
          } else {
            r *= 1 + rd * 0.1; gg *= 1 + rd * 0.07; b *= 1 + rd * 0.03;
            // 土の見える所（耕された土が、畝の背で草の間から覗く。畝の消えた所では見えない）。
            if (lo.k > 0.08 && lo.soil > 0.74 - rd * 0.1) { const sk = 0.55 * Math.min(1, lo.k * 2.5); r = r * (1 - sk) + 102 * sk; gg = gg * (1 - sk) + 86 * sk; b = b * (1 - sk) + 60 * sk; }
          }
        }
        // 形のある細かい模様：草の房と小石（明るい上の縁と、下に落ちる影）。
        const f = microShape(g, x, y, seed);
        if (f !== 1) { r *= f; gg *= f; b *= f; if (f > 1 && TUFT_GROUND.has(g)) { gg += 4; b -= 3; } }
        // 水と岸（設計書 §48）：深さの色、曲がりの内の砂州・礫州と外の削れた岸、早瀬の泡、浅瀬の石。橋の下も水（橋は模型で描く）。
        const wk = Math.min(GRID_W - 1, (x / CELL) | 0) + Math.min(GRID_H - 1, (y / CELL) | 0) * GRID_W;
        const inWater = g === G_WATER || g === G_FORD || g === G_BRIDGE;
        if (inWater || wedge[wk] < SHORE) {
          const sh = shoreAt(world, x, y, shoreTmp);
          // 増水の間は浅瀬も深く濁る（歩いて入れない）。
          if (flood) { sh.walk = 0; sh.flood = true; }
          if (inWater) {
            if (frozen) iceColor(sh, x, y, h, seed);
            else waterColor(sh, g === G_FORD && !flood, x, y, h, seed);
            r = OUT[0]; gg = OUT[1]; b = OUT[2];
            // 橋の下は橋の影なので照り返さない。
            if (g !== G_BRIDGE && !((px | py) & 1)) {
              const k = moonSheen(sh, x, y, frozen, seed);
              if (k > 0.02) {
                sheen ??= ctx.createImageData(CHUNK / 2, CHUNK / 2);
                const j = ((px >> 1) + (py >> 1) * (CHUNK / 2)) * 4;
                sheen.data[j] = SHEEN[0] * k; sheen.data[j + 1] = SHEEN[1] * k; sheen.data[j + 2] = SHEEN[2] * k; sheen.data[j + 3] = 255;
              }
            }
          } else if (sh.e < SHORE && bankColor(sh, x, y, h, seed, r, gg, b)) { r = OUT[0]; gg = OUT[1]; b = OUT[2]; }
        }
        if (g === G_GRASS || g === G_FOREST || g === G_VILLAGE) {
          if (h > 0.985) { r += 18; gg += 16; b += 6; } // 枯れ草
          else if (h < 0.012) { r *= 0.7; gg *= 0.75; b *= 0.7; }
        }
        if (g === G_GRAVE && h > 0.97) { r += 20; gg += 18; b += 16; } // 骨片
        if (g === G_RUIN) {
          // 欠片は崩れた建物の跡に固まる（一様に散らさない。設計書 §15）：低い周波数のノイズで濃い所と薄い所を作る。
          const heap = valueNoise(x / 34, y / 34, seed + 141);
          const k = heap > 0.6 ? 2.6 : heap > 0.45 ? 1 : 0.25;
          if (h > 1 - 0.025 * k) { r += 30; gg += 28; b += 24; } // 石と漆喰の欠片
          else if (h < 0.015 * k) { r *= 0.55; gg *= 0.55; b *= 0.56; } // 焦げた木の欠片
        }
        if (g === G_SWAMP) {
          // 水たまりと、泥の濃淡。
          const pud = valueNoise(x / 22, y / 22, seed + 31);
          // 水たまりは川の水（青い）と見分けがつくよう、濁った緑がかった泥水の色にする。光る粒は散らさない。
          if (pud > 0.7) { const t = Math.min(1, (pud - 0.7) * 8) * 0.85; r = r * (1 - t) + 40 * t; gg = gg * (1 - t) + 48 * t; b = b * (1 - t) + 36 * t; }
        }
        if (g === G_WASTE) {
          // 風で寄った灰の吹きだまり（短い明るい筋と、その下の影）と、ところどころの燠火の赤。
          const a = ashDrift(x, y, seed);
          if (a > 0) { r += 20; gg += 18; b += 16; } else if (a < 0) { r *= 0.8; gg *= 0.8; b *= 0.8; }
          if (h > 0.996) { r = 120; gg = 50; b = 26; }
        }
        if (g === G_ROCK) {
          // 岩の細かい割れ目。割れ目のすぐ上（奥）の縁は明るく、割れ目に段があるように見せる。
          if (crack(x, y, seed + 51)) { r *= 0.66; gg *= 0.66; b *= 0.7; }
          else if (crack(x, y + 1, seed + 51)) { r *= 1.12; gg *= 1.12; b *= 1.1; }
          if (h > 0.985) { r += 14; gg += 14; b += 12; }
        }
        if (g === G_BATTLE) {
          if (h > 0.985) { r += 40; gg += 36; b += 30; } // 骨
          else if (h < 0.012) { r = 110; gg = 56; b = 36; } // 錆
        }
        const wet = g === G_WATER || g === G_FORD;
        // 穢れの入らない所からの距離（負なら内）。縁は揺れているので、穢れた土はその縁でも千切れた形で切れる。
        // 穢れのかからない塊・水・橋の下（水。橋は模型で描く）では、ノイズを振らずに済ませる。
        // 距離は、この点がどれかの穢れの届く所に入った時に初めて測る（穢れの塊の中でも、届かない点ではノイズを振らない）。
        let sd = NaN;
        if (!wet && g !== G_BRIDGE) {
          // 枯れかけた草の黄ばみは、重なった穢れのうちいちばん強いものを、穢れた土にならなかった時だけ最後にまぜる。
          let dryQ = 0, soiled = false;
          for (const bl of blights) {
            const dx = x - bl.x, dy = y - bl.y;
            if (Math.abs(dx) > bl.reach || Math.abs(dy) > bl.reach) continue;
            if (sd !== sd) {
              sd = Infinity;
              for (const z of safe) {
                const reach = z.r + SAFE_OUT_ + 30;
                if (Math.abs(x - z.x) < reach && Math.abs(y - z.y) < reach) sd = Math.min(sd, safeDepth_(x, y, z, seed));
              }
            }
            if (sd < 0) break; // 穢れの入らない所の内：穢れた土も草の帯も描かない。
            // 縁からの深さ（正なら内）。穢れた土に切り替わりきる所より内と、草の帯より外では、細かいノイズを振らずに済ませる。
            // 穢れの入らない所の縁でも、穢れの縁と同じく点の粗さで切り替える（その縁の外の帯は、穢れの入らない所に出るので描かない）。
            const own = blightDepth_(x, y, bl, seed, -BAND_MAX, FRINGE);
            const depth = own > 0 ? Math.min(own, sd) : own;
            if (depth <= -BAND_MAX) continue;
            // 枯れかけた草の帯：穢れが草を枯らしながら広がっている。黒い地面のすぐ外の草地が黄ばみ、外へ行くほど元の草の色に戻る。
            // 帯の幅は場所ごとに揺れ、ところどころ途切れる。草の生える地面だけ（灰・岩・道・瓦礫の地面には出さない）。
            // 縁の内に残った枯れかけた草の島は、すっかり黄ばんでいる。
            if (TUFT_GROUND.has(g) && depth < FRINGE) {
              let q: number;
              if (depth >= 0) q = 1;
              else {
                const gap = valueNoise(x / 46, y / 46, seed + 198);
                const w = (12 + valueNoise(x / 70, y / 70, seed + 197) * (BAND_MAX - 12)) * Math.min(1, Math.max(0, (gap - 0.16) / 0.14));
                q = w > 0 ? 1 - -depth / w + (h - 0.5) * 0.3 : 0;
              }
              if (q > dryQ) dryQ = q;
            }
            if (depth <= -FRINGE) continue; // 帯だけ。ほかの穢れの内かもしれないので続けて見る。
            // 穢れた土：草地の上に黒を重ねるのではなく、土そのものを病んだ紫黒の土に置き換える（灰の荒野の土と見分けられる色）。
            // 穢れは祭壇から湧くので、場所の真ん中まで穢れた土にする（くり抜かない）。
            // 縁の前後 FRINGE は、小さな塊ごとに穢れた土か草地かを選び、塊の多い少ないで移り変わる（影のようにぼかさない）。
            const p = (depth + FRINGE) / (2 * FRINGE) * 1.1 - 0.05;
            // 縁から FRINGE より内は p が 1 を超えて必ず穢れた土になるので、ノイズを振らない。
            if (depth < FRINGE && valueNoise(x / 4, y / 4, seed + 199) * 0.75 + h * 0.25 >= p) continue;
            const si = cn * (BL_PAL.length - 1), s0 = Math.floor(si), st = si - s0;
            const or = r, og = gg, ob = b; // 元の地面の色（名残に使う）
            const sa = BL_PAL[s0], sb = BL_PAL[Math.min(BL_PAL.length - 1, s0 + 1)];
            // 腐って湿ったように黒ずんだ所と、乾いて白っぽくなった所のむら（土が一様に塗られて見えないように）。
            const rot = valueNoise(x / 13, y / 13, seed + 201);
            const sm = m * (rot < 0.32 ? 0.78 : rot > 0.7 ? 1.12 : 1);
            r = (sa[0] + (sb[0] - sa[0]) * st) * sm; gg = (sa[1] + (sb[1] - sa[1]) * st) * sm; b = (sa[2] + (sb[2] - sa[2]) * st) * sm;
            // 元の地面の名残：踏み固められた道と広場、墓の区画は、穢れた土の中でも少し明るく形が残る。廃村の瓦礫の欠片も残る。
            const rem = REMNANT[g];
            if (rem) { r = r * (1 - rem) + or * rem; gg = gg * (1 - rem) + og * rem; b = b * (1 - rem) + ob * rem; }
            if (g === G_RUIN) {
              const heap = valueNoise(x / 34, y / 34, seed + 141);
              const hk = heap > 0.6 ? 2.6 : heap > 0.45 ? 1 : 0.25;
              if (h > 1 - 0.025 * hk) { r += 22; gg += 20; b += 18; } // 石と漆喰の欠片
              else if (h < 0.015 * hk) { r *= 0.6; gg *= 0.6; b *= 0.6; } // 焦げた木の欠片
            }
            if (TUFT_GROUND.has(g)) {
              // 草の房は、ほとんど朽ちて土だけになる。残るのは、穢れが届いたばかりの縁の近くに多く、奥ほど少ない（§15：原因から結果）。
              // 残り方は大きなむらで固まりにし、一様には散らさない。残るかは房を置くマスごとに決める（房の形が途中で切れないように）。
              // 深さは奥では細かいノイズを振らないおおよその値だが、残る割合を決めるだけなので足りる。
              if (f !== 1) {
                const ci = Math.floor(x / 6), cj = Math.floor(y / 6);
                const clump = valueNoise(ci / 8, cj / 8, seed + 202);
                const keep = (0.06 + 0.55 * Math.max(0, 1 - depth / 70)) * (clump > 0.55 ? 1.5 : clump > 0.4 ? 0.6 : 0.1);
                if (hash2(ci, cj, seed + 203) < keep) {
                  if (f > 1) { r = WITHER[0] * (f - 0.2); gg = WITHER[1] * (f - 0.2); b = WITHER[2] * (f - 0.2); }
                  else { r *= f; gg *= f; b *= f; }
                }
              }
            } else if (f !== 1) { r *= f; gg *= f; b *= f; }
            if (crack(x, y, seed + 93)) { r = r * 0.5 + 62 * 0.5; gg = gg * 0.5 + 34 * 0.5; b = b * 0.5 + 58 * 0.5; }
            soiled = true;
            break;
          }
          if (!soiled && dryQ > 0) {
            const k = DRY_K * Math.min(1, dryQ) ** 2;
            r = r * (1 - k) + DRY[0] * k; gg = gg * (1 - k) + DRY[1] * k; b = b * (1 - k) + DRY[2] * k;
          }
          for (const sc of scorches) {
            const dx = x - sc.x, dy = y - sc.y;
            if (Math.abs(dx) > sc.r * SCORCH_REACH_ || Math.abs(dy) > sc.r * SCORCH_REACH_) continue;
            const dd = Math.sqrt(dx * dx + dy * dy);
            const edge = scorchEdge_(x, y, sc, seed);
            if (dd >= edge) continue;
            const grown = Math.min(1, sc.age / REGROW_DAYS);
            if (!sc.regrow) {
              // 焦げた地面：日がたつほど薄れ、草の芽が増える。
              const k = 0.85 * (1 - grown) * Math.min(1, (edge - dd) / 6 + 0.3);
              r = r * (1 - k) + 30 * k; gg = gg * (1 - k) + 26 * k; b = b * (1 - k) + 22 * k;
            }
            if (h > 1 - grown * (sc.regrow ? 0.55 : 0.3)) { r = 70 + h * 18; gg = 86 + h * 18; b = 50 + h * 8; }
          }
        }
        const i = (px + py * CHUNK) * 4;
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
        col = pal[0];
      }
    }
    ctx.putImageData(img, 0, 0);
    let s: HTMLCanvasElement | null = null;
    if (sheen) {
      s = document.createElement('canvas');
      s.width = s.height = CHUNK / 2;
      s.getContext('2d')!.putImageData(sheen, 0, 0);
    }
    return { c, s };
  }

  /**
   * 描く。toScreen はワールド→画面の 2x3 行列 [a,b,c,d,e,f]（setTransform と同じ並び）。
   */
  draw(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): void {
    this.frame++;
    this.rebake = REBAKE_PER_FRAME;
    this.takeDirty();
    ctx.imageSmoothingEnabled = false;
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        // 継ぎ目が見えないよう、ほんの少し大きく描く。
        ctx.drawImage(this.get(cx, cy), 0, 0, CHUNK + 0.6, CHUNK + 0.6);
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 少し先の塊を前もって焼いておく（歩いて見えてきた時に引っかからないように）。
    let budget = PREFETCH_PER_FRAME;
    for (let cy = Math.max(0, cy0 - 1); cy <= Math.min(this.rows - 1, cy1 + 1) && budget > 0; cy++)
      for (let cx = Math.max(0, cx0 - 1); cx <= Math.min(this.cols - 1, cx1 + 1) && budget > 0; cx++) {
        if (this.chunks.has(cx + cy * this.cols)) continue;
        this.get(cx, cy);
        budget--;
      }
    this.evict();
  }
}
