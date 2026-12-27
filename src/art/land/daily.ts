// 小屋や仕事場で手を触れた物。木口、金具、裂けた革まで地面と同じ光を受ける。
import { grain, line, rope, VoxelModel, col, hh, disc, wheel, RED, CREAM, BLUE, DARK, WOOD, IRON, GREY, BRONZE, BONE, PALE, RUST, ROPE, type V3, type Col } from './parts';

export { VoxelModel, disc, line, rope, wheel, hh, col, type V3, type Col };
export const wood = grain(WOOD, 'z'), board = grain(WOOD, 'x', 12), dark = grain(DARK, 'y');
export const brass = col(BRONZE), iron = col(IRON, 0.11), white = col(PALE), bone = col(BONE), leather = col(RUST, 0.18), grey = col(GREY);
export const red = col(RED), blue = col(BLUE), flax = col(ROPE), paper = col(CREAM);
export const ink = 0x261e19, gold = 0xbf9444;
export function step(m: VoxelModel, x: number, y: number, w: number, d: number, z: number, paint = board) {
  for (const i of [x + 1, x + w - 2]) for (const j of [y + 1, y + d - 2]) {
    m.box(i, j, 0, i + 1, j + 1, z, dark); m.put(i, j, z + 1, 0x322d27);
  }
  m.box(x, y, z - 1, x + w, y + d, z, paint);
  for (let v = 4; v < d; v += 4) m.box(x, y + v, z, x + w, y + v, z, dark);
}

export function ladder(m: VoxelModel, x: number, y: number, z: number, base: number, depth: number, w: number) {
  for (const a of [x, x + w]) line(m, [[a, y + depth, base], [a, y, z]], 0.98, wood);
  for (let i = base + 2; i < z; i += 4) {
    const v = Math.round(y + depth * (1 - (i - base) / (z - base)));
    m.box(x, v, i, x + w, v, i, board);
    for (const u of [x, x + w]) m.put(u, v + 1, i, 0x302722);
  }
}

export function vessel(m: VoxelModel, x: number, y: number, z: number, r: number, d: number, face: Col, contents = 0) {
  for (let i = 0; i <= d; i++) {
    const w = r * (0.68 + Math.min(0.32, i * 0.75 / d));
    m.cyl(x, y, z + i, z + i, w, face);
    if (i) m.cyl(x, y, z + i, z + i, w - 1.1, i < d ? contents : 0);
  }
}

export function boot(m: VoxelModel, x: number, y: number, side: number, face = dark) {
  m.box(x, y, 0, x + 1, y + 3 * side, 0, 0x211f1b);
  m.box(x, Math.min(y, y + 3 * side), 1, x + 1, Math.max(y, y + 3 * side), 1, face);
  m.box(x, y, 2, x + 1, y + 1, 3, face);
  m.put(x + 1, y, 2, 0x987740);
}

export function flameCup(m: VoxelModel, x: number, y: number, z: number) {
  m.cyl(x, y, z, z + 1, 1.6, iron);
  m.cyl(x, y, z + 1, z + 2, 1.2, 0xec842c);
  m.put(x, y, z + 3, 0xffdc88); m.light(x, y, z + 3, 5);
}

export function loop(m: VoxelModel, x: number, y: number, z: number, r: number, c = brass) {
  disc(m, [x, y, z], r, [0, 1, 0], (u, v, d) => d * r >= r - 1.12 ? c(x + Math.round(u * r), y, z + Math.round(v * r)) : 0);
}
