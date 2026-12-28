import { VoxelModel, board, blue, bone, brass, dark, disc, flameCup, gold, grey, hh, ink, iron, leather, line, loop, paper, red, rope, step, vessel, white, wood } from './daily';
import { CREAM, SLATE, col, drape, shade, VERDI } from './parts';

function hides() {
  const m = new VoxelModel(37, 19, 33);
  for (const x of [3, 32]) {
    m.box(x, 6, 0, x + 2, 8, 32, wood);
    m.beam([x, 7, 17], [x, 16, 0], 1.3, dark);
  }
  for (const z of [3, 29]) m.box(2, 7, z, 34, 9, z + 1, board);
  for (let z = 6; z < 28; z++) {
    const u = z < 10 || z > 24, r = Math.round(9 + 2 * Math.cos(z * 0.6)) + (u ? 2 : 0);
    for (let x = -r; x <= r; x++) {
      if (u && Math.abs(x) < 6) continue;
      const c = Math.abs(x) >= r - 1 ? 0x8e5533 : x < -1 ? 0x582f22 : 0x663825;
      m.put(x + 18, 10, z, shade(c, 0.82 + 0.27 * hh(x, 0, z)));
    }
    if (z % 4 === 2) for (const v of [-1, 1]) rope(m, [18 + r * v, 10, z], [18 + v * 14, 9, z - 1], 0.9);
  }
  m.box(1, 8, 18, 6, 11, 24, paper); m.box(2, 12, 21, 6, 12, 22, dark);
  return m;
}

function scroll() {
  const m = new VoxelModel(41, 27, 26);
  step(m, 2, 3, 35, 15, 8);
  for (const y of [6, 17]) {
    m.beam([4, y, 16], [32, y, 16], 2.95, paper);
    for (const x of [3, 33]) {
      m.box(x, y - 1, 8, x + 1, y + 1, 18, wood);
      m.put(x, y + 2, 16, gold);
    }
  }
  m.box(6, 6, 18, 31, 18, 18, paper);
  for (let y = 7; y < 17; y += 2) {
    for (let x = 7; x < 26; x++) if (x !== 12 && hh(x, y, 0) < 0.78) m.put(x, y, 19, ink);
    if (y < 15) m.box(28, y, 19, 29, y, 19, red);
  }
  m.box(36, 7, 9, 38, 10, 12, iron);
  line(m, [[37, 8, 11], [38, 10, 19], [33, 11, 24]], 0.73, bone);
  drape(m, 14, 20, 29, 21, 17, 14, (u, v) => u + v > 1.3 ? 0x562d24 : 0xada37f, 13, 0.43, 0.14);
  return m;
}

function physic(drained = false) {
  const m = new VoxelModel(34, 22, 30);
  step(m, 1, 4, 30, 13, 9);
  for (const x of [2, 29]) m.box(x, 3, 0, x + 1, 6, 26, wood);
  for (const z of [14, 21]) {
    m.box(2, 2, z, 30, 8, z + 1, board);
    if (drained) continue;
    for (const x of [6, 11, 16, 23, 26]) {
      const f = x > 23 ? leather : x % 2 ? grey : col(VERDI);
      m.cyl(x, 6, z + 2, z + 4, 1.6, f); m.cyl(x, 6, z + 5, z + 5, 0.8, f);
      m.put(x, 6, z + 6, 0xb8a273); m.put(x, 8, z + 3, 0xd5c592);
    }
  }
  vessel(m, 22, 13, 10, 3.9, 3, white, 0x512324); m.beam([22, 13, 11], [27, 16, 16], 0.9, bone);
  m.box(5, 10, 10, 13, 17, 11, white);
  for (const x of [6, 10]) m.cyl(x, 13, 12, 12, 1.52, leather);
  return m;
}

function crown() {
  const m = new VoxelModel(41, 43, 33);
  // 片方の鎖だけが残った燭台。落ちた側の蝋は床で固まっている。
  disc(m, [20, 21, 8], 16, [0.21, 0.32, 1], (u, v, r) => r > 0.87 || Math.abs(Math.sin(Math.atan2(v, u) * 3)) * r < 0.074 ? 0x725031 : 0, 1.32);
  for (let i = 0; i < 12; i++) {
    const a = 0.524 * i, x = Math.round(20 + 14 * Math.cos(a)), y = Math.round(21 + 14 * Math.sin(a)), z = Math.round(8 - (x - 20) * 0.21 - (y - 21) * 0.32);
    m.cyl(x, y, z, z + 3, 1.37, brass);
    if (z < 6) m.beam([x, y, z + 2], [x + 4, y + 5, 1], 1.08, paper);
    else m.cyl(x, y, z + 3, z + i % 4 + 6, 1, paper);
  }
  for (let i = 0; i < 5; i++) loop(m, 8 + i * 2, 15, 14 + i * 3, 2.4, iron);
  m.ell(29, 34, 0, 8, 5, 1.3, paper);
  return m;
}

// 貨幣鋳造所の二つの机。領主の門を刻んだ試し打ちだけが、木の捺し型に立ててある。
function pattern(missing: boolean) {
  const m = new VoxelModel(37, 24, 30);
  step(m, 2, 3, 32, 18, 10);
  m.box(2, 3, 11, 34, 4, 13, dark);
  m.box(11, 6, 11, 25, 10, 22, wood);
  m.box(10, 6, 11, 26, 13, 12, iron);
  m.box(10, 12, 11, 26, 13, 13, brass);
  disc(m, [18, 10.5, 17], 5.6, [0, 1, 0], () => ink);
  if (!missing) {
    disc(m, [18, 11, 17], 5.25, [0, 1, 0], (_, __, d) => d > 0.8 ? 0xffda76 : gold);
    for (const x of [15, 20]) m.box(x, 12, 15, x + 1, 12, 19, brass);
    m.box(15, 12, 18, 21, 12, 19, 0x633b17);
    m.put(18, 12, 17, 0x633b17);
  }
  for (let i = 0; i < 18; i++) {
    const x = 5 + hh(i, 0, 27) * 26, y = 15 + hh(i, 0, 6) * 4;
    m.cyl(x, y, 11, 11 + i % 3, 1.6, i % 7 ? brass : white);
  }
  for (const x of [6, 30]) m.cyl(x, 9, 11, 14 + (x % 5), 2.6, iron);
  return m;
}

function countingBoard() {
  const m = new VoxelModel(43, 27, 27);
  step(m, 3, 3, 36, 21, 10);
  m.box(4, 3, 11, 38, 23, 11, leather);
  for (const x of [4, 25]) m.box(x, 4, 12, x + 1, 22, 16, wood);
  for (const i of [0, 1, 2, 3]) {
    const y = 6 + i * 5;
    m.box(6, y, 14, 24, y, 14, iron);
    for (let j = 0; j < 6; j++) {
      const x = 7 + j * 2 + (j < i + 1 ? 0 : 6);
      m.box(x, y - 1, 13, x, y + 1, 15, i % 2 ? brass : paper);
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = 30 + i % 2 * 5, y = 7 + (i & 2) * 3;
    for (let z = 12; z < 17 + i * 2; z++) m.cyl(x, y, z, z, 2.25, z % 2 ? brass : gold);
  }
  m.box(29, 17, 12, 37, 22, 12, paper);
  m.cyl(33, 19, 13, 13, 2, red);
  return m;
}

function die() {
  const m = new VoxelModel(35, 25, 34);
  step(m, 2, 3, 30, 17, 8);
  for (const x of [7, 26]) m.box(x, 8, 8, x + 2, 13, 23, iron);
  m.cyl(18, 12, 9, 11, 4, grey);
  m.cyl(18, 12, 12, 12, 2, brass);
  m.box(6, 8, 21, 29, 14, 24, dark);
  m.cyl(18, 12, 15, 28, 2, iron);
  for (let i = 0; i < 6; i++) m.box(16, 10, 16 + i * 2, 20, 14, 16 + i * 2, brass);
  m.box(3, 11, 28, 32, 13, 29, board);
  for (const x of [3, 32]) m.ell(x, 12, 29, 2.6, 2.6, 2.6, iron);
  for (let i = 0; i < 12; i++) m.cyl(6 + hh(i, 0, 0) * 21, 15 + i % 5, 9, 9 + i % 3, 1.4, i % 5 === 0 ? white : brass);
  m.beam([5, 5, 19], [12, 7, 16], 0.72, dark);
  return m;
}

function slate() {
  const m = new VoxelModel(43, 22, 32);
  for (const x of [5, 36]) {
    m.box(x, 11, 0, x + 1, 13, 29, wood);
    m.beam([x, 12, 21], [x, 2, 0], 1, dark);
  }
  m.box(2, 7, 8, 40, 11, 30, board); m.box(4, 11, 10, 38, 12, 28, col(SLATE));
  for (const x of [6, 23]) {
    m.box(x, 13, 15, x, 13, 25, white); m.box(x + 10, 13, 15, x + 10, 13, 25, white);
    m.box(x - 1, 13, 24, x + 11, 13, 24, bone);
    for (let j = 0; j < 5; j++) m.box(x + 2 + j * 2, 13, 18 + j % 2 * 2, x + 2 + j * 2, 13, 24, white);
    if (x === 23) m.box(x + 2, 13, 17, x + 7, 13, 23, grey);
  }
  m.box(1, 13, 8, 40, 16, 9, dark); m.box(27, 15, 10, 32, 15, 10, bone);
  return m;
}

function boiler() {
  const m = new VoxelModel(35, 32, 31);
  for (const [x, y] of [[4, 19], [29, 5], [26, 24]]) {
    m.beam([x, y, 0], [17, 16, 29], 1.17, wood);
    flameCup(m, 17 + (x - 17) * 0.35, 16 + (y - 16) * 0.45, 0);
  }
  vessel(m, 17, 16, 5, 10.7, 10, iron, 0x978e78);
  for (const dx of [-1, 1]) line(m, [[17 + dx * 10, 16, 13], [17 + dx * 8, 16, 20], [17, 16, 23]], 0.89, grey);
  rope(m, [17, 16, 23], [17, 16, 30], 0, iron);
  drape(m, 13, 26, 21, 27, 15, 11, (_u, t) => t > 0.78 ? 0x86654d : CREAM[0], 5, 0.85, 0.06);
  m.ell(17, 23, 15, 4.4, 4.1, 1.6, paper);
  return m;
}

function cradle() {
  const m = new VoxelModel(42, 28, 18);
  step(m, 1, 3, 37, 19, 5, dark);
  for (const x of [6, 31]) m.box(x, 4, 6, x + 1, 20, 11, wood);
  m.box(5, 3, 6, 34, 5, 12, board); m.box(5, 19, 6, 34, 21, 12, board);
  m.box(8, 6, 6, 30, 18, 6, blue);
  m.ell(25, 13, 8, 4, 5, 1.3, grey);
  m.box(0, 23, 6, 40, 25, 7, paper);
  for (let x = 1; x < 40; x += 2) m.box(x, 24 - (x % 8 === 1 ? 1 : 0), 8, x, 25, 8, ink);
  line(m, [[6, 6, 13], [5, 12, 15], [5, 20, 12]], 0.8, brass);
  return m;
}

// 名簿の上を横切った墨が巻き取り軸を伝い、垂れた紙の上で止まる。
function defaced() {
  const m = scroll();
  for (let x = 7; x < 29; x++) {
    const y = 10 + Math.round(1.4 * Math.sin(x / 4));
    m.box(x, y, 19, x, y + (x < 24 ? 4 : 2), 19, ink);
  }
  m.beam([23, 11, 20], [20, 18, 20], 0.97, ink);
  m.beam([20, 18, 20], [20, 21, 16], 0.87, ink);
  m.beam([20, 21, 16], [20, 21, 7], 0.76, ink);
  return m;
}

// 最初の頁は紙が剥がせないように、机と一緒に鎖で柱に留める。
function codex(closed: boolean) {
  const m = new VoxelModel(40, 29, 37);
  step(m, 3, 4, 32, 19, 12);
  for (const x of [4, 34]) {
    m.box(x, 4, 0, x + 1, 6, 33, dark);
    m.box(x - 1, 3, 26, x + 2, 7, 28, brass);
    m.ell(x + 0.5, 5, 33, 2.3, 2.5, 3, brass);
    for (let j = 0; j < 9; j++) {
      const y = 7 + j, z = 25 - j - Math.round(3 * Math.sin(j / 2.8));
      m.ell(x, y, z, j % 2 ? 1.3 : 0.65, 1.08, 1.03, iron);
    }
  }
  drape(m, 8, 11, 16, 24, 12, 11, (u, v) => u < 0.085 || u > 0.91 || v > 0.88 ? gold : 0x732728, 17, 0.66, 0.28);
  const spine = closed ? 13 : 19;
  for (const side of closed ? [1] : [-1, 1]) {
    for (let i = 0; i <= 13; i++) {
      const x = spine + i * side, z = closed ? 18 : 15 + Math.round(2.1 * Math.sin(i * 0.27));
      m.box(x, 5, 13, x, 22, 13, leather);
      if (i === 13) continue;
      m.box(x, 6, 14, x, 21, z, paper);
      if (closed) m.box(x, 5, z + 1, x, 22, z + 1, leather);
      else if (i > 1 && i < 11) {
        for (let y = 8; y < 21; y += 2) if (hh(x, y, 4) < 0.74) m.put(x, y, z + 1, ink);
        if (side < 0) m.box(x, 11, z + 1, x, 14, z + 1, ink);
      }
    }
  }
  if (closed) {
    m.box(12, 5, 13, 14, 22, 19, dark);
    for (const y of [6, 9, 18, 21]) m.box(12, y, 13, 26, y, 20, brass);
    m.box(22, 12, 20, 27, 15, 20, brass);
    m.ell(21, 13, 20, 2.5, 2.4, 1.3, red);
  } else {
    m.box(19, 6, 16, 19, 25, 16, red);
    m.beam([19, 25, 16], [18, 26, 8], 0.7, red);
    for (const x of [7, 31]) for (const y of [6, 21]) m.ell(x, y, 16, 1.3, 1.3, 1.2, brass);
  }
  return m;
}

export const CITY_OBJECTS = {
  blanks: () => pattern(false), cavity: () => pattern(true), counter: countingBoard,
  hides, scroll, physic, drained: () => physic(true), crown, die, slate, boiler, cradle, defaced,
  codex: () => codex(false), sealed: () => codex(true),
};
