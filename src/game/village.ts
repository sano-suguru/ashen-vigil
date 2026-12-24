// 村：歩行グリッドの再構築、建設計画、畑の生育、村の段階。
import type { Game } from './game';
import * as Watch from './watch';
import * as Hedge from './hedge';
import type { Building, BuildingType, Resource } from './types';
import { type BuildingGroups, groupBuildings as groupBuildings_, BUILD_DEFS, placeDoor as placeDoor_, lotOf, isWall as isWall_, isLine as isLine_, isGate as isGate_, isStanding, bodyFootKey as bodyFootKey_, turnedHalf as turnedHalf_, DOOR_OUT as DOOR_OUT_, bodyRect, isRemnant, isHall, nameOf, chapelTier, SHRINE, WOOD_CHAPEL, STONE_CHAPEL, CHAPEL_UPGRADE } from './buildings';
import { clearAll } from './fallen';
import { footprint as footprint_, eachFootCell as eachFootCell_ } from './footprint';
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_, RING_R as RING_R_, FIELD_R as FIELD_R_, WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, GUARD_FROM, CHAPEL_FROM, ANNEX_OVER, FENCE_WORK as FENCE_WORK_ } from './constants';
import { innerWall, insideRim as insideRim_, ringLv, ringR, ringSegs, wallSegs, isOpenSeg, segAngle, ringTier, ringCells, cellOf, lineOf, sharedSegs, wallLv as wallLv_, isGateSeg, makeGates, onRing, reachR, rimAt as rimAt_, TOWER_INSET as TOWER_INSET_ } from './ring';
import { N_BUILDING as N_BUILDING_, N_WALL as N_WALL_, N_FREE as N_FREE_, G_WATER as G_WATER_, G_FORD, G_BRIDGE } from '../world/world';
/** 付け柵の大工の立つ所と、水の上の区画を、建てる物を選ぶたびに探すのでローカル変数にコピーする（AGENTS.md）。 */
const FENCE_WORK = FENCE_WORK_, N_FREE = N_FREE_, G_WATER = G_WATER_;
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const N_BUILDING = N_BUILDING_, N_WALL = N_WALL_;
import * as Gate from './gate';
import { dist as dist_, segDist as segDist_, angleDiff as angleDiff_ } from '../core/math';
import { seasonOf, darkness, dayLen } from './time';
import { nextLightFrame } from './light';
import { SMITHY_UPGRADE, knightGears, heroNextIron, knightNextIron } from './expedition';
import { chapelOf } from './settlement';
import { KIND_LAYOUT, KIND_HOUSES, workMul } from './character';
import { scorch, ensureGraveplot } from './funeral';
import { sourceUp } from './miasma';
import { stageName } from '../world/names';
import type { Stock, Site, Settlement } from './types';
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換し、ループの中で何倍も遅くなるので、
// 何も import しないファイル（constants・math・rng）の値と関数はローカル変数にコピーして使う（tools/README.md「負荷に気をつける」）。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, RING_R = RING_R_, FIELD_R = FIELD_R_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_, dist = dist_, segDist = segDist_, angleDiff = angleDiff_;
const groupBuildings = groupBuildings_;
const placeDoor = placeDoor_, footprint = footprint_, eachFootCell = eachFootCell_, bodyFootKey = bodyFootKey_, turnedHalf = turnedHalf_, isWall = isWall_, isLine = isLine_, isGate = isGate_, wallLv = wallLv_, insideRim = insideRim_, TOWER_INSET = TOWER_INSET_, DOOR_OUT = DOOR_OUT_, rimAt = rimAt_;
const stairWall = Watch.stairWall;

/**
 * 建物が塞ぐマス（建物ごとにキャッシュする。位置・向き・形が同じならマスも同じなので、作り直すたびに計算し直さない）。
 * cells は塞ぐマス、door は門の戸のマス、stair は石段のマス。
 */
interface BuildingCells {
  id: number; value: number;
  type: BuildingType; x: number; y: number; rot: number; w: number;
  shape: string | boolean;
  cells: number[]; door: number[]; stair: number[];
}
const cellsOf = new WeakMap<Building, BuildingCells>();

function buildingCells(b: Building, wall: boolean): BuildingCells {
  // 再構築のたびに全ての建物の座標を文字列に変換せず、形と位置を直接比べる。
  const shape = wall ? stairWall(b) : bodyFootKey(b);
  const had = cellsOf.get(b);
  if (had && had.id === b.id && had.type === b.type && had.x === b.x && had.y === b.y && had.rot === b.rot && had.w === b.w && had.shape === shape) return had;
  const out: BuildingCells = {
    id: b.id, value: wall ? N_WALL : N_BUILDING,
    type: b.type, x: b.x, y: b.y, rot: b.rot, w: b.w, shape, cells: [], door: [], stair: [],
  };
  if (wall) {
    const gate = isGate(b.type);
    // 門で開け閉めするのは戸の幅だけ。両脇の門柱・杭・石積みは柵と同じく通れない。
    const door = isGate(b.type) ? Gate.DOOR_HALF[b.type] : 0;
    // 柵は隣の区画と継ぎ目なくつながるよう線を少し延ばす。垣は逆に縮め、塞ぐセルを垣の敷地の内に収める
    //   （敷地の外まで塞ぐと、隣に建った建物と合わせて垣の両端が閉じ、家との間に入れなくなる）。
    const half = b.type === 'hedge' ? b.w / 2 - HEDGE_END : b.w / 2 + 2;
    const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
    const ax = b.x - ca * half, ay = b.y - sa * half, bx = b.x + ca * half, by = b.y + sa * half;
    const minx = Math.floor((Math.min(ax, bx) - 8) / CELL), maxx = Math.ceil((Math.max(ax, bx) + 8) / CELL);
    const miny = Math.floor((Math.min(ay, by) - 8) / CELL), maxy = Math.ceil((Math.max(ay, by) + 8) / CELL);
    for (let gy = Math.max(0, miny); gy <= Math.min(GRID_H - 1, maxy); gy++)
      for (let gx = Math.max(0, minx); gx <= Math.min(GRID_W - 1, maxx); gx++) {
        const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
        if (segDist(cx, cy, ax, ay, bx, by) <= 5.7) {
          const k = gx + gy * GRID_W;
          out.cells.push(k);
          if (gate && Math.abs((cx - b.x) * ca + (cy - b.y) * sa) <= door) out.door.push(k);
        }
      }
    // 石壁の内側の石段（一枚おき）：段の膝より高い所は壁の一部として塞ぐ。低い登り口は通れる。
    if (stairWall(b)) {
      const st = Watch.stairOf(b).mid;
      eachFootCell(footprint('wallstair')!, st.x, st.y, b.rot, (k) => { out.stair.push(k); });
    }
  } else {
    // 体（壁と軒）：モデルの膝より高い所の上に真ん中があるマスを、向きに合わせて塞ぐ（footprint.ts）。
    // 敷地の余白や膝より低い小物は通れる。壊れた家も瓦礫として塞ぐ。
    const foot = footprint(bodyFootKey(b));
    if (!foot || eachFootCell(foot, b.x, b.y, b.rot, (k) => { out.cells.push(k); }) === 0) {
      // 小さな体でも一マスは塞ぐ
      out.cells.length = 0;
      const gx = Math.floor(b.x / CELL), gy = Math.floor(b.y / CELL);
      if (gx >= 0 && gy >= 0 && gx < GRID_W && gy < GRID_H) out.cells.push(gx + gy * GRID_W);
    }
  }
  cellsOf.set(b, out);
  return out;
}

/** 垣の線の端を、敷地の端から縮める長さ（線から 5.7 の内のセルを塞ぐので、それより長く）。 */
const HEDGE_END = 6;

// 門の開閉で書き換えるマスも建物の内側。建物を動かしたり壊したりしても、前の位置を地形に戻せるようにしておく。
const previousCells = new WeakMap<Game['world'], { written: BuildingCells[]; baseVersion: number }>();

/** 歩行グリッドを地形＋建物から作り直す。通常の更新中は地形の版が同じなら建物のマスだけ直せる。 */
export function rebuildNav(g: Game, scope: 'all' | 'buildings' = 'all'): void {
  const w = g.world;
  const nav = w.nav, owner = w.navOwner, base = w.baseNav;
  let prev = previousCells.get(w);
  const local = scope === 'buildings' && prev?.baseVersion === w.baseVersion;
  if (!local) nav.set(base);
  function clear(c: BuildingCells): void {
    for (const k of c.cells) {
      owner[k] = -1;
      if (local) nav[k] = base[k];
    }
    for (const k of c.stair) {
      owner[k] = -1;
      if (local) nav[k] = base[k];
    }
  }
  if (!prev) {
    // 複製した世界など、前回書いたマスが分からない時だけ全体を消す。
    owner.fill(-1);
    prev = { written: [], baseVersion: w.baseVersion };
    previousCells.set(w, prev);
  }
  const written = prev.written;
  Gate.forgetCells(g);
  // 毎回ほぼ同じ数の建物を記録するので、先頭から上書きして最後に余りを落とす。
  let count = 0;
  for (const b of g.buildings) {
    if (b.progress < 1) continue;
    const def = BUILD_DEFS[b.type];
    if (def.walkable) continue;
    const line = isLine(b.type);
    if (line && b.broken) continue;
    const c = buildingCells(b, line);
    // 前回と同じ枠に同じマスの記録があれば、必ず後から上書きするので消さなくてよい。
    if (count < written.length && written[count] !== c) clear(written[count]);
    written[count++] = c;
    if (line && isGate(b.type)) Gate.register(g, b, c.door.slice());
  }
  for (let i = count; i < written.length; i++) clear(written[i]);
  written.length = count;
  // 消したマスには別の建物が重なることがある。全部消し終えてから、変わらない物も元の順で書く。
  for (const c of written) {
    for (let i = 0; i < c.cells.length; i++) {
      const k = c.cells[i];
      nav[k] = c.value;
      owner[k] = c.id;
    }
    for (let i = 0; i < c.stair.length; i++) {
      const k = c.stair[i];
      nav[k] = N_WALL;
      owner[k] = c.id;
    }
  }
  prev.baseVersion = w.baseVersion;
  Gate.afterRebuild(g);
  w.navVersion++;
}

// ---- 村の段階 ----

export interface Tier {
  index: number;
  name: string;
}

/**
 * 村を柵で囲うか：柵か石壁がもう一枚でも立っているか、夜に見張りと夜番を立てて守れる大人の数（主人公も入れる）がいるか。
 * それより少ない村は囲わず、夜は聖堂に籠もる。
 */
export function enclosing(g: Game, s: Settlement): boolean {
  if (groupBuildings(g.bOf(s)).walls.some((b) => isWall(b.type) && !b.winter && b.progress > 0)) return true;
  return g.rOf(s).filter((r) => r.age >= 15).length >= GUARD_FROM;
}

/** 柵の輪が閉じているか（lv は輪の段。既定はいまの輪）。 */
export function ringComplete(g: Game, s: Settlement, stone = false, lv = ringLv(s)): boolean {
  const material = ringMaterial(g, s, lv);
  return stone ? material === 'stone' : material !== 'open';
}

/** 大工は輪が閉じたかと、すべて石になったかを続けて調べる。建て替え中は同じ区画に柵と石壁があるので、まとめて数える。 */
function ringMaterial(g: Game, s: Settlement, lv: number): 'open' | 'wood' | 'stone' {
  const n = ringSegs(s, lv);
  const done = new Uint8Array(n); // 0 は空き、1 は柵、2 は石壁か建てなくてよい区画
  let left = n, stoneLeft = n;
  const open = s.openSegs?.[lv];
  if (open) for (const i of open) if (!done[i]) { done[i] = 2; left--; stoneLeft--; }
  if (left === 0) return 'stone';
  const walls = groupBuildings(g.bOf(s)).walls;
  if (walls.length < left) return 'open';
  const at = wallIndex(s, lv);
  for (const b of walls) {
    const i = at(b);
    if (i == null || i >= n || done[i] === 2 || b.progress < 1) continue;
    if (!done[i]) left--;
    if (stoneLine(b.type)) {
      done[i] = 2;
      if (--stoneLeft === 0) return 'stone';
    } else done[i] = 1;
  }
  return left === 0 ? 'wood' : 'open';
}

/**
 * 柵・石壁 b が段 lv の線のどの区画に立つか（立たなければ null）。囲い足している段では、今の段の柵のうち
 * 土台のままの所に立つ物も、その段の区画に立つ物として数える（建て直さずに使い続ける）。
 */
function wallIndex(s: Settlement, lv: number): (b: Building) => number | null {
  const shared = lv === s.ringGrow ? reverse(sharedSegs(s, ringLv(s), lv)) : null;
  return (b) => {
    if (b.ring == null || !(isWall(b.type) || (b.type === 'wallstub' && !b.broken))) return null;
    const blv = wallLv(b, s);
    if (blv === lv) return b.ring;
    return shared && blv === ringLv(s) ? shared.get(b.ring) ?? null : null;
  };
}

/** 石の線か（石壁と、町の壁の残り。石壁に建て替えない）。 */
function stoneLine(t: BuildingType): boolean {
  return t === 'stonewall' || t === 'stonewall_gate' || t === 'wallstub';
}

/** 対応を逆向きに（from の番号 → to の番号）。 */
function reverse(m: Map<number, number>): Map<number, number> {
  const out = new Map<number, number>();
  for (const [to, from] of m) out.set(from, to);
  return out;
}

export function stoneCount(g: Game, s: Settlement): number {
  return g.bOf(s).filter((b) => (b.type === 'stonewall' || b.type === 'stonewall_gate') && b.progress >= 1 && wallLv(b, s) === ringLv(s)).length;
}

/**
 * 集落の段階：一の段（小屋）→ 二の段（柵の輪が閉じた）→ 三の段（石壁が輪の半分・見張り台 2）→ 四の段（頂）。
 * 名前は性格ごとに違う（world/names.ts の STAGE_NAMES）。段階は表示にせず、文の中の言葉として使う。
 */
export function tier(g: Game, s: Settlement): Tier {
  if (s.fallen) return { index: -1, name: '廃村' };
  const index = tierIndex(g, s);
  return { index, name: stageName(s.kind, index) };
}

function tierIndex(g: Game, s: Settlement): number {
  const bs = g.bOf(s);
  const houses = bs.filter((b) => b.type === 'house' && b.progress >= 1).length;
  const towers = bs.filter((b) => b.type === 'watchtower' && b.progress >= 1).length;
  const stone = stoneCount(g, s);
  const segs = wallSegs(s);
  if (stone >= segs && houses >= 8 && towers >= 3) return 3;
  if (stone >= segs / 2 && towers >= 2) return 2;
  if (ringComplete(g, s)) return 1;
  return 0;
}

/** これまでに届いた一番高い段階（段階の移り変わりの記録から）。 */
export function stageReached(s: Settlement): number {
  return s.stages.length ? s.stages[s.stages.length - 1].i : -1;
}

/** 段階が上がっていれば記録に足し、上がった段階を返す（上がっていなければ null）。 */
export function noteStage(g: Game, s: Settlement): number | null {
  if (s.fallen) return null;
  const i = tierIndex(g, s);
  if (s.stages.length && i <= stageReached(s)) return null;
  s.stages.push({ day: g.clock.day, i });
  return i;
}

/** ある日の段階（記録から）。記録より前なら始まりの段階。 */
export function stageOn(s: Settlement, day: number): number {
  let i = s.stages[0]?.i ?? 0;
  for (const e of s.stages) if (e.day <= day) i = e.i;
  return i;
}

/** 手帳の集落のページの一文（「開墾地から始まり、いまは石垣の郷」）。now を渡せば、その段階を「いま」とする。 */
export function stageLine(s: Settlement, now: number): string {
  const first = s.stages[0]?.i ?? now;
  const nowName = stageName(s.kind, now);
  return first < now ? `${stageName(s.kind, first)}から始まり、いまは${nowName}` : `いまは${nowName}`;
}

/** 段階が上がった時の知らせ（名札ではなく、起きたことの文）。 */
export function stageRiseText(s: Settlement, from: number, to: number): { head: string; body: string } {
  const prev = stageName(s.kind, from), next = stageName(s.kind, to);
  const what = to >= 3 ? '石の壁が輪を巡った' : to === 2 ? '石垣が立ち始めた' : '柵が巡った';
  const body = to >= 3 ? `${prev}だった所は、いまでは${next}と呼ばれる。` : `${prev}だった所が、${next}と呼べるほどになった。`;
  return { head: `${s.name}に、${what}`, body };
}

// ---- 建設計画 ----

/**
 * 敷地 w×d を (x, y) に置くと、ほかの建物（壁を除く）の敷地に margin 以内まで近づくか。
 * 回して置いた建物（踏み台・見張り台）は、回した敷地を囲む枠で見る。
 */
export function overlapsAny(g: Game, s: Settlement, x: number, y: number, w: number, d: number, margin: number, list?: Building[]): boolean {
  for (const b of list ?? g.bOf(s)) {
    if (isWall(b.type)) continue;
    // 置き場所を探す格子の中で回るので、回していない建物（ほとんど）は三角関数を引かない。
    let bw = b.w, bd = b.d;
    if (b.rot) { const c = Math.abs(Math.cos(b.rot)), sn = Math.abs(Math.sin(b.rot)); bw = c * b.w + sn * b.d; bd = sn * b.w + c * b.d; }
    if (Math.abs(b.x - x) < (bw + w) / 2 + margin && Math.abs(b.y - y) < (bd + d) / 2 + margin) return true;
  }
  return false;
}

/**
 * overlapsAny で見る建物の枠（中心と、回した物は回した敷地を囲む幅・奥行き）を、x・y・幅・奥行きの順に並べて返す。
 * 置き場所を探す格子は候補が数千あり、候補ごとに回した建物の三角関数を引くと重いので、格子の前に一度だけ計算する。
 * 計算の仕方は overlapsAny と同じ式にする（式を変えると丸めが変わり、境目の候補の結果が変わる）。
 */
function footBoxes(list: readonly Building[]): Float64Array {
  const out = new Float64Array(list.length * 4);
  let n = 0;
  for (const b of list) {
    if (isWall(b.type)) continue;
    let bw = b.w, bd = b.d;
    if (b.rot) { const c = Math.abs(Math.cos(b.rot)), sn = Math.abs(Math.sin(b.rot)); bw = c * b.w + sn * b.d; bd = sn * b.w + c * b.d; }
    out[n++] = b.x; out[n++] = b.y; out[n++] = bw; out[n++] = bd;
  }
  return out.subarray(0, n);
}

/** footBoxes で計算した枠について、overlapsAny と同じ結果を返す。 */
function overlapsBox(box: Float64Array, x: number, y: number, w: number, d: number, margin: number): boolean {
  for (let i = 0; i < box.length; i += 4)
    if (Math.abs(box[i] - x) < (box[i + 2] + w) / 2 + margin && Math.abs(box[i + 1] - y) < (box[i + 3] + d) / 2 + margin) return true;
  return false;
}

/** 門から聖堂への通り道を空けておく。rot：回して建てる物（見張り台）の向き。 */
export function onStreet(g: Game, s: Settlement, x: number, y: number, w: number, d: number, chapel?: Building | null, rot = 0): boolean {
  const ch = chapel === undefined ? chapelOf(g, s) : chapel;
  if (!ch) return false;
  const half = Math.max(w, d) / 2, c = Math.cos(rot), sn = Math.sin(rot);
  for (const gate of s.gates) {
    const ex = ch.x, ey = ch.y + ch.d / 2 + 8;
    let r = half;
    // 回して建てる物（見張り台）は、道に直角な向きに体が届く長さで測る（斜めに向けば角が道へ出る）。今より近くは許さない。
    // 道の端より先では、いちばん近いのは端の点なので、どの向きにも届く角の長さで測る。
    if (rot) {
      const dx = ex - gate.x, dy = ey - gate.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const t = ((x - gate.x) * dx + (y - gate.y) * dy) / (l * l);
      r = t < 0 || t > 1 ? Math.hypot(w, d) / 2 : Math.max(half, (w / 2) * Math.abs(nx * c + ny * sn) + (d / 2) * Math.abs(-nx * sn + ny * c));
    }
    if (segDist(x, y, gate.x, gate.y, ex, ey) < r + 10) return true;
  }
  return false;
}

/** 輪の段ごとの、踏み台の数の上限（木材を家・修繕・夜の火と取り合うので、少なく）。 */
const STEP_CAP = [1, 2, 3];

/**
 * 踏み台を据えうる柵：叩かれた・破られた、今の輪の丸太の柵（門でない・立っている・まだ踏み台のない物）を、多く叩かれた順に。
 * 内側が塞がった柵（planStep が置けない）は飛ばして次の柵に据えるので、一つに絞らず並べて返す。
 */
function stepFences(s: Settlement, buildings: BuildingGroups): Building[] {
  const list: Building[] = [];
  for (const b of buildings.walls) {
    // 付け柵（凍った水の上。春に取り払う）には据えない。
    if (b.type !== 'palisade' || b.winter || !(b.struckNights ?? 0) || b.progress < 1 || b.broken || b.plug || wallLv(b, s) !== ringLv(s)) continue;
    if (buildings.steps.some((o) => o.fence === b.id)) continue;
    list.push(b);
  }
  // 同じ数なら、並びの先の柵から（sort は並びを崩さない）。
  return list.sort((p, q) => (q.struckNights ?? 0) - (p.struckNights ?? 0));
}

/** 柵 f の内側に踏み台を置く（柵と同じ向き。ほかの建物に重なる・体か戸口の下が水や物で塞がっていれば置かない）。 */
function planStep(g: Game, s: Settlement, f: Building): Building | null {
  const def = BUILD_DEFS.fencestep;
  const ox = f.x - s.x, oy = f.y - s.y, l = Math.hypot(ox, oy) || 1;
  const back = f.d / 2 + def.d / 2;
  const x = f.x - (ox / l) * back, y = f.y - (oy / l) * back;
  // 踏み台は柵と同じ向きに回して描くので、回した体を囲む枠で空きを見る（東西の柵では長い辺が南北に向く）。
  const { hw, hd } = turnedHalf(def.w, def.d, f.rot);
  if (overlapsAny(g, s, x, y, hw * 2, hd * 2, 2)) return null;
  // 戸口（村の内側。Game.addBuilding）は、体の縁から DOOR_OUT 外。
  if (blockedTurned(g, x, y, def.w, def.d, DOOR_OUT, f.rot, (gx, gy, gw, gd) => blockedGround(g, gx, gy, gw, gd))) return null;
  const b = g.addBuilding(s, 'fencestep', x, y, f.rot, false);
  b.fence = f.id;
  return b;
}

/** 夜に薪を燃やす火の数（篝火と見張り台の火籠）。 */
function fireCount(own: Building[]): number {
  let n = 0;
  for (const b of own) if (burnsFuel(b) && isStanding(b)) n++;
  return n;
}

/**
 * 前の柵が無くなった踏み台を片づける（輪を広げた・石壁に建て直した時。石壁には石段がある）。資材の半分が蓄えに戻る。
 */
export function tidySteps(g: Game, s: Settlement): void {
  for (const b of groupBuildings(g.bOf(s)).steps) {
    if (b.fence != null && g.building(b.fence)?.type === 'palisade') continue;
    if (b.progress >= 1 || b.supplied) s.stock.wood += Math.floor((BUILD_DEFS.fencestep.cost.wood ?? 0) / 2); // 払い済みの建てかけも
    g.removeBuilding(b);
  }
}

/** 死霊に人を奪われた集落が、家々の間に足す篝火の数の上限。 */
const HOUSEFIRE_MAX = 3;
/** 内に残した石の門の前後に空けておく幅。 */
const INNER_GATE_CLEAR = 26;
/** 家々の間の篝火と、建物の戸口との間。 */
const DOOR_CLEAR = 50;
/** 家々の間の篝火を置かない、建物の裏の奥行き。 */
const BEHIND_CLEAR = 44;

/** 新しい建物の置き場所を探す。聖堂に近い空き地から。 */
/** among：篝火を、柵の際ではなく家々の間に置く（死霊に人を奪われた集落）。 */
/** lot：敷地の大きさ（家は型ごとに違う。lotOf）。省くと BUILD_DEFS の大きさ。 */
export function findSpot(g: Game, s: Settlement, type: BuildingType, among = false, lot?: { w: number; d: number }, variant = 0): { x: number; y: number } | null {
  if (!g.bOf(s).some((b) => isWall(b.type) && innerWall(b, s))) return bestSpot(g, s, type, among, lot);
  // 内に残した石壁と外の囲いの間は細長いので、建てた物で道がふさがり、戸口へ行けなくなることがある。そういう所は選ばない。
  const own = g.bOf(s).filter((b) => !BUILD_DEFS[b.type].walkable), size = lot ?? lotOf(type, variant), flat = BUILD_DEFS[type].walkable;
  const before = walkFrom(g, s, own);
  const made = (x: number, y: number): Building => {
    const b = { type, x, y, ...size, variant, id: -1, rot: type === 'watchtower' ? towerRot(s, x, y) : 0 } as Building;
    placeDoor(b);
    return b;
  };
  const avoid: { x: number; y: number }[] = [];
  const open = (x: number, y: number) => !avoid.some((a) => Math.abs(a.x - x) < AVOID_R && Math.abs(a.y - y) < AVOID_R)
    && (flat || doorReached(g, made(x, y), before));
  for (let n = 0; n < SPOT_TRIES; n++) {
    const spot = bestSpot(g, s, type, among, lot, open);
    if (!spot || flat) return spot;
    // 建てた後も、その戸口と、いま行けるほかの戸口へ行けるか。
    const b = made(spot.x, spot.y), after = walkFrom(g, s, [...own, b]);
    if (doorReached(g, b, after) && !own.some((o) => !isLine(o.type) && !doorReached(g, o, after) && doorReached(g, o, before))) return spot;
    avoid.push(spot);
  }
  return null;
}

/** 建てると道をふさぐ所を避けて、置き場所を選び直す回数と、避ける広さ。 */
const SPOT_TRIES = 12, AVOID_R = 20;

/** 建物 list が建っている時に、聖堂（なければ集落の真ん中）から囲いの内だけを歩いて行けるマス。門は通れるものとする。 */
function walkFrom(g: Game, s: Settlement, list: Building[]): Set<number> {
  const w = g.world, solid = new Set<number>(), seen = new Set<number>(), from = chapelOf(g, s);
  for (const b of list) {
    const c = buildingCells(b, isLine(b.type));
    for (const k of c.cells) solid.add(k);
    for (const k of c.stair) solid.add(k);
  }
  for (const b of list) if (isGate(b.type)) for (const k of buildingCells(b, true).door) solid.delete(k);
  const stack = from ? around(w.cellOf(from.doorX, from.doorY)) : around(w.cellOf(s.x, s.y));
  while (stack.length) {
    const k = stack.pop()!, gx = k % GRID_W, gy = (k - gx) / GRID_W;
    if (seen.has(k) || solid.has(k) || w.baseNav[k] !== N_FREE || !insideRim(s, (gx + 0.5) * CELL, (gy + 0.5) * CELL)) continue;
    seen.add(k);
    stack.push(k - 1, k + 1, k - GRID_W, k + GRID_W);
  }
  return seen;
}

/** マス k とその四方の隣（戸口のマスは、体や小物でふさがっていることがある）。 */
function around(k: number): number[] {
  return [k, k - 1, k + 1, k - GRID_W, k + GRID_W];
}

/** 建物 b の戸口が、歩いて行けるマス seen にあるか。 */
function doorReached(g: Game, b: Building, seen: Set<number>): boolean {
  return around(g.world.cellOf(b.doorX, b.doorY)).some((k) => seen.has(k));
}

/** 点のいちばん良い、空いた置き場所。open が偽の所は選ばない。 */
function bestSpot(g: Game, s: Settlement, type: BuildingType, among: boolean, lot?: { w: number; d: number }, open?: (x: number, y: number) => boolean): { x: number; y: number } | null {
  const def = lot ?? BUILD_DEFS[type];
  const { x: vx, y: vy } = s;
  // 篝火は、まわりの建物から少し離す（木の壁のすぐ脇で火が燃えないように、屋根に重なって見えないように）。
  const margin = type === 'brazier' ? 18 : 10;
  // 建物は柵の輪の内側に。畑と墓地は柵の外（集落の土地の内）にも作る。
  const field = type === 'farm' || type === 'graveplot';
  const R = reachR(s), land = field ? FIELD_R : R;
  // 輪を広げている間は、新しい輪の線もまたがない。田畑の好みも新しい輪のすぐ外に。
  const lvs = s.ringGrow != null ? [ringLv(s), s.ringGrow] : [ringLv(s)];
  const outerLv = lvs[lvs.length - 1];
  const baseR = ringR(s);
  const halfDiagonal = field ? Math.hypot(def.w, def.d) / 2 : 0;
  let best: { x: number; y: number } | null = null, bd = 1e9;
  // 負荷対策：集落の建物は一度だけ集め、田畑（広い所を探す）は目を粗くする。
  const own = g.bOf(s).filter((b) => !isWall(b.type));
  // 見張り台は置く所ごとに向きが変わるので、どの向きでも収まる大きさで届く範囲を見る。
  const tower = type === 'watchtower', reachW = tower ? Math.hypot(def.w, def.d + 12) : def.w, reachD = tower ? reachW : def.d + 12;
  // ほかの集落の建物（浄化した場所に作った畑など）にも重ねない。探す範囲に届きうる物だけを先に選ぶ。
  const others = g.buildings.filter((b) => { if (b.sid === s.id || isWall(b.type)) return false; const { hw, hd } = turnedHalf(b.w, b.d, b.rot); return Math.abs(b.x - vx) < land + hw + reachW / 2 + margin && Math.abs(b.y - vy) < land + hd + reachD / 2 + margin; });
  const boxes = footBoxes([...own, ...others]);
  // 内に残した石壁にも重ねない。門の前後は、人が行き来できるように広く空ける。
  const inner: number[] = [];
  for (const b of g.bOf(s)) if (isWall(b.type) && innerWall(b, s)) {
    const { hw, hd } = turnedHalf(b.w, b.d, b.rot), gap = isGate(b.type) ? INNER_GATE_CLEAR : 4;
    inner.push(b.x, b.y, (hw + gap) * 2, (hd + gap) * 2);
  }
  const innerBox = Float64Array.from(inner);
  // 候補ごとに同じ建物を探し直さず、採点に使う物だけを元の順に集める。
  const towers = tower ? own.filter((b) => b.type === 'watchtower' && onRing(s, b)) : [];
  const fires = type === 'brazier' ? own.filter((b) => b.type === 'brazier') : [];
  const houses = among || type === 'graveplot' ? own.filter((b) => b.type === 'house') : [];
  const grave = type === 'ashstele' ? own.find((b) => b.type === 'graveplot') : undefined;
  // 家々の間の篝火が避ける戸口（x・y）と建物の裏（x・y・回した敷地を囲む枠の半幅・半奥行き）を、候補ごとに計算し直さないよう格子の前に並べておく。
  const doors: number[] = [], backs: number[] = [];
  if (among) for (const b of own) {
    if (b.doorX != null) doors.push(b.doorX, b.doorY);
    const t = b.rot ? turnedHalf(b.w, b.d, b.rot) : null;
    backs.push(b.x, b.y, t ? t.hw : b.w / 2, t ? t.hd : b.d / 2);
  }
  const step = field ? 10 : 6;
  const ch = chapelOf(g, s) ?? null;
  // 柵を立てない数人の村は、篝火を柵の際でなく、夜に皆が籠もって守る聖堂の戸口の両脇に焚く（戸口の前の道は塞がない）。
  const chapelFire = type === 'brazier' && !among && !enclosing(g, s) ? ch : null;
  // 見張り台の足もとは回した敷地と梯子の下（戸口。体の南の縁から DOOR_OUT 外。Game.addBuilding）で見るので、どの向きでも収まる大きさで先に計算しておく。
  const ladder = tower ? Math.max(0, bodyRect({ type, x: 0, y: 0, w: def.w, d: def.d, variant: 0 }).y1 + DOOR_OUT - def.d / 2) : 0;
  const groundW = tower ? Math.hypot(def.w, def.d + ladder * 2) : def.w, groundD = tower ? groundW : def.d;
  const blocked = groundCheck(g, vx - land - groundW / 2, vy - land - groundD / 2, vx + land + groundW / 2, vy + land + groundD / 2);
  // 建物は平らな所を少し好む（坂に建てた物は見た目だけ土台にならすが、多いと村が段々に見える）。
  // 畑と墓地は坂にも広がる（坂の草の段は、耕すうちにできた景色）。見張り台は輪の線に沿って建つので好みを足さない。
  // 輪の中に坂のない集落（大半）は測らない。
  const sloped = !field && !tower && slopedLand(g, vx, vy, land);
  // 向きが変わらない建物は、この行の敷地と南北が重なる枠だけを集め、候補ごとには東西だけ比べる。
  const row = new Float64Array(tower ? 0 : boxes.length / 2);
  for (let y = vy - land; y <= vy + land; y += step) {
    // 見張り台以外は、敷地の端が南北だけで土地の外に出る行を丸ごと省く。東西も同じ。
    const dy = Math.abs(y - vy) + def.d / 2;
    if (!tower && dy > land - 16) continue;
    let n = 0;
    if (!tower) for (let i = 0; i < boxes.length; i += 4) {
      if (Math.abs(boxes[i + 1] - y) >= (boxes[i + 3] + (def.d + 12)) / 2 + margin) continue;
      row[n++] = boxes[i];
      row[n++] = (boxes[i + 2] + def.w) / 2 + margin;
    }
    candidate: for (let x = vx - land; x <= vx + land; x += step) {
      for (let i = 0; i < n; i += 2) {
        const bx = row[i], gap = row[i + 1];
        if (Math.abs(bx - x) >= gap) continue;
        // 同じ建物に重なる間は他の枠を調べない。境目の丸めと同点の順を保つため、一歩ずつ足す。
        while (x + step <= vx + land && Math.abs(bx - (x + step)) < gap) x += step;
        continue candidate;
      }
      const dx = Math.abs(x - vx) + def.w / 2;
      if (!tower && dx > land - 16) continue;
      const center = dist(x, y, vx, vy);
      let score = center;
      if (type === 'farm') {
        // 囲い足した区画には畑を作らない。広げている時は新しい線で測る。
        const out = rimAt(s, x, y, outerLv);
        if (center < out && out > baseR) continue;
        // 畑は柵のすぐ外を好む。点はここで決まるので、同点かそれより悪い所は残りの判定を省く。
        score = Math.abs(center - Math.max(out + 40, Math.min(out + 75, FIELD_R - 70)));
        if (score >= bd) continue;
      }
      // 後で足す点はすべて 0 以上。ここで一番に届かない候補は、柵や道、足もとを調べない。
      const rim = field ? land : rimAt(s, x, y);
      if (tower) score = Math.abs(center - (rim - TOWER_INSET)) * 2;
      if (type === 'brazier') {
        score = among ? nearestHouse(houses, x, y) : chapelFire
          ? Math.min(dist(x, y, chapelFire.doorX - 55, chapelFire.doorY + 30), dist(x, y, chapelFire.doorX + 55, chapelFire.doorY + 30))
          : Math.abs(center - (rim - 42));
      }
      // 墓地は聖堂の脇（東か西）、灰の碑は墓地の脇に。
      if (type === 'graveplot') {
        score = Math.min(dist(x, y, vx + 125, vy - 40), dist(x, y, vx - 125, vy - 40));
      }
      if (type === 'ashstele') score = grave ? dist(x, y, grave.x + grave.w / 2 + 24, grave.y) : dist(x, y, vx + 70, vy - 100);
      // 家の並べ方は集落の性格で変える。環状・一本道沿い・固まって。
      if (type === 'house' || type === 'storehouse' || type === 'smithy') {
        const lay = KIND_LAYOUT[s.kind];
        if (lay === 'ring') score = Math.abs(center - rim * 0.52) * 1.5 + Math.abs(y - vy) * 0.1;
        else if (lay === 'street') score = Math.abs(Math.abs(y - (vy + 22)) - 44) * 3 + Math.abs(x - vx) * 0.6;
        else score = dist(x, y, vx, vy - 10) * 1.2;
      }
      if (score >= bd) continue;
      // 見張り台は輪へ向けて建てるので、柵に向く面の距離で測る（柵の内側にぴったり接する）。
      const reach = tower ? center + TOWER_INSET - 1 : Math.hypot(dx, dy);
      // 建物は柵の線の内に（その向きの線まで）。畑と墓地は集落の土地の内に。
      if (reach > rim - (tower ? 0 : 16)) continue;
      // 畑と墓地は柵をまたがない（内側に収まるか、外側に出るか）。
      if (field) for (const lv of lvs) {
        const L = rimAt(s, x, y, lv);
        if (reach > L - 16 && center - halfDiagonal < L + 12) continue candidate;
      }
      // 見張り台は置いた所で集落の真ん中へ向けて回すので、回した敷地を囲む枠で空きを見る。
      const rot = tower ? towerRot(s, x, y) : 0;
      if (tower) {
        const { hw, hd } = turnedHalf(def.w, def.d + 12, rot);
        if (overlapsBox(boxes, x, y, hw * 2, hd * 2, margin)) continue;
      }
      if (innerBox.length) {
        const { hw, hd } = turnedHalf(def.w, def.d, rot);
        if (overlapsBox(innerBox, x, y, hw * 2, hd * 2, 0)) continue;
      }
      if ((type !== 'brazier' || among) && onStreet(g, s, x, y, def.w, def.d, ch, rot)) continue;
      // 家々の間の篝火は、戸口の前を塞がない（出入りの道に火を置かない）。
      if (among && nearDoor(doors, x, y)) continue;
      // 建物のすぐ裏（北）も避ける（屋根の陰に隠れ、屋根の上で燃えているように見える）。回して建てた建物は回した敷地を囲む枠で。
      if (among && behindAny(backs, x, y)) continue;
      if (!tower && blocked(x, y, def.w, def.d)) continue;
      if (tower) score += proximityPenalty(towers, x, y, 280);
      if (type === 'brazier') score += proximityPenalty(fires, x, y, 140) * (chapelFire ? 0.5 : 1);
      if (type === 'graveplot') score += proximityPenalty(houses, x, y, 140) * 0.3;
      // 見張り台の足もとは回した足場で調べ直すと重いので、今までの一番より良い候補だけ調べる。
      if (score >= bd) continue;
      // 罰は 0 以上なので、今までの一番より良い候補だけ測る。
      if (sloped && (score += footRise(g, x, y, def.w, def.d) * SLOPE_W) >= bd) continue;
      if (tower && blockedTurned(g, x, y, def.w, def.d, ladder, rot, blocked)) continue;
      if (open && !open(x, y)) continue;
      bd = score;
      best = { x, y };
    }
  }
  return best;
}

/** 戸口（findSpot の doors）から DOOR_CLEAR 未満か。縦か横に DOOR_CLEAR 以上離れていれば、距離を測らずに外す。 */
function nearDoor(doors: readonly number[], x: number, y: number): boolean {
  for (let i = 0; i < doors.length; i += 2) {
    const dx = doors[i] - x, dy = doors[i + 1] - y;
    if (Math.abs(dx) < DOOR_CLEAR && Math.abs(dy) < DOOR_CLEAR && dist(x, y, doors[i], doors[i + 1]) < DOOR_CLEAR) return true;
  }
  return false;
}

/** 建物のすぐ裏（北。findSpot の backs）か。 */
function behindAny(backs: readonly number[], x: number, y: number): boolean {
  for (let i = 0; i < backs.length; i += 4)
    if (Math.abs(x - backs[i]) < backs[i + 2] + 12 && y < backs[i + 1] && y > backs[i + 1] - backs[i + 3] - BEHIND_CLEAR) return true;
  return false;
}

/** findSpot で、足元の高さの差 1 を、好みの点のいくつ分に数えるか（坂の一段で、家並みの好みから家一軒ぶん外れるのと同じくらい）。 */
const SLOPE_W = 3;
/** 坂を測る間隔。坂の帯（等高線の両側に CLIFF_RAMP ずつ）より細かければ、輪の中の坂を見落とさない。 */
const SLOPE_STEP = 30;

/** (x, y) から r の四角の中に坂（見た目の高さの違い）があるか。 */
function slopedLand(g: Game, x: number, y: number, r: number): boolean {
  const c = g.world.cliffs;
  const h0 = c.lift(x, y);
  for (let yy = y - r; yy <= y + r; yy += SLOPE_STEP)
    for (let xx = x - r; xx <= x + r; xx += SLOPE_STEP) if (Math.abs(c.lift(xx, yy) - h0) > 0.5) return true;
  return false;
}

/** 足場（中心 (x, y)・幅 w・奥行き d）の四隅・辺・中を測った、見た目の高さの差。 */
function footRise(g: Game, x: number, y: number, w: number, d: number): number {
  const c = g.world.cliffs;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      const h = c.lift(x + (i / 2 - 0.5) * w, y + (j / 2 - 0.5) * d);
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
  return hi - lo;
}

/** 足場を調べる間隔。groundCheck は、これがマス（CELL）より細かいことを前提にする。 */
const GROUND_STEP = 6;

/** 奥の縁を調べる時に、縁の線から内へずらす幅。線がマスの境に重なると、線の上の点は隣のマスに入るため。 */
const EDGE_IN = 1e-3;

/** 足場（中心 (x, y)・幅 w・奥行き d）の点を GROUND_STEP おきに、奥の縁（東・南）も含めて調べ、どれか一点で hit が真なら真。 */
function anyFootPoint(x: number, y: number, w: number, d: number, hit: (xx: number, yy: number) => boolean): boolean {
  const x0 = x - w / 2, y0 = y - d / 2, x1 = farEdge(x0, x + w / 2), y1 = farEdge(y0, y + d / 2);
  for (let yy = y0; yy < y1 + GROUND_STEP; yy += GROUND_STEP)
    for (let xx = x0; xx < x1 + GROUND_STEP; xx += GROUND_STEP)
      if (hit(Math.min(xx, x1), Math.min(yy, y1))) return true;
  return false;
}

/** 手前の縁 a から奥の縁 b まで調べる時の、最後に調べる所（b のほんの少し内側）。 */
function farEdge(a: number, b: number): number {
  return Math.max(a, b - EDGE_IN);
}

/** 足場の下に水や物（木・岩・廃墟）があるか。歩いて入れる浅い水も、建てる所には数える。 */
export function blockedGround(g: Game, x: number, y: number, w: number, d: number): boolean {
  const nav = g.world.baseNav, wet = g.world.water.edge;
  return anyFootPoint(x, y, w, d, (xx, yy) => { const k = g.world.cellOf(xx, yy); return nav[k] !== 0 || wet[k] < 0; });
}

/**
 * 向き rot に回した足場（中心 (x, y)・幅 w・奥行き d に、敷地の南の縁（d / 2）から ladder だけ延ばした帯を足したもの）の下に水や物があるか。
 * 囲む四角（ground）で空いていればそれを結果とし、塞がっていれば回した足場そのものの点を調べ直す。
 * 囲む四角のままだと、輪の斜めでは外の隅が柵の外まで届き、柵の外の木や水で輪の上に建てられなくなる。
 * 調べ直す間隔はマスの半分にして、真ん中が足場の下にあるマスを取りこぼさない。
 */
function blockedTurned(g: Game, x: number, y: number, w: number, d: number, ladder: number, rot: number, ground: (x: number, y: number, w: number, d: number) => boolean): boolean {
  // 囲む四角は、帯を南北の両側に延ばした大きさで取る（中心をずらさずに済み、帯の側は必ず含む）。
  const { hw, hd } = turnedHalf(w, d + ladder * 2, rot);
  if (!ground(x, y, hw * 2, hd * 2)) return false;
  const nav = g.world.baseNav, wet = g.world.water.edge;
  const c = Math.cos(rot), sn = Math.sin(rot), step = CELL / 2;
  // 縁の線がマスの境に重なる時（回していない向き）に隣のマスを数えないよう、両側とも縁のほんの少し内側まで。
  const x0 = Math.min(0, EDGE_IN - w / 2), y0 = Math.min(0, EDGE_IN - d / 2), x1 = -x0, y1 = -y0 + ladder;
  for (let ly = y0; ly < y1 + step; ly += step)
    for (let lx = x0; lx < x1 + step; lx += step) {
      const px = Math.min(lx, x1), py = Math.min(ly, y1);
      const k = g.world.cellOf(x + c * px - sn * py, y + sn * px + c * py);
      if (nav[k] !== 0 || wet[k] < 0) return true;
    }
  return false;
}

/**
 * blockedGround と同じ結果を、(x0, y0)〜(x1, y1) の中だけ速く出す（置き場所探しは候補が数千あるため）。
 * 調べる点（GROUND_STEP おき・奥の縁も）はマス（CELL）より細かいので、調べるマスは「手前の縁のマスから奥の縁のマスまで」の四角になる。
 * そこで、塞がったマスの数を四角の範囲で一度だけ累積しておき、候補ごとには四隅の引き算で求める。
 * 範囲の外にはみ出すクエリは blockedGround に任せる。間隔がマスより粗ければ、マスを飛ばすので、すべて blockedGround に任せる。
 */
export function groundCheck(g: Game, x0: number, y0: number, x1: number, y1: number): (x: number, y: number, w: number, d: number) => boolean {
  if (GROUND_STEP >= CELL) return (x, y, w, d) => blockedGround(g, x, y, w, d);
  const nav = g.world.baseNav, wet = g.world.water.edge;
  const col = (x: number) => clampCell(Math.floor(x / CELL), GRID_W);
  const row = (y: number) => clampCell(Math.floor(y / CELL), GRID_H);
  const c0 = col(x0), c1 = col(x1), r0 = row(y0), r1 = row(y1);
  const W = c1 - c0 + 2;
  // sum[(r - r0 + 1) * W + (c - c0 + 1)]：r0..r、c0..c の塞がったマスの数。
  const sum = new Int32Array(W * (r1 - r0 + 2));
  for (let r = r0; r <= r1; r++) {
    let line = 0;
    for (let c = c0; c <= c1; c++) {
      if (nav[c + r * GRID_W] !== 0 || wet[c + r * GRID_W] < 0) line++;
      sum[(r - r0 + 1) * W + (c - c0 + 1)] = sum[(r - r0) * W + (c - c0 + 1)] + line;
    }
  }
  return (x, y, w, d) => {
    const ca = col(x - w / 2), cb = col(farEdge(x - w / 2, x + w / 2)), ra = row(y - d / 2), rb = row(farEdge(y - d / 2, y + d / 2));
    if (ca < c0 || cb > c1 || ra < r0 || rb > r1) return blockedGround(g, x, y, w, d);
    const n = sum[(rb - r0 + 1) * W + (cb - c0 + 1)] - sum[(ra - r0) * W + (cb - c0 + 1)] - sum[(rb - r0 + 1) * W + (ca - c0)] + sum[(ra - r0) * W + (ca - c0)];
    return n > 0;
  };
}

function clampCell(v: number, n: number): number {
  return v < 0 ? 0 : v > n - 1 ? n - 1 : v;
}

/** 距離が radius 未満の建物ごとに、近いほど点を足す。 */
function proximityPenalty(buildings: Building[], x: number, y: number, radius: number): number {
  let p = 0;
  for (const b of buildings) p += Math.max(0, radius - dist(x, y, b.x, b.y)) * 3;
  return p;
}

/** いちばん近い家までの遠さ（家がなければ大きな値）。 */
function nearestHouse(houses: Building[], x: number, y: number): number {
  let d = 1e4;
  for (const b of houses) d = Math.min(d, dist(x, y, b.x, b.y));
  return d;
}

/** 輪の空き区画を探す。first は有無の確認用。実際に立てる時は best で脅威の方角を優先する。
 * 柵は広げている最中の輪へ、石壁はいまの輪へ（広げている間は建て替えない）。 */
function nextRingIndex(g: Game, st: Settlement, stone: boolean, pick: 'first' | 'best'): number | null {
  if (stone && st.ringGrow != null) return null;
  const lv = stone ? ringLv(st) : st.ringGrow ?? ringLv(st);
  const n = ringSegs(st, lv);
  // 埋まった区画（柵なら何かある、石壁なら石壁がある）。
  const filled = new Uint8Array(n);
  for (const i of st.openSegs?.[lv] ?? []) filled[i] = 1;
  const at = wallIndex(st, lv);
  for (const b of groupBuildings(g.bOf(st)).walls) {
    const i = at(b);
    if (i == null || i >= n) continue;
    if (!stone || stoneLine(b.type)) filled[i] = 1;
  }
  const open: number[] = [];
  for (let i = 0; i < n; i++) {
    if (filled[i]) continue;
    // 広げている輪の区画に畑がかかっていれば、その畑を取り払うまで立てない。
    if (!stone && lv === st.ringGrow && farmOnLine(g, st, i, lv)) continue;
    // 建てられる区画があるかだけを調べる時は、脅威の方角で優先順位を決める必要がない。
    if (pick === 'first') return i;
    open.push(i);
  }
  // 空いた区画がなければ、脅威の方角は見なくてよい（輪が閉じているかを問うだけの呼び出しが多い）。
  if (!open.length) return null;
  const threats = g.world.sites.filter((s) => sourceUp(g, s) && dist(s.x, s.y, st.x, st.y) < 1600).map((s) => Math.atan2(s.y - st.y, s.x - st.x));
  let best: number | null = null, bs = 1e9;
  for (const i of open) {
    const a = segAngle(st, i, lv);
    let s = 10;
    for (const t of threats) s = Math.min(s, Math.abs(angleDiff(a, t)));
    if (isGateSeg(st, i, lv)) s -= 0.4;
    if (s < bs) { bs = s; best = i; }
  }
  return best;
}

/** 鍛冶場（あれば）。 */
function smithyOf(g: Game, s: Settlement): Building | undefined {
  return groupBuildings(g.bOf(s)).smithy;
}

/** 建てる時の費用。鍛冶場がすでにあれば増築の費用、聖堂は建て替えの費用。 */
export function buildCost(g: Game, s: Settlement, type: BuildingType): Partial<Stock> {
  const sm = type === 'smithy' ? smithyOf(g, s) : undefined;
  if (sm && sm.progress >= 1) return SMITHY_UPGRADE[(sm.tier ?? 1) + 1] ?? {};
  const ch = type === 'chapel' ? chapelOf(g, s) : undefined;
  if (ch) return CHAPEL_UPGRADE[ch.upgrade?.to ?? chapelTier(ch) + 1]?.cost ?? {};
  return BUILD_DEFS[type].cost;
}

/** 掲示板に出す名前（鍛冶場は「二段目へ増築」、聖堂は建て替える先など）。 */
export function planName(g: Game, s: Settlement, type: BuildingType): string {
  const sm = type === 'smithy' ? smithyOf(g, s) : undefined;
  if (sm && sm.progress >= 1) return `鍛冶場の増築（${['', '', '二', '三'][Math.min(3, (sm.tier ?? 1) + 1)]}段目へ）`;
  const ch = type === 'chapel' ? chapelOf(g, s) : undefined;
  if (ch) return (ch.upgrade?.to ?? chapelTier(ch) + 1) === WOOD_CHAPEL ? '木の礼拝堂' : '石の聖堂への建て替え';
  if (type === 'graveplot') return '墓地を広げる';
  return BUILD_DEFS[type].name;
}

function afford(s: Settlement, c: Partial<Stock>): boolean {
  return (Object.keys(c) as (keyof Stock)[]).every((k) => s.stock[k] >= (c[k] ?? 0));
}

export function canAfford(g: Game, s: Settlement, type: BuildingType): boolean {
  return afford(s, buildCost(g, s, type));
}

/** その建物がいま建てられるか。建てられない理由を返す。 */
export function buildBlocker(g: Game, s: Settlement, type: BuildingType): string | null {
  if (type === 'stonewall') {
    if (!g.bOf(s).some((b) => b.type === 'storehouse' && b.progress >= 1)) return '倉庫が要る';
    if (!ringComplete(g, s)) return '柵の輪がまだ閉じていない';
    if (nextRingIndex(g, s, true, 'first') == null) return 'もう建て替える柵がない';
  }
  if (type === 'palisade' && nextRingIndex(g, s, false, 'first') == null) {
    return s.ringGrow != null && !ringComplete(g, s, false, s.ringGrow) ? '柵の線にかかる畑の刈り入れを待っている' : '柵の輪はもう閉じている';
  }
  if (type === 'smithy') {
    const sm = smithyOf(g, s);
    if (sm && (sm.progress < 1 || sm.upgrade)) return '普請の最中';
    if (sm && (sm.tier ?? 1) >= 3) return 'これ以上は大きくできない';
  }
  return null;
}

/**
 * 浄化した場所のまわりの物（木・岩・廃墟。片付けて隠した物も含む）を、マス（SITE_BIN 四方）ごとに分けたもの。
 * 一つの物は、間（+4）を含めた円がかかるすべてのマスに入る。点を調べる時は、その点のマスの物だけを見ればよい。
 * 畑の候補を絞る時だけ使う。物は増えても、位置と大きさ（r）は変わらない。動かす時は候補も作り直すこと。
 */
interface SiteProps { x0: number; y0: number; cols: number; rows: number; bins: Float64Array[] }
const SITE_BIN = 24;

function siteProps(g: Game, s: Site, reach: number): SiteProps {
  const w = g.world;
  const def = BUILD_DEFS.farm;
  // 世界の物は数万あるので、すべてをなめずに、物の索引から場所のまわりのマスの物だけを拾う（丸が届く物まで拾うよう、いちばん大きな丸の分だけ広げる）。
  const near: { x: number; y: number; r: number }[] = [];
  const pad = w.propMaxR() + 4, mx = reach + def.w / 2 + pad, my = reach + def.d / 2 + pad;
  w.eachPropNear(s.x - mx, s.y - my, s.x + mx, s.y + my, (i) => {
    const p = w.props[i];
    if (p.r > 0 && Math.abs(p.x - s.x) < reach + def.w / 2 + p.r + 4 && Math.abs(p.y - s.y) < reach + def.d / 2 + p.r + 4) near.push(p);
  });
  const x0 = s.x - reach - def.w / 2 - SITE_BIN, y0 = s.y - reach - def.d / 2 - SITE_BIN;
  const cols = Math.ceil((2 * (reach + def.w / 2 + SITE_BIN)) / SITE_BIN) + 1;
  const rows = Math.ceil((2 * (reach + def.d / 2 + SITE_BIN)) / SITE_BIN) + 1;
  const lists: number[][] = Array.from({ length: cols * rows }, () => []);
  for (const p of near) {
    const R = p.r + 4;
    const c0 = Math.max(0, Math.floor((p.x - R - x0) / SITE_BIN)), c1 = Math.min(cols - 1, Math.floor((p.x + R - x0) / SITE_BIN));
    const r0 = Math.max(0, Math.floor((p.y - R - y0) / SITE_BIN)), r1 = Math.min(rows - 1, Math.floor((p.y + R - y0) / SITE_BIN));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) lists[c + r * cols].push(p.x, p.y, R);
  }
  return { x0, y0, cols, rows, bins: lists.map((l) => Float64Array.from(l)) };
}

/** 点が、浄化した場所のまわりの物の円（間を含む）にかかるか。マスの外の点は物から遠い。 */
function nearSiteProp(sp: SiteProps, x: number, y: number): boolean {
  const c = Math.floor((x - sp.x0) / SITE_BIN), r = Math.floor((y - sp.y0) / SITE_BIN);
  if (c < 0 || r < 0 || c >= sp.cols || r >= sp.rows) return false;
  const b = sp.bins[c + r * sp.cols];
  for (let i = 0; i < b.length; i += 3) {
    const dx = b[i] - x, dy = b[i + 1] - y, R = b[i + 2];
    if (dx * dx + dy * dy < R * R) return true;
  }
  return false;
}

interface FarmCandidates {
  props: Game['world']['props']; count: number;
  x: number; y: number; r: number; sourceX: number; sourceY: number;
  spots: { x: number; y: number }[];
}
const farmCandidates = new WeakMap<Site, FarmCandidates>();

/** 祭壇と物に近すぎる候補を元の順で除き、物を調べたマスの代わりに残った座標だけを覚える。 */
function siteFarmCandidates(g: Game, s: Site, reach: number): FarmCandidates['spots'] {
  const props = g.world.props;
  const had = farmCandidates.get(s);
  if (had && had.props === props && had.count === props.length && had.x === s.x && had.y === s.y
    && had.r === s.r && had.sourceX === s.sourceX && had.sourceY === s.sourceY) return had.spots;
  const def = BUILD_DEFS.farm;
  const sp = siteProps(g, s, reach);
  const spots: FarmCandidates['spots'] = [];
  for (let t = 0; t < 60; t++) {
    const a = (t * 2.399) % (Math.PI * 2), d = s.r * (0.2 + (t % 7) * 0.2);
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (Math.hypot(x - s.sourceX, y - s.sourceY) < 40) continue;
    // 木・岩・廃墟からは少し離す（片付けて隠した物も含む）。
    if (anyFootPoint(x, y, def.w, def.d, (xx, yy) => nearSiteProp(sp, xx, yy))) continue;
    spots.push({ x, y });
  }
  farmCandidates.set(s, { props, count: props.length, x: s.x, y: s.y, r: s.r, sourceX: s.sourceX, sourceY: s.sourceY, spots });
  return spots;
}

/** 浄化した場所に畑を置く場所を探す（柵の外）。 */
function findSiteSpot(g: Game, st: Settlement, s: Site): { x: number; y: number } | null {
  const def = BUILD_DEFS.farm;
  // 畑は人の背丈に合わせて大きいので、廃墟の間に収まらなければ場所の縁の外まで探す。
  // 候補はどれも場所の中心から s.r * 1.4 以内なので、畑の範囲に届きうる物と畑だけを先に選んでおく（世界中を毎回なめない）。
  const reach = s.r * 1.4 + 1;
  const spots = siteFarmCandidates(g, s, reach);
  if (!spots.length) return null;
  const farms = g.farms().filter((b) => Math.abs(b.x - s.x) < reach + def.w + 10 && Math.abs(b.y - s.y) < reach + def.d + 20);
  // 自分の集落の建物だけでなく、ほかの集落の建物（住み直した集落の聖堂や墓地など）にも重ねない。
  const own = g.buildings.filter((b) => { if (isWall(b.type)) return false; const { hw, hd } = turnedHalf(b.w, b.d, b.rot); return Math.abs(b.x - s.x) < reach + hw + def.w / 2 + 10 && Math.abs(b.y - s.y) < reach + hd + (def.d + 12) / 2 + 10; });
  // 建物と畑、地面と水辺はそのつど変わり得る。
  for (const { x, y } of spots) {
    if (overlapsAny(g, st, x, y, def.w, def.d + 12, 10, own)) continue;
    if (farms.some((b) => Math.abs(b.x - x) < def.w + 10 && Math.abs(b.y - y) < def.d + 20)) continue;
    if (blockedGround(g, x, y, def.w, def.d)) continue;
    return { x, y };
  }
  return null;
}

/** 浄化した場所の畑を一つ計画する。 */
function planSiteFarm(g: Game, st: Settlement): Building | null {
  for (const s of g.world.sites) {
    if (!s.purified || dist(s.x, s.y, st.x, st.y) > 1300) continue;
    // 人が住み直した廃村は、その集落の土地。
    if (g.settlements.some((o) => !o.fallen && o !== st && dist(o.x, o.y, s.x, s.y) < RING_R + s.r)) continue;
    if (dist(st.x, st.y, s.x, s.y) < RING_R + s.r) continue;
    const here = g.farms().filter((b) => Math.hypot(b.x - s.x, b.y - s.y) < s.r * 1.4 + 40).length;
    if (here >= 2) continue;
    const spot = findSiteSpot(g, st, s);
    if (spot) return g.addBuilding(st, 'farm', spot.x, spot.y, 0, false);
  }
  return null;
}

/** (x, y) に建てる見張り台の向き。梯子（モデルの南面）を集落の真ん中へ向ける。 */
export function towerRot(s: Settlement, x: number, y: number): number {
  return Math.atan2(y - s.y, x - s.x) + Math.PI / 2;
}

/** 計画を一つ立てる（敷地に置く）。置けたら建物を返す。 */
export function plan(g: Game, s: Settlement, type: BuildingType): Building | null {
  if (type === 'palisade' || type === 'stonewall') {
    const stone = type === 'stonewall';
    const i = nextRingIndex(g, s, stone, 'best');
    if (i == null) return null;
    const lv = stone ? ringLv(s) : s.ringGrow ?? ringLv(s);
    const p = g.ringPos(s, i, lv);
    const gate = isGateSeg(s, i, lv);
    const t: BuildingType = stone ? (gate ? 'stonewall_gate' : 'stonewall') : gate ? 'palisade_gate' : 'palisade';
    const b = g.addBuilding(s, t, p.x, p.y, p.rot, false, i);
    b.ringLv = lv;
    return b;
  }
  if (type === 'house') {
    const h = findHouseSpot(g, s);
    return h && g.addBuilding(s, 'house', h.x, h.y, 0, false, undefined, h.variant);
  }
  const spot = findSpot(g, s, type);
  if (!spot) return null;
  const rot = type === 'watchtower' ? towerRot(s, spot.x, spot.y) : 0;
  return g.addBuilding(s, type, spot.x, spot.y, rot, false);
}

/**
 * 家の型を先にランダムに選び、その型の敷地で置き場所を探す。入らなければ、集落の性格に合うほかの型を順に試す
 * （小さい型なら入るのに建てずにいると、輪を広げる合図が早く出てしまう）。
 */
export function findHouseSpot(g: Game, s: Settlement): { x: number; y: number; variant: number } | null {
  const first = g.houseVariant(s);
  const rest = [...new Set(KIND_HOUSES[s.kind] ?? [0, 1, 2, 3])].filter((v) => v !== first);
  for (const variant of [first, ...rest]) {
    const spot = findSpot(g, s, 'house', false, lotOf('house', variant), variant);
    if (spot) return { ...spot, variant };
  }
  return null;
}

export function housingCapacity(g: Game, s: Settlement): number {
  let cap = 0;
  const beds = BUILD_DEFS.house.capacity!;
  for (const b of groupBuildings(g.bOf(s)).houses) if (b.progress >= 1) cap += beds;
  return cap;
}

/**
 * 段 lv の柵の線で、柵を立てない区画を記録する：区画の柵の長さの全体が、ふだん渡れない深さの水か崖の上に乗る所。
 * 一部だけ深い水にかかる区画には柵を立てる（浅瀬にも立て、守りの弱い所として残る）。段の線を決めた時に一度だけ測る（水も崖も動かない）。
 */
export function markOpenSegs(g: Game, s: Settlement, lv: number): void {
  const open: number[] = [];
  for (let i = 0; i < ringSegs(s, lv); i++) if (segGround(g, s, i, lv) === 'open') open.push(i);
  (s.openSegs ??= [])[lv] = open.length ? open : undefined;
}

/** 区画 i（段 lv）の柵の下の地面（World.fenceSeg）。 */
function segGround(g: Game, s: Settlement, i: number, lv: number): ReturnType<Game['world']['fenceSeg']> {
  const p = g.ringPos(s, i, lv);
  return g.world.fenceSeg(s.x, s.y, p.x, p.y, p.rot);
}

/** 付け柵の呼び名（建物の種類は柵のままで、冬の間だけ立つ物）。 */
export const ICE_FENCE_NAME = '付け柵';

/** 柵を立てない区画のうち、水の上の区画（冬に凍って渡れるようになる側。崖の側は除く）。今の輪の段の。 */
export function waterSegs(g: Game, s: Settlement): number[] {
  const lv = ringLv(s);
  return (s.openSegs?.[lv] ?? []).filter((i) => { const p = g.ringPos(s, i, lv); return g.world.ground[g.world.cellOf(p.x, p.y)] === G_WATER; });
}

/** 付け柵を建てる大工が、柵から輪の内へ歩ける所を探す遠さ。 */
const ICE_WORK_REACH = 64;

/** 柵の上 (x, y) の付け柵を建てる大工が立つ所：輪の内へ順に見て、今の川の様子で歩ける所（岸の氷か陸）。なければ null。 */
export function iceWorkSpot(g: Game, s: Settlement, x: number, y: number): { x: number; y: number } | null {
  const dx = x - s.x, dy = y - s.y, l = Math.hypot(dx, dy) || 1;
  for (let d = FENCE_WORK; d <= ICE_WORK_REACH; d += CELL) {
    const px = x - (dx / l) * d, py = y - (dy / l) * d;
    const k = g.world.cellOf(px, py);
    // 岸の氷か陸で、建物・柵の立っていない所。
    if (!g.world.cellBlocks(k) && g.world.nav[k] === N_FREE) return { x: px, y: py };
  }
  return null;
}

/**
 * 水の上の区画のうち、付け柵がまだない所（建てている最中の物があれば、ないと数えない）。
 * 輪の内から歩いて立てる所のない区画（二つの流れの出会う所など、岸が凍らない所）は、付け柵を立てられないので数えない。
 */
function iceGaps(g: Game, s: Settlement, own: Building[]): number[] {
  const lv = ringLv(s), has = new Set(groupBuildings(own).winterWalls.filter((b) => wallLv(b, s) === lv).map((b) => b.ring));
  return waterSegs(g, s).filter((i) => { if (has.has(i)) return false; const p = g.ringPos(s, i, lv); return !!iceWorkSpot(g, s, p.x, p.y); });
}

/** 付け柵を立てたいか：岸が凍り始めていて、柵を立てた村で（柵のない村は聖堂に籠もる）、立てていない水の側がある。 */
function wantsIceFence(g: Game, s: Settlement, own: Building[]): boolean {
  return g.world.riverMode === 'icing' && groupBuildings(own).walls.some((b) => isWall(b.type) && !b.winter && b.progress >= 1) && iceGaps(g, s, own).length > 0;
}

/** 付け柵を一つ計画する（wantsIceFence の時だけ呼ぶ）。 */
function planIceFence(g: Game, s: Settlement, own: Building[]): Building {
  const i = iceGaps(g, s, own)[0], lv = ringLv(s), p = g.ringPos(s, i, lv);
  const b = g.addBuilding(s, 'palisade', p.x, p.y, p.rot, false, i);
  b.ringLv = lv;
  b.winter = true;
  return b;
}

/**
 * 水が全部凍っている間に、付け柵の立っていない水の側があるか（そこが破れ目になる）。岸だけが凍る間は、真ん中の流れが
 * まだ渡れないので数えない。
 */
export function iceBreach(g: Game, s: Settlement): boolean {
  if (g.world.riverMode !== 'frozen') return false;
  const lv = ringLv(s), stood = new Set(groupBuildings(g.bOf(s)).winterWalls.filter((b) => b.progress >= 1 && isStanding(b) && wallLv(b, s) === lv).map((b) => b.ring));
  return waterSegs(g, s).some((i) => !stood.has(i));
}

/**
 * 付け柵を片付ける：全部が凍った後は、建て切れなかった付け柵をやめる（その冬は破れ目のまま。払った木材は使っていないので戻す）。
 * 氷が解けたら、付け柵を取り払い、建っていた物の木材の半分を蔵に戻す。川の様子が変わった時と、大工が建てる物を選ぶ時に呼ぶ。
 */
export function tidyIceFences(g: Game, s: Settlement): void {
  const m = g.world.riverMode;
  if (m === 'icing') return;
  const thaw = m !== 'frozen';
  let gone = 0;
  for (const b of groupBuildings(g.bOf(s)).winterWalls) {
    if (!thaw && b.progress >= 1) continue;
    const wood = BUILD_DEFS[b.type].cost.wood ?? 0;
    if (b.progress >= 1) s.stock.wood += Math.floor(wood / 2);
    else if (b.supplied) s.stock.wood += wood;
    g.removeBuilding(b);
    gone++;
  }
  if (gone) g.navDirty = true;
}

/** 囲い足す区画の奥行き（家一軒が、隣との間と戸口の前の空きを入れて建つ奥行き）。 */
const ANNEX_DEPTH = 95;
/** 古い線の石壁を内に残す時の奥行き（家が古い線をまたげないので、線の外に丸ごと一軒が建つだけ深くする）。 */
const ANNEX_DEEP = 135;
/** 一度に囲い足す土台の区画の数（家二、三軒が並ぶ幅）。 */
const ANNEX_CELLS = 5;

/**
 * 門 gate の外の側へ囲い足した形（土台の区画ごとの半径）。まだ囲い足していなければ門の向きの ANNEX_CELLS 区画を
 * ANNEX_DEPTH（deep なら ANNEX_DEEP）だけ外へ出し、囲い足してあれば、その区画を両脇へ一区画ずつ広げる。広げられなければ null。
 */
export function annexShape(s: Settlement, gate: { angle: number }, deep = false): number[] | null {
  const base = ringR(s), cur = ringCells(s) ?? new Array<number>(lineOf(s).length).fill(base);
  const n = cur.length, k = cellOf(gate.angle, n), out = cur.slice();
  if (cur[k] === base) {
    // 囲い足しは、集落の土地（RING_R）の縁を少し越えてよい（世界を作る時、物や場面は土地からさらに離して置く。
    //   柵の線が水や物にかかれば growRing が取り下げる）。越えてよい幅がないと、二段目の輪（265）から始まる柵の村が広げられない。
    const r = base + (deep ? ANNEX_DEEP : ANNEX_DEPTH);
    if (r > RING_R + ANNEX_OVER) return null;
    for (let j = -Math.floor(ANNEX_CELLS / 2); j <= Math.floor(ANNEX_CELLS / 2); j++) out[(k + j + n) % n] = Math.max(out[(k + j + n) % n], r);
    return out;
  }
  // 囲い足した区画の続き（門の区画と同じ半径の区画）を両脇へ一区画ずつ広げる。
  const r = cur[k];
  if (deep && r - base < ANNEX_DEEP) return null; // 浅い区画を広げても石壁は残せない（ほかの門の側を先に試す）
  let lo = k, hi = k;
  while (cur[(lo - 1 + n) % n] === r && (lo - 1 + n) % n !== k) lo = (lo - 1 + n) % n;
  while (cur[(hi + 1) % n] === r && (hi + 1) % n !== lo) hi = (hi + 1) % n;
  if ((hi - lo + n) % n + 3 > n) return null;
  out[(lo - 1 + n) % n] = Math.max(out[(lo - 1 + n) % n], r);
  out[(hi + 1) % n] = Math.max(out[(hi + 1) % n], r);
  return out;
}

/** 今の段の区画 i が、囲い足していない所の弧か（囲い足した区画の外の弧と脇の線でない）。 */
function onBaseArc(s: Settlement, i: number): boolean {
  const seg = lineOf(s)[i];
  return !seg.side && seg.r === ringR(s);
}

/**
 * 囲い足した区画の内に入る石壁を、取り払わずに残すか。外が破られた夜に、聖堂のまわりへ最後に籠もる線にする（門は gate.ts）。
 * 残すのは、内に入る弧が隙間なく石の時だけ（途切れた線では籠もれず、家を建てる所をふさぐだけになる）。
 * 前に囲い足した区画の脇の線は石でも残さない（門のない区切りができ、中へ入れなくなる）。
 */
function keepsInner(g: Game, s: Settlement, keep: Map<number, number>): boolean {
  const lv = ringLv(s), own = g.bOf(s), base = ringR(s);
  const to = ringCells(s, s.ringGrow)!, n = to.length, cur = ringCells(s) ?? new Array<number>(n).fill(base);
  const kept = innerCells(g, s, n);
  for (let k = 0; k < n; k++) {
    if (to[k] <= cur[k]) continue;
    if (to[k] - base < ANNEX_DEEP) return false; // 浅い区画に残すと、家が建たない
    // 前に囲い足した区画の脇へ広げる時は、その区画の内の線の続きになる。そこに線が残っていなければ、切れ端だけを残さない。
    for (const d of [-1, 1]) {
      let j = (k + d + n) % n, left = n;
      if (cur[j] === base) continue;
      while (left-- > 0 && cur[j] !== base && !kept.has(j)) j = (j + d + n) % n;
      if (!kept.has(j)) return false;
    }
  }
  const stone = new Set(own.filter((b) => isWall(b.type) && stoneLine(b.type) && b.progress >= 1 && wallLv(b, s) === lv).map((b) => b.ring));
  const water = waterSegs(g, s);
  let any = false;
  for (let i = 0; i < ringSegs(s); i++) {
    if (keep.has(i) || !onBaseArc(s, i)) continue;
    if (isOpenSeg(s, i)) {
      if (water.includes(i)) return false; // 付け柵は今の輪にしか立てないので、冬に凍ると内の線の抜け道になる
      continue; // 崖は、いつも渡れない
    }
    if (!stone.has(i)) return false;
    any = true;
  }
  return any;
}

/** 内に残した石壁のある、土台の区画（n は土台の区画の数）。 */
function innerCells(g: Game, s: Settlement, n: number): Set<number> {
  return new Set(g.bOf(s).filter((b) => isWall(b.type) && innerWall(b, s)).map((b) => cellOf(Math.atan2(b.y - s.y, b.x - s.x), n)));
}

/** 新しく内に入る石壁を残さない時に、その区画とつながる、前に内に残した石壁も取り払う（端が開いた線になり、門を閉めても回り込まれるため）。 */
function dropInner(g: Game, s: Settlement): Building[] {
  const base = ringR(s), to = ringCells(s, s.ringGrow)!, n = to.length, cur = ringCells(s) ?? new Array<number>(n).fill(base);
  const joined = new Set<number>();
  for (let k = 0; k < n; k++) {
    if (to[k] <= cur[k]) continue;
    for (const d of [-1, 1]) for (let j = k, left = n; left > 0 && to[j] !== base; left--, j = (j + d + n) % n) joined.add(j);
  }
  return g.bOf(s).filter((b) => isWall(b.type) && innerWall(b, s) && joined.has(cellOf(Math.atan2(b.y - s.y, b.x - s.x), n)));
}

/**
 * 柵の輪を広げる。輪が閉じていて手狭なら、門の外の側に区画を囲い足し始める（ふさがれていれば、
 * もう一つの門の側）。囲い足した区画の柵が閉じたら、区画の内に入った古い柵を取り払って資材の半分を蓄えに戻し、
 * 土台のままの所の柵は新しい段の柵として使い続ける。古い線が石壁なら内に残す（keepsInner）。
 */
export function growRing(g: Game, s: Settlement): void {
  const lv = ringLv(s);
  const where = s.id === g.homeSid ? '' : `${s.name}で`;
  if (s.ringGrow != null) {
    markLineFarms(g, s);
    if (!ringComplete(g, s, false, s.ringGrow)) return;
    const next = s.ringGrow;
    const keep = reverse(sharedSegs(s, lv, next));
    const annex = lineOf(s, next).filter((_, i) => ![...keep.values()].includes(i));
    const inner = keepsInner(g, s, keep);
    const refund = (b: Building) => {
      const c = BUILD_DEFS[b.type].cost;
      if (b.progress >= 1) { s.stock.wood += Math.floor((c.wood ?? 0) / 2); s.stock.stone += Math.floor((c.stone ?? 0) / 2); }
      g.removeBuilding(b);
    };
    if (!inner) for (const b of dropInner(g, s)) refund(b);
    for (const b of g.bOf(s)) {
      if (!(isWall(b.type) || b.type === 'wallstub') || b.ring == null || wallLv(b, s) !== lv) continue;
      const to = keep.get(b.ring);
      if (to != null) { b.ringLv = next; b.ring = to; continue; }
      if (b.type === 'wallstub') { clearAll(g, s, b); continue; }
      if (inner && stoneLine(b.type) && onBaseArc(s, b.ring)) { b.ringLv = lv; continue; }
      refund(b);
    }
    s.ringLv = next;
    s.ringGrow = undefined;
    s.gates = makeGates(s);
    // 村の土も、囲い足した区画まで（丸く塗ると、囲い足していない側の柵の外まで村の土になる）。
    for (const sg of annex) g.world.paintVillage(s.x + Math.cos(sg.a) * (sg.r - 40), s.y + Math.sin(sg.a) * (sg.r - 40), 75);
    g.navDirty = true;
    g.addChronicle(`${where}囲い足した柵が閉じ、${inner ? '古い石壁は内に残した' : '内に入った古い柵を取り払った'}。`, 'good'); // 見た目で分かるので、できごとには出さない
    return;
  }
  if (!s.cramped || !ringComplete(g, s)) return;
  s.cramped = false;
  const stone = ringComplete(g, s, true);
  // 門の外の側から試し、柵を立てる区画が崖・世界の端・道の渡る所にかかるなら、もう一つの門の側を試す。どちらもだめなら広げない。
  // 全体が深い水・崖の上に乗る区画には柵を立てない（markOpenSegs）。
  // 石の輪なら、まず石壁を内に残せる深い区画を試し、どちらの側にも置けなければ、ふつうの奥行きで試す（石壁は取り払う）。
  const tries = (stone ? [true, false] : [false]).flatMap((deep) => s.gates.map((gate) => ({ gate, deep })));
  for (const { gate, deep } of tries) {
    const shape = annexShape(s, gate, deep);
    if (!shape) continue;
    s.ringRadii.push(ringR(s));
    (s.ringShapes ??= [])[s.ringRadii.length - 1] = shape;
    const next = s.ringRadii.length - 1;
    markOpenSegs(g, s, next);
    const keep = sharedSegs(s, lv, next);
    // 門の区画には柵を立てない所がない（門の立たない側ができない）。町の壁の残りの区画は動かさない（壁を背にしたまま）。
    const kept = new Set(keep.values());
    let ok = !s.openSegs![next]?.some((i) => isGateSeg(s, i, next))
      && !g.bOf(s).some((b) => b.type === 'wallstub' && !b.broken && b.ring != null && wallLv(b, s) === lv && !kept.has(b.ring));
    for (let i = 0; i < ringSegs(s, next) && ok; i++) {
      if (keep.has(i) || isOpenSeg(s, i, next)) continue; // 今の柵の立つ所は、もう確かめてある。深い水・崖の上には立てない
      const p = g.ringPos(s, i, next);
      const edge = p.x < 20 || p.y < 20 || p.x > WORLD_W - 20 || p.y > WORLD_H - 20;
      const k = edge ? -1 : g.world.cellOf(p.x, p.y);
      // 水の上にも立てる（浅瀬は守りの弱い所として残り、深い水へは柵の端を入れて線を閉じる）。渡し場の浅瀬と橋は道なので塞がない。
      const gr = edge ? -1 : g.world.ground[k];
      if (edge || gr === G_FORD || gr === G_BRIDGE || (gr !== G_WATER && g.world.baseNav[k] !== 0 && g.world.propCell[k] < 0)) ok = false;
      // 一部が崖にかかる柵（岩肌に重なる）・建てに立つ所のない柵（真ん中も陸の端の内も深い水）は立てられない。
      else { const at = segGround(g, s, i, next); if (at === 'cliff' || at === 'reach') ok = false; }
    }
    if (!ok) { s.ringRadii.pop(); s.ringShapes.length = s.ringRadii.length; s.openSegs!.length = Math.min(s.openSegs!.length, s.ringRadii.length); continue; }
    s.ringGrow = next;
    g.addChronicle(`${where}柵の内が手狭になった。門の外に区画を囲い足し始める。`, 'info'); // 見た目で分かるので、できごとには出さない
    markLineFarms(g, s);
    return;
  }
}

// ---- 新しい柵の線にかかる畑 ----
// 輪を広げ始めたら、新しい輪の線に縄を張る。線にかかる畑は、代わりの畑を先に外へ作り、
// 次の刈り入れを済ませてから取り払う（冬に入ったら刈り入れを待たずに取り払う）。その区画の柵は畑が無くなってから立てる。

/** 輪の区画 i（段 lv）の柵が畑 f（回して置いた落ちた町の跡も）にかかるか。柵は区画の幅より長く隣と重なるので、柵の長さと厚みで見る。 */
function farmOnSeg(g: Game, s: Settlement, f: Building, i: number, lv: number): boolean {
  const p = g.ringPos(s, i, lv), def = BUILD_DEFS.palisade;
  const half = def.w / 2, pad = def.d / 2 + 4;
  const cx = Math.cos(p.rot), cy = Math.sin(p.rot);
  const { hw, hd } = turnedHalf(f.w, f.d, f.rot);
  for (let k = -4; k <= 4; k++) {
    const x = p.x + cx * half * (k / 4), y = p.y + cy * half * (k / 4);
    if (Math.abs(x - f.x) < hw + pad && Math.abs(y - f.y) < hd + pad) return true;
  }
  return false;
}

/** 輪の区画 i に集落の畑がかかっているか。 */
function farmOnLine(g: Game, s: Settlement, i: number, lv: number): boolean {
  return g.bOf(s).some((b) => b.type === 'farm' && farmOnSeg(g, s, b, i, lv));
}

/** 広げている輪の線にかかる畑にフラグを付ける。まだ耕していない（建てかけの）畑はすぐ片づける。 */
function markLineFarms(g: Game, s: Settlement): void {
  const lv = s.ringGrow;
  if (lv == null) return;
  const where = s.id === g.homeSid ? '' : `${s.name}で`;
  let marked = 0;
  // 新しい柵の線にかかる落ちた町の跡は、焼け残りを蔵へ移して取り払う（片付け切っていなくても柵を通す）。
  for (const b of g.bOf(s)) {
    if (!isRemnant(b.type) || (b.type === 'wallstub' && b.ring != null)) continue; // 輪の線の上の町の壁は、線の一部
    let on = false;
    for (let i = 0; i < ringSegs(s, lv) && !on; i++) on = farmOnSeg(g, s, b, i, lv);
    if (on) clearAll(g, s, b);
  }
  for (const b of g.bOf(s)) {
    if (b.type !== 'farm') continue;
    // 荒らされて実らない畑は、刈り入れを待たずに片づける。
    if (b.evict && b.broken) { clearFarm(g, b, '荒らされた畑を片づけ、新しい柵を通す。'); continue; }
    if (b.evict) continue;
    let on = false;
    for (let i = 0; i < ringSegs(s, lv) && !on; i++) on = farmOnSeg(g, s, b, i, lv);
    if (!on) continue;
    if (b.progress < 1) {
      // 資材を運び込んでいれば、そのまま蓄えに戻す（まだ何も作っていない）。
      if (b.supplied) s.stock.wood += BUILD_DEFS.farm.cost.wood ?? 0;
      g.removeBuilding(b);
      continue;
    }
    b.evict = true;
    marked++;
  }
  if (marked) g.report(s, `${where}新しい柵の線にかかる畑に縄を張った。刈り入れを済ませてから取り払う。`, 'info');
}

/** フラグの付いた畑を取り払い、資材の半分を蓄えに戻す。 */
export function clearFarm(g: Game, b: Building, text: string): void {
  const s = g.settlement(b.sid);
  if (s) {
    s.stock.wood += Math.floor((BUILD_DEFS.farm.cost.wood ?? 0) / 2);
    g.report(s, `${s.id === g.homeSid ? '' : `${s.name}で`}${text}`, 'info');
  }
  for (const r of g.residents) if (r.task?.kind === 'farm' && r.task.targetId === b.id && r.task.phase < 2) r.task = null;
  g.removeBuilding(b);
}

/** 畑を刈り入れた後に呼ぶ。新しい柵の線にかかる畑なら取り払う。 */
export function afterHarvest(g: Game, b: Building): void {
  if (b.evict) clearFarm(g, b, '刈り入れを済ませた畑を取り払い、新しい柵を通す。');
}

export type Wish = { t: BuildingType | 'sitefarm' | 'smithyup' | 'chapelup' | 'housefire' | 'step' | 'icefence'; why: string };

/** 住民が次に建てたい物と、その理由（建てたい順）。chooseConstruction が建て、掲示板が理由を出す。 */
export function wishes(g: Game, s: Settlement, own: Building[]): { wants: Wish[]; fences: Building[] } {
  const alive = g.rOf(s).length;
  const houses = housingCapacity(g, s);
  let farms = 0, towers = 0, braziers = 0, housefires = 0, plots = 0, graves = 0;
  let evicted = false, store = false;
  const buildings = groupBuildings(own);
  for (const b of buildings.others) {
    switch (b.type) {
      case 'farm': if (b.evict) evicted = true; else farms++; break;
      // 輪を広げたら、新しい輪に接して建て直す。
      case 'watchtower': if (onRing(s, b)) towers++; break;
      // 家々の間の篝火は柵の際の数に入れない。
      case 'brazier': if (b.amongHouses) housefires++; else braziers++; break;
      case 'storehouse': store = true; break;
      case 'graveplot': plots++; graves += b.graves?.length ?? 0; break;
    }
  }
  const material = ringMaterial(g, s, ringLv(s));
  const ring = material !== 'open';
  const wants: Wish[] = [];
  const want = (t: Wish['t'], why: string) => wants.push({ t, why });
  // 岸が凍り始めたら、水の側に付け柵を立てる。全部が凍るまでに立て切らなければ、その冬は破れ目が残るので、建てたい物の先頭に。
  if (wantsIceFence(g, s, own)) want('icefence', '凍り始めた川の側に付け柵を立てる');
  // 鍛冶場は、打つ鉄が蓄えにあれば建てる。騎士のいる集落は、騎士の武具を打つので鉄がなくても建てる（騎士が鉄を取りに行く）。
  const smithy = smithyOf(g, s);
  // 柵の線にかかる畑の代わりは、取り払う前に外へ作っておく。
  // 畑の数は食べる量を賄えるだけ：取れ高の低い土地では、その分だけ広げる（人の数だけで決めると、痩せた土地の村が飢え続ける）。
  const farmNeed = Math.ceil(alive / (3 * Math.min(1, workMul(g, s, 'farm'))));
  if (evicted && farms < Math.max(1, farmNeed)) want('farm', '柵の線にかかる畑の代わりを、外に作る');
  if (houses < alive) want('house', '住む家が足りない');
  // 叩かれた・破られた丸太の柵の内側に、踏み台を据える（柵越しに突けるように）。安く早く据えられるので、夜を越すための物として
  //   住まいの次に置く。数を抑え、夜の火の薪を残す。
  const fences = ring ? stepFences(s, buildings) : [];
  if (fences.length && buildings.steps.length < STEP_CAP[ringTier(s)]) want('step', '叩かれた柵の内側から突けるように');
  // 人が増えたら、柵より先に、夜に皆で籠もれる木の礼拝堂を建てる。
  const chNext = chapelNext(g, s, ring);
  if (chNext === WOOD_CHAPEL) want('chapelup', '夜に皆で籠もれる礼拝堂を建てる');
  // 柵は、夜に見張りと夜番を立てて守れる人数になってから立て始める。一度立て始めた柵は、人が減っても立て続ける。
  // 閉じた輪に空きはない。広げている時だけ、次の輪に空きがあるか調べる。
  if ((!ring || s.ringGrow != null) && enclosing(g, s) && nextRingIndex(g, s, false, 'first') != null) want('palisade', own.some((b) => isWall(b.type)) ? '柵の輪を閉じる・広げる' : '村を柵で囲う');
  if (farms < farmNeed) want('farm', '食べる分の畑が足りない');
  // 浄化した場所に畑を広げる（柵の外。夜に荒らされることがある）。
  if (s.stock.wood >= 14 && g.world.sites.some((o) => o.purified)) want('sitefarm', '浄めた土地に畑を広げる');
  if (houses < alive + 2 && s.stock.food > alive * 3) want('house', '食料に余裕があり、子を迎える家を建てる');
  if (braziers < 2) want('brazier', '夜の灯りが足りない');
  // 死霊に人を奪われた集落は、家々の間に篝火を足す（灯りが死霊を弱らせる）。
  if (housefires < Math.min(HOUSEFIRE_MAX, s.wraithDead ?? 0)) want('housefire', '死霊に人を奪われ、家々の間に灯りを足す');
  // 柵で囲わない村は、家の菜園の側に垣をめぐらす（屍者は越えられず、長い槍だけが越えて届く）。
  if (Hedge.hedging(g, s) && Hedge.hedgeless(own).length) want('hedge', '家の菜園の側に垣をめぐらす');
  if (!store && alive >= 5) want('storehouse', '蓄えを置く倉庫がない');
  if (!smithy && store && alive >= 6 && (s.stock.iron > 0 || knightGears(g, s).length)) want('smithy', '鉄を打つ鍛冶場がない');
  // 鉄掘りの野営地は鍛冶場を早く建てる。石切りの里は石壁を急ぐ。
  if (s.kind === 'ironcamp' && alive >= 4 && !smithy) want('smithy', '鉄を打つ鍛冶場がない');
  // 石壁が建てかけなら石の輪は未完成でも、その区画はもう建て替えの候補にならない。
  const stone = material === 'stone';
  const replace = ring && !stone && (store || s.kind === 'stonefort') && nextRingIndex(g, s, true, 'first') != null;
  if (s.kind === 'stonefort' && replace) want('stonewall', '柵を石で築き直す');
  // 見張り台と篝火の数は、柵の輪の広さに合わせる（小さな輪に並べると住まいの場所がなくなる）。
  const lvNow = ringTier(s);
  if (ring && towers < Math.min(2, lvNow + 1)) want('watchtower', '高い所から見張る');
  if (houses < alive + 2) want('house', '空き家を用意しておく');
  if (braziers < [2, 3, 5][lvNow] && ring) want('brazier', '柵の際の灯りを足す');
  // 石の聖堂と石壁は、倉庫の石を取り合う。先に石がそろった方から建つ。
  if (chNext === STONE_CHAPEL) want('chapelup', '蓄えた石で、礼拝堂を石の聖堂に建て替える');
  if (store && replace) want('stonewall', '柵を石で築き直す');
  if (stone && towers < [1, 3, 4][lvNow]) want('watchtower', '石壁の見張りを増やす');
  if (smithy) want('smithyup', '蓄えの鉄で、鍛冶場を増築する');
  // 墓地が埋まりかけたら広げる。
  if (plots && graves >= plots * 6 - 1 && plots < 4) wants.splice(Math.min(2, wants.length), 0, { t: 'graveplot', why: '墓地が埋まりかけている' });
  return { wants, fences };
}

/** 置き場所が見つからなかった物を記録するキー（g.planFail）。自分の集落の建物と柵の輪が変わるとキーも変わり、同じ日でも探し直す。 */
export function failKey(g: Game, s: Settlement, own: Building[]): (t: Wish['t']) => string {
  // 建物の番号は建つたびに増えるので、一つ壊れて一つ建った（数が同じ）時も、一番大きい番号が変わる。
  let lastId = -1, done = 0;
  for (const b of own) { if (b.id > lastId) lastId = b.id; if (b.progress >= 1) done++; }
  return planKeys(g, s, own.length, lastId, done);
}

function planKeys(g: Game, s: Settlement, count: number, lastId: number, done: number): (t: Wish['t']) => string {
  const ownState = `${count}:${lastId}:${done}:${ringLv(s)}:${s.ringGrow ?? -1}`;
  let siteState: string | null = null;
  const siteFarmState = () => {
    if (siteState != null) return siteState;
    const farms = g.farms();
    let farmId = -1;
    for (const b of farms) if (b.id > farmId) farmId = b.id;
    // 浄化した場所の順番はそのまま。畑を探さずに済む時も毎回呼ぶので、途中の配列を作らない。
    let sites = '', fallen = 0;
    for (const o of g.world.sites) if (o.purified) sites += (sites ? ',' : '') + o.id;
    for (const o of g.settlements) if (o.fallen) fallen++;
    return (siteState = `${farms.length}:${farmId}:${sites}:${g.settlements.length}:${fallen}`);
  };
  return (t) => `${s.id}:${t}:${ownState}${t === 'sitefarm' ? `:${siteFarmState()}` : ''}`;
}

/** 掲示板に出す村の予定：建てている物と、次に建てたい物（三つまで。一つの建物は一度だけ）とその理由。 */
export function boardPlans(g: Game, s: Settlement): { doing: string[]; next: string[]; stalled: boolean } {
  const own = g.bOf(s);
  // 建てている物：同じ物はまとめて数を添え、資材が届かず手を付けられない物には印を付ける（大工はそれを先に建てる）。
  const counts = new Map<string, { n: number; stuck: boolean }>();
  for (const b of own) {
    if (b.progress >= 1 && !b.upgrade) continue;
    const name = b.upgrade ? planName(g, s, b.type) : b.winter ? ICE_FENCE_NAME : nameOf(b);
    const c = counts.get(name) ?? { n: 0, stuck: false };
    c.n++;
    if (!b.upgrade && !b.supplied && !canAfford(g, s, b.type)) c.stuck = true;
    counts.set(name, c);
  }
  const doing = [...counts].map(([name, c]) => `${name}${c.n > 1 ? ` ×${c.n}` : ''}${c.stuck ? '（資材を待っている）' : ''}`);
  // 次に建てる物：大工は建てたい順に見て、資材のそろった最初の物に取りかかるので、そろった物を先に、待つ物を後に並べる。
  const ready: string[] = [], wait: string[] = [];
  const seen = new Set<string>();
  const keyOf = failKey(g, s, own);
  for (const { t, why } of wishes(g, s, own).wants) {
    const type: BuildingType = t === 'sitefarm' ? 'farm' : t === 'smithyup' ? 'smithy' : t === 'chapelup' ? 'chapel' : t === 'housefire' ? 'brazier' : t === 'step' ? 'fencestep' : t === 'icefence' ? 'palisade' : t;
    // 付け柵は柵の輪とは別に数える（輪が閉じていても立てる）。
    const seenKey = t === 'icefence' ? t : type;
    if (seen.has(seenKey) || (t === 'smithyup' ? smithyBusy(smithyOf(g, s)) : t === 'chapelup' ? chapelNext(g, s) == null : t !== 'icefence' && buildBlocker(g, s, type))) continue;
    // 今日は置き場所が見つからなかった物は出さない（大工も今日は探さない）。
    if (g.planFailDay === g.clock.day && g.planFail.get(keyOf(t)) === g.clock.day) continue;
    seen.add(seenKey);
    // 資材がそろったかは、大工が実際に取りかかる時と同じ決め方で見る（chooseConstruction）。
    const forging = t === 'smithyup' && heroForging(g, s);
    const can = t === 'smithyup' ? upgradeReady(g, s) : t === 'step' ? stepAffordable(s, own) : t === 'hedge' ? hedgeAffordable(s, own) : canAfford(g, s, type);
    const reserved = t === 'smithyup' && !forging && canAfford(g, s, 'smithy');
    const name = t === 'icefence' ? ICE_FENCE_NAME : planName(g, s, type);
    if (can) ready.push(`${name} ― ${why}`);
    else wait.push(`${name} ― ${why}${forging ? '（炉が空くのを待っている）' : reserved ? '（先に打つ武具の鉄を残している）' : '（資材を待っている）'}`);
  }
  const next = [...ready, ...wait].slice(0, 3);
  // 資材を待っている計画があると、大工はそれが済むまで新しい物に手を付けない（chooseConstruction の waiting）。
  const stalled = own.some((b) => b.progress < 1 && !b.upgrade && !b.supplied && !canAfford(g, s, b.type));
  return { doing, next, stalled };
}

/**
 * 聖堂を次の格に建て替えるなら、その格（資材は見ない）：祈りの場は大人が CHAPEL_FROM 人になったら木の礼拝堂に、
 * 木の礼拝堂は柵の輪が閉じて倉庫が建ったら石の聖堂に。建て替えの最中・壊れている間・石の聖堂は null。
 */
export function chapelNext(g: Game, s: Settlement, ring?: boolean): number | null {
  const ch = chapelOf(g, s);
  if (!ch || !isStanding(ch) || ch.upgrade) return null;
  const t = chapelTier(ch);
  if (t === SHRINE) return g.rOf(s).filter((r) => r.age >= 15).length >= CHAPEL_FROM ? WOOD_CHAPEL : null;
  if (t === WOOD_CHAPEL) return (ring ?? ringComplete(g, s)) && g.bOf(s).some((b) => b.type === 'storehouse' && isStanding(b)) ? STONE_CHAPEL : null;
  return null;
}

/** 鍛冶場を増築できない（ない・建てている・壊れている・三段目）。 */
function smithyBusy(sm: Building | undefined): boolean {
  return !sm || sm.progress < 1 || sm.broken || !!sm.upgrade || (sm.tier ?? 1) >= 3;
}

/** 主人公が自分の集落の炉で打っている（その間は増築しない。打っている物の鉄を使わない）。 */
function heroForging(g: Game, s: Settlement): boolean {
  return s.id === g.homeSid && g.body.channel?.kind === 'forge' && g.body.channel.id === s.id;
}

/** 垣の木材があるか（夜の火の薪を残す）。 */
function hedgeAffordable(s: Settlement, own: Building[]): boolean {
  return s.stock.wood >= (BUILD_DEFS.hedge.cost.wood ?? 0) + fireCount(own) * FIRE_FUEL * 2;
}

/** 踏み台の木材があるか（夜の火の薪を残す）。 */
function stepAffordable(s: Settlement, own: Building[]): boolean {
  return s.stock.wood >= (BUILD_DEFS.fencestep.cost.wood ?? 0) + fireCount(own) * FIRE_FUEL * 2;
}

/**
 * いま鍛冶場を一段増築するか：蓄えの石と鉄が足りる時（足りなければ、騎士が廃村へ取りに行く。npc.ts の ironWanted）。
 * 鉄は、先に打つ物の分を残す：自分の集落では主人公が今の段で次に頼める物（どれを頼んでも払えるだけ）、騎士のいる集落では騎士が今の段で次に打つ物。
 */
function upgradeReady(g: Game, s: Settlement, sm = smithyOf(g, s)): boolean {
  if (!sm || smithyBusy(sm)) return false;
  if (heroForging(g, s)) return false;
  const tier = sm.tier ?? 1;
  const cost = SMITHY_UPGRADE[tier + 1];
  if (!cost) return false;
  // 主人公の分は、次にどれを頼んでも払えるだけ残す（運んで納めた鉄を、頼む前に増築で使わない）。
  const keep = (s.id === g.homeSid ? heroNextIron(g, s, tier, true) : 0) + knightNextIron(g, s, tier);
  return (Object.keys(cost) as (keyof Stock)[]).every((k) => s.stock[k] >= (cost[k] ?? 0) + (k === 'iron' ? keep : 0));
}

/** 柵の内に置けなかった時、輪を広げるきっかけにする物（住まいと仕事場。見張り台や篝火の置き場がないだけでは広げない）。 */
const NEEDS_ROOM: ReadonlySet<string> = new Set(['house', 'storehouse', 'smithy']);

/** 倉庫か木の礼拝堂が建ったら、開拓者の荷車は要らない（食料はそちらに納める）。荷車の板は蔵の木材に戻る。 */
function tidyCart(g: Game, s: Settlement, cart: Building): void {
  if (!g.bOf(s).some((b) => isStanding(b) && (b.type === 'storehouse' || isHall(b)))) return;
  g.removeBuilding(cart);
  s.stock.wood += CART_WOOD;
  g.navDirty = true;
}
/** 荷車を片付けた時に蔵へ戻る木材。 */
const CART_WOOD = 4;

/** 大工が次に手を付ける仕事を決める。修理 → 建設中 → 建てたい物（wishes）。 */
export function chooseConstruction(g: Game, s: Settlement): Building | null {
  // 聖都の建物はレイアウトのとおりで、建て足さない。
  if (s.holy) return null;
  tidyIceFences(g, s);
  growRing(g, s);
  const list = groupBuildings(g.bOf(s));
  if (list.steps.length) tidySteps(g, s);
  if (list.hasHedge) Hedge.tidyHedges(g, s);
  if (list.cart) tidyCart(g, s, list.cart);
  const own = g.bOf(s);
  // 修理、資材のそろった建てかけ（増築を含む）、資材待ちを一度に探す。同じ優先度なら先に建てた物から。
  let repair: Building | undefined, started: Building | undefined, waiting: Building | undefined;
  let lastId = -1;
  for (const b of own) {
    if (b.id > lastId) lastId = b.id;
    if (b.progress >= 1 && (b.broken || b.plug || b.hp < b.maxHp * 0.75) && b.maxHp < 9000 && !(b.broken && b.type === 'wallstub')) {
      if (!repair || repairUrgency(s, b) > repairUrgency(s, repair)) repair = b;
    }
    if (b.progress < 1 && !waiting) waiting = b;
    if (!started && (b.upgrade || (b.progress < 1 && (b.supplied || canAfford(g, s, b.type))))) started = b;
  }
  if (repair) return repair;
  // 付け柵は、岸だけが凍る数日のうちに立て切らないと間に合わないので、建てかけ・資材待ちの物より先に。
  // 建てかけの付け柵を続け、払えていない付け柵があるうちは次を計画しない（木材一つ分で二つ計画すると、払えない方が大工を止める）。
  if (g.world.riverMode === 'icing') {
    // 計画した後に立つ所がなくなった付け柵（岸の所に建物が建った）へは、大工を向けない。
    const reach = (b: Building) => !!iceWorkSpot(g, s, b.x, b.y);
    const { winterWalls } = groupBuildings(own);
    const unpaid = winterWalls.find((b) => b.progress < 1 && !b.supplied);
    const going = winterWalls.find((b) => b.progress < 1 && b.supplied && reach(b)) ?? (unpaid && reach(unpaid) && canAfford(g, s, 'palisade') ? unpaid : undefined);
    if (going) return going;
    if (!unpaid && wantsIceFence(g, s, own) && canAfford(g, s, 'palisade')) return planIceFence(g, s, own);
  }
  if (started) return started;
  if (g.night) return null;
  if (waiting) return waiting;
  const { wants, fences } = wishes(g, s, own);
  const day = g.clock.day;
  // 記録はその日の分だけ（日が変わったら捨てる。キーがバージョンで変わるので、残すと際限なく増える）。
  if (g.planFailDay !== day) { g.planFail.clear(); g.planFailDay = day; }
  // 建てかけがあれば waiting で戻っている。修理を探す時に見た最大の番号と、全棟が完成した数を使う。
  const keyOf = planKeys(g, s, own.length, lastId, own.length);
  for (const { t } of wants) {
    // 置き場所が見つからなかった物は、その日はもう探さない（負荷対策。一生が長いため）。
    // 自分の集落が変わった時（建物が建った・無くなった・建ち上がった、柵の輪が広がった）だけ、同じ日でも探し直す。
    // 木や地形の変わりでは探し直さず、次の日を待つ（世界のどこかで木が切られるたびに探し直すと、同じ失敗を何度も繰り返す）。
    // 浄化した場所の畑は、ほかの集落の畑と、場所に住み直した集落も見るので、それらが変わった時も探し直す。
    const key = keyOf(t);
    if (g.planFail.get(key) === day) continue;
    if (t === 'sitefarm') {
      const b = planSiteFarm(g, s);
      if (b) return b;
      g.planFail.set(key, day);
      continue;
    }
    if (t === 'step') {
      if (!fences.length || !stepAffordable(s, own)) continue;
      for (const f of fences) {
        const b = planStep(g, s, f);
        if (b) return b;
      }
      g.planFail.set(key, day);
      continue;
    }
    if (t === 'hedge') {
      if (!hedgeAffordable(s, own)) continue;
      for (const h of Hedge.hedgeless(own)) {
        const b = Hedge.planHedge(g, s, h, own);
        if (b) return b;
      }
      g.planFail.set(key, day);
      continue;
    }
    // 付け柵は、建てかけの物より先に計画する（上）。ここへ来るのは木材が足りない時。
    if (t === 'icefence') continue;
    if (t === 'housefire') {
      if (!canAfford(g, s, 'brazier')) continue;
      const spot = findSpot(g, s, 'brazier', true);
      if (spot) { const b = g.addBuilding(s, 'brazier', spot.x, spot.y, 0, false); b.amongHouses = true; return b; }
      g.planFail.set(key, day);
      continue;
    }
    if (t === 'chapelup') {
      // 木の礼拝堂のまわりに石を積むので、建て替えの間も籠もれる。始めた時に払う。
      const ch = chapelOf(g, s), to = chapelNext(g, s);
      if (!ch || to == null || !canAfford(g, s, 'chapel')) continue;
      const cost = CHAPEL_UPGRADE[to].cost;
      for (const k of Object.keys(cost) as (keyof Stock)[]) s.stock[k] -= cost[k] ?? 0;
      ch.upgrade = { to, progress: 0, supplied: true };
      return ch;
    }
    if (t === 'smithyup') {
      const sm = smithyOf(g, s);
      const cost = sm && upgradeReady(g, s, sm) ? SMITHY_UPGRADE[(sm.tier ?? 1) + 1] : undefined;
      if (!sm || !cost) continue;
      const to = (sm.tier ?? 1) + 1;
      // 始めた時に払う（払う前に鉄を武具に使われて、払えない増築が残り、ほかを何も建てなくなるのを防ぐ）。
      for (const k of Object.keys(cost) as (keyof Stock)[]) s.stock[k] -= cost[k] ?? 0;
      sm.upgrade = { to, progress: 0, supplied: true };
      return sm;
    }
    if (!canAfford(g, s, t)) continue;
    if (buildBlocker(g, s, t)) continue;
    const b = plan(g, s, t);
    if (b) return b;
    g.planFail.set(key, day);
    if (NEEDS_ROOM.has(t)) s.cramped = true;
  }
  return null;
}

function repairUrgency(s: Settlement, b: Building): number {
  let u = 1 - b.hp / b.maxHp;
  if (b.broken) u += 1;
  if (b.type === 'chapel') u += 1.5;
  // 内に残した石壁は、外の囲いの破れ目より後に直す。
  if ((isWall(b.type) && !innerWall(b, s)) || b.type === 'wallstub') u += 0.5;
  return u;
}

/** 修理に払う資材（町の壁の残りは石で直す。ほかは木材）。 */
export function repairRes(b: Building): Resource {
  return b.type === 'wallstub' ? 'stone' : 'wood';
}

/** 修理に要る資材の数（repairRes）。 */
export function repairCost(b: Building): number {
  const def = BUILD_DEFS[b.type];
  const full = (def.cost.wood ?? 0) + (def.cost.stone ?? 0) + (def.salvage?.stone ?? 0);
  return Math.max(1, Math.ceil(full * (1 - b.hp / b.maxHp) * 0.5));
}

// ---- 毎 tick ----

export function update(g: Game, dt: number): void {
  // 夕暮れに暗くなり始めたら、その日の篝火に薪をくべる（一日に一度）。
  kindleIfDue(g);
  // 開いたばかりの集落の墓地と最初の畑：1 フレームに一つ（Settlement.startPlans）。
  for (const s of g.settlements) {
    const t = s.startPlans?.shift();
    if (!t) continue;
    if (!s.startPlans!.length) s.startPlans = undefined;
    if (!s.fallen) {
      if (t === 'graveplot') ensureGraveplot(g, s);
      else if (!g.bOf(s).some((b) => b.type === 'farm')) plan(g, s, 'farm'); // 間に大工が縄を張っていれば足さない
    }
    break;
  }
  if (seasonOf(g.cal, g.clock.day) === 3) return;
  for (const b of g.farms()) {
    if (b.progress >= 1 && !b.broken && b.growth! < 1 && !g.world.blightSpot(b.x, b.y)) {
      // 手入れされていなくても、ゆっくり育つ。
      b.growth = Math.min(1, b.growth! + dt / 1400);
    }
  }
}

/** 篝火・見張り台の火籠一つが一晩に燃やす木材。 */
export const FIRE_FUEL = 1;

/** 夕暮れに薪をくべる火か（篝火と見張り台の火籠）。 */
function burnsFuel(b: Building): boolean {
  return b.type === 'brazier' || b.type === 'watchtower';
}

/** 篝火が燃えている頃か（夕暮れに暗くなり始めてから、夜明けに明るくなるまで）。 */
export function firesBurning(g: Game): boolean {
  return darkness(g.cal, g.clock) > 0;
}

/** 薪をくべる頃か（夕暮れに暗くなり始めてから夜の間。夜明けの薄暗がりは前の晩の薪で燃える）。 */
function fuelTime(g: Game): boolean {
  return g.night || (firesBurning(g) && g.clock.t >= dayLen(g.cal, g.clock.day) - 60);
}

/** 今日の篝火にまだ薪をくべていなければ、くべる（夕暮れに一度。時を飛ばす時も）。 */
export function kindleIfDue(g: Game): void {
  if (fuelTime(g) && g.settlements.some((s) => !s.fallen && s.fireDay !== g.clock.day)) onDusk(g);
}

/**
 * 夕暮れ（暗くなり始めた時）：篝火と見張り台の火籠に一晩分の薪をくべて火を入れる。柵の際の火（篝火と見張り台）から先に、木材が足りなければ残りは灯さない。
 * 家々の間の篝火は後回し（木材を家や修理に回すか、火に回すかのトレードオフ）。
 */
export function onDusk(g: Game): void {
  for (const s of g.settlements) {
    // 今日もうくべた集落は飛ばす（夜に新しくできた集落のために、ほかの集落へ二度くべない）。
    if (s.fallen || s.fireDay === g.clock.day) continue;
    s.fireDay = g.clock.day;
    // 壊れている火は今夜くべていない（夜のうちに直れば、その時にくべる）。
    for (const b of g.bOf(s)) if (burnsFuel(b) && !isStanding(b)) b.unlit = true;
    const fires = g.bOf(s).filter((b) => burnsFuel(b) && isStanding(b)).sort((a, b) => Number(!!a.amongHouses) - Number(!!b.amongHouses));
    for (const b of fires) feed(s, b);
  }
  nextLightFrame(g, true); // 灯らなくなった火を、すぐ灯りの一覧に反映する
}

/** 火に一晩分の薪をくべる。木材が足りなければ灯らない。 */
function feed(s: Settlement, b: Building): void {
  b.unlit = s.stock.wood < FIRE_FUEL;
  if (!b.unlit) s.stock.wood -= FIRE_FUEL;
}

/** 篝火・見張り台が建った・直った：夜ならその場で薪をくべて灯す（昼なら次の日暮れにくべる）。 */
export function kindle(g: Game, b: Building): void {
  if (!burnsFuel(b)) return;
  const s = g.settlement(b.sid);
  // 燃えている頃なら、その場でくべる。今夜もうくべてある火（壊れて直った）は、そのまま灯る（二度くべない）。
  // 今夜の薪をもうくべた集落なら、その場でくべる（まだなら、夕暮れの onDusk でほかの火と一緒にくべる）。
  if (fuelTime(g) && s) { if (s.fireDay === g.clock.day && b.unlit !== false) feed(s, b); }
  // 夜明けの薄暗がりに直った火は、今夜まで灯さない（薪をくべていないので）。
  else if (b.unlit !== false) b.unlit = firesBurning(g);
  nextLightFrame(g, true);
}

export function onDawn(g: Game): void {
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  if (winter) {
    for (const b of g.farms()) if (b.growth! > 0 && b.growth! < 1) b.growth = Math.max(0, b.growth! - 0.15);
    // 冬は実らないので、柵の線にかかる畑は刈り入れを待たずに取り払う。
    for (const b of g.farms().filter((o) => o.evict)) clearFarm(g, b, '冬が来たので、柵の線にかかる畑を取り払った。');
  }
}

/** 一度に崩れた時に崩れる音を鳴らす建物の数（土煙と崩れ落ちるエフェクトの数と同じ。renderer の BURST_MAX）。 */
const COLLAPSE_MAX = 8;

/**
 * 建物が崩れ落ちる音（木か石か）。いくつも一度に崩れた時は、数を限って少しずつずらして鳴らす。
 * 畑や墓地のような平らな物は崩れ落ちないので鳴らさない。
 */
export function collapseSound(g: Game, list: readonly Building[], volume = 1): void {
  let i = 0;
  for (const b of list) {
    if (b.type === 'farm' || b.type === 'graveplot') continue;
    if (i >= COLLAPSE_MAX) break;
    const c = BUILD_DEFS[b.type].cost;
    // 石を木と同じかそれより多く使う物（石壁・聖堂など）は石の音。
    g.play((c.stone ?? 0) > 0 && (c.stone ?? 0) >= (c.wood ?? 0) ? 'collapse_stone' : 'collapse_wood', b.x, b.y, volume, i * 0.14);
    i++;
  }
}

/** 個別シミュレーションによる破壊と、夜明けに抽象シミュレーションで決まった被害を区別する。 */
export function captureBreak(g: Game, b: Building, abstract: boolean): void {
  g.onCapture?.({ type: isGate(b.type) ? 'gateBroken' : 'buildingBroken', x: b.x, y: b.y, target: b.id, kind: b.type, sid: b.sid, abstract });
}

/** 建物に損害を与える。壊れたら true。 */
export function damageBuilding(g: Game, b: Building, amt: number): boolean {
  if (b.broken || b.maxHp >= 9000 || b.progress < 1) return false;
  b.hp = Math.max(0, b.hp - amt);
  if (b.hp <= 0) {
    const plugged = !!b.plug;
    b.broken = true;
    if (import.meta.env?.DEV) captureBreak(g, b, false);
    b.plug = undefined;
    g.navDirty = true;
    const name = nameOf(b);
    const s = g.settlement(b.sid);
    if (s && g.night) s.harmDay = g.clock.day;
    g.report(s, `${s && s.id !== g.homeSid ? s.name + 'の' : ''}${name}が破られた！`, 'bad', b.type === 'chapel' || b.type === 'house');
    g.play(isLine(b.type) ? 'wall_hit' : 'door_break', b.x, b.y, 1.3);
    collapseSound(g, [b]);
    // 壊れた家のまわりに焦げ跡が残る（日がたつと草が戻る）。
    if (!isLine(b.type)) scorch(g, b.x, b.y, Math.max(b.w, b.d) / 2 + 10);
    g.shake = Math.max(g.shake, 0.4);
    // 夜に破られたら、警鐘を鳴らす。
    Watch.onBroken(g, b, plugged);
    return true;
  }
  // 夜に外から叩かれている柵へ、夜番と見張りが寄る。
  if (g.night && (isWall(b.type) || b.type === 'wallstub')) (onStruck_ ??= Watch.onStruck)(g, b);
  return false;
}

/** 屍車・墓虫が毎フレーム柵を叩くたびに呼ぶので、ローカル変数にコピーする（循環 import なので、初回の呼び出し時にコピーする。AGENTS.md）。 */
let onStruck_: typeof Watch.onStruck | undefined;

/** 立っている建物のうち、標的になりうるもの。 */
export function standingOccupied(g: Game, s: Settlement): Building[] {
  return g.bOf(s).filter((b) => isStanding(b) && (b.occupants.length > 0 || isHall(b)));
}
