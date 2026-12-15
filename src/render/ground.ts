// 地面。地形を 1 単位 1 画素で焼き、256 四方の塊に分けて描く。
// 世界全体を始めに焼くと重いので、見えている所（と少し先）だけを必要な時に焼き、遠い塊は捨てる。
import {
  World, REGROW_DAYS as REGROW_DAYS__, SCORCH_REACH as SCORCH_REACH__, scorchEdge as scorchEdge__, scorchTouches,
  G_GRASS as G_GRASS__, G_ROAD as G_ROAD__, G_FOREST as G_FOREST__, G_WATER as G_WATER__, G_GRAVE as G_GRAVE__, G_RUIN as G_RUIN__, G_VILLAGE as G_VILLAGE__,
  G_FORD as G_FORD__, G_BRIDGE as G_BRIDGE__, G_SWAMP as G_SWAMP__, G_WASTE as G_WASTE__, G_ROCK as G_ROCK__, G_BATTLE as G_BATTLE__, G_FIELD as G_FIELD__, G_PAVE as G_PAVE__, G_HOLY as G_HOLY__, G_OLDROAD as G_OLDROAD__, G_TILLED as G_TILLED__,
  FIELD_AT as FIELD_AT__, fieldNoise as fieldNoise__, BLIGHT_REACH as BLIGHT_REACH__, blightDepth as blightDepth__, SAFE_OUT as SAFE_OUT__, safeDepth as safeDepth__,
  blightNoises, safeNoises,
  SHOAL_WALK, SHOAL_LOW,
} from '../world/world';
import { WORLD_W, WORLD_H, CELL as CELL__, GRID_W as GRID_W__, GRID_H as GRID_H__ } from '../game/constants';
import { hash2 as hash2__, valueNoise as valueNoise__, RowNoise, BandNoise } from '../core/rng';
import { B_ASH as B_ASH__ } from '../world/terrain';
import { SHORE as SHORE__, OUT as OUT__, shoreAt as shoreAt__, waterColor as waterColor__, bankColor as bankColor__, iceColor as iceColor__, dryBarColor as dryBarColor__, moonSheen as moonSheen__, flowTexel as flowTexel__, newShore, type Shore } from './shore';
import { CHUNK, CHUNK_OVER } from './chunk';
import { CAM_BASE } from './camera';
import { burntTowns, BURNT_OUT as BURNT_OUT__, EMBER_SOOT as EMBER_SOOT__ } from './burnt';
import { cliffsNear, paintCliff as paintCliff__, cliffShade as cliffShade__, CLIFF_REACH, CLIFF_VMAX } from './cliffpaint';
import { LiftField, type PadSpot } from './lift';
import { GroundGL, type GlChunk } from './groundgl';
import { WORLD_W as WORLD_W__, WORLD_H as WORLD_H__ } from '../game/constants';
import type { CliffMap } from '../world/cliffs';
import type { Prop } from '../game/types';
import { snowDepth as snowDepth__, scorchMelt as scorchMelt__, SNOW_DOT_SEED as SNOW_DOT_SEED__, DRIFT_SEED, DRIFT_FINE_SEED, DRIFT_X as DRIFT_X__, DRIFT_Y as DRIFT_Y__, DRIFT_FINE as DRIFT_FINE__, SNOW_STEPS, type Warm, type Shade } from './snow';

export { CHUNK };
// 塊を焼く重い繰り返しで使うので、読み込んだ値を手元に写す（Vitest で読み込んだ値を使うたびに問い合わせる形にされないように）。
const SHORE = SHORE__, OUT = OUT__, shoreAt = shoreAt__, waterColor = waterColor__, bankColor = bankColor__, iceColor = iceColor__, dryBarColor = dryBarColor__, moonSheen = moonSheen__, flowTexel = flowTexel__;
const blightDepth_ = blightDepth__, safeDepth_ = safeDepth__, SAFE_OUT_ = SAFE_OUT__, SCORCH_REACH_ = SCORCH_REACH__, scorchEdge_ = scorchEdge__;
const G_GRASS = G_GRASS__, G_ROAD = G_ROAD__, G_FOREST = G_FOREST__, G_WATER = G_WATER__, G_GRAVE = G_GRAVE__, G_RUIN = G_RUIN__, G_VILLAGE = G_VILLAGE__;
const G_FORD = G_FORD__, G_BRIDGE = G_BRIDGE__, G_SWAMP = G_SWAMP__, G_WASTE = G_WASTE__, G_ROCK = G_ROCK__, G_BATTLE = G_BATTLE__, G_FIELD = G_FIELD__, G_PAVE = G_PAVE__, G_HOLY = G_HOLY__, G_OLDROAD = G_OLDROAD__, G_TILLED = G_TILLED__;
const REGROW_DAYS = REGROW_DAYS__, FIELD_AT = FIELD_AT__, fieldNoise = fieldNoise__, BLIGHT_REACH = BLIGHT_REACH__, B_ASH = B_ASH__;
const paintCliff = paintCliff__, cliffShade = cliffShade__, CLIFF_REACH_ = CLIFF_REACH, CLIFF_VMAX_ = CLIFF_VMAX;
const CELL = CELL__, GRID_W = GRID_W__, GRID_H = GRID_H__, hash2 = hash2__, valueNoise = valueNoise__;
const BURNT_OUT = BURNT_OUT__, EMBER_SOOT = EMBER_SOOT__;
const snowDepth = snowDepth__, scorchMelt_ = scorchMelt__, SNOW_DOT_SEED_ = SNOW_DOT_SEED__, DRIFT_X = DRIFT_X__, DRIFT_Y = DRIFT_Y__, DRIFT_FINE = DRIFT_FINE__;
/** 雪の明るい所と、薄い所・吹き溜まりの陰の青みがかった色。 */
const SNOW_LIT: RGB = [192, 198, 208];
const SNOW_SHADE: RGB = [150, 160, 180];
/** 冬の雪のない地面：色が抜けて枯れた色へ寄せる強さと、暗くする倍率。 */
const WINTER_DULL = 0.45, WINTER_DARK = 0.9;
/** 水面が照り返す月の光の色。 */
const SHEEN: RGB = [150, 170, 215];
/** 流れの絵（shore.ts の flowTexel）の細かさ：地面の何ドットに一画素か。仕上げ（post.ts）がこれを画面に合わせた絵で受け取り、水の模様を下流へ動かす。 */
export const FLOW_STEP = 4;
/** 橋の床は少し持ち上げて描く（カメラの向きで、ずれる向きが変わる）ので、橋のマスの南北のこの広さの水も、床の下として動かさない。 */
const FLOW_DECK = Math.ceil(10 / CELL__) * GRID_W__;
/** 焼いた塊：地面の絵と、夜の水面の照り返しの絵（水のない塊では null）。 */
/** hb：崖の日の影のある所を囲むワールドの四角（x0, y0, x1, y1。影のない塊では null）。 */
/** n：雪の段が替わる間に焼いた、新しい段の地面の絵（替え終えるまでは c の前の絵を描く。Ground.setSnow）。 */
/** redo：雪の段が替わる間に地面が変わった（c も前の段の雪で焼き直してから、新しい段の絵を焼く）。 */
/** side：雪の段が替わる間に、照り返し・流れ・崖の影だけを替えた回数（網は替えないので gen は変えない。Ground.viewStamp）。 */
type Chunk = { c: HTMLCanvasElement; n?: HTMLCanvasElement; redo?: boolean; s: HTMLCanvasElement | null; f: HTMLCanvasElement | null; h: HTMLCanvasElement | null; hb: number[] | null; used: number; stale?: boolean; gen: number; side?: number };
/** 焼きかけの塊：焼く値と、次に焼く行。old は雪の段の替わり目の、前の段の雪で焼いている。 */
type Bake = { key: number; cx: number; cy: number; k: ChunkBake; c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData; py: number; old: boolean };

/** 地面の種類ごとの値を、種類の番号（0..255）でそのまま引ける並びにする（ドットごとに引くので）。表にない種類は none。 */
function byGround<T>(rec: Record<number, T>, none: T): T[] {
  return Array.from({ length: 256 }, (_, g) => rec[g] ?? none);
}

/**
 * 穢れた土と草地が混ざり合う帯の、縁から片側の幅。縁の外には小さな穢れのしみが散り（縁に近いほど多い）、縁の内には枯れかけた草の島が残る（奥ほど少ない）。
 * 色はくっきりした塊のまま、塊の多い少ないで移り変わる（影のようにぼかさない）。
 */
export const FRINGE = 22;
/** 穢れた土の色（病んだ紫黒。灰の荒野の土と見分けられるように）と、その上で枯れた草の房の色。 */
const BL_PAL: RGB[] = [[38, 33, 39], [33, 29, 35], [44, 38, 44], [30, 26, 32]];
const WITHER: RGB = [76, 66, 54];
/** 穢れた土の中に残る、元の地面の名残（踏み固められた道・広場・墓の区画・瓦礫の地面）。 */
// 名残の地面では、その地面の色を少し残す（踏み固められた土の色。草地の色は残さない）。形はその地面の境のままくっきり。
const REMNANT = byGround({ [G_ROAD]: 0.42, [G_OLDROAD]: 0.3, [G_VILLAGE]: 0.36, [G_GRAVE]: 0.3, [G_RUIN]: 0.2, [G_BATTLE]: 0.18 }, 0);
/** 穢れの縁のすぐ外の、枯れかけた草の帯の幅のいちばん広い所と、黄ばんだ草の色・まぜる強さ。 */
const BAND_MAX = 40;
const DRY: RGB = [120, 108, 60];
const DRY_K = 0.5;

type RGB = [number, number, number];
/** 草の房が生える地面と、その濃さ（6 ドット四方に一つ置く割合）。 */
const TUFT_DENSITY = byGround({ [G_GRASS]: 0.42, [G_FOREST]: 0.5, [G_OLDROAD]: 0.14, [G_VILLAGE]: 0.16, [G_SWAMP]: 0.36, [G_GRAVE]: 0.18, [G_BATTLE]: 0.12, [G_FIELD]: 0.2 }, 0);
const TUFT_GROUND = TUFT_DENSITY.map((d) => d > 0);
/** 小石が転がる地面と、その濃さ（9 ドット四方に一つ置く割合）。 */
const PEBBLE_DENSITY = byGround({
  [G_ROAD]: 0.4, [G_OLDROAD]: 0.3, [G_VILLAGE]: 0.22, [G_GRASS]: 0.05, [G_FOREST]: 0.05, [G_ROCK]: 0.5, [G_WASTE]: 0.3, [G_BATTLE]: 0.25, [G_GRAVE]: 0.2, [G_RUIN]: 0.25, [G_FIELD]: 0.1, [G_SWAMP]: 0.06,
}, 0);
/** 草の房の形（4×3。2 は葉の明るい所、1 は葉、-1 は根元の影）。 */
const TUFTS = [
  [[0, 2, 0, 2], [2, 1, 0, 1], [0, -1, -1, 0]],
  [[2, 0, 2, 0], [1, 2, 1, 0], [-1, -1, -1, 0]],
  [[0, 2, 0, 0], [2, 1, 2, 0], [-1, -1, -1, -1]],
];
const TUFT_F = [1, 1.18, 1.36];

/**
 * 格子に一つずつ置く小さな物の、いまの格子の行の、格子ごとのくじ（塊の横幅ぶん）。
 * くじは要る時に初めて引き（NaN はまだ引いていない）、格子の行が変わったら引き直す。
 */
class CellRow {
  readonly i0: number;
  /** 塊の横幅にかかる格子の数。 */
  readonly n: number;
  private j = NaN;
  /** 格子ごとのくじの欄（欄の数 × 格子の数。欄 v の格子 k は [v * n + k]）。 */
  readonly v: Float64Array;
  constructor(size: number, x0: number, slots: number) {
    this.i0 = Math.floor(x0 / size);
    this.n = Math.floor((x0 + CHUNK - 1) / size) - this.i0 + 1;
    this.v = new Float64Array(this.n * slots);
  }
  /** 格子の行 j に移る（変わった時だけ、くじを捨てる）。 */
  at(j: number): void {
    if (j !== this.j) { this.j = j; this.v.fill(NaN); }
  }
}

/**
 * 地面の 1 ドットにかける明るさの倍率（1 なら何もない）。
 * でたらめなむらではなく、形のある小さな物を、格子ごとに一つまで置いて描く：草の房（葉の筋と根元の影）、小石（明るい上の縁・暗い下の縁・下に落ちる影）。
 * 格子ごとのくじは、同じ格子の行を走る間は引き直さない（塊を焼く間、ドットを上の行から順に走りながら使う）。
 */
export class MicroShape {
  /** 草の房：置くか・畑の跡の濃さの倍率・置く位置 x・y。 */
  private readonly tuft: CellRow;
  /** 小石：置くか・置く位置 x・y。 */
  private readonly pebble: CellRow;
  /** 塊の列ごとの、草の房と小石の格子の番号（いまの格子の行の欄の中の位置）。 */
  private readonly tuftK: Int32Array;
  private readonly pebbleK: Int32Array;
  private tj = 0;
  private pj = 0;
  constructor(private readonly seed: number, private readonly x0: number) {
    this.tuft = new CellRow(6, x0, 4);
    this.pebble = new CellRow(9, x0, 3);
    this.tuftK = new Int32Array(CHUNK);
    this.pebbleK = new Int32Array(CHUNK);
    for (let px = 0; px < CHUNK; px++) {
      this.tuftK[px] = Math.floor((x0 + px) / 6) - this.tuft.i0;
      this.pebbleK[px] = Math.floor((x0 + px) / 9) - this.pebble.i0;
    }
  }

  /** 行 y に移る。at() の前に、行ごとに一度呼ぶ。 */
  row(y: number): void {
    this.tj = Math.floor(y / 6); this.tuft.at(this.tj);
    this.pj = Math.floor(y / 9); this.pebble.at(this.pj);
  }

  /** いまの行の、塊の列 px のドット。 */
  at(g: number, px: number, y: number): number {
    const seed = this.seed, x = this.x0 + px;
    let td = TUFT_DENSITY[g];
    if (td) {
      const t = this.tuft, v = t.v, n = t.n, k = this.tuftK[px], ci = k + t.i0, cj = this.tj;
      if (v[k] !== v[k]) v[k] = hash2(ci, cj, seed + 101);
      // 古い畑の跡は、草が戻ってきた所と、まだ土の多い所のむらがある（一様に散らさない。§15）。
      // 房の形が途中で切れないよう、濃さは房を置くマスごとに一つに決める。
      if (g === G_FIELD) {
        if (v[n + k] !== v[n + k]) v[n + k] = 0.3 + valueNoise(ci / 9, cj / 9, seed + 163) * 1.4;
        td *= v[n + k];
      }
      const hc = v[k];
      if (hc < td) {
        if (v[2 * n + k] !== v[2 * n + k]) {
          v[2 * n + k] = ci * 6 + ((hash2(ci, cj, seed + 102) * 3) | 0); v[3 * n + k] = cj * 6 + ((hash2(ci, cj, seed + 103) * 4) | 0);
        }
        const lx = x - v[2 * n + k], ly = y - v[3 * n + k];
        if (lx >= 0 && lx < 4 && ly >= 0 && ly < 3) {
          const s = TUFTS[((hc / td) * 3) | 0][ly][lx];
          if (s > 0) return TUFT_F[s];
          if (s < 0) return 0.72;
        }
      }
    }
    const pd = PEBBLE_DENSITY[g];
    if (pd) {
      const t = this.pebble, v = t.v, n = t.n, k = this.pebbleK[px], ci = k + t.i0, cj = this.pj;
      if (v[k] !== v[k]) v[k] = hash2(ci, cj, seed + 111);
      const hc = v[k];
      if (hc < pd) {
        const w = hc < pd * 0.5 ? 3 : 2;
        if (v[n + k] !== v[n + k]) {
          v[n + k] = ci * 9 + ((hash2(ci, cj, seed + 112) * 5) | 0); v[2 * n + k] = cj * 9 + ((hash2(ci, cj, seed + 113) * 5) | 0);
        }
        const lx = x - v[n + k], ly = y - v[2 * n + k];
        if (lx >= 0 && lx <= w && ly >= 0 && ly <= 2) {
          if (ly === 2) return lx === 0 ? 1 : 0.62; // 下に落ちる影（右へずれる）
          if (lx === w) return ly === 0 ? 1 : 0.7; // 右の縁の影
          return ly === 0 ? 1.34 : 1.08; // 上の縁は明るく
        }
      }
    }
    return 1;
  }
}

/** 細かい割れ目（なめらかなノイズの等高線を細かい大きさで取る。画面をまたぐ大きなうねりにならないように）。n は割れ目のノイズ。 */
function crack(n: RowNoise, x: number, y: number): boolean {
  return Math.abs(n.at(x / 5, y / 5) - 0.5) < 0.026;
}

/** 灰の吹きだまり：格子ごとに一つ、横に長い短い筋（1 明るい・-1 その下の影・0 なし）。格子ごとのくじは、同じ格子の行を走る間は引き直さない。 */
class AshDrift {
  /** 置くか（置かない格子は 0、置く格子は筋の長さ）・置く位置 x・y。 */
  private readonly cells: CellRow;
  constructor(private readonly seed: number, x0: number) {
    this.cells = new CellRow(10, x0, 3);
  }

  at(x: number, y: number): number {
    const ci = Math.floor(x / 10), cj = Math.floor(y / 7);
    const t = this.cells, v = t.v, n = t.n, k = ci - t.i0;
    t.at(cj);
    if (v[k] !== v[k]) {
      const seed = this.seed;
      if (hash2(ci, cj, seed + 121) > 0.3) v[k] = 0;
      else {
        const len = (v[k] = 2 + ((hash2(ci, cj, seed + 122) * 4) | 0));
        v[n + k] = ci * 10 + ((hash2(ci, cj, seed + 123) * (10 - len)) | 0); v[2 * n + k] = cj * 7 + ((hash2(ci, cj, seed + 124) * 5) | 0);
      }
    }
    const len = v[k];
    if (!len) return 0;
    const lx = x - v[n + k], ly = y - v[2 * n + k];
    if (lx < 0 || lx >= len) return 0;
    if (ly === 0 && lx > 0 && lx < len - 1) return 1;
    if (ly === 1) return lx === 0 || lx === len - 1 ? 1 : -1;
    return 0;
  }
}

/**
 * 畑の区画の分け方。土地を大きな塊（SB 四方）に分け、塊ごとに区画の列を横に並べるか縦に並べるかを決める。
 * 列の幅は ROW、列の中の区画の長さは列ごとに PLOT_MIN〜PLOT_MIN+PLOT_SPAN で、列ごとにずらす
 * （同じ大きさの区画が碁盤の目に並ぶと、境の線が一直線に通って整いすぎて見えるため。境は T 字にぶつかる）。
 */
const SB = 520, ROW = 130, PLOT_MIN = 90, PLOT_SPAN = 150;
/** 地面の明るさの斑を分ける段の刻み（倍率）。 */
const SHADE_STEP = 0.04;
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
  /** 畦の幅のむらと、起伏の曲がりのノイズ。 */
  balk: RowNoise; bend: RowNoise;
}
/**
 * 塊の畑の跡のゆっくり変わる値を、LOW_STEP おきの粗い表に計算する（1 ドットごとに引くと、畑の多い塊を焼くのが倍ほど重くなるため）。
 * 表の並びは [ox, oy, k, soil] の繰り返し。k は崩れ具合（大きなむら・すっかり均された斑・畑の縁で薄れる量）、soil は土の見える所の濃さ。
 */
function fieldLowTable(x0: number, y0: number, seed: number): Float32Array {
  const t = new Float32Array(LOW_N * LOW_N * 4);
  const nx = new RowNoise(seed + 161), ny = new RowNoise(seed + 162), nk = new RowNoise(seed + 155), nf = new RowNoise(seed + 156), ns = new RowNoise(seed + 157);
  for (let j = 0; j < LOW_N; j++)
    for (let i = 0; i < LOW_N; i++) {
      const x = x0 + i * LOW_STEP, y = y0 + j * LOW_STEP, o = (i + j * LOW_N) * 4;
      t[o] = (nx.at(x / 110, y / 110) - 0.5) * 28;
      t[o + 1] = (ny.at(x / 110, y / 110) - 0.5) * 28;
      t[o + 2] = (0.5 + nk.at(x / 60, y / 60) * 0.5)
        * Math.min(1, Math.max(0, (nf.at(x / 26, y / 26) - 0.12) * 3))
        * Math.min(1, Math.max(0, (fieldNoise(x, y, seed) - FIELD_AT) / 0.06));
      t[o + 3] = ns.at(x / 16, y / 16);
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
/**
 * 畑の跡の塊の向きの、90° の倍数からのずれ（度）の下限（そこから 17° の幅）。
 * 画面で 45° の倍数から 14〜31° ずれる世界の向きは、軸の近くと斜めの近くの二通りある。区画の格子は世界の軸に沿うので、軸の近くを選ぶ。
 */
const FURROW_OFF = (() => {
  const o = (((14 - (CAM_BASE * 180) / Math.PI) % 45) + 45) % 45;
  return o + 8.5 > 22.5 ? o - 45 : o;
})();
/** fieldRidge が畦（区画の境の、耕さなかった細い帯）を表す値。BALK に畦の濃さ（0..1）を足して返す。 */
const BALK = 2;
/**
 * 大崩れの前に耕され、十年あまり捨てられた畑の跡の起伏：畝の背なら正、溝なら負（-1..1）、畦なら BALK 以上。
 * 細い畝はもう崩れて草に覆われ、残っているのは幅の広いゆるい起伏だけ。それも崩れ方にむらがあり、畑の縁ほど消えている。
 * 大きな塊ごとに主に耕した向きがあり、区画はその向きか、直角の向き（少ない）に耕してある。区画は畝の線に沿って細長く伸びる。
 * 塊の主な向きは、世界の軸の近くで、カメラの止まる向きから見て 45° の倍数から 14〜31° ずれる所に置き、区画ごとに ±3° 傾ける（合わせて 11〜34°）。
 * カメラは 45° ずつ回るので、どの向きから見ても起伏が画面の真横・真縦・斜めに並ばない（真横に同じ間隔で並ぶと、画面の走査線や描画の乱れに見える）。
 */
function fieldRidge(x: number, y: number, seed: number, lo: FieldLow): number {
  // 区画は、少しゆがめたグリッドで分ける（境が定規で引いたように真っ直ぐにならないように）。
  const wx = x + lo.ox, wy = y + lo.oy;
  const si = Math.floor(wx / SB), sj = Math.floor(wy / SB);
  const sbEdge = Math.min(wx - si * SB, (si + 1) * SB - wx, wy - sj * SB, (sj + 1) * SB - wy);
  // 塊の主な向き（世界の軸の近くで、カメラの止まる向きから見て 45° の倍数から 14〜31° ずらす）。区画の列は、畝の線に近い方の軸に沿って並べる（畝に沿って細長い区画になる）。
  // 塊・列・区画ごとに決まる値は、変わった時だけ計算し直す。
  if (si !== lo.si || sj !== lo.sj) {
    lo.si = si; lo.sj = sj; lo.rk = NaN;
    lo.base = ((hash2(si, sj, seed + 151) * 4) | 0) * 90 + FURROW_OFF + hash2(si, sj, seed + 152) * 17;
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
  if (edge < 4.5 && lo.k > 0.08 && edge < 1.5 + lo.balk.at(x / 9, y / 9) * 3) return BALK + Math.min(1, lo.k * 2.5);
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
  const u = x * c + y * s + (lo.bend.at(along / 70, pi * 13 + pj * 7) - 0.5) * 12;
  // 崩れ具合（大きなむらと、すっかり均された斑。畑の縁ほど薄い）は粗い表から。
  return Math.cos((u / period) * Math.PI * 2) * lo.k;
}

const PAL: Record<number, RGB[]> = {
  [G_GRASS]: [[74, 82, 58], [80, 88, 62], [68, 76, 54], [88, 92, 66], [62, 70, 50]],
  [G_FOREST]: [[52, 60, 44], [58, 64, 46], [46, 54, 40], [64, 66, 48]],
  [G_ROAD]: [[104, 96, 80], [96, 88, 74], [112, 104, 86], [90, 84, 70]],
  // 古い街道：踏み固められた土に草が差した色（道より暗く、緑を帯びる）。草の房は上で足す。
  [G_OLDROAD]: [[100, 94, 74], [94, 89, 70], [106, 98, 78], [88, 85, 66]],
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
  // 石畳：灰色の切石（目地と石ごとの濃淡は下で足す）。
  [G_PAVE]: [[104, 100, 92], [96, 93, 86], [110, 105, 96], [90, 88, 82]],
  // 白い敷石：聖域の台の上の、淡い大きな切石（目地と石ごとの濃淡は下で足す）。
  [G_HOLY]: [[142, 137, 125], [136, 131, 120], [148, 142, 130], [131, 127, 117]],
  // 耕された畑（聖都のまわり。§55）：掘り返した暗い土。作物の畝は下で足す。
  [G_TILLED]: [[84, 68, 48], [78, 63, 45], [90, 73, 51], [74, 60, 43]],
};
/** 地面の種類ごとの色を [r, g, b, r, g, b, …] に並べたもの（PAL のない種類は草地の色）。 */
const PAL_RGB = byGround(PAL, PAL[G_GRASS]).map((p) => Float64Array.from(p.flat()));

/** 耕された畑の畝の向きを揃える角度の区切り。 */
const TILL_STEP = Math.PI / 36;
/** 覚えておく塊の数（256 四方 × 4 バイト = 1 塊 256KB）。 */
const KEEP = 96;
/**
 * 1 フレームに、先の塊を前もって焼くのと、焼き直しを待つ塊（夜明けの穢れの広がりの変化など）を焼き直すのに使う時間（ms）。
 * 塊を一つ焼くのは 1 フレームの持ち時間を超えるので、焼きかけの塊を一つ持ち、行ごとに何フレームかに分けて焼く。
 * 焼き直しを待つ間は前の絵を描いておく。見えているのに焼けていない塊だけは、この時間を超えてもその場で焼く。
 */
const BAKE_MS = 3;
/**
 * 焼くべき塊（見えている焼き直しを待つ塊と、まわりの輪のまだない塊）が多くなったら、1 フレームに焼く時間を延ばし、焼くべき塊がなくなるまで延ばしたままにする。
 * 引く・回すと輪が一度に空き、夜明けには見えている塊がいくつも焼き直しを待つ。BAKE_MS のままだと輪が追いつかずにその場で焼き切ったり、前の絵と新しい絵の塊が長く並んだりする。
 * 多いとみるのは、輪の縦と横の塊の数を足した数から。歩いて塊の境を斜めに越えても、空くのは輪の一列と一行（それより一つ少ない）なので、歩いている間は延ばさない。
 * 延ばした時の時間（ms）は、塊を丸ごと一つ焼くより短くし、延ばしても、その場で焼き切った時ほどには止まらないようにする。
 */
const BAKE_HURRY_MS = 8;
/**
 * 雪の段が替わった時、前の段の絵から新しい段の絵へ溶かして替える長さ（ms。設計書 §50「段の替わり目」）。
 * 夜明けの光が変わる間に、画面全体で同時に溶けて替わるように、明るさの移りより短くしない。
 */
export const SNOW_FADE_MS = 2500;
/** 雪の段の替わり目を待つ間に、新しい地面の絵を WebGL へ渡す、1 フレームの塊の数。 */
const PRIME_PER_FRAME = 2;
/** 地面の新しい絵が揃ってから、物の新しい段の絵が揃うのを待つ長さの上限（ms）。 */
const SNOW_OBJECTS_WAIT_MS = 1500;

type Blight = World['blights'][number] & { reach: number };
type Safe = World['blightSafe'][number];
type Scorch = World['scorches'][number];

/** 地面に焼く雪：深さの段（0 は雪がない）と、まわりの雪が溶ける暖かい所と、雪の残る建物の陰。 */
export type GroundSnow = { step: number; warm: readonly Warm[]; shade: readonly Shade[] };

/**
 * 地面の 1 ドットの、草の房と小石の明るさの倍率（MicroShape.at と同じ値。格子のくじを覚えずに一つだけ引く）。
 * 足跡が、薄い雪から顔を出す房と小石の上に乗らないように、焼く時の外で引く。
 */
export function microAt(seed: number, g: number, x: number, y: number): number {
  let td = TUFT_DENSITY[g];
  if (td) {
    const ci = Math.floor(x / 6), cj = Math.floor(y / 6), hc = hash2(ci, cj, seed + 101);
    if (g === G_FIELD) td *= 0.3 + valueNoise(ci / 9, cj / 9, seed + 163) * 1.4;
    if (hc < td) {
      const lx = x - (ci * 6 + ((hash2(ci, cj, seed + 102) * 3) | 0)), ly = y - (cj * 6 + ((hash2(ci, cj, seed + 103) * 4) | 0));
      if (lx >= 0 && lx < 4 && ly >= 0 && ly < 3) {
        const sh = TUFTS[((hc / td) * 3) | 0][ly][lx];
        if (sh > 0) return TUFT_F[sh];
        if (sh < 0) return 0.72;
      }
    }
  }
  const pd = PEBBLE_DENSITY[g];
  if (pd) {
    const ci = Math.floor(x / 9), cj = Math.floor(y / 9), hc = hash2(ci, cj, seed + 111);
    if (hc < pd) {
      const w = hc < pd * 0.5 ? 3 : 2;
      const lx = x - (ci * 9 + ((hash2(ci, cj, seed + 112) * 5) | 0)), ly = y - (cj * 9 + ((hash2(ci, cj, seed + 113) * 5) | 0));
      if (lx >= 0 && lx <= w && ly >= 0 && ly <= 2) {
        if (ly === 2) return lx === 0 ? 1 : 0.62;
        if (lx === w) return ly === 0 ? 1 : 0.7;
        return ly === 0 ? 1.34 : 1.08;
      }
    }
  }
  return 1;
}

/** 薄い雪から、房や小石の明るい縁が顔を出す（雪を置かない）ドットか（焼く時と同じ決まり）。 */
export function pokesThrough(seed: number, g: number, x: number, y: number, depth: number): boolean {
  return depth < 0.7 && TUFT_GROUND[g] && microAt(seed, g, x, y) > 1;
}

/**
 * 焼いた地面のドット (x, y) の地面の種類（境目のぎざぎざと、灰の荒野の跡を灰の地面で描くのを、焼く時と同じに入れる）。
 * 足跡が、焼いた地面で雪のない所（水・氷・灰の地）に乗らないように、焼く時の外で同じ種類を引く。
 */
export function bakedGroundAt(world: World, x: number, y: number): number {
  const X = Math.floor(x), Y = Math.floor(y), seed = world.seed;
  const jx = X + (hash2(X >> 1, Y >> 1, seed + 1) - 0.5) * 9, jy = Y + (hash2(X >> 1, Y >> 1, seed + 2) - 0.5) * 9;
  const gx = Math.min(GRID_W - 1, Math.max(0, Math.floor(jx / CELL))), gy = Math.min(GRID_H - 1, Math.max(0, Math.floor(jy / CELL)));
  const g0 = world.ground[gx + gy * GRID_W];
  return g0 === G_RUIN && world.terrain.biome[gx + gy * GRID_W] === B_ASH ? G_WASTE : g0;
}

/** 一つの塊を焼く間の値と、一行を焼く処理。 */
class ChunkBake {
  readonly seed: number;
  readonly X0: number;
  readonly Y0: number;
  readonly blights: Blight[];
  readonly safe: Safe[];
  readonly scorches: Scorch[];
  /** 火で落ちた廃村（荒れた土を、消えない煤と灰で描く）。 */
  readonly burnt: { x: number; y: number; r: number; purified?: boolean }[];
  readonly frozen: boolean;
  readonly flood: boolean;
  /** 冬の初め：岸の縁だけ凍っている（world.iceDepth）。 */
  readonly icing: boolean;
  /** 夏の渇水：歩いて入れる浅さが下がった分（絵の浅い水の色を、歩ける所にそろえる）。 */
  readonly lowWalk: number;
  /** 直前に見たマスと、その氷の深さ（iceDepth はまわりのマスを見るので、同じマスの点で数え直さない）。 */
  private iceK = -1;
  private iceD = 0;
  readonly wedge: World['water']['edge'];
  readonly shoreTmp: Shore = newShore();
  /** 畑の跡のゆっくり変わる値の表は、塊の中で初めて畑の跡のドットを描く時に作る。 */
  low: Float32Array | null = null;
  /** 月の照り返しの絵（半分の細かさ。灯りの地図は粗いので）。水のかかる塊でだけ作る。 */
  sheen: ImageData | null = null;
  /** 崖の日の影の形（影の濃さを不透明さに。cliffpaint.ts の cliffShade）。影のない塊では null。 */
  shadeImg: ImageData | null = null;
  /** 流れの絵（FLOW_STEP 分の 1 の細かさ）。凍っていない水のかかる塊でだけ作る。 */
  flow: ImageData | null = null;
  readonly lo: FieldLow;
  // ドットを順に走りながら引くノイズと格子ごとの模様（同じ升・格子のくじを引き直さない）。
  readonly nCol: BandNoise; readonly nBig: BandNoise; readonly nSpot: BandNoise;
  readonly nHeap: RowNoise; readonly nPud: RowNoise; readonly nCrack: RowNoise; readonly nCrackUp: RowNoise;
  readonly nGap: RowNoise; readonly nBand: RowNoise; readonly nFringe: RowNoise; readonly nRot: RowNoise;
  readonly nClump: RowNoise; readonly nBlCrack: RowNoise;
  /** 穢れの縁と、穢れの入らない所の縁のノイズ。 */
  readonly nBlight: RowNoise[]; readonly nSafe: RowNoise[];
  readonly micro: MicroShape; readonly ash: AshDrift;
  readonly ground: World['ground']; readonly biome: World['terrain']['biome'];
  /** 境目のぎざぎざは 2 ドット四方ごとに同じなので、2 行に一度、行の分をまとめて引く（[x の揺れ, y の揺れ] の並び）。 */
  readonly jit = new Float64Array(CHUNK);
  /** この行にかかる穢れ・穢れの入らない所・焦げ跡（ドットごとに縦の距離を見ずに済むよう、行ごとに拾い直す）。 */
  readonly rowBlights: Blight[] = []; readonly rowSafe: Safe[] = []; readonly rowScorches: Scorch[] = [];
  /** 地面に描く崖の段差（cliffpaint.ts）：塊にかかる崖の物と、その行にかかる物。形は cliffMap で測る。 */
  readonly cliffs: Prop[]; readonly rowCliffs: Prop[] = []; readonly cliffMap: CliffMap; readonly rgb = [0, 0, 0];
  /** 雪の深さ（0..1。0 なら冬ではない）と、この塊・この行にかかる暖かい所。 */
  readonly snow: number;
  readonly warm: Warm[];
  readonly rowWarm: Warm[] = [];
  readonly shade: Shade[];
  readonly rowShade: Shade[] = [];
  readonly nDrift: RowNoise; readonly nDriftFine: RowNoise;

  constructor(readonly world: World, readonly cx: number, readonly cy: number, readonly ctx: CanvasRenderingContext2D, readonly d: Uint8ClampedArray, snow: GroundSnow) {
    const seed = (this.seed = world.seed);
    // 第5段階：穢れの広がり・焦げ跡・凍った川と増した浅瀬（設計書 §19）。この塊にかかる物だけを見る。
    const X0 = (this.X0 = cx * CHUNK), Y0 = (this.Y0 = cy * CHUNK), X1 = X0 + CHUNK, Y1 = Y0 + CHUNK;
    const hit = (o: { x: number; y: number; r: number }) => o.x + o.r > X0 && o.x - o.r < X1 && o.y + o.r > Y0 && o.y - o.r < Y1;
    // 穢れの縁は半径の BLIGHT_REACH 倍まで外へ揺れ、そのすぐ外に枯れかけた草の帯が出るので、そこまでを拾う。
    this.blights = world.blights
      .filter((b) => hit({ x: b.x, y: b.y, r: b.r * BLIGHT_REACH + BAND_MAX }))
      .map((b) => ({ ...b, reach: b.r * BLIGHT_REACH + BAND_MAX }));
    // 穢れの入らない所の縁は、決まった半径から SAFE_OUT まで外へ揺れる。
    this.safe = world.blightSafe.filter((z) => hit({ x: z.x, y: z.y, r: z.r + SAFE_OUT_ + 30 }));
    // 焦げ跡の縁は半径の SCORCH_REACH 倍まで揺れるので、そこまでを拾う（半径までだと、隣の塊にはみ出した所が塊の境で直線に切れる）。
    this.scorches = world.scorches.filter((s) => scorchTouches(s, X0, Y0, X1, Y1));
    this.burnt = burntTowns(world).filter((s) => hit({ x: s.x, y: s.y, r: s.r * BURNT_OUT }));
    this.frozen = world.riverMode === 'frozen'; this.flood = world.riverMode === 'flood'; this.icing = world.riverMode === 'icing';
    this.lowWalk = world.riverMode === 'low' ? SHOAL_WALK - SHOAL_LOW : 0;
    this.wedge = world.water.edge;
    this.lo = { ox: 0, oy: 0, k: 0, soil: 0, pi: NaN, pj: NaN, c: 0, s: 0, period: 1, si: NaN, sj: NaN, base: 0, vert: false, rk: NaN, len: 1, shift: 0, balk: new RowNoise(seed + 143), bend: new RowNoise(seed + 153) };
    this.nCol = new BandNoise(seed + 5, 23, X0, CHUNK); this.nBig = new BandNoise(seed + 9, 140, X0, CHUNK); this.nSpot = new BandNoise(seed + 7, 6, X0, CHUNK);
    this.nHeap = new RowNoise(seed + 141); this.nPud = new RowNoise(seed + 31); this.nCrack = new RowNoise(seed + 51); this.nCrackUp = new RowNoise(seed + 51);
    this.nGap = new RowNoise(seed + 198); this.nBand = new RowNoise(seed + 197); this.nFringe = new RowNoise(seed + 199); this.nRot = new RowNoise(seed + 201);
    this.nClump = new RowNoise(seed + 202); this.nBlCrack = new RowNoise(seed + 93);
    this.nBlight = blightNoises(seed); this.nSafe = safeNoises(seed);
    this.micro = new MicroShape(seed, X0); this.ash = new AshDrift(seed, X0);
    this.ground = world.ground; this.biome = world.terrain.biome;
    this.cliffs = cliffsNear(world.props, X0, Y0, X1, Y1);
    this.cliffMap = world.cliffs;
    this.snow = snow.step / SNOW_STEPS;
    this.warm = this.snow > 0 ? snow.warm.filter((w) => hit(w)) : [];
    this.shade = this.snow > 0 ? snow.shade.filter((s) => shadeTouches(s, X0, Y0, X1, Y1)) : [];
    this.nDrift = new RowNoise(seed + DRIFT_SEED); this.nDriftFine = new RowNoise(seed + DRIFT_FINE_SEED);
  }

  /** 塊の py 行目を焼く。上の行から順に（0 から）呼ぶ（奇数の行は、上の行で引いた境目のぎざぎざを使う）。 */
  row(py: number): void {
    const { world, seed, cx, cy, X0, Y0, d, ctx, blights, safe, scorches, frozen, flood, wedge, shoreTmp, lo, ground, biome, jit, rowBlights, rowSafe, rowScorches } = this;
    const { nCol, nBig, nSpot, nHeap, nPud, nCrack, nCrackUp, nGap, nBand, nFringe, nRot, nClump, nBlCrack, nBlight, nSafe, micro, ash } = this;
    let low = this.low, sheen = this.sheen, flow = this.flow;
    const y = cy * CHUNK + py;
    rowBlights.length = rowSafe.length = rowScorches.length = 0;
    for (const bl of blights) if (!(Math.abs(y - bl.y) > bl.reach)) rowBlights.push(bl);
    for (const z of safe) if (Math.abs(y - z.y) < z.r + SAFE_OUT_ + 30) rowSafe.push(z);
    for (const sc of scorches) if (!(Math.abs(y - sc.y) > sc.r * SCORCH_REACH_)) rowScorches.push(sc);
    const rowCliffs = this.rowCliffs, rgb = this.rgb;
    rowCliffs.length = 0;
    for (const c of this.cliffs) if (Math.abs(y - c.y) < CLIFF_REACH_) rowCliffs.push(c);
    const snow = this.snow, rowWarm = this.rowWarm, nDrift = this.nDrift, nDriftFine = this.nDriftFine;
    rowWarm.length = 0;
    for (const w of this.warm) if (Math.abs(y - w.y) < w.r) rowWarm.push(w);
    const rowShade = this.rowShade;
    rowShade.length = 0;
    for (const s of this.shade) { const iy = Math.floor(y - s.y) - s.m.y0; if (iy >= 0 && iy < s.m.h) rowShade.push(s); }
    const marked = rowBlights.length > 0 || rowScorches.length > 0; // この行に穢れか焦げ跡がかかるか
    const colRow = nCol.row(y), bigRow = nBig.row(y), spotRow = nSpot.row(y);
    const holy = this.world.holy;
    micro.row(y);
    if (!(py & 1))
      for (let px = 0; px < CHUNK; px += 2) {
        const x = cx * CHUNK + px;
        jit[px] = (hash2(x >> 1, y >> 1, seed + 1) - 0.5) * 9;
        jit[px + 1] = (hash2(x >> 1, y >> 1, seed + 2) - 0.5) * 9;
      }
    for (let px = 0; px < CHUNK; px++) {
      const x = cx * CHUNK + px;
      // 境目をぎざぎざにする。
      const h = hash2(x, y, seed);
      const jo = px & ~1;
      const jx = x + jit[jo];
      const jy = y + jit[jo + 1];
      const gx = Math.min(GRID_W - 1, Math.max(0, Math.floor(jx / CELL)));
      const gy = Math.min(GRID_H - 1, Math.max(0, Math.floor(jy / CELL)));
      // 灰の荒野の跡（焼けた館や荒野の廃村）は、荒れた土ではなく荒野の灰の地面で描く（焼けた跡なので）。
      const g0 = ground[gx + gy * GRID_W];
      const g = g0 === G_RUIN && biome[gx + gy * GRID_W] === B_ASH ? G_WASTE : g0;
      const pal = PAL_RGB[g], pn = pal.length / 3;
      // 色の濃淡は小さな斑（数ドット）で。大きなうねりは弱く残すだけ（画面いっぱいの模様に見えないように）。
      // 色は土地の色のどれか一つにし、色の間は点ごとにくじの閾値で混ぜる（規則正しい網点だと、坂の板の並びとぶつかって格子の縞が出た）。色の間をなめらかに混ぜると、ドットの絵の上に
      // 柔らかい斑が浮いて作った絵のように見え、色の段でくっきり切ると迷彩の斑に見えた。明るさの斑も数段に分けて網点で混ぜる。
      const th = hash2(x, y, seed + 71);
      const cn = colRow[px], ci = cn * (pn - 1), c0 = Math.floor(ci), ct = ci - c0;
      const o0 = (ct > th ? Math.min(pn - 1, c0 + 1) : c0) * 3;
      let r = pal[o0], gg = pal[o0 + 1], b = pal[o0 + 2];
      const ms = (0.95 + bigRow[px] * 0.08) * (0.94 + spotRow[px] * 0.12);
      const m = Math.floor(ms / SHADE_STEP + hash2(x, y, seed + 73)) * SHADE_STEP * (0.98 + h * 0.04);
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
      // 耕された畑：都から外へ伸びる畝（短冊の向き）。畝の背に作物の緑が並び、溝は暗い土。
      if (g === G_TILLED) {
        // 畝の向きは、都から外へ向かう向きを角度の区切りごとに一つにする（一枚の畑の中で畝がまっすぐ並ぶ）。
        const a = Math.round(Math.atan2(y - holy.y, x - holy.x) / TILL_STEP) * TILL_STEP;
        const across = -x * Math.sin(a) + y * Math.cos(a), row = ((across % 4) + 4) % 4;
        // 作物の色は畑のまとまりごとに、若い緑と実った麦の黄で分ける（一様にしない）。
        const ripe = valueNoise(x / 150, y / 150, seed + 179) > 0.55;
        const cr = ripe ? 138 : 92, cg = ripe ? 118 : 116, cb = ripe ? 62 : 56;
        if (row < 1.8) { r = r * 0.3 + cr * 0.7; gg = gg * 0.3 + cg * 0.7; b = b * 0.3 + cb * 0.7; if (hash2(x, y, seed + 177) < 0.3) { r *= 1.1; gg *= 1.1; } }
        else if (row >= 3) { r *= 0.74; gg *= 0.74; b *= 0.74; }
      }
      // 石畳：互い違いに並べた切石と、暗い目地。踏まれて角の丸い石ごとに濃淡が違い、目地には苔と土が溜まる。
      if (g === G_PAVE) {
        const row = Math.floor(y / 4), off = (row * 7) % 6, u = x + off, col = Math.floor(u / 6);
        const ju = u - col * 6, jv = y - row * 4;
        const k = 0.86 + hash2(col, row, seed + 301) * 0.26;
        if (jv === 0 || ju === 0) {
          const moss = valueNoise(x / 11, y / 11, seed + 303) > 0.62;
          r *= 0.64; gg *= moss ? 0.74 : 0.64; b *= moss ? 0.58 : 0.62;
        } else {
          const edge = jv === 1 || ju === 1 ? 1.06 : jv === 3 || ju === 5 ? 0.92 : 1;
          r *= k * edge; gg *= k * edge; b *= k * edge;
        }
      }
      // 白い敷石：大きな四角の切石を半枚ずつずらして敷く。目地は細く浅い。ところどころ割れて、割れ目と目地に苔と土。
      if (g === G_HOLY) {
        const row = Math.floor(y / 8), off = (row % 2) * 5, u = x + off, col = Math.floor(u / 10);
        const ju = u - col * 10, jv = y - row * 8;
        const k = 0.9 + hash2(col, row, seed + 305) * 0.16;
        const crack = hash2(col, row, seed + 307) < 0.12 && Math.abs(ju - 2 - jv * (hash2(col, row, seed + 309) < 0.5 ? 1 : 0.6)) < 0.6;
        if (jv === 0 || ju === 0 || crack) {
          const moss = valueNoise(x / 13, y / 13, seed + 311) > 0.6;
          r *= 0.74; gg *= moss ? 0.82 : 0.74; b *= moss ? 0.66 : 0.72;
        } else {
          const edge = jv === 1 || ju === 1 ? 1.04 : jv === 7 || ju === 9 ? 0.95 : 1;
          r *= k * edge; gg *= k * edge; b *= k * edge;
        }
      }
      // 形のある細かい模様：草の房と小石（明るい上の縁と、下に落ちる影）。
      const f = micro.at(g, px, y);
      if (f !== 1) { r *= f; gg *= f; b *= f; if (f > 1 && TUFT_GROUND[g]) { gg += 4; b -= 3; } }
      // 火で落ちた廃村の荒れた土：煤の固まりと、その間の灰（焦げ跡と違って草は戻らない。浄めて緑が戻れば荒れた土ではなくなる）。
      if (g === G_RUIN && this.burnt.length) for (const bt of this.burnt) {
        const dx = x - bt.x, dy = y - bt.y, R = bt.r * BURNT_OUT;
        if (dx * dx + dy * dy > R * R) continue;
        const n = valueNoise(x / 16, y / 16, seed + 311);
        if (n > 0.4) { const k = Math.min(0.7, (n - 0.4) * 3.5); r = r * (1 - k) + 34 * k; gg = gg * (1 - k) + 30 * k; b = b * (1 - k) + 27 * k; }
        else if (n < 0.22 && h > 0.6) { r = r * 0.6 + 43; gg = gg * 0.6 + 42; b = b * 0.6 + 40; }
        break;
      }
      // 水と岸（設計書 §48）：深さの色、曲がりの内の砂州・礫州と外の削れた岸、早瀬の泡、浅瀬の石。橋の下も水（橋は模型で描く）。
      const wk = Math.min(GRID_W - 1, (x / CELL) | 0) + Math.min(GRID_H - 1, (y / CELL) | 0) * GRID_W;
      const inWater = g === G_WATER || g === G_FORD || g === G_BRIDGE;
      if (inWater || wedge[wk] < SHORE) {
        const sh = shoreAt(world, x, y, shoreTmp);
        // 増水の間は浅瀬も深く濁る（歩いて入れない）。
        if (flood) { sh.walk = 0; sh.flood = true; }
        else if (this.lowWalk) sh.walk += this.lowWalk;
        if (inWater) {
          // 冬の初めは岸から氷の深さまでが氷。氷の縁（流れに接する所）は白く欠ける。
          let ice = frozen, rim = false;
          if (this.icing) {
            if (wk !== this.iceK) { this.iceK = wk; this.iceD = world.iceDepth(wk); }
            const dd = this.iceD + sh.e;
            ice = dd > 0; rim = ice && dd < 1.6 + valueNoise(x / 5, y / 5, seed + 227) * 1.2;
          }
          // 夏は浅い所が干上がって州になる（州は流れも照り返しもない）。
          const bar = this.lowWalk > 0 && g === G_WATER && dryBarColor(sh, sh.walk - this.lowWalk, x, y, h, seed);
          if (!bar) {
            if (ice) iceColor(sh, x, y, h, seed);
            else waterColor(sh, g === G_FORD && !flood, x, y, h, seed);
          }
          if (rim) { OUT[0] = 176 + h * 10; OUT[1] = 186 + h * 10; OUT[2] = 192 + h * 8; }
          r = OUT[0]; gg = OUT[1]; b = OUT[2];
          // 橋の下は橋の影なので照り返さない。
          if (g !== G_BRIDGE && !bar && !((px | py) & 1)) {
            const k = moonSheen(sh, x, y, ice, seed);
            if (k > 0.02) {
              sheen ??= ctx.createImageData(CHUNK / 2, CHUNK / 2);
              const j = ((px >> 1) + (py >> 1) * (CHUNK / 2)) * 4;
              sheen.data[j] = SHEEN[0] * k; sheen.data[j + 1] = SHEEN[1] * k; sheen.data[j + 2] = SHEEN[2] * k; sheen.data[j + 3] = 255;
            }
          }
          // 流れ：凍った水と橋の下（持ち上げて描く床が水の上に重なる所も）は動かさない。
          if (!ice && !bar && !(px % FLOW_STEP) && !(py % FLOW_STEP) && g !== G_BRIDGE && ground[wk - FLOW_DECK] !== G_BRIDGE && ground[wk + FLOW_DECK] !== G_BRIDGE) {
            flow ??= ctx.createImageData(CHUNK / FLOW_STEP, CHUNK / FLOW_STEP);
            const j = (px / FLOW_STEP + (py / FLOW_STEP) * (CHUNK / FLOW_STEP)) * 4;
            flowTexel(sh, flow.data, j);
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
        const heap = nHeap.at(x / 34, y / 34);
        const k = heap > 0.6 ? 2.6 : heap > 0.45 ? 1 : 0.25;
        if (h > 1 - 0.025 * k) { r += 30; gg += 28; b += 24; } // 石と漆喰の欠片
        else if (h < 0.015 * k) { r *= 0.55; gg *= 0.55; b *= 0.56; } // 焦げた木の欠片
      }
      if (g === G_SWAMP) {
        // 水たまりと、泥の濃淡。
        const pud = nPud.at(x / 22, y / 22);
        // 水たまりは川の水（青い）と見分けがつくよう、濁った緑がかった泥水の色にする。光る粒は散らさない。
        if (pud > 0.7) { const t = Math.min(1, (pud - 0.7) * 8) * 0.85; r = r * (1 - t) + 40 * t; gg = gg * (1 - t) + 48 * t; b = b * (1 - t) + 36 * t; }
      }
      if (g === G_WASTE) {
        // 風で寄った灰の吹きだまり（短い明るい筋と、その下の影）と、ところどころの燠火の赤。
        const a = ash.at(x, y);
        if (a > 0) { r += 20; gg += 18; b += 16; } else if (a < 0) { r *= 0.8; gg *= 0.8; b *= 0.8; }
        if (h > 0.996) { r = 120; gg = 50; b = 26; }
      }
      if (g === G_ROCK) {
        // 岩の細かい割れ目。割れ目のすぐ上（奥）の縁は明るく、割れ目に段があるように見せる。
        if (crack(nCrack, x, y)) { r *= 0.66; gg *= 0.66; b *= 0.7; }
        else if (crack(nCrackUp, x, y + 1)) { r *= 1.12; gg *= 1.12; b *= 1.1; }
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
      // 穢れた土には雪を積もらせない（危ない所が雪の下に隠れないように）。焦げ跡は、焦げの残るうちは積もらず、草が戻るにつれて
      // 雪がかぶる（scorchMelt。焦げが消えたのに、丸く雪のない所だけが残らないように）。
      let bare = false, scorchMelt = 0;
      if (marked && !wet && g !== G_BRIDGE) {
        // 枯れかけた草の黄ばみは、重なった穢れのうちいちばん強いものを、穢れた土にならなかった時だけ最後にまぜる。
        let dryQ = 0, soiled = false;
        for (const bl of rowBlights) {
          if (Math.abs(x - bl.x) > bl.reach) continue;
          if (sd !== sd) {
            sd = Infinity;
            for (const z of rowSafe) {
              if (Math.abs(x - z.x) < z.r + SAFE_OUT_ + 30) sd = Math.min(sd, safeDepth_(x, y, z, seed, nSafe));
            }
          }
          if (sd < 0) break; // 穢れの入らない所の内：穢れた土も草の帯も描かない。
          // 縁からの深さ（正なら内）。穢れた土に切り替わりきる所より内と、草の帯より外では、細かいノイズを振らずに済ませる。
          // 穢れの入らない所の縁でも、穢れの縁と同じく点の粗さで切り替える（その縁の外の帯は、穢れの入らない所に出るので描かない）。
          const own = blightDepth_(x, y, bl, seed, -BAND_MAX, FRINGE, nBlight);
          const depth = own > 0 ? Math.min(own, sd) : own;
          if (depth <= -BAND_MAX) continue;
          // 枯れかけた草の帯：穢れが草を枯らしながら広がっている。黒い地面のすぐ外の草地が黄ばみ、外へ行くほど元の草の色に戻る。
          // 帯の幅は場所ごとに揺れ、ところどころ途切れる。草の生える地面だけ（灰・岩・道・瓦礫の地面には出さない）。
          // 縁の内に残った枯れかけた草の島は、すっかり黄ばんでいる。
          if (TUFT_GROUND[g] && depth < FRINGE) {
            let q: number;
            if (depth >= 0) q = 1;
            else {
              const gap = nGap.at(x / 46, y / 46);
              const w = (12 + nBand.at(x / 70, y / 70) * (BAND_MAX - 12)) * Math.min(1, Math.max(0, (gap - 0.16) / 0.14));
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
          if (depth < FRINGE && nFringe.at(x / 4, y / 4) * 0.75 + h * 0.25 >= p) continue;
          const si = cn * (BL_PAL.length - 1), s0 = Math.floor(si), st = si - s0;
          const or = r, og = gg, ob = b; // 元の地面の色（名残に使う）
          const sa = BL_PAL[s0], sb = BL_PAL[Math.min(BL_PAL.length - 1, s0 + 1)];
          // 腐って湿ったように黒ずんだ所と、乾いて白っぽくなった所のむら（土が一様に塗られて見えないように）。
          const rot = nRot.at(x / 13, y / 13);
          const sm = m * (rot < 0.32 ? 0.78 : rot > 0.7 ? 1.12 : 1);
          r = (sa[0] + (sb[0] - sa[0]) * st) * sm; gg = (sa[1] + (sb[1] - sa[1]) * st) * sm; b = (sa[2] + (sb[2] - sa[2]) * st) * sm;
          // 元の地面の名残：踏み固められた道と広場、墓の区画は、穢れた土の中でも少し明るく形が残る。廃村の瓦礫の欠片も残る。
          const rem = REMNANT[g];
          if (rem) { r = r * (1 - rem) + or * rem; gg = gg * (1 - rem) + og * rem; b = b * (1 - rem) + ob * rem; }
          if (g === G_RUIN) {
            const heap = nHeap.at(x / 34, y / 34);
            const hk = heap > 0.6 ? 2.6 : heap > 0.45 ? 1 : 0.25;
            if (h > 1 - 0.025 * hk) { r += 22; gg += 20; b += 18; } // 石と漆喰の欠片
            else if (h < 0.015 * hk) { r *= 0.6; gg *= 0.6; b *= 0.6; } // 焦げた木の欠片
          }
          if (TUFT_GROUND[g]) {
            // 草の房は、ほとんど朽ちて土だけになる。残るのは、穢れが届いたばかりの縁の近くに多く、奥ほど少ない（§15：原因から結果）。
            // 残り方は大きなむらで固まりにし、一様には散らさない。残るかは房を置くマスごとに決める（房の形が途中で切れないように）。
            // 深さは奥では細かいノイズを振らないおおよその値だが、残る割合を決めるだけなので足りる。
            if (f !== 1) {
              const ci = Math.floor(x / 6), cj = Math.floor(y / 6);
              const clump = nClump.at(ci / 8, cj / 8);
              const keep = (0.06 + 0.55 * Math.max(0, 1 - depth / 70)) * (clump > 0.55 ? 1.5 : clump > 0.4 ? 0.6 : 0.1);
              if (hash2(ci, cj, seed + 203) < keep) {
                if (f > 1) { r = WITHER[0] * (f - 0.2); gg = WITHER[1] * (f - 0.2); b = WITHER[2] * (f - 0.2); }
                else { r *= f; gg *= f; b *= f; }
              }
            }
          } else if (f !== 1) { r *= f; gg *= f; b *= f; }
          if (crack(nBlCrack, x, y)) { r = r * 0.5 + 62 * 0.5; gg = gg * 0.5 + 34 * 0.5; b = b * 0.5 + 58 * 0.5; }
          soiled = bare = true;
          break;
        }
        if (!soiled && dryQ > 0) {
          const k = DRY_K * Math.min(1, dryQ) ** 2;
          r = r * (1 - k) + DRY[0] * k; gg = gg * (1 - k) + DRY[1] * k; b = b * (1 - k) + DRY[2] * k;
        }
        for (const sc of rowScorches) {
          const dx = x - sc.x, dy = y - sc.y;
          if (Math.abs(dx) > sc.r * SCORCH_REACH_) continue;
          const dd = Math.sqrt(dx * dx + dy * dy);
          const edge = scorchEdge_(x, y, sc, seed);
          if (dd >= edge) continue;
          const grown = Math.min(1, sc.age / REGROW_DAYS);
          scorchMelt = Math.max(scorchMelt, scorchMelt_(sc));
          if (!sc.regrow) {
            // 焦げた地面：日がたつほど薄れ、草の芽が増える。
            const k = 0.85 * (1 - grown) * Math.min(1, (edge - dd) / 6 + 0.3);
            r = r * (1 - k) + 30 * k; gg = gg * (1 - k) + 26 * k; b = b * (1 - k) + 22 * k;
          }
          if (h > 1 - grown * (sc.regrow ? 0.55 : 0.3)) { r = 70 + h * 18; gg = 86 + h * 18; b = 50 + h * 8; }
        }
      }
      // 火で落ちた廃村の煤の濃い所には、浄められるまで熾火の粒が残る（§51。燻るのは穢れのせい）。穢れた土の上にも見えるよう、穢れの後に描く。
      // 浄めると穢れが消えて地面が焼き直され、粒も消える。
      if (g === G_RUIN && h < 0.03 && this.burnt.length) for (const bt of this.burnt) {
        if (bt.purified) continue;
        const dx = x - bt.x, dy = y - bt.y, R = bt.r * BURNT_OUT;
        if (dx * dx + dy * dy > R * R) continue;
        if (valueNoise(x / 16, y / 16, seed + 311) > EMBER_SOOT) { const e = h < 0.01 ? 1 : 0.7; r = 150 * e; gg = 58 * e; b = 26 * e; }
        break;
      }
      if (rowCliffs.length) {
        let near = false;
        for (let ci = 0; ci < rowCliffs.length; ci++) if (Math.abs(x - rowCliffs[ci].x) < CLIFF_REACH_) { near = true; break; }
        const cm = this.cliffMap;
        if (near && cm.at(x, y, CLIFF_VMAX_, true)) {
          if (!wet) { rgb[0] = r; rgb[1] = gg; rgb[2] = b; paintCliff(cm, x, y, seed, rgb); r = rgb[0]; gg = rgb[1]; b = rgb[2]; }
          const sh = cliffShade(cm, x, y, seed);
          if (sh > 0) (this.shadeImg ??= ctx.createImageData(CHUNK, CHUNK)).data[(px + py * CHUNK) * 4 + 3] = sh * 255;
        }
      }
      // 冬：雪のある所は雪の色、ない所は色の抜けた枯れた地面。水と氷は水の色のまま（凍った川が雪原に紛れないように）。
      if (snow > 0 && !inWater) {
        let warmK = 0;
        for (const w of rowWarm) {
          const dx = x - w.x, dy = y - w.y;
          if (Math.abs(dx) < w.r) { const dd = Math.sqrt(dx * dx + dy * dy); if (dd < w.r) warmK = Math.max(warmK, 1 - dd / w.r); }
        }
        const drift = nDrift.at(x / DRIFT_X, y / DRIFT_Y) * 0.75 + nDriftFine.at(x / DRIFT_FINE, y / DRIFT_FINE) * 0.25;
        let shadeK = 0;
        for (const s of rowShade) {
          const sm = s.m, ix = Math.floor(x - s.x) - sm.x0;
          if (ix >= 0 && ix < sm.w) { const v = sm.k[ix + (Math.floor(y - s.y) - sm.y0) * sm.w]; if (v > shadeK) shadeK = v; }
        }
        const depth = bare ? 0 : snowDepth(g, snow, drift, warmK, shadeK / 255) * (1 - scorchMelt);
        // 薄い所は、雪の点と地面の点がまだらに混ざる（くっきりした点のまま。ぼかして灰色にしない）。草の房は薄い雪から顔を出す。
        const lay = depth >= 1 || (depth > 0 && hash2(x, y, seed + SNOW_DOT_SEED_) < depth * 1.25);
        if (lay && !(f > 1 && TUFT_GROUND[g] && depth < 0.7)) {
          // 深い所ほど明るく、吹き溜まりの低い所は青い陰。地面と同じ斑のむらを残して、平らな白い板に見えないようにする。
          const t = Math.min(1, 0.3 + depth * 0.5 + (drift - 0.5) * 0.6) * m;
          r = (SNOW_SHADE[0] + (SNOW_LIT[0] - SNOW_SHADE[0]) * t); gg = (SNOW_SHADE[1] + (SNOW_LIT[1] - SNOW_SHADE[1]) * t); b = (SNOW_SHADE[2] + (SNOW_LIT[2] - SNOW_SHADE[2]) * t);
          // 小石と房の根元の影は、薄い雪の上にだけ淡く残る。
          if (f < 1 && depth < 0.9) { r *= 0.9; gg *= 0.91; b *= 0.93; }
        } else {
          const l = r * 0.3 + gg * 0.59 + b * 0.11;
          r = (r + (l * 1.03 - r) * WINTER_DULL) * WINTER_DARK; gg = (gg + (l * 0.99 - gg) * WINTER_DULL) * WINTER_DARK; b = (b + (l * 0.95 - b) * WINTER_DULL) * WINTER_DARK;
        }
      }
      const i = (px + py * CHUNK) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
    this.low = low; this.sheen = sheen; this.flow = flow;
  }
}

let groundIds = 0;

export class Ground {
  readonly cols = Math.ceil(WORLD_W / CHUNK);
  readonly rows = Math.ceil(WORLD_H / CHUNK);
  private chunks = new Map<number, Chunk>();
  /** 何フレームかに分けて焼いている塊（先の塊か、焼き直しを待つ塊）。 */
  private job: Bake | null = null;
  private frame = 0;
  /** 焼くべき塊が多くなってから、まだなくなっていない（BAKE_HURRY_MS）。 */
  private hurry = false;
  /** これまでに焼いた塊の数（テスト用）。 */
  baked = 0;
  /** 世界ごとの地面の番号（世界を入れ替えると、焼いた数が同じでも別の地面）。 */
  private readonly id = ++groundIds;
  /**
   * view にかかる塊の地面の印。同じなら、view の中を写した絵は同じ（画面の位置で覚えた絵を使い回す時に比べる）。
   * 写す絵は view にかかる塊（と網の高さ）だけで決まるので、view の外の塊を焼いても変わらない（歩くと先の塊を焼き続けるので、
   * 焼いた数で比べると、止まった画面でも写し直していた）。
   */
  viewStamp(view: { x0: number; y0: number; x1: number; y1: number }): string {
    // 地面の WebGL を失うと、持ち上げずに平らに写すので、絵が変わる。
    let key = `${this.id}:${this.gl ? 'lift' : 'flat'}:${this.netGen}`;
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const e = this.chunks.get(cx + cy * this.cols);
        if (e) key += `:${cx},${cy},${e.gen},${e.side ?? 0}`;
      }
    return key;
  }
  /** 地面の絵（layer 'c'）を写した、場面の大きさの絵と、その時の見る所と塊（同じなら WebGL で描き直さずに写す）。 */
  private still: { cv: HTMLCanvasElement | null; key: string; held: boolean } = { cv: null, key: '', held: false };
  /** 塊を焼くたびに増やす番号（WebGL に渡した絵と網を作り直す）。 */
  private gens = 0;
  /** 地面の見た目の高さ（崖の高い側が持ち上がる）。 */
  readonly lift: LiftField;
  /** 持ち上げた網に貼って描く WebGL（使えなければ null、まだ作っていなければ undefined）。 */
  private gl: GroundGL | null | undefined;
  /**
   * 小さな絵（水面の照り返し・流れの絵）を描く WebGL（作れなければ gl で描く）。写す時はブラウザが WebGL の canvas 全体を読み返すので、
   * 場面の大きさの canvas で描くと、小さな絵でも場面の大きさの分だけ重い（GPU のない環境では一回ごとに十数 ms）。
   */
  private glSmall: GroundGL | null | undefined;
  /** このフレームに描く塊（WebGL に渡す）。 */
  private glList: (GlChunk & { e: Chunk })[] = [];
  /** 描き直す範囲を受け取った回数（その範囲の網を作り直させるので、覚えた絵はもう使えない。drawStill の鍵）。 */
  private netGen = 0;
  /** 地面の見た目の高さが変わった回数（崖を片付けた・土台を据え直した）。高さから決めた物の覚えを捨てる合図。 */
  get liftGen(): number {
    return this.netGen;
  }
  /** いま焼く雪（setSnow で変える）。 */
  private snow: GroundSnow = { step: 0, warm: [], shade: [] };
  /**
   * 雪の段が替わった後の、前の段の絵から新しい段の絵への替わり目（なければ null）。from は前の絵の段、old はその雪。
   * fade は溶かし始めた時刻（見えている塊の新しい絵が揃うまでは NaN で、前の絵を描いておく）。
   */
  private swap: { from: number; old: GroundSnow; fade: number } | null = null;
  /** 替わり目を終えて新しい絵を描き始めた回数（塊の番号は変えずに絵を入れ替えるので、覚えた地面の絵の鍵に入れる）。 */
  private swaps = 0;
  /** 替わり目に、物に重ねる新しい段の絵の濃さ（draw で決める）。 */
  private fadeA = 0;
  /** 替わり目に、見えている塊の新しい絵が揃った時刻（物の絵を待ち始めた時刻。NaN はまだ）。 */
  private readyAt = NaN;

  constructor(private world: World) {
    this.lift = new LiftField(world.cliffs, WORLD_W__, WORLD_H__);
  }

  /** 地面を高さに持ち上げて描けるか（WebGL2 が使えるか）。使えなければ地面は平らに描く。 */
  get lifted(): boolean {
    if (this.gl === undefined) this.gl = GroundGL.create(this.lift);
    // 文脈を失ったら、この地面はそれからずっと平らに 2D で描く。
    if (this.gl?.lost) {
      this.gl = null;
      // 平らに描く間は小さな絵も 2D で描くので、その WebGL も手放す。
      this.glSmall?.dispose();
      this.glSmall = null;
    }
    return !!this.gl;
  }

  /** WebGL の文脈を手放す（この地面をもう描かない時）。 */
  dispose(): void {
    this.gl?.dispose();
    this.gl = null;
    this.glSmall?.dispose();
    this.glSmall = null;
  }

  /** 見える範囲の焼いてある塊を、layer の絵で並べる（焼いていない塊は飛ばす）。 */
  private glChunks(view: { x0: number; y0: number; x1: number; y1: number }, pick: (e: Chunk) => HTMLCanvasElement | null): (GlChunk & { e: Chunk })[] {
    const out = this.glList;
    out.length = 0;
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const e = this.chunks.get(cx + cy * this.cols);
        if (e) out.push({ cx, cy, gen: e.gen, img: pick(e), e });
      }
    return out;
  }

  /** layer を描く WebGL。 */
  private glFor(layer: string): GroundGL {
    if (layer !== 's' && layer !== 'f') return this.gl!;
    if (this.glSmall === undefined) this.glSmall = GroundGL.create(this.lift);
    if (this.glSmall?.lost) this.glSmall = null;
    return this.glSmall ?? this.gl!;
  }

  /** 持ち上げた網に貼って、ctx の大きさいっぱいに写す。m はワールド→ctx の画素の行列。 */
  /** box（x0, y0, x1, y1）を渡すと、その中だけを写す（外は描いた物がないと分かっている時）。 */
  /** alpha を渡すと、写した絵をその濃さで重ねる。 */
  /** withZ なら、地面の点の高さの印も描いておく（drawLift が写す）。 */
  private glDraw(ctx: CanvasRenderingContext2D, layer: string, chunks: readonly GlChunk[], m: readonly number[], box?: number[], alpha = 1, withZ = false): boolean {
    const gl = this.glFor(layer), W = ctx.canvas.width, H = ctx.canvas.height;
    if (!chunks.some((c) => c.img)) return false;
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if (box) {
      x0 = Math.max(0, Math.floor(box[0])); y0 = Math.max(0, Math.floor(box[1]));
      x1 = Math.min(W, Math.ceil(box[2])); y1 = Math.min(H, Math.ceil(box[3]));
      if (x1 <= x0 || y1 <= y0) return true;
    }
    gl.render(layer, chunks, m, Math.hypot(m[0], m[2]), W, H, box && [x0, y0, x1, y1], withZ);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(gl.canvas, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
    return true;
  }

  /**
   * 地面の絵（layer 'c'）を写す。見る所・大きさ・塊（焼き直した番号）が前のフレームと同じなら、覚えた絵を写すだけにする。
   * 動いている間は覚えない（覚える写しの分だけ重くなる）。二フレーム続けて同じだった時に、一度だけ覚える。
   */
  private drawStill(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): void {
    const chunks = this.glChunks(view, (e) => e.c), W = ctx.canvas.width, H = ctx.canvas.height, st = this.still;
    // 網の高さは塊を焼き直す前に変わる（takeDirty）ので、その数も鍵に入れる（入れないと、止まった画面では古い高さの覚えた絵を写し続ける）。
    // 高さの印を描くかも入れる（覚えた時に描いていなければ、覚えた高さの印はない）。
    let key = `${W}x${H}:${this.netGen}:${this.swaps}:${this.wantLift}:${m.join(',')}`;
    for (const c of chunks) if (c.img) key += `:${c.cx},${c.cy},${c.gen}`;
    const same = key === st.key;
    st.key = key;
    if (same && st.held) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(st.cv!, 0, 0);
      ctx.restore();
      return;
    }
    st.held = false;
    if (!same) { if (this.glDraw(ctx, 'c', chunks, m, undefined, 1, this.wantLift)) this.copyLift(); return; }
    // 二フレーム目：WebGL の絵（ほかの層の描き込みで消えている）を描き直し、覚えてから写す。
    const cv = (st.cv ??= document.createElement('canvas'));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const sc = cv.getContext('2d')!;
    sc.clearRect(0, 0, W, H);
    if (!this.glDraw(sc, 'c', chunks, m, undefined, 1, this.wantLift)) { if (this.glDraw(ctx, 'c', chunks, m, undefined, 1, this.wantLift)) this.copyLift(); return; }
    this.copyLift();
    st.held = true;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cv, 0, 0);
    ctx.restore();
  }

  /** 地面の絵と一緒に、地面の点の高さの印を描くか（仕上げが網点をかける時だけ。呼ぶ側が draw の前に決める）。 */
  wantLift = false;
  /** このフレームに地面の絵と一緒に描いた、地面の点の高さの印（場面の大きさ）。止まった画面では、覚えた地面の絵と一緒に覚えておく。 */
  private liftCv: HTMLCanvasElement | null = null;
  /** liftCv がこのフレームに描いたものか（止まった画面で覚えた絵を写すフレームは描かないので、前のを使う）。 */
  private liftFresh = false;

  /** 地面の絵と一緒に描いた高さの印を、WebGL から liftCv へ写す（後でほかの層を描くと消えるので、地面の絵を描いたすぐ後に）。 */
  private copyLift(): void {
    const a = this.gl!.copyZ();
    if (!a) return;
    const cv = (this.liftCv ??= document.createElement('canvas'));
    if (cv.width !== a[0] || cv.height !== a[1]) { cv.width = a[0]; cv.height = a[1]; }
    const c = cv.getContext('2d')!;
    c.clearRect(0, 0, a[0], a[1]);
    c.drawImage(this.gl!.canvas, 0, 0, a[0], a[1], 0, 0, a[0], a[1]);
    this.liftFresh = true;
  }

  /**
   * 面の向きの絵（ctx。場面の k 倍の細かさ）の地面の画素に、そこに描いた地面の点の高さの印（groundgl.ts の ZCODE_R）を描く。
   * 仕上げは、それで網点を地面の点に張り付ける（高さを知らずに真ん中の高さの平らな地面とみなすと、台や坂の上で網点の升が地面の点からずれ、
   * 坂を上り下りする間は網点が地面の上を滑る）。地面を持ち上げて描かない時は何もしない。
   */
  drawLift(ctx: CanvasRenderingContext2D, k: number): void {
    const cv = this.liftCv;
    if (!this.wantLift || !this.gl || !cv || (!this.liftFresh && !this.still.held)) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, cv.width * k, cv.height * k);
    ctx.restore();
  }

  /**
   * 地面の雪を決める。深さの段が変わったら、どの塊も焼き直しを待つ。段は一日に一度しか変わらないので、焼き直しは夜明けごとに一度で済む。
   * 段の替わり目は、焼いた塊から順に替えると塊の境目がまっすぐな線で見えるので、見えている塊の新しい絵が揃うまで前の絵を描き、
   * 揃ったら画面全体を同時に溶かして替える（SNOW_FADE_MS）。
   * instant（時が流れる間）は、段が見えている塊を焼き直すより速く替わるので、替わり目を待たず、焼けた塊から替える。
   */
  setSnow(step: number, warm: readonly Warm[], shade: readonly Shade[] = [], instant = false): void {
    const was = this.snow;
    if (was.step === step && (step === 0 || (sameWarm(was.warm, warm) && sameShade(was.shade, shade)))) return;
    this.snow = { step, warm: warm.slice(), shade: shade.slice() };
    if (was.step !== step) {
      // 溶かしている途中でまた替わったら、溶かしている先の絵まで替え終えてから、次の段を待つ。
      // 新しい絵が揃うのを待つ間なら、前の絵のまま待ち続ける（焼いた新しい絵は古くなったので、焼き直して置き換える）。
      // 溶かしている途中で終えた時、新しい絵のなかった塊は、二つ前の段の絵のまま残るので、前の段（いま溶かしていた先）の雪で焼き直す。
      let behind: Chunk[] = [];
      if (this.swap && (instant || this.swap.fade === this.swap.fade)) {
        if (!instant) behind = [...this.chunks.values()].filter((e) => !e.n);
        this.endSwap(this.swap.fade === this.swap.fade);
      }
      if (this.chunks.size && !instant) this.swap ??= { from: was.step, old: was, fade: NaN };
      for (const e of this.chunks.values()) { e.stale = true; e.n = undefined; }
      if (this.swap) for (const e of behind) e.redo = true;
      this.job = null;
      return;
    }
    // 深さが同じで暖かい所か陰だけが変わった時（家に人が住んだ・空いた、建物が建った・崩れた）は、増えた所と消えた所にかかる塊だけを焼き直す。
    const changed = <T>(a: readonly T[], b: readonly T[], key: (v: T) => string) => {
      const ka = new Set(a.map(key)), kb = new Set(b.map(key));
      return [...a.filter((v) => !kb.has(key(v))), ...b.filter((v) => !ka.has(key(v)))];
    };
    const boxes = [
      ...changed(was.warm, warm, warmKey).map((w) => [w.x - w.r, w.y - w.r, w.x + w.r, w.y + w.r]),
      ...changed(was.shade, shade, shadeKey).map((s) => [s.x + s.m.x0, s.y + s.m.y0, s.x + s.m.x0 + s.m.w, s.y + s.m.y0 + s.m.h]),
    ];
    for (const [bx0, by0, bx1, by1] of boxes) {
      const cx0 = Math.max(0, Math.floor(bx0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(bx1 / CHUNK));
      const cy0 = Math.max(0, Math.floor(by0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(by1 / CHUNK));
      for (let cy = cy0; cy <= cy1; cy++)
        for (let cx = cx0; cx <= cx1; cx++) {
          const e = this.chunks.get(cx + cy * this.cols);
          if (e) e.stale = true;
          if (this.job && this.job.cx === cx && this.job.cy === cy) this.job = null;
        }
    }
  }

  get count(): number {
    return this.chunks.size;
  }

  /** いま描いている地面の雪の段（替わり目の間は、前の段と新しい段の浅い方。足跡を、雪の見えない所に残さないように）。 */
  get snowShown(): number {
    return this.swap ? Math.min(this.swap.from, this.snow.step) : this.snow.step;
  }

  /**
   * 物（屋根・柵など）に積もらせる雪の段：替わり目の間は前の段（新しい段の絵は snowFade で重ねる）。
   * 物も地面と一緒に溶かして替え、地面と物の雪を食い違わせない。
   */
  get snowObjects(): number {
    return this.swap ? this.swap.from : this.snow.step;
  }

  /**
   * 替わり目の間の、物に重ねる新しい段（to）と、その濃さ（a。新しい絵が揃うのを待つ間は 0 で、重ねずに焼いておくだけ）。替わり目でなければ null。
   */
  get snowFade(): { to: number; a: number } | null {
    return this.swap ? { to: this.snow.step, a: this.fadeA } : null;
  }

  /**
   * 物の新しい段の絵がまだ焼けていない（renderer が前のフレームに数えて渡す）。地面の絵が揃っても、これが揃うまで溶かし始めない。
   * 物の絵を焼く置き場が足りずに揃わない時に止まらないよう、地面が揃ってから SNOW_OBJECTS_WAIT_MS までしか待たない。
   */
  objectsPending = false;

  /** 雪の段の替わり目に、見えている塊の新しい絵が揃うのを待っている（まだ溶かし始めていない）。 */
  private get holding(): boolean {
    return !!this.swap && this.swap.fade !== this.swap.fade;
  }

  /**
   * 替わり目を終える：新しい段の絵を焼いた塊は、その絵に替える（まだの塊は、焼けた時にそのまま替わる）。
   * keep が false なら、焼いた新しい絵は捨てる（もう古い段の絵）。
   */
  private endSwap(keep = true): void {
    for (const [key, e] of this.chunks) {
      e.redo = false;
      // いま描いていない塊で新しい段の絵がまだないものは捨てる（前の段の絵のまま、見えてきた所で一つだけ替わらないように）。
      // 雪のほかの訳で焼き直しを待っていた塊も捨てるが、どのみち焼き直す塊で、輪の内ならまだない塊として前もって焼く。
      if (keep && !e.n && e.stale && e.used !== this.frame) { this.chunks.delete(key); continue; }
      if (!e.n) continue;
      if (!keep) { e.n = undefined; continue; }
      // 溶かす間に WebGL へ渡した新しい絵を、そのまま地面の絵として使う（夜明けの一フレームに、見えている塊を全部渡し直さない）。
      this.gl?.retag('n', 'c', key % this.cols, Math.floor(key / this.cols));
      e.c = e.n;
      e.n = undefined;
    }
    this.swap = null;
    this.swaps++;
    this.readyAt = NaN;
    this.fadeA = 0;
    // 前の段の雪で焼きかけの塊は、焼き上がると前の段の絵のまま残るので捨てる（替わり目の外では、輪の焼き直し待ちは焼かない）。
    if (this.job?.old) this.job = null;
  }

  /** 焼き直す範囲を捨てる。 */
  private takeDirty(): void {
    const d = this.world.groundDirty;
    if (!d.length) return;
    this.netGen++;
    for (const r of d) {
      this.stale(r);
      // 網は、崖の所に加えて、測り直す土台の所も作り直す（土台は高さだけなので、塊の絵は崖の所だけ）。
      const f = this.lift.forget(r.x0, r.y0, r.x1, r.y1);
      this.gl?.forget(f.x0, f.y0, f.x1, f.y1);
      this.glSmall?.forget(f.x0, f.y0, f.x1, f.y1);
    }
    d.length = 0;
  }

  /**
   * 坂に建てた物の土台を、物の一覧に合わせる（render/lift.ts の setPads）。変わるのは高さだけなので、網だけを作り直す
   * （塊の絵は高さを使わないので焼き直さない）。
   */
  setPads(spots: readonly PadSpot[]): void {
    const changed = this.lift.setPads(spots);
    if (!changed.length) return;
    this.netGen++;
    for (const r of changed) {
      this.gl?.forget(r.x0, r.y0, r.x1, r.y1);
      this.glSmall?.forget(r.x0, r.y0, r.x1, r.y1);
    }
  }

  /** 範囲にかかる塊の絵を焼き直す。 */
  private stale(r: { x0: number; y0: number; x1: number; y1: number }): void {
    const cx0 = Math.max(0, Math.floor(r.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(r.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(r.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(r.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const e = this.chunks.get(cx + cy * this.cols);
        // 溶かし始めた後は、前の段の絵を焼き直さず、新しい段の絵だけを焼く（溶かし終える時に替わる）。
        if (e) { e.stale = true; if (this.holding) e.redo = true; }
        // 焼きかけの塊は、焼き始めた時の世界の様子で焼いているので、初めから焼き直す。
        if (this.job && this.job.cx === cx && this.job.cy === cy) this.job = null;
      }
  }

  /** 塊を返す。まだ焼けていなければ、その場で焼き切る（焼きかけなら残りの行を焼く）。 */
  private get(cx: number, cy: number): Chunk {
    const key = cx + cy * this.cols;
    let e = this.chunks.get(key);
    if (!e) {
      const job = this.job?.key === key ? this.job : this.startBake(this.world, cx, cy, !!this.swap);
      this.bakeRows(job, Infinity);
      e = this.finishBake(job);
    }
    e.used = this.frame;
    return e;
  }

  /** 焼きかけの塊を、end（performance.now の時刻）まで焼き進める（少なくとも一行）。焼き終えたら true。 */
  private bakeRows(job: Bake, end: number): boolean {
    do job.k.row(job.py++);
    while (job.py < CHUNK && (job.py & 7 || performance.now() < end));
    return job.py >= CHUNK;
  }

  /** 焼き終えた塊を絵にして覚える（焼き直しなら、前の絵と入れ替える）。 */
  private finishBake(job: Bake): Chunk {
    if (this.job === job) this.job = null;
    const out = this.paint(job);
    let e = this.chunks.get(job.key);
    // 雪の段の替わり目に、初めて焼く塊と地面が変わった塊は、前の段の雪で焼いて前の絵とし、まだ新しい段の絵を待つ。
    // 新しい段の雪で焼くと、前の絵の塊と並んだ所に塊の境目がまっすぐな線で出る。
    if (job.old) {
      if (e) { Object.assign(e, out); e.n = undefined; e.redo = false; e.stale = true; e.gen = ++this.gens; }
      else this.chunks.set(job.key, (e = { ...out, used: this.frame, gen: ++this.gens, stale: true }));
    }
    // 雪の段の替わり目には、前の絵を残し、新しい地面の絵は替え終えるまで脇に置く（網は絵によらないので、番号は変えない）。
    // 水面と流れと崖の影は雪で変わらないので、すぐ替える。
    else if (e && this.swap) { const { c, ...rest } = out; Object.assign(e, rest); e.n = c; e.stale = false; e.side = (e.side ?? 0) + 1; }
    else if (e) { Object.assign(e, out); e.n = undefined; e.stale = false; e.gen = ++this.gens; }
    else this.chunks.set(job.key, (e = { ...out, used: this.frame, gen: ++this.gens }));
    this.baked++;
    return e;
  }

  /**
   * 時間の残るうちに、焼きかけの塊を焼き進める。焼きかけがなければ、見えている焼き直しを待つ塊（stale）、なければ見えている所のまわりのまだない塊を選ぶ。
   * 雪の段の替わり目には、まわりの焼き直しを待つ塊も、まだない塊の後に焼く（歩いて見えてきた塊が、溶かしている間に前の絵のまま並ばないように）。
   * まだない塊を先にするのは、見えてきた時にその場で焼き切ると止まるため。
   * 焼くべき塊が多くなったら、なくなるまで使う時間を延ばす（BAKE_HURRY_MS）。
   */
  private bakeAhead(stale: number[], cx0: number, cy0: number, cx1: number, cy1: number): void {
    const rx0 = Math.max(0, cx0 - 1), rx1 = Math.min(this.cols - 1, cx1 + 1);
    const ry0 = Math.max(0, cy0 - 1), ry1 = Math.min(this.rows - 1, cy1 + 1);
    let missing = 0;
    const ring = this.ringList;
    ring.length = 0;
    for (let cy = ry0; cy <= ry1; cy++)
      for (let cx = rx0; cx <= rx1; cx++) {
        const key = cx + cy * this.cols, e = this.chunks.get(key);
        if (!e) missing++;
        else if (this.swap && e.stale && (cx < cx0 || cx > cx1 || cy < cy0 || cy > cy1)) ring.push(key);
      }
    // 輪まで覚えておけない広さでは、捨てては焼き直すのが止まず、焼くべき塊がなくならないので延ばさない。
    const rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1;
    if (rw * rh > KEEP) this.hurry = false;
    // 輪の焼き直し待ちで焼く時間を延ばすのは、溶かし始める前だけ（溶かし始めた後まで、夜明けのたびに長く延ばさない）。
    else if (stale.length + (this.holding ? ring.length : 0) + missing >= rw + rh) this.hurry = true;
    const end = performance.now() + (this.hurry ? BAKE_HURRY_MS : BAKE_MS);
    for (;;) {
      // 次の塊は時間が残っているかを見る前に探す。最後の塊を焼き終えた所で時間が切れても、焼くべき塊がなくなったと分かり、延ばした時間を戻せる。
      let key = -1;
      if (!this.job) {
        key = stale.find((k) => this.chunks.get(k)?.stale) ?? -1;
        if (key < 0)
          for (let cy = ry0; cy <= ry1 && key < 0; cy++)
            for (let cx = rx0; cx <= rx1; cx++)
              if (!this.chunks.has(cx + cy * this.cols)) { key = cx + cy * this.cols; break; }
        if (key < 0) key = ring.find((k) => this.chunks.get(k)?.stale) ?? -1;
        if (key < 0) { this.hurry = false; return; }
      }
      if (performance.now() >= end) return;
      if (!this.job) {
        const e = this.chunks.get(key);
        this.job = this.startBake(this.world, key % this.cols, Math.floor(key / this.cols), !!this.swap && (!e || (this.holding && !!e.redo)));
      }
      if (!this.bakeRows(this.job, end)) return;
      this.finishBake(this.job);
    }
  }

  /**
   * 夜の水面の照り返し（moonSheen）を、灯りの地図へ明るい方を取って重ねる。描くのは焼いてある塊だけ（この時のために焼かない）。
   * m は灯りの地図の画素へ写す行列。
   */
  drawSheen(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): boolean {
    if (this.gl) return this.glDraw(ctx, 's', this.glChunks(view, (e) => e.s), m);
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    let drew = false;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const s = this.chunks.get(cx + cy * this.cols)?.s;
        if (!s) continue;
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        ctx.drawImage(s, 0, 0, CHUNK + CHUNK_OVER, CHUNK + CHUNK_OVER);
        drew = true;
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return drew;
  }

  /**
   * 流れの絵（FLOW_STEP 分の 1）を、止まった水でも水でもない色（128,128,0）の上に写す。描くのは焼いてある塊だけ。
   * m は流れの絵の画素へ写す行列。写した物があれば true。
   */
  drawFlow(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): boolean {
    if (this.gl) return this.glDraw(ctx, 'f', this.glChunks(view, (e) => e.f), m);
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    let drew = false;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const f = this.chunks.get(cx + cy * this.cols)?.f;
        if (!f) continue;
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        ctx.drawImage(f, 0, 0, CHUNK + CHUNK_OVER, CHUNK + CHUNK_OVER);
        drew = true;
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return drew;
  }

  /** 見える所に、崖の日の影を焼いた塊があるか。 */
  hasCliffShade(view: { x0: number; y0: number; x1: number; y1: number }): boolean {
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (this.chunks.get(cx + cy * this.cols)?.h) return true;
    return false;
  }

  /**
   * 崖の日の影の形を、影の絵（renderer.ts の drawSunShadows）へ写す。描くのは焼いてある塊だけ。m はワールド→画面の行列。
   * 写した塊の画面の四角（x, y, w, h）を rect に足す。
   */
  drawCliffShade(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }, rect: number[]): void {
    if (this.gl) {
      // 影のある所を持ち上げて写る画面の四角だけを写す（影の絵の、影のある四角を狭く保つ。広いと雲の影を引く所も広くなる）。
      const chunks = this.glChunks(view, (e) => e.h), n0 = rect.length;
      for (const c of chunks) if (c.img && c.e.hb) liftedBox(c.e.hb, m, this.lift, rect);
      if (rect.length === n0) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = n0; i < rect.length; i += 4) {
        x0 = Math.min(x0, rect[i]); y0 = Math.min(y0, rect[i + 1]);
        x1 = Math.max(x1, rect[i] + rect[i + 2]); y1 = Math.max(y1, rect[i + 1] + rect[i + 3]);
      }
      this.glDraw(ctx, 'h', chunks, m, [x0, y0, x1, y1]);
      return;
    }
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    const S = CHUNK + CHUNK_OVER;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const h = this.chunks.get(cx + cy * this.cols)?.h;
        if (!h) continue;
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        ctx.drawImage(h, 0, 0, S, S);
        // 回した塊の四隅を囲む四角。
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [a, b] of [[ox, oy], [ox + S, oy], [ox, oy + S], [ox + S, oy + S]]) {
          const sx = m[0] * a + m[2] * b + m[4], sy = m[1] * a + m[3] * b + m[5];
          x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
        }
        rect.push(Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0) + 1, Math.ceil(y1 - y0) + 1);
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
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

  /** 一つの塊を、その場ですべて焼く（テストと道具が使う）。 */
  bakeChunk(world: World, cx: number, cy: number): { c: HTMLCanvasElement; s: HTMLCanvasElement | null; f: HTMLCanvasElement | null; h: HTMLCanvasElement | null; hb: number[] | null } {
    const job = this.startBake(world, cx, cy);
    this.bakeRows(job, Infinity);
    return this.paint(job);
  }

  /** 塊を焼き始める（行ごとに分けて焼く：一つの関数の中の大きな繰り返しのままだと、塊を焼く回数が少ないので最適化されきらず、行の終わりごとに最適化が外れる）。 */
  private startBake(world: World, cx: number, cy: number, old = false): Bake {
    const c = document.createElement('canvas');
    c.width = CHUNK;
    c.height = CHUNK;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(CHUNK, CHUNK);
    return { key: cx + cy * this.cols, cx, cy, k: new ChunkBake(world, cx, cy, ctx, img.data, old ? this.swap!.old : this.snow), c, ctx, img, py: 0, old };
  }

  /** 焼き終えた塊の値を絵にする。 */
  private paint(job: Bake): { c: HTMLCanvasElement; s: HTMLCanvasElement | null; f: HTMLCanvasElement | null; h: HTMLCanvasElement | null; hb: number[] | null } {
    const { c, ctx, img, k } = job;
    ctx.putImageData(img, 0, 0);
    let s: HTMLCanvasElement | null = null;
    if (k.sheen) {
      s = document.createElement('canvas');
      s.width = s.height = CHUNK / 2;
      s.getContext('2d')!.putImageData(k.sheen, 0, 0);
    }
    let f: HTMLCanvasElement | null = null;
    if (k.flow) {
      f = document.createElement('canvas');
      f.width = f.height = CHUNK / FLOW_STEP;
      f.getContext('2d')!.putImageData(k.flow, 0, 0);
    }
    let h: HTMLCanvasElement | null = null, hb: number[] | null = null;
    if (k.shadeImg) {
      h = document.createElement('canvas');
      h.width = h.height = CHUNK;
      h.getContext('2d')!.putImageData(k.shadeImg, 0, 0);
      hb = shadeBox(k.shadeImg.data, job.cx * CHUNK, job.cy * CHUNK);
    }
    return { c, s, f, h, hb };
  }

  /** bakeAhead で集める、まわりの輪の焼き直しを待つ塊（雪の段の替わり目だけ）。 */
  private ringList: number[] = [];
  /** draw で並べる、見えている塊（cx0..cx1 の行ごとに、左から）。 */
  private drawList: Chunk[] = [];
  /** 新しい雪の絵を重ねる、場面の大きさの絵（2D で描く時）。 */
  private fadeCv: HTMLCanvasElement | null = null;

  /**
   * 平らに 2D で描く。fade（0..1）があれば、前の絵の上に新しい雪の絵をその濃さで重ねる。
   * 塊は継ぎ目が出ないよう少し重ねて描くので、新しい絵は一度別の絵に並べてから薄めて重ねる（塊ごとに薄めて重ねると、重なりが線になる）。
   */
  private draw2d(ctx: CanvasRenderingContext2D, m: number[], shown: readonly Chunk[], cx0: number, cy0: number, cx1: number, fade: number): void {
    const put = (to: CanvasRenderingContext2D, pick: (e: Chunk) => HTMLCanvasElement | undefined) => {
      const w = cx1 - cx0 + 1;
      for (let i = 0; i < shown.length; i++) {
        const img = pick(shown[i]);
        if (!img) continue;
        const ox = (cx0 + (i % w)) * CHUNK, oy = (cy0 + Math.floor(i / w)) * CHUNK;
        to.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        // 継ぎ目が見えないよう、ほんの少し大きく描く。
        to.drawImage(img, 0, 0, CHUNK + CHUNK_OVER, CHUNK + CHUNK_OVER);
      }
      to.setTransform(1, 0, 0, 1, 0, 0);
    };
    put(ctx, (e) => e.c);
    if (!fade) return;
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const cv = (this.fadeCv ??= document.createElement('canvas'));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const fc = cv.getContext('2d')!;
    fc.imageSmoothingEnabled = false;
    fc.clearRect(0, 0, W, H);
    // 新しい絵のない塊は重ねない（下の前の絵がそのまま見える）。
    put(fc, (e) => e.n);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.drawImage(cv, 0, 0);
    ctx.restore();
  }

  /**
   * 描く。toScreen はワールド→画面の 2x3 行列 [a,b,c,d,e,f]（setTransform と同じ並び）。now は雪の段の替わり目を溶かす時計（ms）。
   */
  draw(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }, now = performance.now()): void {
    this.frame++;
    this.liftFresh = false;
    this.takeDirty();
    const stale: number[] = [];
    ctx.imageSmoothingEnabled = false;
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    const gl = this.lifted;
    // 覚えておける数より多くの塊が見えていると、焼いた塊を捨てては焼き直すので、新しい絵が揃わない。替わり目を待たずに焼けた所から替える。
    // 見えてきた塊を前の段の雪で焼いてしまう前に（下の get より先に）終える。
    if (this.swap && (cx1 - cx0 + 1) * (cy1 - cy0 + 1) > KEEP) {
      this.endSwap(this.swap.fade === this.swap.fade);
    }
    const shown = this.drawList;
    shown.length = 0;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const e = this.get(cx, cy);
        if (e.stale) stale.push(cx + cy * this.cols);
        shown.push(e);
      }
    // 雪の段の替わり目：見えている塊の新しい絵が揃ったら溶かし始め、溶かし終えたら新しい絵に替える。
    let fade = 0;
    const sw = this.swap;
    if (sw) {
      if (sw.fade !== sw.fade && !stale.length) {
        if (this.readyAt !== this.readyAt) this.readyAt = now;
        // 物の新しい段の絵も揃ってから、地面と物を一緒に溶かし始める。
        if (!this.objectsPending || now - this.readyAt >= SNOW_OBJECTS_WAIT_MS) sw.fade = now;
      } else if (sw.fade !== sw.fade) this.readyAt = NaN;
      if (sw.fade === sw.fade) {
        fade = Math.max(0, (now - sw.fade) / SNOW_FADE_MS);
        // 見えている塊がまだ焼き直しを待っていれば、焼けるまで終えない（終えると、その塊だけ前の段の絵で残る）。
        if (fade >= 1 && !stale.length) { this.endSwap(); fade = 0; }
        else fade = Math.min(1, Math.max(fade, 1e-3));
      }
    }
    this.fadeA = fade;
    // 待つ間に、焼けた新しい絵を少しずつ WebGL へ渡しておく（溶かし始めのフレームに、見えている塊の分をまとめて渡さない）。
    if (gl && this.holding) {
      const w = cx1 - cx0 + 1;
      for (let i = 0, sent = 0; i < shown.length && sent < PRIME_PER_FRAME; i++) {
        const e = shown[i];
        if (e.n && this.gl!.prime('n', { cx: cx0 + (i % w), cy: cy0 + Math.floor(i / w), gen: e.gen, img: e.n })) sent++;
      }
    }
    if (!gl) this.draw2d(ctx, m, shown, cx0, cy0, cx1, fade);
    else if (fade) {
      // 溶かす間は、毎フレーム前の絵の上に新しい絵を重ねる（覚えた地面の絵は使えない）。
      this.still.key = ''; this.still.held = false;
      if (this.glDraw(ctx, 'c', this.glChunks(view, (e) => e.c), m, undefined, 1, this.wantLift)) this.copyLift();
      // 新しい絵のない塊も前の絵で描く（飛ばすと、持ち上げた地面の奥の崖や地面が、その塊越しに透けて重なる）。
      this.glDraw(ctx, 'n', this.glChunks(view, (e) => e.n ?? e.c), m, undefined, fade);
    } else this.drawStill(ctx, m, view);
    // 見えている塊の焼き直しと、少し先の塊（歩いて見えてきた時に引っかからないように）を、決めた時間だけ焼き進める。
    this.bakeAhead(stale, cx0, cy0, cx1, cy1);
    this.evict();
    // しばらく使わなかった絵と網を捨てる。覚えた地面の絵を写している間は WebGL で描かないので、数えない（動き出した時に全部作り直さない）。
    if (gl && !this.still.held) {
      this.gl!.sweep();
      this.glSmall?.sweep();
    }
  }
}

/** 崖の日の影の四角を広げる幅（ワールドの単位）。持ち上げる網の点の間隔（2）と、絵を引き伸ばす時のにじみより広く。 */
const LIFT_PAD = 4;

/** 影の濃さ（不透明さ）の絵で、影のある画素を囲むワールドの四角（x0, y0, x1, y1）。ox, oy は塊の左上。 */
export function shadeBox(d: Uint8ClampedArray, ox: number, oy: number): number[] | null {
  let x0 = CHUNK, y0 = CHUNK, x1 = -1, y1 = -1;
  for (let py = 0; py < CHUNK; py++)
    for (let px = 0; px < CHUNK; px++)
      if (d[(px + py * CHUNK) * 4 + 3]) {
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
      }
  return x1 < 0 ? null : [ox + x0, oy + y0, ox + x1 + 1, oy + y1 + 1];
}

/**
 * ワールドの四角 hb の地面を持ち上げて写した時に、画面で覆う四角（x, y, w, h）を out に足す。m はワールド→画面の行列（真ん中の高さ gz を含む）。
 * 高さ L の地面は、平らに写した所より L だけ上に写る（L は 0 から四角の中の上限まで）。網の点の間隔と絵の画素のにじみの分だけ広げる。
 */
export function liftedBox(hb: number[], m: readonly number[], lift: LiftField, out: number[]): void {
  const P = LIFT_PAD;
  const ax = hb[0] - P, ay = hb[1] - P, bx = hb[2] + P, by = hb[3] + P;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [a, b] of [[ax, ay], [bx, ay], [ax, by], [bx, by]]) {
    const sx = m[0] * a + m[2] * b + m[4], sy = m[1] * a + m[3] * b + m[5];
    x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
  }
  y0 -= Math.max(0, lift.maxIn(ax, ay, bx, by)) * Math.hypot(m[0], m[2]);
  out.push(Math.floor(x0) - 1, Math.floor(y0) - 1, Math.ceil(x1 - x0) + 3, Math.ceil(y1 - y0) + 3);
}

const warmKey = (w: Warm) => `${w.x},${w.y},${w.r}`;
const shadeKey = (s: Shade) => `${s.x},${s.y},${s.m.key}`;

function shadeTouches(s: Shade, X0: number, Y0: number, X1: number, Y1: number): boolean {
  const x0 = s.x + s.m.x0, y0 = s.y + s.m.y0;
  return x0 + s.m.w > X0 && x0 < X1 && y0 + s.m.h > Y0 && y0 < Y1;
}

function sameShade(a: readonly Shade[], b: readonly Shade[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].m !== b[i].m) return false;
  return true;
}

function sameWarm(a: readonly Warm[], b: readonly Warm[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i].x !== b[i].x || a[i].y !== b[i].y || a[i].r !== b[i].r) return false;
  return true;
}
