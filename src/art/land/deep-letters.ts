// 深層。入口の品で奥の仕事を見せ、二つ目で、誰がその仕事の勘定に含まれたかを示す。
import { BONE, BOG, PEAT, SLIME, SOIL, STRAW, col, grain, line, mound, sheaf } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const DEEP_LETTERS = {
  'gd-order'(m) {
    // 縄の長さを測る枠。短い縄は枠にかからない。
    for (const x of [5, 26]) {
      m.box(x - 2, 6, 0, x + 2, 17, 1, end);
      m.box(x - 1, 9, 1, x + 1, 11, 18, leg);
      m.box(x - 1, 9, 14, x + 1, 11, 15, cord);
    }
    m.box(3, 10, 11, 28, 11, 13, pine);
    for (let x = 6; x < 26; x += 3) m.put(x, 12, 13, coal);
    line(m, [[6, 11, 15], [11, 12, 5], [19, 12, 3], [26, 11, 15]], 1, cord);
    m.box(8, 13, 6, 17, 13, 16, vellum);
    for (let z = 9; z < 16; z += 2) m.box(9, 13, z, 12 + z % 4, 13, z, ink);
    m.put(13, 14, 16, edge);
    m.cyl(16, 14, 6, 7, 1, wax);
  },
  'gd-loom'(m) {
    sheaf(m, [8, 10, 3], [3, 9, 3], 3.2, STRAW, STRAW);
    sheaf(m, [8, 10, 3], [4, 16, 2], 2, STRAW, STRAW, 3);
    for (let i = 0; i < 3; i++) {
      for (let x = 8; x < (i === 2 ? 30 : 23); x++) {
        const t = i * 2.09 + x * 0.65;
        m.ell(x, 11 + Math.cos(t) * 1.7 + Math.max(0, x - 22) * 0.82, 2.6 + Math.sin(t) * 1.5, 1, 1.42, 1.33, i === 2 ? 0x702f17 : i ? cord : ivory);
      }
    }
    for (let z = 2; z < 6; z++) loop(m, 16, 6, z, 5, 4, cord, 1);
    m.box(28, 15, 1, 29, 17, 4, gore);
  },
  'wd-price'(m) {
    // 露店の剣の柄。鞘に括りつけた値札は裏返る。
    m.box(2, 6, 0, 26, 12, 3, old);
    for (const [i, y] of [7, 11, 15].entries()) {
      const z = i === 2 ? 2 : 5, x = 4 + i * 4;
      m.beam([x - 2, y, z], [x + 4, y, z], 1.13, i ? gore : iron);
      m.box(x + 4, y - 3, z, x + 5, y + 3, z + 1, i ? bronze : iron);
      m.box(x + 6, y - 1, z, 28, y + 1, z, i === 1 ? rags : iron);
      m.box(x + 6, y + 1, z + 1, 27, y + 1, z + 1, edge);
    }
    page(m, 16, 10, 7, 8, 8);
    m.beam([13, 14, 5], [16, 14, 7], 0.5, cord);
  },
  'wd-hole'(m) {
    mound(m, 16, 10, 14, 9, 13, col(SOIL));
    for (let y = 9; y < 21; y++) m.ell(17, y, 2, 4.4, 1, 5.4, 0);
    for (let x = 11; x <= 23; x++) m.ell(x, 14, 1 + 7 * Math.sin((x - 11) * Math.PI / 12), 1.5, 2, 1.25, rock);
    m.box(13, 13, 0, 21, 20, 0, 0x171310);
    m.beam([8, 18, 1], [11, 22, 1], 0.91, pine);
    m.box(6, 16, 0, 9, 18, 1, rust);
    m.ell(25, 12, 4, 2, 3, 2, col(BONE));
  },
  'bd-pay'(m) {
    // 勘定の脇の水準器。三角定規の頂点から鉛直の糸を下ろす。
    trestle(m, 3, 5, 24, 13, 9);
    for (const x of [8, 25]) m.beam([x, 7, 10], [17, 7, 21], 1.1, pine);
    m.box(11, 7, 14, 22, 7, 14, oak);
    m.box(17, 8, 11, 17, 8, 21, ivory);
    m.ell(17, 8, 12, 1.2, 1, 2, iron);
    ledger(m, 5, 9, 10);
    for (let x = 22; x <= 25; x += 3) m.cyl(x, 14, 10, x === 22 ? 12 : 10, 1.5, bronze);
  },
  'bd-wall'(m) {
    for (let z = 0; z < 19; z += 5) for (let x = 3; x < 24 - z / 2; x += 10) {
      const u = x + (z % 2) * 4;
      m.box(u, 6, z, u + 8, 12, z + 4, flint);
      m.box(u, 12, z, u + 8, 12, z, rock);
    }
    m.box(11, 11, 3, 21, 13, 13, 0);
    m.box(11, 10, 4, 20, 10, 12, 0x383132);
    for (let z = 5; z < 13; z += 2) m.box(12, 11, z, 15 + z % 5, 11, z, ivory);
    for (const x of [9, 19, 27]) m.box(x - 4, 13 + x % 5, 0, x + 3, 17 + x % 5, 3, rock);
  },
  'cl-oil'(m) {
    trestle(m, 2, 6, 28, 10, 6);
    for (const [i, x] of [6, 15, 24].entries()) {
      const c = [bronze, leaf, ash][i];
      m.ell(x, 9, 11, 3.5, 3.5, 5, c);
      m.cyl(x, 9, 14, 17, 2, c); m.cyl(x, 9, 17, 17, 1, coal);
      m.box(x - 1, 13, 10, x + 1, 13, 12, ivory);
      for (let j = 0; j <= i; j++) m.put(x + j - 1, 14, 11, coal);
    }
    page(m, 10, 13, 7, 10, 6);
    m.box(10, 17, 3, 19, 17, 6, ivory);
    m.box(12, 17, 5, 16, 17, 5, ink);
  },
  'cl-turn'(m) {
    m.box(4, 9, 0, 18, 11, 14, ash);
    for (let i = 6; i <= 16; i += 4) m.box(i, 11, 1, i, 11, 14, old);
    m.box(8, 13, 4, 16, 13, 12, 0x865034);
    for (let i = 0; i < 10; i++) m.put(9 + i * 3 % 7, 13, 5 + i % 6, gold);
    m.cyl(23, 12, 0, 9, 5, end);
    for (const z of [2, 8]) loop(m, 23, 12, z, 5, 5, iron);
    m.cyl(23, 12, 9, 9, 4, 0x304249);
    for (let i = 0; i < 3; i++) m.ell(12 + i * 4, 20 - i * 2, 0, 2, 1, 1, ivory);
  },

  'vd-drum'(m) {
    // 山道の陣太鼓。破れ口を中央まで落とし、裂けた皮の端を残す。
    for (const x of [10, 22]) m.beam([x, 4, 0], [x, 19, 0], 1.5, old);
    m.cyl(16, 11, 2, 13, 8, gore);
    for (let i = 0; i < 16; i++) {
      const a = Math.PI / 8 * i, b = a + Math.PI / 8;
      m.beam([16 + Math.cos(a) * 8, 11 + Math.sin(a) * 8, i % 2 ? 12 : 3], [16 + Math.cos(b) * 8, 11 + Math.sin(b) * 8, i % 2 ? 3 : 12], 0.5, cord);
    }
    for (const z of [3, 13]) loop(m, 16, 11, z, 8, 8, bronze, 1);
    m.cyl(16, 11, 14, 14, 7, ivory);
    m.ell(17, 10, 14, 4.5, 3.4, 6, 0);
    m.ell(17, 10, 10, 4, 3, 2.4, coal);
    m.beam([15, 12, 14], [19, 11, 12], 1, vellum);
    m.beam([7, 12, 15], [21, 19, 15], 0.8, oak);
    m.ell(8, 13, 15, 2, 1.8, 2, old);
  },
  'vd-names'(m) {
    mound(m, 17, 13, 13, 7, 3, flint);
    for (const [x, y, z] of [[4, 7, 1], [18, 4, 2], [12, 9, 3], [6, 16, 2], [19, 14, 4], [14, 18, 2]]) {
      m.box(x, y, z, x + 7, y + 3, z, col(BONE));
      m.put(x + 1, y + 1, z, coal);
      m.box(x + 3, y + 2, z, x + 5, y + 2, z, ink);
      m.beam([x + 1, y + 1, z], [x - 3, y + 3, 0], 0.5, gore);
    }
    m.beam([23, 8, 0], [28, 4, 9], 1.13, col(BONE));
    for (const x of [27, 30]) m.ell(x, 4, 9, 1.6, 2, 1.6, col(BONE));
  },
  'fd-wall'(m) {
    m.box(3, 6, 0, 21, 11, 18, rock);
    for (const z of [2, 8, 15]) m.box(3, 11, z, 21, 11, z, coal);
    for (const x of [14, 17, 20, 25, 28]) {
      const post = x >= 25;
      m.box(x, 12, post ? 0 : 10, x, 13, post ? 20 : 13, iron);
      if (!post) m.put(x, 13, 10, edge);
    }
    m.box(21, 7, 0, 30, 13, 2, rock);
    m.box(19, 11, 16, 30, 13, 17, iron);
    for (const x of [6, 9]) m.beam([x, 12, 4], [x + 1, 12, 7], 0.5, ivory);
    m.box(6, 12, 12, 11, 12, 12, coal);
    m.beam([6, 12, 11], [12, 12, 10], 0.5, ivory);
    loop(m, 12, 15, 0, 4, 3, rust, 1);
  },
  'fd-meal'(m) {
    loop(m, 13, 11, 1, 10, 6, old, 1);
    m.box(4, 8, 0, 8, 12, 2, bronze); m.box(5, 9, 2, 7, 11, 3, old);
    m.ell(16, 14, 4, 7, 5, 4.5, old);
    m.box(10, 14, 5, 22, 18, 7, 0x783e27);
    m.put(16, 18, 7, gold);
    page(m, 14, 5, 6, 7, 9);
    m.beam([24, 11, 1], [27, 16, 1], 1.3, iron);
    m.ell(24, 11, 1, 2, 2, 2, bronze);
  },
  'ad-hymn'(m) {
    m.box(5, 6, 0, 26, 13, 3, flint);
    m.box(7, 7, 4, 24, 11, 13, rock);
    for (const x of [8, 23]) m.cyl(x, 12, 3, 15, 1.5, leaf);
    for (let x = 8; x <= 23; x++) m.box(x, 7, 12, x, 11, 14 + 5 * Math.sin(Math.PI * (x - 8) / 15), flint);
    m.box(15, 12, 13, 16, 12, 17, bronze); m.box(13, 12, 15, 18, 12, 15, gold);
    for (const x of [11, 15, 18]) {
      m.box(x, 12, 10, x + 2, 12, 10, vellum);
      m.box(x, 12, 5, x + 1, 12, 5, 0x446363);
    }
    m.box(6, 11, 6, 25, 13, 7, col(SLIME)); m.box(6, 13, 7, 25, 13, 7, 0x718686);
    m.ell(16, 14, 0, 13, 5, 1, 0x344d51);
  },
  'ad-breath'(m) {
    m.box(2, 8, 0, 28, 12, 10, flint);
    m.box(3, 8, 6, 28, 12, 13, ivory);
    m.box(3, 12, 8, 26, 12, 9, old);
    m.box(11, 12, 7, 16, 12, 8, linen);
    m.ell(24, 10, 12, 5, 5, 3, 0);
    for (let z = 2; z < 7; z++) m.beam([5, 13, z], [21 - z, 13, z], 0.5, col(SLIME));
    m.beam([3, 16, 1], [25, 16, 1], 1.4, grain(BOG, 'x'));
    m.box(11, 15, 1, 14, 17, 2, cord);
  },
  'id-fare'(m) {
    m.cyl(10, 10, 0, 22, 2, grain(BOG, 'z'));
    for (const z of [10, 15]) {
      m.box(3, 11, z, 26, 12, z + 4, oak);
      m.box(6, 13, z + 2, 14, 13, z + 2, ivory);
      for (const x of [19, 23]) m.ell(x, 13, z + 2, 1.5, 0.5, 1.5, bronze);
    }
    loop(m, 10, 10, 5, 3, 3, cord, 1);
    line(m, [[9, 10, 5], [20, 13, 1], [28, 7, 1]], 0.91, cord);
    m.ell(11, 12, 0, 8, 5, 1, col(PEAT));
  },
  'id-boat'(m) {
    for (let x = 1; x <= 30; x++) {
      const r = Math.round(7.5 * Math.sin((x - 1) * Math.PI / 29) ** 0.65 + 0.3);
      m.box(x, 12 - r, 0, x, 12 + r, 1, grain(BOG, 'x'));
      for (const side of [-1, 1]) {
        m.box(x, 12 + side * r, 1, x, 12 + side * r, 5 + Math.max(0, 4 - r), old);
        m.put(x, 12 + side * r, 5 + Math.max(0, 4 - r), oak(x, 4, 3));
      }
    }
    for (const x of [8, 23]) m.box(x, 6, 3, x + 1, 18, 3, end);
    for (const y of [9, 13]) for (const x of [12, 15, 18]) m.beam([x, y + 1, 2], [x + 2, y, 2], 0.5, ivory);
    m.box(26, 7, 2, 31, 14, 9, 0);
  },
  'td-egg'(m) {
    for (let i = 0; i < 9; i++) loop(m, 15 + i % 3, 11 + (i % 4 >> 1), 1 + i % 3, 8 + i % 5, 5 + i % 3, i % 3 ? oak : cord, 0.86);
    m.ell(13, 11, 5, 6, 6, 7, linen);
    m.ell(13, 11, 7, 5, 5, 7, 0); m.box(7, 5, 9, 20, 19, 15, 0);
    m.box(11, 13, 6, 15, 18, 9, 0);
    m.ell(23, 14, 3, 3, 4, 4, linen); m.ell(24, 15, 5, 3, 4, 4, 0);
    m.cyl(13, 11, 5, 7, 3, bronze);
    m.cyl(13, 11, 5, 5, 3.6, gold);
    m.ell(13, 11, 8, 2, 2, 2, bronze);
    m.box(12, 11, 10, 14, 11, 11, gold);
  },
  'td-rope'(m) {
    for (const [x, y] of [[1, 4], [27, 3], [29, 16], [8, 21]]) {
      m.beam([16, 9, 10], [x * 0.56 + 7, y * 0.56 + 4, 4], 3, old);
      m.beam([x * 0.56 + 7, y * 0.56 + 4, 4], [x, y, 1], 1.62, old);
    }
    m.cyl(16, 9, 6, 20, 3.5, grain(BOG, 'z'));
    m.beam([14, 9, 15], [7, 10, 22], 1.7, old);
    for (let z = 10; z <= 14; z += 2) loop(m, 16, 9, z, 4.5, 4.5, cord, 1.13);
    m.beam([15, 14, 11], [18, 19, 1], 1.19, cord);
    m.box(15, 17, 4, 21, 17, 10, ivory);
    for (const z of [6, 8]) m.box(16, 17, z, 20, 17, z, ink);
  },
  'qd-count'(m) {
    for (let i = 0; i < 3; i++) m.box(4 + i, 5, 0, 22 + i, 19 - i * 4, 3 + i * 3, rock);
    m.box(19, 11, 4, 27, 13, 20, end);
    m.box(19, 12, 4, 27, 14, 7, grain(BOG, 'x'));
    for (let z = 9; z <= 19; z += 4) {
      for (const x of [20, 22, 24]) m.box(x, 13, z, x, 13, z + 2, ivory);
      if (z >= 13) m.beam([19, 14, z], [25, 14, z + 1], 0.5, coal);
    }
    m.box(9, 14, 7, 16, 14, 7, 0x486467);
    m.ell(8, 18, 4, 3, 1, 0.6, 0x6c777a);
  },
  'qd-song'(m) {
    // 砕いた石の中に挽き臼の欠片。
    m.cyl(13, 12, 0, 4, 9, rock); m.cyl(13, 12, 3, 4, 2, coal);
    for (let i = 1; i < 8; i++) {
      const a = i * 0.81;
      m.beam([13 + 3 * Math.cos(a), 12 + 3 * Math.sin(a), 4], [13 + 8 * Math.cos(a), 12 + 8 * Math.sin(a), 4], 0.5, old);
    }
    m.box(15, 14, 0, 22, 22, 4, 0);
    m.box(17, 8, 5, 29, 15, 6, pine);
    for (let y = 9; y < 16; y += 2) m.box(18, y, 6, 22 + y % 6, y, 6, coal);
    m.beam([6, 18, 6], [22, 3, 6], 1, oak);
    m.beam([4, 13, 6], [12, 20, 6], 1.3, iron);
  },
  'sd-pit'(m) {
    trestle(m, 2, 6, 27, 12, 11);
    m.box(5, 7, 12, 20, 17, 12, rags);
    for (const x of [4, 21]) m.beam([x, 6, 13], [x, 18, 13], 1.21, ivory);
    loop(m, 13, 12, 12, 5, 4, bronze);
    for (const [x, y] of [[7, 9], [13, 10], [16, 14], [17, 8], [10, 14]]) m.put(x, y, 13, gold);
    page(m, 17, 9, 14, 7, 8);
    m.beam([25, 7, 12], [25, 7, 18], 0.83, bronze);
    for (let i = 0; i < 32; i++) m.put(25 + Math.cos(i * 0.2) * 4, 7, 19 + Math.sin(i * 0.2) * 4, gold);
    m.beam([23, 7, 22], [27, 7, 16], 0.5, iron);
  },
  'sd-ear'(m) {
    m.box(5, 5, 0, 24, 16, 5, oak);
    m.box(5, 4, 5, 24, 5, 14, rags); m.box(6, 5, 6, 23, 5, 13, old);
    m.box(10, 6, 9, 20, 6, 12, ivory);
    m.box(11, 6, 10, 19, 6, 10, ink);
    m.box(6, 6, 4, 23, 15, 5, old);
    for (let i = 0; i < 17; i++) m.ell(8 + i % 6 * 2.7, 8 + (i / 6 | 0) * 3, 5 + i % 2, 1.4, 1.2, 1.5, i % 4 ? 0xe1bb66 : ivory);
    m.box(13, 16, 3, 16, 17, 5, bronze);
    for (const x of [22, 26]) m.ell(x, 19, 1, 1.5, 1, 1.4, 0xe1bb66);
  },
  'md-bed'(m) {
    // 子供の背丈。柱頭と縫い目だけ焼け、糊のきいた白布には煤を乗せない。
    m.box(4, 5, 5, 27, 18, 7, oak);
    m.box(3, 6, 6, 4, 17, 15, pine);
    m.box(3, 6, 14, 4, 17, 15, ash);
    m.box(4, 8, 12, 5, 15, 12, bronze);
    m.box(26, 6, 6, 27, 17, 10, oak);
    for (const x of [4, 27]) for (const y of [5, 18]) {
      const z = x === 4 ? 16 : 11;
      m.box(x - 1, y - 1, 0, x, y, z, leg);
      m.ell(x - 0.5, y - 0.5, z, 1.6, 1.6, 1.7, x === 4 ? ash : bronze);
      m.box(x - 1, y - 1, z - 2, x, y, z - 2, pine);
    }
    m.box(5, 6, 8, 25, 17, 8, ivory);
    m.ell(8, 11, 10, 3.8, 5.5, 2.1, linen);
    m.box(12, 5, 9, 25, 18, 10, col([0xafb0a3, 0x939c9b, 0xadb1ac]));
    m.box(12, 19, 5, 25, 19, 9, linen);
    m.box(11, 5, 11, 13, 18, 11, 0xf4ebdb);
    for (const x of [15, 23]) { m.box(x, 5, 10, x, 18, 10, leaf); m.box(x, 19, 5, x, 19, 9, leaf); }
    m.ell(9, 17, 10, 2, 1, 2, gore); m.ell(10, 17, 12, 1.6, 1.5, 1.5, ivory);
    m.beam([7, 17, 11], [11, 17, 10], 0.5, cord);
  },
  'md-song'(m) {
    // 乳母の譜面台。譜面に重ねて置かれた鍵。
    m.box(6, 8, 0, 24, 13, 2, oak);
    m.box(13, 5, 0, 17, 17, 2, end);
    m.cyl(15, 11, 2, 14, 2, leg); m.cyl(15, 11, 8, 9, 2.7, bronze);
    for (let y = 5; y <= 17; y++) {
      const z = 20 - Math.floor(y / 2);
      m.box(4, y, z - 1, 26, y, z, old);
      m.box(7, y, z + 1, 23, y, z + 1, y % 3 || y === 15 ? vellum : 0x8f7452);
      m.box(8 + y * 5 % 14, y, z + 1, 9 + y * 5 % 14, y, z + 1, coal);
    }
    m.box(4, 17, 11, 26, 18, 14, pine);
    loop(m, 22, 11, 17, 2, 1.6, bronze);
    m.beam([21, 12, 16], [17, 16, 14], 0.6, gold);
    m.box(17, 14, 15, 19, 14, 15, bronze);
  },
  'cd-stone'(m) {
    m.box(4, 7, 0, 27, 15, 2, flint);
    m.box(6, 8, 3, 25, 12, 16, rock);
    m.box(5, 7, 17, 26, 13, 18, flint);
    for (const x of [7, 24]) m.cyl(x, 13, 3, 16, 1.55, ivory);
    for (let z = 5; z < 17; z += 3) {
      m.box(10, 12, z, 21, 12, z, coal);
      m.beam([9, 13, z - 1], [z === 11 ? 13 : 21, 13, z + 1], 0.7, ivory);
    }
    for (let i = 0; i < 13; i++) m.ell(8 + i * 5 % 18, 16 + i % 5, 0, 1.6, 1, 1 + i % 2, rock);
    m.beam([15, 16, 2], [18, 12, 11], 0.57, iron);
  },
  'cd-lot'(m) {
    // 箱と台の間に指が入る隙間を残す。
    trestle(m, 4, 6, 22, 12, 8);
    m.box(8, 7, 11, 23, 16, 19, pine);
    m.box(8, 7, 20, 23, 16, 20, oak);
    m.box(11, 11, 20, 20, 12, 20, coal);
    m.box(13, 11, 20, 16, 11, 23, ivory);
    for (const x of [8, 22]) m.box(x, 7, 9, x + 1, 17, 20, bronze);
    m.box(10, 12, 9, 21, 21, 9, end);
    m.box(11, 16, 10, 14, 19, 10, ivory);
    m.box(16, 20, 9, 18, 21, 10, bronze);
    m.box(15, 17, 13, 17, 17, 17, gore);
    m.cyl(16, 18, 13, 14, 1, wax);
  },
} satisfies Record<string, Carve>;
