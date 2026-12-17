// 高さと届く範囲（設計書 §36「高さと届く範囲」）。
// ゲームに高さの軸はなく、歩く・当たる・道は平面のまま。高さは場所ではなく状態で持ち、ここの一つの判定にまとめる。
// 届くかもここの表だけで決める。狙いを選ぶ時も当てる時も、主人公も住民も、同じ判定を使う。
// 状態は持たない（読むのは Game にある g.watchPerch と、体・住民・屍者の値だけ）。
// 屍者が一体ずつ毎フレーム呼ぶので、オブジェクトを作らず、数字だけで答える。
import type { Game } from './game';
import type { Resident, Undead, NpcKnight } from './types';
import { PROWLING as PROWLING_ } from './constants';

const PROWLING = PROWLING_;

// ---- 人（主人公・住民・騎士）の高さ ----

/** いない：亡骸・獣の姿で外に出ている人・建物に入っている主人公（世界に体を置いていない）。 */
export const H_GONE = 0;
/** 地上。 */
export const H_GROUND = 1;
/** 梯子・石段を登り降りしている途中（体は登り口にあり、下から届く）。 */
export const H_CLIMB = 2;
/** 見張り台・石壁の上に登り切って立っている。 */
export const H_PERCH = 3;
/** 建物の中（住民）。 */
export const H_INSIDE = 4;
export type Level = typeof H_GONE | typeof H_GROUND | typeof H_CLIMB | typeof H_PERCH | typeof H_INSIDE;

/** 高い所の記録（g.watchPerch の値）のうち、高さを決めるところ。 */
interface Up { h: number; up?: boolean; hero?: true }

/**
 * 登り切った所（台の縁・壁の上）に着く進み（h）。描画側はここから、上っている建物より後に描き、胸壁で体を隠す。
 * 上の見張りの目・手にする弓もここから。下から届かなくなるのは、立つ所まで進んだ時（H_PERCH）。
 */
export const TOP_AT = 0.85;

/** 登り切った所に着いたか。 */
export function onTop(e: Up): boolean {
  return e.h >= TOP_AT;
}

/** 主人公が高い所に上がっているか（登り降りの途中も）。 */
export function bodyAloft(g: Game): boolean {
  return g.watchPerch.size !== 0 && !!g.watchPerch.get(g.heroRid)?.hero;
}

/** 記録から：登り切って立っていれば上、登り降りの途中なら途中。降り始めた（up が false）なら、もう途中。 */
function upLevel(e: Up): Level {
  return e.h >= 1 && e.up !== false ? H_PERCH : H_CLIMB;
}

/** 住民の高さ。主人公である住民の記録も、主人公の高い所の記録から答える（体の側は bodyLevel）。 */
export function residentLevel(g: Game, r: Resident): Level {
  if (!r.alive || r.inside === PROWLING) return H_GONE;
  if (r.inside != null) return H_INSIDE;
  const m = g.watchPerch;
  if (m.size === 0) return H_GROUND;
  const e = m.get(r.id);
  return e ? upLevel(e) : H_GROUND;
}

/** 主人公の体の高さ。建物に入っている間は、体を世界に置いていないので「いない」。 */
export function bodyLevel(g: Game): Level {
  const k = g.body;
  if (k.dead || k.inside != null) return H_GONE;
  const e = g.watchPerch.size === 0 ? undefined : g.watchPerch.get(g.heroRid);
  return e?.hero ? upLevel(e) : H_GROUND; // 主人公の記録のフラグがあるものだけ（watch.ts の heroAloft と同じ）
}

/** NPC の騎士の高さ（登らないので、いるかいないかだけ）。 */
export function npcLevel(n: NpcKnight): Level {
  return n.dead || n.gone || n.inside === PROWLING ? H_GONE : H_GROUND;
}

// ---- 下から上へ：屍者などの攻撃が、人に届くか ----

/** 地上の爪・牙・刃・根・落ちてくる吊られ屍：地上と、登り降りの途中に届く。 */
export const R_GROUND = 0;
/** 空を舞う鴉・膨れ屍の瘴気：台の上にも届く。 */
export const R_AIR = 1;
/** 宙を漂う死霊：台の上にも、家の中の住民にも届く（壁を抜けて命を啜る）。 */
export const R_SPIRIT = 2;
/** 届くかではなく、そばにいるかを数える（気配・怖れ・群れの数）：外にいれば高さを問わない。 */
export const R_NEAR = 3;
export type Reach = typeof R_GROUND | typeof R_AIR | typeof R_SPIRIT | typeof R_NEAR;

const bit = (...ls: Level[]): number => { let a = 0; for (const l of ls) a |= 1 << l; return a; };
/** 届き方ごとの、届く高さ（ビットの集まり）。届く・届かないは、この表だけで決める。 */
const TABLE: readonly number[] = [
  bit(H_GROUND, H_CLIMB),
  bit(H_GROUND, H_CLIMB, H_PERCH),
  bit(H_GROUND, H_CLIMB, H_PERCH, H_INSIDE),
  bit(H_GROUND, H_CLIMB, H_PERCH),
];

/** この届き方が、この高さの相手に届くか。 */
export function reaches(reach: Reach, level: Level): boolean {
  return (TABLE[reach] & (1 << level)) !== 0;
}

/** 攻撃した者の種類（hurtResident・hurtBody の by。屍者の種類の名）の届き方。 */
export function reachOf(by: string): Reach {
  return by === 'crow' ? R_AIR : by === 'wraith' ? R_SPIRIT : R_GROUND;
}

/**
 * 屍者などが狙える・数える住民か。主人公である住民の記録と騎士の住民は、体（g.body・g.npcs）の側で数えるので外す。
 * 狙う相手を選ぶ所は、すべてここを通す（ここを通らないと誰も狙えない。除き忘れが起きないように）。
 */
export function preyResident(g: Game, reach: Reach, r: Resident): boolean {
  if (r.id === g.heroRid || r.job === 'knight') return false;
  // 倒れ伏した者は、そばに立っている味方がいる間は狙わない（立っている者が先。§45）。
  if (r.down?.safe) return false;
  return reaches(reach, residentLevel(g, r));
}

/** 屍者などが主人公の体を狙える・数えるか。 */
export function preyBody(g: Game, reach: Reach): boolean {
  if (g.body.down?.safe) return false; // 倒れ伏した主人公も同じ（§45）
  return reaches(reach, bodyLevel(g));
}

/** 屍者などが NPC の騎士を狙える・数えるか。 */
export function preyNpc(reach: Reach, n: NpcKnight): boolean {
  return reaches(reach, npcLevel(n));
}

// ---- 上へ：人の攻撃が、屍者に届くか ----

/** 屍者の高さ：地上・宙（鴉）・吊られ・潜む。跳びかかる屍犬・人狼は地上として扱う。 */
export const U_GROUND = 0, U_AIR = 1, U_HANG = 2, U_LURK = 3;

export function undeadLevel(u: Undead): number {
  if (u.hang) return U_HANG;
  if (u.lurk) return U_LURK;
  return (u.fly ?? 0) > 0 ? U_AIR : U_GROUND;
}

/** 主人公の剣・槍・棒の一振り。 */
export const W_HERO = 0;
/** 住民が地上で戦う一突き（夜番・見張り・起きた大人）。そばに敵がいるかを見る所も、この高さで数える。 */
export const W_FOOT = 1;
/** 見張り台・石壁の上から射る矢・落とす石（主人公も住民も）。 */
export const W_BOW = 2;
/** 狩人が亡骸に群がる鴉を地上から射る弓。 */
export const W_HUNT = 3;
/** NPC の騎士の一振り（高さを問わない）。 */
export const W_KNIGHT = 4;
export type Weapon = typeof W_HERO | typeof W_FOOT | typeof W_BOW | typeof W_HUNT | typeof W_KNIGHT;

/** 攻撃ごとの、届く宙の高さ（鴉の飛ぶ高さ）。 */
const UP: readonly number[] = [14, 10, 10, 30, Infinity];

/** この攻撃が、この屍者の高さに届くか。吊られ屍と、潜んでいる枝絡みには、誰も届かない。 */
export function hits(w: Weapon, u: Undead): boolean {
  const l = undeadLevel(u);
  return l === U_GROUND || (l === U_AIR && u.fly! <= UP[w]);
}

/**
 * 屍者を描く高さ（地面からの z）。描画側はここを読む。hop は人狼が柵を跳ぶ秒（undead.ts の BEAST.hop）、
 * time は揺れ（死霊の漂い・落ちかけの吊られ屍の震え）にだけ使う。屍犬の跳びかかりは低く、地面に描く（地上の扱い）。
 */
export function undeadZ(u: Undead, hop: number, time: number): number {
  if (u.kind === 'werewolf' && (u.hopT ?? 0) > 0) return Math.sin((1 - u.hopT! / hop) * Math.PI) * 14;
  if (u.kind === 'crow') return u.fly ?? 0;
  if (u.kind === 'wraith') return 3 + Math.sin(time * 3 + u.id) * 1.5;
  if (u.hang) return 12 + ((u.dropT ?? 0) > 0 ? Math.sin(time * 40) * 0.6 : 0);
  return 0;
}
