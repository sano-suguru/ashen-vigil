// 中層。動かせる仕掛けと取り違えないよう、既に使った道具や、作業の後に残る物を彫る。
import { BONE, BOG, CLAY, PEAT, col, drape, grain, line, mound } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const MID_LETTERS = {
  'gallowsmid-a'(m) {
    // 三つの行き先を指す板。真ん中の札に印がない。
    m.cyl(16, 10, 0, 21, 1.8, leg);
    for (const [x, z, side] of [[6, 15, -1], [16, 10, 1]]) {
      m.box(x, 10, z, x + 10, 12, z + 4, side > 0 ? pine : oak);
      const tip = side > 0 ? x + 10 : x;
      for (let j = 1; j <= 3; j++) m.box(tip + j * side, 11, z + j - 1, tip + j * side, 12, z + 5 - j, oak);
      m.box(x + 2, 12, z + 2, x + 8, 12, z + 2, ivory);
    }
    m.box(13, 12, 4, 18, 12, 10, cord); m.put(16, 13, 9, iron(16, 12, 10));
    mound(m, 15, 10, 9, 7, 3, col(PEAT));
    m.ell(10, 15, 3, 3, 2, 3, col(BONE)); m.box(9, 17, 3, 11, 17, 4, old);
  },
  'gallowsmid-b'(m) {
    mound(m, 17, 12, 14, 10, 4, col(CLAY));
    m.ell(18, 11, 3, 9, 6, 4, 0x110f10);
    m.ell(18, 11, 5, 8, 5, 4, 0);
    for (const x of [9, 18, 25]) m.box(x, 16, 1, x + 4, 18, 3, old);
    m.beam([17, 11, 2], [8, 12, 19], 1.1, pine);
    m.beam([16, 11, 3], [14, 11, 7], 1.5, rust);
    m.box(5, 11, 19, 11, 13, 20, oak);
    m.box(8, 11, 20, 10, 13, 20, cord);
  },
  'fortmid-a'(m) {
    m.cyl(13, 12, 0, 11, 7, leg);
    for (const z of [2, 10]) loop(m, 13, 12, z, 7, 7, iron, 1);
    m.cyl(13, 12, 7, 11, 5.8, 0);
    m.cyl(13, 12, 7, 8, 6, 0x26363a);
    m.ell(11, 12, 8, 1.6, 3, 1, 0x838871);
    m.put(11, 14, 9, coal);
    m.box(16, 12, 12, 21, 18, 12, ivory);
    m.box(16, 18, 4, 21, 18, 12, vellum);
    for (let z = 6; z <= 10; z += 2) m.box(17, 18, z, 20, 18, z, ink);
    for (let j = 0; j < 4; j++) loop(m, 23 + j, 13 - j * 2, j % 2, 2, 1.7, iron);
  },
  'fortmid-b'(m) {
    for (const x of [5, 13, 21]) {
      const h = x === 5 ? 19 : x === 13 ? 26 : 12;
      m.box(x, 7, 0, x + 6, 12, h, flint);
      for (let z = 5; z < h; z += 6) m.box(x, 12, z, x + 6, 12, z, rock);
    }
    for (const z of [14, 21]) for (const x of [14, 16, 18]) m.beam([x, 13, z], [x + 1, 13, z + 2], 0.5, ivory);
    m.ell(12, 11, 0, 11, 8, 2, 0x26363a);
    m.box(6, 13, 7, 27, 13, 8, grain(BOG, 'x'));
    loop(m, 9, 15, 2, 3, 2, iron);
  },
  'swordsmid-a'(m) {
    m.ell(13, 10, 4, 10, 6, 4, rags);
    m.ell(18, 15, 3, 10, 5, 3.6, gore);
    for (const x of [9, 20]) m.beam([x, 4, 3], [x, 18, 8], 0.81, cord);
    page(m, 10, 6, 9, 10, 10);
    loop(m, 23, 14, 7, 2.5, 2.5, bronze);
    m.beam([20, 14, 7], [25, 14, 7], 0.54, gold);
    m.box(7, 15, 7, 10, 18, 7, iron); m.box(8, 14, 8, 9, 19, 8, edge);
  },
  'swordsmid-b'(m) {
    m.beam([3, 9, 0], [28, 10, 3], 1.34, oak);
    for (let x = 4; x < 28; x++) for (let y = 5; y <= 17 + x * 3 % 5; y++) {
      const z = 3 + Math.round(1.4 * Math.sin((x + y / 5) * 0.75));
      const pal = y < 12 + x % 2 ? rags : gore;
      m.box(x, y, 0, x, y, z, pal);
      if (y === 12 && x % 2 === 0) m.box(x, y - 1, z, x + 1, y + 1, z, ivory);
      if (x === 10 && y > 13 || x === 21 && y < 11) m.put(x, y, z, gold);
    }
    line(m, [[14, 12, 5], [19, 18, 4], [25, 20, 1], [27, 17, 1]], 0.5, cord);
  },
  'bridgemid-a'(m) {
    // 当直の三人が使った杯。日記は三人分あるようには見せない。
    trestle(m, 1, 5, 29, 14, 10);
    ledger(m, 12, 9, 11, rags);
    for (const [x, y] of [[5, 9], [12, 6], [6, 16]]) {
      m.cyl(x, y, 11, 15, 2, iron);
      m.cyl(x, y, 15, 15, 1.34, coal);
      m.put(x, y + 2, 15, edge);
    }
    m.box(20, 6, 11, 27, 6, 11, cord);
  },
  'bridgemid-b'(m) {
    m.box(2, 6, 0, 28, 16, 3, rock);
    for (const x of [6, 15, 24]) {
      const u = x + (x - 15) * 0.3, z = 20 - (x === 6 ? 0 : x === 24 ? 6 : 3);
      m.cyl(x, 11, 4, 7, 3, iron);
      m.beam([x, 11, 6], [u, 11, z], 1.25, pine);
      m.cyl(u, 11, z - 3, z, 2, cord);
      m.cyl(u, 11, z, z + 3, 2.36, ash);
      m.put(u, 13, z + 1, 0x8f5336);
      m.ell(x, 15, 4, 2, 1.4, 0.8, ash);
    }
  },
  'abbeymid-a'(m) {
    // 石抱きの手順。蝋を貰える灯台と離して、石そのものに書き付けてある。
    m.box(6, 5, 0, 23, 13, 11, rock);
    m.box(9, 6, 12, 20, 13, 14, flint);
    for (const x of [8, 21]) {
      line(m, [[x, 4, 1], [x, 6, 13], [x, 14, 13], [x, 15, 1]], 0.98, cord);
      loop(m, x, 17, 1, 3.2, 3.6, cord);
    }
    for (let z = 3; z <= 10; z += 2) m.box(11, 13, z, 13 + z % 7, 13, z, ivory);
    m.box(14, 12, 10, 14, 13, 14, bronze); m.box(12, 13, 12, 16, 13, 12, gold);
  },
  'abbeymid-b'(m) {
    m.box(3, 5, 0, 26, 16, 3, end);
    m.box(3, 5, 4, 26, 16, 4, leaf);
    for (const y of [6, 15]) m.box(3, y, 5, 26, y, 5, bronze);
    for (const x of [7, 13, 19, 24]) for (const y of [9, 13]) {
      if (x === 19) m.ell(x, y, 6, 1.8, 1.8, 1.8, 0xeac981);
      else {
        m.ell(x, y, 5, 2, 1.4, 1.6, cord);
        m.put(x, y, 6, ink);
      }
    }
    drape(m, 11, 17, 18, 17, 4, 5, () => 0x6f714e, 2, 0.5, 0.2);
  },
  'innmid-a'(m) {
    trestle(m, 4, 6, 23, 11, 9);
    m.box(6, 5, 10, 25, 6, 23, old);
    m.box(4, 4, 23, 27, 8, 24, oak);
    for (let i = 0; i < 10; i++) {
      const x = 8 + (i % 5) * 4, z = i < 5 ? 16 : 10;
      m.ell(x, 7, z + 4, 1.4, 0.5, 1.4, bronze); m.put(x, 7, z + 4, coal);
      m.box(x, 7, z, x, 7, z + 3, gold);
      m.put(x + 1, 7, z, gold);
    }
    ledger(m, 9, 8, 10);
  },
  'innmid-b'(m) {
    // 移動する寝台とは別の、外から閂を押し込む小窓。枕が覗く。
    m.box(4, 7, 0, 26, 12, 17, leg);
    m.box(6, 6, 7, 17, 12, 15, 0);
    m.box(6, 9, 7, 17, 12, 8, linen);
    m.ell(10, 10, 10, 3.5, 2, 2.2, vellum);
    for (const x of [6, 11, 16]) m.box(x, 13, 7, x + 1, 13, 16, old);
    m.box(17, 13, 4, 29, 15, 6, iron); m.box(22, 14, 5, 23, 16, 9, bronze);
    m.box(27, 11, 0, 29, 13, 13, old);
    m.box(19, 13, 10, 24, 13, 14, pine);
    for (const x of [20, 23]) m.box(x, 14, 11, x, 14, 13, ivory);
  },
  'treemid-a'(m) {
    m.cyl(13, 9, 0, 15, 3, grain(BOG, 'z'));
    m.beam([14, 9, 8], [26, 8, 22], 2.2, old);
    m.beam([12, 9, 11], [3, 9, 17], 0.91, oak);
    for (const [x, z, w] of [[4, 17, 5], [23, 19, 11]]) {
      m.box(x, 10, 12, x, 10, z, cord);
      m.box(x - 2, 10, 6, x - 2 + w, 11, 12, pine);
      m.box(x - 1, 11, 9, x + w - 4, 11, 9, coal);
    }
    m.ell(13, 10, 1, 6, 4, 2, old);
    m.beam([14, 12, 4], [18, 19, 0], 1.61, old);
  },
  'treemid-b'(m) {
    for (let i = 0; i < 3; i++) loop(m, 10 + i, 11, 2 + i, 6, 5, cord, 1.35);
    line(m, [[4, 15, 1], [15, 18, 1], [21, 11, 2], [14, 8, 4], [17, 15, 3]], 1, ivory);
    m.beam([16, 14, 5], [25, 8, 3], 2.4, bronze);
    m.ell(25, 8, 3, 1.7, 2, 1.3, coal);
    page(m, 21, 12, 2, 7, 6, true);
    m.box(22, 12, 0, 27, 17, 1, leaf);
  },
  'chapelmid-a'(m) {
    m.box(6, 6, 0, 25, 15, 3, rock);
    m.box(7, 7, 4, 24, 9, 19, end);
    m.box(6, 6, 19, 25, 11, 20, pine);
    m.box(9, 10, 5, 23, 10, 18, ivory);
    for (let i = 0; i < 5; i++) {
      const z = 16 - i * 2;
      m.box(11, 10, z, 12, 10, z, i === 4 ? wax : ink);
      m.box(15, 10, z, 18 + i % 4, 10, z, ink);
      m.cyl(9 + 3 * i, 14, 4, 4 + i, 1, i < 4 ? bronze : ash);
    }
  },
  'chapelmid-b'(m) {
    // 坐ると外が見える。座面と窓の間のすり跡を残す。
    m.box(7, 3, 0, 24, 5, 6, rock);
    for (const x of [8, 23]) m.box(x, 3, 6, x + 1, 5, 22, flint);
    m.box(7, 2, 21, 25, 5, 23, flint);
    m.box(10, 4, 7, 22, 4, 20, 0x547788);
    m.box(15, 5, 7, 16, 5, 20, iron); m.box(10, 5, 16, 22, 5, 16, iron);
    for (const x of [11, 20]) {
      m.box(x, 8, 0, x, 14, 0, pine);
      for (const y of [11, 19]) m.box(x, y, 0, x + 1, y + 1, y === 11 ? 8 : 16, leg);
    }
    m.box(10, 10, 8, 22, 20, 9, oak);
    m.box(11, 19, 13, 21, 20, 15, pine);
    m.box(19, 13, 10, 21, 17, 10, ivory);
  },
  'quarrymid-a'(m) {
    // 飯と酒を載せる橇。曳き縄に数え歌の札を通してある。
    for (const y of [6, 16]) {
      m.box(4, y, 0, 24, y + 1, 2, old);
      m.beam([24, y, 1], [28, y, 4], 1, leg);
      m.beam([27, y, 4], [31, 11, 1], 0.5, cord);
    }
    for (let x = 5; x <= 24; x += 4) m.box(x, 4, 3, x + 2, 18, 4, end);
    m.cyl(10, 12, 5, 7, 3.7, old);
    m.cyl(10, 12, 7, 7, 3, ivory);
    m.ell(16, 7, 8, 3, 3, 4, col(CLAY));
    m.cyl(16, 7, 11, 13, 1.6, col(CLAY));
    m.box(19, 9, 5, 27, 15, 5, pine);
    for (let y = 10; y <= 14; y += 2) m.box(20, y, 5, 25, y, 5, coal);
  },
  'quarrymid-b'(m) {
    for (const x of [8, 21]) m.beam([x, 11, 0], [x, 6, 21], 1.35, leg);
    for (const z of [3, 8, 13, 18]) m.box(8, 10 - Math.floor(z / 4), z, 21, 11 - Math.floor(z / 4), z + 1, pine);
    m.box(6, 10, 2, 23, 18, 3, oak);
    m.ell(15, 13, 9, 7, 5, 6, flint);
    for (const x of [11, 19]) {
      line(m, [[x, 18, 3], [x, 17, 12], [x, 14, 16], [x, 6, 14]], 0.95, cord);
      line(m, [[x, 8, 4], [x, 3, 9], [x, 2, 16], [x, 6, 18]], 1.13, old);
    }
    m.box(7, 17, 8, 22, 17, 9, cord);
  },
  'valleymid-a'(m) {
    m.box(6, 5, 0, 26, 16, 2, grain(BOG, 'y'));
    for (let i = 0; i < 7; i++) {
      const y = 6 + i * 1.6, z = i % 2 ? 4 : 6, c = col(BONE);
      m.beam([4, y, z], [27, y + 1, z], i === 3 ? 2 : 1, c);
      m.ell(4, y, z, 1.66, 1.42, 1.54, c);
      m.ell(27, y + 1, z, 1.6, 1.7, 1.5, c);
    }
    for (const x of [9, 22]) m.box(x, 5, 7, x + 1, 18, 8, gore);
    m.box(11, 6, 8, 21, 16, 8, old);
    page(m, 12, 7, 9, 8, 9);
  },
  'valleymid-b'(m) {
    for (let z = 0; z < 9; z++) {
      const r = 5 + z * 0.36;
      loop(m, 13, 10, z, r, r * 0.84, z % 2 ? cord : oak, 0.86);
    }
    m.ell(13, 10, 6, 6, 5, 3, col(BONE));
    for (let x = 9; x <= 17; x += 4) m.cyl(x, 10, 7, 11 + x % 5, 1, ivory);
    m.box(12, 19, 1, 28, 21, 2, pine);
    for (let x = 13; x < 29; x += 3) m.box(x, 14, 0, x, 19, 2, pine);
    m.box(23, 12, 1, 24, 17, 1, ivory);
    m.ell(24, 13, 2, 1.55, 1, 1, ivory);
  },
  'towermid-a'(m) {
    // 写字板と削り屑。何度もなぞった幅の広い文字。
    m.box(3, 5, 0, 26, 18, 2, oak);
    m.box(4, 6, 3, 25, 17, 3, 0x313135);
    for (let x = 6; x <= 21; x += 5) {
      m.beam([x, 7, 3], [x + 3, 11, 3], 0.5, linen);
      if (x < 21) m.box(x, 9, 3, x + 3, 9, 3, ivory);
      if (x < 16) m.box(x, 7, 3, x, 11, 3, ivory);
      m.box(x, 14, 3, x + 1, 14, 3, ink);
    }
    m.beam([9, 18, 4], [23, 11, 4], 0.5, edge);
    m.ell(25, 10, 5, 2, 1.3, 0.8, ivory);
    for (let i = 0; i < 12; i++) m.put(5 + i * 7 % 15, 19 + i % 3, 0, 0xbabaad);
  },
  'towermid-b'(m) {
    m.box(5, 7, 0, 24, 17, 2, rags);
    page(m, 6, 7, 3, 8, 10);
    for (let y = 7; y <= 17; y++) {
      m.box(14, y, 3, 16 + y % 3, y, 3, ivory);
      if (y % 3 === 2) m.put(14, y, 3, wax);
    }
    m.box(16, 4, 5, 27, 14, 5, vellum);
    m.beam([17, 5, 4], [20, 4, 3], 1, cord);
    for (const [x, y] of [[21, 5], [22, 8], [26, 8], [23, 10], [24, 13], [21, 11], [18, 13], [19, 10], [17, 8], [20, 8]]) m.put(x, y, 5, coal);
    m.beam([17, 15, 4], [27, 18, 2], 0.5, cord);
    m.beam([25, 15, 2], [27, 20, 1], 0.5, edge);
  },
  'manormid-a'(m) {
    // 皿の束に一枚だけ伏せて、蓋に献立を挟む。
    m.box(2, 6, 0, 28, 17, 2, oak);
    for (let i = 0; i < 6; i++) {
      m.cyl(9, 11, 3 + 2 * i, 3 + 2 * i, 4, iron);
      m.cyl(9, 11, 4 + 2 * i, 4 + 2 * i, 5, edge);
    }
    m.cyl(21, 12, 3, 3, 6, bronze);
    m.ell(21, 12, 4, 5.7, 5.7, 5, iron); m.cyl(21, 12, 9, 10, 1.3, bronze);
    page(m, 12, 7, 11, 8, 10, true);
    m.box(18, 6, 11, 20, 7, 11, bronze);
  },
  'manormid-b'(m) {
    // 裏口の下半分に打った板と、釘を打ち損じた踏み台。
    m.box(3, 7, 0, 25, 9, 16, leg);
    for (let x = 5; x < 25; x += 4) m.box(x, 9, 0, x, 9, 15, old);
    for (const z of [5, 10]) {
      m.beam([2, 11, z - 2], [27, 11, z + 2], 1.35, pine);
      for (const x of [4, 21, 24]) m.ell(x, 13, z - 2 + x / 6, 0.7, 1, 0.75, edge);
    }
    m.box(10, 13, 0, 26, 18, 2, oak);
    m.beam([18, 18, 3], [25, 15, 4], 0.77, old);
    m.beam([17, 16, 3], [19, 20, 3], 1.21, iron);
    m.box(12, 16, 2, 12, 16, 4, edge);
  },
  'cryptmid-a'(m) {
    m.box(4, 5, 0, 26, 17, 4, end);
    page(m, 6, 6, 5, 11, 11);
    m.cyl(21, 9, 5, 10, 3, old);
    m.cyl(21, 9, 10, 10, 2, coal);
    m.beam([21, 9, 9], [27, 6, 18], 0.75, leg);
    m.beam([25, 7, 15], [30, 4, 21], 1.25, linen);
    for (const x of [19, 23]) m.box(x, 14, 5, x + 2, 17, 5, x === 19 ? vellum : ash);
  },
  'cryptmid-b'(m) {
    m.box(5, 6, 0, 25, 17, 7, old);
    m.box(6, 7, 4, 24, 16, 7, 0);
    for (let i = 0; i < 18; i++) {
      const x = 7 + i % 6 * 3, y = 8 + Math.floor(i / 6) * 3;
      const z = 7 + i * 7 % 6;
      m.box(x, y, 4, x + 2, y + 1, z, i % 3 ? vellum : linen);
      m.put(x + 1, y + 1, z - 1, cord(x, y, z));
    }
    for (const x of [6, 23]) m.box(x, 5, 0, x + 1, 17, 7, bronze);
    m.box(18, 18, 0, 25, 21, 1, linen);
    m.box(11, 16, 2, 13, 22, 3, vellum);
  },
} satisfies Record<string, Carve>;
