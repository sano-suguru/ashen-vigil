// 堤から森、鐘楼へ。水位を記す白木、麻の端、油のすじ、着けたまま剥がれた布。
import { BOG, CLAY, REED, SLIME, col, grain, line, rope, sheaf } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

const alder = grain(BOG, 'z'), moss = col(SLIME), water = 0x253738;
export const FEN_LETTERS = {
  'marsh-dike'(m) {
    m.ell(17, 11, 0, 14, 9, 1.25, water);
    m.box(6, 9, 0, 10, 12, 25, alder);
    m.box(7, 12, 4, 10, 12, 24, ivory);
    for (let z = 5; z < 24; z += 2) m.box(7, 12, z, z % 6 === 5 ? 10 : 8, 12, z, coal);
    m.box(12, 10, 6, 25, 12, 16, oak);
    for (let z = 8; z < 16; z += 3) m.box(14, 12, z, z === 8 ? 23 : 21, 12, z, linen);
    m.beam([8, 10, 13], [25, 10, 11], 0.99, old);
    m.ell(8, 11, 1, 5, 5, 2, moss);
    for (const x of [17, 22]) m.ell(x, 15, 1, 2.1, 4.4, 0.78, coal);
    sheaf(m, [22, 4, 1], [26, 3, 9], 2.34, REED, SLIME);
  },
  'marsh-fork'(m) {
    // 宿場を指す上の矢板には泊まり木と鍵。反対側は森へ一人ずつ。
    m.ell(13, 10, 1, 10, 7, 2, moss);
    m.beam([11, 11, 0], [17, 10, 24], 1.94, alder);
    for (const s of [-1, 1]) {
      const y = s < 0 ? 8 : 13;
      for (let i = 0; i < 3; i++) {
        m.box(8, y, 16 + i, 25 + i * 2, y, 21 - i, pine);
        m.box(7 - i * 2, y, 8 + i, 22, y, 13 - i, oak);
      }
      m.box(10, y, 18, 20, y, 19, ink);
      m.box(10, y, 10, 15, y, 10, ivory);
      m.box(17, y, 9, 20, y, 11, leaf);
      m.box(22, y, 15, 23, y, 18, bronze);
      m.ell(22, y + s, 14, 1.9, 0.77, 2.12, gold);
      m.box(22, y + s, 9, 22, y + s, 13, bronze);
      m.box(22, y + s, 9, 24, y + s, 10, bronze);
    }
    m.ell(19, 13, 0, 8, 6, 0.72, water);
  },
  'marsh-kiln'(m) {
    // 薪の小口に、表に出せない荷の勘定を残す。
    for (let i = 0; i < 8; i++) {
      const x = 6 + i % 3 * 7 + (i > 5 ? 3 : 0), z = 2 + 4 * Math.floor(i / 3);
      m.beam([x, 5, z], [x, 14 + i % 2, z], 2.93, i % 2 ? ash : alder);
      m.ell(x, 15 + i % 2, z, 2.6, 0.9, 2.1, i < 3 ? pine : old);
    }
    m.box(9, 8, 12, 17, 18, 12, vellum);
    for (const y of [10, 12, 14, 16]) m.box(10, y, 12, 14 + y % 3, y, 12, ink);
    m.box(9, 18, 7, 17, 18, 11, ivory);
    m.box(11, 18, 9, 15, 18, 9, ink);
    loop(m, 24, 13, 2, 4.1, 4.8, rust, 1);
    m.ell(25, 18, 1, 1.7, 2, 1.4, bronze);
  },
  'marsh-graves'(m) {
    m.ell(15, 12, 0, 15, 10, 1.42, water);
    for (const [x, y, h] of [[6, 5, 8], [24, 6, 12]]) {
      m.box(x - 3, y, 1, x + 3, y + 3, h, flint);
      m.ell(x, y + 1, h, 4.26, 2.54, 2.56, moss);
    }
    for (let z = 0; z < 15; z++) {
      const x = 15 - z / 5;
      m.box(x - 5, 11, z, x + 5, 14, z, z > 3 ? rock : moss);
      if (z > 5 && z % 3 === 0) m.box(x - 3, 14, z, x + 3, 14, z, ivory);
    }
    m.ell(12, 13, 14, 6.63, 3.1, 2.77, moss);
    m.ell(8, 14, 12, 1.5, 1.56, 4.44, moss);
    m.ell(18, 17, 1.2, 2.75, 2.24, 1.64, bronze);
    m.beam([16, 17, 2], [13, 15, 5], 0.66, cord);
    m.ell(16, 17, 0, 5, 3, 1.51, alder);
  },
  'abbey-rule'(m) {
    for (const x of [5, 24]) {
      m.cyl(x, 9, 0, 19, 2.14, alder);
      for (const z of [4, 6, 17]) loop(m, x, 9, z, 2.6, 2.6, cord, 0.75);
    }
    m.box(4, 12, 6, 26, 13, 16, oak);
    for (let i = 0; i < 3; i++) m.box(7, 13, 8 + 3 * i, 21 - i * 2, 13, 8 + 3 * i, ivory);
    // 名を残した一人につき切り込み一つ。列の最後で筆が落ちた。
    m.box(3, 14, 1, 27, 22, 2, old);
    for (let i = 0; i < 70; i++) m.put(5 + 2 * (i % 10), 15 + Math.floor(i / 10), 2, i % 3 ? ink : 0xb39164);
    m.beam([17, 22, 3], [26, 16, 3], 0.62, bronze);
    m.ell(25, 16, 4, 1.63, 1.4, 1, ash);
  },
  'abbey-order'(m) {
    // 鳴らす順と、指をかける三つの穴。塗りつぶされた写字生の名。
    m.box(6, 7, 0, 26, 11, 16, rock);
    m.box(5, 6, 16, 27, 12, 18, flint);
    m.box(7, 11, 4, 24, 12, 15, ivory);
    m.box(9, 12, 6, 22, 12, 6, coal);
    for (let i = 0; i < 3; i++) {
      const x = 11 + 5 * i, y = 9 + i * 2;
      m.box(x - 1, 12, y, x + 1, 12, y + 1, i === 1 ? rust : ink);
      if (i === 1) m.put(x, 12, y + 1, 0xb6a685);
      m.ell(x, 12, 4, 1.51, 2.1, 1.5, 0);
      m.box(x - 1, 10, 3, x + 1, 10, 5, ash);
    }
    m.box(12, 15, 0, 24, 19, 1, old);
    m.beam([13, 17, 1], [23, 20, 2], 0.54, linen);
  },
  'abbey-wing'(m) {
    m.box(7, 4, 0, 9, 16, 5, leg);
    m.box(22, 4, 0, 24, 16, 5, leg);
    m.beam([4, 12, 6], [28, 12, 6], 2.4, oak);
    for (let x = 10; x < 23; x++) {
      const center = x > 12 && x < 20;
      m.ell(x, 12, 6, 1, 4.15, 4.15, center ? ivory : cord);
      if (x === 16) m.ell(x, 12, 6, 1, 4.42, 4.42, gore);
    }
    m.box(13, 15, 0, 19, 21, 4, ivory);
    m.box(16, 15, 4, 16, 21, 4, gore);
    m.box(14, 17, 4, 18, 17, 4, gore);
    rope(m, [19, 13, 10], [26, 21, 0], 2, cord);
    loop(m, 25, 17, 0, 4, 5, cord, 0.83);
  },
  'inn-sign'(m) {
    m.box(7, 8, 0, 9, 12, 23, leg);
    m.box(5, 9, 21, 27, 11, 23, old);
    m.beam([10, 10, 16], [15, 10, 21], 1, leg);
    for (const x of [14, 23]) m.box(x, 11, 13, x, 11, 20, iron);
    m.ell(19, 12, 11, 9.1, 1.45, 6.5, pine);
    m.box(15, 13, 8, 22, 13, 8, old);
    for (const x of [15, 18, 21]) m.box(x, 13, 11, x + 1, 13, 13, gold);
    for (let i = 0; i < 6; i++) m.box(11 + 3 * i, 13, 5, 11 + 3 * i, 13, 7, ivory);
    m.cyl(8, 10, 0, 3, 4, moss);
    loop(m, 20, 13, 0, 5, 4, iron, 0.74);
  },
  'inn-doctor'(m) {
    // 面の嘴が、帳面に挟んだ往診の切符の一枚に掛かる。
    m.box(5, 5, 0, 26, 17, 3, pine);
    ledger(m, 10, 7, 4, gore);
    for (let i = 0; i < 4; i++) {
      m.box(11 + i * 4, 17, 5, 13 + i * 4, 21 - i % 2, 5, i % 2 ? vellum : leaf);
      m.put(12 + i * 4, 19, 5, wax);
    }
    m.ell(10, 10, 9, 5.82, 5.3, 5, ivory);
    for (const x of [7, 13]) {
      m.ell(x, 14, 10, 2, 1.33, 2.26, bronze);
      m.ell(x, 15, 10, 1.4, 1, 1.47, coal);
    }
    line(m, [[10, 14, 8], [11, 18, 9], [13, 21, 6]], 1.55, ivory);
  },
  'inn-book'(m) {
    trestle(m, 3, 6, 25, 13, 9);
    m.box(5, 6, 10, 18, 17, 11, rags);
    m.box(6, 7, 12, 17, 16, 12, vellum);
    for (let i = 0; i < 4; i++) m.box(7, 8 + i * 2, 12, i ? 11 : 9, 8 + i * 2, 12, ink);
    m.box(12, 7, 12, 12, 16, 12, rust);
    // 出立の欄は空。返さなかった部屋の鍵が一つ。
    loop(m, 23, 10, 11, 2.25, 2.34, bronze, 0.87);
    m.box(23, 12, 10, 23, 16, 11, bronze);
    m.box(24, 15, 11, 25, 16, 11, gold);
    m.box(3, 7, 10, 4, 8, 16, alder);
    m.beam([4, 8, 17], [10, 8, 17], 0.55, iron);
  },
  'inn-wing'(m) {
    // つかえた小瓶で紙が戸の下から押し戻されている。
    for (let x = 6; x <= 24; x += 3) m.box(x, 6, 3, x + 2, 8, 17 - x % 2, x % 2 ? alder : leg);
    m.box(6, 9, 3, 26, 10, 5, iron);
    m.box(23, 10, 4, 24, 11, 16, bronze);
    m.box(3, 4, 0, 5, 11, 17, alder);
    m.box(27, 4, 0, 29, 11, 17, alder);
    page(m, 10, 8, 1, 12, 10);
    for (let i = 0; i < 2; i++) {
      const x = 9 + i * 9, y = 18 - i * 6;
      m.beam([x - 2, y, 3], [x + 2, y, 3], 1.85, leaf);
      m.beam([x + 2, y, 3], [x + 4, y, 3], 0.88, gold);
      m.box(x, y - 1, 4, x + 1, y + 1, 4, linen);
    }
  },
  'tree-boards'(m) {
    // 一枚だけ裏を向いた、結び紐の長さが違う札。
    for (const x of [4, 25]) m.box(x, 7, 0, x + 2, 9, 17, alder);
    m.beam([3, 9, 17], [28, 8, 20], 1.31, old);
    for (let i = 0; i < 4; i++) {
      const x = 7 + i * 5.5, z = [7, 3, 8, 5][i];
      line(m, [[x - 2, 9, 18], [x, 14, z + 5], [x + 2, 9, 18]], 0.53, cord);
      m.box(x - 2, 13, z, x + 2, 14, z + 6, i === 2 ? ivory : pine);
      if (i === 2) {
        m.box(x, 14, z, x, 14, z + 3, coal);
        for (const j of [-2, 0, 2]) m.beam([x, 14, z + 2], [x + j, 14, z + 5], 0.5, wax);
      } else for (let j = 0; j < 2; j++) m.box(x - 1, 14, z + j * 2 + 1, x + 1, 14, z + j * 2 + 1, ink);
    }
    m.ell(19, 9, 1, 10, 5, 1.54, moss);
  },
  'tree-letter'(m) {
    line(m, [[5, 6, 0], [9, 9, 3], [10, 10, 11], [19, 12, 17], [28, 7, 19]], 1.7, alder);
    for (const [x, y] of [[2, 12], [9, 2], [13, 18]]) m.beam([9, 9, 3], [x, y, 0], 1.23, alder);
    line(m, [[10, 10, 10], [4, 12, 16], [1, 12, 20]], 0.83, old);
    m.beam([12, 11, 14], [14, 7, 17], 1.16, old);
    m.ell(14, 7, 17, 1.42, 1.27, 1.21, pine);
    m.beam([21, 11, 18], [24, 13, 22], 0.72, old);
    m.box(17, 12, 11, 23, 14, 17, vellum);
    for (const z of [13, 15]) m.box(18, 14, z, 22, 14, z, ink);
    m.box(20, 12, 10, 20, 14, 18, gore);
    m.ell(12, 9, 1, 8, 6, 2, moss);
  },
  'tree-wing'(m) {
    for (let i = 0; i < 10; i++) loop(m, 11, 12, i, 6 + i / 4, 6 + i / 4, i === 2 || i === 7 ? iron : alder, 0.89);
    m.cyl(11, 12, 1, 4, 6.3, gore);
    m.cyl(11, 12, 5, 5, 6.2, 0x421619);
    m.box(12, 16, 6, 17, 20, 10, 0);
    m.ell(16, 18, 1, 7, 4.1, 1.44, gore);
    line(m, [[6, 6, 9], [3, 2, 10], [17, 3, 13], [18, 11, 8]], 0.58, iron);
    m.cyl(24, 12, 0, 7, 3.64, col(CLAY));
    m.cyl(24, 12, 7, 7, 2.45, gore);
    m.box(23, 15, 3, 25, 15, 5, ivory);
    m.beam([21, 14, 5], [21, 18, 3], 0.68, rust);
  },
  'chapel-rule'(m) {
    m.box(6, 6, 0, 24, 10, 14, flint);
    m.box(8, 11, 4, 22, 11, 13, bronze);
    m.box(10, 11, 11, 20, 11, 11, ivory);
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 4;
      m.cyl(x, 9, 15, 17, 1.55, iron);
      m.cyl(x, 9, 17, 17, 1.05, i ? coal : ivory);
      m.box(x + 1, 11, 6, x + 1, 11, 8, i === 1 ? linen : ash);
      if (i !== 1) m.box(x + 1, 11, 7, x + 2, 11, 7, rock);
    }
    m.box(4, 10, 0, 26, 16, 2, rock);
    m.ell(15, 15, 2, 7, 3.34, 1.22, moss);
    m.cyl(9, 14, 3, 4, 2.25, wax);
  },
  'chapel-keeper'(m) {
    m.cyl(15, 11, 0, 4, 9.7, rock);
    m.cyl(15, 11, 5, 6, 9.2, ivory);
    page(m, 9, 9, 7, 12, 10);
    for (const [x, y, h] of [[8, 7, 10], [14, 4, 15], [21, 7, 7]]) {
      m.cyl(x, y, 7, 8, 3.11, bronze);
      m.cyl(x, y, 9, h + 2, 1.77, linen);
      m.put(x, y, h + 3, coal);
      m.ell(x + 1, y + 1, 8, 3, 1.68, 0.84, ivory);
    }
    m.box(21, 18, 0, 24, 19, 5, iron);
    loop(m, 22, 18, 5, 2.54, 1.37, bronze, 0.6);
    m.beam([21, 14, 6], [24, 17, 5], 1.11, ivory);
  },
  'chapel-wing'(m) {
    m.ell(11, 11, 6, 7.5, 6.6, 7.2, col(CLAY));
    m.cyl(11, 11, 10, 15, 3.42, col(CLAY));
    m.cyl(11, 11, 15, 16, 4.2, rust);
    m.cyl(11, 11, 16, 16, 3, old);
    line(m, [[8, 11, 13], [4, 10, 12], [2, 10, 9], [5, 10, 6]], 1, rust);
    m.box(18, 6, 0, 29, 18, 2, oak);
    page(m, 19, 7, 3, 9, 10);
    for (const y of [11, 15]) m.beam([21, y, 3], [24, y - 1, 3], 0.55, wax);
    m.ell(16, 17, 1, 4.56, 3, 1.2, ink);
    m.beam([12, 13, 15], [12, 17, 7], 0.77, bronze);
  },
  'den-name'(m) {
    // 長すぎる名。裏革の継ぎ目を越えて綴ってある。
    for (let z = 0; z <= 5; z++) loop(m, 14, 11, z, 10, 8, z === 0 || z === 5 ? bronze : old, 0.91);
    for (let i = 0; i < 16; i++) {
      const a = (i - 4) * Math.PI / 12;
      m.box(14 + Math.sin(a) * 9, 11 - Math.cos(a) * 7, 2, 14 + Math.sin(a) * 9, 11 - Math.cos(a) * 7, 4, ivory);
    }
    m.box(9, 14, 1, 14, 21, 6, 0);
    m.beam([10, 18, 3], [2, 21, 1], 2.46, rust);
    loop(m, 16, 17, 5, 3, 2.51, bronze, 0.85);
    m.beam([19, 18, 5], [27, 20, 1], 0.9, iron);
    m.ell(26, 20, 1, 2, 2, 1, edge);
  },
  'salt-count'(m) {
    for (const x of [6, 17, 24]) {
      const h = x === 6 ? 10 : x === 17 ? 8 : 6;
      m.ell(x, 10, h / 2, 5.5, 6, h / 2 + 1, x === 17 ? alder : cord);
      m.cyl(x, 10, h, h + 2, 2.48, ivory);
      loop(m, x, 10, h + 1, 2.5, 2.5, rust, 0.71);
    }
    m.ell(19, 17, 1, 10, 5, 1.7, linen);
    m.box(6, 13, 1, 19, 21, 4, end);
    page(m, 7, 13, 5, 11, 8);
    m.box(7, 13, 5, 7, 21, 5, iron);
    m.box(12, 16, 5, 14, 17, 5, wax);
    m.put(23, 17, 3, edge);
  },
} satisfies Record<string, Carve>;
