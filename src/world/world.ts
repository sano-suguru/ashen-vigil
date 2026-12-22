// 世界のプロシージャル生成と、歩行判定のグリッド。
// 生成は §15 の決まりに従い、原因から結果の順に作る（設計書 §17）：
//   世界の性格 → 高さ → 川（低い所をたどる）→ 湿り気 → 土地の種類 → 最初の集落 →
//   始まる前の歴史（町・疫病の出どころ・大きな戦い・名のある騎士）→ 廃村・墓所・歴史の場所 → 特別な場所 → 道 → 地面と物。
// 地形はシードから毎回同じに生成される。変化する物（伐られた木など）は Prop の amount として保存する。
// 集落の誕生・陥落で後から変わる地面と場所（廃村）は、Game が保存して読み込み時に描き直す。
import { Heap } from '../core/heap';
import { BandNoise, Rng, RowNoise, RowFbm, fbm as fbm_, valueNoise as valueNoise_ } from '../core/rng';
import { dist as dist_, segDist as segDist_, clamp as clamp_, hypot as hypot_ } from '../core/math';
import { footprint as footprint_, eachFootCell as eachFootCell_, maxFootReach as maxFootReach_, footBox as footBox_ } from '../game/footprint';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_, RING_R as RING_R_, RING_RADII as RING_RADII_, FIELD_R as FIELD_R_, AREA_K as AREA_K_, FENCE_WORK as FENCE_WORK_, HOLY_R, HOLY_WALL as HOLY_WALL_, HOLY_LAND } from '../game/constants';
/** 重いループで読むのでローカル変数にコピーする（AGENTS.md）。 */
const HOLY_LAND_ = HOLY_LAND;
/** 柵を建てに立つ遠さ（集落の置き場を選ぶ時に、候補ごとに何百回も読む）。 */
const FENCE_WORK = FENCE_WORK_;
import { CliffMap, rampLift as rampLift_, CLIFF_RISE as CLIFF_RISE_, CLIFF_CELL_REACH as CLIFF_CELL_REACH_, CLIFF_SHADE_REACH, CLIFF_WALL as CLIFF_WALL_ } from './cliffs';
import { gatesAt as ringGates, lineOf } from '../game/ring';
import type { Prop, Site, Pile, Gate, SiteKind, Scorch, Cache, Settlement } from '../game/types';
import { rollTraits, modsOf, type TraitId, type WorldMods } from './traits';
import { Terrain, TCELL as TCELL_, TW as TW_, TH as TH_, B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from './terrain';
import { TOWN_NAMES, KNIGHT_NAMES } from './names';
import { townLabel, townKindFor, TOWN_NEAR_RIVER, causeFor, type FallCause, loreRecords, missingLore, knightTitle, ORIGIN_NAMES, COLLAPSE_DEF, type History, type Town, type TownKind, type HistKnight, type LoreRecord, type Collapse, type KnightFate } from './history';
import { SPECIALS, SPECIAL_IDS, RARITY_WEIGHT, type SpecialId } from './specials';
import { planTown, doorRot, HOUSE_R, STREET_HALF, onTownStreet as onTownStreet_, type TownPlan } from './town';
import { segDistance, growCluster, type Seg, density as density_, near as near_, Clearing, WeightedBag, type Anchor, type Blueprint, type Layer, type Swell } from './place';
// 世界を作る重いループで使うので、ローカル変数にコピーする（AGENTS.md）。
const density = density_, near = near_;
const onTownStreet = onTownStreet_;
import { chooseOutlet, genWater, WaterField, flowDir as flowDir_, type River, type Lake, type Outlet } from './water';
import { placeScenes, SCENES, type SceneItem, type PlacedScene, type SceneCtx, type SceneThing } from './scenes';
import { makeSource, markSource as markSource_, hasSourceThing as hasSourceThing_, graveForm, GRAVE_FORMS, GRAVE_NAMES, type SourceCore } from './source';
import { planHolyCity, type CityPlan } from './holycity';
import { makeEnclosure, gateOut, gateIn, onRing, angleGap, DITCH_OUT, MOUND_TOP, MOUND_FOOT, MOUND_H, SEG_W, SEG_D, STAKE_Y, EX_SCALE, EX_FENCE, EX_HEADS, EX_GATE, EX_BREACH, EX_BLOCK, EX_PILLORY, EX_GIBBET, EX_STAKE, EX_POLE, POLE_ANGLES, PLAZA_R } from './execution';
import { cityLot, BUILD_DEFS } from '../game/buildings';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする
const markSource = markSource_, hasSourceThing = hasSourceThing_; // 場所ごとに毎フレーム参照される（前の立てる所・目印の大きさ）
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換し、ループの中で何倍も遅くなるので、
// 何も import しないファイル（constants・math・rng）の値と関数はローカル変数にコピーして使う（tools/README.md「負荷に気をつける」）。
const footprint = footprint_, eachFootCell = eachFootCell_, maxFootReach = maxFootReach_, footBox = footBox_;
// 聖都の市壁の外の半径は、物や場面の候補ごとに見る（nearHoly）。
const HOLY_WALL = HOLY_WALL_;
const TCELL = TCELL_, TW = TW_, TH = TH_, flowDir = flowDir_;
const fbm = fbm_, valueNoise = valueNoise_, dist = dist_, segDist = segDist_, clamp = clamp_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_, CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, RING_R = RING_R_, RING_RADII = RING_RADII_, FIELD_R = FIELD_R_, CLIFF_CELL_REACH = CLIFF_CELL_REACH_, AREA_K = AREA_K_;
// 崖の帯のマスを一つずつ確かめるループで使う（CliffMap の静的な関数も、import した値なのでコピーする）。
const cliffBlocks = CliffMap.blocks, cliffTall = CliffMap.tall, CLIFF_WALL = CLIFF_WALL_;
// 集落の置き場を選ぶ時に、候補ごとに何百回も坂を測る。
const rampLift = rampLift_, CLIFF_RISE = CLIFF_RISE_;
/** 崖の帯のマスで、角も壁にかかるかを見る、真ん中の等高線からの距離（の見積もり）の上限。eachCliffCell。 */
const CORNER_NEAR = 24;
/** 崖の帯のマスを、まだ測っていないことを示す値（World.cliffMemo。等高線の番号は Int8Array に入れるので、等高線の数はこれより少なくなければならない。いまは二つ）。 */
const CLIFF_UNMEASURED = 0x7f;
/** 崖の帯から、ほかの物（木・岩・茂みなど）を離す距離。 */
export const CLIFF_PROP_GAP = 8;
/** 崖を置く丘のいちばん小さな広さ（等高線より高い粗いマスの数）と、崖の並びのいちばん短い長さ（崖の物の数）。keepCliffs。 */
export const CLIFF_MIN_HILL = 150, CLIFF_MIN_CHAIN = 6;
interface CliffCand { x: number; y: number; li: number; variant: number; cell: number; }
/** 歩く者が、描画の水際を越えて水へ踏み込める深さ（足が水際にかかる程度）。 */
const WADE = 1.5;
/** 水の浅さ（water.shoal）がこれを超えると歩いて入れる。 */
export const SHOAL_WALK = 0.5;
/** 夏の渇水の間は水が引き、これより浅い所まで歩いて入れる（州が広がる。設計書 §48「季節」）。 */
export const SHOAL_LOW = 0.3;
/** 夏の渇水の間、水の浅さがこれを超える所は干上がって州になる（足が水に沈まない）。 */
export const SHOAL_DRY = 0.66;
/** 川が凍り始めの間、流れの残る真ん中の帯の半分の幅の下限（歩くマスより広く残し、マスの間をすり抜けて渡れないように）。 */
const ICE_OPEN = 11;
/** 凍り始めの間、湖が岸から凍る深さ。 */
const LAKE_ICE = 34;
/** 凍り始めの間、ほかの川・湖の水がこのマス数の内にある水は凍らない。 */
const ICE_MEET = 4;
const NEIGHBORS8 = [1, -1, GRID_W, -GRID_W, GRID_W + 1, GRID_W - 1, -GRID_W + 1, -GRID_W - 1];
/** 物の索引のマスの大きさ（World.eachPropNear）。 */
const PROP_BIN = 128, PROP_COLS = Math.ceil(WORLD_W / PROP_BIN), PROP_ROWS = Math.ceil(WORLD_H / PROP_BIN);

export const G_GRASS = 0, G_ROAD = 1, G_FOREST = 2, G_WATER = 3, G_GRAVE = 4, G_RUIN = 5, G_VILLAGE = 6, G_FORD = 7, G_BRIDGE = 8;
/** 第4段階の土地の地面。沼・灰の荒野・岩場・古戦場・古い畑の跡。 */
export const G_SWAMP = 9, G_WASTE = 10, G_ROCK = 11, G_BATTLE = 12, G_FIELD = 13;
/** 石畳（聖都の通りと広場。試作）。 */
export const G_PAVE = 14;
/** 白い敷石（聖都の聖域の台の上。下の町の擦り減った灰色の石畳と色で分ける。試作）。 */
export const G_HOLY = 15;
/** 古い街道（設計書 §52）：草に埋もれかけた、踏み固められた土の筋。 */
export const G_OLDROAD = 16;
/** 耕された畑（聖都のまわりの人の土地。§56）：畝の筋に作物が並ぶ、手入れの行き届いた土。捨てられた畑の跡（G_FIELD）と分ける。 */
export const G_TILLED = 17;
/** 農地のうち、この値を超える所が古い畑の跡になる（fieldNoise）。 */
export const FIELD_AT = 0.6;
/** 古い畑の跡の広がりを決めるノイズ（0..1）。地面の描画も、畝を畑の縁で薄れさせるのに同じ値を使う。 */
export function fieldNoise(x: number, y: number, seed: number): number {
  return fbm(x / FIELD_SCALE, y / FIELD_SCALE, seed + 33, 3);
}
const FIELD_SCALE = 260;
/** fieldNoise と同じ値を、一行ずつ走るループで速く引く（at に x・y をそのまま渡す）。 */
export function fieldNoiseRow(seed: number): { at(x: number, y: number): number } {
  const f = new RowFbm(seed + 33, 3);
  return { at: (x, y) => f.at(x / FIELD_SCALE, y / FIELD_SCALE) };
}

/** 地面を塗る時の3段の fbm。マスの中心の値を行ごとに求め、必要な所だけ3段を合わせる。
 * CELL も周波数も2のべき乗なので、マス単位に直しても元と同じ座標になる。 */
export function groundNoise(seed: number, scale: number) {
  const low = new BandNoise(seed, scale / CELL, 0.5, GRID_W);
  const mid = new BandNoise(seed + 101, scale / CELL / 2, 0.5, GRID_W);
  const high = new BandNoise(seed + 202, scale / CELL / 4, 0.5, GRID_W);
  return {
    setRow(gy: number) { low.row(gy + 0.5); mid.row(gy + 0.5); high.row(gy + 0.5); },
    at(gx: number) { return (low.out[gx] * 0.5 + mid.out[gx] * 0.25 + high.out[gx] * 0.125) / 0.875; },
  };
}

/** グリッドの通行状態。 */
export const N_FREE = 0, N_BLOCK = 1, N_BUILDING = 2, N_WALL = 3, N_GATE = 4;

/**
 * 川の様子（設計書 §19・§48）：ふだん・増水（浅瀬が渡れない）・凍結（どこでも渡れる）・
 * 渇水（夏。水が引いて浅く入れる所が広がる）・凍り始め（冬の初め。岸の縁だけ凍って歩け、真ん中は流れていて渡れない）。
 */
export type RiverMode = 'normal' | 'flood' | 'frozen' | 'low' | 'icing';

/** その川の様子で、歩いて入れる浅さ（water.shoal がこれを超えると入れる）。増水の間はどこも入れない。 */
function shoalWalk(mode: RiverMode): number {
  return mode === 'flood' ? Infinity : mode === 'low' ? SHOAL_LOW : SHOAL_WALK;
}
/** 焦げた地面に草が戻りきるまでの日数。 */
export const REGROW_DAYS = 8;
/** 焦げ跡の縁は半径の 0.8〜1.2 倍で揺れる。描く・焼き直す範囲は、半径のこの倍まで取る（チャンクの境で直線に切れないように）。 */
export const SCORCH_REACH = 1.2;
/** 焦げ跡の、この点での縁の半径（地面のテクスチャと、草むらを隠すかの判断で同じ形にする）。 */
export function scorchEdge(x: number, y: number, s: { r: number }, seed: number): number {
  return s.r * (2 - SCORCH_REACH + valueNoise(x / 9, y / 9, seed + 95) * (SCORCH_REACH - 1) * 2);
}
/** 焦げ跡の揺れた縁が、この四角（地面のチャンクなど）にかかり得るか。 */
export function scorchTouches(s: { x: number; y: number; r: number }, x0: number, y0: number, x1: number, y1: number): boolean {
  const R = s.r * SCORCH_REACH;
  return s.x + R > x0 && s.x - R < x1 && s.y + R > y0 && s.y - R < y1;
}
/** 縁をぼかして塗る円（集落の土・落ちた集落の跡）の縁は、半径の RAGGED_LO 倍から RAGGED_OUT 倍で揺れる。 */
const RAGGED_LO = 0.85;
export const RAGGED_OUT = 1.15;

// 穢れの広がりの縁の揺れ（半径に対する割合）。大きなうねりから細かい段まで重ねる。
const BL_OCT = [[150, 0.36], [62, 0.24], [24, 0.14], [8, 0.06]] as const; // [ノイズの大きさ, 揺れ幅]
const BL_SPOT = 0.12, BL_HOLE = 0.16; // 縁の外の飛び地のしみ・縁の内の抜けた所の深さ
const BL_OUT = BL_OCT.reduce((s, o) => s + o[1] / 2, 0) + BL_SPOT;
const BL_IN = BL_OCT.reduce((s, o) => s + o[1] / 2, 0) + BL_HOLE;
// 穢れの入らない所（生きている集落の柵の内側）の縁の揺れ。決まった半径より外へだけ、SAFE_OUT まで揺らす（内へは揺らさないので、柵のまわりの畑には今までどおり入らない）。
const SAFE_OCT = [[120, 0.5], [44, 0.3], [14, 0.2]] as const; // [ノイズの大きさ, 揺れの割合（足して 1）]
/** 穢れの入らない所の縁が、決まった半径からどこまで外へ揺れるか。 */
export const SAFE_OUT = 110;

/**
 * 穢れの入らない所からの、点 (x, y) の距離（ワールド単位。負なら内）。縁は決まった半径から外へだけ、ノイズを重ねて揺らす。
 * 穢れの縁と同じく、きれいな円の弧で穢れを切らないため。地面（描画）と blightAt の両方がこれを使う。
 * 重ねたノイズは真ん中寄りの値になりやすく、そのままでは揺れが小さく円に見えるので、0〜1 の全体に引き伸ばす。
 * 揺れの届く所より十分外では、ノイズを振らずにおおよその値を返す（その時は、30 以上であることだけが確か）。
 */
export function safeDepth(x: number, y: number, z: { x: number; y: number; r: number }, seed: number, n?: readonly RowNoise[]): number {
  const dx = x - z.x, dy = y - z.y;
  const d = Math.sqrt(dx * dx + dy * dy) - z.r;
  if (d <= 0) return d;
  if (d >= SAFE_OUT + 30) return d - SAFE_OUT;
  let j = 0;
  for (let i = 0; i < 3; i++) { const sc = SAFE_OCT[i][0]; j += (n ? n[i].at(x / sc, y / sc) : valueNoise(x / sc, y / sc, seed + 211 + i)) * SAFE_OCT[i][1]; }
  j = Math.min(1, Math.max(0, (j - 0.5) * 2.4 + 0.5));
  return d - j * SAFE_OUT;
}

/** 穢れの広がりの縁が、半径の何倍まで外へ揺れるか。地面を焼く時やチャンクごとに拾う時は、ここまでを見る。 */
export const BLIGHT_REACH = 1 + BL_OUT;
/**
 * 穢れの縁の外で、草が枯れかけた塊が疎らに散る遠さ（縁から。設計書 §60 の手前の野）。縁のすぐ外の黄ばんだ帯より外まで、
 * 外へ行くほど疎らに薄くなる。地面を焼き直す範囲は、縁の揺れの外にこれを足した所まで。
 */
export const WITHER_FAR = 200;

/**
 * 穢れの広がりの、点 (x, y) での深さ（ワールド単位。正なら穢れの内で、おおよそ縁からの距離。負なら外で、縁までのおおよその距離）。
 * 縁は大きなうねりから細かい段までノイズを重ねて揺らし、縁の外に飛び地のしみ、縁の内に抜けた所を作る。輪郭は千切れて見え、きれいな円にしない。
 * 地面の穢れた土（描画）と、穢れた地面の上か（blightAt：畑・枯れた木と草むら）の両方がこれを使い、大きな形がずれないようにする。
 * ただし描画は縁の前後 22 で穢れた土と草地を塊ごとにまぜるので、その幅の中では、穢れた土のしみの上の木が生きていたり、草の島の上の木が枯れていたりする（blightAt は depth > 0 で決める）。
 * 深さが lo 以下・hi 以上と決まった所で、残りのノイズを振らずに返す（重いループの中で使うため）。返す値はその時、lo 以下・hi 以上であることだけが確か。
 */
export function blightDepth(x: number, y: number, b: { x: number; y: number; r: number }, seed: number, lo: number, hi: number, n?: readonly RowNoise[]): number {
  const r = b.r, dx = x - b.x, dy = y - b.y;
  let d = r - Math.sqrt(dx * dx + dy * dy);
  let up = BL_OUT * r, down = BL_IN * r; // まだ振っていない揺れで、上へ・下へ動ける幅
  for (let i = 0; i < 4; i++) {
    if (d + up <= lo || d - down >= hi) return d;
    const s = BL_OCT[i][0], a = BL_OCT[i][1] * r;
    d += ((n ? n[i].at(x / s, y / s) : valueNoise(x / s, y / s, seed + 191 + i)) - 0.5) * a;
    up -= a / 2; down -= a / 2;
  }
  if (d + up <= lo || d - down >= hi) return d;
  // 飛び地のしみ：ところどころ、縁の外へ小さな塊が飛ぶ。抜けた所：縁の近くで、黒い地面がところどころ抜ける。
  // 一つのノイズの高い所をしみ、低い所を抜けた所にする（負荷を抑えるため）。
  const sp = n ? n[4].at(x / 22, y / 22) : valueNoise(x / 22, y / 22, seed + 195);
  if (sp > 0.64) d += ((sp - 0.64) / 0.36) * BL_SPOT * r;
  else if (sp < 0.34) d -= ((0.34 - sp) / 0.34) * BL_HOLE * r;
  return d;
}

/**
 * 穢れの縁（blightDepth）と穢れの入らない所の縁（safeDepth）のノイズを、点を左から右へ順に引くループで速く引くヘルパー（値は同じ）。
 * 縁のノイズは穢れごと・場所ごとに変わらないので、一組を同じ帯のすべての穢れ・場所に使ってよい。
 */
export const blightNoises = (seed: number): RowNoise[] => [191, 192, 193, 194, 195].map((k) => new RowNoise(seed + k));
export const safeNoises = (seed: number): RowNoise[] => [211, 212, 213].map((k) => new RowNoise(seed + k));

/** 廃村一つの瓦礫の数と、瓦礫一つの鉄。廃村一つで鉄 30。 */
export const PILES_PER_RUIN = 10;
/** 聖都のそばへ寄せる最初の集落の数（広い世界で増やした分から）。 */
const HOLY_VILLAGES = 2;
/** 聖都の門へ古い街道を引く、近い昔の町の数。 */
const HOLY_ROADS = 4;
/** 聖都の門の外の、道の端までの距離（大門のモデルの外へ）。 */
const HOLY_GATE_OUT = 60;
/**
 * 最初からある集落の置き場。edge は生業に合う地形（水辺・崖）へ寄せた時の、その地形の側（edgeA はその向き、edgeR は探し始めた中心からの遠さ）。
 * 門は東西に開くので、その側は北か南にあり、門は岸・崖の線に沿う（設計書 §55）。
 */
export interface WorldStart { x: number; y: number; biome: Biome; holy?: boolean; edge?: 'water' | 'cliff'; edgeA?: number; edgeR?: number }
/** 生業に合う地形を探す、ランダムに決めた置き場からの遠さ。 */
const EDGE_SEEK = 520;
/** 水辺・崖の側の向きが、真北・真南からずれてよい幅（門は東西に開き、岸・崖の線に沿う。陸の側に開く）。 */
const EDGE_TILT = (40 * Math.PI) / 180;
/**
 * 水辺の集落で、真ん中から水まで空ける遠さ（集落を開く時に決まった所に建つ物の届く所より外）。
 * 柵の輪は水にかかってよく、深い水の上の区画には柵を立てない（village.ts の markOpenSegs）。
 */
const WATER_CORE = RING_RADII_[0] - 30;
/** 置き場を選ぶ点で、生業に合う地形の縁に足す分（乱数の幅ひとつ分より大きく、別の土地を選ぶ好みより小さく）。 */
const EDGE_BONUS = 2;
/** 水辺・崖を測る向きの数。 */
const EDGE_DIRS = 24;
/** 崖を探す、始まりの柵の輪からの遠さの始めと、水辺・崖を探す中心からの遠さの終わり。 */
const EDGE_GAP = 40, EDGE_FAR = RING_R_ + 120;
/** 崖を背にした集落のそばに崖を置いてよい、崖の側の向きからのずれ（崖の側の傾き EDGE_TILT と合わせると囲い足しの区画にかかりうる。かかれば growRing がその側を取り下げる）。 */
const EDGE_CLIFF_SPREAD = 0.7;
/** 崖を置かない峠（通り道）を決めるノイズの閾値。 */
const CLIFF_PASS = 0.42;
/** 柵一枚の長さの半分（集落の置き場を選ぶ時に候補ごとに何百回も読むので、初回の呼び出し時にローカル変数にコピーする。循環 import なのでファイルの先頭ではコピーしない）。 */
let palisadeHalf = 0;
/** 聖都：一つの世界に一つ、古い街道の交わる所に持ちこたえている大きな古い町（設計書 §34）。 */
export interface HolyCity { x: number; y: number; name: string; plan: CityPlan }
export const IRON_PER_PILE = 3;
/** 町の土地を数える半径（町の跡・説明はすべてこの半径の答えを使う。§18）。 */
const TOWN_LAND_R = 200;
/** 渡し場の桟橋の当たりの広さ（モデルの真ん中から、陸の端・水の上の先までほど）。 */
const LANDING_R = 40;
/** 渡し場の桟橋のまわりの、木と岩と崖と茂みを置かない開けた所の半径。 */
export const LANDING_CLEAR = 70;
/** 特別な場所と歴史の場所の中心を、世界の端からどれだけ離すか（§18）。 */
const SITE_EDGE = 550;
/** 墓所の真ん中の納骨堂・霊廟の当たりの広さ（墓と木はこの外に置く）。 */
const GRAVE_MARK_R = 24;
/** 錆びた残骸・武具の残骸一つの鉄。 */
export const IRON_PER_SCRAP = 2;
/** 昔の町の種類ごとの、廃村の瓦礫の数（§18）。 */
/** 聖堂の跡のモデル（崩れた家の変わり種）。 */
export const RUIN_CHAPEL = 5;
const RUIN_PILES: Record<TownKind, number> = { smith: 15, fort: 13, quarry: 12, mill: 10, inn: 10, market: 10, ferry: 10, charcoal: 9, abbey: 7 };
/** プレイヤーの近くの廃村の瓦礫の最低数（鉄 30）。 */
const NEAR_RUIN_PILES = 10;
/** 鉄の総量の下限と上限（§18）。 */
export const IRON_MIN = Math.round(190 * AREA_K), IRON_MAX = Math.round(290 * AREA_K);

/** 穢れの元の前の立てる所を探す向き（真ん中へ向かう向きからのずれ）。真ん中に立つ目印は、ぐるりと全部の向きを見る。 */
const FRONT_TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3];
const NO_MARK = { r: 0, i: -1 };
const FRONT_TURNS_ALL = [...FRONT_TURNS, 1.8, -1.8, 2.3, -2.3, 2.8, -2.8, Math.PI];

/** 町の目印（townmark）のモデルの並び。 */
export const TOWN_KINDS: TownKind[] = ['mill', 'inn', 'smith', 'market', 'abbey', 'fort', 'quarry', 'charcoal', 'ferry'];
/** 目印（landmark）のモデルの並び。墓所の納骨堂・霊廟（GRAVE_FORMS の並び）がこの後に続く。 */
export const LANDMARKS: SpecialId[] = [...SPECIAL_IDS, 'knightgrave', 'origin'];
export { graveForm, type GraveForm } from './source';

/** 集落の門（東西に一つずつ）。lv は柵の輪の段（既定は最も広い輪。道を引く時に使う）。 */
export function makeGates(x: number, y: number, lv = RING_RADII.length - 1): Gate[] {
  return ringGates(x, y, RING_RADII[lv]);
}

/** 橋（設計書 §48）。ang は橋の向き（流れに直角）、half は半分の長さ。i は架かる川の点。 */
export interface Bridge {
  x: number;
  y: number;
  ang: number;
  half: number;
  kind: 'log' | 'wood' | 'stone';
  river: number;
  i: number;
  /** 渡る道の数と、集落どうしの道が渡るか。 */
  roads: number;
  link: boolean;
  /** 古い街道が渡るか（石のアーチ橋になる）と、今の道が渡るか。 */
  old?: boolean;
  cur?: boolean;
}

/** 浅瀬。ang は流れの向き。 */
export interface Ford {
  x: number;
  y: number;
  ang: number;
  river: number;
  i: number;
}

/** 向きを、焼いたスプライトの向き（16 方向）にそろえる。 */
export function snapAngle(a: number): number {
  const st = Math.PI / 8;
  return Math.round(a / st) * st;
}

/** 道は一番外の門の ROAD_OUT 外から道筋を探す。門の内は、ROAD_IN 内の点を通って内の輪の門まで延ばす。 */
export const ROAD_IN = 40, ROAD_OUT = 30;
/** 門の前で水際から離す幅（道を塗る半分の幅より少し広く。道が岸の水にかからない）。 */
const GATE_DRY = 10;
/** 集落を開く時に決まった所に建つ物（聖堂・掲示板・井戸・最初の家。settlement.ts）を囲む円の、中心からのずれと半径。slopeCost で坂を測る。 */
const SLOPE_CORE_DX = -15, SLOPE_CORE_DY = 15, SLOPE_CORE_R = 140;
/** slopeCost で、輪の中の坂を真ん中の坂より軽く見る重み。 */
const SLOPE_RING_W = 0.3;
/** 道を輪から離す幅（柵の外を回る道が、角を落としても柵にかからない）と、輪の内を通るコスト。 */
const RING_ROAD_GAP = 12, RING_ROAD_COST = 400;
// 道筋を探す向き：8 方向に桂馬の 8 方向を足す（8 方向だけだと、道が縦・横・斜めの直線をつないだ形になる）。
const ROAD_NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 1], [1, 2], [-2, 1], [-1, 2], [2, -1], [1, -2], [-2, -1], [-1, -2]] as const;
// 道筋を探す時に向きごとに引く値（ずれ・長さ・桂馬の間のマスのずれ）。探すループの中で毎回計算しない。
const ROAD_DX = Int8Array.from(ROAD_NB, (o) => o[0]), ROAD_DY = Int8Array.from(ROAD_NB, (o) => o[1]);
const ROAD_LEN = Float64Array.from(ROAD_NB, (o) => hypot(o[0], o[1]));
const ROAD_STEP = Int32Array.from(ROAD_NB, ([x, y]) => x + y * TW);
const ROAD_MID = Int32Array.from(ROAD_NB, ([x, y]) => Math.round(x / 2) + Math.round(y / 2) * TW);

/**
 * 点どうしを結ぶ組（i < j を i * 数 + j で）。どの点も近い二つと結び、離れた連結成分どうしは一番近い組で一つにつなぐ
 * （どの点からもたどってほかのどの点へも行ける）。点が三つまでなら、すべての組になる。
 */
function nearLinks(st: readonly { x: number; y: number }[]): Set<number> {
  const n = st.length, links = new Set<number>();
  const key = (i: number, j: number) => Math.min(i, j) * n + Math.max(i, j);
  const d = (i: number, j: number) => dist(st[i].x, st[i].y, st[j].x, st[j].y);
  for (let i = 0; i < n; i++) {
    const near = [...Array(n).keys()].filter((j) => j !== i).sort((a, b) => d(i, a) - d(i, b)).slice(0, 2);
    for (const j of near) links.add(key(i, j));
  }
  // 連結成分を一つに（一番近い組から、連結成分をまたぐ組を足す）。
  const root = [...Array(n).keys()];
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const k of links) root[find(k % n)] = find(Math.floor(k / n));
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  pairs.sort((p, q) => d(p[0], p[1]) - d(q[0], q[1]));
  for (const [i, j] of pairs) if (find(i) !== find(j)) { links.add(key(i, j)); root[find(i)] = find(j); }
  return links;
}

/** マスの階段の道筋を、角を落として等間隔に取り直す（両端はそのまま）。 */
function smoothPath(pts: { x: number; y: number }[], iters: number): { x: number; y: number }[] {
  let p = pts;
  for (let t = 0; t < iters; t++) {
    if (p.length < 3) break;
    const q: { x: number; y: number }[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      q.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

/** 生成した場所の言い伝え（特別な場所・歴史の場所）。 */
export interface SiteLore {
  lore: string;
  after: string;
  boss: string;
}

/** 世界を作る段（起動の画面が語りに使う。World.build が、この順に返す）。 */
export type WorldStage = 'land' | 'rivers' | 'biomes' | 'settle' | 'history' | 'roads' | 'things' | 'dead';

/**
 * 壺・木箱の偏り（§15 の 5。町が落ちた訳から）：pot は壺である確率、food・wood は壺に食料・木箱に木材が残る確率、amt は残る量。
 * 飢えた町の壺は空で、慌てて逃げた疫病の町には蓄えが残る。火に包まれた町では木箱が焼け、焼き物の壺が残る。
 * 見捨てられた町からは、持ち出せる物を持って出た。死者の群れに破られた町は、蓄えを抱えたまま落ちた。
 */
export interface CacheLean { pot: number; food: number; wood: number; amt: readonly [number, number] }
export const CACHE_LEAN: Record<FallCause | 'road', CacheLean> = {
  famine: { pot: 0.7, food: 0.08, wood: 0.5, amt: [1, 1] },
  plague: { pot: 0.55, food: 0.7, wood: 0.65, amt: [1, 3] },
  fire: { pot: 0.8, food: 0.35, wood: 0.15, amt: [1, 2] },
  abandoned: { pot: 0.45, food: 0.2, wood: 0.25, amt: [1, 2] },
  horde: { pot: 0.45, food: 0.55, wood: 0.6, amt: [1, 3] },
  // 道ばた：旅の荷を置いて逃げた跡。木箱が多い。
  road: { pot: 0.35, food: 0.45, wood: 0.5, amt: [1, 2] },
};

/**
 * 地面より持ち上げた台（聖都の聖域など）。見た目の高さだけで、歩く・当たるは平らなまま（render/lift.ts）。
 * raise は載る所（中心を含むより広い台、なければ地面のいちばん高い所）からの高さ。0 なら地面を平らにならすだけ。
 */
export interface Terrace { x: number; y: number; rot: number; w: number; d: number; raise: number }

/**
 * 物を置く時の距離判定。区間や物が候補に入るマスに先に登録して、置き場を試す時はそのマスだけを見る。
 * 従来どおり、区間の始点・物の中心から前後 pad マスまで。世界のすぐ外からも端のマスが見える。
 */
function placementBins<T>(size: number, pad: number) {
  const cols = Math.ceil(WORLD_W / size), rows = Math.ceil(WORLD_H / size), stride = cols + 2 * pad;
  const bins: (T[] | undefined)[] = new Array(stride * (rows + 2 * pad));
  const empty: T[] = [];
  return {
    add(item: T, ax: number, ay: number, bx: number, by: number, margin: number): void {
      const cx = clamp(Math.floor(ax / size), 0, cols - 1), cy = clamp(Math.floor(ay / size), 0, rows - 1);
      // 端数の誤差を見込んで 1 だけ広げ、最後は元の座標で判定する。
      const x0 = Math.max(cx - pad, Math.floor((Math.min(ax, bx) - margin - 1) / size));
      const x1 = Math.min(cx + pad, Math.floor((Math.max(ax, bx) + margin + 1) / size));
      const y0 = Math.max(cy - pad, Math.floor((Math.min(ay, by) - margin - 1) / size));
      const y1 = Math.min(cy + pad, Math.floor((Math.max(ay, by) + margin + 1) / size));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) (bins[x + pad + (y + pad) * stride] ??= []).push(item);
    },
    at(x: number, y: number): readonly T[] {
      const cx = Math.floor(x / size) + pad, cy = Math.floor(y / size) + pad;
      if (cx < 0 || cy < 0 || cx >= stride || cy >= rows + 2 * pad) return empty;
      return bins[cx + cy * stride] ?? empty;
    },
  };
}

/** 木・岩・崖などを置く時に、道から指定した距離より近いかを調べる。 */
export function propRoadTest(roads: { x: number; y: number }[][]) {
  const maxGap = 34; // 崖の物がいちばん道から離れる。
  const bins = placementBins<{ ax: number; ay: number; bx: number; by: number }>(128, 1);
  for (const road of roads) for (let i = 1; i < road.length; i++) {
    const a = road[i - 1], b = road[i];
    const seg = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
    bins.add(seg, a.x, a.y, b.x, b.y, maxGap);
  }
  return (x: number, y: number, m: 9 | 12 | 14 | 16 | typeof maxGap): boolean => {
    for (const { ax, ay, bx, by } of bins.at(x, y)) {
      if (x < Math.min(ax, bx) - m - 1 || x > Math.max(ax, bx) + m + 1 ||
          y < Math.min(ay, by) - m - 1 || y > Math.max(ay, by) + m + 1) continue;
      if (segDist(x, y, ax, ay, bx, by) < m) return true;
    }
    return false;
  };
}

export class World {
  readonly seed: number;
  readonly traits!: TraitId[];
  readonly mods!: WorldMods;
  readonly terrain!: Terrain;
  /** 崖の形（どこが段差か）。崖の物を置いた後に作る。 */
  cliffs!: CliffMap;
  readonly history!: History;
  readonly lore!: LoreRecord[];
  /** 場所 ID → 言い伝え。 */
  readonly siteLore = new Map<number, SiteLore>();
  readonly ground: Uint8Array;
  /** 町の跡の通りと広場として道の色に塗ったマスのうち、町の円の内の物（場面を置く間だけ使い、置いたら空にする）。 */
  private readonly townStreetCells = new Map<number, Set<number>>(); // 場所の番号 → マス
  readonly props: Prop[] = [];
  readonly sites: Site[] = [];
  /** 持ち上げた台。 */
  readonly terraces: Terrace[] = [];
  /** 廃村の瓦礫。 */
  readonly piles: Pile[] = [];
  /** 調べられる壺・木箱（世界のシードから決まる。調べたかは Game.cacheOpen）。 */
  readonly caches: Cache[] = [];
  /** 町の跡のレイアウト（通り・広場・聖堂の跡・区画。設計書 §15 の置き場所の決まり）。シードから決まり、保存しない。 */
  readonly towns: TownPlan[] = [];
  /** 場面と小物を寄せるアンカー（戸口・広場・祭壇など）。シードから決まり、保存しない。 */
  readonly anchors: Anchor[] = [];
  /** 場面（倒れた騎士・逃げ遅れた者など）の物と、置いた場面。シードから決まり、保存しない（設計書 §15 の置き場所の決まり 2）。 */
  readonly sceneItems: SceneItem[] = [];
  readonly scenes: PlacedScene[] = [];
  /** 最初からある集落の位置（0 番がプレイヤーの集落）。 */
  readonly starts: WorldStart[] = [];
  /** 聖都（設計書 §34）。置き場は最初の集落の後に、レイアウト（門の向き）は古い街道を引く前に決める。 */
  readonly holy!: HolyCity;
  /** 聖都の置き場（レイアウトを作る前。ほかの物の置き場は、これから離す）。 */
  private holyAt: { x: number; y: number } | null = null;
  private holyName = '';
  /** プレイヤーが最初に主人公の集落の位置（祭壇の強さの基準。設計書 §7）。 */
  readonly vx!: number;
  readonly vy!: number;
  /** 水の抜ける辺（設計書 §48）。 */
  readonly outlet!: Outlet;
  readonly rivers: River[] = [];
  readonly lakes: Lake[] = [];
  /** 水の縁までの距離の表。 */
  readonly water = new WaterField();
  /** 橋（道が川を渡る所）と浅瀬。 */
  readonly bridges: Bridge[] = [];
  readonly fords: Ford[] = [];
  /** 崩れた大橋の、浄化すると渡れる所（真ん中・橋の向き・半分の長さ）。 */
  brokenBridge: { x: number; y: number; ang: number; half: number; siteId: number } | null = null;
  /** 道筋を探す作業の配列（道を引く間だけ持つ。roadPath）。 */
  private roadBuf: { g: Float32Array; from: Int32Array; seen: Uint32Array; stamp: number; heap: Heap } | null = null;
  /** 生成した時点の物・場所・瓦礫の数（それより後ろは集落の陥落などで増えた物）。 */
  readonly genPropCount!: number;
  readonly genSiteCount!: number;
  readonly genPileCount!: number;
  readonly genCacheCount!: number;
  /** 地形と物から決まる通行状態（建物を除く）。 */
  readonly baseNav: Uint8Array;
  /** 建物を含めた通行状態。 */
  readonly nav: Uint8Array;
  /** マスごとの建物 ID（-1 はなし）。 */
  readonly navOwner: Int32Array;
  /** マスごとの、そのマスを塞いでいる物の番号（-1 はなし）。物を取り除いた時に、その物のマスだけを開け直すのに使う。 */
  readonly propCell: Int32Array;
  /** 建物の配置が変わるたびに増える。 */
  navVersion = 0;
  /** 門が開いた・閉じたたびに増える（アンデッドのフローフィールドを計算し直すため。住民の経路は求め直さない）。 */
  gateVersion = 0;
  /** 地形と物の通行（baseNav）が変わるたびに増える（陸のつながりを数え直すため。nav.ts）。 */
  baseVersion = 0;
  /**
   * 陸の連結成分のラベル付け（nav.ts の landLabels）を数えた後に開いた・塞がったマス。ラベル付けはそのマスのまわりだけを直す（木一本で地図全体を数え直さない）。
   * landNoted は、baseVersion がここまで上がった分の変わったマスは、すべてこの二つに書いてあることを示す値。
   * マスを書かずに baseVersion だけを上げると（地図全体を作り直した時など）landNoted と合わなくなり、ラベル付けは初めから数え直す。
   */
  landOpened: number[] = [];
  landBlocked: number[] = [];
  landNoted = -1;
  /** 地面のテクスチャを焼き直す範囲（描画が拾う）。 */
  groundDirty: { x0: number; y0: number; x1: number; y1: number }[] = [];
  private roads: { x: number; y: number }[][] = [];
  /** 古い街道（設計書 §52）。今の道のネットワーク（roads）には入れない。 */
  readonly oldRoads: { x: number; y: number }[][] = [];
  /** 川の様子（Game が毎朝決める）。 */
  riverMode: RiverMode = 'normal';
  /** 雪で歩みが重い（Game が毎朝決める）。 */
  snowMul = 1;
  /** 穢れの広がり（浄化していない祭壇のまわりの黒い地面）。Game が毎朝決める。 */
  blights: { x: number; y: number; r: number; site: number }[] = [];
  /** 穢れの入らない所（生きている集落の柵の内側。聖堂の灯が退ける）。Game が毎朝決める。 */
  blightSafe: { x: number; y: number; r: number }[] = [];
  /** 焦げた地面と、草が戻っていく跡（Game が持ち、保存する）。 */
  scorches: Scorch[] = [];
  /** 行方知れずの騎士の最期の野営地（結末が「起き上がった」の世界だけ）。 */
  camp: { x: number; y: number } | null = null;
  /** 浄化で直した崩れた大橋のグリッド（再び穢れたら元に戻す）。 */
  private bridgeCells: number[] = [];
  /**
   * 世界の端を除いた、水と浅瀬のマス（左上から順。川の様子を変えるたびに地図全体をなめないためのキャッシュ）。
   * 初めて要った時に作り、水のマスが変わったら（大橋を直す・崩す）捨てる。
   */
  private riverCells: Int32Array | null = null;
  /** 水のマスのうち、物がかかったことのある所。水が塞ぐ間は propCell が -1 でも、引いた時に物を調べ直す。 */
  private readonly riverObstacles = new Set<number>();
  /**
   * 地図全体を作り直す時に使う、崖の帯のマスを測った結果（マスごとに、塞ぐ等高線の番号。0x7f はまだ測っていない、-1 は塞がない）。
   * 隣り合う崖の物の届く所は大きく重なり、同じマスを物の数だけ測り直していた。測る値は地形（作った後は変わらない）と、
   * 崖の物の場所・等高線・片付けだけで決まるので、それが前に作り直した時と同じ（cliffMemoKey）なら、次に作り直す時も使い回す。
   * 作り直す間（cliffMemoOn）のほかは使わない（片付けた直後のまわりだけの直しは、変わった崖のそばを測り直す）。
   */
  private cliffMemo: Int8Array | null = null;
  private cliffMemoKey = '';
  private cliffMemoOn = false;

  /**
   * シードから世界を作る。`stepwise` の時は作らずに返すので、`build()` を最後まで回して作る
   * （起動の画面が、段ごとに語りを描き直しながら作るため。作る物と順は同じ）。
   */
  constructor(seed: number, stepwise = false) {
    this.seed = seed;
    this.ground = new Uint8Array(GRID_W * GRID_H);
    this.baseNav = new Uint8Array(GRID_W * GRID_H);
    this.nav = new Uint8Array(GRID_W * GRID_H);
    this.navOwner = new Int32Array(GRID_W * GRID_H).fill(-1);
    this.propCell = new Int32Array(GRID_W * GRID_H).fill(-1);
    if (!stepwise) for (const _ of this.build()) { /* 一気に作る */ }
  }

  /**
   * 世界を原因から結果の順に作る。次の段に入る前に、その段の名を返す（起動の画面の語り）。
   * 作り終える前の世界は使わない。読み取り専用の値は、ここで一度だけ書く。
   */
  *build(): Generator<WorldStage> {
    const self = this as { -readonly [K in keyof World]: World[K] };
    const seed = this.seed;
    const rng = new Rng(seed);
    // 1. 世界の性格。
    yield 'land';
    self.traits = rollTraits(new Rng(seed ^ 0x7a1c3));
    self.mods = modsOf(this.traits);
    // 2. 高さ → 川 → 湿り気 → 土地の種類。
    self.terrain = new Terrain(seed, this.mods);
    yield 'rivers';
    this.genRivers(rng);
    yield 'biomes';
    this.terrain.classify((x, y) => Math.max(0, this.water.at(x, y)));
    // 3. 最初の集落。
    yield 'settle';
    const home = this.pickHome(rng);
    self.vx = home.x;
    self.vy = home.y;
    this.starts.push(home);
    // 聖都はほかの集落より先に置く（そばに村が寄り、ほかの場所はまわりの人の土地を避ける）。ほかの生成に影響しないよう、別の乱数で。
    this.holyAt = this.pickHoly(new Rng(seed ^ 0x601e5));
    this.genStarts(rng);
    // 4. 始まる前の歴史と、そこから生まれた場所。
    yield 'history';
    self.history = this.genHistory(new Rng(seed ^ 0x51ab7));
    // 5. 特別な場所。
    this.genSpecials(new Rng(seed ^ 0x3e9d1));
    self.lore = loreRecords(this.history);
    for (const s of this.sites) {
      const l = this.loreOf(s);
      if (!l || s.kind !== 'special') continue;
      this.lore.push({ id: `special:${s.id}`, title: s.name, text: l.lore });
    }
    for (const s of this.sites) {
      const l = this.loreOf(s);
      if (l) this.lore.push({ id: `after:${s.id}`, title: `${s.name}（浄化の後）`, text: l.after });
    }
    // 6. 道・地面・物。
    yield 'roads';
    this.planHoly(new Rng(seed ^ 0x601e6));
    this.roads = this.genRoads();
    // 町の跡のレイアウト（道が入ってくる向きから通りを引く）。ほかの生成に影響しないよう、別の乱数で。
    this.planTowns(new Rng(seed ^ 0x40b3a1));
    // 渡し場へ下りる道は町の円の外の川べりへも出るので、世界の道と同じく地面を踏み固め、木や岩を生やさない。
    // 道のネットワーク（this.roads）には入れない（集落どうしを結ぶ道ではない）。
    // 道は点を細かく並べる（物の置き場の道の近さは、点の近くの道だけを引くので、長い一区間の遠い所を見落とした）。
    const lanes = this.towns.flatMap((t) => t.lane.map((l) => {
      const n = Math.max(1, Math.ceil(hypot(l.bx - l.ax, l.by - l.ay) / 32));
      return Array.from({ length: n + 1 }, (_, k) => ({ x: l.ax + ((l.bx - l.ax) * k) / n, y: l.ay + ((l.by - l.ay) * k) / n }));
    }));
    this.paintGround([...this.roads, ...lanes], this.oldRoads);
    yield 'things';
    this.genProps(rng, [...this.roads, ...lanes, ...this.oldRoads]);
    this.genPiles(new Rng(seed ^ 0x77e15a));
    // 壺と木箱。ほかの生成に影響しないよう、別の乱数で。
    this.genCaches(new Rng(seed ^ 0x2c0f3e));
    // 場面。ほかの生成に影響しないよう、別の乱数で。
    this.genScenes(new Rng(seed ^ 0x5ce4e5));
    this.townStreetCells.clear();
    // 7. 行方知れずの騎士の結末と、最期の野営地（設計書 §19）。ほかの生成に影響しないよう、別の乱数で。
    yield 'dead';
    this.genMissingEnd(new Rng(seed ^ 0x6d15c4));
    this.lore.push(...missingLore(this.history));
    const mrec = this.lore.find((r) => r.id === 'missing');
    if (mrec && this.camp) mrec.text += `${this.history.originName}へ向かう道の半ばで、野営の火を見たという者がいる。夜になると、その辺りを鎧の音が歩くとも。`;
    else if (mrec && this.history.knights.some((k) => k.end === 'origin')) mrec.text += `${this.history.originName}の穢れが、ある夜を境に少しだけ弱まったという。`;
    self.genPropCount = this.props.length;
    self.genSiteCount = this.sites.length;
    self.genPileCount = this.piles.length;
    self.genCacheCount = this.caches.length;
    this.rebuildBaseNav();
  }

  // ---- 水の流れ（設計書 §48） ----

  private genRivers(rng: Rng): void {
    // 水の抜ける辺を開けてから、低い所を満たす流れで川と湖を作る（water.ts）。
    const self = this as { -readonly [K in keyof World]: World[K] };
    const t = this.terrain;
    const o = chooseOutlet((x, y) => t.hAt(x, y), rng);
    self.outlet = o;
    t.openOutlet(o.edge, o.a0, o.a1);
    const { rivers, lakes, comp, hFlow } = genWater(t.h, t.m, o, this.seed, { wet: this.mods.wet });
    this.rivers.push(...rivers);
    this.lakes.push(...lakes);
    this.water.build(this.rivers, this.lakes, hFlow, comp);
  }

  /**
   * 柵の一区画（集落の真ん中 (sx, sy)・区画の真ん中 (px, py)・柵の向き rot）の下の地面（設計書 §55）。
   * 'open'：柵の長さの全体が深い水か崖の上（柵を立てない）。'cliff'：一部が崖にかかる（岩肌に柵が重なるので、その線にはしない）。
   * 'reach'：輪の内から建てに立つ所がない（fenceWorkSpot）。'wall'：立てる（一部が深い水にかかっても、端が水に入るだけ）。
   */
  fenceSeg(sx: number, sy: number, px: number, py: number, rot: number): 'open' | 'cliff' | 'reach' | 'wall' {
    const half = (palisadeHalf ||= BUILD_DEFS.palisade.w / 2), c = Math.cos(rot), sn = Math.sin(rot);
    let all = true, cliff = false;
    for (let k = -2; k <= 2; k++) {
      const x = px + (c * half * k) / 2, y = py + (sn * half * k) / 2;
      if (!this.noFenceAt(x, y)) all = false;
      else if (this.cliffs?.onBand(x, y, 0)) cliff = true;
    }
    if (all) return 'open';
    if (cliff) return 'cliff';
    return this.fenceWorkSpot(sx, sy, px, py, rot) ? 'wall' : 'reach';
  }

  /**
   * 柵の一区画を建てに立つ所：柵の長さに沿って真ん中から順に、柵の上が陸（深い水・崖でない）で、そこから輪の内へ FENCE_WORK 入った所も陸の点。
   * 真ん中が深い水にかかる柵は、陸にかかる端の内から建てる。なければ null。
   */
  fenceWorkSpot(sx: number, sy: number, px: number, py: number, rot: number): { x: number; y: number } | null {
    const half = (palisadeHalf ||= BUILD_DEFS.palisade.w / 2), c = Math.cos(rot), sn = Math.sin(rot);
    for (const k of [0, -1, 1, -2, 2]) {
      const x = px + (c * half * k) / 2, y = py + (sn * half * k) / 2;
      const l = hypot(x - sx, y - sy) || 1, wx = x - ((x - sx) / l) * FENCE_WORK, wy = y - ((y - sy) / l) * FENCE_WORK;
      if (!this.noFenceAt(x, y) && !this.noFenceAt(wx, wy)) return { x: wx, y: wy };
    }
    return null;
  }

  /** 中心 (x, y)・半径 r の丸い柵の輪が、どの区画も立てられるか立てない所か（崖にかかる・建てに立てない区画がない）。 */
  ringFits(x: number, y: number, r: number): boolean {
    for (const sg of lineOf({ x, y, ringRadii: [r], ringLv: 0 } as Settlement, 0)) {
      const k = this.fenceSeg(x, y, x + Math.cos(sg.a) * sg.r, y + Math.sin(sg.a) * sg.r, sg.rot);
      if (k === 'cliff' || k === 'reach') return false;
    }
    return true;
  }

  /** 柵を立てない所か：ふだん渡れない深さの水と、崖の帯の上（設計書 §55）。浅瀬には立てる。 */
  noFenceAt(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return false;
    const k = this.cellOf(x, y);
    if (this.ground[k] === G_WATER && this.cellBlocks(k, 'normal')) return true;
    return !!this.cliffs?.onBand(x, y, 0);
  }

  /** 水の縁からの距離（水の中は負。川・湖とも）。 */
  waterEdge(x: number, y: number): number {
    return this.water.at(x, y);
  }

  /** 足元の水の深さ（描画の水際の線から水の中へ測る。陸・浅瀬・橋・凍った水の上は 0）。 */
  wadeDepth(x: number, y: number): number {
    if (this.water.dry[this.cellOf(x, y)]) return 0;
    const e = this.water.at(x, y);
    if (e >= 0 || this.riverMode === 'frozen' || this.onIce(x, y, e)) return 0;
    // 浅い所（州・湖の浅い岸・川の流れ込む口）は歩いて入れる。増水の時は浅い所も深い。夏の渇水の間は広がる。
    if (this.water.shoalAt(x, y) > shoalWalk(this.riverMode)) return 0;
    // 浅瀬と橋のマスと、その隣（浅瀬と橋の両の岸の水際）は渡る所なので、水の上でも深さを数えない。
    const k = this.cellOf(x, y), gr = this.ground;
    for (let dy = -GRID_W; dy <= GRID_W; dy += GRID_W)
      for (let dx = -1; dx <= 1; dx++) {
        const g = gr[k + dx + dy];
        if (g === G_FORD || g === G_BRIDGE) return 0;
      }
    return -e;
  }

  /**
   * 足が水に浸かる深さ（0..1。陸・橋・凍った水の上は 0）。浅い所の奥ほど深く、歩く速さと足の沈む描画が読む。
   * 浅瀬は川を渡る所なので、真ん中でも膝の下ほど。
   */
  soakAt(x: number, y: number): number {
    if (this.riverMode === 'frozen' || this.water.dry[this.cellOf(x, y)]) return 0;
    const e = this.water.at(x, y);
    if (e >= 0 || this.onIce(x, y, e)) return 0;
    const g = this.ground[this.cellOf(x, y)];
    if (g === G_BRIDGE) return 0;
    const sw = Math.min(SHOAL_WALK, shoalWalk(this.riverMode)), sa = this.water.shoalAt(x, y);
    const s = g === G_FORD ? 0.5 : 1 - Math.max(0, sa - sw) / (1 - sw) * 0.5;
    // 夏に干上がった州の上は濡れない（描画の州の縁の揺れの幅でなじませる：render/shore の dryBarColor）。
    const dry = this.riverMode === 'low' && g !== G_FORD ? Math.max(0, Math.min(1, (SHOAL_DRY + 0.06 - sa) / 0.12)) : 1;
    return Math.min(1, -e / 6) * s * dry;
  }

  /** 水の中を歩く速さの倍率（膝まで浸かると 7 割。水際に足がかかる程度では落ちない）。 */
  wadeSpeed(x: number, y: number): number {
    return 1 - 0.3 * Math.min(1, this.soakAt(x, y) * 2);
  }

  /** マス k を水が塞ぐか（浅い水のマスは、増水の時だけ塞ぐ。夏の渇水の間は浅い所が広がる。凍り始めの間は岸の縁の氷の上を歩ける）。 */
  cellBlocks(k: number, mode: RiverMode = this.riverMode): boolean {
    const g = this.ground[k];
    if (g === G_WATER && this.water.shoal[k] > Math.min(SHOAL_WALK, shoalWalk(mode))) return mode === 'flood';
    if (g === G_WATER && mode === 'icing') {
      const depth = -this.water.edge[k];
      if (depth < this.iceBeyond(k, depth)) return false;
    }
    return this.waterBlocks(g, mode);
  }

  /**
   * 凍り始めの間に、マス k の水が岸から凍っている深さ（水際から測る。0 は凍らない）。
   * 川は川幅の半分まで凍るが、流れの残る真ん中の帯は ICE_OPEN より狭くしない（細い流れは凍らないまま）。湖は岸から LAKE_ICE まで。
   * 二つの水が出会う所（支流の口・並んで流れる川の寄った所・湖の口）は凍らない（片方の岸の氷が、もう片方の流れを塞いで渡れてしまわないように）。
   */
  iceDepth(k: number): number {
    return this.iceBeyond(k, 0);
  }

  /** 氷が水際から depth を越えていれば、その深さを返す。届き得ないマスは周りの水との合流を調べない。 */
  private iceBeyond(k: number, depth: number): number {
    const near = this.water.near, nr = near[k];
    if (nr === 0x7fffffff) return 0;
    const id = nr < 0 ? nr : nr >> 16;
    let limit = LAKE_ICE;
    if (nr >= 0) {
      const w = this.rivers[id]?.pts[nr & 0xffff]?.w ?? 0;
      limit = Math.max(0, Math.min(w * 0.5, w - ICE_OPEN));
    }
    if (limit <= depth || limit === 0) return 0;
    const gr = this.ground;
    for (let r = 1; r <= ICE_MEET; r++)
      for (let i = 0; i < NEIGHBORS8.length; i++) {
        const j = k + NEIGHBORS8[i] * r;
        if (j < 0 || j >= near.length || gr[j] !== G_WATER) continue;
        const o = near[j];
        if (o !== 0x7fffffff && (o < 0 ? o : o >> 16) !== id) return 0;
      }
    return limit;
  }

  /** (x, y) の水が、凍り始めの岸の縁の氷か（凍り始めの間だけ。e は水際からの距離で、水の中は負）。 */
  onIce(x: number, y: number, e = this.water.at(x, y)): boolean {
    return this.riverMode === 'icing' && e < 0 && -e < this.iceBeyond(this.cellOf(x, y), -e);
  }

  /**
   * (fx, fy) から (x, y) へ足を出せるか。歩けるマスは真ん中で水か陸かを決めるので、水際のマスの端は水の上にかかる。
   * マスより細かく、描画の水際を少し越えた所で止める（水の中まで歩き込んで見えないように）。
   */
  canWade(fx: number, fy: number, x: number, y: number): boolean {
    // 入ってしまっている者（よそから押し込まれた・旅の道が水際の角を切った）は、今より深くならない向きへは動ける（止まって出られなくならない）。
    const d = this.wadeDepth(x, y);
    return d <= WADE || d <= this.wadeDepth(fx, fy);
  }

  /**
   * 水際で足を止められた時の、水際に沿った一歩（(dx, dy) を水際の線の向きへ投影したもの。投影した先も水に入りすぎるなら null）。
   * 道は歩けるマスの真ん中をつなぐので、水際のマスを通る道は、横と縦に分けて動くと水の上へはみ出して止まることがある。
   */
  shoreSlide(x: number, y: number, dx: number, dy: number): { x: number; y: number } | null {
    const gx = this.water.at(x + 2, y) - this.water.at(x - 2, y), gy = this.water.at(x, y + 2) - this.water.at(x, y - 2);
    const gl = hypot(gx, gy);
    if (gl < 1e-6) return null;
    const tx = -gy / gl, ty = gx / gl, s = dx * tx + dy * ty;
    // 投影した一歩は少し陸の側へ寄せる（水際の線に沿うだけだと、曲がった水際では少しずつ水へ入る）。
    const nx = x + tx * s + (gx / gl) * Math.abs(s) * 0.3, ny = y + ty * s + (gy / gl) * Math.abs(s) * 0.3;
    return Math.abs(s) > 1e-6 && this.canWade(x, y, nx, ny) ? { x: nx, y: ny } : null;
  }

  /** (x, y) のそばの川の点（川の番号と点の番号。湖と、水から遠い所は null）。 */
  riverNear(x: number, y: number): { river: number; i: number } | null {
    return this.water.nearPt(this.rivers, x, y);
  }

  biomeAt(x: number, y: number): Biome {
    return this.terrain.biomeAt(x, y);
  }

  /** 集落を置ける場所か（川から離れ、世界の端から離れ、古戦場でない）。 */
  /** 集落を開ける所か。集落は小さな輪から始まるので、その広さで見る（広げる時は柵の線が水や崖にかからないかを見る）。 */
  settlementRoom(x: number, y: number, dry = RING_RADII[0] + 40): boolean {
    const r0 = RING_RADII[0];
    const m = r0 + 80;
    if (x < m || y < m || x > WORLD_W - m || y > WORLD_H - m) return false;
    if (this.terrain.biomeAround(x, y, r0) === B_BATTLE) return false;
    // 輪を広げきっても、柵が聖都の市壁に届かない所。
    if (this.nearHoly(x, y, RING_R + 60)) return false;
    return this.waterEdge(x, y) > dry;
  }

  /**
   * 集落をここに開くと、どれだけ坂にかかるか（等高線一本ぶんの段が 1）。置き場の点から引く、ゆるい好みに使う。
   * 開く時に決まった所に建つ物（聖堂・掲示板・井戸・最初の家）は置き場でしか坂から外せないので重く、輪の縁は建物の置き場（findSpot）でも避けられるので軽く見る。
   * 高地には輪がまるごと平らな所がほとんどないので、平らでない所を除くのではなく、坂の少ない所へ寄せるだけにする。
   */
  slopeCost(x: number, y: number): number {
    const t = this.terrain, levels = t.cliffLevels;
    const rise = (cx: number, cy: number, r: number, step: number): number => {
      let lo = Infinity, hi = -Infinity;
      for (let dy = -r; dy <= r; dy += step)
        for (let dx = -r; dx <= r; dx += step) {
          if (dx * dx + dy * dy > r * r) continue;
          const h = rampLift(t, levels, cx + dx, cy + dy);
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
      return hi - lo;
    };
    return (rise(x + SLOPE_CORE_DX, y + SLOPE_CORE_DY, SLOPE_CORE_R, 20) + rise(x, y, RING_RADII[0], 25) * SLOPE_RING_W) / CLIFF_RISE;
  }

  /**
   * 集落の門の前が水から離れているか。始まりの三つの集落は満たす所を先に選び（なければ濡れた所も使う）、開拓で空いた土地に開く集落は満たす所にだけ開く。
   * 東西の門ごとに、いまの門から輪を広げた先の門を通り、道筋を探し始める一番外の門の外の点まで（genRoads の道もこの線をたどる）。
   * そこが水の中だと、道は門とつながらずに水から始まる。道を引かない開拓の集落では、そこが一番外の門を出てすぐの所になる。
   */
  gateFrontDry(x: number, y: number): boolean {
    const lvs = RING_RADII.map((_, lv) => makeGates(x, y, lv)), last = lvs.length - 1;
    for (let j = 0; j < 2; j++) {
      const outer = lvs[last][j], ox = Math.cos(outer.angle), oy = Math.sin(outer.angle);
      // 門を出た道は、門から ROAD_IN 離れる前に曲がり始める（行き先の向きへ）。曲がった先が水に掛からないよう、門のまわりも見る。
      if (this.waterEdge(outer.x, outer.y) < ROAD_IN + GATE_DRY * 2) return false;
      const line = [...lvs.map((g) => g[j]), { x: outer.x + ox * (ROAD_OUT + GATE_DRY), y: outer.y + oy * (ROAD_OUT + GATE_DRY) }];
      line.splice(last, 0, { x: outer.x - ox * ROAD_IN, y: outer.y - oy * ROAD_IN });
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], n = Math.ceil(dist(a.x, a.y, b.x, b.y) / 8);
        for (let t = 0; t <= n; t++) if (this.waterEdge(a.x + ((b.x - a.x) * t) / n, a.y + ((b.y - a.y) * t) / n) < GATE_DRY) return false;
      }
    }
    return true;
  }

  // ---- 聖都（設計書 §34） ----

  /** (x, y) が聖都の市壁のいちばん外から m の内か（聖都を置く前は、どこも内でない）。 */
  nearHoly(x: number, y: number, m: number): boolean {
    const h = this.holyAt;
    return !!h && Math.abs(x - h.x) < HOLY_WALL + m && dist(x, y, h.x, h.y) < HOLY_WALL + m;
  }

  /**
   * 聖都の置き場：始まりの集落から遠い（聖都は遠くでまだ持ちこたえている。§34）、水の入らない平らな農地を好む。
   * 一つの世界に必ず一つ置く（どこも濡れていれば、いちばん濡れの少ない所）。
   */
  private pickHoly(rng: Rng): { x: number; y: number } {
    const edge = HOLY_WALL + HOLY_LAND * 0.6;
    // 始まりから十分に遠い所がなければ（狭い世界）、試した中でいちばん遠い所。
    let best: { x: number; y: number } | null = null, bs = -Infinity, far = { x: this.vx, y: this.vy }, fd = -1;
    for (let t = 0; t < 2400; t++) {
      const x = rng.range(edge, WORLD_W - edge), y = rng.range(edge, WORLD_H - edge);
      const dh = dist(x, y, this.vx, this.vy);
      if (dh < 2800) { if (dh > fd) { fd = dh; far = { x, y }; } continue; }
      let s = rng.range(0, 1) + Math.min(dh, 6000) / 2000;
      // 市壁の内まで水が入る所は、ほかに置ける所がない時だけ。
      const dry = this.waterEdge(x, y) - HOLY_WALL - 40;
      if (dry < 0) s -= 6 - dry / 100;
      const { biome, share } = this.terrain.biomeShare(x, y, HOLY_WALL);
      if (biome === B_FARM) s += 1.5 * share;
      else if (biome === B_ASH || biome === B_SWAMP) s -= 1.5;
      if (s <= bs) continue;
      s -= this.holySlope(x, y);
      if (s > bs) { bs = s; best = { x, y }; }
    }
    return best ?? far;
  }

  /** 聖都の円の中の坂（等高線一本ぶんの段が 1。崖の等高線が市壁の内を通る所を嫌う）。 */
  private holySlope(x: number, y: number): number {
    const t = this.terrain, levels = t.cliffLevels, r = HOLY_WALL + 40;
    let lo = Infinity, hi = -Infinity;
    for (let dy = -r; dy <= r; dy += 55)
      for (let dx = -r; dx <= r; dx += 55) {
        if (dx * dx + dy * dy > r * r) continue;
        const h = rampLift(t, levels, x + dx, y + dy);
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
    return ((hi - lo) / CLIFF_RISE) * 3;
  }

  /**
   * 聖都のレイアウト。本門は、いちばん近い昔の町（いちばん大事な街道の来る向き）へ向ける。
   * 聖域の台（見た目の高さだけ）を足す。
   */
  private planHoly(rng: Rng): void {
    const at = this.holyAt!, self = this as { -readonly [K in keyof World]: World[K] };
    const near = this.history.towns.slice().sort((a, b) => dist(a.x, a.y, at.x, at.y) - dist(b.x, b.y, at.x, at.y))[0];
    const main = near ? Math.atan2(near.y - at.y, near.x - at.x) : rng.range(0, Math.PI * 2);
    const plan = planHolyCity(rng, at.x, at.y, HOLY_R, main, { ok: (x, y) => this.waterEdge(x, y) > 24, lot: cityLot }, 'holding');
    self.holy = { x: at.x, y: at.y, name: `聖都${this.holyName}`, plan };
    this.terraces.push(...plan.decks);
  }

  /**
   * (tx, ty) から来る道の入る聖都の門：その向きにいちばん近い門。pt は門の外の道の端、inner は門の内（市壁の内の通りへ）。
   */
  holyGate(tx: number, ty: number): { pt: { x: number; y: number }; inner: { x: number; y: number }[] } {
    const h = this.holy, a = Math.atan2(ty - h.y, tx - h.x);
    const off = (g: { a: number }) => Math.abs(Math.atan2(Math.sin(g.a - a), Math.cos(g.a - a)));
    const g = h.plan.gates.reduce((m, o) => (off(o) < off(m) ? o : m));
    const ux = Math.cos(g.a), uy = Math.sin(g.a);
    return { pt: { x: g.x + ux * HOLY_GATE_OUT, y: g.y + uy * HOLY_GATE_OUT }, inner: [{ x: g.x - ux * ROAD_IN, y: g.y - uy * ROAD_IN }] };
  }

  /** 聖都の市壁の線の、中心から向き a への半径。 */
  holyWallR(a: number): number {
    const w = this.holy.plan.wall, n = w.length;
    const i = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
    return dist(w[i].x, w[i].y, this.holy.x, this.holy.y);
  }

  /** (x, y) が聖都の市壁の内（pad だけ内へ寄せた線の内）か。 */
  inHoly(x: number, y: number, pad = 0): boolean {
    const h = this.holy;
    if (!h || Math.abs(x - h.x) > HOLY_WALL || Math.abs(y - h.y) > HOLY_WALL) return false;
    return dist(x, y, h.x, h.y) < this.holyWallR(Math.atan2(y - h.y, x - h.x)) - pad;
  }

  // ---- 最初の集落 ----

  /**
   * プレイヤーの集落：土地を先に引く（荒れた農地・深い森・高地の縁・沼の縁。出やすさ 3・3・2・2。§18）。
   * 中央寄りの、水から遠すぎない所。その土地に置けなければ次の土地、最後は農地。
   */
  private pickHome(rng: Rng): WorldStart {
    const lands: Biome[] = [];
    const bag: [Biome, number][] = [[B_FARM, 3], [B_FOREST, 3], [B_HIGH, 2], [B_SWAMP, 2]];
    while (bag.length) {
      const b = weighted(rng, bag);
      lands.push(b);
      bag.splice(bag.findIndex((o) => o[0] === b), 1);
    }
    if (lands[lands.length - 1] !== B_FARM) lands.push(B_FARM);
    const nearRng = new Rng(this.seed ^ 0x3a7e1);
    // 門の前が水に掛かる所は、どの土地にも置けなかった時だけ使う（世界の真ん中へ何も見ずに置くよりよい）。
    let wet: WorldStart | null = null, ws = -1e9;
    for (const want of lands) {
      let best: WorldStart | null = null, bs = -1e9;
      const edge = want === B_HIGH || want === B_SWAMP;
      for (let t = 0; t < 700; t++) {
        const x = WORLD_W * 0.5 + rng.range(-1300, 1300), y = WORLD_H * 0.5 + rng.range(-600, 600);
        if (!this.settlementRoom(x, y, WATER_CORE)) continue;
        const { biome: b, share } = this.terrain.biomeShare(x, y, RING_R);
        if (b !== want) continue;
        // 農地と森はまとまった土地の中。高地と沼は「縁」：柵の内はその土地で、すぐ外にほかの土地がある。
        if (!edge && this.terrain.biomeAround(x, y, RING_R + 80) !== b) continue;
        if (edge && share < 0.6) continue;
        // 生業に合う地形の縁（川べり・水辺・崖を背に）を好む（設計書 §55）。森は狩人の里が多いので寄せず、たまたま川べりなら木こりの村になる。
        // 水辺に寄せた集落のほかは、柵の輪が水から離れた所（settlementRoom の既定）。乱数を引く前に除く（寄せない集落の置き場を変えない）。
        const e = this.edgeAt(x, y, b, 0), dry = this.settlementRoom(x, y);
        if (!e && !dry) continue;
        // 水から離れていない（今までは除いていた）所の点は別の乱数で引く（世界の生成の乱数の進みを、寄せない世界で変えない）。
        let s = (dry ? rng : nearRng).range(0, 1);
        const rd = this.waterEdge(x, y);
        if (rd < 1100) s += 1.5;
        s -= dist(x, y, WORLD_W / 2, WORLD_H / 2) / 900;
        // 灰の荒野がすぐそばにない（始まりが苦しすぎないように）。
        const around = this.terrain.biomeAround(x, y, 520);
        if (around === B_ASH) s -= 3;
        if (!edge && (around === B_SWAMP || around === B_HIGH)) s -= 1;
        if (edge) {
          // 縁なので、少し外に農地か森があるとよい。
          const out = this.terrain.biomeAround(x, y, 640);
          if (out === B_FARM || out === B_FOREST) s += 1;
        }
        if (e && b !== B_FOREST) s += EDGE_BONUS;
        // 平らな所を少し好む（坂の一段が、中心から 900 遠いのと同じくらい）。土地は先に引いたので、土地の出やすさは変わらない。
        // 測るのが重いので、引く前でも今までの一番（濡れた所の一番も）に届かない所は測らない。
        if (s <= bs && s <= ws) continue;
        s -= this.slopeCost(x, y);
        // 門の前は乱数を引いた後に見る（前に除くと乱数の進みが変わり、ほかの世界まで変わる）。濡れた所も点で比べて最後の手に取っておく。
        if (!e && !this.gateFrontDry(x, y)) { if (s > ws) { ws = s; wet = { x, y, biome: b }; } continue; }
        if (s > bs) { bs = s; best = { x, y, biome: b, ...e }; }
      }
      if (best) return best.edge || best.biome === B_FOREST ? best : this.fitEdge(best, 0, () => true);
    }
    if (wet) return wet.biome === B_FOREST ? wet : this.fitEdge(wet, 0, () => true);
    const x = WORLD_W * 0.5, y = WORLD_H * 0.5;
    return { x, y, biome: this.terrain.biomeAround(x, y, RING_R) };
  }

  private genStarts(rng: Rng): void {
    // ほかに二つ（騎士のいる、柵の輪が閉じた集落・騎士のいない小屋だけの集落）。設計書 §14。
    // プレイヤーの集落とは別の土地を選び、最初の旅で違いが見えるようにする（§17）。
    // 広い世界では面積に合わせて増やし、増えた分は世界の空いた所に散らす（プレイヤーの近くに固めない）。
    // 増やした分のうち二つは、聖都のまわりの人の土地に寄せる（聖都に寄りかかって暮らす小さな村。§34）。
    const spread = this.mods.startSpread;
    const count = Math.round(2 * AREA_K), h = this.holyAt, nearRng = new Rng(this.seed ^ 0x3a7e2);
    for (let n = 0; n < count; n++) {
      let best: WorldStart | null = null, bs = -1e9;
      const cands: (WorldStart & { s: number })[] = [];
      const toHoly = !!h && count >= 2 + HOLY_VILLAGES && n >= 2 && n < 2 + HOLY_VILLAGES;
      // 騎士のいる柵の村（setupWorld で、聖都の村を除いて代わる代わる）は二段目の輪から始まる。
      const lv = !toHoly && (this.starts.length - 1) % 2 === 0 ? 1 : 0;
      for (let tries = 0; tries < 700; tries++) {
        let x: number, y: number;
        if (toHoly) {
          const a = rng.range(0, Math.PI * 2), d = HOLY_WALL + rng.range(RING_R + 80, HOLY_LAND - 80);
          x = h.x + Math.cos(a) * d; y = h.y + Math.sin(a) * d;
        } else if (n < 2) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(1100, 1800) * spread;
          x = this.vx + Math.cos(a) * d; y = this.vy + Math.sin(a) * d * 0.6;
        } else {
          x = rng.range(SITE_EDGE, WORLD_W - SITE_EDGE); y = rng.range(SITE_EDGE, WORLD_H - SITE_EDGE);
        }
        if (!this.settlementRoom(x, y, WATER_CORE)) continue;
        if (dist(x, y, this.vx, this.vy) < 1100) continue;
        // 聖都のまわりの人の土地は、聖都に寄せた村のほかには開かない。
        if (!toHoly && this.nearHoly(x, y, HOLY_LAND + RING_R)) continue;
        const gap = this.starts.reduce((m, o) => Math.min(m, dist(o.x, o.y, x, y)), Infinity);
        if (gap < (toHoly ? 650 : 1050 * spread)) continue;
        const b = this.terrain.biomeAround(x, y, RING_R);
        // 生業に合う地形の縁か（設計書 §55。聖都の村は聖都の畑に寄せるので見ない）。好むのは土地を決めた後（下）。
        // 水辺に寄せた集落のほかは、柵の輪が水から離れた所（settlementRoom の既定）。乱数を引く前に除く（寄せない集落の置き場を変えない）。
        const e = toHoly ? null : this.edgeAt(x, y, b, lv), dry = this.settlementRoom(x, y);
        if (!e && !dry) continue;
        // 水から離れていない（今までは除いていた）所の点は別の乱数で引く（世界の生成の乱数の進みを、寄せない世界で変えない）。
        let s = (dry ? rng : nearRng).range(0, 1);
        // 増えた分は、ほかの集落から遠い所ほど好む（世界の隅々に人の住む所がある）。聖都の村は、聖都の畑の続く農地を好む。
        if (toHoly) s += b === B_FARM ? 2 : 0;
        else if (n >= 2) s += Math.min(gap, 3000) / 1000;
        if (!toHoly && !this.starts.some((o) => o.biome === b)) s += 3;
        if (b === B_BATTLE) s -= 10;
        // 門の前が水に掛かる所は、ほかに置ける所がない時だけ（集落の数を欠かさない）。
        if (!e && !this.gateFrontDry(x, y)) s -= 100;
        cands.push({ x, y, biome: b, ...e, s });
        if (s > bs) { bs = s; best = { x, y, biome: b, ...e }; }
      }
      // 土地が決まってから、その土地の中で平らな所を少し好む（坂の一段が、乱数の幅ひとつ分）。生業に合う地形の縁も、ここで好む
      // （森は狩人の里が多いので寄せず、たまたま川べりなら木こりの村になる）。
      // 土地を選ぶ点に混ぜると、坂の多い高地が平らな土地に負け続け、高地の集落がなくなった（縁も、縁の多い土地へ寄った）。
      if (best) {
        const b = best.biome, floor = bs - 1, pull = b === B_FOREST ? 0 : EDGE_BONUS;
        let fs = -1e9;
        for (const c of cands) {
          if (c.biome !== b || c.s < floor - (c.edge ? pull : 0)) continue;
          const f = c.s - this.slopeCost(c.x, c.y) + (c.edge ? pull : 0);
          if (f > fs) { const { s: _, ...c0 } = c; fs = f; best = c0; }
        }
        if (toHoly) this.starts.push({ ...best, holy: true });
        else if (best.edge || best.biome === B_FOREST) this.starts.push(best);
        else {
          this.starts.push(this.fitEdge(best, lv, (x, y) => dist(x, y, this.vx, this.vy) >= 1100 && !this.nearHoly(x, y, HOLY_LAND + RING_R)
            && this.starts.every((o) => dist(o.x, o.y, x, y) >= 1050 * spread)));
        }
      }
    }
  }

  // ---- 生業に合う地形（設計書 §55） ----

  /**
   * (x, y) が土地 b の生業に合う地形の縁なら、その地形と向き。農地・森は川べり（水辺）、沼は水辺、高地は崖を背に。
   * lv は始まる時の柵の輪の段。水辺・崖の側は北か南で（門は東西に開き、岸・崖の線に沿う）、門の前は水から離れている。
   */
  private edgeAt(x: number, y: number, b: Biome, lv: number): Pick<WorldStart, 'edge' | 'edgeA' | 'edgeR'> | null {
    const want = b === B_FARM || b === B_FOREST || b === B_SWAMP ? 'water' : b === B_HIGH ? 'cliff' : null;
    if (!want) return null;
    // 水辺は柵の輪が水にかかってよい（真ん中の建物の所だけ空ける）。崖は始まりの輪の外に（輪の内に段をまたがない）。
    const r0 = want === 'water' ? WATER_CORE : RING_RADII[lv] + EDGE_GAP, we = this.waterEdge(x, y);
    if (we < r0) return null;
    // 森の村は寄せず、置き場も今までどおり水から離す（狩人の里が多い）。始まりの輪の外の少し先まで水が来る時だけ川べりと見て、木こりの村にする。
    if (b === B_FOREST && (we <= RING_RADII[lv] + EDGE_GAP || we > RING_RADII[lv] + EDGE_GAP * 2)) return null;
    const edgeA = want === 'water' ? this.waterSide(x, y, r0) : this.cliffSide(x, y, r0);
    if (edgeA == null) return null;
    if (want === 'water' && !this.ringFits(x, y, RING_RADII[lv])) return null;
    if (Math.abs(Math.cos(edgeA)) > Math.sin(EDGE_TILT)) return null;
    return this.gateFrontDry(x, y) ? { edge: want, edgeA, edgeR: r0 } : null;
  }

  /**
   * ランダムに決めた置き場が縁でなければ、近くの縁へ寄せる（近くになければ置き場のまま、平地の丸い輪）。
   * 寄せる先は別の乱数で探し、ほかの生成の乱数の進みを変えない。
   */
  private fitEdge(st: WorldStart, lv: number, ok: (x: number, y: number) => boolean): WorldStart {
    const rng = new Rng(this.seed ^ 0xed9e5 ^ Math.imul(this.starts.length + 1, 0x9e3779b1));
    let best: WorldStart = st, bs = -Infinity;
    for (let t = 0; t < 260; t++) {
      const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.range(0, 1)) * EDGE_SEEK;
      const x = st.x + Math.cos(a) * d, y = st.y + Math.sin(a) * d;
      if (!this.settlementRoom(x, y, WATER_CORE) || this.terrain.biomeAround(x, y, RING_R) !== st.biome || !ok(x, y)) continue;
      const e = this.edgeAt(x, y, st.biome, lv);
      if (!e) continue;
      // 動かす距離は短く、坂は少なく。
      const sc = -d / 400 - this.slopeCost(x, y);
      if (sc > bs) { bs = sc; best = { x, y, biome: st.biome, ...e }; }
    }
    return best;
  }

  /**
   * 中心から r0〜EDGE_FAR の間に水のある側の向き（一方の側にまとまっていなければ null）。
   * 水の向きが少なすぎる・多すぎる（三方が水で、陸の側に門を開けない）所も null。
   */
  private waterSide(x: number, y: number, r0: number): number | null {
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < EDGE_DIRS; i++) {
      const a = (i / EDGE_DIRS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let r = r0; r <= EDGE_FAR; r += 20) {
        if (this.waterEdge(x + c * r, y + s * r) >= 0) continue;
        sx += c; sy += s; n++;
        break;
      }
    }
    return this.oneSide(sx, sy, n);
  }

  /**
   * 中心から r0〜EDGE_FAR の間に、崖（等高線の段）がある側の向き。r0 の内は段をまたがない（平らな所に開き、崖は背に立つ）。
   * 崖の物を置く決まり（高地の等高線・峠でない所・水から離れた所）を満たす所だけを崖と数える。
   */
  private cliffSide(x: number, y: number, r0: number): number | null {
    const t = this.terrain, levels = t.cliffLevels;
    const step = (h: number) => levels.reduce((k, L) => k + (h >= L ? 1 : 0), 0);
    const k0 = step(t.hAt(x, y));
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < EDGE_DIRS; i++) {
      const a = (i / EDGE_DIRS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      // 始まりの輪の内（と外の少し）で段をまたぐ向きがあれば、ここは崖の上か下の平らな所ではない。
      for (let r = 40; r < r0; r += 30) if (step(t.hAt(x + c * r, y + s * r)) !== k0) return null;
      for (let r = r0; r <= EDGE_FAR; r += 20) {
        const px = x + c * r, py = y + s * r;
        if (step(t.hAt(px, py)) === k0) continue;
        if (this.cliffCanStand(px, py)) { sx += c; sy += s; n++; }
        break;
      }
    }
    return this.oneSide(sx, sy, n);
  }

  /** 崖の物を置ける所か（高地で、峠でなく、水から離れている）。genProps の崖の候補と同じ決まり。 */
  private cliffCanStand(x: number, y: number): boolean {
    const tx = clamp(Math.floor(x / TCELL), 0, TW - 1), ty = clamp(Math.floor(y / TCELL), 0, TH - 1);
    return this.terrain.cb[tx + ty * TW] === B_HIGH && valueNoise(x / 230, y / 230, this.seed + 77) >= CLIFF_PASS && this.waterEdge(x, y) >= 30;
  }

  /** 向きを足した (sx, sy) と数 n から、一方の側にまとまった向き（六分の一から半分の向きに収まらなければ・散らばっていれば null）。 */
  private oneSide(sx: number, sy: number, n: number): number | null {
    if (n < EDGE_DIRS / 6 || n > EDGE_DIRS / 2) return null;
    if (hypot(sx, sy) / n < 0.6) return null;
    return Math.atan2(sy, sx);
  }

  // ---- 場所の置き方 ----

  /** 場所を置ける所か。 */
  private siteRoom(x: number, y: number, r: number, gap = 300, onRiver = false, edge = r + 60): boolean {
    if (x < edge || y < edge || x > WORLD_W - edge || y > WORLD_H - edge) return false;
    if (this.starts.some((s) => dist(x, y, s.x, s.y) < 540 + Math.max(0, r - 130))) return false;
    if (this.nearHoly(x, y, HOLY_LAND + r)) return false;
    if (!onRiver && this.waterEdge(x, y) < r + 30) return false;
    if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + r + gap)) return false;
    return true;
  }

  private addGenSite(kind: SiteKind, name: string, x: number, y: number, r: number, extra: Partial<Site> = {}): Site {
    const s = this.makeSite(this.sites.length, kind, name, x, y, r);
    Object.assign(s, extra);
    s.biome = this.terrain.biomeAround(x, y, r);
    this.sites.push(s);
    return s;
  }

  // ---- 始まる前の歴史 ----

  private genHistory(rng: Rng): History {
    const names = rng.shuffle([...TOWN_NAMES]);
    const towns: Town[] = [];
    const usedKinds: TownKind[] = [];
    // 町の土地は一度だけ決め、跡・町の種類・説明はすべてこの答えを使う（§18）。
    const mkTown = (x: number, y: number, home: boolean, biome: Biome): Town => {
      const kind = townKindFor(rng, biome, this.waterEdge(x, y) < TOWN_NEAR_RIVER, usedKinds);
      usedKinds.push(kind);
      const t: Town = { id: towns.length, name: names.pop()!, kind, x, y, biome, order: 0, year: 0, cause: 'horde', siteId: -1, home };
      towns.push(t);
      return t;
    };
    // プレイヤーの集落は、この辺りで最後まで持ちこたえた町の跡（聖堂だけが焼け残った）。
    mkTown(this.vx, this.vy, true, this.starts[0].biome);
    // 落ちた町（廃村）の数：いまの広さで 5〜7（§18）。広い世界では面積に合わせて増やす。
    const ruinCount = Math.round(weighted(rng, [[5, 2], [6, 5], [7, 2]]) * AREA_K);
    // 崩れ方：静かな世界はじわじわ、穢れや死霊の濃い世界は一気に、に寄る（§15 の 5）。
    const collapse = weighted<Collapse>(rng, [
      ['swift', this.traits.includes('rich') || this.traits.includes('wraiths') ? 4 : 2],
      ['slow', this.traits.includes('quiet') || this.traits.includes('longwinter') ? 4 : 2],
      ['waves', 2],
      ['road', 2],
    ]);
    // 廃村になった町。一つはプレイヤーの集落の近く（第2段階と同じ遠さ。鉄に届く）。
    // 町は土地の境目に置かない（まわりの 75% 以上が一つの土地。置けなければ少しずつ緩める）。
    for (let n = 0; n < ruinCount; n++) {
      let best: { x: number; y: number; b: Biome } | null = null, bs = -1e9;
      for (let t = 0; t < 1400; t++) {
        let x: number, y: number;
        if (n === 0) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(560, 1000);
          x = this.vx + Math.cos(a) * d; y = this.vy + Math.sin(a) * d * 0.75;
        } else {
          x = rng.range(200, WORLD_W - 200); y = rng.range(200, WORLD_H - 200);
        }
        if (!this.siteRoom(x, y, 130)) continue;
        if (towns.some((o) => dist(o.x, o.y, x, y) < (n === 0 ? 500 : 850))) continue;
        const { biome: b, share } = this.terrain.biomeShare(x, y, TOWN_LAND_R);
        if (share < (t < 900 ? 0.75 : 0.6)) continue;
        // 町は水と畑に向いた所に（§15 の 1）。
        let s = rng.range(0, 1.5);
        if (b === B_FARM) s += 1.2;
        if (b === B_FOREST || b === B_HIGH) s += 1;
        if (b === B_ASH) s += 0.6;
        if (b === B_SWAMP) s += 0.2;
        // 同じ土地の町ばかりにしない（§15 の 3）。
        s -= towns.filter((o) => !o.home && o.biome === b).length * 0.8;
        const rd = this.waterEdge(x, y);
        if (rd < 600) s += 1.2;
        if (s > bs) { bs = s; best = { x, y, b }; }
        if (n === 0 && t > 200 && best) break;
      }
      if (!best) continue;
      const tw = mkTown(best.x, best.y, false, best.b);
      const site = this.addGenSite('ruin', ruinName(tw), best.x, best.y, 170, { town: tw.id }); // 崩れた家は集落の家と同じ大きさ
      site.biome = tw.biome;
      tw.siteId = site.id;
    }
    // 聖都の名も大崩れの前からの町の名（カタカナ。§32）。
    this.holyName = names.pop()!;
    // 疫病の出どころ：プレイヤーの集落から遠い所。沼や森をやや好むが、それだけには偏らない（§18）。
    let ox = 0, oy = 0, os = -1e9;
    for (let t = 0; t < 900; t++) {
      const x = rng.range(SITE_EDGE, WORLD_W - SITE_EDGE), y = rng.range(SITE_EDGE, WORLD_H - SITE_EDGE);
      if (!this.siteRoom(x, y, 130, 300, false, SITE_EDGE)) continue;
      const d = dist(x, y, this.vx, this.vy);
      if (d < 2000) continue;
      // 聖都は出どころから遠いので、いまも持ちこたえている。
      if (this.nearHoly(x, y, 2400)) continue;
      const b = this.terrain.biomeAround(x, y, 130);
      const s = d / 1600 + (b === B_SWAMP ? 0.6 : b === B_FOREST ? 0.4 : 0) + rng.range(0, 1.5);
      if (s > os) { os = s; ox = x; oy = y; }
    }
    if (os < -1e8) {
      // 遠くに置けなければ、置ける所ならどこでも。
      for (let t = 0; t < 2000; t++) {
        const x = rng.range(SITE_EDGE, WORLD_W - SITE_EDGE), y = rng.range(SITE_EDGE, WORLD_H - SITE_EDGE);
        if (this.siteRoom(x, y, 130, 150, false, SITE_EDGE)) { ox = x; oy = y; break; }
      }
    }
    const originBiome = this.terrain.biomeAround(ox, oy, 130);
    const originName = rng.pick(ORIGIN_NAMES[originBiome] ?? ORIGIN_NAMES[B_FARM]);
    const origin = this.addGenSite('origin', originName, ox, oy, 130, { special: 'origin' });
    // 落ちた順番：街道沿いなら出どころから隣の町をたどり、ほかは出どころに近い町から。プレイヤーの集落の町は最後。
    const left = towns.filter((t) => !t.home);
    const order: Town[] = [];
    if (collapse === 'road') {
      let cx = ox, cy = oy;
      while (left.length) {
        left.sort((a, b) => dist(a.x, a.y, cx, cy) - dist(b.x, b.y, cx, cy));
        const t = left.shift()!;
        order.push(t);
        cx = t.x; cy = t.y;
      }
    } else order.push(...left.sort((a, b) => dist(a.x, a.y, ox, oy) - dist(b.x, b.y, ox, oy)));
    // 落ちた季節：崩れ方から（§18）。最後の廃村は最後の年に落ちる。
    const def = COLLAPSE_DEF[collapse];
    const span = rng.int(def.years[0], def.years[1]);
    // 最後の廃村が落ちた季節：じわじわは飢えの来る秋か冬、二度の波は死者が戻る春から秋、ほかはどの季節でも。
    const lastSeason = collapse === 'slow' ? rng.pick([2, 3, 3]) : collapse === 'waves' ? rng.pick([0, 1, 2]) : rng.int(0, 3);
    const lastSi = (span - 1) * 4 + lastSeason;
    const N = order.length;
    let prev = 0;
    order.forEach((t, i) => {
      const u = N > 1 ? i / (N - 1) : 1;
      let f: number;
      if (collapse === 'swift') f = Math.pow(u, 2.2);
      else if (collapse === 'waves') f = i < Math.ceil(N / 2) ? u * 0.5 : 0.65 + (u - 0.5) * 0.7;
      else f = u;
      let si = i === N - 1 ? lastSi : Math.floor(f * lastSi + rng.range(0, 0.9));
      si = clamp(Math.max(si, prev), 0, lastSi);
      prev = si;
      t.order = i + 1;
      t.year = Math.floor(si / 4) + 1;
      t.cause = causeFor(rng, t.biome, t.order, collapse);
    });
    const yearsAgo = Math.max(span + 5, 9 + rng.int(0, 5));
    // プレイヤーの集落の町は、始まりの前の夜（冬の終わり）に落ちた。
    const home = towns[0];
    order.push(home);
    home.order = order.length; home.year = yearsAgo; home.cause = 'horde';
    // 大きな戦い：出どころとプレイヤーの集落の間で、死者の群れを迎え撃った野。
    // 町の跡には重ねない（町の土地が後から古戦場に変わらないように）。
    const battleR = this.mods.battleR;
    let bx = (ox + this.vx) / 2, by = (oy + this.vy) / 2, bsc = -1e9;
    for (let t = 0; t < 600; t++) {
      const x = (ox + this.vx) / 2 + rng.range(-900, 900), y = (oy + this.vy) / 2 + rng.range(-600, 600);
      if (x < battleR || y < battleR || x > WORLD_W - battleR || y > WORLD_H - battleR) continue;
      if (this.starts.some((s) => dist(x, y, s.x, s.y) < battleR + RING_R + 220)) continue;
      if (this.nearHoly(x, y, battleR + HOLY_LAND)) continue;
      if (this.sites.some((s) => dist(x, y, s.x, s.y) < battleR * 0.6 + s.r)) continue;
      const b = this.terrain.biomeAround(x, y, battleR * 0.6);
      if (b === B_SWAMP || b === B_HIGH) continue;
      // 町の跡に重ならない所ほどよい（重なっても、町のまわりは塗らない）。
      const overlap = this.sites.filter((s) => s.kind === 'ruin' && dist(x, y, s.x, s.y) < battleR * 1.25 + TOWN_LAND_R).length;
      const s = -dist(x, y, (ox + this.vx) / 2, (oy + this.vy) / 2) / 400 + rng.range(0, 1) + (this.waterEdge(x, y) > battleR ? 1 : 0) - overlap * 1.5;
      if (s > bsc) { bsc = s; bx = x; by = y; }
    }
    const keepOut = towns.filter((t) => !t.home).map((t) => ({ x: t.x, y: t.y, r: TOWN_LAND_R + 24 }));
    if (this.holyAt) keepOut.push({ ...this.holyAt, r: HOLY_WALL + HOLY_LAND });
    this.terrain.paintBattle(bx, by, battleR, keepOut);
    const ruinTowns = towns.filter((t) => !t.home);
    const byBattle = ruinTowns.slice().sort((a, b) => dist(a.x, a.y, bx, by) - dist(b.x, b.y, bx, by));
    const bTown = byBattle[0] ?? towns[0];
    const battleName = `${bTown.name}の${rng.pick(['野', '原', '平原'])}`;
    // 名のある騎士 2〜4 人（§18）：墓の騎士 1・戦死 1〜2・行方知れず 0〜1・町と共に倒れた 0〜1。それぞれ別の町を守っていた。
    // 人数はシードだけで決める（地形や置き方の作りが変わっても、出やすさが崩れないように）。
    const knightCount = weighted(new Rng(Math.imul(this.seed, 2654435761) ^ 0x6b1d7a3), [[2, 3], [3, 5], [4, 2]]);
    // 人数の出やすさ（§18）は変えず、3 人・4 人の世界には必ず行方知れずの騎士を出す（約 7 割。§20）。
    const missing = knightCount >= 3;
    const fates: KnightFate[] = ['battle', 'grave', ...(missing ? (['missing'] as KnightFate[]) : []), ...rng.shuffle<KnightFate>(['battle', 'fell']).slice(0, knightCount - 2 - (missing ? 1 : 0))];
    const kn = rng.shuffle([...KNIGHT_NAMES]);
    const usedTitles = new Set<string>();
    const usedTowns = new Set<number>();
    const knights: HistKnight[] = [];
    const take = (cands: Town[]): Town => {
      const t = cands.find((o) => !usedTowns.has(o.id)) ?? ruinTowns.find((o) => !usedTowns.has(o.id)) ?? bTown;
      usedTowns.add(t.id);
      return t;
    };
    const byOrder = ruinTowns.slice().sort((a, b) => a.order - b.order);
    // 戦死した騎士は、戦いの野に近い町の騎士。墓の騎士は半ばに落ちた町。行方知れずは終わりの方の町。町と共に倒れたのは、門を破られた町。
    for (const fate of ['battle', 'grave', 'fell', 'missing'] as KnightFate[]) {
      for (const f of fates.filter((o) => o === fate)) {
        let t: Town;
        if (f === 'battle') t = take(byBattle);
        else if (f === 'grave') t = take(ruinTowns.slice().sort((a, b) => Math.abs(a.order - N / 2) - Math.abs(b.order - N / 2)));
        else if (f === 'missing') t = take(byOrder.slice().reverse().slice(1).concat(byOrder.slice(-1)));
        else {
          t = take([...byOrder.filter((o) => o.cause === 'horde' || o.cause === 'fire'), ...byOrder]);
          if (t.cause !== 'horde' && t.cause !== 'fire') t.cause = 'horde';
        }
        knights.push({ name: kn[knights.length], title: knightTitle(rng, t.kind, f, usedTitles), fate: f, town: t.id, siteId: -1 });
      }
    }
    // 並びは亡くなった（姿を消した）順。
    knights.sort((a, b) => (towns[a.town]?.order ?? 0) - (towns[b.town]?.order ?? 0));
    const gk = knights.find((k) => k.fate === 'grave')!;
    const gTown = towns[gk.town];
    for (let t = 0; t < 900; t++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(300, t > 600 ? 1200 : 750);
      const x = gTown.x + Math.cos(a) * d, y = gTown.y + Math.sin(a) * d;
      if (!this.siteRoom(x, y, 100, 220, false, SITE_EDGE)) continue;
      if (dist(x, y, bx, by) < battleR + 100) continue;
      gk.siteId = this.addGenSite('knightgrave', `騎士${gk.name}の墓`, x, y, 100, { special: 'knightgrave', town: gTown.id }).id;
      break;
    }
    const hist: History = { yearsAgo, collapse, span, towns, knights, originSiteId: origin.id, originName, battle: { x: bx, y: by, r: battleR, name: battleName, town: bTown.id } };
    // 墓所：それぞれの町の死者が眠る。一つはプレイヤーの集落の町の死者（近く）。
    // 家の近くに置くことのある二つ目は、二番目に落ちた町の墓所にする。最初に落ちた町の墓所は、その町の近くに置く
    // （その一つに墓所の主が眠る。家のすぐそばには置かない。§51）。
    const graveTowns = [towns[0], ...(byOrder.length > 1 ? [byOrder[1], byOrder[0], ...byOrder.slice(2)] : byOrder)];
    for (let n = 0; n < Math.round(this.mods.graves * AREA_K); n++) {
      const tw = graveTowns[n % graveTowns.length];
      const nearHome = n === 0 || (n === 1 && this.sites.filter((s) => dist(s.x, s.y, this.vx, this.vy) < 1000).length < 3);
      for (let t = 0; t < 900; t++) {
        let x: number, y: number;
        if (nearHome) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(560, 1000);
          x = this.vx + Math.cos(a) * d; y = this.vy + Math.sin(a) * d * 0.75;
        } else {
          const a = rng.range(0, Math.PI * 2), d = rng.range(280, t > 500 ? 1600 : 800);
          x = tw.x + Math.cos(a) * d; y = tw.y + Math.sin(a) * d;
        }
        if (!this.siteRoom(x, y, 80)) continue;
        if (dist(x, y, bx, by) < battleR + 80) continue;
        const b = this.terrain.biomeAround(x, y, 80);
        const form = graveName(b);
        this.addGenSite('graveyard', `${townLabel(tw)}の${form}`, x, y, 80, { town: tw.id });
        break;
      }
    }
    return hist;
  }

  // ---- 行方知れずの騎士の結末（設計書 §19） ----

  private genMissingEnd(rng: Rng): void {
    const h = this.history;
    const mk = h.knights.find((k) => k.fate === 'missing');
    if (!mk) return;
    const town = h.towns.find((t) => t.id === mk.town);
    const origin = this.sites[h.originSiteId];
    if (!town || !origin) return;
    // 出どころが遠いほど、道半ばで倒れた見込みが高い（歴史から決める）。
    const d = dist(town.x, town.y, origin.x, origin.y);
    const pRisen = clamp((d - 700) / 1800, 0.3, 0.75);
    mk.end = rng.chance(pRisen) ? 'risen' : 'origin';
    if (mk.end === 'origin') return;
    // 最期の野営地：町から出どころへの道の半ばの、歩ける所。
    for (let t = 0; t < 400; t++) {
      const f = rng.range(0.4, 0.7);
      const x = town.x + (origin.x - town.x) * f + rng.range(-160, 160);
      const y = town.y + (origin.y - town.y) * f + rng.range(-120, 120);
      if (x < 320 || y < 320 || x > WORLD_W - 320 || y > WORLD_H - 320) continue;
      if (this.waterEdge(x, y) < 50) continue;
      if (this.starts.some((s) => dist(x, y, s.x, s.y) < RING_R + 320)) continue;
      if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 180)) continue;
      if (this.nearHoly(x, y, HOLY_LAND)) continue;
      // 渡し場の桟橋と下りる道も、町の円の外の川べりにある（野営地のまわりを片付けると、桟橋が消えた）。
      if (this.towns.some((t) => (t.landing && dist(x, y, t.landing.x, t.landing.y) < 180) || t.lane.some((l) => segDist(x, y, l.ax, l.ay, l.bx, l.by) < 80))) continue;
      if (this.terrain.biomeAround(x, y, 40) === B_HIGH && this.props.some((p) => p.kind === 'cliff' && dist(p.x, p.y, x, y) < 90)) continue;
      this.camp = { x, y };
      h.camp = { x, y };
      // 野営地のまわりを片付けて、焚き火の跡と倒れた天幕を置く。
      for (const p of this.props) if (!p.hidden && dist(p.x, p.y, x, y) < 46) p.hidden = true;
      this.props.push({ kind: 'camp', variant: 0, x, y, r: 10, amount: 0 });
      return;
    }
    // 置ける所がなければ、出どころの結末にする。
    mk.end = 'origin';
  }

  // ---- 川・穢れの広がり・焦げ跡（設計書 §19） ----

  /** 水が通れないか（凍った川は渡れ、増水した浅瀬は渡れない）。 */
  waterBlocks(g: number, mode: RiverMode = this.riverMode): boolean {
    if (g === G_WATER) return mode !== 'frozen';
    if (g === G_FORD) return mode === 'flood';
    return false;
  }

  /** 世界の端を除いた、水と浅瀬のマスを左上から順に集める。 */
  private findRiverCells(): Int32Array {
    const out: number[] = [], ground = this.ground;
    for (let gy = 1; gy < GRID_H - 1; gy++)
      for (let k = gy * GRID_W + 1, end = gy * GRID_W + GRID_W - 1; k < end; k++) {
        const g = ground[k];
        if (g === G_WATER || g === G_FORD) out.push(k);
      }
    return Int32Array.from(out);
  }

  /** 川の様子を変える。変わったら地面と通行を直す。 */
  setRiverMode(m: RiverMode): boolean {
    if (m === this.riverMode) return false;
    const was = this.riverMode;
    this.riverMode = m;
    // 通れるかが変わった水のマスだけを直す（地図全体は作り直さない）。
    {
      const opened = new Set<number>();
      const base = this.baseNav, nav = this.nav, owner = this.navOwner;
      const cells = this.riverCells ?? (this.riverCells = this.findRiverCells());
      let changed = false;
      for (let i = 0; i < cells.length; i++) {
        const k = cells[i], now = this.cellBlocks(k, m);
        if (now === this.cellBlocks(k, was)) continue;
        changed = true;
        // 水が塞ぐマスには物の番号を付けない（rebuildBaseNav と同じ）。開いたマスは、かかる物で塞ぎ直す。
        base[k] = now ? N_BLOCK : N_FREE;
        this.propCell[k] = -1;
        if (owner[k] < 0) nav[k] = base[k];
        // 物が重なり得る所だけ、今も塞ぐ物があるかを調べ直す。
        if (!now && this.riverObstacles.has(k)) opened.add(k);
      }
      if (!changed) return this.redrawWater();
      this.remark(opened);
      this.navVersion++;
      // 川の様子が変わると、たいてい岸と岸がつながる・切れるので、陸の連結成分のラベル付けはまわりだけを直さず、初めから数え直させる
      // （マスを書かずにバージョンだけを上げる。直そうとして確かめる方が、数え直すより重い）。
      this.baseVersion++;
    }
    return this.redrawWater();
  }

  /** 川と湖のまわりの地面を描き直させる。 */
  private redrawWater(): true {
    for (const r of this.rivers) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of r.pts) { x0 = Math.min(x0, p.x - p.w); x1 = Math.max(x1, p.x + p.w); y0 = Math.min(y0, p.y - p.w); y1 = Math.max(y1, p.y + p.w); }
      this.groundDirty.push({ x0: x0 - 30, y0: y0 - 30, x1: x1 + 30, y1: y1 + 30 });
    }
    // 湖は半径 r より遠くまで伸びることがあるので、湖のマスの広がりで描き直す。
    for (const b of this.water.lakeBounds) if (b.x1 >= b.x0) {
      this.groundDirty.push({ x0: b.x0 * CELL - 40, y0: b.y0 * CELL - 40, x1: b.x1 * CELL + 40, y1: b.y1 * CELL + 40 });
    }
    return true;
  }

  /** blightSpot のキャッシュ（場所ごとの答え）と、キャッシュした時の穢れの広がり・穢れの入らない所。 */
  private blightMemo = new Map<number, Map<number, boolean>>();
  private blightMemoOf: [unknown, number, unknown, number] = [null, 0, null, 0];

  /**
   * 動かない場所（畑など）が穢れた地面の上か。答えは blightAt と同じで、穢れの広がりが変わるまで場所ごとにキャッシュする
   * （畑の育ちは毎歩・畑ごとに判定するが、広がりは朝と読み込みの時にしか作り直さない。Funeral.updateBlight）。
   */
  blightSpot(x: number, y: number): boolean {
    const of = this.blightMemoOf, b = this.blights, z = this.blightSafe;
    if (of[0] !== b || of[1] !== b.length || of[2] !== z || of[3] !== z.length) {
      this.blightMemo.clear();
      of[0] = b; of[1] = b.length; of[2] = z; of[3] = z.length;
    }
    let row = this.blightMemo.get(x);
    if (!row) this.blightMemo.set(x, (row = new Map()));
    let v = row.get(y);
    if (v === undefined) row.set(y, (v = this.blightAt(x, y)));
    return v;
  }

  /** 穢れた地面の上か（祭壇の周りの黒い地面）。 */
  blightAt(x: number, y: number): boolean {
    for (const z of this.blightSafe) {
      const reach = z.r + SAFE_OUT;
      if (Math.abs(x - z.x) < reach && Math.abs(y - z.y) < reach && safeDepth(x, y, z, this.seed) < 0) return false;
    }
    for (const b of this.blights) {
      const reach = b.r * BLIGHT_REACH;
      if (Math.abs(x - b.x) > reach || Math.abs(y - b.y) > reach) continue;
      if (blightDepth(x, y, b, this.seed, 0, 0) > 0) return true;
    }
    return false;
  }

  /** 地面を焼き直す範囲を足す。 */
  dirty(x: number, y: number, r: number): void {
    this.groundDirty.push({ x0: x - r - 24, y0: y - r - 24, x1: x + r + 24, y1: y + r + 24 });
  }

  /** 陥落した集落の荒れた跡を、元の土地の地面に戻す（浄化して日がたった）。 */
  regreen(x: number, y: number, r: number): void {
    const BASE: Record<number, number> = { [B_FARM]: G_GRASS, [B_FOREST]: G_FOREST, [B_SWAMP]: G_SWAMP, [B_ASH]: G_WASTE, [B_HIGH]: G_ROCK, [B_BATTLE]: G_BATTLE };
    const x0 = Math.max(0, Math.floor((x - r) / CELL)), x1 = Math.min(GRID_W - 1, Math.ceil((x + r) / CELL));
    const y0 = Math.max(0, Math.floor((y - r) / CELL)), y1 = Math.min(GRID_H - 1, Math.ceil((y + r) / CELL));
    for (let gy = y0; gy <= y1; gy++)
      for (let gx = x0; gx <= x1; gx++) {
        const k = gx + gy * GRID_W;
        if (this.ground[k] !== G_RUIN) continue;
        if (dist(gx * CELL + CELL / 2, gy * CELL + CELL / 2, x, y) > r) continue;
        this.ground[k] = BASE[this.terrain.biome[k]] ?? G_GRASS;
      }
    this.dirty(x, y, r);
  }

  // ---- 特別な場所 ----

  private genSpecials(rng: Rng): void {
    const shares = this.terrain.shares();
    const r0 = rng.next();
    // 面積に合わせて増やすと、種類（SPECIAL_IDS）が少ないうちは毎回ほぼすべてが出るので、少しだけ増やす（設計書 §3）。
    const want = r0 < 0.15 ? 3 : r0 > 0.85 ? 5 : 4;
    const pool = SPECIAL_IDS.filter((id) => SPECIALS[id].biomes.some((b) => b === 'river' || shares[b] > 0.02));
    let rare = 0, placed = 0;
    const weight = (id: (typeof SPECIAL_IDS)[number]) => {
      const d = SPECIALS[id];
      let w = RARITY_WEIGHT[d.rarity];
      if (id === 'swords' && this.traits.includes('legion')) w *= 3;
      if ((id === 'bell' || id === 'inn') && this.traits.includes('fog')) w *= 1.5;
      if (id === 'manor' && this.traits.includes('ashfall')) w *= 2;
      if (id === 'bridge' && this.traits.includes('water')) w *= 2;
      return w;
    };
    while (placed < want && pool.length) {
      const ok = pool.filter((id) => !(rare >= 1 && SPECIALS[id].rarity === 'rare'));
      if (!ok.length) break;
      let total = 0;
      for (const id of ok) total += weight(id);
      let pickW = rng.range(0, total), id = ok[0];
      for (const o of ok) { pickW -= weight(o); if (pickW <= 0) { id = o; break; } }
      pool.splice(pool.indexOf(id), 1);
      if (this.placeSpecial(rng, id)) {
        placed++;
        if (SPECIALS[id].rarity === 'rare') rare++;
      }
    }
  }

  private placeSpecial(rng: Rng, id: (typeof SPECIAL_IDS)[number]): boolean {
    const def = SPECIALS[id];
    const r = def.r;
    const river = def.biomes.includes('river');
    // 太い川の、まっすぐな所（大橋は大きな流れに架かっていた）。置ける所を一度だけ並べて、上位から選ぶ。
    const spots = river ? this.bigRiverSpots().filter((p) => this.siteRoom(p.x, p.y, r, 300, true, SITE_EDGE) && !this.starts.some((s) => dist(s.x, s.y, p.x, p.y) < 900)) : [];
    if (river && !spots.length) return false;
    for (let t = 0; t < 1500; t++) {
      let x: number, y: number;
      if (river) {
        const p = spots[rng.int(0, Math.min(spots.length, 30) - 1)];
        x = p.x; y = p.y;
      } else {
        x = rng.range(SITE_EDGE, WORLD_W - SITE_EDGE); y = rng.range(SITE_EDGE, WORLD_H - SITE_EDGE);
        if (!this.siteRoom(x, y, r, 300, false, SITE_EDGE)) continue;
        const b = this.terrain.biomeAround(x, y, r);
        if (!def.biomes.includes(b)) continue;
      }
      // 近くの滅んだ町と、名のある騎士から言い伝えを組み立てる。
      const tw = this.history.towns.slice().sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
      const bk = this.history.knights.find((k) => k.fate === 'battle')!;
      const fill = (s: string) => s.replace(/\{town\}/g, townLabel(tw)).replace(/\{knight\}/g, bk.name);
      const s = this.addGenSite('special', def.name, x, y, r, { special: id, town: tw.id });
      this.siteLore.set(s.id, { lore: fill(def.lore), after: fill(def.after), boss: def.boss.name });
      // 処刑場の丘：柵と堀の形（門は言い伝えの町の方へ）。ほかの生成に影響しないよう、別の乱数で。
      if (id === 'gallows') s.enclosure = makeEnclosure(new Rng(this.seed ^ 0x9a11 ^ (s.id << 8)), x, y, tw);
      if (river) {
        // 崩れた大橋：流れに直角に架かる。祭壇は、始まりの集落の側の岸の上に。
        const near = this.riverNear(x, y)!;
        const rp = this.rivers[near.river].pts[near.i];
        const f = flowDir(this.rivers[near.river], near.i);
        const ang = snapAngle(Math.atan2(f.y, f.x) + Math.PI / 2);
        const ax = Math.cos(ang), ay = Math.sin(ang);
        const side = (this.starts[0].x - x) * ax + (this.starts[0].y - y) * ay > 0 ? 1 : -1;
        s.sourceX = x + side * ax * (rp.w + 60);
        s.sourceY = y + side * ay * (rp.w + 60);
        this.brokenBridge = { x, y, ang, half: rp.w + 30, siteId: s.id };
      }
      return true;
    }
    return false;
  }

  /** 生成した場所の言い伝え（歴史の場所の分も）。 */
  loreOf(s: Site): SiteLore | undefined {
    const l = this.siteLore.get(s.id);
    if (l) return l;
    if (s.kind === 'knightgrave') {
      const k = this.history.knights.find((o) => o.fate === 'grave');
      return { lore: this.lore.find((o) => o.id === 'knightgrave')?.text ?? '', after: `墓の中に、${k?.name}の剣が眠っていた。騎士は剣を、次の騎士に託した。`, boss: `${k?.name}の成れの果て` };
    }
    if (s.kind === 'origin') return { lore: this.lore.find((o) => o.id === 'origin')?.text ?? '', after: '最初の穢れを断った。世界じゅうの死者の勢いが、いくらか衰えた。', boss: '最初の死者' };
    return undefined;
  }

  private makeSite(id: number, kind: SiteKind, name: string, x: number, y: number, r: number): Site {
    // 穢れた祭壇は、一番近い集落から見て奥の側。
    let nx = this.vx, ny = this.vy, nd = 1e9;
    for (const s of this.starts) {
      const d = dist(x, y, s.x, s.y);
      if (d > 1 && d < nd) { nd = d; nx = s.x; ny = s.y; }
    }
    const ang = Math.atan2(y - ny, x - nx);
    // 特別な場所・歴史の場所は、真ん中の目印そのものが穢れの元（設計書 §51・§59）。
    if (markSource({ kind })) return { id, kind, name, x, y, r, purified: false, sourceX: x, sourceY: y };
    return { id, kind, name, x, y, r, purified: false, sourceX: x + Math.cos(ang) * r * 0.55, sourceY: y + Math.sin(ang) * r * 0.55 };
  }

  /**
   * 町の円の外に置く物（川べりの渡し場の桟橋）を置いてよい所か：世界の端・ほかの場所・集落・世界の道（橋のたもと・浅瀬）から離れている
   * （roads が false なら世界の道は見ない。桟橋へ下りる道は世界の道を横切ってよい）。
   * 町の円の内は町の物なので、いつでもよい。
   */
  private townOutskirtFree(s: Site, x: number, y: number, roads = true): boolean {
    if (dist(x, y, s.x, s.y) <= s.r) return true;
    if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) return false;
    // 先にレイアウトを作った町の桟橋と道（同じ川の二つの渡し場が、間の岸で重ならないように）。
    for (const t of this.towns) {
      if (t.landing && dist(x, y, t.landing.x, t.landing.y) < 120) return false;
      if (t.lane.some((l) => segDist(x, y, l.ax, l.ay, l.bx, l.by) < 40)) return false;
    }
    if (this.sites.some((o) => o !== s && Math.abs(x - o.x) < o.r + 60 && dist(x, y, o.x, o.y) < o.r + 60)) return false;
    if (this.starts.some((o) => dist(x, y, o.x, o.y) < RING_R + 120)) return false;
    if (!roads) return true;
    for (const road of this.roads)
      for (let i = 0; i < road.length - 1; i++) {
        const a = road[i], b = road[i + 1];
        if (Math.min(a.x, b.x) - 50 > x || Math.max(a.x, b.x) + 50 < x || Math.min(a.y, b.y) - 50 > y || Math.max(a.y, b.y) + 50 < y) continue;
        if (segDist(x, y, a.x, a.y, b.x, b.y) < 50) return false;
      }
    return true;
  }

  /**
   * 町の跡のレイアウトを作る（設計書 §15 の置き場所の決まり 1）。本通りは、いちばん近い集落から入ってくる道の続きにし、
   * 祭壇は奥の広場（聖堂の跡の前）に立てる。
   */
  private planTowns(rng: Rng): void {
    for (const s of this.sites) {
      if (s.kind !== 'ruin') continue;
      const tw = this.history.towns.find((t) => t.id === s.town);
      if (!tw) continue;
      // 入ってくる道：いちばん近い集落からの道が、町の円を横切る所。
      let ns = this.starts[0], nd = 1e9;
      for (const st of this.starts) {
        const d = dist(st.x, st.y, s.x, s.y);
        if (d < nd) { nd = d; ns = st; }
      }
      let entry = Math.atan2(ns.y - s.y, ns.x - s.x);
      let bestRoad = 1e9;
      for (const road of this.roads) {
        const last = road[road.length - 1];
        if (dist(last.x, last.y, s.x, s.y) > 2) continue;
        const d0 = dist(road[0].x, road[0].y, ns.x, ns.y);
        if (d0 > bestRoad) continue;
        for (let i = road.length - 1; i >= 0; i--) {
          if (dist(road[i].x, road[i].y, s.x, s.y) < s.r) continue;
          bestRoad = d0;
          entry = Math.atan2(road[i].y - s.y, road[i].x - s.x);
          break;
        }
      }
      const plan = planTown(rng, s.id, tw.kind, s.x, s.y, s.r, entry, {
        water: (x, y) => this.waterEdge(x, y),
        height: (x, y) => this.terrain.hAt(x, y),
        free: (x, y, roads = true) => this.townOutskirtFree(s, x, y, roads),
      });
      // 穢れの元は、町の種類の目印（設計書 §51）。
      s.sourceX = plan.mark.x;
      s.sourceY = plan.mark.y;
      s.source = makeSource(tw.kind, tw.cause, this.sites.filter((o) => o.source?.cause === tw.cause).length);
      this.towns.push(plan);
      this.anchors.push(...plan.anchors);
    }
  }

  /**
   * 鉄を置く（§18）。廃村の瓦礫の数は昔の町の種類で変わり、灰の荒野の錆びた残骸は荒野の広さに、
   * 古戦場の武具の残骸は戦いの大きさと、そこで倒れた騎士の数に比例する。合計は 190〜290 に収め、
   * プレイヤーの近くの廃村には鉄 30 以上を置く。
   */
  private genPiles(rng: Rng): void {
    const ruins = this.sites.filter((s) => s.kind === 'ruin');
    const near = ruins.slice().sort((a, b) => dist(a.x, a.y, this.vx, this.vy) - dist(b.x, b.y, this.vx, this.vy))[0];
    const plan = new Map<number, number>();
    for (const s of ruins) {
      const tw = this.history.towns.find((t) => t.id === s.town);
      let n = tw ? RUIN_PILES[tw.kind] : PILES_PER_RUIN;
      if (s === near) n = Math.max(n, NEAR_RUIN_PILES);
      plan.set(s.id, n);
    }
    const scraps0 = Math.round(this.terrain.shares()[B_ASH] * 130 * this.mods.scrapMul * AREA_K);
    const fallen = this.history.knights.filter((k) => k.fate === 'battle').length;
    let arms = Math.round(8 * (this.mods.battleR / 430)) + (fallen - 1) * 3;
    const manor = this.sites.some((s) => s.special === 'manor') ? 40 : 0;
    const sumOf = (sc: number) => [...plan.values()].reduce((a, b) => a + b, 0) * IRON_PER_PILE + manor + (sc + arms) * IRON_PER_SCRAP;
    let scraps = scraps0;
    // 多すぎれば、遠い廃村から瓦礫を減らす（一つの廃村は 6 まで。近くの廃村は減らさない）。
    const far = ruins.filter((s) => s !== near).sort((a, b) => dist(b.x, b.y, this.vx, this.vy) - dist(a.x, a.y, this.vx, this.vy));
    for (let guard = 0; sumOf(scraps) > IRON_MAX && guard < 200; guard++) {
      const s = far.find((o) => plan.get(o.id)! > 6);
      if (s) plan.set(s.id, plan.get(s.id)! - 1);
      else if (scraps > 4) scraps--;
      else if (arms > 6) arms--;
      else break;
    }
    // 足りなければ、錆びた残骸（荒野がなければ武具の残骸）を足す。
    while (sumOf(scraps) < IRON_MIN) {
      if (this.terrain.shares()[B_ASH] > 0.03) scraps++;
      else arms++;
    }
    for (const s of ruins) this.placePiles(rng, s, plan.get(s.id)!, 'rubble', undefined, this.towns.find((t) => t.siteId === s.id)?.pileSpots);
    for (const s of this.sites) if (s.special === 'manor') this.placePiles(rng, s, 10, 'rubble', 4);
    const want: ['scrap' | 'arms', number][] = [['scrap', scraps], ['arms', arms]];
    for (const [kind, n] of want) {
      let placed = 0;
      for (let t = 0; t < 8000 * AREA_K && placed < n; t++) {
        let x: number, y: number;
        if (kind === 'arms') {
          const h = this.history.battle, a = rng.range(0, Math.PI * 2), d = rng.range(0, h.r * 0.85);
          x = h.x + Math.cos(a) * d; y = h.y + Math.sin(a) * d;
        } else {
          x = rng.range(100, WORLD_W - 100); y = rng.range(100, WORLD_H - 100);
          if (this.biomeAt(x, y) !== B_ASH) continue;
        }
        if (!this.freeSpot(x, y, 20)) continue;
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 40)) continue;
        if (this.piles.some((p) => dist(p.x, p.y, x, y) < (kind === 'arms' ? 40 : 140))) continue;
        this.piles.push({ siteId: -1, x, y, kind, iron: IRON_PER_SCRAP });
        placed++;
      }
    }
  }

  /**
   * 調べられる壺・木箱（設計書 §10）。町の跡では崩れた家のそばに寄せて、道ばたにはまれに。
   * 壺なら食料・木箱なら木材が入る。壺か木箱か・中身が残るか・量は、町が落ちた訳から（CACHE_LEAN）。
   */
  private genCaches(rng: Rng): void {
    const cluster = (x: number, y: number, n: number, avoid?: (x: number, y: number) => boolean, lean?: CacheLean): void => {
      this.placeCaches(rng, x, y, n, false, avoid, lean);
    };
    for (const s of this.sites) {
      if (s.kind !== 'ruin') continue;
      // 崩れた家の脇か裏の壁ぎわに寄せる（戸口の前と通りは空ける）。
      const plan = this.towns.find((t) => t.siteId === s.id);
      const onStreet = (x: number, y: number) => this.groundAt(x, y) === G_ROAD || !!plan?.streets.some((st) => segDistance(x, y, st) < STREET_HALF + 6);
      // 壺か木箱か、中身が残るかは、町が落ちた訳から（§15 の 5）。
      const lean = CACHE_LEAN[this.history.towns.find((t) => t.id === s.town)?.cause ?? 'horde'];
      for (const l of plan?.lots ?? []) {
        if (!l.house) continue;
        const n = rng.int(1, 2);
        const sides = rng.shuffle([Math.PI / 2, -Math.PI / 2, Math.PI]);
        for (let i = 0; i < n; i++) {
          const a = l.door + sides[i], d = sides[i] === Math.PI ? rng.range(36, 42) : rng.range(42, 48);
          const along = rng.range(-14, 14);
          cluster(l.x + Math.cos(a) * d - Math.sin(a) * along, l.y + Math.sin(a) * d + Math.cos(a) * along, rng.int(1, 3), onStreet, lean);
        }
      }
    }
    // 道ばた：道の 700 ほどごとに一か所、道の脇に。
    for (const road of this.roads) {
      let acc = rng.range(0, 700);
      for (let i = 1; i < road.length; i++) {
        const a = road[i - 1], b = road[i], len = dist(a.x, a.y, b.x, b.y);
        acc += len;
        if (acc < 700 || len < 1) continue;
        acc = 0;
        const t = rng.range(0, 1), side = rng.chance(0.5) ? 1 : -1, off = rng.range(16, 26);
        const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
        const x = a.x + (b.x - a.x) * t + nx * off * side, y = a.y + (b.y - a.y) * t + ny * off * side;
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 30)) continue;
        cluster(x, y, rng.int(1, 2), (x, y) => this.groundAt(x, y) === G_ROAD); // 寄せた二つ目が道の上に出ないように
      }
    }
  }

  /**
   * 場面を置く（設計書 §15 の置き場所の決まり 2）。町の跡は戸口と通りの脇、墓所は墓石の前、古戦場は野、道ばた、
   * 水辺と浄めた祭壇のまわり（花）。どの場面かは場所の歴史と土地から、重みつきのシャッフルバッグで選ぶ。
   */
  private genScenes(rng: Rng): void {
    const bag = new WeightedBag<Blueprint<SceneThing, SceneCtx>>(rng);
    const out = this.sceneItems, placed = this.scenes;
    // 物はもう置き終えている（genProps の後）ので、物の索引から近くだけを拾う（世界じゅうをなめない）。
    const near = (x: number, y: number, m: number) => {
      const out: Prop[] = [], props = this.props;
      this.eachPropNear(x - m - 30, y - m - 30, x + m + 30, y + m + 30, (i) => {
        const p = props[i];
        if (!p.hidden && Math.abs(p.x - x) < m + 30 && Math.abs(p.y - y) < m + 30) out.push(p);
      });
      return out;
    };
    // 場面の候補を何度も試す間、資材の山・壺・木箱の位置は変わらない。近い列の物だけ距離を測る。
    const columnWidth = 64, pileGap = 14, cacheGap = 10, maxGap = Math.max(pileGap, cacheGap);
    const columns = new Map<number, { x: number; y: number; gap: number }[]>();
    const add = (x: number, y: number, gap: number) => {
      const col = Math.floor(x / columnWidth);
      let items = columns.get(col);
      if (!items) columns.set(col, (items = []));
      items.push({ x, y, gap });
    };
    for (const p of this.piles) add(p.x, p.y, pileGap);
    for (const c of this.caches) add(c.x, c.y, cacheGap);
    // 場面の空ける丸の外まで広がる場面の物（建物・黒い水の溜まり・綱を握った骸）。後で置く場面の物も、物の半ばの長さまで離して、これらにかけない。
    const sheds: { x: number; y: number; clear: number }[] = [];
    // street：町の跡の通りと広場（道の色に塗ったマス）にも置く（穢れの元の跡。町が落ちた時、人は通りと広場で力尽きた）。
    // 外から来る道と、町の円の外へ延びる所（渡し場への道・本通りの端）には置かない。
    const okAt = (x: number, y: number, street?: Set<number>): boolean => {
      if (x < 20 || y < 20 || x > WORLD_W - 20 || y > WORLD_H - 20) return false;
      if (sheds.some((o) => Math.abs(o.x - x) < o.clear + SCENE_HALF && dist(o.x, o.y, x, y) < o.clear + SCENE_HALF)) return false;
      const g = this.groundAt(x, y);
      if (g === G_ROAD && street?.has(this.cellOf(x, y))) { /* 町の跡の通り・広場 */ }
      else if (g === G_ROAD || g === G_OLDROAD || g === G_WATER || g === G_FORD || g === G_BRIDGE) return false;
      if (this.waterEdge(x, y) < 6) return false;
      if (this.starts.some((s) => dist(x, y, s.x, s.y) < RING_R + 40)) return false;
      // 聖都のまわりの人の土地には、大崩れの跡の場面を残さない（片付けられ、耕されている）。
      if (this.nearHoly(x, y, HOLY_LAND)) return false;
      for (const p of near(x, y, 4)) {
        const d = dist(x, y, p.x, p.y);
        if (p.kind === 'ruin' ? d < 20 : p.r > 0 && d < p.r + 3) return false;
      }
      for (let col = Math.floor((x - maxGap) / columnWidth); col <= Math.floor((x + maxGap) / columnWidth); col++) {
        const items = columns.get(col);
        if (!items) continue;
        for (const p of items) if (Math.abs(p.x - x) < p.gap && dist(p.x, p.y, x, y) < p.gap) return false;
      }
      if (this.sites.some((s) => Math.abs(s.sourceX - x) < 12 && dist(s.sourceX, s.sourceY, x, y) < 12)) return false;
      return true;
    };
    const ok = (x: number, y: number): boolean => okAt(x, y);
    // 穢れの元（§51）：穢れの元の前に落ち方の跡を寄せ、外へ行くほどまばらにする。目印の形の上には置かない。
    for (const t of this.towns) {
      const s = this.sites[t.siteId], a = this.anchors.find((o) => o.kind === 'source' && o.site === t.siteId);
      const mark = this.props.find((p) => p.kind === 'townmark' && p.x === t.mark.x && p.y === t.mark.y);
      if (!s?.source || !a || !mark) continue;
      const f = footprint(`townmark:${mark.variant}`)!, under = new Set<number>();
      eachFootCell(f, mark.x, mark.y, mark.rot ?? 0, (k) => { under.add(k); });
      const streets = this.townStreetCells.get(t.siteId); // ほかの町の跡の通りには置かない
      const free1 = (x: number, y: number) => okAt(x, y, streets) && !under.has(this.cellOf(x, y));
      // 建物（蔵・鐘の台・閉ざした家）は通りと広場に建てない（歩けなくなり、通りを塞ぐ。穢れの元の前の、主の立つ所も塞ぐ）。
      const freeSolid = (x: number, y: number) => ok(x, y) && !under.has(this.cellOf(x, y));
      // 建物の場面の物（空の蔵・閉ざした家）は、戸口（モデルの +y）を穢れの元へ向ける（骸は建物と穢れの元の間で力尽きている）。
      // 鐘の台だけは綱の垂れる側（+y）を外へ向ける（綱を握った骸は台の外に倒れ、穢れの元の側には横たわる場所がない）。
      // 閉ざした家は、寝床の骸のスプライトと向きを合わせるため、描く 16 の向きに揃える（揃えないと、骸が寝床から斜めにはみ出す）。
      const solidRot = (x: number, y: number, thing?: SceneThing) => {
        const r = Math.atan2(y - s.sourceY, x - s.sourceX) + (thing === 'bellframe' ? -Math.PI / 2 : Math.PI / 2);
        return thing === 'barredhut' ? Math.round(r / BODY_STEP) * BODY_STEP : r;
      };
      // 場面を置く途中の建物・骸・袋。placeBlueprint は ok が通した所に必ず置くので、ここで記録して、後の物の間合いに使う
      // （置いた後で除くと、骸が設計図の数より減る）。設計図を一つ試すたびに空にする。
      const scene: SceneMemo = { solids: [], lain: [], sacks: [], shrouds: [], pools: [] };
      const begin = () => { scene.solids.length = 0; scene.lain.length = 0; scene.sacks.length = 0; scene.shrouds.length = 0; scene.pools.length = 0; };
      // 骸の体（頭から足まで）が、ほかの骸・袋・建物・目印にかからない向き。穢れの元から外へ向いた向きから順に回して探し、
      // 描く向き（16 の向き）に揃える（揃える前の向きで確かめると、描いた時に端がずれて重なる）。なければ置かない。
      const bodyRot = (x: number, y: number): number | null => {
        const base = Math.atan2(y - s.sourceY, x - s.sourceX);
        for (let k = 0; k < 8; k++) {
          const rot = Math.round((base + (k * Math.PI) / 8) / BODY_STEP) * BODY_STEP, ax = bodyAxis(x, y, rot);
          if (!free1(ax[0], ax[1]) || !free1(ax[2], ax[3])) continue;
          if (scene.solids.some((o) => segDist(o.x, o.y, ax[0], ax[1], ax[2], ax[3]) < o.clear)) continue;
          if (scene.sacks.some((o) => segDist(o.x, o.y, ax[0], ax[1], ax[2], ax[3]) < STARVED_W / 2 + SACK_R)) continue;
          if (scene.lain.some((o) => axisGap(o.axis, ax) < STARVED_W + BODY_MARGIN)) continue;
          return rot;
        }
        return null;
      };
      // 蔵を建てずに置き直す時（蔵が場所を取って、欠かせない骸が置けなかった時）。
      let noShed = false;
      const free = (x: number, y: number, thing?: SceneThing): boolean => {
        if (noShed && thing === 'granary') return false;
        const solid = thing && SOLID_SCENE[thing];
        if (solid) {
          // 二つの部分（脇・前の奥）を持つ蔵と鐘の台は、先に建てば後の部分では建てない。閉ざした家はいくつも建つ。
          if (thing !== 'barredhut' && scene.solids.some((o) => o.thing === thing)) return false;
          // 人の背丈ほどの建物なので、回した形の縁がどこも空いた所に建てる（家の跡・目印・道に食い込ませない）。
          // 縁の点で先に弾き（たいていの候補はここで外れる）、通った所だけ内を隈なく見る。
          const r = solidRot(x, y, thing), clear = solidClear(thing);
          if (shedOutline(x, y, r, solid.r).some(([px, py]) => !freeSolid(px, py)) || shedArea(x, y, r, solid.r).some(([px, py]) => !freeSolid(px, py))) return false;
          // 蔵は戸口の先（倒れた戸の先。モデルの +y）も空ける（戸口が物や崖に塞がれた蔵に見えないように。通りや広場に面するのはよい）。
          if (thing === 'granary' && !free1(x - Math.sin(r) * GRANARY_DOOR, y + Math.cos(r) * GRANARY_DOOR)) return false;
          // 足もとより高い地面（崖の上の台）がそばにあれば建てない。カメラの向きによって、手前の高い地面に建物の下が隠れて欠ける。
          const base = this.cliffs.lift(x, y);
          const R = solid.r + BURY_MARGIN; // 丸の内を、マスの間隔のグリッドで隈なく見る（放射に見ると、遠くで間が開いて細い崖を見落とす）
          for (let dy = -R; dy <= R; dy += CELL) for (let dx = -R; dx <= R; dx += CELL) if (dx * dx + dy * dy <= R * R && this.cliffs.lift(x + dx, y + dy) > base + 1) return false;
          if (scene.solids.some((o) => dist(o.x, o.y, x, y) < o.clear + clear)) return false;
          scene.solids.push({ x, y, clear, thing });
          return true;
        }
        if (!free1(x, y)) return false;
        // 黒い水の溜まりは平たく描くので、布の亡骸にかかると亡骸の下の方が溜まりに塗られる。互いに溜まりの半ばの長さと亡骸の半ばを離す。
        // 積みすぎて後で除く亡骸も数える（除くかは積んだ後で決まる。溜まりの置ける所が少し狭まるだけ）。
        if (thing === 'blackwater' || thing === 'shrouded') {
          const other = thing === 'blackwater' ? scene.shrouds : scene.pools;
          if (other.some((o) => dist(o.x, o.y, x, y) < POOL_HALF + SHROUD_HALF)) return false;
          // 溜まりは平たく広いので、真ん中だけでなく広がり（向きはまだ決まらないので、長い方の半ばの丸にかかるマスすべてを）も
          // 道・水・目印にかけない。二つ目の溜まりは一つ目と重ねない（重なると一つの汚れた塊に見える）。
          if (thing === 'blackwater') {
            // 向きはまだ決まらないので、二つの溜まりは長い方の半ばの二つ分を離す。広がりは平らな地面に（崖の段をまたぐと、平たい溜まりが浮くか沈む）。
            if (scene.pools.some((o) => dist(o.x, o.y, x, y) < POOL_HALF * 2)) return false;
            const base = this.cliffs.lift(x, y);
            for (const [px, py] of poolSpread(x, y)) if (!free1(px, py) || Math.abs(this.cliffs.lift(px, py) - base) > 1) return false;
          }
          (thing === 'blackwater' ? scene.pools : scene.shrouds).push({ x, y });
        }
        if ((thing === 'starved' || thing === 'emptysack') && scene.solids.some((o) => dist(o.x, o.y, x, y) < o.clear + (thing === 'starved' ? STARVED_HALF : SACK_R))) return false;
        if (thing === 'emptysack') {
          // 袋は骸の上に置かない。
          if (scene.lain.some((o) => segDist(x, y, o.axis[0], o.axis[1], o.axis[2], o.axis[3]) < STARVED_W / 2 + SACK_R)) return false;
          scene.sacks.push({ x, y });
        }
        if (thing === 'starved') {
          // 一人ずつ力尽きたので、重ねずに間をあける（重なると積んだ山に見え、疫病の跡と紛れる）。
          if (scene.lain.some((o) => dist(o.x, o.y, x, y) < STARVED_GAP)) return false;
          const rot = bodyRot(x, y);
          if (rot == null) return false;
          scene.lain.push({ x, y, rot, axis: bodyAxis(x, y, rot) });
        }
        return true;
      };
      // 前が塞がっていれば（崖・家の跡、建物の場面なら通りも）、穢れの元の脇へ回して寄せる。
      // 小さな目印でも、目印そのものの空ける丸（物の r）の外から始める。
      const sides = [0, 1.1, -1.1, 2.2, -2.2].map((da) => ({ ...a, dir: a.dir + da, r: Math.max(f.reach * 0.7, mark.r + 4) }));
      const from = out.length, placedFrom = placed.length;
      placeScenes(rng, bag, sides, { where: 'source', cause: s.source.cause }, 1, free, out, placed, false, begin);
      // 飢えの町の跡は、蔵と穢れの元の間で人が力尽きている形にする。蔵が場所を取って骸が置けず場面ごと置けなかったか、
      // 蔵より穢れの元の近くに骸がいなければ、置き直す（二度は蔵ありで、だめなら蔵なしで。骸と鴉だけでも跡は残す）。
      // 初めに形の揃った町では、置き直しの乱数は引き足さない。
      if (s.source.cause === 'famine') {
        const cause = s.source.cause;
        refamine(out, from, placed, placedFrom, scene, s.sourceX, s.sourceY, (bare) => {
          noShed = bare;
          placeScenes(rng, bag, sides, { where: 'source', cause }, 1, free, out, placed, false, begin);
          noShed = false;
        });
      }
      // 跡の要（見捨てられた町の鐘の台。ほかの落ち方は場面のどれか）が置けなければ（坂の上で、そばに高い地面がある・市場町の通りや家の跡が
      // 穢れの元のまわりを埋めるなど）、八方へ、少しずつ遠くからも探し直す。見つからなければ初めの置き方に戻す。
      // 要が置けた世界は乱数を引き足さないので変わらない。飢えの町は骸の並びを確かめて置き直す（上の refamine）ので、ここでは探さない。
      // FAR_NEAR より遠くは、その向きの場面の先（輪の上から空ける丸ほど先）が場所の内にある向きだけ（町の跡の外の野に跡を置かない）。
      const key = s.source.cause === 'abandoned' ? 'bellframe' : null;
      const hasKey = () => out.slice(from).some((it) => key === null || it.thing === key);
      if (s.source.cause !== 'famine' && !hasKey()) {
        const ctx: SceneCtx = { where: 'source', cause: s.source.cause };
        const reach = Math.max(0, ...SCENES.filter((b) => b.anchors.includes('source') && (b.fit?.(ctx) ?? 1) > 0).map((b) => b.clear));
        const first = out.splice(from), firstPlaced = placed.splice(placedFrom);
        for (let far = 0; !hasKey() && far <= FAR_MAX; far += 20) {
          const round = Array.from({ length: 8 }, (_, i) => ({ ...a, dir: a.dir + (i * Math.PI) / 4, r: sides[0].r + far }))
            .filter((o) => far <= FAR_NEAR || dist(s.x, s.y, o.x + Math.cos(o.dir) * (o.r + reach), o.y + Math.sin(o.dir) * (o.r + reach)) <= s.r);
          if (!round.length) continue;
          for (let t = 0; t < 2 && !hasKey(); t++) {
            out.length = from; placed.length = placedFrom;
            placeScenes(rng, bag, round, ctx, 1, free, out, placed, false, begin);
          }
        }
        if (!hasKey()) { out.length = from; out.push(...first); placed.length = placedFrom; placed.push(...firstPlaced); }
      }
      // 破られた囲いは、穢れの元の前を横切って立つ（倒れた卓の脚は内へ）。
      for (const it of out.slice(from)) if (it.thing === 'breach') it.rot = Math.atan2(it.y - s.sourceY, it.x - s.sourceX) + Math.PI / 2;
      for (const it of out.slice(from)) if (SOLID_SCENE[it.thing]) it.rot = solidRot(it.x, it.y, it.thing);
      // 鐘を鳴らし続けた者：鐘の台の綱の端を握ったまま、台の外の側に倒れている（頭は台の側）。
      // 真っすぐ外へ横たわる所がふさがっていれば（木や物が足もとにある）、綱の端を握ったまま体を少しずつ振って探す。どの向きも置けなければ置かない。
      for (const it of out.slice(from)) {
        if (it.thing !== 'bellframe') continue;
        const hx = it.x - Math.sin(it.rot) * ROPE_END, hy = it.y + Math.cos(it.rot) * ROPE_END; // 綱の端（台の前、+y）
        const straight = Math.round((it.rot + Math.PI / 2) / BODY_STEP) * BODY_STEP;
        // 向きは描く 16 の向きに揃えてから確かめる（揃える前の向きで確かめると、描いた時に端がずれて物にかかる）。
        for (const k of [0, 1, -1, 2, -2]) {
          const rot = straight + k * BODY_STEP, x = hx + Math.cos(rot) * STARVED_HALF, y = hy + Math.sin(rot) * STARVED_HALF, ax = bodyAxis(x, y, rot);
          if (!free1(x, y) || !free1(ax[0], ax[1]) || !free1(ax[2], ax[3])) continue;
          if (out.slice(from).some((o) => o !== it && SOLID_SCENE[o.thing] && segDist(o.x, o.y, ax[0], ax[1], ax[2], ax[3]) < solidClear(o.thing) + STARVED_W / 2)) continue;
          out.push({ thing: 'forsaken', x, y, rot, scene: it.scene, site: it.site });
          break;
        }
      }
      // 飢えた骸は、置く時に選んだ向きで横たわる。
      const lain = out.slice(from).filter((it) => it.thing === 'starved');
      layStarved(lain, scene);
      const axis = (it: SceneItem): Axis => bodyAxis(it.x, it.y, it.rot);
      // 飢えた骸には鴉が群がる（骸ごとに一〜三羽、骸の体のすぐ外で、体の方を向いてついばむ）。体の上に置くと、骸のスプライトに隠れる。
      // 数と場所は場所ごとの別の乱数で振る（世界の乱数から引くと、後ろで作る物の並びが飢えの町のある世界だけずれる）。
      const crowRng = new Rng((this.seed * 7919 + s.id * 104729) >>> 0);
      for (const it of lain) {
        const n = crowRng.int(1, 3);
        for (let k = 0; k < n; k++) {
          // 体の軸の上の一点から、横へ体の幅の外まで（頭か足の先なら、その先へ）。
          const t = crowRng.range(-1, 1), side = crowRng.chance(0.5) ? 1 : -1, off = crowRng.range(STARVED_W / 2 + 2, STARVED_W / 2 + 5);
          const px = it.x + Math.cos(it.rot) * t * STARVED_HALF, py = it.y + Math.sin(it.rot) * t * STARVED_HALF;
          const x = px - Math.sin(it.rot) * off * side, y = py + Math.cos(it.rot) * off * side;
          const near = (o: SceneItem) => { const [cx, cy, dx, dy] = axis(o); return segDist(x, y, cx, cy, dx, dy); };
          if (!free(x, y) || lain.some((o) => near(o) < STARVED_W / 2 + 1) || out.slice(from).some((o) => o.thing !== 'starved' && dist(o.x, o.y, x, y) < (SOLID_SCENE[o.thing] ? solidClear(o.thing) : 3))) continue;
          out.push({ thing: 'crow', x, y, rot: Math.atan2(py - y, px - x), scene: it.scene, site: it.site, on: out.indexOf(it) });
        }
      }
      // 後で置く戸口と通りの場面も、建物を空けて置く（場面の空ける丸は穢れの元のまわりだけで、蔵まで届かない）。地面の小物は描く側が空ける。
      for (const it of out.slice(from)) if (SOLID_SCENE[it.thing]) sheds.push({ x: it.x, y: it.y, clear: solidClear(it.thing) });
      // 黒い水の溜まりも、後の場面の物の下に広がらないよう空ける。
      // 後の場面の物は真ん中から SCENE_HALF を足して離すので、布の亡骸の体の角まで届く分を足す。
      for (const it of out.slice(from)) if (it.thing === 'blackwater') sheds.push({ x: it.x, y: it.y, clear: POOL_HALF + Math.max(0, SHROUD_HALF - SCENE_HALF) });
      // 鐘を鳴らし続けた者の体にも、後の場面の物をかけない。
      for (const it of out.slice(from)) {
        if (it.thing !== 'forsaken') continue;
        const ax = bodyAxis(it.x, it.y, it.rot); // 体の軸の両端と真ん中から、体の幅の半ばまで
        for (const [x, y] of [[ax[0], ax[1]], [it.x, it.y], [ax[2], ax[3]]]) sheds.push({ x, y, clear: STARVED_W / 2 + 2 });
      }
      // 焼けた骸は、穢れの元のそばのものを二人ずつ寄り添わせる（抱き合ったまま焼けた）。寄り添う相手は、体の横に同じ向きで。
      // 相手を置く所に、ほかの物（別の骸・梁）がかかれば寄り添わせない（重ねて描くと二つの骸が一つに潰れる）。灰の床は骸が横たわる所なので見ない。
      for (const it of out.slice(from)) {
        if (it.thing !== 'charred' || hypot(it.x - s.sourceX, it.y - s.sourceY) > f.reach * 0.7 + mark.r + 20) continue;
        const x = it.x - Math.sin(it.rot) * PAIR_GAP, y = it.y + Math.cos(it.rot) * PAIR_GAP;
        const crowded = out.slice(from).some((o) => o !== it && o.thing !== 'ashbed' && hypot(o.x - x, o.y - y) < PAIR_GAP);
        if (!crowded && free(x, y)) out.push({ ...it, x, y, rot: it.rot + 0.25 });
      }
      const over = stackBodies(out.slice(from));
      if (over.size) { const kept = out.splice(from).filter((it) => !over.has(it)); out.push(...kept); }
    }
    // 町の跡：戸口と通りの脇に 2〜3。
    for (const t of this.towns) {
      const tw = this.history.towns.find((o) => o.siteId === t.siteId);
      const ctx: SceneCtx = { where: 'town', cause: tw?.cause, knightFell: !!tw && this.history.knights.some((k) => k.town === tw.id && k.fate === 'fell') };
      placeScenes(rng, bag, t.anchors.filter((a) => a.kind === 'door' || a.kind === 'road'), ctx, rng.int(2, 3), ok, out, placed);
    }
    // 墓所と名のある騎士の墓：墓石の前に 1〜2（前は墓石の正面。描く向きと同じ決まりで求める）。
    for (const s of this.sites) {
      if (s.kind !== 'graveyard' && s.kind !== 'knightgrave') continue;
      const graves: Anchor[] = [];
      this.props.forEach((p, i) => {
        if (p.kind !== 'gravestone' || dist(p.x, p.y, s.x, s.y) > s.r * 1.1) return;
        graves.push({ kind: 'grave', x: p.x, y: p.y, dir: ((i * 2.399) % (Math.PI * 2)) * 0.2 + Math.PI / 2, r: 3, site: s.id });
      });
      placeScenes(rng, bag, graves, { where: 'grave' }, rng.int(1, 2), ok, out, placed);
    }
    // 古戦場：野に 2〜3。
    const bt = this.history.battle, field: Anchor[] = [];
    for (let i = 0; i < 10; i++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(0, bt.r * 0.8);
      field.push({ kind: 'field', x: bt.x + Math.cos(a) * d, y: bt.y + Math.sin(a) * d, dir: rng.range(0, Math.PI * 2), r: 0, site: -1 });
    }
    placeScenes(rng, bag, field, { where: 'battle' }, rng.int(2, 3), ok, out, placed);
    // 道ばた：道の 600 ほどごとの脇に、三割ほど。
    for (const road of this.roads) {
      let acc = rng.range(0, 600);
      for (let i = 1; i < road.length; i++) {
        const a = road[i - 1], b = road[i], len = dist(a.x, a.y, b.x, b.y);
        acc += len;
        if (acc < 600 || len < 1) continue;
        acc = 0;
        if (!rng.chance(0.3)) continue;
        const side = rng.chance(0.5) ? 1 : -1, n = Math.atan2(b.y - a.y, b.x - a.x) + side * Math.PI / 2;
        const x = (a.x + b.x) / 2 + Math.cos(n) * 16, y = (a.y + b.y) / 2 + Math.sin(n) * 16;
        // 起点も聖都のまわりの人の土地に置かない（物は ok が除くが、物が外にはみ出すと起点だけ内に残る）。
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 40) || this.nearHoly(x, y, HOLY_LAND)) continue;
        placeScenes(rng, bag, [{ kind: 'fork', x, y, dir: n, r: 0, site: -1 }], { where: 'road' }, 1, ok, out, placed);
      }
    }
    // 水辺：まれに花。
    for (const r of this.rivers) {
      for (let i = 4; i < r.pts.length - 4; i += 6) {
        if (!rng.chance(0.05)) continue;
        const p = r.pts[i], side = rng.chance(0.5) ? 1 : -1, f = flowDir(r, i);
        const nx = -f.y * side, ny = f.x * side;
        const x = p.x + nx * (p.w + 20), y = p.y + ny * (p.w + 20);
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 40) || this.nearHoly(x, y, HOLY_LAND)) continue;
        placeScenes(rng, bag, [{ kind: 'water', x, y, dir: Math.atan2(ny, nx), r: 0, site: -1 }], { where: 'water' }, 1, ok, out, placed);
      }
    }
    // 浄めた祭壇のまわり：四割ほどの場所に、浄めた後だけ見える花。
    for (const s of this.sites) {
      if (!rng.chance(0.4)) continue;
      placeScenes(rng, bag, [{ kind: 'source', x: s.sourceX, y: s.sourceY, dir: 0, r: this.markReach(s) > 0 ? this.markReach(s) + 15 : hasSourceThing(s) ? 45 : 10, site: s.id }], { where: 'purified' }, 1, ok, out, placed, true);
    }
  }

  /**
   * 壺・木箱を (x, y) のまわりに n 個まで寄せて置き、置いた数を返す。
   * inTown：落ちた集落の跡に置く時（集落のそばを避ける決まりを外し、建物と柵を避ける）。avoid：ほかに置かない所（町の跡の通りなど）。
   */
  placeCaches(rng: Rng, x: number, y: number, n: number, inTown = false, avoid?: (x: number, y: number) => boolean, lean: CacheLean = CACHE_LEAN.road): number {
    const put = (x: number, y: number): boolean => {
      if (avoid?.(x, y)) return false;
      if (inTown) {
        const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
        if (gx < 1 || gy < 1 || gx >= GRID_W - 1 || gy >= GRID_H - 1 || this.nav[gx + gy * GRID_W] !== N_FREE) return false;
        if (this.waterEdge(x, y) < 10) return false;
      } else if (!this.freeSpot(x, y, 8)) return false;
      if (this.caches.some((c) => Math.abs(c.x - x) < 9 && Math.abs(c.y - y) < 9)) return false;
      if (this.piles.some((p) => dist(p.x, p.y, x, y) < 16)) return false;
      if (this.sites.some((s) => dist(x, y, s.sourceX, s.sourceY) < 40)) return false;
      const kind = rng.chance(lean.pot) ? 'pot' : 'crate';
      const full = rng.chance(kind === 'pot' ? lean.food : lean.wood);
      this.caches.push({ x, y, kind, res: full ? (kind === 'pot' ? 'food' : 'wood') : null, amt: full ? rng.int(lean.amt[0], lean.amt[1]) : 0 });
      return true;
    };
    // 寄せて置く（二つ三つ並ぶ）。
    let placed = 0;
    for (let t = 0; placed < n && t < 20; t++) {
      const a = rng.range(0, Math.PI * 2), d = placed === 0 && t < 4 ? 0 : rng.range(6, 12);
      if (put(x + Math.cos(a) * d, y + Math.sin(a) * d)) placed++;
    }
    return placed;
  }

  /** 物を置ける空き地か（水・集落・物から離れている）。 */
  private freeSpot(x: number, y: number, m: number): boolean {
    if (x < 20 || y < 20 || x > WORLD_W - 20 || y > WORLD_H - 20) return false;
    if (this.waterEdge(x, y) < 10) return false;
    if (this.starts.some((s) => dist(x, y, s.x, s.y) < RING_R + 60)) return false;
    // 物は索引で近くだけを見る（世界じゅうの物を候補ごとになめると、置く所を何百も探す時に重い）。かかりうるのは真ん中が m + 当たりの大きさより近い物だけ。
    const props = this.props, R = m + this.propIndex().maxR;
    let hit = false;
    this.eachPropNear(x - R, y - R, x + R, y + R, (i) => {
      const p = props[i];
      if (!hit && !p.hidden && p.r > 0 && Math.abs(p.x - x) < m + p.r && Math.abs(p.y - y) < m + p.r && dist(p.x, p.y, x, y) < m * 0.5 + p.r) hit = true;
    });
    return !hit;
  }

  /**
   * 場所 s に瓦礫を count 個まで置き、置いた数を返す。spots（家の跡・壁ぎわ・通りなど、よい順の候補）があれば先に使い、
   * 足りない分だけ場所の円の中から引く。祭壇の主が起きる距離（100）より内には置かない。
   */
  placePiles(rng: Rng, s: Site, count: number, kind: Pile['kind'] = 'rubble', iron?: number, spots?: readonly { x: number; y: number }[]): number {
    let placed = 0;
    // reach：場所の中心からどこまで置くか（呼び手が渡した候補は、場所の円より外の崩れた家の脇でもよい）。
    const tryAt = (x: number, y: number, reach = s.r * 0.95): boolean => {
      if (dist(x, y, s.sourceX, s.sourceY) < 100 || dist(x, y, s.x, s.y) > reach) return false;
      if (this.waterEdge(x, y) < 10) return false;
      // 物は索引で近くだけを見る（陥落の跡に置く時は夜明けのフレームで、世界じゅうの物を候補ごとになめると重い）。
      let hit = false;
      this.eachPropNear(x - 60, y - 60, x + 60, y + 60, (i) => {
        const p = this.props[i];
        if (!hit && !p.hidden && Math.abs(p.x - x) < 60 && Math.abs(p.y - y) < 60 && dist(p.x, p.y, x, y) < (p.kind === 'ruin' || p.kind === 'townmark' || p.kind === 'landmark' ? 46 : p.r + 8)) hit = true;
      });
      if (hit) return false;
      if (this.piles.some((p) => dist(p.x, p.y, x, y) < 26)) return false;
      this.piles.push(iron != null ? { siteId: s.id, x, y, kind, iron } : { siteId: s.id, x, y, kind });
      placed++;
      return true;
    };
    if (spots?.length) {
      for (const p of spots) {
        if (placed >= count) break;
        tryAt(p.x, p.y, Infinity);
      }
      // 足りなければ、候補のまわりに寄せる（場所の円のどこかには散らさない）。寄せる幅は、通りの縁の候補（縁から 20 まで）から
      //   寄せても、通りから 50 の内に収まる幅（町の瓦礫は家の跡か通りの縁に寄る。town.test）。
      for (let t = 0; t < 800 && placed < count; t++) {
        const p = spots[rng.int(0, Math.min(spots.length, 12 + t) - 1)], a = rng.range(0, Math.PI * 2), d = rng.range(12, 28);
        tryAt(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, Math.max(s.r * 0.95, dist(p.x, p.y, s.x, s.y)));
      }
    }
    for (let t = 0; t < 400 && placed < count; t++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(12, s.r * 0.85);
      tryAt(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d);
    }
    return placed;
  }

  /**
   * 道（折れ線）。集落の門から近くの場所へ、また集落どうしを結ぶ（設計書 §48）。
   * 道は坂と水を避けたコストの低い道筋を通る：湖は回り込み、川は狭い所を渡り、先にある道には相乗りする（橋を分け合う）。
   * 渡る所には、流れに直角に橋を架け、道を橋の向きにそろえる。
   */
  private genRoads(): { x: number; y: number }[][] {
    const roads: { x: number; y: number }[][] = [];
    const cost = this.roadCost(), used = new Uint8Array(TW * TH);
    this.keepRoadsOutOfRings(cost);
    // 道は一番外の門に向けて引き、門から内の輪の門まで延ばす（集落はまだ小さな輪のことがあり、一番外の門で止めると、
    // 道は今の門の手前の野原で切れる）。柵の内に入った分は、集落を開く・輪を広げる時に村の土で塗られる。
    type GateWay = { gate: Gate; inner: { x: number; y: number }[] };
    const nearestGate = (cx: number, cy: number, tx: number, ty: number): GateWay => {
      const gs = makeGates(cx, cy), j = dist(gs[1].x, gs[1].y, tx, ty) < dist(gs[0].x, gs[0].y, tx, ty) ? 1 : 0;
      return { gate: gs[j], inner: RING_RADII.slice(0, -1).map((_, lv) => makeGates(cx, cy, lv)[j]) };
    };
    const road = (from: GateWay, tx: number, ty: number, link: boolean, tail: { x: number; y: number }[] = []) => {
      const gate = from.gate;
      const sx = gate.x + Math.cos(gate.angle) * ROAD_OUT, sy = gate.y + Math.sin(gate.angle) * ROAD_OUT;
      const path = this.roadPath(cost, used, sx, sy, tx, ty);
      let pts: { x: number; y: number }[] = [{ x: gate.x - Math.cos(gate.angle) * ROAD_IN, y: gate.y - Math.sin(gate.angle) * ROAD_IN }, { x: sx, y: sy }];
      pts.push(...path.slice(1, -1), { x: tx, y: ty });
      pts = smoothPath(pts, 3);
      pts = this.bridgeRoad(pts, link);
      for (const p of pts) {
        const tx2 = clamp(Math.floor(p.x / TCELL), 0, TW - 1), ty2 = clamp(Math.floor(p.y / TCELL), 0, TH - 1);
        used[tx2 + ty2 * TW] = 1;
      }
      // 輪の内の分は、橋を架ける・相乗りの道筋には数えない（柵の内に橋を架けたり、ほかの道を輪の内へ引き込んだりしない）。
      roads.push([...from.inner, ...pts, ...tail]);
    };
    // 古い街道を先に：今の道は、重なる所では古い街道に相乗りする（設計書 §52）。
    this.genOldRoads(cost, used, nearestGate);
    // 集落どうし（門から門へ）を先に：大きな道に、場所への小道が相乗りする。結ぶのは近い集落どうしだけ（startLinks）。
    const links = this.startLinks();
    for (let i = 0; i < this.starts.length; i++)
      for (let j = i + 1; j < this.starts.length; j++) {
        if (!links.has(i * this.starts.length + j)) continue;
        const a = this.starts[i], b = this.starts[j];
        const ga = nearestGate(a.x, a.y, b.x, b.y), gb = nearestGate(b.x, b.y, a.x, a.y);
        const g = gb.gate;
        road(ga, g.x + Math.cos(g.angle) * ROAD_OUT, g.y + Math.sin(g.angle) * ROAD_OUT, true, [{ x: g.x - Math.cos(g.angle) * ROAD_IN, y: g.y - Math.sin(g.angle) * ROAD_IN }, ...gb.inner.slice().reverse()]);
      }
    // 聖都に寄せた村から、聖都の門へ。
    for (const st of this.starts) {
      if (!st.holy) continue;
      const e = this.holyGate(st.x, st.y);
      road(nearestGate(st.x, st.y, e.pt.x, e.pt.y), e.pt.x, e.pt.y, true, e.inner);
    }
    this.starts.forEach((st) => {
      for (const s of this.sites) {
        if (dist(st.x, st.y, s.x, s.y) > 1300) continue;
        // 崩れた大橋は川の真ん中なので、岸の祭壇へ引く（真ん中へ引くと、渡れない水の手前で道が切れて橋が架かる）。
        const at = s.special === 'bridge' && this.brokenBridge ? { x: s.sourceX, y: s.sourceY } : s;
        // 柵と堀に囲まれた丘は、門の外へ引き、門から真ん中へ延ばす（柵を越えて真ん中へ引かない。設計書 §60）。
        if (s.enclosure) {
          const o = gateOut(s), n = gateIn(s);
          road(nearestGate(st.x, st.y, o.x, o.y), o.x, o.y, false, [n, { x: s.x, y: s.y }]);
          continue;
        }
        road(nearestGate(st.x, st.y, at.x, at.y), at.x, at.y, false);
      }
    });
    this.roadBuf = null;
    this.nameBridges();
    this.placeFords();
    return roads;
  }

  /**
   * 道で結ぶ集落の組（i < j を i * 数 + j で）。どの集落も近い二つと結び、離れた連結成分どうしは一番近い組で一つにつなぐ
   * （どの集落からも道をたどってほかのどの集落へも行ける）。集落が三つまでなら、すべての組になる。
   * 世界の端から端へ何本も道を引かない（道ばかりの野になり、生成も重い）。
   */
  private startLinks(): Set<number> {
    return nearLinks(this.starts);
  }

  /**
   * 古い街道（設計書 §52）：昔の町（廃村とプレイヤーの集落の町）と疫病の出どころを、近いどうしで結ぶ（nearLinks）。
   * 街道沿いに崩れた世界では、落ちた順に隣の町へ続く道も結ぶ（死者は街道をたどって町から町へ来た）。
   * プレイヤーの集落の町へは、今の道と同じく門へ引く。橋は石のアーチ。
   */
  private genOldRoads(cost: Float32Array, used: Uint8Array, nearestGate: (cx: number, cy: number, tx: number, ty: number) => { gate: Gate; inner: { x: number; y: number }[] }): void {
    const h = this.history, origin = this.sites[h.originSiteId];
    const nodes: { x: number; y: number; home: boolean; holy?: boolean }[] = h.towns.map((t) => ({ x: t.x, y: t.y, home: t.home }));
    if (origin) nodes.push({ x: origin.x, y: origin.y, home: false });
    // 聖都は街道の交わり：近い昔の町のいくつもから、街道が聖都の門へ集まる（§34）。
    const hc = nodes.length;
    nodes.push({ x: this.holy.x, y: this.holy.y, home: false, holy: true });
    const n = nodes.length, links = nearLinks(nodes);
    if (h.collapse === 'road' && origin) {
      const chain = [n - 2, ...h.towns.filter((t) => !t.home).sort((a, b) => a.order - b.order).map((t) => t.id)];
      for (let i = 1; i < chain.length; i++) links.add(Math.min(chain[i - 1], chain[i]) * n + Math.max(chain[i - 1], chain[i]));
    }
    const byNear = [...Array(hc).keys()].sort((a, b) => dist(nodes[a].x, nodes[a].y, this.holy.x, this.holy.y) - dist(nodes[b].x, nodes[b].y, this.holy.x, this.holy.y));
    for (const j of byNear.slice(0, HOLY_ROADS)) links.add(j * n + hc);
    // 町の端（家の跡の並ぶ円）。町の中を通る分は町の通りに任せ、塗らない（paintGround は瓦礫の土を塗り替えない）。
    const end = (a: { x: number; y: number; home: boolean; holy?: boolean }, b: { x: number; y: number }) => {
      if (a.holy) return this.holyGate(b.x, b.y);
      if (!a.home) return { pt: { x: a.x, y: a.y }, inner: [] as { x: number; y: number }[] };
      const gw = nearestGate(a.x, a.y, b.x, b.y), g = gw.gate;
      return { pt: { x: g.x + Math.cos(g.angle) * ROAD_OUT, y: g.y + Math.sin(g.angle) * ROAD_OUT }, inner: [...gw.inner, { x: g.x - Math.cos(g.angle) * ROAD_IN, y: g.y - Math.sin(g.angle) * ROAD_IN }] };
    };
    for (const k of [...links].sort((p, q) => p - q)) {
      const a = nodes[Math.floor(k / n)], b = nodes[k % n];
      const ea = end(a, b), eb = end(b, a);
      const path = this.roadPath(cost, used, ea.pt.x, ea.pt.y, eb.pt.x, eb.pt.y);
      let pts = smoothPath([ea.pt, ...path.slice(1, -1), eb.pt], 3);
      pts = this.bridgeRoad(pts, false, true);
      for (const p of pts) used[clamp(Math.floor(p.x / TCELL), 0, TW - 1) + clamp(Math.floor(p.y / TCELL), 0, TH - 1) * TW] = 1;
      this.oldRoads.push([...ea.inner, ...pts, ...eb.inner.slice().reverse()]);
    }
  }

  /** 道を引くコスト（高さの粗いマスごと。湖と崩れた大橋のまわりの水は通れない＝無限）。 */
  private roadCost(): Float32Array {
    const c = new Float32Array(TW * TH), h = this.terrain.h, bb = this.brokenBridge;
    // マスの中心で測るうねりは、行ごとにノイズの四隅を使い回す。
    const noise = new BandNoise(this.seed + 13, 260 / TCELL, 0.5, TW);
    for (let ty = 0; ty < TH; ty++) {
      const wave = noise.row(ty + 0.5);
      for (let tx = 0; tx < TW; tx++) {
        const i = tx + ty * TW, x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
        const e = this.water.at(x, y);
        if (e < 0 && (this.water.nearLake(x, y) >= 0 || (bb && dist(x, y, bb.x, bb.y) < bb.half + 160))) { c[i] = Infinity; continue; }
        const gx = h[Math.min(TW - 1, tx + 1) + ty * TW] - h[Math.max(0, tx - 1) + ty * TW];
        const gy = h[tx + Math.min(TH - 1, ty + 1) * TW] - h[tx + Math.max(0, ty - 1) * TW];
        // 坂を嫌い、ゆるいうねり（道が少しだけ寄り道する）。水は渡るほど高い（狭い所を直角に渡る）。
        let v = 1 + hypot(gx, gy) * 160 + (wave[tx] - 0.5) * 0.6;
        if (e < 0) v += 9;
        else if (e < 14) v += 2;
        // 湖の口のそばの水は、ほとんど渡らない（湖の広さは窪みの形で決まり、nearLake の外まで伸びることがある。橋を湖の縁に架けない）。
        if (e < 0 && this.water.lakeAt(x, y) < 60) v += 400;
        c[i] = v;
      }
    }
    return c;
  }

  /**
   * 集落の一番外の輪の内（輪を広げると柵と家が建つ所）を、道がほとんど通れないコストにする。道は門の線から出入りし、
   * 門の向きと違う行き先へは輪の外を回る。通れなくはしない（湖と輪に挟まれた行き先へも、道が切れずに引ける）。
   * 道筋を探し始める点は門の外 ROAD_OUT にあり、その点のマスは輪の内に入らない。
   */
  private keepRoadsOutOfRings(cost: Float32Array): void {
    const R = RING_RADII[RING_RADII.length - 1] + RING_ROAD_GAP;
    for (const st of this.starts) {
      const x0 = clamp(Math.floor((st.x - R) / TCELL), 0, TW - 1), x1 = clamp(Math.floor((st.x + R) / TCELL), 0, TW - 1);
      const y0 = clamp(Math.floor((st.y - R) / TCELL), 0, TH - 1), y1 = clamp(Math.floor((st.y + R) / TCELL), 0, TH - 1);
      for (let ty = y0; ty <= y1; ty++)
        for (let tx = x0; tx <= x1; tx++)
          if (dist((tx + 0.5) * TCELL, (ty + 0.5) * TCELL, st.x, st.y) < R) cost[tx + ty * TW] += RING_ROAD_COST;
    }
    // 処刑場の丘の柵と堀の内も。道は門の外の点へ引く（設計書 §60）。
    for (const s of this.sites) {
      if (!s.enclosure) continue;
      const R = s.enclosure.r + DITCH_OUT + 8;
      const x0 = clamp(Math.floor((s.x - R) / TCELL), 0, TW - 1), x1 = clamp(Math.floor((s.x + R) / TCELL), 0, TW - 1);
      const y0 = clamp(Math.floor((s.y - R) / TCELL), 0, TH - 1), y1 = clamp(Math.floor((s.y + R) / TCELL), 0, TH - 1);
      for (let ty = y0; ty <= y1; ty++)
        for (let tx = x0; tx <= x1; tx++)
          if (dist((tx + 0.5) * TCELL, (ty + 0.5) * TCELL, s.x, s.y) < R) cost[tx + ty * TW] += RING_ROAD_COST;
    }
    // 聖都の市壁の内も。道は門から入る（門の外の点から引く）。
    const h = this.holy;
    const x0 = clamp(Math.floor((h.x - HOLY_WALL) / TCELL), 0, TW - 1), x1 = clamp(Math.floor((h.x + HOLY_WALL) / TCELL), 0, TW - 1);
    const y0 = clamp(Math.floor((h.y - HOLY_WALL) / TCELL), 0, TH - 1), y1 = clamp(Math.floor((h.y + HOLY_WALL) / TCELL), 0, TH - 1);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++)
        if (this.inHoly((tx + 0.5) * TCELL, (ty + 0.5) * TCELL, -RING_ROAD_GAP)) cost[tx + ty * TW] += RING_ROAD_COST;
  }

  /** 高さの粗いマスの上で、(sx, sy) から (tx, ty) へのコストの低い道筋（A*）。見つからなければまっすぐ。 */
  private roadPath(cost: Float32Array, used: Uint8Array, sx: number, sy: number, tx: number, ty: number): { x: number; y: number }[] {
    const N = TW * TH;
    const at = (x: number, y: number) => clamp(Math.floor(x / TCELL), 0, TW - 1) + clamp(Math.floor(y / TCELL), 0, TH - 1) * TW;
    const s = at(sx, sy), t = at(tx, ty);
    // 道ごとに世界じゅうの大きさの配列を作り直さない（広い世界では道の数も増える）。seen[k] が今の道の番号なら g・from は今の道の値、
    // その次の番号なら閉じたマス。それより小さければまだ訪問していない（g は無限、from は -1）。
    const buf = (this.roadBuf ??= { g: new Float32Array(N), from: new Int32Array(N), seen: new Uint32Array(N), stamp: 0, heap: new Heap() });
    const open = (buf.stamp += 2) - 1, shut = open + 1, g = buf.g, from = buf.from, seen = buf.seen;
    const heap = buf.heap;
    heap.clear();
    const tcx = t % TW, tcy = (t - tcx) / TW;
    // 残りの見積もりは、平らな所の一マスのコストほど。これより弱いと、できる道はほぼ同じまま探すマスが倍に増え、
    // 強いと既にある道（低いコストで通れる）に合流しにくくなる。
    const hfn = (x: number, y: number) => { const dx = x - tcx, dy = y - tcy; return Math.sqrt(dx * dx + dy * dy); };
    g[s] = 0; from[s] = -1; seen[s] = open; heap.push(s, hfn(s % TW, Math.floor(s / TW)));
    while (heap.size) {
      const c = heap.pop();
      if (c === t) break;
      if (seen[c] === shut) continue;
      seen[c] = shut;
      const cx = c % TW, cy = (c - cx) / TW;
      // 桂馬でも二マスまでしか進まないので、端から離れた所ではどの向きも範囲内。
      const border = cx < 3 || cy < 3 || cx >= TW - 3 || cy >= TH - 3;
      const base = g[c], here = cost[c];
      for (let j = 0; j < 16; j++) {
        if (border) {
          const x = cx + ROAD_DX[j], y = cy + ROAD_DY[j];
          if (x < 1 || y < 1 || x >= TW - 1 || y >= TH - 1) continue;
        }
        const k = c + ROAD_STEP[j];
        if (seen[k] === shut || cost[k] === Infinity) continue;
        // 桂馬の向きは、間のマスのコストも数える（水や崖の角を飛び越えないように）。
        const sum = here + cost[k];
        const step = (j < 8 ? ROAD_LEN[j] * sum / 2 : ROAD_LEN[j] * (sum + cost[c + ROAD_MID[j]]) / 3) * (used[k] ? 0.45 : 1);
        const ng = base + step;
        if (ng < (seen[k] === open ? g[k] : Infinity)) {
          g[k] = ng; from[k] = c; seen[k] = open;
          heap.push(k, ng + hfn(cx + ROAD_DX[j], cy + ROAD_DY[j]));
        }
      }
    }
    if (seen[t] < open && t !== s) return [{ x: sx, y: sy }, { x: tx, y: ty }];
    const out: { x: number; y: number }[] = [];
    for (let c = t; c >= 0; c = from[c]) { const cx = c % TW; out.push({ x: (cx + 0.5) * TCELL, y: ((c - cx) / TW + 0.5) * TCELL }); if (c === s) break; }
    out.reverse();
    out[0] = { x: sx, y: sy };
    return out;
  }

  /**
   * 道が川を渡る所に橋を架け、道を橋の向きにそろえる。近くにもう橋があれば、それを使う。
   * 岸をかすめるだけの所（同じ岸へ戻る）は、道を岸の上へ押し出す。
   */
  private bridgeRoad(pts: { x: number; y: number }[], link: boolean, old = false): { x: number; y: number }[] {
    const pd = (p: { x: number; y: number }, q: { x: number; y: number }) => hypot(p.x - q.x, p.y - q.y);
    for (let guard = 0; guard < 40; guard++) {
      let i0 = -1, i1 = -1;
      for (let i = 1; i < pts.length - 1; i++) {
        if (this.water.at(pts[i].x, pts[i].y) < 0) { if (i0 < 0) i0 = i; i1 = i; }
        else if (i0 >= 0) break;
      }
      if (i0 < 0) return pts;
      const mid = pts[(i0 + i1) >> 1], pin = pts[i0 - 1], pout = pts[Math.min(pts.length - 1, i1 + 1)];
      const nr = this.riverNear(mid.x, mid.y);
      if (!nr) { for (let i = i0; i <= i1; i++) pts.splice(i0, 1); continue; }
      // 湖の口のそばで渡る時は、橋を川に沿って湖から離す（湖の縁に橋を架けない。数点なら道は橋のたもとへつながる）。
      if (this.water.lakeAt(this.rivers[nr.river].pts[nr.i].x, this.rivers[nr.river].pts[nr.i].y) < 60) {
        const rv = this.rivers[nr.river].pts;
        let bi = nr.i, bl = -Infinity;
        for (let i = Math.max(0, nr.i - 4); i <= Math.min(rv.length - 1, nr.i + 4); i++) { const l = this.water.lakeAt(rv[i].x, rv[i].y); if (l > bl) { bl = l; bi = i; } }
        nr.i = bi;
      }
      const river = this.rivers[nr.river], rp = river.pts[nr.i], f = flowDir(river, nr.i);
      const side = (p: { x: number; y: number }) => (p.x - rp.x) * -f.y + (p.y - rp.y) * f.x;
      if (side(pin) * side(pout) > 0) {
        // かすめるだけ：岸の外へ押し出す。
        for (let i = i0; i <= i1; i++) {
          const q = pts[i], sd = side(q) >= 0 ? 1 : -1, e = this.water.at(q.x, q.y);
          q.x += -f.y * sd * (-e + 8); q.y += f.x * sd * (-e + 8);
        }
        continue;
      }
      // 橋：近くの橋を使うか、新しく架ける。
      let br = this.bridges.find((b) => b.river === nr.river && Math.abs(b.i - nr.i) * 12 < 90);
      if (!br) {
        const ang = snapAngle(Math.atan2(f.y, f.x) + Math.PI / 2);
        // 川が分かれ合わさる所や湖の口のそばでは、橋の向きの水が川の幅より遠くまで続く。橋は渡る水の端まで延ばす（桁の端の先が水に落ちないように）。
        let reach = 0;
        for (const sg of [1, -1])
          for (let d = 0; d < rp.w + 80 && this.water.at(rp.x + Math.cos(ang) * d * sg, rp.y + Math.sin(ang) * d * sg) < 0; d++) reach = Math.max(reach, d);
        br = { x: rp.x, y: rp.y, ang, half: (reach >= rp.w + 6 ? reach : rp.w) + 12, kind: 'wood', river: nr.river, i: nr.i, roads: 0, link: false };
        this.bridges.push(br);
      }
      br.roads++;
      if (link) br.link = true;
      if (old) br.old = true;
      else br.cur = true;
      let ax = Math.cos(br.ang), ay = Math.sin(br.ang);
      if ((pout.x - pin.x) * ax + (pout.y - pin.y) * ay < 0) { ax = -ax; ay = -ay; }
      const c = { x: br.x, y: br.y }, reach = br.half + 26;
      let j0 = i0 - 1; while (j0 > 0 && pd(pts[j0], c) < reach) j0--;
      let j1 = i1 + 1; while (j1 < pts.length - 1 && pd(pts[j1], c) < reach) j1++;
      const deck = [
        { x: c.x - ax * (br.half + 20), y: c.y - ay * (br.half + 20) },
        { x: c.x - ax * br.half, y: c.y - ay * br.half },
        { x: c.x + ax * br.half, y: c.y + ay * br.half },
        { x: c.x + ax * (br.half + 20), y: c.y + ay * (br.half + 20) },
      ];
      // 橋の上の点は水の上だが、次に探す時に橋として飛ばせるよう、印を付けて外で戻す。
      const before = pts.slice(0, j0 + 1), after = pts.slice(j1);
      const rest = this.bridgeRoad(after, link, old);
      return [...before, ...deck, ...rest];
    }
    return pts;
  }

  /** 太い川の、まっすぐで世界の端と湖から離れた所（崩れた大橋を架ける所）。 */
  private bigRiverSpots(): { x: number; y: number }[] {
    const cand: { x: number; y: number; s: number }[] = [];
    // 合流のそばは避ける（ほかの川が流れ込む所に架かった大橋は、どちらの川を渡るのか読めない）。
    const AWAY = 200;
    const nearOther = (ri: number, x: number, y: number) => this.rivers.some((o, oi) => oi !== ri && o.pts.some((q) => Math.abs(q.x - x) < AWAY && Math.abs(q.y - y) < AWAY && dist(q.x, q.y, x, y) < AWAY));
    this.rivers.forEach((r, ri) => {
      for (let i = 10; i < r.pts.length - 10; i += 3) {
        const p = r.pts[i];
        if (p.x < 300 || p.y < 300 || p.x > WORLD_W - 300 || p.y > WORLD_H - 300) continue;
        if (this.lakes.some((l) => dist(l.x, l.y, p.x, p.y) < l.r * 1.3 + 200) || this.water.lakeAt(p.x, p.y) < 60) continue;
        const a = flowDir(r, i - 6), b = flowDir(r, i + 6);
        const straight = a.x * b.x + a.y * b.y;
        if (straight < 0.9 || nearOther(ri, p.x, p.y)) continue;
        cand.push({ x: p.x, y: p.y, s: p.w + straight * 6 });
      }
    });
    return cand.sort((a, b) => b.s - a.s);
  }

  /**
   * 橋の種類を決める（設計書 §48）：細い流れと奥地は丸太、集落どうしの道は木、太い本流と古い町のそばは石のアーチ。
   */
  private nameBridges(): void {
    for (const b of this.bridges) {
      const w = this.rivers[b.river].pts[b.i].w;
      const town = this.sites.some((s) => s.kind === 'ruin' && dist(s.x, s.y, b.x, b.y) < 700);
      b.kind = b.old || w >= 22 || (b.link && town && w >= 14) ? 'stone' : !b.link && w < 11 ? 'log' : 'wood';
    }
  }

  /**
   * 浅瀬：川沿いに歩けば、遠くないうちに渡れる所（橋か浅瀬）が見つかるように置く（設計書 §48）。
   * 渡れる所の間が空いた所に、広く浅く遅く、まっすぐな所を選んで置く。源のそばは回り込めるので数えない。
   */
  private placeFords(): void {
    const GAP = 1100 / this.mods.wet, STEP = 12;
    const bb = this.brokenBridge;
    // ほかの川の点を近くから引く区画（一辺 60。縦横とも 60 未満の差の点は、隣までの区画に入っている）。
    const NEAR = 60, nbx = Math.ceil(WORLD_W / NEAR) + 2;
    const near = new Map<number, number[]>();
    this.rivers.forEach((o, oi) => o.pts.forEach((q) => {
      const k = Math.floor(q.x / NEAR) + 1 + (Math.floor(q.y / NEAR) + 1) * nbx;
      let a = near.get(k);
      if (!a) near.set(k, (a = []));
      a.push(oi, q.x, q.y);
    }));
    const otherNear = (ri: number, x: number, y: number): boolean => {
      const cx = Math.floor(x / NEAR) + 1, cy = Math.floor(y / NEAR) + 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const a = near.get(cx + dx + (cy + dy) * nbx);
        if (a) for (let j = 0; j < a.length; j += 3) if (a[j] !== ri && Math.abs(a[j + 1] - x) < NEAR && Math.abs(a[j + 2] - y) < NEAR) return true;
      }
      return false;
    };
    this.rivers.forEach((r, ri) => {
      const n = r.pts.length;
      const ok = (i: number) => {
        const p = r.pts[i];
        if (p.x < 60 || p.y < 60 || p.x > WORLD_W - 60 || p.y > WORLD_H - 60) return false;
        // 湖の広さは窪みの形で決まり、半径 r より遠くまで伸びることがある。湖の本当の縁（lakeAt）でも離す。
        if (this.lakes.some((l) => dist(l.x, l.y, p.x, p.y) < l.r * 1.8 + p.w + 40) || this.water.lakeAt(p.x, p.y) < 60) return false;
        if (bb && dist(bb.x, bb.y, p.x, p.y) < 260) return false;
        if (this.bridges.some((b) => dist(b.x, b.y, p.x, p.y) < 200)) return false;
        return !otherNear(ri, p.x, p.y);
      };
      const score = (i: number) => {
        const p = r.pts[i], a = flowDir(r, Math.max(0, i - 5)), b = flowDir(r, Math.min(n - 1, i + 5));
        return (1 - p.v) * 2 + (a.x * b.x + a.y * b.y) * 2 - p.w / 30 + valueNoise(i / 7, ri, this.seed + 61) * 0.6;
      };
      const marks = [0, ...this.bridges.filter((b) => b.river === ri).map((b) => b.i)];
      // 一回で間を一つ埋めるので、回数は川の長さに合わせる（長い川で、河口の手前まで届かずに止まらないように）。
      const tries = 30 + Math.ceil((n * STEP) / GAP) * 2;
      for (let guard = 0; guard < tries; guard++) {
        marks.sort((a, b) => a - b);
        let lo = -1, hi = -1;
        for (let k = 0; k < marks.length; k++) {
          const next = k + 1 < marks.length ? marks[k + 1] : n - 1;
          const lim = k + 1 < marks.length ? GAP : GAP * 0.5;
          if ((next - marks[k]) * STEP > lim) { lo = marks[k]; hi = next; break; }
        }
        if (lo < 0) break;
        const tail = hi === n - 1 && !marks.includes(n - 1);
        const from = lo + Math.round((GAP * 0.3) / STEP), to = tail ? n - 1 - Math.round(60 / STEP) : hi - Math.round((GAP * 0.3) / STEP);
        let best = -1, bs = -Infinity;
        for (let i = Math.max(1, from); i <= Math.min(n - 2, to); i++) {
          if (!ok(i)) continue;
          const sc = score(i);
          if (sc > bs) { bs = sc; best = i; }
        }
        if (best < 0) { marks.push(Math.round((lo + hi) / 2)); continue; } // 置けない間は、あきらめて先へ
        marks.push(best);
        const p = r.pts[best], f = flowDir(r, best);
        this.fords.push({ x: p.x, y: p.y, ang: Math.atan2(f.y, f.x), river: ri, i: best });
      }
    });
  }

  private paintGround(roads: { x: number; y: number }[][], oldRoads: { x: number; y: number }[][]): void {
    const BASE: Record<number, number> = { [B_FARM]: G_GRASS, [B_FOREST]: G_FOREST, [B_SWAMP]: G_SWAMP, [B_ASH]: G_WASTE, [B_HIGH]: G_ROCK, [B_BATTLE]: G_BATTLE };
    const field = groundNoise(this.seed + 33, FIELD_SCALE), wood = groundNoise(this.seed + 21, 300), glade = groundNoise(this.seed + 25, 200);
    for (let gy = 0; gy < GRID_H; gy++) {
      field.setRow(gy); wood.setRow(gy); glade.setRow(gy);
      for (let gx = 0; gx < GRID_W; gx++) {
        const b = this.terrain.biome[gx + gy * GRID_W];
        let g = BASE[b] ?? G_GRASS;
        // 農地には、捨てられた畑の跡と、ところどころの林。
        if (b === B_FARM) {
          if (field.at(gx) > FIELD_AT) g = G_FIELD;
          else if (wood.at(gx) > 0.66) g = G_FOREST;
        }
        if (b === B_FOREST && glade.at(gx) < 0.3) g = G_GRASS; // 森の中の空き地
        this.ground[gx + gy * GRID_W] = g;
      }
    }
    // 場所の土（場所の揺れた縁の内）。場所ごとに、まわりの四角のマスだけを塗る（マスごとにすべての場所をなめない）。重なれば後の場所が勝つ。
    // 集落の土は、集落を開く時に柵の広さに合わせて塗る（openSettlement）。
    for (const s of this.sites) {
      const R = s.r * 1.2;
      const gx0 = Math.max(0, Math.ceil((s.x - R) / CELL - 0.5)), gx1 = Math.min(GRID_W - 1, Math.floor((s.x + R) / CELL - 0.5));
      const gy0 = Math.max(0, Math.ceil((s.y - R) / CELL - 0.5)), gy1 = Math.min(GRID_H - 1, Math.floor((s.y + R) / CELL - 0.5));
      for (let gy = gy0; gy <= gy1; gy++)
        for (let gx = gx0; gx <= gx1; gx++) {
          const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
          if (Math.abs(x - s.x) > R || Math.abs(y - s.y) > R) continue;
          const ds = dist(x, y, s.x, s.y);
          const edge = s.r * (0.85 + valueNoise(x / 40, y / 40, this.seed + s.id) * 0.3);
          if (ds >= edge) continue;
          const b = this.terrain.biome[gx + gy * GRID_W];
          this.ground[gx + gy * GRID_W] = s.kind === 'graveyard' || s.kind === 'knightgrave' ? G_GRAVE : s.kind === 'special' && b !== B_ASH ? (b === B_SWAMP ? G_SWAMP : G_GRAVE) : G_RUIN;
        }
    }
    // マスの中心から道までの距離を測る範囲。半幅（古い街道は最大11、今の道は9）に丸め誤差の余裕を足す。
    const first = (a: number, b: number, half: number) => Math.ceil((Math.min(a, b) - half - 1) / CELL - 0.5);
    const last = (a: number, b: number, half: number) => Math.floor((Math.max(a, b) + half + 1) / CELL - 0.5);
    // 古い街道：草に埋もれかけて、筋の見える所と草に覆われた所が続く。森では草と木の根が深く覆い、見える所が少ない。
    // 今の道を後から塗るので、今の道が相乗りした所は今の道になる。
    for (const road of oldRoads) {
      for (let i = 0; i < road.length - 1; i++) {
        const a = road[i], b = road[i + 1];
        const minx = first(a.x, b.x, 11), maxx = last(a.x, b.x, 11);
        const miny = first(a.y, b.y, 11), maxy = last(a.y, b.y, 11);
        for (let gy = Math.max(0, miny); gy <= Math.min(GRID_H - 1, maxy); gy++)
          for (let gx = Math.max(0, minx); gx <= Math.min(GRID_W - 1, maxx); gx++) {
            const k = gx + gy * GRID_W, cur = this.ground[k];
            if (cur === G_VILLAGE || cur === G_GRAVE || cur === G_RUIN || cur === G_OLDROAD) continue;
            const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
            // 聖都の人の土地では、古い街道も今の人が通い、踏み固められた道のまま途切れない（§56）。
            if (this.holy && dist(x, y, this.holy.x, this.holy.y) < HOLY_WALL + HOLY_LAND_) {
              if (segDist(x, y, a.x, a.y, b.x, b.y) < 11) this.ground[k] = G_ROAD;
              continue;
            }
            const shown = valueNoise(x / 70, y / 70, this.seed + 73) - (cur === G_FOREST ? 0.2 : 0);
            if (shown < 0.32) continue;
            const half = 5 + valueNoise(x / 18, y / 18, this.seed + 74) * 5 * Math.min(1, (shown - 0.32) * 4);
            if (segDist(x, y, a.x, a.y, b.x, b.y) < half) this.ground[k] = G_OLDROAD;
          }
      }
    }
    // 道。
    for (const road of roads) {
      for (let i = 0; i < road.length - 1; i++) {
        const a = road[i], b = road[i + 1];
        const minx = first(a.x, b.x, 9), maxx = last(a.x, b.x, 9);
        const miny = first(a.y, b.y, 9), maxy = last(a.y, b.y, 9);
        for (let gy = Math.max(0, miny); gy <= Math.min(GRID_H - 1, maxy); gy++)
          for (let gx = Math.max(0, minx); gx <= Math.min(GRID_W - 1, maxx); gx++) {
            const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
            const k = gx + gy * GRID_W, cur = this.ground[k];
            if (cur === G_ROAD || cur === G_VILLAGE || cur === G_GRAVE || cur === G_RUIN) continue;
            if (segDist(x, y, a.x, a.y, b.x, b.y) < 9) this.ground[k] = G_ROAD;
          }
      }
    }
    // 町の跡の通りと広場は、踏み固められた道の色（荒れた土の上に）。
    for (const t of this.towns) {
      const s = this.sites[t.siteId];
      // 荒れた土の揺れた縁（場所の半径の 1.15 倍まで）まで見る（見ないと、縁を通って町の外へ出る桟橋への道が途切れた。外の道は道の塗りが塗る）。
      const x0 = Math.max(0, Math.floor((s.x - s.r * 1.2) / CELL)), x1 = Math.min(GRID_W - 1, Math.ceil((s.x + s.r * 1.2) / CELL));
      const y0 = Math.max(0, Math.floor((s.y - s.r * 1.2) / CELL)), y1 = Math.min(GRID_H - 1, Math.ceil((s.y + s.r * 1.2) / CELL));
      for (let gy = y0; gy <= y1; gy++)
        for (let gx = x0; gx <= x1; gx++) {
          const k = gx + gy * GRID_W;
          if (this.ground[k] !== G_RUIN) continue;
          const x = gx * CELL + 4, y = gy * CELL + 4;
          if (!onTownStreet(t, x, y)) continue;
          this.ground[k] = G_ROAD;
          if (dist(x, y, s.x, s.y) >= s.r) continue; // 町の円の外へ出る通りの端は、穢れの元の跡を置く所に数えない
          let cells = this.townStreetCells.get(t.siteId);
          if (!cells) this.townStreetCells.set(t.siteId, (cells = new Set()));
          cells.add(k);
        }
    }
    this.paintHoly();
    // 水：川と湖。浅瀬は流れに沿った短い帯、橋は橋の向きの細い帯（橋の下の水は橋に、岸は道に）。
    for (let k = 0; k < GRID_W * GRID_H; k++) if (this.water.edge[k] < 0) this.ground[k] = G_WATER;
    for (const f of this.fords) {
      const w = this.rivers[f.river].pts[f.i].w, fx = Math.cos(f.ang), fy = Math.sin(f.ang);
      this.eachCellNear(f.x, f.y, w + 20, (k, x, y) => {
        if (this.ground[k] === G_WATER && Math.abs((x - f.x) * fx + (y - f.y) * fy) < 16) this.ground[k] = G_FORD;
      });
    }
    // 岸の上のたもとは、渡る道の地面（古い街道だけが渡る橋は、古い街道の地面）。
    for (const b of this.bridges) this.eachBridgeCell(b, (k) => { this.ground[k] = this.water.edge[k] < 0 ? G_BRIDGE : this.ground[k] === G_VILLAGE ? G_VILLAGE : b.old && !b.cur ? G_OLDROAD : G_ROAD; });
  }

  /**
   * 聖都の地面（§34）：市壁の内は村の土。聖域の台の上は一面の白い敷石（上の神の都）、下の町の通りと広場は擦り減った石畳、
   * 小路は踏み固めた道（人の町）。まわりの人の土地は森と荒れ地を開いた草地にし、そこに耕された畑を開く（§56。残りは牧草地）。
   * 畑は都から外へ伸びる細長い短冊で、短冊の間には畦の草が残る。壁と道に近いほど多く開かれ、遠いほど牧草地が多い。
   */
  private paintHoly(): void {
    const h = this.holy, p = h.plan, deck = p.decks[0], seed = this.seed;
    const dc = Math.cos(deck.rot), ds = Math.sin(deck.rot);
    const TAME = HOLY_LAND * 0.55;
    // 人の土地を通る道（今の道と古い街道）の節。畑は道に近い所から開く。
    const segs: Seg[] = [], strips = new Map<number, boolean>();
    for (const r of [...this.roads, ...this.oldRoads]) for (let i = 0; i < r.length - 1; i++) {
      const a = r[i], b = r[i + 1];
      if (segDist(h.x, h.y, a.x, a.y, b.x, b.y) < HOLY_WALL + TAME + 160) segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
    }
    this.eachCellNear(h.x, h.y, HOLY_WALL + TAME, (k, x, y) => {
      const d = dist(x, y, h.x, h.y), wr = this.holyWallR(Math.atan2(y - h.y, x - h.x));
      if (d >= wr + 6) {
        const cur = this.ground[k];
        if (cur === G_ROAD || cur === G_OLDROAD || cur === G_VILLAGE || cur === G_WATER || cur === G_FORD || cur === G_BRIDGE) return;
        if (d < wr + TAME * (0.6 + valueNoise(x / 110, y / 110, seed + 97) * 0.55)) this.ground[k] = this.holyTilled(x, y, d, wr, segs, strips) ? G_TILLED : G_GRASS;
        return;
      }
      const du = (x - deck.x) * dc + (y - deck.y) * ds, dv = -(x - deck.x) * ds + (y - deck.y) * dc;
      if (Math.abs(du) < deck.w / 2 && Math.abs(dv) < deck.d / 2) { this.ground[k] = G_HOLY; return; }
      const paved = p.avenue.some((sg) => segDistance(x, y, sg) < 27) || p.streets.some((sg) => segDistance(x, y, sg) < 15) || p.squares.some((q) => dist(x, y, q.x, q.y) < q.r + 4);
      this.ground[k] = paved ? G_PAVE : p.lanes.some((sg) => segDistance(x, y, sg) < 11) ? G_ROAD : G_VILLAGE;
    });
  }

  /**
   * 聖都のまわりの、耕された畑の短冊か。短冊は都の真ん中から外へ伸び、輪ごと・角ごとにランダムに開くかを決める。
   * 開かれやすさは、壁に近いほど・道に近いほど高い（畑へ通う手間の少ない所から開く。§15）。
   */
  private holyTilled(x: number, y: number, d: number, wr: number, segs: Seg[], strips: Map<number, boolean>): boolean {
    const h = this.holy, seed = this.seed;
    const out = d - wr - 14;
    if (out < 0) return false;
    const ring = Math.floor(out / 80), mid = wr + 14 + (ring + 0.5) * 80;
    const a = Math.atan2(y - h.y, x - h.x), bin = a * mid / 40, strip = Math.floor(bin);
    // 短冊の間と、輪の間の畦（草の筋）。
    if (bin - strip < 0.14 || out - ring * 80 < 7) return false;
    // 開くかは短冊ごとに一度だけ決める（短冊の真ん中で道の近さを測る。マスごとに道をなめると重い）。
    const key = ring * 100003 + strip;
    const got = strips.get(key);
    if (got !== undefined) return got;
    const ca = (strip + 0.5) * 40 / mid, cx = h.x + Math.cos(ca) * mid, cy = h.y + Math.sin(ca) * mid;
    let road = 1e9;
    for (const sg of segs) road = Math.min(road, segDist(cx, cy, sg.ax, sg.ay, sg.bx, sg.by));
    const mo = (ring + 0.5) * 80;
    const near = Math.max(0, 1 - mo / (HOLY_LAND_ * 0.5)) * 0.55 + (road < 140 ? 0.3 * (1 - road / 140) : 0);
    // 短冊ごとの乱数（隣の短冊と似ないよう、なめらかなノイズでなく番号の混ぜ合わせで）。
    let k = Math.imul(strip ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(ring + seed, 0xc2b2ae35);
    k ^= k >>> 13; k = Math.imul(k, 0x27d4eb2f); k ^= k >>> 15;
    const open = (k >>> 0) / 4294967296 < 0.18 + near;
    strips.set(key, open);
    return open;
  }

  /** (x, y) から r の四角に入るマス（番号とマスの真ん中）。 */
  private eachCellNear(x: number, y: number, r: number, fn: (k: number, cx: number, cy: number) => void): void {
    const gx0 = Math.max(0, Math.floor((x - r) / CELL)), gx1 = Math.min(GRID_W - 1, Math.ceil((x + r) / CELL));
    const gy0 = Math.max(0, Math.floor((y - r) / CELL)), gy1 = Math.min(GRID_H - 1, Math.ceil((y + r) / CELL));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) fn(gx + gy * GRID_W, gx * CELL + CELL / 2, gy * CELL + CELL / 2);
  }

  /** 橋の床のマス（橋の向きに half、幅は斜めでもつながる太さ）。 */
  private eachBridgeCell(b: { x: number; y: number; ang: number; half: number }, fn: (k: number) => void): void {
    const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
    this.eachCellNear(b.x, b.y, b.half + 12, (k, x, y) => {
      const dx = x - b.x, dy = y - b.y;
      if (Math.abs(dx * ax + dy * ay) <= b.half + 4 && Math.abs(-dx * ay + dy * ax) <= 9) fn(k);
    });
  }

  /** 崩れた大橋が、直されていまは渡れるか（描く側が、落ちた所に渡した板を描くのに使う）。 */
  get brokenBridgeOpen(): boolean {
    return this.bridgeCells.length > 0;
  }

  /** 崩れた大橋を渡れるようにする（浄化した時と、読み込んだ時）。 */
  repairBridge(): void {
    const bb = this.brokenBridge;
    if (!bb) return;
    this.eachBridgeCell(bb, (k) => { if (this.ground[k] === G_WATER) { this.ground[k] = G_BRIDGE; this.bridgeCells.push(k); } });
    this.riverCells = null;
    this.groundDirty.push({ x0: bb.x - bb.half - 30, y0: bb.y - bb.half - 30, x1: bb.x + bb.half + 30, y1: bb.y + bb.half + 30 });
    this.rebuildBaseNav();
  }

  /** 崩れた大橋が再び穢れた：直した所を水に戻す（設計書 §19）。 */
  breakBridge(): void {
    const bb = this.brokenBridge;
    if (!bb || !this.bridgeCells.length) return;
    for (const k of this.bridgeCells) this.ground[k] = G_WATER;
    this.bridgeCells = [];
    this.riverCells = null;
    this.groundDirty.push({ x0: bb.x - bb.half - 30, y0: bb.y - bb.half - 30, x1: bb.x + bb.half + 30, y1: bb.y + bb.half + 30 });
    this.rebuildBaseNav();
  }

  private genProps(rng: Rng, roads: { x: number; y: number }[][]): void {
    const onRoad = propRoadTest(roads);
    const nearStart = (x: number, y: number, m: number) => this.starts.some((s) => Math.abs(x - s.x) < RING_R + m && dist(x, y, s.x, s.y) < RING_R + m);
    const okBase = (x: number, y: number, clear: number) => {
      if (x < 10 || y < 10 || x > WORLD_W - 10 || y > WORLD_H - 10) return false;
      const g = this.groundAt(x, y);
      if (g === G_WATER || g === G_FORD || g === G_BRIDGE) return false;
      if (this.waterEdge(x, y) < 6) return false;
      if (nearStart(x, y, clear)) return false;
      // 聖都の市壁の内と、門の前の開けた所には置かない。まわりの人の土地は開かれていて、林は所々に寄り合って残る。
      if (this.nearHoly(x, y, 70 + clear)) return false;
      if (this.nearHoly(x, y, HOLY_LAND * 0.55) && valueNoise(x / 90, y / 90, this.seed + 98) < 0.66) return false;
      // 崖の縁から足元までには置かない（崖の上に木や岩が乗って見え、通れない帯の中に物が埋もれる）。
      if (this.cliffs?.onBand(x, y, CLIFF_PROP_GAP)) return false;
      return true;
    };
    const maxGap = 16; // 岩を置く時の間隔。
    const propBins = placementBins<Prop>(32, 2);
    const addProp = (p: Prop) => {
      propBins.add(p, p.x, p.y, p.x, p.y, Math.max(maxGap, p.r + 8));
      this.props.push(p);
    };
    const crowded = (x: number, y: number, m: 10 | 14 | typeof maxGap) => {
      for (const p of propBins.at(x, y)) {
        const mm = Math.max(m, p.r + 8);
        if (Math.abs(p.x - x) < mm && Math.abs(p.y - y) < mm) return true;
      }
      return false;
    };
    // 渡し場の桟橋のまわりは、人と荷の出入りで開けていた（町の円の外の川べりに置くと、森の木に埋もれて見えなかった）。木・岩・崖・茂みを置かない。
    // 木はどこから生やす木も（森・集落のまわり・場所のまわり・焼け跡）ここで止める。
    const landings = this.towns.flatMap((t) => (t.landing ? [t.landing] : []));
    const nearLanding = (x: number, y: number) => landings.some((m) => Math.abs(x - m.x) < LANDING_CLEAR && dist(x, y, m.x, m.y) < LANDING_CLEAR);
    const tree = (x: number, y: number, variant: number) => { if (!nearLanding(x, y)) addProp({ kind: 'tree', variant, x, y, r: 4, amount: 3 }); };
    // 場所のまわりの木は、場所へ入る道の上には生えない（幹は誰もすり抜けないので、道を塞ぐ。設計書 §31「見た目とマス」）。
    // 乱数は呼ぶ側で引き終えているので、場所の中身を置く間の乱数列は変わらない（後で置く物は、すでにある物を避けて
    // 置くので、生やさなかった木のそばでは置き方が変わりうる）。
    const siteTree = (x: number, y: number, variant: number) => { if (!onRoad(x, y, 14)) tree(x, y, variant); };
    const ring = (s: Site, n: number, d0: number, d1: number, f: (x: number, y: number, i: number) => void) => {
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * d0, s.r * d1);
        f(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, i);
      }
    };
    // 場所の中身。
    for (const s of this.sites) {
      const b = s.biome ?? B_FARM;
      if (s.kind === 'graveyard') this.graveContents(rng, s, b as Biome, addProp, siteTree);
      else if (s.kind === 'ruin') {
        // 町の跡：レイアウト（town.ts）のとおりに、目印・聖堂の跡・通りに沿った崩れた家を置く。
        const tw = this.history.towns.find((t) => t.id === s.town);
        const plan = this.towns.find((t) => t.siteId === s.id);
        if (tw && plan) {
          addProp({ kind: 'townmark', variant: TOWN_KINDS.indexOf(tw.kind), x: plan.mark.x, y: plan.mark.y, r: 26, amount: 0, rot: plan.mark.rot });
          // 渡し場の町の、川べりの朽ちた桟橋（飾り）。
          // 当たりの広さは桟橋の長さほど（瓦礫・場面・ほかの物の間合いがこれで測るので、小さいと桟橋の板の上に物が乗った）。
          if (plan.landing) addProp({ kind: 'landing', variant: 0, x: plan.landing.x, y: plan.landing.y, r: LANDING_R, amount: 0, rot: plan.landing.rot });
          if (tw.kind !== 'abbey') addProp({ kind: 'ruin', variant: RUIN_CHAPEL, x: plan.chapel.x, y: plan.chapel.y, r: HOUSE_R, amount: 0, rot: doorRot(plan.chapel.door) });
          for (const l of plan.lots) {
            if (!l.house) continue;
            addProp({ kind: 'ruin', variant: b === B_HIGH ? rng.pick([1, 3]) : b === B_SWAMP ? rng.pick([0, 4]) : rng.int(0, 2), x: l.x, y: l.y, r: HOUSE_R, amount: 0, rot: doorRot(l.door) });
          }
          // 木は町の外れに、入口と反対の側から林のように群れて生える（通りと広場には生えない。§15 の 4）。
          const entry = Math.atan2(plan.streets[0].ay - s.y, plan.streets[0].ax - s.x);
          for (let g = 0; g < 2; g++) {
            const a = entry + Math.PI + rng.range(-1.2, 1.2), d = s.r * rng.range(1.0, 1.15);
            const grove = growCluster(rng, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, { step: 22, p0: 0.8, decay: 0.55, gens: 3, branch: 2, max: 5 }, (x, y) =>
              dist(x, y, s.x, s.y) > s.r * 0.88 && !plan.streets.some((st) => segDistance(x, y, st) < 30) && dist(x, y, plan.mark.x, plan.mark.y) >= 60 && !(plan.landing && dist(x, y, plan.landing.x, plan.landing.y) < LANDING_CLEAR));
            for (const p of grove) siteTree(p.x, p.y, b === B_ASH ? 7 : rng.int(5, 6));
          }
          for (const l of plan.lots) {
            if (l.house || !rng.chance(0.4)) continue;
            const x = l.x - Math.cos(l.door) * 26 + rng.range(-8, 8), y = l.y - Math.sin(l.door) * 26 + rng.range(-8, 8);
            siteTree(x, y, b === B_ASH ? 7 : rng.int(5, 7));
          }
          continue;
        }
        ring(s, 6, 0.4, 1.2, (x, y) => siteTree(x, y, b === B_ASH ? 7 : rng.int(5, 6)));
      } else {
        // 特別な場所・歴史の場所：中心に目印。
        const v = LANDMARKS.indexOf(s.special!);
        const big = s.special === 'giant' || s.special === 'quarry' || s.special === 'swords' ? 43 : s.special === 'bridge' ? 0 : 30;
        // 崩れた大橋のモデルは、橋の向き（流れに直角）に回して置く（モデルは x の向きに架かる）。
        const bb = s.special === 'bridge' ? this.brokenBridge : null;
        addProp({ kind: 'landmark', variant: v, x: s.x, y: s.y, r: big, amount: 0, ...(bb ? { rot: bb.ang } : {}) });
        if (s.special === 'swords') ring(s, 26, 0.2, 0.95, (x, y) => { if (dist(x, y, s.sourceX, s.sourceY) > 30 && dist(x, y, s.x, s.y) > 34) addProp({ kind: 'wreck', variant: rng.int(0, 2), x, y, r: 0, amount: 0 }); });
        else if (s.special === 'origin') ring(s, 10, 0.5, 1.1, (x, y) => siteTree(x, y, rng.int(5, 6)));
        else if (s.special === 'knightgrave') ring(s, 8, 0.4, 0.8, (x, y) => { if (dist(x, y, s.sourceX, s.sourceY) > 26 && dist(x, y, s.x, s.y) > 26) addProp({ kind: 'gravestone', variant: rng.int(0, 3), x, y, r: 3, amount: 0 }); });
        else if (s.enclosure) this.executionGround(s, new Rng(this.seed ^ 0x9a12 ^ (s.id << 8)), addProp, (x, y) => this.waterEdge(x, y) > 14 && !onRoad(x, y, 9) && !this.props.some((p) => p.r > 0 && dist(p.x, p.y, x, y) < p.r + 6));
        else if (s.special !== 'bridge') ring(s, 5, 0.6, 1.2, (x, y) => siteTree(x, y, b === B_ASH ? 7 : rng.int(5, 6)));
      }
    }
    const nearSite = (x: number, y: number, m: number) => this.sites.some((s) => Math.abs(x - s.x) < s.r + m && dist(x, y, s.x, s.y) < s.r + m);
    // 高地の崖：二本の等高線に沿って、通り道を空けながら岩の壁を置く。
    // 集落からは離すが、崖を背にした集落（edgeAt）の背の側だけは、始まりの柵の輪のすぐ外まで寄せる。
    const nearStartCliff = (x: number, y: number) => this.starts.some((st) => {
      const d = dist(x, y, st.x, st.y);
      if (d >= RING_R + 240) return false;
      if (st.edge !== 'cliff' || d < st.edgeR! - 10) return true;
      const da = Math.atan2(y - st.y, x - st.x) - st.edgeA!;
      return Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) > EDGE_CLIFF_SPREAD;
    });
    const levels = this.terrain.cliffLevels;
    const cand: CliffCand[] = [];
    for (let ty = 1; ty < TH - 1; ty++)
      for (let tx = 1; tx < TW - 1; tx++) {
        const i = tx + ty * TW;
        if (this.terrain.cb[i] !== B_HIGH) continue;
        const h = this.terrain.h[i];
        for (const L of levels) {
          if (h < L) continue;
          const nb = [i - 1, i + 1, i - TW, i + TW].filter((j) => this.terrain.h[j] < L);
          if (!nb.length) continue;
          const x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
          if (valueNoise(x / 230, y / 230, this.seed + 77) < CLIFF_PASS) continue; // 峠（通り道）
          if (nearStartCliff(x, y) || nearSite(x, y, 120) || nearLanding(x, y) || onRoad(x, y, 34) || this.nearHoly(x, y, 240)) continue;
          if (this.waterEdge(x, y) < 30) continue;
          // 物は等高線の上に寄せ、どの等高線の崖かを持たせる（崖の形は等高線から取る。src/world/cliffs.ts）。
          const li = levels.indexOf(L);
          let px = x + rng.range(-2, 2), py = y + rng.range(-2, 2);
          for (let k = 0; k < 3; k++) {
            const hh = this.terrain.hAt(px, py);
            const gx = (this.terrain.hAt(px + 8, py) - this.terrain.hAt(px - 8, py)) / 16, gy = (this.terrain.hAt(px, py + 8) - this.terrain.hAt(px, py - 8)) / 16;
            const g2 = gx * gx + gy * gy;
            if (g2 < 1e-12) break;
            const d = (L - hh) / g2;
            px += gx * d; py += gy * d;
          }
          if (Math.abs(px - x) > TCELL || Math.abs(py - y) > TCELL) continue;
          cand.push({ x: px, y: py, li, variant: rng.int(0, 2), cell: i });
        }
      }
    for (const c of this.keepCliffs(cand)) addProp({ kind: 'cliff', variant: c.variant, x: c.x, y: c.y, r: 9, amount: 0, level: c.li });
    this.cliffs = new CliffMap(this.terrain, levels, this.props, WORLD_W);
    this.cliffs.mounds = this.sites.filter((s) => s.enclosure).map((s) => ({ x: s.x, y: s.y, top: MOUND_TOP, foot: MOUND_FOOT, h: MOUND_H }));
    // 森の中の水辺の開け（設計書 §48・§15）：曲がりの内側の州は増水のたびに洗われて木が根づかず、
    //   ほかにも獣が水を飲みに降りる所が、大きなむらで所々に開く。開けていない所は森が水際まで来る。
    const waterOpen = (x: number, y: number): boolean => {
      const e = this.waterEdge(x, y);
      if (e > 70) return false;
      if (e < 40 && valueNoise(x / 170, y / 170, this.seed + 5500) > 0.72) return true;
      const nr = this.riverNear(x, y);
      if (!nr) return false;
      const P = this.rivers[nr.river].pts, i = nr.i;
      if (i < 4 || i > P.length - 5) return false;
      let k = 0;
      for (let j = i - 3; j <= i + 3; j++) {
        const a = P[j - 1], c = P[j], d = P[j + 1], ax = c.x - a.x, ay = c.y - a.y, bx = d.x - c.x, by = d.y - c.y;
        k += (ax * by - ay * bx) / ((hypot(ax, ay) || 1) * (hypot(bx, by) || 1));
      }
      const fl = hypot(P[i + 1].x - P[i - 1].x, P[i + 1].y - P[i - 1].y) || 1;
      const fx = (P[i + 1].x - P[i - 1].x) / fl, fy = (P[i + 1].y - P[i - 1].y) / fl;
      const side = -fy * (x - P[i].x) + fx * (y - P[i].y);
      return Math.abs(k) > 0.35 && side * k > 0 && e < 12 + 30 * Math.min(1, Math.abs(k));
    };
    // 木（土地ごとの濃さと種類）。
    const area = (WORLD_W * WORLD_H) / (3072 * 1536);
    for (let i = 0; i < 9000 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      const g = this.groundAt(x, y);
      const b = this.biomeAt(x, y);
      let dens = 0.07;
      if (g === G_FOREST) dens = b === B_FOREST ? 0.92 : 0.7;
      else if (g === G_ROAD || g === G_FIELD || g === G_TILLED) dens = 0;
      else if (b === B_SWAMP) dens = 0.16;
      else if (b === B_ASH) dens = 0.035;
      else if (b === B_HIGH) dens = 0.09;
      else if (b === B_BATTLE) dens = 0.02;
      if (!rng.chance(dens)) continue;
      if (!okBase(x, y, 70)) continue;
      if (g === G_FOREST && waterOpen(x, y)) continue;
      if (nearSite(x, y, 10) || nearLanding(x, y)) continue;
      if (crowded(x, y, 14)) continue;
      if (onRoad(x, y, 16)) continue;
      let variant: number;
      if (b === B_SWAMP) variant = rng.chance(0.7) ? rng.int(5, 6) : 0;
      else if (b === B_ASH || b === B_BATTLE) variant = rng.chance(0.75) ? 7 : rng.int(5, 6);
      else if (b === B_HIGH) variant = rng.chance(0.85) ? rng.int(3, 4) : 6;
      else if (b === B_FOREST) variant = fbm(x / 300, y / 300, this.seed + 41, 2) > 0.45 ? rng.int(3, 4) : rng.int(0, 2);
      else variant = rng.chance(0.06) ? rng.int(5, 6) : fbm(x / 300, y / 300, this.seed + 41, 2) > 0.6 ? rng.int(3, 4) : rng.int(0, 2);
      tree(x, y, variant);
    }
    // 岩：高地の岩場と崖の足元、町の跡の外れ（崩れた石垣・切り出した石）に寄せ、群れで置く（§15 の置き場所の決まり 3・4）。
    //   沼の泥には沈んでほとんどなく、大きなうねりで岩の多い所と何もない所を分ける。
    const cliffs = new Clearing(96);
    for (const p of this.props) if (p.kind === 'cliff') cliffs.add(p.x, p.y, 0);
    const ruinSites = this.sites.filter((o) => o.kind === 'ruin');
    const ROCK_BASE: Record<number, number> = { [B_HIGH]: 0.7, [B_ASH]: 0.22, [B_BATTLE]: 0.18, [B_FARM]: 0.1, [B_FOREST]: 0.1, [B_SWAMP]: 0.02 };
    const rockLayers: Layer[] = [
      { w: 0.6, at: (x, y) => (cliffs.has(x, y, 70) ? 1 : 0) },
      { w: 0.4, at: (x, y) => { let v = 0; for (const o of ruinSites) if (Math.abs(o.x - x) < o.r + 90) v = Math.max(v, near(Math.abs(dist(x, y, o.x, o.y) - o.r - 30), 0, 60)); return v; } },
    ];
    const rockSwell: Swell = { scale: 280, seed: this.seed + 5300, lo: 0.32, hi: 0.62 };
    const rockOk = (x: number, y: number) => okBase(x, y, 60) && !nearSite(x, y, 0) && !nearLanding(x, y) && !onRoad(x, y, 16) && !crowded(x, y, 16);
    for (let i = 0; i < 1550 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      const b = this.biomeAt(x, y);
      if (!rng.chance(density(x, y, ROCK_BASE[b] ?? 0.1, rockLayers, rockSwell))) continue;
      for (const q of growCluster(rng, x, y, { step: 18, p0: 0.55, decay: 0.5, gens: 2, branch: 2, max: 4 }, rockOk)) {
        // 同じ群れの先に置いた岩とも重ねない（群れを広げる時は、まだ置いていない仲間を見ない）。
        if (q.gen > 0 && crowded(q.x, q.y, 16)) continue;
        addProp({ kind: 'rock', variant: this.biomeAt(q.x, q.y) === B_HIGH ? rng.int(0, 3) : rng.int(0, 2), x: q.x, y: q.y, r: 6, amount: 4 });
      }
    }
    // 集落の近くには必ず採れる木と岩を置く（土地によって割合を変える）。
    for (const st of this.starts) {
      const b = st.biome;
      for (let i = 0; i < 26; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(RING_R + 50, RING_R + 190);
        const x = st.x + Math.cos(a) * d, y = st.y + Math.sin(a) * d;
        if (!okBase(x, y, 40) || onRoad(x, y, 16) || nearLanding(x, y)) continue;
        if (crowded(x, y, 14)) continue;
        const rock = b === B_HIGH || b === B_ASH ? i % 2 === 0 : i % 4 === 0;
        addProp(rock ? { kind: 'rock', variant: rng.int(0, 2), x, y, r: 6, amount: 4 } : { kind: 'tree', variant: b === B_HIGH ? rng.int(3, 4) : rng.int(0, 4), x, y, r: 4, amount: 3 });
      }
    }
    // 茂み（通れる飾り）：沼は葦、荒野は枯れ藪。水辺と沼に濃く、畑の跡は生け垣の名残でやや濃い。群れで置く（§15 の置き場所の決まり 3・4）。
    const BUSH_BASE: Record<number, number> = { [B_SWAMP]: 0.55, [B_FOREST]: 0.3, [B_FARM]: 0.22, [B_HIGH]: 0.12, [B_ASH]: 0.16, [B_BATTLE]: 0.16 };
    const wet: Layer = { w: 0.6, at: (x, y) => near(this.waterEdge(x, y), 6, 90) };
    const bushSwell: Swell = { scale: 180, seed: this.seed + 5400, lo: 0.3, hi: 0.6 };
    const bushOk = (x: number, y: number) => okBase(x, y, 20) && !nearSite(x, y, 0) && !nearLanding(x, y) && !onRoad(x, y, 12);
    for (let i = 0; i < 1000 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      const b = this.biomeAt(x, y);
      if (!rng.chance(density(x, y, BUSH_BASE[b] ?? 0.2, [wet], bushSwell))) continue;
      for (const q of growCluster(rng, x, y, { step: 10, p0: 0.7, decay: 0.55, gens: 3, branch: 2, max: 6 }, bushOk)) {
        // 姿は、その株の立つ土地で（群れが沼の縁を越えれば、越えた先は葦でない）。
        const qb = q.gen > 0 ? this.biomeAt(q.x, q.y) : b;
        addProp({ kind: 'bush', variant: qb === B_SWAMP ? 2 : qb === B_ASH || qb === B_BATTLE ? 3 : rng.int(0, 1), x: q.x, y: q.y, r: 0, amount: 0 });
      }
    }
    // 古戦場の骨と錆びた武具（通れる飾り）。
    const bt = this.history.battle;
    for (let i = 0; i < bt.r * 0.12; i++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(0, bt.r);
      const x = bt.x + Math.cos(a) * d, y = bt.y + Math.sin(a) * d;
      if (this.biomeAt(x, y) !== B_BATTLE || !okBase(x, y, 20) || nearSite(x, y, 10) || nearLanding(x, y) || onRoad(x, y, 12)) continue;
      addProp({ kind: 'wreck', variant: rng.int(0, 4), x, y, r: 0, amount: 0 });
    }
    // 薬草（沼地。設計書 §17）：沼の中でも水際に寄せ、二つ三つの株で生える（§15 の置き場所の決まり 3・4）。
    let herbs = 0;
    const herbOk = (x: number, y: number) => this.biomeAt(x, y) === B_SWAMP && okBase(x, y, 30) && !nearSite(x, y, 0) && !nearLanding(x, y) && !crowded(x, y, 10);
    for (let i = 0; i < 20000 * AREA_K && herbs < 90 * AREA_K; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (this.biomeAt(x, y) !== B_SWAMP) continue;
      if (!rng.chance(density(x, y, 0.08, [{ w: 0.9, at: wet.at }], null))) continue;
      for (const q of growCluster(rng, x, y, { step: 12, p0: 0.7, decay: 0.5, gens: 2, branch: 2, max: 3 }, herbOk)) {
        if (herbs >= 90) break;
        if (q.gen > 0 && crowded(q.x, q.y, 10)) continue; // 同じ株の先に置いた薬草とも重ねない
        addProp({ kind: 'herb', variant: rng.int(0, 1), x: q.x, y: q.y, r: 0, amount: 2 });
        herbs++;
      }
    }
  }

  /**
   * 処刑場の丘の中身（設計書 §60）：輪に沿って杭の柵と堀を巡らせ、正面に門、裏手に崩れた切れ目を置く。
   * 晒した首は門の側ほど多い（門へ向かう者に見せるために晒した）。門を出た道の両脇には、首を晒した杭が外へ向かって疎らになりながら並ぶ。
   * 丘の頂の絞首台（目印）の前に首切り台、頂の縁に吊り籠、門の外の道の脇に晒し台。
   * 乱数は呼ぶ側が別に用意する（ほかの生成に影響しないよう）。
   */
  private executionGround(s: Site, rng: Rng, addProp: (p: Prop) => void, clear: (x: number, y: number) => boolean): void {
    const e = s.enclosure!;
    const segLen = SEG_W * EX_SCALE;
    // 一切れの幅より少し狭い間隔で並べ、輪の曲がりで杭の列に隙間を空けない。
    const n = Math.ceil((Math.PI * 2 * e.r) / (segLen * 0.85));
    const step = (Math.PI * 2) / n;
    const kb = (((Math.round(angleGap(e.breach, e.gate) / step)) % n) + n) % n || Math.floor(n / 2);
    e.breach = e.gate + kb * step;
    const out = (SEG_D / 2 - STAKE_Y) * EX_SCALE;
    for (let k = 0; k < n; k++) {
      const a = e.gate + k * step;
      const near = Math.abs(angleGap(a, e.gate));
      const variant = k === 0 ? EX_GATE : k === kb ? EX_BREACH : rng.chance(0.06 + 0.6 * Math.exp(-((near / 0.9) ** 2))) ? EX_HEADS : EX_FENCE;
      const c = onRing(s, a, e.r + out);
      addProp({ kind: 'execution', variant, x: c.x, y: c.y, r: segLen / 2, amount: 0, rot: a - Math.PI / 2 });
    }
    // 柵の輪の外に立てる物は、水・道の上と、ほかの物の上には立てない（晒しの道は場所の縁の外まで延び、川や橋にかかることがある）。
    const put = (variant: number, at: { x: number; y: number }, rot: number, r: number, outside = false) => {
      if (outside && !clear(at.x, at.y)) return;
      addProp({ kind: 'execution', variant, x: at.x, y: at.y, r, amount: 0, rot });
    };
    // 首切り台は絞首台の前（門の側）。吊り籠は頂の縁の、門から見て左右。晒し台は門の外の道の脇。
    put(EX_BLOCK, onRing(s, e.gate, 74), e.gate, 8);
    put(EX_GIBBET, onRing(s, e.gate + 2.1, 96), e.gate + 2.1, 8);
    put(EX_GIBBET, onRing(s, e.gate - 2.3, 92), e.gate - 2.3, 8);
    put(EX_PILLORY, onRing(s, e.gate + 0.42, e.r + DITCH_OUT + 26), e.gate + Math.PI / 2, 8, true);
    // 晒しの道：門を出た道をたどり、両脇に首の杭を立てる。門から離れるほど疎らにする（§15）。
    const o = gateOut(s);
    const road = this.roads.find((r) => r.some((p) => dist(p.x, p.y, o.x, o.y) < 4));
    const pts: { x: number; y: number }[] = [];
    if (road) {
      const i0 = road.findIndex((p) => dist(p.x, p.y, o.x, o.y) < 4);
      // 道は集落から門へ向かうので、門より前の点をさかのぼる。
      for (let i = i0; i >= 0 && dist(road[i].x, road[i].y, o.x, o.y) < 200; i--) pts.push(road[i]);
    }
    if (pts.length < 2) for (let d = 0; d <= 200; d += 20) pts.push(onRing(s, e.gate, e.r + DITCH_OUT + 14 + d));
    let along = 0, next = 30, side = 1;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], L = dist(p.x, p.y, q.x, q.y);
      if (L < 1e-6) continue;
      while (along + L >= next) {
        const t = (next - along) / L, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
        const nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L;
        if (rng.chance(Math.max(0.1, 0.95 - next / 230))) put(EX_STAKE, { x: x + nx * 16 * side, y: y + ny * 16 * side }, rng.range(0, Math.PI * 2), 3, true);
        side = -side;
        next += 24 + rng.range(-4, 6);
      }
      along += L;
    }
    // 刑場の杭：首切り役人が最後に刎ねた者たちの首を、刑場の内へ向けて晒した（首は弔える骨として miasma.ts が載せる。
    // 役人の目になり、下ろすと死角ができる。設計書 §51）。吊り籠の間を避け、首切り台のまわりを囲む。
    // 乱数は柵と晒しの道の後で引く（ほかの物の並びを変えない）。
    const poles = POLE_ANGLES.slice(0, 3 + (rng.chance(0.5) ? 1 : 0));
    for (const pa of poles) {
      const a = e.gate + pa + rng.range(-0.12, 0.12);
      put(EX_POLE, onRing(s, a, PLAZA_R + 12), a + Math.PI / 2, 3); // モデルの +y（首の顔）を刑場の内（a + π）へ向ける
    }
  }

  /**
   * 墓所の中身：真ん中に穢れの元の納骨堂・霊廟（設計書 §51）、まわりに墓。形は土地で変える（沼なら半分沈んだ墓、高地なら岩の納骨堂など）。
   * 墓は納骨堂・霊廟の形の外に置く。
   */
  private graveContents(rng: Rng, s: Site, b: Biome, addProp: (p: Prop) => void, tree: (x: number, y: number, v: number) => void): void {
    const form = graveForm(b), variant = LANDMARKS.length + GRAVE_FORMS.indexOf(form);
    addProp({ kind: 'landmark', variant, x: s.x, y: s.y, r: GRAVE_MARK_R, amount: 0 });
    // 墓と木は、霊廟の形（戸口の前にあふれた骨まで）の外に置く。形の届く所（外接する円）から測る。
    const clear = (footprint(`landmark:${variant}`)?.reach ?? GRAVE_MARK_R) + 8;
    if (form === 'ossuary') {
      for (let i = 0; i < 7; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(clear, s.r * 0.85);
        addProp({ kind: 'gravestone', variant: rng.int(0, 3), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 3, amount: 0 });
      }
      for (let i = 0; i < 5; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * 0.8, s.r * 1.2);
        addProp({ kind: 'rock', variant: rng.int(0, 3), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 6, amount: 4 });
      }
      return;
    }
    const rows = 5, cols = 6;
    const ang = rng.range(-0.3, 0.3);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (rng.chance(form === 'sunken' ? 0.35 : 0.18)) continue;
        const jit = form === 'rows' ? 2 : 5;
        const lx = (c - (cols - 1) / 2) * 22 + rng.range(-jit, jit), ly = (r - (rows - 1) / 2) * 22 + rng.range(-jit, jit);
        const x = s.x + lx * Math.cos(ang) - ly * Math.sin(ang), y = s.y + lx * Math.sin(ang) + ly * Math.cos(ang);
        if (dist(x, y, s.x, s.y) < clear) continue;
        const variant = form === 'sunken' ? rng.int(4, 5) : form === 'charred' ? 6 : rng.int(0, 3);
        addProp({ kind: 'gravestone', variant, x, y, r: 3, amount: 0 });
      }
    const nTrees = form === 'grove' ? 10 : 4;
    for (let i = 0; i < nTrees; i++) {
      const a = rng.range(0, Math.PI * 2), d = form === 'grove' ? rng.range(s.r * 0.3, s.r * 1.1) : rng.range(s.r * 0.7, s.r * 1.1);
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (dist(x, y, s.x, s.y) < clear + 10) continue;
      tree(x, y, form === 'grove' ? rng.int(3, 4) : form === 'charred' ? 7 : rng.int(5, 6));
    }
  }

  // ---- 後から変わる地形（集落の誕生と陥落） ----

  /** 集落を開いた所：地面を村の土にし、輪の中の木や岩を片付ける。 */
  /** 村の土だけを塗り足す（柵の輪を広げた時。物は片付けないが、塗った土に覆われた空の蔵は片付き、その壁の内が通れるようになる）。 */
  paintVillage(x: number, y: number, r: number): void {
    this.paintDisc(x, y, r, G_VILLAGE, true);
    // 輪を広げて塗り足した土が空の蔵にかかれば、蔵は片付く（描かず、塞がない）。
    const opened = new Set<number>();
    this.openCoveredSheds(x, y, r * RAGGED_OUT, opened);
    if (!opened.size) return;
    this.remark(opened);
    this.navVersion++;
    this.noteLand(this.landOpened, opened);
  }

  /** r は村の土を塗る広さ（柵の輪のすぐ外まで）。縁はぼかし、輪を広げたら塗り足す。 */
  openSettlement(x: number, y: number, r = RING_RADII[0] + 30): void {
    this.paintVillage(x, y, r);
    this.clearAround(x, y, FIELD_R + 12, true); // 柵の外の田畑の分も（縁は不揃いに）
  }

  /** 落ちた集落の跡：地面を踏み荒らされた荒れ地にする。 */
  burnSettlement(x: number, y: number): void {
    this.paintDisc(x, y, RING_R * 0.6, G_RUIN, true);
  }

  private paintDisc(x: number, y: number, r: number, g: number, ragged = false): void {
    // 揺れた縁のいちばん外まで見る（半径までだと、縁が外へ揺れた所がグリッドの四角で直線に切れる）。
    const R = ragged ? r * RAGGED_OUT : r;
    const x0 = Math.max(0, Math.floor((x - R - 20) / CELL)), x1 = Math.min(GRID_W - 1, Math.ceil((x + R + 20) / CELL));
    const y0 = Math.max(0, Math.floor((y - R - 20) / CELL)), y1 = Math.min(GRID_H - 1, Math.ceil((y + R + 20) / CELL));
    for (let gy = y0; gy <= y1; gy++)
      for (let gx = x0; gx <= x1; gx++) {
        const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
        const edge = ragged ? r * (RAGGED_LO + valueNoise(cx / 40, cy / 40, this.seed + 77) * (RAGGED_OUT - RAGGED_LO)) : r;
        if (dist(cx, cy, x, y) >= edge) continue;
        const k = gx + gy * GRID_W;
        const cur = this.ground[k];
        if (cur === G_WATER || cur === G_FORD || cur === G_BRIDGE) continue;
        this.ground[k] = g;
      }
    this.groundDirty.push({ x0: x - R - 24, y0: y - R - 24, x1: x + R + 24, y1: y + R + 24 });
  }

  /** 円の中の物を片付ける（描かず、通れる）。 */
  clearAround(x: number, y: number, r: number, ragged = false): void {
    const gone: number[] = [];
    this.eachPropNear(x - r, y - r, x + r, y + r, (i) => {
      const p = this.props[i];
      if (p.hidden || Math.abs(p.x - x) > r || Math.abs(p.y - y) > r) return;
      const edge = ragged ? r * (0.78 + valueNoise(p.x / 70, p.y / 70, this.seed + 79) * 0.3) : r;
      if (dist(p.x, p.y, x, y) > edge) return;
      if (this.propSolid(p)) gone.push(i);
      p.hidden = true;
    });
    // 索引は区画ごとに物を返す。開けるマスと描き直す範囲は、これまでどおり物の番号順に記録する。
    gone.sort((a, b) => a - b);
    // 片付けた物のマスだけを開ける（地図全体は作り直さない）。
    // 崖はマスに番号を付けないので、形のマスをすべて開け、ほかの理由で塞がる所は塞ぎ直しに任せる。
    const opened = new Set<number>();
    for (const i of gone) {
      const p = this.props[i];
      if (p.kind !== 'cliff') { this.openCells(i, opened); continue; }
      // 崖は地面のテクスチャに描くので、描き直す（低い側へ落ちる日の影の分も）。
      const R = CLIFF_CELL_REACH + CLIFF_SHADE_REACH;
      this.groundDirty.push({ x0: p.x - R, y0: p.y - R, x1: p.x + R, y1: p.y + R });
      // 片付けた崖のそばでは、隣の崖も低くなって形が変わるので、届く所の崖のマスをすべて開けて塞ぎ直す。
      this.eachCliffReach(p, (k) => {
        this.noteRiverObstacle(k);
        if (this.propCell[k] !== -1 || this.baseNav[k] !== N_BLOCK || this.cellBlocks(k)) return;
        this.baseNav[k] = N_FREE;
        if (this.navOwner[k] < 0) this.nav[k] = N_FREE;
        opened.add(k);
      });
    }
    // 集落の地面に覆われた空の蔵も片付く（描く側も同じく隠す）。
    this.openCoveredSheds(x, y, r, opened);
    this.remark(opened); // 片付けた物は hidden なので、塞ぎ直す時に除かれる。
    this.navVersion++;
    this.noteLand(this.landOpened, opened);
  }

  /**
   * 場所（落ちた集落の跡の廃村）を足す。core：穢れの元（聖堂の跡の戸口）と落ち方。なければ祭壇を乱れのない向きに立てる。
   */
  addSite(kind: SiteKind, name: string, x: number, y: number, r: number, rng: Rng, core?: { x: number; y: number; core: SourceCore; cause: FallCause }): Site {
    const s = this.makeSite(this.sites.length, kind, name, x, y, r);
    const a = rng.range(0, Math.PI * 2); // 穢れの元があっても引く（跡のほかの物の乱数をずらさない）
    if (core) {
      s.sourceX = core.x;
      s.sourceY = core.y;
      s.source = makeSource(core.core, core.cause, this.sites.filter((o) => o.source?.cause === core.cause).length);
    } else {
      s.sourceX = x + Math.cos(a) * r * 0.5;
      s.sourceY = y + Math.sin(a) * r * 0.5;
    }
    s.biome = this.terrain.biomeAround(x, y, r);
    this.sites.push(s);
    // 後から足した祭壇も、作り直しを待たずに塞ぐ（読み込み直した時と同じマスにする）。
    // 塞いだマスを記録し、陸の連結成分のラベル付けはそのまわりだけを直す（集落が落ちた朝に、地図全体を数え直さない）。
    const blocked: number[] = [];
    this.blockAltar(s, blocked);
    this.noteLand(this.landBlocked, blocked);
    return s;
  }

  // ---- クエリ ----

  /**
   * 穢れの元・祭壇の前の、立てる所（主が現れ、挑む者が立ち、調べる所）。祭壇は小さいのですぐ手前、
   * 穢れの元（目印・聖堂の跡）は大きいので、そこから場所の真ん中へ向かって最初に空いた所。
   */
  sourceFront(s: Site): { x: number; y: number } {
    if (!hasSourceThing(s)) return { x: s.sourceX, y: s.sourceY + 14 };
    // 毎フレーム（調べる・主が起きる）呼ばれるので、歩ける所が変わるまでキャッシュしておく。
    // 門の開け閉めのように navVersion を上げずに変わるマスもあるので、キャッシュした所がまだ空いているかも見る。
    const c = this.fronts.get(s.id);
    if (c && c.nav === this.navVersion && (!c.free || this.nav[this.cellOf(c.at.x, c.at.y)] === N_FREE)) return c.at;
    const at = this.findSourceFront(s);
    this.fronts.set(s.id, { nav: this.navVersion, at, free: this.nav[this.cellOf(at.x, at.y)] === N_FREE });
    return at;
  }
  private fronts = new Map<number, { nav: number; at: { x: number; y: number }; free: boolean }>();

  /**
   * 場所の真ん中に立つ目印が穢れの元の時、そのモデルの届く半径（目印の外の縁までのおおよその距離。外接する円なので、辺の中ほどでは縁より外）。
   * そうでなければ 0（祭壇・町の目印・聖堂の跡は小さく、穢れの元から測ってよい）。
   */
  markReach(s: Site): number {
    return this.markInfo(s).r;
  }

  /** 場所の真ん中に立つ目印が穢れの元の時、その物の番号（そうでなければ -1）。 */
  markIndex(s: Site): number {
    return this.markInfo(s).i;
  }

  private markInfo(s: Site): { r: number; i: number } {
    if (!markSource(s) || s.sourceX !== s.x || s.sourceY !== s.y) return NO_MARK;
    let m = this.reaches.get(s.id);
    if (!m) {
      const i = this.props.findIndex((p) => p.kind === 'landmark' && p.x === s.x && p.y === s.y);
      m = i < 0 ? NO_MARK : { r: footprint(`landmark:${this.props[i].variant}`)?.reach ?? 0, i };
      this.reaches.set(s.id, m);
    }
    return m;
  }
  private reaches = new Map<number, { r: number; i: number }>();

  /** (x, y) から d の内に、物 i が塞ぐマスがあるか（大きな物の縁に寄ったかを、外接する円でなく形で見る）。 */
  nearProp(i: number, x: number, y: number, d: number): boolean {
    for (let cy = y - d; cy <= y + d; cy += CELL)
      for (let cx = x - d; cx <= x + d; cx += CELL) {
        if (this.propCell[this.cellOf(cx, cy)] === i && hypot(cx - x, cy - y) <= d) return true;
      }
    return false;
  }

  private findSourceFront(s: Site): { x: number; y: number } {
    const d0 = hypot(s.x - s.sourceX, s.y - s.sourceY);
    const base = d0 > 1 ? Math.atan2(s.y - s.sourceY, s.x - s.sourceX) : Math.PI / 2;
    const open = (x: number, y: number) => {
      for (const [dx, dy] of [[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) if (this.nav[this.cellOf(x + dx, y + dy)] !== N_FREE) return false;
      return true;
    };
    // 場所の目印（特別な場所・歴史の場所）は塀や縁で中を囲む物があり（修道院の壁・石切り場の穴）、囲まれた中は外から行けないので、モデルの外から探す。
    const reach = this.markReach(s);
    const d0s = reach > 0 ? reach + CELL / 2 : 16;
    for (let d = d0s; d < d0s + 104; d += CELL / 2)
      // 真ん中に立つ目印は向きの手がかりがない（いつも手前から探す）ので、手前が水や崖で塞がっていれば、ぐるりと回って探す。
      for (const da of reach > 0 ? FRONT_TURNS_ALL : FRONT_TURNS) {
        const x = s.sourceX + Math.cos(base + da) * d, y = s.sourceY + Math.sin(base + da) * d;
        if (open(x, y)) return { x, y };
      }
    return { x: s.sourceX, y: s.sourceY + 14 };
  }


  groundAt(x: number, y: number): number {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    return this.ground[gx + gy * GRID_W];
  }

  /** 歩く速さの倍率（沼地は遅い。設計書 §17）。 */
  walkMul(x: number, y: number): number {
    return (this.groundAt(x, y) === G_SWAMP ? 0.75 : 1) * this.snowMul;
  }

  cellOf(x: number, y: number): number {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    return gx + gy * GRID_W;
  }

  /**
   * 物の真ん中による粗いマス（PROP_BIN 四方）ごとの、物の番号の索引（マスごとに番号の若い順）。物の数が変わったら作り直す
   * （物は動かず、増えるだけ。物を動かす・取り除く処理を足す時は、ここも直す）。配列そのものが差し替わった時も作り直す。
   * 近くの物を探すたびに、世界じゅうの物をなめないため。
   */
  private propBins: { of: Prop[]; count: number; start: Int32Array; items: Int32Array; maxR: number; herbIndices: number[] } | null = null;

  /** 物の索引（物の数が変わった・配列が差し替わったら作り直す）。maxR は物の丸の半径のいちばん大きなもの。 */
  private propIndex(): { start: Int32Array; items: Int32Array; maxR: number; herbIndices: number[] } {
    const B = PROP_BIN, cols = PROP_COLS, rows = PROP_ROWS;
    let pb = this.propBins;
    if (!pb || pb.of !== this.props || pb.count !== this.props.length) {
      const props = this.props, n = props.length;
      const binOf = new Int32Array(n), start = new Int32Array(cols * rows + 1);
      const herbIndices: number[] = [];
      let maxR = 0;
      for (let i = 0; i < n; i++) {
        const c = clamp(Math.floor(props[i].x / B), 0, cols - 1), r = clamp(Math.floor(props[i].y / B), 0, rows - 1);
        binOf[i] = c + r * cols;
        start[binOf[i] + 1]++;
        if (props[i].kind === 'herb') herbIndices.push(i);
        if (props[i].r > maxR) maxR = props[i].r;
      }
      for (let b = 0; b < cols * rows; b++) start[b + 1] += start[b];
      const fill = start.slice(0, cols * rows), items = new Int32Array(n);
      for (let i = 0; i < n; i++) items[fill[binOf[i]]++] = i;
      pb = this.propBins = { of: props, count: n, start, items, maxR, herbIndices };
    }
    return pb;
  }

  /** 夜明けの生え直しで乱数を引くので、薬草の番号は元の順に返す。
   * 採っても量だけが変わる。ほかの物と薬草が入れ替わる処理を足す時は、物の索引を作り直すこと。 */
  herbIndices(): readonly number[] {
    return this.propIndex().herbIndices;
  }

  /** 物の丸の半径のいちばん大きなものを返す（eachPropNear で、丸が四角にかかる物まで拾うには、四角をこれだけ広げる）。 */
  propMaxR(): number {
    return this.propIndex().maxR;
  }

  /** 真ん中が [x0, x1] × [y0, y1] にかかるマスの物の番号を、一つずつ渡す（マスの中の物は、四角の外のこともある）。 */
  eachPropNear(x0: number, y0: number, x1: number, y1: number, each: (i: number) => void): void {
    const B = PROP_BIN, cols = PROP_COLS, rows = PROP_ROWS;
    const { start, items } = this.propIndex();
    const c0 = clamp(Math.floor(x0 / B), 0, cols - 1), c1 = clamp(Math.floor(x1 / B), 0, cols - 1);
    const r0 = clamp(Math.floor(y0 / B), 0, rows - 1), r1 = clamp(Math.floor(y1 / B), 0, rows - 1);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const b = c + r * cols;
        for (let j = start[b]; j < start[b + 1]; j++) each(items[j]);
      }
  }

  /** 物の状態（伐採など）が変わったら呼ぶ。 */
  rebuildBaseNav(): void {
    this.baseVersion++;
    // 地面から作り直すので、水のマスのキャッシュも捨てる（地面の水が変わっていることがある）。
    this.riverCells = null;
    this.riverObstacles.clear();
    this.landOpened.length = 0;
    this.landBlocked.length = 0;
    for (let k = 0; k < this.ground.length; k++) this.baseNav[k] = this.cellBlocks(k) ? N_BLOCK : N_FREE;
    // 世界の端。
    for (let gx = 0; gx < GRID_W; gx++) {
      this.baseNav[gx] = N_BLOCK;
      this.baseNav[gx + (GRID_H - 1) * GRID_W] = N_BLOCK;
    }
    for (let gy = 0; gy < GRID_H; gy++) {
      this.baseNav[gy * GRID_W] = N_BLOCK;
      this.baseNav[GRID_W - 1 + gy * GRID_W] = N_BLOCK;
    }
    this.propCell.fill(-1);
    let key = '';
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.kind === 'cliff') key += `${i},${p.x},${p.y},${p.level},${p.hidden ? 1 : 0};`;
    }
    if (!this.cliffMemo || key !== this.cliffMemoKey) {
      this.cliffMemo = new Int8Array(this.ground.length).fill(CLIFF_UNMEASURED);
      this.cliffMemoKey = key;
    }
    this.cliffMemoOn = true;
    try {
      for (let i = 0; i < this.props.length; i++) this.markProp(i);
    } finally {
      this.cliffMemoOn = false;
    }
    for (const s of this.sites) this.blockAltar(s);
    for (const it of this.sceneItems) if (SOLID_SCENE[it.thing]) this.blockShed(it);
  }

  /** 建物の場面の物の下を塞ぐ（集落に覆われて片付いた物は塞がない）。重なった物を取っても開かないよう、物の番号を外す。 */
  private blockShed(it: SceneItem): void {
    if (this.markShedCleared(it)) return;
    this.eachShedCell(it, (k) => {
      this.noteRiverObstacle(k);
      this.baseNav[k] = N_BLOCK;
      this.propCell[k] = -1;
      if (this.navOwner[k] < 0) this.nav[k] = N_BLOCK;
    });
  }

  /** (x, y) から r の内で、集落の地面に覆われて片付いた建物の場面の物の下を開け、開けたマスを opened に足す。 */
  private openCoveredSheds(x: number, y: number, r: number, opened: Set<number>): void {
    for (const it of this.sceneItems) {
      if (!SOLID_SCENE[it.thing] || dist(it.x, it.y, x, y) > r + solidClear(it.thing) || !this.markShedCleared(it)) continue;
      this.eachShedCell(it, (k) => {
        if (this.baseNav[k] !== N_BLOCK || this.propCell[k] !== -1 || this.cellBlocks(k)) return;
        this.baseNav[k] = N_FREE;
        if (this.navOwner[k] < 0) this.nav[k] = N_FREE;
        opened.add(k);
      });
    }
  }

  /**
   * 建物の場面の物（空の蔵・鐘の台・閉ざした家。場面の物で人の背丈ほどあるもの）が塞ぐマス：モデルの膝より高い壁・柱・脚の立つ所
   * （ほかの物と同じフットプリントのテーブル。設計書 §31「見た目とマス」）。地に伏した物（倒れた戸など）は塞がない。人や死者が壁をすり抜けると、建物に見えなくなる。
   */
  private eachShedCell(it: SceneItem, fn: (k: number) => void): void {
    const solid = SOLID_SCENE[it.thing], f = solid && footprint(solid.foot);
    if (!f) return;
    // フットプリントを囲む四角を、中も含めて塞ぐ。壁は 2 単位ほどの厚みなので、マスの真ん中だけで見ると壁の行を飛ばして通り抜けられ、
    // 壁に囲まれた中だけを開けると、入れない所に死者が湧く。端の値も必ず見て、マスの四分の一で刻む。
    const [u0, u1, v0, v1] = footBox(f), c = Math.cos(it.rot), sn = Math.sin(it.rot), seen = new Set<number>();
    const steps = (lo: number, hi: number) => { const o: number[] = []; for (let t = lo; t < hi; t += CELL / 4) o.push(t); o.push(hi); return o; };
    for (const u of steps(u0, u1))
      for (const v of steps(v0, v1)) {
        const k = this.cellOf(it.x + u * c - v * sn, it.y + u * sn + v * c);
        if (!seen.has(k)) { seen.add(k); fn(k); }
      }
  }

  /**
   * 建物の場面の物が片付いたか：どこかに集落の土が広がれば片付き、描かず、塞がない（描く側も同じ決まりで隠す）。
   * 一度片付けば、後で集落が落ちて土が荒れ地に変わっても戻さない（燃えた集落の中に建ち直って見えてしまう）。
   */
  shedCovered(it: SceneItem): boolean {
    // 縁の点だけでなく内も隈なく見る（不揃いな村の縁が、点の間から蔵に食い込むことがある）。記録するのは世界の側（markShedCleared）だけで、描く側は読むだけ。
    if (it.cleared) return true;
    const c = Math.cos(it.rot), sn = Math.sin(it.rot), R = SOLID_SCENE[it.thing]?.r ?? 0; // 描く側が毎フレーム呼ぶので、点の並びは作らずに刻む
    // 端の値も必ず見る（r が刻みの倍でないと、+ の側の縁の帯を見落とす）。
    for (let u = -R; u <= R + CELL / 2 - 1e-9; u += CELL / 2)
      for (let v = -R; v <= R + CELL / 2 - 1e-9; v += CELL / 2) {
        const uu = Math.min(u, R), vv = Math.min(v, R);
        if (this.ground[this.cellOf(it.x + uu * c - vv * sn, it.y + uu * sn + vv * c)] === G_VILLAGE) return true;
      }
    return false;
  }

  /** 覆われた建物の場面の物を片付いたと記録する（後で土が荒れ地に変わっても戻さない）。覆われていれば true。 */
  private markShedCleared(it: SceneItem): boolean {
    if (!this.shedCovered(it)) return false;
    it.cleared = true;
    // 鐘の台が片付けば、綱を握った骸も一緒に片付く（台だけが消えて、綱のない所で何かを握る骸が残らない）。
    if (it.thing === 'bellframe') for (const o of this.sceneItems) if (o.thing === 'forsaken' && o.site === it.site && dist(o.x, o.y, it.x, it.y) < ROPE_END + STARVED_HALF + 2) o.cleared = true;
    return true;
  }

  /** 物が塞ぐか（描かない物・取り尽くした木と岩・当たりのない物は塞がない）。 */
  private propSolid(p: Prop): boolean {
    if (p.r <= 0 || p.hidden) return false;
    return !((p.kind === 'tree' || p.kind === 'rock') && p.amount <= 0);
  }

  // 伐採後も別の物が重なっているかもしれない。全体を作り直すまでは候補に残す。
  private noteRiverObstacle(k: number): void {
    const g = this.ground[k];
    if (g === G_WATER || g === G_FORD) this.riverObstacles.add(k);
  }

  /** 物 i の塞ぐマスを塞ぐ。patch を渡せば、開けたマスだけ。added を渡せば、塞いだマスを足し、建物を含めた通行（nav）も直す。 */
  private markProp(i: number, patch?: { opened: Set<number>; cliffLevels?: Map<number, number> }, added?: number[]): void {
    const p = this.props[i];
    if (!this.propSolid(p)) return;
    // 崖は取り除けないので、物の番号を付けない（重なった木を取っても、崖のマスは開かない）。
    const isCliff = p.kind === 'cliff';
    const mark = (k: number) => {
      if (patch && !patch.opened.has(k)) return;
      this.noteRiverObstacle(k);
      // 崖・水など、ほかの理由でも塞がっているマスには物の番号を付けない（付けると、物を取った時に穴が開く）。
      if (isCliff) this.propCell[k] = -1;
      else if (this.baseNav[k] !== N_BLOCK || this.propCell[k] >= 0) this.propCell[k] = i;
      this.baseNav[k] = N_BLOCK;
      if ((patch || added) && this.navOwner[k] < 0) this.nav[k] = N_BLOCK;
      if (added) added.push(k);
    };
    // 木は幹の丸、岩と墓石は丸（採る・寄る的の大きさ）。それ以外は丸を使わない。
    if (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'gravestone') {
      const rr = p.r;
      for (let y = p.y - rr; y <= p.y + rr; y += CELL / 2)
        for (let x = p.x - rr; x <= p.x + rr; x += CELL / 2) {
          if (dist(x, y, p.x, p.y) > rr) continue;
          mark(this.cellOf(x, y));
        }
    }
    // 木のほかは、モデルの膝より高い所も塞ぐ（向きも描画と同じ。設計書 §31「見た目とマス」）。
    if (isCliff) {
      if (!patch) { this.eachCliffCell(p, mark); return; }
      // 開けなかったマスは形を測る前に外す。隣の崖を片付けると形が変わるので、
      // 重なる崖どうしで等高線の番号を使い回すのは、今回の塞ぎ直しの中だけ。
      const levels = patch.cliffLevels ??= new Map<number, number>();
      this.eachCliffReach(p, (k) => {
        if (!patch.opened.has(k)) return;
        let level = levels.get(k);
        if (level === undefined) {
          level = this.cliffCellLevel(k);
          levels.set(k, level);
        }
        if (level === p.level) mark(k);
      });
      return;
    }
    const f = p.kind === 'tree' ? null : footprint(`${p.kind}:${p.variant}`);
    if (f) eachFootCell(f, p.x, p.y, propRot(p, i), mark);
  }

  /** 場所の祭壇（壊した後も台は残る）。重なった物を取っても開かないよう、物の番号を外す。 */
  private blockAltar(s: Site, blocked?: number[]): void {
    if (hasSourceThing(s)) return; // 穢れの元は、目印や聖堂の跡そのもの（それぞれの物が塞ぐ）
    eachFootCell(footprint('altar:0')!, s.sourceX, s.sourceY, 0, (k) => {
      if (blocked) blocked.push(k);
      this.noteRiverObstacle(k);
      this.baseNav[k] = N_BLOCK;
      this.propCell[k] = -1;
      if (this.navOwner[k] < 0) this.nav[k] = N_BLOCK;
    });
  }

  /**
   * 物 i が新しく塞ぐようになった後に（若木が育ちきった時）、そのマスだけを塞ぐ。地図全体は作り直さない。
   * 塞いだマスは landBlocked に足し、陸の連結成分のラベル付けはそのまわりだけを直す（nav.ts）。
   */
  propSolidified(i: number): void {
    const added: number[] = [];
    this.markProp(i, undefined, added);
    if (!added.length) return;
    this.navVersion++;
    this.noteLand(this.landBlocked, new Set(added));
  }

  /**
   * baseVersion を上げ、開いた・塞がったマスを記録する。それまでの変わりがすべて書いてあった時だけ、landNoted を進める。
   * 溜まりすぎたら（ラベル付けを長く参照されていない）、記録を捨てて初めから数え直させる。
   */
  private noteLand(list: number[], cells: Iterable<number>): void {
    const noted = this.landNoted === this.baseVersion;
    this.baseVersion++;
    if (!noted) return;
    for (const k of cells) list.push(k);
    if (this.landOpened.length + this.landBlocked.length > 4096) {
      this.landOpened.length = 0;
      this.landBlocked.length = 0;
      return;
    }
    this.landNoted = this.baseVersion;
  }

  /** 物を取り除いた後に、その周りの通行状態だけを直す。 */
  clearProp(i: number): void {
    const opened = new Set<number>();
    this.openCells(i, opened);
    this.remark(opened, new Set([i]));
    this.navVersion++;
    this.noteLand(this.landOpened, opened);
  }

  /** 物 i が番号を付けたマスを開け、opened に足す。 */
  private openCells(i: number, opened: Set<number>): void {
    const p = this.props[i];
    const f = p.kind === 'tree' ? null : footprint(`${p.kind}:${p.variant}`);
    const rr = Math.max(p.r, f ? f.reach : 0);
    for (let y = p.y - rr - CELL; y <= p.y + rr + CELL; y += CELL / 2)
      for (let x = p.x - rr - CELL; x <= p.x + rr + CELL; x += CELL / 2) {
        const k = this.cellOf(x, y);
        if (this.propCell[k] === i) {
          this.propCell[k] = -1;
          this.baseNav[k] = this.cellBlocks(k) ? N_BLOCK : N_FREE;
          if (this.navOwner[k] < 0) this.nav[k] = this.baseNav[k];
          opened.add(k);
        }
      }
  }

  /**
   * 崖の候補のうち、高地の大きな縁に続く物だけを残す。小さな丘の頂を囲む崖や、短くしか続かない崖は、段差より飾りの縁取りに見え、
   * 途切れる端ばかりが目立ったので置かない。丘の大きさは、その等高線より高いマスのひとかたまりの広さで測る。
   */
  private keepCliffs(cand: CliffCand[]): CliffCand[] {
    const t = this.terrain, levels = t.cliffLevels;
    // 等高線ごとに、その高さ以上のマスのかたまり（上下左右でつながる）の広さ。
    const area = levels.map((L) => {
      const lab = new Int32Array(TW * TH).fill(-1), size: number[] = [];
      for (let s0 = 0; s0 < TW * TH; s0++) {
        if (lab[s0] >= 0 || t.h[s0] < L) continue;
        const id = size.length, stack = [s0];
        lab[s0] = id;
        let n = 0;
        while (stack.length) {
          const k = stack.pop()!;
          n++;
          const kx = k % TW;
          for (const j of [kx > 0 ? k - 1 : -1, kx < TW - 1 ? k + 1 : -1, k - TW, k + TW]) {
            if (j < 0 || j >= TW * TH || lab[j] >= 0 || t.h[j] < L) continue;
            lab[j] = id;
            stack.push(j);
          }
        }
        size.push(n);
      }
      return { lab, size };
    });
    const big = cand.filter((c) => { const a = area[c.li]; return a.size[a.lab[c.cell]] >= CLIFF_MIN_HILL; });
    // 同じ等高線で隣り合う候補をつないだ並びの長さ。
    const root = big.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    for (let i = 0; i < big.length; i++)
      for (let j = i + 1; j < big.length; j++) {
        const a = big[i], b = big[j];
        if (a.li !== b.li || Math.abs(a.x - b.x) > TCELL * 1.6 || Math.abs(a.y - b.y) > TCELL * 1.6) continue;
        if (dist(a.x, a.y, b.x, b.y) < TCELL * 1.6) root[find(i)] = find(j);
      }
    const count = new Map<number, number>();
    for (let i = 0; i < big.length; i++) count.set(find(i), (count.get(find(i)) ?? 0) + 1);
    return big.filter((_, i) => count.get(find(i))! >= CLIFF_MIN_CHAIN);
  }

  /** 崖の物 p から形の届く所のマス（外周を除く）。 */
  private eachCliffReach(p: Prop, each: (k: number) => void): void {
    const R = CLIFF_CELL_REACH;
    for (let gy = Math.max(1, Math.floor((p.y - R) / CELL)); gy <= Math.min(GRID_H - 2, Math.floor((p.y + R) / CELL)); gy++)
      for (let gx = Math.max(1, Math.floor((p.x - R) / CELL)); gx <= Math.min(GRID_W - 2, Math.floor((p.x + R) / CELL)); gx++) each(gx + gy * GRID_W);
  }

  /**
   * 崖の帯のマス：真ん中が、崖の物 p の等高線の通れない帯（CliffMap.blocks。壁とその上下の縁）に入るマスと、角が壁の中にかかるマス。地面のテクスチャと同じ測り方なので、
   * 描いた段差の縁の下だけが通れない。帯は二マスより厚く、斜めにすり抜けない。崖が低くなって消える先（崖の高さが小さい所）は塞がない。
   */
  eachCliffCell(p: Prop, each: (k: number) => void): void {
    const memo = this.cliffMemoOn ? this.cliffMemo : null;
    this.eachCliffReach(p, (k) => {
      if (!memo) { if (this.cliffCellLevel(k) === p.level) each(k); return; }
      let li = memo[k];
      if (li === CLIFF_UNMEASURED) memo[k] = li = this.cliffCellLevel(k);
      if (li === p.level) each(k);
    });
  }

  /**
   * マス k が崖の帯のマスなら、その等高線の番号（どの崖の物の帯かは、物の level がこれと同じかで決まる）。帯のマスでなければ -1。
   * 真ん中に近い等高線の崖だけを見る（真ん中の等高線と違う崖の物は、このマスを塞がない）。
   */
  private cliffCellLevel(k: number): number {
    const m = this.cliffs;
    const gx = k % GRID_W, gy = (k - gx) / GRID_W, x0 = gx * CELL, y0 = gy * CELL;
    if (!m.at(x0 + CELL / 2, y0 + CELL / 2, CLIFF_CELL_REACH)) return -1;
    const level = m.li;
    if (cliffBlocks(m.v, m.f, m.rise)) return level;
    // 角を測るのは、真ん中が帯の近くのマスだけ（勾配の変わる所でも、真ん中から角までの距離の見積もりは数倍にしか伸びない。遠いマスの角は壁にかからない）。
    if (m.v > CORNER_NEAR || m.v < -CORNER_NEAR) return -1;
    // 人はマスの中のどこにでも立つ。等高線からの距離の見積もりがずれる所では、真ん中が帯の外でも壁がマスにかかるので、角も見る
    // （壁にかかるマスを通すと、そこに立つ人は壁の途中に浮いて描かれる）。壁が角と角の間を通ることもあるので、
    // 角の距離の幅が壁にかかるかで見る（距離はマスの中ではほぼまっすぐに変わる）。崖の消える先では壁の高さもマスの中で変わるので、
    // 壁の高さはいちばん高い角で見る。
    let lo = Infinity, hi = -Infinity, tall = false;
    for (let c = 0; c < 4; c++) {
      if (!m.at(x0 + (c & 1) * CELL, y0 + (c >> 1) * CELL, CLIFF_CELL_REACH) || m.li !== level) continue;
      if (cliffTall(m.f, m.rise)) tall = true;
      if (m.v < lo) lo = m.v;
      if (m.v > hi) hi = m.v;
    }
    return tall && lo < CLIFF_WALL / 2 && hi > -CLIFF_WALL / 2 ? level : -1;
  }

  /**
   * 開けたマスに、ほかの物（重なって立つ木の幹など。skip は除く）や祭壇がかかっていれば、塞ぎ直す。
   * マスには物の番号を一つしか持てないので、後から置いた物を取ると、前の物にも穴が開く。番号の若い順に塞ぎ直し、
   * 地図全体を作り直した時と同じマス・同じ番号にする。かかりそうな物は、開けたマスの粗いマス（8 マス四方）で選ぶ。
   */
  private remark(opened: Set<number>, skip?: Set<number>): void {
    if (!opened.size) return;
    const BW = Math.ceil(GRID_W / 8), BH = Math.ceil(GRID_H / 8);
    const bins = new Uint8Array(BW * BH);
    const { start, items, maxR } = this.propIndex();
    const reach = Math.max(maxR + maxFootReach(), CLIFF_CELL_REACH) + CELL * 2, PB = PROP_BIN;
    const near = new Uint8Array(PROP_COLS * PROP_ROWS);
    // 物の番号のビットを立て、後で番号順に塞ぎ直す。重なる区画は一度だけ調べる。
    const cand = new Uint32Array(Math.ceil(this.props.length / 32));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of opened) {
      const gx = k % GRID_W, gy = Math.floor(k / GRID_W);
      x0 = Math.min(x0, gx * CELL); x1 = Math.max(x1, gx * CELL + CELL);
      y0 = Math.min(y0, gy * CELL); y1 = Math.max(y1, gy * CELL + CELL);
      // 木を一本切るたびに全区画を探さず、開けた区画に初めて出会った時に、
      // 物の丸や形が届きうる周りの区画に印を付ける。
      const bx = gx >> 3, by = gy >> 3, bin = bx + by * BW;
      if (bins[bin]) continue;
      bins[bin] = 1;
      const c0 = clamp(Math.floor((bx * CELL * 8 - reach) / PB), 0, PROP_COLS - 1), c1 = clamp(Math.floor(((bx + 1) * CELL * 8 + reach) / PB), 0, PROP_COLS - 1);
      const r0 = clamp(Math.floor((by * CELL * 8 - reach) / PB), 0, PROP_ROWS - 1), r1 = clamp(Math.floor(((by + 1) * CELL * 8 + reach) / PB), 0, PROP_ROWS - 1);
      for (let r = r0; r <= r1; r++) {
        for (let b = c0 + r * PROP_COLS; b <= c1 + r * PROP_COLS; b++) {
          if (near[b]) continue;
          near[b] = 1;
          for (let i = start[b]; i < start[b + 1]; i++) {
            const j = items[i];
            cand[j >>> 5] |= 1 << (j & 31);
          }
        }
      }
    }
    // 形を引く前に、開けたマスを囲む四角から、どの形でも届かない物を外す。
    const far = maxFootReach() + CELL * 2;
    const touches = (x: number, y: number, r: number): boolean => {
      const bx0 = Math.max(0, Math.floor((x - r) / (CELL * 8))), bx1 = Math.min(BW - 1, Math.floor((x + r) / (CELL * 8)));
      const by0 = Math.max(0, Math.floor((y - r) / (CELL * 8))), by1 = Math.min(BH - 1, Math.floor((y + r) / (CELL * 8)));
      for (let by = by0; by <= by1; by++)
        for (let bx = bx0; bx <= bx1; bx++) if (bins[bx + by * BW]) return true;
      return false;
    };
    // 木を一本切った時など、候補の少ない時は印のない範囲を32個ずつ飛ばせる。
    const patch = { opened };
    for (let i = 0; i < cand.length; i++) {
      for (let bits = cand[i]; bits; bits &= bits - 1) {
        // bits & -bits で一番下の 1 を取り出し、次へ進む時に bits &= bits - 1 でその 1 を消す。
        const j = i * 32 + 31 - Math.clz32(bits & -bits);
        const q = this.props[j];
        const qr = (q.kind === 'cliff' ? CLIFF_CELL_REACH : q.r) + far;
        if (q.x < x0 - qr || q.x > x1 + qr || q.y < y0 - qr || q.y > y1 + qr) continue;
        if ((skip && skip.has(j)) || !this.propSolid(q)) continue;
        const fq = q.kind === 'tree' ? null : footprint(`${q.kind}:${q.variant}`);
        if (touches(q.x, q.y, (q.kind === 'cliff' ? CLIFF_CELL_REACH : Math.max(q.r, fq ? fq.reach : 0)) + CELL)) this.markProp(j, patch);
      }
    }
    const altar = footprint('altar:0')!;
    for (const s of this.sites) if (touches(s.sourceX, s.sourceY, altar.reach + CELL)) this.blockAltar(s);
    for (const it of this.sceneItems) if (SOLID_SCENE[it.thing] && touches(it.x, it.y, solidClear(it.thing) + CELL)) this.blockShed(it);
  }
}

function graveName(b: Biome): string {
  return GRAVE_NAMES[graveForm(b)];
}

/** 廃村の名前：町の種類から。 */
function ruinName(t: Town): string {
  return `${townLabel(t)}跡`;
}

/** 重みつきで一つ引く。 */
function weighted<T>(rng: Rng, items: readonly (readonly [T, number])[]): T {
  let total = 0;
  for (const [, w] of items) total += w;
  let r = rng.range(0, total);
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
}

/**
 * 物を描く向き（render/renderer.ts と同じ）：崖・目印・町の印と、向きを持つ廃墟は決まった向き、
 * 廃墟と墓石は少しだけ、ほかは物の番号から散らした向き。
 */
export function propRot(p: Prop, i: number): number {
  const fixed = p.kind === 'cliff' || p.kind === 'landmark' || p.kind === 'townmark' || p.kind === 'landing' || p.kind === 'execution' || (p.kind === 'ruin' && p.rot != null);
  const rot = (i * 2.399) % (Math.PI * 2);
  return fixed ? p.rot ?? 0 : p.kind === 'ruin' || p.kind === 'gravestone' ? rot * 0.2 : rot;
}

/** 空の蔵の真ん中から、倒れた戸の先までの遠さ（モデルの +y。r の外）。建てる時に、そこが空いていることも見る。 */
export const GRANARY_DOOR = 18;
/**
 * 人の背丈ほどある場面の物（建物）：r は軒・倒れた戸・綱・支えまで含めた半ばの幅（建てる所を選び、まわりを空ける広さ）、
 * foot は歩けるマスを塞ぐ形（モデルから作ったフットプリントのテーブル。膝より高い壁・柱・脚の立つ所。game/footprint.ts の SCENE_SOLIDS）。
 * 空の蔵の倒れた戸の先は r の外で、GRANARY_DOOR で見る。
 */
export const SOLID_SCENE: Partial<Record<SceneThing, { r: number; foot: string }>> = {
  granary: { r: 14, foot: 'relic:17' },
  barredhut: { r: 20, foot: 'relic:21' },
  bellframe: { r: 13, foot: 'relic:20' }, // r は柱の外へ斜めに張った支えの先まで
};
/** 建物のまわりで、ほかの物を置かない半径（回した四隅まで）。 */
export function solidClear(thing: SceneThing): number {
  return (SOLID_SCENE[thing]?.r ?? 0) * 1.42;
}
/** 建物の場面の物の真ん中と、向きで回した縁の点（四隅と辺の中点）。建てる所を選ぶ時と、集落に覆われて隠す時に見る。 */
export function shedOutline(x: number, y: number, rot: number, R: number): [number, number][] {
  const c = Math.cos(rot), sn = Math.sin(rot), out: [number, number][] = [[x, y]];
  for (let u = -R; u <= R; u += R / 2)
    for (let v = -R; v <= R; v += R / 2)
      if (Math.abs(u) === R || Math.abs(v) === R) out.push([x + u * c - v * sn, y + u * sn + v * c]);
  return out;
}
/** 建物の四角の内を、マスの半分おきに埋める点（建てる所を選ぶ時に、間の小さな物も見落とさない）。 */
export function shedArea(x: number, y: number, rot: number, R: number): [number, number][] {
  const c = Math.cos(rot), sn = Math.sin(rot), out: [number, number][] = [];
  for (let u = -R; u <= R + CELL / 2 - 1e-9; u += CELL / 2)
    for (let v = -R; v <= R + CELL / 2 - 1e-9; v += CELL / 2) { const uu = Math.min(u, R), vv = Math.min(v, R); out.push([x + uu * c - vv * sn, y + uu * sn + vv * c]); } // 端の値も必ず見る
  return out;
}
/** 黒い水の溜まりの半ばの長さ（art/scatter.ts の blackWater）。幅はもっと狭いが、どの向きに回しても収まるよう、空ける・隠すはこの丸で見る。 */
export const POOL_HALF = 20;
/**
 * 溜まりの広がりの丸の内の点：マスの半分おきの格子と、丸に少しでもかかるマスそれぞれの、真ん中にいちばん近い点。
 * 格子だけだと、縁をかすめるマスを格子の間で見落とす（道の角に溜まりの縁が乗る）。格子は、マスより細かく変わる物（小物・崖の段）を見るため。
 */
export function poolSpread(x: number, y: number): [number, number][] {
  const out: [number, number][] = [], R = POOL_HALF;
  for (let dy = -R; dy <= R; dy += CELL / 2)
    for (let dx = -R; dx <= R; dx += CELL / 2) if (dx * dx + dy * dy <= R * R) out.push([x + dx, y + dy]);
  somePoolCell(x, y, (px, py) => { out.push([px, py]); return false; });
  return out;
}
/**
 * 溜まりの丸に少しでもかかるマスそれぞれの、真ん中にいちばん近い点で f を呼び、どれかで真なら真。
 * マスで決まること（集落の土・家・壁）は、これで足りる（同じマスを何度も見ない。描く側が毎フレーム見る）。
 */
export function somePoolCell(x: number, y: number, f: (px: number, py: number) => boolean): boolean {
  const R = POOL_HALF;
  for (let gy = Math.floor((y - R) / CELL); gy <= Math.floor((y + R) / CELL); gy++)
    for (let gx = Math.floor((x - R) / CELL); gx <= Math.floor((x + R) / CELL); gx++) {
      const px = clamp(x, gx * CELL, (gx + 1) * CELL - 1e-6), py = clamp(y, gy * CELL, (gy + 1) * CELL - 1e-6);
      if (hypot(px - x, py - y) < R && f(px, py)) return true;
    }
  return false;
}
/** 建物のまわりで、足もとより高い地面がないかを見る広さ（建物の縁から）。 */
const BURY_MARGIN = 32;
/** 鐘の台の綱の、地に垂れた端（台の真ん中から前へ）。 */
export const ROPE_END = 7;
/** 穢れの元の跡が置けない時に探し直す遠さ（輪の上から）。FAR_NEAR までは向きを選ばず、その先は場所の内に収まる向きだけ。 */
const FAR_NEAR = 40, FAR_MAX = 80;
/** 飢えた骸の体の半分の長さと、体の幅（腕まで。描くスプライトの大人の大きさ）。 */
export const STARVED_HALF = 11; const STARVED_W = 12;
export const SHROUD_HALF = hypot(STARVED_HALF, STARVED_W / 2); // 布の亡骸は人の亡骸と同じ大きさで、描く向きは山の中で乱れるので、どの向きでも届く体の角（半ばの長さと幅）まで離す
/** 骸どうしの間のゆとり（描くスプライトの縁の揺れの分）。 */
const BODY_MARGIN = 2;
/** 骸を描く向きの刻み（人のスプライトは 16 の向き）。 */
const BODY_STEP = (Math.PI * 2) / 16;
/** 空けた麻袋の半ばの大きさ。 */
const SACK_R = 6;
/** 場面の物のいちばん長いものの半ば（倒れた荷車・亡骸など）。 */
const SCENE_HALF = 12;
type Axis = [number, number, number, number];
/** 飢えた骸の体の軸（頭から足まで。描く向きに沿う）。 */
function bodyAxis(x: number, y: number, rot: number): Axis {
  const dx = Math.cos(rot) * STARVED_HALF, dy = Math.sin(rot) * STARVED_HALF;
  return [x - dx, y - dy, x + dx, y + dy];
}
/** 場面を置く途中の覚え書き（genScenes）：建てた建物・骸の向き・袋・布の亡骸・黒い水の溜まり。後の物の間合いと、骸の向きに使う。 */
export interface SceneMemo {
  solids: { x: number; y: number; clear: number; thing: SceneThing }[];
  lain: { x: number; y: number; rot: number; axis: Axis }[];
  sacks: { x: number; y: number }[];
  shrouds: { x: number; y: number }[];
  pools: { x: number; y: number }[];
}
/** 飢えの町の跡の形が揃っているか：蔵がなければよく、蔵があれば、蔵より穢れの元（ax, ay）の近くに骸がいる（骸は蔵と穢れの元の間で力尽きている）。 */
function famineShaped(items: readonly SceneItem[], ax: number, ay: number): boolean {
  const g = items.find((it) => it.thing === 'granary');
  if (!items.length) return false;
  if (!g) return true;
  const dg = dist(g.x, g.y, ax, ay);
  return items.some((it) => it.thing === 'starved' && dist(it.x, it.y, ax, ay) < dg);
}
/**
 * 飢えの町の跡（out の from から先。placed は placedFrom から先）の形が揃っていなければ、place で置き直す
 * （二度は蔵ありで、だめなら三度目は蔵なしで：place に bare を渡す。骸と鴉だけでも跡は残す）。
 * 初めに形の揃った町では、置き直しの乱数は引き足さない。
 */
export function refamine(
  out: SceneItem[], from: number, placed: PlacedScene[], placedFrom: number, scene: SceneMemo, ax: number, ay: number, place: (bare: boolean) => void,
): void {
  const ok = () => famineShaped(out.slice(from), ax, ay);
  if (ok()) return;
  // 初めの置き方は取っておき、置き直しのどれもが形にならなければ戻す（骸のある跡を消さない）。
  // 場面の覚え書き（骸の向き・建物など。後で骸の向きを読む）も一緒に取っておく。
  const first = out.splice(from), firstPlaced = placed.splice(placedFrom);
  const firstScene: SceneMemo = { solids: [...scene.solids], lain: [...scene.lain], sacks: [...scene.sacks], shrouds: [...scene.shrouds], pools: [...scene.pools] };
  for (let t = 0; t < 3 && !ok(); t++) {
    out.length = from; placed.length = placedFrom;
    place(t === 2);
  }
  if (ok()) return;
  // 戻す時は蔵を除く（初めの置き方は、蔵と穢れの元の間に骸がいなくて外れたので、蔵を残すと形が崩れたままになる）。
  // 骸と袋は蔵を避けて置いたので、蔵のあった所は空いたまま残る（打ち捨てられた跡として見え、跡が消えるよりよい）。
  out.length = from; out.push(...first.filter((it) => it.thing !== 'granary')); placed.length = placedFrom; placed.push(...firstPlaced);
  firstScene.solids = firstScene.solids.filter((o) => o.thing !== 'granary');
  for (const k of ['solids', 'lain', 'sacks', 'shrouds', 'pools'] as const) (scene[k] as unknown[]).splice(0, Infinity, ...firstScene[k]);
}
/** 飢えた骸（starved）を、置く時に選んだ向き（場面の覚え書きの lain）で横たわらせる。 */
export function layStarved(items: readonly SceneItem[], scene: SceneMemo): void {
  for (const it of items) {
    const o = scene.lain.find((l) => l.x === it.x && l.y === it.y);
    if (!o) throw new Error(`飢えた骸 (${it.x}, ${it.y}) の向きが、場面の覚え書きにない`);
    it.rot = o.rot;
  }
}
/** 飢えた骸どうしの、真ん中の間（体の長さほど。これだけあれば、向きを回して重ならない向きが見つかる）。 */
const STARVED_GAP = 20;
/** 二つの体の軸（両端の点）の間の近さ。交わる時も、軸に沿って刻んだ点で見るので小さく出る。 */
function axisGap(a: Axis, b: Axis): number {
  let g = Infinity;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    g = Math.min(g, segDist(a[0] + (a[2] - a[0]) * t, a[1] + (a[3] - a[1]) * t, b[0], b[1], b[2], b[3]), segDist(b[0] + (b[2] - b[0]) * t, b[1] + (b[3] - b[1]) * t, a[0], a[1], a[2], a[3]));
  }
  return g;
}
/** 寄り添って焼けた骸の、二人の間（体の横幅ほど）。 */
const PAIR_GAP = 5;
/** 積む亡骸の厚み（積んだ時に一段上がる高さ）と、積む段の数。 */
const PILE: Partial<Record<SceneThing, { layer: number; layers: number }>> = { shrouded: { layer: 5, layers: 3 } };
/**
 * 運んで積んだ亡骸（疫病の穢れの元。設計書 §51）：先に置いた亡骸に重なる亡骸は、その上に積む。
 * 平らに並べると、亡骸を寝かせて並べた弔いの場に見え、恐れて投げ積んだ山に見えない。
 */
function stackBodies(items: SceneItem[]): Set<SceneItem> {
  const done: SceneItem[] = [], over = new Set<SceneItem>();
  for (const it of items) {
    const pl = PILE[it.thing];
    if (!pl) continue;
    let z = 0;
    for (const o of done) if (o.thing === it.thing && hypot(o.x - it.x, o.y - it.y) < 9) z = Math.max(z, (o.z ?? 0) + pl.layer);
    // 段を超える物は置かない（地に置くと山の下に潜り、上に置くと同じ段で重なって浮く）。
    if (z >= pl.layer * pl.layers) { over.add(it); continue; }
    if (z > 0) it.z = z;
    done.push(it);
  }
  return over;
}
