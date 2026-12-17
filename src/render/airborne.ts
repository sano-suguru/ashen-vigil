// 宙を舞う塵と降る灰を、どこに濃く出すか（設計書 §15「置き場所の決まり」の 3：原因から密度の地図を作る）。
// 描く側（renderer.ts の stepMotes）は、画面の中で引いた点をこの濃さ（0..1）の割合で残し、数は画面の平均の濃さに比例させる。
import { valueNoise as valueNoise_ } from '../core/rng';
import { G_ROAD, G_FIELD, G_WASTE, G_VILLAGE, G_BATTLE, G_RUIN, G_ROCK, G_GRASS, G_GRAVE, G_OLDROAD, G_TILLED, type World } from '../world/world';
import { B_ASH as B_ASH_ } from '../world/terrain';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_ } from '../game/constants';

// 重いループの中で import した値を読まないよう、ローカル変数にコピーする（AGENTS.md）。
const valueNoise = valueNoise_, B_ASH = B_ASH_, WW = WORLD_W_, WH = WORLD_H_;

/** 土地の種類ごとの、乾いた土の見えぐあい。道と耕した畑がいちばん舞い、草地は少し、森・水・沼・橋の上は舞わない。 */
const DRY: Record<number, number> = {
  [G_ROAD]: 1, [G_FIELD]: 0.9, [G_TILLED]: 0.9, [G_VILLAGE]: 0.8, [G_WASTE]: 0.7, [G_BATTLE]: 0.6,
  [G_RUIN]: 0.5, [G_OLDROAD]: 0.4, [G_ROCK]: 0.35, [G_GRAVE]: 0.3, [G_GRASS]: 0.2,
};
/** 塵の濃い所と何もない所を分ける、大きなうねりの広さ（ワールドの単位）。 */
const DUST_SWELL = 260;

/** うねりの薄い所に残す塵の割合。 */
const DUST_FLOOR = 0.12;

/** n が lo から hi へ上がる間に 0 から 1 へなめらかに変わる値。 */
function band(n: number, lo: number, hi: number): number {
  const t = Math.min(1, Math.max(0, (n - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

/** 晴れた乾いた昼に、(x, y) で塵がどれだけ舞うか 0..1。 */
export function dustAt(w: World, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= WW || y >= WH) return 0; // 地図の外（暗く塗る所）には舞わせない
  const dry = DRY[w.groundAt(x, y)] ?? 0;
  if (dry <= 0) return 0;
  // うねりの薄い所でも、乾いた土の上なら少しは舞う（画面じゅう何もない、にならないように）。
  return dry * (DUST_FLOOR + (1 - DUST_FLOOR) * band(valueNoise(x / DUST_SWELL, y / DUST_SWELL, w.seed + 71), 0.35, 0.75));
}

/** 荒野から風下へ灰が運ばれる遠さ（ワールドの単位）と、風上を見る間隔。荒野から離れるほど、なめらかに薄くなる。 */
const ASH_REACH = 320, ASH_STEP = 16;
/** 荒野のすぐ外の風下に運ばれた灰の濃さ（荒野の中を 1 として）。 */
const ASH_CARRY = 0.6;
/** 灰の筋の、風を横切る向きの幅と、風に沿う向きの長さ（ワールドの単位）。筋は風に沿って長く伸びる。 */
const LANE_ACROSS = 130, LANE_ALONG = 700;
/** 荒野の広がりの地図のマス（ワールドの単位）と、マスごとに数えるまわりの広さ（マスの数、片側）。 */
const WASTE_CELL = 16, WASTE_SPAN = 2;
/** 割合の地図をならした幅（ワールドの単位。まわりのマスと、なめらかに読む 1 マス。どの向きから見ても届く遠さ）。 */
const BLUR = Math.ceil((WASTE_SPAN + 1.5) * WASTE_CELL * Math.SQRT2); // マスの真ん中で数えたマスの広がりの分も。四角くならしたので、斜めにはその √2 倍まで届く

/**
 * 荒野の広がりの地図：マスごとの、まわりの土地のうち荒野の割合（0..1）。世界ごとに一度だけ作る。
 * 風上を点でたどると、細く斜めに伸びた荒野を当てたり外したりして、風下の灰がちらつく。割合の地図をなめらかに読めば、
 * 場所が少し動いても灰の濃さは少ししか変わらない。
 */
type WasteMap = { cols: number; rows: number; a: Float32Array; any: boolean };
const wasteMaps = new WeakMap<World, WasteMap>();
function wasteMap(w: World): WasteMap {
  let m = wasteMaps.get(w);
  if (m) return m;
  const cols = Math.ceil(WW / WASTE_CELL), rows = Math.ceil(WH / WASTE_CELL), a = new Float32Array(cols * rows);
  // まずマスごとに荒野か、を数え（マスの真ん中で見る）、次にまわりのマスの割合にならす。
  const own = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) own[i + j * cols] = w.biomeAt((i + 0.5) * WASTE_CELL, (j + 0.5) * WASTE_CELL) === B_ASH ? 1 : 0;
  const n = (2 * WASTE_SPAN + 1) ** 2;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let c = 0;
    for (let dj = -WASTE_SPAN; dj <= WASTE_SPAN; dj++) for (let di = -WASTE_SPAN; di <= WASTE_SPAN; di++) {
      const x = i + di, y = j + dj;
      if (x >= 0 && y >= 0 && x < cols && y < rows) c += own[x + y * cols]; // 地図の外は荒野ではない
    }
    a[i + j * cols] = c / n;
  }
  m = { cols, rows, a, any: own.includes(1) };
  wasteMaps.set(w, m);
  return m;
}
/** 荒野の広がりの地図を、(x, y) でなめらかに読む。 */
function wasteNear(m: WasteMap, x: number, y: number): number {
  const fx = x / WASTE_CELL - 0.5, fy = y / WASTE_CELL - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  return (cellOf(m, i, j) * (1 - tx) + cellOf(m, i + 1, j) * tx) * (1 - ty) + (cellOf(m, i, j + 1) * (1 - tx) + cellOf(m, i + 1, j + 1) * tx) * ty;
}
function cellOf(m: WasteMap, i: number, j: number): number {
  return i < 0 || j < 0 || i >= m.cols || j >= m.rows ? 0 : m.a[i + j * m.cols];
}

/**
 * 灰の荒野の広がりの地図を、前もって作っておく（世界を切り替えた時に呼ぶ）。地図はその世界で初めて灰を描く時に作られるが、
 * 作るのは描くフレームの中では重い（マスごとに土地を読み、まわりのマスを数える）。
 */
export function prepareAirborne(w: World): void {
  wasteMap(w);
}

/**
 * (x, y) で灰がどれだけ降るか 0..1。wind は灰を運ぶ風の向き（ワールド、風下へ）で、その日の風（Clouds.dayWind）を渡す。
 * 移り変わる途中の風で向けると、回るたびに筋が画面を滑って入れ替わる。
 * 灰の荒野の中は一面に、外では風上の近くに荒野があるほど降る。always（灰の降り続く世界）はどこでも降り、荒野の中ほど濃い。
 * どこでも、風に沿った筋（濃い帯と薄い帯）で降る。
 */
export function ashAt(w: World, x: number, y: number, wind: number, always: boolean): number {
  if (x < 0 || y < 0 || x >= WW || y >= WH) return 0; // 地図の外（暗く塗る所）には降らせない
  const cx = Math.cos(wind), cy = Math.sin(wind);
  let src = w.biomeAt(x, y) === B_ASH ? 1 : 0;
  if (src === 0) {
    // 風上へたどり、荒野の広がりの割合を、遠いほど薄めて、いちばん濃い所を取る。割合の地図はまわりをならしてあるので、
    // ならした幅より風上から見始める（すぐ近くを見ると、風上の側の縁にも灰が降ってしまう）。
    const m = wasteMap(w);
    if (m.any) for (let d = BLUR; d <= ASH_REACH; d += ASH_STEP) {
      const v = wasteNear(m, x - cx * d, y - cy * d) * ASH_CARRY * (1 - (d - BLUR) / (ASH_REACH - BLUR));
      if (v > src) src = v;
    }
  }
  const base = always ? (1 + 3 * src) / 4 : src;
  if (base <= 0) return 0;
  // 風を横切る向き（across）と沿う向き（along）で測った、ゆがんだ帯。
  const across = -x * cy + y * cx, along = x * cx + y * cy;
  return base * lane(valueNoise(across / LANE_ACROSS, along / LANE_ALONG, w.seed + 73));
}

/** 筋の濃さ：濃い帯と、ほとんど降らない帯に分ける。 */
function lane(n: number): number {
  return LANE_FLOOR + (1 - LANE_FLOOR) * band(n, 0.42, 0.62);
}
const LANE_FLOOR = 0.06;

/**
 * 筋の濃さの平均（世界によらずほぼ同じなので、決まった点で一度だけ数える）。降る灰の総数は、筋に分けても一様に降らせた時と
 * 同じにしたいので、描く側はこれで割る。
 */
export const LANE_MEAN = (() => {
  let s = 0;
  for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) s += lane(valueNoise(i * 0.37 + 0.11, j * 0.29 + 0.07, 12345));
  return s / 4096;
})();
