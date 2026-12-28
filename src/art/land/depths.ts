// 地下に置き去りにされた道具。手を出す前に危険と中身を読めるようにする。
import { VoxelModel, board, bone, brass, dark, flax, grey, hh, iron, paper, red, rope, vessel, wood } from './daily';

// 桶には水、戸には鎖。吊り縄を掛けた房、盾を押し付けた房、飲み水を受け取らなかった二人の房。
function cell(ward: 'rope' | 'guard' | 'dry', open: boolean) {
  const m = new VoxelModel(54, 38, 41);
  m.box(4, 9, 0, 49, 19, 1, grey);
  for (const x of [4, 43]) {
    for (let z = 0; z < 35; z += 4) {
      const r = z % 8 === 0 ? 1 : 0;
      m.box(x - r, 7 - r, z, x + 6 + r, 15 + r, z + 3, grey);
      m.box(x, 15, z, x + 6, 15, z, dark);
    }
    for (const z of [5, 29]) m.box(x - 1, 6, z, x + 7, 17, z + 2, iron);
  }
  m.box(2, 6, 35, 51, 15, 39, board);
  // 二枚の扉は外へ開く。錠前が付いている方と蝶番の位置を合わせる。
  for (const s of [-1, 1]) {
    const x = 26 + s * 15, dx = open ? -s * 5 : -s * 14, dy = open ? 16 : 0;
    for (const z of [3, 17, 31]) {
      m.beam([x, 13, z], [x + dx, 13 + dy, z], 1.55, iron);
      m.ell(x, 13, z, 2.4, 2.3, 2, brass);
    }
    for (let i = 0; i < 5; i++) {
      const bx = x + dx * i / 4, by = 13 + dy * i / 4;
      m.beam([bx, by, 1], [bx, by, 33], i === 4 ? 1.34 : 0.84, iron);
    }
    if (open) m.beam([x, 17, 17], [x + dx, 29, 12], 0.9, brass);
    if (ward === 'dry') {
      const hand = 26 + 9 * s;
      if (!open) {
        m.beam([hand, 4, 10], [hand, 14, 22 + s * 3], 1.34, bone);
        for (let i = -2; i < 2; i++) m.beam([hand + i, 12, 23 + s * 3], [hand + i * 0.7, 16, 21 + s * 3], 0.56, paper);
      }
      for (let i = 0; i < 9; i++) {
        const y = open ? 18 + i * 1.7 : 16 + i;
        m.ell(26 + s * (16 - 0.76 * i), y, open ? 1 : 12 - i * 1.31, 0.93, 1.53, i % 2 ? 1.37 : 0.63, iron);
      }
    }
  }
  if (!open) {
    m.box(23, 15, 13, 29, 17, 18, brass);
    m.box(26, 17, 15, 26, 17, 17, 0x131111);
  } else m.box(29, 22, 0, 34, 26, 1, brass);
  if (ward !== 'dry') {
    const x = ward === 'guard' ? 11 : 42;
    vessel(m, x, 30, 1, 5.7, 9, wood, 0x3d8691);
    m.cyl(x, 30, 8, 8, 5.58, iron);
    m.cyl(x, 30, 9, 9, 4.76, 0x528696);
    m.box(x - 3, 29, 10, x, 29, 10, 0xa9c5bf);
    if (open) for (let j = 0; j < 24; j++) {
      const u = 18 + 19 * hh(j, 1, x, 7), v = 19 + 14 * hh(j, 5, x, 5);
      m.ell(u, v, 0, 2, 1.35, 0.51, 0x263d41);
    }
  }
  if (ward === 'guard') {
    for (let i = -7; i <= 7; i++) {
      const x = 35 + i, v = 22 + 0.055 * i * i;
      m.beam([x, v, 1 + Math.abs(i) * 0.46], [x, v - 3, 24 - Math.abs(i) * 0.48], 0.87, Math.abs(i) === 7 ? iron : i % 5 ? red : wood);
    }
    m.ell(35, 21, 14, 3.2, 1.97, 3.23, brass);
    m.box(31, 21, 19, 39, 22, 19, paper);
  } else if (ward === 'rope') {
    rope(m, [12, 11, 37], [17, 19, 27], 2);
    for (let i = 0; i < 32; i++) m.ell(17 + 4 * Math.cos(i * 0.2), 19, 19 + 8 * Math.sin(i * 0.2), 0.91, 0.92, 1.15, flax);
    m.cyl(17, 19, 24, 29, 1.88, flax);
  }
  return m;
}

export const LOWER = {
  halter: () => cell('rope', false), loose: () => cell('rope', true),
  shielded: () => cell('guard', false), unlocked: () => cell('guard', true),
  thirst: () => cell('dry', false), freed: () => cell('dry', true),
};
