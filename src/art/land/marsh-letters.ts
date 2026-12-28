// 沼。水際の物は裾まで染みを上げる。履き物は干し方と向き、同じ窯仕事でも塩と炭を区別する。
import type { VoxelModel } from '../../render/voxel';
import { ASHY, BLACKWATER, BOG, REED, SLIME, col, grain, line, rope, sheaf } from './parts';
import { ash, bronze, coal, cord, edge, flint, gold, gore, ink, iron, ivory, leaf, leg, linen, loop, oak, old, page, pine, rock, rust, vellum, wax, type Carve } from './letters';

const wet = grain(BOG, 'z'), weed = col(SLIME), water = col(BLACKWATER);

function boot(m: VoxelModel, x: number, y: number, sign: number, h: number, soaked = false) {
  const skin = soaked ? wet : leg;
  m.box(x - 2, y - 2, 0, x + 2, y + 2, h, skin);
  m.box(x - 2, y - 2, h - 1, x + 2, y + 2, h, soaked ? weed : rust);
  m.box(x - 1, y - 1, h, x + 1, y + 1, h, coal);
  m.ell(x, y + 3 * sign, 1.5, 2.35, 4.3, 2.1, skin);
  m.ell(x, y + 2 * sign, 0, 2.6, 5, 0.83, ash);
}

export const MARSH_LETTERS = {
  'eel-rope'(m) {
    // 杭を一回りし、葦から水に落ちるまでに縄のほとんどが結び目で埋まる。
    m.ell(16, 11, 0, 15, 9, 1, water);
    for (const [x, y, z] of [[6, 13, 17], [23, 7, 10]]) {
      m.cyl(x, y, 0, z, 2.3, wet);
      m.cyl(x, y, z, z, 2, pine);
      for (let k = 0; k < 3; k++) loop(m, x, y, z - 3 - k, 3, 3, cord, 0.78);
    }
    line(m, [[7, 16, 14], [16, 14, 8], [23, 10, 7], [26, 9, 7], [24, 19, 1], [20, 21, 1]], 0.81, ivory);
    for (const [x, y, z] of [[10, 15, 12], [15, 14, 9], [18, 13, 8], [21, 12, 7], [25, 12, 5], [25, 15, 4], [24, 17, 2], [23, 20, 1]]) m.ell(x, y, z, 1.64, 1.57, 1.5, cord);
    sheaf(m, [9, 6, 0], [15, 5, 10], 2.6, REED, SLIME);
  },
  'eel-meal'(m) {
    for (const x of [7, 24]) m.box(x, 7, 0, x + 1, 10, 17, wet);
    m.box(4, 10, 6, 27, 12, 17, old);
    for (let z = 8; z <= 16; z += 3) m.box(6, 12, z, 16 - z % 4, 12, z, ivory);
    line(m, [[20, 13, 8], [25, 13, 10], [19, 13, 13], [24, 13, 15]], 0.76, leaf);
    m.beam([19, 14, 8], [24, 14, 15], 0.77, wax);
    m.box(5, 14, 0, 17, 20, 1, pine);
    m.beam([9, 15, 1], [11, 18, 6], 0.78, iron);
    m.box(10, 16, 4, 11, 18, 7, edge);
    m.box(11, 18, 7, 12, 21, 8, leg);
    m.cyl(22, 16, 0, 2, 3.3, rust);
    m.cyl(22, 16, 2, 2, 2.3, coal);
  },
  'sunk-post'(m) {
    m.ell(17, 12, 0, 14.4, 10, 0.75, water);
    for (const y of [9, 17]) m.beam([14, y, 0], [30, y + 1, 0], 1, wet);
    m.beam([14, 10, 0], [9, 8, 20], 1.85, wet);
    for (let i = 0; i < 6; i++) {
      m.beam([4, 10, 14 + i], [21, 13, 4 + i], 0.95, pine);
      m.beam([19 + i, 13, 2 + i], [25, 13, 4], 1.1, pine);
    }
    m.beam([11, 13, 13], [21, 14, 7], 0.58, coal);
    line(m, [[18, 14, 7], [21, 14, 7], [20, 14, 10]], 0.54, ash);
    m.ell(13, 11, 1, 6, 4, 2, weed);
    sheaf(m, [6, 14, 0], [3, 17, 7], 1.9, REED, SLIME);
  },
  'sunk-boots'(m) {
    for (let i = 0; i < 4; i++) {
      m.box(2, 4 + i * 4, 0, 20, 6 + i * 4, 0, wet);
      const x = 5 + i * 4;
      m.ell(x, 12, 1.5, 1.9, 5.4, 2, i < 2 ? rust : oak);
      m.ell(x, 11, 3, 1.9, 3, 1, old);
      sheaf(m, [x, 11, 3], [x, 6, 7 + i % 2], 1.2, REED, REED);
    }
    m.ell(24, 10, 0, 7, 9, 0.8, water);
    boot(m, 22, 14, -1, 10, true);
    boot(m, 28, 15, -1, 10, true);
    m.box(20, 13, 8, 20, 15, 8, bronze);
  },
  'sing-wall'(m) {
    for (let x = 3; x <= 28; x++) {
      const h = Math.round(16 + Math.sin(x / 6) * 3.7 + (x % 6) / 2);
      const y = 13 - Math.round(3 * Math.sin(x / 10));
      m.box(x, y - 4, 0, x, y, h, flint);
      m.box(x, y, 0, x, y, 3 + x % 2, weed);
      for (let i = 0; i < 2; i++) {
        const z = i * 5 + 6;
        if (x > 24 || x < 6) continue;
        m.put(x, y, z, coal);
        if (x < 21 && x % 3 === 0) {
          const dz = [1, 2, -1, 1, 0][(x / 3) % 5];
          m.box(x - 1, y, z + dz, x, y, z + dz, ivory);
          m.put(x, y, z + dz + 1, edge);
        }
      }
    }
    m.ell(17, 12, 0, 11, 7, 1, water);
    m.ell(22, 14, 1, 4, 2.5, 1.6, rock);
  },
  'sing-boy'(m) {
    // 水位を刻んだ石の下で、持ち主のいない襟が浮く。
    m.ell(16, 12, 0, 14, 9, 1, water);
    m.ell(14, 8, 6, 9, 6, 10, flint);
    m.box(5, 10, 2, 23, 14, 15, 0);
    m.box(8, 9, 4, 20, 9, 12, rock);
    for (let z = 3; z < 14; z += 3) m.box(8, 9, z, z === 9 ? 19 : 10, 9, z, linen);
    for (let i = 0; i < 8; i++) m.box(11 + i, 9, 6 + i % 2, 11 + i, 9, 7, ivory);
    m.ell(20, 16, 1.5, 7, 4, 1.1, gore);
    loop(m, 19, 15, 3, 3, 2.6, ivory, 0.86);
    m.cyl(18, 17, 3, 4, 0.55, gold);
  },
  'char-kiln'(m) {
    // 落ちた焼き戸の内側に掛け金。手前に匙を四本。
    m.ell(16, 8, 1, 13.4, 7.5, 10.5, ash);
    m.ell(16, 11, 1, 9.4, 6, 8, 0);
    m.box(8, 10, 0, 24, 11, 5, iron);
    m.ell(16, 11, 5, 8, 0.8, 3, iron);
    m.box(9, 12, 4, 22, 13, 5, rust);
    for (const x of [12, 19]) m.box(x, 13, 3, x + 1, 13, 6, ash);
    m.ell(14, 16, 1, 12, 6, 1.2, col(ASHY));
    for (const x of [7, 12, 16, 21]) {
      m.ell(x, 15, 2, 1.5, 1.7, 0.92, bronze);
      m.beam([x, 16, 2], [x - 2, 21, 2], 0.5, edge);
    }
  },
  'char-dogs'(m) {
    for (const [x, y, r] of [[11, 11, 7], [22, 6, 4], [24, 16, 4.5]]) {
      m.cyl(x, y, 0, 1, r - 1.2, old);
      for (let i = 2; i <= 4; i++) loop(m, x, y, i, r - (4 - i) / 2, r - (4 - i) / 2, rust, 0.86);
      m.cyl(x, y, 2, 2, r - 1.6, x === 11 ? ivory : wet);
    }
    m.box(8, 17, 3, 9, 20, 4, bronze);
    m.box(13, 17, 3, 14, 18, 4, bronze);
    m.beam([8, 20, 4], [11, 21, 4], 0.78, bronze);
    m.box(8, 8, 2, 12, 13, 2, vellum);
    for (const y of [9, 11]) m.box(9, y, 2, 11, y, 2, coal);
  },
  'salt-prayer'(m) {
    m.ell(12, 10, 1, 9, 6, 3, linen);
    for (const x of [10, 18]) m.box(x, 8, 2, x + 1, 10, 17, wet);
    m.box(6, 10, 6, 24, 12, 17, rust);
    m.box(6, 12, 7, 24, 12, 16, ivory);
    for (let z = 8; z < 17; z += 2) m.box(8, 12, z, 15 - z % 3, 12, z, ink);
    m.box(18, 12, 10, 22, 12, 13, coal);
    m.box(19, 12, 8, 21, 12, 10, wax);
    m.box(20, 12, 13, 20, 12, 15, coal);
    m.ell(19, 16, 0, 10, 6, 1.68, linen);
    m.beam([23, 15, 2], [26, 18, 4], 1.17, leg);
    m.beam([19, 13, 2], [24, 17, 2], 1.26, iron);
  },
  'salt-pan'(m) {
    m.ell(16, 11, 1, 12, 10.5, 3.65, iron);
    for (let z = 2; z < 9; z++) loop(m, 16, 11, z, 10 + z * 0.32, 8 + z * 0.32, z === 8 ? rust : iron, 0.8);
    m.ell(16, 11, 3, 11.6, 9.5, 2.6, linen);
    for (const sign of [-1, 1]) {
      const x = 16 + 4 * sign;
      m.ell(x, 12, 5, 2.9, 2.8, 1, rock);
      for (const d of [-2, 0, 2]) m.box(x + d, 7 + Math.abs(d) / 2, 5, x + d, 11, 5, rock);
      m.beam([x, 13, 5], [x - 3 * sign, 10, 5], 0.74, rock);
      loop(m, x + sign * 8, 11, 7, 3, 3.6, bronze, 0.84);
    }
  },
  'watch-fire'(m) {
    // 二列だけに十一日分の目盛りがある。
    for (const x of [4, 26]) m.box(x, 9, 0, x + 1, 12, 20, wet);
    m.box(3, 10, 5, 28, 12, 18, oak);
    for (let x = 5; x <= 25; x += 2) for (const z of [7, 11]) m.box(x, 12, z, x, 12, z + 2, ivory);
    m.box(5, 12, 16, 25, 12, 16, old);
    m.box(12, 13, 18, 18, 13, 19, pine);
    for (const x of [13, 15, 17]) m.box(x, 13, 18, x, 13, 19, wax);
    sheaf(m, [15, 5, 1], [1, 6, 5], 2.4, REED, REED);
    m.beam([9, 13, 4], [20, 18, 0], 1.17, ash);
  },
  'watch-boot'(m) {
    // 梯子は上に引き揚げてある。ここには足の跡と外れた桟だけ。
    m.ell(16, 13, 0, 14, 9.5, 1, weed);
    for (const x of [5, 24]) {
      m.box(x, 6, 0, x + 3, 11, 2, leg);
      m.box(x, 7, 2, x + 2, 10, 2, coal);
      m.box(x, 5, 1, x + 3, 6, 6, iron);
    }
    m.beam([7, 3, 1], [28, 9, 2], 1.33, pine);
    boot(m, 13, 13, 1, 12);
    boot(m, 19, 13, 1, 12);
    for (const x of [10, 21]) m.box(x, 13, 9, x + 1, 15, 10, bronze);
  },
  'candle-make'(m) {
    for (const x of [5, 16]) m.box(x, 8, 0, x + 1, 12, 16, leg);
    m.box(4, 11, 13, 22, 12, 14, pine);
    for (const x of [6, 9, 12, 15]) {
      rope(m, [x, 13, 13], [x, 14, 5], 0, ivory);
      m.cyl(x, 14, 3, x, 1, x < 10 ? cord : ivory);
    }
    m.cyl(24, 10, 0, 5, 4, bronze);
    m.cyl(24, 10, 5, 6, 3, vellum);
    m.ell(25, 11, 7, 2.4, 2, 1.45, ivory);
    m.box(8, 15, 0, 25, 22, 1, old);
    page(m, 10, 15, 2, 13, 7, true);
  },
  'candle-ten'(m) {
    for (const x of [5, 25]) m.box(x, 7, 0, x + 1, 13, 20, leg);
    for (let z = 4; z <= 14; z += 10) {
      m.box(4, 6, z - 1, 27, 14, z, old);
      for (let i = 0; i < 5; i++) {
        const x = 8 + 4 * i, top = z + 6 + (i * 3 + z) % 4;
        m.cyl(x, 11, z + 1, top, 1.36, ivory);
        m.cyl(x, 11, z + 1, z + (i === 2 && z < 9 ? 1 : 3), 1.7, ash);
        m.put(x, 11, top + 1, coal);
        if (i === 2 && z < 9) m.box(x - 1, 12, z + 2, x, 12, z + 3, linen);
      }
    }
    m.box(13, 15, 0, 21, 17, 0, ash);
    m.ell(18, 17, 1, 2, 2, 1, ivory);
  },
  'snare-week'(m) {
    for (let i = 0; i < 4; i++) {
      const x = 6 + i * 6;
      m.beam([x, 4, 0], [x, 5, 14], 0.9, wet);
      m.beam([x, 5, 14], [x + 3, 3, 18], 0.77, wet);
      if (i === 2) continue;
      loop(m, x, 6, 2, 2.6, 3.6, cord);
      m.beam([x, 5, 13], [x + 1, 9, 2], 0.57, cord);
    }
    m.box(4, 6, 10, 26, 7, 12, leg);
    m.box(11, 7, 4, 20, 7, 11, vellum);
    for (let z = 5; z <= 10; z += 2) m.box(12, 7, z, 19 - z % 3, 7, z, ink);
    for (const x of [5, 12]) m.ell(x, 13, 1, 3, 4.8, 1.7, x === 5 ? pine : ivory);
    m.ell(23, 14, 1, 4.6, 5, 1.4, weed);
  },
  'snare-last'(m) {
    // 広がったばね、片方だけ噛まれた靴底。朽ちた狩人の両足は陽の差す方へ。
    m.cyl(9, 6, 0, 5, 5.5, wet);
    m.cyl(9, 6, 5, 5, 4, pine);
    m.ell(10, 7, 9, 5, 4, 5.5, leaf);
    m.ell(13, 10, 13, 3, 3, 3.3, ivory);
    m.ell(12, 9, 15, 4, 3, 2.5, old);
    for (const x of [7, 12]) {
      line(m, [[x, 8, 6], [x + 2, 14, 6], [x + 3, 19, 2]], 1.6, old);
      m.beam([x + 3, 19, 2], [x + 4, 21, 4], 1, ivory);
    }
    m.ell(24, 12, 1, 3.3, 7, 1.2, oak);
    for (const x of [21, 26]) {
      m.box(x, 7, 0, x + 1, 17, 2, iron);
      for (const y of [8, 10, 12, 14, 16]) m.beam([x, y, 3], [24, y, 5], 0.63, edge);
    }
    loop(m, 25, 18, 1, 4, 3, iron, 0.84);
  },
} satisfies Record<string, Carve>;
