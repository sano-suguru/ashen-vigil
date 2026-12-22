import * as Eq from './equipment';
// 住民。欲求（満腹・体力・健康）、職業ごとの仕事、夜の籠城、出生と死。設計書 §6。
import type { Game, Shot, Strike } from './game';
import type { Corpse, Resident, Task, TaskKind, Building, Resource, Settlement, Remains, Gate as GatePos, NpcKnight, Undead, Stock } from './types';
import type { Job } from '../art/kinds';
import { dist as dist_, angleDiff, awayFrom } from '../core/math';
import { downAnimal, HUNT_PICK } from './wildlife';
import { findPath, cellCenter as cellCenter_, residentPassable as residentPassable_, standCell as standCell_, sameLand as sameLand_, wallBetween as wallBetween_, outward as outward_ } from '../world/nav';
/** 見張りが毎フレーム近くのアンデッドごとに呼ぶので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。 */
const wallBetween = wallBetween_, residentPassable = residentPassable_, outward = outward_;
// 重いループ（木選び・夜明けの若木のテスト）で使う物は、ローカル変数にコピーしておく（AGENTS.md「テストを書く時」）。
const dist = dist_, cellCenter = cellCenter_, standCell = standCell_, sameLand = sameLand_, inRing = inRing_;
const mendRate = mendRate_;
const footprint = footprint_, isGate = isGate_, isWall = isWall_, wallLv = wallLv_;
import * as Gate from './gate';
import * as Holy from './holy';
import * as Brawl from './brawl';
import { BUILD_DEFS, isStanding, isRemnant, isWall as isWall_, isGate as isGate_, nameOf, chapelTier, setChapelTier, STONE_CHAPEL, CHAPEL_UPGRADE } from './buildings';
import { clearStep, clearable, stoneShort, CLEAR_TAKE } from './fallen';
import { chooseConstruction, repairCost, repairRes } from './village';
import { chapelOf, hallOf, inRing as inRing_ } from './settlement';
import { dayLen, seasonOf, seasonDays, mendRate as mendRate_ } from './time';
import { Rng } from '../core/rng';
import { workMul, winterHunger, KIND_JOB, localLines } from './character';
import { pickLine, perilLines, JOB_NAMES, personLabel } from './lines';
import { captureHit, damageUndead, strikeArmor, torchBlow, strikeWith, guardsFrom, dazeFoe, crowedCorpse as crowedCorpse_, lowCrows as lowCrows_, hasFlock as hasFlock_, CROW as CROW_ } from './undead';
import { RING_R, RAID_RANGE, FIELD_R as FIELD_R_, OLD_AGE_MIN, OLD_AGE_MAX, WATCH_RETREAT as WATCH_RETREAT_, STAND as STAND_, CELL as CELL_, BEAST_SLAIN, GUARD_FROM, FENCE_WORK } from './constants';
/** 夜番（と警鐘で起きた大人）が聖堂へ退く体力（重いループで使うのでローカル変数にコピーする）。 */
const WATCH_RETREAT = WATCH_RETREAT_;
const CELL = CELL_;
const STAND = STAND_;
// 守り手ごとに毎フレーム呼ぶので、ローカル変数にコピーする（brawl.ts は undead.ts を import するので、使う時にコピーする）。
let aimScoreL: typeof Brawl.aimScore | undefined, approachL: typeof Brawl.approach | undefined;
const aimScore: typeof Brawl.aimScore = (g, u, me, sk, cur, d) => (aimScoreL ??= Brawl.aimScore)(g, u, me, sk, cur, d);
const approach: typeof Brawl.approach = (u, me, sk, o, reach) => (approachL ??= Brawl.approach)(u, me, sk, o, reach);
let matesL: typeof Brawl.matesNear | undefined, gapL: typeof Brawl.swingGap | undefined;
const matesNear: typeof Brawl.matesNear = (g, s, u, me, R) => (matesL ??= Brawl.matesNear)(g, s, u, me, R);
const swingGap: typeof Brawl.swingGap = (b, sk, hurt) => (gapL ??= Brawl.swingGap)(b, sk, hurt);
let dodgeL: { answer: typeof Brawl.answerTell; step: typeof Brawl.stepDodge; braced: typeof Brawl.braced; torch: typeof Brawl.torchHand } | undefined;
const dodgeB = () => (dodgeL ??= { answer: Brawl.answerTell, step: Brawl.stepDodge, braced: Brawl.braced, torch: Brawl.torchHand });

/**
 * 主人公が、守り手の立つ所（持ち場か前線）のそばの地面で戦っている（夜の守り手が踏みとどまる。§44）。
 * 守り手が今いる所でなく立つ所で測る（聖堂へ退く途中で主人公に近づいて引き返し、持ち場へ戻る途中で離れてまた退く、を繰り返さないように）。
 */
function rallied(g: Game, at: { x: number; y: number }): boolean {
  const k = g.body;
  if (g.heroFightT <= 0 || k.dead || k.inside != null || bodyAloft(g) || !g.night) return false;
  const near = (x: number, y: number): boolean => Math.abs(x - at.x) < STAND.r && Math.hypot(x - at.x, y - at.y) < STAND.r;
  return near(k.x, k.y) && near(g.heroFightX, g.heroFightY);
}
/** 敵の高さに届くか（height.ts）。守り手ごとに敵の数だけ呼ぶのでローカル変数にコピーする。 */
const hits = hits_, W_FOOT = W_FOOT_, W_BOW = W_BOW_, W_HUNT = W_HUNT_, bodyLevel = bodyLevel_, H_GROUND = H_GROUND_, bodyAloft = bodyAloft_;
// 毎フレーム住民ごとに使うので、ローカル変数にコピーする（AGENTS.md：Vitest で import した値の参照が遅くならないように）。
const FIELD_R = FIELD_R_;
// undead.ts とは循環 import で、import した時点ではまだ値がないので、初回の呼び出し時にローカル変数にコピーする。
let crowedCorpseL: typeof crowedCorpse_ | undefined, lowCrowsL: typeof lowCrows_ | undefined, crowR = 0;
const crowedCorpse: typeof crowedCorpse_ = (g, x, y, pad, skip) => (crowedCorpseL ??= crowedCorpse_)(g, x, y, pad, skip);
const lowCrows: typeof lowCrows_ = (g, c) => (lowCrowsL ??= lowCrows_)(g, c);
let hasFlockL: typeof hasFlock_ | undefined;
const hasFlock: typeof hasFlock_ = (g, c) => (hasFlockL ??= hasFlock_)(g, c);
const crowRing = (): number => crowR || (crowR = CROW_.r);
let arrowLowL = 0;
const arrowLow = (): number => arrowLowL || (arrowLowL = Watch.ARROW_LOW);
// 前線の持ち場（watch.ts）。夜番ごとに毎フレーム呼ぶのでローカル変数にコピーする（循環 import なので、初回の呼び出し時にコピーする）。
let frontPostL: typeof Watch.frontPost | undefined, alarmOfL: typeof Watch.alarmOf | undefined, wPostOfL: typeof Watch.postOf | undefined;
const frontPost: typeof Watch.frontPost = (g, s, r) => (frontPostL ??= Watch.frontPost)(g, s, r);
const alarmOf: typeof Watch.alarmOf = (g, s) => (alarmOfL ??= Watch.alarmOf)(g, s);
const watchPostOf: typeof Watch.postOf = (g, s, r) => (wPostOfL ??= Watch.postOf)(g, s, r);
// 倒れた者を起こしに行く（downed.ts）・高い所にいるか（watch.ts）。住民ごとに毎フレーム呼ぶのでローカル変数にコピーする（循環 import なので、初回の呼び出し時にコピーする）。
let rescueOfL: typeof Downed.rescueOf | undefined, tendL: typeof Downed.tend | undefined, claimL: typeof Downed.claim | undefined, aloftFn: typeof Watch.aloft | undefined;
const rescueOf: typeof Downed.rescueOf = (g, r) => (rescueOfL ??= Downed.rescueOf)(g, r);
const tendDown: typeof Downed.tend = (g, r, w, dt) => (tendL ??= Downed.tend)(g, r, w, dt);
const claimDown: typeof Downed.claim = (d, rid) => (claimL ??= Downed.claim)(d, rid);
const aloftL: typeof Watch.aloft = (g, r) => (aloftFn ??= Watch.aloft)(g, r);
// 打って出た者の立つ所（sortie.ts。循環 import なので、初回の呼び出し時にコピーする）。
let fenceLvL: typeof Sortie.fenceLv | undefined;
const fenceLv: typeof Sortie.fenceLv = (g, s) => (fenceLvL ??= Sortie.fenceLv)(g, s);
let followSpotL: typeof Sortie.followSpot | undefined;
const followSpot: typeof Sortie.followSpot = (g, s, r) => (followSpotL ??= Sortie.followSpot)(g, s, r);
// 警鐘の破れ目の立つ所（watch.ts。守り手ごとに毎フレーム呼ぶのでローカル変数にコピーする。循環 import なので、初回の呼び出し時にコピーする）。
let standAtL: typeof Watch.standAt | undefined;
const watchStandAt: typeof Watch.standAt = (g, x, y) => (standAtL ??= Watch.standAt)(g, x, y);
let climbsAtFrontL: typeof Watch.climbsAtFront | undefined;
const climbsAtFront: typeof Watch.climbsAtFront = (g, s, r) => (climbsAtFrontL ??= Watch.climbsAtFront)(g, s, r);
import { footprint as footprint_ } from './footprint';
import { ringLv, wallLv as wallLv_, rimAt as rimAt_, reachR as reachR_, rimPoint, insideRim as insideRim_ } from './ring';
// 守り手ごとに毎フレーム使うのでローカル変数にコピーする（AGENTS.md）。
const rimAt = rimAt_, reachR = reachR_, insideRim = insideRim_;
import * as Village from './village';
import { lightAt } from './light';
import { forgeWork, smithy, smithyTier, SMITHY_UPGRADE, SMITHY_UPGRADE_WORK } from './expedition';
import * as Funeral from './funeral';
import { knightBody as knightBody_, outdoorsOf as outdoorsOf_, npcAfoot as npcAfoot_ } from './whereabouts';
import { sourceUp } from './miasma';
import * as Miasma from './miasma';
import { memoryLines, SICK_LINES, pickFresh } from './records';
import * as Hero from './hero';
import { COMBO as COMBO_, CHAIN as CHAIN_, STAMINA as STAMINA_, armsOf as armsOf_, bodyOf as bodyOf_, chainGap as chainGap_, nextStep as nextStep_, recover as recover_, fresh as fresh_, spend as spend_, dodgeSafe as dodgeSafe_, HIT as HIT_, GUARD_BITE as GUARD_BITE_, type ComboStep } from './arms';
// 守り手ごとに毎フレーム使うので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。
const HIT = HIT_, GUARD_BITE = GUARD_BITE_, COMBO = COMBO_, CHAIN = CHAIN_, STAMINA = STAMINA_, armsOf = armsOf_, bodyOf = bodyOf_, chainGap = chainGap_, nextStep = nextStep_, recover = recover_, fresh = fresh_, spend = spend_, dodgeSafe = dodgeSafe_;
/** その住民のスタミナの上限（主人公と同じ体。§44）。 */
const staminaOf = (r: Resident): number => bodyOf(r.job, r.age).stamina;
import { swornCount } from './oath';
import * as Jobs from './jobs';
import * as Events from './events';
import { yieldMul, practice, skill as skillOf, JOB_SKILL } from './skills';
import * as Kin from './kin';
import * as Werewolf from './werewolf';
import * as Watch from './watch';
import * as Hedge from './hedge';
import * as Downed from './downed';
import * as Sortie from './sortie';
import { capOf } from './downed';
import * as Height from './height';
import { hits as hits_, W_FOOT as W_FOOT_, W_BOW as W_BOW_, W_HUNT as W_HUNT_, bodyLevel as bodyLevel_, H_GROUND as H_GROUND_, bodyAloft as bodyAloft_ } from './height';
import * as Motion from './motion';
import { WORK_RATE as WORK_RATE_, BEAT as BEAT_, beatHit as beatHit_, struckSpan as struckSpan_, prayChime as prayChime_, BOW_DRAW as BOW_DRAW_, DROP_WIND as DROP_WIND_ } from './beat';
import { tally } from './tally';
import * as Keepsakes from './keepsakes';
import { hordeDay, hordeEvening, hordeLines } from './horde';
import * as Wx from './weather';
/** 木を切る・石を割る間の拍子の進み（重いループで import した値を直接使わないよう、ローカル変数にコピーする）。 */
const WORK_RATE = WORK_RATE_, BEAT = BEAT_, beatHit = beatHit_, struckSpan = struckSpan_, prayChime = prayChime_;
/** 人の居場所（whereabouts.ts）。住民ごとに毎フレーム呼ぶので、ローカル変数にコピーする。 */
const knightBody = knightBody_, outdoorsOf = outdoorsOf_, npcAfoot = npcAfoot_;

/** 仕事の場に着いて手を動かし始める。拍子を振り上げる所から回す（着いた途端に打ったり、振り上げたまま仕上がったりしない）。 */
function beginWork(r: Resident, t: NonNullable<Resident['task']>): void {
  t.phase = 1;
  t.t = 0;
  r.anim = 0;
}

/** 働く拍子を rate で進める。道具が当たった刻みなら、前に当たってから（一振り目は振り始めてから）の秒を、ほかは 0 を返す。 */
function strike(r: Resident, dt: number, rate: number): number {
  const prev = r.anim;
  r.anim += dt * rate;
  return struckSpan(prev, r.anim) / rate;
}

/** need 秒を越えた後の、最初に道具が当たった刻みか（物は当たった時に出る）。拍子がどうずれても、一振り分を越えて待たない。 */
function struckDone(t: { t: number }, need: number, hit: number, rate: number): boolean {
  return t.t >= need && (hit > 0 || t.t >= need + BEAT / rate);
}

/** 住民の集落（旅の途中なら undefined）。 */
export function sOf(g: Game, r: Resident): Settlement | undefined {
  return r.sid >= 0 ? g.settlement(r.sid) : undefined;
}

const SPEED = { adult: 30, child: 27 };
const WORK_RANGE = 460;

function speedOf(r: Resident): number {
  const base = r.age < 15 ? SPEED.child : SPEED.adult;
  const hurt = r.hp < 40 ? 0.7 : 1;
  // 感染すると歩みが少し遅い（設計書 §19）。
  const sick = r.infectedDay != null ? 0.85 : 1;
  return base * hurt * sick * (r.task?.kind === 'flee' ? 1.5 : 1);
}

/** 感染した人の仕事の取れ高（設計書 §19）。 */
function sickMul(r: Resident): number {
  return r.infectedDay != null ? 0.75 : 1;
}

/**
 * 仕事を与える。行き先は、いつも人が立てる場所にする（建物の中や柵の上なら、そばの立てる所へずらす。設計書 §31）。
 */
export function setTask(g: Game, r: Resident, kind: TaskKind, x: number, y: number, targetId = -1): Task {
  const p = standPoint(g, x, y);
  r.task = { kind, phase: 0, t: 0, targetId, x: p.x, y: p.y };
  r.path = [];
  r.pathFor = '';
  return r.task;
}

/** 住民が立てる場所か。 */
export function canStand(g: Game, x: number, y: number): boolean {
  return residentPassable(g.world, g.world.cellOf(x, y));
}

export function moveFriendly(g: Game, r: Resident, dx: number, dy: number, dt = 0): void {
  const w = g.world;
  // 水の中では足が重い。
  const foot = w.cellOf(r.x, r.y), dry = w.water.dry;
  const sp = dry[foot] ? 1 : w.wadeSpeed(r.x, r.y);
  dx *= sp; dy *= sp;
  // 足元に建物が建って閉じ込められた時は、外へ出られるようにする。行き先へ向かったままだと塞がったマスを歩き続け、
  // 増水した川を渡り切ってしまうので、いちばん近い立てるマスへ向きを変える。
  const trapped = !residentPassable(w, foot);
  if (trapped) { const o = outward(w, r.x, r.y, dx, dy); if (o) [dx, dy] = o; } // 近くに立てるマスがなければ、行き先へ向かって出る
  // 閉じた門に突き当たったら、開けてもらう（設計書 §31）。
  if (dt > 0) Gate.knockAhead(g, r.x, r.y, dx, dy, dt);
  const x0 = r.x, y0 = r.y;
  let wet = false; // 水際で止められた（壁ではなく）
  // 通行を調べたマスが確実に陸なら、水の深さも 0。横に動いた後の位置から縦を調べる。
  if (dx !== 0) {
    const x = r.x + dx, k = w.cellOf(x, r.y);
    if (trapped || residentPassable(w, k)) {
      if (trapped || dry[k] || w.canWade(r.x, r.y, x, r.y)) r.x = x;
      else wet = true;
    }
  }
  if (dy !== 0) {
    const y = r.y + dy, k = w.cellOf(r.x, y);
    if (trapped || residentPassable(w, k)) {
      if (trapped || dry[k] || w.canWade(r.x, r.y, r.x, y)) r.y = y;
      else wet = true;
    }
  }
  // 水際で止められたら、水際に沿って進む（world.shoreSlide）。
  if (wet && r.x === x0 && r.y === y0) {
    const s = w.shoreSlide(r.x, r.y, dx, dy);
    if (s && residentPassable(w, w.cellOf(s.x, s.y))) { r.x = s.x; r.y = s.y; }
  }
}

/**
 * 動く的（獲物・屍者など）へ歩く時、的が少し動いただけなら、求めた経路をそのまま使う。
 * 経路を求めた時の行き先から、残りの道のりの 4 分の 1（最低 16）より動いていなければ求め直さない。
 * 地面が変わった（建物が建った・壊れた）時と、経路を求め直すよう消された時は求め直す。
 */
function keepPath(g: Game, pathFor: string | undefined, x: number, y: number, d: number): boolean {
  if (!pathFor) return false;
  const p = pathFor.split(',');
  if (p.length !== 3 || Number(p[2]) !== g.world.navVersion) return false;
  return dist(Number(p[0]), Number(p[1]), x, y) < Math.max(16, d / 4);
}

/**
 * 住民の経路探索で、昼の 1 フレームに調べてよいマスの数（Game.pathBudget。Game.update が毎フレーム満たす。夜は限らない）。朝に何人もが一斉に仕事へ
 * 向かう時など、経路探索が1 フレームに重なると重いので、使い切ったら残りの人は次のフレームで経路を求める。
 */
export const PATH_BUDGET = 6000;
/** 量を使い切ったフレームに、経路のない住民が待つフレーム数の上限。これより長く待った人は、量がなくても経路を求める。 */
export const PATH_WAIT_MAX = 3;
/** findPath が調べたマスの数を受け取るオブジェクト（使い回す）。 */
const searched = { nodes: 0 };

/** これだけの秒数、行き先へ近づけなければ、その仕事を諦める（設計書 §31）。 */
export const GIVE_UP_SEC = 12;

/** 諦めた歩みの数（仕事の種類ごと。仕事のない歩みは「なし」）。数値を見るツール（tools/sim/walk.ts）のためだけに数え、ゲームは読まない。 */
export const giveUps: Record<string, number> = {};

/** walkTo が諦めた住民（仕事のない歩みで諦めたかを、呼ぶ側が知るため。tookGiveUp で読んで消す。walkTo を呼ぶたびに消すので、読まない呼ぶ側のフラグは残らない）。 */
const gaveUp = new WeakSet<Resident>();

/** 直前の walkTo が、近づけずに諦めたか（読んだら消す）。 */
function tookGiveUp(r: Resident): boolean {
  return gaveUp.delete(r);
}

/** 歩みの記録（保存しない。読み込み直せば数え直す）。 */
interface WalkMem {
  task: Task | null;
  tx: number;
  ty: number;
  /** 目的地と地面が変わらない間は経路のキーを毎歩作り直さない。 */
  keyX: number;
  keyY: number;
  keyNav: number;
  key: string;
  /** これまでで一番近づいた距離と、一番短かった残りの経路。 */
  best: number;
  bestLen: number;
  /** 一番短かった残りの経路を記録した時の地面のバージョン。地面が変われば経路を求め直すので、記録を新しい経路に合わせる。 */
  nav: number;
  /** 近づけないまま過ぎた秒数。 */
  t: number;
}
const walkMem = new WeakMap<Resident, WalkMem>();

/**
 * 人が立てる場所。(x, y) に立てればそのまま、立てなければ（建物の中・柵の上など）そばの一番近い立てるマスの中心。
 * そばに立てる所がなければ (x, y) のまま（歩いても着けず、時間切れで諦める）。設計書 §31。
 */
export function standPoint(g: Game, x: number, y: number): { x: number; y: number } {
  const k = standCell(g.world, x, y);
  if (k === g.world.cellOf(x, y)) return { x, y };
  return k >= 0 ? cellCenter(k) : { x, y };
}

/** 建物の「立つ所」：戸口の前の歩ける一点。ここに着いてから enter で中に入る（戸口へ移す）。 */
export function doorSpot(g: Game, b: Building): { x: number; y: number } {
  return standPoint(g, b.doorX, b.doorY);
}

/** 建物の立つ所へ歩く。着いたら true。 */
export function walkToDoor(g: Game, r: Resident, b: Building, dt: number, near = 4): boolean {
  const p = doorSpot(g, b);
  return walkTo(g, r, p.x, p.y, dt, near);
}

/** 決まった場所（持ち場・亡骸のそばなど）の、立てる所へ歩く。着いたら true。 */
export function walkToSpot(g: Game, r: Resident, x: number, y: number, dt: number, near = 4): boolean {
  const p = standPoint(g, x, y);
  return walkTo(g, r, p.x, p.y, dt, near);
}

/**
 * 目的地へ歩く。着いたら true。行き先は、呼ぶ側が人の立てる場所で渡す（standPoint・doorSpot。設計書 §31）。
 * 建物や柵はすり抜けない。長く（GIVE_UP_SEC 秒）近づけなければ、仕事を諦めて（r.task を空にして）false を返す。
 * knock：閉じた門に突き当たったら開けてもらう（既定）。夜に柵の外の敵へ向かう見張りは開けさせない（§31）。
 */
export function walkTo(g: Game, r: Resident, x: number, y: number, dt: number, near = 4, knock = true, maxNodes = 30000): boolean {
  g.walkNodes = 0;
  g.walkNoPath = false;
  gaveUp.delete(r);
  const d = dist(r.x, r.y, x, y);
  if (d <= near) {
    r.moving = false;
    walkMem.delete(r);
    g.pathWaits.delete(r.id);
    return true;
  }
  const w = g.world;
  const kx = Math.round(x), ky = Math.round(y);
  let m = walkMem.get(r);
  if (!m || m.task !== r.task || dist(m.tx, m.ty, x, y) > 16) {
    m = {
      task: r.task, tx: x, ty: y, best: d, bestLen: Infinity, nav: w.navVersion, t: 0,
      keyX: kx, keyY: ky, keyNav: w.navVersion, key: `${kx},${ky},${w.navVersion}`,
    };
    walkMem.set(r, m);
    g.pathWaits.delete(r.id); // 行き先が変わった：前の待ちを持ち越さない
  } else if (m.keyX !== kx || m.keyY !== ky || m.keyNav !== w.navVersion) {
    m.keyX = kx;
    m.keyY = ky;
    m.keyNav = w.navVersion;
    m.key = `${kx},${ky},${w.navVersion}`;
  }
  const key = m.key;
  // 経路探索の量を待って、前の経路の続きを歩いている（進みは測らない。短い残りの経路で測ると、次に求める回り道で進めなくなる）。
  let wait = false;
  if (r.pathFor !== key && !keepPath(g, r.pathFor, x, y, d)) {
    // このフレームの経路探索の量を使い切っていたら、経路は次のフレームで求める。前の経路があれば、その続きを歩いて待つ（地面が変わるたびに
    // 皆がそろって立ち止まらないように）。経路のない人はその場で待つ（近づけない時間には数えない）。
    // 毎フレーム同じ人が先に量を使うので、何フレームか待った人は、量がなくても求める（いつまでも待たせない）。
    // 夜は量を限らない（夜襲の最中に守り手が経路を待って固まらないように。夜の重い歩は住民の経路探索ではない）。
    if (g.pathBudget <= 0 && !g.night) {
      // 待ち始めたフレームから数える（行き先によらず。毎フレーム walkTo に来ない人・動く的を追う人も、いつまでも待たない）。
      // 経路を求めたら（または夜明けに）消す。
      let since = g.pathWaits.get(r.id);
      if (since == null) g.pathWaits.set(r.id, (since = g.frame));
      // 待ちすぎた人は量がなくても求めるが、1 フレームに一人まで（待ちすぎた人がそろって同じフレームに求めないように）。
      if (g.frame - since < PATH_WAIT_MAX || g.pathForced === g.frame) wait = true;
      else g.pathForced = g.frame;
    }
    // 前の経路の続きを歩いて待つのは、行き先が同じで地面のバージョンだけが変わった時（行き先が変わったら、前の経路は別の所へ向かう）。
    if (wait && (!r.path.length || !r.pathFor?.startsWith(key.slice(0, key.lastIndexOf(',') + 1)))) {
      // 待つ間も「止まった」とはしない（r.moving を変えない。止まったら荷を納める人などが、その場で納めないように）。
      return false;
    }
    if (!wait) {
      g.pathWaits.delete(r.id);
      r.pathFor = key;
      const p = findPath(w, r.x, r.y, x, y, -1, maxNodes, searched);
      g.pathBudget -= searched.nodes;
      g.walkNodes = searched.nodes;
      g.walkNoPath = !p;
      r.path = p ?? [];
      r.pathFail = p ? 0 : 1;
      // 地面が変わって求め直した経路は、前の経路より長いことがある（回り道）。数え直しはせず、新しい経路の長さから進みを測る。
      if (m.nav !== w.navVersion) { m.nav = w.navVersion; m.bestLen = p && p.length ? p.length : Infinity; }
    }
  }
  let tx = x, ty = y;
  while (r.path.length) {
    const c = cellCenter(r.path[0]);
    if (dist(r.x, r.y, c.x, c.y) < 3) r.path.shift();
    else { tx = c.x; ty = c.y; break; }
  }
  // 近づいているか。残りの経路が短くなるか、行き先に近づけば、進んでいる。
  if (wait) {
    // 量を待つ間は測らない。
  } else if (d < m.best - 2 || (r.path.length && r.path.length < m.bestLen)) {
    m.best = Math.min(m.best, d);
    if (r.path.length) m.bestLen = Math.min(m.bestLen, r.path.length);
    m.t = 0;
  } else {
    m.t += dt;
    if (m.t > GIVE_UP_SEC) {
      quitWalk(r, m);
      r.path = [];
      r.pathFor = '';
      r.pathFail = 0;
      return false;
    }
  }
  const sp = speedOf(r) * dt * w.walkMul(r.x, r.y);
  const dx = tx - r.x, dy = ty - r.y;
  const l = Math.hypot(dx, dy) || 1;
  const step = Math.min(sp, l);
  const ox = r.x, oy = r.y;
  moveFriendly(g, r, (dx / l) * step, (dy / l) * step, knock ? dt : 0);
  const moved = Math.hypot(r.x - ox, r.y - oy) > step * 0.4;
  if (!moved && Gate.gateAhead(g, r.x, r.y, dx, dy)) {
    // 閉じた門の前：開けてもらうのを待つ（開けさせない歩き方なら、ここで止まる）。経路は閉じた門を通るので、
    // 求め直しても同じ経路になる。求め直さない。
  } else if (!moved) {
    // 角に引っかかったら、いまのマスの中心へ寄ってから経路を求め直す。
    const c = cellCenter(w.cellOf(r.x, r.y));
    const cx = c.x - r.x, cy = c.y - r.y, cl = Math.hypot(cx, cy);
    if (cl > 0.5) { r.x += (cx / cl) * Math.min(step, cl); r.y += (cy / cl) * Math.min(step, cl); }
    // 経路が見つからなかった後は求め直さず、数えるだけにする（また見つからず、重いだけ）。
    if (r.pathFail) r.pathFail++;
    else r.pathFor = '';
  }
  r.moving = true;
  // 歩き出したら働く姿をやめる（夕暮れの帰り道・夜番の持ち場へ、斧を振る姿のまま歩かないように）。
  if (r.state === 'work') r.state = 'walk';
  // 構えの途中（溜め・弓を引く間）で歩き出したら、構えを解く（夜明けの帰り道・深手で退く道・日暮れの帰り道を、構えた姿のまま歩かないように）。
  //   戦う所は構えている間は歩かせないので、戦いの最中の姿は変わらない。打った後の振り抜き（strikeT）は、下がりながらでも描く。
  if (r.attackT > 0) {
    r.attackT = 0;
    if (r.state === 'fight') r.state = 'walk';
  }
  r.anim += dt * 6;
  if (dx || dy) r.heading = Math.atan2(dy, dx);
  // 経路が見つからず、まっすぐ歩いても進めない時は、着いたことにはしない（§31）。仕事のある人は、ほかの時と同じく長く近づけなければ
  //   諦める（すぐ諦めると、選び直した仕事もまた着けず、選び直しと経路探索が何フレームかごとに続く）。仕事のない歩み（見張りの持ち場へ・
  //   手負いが聖堂へ退く・旅人が聖堂へ逃げる）は、すぐ近づけずに諦めたことにして知らせ、呼ぶ側はその場で立つ。経路は求め直さない（pathFor と pathFail を残す）。
  //   同じ行き先と地面のうちは、また探しても見つからず、重いだけ。諦めた数は、最初の一度だけ数える（数えたら pathFail を一つ進める）。
  if ((r.pathFail ?? 0) > 3 && d > 30 && !r.task) {
    const first = r.pathFail === 4;
    if (first) r.pathFail!++;
    quitWalk(r, m, first);
    return false;
  }
  return false;
}

/** 近づけずに諦める：呼ぶ側に知らせ（tookGiveUp）、仕事を空にする。 */
function quitWalk(r: Resident, m: WalkMem, count = true): void {
  if (count) {
    const kind = m.task?.kind ?? 'なし';
    giveUps[kind] = (giveUps[kind] ?? 0) + 1;
  }
  gaveUp.add(r);
  walkMem.delete(r);
  if (r.task === m.task) r.task = null;
  r.moving = false;
}

export function enter(g: Game, r: Resident, b: Building): void {
  if (r.inside === b.id) return;
  leave(g, r);
  r.inside = b.id;
  if (!b.occupants.includes(r.id)) b.occupants.push(r.id);
  r.x = b.doorX;
  r.y = b.doorY;
  r.moving = false;
  r.state = 'inside';
  g.flowDirty = true;
}

export function leave(g: Game, r: Resident): void {
  if (r.inside == null) return;
  const b = g.building(r.inside);
  if (b) {
    b.occupants = b.occupants.filter((id) => id !== r.id);
    r.x = b.doorX + g.rng.range(-4, 4);
    r.y = b.doorY + 3;
  }
  r.inside = null;
  r.state = 'idle';
  g.flowDirty = true;
}

/** 夜を過ごす建物。家が壊れていれば聖堂。 */
export function shelterOf(g: Game, r: Resident, s = sOf(g, r)): Building | undefined {
  if (!s) return undefined;
  const home = g.building(r.homeId);
  if (home && isStanding(home) && home.sid === s.id) return home;
  return hallOf(g, s) ?? g.bOf(s).find((b) => isStanding(b) && (b.type === 'house' || b.type === 'storehouse'));
}

function storeFor(g: Game, r: Resident): Building | undefined {
  const s = sOf(g, r);
  return s ? g.nearestStore(s, r.x, r.y) : undefined;
}

/** 刈り入れた瞬間：刈った穂が舞い、乾いた音がする（設計書 §41）。 */
export function harvestFx(g: Game, x: number, y: number): void {
  for (let i = 0; i < 4; i++) g.addFx({ kind: 'chips', x: x + (i - 1.5) * 8, y: y + ((i * 7) % 5) - 2, z: 4, life: 0.8, color: 'straw', angle: i * 1.6 });
  g.play('pick_up', x, y, 0.35);
}

export function say(_g: Game, r: Resident, text: string): void {
  r.sayText = text;
  r.sayT = 4.5;
}

// ---- 毎 tick ----

export function update(g: Game, dt: number): void {
  if (g.watchMove.length) moveForAlarm(g);
  // 住民を一巡する間は時計が進まない。鐘で早く籠もる時刻かどうかも先に調べる。
  const dl = dayLen(g.cal, g.clock.day), night = g.night;
  const bellTime = g.clock.t > dl - 70;
  const evening = !night && g.clock.t > dl - 35;
  // 大群の日の午後（子どもを家に入れる。§33 の 29）。繰り返しの前に一度だけ見る。
  const hordeEve = hordeEvening(g);
  // 大群の日は、見張りは日暮れの 100 秒前に持ち場へ、大人は 70 秒前に籠もり始める（鐘を鳴らした日と同じ早さ）。
  const hordeToday = !night && hordeDay(g);
  const hero = g.heroRid;
  // 倒れ伏した者がいるか（いなければ、起こしに行くかを住民ごとに見ない。§45）。
  const downed = !!g.body.down || g.downedResidents.length > 0;
  for (const r of g.residents) {
    if (!r.alive || r.trip) continue;
    // 吹き出しの残りは、下で動かさない人（主人公・騎士・獣の姿・眠っている人狼）でも減らす。残すと出たままになる。
    if (r.sayT > 0) { r.sayT -= dt; if (r.sayT <= 0) r.sayText = null; }
    if (r.sid < 0 || r.id === hero || !g.detailed.has(r.sid)) continue;
    // 聖都の住民は、区画ごとに動かし、聖都の暮らし（holy.ts）で動く（設計書 §56）。獣の姿・眠り・倒れ伏しは、ほかの住民と同じく下で扱う。
    if (r.role != null && !Holy.live(g, r)) continue;
    // 獣の姿で外にいる人狼は、獣の体（undead.ts）が動く。夜明けに倒れて眠っている間は動かない（werewolf.ts。設計書 §28）。
    if (r.beast != null) continue;
    if (r.slumberT != null) { needs(g, r, dt); r.state = 'sleep'; continue; }
    // NPC の騎士は体（npc.ts）が動く。腹は減り、昼に蓄えから食べる（§29）。
    if (r.job === 'knight') { needs(g, r, dt); if (r.alive) eatFromStock(g, r); continue; }
    needs(g, r, dt);
    if (!r.alive) continue;
    r.hurtT = Math.max(0, r.hurtT - dt);
    // 倒れ伏している間は動かない（血・呼ぶ声・起こされるのは downed.ts。§45）。
    if (r.down) {
      r.moving = false; r.state = 'idle'; r.task = null; r.dodge = undefined;
      continue;
    }
    if (r.role != null) { Holy.step(g, r, dt); continue; }
    r.cooldown = Math.max(0, r.cooldown - dt);
    if (r.stamina != null) recover(r, staminaOf(r), dt, dodgeB().braced(g, { kind: 'resident', id: r.id, x: r.x, y: r.y }) ? STAMINA.guard : 1);
    // 跳び退いている間は、ほかに何もしない（主人公の回避と同じ。§44）。
    if (r.dodge) { dodgeB().step(g, r, dt, (x, y) => canStand(g, x, y)); r.moving = false; r.state = 'fight'; continue; }
    if (r.strikeT != null && r.strikeT < 9) r.strikeT += dt;
    // 主人公の近くで、ときどきつぶやく。
    r.thinkT -= dt;
    if (r.thinkT <= 0) {
      r.thinkT = g.rng.range(18, 45);
      // 主人公の近くで、一度に一人だけ話す。
      const near = r.inside == null && dist(r.x, r.y, g.body.x, g.body.y) < 170;
      if (near && !talkingNearby(g, r)) say(g, r, lineFor(g, r));
    }

    // 手当てを受けている間は、立ち止まって手当てする者の方を向く（§40）。
    const hb = r.inside == null ? heldBy(g, r) : null;
    if (hb) { r.moving = false; r.state = 'idle'; faceToward(r, hb.x, hb.y); continue; }
    // 倒れた者がそばにいて、敵が近くにいなければ、起こしに行く（§45）。
    if (downed && rescue(g, r, dt)) continue;
    else if (g.rescuers.size) g.rescuers.delete(r.id);
    // 鐘つきが鐘を鳴らした集落では、皆が早めに籠もる（§26 G）。大群の日は、午後のうちに子どもを家に入れる（§33 の 29）。
    const ev = evening || (bellTime && Jobs.belled(g, sOf(g, r))) || (r.age < 15 && hordeEve)
      || (hordeToday && g.clock.t > dl - (r.job === 'watchman' ? 100 : 70));
    if (r.job === 'watchman' && r.age >= 15) {
      if (watchman(g, r, dt, ev)) continue;
    }
    // 夜番（§36）：日暮れの鐘から持ち場へ。昨夜の夜番は朝のうち眠る。夜番を終えた者は、高い所から降りてから。
    if ((night || ev) && nightWatch(g, r, dt)) continue;
    if (g.watchPerch.size && climbDown(g, r, dt)) continue;
    if (!night && !ev && sleepAfterWatch(g, r, dt)) continue;
    if (night || ev) {
      nightBehaviour(g, r, dt);
      continue;
    }
    dayBehaviour(g, r, dt);
  }
}

// つぶやく時だけ探索する。更新ループの全員分、コールバック用に r を保持しないようにする。
function talkingNearby(g: Game, r: Resident): boolean {
  return g.residents.some((o) => o !== r && o.alive && o.sayT > 0 && dist(o.x, o.y, r.x, r.y) < 260);
}

/** 住民の一言：感染・実際に起きたこと（シャッフルバッグ）・その時の様子から（設計書 §19）。 */
export function lineFor(g: Game, r: Resident): string {
  // 非常時は、普段の言葉を言わず、その時の短い叫びだけ（鴉から逃げる人は鴉のこと）。
  const fleeing = r.task?.kind === 'flee';
  const peril = Watch.inPeril(g, sOf(g, r), r.x, r.y);
  if (fleeing || peril) {
    // 鴉から逃げている時と、そばにいるのが鴉だけの時は、鴉のことを叫ぶ。
    const crows = peril === 'crow' || (!peril && r.task!.targetId === -1);
    const list = perilLines(r.job, r.age, fleeing, crows);
    return pickFresh(g, list) ?? g.rng.pick(list);
  }
  if (!g.night && r.infectedDay != null && g.rng.chance(0.6)) return pickFresh(g, SICK_LINES) ?? g.rng.pick(SICK_LINES);
  // 人狼の兆し：呪われた本人のつぶやきと、泥だらけで戻った者・内から破られた戸の噂（設計書 §28）。
  const wolf = Werewolf.lineFor(g, r);
  if (wolf) return wolf;
  // 季節の終わりの大群：前の日と当日は、皆がそれを話す（§33 の 29）。
  const horde = hordeLines(g);
  if (horde.length && g.rng.chance(0.5)) return pickFresh(g, horde) ?? g.rng.pick(horde);
  // 天気の兆し（§49）。
  const sky = Wx.lines(g);
  if (sky.length && g.rng.chance(0.35)) return pickFresh(g, sky) ?? g.rng.pick(sky);
  if (!g.night && g.rng.chance(0.4)) {
    const mem = pickFresh(g, memoryLines(g, sOf(g, r), r));
    if (mem) return mem;
  }
  const s = sOf(g, r);
  const hr = Hero.heroOf(g);
  const knightHere = !!s && swornCount(g, s) > 0;
  const hero = hr && hr !== r ? { call: Hero.sworn(g) ? '騎士様' : hr.name, outfights: Hero.sworn(g) || skillOf(hr, 'fight') > skillOf(r, 'fight') } : undefined;
  const line = pickLine(g.rng, {
    job: r.job, age: r.age, night: g.night, hungry: r.satiety < 30, hurt: r.hp < 50,
    grieving: r.record.some((n) => n.day >= g.clock.day - 2 && n.text.includes('亡くした')),
    local: localLines(g, s), knightHere, hero, grey: r.greyDay != null,
  });
  if (g.lineBag.includes(line)) return pickLine(g.rng, { job: r.job, age: r.age, night: g.night, hungry: false, hurt: false, grieving: false, knightHere, hero });
  g.lineBag.push(line);
  if (g.lineBag.length > 24) g.lineBag.shift();
  return line;
}

/** 昼に腹が減っていれば、集落の蓄えから食べる（遠くの集落の住民と、NPC の騎士）。 */
export function eatFromStock(g: Game, r: Resident): void {
  const s = sOf(g, r);
  if (!s || g.night || r.satiety >= 45 || s.stock.food < 1) return;
  s.stock.food -= 1;
  r.satiety = Math.min(100, r.satiety + 55);
  r.lastAte = g.clock.day;
}

export function needs(g: Game, r: Resident, dt: number): void {
  const inside = r.inside != null;
  const cold = seasonOf(g.cal, g.clock.day) === 3 ? winterHunger(sOf(g, r)) : 1;
  // 人狼の呪いを受けた者は、よく食べ、傷の治りが速い（設計書 §28）。
  const wolf = r.curseDay != null;
  r.satiety = Math.max(0, r.satiety - dt * (100 / 600) * (inside && g.night ? 0.5 : 1) * cold * (wolf ? Werewolf.WOLF.eat : 1));
  if (inside && g.night) r.energy = Math.min(100, r.energy + dt * 0.4);
  else r.energy = Math.max(0, r.energy - dt * (100 / 700));
  if (r.satiety <= 0) {
    r.hp -= dt * 0.035;
    if (r.hp <= 0) die(g, r, '飢え');
  } else if (r.satiety > 30 && r.hp < 100) {
    if (!r.down) r.hp = Math.min(capOf(r), r.hp + dt * 100 * mendRate(g.cal, g.clock.day, g.night, inside) * (wolf ? Werewolf.WOLF.heal : 1));
  }
}

/** 夜を聖堂で明かす司祭なら、その聖堂（夜の手当て。§40）。 */
export function priestChapel(g: Game, r: Resident): Building | undefined {
  if (r.job !== 'priest' || r.age < 15) return undefined;
  return hallOf(g, sOf(g, r));
}

/** 夜に籠もる所：司祭は聖堂（夜の手当て。§40）、ほかは家。 */
function nightShelter(g: Game, r: Resident): Building | undefined {
  return priestChapel(g, r) ?? shelterOf(g, r);
}

/** 手当てを始められないほど近く（60）に敵がいるか。吊られている屍・高く舞う鴉は数えない（§40）。 */
function enemyNear(g: Game, x: number, y: number): boolean {
  return g.undead.some((u) => u.deadT <= 0 && u.hp > 0 && hits(W_FOOT, u) && dist(u.x, u.y, x, y) < 60);
}

/** 夜に聖堂の前の騎士を診に出た司祭の、その騎士と夜（診終えたか）。保存しない。 */
const nightCall = new WeakMap<Resident, { rid: number; day: number; done: boolean }>();

/** 夜の手当ての速さ（一人を診る秒。昼と同じ）。 */
const TEND_SECONDS = 4;
/** 聖堂の中で手当てしている司祭の、今の一人（住民 ID）とかけた秒。保存しない。 */
const tending = new WeakMap<Resident, { id: number; t: number }>();

/**
 * 夜の司祭（§40）：聖堂に籠もり、退いてきた人を一人一晩に一度診る。聖堂の前に退いた騎士は、戸口から出て診て戻る。
 * 聖堂の中にいる（か、騎士を診に出ている）間は true。
 */
function nightPriest(g: Game, r: Resident, dt: number): boolean {
  if (!g.night || r.job !== 'priest' || r.age < 15) return false;
  const s = sOf(g, r), ch = hallOf(g, s);
  if (!s || !ch) return false;
  if (r.task?.kind === 'heal') { runTask(g, r, dt); return true; }
  const day = g.clock.day, tended = g.nightTended;
  // 診に出た騎士を、診終えずに戻った（敵が寄った・騎士が離れた）：一晩に一度のフラグを外し、その夜のうちにまた診られるようにする。
  const call = nightCall.get(r);
  if (call) {
    nightCall.delete(r);
    if (!call.done && tended.get(call.rid) === call.day) tended.delete(call.rid);
  }
  if (r.inside !== ch.id) return false;
  r.state = 'inside';
  // 聖堂の前に退いた騎士（警鐘の間は出ない）。フラグは選んだ時に付ける（ほかの司祭が同じ騎士へ出ないように）。
  // 諦めた騎士はしばらく選び直さず、敵がそばにいる騎士へは出ていかない（手当てを始められない。§40）。
  if (!Watch.alarmOf(g, s)) {
    const gu = healGaveUp.get(r);
    const skip = gu && gu.until > nowOf(g) ? gu.id : -1;
    // 昼の手当てと同じく、診に行けない騎士へは出ていかない（出てすぐやめ、戻ってはまた出るのを繰り返す）。
    const canHeal = (rid: number) => { const kr = g.resident(rid), at = kr && healAt(g, kr); return !!at && inHealRange(at.x, at.y, s); };
    const n = g.npcs.find((o) => o.sid === s.id && o.rid != null && o.rid !== skip && npcAfoot(g, o) && o.hp < o.maxHp * 0.7
      && tended.get(o.rid) !== day && dist(o.x, o.y, ch.doorX, ch.doorY) < 50 && !enemyNear(g, o.x, o.y) && canHeal(o.rid));
    if (n) {
      tended.set(n.rid!, day);
      nightCall.set(r, { rid: n.rid!, day, done: false });
      leave(g, r);
      setTask(g, r, 'heal', n.x, n.y, n.rid!);
      return true;
    }
  }
  // 聖堂に退いてきた人。
  let o: Resident | undefined;
  for (const id of ch.occupants) {
    const p = g.resident(id);
    if (!p || p === r || !p.alive || p.hp >= 70 || tended.get(p.id) === day) continue;
    // 主人公は一日に一度（昼に診てもらった日は診ない。夜は前の昼と同じ日に数える。§40）。
    if (p.id === g.heroRid && g.body.healedDay === day) continue;
    if (!o || p.hp < o.hp) o = p;
  }
  if (!o) { tending.delete(r); return true; }
  const tg = tending.get(r);
  const t = (tg && tg.id === o.id ? tg.t : 0) + dt;
  g.chapelTend.set(ch.id, nowOf(g));
  // 手当ての間、静かな祈りの音（弔い・清めと同じく 2 秒ごと）。
  if (Math.floor((t - dt) / 2) !== Math.floor(t / 2)) g.play('heal', ch.doorX, ch.doorY, 0.2);
  if (t < TEND_SECONDS) { tending.set(r, { id: o.id, t }); return true; }
  tending.delete(r);
  tended.set(o.id, day);
  if (o.id === g.heroRid) {
    // 主人公の住民の記録の体力は、毎フレーム体の体力からコピーし直される（hero.ts）。体の方を、最大体力の 4 割癒やす。
    // 一日に一度のフラグは tended（夜の手当て）に付く。healedDay は付けない：話しかけて受ける感染・呪いの治療まで断らないように（body.ts の priestHeal）。
    const k = g.body;
    k.hp = Math.min(Downed.bodyCap(g), k.hp + 0.4 * k.maxHp * yieldMul(r, 'heal'));
  } else o.hp = Math.min(capOf(o), o.hp + 40 * yieldMul(r, 'heal'));
  g.bandaged.set(o.id, day);
  // 中は見えないので、戸口に金色のパーティクルと音を出す。
  g.addFx({ kind: 'heal', x: ch.doorX, y: ch.doorY, z: 10, life: 1.2 });
  g.play('heal', ch.doorX, ch.doorY, 0.4);
  return true;
}

function nightBehaviour(g: Game, r: Resident, dt: number): void {
  if (nightPriest(g, r, dt)) return;
  if (r.inside != null) {
    r.state = 'inside';
    return;
  }
  // 外の小屋へ出された感染者は、柵の外で夜を明かす（§26 K）。
  if (r.exiled != null) {
    const s = sOf(g, r);
    if (s) { const p = Events.shedOf(g, s); if (walkToSpot(g, r, p.x, p.y, dt, 8)) { r.state = 'idle'; r.moving = false; } }
    return;
  }
  // 運んでいた物は、帰りがけに置いていく。
  if (r.carrying) {
    const st = storeFor(g, r);
    if (st && dist(r.x, r.y, st.doorX, st.doorY) < 60) deposit(g, r);
  }
  // 敵から離れている途中（runFromFoes）は、逃げる先を籠もる所へ替えない（着けずに諦めた戸口へ戻らない）。籠もる所が戻って
  //   着けるなら、そちらへ向かう。
  const held = heldOutside(g, r);
  const homeless = () => held || !nightShelter(g, r);
  const running = r.task?.kind === 'flee' && r.task.targetId === FOE_FLIGHT && homeless();
  if (r.task?.kind === 'flee' && !running) {
    const b = r.task.targetId >= 0 ? g.building(r.task.targetId) : undefined;
    if (!b || !isStanding(b)) {
      // 着けずに諦めた夜は、諦めた籠もる所へ逃げ先を替えない（逃げをやめ、下で敵から離れるか待つ）。
      const s = held ? undefined : nightShelter(g, r);
      if (s) { r.task.targetId = s.id; r.task.x = s.doorX; r.task.y = s.doorY; } else if (held) r.task = null;
    }
  }
  // 籠もる所がない（どこも崩された）か、着けずに諦めた夜は、そばの敵から離れる（その場で立ち尽くして襲われない）。
  //   鐘や家を崩された時の、立っている建物への逃げ（flee・evacuate）は、その建物へ向かう方を先にする。
  const tb = r.task?.kind === 'flee' && r.task.targetId >= 0 ? g.building(r.task.targetId) : undefined;
  const toShelter = !!tb && isStanding(tb);
  // 籠もれる人は敵を探さない。そばにいるかの判定も runFromFoes の一度で済ませる。
  // 逃げている途中なら、最後の敵が消えた時にも呼んで逃げを終える。
  if (running || (!toShelter && g.undead.length > 0 && homeless())) {
    if (runFromFoes(g, r, dt)) return;
  }
  if (waitOutside(g, r)) return;
  if (!r.task || (r.task.kind !== 'home' && r.task.kind !== 'flee')) {
    const s = nightShelter(g, r);
    // 籠もる所がなければ、その場に留まる（歩く姿のまま止まらない）。
    if (!s) { r.moving = false; r.state = 'idle'; return; }
    setTask(g, r, 'home', s.doorX, s.doorY, s.id);
  }
  const t = r.task!;
  const b = g.building(t.targetId);
  if (!b) { r.task = null; return; }
  if (walkInside(g, r, b, dt)) deposit(g, r);
}

/**
 * 籠もる所（家・聖堂）へ歩いて着けないと分かった夜（夜番明けの朝のうち）なら、止まった所で待たせて true（§31。着けない戸口へ
 * 向かい直し続けない）。その夜（その朝）のうちは、地面のバージョンが変わっても向かい直さない（門が開け閉めされるたびにバージョンが変わり、
 * そのたびに着けない戸口へ歩き直していた）。逃げる時（叫び・警鐘）は、待たずに逃げる先へ向かう。
 */
function waitOutside(g: Game, r: Resident): boolean {
  if (!heldOutside(g, r) || r.task?.kind === 'flee') return false;
  r.moving = false;
  r.state = 'idle';
  return true;
}

/** 籠もる所へ着けないと分かった夜（夜番明けの朝のうち）か。 */
function heldOutside(g: Game, r: Resident): boolean {
  const hold = g.homeHold.get(r.id);
  return !!hold && hold.day === g.clock.day && hold.night === g.night;
}

/** 籠もる所のない住民が、敵に気づいて離れ始める遠さと、一度に逃げる長さ。 */
const FOE_SEE = 120, FOE_RUN = 90;
/** 敵から離れる逃げの行き先の番号（建物ではない。鴉から逃げる -1 と分ける：叫ぶ言葉が違う）。 */
const FOE_FLIGHT = -2;

/** (x, y) から d の内にいる、地面の住民を襲える敵（いちばん近いもの）。 */
export function foeNear(g: Game, x: number, y: number, d: number): Undead | undefined {
  let best: Undead | undefined, bd = d;
  for (const u of g.undead) {
    if (Math.abs(u.x - x) >= bd || Math.abs(u.y - y) >= bd) continue;
    if (u.deadT > 0 || u.hp <= 0 || u.kind === 'crow' || !hits(W_FOOT, u)) continue; // 鴉は亡骸についばみに来るだけで、追って来ない
    const e = dist(u.x, u.y, x, y);
    if (e < bd && !wallBetween(g.world, x, y, u.x, u.y)) { bd = e; best = u; } // 柵の向こうの敵は届かない
  }
  return best;
}

/**
 * 籠もる所のない住民が、そばの敵から離れる向きへ逃げる（着いたら、まだ近ければ次の所を選ぶ）。逃げていれば true。
 * 敵が見えなくなったら止まる（夜の外を走り回らない）。行き先は、輪の内にいれば輪の内の、柵越しでない所から選ぶ（門を叩いて夜の外へ
 * 出ない）。真っすぐ離れる向きが塞がっていれば、斜めへ逃げる。
 */
function runFromFoes(g: Game, r: Resident, dt: number): boolean {
  const u = foeNear(g, r.x, r.y, FOE_SEE);
  const t = r.task?.kind === 'flee' && r.task.targetId === FOE_FLIGHT ? r.task : null;
  if (!u) { if (t) { r.task = null; r.moving = false; } return false; } // 見えなくなったら止まる
  if (!t || dist(t.x, t.y, u.x, u.y) < FOE_SEE / 2) {
    // 今の逃げ先がまだ今の所より敵から遠ければ、新しい所が見つからなくてもそこへ逃げ続ける（途中で立ち止まらない）。
    const keep = t && dist(t.x, t.y, u.x, u.y) > dist(r.x, r.y, u.x, u.y);
    // 逃げ先が見つからなかった直後は探し直さない（追い詰められた人が毎フレーム探さない）。
    const p = (noRunUntil.get(r) ?? 0) > nowOf(g) ? null : runSpot(g, r, u);
    if (p) setTask(g, r, 'flee', p.x, p.y, FOE_FLIGHT);
    else {
      if ((noRunUntil.get(r) ?? 0) <= nowOf(g)) noRunUntil.set(r, nowOf(g) + NO_RUN_WAIT);
      if (!keep) { r.task = null; return false; }
    }
  }
  const f = r.task!;
  r.state = 'flee';
  if (walkTo(g, r, f.x, f.y, dt, 8, false) || tookGiveUp(r)) r.task = null;
  return true;
}

/** 逃げ先が見つからなかった住民と、また探してよい時刻（保存しない）。 */
const noRunUntil = new WeakMap<Resident, number>();
const NO_RUN_WAIT = 0.5;
/** 逃げ先として選ぶ、今の所からのいちばん短い離れ（walkTo の着いたとみなす遠さより先）。 */
const RUN_MIN = 16;

/**
 * 敵 u から離れる逃げ先：まわりの向きのうち、真っすぐ歩いて着けて（回り道で門へ出ない・深い水を渡らない）、ほかの敵のそばでなく、
 * 敵からいちばん遠くなる所。輪の内にいれば輪の内（縁の手前まで寄せる）。輪の縁へ追い詰められても、縁に沿って逃げられる。
 * 今より敵に近づく所へは逃げない。
 */
function runSpot(g: Game, r: Resident, u: Undead): { x: number; y: number } | null {
  const s = sOf(g, r);
  const rim = s ? rimAt(s, r.x, r.y) : 0;
  const lim = s && dist(r.x, r.y, s.x, s.y) < rim ? Math.max(rim - 20, dist(r.x, r.y, s.x, s.y)) : Infinity;
  let a = Math.atan2(r.y - u.y, r.x - u.x);
  if (dist(r.x, r.y, u.x, u.y) < 1) a = s ? Math.atan2(s.y - u.y, s.x - u.x) : 0;
  const now = dist(r.x, r.y, u.x, u.y);
  let best: { x: number; y: number } | null = null, bd = now - 2; // 縁に沿う横へは、敵からの遠さがほぼ変わらない
  for (const da of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
    let x = r.x + Math.cos(a + da) * FOE_RUN, y = r.y + Math.sin(a + da) * FOE_RUN;
    if (s && lim < Infinity) {
      const e = dist(x, y, s.x, s.y);
      if (e > lim) { x = s.x + ((x - s.x) / e) * lim; y = s.y + ((y - s.y) / e) * lim; }
    }
    const p = standPoint(g, x, y), d = dist(p.x, p.y, u.x, u.y);
    // 一歩も動かない所（縁へ寄せた・立てる所へ寄せた結果が今の所）は逃げ先にしない。
    if (d <= bd || dist(p.x, p.y, r.x, r.y) < RUN_MIN || !straightWalk(g, r.x, r.y, p.x, p.y)) continue;
    if (g.undead.some((o) => o !== u && o.deadT <= 0 && o.hp > 0 && o.kind !== 'crow' && hits(W_FOOT, o) && dist(o.x, o.y, p.x, p.y) < FOE_SEE / 2 && !wallBetween(g.world, p.x, p.y, o.x, o.y))) continue;
    best = p; bd = d;
  }
  return best;
}

/** (x0, y0) から (x1, y1) まで、間のマスがどれも住民の通れるマスで、深い水を渡らないか（建物・柵・門・水を回り込まずに着ける）。 */
function straightWalk(g: Game, x0: number, y0: number, x1: number, y1: number): boolean {
  const w = g.world, k0 = w.cellOf(x0, y0), n = Math.ceil(dist(x0, y0, x1, y1) / (CELL / 3));
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n, k = w.cellOf(x, y);
    if (k !== k0 && !residentPassable(w, k)) return false;
    if (!w.canWade(x0 + ((x1 - x0) * (i - 1)) / n, y0 + ((y1 - y0) * (i - 1)) / n, x, y)) return false;
  }
  return true;
}

/** 籠もる所の戸口へ歩いて入る（入ったら true）。着けずに諦めたら記録して（waitOutside）、止まった所で立つ。 */
function walkInside(g: Game, r: Resident, b: Building, dt: number): boolean {
  tookGiveUp(r);
  if (walkToDoor(g, r, b, dt, 5)) {
    enter(g, r, b);
    r.task = null;
    return true;
  }
  if (tookGiveUp(r)) {
    g.homeHold.set(r.id, { day: g.clock.day, night: g.night });
    r.state = 'idle';
  }
  return false;
}

function dayBehaviour(g: Game, r: Resident, dt: number): void {
  // 朝になったら外に出る。
  if (r.inside != null) {
    const b = g.building(r.inside);
    const lateEnough = g.clock.t > 6 + (r.id % 5) * 2;
    // 昼に逃げ込んだ人は、しばらく中で様子を見てから出る。
    const sheltering = (dayRefuge.get(r) ?? 0) > nowOf(g);
    if (!b || !isStanding(b) || (lateEnough && !sheltering)) leave(g, r);
    else return;
  }
  // 腹が減ったら食べに行く。
  const s = sOf(g, r)!;
  if (r.satiety < 45 && s.stock.food >= 1 && r.task?.kind !== 'eat' && r.task?.kind !== 'flee') {
    const st = storeFor(g, r);
    if (st) {
      // 清めに出向く途中なら、食べた後にもう一度出向けるよう、その日に出向いたフラグを消す（清める前に戻ると、その日は清められない）。
      if (r.task?.kind === 'cleanse') r.cleanseDay = undefined;
      setTask(g, r, 'eat', st.doorX, st.doorY, st.id);
    }
  }
  if (r.job === 'hunter' && shootCrows(g, r, s, dt)) return;
  // 鴉の群がる亡骸を避けて仕事をやめた後は、少しその場で様子を見る（同じ仕事を選び直し続けないように）。
  if (!r.task && (crowWait.get(r) ?? 0) > nowOf(g)) { r.moving = false; r.state = 'idle'; return; }
  if (!r.task) pickDayTask(g, r);
  if (r.task && g.corpses.length) avoidCrows(g, r);
  if (r.task) runTask(g, r, dt, s);
}

/** 狩人が鴉を射る遠さ（鴉の輪の外）と、気づく遠さ、一矢の傷（鴉は一矢で落ちる）。 */
const CROW_SHOT = { stand: 110, notice: 600, dmg: 10, giveUp: 60, walk: 25, reach: 180 }; // reach：外れやすさを測る、地面から鴉を射る弓の届く遠さ
/** 射る所へ歩き始めた亡骸と時刻（長く着かなければ諦める。狩人ごと。保存しない）。 */
const shotWalk = new WeakMap<Resident, { id: number; since: number; at: { x: number; y: number } }>();
/** 射る所へ行けずに諦めた亡骸ごとの、また試すまでの時刻と、射に向かう前の仕事（狩人ごと。保存しない）。 */
const shotGaveUp = new WeakMap<Resident, Map<number, number>>();
const shotPrev = new WeakMap<Resident, { task: Task; until: number }>();

/** 射る所へ行けない亡骸を、しばらく諦める。射に向かう前の仕事があれば戻す。 */
function giveUpShot(g: Game, r: Resident, c: Corpse): void {
  const m = shotGaveUp.get(r) ?? new Map<number, number>();
  m.set(c.id, nowOf(g) + CROW_SHOT.giveUp);
  shotGaveUp.set(r, m);
  stopShot(g, r);
}

/** 鴉を射るのをやめる（射落とした・矢が減った・腹が減った・諦めた）。射に向かう前の仕事があれば戻す。false を返す。 */
function stopShot(g: Game, r: Resident): false {
  // 逃げる・食べるなど別の仕事が入っていれば、それが終わって射るのをやめた時に戻す（古くなった仕事は戻さない）。
  shotWalk.delete(r);
  if (g.crowShot.has(r.id)) { r.attackT = 0; g.crowShot.delete(r.id); } // 引きかけの弓は下ろす
  const prev = shotPrev.get(r);
  if (prev && prev.until < nowOf(g)) shotPrev.delete(r);
  else if (prev && !r.task) { r.task = prev.task; shotPrev.delete(r); }
  return false;
}

/**
 * 昼、矢のある集落の狩人は、亡骸に群がる鴉を輪の外から射落とす（設計書 §28）。射られると群れは散り、その間に亡骸を運び出せる。
 * 射ている間は true（ほかの仕事をしない）。
 */
function shootCrows(g: Game, r: Resident, home: Settlement, dt: number): boolean {
  // 逃げている・食べに行く・亡骸を運ぶ・弔う間と、腹が減った時は射ない。夜の見張りの矢（Watch.ARROW_LOW）は残す。
  const k = r.task?.kind;
  if (r.age < 15 || r.inside != null || r.carrying || (home.arrows ?? 0) <= arrowLow() || k === 'flee' || k === 'eat' || k === 'haul' || k === 'rite' || r.satiety < 45) return stopShot(g, r);
  let c: Corpse | null = null, cd = CROW_SHOT.notice;
  for (const o of g.corpses) {
    // 自分の集落の亡骸と、田畑に倒れた旅人・騎士の亡骸（どの集落の者でもない）を見る。
    if ((o.sid !== home.id && o.sid >= 0) || dist(o.x, o.y, home.x, home.y) > FIELD_R) continue;
    const d = dist(o.x, o.y, r.x, r.y);
    if (d >= cd || !hasFlock(g, o)) continue;
    // 射る所へ行けずに諦めた亡骸は、しばらく選ばない（ほかの亡骸の鴉は射る）。
    const gu = shotGaveUp.get(r);
    if (gu && gu.has(o.id) && gu.get(o.id)! > nowOf(g)) continue;
    cd = d; c = o;
  }
  if (!c) return stopShot(g, r);
  // 射る所は亡骸ごとに一度だけ決める（歩きながら決め直すと、回り道のたびに行き先がずれる）。
  let w0 = shotWalk.get(r);
  if (!w0 || w0.id !== c.id) {
    const dx = r.x - c.x, dy = r.y - c.y, l = Math.hypot(dx, dy) || 1;
    w0 = { id: c.id, since: nowOf(g), at: standPoint(g, c.x + (dx / l) * CROW_SHOT.stand, c.y + (dy / l) * CROW_SHOT.stand) };
    shotWalk.set(r, w0);
  }
  const at = w0.at;
  // 立てる所が鴉の輪の内にずれたら（柵・川・建物のそば）、射る所がないので諦める（今の仕事は続ける）。
  if (dist(at.x, at.y, c.x, c.y) <= crowRing() + CROW_WARY) { giveUpShot(g, r, c); return false; }
  // 射に向かう前の仕事を記録しておき、諦めたら戻す。
  if (r.task) shotPrev.set(r, { task: r.task, until: nowOf(g) + CROW_SHOT.giveUp });
  r.task = null;
  const arrived = walkTo(g, r, at.x, at.y, dt, 10);
  if (!arrived) {
    // 射る所へ行けない（経路がない・長く着かない）か、経路が鴉の輪を通るなら、しばらくその亡骸は諦める。
    const stalled = nowOf(g) - w0.since > CROW_SHOT.walk;
    const ring = crowedCorpse(g, r.x, r.y, 0);
    if ((r.pathFail ?? 0) > 2 || stalled || ring) {
      // 逃げるなら先に逃げ（射に向かう前の仕事は、逃げ終えてから戻す）。
      if (ring) fleeFrom(g, r, ring);
      giveUpShot(g, r, c);
      r.pathFail = 0;
      return false;
    }
    r.state = 'walk';
    return true;
  }
  w0.since = nowOf(g); // 着いている間は、歩きの時間を数えない
  r.moving = false;
  r.state = 'idle';
  g.crowShot.set(r.id, nowOf(g) + 0.5);
  // 射ている間は、射に向かう前の仕事を古くしない（射終えたら戻す）。
  const prev = shotPrev.get(r);
  if (prev) prev.until = nowOf(g) + CROW_SHOT.giveUp;
  const foe = lowCrows(g, c).find((u) => !doomed(g, u));
  if (!foe) { faceToward(r, c.x, c.y); return true; }
  r.state = 'fight';
  faceToward(r, foe.x, foe.y);
  if (r.attackT > 0) {
    r.attackT += dt;
    if (r.attackT >= BOW_DRAW) {
      r.attackT = 0;
      r.strikeT = 0;
      r.cooldown = BOW_CD;
      spend(r, staminaOf(r), STAMINA.attack); // 射るのもスタミナを使う（主人公と同じ）
      const d = dist(r.x, r.y, foe.x, foe.y);
      const hit = !g.rng.chance(arrowMiss(g, r.job, d, CROW_SHOT.reach, foe));
      const miss = hit ? null : missSpot(r.x, r.y, foe, d, CROW_SHOT.reach);
      const tx = miss ? miss.x : foe.x, ty = miss ? miss.y : foe.y;
      home.arrows = (home.arrows ?? 0) - 1;
      const fly = 0.12 + d / 420;
      const n = g.fx.length;
      g.addFx({ kind: 'arrow', x: r.x, y: r.y, z: 18, tx, ty, tz: hit ? (foe.fly ?? 0) + 4 : 0, life: hit ? fly + 0.15 : fly + ARROW_STUCK, fly });
      g.play('bow', r.x, r.y, 0.45);
      if (hit) loose(g, { t: fly, uid: foe.id, rid: r.id, w: W_HUNT, hit, dmg: CROW_SHOT.dmg, style: 'pierce', fx: r.x, fy: r.y, fly: g.fx.length > n ? g.fx[n] : undefined });
    }
  } else if (r.cooldown <= 0 && fresh(r)) r.attackT = 0.001;
  return true;
}

/** 昼に聖堂へ逃げ込んだ人が、中で様子を見る秒と、その終わりの時刻（保存しない）。 */
const DAY_REFUGE = 20;
const dayRefuge = new WeakMap<Resident, number>();

/** 鴉の輪に入る手前で気づく遠さと、避けて仕事をやめた後に様子を見る秒。 */
const CROW_WARY = 14, CROW_WAIT = 10;
/** 鴉を避けて仕事をやめた住民が、次の仕事を選ぶまで待つ時刻（保存しない）。 */
const crowWait = new WeakMap<Resident, number>();
/** 道の途中の鴉で引き返した行き先と、その亡骸、選ばない時刻の終わり（保存しない）。 */
const crowBlocked = new WeakMap<Resident, { x: number; y: number; corpse: number; until: number }>();
const CROW_BLOCK = 60;

/**
 * 鴉の群がる亡骸のそばを避ける（設計書 §28）：行き先が鴉の輪の内なら、その仕事はやめる。歩く途中で輪に近づいたら、亡骸から離れる向きへ引き返す。
 * その亡骸を運ぶ・弔う人は別（運び出せば鴉は去る）。
 */
function avoidCrows(g: Game, r: Resident): void {
  const t = r.task!;
  // 腹が減って食べに行く人は、鴉がいても蓄えへ走る（飢えるよりはつつかれる方がまし）。亡骸を運ぶ・弔う人は、
  // 隣の亡骸の鴉がいても行く（運び出せば鴉は去る）。運んでいる物を蓄えへ納めに行く人も、そのまま行く。
  if (t.kind === 'flee' || t.kind === 'eat' || t.kind === 'haul' || t.kind === 'rite' || r.carrying || r.inside != null) return;
  // 行き先が鴉の輪の内か、道の途中の鴉で引き返したばかりの行き先なら、その仕事はやめる。
  const bl = crowBlocked.get(r);
  const blocked = !!bl && bl.until > nowOf(g) && Math.hypot(t.x - bl.x, t.y - bl.y) < 30 && g.corpses.some((c) => c.id === bl.corpse && hasFlock(g, c));
  const at = blocked || crowedCorpse(g, t.x, t.y, CROW_WARY);
  if (at) {
    // その仕事はやめて、採集など別の仕事に回る（同じ仕事を選び直し続けないように、しばらくは選び直さない）。
    r.task = null; r.moving = false; r.state = 'idle';
    crowWait.set(r, nowOf(g) + CROW_WAIT);
    // もう輪の内にいれば、まず輪の外へ逃げる。
    const here = crowedCorpse(g, r.x, r.y, CROW_WARY);
    if (here) { fleeFrom(g, r, here); return; }
    if (r.age >= 15 && gatherTask(g, r)) {
      const nt = r.task as Task | null; // gatherTask が仕事を入れる
      if (nt && crowedCorpse(g, nt.x, nt.y, CROW_WARY)) r.task = null;
    }
    return;
  }
  const near = crowedCorpse(g, r.x, r.y, CROW_WARY);
  // 道の途中で鴉に近づいたら引き返し、その行き先は鴉がいる間しばらく選ばない（また同じ道で引き返さないように）。
  if (near) {
    crowBlocked.set(r, { x: t.x, y: t.y, corpse: near.id, until: nowOf(g) + CROW_BLOCK });
    fleeFrom(g, r, near);
    crowWait.set(r, nowOf(g) + CROW_WAIT);
  }
}

/** 運ぶ・弔う亡骸の番号（なければ -1）。その亡骸の鴉は避けない（運び出せば鴉は去る）。 */
function ownedCorpse(r: Resident): number {
  const t = r.task;
  return t && (t.kind === 'haul' || t.kind === 'rite') ? t.targetId : -1;
}

/** 亡骸から離れる向きへ、鴉の輪の外まで逃げる。 */
function fleeFrom(g: Game, r: Resident, c: Corpse): void {
  let dx = r.x - c.x, dy = r.y - c.y;
  // 亡骸の真上にいれば、集落の真ん中の方へ。
  if (Math.hypot(dx, dy) < 1) { const s = sOf(g, r); dx = s ? s.x - c.x : 1; dy = s ? s.y - c.y : 0; }
  const l = Math.hypot(dx, dy) || 1;
  const p = standPoint(g, c.x + (dx / l) * (crowRing() + 60), c.y + (dy / l) * (crowRing() + 60));
  setTask(g, r, 'flee', p.x, p.y, -1);
}

/** 手当てする相手に着くまで待つ秒（§40）。 */
const HEAL_CHASE = 20;
/** 手当ての相手を追った秒（仕事ごと）と、前のフレームの相手までの距離。間が縮まっている間は数えない。 */
const chaseT = new WeakMap<Task, { t: number; d: number }>();
/** 追いきれずに諦めた相手と、また診に行けるようになる時刻（司祭ごと）。すぐに同じ相手を選び直さない（§40）。 */
const healGaveUp = new WeakMap<Resident, { id: number; until: number }>();
const GIVE_UP_WAIT = 60;
/** 手当てを受けている者（住民・騎士の体）：手当てする者の居場所と、立ち止まっている時刻の終わり（§40）。保存しない。 */
const held = new WeakMap<object, { x: number; y: number; until: number }>();
export function nowOf(g: Game): number { return g.clock.day * 1e4 + g.clock.t; }
/** 手当てを受ける者を、手当てする者（x, y）の前で少しの間立ち止まらせる（主人公の手当ても。expedition.ts）。 */
export function holdFor(g: Game, who: object, x: number, y: number): void {
  held.set(who, { x, y, until: nowOf(g) + 0.3 });
}
/** 手当てを受けて立ち止まっていれば、手当てする者の居場所（そちらを向く）。 */
export function heldBy(g: Game, who: object): { x: number; y: number } | null {
  const h = held.get(who);
  return h && h.until > nowOf(g) ? h : null;
}

/**
 * 司祭が診に行く所（相手の居場所。高い所の見張りは登り口）。診られない相手なら null。
 * 仕事を選ぶ所と進める所で同じ物を見る（選んだ仕事をその場で捨てると、毎フレーム選び直して歩く姿のまま動かない）。
 */
function healAt(g: Game, o: Resident): { x: number; y: number; kb: NpcKnight | undefined } | null {
  // 主人公は、騎士でもそうでなくても追わない。司祭・薬師に話しかけて診てもらう（body.ts の priestHeal・herbalistCure。§40）。
  if (o.id === g.heroRid) return null;
  if (!outdoorsOf(g, o)) return null;
  // 騎士は体の傷を診る（§39）。祭壇へ挑みに出た騎士は診ない。
  const kb = knightBody(g, o);
  if (kb) return kb.assault != null || kb.duel != null ? null : { x: kb.x, y: kb.y, kb };
  const f = footOf(g, o); // 高い所の見張りは、登り口で診る（立つ所は建物の上で歩けない）
  return { x: f.x, y: f.y, kb: undefined };
}

/** 司祭・薬師が診に行く範囲（柵の輪のそば）。 */
export function inHealRange(x: number, y: number, s: Settlement): boolean {
  return dist(x, y, s.x, s.y) < RING_R + 40;
}

/** 感染した人を、並べた順に診に行く（診に行けない人・柵の輪の外の人と、追って諦めたばかりの人は飛ばす）。診に行けば true。 */
function healSick(g: Game, r: Resident, s: Settlement, sick: Resident[]): boolean {
  const gu = healGaveUp.get(r);
  const skip = gu && gu.until > nowOf(g) ? gu.id : -1;
  for (const o of sick) {
    if (o.id === skip) continue;
    const at = healAt(g, o);
    if (at && !inHealRange(at.x, at.y, s)) continue;
    if (at) { setTask(g, r, 'heal', at.x, at.y, o.id); return true; }
  }
  return false;
}

/** 司祭が診る相手：体力が 7 割を切った住民と騎士（騎士は体で測る。§39。主人公は追わない。§40）。いちばん深い傷から。 */
function hurtTarget(g: Game, r: Resident, s: Settlement): { id: number; x: number; y: number } | null {
  let best: { id: number; x: number; y: number; f: number } | null = null;
  const gu = healGaveUp.get(r);
  const skip = gu && gu.until > nowOf(g) ? gu.id : -1;
  for (const o of g.rOf(s)) {
    if (o.id === skip || o.id === r.id || o.down) continue;
    const at = healAt(g, o); // 居場所（騎士は体）と、診られる相手か
    if (!at || !inHealRange(at.x, at.y, s)) continue;
    const f = at.kb ? at.kb.hp / at.kb.maxHp : o.hp / 100; // 騎士は体の傷で測る（§39）
    if (f < 0.7 && (!best || f < best.f)) best = { id: o.id, x: at.x, y: at.y, f };
  }
  return best;
}

function pickDayTask(g: Game, r: Resident): void {
  const s = sOf(g, r)!;
  const job: Job = r.age < 15 ? 'none' : r.job;
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  switch (job) {
    case 'farmer': {
      // 聖都に寄りかかる村の農夫は、余った実りを聖都の市へ運ぶ（§56）。
      if (Holy.marketTask(g, r, s)) return;
      if (!winter) {
        const farm = pickFarm(g, r);
        // 畑のどこに立つかは、仕事を決めた時に一度だけ決める（毎フレーム変えると、そのたびに経路を求め直す）。
        if (farm) { setTask(g, r, 'farm', farm.x + g.rng.range(-8, 8), farm.y, farm.id); return; }
      }
      if (gatherTask(g, r)) return;
      break;
    }
    case 'blacksmith': {
      const sm = smithy(g, s);
      if (s.forge && sm && isStanding(sm)) { setTask(g, r, 'forge', sm.doorX, sm.doorY, sm.id); return; }
      if (gatherTask(g, r)) return;
      break;
    }
    case 'gatherer':
      if (g.rng.chance(0.6) && corpseTask(g, r, false)) return;
      if (gatherTask(g, r)) return;
      if (salvageTask(g, r)) return;
      break;
    case 'hunter': {
      // 射手の矢が少なければ、狩りより先に矢を作る（§36）。
      if (Watch.wantsArrows(g, s, true) && fletchTask(g, r, s)) return;
      const an = pickAnimal(g, r);
      if (an) { setTask(g, r, 'hunt', an.x, an.y, an.id); return; }
      if (Watch.wantsArrows(g, s, false) && fletchTask(g, r, s)) return;
      if (gatherTask(g, r)) return;
      break;
    }
    case 'carpenter': {
      const b = chooseConstruction(g, s);
      if (b) {
        const p = workSpot(g, b);
        setTask(g, r, 'build', p.x, p.y, b.id);
        return;
      }
      if (corpseTask(g, r, false)) return;
      // 建てる物も弔う亡骸もなければ、落ちた町の跡を片付ける（§55）。
      if (clearTask(g, r)) return;
      if (gatherTask(g, r)) return;
      break;
    }
    case 'herbalist': {
      // 薬師：感染した人を薬草で治す。なければ遠くの沼まで薬草を摘みに行く（§26 G）。
      const cost = Jobs.herbCost(g, s);
      const sick = s.stock.herb >= cost ? g.rOf(s).filter((o) => o.infectedDay != null) : [];
      if (healSick(g, r, s, sick)) return;
      if (s.stock.herb < 12) {
        const h = nearestProp(g, r, 'herb', 900);
        if (h != null) { const p = g.world.props[h]; setTask(g, r, 'chop', p.x, p.y + 5, h); return; }
      }
      if (gatherTask(g, r)) return;
      break;
    }
    case 'gravekeeper': {
      // 墓守：亡骸を運び、墓地を整える。
      if (corpseTask(g, r, false)) return;
      const plot = g.bOf(s).find((b) => b.type === 'graveplot' && isStanding(b));
      if (plot && g.rng.chance(0.6)) { setTask(g, r, 'pray', plot.x + g.rng.range(-14, 14), plot.y + g.rng.range(8, 16), plot.id); return; }
      if (gatherTask(g, r)) return;
      break;
    }
    case 'exorcist': {
      // 祓い手：祭壇のない地へ出向いて清める（司祭より強く）。
      if (cleanseTask(g, r)) return;
      if (corpseTask(g, r, false)) return;
      if (gatherTask(g, r)) return;
      break;
    }
    case 'bellringer':
    case 'peddler':
      if (gatherTask(g, r)) return;
      break;
    case 'priest': {
      // 感染を診る（薬草があれば治し、なければ一日遅らせる）。設計書 §19。
      const sick = g.rOf(s).filter((o) => o.infectedDay != null && (s.stock.herb >= 1 || o.treatedDay == null));
      sick.sort((a, b) => (a.infectedDay ?? 0) - (b.infectedDay ?? 0));
      if (healSick(g, r, s, sick)) return;
      // 亡骸を弔う。
      if (corpseTask(g, r, true)) return;
      // 近くの祭壇のない場所へ出向いて、骨を弔い清める（§20）。
      if (cleanseTask(g, r)) return;
      const best = hurtTarget(g, r, s);
      if (best) {
        setTask(g, r, 'heal', best.x, best.y, best.id);
        return;
      }
      const ch = chapelOf(g, s);
      if (ch) { setTask(g, r, 'pray', ch.doorX + g.rng.range(-12, 12), ch.doorY + g.rng.range(4, 14), ch.id); return; }
      break;
    }
  }
  // 子ども・老人・手の空いた者は、村の中をぶらつく。
  const home = g.building(r.homeId) ?? chapelOf(g, s);
  const cx = home ? home.doorX : s.x, cy = home ? home.doorY : s.y;
  const far = r.age < 15 ? 90 : 60;
  const p = standSpotNear(g, () => {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(10, far);
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d };
  }, (x, y) => dist(x, y, s.x, s.y) <= rimAt(s, x, y) - 20) ?? { x: s.x, y: s.y + 40 };
  setTask(g, r, 'wander', p.x, p.y);
}

/**
 * うろつく行き先：pick で選んだ点のうち、人が立てる所（建物の中や柵の上でない所）。設計書 §31。
 * 何度か選び直しても見つからなければ null。
 */
function standSpotNear(g: Game, pick: () => { x: number; y: number }, ok: (x: number, y: number) => boolean = () => true): { x: number; y: number } | null {
  for (let i = 0; i < 8; i++) {
    const p = pick();
    if (canStand(g, p.x, p.y) && ok(p.x, p.y)) return p;
  }
  return null;
}


/** 司祭が清めに出向く（一日に一度、朝のうちに出て、夕方には戻る。§20）。 */
function cleanseTask(g: Game, r: Resident): boolean {
  if (r.cleanseDay === g.clock.day || r.infectedDay != null) return false;
  const dl = dayLen(g.cal, g.clock.day);
  if (g.clock.t < 20 || g.clock.t > dl * 0.45) return false;
  const s = sOf(g, r)!;
  const busy = new Set(g.residents.filter((o) => o !== r && o.alive && o.task?.kind === 'cleanse').map((o) => o.task!.targetId));
  const site = Miasma.cleanseTarget(g, s, busy);
  if (!site) return false;
  r.cleanseDay = g.clock.day;
  // 主の骸が残っていれば、骸のそばに立つ（着いてまず火に送る。離れた所から火を付けない）。
  const rm = g.siteState[site.id].remains;
  const a = Math.atan2(s.y - site.y, s.x - site.x);
  if (rm && rm.pyre == null) setTask(g, r, 'cleanse', rm.x, rm.y + 16, site.id);
  else setTask(g, r, 'cleanse', site.x + Math.cos(a) * site.r * 0.3, site.y + Math.sin(a) * site.r * 0.3, site.id);
  return true;
}

/**
 * 亡骸の仕事を選ぶ（設計書 §19）。司祭は弔いの場の亡骸を弔い、なければ自分で運ぶ。
 * 手伝いの大人は弔いの場まで運ぶだけ。司祭のいない集落では、大人が火葬だけをする。
 */
function corpseTask(g: Game, r: Resident, asPriest: boolean): boolean {
  const s = sOf(g, r)!;
  if (g.clock.t > dayLen(g.cal, g.clock.day) - 40) return false;
  const list = Funeral.corpsesOf(g, s);
  if (!list.length) return false;
  const hasPriest = g.rOf(s).some((o) => o.job === 'priest' && o.age >= 15);
  const busy = new Set(g.rOf(s).filter((o) => o !== r && (o.task?.kind === 'haul' || o.task?.kind === 'rite')).map((o) => o.task!.targetId));
  // 主人公が自分で弔っている亡骸（弔いの場に下ろして祈っている間）には手を出さない。
  const ch = g.body.channel;
  if (ch?.kind === 'bury' && ch.corpse != null) busy.add(ch.corpse);
  const canRite = asPriest || !hasPriest;
  for (const c of list) {
    if (busy.has(c.id) || c.carrier != null) continue;
    const kind = Funeral.riteKind(g, s, c, hasPriest);
    if (!kind) {
      if (g.noRiteWarned.get(s.id) !== g.clock.day) {
        g.noRiteWarned.set(s.id, g.clock.day);
        g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}墓地は埋まり、焼く木材もない。弔えない亡骸が残っている。`, 'bad');
      }
      return false;
    }
    if (c.staged && canRite) { setTask(g, r, 'rite', c.x, c.y, c.id); return true; }
    if (!c.staged) { setTask(g, r, 'haul', c.x, c.y, c.id); return true; }
  }
  return false;
}

function pickFarm(g: Game, r: Resident): Building | undefined {
  const s = sOf(g, r)!;
  const farms = g.bOf(s).filter((b) => b.type === 'farm' && b.progress >= 1 && !b.broken);
  const taken = new Set(g.rOf(s).filter((o) => o !== r && o.task?.kind === 'farm').map((o) => o.task!.targetId));
  const free = farms.filter((f) => !taken.has(f.id));
  const list = free.length ? free : farms;
  return list.sort((a, b) => (b.growth! >= 1 ? 2 : 0) - (a.growth! >= 1 ? 2 : 0) + (a.growth! - b.growth!))[0];
}

function gatherTask(g: Game, r: Resident): boolean {
  // 落ちた町の跡が残っていれば、遠くの木や岩より先に片付けて、焼け残りの木と石を拾う（設計書 §55）。
  if (clearTask(g, r)) return true;
  // 浄化した場所に資材が残っていれば、ときどきそちらへ回収に行く（採集人ほど行きやすい）。
  if (g.rng.chance(r.job === 'gatherer' ? 0.45 : 0.3) && salvageTask(g, r)) return true;
  const home = sOf(g, r)!;
  const st = home.stock;
  // 沼の近くなら薬草も摘む（高床の村ほどよく摘む。設計書 §17）。
  if (st.herb < 8 && g.rng.chance(home.kind === 'stilt' ? 0.45 : 0.15)) {
    const h = nearestProp(g, r, 'herb');
    if (h != null) { const p = g.world.props[h]; setTask(g, r, 'chop', p.x, p.y + 5, h); return true; }
  }
  // 石切りの砦村は石を、木こりの村は木を多めに。
  const ratio = home.kind === 'stonefort' ? 0.8 : home.kind === 'woodcut' ? 2.6 : 1.6;
  const wantStone = st.stone * ratio < st.wood;
  const kind = wantStone ? 'rock' : 'tree';
  const idx = nearestProp(g, r, kind) ?? nearestProp(g, r, kind === 'rock' ? 'tree' : 'rock');
  if (idx == null) return false;
  const p = g.world.props[idx];
  const at = gatherSpot(g, idx)!;
  setTask(g, r, p.kind === 'rock' ? 'mine' : 'chop', at.x, at.y, idx);
  return true;
}

/** 立つ所のない木・岩（世界ごと、歩ける所のバージョンごと。保存しない）。立つ所は建物や柵（建てた・壊れた）でも変わるので、地面のバージョンと歩ける所のバージョンの両方でキャッシュし直す（門の開け閉めでは変えない）。 */
const noSpot = new WeakMap<object, Set<number>>();
const noSpotVer = new WeakMap<object, string>();

/** 木を切る・岩を割る時に、幹や岩の縁からどれだけ離れて立てるか（斧や鶴嘴が届く）。 */
const GATHER_REACH = 12;

/**
 * 木・岩を採る時に立つ所：幹・岩のそばの、人の立てる所。ふつうは手前（南）に立ち、手前が塞がっていれば
 * 幹のまわりで一番近い立てるマスの真ん中。木は誰もすり抜けないので、混んだ林の奥で、まわりを木に囲まれた木は
 * 立つ所がなく null（採りに行かない。設計書 §31「見た目とマス」）。
 */
export function gatherSpot(g: Game, i: number): { x: number; y: number } | null {
  const w = g.world, p = w.props[i];
  const f = p.kind === 'rock' ? footprint(`rock:${p.variant}`) : null;
  const reach = Math.max(p.r, f ? f.reach : 0) + GATHER_REACH;
  const front = { x: p.x, y: p.y + 6 };
  for (const q of [front, p]) {
    const k = standCell(w, q.x, q.y);
    if (k < 0) continue;
    if (k === w.cellOf(q.x, q.y)) return { x: q.x, y: q.y };
    const c = cellCenter(k);
    if (dist(c.x, c.y, p.x, p.y) <= reach) return c;
  }
  return null;
}

/** 一つの跡を同時に片付ける人数の上限。 */
const CLEAR_HANDS = 2;
/** 経路が求められずに諦めた跡（その時まで選ばない。手が届かない跡を選び続けて、ほかの採集に回らなくならないように）。 */
const clearGaveUp = new WeakMap<Building, number>();
/** 諦めた跡を、もう一度選ぶまでの秒。 */
const CLEAR_RETRY = 240;

/** 集落の、落ちた町の跡を片付けに行く（近い物から。立つ所のない跡には行かない）。 */
function clearTask(g: Game, r: Resident): boolean {
  const home = sOf(g, r)!;
  // 夕方近くには始めない（運び終える前に日が暮れる）。
  if (g.clock.t > dayLen(g.cal, g.clock.day) * 0.6) return false;
  const taken = new Map<number, number>();
  for (const o of g.rOf(home)) if (o !== r && o.task?.kind === 'clear' && o.task.phase !== 2) taken.set(o.task.targetId, (taken.get(o.task.targetId) ?? 0) + 1);
  let best: Building | null = null, bd = Infinity;
  const short = stoneShort(g, home);
  for (const b of g.bOf(home)) {
    if (!clearable(g, home, b, short) || (taken.get(b.id) ?? 0) >= CLEAR_HANDS || (clearGaveUp.get(b) ?? -Infinity) > nowOf(g)) continue;
    const d = dist(b.doorX, b.doorY, r.x, r.y);
    if (d < bd && standCell(g.world, b.doorX, b.doorY) >= 0) { bd = d; best = b; }
  }
  if (!best) return false;
  const k = standCell(g.world, best.doorX, best.doorY);
  const at = k === g.world.cellOf(best.doorX, best.doorY) ? { x: best.doorX, y: best.doorY } : cellCenter(k);
  setTask(g, r, 'clear', at.x, at.y, best.id);
  return true;
}

/** 浄化した場所から資材を回収する（木と石。鉄は主人公と NPC の騎士だけが持ち帰る）。 */
function salvageTask(g: Game, r: Resident): boolean {
  const home = sOf(g, r)!;
  const taken = new Map<number, number>();
  for (const o of g.rOf(home)) if (o !== r && o.task?.kind === 'salvage') taken.set(o.task.targetId, (taken.get(o.task.targetId) ?? 0) + 1);
  let best = -1, bd = 1300;
  for (const s of g.world.sites) {
    const st = g.siteState[s.id];
    if (!s.purified || st.wood + st.stone <= 0 || (taken.get(s.id) ?? 0) >= 2) continue;
    const d = dist(s.x, s.y, home.x, home.y);
    if (d < bd) { bd = d; best = s.id; }
  }
  if (best < 0) return false;
  // 夕方近くには遠出しない。
  if (g.clock.t > dayLen(g.cal, g.clock.day) * 0.6) return false;
  const s = g.world.sites[best];
  const ruins = g.world.props.filter((p) => p.kind === 'ruin' && dist(p.x, p.y, s.x, s.y) < s.r);
  const p = ruins.length ? ruins[g.rng.int(0, ruins.length - 1)] : null;
  const a = g.rng.range(0, Math.PI * 2);
  const x = p ? p.x + Math.cos(a) * 24 : s.x + Math.cos(a) * 20, y = p ? p.y + Math.sin(a) * 24 : s.y + Math.sin(a) * 20;
  setTask(g, r, 'salvage', x, y, best);
  return true;
}

export function nearestProp(g: Game, r: Resident, kind: 'tree' | 'rock' | 'herb', range = WORK_RANGE): number | null {
  const home = sOf(g, r)!;
  const taken = new Set(g.rOf(home).filter((o) => o !== r && (o.task?.kind === 'chop' || o.task?.kind === 'mine')).map((o) => o.task!.targetId));
  const { x: vx, y: vy } = home;
  const near: { i: number; d: number }[] = [];
  const props = g.world.props;
  // 墓所や廃村には近づかない（祭壇の立つ場所のうち、この範囲にかかる物だけを先に選ぶ）。
  const avoid = g.world.sites.filter((s) => Math.abs(s.x - vx) < range + s.r + 60 && Math.abs(s.y - vy) < range + s.r + 60 && sourceUp(g, s));
  // 集落のまわりのマスの物だけを見る（世界じゅうの物をなめない。World.eachPropNear）。
  g.world.eachPropNear(vx - range, vy - range, vx + range, vy + range, (i) => {
    const p = props[i];
    if (p.kind !== kind || p.amount <= 0 || p.hidden || taken.has(i)) return;
    if (Math.abs(p.x - vx) > range || Math.abs(p.y - vy) > range) return;
    if (avoid.some((s) => dist(p.x, p.y, s.x, s.y) < s.r + 60)) return;
    const d = dist(p.x, p.y, vx, vy);
    if (d < range) near.push({ i, d });
  });
  // 近い順。同じ近さなら番号の若い順（マスの順に拾うので、番号で揃える）。
  near.sort((a, b) => a.d - b.d || a.i - b.i);
  // 木と岩は、そばに立つ所があり、そこへ歩いて行ける物だけ（まわりを木に囲まれた木・木の輪の中の木は採れない）。
  // 立つ所のない物は、地面のバージョンと歩ける所のバージョンごとにキャッシュし、深い森で、囲まれた木を何度も調べ直さない。
  const w = g.world;
  const ver = `${w.baseVersion}:${w.navVersion}`;
  if (noSpotVer.get(w) !== ver) { noSpotVer.set(w, ver); noSpot.set(w, new Set()); }
  const none = noSpot.get(w)!;
  for (const c of near) {
    if (kind === 'herb') return c.i;
    if (none.has(c.i)) continue;
    const at = gatherSpot(g, c.i);
    if (!at) { none.add(c.i); continue; }
    if (sameLand(w, r.x, r.y, at.x, at.y)) return c.i;
  }
  return null;
}

/** 倒れた獲物を拾える距離（立つ所の真ん中から獲物まで）。 */
const PICKUP_REACH = 14;

/** 倒れた獲物を拾う時に立つ所：獲物のそばの立てる所。手の届くそばに立てる所がなければ null。 */
function pickupSpot(g: Game, x: number, y: number): { x: number; y: number } | null {
  const k = standCell(g.world, x, y);
  if (k < 0) return null;
  if (k === g.world.cellOf(x, y)) return { x, y };
  const c = cellCenter(k);
  return dist(c.x, c.y, x, y) <= PICKUP_REACH ? c : null;
}

/** 骨を弔う時に立つ所：骨の下・上・左・右・骨の上の順に、骨に手が届き、柵や壁を挟まず、司祭と同じ陸（川の向こうでない）の所。どこにも立てなければ null。 */
const BONE_SIDES = [[0, 6], [0, -6], [-6, 0], [6, 0], [0, 0]] as const;
function boneSpot(g: Game, r: Resident, bone: { x: number; y: number }): { x: number; y: number } | null {
  for (const [dx, dy] of BONE_SIDES) {
    const x = bone.x + dx, y = bone.y + dy;
    const k = standCell(g.world, x, y);
    if (k < 0) continue;
    const sp = k === g.world.cellOf(x, y) ? { x, y } : cellCenter(k);
    if (dist(sp.x, sp.y, bone.x, bone.y) <= PICKUP_REACH && !wallBetween(g.world, sp.x, sp.y, bone.x, bone.y) && sameLand(g.world, r.x, r.y, sp.x, sp.y)) return sp;
  }
  return null;
}

/**
 * 倒れた獲物をやめて、その日のうちは狙わない（r.huntGaveUp。夜明けに消す）。近づけずに諦めた獲物
 * （柵の囲いの中・川の向こう）を、選び直して一日じゅう拾いに行き続けないように。
 */
function quitHunt(r: Resident, id: number): void {
  (r.huntGaveUp ??= []).push(id);
  r.task = null;
  r.moving = false;
}

/**
 * 獲物を追う経路探索のマスの上限。狩人は集落からの直線の遠さで獲物を選ぶので、川や森を大回りしないと届かない獲物を選ぶと、
 * 獲物が動いて経路を求め直すたびに大きな経路探索になる（1 フレームが重くなる）。上限の中で届かない獲物は狙わない。
 */
const HUNT_PATH = 4000;

/** 狩人が門を出て立つ、門の外への遠さ。 */
const GATE_OUT = 24;

/** (x, y) にいちばん近い門。 */
function nearestGate(s: Settlement, x: number, y: number): GatePos {
  let best = s.gates[0], bd = Infinity;
  for (const gt of s.gates) {
    const d = dist(gt.x, gt.y, x, y);
    if (d < bd) { bd = d; best = gt; }
  }
  return best;
}

function pickAnimal(g: Game, r: Resident) {
  const home = sOf(g, r)!;
  let best = null as Game['animals'][number] | null, bd = HUNT_PICK;
  const taken = new Set(g.residents.filter((o) => o !== r && o.alive && o.task?.kind === 'hunt').map((o) => o.task!.targetId));
  for (const a of g.animals) {
    if (taken.has(a.id) || r.huntGaveUp?.includes(a.id)) continue;
    const d = dist(a.x, a.y, home.x, home.y);
    if (d >= bd) continue;
    // 別の陸（橋も浅瀬もない川向こうなど）の獲物は選ばない（経路がなく、岸へまっすぐ歩くだけになる）。
    if (!sameLand(g.world, home.x, home.y, a.x, a.y)) continue;
    // 倒れたまま拾えない所（水の中・幹の奥）にある獲物は選ばない。
    if (a.state === 'down' && !pickupSpot(g, a.x, a.y)) continue;
    bd = d;
    best = a;
  }
  return best;
}

/** 建物を建てる・直す時に立つ場所。 */
export function workSpot(g: Game, b: Building): { x: number; y: number } {
  if (isWall(b.type)) {
    // 輪の内側から作業する（真ん中が深い水にかかる柵は、陸にかかる端の内から。World.fenceWorkSpot）。
    const s = g.settlement(b.sid)!;
    const dx = b.x - s.x, dy = b.y - s.y, l = Math.hypot(dx, dy) || 1;
    // 付け柵は水の上に立つので、岸の氷か陸から建てる（Village.iceWorkSpot）。
    const ice = b.winter ? Village.iceWorkSpot(g, s, b.x, b.y) : null;
    if (ice) return ice;
    const at = g.world.fenceWorkSpot(s.x, s.y, b.x, b.y, b.rot);
    if (at) return at;
    return { x: b.x - (dx / l) * FENCE_WORK, y: b.y - (dy / l) * FENCE_WORK };
  }
  return { x: b.doorX, y: b.doorY };
}

function runTask(g: Game, r: Resident, dt: number, home = sOf(g, r)!): void {
  const t = r.task!;
  r.state = 'walk';
  switch (t.kind) {
    case 'wander':
      if (walkTo(g, r, t.x, t.y, dt)) {
        r.state = 'idle';
        t.t += dt;
        if (t.t > g.rng.range(3, 8)) r.task = null;
      }
      return;
    case 'pray':
      if (walkTo(g, r, t.x, t.y, dt)) {
        // 着いたら、墓地・聖堂へ向かって片膝をつき、手を合わせて祈る（Motion.holdOf の 'pray'）。
        r.state = 'work';
        r.moving = false;
        r.heading = -Math.PI / 2;
        const prev = t.t;
        t.t += dt;
        if (t.t > 12) r.task = null;
        // 司祭は祈っている間も、手当ての要る人がいれば祈りをやめて診に行く（§40）。
        else if (r.job === 'priest' && Math.floor(prev / 1.5) !== Math.floor(t.t / 1.5) && hurtTarget(g, r, home)) r.task = null;
      }
      return;
    case 'eat': {
      const b = g.building(t.targetId);
      if (!b) { r.task = null; return; }
      if (walkToDoor(g, r, b, dt, 6)) {
        if (r.carrying) deposit(g, r);
        if (home.stock.food >= 1) {
          home.stock.food -= 1;
          r.satiety = Math.min(100, r.satiety + 55);
          r.lastAte = g.clock.day;
        }
        r.task = null;
      }
      return;
    }
    case 'chop':
    case 'mine': {
      const p = g.world.props[t.targetId];
      if (t.phase === 0) {
        if (!p || p.amount <= 0) { r.task = null; return; }
        if (walkTo(g, r, t.x, t.y, dt, 7)) beginWork(r, t);
        return;
      }
      if (t.phase === 1) {
        // 切っている間に、ほかの誰か（数字で進める集落の木切りも。growth.ts）が切り尽くした。
        if (!p || p.amount <= 0) { r.task = null; return; }
        r.state = 'work';
        r.moving = false;
        const hit = strike(r, dt, WORK_RATE);
        faceToward(r, p.x, p.y);
        t.t += dt;
        // 打つ瞬間（描く姿の「打つ」フレーム）に、音と木屑・石片（薬草を摘む時は、小さな音と葉くず）。
        if (hit) {
          const herb = p.kind === 'herb';
          g.play(herb ? 'pick_up' : t.kind === 'chop' ? 'chop' : 'mine', p.x, p.y, 0.5);
          const back = Math.atan2(r.y - p.y, r.x - p.x);
          // 薬草は、引き抜いた所から少しの葉くずと土がこぼれる。
          if (herb) g.addFx({ kind: 'chips', x: p.x, y: p.y, z: 2, life: 0.4, color: 'leaf', angle: back });
          else g.addFx({ kind: 'chips', x: p.x, y: p.y, z: t.kind === 'chop' ? 9 : 4, life: 0.55, color: t.kind === 'chop' ? 'wood' : 'stone', angle: back });
        }
        if (struckDone(t, 5.2, hit, WORK_RATE)) {
          p.amount--;
          const gm = yieldMul(r, 'gather');
          pickUp(g, r, p.kind === 'herb' ? { res: 'herb', amt: 1 } : t.kind === 'chop' ? { res: 'wood', amt: Math.round(5 * workMul(g, home, 'wood') * sickMul(r) * gm) } : { res: 'stone', amt: Math.round(3 * workMul(g, home, 'stone') * sickMul(r) * gm) });
          if (p.amount <= 0) {
            if (p.kind === 'tree') p.kind = 'stump';
            g.world.clearProp(t.targetId);
            g.flowDirty = true; // 屍者の進路も、開いた所を通るよう計算し直す
          }
          t.phase = 2;
          const st = storeFor(g, r);
          if (st) { t.x = st.doorX; t.y = st.doorY; t.targetId = st.id; } else r.task = null;
        }
        return;
      }
      carryHome(g, r, dt);
      return;
    }
    case 'farm': {
      const b = g.building(t.targetId);
      if (!b || b.progress < 1) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, t.x, t.y, dt, 10)) beginWork(r, t);
        return;
      }
      if (t.phase === 1) {
        r.state = 'work';
        r.moving = false;
        const hit = strike(r, dt, 2.5);
        // 畝に沿って、畑の真ん中の側を向く（畝は畑のモデルの横の向き。歩いてきた向きのまま鍬を振らない）。
        const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
        const side = (b.x - r.x) * ca + (b.y - r.y) * sa >= 0 ? 1 : -1;
        faceToward(r, r.x + ca * side, r.y + sa * side);
        t.t += dt;
        // 鍬が土に入る瞬間（描く姿の「打つ」フレーム）に、土を打つ鈍い音と土くれ。
        // 実った畑では、穂を引き抜く瞬間に、茎のこすれる乾いた音と、こぼれる藁くず。
        if (hit) {
          if (b.growth! >= 1) {
            g.play('reap', r.x, r.y, 0.3);
            g.addFx({ kind: 'chips', x: r.x + Math.cos(r.heading) * 4, y: r.y + Math.sin(r.heading) * 4, z: 3, life: 0.45, color: 'straw', angle: r.heading + Math.PI });
          } else {
            g.play('hoe', r.x, r.y, 0.3);
            g.addFx({ kind: 'chips', x: r.x + Math.cos(r.heading) * 7, y: r.y + Math.sin(r.heading) * 7, z: 1, life: 0.45, color: 'soil', angle: r.heading + Math.PI });
          }
        }
        if (b.growth! >= 1) {
          if (struckDone(t, 6, hit, 2.5)) {
            const harvest = Math.round((seasonOf(g.cal, g.clock.day) === 2 ? 12 : 9) * workMul(g, home, 'farm') * sickMul(r) * yieldMul(r, 'farm'));
            b.growth = 0;
            harvestFx(g, b.x, b.y);
            pickUp(g, r, { res: 'food', amt: harvest });
            tally(home, 'harvest', harvest);
            Events.first(g, r, 'harvest', '初めて、自分の畑を刈り入れた。');
            t.phase = 2;
            const st = storeFor(g, r);
            if (st) { t.targetId = st.id; t.x = st.doorX; t.y = st.doorY; } else r.task = null;
            Village.afterHarvest(g, b);
          }
        } else if (struckDone(t, 9, hit, 2.5)) {
          // 穢れた地面の上の畑は実らない（設計書 §19）。
          if (seasonOf(g.cal, g.clock.day) !== 3 && !g.world.blightAt(b.x, b.y)) b.growth = Math.min(1, b.growth! + 0.06);
          r.task = null;
        }
        return;
      }
      carryHome(g, r, dt);
      return;
    }
    case 'hunt': {
      if (t.phase === 2) { carryHome(g, r, dt); return; }
      const an = g.animals.find((a) => a.id === t.targetId);
      if (!an) { r.task = null; return; }
      // 射た後は、放った手が抜けて弓を下ろすまで、その場に立つ（描く姿のため。Motion.huntFrame）。
      if (t.phase === 1 && (t.n ?? 0) > 0 && t.t < Motion.HUNT_FOLLOW) {
        r.state = 'work';
        r.moving = false;
        t.t += dt;
        return;
      }
      if (an.state === 'down') {
        // 倒れた獲物が木の幹や水際に掛かっていれば、そばの立てる所まで歩いて拾う（設計書 §31）。
        // 手の届くそばに立てる所がなければ、拾いに行けない。
        const at = pickupSpot(g, an.x, an.y);
        if (!at) { r.task = null; return; }
        tookGiveUp(r);
        const reached = walkTo(g, r, at.x, at.y, dt, 6);
        // 拾うのは、拾う所に着いた時だけ。近づけずに諦めたら（川や柵の向こうで経路がない時も）、その日のうちは狙わない。
        if (tookGiveUp(r)) { quitHunt(r, an.id); return; }
        if (reached) {
          const food = Math.round((an.kind === 'boar' ? 10 : an.kind === 'deer' ? 8 : 3) * workMul(g, home, 'hunt') * yieldMul(r, 'hunt'));
          Events.first(g, r, 'hunt', '初めて、自分の矢で獲物を仕留めた。');
          g.animals = g.animals.filter((a) => a !== an);
          pickUp(g, r, { res: 'food', amt: food });
          t.phase = 2;
          const st = storeFor(g, r);
          if (st) { t.targetId = st.id; t.x = st.doorX; t.y = st.doorY; } else r.task = null;
        }
        return;
      }
      const d = dist(r.x, r.y, an.x, an.y);
      if (d > HUNT_REACH || t.phase === 0) {
        if (d <= HUNT_REACH) { t.phase = 1; t.t = 0; t.n = 0; }
        else {
          t.phase = 0;
          // 柵の内にいて獲物が外なら、まず獲物に近い門の外へ出る（柵の内から獲物まで経路を求めると、門まで回るだけでマスを多く調べる）。
          // 柵が立っている集落だけ（門の位置は、柵がなくても決まっている）。柵の内外を先に見て、建物をなめる回数を減らす。
          const gate = home.gates.length > 0 && inRing(home, r.x, r.y) && !inRing(home, an.x, an.y)
            && g.bOf(home).some((b) => isWall(b.type) && b.progress >= 1 && !b.broken) ? nearestGate(home, an.x, an.y) : null;
          if (gate) {
            const l = Math.hypot(gate.x - home.x, gate.y - home.y) || 1;
            const there = walkToSpot(g, r, gate.x + ((gate.x - home.x) / l) * GATE_OUT, gate.y + ((gate.y - home.y) / l) * GATE_OUT, dt, 8);
            // 門まで出る間は、獲物を追う時間（40 秒）に数えない。
            // 門の外へ出られない（門の先が塞がっている・歩みを諦めた）：その獲物は、その日のうちはあきらめる。
            if ((there && inRing(home, r.x, r.y)) || r.task !== t) { (r.huntGaveUp ??= []).push(an.id); r.task = null; }
            return;
          }
          walkTo(g, r, an.x, an.y, dt, 60, true, HUNT_PATH);
          // このフレームに求めた経路が、上限まで探しても見つからなかった（回り道をしないと届かない）か、まったくない（水や塞がりに
          //   囲まれている）獲物は、あきらめて、もう狙わない。経路がない時は walkTo が数えるのを打ち切って歩き続けるので、ここで見る。
          //   立っているマスが歩けない（建物に押し込まれた）時は経路が求められないだけなので、経路がないとは数えない。
          if (g.walkNodes > HUNT_PATH || (g.walkNoPath && residentPassable(g.world, g.world.cellOf(r.x, r.y)))) { (r.huntGaveUp ??= []).push(an.id); r.pathFail = 0; r.task = null; return; }
          t.t += dt;
          if (t.t > 40) r.task = null;
        }
        return;
      }
      r.state = 'work';
      r.moving = false;
      faceToward(r, an.x, an.y);
      t.t += dt;
      // 弓を上げる → 引き絞って狙う → 放つ（Motion.huntFrame）。放つ瞬間に弦の音と矢。
      if (t.t >= Motion.HUNT_SHOT) {
        t.t = 0;
        t.n = (t.n ?? 0) + 1;
        // 当たるかは、遠さ・闇・天気・獲物の大きさ・狩りの腕から（huntMiss）。
        const hit = !g.rng.chance(huntMiss(g, r, d, an));
        // 外れた矢は、獲物が動いていればその後ろへ、止まっていれば遠い時は手前・近い時は向こうへ落ちる（見張りの矢と同じ。missSpot）。
        const miss = hit ? null : missSpot(r.x, r.y, { x: an.x, y: an.y, heading: an.heading, moving: an.state === 'run' || an.state === 'walk' }, d, HUNT_REACH);
        const tx = miss ? miss.x : an.x, ty = miss ? miss.y : an.y;
        const fly = 0.12 + d / 420;
        const n = g.fx.length;
        g.addFx({ kind: 'arrow', x: r.x, y: r.y, z: 14, tx, ty, tz: hit ? 5 : 0, life: hit ? fly + 0.15 : fly + ARROW_STUCK, fly }); // 外れた矢は刺さって残る（§36）
        g.play('bow', r.x, r.y, 0.35);
        // 傷・倒れる・驚いて逃げるは、矢が着いた時（landShots）。
        g.shots.push({ t: fly, aid: an.id, hit, dmg: HUNT_DMG, style: 'pierce', fx: r.x, fy: r.y, fly: hit && g.fx.length > n ? g.fx[n] : undefined });
      }
      return;
    }
    case 'forge': {
      const b = g.building(t.targetId);
      if (!b || !isStanding(b) || !home.forge || g.night) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkToDoor(g, r, b, dt, 8)) beginWork(r, t);
        return;
      }
      r.state = 'work';
      r.moving = false;
      const hit = strike(r, dt, 3);
      faceToward(r, b.x, b.y);
      t.t += dt;
      if (hit) {
        g.play('anvil', b.x, b.y, 0.35);
        g.addFx({ kind: 'spark', x: b.x + b.w * 0.1, y: b.y + b.d * 0.15, z: 8, life: 0.3 });
      }
      // 槌が金床に当たるたびに、一振り分ずつ打ち進める（打ち上がるのも槌の当たった時）。
      if (hit && forgeWork(g, home, hit)) {
        g.note(r, `${Hero.heroCall(g)}のために武具を打ち上げた。`);
        r.task = null;
      } else if (t.t > 40) r.task = null; // ときどき手を休めて食べに行けるように
      return;
    }
    case 'fletch': {
      // 狩人が倉（なければ家）の戸口で、木材から矢を作る（§36）。
      const b = g.building(t.targetId);
      if (!b || !isStanding(b) || g.night || home.stock.wood < 1 || (home.arrows ?? 0) >= Watch.ARROW_CAP) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkToDoor(g, r, b, dt, 8)) { t.phase = 1; t.t = 0; }
        return;
      }
      r.state = 'work';
      r.moving = false;
      r.anim += dt * 2;
      // 小刀を引き切る瞬間（描く姿の「削る」フレーム）に、木を削る小さな音と削り屑。
      if (beatHit(r.anim - dt * 2, r.anim)) {
        g.play('whittle', r.x, r.y, 0.35);
        g.addFx({ kind: 'chips', x: r.x + Math.cos(r.heading) * 3, y: r.y + Math.sin(r.heading) * 3, z: 8, life: 0.4, color: 'shaving', angle: r.heading - Math.PI / 2 });
      }
      const prev = t.t;
      t.t += dt;
      if (Math.floor(prev / Watch.FLETCH_TIME) !== Math.floor(t.t / Watch.FLETCH_TIME)) {
        home.stock.wood -= 1;
        home.arrows = Math.min(Watch.ARROW_CAP, (home.arrows ?? 0) + Watch.ARROWS_PER_WOOD);
        practice(g, r, 'hunt', 1);
      }
      if (t.t > 40) r.task = null; // ときどき手を休めて食べに行けるように
      return;
    }
    case 'salvage': {
      const s = g.world.sites[t.targetId];
      const st = g.siteState[t.targetId];
      if (t.phase === 2) { carryHome(g, r, dt); return; }
      if (!s || !s.purified || st.wood + st.stone <= 0) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, t.x, t.y, dt, 8)) beginWork(r, t);
        else if ((r.pathFail ?? 0) > 2) r.task = null;
        return;
      }
      r.state = 'work';
      r.moving = false;
      const hit = strike(r, dt, 3);
      t.t += dt;
      if (hit) {
        g.play('mine', r.x, r.y, 0.4);
        g.addFx({ kind: 'chips', x: r.x + Math.cos(r.heading) * 8, y: r.y + Math.sin(r.heading) * 8, z: 3, life: 0.5, color: 'stone', angle: r.heading + Math.PI });
      }
      if (struckDone(t, 6, hit, 3)) {
        const stone = st.stone > 0 && (st.wood <= 0 || home.stock.stone * 1.4 < home.stock.wood || g.rng.chance(0.5));
        const amt = stone ? Math.min(4, st.stone) : Math.min(5, st.wood);
        if (stone) st.stone -= amt; else st.wood -= amt;
        pickUp(g, r, { res: stone ? 'stone' : 'wood', amt });
        t.phase = 2;
        const store = storeFor(g, r);
        if (store) { t.x = store.doorX; t.y = store.doorY; t.targetId = store.id; } else r.task = null;
      }
      return;
    }
    case 'clear': {
      if (t.phase === 2) { carryHome(g, r, dt); return; }
      const b = g.building(t.targetId);
      if (!b || !isRemnant(b.type)) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, t.x, t.y, dt, 8)) { beginWork(r, t); faceToward(r, b.x, b.y); }
        else if ((r.pathFail ?? 0) > 2) { clearGaveUp.set(b, nowOf(g) + CLEAR_RETRY); r.task = null; }
        return;
      }
      r.state = 'work';
      r.moving = false;
      const hit = strike(r, dt, 3);
      t.t += dt;
      if (hit) {
        g.play('mine', r.x, r.y, 0.4);
        g.addFx({ kind: 'chips', x: r.x + Math.cos(r.heading) * 8, y: r.y + Math.sin(r.heading) * 8, z: 3, life: 0.5, color: b.type === 'wallstub' ? 'stone' : 'wood', angle: r.heading + Math.PI });
      }
      if (struckDone(t, 6, hit, 3)) {
        const got = clearStep(g, b, CLEAR_TAKE);
        if (!got) { r.task = null; return; }
        pickUp(g, r, got);
        t.phase = 2;
        const store = storeFor(g, r);
        if (store) { t.x = store.doorX; t.y = store.doorY; t.targetId = store.id; } else r.task = null;
      }
      return;
    }
    case 'build': {
      const b = g.building(t.targetId);
      if (!b) { r.task = null; return; }
      if (b.upgrade && b.progress >= 1 && !b.broken) { runUpgrade(g, r, b, dt); return; }
      const repairing = b.progress >= 1;
      // 直しの木材は、着いてから払う（着けずに諦めて選び直すたびに払わないように。§31）。
      const short = repairing && t.phase === 0 ? !t.paid && (b.broken || b.hp < b.maxHp) && home.stock[repairRes(b)] < repairCost(b) : !payFor(g, home, b, t);
      if (short) { r.task = null; idleFor(g, r); return; }
      if (repairing && !b.broken && b.hp >= b.maxHp) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, t.x, t.y, dt, 8)) beginWork(r, t);
        return;
      }
      r.state = 'work';
      r.moving = false;
      // 槌が当たるたびに、一振り分ずつ建ち・直る（出来上がるのも槌の当たった時）。
      const hit = strike(r, dt, 3);
      faceToward(r, b.x, b.y);
      const work = BUILD_DEFS[b.type].work;
      t.t += dt;
      if (!hit) return;
      g.play('hammer', b.x, b.y, 0.45);
      if (repairing) {
        b.hp = Math.min(b.maxHp, b.hp + (b.maxHp / (work * 0.8)) * hit);
        if (b.hp >= b.maxHp) {
          finishRepair(g, b);
          r.task = null;
        }
      } else {
        b.progress = Math.min(1, b.progress + (hit / work) * yieldMul(r, 'build'));
        if (b.progress >= 1) {
          completed(g, b, r);
          r.task = null;
        }
      }
      return;
    }
    case 'heal': {
      const o = g.resident(t.targetId);
      const at = o ? healAt(g, o) : null;
      if (!o || !at) { r.task = null; return; }
      const kb = at.kb, ox = at.x, oy = at.y;
      // 相手との間が縮まらないまま 20 秒たったら、やめてほかの仕事へ（§40）。遠い相手へ歩いて近づいている間は数えない。
      // 柵の輪の外へ離れた相手は、柵の外まで追わず、その場で待つ（昼。待つ間も数える）。諦めた相手は、しばらく選び直さない。
      const d = dist(r.x, r.y, ox, oy);
      const away = !inHealRange(ox, oy, home);
      // 夜は外で待たず、聖堂へ戻る（外は危ない。§40。戻れば nightPriest がその夜のうちにまた診られるようにする）。
      if (away && g.night) { r.task = null; return; }
      const ch = chaseT.get(t) ?? { t: 0, d };
      if (away || (t.phase === 0 && d > ch.d - dt * 4)) ch.t += dt;
      ch.d = d;
      chaseT.set(t, ch);
      if (ch.t > HEAL_CHASE) { healGaveUp.set(r, { id: o.id, until: nowOf(g) + GIVE_UP_WAIT }); r.task = null; return; }
      if (away) { t.phase = 0; t.t = 0; t.x = ox; t.y = oy; r.pathFor = ''; r.moving = false; r.state = 'idle'; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, ox, oy, dt, 10)) { t.phase = 1; t.t = 0; }
        else if (dist(t.x, t.y, ox, oy) > 20) { t.x = ox; t.y = oy; r.pathFor = ''; }
        return;
      }
      // 相手が歩み去ったら、追い直す。
      if (dist(r.x, r.y, ox, oy) > 24) { t.phase = 0; t.x = ox; t.y = oy; r.pathFor = ''; return; }
      r.state = 'work';
      r.moving = false;
      faceToward(r, ox, oy);
      // 近くに敵がいる間は、手当てを始めずに待つ。いなければ、相手は立ち止まってこちらを向く（§40）。
      // 吊られている屍・高く舞う鴉は数えない。待つ間も追う秒に数え、いつまでも立ち尽くさない。
      if (enemyNear(g, ox, oy)) { ch.t += dt; t.t = 0; return; }
      held.set(kb ?? o, { x: r.x, y: r.y, until: nowOf(g) + 0.3 });
      const prev = t.t;
      t.t += dt;
      // 手当ての間、静かな祈りの音（弔い・清めと同じく 2 秒ごと。§40）。
      if (Math.floor(prev / 2) !== Math.floor(t.t / 2)) g.play('heal', ox, oy, 0.25);
      if (t.t >= 4) {
        if (o.infectedDay != null) Funeral.treatInfection(g, home, o, r);
        else if (kb) kb.hp = Math.min(kb.maxHp, kb.hp + 0.4 * kb.maxHp * yieldMul(r, 'heal'));
        else o.hp = Math.min(capOf(o), o.hp + 40 * yieldMul(r, 'heal'));
        g.bandaged.set(o.id, g.clock.day);
        g.addFx({ kind: 'heal', x: ox, y: oy, z: 10, life: 1 });
        g.play('heal', ox, oy, 0.5);
        held.delete(kb ?? o);
        const call = nightCall.get(r);
        if (call && call.rid === o.id) call.done = true;
        r.task = null;
      }
      return;
    }
    case 'cleanse': {
      // 司祭が出向いた先で、骨を二つまで弔い、清める（§20）。
      const site = g.world.sites[t.targetId];
      if (!site || Miasma.sourceUp(g, site) || g.clock.t > dayLen(g.cal, g.clock.day) * 0.7) { r.task = null; return; }
      // 今夜起き上がる亡骸が集落にあれば、そちらを先に（引き返す）。
      if (Funeral.corpsesOf(g, home).some((c) => c.riseDay <= g.clock.day)) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkTo(g, r, t.x, t.y, dt, 14)) {
          t.phase = 1; t.t = 0; t.n = 0; g.boneAim.delete(r.id);
          // 主の骸が残っていれば、着いてまず火に送る（§51。燃える間に骨を弔い、清める）。
          if (g.siteState[site.id].remains) Miasma.lightPyre(g, site, `司祭${r.name}`, r.id);
        }
        else if ((r.pathFail ?? 0) > 2) r.task = null;
        return;
      }
      if (t.phase === 1) {
        // 弔う骨は、今日は手が届かないと分かった骨（g.boneSkip。司祭ごと）を除いた、一番近い骨。決めた骨は、弔うか外すまで
        //   変えない（立つ所は骨から離れていることがあり、着いた所でほかの骨の方が近いと、二つの骨の間を行き来した）。
        let bskip = g.boneSkip.get(r.id);
        if (!bskip) g.boneSkip.set(r.id, (bskip = new Set()));
        const skipB = bskip;
        let bone: Remains | undefined;
        if ((t.n ?? 0) < 2) {
          const bones = Miasma.bonesOf(g, site).filter((b) => !skipB.has(b.id));
          const aim = g.boneAim.get(r.id);
          bone = bones.find((b) => b.id === aim) ?? bones.sort((a, b) => dist(a.x, a.y, r.x, r.y) - dist(b.x, b.y, r.x, r.y))[0];
          if (bone && bone.id !== aim) { g.boneAim.set(r.id, bone.id); t.t = 0; }
        }
        // 祈っていた骨がなくなった（ほかの者が弔った）ら、祈った時を清めに持ち越さない。
        if (!bone && g.boneAim.delete(r.id)) t.t = 0;
        // 骨のそばの立つ所（boneSpot）に着くまで歩く。着いたかは walkTo に聞く（骨との距離で見ると、立つ所が骨から離れている時に、
        //   着いても歩く姿のまま止まり続けた）。近くても柵越しなら、立つ所へ回る。立つ所がない・近づけずに諦めた骨は、
        //   今日はもう選ばない（ほかの骨か清めへ移る。離れた所から弔わない）。
        if (bone && (dist(bone.x, bone.y, r.x, r.y) > 10 || wallBetween(g.world, r.x, r.y, bone.x, bone.y) || !sameLand(g.world, r.x, r.y, bone.x, bone.y))) {
          const sp = boneSpot(g, r, bone);
          if (!sp) { skipB.add(bone.id); return; }
          tookGiveUp(r);
          if (!walkTo(g, r, sp.x, sp.y, dt, 8)) {
            // 近づけずに諦めたら（walkTo は仕事を空にする）、その骨を外して清めを続ける。
            if (tookGiveUp(r)) { skipB.add(bone.id); r.task = t; }
            return;
          }
        }
        // 弔う骨がもうなければ、清める所へ戻ってから清める（骨へ回り込んで諦めた所で清めないように）。戻れずに
        //   諦めたら（walkTo は仕事を空にする）、今日の清めはやめる（離れた所から清めない）。
        if (!bone) {
          const back = standPoint(g, t.x, t.y);
          if (dist(r.x, r.y, back.x, back.y) > 14) {
            tookGiveUp(r);
            walkTo(g, r, back.x, back.y, dt, 14);
            tookGiveUp(r);
            return;
          }
        }
        r.state = 'work';
        r.moving = false;
        r.anim += dt * 2;
        const prev = t.t;
        t.t += dt;
        if (prayChime(prev, t.t, r.job === 'priest')) g.play('heal', r.x, r.y, 0.25);
        if (bone && t.t >= 6) { Miasma.buryBoneHere(g, bone, r); t.n = (t.n ?? 0) + 1; t.t = 0; return; }
        if (!bone && t.t >= 8) {
          Miasma.cleanse(g, site, r);
          // 祓い手は強く清めるが、穢れに触れて病むことがある（§26 G）。
          if (r.job === 'exorcist') { Miasma.cleanse(g, site, null); if (g.rng.chance(0.08)) Funeral.infect(g, r); }
          g.addFx({ kind: 'heal', x: r.x, y: r.y, z: 10, life: 1.5 });
          r.task = null;
        }
      }
      return;
    }
    case 'market':
      if (walkTo(g, r, t.x, t.y, dt, 10)) Holy.unload(g, r);
      else if ((r.pathFail ?? 0) > 2) { if (r.carrying) { home.stock.food += r.carrying.amt; r.carrying = null; } r.task = null; }
      return;
    case 'haul': {
      // 亡骸を弔いの場まで運ぶ（設計書 §19）。
      const c = Funeral.corpseOf(g, t.targetId);
      if (!c || (c.carrier != null && c.carrier !== r.id) || c.sid !== home.id) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkToSpot(g, r, c.x, c.y, dt, 8)) {
          const hasPriest = g.rOf(home).some((o) => o.job === 'priest' && o.age >= 15);
          const kind = Funeral.riteKind(g, home, c, hasPriest);
          if (!kind) { r.task = null; return; }
          const p = Funeral.riteSpot(g, home, kind);
          c.carrier = r.id;
          const q = standPoint(g, p.x, p.y);
          t.phase = 2; t.x = q.x; t.y = q.y;
          r.pathFor = '';
          g.play('pick_up', r.x, r.y, 0.5);
        } else if ((r.pathFail ?? 0) > 2) r.task = null;
        return;
      }
      if (walkTo(g, r, t.x, t.y, dt, 6)) {
        c.carrier = undefined;
        c.x = t.x; c.y = t.y;
        c.staged = true;
        const hasPriest = g.rOf(home).some((o) => o.job === 'priest' && o.age >= 15);
        if (r.job === 'priest' || !hasPriest) setTask(g, r, 'rite', c.x, c.y, c.id);
        else r.task = null;
      }
      return;
    }
    case 'rite': {
      const c = Funeral.corpseOf(g, t.targetId);
      if (!c || c.carrier != null || c.sid !== home.id) { r.task = null; return; }
      if (t.phase === 0) {
        if (walkToSpot(g, r, c.x, c.y + 6, dt, 8)) { t.phase = 1; t.t = 0; }
        return;
      }
      r.state = 'work';
      r.moving = false;
      r.anim += dt * 2;
      faceToward(r, c.x, c.y);
      const prev = t.t;
      t.t += dt;
      if (prayChime(prev, t.t, r.job === 'priest')) g.play('heal', c.x, c.y, 0.25);
      const total = (Funeral.RITE_SECONDS * (r.job === 'priest' ? 1 : 2)) / yieldMul(r, 'rite');
      if (t.t >= total) {
        if (!Funeral.finishRite(g, home, c, r)) idleFor(g, r);
        r.task = null;
      }
      return;
    }
    case 'flee': {
      // 昼に逃げる：鴉の輪の外まで走るか、聖堂へ逃げ込んでしばらく様子を見てから、ほかの仕事へ戻る。
      const b = t.targetId >= 0 ? g.building(t.targetId) : undefined;
      if (b && isStanding(b)) {
        if (walkToDoor(g, r, b, dt, 5)) { r.task = null; enter(g, r, b); dayRefuge.set(r, nowOf(g) + DAY_REFUGE); }
      } else if (walkTo(g, r, t.x, t.y, dt, 8)) r.task = null;
      return;
    }
    default:
      r.task = null;
  }
}

/** 建てる・直す資材を払う（一度だけ）。払えなければ false。 */
export function payFor(_g: Game, s: Settlement, b: Building, t: { paid?: boolean } | null): boolean {
  if (t?.paid) return true;
  if (b.progress >= 1) {
    if (b.broken || b.hp < b.maxHp) {
      const c = repairCost(b), res = repairRes(b);
      if (s.stock[res] < c) return false;
      s.stock[res] -= c;
    }
  } else if (!b.supplied) {
    const cost = BUILD_DEFS[b.type].cost;
    const ok = (Object.keys(cost) as Resource[]).every((k) => s.stock[k] >= (cost[k] ?? 0));
    if (!ok) return false;
    for (const k of Object.keys(cost) as Resource[]) s.stock[k] -= cost[k] ?? 0;
    b.supplied = true;
  }
  if (t) t.paid = true;
  return true;
}

/** 増築・建て替えの資材（鍛冶場の段・聖堂の格）。 */
export function upgradeCost(b: Building, to: number): Partial<Stock> {
  return (b.type === 'chapel' ? CHAPEL_UPGRADE[to]?.cost : SMITHY_UPGRADE[to]) ?? {};
}

/** 増築・建て替えの手間（秒）。 */
export function upgradeWork(b: Building, to: number): number {
  return b.type === 'chapel' ? CHAPEL_UPGRADE[to]?.work ?? SMITHY_UPGRADE_WORK : SMITHY_UPGRADE_WORK;
}

/** 増築・建て替えが済んだ時の知らせ（見た目で分かるので、鍛冶場はできごとに出さない。§41）。 */
export function upgradeDone(g: Game, s: Settlement, b: Building, r: Resident | null): void {
  if (b.type !== 'chapel') {
    const step = ['', '', '二', '三'][b.tier ?? 1];
    g.addChronicle(r ? `${r.name}が${s.name}の鍛冶場を${step}段目に増築した。` : `${s.name}の鍛冶場が${step}段目になった。`, 'good');
    if (r) g.note(r, '鍛冶場を増築した。');
    return;
  }
  // 聖堂の格は村の育ちの印なので、できごとにも出す（§55）。
  const name = nameOf(b);
  g.report(s, chapelTier(b) === STONE_CHAPEL ? `${s.name}の礼拝堂のまわりに積んだ石が仕上がり、石の聖堂になった。` : `${s.name}に、木の礼拝堂が建った。夜は皆でここに籠もれる。`, 'good', true);
  if (r) g.note(r, `${name}を建てた。`);
}

/** 鍛冶場の増築・聖堂の建て替えの資材を払う。 */
export function payUpgrade(s: Settlement, b: Building): boolean {
  const up = b.upgrade!;
  if (up.supplied) return true;
  const cost = upgradeCost(b, up.to);
  const ok = (Object.keys(cost) as Resource[]).every((k) => s.stock[k] >= (cost[k] ?? 0));
  if (!ok) return false;
  for (const k of Object.keys(cost) as Resource[]) s.stock[k] -= cost[k] ?? 0;
  up.supplied = true;
  return true;
}

/** 鍛冶場の増築・聖堂の建て替え。 */
function runUpgrade(g: Game, r: Resident, b: Building, dt: number): void {
  const t = r.task!, up = b.upgrade!;
  const home = sOf(g, r)!;
  if (!payUpgrade(home, b)) { r.task = null; idleFor(g, r); return; }
  if (t.phase === 0) {
    if (walkTo(g, r, t.x, t.y, dt, 8)) beginWork(r, t);
    return;
  }
  r.state = 'work';
  r.moving = false;
  const hit = strike(r, dt, 3);
  faceToward(r, b.x, b.y);
  t.t += dt;
  if (!hit) return;
  g.play('hammer', b.x, b.y, 0.45);
  up.progress = Math.min(1, up.progress + hit / upgradeWork(b, up.to));
  if (up.progress >= 1) {
    tierUp(g, b);
    upgradeDone(g, home, b, r);
    r.task = null;
  }
}

function idleFor(g: Game, r: Resident): void {
  const home = g.building(r.homeId) ?? chapelOf(g, sOf(g, r));
  if (!home) return;
  const p = standSpotNear(g, () => ({ x: home.doorX + g.rng.range(-20, 20), y: home.doorY + g.rng.range(5, 25) })) ?? { x: home.doorX, y: home.doorY };
  setTask(g, r, 'wander', p.x, p.y);
}

function carryHome(g: Game, r: Resident, dt: number): void {
  const t = r.task!;
  const b = g.building(t.targetId);
  if (!b || !isStanding(b)) {
    const st = storeFor(g, r);
    if (!st) { r.task = null; return; }
    t.targetId = st.id; t.x = st.doorX; t.y = st.doorY;
    return;
  }
  if (walkToDoor(g, r, b, dt, 6)) {
    deposit(g, r);
    r.task = null;
  }
}

/**
 * 運ぶ物を持つ。前の荷が残っていれば（運び終える前に日が暮れて、蓄えのそばを通らずに家に入った・夜番に就いたなど）、
 * 上書きして消さずに、集落の蓄えに足したことにする。
 */
function pickUp(g: Game, r: Resident, load: NonNullable<Resident['carrying']>): void {
  if (r.carrying) {
    const s = sOf(g, r);
    if (s) s.stock[r.carrying.res] += r.carrying.amt;
  }
  r.carrying = load;
}

export function deposit(g: Game, r: Resident): void {
  if (!r.carrying) return;
  const s = sOf(g, r);
  if (s) s.stock[r.carrying.res] += r.carrying.amt;
  r.carrying = null;
  g.play('pick_up', r.x, r.y, 0.5);
}

function faceToward(r: Resident, x: number, y: number): void {
  const dx = x - r.x, dy = y - r.y;
  if (dx || dy) r.heading = Math.atan2(dy, dx);
}

/**
 * 増築・建て替えが済んだ：段・格を上げ、上がった日を記録する（これまでの早送りで、その年の段で描く。past.ts）。
 * 聖堂は形が変わるので歩けるマスを作り直す。知らせは呼ぶ側が upgradeDone で出す。
 */
export function tierUp(g: Game, b: Building): void {
  if (!b.upgrade) return;
  const to = b.upgrade.to;
  b.upgrade = undefined;
  (b.tierDays ??= []).push(g.clock.day);
  if (b.type !== 'chapel') { b.tier = to; return; }
  setChapelTier(b, to);
  b.hp = b.maxHp;
  g.navDirty = true;
  g.flowDirty = true;
}

/** 修理が済んだ。小さな傷を直しただけの柵には、建て直した跡を残さない。 */
export function finishRepair(g: Game, b: Building): void {
  b.hp = b.maxHp;
  if (b.broken) {
    b.broken = false;
    g.navDirty = true;
    Keepsakes.patched(g, b);
    Village.kindle(g, b);
  }
  if (b.plug) { b.plug = undefined; Keepsakes.patched(g, b); }
}

/** 建物が建った。 */
export function completed(g: Game, b: Building, r: Resident | null, numeric?: boolean): void {
  g.navDirty = true;
  b.builtDay ??= g.clock.day;
  Village.kindle(g, b);
  const s = g.settlement(b.sid)!;
  const name = nameOf(b);
  const where = s.id === g.homeSid ? '' : `${s.name}で`;
  // これまでに届いた段階（建て直しで同じ段階に戻っても、二度は知らせない。§32）。
  const before = Village.stageReached(s);
  // 石壁が完成したら、元の柵を取り除く。
  if ((b.type === 'stonewall' || b.type === 'stonewall_gate') && b.ring != null) {
    for (const o of g.bOf(s).filter((o) => o.ring === b.ring && o !== b && isWall(o.type) && wallLv(o, s) === wallLv(b, s))) g.removeBuilding(o);
  }
  const rose = Village.noteStage(g, s);
  if (import.meta.env?.DEV) {
    // 撮影で完成時刻を指定した場合も、遠方の集落の抽象シミュレーションと同様に作業者がいない。
    const abstract = numeric ?? !r;
    g.onCapture?.({ type: 'built', x: b.x, y: b.y, kind: b.type, actor: r?.id, target: b.id, sid: s.id, abstract });
    if (rose != null && before >= 0) g.onCapture?.({ type: 'stage', x: s.x, y: s.y, stage: rose + 1, sid: s.id, abstract });
  }
  const minor = b.type === 'palisade' || b.type === 'stonewall' || b.type === 'brazier' || b.type === 'farm';
  if (!minor && r) g.report(s, `${where}${r.name}が${name}を建てた。`, 'good', true);
  else if (rose == null && !b.winter && (b.type === 'palisade' || b.type === 'stonewall') && Village.ringComplete(g, s, b.type === 'stonewall', wallLv(b, s)) && wallLv(b, s) === ringLv(s)) g.addChronicle(`${where}${name}の輪が閉じた。`, 'good'); // 見た目で分かるので、できごとには出さない（§41）
  if (r) g.note(r, `${name}を建てた。`);
  if (b.type === 'house') assignHomes(g, s);
  if (b.type === 'smithy') { b.tier = 1; assignJobs(g, s); }
  // 段階が上がった：名札でなく、起きたことの文で知らせる（§32）。
  if (rose != null) {
    const t = Village.stageRiseText(s, Math.max(0, before), rose);
    g.report(s, `${t.head}。${t.body}`, 'good', true);
    if (s.id === g.homeSid) g.banner = { text: t.head, sub: t.body, t: 0 };
  }
}

// ---- 見張り ----

/** 見張りの槍の一突き。鍛冶場が二段目になると鉄の穂先になる。「戦う」の技でも強くなる（§26 F）。 */
function spearDmg(g: Game, s: Settlement | undefined, r?: Resident): number {
  return (s && smithyTier(g, s) >= 2 ? 21 : 14) * (r ? 0.8 + skillOf(r, 'fight') / 250 : 1);
}

function watchman(g: Game, r: Resident, dt: number, evening: boolean): boolean {
  const onDuty = g.night || evening;
  if (!onDuty) {
    if (climbDown(g, r, dt)) return true;
    // 朝は眠り、昼過ぎから持ち場の近くで過ごす。
    if (g.clock.t < dayLen(g.cal, g.clock.day) * 0.4) {
      if (r.inside == null && !waitOutside(g, r)) {
        const s = shelterOf(g, r);
        if (s && (!r.task || r.task.kind !== 'home')) setTask(g, r, 'home', s.doorX, s.doorY, s.id);
        if (s) walkInside(g, r, s, dt);
      }
      return true;
    }
    return false;
  }
  const home = sOf(g, r)!;
  dropDayTask(r);
  const hold = g.heroFightT > 0 && rallied(g, postOf(g, home, r)) ? STAND.watch : 30;
  if (r.inside != null) { if (r.hp < 30 && restingInChapel(g, r, home)) { r.state = 'inside'; return true; } leave(g, r); }
  if (r.hp < hold) {
    // 深手を負ったら聖堂へ退く。高い所にいれば、まず降りる。担いでいた荷は置いて退く（蓄えに足す）。
    if (climbDown(g, r, dt)) return true;
    deposit(g, r);
    const s = hallOf(g, home) ?? shelterOf(g, r);
    if (s) {
      if (walkToDoor(g, r, s, dt, 5)) enter(g, r, s);
      else if (tookGiveUp(r)) r.state = 'idle'; // 着けずに止まったら、戦う姿のまま立たない
    }
    return true;
  }
  const base = postOf(g, home, r);
  const post = guardPost(g, home, r, base);
  setDownLoad(g, r, post);
  if (defend(g, r, dt, home, post, spearDmg(g, home, r), false, base)) return settled(g, r);
  standGuard(g, r, dt, home, post, base);
  return settled(g, r);
}

/** 地面での場所：高い所の上に立つ者は登り口（警鐘に応えるか・どこへ駆けつけるかは地面で測る）。 */
function footOf(g: Game, r: Resident): { x: number; y: number } {
  return g.watchPerch.get(r.id)?.at ?? r; // 主人公も同じ記録（主人公である住民の ID の所）
}

/**
 * 夜の守り手の立つ所：警鐘も叫びもなく、外から叩かれている柵があれば、その内側（届く高い所が近ければその登り口）。
 * なければ持ち場（base）。柵越しには打てないので、破られたらすぐ迎え撃てるよう寄っておく（§36）。
 */
function guardPost(g: Game, home: Settlement, r: Resident, base: { x: number; y: number }): { x: number; y: number } {
  // base は持ち場（前線があれば前線の持ち場。§44）。叩かれている柵があれば、まずそこへ（今破られかけている柵が先）。
  if (!g.watchStruck.has(home.id) || Watch.callOf(g, home, footOf(g, r).x, footOf(g, r).y, base)) return base;
  // 持ち場のそばに敵がいる間は、遠くの叩かれている柵へは行かない（見張りは門を空けない。門が叩かれても、叩かれている柵には数えないため）。
  const near = Watch.foeNear(g, base.x, base.y);
  if (near && r.job === 'watchman') return base;
  const c = Watch.struckOf(g, home, r, base, g.watchStruckSkip.get(r.id), near);
  if (!c) return base;
  g.watchStruckGoing.set(r.id, c);
  return c.at;
}

/**
 * 夜の守り手（見張り・夜番）が、持ち場（警鐘の間は破れ目）の近くの敵と戦う。戦っていれば true。
 * 見張り台・石壁の上に登り切っていれば、そこから弓で射る（§36）。登り降りの間は戦わない。
 * 地面では、柵・石壁・閉じた門の向こうの敵には届かない。柵の外の敵のために門を開けさせはしない（打って出るのは騎士だけ。§31）。
 */
function defend(g: Game, r: Resident, dt: number, home: Settlement, post: { x: number; y: number }, dmg: number, crowd = false, base = post): boolean {
  if (Watch.aloft(g, r)) {
    // 上っている台・壁が崩れたら、登り口に落ちて地面で戦う。
    const e = g.watchPerch.get(r.id)!;
    if (!Watch.perchStanding(g, e)) { Watch.dropResident(g, r); return false; }
    const p = Watch.perchOf(g, r);
    return p ? (p.fence != null ? stepFight(g, r, dt, home, p, dmg) : shoot(g, r, dt, home, p, dmg)) : false;
  }
  // 叫びに応えるかは、もとの持ち場（base）のそばの敵で決める（叩かれている柵へ寄っていても）。
  const alarm = Watch.callOf(g, home, footOf(g, r).x, footOf(g, r).y, base);
  const at = alarm ?? post;
  const me: Brawl.Fighter = { kind: 'resident', id: r.id, x: r.x, y: r.y };
  const sk = skillOf(r, 'fight');
  // 自分に来る一撃の予兆に気づいたら、弾くか跳び退くか盾で受けるかを決めて応じる（気づくのは技が高いほど・明るいほど早い。§44・§47）。
  //   突きを溜めている途中でも、振り出す前なら溜めを捨てて応じる。狙う敵を選ぶ前に見る（遠くで嘶いた屍馬のように、まだ狙っていない敵の一撃も自分に来る）。
  if (r.attackT < Motion.MELEE_WIND) {
    const th = dodgeB().answer(g, me, r, sk, r.hp < 40, staminaOf(r));
    if (th) {
      r.attackT = 0;
      r.state = 'fight';
      r.moving = false;
      faceToward(r, th.x, th.y);
      return true;
    }
  }
  // 狙う敵は近さだけでなく、誰を襲っているか・構え・弱り具合から選ぶ（倒れた者を襲う敵が一番先。§47）。
  const cur = g.watchFoe.get(r.id) ?? -1;
  const skip = g.watchFoeSkip.get(r.id), now = nowOf(g);
  let foe = null as Game['undead'][number] | null, fd = 1e9, best = 1e9;
  const range = Watch.POST_R;
  for (const u of g.undead) {
    if (Math.abs(u.x - at.x) > range || Math.abs(u.y - at.y) > range) continue;
    if (u.deadT > 0 || u.burnT > 0 || !hits(W_FOOT, u)) continue; // 吊られている屍・高く舞う鴉・潜む枝絡みには届かない
    if (dist(u.x, u.y, at.x, at.y) > range) continue;
    if (wallBetween(g.world, r.x, r.y, u.x, u.y) && !overHedge(g, r, u, SPEAR_FAR)) continue;
    const d = dist(u.x, u.y, r.x, r.y);
    // 少し前に寄る経路が見つからなかった敵は、しばらく狙わない。ただし槍の間合いまで来た敵は狙い、狙っている間は狙い続ける（袋から出てきて
    //   すぐ襲ってくる敵に応じる。間合いの内では歩かずに突くので経路は探さない。間合いの境で目移りしないように）（§46）。
    if (skip && d > SPEAR_FAR && u.id !== cur && (skip.get(u.id) ?? 0) > now) continue;
    const sc = aimScore(g, u, me, sk, cur, d);
    if (sc < best) { best = sc; fd = d; foe = u; }
  }
  if (!foe) { r.attackT = 0; g.watchFoe.delete(r.id); return false; }
  g.watchFoe.set(r.id, foe.id);
  // 起きた大人（crowd）は、味方が一緒に立ち向かっている敵にだけ斬りかかる。一人の時は、間合いの外で待つ
  //   （近すぎれば下がり、遠ければ破れ目の方へ寄る）。
  if (crowd && r.attackT <= 0 && !backedUp(g, r, home, foe)) {
    if (fd < HOLD_R) {
      if (backOff(g, r, foe, dt)) { r.state = 'idle'; return true; }
      // 下がれない所で、槍の間合いまで詰め寄られたら、斬り返す（下の、ふつうの戦い方へ）。
      if (fd >= SPEAR_FAR) { r.moving = false; r.state = 'idle'; faceToward(r, foe.x, foe.y); return true; }
    } else if (fd < WAIT_R) { r.moving = false; r.state = 'idle'; faceToward(r, foe.x, foe.y); return true; }
    else { r.attackT = 0; return false; }
  }
  r.state = 'fight';
  if (r.attackT > 0) { swingOn(g, r, foe, dt, dmg, me, sk, now, !wallBetween(g.world, r.x, r.y, foe.x, foe.y) || overHedge(g, r, foe, Infinity)); return true; }
  // 寄る所：同じ敵に寄るほかの者のいない向き。技が高ければ、盾の向いていない側へ回り込む（§47）。
  const ap = approach(foe, me, sk, matesNear(g, home, foe, me), SPEAR_FAR - 4);
  // 寄る先へ経路が見つからなかった敵は、少しの間、寄る先を使わずに敵へまっすぐ寄る（寄る先が家の裏などに出ただけで、敵はあきらめない。§46）。
  const apOk = canStand(g, ap.x, ap.y) && !wallBetween(g.world, r.x, r.y, ap.x, ap.y) && !skipping(g.watchApSkip, r, foe.id, now);
  let toAp = false;
  if (ap.flank && apOk) { walkTo(g, r, ap.x, ap.y, dt, 3, false, fightCap(dist(r.x, r.y, ap.x, ap.y))); toAp = true; }
  else if (fd > SPEAR_FAR) {
    if (apOk && fd < SPEAR_FAR + 60) { walkTo(g, r, ap.x, ap.y, dt, 3, false, FIGHT_PATH); toAp = true; }
    else {
      walkTo(g, r, foe.x, foe.y, dt, SPEAR_FAR - 4, false, fightCap(fd));
      // 敵へまっすぐ寄る経路も見つからなかった（上限まで探しても見つからない・川向こうなど）敵は、少しの間狙わない。柵をすり抜けている
      //   途中の死霊が、柵と家に挟まれた袋のそばにいる時など。敵が動くたびに大きな経路探索をくり返さないため。その間はほかの届く敵へ向かう。
      if (g.walkNoPath) giveUpFoe(g, r, foe.id);
    }
  }
  else if (fd < SPEAR_NEAR && (r.cooldown > 0 || !fresh(r)) && backOff(g, r, foe, dt)) { /* 槍の間合いまで下がる（息を整える間も） */ }
  else if ((r.cooldown > 0.2 || !fresh(r)) && apOk && dist(r.x, r.y, ap.x, ap.y) > 8) { walkTo(g, r, ap.x, ap.y, dt, 3, false, FIGHT_PATH); toAp = true; } // 次の突きを待つ間に、空いた向きへ回る
  else {
    r.moving = false;
    faceToward(r, foe.x, foe.y);
    startSwing(r, now);
  }
  if (toAp && g.walkNoPath) { skipFor(g.watchApSkip, r, foe.id, now); forgetPath(r); }
  return true;
}

let hedgesOnly: typeof Hedge.hedgesOnly | undefined;
/**
 * 槍を持つ住民 r が、垣だけを越えて敵 u に届くか（d の内。§55：腰ほどの垣は長い槍だけが越える）。柵・石壁・閉じた門を挟む敵には届かない。
 * wallBetween が真の敵にだけ呼ぶので、重いループの中でもまれにしか呼ばれない。
 */
function overHedge(g: Game, r: Resident, u: { x: number; y: number }, d: number): boolean {
  if (armsOf(r.job, r.age).kind !== 'spear' || dist(r.x, r.y, u.x, u.y) > d) return false;
  hedgesOnly ??= Hedge.hedgesOnly; // import が循環するので、初めて呼ぶ時にローカル変数にコピーする（AGENTS.md）
  return hedgesOnly(g, r.x, r.y, u.x, u.y);
}

/**
 * 手の武器の振りを進める（地面でも、踏み台の上から柵越しにでも同じ）：武器ごとの連撃（§44）で、段ごとに振りの長さ・傷・届く長さ・押し戻しが違う。
 * reach は、振り抜いた時に敵へ当たる所か（地面では柵・石壁を挟まない、踏み台では前の柵の外に取りついている）。
 */
function swingOn(g: Game, r: Resident, foe: Game['undead'][number], dt: number, dmg: number, me: Brawl.Fighter, sk: number, now: number, reach: boolean): void {
  const steps = COMBO[armsOf(r.job, r.age).kind], st = steps[Math.min(steps.length - 1, r.combo ?? 0)];
  const was = r.attackT;
  r.attackT += dt / st.t;
  // 風を切る音は、溜めの後に振り出す瞬間に（溜めの始めではなく）。
  if (was < Motion.MELEE_WIND && r.attackT >= Motion.MELEE_WIND) g.play(r.job === 'watchman' ? 'thrust' : 'swing', r.x, r.y, 0.4);
  if (r.attackT < Motion.MELEE_HIT) return;
  r.attackT = 0;
  r.strikeT = 0;
  // 技が高いほど短く、深手で長い（人ごとに拍子がずれる。§47）。連撃の中の段は詰め、最後の段の後に長く休む（§44）。
  r.cooldown = chainGap(steps, r.combo ?? 0, swingGap(1.25, sk, r.hp < 40));
  r.comboUntil = (r.combo ?? 0) + 1 < steps.length ? now + r.cooldown + CHAIN.window : undefined;
  if (reach && dist(r.x, r.y, foe.x, foe.y) < 32 + st.range) {
    if (import.meta.env?.DEV && g.onCapture) g.captureImpact = { type: 'residentHit', actor: r.id };
    strikeFoe(g, foe, dmg * st.dmg, Math.atan2(foe.y - r.y, foe.x - r.x), r.job === 'watchman' ? 'pierce' : 'blunt', { st, hit: HIT.melee, guardMul: GUARD_BITE[armsOf(r.job, r.age).kind], torch: dodgeB().torch(g, me) });
    practice(g, r, 'fight', 1);
  }
}

/** 次の振りを始める（間が明けていれば。スタミナが尽きていれば振れない。主人公と同じく重い段ほど使う。§44）。 */
function startSwing(r: Resident, now: number): void {
  if (r.cooldown > 0 || !fresh(r)) return;
  const steps = COMBO[armsOf(r.job, r.age).kind];
  r.combo = nextStep(steps, r.combo, r.comboUntil, now);
  spend(r, staminaOf(r), STAMINA.attack * steps[r.combo].cost);
  r.attackT = 0.001;
}

let overFence: typeof Watch.overFence | undefined;
/**
 * 踏み台の上から戦う（§36）：前の柵に取りついた敵がいれば、手の武器で柵越しに突く（矢を使わない）。
 * いなければ、柵の前に寄った敵を弓で射る（届く遠さは短い。矢が尽きていれば射ない。石は落とさない）。戦っていれば true。
 */
function stepFight(g: Game, r: Resident, dt: number, home: Settlement, p: Watch.Perch, dmg: number): boolean {
  let foe = null as Game['undead'][number] | null, fd = 1e9;
  overFence ??= Watch.overFence; // 屍者ごとに毎フレーム呼ぶのでローカル変数にコピーする（循環 import なので、初回の呼び出し時にコピーする。AGENTS.md）
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || !hits(W_FOOT, u) || !overFence(g, p, u)) continue;
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < fd) { fd = d; foe = u; }
  }
  // 突くのと射るのとを替える時は、振りかけ・引きかけを持ち越さない（はじめから構え直す）。
  if (!!foe !== g.watchFoe.has(r.id)) { r.attackT = 0; r.combo = 0; }
  if (!foe) {
    g.watchFoe.delete(r.id);
    const f = p.fence != null ? g.building(p.fence) : undefined;
    return (home.arrows ?? 0) >= 1 && !!f && shoot(g, r, dt, home, p, dmg, (u) => Watch.beyondFence(g, f, u));
  }
  g.watchFoe.set(r.id, foe.id); // 描く側が、弓ではなく手の武器を持たせる（motion.ts の holdOf）
  const me: Brawl.Fighter = { kind: 'resident', id: r.id, x: r.x, y: r.y };
  r.state = 'fight';
  r.moving = false;
  faceToward(r, foe.x, foe.y);
  if (r.attackT > 0) swingOn(g, r, foe, dt, dmg, me, skillOf(r, 'fight'), nowOf(g), Watch.overFence(g, p, foe));
  else startSwing(r, nowOf(g));
  return true;
}

/**
 * 一撃の当たり方。st は連撃の段、hit は手の武器か矢・石か（arms.ts の HIT）、guardMul は構えを削る倍率（武器と剣の出来）、
 * torch は手の武器の一撃だけに付ける、松明を持つ手か（火の上乗せ。矢・石には付けない）。
 */
export interface Blow { st?: ComboStep; hit?: { knock: number; broke: number }; guardMul?: number; torch?: boolean }

/**
 * 住民の一突き・矢の一本・騎士の一振りが敵に当たる（a は打った者から敵への向き）。空の鎧は鎧で受ける。骸骨兵・屍騎士・構えを持つ主は、
 * 主人公の剣と同じく、向いている側から来た一撃を盾で受けて構えが削れ、横・後ろからなら体力に通る（§28）。
 * 省いた how は矢・石の一本。
 */
export function strikeFoe(g: Game, foe: Game['undead'][number], dmg: number, a: number, style: Strike, how: Blow = {}): void {
  const st = how.st, hit = how.hit ?? HIT.shot, guardMul = how.guardMul ?? 1;
  if (how.torch != null) dmg *= torchBlow(foe, how.torch);
  if (foe.kind === 'armor') strikeArmor(g, foe, dmg, guardMul);
  else if (guardsFrom(foe, a + Math.PI)) {
    if (import.meta.env?.DEV && g.captureImpact && foe.deadT <= 0) captureHit(g, foe, 0);
    foe.guard -= dmg * guardMul * (st?.heavy ? 1.5 : 1); // 連撃の重い段は構えを大きく削る（主人公の重い一撃と同じ。§44）
    g.play('block', foe.x, foe.y, 0.6);
    if (foe.guard <= 0) { foe.guard = 0; foe.staggerT = hit.broke; foe.winding = false; g.play('guard_break', foe.x, foe.y); } // 構えも崩れる（誰が崩しても同じ）
  } else {
    const k = hit.knock * (st?.knock ?? 1);
    g.strikeFire = !!how.torch;
    strikeWith(style); damageUndead(g, foe, dmg, Math.cos(a) * k, Math.sin(a) * k); strikeWith('cut');
    g.strikeFire = false;
    if (st?.daze) dazeFoe(foe, st.daze); // 棒の二打目
  }
  // 同じフレームで先に倒れていた敵には記録されないので、残すと次の主人公の一撃がこの者の命中として記録される。
  if (import.meta.env?.DEV) g.captureImpact = undefined;
}

/** 弓を引き絞る秒数と、射た後の間（§36）。 */
const BOW_DRAW = BOW_DRAW_, BOW_CD = 1.3;

/**
 * 矢の外れる確率（§36）：原因から決める。遠いほど・狙う敵が灯りの外にいるほど・雨や嵐や霧の日ほど外れやすい。
 * 狩人は当てやすく、見張りが次ぐ。reach は届く広さ（その遠さで外れが最も多い）。
 */
export function arrowMiss(g: Game, job: string, d: number, reach: number, foe: { x: number; y: number }): number {
  const k = Math.min(1, d / reach);
  let p = 0.05 + 0.25 * k * k + sightMiss(g, foe);
  p *= job === 'hunter' ? 0.6 : job === 'watchman' ? 0.8 : 1;
  return Math.max(0.03, Math.min(0.7, p));
}

/** 狙う所が闇の中か、天気が悪いかで、矢が外れやすくなる分（見張りの矢・狩りの矢で同じ）。 */
function sightMiss(g: Game, at: { x: number; y: number }): number {
  let p = g.night && lightAt(g, at.x, at.y) < 0.1 ? 0.2 : 0;
  // 天気の移る途中は、前の天気との間（§49）。
  p += 0.12 * Wx.amount(g, 'storm') + 0.1 * Wx.amount(g, 'fog') + 0.06 * Wx.amount(g, 'rain');
  return p;
}

/** 狩りの一矢を放つ遠さ（これより近づいてから射る）と、一矢の傷（鹿は一矢、猪は二矢で倒れる）。 */
export const HUNT_REACH = 70, HUNT_DMG = 40;

/** 敵を的にした当たり矢・石を放つ（飛んでいる間の傷の合計にも足す。doomed）。w は狙う時に届くかを確かめた攻撃（着く時にも同じ判定で確かめる）。 */
function loose(g: Game, sh: Shot & { uid: number }): void {
  g.shots.push(sh);
  const c = g.shotsIn;
  if (c.frame === g.frame) c.dmg.set(sh.uid, (c.dmg.get(sh.uid) ?? 0) + sh.dmg);
}

/**
 * 飛んでいる当たり矢・石で倒れる見込みの敵か。効き目を着くまで待たせると、その間は敵が立っているので、
 * ほかの射手が同じ敵を射て矢を無駄にする。そういう敵は狙いから外す（構えで受けられて倒れなければ、着いた後にまた狙う）。
 */
export function doomed(g: Game, u: { id: number; hp: number }): boolean {
  if (!g.shots.length) return false;
  const c = g.shotsIn;
  if (c.frame !== g.frame) {
    c.frame = g.frame;
    c.dmg.clear();
    for (const sh of g.shots) {
      if (!sh.hit || sh.uid == null) continue;
      const to = g.undead.find((o) => o.id === sh.uid);
      if (to && hits(sh.w, to)) c.dmg.set(sh.uid, (c.dmg.get(sh.uid) ?? 0) + sh.dmg); // 届かなくなった的には着いても効かない
    }
  }
  return (c.dmg.get(u.id) ?? 0) >= u.hp;
}

/** 当たらずに着いた当たり矢は、外れた矢と同じく着いた所の地面に刺さって残る（§36。body.ts の updateShots と同じ処理）。石はそのまま消える。 */
function stick(g: Game, sh: Shot): void {
  if (sh.style !== 'pierce' || !sh.fly) return;
  sh.fly.life = sh.fly.t;
  g.addFx({ kind: 'arrow', x: sh.fx, y: sh.fy, z: 30, tx: sh.fly.tx ?? sh.fx, ty: sh.fly.ty ?? sh.fy, tz: 0, life: ARROW_STUCK, fly: 0.0001 });
}

/**
 * 住民の放った矢・石が着く（主人公の矢は body.ts の updateShots）。当たり外れは放つ時に決めてあり、ここでは効き目だけを出す。
 * 矢より先に獲物が倒れて見えないように、傷・血・倒れる・驚いて逃げるを着くまで待たせる。当たる矢・石は、飛んでいる間に
 * 動いた的へ着くよう行き先を合わせ直す。着く前に的が倒れていた（ほかの矢・主人公の剣）・いなくなった・届かない所へ移ったなら、
 * 傷は与えない（狙う時と同じく、届くかを確かめ直す）。
 */
export function landShots(g: Game, dt: number): void {
  if (!g.shots.length) return;
  let done = false;
  for (const sh of g.shots) {
    sh.t -= dt;
    if (sh.t <= 0) { done = true; continue; }
    if (!sh.hit || !sh.fly) continue;
    let to: { x: number; y: number } | undefined;
    if (sh.aid != null) to = g.animals.find((a) => a.id === sh.aid);
    else { const u = g.undead.find((o) => o.id === sh.uid); if (u && hits(sh.w, u)) to = u; } // 届かなくなった的は追わない
    if (to) { sh.fly.tx = to.x; sh.fly.ty = to.y; }
  }
  if (!done) return;
  const land = g.shots.filter((sh) => sh.t <= 0);
  g.shots = g.shots.filter((sh) => sh.t > 0);
  for (const sh of land) {
    if (sh.aid != null) {
      const an = g.animals.find((a) => a.id === sh.aid);
      if (!an || an.state === 'down' || an.hp <= 0) { stick(g, sh); continue; }
      if (sh.hit) {
        an.hp -= sh.dmg;
        g.addBlood(an.x, an.y, 5, 0.5, awayFrom(an.x, an.y, { x: sh.fx, y: sh.fy }));
        if (an.hp <= 0) downAnimal(g, an);
        else { an.state = 'run'; an.t = 3; }
      } else { an.state = 'run'; an.t = 2; } // 外れた矢がそばに刺さって驚く
    } else {
      const foe = g.undead.find((u) => u.id === sh.uid);
      // 着く前に倒れた・いなくなった敵、狙う時と同じく燃えている敵・届かない敵（飛ぶ間に高く上がった鴉・潜んだ敵・
      // 吊られた屍）には当てない。
      if (!foe || foe.deadT > 0 || foe.burnT > 0 || !hits(sh.w, foe)) { stick(g, sh); continue; }
      strikeFoe(g, foe, sh.dmg, Math.atan2(foe.y - sh.fy, foe.x - sh.fx), sh.style);
      // 当てた者の戦いの技が伸びる（着く前に的が倒れた矢では伸びない）。
      const by = sh.rid != null ? g.resident(sh.rid) : undefined;
      if (by?.alive) practice(g, by, 'fight', 1);
    }
  }
}
/**
 * 狩りの一矢が外れる確率（§15・§36）：見張りの矢と同じく遠さ・闇・天気で外れやすくなり、
 * 獲物は人より小さく、気づけば跳ねるので、見張りの矢より外れやすい。小さな兎は外れやすく、大きな猪は当てやすい。
 * 「狩る」の技が育つほど当たる。晴れた昼に並の腕（技 25 ほど）で放てば、前と同じく 6 割ほど当たる。
 */
export function huntMiss(g: Game, r: Resident, d: number, an: { x: number; y: number; kind: string }): number {
  const k = Math.min(1, d / HUNT_REACH);
  let p = 0.15 + 0.3 * k * k + sightMiss(g, an);
  p *= an.kind === 'rabbit' ? 1.35 : an.kind === 'boar' ? 0.8 : 1;
  p *= 1.25 - skillOf(r, 'hunt') * 0.006;
  return Math.max(0.05, Math.min(0.85, p));
}

/**
 * 外れた矢・石の落ちる所（§36）：敵が動いていればその後ろへ（動きを読み損ねた形）、
 * 止まっていれば、遠い時は手前へ、近い時は向こうへ。落ちる所を一様に散らさない（§15）。
 */
export function missSpot(fromX: number, fromY: number, foe: { x: number; y: number; heading: number; moving?: boolean }, d: number, reach: number): { x: number; y: number } {
  if (foe.moving) return { x: foe.x - Math.cos(foe.heading) * 11, y: foe.y - Math.sin(foe.heading) * 11 };
  const a = Math.atan2(foe.y - fromY, foe.x - fromX), back = d > reach * 0.6 ? -12 : 12;
  return { x: foe.x + Math.cos(a) * back, y: foe.y + Math.sin(a) * back };
}
/** 外れて地面に刺さった矢が残る秒（最後の 1.5 秒で薄れて消える。§36）。 */
export const ARROW_STUCK = 8;
/** 石を落とす：構える秒数・次までの間・外れる割合・強さ（槍の一突きの何倍か）。 */
const DROP_WIND = DROP_WIND_, DROP_CD = 1.6, DROP_MISS = 0.1, DROP_DMG = 1.5;
/** 落とした石が着くまでの秒（主人公の落とす石と同じ。body.ts の loose）。 */
const STONE_FLY = 0.45;

/**
 * 高い所から戦う。射ていれば（構えている間も）true。
 * 矢があれば弓で射る（一本ずつ減る）。尽きたら、柵・壁の足元に取りついた敵へ石を落とす（集落の石を一つずつ使う。§36）。
 */
function shoot(g: Game, r: Resident, dt: number, home: Settlement, p: Watch.Perch, dmg: number, only?: (u: Game['undead'][number]) => boolean): boolean {
  const bow = (home.arrows ?? 0) >= 1;
  if (!bow && home.stock.stone < 1) { r.attackT = 0; return false; }
  const reach = bow ? p.reach : Watch.DROP_REACH;
  // 弓は引きつけて射る（§45）：柵の外の仲間に迫る敵を先に、ほかは柵に近づいた敵だけ。遠くの敵に矢を使わない。
  //   石は真下へ落とす物なので、届く敵をそのまま。
  // 柵の外の人は、届く所に敵がいる時だけ集める（敵のいない夜には集めない。集めるのは集落ごとにフレームに一度）。
  let allies: { x: number; y: number }[] | null = null;
  if (!VOLLEY_HOLD) { VOLLEY_HOLD = Watch.VOLLEY.hold; VOLLEY_COVER = Watch.VOLLEY.cover; }
  const fenceLvH = fenceLv(g, home); // 輪を広げている間は、一番外の柵から測る
  let foe = null as Game['undead'][number] | null, fd = reach, cover = false, held: Game['undead'][number] | null = null;
  for (const u of g.undead) {
    if (Math.abs(u.x - p.x) >= reach || Math.abs(u.y - p.y) >= reach) continue;
    if (u.deadT > 0 || u.burnT > 0 || !hits(W_BOW, u)) continue; // 吊られている屍・高く舞う鴉・潜む枝絡みには届かない
    const d = dist(u.x, u.y, p.x, p.y);
    if (d < reach && doomed(g, u)) continue; // ほかの射手の飛んでいる矢で倒れる見込みの敵は狙わない
    if (d >= reach || (only && !only(u))) continue;
    if (bow) {
      allies ??= alliesOutside(g, home);
      let near = false;
      for (const a of allies) if (Math.abs(a.x - u.x) < VOLLEY_COVER && Math.hypot(a.x - u.x, a.y - u.y) < VOLLEY_COVER) { near = true; break; }
      if (!near && (cover || dist(u.x, u.y, home.x, home.y) > rimAt(home, u.x, u.y, fenceLvH) + VOLLEY_HOLD)) { held ??= u; continue; } // 引きつけて待つ
      if (near && !cover) { cover = true; fd = reach; }
    }
    if (d < fd) { fd = d; foe = u; }
  }
  // 引きつけて待っている間も、上に留まって狙っている（ほかの仕事へ降りない）。
  if (!foe && held) { r.attackT = 0; r.moving = false; r.state = 'idle'; faceToward(r, held.x, held.y); return true; }
  if (!foe) { r.attackT = 0; return false; }
  r.state = 'fight';
  r.moving = false;
  faceToward(r, foe.x, foe.y);
  if (r.attackT > 0) {
    r.attackT += dt;
    if (r.attackT >= (bow ? BOW_DRAW : DROP_WIND)) {
      r.attackT = 0;
      r.strikeT = 0;
      r.cooldown = bow ? BOW_CD : DROP_CD;
      spend(r, staminaOf(r), STAMINA.attack); // 射る・落とすのもスタミナを使う（主人公と同じ）
      // 当たりやすさは、延ばす前の届く遠さで測る（同じ遠さなら前と同じ当たりやすさ。§45）。
      const aim = bow ? p.aim : reach;
      const hit = !g.rng.chance(bow ? arrowMiss(g, r.job, fd, aim, foe) : DROP_MISS);
      // 外れた矢・石は、敵の動きの後ろか、遠ければ手前・近ければ向こうの地面に落ちる。
      const miss = hit ? null : missSpot(p.x, p.y, foe, fd, aim);
      const tx = miss ? miss.x : foe.x, ty = miss ? miss.y : foe.y;
      const n = g.fx.length;
      if (bow) {
        home.arrows = (home.arrows ?? 0) - 1;
        const fly = 0.12 + fd / 420;
        g.addFx({ kind: 'arrow', x: p.x, y: p.y, z: p.z + 14, tx, ty, tz: hit ? 8 : 0, life: hit ? fly + 0.15 : fly + ARROW_STUCK, fly, perch: { bid: p.bid, z: p.z, body: p.z } });
        g.play('bow', p.x, p.y, 0.45);
      } else {
        home.stock.stone -= 1;
        g.addFx({ kind: 'stone', x: p.x, y: p.y, z: p.z + 12, tx, ty, tz: hit ? 10 : 0, life: 0.45, perch: { bid: p.bid, z: p.z, body: p.z } });
        g.play('heave', p.x, p.y, 0.4);
      }
      if (hit) {
        // 効くのは着いた時（landShots）。石は主人公の落とす石と同じ秒で着く。
        const fly = bow ? 0.12 + fd / 420 : STONE_FLY;
        loose(g, { t: fly, uid: foe.id, rid: r.id, w: W_BOW, hit, dmg: bow ? dmg : dmg * DROP_DMG, style: bow ? 'pierce' : 'blunt', fx: p.x, fy: p.y, fly: g.fx.length > n ? g.fx[n] : undefined });
      }
    }
    return true;
  }
  if (r.cooldown <= 0 && fresh(r)) r.attackT = 0.001;
  return true;
}

/** 引きつけて射る遠さと、外の仲間を守って射る近さ（watch.ts の VOLLEY。射手ごとに毎フレーム使うのでローカル変数にコピーする）。 */
let VOLLEY_HOLD = 0, VOLLEY_COVER = 0;
/** 柵の外の人とみなす、柵からの遠さ（柵の上や門の中に立つ守り手を外の人に数えない。sortie.ts の SORTIE.out と同じ）。 */
const OUT_MARGIN = 14;
/** 柵の外の仲間（主人公・打って出た者・倒れた住民）。射手が守って射る（§45）。 */
function alliesOutside(g: Game, s: Settlement): { x: number; y: number }[] {
  if (!VOLLEY_HOLD) { VOLLEY_HOLD = Watch.VOLLEY.hold; VOLLEY_COVER = Watch.VOLLEY.cover; }
  // 集落ごとにフレームに一度だけ集める（射手ごとに集め直さない）。
  const memo = g.alliesMemo.get(s.id);
  if (memo && memo.frame === g.frame) return memo.list;
  const lv = fenceLv(g, s), out: { x: number; y: number }[] = [];
  g.alliesMemo.set(s.id, { frame: g.frame, list: out });
  const far = (x: number, y: number): boolean => dist(x, y, s.x, s.y) > rimAt(s, x, y, lv) + OUT_MARGIN;
  const k = g.body;
  if (!k.dead && k.inside == null && bodyLevel(g) === H_GROUND && far(k.x, k.y)) out.push(k);
  // 柵の外の人はみな守る：打って出た者・戻る途中の者・倒れた者・夜に門へ逃げ込む旅人や家へ戻る住民（射手の届く所まで）。
  const near = reachR(s, lv) + Watch.TOWER_REACH + VOLLEY_COVER;
  // 外で戦う騎士も守る（騎士は体の所。whereabouts.ts）。
  for (const r of g.residents) {
    if (r.hidden || r.id === g.heroRid) continue;
    const at = outdoorsOf(g, r);
    if (!at || Math.abs(at.x - s.x) > near || Math.abs(at.y - s.y) > near) continue;
    if (aloftL(g, r)) continue; // 壁や台の上の射手は外の人でない（獣の姿で出ている人は outdoorsOf が外さない）
    const d = dist(at.x, at.y, s.x, s.y);
    if (d > rimAt(s, at.x, at.y, lv) + OUT_MARGIN && d < near) out.push(at); // 柵の上・門の中に立つ守り手は数えない
  }
  return out;
}

/** 槍の間合い：これより遠ければ寄り、突いた後これより近ければ下がる（屍者の手は 18 まで。槍は 32 まで届く）。 */
const SPEAR_FAR = 30;
/** 起きた大人が、一人で敵に向かわず下がって待つ遠さ。 */
const HOLD_R = 60;
/** 起きた大人が、敵を向いて立ち止まって待つ遠さの上限（これより遠ければ破れ目の方へ寄る）。 */
const WAIT_R = HOLD_R + 30;
const SPEAR_NEAR = 24;
/**
 * 夜の戦いで、敵へ寄る経路探索のマスの上限。寄る先はふつう近く（届く経路は小さな探索で見つかる）。届かない敵へ上限まで探すと 1 フレームが重く、
 * 敵が少し動くたびに探し直すので、重いフレームが続く（§46）。
 */
const FIGHT_PATH = 2500;
/**
 * 敵へまっすぐ寄る経路探索の上限。警鐘で村の反対側の敵へ駆けつける時のように遠い敵は、回り道を含めて探す広さが遠さの二乗で増えるので、
 * 遠さを半径とする円より広く取る（届く敵をあきらめないように）。天井はふだんの歩みと同じ。届かない敵でも、探すのは狙わない間を
 * おいて敵ごとに一度ずつで、敵が動くたびには探さない。
 */
function fightCap(d: number): number {
  const c = d / CELL;
  return Math.min(30000, FIGHT_PATH + Math.round(4 * c * c));
}
/** 経路が見つからなかった敵を狙わない秒数。死霊は柵をすり抜けて入ってくるので、短くする（入ってきたらすぐ向かえるように）。 */
const FOE_SKIP_SEC = 4;

/** 住民 r が、id の敵について、まだ間の過ぎていない記録を持つか。 */
function skipping(map: Map<number, Map<number, number>>, r: Resident, id: number, now: number): boolean {
  return (map.get(r.id)?.get(id) ?? 0) > now;
}

/** 住民 r に、id の敵について少しの間の記録を置く（その夜のうち。夜明けに空にする）。間の過ぎた記録は捨てる。 */
function skipFor(map: Map<number, Map<number, number>>, r: Resident, id: number, now: number): void {
  let m = map.get(r.id);
  if (!m) map.set(r.id, (m = new Map()));
  for (const [k, t] of m) if (t <= now) m.delete(k);
  m.set(id, now + FOE_SKIP_SEC);
}

/** 見つからなかった経路の記録を捨てる（次にその敵へ寄る時は、必ず経路を探し直す）。 */
function forgetPath(r: Resident): void {
  r.path = [];
  r.pathFor = '';
  r.pathFail = 0;
}

/** 寄る経路が見つからなかった敵を、少しの間狙わない。 */
function giveUpFoe(g: Game, r: Resident, id: number): void {
  skipFor(g.watchFoeSkip, r, id, nowOf(g));
  g.watchFoe.delete(r.id);
  forgetPath(r);
}

/** 敵から一歩下がる。下がれる所がなければ false（その場で戦う）。 */
function backOff(g: Game, r: Resident, foe: { x: number; y: number }, dt: number): boolean {
  const dx = r.x - foe.x, dy = r.y - foe.y, l = Math.hypot(dx, dy) || 1;
  const x = r.x + (dx / l) * 12, y = r.y + (dy / l) * 12;
  if (!canStand(g, x, y) || wallBetween(g.world, r.x, r.y, x, y)) return false;
  walkTo(g, r, x, y, dt, 2, false, FIGHT_PATH);
  faceToward(r, foe.x, foe.y);
  return true;
}

/** 歩いて着けなかった持ち場の代わりに立つ所から、これより離れたら、また持ち場へ歩く。 */
const HOLD_NEAR = 16;
/** 歩いて着けなかった持ち場の、このそばで止まった時だけ、そこで立つ。 */
const HOLD_POST = 40;

/**
 * 持ち場（警鐘の間は破れ目）に立つ。持ち場に着けば、上がれる所（見張り台・石段）に登る（§36）。
 * 高い所にいる者は、警鐘の破れ目が射て届く所なら降りずに射続け、届かなければ降りて駆けつける。
 */
function standGuard(g: Game, r: Resident, dt: number, home: Settlement, post: { x: number; y: number }, base = post): void {
  const alarm = Watch.callOf(g, home, footOf(g, r).x, footOf(g, r).y, base);
  const e = g.watchPerch.get(r.id);
  // 矢も石も尽きたら、上にいても打つ手がないので、降りて地面で守る（§36）。踏み台の上は手の武器で突けるので、尽きても残る。
  const armed = Watch.armed(home) || !!e?.perch.fence;
  if (e) {
    r.moving = false;
    // 警鐘の間は破れ目に、叩かれている柵へ寄る間はその柵に射て届く高い所にだけ残る。叩かれなくなったら、そのために登った高い所からは
    //   降りて持ち場へ戻る（持ち場で登った所は、持ち場の並びが変わっても今まで通り残る）。
    const hit = post !== base ? g.watchStruckGoing.get(r.id) : undefined;
    // 上に残るか・上がるかは、延ばす前の届く遠さ（aim）で決める（届く遠さを延ばして、破れ目へ駆け下りる者を減らさない。§45）。
    const stay = alarm ? dist(e.perch.x, e.perch.y, alarm.x, alarm.y) < e.perch.aim
      : hit ? dist(e.perch.x, e.perch.y, hit.x, hit.y) < e.perch.aim
      : (g.watchStruckPerch.get(r.id) !== e && g.watchFrontPerch.get(r.id) !== e && (r.job === 'watchman' || !frontPost(g, home, r))) || dist(e.at.x, e.at.y, post.x, post.y) < 8; // 前線ができたら、前線の持ち場でない高い所からは降りて並ぶ。前線で登った所からは、前線が解けたら降りる（§44）
    if (armed && stay) {
      Watch.climb(g, home, r, e.at, dt);
      r.state = 'idle';
      if (e.h >= 1) { const dx = e.perch.x - home.x, dy = e.perch.y - home.y; faceToward(r, e.perch.x + dx, e.perch.y + dy); }
    } else {
      r.state = 'idle';
      Watch.descend(g, r, dt);
    }
    return;
  }
  // 破れ目の立つ所も、持ち場と同じく歩いて入れる所（閉じ込められた隙間を選ばない）。
  const at = alarm ? watchStandAt(g, alarm.x, alarm.y) : post;
  const toStruck = !alarm && post !== base;
  if (g.watchFrontPerch.has(r.id) && !frontPost(g, home, r)) g.watchFrontPerch.delete(r.id); // 降りたら、前線で登った記録は捨てる
  // 主人公を助けに入る所（主人公とともに動く）は、持ち場として記録しない。
  const toPost = !alarm && !toStruck;
  const fixed = toPost && post !== g.heroBeset;
  // 持ち場へ歩いて着けないと分かった夜は、着けずに止まった所で立つ（一晩じゅう向かい直して、すぐそばで足踏みし続けない）。
  //   止まった所を離れた後（戦い・警鐘・聖堂で休んだ後など）は、また持ち場へ歩く（離れた所で立ち尽くさない）。
  const held = fixed ? g.watchPostHold.get(r.id) : undefined;
  //   地面が変われば（囲んでいた建物が崩れたなど）、また持ち場へ歩いてみる。
  if (held && held.day === g.clock.day && held.nav === g.world.navVersion && dist(held.x, held.y, at.x, at.y) < 8 && dist(held.sx, held.sy, r.x, r.y) < HOLD_NEAR) {
    r.state = 'idle';
    r.moving = false;
    faceToward(r, at.x + (at.x - home.x), at.y + (at.y - home.y));
    return;
  }
  if (held) g.watchPostHold.delete(r.id);
  tookGiveUp(r);
  // 叩かれている柵へは、門を開けさせずに輪の内を歩く（門から出ない。§31）。
  const sp = alarm ? at : standPoint(g, at.x, at.y);
  const arrived = toStruck ? walkTo(g, r, sp.x, sp.y, dt, 5, false) : alarm ? walkToSpot(g, r, at.x, at.y, dt, 16) : walkTo(g, r, sp.x, sp.y, dt, 5);
  const quit = !arrived && tookGiveUp(r);
  if (toStruck && quit) {
    // 叩かれている柵の内側へ着けなければ（家と柵の間の隙間など）、その夜はそこへは寄らない。
    const sk = g.watchStruckSkip.get(r.id) ?? [];
    sk.push({ x: at.x, y: at.y });
    g.watchStruckSkip.set(r.id, sk);
    return;
  }
  if (quit) {
    // 近づけずに諦めたら、止まった所で立つ。経路がない時は探し直さずに毎フレーム諦めるので、そこで立ち続ける
    //   （歩く姿のまま柵に向かい続けない）。近づけずに長く経って諦めた時は、次のフレームから向かい直す。
    //   柵の内の、持ち場のすぐそばで止まった時だけ、その夜はそこで立つ記録を付ける（柵の外や遠くでは付けない）。
    const hold = fixed && dist(r.x, r.y, sp.x, sp.y) < HOLD_POST && inRing(home, r.x, r.y) && !wallBetween(g.world, r.x, r.y, sp.x, sp.y);
    if (hold) g.watchPostHold.set(r.id, { x: at.x, y: at.y, sx: r.x, sy: r.y, day: g.clock.day, nav: g.world.navVersion });
    r.state = 'idle';
    r.moving = false;
    faceToward(r, at.x + (at.x - home.x), at.y + (at.y - home.y));
    return;
  }
  if (arrived) {
    r.state = 'idle';
    r.moving = false;
    const dx = at.x - home.x, dy = at.y - home.y;
    faceToward(r, at.x + dx, at.y + dy);
    // 叩かれている柵へ寄った時は、その柵に届くと決めた高い所の下でだけ登る。
    if (!alarm && (armed || Watch.stepAt(g, home, at)) && (toStruck ? g.watchStruckGoing.get(r.id)?.perch : climbsAtFront(g, home, r))) {
      Watch.climb(g, home, r, at, dt);
      const e2 = g.watchPerch.get(r.id);
      if (e2 && toStruck) g.watchStruckPerch.set(r.id, e2);
      else if (e2 && frontPost(g, home, r)) g.watchFrontPerch.set(r.id, e2); // 前線の持ち場で登った
    }
  }
}

/**
 * 持ち場に就いた守り手（見張り・夜番）は、昼の仕事を置く。夜になれば onDusk で消えるが、日暮れの鐘で持ち場へ向かう時から置く
 * （昼の仕事の道具：斧・槌・祈りの手などを持ったまま、持ち場へ歩き・立ち・戦わないように。持つ物は holdOf が仕事から決める）。逃げる仕事は残す。
 */
function dropDayTask(r: Resident): void {
  if (r.task && r.task.kind !== 'flee') r.task = null;
}

/**
 * 運んでいた荷（木材・石・食べ物）を持ったまま持ち場に就いた守り手は、蓄えのそばなら置いてから行き（夕暮れに帰る人と同じ。nightBehaviour）、
 * 遠ければ持ち場まで担いで行き、着いた所で集落の蓄えに足したことにする（頭上に荷を載せたまま一晩立ち、戦わないように）。
 */
const SET_DOWN_AT = 24;
function setDownLoad(g: Game, r: Resident, post: { x: number; y: number }): void {
  if (!r.carrying) return;
  const st = storeFor(g, r);
  if ((st && dist(r.x, r.y, st.doorX, st.doorY) < 60) || dist(r.x, r.y, post.x, post.y) < SET_DOWN_AT || g.watchPerch.has(r.id)) deposit(g, r);
}
/** 持ち場へ着く前に戦い・塞ぎ・継ぎはぎに掛かった守り手や、警鐘で破れ目に着いた守り手も、荷を置く（その場で蓄えに足す）。歩いている間は担いだまま。常に true。 */
function settled(g: Game, r: Resident): boolean {
  if (r.carrying && (!r.moving || r.state === 'fight' || r.state === 'work')) deposit(g, r);
  return true;
}

/** 高い所にいれば降りる（持ち場を離れる前に）。降りている途中なら true。 */
function climbDown(g: Game, r: Resident, dt: number): boolean {
  if (!Watch.descend(g, r, dt)) return false;
  r.moving = false;
  r.state = 'idle';
  r.attackT = 0;
  return true;
}

/** 夜番の一突き（§36）：手にしている物（仕事道具・棒）で、見張りの槍より弱い。 */
function watchDmg(g: Game, s: Settlement, r: Resident): number {
  const tool = r.job !== 'none';
  return spearDmg(g, s, r) * (tool ? 0.875 : 0.625) * (smithyTier(g, s) >= 2 ? 14 / 21 : 1);
}

/** 夜の継ぎはぎの速さ（昼の直しの何倍か）。 */
const NIGHT_PATCH = 0.5;
/** 継ぎはぎしている柵（住民ごと。保存しない）と、払いかけの木材。 */
const patching = new WeakMap<Resident, { id: number; owed: number }>();
/**
 * 歩いて着けなかった柵（住民ごと・その夜だけ。保存しない）。家が柵に寄って建ち、柵の内側の立つ所が
 * 建物と柵の間の小さな隙間になると着けない。同じ柵へ一晩じゅう向かい直さないよう、その夜は選ばない。
 */
const patchSkip = new WeakMap<Resident, { day: number; ids: Set<number> }>();

/**
 * 夜番の大工が、傷んだ柵・門を内側から少しずつ直す（§36）。木材を使う。壊れ切った物・急ごしらえで塞いだ山は直さず（昼に直す）、近くに敵がいる間は直さない。
 * 直していれば true。
 */
function patch(g: Game, r: Resident, dt: number, s: Settlement, post: { x: number; y: number }): boolean {
  if (s.stock.wood < 1) return false;
  const ok = (b: Building | undefined): b is Building => !!b && b.sid === s.id && isWall(b.type) && b.progress >= 1 && !b.broken && !b.plug && b.hp < b.maxHp
    && !g.undead.some((u) => u.deadT <= 0 && u.burnT <= 0 && Math.abs(u.x - b.x) < 60 && dist(u.x, u.y, b.x, b.y) < 60);
  let skip = patchSkip.get(r);
  if (!skip || skip.day !== g.clock.day) { skip = { day: g.clock.day, ids: new Set() }; patchSkip.set(r, skip); }
  let m = patching.get(r);
  let b = m ? g.building(m.id) : undefined;
  if (!ok(b)) {
    // 持ち場にいちばん近い、傷んだ柵（輪のどこでも）。
    b = undefined;
    let bd = Infinity;
    for (const o of g.bOf(s)) {
      if (!ok(o) || skip.ids.has(o.id)) continue;
      const d = dist(o.x, o.y, post.x, post.y);
      if (d < bd) { bd = d; b = o; }
    }
    if (!b) { patching.delete(r); return false; }
    m = { id: b.id, owed: 0 };
    patching.set(r, m);
    r.anim = 0; // 次の柵へ移ったら、振り上げる所から（前の柵の振りの続きで、一振り目を多く数えない）
  }
  if (climbDown(g, r, dt)) return true;
  // 柵の内側に立つ。
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy) || 1;
  const spot = standPoint(g, b.x - (ox / l) * 14, b.y - (oy / l) * 14);
  tookGiveUp(r);
  if (!walkToSpot(g, r, spot.x, spot.y, dt, 6)) {
    // 近づけずに諦めたら、その夜はこの柵を選ばない。
    if (tookGiveUp(r)) { skip.ids.add(b.id); patching.delete(r); }
    return true;
  }
  if (r.state !== 'work') r.anim = 0; // 着いた所から、振り上げて打つ
  if (g.plugFor.delete(r.id)) r.anim = 0; // 破れ目から柵直しへ移ったら、振り上げから打ち直す（破れ目へ戻った時も）
  r.state = 'work';
  r.moving = false;
  const hit = strike(r, dt, 3);
  faceToward(r, b.x, b.y);
  if (!hit) return true;
  g.play('hammer', b.x, b.y, 0.35);
  // 槌が当たるたびに、一振り分ずつ直る。
  const def = BUILD_DEFS[b.type];
  const gain = Math.min(b.maxHp - b.hp, (b.maxHp / (def.work * 0.8)) * NIGHT_PATCH * hit);
  b.hp += gain;
  // 直した分だけ木材を払う（昼の直しと同じ割合：満ちるまで直すと、建てる資材の半分）。
  m!.owed += (gain / b.maxHp) * ((def.cost.wood ?? 0) + (def.cost.stone ?? 0)) * 0.5;
  while (m!.owed >= 1 && s.stock.wood >= 1) { s.stock.wood -= 1; m!.owed -= 1; }
  if (b.hp >= b.maxHp) { b.hp = b.maxHp; patching.delete(r); }
  return true;
}

/** 破れ目を塞ぐ：一人で塞ぎ切るまでの秒・使う木材・塞いだ山の強さ・そばに敵がいれば塞がない遠さ。 */
const PLUG_WORK = 6, PLUG_WOOD = 2, PLUG_HP = 60, PLUG_CLEAR = 70;
/**
 * 夜番・起きた大人が、夜に破られた柵・石壁を、荷車・薪・戸板で急ごしらえに塞ぐ（§36。ユーザーと決めた）。
 * 破れ目のそばに敵がいない間だけ、内側から塞ぐ（何人かで塞げば早い）。木材を使う。門は塞がない（昼に建て直す）。塞いでいれば true。
 */
function plugBreach(g: Game, r: Resident, dt: number, s: Settlement): boolean {
  if (s.stock.wood < PLUG_WOOD) return false;
  const skip = g.watchPlugSkip.get(r.id), foot = footOf(g, r);
  let b: Building | undefined, bd = Infinity;
  for (const o of g.bOf(s)) {
    if (!o.broken || !isWall(o.type) || isGate(o.type) || o.progress < 1 || skip?.has(o.id)) continue;
    const d = Math.hypot(o.x - foot.x, o.y - foot.y);
    if (d >= bd) continue;
    let foe = false;
    for (const u of g.undead) {
      if (u.deadT > 0 || u.burnT > 0 || u.kind === 'wraith' || !hits(W_FOOT, u)) continue;
      if (Math.abs(u.x - o.x) < PLUG_CLEAR && Math.hypot(u.x - o.x, u.y - o.y) < PLUG_CLEAR) { foe = true; break; }
    }
    if (!foe) { bd = d; b = o; }
  }
  if (!b) return false;
  // 破れ目の内側に立つ（瓦礫は通れるが、塞いだ後に閉じ込められないよう、内側から積む）。立つ所がなければ、高い所からも降りない。
  const spot = plugSpot(g, s, b);
  if (!spot) { skipPlug(g, r, b); return false; }
  if (climbDown(g, r, dt)) return true;
  tookGiveUp(r);
  const arrived = walkTo(g, r, spot.x, spot.y, dt, 6, false);
  // 着けない破れ目（経路がない・門の向こう）は、その夜は選ばない。
  if (!arrived && tookGiveUp(r)) { skipPlug(g, r, b); return false; }
  if (!arrived) return true;
  // 着いた所と、続けて次の破れ目へ移った所から、振り上げて打つ（前の振りの続きで、一振り目を多く数えない）。
  if (r.state !== 'work' || g.plugFor.get(r.id) !== b.id) r.anim = 0;
  g.plugFor.set(r.id, b.id);
  r.state = 'work';
  r.moving = false;
  const hit = strike(r, dt, 3);
  faceToward(r, b.x, b.y);
  if (hit) g.play('hammer', b.x, b.y, 0.4);
  // 槌が当たるたびに一振り分ずつ積み、塞ぎ終えるのも槌の当たった時。
  const t = (g.watchPlug.get(b.id) ?? 0) + hit * (r.job === 'carpenter' ? 1.5 : 1);
  // 破れ目の中に誰か（住民・騎士・主人公・敵）が立っていれば、出るまで待ってから塞ぐ（壁の中に閉じ込めない）。
  if (t < PLUG_WORK || !hit || inGap(g, b, r)) { g.watchPlug.set(b.id, Math.min(t, PLUG_WORK)); return true; }
  g.watchPlug.delete(b.id);
  s.stock.wood -= PLUG_WOOD;
  b.broken = false;
  b.plug = true;
  b.hp = Math.min(b.maxHp, PLUG_HP);
  g.navDirty = true;
  // 塞いだ山は見て分かるので、できごとには出さない（§41）。
  return true;
}

/** その夜は、この破れ目を塞ぎに行かない（着けない・立つ所がない）。 */
function skipPlug(g: Game, r: Resident, b: Building): void {
  const sk = g.watchPlugSkip.get(r.id) ?? new Set<number>();
  sk.add(b.id);
  g.watchPlugSkip.set(r.id, sk);
}

/** 壁の一枚の上（壁の向きに沿った長さ・厚み）か、その石段の上（塞ぐと石段も通れなくなる）に立っているか。 */
function onWall(b: Building, x: number, y: number): boolean {
  const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
  const box = (cx: number, cy: number, hw: number, hd: number) => {
    const dx = x - cx, dy = y - cy;
    return Math.abs(dx * ca + dy * sa) < hw && Math.abs(-dx * sa + dy * ca) < hd;
  };
  if (box(b.x, b.y, b.w / 2 + 6, b.d / 2 + 6)) return true;
  // 毎フレーム人ごとに呼ぶので、import した関数をローカル変数にコピーしてから使う（AGENTS.md。循環 import なので、初回の呼び出し時にコピーする）。
  stairWall_ ??= Watch.stairWall; stairOf_ ??= Watch.stairOf;
  if (!stairWall_(b)) return false;
  const st = stairOf_(b).mid;
  return box(st.x, st.y, 24, 10);
}
let stairWall_: typeof Watch.stairWall | undefined, stairOf_: typeof Watch.stairOf | undefined;

/** 破れ目の中に、塞ぐ本人のほかの誰か（住民・騎士・主人公・地を歩く敵）が立っているか。死霊（壁を抜ける）・吊られた屍・舞う鴉は数えない。 */
function inGap(g: Game, b: Building, self: Resident): boolean {
  for (const o of g.residents) {
    if (o === self) continue;
    const at = outdoorsOf(g, o);
    if (at && onWall(b, at.x, at.y)) return true;
  }
  for (const u of g.undead) if (u.deadT <= 0 && u.kind !== 'wraith' && hits(W_FOOT, u) && onWall(b, u.x, u.y)) return true;
  // 破れ目で倒れた人の亡骸と、獣も（壁の中に閉じ込めると、運び出せず弔えない）。
  for (const c of g.corpses) if (c.carrier == null && onWall(b, c.x, c.y)) return true;
  for (const a of g.animals) if (a.hp > 0 && onWall(b, a.x, a.y)) return true;
  return false;
}

/** 破れ目を塞ぐ時に立つ所：破れ目の内側で、輪の内にあり、壁の上でない所（家が壁に寄って建っていれば、少し奥）。なければ null。 */
function plugSpot(g: Game, s: Settlement, b: Building): { x: number; y: number } | null {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy) || 1;
  for (const d of [16, 24, 34]) {
    const qx = b.x - (ox / l) * d, qy = b.y - (oy / l) * d;
    if (standCell(g.world, qx, qy) < 0) continue; // 家などで立てるマスがない
    const p = standPoint(g, qx, qy);
    // 輪を広げている間の外の輪の壁なら、その輪の内（壁の段の線で測る）。
    if (Math.hypot(p.x - s.x, p.y - s.y) < rimAt(s, p.x, p.y, wallLv(b, s)) - 8 && !onWall(b, p.x, p.y)) return p;
  }
  return null;
}

/** 退いて休んでいる所が聖堂（聖堂が建っていなければ、籠もっている所どこでも）なら true（§40）。 */
function restingInChapel(g: Game, r: Resident, home: Settlement): boolean {
  const ch = hallOf(g, home);
  return !ch || r.inside === ch.id;
}


/**
 * 夜番（§36）：今夜の夜番なら、柵の持ち場に立つ。持ち場の近くの敵と戦い、警鐘が鳴れば破れ目へ駆けつける。
 * 大工は、敵のいない間に傷んだ柵を継ぎはぎする。夜番でなければ false。
 */
function nightWatch(g: Game, r: Resident, dt: number): boolean {
  const home = sOf(g, r);
  if (!home || !Watch.onWatch(g, r)) return false;
  dropDayTask(r);
  // 警鐘で起きた大人（§36）：戦い慣れていないので、一撃受けたら（か、退く体力を切ったら）聖堂へ退き、その警鐘の間はもう出ない。
  const hit = g.watchRoused.get(home.id)?.get(r.id); // 毎フレーム住民ごとに呼ぶので、Game の値を直に読む
  // 主人公がそばで戦っていれば踏みとどまる（一撃受けても退かず、退く体力も下がる。§44）。
  // 打って出てついて行った者は、先頭のそばの立つ所で測る（§45）。
  const sortie = g.sortieOut.size ? followSpot(g, home, r) : null;
  const rally = g.heroFightT > 0 && rallied(g, sortie ?? ((hit != null && alarmOf(g, home)) || frontPost(g, home, r) || watchPostOf(g, home, r)));
  const hold = rally ? STAND.retreat : WATCH_RETREAT;
  if (rally) g.sortieRallied.add(r.id); // その夜、主人公がそばで踏みとどまらせた（打って出る時について行きやすい。§45）
  if (hit != null && ((hit && !rally) || r.hp < hold)) {
    // 高い所にいれば、まず降りる（降りるまでは駆けつけた者のまま。降りてから聖堂へ向かう）。
    if (r.inside == null && climbDown(g, r, dt)) return true;
    Watch.unrouse(g, r);
    deposit(g, r); // 担いでいた荷は置いて退く（蓄えに足す）
    r.attackT = 0;
    // 聖堂の中なら、そのまま休む。家の中で（死霊に）襲われたなら、家を出て聖堂へ退く。
    if (r.inside != null) { if (g.building(r.inside)?.type === 'chapel') return false; leave(g, r); }
    const s = hallOf(g, home) ?? shelterOf(g, r);
    if (s) setTask(g, r, 'flee', s.doorX, s.doorY, s.id);
    return true;
  }
  // 聖堂へ退いている間は、手当てを受けて退く体力を超えるまで休む（§40）。
  if (r.inside != null) { if (r.hp < WATCH_RETREAT && restingInChapel(g, r, home)) { r.state = 'inside'; return true; } leave(g, r); }
  if (r.hp < hold) {
    if (g.sortieOut.has(r.id)) Sortie.drop(g, r); // 打って出ていれば、深手で柵の内へ戻る（§45）
    // 傷を負ったら聖堂へ退く。戦い慣れていないので、見張りより早く退く。高い所にいれば、まず降りる。担いでいた荷は置いて退く。
    g.watchFalling.add(r.id); // 前線の並びから外す（残りの者が詰める）
    if (climbDown(g, r, dt)) return true;
    deposit(g, r);
    const s = hallOf(g, home) ?? shelterOf(g, r);
    if (s && walkToDoor(g, r, s, dt, 5)) enter(g, r, s);
    else if (s && tookGiveUp(r)) r.state = 'idle'; // 着けずに止まったら、戦う姿のまま立たない
    return true;
  }
  g.watchFalling.delete(r.id);
  // 打って出てついて行った（§45）：先頭に立つ者のそばに立ち、そのまわりの敵と戦う（柵の外でも §47 の戦い方のまま）。
  if (sortie) {
    if (defend(g, r, dt, home, sortie, watchDmg(g, home, r), false, sortie)) return settled(g, r);
    if (walkToSpot(g, r, sortie.x, sortie.y, dt, 6)) { r.moving = false; r.state = 'idle'; } else r.state = 'walk'; // 立てる所へ寄せて歩く
    return settled(g, r);
  }
  const roused = hit != null;
  // 起きた大人は、持ち場でなく破れ目に立つ。
  const base = (roused && alarmOf(g, home)) || watchPostOf(g, home, r);
  // 群れの来る方角に前線があれば、夜番の持ち場はそこ（§44）。叫びに応えるか・叩かれている柵へ寄るかも、前線のそばで決める（前線を離れない）。
  // 囲まれた主人公のそばにいれば、持ち場（前線）を少し離れて助けに入る（§45）。柵の向こうへは出ない。
  const bs = g.heroBeset;
  const assist = bs && !aloftL(g, r) && Math.abs(bs.x - r.x) < ASSIST_R && dist(bs.x, bs.y, r.x, r.y) < ASSIST_R && !wallBetween(g.world, r.x, r.y, bs.x, bs.y) ? bs : null;
  const own = assist ?? (roused ? base : frontPost(g, home, r) ?? base);
  const post = assist ?? (roused ? base : guardPost(g, home, r, own));
  // 叩かれている柵へ寄っているか（前線に並ぶのとは分ける。前線は持ち場の代わりで、塞ぐ・継ぎはぎは止めない）。
  const struck = post !== own;
  setDownLoad(g, r, post);
  if (defend(g, r, dt, home, post, watchDmg(g, home, r), roused, own)) return settled(g, r);
  // 戦う敵がいなければ、破られた柵を急ごしらえで塞ぐ（叩かれている柵へ寄っている間は、そこを離れない）。
  if (!struck && plugBreach(g, r, dt, home)) return settled(g, r);
  // 叩かれている柵へ寄っている間は、継ぎはぎに回らない。
  if (r.job === 'carpenter' && !struck && !alarmOf(g, home) && patch(g, r, dt, home, post)) return settled(g, r);
  standGuard(g, r, dt, home, post, own);
  return settled(g, r);
}

/** 囲まれた主人公を助けに入る守り手の遠さ（§45）。 */
const ASSIST_R = 150;

/**
 * 倒れた者を起こしに行く（§45）：そばに倒れた住民か主人公がいて、どちらのそばにも敵がいなければ、歩いて行って傷を縛り、起こす。
 * 起こしに行っていれば true。
 */
function rescue(g: Game, r: Resident, dt: number): boolean {
  if (g.rescuers.size) g.rescuers.delete(r.id);
  const t = rescueOf(g, r);
  if (!t) return false;
  if (climbDown(g, r, dt)) return true;
  // 先にフラグを付ける（ほかの者が同じ人へ行かないように）。
  const d = t.who ? t.who.down : g.body.down;
  if (d) claimDown(d, r.id);
  dropDayTask(r);
  if (!walkTo(g, r, t.x, t.y, dt, 8)) { r.state = 'walk'; return true; }
  r.moving = false;
  r.state = 'work';
  g.rescuers.add(r.id); // 両手をかざして傷を縛る姿（motion.ts）
  faceToward(r, t.x, t.y);
  tendDown(g, r, t.who, dt);
  return true;
}

/**
 * 起きた大人が斬りかかれる敵：そのそば（FRIEND_R）の地面に、自分のほかの守り手（見張り・今夜の夜番・ほかの起きた大人・騎士・主人公）がいる。
 * 数で囲んで叩く（ユーザーと決めた）。退く体力を切った人・一撃受けた起きた大人・高い所から射ている人・壁の向こうの人は数えない。
 * 同じ敵を狙って間合いの外で待っている守り手も数える。待つ遠さは FRIEND_R の外なので、数えないと、動かない敵の前で
 * 起きた大人どうしが互いを加勢と見ずに、いつまでも待ち合う。
 */
const FRIEND_R = 55;
function backedUp(g: Game, r: Resident, home: Settlement, foe: { id: number; x: number; y: number }): boolean {
  const cur = g.watchDuty.get(home.id);
  const duty = cur && cur.day === g.clock.day ? cur.rids : undefined;
  const roused = g.watchRoused.get(home.id);
  for (const o of g.rOf(home)) {
    // 見張りは 30 まで踏みとどまる（§36）。夜番は退く体力まで。
    // 主人公は下でまとめて見る（高い所の主人公は数えない）。
    if (o === r || !o.alive || o.inside != null || o.age < 15 || o.hp < (o.job === 'watchman' ? 30 : WATCH_RETREAT) || g.watchPerch.has(o.id) || o.id === g.heroRid) continue;
    if (Math.abs(o.x - foe.x) >= WAIT_R) continue;
    const d = Math.hypot(o.x - foe.x, o.y - foe.y);
    if (d > FRIEND_R && !(d < WAIT_R && g.watchFoe.get(o.id) === foe.id)) continue;
    if (!(o.job === 'watchman' || (duty && duty.includes(o.id)) || roused?.get(o.id) === false)) continue;
    if (!wallBetween(g.world, o.x, o.y, foe.x, foe.y)) return true;
  }
  for (const n of g.npcs) if (npcAfoot(g, n) && n.sid === home.id && n.hp > n.maxHp * 0.3 && Math.hypot(n.x - foe.x, n.y - foe.y) <= FRIEND_R && !wallBetween(g.world, n.x, n.y, foe.x, foe.y)) return true;
  // 主人公は、その集落の人で、外の地面に立っている時だけ（高い所に上がっている者は、登り降りの途中も、そばで戦う加勢に数えない。住民と同じ。§36）。
  const hr = g.resident(g.heroRid);
  return !!hr && hr.sid === home.id && bodyLevel(g) === H_GROUND && Math.hypot(g.body.x - foe.x, g.body.y - foe.y) <= FRIEND_R && !wallBetween(g.world, g.body.x, g.body.y, foe.x, foe.y);
}

/** 昨夜の夜番は、朝のうち眠る（見張りの朝と同じ。§36）。眠っていれば true。 */
function sleepAfterWatch(g: Game, r: Resident, dt: number): boolean {
  if (r.job === 'watchman' || !Watch.watchedLastNight(g, r) || g.clock.t >= dayLen(g.cal, g.clock.day) * 0.4) return false;
  if (r.inside != null) { r.state = 'inside'; return true; }
  if (waitOutside(g, r)) return true;
  const s = shelterOf(g, r);
  if (!s) return false;
  if (!r.task || r.task.kind !== 'home') setTask(g, r, 'home', s.doorX, s.doorY, s.id);
  walkInside(g, r, s, dt);
  return true;
}

/** 警鐘で、破れ目の近くの家の子ども・老人を聖堂へ移す（watch.ts が並べた分）。 */
function moveForAlarm(g: Game): void {
  for (const m of g.watchMove) {
    const r = g.resident(m.rid), to = g.building(m.to);
    if (!r || !r.alive || !to || !isStanding(to) || r.inside === to.id) continue;
    if (r.inside != null) leave(g, r);
    setTask(g, r, 'flee', to.doorX, to.doorY, to.id);
  }
  g.watchMove.length = 0;
}

/** 矢を作りに、倉（なければ自分の家）の戸口へ行く。行く所がなければ false。 */
function fletchTask(g: Game, r: Resident, s: Settlement): boolean {
  const b = g.bOf(s).find((o) => o.type === 'storehouse' && isStanding(o)) ?? (r.homeId != null ? g.building(r.homeId) : undefined);
  if (!b || !isStanding(b)) return false;
  setTask(g, r, 'fletch', b.doorX, b.doorY, b.id);
  return true;
}

/**
 * 世界の一日目の朝の様子（設計書 §6）。全員が同じ点から一斉に歩き出さないよう、始まる前の夜の続きとして置く。
 *   - 一日目に開かれた集落（逃れてきた生き残り）：一夜を越した家・聖堂の中から始まり、朝の出る時刻のずれで少しずつ外へ出る。
 *   - それより前からある集落：暮らしはもう回っている。昼の仕事を決め、その持ち場に着いたところから始まる。夜番は眠っている。
 * 主人公と騎士は除く（主人公は生まれの場所に、騎士は体が動く）。
 */
export function openingScene(g: Game): void {
  const hero = g.heroRid;
  for (const s of g.settlements) {
    if (s.fallen) continue;
    const settled = s.foundedDay < g.clock.day;
    for (const r of g.rOf(s)) {
      if (r.id === hero || r.job === 'knight' || r.inside != null) continue;
      if (!settled || (r.job === 'watchman' && r.age >= 15)) {
        const b = shelterOf(g, r, s);
        if (b) enter(g, r, b);
        continue;
      }
      pickDayTask(g, r);
      const t = r.task;
      if (!t) continue;
      let { x, y } = t;
      // 狩りは、獲物の上ではなく、少し手前で忍び寄っているところから。
      if (t.kind === 'hunt') {
        const d = dist(x, y, s.x, s.y);
        if (d > 1) { const k = Math.min(1, 50 / d); x += (s.x - x) * k; y += (s.y - y) * k; }
      }
      const p = standPoint(g, x, y);
      r.x = p.x;
      r.y = p.y;
      r.moving = false;
    }
  }
}

export function postOf(g: Game, s: Settlement, r: Resident): { x: number; y: number } {
  const watchmen = g.rOf(s).filter((o) => o.job === 'watchman');
  const i = Math.max(0, watchmen.indexOf(r));
  // 柵のない村の見張りは、柵の線（何もない野）でなく、夜に皆が籠もる聖堂の戸口の前に立つ。
  // 祈りの場の村は籠もる聖堂がないので、門の側（柵のない輪の線）に立つ（§55）。
  const ch = Watch.fenced(g, s) ? undefined : hallOf(g, s);
  if (ch) return { x: ch.doorX + (i % 2 ? 24 : -24) * (1 + Math.floor(i / 2)), y: ch.doorY + Watch.DOOR_GUARD };
  const gate = s.gates[i % s.gates.length];
  const a = gate.angle + (Math.floor(i / 2) % 2 ? 0.25 : 0);
  return rimPoint(s, a, 22);
}

// ---- 被害と死 ----

/**
 * 盾で受けきれた一撃の、少しだけ通った傷（§44）：踏みとどまるので、退くフラグも逃げ出しもしない（NPC の騎士の chipNpc と同じ）。
 * その傷で体力が尽きるなら、打たれた時と同じに倒れる。
 */
export function chipResident(g: Game, r: Resident, dmg: number, by: string, from?: { x: number; y: number }): void {
  const x = dmg * 100 / bodyOf(r.job, r.age).hp;
  if (r.hp - x <= 0) hurtResident(g, r, dmg, by, true, from);
  else r.hp -= x;
}

/**
 * 住民が傷を受ける。blocked は盾で受けて通った傷（§44）：主人公が盾で受けた時と同じく、噛まれても感染せず、呪われない。
 * 構えが崩れて受けた傷は、打たれた時と同じく退く・逃げ出す（受けきれた傷は chipResident）。from は打った者の場所（血はそこから離れる向きへ飛ぶ）。
 */
export function hurtResident(g: Game, r: Resident, dmg: number, by: string, blocked = false, from?: { x: number; y: number }): void {
  // 届くかは、狙う時と同じ高さの表で決める（台の上には鴉と死霊だけ、家の中には死霊だけ。§36）。
  if (!Height.reaches(Height.reachOf(by), Height.residentLevel(g, r))) return;
  // 跳び退いた始めの間は打たれない（主人公の回避と同じ。arms.ts の DODGE）。
  if (dodgeSafe(r.dodge)) return;
  // 倒れ伏している間にまた打たれたら、死ぬ（§45）。
  if (r.down) { Downed.struckDown(g, r, by); return; }
  // 健康（r.hp）は体の大きさに対する割合なので、受けた傷は体の大きさで割る（主人公と同じ体で、同じ一撃が同じだけ効く。§44）。
  r.hp -= dmg * 100 / bodyOf(r.job, r.age).hp;
  r.hurtT = Motion.HURT_T;
  // 警鐘で起きた大人なら、一撃受けたフラグを付ける（§36。退かせる）。
  const roused = r.sid >= 0 ? g.watchRoused.get(r.sid) : undefined;
  if (roused?.has(r.id)) roused.set(r.id, true);
  // 見張り台・石壁の上（登り降りの途中も）なら、描く所の高さで血が散る（体の場所は立つ所・登り口で、高さは持たない。§36）。
  // 家の中で壁越しに啜られた血は、外からは見えない（描けば屋根の上に出る）。
  if (r.inside == null) {
    const at = Watch.bleedOf(g, r);
    g.addBlood(at.x, at.y, at.z + 8, 0.5, awayFrom(at.x, at.y, from), at.surface, at.foot, at.perch);
  }
  g.play('hurt', r.x, r.y, 0.6);
  // 体力が尽きた大人は、死なずにその場に倒れ伏す（起こされなければ血を流し尽くす。§45）。
  if (r.hp <= 0 && Downed.canFall(g, r, by)) {
    Watch.unrouse(g, r);
    g.watchFalling.add(r.id); // 前線の並びから外す（残りの者が詰める）
    deposit(g, r); // 担いでいた荷は、倒れた所で蓄えに足す
    Downed.fall(g, r, by);
    return;
  }
  if (r.hp <= 0) {
    const house = by === 'wraith' && r.inside != null ? g.building(r.inside) : undefined;
    die(g, r, by === 'wraith' ? '死霊に命を啜られた' : by === 'skeleton' ? '骸骨兵に斬られた' : by === 'deadknight' ? '屍騎士に斬られた' : by === 'crow' ? '屍喰い鴉につつかれた' : by === 'worm' ? '背骨の長虫に噛まれた' : by === 'tree' ? '穢れの樹の根に貫かれた' : by === 'beetle' ? '墓虫に食われた' : by === 'armor' ? '空の鎧に斬られた' : by === 'werewolf' ? '獣に裂かれた' : '屍者に襲われた', false, true);
    // 眠ったまま命を啜られた人がいれば、同じ屋根の下の人が気づいて起きる（§36）。
    const other = house?.occupants.map((id) => g.resident(id)).find((o) => o && o.alive && o.id !== g.heroRid);
    if (other) wakeFromWraith(g, other);
    return;
  }
  // 屍者に噛まれると、4 割で感染する（骸骨兵・死霊では感染しない。設計書 §19）。
  if (!blocked && (by === 'zombie' || by === 'bloated' || by === 'hanged' || by === 'dog')) Funeral.maybeInfect(g, r); // 膨れ屍・吊られ屍も屍者の仲間（噛まれると感染する）
  // 獣の姿の人狼に裂かれると、3 割で呪われる（屍者の感染とは別。設計書 §28）。
  if (!blocked && by === 'werewolf') Werewolf.maybeCurse(g, r);
  // 亡骸を運ぶ・弔う人は、どの鴉につつかれても手を止めない（運び出せば鴉は去る）。
  const own = ownedCorpse(r);
  const crowAt = by === 'crow' && r.inside == null && r.job !== 'watchman' && own < 0 ? crowedCorpse(g, r.x, r.y, CROW_WARY) : null;
  if (crowAt) fleeFrom(g, r, crowAt);
  else if (r.inside == null && r.job !== 'watchman' && !(by === 'crow' && own >= 0)) flee(g, r);
  else if (by === 'wraith' && r.inside != null) wakeFromWraith(g, r);
}

/** 聖堂へ走る道のまわりで、ほかの敵がいないかを見る広さ。 */
const WAKE_SAFE = 80;
/** これより明るい所の死霊は、灯りで弱っているので道の脅威に数えない。 */
const WAKE_LIT = 0.3;

/**
 * 家の中で死霊に命を啜られた（設計書 §36）：目を覚まして叫び、同じ屋根の下の人と一緒に、灯りのある聖堂へ逃げる。
 * 聖堂の中なら、灯りが死霊を弱らせるので、そのまま留まる。叫びを聞いた近くの夜番と騎士が駆けつける。
 */
function wakeFromWraith(g: Game, r: Resident): void {
  const s = sOf(g, r);
  const b = r.inside != null ? g.building(r.inside) : undefined;
  if (!s || !b) return;
  Watch.cry(g, s, b.doorX, b.doorY);
  if (b.type === 'chapel') return;
  r.sayText = '死霊だ！ 起きろ！';
  r.sayT = 3;
  // 聖堂が壊れていれば、ほかに逃げ込める灯りはないので、家に留まって叫ぶだけ（夜番が駆けつける）。
  const ch = hallOf(g, s);
  if (!ch) return;
  // 外に屍者や骸骨兵がうろついていれば、家を出ずに叫ぶだけ（聖堂へ走る道で捕まる）。
  const mx = (b.doorX + ch.doorX) / 2, my = (b.doorY + ch.doorY) / 2, half = dist(b.doorX, b.doorY, ch.doorX, ch.doorY) / 2 + WAKE_SAFE;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || u.kind === 'crow' || u.hang) continue;
    // 死霊は、この家を襲っている物と、灯りの中で弱っている物は数えない（暗がりのほかの死霊は道の脅威）。
    if (u.kind === 'wraith' && (dist(u.x, u.y, b.x, b.y) < Math.max(b.w, b.d) / 2 + 30 || lightAt(g, u.x, u.y) > WAKE_LIT)) continue;
    if (Math.abs(u.x - mx) < half && Math.abs(u.y - my) < half && dist(u.x, u.y, mx, my) < half) return;
  }
  for (const id of [...b.occupants]) {
    const o = g.resident(id);
    // 主人公は、逃げるかどうかをプレイヤーが決める。もう逃げ始めている人はそのまま。
    if (!o || !o.alive || o.id === g.heroRid || o.task?.kind === 'flee') continue;
    leave(g, o);
    setTask(g, o, 'flee', ch.doorX, ch.doorY, ch.id);
  }
}

function flee(g: Game, r: Resident): void {
  const s = sOf(g, r);
  if (!s) return;
  const target = hallOf(g, s) ?? shelterOf(g, r);
  if (target) setTask(g, r, 'flee', target.doorX, target.doorY, target.id);
}

/** 建物が破られた。中の住民は逃げ出す。 */
export function evacuate(g: Game, b: Building): void {
  const ids = [...b.occupants];
  for (const id of ids) {
    const r = g.resident(id);
    if (!r) continue;
    leave(g, r);
    if (!r.alive) continue;
    const s = g.settlement(b.sid);
    if (!s) continue;
    const ch = hallOf(g, s);
    let to = ch !== b ? ch : undefined;
    if (!to) to = g.bOf(s).find((o) => o !== b && isStanding(o) && (o.type === 'house' || o.type === 'storehouse'));
    if (to) setTask(g, r, 'flee', to.doorX, to.doorY, to.id);
  }
  b.occupants = [];
}

/** 屍者の湧く場所（祭壇・墓所など）の円の外でも、ここまではその場所で倒れたとみなす遠さ。 */
const SITE_NEAR = 60;

/**
 * r が死ぬ。foe は、夜の敵（屍者・死霊・獣など）に殺されたか（集落が夜襲で人を失ったと数える。感染・老い・飢えで夜に死んでも数えない：
 * 襲撃の和らぎと、騎士の誓いの判定に効く）。numeric は、数字の決まり（数字の夜襲・死霊の分など）で死んだか（その集落で死んだものと
 * する。数字で進む集落の住民の位置は、一人ずつ動いていた頃のままなので測らない。数字の決まりは夜明けに決まるので、人を失った日は
 * 呼ぶ側が記録し、ここで効くのは死霊に奪われた数）。祭壇への挑戦は集落の遠近と斬り合いの有無が一致しないので、
 * 夜襲の判定とは別に、撮影イベントを抽象シミュレーションとして記録するかを呼び出し元が指定する。
 */
export function die(g: Game, r: Resident, cause: string, infected = false, foe = false, numeric = false, captureAbstract?: boolean): void {
  if (!r.alive) return;
  // 一人ずつ動かす夜に獣に人を奪われた集落も、主人公が離れた後の夜（数字の夜）に獣を待ち構える。倒れ伏したまま息絶えた人も数える。
  if (!numeric && cause.startsWith('獣に裂かれた')) { const st = sOf(g, r); if (st) Werewolf.noteWolfLoss(st, g.clock.day); }
  // 主人公は体の倒れた所で（住民の記録の位置は、家の中では戸口のまま）。亡骸も、集落のそばかを測るのも、ここ。
  if (r.id === g.heroRid && g.body.inside == null) { r.x = g.body.x; r.y = g.body.y; }
  Sortie.onDie(g, r); // 打って出て柵の外で斃れた（§45）
  // 高い所で倒れた者は、登り口に落ちる（亡骸を建物の上に残さない。§36）。
  Watch.dropResident(g, r);
  if (r.id === g.heroRid) Watch.dropHero(g);
  // 開拓の道中で倒れた：仲間は、着いた地にその名を付ける（§32）。
  const tr = r.trip;
  if (tr?.kind === 'pioneer') {
    for (const o of g.residents) if (o !== r && o.alive && o.trip?.kind === 'pioneer' && o.trip.tx === tr.tx && o.trip.ty === tr.ty) o.trip.mourn ??= r.name;
  }
  // NPC の騎士は、体（NpcKnight）の倒れた所に亡骸が残る。その体も、もう動かない（老衰・病・飢え・戦い。§29）。
  const body = r.job === 'knight' ? g.npcs.find((o) => o.rid === r.id && !o.gone) : undefined;
  if (body) {
    r.x = body.x;
    r.y = body.y;
    body.gone = body.dead = true;
    body.action = 'down';
    body.duel = undefined;
    body.assault = undefined;
    // 担いでいた鉄は、倒れた所に落ちる（世界から消さない。npc.ts の fall と同じ）。
    if (body.haul?.got) g.drops.push({ id: g.id(), x: body.x, y: body.y + 2, load: { iron: body.haul.got } });
    body.haul = undefined;
    body.guardRid = undefined;
  }
  // 集落を守って倒れた騎士は、聖堂の前に剣が立つ（§32）。NPC の騎士は、体の倒れた所で見る。
  // 獣の姿で討たれた騎士は、守って倒れたのではない（§28）。
  if (cause !== BEAST_SLAIN) Keepsakes.knightFell(g, r);
  // 亡骸を残す（弔わなければ翌晩起き上がる。設計書 §19）。聖都の住民は、聖域の墓所に葬られる（§56）。
  const entombed = Holy.entomb(g, r);
  const at = entombed ? r : Funeral.addCorpse(g, r, infected || r.infectedDay != null);
  r.alive = false;
  Eq.death(g, r, at);
  if (entombed) Eq.release(g, r, g.settlement(r.sid)!);
  r.hp = 0;
  r.deathDay = g.clock.day;
  r.deathCause = cause;
  leave(g, r);
  r.task = null;
  g.residentsChanged();
  g.stats.deaths++;
  // 夜の敵に人を失った集落は、しばらく襲撃が和らぐ（§15 の 6 の緩急）。数字の夜襲・遠くの人狼は夜明けに決まるので、そちらがその夜の
  //   日付で記録する。
  //   集落のそばで殺された時だけ。夜襲の届く遠さの内でも、屍者の湧く場所（祭壇・墓所など）で倒れたのは数えない（祭壇へ出向いた騎士や
  //   主人公が倒れても、集落が夜襲で人を失ったのではない）。打って出た所・遠くの畑・柵の外の小屋は数える。
  const ls = sOf(g, r);
  //   屍者の湧く場所は、祭壇の立っている場所（浄めた場所・住み直した廃村の跡は数えない）。柵から打って出られる所までは、そばに場所が
  //   あっても集落の守りの内として数える。
  //   数字の決まりで死んだ人は、その集落で死んだものとする（位置は測らない）。
  const d = ls ? dist(r.x, r.y, ls.x, ls.y) : 0;
  const home = !!ls && (numeric || d <= RAID_RANGE && (d <= Sortie.fenceR(g, ls, r.x, r.y) + Watch.FRONT.see
    || !g.world.sites.some((st) => dist(st.x, st.y, r.x, r.y) < st.r + SITE_NEAR && dist(st.x, st.y, ls.x, ls.y) > RING_R && sourceUp(g, st))));
  if (ls && home && g.night && foe) ls.lossDay = g.clock.day;
  // 死霊に奪われた人を数える（その集落は家々の間に篝火を足す。§36）。
  if (ls && home && cause.includes('死霊')) ls.wraithDead = (ls.wraithDead ?? 0) + 1;
  g.note(r, `${cause}。享年${Math.floor(r.age)}。`);
  const s = sOf(g, r);
  const where = s && s.id !== g.homeSid ? `${s.name}の` : r.trip ? '旅の' : '';
  const known = !s || s.id === g.homeSid || g.detailed.has(s.id) || dist(r.x, r.y, g.body.x, g.body.y) < 600;
  if (known) g.addLog(`${where}${r.name}（${personLabel(r.age, r.job, r.sex, r.role)}）が死んだ。${cause}。`, 'death', true);
  g.play('death', r.x, r.y);
  for (const id of [r.spouseId, ...r.children, ...r.parents]) {
    const o = g.resident(id);
    if (o && o.alive) g.note(o, `${r.name}を亡くした。`);
  }
  if (body && s) s.knightGoneDay = g.clock.day;
  // 主人公の一生は、ここで閉じる（§26 C）。
  if (Hero.isHero(g, r)) Hero.ended(g, r, cause);
  else if (import.meta.env?.DEV && g.onCapture) {
    // 飢えや老衰は遠くの集落でも同じ die を通る。止まっている住民の最後の座標を撮影場所にしない。
    const abstract = captureAbstract ?? (numeric || (!!s && !r.trip && (!g.detailed.has(s.id) || (r.role != null && !Holy.live(g, r)))));
    const at = abstract && s ? s : r;
    g.onCapture({ type: 'residentDeath', actor: r.id, kind: cause, x: at.x, y: at.y, sid: r.sid, abstract });
  }
  if (s) g.checkFall(s, captureAbstract ?? numeric);
}

// ---- 夕方・夜明け・季節 ----

export function onDusk(g: Game): void {
  g.crowShot.clear();
  for (const r of g.residents) {
    if (!r.alive || r.trip || r.job === 'watchman' || r.id === g.heroRid) continue;
    if (r.task && r.task.kind !== 'flee') r.task = null;
  }
}

export function onDawn(g: Game): void {
  for (const r of g.residents) {
    if (r.alive && r.task?.kind === 'flee') r.task = null;
    r.huntGaveUp = undefined; // 届かなかった獲物は、その日のうちだけ記録する（獲物も動き、川の様子も変わる）
  }
  g.pathWaits.clear(); // 経路を求めないまま、いなくなった人の記録を残さない
  g.homeHold.clear();
  for (const s of g.settlements) {
    // 聖都の住まいと役目は holy.ts で決める（§56）。
    if (s.fallen || s.holy) continue;
    assignHomes(g, s);
    marriages(g, s);
    births(g, s);
    assignJobs(g, s, true);
  }
  regrowHerbs(g);
}

export function assignHomes(g: Game, s: Settlement): void {
  if (s.holy) return; // 聖都の住まいは holy.ts で決める（§56）
  const houses = g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1);
  const cap = new Map<number, number>();
  for (const h of houses) cap.set(h.id, BUILD_DEFS.house.capacity!);
  const living = g.rOf(s);
  // 家族ごとにまとめる。
  const done = new Set<number>();
  const families: Resident[][] = [];
  for (const r of living) {
    if (done.has(r.id)) continue;
    const fam = [r];
    done.add(r.id);
    const sp = g.resident(r.spouseId);
    if (sp && sp.alive && sp.sid === s.id && !sp.trip && !done.has(sp.id)) { fam.push(sp); done.add(sp.id); }
    for (const c of [...r.children, ...(sp?.children ?? [])]) {
      const ch = g.resident(c);
      if (ch && ch.alive && ch.sid === s.id && !ch.trip && ch.age < 15 && !done.has(ch.id)) { fam.push(ch); done.add(ch.id); }
    }
    families.push(fam);
  }
  families.sort((a, b) => b.length - a.length);
  for (const fam of families) {
    // 今の家に皆が入れるならそのまま。
    const cur = fam[0].homeId;
    let target: number | null = null;
    if (cur != null && (cap.get(cur) ?? 0) >= fam.length) target = cur;
    else for (const [id, c] of cap) if (c >= fam.length) { target = id; break; }
    if (target != null) {
      cap.set(target, cap.get(target)! - fam.length);
      for (const m of fam) m.homeId = target;
    } else {
      for (const m of fam) {
        let t: number | null = null;
        for (const [id, c] of cap) if (c > 0) { t = id; break; }
        if (t != null) cap.set(t, cap.get(t)! - 1);
        m.homeId = t;
      }
    }
  }
}

export function marriages(g: Game, s: Settlement): void {
  const single = (r: Resident) => r.spouseId == null && r.age >= 17 && r.age <= 36 && !isOld(r) && r.id !== g.heroRid && !r.vow;
  const men = g.rOf(s).filter((r) => r.sex === 'm' && single(r));
  const women = g.rOf(s).filter((r) => r.sex === 'f' && single(r));
  for (const m of g.rng.shuffle(men)) {
    const w = women.find((w) => Math.abs(w.age - m.age) < 14 && !w.parents.some((p) => p != null && m.parents.includes(p)));
    // 一年は二十日（§33）。一年あたりの結ばれやすさを前と同じに保つため、一夜ごとの確率は小さい。
    if (!w || !g.rng.chance(0.05)) continue;
    // 墓守は皆に少し避けられる（§26 G）。
    if ((m.job === 'gravekeeper' || w.job === 'gravekeeper') && g.rng.chance(0.5)) continue;
    m.spouseId = w.id;
    w.spouseId = m.id;
    g.note(m, `${w.name}と結ばれた。`);
    g.note(w, `${m.name}と結ばれた。`);
    g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}${m.name}と${w.name}が、聖堂で夫婦の誓いを立てた。`, 'good', true);
    return;
  }
}

export function births(g: Game, s: Settlement): void {
  const living = g.rOf(s);
  const cap = g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1 && !b.broken).length * BUILD_DEFS.house.capacity!;
  if (cap <= living.length) return;
  if (s.stock.food < living.length * 2) return;
  for (const f of living) {
    if (f.sex !== 'f' || f.age < 17 || f.age > 36 || isOld(f)) continue;
    const m = g.resident(f.spouseId);
    if (!m || !m.alive) continue;
    if (f.children.some((c) => { const ch = g.resident(c); return ch && ch.age < 2; })) continue;
    // 一年は二十日（§33）。一夜ごとの確率は、一年あたりで前と釣り合うように小さくする。
    if (!g.rng.chance(0.05)) continue;
    const sex = g.rng.chance(0.5) ? 'm' : 'f';
    const home = g.building(f.homeId);
    const baby = g.makeResident(s.id, sex, 0, 'none', 'born', home ? home.doorX : f.x, home ? home.doorY : f.y);
    baby.parents = [m.id, f.id];
    Kin.inherit(m, f, baby);
    baby.homeId = f.homeId;
    f.children.push(baby.id);
    m.children.push(baby.id);
    g.note(baby, `${m.name}と${f.name}の子として生まれた。`);
    g.note(f, `子の${baby.name}が生まれた。`);
    g.note(m, `子の${baby.name}が生まれた。`);
    g.stats.births++;
    g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}${f.name}が${sex === 'm' ? '男' : '女'}の子を産んだ。名は${baby.name}。`, 'good', true);
    if (g.detailed.has(s.id)) g.play('birth');
    return;
  }
}

/**
 * 空いた役目を埋める。dawn（夜明けの割り振り。Residents.onDawn から一日に一度）の時だけ、欠けた見張りを一人ずつ埋める
 * （人が来た・鍛冶場ができた・年が明けた時に呼ばれても、昼のうちに採集人を持ち場へ回したり、一度の夜明けに二人回したりしない）。
 */
export function assignJobs(g: Game, s: Settlement, dawn = false): void {
  if (s.holy) return; // 聖都の役目は holy.ts で決める（§56）
  // 主人公は自分で務めを選ぶので、足りているかを数える時に入れない（主人公が農夫でも、集落の畑を見る者はいない）。
  const adults = g.rOf(s).filter((r) => r.age >= 15 && r.id !== g.heroRid);
  const count = (j: Job) => adults.filter((r) => r.job === j).length;
  const n = adults.length + (g.rOf(s).some((r) => r.id === g.heroRid && r.age >= 15) ? 1 : 0); // 集落の大きさには主人公も入れる
  const want = (): Job => {
    if (count('priest') < 1) return 'priest';
    if (count('carpenter') < 1) return 'carpenter';
    // 集落の得意な仕事（設計書 §17）。
    const sp = KIND_JOB[s.kind];
    if (sp === 'priest' && n >= 6 && count('priest') < 2) return 'priest';
    if (sp === 'hunter' && n >= 3 && count('hunter') < Math.max(1, Math.floor(n / 4))) return 'hunter';
    if (sp === 'farmer' && n >= 4 && count('farmer') < Math.ceil(n / 3)) return 'farmer';
    if (sp === 'gatherer' && n >= 4 && count('gatherer') < Math.ceil(n / 4)) return 'gatherer';
    if (count('farmer') < farmWant(g, s)) return 'farmer';
    if (adults.filter((r) => r.job === 'watchman' && onPost(r)).length < watchWant(n)) return 'watchman';
    if (n >= 6 && count('hunter') < 1) return 'hunter';
    if (n >= 9 && count('carpenter') < 2) return 'carpenter';
    if (smithyUp && count('blacksmith') < 1) return 'blacksmith';
    // 第6段階の職業（§26 G）。
    const sp6 = Jobs.wantSpecial(g, s, n, count);
    if (sp6) return sp6;
    return 'gatherer';
  };
  const smithyUp = !!smithy(g, s);
  for (const r of adults) {
    if (r.job === 'none') {
      const j = want();
      setJob(g, s, r, j);
    }
  }
  // 欠けた大事な役目は、採集人か狩人から回す（鍛冶屋は鍛冶場ができてから）。
  // 大工を先に埋める（一人しか回せない時、大工がいないと畑が一面も作れずに飢える）。
  for (const j of (smithyUp ? ['carpenter', 'priest', 'blacksmith'] : ['carpenter', 'priest']) as Job[]) {
    if (count(j) === 0) {
      // その務めの技が一番高い人を回す（§26 E：住民も技の高い仕事を選ぶ）。
      const want = JOB_SKILL[j]!;
      const pool = adults.filter((r) => r.job === 'gatherer' || r.job === 'hunter').sort((a, b) => skillOf(b, want) - skillOf(a, want) || (a.job === 'gatherer' ? -1 : 1));
      // 採集人も狩人もいなければ（開拓者は元の集落の務めのまま来るので、鍛冶屋や見張りだけで開いた村もある）、ほかの務めから回す。
      //   大工がいないと畑が一面も作れずに飢え、司祭がいないと弔えない。手放して困らない順：鍛冶場のない鍛冶屋・見張り・二人目からの農夫。
      const spare = pool.length ? [] : [
        ...adults.filter((r) => r.job === 'blacksmith' && !smithyUp),
        ...adults.filter((r) => r.job === 'watchman'),
        ...adults.filter((r) => r.job === 'farmer').slice(1),
      ];
      const c = pool[0] ?? spare[0];
      if (c) setJob(g, s, c, j);
    }
  }
  // 実る畑（出来上がって、穢れた地面の上でない）があるのに農夫がいなければ、感染していない・柵の外に出されていない採集人を一人農夫に回す。農夫が開拓や
  //   移り住みで出ていった後に誰も畑に戻らないと、実った畑を刈る者がいないまま蓄えが尽きて飢える。狩人一人では集落を養えない。
  //   狩人は回さない（狩りが止まる）。
  //   感染した・柵の外へ出された農夫は畑に出ないので、いないものとして数える。
  const farming = adults.some((r) => r.job === 'farmer' && r.infectedDay == null && r.exiled == null);
  if (!farming && g.bOf(s).some((b) => b.type === 'farm' && b.progress >= 1 && !b.broken && !g.world.blightSpot(b.x, b.y))) {
    const c = adults.filter((r) => r.job === 'gatherer' && r.infectedDay == null && r.exiled == null).sort((a, b) => skillOf(b, 'farm') - skillOf(a, 'farm'))[0];
    if (c) setJob(g, s, c, 'farmer');
  }
  // 見張りが目安（watchWant。新しい大人に割り振る時と同じ）より欠けていれば、夜明けに、持ち場に立てる採集人を一人見張りに回す（戦う
  //   技の高い人から）。見張りが夜の戦いや主に挑んで倒れた後に誰も持ち場に立たないと、柵が夜ごとに破られ、家が崩されて籠もった家族ごと
  //   殺される。数えるのは長く持ち場を離れていない見張り（感染した・柵の外へ出された・隠れた見張りは、治るまで・戻るまで立たない。
  //   眠っている・倒れているのは、すぐ戻るので数える。数えないと、夜明けごとに回してしまう）。回すのは、今すぐ持ち場に立てる採集人。
  //   採集人は一人は残す（木と石が止まると柵を直せない）。見張りを採集人に戻すことはしない（治って戻った見張りの分、目安より一人多く
  //   なるだけ。戻すと、小さな集落や人の減った集落が要る見張りまで失う）。
  //   回せる採集人がいなければ、畑の数より多い農夫、狩人の順に一人回す（開拓や移り住みで採集人が出ていった後も、見張りのいない夜を
  //   作らない。夜に持ち場が空くと、畑や狩りより先に人と家を失う）。司祭・大工・鍛冶屋は回さない（欠けると上で採集人か狩人から埋め
  //   直すので、回した翌朝に別の人を引き戻すだけになり、その間は弔い・柵の直し・頼まれた武具が止まる）。
  if (dawn && adults.filter((r) => r.job === 'watchman' && onPost(r)).length < watchWant(n)) {
    const ready = (r: Resident) => onPost(r) && r.beast == null && r.slumberT == null && !r.down && r.hp >= 50;
    const byFight = (a: Resident, b: Resident) => skillOf(b, 'fight') - skillOf(a, 'fight');
    const of = (j: Job) => adults.filter((r) => r.job === j && ready(r)).sort(byFight);
    const gatherers = of('gatherer');
    const farmers = of('farmer');
    const spareFarmers = farmers.length > farmWant(g, s) ? farmers : [];
    const c = gatherers.length >= 2 ? gatherers[0] : spareFarmers[0] ?? of('hunter')[0];
    if (c) setJob(g, s, c, 'watchman');
  }
  // 見張りを埋めた後で、蓄えが細っていて、畑に対して農夫が足りなければ、夜明けに採集人を一人農夫に回す（一人は残す。木と石が止まると柵を直せない）。
  //   畑を広げても刈る手が足りないと、取れ高の低い土地の村は飢えたままになる。見張りより後にするのは、夜に持ち場が空くと畑より先に人と家を失うため。
  //   数えるのは実る畑（出来上がって、穢れた地面の上でない）だけ。建てかけや穢れた畑のために採集人を減らさない。
  const growing = () => g.bOf(s).filter((b) => b.type === 'farm' && b.progress >= 1 && !b.broken && !g.world.blightSpot(b.x, b.y)).length;
  if (dawn && farming && s.stock.food < n * 3 && count('farmer') < Math.ceil(growing() * 0.75)) {
    const gs = adults.filter((r) => r.job === 'gatherer' && r.infectedDay == null && r.exiled == null).sort((a, b) => skillOf(b, 'farm') - skillOf(a, 'farm'));
    if (gs.length >= 2) setJob(g, s, gs[0], 'farmer');
  }
}

/** 畑を見る農夫の目安（建てかけも含めた畑の数で決まる。新しい大人に割り振る時と同じ）。 */
function farmWant(g: Game, s: Settlement): number {
  return Math.max(1, Math.ceil(g.bOf(s).filter((b) => b.type === 'farm').length * 0.75));
}

/** 長く持ち場を離れていない（感染していない・柵の外へ出されていない・隠れていない）か。見張りの数を数える時に使う。 */
export function onPost(r: Resident): boolean {
  return r.infectedDay == null && r.exiled == null && !r.hidden;
}

/** 大人 n 人（主人公も入れる）の集落に置く見張りの目安。 */
export function watchWant(n: number): number {
  return n >= GUARD_FROM ? Math.floor(n / 4) : 0;
}

function setJob(g: Game, s: Settlement, r: Resident, j: Job): void {
  if (r.job === j) return;
  if (j === 'priest') tally(s, 'priests');
  r.job = j;
  r.look = { ...r.look, job: j };
  r.task = null;
  g.note(r, `${JOB_NAMES[j]}の務めを負った。`);
}

export function ageUp(g: Game): void {
  for (const r of g.residents) {
    // 騎士も年を取る（§29）。
    if (!r.alive) continue;
    r.age += 1;
    Events.agedFirsts(g, r);
    if (Math.floor(r.age) === 15) {
      g.note(r, '大人になった。');
      if (r.sid === g.homeSid) g.addLog(`${r.name}が大人になった。`, 'good', true);
      r.look = { ...r.look, age: 'adult' };
    }
  }
  Hero.refreshBody(g);
  for (const s of g.settlements) if (!s.fallen) assignJobs(g, s);
}

// ---- 老いと最期の季節（設計書 §33 の 15・18） ----
//   老いは衰えではなく、終わりの知らせ。体は最後まで衰えない（体力・スタミナ・手にする物・務めは変わらない）。
//   その人ごとの乱数で決まる年（38〜42 歳）と季節に、髪が一夜で白くなる。その季節が最期の季節になり、
//   季節のうちのどこかの日の夕暮れに息を引き取る。

/** その人の老いが来る年齢と季節（その人ごとの乱数。世界の成り行きを変えないよう、自分の乱数で決める）。 */
export function oldAgeOf(g: Game, r: Resident): { age: number; season: number } {
  const rng = new Rng((g.world.seed ^ Math.imul(r.id + 1, 0x2c9277b5)) >>> 0);
  // 一様にしない（§15）：二つの乱数の平均で、真ん中（40 歳）あたりが出やすい山なりにする。
  const age = Math.round((rng.int(OLD_AGE_MIN, OLD_AGE_MAX) + rng.int(OLD_AGE_MIN, OLD_AGE_MAX)) / 2), season = rng.int(0, 3);
  return { age: r.oldAge ?? age, season };
}

/** 老いが来ているか（髪が白い。最期の季節にいる）。 */
export function isOld(r: Resident): boolean {
  return r.greyDay != null;
}

/** 季節の変わり目（夜明け）：老いが来る人の髪が白くなり、最期の日が決まる。 */
export function seasonTurn(g: Game): void {
  const day = g.clock.day;
  const season = seasonOf(g.cal, day);
  const len = seasonDays(g.cal, day);
  for (const r of g.residents) {
    if (!r.alive || r.greyDay != null) continue;
    const o = oldAgeOf(g, r);
    const age = Math.floor(r.age);
    if (age < o.age || (age === o.age && season < o.season)) continue;
    r.greyDay = day;
    // 最期の日は、この季節の二日目から最後の日のどれか（その朝に分かる）。
    const rng = new Rng((g.world.seed ^ Math.imul(r.id + 7, 0x165667b1)) + day);
    r.endDay = day + rng.int(1, Math.max(1, len - 1));
    r.look = { ...r.look, grey: true };
    g.note(r, 'ある朝、目を覚ますと髪が白くなっていた。');
    if (r.id === g.heroRid) {
      g.banner = { text: '老い', sub: `${r.name}の髪は、一夜にして白くなっていた。この季節が、最期の季節になるだろう。`, t: 0 };
      g.addLog(`${r.name}の髪が、一夜にして白くなった。この季節が、最期の季節になるだろう。`, 'info', true);
    } else if (r.sid === g.homeSid) {
      g.addLog(`${r.name}の髪が、一夜にして白くなった。`, 'info');
    }
  }
}

/** 夜明け：最期の日を迎えた人。主人公はその日の夕暮れに自分の足で息を引き取る（§26）。住民はその日のうちに。 */
export function lastDays(g: Game): void {
  const day = g.clock.day;
  for (const r of g.residents) {
    if (!r.alive || r.endDay == null || r.endDay > day) continue;
    if (r.id === g.heroRid) Hero.lastDay(g);
    else die(g, r, '老衰');
  }
}

/** 幹は誰もすり抜けないので、人や獣・騎士・屍者の立っている所には生やさない（設計書 §31）。 */
export function regrowOccupied(g: Game, x: number, y: number, r: number): boolean {
  const near = (px: number, py: number) => Math.abs(px - x) < r + 8 && Math.abs(py - y) < r + 8;
  // 主人公の体は、倒れた後も（振り返りと生と生の間に時を流す間）倒れた所に残るが、もう立ってはいない（whereabouts.ts は数えない）。
  for (const o of g.residents) {
    const at = o.alive ? outdoorsOf(g, o) : null;
    if (at && near(at.x, at.y)) return true;
  }
  for (const a of g.animals) if (near(a.x, a.y)) return true;
  // 屍者も（幹の中に描かれる）。宙を行く屍者（亡霊・鴉）は幹に当たらない。
  for (const u of g.undead) if (u.deadT <= 0 && u.burnT <= 0 && u.kind !== 'wraith' && u.kind !== 'crow' && near(u.x, u.y)) return true;
  return false;
}

/** 夜明けに木が育つ間だけ、建物と生きている集落の柵の輪（広げている輪も）に覆われた所を調べる。 */
export function regrowCover(g: Game): (x: number, y: number, r: number) => boolean {
  // 建てかけ・畑・壊れた物も含め、建物の中心を東西の位置で分ける。対角線の半分は長辺以下。
  const width = 128;
  const columns: Building[][] = [];
  let longest = 0;
  for (const b of g.buildings) {
    (columns[Math.floor(b.x / width)] ??= []).push(b);
    longest = Math.max(longest, b.w, b.d);
  }
  const rings = g.settlements.filter((s) => !s.fallen).map((s) => ({
    s, reach: Math.max(reachR(s), s.ringGrow == null ? 0 : reachR(s, s.ringGrow)) + 24,
  }));
  return (x, y, r) => {
    const col = Math.floor(x / width), range = Math.ceil((longest + r) / width);
    for (let i = col - range; i <= col + range; i++) {
      const buildings = columns[i];
      if (!buildings) continue;
      for (const b of buildings) {
        const reach = Math.max(b.w, b.d) + r;
        if (Math.abs(b.x - x) >= reach || Math.abs(b.y - y) >= reach) continue;
        const m = Math.hypot(b.w, b.d) / 2 + r;
        if (Math.abs(b.x - x) < m && Math.abs(b.y - y) < m && dist(b.x, b.y, x, y) < m) return true;
      }
    }
    for (const { s, reach } of rings) {
      if (Math.abs(s.x - x) >= reach) continue;
      if (insideRim(s, x, y, 24) || (s.ringGrow != null && insideRim(s, x, y, 24, s.ringGrow))) return true;
    }
    return false;
  };
}

function regrowHerbs(g: Game): void {
  // 薬草は生え直す。木は切り株から若木が生えて育つ（growth.ts）。
  for (const i of g.world.herbIndices()) {
    const p = g.world.props[i];
    if (p.amount <= 0 && g.rng.chance(0.12)) p.amount = 2;
  }
}

void angleDiff;

/** 復元した住民に移動中の経路やタスクを中断するまでの残り時間を引き継ぐ。 */
export function copyResidentMemory(g: Game, copy: import('../core/deep-clone').CopyMemory): void {
  for (const r of g.residents) {
    copy(r, gaveUp, walkMem, nightCall, tending, noRunUntil, shotWalk, shotGaveUp, shotPrev, dayRefuge,
      crowWait, crowBlocked, healGaveUp, held, patching, patchSkip);
    if (r.task) copy(r.task, chaseT);
    const prev = shotPrev.get(r);
    if (prev) copy(prev.task, chaseT);
  }
  for (const n of g.npcs) copy(n, held);
  copy(g.body, held);
  // 片付けを再試行するまでのクールダウンは残骸単位で管理する。
  for (const b of g.buildings) if (clearGaveUp.has(b)) copy(b, clearGaveUp);
  copy(g.world, noSpot, noSpotVer);
}
