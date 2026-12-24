// 住民の夜の守り：夜番の割り当てと持ち場、高い所（見張り台・石壁の上）、警鐘。
// 夜番の動き（持ち場に立つ・戦う・継ぎはぎ）は residents.ts。どれも住民一人ずつ動かしている集落の中だけで、
// 数字で進める集落の夜襲（life.ts）は変えない。割り当て・警鐘は保存しない（読み込み直したら、その場で選び直す）。
import type { Game } from './game';
import { activeOffhand } from './equipment';
import type { Building, Resident, Settlement, Undead } from './types';
import { dist as dist_, angleDiff } from '../core/math';
import { Rng } from '../core/rng';
import { groupBuildings as groupBuildings_, isStanding as isStanding_, isWall, isGate, nameOf } from './buildings';
import { shutInner } from './gate';
import { iceBreach, ringComplete } from './village';
import { innerWall as innerWall_, ringSegs, ringTier, wallLv, onRing as onRing_, rimPoint, rimR, reachR, rimAt as rimAt_, insideRim as insideRim_ } from './ring';
/** 屍者ごとに毎フレーム呼ぶのでローカル変数にコピーする（AGENTS.md）。 */
const rimAt = rimAt_, insideRim = insideRim_, innerWall = innerWall_;
import { hallOf } from './settlement';
import { mayStandNear as mayStandNear_, openCell as openCell_, cellCenter as cellCenter_ } from '../world/nav';
import { BUILDING_SCALE, WATCH_RETREAT, RAID_RANGE, CELL as CELL_, GRID_W as GRID_W_ } from './constants';
import { N_FREE as N_FREE_ } from '../world/world';
import { hits as hits_, W_FOOT as W_FOOT_, residentLevel as residentLevel_, bodyLevel as bodyLevel_, H_PERCH as H_PERCH_, TOP_AT as TOP_AT_, onTop } from './height';
import * as Npc from './npc';
import { outdoorsOf as outdoorsOf_ } from './whereabouts';
/** 人の居場所（whereabouts.ts）。住民の数だけ呼ぶので、ローカル変数にコピーする。 */
const outdoorsOf = outdoorsOf_;
// 描画側が読む、登り切った所に着いたか（height.ts）。
export { onTop };

// 屍車・墓虫が毎フレーム柵を叩くたびに呼ぶので、ローカル変数にコピーする（AGENTS.md）。
const isGate_ = isGate;
// 主人公の F の表示（登れる所を探す）が毎フレーム呼ぶ物も、ローカル変数にコピーする（AGENTS.md）。
const CELL = CELL_, GRID_W = GRID_W_, N_FREE = N_FREE_, BUILDING_SCALE_ = BUILDING_SCALE;
const groupBuildings = groupBuildings_;
const mayStandNear = mayStandNear_, dist = dist_, isStanding = isStanding_, onRing = onRing_, openCell = openCell_, cellCenter = cellCenter_;
const hits = hits_, W_FOOT = W_FOOT_, residentLevel = residentLevel_, bodyLevel = bodyLevel_, H_PERCH = H_PERCH_;

/** 持ち場の数（見張りを含む）。輪の段ごと。 */
export const POSTS = [2, 3, 4];
/** 柵の内に敵がいなくなってから、警鐘を止めるまでの秒数。 */
export const ALARM_QUIET = 10;
/** 警鐘の時、聖堂へ移る子ども・老人の家の広さ（破れ目から）。 */
export const ALARM_SHELTER_R = 140;
/** 鐘のない祈りの場の村で、破られた家の叫び声で大人が起きる遠さ。 */
const SHOUT_R = 160;
/** 柵のない村で、聖堂の戸口から守り手が集まる所までの距離（戸口の前の道に立つ）。 */
export const DOOR_GUARD = 18;
/** 夜番が持ち場から戦いに出る広さ（見張りと同じ）。 */
export const POST_R = 95;

/** 集落に、立ち上がった柵・石壁があるか（夜番を立てる柵があるか）。 */
export function fenced(g: Game, s: Settlement): boolean {
  return g.bOf(s).some((b) => isWall(b.type) && !b.winter && b.progress >= 1);
}

/** 夜番に立てる人（15〜59 歳・感染していない・体力が半分以上・主人公でない。見張り・騎士・司祭・鐘つきは立たない）。 */
export function canWatch(g: Game, r: Resident): boolean {
  if (!r.alive || r.trip || r.id === g.heroRid || r.age < 15) return false; // 白髪の人も立つ（老いても体は衰えず、務めを退かない）
  if (r.job === 'watchman' || r.job === 'knight' || r.job === 'priest' || r.job === 'bellringer') return false;
  if (r.infectedDay != null || r.exiled != null || r.hidden || r.beast != null || r.slumberT != null) return false;
  return r.hp >= 50;
}

/** その夜（日暮れからの夜は、その日の日付で数える）の夜番を選ぶ。まだ選んでいなければ選ぶ。 */
export function dutyOf(g: Game, s: Settlement): number[] {
  const day = g.clock.day;
  const cur = g.watchDuty.get(s.id);
  if (cur && cur.day === day) return cur.rids;
  const rids: number[] = [];
  if (fenced(g, s) && !s.fallen) {
    const watchmen = g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15).length;
    const need = Math.max(0, POSTS[ringTier(s)] - watchmen);
    const served = g.watchServed;
    const cand = g.rOf(s).filter((r) => canWatch(g, r) && served.get(r.id)?.last !== day - 1)
      .sort((a, b) => (served.get(a.id)?.n ?? 0) - (served.get(b.id)?.n ?? 0) || a.id - b.id);
    for (const r of cand.slice(0, need)) {
      rids.push(r.id);
      const m = served.get(r.id);
      served.set(r.id, { n: (m?.n ?? 0) + 1, last: day });
    }
  }
  g.watchDuty.set(s.id, { day, rids });
  return rids;
}

/**
 * 今夜の夜番か、警鐘で起きて駆けつけている大人か（住民一人ずつ動かしている集落だけ。夜と夕暮れにだけ呼ぶ：
 * まだ選んでいなければ、その夜の夜番を選ぶ）。
 */
export function onWatch(g: Game, r: Resident, assignedOnly?: boolean): boolean {
  if (r.sid < 0 || !g.detailed.has(r.sid)) return false;
  const s = g.settlement(r.sid);
  if (!s) return false;
  // 起きた大人は、噛まれて感染しても深手でも、退くまで（nightWatch が聖堂へ向かわせるまで）は駆けつけた者として扱う。
  if (g.watchRoused.get(s.id)?.has(r.id)) return true;
  // 画面に写った村だけ、ゲームの進みより先に夜番が決まらないようにする。
  if (assignedOnly && import.meta.env?.DEV) {
    const duty = g.watchDuty.get(s.id);
    return duty?.day === g.clock.day && duty.rids.includes(r.id);
  }
  return dutyOf(g, s).includes(r.id);
}

/** 警鐘で起きた大人を戻す（一撃受けて退く時）。その夜は、もう起こさない。 */
export function unrouse(g: Game, r: Resident): void {
  g.watchRoused.get(r.sid)?.delete(r.id);
  g.watchSpent.add(r.id);
}

/** 昨夜の夜番か（朝は眠る）。 */
export function watchedLastNight(g: Game, r: Resident): boolean {
  return g.watchServed.get(r.id)?.last === g.clock.day - 1;
}

/** 集落が蓄える矢の上限と、狩人が矢作りを狩りより先にする数。 */
export const ARROW_CAP = 60, ARROW_LOW = 20;
/** 木材 1 から作る矢の数と、その手間（秒）。 */
export const ARROWS_PER_WOOD = 10, FLETCH_TIME = 8;
/** 遠くの（数字で進める）集落で、狩人一人が一日に作る矢。 */
const FLETCH_PER_DAY = 20;

/** 矢が尽きた後、真下へ石を落として届く広さ（立つ所から。柵・壁の足元に取りついた敵）。 */
export const DROP_REACH = 40;

/** 上で打つ手があるか（矢か、落とす石が残っているか）。 */
export function armed(s: Settlement): boolean {
  return (s.arrows ?? 0) >= 1 || s.stock.stone >= 1;
}

/** 集落に、射手の上がる所（今の輪に接した見張り台・石段）があるか。 */
export function hasPerch(g: Game, s: Settlement): boolean {
  return g.bOf(s).some((b) => isStanding(b) && ((b.type === 'watchtower' && onRing(s, b)) || guardStair(s, b) || (b.type === 'fencestep' && fenceUp(g, b))));
}

/** 踏み台の上り口（集落の内側の、踏み段の前の地面）。 */
export function stepFoot(g: Game, b: Building): { x: number; y: number } {
  // 戸口（モデルの +y の側の縁の外。柵と同じ向きで置くので、集落の内側）。
  return standAt(g, b.doorX, b.doorY);
}

/** (x, y) が踏み台の上り口か（矢も石もなくても、手の武器で戦えるので上がる）。 */
export function stepAt(g: Game, s: Settlement, at: { x: number; y: number }): boolean {
  return perchAt(g, s, at.x, at.y)?.fence != null;
}

/** 立っている踏み台（夜番・主人公が上がる所）。前の柵が破れた・塞がれた台は、上がっても使えない（perchStanding）ので数えない。 */
function steps(g: Game, s: Settlement): Building[] {
  return groupBuildings(g.bOf(s)).steps.filter((b) => isStanding(b) && fenceUp(g, b));
}

/** 踏み台の前の柵が立っていて、塞がれていないか。 */
function fenceUp(g: Game, b: Building): boolean {
  if (b.fence == null) return true;
  const f = g.building(b.fence);
  return !!f && isStanding(f) && !f.plug;
}

/**
 * 踏み台の上の者が、柵越しに手の武器で突ける敵か（攻撃は柵を越えないという決まりの、ただ一つの例外）：
 * 前の柵が立っていて、敵がその柵の外側に取りついている（立つ所から STEP_STRIKE の内）。
 */
export function overFence(g: Game, p: Perch, u: { x: number; y: number }): boolean {
  if (p.fence == null || Math.abs(u.x - p.x) > STEP_STRIKE || Math.abs(u.y - p.y) > STEP_STRIKE || dist(u.x, u.y, p.x, p.y) > STEP_STRIKE) return false;
  const f = g.building(p.fence);
  return !!f && isStanding(f) && !f.plug && beyondFence(g, f, u);
}

/** 敵が柵 f の線より外（集落の真ん中から遠い側）にいるか。踏み台の上から射る・突くのは、柵の外の敵だけ。 */
export function beyondFence(g: Game, f: Building, u: { x: number; y: number }): boolean {
  const s = g.settlement(f.sid);
  return !!s && Math.hypot(u.x - s.x, u.y - s.y) > Math.hypot(f.x - s.x, f.y - s.y);
}

/** 狩人が矢を作るべきか（上がる所があり、木材があり、矢が上限より少ない）。urgent なら狩りより先に。 */
export function wantsArrows(g: Game, s: Settlement, urgent: boolean): boolean {
  return s.stock.wood >= 1 && (s.arrows ?? 0) < (urgent ? ARROW_LOW : ARROW_CAP) && hasPerch(g, s);
}

/** 見張り台の上から射て届く広さ（台の上の立つ所から）。柵の前の地面（打って出た仲間の帰り道）を覆う長さ。 */
export const TOWER_REACH = 200;
/** 石壁の上から射て届く広さ（壁の上の立つ所から）。 */
export const WALL_REACH = 150;
/**
 * 当たりやすさを測る遠さ（見張り台・石壁）。届く遠さを延ばしても、同じ遠さの当たりやすさは変えない（延ばす前の届く遠さ。
 * これより遠い矢は、いちばん外れやすい）。
 */
export const TOWER_AIM = 130, WALL_AIM = 100;
/**
 * 住民の射手が矢を放つ敵：hold は柵から外へこの内まで来た敵（それより遠い敵は引きつけて待ち、矢を残す）、
 * cover は柵の外の仲間（主人公・打って出た者・倒れた者）にこの内まで迫った敵（遠くても先に射る）。
 */
export const VOLLEY = { hold: 70, cover: 60 } as const;
/** 梯子・石段を登り切る（降り切る）までの秒数。 */
export const LADDER_TIME = 1.6;
export const STAIR_TIME = 1.2;
/** 見張り台の床・石壁の通路の高さ（モデルのマス）。src/art/models.ts の WATCHTOWER_DECK と stonewall の通路に合わせる（ゲームの側は描画の側を import しないので、コピーを持つ）。 */
const TOWER_Z = 29, WALL_Z = 15;
/** 踏み台の床の高さ（モデルのマス。src/art/models.ts の FENCESTEP_DECK に合わせる）と、上り下りの秒。 */
const STEP_Z = 5;
export const STEP_TIME = 0.5;
/**
 * 踏み台の上から：柵越しに手の武器で突ける遠さ（立つ所から。前の柵に取りついた敵まで）と、弓で射て届く遠さ・当たりやすさを測る遠さ。
 * 低いので見通しが利かず、射るのは柵の前に寄った敵だけ（遠くを射るのは見張り台・石壁の役）。
 */
export const STEP_STRIKE = 34, STEP_REACH = 70, STEP_AIM = 55;

interface Pt { x: number; y: number; z: number }
/**
 * 高い所：登り口（地面）→ 登り切った所 → 立つ所（射る所）の三点と、届く広さ・登る秒数。
 * 立つ所の x・y・z が、射る所と描く所。
 */
export interface Perch {
  x: number; y: number; z: number; reach: number; /** 当たりやすさを測る遠さ */ aim: number; time: number; foot: Pt; top: Pt;
  /** 上っている建物（描く順に使う） */
  bid: number;
  /** 立つ者の体が胸壁に隠れる高さ（床から。描く時に使う） */
  cover: number;
  /** 梯子（見張り台）：登る者の体が梯子の前に来る、下の端と上の端。石段にはない（歩いて上がる）。 */
  ladder?: { lo: Pt; hi: Pt };
  /**
   * 石段の横から登る時：横から踏み上がる石段の上の点（そこからは石段に沿って上がる）と、その真横の石段の横の面の下（地面）、
   * 横の面に着く・上がり切る・石段に乗るまでの道のりの割合（長さと高さで割り振る）。
   */
  side?: { onto: Pt; edge: Pt; at: [number, number, number] };
  /** 踏み台：前の柵（建物 ID）。上から柵越しに、この柵に取りついた敵を手の武器で突ける。 */
  fence?: number;
}

/** 石段の付いた石壁か（輪の区画の一枚おき。門には付かない）。描く時にも使う。 */
export function hasStair(b: Building): boolean {
  // 急ごしらえで塞いだ石壁は、真ん中が崩れたままなので、石段から上がれない。
  return stairWall(b) && !b.plug;
}

/** 囲いの線に立つ物か（柵・石壁・門・町の壁の残り）。 */
function isLineWall(b: Building): boolean {
  return isWall(b.type) || b.type === 'wallstub';
}

/** 外の囲いに、敵の入れる所があるか（欠けた区画・塞いでいない破れ目・凍った水の側）。 */
export function lineOpen(g: Game, s: Settlement): boolean {
  return !ringComplete(g, s) || iceBreach(g, s) || g.bOf(s).some((b) => isLineWall(b) && b.broken && !b.plug && !innerWall(b, s));
}

/** 守り手が持ち場に使う石段か（囲い足した時に内に残した石壁の石段は、外の囲いに届かないので使わない）。 */
function guardStair(s: Settlement, b: Building): boolean {
  return hasStair(b) && !innerWall(b, s);
}

/** 石段の付く石壁か（塞いだ山で上がれなくても。描く時に崩れた石段を描くため）。 */
export function stairWall(b: Building): boolean {
  return b.type === 'stonewall' && b.ring != null && b.ring % 2 === 0;
}

/** 石段は壁の内へ STAIR_OFF 寄り、壁の真ん中（上の端）から STAIR_LEN だけ下る。 */
const STAIR_OFF = 4.5 * BUILDING_SCALE, STAIR_LEN = 17 * BUILDING_SCALE;
/** 石段の内の横の面（壁の線から。石段のモデルは幅 3 で、真ん中が STAIR_OFF）。 */
const STAIR_FACE = 6 * BUILDING_SCALE;
/** 石段の横の面をよじ登る遅さ（同じ長さを歩くのの何倍か）。 */
const SCRAMBLE = 2;
/** 石段の形（描く時と、登る道筋に使う）：壁の内側に沿って、区画の端から真ん中へ上る。 */
export function stairOf(b: Building): { foot: { x: number; y: number }; top: { x: number; y: number }; mid: { x: number; y: number } } {
  const S = BUILDING_SCALE_;
  const ax = Math.cos(b.rot), ay = Math.sin(b.rot);
  // モデルの +y の向き（輪の内側。柵・石壁は rot が「向き + 90°」で置かれる）。
  const nx = -Math.sin(b.rot), ny = Math.cos(b.rot);
  const off = STAIR_OFF, len = STAIR_LEN;
  return {
    foot: { x: b.x - ax * len + nx * off, y: b.y - ay * len + ny * off },
    top: { x: b.x + nx * off, y: b.y + ny * off },
    mid: { x: b.x - ax * 8 * S + nx * off, y: b.y - ay * 8 * S + ny * off },
  };
}

/**
 * 地面の点を、住民の立てるマスの真ん中に寄せる。建物・柵に縦横を囲まれた小さな隙間（石段の下に見張り台が建った所など）は、
 * 立てても歩いて入れないので、そばの入れるマスに寄せる（持ち場・登り口・寄る所をそこにすると、すぐそばで一晩じゅう足踏みする）。
 */
export function standAt(g: Game, x: number, y: number): { x: number; y: number } {
  const k = openCell(g.world, x, y);
  return k >= 0 ? cellCenter(k) : { x, y };
}

/** 見張り台の梯子の下（戸口）。 */
function towerSpot(g: Game, b: Building): { x: number; y: number } {
  return standAt(g, b.doorX, b.doorY);
}

/** 今の輪に接した、立っている見張り台（夜番が上がる所）。 */
function towers(g: Game, s: Settlement): Building[] {
  return groupBuildings(g.bOf(s)).towers.filter((b) => isStanding(b) && onRing(s, b));
}

/** (x, y) にいちばん近い石段の下（石壁の輪で、近くに石段があれば）。 */
function nearStair(g: Game, s: Settlement, x: number, y: number, max = 140): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = max;
  for (const b of g.bOf(s)) {
    if (!guardStair(s, b) || !isStanding(b)) continue;
    const f = stairOf(b).foot;
    const d = dist(f.x, f.y, x, y);
    if (d < bd) { bd = d; best = standAt(g, f.x, f.y); }
  }
  return best;
}

/** 輪の上の、向き a の持ち場（柵の内側）。石壁の輪なら、いちばん近い石段の下。 */
function ringPost(g: Game, s: Settlement, a: number): { x: number; y: number } {
  const { x, y } = rimPoint(s, a, 22);
  return nearStair(g, s, x, y) ?? standAt(g, x, y);
}

/** 門と門の間の持ち場（最初の門からの向き。半周を 1 とする）。 */
const RING_POSTS = [0.5, -0.5, 0.25, -0.25, 0.75, -0.75];

/**
 * 夜番の持ち場の順：見張り台の梯子の下 → 前の夜に破られた所 → 門と門の間を等分した所（門の内側は見張りの持ち場）。
 * i 番目の夜番の持ち場を返す。
 */
export function postOf(g: Game, s: Settlement, r: Resident): { x: number; y: number } {
  const i = Math.max(0, dutyOf(g, s).indexOf(r.id));
  // 持ち場の並びのうち、この夜番の一つだけを求める（毎フレーム、全部の持ち場を求め直さない）。
  const tw = towers(g, s);
  const br = g.watchBreach.get(s.id);
  const n = tw.length + (br ? 1 : 0) + RING_POSTS.length;
  let k = i % n;
  if (k < tw.length) return towerSpot(g, tw[k]);
  k -= tw.length;
  if (br) {
    if (k === 0) return ringPost(g, s, Math.atan2(br.y - s.y, br.x - s.x));
    k--;
  }
  return ringPost(g, s, (s.gates[0]?.angle ?? 0) + Math.PI * RING_POSTS[k]);
}

/** 石段のある壁の上の高い所（石段の下の端から登る）。 */
function stairPerch(g: Game, b: Building): Perch {
  const S = BUILDING_SCALE_, st = stairOf(b), f = standAt(g, st.foot.x, st.foot.y), z = WALL_Z * S;
  return { x: b.x, y: b.y, z, reach: WALL_REACH, aim: WALL_AIM, time: STAIR_TIME, foot: { x: f.x, y: f.y, z: 0 }, top: { x: st.top.x, y: st.top.y, z }, bid: b.id, cover: 3 * S - 1.5 };
}

/**
 * (x, y) に立つ者が、そこから高い所に上がれるか：今の輪に接した見張り台の梯子の下なら台の上、石段の下なら石壁の上。
 * 丸太の柵と門には上がる所がない（石壁に建て替える理由になる）。
 */
export function perchAt(g: Game, s: Settlement, x: number, y: number): Perch | null {
  const S = BUILDING_SCALE_, range = 8;
  const list = groupBuildings(g.bOf(s));
  for (const b of list.towers) {
    // 近くの立てるマスへ寄せても届かない登り口では、足元が囲まれていないか調べずに済む。
    if (!mayStandNear(g.world, b.doorX, b.doorY, x, y, range)) continue;
    if (!isStanding(b) || !onRing(s, b)) continue;
    const p = towerSpot(g, b);
    if (dist(p.x, p.y, x, y) >= range) continue;
    // 梯子は戸口の側の縁。立つ所は台の真ん中より少し柵寄り（胸壁越しに外を見る）。
    const ix = b.doorX - b.x, iy = b.doorY - b.y, l = Math.hypot(ix, iy) || 1;
    const z = TOWER_Z * S, ux = ix / l, uy = iy / l;
    // 梯子は台の縁から 6〜7 マス外（下ほど外へ傾く）。登る者の体は、その少し外に来る。
    const on = (d: number, zz: number): Pt => ({ x: b.x + ux * d, y: b.y + uy * d, z: zz });
    return {
      x: b.x - ux * 6, y: b.y - uy * 6, z, reach: TOWER_REACH, aim: TOWER_AIM, time: LADDER_TIME,
      foot: { x: p.x, y: p.y, z: 0 }, top: on(15, z), bid: b.id, cover: 4 * S - 1,
      ladder: { lo: on(7 * S + 2.5, 0), hi: on(6 * S + 3, z) },
    };
  }
  for (const b of list.walls) {
    if (!hasStair(b) || !isStanding(b)) continue;
    const st = stairOf(b);
    if (!mayStandNear(g.world, st.foot.x, st.foot.y, x, y, range)) continue;
    const f = standAt(g, st.foot.x, st.foot.y);
    if (dist(f.x, f.y, x, y) < range) return stairPerch(g, b);
  }
  // 踏み台：踏み段から上がり、柵の側に立つ（柵から胸より上が出る）。
  for (const b of list.steps) {
    if (!mayStandNear(g.world, b.doorX, b.doorY, x, y, range)) continue;
    if (!isStanding(b) || !fenceUp(g, b)) continue;
    const f = stepFoot(g, b);
    if (dist(f.x, f.y, x, y) >= range) continue;
    const z = STEP_Z * S, nx = -Math.sin(b.rot), ny = Math.cos(b.rot);
    return {
      x: b.x - nx * 2, y: b.y - ny * 2, z, reach: STEP_REACH, aim: STEP_AIM, time: STEP_TIME, foot: { x: f.x, y: f.y, z: 0 },
      top: { x: b.x + nx * (b.d / 2), y: b.y + ny * (b.d / 2), z }, bid: b.id, cover: 0, fence: b.fence,
    };
  }
  return null;
}

/** 登り切って、高い所に立っているか。立っていればその高い所。射る時・襲われる時に使う。 */
export function perchOf(g: Game, r: Resident): Perch | null {
  // 立っているかは height.ts の判定と同じ（登り切って、降り始めていない）。
  return residentLevel(g, r) === H_PERCH ? g.watchPerch.get(r.id)!.perch : null;
}

/** 高い所にいるか（登りかけ・降りかけも含む）。 */
export function aloft(g: Game, r: Resident): boolean {
  return g.watchPerch.has(r.id);
}

/**
 * 登り降りの道のり：h（0 地面 … 1 立つ所）ごとの点。
 * 梯子なら、登り口 → 梯子の下 → 梯子を縦に上がる → 台の縁を越える → 立つ所。石段は 登り口 → 登り切った所 → 立つ所。
 * 登り切った所に着くのは h = 0.85（描画側が胸壁で体を隠し始める所）。
 */
const LADDER_ON = 0.1, LADDER_OFF = 0.78, TOP_AT = TOP_AT_; // 登り切った所（TOP_AT）は height.ts で決める
function knots(p: Perch): [number, Pt][] {
  const end: Pt = { x: p.x, y: p.y, z: p.z };
  return p.ladder
    ? [[0, p.foot], [LADDER_ON, p.ladder.lo], [LADDER_OFF, p.ladder.hi], [TOP_AT, p.top], [1, end]]
    // 石段の横から：石段の横の面まで歩き、その所の石段の高さまで上がって、横へ石段の上に乗る（宙に浮かず、横の面を抜けない）。
    : p.side ? [[0, p.foot], [p.side.at[0], p.side.edge], [p.side.at[1], { ...p.side.edge, z: p.side.onto.z }], [p.side.at[2], p.side.onto], [TOP_AT, p.top], [1, end]]
    : [[0, p.foot], [TOP_AT, p.top], [1, end]];
}

/**
 * 高い所に上がっている者の記録（g.watchPerch。住民の ID ごと。主人公も、主人公である住民の ID の所に入る）。
 * 高さ（地上・途中・上）はここから height.ts が返す。保存しない。
 */
export interface Aloft { at: { x: number; y: number }; perch: Perch; h: number; up?: boolean; hero?: true }

/** 主人公の記録：住民と同じ記録に、上から射る弓の引き具合などを添える（sid は矢・石を使う集落）。 */
export type HeroAloft = Aloft & {
  hero: true; sid: number; draw: number; loose: number; aim?: number | null; tx?: number; ty?: number; stone?: boolean; ammo?: 'bow' | 'stone';
  /** 登り切った時の立つ所（上を歩いた後、降りる前にここまで歩いて戻る）と、戻っている途中か。 */
  home?: { x: number; y: number }; back?: boolean;
};

/** 主人公の高い所の記録（地面にいれば null）。 */
export function heroAloft(g: Game): HeroAloft | null {
  if (g.watchPerch.size === 0) return null;
  const e = g.watchPerch.get(g.heroRid);
  return e?.hero ? (e as HeroAloft) : null;
}

/** 主人公の高い所の記録を捨てる（体はそのまま）。 */
export function clearHero(g: Game): void {
  if (heroAloft(g)) g.watchPerch.delete(g.heroRid);
}

/** 道のりの h での点。 */
function poseAt(e: Aloft): Pt {
  const h = Math.max(0, Math.min(1, e.h)), ks = knots(e.perch);
  let i = 1;
  while (i < ks.length - 1 && h > ks[i][0]) i++;
  const [h0, a] = ks[i - 1], [h1, b] = ks[i], t = (h - h0) / (h1 - h0 || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** 登り降りの途中の姿（登り切って立っていれば null）。 */
function lookAt(e: Aloft): { ladder: number | null; face: number } | null {
  if (e.h >= 1) return null;
  const p = e.perch, h = Math.max(0, e.h);
  if (p.ladder && h >= LADDER_ON && h <= LADDER_OFF) {
    return { ladder: (h - LADDER_ON) / (LADDER_OFF - LADDER_ON), face: Math.atan2(p.top.y - p.ladder.lo.y, p.top.x - p.ladder.lo.x) };
  }
  const ks = knots(p);
  let i = 1;
  while (i < ks.length - 1 && h > ks[i][0]) i++;
  const a = ks[i - 1][1], up = e.up !== false;
  // 石段の横の面をよじ登る・降りる間は、登りも降りも石段の方を向く。
  const b = ks[i][1], sd = p.side;
  if (sd && h > sd.at[0] && h <= sd.at[1]) return { ladder: null, face: Math.atan2(sd.onto.y - sd.edge.y, sd.onto.x - sd.edge.x) };
  return { ladder: null, face: up ? Math.atan2(b.y - a.y, b.x - a.x) : Math.atan2(a.y - b.y, a.x - b.x) };
}

/** 打たれた体から血の出る所：描く所（x・y・z）、血の落ちる面の高さ（surface）、地面に跡の残る所（foot）。 */
export interface Bleed {
  x: number; y: number; z: number; surface: number; foot: { x: number; y: number };
  /** 上っている台・壁と、上の立つ高さ・体の高さ（地面にいれば無い）。 */
  perch?: { bid: number; z: number; body: number };
}

/** 台の上・石段なら血はその面に落ち、梯子にしがみついている間は面がないので梯子の下の地面に落ちる（跡も梯子の下に残す。体の下の地面は台に隠れる）。 */
function bleedAt(e: Aloft | null | undefined, x: number, y: number): Bleed {
  if (!e) return { x, y, z: 0, surface: 0, foot: { x, y } };
  const p = poseAt(e), lad = e.perch.ladder, perch = { bid: e.perch.bid, z: e.perch.z, body: p.z };
  if (lad && lookAt(e)?.ladder != null) return { x: p.x, y: p.y, z: p.z, surface: 0, foot: lad.lo, perch };
  // 石段の横の面まで歩き、石段の高さまで上がっている途中（足の下は石段でなく地面。面をよじ登る間の跡は、面の下だと石段に隠れるので登り口に残す）。
  if (e.perch.side && e.h < e.perch.side.at[1]) return { x: p.x, y: p.y, z: p.z, surface: 0, foot: e.perch.side.at[0] <= e.h ? e.perch.foot : { x: p.x, y: p.y }, perch };
  return { x: p.x, y: p.y, z: p.z, surface: p.z, foot: p, perch };
}

/** 主人公の血の出る所（登り降りの途中も）。 */
export function heroBleed(g: Game): Bleed {
  const e = heroAloft(g);
  return bleedAt(e && !g.body.dead && g.body.inside == null ? e : null, g.body.x, g.body.y);
}

/** 住民の血の出る所（登り降りの途中も）。 */
export function bleedOf(g: Game, r: Resident): Bleed {
  const e = g.watchPerch.get(r.id);
  return bleedAt(e && r.inside == null ? e : null, r.x, r.y);
}

/** 登り降りの途中を含めて、描く所（地面にいれば null）。 */
export function poseOf(g: Game, r: Resident): Pt | null {
  const e = g.watchPerch.get(r.id);
  return e && r.inside == null ? poseAt(e) : null;
}

/**
 * 登り降りの途中の姿（描く時に使う。登り切って立っている・地面にいれば null）。
 * ladder は梯子にしがみついている間の進み（0 下 … 1 上。手足を動かす拍子）、face は向く角度
 * （梯子では台の方、歩く間は進む方。降りる時は進む向きが逆になる）。
 */
export function climbLook(g: Game, r: Resident): { ladder: number | null; face: number } | null {
  const e = g.watchPerch.get(r.id);
  return e && r.inside == null ? lookAt(e) : null;
}

/**
 * 持ち場に着いた住民を、高い所へ登らせる（上がれる所なら）。毎フレーム呼ぶ。登り切っていれば true。
 * 登っている間は射られず、下から襲われる。
 */
export function climb(g: Game, s: Settlement, r: Resident, post: { x: number; y: number }, dt: number): boolean {
  let e = g.watchPerch.get(r.id);
  if (!e) {
    const p = perchAt(g, s, post.x, post.y);
    if (!p) return false;
    e = { at: post, perch: p, h: 0 };
    g.watchPerch.set(r.id, e);
  }
  // 台・壁が壊れた（崩れた）なら、登り口に落ちる。
  if (!perchStanding(g, e)) { dropResident(g, r); return false; }
  e.up = true;
  e.h = Math.min(1, e.h + dt / e.perch.time);
  placeAloft(r, e);
  return e.h >= 1;
}

/** 上っている台・壁が、まだ立っているか。 */
export function perchStanding(g: Game, e: Aloft): boolean {
  const b = g.building(e.perch.bid);
  if (!b || !isStanding(b)) return false;
  // 踏み台は、前の柵が破れたり塞がれたりしたら使えない（破れ目のそばの台が、届かない台にならないように）。
  if (e.perch.fence == null) return true;
  const f = g.building(e.perch.fence);
  return !!f && isStanding(f) && !f.plug;
}

/** 住民を高い所から降ろさずに外す（死んだ・台が崩れた）：体（亡骸）は登り口に置く。建物の上に残さない。 */
export function dropResident(g: Game, r: Resident): void {
  const e = g.watchPerch.get(r.id);
  if (!e) return;
  r.x = e.at.x; r.y = e.at.y;
  g.watchPerch.delete(r.id);
}

/** 主人公を高い所から降ろさずに外す（死んだ・台が崩れた）：体は登り口に置く。 */
export function dropHero(g: Game): void {
  const e = heroAloft(g);
  if (!e) return;
  g.body.x = e.at.x; g.body.y = e.at.y;
  clearHero(g);
  // 主人公である住民の場所も（亡骸はこちらの場所に残る）。
  const r = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  if (r) { r.x = e.at.x; r.y = e.at.y; }
}

/**
 * 高い所の記録に合わせて、体の場所を置く：登り切って立っていれば上の立つ所、登り降りの途中は登り口（下から襲われる）。
 * 立つ所は建物の上（歩けないマス）なので、保存の時は登り口へ戻す（game.ts の save）。
 */
export function placeAloft(o: { x: number; y: number }, e: Aloft, top: { x: number; y: number } = e.perch): void {
  const p = e.h >= 1 && e.up !== false ? top : e.at;
  o.x = p.x; o.y = p.y;
}

/** 高い所から降りる。降りている途中なら true（その場で動かない）。降り切れば地面の登り口に立つ。 */
export function descend(g: Game, r: Resident, dt: number): boolean {
  const e = g.watchPerch.get(r.id);
  if (!e) return false;
  e.up = false;
  e.h -= dt / e.perch.time;
  placeAloft(r, e);
  if (e.h > 0) return true;
  g.watchPerch.delete(r.id);
  return false;
}

/** 持ち場のそばに敵がいるか（死霊・鴉・吊られた屍は数えない）。 */
export function foeNear(g: Game, x: number, y: number): boolean {
  const R = POST_R + 60;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || u.kind === 'wraith' || u.kind === 'crow' || u.hang) continue;
    if (Math.abs(u.x - x) < R && Math.hypot(u.x - x, u.y - y) < R) return true;
  }
  return false;
}

/** 叫びが届く遠さと、聞こえてから駆けつけ続ける秒、同じ所の叫びとみなす遠さ、集落ごとに記録する叫びの数。 */
const CRY_R = 320, CRY_T = 10, CRY_SAME = 60, CRY_MAX = 4;

/**
 * 家の中で死霊に襲われた人が叫ぶ。警鐘は鳴らさず（死霊は柵の内の敵に数えない）、声の届く夜番・見張り・騎士だけが駆けつける。
 * 襲われ続ける間は、叫んだ所を新しくする。
 */
export function cry(g: Game, s: Settlement, x: number, y: number): void {
  if (!g.night || s.fallen || !g.detailed.has(s.id)) return;
  // 同じ夜にいくつもの家が襲われることがあるので、叫んだ所をいくつか記録する（同じ所なら新しくする）。
  const list = g.watchCry.get(s.id) ?? [];
  const same = list.find((c) => dist(c.x, c.y, x, y) < CRY_SAME);
  if (same) { same.x = x; same.y = y; same.t = CRY_T; }
  else { list.push({ x, y, t: CRY_T }); if (list.length > CRY_MAX) list.shift(); }
  g.watchCry.set(s.id, list);
}

/**
 * 駆けつける所：警鐘が鳴っていれば破れ目、鳴っていなくても (x, y) まで叫びが届けば、いちばん近い叫んだ所。
 * 叫びには、持ち場（post）のそばに敵がいない時だけ応える（柵の外から攻められている持ち場は離れない）。
 */
export function callOf(g: Game, s: Settlement, x: number, y: number, post: { x: number; y: number } = { x, y }): { x: number; y: number } | null {
  const a = alarmOf(g, s);
  if (a) return a;
  const list = g.watchCry.get(s.id);
  if (!list) return null;
  let best: { x: number; y: number } | null = null, bd = CRY_R;
  for (const c of list) {
    const d = Math.hypot(c.x - x, c.y - y); // 守り手ごとに毎フレーム呼ぶので、import した関数を使わない
    if (d < bd) { bd = d; best = { x: c.x, y: c.y }; }
  }
  // 叫びが届いた時だけ、持ち場のそばの敵を確かめる。
  return best && !foeNear(g, post.x, post.y) ? best : null;
}

/** 叩かれている柵の記録：柵の場所・建物・寄る所（柵の内側か、届く高い所の登り口）・残りの秒。 */
export interface Struck { x: number; y: number; bid: number; at: { x: number; y: number }; t: number; perch: boolean; recheck: number }
/** 叩かれなくなってから、寄るのをやめるまでの秒。集落ごとに記録する数。同じ柵とみなす遠さ。持ち場から寄りに行く遠さ。 */
const STRUCK_T = 6, STRUCK_MAX = 4, STRUCK_SAME = 40, STRUCK_R = 230;

/**
 * 柵が外から叩かれた（village.ts の damageBuilding から。破られる前。門は見張りがもとから内側に立つので数えない）。
 * 夜番と（持ち場の近くの）見張りがその内側へ寄り、届く高い所が近くにあれば登って射る（ユーザーと決めた「案A」）。
 * 柵越しには打てないので、破られた時にすぐ迎え撃つため。屍車・墓虫は毎フレーム叩くので、軽く済ませる。
 */
export function onStruck(g: Game, b: Building): void {
  if (isGate_(b.type)) return;
  const s = g.settlement(b.sid);
  if (!s || s.fallen || !g.detailed.has(s.id)) return;
  // 叩かれた夜を柵に記録する（一晩に一度。大工が踏み台を据える所を選ぶ）。
  if (!g.watchStruckTonight.has(b.id)) { g.watchStruckTonight.add(b.id); b.struckNights = (b.struckNights ?? 0) + 1; }
  const list = g.watchStruck.get(s.id) ?? [];
  let old: Struck | null = null;
  for (const c of list) {
    if (c.bid === b.id || Math.hypot(c.x - b.x, c.y - b.y) < STRUCK_SAME) {
      // 寄る所の高い所が壊されていたら、寄る所を決め直す（叩かれ続ける間も、一秒に一度まで）。
      if (c.perch && c.recheck <= 0) { c.recheck = 1; if (!perchAt(g, s, c.at.x, c.at.y)) Object.assign(c, struckSpot(g, s, b)); }
      // 記録している柵が壊れたり取り払われたりしていれば、いま叩かれた柵に移す（破れたら警鐘が引き継ぐ）。
      const cb = g.building(c.bid);
      if (!cb || cb.broken) { c.bid = b.id; c.x = b.x; c.y = b.y; }
      c.t = STRUCK_T;
      return;
    }
    if (!old || c.t < old.t) old = c;
  }
  // 記録しきれない時は、いちばん長く叩かれていない所と入れ替える（どれも叩かれたばかりなら、寄る所を求めずに済ませる）。
  const full = list.length >= STRUCK_MAX;
  if (full && !(old && old.t < STRUCK_T - 1)) return;
  const e = { x: b.x, y: b.y, bid: b.id, t: STRUCK_T, recheck: 1, ...struckSpot(g, s, b) };
  if (full) list[list.indexOf(old!)] = e; else list.push(e);
  g.watchStruck.set(s.id, list);
}

/** 叩かれている柵へ寄る所：射て届く高い所（見張り台・石段）が近ければその登り口、なければ柵の内側。 */
function struckSpot(g: Game, s: Settlement, b: Building): { at: { x: number; y: number }; perch: boolean } {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy) || 1;
  let inside = standAt(g, b.x - (ox / l) * 18, b.y - (oy / l) * 18);
  // 家が柵に寄って建ち、内側に立てる所が柵の外になる時は、輪の内の持ち場の形で立つ所を探す（門から出ないように）。
  if (Math.hypot(inside.x - s.x, inside.y - s.y) > rimAt(s, inside.x, inside.y) - 8) inside = ringPost(g, s, Math.atan2(oy, ox));
  let best: { x: number; y: number } | null = null, bd = PERCH_WALK;
  const feet = towers(g, s).map((t) => towerSpot(g, t));
  // 内に残した石壁まで迫られたら、その石壁の石段にも上がる。
  for (const o of g.bOf(s)) if ((guardStair(s, o) || (innerWall(b, s) && hasStair(o))) && isStanding(o)) { const st = stairOf(o); feet.push(standAt(g, st.foot.x, st.foot.y)); }
  // 叩かれている柵の踏み台は、どの高い所より先に（柵越しに突ける）。
  for (const o of steps(g, s)) if (o.fence === b.id) { const f = stepFoot(g, o); if (perchAt(g, s, f.x, f.y)?.fence === b.id) return { at: f, perch: true }; }
  for (const f of feet) {
    const d = dist(f.x, f.y, inside.x, inside.y);
    if (d >= bd) continue;
    const p = perchAt(g, s, f.x, f.y);
    if (p && dist(p.x, p.y, b.x, b.y) < p.aim * 0.8) { bd = d; best = f; } // 延ばす前の届く遠さで
  }
  return best ? { at: best, perch: true } : { at: inside, perch: false };
}
/** 叩かれている柵の内側から、高い所の登り口まで歩いてよい遠さ。 */
const PERCH_WALK = 120;

/**
 * 夜番・見張りが寄る、叩かれている柵：持ち場（base）からいちばん近い物（警鐘も叫びもない時だけ呼ぶ）。なければ null。
 * 見張りは門を空けないよう持ち場の近くの柵にだけ寄る。持ち場が柵の数より少ないので、夜番は輪のどこへでも寄る。
 */
export function struckOf(g: Game, s: Settlement, r: Resident, base: { x: number; y: number }, skip?: { x: number; y: number }[], close = false): Struck | null {
  const list = g.watchStruck.get(s.id);
  if (!list) return null;
  // close：持ち場のそばに敵がいる時は、持ち場の近くの柵にだけ寄る。
  let best: Struck | null = null, bd = r.job === 'watchman' || close ? STRUCK_R : Infinity;
  for (const c of list) {
    if (skip && skip.some((p) => Math.abs(p.x - c.at.x) < 20 && Math.abs(p.y - c.at.y) < 20)) continue;
    const d = Math.hypot(c.x - base.x, c.y - base.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** 話し手のそばとみなす遠さ（非常時の判定）。 */
const PERIL_NEAR = 150;

/**
 * 非常時か：集落で警鐘が鳴っている、敵が柵の内にいる、(x, y) のそばに敵がいる。
 * 非常時には、住民は普段のつぶやき・毎日の小さな出来事・手引きの一言を話さない。
 * 吊られた屍と高く舞う鴉は数えず、鴉は話し手のそばにいる時だけ数える（亡骸に群れているだけで集落じゅうを非常時にしない）。
 * 非常時でなければ false、そばの鴉だけなら 'crow'（叫びを鴉のことにする）、ほかは 'foe'。
 */
export function inPeril(g: Game, s: Settlement | undefined, x: number, y: number): false | 'crow' | 'foe' {
  if (s && g.watchAlarm.has(s.id)) return 'foe';
  let crow = false;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.hp <= 0 || !hits(W_FOOT, u)) continue; // 見えない（潜む）・手の届かない高さの敵は数えない（height.ts）
    const near = Math.hypot(u.x - x, u.y - y) < PERIL_NEAR;
    if (u.kind === 'crow') { if (near) crow = true; continue; }
    if (near || (s && insideRim(s, u.x, u.y))) return 'foe';
  }
  return crow ? 'crow' : false;
}

/** 警鐘が鳴っている集落なら、駆けつける所。 */
export function alarmOf(g: Game, s: Settlement): { x: number; y: number } | null {
  const a = g.watchAlarm.get(s.id);
  return a ? { x: a.x, y: a.y } : null;
}

/**
 * 警鐘を鳴らす：柵・門・家が破られた時、柵の内に敵が入った時。鐘つき（いなければ見張り）が鳴らす。
 * 夜番と騎士は破れ目へ駆けつけ、近くの家の子ども・老人は聖堂へ移る。鳴っている間は、駆けつける所を新しい破れ目に移す。
 */
export function raise(g: Game, s: Settlement, x: number, y: number, cause?: Building): void {
  if (!g.night || s.fallen || !g.detailed.has(s.id)) return;
  // 柵のない村は、破れ目へではなく聖堂の戸口の前へ集まって守り、ほかの者は皆で聖堂に籠もる。
  //   叫びは破れた所を言うので、破れた所（x, y）はそのまま使い、駆けつける所だけを戸口の前にする。
  const ch0 = fenced(g, s) ? undefined : hallOf(g, s);
  const rally = ch0 ? { x: ch0.doorX, y: ch0.doorY + DOOR_GUARD } : { x, y };
  // 外の囲いが破られているか、凍った水の側が空いていれば、内に残した門を閉ざす（囲いが無傷なら、夜番が行き来できるよう開けておく）。
  if ((cause && isLineWall(cause)) || lineOpen(g, s)) shutInner(g, s.id);
  const cur = g.watchAlarm.get(s.id);
  const a = { ...cur, x: rally.x, y: rally.y, quiet: 0 };
  g.watchAlarm.set(s.id, a);
  // 叫んだ破れ目を記録し、同じ所かを位置で見分ける：柵・門は近ければ同じ所（隣り合う柵が順に破れても続きとみなし、続きも記録する）、
  //   家・聖堂は建物そのもの。同じ種類（柵・門・家・聖堂）どうしで比べる。叫ばずに流した破れ目は記録しない（後でまた破られたら叫ぶ）。
  const told = a.told ?? [];
  const kind = cause ? kindOf(cause) : 'in';
  const known = !!cause && told.some((t) => t.kind === kind && (kind === 'wall' || kind === 'gate' ? Math.hypot(t.x - x, t.y - y) < SAME_R : t.bid === cause.id));
  const remember = () => { if (cause) a.told = [...(a.told ?? []), { x, y, kind, bid: cause.id }]; };
  if (known) remember();
  // 鳴っている間に、別の所が新しく破られたら、駆けつける所を移し（上で移した）、叫び直す（「南の柵もやられた！」）。
  //   叫んだすぐ後（少しの間）の破れ目と、同じ所の破れ目では叫ばない（駆けつける所だけ移る）。
  else if (!cur || (cause && (a.hush ?? 0) <= 0)) { if (shout(g, s, a, x, y, cause)) remember(); }
  if (cur) return;
  // 鐘は木の礼拝堂から。祈りの場の村には鐘がなく、破られた家の叫び声が届く近くの家の大人だけが起きる。
  const ch = hallOf(g, s);
  if (ch) g.play('bell_alarm', ch.x, ch.y, 0.9);
  const heard = (r: Resident) => { const at = (r.inside != null && g.building(r.inside)) || r; return !!ch || dist(at.x, at.y, x, y) <= SHOUT_R; };
  // 夜番に立てる大人は、家から起きて破れ目へ駆けつける（数字の夜襲が大人の数を守りに数えている分を、実際の動きにする）。
  const duty = dutyOf(g, s);
  //   起こすのは、退く体力を超えている人（聖堂に退いている人・深手の人・その夜に一撃受けて退いた人は起こさない）。
  g.watchRoused.set(s.id, new Map(g.rOf(s).filter((r) => canWatch(g, r) && !duty.includes(r.id) && !g.watchSpent.has(r.id) && r.hp >= WATCH_RETREAT && (r.inside == null || g.building(r.inside)?.type !== 'chapel') && heard(r)).map((r) => [r.id, false])));
  // 破れ目の近くの家にいる子どもを、聖堂へ移す（白髪の人は体が衰えないので移さない）。
  //   柵のない村では、起きて戸口を守る大人のほかは、どの家の人も聖堂へ移る（家では一軒ずつ崩されて、籠もった家族ごと殺される）。
  if (ch) {
    const roused = g.watchRoused.get(s.id);
    for (const b of g.bOf(s)) {
      if (b === ch || b.type !== 'house' || !b.occupants.length) continue;
      if (!ch0 && dist(b.x, b.y, x, y) > ALARM_SHELTER_R) continue;
      for (const id of [...b.occupants]) {
        const r = g.resident(id);
        if (!r || r.id === g.heroRid || roused?.has(r.id) || duty.includes(r.id)) continue;
        if (!ch0 && r.age >= 15) continue;
        g.watchMove.push({ rid: r.id, to: ch.id });
      }
    }
  }
}

/** 警鐘の叫びの後、別の破れ目で叫び直すまでの秒（続けて叫びすぎないように）。 */
const ALARM_HUSH = 6;

/** 同じ破れ目とみなす遠さ（隣り合う柵が続けて破れても、同じ所として叫び直さない）。 */
const SAME_R = 70;

/** 記録した破れ目（同じ所かを見分ける）。 */
export type Told = { x: number; y: number; kind: string; bid: number };

/** 叫べる人（主人公・倒れ伏した・獣の姿・獣の夜の後の眠り・匿われている・感染した・追われた人は叫ばない）。 */
function canCry(g: Game, r: Resident): boolean {
  return r.age >= 15 && r.id !== g.heroRid && !r.down && !r.hidden && r.beast == null && r.slumberT == null && r.infectedDay == null && r.exiled == null;
}

/** 警鐘を鳴らして叫ぶ人（鐘つき、いなければ見張り）。 */
export function ringerOf(g: Game, s: Settlement): Resident | undefined {
  return g.rOf(s).find((r) => r.job === 'bellringer' && canCry(g, r)) ?? g.rOf(s).find((r) => r.job === 'watchman' && canCry(g, r));
}

/** 実際に叫ぶ人：外にいる鐘つき、いなければ外にいる見張り（家の中の吹き出しは見えないので、家で眠る鐘つきの代わりに外の者が叫ぶ）。 */
export function crierOf(g: Game, s: Settlement): Resident | undefined {
  const out = (o: Resident) => o.inside == null && canCry(g, o);
  return g.rOf(s).find((o) => o.job === 'bellringer' && out(o)) ?? g.rOf(s).find((o) => o.job === 'watchman' && out(o));
}

/** 警鐘を鳴らした人が叫ぶ（外に叫べる人がいなければ、叫ばずに流す）。「も」は、その夜にもう破れ目を叫んでいた時だけ。 */
function shout(g: Game, s: Settlement, a: NonNullable<ReturnType<Game['watchAlarm']['get']>>, x: number, y: number, cause?: Building): boolean {
  const ringer = crierOf(g, s);
  if (!ringer) return false;
  ringer.sayText = alarmLine(g, s, ringer, x, y, cause, !!cause && g.watchNightCried.has(s.id));
  ringer.sayT = 4;
  // 叫んだ後の間は、破れ目を叫んだ時だけ置く（「中に入られた！」のすぐ後の破れ目は叫ぶ）。
  if (cause) { a.hush = ALARM_HUSH; g.watchNightCried.add(s.id); }
  return true;
}

/** 破られた建物の種類（叫びのシャッフルバッグを分ける）。 */
function kindOf(b: Building): string {
  return isGate(b.type) ? 'gate' : isWall(b.type) ? 'wall' : b.type === 'chapel' ? 'chapel' : 'house';
}

/** 破れ目の目印に使う建物（顔見知りの集落の言い方：「鍛冶場のそばの柵」）と、目印に数える遠さ。家は、ほかの目印が近くにない時だけ使う。 */
const LANDMARKS = new Set(['chapel', 'smithy', 'storehouse', 'well', 'watchtower', 'graveplot']);
const LANDMARK_R = 160;
/** 集落の真ん中とみなす遠さ（方角を言えない）。 */
const CENTER_R = 60;
/** これより近い目印は「〇〇のそば」、遠ければ「〇〇の方」と言う（離れ具合に言葉を合わせる）。 */
const LANDMARK_NEAR = 90;

/**
 * 破れ目の場所の言い方：近くに目立つ建物（聖堂・鍛冶場・倉庫・井戸・見張り台・墓地・家）があれば、近ければ「〇〇のそば」、
 * やや遠ければ「〇〇の方」、なければ方角。
 * 住民にとっての北はいつも同じ向き（ミニマップと同じく北が上）。目印はカメラの向きによらず、画面でも探せる。
 */
function placeOf(g: Game, s: Settlement, x: number, y: number): { near: string | null; dir: string } {
  const at = landmarkOf(g, s, x, y);
  return { near: at ? `${at.name}${at.d < LANDMARK_NEAR ? 'のそば' : 'の方'}` : null, dir: dirOf(s, x, y) };
}

/** (x, y) の近くの目印の名と遠さ（なければ undefined）。 */
function landmarkOf(g: Game, s: Settlement, x: number, y: number): { name: string; d: number } | undefined {
  let best: Building | undefined, bd = LANDMARK_R;
  for (const b of g.bOf(s)) {
    if (!LANDMARKS.has(b.type) || !isStanding(b)) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bd) { bd = d; best = b; }
  }
  if (best) {
    // 同じ種類の目印が二つ以上あれば、方角を足して見分ける（「北の見張り台」）。
    //   方角を足しても見分けられなければ（同じ方角に二つ）、目印にしない（方角か家で言う）。
    const b0 = best;
    const twins = g.bOf(s).filter((o) => o !== b0 && o.type === b0.type && isStanding(o));
    const dir0 = dirOf(s, best.x, best.y);
    const name = nameOf(best);
    if (!twins.length) return { name, d: bd };
    // 集落の真ん中に近い目印には方角が付けられない（でたらめな方角になる）ので、目印にしない。
    const central = Math.hypot(best.x - s.x, best.y - s.y) < CENTER_R;
    if (!central && !twins.some((o) => dirOf(s, o.x, o.y) === dir0)) return { name: `${dir0}の${name}`, d: bd };
  }
  // ほかの目印がなければ、住む人のいる家（その人の名で言う）。
  let owner: Resident | undefined;
  bd = LANDMARK_R;
  for (const b of g.bOf(s)) {
    if (b.type !== 'house' || !isStanding(b)) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d >= bd) continue;
    const o = g.rOf(s).find((r) => r.homeId === b.id && r.age >= 15);
    if (o) { bd = d; owner = o; }
  }
  return owner ? { name: `${owner.name}の家`, d: bd } : undefined;
}

/** 破られた建物 b の場所の言い方（叫びの頭の「〇〇」）。 */
function placeText(g: Game, s: Settlement, x: number, y: number, b: Building): string {
  if (isWall(b.type)) {
    const stone = b.type.startsWith('stone');
    const n = isGate(b.type) ? (stone ? '石の門' : '門') : stone ? '石壁' : '柵';
    // 門はそれ自体が目印なので方角で、柵・石壁は近くの目印があればそれで言う。
    const at = placeOf(g, s, x, y);
    return !isGate(b.type) && at.near ? `${at.near}の${n}` : `${at.dir}の${n}`;
  }
  if (b.type === 'chapel') return nameOf(b);
  const owner = g.rOf(s).find((r) => r.homeId === b.id && r.age >= 15);
  return owner ? `${owner.name}の家` : '家';
}

/** 集落の真ん中から見た (x, y) の方角（ミニマップと同じく北が上：y の小さい方が北）。 */
const DIRS = ['東', '南東', '南', '南西', '西', '北西', '北', '北東'];
function dirOf(s: Settlement, x: number, y: number): string {
  const a = Math.atan2(y - s.y, x - s.x);
  return DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/**
 * シャッフルバッグから一つ引く（袋が空になるまで同じ物を引かない）。袋を詰め直す時は、世界のシードと日と回数から作る乱数でシャッフルし、
 * 世界の成り行きの乱数（g.rng）は使わない（袋は保存しないので、読み込み直しても世界の流れが変わらないように）。
 */
/** シャッフルバッグから一言を引く（同じ言い方が続かないように）。 */
export function drawLine(g: Game, key: string, list: string[]): string {
  return draw(g, key, list);
}

function draw<T>(g: Game, key: string, list: T[]): T {
  let bag = g.alarmBag.get(key);
  if (!bag || !bag.length) {
    const n = g.alarmBag.size + key.length * 31;
    bag = new Rng((g.world.seed * 7919 + g.clock.day * 104729 + n * 15485863) >>> 0).shuffle(list.map((_, i) => i));
    g.alarmBag.set(key, bag);
  }
  return list[bag.pop()!];
}

/** 叫びの後ろ：知らせる・頼む・呼びかける・付けない。見張りは呼びかけを、鐘つきは知らせる・頼むを多めに。 */
const WATCH_TAILS = ['武器を取れ！', '皆、武器を取れ！', '槍でも鍬でもいい、持って来い！', '来るぞ！', '誰か来てくれ！', ''];
const RINGER_TAILS = ['来るぞ！', '入ってくる！', '誰か来てくれ！', '手を貸してくれ！', '武器を取れ！', ''];
/** 叫びの頭に付く驚き・焦り（付けないことの方が多い）。 */
const STARTLE = ['', '', '', 'くそっ、', 'まずい、'];

/**
 * 警鐘を鳴らした人の叫び：何が起きたか（どこの柵・門か、誰の家か、入り込まれたか）と、言う人の務めで変える。
 * 顔見知りの集落なので、近くの目立つ建物（なければ方角）と家の主の名で言う。言い方はシャッフルバッグで選び、同じ叫びばかりにしない。
 */
function alarmLine(g: Game, s: Settlement, who: Resident, x: number, y: number, b: Building | undefined, again: boolean): string {
  // 二つ目からの破れ目は「も」で言う（「南の柵もやられた！」）。
  const hit = (place: string) => again ? [`${place}もやられた！`, `${place}も破られた！`, `今度は${place}だ！`] : [`${place}が破られた！`, `${place}がやられた！`, `${place}だ！`];
  let kind = b ? kindOf(b) : 'in', heads: string[];
  if (!b) {
    // 入り込まれた時は、敵が今いる所ではなく、まだ破れたままの、最後に破られた柵・門で言う
    //   （その夜の物とは限らないので、今も破れている時だけ）。なければ敵のいる所。
    const wb = g.watchBreach.get(s.id);
    const br = wb && g.bOf(s).some((o) => isWall(o.type) && o.broken && Math.hypot(o.x - wb.x, o.y - wb.y) < SAME_R) ? wb : undefined;
    const at = placeOf(g, s, br ? br.x : x, br ? br.y : y);
    heads = ['中に入られた！', `${at.near ?? at.dir}から入り込まれた！`, '柵の内に入られたぞ！'];
  } else {
    heads = hit(placeText(g, s, x, y, b));
    if (kind === 'chapel' || kind === 'house') heads = heads.slice(0, 2);
  }
  if (again) kind += '+';
  const head = draw(g, `h:${kind}`, heads);
  let tail = draw(g, `t:${who.job}`, who.job === 'bellringer' ? RINGER_TAILS : WATCH_TAILS);
  // 入り込まれた後に「来るぞ」「入ってくる」とは言わない。
  if (!b && (tail === '入ってくる！' || tail === '来るぞ！')) tail = '';
  return `${draw(g, 'p', STARTLE)}${head}${tail ? ' ' + tail : ''}`;
}

function intruder(u: Undead): boolean {
  return !(u.deadT > 0 || u.burnT > 0 || u.kind === 'wraith' || u.kind === 'crow' || u.hang);
}

function insideAlarm(s: Settlement, u: Undead): boolean {
  return insideRim(s, u.x, u.y, -12);
}

/**
 * 撮影中だけ、警鐘と同じ境を外から内へ越えた一歩を拾う。門が破れた時点で警鐘が鳴っていても、
 * 一人ずつ動いている敵が実際に入り込んだ時刻が分かる。初めから中にいる者は数えない。
 */
export function watchEntries(g: Game): () => void {
  const groups: { s: Settlement; outside: Undead[] }[] = [];
  for (const id of g.detailed) {
    const s = g.settlement(id);
    if (!s || s.fallen || !fenced(g, s)) continue;
    groups.push({ s, outside: g.undead.filter((u) => intruder(u) && !insideAlarm(s, u)) });
  }
  return () => {
    for (const { s, outside } of groups) for (const u of outside) {
      if (!s.fallen && intruder(u) && insideAlarm(s, u)) g.onCapture?.({ type: 'invasion', actor: u.id, x: u.x, y: u.y, sid: s.id, kind: u.kind });
    }
  };
}

/** 柵の内側の、敵のいる所（いなければ null）。死霊は壁を抜けるので数えない。 */
function insider(g: Game, s: Settlement): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = 1e9;
  for (const u of g.undead) {
    if (!intruder(u)) continue;
    const d = dist(u.x, u.y, s.x, s.y);
    if (d < bd && insideAlarm(s, u)) { bd = d; best = { x: u.x, y: u.y }; }
  }
  return best;
}

/** 警鐘が止んだ：起きた大人を家へ戻す。一撃受けていた人は、その夜はもう起こさない。振りかけの構えは外す。 */
function endRouse(g: Game, sid: number): void {
  const m = g.watchRoused.get(sid);
  if (!m) return;
  for (const [id, hit] of m) {
    if (hit) g.watchSpent.add(id);
    const r = g.resident(id);
    if (r) r.attackT = 0;
  }
  g.watchRoused.delete(sid);
}

/** 毎フレーム：柵の内に敵が入れば警鐘を鳴らし、敵がいなくなってしばらくしたら止める。 */
export function update(g: Game, dt: number): void {
  g.watchT -= dt;
  const tick = g.watchT <= 0;
  if (tick) g.watchT = 0.5;
  if (!g.night) { if (g.watchAlarm.size) g.watchAlarm.clear(); if (g.watchCry.size) g.watchCry.clear(); if (g.watchRoused.size) g.watchRoused.clear(); if (g.watchStruck.size) g.watchStruck.clear(); return; }
  if (!tick) return;
  for (const [id, list] of g.watchCry) {
    const left = list.filter((c) => (c.t -= 0.5) > 0);
    if (left.length) g.watchCry.set(id, left); else g.watchCry.delete(id);
  }
  // 叩かれなくなった柵と、破られた柵（そこからは警鐘が引き継ぐ）は記録から消す。
  for (const [id, list] of g.watchStruck) {
    const left = list.filter((c) => { const b = g.building(c.bid); c.recheck -= 0.5; return (c.t -= 0.5) > 0 && !!b && !b.broken && g.detailed.has(id); });
    if (left.length) g.watchStruck.set(id, left); else g.watchStruck.delete(id);
  }
  for (const s of g.settlements) {
    if (s.fallen || !g.detailed.has(s.id) || !fenced(g, s)) { g.watchAlarm.delete(s.id); g.watchFront.delete(s.id); g.watchFlankCried.delete(s.id); endRouse(g, s.id); continue; }
    const p = insider(g, s);
    const a = g.watchAlarm.get(s.id);
    if (a && (a.hush ?? 0) > 0) a.hush! -= 0.5;
    if (p) {
      if (!a) raise(g, s, p.x, p.y);
      else { a.quiet = 0; if (dist(a.x, a.y, p.x, p.y) > 60) { a.x = p.x; a.y = p.y; } }
    } else if (a) {
      a.quiet += 0.5;
      if (a.quiet >= ALARM_QUIET) { g.watchAlarm.delete(s.id); endRouse(g, s.id); }
    }
    updateFront(g, s);
  }
}

// ---- 前線 ----

/** 群れの来る方角の前線。a は集落から見た向き、wave は夜の何番目の波か、x・y は前線の真ん中（柵の内側）。 */
export type Front = { a: number; wave: number; x: number; y: number; done?: boolean; /** 夜番ごとの前線の持ち場（毎フレーム求め直さない） */ posts?: Map<number, { x: number; y: number } | null>; /** 持ち場の並びの元（見張り台の数・破れ目）と、それを見た時 */ shape?: number; shapeAt?: number; /** 前線の真ん中で石段に上がる夜番（ほかは地面に並び、そばに石段があっても上がらない） */ climber?: number; /** 輪の外で詰まって、来ないとみなした者（少し動いてはまた詰まるたびに、前線を作り直して叫ばないように） */ gone?: Set<number> };
/** see は群れに気づく、集落の輪からの近さ。gap は前線に並ぶ者の間（輪に沿って）。 */
export const FRONT = { see: 220, gap: 26 } as const;

/** 場所の種類の呼び名（見張りの叫びで使う）。 */
const SITE_WORD: Record<string, string> = { graveyard: '墓所', ruin: '廃村', special: '穢れた地', knightgrave: '騎士の墓', origin: '疫病の出どころ' };

/** 群れに気づいたら方角を叫んで前線を作り、その波を倒し切ったら勝ち鬨を上げて前線を解く。 */
function updateFront(g: Game, s: Settlement): void {
  const f = g.watchFront.get(s.id);
  const reach = reachR(s) + FRONT.see;
  // 輪のすぐそば（柵を叩いている・破れ目から入った）の者はいつも数える。それより外は、まだ来ている者だけ（止まって詰まった者は来ない）。
  const near = reachR(s) + 40, far = reachR(s) + RAID_RANGE + 100, STUCK_T = 2;
  let seen: Undead | null = null, sd = reach, left = 0, carts: Map<number, Undead> | undefined;
  for (const u of g.undead) {
    if (u.sid !== s.id || u.wave == null || u.deadT > 0 || u.leash != null || u.kind === 'wraith' || u.kind === 'crow') continue;
    // 木に吊られて待つ屍・木に潜む枝絡みは、来るまで数えない（来なければ前線が朝まで解けない）。荷車は引き手を倒せば止まるので数えない。
    if (u.hang || u.lurk) continue;
    if (u.kind === 'cart' || u.leaveT != null) continue;
    const d = Math.abs(u.x - s.x) < far ? dist(u.x, u.y, s.x, s.y) : far;
    // 別働隊：前線は本隊にだけ作り（少ない守り手を二つに割らない）、押し返した判定でも待たない。叩かれた柵へ寄る・警鐘で迎える。
    //   近づいたら、見張りが「も」で方角を叫ぶ（波ごとに一度）。
    if (u.flank) { if (d < reach && u.stuckT < STUCK_T) flankCry(g, s, u); continue; }
    // 前の波の残りも数える（倒し切るまで前線を解かない）。ただし、輪から離れた所で止まって詰まった者（水の向こうなど）と、
    //   波の湧く遠さ（集落から RAID_RANGE）より遠い者は数えない（来ない者を待って、前線が朝まで解けなくならないように）。
    //   道の途中の遅い者は数える（まだ来るのに声を上げないように）。
    //   一度来ないとみなした者は、輪のすぐそばまで来るまで数えない（詰まっては少し動く者で、前線を解いては作り直さないように）。
    //   荷車の引き手は自分では歩かないので、荷車が詰まっているかで見る。
    let cart: Undead | undefined;
    if (u.hitch != null) {
      if (!carts) { carts = new Map(); for (const o of g.undead) if (o.kind === 'cart' && o.deadT <= 0) carts.set(o.id, o); }
      cart = carts.get(u.hitch);
    }
    const comes = d < near || (d < far && (cart ?? u).stuckT < STUCK_T && !f?.gone?.has(u.id));
    if (f && !f.done && u.wave <= f.wave) {
      if (comes) left++;
      else if (d < far) (f.gone ??= new Set()).add(u.id);
      continue;
    }
    // 押し返した後も、同じ波の遅れてきた者（鐘が呼んだ屍者・荷車から降ろされた亡骸・木から落ちた屍など）が近づけば、また前線を作る。
    if (comes && d < sd) { sd = d; seen = u; }
  }
  // 前の波がまだ残っている間は、次の波が見えても前線を向け直さない（前の波の叩いている柵を空けない）。前の波を倒し切ったら、そのまま次の波へ向ける。
  if (seen && f && !f.done && left > 0) seen = null;
  if (seen) {
    // 新しい波の前線は、その波の湧く場所へ向ける（先に見えたのが、鐘が近くに呼んだ屍者でも、波の本隊の来る方角を向くように）。
    //   押し返した後の遅れてきた者（鐘が呼んだ屍者など）には、その者の来る場所へ向ける（本隊はもう倒れている）。
    const late = f && f.done && seen.wave! <= f.wave;
    const sid = late ? seen.siteId : s.raid?.waves?.[seen.wave!] ?? seen.siteId;
    const site = g.world.sites.find((o) => o.id === sid);
    const from = site ?? seen;
    const a = Math.atan2(from.y - s.y, from.x - s.x);
    // 前線の真ん中は、群れの来る方角の輪の上（石段へ寄せない。勝ち鬨を上げる者もここから測る）。
    const q = rimPoint(s, a, 22), p = standAt(g, q.x, q.y);
    g.watchFront.set(s.id, { a, wave: Math.max(seen.wave!, f?.wave ?? 0), x: p.x, y: p.y, gone: f?.gone });
    const who = crierOf(g, s);
    if (who) {
      const place = `${dirOf(s, from.x, from.y)}の${(site && SITE_WORD[site.kind]) ?? '闇'}`;
      who.sayText = draw(g, 'front', [`${place}から来るぞ！`, `${place}の方だ、群れが来る！`, `来たぞ、${place}からだ！`, `${place}から群れだ！ 皆、${dirOf(s, from.x, from.y)}へ！`]);
      who.sayT = 4;
    }
    return;
  }
  if (!f || f.done || left > 0) return;
  // 押し返した：前線のそばの守り手が声を上げ、持ち場へ戻る（波の番号は記録しておき、残りの者で二度叫ばない）。
  f.done = true;
  let n = 0;
  for (const r of g.rOf(s)) {
    if (n >= 3 || !r.alive || r.age < 15 || r.id === g.heroRid) continue;
    if (r.job !== 'watchman' && r.job !== 'knight' && !onWatch(g, r)) continue;
    // 騎士の住民は描かれないので、NPC の騎士の体（npc.ts）が声を上げる（体のない騎士は言わない）。
    const at = outdoorsOf(g, r);
    if (!at || (r.job !== 'knight' && !canCry(g, r)) || dist(at.x, at.y, f.x, f.y) > 120) continue;
    const who: { sayText?: string | null; sayT?: number } = Npc.npcOf(g, r) ?? r;
    who.sayText = draw(g, 'cheer', ['押し返したぞ！', 'やったぞ！', 'よし、退いた！', 'まだ立っているぞ！', '次も来い！', 'おおお！']);
    who.sayT = 3;
    n++;
  }
}

/** 別働隊が近づいた：鐘つきか見張りが、その来る場所の方角を「も」で叫ぶ（集落・波ごとに一度。叫べる者がいなければ、いる時にまた試す）。 */
function flankCry(g: Game, s: Settlement, u: Undead): void {
  const done = g.watchFlankCried.get(s.id);
  if (done?.has(u.wave!)) return;
  const who = crierOf(g, s);
  if (!who) return;
  (done ?? g.watchFlankCried.set(s.id, new Set()).get(s.id)!).add(u.wave!);
  const site = g.world.sites.find((o) => o.id === u.siteId);
  const from = site ?? u;
  const dir = dirOf(s, from.x, from.y);
  const place = `${dir}の${(site && SITE_WORD[site.kind]) ?? '闇'}`;
  // 本隊がもう見えていれば「も」で言う。別働隊が先に着いた時は、ふつうに言う。
  const f = g.watchFront.get(s.id);
  const also = !!f && !f.done && f.wave >= u.wave!;
  who.sayText = also
    ? draw(g, 'flank', [`${place}からも来るぞ！`, `${dir}からもだ！`, `${place}からも来た！ ${dir}の柵を見ろ！`, `${dir}にもいるぞ！`])
    : draw(g, 'flankFirst', [`${place}から来るぞ！`, `${dir}に何かいる！`, `${place}の方だ、来るぞ！`]);
  who.sayT = 4;
}

/**
 * 夜番が前線に立つ所：群れの来る方角の柵の内側に、輪に沿って並ぶ。前線がなければ null。
 * 見張り台の持ち場の者（上から射る）は動かさない。
 */
export function frontPost(g: Game, s: Settlement, r: Resident): { x: number; y: number } | null {
  const f = g.watchFront.get(s.id);
  if (!f || f.done || g.sortieOut.has(r.id)) return null; // 打って出た者は前線に持ち場を持たない
  // 前線ができてからは同じ所なので、夜番ごとに保持しておく（夜番ごとに毎フレーム建物を見直さない）。
  // 持ち場の並びの元（見張り台の数・破れ目）はフレームごとに一度だけ見て、変われば（崩れた・直った・破れた）求め直す。
  const now = g.clock.day * 1e5 + g.clock.t;
  if (f.shapeAt !== now) {
    f.shapeAt = now;
    let stairs = 0, line = 0;
    for (const b of g.bOf(s)) if (guardStair(s, b) && isStanding(b)) stairs++;
    for (const id of dutyOf(g, s)) if (onLine(g, id)) line = line * 31 + id + 1 >>> 0; // 外にいる夜番の顔ぶれ（退いた・戻ったら並び直す）
    const shape = ((stairs * 64 + towers(g, s).length) * 2 + (g.watchBreach.has(s.id) ? 1 : 0)) * 4294967296 + line;
    if (shape !== f.shape) { f.shape = shape; f.posts?.clear(); f.climber = undefined; }
  }
  const memo = (f.posts ??= new Map()).get(r.id);
  if (memo !== undefined) return memo;
  const p = frontPostOf(g, s, r, f);
  f.posts.set(r.id, p);
  return p;
}

function frontPostOf(g: Game, s: Settlement, r: Resident, f: Front): { x: number; y: number } | null {
  const duty = dutyOf(g, s);
  const i = duty.indexOf(r.id);
  if (i < 0) return null; // 今夜の夜番でない者（警鐘で起きた大人など）は前線に持ち場を持たない
  const tw = towers(g, s).length;
  // 持ち場が見張り台の者は動かさない（postOf と同じく、夜番が持ち場の数より多ければ並びを巡って数える）。
  // 前の夜に破られた所の持ち場の者も動かさない（弱い所を空けない）。
  const br = g.watchBreach.get(s.id) ? 1 : 0;
  const n = tw + br + RING_POSTS.length;
  if (i % n < tw + br) return null;
  // 並ぶ順は、前線に並ぶ夜番のうち今外にいる者の中での順（倒れた・聖堂へ退いた者の所を空けず、詰めて並ぶ。真ん中が空かないように）。
  let k = 0;
  for (let j = 0; j < i; j++) if (j % n >= tw + br && onLine(g, duty[j])) k++;
  const off = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
  const a = f.a + (off * FRONT.gap) / Math.max(40, rimR(s, f.a) - 22);
  // 真ん中の一人だけが、すぐそばに石段があれば寄って上がる（離れた石段へ寄って前線を空けない）。ほかは輪の内側の地面に並ぶ
  //   （皆が同じ石段に寄って登らないように）。
  const { x, y } = rimPoint(s, a, 22);
  const stair = off === 0 ? nearStair(g, s, x, y, FRONT.gap) : null;
  if (stair) f.climber = r.id;
  return stair ?? standAt(g, x, y);
}

/** 夜番が前線に並べるか（生きていて外にいる。聖堂へ退いた・退いている者は並ばない）。 */
function onLine(g: Game, id: number): boolean {
  const r = g.resident(id);
  // 主人公（の体に入った者）と、聖堂へ退いている途中の者は並ばない。
  return !!r && r.alive && r.inside == null && id !== g.heroRid && r.task?.kind !== 'flee' && !g.watchFalling.has(id) && !g.sortieOut.has(id); // 打って出た者も並ばない
}

/** 持ち場に着いた夜番が、そこの高い所に上がってよいか。前線に並ぶ間は、前線の真ん中の一人だけ。 */
export function climbsAtFront(g: Game, s: Settlement, r: Resident): boolean {
  return !frontPost(g, s, r) || g.watchFront.get(s.id)?.climber === r.id;
}

/** 建物が破られた（village.ts の damageBuilding から）。柵・門・家・聖堂なら警鐘、柵・門なら破られた所を記録する。 */
export function onBroken(g: Game, b: Building, plugged = false): void {
  const s = g.settlement(b.sid);
  if (!s || !g.night) return;
  const f = g.watchFront.get(s.id);
  if (f) { f.posts?.clear(); f.climber = undefined; } // 破れ目・石段が変わったので、前線の持ち場を求め直す
  // 急ごしらえで塞いだ山がまた破られたら、同じ所でも新しい破れ目として叫ぶ（叫んだ記録から外す）。
  const a = plugged ? g.watchAlarm.get(s.id) : undefined;
  if (a?.told) a.told = a.told.filter((t) => t.bid !== b.id && Math.hypot(t.x - b.x, t.y - b.y) >= SAME_R);
  const line = isLineWall(b);
  // 内に残した石壁が破られても、外の破れ目の記録は残す（外の弱い所に夜番が立つように）。
  if (line && !(innerWall(b, s) && g.watchBreach.has(s.id))) g.watchBreach.set(s.id, { x: b.x, y: b.y });
  if (line || b.type === 'house' || b.type === 'chapel') raise(g, s, b.x, b.y, b);
}

/** 夜明け：警鐘を止める。 */
export function onDawn(g: Game): void {
  g.watchAlarm.clear();
  g.watchNightCried.clear();
  g.watchFront.clear();
  g.watchFlankCried.clear();
  g.watchRoused.clear();
  g.watchSpent.clear();
  g.watchCry.clear();
  g.watchStruck.clear();
  g.watchStruckTonight.clear();
  g.watchPlug.clear();
  g.plugFor.clear();
  g.watchPlugSkip.clear();
  g.watchStruckGoing.clear();
  g.watchFoe.clear();
  g.watchFoeSkip.clear();
  g.parryPlan.clear();
  g.watchApSkip.clear();
  g.watchStruckSkip.clear();
  g.watchPostHold.clear();
  g.watchStruckPerch.clear();
  g.watchFrontPerch.clear();
  g.watchFalling.clear();
  // 遠くの（数字で進める）集落では、狩人が昼のうちに作る矢を、夜明けにまとめて足す。
  for (const s of g.settlements) {
    if (s.fallen || g.detailed.has(s.id) || !hasPerch(g, s)) continue;
    const hunters = g.rOf(s).filter((r) => r.job === 'hunter' && r.age >= 15).length;
    const n = Math.min(ARROW_CAP - (s.arrows ?? 0), hunters * FLETCH_PER_DAY, Math.floor(s.stock.wood) * ARROWS_PER_WOOD);
    if (n <= 0) continue;
    s.arrows = (s.arrows ?? 0) + n;
    s.stock.wood -= Math.ceil(n / ARROWS_PER_WOOD);
  }
  // 高い所の者は、朝に自分で降りる（residents.ts）。死んだ者だけ外す。
  for (const [id, e] of [...g.watchPerch]) if (!e.hero && !g.resident(id)?.alive) g.watchPerch.delete(id);
  g.watchMove.length = 0;
}

// ---------------------------------------------------------------------------------------------
// 主人公が登る：見張り台と石段に、騎士も騎士でない主人公も F で登り降りする。
// 体（g.body の x・y）は住民と同じく、登り切って立てば上の立つ所、登り降りの途中は登り口（placeAloft）。保存しない。
// ---------------------------------------------------------------------------------------------

/** 登り口からこの遠さの内なら F で登れる。 */
export const HERO_CLIMB_R = 16;
/** 石段の横から登れるのは壁の内の面より内に立つ時（壁の向こうから登らない）。石段の内の縁（壁の線から）。石段の横と、ほかの登り口がほぼ同じ遠さの時、ほかを選ぶ差。 */
const STAIR_SIDE = 1.5 * BUILDING_SCALE, STAIR_CLEAR = 8.5 * BUILDING_SCALE, STAIR_BIAS = 2;
/** 主人公の立つ所を、住民の立つ所からずらす幅（台にも石段にも二人立てる）。 */
const HERO_SIDE = 7;

/** (x, y) のそばの、主人公が登れる高い所（住民と同じ、今の輪に接した見張り台か石段）。 */
export function heroClimbAt(g: Game, x: number, y: number): { sid: number; perch: Perch } | null {
  // 子どもは登らない（住民の子どもと同じ）。
  const hr = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  if (hr && hr.age < 15) return null;
  // 近い登り口を選ぶ。石段の横とほかの登り口がほぼ同じ遠さなら、ほか（梯子の前に立てば、そばの石段の横より台に登る）。登れる遠さはどれも HERO_CLIMB_R。
  let best: { sid: number; perch: Perch } | null = null, bk = Infinity;
  const take = (sid: number, p: Perch, key: number, foot?: Pt) => {
    bk = key;
    // 梯子の台では梯子と直角に、石段（壁の上の通路）では壁に沿って、住民の立つ所の隣に立つ。
    const ax = p.top.x - p.foot.x, ay = p.top.y - p.foot.y, l = Math.hypot(ax, ay) || 1;
    const [ox, oy] = p.ladder ? [-ay / l, ax / l] : [ax / l, ay / l];
    best = { sid, perch: { ...p, x: p.x + ox * HERO_SIDE, y: p.y + oy * HERO_SIDE, foot: foot ?? p.foot } };
  };
  for (const s of g.settlements) {
    if (s.fallen || Math.abs(s.x - x) > 700 || Math.abs(s.y - y) > 700) continue; // 滅んだ集落の台には登らない（守る者も矢を作る者もいない）
    // 毎フレーム（F の表示を出すか）呼ぶので、遠い建物は登り口を求める前に外す。
    const near = (b: Building) => { const m = 40 + b.w / 2; return Math.abs(b.x - x) < m && Math.abs(b.y - y) < m; };
    for (const b of towers(g, s)) {
      if (!near(b)) continue;
      const f = towerSpot(g, b), d = dist(f.x, f.y, x, y);
      if (d >= HERO_CLIMB_R || d >= bk || !openLine(g, x, y, f.x, f.y)) continue; // 柵・石壁・建物の向こうの登り口からは登れない（体が登り口へ寄る時に抜ける）
      const p = perchAt(g, s, f.x, f.y);
      if (p) take(s.id, p, d);
    }
    // 石段は下の端の登り口のほか、石段の下半分の横（集落の側）からも登れる（石段は長いので、一点だけだと F が出る所を探して歩き回る）。
    //   上半分は横から見れば壁ほどの高さなので、横からは登らない。
    for (const b of g.bOf(s)) {
      if (!hasStair(b) || !near(b) || !isStanding(b)) continue;
      const p = stairPerch(g, b);
      const d0 = dist(p.foot.x, p.foot.y, x, y);
      if (d0 < HERO_CLIMB_R && d0 < bk && openLine(g, x, y, p.foot.x, p.foot.y)) take(s.id, p, d0);
      const nx = -Math.sin(b.rot), ny = Math.cos(b.rot), ux = Math.cos(b.rot), uy = Math.sin(b.rot);
      const t = (x - b.x) * ux + (y - b.y) * uy;
      if (t < -STAIR_LEN || t > -STAIR_LEN / 2 || (x - b.x) * nx + (y - b.y) * ny < STAIR_SIDE) continue;
      // 横の登り口：立っている所と同じ高さの、石段の内の縁の立てる所。そこまで柵・石壁・建物を抜けない。
      //   石段の縁のそばに立てる所がなければ（建物が縁に接しているなど）、横からは登らない（離れた所から縁へ抜けない）。
      const ex = b.x + ux * t + nx * STAIR_CLEAR, ey = b.y + uy * t + ny * STAIR_CLEAR;
      if (dist(ex, ey, x, y) - CELL >= Math.min(HERO_CLIMB_R, bk - STAIR_BIAS)) continue; // 登り口を求める前に、遠いものを外す（毎フレーム呼ぶ）
      const f = standAt(g, ex, ey), d = dist(f.x, f.y, x, y);
      if (dist(f.x, f.y, ex, ey) > CELL || d >= HERO_CLIMB_R || d + STAIR_BIAS >= bk || !openLine(g, x, y, f.x, f.y)) continue;
      //   乗る所は、寄せた登り口の真横（寄せて石段の上半分の横に出たら登らない）。登り口から石段の横の面まで、石段のほかに塞ぐ物がない。
      const tf = (f.x - b.x) * ux + (f.y - b.y) * uy;
      if (tf < -STAIR_LEN || tf > -STAIR_LEN / 2) continue;
      const edge = { x: b.x + ux * tf + nx * STAIR_FACE, y: b.y + uy * tf + ny * STAIR_FACE, z: 0 };
      if (!openLine(g, f.x, f.y, edge.x, edge.y, b.id)) continue;
      // 横の面まで歩き、面に沿ってその所の石段の高さまで上がり、横へ石段に乗って、残りを石段に沿って上がる。
      //   上がり切るまでは下の端から登るのと同じ速さ（よじ登るのは歩くより遅い）で、登る秒数は道のりの長さの分。
      const z = p.z * (1 + tf / STAIR_LEN), onto = { x: b.x + ux * tf + nx * STAIR_OFF, y: b.y + uy * tf + ny * STAIR_OFF, z };
      const w1 = dist(f.x, f.y, edge.x, edge.y), w2 = z * SCRAMBLE, w3 = dist(edge.x, edge.y, onto.x, onto.y), w4 = Math.hypot(dist(onto.x, onto.y, p.top.x, p.top.y), p.z - z);
      const W = w1 + w2 + w3 + w4, at = TOP_AT / W, full = Math.hypot(dist(p.foot.x, p.foot.y, p.top.x, p.top.y), p.z);
      take(s.id, { ...p, time: p.time * (W / full), side: { onto, edge, at: [w1 * at, (w1 + w2) * at, (w1 + w2 + w3) * at] } }, d + STAIR_BIAS, { x: f.x, y: f.y, z: 0 });
    }
  }
  return best;
}

/**
 * 二点の間のマスが、柵・石壁・建物などで塞がれていないか。斜めに進む所は、両脇のマスがどちらも塞がれていれば通さない（二つの角の隙間）。
 *   片方が空いていれば通す（歩いても回り込めるので、F が出ないと登り口を探して歩き回ることになる）。
 * own を渡せば、その建物のマス（石段）は通れるものとし、行き先のマスもその建物か空いているかを見る。渡さなければ両端のマスは見ない。
 */
function openLine(g: Game, x0: number, y0: number, x1: number, y1: number, own = -1): boolean {
  const w = g.world, nav = w.nav, owner = w.navOwner, k0 = w.cellOf(x0, y0), k1 = w.cellOf(x1, y1), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 3));
  const open = (k: number) => k === k0 || (k === k1 && own < 0) || nav[k] === N_FREE || (own >= 0 && owner[k] === own);
  let prev = k0;
  for (let i = 1; i <= n; i++) {
    const k = i === n ? k1 : w.cellOf(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
    if (k === prev) continue;
    if (!open(k)) return false;
    const px = prev % GRID_W, py = (prev - px) / GRID_W, kx = k % GRID_W, ky = (k - kx) / GRID_W;
    if (px !== kx && py !== ky && !open(py * GRID_W + kx) && !open(ky * GRID_W + px)) return false;
    prev = k;
  }
  return true;
}

/** 見張り台の上で歩ける広さ（台の真ん中から、台の向きに沿った縦横の半分。胸壁の内）。 */
export const DECK_HALF = 5 * BUILDING_SCALE;
/** 石壁の上で歩ける広さ：登った石段の壁から、両隣の壁まで（壁の何枚ぶんか。真ん中から）。 */
const WALK_SEGS = 1.5;

/**
 * 高い所の上で (x, y) へ歩けるか。歩ければ立つ所を返す（歩けなければ null）。主人公だけが歩く。
 * 見張り台は台の上の広さの内。石壁は、登った石段の壁と両隣の壁の上の通路だけで、通路に沿って（輪の半径のまま）動く。
 * 門・破れた壁・急ごしらえで塞いだ壁の上は通れない。遠くへは、降りて地面を歩き、別の石段から上がり直す
 * （壁の上を一周できると、降りて駆けつける手間がなくなり、高い所にいる間は遠くを守れない引き換えが薄れるため）。
 */
export function perchStep(g: Game, e: Aloft, x: number, y: number): { x: number; y: number } | null {
  const b = g.building(e.perch.bid);
  if (!b || !isStanding(b)) return null;
  if (b.type === 'watchtower') {
    const c = Math.cos(b.rot), sn = Math.sin(b.rot), dx = x - b.x, dy = y - b.y;
    return Math.abs(dx * c + dy * sn) <= DECK_HALF && Math.abs(-dx * sn + dy * c) <= DECK_HALF ? { x, y } : null;
  }
  const s = g.settlement(b.sid);
  if (!s) return null;
  const lv = wallLv(b, s), R = Math.hypot(b.x - s.x, b.y - s.y) || 1;
  const seg = (Math.PI * 2) / ringSegs(s, lv); // 壁一枚ぶんの向き
  const a = Math.atan2(y - s.y, x - s.x);
  if (Math.abs(angleDiff(a, Math.atan2(b.y - s.y, b.x - s.x))) > WALK_SEGS * seg) return null;
  // 壁の上の、向き a の点（壁の線は輪の線の上にある）。
  const { x: px, y: py } = rimPoint(s, a, 0, lv);
  // 足もとが、同じ輪の立っている石壁（門・破れ目・塞いだ山でない）の上か。
  for (const o of g.bOf(s)) {
    if (o.type !== 'stonewall' || !isStanding(o) || o.plug || Math.abs(o.x - px) > R * seg || Math.abs(o.y - py) > R * seg) continue;
    if (Math.abs(angleDiff(a, Math.atan2(o.y - s.y, o.x - s.x))) <= seg / 2 && Math.abs(Math.hypot(o.x - s.x, o.y - s.y) - rimAt(s, o.x, o.y, lv)) < 6) return { x: px, y: py };
  }
  return null;
}

/** 主人公が登り切って高い所に立っているか。立っていればその高い所。 */
export function heroPerchOf(g: Game): Perch | null {
  return bodyLevel(g) === H_PERCH ? heroAloft(g)!.perch : null;
}

/**
 * 主人公の松明が灯っているか（灯り・屍犬の火への怖れが使う。描画と同じ）。梯子と上では弓か石を持つので灯らない。
 * 石段を歩いて上がる間は、騎士は松明を持ったまま、騎士でない主人公は住民の歩く姿（松明を持たない）。
 */
export function heroTorchLit(g: Game): boolean {
  if (activeOffhand(g) !== 'torch') return false;
  if (!heroAloft(g)) return true;
  if (heroPerchOf(g) || heroLook(g)?.ladder != null) return false;
  const hr = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  return !hr || hr.job === 'knight';
}

/** 主人公の描く所（地面にいれば null）。 */
export function heroPose(g: Game): Pt | null {
  const e = heroAloft(g);
  return e && !g.body.dead && g.body.inside == null ? poseAt(e) : null;
}

/** 主人公の登り降りの途中の姿（登り切っている・地面にいれば null）。 */
export function heroLook(g: Game): { ladder: number | null; face: number } | null {
  const e = heroAloft(g);
  return e && !g.body.dead && g.body.inside == null ? lookAt(e) : null;
}

/** 主人公が登り始める（登り口のそばにいれば）。登り始めたら true。 */
export function heroClimb(g: Game): boolean {
  if (heroAloft(g)) return false;
  const k = g.body, c = heroClimbAt(g, k.x, k.y);
  if (!c) return false;
  k.x = c.perch.foot.x; k.y = c.perch.foot.y;
  const e: HeroAloft = { at: { x: k.x, y: k.y }, perch: c.perch, h: 0, up: true, hero: true, sid: c.sid, draw: 0, loose: 0, home: { x: c.perch.x, y: c.perch.y } };
  g.watchPerch.set(g.heroRid, e);
  return true;
}

/** 主人公が降り始める。 */
export function heroDescend(g: Game): void {
  const e = heroAloft(g);
  if (!e) return;
  e.draw = 0;
  // 上を歩いて登り切った所から離れていれば、まずそこまで歩いて戻る（遠い所から降りると、体が登り口へ飛ぶため）。
  if (e.home && e.h >= 1 && Math.hypot(e.perch.x - e.home.x, e.perch.y - e.home.y) > 1) { e.back = true; return; }
  e.up = false;
}
