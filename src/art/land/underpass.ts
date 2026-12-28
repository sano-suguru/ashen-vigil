// 軍役、宿泊、くじ。道を選んだ後もその場に残っている物。
import { VoxelModel, board, bone, dark, leather, step, white, blue, red, paper, brass, wood, iron, rope, hh, grey, gold } from './daily';

// 敵味方の旗を、同じ糸で裏から縫ってある。裂けば槍が外へ傾き、縫い目が別々に垂れる。
function colors(torn: boolean) {
  const m = new VoxelModel(48, 29, 46);
  for (const side of [-1, 1]) {
    const pole = (z: number) => 24 + side * (14 + z * (torn ? 0.154 : 0.013));
    const cloth = side < 0 ? red : blue;
    for (let i = 0; i < 7; i++) {
      const a = i * 1.93, x = pole(0) + Math.cos(a) * 4, y = 12 + Math.sin(a) * 4;
      m.ell(x, y, 1.4, 3, 2.4, 1.7 + hh(i, Math.round(y), side, 43) * 2, grey);
    }
    m.beam([pole(0), 12, 0], [pole(40), 12, 40], 1.13, wood);
    m.beam([pole(38), 12, 38], [pole(44), 12, 44], 0.84, brass);
    m.box(pole(38) - 2, 11, 37, pole(38) + 2, 12, 38, iron);
    for (const z of [19, 20, 33, 34]) m.cyl(pole(z), 12, z, z, 1.75, brass);
    for (let i = 0; i <= 14; i++) {
      const top = torn ? 35 - 1.06 * i : 35 - Math.sin(i / 8) * 2;
      const drop = i < 3 || i > 10 ? 20 : 18 - (i % 4) * 0.89;
      for (let v = 0; v <= drop; v++) {
        const z = top - v;
        const x = pole(z) - side * i * (torn ? 0.67 : 1);
        const y = 12 + i * (torn ? 0.54 : 0.17) + Math.sin(i + v * 0.53) * 0.74;
        if (v > 13 && hh(i, v, side, 39) < 0.12) continue;
        const emblem = side < 0 ? Math.abs(v - 5 - Math.abs(i - 7) * 0.8) < 1.6 :
          (i === 6 || i === 7 || v === 8 || v === 9) && i > 2 && i < 12 && v > 3 && v < 15;
        const tint = emblem ? paper : cloth;
        m.box(x, y, z, x + 0.55, y + 0.67, z + 0.57, tint);
        if (i === 14 && v % 3 === 0) m.put(x, y + 1, z, gold);
      }
    }
    if (torn) rope(m, [pole(23) - side * 9, 20, 19], [24 + side * 3, 24, 0], 4);
  }
  if (!torn) for (let i = 0; i < 6; i++) m.beam([22, 16, 16 + i * 3], [26, 16, 17 + i * 3], 0.5, paper);
  return m;
}

// 四十皿目だけ銀の蓋がない。肉から骨が突き出した同じ皿を、厨房、運ぶ肩、裏口で描く。
function roast(m: VoxelModel, x: number, y: number, z: number) {
  m.ell(x, y, z + 1, 7.2, 4.8, 1.08, iron);
  m.ell(x, y, z + 2, 7.8, 5.1, 1.13, paper);
  m.ell(x, y, z + 2, 6.6, 4.2, 1.28, 0x893629);
  m.ell(x - 1, y, z + 4, 4.6, 3.4, 2.7, leather);
  m.beam([x - 4, y, z + 4], [x + 4.7, y, z + 5], 2.13, red);
  m.beam([x + 2, y, z + 5], [x + 7, y, z + 6], 0.74, bone);
  for (const i of [-1, 1]) m.ell(x + 7.5, y + i, z + 6, 1.23, 0.76, 1.04, white);
  for (let u = -4; u < 2; u += 2) m.beam([x + u, y, z + 6], [x + u - 1, y + 2, z + 4], 0.5, 0xd69048);
}
function platter() {
  const m = new VoxelModel(19, 12, 9);
  roast(m, 9, 6, 0);
  return m;
}
function butcher(emptied: boolean) {
  const m = new VoxelModel(41, 27, 27);
  step(m, 2, 2, 36, 20, 12);
  for (let i = 0; i < 6; i++) {
    const x = 9 + i % 2 * 21, y = 7 + Math.floor(i / 2) * 5;
    m.ell(x, y, 13, 4.5, 2.7, 0.82, 0x4a1612);
  }
  for (const y of [6, 18]) {
    m.cyl(7, y, 13, 15, 4, iron); m.ell(7, y, 15, 4.4, 4.1, 3.7, grey);
    m.ell(7, y, 19, 1, 1, 1.2, brass);
  }
  for (const x of [31, 34]) {
    m.box(x, 12, 13, x, 19, 13, iron); m.ell(x, 20, 13, 1.3, 1.6, 0.57, x === 31 ? blue : iron);
  }
  m.box(27, 6, 14, 33, 6, 18, iron);
  m.beam([33, 6, 17], [37, 6, 22], 0.95, dark);
  if (emptied) {
    for (const x of [18, 19, 22]) m.box(x, 18, 13, x, 22, 13, red);
    m.box(18, 22, 8, 19, 22, 13, red);
  } else roast(m, 20, 14, 13);
  return m;
}

function delivery(full: boolean) {
  const m = new VoxelModel(49, 32, 43);
  for (const x of [4, 41]) {
    m.box(x, 4, 0, x + 3, 10, 39, dark);
    m.box(x - 2, 2, 0, x + 5, 13, 5, grey);
    m.box(x - 1, 3, 34, x + 4, 12, 38, grey);
    m.box(x + 1, 10, 12, x + 2, 23, 13, dark);
    m.beam([x + 1, 10, 2], [x + 1, 21, 12], 1.13, wood);
  }
  m.box(2, 2, 39, 47, 11, 42, grey);
  m.box(8, 6, 0, 40, 7, 38, 0x140d0b);
  for (const z of [2, 8, 28, 34]) m.box(7, 9, z - 2, 42, 10, z + 2, board);
  for (const side of [-1, 1]) {
    m.beam([5, 11, 26 - 6 * side], [43, 11, 26 + side * 8], 1.84, wood);
    for (const x of [7, 40]) m.ell(x, 13, 26 + side * (x - 23) * 0.36, 1.4, 0.77, 1.04, iron);
    for (let i = 0; i < 4; i++) {
      const x = 24 + (6 + i) * side, y = (full ? 20 : 14) - Math.abs(i - 1);
      m.beam([24 + side * 13, 8, 21], [x, y - 3, 16], 0.85, bone);
      m.beam([x, y - 3, 16], [x + side, y, 14], 0.8, white);
    }
  }
  m.box(5, 10, 12, 43, 25, 13, board);
  for (let x = 14; x < 35; x += 3) m.box(x, 13, 14, x + 1, 17 + x % 7, 14, red);
  if (full) roast(m, 24, 20, 14);
  return m;
}

// 抽選台へ回す前の札箱。前板を外すと、黒い札のない底まで見える。
function votes(dumped: boolean) {
  const m = new VoxelModel(52, 42, 34);
  step(m, 8, 3, 34, 21, 9);
  for (const x of [11, 37]) {
    m.box(x, 4, 10, x + 2, 20, 25, dark);
    for (const z of [11, 20]) {
      m.box(x - 1, 4, z, x + 3, 20, z + 1, iron);
      m.put(x + 1, 21, z, brass(x + 1, 21, z));
    }
  }
  for (let i = 1; i < 24; i++) m.box(12 + i, 3, 10, 12 + i, 5, 30, i % 5 ? wood : dark);
  if (!dumped) {
    for (let i = 0; i < 5; i++) m.box(13, 20, 10 + 3 * i, 37, 21, 11 + 3 * i, board);
    m.box(22, 22, 9, 28, 22, 15, iron);
    m.box(24, 23, 11, 26, 23, 13, brass);
  } else {
    m.beam([5, 26, 1], [29, 28, 2], 2.2, board);
    m.beam([17, 32, 2], [39, 21, 14], 2.1, wood);
  }
  for (let i = 0; i < 66; i++) {
    const roll = hh(i, 1, 3, 48), u = hh(i, 3, 5, 17), v = hh(3, i, 5, 19);
    const inside = !dumped || i < 9, x = inside ? 14 + 19 * u : 3 + 43 * u;
    const y = inside ? 7 + 9 * v : 14 + 24 * v;
    const z = inside ? 11 + (dumped ? 1 : i / 4.8) : y > 24 || x < 8 || x > 42 ? 1 : 10;
    m.beam([x, y, z], [x + roll * 5 - 2.5, y + 2, z + 1], 1.05, paper);
    if (i % 3 === 0) m.put(x, y, z + 1, red(x, y, z + 1));
  }
  return m;
}

// 寝台と同じ幅を木枠で囲う。下り口の奥に行くほど、踏板の端から順に灯りが届かなくなる。
function underbed() {
  const m = new VoxelModel(34, 47, 5);
  m.box(2, 3, 0, 31, 44, 0, 0x09080a);
  for (const x of [1, 30]) m.box(x, 2, 0, x + 2, 45, 2, wood);
  for (const y of [1, 43]) m.box(2, y, 0, 31, y + 2, 2, board);
  for (const x of [2, 30]) for (const y of [3, 41]) {
    m.box(x, y, 3, x + 1, y + 2, 3, iron);
    m.put(x, y + 1, 4, brass(x, y + 1, 4));
  }
  const treads = [0x1d1515, 0x291d1b, 0x382823, 0x563722, 0x754830, 0xa26b3d];
  for (const [i, edge] of treads.entries()) {
    const y = 11 + i * 5;
    m.box(9 - i, y, 0, 24 + i, y + 2, 0, i ? treads[i - 1] : 0x141111);
    m.box(9 - i, y, 1, 24 + i, y, 1, edge);
    if (i > 2) m.put(12 + i, y + 1, 1, iron(12 + i, y + 1, 1));
  }
  return m;
}

export const UNDERPASS = {
  underbed,
  roast: () => butcher(false), carved: () => butcher(true), platter,
  hatchway: () => delivery(false), accepting: () => delivery(true),
  lots: () => votes(false), exposed: () => votes(true),
  joined: () => colors(false), divided: () => colors(true),
};
