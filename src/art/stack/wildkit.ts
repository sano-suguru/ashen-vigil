import { Model, Part, hsh, lerp3, ramp, type Mat, type V3 } from './kit';
import type { BossPose, BossArt } from './boss/body';

/** 同じ街道で拾える素材。刃の青錆、古金、乾いた藁は、燻んだ胴から分けて読む。 */
export const enum Dye {
  Pit = 1, Char, Grey, Steel, Edge, Rust, Iron, Ochre, Flax, Straw, Bone, Marrow, Leather, Oak, Sap,
  Hide, Mange, Skin, Wound, Blood, Rag, Pilgrim, Wax, Gilt, Turquoise, Moss, Bladder, Wick, Eye, Wisp, Coal,
}
const tones = [
  0, 0x1c161a, 0x342e34, 0x6c6463, 0x817f83, 0xc7c7bc, 0x90432a, 0x484453, 0xb48238, 0xba9c67, 0xe5c777,
  0xcdbfa6, 0x968469, 0x603a27, 0x6d4d38, 0xa37950, 0x877260, 0x574136, 0x8c8372, 0xba6250, 0x742925,
  0x514834, 0x5e2942, 0xe0cca2, 0xc08c38, 0x497673, 0x667044, 0xb3b963, 0xf9bc4c, 0xff8d41, 0x96ead5, 0xffd47a,
];
export const WILD_MATS: Mat[] = tones.map((c, i) => ({
  r: ramp(c, i === Dye.Steel || i === Dye.Gilt || i === Dye.Edge ? 0.46 : 0.23, 0.33),
  ...(i >= Dye.Wick ? { glow: true, flat: c } : {}),
}));
export const B = Part.Body, H = Part.Head, E = Part.Extra, R = Part.ItemR, L = Part.ItemL;
export const limb = (side: number, lower = false) => lower
  ? side < 0 ? Part.LegR : Part.LegL : side < 0 ? Part.ArmR : Part.ArmL;
export type Pose = BossPose;
export const beat = (p: Pose, f: number) => p === 'walk' || p === 'run' ? (f * Math.PI / 2) : 0;
export const action = (p: Pose, f: number) => p === 'idle' || p === 'walk' || p === 'down' || p === 'stagger' || p === 'run' ? 0 : [0.24, 1, -0.86, -0.38][f];
export type Motion = Pose | [Pose, number];
export const animal = (r: number, half: number, height: number, motions: Motion[], make: BossArt['make'], collapse = 1): BossArt => ({
  r, half, height, mats: WILD_MATS, make, n: { walk: 4, stagger: 2, down: collapse, ...Object.fromEntries(motions.map((k) => typeof k === 'string' ? [k, 4] : k)) },
});
export const mottled = (a: Dye, b: Dye, rough = 0.26) => (x: number, y: number, z: number) => hsh(x, y, z) < rough ? b : a;
export function taper(m: Model, part: Part, a: V3, b: V3, r: number, tip: number, c: Dye) {
  for (let i = 0; i < 5; i++) {
    const t = i / 5, u = (i + 1) / 5;
    m.cap(part, lerp3(a, b, t), lerp3(a, b, u), r + (tip - r) * u, c, true);
  }
}
/** 鎖は横から見ても輪が連なるよう、一つずつ向きを変える。 */
export function links(m: Model, part: Part, a: V3, b: V3, slack: number, metal = Dye.Steel) {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2.1));
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const p = lerp3(a, b, i / n);
    p[2] -= Math.sin(i / n * Math.PI) * slack;
    m.cap(part, prev, p, 0.55, i % 2 ? metal : Dye.Iron, true);
    if (i % 2) {
      const mid = lerp3(prev, p, 0.5);
      m.ell(part, mid, 1, 0.73, 0.87, metal);
    }
    prev = p;
  }
}
export function eye(m: Model, x: number, y: number, z: number, side: number, mat = Dye.Eye) {
  m.ell(H, [x, y, z], 0.94, 1.08, 0.9, Dye.Pit);
  m.feature([x + side * 0.38, y + 0.72, z], [side * 0.45, 0.75, 0.24], mat);
}
export function buckle(m: Model, part: Part, a: V3, radius: number) {
  m.disk(part, a, [0, 1, 0.2], radius, 1.2, (_x, _y, _z, d) => d > 0.71 ? Dye.Gilt : Dye.Blood);
  m.feature([a[0], a[1] + 0.72, a[2]], [0, 1, 0.2], Dye.Eye);
}
