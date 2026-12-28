// 高地の仕事と山の上の暮らし。薪と石を運んだ手から、客を招いた側の部屋へ。
import { ASHY, BONE, CLAY, SNOW, STRAW, col, disc, line, mound, rope, sheaf } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

const snow = col(SNOW), dust = col(ASHY);

export const PEAK_LETTERS = {
  'high-foot'(m) {
    // 背負子のまま捨てた荷物。一番重い石を外して木の枠に言い残す。
    for (const x of [8, 21]) m.beam([x, 9, 0], [x, 4, 20], 1.17, leg);
    for (const z of [4, 9, 17]) m.box(6, 10 - z / 4, z, 23, 11 - z / 4, z + 2, oak);
    m.box(10, 8, 10, 19, 9, 17, pine);
    for (const z of [12, 14, 16]) m.box(11, 9, z, 18 - z % 3, 9, z, ink);
    for (const x of [9, 21]) rope(m, [x, 6, 16], [x, 17, 3], 2, cord);
    m.ell(19, 14, 3, 7, 5, 4, flint);
    m.ell(22, 15, 6, 4.92, 3, 2, snow);
    m.ell(9, 14, 2, 6, 3.8, 2.6, rags);
    m.ell(26, 10, 2, 4, 4, 2, rock);
  },
  'high-pyre'(m) {
    mound(m, 15, 11, 14, 10, 3, dust);
    m.box(4, 4, 0, 13, 10, 16, rock);
    m.box(5, 10, 5, 12, 10, 14, flint);
    for (const z of [8, 10, 12]) m.box(6, 10, z, 10 + z % 3, 10, z, ivory);
    m.box(15, 6, 2, 28, 16, 6, iron);
    m.box(16, 7, 4, 27, 15, 6, 0);
    m.box(15, 5, 5, 28, 6, 13, iron);
    m.box(17, 6, 7, 26, 6, 11, coal);
    for (let i = 0; i < 5; i++) {
      const x = 18 + i * 7 % 9, y = 10 + i % 2 * 3;
      m.cyl(x, y, 4, 5, 1.8, bronze);
      m.ell(x, y, 6, 1.54, 1.59, 1.75, gold);
      m.put(x, y, 8, ink);
    }
    m.box(20, 16, 3, 22, 17, 6, rust);
    for (const [x, y] of [[9, 15], [13, 18]]) m.ell(x, y, 2, 1.5, 3, 1.12, ash);
    m.beam([6, 15, 2], [9, 20, 1], 0.87, old);
  },
  'quarry-list'(m) {
    for (let i = 0; i < 3; i++) {
      const u = i % 2;
      m.box(4 + u, 5, 5 * i, 25 + u, 14, 4 + 5 * i, rock);
      m.box(6 + u, 14, 3 + 5 * i, 24, 14, 4 + 5 * i, flint);
    }
    for (const x of [7, 23]) m.box(x, 6, 0, x + 1, 15, 15, iron);
    m.box(9, 15, 4, 21, 15, 12, vellum);
    for (const z of [6, 8, 10]) m.box(10, 15, z, z === 8 ? 15 : 18, 15, z, ink);
    for (const z of [7, 9]) m.box(9, 15, z, 16, 15, z, gore);
    m.box(6, 5, 15, 23, 9, 16, snow);
    m.beam([9, 20, 1], [27, 17, 1], 1.07, oak);
    m.beam([12, 18, 1], [13, 22, 1], 1.52, iron);
  },
  'quarry-wage'(m) {
    // 地上の掛け札には一列、縄で下ろした方には二列。
    m.box(4, 7, 0, 7, 13, 19, leg);
    m.box(3, 8, 16, 28, 10, 18, oak);
    for (let i = 0; i < 2; i++) {
      const x = 12 + i * 10, z = 10 - i * 6;
      m.beam([x, 9, 16], [x, 11, z + 4], 0.74, cord);
      m.box(x - 4, 10, z - 3, x + 3, 12, z + 3, pine);
      for (const u of [-2, 0, 2]) for (let j = 0; j <= i; j++) m.box(x + u, 12, z + 1 - j * 2, x + u, 12, z + 2 - j * 2, coal);
    }
    m.ell(9, 15, 1, 6, 4, 1.7, flint);
    for (const x of [7, 11]) m.cyl(x, 15, 3, 4, 1.75, bronze);
  },
  'quarry-wing'(m) {
    for (const y of [6, 15]) {
      m.box(3, y, 0, 28, y + 2, 2, end);
      sheaf(m, [6, y, 3], [24, y + 1, 3], 2.44, STRAW, STRAW);
    }
    m.ell(12, 11, 8, 7, 7, 5.53, iron);
    m.cyl(12, 11, 11, 12, 6.82, old);
    loop(m, 12, 11, 12, 6.4, 6.4, wax, 0.92);
    m.cyl(12, 11, 13, 14, 2.41, leg);
    for (let i = 0; i < 5; i++) m.ell(21 + i * 7 % 6, 7 + i * 3, 5, 2.63, 2.17, 1.97, col(CLAY));
    m.box(16, 16, 4, 24, 16, 9, vellum);
    for (const z of [5, 7]) m.box(17, 16, z, 22, 16, z, ink);
  },
  'valley-song'(m) {
    // 折れた旗が、歌の終わりにだけ掛かる。
    m.box(7, 5, 0, 21, 12, 17, flint);
    m.ell(14, 8, 16, 7.4, 4.27, 5.21, flint);
    for (let i = 0; i < 4; i++) m.box(9, 12, 6 + 3 * i, 19 - i % 2 * 3, 12, 6 + 3 * i, ivory);
    m.ell(14, 8, 20, 6, 4, 2, snow);
    m.beam([25, 11, 0], [21, 12, 14], 1, ash);
    m.beam([21, 12, 14], [4, 16, 1], 0.88, pine);
    for (let i = 0; i < 7; i++) m.box(6 + i, 15, 1, 6 + i, 16, 2 + i * 0.66, i === 4 ? cord : gore);
    m.ell(17, 15, 0, 8, 5, 1.29, snow);
  },
  'valley-diggers'(m) {
    const bone = col(BONE);
    for (let i = 0; i < 5; i++) {
      const y = 6 + i % 3 * 3, z = i >= 3 ? 4 : 1;
      m.beam([5, y, z], [24 - i, y + 1, z], 1.4, bone);
      for (const x of [5, 24 - i]) m.ell(x, y + 1, z, 2.7, 1.8, 2.3, bone);
    }
    for (const x of [10, 18]) m.box(x, 5, 0, x + 1, 13, 6, old);
    m.box(13, 11, 0, 28, 22, 2, oak);
    ledger(m, 12, 12, 3, rags);
    m.box(13, 17, 5, 18, 20, 5, vellum);
    m.beam([14, 19, 5], [17, 17, 5], 0.57, ash);
  },
  'valley-wing'(m) {
    m.box(4, 4, 0, 26, 16, 3, oak);
    line(m, [[6, 6, 4], [13, 11, 5], [23, 10, 4], [28, 15, 1], [16, 20, 0]], 0.56, cord);
    for (let i = 0; i < 4; i++) {
      const x = 6 + i * 5, y = 5 + i * 7 % 5;
      m.box(x, y, 4, x + 3, y + 6, 5, bronze);
      m.box(x + 1, y + 3, 5, x + 2, y + 4, 5, coal);
      m.put(x + 1, y + 1, 5, edge);
    }
    m.box(6, 18, 0, 13, 21, 1, linen);
    m.put(12, 20, 1, ink);
  },
  'tower-lock'(m) {
    // 円盤の三つの窪みと、欄外に彫った四つの行き先。像を回す場所ではない。
    m.box(5, 5, 0, 25, 10, 18, flint);
    m.box(7, 10, 3, 23, 10, 17, old);
    disc(m, [15, 11, 11], 7, [0, 1, 0], (_x, _y, d) => d > 0.85 ? gold : 0x487064);
    for (const [x, z] of [[12, 9], [18, 9], [15, 14]]) {
      m.ell(x, 12, z, 2.18, 0.72, 1.66, bronze);
      m.ell(x, 12, z, 1.48, 0.75, 1.2, coal);
    }
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 5;
      m.box(x, 11, 2, x + 2, 11, 4, bronze);
      m.put(x + i % 2, 11, i < 2 ? 3 : 4, gold);
    }
    m.ell(13, 9, 18, 10, 4, 1.92, snow);
    m.ell(20, 13, 1, 8.3, 3.7, 1.51, snow);
  },
  'tower-stars'(m) {
    trestle(m, 3, 5, 25, 13, 8);
    m.box(4, 5, 9, 18, 17, 9, rags);
    for (const [x, y] of [[6, 7], [9, 8], [14, 7], [10, 12], [7, 16], [13, 15], [16, 13]]) m.ell(x, y, 9, 0.92, 0.92, 1.22, gold);
    line(m, [[6, 7, 9], [9, 8, 9], [10, 12, 9], [13, 15, 9], [16, 13, 9]], 0.5, ivory);
    page(m, 18, 7, 9, 8, 10);
    m.beam([22, 9, 10], [22, 7, 19], 0.92, bronze);
    disc(m, [22, 7, 17], 6.31, [0.32, 1, 0.43], (x, y, d) => d > 0.84 ? gold : Math.abs(x + y) < 0.21 ? 0x80662d : 0);
    m.beam([6, 15, 10], [13, 10, 10], 0.57, edge);
  },
  'tower-wing'(m) {
    m.box(4, 4, 0, 26, 17, 3, leg);
    m.cyl(13, 11, 4, 5, 7.5, leaf);
    loop(m, 13, 11, 6, 7, 7, bronze, 0.89);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      m.ell(13 + 5 * Math.cos(a), 11 + 5 * Math.sin(a), 6, 0.72, 0.72, 0.94, i === 5 ? wax : ivory);
    }
    m.beam([13, 11, 6], [17, 17, 7], 0.61, gold);
    page(m, 18, 12, 7, 7, 9);
    m.box(20, 14, 7, 23, 15, 7, ash);
    m.beam([25, 3, 5], [20, 12, 7], 1, edge);
    m.beam([25, 3, 5], [23, 7, 6], 1.23, old);
  },
  'manor-guests'(m) {
    // 客を迎えた戸口。招待の束と、煤に残った四十人分の印。
    trestle(m, 2, 6, 25, 11, 9);
    m.box(4, 6, 10, 23, 15, 10, gore);
    m.box(5, 6, 11, 16, 15, 12, ivory);
    for (let i = 0; i < 40; i++) m.put(6 + i % 10, 8 + 2 * (i / 10 | 0), 12, i % 2 ? ink : 0x802910);
    m.box(17, 10, 11, 23, 14, 14, vellum);
    m.ell(20, 12, 15, 1.3, 1.3, 0.91, wax);
    m.cyl(25, 8, 10, 16, 1.47, bronze);
    m.ell(25, 8, 17, 2.45, 2.33, 1.63, gold);
    m.cyl(25, 8, 18, 21, 1.4, ash);
    m.ell(6, 18, 0, 4, 3, 1.24, ash);
    m.box(3, 14, 3, 4, 15, 8, ash);
  },
  'manor-dogs'(m) {
    m.box(3, 6, 0, 28, 8, 18, ash);
    m.box(3, 9, 15, 28, 10, 17, oak);
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 7;
      m.box(x, 9, 15, x, 12, 16, iron);
      disc(m, [x, 12, 12], 4.21, [0.1, 1, 0.3], (_u, _v, d) => d < 0.55 ? 0 : i === 2 ? 0x4a3024 : 0x763b24, 0.93);
      m.box(x - 1, 13, 6, x + 1, 13, 9, bronze);
      m.put(x, 13, 8, gold);
    }
    m.box(6, 12, 0, 25, 20, 1, iron);
    page(m, 8, 13, 2, 11, 7);
    m.ell(21, 16, 2, 2.3, 3.1, 1.37, gore);
    for (let i = 0; i < 3; i++) m.put(10 + i * 3, 18, 2, wax);
  },
  'manor-letter'(m) {
    // 紋章のまま火に入れなかった封書。領主の印を指輪に残す。
    m.box(4, 5, 0, 25, 17, 5, old);
    m.box(6, 5, 6, 23, 17, 6, pine);
    m.box(5, 6, 7, 18, 15, 7, vellum);
    line(m, [[5, 6, 7], [12, 12, 7], [18, 6, 7]], 0.57, ink);
    m.ell(12, 12, 8, 2.17, 2.12, 0.84, wax);
    loop(m, 21, 14, 7, 2.74, 2.61, gold, 0.68);
    m.box(20, 11, 7, 22, 12, 9, bronze);
    m.box(21, 11, 9, 22, 12, 9, leaf);
    m.ell(25, 9, 6, 4.3, 4.76, 2.14, ash);
    m.box(13, 15, 0, 16, 17, 4, iron);
    m.beam([6, 21, 1], [22, 17, 0], 0.77, ash);
  },
  'manor-wing'(m) {
    for (const y of [6, 11, 16]) m.box(5, y, 0, 26, y + 3, 1, oak);
    for (let i = 0; i < 3; i++) loop(m, 19, 12, 2 + i, 7 - i * 0.9, 6 - i * 0.9, i === 1 ? rust : old, 0.9);
    m.beam([15, 6, 4], [4, 13, 4], 1.77, leg);
    for (const x of [6, 13]) m.ell(x, 16 - x * 0.66, 4, 1.66, 1.66, 1.79, bronze);
    for (const x of [8, 11]) {
      m.ell(x, 16 - x * 0.66, 6, 1.36, 1.3, 1.4, 0);
      m.put(x, 16 - x * 0.66, 5, edge);
    }
    line(m, [[20, 17, 2], [14, 21, 1], [5, 19, 0], [3, 22, 1]], 0.61, rust);
  },
  'mine-wall'(m) {
    for (let i = 0; i < 3; i++) m.ell(8 + i * 7, 9, 4, 6.64, 6.3, 11 + i * 3 % 5, i === 1 ? flint : rock);
    m.box(5, 9, 3, 24, 16, 19, 0);
    m.box(4, 7, 1, 6, 12, 19, leg);
    m.box(24, 7, 1, 26, 12, 19, leg);
    m.box(3, 8, 17, 27, 13, 19, ash);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.box(8 + 2 * i + j * 5, 8, 6, 8 + 2 * i + j * 5, 8, 10, j === 1 ? dust : linen);
    m.beam([17, 8, 13], [19, 12, 2], 0.81, iron);
    m.ell(13, 13, 1, 3.11, 3, 1.41, rock);
    m.ell(24, 16, 1, 3.42, 2, 1.34, flint);
  },
  'ash-name'(m) {
    for (const x of [5, 24]) m.box(x, 6, 0, x + 1, 10, 15, end);
    m.box(4, 7, 3, 27, 15, 4, old);
    for (const x of [9, 18]) {
      m.ell(x, 10, 9, 4.42, 4.13, 5.23, col(CLAY));
      m.cyl(x, 10, 13, 15, 2.72, iron);
      m.box(x - 2, 13, 8, x + 2, 13, 10, ivory);
      m.box(x - 1, 13, 9, x, 13, 9, ink);
    }
    m.ell(19, 18, 3, 5.88, 4.12, 4.12, rust);
    m.beam([22, 18, 3], [26, 18, 3], 2.17, iron);
    m.box(12, 16, 1, 14, 20, 5, vellum);
    m.box(12, 16, 3, 12, 19, 3, coal);
    m.ell(26, 19, 1, 4.51, 3, 1.6, dust);
  },
} satisfies Record<string, Carve>;
