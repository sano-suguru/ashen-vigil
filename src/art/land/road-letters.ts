// 最初に出会う農地と古戦場。指の跡、切り傷、同じ道を通った者の持ち物。
import { BONE, CLAY, SOIL, STRAW, TURF, col, disc, line, mound, sheaf, wheel } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const ROAD_LETTERS = {
  'field-farm'(m) {
    // 閉めた戸の外に二筋の刃こぼれ。下に刈った麦を置いた。
    for (const x of [5, 24]) m.box(x, 6, 0, x + 1, 10, 21, leg);
    for (let x = 7; x < 24; x++) m.box(x, 8, 0, x, 9, 18, x % 4 === 2 ? old : leg);
    m.box(4, 7, 18, 27, 10, 20, old);
    m.box(3, 11, 6, 26, 12, 8, oak);
    m.box(8, 10, 10, 23, 11, 17, pine);
    for (const z of [11, 13, 15]) m.box(10, 11, z, 15 + z % 6, 11, z, ivory);
    for (const x of [20, 22]) m.beam([x, 11, 14], [x + 1, 11, 17], 0.54, coal);
    for (const x of [6, 22]) m.box(x, 12, 5, x + 1, 13, 9, iron);
    sheaf(m, [11, 16, 2], [25, 19, 3], 2.54, STRAW, STRAW);
    m.box(16, 15, 1, 17, 19, 5, rust);
  },
  'field-cross'(m) {
    // 上の矢板は大橋へ。どちら側からも、下の板で削った字の跡と矢羽根が見える。
    mound(m, 13, 11, 8, 7, 4, col(SOIL));
    m.box(10, 10, 0, 13, 13, 25, leg);
    m.box(9, 9, 23, 14, 14, 24, old);
    for (const s of [-1, 1]) {
      const y = s === 1 ? 14 : 9;
      m.box(8, y, 16, 26, y, 21, pine);
      for (let i = 0; i < 3; i++) m.box(26 + i, y, 16 + i, 27 + i, y, 21 - i, pine);
      m.box(12, y, 18, 21, y, 18, ash);
      m.box(12, y, 19, 17, y, 19, ash);
      m.box(4, y, 8, 20, y, 13, oak);
      m.box(7, y, 10, 16, y, 11, cord);
      for (let x = 7; x < 16; x += 2) m.put(x, y, 11, ink);
      m.beam([8, y, 11], [4, y + 4 * s, 14], 0.5, pine);
      m.beam([6, y + 2 * s, 13], [3, y + 4 * s, 14], 0.92, linen);
      m.put(5, y + 3 * s, 13, wax);
    }
    m.ell(18, 15, 1, 4, 4, 1.54, col(TURF));
  },
  'gallows-road'(m) {
    wheel(m, [10, 9, 9], 9, [0, 1, 0.22], { spin: 0.37 });
    m.box(9, 4, 8, 11, 14, 10, old);
    for (const y of [5, 13]) m.beam([11, y, 8], [28, y + 2, 1], 1.39, oak);
    m.box(13, 13, 6, 22, 14, 14, ivory);
    m.box(11, 15, 7, 20, 15, 15, vellum);
    for (const z of [9, 11, 13]) m.box(13, 15, z, 16 + z % 4, 15, z, ink);
    m.box(20, 15, 6, 22, 15, 8, wax);
    m.put(21, 15, 7, ink);
    line(m, [[10, 10, 10], [12, 14, 14], [15, 14, 16], [18, 10, 9]], 0.58, cord);
    m.ell(25, 15, 1, 3.5, 3, 1.7, rust);
  },
  'gallows-pit'(m) {
    mound(m, 14, 11, 13, 8, 5, col(SOIL));
    m.box(7, 5, 1, 15, 8, 14, rock);
    m.ell(11, 6, 13, 4.3, 2.5, 3, rock);
    const bone = col(BONE);
    for (const x of [9, 17]) {
      m.ell(x, 14, 5, 4.8, 4.6, 1.9, flint);
      m.ell(x, 13, 8, 3, 3.2, 3, bone);
      m.box(x - 1, 15, 6, x + 1, 16, 7, bone);
      for (const i of [-1, 1]) m.ell(x + i, 16, 8, 0.94, 1, 0.97, coal);
    }
    m.beam([21, 18, 1], [25, 7, 3], 0.91, gold);
    m.beam([23, 7, 3], [28, 8, 3], 0.87, bronze);
    m.ell(5, 18, 1, 3, 1.4, 1.4, iron);
  },
  'gallows-wing'(m) {
    m.box(2, 3, 0, 6, 15, 4, oak);
    disc(m, [8, 9, 7], 7.5, [1, 0.1, 0], (_x, _y, d) => d < 0.22 ? ink : d < 0.8 ? 0x756f63 : 0x8f8c82, 2.1);
    m.box(2, 8, 6, 14, 9, 7, old);
    m.box(13, 8, 4, 14, 9, 7, iron);
    m.box(11, 6, 0, 29, 20, 3, oak);
    ledger(m, 14, 8, 4);
    m.beam([5, 20, 0], [5, 10, 7], 0.93, edge);
    m.beam([3, 20, 1], [8, 20, 2], 1, bronze);
  },
  'fort-order'(m) {
    // 内から片方だけ剥がされた命令書。三本の塔の下に退却の青房。
    for (const x of [6, 14, 22]) {
      m.box(x, 7, 0, x + 3, 10, 21, rock);
      m.box(x, 8, 19, x + 2, 10, 23, flint);
      m.box(x + 1, 10, 16, x + 1, 10, 19, coal);
    }
    m.box(5, 8, 0, 26, 11, 14, flint);
    m.box(9, 12, 5, 21, 12, 15, vellum);
    for (let z = 6; z <= 13; z += 3) m.box(11, 12, z, 20 - z % 4, 12, z, ink);
    m.box(20, 12, 4, 22, 12, 7, 0);
    for (const x of [10, 20]) m.ell(x, 13, 14, 1.4, 0.8, 1.3, bronze);
    line(m, [[20, 13, 14], [23, 14, 12], [21, 15, 7], [23, 18, 1]], 1.48, rags);
    m.ell(23, 18, 1, 2, 1.84, 1.25, 0x577ba4);
  },
  'fort-wall'(m) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < (i < 3 ? 4 : 2); j++) {
        const x = 2 + j * 6 + (i % 2) * 3;
        m.box(x, 5, i * 5, x + 5, 13, i * 5 + 4, i === 2 ? flint : rock);
        m.box(x, 13, i * 5, x + 4, 13, i * 5 + 3, (j + i) % 3 ? ivory : rock);
      }
    }
    m.box(8, 13, 4, 12, 13, 9, iron);
    m.box(10, 13, 6, 10, 13, 9, edge);
    m.box(9, 14, 5, 19, 14, 6, rust);
    for (let i = 0; i < 9; i++) {
      const x = 5 + (i * 7) % 16, z = 6 + i % 5;
      m.beam([x, 13, z], [x + 2, 13, z + 1], 0.5, ink);
      m.ell(6 + i * 2, 15 + i % 3, 1, 2, 1, 1.45, ivory);
    }
  },
  'fort-wing'(m) {
    for (const x of [4, 24]) {
      m.box(x, 5, 0, x + 3, 10, 16, leg);
      m.box(x - 1, 9, 6, x + 4, 14, 8, iron);
      m.box(x, 11, 8, x + 3, 14, 13, iron);
    }
    m.box(2, 10, 9, 28, 12, 12, old);
    m.box(18, 12, 10, 22, 12, 10, edge);
    m.box(9, 13, 5, 17, 14, 12, pine);
    for (let x = 10; x < 16; x += 2) m.box(x, 14, 8, x, 14, 10, ash);
    m.ell(12, 14, 7, 2.4, 0.9, 1.44, ash);
    m.ell(16, 14, 7, 0.85, 0.67, 1.47, ink);
  },
  'swords-letter'(m) {
    // 鉄兜から水が漏れて手紙の端が濡れている。
    m.ell(16, 13, 0, 12, 9, 1, 0x293839);
    m.box(7, 6, 0, 24, 17, 2, rags);
    page(m, 12, 7, 3, 13, 11, true);
    m.box(20, 15, 3, 24, 17, 3, 0x8b815d);
    m.ell(8, 9, 4, 6, 6.2, 5.4, iron);
    m.ell(9, 10, 6, 5.24, 5.75, 4.75, coal);
    m.ell(9, 10, 8, 5.54, 6.45, 3.42, 0);
    loop(m, 8, 9, 6, 6, 6.3, bronze, 0.85);
    m.box(9, 13, 3, 11, 15, 7, 0);
    m.beam([14, 15, 3], [21, 19, 1], 0.67, leaf);
  },
  'swords-list'(m) {
    m.beam([7, 10, 1], [8, 10, 24], 0.98, iron);
    m.box(5, 9, 17, 11, 10, 18, bronze);
    m.box(7, 9, 19, 8, 10, 23, old);
    mound(m, 10, 9, 7, 5, 3, col(SOIL));
    m.box(12, 6, 0, 25, 17, 2, old);
    ledger(m, 12, 8, 3, leaf);
    m.beam([18, 14, 6], [21, 8, 8], 0.52, ink);
    m.beam([20, 11, 7], [23, 4, 11], 1.27, wax);
    m.beam([23, 4, 11], [24, 3, 12], 1, ash);
    loop(m, 8, 15, 1, 4.6, 3.7, bronze, 0.56);
    m.box(6, 17, 1, 7, 21, 2, gold);
    m.box(5, 18, 1, 8, 18, 2, gold);
  },
  'swords-wing'(m) {
    // 三行目まで名の代わりに数を刻んだ祈祷板。剣は地に伏せてある。
    m.box(5, 7, 0, 25, 9, 10, old);
    m.box(5, 10, 10, 25, 11, 11, bronze);
    m.box(6, 10, 1, 24, 10, 9, pine);
    m.box(8, 10, 8, 20, 10, 8, ivory);
    for (let x = 9; x < 24; x += 2) m.box(x, 10, 2, x, 10, x > 18 ? 6 : 5, ivory);
    for (const x of [5, 24]) m.beam([x, 10, 8], [x - 2, 17, 0], 0.77, leg);
    m.beam([2, 16, 1], [9, 16, 1], 1, old);
    m.box(9, 12, 1, 10, 19, 2, bronze);
    m.box(11, 15, 1, 28, 17, 1, iron);
    m.box(10, 17, 1, 28, 17, 1, edge);
    m.box(28, 16, 1, 30, 16, 1, iron);
  },
  'bridge-toll'(m) {
    // 通行銭の見本と折れた巻上鎖。
    for (const x of [6, 23]) m.box(x, 7, 0, x + 1, 12, 16, leg);
    m.box(4, 12, 4, 26, 14, 19, old);
    m.box(5, 14, 5, 25, 14, 18, oak);
    for (let i = 0; i < 4; i++) {
      const z = 16 - i * 3;
      m.box(7, 14, z, 10 + i, 14, z, ivory);
      const n = [2, 4, 8, 0][i];
      for (let j = 0; j < n; j++) m.ell(17 + j, 15, z, 0.72, 0.68, 0.77, j % 2 ? bronze : gold);
      if (!n) m.box(16, 14, z, 22, 14, z, coal);
    }
    for (let i = 0; i < 5; i++) loop(m, 8 + i * 3.4, 17 + i % 2, 1, 2.18, 1.52, iron, 0.72);
    m.ell(25, 16, 1, 3, 2, 1.5, rust);
  },
  'bridge-fire'(m) {
    m.box(3, 6, 0, 27, 19, 3, ash);
    page(m, 4, 7, 4, 10, 11);
    page(m, 16, 7, 4, 10, 11);
    for (let i = 0; i < 3; i++) m.ell(23 + i, 7 + i * 3, 4, 2, 1.45, 1.14, ash);
    m.box(18, 14, 4, 21, 14, 4, wax);
    m.box(8, 13, 4, 8, 17, 4, ink);
    m.ell(8, 13, 4, 2, 2.4, 1, ash);
    m.put(9, 13, 4, 0xd3c69e);
    m.cyl(14, 6, 4, 10, 2.48, col(CLAY));
    m.cyl(14, 6, 9, 12, 1.56, rust);
    m.beam([2, 20, 0], [8, 11, 6], 1.28, ash);
    m.beam([4, 19, 1], [7, 21, 2], 1, leg);
  },
  'bridge-wing'(m) {
    // 札の上のくつわから白い馬のたてがみが抜けずに残る。
    for (const x of [5, 24]) m.box(x, 8, 0, x + 1, 10, 17, leg);
    m.box(4, 9, 13, 26, 11, 15, pine);
    m.box(15, 11, 6, 23, 12, 14, ivory);
    for (const z of [8, 11]) m.box(17, 12, z, 21, 12, z, ink);
    for (const x of [7, 13]) {
      line(m, [[x, 11, 16], [x, 14, 12], [x, 14, 6]], 0.82, old);
      m.ell(x, 14, 5, 1.64, 0.9, 1.7, bronze);
    }
    m.box(8, 14, 5, 12, 14, 5, iron);
    for (let i = 0; i < 4; i++) line(m, [[10, 13, 6], [11 + i, 15, 4], [15 + i, 17 + i, 1]], 0.5, i % 2 ? linen : ivory);
    sheaf(m, [18, 13, 1], [27, 21, 1], 2.3, STRAW, STRAW);
  },
  'barrow-name'(m) {
    mound(m, 15, 11, 14, 10, 6, col(TURF));
    for (let x = 6; x < 24; x++) {
      const z = 11 + (x < 10 ? x - 6 : 4);
      m.box(x, 7, 2, x, 13, z, rock);
      if (x % 2 === 0 && x > 8 && x <= 22) m.box(x, 13, 9, x, 13, 12, ivory);
    }
    m.box(23, 8, 6, 23, 12, 6, linen);
    m.ell(24, 10, 4, 4, 5, 2.7, col(SOIL));
    m.ell(21, 15, 2, 4.13, 3, 1.53, rock);
    m.box(13, 16, 1, 15, 21, 2, ash);
  },
  'wine-count'(m) {
    // 蓋の印を削る道具。歯形のある栓は酒の方ではない。
    m.cyl(10, 12, 0, 9, 7.18, end);
    for (const z of [1, 8]) loop(m, 10, 12, z, 7, 7, iron, 0.98);
    m.cyl(10, 12, 10, 10, 6, pine);
    m.cyl(12, 12, 11, 11, 1.7, coal);
    m.box(6, 10, 10, 8, 14, 10, gore);
    m.beam([5, 11, 11], [10, 15, 11], 0.64, edge);
    trestle(m, 17, 4, 12, 12, 5);
    page(m, 18, 6, 6, 10, 8);
    m.cyl(23, 18, 0, 4, 2.62, cord);
    m.box(22, 19, 4, 23, 20, 4, ink);
    m.cyl(27, 16, 0, 3, 1.47, bronze);
    m.put(27, 16, 4, coal);
  },
} satisfies Record<string, Carve>;
