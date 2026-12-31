// 農地。札の向き、赤い布、羊毛の詰め物。畑や街道に入った時に見た物を奥で読み返せるようにする。
import { BONE, SOIL, STRAW, TURF, col, line, mound, sheaf, wheel } from './parts';
import { ash, bronze, coal, cord, edge, end, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const FARM_LETTERS = {
  'orchard-row'(m) {
    // 右端だけ苗を植えない。
    for (const [x, h] of [[5, 12], [14, 15], [24, 1]]) {
      mound(m, x, 11, 5, 6, 2, col(SOIL));
      if (h === 1) continue;
      m.beam([x, 11, 0], [x + 2, 10, h], 1, oak);
      for (const side of [-1, 1]) {
        m.beam([x + 1, 11, 7], [x + 4 * side, 10, h - 3], 0.6, old);
        m.ell(x + 3 * side, 10, h - 2, 2.5, 2.4, 2.5, col(TURF));
      }
      m.ell(x + 2, 10, h + 1, 2, 2, 3, leaf);
    }
    m.box(22, 15, 0, 23, 16, 11, leg);
    m.box(17, 16, 6, 28, 17, 11, pine);
    for (const y of [7, 9]) m.box(18, 17, y, 24 + y % 3, 17, y, ink);
    m.beam([5, 14, 5], [14, 14, 5], 0.5, cord);
  },
  'orchard-basket'(m) {
    for (let z = 0; z < 9; z++) loop(m, 13, 10, z, 6 + z / 3, 5 + z / 3, z % 3 ? cord : old, 0.83);
    m.ell(13, 11, 3, 6, 5, 4, col(SOIL));
    for (let i = 0; i < 13; i++) {
      const z = i < 9 ? 8 : 11, r = i < 9 ? 5 : 2.2;
      const x = 13 + Math.cos(i * 0.7) * r, y = 10 + Math.sin(i * 0.7) * r;
      m.ell(x, y, z, 2, 2, 1.94, i % 4 ? 0xa33920 : 0xb27727);
      m.put(x, y, z + 2, coal);
    }
    for (let i = 0; i < 7; i++) m.ell(21 + i * 7 % 9, 10 + i * 5 % 12, 1, 2, 2, 1 + i % 2, rock);
    m.box(19, 11, 2, 22, 15, 6, 0);
    m.ell(19, 16, 1, 4, 3, 1.4, col(SOIL));
    m.ell(23, 19, 2, 2, 2, 2, gore);
  },
  'shut-door'(m) {
    // 声を聞くための小窓だけを板が塞ぐ。
    m.box(7, 7, 0, 23, 10, 22, leg);
    for (let x = 7; x <= 23; x += 4) m.box(x, 10, 0, x, 10, 22, old);
    m.box(12, 7, 15, 19, 10, 19, 0);
    m.box(10, 11, 16, 21, 12, 18, pine);
    for (const x of [11, 20]) m.put(x, 13, 17, edge);
    for (let z = 6; z <= 12; z += 3) m.box(10, 10, z, 13 + z % 7, 10, z, ivory);
    m.ell(21, 11, 10, 1.62, 1, 1.62, bronze);
    m.put(21, 12, 10, coal);
    m.box(5, 11, 0, 25, 14, 1, old);
    m.beam([24, 13, 3], [27, 20, 0], 1.2, leg);
  },
  'shut-count'(m) {
    m.box(3, 4, 0, 22, 15, 5, oak);
    m.box(4, 5, 2, 21, 14, 5, 0);
    for (let y = 6; y < 14; y += 2) m.box(7, y, 1, 19 - y % 4, y, 1, ivory);
    for (const [x, y] of [[6, 8], [8, 10], [17, 7], [8, 17], [4, 18], [14, 20], [22, 17]]) {
      const z = y < 15 ? 2 : 0;
      m.beam([x, y, z], [x + 4, y - 2, z], 0.5, iron);
      m.ell(x, y, z + 1, 1, 1, 0.75, edge);
    }
    m.beam([15, 20, 2], [27, 7, 2], 1.17, pine);
    m.beam([23, 5, 2], [30, 10, 2], 1.6, iron);
  },
  'tax-list'(m) {
    trestle(m, 3, 5, 26, 13, 9);
    ledger(m, 5, 7, 10, leaf);
    m.box(15, 11, 12, 18, 13, 12, 0xa09167);
    m.box(16, 12, 12, 18, 12, 12, coal);
    m.box(23, 6, 10, 26, 7, 17, old);
    for (let z = 11; z <= 17; z += 3) m.box(23, 7, z, 25, 7, z, ivory);
    m.cyl(24, 13, 10, 12, 2.3, bronze);
    m.ell(24, 13, 15, 1.4, 1.4, 3.4, gore);
    sheaf(m, [26, 18, 2], [15, 20, 2], 1.8, STRAW, STRAW);
  },
  'tax-chest'(m) {
    // 両方の取っ手だけ残る。開けられる櫃と形を分ける。
    m.box(4, 5, 0, 26, 16, 6, iron);
    m.box(5, 6, 2, 25, 15, 6, 0);
    m.box(5, 6, 2, 25, 15, 2, old);
    m.box(9, 8, 3, 22, 12, 3, pine);
    m.box(11, 10, 3, 19, 10, 3, coal);
    for (const x of [3, 27]) loop(m, x, 11, 4, 2.4, 3.2, bronze, 0.69);
    m.box(14, 16, 3, 17, 17, 6, rust);
    m.ell(17, 19, 1, 2.3, 2, 1, rust);
  },
  'pit-tag'(m) {
    const bone = col(BONE);
    for (let i = 0; i < 3; i++) {
      const y = 6 + i * 6;
      m.beam([3, y, 1], [15, y - 2, 1], 0.85, bone);
      for (const x of [3, 15]) m.ell(x, x === 3 ? y : y - 2, 1.5, 1.6, 2, 1.5, bone);
      for (const d of [-1, 1]) m.beam([16, y - 2, 1], [26 - i, y + d, 1], 0.58, bone);
      m.box(10 + i, y - 2, 0, 11 + i, y, 3, gore);
      m.box(12 + i, y, 2, 20, y + 2, 2, vellum);
      m.box(14 + i, y + 1, 2, 18, y + 1, 2, ink);
    }
  },
  'pit-sort'(m) {
    for (const j of [3, 16]) {
      m.box(j, 4, 1, j + 10, 12, 1, old);
      for (const y of [4, 12]) m.box(j, y, 0, j + 10, y, 7, oak);
      for (const x of [j, j + 10]) m.box(x, 5, 0, x, 11, 7, end);
      if (j === 3) continue;
      m.ell(j + 4, 8, 5, 4.6, 3.4, 4.2, col(BONE));
      m.ell(j + 5, 8, 8, 4.1, 3.6, 2, 0x98451c);
    }
    m.box(6, 13, 0, 22, 21, 1, rags);
    page(m, 9, 14, 2, 12, 7);
    m.beam([4, 16, 3], [11, 5, 11], 0.72, iron);
    m.ell(5, 15, 3, 1.2, 1.5, 1.4, bronze);
  },
  'shep-count'(m) {
    m.box(10, 8, 0, 17, 12, 24, leg);
    m.box(9, 7, 22, 18, 13, 23, old);
    for (let i = 0; i < 4; i++) {
      const z = 6 + i * 4;
      for (let j = 0; j <= i; j++) m.box(11 + 2 * j, 12, z, 11 + 2 * j, 12, z + 2, ivory);
    }
    for (const x of [4, 8, 20, 24, 28]) m.beam([x, 9, 0], [x - 1, 9, 9 + x % 3], 1, leg);
    for (let z = 2; z < 9; z += 2) m.box(3, 10, z, 28, 11, z, oak);
    m.ell(20, 13, 2, 5, 4, 2, col(TURF));
    m.ell(8, 13, 6, 2, 1.6, 2, linen);
  },
  'shep-bell'(m) {
    for (let i = 0; i < 9; i++) sheaf(m, [2 + i % 2, 4 + i * 2, 1], [28, 5 + i * 2, 1], 1.2, STRAW, STRAW);
    m.ell(6, 11, 4, 4, 8, 2, ivory);
    for (let y = 6; y < 19; y++) {
      const x = y <= 12 ? 24 : 24 - y + 12;
      m.box(10, y, 3, x, y, 4, y % 5 === 0 ? leaf : rags);
      m.ell(x, y, 5, 1.7, 1, 1.8, rags);
    }
    m.beam([23, 13, 4], [23, 17, 4], 2.7, bronze);
    m.ell(23, 17, 4, 4.4, 1.4, 3.6, gold);
    m.ell(23, 19, 4, 3.4, 2, 3, linen);
  },
  'well-rope'(m) {
    // 縄を巻く端材に三つの焼き印。かがり火とは離れた井戸番の立て札。
    m.box(7, 9, 0, 9, 12, 19, leg);
    m.box(24, 10, 0, 25, 12, 17, leg);
    m.box(4, 12, 7, 27, 14, 17, pine);
    for (const x of [10, 16, 22]) {
      m.ell(x, 14, 13, 1.7, 0.8, 2.6, ash);
      m.box(x, 14, 11, x, 14, 13, wax);
      m.box(x - 2, 14, 9, x + 2, 14, 9, ash);
    }
    for (let i = 1; i <= 5; i++) loop(m, 9, 12, i, 6 - i / 3, 6, cord, 0.78);
    line(m, [[13, 15, 4], [15, 17, 0], [21, 18, 0], [26, 16, 0]], 0.75, cord);
  },
  'well-list'(m) {
    // 水桶の口に一本の板を渡してある。
    for (let z = 0; z <= 10; z++) loop(m, 13, 11, z, 7 + z / 7, 7 + z / 7, z === 2 || z === 9 ? iron : end, 1);
    m.cyl(13, 11, 1, 4, 6, 0x253130);
    for (let y = 7; y < 15; y++) {
      const x = Math.round(0.64 * (y - 7));
      m.box(1 + x, y, 11, 24 + x, y, 12, pine);
      if (y % 2) m.box(x + 6, y, 12, 18 - x % 3, y, 12, old);
      m.put(x + 21, y, 12, wax);
    }
    m.box(24, 12, 0, 26, 17, 1, iron);
    m.beam([25, 17, 2], [17, 21, 1], 0.75, leg);
  },
  'bee-lot'(m) {
    trestle(m, 4, 5, 23, 14, 6);
    ledger(m, 5, 7, 7);
    m.cyl(23, 9, 7, 11, 3.5, bronze);
    m.cyl(23, 9, 11, 11, 2.5, coal);
    for (const i of [-2, 0, 2]) {
      m.beam([23, 9, 11], [23 + i, 9 + i / 2, 18 - i * i], 0.64, ivory);
      m.put(23 + i, 9 + i / 2, 18 - i * i, i ? ink : wax);
    }
    m.ell(23, 16, 7, 2.3, 2, 0.95, gold);
    m.beam([16, 19, 0], [26, 21, 1], 0.7, ash);
  },
  'bee-chair'(m) {
    m.box(4, 4, 0, 24, 18, 1, old);
    for (const x of [4, 23]) m.box(x, 4, 1, x + 1, 18, 12, end);
    m.box(4, 4, 0, 24, 5, 20, oak);
    for (let z = 5; z < 19; z += 4) m.box(6, 5, z, 22, 5, z, old);
    for (const x of [10, 18]) for (const y of [8, 15]) m.box(x, y, 2, x + 1, y + 1, y === 8 ? 16 : 7, pine);
    m.box(10, 8, 13, 19, 9, 15, pine);
    m.box(10, 7, 7, 19, 16, 8, cord);
    m.box(5, 17, 2, 22, 18, 3, oak);
    m.box(23, 10, 3, 24, 14, 4, 0);
    m.ell(26, 14, 0, 3.6, 2.5, 1, gold);
  },
  'wagon-queue'(m) {
    // 印が積み重なった板が、焼けた柱から下がっている。
    for (const x of [7, 22]) {
      m.box(x, 8, 0, x + 1, 11, x === 7 ? 21 : 16, ash);
      m.beam([x + 1, 11, 8], [x + 3, 17, 0], 1, leg);
      m.box(x, 11, 11, x, 12, 16, iron);
    }
    m.box(4, 12, 6, 27, 12, 14, old);
    m.box(6, 12, 9, 21, 12, 13, pine);
    for (let i = 0; i < 5; i++) m.ell(9 + i * 2, 13, 10 + i % 2, 1.6, 0.6, 1.54, i % 2 ? wax : bronze);
    m.box(20, 13, 9, 24, 13, 13, ash);
    m.ell(14, 10, 0, 13, 7, 1.2, ash);
  },
  'wagon-first'(m) {
    wheel(m, [8, 11, 8], 8, [0, 1, 0.28], { gone: 1.16 });
    m.box(7, 5, 7, 9, 15, 9, leg);
    for (const y of [5, 8]) m.beam([5, y, 9], [24, y, 1], 1.66, oak);
    m.box(12, 6, 9, 18, 10, 9, vellum);
    m.box(14, 7, 9, 14, 9, 9, ink);
    m.beam([22, 2, 3], [22, 12, 3], 1.6, end);
    line(m, [[22, 10, 4], [24, 13, 1], [23, 18, 1]], 1.1, cord);
    for (let i = 0; i < 4; i++) m.beam([23 + i, 11, 4], [27 + i, 18 + i, 0], 0.82, wax);
    m.beam([23, 21, 1], [15, 23, 0], 0.82, cord);
  },
} satisfies Record<string, Carve>;
