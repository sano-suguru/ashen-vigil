// 人の住む家の窓の灯り方。夜の進みから、表の部屋とほかの部屋の窓の明るさと、戸口の光を狭める割合を決める。
// 窓が一晩じゅう同じ姿だと、夜の更け方も、どの家に人がいるかも見えない。
import { clamp } from '../core/math';

/**
 * arc は dayArc（昼か夜かと、その中の進み 0..1）、dk はその時の暗さ（嵐を足す前）。
 * front は表の部屋（夜明けまで）、side はほかの部屋（夜半まで）の窓の明るさ。dimDoor は戸口の光の輪を狭める割合（0..1）。
 */
export function homeWindowLight(arc: { night: boolean; at: number }, dk: number): { front: number; side: number; dimDoor: number } {
  // 夜半を過ぎた（昼は正午まで、その続き）。
  const late = arc.night ? clamp((arc.at - 0.36) / 0.18, 0, 1) : arc.at < 0.5 ? 1 : 0;
  // 嵐で昼も暗い日は、戸口の光の範囲が正午に急に広がらないよう夜明けに戻す。
  const dimDoor = late * Math.min(1, dk / 0.6);
  // 明け方（夜の終わりから、昼は正午まで）。表の部屋の灯はここで弱まる。
  const dawn = arc.night ? clamp((arc.at - 0.8) / 0.2, 0, 1) : arc.at < 0.5 ? 1 : 0;
  return { front: dk * (1 - 0.4 * dawn), side: dk * (1 - late), dimDoor };
}
