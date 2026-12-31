// 高地では、灰に埋まった家と屋根の高さ、使い切れなかった道具、作りかけの石に人の痕跡を残す。
import { ASHY, CLAY, SLATE, col, disc, line, mound } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

const dust = col(ASHY), terra = col(CLAY);

export const RIDGE_LETTERS = {
  'gaol-tally'(m) {
    // 反対から打った、同じ幅の鑿跡。
    for (let i = 0; i < 3; i++) {
      const z = i * 6;
      m.box(4, 6, z, 27, 10, z + 5, flint);
      m.box(4, 10, z, 27, 10, z, iron);
      m.box(10 + i % 2 * 12, 10, z, 10 + i % 2 * 12, 10, z + 5, iron);
    }
    m.ell(19, 8, 6, 6, 5, 6, 0);
    for (let i = 0; i < 6; i++) {
      m.beam([6 + i, 10, 8], [6 + i, 10, i % 2 + 11], 0.5, linen);
      m.ell(12 + i * 3, 9 + i * 5 % 11, 1, 2.2, 2.7, 2, i % 2 ? flint : rock);
    }
    m.beam([7, 18, 1], [15, 12, 3], 1, iron);
    m.beam([7, 18, 1], [5, 20, 1], 0.67, edge);
  },
  'gaol-key'(m) {
    for (const x of [6, 12, 18, 24]) m.box(x, 7, 0, x + 1, 8, 17 + x % 5, iron);
    for (const z of [3, 15]) m.box(4, 8, z, 27, 9, z + 1, rust);
    m.box(15, 9, 6, 21, 10, 13, iron);
    m.ell(18, 11, 10, 1.4, 0.6, 1.5, ivory);
    m.box(18, 11, 8, 18, 11, 10, vellum);
    loop(m, 10, 16, 1, 5, 4, bronze, 0.87);
    for (let i = 0; i < 3; i++) {
      const y = 12 + i * 4;
      loop(m, 14, y, 1, 1.8, 1.8, rust, 0.57);
      m.box(15, y, 1, 25 - i, y, 2, rust);
      for (const x of [22 - i, 25 - i]) m.box(x, y, 1, x, y + 2, 2, rust);
    }
  },
  'wind-flag'(m) {
    // 旗の色が煤で同じになっても向きと穂先は残る。
    for (let i = 0; i < 2; i++) {
      const sign = i ? -1 : 1, x = 16 + 11 * sign, y = 6 + i * 10;
      m.beam([3, y, 2], [28, y, 2], 1, oak);
      m.ell(x, y, 2, 3, 1.6, 1.6, bronze);
      for (let j = 0; j < 3; j++) m.box(6 + j, y + 1, j + 1, 25 - j * 2, y + 6 - j, j + 1, j === 1 ? dust : old);
      m.box(14 + 6 * sign, y - 1, 3, 15 + 6 * sign, y + 6, 4, cord);
      m.box(13 - 4 * sign, y + 1, 4, 17 - 4 * sign, y + 4, 4, i ? rags : gore);
    }
    m.beam([8, 9, 5], [22, 18, 4], 0.69, dust);
  },
  'wind-row'(m) {
    // 積み石を抜いた一人分。地面を盛らない。
    for (let i = 0; i < 13; i++) {
      const t = i * Math.PI * 2 / 13;
      m.ell(15 + 12 * Math.cos(t), 12 + 8 * Math.sin(t), 1, 3.4, 2, 2 + i % 3, i % 3 ? flint : rock);
    }
    m.box(10, 4, 0, 19, 6, 13, flint);
    m.ell(14.5, 5, 12, 5, 1.6, 3, flint);
    for (const z of [8, 10]) m.box(12, 6, z, 17, 6, z, ivory);
    m.beam([17, 7, 7], [21, 14, 0], 0.7, leg);
    line(m, [[17, 7, 7], [22, 9, 6], [26, 8, 8]], 1, vellum);
  },
  'kiln-cup'(m) {
    for (let z = 0; z < 10; z++) {
      const r = 5 + z * 0.46;
      loop(m, 13, 11, z, r, r, z === 9 ? ivory : terra, 0.88);
    }
    m.cyl(13, 11, 0, 3, 6, rock);
    m.ell(20, 15, 9, 3, 5, 4, 0);
    for (let i = 1; i < 14; i++) {
      const a = i * 0.39 + 1;
      m.ell(13 + 9 * Math.cos(a), 11 + 9 * Math.sin(a), 10, 0.92, 0.87, 1.7, 0);
    }
    m.ell(25, 9, 1, 3.1, 4.2, 1.58, iron);
    m.beam([25, 11, 1], [27, 20, 1], 0.92, leg);
    m.ell(20, 19, 0, 3.2, 2, 1.4, terra);
  },
  'kiln-bread'(m) {
    m.box(3, 4, 0, 25, 19, 1, pine);
    m.box(25, 10, 0, 30, 12, 1, oak);
    m.ell(14, 11, 4, 10.6, 7.5, 5, ash);
    for (let x = 8; x <= 18; x += 4) m.beam([x, 9, 8], [x + 2, 13, 8], 0.71, old);
    for (const [x, y, r] of [[5, 10, 3], [20, 15, 4.6]]) {
      m.ell(x, y, 5, r + 1.2, r + 1, 3.74, dust);
      m.ell(x, y, 5, r, r, 4.1, 0);
      m.ell(x + 1, y + 1, 2, r, r, 1, 0);
    }
    m.box(3, 4, 1, 25, 19, 1, pine);
    for (let i = 0; i < 8; i++) m.ell(18 + 7 * i % 9, 15 + i * 3 % 7, 2, 1.12, 1, 1.1, i % 2 ? dust : coal);
  },
  'ash-roof'(m) {
    mound(m, 14, 11, 15, 9, 8, dust);
    for (let i = 0; i < 5; i++) {
      const x = 3 + i * 3, z = i * 2 + 4;
      m.box(x, 4, z, x + 3, 18, z + 1, col(SLATE));
      m.box(x, 18, z, x + 3, 18, z, leg);
      m.box(28 - i * 3, 4, z, 30 - i * 3, 18, z, ash);
      m.box(x + 3, 18, 1, 26 - i * 3, 18, z - 1, oak);
    }
    m.box(12, 18, 2, 18, 18, 7, coal);
    for (const y of [7, 14]) m.beam([1, y, 6], [20, y, 16], 0.91, pine);
    for (let x = 3; x < 20; x += 4) m.beam([x, 8, 6 + x / 2], [x, 13, 6 + x / 2], 0.78, pine);
    mound(m, 13, 18, 11, 5, 5, dust);
  },
  'ash-dolls'(m) {
    m.box(3, 7, 0, 28, 9, 16, old);
    m.box(6, 7, 3, 25, 9, 14, 0);
    for (const x of [10, 15, 20]) m.box(x, 7, 3, x, 8, 15, leg);
    m.box(3, 8, 3, 28, 15, 4, oak);
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 4.3, h = [10, 12, 9, 13, 10][i];
      m.ell(x, 12, (h + 3) / 2, 1.92, 2.1, (h - 3) / 2, i % 2 ? terra : rust);
      m.ell(x, 12, h, 1.96, 1.95, 2.2, terra);
      for (const dx of [-0.84, 0.84]) m.put(x + dx, 14, h, coal);
    }
    m.ell(12, 14, 1, 12, 7, 1.7, dust);
    m.ell(12, 16, 2, 3.2, 1.7, 2, terra);
  },
  'found-mold'(m) {
    // 割った鋳型。前が開き、銘を彫る場所だけ平らな面を残す。
    for (let z = 0; z < 18; z++) {
      const r = z < 6 ? 10 - z * 0.68 : 6 - Math.max(z - 13, 0) * 0.65;
      loop(m, 13, 10, z, r, r, z === 3 || z === 13 ? iron : terra, 1.1);
    }
    m.box(9, 11, 3, 21, 21, 17, 0);
    m.box(10, 12, 1, 18, 21, 2, 0);
    m.box(8, 5, 6, 17, 6, 11, bronze);
    m.cyl(13, 10, 0, 1, 8, ash);
    m.ell(23, 14, 2, 5, 8, 3.2, rust);
    page(m, 19, 11, 5, 9, 8, true);
  },
  'found-tongue'(m) {
    trestle(m, 2, 5, 28, 14, 8);
    m.box(4, 17, 9, 28, 17, 9, old);
    m.beam([7, 15, 11], [25, 14, 11], 1.48, bronze);
    m.ell(22, 13, 12, 4, 4, 4, bronze);
    loop(m, 7, 14, 10, 3.2, 3.2, bronze, 0.96);
    for (let y = 6; y < 11; y++) {
      m.box(20, y, 8, 23, y, 8, pine);
      m.put(7, y, 8, ink);
    }
    m.ell(15, 18, 8, 3, 2, 2.1, iron);
    m.ell(15, 19, 8, 1.7, 1.3, 1, coal);
  },
  'oven-order'(m) {
    // 炉の縁から順に窪み四つ。札にはまだ封が残る。
    m.box(3, 7, 0, 28, 16, 5, flint);
    m.box(2, 4, 0, 29, 7, 11, ash);
    for (let i = 0; i < 4; i++) {
      const x = 6 + i * 6;
      m.box(x - 2, 9, 3, x + 2, 14, 5, 0);
      for (let j = 0; j <= i; j++) m.box(x - 2 + j, 7, 8, x - 2 + j, 7, 10, j % 2 ? dust : ivory);
    }
    m.ell(6, 11, 3, 2.4, 2.6, 2, dust);
    m.beam([11, 9, 4], [13, 13, 4], 0.86, ivory);
    m.ell(18, 11, 3, 2.1, 2.6, 1.8, cord);
    m.box(22, 10, 4, 26, 13, 5, vellum);
    m.ell(24, 12, 6, 1.1, 1.3, 0.7, wax);
    m.ell(10, 18, 0, 7, 3, 1, ash);
    m.box(18, 18, 0, 27, 20, 0, dust);
  },
  'oven-shoes'(m) {
    m.ell(15, 11, 0, 15, 11, 1, dust);
    for (const x of [8, 23]) {
      m.box(x - 4, 5, 1, x + 4, 17, 3, end);
      m.ell(x, 15, 3, 4.9, 5.9, 2.8, pine);
      m.box(x - 4, 6, 3, x + 4, 13, 5, pine);
      m.box(x - 3, 7, 3, x + 3, 12, 5, 0);
      m.box(x - 4, 12, 5, x + 4, 13, 6, rust);
      m.box(x - 3, 7, 3, x + 3, 12, 3, ash);
    }
    for (let i = 0; i < 4; i++) loop(m, 12 + i * 2.35, 12 - i % 2, i === 0 || i === 3 ? 5 : 4, 1.58, 1.15, iron, 0.63);
  },
  'echo-rule'(m) {
    // 石に掛けた呼び子の角笛。その下の杭に三つ、離して一つ。
    for (let i = 0; i < 5; i++) m.ell(9 + i % 2, 11, i * 3 + 1, 6 - i * 0.6, 6 - i * 0.6, 2.42, flint);
    m.beam([17, 8, 0], [26, 13, 17], 1.4, leg);
    for (let i = 0; i < 4; i++) m.box(18 + i, 11 + i % 2, 2 + i * 2, 21 + i, 11 + i % 2, 2 + i * 2, i === 3 ? wax : linen);
    line(m, [[11, 10, 12], [13, 13, 16], [21, 12, 16], [25, 13, 12]], 0.55, cord);
    for (let i = 0; i <= 11; i++) {
      const r = 0.9 + i * 0.29;
      m.ell(12 + i, 14 + i / 5, 12 - 3 * Math.sin(i * Math.PI / 11), r, r, r, i === 5 || i === 6 ? bronze : ivory);
    }
    disc(m, [24, 17, 13], 3.1, [1, 0.32, 0.5], (_x, _y, d) => d < 0.7 ? coal : gold);
  },
  'echo-marks'(m) {
    for (let x = 4; x <= 27; x++) {
      const y = 9 - Math.floor(Math.sin((x - 3) / 8) * 3);
      m.box(x, y - 3, 0, x, y, 17 + x % 4, flint);
      if (x < 6 || x > 24 || x % 5 === 0) continue;
      if (x % 5 !== 4) m.box(x, y, 10, x, y, 13, x % 2 ? ivory : dust);
      else m.beam([x, y, 10], [x + 1, y, 13 + x % 4], 0.5, rust);
    }
    m.box(11, 11, 0, 19, 16, 5, oak);
    m.ell(15, 14, 6, 6.5, 4.5, 2.16, leaf);
    m.box(9, 14, 5, 10, 17, 6, cord);
    m.box(19, 14, 5, 21, 17, 6, cord);
    m.ell(20, 19, 1, 3, 1.5, 1, dust);
  },
  'mason-order'(m) {
    for (const y of [5, 10, 15]) {
      m.box(y - 1, y, 0, 27, y + 4, 2, flint);
      m.box(y - 1, y, 2, 27, y, 2, iron);
    }
    m.box(6, 6, 3, 23, 17, 3, oak);
    page(m, 7, 6, 4, 13, 11);
    m.box(20, 7, 4, 21, 16, 4, coal);
    m.box(21, 7, 5, 21, 16, 5, gold);
    m.beam([7, 14, 5], [4, 19, 1], 0.9, iron);
    m.ell(4, 18, 2, 2.2, 2, 2, old);
    for (let i = 0; i < 3; i++) m.box(23, 9 + i * 3, 2, 26, 9 + i * 3, 2, dust);
  },
  'mason-own'(m) {
    // 一枚だけ寝かせてある。年を記す欄のところで鑿を置く。
    m.box(5, 5, 1, 19, 20, 5, rock);
    m.ell(12, 6, 3, 7.4, 4, 2.3, rock);
    m.box(6, 5, 5, 18, 19, 5, dust);
    for (const z of [8, 10]) m.box(8, z, 5, 16, z, 5, iron);
    for (const x of [8, 10, 12, 14]) m.box(x, 13, 5, x, 14, 5, flint);
    m.beam([13, 15, 6], [23, 11, 8], 0.9, iron);
    m.beam([13, 15, 6], [15, 14, 6], 0.72, edge);
    m.beam([21, 17, 2], [28, 8, 2], 1.13, leg);
    m.beam([22, 7, 3], [29, 12, 3], 2.38, old);
    for (let i = 0; i < 9; i++) m.ell(7 + i * 5 % 16, 19 + i % 4, 1, 1.2, 1, 1.5, i % 2 ? dust : rock);
  },
} satisfies Record<string, Carve>;
