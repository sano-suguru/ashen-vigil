// 描く向きを落ち着かせる。
// 歩く向き（u.dir など、4 方向。積み重ねの立体は 16 方向）は動きの向きから毎コマ決まる。流れ場に沿って斜めに歩くと動きはほぼ 45°
// （4 方向のちょうど境目）になり、ときどき 1 コマだけ跳ねるので、向きが左と背中を細かく行き来していた。
// 規則（骸骨兵の盾など）は動きの角度（u.heading）をそのまま使い、ここでは「描く向き」だけを遅らせる。
//   - 歩いている間は、新しい向きが FACE_MIN 秒続き、かつ歩きのコマが変わった時に切り替える
//     （向きの変化を足の動きに紛れさせる）。コマが変わらなくても FACE_HOLD 秒続けば切り替える。
//   - 歩いていない時（立ち止まる・攻撃・よろめくなど）は、すぐその向きにする。
import type { Dir } from '../art/pixels';

/** 新しい向きが、これだけ続かないと切り替えない（1 コマだけの跳ねを無視する）。 */
export const FACE_MIN = 0.1;
/** 歩きのコマが変わらなくても、これだけ続けば切り替える。 */
export const FACE_HOLD = 0.3;

export interface FaceState<T extends number = Dir> {
  /** 描いている向き。 */
  dir: T;
  /** 最後に見た、本当の向き。 */
  want: T;
  /** want になった時刻。 */
  since: number;
  /** 最後に見た歩きのコマ。 */
  frame: number;
}

/** 描く向きを返す（st は描くたびに引き継ぐ。初めは undefined）。now は秒。 */
export function steadyDir<T extends number>(st: FaceState<T> | undefined, want: T, walking: boolean, frame: number, now: number): FaceState<T> {
  if (!st) return { dir: want, want, since: now, frame };
  if (want !== st.want) {
    st.want = want;
    st.since = now;
  }
  const held = now - st.since;
  if (!walking) st.dir = want;
  else if (st.dir !== want && ((frame !== st.frame && held >= FACE_MIN) || held >= FACE_HOLD)) st.dir = want;
  st.frame = frame;
  return st;
}

/** 描く物ごとに、描く向きを覚えておく（物が消えれば一緒に消える）。 */
export class SteadyFacing {
  private states = new WeakMap<object, FaceState<number>>();
  /** ドット絵の 4 方向。 */
  dir(owner: object, want: Dir, walking: boolean, frame: number, now: number): Dir {
    return this.step(owner, want, walking, frame, now) as Dir;
  }
  /** 積み重ねの立体の 16 方向（ワールドの角度の番号 0..15）。同じ物を 4 方向と 16 方向で混ぜて呼ばない。 */
  step(owner: object, want: number, walking: boolean, frame: number, now: number): number {
    const st = steadyDir(this.states.get(owner), want, walking, frame, now);
    this.states.set(owner, st);
    return st.dir;
  }
}
