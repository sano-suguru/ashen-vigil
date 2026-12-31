import { board, bone, brass, dark, flax, loop, grey, hh, ink, iron, leather, line, red, rope, VoxelModel, wheel, wood } from './daily';
import { drape, skull } from './parts';

// 納屋の扉は片方だけ外に開く。内側から押された下半分だけ釘を打ち直してある。
function barn(open = false) {
  const m = new VoxelModel(51, 41, 47);
  m.box(4, 5, 0, 46, 33, 3, grey);
  for (let x = 5; x <= 45; x += 3) {
    const top = 24 + Math.floor((20 - Math.abs(x - 25)) * 0.77);
    for (const y of [6, 32]) m.box(x, y, 4, x + 2, y + 1, top, wood);
  }
  for (const x of [5, 43]) m.box(x, 5, 3, x + 2, 32, 25, dark);
  for (const x of [5, 16, 32, 44]) m.box(x - 1, 32, 1, x + 1, 35, 24, dark);
  m.box(4, 33, 22, 46, 35, 24, board);
  m.box(22, 33, 26, 29, 34, 32, ink);
  for (const x of [23, 26]) m.box(x, 35, 26, x, 35, 32, wood);
  line(m, [[5, 34, 24], [25, 34, 40], [44, 34, 24]], 1.5, dark);
  for (let x = 0; x < 51; x++) {
    const top = Math.round(42 - Math.abs(x - 25) * 0.77);
    for (let y = 0; y < 38; y++) {
      const edge = hh(x, y, 2, 713);
      if (edge < 0.42 && (y === 0 || y === 37) || y < 14 && x > 10 && x < 16 && y > 5 && edge < 0.88) continue;
      const straw = edge > 0.9 ? 0x77603b : edge > 0.53 ? 0x695132 : 0x564128;
      m.box(x, y, top - 1, x, y, top + (x % 8 < 2 ? 1 : 0), x % 8 === 0 ? 0x3d3023 : straw);
    }
  }
  m.box(24, 0, 41, 26, 36, 43, dark);
  m.box(17, 32, 3, 31, 34, 20, ink);
  m.box(17, 34, 4, 23, 35, 20, wood);
  if (!open) {
    m.box(25, 34, 4, 31, 35, 20, board);
    for (const z of [8, 15]) {
      line(m, [[14, 36, z], [35, 36, z + 1]], 1.56, dark);
      for (const x of [16, 20, 30, 34]) m.put(x, 38, z + (x > 22 ? 1 : 0), 0xd8d2b2);
    }
    rope(m, [21, 37, 15], [25, 37, 16], 5, flax);
    m.box(22, 37, 9, 24, 38, 11, brass);
  } else {
    line(m, [[32, 35, 2], [40, 39, 3]], 1.6, board);
    for (const x of [21, 23, 25, 28]) m.box(x, 35, 0, x + 1, 39 - (x % 3), 1, leather);
  }
  for (const x of [8, 39]) line(m, [[x, 38, 1], [x + 2, 35, 18]], 0.74, wood);
  return m;
}

function scorpion(slack = false) {
  // 横木に捩り束を通した据え弩。正面は +y。車輪を半ば埋め、死んだ巻き手を歯車に巻き込む。
  const m = new VoxelModel(67, 61, 42);
  for (const x of [22, 44]) {
    wheel(m, [x, 33, 8], 11, [1, 0, 0], { thick: 2 });
    m.box(x - 2, 25, 4, x + 2, 38, 18, dark);
    line(m, [[x, 25, 13], [x, 9, 1]], 2, board);
  }
  m.box(17, 30, 8, 49, 35, 11, board);
  for (const z of [16, 26]) m.box(11, 34, z, 55, 41, z + 3, board);
  for (const s of [-1, 1]) {
    const x = 33 + s * 17;
    m.box(x - 4, 34, 16, x + 4, 42, 30, dark);
    m.box(x - 3, 35, 15, x + 3, 40, 31, flax);
    for (const z of [14, 30]) m.box(x - 4, 34, z, x + 4, 41, z + 1, iron);
    const end = 33 + 30 * s, y = slack ? 35 : 22;
    line(m, [[x, 38, 23], [end - s, y, 22]], 1.9, wood);
    if (slack) rope(m, [end - s, y, 22], [end - 4 * s, y + 3, 0], 1, flax);
    else line(m, [[end - s, y, 22], [33, 11, 22]], 0.8, flax);
  }
  m.box(29, 5, 16, 37, 54, 20, dark);
  for (const x of [30, 36]) m.box(x - 1, 7, 21, x + 1, 53, 22, brass);
  if (!slack) {
    line(m, [[33, 10, 23], [33, 58, 23]], 1.15, board);
    m.ell(33, 55, 23, 2.35, 5, 1.62, iron);
    for (const x of [31, 35]) m.box(x, 12, 23, x, 17, 25, red);
  }
  wheel(m, [25, 11, 15], 7.5, [1, 0, 0]);
  m.box(23, 10, 14, 42, 12, 16, iron);
  line(m, [[41, 11, 15], [41, 16, 22], [47, 16, 22]], 1.25, brass);
  skull(m, 18, 10, 5);
  line(m, [[26, 10, 11], [21, 8, 7], [14, 12, 1]], 0.78, bone);
  m.box(21, 33, 12, 22, 34, 40, dark);
  drape(m, 8, 32, 22, 34, 40, 11, (u, v) => u < 0.2 && v < 0.4 ? 0xd2bd88 : 0x803727);
  return m;
}

function quarrel() {
  const m = new VoxelModel(7, 47, 8);
  m.box(2, 3, 3, 4, 40, 5, board);
  for (const x of [0, 6]) line(m, [[x, 0, 5], [3, 13, 4]], 0.8, red);
  m.ell(3, 40, 4, 2.8, 6, 2, iron);
  m.put(3, 46, 4, 0xe1dbbd);
  return m;
}

export const OPEN_ROAD = {
  barn, brokenBarn: () => barn(true), scorpion, unstrung: () => scorpion(true), quarrel,
  punt, capstan, fishnet, barepost: () => fishnet(true),
  shelter, bellows, ashcart, fired: () => ashcart(true),
  carriage, silent: () => carriage(true),
  carriage1: () => carriage(false, 1), silent1: () => carriage(true, 1),
  carriage2: () => carriage(false, 2), silent2: () => carriage(true, 2),
};

// 二艘の平底舟。両端を同じように反らせ、櫂は腹の内側に縛ってある。
function punt() {
  const m = new VoxelModel(27, 57, 18);
  for (let y = 1; y <= 55; y++) {
    const tip = Math.max(0, Math.abs(y - 28) - 17);
    const w = 12 - Math.floor(tip * tip * 0.08), h = 2 + Math.floor(tip * tip * 0.055);
    m.box(13 - w, y, 0, 13 + w, y, h, dark);
    m.box(14 - w, y, h, 12 + w, y, h + 1, y % 4 === 0 ? dark : board);
    for (const s of [-1, 1]) {
      const x = 13 + s * w;
      m.box(x - 1, y, h, x + 1, y, h + 3, wood);
      m.box(x - 1, y, h + 3, x + 1, y, h + 4, y % 15 < 2 ? brass : leather);
    }
  }
  for (const y of [6, 50]) {
    m.box(5, y - 1, 6, 21, y + 1, 7, board);
    m.cyl(13, y, 6, 12, 1.55, dark);
    m.cyl(13, y, 10, 11, 2.12, flax);
  }
  line(m, [[3, 47, 6], [4, 17, 6], [5, 10, 7]], 0.81, flax);
  m.box(3, 39, 6, 5, 48, 7, board);
  for (let i = 0; i < 3; i++) loop(m, 20, 41, 4 + i, 3.2, flax);
  return m;
}

function capstan() {
  const m = new VoxelModel(34, 31, 36);
  for (const x of [8, 24]) m.box(x - 2, 2, 0, x + 2, 27, 4, dark);
  for (let y = 4; y < 25; y += 4) m.box(2, y, 4, 30, y + 2, 6, board);
  m.cyl(16, 16, 5, 22, 6, wood);
  for (const z of [8, 16, 20]) m.cyl(16, 16, z, z + 1, 7.4, iron);
  for (let i = 0; i < 4; i++) m.cyl(16, 16, 9 + 2 * i, 10 + 2 * i, 7 + i / 5, flax);
  m.box(1, 14, 18, 31, 17, 19, board);
  m.box(8, 4, 4, 10, 7, 32, wood);
  m.box(7, 4, 29, 22, 7, 31, dark);
  m.box(17, 5, 25, 18, 6, 29, iron);
  m.box(15, 3, 21, 20, 8, 26, brass);
  m.box(16, 3, 22, 19, 8, 25, 0xf5bd62);
  return m;
}

function fishnet(cut = false) {
  const m = new VoxelModel(38, 25, 46);
  m.box(16, 5, 0, 19, 9, 44, wood);
  m.box(2, 4, 36, 35, 8, 39, dark);
  line(m, [[3, 7, 37], [17, 8, 21], [32, 7, 37]], 1.5, dark);
  m.cyl(18, 7, 32, 38, 3.5, flax);
  for (let i = 0; i < 8; i++) line(m, [[9 + i * 2, 11, 0], [17, 7, 11 + i]], 0.84, () => 0x4d582e);
  for (const x of [4, 32]) rope(m, [x, 7, 38], [x + 2, 11, cut ? 27 : 29], 0, flax);
  if (!cut) {
    m.ell(18, 13, 18, 10, 5.2, 8, 0x40392c);
    m.ell(16, 17, 21, 5, 2, 3.1, 0x9ba59a);
    for (let i = 0; i < 7; i++) {
      const x = 4 + i * 4.7;
      line(m, [[x, 12, 28], [24 - i * 2.3, 20, 14], [22 - i, 14, 9]], 0.65, flax);
      line(m, [[x, 12, 28], [10 + i * 2.4, 20, 14], [17 + i, 14, 9]], 0.65, flax);
    }
    line(m, [[3, 11, 29], [15, 14, 26], [33, 11, 29]], 1.21, red);
    rope(m, [15, 14, 26], [18, 7, 39], 0, flax);
  }
  return m;
}

// 峠の風除け。積み石は風上に厚く、風下に横になれるだけの屋根が残る。
function shelter() {
  const m = new VoxelModel(55, 46, 46);
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 7; i++) {
      const x = 1 + i * 7 + j % 2;
      if (j > 3 && i > 4 && i + j > 9) continue;
      m.ell(x + 4, 18 + j * 0.53, j * 3.76 + 2, 5, 7 - j * 0.4, 3, grey);
      if (j === 5) m.ell(x + 3, 21, 22, 4.8, 5.2, 1.5, 0x978e7a);
    }
  }
  for (const x of [8, 36]) {
    line(m, [[x, 22, 20], [x, 38, 15], [x, 36, 1]], 1.42, dark);
    line(m, [[x, 21, 3], [x, 37, 14]], 1.33, dark);
  }
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 4;
    if (i !== 6 && i !== 5) line(m, [[x, 20, 22], [x, 38 + i % 4, 16]], 1.95, wood);
  }
  m.box(10, 28, 0, 24, 35, 2, leather);
  skull(m, 14, 30, 4);
  line(m, [[43, 16, 0], [45, 26, 42]], 1.4, dark);
  drape(m, 45, 25, 47, 45, 40, 7, (_u, t) => t < 0.58 ? 0xa88b59 : 0x742b1e, 0, 1.3);
  return m;
}

// 残ったふいごが煙突と一緒に倒れた焼き場。吹き込んだ風が、底に残る熱を運ぶ。
function bellows() {
  const m = new VoxelModel(55, 39, 45);
  for (let j = 0; j < 5; j++) for (let x = 0; x < 8; x++) {
    const a = 2 + x * 6 + j % 2 * 2;
    if (j > 1 && x >= 5 || x === 0 && j > 0) continue;
    m.box(a, 12, j * 4, a + 5, 22 + (j % 2), j * 4 + 3, j === 4 ? grey : hh(x, j, 0, 179) > 0.67 ? leather : 0x554337);
  }
  for (let j = 0; j < 5; j++) {
    const r = 6 - j * 0.62;
    m.cyl(19 - j * 0.37, 17 + j * 0.57, 20 + j * 4, 23 + j * 4, r, j % 2 ? iron : grey);
  }
  m.cyl(17.5, 19, 39, 40, 3.1, iron); m.cyl(17.5, 19, 40, 41, 2.1, ink);
  m.box(12, 22, 2, 24, 24, 12, dark);
  for (let x = 13; x < 25; x++) m.box(x, 23, 3, x, 25, 3 + x % 3, x & 1 ? 0xb54618 : 0xdd6c21);
  for (const x of [14, 17, 20, 23]) line(m, [[x, 25, 9], [x, 26, 1]], 0.73, iron);
  for (let j = 0; j < 4; j++) m.ell(37, 22, 6 + j * 1.9, 9 - j % 2, 7, 1.54, j % 2 ? dark : leather);
  line(m, [[25, 20, 9], [45, 22, 16], [52, 22, 17]], 1.7, wood);
  line(m, [[45, 25, 2], [47, 24, 25]], 1.16, dark);
  drape(m, 47, 25, 49, 38, 23, 5, () => 0xc08d5b, 0, 1.3);
  return m;
}

function ashcart(bare = false) {
  const m = new VoxelModel(38, 41, 32);
  m.box(7, 7, 3, 30, 32, 5, dark);
  m.box(4, 17, 3, 32, 20, 5, iron);
  for (const x of [7, 29]) {
    line(m, [[x, 6, 1], [x - 1, 29, 9], [x, 39, 6]], 1.5, wood);
    m.box(x - 1, 6, 3, x + 1, 28, 9, wood);
  }
  wheel(m, [32, 18, 8], 9, [1, 0, 0]);
  wheel(m, [3, 15, 5], 8, [0.67, 0, 0.8]);
  for (let z = 0; z < 3; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) {
    const i = x * 6 + 9, j = 8 + y * 5;
    if (hh(i, y, z, 137) < z * 0.23) continue;
    m.box(i, j, 6 + z * 3, i + 5, j + 3, 8 + z * 3, (x + y + z) % 3 ? 0xaf6e48 : 0xd49764);
  }
  if (!bare) {
    for (let i = 0; i < 16; i++) m.ell(11 + i * 7 % 17, 9 + i * 33 % 22, 10 + i % 6, 6, 7, 6, i % 3 ? 0x3e3933 : 0x554f48);
    m.ell(19, 18, 18, 9, 10, 6, 0x615852);
  }
  return m;
}

// 聖都の霊柩車。前の曳き棒には鎖が残り、後ろに手を伸ばせば鐘の舌を抜ける。
function carriage(quiet = false, step = 0) {
  const m = new VoxelModel(37, 66, 63);
  for (const y of [15, 39]) {
    for (const x of [4, 32]) wheel(m, [x, y, 8], 8, [1, 0, 0], { thick: 2, spin: step * Math.PI / 9 });
    m.box(4, y - 1, 7, 32, y + 1, 9, iron);
  }
  m.box(6, 6, 9, 30, 48, 12, dark);
  for (let y = 6; y < 48; y += 4) m.box(6, y, 12, 30, y + 3, 13, board);
  for (const x of [11, 25]) {
    line(m, [[x, 32, 10], [x, 55, 10], [x, 62, 15]], 1.8, dark);
    rope(m, [x, 51, 10], [18, 64, 15], 5, iron);
    m.ell(x, 61, 15, 2.2, 2.4, 2.3, brass);
  }
  for (const x of [8, 28]) {
    for (const y of [9, 43]) {
      m.box(x - 1, y - 1, 12, x + 1, y + 1, 39, dark);
      for (const z of [15, 31, 34]) m.cyl(x, y, z, z + 1, 2.2, brass);
      m.cyl(x, y, 40, 48, 0.9, brass);
      m.ell(x, y, 49, 1.4, 1.4, 2.5, 0xeac77d);
    }
    drape(m, x, 10, x, 42, 34, 8, (u, v) => v > 0.76 || Math.abs(u - 0.5) < 0.04 ? 0xbb9344 : 0x511c27, 0, 1.3, 0.16);
    drape(m, x, 11, x, 39, 14, 8, (u, v) => v > 0.81 || u < 0.09 ? 0x876f44 : 0x241d23);
  }
  for (let x = 6; x <= 30; x++) {
    const h = 45 - Math.abs(x - 18) * 0.82;
    m.box(x, 5, h - 2, x, 47, h, x % 6 === 0 ? brass : 0x313037);
  }
  for (let y = 11; y <= 42; y++) {
    const w = 5 + Math.round(2.7 * Math.sin((y - 11) / 31 * 2.64));
    m.box(18 - w, y, 14, 18 + w, y, 23, (y === 18 || y === 36) ? brass : wood);
    m.box(20 - w, y, 24, 16 + w, y, 24, 0x574234);
  }
  skull(m, 18, 35, 26);
  // 弔鐘を吊るす後ろ梁。
  m.box(7, 4, 35, 29, 8, 38, dark);
  m.box(17, 2, 31, 19, 8, 37, iron);
  for (let z = 22; z < 34; z++) m.cyl(18, 6, z, z, 3 + (z - 33) ** 2 * 0.029, brass);
  m.cyl(18, 6, 21, 22, 7, brass);
  if (!quiet) {
    const dx = [0, 2, -2][step];
    line(m, [[18, 6, 22], [18 + dx, 6, 15]], 1.35, iron);
    m.ell(18 + dx, 6, 16, 2.4, 2, 2.1, 0xe6ba69);
    drape(m, 15 + dx, 3, 21 + dx, 3, 17, 11, () => 0xaa4533);
  }
  m.cyl(18, 26, 43, 60, 1.15, brass);
  m.box(13, 25, 54, 23, 27, 56, brass);
  return m;
}
