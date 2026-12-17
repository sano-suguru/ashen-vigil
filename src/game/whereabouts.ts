// 人がいま、どこにいるか。住民の記録・主人公の体・NPC の騎士の体の、どれが本当の居場所かをここだけで判定する。
// 主人公は体（g.body）が動き、記録には hero.ts がコピーするだけ。NPC の騎士は体（g.npcs）が動き、記録の位置は誓った時のまま動かない。
// 住民の居場所を見る規則は、記録（r.x・r.y・r.inside）を直に読まず、ここを通す（騎士かどうかで規則を変えない）。
import type { Game } from './game';
import type { NpcKnight, Resident } from './types';
import { bodyLevel as bodyLevel_, residentLevel as residentLevel_, npcLevel as npcLevel_, H_GONE as H_GONE_, type Level } from './height';
import { PROWLING as PROWLING_ } from './constants';

/** 住民ごとに毎フレーム呼ばれるので、import した関数と値をローカル変数にコピーする。 */
const bodyLevel = bodyLevel_, residentLevel = residentLevel_, npcLevel = npcLevel_, H_GONE = H_GONE_, PROWLING = PROWLING_;

/** 居場所：立っている所と、入っている建物（入っていなければ null か無し。獣の姿で外にいれば PROWLING）。体か記録そのものを返すので、書き換えない。 */
export interface Whereabouts {
  readonly x: number;
  readonly y: number;
  readonly inside?: number | null;
}

/**
 * その人のいまの居場所。主人公なら主人公の体、NPC の騎士なら騎士の体、ほかは住民の記録。
 * 死んだ人と、体のない騎士（描かず動かさないので、どこにもいない）は null。
 */
export function whereIs(g: Game, r: Resident): Whereabouts | null {
  if (!r.alive) return null;
  if (r.id === g.heroRid) return g.body.dead ? null : g.body;
  if (r.job === 'knight') return knightBody(g, r) ?? null;
  return r;
}

/** 騎士の住民の、NPC の騎士の体（倒れた体は含めない。主人公である騎士は g.body の側なので、体を持たない）。 */
export function knightBody(g: Game, r: Resident): NpcKnight | undefined {
  if (r.job !== 'knight') return undefined;
  for (const n of g.npcs) if (n.rid === r.id && !n.gone && !n.dead) return n;
  return undefined;
}

/** 人の姿の居場所（建物の中を含む）。獣の姿で出ている人は、人の体がどこにもいないので null（地図の印・出会いなど、人を探す所が使う）。 */
export function personAt(g: Game, r: Resident): Whereabouts | null {
  const w = whereIs(g, r);
  return w && w.inside !== PROWLING ? w : null;
}

/** 外に立っている人の居場所（建物の中・どこにもいない人は null。獣の姿で出ている人も、住民・主人公・騎士とも inside が PROWLING なので null）。 */
export function outdoorsOf(g: Game, r: Resident): Whereabouts | null {
  const w = whereIs(g, r);
  return w && w.inside == null ? w : null;
}

/** その人のいまの高さ（height.ts）。主人公は体の高さ、NPC の騎士は体の高さ（登らない）、体のない騎士はいない、ほかは記録から。 */
export function levelOf(g: Game, r: Resident): Level {
  if (!r.alive) return H_GONE;
  if (r.id === g.heroRid) return g.body.dead ? H_GONE : bodyLevel(g);
  if (r.job === 'knight') { const n = knightBody(g, r); return n ? npcLevel(n) : H_GONE; }
  return residentLevel(g, r);
}

/** NPC の騎士の体が世界にあるか（倒れていない・獣の姿で出ていない。眠り込んでいても、体はそこにある）。 */
export function npcPresent(n: NpcKnight): boolean {
  return !n.dead && !n.gone && n.inside !== PROWLING;
}

/** NPC の騎士の体が、その場に立って動けるか（体があり、夜明けに人へ戻って眠り込んでいない。§28）。加勢・灯り・話しかける…はここを通す。 */
export function npcAfoot(g: Game, n: NpcKnight): boolean {
  return npcPresent(n) && (n.rid == null || g.resident(n.rid)?.slumberT == null);
}
