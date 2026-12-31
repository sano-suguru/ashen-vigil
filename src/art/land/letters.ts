// 手記に残る物の材料。画面上の糊の照りや刃先は残し、木と地の明るさは周りの道具に揃える。
import type { ColorFn, VoxelModel } from '../../render/voxel';
import { BLUE, BRONZE, BURNT, CREAM, DARK, GREY, RED, RUST, SLATE, STRAW, VERDI, WOOD, col, grain } from './parts';

export type Carve = (m: VoxelModel) => void;
export const ash = col(BURNT), coal = 0x231e1c, iron = col([0x5a5a59, 0x45494b, 0x656565]), rust = col(RUST);
export const oak = grain(WOOD, 'x'), leg = grain(WOOD, 'z'), pine = grain([0x94724b, 0x775a3e, 0x805d39], 'x');
export const end = grain(WOOD, 'y'), old = grain(DARK, 'x'), rock = col(GREY), flint = col(SLATE);
export const rags = col(BLUE), cord = col(STRAW), gore = col(RED), leaf = col(VERDI);
export const bronze = col(BRONZE), gold = 0xd2aa65, edge = 0xb2b7b2, wax = 0xa73424, ink = 0x594335;
export const ivory = col(CREAM), vellum = col([0xcac09c, 0xd8c9aa, 0xd2c198], 0.04);
export const linen = col([0xbfc3bd, 0xaeb7b7, 0xd4d4c7], 0.05);

/** 板を張った台。短辺は貫でつなぐ。 */
export function trestle(m: VoxelModel, x: number, y: number, w: number, d: number, z: number) {
  for (const u of [x + 1, x + w - 3]) {
    for (const v of [y + 1, y + d - 3]) m.box(u, v, 0, u + 1, v + 1, z - 1, leg);
    m.box(u, y + 1, z >> 2, u + 1, y + d - 2, (z >> 2) + 1, old);
  }
  m.box(x, y, z - 1, x + w - 1, y + d - 1, z, oak);
  for (let j = 3; j < d; j += 4) m.box(x, y + j, z, x + w - 1, y + j, z, old);
}

/** 伏せた一枚紙。端を巻き、帳面なら中央を綴じる。 */
export function page(m: VoxelModel, x: number, y: number, z: number, w: number, d: number, seal = false) {
  m.box(x, y, z, x + w - 1, y + d - 1, z, vellum);
  for (let i = 1; i < d - 1; i += 2) m.box(x + 1, y + i, z, x + w - 2 - (i * 5 % 3), y + i, z, i === 1 ? 0x8e452d : ink);
  m.box(x, y, z + 1, x + 2, y, z + 1, ivory);
  if (seal) m.cyl(x + w - 2, y + d - 2, z, z + 1, 1.3, wax);
}
export function ledger(m: VoxelModel, x: number, y: number, z: number, cover = gore) {
  m.box(x, y, z, x + 14, y + 10, z, cover);
  m.box(x + 1, y + 1, z + 1, x + 13, y + 9, z + 1, ivory);
  for (const i of [1, 8]) page(m, x + i, y + 1, z + 2, 6, 9);
  m.box(x + 7, y, z + 1, x + 7, y + 11, z + 1, cover);
}

/** 結び目を除いて太さの揃った輪。 */
export function loop(m: VoxelModel, x: number, y: number, z: number, rx: number, ry = rx, paint: ColorFn = cord, width = 0.5) {
  for (let i = 0; i < 32; i++) {
    const t = Math.PI / 16 * i, u = Math.PI / 16 * (i + 1);
    m.beam([x + Math.cos(t) * rx, y + Math.sin(t) * ry, z], [x + Math.cos(u) * rx, y + Math.sin(u) * ry, z], width, paint);
  }
}
