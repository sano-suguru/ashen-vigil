import { MaskPath } from './coverage';
import type { Scene } from './scene';
import type { Target } from './post';
import { masks, figures, shades, type Tile } from './atlas';
import { clearFigures } from '../art/figures';
import { resetBakes, restoreSnow } from './stack';
// 画面の描画。見下ろしカメラ（Q/E で 45° 回転）、奥行き順の描画、灯り、天候。
// 3 つのレイヤーに分けて描く。
//   1. シーン（scene）：地面・建物・人物・天候を WebGL2 で描く。
//   2. ポストプロセス（post.ts）：同じ WebGL2 で灯り・にじみ・箱庭のぼかし（引いた時だけ）・霧・色調をかける。
//   3. 画面の上の文字（overlay）：吹き出し・調べる表示・体力バー・矢印。ぼかさず、灯りの影響も受けない。
import type { Game, Fx } from '../game/game';
import type { Building, Resident, Undead, NpcKnight, Corpse, Site, Weather, Prop, LordRemains } from '../game/types';
import { padSpots, padsKey } from './lift';
import { pieceBase, wallPieces, ropeSplit, ropeSpans, onWallZ, stairParts, type Pieces } from './pieces';
import { Ground, FLOW_STEP, FRINGE, bakedGroundAt, pokesThrough } from './ground';
import { ZCODE_R } from './groundgl';
import { snowStep, snowDepth, driftAt, warmthAt, shadeAt, scorchMelt, SNOW_STEPS, SNOW_DOT_SEED, type Warm, type Shade } from './snow';
import { hash2 as seedHash } from '../core/rng';
import { ashAt, dustAt, LANE_MEAN, prepareAirborne } from './airborne';
import { SnowPrints, type Walker, type Feet } from './prints';
import { MAX_FALL, getBaked, bakedFor, beginBakeFrame, type Baked, type PaneMask, getShadow, prefetchBaked, prefetchShadow, prefetchFall, fallIdle, fallingRuin, bakedFall, shownRuin, bakeIdle, angleIndex, SQ, ANGLE_STEPS, setSnow, model as stackModel, shadeMask, hasShadeMask, clearShadeMasks, SCORCHED } from './stack';
import { treeVariant, GATE_POST, pieceVariant } from '../art/models';
import { Drift, type DrawBranch } from './drift';
import { scaffoldVariant, SCAFFOLD_LEVEL } from '../art/scaffold';
import { buildPileVariant, PILE_LOGS, PILE_STONES } from '../art/buildpile';
import { PileSpots } from './pilespot';
import { ropeLineVariant, ROPE_TIE } from '../art/ropeline';
import { emptyWear, growScale } from '../game/growth';
import { personAt, npcAfoot, npcPresent } from '../game/whereabouts';
import { digFrame, KNIGHT_HIT, KNIGHT_WIND } from '../game/npc';
import { decorIn, decorOff, DECOR_CELL, type Decor } from './scatter';
import { burntAt, burntTowns, emberPoints, BURNT_OUT } from './burnt';
import { PIER_TOPS, PIER_W, PIER_D, PIER_BOXES } from '../art/pier';
import { G_VILLAGE, G_WATER, N_BUILDING, N_WALL, N_FREE, TOWN_KINDS, propRot, SOLID_SCENE as SOLID_SCENE__, somePoolCell as somePoolCell__, scorchEdge as scorchEdge__, blightDepth, safeDepth, SCORCH_REACH as SCORCH_REACH__ } from '../world/world';
import { RELIC, DROP_KINDS, HUT_WALL_Z, HUT_IN_U, HUT_IN_V } from '../art/scatter';
import { BUILD_DEFS, isWall, isLine, isGate, isStanding, bodyRect, modelOf, chapelTier, SHRINE, STONE_CHAPEL } from '../game/buildings';
import { wallLv } from '../game/ring';
import { gateLook } from '../game/gate';
import * as Motion from '../game/motion';
import { poseOf, climbLook, stairWall, stairOf, heroPose, heroLook, heroTorchLit, heroAloft, onTop, type Perch } from '../game/watch';
import type { Sprite } from '../art/kinds';
import { figureShadow, clearFigureShadows } from './figshadow';
import { MILL_WHEEL } from '../art/landmarks';
import { EX_POLE, EX_POLE_HEAD } from '../world/execution';
import { famishedFigure, plagueFigure, riderFigure, wardenFigure, tollerFigure, ossuaryFigure, headsmanFigure, knightCorpseFigure, knightFallenFigure, shroudFigure, boneHeapFigure, charredFigure, starvedFigure, forsakenFigure, abedFigure, plantedTorchFigure, corpseFigure, risenFigure, undeadFigure, wormSegFigure, rootFigure, animalFigure, bonesFigure, worldStep, viewStep, beginFrame, emergeAt, emergeMound, moundFigure, EMERGE_STAND } from '../art/figures';
import { corpseName, BODY_CARRIER } from '../game/funeral';
import { poolSize, DOWN, type Trail } from '../game/downed';
import { sourceUp, sourceGlow, pyreFire, smolder, miasma, blightRadius, ALTAR_AT, RISE_ADD, PYRE_TIME } from '../game/miasma';
import { hasSourceThing, litByShape, markSource } from '../world/source';
import { actionTime, darkness, dayArc, seasonOf, dayLen, nightLen } from '../game/time';
import { hasBlacksmith, forging as forgingAt, PYRE_LIGHT_TIME, famishedSite, plagueSite, plagueHome, riderSite, wardenSite, tollerHome, tollerFrame, tollerSite, ossuarySite, headsmanKneel, headsmanWaits, headsmanSite, lordOf, HEAP_NOTICE } from '../game/expedition';
import { lightSources, nextLightFrame, towerFire, TOWER_FIRE_Z, type LightSource } from '../game/light';
import { PLANTED_Z, BRAZIER_FIRE_Z } from '../game/constants';
import { fellBy as fellBy_ } from '../game/past';

/** 水車小屋（町の目印）の番号。 */
const MILL_VARIANT = TOWN_KINDS.indexOf('mill');
const fellBy = fellBy_; // 建物ごとのループで呼ぶので、ローカル変数にコピーする
import { Post, fogMap } from './post';
import { Clouds } from './clouds';
import { Wind } from './wind';
import { mothSky, mothCount, mothAt, mothLight } from './moths';
import { waver, breath, seedAt } from './flicker';
import { Birds, birdSky, flockAt, birdOnGround, birdInFlight, CELL as BIRD_CELL, SHY, SHY_UNDEAD, type BirdLand, type BirdKind, type Flock, type FlockState, type Shy } from './birds';
import { FrameMarks, FrameProf, profMode } from './prof';
import { BODY, comboStep, laidCorpse, plantedTorch } from '../game/body';
import { personFigure, attackFrames, heroAloftPose, heavyTrail, type Body, type PersonPose } from '../art/person';
import type { Wound } from '../art/figures';
/** 連撃の段ごとの姿（§44）：一段目は振り下ろし、二段目は斬り上げ（槍は低い二の突き・棒は横払い）、三段目は薙ぎ払い。 */
const ATTACK_POSE: PersonPose[] = ['attack', 'attack2', 'attack3'];
/** 三段目の薙ぎの残像が消えるまでの、振りの進み（actionT）の長さ。 */
const HEAVY_TRAIL_FADE = 0.2;
/** 回避のフレーム（主人公・住民・騎士で同じ）：宙と着地の 2 フレーム。跳ぶ向きが体の正面から 60 度以内なら前へ踏み込む姿（2・3）、ほかは跳び退く姿（0・1）。 */
function dodgeFrame(d: Dodge, facing: number): number {
  const fwd = d.vx * Math.cos(facing) + d.vy * Math.sin(facing) > 0.5 * Math.hypot(d.vx, d.vy);
  return (fwd ? 2 : 0) + (d.t < DODGE.time * 0.45 ? 0 : 1);
}
/** 月のない夜（雨・嵐・雪）に残す、闇の中の死者の縁の強さ（晴れた夜を 1 として）。 */
const FOE_RIM_DARK = 0.35;
/** 打たれてのけぞる姿のある者（よろめきの姿が後ろへ反る形の者。鎧の亡者のよろめきは崩れた姿なので除く）。 */
const RECOIL = new Set<Undead['kind']>(['zombie', 'skeleton', 'bloated', 'dog', 'deadknight']); // 人狼は打たれても止まらないので、のけぞる姿も見せない
import * as Hero from '../game/hero';
import { activeOffhand } from '../game/equipment';
import * as Oath from '../game/oath';
import * as DeathMoment from '../game/deathmoment';
import * as Funeral from '../game/funeral';
import * as Notice from '../game/notice';
import * as Brawl from '../game/brawl';
import * as Hands from '../game/hands';
import { armsOf, DODGE, type Dodge } from '../game/arms';
import { holdsTorch } from '../game/hands';
import { bellSwinging, emergeProgress, BEAST, CHARGE, FAMISHED, PLAGUE, RIDER, WARDEN, TOLLER, TOLLER_RUNG, OSSUARY, HEADSMAN, GAS, gasSpread, threatNear, undeadAlpha, USTATS } from '../game/undead';
import { undeadZ } from '../game/height';
import { CLIFF_LIFT_MAX } from '../world/cliffs';
import { clamp, lerp } from '../core/math';
import { homeWindowLight } from './windows';
import { WORLD_W, WORLD_H, BUILDING_SCALE, PROP_SCALE } from '../game/constants';
import { SUN_DIR, SUN_ELEV, SUN_TUNE } from './sun';
import type { ModelName } from '../art/models';
import { pileLeft, load, carryMax, cacheShown, dropMain, dropAmount } from '../game/expedition';
import { B_SWAMP, B_FOREST, B_ASH, B_HIGH, B_BATTLE } from '../world/terrain';
import { SPECIALS, KNIGHTGRAVE_BOSS, ORIGIN_BOSS, type SpecialId, type BossDef } from '../world/specials';
import { SteadyFacing } from './facing';
import { bridgePieces, brokenBridgeOf, deckLift, type BridgePiece, type LiftBridge } from './bridges';
import { BRIDGE_SCALE } from '../art/bridges';
import { destinations, type MarkIcon } from '../game/marks';
import * as Keepsakes from '../game/keepsakes';
import { wildSeen, NIGHT_AT as WILD_NIGHT, DAY_AT as WILD_DAY } from '../game/wander';
import { hordeEvening, hordeFires } from '../game/horde';
import { Overlay } from './overlay';
import { iconPixels } from '../ui/pixelart';
import { wrapLines } from './wrap';
import { bellFrame } from '../game/settlement';
import { HEART_BEAT, PROWLING } from '../game/constants';

export { Camera, FRAME_STD, FRAME_MIN, FRAME_MAX } from './camera';
/** 箱庭のぼかしの、いちばん引いた時の強さ（画面の上端でぼかしたテクスチャをどれだけ混ぜるか）。 */
const MINI_MAX = 0.9;
/** 明るく見せる目印を探す、場所の真ん中（特別な場所・歴史の場所）・穢れの元（廃村の町の目印）からの距離。 */
const MARK_NEAR = 60;
/** 物の裏に隠れた人物の輪郭の色（設計書 §10）：自分・味方（住民と騎士）・敵の三つ。どの背景の上でも読めるように選び、UI の色には合わせない。 */
const XRAY_HERO = 'rgb(150,190,220)';
const XRAY_ALLY = 'rgb(220,206,170)';
const XRAY_FOE = 'rgb(200,70,60)';
/** 輪郭と塗りの濃さ。夜は暗さ（0〜1）に応じて、最も暗い時にこの割合だけ弱める。 */
const XRAY_EDGE = 0.85;
const XRAY_FILL = 0.22;
const XRAY_NIGHT_DIM = 0.45;
/** 主人公を隠す物を主人公の形に抜く時、主人公の上に残す物の濃さ（主人公が半ば透けて、物の裏にいると読める）。 */
const HERO_VEIL = 0.45;
/** 抜いた形のまわりで、外へ行くほど弱く抜く幅（姿のピクセル）と、そのいちばん内側で抜く濃さ。 */
const HERO_FADE_PX = 6;
const HERO_FADE = 0.6;
/** 法線で照らす灯りの数の上限（ポストプロセスに渡す。強い物から）。post.ts の MAX_LIGHTS と同じ。 */
const MAX_SHADE_LIGHTS = 16;
/** 物を描くかを見る、画面の外のゆとり。背の高い物（これより大きなゆとりの物）は、物の索引の外から別に拾う（collect）。 */
const PROP_MARGIN = 40;
/** 濃い野の上を舞う鴉の群れを置くマスの大きさと、群れが出始める野の濃さ（夜に死者が這い出す濃さより薄い所から）。 */
const CROW_CELL = 180, CROW_AT = 0.2;
/** 手前の野の薄い靄が出始める濃さ（死者の出る濃さに対する割合）と、死者の出る濃さでの靄の多さ（濃い野に対する割合）。 */
const WILD_FAINT = 0.5, FAINT_SHARE = 0.25;
/** 物の種類ごとの、画面の外のゆとり。目印と町の印は高いので、画面の少し外からでも描く。渡し場の桟橋は長い。 */
function propMargin(kind: string): number {
  return kind === 'landmark' ? 360 : kind === 'townmark' ? 120 : kind === 'landing' ? 60 : PROP_MARGIN;
}
/** 主人公を隠すと透かして描く物。撮影中も同じ種類を調べる。 */
function canHideHero(kind: Prop['kind']) {
  return kind === 'tree' || kind === 'ruin' || kind === 'landmark' || kind === 'townmark' || kind === 'execution';
}
/** 吹き出しの一行の字数の上限（全角）と、行の送り（UI の 1 倍の px）。 */
const BUBBLE_COLS = 16;
const BUBBLE_LH = 16;
/** 吹き出しの枠（2）の内側の、文字のまわりの余白（UI の 1 倍の px）。横・縦。 */
const BUBBLE_PAD_X = 5, BUBBLE_PAD_Y = 3;
/** 人物の火の影の、向きと長さ（高さ 1 あたりの伸び）を丸める刻み。 */
const FIRE_SHADOW_ARC = Math.PI / 8, FIRE_SHADOW_STEP = 0.2;
/** 閉ざした家の寝床の真ん中（家のモデルの真ん中から、向きに沿った横 u・前後 v。art/scatter.ts の barredHut）と、藁の上の高さ。 */
const BED_U = 0.5, BED_V = 0.5, BED_Z = 4;
/** 場面の鴉の描く大きさ（モデルに掛ける）。 */
const CROW_SCALE = 1.3;
/** 主の骸を送る薪のモデル（art/models.ts の lordPyre）は、1 ボクセルをこの倍で描く。 */
const PYRE_SCALE = 2;
/** 主の骸を送る井桁の薪の高さ（骸と炎はこの上に置く。二段 × PYRE_SCALE）。 */
const PYRE_BED_Z = 4;
/** 主の骸に火が付いてから、その場所の鴉が飛び去りきるまでの秒。 */
const CROW_FLEE = 3.2;
/** 場面の鴉が首を下げている間か（数秒おきに二度つつく。i で鴉ごとに拍子をずらす）。 */
function pecking(time: number, i: number): boolean {
  const t = time * 0.35 + i * 0.618, ph = t - Math.floor(t);
  return ph < 0.06 || (ph > 0.1 && ph < 0.16);
}
/** 火で落ちた廃村の家の跡の傷み。目印・壺・木箱・瓦礫の山は、何の物か分かるように崩さず焦げだけにする（burntProps）。 */
const BURNT_RUIN = 0.75;
/** 熾火が灯り始める暗さ（frameDk）。 */
const EMBER_DARK = 0.05;
/** 火で落ちた廃村の燻る所（家の跡と目印の内の低い所）と、その家の跡の物の番号。 */
type BurntVent = { x: number; y: number; z: number; site: number; prop: number };
/**
 * 焼けた町の跡に、浄めないまま人が住み直したか（集落の土に塗り替わった）。燻る所と熾火は世界ごとに一度拾って持つので、
 * 住み直した後も残らないよう、灯す時に見る（住み直すと家の跡は片付き、跡の場面の物も描かない）。
 */
function settledOver(world: Game['world'], x: number, y: number): boolean {
  return world.ground[world.cellOf(x, y)] === G_VILLAGE;
}
/**
 * 足元の丸い影を消し切る日の強さ。丸い影は形の影が出ない時（夜・倒れる・宙の者・水に浸かる）に地に着いて見せるための物で、
 * 形の影と重なると影が二つに見えるので、日が出れば早々に消す（日の出入りで急に切り替わらない程度の幅だけ残す）。
 */
const ROUND_FADE_SUN = 0.15;
/**
 * 日の強さ k での、人物の姿の形の影の濃さ。物の影（sh × k）と同じ割合で薄めると、夕方や曇りで細い影が地面に紛れるので、
 * 日の強さの平方根で薄める（真昼は物の影に近く、日が弱いほど物の影より濃く残る）。
 */
function figShade(k: number): number { return SUN_TUNE.figSh * Math.sqrt(Math.max(0, k)); }
/** 灯りの輪の強さ（重なった所で足さなくなった分、一つひとつの火のまわりを強める。ユーザーと案を見比べて決めた）。 */
const LIGHT_GAIN = 1.3;
/** 夜の水面の照り返しが出はじめる暗さ。 */
const SHEEN_FROM = 0.25;
/** 照り返しの強さ。 */
const SHEEN_GAIN = 0.9;
/** 天気ごとの照り返しの強さ（月の見え方）。雨と嵐は水面が叩かれて砕けるのでほとんど光らない。 */
const SHEEN_WEATHER: Record<Weather, number> = { clear: 1, cloudy: 0.4, fog: 0.3, snow: 0.5, rain: 0.2, storm: 0.1 };
/** 曇り・雨・嵐の空がシーンを暗くする強さ（0..1）。灯りのない所の明るさにかける。 */
const WEATHER_DIM: Partial<Record<Weather, number>> = { cloudy: 0.12, rain: 0.2, storm: 0.3 };
/** 天気ごとの、霧の濃さの倍率・月の光の強さ（雨・嵐・雪の夜はない）・日の光の強さ。 */
const FOG_WEATHER: Record<Weather, number> = { clear: 0.9, cloudy: 1.1, rain: 1.35, storm: 1.35, snow: 1.2, fog: 2.4 };
const MOON_WEATHER: Partial<Record<Weather, number>> = { clear: 1, cloudy: 0.35, fog: 0.3 };
const SUN_WEATHER: Record<Weather, number> = { clear: 1, cloudy: 0.5, fog: 0.3, snow: 0.4, rain: 0.2, storm: 0.2 };
/**
 * WEATHER_DIM のうち灯りのない所の明るさ（ambient）へかける割合。
 * 暗い膜は暗くするだけでなく膜の色の分だけ暗い所を持ち上げていたので、膜と同じ明るさになるのはこのくらい（膜をやめた時にスクリーンショットを撮って比べた）。
 */
const AMB_DIM_K = 0.3;
import { Camera, inView as inView_, type ViewRect } from './camera';
const viewHas = inView_;
import { SmokeField } from './smoke';
import { passersby } from './passersby';
import * as Wx from '../game/weather';
const ashAt_ = ashAt, dustAt_ = dustAt, prepareAirborne_ = prepareAirborne;
/**
 * 灰と塵の多さ（濃さ 1 の所に、一様に出した時の何倍を出すか）。灰は筋に分けても荒野の中の総数が変わらないよう、筋の平均で割る。
 * 塵は乾いた土の上に寄せるので、そこでは一様だった時より濃くする。
 */
const ASH_RATE = 4 / LANE_MEAN, DUST_RATE = 2.5;
/** 灰と塵を出す高さ（いちばん低い所と、そこからの幅）。 */
const ASH_H0 = 40, ASH_H = 120, DUST_H0 = 6, DUST_H = 30;
/** 灰と塵それぞれ、1 フレームに置き場所を引く数の上限。 */
const SPOT_TRIES = 400;
/** 灰と塵の出したい数を追う速さ（1 秒あたり）。 */
const MOTE_EASE = 2;
/** 画面の平均の濃さをならすマスの数（横・縦）。細い帯がマスの間に落ちて揺れないくらいに細かく。 */
const MEAN_COLS = 16, MEAN_ROWS = 9;

/** 杭と縄の一辺（真ん中・向き・長さ・杭の揃わなさのシード）。 */
type RopeSide = { x: number; y: number; rot: number; len: number; seed: number };

/** 人の体力バー：減った所は暗い赤、残りは明るい赤（§40）。 */
const LIFE_BG = '#3e1d18', LIFE_FG = '#e07a5c';
/** 頭上の棒の高さ（UI の格子で。上下に外の縁 1・明るい縁 1、中身 3）。重ねる棒の間はこれだけ空ける。 */
const BAR_H = 7;


/** このフレームの日：k 強さ、screen 画面の上での日の向き、idx・unit 影の向きの刻みと高さ 1 あたりの影の伸び、nearA・farA 影の縁（根元に近い所・遠い所）の濃さ。 */
interface SunState {
  k: number;
  screen: [number, number, number];
  idx: number;
  unit: [number, number];
  nearA: number;
  farA: number;
}

/** 小鳥の色（birds.ts の種類ごと）。鴉と紛れないよう、明るい色。 */
const BIRD_PAL: Record<BirdKind, { back: string; body: string; breast: string; head: string }> = {
  lark: { back: '#6e5232', body: '#94744c', breast: '#cdb488', head: '#86683f' },
  finch: { back: '#5f6b2a', body: '#8d9a3c', breast: '#f0cc3c', head: '#34343a' },
  sparrow: { back: '#6c4e34', body: '#a07a52', breast: '#d6d0c2', head: '#6a6a70' },
};

// 撮影では描画を省いた tick でも歩行方向を更新し、描画フレームでは先に影のポーズを決める。
type FigurePass = 'heading' | 'shadow';

/** 灰被りの灰と膨れ屍の瘴気の、描く一つ（gatherPalls）。hazard は病を移す瘴気（g.gas）。 */
interface Pall { kind: 'ash' | 'gas'; x: number; y: number; t: number; life: number; hazard: boolean }

interface Drawable {
  key: number;
  draw: (pass?: FigurePass) => void;
  /** 昼に地面へ落とす影を描く（影のテクスチャへ。建物・木・岩など）。 */
  shadow?: () => void;
  /** 人や獣には、日光と火の影に同じポーズを使用する。 */
  figure?: { x: number; y: number };
}

/**
 * 画面のピクセルで大きさを決める描き物（雨と雪・人物の縁の光・画面の粒・法線マップ）の尺度を決めたウィンドウ（Mac の 1512×860。CSS ピクセル）。
 * カメラはウィンドウの高さで寄せるので、これらも画面のピクセルの高さに比べて決めると、ウィンドウの大きさや画面の細かさによらず人物や景色との割合が揃う。
 * 雨と雪の尺度 k（画面のピクセルの高さ ÷ VIEW_REF_H）は、このウィンドウを 2 倍で描くと 2 になる。
 */
const VIEW_REF_H = 860, VIEW_REF_ASPECT = 1512 / 860;
/** そのウィンドウで降らせる雪の数。 */
const SNOW_N = 240;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** 漂うパーティクル（ワールド座標）。火の粉・灰・昼の塵。 */
interface Mote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  kind: 'ember' | 'ash' | 'dust' | 'smoke' | 'hearth' | 'idle' | 'mend' | 'forge' | 'miasma' | 'gust' | 'build' | 'grit' | 'drip' | 'wisp';
  /**
   * 立ち上った所の地面の見た目の高さ（火や煙突から上るパーティクルだけ。初めて動かす時に測る。ほかのパーティクルは NaN）。上るパーティクルは z をここから測る：
   * その場の地面から測ると、風に流されて崖の縁を越える所で、煙の柱が崖の高さだけ跳ぶ。地を這うパーティクル（風の葉・塵・穢れの靄・土煙）と降る灰は、その場の地面から測る。
   */
  g?: number;
  /** 煙の根元が火に照らされるか（狼煙の煙）。 */
  lit?: boolean;
  /** 穢れの靄の濃さ（祭壇の境目への近さ 0..1）。風に飛ぶパーティクルでは、1 が枯れ葉。 */
  k?: number;
  /** 野の靄（§53）。場所の靄より広く薄く、夜は月に白む（暗い野で見えるように）。 */
  wild?: boolean;
}

/** 天気ごとの煙の流れ方（stepMotes）。drift：横へ流れる速さ、rise：上る速さ、life：寿命、dens：濃さ。 */
const SMOKE_WEATHER: Record<Weather, { drift: number; rise: number; life: number; dens: number }> = {
  clear: { drift: 0.6, rise: 1, life: 1, dens: 1 },
  cloudy: { drift: 1, rise: 0.9, life: 1, dens: 1 },
  fog: { drift: 0.3, rise: 0.55, life: 1.1, dens: 0.9 },
  rain: { drift: 1.2, rise: 0.5, life: 0.6, dens: 0.7 },
  snow: { drift: 0.8, rise: 0.6, life: 0.75, dens: 0.85 },
  storm: { drift: 3, rise: 0.45, life: 0.5, dens: 0.6 },
};

export type FxLevel = 'high' | 'low';

export interface RenderExtras {
  /** 調べられる対象と、その説明。 */
  prompt: { x: number; y: number; z: number; text: string } | null;
  /** 住民手帳で選んでいる住民。 */
  tracked: number | null;
  time: number;
}

/** 水に浸かり切った時にスプライトを沈める深さと、水面の線を足元からどれだけ上に引くか（ワールドの単位）。 */
const WADE_SINK = 5, WADE_LINE = 1;

/**
 * 木の描く姿（モデルの番号）。切り株なら -1。切り株から生え直した若木は木として描く（§33 の 32）。
 * 穢れた地面の上の木は枯れて見え（設計書 §19）、広葉樹は季節の姿（春の若葉と花・夏・秋の紅葉・冬の裸の枝）。
 */
function treeLook(g: Game, p: Prop, season: number): number {
  const young = p.grow != null && p.grow < 1;
  if (p.amount <= 0 && !young) return -1;
  if (g.world.blights.length && g.world.blightAt(p.x, p.y)) return 7;
  return treeVariant(p.variant, season);
}

// 足跡の雪を点ごとに見るループで使うので、world.ts の値はローカル変数にコピーする（AGENTS.md）。
const scorchEdge = scorchEdge__, SCORCH_REACH = SCORCH_REACH__, SOLID_SCENE_ = SOLID_SCENE__, somePoolCell = somePoolCell__;
const NO_WARM: readonly Warm[] = [];
const NO_SHADE: readonly Shade[] = [];
/** 雪の溶ける所と陰の変わり目を見直す間（フレーム）。 */
const WARM_EVERY = 30;
/**
 * 穢れた土になっているかもしれない所（足跡を残さない）。地面を焼く時は、穢れの縁の前後 FRINGE を細かいノイズで穢れた土か草地かに
 * 振り分けるので、縁の帯の中は雪があっても足跡を残さない（足跡が穢れた土の上に乗らないように。帯の中の雪の上に残らないことは許す）。
 * 穢れの入らない所の内は穢れた土にならない（焼く時と同じ）。
 */
function nearSoil(w: Game['world'], x: number, y: number): boolean {
  for (const bl of w.blights) {
    const own = blightDepth(x, y, bl, w.seed, -FRINGE, FRINGE);
    if (own <= -FRINGE) continue;
    let sd = Infinity;
    for (const z of w.blightSafe) sd = Math.min(sd, safeDepth(x, y, z, w.seed));
    if (sd < 0) continue;
    if ((own > 0 ? Math.min(own, sd) : own) > -FRINGE) return true;
  }
  return false;
}
/** 建物の陰の伸び（高さ 1 あたり）：昼の影と同じ向きと長さ（日は世界に決まった向きにある）。 */
function shadeReach(): [number, number] {
  const len = SUN_TUNE.len / Math.tan(SUN_ELEV);
  return [-SUN_DIR[0] * len, -SUN_DIR[1] * len];
}
/** 冬の地面に雪の陰を落とさない建物（地面に伏せた物と、雪の陰が見えないほど小さい物）。 */
const NO_SHADE_TYPES = new Set<string>(['farm', 'graveplot', 'fencestep', 'brazier', 'noticeboard', 'ashstele']);
/** 冬の地面に雪の陰を落とす建物か。 */
function castsShade(b: Building): boolean {
  return isStanding(b) && !NO_SHADE_TYPES.has(b.type);
}
/** 建物の陰の形を頼む時の引数（雪の季節に使う形と、冬の前に作っておく形が同じになるよう、ここだけで決める）。 */
function shadeArgs(b: Building, dx: number, dy: number): Parameters<typeof shadeMask> {
  return [modelOf(b), shadeVariant(b), b.rot, BUILDING_SCALE, dx, dy];
}
/** 陰の形を取る姿：形を変える姿（鍛冶場の段・柵と壁の継ぎはぎと塞いだ山）はスプライトと同じに選び、灯や門の開け閉めのような形の変わらない姿は一つにまとめる。 */
function shadeVariant(b: Building): number {
  if (b.type === 'smithy') return Math.min(2, Math.max(0, (b.tier ?? 1) - 1));
  if (b.type === 'palisade' || b.type === 'stonewall') return b.plug ? 2 : b.winter ? 3 : b.patched ? 1 : 0;
  if (b.type === 'chapel' || isGate(b.type)) return 0;
  return b.variant;
}
/** 足跡を残さない屍者（宙に浮く・地の下を這う・吊られている・根を張って動かない・車輪で動く）。 */
const NO_FEET = new Set<string>(['wraith', 'worm', 'tree', 'bell', 'hanged', 'cart']);
/** 屍者の足跡の形（ここにない者は人の靴の跡）。歩く屍と骸骨兵は足を引きずった筋を残す（§50）。 */
const UNDEAD_FEET: Partial<Record<string, Feet>> = { zombie: 'drag', bloated: 'drag', skeleton: 'drag', banner: 'drag', horse: 'hoof', dog: 'paw', werewolf: 'paw', crow: 'bird', beetle: 'bug' };

// 背の高い建物と、持ち上げた台（World.terraces）の上の物は、根元が画面の外でも上が見えるので、広く見る（世界の長さ。モデルの高さと台の高さから）。
const TALL_MARGIN: Partial<Record<Building['type'], number>> = { cathedral: 520, belltower: 340, colossus: 300, walltower: 260, citygate: 220, colonnade: 160, grandstair: 160, oratory: 220 };

// 開発用の固定刻み撮影で、更新と描画を個別に呼び出す。
export interface FrameControl {
  random: () => number;
  reuseGround: boolean;
  step?: (time: number, dt: number, clockT?: number) => void;
  save?: () => (next: Game) => void;
}

export class Renderer {
  declare private control?: FrameControl;
  declare newCameraMotion: () => { activate(): void; retain(): void };
  declare private saveMotion: (game: Game) => (next: Game) => void;
  /** 景色だけを描く（人・獣・屍者・主人公・吹き出しを描かない）。これまでの早送り（§33 の 31）の間、main が立てる。 */
  scenery = false;
  /** 写真モード（設計書 §57。main が ui/photo.ts から立てる）：吹き出し・名札・浮かぶ文字・棒・操作のマーカー・建物の裏の縁取りを描かない。 */
  photo = false;
  /** これまでの早送りで描いている年の日（人影を、その年の集落の姿から決める）。 */
  sceneryDay = 0;
  /** 雪の溶ける暖かい所と、雪の残る建物の陰と、それを数えた時の様子（warmSpots）。 */
  private warmList: readonly Warm[] = NO_WARM;
  private shadeList: readonly Shade[] = NO_SHADE;
  private warmKey = '';
  private warmQuick = '';
  private warmTick = 0;
  /** 冬の前に陰の形を作っておく間合い（prepareShade。0 は作っていない形があるかもしれない）。 */
  private shadeTick = 0;
  /** いまの雪の深さの段（0 は雪がない）と、雪の上の足跡（§50）。 */
  private snowNow = 0;
  /** 雪の段の替わり目に、物に重ねる新しい段とその濃さ（Ground.snowFade。替わり目でなければ null）。 */
  private snowFade: { to: number; a: number } | null = null;
  /** このフレームに描いた物のうち、新しい雪の段の画像がまだ焼けていなかった数。 */
  private snowFadeMissing = 0;
  private prints = new SnowPrints();
  private printClock = 0;
  /** 前の描画の時のゲームの時刻と、そこからゲームが進んだ秒数（休む間の早送りでは、一回の描画の間に何秒も進む）。 */
  private printDay = 0;
  private printT = 0;
  private printGameDt = 0;
  get canvas(): HTMLCanvasElement { return this.post.canvas; }
  private readonly ctx: Scene;
  readonly overlay: Overlay;
  private badges = new Map<MarkIcon, Tile>();
  /** 吹き出しの台詞を行に分けた物（台詞と細かさごと）。 */
  private bubbleCache = new Map<string, string[]>();
  readonly cam = new Camera();
  ground: Ground | null = null;
  private drift = new Drift();
  /** 流れてくる枝を、岸の流木と同じモデルで描く（地面に散らした飾りと同じく、法線マップは描かない）。 */
  private readonly drawDrift: DrawBranch = (variant, x, y, angle, alpha) => this.drawModel('driftwood', variant, x, y, angle, 0, 1, alpha, 1, false, true);
  /** 降る雪（drawSnow）。size は一片ごとの大きさの割合（0..1）。 */
  private snowFlakes: { x: number; y: number; size: number; life: number }[] = [];
  /** 雨と嵐の筋（drawRain）。 */
  private rainDrops: Particle[] = [];
  /** 血の跡を塗る画面のマスごとの色（-1 は塗らない）と、血だまりの縁のマス（drawTrails がフレームごとに使い回す）。 */
  private trailGrid = new Int16Array(0);
  private trailRim = new Uint8Array(0);
  private motes: Mote[] = [];
  /** 鐘ごとの、前に描いた時の rungT（土の粒を、進んだゲームの時間の分だけ跳ねさせる：描く回数や一時停止に左右されない）。 */
  private gritRung = new Map<number, number>();
  /** 頭上の棒の、減った直後の分として残している長さ・前の値・最後に減った時・前に見た時（barGhost）。 */
  private readonly ghosts = new Map<string, { v: number; f: number; hit: number; last: number }>();
  /** このフレームに描いた頭上の棒・見守る印・名札の四角（x, y, w, h を続けて）。「話す」の札を重ねないように使う。 */
  private readonly barRects: number[] = [];
  /** sinceLast で、key ごとに前に呼んだ時の liveT。 */
  private readonly lastSeen = new Map<string, number>();
  /** 止まっている間（一時停止・開いた画面）は進まない、描く時間。パーティクルの寿命と同じ時計で、予兆の粒を出す割合を測る。 */
  private liveT = 0;
  /** 建物ごとの、前のフレームの姿（建ち上がった・崩れたを見て土煙を上げる）。世界を替えたら作り直す。 */
  private builds = new Map<number, number>();
  /** 崩れ落ちている途中の建物と、崩れ始めた時刻（土煙の中で、瓦礫の高さまで沈んでいく）。 */
  private fallAt = new Map<number, number>();
  /** 建てかけの建物（消えた時に、落ちた集落なら土煙を上げる）。 */
  private sites = new Map<number, Building>();
  /** フレームごとの建物の姿（lookOf）。建物のコピー（これまでの早送り）ごとに別に持つ。 */
  private looks = new WeakMap<Building, { frame: number; lk: ReturnType<typeof buildingLook> }>();
  private lookFrame = 0;
  private buildStamp = 0;
  private buildsReady = false;
  /** いまのフレームが早送りの景色か（trackBuilds が決める）。 */
  private lapseLook = false;
  /** 建ち上がった時（ex.time）。足場を少しの間残して、建ったのを見せる。 */
  private builtAt = new Map<number, number>();
  /** 主人公のいる土地の空気（なめらかに移り変わる）：霧の濃さ・暗さ・灰の舞い。設計書 §17。 */
  private atmo = { fog: 1, dark: 0, green: 0, haze: 0 };
  /** 灰と塵の、なめらかに追わせた出したい数（stepMotes）。 */
  private moteWant = { ash: 0, dust: 0 };
  private dpr = 1;
  /** UI の拡大率（整数）。画面内の文字と枠もこれに合わせる。 */
  uiScale = 2;
  readonly post: Post;
  private fx: FxLevel = 'high';
  private layerW = 1;
  private layerH = 1;
  /** 法線マップの細かさ（シーンのテクスチャに対する倍率。resize で決める）。 */
  private nrmK = 0.5;
  /** 基準のウィンドウを 2 倍で描いた時を 1 とした、画面のピクセルの高さ（VIEW_REF_H。resize で決める）。 */
  private viewK = 1;
  /** シーンと一緒に法線も描くか（オフスクリーンや、別のフラグを重ねる所では止める）。 */
  private normalsOn = false;
  /** 橋の上の人を持ち上げて描くための、いまの世界の橋（drawBridges で入れる）。 */
  private bridgesShown: readonly LiftBridge[] = [];
  private bridgePiecesShown: readonly (readonly BridgePiece[])[] = [];
  /** いま描いているスプライトが、闇の中で縁と目の見える死者か（drawUndead の間だけ立つ。ポストプロセスの post.ts が法線マップのフラグで見分ける）。 */
  private figFoe = false;
  private emergeCasts = new WeakMap<Tile, Map<string, Sprite>>();
  private tileIds = new WeakMap<Tile, number>();
  private nextTileId = 0;
  /** この 1 フレームの、法線で照らす灯り（画面のピクセルで：位置 x・y、高さ、半径、強さ）。 */
  private shadeLights: number[] = [];
  /** この 1 フレームの、灯りのない所の明るさ（灯りの地図と同じく半分にした値）。 */
  private frameAmb: [number, number, number] = [0.5, 0.5, 0.5];
  /**
   * 穢れの元の目印の形（設計書 §59。法線マップと同じ細かさ・同じ順に描く）。後から手前に描いた物の形で抜く。
   * ポストプロセスが、形の上の穢れの霧を薄くする（post.ts の markShape）。
   */
  private markShape: WebGLTexture | null = null;
  /** このフレームに描いた目印の画面の四角（x0・y0・x1・y1 の並び）。手前の物で抜くかを、これに重なるかで決める。 */
  private markRects: number[] = [];
  /** いま描いている物が目印なら、その鼓動の強さ（0.25..1。目印でなければ 0）。 */
  private markK = 0;
  /** このフレームに目印を浮かせる場所の、どれだけ浮かせるか（0..1。主の骸が燃える間に弱まる）と、いま描いている目印のその値。 */
  private markFade = new Map<number, number>();
  private markA = 0;
  /** このフレームに目印を浮かせる場所（穢れの元が立っている場所）の番号から、その鼓動の強さへ。 */
  private markOf = new Map<number, number>();
  /** 目印の形を一つずつ作るオフスクリーン（drawMark）。 */
  /** 目印になる物（特別な場所の目印・廃村の穢れの元の町の目印）の番号から、その場所の番号へ。世界ごとに一度だけ作る。 */
  private markProps: { of: readonly Prop[]; count: number; site: Map<number, number> } | null = null;
  /** 灯りのない一様なテクスチャは、同じ明るさなら塗り直さない。 */
  private lightKey = '';
  /** 照り返しのテクスチャを描いた時の、見る所と焼いた地面（同じなら描き直さない）と、描画した物があったか。 */
  private sheenKey = '';
  private sheenHas = false;
  /** 水の流れのテクスチャ（FLOW_STEP 分の 1 の画面）と、それを作った時のカメラと焼いた地面。 */
  private flowKey = '';
  private flowHas = false;
  /** 地面を流れる雲の影（設計書 §24「空」）。 */
  private clouds = new Clouds();
  /** 木を揺らす風（雲と同じ向き）。 */
  private wind = new Wind();
  /** 地面の小鳥（birds.ts）。飛び立った群れを保持する。 */
  private birds = new Birds();
  private birdLand: BirdLand | null = null;
  private birdShy: Shy[] = [];
  /** 文字のレイヤーに後で描く物（体力バーなど）。 */
  private deferred: (() => void)[] = [];
  /** 今のフレームの灯り（ゆらぐ影に使う）。 */
  private frameLights: LightSource[] = [];
  private litHomes = new Set<number>();
  private paneLight = [0, 0];
  /** frameLights と同じ並びの、このフレームの灯りの揺れの倍率（flicker.ts）。 */
  private lightWaver: number[] = [];
  /** このフレームで、主人公を隠す物から主人公の形を抜くか。 */
  private cutHero = false;
  /** このフレームに描いた主人公のスプライトと画面の四角（抜く形）。 */
  /** clip：描いた時にシーンを切り抜いていた形（台・壁の上で胸壁より下を描かない時。clipAloft）。抜く形にも同じ切り抜きを当てる。 */
  private heroParts: { src: Tile; dx: number; dy: number; dw: number; dh: number; clip: MaskPath | null }[] = [];
  /** clipAloft でシーンを切り抜いている間の形（unclipAloft で外す）。 */
  private aloftClip: MaskPath | null = null;
  /** いま描いている人物の、手前の台に隠れた所の上の端（buryEdge の折れ線）。隠れていなければ null。 */
  private buryCut: number[] | null = null;
  /** 主人公の姿ごとのマスク（heroCut）。 */
  private heroCuts = new WeakMap<Tile, { fade: Tile; solid: Tile }>();
  /** 物の裏に隠れた人物の輪郭（設計書 §10）。このフレームで描いた人物（輪郭を出す者）と、その後に描いた背の高い物で人物にかかった物。 */
  private figs: XrayFig[] = [];
  private occs: XrayOcc[] = [];
  /** いま描いている人物の輪郭の色（輪郭を出さない時は null）と、それが主人公か。 */
  private figTint: string | null = null;
  private figHero = false;
  /** 水の中に立つ者の足元に水面の輪を描くか（体に重ねる残像は、体と同じだけ沈めて輪は描かない）。 */
  private wadeRings = true;
  /** いま描いている人物の輪郭の濃さ（穢れの樹は攻めている間だけ出す。設計書 §28）。 */
  private figAlpha = 1;
  /** いま描いている物が、人物を隠す背の高い物か。 */
  private occluding = false;
  /** 姿ごとの輪郭の画像（色と、主人公か＝塗らないかで分ける）。 */
  private xraySprites = new WeakMap<Tile, Map<string, Tile>>();
  private frameDk = 0;
  /** このフレームの天気の重み（移る途中は前の天気と混ぜる。§49）。 */
  private wxw: Record<Weather, number> = { clear: 1, cloudy: 0, rain: 0, storm: 0, snow: 0, fog: 0 };
  /** 煙を点の粗さで描くグリッド。 */
  private smoke = new SmokeField();
  /** 場面の鴉がついばむ拍子の時計（止めている間は進まない）。 */
  private peckT = 0;
  /** 燻る灰の床（大火の穢れの元の前。煙を上げる所）。世界ごとに場面の物から拾う。 */
  private ashBeds: { x: number; y: number; site: number }[] = [];
  private ashBedsWorld: unknown = null;
  /** 火で落ちた廃村の家の跡と目印の、焼けた傷み（物の番号から）。世界が変わるか物が増えると数え直す。 */
  private burnt: { of: unknown; count: number; ruin: Map<number, number> } | null = null;
  /** 火で落ちた廃村の燻る所（burntVents）。 */
  private burntVentList: { of: unknown; count: number; list: BurntVent[] } | null = null;
  /** 特別な場所ごとの、煙の出る所（ventOf）。世界を作り直すと場所の番号が変わるので、世界ごとに持つ。 */
  private vents = new Map<number, { x: number; y: number; z: number }>();
  private ventsWorld: unknown = null;
  private game: Game | null = null;
  /** 描く向きを落ち着かせる（斜めに歩く時の、左と背中の細かな行き来を抑える）。 */
  private facing = new SteadyFacing();
  /** 今の描画の時刻（秒）。 */
  private now = 0;
  private lastTime = 0;
  /** カメラが回っていない（向きが止まる向き cam.aim() に揃っている）か。止まっている間だけ隣の向きを先に焼く。 */
  private camStill = false;
  /** 先に焼いた主の姿と、焼き終えた主と向きの組（warmTelegraphs）。warmPending は手の空いた時を待っている間か。 */
  private readonly warmed = new Set<string>();
  private warmPending = false;
  /** 雲の影がかかる、日の影の四角（boxes の中の位置）。毎フレーム使い回す。 */
  private veiled: number[] = [];
  /** このフレームに描く影（影のテクスチャ・画面の四角 x, y, w, h）と、影のテクスチャに今描いてあるもの。同じなら描き直さない。 */
  private shadowDraws: ShadowDraws = { cvs: [], rect: [], cliff: '', crect: [] };
  private shadowDrawn: ShadowDraws = { cvs: [], rect: [], cliff: '', crect: [] };
  /** 影のテクスチャの描き方（大きさ・縁の濃さ）。 */
  private cloudVersion = -1;
  private shadowLook = '';
  /** 影のテクスチャの中で、影のある所を囲む四角（x, y, w, h の並び）。雲を引く・シーンに重ねるのはここだけ。 */
  private shadowBoxes: number[] = [];
  /** このフレームの日の影に、雲の影を引いたか（足元の丸い影を、雲が日の影を消した分だけ戻す）。 */
  private frameCloudMask = false;
  private frameSun: SunState = { k: 0, screen: [0, 0, 1], idx: 0, unit: [0, 0], nearA: 1, farA: 1 };
  /** このフレームに落とす人物の影（影のテクスチャ・画面の四角）。人物は動くので、影のテクスチャには残さず、毎フレームコピーの上に描く。 */
  private figDraws: ShadowDraws = { cvs: [], rect: [], cliff: '', crect: [] };
  /** 人物ごとの、前のフレームで描いた姿（影はその形から作る。姿は描く時に決まり、影は描く前に落とすので、一つ前の姿を使う）。 */
  private castBy = new WeakMap<object, { sp: Sprite; scale: number; frame: number; ox: number; oy: number }>();
  /** 昼の光の強さ（見比べのツールが書き換える）。 */
  readonly sunTune = SUN_TUNE;
  /** このフレームで、先に焼く物を積むか。 */
  private prefetchNow = false;
  private frameNo = 0;
  /** このフレームの飾りの小物（使い回す）。 */
  private decor: Decor[] = [];
  /** 今のフレームで描くかを見る物の番号（毎フレーム使い回す）。 */
  private propPick: number[] = [];
  /** 画面の外からでも描く背の高い物（propMargin が PROP_MARGIN より大きい物）の番号。物の配列が差し替わるか、数が変わったら作り直す（目印・町の印は種類が変わらない）。 */
  private tallProps: { of: unknown[]; count: number; idx: number[] } | null = null;
  /** fps の表示。 */
  showFps = false;
  private fpsT = 0;
  private fpsN = 0;
  private fpsText = '';
  private frameMs = 0;
  /** 開発時だけの、1 フレームの内訳（?prof。prof.ts）。 */
  private prof: FrameProf | null = null;
  /** 内訳の区切り（?prof か、負荷の記録の時だけ数える）。 */
  private pm = (_name: string): void => {};
  /** 負荷の記録（src/perf）が読む、このフレームの描画の区切り。記録しない時は null。 */
  private marks: FrameMarks | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.post = Post.create(canvas);
    this.ctx = this.post.scene;
    this.overlay = new Overlay(this.ctx);
    this.resetPictures();
    this.resize();
    const pmode = profMode();
    if (pmode !== 'off') {
      this.prof = new FrameProf(pmode, () => this.post.sync());
    }
    this.setPm();

    if (import.meta.env?.DEV) {
      const motion = () => ({
        motes: this.motes, moteWant: this.moteWant, rainDrops: this.rainDrops, snowFlakes: this.snowFlakes,
        printClock: this.printClock, printDay: this.printDay, printT: this.printT, now: this.now, lastTime: this.lastTime,
        peckT: this.peckT, atmo: this.atmo, builds: this.builds, buildsReady: this.buildsReady, buildStamp: this.buildStamp,
        fallAt: this.fallAt, fallSets: this.fallSets, fallPieces: this.fallPieces, builtAt: this.builtAt, lapseLook: this.lapseLook,
      });
      // 建物が変わってから雪が変わるまでの間合いも戻す。並びと陰の形は作り直すまで不変で、世界を参照しない。
      const snowMotion = () => ({ warmKey: this.warmKey, warmQuick: this.warmQuick, warmTick: this.warmTick,
        warmList: this.warmList, shadeList: this.shadeList });

      // setWorld 直後、最初の更新より前に構図ごとの演出を分ける。全構図で同じゲームを参照する。
      // 毎 tick は参照と数値を切り替えるだけで、パーティクルや足跡を複製しない。
      this.newCameraMotion = () => {
        const view = { ...structuredClone(motion()), ...snowMotion(), sites: new Map(), prints: new SnowPrints(),
          clouds: new Clouds(), wind: new Wind(), birds: new Birds(), drift: new Drift(this.control!.random), facing: new SteadyFacing() };
        return {
          activate: () => {
            Object.assign(this, view);
            // 雲の影のバージョンは Clouds ごとの連番。別の構図の同じ番号のテクスチャを読まない。
            this.cloudVersion = -1;
          },
          retain: () => { Object.assign(view, motion(), snowMotion()); },
        };
      };

      /** チェックポイントには演出に必要な値だけを保存し、WebGL リソース、生成済み画像、以前のワールドへの参照は除く。 */
      this.saveMotion = (g) => {
        const walkers = (w: Game) => [w.body, ...w.residents, ...w.npcs, ...w.undead, ...w.animals];
        const state = structuredClone(motion()), snow = snowMotion();
        const sky = this.clouds.motion(), wind = structuredClone(this.wind), birds = structuredClone(this.birds);
        const actors = walkers(g), steps = this.prints.motion(actors), facing = this.facing.motion(actors);
        const river = this.drift.motion(), sites = new Set(this.sites.keys());
        const width = this.canvas.width, height = this.canvas.height;
        return (next) => {
          Object.assign(this, structuredClone(state), snow);
          Object.assign(this.clouds, sky);
          Object.assign(this.wind, wind);
          Object.assign(this.birds, structuredClone(birds));
          const newActors = walkers(next);
          this.prints.resume(steps, newActors);
          this.facing.resume(facing, newActors);
          this.drift.resume(river, next.world);
          for (const b of next.buildings) if (sites.has(b.id)) this.sites.set(b.id, b);
          this.resizeDrops(width, height);
        };
      };
    }
  }

  /** 負荷の記録（src/perf）に、このフレームの描画の区切りを渡す。null で止める。 */
  setMarks(m: FrameMarks | null): void {
    this.marks = m;
    this.setPm();
  }

  private setPm(): void {
    const p = this.prof, m = this.marks;
    this.pm = p && m ? (name) => { p.mark(name); m.mark(name); } : p ? (name) => p.mark(name) : m ? (name) => m.mark(name) : () => {};
  }

  /** 画面エフェクトの段階を変える。 */
  setFx(level: FxLevel): void {
    this.fx = level;
    this.post.lowQuality = level === 'low';
    if (!(import.meta.env?.DEV && this.control)) this.motes = [];
    this.resize();
  }

  get fxLevel(): FxLevel {
    return this.fx;
  }

  private get random(): () => number {
    return import.meta.env?.DEV && this.control ? this.control.random : Math.random;
  }

  get gpuName(): string {
    return this.post.gpu;
  }

  clearOverlay(): void {
    this.overlay.clear();
    this.bubbleCache.clear();
  }

  private resetPictures(): void {
    this.clearOverlay();
    this.badges.clear();
    resetBakes(this.post);
    clearFigures();
    dotEllipses.clear();
    clearFigureShadows();
    this.beginXray();
    this.castBy = new WeakMap();
    this.shadowLook = '';
    for (const d of [this.shadowDraws, this.shadowDrawn, this.figDraws]) d.cvs.length = 0;
  }

  setWorld(g: Game, control?: FrameControl): void {
    const previous = this.ground;
    if (import.meta.env?.DEV) this.control = control;
    if (import.meta.env?.DEV && control) {
      // 同じ WebGL コンテキストでの再撮影では、ワールドに依存しないキーでモデルと人物のキャッシュを再利用する。
      // 前の撮影のパーティクル、影、大気の遷移、人物の向きをリセットする。
      this.game = g;
      this.castBy = new WeakMap();
      for (const d of [this.shadowDraws, this.shadowDrawn, this.figDraws]) d.cvs.length = 0;
      this.facing = new SteadyFacing();
      this.motes = []; this.rainDrops = []; this.snowFlakes = [];
      this.now = this.lastTime = this.peckT = this.printClock = this.printGameDt = 0;
      this.atmo = { fog: 1, dark: 0, green: 0, haze: 0 };
      this.warmList = NO_WARM; this.shadeList = NO_SHADE; this.warmTick = 0;
      this.buildStamp = 0;
      this.lapseLook = false;
      this.ground = new Ground(g.world, this.post, control.reuseGround ? previous ?? undefined : undefined);
      previous?.dispose();
    } else {
      previous?.dispose();
      this.resetPictures();
      this.post.resize();
      this.ground = new Ground(g.world, this.post);
    }
    this.cloudVersion = -1;
    this.shadowLook = '';
    this.flowKey = this.sheenKey = this.lightKey = '';
    // 灰の荒野の広がりの地図も、ここで作っておく（最初に灰を描くフレームで作ると、そのフレームが重い）。
    prepareAirborne_(g.world);
    // 起動の画面で前もって焼く地面も、その日の雪で焼く（最初のフレームで焼き直さないように）。
    this.warmKey = this.warmQuick = '';
    this.prints = new SnowPrints();
    this.snowFade = null;
    this.snowFadeMissing = 0;
    this.printDay = g.clock.day; this.printT = g.clock.t;
    // 同じ地形の再撮影ではモデル・ポーズ・向きで検索できる影の形状だけを保持する。位置と火の有無は再計算する。
    if (!(import.meta.env?.DEV && control?.reuseGround)) clearShadeMasks();
    this.shadeTick = 0;
    const snow = snowStep(g.cal, g.clock.day);
    if (snow) this.warmSpots(g, snow);
    this.ground.setSnow(snow, snow ? this.warmList : NO_WARM, snow ? this.shadeList : NO_SHADE, false, import.meta.env?.DEV && !!control);
    this.builds.clear();
    this.ghosts.clear();
    this.fallAt.clear(); this.fallSets.clear(); this.fallPieces.clear(); this.pieceCache = new WeakMap(); this.ropeSplits.clear();
    this.sites.clear();
    this.builtAt.clear();
    this.piles.clear();
    this.buildsReady = false;
    this.clouds = new Clouds(); // 前の世界の空を持ち越さない
    this.moteWant = { ash: 0, dust: 0 };
    this.drift = new Drift(import.meta.env?.DEV ? control?.random : undefined); // 前の世界の川を流れていた物も
    this.wind = new Wind();
    this.birds = new Birds();
    const w = g.world;
    this.birdLand = { groundAt: (x, y) => w.groundAt(x, y), biomeAt: (x, y) => w.biomeAt(x, y), blightAt: (x, y) => w.blightAt(x, y), freeAt: (x, y) => w.nav[w.cellOf(x, y)] === N_FREE };
    this.cam.x = g.body.x;
    this.cam.y = g.body.y;
    // 画面に投影する点も、その場所の地面の高さだけ持ち上げる（§17）。
    const ground = this.ground;
    // 土台も前もって据える（最初のフレームで据えると、起動の画面で焼いたメッシュと、ここで測る足元の高さが捨てられる）。
    this.padsOf = { list: null, key: NaN };
    this.syncPads(g);
    this.cam.ground = (x, y) => ground.lift.at(x, y);
    this.cam.liftMax = CLIFF_LIFT_MAX;
    this.cam.groundMax = (x0, y0, x1, y1) => ground.lift.maxIn(x0, y0, x1, y1);
    this.cam.gz = ground.lift.at(g.body.x, g.body.y);

    if (import.meta.env?.DEV && control) {
      control.save = () => this.saveMotion(g);
      control.step = (time, dt, clockT) => {
        nextLightFrame(g);
        this.syncPads(g);
        this.lastTime = time - dt;
        this.advanceSky(g, dt, time, false, clockT);
        const view = this.cam.viewRect(120), snow = snowStep(g.cal, g.clock.day);
        if (snow) this.warmSpots(g, snow);
        this.advanceDrift(g, dt, view, seasonOf(g.cal, g.clock.day));
        this.drift.faceBranches(this.cam.angle);
        this.trackBuilds(g, time);
        if (!this.scenery) this.updatePrints(g, snow);
        else this.prints.skip();
        if (!this.scenery && !g.flowing?.between) {
          this.collectBirds(g, view, null);
          // 歩く向きは、足の拍子と切り替えてからの時間で決まる（SteadyFacing）。
          // 通常と同じコードでポーズを決定し、スプライトスタックを生成する前に return する。
          const ex = { time, tracked: null, prompt: null };
          for (const r of g.residents) if (r.alive && r.inside == null && r.id !== g.heroRid && r.job !== 'knight' && viewHas(view, r.x, r.y, 0)) this.drawResident(g, r, ex, 'heading');
          for (const n of g.npcs) if (!n.gone && !n.dead && n.inside !== PROWLING && viewHas(view, n.x, n.y, 0)) this.drawNpc(g, n, time, 'heading');
          for (const u of g.undead) if (u.deadT <= 0 && viewHas(view, u.x, u.y, 0)) this.drawUndead(u, time, 'heading');
          for (const a of g.animals) if (viewHas(view, a.x, a.y, 0)) this.facing.step(a, worldStep(a.heading), a.state === 'walk' || a.state === 'run', Math.floor(a.anim), time);
          if (!g.body.dead && heroPose(g)) this.drawBodyAloft(g, time, 'heading');
        }
        this.stepMotes(g, time, dt, false);
        this.drawRain(g, dt, null);
        this.drawSnow(g, dt, null);
      };
    }
  }

  /** 起動の画面で、最初のフレームに見える地面を前もって焼く（render と同じ見え方で範囲を決める）。 */
  *warm(): Generator<{ done: number; total: number }> {
    if (!this.ground) return;
    const cam = this.cam, zoom0 = cam.zoom;
    cam.zoom = zoom0 * this.dpr;
    clampCam(cam);
    const view = cam.viewRect(120);
    cam.zoom = zoom0;
    const fixed = import.meta.env?.DEV && !!this.control;
    if (fixed && this.game) {
      const snow = snowStep(this.game.cal, this.game.clock.day);
      this.ground.setSnow(snow, snow ? this.warmList : NO_WARM, snow ? this.shadeList : NO_SHADE, false, true);
    }
    yield* this.ground.warm(view, fixed);
  }

  /** 解像度を変えても、同じ相対位置から降り続ける。 */
  private resizeDrops(width: number, height: number): void {
    if (width && height && (width !== this.canvas.width || height !== this.canvas.height)) {
      for (const ps of [this.snowFlakes, this.rainDrops]) for (const p of ps) {
        p.x *= this.canvas.width / width;
        p.y *= this.canvas.height / height;
      }
    }
  }

  resize(): void {
    const width = this.canvas.width, height = this.canvas.height;
    // 「低」では高解像度の画面でも 1 倍で描く（描く量と、テクスチャを GPU に渡す量が 4 分の 1 になる）。
    this.dpr = Math.min(this.fx === 'low' ? 1 : 2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    const c = this.canvas;
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    this.clearOverlay();
    // 法線マップ（と光る物のテクスチャ）は、基準のウィンドウを 2 倍で描いた時に半分の細かさ。
    // 画面のピクセルの数が少ないウィンドウ（1 倍の画面など）では、人物に対する細かさが基準と揃うまで細かくする（シーンのテクスチャより細かくはしない）。
    // 「低」は軽さを優先して半分のまま。
    if (import.meta.env?.DEV && this.control) this.resizeDrops(width, height);
    this.ground?.resetStill();
    this.viewK = this.canvas.height / (VIEW_REF_H * 2);
    this.nrmK = this.fx === 'low' ? 0.5 : clamp(0.5 / Math.max(this.viewK, 1e-6), 0.5, 1);
    this.layerW = Math.ceil(this.canvas.width * this.nrmK);
    this.layerH = Math.ceil(this.canvas.height * this.nrmK);
    this.cloudVersion = -1;
    this.post.resize();
    this.shadowLook = '';
    this.flowKey = this.sheenKey = this.lightKey = '';
    this.cam.w = this.canvas.width;
    this.cam.h = this.canvas.height;
    this.cam.fit(h);
  }

  /** 沈んでいる途中の物ごとの、崩れの画像を焼く組の数（一枚の画像は 1、切って立てる物は切れの数）。 */
  private fallSets = new Map<number, number>();
  /** 沈んでいる途中の物ごとの、崩れ始めた時の切り方（切らない物は null）。 */
  private fallPieces = new Map<number, Pieces | null>();
  /** 切って立てる物の切り方。地面の高さが変わったら（土台を据え直した・崖を片付けた：Ground.liftGen）測り直す。 */
  private pieceCache = new WeakMap<Building, Pieces & { ver: number }>();

  /** 坂に立つ柵・石壁・踏み台の、切る数と切れの真ん中（render/pieces.ts）。切らない物は null。 */
  private piecesOf(b: Building): Pieces | null {
    // 崩れ落ちている間は、崩れ始めた時の切り方のまま（途中で地面が測り直されて切る数が変わると、焼いた段の画像が合わなくなる）。
    const falling = this.fallPieces.get(b.id);
    if (falling !== undefined) return falling;
    const lift = this.cam.ground, base = pieceBase(b.type);
    if (!lift || !base || !this.ground) return null;
    let e = this.pieceCache.get(b);
    const ver = this.ground.liftGen;
    if (!e || e.ver !== ver) {
      e = { ver, ...wallPieces(base, lift, b.x, b.y, b.rot, Math.round(b.w / BUILDING_SCALE), BUILDING_SCALE) };
      this.pieceCache.set(b, e);
    }
    return e.n > 1 ? e : null;
  }

  /** 土台の物の一覧を最後に合わせた時の、建物の一覧と、土台を据える物のキー（padsKey）。変わった時だけ合わせ直す。 */
  private padsOf: { list: Building[] | null; key: number } = { list: null, key: NaN };

  /** 坂に建てた物の下を土台にならす（render/lift.ts の padSpots）。 */
  private syncPads(g: Game): void {
    if (!this.ground) return;
    const list = g.buildings, p = this.padsOf, key = padsKey(list) * 31 + g.world.terraces.length;
    if (p.list === list && p.key === key) return;
    p.list = list; p.key = key;
    this.ground.setPads(padSpots(list, g.world.terraces));
  }

  get scale(): number {
    return this.dpr;
  }

  private advanceSky(g: Game, dt: number, time: number, frozen = false, clockT = g.clock.t): number {
    const realDt = Math.min(0.05, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.now = time;
    // 足跡の時計は止めている間は進めない（止めて戻ると、足跡が消えていないように）。
    this.printClock += dt;
    // 景色だけの時（これまでの早送り）は、時計が仮の過去の物なので記録しない（終わった後の一回は、前に記録した所から測って早送りとみる）。
    if (!this.scenery && !frozen) {
      // 日をまたいだ時は、前の日の残りを足す。二日以上進んだ時は、測るまでもなく早送り。
      const pd = this.printDay, days = g.clock.day - pd;
      // 撮影で光の時刻だけを変えても、足跡にはゲームで流れた時間を使う。
      this.printGameDt = days > 1 ? Infinity : clockT - this.printT + (days === 1 ? dayLen(g.cal, pd) + nightLen(g.cal, pd) : 0);
      this.printDay = g.clock.day; this.printT = clockT;
    }
    const wxw = (this.wxw = Wx.weights(g));
    let dk = darkness(g.cal, g.clock);
    // 人の住む家の窓。夜半に脇の部屋を消し、明け方に表の部屋の灯も弱める。
    const { front, side, dimDoor } = homeWindowLight(dayArc(g.cal, g.clock), dk);
    this.paneLight[0] = front;
    this.paneLight[1] = side;
    dk = Math.min(1, dk + 0.08 * wxw.storm);
    // 大群の日の夕暮れは、空が沈む（§33 の 29）。
    if (hordeEvening(g) && dk > 0.01) dk = Math.min(1, dk + 0.08);
    this.frameDk = dk;
    this.frameLights = this.lightsOf(g);
    this.litHomes.clear();
    // 深夜は戸口の光も狭める。ゲームの判定に使う灯りの広さは変えない。
    if (this.paneLight[0] > 0) {
      for (const l of this.frameLights) if (l.homeId != null) this.litHomes.add(l.homeId);
      // 戸口の光を狭める夜半過ぎだけ、灯りの配列をコピーする（それまでは作り直さない）。
      // 早送りの引いた眺めでは狭めない（人影のない景色で、人の住む家を大きな灯りで見せるため。light.ts）。
      const far = this.scenery || !!g.flowing?.between;
      if (dimDoor && !far && this.litHomes.size) this.frameLights = this.frameLights.map(l => l.homeId == null ? l : { ...l, r: l.r * (1 - 0.22 * dimDoor) });
    }
    if (!frozen) {
      // 撮影の最初の画角は setWorld の後で決まる。最初の一枚からその土地の霧にする。
      this.updateAtmo(g, import.meta.env?.DEV && this.control && time === 0 ? Infinity : realDt);
      this.clouds.step(g, paused(dt) ? 0 : realDt, dk, this.scenery || !!g.flowing?.between, g.fx.find((f) => f.kind === 'wind')?.angle);
    }
    {
      // 冷たい風（§41）の強さは、吹き始めと終わりが弱い（パーティクルの吹き込みと同じ形）。
      const gust = g.fx.find((f) => f.kind === 'wind');
      const gs = gust ? Math.pow(Math.max(0, Math.sin((Math.PI * gust.t) / gust.life)), 0.8) : 0;
      // 冷たい風の傾きは、雲の向きが追いつくのを待たず、パーティクルと同じ向きへ。
      this.wind.step(Wx.sky(g), paused(dt) ? 0 : realDt, this.clouds.windDir, gs, gust?.angle ?? 0, this.cam.angle, this.scenery || !!g.flowing?.between);
    }
    if (frozen) return 0;
    this.birds.step(paused(dt) ? 0 : realDt);
    this.peckT += paused(dt) ? 0 : realDt;
    this.liveT += paused(dt) ? 0 : realDt;
    return realDt;
  }

  private advanceDrift(g: Game, dt: number, view: ViewRect, season: number): void {
    const rm = g.world.riverMode;
    this.drift.update(g.world, Math.min(0.1, dt), view, season === 2 && rm !== 'frozen' && rm !== 'icing', rm === 'flood', g.clock.day);
  }

  render(g: Game, dt: number, ex: RenderExtras): void {
    const fixed = import.meta.env?.DEV && !!this.control;
    beginFrame(fixed ? Infinity : undefined); // スプライトスタッキングの画像を新しく焼くのは、1 フレームにいくつまで
    beginBakeFrame(); // このフレームに使ったアトラスは、空けない
    // 冬は、地面とどの物にも雪を積もらせて焼く（§33 の 32・§50）。深さは冬の進みで変わる。
    const snow = snowStep(g.cal, g.clock.day);
    // 物の雪は、地面の雪の段の替わり目に合わせる（替わり目の間は前の段で、新しい段の画像を地面と同じ濃さで重ねる：drawModel）。
    // 地面が段の替わりを受け取るのはこの後なので、替わった日の最初のフレームも前の段になる。
    setSnow(this.ground ? this.ground.snowObjects : snow);
    this.snowNow = snow;
    this.syncPads(g);
    this.prof?.begin();
    this.marks?.begin();
    const pm = this.pm;
    const t0 = performance.now();
    this.game = g;
    nextLightFrame(g);
    const p = this.post;
    this.ctx.batch.calls = this.ctx.batch.instances = 0;
    this.ctx.begin(p.target('scene', this.canvas.width, this.canvas.height));
    this.deferred.length = 0;
    this.barRects.length = 0;
    const ctx = this.ctx, cam = this.cam;
    this.camStill = !fixed && Math.abs(cam.angle - cam.aim()) < 1e-6;
    this.prefetchNow = this.camStill && this.frameNo++ % 20 === 0;
    const zoom0 = cam.zoom;
    cam.zoom = zoom0 * this.dpr;
    clampCam(cam);
    const shake = g.shake;
    const sx = shake > 0 ? (this.random() - 0.5) * shake * 10 : 0, sy = shake > 0 ? (this.random() - 0.5) * shake * 10 : 0;
    // 向きのある揺れ（§44）：打った・打たれた向きへ画面が押され、揺れが引くにつれて戻る。でたらめな揺れは弱く残す。
    const dir = g.shakeA != null && shake > 0 && shake <= g.shakeAMax + 1e-6, push = dir ? shake * 9 : 0;
    const jit = dir ? 0.35 : 1;
    const offX = (sx * jit) / cam.zoom - (dir ? Math.cos(g.shakeA!) * push / cam.zoom : 0);
    const offY = (sy * jit) / cam.zoom - (dir ? Math.sin(g.shakeA!) * push / cam.zoom : 0);
    cam.x += offX;
    cam.y += offY;
    const realDt = this.advanceSky(g, dt, ex.time, fixed);
    const dk = this.frameDk, wxw = this.wxw;
    // このフレームの灯りの揺れ（flicker.ts）。地面の灯りの輪と光る物の芯で同じ値を使う。
    const wstr = this.wind.strength;
    this.lightWaver = this.frameLights.map((l, i) => waver(l, ex.time, wstr, i));

    // シーンはふつう地面が画面を覆うので、下地は塗らない（clampCam が世界の外を映さない）。
    // ウィンドウが極端に横長な時や、揺れで画面の隅が世界の外へ出た時だけ塗る（塗らないと前のフレームが残る）。
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 持ち上がった地面は平らな位置より上に投影されるので、世界の端の地面が画面の端まで届かないことがある。見える範囲（持ち上がる分を含む）で見る。
    const vr = cam.viewRect(0);
    if (vr.x0 < 0 || vr.y0 < 0 || vr.x1 > WORLD_W || vr.y1 > WORLD_H) {
      ctx.fillStyle = '#0c0d0f';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    // 法線マップ：地面は上向き。物と人物は描くたびに上から重ねる。
    this.normalsOn = true;
    p.surfaces.start(p.target('nrm', this.layerW, this.layerH), this.nrmK, ZCODE_R);
    this.beginMarks(g, ex.time);
    const view = cam.viewRect(120);
    pm('下ごしらえ');
    if (this.ground) {
      if (snow && !fixed) this.warmSpots(g, snow);
      else if (this.camStill) this.prepareShade(g);
      // 時が流れる間は、見えている地面を焼き直すより速く段が替わることがあるので、間の段を飛ばし、短く溶かして替える。
      this.ground.setSnow(snow, snow ? this.warmList : NO_WARM, snow ? this.shadeList : NO_SHADE, !!g.flowing?.between || this.scenery, fixed);
      // 前のフレームに、物の新しい雪の段の画像が焼けていなかったか（揃うまで、地面も物も溶かし始めない）。
      // 前のフレームが替わり目の外なら、まだ物を数えていないので、揃っていないとみる。
      this.ground.objectsPending = !this.snowFade || this.snowFadeMissing > 0;
      this.snowFadeMissing = 0;
      // 網点を地面の点に張り付けるための、地面の点の高さ（網点をかけない寄りでは要らない：post.ts の dotPx は cam.zoom を超えない）。
      this.ground.wantLift = cam.zoom >= 2;
      this.ground.draw(cam.matrix(), view, undefined, fixed);
      const height = this.ground.heightTexture;
      if (height) this.post.surfaces.lift(height);
      this.snowFade = this.ground.snowFade;
      // 地面が替わり目をこのフレームで終えた（溶かし終えた・途中でまた替わった）時は、物も同じフレームで新しい段にする。
      setSnow(this.ground.snowObjects);
      // 撮影時は積雪段階が切り替わった最初のフレームで、建物も新しい段階のベイクを完了する。
      if (fixed) restoreSnow({ snow, was: snow });
    }

    // 季節の色合い（冬の白さは、地面を焼く時に雪として描く）。
    const season = seasonOf(g.cal, g.clock.day);
    if (season === 2) {
      ctx.fillStyle = 'rgba(120,80,30,0.08)';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    pm('地面');
    // 川を流れてくる物：秋は落ち葉、増水の間は枝（設計書 §48「季節」）。
    if (!fixed) this.advanceDrift(g, dt, view, season);
    this.drift.draw(ctx, g.world, cam, this.drawDrift, fixed);
    pm('流れてくる物');
    // 景色だけの時（これまでの早送り）は、いまの跡（血・屍者の残骸・持ち場・パーティクル・数字）を描かない。
    const sc = this.scenery;
    this.lookFrame++;
    if (!fixed) this.trackBuilds(g, ex.time);
    this.drawBridges(g, view);
    pm('橋');
    if (!sc) this.drawGroundMarks(g, ex.time);
    else this.prints.skip();
    pm('地面の印');
    const list: Drawable[] = [];
    this.collect(g, view, list, ex);
    this.collectBridges(list);
    if (!sc) this.collectMoths(g, list, ex.time);
    if (!sc) this.collectGas(g, list, ex.time);
    if (!sc && !g.flowing?.between) this.collectBirds(g, view, list);
    list.sort((a, b) => a.key - b.key);
    pm('集める・並べる');
    this.drawSunShadows(g, list, dk);
    pm('日の影');
    this.beginXray();
    for (const d of list) d.draw();
    pm('物・人物');
    if (!sc) this.drawFx(g, ex.time);
    if (!sc) this.drawFieldCrows(g, ex.time);
    this.normalsOn = false;
    this.markRects.length = 0;
    pm('効果');

    // 天候と灯り。
    this.stepMotes(g, ex.time, paused(dt) ? 0 : realDt);
    pm('粒・煙');
    if (!sc) this.emitFx(g, ex.time);
    if (!sc) this.emitMoths();
    if (!sc) this.emitEmbers(g, ex.time);
    pm('効果（光る物）');
    p.scene.flush();
    p.surfaces.flush();
    pm('場面を送る');
    this.drawGlows(g, ex.time);
    const emisOn = p.emission.draw(p.target('emis', this.layerW, this.layerH));
    pm('光る物');
    this.buildLightMap(g, dk);
    pm('灯りの地図');
    const flow = this.buildFlowMap();
    pm('水の流れ');
    // 穢れの霧は、主の骸が燃える間に穢れの元へ縮んで晴れる。
    const taint = g.world.sites.map((st) => ({ st, k: sourceGlow(g, st) })).filter((o) => o.k > 0).map(({ st, k }) => {
      const c = cam.toScreen(st.x, st.y);
      return { x: c.x, y: c.y, r: st.r * 0.9 * cam.zoom * k, id: st.id };
    }).filter((t) => {
      // 霧の縁は揺れて楕円の 1.75 倍まで出る（post.ts）。横は半径、縦は 0.62 倍の楕円。
      const mx = t.r * 1.75, my = t.r * 1.75 * 0.62;
      return t.x > -mx && t.y > -my && t.x < this.canvas.width + mx && t.y < this.canvas.height + my;
    });
    const rainy = wxw.rain + wxw.storm;
    const veil = fogVeil(g);
    p.render({
      emisOn,
      dk, time: ex.time, mini: cam.miniature() * MINI_MAX, amb: this.frameAmb, lights: this.shadeLights,
      fog: byWeather(wxw, FOG_WEATHER) * this.atmo.fog * g.world.mods.fogMul,
      fogDay: mixRgb(mixRgb(season === 3 ? [0.84, 0.86, 0.9] : mixRgb([0.8, 0.78, 0.72], [0.66, 0.68, 0.7], rainy), [0.56, 0.62, 0.52], this.atmo.green), [0.5, 0.48, 0.46], this.atmo.haze * 0.7),
      fogMap: fogMap(cam, this.canvas.width, this.canvas.height), taint, flash: g.lightning * 0.6,
      // 月の光：晴れた夜に強く、曇り・霧の夜は弱く、雨・嵐・雪の夜はない。深い森では木々に遮られて弱い。
      moon: dk * byWeather(wxw, MOON_WEATHER) * (1 - this.atmo.dark),
      sun: this.frameSun.screen, sunK: this.frameSun.k * SUN_TUNE.face,
      grade: 1 - dk, gradeWarm: season === 3 ? 0 : 1,
      grey: DeathMoment.now(g).grey,
      markShape: this.markShape,
      veil: veil?.rgb ?? [0, 0, 0], veilA: veil?.a ?? 0,
      cloud: this.clouds.params(cam, this.canvas.width, this.canvas.height),
      flow,
      // 縁の光は基準のウィンドウの 2 倍で 3 ピクセル（人物に対して同じ太さ）。法線マップの 1 ピクセルより近くは見ない（同じピクセルを見て縁にならない）。
      rim: Math.max(3 * this.viewK, 1 / this.nrmK),
      // 粒の大きさは画面の 1 ピクセルのまま。基準よりピクセルの粗い画面では、粗くなった分だけ薄くする。
      grainK: Math.min(1, this.viewK),
      // 闇の中の死者の縁は月の側の光なので、月と同じく晴れた夜に強く、深い森で弱い。月のない夜も無くしはしない（闇の中に何かいることは読めるように）。
      foeRim: dk * (FOE_RIM_DARK + (1 - FOE_RIM_DARK) * byWeather(wxw, MOON_WEATHER)) * (1 - this.atmo.dark * 0.5),
      foeEye: dk,
    }, this.prof || this.marks ? pm : undefined);

    // 雨と雪、隠れた人物の輪郭はポストプロセスの後、文字の下に重ねる。
    const top = p.scene;
    top.begin(null, false);
    this.drawRain(g, dt, top);
    this.drawSnow(g, dt, top);
    const ph = this.photo;
    if (!ph) this.endXray(top);
    top.flush();
    pm('物の裏の人物');
    if (g.body.down && !g.body.dead) this.drawFading(g);
    // 名札と棒（体力・構え・作業・荷）は、どれも deferred から描く。
    if (!ph) {
      for (const d of this.deferred) d();
      if (!sc) this.drawTextFx(g);
      this.drawBubbles(g, ex);
      if (!sc) this.drawMarks(g, ex);
      this.drawPrompt(ex);
      this.drawTracker(g, ex);
    }
    this.drawFps(performance.now() - t0, realDt);
    this.drawProf();
    top.flush();
    pm('文字の層');
    // カメラが止まっている間に、回した時に要る向きの画像を少しずつ焼く（1 フレームに 3ms まで）。
    if (this.camStill) bakeIdle(3);
    // 崩れ落ちる途中の画像は、カメラが動いていても焼く（崩れ始めてから使うまでが短い）。
    if (!fixed) fallIdle(4);
    pm('先に焼く絵');
    this.prof?.end();

    cam.x -= offX; // 足した揺れの分だけ戻す（向きのある押しも）
    cam.y -= offY;
    cam.zoom = zoom0;
  }

  /** 主人公のいる土地（撮影では画面中央）の空気を、ゆっくり移り変わらせる。 */
  private updateAtmo(g: Game, dt: number): void {
    const k = import.meta.env?.DEV && this.control ? this.cam : g.body;
    const b = g.world.biomeAt(k.x, k.y);
    const want = { fog: 1, dark: 0, green: 0, haze: 0 };
    if (b === B_SWAMP) { want.fog = 1.8; want.green = 0.6; }
    else if (b === B_FOREST) { want.dark = 0.28; want.fog = 1.1; }
    else if (b === B_ASH) { want.haze = 1; want.dark = 0.2; want.fog = 1.35; }
    else if (b === B_HIGH) want.fog = 0.75;
    else if (b === B_BATTLE) { want.fog = 1.15; want.haze = 0.3; } // 古戦場は霧が少し灰色がかるだけで、灰は降らない
    const t = Math.min(1, dt * 0.6);
    for (const key of ['fog', 'dark', 'green', 'haze'] as const) this.atmo[key] += (want[key] - this.atmo[key]) * t;
  }

  // ---- 灯り・光る物・漂うパーティクル ----

  /** 夜明け前後・夜・天候による、灯りのない所の明るさと色。 */
  private ambient(g: Game, dk: number): [number, number, number] {
    const mixc = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
    const winter = seasonOf(g.cal, g.clock.day) === 3;
    const day = winter ? [0.96, 0.98, 1.02] : [1, 0.99, 0.95];
    const dusk = [0.92, 0.62, 0.46], night = [0.17, 0.2, 0.33];
    let c = dk < 0.45 ? mixc(day, dusk, dk / 0.45) : mixc(dusk, night, Math.min(1, (dk - 0.45) / 0.55));
    // 深い森は暗く、灰の荒野は昼も灰色にくすむ。
    if (this.atmo.dark > 0) c = mixc(c, [c[0] * 0.55, c[1] * 0.58, c[2] * 0.62], this.atmo.dark * (1 - dk));
    const w = this.wxw;
    if (w.cloudy) c = c.map((v) => v * (1 - 0.1 * w.cloudy)) as [number, number, number];
    if (w.rain) c = mixc(c, [0.62, 0.66, 0.72], 0.3 * (1 - dk) * w.rain);
    if (w.storm) c = mixc(c, [0.5, 0.54, 0.62], 0.4 * (1 - dk) * w.storm);
    if (w.fog) c = mixc(c, [0.78, 0.8, 0.8], 0.3 * (1 - dk) * w.fog);
    // 曇り・雨・嵐の空の暗さ。
    const dim = byWeather(w, WEATHER_DIM);
    if (dim) c = c.map((v) => v * (1 - dim * AMB_DIM_K)) as [number, number, number];
    return c;
  }

  /**
   * 水の流れのテクスチャ（設計書 §48「流れの動き」）：焼いた地面の流れのテクスチャを、画面に合わせて描画する。ポストプロセスがこれで水の模様を下流へ動かす。
   * 重さの出やすい「低」（GPU のない環境では、ここに落とす）と、画面に水のない時は作らない。カメラと焼いた地面が前と同じなら描画し直さない。
   */
  private buildFlowMap(): WebGLTexture | null {
    if (this.fx !== 'high' || !this.ground) return null;
    const cam = this.cam, W = Math.ceil(this.canvas.width / FLOW_STEP), H = Math.ceil(this.canvas.height / FLOW_STEP);
    const m = cam.matrix().map((v) => v / FLOW_STEP);
    const view = cam.viewRect(120);
    const key = `${W}x${H}:${m.join(',')}:${this.ground.viewStamp(view)}`;
    const flow = this.post.target('flow', W, H);
    if (key !== this.flowKey) {
      this.flowKey = key;
      this.flowHas = this.ground.water('f', flow, m, view);
    }
    return this.flowHas ? flow.tex : null;
  }

  private buildLightMap(g: Game, dk: number): void {
    const cam = this.cam, post = this.post;
    const light = post.target('light', Math.ceil(this.canvas.width / 2), Math.ceil(this.canvas.height / 2));
    const W = light.w, H = light.h;
    const sc = W / this.canvas.width;
    const amb = this.ambient(g, dk);
    this.frameAmb = [amb[0] * 0.5, amb[1] * 0.5, amb[2] * 0.5];
    const shade: { v: number[]; w: number }[] = [];
    // 画面にかかる灯りを先に拾う。
    const lit: number[] = [];
    this.frameLights.forEach((l, i) => {
      // 窓から落ちる光は、壁がこちらを向く時だけ（向こうの壁の光は、画面の上では建物に重なって建物を染める）。
      const face = l.pane ? this.paneFacing(l.pane) : 1;
      if (face <= 0) return;
      // 火は夜だけ効く。穢れの光は昼もうっすら。
      // 主人公の灯りは主人公自身を白く飛ばさないよう控えめに。
      // 揺れ（flicker.ts）：輪の大きさと明るさを同じ値で揺らす。光る物の芯（drawGlows）も同じ値なので、にじみも一緒に揺れる。
      const wv = this.lightWaver[i];
      const k = (l.color && !l.fire && !l.night ? Math.max(0.35, dk) : dk) * (l.hero ? 0.85 : 1.1) * 0.5 * LIGHT_GAIN * face * (0.6 + 0.4 * wv);
      if (k <= 0.01) return;
      const s = cam.toScreen(l.x, l.y, 0);
      const r = l.r * cam.zoom * (1 + (wv - 1) * 0.7) * sc * 1.15;
      const cx = s.x * sc, cy = s.y * sc - l.z * cam.zoom * sc * 0.3;
      if (cx < -r || cy < -r || cx > W + r || cy > H + r) return;
      const col = l.color ?? mixRgb([0.55, 0.62, 0.82], [1.0, 0.64, 0.32], l.warm);
      // 法線で照らす灯り（画面のピクセルで。地面の位置と、地面からの高さ）。
      const big = r / sc;
      shade.push({ v: [s.x, s.y, (l.z + 4) * cam.zoom, big, k * (col[0] + col[1] + col[2])], w: k * big });
      lit.push(cx, cy, r, 0, ...col, k);
    });
    // 灯りが一つもかからない時（昼の多く）は、灯りのない所の明るさだけの一様なテクスチャになる。前のフレームと同じなら塗り直さない。
    const ambient = this.frameAmb.map(v => Math.round(clamp(v, 0, 1) * 255) / 255);
    // 夜の水面の照り返し（設計書 §48）：月が雲に隠れるほど弱い。灯りと同じく明るい方を取る。
    const sheenK = this.ground && dk > SHEEN_FROM ? Math.min(1, (dk - SHEEN_FROM) / 0.4) * byWeather(this.wxw, SHEEN_WEATHER) * SHEEN_GAIN * (1 - this.atmo.dark * 0.5) : 0;
    // 照り返しは、見る所と強さと焼いた地面が前のフレームと同じなら同じテクスチャになる。
    const sheenM = sheenK > 0.01 ? cam.matrix().map((v) => v * sc) : null;
    const sheenView = sheenM ? cam.viewRect(120) : null, sheenStamp = sheenView ? this.ground!.viewStamp(sheenView) : '';
    const key = lit.length ? '' : `${W}x${H}:${ambient}` + (sheenM ? `:${sheenK.toFixed(3)}:${sheenM.join(',')}:${sheenStamp}` : '');
    this.shadeLights = [];
    if (key && key === this.lightKey) return;
    this.lightKey = key;
    let sheen: WebGLTexture | null = null;
    if (sheenM) {
      const out = post.target('sheen', W, H);
      const skey = `${W}x${H}:${sheenM.join(',')}:${sheenStamp}`;
      if (skey !== this.sheenKey) {
        this.sheenKey = skey;
        this.sheenHas = this.ground!.water('s', out, sheenM, sheenView!);
      }
      if (this.sheenHas) sheen = out.tex;
    }
    post.lightMap(light, lit, ambient, sheen, sheenK);
    shade.sort((p, q) => q.w - p.w);
    this.shadeLights = shade.slice(0, MAX_SHADE_LIGHTS).flatMap((p) => p.v);
  }

  /**
   * 窓の壁がどれだけこちらを向いているか（0..1）。窓から外へ少し出た所が、画面の上で窓より下へ来るほど 1。
   * 真横に近い向きでは薄くして、カメラが回る間に光が1 フレームで点いたり消えたりしないようにする。
   */
  private paneFacing(p: NonNullable<LightSource['pane']>): number {
    const s = this.cam.toScreen(p.x, p.y, p.z), t = this.cam.toScreen(p.x + p.nx * 4, p.y + p.ny * 4, p.z);
    const dx = t.x - s.x, dy = t.y - s.y, len = Math.hypot(dx, dy);
    return len > 1e-6 ? Math.min(1, Math.max(0, (dy / len) * 3)) : 0;
  }

  /**
   * 窓が手前の建物に隠れているか。窓より手前（画面の下）に根元がある建物の、画面の上の外枠に窓が入るかで見る。
   * 光る物のレイヤーはシーンの前後を知らないので、隠れた窓のガラスを光らせると、手前の家の壁を透けて光って見える。人は小さく動くので見ない（火の芯と同じ）。
   * 撮影では人物を遮るモデルの形状を probe で調べる。窓用の近距離の枠より遠くの尖塔も、画面に描く範囲なら含める。
   * 聖堂は窓の持ち主なので見ない（chapel で、聖堂の外の物を隠すかも見る）。trees で、手前の木に隠れるかも見る（森の中の灯り）。
   */
  paneHidden(g: Game, p: NonNullable<LightSource['pane']>, chapel = false, trees = false,
    probe?: (id: string, model: ModelName, variant: number, at: { x: number; y: number }, rot: number, scale: number) => boolean): boolean {
    const cam = this.cam, ps = cam.toScreen(p.x, p.y, p.z), base = cam.flatY(p.x, p.y);
    const view = import.meta.env?.DEV && probe ? cam.viewRect(120) : null;
    for (const b of g.buildings) {
      if ((b.type === 'chapel' && !chapel) || b.type === 'farm' || b.type === 'graveplot' || !isStanding(b)) continue;
      if (import.meta.env?.DEV && probe && view) {
        if (!viewHas(view, b.x, b.y, TALL_MARGIN[b.type] ?? 60) || cam.flatY(b.x, b.y) <= base) continue;
        if (Math.abs(cam.toScreen(b.x, b.y).x - ps.x) > (b.w + b.d) * cam.zoom / 2) continue;
        const look = buildingLook(g, b);
        if (probe(`building:${b.id}`, look.model, look.variant, b, b.rot, BUILDING_SCALE)) return true;
        continue;
      }
      if (Math.abs(b.x - p.x) > 160 || Math.abs(b.y - p.y) > 160) continue;
      if (cam.flatY(b.x, b.y) <= base) continue;
      const top = this.modelTop(modelOf(b), b.variant);
      const c = Math.cos(b.rot), sn = Math.sin(b.rot), W = b.w / 2, D = b.d / 2;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [lx, ly] of [[-W, -D], [W, -D], [W, D], [-W, D]]) for (const z of [0, top]) {
        const q = cam.toScreen(b.x + c * lx - sn * ly, b.y + sn * lx + c * ly, z);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      if (ps.x > x0 && ps.x < x1 && ps.y > y0 && ps.y < y1) return true;
    }
    if (!trees) return false;
    // 手前の木（森の中に立つ灯りの消えない礼拝堂の窓と灯塔の灯だけ。まわりの木に隠れる向きがある）。
    let hidden = false;
    const season = seasonOf(g.cal, g.clock.day);
    g.world.eachPropNear(p.x - 120, p.y - 120, p.x + 120, p.y + 120, (i) => {
      const t = g.world.props[i];
      if (import.meta.env?.DEV && probe && t.kind !== 'tree') {
        if (!hidden && !t.hidden && canHideHero(t.kind) && cam.flatY(t.x, t.y) > base) {
          hidden = probe(`${t.kind}:${i}`, t.kind, t.variant, t, propRot(t, i), PROP_SCALE[t.kind]);
        }
        return;
      }
      if (hidden || t.kind !== 'tree' || t.hidden || cam.flatY(t.x, t.y) <= base) return;
      const v = treeLook(g, t, season);
      if (v < 0) return; // 切り株は低く、灯りを隠さない
      const md = stackModel('tree', v, false), sc = PROP_SCALE.tree * growScale(t.grow);
      if (import.meta.env?.DEV && probe) {
        hidden = probe(`tree:${i}`, 'tree', v, t, propRot(t, i), sc);
        return;
      }
      const hw = (md.w / 2) * sc, top = this.modelTop('tree', v) / BUILDING_SCALE * sc;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [dx, dy] of [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]]) for (const z of [0, top]) {
        const q = cam.toScreen(t.x + dx, t.y + dy, z);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      if (ps.x > x0 && ps.x < x1 && ps.y > y0 && ps.y < y1) hidden = true;
    });
    return hidden;
  }

  /**
   * (x, y) のまわり reach の内に立つ建物と木の、画面の外枠と根元の奥行き（flatY）。光る物のレイヤーはシーンの前後を知らないので、
   * 地面すれすれの広い光（瘴気）を、手前の物に重なる所で光らせないために使う（一点ずつ paneHidden で見ると、広い光では重い）。
   */
  private glowCovers(g: Game, x: number, y: number, reach: number): { x0: number; x1: number; y0: number; y1: number; base: number }[] {
    const cam = this.cam, out: { x0: number; x1: number; y0: number; y1: number; base: number }[] = [];
    const box = (cx: number, cy: number, corners: number[][], top: number) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [dx, dy] of corners) for (const z of [0, top]) {
        const q = cam.toScreen(cx + dx, cy + dy, z);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      out.push({ x0, x1, y0, y1, base: cam.flatY(cx, cy) });
    };
    for (const b of g.buildings) {
      if (b.type === 'farm' || b.type === 'graveplot' || !isStanding(b)) continue;
      if (Math.abs(b.x - x) > reach || Math.abs(b.y - y) > reach) continue;
      const c = Math.cos(b.rot), sn = Math.sin(b.rot), W = b.w / 2, D = b.d / 2;
      box(b.x, b.y, [[-W, -D], [W, -D], [W, D], [-W, D]].map(([lx, ly]) => [c * lx - sn * ly, sn * lx + c * ly]), this.modelTop(modelOf(b), b.variant));
    }
    const season = seasonOf(g.cal, g.clock.day);
    g.world.eachPropNear(x - reach, y - reach, x + reach, y + reach, (i) => {
      const t = g.world.props[i];
      if (t.kind !== 'tree' || t.hidden) return;
      const v = treeLook(g, t, season);
      if (v < 0) return; // 切り株は低く、光を隠さない
      const md = stackModel('tree', v, false), sc = PROP_SCALE.tree * growScale(t.grow);
      const hw = (md.w / 2) * sc;
      box(t.x, t.y, [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]], this.modelTop('tree', v) / BUILDING_SCALE * sc);
    });
    return out;
  }

  /** 光る物：火の芯・穢れた祭壇の刻印・色ガラスの窓。 */
  private drawGlows(g: Game, time: number): void {
    const cam = this.cam, e = this.post.emission, sc = this.layerW / this.canvas.width, dk = this.frameDk;
    e.additive();
    // 芯は強く、縁へ向かって柔らかく落とす（アルファがそのまま光の強さになる）。
    const W = this.layerW, H = this.layerH;
    const blob = (x: number, y: number, r: number, rgb: number[], a: number) => {
      // 画面の外の光は描かない（祭壇の光は世界じゅうの物を回すので）。
      if (x + r < 0 || y + r < 0 || x - r > W || y - r > H) return;
      e.halo(x, y, r, rgb, a, [0, 0, 0], a * 0.45);
    };
    this.frameLights.forEach((l, i) => {
      // 手前の持ち上がった台に隠れた火は、台の上で光らせない。
      if (!l.fire || l.pyre || dk <= 0.05 || l.hero || cam.buried(l.x, l.y) > l.z + 4) return;
      const s = cam.toScreen(l.x, l.y, l.z + 4), wv = this.lightWaver[i];
      blob(s.x * sc, s.y * sc, cam.zoom * sc * 9 * (1 + (wv - 1) * 1.3), [255, 200, 120], Math.min(1, dk * wv));
    });
    // 主の骸を送る火は大きいので、一つの丸で光らせると炎の上に丸い明るみが浮く。炎の形のまま光らせる。
    if (dk > 0.05) for (const st of g.world.sites) {
      const rm = g.siteState[st.id]?.remains, fire = pyreFire(rm);
      if (fire > 0) this.drawPyreFire(rm!, time, fire, st.special ? bossLook(st.special)?.scale ?? 1 : 1, sc, Math.min(1, dk));
    }
    // 騎手の跡の火も、夜は淡く光らせる。
    if (dk > 0.05) for (const f of g.flames) {
      const q = cam.toScreen(f.x, f.y, 4), left = 1 - f.t / f.life;
      blob(q.x * sc, q.y * sc, cam.zoom * sc * 10, [255, 170, 90], Math.min(1, dk) * 0.5 * Math.min(1, left * 3));
    }
    // 灯の芯（灯りの消えない礼拝堂の灯塔の灯）：灯りの色で、灯そのものを光らせる。手前の建物や木に隠れた時は光らせない。
    this.frameLights.forEach((l, i) => {
      if (!l.core || dk <= 0.05 || cam.buried(l.x, l.y) > l.z || this.paneHidden(g, { x: l.x, y: l.y, z: l.z, nx: 0, ny: 0 }, true, true)) return;
      const s = cam.toScreen(l.x, l.y, l.z), wv = this.lightWaver[i];
      const rgb = (l.color ?? [1, 0.8, 0.5]).map((v) => Math.round(Math.min(255, v * 255 + 30)));
      blob(s.x * sc, s.y * sc, cam.zoom * sc * l.core * wv, rgb, Math.min(1, dk * wv));
    });
    // 内から灯る色ガラスの窓：ガラスを淡く光らせ、光が窓から出ていると分かるようにする。壁がこちらを向き、手前の建物に隠れていない時だけ。
    this.frameLights.forEach((l, i) => {
      const p = l.pane;
      if (!p || !l.color || dk <= 0.05) return;
      const face = this.paneFacing(p);
      if (face <= 0 || this.paneHidden(g, p, false, !!l.forest)) return;
      const rgb = l.color.map((v) => Math.round(Math.min(255, v * 255 + 40)));
      const a = dk * 0.9 * face * this.lightWaver[i];
      const r = cam.zoom * sc * 4.5;
      for (const dz of [-3.5, 0, 3.5]) {
        const q = cam.toScreen(p.x, p.y, p.z + dz);
        blob(q.x * sc, q.y * sc, r, rgb, a * (dz ? 0.7 : 1));
      }
    });
    // 主人公の松明。
    const k = g.body;
    // 灯りの決まり（light.ts）と同じく、梯子と高い所の上では弓か石を持ち、松明は灯らない。石段を歩く間は、描く所の高さで灯る。
    if (!this.scenery && !k.dead && heroTorchLit(g) && dk > 0.05) {
      // 胸の高さに掲げた松明の炎（作業の間は、地面に立てた松明の炎）。
      const kp = this.heroShown(g), pt = kp ? null : plantedTorch(k);
      // 橋の上では、桁の高さに持ち上げた姿（drawSprite）の手に合わせる。手前の持ち上がった台に隠れた炎は光らせない。
      const at = pt ? { x: pt.x, y: pt.y, z: PLANTED_Z + 2 } : kp ? { x: kp.x, y: kp.y, z: kp.z + 24 } : { x: k.x, y: k.y, z: 24 };
      if (!kp) at.z += deckLift(this.bridgesShown, at.x, at.y);
      const s = cam.toScreen(at.x, at.y, at.z);
      const hi = this.frameLights.findIndex((l) => l.hero), wv = hi >= 0 ? this.lightWaver[hi] : 1;
      if (cam.buried(at.x, at.y) <= at.z) blob(s.x * sc, s.y * sc, cam.zoom * sc * 6 * (1 + (wv - 1) * 1.3), [255, 190, 110], Math.min(1, 0.75 * dk * wv));
    }
    // 呪われた傷の疼き（§28）：暗い赤が、鼓動に合わせて内から淡く光る。
    for (const f of g.fx) {
      if (f.kind !== 'heat' || this.scenery || g.body.dead || this.screenDir(g.body.x, g.body.y, 10, heroLook(g)?.face ?? g.body.facing)[1] < -0.35) continue; // 梯子では台の方を向く
      const w = this.woundPixels(g, f);
      if (w.a <= 0.02 || !w.px.length) continue;
      const c = w.px[Math.floor(w.px.length / 2)];
      blob((c.x + c.w / 2) * sc, (c.y + c.h / 2) * sc, cam.zoom * sc * 4, [170, 24, 24], 0.3 * w.a);
    }
    for (const st of g.world.sites) {
      // モデルの穢れの元（町の目印・場所の目印）には丸い光を置かず、暗さを取り除いてモデルそのものを明るく見せる（post.ts の markShape）。
      const k = sourceGlow(g, st); // 主の骸が燃える間に弱まる
      if (k <= 0 || litByShape(st)) continue;
      const s = cam.toScreen(st.sourceX, st.sourceY, 10);
      const pulse = breath(time, seedAt(st.sourceX, st.sourceY)); // 地面の光（flicker.ts の waver）と同じ鼓動
      blob(s.x * sc, s.y * sc, cam.zoom * sc * (9 + pulse * 3) * (0.4 + 0.6 * k), [150, 190, 90], (0.4 + 0.45 * pulse) * Math.max(0.5, dk) * k);
    }
  }

  /** 呪われた傷の疼きを、主人公のスプライトに重ねる（主人公が背を向けている間は、傷は向こう側なので描かない）。 */
  private drawHeroWound(g: Game): void {
    const f = g.fx.find((o) => o.kind === 'heat');
    if (!f || g.body.dead) return;
    // 画面の上で、主人公がこちらを向いているか（向こうへ歩く・背を向けている時は描かない）。
    const [, uy] = this.screenDir(g.body.x, g.body.y, 10, heroLook(g)?.face ?? g.body.facing); // 梯子では台の方を向く
    if (uy < -0.35) return;
    const w = this.woundPixels(g, f);
    if (w.a <= 0.02) return;
    this.ctx.fillStyle = `rgba(128,16,20,${0.8 * w.a})`;
    for (const p of w.px) this.ctx.fillRect(p.x, p.y, p.w, p.h);
  }

  /**
   * 呪われた傷の疼き（設計書 §28）：主人公の胴の、裂かれた傷の辺りの点と、その時の明るさ（0..1）。
   * 鼓動（どくん、どくん）に合わせて三度、暗い赤が強まって引く。点は主人公のスプライトのピクセルにそろえ、主人公について動く。
   */
  private woundPixels(g: Game, f: { t: number }): { px: { x: number; y: number; w: number; h: number }[]; a: number } {
    let a = 0;
    for (let i = 0; i < 3; i++) {
      const d = f.t - i * HEART_BEAT;
      if (d >= 0) a = Math.max(a, Math.exp(-d / 0.16));
      const d2 = d - 0.17;
      if (d2 >= 0) a = Math.max(a, 0.6 * Math.exp(-d2 / 0.14));
    }
    // 見張り台・石壁の上（登り降りの途中も）なら、描く所に（体の場所は立つ所・登り口で、高さを持たない）。
    const cam = this.cam, k = cam.zoom, hp = this.heroShown(g), k0 = hp ?? { ...g.body, z: this.liftAt(g.body.x, g.body.y) };
    const base = cam.toScreen(k0.x, k0.y, k0.z), rx = Math.round(base.x), ry = Math.round(base.y);
    const c = cam.toScreen(k0.x, k0.y, k0.z + WOUND_Z);
    const px = WOUND_SHAPE.map(([dx, dy]) => {
      const x0 = Math.round(rx + Math.round((c.x - rx) / k + dx) * k), y0 = Math.round(ry + Math.round((c.y - ry) / k + dy) * k);
      return { x: x0, y: y0, w: Math.round(x0 + k) - x0 || 1, h: Math.round(y0 + k) - y0 || 1 };
    });
    return { px, a };
  }

  /** 特別な場所の目印の、煙の出る所（世界の位置と高さ）。モデルの灯りの位置を、目印の大きさと向きで世界に変換する。 */
  private ventOf(g: Game, st: Site): { x: number; y: number; z: number } {
    if (this.ventsWorld !== g.world) { this.vents.clear(); this.ventsWorld = g.world; }
    let v = this.vents.get(st.id);
    if (!v) {
      const props = g.world.props;
      const i = props.findIndex((p) => p.kind === 'landmark' && p.x === st.x && p.y === st.y);
      const md = i >= 0 ? stackModel('landmark', props[i].variant, false) : null;
      const lt = md?.lights[0];
      if (!md || !lt) v = { x: st.x, y: st.y, z: 60 };
      else {
        const sc = PROP_SCALE.landmark, rot = propRot(props[i], i);
        const ox = (lt.x + 0.5 - md.w / 2) * sc, oy = (lt.y + 0.5 - md.d / 2) * sc;
        const c = Math.cos(rot), sn = Math.sin(rot);
        v = { x: st.x + c * ox - sn * oy, y: st.y + sn * ox + c * oy, z: lt.z * sc };
      }
      this.vents.set(st.id, v);
    }
    return v;
  }

  /**
   * 火の粉（光る物のレイヤー）、煙と灰と昼の塵（シーン）を動かして描く。
   */
  private spawnMotes(g: Game, dt: number): void {
    const cam = this.cam, dk = this.frameDk;
    const view = cam.viewRect(0);
    const rng = this.random;
    const low = this.fx !== 'high';
    const W = this.canvas.width, H = this.canvas.height;
    // 画面の上で、高さ z0 から z1 までの柱が画面（と margin ピクセルの外まわり）にかかるか。
    // 煙は高く上るので、根元が画面の外でも柱の上の方は見える。地面の位置だけで決めない。
    const columnSeen = (x: number, y: number, z0: number, z1: number, margin: number): boolean => {
      const a = cam.toScreen(x, y, z0), b = cam.toScreen(x, y, z1);
      return a.x > -margin && a.x < W + margin && Math.min(a.y, b.y) < H + margin && Math.max(a.y, b.y) > -margin;
    };
    // 火の粉も、高い所の火（狼煙台など）は根元が画面の外でも見えるので、画面の上の位置で決める。
    if (dk > 0.05) for (const l of this.frameLights) {
      if (!l.fire) continue;
      if (!columnSeen(l.x, l.y, l.z + 60, l.z, 40 * cam.zoom)) continue;
      if (rng() < dt * (low ? 4 : 9)) this.motes.push({ x: l.x + (rng() - 0.5) * 4, y: l.y + (rng() - 0.5) * 4, z: l.z + 6, vx: (rng() - 0.5) * 6, vy: (rng() - 0.5) * 6, vz: 14 + rng() * 18, life: 0, max: 1.2 + rng() * 1.6, kind: 'ember' });
    }
    // 手当ての光の粒（§40）：受ける者の体から、金の粒がゆっくり少しずつ昇る。
    for (const t of Motion.tendings(g)) {
      if (!viewHas(view, t.px, t.py, 40)) continue;
      if (rng() < dt * (low ? 3 : 6)) this.motes.push({ x: t.px + (rng() - 0.5) * 7, y: t.py + (rng() - 0.5) * 4, z: 4 + rng() * 10, vx: (rng() - 0.5) * 3, vy: (rng() - 0.5) * 2, vz: 7 + rng() * 5, life: 0, max: 1.3 + rng() * 0.9, kind: 'mend' });
    }
    // 画面に映る地面の広さ（回した画面そのもの。囲む軸の四角で数えると、斜めの時に画面の外の隅の分までパーティクルを出す）。
    // 持ち上がった地面のために上下へ広げた分（viewRect）は、そこに出したパーティクルの多くが画面の外に投影されるので数えない。
    const area = 2 * view.hx * (cam.h / (cam.zoom * SQ));
    const mw = Wx.main(g), wet = mw === 'rain' || mw === 'storm' || mw === 'snow';
    // 灰と塵は、原因のある所に濃く出す（airborne.ts）。数は画面の平均の濃さに比例させ、出す所は濃さの割合で残す。
    // 灰が降るのは、灰の荒野とその風下と「灰の降り続く世界」だけ。雨や雪の日も降る。風に乗って流れる。
    // 灰はその日の風に乗る（筋が回って入れ替わらないように。冷たい風の間は、風の粒と同じく押されて流れる）。
    // その日の風が替わった後しばらくは、前の日の筋から新しい日の筋へ混ぜて移す。
    const W0 = g.world, wind = this.clouds.dayWind, prevWind = this.clouds.prevDayWind, wmix = this.clouds.dayWindMix, always = !!W0.mods.ashAlways;
    const ashOf = wmix >= 1
      ? (x: number, y: number) => ashAt_(W0, x, y, wind, always)
      : (x: number, y: number) => ashAt_(W0, x, y, prevWind, always) * (1 - wmix) + ashAt_(W0, x, y, wind, always) * wmix;
    // 画面の縦の半分（回した向きの世界の単位）。画面をマスに分けて、投影される地面の濃さを平らにならす（乱数は引かない）。
    // 高さ h のパーティクルは、投影される所より h だけ手前の地面に出す（spot）ので、ならす地面もパーティクルの高さの真ん中の分だけ手前にずらす。
    const sy = cam.h / 2 / (cam.zoom * SQ);
    const mean = (f: (x: number, y: number) => number, h: number): number => {
      let sum = 0;
      for (let i = 0; i < MEAN_COLS; i++) for (let j = 0; j < MEAN_ROWS; j++) {
        const u = ((2 * i + 1) / MEAN_COLS - 1) * view.hx, v = ((2 * j + 1) / MEAN_ROWS - 1) * sy + h / SQ;
        sum += f(view.cx + u * view.c + v * view.s, view.cy - u * view.s + v * view.c);
      }
      return sum / (MEAN_COLS * MEAN_ROWS);
    };
    // 出したい数は、なめらかに追わせる（マスでならした濃さは、カメラが動くと筋に乗ったり外れたりして揺れる。荒野に入った時も、灰が少しずつ増える）。
    // 止める時（煙だけを描く時）は追わずにすぐ 0 にする。マスでならした濃さが 0 のフレーム（細い帯がマスの間に落ちた時も）は、
    // 0 へ向けて追うだけにし、そのフレームは置き場所を引かない（当たらない点を引き続けない）。
    const ease = Math.min(1, dt * MOTE_EASE), mw0 = this.moteWant;
    const ashMean = mean(ashOf, ASH_H0 + ASH_H / 2);
    mw0.ash += (ASH_RATE * ashMean * area / (low ? 2200 : 1100) - mw0.ash) * ease;
    // 端数は乱数で丸める（薄い所でも、ときどきは出る）。
    const ashWant = ashMean > 0 ? Math.floor(mw0.ash + rng()) : 0;
    // 天気で煙の流れ方を変える（風の考えはなく、見た目だけ）。晴れはまっすぐ上り、霧は低く澱み、
    // 雨と雪は叩かれて低く薄く、嵐は横へ強く流れて千切れる。drift は横へ流れる速さ、rise は上る速さ、life は寿命、dens は濃さの倍率。
    const wx = SMOKE_WEATHER[mw];
    // 煙が寿命のうちに流れる遠さ（と広がり）。これだけ画面の外の煙も出して持つ。
    const smokeReach = 9 * wx.drift * 12 * wx.life + 15, hearthReach = 4 * wx.drift * 8 * wx.life + 10;
    // 焼けた館と狼煙の砦は、いつも煙を吐いている。煙は目印のモデルの火の所（館は塔の上、砦は狼煙台）から上る。
    for (const st of g.world.sites) {
      if (st.special !== 'manor' && st.special !== 'beacon') continue;
      const v = this.ventOf(g, st);
      // 煙は横へ流れて広がる（晴れなら寿命のうちに 65 ほど流れ、半径 11 まで広がる）。画面の少し外の煙も、流れ込んでくるように出しておく。
      if (!columnSeen(v.x, v.y, v.z + 260, v.z, smokeReach * cam.zoom)) continue;
      if (rng() < dt * (low ? 3 : 6)) this.motes.push({ x: v.x + (rng() - 0.5) * 6, y: v.y + (rng() - 0.5) * 3, z: v.z, vx: (5 + rng() * 4) * wx.drift, vy: -1 * wx.drift, vz: (9 + rng() * 6) * wx.rise, life: 0, max: (7 + rng() * 5) * wx.life, kind: 'smoke', lit: st.special === 'beacon' });
    }
    // 大火の穢れの元の前の灰は、浄められるまで燻り、細い煙を上げる（§51。「灰はいまも燻り」）。
    if (this.ashBedsWorld !== g.world) {
      this.ashBedsWorld = g.world;
      this.ashBeds = g.world.sceneItems.filter((it) => it.thing === 'ashbed').map((it) => ({ x: it.x, y: it.y, site: it.site }));
    }
    for (const a of this.ashBeds) {
      if (g.world.sites[a.site]?.purified || rng() >= dt * (low ? 1.5 : 3) || settledOver(g.world, a.x, a.y)) continue;
      if (!columnSeen(a.x, a.y, 60, 0, hearthReach * cam.zoom)) continue;
      this.motes.push({ x: a.x + (rng() - 0.5) * 24, y: a.y + (rng() - 0.5) * 14, z: 1, vx: (1.5 + rng() * 1.5) * wx.drift, vy: -0.4 * wx.drift, vz: (4 + rng() * 3) * wx.rise, life: 0, max: (4 + rng() * 2) * wx.life, kind: 'hearth' });
    }
    // 火で落ちた廃村の家の跡と目印も、浄められるまで燻る（灰と同じく、穢れが火を消させない）。
    for (const v of this.burntVents(g.world)) {
      if (g.world.sites[v.site]?.purified || g.world.props[v.prop].hidden) continue;
      if (!columnSeen(v.x, v.y, v.z + 60, v.z, hearthReach * cam.zoom)) continue;
      if (rng() < dt * (low ? 1 : 2)) this.motes.push({ x: v.x + (rng() - 0.5) * 8, y: v.y + (rng() - 0.5) * 5, z: v.z, vx: (1.5 + rng() * 1.5) * wx.drift, vy: -0.4 * wx.drift, vz: (4 + rng() * 3) * wx.rise, life: 0, max: (4 + rng() * 2) * wx.life, kind: 'hearth' });
      if (rng() < dt * 0.25) this.motes.push({ x: v.x + (rng() - 0.5) * 6, y: v.y + (rng() - 0.5) * 4, z: v.z, vx: (rng() - 0.5) * 4, vy: (rng() - 0.5) * 4, vz: 8 + rng() * 10, life: 0, max: 0.8 + rng() * 1, kind: 'ember' });
    }
    // 人の住む家の煙突から、煙が上る（§33 の 32。人影を描かない早送りの景色でも、人の暮らしが見える）。
    // これまでの早送りでは、家の灯りと同じく、その年に建っていた家すべてから（その年に落ちていた集落の家からは上らない）。
    const lived = new Set<number>();
    for (const r of g.residents) if (r.alive && r.homeId != null) lived.add(r.homeId);
    for (const b of g.buildings) {
      if (b.type !== 'house' || !isStanding(b) || b.progress < 1) continue;
      if (this.scenery ? fellBy(g, b, this.sceneryDay) : !lived.has(b.id)) continue;
      if (rng() >= dt * (low ? 2.5 : 5)) continue;
      const md = stackModel('house', b.variant, false);
      const ch = md.chimneys[0];
      if (!ch) continue;
      const c = Math.cos(b.rot), sn = Math.sin(b.rot);
      const ox = (ch.x + 0.5 - md.w / 2) * BUILDING_SCALE, oy = (ch.y + 0.5 - md.d / 2) * BUILDING_SCALE;
      const vx = b.x + c * ox - sn * oy, vy = b.y + sn * ox + c * oy, vz = ch.z * BUILDING_SCALE;
      if (!columnSeen(vx, vy, vz + 80, vz, hearthReach * cam.zoom)) continue;
      this.motes.push({ x: vx, y: vy, z: vz, vx: (2 + rng() * 2) * wx.drift, vy: -0.5 * wx.drift, vz: (6 + rng() * 4) * wx.rise, life: 0, max: (5 + rng() * 3) * wx.life, kind: 'hearth' });
    }
    // 鍛冶場の煙突からは、いつも家より太い煙が上る（鍛冶屋のいる集落だけ。遠目に家と見分ける印）。
    // 武具を打っている間は、太く濃い煙になり、炉から火の粉が跳ねる（昼でも遠目に分かる。設計書 §41）。
    for (const b of g.buildings) {
      if (b.type !== 'smithy' || !isStanding(b) || b.progress < 1) continue;
      const s = g.settlement(b.sid);
      if (!s) continue;
      // これまでの早送りでは、落ちる前の集落の炉には火があったことにする（打つ火は見せない。light.ts と同じ）。
      const sc = this.scenery ? g.lights.scenery : null;
      const forging = !sc && forgingAt(g, s);
      // 鍛冶屋がいるかは、ゲームと同じ決まりで見る。重いので、見える所に煙を出す時だけ確かめる。
      const ember = forging && rng() < dt * (low ? 5 : 10);
      const puff = rng() < dt * (forging ? (low ? 6 : 12) : (low ? 3 : 6));
      if (!ember && !puff) continue;
      const md = stackModel('smithy', b.variant, false);
      const c = Math.cos(b.rot), sn = Math.sin(b.rot);
      // 煙突はマスの角で、灯りはマスの真ん中で持っているので、灯りには半マスを足さない。
      const at = (p: { x: number; y: number; z: number }, half: number) => {
        const ox = (p.x + half - md.w / 2) * BUILDING_SCALE, oy = (p.y + half - md.d / 2) * BUILDING_SCALE;
        return { x: b.x + c * ox - sn * oy, y: b.y + sn * ox + c * oy, z: p.z * BUILDING_SCALE };
      };
      const ch = md.chimneys[0];
      const v = ch ? at(ch, 0.5) : null;
      // 天気で流れ方を変える（炉の煙と同じ）。根元が画面の外でも、上る煙は見えるので画面の上の位置で決める。
      const seen = !!v && columnSeen(v.x, v.y, v.z + 120, v.z, (hearthReach + 20) * cam.zoom);
      // 炉を使っていない時に出るのは煙だけなので、煙が見える所か（軽い）を先に見てから、鍛冶屋がいるか（重い）を確かめる。
      if (!forging && (!seen || !(sc ? !fellBy(g, b, sc.day) : hasBlacksmith(g, s)))) continue;
      const lt = md.lights[0];
      if (ember && lt) {
        const f = at(lt, 0);
        if (columnSeen(f.x, f.y, f.z + 60, f.z, 40 * cam.zoom)) this.motes.push({ x: f.x + (rng() - 0.5) * 8, y: f.y + (rng() - 0.5) * 5, z: f.z + 4, vx: (rng() - 0.5) * 10, vy: (rng() - 0.5) * 8, vz: 16 + rng() * 22, life: 0, max: 0.8 + rng() * 1.2, kind: 'ember' });
      }
      if (!puff || !v || !seen) continue;
      if (forging) this.motes.push({ x: v.x, y: v.y, z: v.z, vx: (3 + rng() * 3) * wx.drift, vy: -0.5 * wx.drift, vz: (10 + rng() * 6) * wx.rise, life: 0, max: (5 + rng() * 4) * wx.life, kind: 'forge' });
      else this.motes.push({ x: v.x, y: v.y, z: v.z, vx: (2 + rng() * 2) * wx.drift, vy: -0.5 * wx.drift, vz: (7 + rng() * 4) * wx.rise, life: 0, max: (5 + rng() * 3) * wx.life, kind: 'idle' });
    }
    // 主の骸を送る火（設計書 §51）：太い煙が上り、火の粉が跳ねる。火の強さに合わせて増え、燠になると煙だけ細く残る。
    for (const st of g.world.sites) {
      // 燃え尽きた後は、焼け跡から細い煙が上り、ときどき火の粉が爆ぜる（燻る間。smolder）。
      for (const a of g.siteState[st.id]?.scorch ?? []) {
        const k = smolder(g, a);
        if (k <= 0 || !columnSeen(a.x, a.y, 100, 0, (hearthReach + 40) * cam.zoom)) continue;
        if (rng() < dt * 3 * k) this.motes.push({ x: a.x + (rng() - 0.5) * 24, y: a.y + (rng() - 0.5) * 14, z: 3, vx: (2 + rng() * 2) * wx.drift, vy: -0.5 * wx.drift, vz: (6 + rng() * 4) * wx.rise, life: 0, max: (4 + rng() * 3) * wx.life, kind: 'idle' });
        if (rng() < dt * 2.5 * k) this.motes.push({ x: a.x + (rng() - 0.5) * 30, y: a.y + (rng() - 0.5) * 18, z: 2, vx: (rng() - 0.5) * 8, vy: (rng() - 0.5) * 6, vz: 14 + rng() * 18, life: 0, max: 0.6 + rng() * 1, kind: 'ember' });
      }
      // 煙は炎の先の高さから上らせる。
      const rm = g.siteState[st.id]?.remains, fire = pyreFire(rm);
      if (fire <= 0 || !columnSeen(rm!.x, rm!.y, 140, 0, (hearthReach + 40) * cam.zoom)) continue;
      for (let n = 0; n < 2; n++) if (rng() < dt * (low ? 12 : 24) * Math.max(0.3, fire)) this.motes.push({ x: rm!.x + (rng() - 0.5) * 20, y: rm!.y + (rng() - 0.5) * 10, z: (st.special ? bossLook(st.special)?.scale ?? 1 : 1) * (PYRE_BED_Z + 16 * fire) + 6, vx: (3 + rng() * 3) * wx.drift, vy: -0.5 * wx.drift, vz: (12 + rng() * 6) * wx.rise, life: 0, max: (5 + rng() * 4) * wx.life, kind: 'forge' });
      if (rng() < dt * (low ? 8 : 16) * fire) this.motes.push({ x: rm!.x + (rng() - 0.5) * 18, y: rm!.y + (rng() - 0.5) * 8, z: 6 + rng() * 8, vx: (rng() - 0.5) * 12, vy: (rng() - 0.5) * 8, vz: 20 + rng() * 26, life: 0, max: 0.8 + rng() * 1.4, kind: 'ember' });
    }
    // 祭壇ができる手前まで穢れた場所（設計書 §41）：穢れた地面のあちこちから、灰緑の靄が湧いて低く這う。境目に近いほど多く濃い。
    // 湧く所は場所ごとに決めた 24 の点（縁寄りに多い。§15）から選ぶ。
    for (const st of g.world.sites) {
      if (sourceUp(g, st)) continue;
      const m = miasma(g, st);
      if (m < ALTAR_AT - RISE_ADD * 2) continue;
      const r = blightRadius(g, st);
      if (!columnSeen(st.x, st.y, 30, 0, (r + 60) * cam.zoom)) continue;
      const k = clamp((m - (ALTAR_AT - RISE_ADD * 2)) / (RISE_ADD * 2), 0, 1);
      let want = dt * (8 + 30 * k) * (r / 160) * (low ? 0.5 : 1);
      for (; want > 0; want--) {
        if (rng() >= Math.min(1, want)) break;
        const i = Math.floor(rng() * 24);
        const a = hash2(st.id, i) * Math.PI * 2, rr = r * (0.35 + 0.6 * Math.sqrt(hash2(st.id, i + 31)));
        const drift = hash2(st.id, 99) * Math.PI * 2; // 靄の流れる向き（場所ごと）
        this.motes.push({ x: st.x + Math.cos(a) * rr + (rng() - 0.5) * 10, y: st.y + Math.sin(a) * rr + (rng() - 0.5) * 6, z: 1, vx: Math.cos(drift) * (3 + rng() * 3), vy: Math.sin(drift) * (2 + rng() * 2), vz: 0.6 + rng() * 1.2, life: 0, max: 5 + rng() * 4, kind: 'miasma', k });
      }
    }
    // 濃い野（設計書 §53）：夜は地の下の死者が這い出す濃さの野に、昼はとりわけ濃く死者が残る野に、同じ靄が低く這う。
    // 「ここは歩くと危ない」を地面で分からせる。湧く所は見えている所から乱数で拾い、濃いほど多く湧く。
    // 死者の出る濃さより薄い野にも、薄い靄が疎らに這い始め、穢れた場所に近づくにつれ濃くなる（§60 の手前の野）。
    {
      const at = (g.night ? WILD_NIGHT : WILD_DAY) * WILD_FAINT;
      let want = dt * 40 * (((view.x1 - view.x0) * (view.y1 - view.y0)) / 600000) * (low ? 0.5 : 1);
      for (; want > 0; want--) {
        if (rng() >= Math.min(1, want)) break;
        const x = view.x0 + rng() * (view.x1 - view.x0), y = view.y0 + rng() * (view.y1 - view.y0);
        const w = wildSeen(g, x, y), full = at / WILD_FAINT;
        // 死者の出る濃さまでは薄く疎らに FAINT_SHARE まで増え、そこから先は続けて、濃さに合わせて 1 まで増える（境で急に濃くしない）。
        const k = w < full ? ((w - at) / (full - at)) * FAINT_SHARE : FAINT_SHARE + ((w - full) / (1 - full)) * (1 - FAINT_SHARE);
        if (k <= 0 || rng() > k || g.world.groundAt(x, y) === G_WATER) continue;
        const drift = hash2(Math.floor(x / 512), Math.floor(y / 512)) * Math.PI * 2; // 靄の流れる向き（野の一区切りごと）
        this.motes.push({ x, y, z: 1, vx: Math.cos(drift) * (3 + rng() * 3), vy: Math.sin(drift) * (2 + rng() * 2), vz: 0.4 + rng() * 0.8, life: 0, max: 6 + rng() * 5, kind: 'miasma', k, wild: true });
      }
    }
    // 冷たい風（設計書 §41）：吹いている間、霜の粒と枯れ葉が風の向きへ低く速く飛ぶ。強さは吹き始めと終わりが弱い。
    const gust = g.fx.find((f) => f.kind === 'wind');
    const gs = gust ? Math.pow(Math.max(0, Math.sin((Math.PI * gust.t) / gust.life)), 0.8) : 0;
    const gdir = gust?.angle ?? 0, gcx = Math.cos(gdir), gcy = Math.sin(gdir);
    if (gs > 0 && gust) {
      // パーティクルは画面の風上の縁の外から吹き込み、風ごとに決めた七本の筋（吹き寄せる帯）に沿って画面を横切る（一様には散らさない。§15）。
      const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2;
      const reach = Math.max(view.x1 - view.x0, view.y1 - view.y0) * 0.6;
      // 筋の長さと幅は囲む軸の四角（reach）で決めるので、数もその広さで決める（画面の広さで決めると、斜めの時に筋が薄まる）。
      let want = dt * 120 * gs * (((view.x1 - view.x0) * (view.y1 - view.y0)) / 600000) * (low ? 0.5 : 1);
      for (; want > 0; want--) {
        if (rng() >= Math.min(1, want)) break;
        const lane = Math.floor(rng() * 7);
        const off = (hash2(Math.round(gust.x), lane) - 0.5) * reach * 1.4 + (rng() - 0.5) * 36;
        const back = reach * 0.8 + (rng() - 0.5) * 40;
        const sp = 150 + rng() * 90, leaf = rng() < 0.15;
        this.motes.push({ x: cx - gcx * back - gcy * off, y: cy - gcy * back + gcx * off, z: 2 + rng() * 16, vx: gcx * sp, vy: gcy * sp, vz: 0, life: 0, max: ((reach * 2) / sp) * (0.8 + rng() * 0.3), kind: 'gust', k: leaf ? 1 : 0 });
      }
    }
    const dustOf = (x: number, y: number) => dustAt_(W0, x, y);
    // 雪の積もった日は、乾いた土が見えないので塵は舞わない。
    const dry = dk < 0.3 && !wet && snowStep(g.cal, g.clock.day) === 0;
    // 雨・夜・雪で止める時はすぐ 0 にする（数秒出し続けないように）。
    const dustMean = dry ? mean(dustOf, DUST_H0 + DUST_H / 2) : 0;
    mw0.dust = !dry ? 0 : mw0.dust + (DUST_RATE * dustMean * area / (low ? 6000 : 3000) - mw0.dust) * ease;
    const dustWant = dustMean > 0 ? Math.floor(mw0.dust + rng()) : 0;
    let ash = 0, dust = 0;
    for (const m of this.motes) { if (m.kind === 'ash') ash++; else if (m.kind === 'dust') dust++; }
    // 回した画面の範囲（持ち上がった地面の分も含む）から乱数で点を選び、世界へ戻す（camera.ts の flatWorld と同じ戻し方）。
    // 高さ h のパーティクルは h だけ画面の上に投影されるので、その分だけ手前（画面の下）に置く。地面の高さで投影される所がずれるので、
    // 投影される所が画面の外になった点は選び直す（数は画面の広さで決めたので、画面の外に出すと見えるパーティクルが薄まる）。
    let px = 0, py = 0;
    // 引いた点は、投影される所が画面に入り、その所の濃さ（0..1）の割合で当たった時だけ使う。外れた点は出さずに次を引く
    // （当たる割合は画面の平均の濃さに比例するので、数をその濃さで決めたのと釣り合う）。引く数はフレームごとに限る。
    let tries = 0;
    const spot = (h: number, f: (x: number, y: number) => number): boolean => {
      const u = (rng() * 2 - 1) * view.hx, v = view.ry0 + rng() * (view.ry1 - view.ry0) + h / SQ;
      px = view.cx + u * view.c + v * view.s; py = view.cy - u * view.s + v * view.c;
      const q = cam.toScreen(px, py, h);
      return q.y > 0 && q.y < H && rng() < f(px, py);
    };
    const awx = Math.cos(wind), awy = Math.sin(wind), pwx = Math.cos(prevWind), pwy = Math.sin(prevWind);
    // 引く数は、足りない数を当たる割合（画面の平均の濃さ）で割った分まで（薄い所で、当たらない点を引き続けない）。
    // 投影される所が画面に入る割合（持ち上がった地面のために広げた範囲から引くので、その分は外れる）も掛ける。
    const seenShare = Math.min(1, (2 * sy) / Math.max(1e-6, view.ry1 - view.ry0));
    tries = Math.min(SPOT_TRIES, Math.ceil((ashWant - ash) / Math.max(ashMean * seenShare, 0.01)));
    for (; ash < ashWant && tries > 0; tries--) {
      const h = ASH_H0 + rng() * ASH_H;
      if (!spot(h, ashOf)) continue;
      ash++;
      // 風下へ流れ、少しだけ横へ揺れる。風が替わって移る間は、その所でどちらの日の筋が濃いかで乗る風を選ぶ
      // （前の日の筋の灰は前の日の風に乗り、筋に沿って流れる）。
      let nw = true;
      if (wmix < 1) {
        const a0 = ashAt_(W0, px, py, prevWind, always) * (1 - wmix), a1 = ashAt_(W0, px, py, wind, always) * wmix;
        nw = rng() * (a0 + a1) < a1;
      }
      const sp = 4 + rng() * 4, side = (rng() - 0.5) * 2;
      const fx = nw ? awx : pwx, fy = nw ? awy : pwy;
      this.motes.push({ x: px, y: py, z: h, vx: fx * sp - fy * side, vy: fy * sp + fx * side, vz: -(5 + rng() * 6), life: rng() * 4, max: 14 + rng() * 10, kind: 'ash' });
    }
    tries = Math.min(SPOT_TRIES, Math.ceil((dustWant - dust) / Math.max(dustMean * seenShare, 0.01)));
    for (; dust < dustWant && tries > 0; tries--) { const h = DUST_H0 + rng() * DUST_H; if (!spot(h, dustOf)) continue; dust++; this.motes.push({ x: px, y: py, z: h, vx: (rng() - 0.5) * 3, vy: (rng() - 0.5) * 3, vz: (rng() - 0.5) * 2, life: rng() * 5, max: 6 + rng() * 6, kind: 'dust' }); }
  }

  private stepMotes(g: Game, time: number, dt: number, paint = true): void {
    const frozen = import.meta.env?.DEV && this.control && paint;
    if (!frozen) this.spawnMotes(g, dt);
    const cam = this.cam, dk = this.frameDk, low = this.fx !== 'high';
    const W = this.canvas.width, H = this.canvas.height;
    const wx = SMOKE_WEATHER[Wx.main(g)];
    const smokeReach = 9 * wx.drift * 12 * wx.life + 15, hearthReach = 4 * wx.drift * 8 * wx.life + 10;
    const gust = g.fx.find((f) => f.kind === 'wind');
    const gs = gust ? Math.pow(Math.max(0, Math.sin((Math.PI * gust.t) / gust.life)), 0.8) : 0;
    const gdir = gust?.angle ?? 0, gcx = Math.cos(gdir), gcy = Math.sin(gdir);
    const z = cam.zoom, esc = this.layerW / this.canvas.width, ctx = this.ctx, e = this.post.emission;
    // 煙はグリッドに足し込んでから、点の粗さで描く（smoke.ts）。マスは建物の積み木の半分ほど。
    const origin = cam.toScreen(0, 0);
    if (paint) this.smoke.begin(Math.max(2, Math.round(z * 1.25)), origin.x, origin.y, W, H);
    // 夜は灯りの計算（光の地図）でも暗くなるので、ここでは少しだけ沈める（沈めすぎると夜の煙が消える）。
    const hearthK = 1 - dk * 0.2, hearthA = 1 - dk * 0.15, smokeK = 1 - dk * 0.15;
    const pad = 60 * z;
    let n = 0;
    // シーンに灰の色を入れたままか（灰のほかのパーティクルが色を変えたら入れ直す）。
    let ashStyle = false;
    for (const m of this.motes) {
      if (m.g === undefined) m.g = m.kind === 'gust' || m.kind === 'dust' || m.kind === 'ash' || m.kind === 'miasma' || m.kind === 'build' ? NaN : cam.groundAt(m.x, m.y);
      m.life += dt;
      m.x += m.vx * dt + (m.kind === 'ember' ? Math.sin(time * 3 + m.max * 9) * 6 * dt : Math.sin(time * 0.7 + m.max) * 3 * dt);
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      // 土煙はすぐ勢いを失って、その場に漂う。
      if (m.kind === 'build') { const d = Math.exp(-2.2 * dt); m.vx *= d; m.vy *= d; m.vz *= d; }
      // 鐘の音に跳ねた土の粒は、跳ねて落ちる。
      if (m.kind === 'grit') { m.vz -= 260 * dt; m.vx *= Math.exp(-3 * dt); m.vy *= Math.exp(-3 * dt); }
      // 疫病の塊から滴る黒い水は、まっすぐ落ちる。
      if (m.kind === 'drip') m.vz -= 320 * dt;
      // 冷たい風が吹いている間は、煙・靄・火の粉が風の向きへ押されてなびく（高い所ほど強く）。
      if (gs > 0 && m.kind !== 'gust' && m.kind !== 'mend') {
        const push = 55 * gs * dt * (1 + m.z / 70);
        m.x += gcx * push; m.y += gcy * push;
      }
      // 風に飛ぶパーティクルは、上下に波打つ。
      if (m.kind === 'gust') m.z += Math.sin(time * 9 + m.max * 40) * 8 * dt;
      if (m.life > m.max || m.z < 0) continue;
      const s = cam.toScreen(m.x, m.y, m.g === m.g ? m.z + m.g! - cam.groundAt(m.x, m.y) : m.z); // g が NaN なら、その場の地面から測る
      if (m.kind === 'smoke' || m.kind === 'hearth' || m.kind === 'idle' || m.kind === 'ember' || m.kind === 'forge' || m.kind === 'miasma') {
        // 煙と火の粉は画面の上の位置で消す（地面の位置で消すと、根元が外にある高い煙や火の粉が出たそばから消える）。
        // 煙は横へ流れる遠さだけ画面の外まで持つ。上る物なので、画面の下にあっても寿命のうちに上ってこられるなら持つ。
        // 鍛冶場の煙は、出す時に見た遠さ（hearthReach + 20）まで持つ（出たそばから消さない）。
        const pd = m.kind === 'smoke' ? Math.max(pad, (smokeReach + 5) * z) : m.kind === 'hearth' ? Math.max(pad, (hearthReach + 5) * z) : m.kind === 'idle' || m.kind === 'forge' ? Math.max(pad, (hearthReach + 20) * z) : pad;
        const below = m.kind === 'ember' ? 0 : Math.max(0, m.vz) * (m.max - m.life) * z;
        if (!frozen && (s.x < -pd || s.x > W + pd || s.y < -pd || s.y - below > H + pd)) continue;
      } else if (!frozen && m.kind !== 'gust' && (s.x < -pad || s.x > W + pad || s.y < -pad || s.y > H + pad)) continue; // 宙のパーティクルは投影される所で消す。風のパーティクルは画面の外から吹き込むので、寿命で消す
      this.motes[n++] = m;
      if (!paint) continue;
      const fade = Math.min(1, m.life / 0.6, (m.max - m.life) / 1.2);
      if (m.kind === 'ember') {
        // 芯の点と、そのまわりの淡い光の輪。瞬きと消えかけはアルファで表す。
        // 火の粉は寿命が短いので、ほかのパーティクルの消え方（0.6 秒で現れ 1.2 秒で消える）では明るくなる前に消えてしまう。すぐ灯り、後半で消えていく。
        const ef = Math.min(1, m.life / 0.12, (m.max - m.life) / (m.max * 0.6));
        const a = ef * (0.7 + 0.3 * Math.sin(time * 20 + m.max * 30));
        const gch = 150 + Math.round(70 * (1 - m.life / m.max));
        const ex = s.x * esc, ey = s.y * esc, hr = z * esc * 2.2;
        // 光の輪は火の粉ごとに毎フレーム作るので、画面エフェクトが低の時は描かない（芯の点だけ）。
        if (!low) e.halo(ex, ey, hr, [255, gch - 30, 50], 0.35 * a, [255, 120, 40]);
        e.rect(ex - z * esc * 0.5, ey - z * esc * 0.5, z * esc, z * esc, [255, gch, 70], a);
      } else if (m.kind === 'mend') {
        // 手当ての金の粒：火の粉と同じく光る物のレイヤーへアルファ付きで描く（ポストプロセスで足される）。火の粉より穏やかに灯り、ゆっくり消える。
        const ef = Math.min(1, m.life / 0.35, (m.max - m.life) / (m.max * 0.5));
        const a = ef * (0.75 + 0.25 * Math.sin(time * 6 + m.max * 20));
        const ex = s.x * esc, ey = s.y * esc, hr = z * esc * 2.4;
        if (!low) e.halo(ex, ey, hr, [255, 214, 130], 0.3 * a, [255, 200, 110]);
        e.rect(ex - z * esc * 0.5, ey - z * esc * 0.5, z * esc, z * esc, [255, 226, 150], a);
      } else if (m.kind === 'hearth') {
        // 炉の煙：館の煙より細く、淡い。上るほど広がって薄れる。
        const t = m.life / m.max, k = hearthK * (1 + t * 0.12);
        this.smoke.splat(s.x, s.y, (1.8 + t * 5.5) * z, 1.1 * fade * hearthA * wx.dens * (1 - t * 0.7), 168 * k, 164 * k, 156 * k);
      } else if (m.kind === 'idle') {
        // 鍛冶屋のいる鍛冶場の、ふだんの煙：家の煙より太く明るく（暗い石壁の前でも見える）、炉を使う時の煙より細く薄い。
        const t = m.life / m.max, k = hearthK * (1 + t * 0.1);
        this.smoke.splat(s.x, s.y, (2.2 + t * 7) * z, 1.25 * fade * hearthA * wx.dens * (1 - t * 0.6), 176 * k, 172 * k, 164 * k);
      } else if (m.kind === 'miasma') {
        // 穢れの靄：地を這う、くすんだ灰緑（黒い穢れの地面の上でも見える）。広がって薄れる。
        // 横に平たく：小さな粒を左右に二つ並べて足す（重なって、つながった帯になる）。
        const t = m.life / m.max, kk = m.k ?? 0, c = smokeK * (0.9 + t * 0.15) * (m.wild ? 1 + dk * 0.6 : 1);
        const rad = (m.wild ? 7 + t * 14 : 2.5 + t * 6) * z, d = (m.wild ? 0.08 + 0.14 * kk : 0.22 + 0.28 * kk) * fade * (1 - t * 0.6);
        this.smoke.splat(s.x - rad * 0.7, s.y, rad, d, 112 * c, 122 * c, 98 * c);
        this.smoke.splat(s.x + rad * 0.7, s.y, rad, d, 112 * c, 122 * c, 98 * c);
      } else if (m.kind === 'forge') {
        // 鍛冶場の煙：炉で焚く炭の、炉の煙より太く濃い灰色（暗い屋根や夜の空でも見える。§41）。夜は根元を炉の火が照らす。
        const t = m.life / m.max, k = smokeK * (0.9 + t * 0.2);
        const glow = dk > 0.05 && t < 0.25 ? (1 - t / 0.25) * dk * 0.6 : 0;
        this.smoke.splat(s.x, s.y, (2.5 + t * 9) * z, 1.3 * fade * wx.dens * (1 - t * 0.5), 150 * k, 146 * k, 140 * k, glow);
      } else if (m.kind === 'smoke') {
        // 焼け跡の煙：焼けた黒い地面の上でも見えるよう、地面より明るい灰色。根元は煤けて暗い。狼煙の煙は、夜は下から火に照らされる（館の塔の上には火がない）。
        const t = m.life / m.max, k = smokeK * (0.78 + t * 0.32);
        const glow = m.lit && dk > 0.05 && t < 0.3 ? (1 - t / 0.3) * dk : 0;
        this.smoke.splat(s.x, s.y, (2 + t * 9) * z, 1.0 * fade * wx.dens * (1 - t * 0.5), 156 * k, 150 * k, 142 * k, glow);
      } else if (m.kind === 'build') {
        // 建ち上がった・崩れた時の土煙：すぐ立ち、地を這って広がりながら薄れる。崩れた時は暗い（k が大きい）。
        // 薄いパーティクルを重ねて靄にする。パーティクルごとに大きさを変える（同じ大きさの玉が並ばないように）。色は乾いた土の灰茶。
        // 崩れた時は、砕けた壁の埃で灰色がかり、少し濃く大きく（暗くすると崩れた建物の黒さに紛れて見えない）。
        const t = m.life / m.max, ef = Math.min(1, m.life / 0.25, (m.max - m.life) / (m.max * 0.7));
        const fall = m.k ?? 0, c = smokeK, size = (0.6 + ((m.max * 7.3) % 1) * 0.8) * (1 + fall * 0.3);
        this.smoke.splat(s.x, s.y, (3 + t * 9) * size * z, (0.75 + fall * 0.2) * ef * (1 - t * 0.6), (158 - fall * 12) * c, (148 - fall * 6) * c, (128 + fall * 4) * c);
      } else if (m.kind === 'gust') {
        // 霜の粒は青白い一ピクセル、枯れ葉はくすんだ茶の二ピクセルで、くるくる回る（横長と縦長を入れ替える）。
        const a = Math.min(1, m.life / 0.15, (m.max - m.life) / 0.3);
        ashStyle = false;
        if (m.k) {
          const flip = Math.sin(time * 14 + m.max * 30) > 0;
          ctx.fillStyle = `rgba(176,146,92,${a})`;
          ctx.fillRect(Math.round(s.x), Math.round(s.y), (flip ? 2 : 1) * z, (flip ? 1 : 2) * z);
        } else {
          // 霜の粒：明るい頭と、来た向きに一ピクセルぶんの淡い尾（速さを見せる）。夕暮れの暗さでも沈まないよう明るめ。
          const [ux, uy] = this.screenDir(m.x, m.y, m.z, gdir);
          ctx.fillStyle = `rgba(200,214,230,${0.55 * a})`;
          ctx.fillRect(Math.round(s.x - ux * z), Math.round(s.y - uy * z), z, z);
          ctx.fillStyle = `rgba(244,250,255,${a})`;
          ctx.fillRect(Math.round(s.x), Math.round(s.y), z, z);
        }
      } else if (m.kind === 'drip') {
        // 黒い水の滴：縦に二ピクセルの、濁った緑の照りのある黒。ゲームのピクセルの格子に揃える。
        ashStyle = false;
        const ix = Math.round(s.x / z) * z, iy = Math.round(s.y / z) * z;
        ctx.fillStyle = 'rgba(24,26,20,0.95)';
        ctx.fillRect(ix, iy - z, z, 2 * z);
        ctx.fillStyle = 'rgba(96,116,70,0.9)';
        ctx.fillRect(ix, iy - z, z, z);
      } else if (m.kind === 'wisp') {
        // 起き上がる前の亡骸から漂う燐光：病んだ黄緑の一ピクセルが、ゆっくり瞬きながら上って消える（光る物のレイヤーへ）。
        const ef = Math.min(1, m.life / 0.5, (m.max - m.life) / (m.max * 0.5));
        const a = ef * (0.6 + 0.4 * Math.sin(time * 5 + m.max * 17));
        const ex = Math.round(s.x / z) * z * esc, ey = Math.round(s.y / z) * z * esc;
        if (!low) e.halo(ex + z * esc * 0.5, ey + z * esc * 0.5, z * esc * 2.6, [170, 210, 110], 0.25 * a, [140, 190, 90]);
        e.rect(ex, ey, z * esc, z * esc, [190, 226, 130], a);
      } else if (m.kind === 'grit') {
        // 土の粒：ゲームのピクセル一つの四角を、格子に揃えて置く。
        ashStyle = false;
        // k が 1 の粒は、舞い上がった乾いた土の明るい色（暗い地面の上で、跳ねた広がりが読めるように）。
        ctx.fillStyle = m.k ? `rgba(196,178,146,${0.95 * Math.min(1, (m.max - m.life) / 0.2)})` : `rgba(122,104,80,${0.9 * Math.min(1, (m.max - m.life) / 0.2)})`;
        ctx.fillRect(Math.round(s.x / z) * z, Math.round(s.y / z) * z, z, z);
      } else if (m.kind === 'ash') {
        // 灰は多いので、パーティクルごとに色の文字列を作らず、色は一度だけ決めてアルファで消え方を表す。
        if (!ashStyle) { ctx.fillStyle = '#c4beb6'; ashStyle = true; }
        ctx.globalAlpha = 0.55 * fade;
        ctx.fillRect(s.x, s.y, z * 0.8, z * 0.8);
        ctx.globalAlpha = 1;
      } else {
        ashStyle = false;
        ctx.fillStyle = `rgba(240,226,180,${0.35 * fade * (0.5 + 0.5 * Math.sin(time * 2 + m.max * 7))})`;
        ctx.fillRect(s.x, s.y, z * 0.6, z * 0.6);
      }
    }
    this.motes.length = n;
    if (paint) this.smoke.draw(ctx, e, esc);
  }

  private drawFps(ms: number, dt: number): void {
    this.frameMs = this.frameMs * 0.9 + ms * 0.1;
    this.fpsT += dt;
    this.fpsN++;
    if (this.fpsT >= 0.5) {
      this.fpsText = `${Math.round(this.fpsN / this.fpsT)} fps　描画 ${this.frameMs.toFixed(1)}ms　${this.fx === 'low' ? 'エフェクト：低' : 'エフェクト：高'}`;
      this.fpsT = 0;
      this.fpsN = 0;
    }
    if (!this.showFps) return;
    const ctx = this.overlay, u = this.up;
    ctx.font = this.pixelFont();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    const x = this.canvas.width - 6 * u, y = this.canvas.height - 36 * u;
    ctx.fillStyle = '#050405';
    ctx.fillText(this.fpsText, x + u, y + u);
    ctx.fillStyle = '#e0c070';
    ctx.fillText(this.fpsText, x, y);
  }

  /** ?prof の見出し（大きさとエフェクトの段階）。 */
  private profHead(): string {
    const p = this.prof!;
    return `内訳 ${p.mode === 'sync' ? '（区切りごとに待つ）' : '（待たない）'}　${this.canvas.width}×${this.canvas.height}　エフェクト：${this.fx === 'low' ? '低' : '高'}`;
  }

  /** コピーできる形式の内訳（開発時の window.__av.prof()）。 */
  profText(): string {
    return this.prof ? this.prof.text(this.profHead()) : '?prof を付けて開くと測る';
  }

  /** 左上に、1 フレームの内訳を重い順に出す（?prof の時だけ）。 */
  private drawProf(): void {
    const p = this.prof;
    if (!p) return;
    const ctx = this.overlay, u = this.dpr;
    const lines = p.text(this.profHead()).split('\n');
    // 上のバー（暦と蓄え）の下に出す。
    const lh = 14 * u, w = 340 * u, top = 40 * u;
    ctx.font = `${11 * u}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(5,4,5,0.78)';
    ctx.fillRect(4 * u, top, w, (lines.length + 0.6) * lh);
    const max = p.rows[0]?.[1] ?? 1;
    lines.forEach((l, i) => {
      const y = top + 4 * u + i * lh;
      const row = i >= 2 ? p.rows[i - 2] : null;
      if (row) {
        ctx.fillStyle = 'rgba(224,192,112,0.25)';
        ctx.fillRect(8 * u, y, (w - 8 * u) * (row[1] / max), lh - 2 * u);
      }
      ctx.fillStyle = i < 2 ? '#e0c070' : '#e8e2d4';
      ctx.fillText(l, 10 * u, y);
    });
  }

  /**
   * 倒れ伏した主人公の画面（§45）：縁から闇が狭まり、血が流れるほど狭く暗くなる。鼓動に合わせてわずかに脈打つ。
   * 文字のレイヤーに描くので、名札・吹き出し（呼ぶ声・駆けつける住民の声）は闇の上に残る。
   */
  private drawFading(g: Game): void {
    const w = this.canvas.width, h = this.canvas.height, d = g.body.down!;
    const left = clamp(d.t / DOWN.heroBleed, 0, 1);
    const beat = 0.75 + (1 - left) * 0.9;
    const pulse = Math.pow(Math.max(0, Math.cos(((d.since % beat) / beat) * Math.PI * 2)), 6) * 0.06;
    const r0 = Math.min(w, h) * (0.12 + 0.3 * left + pulse), r1 = Math.hypot(w, h) * (0.32 + 0.25 * left);
    this.post.fade(r0, r1, 0.55 + 0.3 * (1 - left), 0.85 + 0.12 * (1 - left));
  }

  // ---- 地面に描くもの（血の跡・飛び道具の落ちる所の目印など） ----

  /** 橋（設計書 §48。並べ方と描く順は render/bridges.ts）。橋脚は水の高さなので、ここで地面のすぐ後に描く。 */
  private drawBridges(g: Game, view: { x0: number; y0: number; x1: number; y1: number }): void {
    const cam = this.cam, shown: LiftBridge[] = [], pieces: BridgePiece[][] = [];
    const seen = (b: { x: number; y: number; half: number }) => {
      const r = b.half + 40;
      return !(b.x + r < view.x0 || b.x - r > view.x1 || b.y + r < view.y0 || b.y - r > view.y1);
    };
    for (const b of g.world.bridges) {
      if (!seen(b)) continue;
      shown.push(b);
      pieces.push(bridgePieces(b));
    }
    // 崩れた大橋：落ちた所は、渡れるようになるまで持ち上げない。
    const bb = g.world.brokenBridge;
    if (bb && seen(bb)) {
      const br = brokenBridgeOf(bb), open = g.world.brokenBridgeOpen;
      shown.push(open ? br.as : br.asShut);
      pieces.push(open ? br.open : br.shut);
    }
    for (const ps of pieces) for (const p of ps) if (p.part === 'pier') this.drawModel('bridge', p.variant, p.x, p.y, cam.angle + p.ang, 0, 1, 1, BRIDGE_SCALE);
    this.bridgesShown = shown;
    this.bridgePiecesShown = pieces;
  }

  /** 桁・たもと・欄干を、ほかの物と一緒に並べる。桁とたもとは奥の縁、欄干は自分の位置をキーにする。 */
  private collectBridges(list: Drawable[]): void {
    const cam = this.cam;
    for (const ps of this.bridgePiecesShown) {
      for (const p of ps) {
        if (p.part === 'pier') continue;
        let key = cam.flatY(p.x, p.y);
        if (p.part !== 'rail') {
          const ax = Math.cos(p.ang), ay = Math.sin(p.ang);
          for (const [l, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) key = Math.min(key, cam.flatY(p.x + ax * p.hl * l - ay * p.hw * w, p.y + ay * p.hl * l + ax * p.hw * w));
        }
        const a = cam.angle + p.ang;
        list.push({
          key,
          draw: () => this.drawModel('bridge', p.variant, p.x, p.y, a, 0, 1, 1, BRIDGE_SCALE),
          shadow: p.part === 'rail' ? undefined : () => this.castShadow('bridge', p.variant, p.x, p.y, a, 0, 1, BRIDGE_SCALE),
        });
      }
    }
  }

  /**
   * 雪が溶けて地面の見える暖かい所（§50）：人の住む家と鍛冶場のまわり、篝火のそば。と、雪の残る建物の陰。
   * 建物の数・建っている数・住む家・日が変わった時だけ数え直す（地面は暖かい所か陰が変わると焼き直すので、同じ値なら同じ並びを返す）。
   */
  private warmSpots(g: Game, step: number): void {
    // 日・段・建物の数・早送りの日が変わった時はすぐに、ほかの変わり目（住む家・鍛冶屋・篝火の火・建物の姿）は WARM_EVERY フレームごとに見る。
    // 全員と全建物を見るので、毎フレームは見ない（家に人が住んで地面が溶けるのが少し遅れても目立たない）。
    const quick = `${g.clock.day}:${step}:${g.buildings.length}:${this.scenery ? this.sceneryDay : -1}`;
    if (quick === this.warmQuick && ++this.warmTick < WARM_EVERY) return;
    this.warmQuick = quick;
    this.warmTick = 0;
    let lived = 0, standing = 0;
    // 住む家と建っている建物の組を、並びによらない混ぜた和で見る（素の和では、違う組が同じ値になる）。
    for (const r of g.residents) if (r.alive && r.homeId != null) lived = (lived + Math.imul(r.homeId + 1, 0x9e3779b1)) | 0;
    for (const b of g.buildings) if (isStanding(b)) standing = (standing + Math.imul(b.id + 1 + shadeVariant(b) * 0x10000, 0x85ebca6b)) | 0;
    // 火の落ちた鍛冶場は暖かくない（炉の姿と同じ決まり。buildingLook）。
    const sc = this.scenery ? g.lights.scenery : null;
    const forges = new Set<number>();
    for (const b of g.buildings) {
      if (b.type !== 'smithy' || !isStanding(b)) continue;
      const st = g.settlement(b.sid);
      if (sc ? !fellBy(g, b, sc.day) : !!st && (forgingAt(g, st) || hasBlacksmith(g, st))) forges.add(b.id);
    }
    // 火の入っていない篝火も暖かくない（薪の足りない夜）。
    let unlit = 0;
    for (const b of g.buildings) if (b.type === 'brazier' && b.unlit) unlit = (unlit + Math.imul(b.id + 1, 0xc2b2ae35)) | 0;
    const key = `${quick}:${standing}:${lived}:${unlit}:${[...forges].join(',')}`;
    if (key === this.warmKey) return;
    this.warmKey = key;
    const homes = new Set<number>();
    for (const r of g.residents) if (r.alive && r.homeId != null) homes.add(r.homeId);
    const out: Warm[] = [];
    for (const b of g.buildings) {
      if (!isStanding(b) || b.progress < 1) continue;
      const half = Math.max(b.w, b.d) / 2;
      if (b.type === 'house') {
        if (this.scenery ? fellBy(g, b, this.sceneryDay) : !homes.has(b.id)) continue;
        out.push({ x: b.x, y: b.y, r: half + 10 });
      } else if (b.type === 'smithy' && forges.has(b.id)) out.push({ x: b.x, y: b.y, r: half + 20 });
      else if (b.type === 'brazier' && !b.unlit && !(this.scenery && fellBy(g, b, this.sceneryDay))) out.push({ x: b.x, y: b.y, r: 16 });
    }
    this.warmList = out;
    const [dx, dy] = shadeReach();
    const shade: Shade[] = [];
    for (const b of g.buildings) if (castsShade(b)) shade.push({ x: b.x, y: b.y, m: shadeMask(...shadeArgs(b, dx, dy)) });
    this.shadeList = shade;
  }

  /**
   * 冬でない間、カメラが止まっているフレームに、建物の陰の形を一つずつ作っておく（回している間は画像を焼くので重ねない）。
   * 作っていないと、冬に入った最初のフレームにすべての建物の形を一度に作り、画面が止まる。陰の形は雪の深さによらない。
   * みな作ってある間は、建つ・姿が変わるのを WARM_EVERY フレームごとに見る。
   */
  private prepareShade(g: Game): void {
    if (this.shadeTick > 0 && ++this.shadeTick < WARM_EVERY) return;
    const [dx, dy] = shadeReach();
    for (const b of g.buildings) {
      if (!castsShade(b)) continue;
      const args = shadeArgs(b, dx, dy);
      if (hasShadeMask(...args)) continue;
      shadeMask(...args);
      this.shadeTick = 0;
      return;
    }
    this.shadeTick = 1;
  }

  /** 雪の上の足跡（§50）：歩いている者の足元に残し、すぐに薄れる。雪のない日は何もしない。 */
  private drawPrints(g: Game): void {
    // 時の流れる間（人を描かない）は足跡も残さない。
    // 雪の段の替わり目は、地面に見えている雪の段で見る（まだ前の段のテクスチャの間に、新しい段の雪の所へ跡を残さない）。
    const step = this.ground ? this.ground.snowShown : this.snowNow;
    if (!(import.meta.env?.DEV && this.control)) this.updatePrints(g, step);
    if (step && !g.flowing?.between) this.prints.draw(this.ctx, this.cam, this.printClock, this.cam.viewRect(40));
  }

  private updatePrints(g: Game, step: number): void {
    if (!step || g.flowing?.between) { this.prints.skip(); return; }
    const w = g.world, level = step / SNOW_STEPS, warm = this.warmList, shade = this.shadeList, seed = w.seed;
    // 地面を焼く時と同じ決まりで、ドット (x, y) の雪の厚さを見る（穢れた土にはない。焦げ跡は草が戻るにつれて雪がかぶる）。
    const snowAt = (fx: number, fy: number) => {
      const x = Math.floor(fx), y = Math.floor(fy), gr = bakedGroundAt(w, x, y);
      let d = snowDepth(gr, level, driftAt(x, y, seed), warmthAt(warm, x, y), shadeAt(shade, x, y));
      if (d <= 0) return 0;
      let melt = 0;
      for (const sc of w.scorches) {
        const reach = sc.r * SCORCH_REACH;
        if (Math.abs(x - sc.x) > reach || Math.abs(y - sc.y) > reach) continue;
        if (Math.hypot(x - sc.x, y - sc.y) < scorchEdge(x, y, sc, seed)) melt = Math.max(melt, scorchMelt(sc));
      }
      d *= 1 - melt;
      // 薄い所は、焼く時と同じ乱数でドットごとに雪か地面かが分かれ、房と小石が顔を出す。地面のドットには残さない。
      if (d <= 0 || (d < 1 && seedHash(x, y, seed + SNOW_DOT_SEED) >= d * 1.25) || pokesThrough(seed, gr, x, y, d) || nearSoil(w, x, y)) return 0;
      return d;
    };
    const view = this.cam.viewRect(40);
    // 足跡は描くだけでなく残るので、回せば見えてくる隅の者も歩かせておく（囲む軸の四角で選ぶ）。
    const near = (x: number, y: number) => x > view.x0 && x < view.x1 && y > view.y0 && y < view.y1;
    const walkers: Walker[] = [];
    const k = g.body;
    if (k.inside == null && !k.dead && !heroAloft(g) && near(k.x, k.y)) walkers.push({ key: k, x: k.x, y: k.y, feet: 'boot' });
    for (const r of g.residents) if (r.alive && r.inside == null && r.id !== g.heroRid && r.job !== 'knight' && !poseOf(g, r) && near(r.x, r.y)) walkers.push({ key: r, x: r.x, y: r.y, feet: 'boot' });
    for (const n of g.npcs) if (!n.gone && !n.dead && n.inside == null && near(n.x, n.y)) walkers.push({ key: n, x: n.x, y: n.y, feet: 'boot' });
    for (const u of g.undead) if (u.deadT <= 0 && !u.hang && !u.lurk && !NO_FEET.has(u.kind) && !(u.fly && u.fly > 0) && near(u.x, u.y)) walkers.push({ key: u, x: u.x, y: u.y, feet: UNDEAD_FEET[u.kind] ?? 'boot' });
    for (const a of g.animals) if (a.state !== 'down' && near(a.x, a.y)) walkers.push({ key: a, x: a.x, y: a.y, feet: a.kind === 'rabbit' ? 'hop' : 'hoof' });
    this.prints.update(this.printClock, walkers, snowAt, this.random, this.printGameDt);
  }

  private drawGroundMarks(g: Game, time: number): void {
    const ctx = this.ctx, cam = this.cam;
    this.drawDebris(g);
    this.gatherPalls(g);
    this.drawPalls(g, time);
    // 地面に落ちた血の跡（§38）。人物より下に描く。
    for (const f of g.fx) {
      if (f.kind !== 'stain' || cam.buried(f.x, f.y) > 0.5) continue; // 手前の台に隠れた地面の跡は、台の上に描かない
      const s = cam.toScreen(f.x, f.y, 0), z = cam.zoom;
      // 地面に落ちた血の跡：打った向きの先に数滴。終わりの 1 秒で薄れる（§38）。
      const [ux, uy] = this.screenDir(f.x, f.y, 0, f.angle ?? 0);
      const base = Math.atan2(uy, ux), k = Math.min(1, (f.life - f.t) / 1.0);
      // 濃い赤と黒ずんだ赤の滴。とどめの一撃（big）は、倒れた所に広い溜まりと、遠くまで飛んだ滴（§44）。
      const n = f.big ? 10 : 6, reach = f.big ? 1.6 : 1;
      if (f.big) {
        // 溜まりは楕円でなく、ピクセルのマスで、打った向きへ寄った幾つかの房の形に塗る（なめらかな楕円はドット絵から浮く）。
        ctx.fillStyle = `rgba(70,14,12,${0.75 * k})`;
        const px = Math.max(1, Math.round(z)), cx = s.x + ux * 3 * z, cy = s.y + uy * 2 * z;
        // 房は三つ：真ん中・打った向きの先・後ろへ少しずれた所（半径 4.5・3・2.5。縦は 0.55 倍につぶす）。
        const l1x = ux * 3, l1y = uy * 1.8, l2x = -ux * 2 + (fxHash(f, 20) - 0.5) * 4, l2y = -uy * 1.2 + (fxHash(f, 21) - 0.5) * 2;
        const inLobe = (qx: number, qy: number, lx: number, ly: number, r: number) => { const ex = (qx - lx) / r, ey = (qy - ly) / (r * 0.55); return ex * ex + ey * ey <= 1; };
        // マスの範囲は房の広がり（横に 7、縦に 4 まで）から、寄せ具合に合わせて決める（固定にすると、寄せによって房の端が切れる）。
        const nx = Math.ceil((7 * z) / px), ny = Math.ceil((4 * z) / px), step = px / z;
        for (let gy = -ny; gy <= ny; gy++) for (let gx = -nx; gx <= nx; gx++) {
          const qx = gx * step, qy = gy * step;
          if (!inLobe(qx, qy, 0, 0, 4.5) && !inLobe(qx, qy, l1x, l1y, 3) && !inLobe(qx, qy, l2x, l2y, 2.5)) continue;
          ctx.fillRect(Math.round(cx) + gx * px, Math.round(cy) + gy * px, px, px);
        }
      }
      for (let i = 0; i < n; i++) {
        const h = fxHash(f, i), a = base + (h - 0.5) * 1.2, r = (5 + fxHash(f, i + 5) * 10) * z * reach;
        ctx.fillStyle = i % 3 === 0 ? `rgba(120,24,20,${0.8 * k})` : `rgba(74,16,14,${0.8 * k})`;
        ctx.fillRect(Math.round(s.x + Math.cos(a) * r), Math.round(s.y + Math.sin(a) * r * 0.6), Math.max(1, Math.round((i % 3 === 0 ? 2 : 1.4) * z)), Math.max(1, Math.round(z)));
      }
    }
    this.drawTrails(g);
    this.drawPrints(g);
    const ha = heroAloft(g) ?? g.bowAim;
    if (ha && ha.draw > 0 && ha.tx != null && !this.photo) this.drawLanding(g);
  }

  /**
   * 膨れ屍の瘴気の靄（§28）：地面すれすれに盛り上がる、病んだ黄緑の塊の群れ。
   * 塊は一つずつ、地面に置いた点の奥行きで人物や木と並べて描く。まとめて最後に重ねると、手前に立つ人まで靄に覆われ、
   * 中に立つ人の足元も沈まないので、厚みが出ない。塊は上の縁が丸く盛り上がった形にし、上を明るく、下と地面際を暗くする。
   * 塊は広がりの中をゆっくり這い回って膨らみ縮み、ときどき筋がほどけて立ちのぼる。広がりの縁は地面の染み（drawPalls）で示す。
   */
  private collectGas(g: Game, list: Drawable[], time: number): void {
    const cam = this.cam, z = cam.zoom, dk = this.frameDk;
    const e = this.post.emission, esc = this.layerW / this.canvas.width;
    // 夜は灯りの計算でも暗くなるので、ここでは少しだけ沈める（ほかの煙と同じ）。
    const shade = 1 - dk * 0.15;
    for (const f of this.pallList) {
      if (f.kind !== 'gas') continue;
      const p = Math.min(1, f.t / f.life), R = GAS.r * gasSpread(p) * 0.8;
      // 立ちのぼってすぐが濃く、終わりに向けて薄れる。
      const k = Math.min(1, p * 8) * (1 - p * p);
      if (k <= 0) continue;
      // 画面の外の瘴気は並べない（塊の高さと筋の上る分まで含めて測る）。
      const c0 = cam.toScreen(f.x, f.y, 0), m = R * 1.3 * z;
      if (c0.x + m < 0 || c0.x - m > cam.w || c0.y - m - 40 * z > cam.h || c0.y + m < 0) continue;
      const covers = dk > 0.05 ? this.glowCovers(g, f.x, f.y, R + 60) : null;
      const puff = (wx: number, wy: number, lift: number, rad: number, d: number, seed: number) => {
        // 手前の台に丸ごと隠れた塊は描かない（台の上に描かれる）。
        if (cam.buried(wx, wy, lift) > rad * 1.3) return;
        const base = cam.flatY(wx, wy);
        list.push({ key: base, draw: () => this.drawGasPuff(wx, wy, lift, rad, d, seed, shade, time) });
        // 夜は塊そのものも淡く光らせる（灯りの計算で沈み、縁の光だけが浮いて見える）。光る物のレイヤーは前後を知らないので、
        // 手前の建物・木・台に隠れた塊は光らせない（壁を透けて光って見える）。
        if (covers) {
          const s = cam.toScreen(wx, wy, lift + rad * 0.3);
          if (cam.buried(wx, wy, lift + rad * 0.3) > 0 || coveredBy(covers, s.x, s.y, base)) return;
          e.halo(s.x * esc, s.y * esc, rad * z * esc, [150, 196, 90], 0.16 * d * dk, [0, 0, 0], 0.06 * d * dk);
        }
      };
      for (let i = 0; i < 12; i++) {
        const ha = fxHash(f, 140 + i), hr = fxHash(f, 160 + i), hs = fxHash(f, 180 + i);
        // 塊ごとに違う速さで、広がりの中を回るように這う。
        const a = ha * Math.PI * 2 + time * (0.15 + hs * 0.2) * (i % 2 ? 1 : -1);
        const r = 0.15 + Math.sqrt(hr) * 0.65;
        const breathe = 1 + Math.sin(time * (0.8 + hs) + i * 1.7) * 0.15;
        // 真ん中の塊ほど大きく濃い（縁へ向かって低く薄くなる）。
        puff(f.x + Math.cos(a) * R * r, f.y + Math.sin(a) * R * r, 0, R * (0.4 - r * 0.15 + hs * 0.12) * breathe, (0.95 - r * 0.4) * k, i);
      }
      // 立ちのぼる筋：塊から離れて上り、ほどけて消える。
      for (let i = 0; i < 5; i++) {
        const ha = fxHash(f, 200 + i), hr = fxHash(f, 220 + i), hs = fxHash(f, 240 + i);
        const q = (time * (0.12 + hs * 0.1) + ha) % 1;
        const a = ha * Math.PI * 2, r = Math.sqrt(hr) * 0.6;
        puff(f.x + Math.cos(a) * R * r, f.y + Math.sin(a) * R * r, 4 + q * 20, (4 + q * 5), 0.6 * k * Math.sin(q * Math.PI), 20 + i);
      }
    }
  }

  /**
   * 瘴気の塊を一つ、ほかの煙と同じ粗さの点で描く（smoke.ts と同じく世界の原点に合わせたグリッドなので、カメラが動いても点が泳がない）。
   * (wx, wy) は地面の点、lift は持ち上げる高さ、rad は塊の半径（世界の長さ）。濃さは 4 段に分け、段の間は市松でまぜる。
   */
  /** drawGasPuff が塊ごとに使い回す、列ごとの値と、濃さの段ごとの色。 */
  private puffCols = new Float32Array(256);
  private readonly puffStyles = [0, 1, 2, 3, 4].map((): [number, number, number, number] => [0, 0, 0, 0]);

  private drawGasPuff(wx: number, wy: number, lift: number, rad: number, d: number, seed: number, shade: number, time: number): void {
    if (d <= 0.01) return;
    const ctx = this.ctx, cam = this.cam, z = cam.zoom;
    const q = Math.max(2, Math.round(z * 1.25));
    const o = cam.toScreen(0, 0), ox = Math.round(((o.x % q) + q) % q - q), oy = ((o.y % q) + q) % q - q;
    const s = cam.toScreen(wx, wy, lift);
    // 塊は横に広い丸屋根の形：中心を地面より上に置き、上は高く、下は平たく（地面に座っているように）。
    const w = rad * z, up = rad * 1.05 * z, down = rad * 0.3 * z, cy = s.y - down;
    // 上の縁の起伏で、丸屋根は左右にも 1.25 倍まで出る（左右を w で切ると、出っ張りが縦の線で切れる）。
    const i0 = Math.floor((s.x - w * 1.25 - ox) / q), i1 = Math.floor((s.x + w * 1.25 - ox) / q);
    const j0 = Math.floor((cy - up * 1.25 - oy) / q), j1 = Math.floor((s.y - oy) / q);
    const cols = i1 - i0 + 1;
    // 列ごとの横の位置と、上の縁の丸い起伏（いくつかの小さな丸が盛り上がったように、ゆっくりうねる）。
    if (this.puffCols.length < cols * 2) this.puffCols = new Float32Array(cols * 4);
    const cs = this.puffCols; // 前半に横の位置、後半に起伏（塊ごとに配列を作らない）
    for (let c = 0; c < cols; c++) {
      const dx = (ox + (i0 + c + 0.5) * q - s.x) / w;
      cs[c] = dx;
      const b = 1 + 0.16 * Math.sin(dx * 7 + seed * 2.3 + time * 0.6) + 0.08 * Math.sin(dx * 13 + seed);
      cs[cols + c] = 1 / (b * b);
    }
    const styles = this.puffStyles;
    for (let j = j0; j <= j1; j++) {
      const py = oy + (j + 0.5) * q, dy = py - cy, top = dy < 0;
      const ey = top ? dy / up : dy / down, ey2 = ey * ey;
      // 陰影：上ほど明るく黄ばみ、下と地面際は暗く沈む。濃さの段ごとの色は、行ごとに一度だけ作る。
      const v = Math.min(1, Math.max(0, (py - (cy - up)) / (up + down))), c = shade * (1.18 - v * 0.55);
      const r = (136 * c + (1 - v) * 14) / 255, gg = (150 * c + (1 - v) * 10) / 255, bl = 86 * c / 255;
      for (let l = 1; l <= 4; l++) { const st = styles[l]; st[0] = r; st[1] = gg; st[2] = bl; st[3] = l / 4 * 0.85; }
      const y = Math.round(oy) + j * q;
      let runC = 0, runL = 0;
      for (let ci = 0; ci <= cols; ci++) {
        let lv = 0;
        if (ci < cols) {
          const dx = cs[ci], t = (dx * dx + ey2) * (top ? cs[cols + ci] : 1);
          if (t < 1) {
            // 濃さ：芯ほど濃く、縁は薄い。4 段に分け、段の間は市松でまぜる。
            const a = 1 - Math.exp(-d * 2.2 * (1 - t)), i = i0 + ci;
            const bayer = ((i & 1) * 2 + (j & 1) * 3) % 4 / 4 + 0.125;
            lv = Math.min(4, Math.floor(a * 4 + bayer));
          }
        }
        if (lv !== runL) {
          if (runL > 0) ctx.tint(ox + (i0 + runC) * q, y, (ci - runC) * q, q, styles[runL]);
          runL = lv; runC = ci;
        }
      }
    }
  }


  /**
   * 灰被りの撒いた灰と膨れ屍の瘴気が、地面を覆う所（§19・§28）。ピクセルのマスで、縁がまだらな染みとして塗る
   * （なめらかな楕円を重ねると、縁のくっきりした丸い板に見え、まわりのドット絵から浮く）。人物や木より下に描くので、立つ物の上には掛からない。
   * 薄れる時は、全体を一様に薄くせず、まだらに欠けながら消える。舞う灰と瘴気の泡は、上に重ねて描く（drawPallMotes）。
   */
  /**
   * 灰・瘴気の染みのうち、手前の持ち上がった台に隠れる所（PALL_BLOCK マス四方ごと。隠れていれば 1）。地面が平らなら null。
   * 染みは真ん中の点から画面の上で広げて塗るので、マスの地面の点は、画面のずれを投影の逆で地面に戻して求める。
   */
  private pallHidden(x: number, y: number, nx: number, ny: number, px: number): Uint8Array | null {
    const cam = this.cam;
    if (!cam.ground) return null;
    const m = cam.matrix(), det = m[0] * m[3] - m[2] * m[1];
    const bw = Math.floor((2 * nx) / PALL_BLOCK) + 1, bh = Math.floor((2 * ny) / PALL_BLOCK) + 1;
    const out = new Uint8Array(bw * bh);
    let any = false;
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
      const dsx = ((i + 0.5) * PALL_BLOCK - nx) * px, dsy = ((j + 0.5) * PALL_BLOCK - ny) * px;
      const wx = x + (m[3] * dsx - m[2] * dsy) / det, wy = y + (m[0] * dsy - m[1] * dsx) / det;
      if (cam.buried(wx, wy) > 0.5) { out[j * bw + i] = 1; any = true; }
    }
    return any ? out : null;
  }

  /** このフレームの灰と瘴気（drawGroundMarks で集め、collectGas と drawFx も使う）。 */
  private pallList: Pall[] = [];

  /**
   * 灰と瘴気を集める。瘴気は効果（Fx）でなく瘴気そのもの（g.gas）から取る：効果は主人公から遠い所や時が流れる間には作られないので、
   * 効果から描くと、後で歩いて近づいた時に、病の届く瘴気が見えない。膨れ屍が生まれる時の噴き出しは効果だけにあり、病を移さない。
   */
  private gatherPalls(g: Game): void {
    const out = this.pallList;
    out.length = 0;
    for (const c of g.gas) out.push({ kind: 'gas', x: c.x, y: c.y, t: c.t, life: c.life, hazard: true });
    for (const f of g.fx) {
      if (f.kind === 'ash') out.push({ kind: 'ash', x: f.x, y: f.y, t: f.t, life: f.life, hazard: false });
      else if (f.kind === 'gas' && !g.gas.some((c) => c.x === f.x && c.y === f.y)) out.push({ kind: 'gas', x: f.x, y: f.y, t: f.t, life: f.life, hazard: false });
    }
  }

  private drawPalls(g: Game, time: number): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom, dk = this.frameDk;
    const e = this.post.emission, esc = this.layerW / this.canvas.width;
    // まわりの地面の粒と同じ 1 ドットのマスで塗る（2 ドットにすると、モザイクを掛けたように粗く見える）。
    const px = Math.max(1, Math.round(z)), cs = px / z, epx = Math.max(1, Math.round(px * esc));
    for (const f of this.pallList) {
      const gas = f.kind === 'gas', p = Math.min(1, f.t / f.life);
      // 瘴気の染みは、病の届く広がりの目印なので、病を移す瘴気だけに描く（膨れ屍が生まれる時の噴き出しは靄だけ）。
      if (gas && !f.hazard) continue;
      // 灰はすぐに広がる。瘴気の染みは病と足止めの届く範囲の目印なので、届く半径（updateGas と同じ）で描く。
      // 地面の円が画面でつぶれる割合（SQ）で縦をつぶす。
      const rx = (gas ? GAS.r * gasSpread(p) : (14 + Math.min(1, p * 4) * 46) * 0.8) * z, ry = rx * SQ;
      const s = cam.toScreen(f.x, f.y, 0), cx = Math.round(s.x), cy = Math.round(s.y);
      if (cx + rx * 1.3 < 0 || cx - rx * 1.3 > cam.w || cy + ry * 1.3 < 0 || cy - ry * 1.3 > cam.h) continue; // 画面の外
      const seed = Math.floor(fxHash(f, 30) * 997);
      // 瘴気は地を這うので、まだらの模様がゆっくり横へずれていく。灰は積もったまま動かない。
      const drift = gas ? time * 0.6 : 0;
      // 灰は、薄れ始めたらまだらに欠けていく（後半ほど多くのマスが消える）。瘴気は消えるまで同じ半径で病を移すので、
      // 欠けさせず、薄くなりすぎないようにする（見えない所で病をもらわないように）。
      const fade = gas ? Math.max(0.45, 1 - p * p) : 1 - p * p;
      const cut = gas ? 0 : Math.max(0, (p - 0.45) / 0.55);
      // 濃いまだらほど明るい色（灰は厚く積もった所が白く、瘴気は濃い所が淡く光る）。色は三段、濃さは芯と縁の二段。
      // 塗りの色はこの六つだけにして、同じ色の横の連なりを一つの四角で塗る（マスごとに塗ると、広がりが幾つもある時に重い）。
      const tone = gas ? PALL_GAS : PALL_ASH, amax = (gas ? 0.55 : 0.62) * fade;
      const styles = [0, 1, 2, 3, 4, 5].map((i): [number, number, number, number] => { const c = tone[i % 3]; return [c[0] / 255, c[1] / 255, c[2] / 255, amax * (i < 3 ? 1 : 0.65)]; });
      // 夜の瘴気は、縁の近くを淡く光らせる。暗い地面に沈むと、どこまで危ないかが読めない（中まで光らせると、光る水たまりに見える）。
      const glow = gas && dk > 0.05 ? 0.22 * fade * dk : 0;
      // 縁はノイズで楕円より外へ 1.3 倍まで出るので、その分まで走査する（楕円で切ると、出っ張りがまっすぐに切れる）。
      const nx = Math.ceil(rx * 1.3 / px) + 1, ny = Math.ceil(ry * 1.3 / px) + 1;
      // 手前の持ち上がった台に隠れた所は描かない（台の上に描かれる）。真ん中の一点で決めると、台の縁の向こうに真ん中がある時、
      // 手前の開けた地面の分まで消えて、瘴気の届く広がりが見えなくなる。BLOCK マス四方ごとに、その真ん中の地面の点で測る。
      const hid = this.pallHidden(f.x, f.y, nx, ny, px);
      const bw = Math.floor((2 * nx) / PALL_BLOCK) + 1;
      const base0 = cam.flatY(f.x, f.y);
      const covers = glow > 0 ? this.glowCovers(g, f.x, f.y, rx / z + 60) : null;
      // 粗い格子の値をなめらかにつないだノイズ（マスごとの乱数だけだと、縁がざらついた丸のままになる）。格子の値と、列・行ごとの重みは先に求める。
      const lx0 = Math.floor(-nx * cs / 9 + drift), lw = Math.floor(nx * cs / 9 + drift) - lx0 + 2;
      const ly0 = Math.floor(-ny * cs / 6), lh = Math.floor(ny * cs / 6) - ly0 + 2;
      const lat = new Float32Array(lw * lh);
      for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) lat[j * lw + i] = ihash(lx0 + i, ly0 + j, seed);
      const colI = new Int32Array(2 * nx + 1), colS = new Float32Array(2 * nx + 1);
      for (let gx = -nx; gx <= nx; gx++) {
        const v = gx * cs / 9 + drift, i = Math.floor(v), t = v - i;
        colI[gx + nx] = i - lx0; colS[gx + nx] = t * t * (3 - 2 * t);
      }
      for (let gy = -ny; gy <= ny; gy++) {
        const ey = (gy * px) / ry, room = 1.69 - ey * ey;
        if (room <= 0) continue;
        const vy = gy * cs / 6, jy = Math.floor(vy), ty = vy - jy, sy = ty * ty * (3 - 2 * ty), row = (jy - ly0) * lw;
        const span = Math.min(nx, Math.ceil(Math.sqrt(room) * rx / px));
        const y = cy + gy * px, hrow = hid ? Math.floor((gy + ny) / PALL_BLOCK) * bw : 0;
        let runX = 0, runS = -1, glowX = 0, glowOn = false;
        for (let gx = -span; gx <= span + 1; gx++) {
          let st = -1, rim = false;
          if (gx <= span && !(hid && hid[hrow + Math.floor((gx + nx) / PALL_BLOCK)])) {
            const ex = (gx * px) / rx, d = Math.sqrt(ex * ex + ey * ey);
            const ci = colI[gx + nx], sx = colS[gx + nx], k0 = row + ci, k1 = k0 + lw;
            const coarse = lerp(lerp(lat[k0], lat[k0 + 1], sx), lerp(lat[k1], lat[k1 + 1], sx), sy);
            const fine = ihash(gx, gy, seed + 1);
            // 縁はノイズで出入りし、ところどころ内側にも穴が空く。縁の際は市松に間引いて、線で切れて見えないようにする。
            // 瘴気は、縁が届く半径より内へ欠けないようにする（染みのない所で病をもらうと、目印にならない）。
            const edge = gas ? 1 + coarse * 0.2 + fine * 0.08 : 0.55 + coarse * 0.6 + fine * 0.12;
            if (d <= edge && !(d > edge - 0.12 && (gx + gy) & 1) && !(coarse < 0.22 && fine < 0.6 && !(gas && d > 0.85))
              && !(cut > 0 && ihash(gx, gy, seed + 2) < cut * (0.6 + d * 0.6))) {
              st = Math.min(2, Math.floor(coarse * 2.2 + fine * 0.8)) + (d < 0.6 ? 0 : 3);
              rim = glow > 0 && d > edge - 0.25;
            }
          }
          if (st !== runS) {
            if (runS >= 0) ctx.tint(cx + runX * px, y, (gx - runX) * px, px, styles[runS]);
            runS = st; runX = gx;
          }
          if (rim !== glowOn) {
            // 縁の光も、手前の建物や木に重なる所では光らせない（光る物のレイヤーは前後を知らない）。連なりの真ん中で測る。
            if (glowOn && !coveredBy(covers!, cx + (glowX + gx) / 2 * px, y, base0 + gy * px)) {
              e.rect(Math.round((cx + glowX * px) * esc), Math.round(y * esc), Math.max(1, Math.round((gx - glowX) * px * esc)), epx, PALL_GLOW, glow);
            }
            glowOn = rim; glowX = gx;
          }
        }
      }
    }
  }

  /** 灰被りの灰の舞い上がる粒と、膨れ屍の瘴気から立つ泡（地面の染みは drawPalls）。粒はドット絵に合わせて 1 ドット。 */
  private drawPallMotes(f: Pall, time: number): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom;
    const gas = f.kind === 'gas', p = Math.min(1, f.t / f.life), fade = 1 - p * p;
    const rx = (gas ? GAS.r * gasSpread(p) * 0.9 : (14 + Math.min(1, p * 4) * 46) * 0.8) * z, ry = rx * SQ;
    const s = cam.toScreen(f.x, f.y, 0);
    const n = gas ? 10 : 22, dot = Math.max(1, Math.round(z));
    for (let i = 0; i < n; i++) {
      const ha = fxHash(f, 40 + i), hr = fxHash(f, 70 + i), hs = fxHash(f, 100 + i);
      // 粒ごとに周期をずらして、地面から立って落ちる（灰）・立ち昇って消える（瘴気）を繰り返す。
      const q = (time * (gas ? 0.22 : 0.35) * (0.7 + hs * 0.6) + ha) % 1;
      const a = ha * Math.PI * 2, r = Math.sqrt(hr) * 0.9;
      const x = s.x + Math.cos(a) * rx * r + Math.sin(time * 1.3 + i) * 2 * z;
      const lift = gas ? q * 16 * z : Math.sin(q * Math.PI) * (8 + hs * 14) * z;
      const y = s.y + Math.sin(a) * ry * r - lift;
      const k = fade * (gas ? 1 - q : Math.sin(q * Math.PI));
      ctx.fillStyle = gas ? `rgba(150,170,104,${(0.5 * k).toFixed(2)})` : i % 3 === 0 ? `rgba(196,190,182,${(0.7 * k).toFixed(2)})` : `rgba(120,114,106,${(0.7 * k).toFixed(2)})`;
      ctx.fillRect(Math.round(x), Math.round(y), dot * (gas ? 2 : 1), dot);
    }
  }

  /**
   * 血の跡（§45）：倒れた所は血だまり、這った跡は細い筋と手の跡、引きずった跡は体の幅の途切れがちな太い筋。
   * すべてピクセルのマスに塗り（なめらかな線や楕円は、まわりのドット絵から浮く）、一つのマスは一度だけ塗る（重なった所だけ濃くならないように）。
   * 血だまりの形と滴の散り方は場所から決まり、這い出した向きへ尾を引く。足元の血だまりは、一つ所に留まった秒で広がる。
   */
  private drawTrails(g: Game): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom, view = cam.viewRect(40);
    const px = Math.max(1, Math.round(z));
    // 見える範囲の外と、手前の持ち上がった台に隠れた所の跡は描かない（台の上に描かれる）。
    const seen = (x: number, y: number) => viewHas(view, x, y) && cam.buried(x, y) <= 0.5;
    const hash = (x: number, y: number, i: number) => { const v = Math.sin(x * 12.9898 + y * 78.233 + i * 37.719) * 43758.5453; return v - Math.floor(v); };
    // 画面のマスごとの色を表に集めてから、色ごとに横の連なりをまとめて塗る（マスごとに塗ると、跡の多い夜に重い）。
    const gw = Math.ceil(cam.w / px), gh = Math.ceil(cam.h / px), cellsN = gw * gh;
    if (this.trailGrid.length < cellsN) { this.trailGrid = new Int16Array(cellsN); this.trailRim = new Uint8Array(cellsN); }
    const grid = this.trailGrid, rims = this.trailRim;
    grid.fill(-1, 0, cellsN); rims.fill(0, 0, cellsN);
    const colors: string[] = [], colorAt = new Map<string, number>();
    let color = 0;
    const paint = (c: string) => { let i = colorAt.get(c); if (i == null) { i = colors.length; colors.push(c); colorAt.set(c, i); } color = i; };
    /** 画面の点を含むマスに、今の色を置く。先に置いたマスは残す（新しい跡から置く）。ただし血だまりの縁は、ほかの血だまりの内側で塗り替える（重なった溜まりの間に縁の線を残さない）。 */
    const cell = (sx: number, sy: number, inPool: 'rim' | 'inside' | null = null) => {
      const gx = Math.floor(sx / px), gy = Math.floor(sy / px);
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return;
      const k = gy * gw + gx;
      if (grid[k] >= 0 && !(inPool === 'inside' && rims[k])) return;
      grid[k] = color;
      rims[k] = inPool === 'rim' ? 1 : 0;
    };

    /** 血だまり：重なった幾つかの楕円の形をマスで塗る。縁は乾いて黒ずみ、奥に濡れた明るい所。lie は倒れていた体の向き（房は体に沿って伸びる）。 */
    const pool = (x: number, y: number, size: number, a: number, lie: number, flow?: number) => {
      const R = 6 * size;
      const lobes: { x: number; y: number; r: number }[] = [];
      const add = (dx: number, dy: number, r: number) => { const s = cam.toScreen(x + dx, y + dy, 0); lobes.push({ x: s.x, y: s.y, r: r * z }); };
      add(0, 0, R);
      const n = 2 + Math.floor(hash(x, y, 0) * 3);
      for (let i = 1; i <= n; i++) {
        const ang = lie + (i % 2 ? Math.PI : 0) + (hash(x, y, i) - 0.5) * 1.2, d = R * (0.35 + hash(x, y, i + 10) * 0.35);
        add(Math.cos(ang) * d, Math.sin(ang) * d, R * (0.35 + hash(x, y, i + 20) * 0.3));
      }
      // 這い出した・引きずられた向きへ、細くなる尾。
      if (flow != null) for (const [d, r] of [[0.7, 0.45], [1.1, 0.28]]) add(Math.cos(flow) * R * d, Math.sin(flow) * R * d, R * r);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const l of lobes) { x0 = Math.min(x0, l.x - l.r); x1 = Math.max(x1, l.x + l.r); y0 = Math.min(y0, l.y - l.r * 0.5); y1 = Math.max(y1, l.y + l.r * 0.5); }
      const gx0 = Math.floor(x0 / px) - 1, gy0 = Math.floor(y0 / px) - 1, w = Math.ceil(x1 / px) - gx0 + 2, h = Math.ceil(y1 / px) - gy0 + 2;
      const inside = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const cx = (gx0 + i + 0.5) * px, cy = (gy0 + j + 0.5) * px;
        for (const l of lobes) { const ex = (cx - l.x) / l.r, ey = (cy - l.y) / (l.r * 0.5); if (ex * ex + ey * ey <= 1) { inside[j * w + i] = 1; break; } }
      }
      const m = lobes[0], hx = m.x - m.r * 0.3, hy = m.y - m.r * 0.12, hr = m.r * 0.3;
      const body = `rgba(70,13,11,${0.85 * a})`, rim = `rgba(46,9,8,${0.85 * a})`, wet = `rgba(118,24,19,${0.8 * a})`;
      for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        if (!inside[k]) continue;
        const cx = (gx0 + i + 0.5) * px, cy = (gy0 + j + 0.5) * px;
        const edge = !inside[k - 1] || !inside[k + 1] || !inside[k - w] || !inside[k + w];
        const ex = (cx - hx) / hr, ey = (cy - hy) / (hr * 0.5);
        paint(edge ? rim : size > 0.55 && ex * ex + ey * ey <= 1 ? wet : body);
        cell(cx, cy, edge ? 'rim' : 'inside');
      }
      // 散った滴：這い出した向きがあればその先へ、なければ体の脇へ（同じ輪に並べない）。
      const drops = 2 + Math.floor(hash(x, y, 30) * 3);
      for (let i = 0; i < drops; i++) {
        const ang = flow != null ? flow + (hash(x, y, 31 + i) - 0.5) * 1.4 : lie + (i % 2 ? 0.5 : -0.5) * Math.PI + (hash(x, y, 31 + i) - 0.5) * 1.4;
        const d = R * (1.15 + hash(x, y, 41 + i) * 0.7) + (flow != null ? R * 0.6 : 0);
        const s = cam.toScreen(x + Math.cos(ang) * d, y + Math.sin(ang) * d, 0);
        paint(i % 2 ? `rgba(104,20,16,${0.75 * a})` : `rgba(66,12,10,${0.75 * a})`);
        cell(s.x, s.y);
        if (hash(x, y, 51 + i) > 0.6) cell(s.x + px, s.y);
      }
    };

    /** 前の跡から今の跡までをつなぐ筋。w はマスの幅、broken は所々途切れるか。 */
    const stroke = (t: Trail, w: number, broken: boolean, inner: string, outer: string) => {
      const L = t.len ?? DOWN.gap;
      const b = cam.toScreen(t.x - Math.cos(t.a) * L, t.y - Math.sin(t.a) * L, 0), e = cam.toScreen(t.x, t.y, 0);
      const dx = e.x - b.x, dy = e.y - b.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const n = Math.max(1, Math.ceil(len / (px * 0.7)));
      for (let i = 1; i <= n; i++) {
        const h = hash(t.x, t.y, i);
        if (broken && h < 0.12) continue;
        const ww = Math.max(1, w + (h > 0.8 ? 1 : 0) - (h < 0.25 ? 1 : 0));
        const cx = b.x + (dx * i) / n, cy = b.y + (dy * i) / n;
        for (let k = 0; k < ww; k++) {
          const off = (k - (ww - 1) / 2) * px;
          paint(ww > 2 && (k === 0 || k === ww - 1) ? outer : inner);
          cell(cx + nx * off, cy + ny * off);
        }
      }
    };

    // 血だまりを先に塗る（マスは先に塗った物が残るので、筋が血だまりの上を横切らない）。
    // 今倒れている者の血の溜まっている所は、そこに留まった秒で広がり、動けば足元で溜まり直す。
    for (const r of g.residents) { const p = r.down?.pool; if (p && r.alive && seen(p.x, p.y)) pool(p.x, p.y, poolSize(p.t), 1, p.lie); }
    const k = g.body, kp = k.down?.pool;
    if (kp && !k.dead && seen(kp.x, kp.y)) pool(kp.x, kp.y, poolSize(kp.t), 1, kp.lie);
    // 跡は新しい物から置く（朝に薄れかけた古い跡が、上を通った新しい跡を薄くしないように）。
    const trails = g.trails;
    for (let i = trails.length - 1; i >= 0; i--) { const t = trails[i]; if (t.kind === 'pool' && seen(t.x, t.y)) pool(t.x, t.y, t.size, t.alpha, t.a, t.flow); }
    for (let i = trails.length - 1; i >= 0; i--) {
      const t = trails[i];
      if (t.kind === 'pool' || !seen(t.x, t.y)) continue;
      if (t.kind === 'drag') {
        // 体の幅の太い筋（ところどころ途切れ、両脇は掠れる）。
        stroke(t, 4, true, `rgba(76,15,12,${0.75 * t.alpha})`, `rgba(70,14,12,${0.4 * t.alpha})`);
        continue;
      }
      // 這った跡：細い筋と、両脇に互い違いに付いた手の跡。
      stroke(t, 1, false, `rgba(84,16,13,${0.75 * t.alpha})`, `rgba(84,16,13,${0.75 * t.alpha})`);
      const hh = hash(t.x, t.y, 99);
      if (hh < 0.5) {
        const [ux, uy] = this.screenDir(t.x, t.y, 0, t.a), side = hh < 0.25 ? 1 : -1;
        const s = cam.toScreen(t.x, t.y, 0), hx = s.x - uy * side * 3 * z, hy = s.y + ux * side * 3 * z;
        paint(`rgba(100,19,15,${0.75 * t.alpha})`);
        // 掌（2 マス四方）と、進む向きに指の先。
        cell(hx, hy); cell(hx + px, hy); cell(hx, hy + px); cell(hx + px, hy + px);
        cell(hx + px * 0.5 + ux * 2 * px, hy + px * 0.5 + uy * 2 * px);
      }
    }
    const runs: number[][] = colors.map(() => []);
    for (let gy = 0; gy < gh; gy++) {
      const row = gy * gw;
      for (let gx = 0; gx < gw;) {
        const c = grid[row + gx];
        if (c < 0) { gx++; continue; }
        let e = gx + 1;
        while (e < gw && grid[row + e] === c) e++;
        runs[c].push(gx, gy, e - gx);
        gx = e;
      }
    }
    for (let c = 0; c < colors.length; c++) {
      const r = runs[c];
      if (!r.length) continue;
      ctx.fillStyle = colors[c];
      ctx.beginPath();
      for (let i = 0; i < r.length; i += 3) ctx.rect(r[i] * px, r[i + 1] * px, r[i + 2] * px, px);
      ctx.fill();
    }
  }

  /**
   * 主人公が上から使う飛び道具（矢・石）の落ちる所の目印（§36）：地面に伏せた、ドットの四つの山形。引くほど締まり、引き切ると明るくなる。
   * 狙う敵がいればその足元に寄る。人物より下に描くので、敵の足が印に重なる。
   */
  private drawLanding(g: Game): void {
    const e = (heroAloft(g) ?? g.bowAim)!, ctx = this.ctx;
    const wind = e.ammo === 'stone' ? Motion.DROP_WIND : Motion.BOW_DRAW; // 引き始めた時の矢・石で
    const ready = e.draw >= wind;
    const k = clamp(e.draw / wind, 0, 1);
    const r = lerp(15, 6, k * k), q = Math.max(1, Math.round(this.cam.zoom * 0.8));
    const c = this.cam.toScreen(e.tx!, e.ty!, 0);
    const rx = Math.round(r * this.cam.zoom), ry = Math.round(r * this.cam.zoom * SQ);
    const cx = Math.round(c.x), cy = Math.round(c.y);
    // 四つの角の山形（内向き）。横は 2:1 の傾きで、地面の向きに合わせる。
    const marks: [number, number, readonly (readonly [number, number])[]][] = [
      [cx - rx, cy, CHEV_R], [cx + rx, cy, CHEV_L], [cx, cy - ry, CHEV_D], [cx, cy + ry, CHEV_U],
    ];
    // 手前の持ち上がった台に隠れた山形は、台の上に描かない（狙う敵は台の裏でも輪郭で見えるので、狙いは分かる）。
    const at = [[-r, 0], [r, 0], [0, -r], [0, r]].map(([u, v]) => { const w = this.cam.screenDirToWorld(u, v); return [e.tx! + w.x, e.ty! + w.y]; });
    const shown = marks.filter((_, i) => this.cam.buried(at[i][0], at[i][1]) <= 0.5);
    if (!shown.length) return;
    ctx.save();
    ctx.globalAlpha = ready ? 0.95 : 0.8;
    ctx.fillStyle = '#09080a';
    for (const [x, y, px] of shown) for (const [i, j] of px) ctx.fillRect(x + (i - 1) * q, y + (j - 1) * q, q * 3, q * 3);
    ctx.fillStyle = 'blocked' in e && e.blocked ? '#d66954' : ready ? '#e0c070' : '#b89c62';
    for (const [x, y, px] of shown) for (const [i, j] of px) ctx.fillRect(x + i * q, y + j * q, q, q);
    ctx.restore();
  }

  /**
   * 射た矢（§36）：放物線を描いて飛ぶ。当たった矢は着いて少しで消え、外れた矢は地面に刺さって立ったまま残り、終わりに薄れる。
   * ドットで描く（地面のテクスチャと同じピクセルの粗さ）：暗い木の矢柄、鉄の矢尻、淡い矢羽。光らせず、足元に影を落とす。
   */
  private drawArrow(g: Game, f: Fx): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom;
    const fly = f.fly ?? f.life * 0.8;
    const fl = fly < 0.001 ? 1 : Math.min(1, f.t / fly); // 着いた所に刺さった矢として置いた物は、初めから着いている
    const stuck = f.life - fly > 1;
    const fade = stuck ? Math.min(1, (f.life - f.t) / 1.5) : f.t < fly ? 1 : Math.max(0, (f.life - f.t) / Math.max(0.01, f.life - fly));
    if (fade <= 0) return;
    const px = Math.max(1, Math.round(z * 0.8));
    // 進む向き（世界）。
    const wl = Math.hypot(f.tx! - f.x, f.ty! - f.y) || 1, ux = (f.tx! - f.x) / wl, uy = (f.ty! - f.y) / wl;
    ctx.save();
    ctx.globalAlpha = fade;
    if (stuck && fl >= 1) {
      if (cam.buried(f.tx!, f.ty!) > 1) { ctx.restore(); return; } // 手前の台に隠れた刺さった矢は、台の上に描かない
      // 刺さった矢：矢尻を地面に埋め、飛んできた方へ斜めに立つ。
      const tip = cam.toScreen(f.tx!, f.ty!, 0), tail = cam.toScreen(f.tx! - ux * 3.5, f.ty! - uy * 3.5, 6);
      const sh = cam.toScreen(f.tx! + 4, f.ty! - 2, 0);
      pixelLine(ctx, tip.x, tip.y, sh.x, sh.y, px, 'rgba(10,8,8,0.35)');
      pixelLine(ctx, tip.x, tip.y, tail.x, tail.y, px, '#76593c');
      ctx.fillStyle = '#cfc6ae';
      ctx.fillRect(Math.round(tail.x / px) * px, Math.round(tail.y / px) * px - px, px, px * 2);
    } else {
      // 高さは、放った所と着く所の、地面の見た目の高さを含めた高さの間でつなぐ（その場の地面から測ってつなぐと、崖の縁を越える所で跳ぶ）。
      // h は地面の見た目の高さを含めた高さで、画面に投影する時にその場の地面の分を引く。
      const h0 = f.z + this.fxLift(g, f) + cam.groundAt(f.x, f.y), h1 = f.tz! + cam.groundAt(f.tx!, f.ty!);
      const at = (q: number) => ({ x: lerp(f.x, f.tx!, q), y: lerp(f.y, f.ty!, q), h: lerp(h0, h1, q) + Math.sin(q * Math.PI) * 10 });
      const put = (x: number, y: number, h: number) => cam.toScreen(x, y, h - cam.groundAt(x, y));
      const a = at(fl), b = at(Math.max(0, fl - 0.02));
      // 矢の長さは世界でいつも同じ（傾きは飛ぶ弧の向き）。
      const dx = a.x - b.x, dy = a.y - b.y, dh = a.h - b.h, l = Math.hypot(dx, dy, dh) || 1, L = 7;
      const tip = put(a.x, a.y, a.h), tail = put(a.x - dx / l * L, a.y - dy / l * L, a.h - dh / l * L);
      const g0 = cam.toScreen(a.x, a.y, 0), g1 = cam.toScreen(a.x - ux * L * 0.8, a.y - uy * L * 0.8, 0);
      pixelLine(ctx, g0.x, g0.y, g1.x, g1.y, px, 'rgba(10,8,8,0.28)');
      pixelLine(ctx, tip.x, tip.y, tail.x, tail.y, px, '#76593c');
      ctx.fillStyle = '#a8a69a';
      ctx.fillRect(Math.round(tip.x / px) * px, Math.round(tip.y / px) * px, px, px);
      ctx.fillStyle = '#cfc6ae';
      ctx.fillRect(Math.round(tail.x / px) * px, Math.round(tail.y / px) * px, px, px);
    }
    ctx.restore();
  }

  /** 太陽の向き・強さ（昼の光。設計書 §10）。太陽は世界に決まった向きにあり、カメラを回すと照らされる面と影の向きも回る。 */
  private sunState(_g: Game, dk: number): SunState {
    const T = SUN_TUNE;
    const wk = byWeather(this.wxw, SUN_WEATHER);
    const k = Math.max(0, 1 - dk * 1.6) * wk * (1 - this.atmo.dark * 0.6);
    const c = Math.cos(this.cam.angle), s = Math.sin(this.cam.angle);
    const ce = Math.cos(SUN_ELEV), se = Math.sin(SUN_ELEV);
    // 太陽へ向かう向き（世界）を画面の向きへ回す。x は画面の右、y は手前。
    const sx = SUN_DIR[0] * c - SUN_DIR[1] * s, sy = SUN_DIR[0] * s + SUN_DIR[1] * c;
    // 影：高さ 1 あたりに地面へ伸びる長さ（寄せ具合 1 の画面のピクセル。縦は SQ でつぶれる）。
    // 影の画像は向きごとに作ってキャッシュするので、日の向きは物の画像と同じ刻みにそろえる。
    const idx = angleIndex(this.cam.angle);
    // 晴れでない日ほど、影の縁をやわらげる。
    const ws = T.cloudSoft * Math.min(1, (1 - wk) / 0.8);
    return { k, screen: [sx * ce, sy * ce, se], idx, unit: sunUnit(idx), nearA: 1 - ws, farA: 1 - Math.max(ws, T.farSoft) };
  }

  /**
   * 昼、建物・木・岩などの影を地面に落とす。影どうしは影のテクスチャにまとめて描いてから一度だけ重ねる（重なっても二重に濃くならない）。
   * 日の向きは世界に決まっていて、日の強さは重ねる時の濃さなので、影のテクスチャは、描く影（画像と画面の位置）が前のフレームと同じなら描き直さない（設計書 §10「昼の光」）。
   */
  private drawSunShadows(g: Game, list: Drawable[], dk: number): void {
    const T = SUN_TUNE;
    const sun = this.sunState(g, dk);
    this.frameSun = sun;
    this.frameCloudMask = false;
    // 撮影では直前の描画フレームの時刻や方向が異なるため、現在のポーズを先に決める。
    // 日没後も松明や篝火の影にはこのポーズが必要。
    if (import.meta.env?.DEV && this.control) for (const d of list) if (d.figure) {
      this.castBy.delete(d.figure);
      d.draw('shadow');
    }
    if (sun.k <= 0.02 || T.sh <= 0) return;
    const gpu = this.post;
    const W = this.canvas.width, H = this.canvas.height;
    const cv = gpu.target('shadows', W, H);
    const draws = this.shadowDraws, figs = this.figDraws;
    draws.cvs.length = draws.rect.length = draws.crect.length = 0;
    figs.cvs.length = figs.rect.length = 0;
    for (const d of list) {
      if (d.figure) this.castFigure(d.figure);
      else d.shadow?.();
    }
    // 崖の日の影（地面のチャンクごとに焼いた形。cliffpaint.ts の cliffShade）。カメラが動くかチャンクを焼き直したら描画し直す。
    const cliffView = this.cam.viewRect(40);
    draws.cliff = this.ground?.hasCliffShade(cliffView) ? `${this.cam.matrix().join(',')}:${this.ground.viewStamp(cliffView)}` : '';
    const look = `${W}x${H}:${sun.nearA}:${sun.farA}`;
    if (look !== this.shadowLook || !sameDraws(draws, this.shadowDrawn)) {
      const sc = gpu.shade;
      sc.begin(cv);
      const r = draws.rect;
      for (let i = 0; i < draws.cvs.length; i++) draws.cvs[i].draw(sc, r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]);
      if (draws.cliff) this.ground!.drawCliffShade(sc, this.cam.matrix(), cliffView, draws.crect);
      sc.flush();
      this.shadowBoxes = shadowBoxes(draws.crect.length ? r.concat(draws.crect) : r, W, H, SHADOW_TILE * this.dpr);
      this.shadowLook = look;
      // 描いた物を記録する（次のフレームはもう一方の配列に集める）。
      this.shadowDraws = this.shadowDrawn;
      this.shadowDrawn = draws;
    }
    // 人物の影の四角も足す（動くので毎フレーム）。
    const boxes = figs.cvs.length ? shadowBoxes(this.shadowDrawn.rect.concat(this.shadowDrawn.crect, figs.rect), W, H, SHADOW_TILE * this.dpr) : this.shadowBoxes;
    if (!boxes.length) return;
    // 雲の影の中は日が遮られるので、物の影も薄れる（設計書 §24「空」）。
    // 雲は毎フレーム流れるので、影のテクスチャのコピーから引く。雲の影は画面いっぱいに引き伸ばすので重い。影のない所は引いても変わらないので、コピーする・引くのは影のある四角だけ。
    const mask = this.clouds.sunMask(this.cam, W, H);
    this.frameCloudMask = !!mask;
    // 雲の影がかかっていない四角は引かない（引いても変わらない。晴れて雲の少ない日は、コピーを作らずに済むことも多い）。
    const veiled = this.veiled;
    veiled.length = 0;
    if (mask) for (let i = 0; i < boxes.length; i += 4) if (this.clouds.coversIn(boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3])) veiled.push(i);
    let src = cv;
    if (veiled.length || figs.cvs.length) {
      const wk = gpu.target('shadowWork', W, H);
      const wc = gpu.shade;
      wc.begin(wk);
      // 人物の影は物の影より濃く重ねる。コピーは人物の濃さでシーンに重ねるので、物の影はコピーへ薄めて描く。
      // 物の影の中にいる人物の影は、物の影の分だけ先に抜いておき、物の影と重なっても濃くならないようにする。
      const fr = figs.rect;
      for (let i = 0; i < figs.cvs.length; i++) figs.cvs[i].draw(wc, fr[i * 4], fr[i * 4 + 1], fr[i * 4 + 2], fr[i * 4 + 3]);
      if (figs.cvs.length) {
        wc.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < figs.cvs.length; i++) {
          const x = fr[i * 4], y = fr[i * 4 + 1], w = fr[i * 4 + 2], h = fr[i * 4 + 3];
          copyShadow(wc, cv, x, y, w, h);
        }
        wc.globalCompositeOperation = 'source-over';
      }
      wc.globalAlpha = figs.cvs.length ? Math.min(1, (T.sh * sun.k) / figShade(sun.k)) : 1;
      for (let i = 0; i < boxes.length; i += 4) copyShadow(wc, cv, boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3]);
      wc.globalAlpha = 1;
      // 雲の影の画像は画面いっぱいに引き伸ばす。雲のかかる四角ごとに、その四角に投影される所だけを引き伸ばして引く。
      if (mask && veiled.length) {
        const cloud = gpu.target('cloudShadow', mask.width, mask.height);
        if (mask.version !== this.cloudVersion) {
          const gl = gpu.gl;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, cloud.tex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, mask.width, mask.height, gl.RGBA, gl.UNSIGNED_BYTE, mask.data);
          this.cloudVersion = mask.version;
        }
        wc.globalCompositeOperation = 'destination-out';
        wc.globalAlpha = mask.fade;
        wc.image(cloud.tex, 0, 0, mask.width, mask.height, mask.x0, mask.y0, mask.width / mask.kx, mask.height / mask.ky, 3);
        wc.globalAlpha = 1;
      }
      wc.globalCompositeOperation = 'source-over';
      wc.flush();
      src = wk;
    }
    const ctx = this.ctx;
    ctx.globalAlpha = figs.cvs.length ? figShade(sun.k) : T.sh * sun.k;
    // 影のない所は透明なので、影のある四角だけを重ねる（画面いっぱいに重ねると、影の少ない画面でも全体を塗る）。
    for (let i = 0; i < boxes.length; i += 4) copyShadow(ctx, src, boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3]);
    ctx.globalAlpha = 1;
  }

  /**
   * 閉ざした家の寝床の骸を、家の内の形（壁のいちばん低い上の縁の高さで見た、壁の内側の四角）で切って描く。
   * 骸は家の後に重ねるので、切らないと手前の壁の上に骸がかかる。壁の内の形の中なら、手前の壁より奥で、奥の壁より手前にある。
   */
  private drawBed(it: { x: number; y: number; rot: number }, bed: { sp: ReturnType<typeof abedFigure>; x: number; y: number }): void {
    // 家のモデルは 16 の向きに丸めて焼くので、切る形も同じ向きで、焼いた画像と同じ投影（stack.ts の bake）で画面に置く（カメラを回している間もずれない）。
    const A = angleIndex(this.cam.angle + it.rot) * ((Math.PI * 2) / ANGLE_STEPS), c = Math.cos(A), sn = Math.sin(A), k = this.cam.zoom, ctx = this.ctx;
    const o = this.cam.toScreen(it.x, it.y, HUT_WALL_Z), path = new MaskPath();
    [[-HUT_IN_U, -HUT_IN_V], [HUT_IN_U, -HUT_IN_V], [HUT_IN_U, HUT_IN_V], [-HUT_IN_U, HUT_IN_V]].forEach(([u, v], i) => {
      const px = o.x + (u * c - v * sn) * k, py = o.y + (u * sn + v * c) * SQ * k;
      if (i) path.lineTo(px, py); else path.moveTo(px, py);
    });
    ctx.save(); ctx.clip(path);
    const nOn = this.normalsOn;
    if (nOn) this.post.surfaces.clips.push(path);
    this.drawSprite(bed.sp, bed.x, bed.y, BED_Z);
    if (nOn) { this.post.surfaces.clips.pop(); }
    ctx.restore();
  }

  /**
   * 閉ざした家の寝床に横たわる骸の画像と場所（寝床は家の横の向きに長い）。家のモデルも人のスプライトも、カメラの回りを含めて同じ 16 の向きに丸めて
   * 焼くので、家の向きを 16 の向きに揃えておけば（world.ts）、カメラを回している間も骸は寝床に沿う。
   * 家の後ろに主人公がいる時、骸は主人公の上に描かれるが、隠れた主人公の輪郭は家の形の所に一番上のレイヤーで描く（endXray）ので、骸の上にも出る。
   */
  private bedOf(it: { x: number; y: number; rot: number }, i: number): { sp: ReturnType<typeof abedFigure>; x: number; y: number } {
    const c = Math.cos(it.rot), sn = Math.sin(it.rot);
    const step = viewStep(worldStep(it.rot), this.cam.angle);
    return { sp: abedFigure(i % 2 ? 'm' : 'f', 'elder', step), x: it.x + BED_U * c - BED_V * sn, y: it.y + BED_U * sn + BED_V * c };
  }

  /**
   * 火で落ちた廃村の家の跡と目印は、生きた集落の建物が焼け落ちる時と同じ傷みで煤けさせて描く（モデルは作り直さない）。
   * 家の跡はもとから崩れた形なので、さらに崩して深く焦がす。目印は何の町だったか分かるように、崩さず焦げだけにする（SCORCHED）。
   */
  private burntProps(world: Game['world']): Map<number, number> {
    const props = world.props;
    if (this.burnt && this.burnt.of === props && this.burnt.count === props.length) return this.burnt.ruin;
    const ruin = new Map<number, number>();
    const fires = burntTowns(world);
    if (fires.length)
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.kind !== 'ruin' && p.kind !== 'townmark') continue;
        if (fires.some((s) => Math.hypot(p.x - s.x, p.y - s.y) < s.r * BURNT_OUT)) ruin.set(i, p.kind === 'ruin' ? BURNT_RUIN : SCORCHED);
      }
    this.burnt = { of: props, count: props.length, ruin };
    return ruin;
  }

  /**
   * 火で落ちた廃村の、燻る所（家の跡と目印の内の低い所）。目印はいつも燻り、家の跡は穢れの元に近いほど燻りやすい（§15。町じゅうから
   * 煙が上ると、いま燃えている火事に見える）。燻る家かは物の番号から乱数で決め、カメラや時で入れ替わらない。
   */
  private burntVents(world: Game['world']): BurntVent[] {
    const props = world.props;
    if (this.burntVentList && this.burntVentList.of === props && this.burntVentList.count === props.length) return this.burntVentList.list;
    const list: BurntVent[] = [];
    for (const s of burntTowns(world))
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p.kind !== 'ruin' && p.kind !== 'townmark') continue;
        if (Math.hypot(p.x - s.x, p.y - s.y) >= s.r * BURNT_OUT) continue;
        const near = Math.max(0, 1 - Math.hypot(p.x - s.sourceX, p.y - s.sourceY) / s.r);
        if (p.kind === 'ruin' && seedHash(i, s.id, 913) > 0.2 + 0.7 * near) continue;
        const n = p.kind === 'townmark' ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const a = seedHash(i, k, 914) * Math.PI * 2, d = 3 + seedHash(i, k, 915) * 8;
          list.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, z: 4 + seedHash(i, k, 916) * 6, site: s.id, prop: i });
        }
      }
    this.burntVentList = { of: props, count: props.length, list };
    return list;
  }

  /** 物のボクセルから作った影の画像を、物の画像と同じ細かさで影のテクスチャに描く（stack.ts の getShadow）。描くのは drawSunShadows で、ここでは描く物を集める。 */
  private castShadow(name: ModelName, variant: number, x: number, y: number, angle: number, ruin: number, cut: number, scale: number, alpha = 1): void {
    // 足元が手前の持ち上がった台に隠れた物の影は、台の上に落ちて見えるので落とさない（影の落ちる低い所も、たいてい隠れている）。
    if (alpha < 0.5 || this.cam.buried(x, y) > 1) return;
    const sun = this.frameSun;
    const sh = getShadow(name, variant, angle, ruin, cut, scale, sun.idx, sun.unit[0], sun.unit[1]);
    // 足場は向きが変わると組む面も変わる（別のモデルになる）ので、隣の向きを先に作っても使わない。
    // 杭と縄は先に作る（建てる前の建物や柵の区画で、何日も張られたままになる）。
    if (this.prefetchNow && name !== 'scaffold') {
      // カメラを回すと、物の向きと日の向きが同じ刻みだけずれる。その組を先に作っておく（drawModel の先に焼くのと同じ）。
      // 落とし物はカメラを回しても同じ向きで描くので、日の向きだけがずれる。
      const step = name === 'drop' ? 0 : (Math.PI * 2) / ANGLE_STEPS;
      for (const d of [-1, 1, -2, 2]) {
        const [ux, uy] = sunUnit(sun.idx + d);
        prefetchShadow(name, variant, angle + d * step, ruin, cut, scale, sun.idx + d, ux, uy);
      }
    }
    const s = this.cam.toScreen(x, y), k = this.cam.zoom;
    const cv = sh.tile(sun.nearA, sun.farA);
    const rx = Math.round(s.x - sh.ax * k), ry = Math.round(s.y - sh.ay * k), rw = cv.width * k, rh = cv.height * k;
    // 物を集める範囲は画面より広く、その影の多くは画面にかからない（描くと影のテクスチャを描き直すたびに重い）。
    if (this.offCanvas(rx, ry, rw, rh)) return;
    const d = this.shadowDraws;
    d.cvs.push(cv);
    d.rect.push(rx, ry, rw, rh);
  }

  /**
   * 人物（立っている者）が描いた姿を記録する。stand でない時（倒れ伏す・眠る・跳んで宙にいる）は、立った姿の影を落とさない。
   * 影は描く前に落とすので、次のフレームの影はこの姿から作る。(ox, oy) は、足元からずらして描いた分（ワールドの単位）。
   */
  private rememberCast(owner: object, sp: Sprite, stand: boolean, scale = 1, ox = 0, oy = 0): void {
    if (stand) this.castBy.set(owner, { sp, scale, frame: this.lookFrame, ox, oy });
    else this.castBy.delete(owner);
  }
  /** 前のフレームに立っていた人物の、記録した姿（なければ null）。 */
  private castOf(owner: object): { sp: Sprite; scale: number; ox: number; oy: number } | null {
    const c = this.castBy.get(owner);
    return c && c.frame >= this.lookFrame - 1 ? c : null;
  }
  /** 足が水に浸かっているか（影を水の底に薄く落とす）。 */
  private wading(x: number, y: number): boolean {
    return !!this.game && this.game.world.soakAt(x, y) > 0.04;
  }
  /** 人物の日の影を落とす（描くのは drawSunShadows。物の影より濃く、木や建物の影と重なっても濃くならない）。 */
  private castFigure(owner: { x: number; y: number }): void {
    const { x, y } = owner;
    const c = this.castOf(owner);
    if (!c || this.wading(x, y) || this.cam.buried(x, y, deckLift(this.bridgesShown, x, y)) > 1) return;
    const sun = this.frameSun;
    const sh = figureShadow(c.sp, sun.unit[0], sun.unit[1]);
    const s = this.cam.toScreen(x + c.ox, y + c.oy, deckLift(this.bridgesShown, x, y)), k = this.cam.zoom * c.scale;
    const rx = Math.round(s.x - sh.ax * k), ry = Math.round(s.y - sh.ay * k), rw = sh.tile.width * k, rh = sh.tile.height * k;
    if (this.offCanvas(rx, ry, rw, rh)) return;
    this.figDraws.cvs.push(sh.tile);
    this.figDraws.rect.push(rx, ry, rw, rh);
  }

  /** 画面の四角が、シーンのテクスチャに一ピクセルもかからないか。 */
  private offCanvas(x: number, y: number, w: number, h: number): boolean {
    return x + w <= 0 || y + h <= 0 || x >= this.canvas.width || y >= this.canvas.height;
  }

  /**
   * 足元の影。owner（立って影を落とす人物）を渡すと、日の影と火の影はその姿の形で落とし、足元の丸い影は日と火の影が濃い所ほど薄める
   * （丸い影と形の影が重なって、影が二つに見えないように）。
   */
  private shadow(x: number, y: number, r: number, alpha = 0.3, owner?: object): void {
    const deck = deckLift(this.bridgesShown, x, y);
    if (this.cam.buried(x, y, deck) > 1) return; // 手前の台に隠れた足元の影は、台の上に描かない
    const s = this.cam.toScreen(x, y, deck);
    const ctx = this.ctx;
    // 水に浸かった足元の影は、水の底に薄く落ちる（姿の形の影と火の影は水面に落とさない）。
    const wet = this.wading(x, y);
    if (wet) alpha *= 0.35;
    const cast = owner && !wet ? this.castOf(owner) : null;
    // 形の日の影が出ている分だけ、丸い影を薄める。
    let lit = cast && this.frameSun.k > 0.02 && SUN_TUNE.sh > 0 ? Math.min(1, this.frameSun.k / ROUND_FADE_SUN) : 0;
    // 雲の影の中では形の影も消えるので、消えた分だけ丸い影を残す（影がどちらもなくなって、宙に浮いて見えないように）。
    if (lit > 0 && this.frameCloudMask) lit *= 1 - this.clouds.coverAt(s.x, s.y);
    // 夜、近くの火から離れる向きに、ゆらぐ影を伸ばす。
    if (this.frameDk > 0.2 && !wet) {
      for (let i = 0; i < this.frameLights.length; i++) {
        const l = this.frameLights[i];
        if (!l.fire) continue;
        const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy);
        if (d < 4 || d > l.r * 0.8) continue;
        const k = (1 - d / (l.r * 0.8)) * this.frameDk;
        // 影の長さは火の揺れ（flicker.ts）に合わせる（火が伏せると影が伸びる）。
        const len = r * (1.6 + 1.2 * (d / l.r)) * (1 - (this.lightWaver[i] - 1) * 0.9);
        const ux = dx / d, uy = dy / d;
        if (cast) {
          // 姿の形の影：火から遠いほど長く伸びる（高さ 1 あたりの伸び。画面の向きへ回し、縦は SQ でつぶす）。
          // 向きは 16 方向、長さは粗い段に丸める（火の揺れと歩く向きで、影の画像を作り直し続けないように）。
          const q = Math.max(1, Math.round(len / (r * 2.2) / FIRE_SHADOW_STEP)) * FIRE_SHADOW_STEP;
          const fa = this.cam.angle + Math.round(Math.atan2(uy, ux) / FIRE_SHADOW_ARC) * FIRE_SHADOW_ARC;
          const sh = figureShadow(cast.sp, Math.cos(fa) * q, Math.sin(fa) * q * SQ);
          const kz = this.cam.zoom * cast.scale, fs = this.cam.toScreen(x + cast.ox, y + cast.oy, deckLift(this.bridgesShown, x, y));
          ctx.globalAlpha = Math.min(0.5, 0.6 * k);
          sh.tile.draw(ctx, Math.round(fs.x - sh.ax * kz), Math.round(fs.y - sh.ay * kz), sh.tile.width * kz, sh.tile.height * kz);
          ctx.globalAlpha = 1;
          lit = Math.max(lit, Math.min(1, k * 1.5));
          continue;
        }
        const ex = this.cam.toScreen(x + ux * len * 0.55, y + uy * len * 0.55, deckLift(this.bridgesShown, x, y));
        const ang = Math.atan2(ex.y - s.y, ex.x - s.x);
        // 足元の影と同じく、人物のスプライトと同じ粗さのピクセルで描く。
        const dot = dotEllipse(len * 0.6, r * 0.55, ang), z = this.cam.zoom;
        ctx.globalAlpha = 0.32 * k;
        dot.draw(ctx, Math.round(ex.x - (dot.width / 2) * z), Math.round(ex.y - (dot.height / 2) * z), dot.width * z, dot.height * z);
        ctx.globalAlpha = 1;
      }
    }
    const a = alpha * (1 - lit);
    if (a < 0.01) return;
    // 人物のスプライトと同じ粗さのピクセルで描く（形の影・物の影と同じく、縁は角ばったまま）。
    const dot = dotEllipse(r, r * SQ, 0);
    const z = this.cam.zoom;
    ctx.globalAlpha = a;
    dot.draw(ctx, Math.round(s.x - (dot.width / 2) * z), Math.round(s.y - (dot.height / 2) * z), dot.width * z, dot.height * z);
    ctx.globalAlpha = 1;
  }

  // ---- 奥行き順に並べる物 ----

  private collect(g: Game, view: ViewRect, list: Drawable[], ex: RenderExtras): void {
    const cam = this.cam;
    // 回した画面そのもので選ぶ（囲む軸の四角で選ぶと、斜めの時に画面の外の隅の物まで影と画像を用意する）。
    const inView = (x: number, y: number, m = 0) => viewHas(view, x, y, m);
    const keyOf = (x: number, y: number) => cam.flatY(x, y);

    const kn = g.body;
    // 見張り台・石壁の上（登り降りの途中も）の主人公は、上っている建物より後に描く（§36。住民と同じ）。
    // 主人公の形を抜く物（主人公より手前の物）も、この奥行きで決める（足元の梯子の下で決めると、梯子が奥を向いた台では
    // 立っている台そのものが手前になり、胸壁が抜けて下半身が消えて見える）。
    const kp = heroPose(g), he = kp ? heroAloft(g) : null;
    const kOn = he && onTop(he) ? g.building(he.perch.bid) : undefined;
    // 上っている物の奥行き（切って立てる物は、立っている所のいちばん近い切れ。手前の家や木に隠れる所では隠れる）。
    const onKey = (b: Building, x: number, y: number) => {
      const pc = this.piecesOf(b);
      if (!pc) return keyOf(b.x, b.y);
      let best = pc.at[0];
      for (const a of pc.at) if (Math.hypot(a.x - x, a.y - y) < Math.hypot(best.x - x, best.y - y)) best = a;
      return keyOf(best.x, best.y);
    };
    const kKey = kp ? Math.max(keyOf(kp.x, kp.y), kOn ? onKey(kOn, kp.x, kp.y) + 1 : -Infinity) : keyOf(kn.x, kn.y); // ほかの物と同じく、持ち上げる前の高さで並べる
    // 景色だけの時（これまでの早送り）は主人公を描かないので、抜かない。
    this.cutHero = kn.inside == null && !this.scenery;
    // 物（木・岩・墓石・廃墟）。
    const season = seasonOf(g.cal, g.clock.day);
    const props = g.world.props;
    // 世界じゅうの物をなめず、画面にかかるマスの物だけを見る（World.eachPropNear）。背の高い物は画面の外からも描くので、別の一覧から足す。
    // 番号の小さい順に並べ直し、描く順を世界じゅうをなめていた時と同じにする。
    let tp = this.tallProps;
    if (!tp || tp.of !== props || tp.count !== props.length) {
      const idx: number[] = [];
      for (let i = 0; i < props.length; i++) if (propMargin(props[i].kind) > PROP_MARGIN) idx.push(i);
      tp = this.tallProps = { of: props, count: props.length, idx };
    }
    const pick = this.propPick;
    pick.length = 0;
    const PM = PROP_MARGIN;
    g.world.eachPropNear(view.x0 - PM, view.y0 - PM, view.x1 + PM, view.y1 + PM, (i) => {
      if (propMargin(props[i].kind) <= PM) pick.push(i);
    });
    for (const i of tp.idx) pick.push(i);
    pick.sort((a, b) => a - b);
    const burnt = this.burntProps(g.world);
    for (let j = 0; j < pick.length; j++) {
      const i = pick[j];
      const p = props[i];
      if (!inView(p.x, p.y, propMargin(p.kind))) continue;
      let name: ModelName = p.kind as ModelName;
      let variant = p.variant;
      if (p.hidden) continue;
      // 切り株から生え直した若木は、育ちに応じて小さく描く（§33 の 32）。
      const young = p.kind === 'tree' && p.grow != null && p.grow < 1;
      if (p.kind === 'tree') {
        const tv = treeLook(g, p, season);
        if (tv < 0) { name = 'stump'; variant = 0; }
        else variant = tv;
      }
      if (p.kind === 'rock' && p.amount <= 0) continue;
      if (p.kind === 'herb' && p.amount <= 0) continue;
      if (p.kind === 'cliff') continue; // 崖は地面のテクスチャに描く（cliffpaint.ts）
      if (p.kind === 'stump') { name = 'stump'; variant = 0; }
      // 刑場の杭は、首が下ろされるまで首の載った姿で描く（首は弔える骨として g.remains にある。設計書 §51）。
      if (p.kind === 'execution' && variant === EX_POLE && g.remains.some((r) => r.head && Math.abs(r.x - p.x) < 0.5 && Math.abs(r.y - p.y) < 0.5)) variant = EX_POLE_HEAD;
      // 向きは歩けるマスで塞ぐ形と同じ（world.ts の propRot）。
      const angle = cam.angle + propRot(p, i);
      const sc = (PROP_SCALE[name] ?? 1) * (p.kind === 'tree' ? growScale(p.grow) : 1);
      const ruin = p.kind === 'ruin' || p.kind === 'townmark' ? burnt.get(i) ?? 0 : 0;
      if (p.kind === 'landing') { this.pushPier(list, p.x, p.y, propRot(p, i), sc, keyOf); continue; }
      const key = keyOf(p.x, p.y);
      // 人物を隠しうる背の高い物。手前にあって主人公を隠す物は、主人公の形に抜いて見せる。
      const occ = canHideHero(p.kind) && name !== 'stump';
      const see = occ && key > kKey;
      const casts = p.kind !== 'herb' && p.kind !== 'camp';
      // 木は風に揺れる（設計書 §10「木の揺れ」）。若木はよくしなり、枯れ木は硬い。切り株は揺れない。
      const flex = p.kind === 'tree' && name !== 'stump' ? (variant === 7 ? 0.45 : young ? 1.5 : 1) : 0;
      const markSite = p.kind === 'landmark' || p.kind === 'townmark' ? this.markSiteOf(g, i) : -1;
      list.push({ key, draw: () => {
        this.occluding = occ;
        this.markK = markSite >= 0 ? this.markOf.get(markSite) ?? 0 : 0;
        this.markA = markSite >= 0 ? this.markFade.get(markSite) ?? 0 : 0;
        this.drawModel(name, variant, p.x, p.y, angle, ruin, 1, 1, sc, see, false, flex && !this.wind.still ? this.wind.lean(p.x, p.y, flex) : 0);
        this.markK = 0;
        this.occluding = false;
      }, shadow: casts ? () => this.castShadow(name, variant, p.x, p.y, angle, ruin, 1, sc) : undefined });
      if (p.kind === 'townmark' && variant === MILL_VARIANT) this.pushMillWheel(list, p.x, p.y, propRot(p, i), keyOf, occ, kKey, ruin, markSite);
    }

    // 地面に散らした飾り（草むら・石・骨）と、調べられる壺・木箱（設計書 §10）。
    const DC = DECOR_CELL;
    this.decor.length = 0;
    // 開発中の見比べ用：window.__decorLevel = 'off' で地面の飾りを描かない（tools/screens/capture-place.mjs）。
    if (!(import.meta.env.DEV && decorOff()))
      for (let cy = Math.floor((view.y0 - 10) / DC); cy <= Math.floor((view.y1 + 10) / DC); cy++)
        for (let cx = Math.floor((view.x0 - 10) / DC); cx <= Math.floor((view.x1 + 10) / DC); cx++) decorIn(g.world, cx, cy, this.decor);
    for (const d of this.decor) {
      if (!inView(d.x, d.y, 10)) continue;
      // 水の中の大きな物（大岩・倒れ込んだ木）は法線も描く。描かないと下の水面の向きで照らされ、水の色に白く透ける。
      const flat = d.name !== 'boulder' && d.name !== 'snag' && d.name !== 'wetrock';
      list.push({ key: keyOf(d.x, d.y), draw: () => this.drawModel(d.name, d.variant, d.x, d.y, cam.angle + d.rot, 0, 1, 1, 1, false, flat) });
    }
    // 場面の物（倒れた騎士・逃げ遅れた者など。設計書 §15 の置き場所の決まり 2）。集落が建った所と、浄める前の花は見せない。
    // 覆われたかはマスごとに決まる（黒い水の溜まりは、これを頼りにマスを一つずつ一度だけ見る）。
    const covered = (x: number, y: number) => {
      const gi = g.world.cellOf(x, y);
      return g.world.ground[gi] === G_VILLAGE || g.world.nav[gi] === N_BUILDING || g.world.nav[gi] === N_WALL;
    };
    // 飢えた骸は弔える骨に移したので（miasma.ts の placeBones）、骨の方で描く。鴉は、ついばむ骸が運ばれるといなくなる。
    const starvedLeft = new Set<number>();
    for (const r of g.remains) if (r.starved) starvedLeft.add(r.starved.scene);
    // 疫病の塊の場所の、穢れの元の前の亡骸の山：塊が起きている間と討たれた後は、山が塊になったので描かない。
    // 起きる前は、近づくと山が息をするように上下する（気づける印。設計書 §51）。
    const ps = plagueHome(g), pst = ps ? g.siteState[ps.id] : undefined;
    const heapGone = !!ps && (!!lordOf(g, ps.id) || !!pst?.remains || !!pst?.calming || ps.purified || !!pst?.everPurified);
    const heapBreath = !!ps && !heapGone && Math.hypot(g.body.x - ps.sourceX, g.body.y - ps.sourceY) < HEAP_NOTICE;
    // 鳴り続ける鐘の場所：骸が鐘を背負って起き上がった後は、台は鐘のない姿にし、綱を握っていた骸は描かない（骸が鐘になった）。
    const ts = tollerHome(g), tst = ts ? g.siteState[ts.id] : undefined;
    const bellGone = !!ts && (!!lordOf(g, ts.id) || !!tst?.remains || !!tst?.calming || ts.purified || !!tst?.everPurified || !!tst?.lordKnown);
    g.world.sceneItems.forEach((it, i) => {
      if (it.thing === 'starved' || (it.on != null && !starvedLeft.has(it.on))) return;
      // 建物の場面の物（空の蔵・鐘の台・閉ざした家）は家の跡ほどの大きさなので、ほかの背の高い物と同じだけ外から描き始め、
      // 縁のどこかが集落に覆われたら隠す（塞ぐのをやめる world.ts と同じ決まり）。
      const shed = !!SOLID_SCENE_[it.thing];
      if (!inView(it.x, it.y, shed ? PROP_MARGIN : 20)) return;
      if (it.purified && !g.world.sites[it.site]?.purified) return;
      if (it.cleared) return; // 集落に覆われて片付いた物（建物と、鐘の台と共に片付いた綱を握る骸）
      if (shed ? g.world.shedCovered(it) : covered(it.x, it.y)) return;
      // 黒い水の溜まりは平たく広いので、真ん中だけでなく広がりのどこかに集落がかかっても隠す（村の土や家の床の上に溜まりが描かれる）。
      if (it.thing === 'blackwater' && somePoolCell(it.x, it.y, covered)) return;
      if (it.thing === 'shrouded' && ps && it.site === ps.id && heapGone) return;
      if (it.thing === 'forsaken' && ts && it.site === ts.id && bellGone && Math.hypot(it.x - tollerFrame(g, ts).x, it.y - tollerFrame(g, ts).y) < 40) return;
      if (it.thing === 'shrouded' || it.thing === 'boneheap' || it.thing === 'charred' || it.thing === 'forsaken') {
        // 亡骸と骨の山は人の亡骸と同じ大きさで描く（小物のモデルにすると、人と並べて縮んで見える）。布の亡骸は三人に一人が子ども。
        // 骨の山はどこから見ても同じ形なので、頭蓋がこちらを見る正面（0）でいつも描く。亡骸は積んだ物ほど向きが乱れる。
        // 鐘を鳴らし続けた者は、置いた向きのまま描く（綱を握る向きを world.ts で選んでいる）。
        const asLaid = it.thing === 'forsaken';
        const step = it.thing === 'boneheap' ? 0 : viewStep(worldStep(asLaid ? it.rot : it.rot + (it.z ? i * 2.4 : i * 0.7)), cam.angle);
        const sex = i % 2 ? 'm' : 'f', age = i % 3 === 0 ? 'child' : 'adult';
        // 疫病の塊になる山は、包みの二つに一つの頭の所で、白く濁った目が光る（夜でも気づける印。設計書 §51）。
        const eyes = it.thing === 'shrouded' && !!ps && it.site === ps.id && i % 2 === 0;
        const sp = it.thing === 'boneheap' ? boneHeapFigure(step) : it.thing === 'charred' ? charredFigure(sex, age, step) : it.thing === 'forsaken' ? forsakenFigure(sex, 'adult', step) : shroudFigure(sex, age, step, eyes);
        const breath = heapBreath && it.thing === 'shrouded' && it.site === ps!.id ? (Math.sin(this.now * 1.7 + i * 0.9) * 0.5 + 0.5) * 1.6 : 0;
        // 目の光る包みは、敵と同じく闇の中でも目が浮かぶように描く（飾りとして描くと、夜の暗さで目も沈んだ）。
        list.push({ key: keyOf(it.x, it.y) + (it.z ?? 0) * 0.01, draw: () => { this.figFoe = eyes; this.drawSprite(sp, it.x, it.y, (it.z ?? 0) + breath); this.figFoe = false; } });
        return;
      }
      const name: ModelName = it.thing === 'bones' ? 'bonebits' : 'relic';
      // とまった鴉は飛び立たず、ときどき首を下げて二度ついばむ（飛ぶのは敵の屍喰い鴉と、弔いで飛び去る時だけ）。拍子は鴉ごとにずらし、止めている間は止まる。
      // 主の骸に火が付くと、その場所の鴉は飛び去り、また穢れて主が立つまで戻らない（設計書 §51）。
      if (it.thing === 'crow' && it.site != null) {
        const ss = g.siteState[it.site], lit = ss?.remains?.pyre;
        if (lit != null) { if (lit < CROW_FLEE) list.push({ key: keyOf(it.x, it.y), draw: () => this.drawFleeingCrow(it, i, lit, cam.angle) }); return; }
        if (ss?.scorch?.length && !ss.remains && !sourceUp(g, g.world.sites[it.site])) return;
      }
      const peck = it.thing === 'crow' && pecking(this.peckT, i);
      const bare = it.thing === 'bellframe' && bellGone && it.site === ts!.id;
      const variant = it.thing === 'bones' ? i % 3 : peck ? RELIC.crowpeck : bare ? RELIC.bellframebare : RELIC[it.thing];
      if (it.thing === 'breach' || it.thing === 'charbeam' || shed || it.thing === 'crow') {
        // 破られた囲い・焼け落ちた梁・建物・とまった鴉は高さのある物なので、平たい小物と違い、陰をつけて影を落とす（平たく描くと暗い地面に沈む）。
        // 建物は人の背丈ほどあるので、背の高い物と同じく、手前で主人公を隠す時は主人公の形に抜いて見せる。
        // 鴉は骸と並べて読めるよう、モデルより一回り大きく描く（小さいと暗い地面の点にしか見えない）。
        const a = cam.angle + it.rot, key = keyOf(it.x, it.y), see = shed && key > kKey, sc = it.thing === 'crow' ? CROW_SCALE : 1;
        // 閉ざした家の寝床の骸は、家の壁と床の上に描く（別に並べると、家の床が骸の上に塗られる）。頭は寝床の奥の端。
        const bed = it.thing === 'barredhut' ? this.bedOf(it, i) : null;
        list.push({ key, draw: () => {
          this.occluding = shed;
          this.drawModel(name, variant, it.x, it.y, a, 0, 1, 1, sc, see);
          this.occluding = false;
          if (bed) this.drawBed(it, bed);
        }, shadow: () => this.castShadow(name, variant, it.x, it.y, a, 0, 1, sc) });
        return;
      }
      list.push({ key: keyOf(it.x, it.y), draw: () => this.drawModel(name, variant, it.x, it.y, cam.angle + it.rot, 0, 1, 1, 1, false, true) });
    });
    g.world.caches.forEach((c, i) => {
      if (!inView(c.x, c.y, 12) || !cacheShown(g, i)) return;
      const rot = (i * 2.399) % (Math.PI * 2);
      const ruin = burntAt(g.world, c.x, c.y) ? SCORCHED : 0;
      list.push({ key: keyOf(c.x, c.y), draw: () => this.drawModel(c.kind, g.cacheOpen[i] ? 1 : 0, c.x, c.y, cam.angle + rot, ruin, 1, 1, 1) });
    });

    // 穢れた祭壇（廃村は穢れの元。設計書 §51）。
    for (const s of g.world.sites) {
      if (hasSourceThing(s) || !inView(s.sourceX, s.sourceY, 40)) continue; // 穢れの元は、目印や聖堂の跡そのもの
      list.push({ key: keyOf(s.sourceX, s.sourceY), draw: () => this.drawModel('altar', 0, s.sourceX, s.sourceY, cam.angle, s.purified ? 0.5 : 0, 1, 1, PROP_SCALE.altar) });
    }
    // 騎手が駆け抜けた跡の火（設計書 §51）：篝火と同じ炎を小さく散らし、燃え尽きる前に細って消える。
    for (const f of g.flames) {
      if (!inView(f.x, f.y, 20)) continue;
      const left = 1 - f.t / f.life, sz = 0.8 * Math.min(1, f.t * 4) * Math.min(1, left * 3);
      const h = (f.x * 7 + f.y * 13) % 9;
      list.push({ key: keyOf(f.x, f.y), draw: () => { this.flame(f.x - 3, f.y, 0, ex.time + h, sz); this.flame(f.x + 3, f.y + 1, 0, ex.time + h + 2, sz * 0.8); } });
    }
    // 討たれた主の骸と、それを送る火、燃え尽きた後の焼け跡（設計書 §51）。焼け跡は、集落が建てば片付く。
    for (const s of g.world.sites) {
      const ss = g.siteState[s.id];
      const psc = s.special ? bossLook(s.special)?.scale ?? 1 : 1; // 薪と焼け跡は、主の大きさに合わせる
      for (const a of ss?.scorch ?? []) {
        if (!inView(a.x, a.y, 30) || covered(a.x, a.y)) continue;
        const sm = smolder(g, a);
        list.push({ key: keyOf(a.x, a.y) - 0.5, draw: () => {
          this.drawModel('lordpyre', 1, a.x, a.y, cam.angle + a.rot, 0, 1, 1, psc * PYRE_SCALE, false, true);
          if (sm > 0) this.drawEmbers(a, sm, ex.time, psc);
        } });
      }
      const rm = ss?.remains;
      if (rm && inView(rm.x, rm.y, 60)) this.pushLordRemains(g, s, rm, ex.time, list, keyOf);
    }

    // 廃村の瓦礫（漁り尽くすと低くなる）。
    g.world.piles.forEach((p, i) => {
      if (!inView(p.x, p.y, 30)) return;
      const spent = pileLeft(g, i) <= 0;
      const model: ModelName = p.kind === 'scrap' ? 'scrap' : p.kind === 'arms' ? 'arms' : 'rubble';
      const ruin = burntAt(g.world, p.x, p.y) ? SCORCHED : 0;
      list.push({ key: keyOf(p.x, p.y), draw: () => this.drawModel(model, spent ? 1 : 0, p.x, p.y, cam.angle + i * 1.3, ruin, 1, 1, 1.4) });
    });

    // 地面に落ちている物（縛った麻袋と、手前にこぼれた中身）。カメラを回しても中身が袋の陰に隠れないよう、
    // 世界に向きを固めず、いつも見る側へ中身を向ける。
    for (const d of g.drops) {
      if (this.scenery || !inView(d.x, d.y)) continue;
      const kind = DROP_KINDS.indexOf(dropAmount(d) ? dropMain(d) : 'equipment'); // こぼして見せるのは、いちばん多い物
      list.push({
        key: keyOf(d.x, d.y),
        // 日の影のない夜も地に着いて見えるよう、足元の小さな影も敷く。
        draw: () => { this.shadow(d.x, d.y, 4, 0.3); this.drawModel('drop', kind, d.x, d.y, 0, 0, 1, 1, 1); this.dropGlint(d.x, d.y, ex.time); },
        shadow: () => this.castShadow('drop', kind, d.x, d.y, 0, 0, 1, 1),
      });
    }

    // 骨（設計書 §19）。
    for (const r of g.remains) {
      const sv = r.starved;
      // 飢えた骸は場面の物だった時と同じく、早送りの景色でも描き、集落の土に覆われたら隠す。
      if ((this.scenery && !sv) || !inView(r.x, r.y) || (sv && covered(r.x, r.y))) continue;
      if (r.head) continue; // 杭に晒された首は、杭の姿で描く（下ろすと、根もとの骨として描く）
      // 飢えた骸は、場面の物だった時と同じ姿（置いた向き・男女と子ども）で描く（重ならない向きを world.ts で選んでいる）。
      const sp = sv ? starvedFigure(sv.scene % 2 ? 'm' : 'f', sv.scene % 3 === 0 ? 'child' : 'adult', viewStep(worldStep(sv.rot), cam.angle)) : bonesFigure(viewStep(worldStep(r.id * 2.4), cam.angle));
      list.push({ key: keyOf(r.x, r.y) - (sv ? 0 : 2), draw: () => this.drawSprite(sp, r.x, r.y) });
    }

    // 首切り役人は、起きる前から首切り台の前に跪いて自分の番を待っていて、遠くから見える（気づける印。設計書 §51）。
    for (const s of g.world.sites) {
      if (s.special !== 'gallows' || !inView(s.x, s.y, s.r)) continue;
      if (!headsmanWaits(g, s)) continue;
      const kn = headsmanKneel(g, s), sp = headsmanFigure(viewStep(worldStep(kn.a + Math.PI), cam.angle), 'kneel', 0);
      list.push({ key: keyOf(kn.x, kn.y), draw: () => { this.figFoe = true; this.drawSprite(sp, kn.x, kn.y); this.figFoe = false; } });
    }

    // 亡骸（運ばれている物は運び手の肩に。主人公が手作業の間は足元に下ろしている）。
    const laid = laidCorpse(kn) != null;
    for (const c of g.corpses) {
      // 早送りの景色では、亡骸（亡くなった主人公も）を描かない。人を描かないのと同じく、時が流れる間そこに残り続けて見えないように。
      if (this.scenery || g.flowing?.between || !inView(c.x, c.y)) continue;
      if (c.carrier === BODY_CARRIER && (kn.dead || kn.corpse !== c.id)) continue;
      const carried = c.carrier != null && !(laid && c.carrier === BODY_CARRIER);
      list.push({ key: keyOf(c.x, c.y) + (carried ? 1 : -1), draw: () => this.drawCorpse(g, c, carried) });
    }

    // 建てている途中の建物の脇の、運び込んだ資材の山（使うほど減る）。資材を運び込んでから建て始めるまでの間も積んでおく。
    const pushPile = (b: Building) => {
      if (!b.supplied || b.progress >= 1 || isWall(b.type)) return;
      const pile = this.piles.at(b, { world: g.world, buildings: g.buildings, building: (id) => g.building(id), scaffolded: pileScaffolded });
      const v = this.pileVariant(b), a = this.cam.angle + b.rot;
      if (v != null && inView(pile.x, pile.y)) list.push({ key: keyOf(pile.x, pile.y), draw: () => this.drawModel('buildpile', v, pile.x, pile.y, a, 0, 1), shadow: () => this.castShadow('buildpile', v, pile.x, pile.y, a, 0, 1, 1) });
    };
    // 建物。
    for (const b of g.buildings) {
      // 建てている間は、足場の外に離した資材の山（建物の中心から 120 ほど）も見えるうちは描く。
      // 建てる前の縄張りは建物の体の周りに張るので、体の端まで見えるうちは描く。
      if (!inView(b.x, b.y, TALL_MARGIN[b.type] ?? (b.supplied && b.progress < 1 ? 130 : b.evict || b.progress <= 0 ? 100 : 60))) continue;
      if (b.progress <= 0 && isWall(b.type)) {
        // まだ建て始めていない柵・石壁の区画は、線に杭を打って縄を張る（§6 の畑と同じ縄張り。画面に線を引くと、世界の外の印に見えた）。
        // 石壁へ建て替える区画は、立っている柵がもう線を示しているので張らない。
        // 門の区画は門柱の所まで張り、間は空ける（門へは先に道が着いているので、縄を渡すと人が縄を抜けて通る）。
        if (!this.wallOnLine(g, b)) {
          const seed = b.id & 15;
          if (!isGate(b.type)) this.pushRopeLine(list, { x: b.x, y: b.y, rot: b.rot, len: b.w, seed }, true);
          else {
            const post = (16 - GATE_POST) / 32 * b.w, len = b.w / 2 - post, ux = Math.cos(b.rot), uy = Math.sin(b.rot);
            for (const k of [-1, 1]) { const t = k * (post + len / 2); this.pushRopeLine(list, { x: b.x + ux * t, y: b.y + uy * t, rot: b.rot, len, seed: (seed + k + 16) & 15 }, true); }
          }
        }
        continue;
      }
      // まだ建て始めていない建物：立つ建物は柵と同じく建物の体（壁の立つ所）の四辺に杭を打って縄を張り、ほかは何も描かない
      // （透けたモデルの下書きは世界の外の印で、地面の染みにしか見えなかった。畑の縄は取り払う印（§6）なので、作る前の畑や墓地には張らない）。
      if (b.progress <= 0) {
        // 敷地の縁ではなく建物の体（壁の立つ所）を囲む：敷地の縁は戸口と資材の山の所を通り、縄が山や戸口に立つ人に掛かった。
        if (SCAFFOLDED.has(b.type)) { const r = bodyRect(b); for (const side of this.ropeSides(b, 0, r.x0 - b.x, r.y0 - b.y, r.x1 - b.x, r.y1 - b.y)) this.pushRopeLine(list, side, false); }
        pushPile(b);
        continue;
      }
      const key = keyOf(b.x, b.y) + (b.type === 'farm' ? -1e5 : 0);
      const see = key > kKey && !BUILD_DEFS[b.type].walkable;
      const occ = !BUILD_DEFS[b.type].walkable;
      const scaffold = this.scaffoldOf(b, ex.time);
      const pieces = this.piecesOf(b);
      if (pieces) {
        // 坂に立つ柵・石壁・踏み台は、切れごとにその所の地面に立て、その所の前後で並べる（render/pieces.ts）。
        const base = pieceBase(b.type)!;
        let top = -Infinity;
        pieces.at.forEach((at, p) => {
          const pk = keyOf(at.x, at.y);
          top = Math.max(top, pk);
          // 透けて描く間（建てている途中）は、継ぎ目を重ねない切れで描く（重ねた列だけ二度塗られて濃くなる。art/models.ts の pieceRange）。
          const look = () => {
            const lk = this.lookOf(g, b), tight = lk.alpha < 1, q = tight ? pieces.tight[p] : at;
            return { lk, q, v: pieceVariant(base, lk.variant, pieces.n, p, tight) };
          };
          list.push({ key: pk, draw: () => {
            const { lk, q, v } = look();
            this.occluding = occ;
            this.drawModel('wallpiece', v, q.x, q.y, this.cam.angle + b.rot, lk.ruin, lk.cut, lk.alpha, BUILDING_SCALE, pk > kKey && occ, false, 0, b.id);
            this.occluding = false;
          }, shadow: () => {
            const { lk, q, v } = look();
            this.castShadow('wallpiece', v, q.x, q.y, this.cam.angle + b.rot, Math.min(1, shownRuin(lk.ruin)), lk.cut, BUILDING_SCALE, lk.alpha);
          } });
        });
        // 体力の棒は、どの切れよりも後に描く（間の切れと一緒に描くと、手前の切れに隠れた）。
        list.push({ key: top + 0.5, draw: () => this.buildingExtras(g, b, ex.time) });
      } else list.push({ key, draw: () => {
        this.occluding = occ; this.drawBuilding(g, b, ex.time, see); this.occluding = false;
        if (scaffold > 0) this.drawScaffold(b, scaffold, see);
        if (b.trampledDay != null && !this.scenery) this.drawTrampled(g, b);
      // 崩れ落ちている間の影は、立っている間は傷んだ姿の影、沈み始めたら瓦礫の影（土煙の下なので、沈む姿の影までは作らない）。
      }, shadow: b.type === 'farm' ? undefined : () => {
        const lk = this.lookOf(g, b);
        this.castShadow(lk.model, b.type === 'chapel' ? lk.variant % 20 : lk.variant, b.x, b.y, this.cam.angle + b.rot, Math.min(1, shownRuin(lk.ruin)), lk.cut, BUILDING_SCALE, lk.alpha);
        // 足場も地面に影を落とす（柱と板の細い影）。
        if (scaffold > 0) { const sc = this.scaffoldLook(b); this.castShadow('scaffold', sc.variant, sc.x, sc.y, this.cam.angle + b.rot, 0, 1, 1, scaffold); }
      } });
      // 新しい柵の線にかかる畑の杭と縄（§6）：辺ごとに一枚の画像で焼く。
      // 外がカメラの向こうを向いた奥の辺は、畑の編み垣と穂の陰になるので、畑より先に描く（奥の辺のさらに奥に立つ人には縄がかぶらないが、
      // 畑は地面と同じく誰よりも先に描くので、ほかの置き方では編み垣の上に杭が立って見えた）。
      // 手前の辺は、画面の帯に切り分けて、帯ごとにその所の前後で描く（手前の縄は畑の中の人の足を隠す）。
      if (b.type === 'farm' && b.evict)
        for (const r of this.ropeSides(b, ROPE_OUT, -b.w / 2, -b.d / 2, b.w / 2, b.d / 2)) {
          const out = cam.flatY(r.x + Math.sin(r.rot), r.y - Math.cos(r.rot)) - cam.flatY(r.x, r.y); // 外向き（辺の向きを右へ回した向き）が画面の上へ向くか（向きなので、地面の高さを足さずに比べる）
          if (out < 0) {
            for (const q of this.ropeParts(r)) {
              const a = cam.angle + q.rot, v = ropeLineVariant(q.len, q.seed);
              list.push({ key: key - 1, draw: () => this.drawModel('ropeline', v, q.x, q.y, a, 0, 1), shadow: () => this.castShadow('ropeline', v, q.x, q.y, a, 0, 1, 1) });
            }
            continue;
          }
          this.pushRopeLine(list, r, false);
        }
      pushPile(b);
      // 一枚おきの石壁の内側の石段（§36）。壁が崩れれば石段も崩れる。
      if (b.progress >= 1 && stairWall(b)) {
        // 壁が崩れ落ちている間、石段は、壁が立っている間は傷んだ姿、沈み始めたら瓦礫の姿にする（石段の沈む姿までは焼かない）。
        //   急ごしらえで塞いだ壁の石段は、崩れたまま（上がれない）。
        const ruin = b.plug ? 1 : Math.min(1, shownRuin(this.lookOf(g, b).ruin));
        // 石段は、地面でなく隣の壁の切れの高さに立てる（上の端が通路に着く。上る者も同じ高さに描く：shownAloft）。
        for (const q of stairParts(pieces ? pieces.n : 1, stairOf(b).mid, b.rot, BUILDING_SCALE)) {
          const at = pieces ? pieces.at[q.wall] : b, z = cam.groundAt(at.x, at.y) - cam.groundAt(q.x, q.y);
          list.push({ key: keyOf(q.x, q.y), draw: () => this.drawModel(q.model, q.v, q.x, q.y, this.cam.angle + b.rot, ruin, 1, 1, BUILDING_SCALE, false, false, 0, undefined, z) });
        }
      }
    }

    // 大群の日の午後から夜明けまで、門の内側に足した篝火（§33 の 29）。
    if (!this.scenery && hordeEvening(g)) for (const p of hordeFires(g)) {
      if (!inView(p.x, p.y, 30)) continue;
      list.push({ key: keyOf(p.x, p.y), draw: () => this.drawModel('brazier', 0, p.x, p.y, cam.angle, 0, 1, 1, BUILDING_SCALE), shadow: () => this.castShadow('brazier', 0, p.x, p.y, cam.angle, 0, 1, BUILDING_SCALE) });
    }

    // 集落を守って倒れた騎士の剣（聖堂の前。§32）。
    for (const s of g.settlements) {
      if (s.fallen || !s.swords.length || !inView(s.x, s.y, 400)) continue;
      Keepsakes.swordSpots(g, s).forEach((p, i) => {
        if (!inView(p.x, p.y, 20)) return;
        const rot = 0.25 - i * 0.2;
        list.push({ key: keyOf(p.x, p.y), draw: () => this.drawModel('keepsword', 0, p.x, p.y, cam.angle + rot, 0, 1, 1, SWORD_SCALE), shadow: () => this.castShadow('keepsword', 0, p.x, p.y, cam.angle + rot, 0, 1, SWORD_SCALE) });
      });
    }

    // 人生と人生の間の早送りの景色では、どの集落も数字で進めていて人は動かないので、人影・獣・屍者は描かない（§33 の 32）。
    // これまでの早送り（§33 の 31）も、今の人を過去の景色に立たせないよう描かない。
    const lapsing = !!g.flowing?.between || this.scenery;
    // 代わりに、人の数に見合った淡い人影を、家と仕事場の間に行き交わせる（passersby.ts）。
    if (lapsing) {
      const dk = darkness(g.cal, g.clock), season = seasonOf(g.cal, g.clock.day);
      for (const s of g.settlements) {
        if (!inView(s.x, s.y, 500)) continue;
        const bs = g.bOf(s);
        let folk = g.rOf(s), people = folk.length;
        if (this.scenery) {
          // これまでの早送りでは、いまの住民ではなく、その年に建っていた家の数から人の数を見積もる（後に落ちた集落にも、栄えた年には人がいた）。
          if (s.fallen && (s.fallenDay ?? -Infinity) <= this.sceneryDay) continue;
          // いまの年（早送りの終わり）は、いまの住民の数。
          people = this.sceneryDay >= g.clock.day ? folk.length : bs.filter((b) => b.type === 'house' && !b.broken).length * 2;
          // 見た目は、その年にもう生まれていた人から借りる（主人公と、その年より後に生まれた人は過去の景色に立たせない）。
          const then = (r: Resident) => r.id !== g.heroRid && (r.bornDay ?? -Infinity) <= this.sceneryDay;
          folk = folk.filter(then);
          if (!folk.length) folk = g.residents.filter(then);
        } else if (s.fallen) continue;
        if (!folk.length) continue;
        for (const p of passersby(s, bs, people, ex.time, dk, season)) {
          if (!inView(p.x, p.y)) continue;
          const look = folk[p.look % folk.length].look;
          list.push({ key: keyOf(p.x, p.y), draw: () => {
            const sp = personFigure({ kind: 'plain', look, sick: false, mark: {}, armor: 0 }, 'walk', { frame: p.frame, step: viewStep(worldStep(p.heading), cam.angle) });
            this.drawSprite(sp, p.x, p.y, 0, PASSER_ALPHA * p.alpha);
          } });
        }
      }
    }
    // 住民。
    for (const r of g.residents) {
      if (lapsing || !r.alive || r.inside != null || r.id === g.heroRid || r.job === 'knight' || !inView(r.x, r.y)) continue;
      // 見張り台・石壁の上（登り降りの途中も）の者は、上っている建物より後に描く（§36）。
      // 登っている途中は自分の位置で前後を決める（梯子・石段が奥にあれば、台や壁に隠れる）。
      const pr = poseOf(g, r);
      const pe = pr ? g.watchPerch.get(r.id) : undefined;
      const on = pe && onTop(pe) ? g.building(pe.perch.bid) : undefined;
      const key = pr ? Math.max(keyOf(pr.x, pr.y), on ? onKey(on, pr.x, pr.y) + 1 : -Infinity) : keyOf(r.x, r.y);
      list.push({ key, draw: (pass) => { this.figTint = XRAY_ALLY; this.drawResident(g, r, ex, pass); this.figTint = null; }, figure: pr ? undefined : r });
    }

    // NPC の騎士。
    for (const n of g.npcs) {
      if (lapsing || n.gone || n.inside === PROWLING || !inView(n.x, n.y)) continue; // 獣の姿で出ている騎士の体はどこにもいない
      if (n.dead && n.actionT > 6) continue;
      list.push({ key: keyOf(n.x, n.y), draw: (pass) => { this.figTint = n.dead ? null : XRAY_ALLY; this.drawNpc(g, n, ex.time, pass); this.figTint = null; }, figure: n });
    }

    // アンデッド。
    for (const u of g.undead) {
      if (lapsing || !inView(u.x, u.y)) continue;
      // 倒れかけの者と、木の影に潜む枝絡み（近づくまで紛れている。設計書 §28）は輪郭を出さない。
      // 穢れの樹は、根の予兆が始まってから攻めている間だけ出す（動かず集落も襲わないので、遠くから居場所が透けると現れる驚きが消える）。
      const fa = u.kind === 'tree' ? (u.shown ?? 0) : 1;
      // 敵の赤い輪郭は、主人公か見張りが気づいている間だけ（設計書 §10。notice.ts）。
      const tint = u.deadT > 0 || u.lurk || fa <= 0 || !Notice.known(g, u) ? null : XRAY_FOE;
      list.push({ key: keyOf(u.x, u.y), draw: (pass) => { this.figTint = tint; this.figAlpha = fa; this.drawUndead(u, ex.time, pass); this.figTint = null; this.figAlpha = 1; }, figure: u });
    }
    // 地面に刺さって残る矢（§36）：刺さった所の奥行きで、建物や人に隠れる。
    if (!this.scenery) for (const f of g.fx) {
      if (f.kind !== 'arrow' || !arrowStuck(f) || !inView(f.tx!, f.ty!)) continue;
      list.push({ key: keyOf(f.tx!, f.ty!), draw: () => this.drawArrow(g, f) });
    }
    // 穢れの樹の根：狙われた者の足元から突き出るので、その者より手前に描く（設計書 §28）。
    for (const u of g.undead) {
      if (lapsing || u.kind !== 'tree' || u.deadT > 0 || u.rootX == null || !inView(u.rootX, u.rootY!)) continue;
      if (u.rootWarn == null && !((u.spikeT ?? 0) > 0)) continue;
      const rx = u.rootX, ry = u.rootY!;
      list.push({ key: keyOf(rx, ry) + 2, draw: () => {
        const st = viewStep(0, cam.angle);
        if (u.rootWarn != null) this.drawSprite(rootFigure(false, st, Math.floor(ex.time * 14)), rx, ry, 0, 1, false);
        else this.drawSprite(rootFigure(true, st), rx, ry, 0, Math.min(1, (u.spikeT ?? 0) * 4), false);
      } });
    }

    // 動物。
    for (const a of g.animals) {
      if (lapsing || !inView(a.x, a.y)) continue;
      list.push({
        key: keyOf(a.x, a.y),
        draw: (pass) => {
          if (!pass && a.state !== 'down') this.shadow(a.x, a.y, a.kind === 'rabbit' ? 3 : 6, 0.25, a);
          const pose = a.state === 'down' ? 'down' : a.state;
          const frame = Math.floor(a.anim);
          const st = this.facing.step(a, worldStep(a.heading), pose === 'walk' || pose === 'run', frame, this.now);
          const sp = animalFigure(a.kind, viewStep(st, cam.angle), pose, frame);
          if (!pass && g.bowAim?.animal === a.id && !this.photo) this.drawRim(sp, a.x, a.y, this.liftAt(a.x, a.y), 0, 1);
          if (!pass) this.drawSprite(sp, a.x, a.y);
          this.rememberCast(a, sp, pose !== 'down');
        },
        figure: a,
      });
    }

    // 主人公の体。
    const k = g.body;
    if (!lapsing && inView(k.x, k.y) && k.inside == null && (!k.dead || k.action === 'down') && !(g.lifeOver && k.dead && g.corpses.some((c) => c.rid === k.rid))) {
      list.push({ key: kKey, draw: (pass) => { this.figTint = XRAY_HERO; this.figHero = true; this.drawBody(g, ex.time, pass); this.figTint = null; this.figHero = false; }, figure: k });
      // 作業の間に地面に立てた松明は、主人公とは別の物として、その場所の奥行きで描く（主人公の透けた輪郭を付けない）。
      const pt = !lapsing && heroTorchLit(g) ? plantedTorch(k) : null;
      if (pt) list.push({ key: keyOf(pt.x, pt.y), draw: () => {
        this.shadow(pt.x, pt.y, 1.5, 0.3);
        this.drawSprite(plantedTorchFigure(viewStep(worldStep(k.facing), cam.angle), Math.floor(ex.time * 8)), pt.x, pt.y, 0);
      } });
    }
  }

  /** 亡骸：横たわる姿。運ばれている時は肩の上。起き上がる晩の亡骸からは、病んだ燐光が立ちのぼる。 */
  private drawCorpse(g: Game, c: Corpse, carried: boolean): void {
    // 討たれた屍騎士がまだ滑っている間は、その亡骸を描かない（滑り終えたら、倒れた姿と入れ替わる。drawUndead）。
    if (c.knight && g.undead.some((u) => u.corpse && u.deadT > 0 && (u.kbX != null || u.kbY != null))) return;
    const r = g.resident(c.rid);
    const step = viewStep(worldStep(c.id * 2.4), this.cam.angle);
    // 騎士は、授かった剣と鎧を着けたまま倒れている（剣と鎧は亡骸と共に葬る）。
    const sp = c.bones ? bonesFigure(step) : c.knight ? knightCorpseFigure(step) : r?.job === 'knight' ? knightFallenFigure(c.gear ?? Oath.CHAPEL_GEAR, step, !!c.infected) : r ? corpseFigure(r.look, step, !!c.infected) : null;
    if (!sp) return;
    if (!carried) this.shadow(c.x, c.y + 1, 7, 0.22);
    if (!carried && c.kept) this.drawSalt(c, sp, c.riseDay > g.clock.day);
    this.drawSprite(sp, c.x, c.y, carried ? 15 : 0, 1, false, carried ? 0.8 : 1);
    if (!carried && c.riseDay <= g.clock.day && !c.knight && !c.bones) {
      // 起き上がる日の亡骸：体から病んだ黄緑の燐光が、ゆっくり立ちのぼる。
      for (let k = Renderer.count(3, this.sinceLast(`rise:${c.id}`)); k > 0; k--) {
        this.motes.push({ x: c.x + Renderer.mid() * 7, y: c.y + Renderer.mid() * 3, z: 2 + Math.random() * 2, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: 4 + Math.random() * 4, life: 0, max: 1.6 + Math.random() * 1.2, kind: 'wisp' });
      }
    }
    // 近くでは名札（誰の亡骸か）。早送りの景色には出さない（文字は下の行だけ）。
    if (!carried && !g.flowing?.between && Math.hypot(g.body.x - c.x, g.body.y - c.y) < 90) {
      const name = corpseName(g, c);
      this.deferred.push(() => this.labelAt(c.x, c.y, 16, c.bones ? name : `${name}の亡骸`, '#c8c0a8'));
    }
  }

  /**
   * 墓守が撒いた塩（設計書 §41）：亡骸の体のすぐ外を、こぼした塩の細い筋が細長く囲む。
   * 粒は亡骸のスプライトのピクセルにそろえて一ピクセルずつ置き（点で描いた画像から浮かないように）、手で撒いたので筋は少し揺れ、
   * 三つほど途切れ、外に少しこぼれる。並びは亡骸ごとに決まる。光らないくすんだ灰白で、効いている晩ははっきり、効き終えたら薄く残る。
   */
  private drawSalt(c: Corpse, sp: Sprite, live: boolean): void {
    const ctx = this.ctx, k = this.cam.zoom;
    const s = this.cam.toScreen(c.x, c.y, 0);
    const dx = Math.round(s.x - sp.ax * k), dy = Math.round(s.y - sp.ay * k);
    const b = opaqueBounds(sp.tile);
    // 体の地面に触れている辺り（スプライトの下寄り）を中心に、体より 3 ピクセル外を囲む。
    const cx = (b.x0 + b.x1) / 2, cy = b.y0 + (b.y1 - b.y0) * 0.6;
    const rx = (b.x1 - b.x0) / 2 + 3, ry = Math.max(3, (b.y1 - b.y0) / 2 + 1.5);
    const cells = new Set<number>();
    const put = (i: number, j: number) => cells.add((j + 64) * 512 + (i + 64));
    const BUCKETS = 28;
    const steps = Math.ceil(Math.PI * 2 * Math.max(rx, ry) * 2);
    for (let n = 0; n < steps; n++) {
      const t = (n / steps) * Math.PI * 2;
      const bk = Math.floor((n / steps) * BUCKETS);
      const h = hash2(c.id, bk);
      if (h < 0.16) continue; // 途切れ
      // 筋のところどころは粒がまばら（こぼした塩のざらつき）。
      if (hash2(c.id * 7 + n, 3) < (h < 0.4 ? 0.5 : 0.15)) continue;
      const wob = h > 0.82 ? 1 : h < 0.26 ? -1 : 0; // 筋の揺れ（外へ・内へ一ピクセル）
      put(Math.round(cx + Math.cos(t) * (rx + wob)), Math.round(cy + Math.sin(t) * (ry + wob * 0.6)));
    }
    // 筋の外へこぼれた粒。
    for (let n = 0; n < 9; n++) {
      const t = hash2(c.id, n + 40) * Math.PI * 2, o = 1.5 + hash2(c.id, n + 60) * 2;
      put(Math.round(cx + Math.cos(t) * (rx + o)), Math.round(cy + Math.sin(t) * (ry + o * 0.6)));
    }
    ctx.fillStyle = live ? 'rgba(176,176,170,0.85)' : 'rgba(150,148,142,0.4)';
    for (const key of cells) {
      const i = (key % 512) - 64, j = Math.floor(key / 512) - 64;
      const x0 = Math.round(dx + i * k), y0 = Math.round(dy + j * k);
      ctx.fillRect(x0, y0, Math.round(dx + (i + 1) * k) - x0, Math.round(dy + (j + 1) * k) - y0);
    }
  }

  /**
   * 建ち上がった・崩れた建物を見つけて、土煙を上げる（§33 の 32 の続き。ふだんの遊びでも、早送りでも）。
   * 早送りの景色では一日が一瞬で過ぎるので、土煙を大きく長くして、増えたのを見落とさないようにする。
   * これまでの早送りで、その年に建っていた建物が現れた時も、建ち上がったものとして同じに上げる。
   */
  private trackBuilds(g: Game, time: number): void {
    const lapse = !!g.flowing?.between || this.scenery;
    // 早送りに入る・出る時は建物の一覧が入れ替わる（これまでの早送りの終わりには、その年の景色からいまの景色へ戻る）ので、
    // 土煙を上げずに記録し直す。
    if (lapse !== this.lapseLook) this.buildsReady = false;
    this.lapseLook = lapse;
    // 画面の外の建物には土煙を上げない（早送りでは遠くの集落も建つので、見えないパーティクルが溜まる）。
    const cam = this.cam, rx = cam.w / cam.zoom, ry = cam.h / cam.zoom;
    // 記録した姿は、フレームの番号×4 ＋ 建ち上がったか ＋ 壊れているか×2（フレームごとに作り直さず、書き換える）。
    const stamp = ++this.buildStamp, seen = this.builds;
    // 柵と石壁は輪ごとに一度に建つので、数を軽く数える。
    const rise: Building[] = [], fall: Building[] = [];
    let weight = 0;
    for (const b of g.buildings) {
      const done = b.progress >= 1, code = seen.get(b.id);
      seen.set(b.id, stamp * 4 + (done ? 1 : 0) + (b.broken ? 2 : 0));
      const prev = code != null, wasDone = prev && (code & 1) === 1, wasBroken = prev && (code & 2) === 2;
      if (done) this.sites.delete(b.id); // 建ち上がった物は、もう建てかけではない（画面の外で建っても。後で片付けられても土煙を上げない）
      if (!this.buildsReady || (isWall(b.type) && !lapse && !prev)) continue;
      if (Math.abs(b.x - cam.x) > rx || Math.abs(b.y - cam.y) > ry) continue;
      if (done && !b.broken && !wasDone) { rise.push(b); weight += isWall(b.type) ? 0.1 : 1; }
      // これまでの早送りでは建物は崩れない（昔の景色は壊れのない姿で描き、終わりにいまの姿へ戻るだけ）。
      else if (prev && b.broken && !wasBroken && !this.scenery) { fall.push(b); weight += isWall(b.type) ? 0.1 : 1; }
      if (!done && b.progress > 0) this.sites.set(b.id, b);
    }
    // 落ちた集落の建てかけは、崩れずに片付けられて消える（settlement.ts）。消えた所に、崩れた時と同じ土煙を上げる（崩れと合わせて BURST_MAX まで）。
    // 建物の並びを替えた時（早送りの出入り）は、記録し直すだけ。
    let gone = fall.length;
    for (const [id, b] of this.sites) {
      if (Math.floor((seen.get(id) ?? 0) / 4) === stamp) continue;
      this.sites.delete(id);
      if (!this.buildsReady || this.scenery || !g.settlement(b.sid)?.fallen || gone >= BURST_MAX) continue;
      if (Math.abs(b.x - cam.x) <= rx && Math.abs(b.y - cam.y) <= ry) { this.burst(b, lapse, true); gone++; }
    }
    if (!this.buildsReady) this.sites.clear();
    // 一度にたくさん変わった時（これまでの早送りを飛ばして、いまの景色に戻った時など）は、土煙を上げずに記録し直す。
    if (weight <= BURST_MAX) for (const b of rise) { this.builtAt.set(b.id, time); this.burst(b, lapse, false); }
    // 崩れは本当に起きたこと（早送りの出入りでは記録し直すので数えない）。集落が落ちて一度に崩れた時も、いくつかから上げる。
    for (const b of fall.slice(0, BURST_MAX)) this.burst(b, lapse, true);
    // 崩れ落ちる動きも、土煙と同じ数まで（集落が落ちて一度に崩れた時に、途中の画像を焼くのが重ならないように）。
    for (const [id, t] of this.fallAt) if (time - t > FALL_SEC) { this.fallAt.delete(id); this.fallSets.delete(id); this.fallPieces.delete(id); }
    // 崩れ落ちる途中の画像の置き場（stack.ts の MAX_FALL）を溢れさせないよう、沈んでいる途中の物も含めて、焼く組（一枚の画像か一切れ）の数で数える。
    // 収まらない物は、沈む姿を見せずに瓦礫になる（溢れると、まだ使う段の画像が押し出され、焼き直しを繰り返して沈まない）。
    let sets = 0;
    for (const n of this.fallSets.values()) sets += n;
    for (const b of fall.slice(0, BURST_MAX)) {
      // 沈み始めるまでの数フレーム（stack.ts の FALL_BAKE）に、沈んでいく姿を先に焼いておく（崩れるたびに描く所で焼くと、フレームが引っかかる）。
      const lk = buildingLook(g, b);
      const until = performance.now() + FALL_SEC * 1000;
      // 切って立てる物は、一枚の画像の建物の分（FALL_KEEP）を残して収まる時だけ切れのまま沈め、収まらなければ一枚の画像で沈める
      // （坂の壁一つで枠を使い切り、隣の見張り台が沈まずに瓦礫へ跳ばないように。一枚の画像で沈む短い間は、坂の手前で切られて見える）。
      const cut = this.piecesOf(b), pieces = cut && sets + cut.n <= FALL_SETS - FALL_KEEP ? cut : null, n = pieces ? pieces.n : 1;
      if (sets + n > FALL_SETS) continue;
      sets += n;
      this.fallAt.set(b.id, time);
      this.fallSets.set(b.id, n);
      this.fallPieces.set(b.id, pieces);
      if (import.meta.env?.DEV && this.control) continue; // 撮影時は現在の積雪段階だけをベイクする
      // 切って立てる物は切れごとに焼く。
      if (pieces) for (let p = 0; p < n; p++) for (const r of FALL_STEPS) prefetchFall('wallpiece', pieceVariant(pieceBase(b.type)!, lk.variant, n, p), this.cam.angle + b.rot, r, lk.cut, BUILDING_SCALE, until);
      else for (const r of FALL_STEPS) prefetchFall(lk.model, lk.variant, this.cam.angle + b.rot, r, lk.cut, BUILDING_SCALE, until);
    }
    for (const [id, code] of seen) if (Math.floor(code / 4) !== stamp) seen.delete(id);
    this.buildsReady = true;
    for (const [id, t] of this.builtAt) if (time - t > 3 || !seen.has(id)) this.builtAt.delete(id);
  }

  /** 建物の姿（崩れ落ちている途中なら、傷みを 1 を超える値にして、瓦礫の高さへ沈んでいく姿にする。stack.ts）。 */
  private lookOf(g: Game, b: Building): ReturnType<typeof buildingLook> {
    // 一つのフレームで、描く・影・石段と何度も引くので、フレームごとにキャッシュする。
    const memo = this.looks.get(b);
    if (memo && memo.frame === this.lookFrame) return memo.lk;
    const lk = this.lookOfRaw(g, b);
    this.looks.set(b, { frame: this.lookFrame, lk });
    return lk;
  }

  private lookOfRaw(g: Game, b: Building): ReturnType<typeof buildingLook> {
    const lk = buildingLook(g, b);
    // これまでの早送りでは建物は崩れない（落ちた集落の昔のコピーは、壊れた姿のまま）。
    const t = b.broken && !this.scenery ? this.fallAt.get(b.id) : undefined;
    if (t == null) return lk;
    if (this.now - t >= FALL_SEC) return lk;
    if (import.meta.env?.DEV && this.control) return { ...lk, ruin: fallingRuin(this.now - t, FALL_SEC) };
    // 切って立てる物は、どの切れも焼けている段まで下げる（切れ・影・石段が同じ段で沈む）。
    const pieces = this.piecesOf(b);
    if (pieces) {
      const base = pieceBase(b.type)!, a = this.cam.angle + b.rot;
      let r = fallingRuin(this.now - t, FALL_SEC);
      // どの切れも焼けている段まで下げる（一つの切れで下げたら、前の切れもその段で確かめ直す）。
      for (let prev = NaN; r !== prev;) {
        prev = r;
        for (let p = 0; p < pieces.n; p++) r = Math.min(r, bakedFall('wallpiece', pieceVariant(base, lk.variant, pieces.n, p), a, r, lk.cut, BUILDING_SCALE));
      }
      return { ...lk, ruin: r };
    }
    return { ...lk, ruin: bakedFall(lk.model, lk.variant, this.cam.angle + b.rot, fallingRuin(this.now - t, FALL_SEC), lk.cut, BUILDING_SCALE) };
  }

  /** 建物の足元に土煙のパーティクルを撒く。 */
  private burst(b: Building, lapse: boolean, fall: boolean): void {
    const wall = isLine(b.type), flat = b.type === 'farm' || b.type === 'graveplot';
    // 薄いパーティクルをたくさん重ねて、ひと続きの靄にする（濃いパーティクルを少し撒くと、建物を囲む玉の列に見えた）。
    // 柵や壁が崩れた時は、区画が小さくても多めに、屍者の頭より高く噴き上げる（破られたことが、群がる屍者に隠れないように）。
    const n = (wall ? (fall ? 17 : 5) : flat ? 12 : 34) * (lapse ? 1.4 : 1) * (fall ? 1.3 : 1);
    const big = lapse ? 1.5 : 1;
    const c = Math.cos(b.rot), sn = Math.sin(b.rot);
    for (let i = 0; i < n; i++) {
      // 土煙は壁の根元から上がり、外へ転がるように広がる。崩れた時は、真ん中へ落ちた壁から上へも噴き上がる。
      const side = Math.floor(this.random() * 4), along = this.random() - 0.5, inward = fall ? this.random() * 0.7 : this.random() * 0.25;
      const ex = side < 2 ? along : (side === 2 ? 0.5 : -0.5) * (1 - inward);
      const ey = side < 2 ? (side === 0 ? 0.5 : -0.5) * (1 - inward) : along;
      const lx = ex * b.w, ly = ey * b.d;
      // その辺の外向きに、少し揺らした向き（細長い柵でも、柵に沿わずに外へ広がる）。
      const out = [Math.PI / 2, -Math.PI / 2, 0, Math.PI][side] + (this.random() - 0.5) * 1.2, ox = Math.cos(out), oy = Math.sin(out);
      const sp = (10 + this.random() * 16) * big;
      this.motes.push({
        x: b.x + c * lx - sn * ly, y: b.y + sn * lx + c * ly, z: 1 + this.random() * 4,
        vx: (c * ox - sn * oy) * sp, vy: (sn * ox + c * oy) * sp, vz: (fall ? (wall ? 14 + this.random() * 18 : 6 + this.random() * 12) : 2 + this.random() * 6) * big,
        life: 0, max: (1.6 + this.random() * 1.6) * big, kind: 'build', k: fall ? 1 : 0,
      });
    }
  }

  /** 描く灯り。人を描かない早送りの景色では、人の持つ灯り（松明）を灯さない。 */
  private lightsOf(g: Game): LightSource[] {
    // 遠景でも、高い所の火や画面の外から届く光まで拾う。
    const all = import.meta.env?.DEV && this.control ? lightSources(g, false, this.cam.viewRect(400)) : lightSources(g);
    if (g.flowing?.between || this.scenery) {
      return all.filter((l) => !l.person);
    }
    // 石壁の石段と通路の上の主人公の灯りは、描く所（壁の切れの高さ）から。
    const kp = heroPose(g), shown = kp && this.heroShown(g);
    const out = shown && shown.z !== kp.z ? all.map((l) => (l.hero ? { ...l, z: l.z + shown.z - kp.z } : l)) : all;
    return out;
  }

  /** 足場の濃さ（0 なら描かない）。建てている間・増築の間は 1、建ち上がった後は少しの間で消える。 */
  private scaffoldOf(b: Building, time: number): number {
    if (!SCAFFOLDED.has(b.type) || b.broken) return 0;
    if ((b.progress > 0 && b.progress < 1) || b.upgrade) return 1;
    const t = this.builtAt.get(b.id);
    if (t == null) return 0;
    const linger = this.lapseLook ? 2 : 0.6;
    return Math.max(0, 1 - (time - t) / linger);
  }

  /**
   * 建てている建物の木の足場（設計書 §33 普請の見た目）。足場はボクセルのモデル（art/scaffold.ts）で、建物の大きさと
   * 建ち上がった高さから組み、建物と同じように焼いて描き、影も落とす。組むのはカメラから見える二面だけ（カメラを回すと組む面も替わる）。
   * 高さは、建ち上がった所よりひと段上までを段の刻みで決める（刻みごとに組み直す。板を置くのは上の二段だけなので、上を切るのでは足りない）。
   * 建物より後に描く（どれも手前の面の外にある）。
   */
  private scaffoldLook(b: Building): { variant: number; x: number; y: number } {
    const body = bodyRect(b);
    const hw = (body.x1 - body.x0) / 2, hd = (body.y1 - body.y0) / 2;
    const c = Math.cos(b.rot), sn = Math.sin(b.rot);
    // 体の中心（建物の手元の座標で b からずれている分を、建物の向きに回す）。
    const ox = (body.x0 + body.x1) / 2 - b.x, oy = (body.y0 + body.y1) / 2 - b.y;
    const x = b.x + c * ox - sn * oy, y = b.y + sn * ox + c * oy;
    // 手前の二面：壁の真ん中が画面のいちばん下に来る面と、その隣で次に下に来る面。
    const mids = [[0, -hd], [hw, 0], [0, hd], [-hw, 0]].map(([lx, ly]) => this.cam.flatY(x + c * lx - sn * ly, y + sn * lx + c * ly)); // 面の向きなので、地面の高さを足さずに比べる
    let near = 0;
    for (let i = 1; i < 4; i++) if (mids[i] > mids[near]) near = i;
    const corner = mids[(near + 1) % 4] >= mids[(near + 3) % 4] ? near : (near + 3) % 4;
    // 建て替えの間は、建て替えた後の姿の高さまで足場を組む（木の礼拝堂のまわりに石を積む。§55）。
    const full = this.modelTop(modelOf(b.upgrade ? { type: b.type, tier: b.upgrade.to } : b), b.variant);
    const done = b.upgrade ? 1 : Math.max(0, Math.min(1, b.progress));
    const top = Math.min(full + SCAFFOLD_ABOVE, Math.ceil((full * done + SCAFFOLD_ABOVE) / SCAFFOLD_LEVEL) * SCAFFOLD_LEVEL + 2);
    // 家ははしごだけで、いちばん手前の面に立てかける。はしごの丈は建ち上がった壁に合わせる（何もない所に立てかけない）。
    const house = b.type === 'house';
    const variant = scaffoldVariant({ hw, hd, top: house ? Math.max(14, Math.ceil((full * done + 6) / 4) * 4) : top, corner: house ? (near + 3) % 4 : corner, ladderOnly: house, hoist: HOISTED.has(b.type), seed: b.id & 15 });
    return { variant, x, y };
  }

  private drawScaffold(b: Building, k: number, see: boolean): void {
    const s = this.scaffoldLook(b);
    // 建物が主人公を透かして見せる時は、手前の足場も同じ形に抜く（板で主人公を隠さないように）。
    this.drawModel('scaffold', s.variant, s.x, s.y, this.cam.angle + b.rot, 0, 1, k, 1, see);
  }

  /** モデルの中身のいちばん上の高さ（世界の長さ。モデルの枠には上に余白があるので、中身から測ってキャッシュしておく）。 */
  private modelTops = new Map<string, number>();
  private modelTop(name: ModelName, variant: number): number {
    const key = `${name}:${variant}`;
    let h = this.modelTops.get(key);
    if (h == null) {
      const md = stackModel(name, variant, false);
      let top = 0;
      for (let i = 0; i < md.vox.length; i++) if (md.vox[i]) top = Math.max(top, Math.floor(i / (md.w * md.d)) + 1);
      h = top * BUILDING_SCALE;
      this.modelTops.set(key, h);
    }
    return h;
  }

  /** 資材の山の置き場所（pilespot.ts）。 */
  private piles = new PileSpots();

  /** 資材の山のモデルの番号（丸太と石。建て進むほど使って減る）。何も残っていなければ null。 */
  private pileVariant(b: Building): number | null {
    const cost = BUILD_DEFS[b.type].cost;
    const left = 1 - b.progress;
    const logs = cost.wood ? Math.ceil(PILE_LOGS * left) : 0, stones = cost.stone ? Math.ceil(PILE_STONES * left) : 0;
    return logs || stones ? buildPileVariant(logs, stones, b.id) : null;
  }

  /**
   * 夜に踏み荒らされた畑（設計書 §41）：屍者の引きずる足跡が、畑を斜めに横切って何筋か残る。
   * 筋の向きと数は畑ごとに決まる。次の日の終わりまで。
   */
  private drawTrampled(g: Game, b: Building): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom;
    {
      if (b.type !== 'farm' || b.trampledDay == null || g.clock.day - b.trampledDay > 1) return;
      const trails = 2 + Math.floor(fxHash(b, 1) * 2);
      for (let t = 0; t < trails; t++) {
        const a = fxHash(b, t + 3) * Math.PI;
        const off = (fxHash(b, t + 7) - 0.5) * b.w * 0.6;
        const ca = Math.cos(a), sa = Math.sin(a);
        const len = Math.max(b.w, b.d) * 0.6;
        for (let i = -4; i <= 4; i++) {
          const along = (i / 4) * len, side = off + (i % 2 ? 2.5 : -2.5);
          const s = cam.toScreen(b.x + ca * along - sa * side, b.y + sa * along + ca * side, 4);
          // 掘り返された明るい泥の足跡と、そばに折れて倒れた茎。
          ctx.fillStyle = 'rgba(118,96,68,0.9)';
          ctx.fillRect(Math.round(s.x - z), Math.round(s.y - 0.5 * z), 2 * z, 1.4 * z);
          if (fxHash(b, t * 9 + i + 40) > 0.45) {
            ctx.fillStyle = 'rgba(176,160,96,0.85)';
            ctx.fillRect(Math.round(s.x + 1.5 * z), Math.round(s.y + 0.5 * z), 2.5 * z, 0.8 * z);
          }
        }
      }
    }
  }

  /**
   * 倒した屍者の跡（設計書 §41）：骨は白っぽい欠片と頭骨、屍は黒ずんだ肉の塊と骨。
   * 次の日の片付く時刻が来たら、数秒で薄れて消える。欠片の並びは跡ごとに決まる。
   */
  private drawDebris(g: Game): void {
    if (!g.debris.length) return;
    const ctx = this.ctx, cam = this.cam, z = cam.zoom, view = cam.viewRect(0);
    const t = actionTime(g.clock);
    for (const d of g.debris) {
      if (!viewHas(view, d.x, d.y, 20)) continue;
      const k = g.clock.day > d.day ? clamp((d.clear - t) / 6, 0, 1) : 1;
      if (k <= 0 || cam.buried(d.x, d.y) > 0.5) continue; // 手前の台に隠れた欠片は、台の上に描かない
      const s = cam.toScreen(d.x, d.y, 0);
      const n = d.bone ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = fxHash(d, i) * Math.PI * 2, r = (2 + fxHash(d, i + 9) * 7) * z;
        const long = fxHash(d, i + 17) > 0.5;
        const col = d.bone || i % 2 ? '206,198,176' : '70,40,34';
        ctx.fillStyle = `rgba(${col},${0.9 * k})`;
        ctx.fillRect(Math.round(s.x + Math.cos(a) * r), Math.round(s.y + Math.sin(a) * r * 0.55), (long ? 3 : 1.5) * z, z);
      }
      if (d.bone) {
        // 頭骨：小さな白い塊に、黒い眼窩を二つ。
        ctx.fillStyle = `rgba(214,206,186,${k})`;
        ctx.fillRect(Math.round(s.x - 1.5 * z), Math.round(s.y - 1.5 * z), 3 * z, 2.5 * z);
        ctx.fillStyle = `rgba(30,26,24,${k})`;
        ctx.fillRect(Math.round(s.x - z), Math.round(s.y - 0.8 * z), 0.8 * z, 0.8 * z);
        ctx.fillRect(Math.round(s.x + 0.4 * z), Math.round(s.y - 0.8 * z), 0.8 * z, 0.8 * z);
      } else {
        // 崩れた肉：赤黒い小さな塊を三つ重ね、ぼろ布の切れ端を一つ。
        for (let i = 0; i < 3; i++) {
          const ox = (fxHash(d, i + 30) - 0.5) * 5 * z, oy = (fxHash(d, i + 33) - 0.5) * 2.5 * z;
          ctx.fillStyle = `rgba(${74 - i * 8},${40 - i * 4},${34 - i * 3},${0.9 * k})`;
          ctx.fillRect(Math.round(s.x + ox - z), Math.round(s.y + oy - 0.5 * z), (2 + i) * z, 1.5 * z);
        }
        ctx.fillStyle = `rgba(86,80,64,${0.8 * k})`;
        ctx.fillRect(Math.round(s.x + 2 * z), Math.round(s.y + z), 2.5 * z, z);
      }
    }
  }

  /** 世界の位置に、小さな名札を出す（文字のレイヤー）。 */
  private labelAt(x: number, y: number, z: number, text: string, color: string): void {
    const ctx = this.overlay;
    const s = this.cam.toScreen(x, y, z);
    ctx.font = this.pixelFont(true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const tw = Math.ceil(ctx.measureText(text).width);
    this.barRects.push(Math.round(s.x - tw / 2), Math.round(s.y) - 8 * this.up, tw + this.up, 9 * this.up); // 「話す」の札を重ねない
    ctx.fillStyle = '#050405';
    ctx.fillText(text, Math.round(s.x) + this.up, Math.round(s.y) + this.up);
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(s.x), Math.round(s.y));
  }

  /** see が真なら、主人公にかかる所を主人公の形に抜いて描く（人物の手前にあって人物を隠す物）。 */
  /** flat：法線マップを描かない（地面に散らした小さな飾り。下の地面と同じ上向きで照らす。描く回数を半分にする）。 */
  /** lean は風の傾き：根元（地面の点）を軸に、上へ 1 ピクセルごとに横へずらすピクセル（wind.ts）。 */
  /**
   * 水車小屋の水車（細かい粒の別の部品。art/landmarks.ts の millWheel）。小屋のモデルの軸の位置へ、小屋と同じ向きで立てる。
   * 前後は水車の位置で決める（小屋の南の壁より手前にある）。
   */
  private pushMillWheel(list: Drawable[], x: number, y: number, rot: number, keyOf: (x: number, y: number) => number, occ: boolean, kKey: number, ruin: number, markSite: number): void {
    const md = stackModel('townmark', MILL_VARIANT, false), s = PROP_SCALE.townmark, u = (MILL_WHEEL.x + 0.5 - md.w / 2) * s, v = (MILL_WHEEL.y + 0.5 - md.d / 2) * s;
    const ca = Math.cos(rot), sa = Math.sin(rot);
    const wx = x + u * ca - v * sa, wy = y + u * sa + v * ca, a = this.cam.angle + rot, key = keyOf(wx, wy);
    const see = occ && key > kKey;
    list.push({ key, draw: () => {
      this.occluding = occ;
      this.markK = markSite >= 0 ? this.markOf.get(markSite) ?? 0 : 0;
      this.markA = markSite >= 0 ? this.markFade.get(markSite) ?? 0 : 0;
      this.drawModel('millwheel', 0, wx, wy, a, ruin, 1, 1, 1, see);
      this.markK = 0;
      this.occluding = false;
    }, shadow: () => this.castShadow('millwheel', 0, wx, wy, a, ruin, 1, 1) });
  }

  /**
   * 渡し場の桟橋（art/landmarks.ts の ferryPierPart）。長い桟橋を一つの所で前後に並べると、カメラの向きによって、板の上を歩く人と板・杭の
   * どちらを手前に描くかが入れ替わる。人は板の高さに持ち上げずに描くので、板とその下は、人が上を歩く床として、畑と同じく地面のすぐ後に描く
   * （板を所ごとに分けて並べると、手前の板が、奥の板に立つ人の足を隠す）。そのため陸の上で板のすぐ奥に立つ人も板の上に描くが、
   * 桟橋のまわりは開けていて（world.ts の LANDING_CLEAR・地面の小物も空ける）、まれ。板の上に出る杭（と綱）は、杭ごとにその立つ所で前後を決める。
   * 影は全体の形で一度だけ落とす。
   */
  private pushPier(list: Drawable[], x: number, y: number, rot: number, sc: number, keyOf: (x: number, y: number) => number): void {
    const a = this.cam.angle + rot, ca = Math.cos(rot), sa = Math.sin(rot);
    // モデルの中の点を、描く向き（rot）と大きさで世界へ（game/footprint.ts の eachFootCell の逆）。
    const at = (mx: number, my: number) => {
      const u = (mx - PIER_W / 2) * sc, v = (my - PIER_D / 2) * sc;
      return { x: x + u * ca - v * sa, y: y + u * sa + v * ca };
    };
    PIER_BOXES.forEach(([x0, x1, y0, y1], v) => {
      if (v === 0) return;
      const c = at((x0 + x1) / 2, (y0 + y1) / 2);
      // 杭は立つ所（綱を結んだ杭は、綱でなく杭の所）で並べる。
      const post = PIER_TOPS[v - 2], k = post ? at(post[0] + 0.5, post[1] + 0.5) : null;
      list.push({
        key: k ? keyOf(k.x, k.y) : keyOf(x, y) - 1e5,
        draw: () => this.drawModel('landing', v, c.x, c.y, a, 0, 1, 1, sc),
        shadow: v === 1 ? () => this.castShadow('landing', 0, x, y, a, 0, 1, sc) : undefined,
      });
    });
  }

  /** z は、(x, y) の地面からの高さ（地面でなく隣の物の高さに立てる物：石段）。 */
  private drawModel(name: ModelName, variant: number, x: number, y: number, angle: number, ruin: number, cut: number, alpha = 1, scale = 1, see = false, flat = false, lean = 0, homeId?: number, z = 0): void {
    let b = getBaked(name, variant, angle, ruin, cut, scale);
    // カメラを回すと通る隣の向き（45° ＝ 2 刻みまで）を、止まっている間に先に焼いておく。落とし物はカメラを回しても同じ向きで描くので焼かない。
    // 雪の段の替わり目の間は、先に焼くと終われば要らない前の段の画像になるので、焼かない。
    if (this.prefetchNow && !this.snowFade && name !== 'scaffold' && name !== 'drop') {
      // 積むのは 20 フレームに 1 度（描く物は多いので、毎フレームキーを作らない。待ち行列は重なりを省く）。
      const step = (Math.PI * 2) / ANGLE_STEPS;
      for (const d of [-1, 1, -2, 2]) prefetchBaked(name, variant, angle + d * step, ruin, cut, scale);
    }
    const s = this.cam.toScreen(x, y, z);
    // 焼いた画像の 1 ピクセルはワールドの 1 単位なので、人物と同じ倍率で描く。
    const k = this.cam.zoom;
    const ctx = this.ctx;
    const dx = Math.round(s.x - b.ax * k), dy = Math.round(s.y - b.ay * k), dw = b.sw * k, dh = b.sh * k;
    // 画面に一ピクセルもかからない物は描かない。描く物を集める範囲（viewRect）は、画面の外から落ちる影や持ち上がった地面のために
    // 画面より広く、そこに入る物の多くは画面の外にある（傾ける時は、上ほど横へずれる分だけ広く見る）。
    const sl = Math.abs(lean) * dh;
    if (dx + dw + sl < 0 || dy + dh < 0 || dx - sl > ctx.canvas.width || dy > ctx.canvas.height) return;
    // 雪の段の替わり目には、新しい段の画像を、地面と同じ濃さで前の段の画像に重ねる（溶かし始める前は焼いておくだけ）。画面にかかる物だけ。
    const sf = this.snowFade;
    let nb: Baked | null = null;
    if (sf && name !== 'drop') {
      const got = bakedFor(name, variant, angle, ruin, cut, scale, sf.to);
      if (got === null) this.snowFadeMissing++;
      if (got && got !== b && sf.a) {
        // 透けて描く物は、重ねると濃くなるので重ねず、半ばで新しい段の画像に替える。坂で切った壁の切れも同じ
        // （継ぎ目で重ねた列だけ新しい雪が二度重なり、先に白くなる。art/models.ts の pieceRange）。
        if (alpha < 1 || name === 'wallpiece') { if (sf.a >= 0.5) b = got; }
        else nb = got;
      }
    }
    // 手前の持ち上がった台に隠れる下の方は描かない。切り口は画面の上で決まるので、傾ける前に切る（傾いた分だけ横に広く見る）。
    const edge = this.cam.buryEdge(x, y, z, Math.max(s.x - dx, dx + dw - s.x) + sl);
    if (this.occluding) this.xrayOcclude(b, dx, dy, dw, dh, lean, s.y, edge);
    if (edge) this.clipAbove(edge);
    if (lean !== 0) {
      // 根元の高さ（s.y）はそのままに、上ほど横へずらす（シーンと法線マップの両方を同じだけ）。
      ctx.save();
      ctx.transform(1, 0, -lean, 1, lean * s.y, 0);
      const nOn = this.normalsOn;
      if (nOn) { this.post.surfaces.lean = lean; this.post.surfaces.base = s.y; }
      this.drawModelAt(b, dx, dy, dw, dh, alpha, see, flat, lean, s.y, homeId);
      if (nb) this.drawOverlay(nb, dx, dy, dw, dh, alpha * sf!.a, see, flat, lean, s.y, homeId);
      if (nOn) this.post.surfaces.lean = 0;
      ctx.restore();
    } else {
      this.drawModelAt(b, dx, dy, dw, dh, alpha, see, flat, 0, 0, homeId);
      if (nb) this.drawOverlay(nb, dx, dy, dw, dh, alpha * sf!.a, see, flat, 0, 0, homeId);
    }
    if (edge) this.unclip();
  }

  /**
   * 雪の段の替わり目に、新しい段の画像を前の段の画像の上に重ねる。灯った窓は、重ねた画像で覆った分を描き足して、前の明るさに戻す
   * （窓ごと重ねると、窓の灯りが二重になって明るくなる。窓を描かずに重ねると、覆った分だけ暗くなる）。
   * 主人公にかかって形に抜く物は、抜いた所に窓の灯りがはみ出さないよう、描き足さない。
   */
  private drawOverlay(nb: Baked, dx: number, dy: number, dw: number, dh: number, a: number, see: boolean, flat: boolean, lean: number, by: number, homeId?: number): void {
    this.drawModelAt(nb, dx, dy, dw, dh, a, see, flat, lean, by);
    if (!nb.panes || homeId == null || !this.litHomes.has(homeId)) return;
    if (see && this.cutHero && this.coversHero(dx, dy, dw, dh, lean, by)) return;
    this.drawPanes(this.ctx, nb.panes, dx, dy, dw, dh, 1, nb.sw, nb.sh, a);
  }

  private drawModelAt(b: Baked, dx: number, dy: number, dw: number, dh: number, alpha: number, see: boolean, flat: boolean, lean = 0, by = 0, homeId?: number): void {
    const ctx = this.ctx;
    const panes = b.panes && homeId != null && this.litHomes.has(homeId) ? b.panes : undefined;
    const holed = see && this.cutHero && this.coversHero(dx, dy, dw, dh, lean, by);
    if (this.markK > 0 && this.normalsOn) this.drawMark(b, dx, dy, dw, dh, holed, lean, by);
    if (holed) {
      // 法線も同じ形を抜く（抜いた所から見える主人公の向きを残し、主人公として照らす）。
      if (this.normalsOn) {
        this.drawHoled(b, dx, dy, dw, dh, alpha, lean, by, 'normal', true);
        // drawNormal を通らないので、目印より手前の物として、ここで目印の形から抜く。
        if (alpha >= 0.5 && this.markK === 0 && this.markRects.length && this.overMark(dx, dy, dx + dw, dy + dh)) {
          this.drawHoled(b, dx, dy, dw, dh, 1, lean, by, 'erase', true);
        }
      }
      this.drawHoled(b, dx, dy, dw, dh, alpha, lean, by, this.ctx, false, panes);
      return;
    }
    if (!flat) this.drawNormal(b, dx, dy, dw, dh, alpha);
    if (alpha < 1) ctx.globalAlpha = alpha;
    b.color.draw(ctx, b.sx, b.sy, b.sw, b.sh, dx, dy, dw, dh);
    if (alpha < 1) ctx.globalAlpha = 1;
    if (panes) this.drawPanes(ctx, panes, dx, dy, dw, dh, alpha, b.sw, b.sh);
  }

  /** over：窓の上を濃さ over の画像で覆った後に描き足す（覆う前の明るさに戻る濃さで描く。覆った画像の窓が暗ければ、ほぼ元に戻る）。 */
  private drawPanes(ctx: Scene, panes: PaneMask[], dx: number, dy: number, dw: number, dh: number, alpha: number, sw: number, sh: number, over?: number): void {
    const kx = dw / sw, ky = dh / sh;
    for (const p of panes) {
      const light = this.paneLight[p.group];
      if (light <= 0) continue;
      ctx.globalAlpha = over == null ? alpha * light : (light * over) / (1 - light + light * over);
      p.src.draw(ctx, p.sx, p.sy, p.w, p.h, dx + p.ox * kx, dy + p.oy * ky, p.w * kx, p.h * ky);
    }
    ctx.globalAlpha = 1;
  }

  /** 法線マップに、物の形を同じ所へ描く（シーンに描く時だけ。上に重なった物の向きで上書きされる）。
   * 向きはアルファで混ぜない。混ぜると下の向きとの間の、どちらでもない向きになり、人物のフラグ（post.ts の isFigure）も外れて、
   * 避けている間の主人公（0.7）に日と月の光がかかり縁の光が消える。半分より濃ければ物の向き、薄ければ下の向きのまま。 */
  private drawNormal(src: Baked | Tile, dx: number, dy: number, dw: number, dh: number, alpha = 1, mark: 'person' | 'dead' | 'plain' | 'eyes' = 'person'): void {
    if (!this.normalsOn || alpha < 0.5) return;
    const surfaces = this.post.surfaces;
    surfaces.draw(src, dx, dy, dw, dh, 'normal', mark);
    if (this.markK === 0 && this.markRects.length && this.overMark(dx, dy, dx + dw, dy + dh)) {
      // 目印より手前に描いた物は、目印の形から抜く（手前の木や人まで明るくしないように）。
      surfaces.draw(src, dx, dy, dw, dh, 'erase', mark);
    }
  }

  /**
   * 穢れの元の目印（設計書 §59）を浮かせる場所を決め、目印の形のテクスチャを空にする。穢れの元が立っている場所だけ
   * （鎮まりかけ・浄化された場所では穢れの霧がかからないので、浮かせる物もない）。
   */
  private beginMarks(g: Game, time: number): void {
    this.markOf.clear();
    this.markRects.length = 0;
    this.markK = 0;
    this.markShape = null;
    // 明るさは穢れの元の鼓動（drawGlows・灯りの揺れと同じ）でゆっくり揺らし、生きた物でない不気味さを出す。0 にはしない（目印でないと読まれる）。
    this.markFade.clear();
    for (const st of g.world.sites) {
      const glow = sourceGlow(g, st); // 主の骸が燃える間に、穢れの元の光と一緒に弱まる（§51）
      if (glow <= 0) continue;
      this.markOf.set(st.id, 0.25 + 0.75 * breath(time, seedAt(st.sourceX, st.sourceY)));
      this.markFade.set(st.id, glow);
    }
  }

  /**
   * 物 i が目印なら、その場所の番号（目印でなければ -1）。目印は種類で決める：特別な場所の真ん中に立つ目印（§17）と、
   * 廃村の穢れの元になった町の目印（§51。遊んでいる間に落ちた集落では聖堂の跡）。祭壇は描く所で場所から分かる。
   */
  private markSiteOf(g: Game, i: number): number {
    const props = g.world.props;
    let mp = this.markProps;
    if (!mp || mp.of !== props || mp.count !== props.length) {
      const site = new Map<number, number>();
      for (const st of g.world.sites) {
        if (!markSource(st) && !litByShape(st)) continue; // 聖堂の跡は建物で、丸い光を灯す（近くの町の目印を明るくしない）
        let best = -1, bd = MARK_NEAR;
        props.forEach((p, j) => {
          const d = p.kind === 'landmark' ? Math.hypot(p.x - st.x, p.y - st.y) : p.kind === 'townmark' && st.source ? Math.hypot(p.x - st.sourceX, p.y - st.sourceY) : Infinity;
          if (d < bd) { bd = d; best = j; }
        });
        if (best >= 0) site.set(best, st.id);
      }
      mp = this.markProps = { of: props, count: props.length, site };
    }
    return mp.site.get(i) ?? -1;
  }

  /** 目印の形を、目印の形のテクスチャに描く。holed なら、目印の裏の主人公を見せる抜きと同じ形に抜く（抜いた所の主人公に灯さない）。 */
  private drawMark(b: Baked, dx: number, dy: number, dw: number, dh: number, holed: boolean, lean: number, by: number): void {
    // オフスクリーンに形を描いて色の所に鼓動の強さを書き（形はアルファに残る）、それから目印の形のテクスチャへ重ねる。
    // 目印の形のテクスチャの上で直に塗ると、四角に重なった別の場所の目印まで、この鼓動で塗り替えてしまう。
    const W = Math.ceil(dw) + 1, H = Math.ceil(dh) + 1;
    const p = this.post, cv = p.scratch('markTmp', W, H), c = p.shade;
    c.begin(cv);
    c.setTransform(1, 0, 0, 1, -dx, -dy);
    if (holed) this.drawHoled(b, dx, dy, dw, dh, 1, lean, by, c, true);
    else b.color.draw(c, b.sx, b.sy, b.sw, b.sh, dx, dy, dw, dh);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const v = Math.round(Math.min(1, this.markK) * 255);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    c.flush();
    const shape = p.target('mark', this.layerW, this.layerH);
    p.surfaces.markTarget(shape);
    this.markShape = shape.tex;
    p.surfaces.draw(cv, dx, dy, W, H, 'mark', undefined, this.markA);
    this.markRects.push(dx, dy, dx + dw, dy + dh);
  }

  /** 画面の四角が、このフレームに描いた目印のどれかに重なるか。 */
  private overMark(x0: number, y0: number, x1: number, y1: number): boolean {
    const r = this.markRects;
    for (let k = 0; k < r.length; k += 4) if (x0 < r[k + 2] && x1 > r[k] && y0 < r[k + 3] && y1 > r[k + 1]) return true;
    return false;
  }

  // ---- 物の裏の人物（設計書 §10） ----
  // 人物を描くたびにその姿を記録し、その後に描いた背の高い物のうち人物の四角にかかる物も記録する。描く順は奥から手前なので、
  // 人物より後に描いた物が「人物より手前の物」。最後に一人ずつ、姿と手前の物の形が重なる所（隠れた所）を小さなオフスクリーンで作り、
  // ポストプロセスの後、文字の下に輪郭と薄い塗りで描く。

  private beginXray(): void {
    this.figs.length = 0;
    this.occs.length = 0;
    this.heroParts.length = 0;
  }

  /** 姿の輪郭の画像（姿ごと・色ごとに一度だけ作る）：姿の外側の縁を XRAY_EDGE、中を XRAY_FILL の濃さで一色に塗る（edgeOnly なら縁だけ）。
   * 姿と同じ細かさで作り、まわりに 1 ピクセルの余白を付ける（縁は姿の 1 ピクセルの太さ。スプライトのピクセルより細い線は、ドット絵の上に重ねた別の線に見える）。 */
  private xraySprite(src: Tile, col: string, edgeOnly: boolean): Tile {
    let m = this.xraySprites.get(src);
    if (!m) this.xraySprites.set(src, (m = new Map()));
    const key = `${col}/${edgeOnly ? 'e' : 'f'}`;
    let c = m.get(key);
    if (c?.touch()) return c;
    const W = src.width + 2, H = src.height + 2;
    const shape = masks.allocate(W, H);
    shape.paint(x => {
      src.draw(x, 1, 1);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = col;
      x.fillRect(0, 0, W, H);
    });
    const edge = masks.allocate(W, H);
    edge.paint(x => {
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) shape.draw(x, ox, oy);
      x.globalCompositeOperation = 'destination-out';
      shape.draw(x, 0, 0);
    });
    c = masks.allocate(W, H);
    c.paint(x => {
      if (!edgeOnly) { x.globalAlpha = XRAY_FILL; shape.draw(x, 0, 0); }
      x.globalAlpha = XRAY_EDGE;
      edge.draw(x, 0, 0);
    });
    m.set(key, c);
    return c;
  }

  private xrayFigure(src: Tile, dx: number, dy: number, dw: number, dh: number): void {
    // 輪郭の画像の余白（姿の 1 ピクセル）の分だけ広げた四角で記録する。
    const px = dw / src.width, py = dh / src.height;
    const bury = this.buryCut;
    this.figs.push({ src, tint: this.figTint!, hero: this.figHero, alpha: this.figAlpha, x0: dx - px, y0: dy - py, x1: dx + dw + px, y1: dy + dh + py, hit: bury != null, clip: this.aloftClip, bury });
  }

  private xrayOcclude(b: Baked, dx: number, dy: number, dw: number, dh: number, lean = 0, by = 0, cut: number[] | null = null): void {
    const f = this.figs;
    let hit = false;
    // 傾いた物は、上の端のずれの分だけ横に広く見る。
    const top = lean * (by - dy), lx = dx + Math.min(0, top), rx = dx + dw + Math.max(0, top);
    // 台に隠れて描かない下の方は人物を隠さないので、切り口のいちばん低い所より下は見ない。
    let bot = dy + dh;
    if (cut) { let low = -Infinity; for (let i = 1; i < cut.length; i += 2) if (cut[i] > low) low = cut[i]; if (low < bot) bot = low; }
    for (let i = 0; i < f.length; i++) {
      const p = f[i];
      if (p.x0 >= rx || p.x1 <= lx || p.y0 >= bot || p.y1 <= dy) continue;
      p.hit = true;
      hit = true;
    }
    // この物は、ここまでに描いた人物（figs の前から upto 人）だけを隠す。
    if (hit) this.occs.push({ b, x0: dx, y0: dy, x1: dx + dw, y1: dy + dh, upto: f.length, lean, by, cut });
  }

  /** 隠れた所の輪郭はポストプロセスの後、文字の下に重ねる。隠す物のかかった人物だけを一人ずつ：オフスクリーンに手前の物の形を描き、その形の所だけ輪郭の画像を残してシーンに描画する。 */
  private endXray(o: Scene): void {
    const f = this.figs, oc = this.occs;
    if (!oc.length && !f.some((p) => p.bury != null)) return;
    const night = 1 - XRAY_NIGHT_DIM * this.frameDk; // 夜は暗さに合わせて弱める（闇の中で光って見えないように）
    for (let i = 0; i < f.length; i++) {
      const p = f[i];
      if (!p.hit) continue;
      const ox = Math.floor(p.x0), oy = Math.floor(p.y0);
      const W = Math.ceil(p.x1) - ox, H = Math.ceil(p.y1) - oy;
      const tmp = this.post.scratch('xray', W, H);
      const x = this.post.work;
      x.begin(tmp);
      // 手前の物の形（この人物より後に描いた物）。胸壁に隠れて描かなかった体の所には、輪郭も出さない。
      if (p.clip) {
        x.save();
        x.setTransform(1, 0, 0, 1, -ox, -oy);
        x.clip(p.clip);
        x.setTransform(1, 0, 0, 1, 0, 0);
      }
      let any = false;
      for (const q of oc) {
        const top = q.lean * (q.by - q.y0);
        if (q.upto <= i || q.x0 + Math.min(0, top) >= p.x1 || q.x1 + Math.max(0, top) <= p.x0 || q.y0 >= p.y1 || q.y1 <= p.y0) continue;
        // 台に隠れて描かなかった下の方は、人物を隠さない（シーンで切ったのと同じ折れ線の上だけ）。
        if (q.cut) { x.save(); x.clip(edgeRegion(q.cut, -1e5, -ox, -oy)); }
        if (q.lean !== 0) {
          // シーンに描いた時と同じだけ傾ける。
          x.save();
          x.transform(1, 0, -q.lean, 1, q.lean * (q.by - oy), 0);
          q.b.color.draw(x, q.b.sx, q.b.sy, q.b.sw, q.b.sh, q.x0 - ox, q.y0 - oy, q.x1 - q.x0, q.y1 - q.y0);
          x.restore();
        } else q.b.color.draw(x, q.b.sx, q.b.sy, q.b.sw, q.b.sh, q.x0 - ox, q.y0 - oy, q.x1 - q.x0, q.y1 - q.y0);
        if (q.cut) x.restore();
        any = true;
      }
      if (p.clip) x.restore();
      // 手前の持ち上がった台に隠れた所（足元から上へ）。
      if (p.bury) {
        x.fillStyle = '#000';
        x.fill(edgeRegion(p.bury, 1e5, -ox, -oy));
        any = true;
      }
      if (!any) continue;
      // その形の所だけ、輪郭の画像を残す（主人公は縁だけ：抜いた所から本当の姿が見えている）。
      x.globalCompositeOperation = 'source-in';
      this.xraySprite(p.src, p.tint, p.hero).draw(x, p.x0 - ox, p.y0 - oy, p.x1 - p.x0, p.y1 - p.y0);
      x.globalCompositeOperation = 'source-over';
      o.globalAlpha = night * p.alpha;
      x.flush();
      o.image(tmp.tex, 0, 0, W, H, ox, oy, W, H);
      o.flush();
    }
    o.globalAlpha = 1;
  }

  /** 傾ける前の座標で dx..dy+dh に描く物が、主人公のマスクの四角にかかるか（傾きの分だけ横に広く見る）。 */
  private coversHero(dx: number, dy: number, dw: number, dh: number, lean: number, by: number): boolean {
    const top = lean * (by - dy), lx = dx + Math.min(0, top), rx = dx + dw + Math.max(0, top);
    // マスクの余白（まわりを弱く抜く所）の分だけ広げて見る。
    for (const p of this.heroParts) {
      const mx = (HERO_FADE_PX + 2) * p.dw / p.src.width, my = (HERO_FADE_PX + 2) * p.dh / p.src.height;
      if (p.dx - mx < rx && p.dx + p.dw + mx > lx && p.dy - my < dy + dh && p.dy + p.dh + my > dy) return true;
    }
    return false;
  }

  /**
   * 主人公の姿のマスク（姿ごとに一度だけ作る。どちらも姿のまわりに HERO_FADE_PX + 2 ピクセルの余白を付ける）。
   * fade（色のテクスチャに使う）：姿を 1 ピクセル広げた所は 1 - HERO_VEIL、その外は HERO_FADE から外へ行くほど弱く抜く。
   * 抜いた所のすぐ外で物が元の濃さに戻ると、主人公を物の上に貼ったように見えるので、まわりをなじませる。
   * solid（法線マップに使う。混ぜないテクスチャなので濃さを持たない）：姿を 1 ピクセル広げた所をすっかり抜く。
   */
  private heroCut(src: Tile): { fade: Tile; solid: Tile } {
    let c = this.heroCuts.get(src);
    if (c?.fade.touch() && c.solid.touch()) return c;
    const sw = src.width, sh = src.height, M = HERO_FADE_PX + 2, W = sw + 2 * M, H = sh + 2 * M;

    // 姿のピクセルからのいちばん近い距離（縦横 1・斜め √2 の歩みで測る。行き帰りの 2 回なめる）。
    const d = new Float32Array(W * H).fill(Infinity);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (src.opaque(y * sw + x)) d[(y + M) * W + x + M] = 0;
    const R2 = Math.SQRT2;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let v = d[i];
        if (x > 0) v = Math.min(v, d[i - 1] + 1);
        if (y > 0) {
          v = Math.min(v, d[i - W] + 1);
          if (x > 0) v = Math.min(v, d[i - W - 1] + R2);
          if (x < W - 1) v = Math.min(v, d[i - W + 1] + R2);
        }
        d[i] = v;
      }
    for (let y = H - 1; y >= 0; y--)
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        let v = d[i];
        if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
        if (y < H - 1) {
          v = Math.min(v, d[i + W] + 1);
          if (x < W - 1) v = Math.min(v, d[i + W + 1] + R2);
          if (x > 0) v = Math.min(v, d[i + W - 1] + R2);
        }
        d[i] = v;
      }
    const fade = masks.allocate(W, H), solid = masks.allocate(W, H);
    const fi = fade.image(), si = solid.image();
    for (let i = 0; i < W * H; i++) {
      const k = d[i];
      // 斜めの隣（√2）までを「1 ピクセル広げた所」に入れる。
      const near = k < 1.5;
      fi.data[i * 4 + 3] = Math.round(255 * (near ? 1 - HERO_VEIL : k < HERO_FADE_PX + 1 ? HERO_FADE * (1 - (k - 1) / HERO_FADE_PX) : 0));
      si.data[i * 4 + 3] = near ? 255 : 0;
    }
    fade.put(fi);
    solid.put(si);
    c = { fade, solid };
    this.heroCuts.set(src, c);
    return c;
  }

  /** 画像をオフスクリーンに描き、主人公の形（heroCut）を抜いてからシーンに描画する。lean・by は drawModel の傾き。 */
  private drawHoled(part: Baked, dx: number, dy: number, dw: number, dh: number, alpha: number, lean: number, by: number, out: Scene | 'normal' | 'erase', clear: boolean, panes?: PaneMask[]): void {
    const ox = Math.floor(dx), oy = Math.floor(dy);
    const W = Math.ceil(dx + dw) - ox, H = Math.ceil(dy + dh) - oy;
    if (W <= 0 || H <= 0) return;
    // 法線マップ（clear）は混ぜない（drawNormal と同じ）：薄い物は描かず、濃い物はアルファなしで描く。
    if (clear) {
      if (alpha < 0.5) return;
      alpha = 1;
    }
    // オフスクリーンを広げると前の画像を解放する。先にシーンに描画し終えておく。
    this.post.scene.flush();
    const tmp = this.post.scratch('hole', W, H);
    const c = this.post.work;
    c.begin(tmp);
    c.globalAlpha = alpha;
    if (out === 'normal') c.fillRect(dx - ox, dy - oy, dw, dh);
    else part.color.draw(c, part.sx, part.sy, part.sw, part.sh, dx - ox, dy - oy, dw, dh);
    c.globalAlpha = 1;
    // ガラスと本体を合わせてから一度だけ抜き、窓の下でも主人公の見え方を揃える。
    // アルファは本体のピクセルにもう入っていて、シーンに描画する時に効くので、ガラスには掛けない（掛けると二重になる）。
    if (panes) {
      c.globalCompositeOperation = 'source-atop';
      this.drawPanes(c, panes, dx - ox, dy - oy, dw, dh, 1, part.sw, part.sh);
    }
    c.globalCompositeOperation = 'destination-out';
    // 主人公は傾けずに描いてあるので、物を傾ける前の座標へ戻して抜く（シーンでは out の傾きで、主人公の所へ来る）。
    // 色のテクスチャは、主人公の上に物の模様を残して主人公を半ば透かす（すっかり抜くと、主人公を物の手前に貼ったように見える）。法線マップは混ぜないので、すっかり抜く。
    c.setTransform(1, 0, lean, 1, -lean * by - ox, -oy);
    const M = HERO_FADE_PX + 2;
    for (const p of this.heroParts) {
      const px = p.dw / p.src.width, py = p.dh / p.src.height, cut = this.heroCut(p.src);
      // 胸壁に隠れて描かなかった体の所は抜かない（抜くと、見えない脚の形に手前の物が欠ける）。
      if (p.clip) { c.save(); c.clip(p.clip); }
      (clear ? cut.solid : cut.fade).draw(c, p.dx - M * px, p.dy - M * py, p.dw + 2 * M * px, p.dh + 2 * M * py);
      if (p.clip) c.restore();
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.flush();
    if (out === 'normal') this.post.surfaces.draw(part, dx, dy, dw, dh, out, undefined, 1, tmp);
    else if (out === 'erase') this.post.surfaces.draw(tmp, ox, oy, W, H, out);
    else out.image(tmp.tex, 0, 0, W, H, ox, oy, W, H);
  }

  private drawBuilding(g: Game, b: Building, time: number, see = false): void {
    const { model, variant, ruin, cut, alpha } = this.lookOf(g, b);
    this.drawModel(model, variant, b.x, b.y, this.cam.angle + b.rot, ruin, cut, alpha, BUILDING_SCALE, see, false, 0, b.id);
    this.buildingExtras(g, b, time);
  }

  /** 建物のモデルの上に描き足す物（鐘を先に焼く・炎・傷んだ時の体力）。 */
  private buildingExtras(g: Game, b: Building, time: number): void {
    const { model, variant, ruin, cut } = this.lookOf(g, b);
    // 聖堂の鐘の傾いた姿（設計書 §41）を、カメラが止まっている間に先に焼いておく（鳴り始めに焼くと、そのフレームが引っかかる）。
    if ((model === 'chapel' || model === 'woodchapel') && this.camStill && !this.snowFade && variant < 20) for (let f = 1; f <= 4; f++) prefetchBaked(model, variant + 20 * f, this.cam.angle + b.rot, ruin, cut, BUILDING_SCALE);
    // 篝火と見張り台の炎。
    if ((b.type === 'brazier' || b.type === 'watchtower') && !b.unlit && b.progress >= 1 && !b.broken && darkness(g.cal, g.clock) > 0.05) {
      // 見張り台の火は、台の角に立てた柱の先の火籠から上がる（台の床からではない）。灯りの点は籠の上の縁なので、炎の根元を少し下げて籠に沈める。
      const f = b.type === 'watchtower' ? towerFire(b) : b;
      this.flame(f.x, f.y, b.type === 'brazier' ? BRAZIER_FIRE_Z[b.variant === 1 ? 1 : 0] : TOWER_FIRE_Z - 2, time + b.id, b.type === 'brazier' ? (b.variant === 1 ? 1.9 : 1.4) : 1.1);
    }
    // 傷んだ建物の体力（近くにいる時だけ）。
    if (b.progress >= 1 && b.hp < b.maxHp && b.maxHp < 9000 && Math.hypot(g.body.x - b.x, g.body.y - b.y) < 140) {
      const s = this.cam.toScreen(b.x, b.y, 6);
      this.bar(s.x, s.y, 18 * this.cam.zoom, b.hp / b.maxHp, '#7a3b2a', b.broken ? '#3a3633' : '#9c8040', `b${b.id}`);
    } else if (b.progress >= 1 && b.maxHp < 9000) this.barGhost(`b${b.id}`, b.hp / b.maxHp);
  }

  /** 杭と縄の一辺を、画面の帯ごとにその所の前後で並べる（ropeStrips）。bothEnds：終わりの角の杭もこの辺で打つ。 */
  private pushRopeLine(list: Drawable[], r: RopeSide, bothEnds: boolean): void {
    const parts = this.ropeParts(r);
    parts.forEach((q, i) => this.pushRopePart(list, q, bothEnds && i === parts.length - 1));
  }

  /**
   * 杭と縄の一辺を、坂では短い辺に分ける（render/pieces.ts の ropeSplit）。一辺を一枚の画像で辺の真ん中の地面に描くと、坂の上では
   * 高い側が地面に沈み、低い側が浮いた。分けた辺は、それぞれ始めの角に杭を打ち、次の辺の杭に縄を結ぶ。
   */
  private ropeParts(r: RopeSide): RopeSide[] {
    const lift = this.cam.ground;
    if (!lift || !this.ground) return [r];
    // 分ける数は地面の高さが変わった時だけ測り直す（予定地の縄は毎フレーム描くので、辺ごとにキャッシュする）。
    if (this.ropeVer !== this.ground.liftGen) { this.ropeVer = this.ground.liftGen; this.ropeSplits.clear(); }
    const key = `${r.x},${r.y},${r.rot},${r.len}`;
    let k = this.ropeSplits.get(key);
    if (k === undefined) {
      if (this.ropeSplits.size > 4096) this.ropeSplits.clear();
      k = ropeSplit(lift, r.x, r.y, r.rot, r.len);
      this.ropeSplits.set(key, k);
    }
    if (k === 1) return [r];
    const ux = Math.cos(r.rot), uy = Math.sin(r.rot);
    return ropeSpans(r.len, k).map(([a, b], i) => {
      const t = (a + b) / 2 - r.len / 2;
      return { x: r.x + ux * t, y: r.y + uy * t, rot: r.rot, len: b - a, seed: (r.seed + i * 5) & 15 };
    });
  }

  /** 杭と縄の一辺ごとの分ける数と、それを測った地面の高さの回（Ground.liftGen）。 */
  private ropeSplits = new Map<string, number>();
  private ropeVer = -1;

  private pushRopePart(list: Drawable[], r: RopeSide, bothEnds: boolean): void {
    const a = this.cam.angle + r.rot, v = ropeLineVariant(r.len, r.seed, bothEnds);
    const draw = () => this.drawModel('ropeline', v, r.x, r.y, a, 0, 1), shadow = () => this.castShadow('ropeline', v, r.x, r.y, a, 0, 1, 1);
    for (const st of this.ropeStrips(r)) list.push({ key: st.key, draw: () => this.drawClipped(st.clip, draw), shadow: st.first ? shadow : undefined });
  }

  /** 建て始める前の柵・石壁 b の区画に、ほかの柵・石壁（建て替えられる前の柵や、その瓦礫）があるか。 */
  private wallOnLine(g: Game, b: Building): boolean {
    const s = g.settlement(b.sid);
    if (!s || b.ring == null) return false;
    const lv = wallLv(b, s);
    return g.bOf(s).some((o) => o !== b && o.ring === b.ring && o.progress > 0 && isWall(o.type) && wallLv(o, s) === lv);
  }

  /**
   * 四角の四辺に打った杭と縄。一辺ずつのモデル（art/ropeline.ts）。新しい柵の線にかかる畑（設計書 §6）と、建て始める前の建物に張る。
   * 四角は建物の真ん中からの（回す前の）x0..x1・y0..y1 で、out だけ外へ離す（畑は縁の編み垣と重ならないように離す）。
   */
  private ropeSides(b: Building, out: number, x0: number, y0: number, x1: number, y1: number): { x: number; y: number; rot: number; len: number; seed: number }[] {
    // 角は整数に丸める：辺の長さはモデルを組む時に整数に丸まるので、丸めないと辺の端が隣の辺の角の杭からずれる（建物の体は 2.5 刻みで端数が出る）。
    x0 = Math.round(x0 - out); y0 = Math.round(y0 - out); x1 = Math.round(x1 + out); y1 = Math.round(y1 + out);
    const hw = (x1 - x0) / 2, hd = (y1 - y0) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const c = Math.cos(b.rot), sn = Math.sin(b.rot);
    // 辺 i は角 i から角 i+1 へ（モデルの x の向き）。真ん中の位置と向き。
    const sides = [[0, -hd, 0, 2 * hw], [hw, 0, Math.PI / 2, 2 * hd], [0, hd, Math.PI, 2 * hw], [-hw, 0, -Math.PI / 2, 2 * hd]];
    return sides.map(([lx, ly, r, len], i) => ({ x: b.x + c * (mx + lx) - sn * (my + ly), y: b.y + sn * (mx + lx) + c * (my + ly), rot: b.rot + r, len, seed: (b.id * 7 + i * 5) & 15 }));
  }

  /**
   * 杭と縄の一辺を描く帯。辺が画面の横に寝ていれば一つ。そうでなければ辺を人の幅ほどの切れに分け、切れの境を画面に投影した所で
   * 画像を切る（画面の横に長い辺は縦の線で、縦に長い辺は縄の高さで測った横の線で）。端の帯は画面の外まで伸ばし、何も切り落とさない。
   */
  private ropeStrips(r: { x: number; y: number; rot: number; len: number }): { key: number; clip: number[] | null; first: boolean }[] {
    const cam = this.cam, ux = Math.cos(r.rot), uy = Math.sin(r.rot), h = r.len / 2;
    const at = (t: number, z = 0) => cam.toScreen(r.x + ux * t, r.y + uy * t, z);
    const a = at(-h), b = at(h);
    // 画面の高さの差（人物のピクセルの数）。
    const rise = Math.abs(b.y - a.y) / cam.zoom;
    if (rise < ROPE_STRIP) return [{ key: at(0).y, clip: null, first: true }];
    const n = Math.max(2, Math.ceil(r.len / ROPE_STRIP));
    const byX = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    // 境は偶数のピクセルに揃える（法線マップは半分の大きさなので）。ピクセルの途中で切ると、隣り合う帯がどちらも薄く描き、継ぎ目が透ける。
    const cut: number[] = [];
    for (let k = 1; k < n; k++) { const p = at(-h + (k * r.len) / n, byX ? 0 : ROPE_TIE); cut.push(2 * Math.round((byX ? p.x : p.y) / 2)); }
    // 切る値が小さい方から並ぶように（辺の始めが画面の右か下にあれば逆になる）。
    const rev = byX ? a.x > b.x : a.y > b.y;
    const lim = 1e6, out: { key: number; clip: number[] | null; first: boolean }[] = [];
    for (let k = 0; k < n; k++) {
      const i0 = rev ? n - 1 - k : k; // 切れの番号（辺の始めから）
      const lo = k === 0 ? -lim : (rev ? cut[n - 1 - k] : cut[k - 1]);
      const hi = k === n - 1 ? lim : (rev ? cut[n - 2 - k] : cut[k]);
      const key = at(-h + ((i0 + 0.5) * r.len) / n).y;
      out.push({ key, clip: byX ? [lo, -lim, hi, lim] : [-lim, lo, lim, hi], first: k === 0 });
    }
    return out;
  }

  /** 画面の四角 clip（x0, y0, x1, y1）の中だけに描く（色のテクスチャと法線マップの両方）。null なら切らない。 */
  private drawClipped(clip: number[] | null, draw: () => void): void {
    if (!clip) { draw(); return; }
    const path = new MaskPath();
    path.rect(clip[0], clip[1], clip[2] - clip[0], clip[3] - clip[1]);
    this.ctx.save();
    this.ctx.clip(path);
    const surfaces = this.normalsOn ? this.post.surfaces : null;
    surfaces?.clips.push(path);
    draw();
    surfaces?.clips.pop();
    this.ctx.restore();
  }

  /** 落とし物の目印：袋の口のあたりが、ときどき光る（遠目でも拾える物があると分かるように）。 */
  private dropGlint(x: number, y: number, time: number): void {
    const t = Math.sin(time * 3 + x);
    if (t < 0.7 || this.cam.buried(x, y) > 2) return; // 手前の台に隠れた落とし物は、台の上で光らせない
    const z = this.cam.zoom;
    // 袋はモデルの真ん中より少し左奥に立つ（scatter.ts の dropSack。手前と右に中身をこぼす分）。いつも見る側へ向けて描くので、画面の上でずらす。
    const p = this.cam.toScreen(x, y, 10), s = { x: p.x - 1.5 * z, y: p.y - 0.5 * z };
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(240,224,168,${Math.min(1, (t - 0.7) / 0.2)})`;
    ctx.fillRect(Math.round(s.x - z * 0.5), Math.round(s.y - z * 1.5), Math.ceil(z), Math.ceil(z * 3));
    ctx.fillRect(Math.round(s.x - z * 1.5), Math.round(s.y - z * 0.5), Math.ceil(z * 3), Math.ceil(z));
  }

  /**
   * 討たれた主の骸と、それを送る薪と火を奥行きの列に入れる（設計書 §51）。
   * 骸を囲む薪の枠は、奥の脇・骸・手前の脇と横木・炎の順に、それぞれの場所の奥行きで並べる（手前の薪に近づいた主人公の前後も合うように）。
   */
  private pushLordRemains(g: Game, s: Site, rm: LordRemains, time: number, list: Drawable[], keyOf: (x: number, y: number) => number): void {
    const cam = this.cam;
    const fire = pyreFire(rm);
    // 首切り役人の骸は、生きていた時と同じく色を変えずに描く（大きさは処刑場の丘の主の薪の枠のまま）。
    const headsman = headsmanSite(g, s);
    const look = rm.boss ? bossLook(rm.boss) : null, sc = look?.scale ?? 1;
    // 薪を積んだ割合（0..1）：主人公か、斬り合いで勝った騎士（npc.ts の duel）が積んでいる間に増え、火が付けば積み終えている。
    const ch = g.body.channel;
    const npc = g.npcs.find((n) => n.duel === s.id && (n.pyreT ?? 0) > 0);
    // 主のいない場所の火は骸がないので、積みかけて手を止めた木も残して見せる（何もない所に火に送る案内だけが出ないように）。
    const laid = Math.max(rm.bare ? 1 / 3 : 0, rm.pyre != null ? 1 : ch?.kind === 'pyre' && ch.id === s.id ? ch.t / ch.total : npc ? npc.pyreT! / PYRE_LIGHT_TIME : 0);
    const lifted = laid > 0;
    const char = rm.pyre != null ? Math.min(0.9, (rm.pyre / PYRE_TIME) * 1.2) : 0; // 燃えるほど薪が焦げる
    const a = cam.angle + rm.rot, msc = sc * PYRE_SCALE;
    // モデルの n の脇（y の小さい側）の外向き。画面で上（奥）にある脇を「奥」とする。
    const nx = Math.sin(rm.rot), ny = -Math.cos(rm.rot);
    const nFar = cam.toScreen(rm.x + nx, rm.y + ny).y < cam.toScreen(rm.x, rm.y).y;
    // 丸太は手前の脇から積む（奥の脇は骸に隠れるので、積み始めが見えない）。8 本の順：手前・奥・横木・横木・手前・奥・手前・奥。
    const ORDER = ['near', 'far', 'end', 'end', 'near', 'far', 'near', 'far'] as const;
    const logs = lifted ? Math.max(1, Math.min(8, Math.ceil(laid * 8))) : 0;
    const count = (k: string) => ORDER.slice(0, logs).filter((o) => o === k).length;
    const side = (n: boolean, c: number) => (c > 0 ? (n ? 1 : 4) + c : -1); // 型：n の脇 v2〜v4、s の脇 v5〜v7
    const vFar = side(nFar, count('far')), vNear = side(!nFar, count('near')), vEnd = count('end') > 0 ? 7 + count('end') : -1;
    const off = 22 * sc, far = nFar ? 1 : -1;
    const fx = rm.x + nx * off * far, fy = rm.y + ny * off * far, qx = rm.x - nx * off * far, qy = rm.y - ny * off * far;
    list.push({ key: keyOf(fx, fy), draw: () => {
      if (!lifted) return;
      this.shadow(rm.x, rm.y + 1, 22 * sc, 0.25);
      this.drawModel('lordpyre', 0, rm.x, rm.y, a, char, 1, 1, msc);
      if (vFar >= 0) this.drawModel('lordpyre', vFar, rm.x, rm.y, a, char, 1, 1, msc);
    } });
    if (!rm.bare) list.push({ key: keyOf(rm.x, rm.y), draw: () => { // 主のいない場所の火には骸がない
      if (!lifted) this.shadow(rm.x, rm.y + 1, 9 * sc, 0.22);
      // 飢えの獣の骸は、獣の倒れた姿（設計書 §51）。
      const rs = viewStep(worldStep(rm.rot), cam.angle);
      let sp: Sprite = famishedSite(g) === s ? famishedFigure(rs, 'down', 0, g.siteState[s.id]?.fed ?? 0) : plagueSite(g) === s ? plagueFigure(rs, 'down', 0) : riderSite(g) === s ? riderFigure(rs, 'down', 0) : wardenSite(g) === s ? wardenFigure(rs, 'down', 0) : tollerSite(g) === s ? tollerFigure(rs, 'down', 0) : ossuarySite(g) === s ? ossuaryFigure(rs, 'down', 0) : headsman ? headsmanFigure(rs, 'down', 0) : undeadFigure('sourcelord', rs, 'down', 0);
      if (look && !headsman) sp = tintSprite(sp, rm.boss!, look.tint, look.glow);
      const gone = rm.pyre != null ? clamp((rm.pyre - PYRE_TIME * 0.45) / (PYRE_TIME * 0.4), 0, 1) : 0;
      const z = lifted ? PYRE_BED_Z * sc : 0;
      if (gone >= 1) return;
      // 骸は暗い地面に沈むので、淡い灰の縁取りで形を見せる（狙いの金の縁とは色を分ける）。
      const ssc = famishedSite(g) === s || plagueSite(g) === s || riderSite(g) === s || wardenSite(g) === s || tollerSite(g) === s || ossuarySite(g) === s || headsman ? 1 : sc; // 獣と塊の骸はモデルごと大きい（引き伸ばすとピクセルがほかより粗くなる）
      this.drawRim(sp, rm.x, rm.y, z, z, ssc, 0.55 * (1 - gone), 'rgb(150,142,126)');
      this.drawSprite(sp, rm.x, rm.y, z, 1 - gone, false, ssc);
    } });
    if (vNear >= 0 || vEnd >= 0) list.push({ key: keyOf(qx, qy), draw: () => {
      if (vEnd >= 0) this.drawModel('lordpyre', vEnd, rm.x, rm.y, a, char, 1, 1, msc);
      if (vNear >= 0) this.drawModel('lordpyre', vNear, rm.x, rm.y, a, char, 1, 1, msc);
    } });
    if (fire <= 0) return;
    list.push({ key: keyOf(qx, qy) + 0.01, draw: () => this.drawPyreFire(rm, time, fire, sc) });
  }

  /**
   * 焼け跡に燻る燠：灰の中のあちこちが赤く、ゆっくり明るくなっては沈む。燠の場所は薪を組んだ枠の内側に、真ん中ほど多く決める（§15）。
   * k は燻りの強さ（miasma.ts の smolder）。
   */
  private drawEmbers(a: { x: number; y: number; rot: number }, k: number, time: number, sc: number): void {
    const ctx = this.ctx, zz = this.cam.zoom, c = Math.cos(a.rot), s = Math.sin(a.rot);
    const n = Math.round(14 * k * sc);
    for (let i = 0; i < n; i++) {
      // 真ん中寄り：二つの乱数の平均（三角の分布）で、枠の内側（長い向き ±22・短い向き ±14）に置く。
      const u = (hash2(i, 11) + hash2(i, 12) - 1) * 44 * sc, w = (hash2(i, 13) + hash2(i, 14) - 1) * 28 * sc;
      const glow = 0.5 + 0.5 * Math.sin(time * (0.9 + hash2(i, 15) * 1.4) + i * 2.3);
      if (glow < 0.25) continue;
      const p = this.cam.toScreen(a.x + c * u - s * w, a.y + s * u + c * w, 2);
      const big = hash2(i, 16) < 0.35 ? 2 : 1;
      ctx.fillStyle = glow > 0.8 ? `rgba(255,190,90,${k})` : `rgba(214,72,28,${0.9 * k})`;
      ctx.fillRect(Math.round(p.x - zz * big / 2), Math.round(p.y - zz / 2), zz * big, zz);
    }
  }

  /**
   * 主の骸を送る火。篝火と同じ炎（flame）を、大きくせずに薪の枠の内側へ散らして並べる。
   * 篝火の炎は細い縦の棒を重ねた形なので、大きくすると板に見え、列に並べると櫛の歯に見える。小さいまま散らすと、炎の群れに見える。
   * 炎の場所は枠の内側のマスから、真ん中ほど残りやすく選び（§15）、真ん中ほど高い。外形を真ん中のとがった山形にし、枠の長方形をなぞらせない。
   * 奥の炎から描き、手前の炎が重なる。
   * glow は夜の光（drawGlows）：炎ごとに小さな光を淡く重ねる（強く重ねると、炎の形が白い塊に埋もれる）。
   */
  private drawPyreFire(rm: LordRemains, time: number, fire: number, sc: number, k = 1, glow = 0): void {
    const cam = this.cam, c = Math.cos(rm.rot), sn = Math.sin(rm.rot);
    const spots: { x: number; y: number; sy: number; s: number; t: number }[] = [];
    const nu = Math.round(3 * sc), nw = Math.round(2 * sc);
    for (let i = -nu; i <= nu; i++)
      for (let j = -nw; j <= nw; j++) {
        const h = i * 31 + j;
        const du = (i + (hash2(h, 31) - 0.5) * 0.8) / (nu + 0.4), dw = (j + (hash2(h, 32) - 0.5) * 0.8) / (nw + 0.4);
        const env = Math.max(0, 1 - (du * du + dw * dw)); // 真ん中 1、四隅は 0（四隅に炎を置くと、夜の光で枠の長方形が浮く）
        if (hash2(h, 33) > 0.1 + 0.9 * env) continue;
        const x = rm.x + c * du * 24 * sc - sn * dw * 15 * sc, y = rm.y + sn * du * 24 * sc + c * dw * 15 * sc;
        spots.push({ x, y, sy: cam.toScreen(x, y).y, s: (0.7 + 1.5 * env * env) * (0.5 + 0.5 * fire), t: time + hash2(h, 34) * 9 });
      }
    spots.sort((p, q) => p.sy - q.sy);
    const z = PYRE_BED_Z * sc + 2;
    if (glow <= 0) { for (const f of spots) this.flame(f.x, f.y, z, f.t, f.s); return; }
    for (const f of spots) {
      const q = cam.toScreen(f.x, f.y, z + 4), r = cam.zoom * k * 7 * f.s, x = q.x * k, y = q.y * k;
      this.post.emission.halo(x, y, r, [255, 200, 120], 0.22 * glow, [0, 0, 0], 0.1 * glow);
    }
  }

  /** 主の骸に火が付いた時、骸の場所の鴉が羽ばたいて飛び去る（since は火が付いてからの秒）。 */
  private drawFleeingCrow(it: { x: number; y: number; site?: number }, i: number, since: number, camA: number): void {
    // 群れはその場所ごとに決めた一つの向きへ、まとまって飛び立つ（一羽ずつ別の向きに散ると、飛び去ったと読めない）。
    // 飛び立つ瞬間は鴉ごとに少しずらし、上がるほど大きく描く（空へ近づいて見える）。
    const t = Math.max(0, since - hash2(i, 3) * 0.3), p = Math.min(1, t / (CROW_FLEE - 0.3));
    const dir = hash2(it.site ?? 0, 5) * Math.PI * 2 + (hash2(i, 7) - 0.5) * 0.5;
    const d = p * p * 220, x = it.x + Math.cos(dir) * d, y = it.y + Math.sin(dir) * d;
    const sp = undeadFigure('crow', viewStep(worldStep(dir), camA), 'walk', Math.floor(since * 16 + i));
    this.drawSprite(sp, x, y, 3 + p * 110, 1 - clamp((p - 0.75) / 0.25, 0, 1), false, CROW_SCALE * (1 + p * 0.5));
  }

  /** ゲームのピクセルの格子に揃えた、地面に寝た輪（世界の中心 x・y、半径 r）。点は一つのピクセルの大きさで並べ、thick で太くする。 */
  private pixelRing(x: number, y: number, r: number, rgb: [number, number, number], a: number, thick = 1): void {
    if (r <= 0.5) return;
    const n = Math.max(12, Math.ceil(Math.PI * 2 * r / 0.7));
    const pts: [number, number][] = [];
    for (let t = 0; t < thick; t++) for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2, rr = r - t; pts.push([x + Math.cos(q) * rr, y + Math.sin(q) * rr]); }
    this.pixelDots(pts, rgb, a);
  }
  /** ゲームのピクセルの格子に揃えた、市松の点の面（世界の中心 x・y から半径 r の中で、inside が真の所）。 */
  private pixelFill(x: number, y: number, r: number, inside: (dx: number, dy: number) => boolean, rgb: [number, number, number], a: number, h = 0): void {
    const pts: [number, number][] = [];
    for (let dy = -Math.ceil(r); dy <= r; dy++) for (let dx = -Math.ceil(r); dx <= r; dx++) if (inside(dx, dy)) pts.push([x + dx, y + dy]);
    this.pixelDots(pts, rgb, a, true, h);
  }
  /** 世界の点を、画面のゲームのピクセル一つの四角に揃えて置く（同じピクセルに落ちる点は一つにする）。checker なら市松に間引く。h は地面からの高さ。 */
  private pixelDots(pts: [number, number][], rgb: [number, number, number], a: number, checker = false, h = 0): void {
    const z = this.cam.zoom, ctx = this.ctx, seen = new Set<number>();
    ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1)})`;
    for (const [wx, wy] of pts) {
      const s = this.cam.toScreen(wx, wy, h), ix = Math.round(s.x / z), iy = Math.round(s.y / z);
      if (checker && (ix + iy) % 2) continue;
      const key = ix * 100003 + iy;
      if (seen.has(key)) continue;
      seen.add(key);
      ctx.fillRect(ix * z, iy * z, z, z);
    }
  }

  /**
   * key ごとに、前に呼んだ時からの描く時間の進み（秒）。予兆の間に一定の割合でパーティクルを出す時に使う。
   * パーティクルの寿命と同じく止まっている間は進まない（止めている間に出した粒が、動かずに積もらないように）。
   * 間が空いた時（画面の外にいた・初めて呼んだ）は 0 にし、出しためた分を一度に吐き出さない。
   */
  private sinceLast(key: string): number {
    const last = this.lastSeen.get(key), now = this.liveT;
    this.lastSeen.set(key, now);
    if (this.lastSeen.size > 400) this.lastSeen.clear(); // 消えた主や亡骸の分をためこまない
    return last == null ? 0 : clamp(now - last, 0, 0.1);
  }
  /** 一秒あたり rate の割合で起きる出来事が、dt 秒の間に起きた数（ポアソン分布を、端数を乱数で丸めて近づける）。 */
  private static count(rate: number, dt: number): number {
    const n = rate * dt;
    return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  }
  /** -1〜1 の、真ん中に寄った乱数（二つの乱数の平均。予兆の粒を帯や扇の芯へ寄せ、一様に散らさない）。 */
  private static mid(): number {
    return Math.random() + Math.random() - 1;
  }
  /** 地面から跳ね上がる土の粒（x・y から、up の強さで）。 */
  private kickGrit(x: number, y: number, up: number, spread = 6, pale = false): void {
    this.motes.push({ x, y, z: 0.5, vx: Renderer.mid() * spread, vy: Renderer.mid() * spread, vz: up * (0.7 + Math.random() * 0.6), life: 0, max: 0.5 + Math.random() * 0.4, kind: 'grit', k: pale ? 1 : 0 });
  }

  private flame(x: number, y: number, z: number, t: number, size: number): void {
    const s = this.cam.toScreen(x, y, z);
    const ctx = this.ctx, zz = this.cam.zoom;
    for (let i = 0; i < 5; i++) {
      const f = Math.sin(t * 9 + i * 1.7) * 0.5 + 0.5;
      const h = (4 + f * 4) * size;
      const ox = (i - 2) * 0.9 * size;
      ctx.fillStyle = i % 2 ? `rgba(236,168,72,${0.75})` : `rgba(196,92,40,${0.8})`;
      ctx.fillRect(s.x + ox * zz - zz * 0.8, s.y - h * zz, zz * 1.6, h * zz);
    }
    ctx.fillStyle = 'rgba(250,220,150,0.9)';
    ctx.fillRect(s.x - zz, s.y - 3 * size * zz, zz * 2, 3 * size * zz);
  }

  /** スプライトの縁取り：スプライトの形を一ピクセルずつ四方へずらして、スプライトの後ろに置く。bz は台に隠れる切り口を測る高さ（drawSprite と同じ、水に沈めない高さ）。 */
  private drawRim(sp: Sprite, x: number, y: number, z: number, bz: number, scale: number, alpha = 1, color?: string): void {
    const s = this.cam.toScreen(x, y, z), k = this.cam.zoom * scale, ctx = this.ctx;
    const dx = Math.round(s.x - sp.ax * k), dy = Math.round(s.y - sp.ay * k), w = sp.tile.width * k, h = sp.tile.height * k;
    const rim = rimOf(sp.tile, color), o = Math.max(1, Math.round(k));
    // 手前の持ち上がった台に隠れた下の方には、縁も描かない（drawSprite と同じ切り口で。縁は一ピクセル外へはみ出すので、その分広く測る）。
    const edge = this.cam.buryEdge(x, y, bz, Math.max(sp.ax, sp.tile.width - sp.ax) * k + o);
    if (edge) this.clipAbove(edge);
    ctx.globalAlpha = 0.7 * alpha;
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rim.draw(ctx, dx + i * o, dy + j * o, w, h);
    ctx.globalAlpha = 1;
    if (edge) this.unclip();
  }

  /** flash：打たれた光。true は明るく重ねるだけ。0〜1 の数は打たれてからの残り（1 が打たれた瞬間）で、始めの一瞬は白く塗りつぶす（§38）。 */
  private drawSprite(sp: Sprite, x: number, y: number, z = 0, alpha = 1, flash: boolean | number = false, scale = 1, wade = true): void {
    // 手前の持ち上がった台に隠れる下の方は描かず、隠れた所は輪郭で見せる（xrayFigure）。
    // 橋の床の上に立つ者は、床の高さから測る（足元の地面から測ると、床より低い所で切られて、切り口の輪郭が出る）。
    const edge = this.cam.buryEdge(x, y, z + deckLift(this.bridgesShown, x, y), (sp.tile.width - sp.ax > sp.ax ? sp.tile.width - sp.ax : sp.ax) * this.cam.zoom * scale);
    if (edge) {
      this.buryCut = edge;
      this.clipAbove(edge);
      this.drawSpriteIn(sp, x, y, z, alpha, flash, scale, wade);
      this.unclip();
      this.buryCut = null;
      return;
    }
    this.drawSpriteIn(sp, x, y, z, alpha, flash, scale, wade);
  }

  /** 地面の下から這い出す者：スプライトを sink だけ沈め、足元の地面の線より下（まだ土の中の所）を描かない。 */
  private drawEmerging(sp: Sprite, x: number, y: number, sink: number, alpha: number, flash: number, scale: number): void {
    const deck = deckLift(this.bridgesShown, x, y);
    const ground = this.cam.toScreen(x, y, deck), s = this.cam.toScreen(x, y, deck - sink);
    const ctx = this.ctx, path = new MaskPath(), k = this.cam.zoom * scale;
    path.rect(0, 0, ctx.canvas.width, Math.round(ground.y));
    ctx.save(); ctx.clip(path);
    // 透かし（物陰の輪郭）には入れない：入れると、まだ土の中の下半身が物陰に隠れた体として輪郭で浮かぶ。
    // 法線マップは、人物のフラグでない色で自分で描く：フラグのままだと、灯りの側を向いた切り口がポストプロセスの「人物の縁の光」で一本の明るい線になる。
    const tint = this.figTint, was = this.normalsOn;
    this.figTint = null; this.normalsOn = false;
    this.drawSpriteAt(sp, s.x, s.y, k, alpha, flash);
    this.figTint = tint; this.normalsOn = was;
    if (was) {
      this.post.surfaces.clips.push(path);
      this.drawNormal(sp.tile, Math.round(s.x - sp.ax * k), Math.round(s.y - sp.ay * k), sp.tile.width * k, sp.tile.height * k, alpha, this.figFoe ? 'eyes' : 'plain');
      this.post.surfaces.clips.pop();
    }
    ctx.restore();
  }

  /**
   * 這い出す者の形の影に使う画像：sink だけ沈めて地面より上に出た体と、足元の土を一枚に重ねる（足元より下の行は捨てる）。
   * 影（figshadow.ts）は画像の行を足元からの高さとして地面へ倒すので、土の中の体まで影にしないよう、出た所だけにする。
   */
  private emergeCast(sp: Sprite, sink: number, soil: Sprite[]): Sprite {
    const body = sp.body ?? sp, s = Math.round(sink);
    let byBody = this.emergeCasts.get(body.tile);
    if (!byBody) { byBody = new Map(); this.emergeCasts.set(body.tile, byBody); }
    const key = `${s}:${soil.map((m) => this.tileId(m.tile)).join(',')}`;
    const hit = byBody.get(key);
    if (hit?.tile.touch()) return hit;
    const parts = [{ c: body.tile, ax: body.ax, ay: body.ay - s }, ...soil.map((m) => ({ c: m.tile, ax: m.ax, ay: m.ay }))];
    let x0 = 0, x1 = 1, y0 = -1;
    for (const p of parts) { x0 = Math.min(x0, -p.ax); x1 = Math.max(x1, p.c.width - p.ax); y0 = Math.min(y0, -p.ay); }
    const tile = figures.allocate(x1 - x0, -y0);
    tile.compose(parts.map(p => ({ tile: p.c, x: -x0 - p.ax, y: -y0 - p.ay })));
    const out: Sprite = { tile, ax: -x0, ay: -y0 };
    byBody.set(key, out);
    return out;
  }
  private tileId(c: Tile): number {
    let id = this.tileIds.get(c);
    if (id == null) this.tileIds.set(c, (id = this.nextTileId++));
    return id;
  }

  /** 這い出す者の足元の土：人物でなく地面の一部なので、透かしの輪郭にも、ポストプロセスの人物の縁の光にも入れない（縁の光が付くと、体と接する土の上端が一本の明るい線になる）。 */
  private drawSoil(sp: Sprite, x: number, y: number, scale: number): void {
    const s = this.cam.toScreen(x, y, deckLift(this.bridgesShown, x, y)), k = this.cam.zoom * scale;
    const tint = this.figTint, was = this.normalsOn;
    this.figTint = null; this.normalsOn = false;
    this.drawSpriteAt(sp, s.x, s.y, k, 1, false);
    this.figTint = tint; this.normalsOn = was;
    if (was) this.drawNormal(sp.tile, Math.round(s.x - sp.ax * k), Math.round(s.y - sp.ay * k), sp.tile.width * k, sp.tile.height * k, 1, 'plain');
  }

  /** 画面の折れ線 edge（buryEdge）より上だけに描く（シーンと法線マップの両方）。unclip で戻す。 */
  private clipAbove(edge: number[]): void {
    const path = edgeRegion(edge, -1e5, 0, 0), ctx = this.ctx;
    ctx.save(); ctx.clip(path);
    if (this.normalsOn) this.post.surfaces.clips.push(path);
  }

  private unclip(): void {
    if (this.normalsOn) { this.post.surfaces.clips.pop(); }
    this.ctx.restore();
  }

  private drawSpriteIn(sp: Sprite, x: number, y: number, z: number, alpha: number, flash: boolean | number, scale: number, wade: boolean): void {
    const s = this.cam.toScreen(x, y, z + deckLift(this.bridgesShown, x, y));
    const k = this.cam.zoom * scale;
    const ctx = this.ctx;
    // 水の中に立つ者は、浸かった深さだけ沈めて、水面より下を薄く透かし、水面に輪を描く（world.soakAt）。
    const soak = wade && z <= 0.01 && this.game ? this.game.world.soakAt(x, y) : 0;
    if (soak > 0.04) {
      const sink = Math.round(soak * WADE_SINK * k), wl = Math.round(s.y) - Math.round(WADE_LINE * k);
      if (sink > 0) {
        const W = ctx.canvas.width, H = ctx.canvas.height, cx = Math.round(s.x);
        // 水面の輪（脚のまわりの楕円）：奥の半分は体より先に、手前の半分は後に描く（脚が輪の中に立つ）。
        const px = Math.max(1, Math.round(k)), rx = Math.round((5 + 2 * soak) * k * Math.min(1, scale)), ry = Math.max(px, Math.round(rx * SQ * 0.55));
        this.wadeRing(cx, wl, rx, ry, px, alpha, true);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, wl); ctx.clip();
        this.drawSpriteAt(sp, s.x, s.y + sink, k, alpha, flash);
        ctx.restore();
        // 水面より下は、水の色に沈んで薄く透ける。
        ctx.save(); ctx.beginPath(); ctx.rect(0, wl, W, H - wl); ctx.clip();
        this.drawSpriteAt(sp, s.x, s.y + sink, k, alpha * 0.3, false, false);
        ctx.restore();
        this.wadeRing(cx, wl, rx, ry, px, alpha, false);
        return;
      }
    }
    this.drawSpriteAt(sp, s.x, s.y, k, alpha, flash);
  }

  /**
   * スプライトの上下のずれ（ワールドの高さ）：橋の桁の上なら持ち上げ、水に浸かっていれば沈める（drawSprite と同じ）。
   * スプライトの上に重ねる物（縁の光・名札・棒・運ぶ荷・傷）も、これだけずらしてスプライトに付いて行かせる。
   */
  private liftAt(x: number, y: number, z = 0, wade = true, scale = 1): number {
    let d = deckLift(this.bridgesShown, x, y);
    if (wade && z <= 0.01 && this.game) {
      const soak = this.game.world.soakAt(x, y);
      if (soak > 0.04) d -= soak * WADE_SINK * scale;
    }
    return d;
  }

  /** 水面の輪の半分（back は奥の上の弧、でなければ手前の下の弧）。点で描く（線を引くとぼやける）。 */
  private wadeRing(cx: number, cy: number, rx: number, ry: number, px: number, alpha: number, back: boolean): void {
    if (!this.wadeRings) return;
    const ctx = this.ctx;
    ctx.globalAlpha = (back ? 0.35 : 0.55) * alpha;
    ctx.fillStyle = back ? '#9fb4b2' : '#c4d4d0';
    for (let i = -rx; i <= rx; i += px) {
      const u = i / rx, o = Math.round((Math.sqrt(Math.max(0, 1 - u * u)) * ry) / px) * px;
      // 輪は途切れ途切れに（ずっとつながった線は、置いた輪っかに見える）。
      if (Math.abs(u) > 0.25 && Math.abs(u) < 0.45) continue;
      ctx.fillRect(cx + i, back ? cy - o : cy + o, px, px);
    }
    ctx.globalAlpha = 1;
  }

  /** スプライトを、画面の (sx, sy) を足元にして描く（drawSprite の中身）。 */
  private drawSpriteAt(sp: Sprite, sx: number, sy: number, k: number, alpha: number, flash: boolean | number, extra = true): void {
    const ctx = this.ctx;
    if (alpha < 1) ctx.globalAlpha = alpha;
    const dx = Math.round(sx - sp.ax * k), dy = Math.round(sy - sp.ay * k);
    if (!extra) { sp.tile.draw(ctx, dx, dy, sp.tile.width * k, sp.tile.height * k); ctx.globalAlpha = 1; return; }
    if (this.normalsOn) this.drawNormal(sp.tile, dx, dy, sp.tile.width * k, sp.tile.height * k, alpha, this.figFoe ? 'dead' : 'person');
    sp.tile.draw(ctx, dx, dy, sp.tile.width * k, sp.tile.height * k);
    if (this.figTint) this.xrayFigure(sp.tile, dx, dy, sp.tile.width * k, sp.tile.height * k);
    if (this.figHero) {
      // 主人公の形に抜くのは体だけ（振りの軌跡・松明の炎まで抜くと、振るたびに物が三日月形に欠ける）。体のスプライトも足元は同じ。
      const b = sp.body ?? sp;
      this.heroParts.push({ src: b.tile, dx: dx + (sp.ax - b.ax) * k, dy: dy + (sp.ay - b.ay) * k, dw: b.tile.width * k, dh: b.tile.height * k, clip: this.aloftClip });
    }
    if (typeof flash === 'number' && flash > 0.84) {
      // 打たれた最初の 0.03 秒ほど（1〜2 フレーム）：形のまま淡い白で覆う（ポストプロセスの光のにじみで膨らまないよう、真っ白にはしない）。
      // 長く白いままだと、のけぞりと火の粉が白に埋もれるので短くする（§44）。
      ctx.globalAlpha = alpha * 0.6;
      rimOf(sp.tile, 'rgb(226,218,200)').draw(ctx, dx, dy, sp.tile.width * k, sp.tile.height * k);
    } else if (flash) {
      ctx.globalCompositeOperation = 'lighter';
      const fl = typeof flash === 'number' ? flash / 0.84 : 1;
      ctx.globalAlpha = 0.5 * (typeof flash === 'number' ? fl * fl * 0.6 : 1);
      sp.tile.draw(ctx, dx, dy, sp.tile.width * k, sp.tile.height * k);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  private drawResident(g: Game, r: Resident, ex: RenderExtras, pass?: FigurePass): void {
    // 見張り台・石壁の上に上がっている守り手は、そこに描く。梯子・石段を登り降りしている間は、その途中に（§36）。
    const at = poseOf(g, r), e = g.watchPerch.get(r.id);
    const pr = at && e ? this.shownAloft(g, at, e.perch) : at;
    if (pr) {
      if (pass === 'shadow') return;
      // 登り降りの途中：梯子では台の方を向いて手足を動かし（拍子は上がった高さで決める）、歩く間は進む方を向く。
      const cl = climbLook(g, r);
      const climbing = !!cl, ladder = cl?.ladder ?? null;
      // 上では弓（矢が尽きたら石）を持つ。つがえる → 引き絞る → 放つ → 下ろす（石は 持ち上げる → 投げ下ろす）。
      const hold = Motion.holdOf(g, r);
      const af = climbing ? -1 : Motion.attackFrame(r, hold);
      // 打たれた直後は、のけぞる（地面と同じ。登り降りの途中と、弓を引く・石を投げる最中は止めない）。
      const hit = Motion.recoiling(r);
      const pose: PersonPose = ladder != null ? 'climb' : climbing ? 'stairs'
        : hold === 'bow' ? (af >= 0 ? 'aim' : hit ? 'bowHurt' : 'bowIdle')
        : hold === 'stone' ? (af >= 0 ? 'heave' : hit ? 'stoneHurt' : 'stoneIdle')
        : af >= 0 ? 'attack' : hit ? 'hurt' : 'idle';
      const frame = af >= 0 ? af : ladder != null ? Math.floor(ladder * 12) : climbing ? Math.floor(ex.time * 6) : 0;
      const st = this.facing.step(r, worldStep(cl ? cl.face : r.heading), climbing && ladder == null, frame, ex.time);
      if (pass === 'heading') return;
      const mark = { hurt: r.hp < 40, bandage: g.bandaged.get(r.id) === g.clock.day };
      // 踏み台の上で柵越しに突く者は、地面の守り手と同じく手の武器と盾か松明を持つ（§36）。
      const sp = !climbing && !hold && e?.perch.fence != null && Hands.armed(g, r, import.meta.env?.DEV && !!this.control)
        ? this.armedFigure(g, r, viewStep(st, this.cam.angle), af >= 0 ? 'attack' : hit ? 'hurt' : 'idle', frame, undefined, mark, ex.time)
        : personFigure(plainBody(r, mark), pose, { frame, step: viewStep(st, this.cam.angle), hold: climbing ? undefined : hold });
      if (e && onTop(e)) {
        // 台・壁の上では、胸壁より下の体を描かない（胸壁の内に立っているように見せる）。
        this.clipAloft(g, pr, e.perch);
        this.drawSprite(sp, pr.x, pr.y, pr.z, 1, r.hurtT > 0);
        this.unclipAloft();
      } else this.drawSprite(sp, pr.x, pr.y, pr.z, 1, r.hurtT > 0);
      // 頭上の物（運ぶ荷・体力・見守りの印）は、上でも描く所の頭の上に。
      this.drawOverhead(r, ex, pr.x, pr.y, pr.z);
      return;
    }
    if (!pass) this.shadow(r.x, r.y, r.age < 15 ? 3.5 : 5, 0.3, r);
    // 夜明けに人へ戻った人狼は、その場に倒れて眠っている（設計書 §28）。
    // 攻撃：溜め → 打つ → 振り抜く → 戻る。働く：振り上げる途中 → 振り上げ切る → 打つ → 跳ね返り（打つ瞬間に音と木屑。motion.ts）。
    const { pose, frame, hold } = Motion.groundPose(g, r);
    // 倒れ伏した者（§45）は、倒れた向きのまま描く（向きを毎フレーム追い直さない）。
    const st = pose === 'fallen' ? worldStep(r.heading) : this.facing.step(r, worldStep(r.heading), pose === 'walk', frame, ex.time);
    if (pass === 'heading') return;
    // 見張りの槍は、狙う相手の高さで突く向きを変える（低い敵へ斜め下・宙の鴉へ斜め上。§38）。
    const aim = pose === 'attack' && r.job === 'watchman' && !hold ? Motion.aimAt(g, r.x, r.y, r.heading, 40) : undefined;
    const mark = { hurt: r.hp < 40 && r.slumberT == null, bandage: g.bandaged.get(r.id) === g.clock.day };
    // 武器を手に立つ者（戦う・見張り・夜の夜番）は、主人公と同じ姿で、反対の手に丸盾か松明を持つ（hands.ts。§44）。
    const armedSp = !hold && (pose === 'idle' || pose === 'walk' || pose === 'attack' || pose === 'hurt') && Hands.armed(g, r, import.meta.env?.DEV && !!this.control)
      ? this.armedFigure(g, r, viewStep(st, this.cam.angle), pose, frame, aim, mark, ex.time) : null;
    const rsp = armedSp ?? personFigure(plainBody(r, mark), pose, { frame, step: viewStep(st, this.cam.angle), hold, aim });
    this.rememberCast(r, rsp, pose !== 'down' && pose !== 'fallen');
    if (pass) return;
    this.drawSprite(rsp, r.x, r.y, 0, 1, r.hurtT > 0);
    // 倒れ伏した者（§45）：体力バーの代わりに、起こされている間の手当ての進みを金色で。近くでは名を出す（誰が倒れているか）。
    if (r.down) {
      // 手当ての棒を出す間は、上の印と名札を棒の高さ（UI の格子を世界の高さに直した分）だけ上げる。
      const lift = r.down.raise > 0 ? (BAR_H * this.up) / this.cam.zoom + 1 : 0;
      if (r.down.raise > 0) { const s0 = this.cam.toScreen(r.x, r.y, 10); this.bar(s0.x, s0.y, 12 * this.cam.zoom, r.down.raise, LIFE_BG, '#e0c070'); }
      // 見守る印を出す時は、名札をさらに印の高さ（UI の格子で 8）の上へ積む。
      const marked = ex.tracked === r.id && !this.photo;
      if (Math.hypot(g.body.x - r.x, g.body.y - r.y) < 120) { const name = r.name; this.deferred.push(() => this.labelAt(r.x, r.y, 14 + lift + (marked ? ((8 + 2) * this.up) / this.cam.zoom : 0), `倒れた${name}`, '#e0a890')); }
      if (marked) this.trackMark(r.x, r.y, 12 + lift); // 追っている人の印は、倒れていても出す
      return;
    }
    this.drawOverhead(r, ex, r.x, r.y, this.liftAt(r.x, r.y));
  }

  /** 住民の頭上の物を、頭の上から積む（大人・子ども・老人で背丈が違う）：運ぶ荷 → 体力 → 見守りの印。(x, y, z) は描く足元。 */
  private drawOverhead(r: Resident, ex: RenderExtras, x: number, y: number, z0: number): void {
    if (this.photo) return; // 頭の上の印（運ぶ資源の箱・体力の棒・見守る人の三角）は、どれも遊ぶための印
    if (r.hp >= 60) this.barGhost(`r${r.id}`, r.hp / 100); // 棒を出さない間も覚えておく（棒が出る一撃の減りを淡く残す）
    // 印がなければ、高さを測るためだけの立ち姿を焼かずに済む。
    if (!r.carrying && r.hp >= 60 && ex.tracked !== r.id) return;
    let zt = z0 + residentTopOf(r) + 3;
    if (r.carrying) {
      const s = this.cam.toScreen(x, y, zt + 1);
      zt += 6;
      const col = r.carrying.res === 'wood' ? '#7a5a3a' : r.carrying.res === 'stone' ? '#8a8a84' : '#9c8040';
      this.ctx.fillStyle = col;
      this.ctx.fillRect(s.x - 2.5 * this.cam.zoom, s.y - 2.5 * this.cam.zoom, 5 * this.cam.zoom, 4 * this.cam.zoom);
    }
    if (r.hp < 60) {
      const s = this.cam.toScreen(x, y, zt);
      zt += (BAR_H * this.up) / this.cam.zoom + 1; // 棒の高さ（UI の格子）を世界の高さに直して、上の印を積む
      this.bar(s.x, s.y, 10 * this.cam.zoom, r.hp / 100, LIFE_BG, LIFE_FG, `r${r.id}`);
    }
    if (ex.tracked === r.id) this.trackMark(x, y, zt + 1);
  }

  /** 見守っている人の頭上の印（下向きの小さな三角）。 */
  private trackMark(x: number, y: number, z0: number): void {
    const s = this.cam.toScreen(x, y, z0);
    // 頭上の棒と同じく UI の格子で描く：暗い縁取りの下向きの三角（幅 11・9・7・5・3・1）と、上の段の明るい照り。
    this.deferred.push(() => {
      const ctx = this.overlay, u = this.up, cx = Math.round(s.x / u), top = Math.round(s.y / u) - 8;
      this.barRects.push((cx - 6) * u, top * u, 13 * u, 8 * u); // 「話す」の札を重ねない
      ctx.fillStyle = '#09080a';
      for (let k = 0; k < 8; k++) { const h = 6 - Math.max(0, k - 1); ctx.fillRect((cx - h) * u, (top + k) * u, (2 * h + 1) * u, u); }
      for (let k = 0; k < 6; k++) { const h = 5 - k; ctx.fillStyle = k ? '#c8a860' : '#ecd28c'; ctx.fillRect((cx - h) * u, (top + 1 + k) * u, (2 * h + 1) * u, u); }
    });
  }

  /**
   * 主の予兆と打つ姿を、予兆の外で一つずつ先に焼く（今の向きの分）。予兆の姿は溜めていく何枚もの絵なので、
   * 予兆が始まってから焼くと、読ませたい瞬間にモデルを作る時間（一枚で数十ミリ秒）が重なり、フレームが引っかかる。
   * ブラウザの手の空いた時に焼き、空かなければ待ちきった所で焼く（引っかかるとしても、予兆の外の一度だけにする）。
   */
  private warmTelegraphs(u: Undead, step: number, fed: number): void {
    const list = TELEGRAPH_POSES[u.form ?? 'lord'];
    if (!list || this.warmPending) return;
    // 同じ姿でも、特別な場所の主は色が、飢えの獣は食べた数で腹が違う。
    const who = `${u.form ?? 'lord'}:${u.boss ?? ''}:${fed}:${step}`;
    if (this.warmed.has(who)) return;
    const next = list.find(([p, f]) => !this.warmed.has(`${who}:${p}:${f}`));
    if (!next) { this.warmed.add(who); return; } // 焼き終えた向きは、次から並びを調べない
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o: { timeout: number }) => number }).requestIdleCallback;
    if (!idle) return;
    this.warmPending = true;
    idle(() => {
      this.warmPending = false;
      const [p, f] = next;
      this.warmed.add(`${who}:${p}:${f}`);
      beginFrame(1);
      this.undeadLook(u, step, p, f, fed);
    }, { timeout: 400 });
  }

  /** 敵の姿のスプライト（系統と特別な場所の色まで含めて）。p・f は姿と絵の番号（系統のない者は undeadFigure の姿）。 */
  private undeadLook(u: Undead, st: number, p: string, f: number, fed: number): Sprite {
    const rr = u.rid != null ? this.game?.resident(u.rid) : undefined;
    const s = u.form === 'headsman' ? headsmanFigure(st, p, f) : u.form === 'ossuary' ? ossuaryFigure(st, p, f) : u.form === 'toller' ? tollerFigure(st, p, f) : u.form === 'warden' ? wardenFigure(st, p, f) : u.form === 'rider' ? riderFigure(st, p, f)
      : u.form === 'plague' ? plagueFigure(st, p, f) : u.form === 'famished' ? famishedFigure(st, p, f, fed)
      : rr && u.kind !== 'deadknight' ? risenFigure(rr.look, st, p as never, f) : undeadFigure(u.kind, st, p as never, f, u.variant, u.gear);
    const boss = u.boss ? bossLook(u.boss) : null;
    return boss ? tintSprite(s, u.boss!, boss.tint, boss.glow) : s;
  }

  private drawUndead(u: Undead, time: number, pass?: FigurePass): void {
    const dead = u.deadT > 0;
    if (pass === 'shadow' && (dead || u.segs || u.hang || u.lurk || u.kind === 'crow' || u.kind === 'wraith')) return;
    // 討たれた屍騎士は、滑り終えた所に騎士の亡骸（g.corpses）が残るので、滑り終えたら倒れた姿を描かない（二人に見えないように）。
    if (dead && u.corpse && u.kbX == null && u.kbY == null) return;
    // 討たれた主も同じく、滑り終えたら骸（siteState の remains。pushLordRemains）と入れ替わる。
    if (dead && u.kind === 'sourcelord' && u.leash != null && u.kbX == null && u.kbY == null && this.game?.siteState[u.leash]?.remains) return;
    // 背骨の長虫：尾から順に節を描き、最後に頭（設計書 §28）。節は左右にうねる。
    if (!pass && u.segs) {
      const a = undeadAlpha(u);
      this.figFoe = !dead;
      for (let i = u.segs.length; i >= 1; i--) {
        const p = u.segs[i - 1], q = i === 1 ? u : u.segs[i - 2];
        const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1;
        const w = dead ? 0 : Math.sin(time * 9 - i * 0.8 + u.id) * (u.moving ? 1.2 : 0.4);
        if (!dead) this.shadow(p.x, p.y, 2.5, 0.25);
        this.drawSprite(wormSegFigure(i, viewStep(worldStep(Math.atan2(dy, dx)), this.cam.angle), Math.floor(u.anim * 8), dead), p.x - (dy / l) * w, p.y + (dx / l) * w, 0, a, u.hurtT / 0.2);
      }
      this.figFoe = false;
    }
    // 屍喰い鴉は、飛ぶ高さに応じて小さく薄い影を地面に落とす（設計書 §28）。
    // 地面の下から這い出している者（rise は 0 で土の下、1 で這い出しきる）。足元に影は落とさない（まだ土の中にいる）。
    const emerging = !dead && !!u.rising && !!u.emerge && u.heap == null; // 撒かれた骨から立つ骸骨兵は、土からでなく地面の骨の山から立つ（伏せた姿）
    const rise = emergeProgress(u);
    if (!pass && !dead && u.kind === 'crow') this.shadow(u.x, u.y, 3, clamp(0.34 - (u.fly ?? 0) * 0.003, 0.14, 0.34));
    // 這い出す者：形の影は、地面より上に出た体と足元の土から落とす（rememberCast）。足元の丸い影は、立ち上がる間に濃くなる（土の中の者に丸い影はなく、立ちきった時に急に現れないように）。
    else if (!pass && emerging) this.shadow(u.x, u.y, u.kind === 'bloated' ? 6.5 : 5, 0.3 * clamp((rise - EMERGE_STAND) / (1 - EMERGE_STAND), 0, 1), u);
    else if (!pass && !dead && u.kind !== 'wraith') this.shadow(u.x, u.y, u.form ? 18 : u.kind === 'sourcelord' ? 9 : u.kind === 'cart' ? 14 : u.kind === 'bell' ? 13 : u.kind === 'tree' ? 16 : u.kind === 'beetle' ? 2.5 : 5, u.lurk ? 0.3 * 0.28 : 0.3, u); // 潜む者は、体と同じだけ薄く（足元の影で居場所を見せない）
    if (!pass && !dead && u.rally) {
      // 旗のそばで勢いづいた者：足元から火の粉が立ちのぼって揺らめく（設計書 §28）。
      for (let k = Renderer.count(7, this.sinceLast(`rally:${u.id}`)); k > 0; k--) {
        this.motes.push({ x: u.x + Renderer.mid() * 6, y: u.y + Renderer.mid() * 3, z: 1 + Math.random() * 3, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 3, vz: 10 + Math.random() * 10, life: 0, max: 0.6 + Math.random() * 0.6, kind: 'ember' });
      }
    }
    // 骸骨兵が向き直っている最中か。前に見た向きを古くしないよう、どの姿の時も毎回見る（turnSeen）。
    const turning = u.kind === 'skeleton' && !dead && this.facing.turning(u, u.heading, time);
    let pose: 'walk' | 'attack' | 'rear' | 'guard' | 'stagger' | 'down' | 'emerge' = 'walk';
    let frame = Math.floor(u.anim * (u.kind === 'zombie' || u.kind === 'bloated' ? 4 : u.kind === 'dog' || u.kind === 'werewolf' ? 8 : 6));
    if (dead) pose = 'down';
    // 空の鎧は、構えが尽きて膝をついた時だけ崩れた姿（弾かれてよろめいただけでは、鎧の固さは崩れない。§44）。
    else if (u.staggerT > 0 && !(u.kind === 'armor' && u.guard > 0)) pose = 'stagger';
    else if (u.winding) {
      pose = 'attack'; frame = Motion.undeadSwingFrame(u.attackT, USTATS[u.kind].wind);
      // 主（祭壇の主・守りの長）は振りかぶりが長いので、前の三分の一は構え（攻撃 3）を見せ、溜めてから頭上へ振り上げる。
      if (u.kind === 'sourcelord' && (!u.form || u.form === 'warden') && !frame && u.attackT < USTATS[u.kind].wind * 0.35) frame = 3;
    }
    // 盾を構えたまま、その場で向き直る間は足を踏み替える（構えの 1・2 枚目）。振った直後でも、向き直るなら打ち終えた姿より先に選ぶ
    // （背後へ跳ばれた直後に、打ち終えた姿のまま台に載せて回したように見えないように）。
    else if (u.kind === 'skeleton' && !u.moving && u.guard > 0 && turning) { pose = 'guard'; frame = [0, 1, 0, 2][Math.floor(time * 8 + u.id) % 4]; }
    else if (u.cooldown > 0.7 && !u.moving) { pose = 'attack'; frame = 2; }
    else if (u.kind === 'skeleton' && !u.moving && u.guard > 0) { pose = 'guard'; frame = 0; }
    if (!dead && u.hang) { pose = 'guard'; frame = 0; } // 吊られ屍：枝に吊られて力なく垂れる（設計書 §28）
    // 屍犬：身を沈める予兆、跳ぶ姿（設計書 §28）
    if (!dead && u.kind === 'dog' && u.staggerT <= 0) {
      if ((u.crouchT ?? 0) > 0) { pose = 'attack'; frame = 0; }
      else if ((u.leapT ?? 0) > 0) { pose = 'attack'; frame = 1; }
    }
    // 人狼：身を沈める予兆（飛びかかり・柵を跳ぶ前）、跳ぶ姿、一撃の後、闇で癒えている間はかがんで構える（設計書 §28）
    if (!dead && u.kind === 'werewolf' && u.staggerT <= 0) {
      // 身を沈めはじめ（攻撃 3）→ 深く溜める（攻撃 0）。
      if ((u.crouchT ?? 0) > 0) { pose = 'attack'; frame = windStage(u.crouchT ?? 0, BEAST.crouch, [0.4]) ? 0 : 3; }
      else if ((u.hopWarn ?? 0) > 0) { pose = 'attack'; frame = windStage(u.hopWarn ?? 0, BEAST.hopWarn, [0.4]) ? 0 : 3; }
      else if ((u.leapT ?? 0) > 0 || (u.hopT ?? 0) > 0) { pose = 'attack'; frame = 1; }
      else if ((u.backT ?? 0) > 0) { pose = 'attack'; frame = 2; }
      else if (!u.moving) { pose = 'guard'; frame = 0; }
    }
    // 屍馬：嘶く予兆は前足を上げた姿、突進は駆け足（設計書 §28）
    if (!dead && u.kind === 'horse' && u.staggerT <= 0) {
      if ((u.rearT ?? 0) > 0) { pose = 'rear'; frame = windStage(u.rearT ?? 0, CHARGE.rear, [0.3, 0.7]); } // 嘶く → 立ち上がる → 低く溜める
      else if ((u.dashT ?? 0) > 0) { pose = 'attack'; frame = 1 + (Math.floor(time * 10) % 2); }
    }
    // 死者の荷車：積んでいる間は車輪が回る姿、空になれば空の荷台（設計書 §28）。荷車から降ろされた亡骸は、起き上がるまで地に伏せてうごめく。
    if (!dead && u.kind === 'cart') { pose = (u.load ?? 0) > 0 ? 'walk' : 'guard'; frame = u.moving ? Math.floor(u.anim * 4) : 0; }
    // 土の下から這い出す者は這い出す姿（片手 → 土の縁をつかむ → 頭と肩 → 腰 → 片膝 → 立つ）、ほかは伏せた姿から起き上がる。
    const em = emerging ? emergeAt(u.kind, rise) : null;
    if (em) { pose = 'emerge'; frame = em.frame; }
    else if (!dead && u.rising) { pose = 'down'; frame = 0; }
    // 墓虫：這う時は脚が動き、噛む時と建物をかじる時は顎を開く（設計書 §28）。
    if (!dead && u.kind === 'beetle') {
      if (u.attackT > 0) { pose = 'attack'; frame = 1; }
      else if (u.moving) { pose = 'walk'; frame = Math.floor(time * 14 + u.id); }
      else if (u.targetKind === 'building') { pose = 'attack'; frame = Math.floor(time * 8 + u.id); }
      else { pose = 'walk'; frame = 0; }
    }
    // 穢れの樹：待つ間は風にも揺れず止まっていて、根を突き出す予兆の間だけ幹が震える（設計書 §10「木の揺れ」・§28）。
    if (!dead && u.kind === 'tree') { if (u.rootWarn != null) { pose = 'attack'; frame = Math.floor(time * 20); } else { pose = 'walk'; frame = 0; } }
    // 弔い鐘：ふだんは静かに吊られ、鳴る前の 2 秒は大きく揺れる（設計書 §28）。
    if (!dead && u.kind === 'bell') { if (bellSwinging(u)) { pose = 'attack'; frame = Math.floor(time * 3); } else { pose = 'guard'; frame = 0; } }
    // 屍喰い鴉：飛ぶ時は羽ばたき、急降下の前は翼を高く上げ、地に降りるとついばむ（設計書 §28）
    if (!dead && u.kind === 'crow') {
      if (u.diveT != null) { pose = 'attack'; frame = u.diveT < 0.35 ? 0 : 1; }
      else if ((u.fly ?? 0) < 1) { pose = 'stagger'; frame = u.moving ? 0 : Math.floor(time * 3 + u.id) % 2; }
      else { pose = 'walk'; frame = Math.floor(time * ((u.scatterT ?? 0) > 0 || u.leaveT != null ? 14 : 10) + u.id); }
    }
    // 飢えの獣（設計書 §51）：身を沈める・跳ぶ・噛む・頭を下げて食らう・着地の隙・腰をよじって鎖を振る。
    const famished = u.form === 'famished', plague = u.form === 'plague';
    let fpose: string = pose;
    if (plague) {
      // 疫病の塊：膨らむ（腕の予兆）・腹の腕を伸ばす・伸び上がる（のしかかる予兆）・のしかかって崩れた姿。
      fpose = pose === 'down' ? 'down' : 'walk';
      if (!dead) {
        // 掴む：膨らみながら腕を引き寄せる → 振りかぶる → 伸ばす。のしかかる：押し潰れる → 伸び上がる → 覆いかぶさる（plagueHop で跳ぶ）。
        if ((u.grabT ?? 0) > 0) { fpose = 'grab'; frame = windStage(u.grabT ?? 0, PLAGUE.grabWind, [0.45]); }
        else if ((u.armT ?? 0) > 0) { fpose = 'attack'; frame = 1; }
        else if ((u.slamT ?? 0) > 0) { fpose = 'slam'; frame = windStage(u.slamT ?? 0, PLAGUE.slamWind, [0.3, 0.72]); }
        else if ((u.landT ?? 0) > 0) { fpose = 'stagger'; frame = 0; }
        else if (u.staggerT > 0) { fpose = 'stagger'; frame = 1; }
        else frame = Math.floor(u.anim * 3);
      }
    }
    if (famished) {
      fpose = pose === 'down' ? 'down' : u.staggerT > 0 ? 'stagger' : 'walk';
      if (!dead && u.staggerT <= 0) {
        // 飛びかかり：肩を落とす → 伏せる → 腰を残して溜めきる → 跳ぶ。鎖：振り上げる → よじる → 振り抜く。
        if ((u.crouchT ?? 0) > 0) { const w = windStage(u.crouchT ?? 0, FAMISHED.crouch, [0.3, 0.65]); fpose = w === 1 ? 'attack' : 'crouch'; frame = w === 2 ? 1 : 0; }
        else if ((u.leapT ?? 0) > 0) { fpose = 'attack'; frame = 1; }
        else if (u.pin) { fpose = 'attack'; frame = 2; }
        else if ((u.chainT ?? 0) > 0) { fpose = 'chain'; frame = windStage(u.chainT ?? 0, FAMISHED.chainWind, [0.5]) ? 0 : 2; }
        else if ((u.chainCd ?? 0) > FAMISHED.chainCd - 0.3) { fpose = 'chain'; frame = 1; }
        else if (u.feeding || (u.eat && !u.moving)) { fpose = 'guard'; frame = 0; }
        else if ((u.landT ?? 0) > 0) { fpose = 'stagger'; frame = 0; }
        else if (!u.moving) frame = 0;
      }
    }
    // 火を放った騎手（設計書 §51）：通りを駆ける・嘶いて前足を上げる（突進と踏みつけの予兆）・身を伏せて駆け抜ける・止まって馬首を返す。
    const rider = u.form === 'rider';
    if (rider) {
      fpose = pose === 'down' ? 'down' : u.staggerT > 0 ? 'stagger' : 'walk';
      if (!dead && u.staggerT <= 0) {
        // 突進：嘶く → 立ち上がる → 低く溜める。踏みつけ：のしかかる → 前脚を突き出す → 踏み下ろした姿。
        if ((u.rearT ?? 0) > 0) { fpose = 'rear'; frame = windStage(u.rearT ?? 0, RIDER.rear, [0.3, 0.7]); }
        else if ((u.stompT ?? 0) > 0) { fpose = 'stomp'; frame = windStage(u.stompT ?? 0, RIDER.stomp, [0.4]); }
        else if ((u.stompHitT ?? 0) > 0) { fpose = 'stomp'; frame = 2; }
        else if ((u.dashT ?? 0) > 0) { fpose = 'attack'; frame = Math.floor(u.anim * 8) % 2; }
        else if (u.moving) frame = Math.floor(u.anim * 7);
        else { fpose = 'guard'; frame = 0; }
      } else if (!dead) frame = Math.floor(u.anim * 2);
    }
    // 守りを率いた者（設計書 §51）：立ち尽くす間は長柄斧を突き立て、号令の前は角笛を口へ当てて吹く。
    const warden = u.form === 'warden';
    if (warden && !dead && u.staggerT <= 0) {
      if ((u.shoutT ?? 0) > 0) { fpose = 'horn'; frame = (u.shoutT ?? 0) > WARDEN.shout * 0.55 ? 0 : 1; }
      else if (u.standing) { fpose = 'guard'; frame = 0; }
    }
    // 鳴り続ける鐘（設計書 §51）：かがんで歩む・背を反らして鐘を振りかぶる・打ち下ろして鳴らす・鐘を横に振る。
    const toller = u.form === 'toller';
    if (toller) {
      fpose = pose === 'down' ? 'down' : u.staggerT > 0 ? 'stagger' : 'walk';
      if (!dead && u.staggerT <= 0) {
        // 鳴らす：踏ん張る → 持ち上げる → 反る → 叩きつけた姿。横打ち：傾ける → 溜める → 打つ。
        if ((u.heaveT ?? 0) > 0) { fpose = 'heave'; frame = windStage(u.heaveT ?? 0, TOLLER.toll, [0.3, 0.62]); }
        else if ((u.rungT ?? 0) > 0) { fpose = 'heave'; frame = 3; }
        else if ((u.bashT ?? 0) > 0) { fpose = 'bash'; frame = windStage(u.bashT ?? 0, TOLLER.bash, [0.45]); }
        else if ((u.swingT ?? 0) > 0) { fpose = 'attack'; frame = (u.swingT ?? 0) > 0.22 ? 1 : 2; }
        else if (u.moving) frame = Math.floor(u.anim * 6); // 8 枚の脚運びを、重い足取りの速さで
        else { fpose = 'guard'; frame = 0; }
      } else if (!dead) frame = Math.floor(u.anim * 2);
    }
    // あふれた骨（設計書 §51）：骨の山から寄り集まって立つ・腕を振り上げて叩きつける・身を縮めてから骨を撒き散らす。
    const ossuary = u.form === 'ossuary';
    if (ossuary) {
      fpose = pose === 'down' ? 'down' : u.staggerT > 0 ? 'stagger' : 'walk';
      if (!dead && u.rising && u.staggerT > 0) { fpose = 'rise'; frame = windStage(u.staggerT, OSSUARY.stand, [0.35, 0.7]); }
      else if (!dead && u.staggerT <= 0) {
        if ((u.slamT ?? 0) > 0) { fpose = 'slam'; frame = 0; }
        else if ((u.armT ?? 0) > 0) { fpose = 'slam'; frame = (u.armT ?? 0) > 0.38 ? 1 : 2; }
        else if ((u.spillT ?? 0) > 0) { fpose = 'spill'; frame = 0; }
        else if ((u.spillCd ?? 0) > OSSUARY.spillCd - 0.4) { fpose = 'spill'; frame = 1; }
        else if (u.moving) frame = Math.floor(u.anim * 3);
        else { fpose = 'guard'; frame = 0; }
      } else if (!dead) frame = Math.floor(u.anim * 2);
    }
    // 首切り役人（設計書 §51）：跪いた姿から立ち上がる・右肩の後ろへ引き絞って首の高さを薙ぐ・頭上へ振り上げて振り下ろす・振り終えた隙。
    const headsman = u.form === 'headsman';
    if (headsman) {
      fpose = pose === 'down' ? 'down' : u.staggerT > 0 ? 'stagger' : 'walk';
      if (!dead && u.rising && u.staggerT > 0) { fpose = u.staggerT > HEADSMAN.stand * 0.45 ? 'kneel' : 'guard'; frame = 0; }
      else if (!dead && u.staggerT <= 0) {
        if ((u.sweepT ?? 0) > 0) { fpose = 'sweep'; frame = 0; }
        else if ((u.chopT ?? 0) > 0) { fpose = 'chop'; frame = 0; }
        else if ((u.openT ?? 0) > 0) { const swept = (u.openT ?? 0) > HEADSMAN.open - 0.14; fpose = u.lastSwing === 'chop' ? 'chop' : 'sweep'; frame = swept ? 1 : 2; }
        else if (u.moving) frame = Math.floor(u.anim * 5);
        else { fpose = 'guard'; frame = 0; }
      } else if (!dead) frame = Math.floor(u.anim * 2);
    }
    if (!pass && headsman && !dead) {
      if ((u.sweepT ?? 0) > 0) {
        // 薙ぐ予兆：大斧の届く扇の縁で、刑場の土が刃の風に震えて跳ねる（盾では受けきれない。回避でくぐる）。
        const p = clamp(1 - (u.sweepT ?? 0) / HEADSMAN.sweep, 0, 1), R = HEADSMAN.sweepR, n = Math.round((HEADSMAN.sweepArc * 2 * R) / 1.2);
        // 振りかぶる間に、薙ぐ扇の地面が暗く翳っていく（どこまで届くかが見える）。
        const span = HEADSMAN.sweepArc;
        this.pixelFill(u.x, u.y, R, (x, y) => {
          const d = Math.hypot(x, y);
          if (d > R || d < 10) return false;
          let da = Math.atan2(y, x) - u.heading;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          return Math.abs(da) < span;
        }, [20, 10, 8], 0.12 + 0.3 * p * p);
        const beat = Math.floor(this.liveT * 16), pts: [number, number][] = [];
        for (let i = 0; i <= n; i++) {
          if (hash2(i, u.id * 7 + (beat % 3)) > 0.25 + 0.6 * p) continue;
          const a = u.heading - HEADSMAN.sweepArc + (i / n) * HEADSMAN.sweepArc * 2, r = R - hash2(i, beat) * 1.5;
          pts.push([u.x + Math.cos(a) * r, u.y + Math.sin(a) * r]);
        }
        this.pixelDots(pts, [36, 30, 24], 0.5 + 0.3 * p);
        this.pixelDots(pts, [190, 176, 150], 0.55 + 0.35 * p, false, 1);
      }
      if ((u.chopT ?? 0) > 0) {
        // 振り下ろす予兆：振り上げた大斧の影が、落ちる所に細く濃くなる（盾で受けられる）。
        const p = clamp(1 - (u.chopT ?? 0) / HEADSMAN.chop, 0, 1), c = Math.cos(u.heading), sn = Math.sin(u.heading);
        for (let i = 0; i < 6; i++) {
          const d = HEADSMAN.chopR * (0.35 + i * 0.11), r = 1.6 + 1.6 * p;
          this.pixelFill(u.x + c * d, u.y + sn * d, r + 2, (x, y) => Math.hypot(x, y) < r, [16, 12, 10], 0.3 + 0.5 * p);
        }
      }
    }
    if (!pass && ossuary && !dead) {
      // 剥がれた骨：落ちた所に散らばり、戻る時は主の足もとへ転がる（松明で焼けた骨は残らない）。
      for (const b of u.shed ?? []) {
        const k = b.t < 0 ? clamp(-b.t / OSSUARY.roll, 0, 1) : 0, e = k * k;
        const x = b.ox + (u.x - b.ox) * e, y = b.oy + (u.y - b.oy) * e;
        const jig = b.t < 0 ? Math.sin(this.liveT * 30 + b.ox) * 0.6 : 0;
        this.drawSprite(bonesFigure(viewStep(worldStep(b.ox * 0.7 + this.liveT * k * 6), this.cam.angle)), x, y, Math.abs(jig), undeadAlpha(u), false, 0.8);
      }
      if ((u.slamT ?? 0) > 0) {
        // 叩きつけの予兆：振り上げた拳の影が、落ちる所に濃くなり、打つ扇の土が舞い上がる（盾を向ければ受けられる）。
        const p = clamp(1 - (u.slamT ?? 0) / OSSUARY.slam, 0, 1), c = Math.cos(u.heading), sn = Math.sin(u.heading);
        const cx = u.x + c * OSSUARY.slamR * 0.6, cy = u.y + sn * OSSUARY.slamR * 0.6, r = 3 + 7 * p;
        this.pixelFill(cx, cy, r + 2, (x, y) => Math.hypot(x, y) < r, [16, 12, 10], 0.35 + 0.5 * p);
        const dt = this.sinceLast(`oslam:${u.id}`);
        for (let k = Renderer.count(20 + 80 * p, dt); k > 0; k--) {
          const rr = OSSUARY.slamR * (0.3 + 0.7 * Math.sqrt(Math.random())), a = u.heading + (Math.random() * 2 - 1) * OSSUARY.slamArc;
          this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 40 + 30 * p, 6, true);
        }
      }
      if ((u.spillT ?? 0) > 0) {
        // 撒き散らしの予兆：骨の届く輪の縁で、地面の小さな骨がかたかたと震え、輪の内の土が跳ねる（盾では受けられない。輪の外へ出る）。
        const p = clamp(1 - (u.spillT ?? 0) / OSSUARY.spill, 0, 1), R = OSSUARY.spillR, n = Math.round((Math.PI * 2 * R) / 1.2);
        const beat = Math.floor(this.liveT * 16), pts: [number, number][] = [];
        for (let i = 0; i < n; i++) {
          if (hash2(i, u.id * 3 + (beat % 3)) > 0.2 + 0.6 * p) continue;
          const a = (i / n) * Math.PI * 2, r = R - hash2(i, beat) * 1.5;
          pts.push([u.x + Math.cos(a) * r, u.y + Math.sin(a) * r]);
        }
        this.pixelDots(pts, [36, 30, 24], 0.5 + 0.3 * p);
        this.pixelDots(pts, [214, 208, 190], 0.6 + 0.35 * p, false, 1);
        const dt = this.sinceLast(`spill:${u.id}`);
        for (let k = Renderer.count(30 + 90 * p, dt); k > 0; k--) {
          const a = Math.random() * Math.PI * 2, rr = R * Math.sqrt(Math.random());
          this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 25 + 35 * p, 3, true);
        }
      }
    }
    if (!pass && toller && !dead && (u.heaveT ?? 0) > 0) {
      // 鳴らす予兆：持ち上げた鐘の唸りで、音の届く輪の縁の灰が震えて跳ねる（輪の外へ出れば、すくまない）。
      // 縁の点は場所ごとに決まった並びから、振りかぶりが進むほど多く選び、細かく入れ替えて震わせる。
      const p = clamp(1 - (u.heaveT ?? 0) / TOLLER.toll, 0, 1), R = TOLLER.R, n = Math.round((Math.PI * 2 * R) / 1.2);
      const beat = Math.floor(this.liveT * 14), pts: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        if (hash2(i, u.id * 5 + (beat % 3)) > 0.2 + 0.55 * p) continue;
        const a = (i / n) * Math.PI * 2, r = R - hash2(i, beat) * 1.5;
        pts.push([u.x + Math.cos(a) * r, u.y + Math.sin(a) * r]);
      }
      // 灰の粒の下に暗い影の点を置き、明るい地面（雪）でも暗い地面でも縁が読めるようにする。
      this.pixelDots(pts, [36, 30, 24], 0.5 + 0.3 * p);
      this.pixelDots(pts, [184, 170, 140], 0.55 + 0.35 * p, false, 1);
      const dt = this.sinceLast(`heave:${u.id}`);
      for (let k = Renderer.count(30 + 90 * p, dt); k > 0; k--) {
        const a = Math.random() * Math.PI * 2;
        this.kickGrit(u.x + Math.cos(a) * R, u.y + Math.sin(a) * R, 30 + 40 * p, 3, true);
      }
    }
    if (!pass && toller && !dead && (u.rungT ?? 0) > 0) {
      // 鳴った音の波：三重の輪が少しずつ遅れて鐘から外へ広がり、輪の届いた地面から土の粒が跳ねる。
      const el = TOLLER_RUNG - (u.rungT ?? 0);
      for (const [i, d] of [0, 0.12, 0.24].entries()) {
        const k = clamp((el - d) / 0.42, 0, 1);
        if (k <= 0 || k >= 1) continue;
        this.pixelRing(u.x, u.y, TOLLER.R * k, [214, 220, 226], 0.75 * (1 - k) * (i ? 0.7 : 1), i ? 1 : 2);
      }
      const front = TOLLER.R * clamp(el / 0.42, 0, 1);
      const rung = u.rungT ?? 0, adv = Math.max(0, (this.gritRung.get(u.id) ?? rung) - rung);
      this.gritRung.set(u.id, rung);
      if (front < TOLLER.R) for (let i = Math.floor(adv * 360 + Math.random()); i > 0; i--) {
        const a = Math.random() * Math.PI * 2, r = front - Math.random() * 6;
        this.motes.push({ x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, z: 0.5, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, vz: 30 + Math.random() * 40, life: 0, max: 0.6 + Math.random() * 0.4, kind: 'grit' });
      }
    }
    if (!pass && toller && !dead && (u.bashT ?? 0) > 0) {
      // 鐘で横に打つ予兆：鐘を引き絞る脚が地面を掻き、打つ扇の土が舞い上がる（祭壇の主のなぎ払いと同じ見せ方）。
      const p = clamp(1 - (u.bashT ?? 0) / TOLLER.bash, 0, 1), R = TOLLER.bashR, dt = this.sinceLast(`bash:${u.id}`);
      for (let k = Renderer.count(20 + 100 * p, dt); k > 0; k--) {
        const rr = R * (0.3 + 0.7 * Math.sqrt(Math.random())), a = u.heading + (Math.random() * 2 - 1) * 1.4; // 当たる扇の端まで一様に
        this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 40 + 30 * p, 6, true);
      }
    }
    if (!pass && rider && !dead && (u.rearT ?? 0) > 0) {
      // 突進の予兆：駆け抜ける道筋の地面が、蹄の先から焦げはじめ、焦げ跡が火の粉を上げながら先へ走っていく。
      // 焦げ跡の点は主ごとに決まった並び（毎フレーム同じ所）で、帯の芯ほど密に、走る先の端は燠の色に灯る。
      const p = clamp(1 - (u.rearT ?? 0) / RIDER.rear, 0, 1), full = (u.dashLen ?? 0) * RIDER.dashSpeed, L = full * p;
      const dx = u.dashX ?? 0, dy = u.dashY ?? 0, w = RIDER.hit * 0.8;
      const char: [number, number][] = [], hot: [number, number][] = [];
      for (let i = 0, n = Math.round(full * 3.2); i < n; i++) {
        const t = hash2(i, u.id * 7 + 1) * full;
        if (t > L) continue;
        const o = (hash2(i, u.id * 7 + 2) + hash2(i, u.id * 7 + 3) - 1) * w * 0.9;
        (t > L - 10 ? hot : char).push([u.x + dx * t - dy * o, u.y + dy * t + dx * o]);
      }
      this.pixelDots(char, [30, 18, 12], 0.55 + 0.35 * p);
      this.pixelDots(hot, [232, 124, 52], 0.85);
      const dt = this.sinceLast(`rear:${u.id}`), e = this.post.emission, esc = this.layerW / this.canvas.width;
      for (let k = Renderer.count(60, dt); k > 0; k--) {
        const t = Math.max(0, L - Math.random() ** 2 * Math.min(L, 30)), o = Renderer.mid() * w * 0.6;
        this.motes.push({ x: u.x + dx * t - dy * o, y: u.y + dy * t + dx * o, z: 1, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, vz: 10 + Math.random() * 14, life: 0, max: 0.5 + Math.random() * 0.5, kind: 'ember' });
      }
      for (let k = Renderer.count(18, dt); k > 0; k--) this.kickGrit(u.x + dx * 8, u.y + dy * 8, 50);
      if (this.frameDk > 0.05 && L > 0) {
        const q = this.cam.toScreen(u.x + dx * L, u.y + dy * L);
        e.halo(q.x * esc, q.y * esc, 9 * this.cam.zoom * esc, [255, 140, 60], 0.3 * this.frameDk, [255, 110, 40]);
      }
    }
    if (!pass && rider && !dead && (u.stompT ?? 0) > 0) {
      // 踏みつけの予兆：振り上げた前脚の影が、踏み下ろす所に濃くなっていき、前の扇の地面から土の粒が跳ねる。
      const p = clamp(1 - (u.stompT ?? 0) / RIDER.stomp, 0, 1), c = Math.cos(u.heading), sn = Math.sin(u.heading);
      const cx = u.x + c * RIDER.stompR * 0.55, cy = u.y + sn * RIDER.stompR * 0.55, r = 2 + 4.5 * p;
      // 蹄の影は左右に二つ。
      this.pixelFill(cx, cy, r + 4, (x, y) => Math.hypot(x + sn * 2.8, y - c * 2.8) < r || Math.hypot(x - sn * 2.8, y + c * 2.8) < r, [16, 12, 10], 0.45 + 0.45 * p);
      const dt = this.sinceLast(`stomp:${u.id}`);
      // 振り上げた焼けた蹄から、踏み下ろす所へ火の粉がこぼれる（夜は影が地面に溶けるが、落ちる火の粉が所を示す）。
      for (let k = Renderer.count(18 + 30 * p, dt); k > 0; k--) {
        this.motes.push({ x: cx + Renderer.mid() * r * 1.4, y: cy + Renderer.mid() * r * 1.4, z: 8 + Math.random() * 8, vx: 0, vy: 0, vz: -14 - Math.random() * 10, life: 0, max: 0.5 + Math.random() * 0.3, kind: 'ember' });
      }
      for (let k = Renderer.count(25 + 80 * p, dt); k > 0; k--) {
        const rr = RIDER.stompR * (0.35 + 0.65 * Math.random()), a = u.heading + (Math.random() * 2 - 1) * 1.3; // 当たる扇の端まで一様に
        this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 45, 6, true);
      }
    }
    if (!pass && plague && !dead && (u.slamT ?? 0) > 0 && u.slamX != null && u.slamY != null) {
      // のしかかる予兆：落ちる所に、伸び上がった塊の影が広がり、塊から黒い水が滴り落ちる。
      // 夜は影が暗い地面に溶けるので、滴の落ちる所が病んだ緑にほのかに光る。
      const p = clamp(1 - (u.slamT ?? 0) / PLAGUE.slamWind, 0, 1), R = PLAGUE.slamR * (0.4 + 0.6 * p), sx = u.slamX, sy = u.slamY;
      this.pixelFill(sx, sy, R, (x, y) => Math.hypot(x, y) < R, [14, 16, 12], 0.3 + 0.35 * p);
      // 影の縁には、広がった黒い水が濁った緑に照る（暗い地面の上でも、落ちる広がりの縁が読めるように。夜ほど強く照る）。
      this.pixelRing(sx, sy, R, [118, 140, 92], (0.3 + 0.35 * p) * (0.6 + 0.6 * this.frameDk));
      const dt = this.sinceLast(`slam:${u.id}`);
      for (let k = Renderer.count(14 + 30 * p, dt); k > 0; k--) {
        const rr = R * 0.85 * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
        this.motes.push({ x: sx + Math.cos(a) * rr, y: sy + Math.sin(a) * rr, z: 24 + Math.random() * 22, vx: 0, vy: 0, vz: -20, life: 0, max: 1.2, kind: 'drip' });
      }
      if (this.frameDk > 0.05) {
        const q = this.cam.toScreen(sx, sy), esc = this.layerW / this.canvas.width;
        this.post.emission.halo(q.x * esc, q.y * esc, R * this.cam.zoom * esc * 0.7, [120, 160, 80], (0.12 + 0.2 * p) * this.frameDk, [90, 130, 60]);
      }
    }
    if (!pass && famished && !dead && (u.chainT ?? 0) > 0) {
      // 鎖を振る予兆：引き上げた枷の鎖が、届く輪の上の地面を擦り、擦り跡が後ろから回り込んでいく。擦る先から土の粒が跳ねる。
      // 輪は鎖の当たる遠さ（undead.ts の鎖を振る所と同じ chain + 6）に描く。
      const p = clamp(1 - (u.chainT ?? 0) / FAMISHED.chainWind, 0, 1), R = FAMISHED.chain + 6, a0 = u.heading + Math.PI;
      const span = Math.PI * 2 * p, n = Math.ceil((span * R) / 0.7), pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (span * i) / Math.max(1, n); pts.push([u.x + Math.cos(a) * R, u.y + Math.sin(a) * R], [u.x + Math.cos(a) * (R - 1), u.y + Math.sin(a) * (R - 1)]); }
      this.pixelDots(pts, [150, 132, 104], 0.6);
      const dt = this.sinceLast(`chain:${u.id}`), end = a0 + span;
      for (let k = Renderer.count(50, dt); k > 0; k--) {
        const a = end - Math.random() * 0.5, rr = R + Renderer.mid() * 3;
        this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 55, 10);
      }
    }
    // のけぞり（§44）：打たれた直後の一瞬、よろめきの姿（後ろへ反る）を借りる。
    // 振りかぶっている者はのけぞらない（予兆を消さない。打たれても止まらない者だと見て分かる）。
    const warn = (u.crouchT ?? 0) > 0 || (u.leapT ?? 0) > 0 || (u.hopWarn ?? 0) > 0 || (u.hopT ?? 0) > 0; // 屍犬・人狼の跳ぶ予兆
    if (!dead && u.hurtT > 0.08 && RECOIL.has(u.kind) && !u.winding && !warn && !u.hang && !u.rising && u.staggerT <= 0) { pose = 'stagger'; frame = u.kind === 'skeleton' ? 1 : 0; }
    // 祭壇の主（守りの長・特別な場所の主も）のなぎ払いの予兆：振りかぶるにつれて、薙ぐ扇の地面の土が舞い上がる。
    // 粒は扇の向きの芯へ寄せ、振りかぶりが進むほど多く、遠くまで舞う（届く所が土の舞う広がりで分かる）。
    if (!pass && !dead && u.kind === 'sourcelord' && u.winding && u.sweepA != null) {
      const p = clamp(u.attackT / 1.0, 0, 1), R = 42, dt = this.sinceLast(`sweep:${u.id}`);
      for (let k = Renderer.count(20 + 100 * p, dt); k > 0; k--) {
        const rr = R * p * (0.3 + 0.7 * Math.sqrt(Math.random())), a = u.sweepA + (Math.random() * 2 - 1) * 1.3; // 当たる扇の端まで一様に
        this.kickGrit(u.x + Math.cos(a) * rr, u.y + Math.sin(a) * rr, 40 + 30 * p, 6, true);
      }
      for (let k = Renderer.count(3 + 12 * p, dt); k > 0; k--) {
        const rr = R * p * (0.6 + 0.4 * Math.random()), a = u.sweepA + (Math.random() * 2 - 1) * 1.2;
        this.motes.push({ x: u.x + Math.cos(a) * rr, y: u.y + Math.sin(a) * rr, z: 1, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, vz: 3, life: 0, max: 0.9 + Math.random() * 0.5, kind: 'build', k: 0 });
      }
    }
    const alpha = undeadAlpha(u);
    const z = dead ? 0 : undeadZ(u, BEAST.hop, time) + (plague ? plagueHop(u) : 0);
    const boss = u.boss ? bossLook(u.boss) : null;
    const rr = u.rid != null ? this.game?.resident(u.rid) : undefined;
    const walking = pose === 'walk' && u.moving && !dead;
    // スプライトスタッキングのモデル（16 方向）。向きは動きの角度（骸骨兵の盾の規則と同じ向き）。
    const st = viewStep(this.facing.step(u, worldStep(u.heading), walking, frame, time), this.cam.angle);
    if (pass === 'heading') return;
    // 騎士が起き上がった屍騎士は、剣と鎧を着けたままなので、住民の姿でなく屍騎士の姿。
    const fed = famished && u.leash != null ? this.game?.siteState[u.leash]?.fed ?? 0 : 0;
    const sp = this.undeadLook(u, st, fpose, frame, fed); // 系統のない者は fpose が pose のまま
    // 主の予兆の姿は、構えていない間（歩く・立ち止まる）に先に焼いておく。
    if (!pass && !dead && u.kind === 'sourcelord' && (fpose === 'walk' || fpose === 'guard')) this.warmTelegraphs(u, st, fed);
    // あふれた骨は、骨が剥がれ焼けるほど体が縮む（剥がれた骨が戻れば、また大きくなる）。
    const scale = ossuary ? 0.72 + 0.28 * clamp(u.hp / u.maxHp, 0, 1) : famished || rider || warden || toller || headsman ? 1 : boss?.scale ?? 1; // 飢えの獣はモデルごと大きく作る（引き伸ばすとピクセルがほかより粗くなる）
    // 枝絡みは、近づくまで木の影に紛れている。
    // 吊られて、ゆっくり揺れる。鳴らした後の鐘は、すくませている間だけ細かく震える。
    const tremble = toller && !dead && (u.heaveCd ?? 0) > TOLLER.tollCd - TOLLER.cow;
    const swayX = u.hang && !dead ? Math.sin(time * 1.1 + u.id) * 1.2 : tremble ? (Math.floor(time * 30) % 2 ? 0.6 : -0.6) : 0;
    // 主人公が上から狙っている敵は、縁が淡く光る（§36）。
    const hp = this.game ? heroAloft(this.game) ?? this.game.bowAim : null;
    const wade = u.kind !== 'wraith' && u.kind !== 'crow', lz = z + this.liftAt(u.x + swayX, u.y, z, wade, scale);
    // 這い出す者は、姿ごとに決まった深さまでスプライトを沈める（土の縁をつかむ間は、両手が土の線に着く深さ）。
    const md = emerging ? emergeMound(u.kind, rise) : null;
    const sink = em ? Math.max(0, em.sink - (md?.rim ?? 0)) * scale : 0;
    if (!pass && !dead && !emerging && hp && hp.draw > 0 && hp.aim === u.id && !this.photo) this.drawRim(sp, u.x + swayX, u.y, lz, z + deckLift(this.bridgesShown, u.x + swayX, u.y), scale, u.lurk ? alpha * 0.28 : alpha);
    // 足元で盛り上がる土：割れた輪は奥の半分を体の後ろに、手前の半分を前に描く（手前の土が体の切り口を隠す）。
    const mst = md ? viewStep(worldStep(u.id * 2.4), this.cam.angle) : 0;
    const front = md ? moundFigure(md.stage, md.stage === 'open' ? 'front' : 'all', md.size, md.lift, mst) : null;
    // 形の影を落とすのは、地に立つ者だけ（宙の鴉・死霊・吊られ屍・長虫の節は足元の丸い影のまま）。木の影に紛れている枝絡みは、影でも居場所を見せない。
    if (emerging) this.rememberCast(u, this.emergeCast(sp, em ? Math.max(0, em.sink - (md?.rim ?? 0)) : 0, md?.stage === 'open' ? [moundFigure('open', 'back', md.size, md.lift, mst), front!] : front ? [front] : []), true, scale);
    else this.rememberCast(u, sp, !dead && z === 0 && pose !== 'down' && !u.lurk && !u.hang && !u.segs && u.kind !== 'crow' && u.kind !== 'wraith', scale);
    if (pass) return;
    if (md?.stage === 'open') this.drawSoil(moundFigure('open', 'back', md.size, md.lift, mst), u.x, u.y, scale);
    // 闇の中の縁と光る目。潜む枝絡みと、根の予兆までの穢れの樹は出さない（目で居場所が透けると、現れる驚きが消える）。
    this.figFoe = !dead && !u.lurk && (u.kind !== 'tree' || (u.shown ?? 0) > 0);
    if (sink > 0) this.drawEmerging(sp, u.x, u.y, sink, alpha, u.hurtT / 0.2, scale);
    else this.drawSprite(sp, u.x + swayX, u.y, z, u.lurk ? alpha * 0.28 : alpha, dead ? Math.min(0.7, u.hurtT / 0.2) : u.hurtT / 0.2, scale, wade); // 倒れた者は白で覆わない
    this.figFoe = false;
    if (front) this.drawSoil(front, u.x, u.y, scale);
    // 棒と名札は、スプライトの一番上（頭や角）のすぐ上に置く。
    const top = lz - sink + spriteTop(sp) * scale + 3;
    // 名札と体力・構えのバーは、気づいている敵にだけ出す（棒で居場所が透けないように。設計書 §10）。
    const seen = !this.game || Notice.known(this.game, u);
    // 体力と構えの棒（構えは主・守りの長・骸骨兵・屍騎士・空の鎧）。棒は下の縁を頭の上に置いて上へ伸ばし、
    // 二本出す時は構えの棒を体力の棒の高さ（BAR_H）だけ上に重ねる。出さない間も減った分を覚えておく（barGhost）。
    const showHp = !dead && seen && u.hp < u.maxHp;
    const guardW = u.boss || u.form === 'warden' ? 22 : u.kind === 'skeleton' || u.kind === 'deadknight' || u.kind === 'armor' ? 10 : 0;
    const showGuard = !dead && seen && guardW > 0 && u.maxGuard > 0 && u.guard < u.maxGuard;
    const barTop = this.cam.toScreen(u.x, u.y, top);
    if (showHp) this.bar(barTop.x, barTop.y, (u.kind === 'sourcelord' || u.kind === 'cart' || u.kind === 'bell' || u.kind === 'tree' ? 22 : 10) * this.cam.zoom, u.hp / u.maxHp, '#3a3633', '#8a8f80', `u${u.id}`);
    else if (!dead) this.barGhost(`u${u.id}`, u.hp / u.maxHp);
    if (showGuard) this.bar(barTop.x, barTop.y - (showHp ? BAR_H * this.up : 0), guardW * this.cam.zoom, u.guard / u.maxGuard, '#3a3633', '#9c8040', `g${u.id}`);
    else if (!dead && u.maxGuard > 0) this.barGhost(`g${u.id}`, u.guard / u.maxGuard);
    // 起き上がった住民と屍騎士の名札（設計書 §19）。出した棒の上に置く（棒の高さは UI の格子なので、寄せ具合で割って世界の高さに直す）。
    if (!dead && seen && this.game && (rr || u.kind === 'deadknight') && Math.hypot(this.game.body.x - u.x, this.game.body.y - u.y) < 200) {
      const mk = this.game.world.history.knights.find((k) => k.fate === 'missing');
      const text = rr ? Funeral.risenName(this.game, rr.id)! : `屍騎士${mk?.name ?? ''}`;
      const bars = (showHp ? 1 : 0) + (showGuard ? 1 : 0);
      this.deferred.push(() => this.labelAt(u.x, u.y, top + 3 + (bars ? ((bars * BAR_H + 2) * this.up) / this.cam.zoom : 0), text, '#b8c890'));
    }
  }

  private drawBody(g: Game, time: number, pass?: FigurePass): void {
    const k = g.body;
    if (!k.dead && heroPose(g)) { this.castBy.delete(k); if (!pass) this.drawBodyAloft(g, time); return; }
    if (!pass) this.shadow(k.x, k.y, 6, 0.35, k);
    let pose: PersonPose = 'idle';
    let frame = Math.floor(k.anim);
    if (k.dead) pose = 'down';
    else if (k.action === 'attack') { pose = ATTACK_POSE[k.combo ?? 0] ?? 'attack'; frame = k.actionT < BODY.attackWind ? 0 : k.actionT < BODY.attackHit + 0.1 ? 1 : 2; }
    else if (k.action === 'dodge') {
      pose = 'dodge';
      frame = dodgeFrame({ vx: k.dodgeVx, vy: k.dodgeVy, t: k.actionT }, k.facing);
    }
    else if (k.action === 'hurt' || k.action === 'stagger') pose = 'hurt';
    else if (k.blocking || (k.parryT ?? 0) > 0) pose = 'block'; // 押してすぐ離しても、弾ける間は盾を上げて見せる
    else if (k.moving) pose = 'walk';
    // 松明の炎は、体のフレーム（回避・攻撃・手作業）と別に時でゆらぐ。歩く時は歩きのフレームでゆらぐ（前のまま）。
    const torchFlick = pose === 'walk' ? undefined : Math.floor(time * 8);
    const hr = g.resident(k.rid ?? null);
    // 手作業の間は、住民と同じ物を持ち、同じ拍子で動く（motion.ts の heroWork）。
    // 倒れた住民の傷を縛っている間は、手当てと同じく両手をかざす（§45）。
    const hw = k.dead || k.down ? null : Motion.heroWork(k.binding ? { kind: 'tendwound', t: time } : k.channel, hr?.job);
    // はっとする（設計書 §10）：敵の方へ姿だけ振り向き、盾（松明）を構える。攻撃・回避・打たれた・手作業の最中は出さない（音も鳴らない）。
    const startled = g.startleT > 0 && Notice.canStartle(g);
    if (startled) pose = 'block';
    // 深手（4 割未満）は前かがみ、手当てを受けた日は包帯（§40）。
    const deep = !k.dead && !k.down && k.hp < k.maxHp * 0.4;
    const body = heroBody(g, deep);
    if (hr?.outfit?.worn.sword?.type === 'bow' && !k.dead && !k.down && !hw) {
      if (pose === 'hurt') pose = 'bowHurt';
      else if (g.bowAim) { pose = 'aim'; frame = g.bowAim.draw < Motion.BOW_DRAW * 0.3 ? 0 : 1; }
      else if (g.bowLoose) { pose = 'aim'; frame = g.bowLoose < 0.22 ? 2 : 3; }
      else pose = k.moving ? 'bowWalk' : 'bowIdle';
    }
    const attacking = pose === 'attack' || pose === 'attack2' || pose === 'attack3';
    const aim = attacking && body.kind === 'armed' && body.weapon === 'spear' ? Motion.aimAt(g, k.x, k.y, k.facing, BODY.spearRange + comboStep(g).range + 4) : undefined; // 深く突く段は、届く所まで狙う
    // 攻撃の終わりに引き戻すフレーム（3）がある体は、それも見せる（槍は突き切った姿から立ち姿へつなぐ。§38）。
    if (attacking && frame === 2 && attackFrames(body) > 3 && !hw && k.actionT > BODY.attackEnd - 0.14) frame = 3;
    // 手作業（伐る・割る・掘る・建てる・鍛える・耕す・刈る・摘む・捌く・手当て・弔う・清める・見守る・鐘・誓い・主の骸に木を積む）は、
    // 住民の働く姿の 4 フレーム（騎士も、騎士の体にリターゲットした同じ姿）。道具を握るので盾・松明は持たず、松明は足元の脇の地面に立てる
    // （game/body.ts の plantedTorch。描くのは drawFigures の主人公の次）。
    const work = hw;
    const step = viewStep(worldStep(startled ? g.startleA + Math.PI : k.facing), this.cam.angle);
    const sp = work
      ? personFigure(body, 'work', { frame: work.frame, step, hold: work.hold })
      : k.down
      // 倒れ伏した主人公も、住民と同じもがく姿（§45）。倒れた向きのまま（はっとして振り向かない）。
      ? personFigure(body, 'fallen', { frame: Motion.fallenFrame(k.down.since, k.down.t / DOWN.heroBleed), step: viewStep(worldStep(k.facing), this.cam.angle), flick: torchFlick })
      : k.pinned
      // 飢えの獣に押し倒されている間は、倒れてもがく姿（設計書 §51）。
      ? personFigure(body, 'fallen', { frame: Math.floor(time * 4) % 2 as 0 | 1, step: viewStep(worldStep(k.facing), this.cam.angle), flick: torchFlick })
      : personFigure(body, pose, { frame, step, aim, flick: torchFlick, sag: deep });
    const flick = k.invulnT > 0 && k.action === 'dodge' ? 0.7 : 1;
    // はっとする（設計書 §10）：敵から離れる向きへ半歩身を引き、すぐ戻る。
    const jolt = startled ? Math.sin(Math.PI * (1 - g.startleT / Notice.STARTLE_T)) * 4.5 : 0;
    const cow = (k.cowT ?? 0) > 0 ? (Math.floor(time * 28) % 2 ? 0.5 : -0.5) : 0; // 鐘の音ですくんだ者は、その場で小刻みに震える
    const jx = Math.cos(g.startleA) * jolt + cow, jy = Math.sin(g.startleA) * jolt;
    this.rememberCast(k, sp, !k.dead && !k.down, 1, jx, jy); // はっとして身を引く間も、影は足元から
    if (pass) return;
    this.drawSprite(sp, k.x + jx, k.y + jy, 0, flick, k.action === 'hurt');
    // 剣の三段目の薙ぎは、振り終えた後も軌跡を残像として少し残し、薄れさせる（主人公だけ。§44）。
    if (pose === 'attack3' && frame >= 2 && !hw && !k.down) {
      const u = (k.actionT - BODY.attackHit - 0.1) / HEAVY_TRAIL_FADE;
      const tr = u < 1 ? heavyTrail(body, step) : null;
      if (tr) {
        // 軌跡だけのスプライトなので、主人公の形に抜かず、物陰の輪郭も水面の輪も描かない。法線は、打つフレームの軌跡（体のスプライトの一部）と同じく描く。
        // 水の中では体と同じだけ沈める（打つフレームの軌跡は体と一緒に沈むので、残像だけ浮いて見えないように）。
        const tint = this.figTint, hero = this.figHero;
        this.figTint = null; this.figHero = false; this.wadeRings = false;
        this.drawSprite(tr, k.x + jx, k.y + jy, 0, 0.85 * (1 - u) * (1 - u), false);
        this.figTint = tint; this.figHero = hero; this.wadeRings = true;
      }
    }
    this.drawHeroWound(g);
    const top = this.liftAt(k.x, k.y) + spriteTop(sp) + 3;
    // 作業の進み具合。
    if (k.channel && !k.dead) {
      const s = this.cam.toScreen(k.x, k.y, top + 3);
      this.bar(s.x, s.y, 16 * this.cam.zoom, Math.min(1, k.channel.t / k.channel.total), '#3a3633', k.channel.kind === 'pyre' ? '#c89060' : '#c8a860');
    }
    if (!k.dead) this.drawLoad(g, k.x, k.y, top);
  }

  /** 主人公の運んでいる物（背負い袋）の棒。(x, y) の z の高さに。 */
  private drawLoad(g: Game, x: number, y: number, top: number): void {
    const n = load(g);
    if (n > 0) {
      const s = this.cam.toScreen(x, y, top);
      const z = this.cam.zoom;
      this.deferred.push(() => {
        const ctx = this.overlay;
        ctx.fillStyle = '#09080a';
        ctx.fillRect(Math.round(s.x - 6 * z), Math.round(s.y - 2 * z), Math.ceil(12 * z), Math.ceil(3 * z));
        this.barRects.push(Math.round(s.x - 6 * z), Math.round(s.y - 2 * z), Math.ceil(12 * z), Math.ceil(3 * z)); // 「話す」の札を重ねない
        ctx.fillStyle = n >= carryMax(g) ? '#c8a860' : '#8a8f96';
        ctx.fillRect(Math.round(s.x - 5.5 * z), Math.round(s.y - 1.5 * z), Math.ceil((11 * n / carryMax(g)) * z), Math.ceil(2 * z));
      });
    }
  }


  /** 主人公の描く所（heroPose を、石壁の上では壁の切れの高さに合わせた所：shownAloft）。 */
  private heroShown(g: Game): { x: number; y: number; z: number } | null {
    const p = heroPose(g);
    return p && this.shownAloft(g, p, heroAloft(g)!.perch);
  }

  /** 石壁の石段と通路の上の者の描く所（render/pieces.ts の onWallZ）。主人公は隣の壁の上へも歩くので、立っている所の壁を探す。 */
  private shownAloft(g: Game, p: { x: number; y: number; z: number }, perch: { bid: number; z: number }): { x: number; y: number; z: number } {
    const lift = this.cam.ground, b = g.building(perch.bid), z = p.z;
    if (!lift || !b || b.type !== 'stonewall') return p;
    // 石段の上では石段の壁（石段の下の端は壁の端より少し外に出る）。壁の上に上がってからは、隣の壁の上へも歩く。
    const w = z < perch.z ? b : wallUnder(g, b, p.x, p.y);
    return { x: p.x, y: p.y, z: onWallZ(this.piecesOf(w), lift, w, BUILDING_SCALE, p.x, p.y, z) };
  }

  /**
   * 高い所で散った血・放った矢と石の、出る所をずらす高さ：体と同じだけ（石壁の石段と通路の上では、体を壁の切れの高さに描く：shownAloft）。
   * 着く所は地面の物なのでずらさない（矢と石は、出る所から着く所へつなぐ）。
   */
  private fxLift(g: Game, f: Fx): number {
    const pc = f.perch;
    return pc ? this.shownAloft(g, { x: f.x, y: f.y, z: pc.body }, pc).z - pc.body : 0;
  }

  /**
   * 見張り台・石壁の上（登り降りの途中も）の主人公（§36）。梯子では台の方を向いて登り、上では弓（矢が尽きたら石）を持つ。
   * 騎士は騎士の姿のまま、騎士でない主人公は住民の弓・石・梯子の姿（鍛冶場の鎧はそのまま）。引いている間の印は、飛び道具の落ちる所の目印（drawGroundMarks）と狙う敵の縁（drawUndead）。
   */
  private drawBodyAloft(g: Game, time: number, pass?: FigurePass): void {
    const k = g.body, e = heroAloft(g)!, pr = this.heroShown(g)!, cl = heroLook(g);
    const ladder = cl?.ladder ?? null, climbing = !!cl;
    const stone = e.draw > 0 && e.ammo ? e.ammo === 'stone' : !!e.stone; // 引いている間は引き始めた時の矢・石で
    // 弓：つがえる（0）→ 引き絞る（1）→ 放つ（2）→ 下ろす（3）。石：持ち上げる（0）→ 投げ下ろす（1）→ 振り下ろし切る（2）→ 戻る（3）。
    let af = -1;
    if (!climbing) {
      if (e.draw > 0) af = stone ? 0 : e.draw < Motion.BOW_DRAW * 0.3 ? 0 : 1;
      else if (e.loose > 0) af = stone ? (e.loose < 0.18 ? 1 : e.loose < 0.38 ? 2 : 3) : e.loose < 0.22 ? 2 : 3;
    }
    // 上を歩いている間（台の上・石壁の通路。§36）は、歩く姿。
    const walking = !climbing && af < 0 && k.moving;
    const frame = af >= 0 ? af : ladder != null ? Math.floor(ladder * 12) : climbing || walking ? Math.floor(time * 6) : 0;
    const st = this.facing.step(k, worldStep(cl ? cl.face : k.facing), (climbing && ladder == null) || walking, frame, time);
    if (pass === 'heading') return;
    const step = viewStep(st, this.cam.angle);
    const deep = k.hp < k.maxHp * 0.4;
    const pose = heroAloftPose({ ladder: ladder != null, climbing, shooting: af >= 0, hurt: k.action === 'hurt' || k.action === 'stagger', walking, stone });
    const sp = personFigure(heroBody(g, deep), pose, { frame, step, sag: deep && climbing && ladder == null });
    if (onTop(e)) {
      // 台・壁の上では、胸壁より下の体を描かない（住民と同じ）。
      this.clipAloft(g, pr, e.perch);
      this.drawSprite(sp, pr.x, pr.y, pr.z, 1, k.action === 'hurt');
      this.drawHeroWound(g); // 胸壁より下に隠れる所は、体と同じく描かない
      this.unclipAloft();
    } else { this.drawSprite(sp, pr.x, pr.y, pr.z, 1, k.action === 'hurt'); this.drawHeroWound(g); }
    // 運んでいる物は、上でも描く所の頭の上に（地面と同じ）。
    this.drawLoad(g, pr.x, pr.y, pr.z + spriteTop(sp) + 3);
  }
  /**
   * 台・壁の上に立つ者の、胸壁より下を描かないように切る（§36）。呼んだ側で unclipAloft する。
   * 見張り台は、手前の胸壁の上の縁の線で切る（立つ所の高さで切ると、立つ所と手前の胸壁の間の床の分だけ脚が消え、宙に浮いて見える）。
   * 手前の胸壁の切れ目（梯子の口・見張り口）は、そこから脚が見えるよう、描く所に足す。
   * 石壁の通路は幅が狭いので、立つ所の高さで切る。
   */
  private clipAloft(g: Game, pr: { x: number; y: number; z: number }, perch: Perch): void {
    const b = g.building(perch.bid);
    let pts: { x: number; y: number }[] | null = null;
    const holes: { x: number; y: number }[][] = [];
    if (b?.type === 'watchtower') {
      // 胸壁の上面の内の縁（板の厚み 1 マスの内側。真ん中から ±6 マス）の角を画面へ投影し、下の側の縁をたどる。
      const h = 6 * BUILDING_SCALE, z = pr.z + 5 * BUILDING_SCALE - 1;
      const c = Math.cos(b.rot), sn = Math.sin(b.rot);
      const q = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([ox, oy]) => this.cam.toScreen(b.x + c * ox - sn * oy, b.y + sn * ox + c * oy, z));
      let li = 0, ri = 0;
      for (let i = 1; i < 4; i++) { if (q[i].x < q[li].x) li = i; if (q[i].x > q[ri].x) ri = i; }
      // 左の角から右の角へ、下（画面で y の大きい）側を通る道。
      // 左の角の隣のうち、左右の角を結ぶ線より下にある方の向きへ回る。
      const n1 = (li + 1) % 4, t = (q[n1].x - q[li].x) / ((q[ri].x - q[li].x) || 1);
      const d = q[n1].y > q[li].y + (q[ri].y - q[li].y) * t ? 1 : 3;
      const a = [li];
      for (let i = (li + d) % 4; i !== ri; i = (i + d) % 4) a.push(i);
      a.push(ri);
      pts = a.map((i) => q[i]);
      // 手前の胸壁の切れ目（梯子の口と見張り口）からは、奥に立つ者の脚が見える。切れ目の形を画面へ投影し、そこも描く所に足す。
      // 胸壁には板の厚みがあるので、切れ目の内の面（真ん中から 6 マス）と外の面（7 マス）を投影した形の重なりだけが見通せる。
      // 面ごとに、その面の縁の角（q の番号）と、面に沿った幅（真ん中からのマス）、高さ（立つ所からのマス）。
      const S = BUILDING_SCALE, near = (i: number, j: number): boolean => a.some((v, k) => k > 0 && ((a[k - 1] === i && v === j) || (a[k - 1] === j && v === i)));
      for (const [i, j, u0, u1, z0, z1] of TOWER_GAPS) {
        if (!near(i, j)) continue;
        // 面の上の点：真ん中から w マス離れた面で、角 i から角 j へ向かう向きに u（真ん中を 0 とする）。
        const [ix, iy] = TOWER_CORNERS[i], [jx, jy] = TOWER_CORNERS[j];
        const mx = (ix + jx) / 2, my = (iy + jy) / 2, dx = Math.sign(jx - ix), dy = Math.sign(jy - iy);
        const at = (w: number, u: number, zz: number) => {
          const ox = (mx * w + dx * u) * S, oy = (my * w + dy * u) * S;
          return this.cam.toScreen(b.x + c * ox - sn * oy, b.y + sn * ox + c * oy, pr.z + zz * S);
        };
        const face = (w: number) => [at(w, u0, z0), at(w, u1, z0), at(w, u1, z1), at(w, u0, z1)];
        const hole = clipConvex(face(6), face(7));
        if (hole.length >= 3) holes.push(hole);
      }
    }
    const path = new MaskPath();
    if (pts) {
      path.moveTo(-1e5, -1e5);
      path.lineTo(-1e5, pts[0].y);
      for (const p of pts) path.lineTo(p.x, p.y);
      path.lineTo(1e5, pts[pts.length - 1].y);
      path.lineTo(1e5, -1e5);
      // 切れ目は上の縁の道と同じ回りで足す（重なっても打ち消さないように。塗りは nonzero）。
      const turn = area([{ x: -1e5, y: -1e5 }, { x: -1e5, y: pts[0].y }, ...pts, { x: 1e5, y: pts[pts.length - 1].y }, { x: 1e5, y: -1e5 }]) > 0;
      for (const h of holes) {
        const o = area(h) > 0 === turn ? h : [...h].reverse();
        path.moveTo(o[0].x, o[0].y);
        for (let k = 1; k < o.length; k++) path.lineTo(o[k].x, o[k].y);
      }
    } else {
      const cut = this.cam.toScreen(pr.x, pr.y, pr.z + perch.cover).y;
      path.rect(-1e5, -1e5, 2e5, cut + 1e5);
    }
    this.ctx.save();
    this.ctx.clip(path);
    if (this.normalsOn) this.post.surfaces.clips.push(path);
    this.aloftClip = path;
  }
  private unclipAloft(): void {
    this.ctx.restore();
    if (this.normalsOn) this.post.surfaces.clips.pop();
    this.aloftClip = null;
  }
  /** 武器を手に立つ住民の姿（主人公と同じ組み立て）：連撃の段ごとの振り、気づいた振りかぶりには盾を構える。 */
  private armedFigure(g: Game, r: Resident, step: number, pose: 'idle' | 'walk' | 'attack' | 'hurt', frame: number, aim: -1 | 1 | undefined, mark: { hurt: boolean; bandage: boolean }, time: number): Sprite {
    const torch = holdsTorch(g, 'r' + r.id);
    let kp: PersonPose = pose;
    if (pose === 'attack') kp = ATTACK_POSE[r.combo ?? 0] ?? 'attack';
    // 振りかぶりに気づいて構えている間（弾く・盾で受ける）は、盾を掲げる。松明を持つ手では構えない。打たれてのけぞる間は構えを見せない。
    if (pose !== 'hurt' && r.state === 'fight' && r.attackT <= 0 && !torch && Brawl.guarding(g, { kind: 'resident', id: r.id, x: r.x, y: r.y })) { kp = 'block'; frame = 0; }
    // 跳び退いている間は、主人公と同じ回避の姿。
    if (r.dodge) { kp = 'dodge'; frame = dodgeFrame(r.dodge, r.heading); }
    const body: Body = { kind: 'armed', look: r.look, off: torch ? 'torch' : 'shield', weapon: armsOf(r.job, r.age).kind, armor: 0, sick: r.infectedDay != null, mark };
    return personFigure(body, kp, { frame, step, aim, flick: pose === 'walk' ? undefined : Math.floor(time * 8) + r.id });
  }

  private drawNpc(g: Game, n: NpcKnight, time: number, pass?: FigurePass): void {
    if (!pass) this.shadow(n.x, n.y, 6, 0.35, n);
    let pose: PersonPose = 'idle';
    let frame = Math.floor(n.anim);
    // 倒れた騎士と、夜明けに人へ戻って眠り込んだ呪われた騎士（§28）は、伏せた姿。
    const asleep = !n.dead && n.rid != null && g.resident(n.rid)?.slumberT != null;
    if (n.dead || asleep) pose = 'down';
    else if (n.action === 'attack') { pose = ATTACK_POSE[n.combo ?? 0] ?? 'attack'; frame = n.actionT < KNIGHT_WIND ? 0 : n.actionT < KNIGHT_HIT + 0.1 ? 1 : 2; } // 連撃の段ごとの姿（主人公と同じ。§44）
    const torch = !n.dead && !asleep && holdsTorch(g, 'n' + n.id); // 暗がりでは松明、明るい所で戦う時は盾（hands.ts）
    if (asleep) { /* 伏せたまま */ }
    else if (n.action === 'hurt') pose = 'hurt';
    else if (n.dodge && !n.dead) { pose = 'dodge'; frame = dodgeFrame(n.dodge, n.facing); } // 跳び退く（主人公と同じ回避の姿）
    else if (n.action === 'none' && !n.dead && !torch && Brawl.guarding(g, { kind: 'npc', id: n.id, x: n.x, y: n.y })) pose = 'block'; // 振りかぶりに気づいて盾を構える（弾く・受ける。§44）
    else if (n.action === 'none' && n.moving) pose = 'walk';
    const step = this.facing.step(n, worldStep(n.facing), pose === 'walk', frame, time);
    if (pass === 'heading') return;
    // 廃村の瓦礫を掘る間は、主人公と同じ、つるはしを振る働く姿（打つ瞬間に音と石片。npc.ts）。
    const dig = pose === 'idle' && !asleep ? digFrame(g, n) : -1;
    const body: Body = { kind: 'knight', off: torch ? 'torch' : 'shield', gear: n.gear };
    const sp = dig >= 0
      ? personFigure(body, 'work', { frame: dig, step: viewStep(step, this.cam.angle), hold: 'pick' })
      : personFigure(body, pose, { frame, step: viewStep(step, this.cam.angle), sag: !n.dead && n.hp < n.maxHp * 0.4, flick: pose === 'walk' ? undefined : Math.floor(time * 8) });
    this.rememberCast(n, sp, pose !== 'down');
    if (pass) return;
    this.drawSprite(sp, n.x + ((n.cowT ?? 0) > 0 ? (Math.floor(time * 28 + n.id) % 2 ? 0.5 : -0.5) : 0), n.y, 0, 1, n.action === 'hurt'); // すくんだ騎士は小刻みに震える
    // 廃村から持ち帰る鉄（§26 I）：肩に担いだ、鈍い鉄色の包み。
    const lz = this.liftAt(n.x, n.y); // 包みと棒も、橋の上・水の中でスプライトと同じだけずらす
    if (!n.dead && n.haul?.phase === 2 && n.haul.got > 0) {
      const s = this.cam.toScreen(n.x, n.y, spriteTop(sp) - 4 + lz), z = this.cam.zoom;
      this.ctx.fillStyle = '#5c5e62';
      this.ctx.fillRect(Math.round(s.x - 3 * z), Math.round(s.y - 2 * z), Math.round(6 * z), Math.round(4 * z));
      this.ctx.fillStyle = '#8a8c90';
      this.ctx.fillRect(Math.round(s.x - 3 * z), Math.round(s.y - 2 * z), Math.round(6 * z), Math.max(1, Math.round(z)));
    }
    if (!n.dead && n.hp < n.maxHp) {
      const s = this.cam.toScreen(n.x, n.y, spriteTop(sp) + 3 + lz);
      this.bar(s.x, s.y, 12 * this.cam.zoom, n.hp / n.maxHp, LIFE_BG, LIFE_FG, `n${n.id}`);
    } else if (!n.dead) this.barGhost(`n${n.id}`, n.hp / n.maxHp);
  }

  /** 体力などの棒。文字のレイヤーに後で描く。 */
  /**
   * 頭上の棒（体力・構え・手当ての進み）。棒は世界の中の物でなく操作のための印なので、「話す」の札や HUD の棒と同じ UI の格子（up）で描く。
   * key を渡すと、減った直後の分を淡く残し、少し遅れて縮める（HUD の体力の棒と同じ見せ方）。
   */
  private bar(x: number, y: number, w: number, f: number, bg: string, fg: string, key?: string): void {
    const shown = key ? this.barGhost(key, f) : f;
    this.deferred.push(() => this.barNow(x, y, w, f, bg, fg, shown));
  }

  /** key の棒の、減った直後の分として残す長さ（最後に減ってから 0.35 秒待ち、1 秒に 0.8 の速さで縮める）。 */
  private barGhost(key: string, f: number): number {
    const now = this.liveT, g = this.ghosts.get(key);
    // 前に見てから間が空いた（画面の外にいた・別の世界の同じ番号）なら、覚えていた長さは使わない。
    if (g && (f >= g.v || now - g.last > 0.5)) { g.v = g.f = f; g.hit = g.last = now; return f; }
    if (!g) {
      // 消えた者・画面の外の者の分をためこまない（新しく覚える時に、しばらく見ていない物から捨てる）。
      if (this.ghosts.size >= 400) for (const [k, o] of this.ghosts) if (now - o.last > 0.5) this.ghosts.delete(k);
      this.ghosts.set(key, { v: f, f, hit: now, last: now });
      return f;
    }
    if (f < g.f) g.hit = now; // また減ったら、待ち直す
    if (now - g.hit > 0.35) g.v = Math.max(f, g.v - (now - g.last) * 0.8);
    g.f = f; g.last = now;
    return g.v;
  }

  private barNow(x: number, y: number, w: number, f: number, bg: string, fg: string, ghost = f): void {
    // 外は角を落とした暗い縁、その内に明るい鉄の縁（暗い壁・夜の地面の前でも棒の形が読める。§40）、
    // 中身は HUD の棒と同じく、上の照り・地の色・下の陰の三段。
    const ctx = this.overlay, u = this.up;
    const n = Math.max(8, Math.round(w / u)), H = BAR_H - 4, W = n + 4, T = BAR_H;
    const x0 = Math.round(x / u - W / 2) * u, y0 = Math.round(y / u - T) * u; // y は棒の下の縁（棒は上へ伸び、頭や下の印にかからない）
    this.barRects.push(x0, y0, W * u, T * u);
    ctx.fillStyle = '#09080a';
    ctx.fillRect(x0 + u, y0, (W - 2) * u, T * u);
    ctx.fillRect(x0, y0 + u, W * u, (T - 2) * u);
    ctx.fillStyle = '#7a736a';
    ctx.fillRect(x0 + u, y0 + u, (W - 2) * u, (T - 2) * u);
    const ix = x0 + 2 * u, iy = y0 + 2 * u;
    ctx.fillStyle = bg;
    ctx.fillRect(ix, iy, n * u, H * u);
    // 少しでも残っていれば一ピクセルは見せる（空の棒は倒れたように見える）。
    const k = Math.ceil(n * clamp(f, 0, 1)), kg = Math.ceil(n * clamp(ghost, 0, 1));
    if (kg > k) { ctx.fillStyle = 'rgba(232,220,192,0.6)'; ctx.fillRect(ix + k * u, iy, (kg - k) * u, H * u); }
    if (k > 0) {
      ctx.fillStyle = fg;
      ctx.fillRect(ix, iy, k * u, H * u);
      ctx.fillStyle = shade(fg, 0.35);
      ctx.fillRect(ix, iy, k * u, u);
      ctx.fillStyle = shade(fg, -0.3);
      ctx.fillRect(ix, iy + (H - 1) * u, k * u, u);
    }
  }

  // ---- 演出 ----

  /** 世界の向き a の、画面の上での単位の向き（カメラの回りと奥行きの潰れを含む）。 */
  private screenDir(x: number, y: number, z: number, a: number): [number, number] {
    const p0 = this.cam.toScreen(x, y, z), p1 = this.cam.toScreen(x + Math.cos(a) * 10, y + Math.sin(a) * 10, z);
    const dx = p1.x - p0.x, dy = p1.y - p0.y, l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }

  /**
   * 灯りに寄る蛾（moths.ts）。灯りごとの群れを、灯りの位置の奥行きで物の列に入れる（手前の建物に隠れ、向こうを向いた家の戸口の群れは家の裏に隠れる）。
   * シーンのテクスチャに描くので、火に照らされた所だけ浮かぶ。羽を開いた時に光を返す所は、あとで光る物のテクスチャに描く（emitMoths）。
   */
  private collectMoths(g: Game, list: Drawable[], time: number): void {
    this.mothTime = time;
    const pts = this.mothPts;
    pts.length = 0;
    const season = seasonOf(g.cal, g.clock.day), weather = Wx.main(g), dk = this.frameDk;
    if (mothSky({ season, weather, dk, threat: 0 }) <= 0) return;
    const cam = this.cam, W = this.canvas.width, H = this.canvas.height;
    for (const l of this.frameLights) {
      if (!mothLight(l)) continue;
      const c = cam.toScreen(l.x, l.y, l.z);
      if (c.x < -40 || c.y < -40 || c.x > W + 40 || c.y > H + 40) continue;
      // 土地：沼と森は虫が多く、灰の荒野には生き物がいない。灯りのそばに亡者が来ると消える。
      const b = g.world.biomeAt(l.x, l.y);
      const sky = mothSky({ season, weather, dk, threat: threatNear(g, l.x, l.y) });
      const n = mothCount(l, sky, b === B_SWAMP ? 1.6 : b === B_FOREST ? 1.3 : b === B_ASH ? 0 : b === B_HIGH ? 0.6 : b === B_BATTLE ? 0.8 : 1);
      if (n <= 0) continue;
      // 光る物のテクスチャは前後を知らないので、手前の建物に隠れた群れは光を返さない。
      const glint = !this.paneHidden(g, { x: l.x, y: l.y, z: l.z, nx: 0, ny: 0 }, true);
      list.push({ key: cam.flatY(l.x, l.y) + 0.5, draw: () => this.drawMoths(l, n, glint) });
    }
  }

  private drawMoths(l: LightSource, n: number, glint: boolean): void {
    const ctx = this.ctx, cam = this.cam, time = this.mothTime, pts = this.mothPts;
    const px = Math.max(1, Math.round(cam.zoom * 0.8));
    // 羽は淡い灰茶（火の粉の橙と見分けられるよう、色を抜いた色）。
    ctx.fillStyle = 'rgb(176,168,150)';
    for (let i = 0; i < n; i++) {
      const m = mothAt(l, i, time);
      const s = cam.toScreen(m.x, m.y, m.z);
      const x = Math.round(s.x), y = Math.round(s.y);
      // 羽を開くと横に二粒、閉じると一粒。
      if (m.wing) { ctx.fillRect(x - px, y, px, px); ctx.fillRect(x + px, y, px, px); }
      ctx.fillRect(x, y, px, px);
      if (m.wing && glint) pts.push(x, y, px);
    }
  }
  /**
   * 地面の小鳥（birds.ts）。画面のそばのマスの群れを、近づく者（主人公・住民・騎士・獣・亡者）と照らして進め、群れごとに奥行きの列に入れる。
   * 待ち伏せている亡者（潜む枝絡み・吊られて待つ吊られ屍）からは逃げない（鳥で待ち伏せを明かさない）。
   */
  private collectBirds(g: Game, view: { x0: number; y0: number; x1: number; y1: number }, list: Drawable[] | null): void {
    const birds = this.birds, land = this.birdLand;
    if (!land) return;
    const season = seasonOf(g.cal, g.clock.day);
    const sky = birdSky({ season, weather: Wx.main(g), dk: this.frameDk });
    const shy = this.birdShy;
    shy.length = 0;
    const m = SHY_UNDEAD + BIRD_CELL;
    const add = (x: number, y: number, r: number) => { if (x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m) shy.push([x, y, r * r]); };
    if (g.body.inside == null) add(g.body.x, g.body.y, SHY);
    // 住民は描く者だけ（主人公自身と騎士の住民は、主人公と騎士として数える）。
    for (const r of g.residents) if (r.alive && r.inside == null && r.id !== g.heroRid && r.job !== 'knight') add(r.x, r.y, SHY);
    for (const n of g.npcs) if (npcPresent(n)) add(n.x, n.y, SHY);
    for (const a of g.animals) if (a.state !== 'down') add(a.x, a.y, SHY);
    for (const u of g.undead) if (u.deadT <= 0 && !u.lurk && !u.hang) add(u.x, u.y, SHY_UNDEAD);
    const cam = this.cam;
    const ix0 = Math.floor(view.x0 / BIRD_CELL), ix1 = Math.floor(view.x1 / BIRD_CELL), iy0 = Math.floor(view.y0 / BIRD_CELL), iy1 = Math.floor(view.y1 / BIRD_CELL);
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const key = iy * 4096 + ix;
      const s = import.meta.env?.DEV && this.control && list ? birds.shown(key) : birds.visit(key, flockAt(land, ix, iy, season, sky), shy);
      if (!s || !s.flock) continue;
      const f = s.flock;
      list?.push({ key: cam.flatY(f.x, f.y), draw: () => this.drawFlock(f, s) });
    }
    birds.sweep();
  }

  private drawFlock(f: Flock, s: FlockState): void {
    const ctx = this.ctx, cam = this.cam, time = this.birds.time;
    const px = Math.max(1, Math.round(cam.zoom * 0.75));
    const pal = BIRD_PAL[f.kind];
    // 画面の向き（右向きなら 1）。世界の向きの x の差を画面へ変換する。
    const face = (x: number, y: number, dx: number) => (cam.toScreen(x + dx, y, 0).x >= cam.toScreen(x, y, 0).x ? 1 : -1);
    for (let i = 0; i < f.n; i++) {
      if (s.st === 'ground') {
        const b = birdOnGround(f, i, time);
        if (cam.buried(b.x, b.y) > 0.5) continue; // 手前の持ち上がった台に隠れた鳥は、台の上に描かない
        const gp = cam.toScreen(b.x, b.y, 0), sp = cam.toScreen(b.x, b.y, b.z);
        const x = Math.round(sp.x), y = Math.round(sp.y), fc = face(b.x, b.y, b.dx || 1);
        // 一粒を、右向きのスプライトのマス (cx, cy) に置く（左向きは裏返す）。
        const dot = (cx: number, cy: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(x + (fc > 0 ? cx : -cx - 1) * px, y + cy * px, px, px); };
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(Math.round(gp.x) - 2 * px, Math.round(gp.y), 3 * px, px);
        // 横から見た姿：上がった尾・背・胸と、前の頭（ついばむ時は頭を下げる）。
        dot(-2, -2, pal.back); dot(-1, -2, pal.back); dot(0, -2, pal.body); dot(-1, -1, pal.body); dot(0, -1, pal.breast);
        if (b.peck) { dot(1, -2, pal.head); dot(1, -1, pal.head); } else { dot(1, -3, pal.head); dot(1, -2, pal.head); }
      } else {
        const b = birdInFlight(f, i, s, time);
        if (b.alpha <= 0) continue;
        const gp = cam.toScreen(b.x, b.y, 0), sp = cam.toScreen(b.x, b.y, b.z);
        const x = Math.round(sp.x), y = Math.round(sp.y), fc = face(b.x, b.y, b.dx);
        const dot = (cx: number, cy: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(x + (fc > 0 ? cx : -cx - 1) * px, y + cy * px, px, px); };
        // 高く上がるほど、地面の影は薄く。
        const hid = cam.buried(b.x, b.y);
        ctx.globalAlpha = b.alpha * Math.max(0, 0.22 - b.z * 0.003);
        ctx.fillStyle = '#000';
        if (hid <= 0.5) ctx.fillRect(Math.round(gp.x) - px, Math.round(gp.y), 2 * px, px);
        // 飛ぶ鳥も、手前の台より低ければ隠れる。
        if (hid > b.z) { ctx.globalAlpha = 1; continue; }
        ctx.globalAlpha = b.alpha;
        dot(-1, 0, pal.back); dot(0, 0, pal.breast); dot(1, 0, pal.head);
        if (b.wing) { dot(-1, -1, pal.body); dot(0, -2, pal.body); } else dot(0, 1, pal.body);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** 蛾を舞わせる時刻（このフレームの ex.time）。 */
  private mothTime = 0;
  /** このフレームの、羽を開いた蛾（画面の x・y・粒の大きさ）。 */
  private mothPts: number[] = [];

  /**
   * 火で落ちた廃村の熾火と、燻る家の跡の根元は、浄められるまで夜にほのかに灯り、ゆっくり明滅する（§51）。
   * 夜は煤も煙も闇に沈むので、灯らないと燻っている町に見えない。昼は火の色が日に紛れるので灯さない。
   */
  private emitEmbers(g: Game, time: number): void {
    const dk = this.frameDk;
    if (dk < EMBER_DARK) return;
    const world = g.world, cam = this.cam, z = cam.zoom, e = this.post.emission, esc = this.layerW / this.canvas.width;
    const W = this.canvas.width, H = this.canvas.height, low = this.fx !== 'high';
    const seen = (x: number, y: number, m: number) => x > -m && y > -m && x < W + m && y < H + m;
    const px = Math.max(1, z * esc);
    for (const m of emberPoints(world)) {
      if (world.sites[m.site]?.purified || settledOver(world, m.x, m.y)) continue;
      const s = cam.toScreen(m.x, m.y, m.z);
      if (!seen(s.x, s.y, 4)) continue;
      const alpha = 0.8 * dk * (0.55 + 0.45 * Math.sin(time * 1.3 + m.ph));
      e.rect(s.x * esc - px / 2, s.y * esc - px / 2, px, px, [255, 128, 44], alpha);
    }
    // 燻る所の根元：煙の出る所の下の、ぼんやりした赤い照り。
    const hr = 10 * z * esc;
    for (const v of this.burntVents(world)) {
      if (world.sites[v.site]?.purified || world.props[v.prop].hidden) continue;
      const s = cam.toScreen(v.x, v.y, 1);
      if (!seen(s.x, s.y, hr / esc)) continue;
      const a = dk * (0.7 + 0.3 * Math.sin(time * 0.9 + v.x));
      if (low) {
        e.rect(s.x * esc - px, s.y * esc - px, px * 2, px * 2, [255, 128, 44], 0.35 * a);
        continue;
      }
      e.halo(s.x * esc, s.y * esc, hr, [255, 110, 40], 0.6 * a, [255, 90, 30]);
    }
  }

  /** 羽を開いた蛾は、火の光を白く返して瞬く（火の粉の橙と見分けがつく）。 */
  private emitMoths(): void {
    const pts = this.mothPts;
    if (!pts.length) return;
    const e = this.post.emission, esc = this.layerW / this.canvas.width;
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i], y = pts[i + 1], px = pts[i + 2];
      e.rect((x - px) * esc, y * esc, Math.max(1, px * 3 * esc), Math.max(1, px * esc), [235, 228, 210], 0.32);
    }
  }

  /** 空を飛ぶ鴉を一羽：小さな黒い「く」の字。flap は翼を上げた（1）か下げた（0）か。 */
  private drawCrow(sx: number, sy: number, flap: number, a: number): void {
    const ctx = this.ctx, z = this.cam.zoom;
    ctx.fillStyle = `rgba(16,14,16,${a})`;
    const x0 = Math.round(sx), y0 = Math.round(sy), w = 1.6 * z;
    // 胴と、上げ下げする左右の翼（翼の先は一段ずつ折れる）。
    ctx.fillRect(x0 - w, y0, 2 * w, 1.5 * w);
    ctx.fillRect(x0 - 3 * w, y0 - flap * w, 2 * w, w);
    ctx.fillRect(x0 + w, y0 - flap * w, 2 * w, w);
    ctx.fillRect(x0 - 4 * w, y0 - flap * 2 * w + (1 - flap) * w, w, w);
    ctx.fillRect(x0 + 3 * w, y0 - flap * 2 * w + (1 - flap) * w, w, w);
  }

  /**
   * 濃い野の上を輪になって舞う鴉（設計書 §53・§60 の手前の野の手がかり）。野の濃さが濃いほど群れの出るマスが増え、
   * 穢れた場所に近づくにつれ空の鴉が増える。昼だけ（夜は塒に帰り、靄が手がかりになる）。
   * どのマスに群れがいるかは世界のマスごとに決まり（保持しない）、時刻で輪の上を回るだけなので、ゲームの状態にはアクセスしない。
   */
  private drawFieldCrows(g: Game, time: number): void {
    if (g.night) return;
    const view = this.cam.viewRect(CROW_CELL);
    const gx0 = Math.floor(view.x0 / CROW_CELL), gx1 = Math.floor(view.x1 / CROW_CELL);
    const gy0 = Math.floor(view.y0 / CROW_CELL), gy1 = Math.floor(view.y1 / CROW_CELL);
    for (let gy = gy0; gy <= gy1; gy++)
      for (let gx = gx0; gx <= gx1; gx++) {
        const h0 = hash2(gx * 7 + 3, gy * 13 + 5);
        const cx = (gx + 0.2 + hash2(gx, gy + 91) * 0.6) * CROW_CELL, cy = (gy + 0.2 + hash2(gx + 57, gy) * 0.6) * CROW_CELL;
        const k = (wildSeen(g, cx, cy) - CROW_AT) / (1 - CROW_AT);
        // 濃いほど群れの出るマスが多い（一様に散らさない。§15）。
        if (k <= 0 || h0 > k * 0.5) continue;
        const n = 3 + Math.floor(hash2(gx + 11, gy + 23) * 4), R = 20 + hash2(gx + 5, gy + 9) * 22;
        const spin = (hash2(gx + 31, gy + 37) < 0.5 ? -1 : 1) * (0.5 + hash2(gx + 41, gy + 43) * 0.4);
        for (let i = 0; i < n; i++) {
          const hi = hash2(gx * 3 + i, gy * 5 + i);
          const a = time * spin + (i / n) * Math.PI * 2 + hi * 0.8, r = R * (0.75 + hi * 0.5);
          const q = this.cam.toScreen(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 70 + hi * 25);
          this.drawCrow(q.x, q.y, Math.sin(time * 9 + i * 1.7) > 0.3 ? 1 : 0, 0.85);
        }
      }
  }

  private drawFx(g: Game, time: number): void {
    const ctx = this.ctx, cam = this.cam, z = cam.zoom;
    for (const c of this.pallList) this.drawPallMotes(c, time);
    for (const f of g.fx) {
      const p = f.t / f.life;
      // 一つ所に出る小さな効果（土埃・火の粉・木屑など）は、手前の持ち上がった台に隠れていれば、台の上に描かない。
      // 広く覆う物（なぎ払い・灰・瘴気）と空を渡る群れ、飛ぶ矢・石（それぞれで測る）は除く。
      // 高い所で散る血は、体と同じだけずらした所から（fxLift）。
      const lift = this.fxLift(g, f), fz = f.z + lift;
      if (!WIDE_FX.has(f.kind) && cam.buried(f.x, f.y) > fz + 2) continue;
      const s = cam.toScreen(f.x, f.y, fz);
      // 血の落ちる分：立つ面（体と同じだけずれている）へ落ちる血は面まで、地面へ落ちる血（石段の横の面をよじ登る間・梯子）は、ずらさない地面まで。
      const fall = f.fall != null && f.fall < f.z ? f.fall : f.z + lift;
      switch (f.kind) {
        case 'sweep': {
          // 祭壇の主のなぎ払い・鐘の横打ち・首切り役人の大斧の跡：得物が通った高さに、ゲームのピクセルの点で赤黒い弧を残す。
          // 振り抜いた先ほど太く、消える時は弧の根元から細っていく。span が負なら、角度の小さい側が振り抜いた先。
          const R = f.r ?? 40, span = f.span ?? 2.6, a0 = f.angle! - span / 2, n = Math.ceil((Math.abs(span) * R) / 0.7);
          const wide = f.r != null, thick = wide ? Math.max(2, Math.round(R / 12)) : 3;
          const body: [number, number][] = [], edge: [number, number][] = [], wake: [number, number][] = [];
          for (let i = 0; i <= n; i++) {
            const t = i / n;
            if (t < p * 0.8) continue;
            const a = a0 + span * t, c = Math.cos(a), sn = Math.sin(a);
            if (!wide) {
              for (let k = 0; k < (t > 0.5 ? 3 : 2); k++) body.push([f.x + c * (R - k), f.y + sn * (R - k)]);
              continue;
            }
            // 大きな得物：刃の外縁は白く細く、その内に赤黒い帯、さらに内へ風に巻かれた淡い点が抜けていく。
            const w = Math.max(1, Math.round(thick * (0.3 + 0.7 * t) * (1 - p * 0.6)));
            edge.push([f.x + c * R, f.y + sn * R]);
            for (let k = 1; k <= w; k++) body.push([f.x + c * (R - k), f.y + sn * (R - k)]);
            if (hash2(i, 31) < 0.45 * t) wake.push([f.x + c * (R - w - 1 - hash2(i, 7) * w), f.y + sn * (R - w - 1 - hash2(i, 7) * w)]);
          }
          if (!wide) { this.pixelDots(body, [190, 90, 70], 0.85 * (1 - p), false, 12); break; }
          const h = f.z ?? 0, al = 1 - p;
          // 大斧そのものの跡は主の姿に重ねて描くので、こちらは届いた所を示す薄い弧に留める。
          this.pixelDots(wake, [120, 104, 92], 0.4 * al, false, h);
          this.pixelDots(body, [96, 26, 20], 0.55 * al, true, h);
          this.pixelDots(edge, [226, 206, 176], 0.75 * al * al, false, h);
          break;
        }
        case 'crack': {
          // 大斧が打ち込まれた地面の割れ目：芯から暗いひびが一瞬で走り、ゆっくり土に埋もれていく。
          const grow = clamp(f.t / 0.12, 0, 1), al = p < 0.7 ? 1 : (1 - p) / 0.3, pts: [number, number][] = [], lips: [number, number][] = [];
          for (let j = 0; j < 7; j++) {
            let a = (f.angle ?? 0) + (j / 7) * Math.PI * 2 + (fxHash(f, j) - 0.5) * 0.7, x = f.x, y = f.y;
            const len = (10 + fxHash(f, j + 9) * 14) * grow;
            for (let d = 0; d < len; d += 0.7) {
              a += (fxHash(f, j * 31 + Math.floor(d / 3)) - 0.5) * 0.5;
              x += Math.cos(a) * 0.7; y += Math.sin(a) * 0.7;
              pts.push([x, y]);
              if (d < len * 0.4) pts.push([x + 0.7, y]);
              if (d < len * 0.6) lips.push([x + 1, y + 1]);
            }
          }
          this.pixelFill(f.x, f.y, 6, (x, y) => Math.hypot(x * 0.8, y) < 4.5, [14, 10, 8], 0.85 * al);
          this.pixelDots(lips, [150, 132, 106], 0.45 * al);
          this.pixelDots(pts, [16, 11, 9], 0.9 * al);
          break;
        }
        case 'heat':
          // 呪われた傷の疼きは、主人公を描く時に重ねる（手前の建物や木の上に出ないように。drawHeroWound）。
          break;
        case 'wind':
          // 冷たい風は、風に運ばれるパーティクルと煙のなびきで見せる（stepMotes）。風そのものは描かない。
          break;
        case 'flock': {
          // 鴉の群れ：小さな黒い「く」の字が羽ばたきながら、決まった向きへ高く渡っていく（設計書 §41）。
          const dir = f.angle ?? 0;
          for (let i = 0; i < 14; i++) {
            const h1 = fxHash(f, i), h2 = fxHash(f, i + 17);
            const start = h1 * 0.8; // 一斉ではなく、ばらばらに飛び立つ
            const t = f.t - start;
            if (t < 0) continue;
            const dd = t * (70 + h2 * 30);
            const side = (h2 - 0.5) * 60;
            const wx = f.x + Math.cos(dir) * dd - Math.sin(dir) * side, wy = f.y + Math.sin(dir) * dd + Math.cos(dir) * side;
            const q = cam.toScreen(wx, wy, f.z + Math.min(t, 1.5) * 50 + t * 6);
            const a = Math.min(1, t * 3, (f.life - f.t) / 1.2);
            if (a <= 0) continue;
            this.drawCrow(q.x, q.y, Math.sin((f.t + h1) * 18) > 0 ? 1 : 0, a);
          }
          break;
        }
        case 'spark': {
          if (f.angle == null) {
            for (let i = 0; i < 5; i++) {
              const a = i * 1.3 + f.x;
              const r = p * 10 * z;
              ctx.fillStyle = `rgba(240,210,140,${1 - p})`;
              ctx.fillRect(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.6 - p * 4 * z, z, z);
            }
            break;
          }
          // 打った向きの先へ、骨の欠片と火花が速く散る（先ほど速く、細い筋を引く。§38）。とどめ（big）は多く遠くまで（§44）。
          const [ux, uy] = this.screenDir(f.x, f.y, f.z, f.angle);
          for (let i = 0; i < (f.big ? 14 : 7); i++) {
            const h = fxHash(f, i), a = Math.atan2(uy, ux) + (h - 0.5) * (f.big ? 2 : 1.5), sp = (12 + fxHash(f, i + 9) * 14) * z * (f.big ? 1.6 : 1);
            const r = (1 - (1 - p) * (1 - p)) * sp, cx = s.x + Math.cos(a) * r, cy = s.y + Math.sin(a) * r * 0.75 - p * 3 * z;
            ctx.fillStyle = i % 3 ? `rgba(240,214,150,${1 - p})` : `rgba(226,220,204,${1 - p})`;
            ctx.fillRect(cx, cy, z, z);
            if (p < 0.5) ctx.fillRect(cx - Math.cos(a) * 2 * z, cy - Math.sin(a) * 1.5 * z, z, z);
          }
          break;
        }
        case 'blood': {
          if (f.angle == null) {
            // 真下・真上から来た一撃（打った者が打たれた者と同じ所）や、打った者の分からない傷：横から打たれていないので、血は体の
            // 両脇へ分かれて跳ね、落ちる（輪に並べない）。パーティクルごとに速さ・大きさを変える。
            const t = Math.min(1, p * 1.6), al = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4 * 0.7;
            for (let i = 0; i < 8; i++) {
              const h = fxHash(f, i), a = (i % 2 ? 0 : Math.PI) + (h - 0.5) * 1.4, sp = (3 + fxHash(f, i + 5) * 8) * z;
              const up = Math.sin(t * Math.PI) * (2 + fxHash(f, i + 9) * 4) * z, drop = t * fall * z;
              const sz = Math.max(1, Math.round((i % 3 === 0 ? 2 : 1) * z));
              ctx.fillStyle = i % 3 === 0 ? `rgba(168,34,26,${al})` : i % 3 === 1 ? `rgba(122,24,20,${al})` : `rgba(84,16,14,${al})`;
              ctx.fillRect(Math.round(s.x + Math.cos(a) * sp * t), Math.round(s.y + Math.sin(a) * sp * t * 0.6 - up + drop), sz, sz);
            }
            break;
          }
          // 打った向きの先へ、血が弧を描いて飛び、地面へ落ちる（§38）。夜の暗い地面に沈まないよう、濃い赤に明るい赤を混ぜ、
          // パーティクルを多く大きめにする（§44）。とどめの一撃（big）は、さらに多く遠くまで飛ぶ。
          const [ux, uy] = this.screenDir(f.x, f.y, fz, f.angle);
          const base = Math.atan2(uy, ux), fallPx = fall * z, n = f.big ? 18 : 11, reach = f.big ? 1.7 : 1;
          for (let i = 0; i < n; i++) {
            const h = fxHash(f, i), a = base + (h - 0.5) * (f.big ? 1.6 : 1.2), sp = (8 + fxHash(f, i + 5) * 14) * z * reach;
            const r = Math.min(1, p * 1.6) * sp, up = Math.sin(Math.min(1, p * 1.6) * Math.PI) * (2 + h * 4) * z;
            const drop = Math.min(1, p * 1.6) * fallPx;
            const sz = Math.max(1, Math.round((i % 4 === 0 ? 2 : i % 4 === 1 ? 1.5 : 1) * z));
            const al = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4 * 0.7;
            ctx.fillStyle = i % 3 === 0 ? `rgba(168,34,26,${al})` : i % 3 === 1 ? `rgba(122,24,20,${al})` : `rgba(84,16,14,${al})`;
            ctx.fillRect(Math.round(s.x + Math.cos(a) * r), Math.round(s.y + Math.sin(a) * r * 0.6 - up + drop), sz, sz);
          }
          break;
        }
        case 'stain': break; // 地面の印と一緒に、人物より下に描く（drawGroundMarks）
        case 'dust': {
          // 土埃：ゲームのピクセルの市松の点で、輪の形に広がりながら薄れる（真ん中から先に晴れる）。
          const R = 4 + p * 10, hole = R * p * 0.7;
          this.pixelFill(f.x, f.y, R, (x, y) => { const d = Math.hypot(x, y); return d < R && d >= hole; }, [120, 112, 96], 0.45 * (1 - p), fz);
          break;
        }
        case 'burn':
          ctx.fillStyle = `rgba(${200 + 40 * (1 - p)},${120 * (1 - p) + 60},40,${0.8 * (1 - p)})`;
          ctx.fillRect(s.x - z, s.y - p * 14 * z, z * 2, z * 2);
          break;
        case 'ash': case 'gas': break; // 地面を覆う所は人物より下に（drawPalls）、粒は効果の終わりにまとめて描く（drawPallMotes）
        case 'mud':
          for (let i = 0; i < 7; i++) {
            const a = i * 0.9 + f.x;
            const r = (0.4 + p) * 9 * z;
            ctx.fillStyle = `rgba(58,52,36,${0.9 * (1 - p)})`;
            const px = Math.max(1, Math.round(z)), sz = (i % 2 ? 2 : 1) * px;
            ctx.fillRect(Math.round((s.x + Math.cos(a) * r) / px) * px, Math.round((s.y + Math.sin(a) * r * 0.5 - (1 - p) * 6 * z) / px) * px, sz, sz);
          }
          break;
        case 'arrow': {
          // 刺さって残る矢は、建物や人に隠れるよう奥行きの順に描く（collect）。ここでは飛んでいる間だけ。
          if (!arrowStuck(f)) this.drawArrow(g, f);
          break;
        }
        case 'chips': {
          // 斧・つるはし・鍬が打った所から飛ぶ木屑・石片・土くれ：打った人の方へ跳ね、放物線を描いて落ちる。
          const col = f.color === 'wood' ? [176, 138, 92] : f.color === 'shaving' ? [214, 190, 146] : f.color === 'leaf' ? [118, 146, 76] : f.color === 'straw' ? [196, 170, 104] : f.color === 'soil' ? [92, 74, 54] : f.color === 'salt' ? [232, 228, 214] : [150, 146, 136];
          const base = f.angle ?? 0;
          // 小刀の削り屑・摘んだ薬草の葉くず・刈った穂の藁くずは、少なく小さく、手元からこぼれるだけ。
          const shaving = f.color === 'shaving' || f.color === 'leaf' || f.color === 'straw', many = shaving ? 3 : 7, reach = shaving ? 0.35 : 1;
          for (let i = 0; i < many; i++) {
            const h = Math.sin(i * 12.9898 + f.x * 0.37 + f.y * 0.11) * 43758.5453;
            const u = h - Math.floor(h);
            const a = base + (u - 0.5) * 2.2, sp = (7 + u * 9) * reach;
            const up = (9 + ((i * 7) % 5) * 2.5) * reach;
            const hz = f.z + up * p - 30 * p * p;
            if (hz < 0) continue;
            const q = cam.toScreen(f.x + Math.cos(a) * sp * p, f.y + Math.sin(a) * sp * p, hz);
            const px = Math.max(1, Math.round(z)), sz = (i % 3 === 0 ? 2 : 1) * px;
            ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${p < 0.7 ? 1 : (1 - p) / 0.3})`;
            ctx.fillRect(Math.round(q.x / px) * px, Math.round(q.y / px) * px, sz, sz);
          }
          if (shaving) { /* 閃きも土煙もない */ } else if (f.color !== 'soil') {
            // 打った所の小さな白い閃き（最初の一瞬）。
            if (p < 0.15) { const q = cam.toScreen(f.x, f.y, f.z); ctx.fillStyle = `rgba(250,240,220,${1 - p / 0.15})`; ctx.fillRect(q.x - z, q.y - z, 2 * z, 2 * z); }
          } else {
            const R = 2 + p * 6;
            this.pixelFill(f.x, f.y, R, (x, y) => Math.hypot(x, y) < R, [92, 74, 54], 0.35 * (1 - p), fz);
          }
          break;
        }
        case 'impact': {
          // 一撃が当たった瞬間の火の粉（§38・§44）。線は引かず、当たった所から点の粒が散る。
          // 斬る：打った向きの先へ扇に広く散り、斬った向きへ流れる。突く：打った向きへ細く速く抜ける。打つ：まわりへ丸く弾け、土埃の粒が落ちる。
          // 向きのない当たりは、まわりへ少し。始めの一瞬だけ、当たった所の芯が小さく光る。
          const style = f.angle == null ? 'none' : f.style ?? 'cut';
          const base = f.angle ?? 0;
          const n = (style === 'blunt' ? 10 : style === 'pierce' ? 6 : style === 'none' ? 5 : 8) * (f.big ? 2 : 1), far = f.big ? 1.6 : 1;
          for (let i = 0; i < n; i++) {
            const h = Math.sin(i * 12.9898 + f.x * 0.37 + f.y * 0.11) * 43758.5453, u = h - Math.floor(h);
            const h2 = Math.sin(i * 78.233 + f.y * 0.29) * 12543.853, v = h2 - Math.floor(h2);
            let a: number, sp: number, up: number;
            if (style === 'pierce') { a = base + (u - 0.5) * 0.7; sp = 20 + v * 14; up = 2 + v * 4; }
            else if (style === 'blunt') { a = base + (i / n) * Math.PI * 2 + (u - 0.5) * 0.5; sp = 8 + v * 8; up = 6 + u * 6; }
            else if (style === 'none') { a = (i / n) * Math.PI * 2 + u; sp = 6 + v * 6; up = 5 + u * 4; }
            else { a = base + (u - 0.5) * 2.0 + 0.35; sp = 12 + v * 14; up = 4 + u * 7; }
            const life = 0.55 + v * 0.45; // パーティクルごとに消える時を違える（一斉に消えない）
            if (p > life) continue;
            const t = p / life, ease = 1 - (1 - t) * (1 - t);
            const hz = f.z + up * ease - 14 * t * t;
            sp *= far;
            const q = cam.toScreen(f.x + Math.cos(a) * sp * ease, f.y + Math.sin(a) * sp * ease, Math.max(0, hz));
            // 白に近い黄から、橙、暗い赤へ冷える。打つ当たりの半分は、くすんだ土埃の粒。
            const dust = style === 'blunt' && i % 2 === 1;
            const col = dust ? [150, 140, 122] : t < 0.25 ? [255, 238, 190] : t < 0.6 ? [244, 170, 84] : [178, 84, 46];
            const al = t < 0.6 ? 1 : (1 - t) / 0.4;
            const sz = Math.max(1, Math.round((i % 3 === 0 && t < 0.5 ? 2 : 1) * z));
            ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al})`;
            ctx.fillRect(Math.round(q.x - sz / 2), Math.round(q.y - sz / 2), sz, sz);
            // 速いパーティクルは、来た所に一つ淡い点を残す（線ではなく点の尾）。
            if (!dust && t < 0.5 && style !== 'none') {
              const b2 = Math.max(0, ease - 0.18);
              const q2 = cam.toScreen(f.x + Math.cos(a) * sp * b2, f.y + Math.sin(a) * sp * b2, Math.max(0, f.z + up * b2));
              ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al * 0.45})`;
              ctx.fillRect(Math.round(q2.x - sz / 2), Math.round(q2.y - sz / 2), sz, sz);
            }
          }
          if (p < (f.big ? 0.3 : 0.22)) {
            const c = Math.max(1, Math.round((p < 0.1 ? (f.big ? 5 : 3) : 2) * z));
            ctx.fillStyle = `rgba(255,244,214,${1 - p / (f.big ? 0.3 : 0.22)})`;
            ctx.fillRect(Math.round(s.x - c / 2), Math.round(s.y - c / 2), c, c);
          }
          break;
        }
        case 'parry': {
          // 主人公の弾き：盾の縁の白い閃光と、打った者の方へ大きく扇に飛ぶ火花。見下ろしの距離でも弾いたと分かる大きさにする。
          // 火花は打った向きを芯に扇へ並べ、乱数（fxHash）は扇の中の揺らぎだけに使う（§15）。止まり（hitStop）の間は最初の閃光のまま止まる。
          const [ux, uy] = this.screenDir(f.x, f.y, f.z, f.angle ?? 0);
          const base = Math.atan2(uy, ux), N = 18;
          for (let i = 0; i < N; i++) {
            const h = fxHash(f, i), v = fxHash(f, i + 31), life = 0.55 + v * 0.45;
            if (p > life) continue;
            const t = p / life, ease = 1 - (1 - t) * (1 - t);
            const a = base + ((i + 0.5) / N - 0.5) * 2.2 + (h - 0.5) * 0.25, sp = (22 + v * 26) * z;
            const r = ease * sp, cx = s.x + Math.cos(a) * r, cy = s.y + Math.sin(a) * r * 0.75 - (1 - t) * t * 10 * z + t * t * 8 * z;
            const col = t < 0.3 ? [255, 246, 220] : t < 0.65 ? [250, 196, 104] : [196, 96, 48];
            const al = t < 0.6 ? 1 : (1 - t) / 0.4, sz = Math.max(1, Math.round((t < 0.4 ? 2 : 1) * z));
            ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al})`;
            ctx.fillRect(Math.round(cx - sz / 2), Math.round(cy - sz / 2), sz, sz);
            // 速いうちは、来た所へ点を二つ残して筋に見せる（線は引かない）。
            if (t < 0.45) for (let j = 1; j <= 2; j++) {
              const b2 = Math.max(0, ease - 0.09 * j), r2 = b2 * sp;
              ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al * (0.6 - 0.22 * j)})`;
              ctx.fillRect(Math.round(s.x + Math.cos(a) * r2 - sz / 2), Math.round(s.y + Math.sin(a) * r2 * 0.75 - sz / 2), sz, sz);
            }
          }
          // 閃光：始めの一瞬だけの白い芯（線の筋は引かない。まわりの光は光る物のレイヤーの emitFx）。
          if (p < 0.28) {
            const q = 1 - p / 0.28, c = Math.max(2, Math.round((3 + 5 * q) * z));
            ctx.fillStyle = `rgba(255,252,240,${Math.min(1, 0.4 + q)})`;
            ctx.fillRect(Math.round(s.x - c / 2), Math.round(s.y - c / 2), c, c);
          }
          break;
        }
        case 'stone': {
          // 高い所から落とした石（§36）：放り出して落ち、地面で少し転がって消える。
          const fl = Math.min(1, p / 0.7);
          const x = lerp(f.x, f.tx!, Math.min(1, fl * 1.4)), y = lerp(f.y, f.ty!, Math.min(1, fl * 1.4));
          // 高さは地面の見た目の高さを含めてつなぐ（崖の縁を越える所で跳ばないように。drawArrow と同じ）。
          const h = lerp(f.z + this.fxLift(g, f) + cam.groundAt(f.x, f.y), f.tz! + cam.groundAt(f.tx!, f.ty!), fl * fl) - cam.groundAt(x, y);
          const q = cam.toScreen(x, y, h);
          ctx.fillStyle = `rgba(120,116,108,${p < 0.7 ? 1 : (1 - p) / 0.3})`;
          ctx.fillRect(q.x - 1.5 * z, q.y - 1.5 * z, 3 * z, 3 * z);
          ctx.fillStyle = `rgba(70,66,60,${p < 0.7 ? 1 : (1 - p) / 0.3})`;
          ctx.fillRect(q.x - 1.5 * z, q.y + 0.5 * z, 3 * z, z);
          break;
        }
        case 'herb':
          // 薬草を煎じた緑の湯気（§40）：淡い緑の粒がゆらぎながら昇り、薄れる。
          for (let i = 0; i < 7; i++) {
            const a = i * 0.9 + time * 1.3, rise = p * 20 + (i % 3) * 3;
            ctx.fillStyle = `rgba(150,196,120,${0.75 * (1 - p)})`;
            ctx.fillRect(s.x + Math.sin(a + p * 4) * (4 + i) * z * 0.6, s.y - rise * z, z * (i % 2 ? 1 : 2), z);
          }
          break;
        case 'heal':
          for (let i = 0; i < 6; i++) {
            const a = i * 1.05 + time;
            ctx.fillStyle = `rgba(214,190,120,${0.9 * (1 - p)})`;
            ctx.fillRect(s.x + Math.cos(a) * 8 * z, s.y - p * 16 * z + Math.sin(a) * 3 * z, z, z);
          }
          break;
      }
    }
  }

  /**
   * 光る物のレイヤーに重ねる演出：手当てを終えた金の粒（drawFx でシーンに描いた粒と同じ所）を、
   * 火の粉と同じくアルファ付きで描いて淡く光らせる（§40）。光る物のレイヤーを空けた後に呼ぶ。
   */
  private emitFx(g: Game, time: number): void {
    const cam = this.cam, z = cam.zoom, e = this.post.emission, esc = this.layerW / this.canvas.width;
    for (const f of g.fx) {
      // 弾きの閃光（drawFx の 'parry'）は、光る物のレイヤーにも置いて夜の暗さに沈まないようにする。
      if (f.kind === 'parry' && f.t < f.life * 0.3 && cam.buried(f.x, f.y) <= f.z + 2) {
        const q = 1 - f.t / (f.life * 0.3), s = cam.toScreen(f.x, f.y, f.z), r = (6 + 7 * q) * z * esc; // 体の形を覆わない広さ
        e.halo(s.x * esc, s.y * esc, r, [255, 246, 224], 0.45 * q, [255, 236, 200]);
        continue;
      }
      if (f.kind !== 'heal' || cam.buried(f.x, f.y) > f.z + 2) continue; // シーンのパーティクル（drawFx）と同じく、台に隠れた所では光らせない
      const p = f.t / f.life, s = cam.toScreen(f.x, f.y, f.z);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + time;
        e.rect((s.x + Math.cos(a) * 8 * z) * esc, (s.y - p * 16 * z + Math.sin(a) * 3 * z) * esc, Math.max(1, z * esc), Math.max(1, z * esc), [255, 220, 140], 0.8 * (1 - p));
      }
    }
  }

  /** 浮かぶ文字（文字のレイヤー）。 */
  private drawTextFx(g: Game): void {
    const ctx = this.overlay, cam = this.cam, z = cam.zoom;
    ctx.font = this.pixelFont();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const f of g.fx) {
      if (f.kind !== 'text') continue;
      const p = f.t / f.life;
      if (p > 0.85) continue;
      const s = cam.toScreen(f.x, f.y, f.z);
      const ty = Math.round(s.y - Math.min(p * 3, 1) * 8 * z);
      ctx.fillStyle = '#050405';
      ctx.fillText(f.text ?? '', Math.round(s.x) + this.up, ty + this.up);
      ctx.fillStyle = f.color ?? '#e0c070';
      ctx.fillText(f.text ?? '', Math.round(s.x), ty);
    }
  }

  /** UI と同じマスの 1 ピクセル（画面の実ピクセル）。 */
  private get up(): number {
    return this.uiScale * this.dpr;
  }

  private pixelFont(small = false): string {
    return small ? `${8 * this.up}px Misaki, monospace` : `${14 * this.up}px Shinonome, monospace`;
  }

  /** ドットの枠の箱。kind: 羊皮紙（吹き出し）か黒鉄（案内）。 */
  private pixelBox(x: number, y: number, w: number, h: number, kind: 'parch' | 'iron'): void {
    const ctx = this.overlay, u = this.up;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const [outer, edge, fill] = kind === 'parch' ? ['#2a1f16', '#a88a5c', '#d2bf96'] : ['#09080a', '#6b6560', '#1e1d20'];
    ctx.fillStyle = outer;
    ctx.fillRect(x + u, y, w - 2 * u, h);
    ctx.fillRect(x, y + u, w, h - 2 * u);
    ctx.fillStyle = edge;
    ctx.fillRect(x + u, y + u, w - 2 * u, h - 2 * u);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, h - 4 * u);
  }

  private drawBubbles(g: Game, ex: RenderExtras): void {
    const ctx = this.overlay, cam = this.cam, u = this.up;
    ctx.font = this.pixelFont();
    // 「F：話す」などの案内の表示（drawPrompt と同じ高さ）。吹き出しが重なれば、表示の上へ逃がす。
    const pb = ex.prompt ? this.promptBox(ex.prompt) : null;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    // 住民と、NPC の騎士（主を討ちに行く時の台詞。設計書 §41）。
    const speakers: { x: number; y: number; z: number; text: string }[] = [];
    if (!g.flowing?.between && !this.scenery) {
      for (const r of g.residents) {
        // 主人公（体を描く）と騎士の住民（描かない。NPC の騎士は下で体の頭の上に出す）は、住民の記録の吹き出しを出さない。
        if (!r.alive || !r.sayText || r.inside != null || r.sayT < 0.25 || r.id === g.heroRid || r.job === 'knight') continue;
        const at = poseOf(g, r), e = at && g.watchPerch.get(r.id), p = at && e ? this.shownAloft(g, at, e.perch) : at; // 見張り台・石壁の上の者は、描く所の頭の上に
        speakers.push({ x: p?.x ?? r.x, y: p?.y ?? r.y, z: (p?.z ?? 0) + residentTopOf(r) + 6, text: r.sayText });
      }
      for (const n of g.npcs) if (npcAfoot(g, n) && n.sayText && (n.sayT ?? 0) >= 0.25) speakers.push({ x: n.x, y: n.y, z: KNIGHT_TOP, text: n.sayText });
    }
    for (const r of speakers) {
      const s = cam.toScreen(r.x, r.y, r.z);
      const lines = this.bubbleLines(r.text);
      let tw = 0;
      for (const l of lines) tw = Math.max(tw, Math.ceil(ctx.measureText(l).width));
      // 行の送り 16 のうち字は上の 14 なので、下の余白は送りの残り 2 の分だけ減らす。
      const w = tw + (2 + BUBBLE_PAD_X) * 2 * u, h = lines.length * BUBBLE_LH * u + (2 + BUBBLE_PAD_Y) * 2 * u - 2 * u;
      const bx = Math.round(s.x - w / 2);
      // 頭上の棒・見守る印・名札に重なるなら上へよけ、「話す」の札に重なるなら札の上へよける。
      let by = this.liftClear(bx, Math.round(s.y - h - 4 * u), w, h + 3 * u);
      if (pb && bx < pb.bx + pb.w && pb.bx < bx + w && by < pb.by + pb.h && pb.by < by + h + 3 * u) by = Math.max(0, pb.by - h - 4 * u);
      this.pixelBox(bx, by, w, h, 'parch');
      // しっぽ（階段状）。
      ctx.fillStyle = '#2a1f16';
      const tx = Math.round(s.x);
      ctx.fillRect(tx - 3 * u, by + h - u, 6 * u, u);
      ctx.fillRect(tx - 2 * u, by + h, 4 * u, u);
      ctx.fillRect(tx - u, by + h + u, 2 * u, u);
      ctx.fillStyle = '#d2bf96';
      ctx.fillRect(tx - 2 * u, by + h - 2 * u, 4 * u, 2 * u);
      ctx.fillRect(tx - u, by + h, 2 * u, u);
      ctx.fillStyle = '#2a1f16';
      for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], bx + (2 + BUBBLE_PAD_X) * u, by + (2 + BUBBLE_PAD_Y) * u + i * BUBBLE_LH * u);
    }
  }

  /** 吹き出しの台詞を行に分ける（全角 BUBBLE_COLS 字まで）。同じ台詞は毎フレーム測り直さない。 */
  private bubbleLines(text: string): string[] {
    const key = `${this.up}|${text}`;
    let lines = this.bubbleCache.get(key);
    if (!lines) {
      const ctx = this.overlay;
      const widths = new Map<string, number>();
      const widthOf = (ch: string) => {
        let v = widths.get(ch);
        if (v == null) { v = ctx.measureText(ch).width; widths.set(ch, v); }
        return v;
      };
      lines = wrapLines(text, widthOf('あ') * BUBBLE_COLS + 0.5, widthOf);
      if (this.bubbleCache.size > 64) this.bubbleCache.clear();
      this.bubbleCache.set(key, lines);
    }
    return lines;
  }

  /** 「F：話す」などの札の箱（drawPrompt と、吹き出しをよける drawBubbles で同じ所を使う）。font は pixelFont() にしておく。 */
  private promptBox(pr: NonNullable<RenderExtras['prompt']>): { bx: number; by: number; w: number; h: number } {
    const u = this.up, s = this.cam.toScreen(pr.x, pr.y, pr.z);
    const w = Math.ceil(this.overlay.measureText(pr.text.replace(/^F：/, '')).width) + 14 * u + 12 * u, h = 20 * u;
    const bx = Math.round(s.x - w / 2);
    return { bx, by: this.liftClear(bx, Math.round(s.y - h), w, h), w, h };
  }

  /** 箱（x, y, w, h）が頭上の棒・見守る印・名札（barRects）に重なるなら、重ならない所まで上へ上げた y（画面の上の縁より上へは出さない）。 */
  private liftClear(x: number, y: number, w: number, h: number): number {
    const R = this.barRects, u = this.up;
    for (let moved = true, n = 0; moved && n < 4; n++) {
      moved = false;
      for (let i = 0; i < R.length; i += 4) {
        if (x < R[i] + R[i + 2] && R[i] < x + w && y < R[i + 1] + R[i + 3] && R[i + 1] < y + h) { y = R[i + 1] - h - u; moved = true; }
      }
    }
    return Math.max(0, y);
  }

  private drawPrompt(ex: RenderExtras): void {
    if (!ex.prompt) return;
    const ctx = this.overlay, u = this.up;
    ctx.font = this.pixelFont();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const text = ex.prompt.text.replace(/^F：/, '');
    const key = 14 * u;
    const { bx, by, w, h } = this.promptBox(ex.prompt);
    this.pixelBox(bx, by, w, h, 'iron');
    // キーの表示。
    ctx.fillStyle = '#c8a860';
    ctx.fillRect(bx + 3 * u, by + 3 * u, key, h - 6 * u);
    ctx.fillStyle = '#09080a';
    ctx.fillRect(bx + 4 * u, by + 4 * u, key - 2 * u, h - 8 * u);
    ctx.fillStyle = '#c8a860';
    ctx.fillText('F', bx + 3 * u + (key - Math.ceil(ctx.measureText('F').width)) / 2, by + 3 * u);
    ctx.fillStyle = '#050405';
    ctx.fillText(text, bx + key + 7 * u + u, by + 3 * u + u);
    ctx.fillStyle = '#d8ceb8';
    ctx.fillText(text, bx + key + 7 * u, by + 3 * u);
  }

  /** 選んだ住民が画面の外にいれば、画面端にドットの矢印を出す。 */
  private drawTracker(g: Game, ex: RenderExtras): void {
    if (ex.tracked == null) return;
    const r = g.resident(ex.tracked);
    const at = r && personAt(g, r); // 騎士は体の所。獣の姿で出ている間は矢印を出さない
    if (!at) return;
    const b = at.inside != null ? g.building(at.inside) : null;
    const x = b ? b.x : at.x, y = b ? b.y : at.y;
    const edge = this.edgeArrow(x, y, 10);
    if (!edge) return;
    const { px, py, dx, dy } = edge;
    const ctx = this.overlay, u = this.up;
    ctx.font = this.pixelFont();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const lx = Math.round(px - dx * 24 * u), ly = Math.round(py - dy * 18 * u - 7 * u);
    ctx.fillStyle = '#050405';
    ctx.fillText(r.name, lx + u, ly + u);
    ctx.fillStyle = '#e0c070';
    ctx.fillText(r.name, lx, ly);
  }

  /** 行き先の印（§31）：届け先の上に運んでいる物のアイコンを浮かべる。届け先が画面の外なら、画面端に矢印を一つ。 */
  private drawMarks(g: Game, ex: RenderExtras): void {
    const k = g.body;
    if (k.corpse == null && !Object.values(k.carrying).some((n) => n) && !g.residents.some((r) => r.trip?.follow)) return;
    const { marks, arrow } = destinations(g);
    const u = this.up, W = this.canvas.width, H = this.canvas.height;
    const bob = Math.round(Math.sin(ex.time * 2.4) * 1.5) * u;
    for (const m of marks) {
      const s = this.cam.toScreen(m.x, m.y, m.z);
      if (s.x < -40 * u || s.x > W + 40 * u || s.y < -40 * u || s.y > H + 40 * u) continue;
      this.markBadge(m.icons, s.x, s.y - 8 * u + bob, true);
    }
    if (!arrow) return;
    const edge = this.edgeArrow(arrow.x, arrow.y, arrow.z);
    if (!edge) return;
    this.markBadge(arrow.icons, edge.px - edge.dx * 30 * u, edge.py - edge.dy * 24 * u + 12 * u, false);
  }

  /** アイコンを並べた小さな表示（アイコンは 2 倍）。下端の中ほどが (x, y)。tail なら下に小さな尖りを付ける。 */
  private markBadge(icons: MarkIcon[], x: number, y: number, tail: boolean): void {
    const ctx = this.overlay, u = this.up, q = 2 * u;
    const tiles: Tile[] = [];
    for (const name of icons) {
      let tile = this.badges.get(name);
      if (!tile?.touch()) {
        const img = iconPixels(name);
        if (!img) continue;
        tile = masks.allocate(img.width, img.height);
        tile.put(img);
        this.badges.set(name, tile);
      }
      tiles.push(tile);
    }
    if (!tiles.length) return;
    const iw = tiles.reduce((a, c) => a + c.width * q, 0) + (tiles.length - 1) * 3 * u;
    const ih = Math.max(...tiles.map((c) => c.height)) * q;
    const w = iw + 10 * u, h = ih + 10 * u;
    const cx = Math.round(x), bx = Math.round(x - w / 2), by = Math.round(y - h);
    if (tail) {
      ctx.fillStyle = '#09080a';
      ctx.fillRect(cx - 4 * u, by + h - u, 8 * u, 2 * u);
      ctx.fillRect(cx - 3 * u, by + h + u, 6 * u, u);
      ctx.fillRect(cx - 2 * u, by + h + 2 * u, 4 * u, u);
      ctx.fillStyle = '#6b6560';
      ctx.fillRect(cx - 3 * u, by + h - u, 6 * u, u);
      ctx.fillRect(cx - 2 * u, by + h, 4 * u, u);
      ctx.fillRect(cx - u, by + h + u, 2 * u, u);
    }
    this.pixelBox(bx, by, w, h, 'iron');
    let ox = bx + 5 * u;
    for (const tile of tiles) {
      tile.draw(this.ctx, ox, by + 5 * u + Math.round((ih - tile.height * q) / 2), tile.width * q, tile.height * q);
      ox += tile.width * q + 3 * u;
    }
  }

  /** 世界の点が画面の外なら、画面端の矢印を描き、その位置と向きを返す（画面の中なら null）。 */
  private edgeArrow(x: number, y: number, z: number): { px: number; py: number; dx: number; dy: number } | null {
    const s = this.cam.toScreen(x, y, z);
    const W = this.canvas.width, H = this.canvas.height, u = this.up, m = 30 * u;
    if (s.x > m && s.x < W - m && s.y > m && s.y < H - m) return null;
    const cx = W / 2, cy = H / 2;
    const a = Math.atan2(s.y - cy, s.x - cx);
    const t = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
    const px = Math.round(cx + Math.cos(a) * t), py = Math.round(cy + Math.sin(a) * t);
    const ctx = this.overlay;
    // 8 方向に丸めた、段々の矢印。
    const dir = Math.round(a / (Math.PI / 4));
    const dx = Math.round(Math.cos(dir * Math.PI / 4)), dy = Math.round(Math.sin(dir * Math.PI / 4));
    for (let i = 0; i < 5; i++) {
      for (let j = -i; j <= i; j++) {
        const ox = (-i * dx + j * -dy) * u + (2 * dx) * u, oy = (-i * dy + j * dx) * u + (2 * dy) * u;
        ctx.fillStyle = i === 4 || Math.abs(j) === i ? '#09080a' : '#e0c070';
        ctx.fillRect(px + ox, py + oy, u, u);
      }
    }
    return { px, py, dx, dy };
  }

  // ---- 天候 ----

  /**
   * 雨と嵐の筋。シーンのテクスチャに描くと灯りの暗さと霧が重なり、夜や雨雲の下では地面と同じ暗さに沈んで、雨音だけが聞こえることになる。
   * そのためポストプロセスの後に描き、暗い時も薄く見える明るさを残す。
   * 筋の数・太さ・長さ・速さはウィンドウの高さに合わせる（カメラの寄せ具合と同じ尺度）。画面のピクセルで測ると、大きなウィンドウや 1 倍の画面で雨がまばらに細くなる。
   */
  private drawRain(g: Game, dt: number, o: Scene | null): void {
    const ww = this.wxw;
    const W = this.canvas.width, H = this.canvas.height;
    // 高さのないウィンドウ（埋め込みなど）では描かない（数をウィンドウの比で決めるので、高さ 0 では数が限りなくなる）。
    if (H <= 0 || W <= 0) return;
    const k = H / VIEW_REF_H;
    // 降り始めは少なく、移るにつれて増える（§49）。
    const want = Math.round((ww.rain * 360 + ww.storm * 640) * (W / H) / VIEW_REF_ASPECT);
    const drops = this.rainDrops;
    while (drops.length < want) drops.push({ x: this.random() * W, y: this.random() * H, vx: 0, vy: 0, life: 0 });
    if (drops.length > want) drops.length = want;
    if (!want) return;
    // 暗いほど少し青く、少し薄くする（灯りのレイヤーの外なので、暗さで沈みはしない。夜に光って見えない程度に抑える）。
    const dk = this.frameDk, st = ww.storm > ww.rain;
    const r = Math.round(160 - 10 * dk), gr = Math.round(170 - 5 * dk), b = Math.round(186 + 9 * dk);
    // 稲妻の光では、シーンと一緒に雨の筋も濃く浮かぶ。
    const a = Math.min(1, (st ? 0.46 : 0.38) * (1 - 0.15 * dk) * (1 + g.lightning * 1.5));
    if (o) o.fillStyle = `rgba(${r},${gr},${b},${a.toFixed(3)})`;
    // 雨の筋は、ゲームのピクセルの四角を縦に積み、落ちる向きの傾きだけ横へずらす（なめらかな斜めの線にしない）。
    const px = Math.max(1, Math.round(this.cam.zoom));
    const vx = (st ? -160 : -60) * k, vy = 520 * k, m = 20 * k, steps = Math.max(2, Math.round((vy * 0.025) / px)), lean = vx / vy;
    for (const p of drops) {
      p.x += vx * dt;
      p.y += vy * dt;
      // 下へ抜けた分だけ上の縁より上へ戻す。同じ高さへ戻すと、ウィンドウが縮んだ時（画面エフェクトの段を変えた時も）下へはみ出していた粒がそろって戻り、一直線に並んで落ちる。
      if (p.y > H) { p.y = -m - ((p.y - H) % (H + m)); p.x = this.random() * (W + 200 * k); }
      if (p.x < -m) p.x += W + 2 * m;
      if (o) {
        const iy = Math.round(p.y / px);
        for (let j = 0; j < steps; j++) o.fillRect(Math.round((p.x - j * px * lean) / px) * px, (iy - j) * px, px, px);
      }
    }
  }

  /**
   * 降る雪。雨と同じ理由でポストプロセスの後に描き、数・大きさ・速さをウィンドウの高さに合わせる（drawRain）。
   * 夜は白い粒が光って見えないよう、少し青く薄くする。
   */
  private drawSnow(_g: Game, dt: number, o: Scene | null): void {
    const W = this.canvas.width, H = this.canvas.height;
    if (H <= 0 || W <= 0) return;
    const k = H / VIEW_REF_H;
    const want = Math.round(SNOW_N * this.wxw.snow * (W / H) / VIEW_REF_ASPECT);
    const flakes = this.snowFlakes;
    while (flakes.length < want) flakes.push({ x: this.random() * W, y: this.random() * H, size: this.random(), life: this.random() });
    if (flakes.length > want) flakes.length = want;
    if (!want) return;
    const dk = this.frameDk;
    if (o) o.fillStyle = `rgba(${Math.round(230 - 40 * dk)},${Math.round(232 - 30 * dk)},${Math.round(236 - 6 * dk)},${(0.8 * (1 - 0.35 * dk)).toFixed(3)})`;
    for (const p of flakes) {
      p.life += dt;
      p.x += (Math.sin(p.life * 1.3 + (p.y * 0.02) / k) * 18 - 10) * dt * k;
      p.y += 34 * dt * k * (0.6 + (p.life % 1) * 0.6);
      if (p.y > H) { p.y = -4 * k - ((p.y - H) % (H + 4 * k)); p.x = this.random() * W; } // 雨と同じく、抜けた分を残して戻す（drawRain）
      if (p.x < 0) p.x += W;
      const sz = (1.5 + p.size * 1.5) * k;
      o?.fillRect(p.x, p.y, sz, sz);
    }
  }

}

/** 天気ごとの値を、今の天気の重み（移る途中は前の天気と混ぜる。§49）で混ぜる。 */
function byWeather(w: Record<Weather, number>, t: Partial<Record<Weather, number>>): number {
  let v = 0;
  for (const k in w) v += w[k as Weather] * (t[k as Weather] ?? 0);
  return v;
}

/**
 * 霧の日の、画面の遠く（上と端）ほど閉ざす白い帳の色（0..1）と、いちばん濃い所の濃さ。霧の日でなければ null。
 * 暗くなるにつれて、明るい灰色から暗い青へなめらかに移す（夕方に一度に切り替わらないように）。
 */
function fogVeil(g: Game): { rgb: [number, number, number]; a: number } | null {
  const f = Wx.amount(g, 'fog');
  if (f <= 0.01) return null;
  const dk = darkness(g.cal, g.clock);
  const k = Math.min(1, Math.max(0, (dk - 0.4) / 0.2));
  const t = k * k * (3 - 2 * k);
  return { rgb: mixRgb([196 / 255, 198 / 255, 194 / 255], [70 / 255, 78 / 255, 90 / 255], t), a: (0.62 + (0.5 - 0.62) * t) * f };
}

/** 足元の影と火の影の楕円の画像（半径と傾きごと。使った順に並べ、古い物から捨てる）。 */
const dotEllipses = new Map<string, Tile>();
/** キャッシュする楕円の画像の数。火の影の長さは火との隔たりと揺れで変わるので、組がいくらでも増える。 */
const MAX_DOT_ELLIPSES = 256;
/** 火の影の楕円の傾きを丸める刻み（火の揺れと歩く向きで、画像を作り直し続けないように）。 */
const DOT_ELLIPSE_ARC = Math.PI / 16;
/**
 * 半径 rx・ry（画面の向きで、寄せ具合 1 のピクセル）を、画面の上で ang だけ傾けた楕円の、1 単位＝1 ピクセルの画像（濃さは重ねる側で決める）。
 * 傾けてもピクセルは画面の縦横に並べたまま塗る（画像を回すとピクセルが斜めになる）。幅と高さは偶数にして、中心がピクセルの境目に来るようにする（人物のスプライトのピクセルと並びがそろう）。
 */
function dotEllipse(rx: number, ry: number, ang: number): Tile {
  rx = Math.max(0.5, Math.round(rx * 2) / 2); ry = Math.max(0.5, Math.round(ry * 2) / 2);
  const q = ((Math.round(ang / DOT_ELLIPSE_ARC) % 16) + 16) % 16; // 楕円は半回りで同じ形
  const key = `${rx}:${ry}:${q}`;
  let cv = dotEllipses.get(key);
  if (cv?.touch()) { dotEllipses.delete(key); dotEllipses.set(key, cv); return cv; }
  const a = q * DOT_ELLIPSE_ARC, ca = Math.cos(a), sa = Math.sin(a);
  // 傾けた楕円を囲む四角の半分の幅と高さ。
  const hw = Math.hypot(rx * ca, ry * sa), hh = Math.hypot(rx * sa, ry * ca);
  const w = Math.max(2, Math.ceil(hw) * 2), h = Math.max(2, Math.ceil(hh) * 2);
  cv = shades.allocate(w, h);
  const img = cv.image();
  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - h / 2;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const u = (px * ca + py * sa) / rx, v = (-px * sa + py * ca) / ry;
      if (u * u + v * v <= 1) img.data.set([8, 8, 11, 255], (y * w + x) * 4);
    }
  }
  cv.put(img);
  dotEllipses.set(key, cv);
  if (dotEllipses.size > MAX_DOT_ELLIPSES) dotEllipses.delete(dotEllipses.keys().next().value!);
  return cv;
}

/** スプライトの足元から、いちばん上の描かれた点までの高さ（ドット）。スプライトごとに一度だけ数える。 */
const topCache = new WeakMap<Tile, number>();
/** 呪われた傷の形（スプライトのピクセルで、傷の真ん中からのずれ）と、傷の高さ（胴）。 */
const WOUND_SHAPE: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [-1, 3]];
const WOUND_Z = 13;
/** 騎士の吹き出しを出す高さ（兜の上）。 */
const KNIGHT_TOP = 34;
/** 主人公の体：騎士は聖堂の剣と鎧の体、騎士でない主人公はその人の体のまま、手の武器と左手の丸盾か松明（§26）。 */
function heroBody(g: Game, deep: boolean): Body {
  const k = g.body, hr = g.resident(k.rid ?? null);
  const weapon = Hero.weaponOf(g).kind, off = activeOffhand(g);
  if (!hr || (hr.job === 'knight' && (weapon === 'sword' || weapon === 'bow'))) return { kind: 'knight', off, gear: k.gear };
  const base = { look: hr.look, armor: k.gear.armor, sick: hr.infectedDay != null, mark: { hurt: deep, bandage: g.bandaged.get(hr.id) === g.clock.day } };
  return weapon === 'bow' ? { ...base, kind: 'plain' } : { ...base, kind: 'armed', off, weapon };
}
/** 務めの道具を持つ住民の体。 */
function plainBody(r: Resident, mark: Wound): Body {
  return { kind: 'plain', look: r.look, sick: r.infectedDay != null, mark, armor: 0 };
}
/** 住民の頭の高さ。立ち姿のスプライトで測る（振り上げた道具でフレームごとに跳ねないように）。 */
function residentTopOf(r: Resident): number {
  return spriteTop(personFigure(plainBody(r, {}), 'idle', { frame: 0, step: 0 }));
}
/** スプライトの中で描かれている範囲（透けていないピクセルの外枠）。スプライトごとに一度だけ数える。 */
const boundsCache = new WeakMap<Tile, { x0: number; y0: number; x1: number; y1: number }>();
function opaqueBounds(cv: Tile): { x0: number; y0: number; x1: number; y1: number } {
  const hit = boundsCache.get(cv);
  if (hit) return hit;
  let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
  {

    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++)
        if (cv.opaque(y * cv.width + x)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const b = x1 >= x0 ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: cv.width - 1, y1: cv.height - 1 };
  boundsCache.set(cv, b);
  return b;
}
/** 二つの整数から 0..1 の決まった値。 */
function hash2(a: number, b: number): number {
  const v = Math.sin(a * 78.233 + b * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}
function spriteTop(sp: Sprite): number {
  const hit = topCache.get(sp.tile);
  if (hit != null) return hit;
  let top = sp.ay;
  {
    const { width: w, height: h } = sp.tile;
    for (let y = 0; y < h; y++) {
      let any = false;
      for (let x = 0; x < w; x++) if (sp.tile.opaque(y * w + x)) { any = true; break; }
      if (any) { top = sp.ay - y; break; }
    }
  }
  topCache.set(sp.tile, top);
  return top;
}

export function bossLook(id: SpecialId): BossDef | null {
  if (id === 'knightgrave') return KNIGHTGRAVE_BOSS;
  if (id === 'origin') return ORIGIN_BOSS;
  return SPECIALS[id as keyof typeof SPECIALS]?.boss ?? null;
}

/** パーティクルの散り方を、そのパーティクル（の場所）ごとに決める 0〜1（毎フレーム同じ値。描くたびに散り方が変わらないように）。 */
/** 灰被りの灰と膨れ屍の瘴気の、地面の染みの三段の色（暗い・中・明るい）と、瘴気の縁の光の色（drawPalls）。 */
const PALL_ASH = [[74, 70, 66], [108, 102, 94], [142, 136, 126]];
const PALL_GAS = [[92, 110, 56], [122, 140, 70], [156, 170, 88]];
const PALL_GLOW = [150, 200, 80];
/** 灰・瘴気の染みが台に隠れるかを測る区切りの大きさ（マス）。マスごとに測ると、広い染みでは重い。 */
const PALL_BLOCK = 4;

/** 画面の点 (sx, sy) が、根元の奥行きが base より手前の物（glowCovers）の外枠に入るか。 */
function coveredBy(covers: readonly { x0: number; x1: number; y0: number; y1: number; base: number }[], sx: number, sy: number, base: number): boolean {
  for (const c of covers) if (c.base > base && sx > c.x0 && sx < c.x1 && sy > c.y0 && sy < c.y1) return true;
  return false;
}

/** 整数の組から 0〜1 の値（マスごとに多く引く所で使う。Math.sin を使う fxHash より速い）。 */
function ihash(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function fxHash(f: { x: number; y: number }, i: number): number {
  const v = Math.sin(f.x * 12.9898 + f.y * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** 地面に刺さって残っている矢か（着いた後の、外れた矢）。 */
function arrowStuck(f: Fx): boolean {
  const fly = f.fly ?? f.life * 0.8;
  return f.life - fly > 1 && (f.t >= fly || fly < 0.001);
}

/** ピクセルのマス（大きさ px）に揃えた線（滑らかにしない。矢など、ドットの細い物）。 */
function pixelLine(ctx: Scene, x0: number, y0: number, x1: number, y1: number, px: number, col: string): void {
  const ax = Math.round(x0 / px), ay = Math.round(y0 / px), bx = Math.round(x1 / px), by = Math.round(y1 / px);
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  ctx.fillStyle = col;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    ctx.fillRect(Math.round(ax + (bx - ax) * t) * px, Math.round(ay + (by - ay) * t) * px, px, px);
  }
}

const rimCache = new Map<string, WeakMap<Tile, Tile>>();

/** 縁取りの色の形（狙う敵の縁。飛び道具の落ちる所の目印と同じ金）。 */
function rimOf(src: Tile, color = 'rgb(224,192,112)'): Tile {
  let byColor = rimCache.get(color);
  if (!byColor) rimCache.set(color, (byColor = new WeakMap()));
  let w = byColor.get(src);
  if (w?.touch()) return w;
  w = masks.allocate(src.width, src.height);
  w.paint(c => {
    src.draw(c, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, src.width, src.height);
  });
  byColor.set(src, w);
  return w;
}

/** 飛び道具の落ちる所の目印の山形（ピクセルの並び。右向き・左向き・下向き・上向き）。 */
const CHEV_R = [[-3, -1], [-2, -1], [-1, 0], [0, 0], [-3, 1], [-2, 1]] as const;
const CHEV_L = CHEV_R.map(([i, j]) => [-i, j] as const);
const CHEV_D = [[-3, -1], [-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1], [3, -1]] as const;
const CHEV_U = CHEV_D.map(([i, j]) => [i, -j] as const);

const tintCache = new WeakMap<Sprite, Map<string, Sprite>>();

/** ドット絵に色を掛ける（祭壇の主ごとの色合い）。光る色は目と刃に足す。 */
function tintSprite(sp: Sprite, key: string, tint: [number, number, number], glow?: [number, number, number]): Sprite {
  let m = tintCache.get(sp);
  if (!m) tintCache.set(sp, (m = new Map()));
  const hit = m.get(key);
  if (hit?.tile.touch()) return hit;
  const tile = figures.allocate(sp.tile.width, sp.tile.height);
  tile.tinted(sp.tile, tint, glow);
  const out: Sprite = { tile, ax: sp.ax, ay: sp.ay, body: sp.body };
  m.set(key, out);
  return out;
}

/** 聖堂の前に立つ剣の大きさ（人の背丈の三分の二ほど。聖堂の古い墓石に紛れないように）。 */
const SWORD_SCALE = 2.2;
/** 崩れ落ちるのにかかる秒と、沈んでいく途中の段（stack.ts の傷みの値。1 を超える値）。 */
const FALL_SEC = 0.8, FALL_STEPS = [1.25, 1.5, 1.75];
/** 同時に沈ませる組（一枚の画像か一切れ）の数。崩れの途中でカメラを一度回して、隣の向きの段を焼いても置き場（MAX_FALL）に収まる分。 */
const FALL_SETS = MAX_FALL / (FALL_STEPS.length * 2);
/** 切って立てる物が崩れる時に、一枚の画像の建物のために残しておく組の数。 */
const FALL_KEEP = 2;
/** 一つのフレームで土煙を上げる建物の数の上限（これを超えて変わった時は、上げずに記録し直す）。 */
const BURST_MAX = 8;
/** 早送りの景色の人影の濃さ（passersby.ts）。 */
const PASSER_ALPHA = 0.7;
/** 杭と縄を、畑の縁（編み垣）からこれだけ外へ離して張る。 */
const ROPE_OUT = 6;
/** 杭と縄の一辺を前後に並べる帯の長さ（人の幅ほど）。辺の両端の画面の高さの差（人物のピクセルの数）がこれより小さければ、切り分けない。 */
const ROPE_STRIP = 12;
/** 足場を組む建物（柵・畑・井戸のような低い物には組まない。家ははしごだけ）。 */
const SCAFFOLDED = new Set<string>(['house', 'storehouse', 'smithy', 'chapel', 'watchtower']);
/** 足場を、建ち上がった所よりこれだけ上まで見せる（ひと段ぶん）。 */
const SCAFFOLD_ABOVE = 12;
/** 石を吊り上げる滑車を足場に立てる、大きな建物。 */
const HOISTED = new Set<string>(['chapel', 'watchtower']);
/** 足場を組む建物（家ははしごだけなので入れない）。資材の山を足場の外に離す。 */
const pileScaffolded = (b: Building) => SCAFFOLDED.has(b.type) && b.type !== 'house';

/** 建物の描き方（モデル・姿・傷み・建設の進み・透け）。描く時と、影を落とす時で同じ物を使う。 */
function buildingLook(g: Game, b: Building): { model: ModelName; variant: number; ruin: number; cut: number; alpha: number } {
  let variant = b.variant;
  if (b.type === 'farm') {
    const winter = seasonOf(g.cal, g.clock.day) === 3;
    const gr = b.growth ?? 0;
    variant = winter && gr < 0.05 ? 4 : gr >= 1 ? 3 : gr > 0.55 ? 2 : gr > 0.15 ? 1 : 0;
  }
  // 鍛冶場は段ごとの姿。鍛冶屋がおらず誰も打っていなければ、火の落ちた炉の姿（3 を足す）。
  if (b.type === 'smithy') {
    const s = g.settlement(b.sid);
    const sc = g.lights.scenery; // これまでの早送り（炉の火は light.ts と同じに決める）
    const warm = sc ? !fellBy(g, b, sc.day) : !!s && (forgingAt(g, s) || hasBlacksmith(g, s));
    variant = Math.min(2, Math.max(0, (b.tier ?? 1) - 1)) + (warm ? 0 : 3);
  }
  if (isGate(b.type)) variant = b.progress >= 1 ? gateLook(g, b) : 0;
  if (b.type === 'graveplot') variant = Math.min(6, b.graves?.length ?? 0);
  if (b.type === 'ashstele') variant = Keepsakes.steleLevel(b.names?.length ?? 0);
  // 積もる物（§32）：聖堂の祈りの帯と灯、建て直した壁の継ぎはぎ。
  // 鳴っている間は、鐘の傾きの段を足す（20 ごと。設計書 §41）。
  // 聖堂は格ごとのモデル（§55）：積もる物は石の聖堂だけ、鐘は木の礼拝堂から、祈りの場は一つの姿。
  if (b.type === 'chapel') {
    const t = chapelTier(b);
    variant = t === SHRINE ? 0 : (t === STONE_CHAPEL ? Keepsakes.chapelLook(g.settlement(b.sid), g.lights.scenery?.day) : 0) + 20 * bellFrame(g, b.sid);
  }
  // 急ごしらえで塞いだ破れ目は、荷車・薪・戸板の山の姿（2）。傷みは山の姿で見せるので、傷んだ姿は重ねない。
  // 冬の付け柵は軽い柵の姿（3。§55）。
  if (b.type === 'palisade' || b.type === 'stonewall') variant = b.plug ? 2 : b.winter ? 3 : b.patched ? 1 : 0;
  // 住む人がいなくなった家は、空いた日の分だけ傷んで見える（§33 の 32）。
  const ruin = b.broken ? 1 : b.plug ? 0 : b.progress >= 1 ? Math.max(clamp(1 - b.hp / b.maxHp, 0, 0.9) * 0.9, b.type === 'house' ? emptyWear(b.emptyDays) : 0) : 0;
  const cut = b.progress >= 1 ? 1 : Math.max(0.12, b.progress);
  const alpha = b.progress >= 1 ? 1 : 0.85;
  return { model: modelOf(b), variant, ruin, cut, alpha };
}

/** カメラの向きの刻み idx の時、高さ 1 あたりに影が地面へ伸びる量（寄せ具合 1 の画面のピクセル。縦は SQ でつぶれる）。 */
function sunUnit(idx: number): [number, number] {
  const qa = (idx / ANGLE_STEPS) * Math.PI * 2, qc = Math.cos(qa), qs = Math.sin(qa);
  const qx = SUN_DIR[0] * qc - SUN_DIR[1] * qs, qy = SUN_DIR[0] * qs + SUN_DIR[1] * qc;
  const len = SUN_TUNE.len / Math.tan(SUN_ELEV);
  return [-qx * len, -qy * len * SQ];
}

function paused(dt: number): boolean {
  return dt <= 0;
}

function mixRgb(a: number[], b: number[], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** 0..1 の色に k を掛けて CSS の色に。 */
/**
 * カメラが世界の外を映さないように止める（設計書 §18）。cam.zoom は画面のピクセルあたりの倍率（dpr を掛けた後）で呼ぶ。
 * 回した時も、映る範囲全体（画面の四隅を世界へ戻した四角）が世界の中に収まるようにする。
 */
export function clampCam(cam: Camera): void {
  const c = Math.abs(Math.cos(cam.angle)), s = Math.abs(Math.sin(cam.angle));
  const rx = cam.w / 2 / cam.zoom, ry = cam.h / 2 / (cam.zoom * SQ);
  // 画面の四隅を世界へ戻した時の、中心からの広がり。端の継ぎ目が見えないよう少しだけ内へ。
  const hx = rx * c + ry * s + 2, hy = rx * s + ry * c + 2;
  cam.x = hx * 2 >= WORLD_W ? WORLD_W / 2 : clamp(cam.x, hx, WORLD_W - hx);
  cam.y = hy * 2 >= WORLD_H ? WORLD_H / 2 : clamp(cam.y, hy, WORLD_H - hy);
}

/** 輪郭を出す人物の、このフレームの姿と画面の四角。hit は背の高い物がかかったか。 */
/** clip：描いた時にシーンを切り抜いていた形（clipAloft）。隠れた所もその内だけにする。 */
/** bury：手前の持ち上がった台に隠れた所の上の端（buryEdge の折れ線。その下が隠れている）。隠れていなければ null。 */
type XrayFig = { src: Tile; tint: string; hero: boolean; alpha: number; x0: number; y0: number; x1: number; y1: number; hit: boolean; clip: MaskPath | null; bury: number[] | null };

/**
 * 折れ線 edge（x, y, x, y, … を左から右へ）と、画面の縦の far（上なら負の大きな数、下なら正の大きな数）の間の形。
 * 両端の外へは端の高さのまま延ばす。ox, oy だけずらして作る。
 */
function edgeRegion(edge: number[], far: number, ox: number, oy: number): MaskPath {
  const p = new MaskPath(), n = edge.length;
  p.moveTo(-1e5, far);
  p.lineTo(-1e5, edge[1] + oy);
  for (let i = 0; i < n; i += 2) p.lineTo(edge[i] + ox, edge[i + 1] + oy);
  p.lineTo(1e5, edge[n - 1] + oy);
  p.lineTo(1e5, far);
  return p;
}
/** 人物にかかった背の高い物の画像と画面の四角。upto はこの物より前に描いた人物の数（その人物たちだけを隠す）。 */
/** x0..y1 は傾ける前の画像の四角。lean・by は風の傾き（drawModel）：by の高さを軸に、上へ 1 ピクセルごとに lean だけ横へずれる。 */
/** cut は手前の持ち上がった台に隠れた所の上の端（buryEdge の折れ線。その下は描いていないので、人物を隠さない）。 */
type XrayOcc = { b: Baked; x0: number; y0: number; x1: number; y1: number; upto: number; lean: number; by: number; cut: number[] | null };
/**
 * 影を描く物の並び：影のテクスチャと、画面の四角（x, y, w, h を 4 つずつ）。
 * cliff は崖の影を描画する時の様子（カメラの行列と焼いたチャンクの数。崖の影がなければ空）、crect は崖の影を描画したチャンクの画面の四角。
 */
interface ShadowDraws {
  cvs: Tile[];
  rect: number[];
  cliff: string;
  crect: number[];
}

/** 影のある所を囲むマスの一辺（画面の 1 倍のピクセル）。 */
const SHADOW_TILE = 64;
/** 台に隠れたかを一つ所で測らない効果（drawFx）。 */
const WIDE_FX: ReadonlySet<string> = new Set(['sweep', 'crack', 'ash', 'gas', 'flock', 'arrow', 'stone', 'heat', 'wind', 'stain']);

function sameDraws(a: ShadowDraws, b: ShadowDraws): boolean {
  if (a.cvs.length !== b.cvs.length) return false;
  for (let i = 0; i < a.cvs.length; i++) if (a.cvs[i] !== b.cvs[i]) return false;
  if (a.rect.length !== b.rect.length || a.cliff !== b.cliff) return false;
  for (let i = 0; i < a.rect.length; i++) if (a.rect[i] !== b.rect[i]) return false;
  return true;
}

/**
 * 影を描いた四角（x, y, w, h の並び）が触れるマスを、画面の中で、横に続くマスをつなぎ、さらに同じ幅で縦に続く段をつないだ四角（x, y, w, h の並び）にする。
 * 影のテクスチャの中で影のあるピクセルは、どれもこのどれかに入る。
 */
function shadowBoxes(rect: number[], W: number, H: number, tile: number): number[] {
  const T = Math.max(1, Math.round(tile));
  const tw = Math.ceil(W / T), th = Math.ceil(H / T);
  const on = new Uint8Array(tw * th);
  for (let i = 0; i < rect.length; i += 4) {
    const x0 = Math.max(0, Math.floor(rect[i] / T)), y0 = Math.max(0, Math.floor(rect[i + 1] / T));
    const x1 = Math.min(tw - 1, Math.floor((rect[i] + rect[i + 2]) / T)), y1 = Math.min(th - 1, Math.floor((rect[i + 1] + rect[i + 3]) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) on[y * tw + x] = 1;
  }
  const out: number[] = [];
  // 前の段の四角（マスの x0, x1 → out の中の位置）。同じマスの幅なら、縦に伸ばす。
  let prev = new Map<number, number>();
  for (let y = 0; y < th; y++) {
    const cur = new Map<number, number>();
    for (let x = 0; x < tw; ) {
      if (!on[y * tw + x]) { x++; continue; }
      const x0 = x;
      while (x < tw && on[y * tw + x]) x++;
      const key = x0 * 4096 + x;
      const at = prev.get(key);
      if (at != null) {
        out[at + 3] = Math.min(H, (y + 1) * T) - out[at + 1];
        cur.set(key, at);
      } else {
        cur.set(key, out.length);
        out.push(x0 * T, y * T, Math.min(W, x * T) - x0 * T, Math.min(H, (y + 1) * T) - y * T);
      }
    }
    prev = cur;
  }
  return out;
}

/** 見張り台の胸壁の上面の内の縁の角（真ん中からの向き。clipAloft の q と同じ順）。 */
const TOWER_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
/**
 * 見張り台の胸壁の切れ目（models.ts の watchtower）。[面の縁の角 i, j, 面に沿った幅の始め・終わり（マス）, 立つ所からの高さの下・上（マス）]。
 * 梯子の口（モデルの南面）と、見張り口の切り欠き（ほかの三面）。
 */
const TOWER_GAPS: readonly (readonly [number, number, number, number, number, number])[] = [
  [3, 2, -1, 1, 1, 4], // 梯子の口は x 6〜9 だが、両端の列は梯子の脚が通るので、その間だけ
  [0, 1, -1, 1, 3, 5],
  [0, 3, -1, 1, 3, 5],
  [1, 2, -1, 1, 3, 5],
];

/** 画面の多角形の符号付きの面積（向きを比べるのに使う）。 */
function area(p: readonly { x: number; y: number }[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return s;
}

/** 凸な多角形 p を、凸な多角形 k の内に切り詰める（二つの重なり）。 */
function clipConvex(p: { x: number; y: number }[], k: readonly { x: number; y: number }[]): { x: number; y: number }[] {
  const sg = area(k) > 0 ? 1 : -1;
  let out = p;
  for (let i = 0; i < k.length && out.length; i++) {
    const a = k[i], b = k[(i + 1) % k.length];
    const side = (q: { x: number; y: number }) => sg * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x));
    const inp = out;
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const c = inp[j], d = inp[(j + 1) % inp.length], sc = side(c), sd = side(d);
      if (sc >= 0) out.push(c);
      if ((sc >= 0) !== (sd >= 0)) { const t = sc / (sc - sd); out.push({ x: c.x + (d.x - c.x) * t, y: c.y + (d.y - c.y) * t }); }
    }
  }
  return out;
}

/**
 * 石壁 b の上を歩く者の (x, y) の下の石壁：b の長さの内なら b、外なら同じ輪の立っている石壁のうち、(x, y) にいちばん近いもの
 * （Watch.perchStep が歩かせるのは、立っている・塞いでいない石壁の上だけ）。
 */
function wallUnder(g: Game, b: Building, x: number, y: number): Building {
  const along = (w: Building) => (x - w.x) * Math.cos(w.rot) + (y - w.y) * Math.sin(w.rot);
  if (Math.abs(along(b)) <= b.w / 2) return b;
  const s = g.settlement(b.sid);
  if (!s) return b;
  let best = b, bd = Infinity;
  for (const o of g.bOf(s)) {
    if (o.type !== 'stonewall' || !isStanding(o) || o.plug) continue;
    // 壁の線分までの遠さ。
    const t = Math.max(-o.w / 2, Math.min(o.w / 2, along(o)));
    const d = Math.hypot(x - o.x - Math.cos(o.rot) * t, y - o.y - Math.sin(o.rot) * t);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function copyShadow(c: Scene, src: Target, x: number, y: number, w: number, h: number): void {
  c.image(src.tex, x, y, w, h, x, y, w, h);
}

/**
 * 予兆の進み具合から、溜めていく絵の番号を選ぶ（主の予兆。left は予兆の残り、total は予兆の長さ）。
 * cuts は次の絵へ移る進み具合（0〜1）。最後の絵は打つ直前の溜めきった姿で、打つまで止めて見せる。
 */
export function windStage(left: number, total: number, cuts: readonly number[]): number {
  const p = 1 - left / total;
  let i = 0;
  while (i < cuts.length && p >= cuts[i]) i++;
  return i;
}

/**
 * 疫病の塊ののしかかり（§51）は、予兆が尽きた時に落ちる所へ移る。描く時だけ、移る前の一瞬は体を宙へ持ち上げ、
 * 移った後の一瞬は上から落として、跳んでのしかかったと見せる（当たりの決まりと移る時は変えない）。
 */
export function plagueHop(u: Pick<Undead, 'slamT' | 'landT'>): number {
  const H = 16, up = 0.14, down = 0.12;
  if ((u.slamT ?? 0) > 0 && u.slamT! < up) return H * (1 - u.slamT! / up);
  const fall = (u.landT ?? 0) - (PLAGUE.land - down);
  return fall > 0 ? H * (fall / down) : 0;
}

/** 主の系統ごとの、予兆と打つ姿（warmTelegraphs で先に焼く）。lord は系統のない祭壇の主。 */
const TELEGRAPH_POSES: Record<string, readonly (readonly [string, number])[]> = {
  rider: [['rear', 0], ['rear', 1], ['rear', 2], ['attack', 0], ['attack', 1], ['stomp', 0], ['stomp', 1], ['stomp', 2]],
  toller: [['heave', 0], ['heave', 1], ['heave', 2], ['heave', 3], ['bash', 0], ['bash', 1], ['attack', 1], ['attack', 2]],
  ossuary: [['slam', 0], ['slam', 1], ['slam', 2], ['spill', 0], ['spill', 1], ['stagger', 0], ['stagger', 1]],
  headsman: [['sweep', 0], ['sweep', 1], ['sweep', 2], ['chop', 0], ['chop', 1], ['chop', 2], ['kneel', 0]],
  plague: [['grab', 0], ['grab', 1], ['attack', 1], ['slam', 0], ['slam', 1], ['slam', 2], ['stagger', 0]],
  famished: [['crouch', 0], ['attack', 0], ['crouch', 1], ['attack', 1], ['chain', 2], ['chain', 0], ['chain', 1]],
  warden: [['attack', 3], ['attack', 0], ['attack', 1], ['attack', 2]],
  lord: [['attack', 3], ['attack', 0], ['attack', 1], ['attack', 2]],
};

/** #rrggbb の色を、k が正なら白へ、負なら黒へ |k|（0〜1）だけ寄せる。 */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), ch = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
