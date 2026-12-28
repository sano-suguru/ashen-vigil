// 門の内の商い。封蝋、削り跡、同じ字を二人が書き継いだ跡。すぐそばで使える道具と読み物は分ける。
import { CLAY, col, line, rope } from './parts';
import { ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger, leg, linen, loop, oak, old, pine, rags, rock, rust, trestle, vellum, wax, type Carve } from './letters';

export const GATE_LETTERS = {
  'tan-hide'(m) {
    for (const x of [4, 26]) {
      m.box(x, 5, 0, x + 1, 15, 1, end);
      m.box(x, 9, 0, x + 1, 10, 21, leg);
    }
    m.box(3, 9, 18, 28, 10, 19, oak);
    for (const x of [8, 14, 21]) {
      const dy = x === 14 ? 3 : 0;
      m.ell(x, 10, 11 + dy, 4.6, 1.68, 8 - dy, x === 21 ? old : x === 14 ? ivory : rust);
      m.box(x - 1, 10, 15, x + 1, 11, 19, bronze);
      m.beam([x, 11, 18], [x - 1, 14, 13], 0.54, cord);
      m.box(x - 2, 14, 9, x + 1, 14, 13, vellum);
      m.box(x - 1, 14, 11, x + 1, 14, 11, x === 21 ? wax : ink);
    }
    m.ell(11, 11, 1, 7, 6, 1.8, col(CLAY));
  },
  'tan-gate'(m) {
    m.box(5, 5, 0, 23, 8, 14, flint);
    m.box(3, 4, 14, 25, 10, 16, rock);
    m.box(7, 8, 10, 21, 9, 13, bronze);
    m.box(9, 9, 11, 19, 9, 11, coal);
    m.box(7, 9, 5, 23, 10, 8, pine);
    for (let x = 8; x <= 19; x++) m.box(x, 10, 6, x, 10, 6 + x % 2, ink);
    for (const x of [8, 22]) m.put(x, 11, 7, edge);
    loop(m, 11, 16, 1, 6, 4, old, 1.18);
    m.box(21, 12, 0, 22, 19, 3, old);
    m.beam([25, 12, 1], [23, 19, 5], 1.17, rust);
  },
  'name-shelf'(m) {
    // 各村から届いた小冊子を同じ年の背でまとめる。外した一冊だけが下段に伏せてある。
    for (const x of [5, 24]) m.box(x, 6, 0, x + 1, 14, 21, leg);
    for (const z of [3, 10, 20]) m.box(4, 6, z, 26, 15, z + 1, old);
    for (let i = 0; i < 8; i++) {
      if (i === 6) continue;
      const x = 7 + i * 2;
      m.box(x, 8, 12, x + 1, 13, 19 - i % 2, [rust, leaf, oak, gore][i % 4]);
      m.box(x, 13, 14, x + 1, 13, 15, ivory);
      m.put(x, 13, 17, gold);
    }
    m.box(8, 8, 5, 22, 19, 7, vellum);
    m.box(7, 8, 7, 23, 19, 7, gore);
    m.box(12, 12, 7, 18, 17, 7, bronze);
    m.box(14, 17, 7, 15, 21, 7, gold);
  },
  'name-blank'(m) {
    trestle(m, 2, 5, 28, 16, 9);
    ledger(m, 11, 8, 10, old);
    m.ell(14, 13, 12, 3.6, 4.65, 1, ash);
    for (const [x, y] of [[10, 11], [9, 13], [7, 14], [8, 17]]) m.ell(x, y, 10, 1.4, 1.3, 0.68, ash);
    m.cyl(6, 9, 10, 13, 2.5, ink);
    m.cyl(6, 9, 12, 14, 1.85, coal);
    m.beam([7, 9, 14], [15, 5, 22], 0.53, cord);
    for (let i = 0; i < 5; i++) m.beam([10 + i, 8 - i * 0.5, 17 + i], [12 + i, 7 - i * 0.5, 16 + i], 0.67, linen);
  },
  'hosp-bed'(m) {
    // 番号を掛け替える寝台の足板。薬を置く枕とは反対側。
    for (const x of [3, 27]) {
      m.box(x, 8, 0, x + 1, 10, 16, leg);
      m.ell(x, 9, 17, 1.67, 1.73, 1.8, bronze);
    }
    m.box(4, 8, 3, 26, 10, 12, oak);
    m.box(4, 4, 4, 26, 8, 9, linen);
    for (let i = 0; i < 3; i++) {
      const x = 8 + 7 * i;
      m.box(x - 2, 11, 6, x + 2, 11, 11, i === 2 ? linen : ivory);
      m.put(x, 11, 11, coal);
      const v = x + 1 - i;
      for (const dx of [-1, 1]) m.beam([v + dx, 11, 9], [v, 11, 7], 0.5, rust);
      if (i !== 1) m.box(x + i * 2 - 2, 11, 7, x + i * 2 - 2, 11, 9, rust);
    }
    m.ell(9, 14, 1, 6, 4, 2.1, ivory);
    m.ell(9, 15, 2, 3.1, 1.8, 1, gore);
  },
  'hosp-door'(m) {
    for (const [x, n] of [[4, -1], [17, 1]]) {
      for (let i = 0; i < 11; i++) {
        const y = 8 + (n > 0 ? 10 - i : i) / 2;
        m.box(x + i, y - 2, 0, x + i, y, 15 + Math.round(5 * Math.sin(i * 0.31)), i % 3 ? leg : old);
        if (i === 4 || i === 5) m.box(x + i, y, 8, x + i, y, 16, linen);
        if (i > 1 && i <= 7) m.box(x + i, y, 12, x + i, y, 13, linen);
      }
    }
    m.box(14, 14, 6, 20, 14, 11, vellum);
    for (const z of [7, 9]) m.box(15, 14, z, 18, 14, z, ink);
    m.box(5, 17, 0, 27, 20, 1, flint);
    for (const x of [15, 17]) m.box(x, 16, 1, x + 1, 21, 1, gore);
  },
  'bell-rope'(m) {
    // 逃げた方の綱が、壁から外れた留め具に引っかかっている。
    m.box(4, 4, 0, 26, 18, 2, ash);
    m.box(6, 4, 2, 12, 7, 14, old);
    m.box(5, 4, 12, 13, 7, 13, bronze);
    m.beam([9, 5, 11], [9, 10, 12], 1, iron);
    m.ell(9, 11, 13, 1.62, 1, 2, bronze);
    line(m, [[6, 11, 3], [6, 9, 10], [8, 9, 13], [10, 9, 13], [12, 9, 9], [12, 12, 6], [14, 13, 4]], 1.12, ivory);
    for (const x of [11, 18, 24]) m.box(x, 4, 2, x, 18, 2, iron);
    for (const y of [9, 12]) m.box(16, y, 2, 23 - y % 2, y, 2, linen);
    for (let z = 3; z < 6; z++) loop(m, 9, 11, z, 4.2, 3.15, z === 4 ? cord : ivory, 0.8);
    line(m, [[11, 6, 3], [15, 7, 3], [12, 12, 4], [13, 16, 4], [19, 17, 4]], 1.1, ivory);
    m.beam([22, 17, 4], [28, 18, 2], 1, ivory);
    for (const x of [19, 22]) m.ell(x, 17, 4, 0.72, 1.45, 1.43, linen);
    m.beam([7, 21, 1], [17, 18, 4], 0.83, edge);
    m.beam([5, 21, 1], [11, 20, 2], 1.3, oak);
  },
  'bell-count'(m) {
    m.box(9, 4, 0, 23, 14, 2, rock);
    m.box(11, 5, 3, 21, 12, 8, flint);
    for (let y = 5; y <= 15; y++) {
      const z = Math.round(14 - (y - 5) / 2);
      m.box(6, y, 8, 25, y, z - 1, old);
      m.box(8, y, z, 23, y, z, vellum);
      if (y < 14 && y % 2 === 0) m.box(9, y, z, 18, y, z, ink);
      if (y <= 10) m.box(21, y, z, 22, y, z, rust);
    }
    m.box(5, 16, 7, 26, 16, 9, bronze);
    m.beam([13, 16, 10], [13, 18, 0], 0.81, gore);
    m.ell(15, 18, 1, 3, 1.2, 1.1, gore);
  },
  'mint-die'(m) {
    // 上下の型は分けて置く。実際に拾える試し打ちは別に一枚。
    m.cyl(10, 12, 0, 9, 6.8, iron);
    m.cyl(10, 12, 10, 11, 5.7, bronze);
    m.box(7, 9, 11, 13, 10, 11, coal);
    for (const x of [7, 12]) m.box(x, 11, 11, x + 1, 14, 11, coal);
    m.box(9, 11, 11, 11, 14, 11, gold);
    m.box(10, 11, 11, 10, 14, 11, bronze);
    loop(m, 10, 12, 3, 7, 7, old, 0.98);
    m.cyl(23, 8, 0, 4, 5.6, iron);
    m.cyl(23, 8, 5, 5, 4.6, bronze);
    m.beam([19, 17, 2], [26, 19, 2], 1.43, edge);
    m.beam([22, 17, 2], [21, 12, 2], 0.81, leg);
  },
  'mint-wage'(m) {
    for (const x of [7, 16, 25]) {
      m.ell(x, 9, 2, 4.35, 6.8, 2.2, x === 25 ? rags : cord);
      m.ell(x, 13, 3, 3.5, 3, 1.5, old);
      loop(m, x, 13, 4, 3.3, 2.7, ivory, 0.8);
      m.beam([x, 14, 3], [x - 2, 18, 1], 0.52, gore);
      m.box(x - 3, 18, 1, x + 2, 21, 1, vellum);
      m.box(x - 2, 19, 1, x + 1, 19, 1, ink);
    }
  },
  'school-lesson'(m) {
    m.box(2, 6, 0, 26, 18, 1, leg);
    m.box(3, 5, 2, 24, 19, 2, rags);
    m.box(4, 6, 3, 23, 18, 3, vellum);
    m.box(13, 6, 3, 14, 18, 3, ivory);
    for (const x of [5, 15]) for (let y = 7; y <= 17; y += 2) {
      m.box(x, y, 3, x + 6 - (x === 5 ? y % 3 : 0), y, 3, ink);
      if (x === 5) m.put(x + y % 6, y, 3, 0xb49e79);
    }
    m.beam([21, 15, 3], [29, 7, 4], 0.54, bronze);
    m.ell(28, 8, 4, 1.72, 1.8, 2.25, rust);
    m.box(7, 19, 2, 8, 21, 2, gore);
  },
  'school-bench'(m) {
    // 横倒しの長椅子。腰板の裏に爪で刻んだ二人分。
    m.box(2, 8, 0, 29, 10, 9, oak);
    m.box(2, 10, 5, 29, 10, 5, old);
    for (const x of [5, 25]) for (const z of [1, 8]) m.box(x, 10, z, x + 1, 19, z + 1, leg);
    for (const x of [11, 17]) {
      m.ell(x, 10, 7, 1.3, 0.86, 1.3, ivory);
      m.box(x, 10, 3, x, 10, 6, ivory);
      m.box(x - 2, 10, 5, x + 2, 10, 5, ivory);
      for (const dx of [-2, 2]) m.beam([x, 10, 3], [x + dx, 10, 1], 0.5, ivory);
    }
    m.box(10, 14, 0, 20, 20, 1, flint);
    m.beam([9, 18, 2], [15, 16, 2], 0.7, linen);
  },
  'wash-rule'(m) {
    // 一つの鍋を三つの火に掛ける絵。ここでは火を起こせない。
    m.box(13, 6, 0, 15, 11, 18, leg);
    m.box(5, 11, 9, 24, 12, 19, leaf);
    m.box(7, 12, 10, 22, 12, 18, linen);
    m.ell(15, 12, 16, 6.3, 0.5, 2.33, iron);
    for (const x of [10, 15, 20]) {
      m.ell(x, 12, 12, 1.6, 0.7, 1.64, wax);
      m.put(x, 12, 12, gold);
      m.ell(x, 15, 2, 2.9, 3.6, 2.54, ash);
    }
    m.box(6, 4, 0, 9, 13, 7, pine);
    for (let y = 4; y < 14; y += 2) m.box(7, y, 7, 8, y, 8, old);
    m.ell(24, 13, 1, 4, 6, 2.23, ivory);
  },
  'wash-line'(m) {
    for (const x of [3, 28]) m.box(x - 1, 8, 0, x, 9, 23, leg);
    rope(m, [3, 10, 22], [28, 10, 22], 5.5, cord);
    for (let x = 7; x <= 23; x++) {
      const sag = Math.sin((x - 3) * Math.PI / 25);
      const z = Math.round(22 - sag * 5.5);
      m.box(x, 10, 5 + x % 3, x, 11, z - 1, x % 4 ? linen : ivory);
      if (x === 8 || x === 22) m.box(x, 11, z - 2, x, 11, z + 1, pine);
    }
    m.ell(16, 12, 9, 6.4, 3.6, 4.2, linen);
    m.ell(10, 12, 10, 2.3, 2.37, 2.6, ivory);
    m.beam([18, 13, 10], [20, 14, 13], 1.51, linen);
    line(m, [[7, 11, 6], [7, 16, 1], [12, 17, 0]], 1.28, ivory);
  },
  'coffin-size'(m) {
    trestle(m, 3, 5, 25, 13, 6);
    ledger(m, 6, 5, 7, rags);
    m.beam([14, 8, 10], [18, 13, 10], 0.62, wax);
    m.beam([18, 8, 10], [14, 13, 10], 0.62, wax);
    m.box(5, 15, 9, 27, 16, 10, pine);
    m.box(24, 7, 9, 26, 16, 10, pine);
    for (let x = 7; x <= 23; x += 2) m.box(x, 15, 10, x, x % 4 === 1 ? 16 : 15, 10, ink);
    m.cyl(8, 20, 0, 3, 2.3, bronze);
    m.box(7, 20, 4, 9, 21, 7, leg);
  },
  'coffin-small'(m) {
    for (let x = 3; x <= 28; x++) {
      const t = x < 10 ? 5 + (x - 3) * 0.52 : 9 - (x - 10) * 0.29;
      m.box(x, 11 - t, 1, x, 11 + t, 2, old);
      for (const y of [11 - t, 11 + t]) m.box(x, y, 0, x, y, 7, oak);
    }
    for (const x of [3, 28]) m.box(x, 6, 1, x, 16, 7, leg);
    m.ell(10, 11, 3, 6, 6, 2, ivory);
    for (const y of [8, 13]) {
      m.ell(15, y, 5, 3.6, 2, 1.5, gore);
      m.cyl(13, y, 5, 8, 2, rust);
      m.cyl(13, y, 8, 8, 2.3, linen);
      m.ell(13, y, 8, 1.6, 1.55, 1.6, cord);
    }
    m.beam([18, 16, 3], [30, 19, 5], 2.1, old);
  },
} satisfies Record<string, Carve>;
