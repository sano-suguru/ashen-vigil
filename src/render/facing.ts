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

/** 描く物ごとに、描く向きを保持しておく（物が消えれば一緒に消える）。 */
export class SteadyFacing {
  private states = new WeakMap<object, FaceState<number>>();
  /** 覚えた向きを、人物が新しい写しに替わっても同じ順で引き継ぐ。 */
  motion(owners: object[]) {
    return structuredClone(owners.map(o => this.states.get(o)));
  }
  resume(state: ReturnType<SteadyFacing['motion']>, owners: object[]): void {
    this.states = new WeakMap();
    structuredClone(state).forEach((s, i) => { if (s && owners[i]) this.states.set(owners[i], s); });
  }

  /** スプライトスタッキングのモデルの 16 方向（ワールドの角度の番号 0..15）。 */
  step(owner: object, want: number, walking: boolean, frame: number, now: number): number {
    const st = steadyDir(this.states.get(owner), want, walking, frame, now);
    this.states.set(owner, st);
    return st.dir;
  }
}
