// 一振りの前後で別の敵を受け持つ構え。剣と盾は両肩を反対に送り、
// 両手武器は刃を止めず、軸足と腰から振り返る。
import { guardTurn } from '../../game/handling';
import type { Rig } from './warrior';
import type { V3 } from './kit';

export const BACKSWING = { lever: 6, rearGuard: 6, rearHigh: 6, rearEdge: 6, fellLeft: 6, fellRight: 6 };
export type Backswing = keyof typeof BACKSWING;

type Key = readonly [number, number, number, number, number, number];
const arms: Record<Backswing, readonly Key[]> = {
  // 右手の位置、刃の水平角と仰角、胸のねじり。
  lever: [ // 穂先を上げ、後ろ手を一気に引き抜く。足元の石突きは腰の後ろを通る。
    [-3,7,16,0.09,0.06,0.14],[-5,2,18,0.33,0.29,-0.19],
    [-6,-7,15,0.2,0.37,-0.82],[-6,-9,14,-0.18,0.31,-1.11],
    [-6,-3,17,-0.45,0.74,-0.78],[-6,0,16,-0.28,1.15,-0.31],
  ],
  rearGuard: [
    [3,4,13,1.7,-0.31,0.65], [1,7,15,0.91,-0.18,0.17],
    [-1,10,19,-0.05,0.14,-0.86], [-6,8,22,-0.81,0.36,-1.14],
    [-8,4,24,-1.36,0.65,-0.71], [-6,3,18,-0.91,0.74,-0.15],
  ],
  rearHigh: [
    [-7,-4,14,-2.21,-0.26,-0.54], [-8,3,14,-1.13,-0.22,-0.79],
    [0,9,14,0.55,0.01,-0.63], [4,8,15,1.26,0.21,-0.24],
    [5,5,21,1.89,0.47,0.7], [-2,5,21,0.89,0.66,0.14],
  ],
  rearEdge: [
    [-6,2,23,-0.83,0.34,0.01], [-9,-2,22,-1.69,0.19,0.34],
    [-6,-10,17,-2.73,-0.14,0.99], [-1,-10,16,-3.46,-0.25,1.15],
    [-6,-6,13,-2.31,-0.41,0.47], [-7,2,17,-1.19,0.52,-0.08],
  ],
  fellLeft: [
    [4,6,14,1.28,-0.41,0.92], [2,6,12,0.64,-0.15,0.62],
    [-2,7,15,0.16,0.02,0.14], [-3,6,18,-0.54,0.17,-0.34],
    [-6,3,21,-1.41,0.38,-0.78], [-5,4,18,-0.43,0.35,-0.29],
  ],
  fellRight: [
    [-6,4,22,-1.39,0.39,-0.89], [-4,6,22,-0.84,0.12,-0.61],
    [-1,6,18,-0.26,-0.11,-0.25], [3,5,14,0.49,-0.23,0.35],
    [4,3,12,1.49,-0.38,0.88], [-3,6,16,0.41,0.26,0.14],
  ],
};

export function backswing(g: Rig, pose: Backswing, f: number): void {
  const [x,y,z,yaw,pitch,twist] = arms[pose][f];
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch);
  g.handR = [x,y,z]; g.dir = [s*h,c*h,Math.sin(pitch)];
  g.edge = [c,-s,0]; g.twist = twist;
  if (pose === 'lever') {
    g.drop = [2.8,2,3.1,3.4,2.3,1.4][f];
    g.lean = [0.3,0.18,-0.16,-0.24,-0.06,0.05][f];
    g.sway = [2.4,1.4,1.9,2.7,1.5,0.6][f];
    g.footL = [2.8,[5,4.8,5.6,5.9,4,1.7][f],f === 4 ? 1.8 : 0];
    g.footR = [-3,[-3,-3,-3.7,-6,-4.8,-3][f],f === 2 ? 2.3 : 0];
    g.face = [0,1,0.04];
    return;
  }
  if (pose === 'fellLeft' || pose === 'fellRight') {
    const left = pose === 'fellLeft', k = left ? 1 : -1;
    g.drop = [2.1,3,3.7,3.3,2.7,1.2][f];
    g.lean = [0.18,0.13,0.27,0.18,-0.03,0.04][f];
    g.sway = [1.5,1.2,2,1.9,1.2,0.8][f];
    const pivot: V3 = [2.4*k, [3,1,-1,-2,0,2][f], f === 4 ? 1.6 : 0];
    const step: V3 = [-k*[3,5,4,3,3,3][f], [-2,0,3,4,1,-2][f], f === 1 ? 2.5 : 0];
    g.footL = left ? pivot : step; g.footR = left ? step : pivot;
    return;
  }
  const edge = pose === 'rearEdge';
  g.drop = [1,1.6,3.5,3.3,2.4,1.2][f];
  g.lean = [0.05,0.11,0.07,0.06,0.12,0.04][f];
  g.sway = [0.6,1.4,2.8,2.4,1.4,0.7][f];
  const stance = [1.6,3.4,5.3,5.3,4.6,3][f];
  g.footR = [-3,edge ? -stance : stance,!edge && f === 1 ? 1.3 : 0];
  g.footL = [3,edge ? stance : -stance,edge && f === 1 ? 1.3 : 0];
  if (edge) {
    g.handL = [2,[4,7,12,11,7,5][f],18]; g.face = [0,1,0.06];
  } else {
    const a = guardTurn(f);
    g.handL = [[4,8,3,3,9,5][f],[5,1,-12,-11,-1,4][f],[18,19,17,16,16,17][f]];
    g.face = [-Math.sin(a),Math.cos(a),0.06];
  }
}
