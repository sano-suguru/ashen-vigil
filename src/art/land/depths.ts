// 地下に置き去りにされた道具。手を出す前に危険と中身を読めるようにする。
import { VoxelModel, board, bone, brass, dark, flax, gold, grey, hh, iron, leather, paper, red, rope, step, vessel, wood } from './daily';

// 桶には水、戸には鎖。吊り縄を掛けた房、盾を押し付けた房、飲み水を受け取らなかった二人の房。
function cell(ward: 'rope' | 'guard' | 'dry', open: boolean) {
  const m = new VoxelModel(54, 38, 41);
  m.box(4, 9, 0, 49, 19, 1, grey);
  for (const x of [4, 43]) {
    for (let z = 0; z < 35; z += 4) {
      const r = z % 8 === 0 ? 1 : 0;
      m.box(x - r, 7 - r, z, x + 6 + r, 15 + r, z + 3, grey);
      m.box(x, 15, z, x + 6, 15, z, dark);
    }
    for (const z of [5, 29]) m.box(x - 1, 6, z, x + 7, 17, z + 2, iron);
  }
  m.box(2, 6, 35, 51, 15, 39, board);
  // 二枚の扉は外へ開く。錠前が付いている方と蝶番の位置を合わせる。
  for (const s of [-1, 1]) {
    const x = 26 + s * 15, dx = open ? -s * 5 : -s * 14, dy = open ? 16 : 0;
    for (const z of [3, 17, 31]) {
      m.beam([x, 13, z], [x + dx, 13 + dy, z], 1.55, iron);
      m.ell(x, 13, z, 2.4, 2.3, 2, brass);
    }
    for (let i = 0; i < 5; i++) {
      const bx = x + dx * i / 4, by = 13 + dy * i / 4;
      m.beam([bx, by, 1], [bx, by, 33], i === 4 ? 1.34 : 0.84, iron);
    }
    if (open) m.beam([x, 17, 17], [x + dx, 29, 12], 0.9, brass);
    if (ward === 'dry') {
      const hand = 26 + 9 * s;
      if (!open) {
        m.beam([hand, 4, 10], [hand, 14, 22 + s * 3], 1.34, bone);
        for (let i = -2; i < 2; i++) m.beam([hand + i, 12, 23 + s * 3], [hand + i * 0.7, 16, 21 + s * 3], 0.56, paper);
      }
      for (let i = 0; i < 9; i++) {
        const y = open ? 18 + i * 1.7 : 16 + i;
        m.ell(26 + s * (16 - 0.76 * i), y, open ? 1 : 12 - i * 1.31, 0.93, 1.53, i % 2 ? 1.37 : 0.63, iron);
      }
    }
  }
  if (!open) {
    m.box(23, 15, 13, 29, 17, 18, brass);
    m.box(26, 17, 15, 26, 17, 17, 0x131111);
  } else m.box(29, 22, 0, 34, 26, 1, brass);
  if (ward !== 'dry') {
    const x = ward === 'guard' ? 11 : 42;
    vessel(m, x, 30, 1, 5.7, 9, wood, 0x3d8691);
    m.cyl(x, 30, 8, 8, 5.58, iron);
    m.cyl(x, 30, 9, 9, 4.76, 0x528696);
    m.box(x - 3, 29, 10, x, 29, 10, 0xa9c5bf);
    if (open) for (let j = 0; j < 24; j++) {
      const u = 18 + 19 * hh(j, 1, x, 7), v = 19 + 14 * hh(j, 5, x, 5);
      m.ell(u, v, 0, 2, 1.35, 0.51, 0x263d41);
    }
  }
  if (ward === 'guard') {
    for (let i = -7; i <= 7; i++) {
      const x = 35 + i, v = 22 + 0.055 * i * i;
      m.beam([x, v, 1 + Math.abs(i) * 0.46], [x, v - 3, 24 - Math.abs(i) * 0.48], 0.87, Math.abs(i) === 7 ? iron : i % 5 ? red : wood);
    }
    m.ell(35, 21, 14, 3.2, 1.97, 3.23, brass);
    m.box(31, 21, 19, 39, 22, 19, paper);
  } else if (ward === 'rope') {
    rope(m, [12, 11, 37], [17, 19, 27], 2);
    for (let i = 0; i < 32; i++) m.ell(17 + 4 * Math.cos(i * 0.2), 19, 19 + 8 * Math.sin(i * 0.2), 0.91, 0.92, 1.15, flax);
    m.cyl(17, 19, 24, 29, 1.88, flax);
  }
  return m;
}

// 袋は左の桝から石工の荷の上へ移す。空いた桝には紐の跡が残る。
function wages(paid: boolean) {
  const m = new VoxelModel(54, 32, 32);
  step(m, 2, 6, 24, 19, 12);
  m.box(4, 8, 13, 23, 22, 13, 0x513428);
  for (const x of [4, 23]) m.box(x, 8, 13, x, 22, 15, dark);
  for (const y of [8, 22]) m.box(4, y, 13, 23, y, 15, board);
  for (let i = 0; i < 13; i++) m.box(6 + i, 10, 13, 6 + i, 12, 13, i % 5 === 0 ? red : paper);
  m.box(26, 3, 2, 48, 25, 4, wood);
  for (const y of [3, 23]) m.box(26, y, 5, 48, y + 2, 10, board);
  for (const x of [27, 45]) m.box(x, 4, 0, x + 2, 24, 5, dark);
  for (const y of [7, 17]) {
    m.beam([30, y, 8], [45, y, 8], 4.7, leather);
    for (const x of [32, 40]) m.cyl(x, y, 12, 13, 1.56, flax);
  }
  m.box(30, 8, 13, 44, 19, 13, paper);
  for (const x of [30, 44]) rope(m, [x, 2, 4], [x, 25, 8], -9);
  const x = paid ? 37 : 14, y = paid ? 14 : 17;
  m.ell(x, y, 18, 5.2, 4.87, 5.3, red);
  m.cyl(x, y, 22, 24, 2.36, flax);
  m.cyl(x, y, 25, 26, 3.23, leather);
  rope(m, [x, y + 2, 23], [x + 4, y + 6, 17], 1.3);
  m.ell(x, y + 5, 19, 1.86, 0.71, 2.22, brass);
  if (!paid) for (let i = 0; i < 5; i++) m.cyl(19 + i % 2 * 2, 14 + i * 2, 14, 14, 1.61, brass);
  return m;
}

// 蜜蝋の栓は糸で対にしてある。歯を立てた溝を見せるように、手前の組だけ台へ出した。
function stoppers(taken: boolean) {
  const m = new VoxelModel(39, 31, 35);
  step(m, 4, 4, 31, 23, 11);
  m.box(7, 5, 12, 30, 16, 18, 0x39241b);
  for (const x of [7, 29]) m.box(x, 5, 12, x + 1, 16, 19, wood);
  for (const y of [5, 16]) m.box(7, y, 12, 30, y, 19, board);
  for (let i = 0; i < 20; i++) {
    const x = 10 + i % 5 * 4, y = 7 + Math.floor(i / 5) * 2.5;
    m.ell(x, y, 19 + hh(i, 2, 1, 9), 1.64, 1.27, 1.63, i % 4 ? paper : flax);
  }
  m.box(7, 4, 19, 30, 6, 30, wood);
  for (const x of [10, 25]) {
    m.box(x, 4, 19, x + 1, 7, 30, brass);
    m.box(x, 16, 13, x + 1, 17, 19, brass);
  }
  m.box(10, 18, 12, 31, 26, 12, 0x44201a);
  if (!taken) {
    for (const x of [15, 27]) {
      m.beam([x - 1, 24, 13], [x + 1, 20, 15], 2.25, paper);
      for (const j of [0, 2, 4]) m.put(x, 24 - j, 15 + j / 2, 0x925439);
    }
    rope(m, [14, 23, 14], [26, 23, 14], 1.26, flax);
  }
  m.cyl(6, 23, 12, 13, 3.24, brass); m.cyl(6, 23, 14, 21, 1.92, paper);
  m.ell(6, 23, 23, 0.93, 0.73, 1.85, 0xffcb5b);
  return m;
}

// 名を削った石。紙の上には切り傷の白い線だけが写る。
function rubbing(printed: boolean) {
  const m = new VoxelModel(49, 35, 44);
  m.box(3, 1, 0, 45, 27, 2, grey);
  m.box(7, 3, 3, 41, 13, 32, grey);
  for (let x = 7; x <= 41; x++) {
    const z = 34 + 7 * Math.cos((x - 24) / 13) - hh(x >> 2, 0, 1, 25) * 2;
    m.box(x, 4, 30, x, 13, z, grey);
  }
  for (const x of [10, 38]) {
    m.box(x, 10, 7, x + 1, 14, 33, 0x3f3936);
    m.box(x, 14, 7, x, 14, 32, 0x94867a);
  }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 22; j++) {
    const z = 29 - 7 * i;
    const off = hh(i, j >> 1, 1, 5) > 0.6 ? 1 : 0;
    m.box(14 + j, 13, z - 3 + off, 14 + j, 13, z + off, 0x312b29);
    m.put(14 + j, 13, z - 4 + off, 0xada093);
  }
  m.box(14, 13, 8, 34, 13, 9, 0x322927);
  if (printed) {
    m.box(13, 14, 7, 35, 14, 16, paper);
    for (let i = 0; i < 21; i++) for (let j = 0; j < 8; j++) {
      if (j === 1 || i > 15 && (i === 16 || i === 20 || j === 6)) continue;
      m.put(14 + i, 14, 8 + j, hh(i, j, 1, 23) < 0.81 ? 0x272422 : 0x625d54);
    }
    for (const x of [13, 35]) m.put(x, 15, 16, gold);
  } else {
    for (const x of [30, 34]) m.box(x, 14, 8, x, 14, 14, 0x241e19);
    m.box(30, 14, 14, 34, 14, 14, 0x241e19);
    m.box(16, 16, 3, 35, 27, 4, paper);
    m.beam([16, 27, 5], [35, 27, 5], 1.81, paper);
  }
  m.beam([15, 18, 5], [25, 26, 5], 1.2, 0x141111);
  m.beam([4, 24, 3], [10, 14, 4], 1.45, iron);
  for (let i = 0; i < 18; i++) m.ell(26 + i % 8 * 2, 19 + hh(i, 1, 0, 82) * 11, 3, 1.1, 1.4, 0.96, grey);
  return m;
}

// 支柱の奥で鉱脈を割る。割れ目の向こうからも、内側へ指が回り込んでくる。
function seam(digs: number) {
  const m = new VoxelModel(68, 44, 50);
  for (const x of [3, 58]) {
    m.box(x, 7, 0, x + 5, 22, 42, dark);
    m.box(x + 1, 21, 0, x + 4, 23, 39, board);
    for (const z of [6, 34]) m.box(x - 1, 12, z, x + 6, 23, z + 2, iron);
    m.beam([x + 2, 37, 1], [x + 2, 19, 24], 2.27, wood);
  }
  if (digs < 3) {
    m.box(1, 9, 40, 65, 20, 45, wood);
    for (let x = 8; x < 59; x++) for (let z = 0; z < 43; z++) {
      const lip = 35 + 2 * Math.sin(z * 0.7) - Math.abs(z - 22) * 0.45;
      const crack = digs === 1 ? (22 - Math.abs(z - 23) * 1.32) * 0.15 : digs === 2 ? (25 - Math.abs(z - 19)) * 0.39 : -1;
      if (Math.abs(x - lip) < crack) continue;
      const band = x + z * 0.62 + Math.sin(z * 0.47) * 2;
      const a = Math.floor(band / 8), b = Math.floor((z + 2 * a) / 6), k = hh(a, 1, b, 19);
      const edge = band - a * 8 < 1 || (z + 2 * a) % 6 === 5;
      const y = 15 + k * 7 + hh(x, 0, z, 24) * 2 - (edge ? 2 : 0);
      const ore = Math.abs(band - 46.5) < 2 && hh(x, 2, z, 27) < 0.73;
      m.box(x, 3, z, x, y, z, edge ? 0x332e2c : k < 0.33 ? grey : k < 0.74 ? 0x554c47 : 0x8d8173);
      if (ore) m.put(x, Math.floor(y) + 1, z, k < 0.74 ? 0xdabc73 : gold);
    }
    if (digs === 2) {
      m.beam([30, 7, 18], [24, 24, 21], 2.4, bone);
      for (let i = 0; i < 4; i++) {
        m.beam([25, 24, 18 + i * 2], [19, 25, 17 + i * 3], 0.92, bone);
        m.beam([19, 25, 17 + i * 3], [16 + Math.abs(i - 2), 23, 16 + i * 3], 0.81, paper);
      }
    }
  } else {
    m.beam([3, 14, 42], [20, 6, 12], 3.44, board);
    m.beam([23, 7, 7], [63, 15, 39], 3.15, wood);
    m.beam([19, 6, 10], [26, 8, 11], 1.54, flax);
  }
  for (let i = 0; i < 19 + digs * 7; i++) {
    const x = 3 + hh(i, 1, 4, 43) * 61, y = 15 + hh(i, 3, 9, 12) * 21;
    const r = 1 + hh(i, 1, 3, 21) * (Math.abs(x - 34) < 14 ? 2 : 4);
    m.ell(x, y, r * 0.43, r, r * 0.91, r * 0.8, i % 2 ? 0x897968 : 0x564f4b);
  }
  // 左に坑灯、右に柄を立てたつるはし。
  m.box(6, 22, 26, 12, 29, 27, iron); m.box(6, 22, 35, 12, 29, 36, iron);
  m.cyl(9, 26, 28, 34, 2.77, 0xe58231);
  m.ell(9, 28, 31, 1.86, 1.1, 3.15, 0xffeb9c);
  for (const x of [6, 12]) m.cyl(x, 27, 27, 35, 0.84, dark);
  const x = digs === 3 ? 48 : 55;
  m.beam([43, 38, 1], [x, 25, 30], 1.42, board);
  m.beam([x - 7, 27, 27], [x, 25, 30], 1.39, iron);
  m.beam([x, 25, 30], [x + 9, 24, 26], 1.12, iron);
  m.beam([x + 9, 24, 26], [x + 11, 24, 23], 0.8, grey);
  return m;
}

export const LOWER = {
  seam: () => seam(0), chipped: () => seam(1), cleft: () => seam(2), dugout: () => seam(3),
  wages: () => wages(false), paid: () => wages(true),
  plugs: () => stoppers(false), empty: () => stoppers(true),
  tablet: () => rubbing(false), rubbing: () => rubbing(true),
  halter: () => cell('rope', false), loose: () => cell('rope', true),
  shielded: () => cell('guard', false), unlocked: () => cell('guard', true),
  thirst: () => cell('dry', false), freed: () => cell('dry', true),
};
