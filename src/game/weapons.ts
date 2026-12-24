// 武器の系統ごとの通常攻撃。初段はどれも入力から 0.12 秒より前に当たる（設計書「戦い」）。
import type { Family, Wound } from './types';

export interface Swing {
  /** 入力から当たるまで・当たってから次へ続けられるまで・動作の終わりまでの秒。 */
  wind: number;
  next: number;
  end: number;
  mult: number;
  shape: 'arc' | 'line' | 'circle' | 'shot';
  reach: number;
  /** 弧の広さ・線の半幅。circle は前へ置く距離。 */
  w: number;
  lunge: number;
  push: number;
  poise: number;
  stop: number;
  pose: string;
  n?: number;
}
export interface Weapon { type: Wound; swings: readonly Swing[]; look: 'sword' | 'spear' | 'stick'; range: number }

export const WEAPONS: Record<Family, Weapon> = {
  sword: { type: 'cut', look: 'sword', range: 40, swings: [
    { wind: 0.083, next: 0.13, end: 0.36, mult: 1, shape: 'arc', reach: 42, w: 2.1, lunge: 95, push: 60, poise: 10, stop: 2, pose: 'attack' },
    { wind: 0.083, next: 0.13, end: 0.36, mult: 1.05, shape: 'arc', reach: 42, w: 2.1, lunge: 95, push: 60, poise: 10, stop: 2, pose: 'attack2' },
    { wind: 0.133, next: 0.2, end: 0.46, mult: 1.7, shape: 'arc', reach: 48, w: 2.8, lunge: 170, push: 150, poise: 26, stop: 4, pose: 'attack3' },
  ] },
  great: { type: 'cut', look: 'sword', range: 52, swings: [
    { wind: 0.117, next: 0.3, end: 0.55, mult: 1.9, shape: 'arc', reach: 54, w: 2.5, lunge: 120, push: 130, poise: 24, stop: 4, pose: 'attack' },
    { wind: 0.133, next: 0.3, end: 0.58, mult: 2, shape: 'arc', reach: 54, w: 2.7, lunge: 120, push: 130, poise: 24, stop: 4, pose: 'attack2' },
    { wind: 0.217, next: 0.33, end: 0.7, mult: 3.3, shape: 'circle', reach: 40, w: 32, lunge: 190, push: 240, poise: 55, stop: 6, pose: 'attack3' },
  ] },
  spear: { type: 'pierce', look: 'spear', range: 62, swings: [
    { wind: 0.083, next: 0.13, end: 0.34, mult: 1, shape: 'line', reach: 66, w: 8, lunge: 60, push: 45, poise: 8, stop: 2, pose: 'attack' },
    { wind: 0.083, next: 0.13, end: 0.34, mult: 1, shape: 'line', reach: 66, w: 8, lunge: 60, push: 45, poise: 8, stop: 2, pose: 'attack2' },
    { wind: 0.133, next: 0.2, end: 0.46, mult: 1.8, shape: 'line', reach: 84, w: 11, lunge: 300, push: 190, poise: 24, stop: 4, pose: 'attack3' },
  ] },
  mace: { type: 'blunt', look: 'stick', range: 38, swings: [
    { wind: 0.1, next: 0.17, end: 0.42, mult: 1.2, shape: 'arc', reach: 40, w: 2, lunge: 100, push: 80, poise: 24, stop: 3, pose: 'attack' },
    { wind: 0.1, next: 0.17, end: 0.42, mult: 1.25, shape: 'arc', reach: 40, w: 2, lunge: 100, push: 80, poise: 24, stop: 3, pose: 'attack2' },
    { wind: 0.183, next: 0.24, end: 0.56, mult: 2.2, shape: 'circle', reach: 42, w: 20, lunge: 150, push: 200, poise: 60, stop: 5, pose: 'attack3' },
  ] },
  bow: { type: 'pierce', look: 'sword', range: 330, swings: [
    { wind: 0.1, next: 0.2, end: 0.4, mult: 1.05, shape: 'shot', reach: 420, w: 0, lunge: 0, push: 60, poise: 8, stop: 2, pose: 'shoot' },
    { wind: 0.1, next: 0.2, end: 0.4, mult: 1.05, shape: 'shot', reach: 420, w: 0, lunge: 0, push: 60, poise: 8, stop: 2, pose: 'shoot' },
    { wind: 0.133, next: 0.3, end: 0.5, mult: 1.1, shape: 'shot', reach: 420, w: 0.12, lunge: 0, push: 90, poise: 12, stop: 2, pose: 'shoot', n: 2 },
  ] },
  rite: { type: 'holy', look: 'stick', range: 230, swings: [
    { wind: 0.1, next: 0.18, end: 0.4, mult: 0.95, shape: 'shot', reach: 270, w: 0, lunge: 0, push: 50, poise: 8, stop: 1, pose: 'cast' },
    { wind: 0.1, next: 0.18, end: 0.4, mult: 0.95, shape: 'shot', reach: 270, w: 0, lunge: 0, push: 50, poise: 8, stop: 1, pose: 'cast' },
    { wind: 0.133, next: 0.25, end: 0.5, mult: 1.5, shape: 'circle', reach: 58, w: 0, lunge: 0, push: 170, poise: 24, stop: 3, pose: 'cast2' },
  ] },
};
export const FAMILIES = Object.keys(WEAPONS) as Family[];
