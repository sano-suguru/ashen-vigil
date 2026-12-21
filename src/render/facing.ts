// 描く向きを落ち着かせる。
// 描く向き（スプライトスタッキングのモデルの 16 方向）は、動きの角度から毎フレーム決まる。向きの境目のあたりを歩くと、ときどき 1 フレームだけ
// 隣の向きへ跳ね、向きが細かく行き来する。
// 規則（骸骨兵の盾など）は向きの角度（u.heading。間合いの中では狙う者の方）をそのまま使い、ここでは「描く向き」だけを遅らせる。
// 流れに沿って歩く屍者の u.heading は、ゲームの側（undead.ts の easeFace）で隣のマスどうしのジグザグをならしてある。
//   - 歩いている間は、新しい向きが FACE_MIN 秒続き、かつ歩きのフレームが変わった時に切り替える
//     （向きの変化を足の動きに紛れさせる）。フレームが変わらなくても FACE_HOLD 秒続けば切り替える。
//   - 切り替えた直後は、元の向きへは FACE_BACK 秒たつまで戻さない。境目に沿ってジグザグに歩くと、本当の向きが
//     二つの向きに何分の一秒ずつ交互に留まり、FACE_MIN・FACE_HOLD を越えるので、留まりだけ見ていると行き来が残る。
//   - 歩いていない時（立ち止まる・攻撃・よろめくなど）は、すぐその向きにする。
import type { Dir } from '../art/kinds';
import { angleDiff } from '../core/math';

/** 新しい向きが、これだけ続かないと切り替えない（1 フレームだけの跳ねを無視する）。 */
export const FACE_MIN = 0.1;
/** 歩きのフレームが変わらなくても、これだけ続けば切り替える。 */
export const FACE_HOLD = 0.3;
/** 切り替えてから、元の向きへ戻せるまでの秒数。 */
export const FACE_BACK = 0.6;

export interface FaceState<T extends number = Dir> {
  /** 描いている向き。 */
  dir: T;
  /** 最後に見た、本当の向き。 */
  want: T;
  /** want が dir から外れ始めた時刻。 */
  since: number;
  /** 最後に見た歩きのフレーム。 */
  frame: number;
  /** 最後の切り替えの前に描いていた向きと、切り替えた時刻（歩いている間の切り替えだけ）。 */
  prev?: T;
  switchedAt?: number;
  /** 最後に見た向きの角度（u.heading）と、見た時刻。向きが変わり続けている間を turnSeen で見分ける。 */
  h?: number;
  hAt?: number;
  /** この時刻までは、向き直っている最中とみなす。 */
  turnUntil?: number;
}

/** 描く向きを返す（st は描くたびに引き継ぐ。初めは undefined）。now は秒。 */
export function steadyDir<T extends number>(st: FaceState<T> | undefined, want: T, walking: boolean, frame: number, now: number): FaceState<T> {
  if (!st) return { dir: want, want, since: now, frame };
  // since は「本当の向きが、描いている向きから外れ始めた時刻」。外れたまま本当の向きが隣どうしで揺れても
  // （16 方向の境目を歩くと毎フレーム変わる）数え直さない。描いている向きに戻ったら数え直す。
  if (want === st.dir || st.want === st.dir) st.since = now;
  st.want = want;
  const held = now - st.since;
  if (!walking) {
    // 立ち止まって向きが変われば、その前の歩きの切り替えは忘れる（次に歩き出す向きは、元の向きへの戻りではない）。
    if (st.dir !== want) st.prev = undefined;
    st.dir = want;
  }
  else if (st.dir !== want && ((frame !== st.frame && held >= FACE_MIN) || held >= FACE_HOLD) && !(want === st.prev && now - (st.switchedAt ?? -Infinity) < FACE_BACK)) {
    st.prev = st.dir;
    st.switchedAt = now;
    st.dir = want;
  }
  st.frame = frame;
  return st;
}

/**
 * 向きを変えてから、これだけの間は向き直っている最中とみなす（秒）。描く間隔とゲームの 1 歩がずれ、向きの変わらない描きが
 * 挟まっても、足の踏み替えが途切れないように。
 */
export const TURN_HOLD = 0.15;
/** 向きがこれより速く（ラジアン毎秒）変わる間だけ、向き直っているとみなす。ゆっくり動く獲物を目で追う程度では、足を踏み替えない。 */
export const TURN_RATE = 1;

/**
 * 向きの角度 heading が、前に見た時から変わり続けているか（その場で向き直る者の足を踏み替えさせるのに読む）。
 * 狙う者の方角でなく実際の向きの変わりを見るので、持ち場の向きを守って立つ者や、行く手を塞がれて立つ者は踏み替えない。
 * 同じ時刻に何度描いても（影と姿）、時刻が進んだ時だけ比べる。描くたびに呼ぶ（呼ばない間があると、前に見た向きが古いまま残り、
 * 振りかぶりや歩きの後の最初の描きで、溜まった向きの差を向き直りと見誤る）。
 */
export function turnSeen(st: FaceState<number>, heading: number, now: number): boolean {
  if (st.hAt === undefined || now > st.hAt) {
    if (st.h !== undefined && st.hAt !== undefined && Math.abs(angleDiff(st.h, heading)) > TURN_RATE * (now - st.hAt)) st.turnUntil = now + TURN_HOLD;
    st.h = heading; st.hAt = now;
  }
  return now < (st.turnUntil ?? -Infinity);
}

/** 描く物ごとに、描く向きを保持しておく（物が消えれば一緒に消える）。 */
export class SteadyFacing {
  private states = new WeakMap<object, FaceState<number>>();
  /** 復元した人物に同じ順で描画方向の履歴を対応付ける。 */
  motion(owners: object[]) {
    return structuredClone(owners.map(o => this.states.get(o)));
  }
  resume(state: ReturnType<SteadyFacing['motion']>, owners: object[]): void {
    this.states = new WeakMap();
    structuredClone(state).forEach((s, i) => { if (s && owners[i]) this.states.set(owners[i], s); });
  }

  /** owner がその場で向き直っている最中か（turnSeen）。初めて描く物は、向き直っていないとみなす。 */
  turning(owner: object, heading: number, now: number): boolean {
    const st = this.states.get(owner);
    return !!st && turnSeen(st, heading, now);
  }

  /** スプライトスタッキングのモデルの 16 方向（ワールドの角度の番号 0..15）。 */
  step(owner: object, want: number, walking: boolean, frame: number, now: number): number {
    const st = steadyDir(this.states.get(owner), want, walking, frame, now);
    this.states.set(owner, st);
    return st.dir;
  }
}
