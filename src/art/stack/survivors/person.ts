import { add, lerp3, Part, ramp, type Model, type V3 } from '../kit';
import { dress, type Ctx, type Rig } from '../resident';
import type { Look } from '../resmats';

/** 先頭は休む長さ。道具を持ち上げる時間と手を離す間を、仕事ごとに変える。 */
export interface Person {
  look: Look;
  beats: readonly number[];
  offset: number;
  facing?: number;
  draw: (f: number, breathe: number) => Model;
}

export function body(job: Look['job'], sex: Look['sex'], hair: number, cloth: number, skin = 1, age: Look['age'] = 'adult'): Look {
  return { job, sex, age, hair, cloth, skin };
}

export function gesture(person: Person, time: number): number {
  const beats = person.beats;
  let t = (time + person.offset) % beats.reduce((a, b) => a + b);
  if (t < beats[0]) return Math.floor(t / 0.91) % 2 ? -1 : 0;
  for (let f = 0; f < beats.length; f++) {
    if (t < beats[f]) return f;
    t -= beats[f];
  }
  return 0;
}

export function pose(look: Look, bob: number, handR: V3, handL: V3, changes: Partial<Rig> = {}): Ctx {
  const g: Rig = {
    crouch: 0, stride: [0, 0], lift: [0, 0], lean: 0, twist: 0, bob: 0.33 * bob,
    handR, handL, tool: [0, 0, 1], bare: true, ...changes,
  };
  return dress(look, g, 1);
}

export const shift = (p: V3, x: number, y: number, z: number): V3 => add(p, [x, y, z]);
export const hand = (t: number, a: V3, b: V3): V3 => lerp3(a, b, t);

export function dye(m: Model, color: number, hi = 0.22, lo = 0.34): number {
  return m.mats.push({ r: ramp(color, hi, lo) }) - 1;
}

/** 掛け紐、鎖、裂いた布。細い所だけを残し、太い継ぎ目はほかの道具と同じ陰を落とす。 */
export function cord(m: Model, color: number, r: number, ...path: V3[]): void {
  for (let i = 1; i < path.length; i++) m.cap(Part.Extra, path[i - 1], path[i], r, color, r < 0.71);
}

export function neck(c: Ctx, color: number, fold: number, tail = 4): void {
  const { m, T, sho } = c;
  m.ell(Part.Body, T([0, 0, sho + 0.2]), c.fem ? 3.1 : 3.6, 2.38, 1.35, color);
  cord(m, fold, 0.76, T([-2.4, 0.6, sho + 0.68]), T([0, 2.3, sho - 0.72]), T([2, 1.5, sho + 0.41]));
  if (tail) m.cap(Part.Body, T([1.4, 1.9, sho]), T([1.7, 2.31, sho - tail]), 0.92, color);
}

export function band(m: Model, at: V3, rad: number, wide: number, color: number): void {
  m.disk(Part.Extra, at, [0, 0, 1], rad, wide, () => color);
}
