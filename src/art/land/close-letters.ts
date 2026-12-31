// 聖都の大路から大聖堂へ進むほど、使い古した道具の中に今年も人の触れた物が混じる。
import { BONE, CLAY, SLIME, col, disc, line } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, page, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const CLOSE_LETTERS = {
  'city-gate'(m) {
    for (const x of [5, 10, 15, 20, 25]) {
      m.box(x, 7, 0, x + 1, 9, 21, iron);
      m.ell(x + 0.5, 8, 22, 1.49, 1.5, 2.3, bronze);
    }
    m.box(3, 9, 16, 28, 10, 18, old);
    m.box(8, 10, 3, 22, 11, 19, vellum);
    for (let z = 5; z < 18; z += 3) m.box(10, 11, z, 20 - z % 5, 11, z, ink);
    m.box(9, 11, 13, 15, 12, 15, leaf);
    m.ell(18, 11, 16, 1.8, 0.73, 1.88, wax);
    for (let i = 0; i < 11; i++) {
      const x = 4 + (i * 7) % 19, y = 13 + i % 3, z = 1 + Math.floor(i / 2);
      m.box(x, y, z, x + 5, y + 4, z, i % 3 ? ivory : vellum);
      m.box(x + 2, y, z, x + 2, y + 4, z, i % 3 ? ink : wax);
    }
    m.beam([21, 20, 2], [26, 12, 3], 1, cord);
  },
  'city-oath'(m) {
    m.box(3, 6, 0, 28, 16, 3, flint);
    m.box(5, 6, 3, 26, 14, 12, rock);
    m.box(6, 14, 5, 25, 14, 11, ivory);
    m.box(7, 14, 9, 20, 14, 9, ink);
    for (let i = 0; i < 6; i++) m.ell(8 + i * 3, 6, 9, 1.36, 0.73, 1.45, coal);
    m.box(8, 7, 12, 23, 12, 12, flint);
    m.ell(23, 13, 12, 2.67, 2.56, 1.82, 0);
    m.cyl(23, 13, 10, 10, 2.51, ash);
    m.box(8, 8, 13, 19, 9, 13, bronze);
    m.box(10, 7, 13, 11, 12, 13, bronze);
    m.cyl(15, 18, 0, 1, 2.18, edge);
    m.cyl(20, 20, 0, 0, 2.24, bronze);
  },
  'city-alms'(m) {
    trestle(m, 2, 4, 28, 16, 7);
    m.box(5, 6, 8, 15, 17, 9, vellum);
    for (let i = 0; i < 3; i++) {
      const y = 8 + i * 4;
      m.box(6, y, 9, 13, y, 9, ink);
      if (i < 2) m.box(6, y - 1, 9, 13 - i * 3, y - 1, 9, rust);
    }
    page(m, 16, 8, 8, 12, 10);
    m.ell(23, 11, 11, 5.26, 3.86, 2.91, pine);
    m.box(17, 8, 9, 20, 14, 14, 0);
    m.ell(21, 11, 11, 0.84, 3.6, 2.38, cord);
    m.box(23, 9, 13, 23, 12, 13, ink);
    m.box(25, 9, 13, 25, 12, 13, ink);
    m.cyl(17, 6, 8, 10, 2.27, leaf);
    m.cyl(17, 6, 11, 12, 1.41, bronze);
    m.cyl(12, 7, 10, 10, 1.32, wax);
  },
  'crypt-list'(m) {
    m.box(4, 4, 0, 27, 17, 6, flint);
    m.box(3, 5, 6, 28, 18, 7, rock);
    m.box(5, 6, 8, 24, 17, 9, old);
    ledger(m, 7, 6, 10, gore);
    for (let i = 0; i < 3; i++) m.box(9, 8 + i * 3, 12, 12, 9 + i * 3, 12, i === 2 ? ash : bronze);
    m.beam([16, 13, 12], [20, 12, 12], 0.76, wax);
    for (let i = 0; i < 7; i++) m.ell(23 + i * 4 % 5, 11 + i % 5, 8, 0.94, 1, 1.22, wax);
    // 丸く鎖の擦れた跡。綴じ革の端から一枚だけこぼれかけている。
    m.box(13, 17, 5, 19, 18, 9, vellum);
    for (let i = 0; i < 4; i++) loop(m, 5 + i, 14 + i * 1.44, 9 - i * 2, 1.46, 2.1, bronze, 0.73);
    m.box(6, 17, 0, 23, 17, 2, iron);
  },
  'crypt-hand'(m) {
    m.box(5, 6, 0, 25, 11, 19, rock);
    m.box(4, 10, 17, 26, 12, 20, flint);
    m.box(4, 9, 1, 26, 13, 4, flint);
    for (const x of [5, 24]) m.box(x, 11, 5, x + 1, 13, 16, ivory);
    m.ell(15, 11, 11, 8.8, 0.82, 5.87, ivory);
    for (const y of [8, 11, 14]) m.beam([10, 11, y], [y === 8 ? 15 : 20, 11, y + 1], 0.58, ink);
    for (let i = 0; i < 4; i++) m.beam([14 + i, 11, 9], [15 + i, 11, 14 - i % 2], 0.55, rust);
    m.ell(17, 11, 8, 2.92, 0.81, 1.79, rust);
    for (let i = 0; i < 5; i++) m.ell(12 + i * 3, 15 + i % 3, 1, 1.78, 1.4, 1.42, ivory);
  },
  'crypt-wing'(m) {
    // 三つの箱を四つずつに仕切り、骨をひとかけずつ納めた。
    const bone = col(BONE);
    for (let i = 0; i < 3; i++) {
      const x = 4 + i * 8;
      m.box(x, 5, 0, x + 6, 18, 3, old);
      for (let j = 0; j < 4; j++) {
        const y = 6 + j * 3;
        m.box(x + 1, y, 3, x + 5, y + 1, 3, gore);
        m.beam([x + 2, y, 3], [x + 4, y + 1, 4], 0.71, bone);
      }
      m.box(x, 5, 4, x + 6, 5, 8, oak);
      m.box(x + 2, 5, 6, x + 4, 5, 7, gold);
    }
    page(m, 7, 15, 5, 13, 7);
  },
  'cathedral-word'(m) {
    // 歓迎の花輪を掛けた参道の碑。横腹にだけ小さな決まりが並ぶ。
    m.box(4, 5, 0, 25, 16, 3, rock);
    m.box(6, 6, 4, 22, 13, 20, flint);
    m.box(8, 13, 7, 20, 13, 17, ivory);
    for (const z of [10, 13]) m.box(10, 13, z, 18, 13, z, ink);
    for (const z of [8, 10, 12, 14, 16]) m.box(22, 8, z, 22, 11, z, ivory);
    m.box(5, 5, 19, 24, 14, 21, rock);
    disc(m, [14, 11, 20], 6.8, [0, 1, 0.28], (_x, y, d) => d < 0.73 || y < -0.83 ? 0 : 0x89733d);
    for (const x of [8, 20]) {
      m.ell(x, 14, 18, 2, 1.54, 2, gore);
      line(m, [[x, 14, 18], [x, 15, 12], [x > 10 ? 23 : 6, 15, 6]], 0.84, leaf);
    }
    m.cyl(25, 14, 1, 7, 2.76, col(CLAY));
    m.cyl(25, 14, 7, 8, 2, bronze);
    m.ell(10, 16, 2, 4, 3, 1.73, leaf);
  },
  'cathedral-vest'(m) {
    // 衣桁だけが空いている。香部屋で洗わなかった一人の記録。
    m.box(5, 8, 0, 7, 11, 22, leg);
    m.box(22, 8, 0, 24, 11, 22, leg);
    m.box(3, 8, 20, 26, 10, 22, oak);
    for (const x of [6, 23]) {
      m.ell(x, 9, 23, 1.7, 1.63, 2.13, gold);
      m.box(x - 1, 4, 0, x + 1, 16, 1, end);
    }
    line(m, [[11, 11, 20], [9, 10, 16], [10, 10, 9]], 0.77, bronze);
    m.box(18, 10, 12, 20, 11, 17, gore);
    m.box(18, 11, 14, 20, 11, 15, gold);
    m.box(10, 11, 0, 26, 21, 4, old);
    ledger(m, 11, 11, 5, gore);
    m.cyl(5, 15, 2, 4, 3, bronze);
    m.ell(5, 15, 5, 2.62, 2.37, 3.25, iron);
    m.put(5, 15, 9, gold);
  },
  'cathedral-rule'(m) {
    // くじを引く側の指輪と、引かれる側の札。署名の列は紙の外まで続く。
    trestle(m, 2, 5, 27, 15, 8);
    page(m, 15, 7, 9, 12, 12, true);
    for (let y = 6; y < 17; y += 2) m.box(23, y, 9, 27, y, 9, rust);
    m.ell(9, 12, 12, 5.5, 5.1, 5.62, leaf);
    m.cyl(9, 12, 15, 16, 4.37, bronze);
    m.cyl(9, 12, 16, 16, 3.41, old);
    for (const d of [-3, -1, 1, 3]) m.beam([9, 12, 14], [9 + d, 11 + d * 0.47, 20 - d % 2], 0.83, d === 1 ? ash : ivory);
    loop(m, 17, 16, 10, 2.33, 2.57, gold, 0.65);
    m.box(16, 17, 10, 18, 18, 11, gore);
    m.box(20, 19, 4, 27, 19, 8, vellum);
    for (let i = 4; i <= 8; i += 2) m.box(22, 19, i, 26, 19, i, ink);
  },
  'cathedral-wing'(m) {
    // よく触れる留め具だけが磨かれ、布の縁糸が日付の所で途切れる。
    m.box(6, 6, 0, 25, 15, 6, flint);
    m.box(5, 5, 6, 26, 16, 7, rock);
    m.cyl(13, 9, 8, 11, 4.71, leaf);
    m.cyl(13, 9, 12, 13, 3.51, bronze);
    m.ell(13, 9, 14, 2.57, 2.44, 2, gold);
    m.beam([12, 10, 15], [13, 11, 15], 0.69, edge);
    for (let x = 10; x <= 23; x++) {
      const y = 15 + x % 3, low = 2 + Math.abs(19 - x) % 3;
      m.box(x, 13, 8, x, y, 8, linen);
      m.box(x, y, low, x, y, 8, x % 4 ? linen : ivory);
      m.put(x, y, low + 1, x % 3 === 1 ? gold : wax);
    }
    m.ell(6, 16, 0, 3, 2, 1.12, rags);
  },
  'cistern-mark'(m) {
    // 石積みの継ぎ目を跨いで、違う刃物で線を刻み足した。
    m.ell(15, 11, 1, 14, 9, 1.24, 0x233232);
    for (let i = 0; i < 4; i++) {
      m.box(8 - i % 2, 6, i * 5, 23 + i % 2, 13, i * 5 + 4, i === 0 ? col(SLIME) : flint);
      m.box(9, 13, i * 5 + 4, 21, 13, i * 5 + 4, rock);
    }
    for (const z of [4, 7, 11, 18]) {
      m.box(8, 13, z, 14 + z % 6, 13, z, ivory);
      m.beam([16, 13, z], [20, 13, z - (z % 3)], 0.54, z < 9 ? edge : ink);
    }
    m.box(5, 6, 19, 26, 14, 20, old);
    m.box(20, 12, 1, 21, 15, 5, col(SLIME));
    loop(m, 12, 16, 1, 7.67, 3.45, 0x4b6661, 0.55);
    m.ell(20, 17, 1, 3.26, 2.31, 1.64, iron);
  },
} satisfies Record<string, Carve>;
