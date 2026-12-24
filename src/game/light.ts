// 夜の灯り。描画（闇の穴）と、死霊が弱る判定の両方で使う。
import { litByShape as litByShape_ } from '../world/source';
import type { Game } from './game';
import { isStanding, chapelTier, SHRINE, STONE_CHAPEL } from './buildings';
import { lightRadius, plantedTorch } from './body';
import { sourceGlow, pyreFire, smolder } from './miasma';
import { poseOf, heroPose, heroTorchLit } from './watch';
import { lampCount } from './keepsakes';
import { CHAPEL_LAMPS, CHAPEL_WINDOWS, BUILDING_SCALE, PLANTED_Z, LAMP_CHAPEL, PROP_SCALE, CATHEDRAL_ROSE, CATHEDRAL_BODY, CATHEDRAL_LANCETS, BRAZIER_FIRE_Z, TOWNHOUSE_FRONT, townhouseLamp } from './constants';
import { MODEL_DATA } from './footprint-data';
import { hordeEvening, hordeFires } from './horde';
import { tendings } from './motion';
import { actionTime, darkness } from './time';
import { holdsTorch as holdsTorch_ } from './hands';
// 人ごとに読むので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。
let holdsTorchL: typeof holdsTorch_ | undefined;
const holdsTorch: typeof holdsTorch_ = (g, key) => (holdsTorchL ??= holdsTorch_)(g, key);

const fellBy = fellBy_; // 建物ごとのループで呼ぶので、ローカル変数にコピーする
import { forging, hasBlacksmith } from './expedition';
import { fellBy as fellBy_ } from './past';
import { npcAfoot as npcAfoot_ } from './whereabouts';
import * as Wx from './weather';
const npcAfoot = npcAfoot_;
const litByShape = litByShape_; // 場所ごとのループで呼ぶので、ローカル変数にコピーする

/** 鍛冶場の炉の真ん中の、建物の真ん中からのずれ（世界の長さ）。モデルの一つ目の灯り（炉の火）を、モデルから作った表からコピーする。 */
const SMITHY = MODEL_DATA.smithy;
export const SMITHY_FORGE_X = (SMITHY.light![0] - SMITHY.size[0] / 2) * BUILDING_SCALE;
export const SMITHY_FORGE_Y = (SMITHY.light![1] - SMITHY.size[1] / 2) * BUILDING_SCALE;
/** 見張り台の火籠の、建物の真ん中からのずれと高さ（世界の長さ）。モデルの一つ目の灯りからコピーする。 */
const TOWER = MODEL_DATA.watchtower;
export const TOWER_FIRE_X = (TOWER.light![0] - TOWER.size[0] / 2) * BUILDING_SCALE;
export const TOWER_FIRE_Y = (TOWER.light![1] - TOWER.size[1] / 2) * BUILDING_SCALE;
export const TOWER_FIRE_Z = TOWER.light![2] * BUILDING_SCALE;

/** 見張り台の火籠の世界の位置（建物の向きに回す）。 */
export function towerFire(b: { x: number; y: number; rot: number }): { x: number; y: number } {
  const c = Math.cos(b.rot), sn = Math.sin(b.rot);
  return { x: b.x + c * TOWER_FIRE_X - sn * TOWER_FIRE_Y, y: b.y + sn * TOWER_FIRE_X + c * TOWER_FIRE_Y };
}
/** モデルの一つ目の灯り（モデルのマス。mirror なら x を左右に反転した所）を、建物の向きに回した世界の位置。 */
function modelLight(b: { x: number; y: number; rot: number }, md: { size: readonly [number, number]; light?: readonly [number, number, number] }, mirror = false): { x: number; y: number; z: number } {
  const [lx, ly, lz] = md.light!, mx = mirror ? md.size[0] - 1 - lx : lx;
  return atModel(b, { x: mx + 0.5 - md.size[0] / 2, y: ly + 0.5 - md.size[1] / 2, z: lz + 0.5 });
}
/** モデルの真ん中からのずれ（モデルのマス）を、建物の向きに回した世界の位置。 */
function atModel(b: { x: number; y: number; rot: number }, o: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const px = o.x * BUILDING_SCALE, py = o.y * BUILDING_SCALE, c = Math.cos(b.rot), sn = Math.sin(b.rot);
  return { x: b.x + c * px - sn * py, y: b.y + sn * px + c * py, z: o.z * BUILDING_SCALE };
}
const CITYGATE = MODEL_DATA.citygate, WALLTOWER = MODEL_DATA.walltower, WAYSHRINE = MODEL_DATA.wayshrine, SAINT = MODEL_DATA.saint;
/** 聖堂のモデルの大きさ（モデルのマス）。 */
/** 祈りの場の祭壇の蝋燭の、建物の中心から南への遠さ（モデルの灯りの位置。models.ts の shrine）。 */
const SHRINE_CANDLE = (MODEL_DATA.shrine.light![1] - MODEL_DATA.shrine.size[1] / 2) * BUILDING_SCALE;
const CHAPEL_MODEL = { w: MODEL_DATA.chapel.size[0], d: MODEL_DATA.chapel.size[1] };
/** 聖都の大聖堂のモデルの大きさ（モデルのマス）。 */
const CATHEDRAL_MODEL = { w: MODEL_DATA.cathedral.size[0], d: MODEL_DATA.cathedral.size[1] };
/** 大聖堂の尖頭窓の壁に沿う向き（ax・ay）と外向き（ox・oy）。art/models.ts の FACE と同じ。 */
const LANCET_FACE = { s: { ax: 1, ay: 0, ox: 0, oy: 1 }, n: { ax: 1, ay: 0, ox: 0, oy: -1 }, e: { ax: 0, ay: 1, ox: 1, oy: 0 }, w: { ax: 0, ay: 1, ox: -1, oy: 0 } } as const;
/** 尖頭窓の色ガラスの光（赤・青・琥珀を順に）。 */
const LANCET_HUES: [number, number, number][] = [[0.85, 0.28, 0.24], [0.3, 0.42, 0.95], [0.9, 0.62, 0.28]];

export interface LightSource {
  x: number;
  y: number;
  /** 地面からの高さ（描画用）。 */
  z: number;
  r: number;
  /** 揺らぎの強さ。 */
  flicker: number;
  /** 暖色の強さ 0..1。 */
  warm: number;
  /** 死霊を弱らせるか（窓の灯りは弱い）。 */
  power: number;
  /** 灯りの色（省略時は warm から決める）。 */
  color?: [number, number, number];
  /** 火か（火の粉と、ゆらぐ影を出す）。 */
  fire?: boolean;
  /** 夜だけ光る色の灯り（祈りの金色・色ガラス・浄めた祭壇・鍛冶場）。色の灯りは、付けなければ昼もうっすら光る（穢れた祭壇）。 */
  night?: boolean;
  /** 人が持つ灯り（主人公・騎士・見張りの松明）。人を描かない早送りの景色では灯さない。 */
  person?: boolean;
  /** 主人公の灯り。 */
  hero?: boolean;
  /** ゆっくり脈打つ光（描画用。穢れた祭壇）。火のように細かく揺れない。 */
  pulse?: boolean;
  /** 主の骸を送る火（描画用。芯の光を一つの丸でなく、炎の形のまま光らせる）。 */
  pyre?: boolean;
  /** 人の住む家の灯り（描画用。蛾が寄る）。 */
  home?: boolean;
  /**
   * 人の住む家（倉庫は除く）の戸口の灯りに付ける、その家の id（描画用）。描画はこの家の窓を灯し、夜半過ぎに戸口の光を狭める。
   * 倉庫まで窓を灯すと、人の住む家の見分けが崩れる。鍛冶場は夜の炉の火にもう意味があるので、窓の灯りで紛らわせない。
   */
  homeId?: number;
  /** 内から灯る窓の光（描画用）。窓のガラスの真ん中（世界の位置と高さ）と、壁の外向き。描画がガラスを淡く光らせ、壁がこちらを向く時だけ見せる。 */
  pane?: { x: number; y: number; z: number; nx: number; ny: number };
  /** 灯そのものが光って見える芯の大きさ（描画用。世界の長さ）。火の芯と違い、火の粉も影も出さない（礼拝堂の灯塔の灯）。手前の建物や木に隠れた時は描かない。 */
  core?: number;
  /** 森の中に立つ灯り（描画用。灯りの消えない礼拝堂）。芯や窓が、手前の建物に加えて木にも隠れる。村の窓は木の向こうに置かないので見ない。 */
  forest?: boolean;
}

// 灯りの色：色は光る物ごとに選ぶ。人の火は橙、祈りの灯りは金色、浄めた祭壇は青白。
/** 聖堂と消えない礼拝堂の、蝋燭の金色。 */
const PRAYER: [number, number, number] = [1, 0.8, 0.42];
/** 浄めた祭壇に残る、静かな青白い光。 */
const CLEANSED: [number, number, number] = [0.66, 0.82, 1];

/**
 * 灯りの一覧のキャッシュ（描画用と、決まり用の広い物。どのフレームの物か）。ゲームごとに持つ（g.lights）。
 * モジュールに置くと、二つのゲームを交互に進めた時に互いのキャッシュを捨て合い、一つで進めた時と道筋が変わる。
 */
export interface LightCache {
  /** 描画のフレーム（描くたびに進む）と、決まり用の一覧を作り直すフレーム（ゲームの進みでだけ進める。描画のフレームでは作り直さない）。 */
  frame: number;
  ruleFrame: number;
  view: { frame: number; out: LightSource[] };
  rule: { frame: number; out: LightSource[] };
  /** 人の住む家（住民の家の番号）と、数えたフレーム。 */
  livedFrame: number;
  lived: Set<number>;
  /** 立っている町の壁の残りの線（端から端の x0, y0, x1, y1 を続けて）と、集めたフレーム。 */
  wallFrame: number;
  walls: number[];
  /**
   * これまでの早送りの景色を描いている間の、描いている年の日と景色の真ん中（main が描く間だけ置く）。
   * 灯りは主人公ではなく景色の真ん中の近くから拾い、家の灯りは、いまの住民ではなく、その年に建っていた家に灯す（その年に落ちていた集落には灯さない）。
   */
  scenery: { day: number; x: number; y: number } | null;
}

export function makeLightCache(): LightCache {
  return { frame: 0, ruleFrame: 0, view: { frame: -1, out: [] }, rule: { frame: -1, out: [] }, livedFrame: -1, lived: new Set(), wallFrame: -1, walls: [], scenery: null };
}
/** 描画で拾う灯りの範囲（主人公からの横・縦）と、決まり（死霊の弱まり）で拾う範囲（一人ずつ動かす集落の端まで届く広さ）。 */
const VIEW_REACH = { x: 1300, y: 1000 }, RULE_REACH = { x: 1700, y: 1700 };

/** 灯りの一覧を作り直す。rule ならゲームの進み（決まり用の一覧も作り直す）、でなければ描画のフレーム。 */
export function nextLightFrame(g: Game, rule = false): void {
  const L = g.lights;
  L.frame++;
  if (rule) L.ruleFrame++;
}

/** 立っている町の壁の残りの線。フレームごとに一度だけ集める。 */
function wallLines(g: Game): number[] {
  const L = g.lights;
  if (L.wallFrame === L.frame) return L.walls;
  L.wallFrame = L.frame;
  const out: number[] = (L.walls = []);
  for (const b of g.lightWalls()) {
    if (b.broken) continue;
    const hx = (Math.cos(b.rot) * b.w) / 2, hy = (Math.sin(b.rot) * b.w) / 2;
    out.push(b.x - hx, b.y - hy, b.x + hx, b.y + hy);
  }
  return out;
}

/**
 * (x0, y0) と (x1, y1) の間に町の壁の残りが立っているか。壁は背が高く上に立てないので、向こうは見えず、灯りも届かない。
 * 柵は隙間から透けて見えるので遮らない。
 */
export function behindWall(g: Game, x0: number, y0: number, x1: number, y1: number): boolean {
  const w = wallLines(g);
  for (let i = 0; i < w.length; i += 4) if (crosses(x0, y0, x1, y1, w[i], w[i + 1], w[i + 2], w[i + 3])) return true;
  return false;
}

/** 二つの線分が交わるか。 */
function crosses(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = side(cx, cy, dx, dy, ax, ay), d2 = side(cx, cy, dx, dy, bx, by);
  const d3 = side(ax, ay, bx, by, cx, cy), d4 = side(ax, ay, bx, by, dx, dy);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** 人の住む家（住民の家の番号）。フレームごとに一度だけ数える。 */
function livedIn(g: Game): Set<number> {
  const L = g.lights;
  if (L.livedFrame === L.frame) return L.lived;
  L.livedFrame = L.frame;
  const lived = (L.lived = new Set());
  for (const r of g.residents) if (r.alive && r.homeId != null) lived.add(r.homeId);
  return lived;
}

/** 光源リスト。rule では死霊の弱体化を判定するために広い範囲を検索する。撮影の画角は描画にのみ使う。 */
export function lightSources(g: Game, rule = false, shot?: { x0: number; y0: number; x1: number; y1: number }): LightSource[] {
  const L = g.lights;
  // 別の画角で同じ瞬間を再描画するときは主人公周辺のキャッシュを読み書きしない。
  const view = shot && !rule && import.meta.env?.DEV ? shot : undefined;
  const c = rule ? L.rule : L.view;
  const f = rule ? L.ruleFrame : L.frame;
  if (!view) {
    if (c.frame === f) return c.out;
    c.frame = f;
  }
  const reach = rule ? RULE_REACH : VIEW_REACH;
  const scenery = rule ? null : L.scenery;
  const out: LightSource[] = [];
  const k = g.body;
  // 見張り台・石壁の上の主人公は、上で灯る（住民と同じ）。
  const kp = heroPose(g);
  // 梯子と上では弓か石を持ち、松明は持たない（描画と同じ。石段を歩いて上がる間は松明を持ったまま）。
  const torch = heroTorchLit(g);
  // 道具を振る作業の間は、松明を地面に立てる（body.ts の plantedTorch）。灯りはそこから、少し低く出る。
  const pt = kp || !torch ? null : plantedTorch(k);
  if (!k.dead) out.push({ x: kp?.x ?? pt?.x ?? k.x, y: kp?.y ?? pt?.y ?? k.y, z: kp ? kp.z + 14 : pt ? PLANTED_Z : 14, r: torch || k.offhand !== 'torch' ? lightRadius(k) : lightRadius({ ...k, offhand: 'shield' }), flicker: torch ? 1 : 0.2, warm: torch ? 1 : 0.3, power: torch ? 1.2 : 0.3, fire: torch, person: true, hero: true });
  // 主人公の近く（画面と、その少し外）だけ。これまでの早送りでは景色の真ん中の近く。
  const cx = scenery ? scenery.x : k.x, cy = scenery ? scenery.y : k.y;
  const near = view
    ? (x: number, y: number) => x > view.x0 && x < view.x1 && y > view.y0 && y < view.y1
    : (x: number, y: number) => Math.abs(x - cx) < reach.x && Math.abs(y - cy) < reach.y;
  const dark = darkness(g.cal, g.clock) > 0; // 篝火が燃えている頃か（建物ごとに import した関数を呼ばない）
  const now = g.clock.day * 1e4 + actionTime(g.clock);
  // 火を放った騎手の松明と、駆け抜けた跡の火：まわりを照らすが、死霊は弱らせない（見た目だけの灯り。
  // 騎手のそばだけ死霊が弱る理由がない）。跡の火は落とした時に決めた三つに一つだけ灯す（並んだ火の一つずつに灯りを置くと、灯りの数が膨らむ）。
  if (!rule) {
    for (const u of g.undead) if (u.form === 'rider' && u.deadT <= 0 && u.burnT <= 0 && near(u.x, u.y)) out.push({ x: u.x, y: u.y, z: 70, r: 115, flicker: 1, warm: 1, power: 0, color: [1, 0.5, 0.22], fire: true, person: true });
    for (const f of g.flames) { if (f.lit && near(f.x, f.y)) out.push({ x: f.x, y: f.y, z: 4, r: 60 * Math.min(1, (f.life - f.t) * 0.5), flicker: 1, warm: 1, power: 0, fire: true, person: true }); }
  }
  for (const b of g.lightCandidates()) {
    if (!near(b.x, b.y) || !isStanding(b)) continue;
    if (b.type === 'brazier') { if (dark && !b.unlit) out.push({ x: b.x, y: b.y, z: BRAZIER_FIRE_Z[b.variant === 1 ? 1 : 0] + 1, r: 115, flicker: 1, warm: 1, power: 1, fire: true }); }
    else if (b.type === 'watchtower') { if (dark && !b.unlit) { const f = towerFire(b); out.push({ x: f.x, y: f.y, z: TOWER_FIRE_Z, r: 140, flicker: 0.8, warm: 1, power: 0.8, fire: true }); } }
    else if (b.type === 'smithy') {
      // 炉の火は、打っている間と、鍛冶屋がいて火を絶やさない間だけ（鍛冶屋がいなければ、煙突の煙と同じく火も消える）。
      const s = g.settlement(b.sid);
      if (!s) continue;
      // これまでの早送りでは、その年に鍛冶屋がいたかは記録していないので、落ちる前の集落の炉には火があったことにする（打つ火は見せない）。
      const lit = !scenery && forging(g, s);
      if (!lit && !(scenery ? !fellBy(g, b, scenery.day) : hasBlacksmith(g, s))) continue;
      // 炉はモデルの北東の庭（src/art/models.ts の smithy）。建物の向きに回す。
      const c = Math.cos(b.rot), sn = Math.sin(b.rot);
      out.push({ x: b.x + c * SMITHY_FORGE_X - sn * SMITHY_FORGE_Y, y: b.y + sn * SMITHY_FORGE_X + c * SMITHY_FORGE_Y, z: 10, r: lit ? 90 : 55, flicker: 1, warm: 1, power: 0.5, color: [1, 0.5, 0.22], fire: lit, night: true });
    }
    else if (b.type === 'chapel') {
      // 祈りの場は祭壇の蝋燭だけ（死霊を弱らせる祈りの灯は、木の礼拝堂から）。
      if (chapelTier(b) === SHRINE) { out.push({ x: b.x - Math.sin(b.rot) * SHRINE_CANDLE, y: b.y + Math.cos(b.rot) * SHRINE_CANDLE, z: 16, r: 40, flicker: 1, warm: 1, power: 0, color: [1, 0.62, 0.3], fire: true, night: true }); continue; }
      // 夜の聖堂で手当てしている間は、窓と戸口の灯が強まって揺らぐ（中で手当てしていると外から分かるように）。
      const tend = now - (g.chapelTend.get(b.id) ?? -1e9) < 0.5;
      out.push({ x: b.doorX, y: b.doorY - 6, z: 14, r: tend ? 130 : 105, flicker: tend ? 0.9 : 0.4, warm: 0.8, power: 0.7, color: PRAYER, night: true });
      // 色ガラスの窓と、掛けた灯は石の聖堂だけ。
      if (chapelTier(b) !== STONE_CHAPEL) continue;
      // 色ガラスの窓から落ちる赤と青（死霊は弱らない）。内から灯る尖頭窓ごとに、窓のすぐ外の地面へ小さく落とす
      // （大きな色の輪にすると、窓からの光に見えず、隣の家まで染める）。
      const c = Math.cos(b.rot), sn = Math.sin(b.rot);
      if (g.night) for (const [wx, wy, face, hue] of CHAPEL_WINDOWS) {
        const oy = face === 's' ? 1 : -1;
        const px = (wx + 1.5 - CHAPEL_MODEL.w / 2) * BUILDING_SCALE, py = (wy + 0.5 + 0.5 * oy - CHAPEL_MODEL.d / 2) * BUILDING_SCALE; // ガラスの外の面
        const nx = -sn * oy, ny = c * oy; // 壁の外向き（世界）
        const x = b.x + c * px - sn * py, y = b.y + sn * px + c * py;
        out.push({ x: x + nx * 12, y: y + ny * 12, z: 4, r: tend ? 34 : 26, flicker: tend ? 0.7 : 0.2, warm: 0, power: 0, color: hue ? [0.3, 0.42, 0.95] : [0.85, 0.28, 0.24], night: true, pane: { x, y, z: 8.5 * BUILDING_SCALE, nx, ny } });
      }
      // 鎮まった祭壇の数だけ掛けた灯。描画の灯と同じ所（モデルの位置を、建物の中心からの向きと大きさに直す）。
      const lamps = lampCount(g.settlement(b.sid), scenery?.day);
      for (const [mx, my] of CHAPEL_LAMPS.slice(0, lamps)) {
        const ox = (mx + 0.5 - CHAPEL_MODEL.w / 2) * BUILDING_SCALE, oy = (my + 0.5 - CHAPEL_MODEL.d / 2) * BUILDING_SCALE;
        out.push({ x: b.x + c * ox - sn * oy, y: b.y + sn * ox + c * oy, z: 24, r: 44, flicker: 0.5, warm: 0.9, power: 0.4, color: PRAYER, night: true });
      }
    }
    // 聖都の大聖堂：中の火は絶やされない（持ちこたえている都では夜の祈り、落ちた都では籠もる生き残り）。戸口から祈りの色の灯が漏れる。
    else if (b.type === 'cathedral') {
      out.push({ x: b.doorX, y: b.doorY - 10, z: 30, r: 170, flicker: 0.35, warm: 0.8, power: 0.8, color: PRAYER, night: true });
      // 正面の薔薇窓は、中の灯で夜だけ色ガラスが光る（村の聖堂の窓と同じ見せ方）。
      if (g.night) {
        const c = Math.cos(b.rot), sn = Math.sin(b.rot);
        const ox = (CATHEDRAL_ROSE.x + 0.5 - CATHEDRAL_MODEL.w / 2) * BUILDING_SCALE, oy = (CATHEDRAL_ROSE.y + 1 - CATHEDRAL_MODEL.d / 2) * BUILDING_SCALE;
        const x = b.x + c * ox - sn * oy, y = b.y + sn * ox + c * oy, nx = -sn, ny = c;
        // 窓は大きいので、真ん中と上下左右の五か所を光らせる（地面へ落とす光は真ん中だけ）。
        for (const [du, dz] of [[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]]) {
          const pane = { x: x + c * du, y: y + sn * du, z: (CATHEDRAL_ROSE.z + 0.5) * BUILDING_SCALE + dz, nx, ny };
          out.push({ x: x + nx * 16, y: y + ny * 16, z: 4, r: du || dz ? 1 : 60, flicker: 0.2, warm: 0, power: 0, color: [0.75, 0.3, 0.5], night: true, pane });
        }
        // 側廊・高窓・袖廊の尖頭窓も中の灯で光る。光を地面へ落とすのは低い窓だけ。
        CATHEDRAL_LANCETS.forEach(([wx, wy, wz, h, face], i) => {
          const f = LANCET_FACE[face];
          const mx = CATHEDRAL_BODY.x + wx + (f.ax ? 1 : f.ox > 0 ? 1 : 0), my = CATHEDRAL_BODY.y + wy + (f.ay ? 1 : f.oy > 0 ? 1 : 0);
          const px = (mx - CATHEDRAL_MODEL.w / 2) * BUILDING_SCALE, py = (my - CATHEDRAL_MODEL.d / 2) * BUILDING_SCALE;
          const nx = c * f.ox - sn * f.oy, ny = sn * f.ox + c * f.oy;
          const x = b.x + c * px - sn * py, y = b.y + sn * px + c * py;
          const pane = { x, y, z: (CATHEDRAL_BODY.z + wz + h / 2) * BUILDING_SCALE, nx, ny };
          const low = wz < 10;
          out.push({ x: x + nx * 12, y: y + ny * 12, z: 4, r: low ? 30 : 1, flicker: 0.25, warm: 0, power: 0, color: LANCET_HUES[i % LANCET_HUES.length], night: true, pane });
        });
      }
    }
    // 持ちこたえている聖都の小さな灯り（どれも見た目だけで、死霊は弱らない）。灯るかは聖都のレイアウトが、誰がそこにいるかで決めた（unlit）。
    // 門の脇の吊り灯（門番）・見張りの立つ塔の吊り灯・近所の者が上げる祠の蝋燭・巡礼が参道の像に上げる蝋燭・人の住む町家の吊り灯と窓。
    else if (b.type === 'citygate') { if (dark && !b.unlit) for (const mr of [false, true]) { const p = modelLight(b, CITYGATE, mr); out.push({ ...p, r: 70, flicker: 0.5, warm: 1, power: 0, core: 6 }); } }
    else if (b.type === 'walltower') { if (dark && !b.unlit) { const p = modelLight(b, WALLTOWER); out.push({ ...p, r: 60, flicker: 0.5, warm: 1, power: 0, core: 6 }); } }
    else if (b.type === 'wayshrine') { if (dark && !b.unlit) { const p = modelLight(b, WAYSHRINE); out.push({ ...p, r: 34, flicker: 0.6, warm: 1, power: 0, color: PRAYER, core: 4 }); } }
    else if (b.type === 'saint') { if (dark && !b.unlit) { const p = modelLight(b, SAINT); out.push({ ...p, r: 28, flicker: 0.6, warm: 1, power: 0, color: PRAYER, core: 3.5 }); } }
    else if (b.type === 'townhouse') { if (!b.unlit) out.push({ ...atModel(b, townhouseLamp(b.variant % TOWNHOUSE_FRONT.length)), r: 52, flicker: 0.5, warm: 1, power: 0, core: 4.5, home: true, homeId: b.id }); }
    // 家の灯り：中に人がいる家。数字で進めている集落（早送りの間も）は、人の住む家に灯す。
    // これまでの早送りでは、その年に建っていた家すべてに灯す（いまの住民はその年の家とは限らない）。
    else if (scenery ? b.type === 'house' && !fellBy(g, b, scenery.day) : (b.type === 'house' || b.type === 'storehouse') && (b.occupants.length > 0 || (b.type === 'house' && !g.detailed.has(b.sid) && livedIn(g).has(b.id)))) {
      // 早送りの間は引いた眺めなので、灯りを大きく強く（人影のない景色で、人の住む家が分かるように）。
      const far = !!g.flowing?.between || scenery;
      out.push({ x: b.doorX, y: b.doorY - 8, z: 12, r: far ? 90 : 62, flicker: 0.3, warm: 0.9, power: far ? 0.75 : 0.35, home: true, homeId: b.type === 'house' ? b.id : undefined });
    }
  }
  // 大群の日の午後から夜明けまで、門の内側に篝火を足す。
  if (hordeEvening(g)) for (const p of hordeFires(g)) if (near(p.x, p.y)) out.push({ x: p.x, y: p.y, z: 12, r: 110, flicker: 1, warm: 1, power: 0.9, fire: true });
  for (const n of g.npcs) {
    if (!npcAfoot(g, n) || !near(n.x, n.y)) continue;
    // NPC の騎士は、暗がりで松明を持つ（盾か松明か。hands.ts）。
    if (holdsTorch(g, 'n' + n.id)) out.push({ x: n.x, y: n.y, z: 14, r: 130, flicker: 1, warm: 1, power: 1.1, fire: true, person: true });
  }
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || r.id === g.heroRid || r.job === 'knight' || !near(r.x, r.y)) continue;
    if (r.trip) continue;
    // 暗がりで松明を持つ者だけが灯る（盾か松明か。hands.ts）。見張り台・石壁の上（登り降りの途中も）では弓か石を持つので灯らない（主人公と同じ）。
    if (!poseOf(g, r) && holdsTorch(g, 'r' + r.id)) {
      out.push({ x: r.x, y: r.y, z: 12, r: 62, flicker: 0.9, warm: 1, power: 0.6, fire: true, person: true });
    }
  }
  // 手当ての光：かざした手から受ける者へかけて、祈りの金色が淡く灯る。灯り始めは小さく、0.6 秒で満ちる。死霊は弱らない。
  for (const t of tendings(g)) {
    if (!near(t.x, t.y)) continue;
    out.push({ x: t.x + (t.px - t.x) * 0.6, y: t.y + (t.py - t.y) * 0.6, z: 13, r: 22 + 18 * Math.min(1, t.t / 0.6), flicker: 0.35, warm: 0.8, power: 0, color: PRAYER });
  }
  // 穢れた祭壇の病んだ光と、浄めた祭壇の青白い光（どちらも死霊は弱らない）。病んだ光は、主の骸が燃える間に消えていく。
  // 主の骸を送る火は、篝火と同じ火の灯り（死霊は弱る）。
  for (const s of g.world.sites) {
    const rm = g.siteState[s.id]?.remains, fire = pyreFire(rm);
    if (fire > 0 && near(rm!.x, rm!.y)) out.push({ x: rm!.x, y: rm!.y, z: 10, r: 120 * (0.4 + 0.6 * fire), flicker: 1, warm: 1, power: 0.9 * fire, fire: true, pyre: true });
    // 燃え尽きた後の燻る燠は、赤く低い灯り（死霊を弱らせるほどの火ではない）。
    const scorch = g.siteState[s.id]?.scorch;
    if (scorch) for (const a of scorch) {
      const k = smolder(g, a);
      if (k > 0 && near(a.x, a.y)) out.push({ x: a.x, y: a.y, z: 4, r: 30 + 30 * k, flicker: 0.7, warm: 1, power: 0, color: [0.9 * k, 0.32 * k, 0.1 * k], fire: true });
    }
    if (!near(s.sourceX, s.sourceY)) continue;
    // モデルの穢れの元（町の目印・場所の目印）には丸い光を置かず、描く側でモデルそのものを明るく見せる。
    const glow = sourceGlow(g, s);
    if (glow > 0) { if (!litByShape(s)) out.push({ x: s.sourceX, y: s.sourceY, z: 10, r: 80 * (0.3 + 0.7 * glow), flicker: 0.5, warm: 0, power: 0, color: [0.55 * glow, 0.75 * glow, 0.35 * glow], pulse: true }); }
    else if (s.purified) out.push({ x: s.sourceX, y: s.sourceY, z: 10, r: 70, flicker: 0.15, warm: 0, power: 0, color: CLEANSED, night: true });
  }
  // 特別な場所の灯り：消えない礼拝堂の窓、狼煙、沈んだ宿場の篝火、燻る館。
  // 狼煙の高さは、目印のモデル（landmarks.ts の beaconFort）の灯り（52 段 × 目印の大きさ 2.5）に合わせる。煙の出る所（renderer.ts の ventOf）も同じ所。
  // 燻る館の灯りは、モデル（burntManor）の床に散らした燠火の真ん中（54×46 のモデルの (25, 29) 辺り × 2.5）に置く。
  for (const s of g.world.sites) {
    if (!s.special || !near(s.x, s.y)) continue;
    if (s.special === 'lamp') lampChapelLights(s, out, g.night);
    else if (s.special === 'beacon') out.push({ x: s.x, y: s.y, z: 130, r: 160, flicker: 1, warm: 1, power: 0.6, fire: true });
    else if (s.special === 'inn') out.push({ x: s.x + 30, y: s.y + 24, z: 10, r: 110, flicker: 1, warm: 1, power: 0.7, fire: true });
    else if (s.special === 'manor') out.push({ x: s.x - 4, y: s.y + 16, z: 6, r: 120, flicker: 0.8, warm: 1, power: 0.3, color: [1, 0.45, 0.2], fire: true });
  }
  // 雨と嵐の夜は、篝火と松明が弱る（照らす範囲と死霊を弱らせる力が 0.75 倍）。降り始めと上がりぎわは、その間。
  const wet = Wx.wet(g);
  if (wet > 0) {
    const k = 1 - 0.25 * wet;
    for (const l of out) if (l.fire) { l.r *= k; l.power *= k; }
  }
  if (!view) c.out = out;
  return out;
}

/** その地点の明るさ（死霊への効き目）0..1。fixed なら置いてある灯りだけ（人の持つ松明を数えない。盾か松明かを決める時。hands.ts）。 */
export function lightAt(g: Game, x: number, y: number, fixed = false): number {
  let best = 0;
  for (const l of lightSources(g, true)) {
    // 見た目だけの灯りと、縦か横に届かない灯りは、距離や壁を調べずに済む。
    if (l.power <= best || (fixed && l.person)) continue;
    const dx = l.x - x, dy = l.y - y;
    if (Math.abs(dx) >= l.r || Math.abs(dy) >= l.r) continue;
    const d = Math.hypot(dx, dy);
    if (d >= l.r) continue;
    const v = (1 - d / l.r) * l.power;
    if (v <= best || behindWall(g, l.x, l.y, x, y)) continue;
    best = v;
  }
  return Math.min(1, best);
}

/**
 * 灯りの消えない礼拝堂の灯（目印のモデル LAMP_CHAPEL の灯と窓の位置を、目印の大きさでワールド座標に変換する。目印は回さない）。
 * 死霊を弱らせるのは礼拝堂を包む大きな灯り一つで、灯塔の灯と窓は見た目だけ。灯塔の灯は高いので、森の上から遠くまで見える。
 */
function lampChapelLights(s: { x: number; y: number }, out: LightSource[], night: boolean): void {
  const L = LAMP_CHAPEL, k = PROP_SCALE.landmark;
  const wx = (mx: number) => s.x + (mx - L.size[0] / 2) * k, wy = (my: number) => s.y + (my - L.size[1] / 2) * k;
  out.push({ x: s.x, y: s.y + 10, z: 20, r: 170, flicker: 0.3, warm: 1, power: 0.9, color: PRAYER, night: true });
  const [lx, ly, lz] = L.lamp;
  out.push({ x: wx(lx + 0.5), y: wy(ly + 0.5), z: (lz + 0.5) * k, r: 130, flicker: 0.25, warm: 1, power: 0, color: PRAYER, night: true, core: 10, forest: true });
  // 窓の光は夜だけ（村の聖堂の窓と同じ。夕暮れの暗がりに、向こう向きの窓の光を置かない）。
  if (!night) return;
  const [rx, ry, rz] = L.rose;
  const rose = { x: wx(rx + 0.5), y: wy(ry + 1), z: (rz + 0.5) * k, nx: 0, ny: 1 };
  out.push({ x: rose.x, y: rose.y + 14, z: 4, r: 36, flicker: 0.2, warm: 0, power: 0, color: PRAYER, night: true, pane: rose, forest: true });
  for (const y of L.sideWindows)
    for (const [x, nx] of [[L.walls[1] + 1, 1], [L.walls[0], -1]] as const) {
      const pane = { x: wx(x), y: wy(y + 1.5), z: (L.windowZ + 3.5) * k, nx, ny: 0 };
      out.push({ x: pane.x + nx * 12, y: pane.y, z: 4, r: 30, flicker: 0.2, warm: 0, power: 0, color: PRAYER, night: true, pane, forest: true });
    }
}
