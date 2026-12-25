// 聖都の物（cityhold・cityset）で共に使う素材と小さな部品。白い石灰石、煤けた鉄、褪せた金、書き付けの紙、白い木札。
import { VoxelModel, pick, shade, withMat, MAT } from '../../render/voxel';
import { C, hh, jit, mix, vn } from '../models';

type Col = (x: number, y: number, z: number) => number;
const PAPER = [0xb3a988, 0xa79c7b, 0xbdb394, 0x9b9072], TAG = [0xb8a678, 0xa99769, 0xc2b185], INK = 0x2a2622, WAX = [0xc6bda2, 0xb8ae92, 0xd0c8ae], LINEN = [0xb0a894, 0xa49c88, 0xbab29e, 0x979080];
export const VOID = 0x0f0d0c;
/** 積んだ白い石。目地は薄く、下ほど苔と泥、上から雨の筋。 */
export const stone = (s: number, dark = false, course = 3): Col => (x, y, z) => { const row = Math.floor(z / course), k = Math.floor((x + y + row * 3) / 6); let c = pick(dark ? C.paleDark : C.pale, k, row, s); if (z % course === 0 || (x + y + row * 3) % 6 === 0) c = shade(c, 0.88); if (vn(x, y, z * 0.35, 3, s + 5) > 0.7) c = shade(c, 0.8); if (z < 4 && vn(x, y, z, 3, s) > 0.52 + z * 0.08) c = mix(c, pick(C.moss, x, y, z), 0.6); return withMat(jit(c, x, y, z, 0.045, s), MAT.stone); };
/** 一枚の石（目地のない、彫り物の石）。 */
export const slab = (s: number, k = 1): Col => (x, y, z) => { let c = shade(pick(C.pale, x >> 2, y, (z >> 2) + s), k); if (vn(x, y, z, 4, s) > 0.66) c = shade(c, 0.84); if (z < 5 && vn(x, y, z, 3, s + 2) > 0.5 + z * 0.07) c = mix(c, pick(C.moss, x, y, z), 0.55); return jit(c, x, y, z, 0.04, s); };
export const paper: Col = (x, y, z) => jit(pick(PAPER, x >> 1, y >> 1, z >> 1), x, y, z, 0.05);
export const wax: Col = (x, y, z) => jit(pick(WAX, x, y, z), x, y, z, 0.05);
export const linen: Col = (x, y, z) => jit(shade(pick(LINEN, x >> 1, y >> 1, z >> 2), (x + (z >> 2)) % 4 === 0 ? 0.84 : 1), x, y, z, 0.04);
export const gilt: Col = (x, y, z) => (hh(x, y, z, 6) < 0.16 ? jit(C.bronze, x, y, z, 0.1) : jit(shade(C.gold, 0.92 + hh(x >> 1, y >> 1, z >> 1, 3) * 0.4), x, y, z, 0.05));
export const iron: Col = (x, y, z) => jit(hh(x, y, z, 5) < 0.2 ? mix(C.iron, C.rust, 0.6) : shade(C.iron, 1.25), x, y, z, 0.08);
export const oak = (s = 0, pal: readonly number[] = C.wood): Col => (x, y, z) => jit(shade(pick(pal as number[], (x + y) >> 1, 0, s), hh(x + y, z >> 2, s, 4) < 0.2 ? 0.82 : 1), x, y, z, 0.05);
export const cloth = (c: number): Col => (x, y, z) => jit(shade(c, (x + y + (z >> 3)) % 4 === 0 ? 0.78 : (x + y) % 4 === 2 ? 1.12 : 1), x, y, z, 0.05);
export const bone: Col = (x, y, z) => jit(shade(C.bone, 1.12), x, y, z, 0.08);

/** 書き付け：壁や板に留めた紙。字は二行おきの墨の筋。 */
export function sheet(m: VoxelModel, x0: number, y: number, z0: number, w: number, h: number, s = 0): void { for (let x = 0; x < w; x++) for (let z = 0; z < h; z++) { if ((z === 0 || x === w - 1) && hh(x0 + x, y, z0 + z, s) < 0.24) continue; m.put(x0 + x, y, z0 + z, z % 2 && x && x < w - 1 && hh(x0 + x, y, z0 + z, s + 1) < 0.72 ? INK : paper(x0 + x, y, z0 + z)); } }
/** くじの札：縦の白木に、墨の一筆。blank は、字のない札。 */
export function tag(m: VoxelModel, x: number, y: number, z: number, blank = false): void { for (let i = 0; i < 3; i++) m.put(x, y, z - i, !blank && i === 1 ? INK : jit(pick(TAG, x, y, z), x, y, z - i, 0.05)); }
/** 燃え残りの蝋燭。lit なら小さな火と灯り。 */
export function candle(m: VoxelModel, x: number, y: number, z: number, h: number, lit = false): void { for (let i = 0; i < h; i++) m.put(x, y, z + i, wax(x, y, z + i)); if (hh(x, y, z, 8) < 0.5) m.put(x + (hh(x, y, z, 9) < 0.5 ? 1 : -1), y, z, wax(x + 1, y, z)); m.put(x, y, z + h, lit ? 0xe8a040 : 0x2a2622); if (lit) m.light(x, y, z + h, 34); }
/** 頭骨。向きは手前（+y）。 */
export function skull(m: VoxelModel, x: number, y: number, z: number): void { for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { m.put(x + i, y, z + k, k === 1 && i !== 1 ? VOID : k === 0 && i === 1 ? shade(C.bone, 0.6) : bone(x + i, y, z + k)); m.put(x + i, y - 1, z + k, bone(x + i, y - 1, z + k)); } }
/** 地に散る欠片。低いまま（歩いて越えられる高さ）に置く。 */
export function litter(m: VoxelModel, cx: number, cy: number, rx: number, ry: number, n: number, s: number, col: Col, top = 2): void { for (let i = 0; i < n; i++) { const a = hh(i, 1, 0, s) * 6.283, d = Math.sqrt(hh(i, 2, 0, s)), x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, w = 1 + Math.floor(hh(i, 3, 0, s) * 3), h = Math.floor(hh(i, 4, 0, s) * (top + 0.9) * (1.1 - d * 0.6)); m.box(x, y, 0, x + w, y + 1 + (i % 2), Math.min(top, h), col); } }
