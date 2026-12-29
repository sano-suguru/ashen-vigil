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

// 皮を削る丸太は一端を地面に置き、手前の毛にだけ両手で握る刃をかけてある。
function fleshingBeam(): VoxelModel {
  const m = new VoxelModel(43, 28, 21);
  for (const y of [5, 14]) m.beam([29, y, 9], [33, y === 5 ? 2 : 18, 0], 1.65, wood);
  m.box(32, 2, 1, 34, 19, 2, board);
  m.beam([3, 10, 3], [34, 10, 11], 4.1, dark);
  m.beam([33, 10, 11], [35, 10, 11], 3.9, board);
  const bark = col([0xb17949, 0xa3653e, 0x975432], 0.07);
  // 皮端の二又と、手を離すと垂れる脇。両側から削って毛が残った箇所を中央に残す。
  for (let x = 5; x <= 31; x++) {
    const reach = 7 + Math.round(Math.sin(x * 0.35) * 1.4) + (x < 10 || x > 26 ? 2 : 0);
    for (let i = -reach; i <= reach; i++) {
      const v = Math.abs(i);
      if (v < 4 && (x < 8 || x > 28)) continue;
      const y = 10 + Math.sign(i) * Math.min(6, v), z = Math.max(0, Math.round(8 + (x - 3) / 4 - 0.115 * v * v));
      const fur = 15 + Math.sin(i * 2.3) + 0.85 * i + hh(x, i, 0) * 2;
      const c = x < fur ? (hh(x, v, z) < 0.4 ? 0x30221c : 0x47342a) : v >= reach - 1 || x > 27 ? bark : 0xc2854b;
      m.box(x, y, Math.max(0, z - 1), x, y, z, c);
    }
  }
  line(m, [[18, 3, 11], [20, 8, 12], [20, 12, 12], [18, 17, 11]], 0.73, iron);
  for (const y of [3, 17]) m.box(16, y, 11, 19, y + 1, 12, wood);
  // 刃を洗う桶と湿った削り屑。
  vessel(m, 36, 21, 0, 5, 8, board, 0x48271d);
  for (let i = 0; i < 30; i++) {
    const x = 10 + Math.round(hh(i, 0, 3) * 17), y = 17 + Math.round(hh(i, 1, 2) * 7);
    m.box(x, y, 0, x + 2, y, i % 2, i % 3 ? bark : dark);
  }
  return m;
}

// 待ち列と引き換えの窓の間。表向きの見本だけが黒い。白札一枚分を空けておく。
function docket(): VoxelModel {
  const m = new VoxelModel(37, 18, 25);
  for (const x of [2, 32]) {
    m.box(x - 1, 1, 0, x + 3, 16, 1, dark);
    m.box(x, 6, 1, x + 2, 9, 21, wood);
    m.box(x - 1, 5, 19, x + 3, 10, 20, board);
    m.cyl(x + 1, 7, 22, 24, 1.8, brass);
  }
  m.box(4, 6, 17, 32, 8, 18, board);
  m.box(3, 6, 3, 32, 9, 4, dark);
  for (const x of [6, 11, 16, 22, 27]) {
    m.box(x + 1, 5, 15, x + 1, 10, 18, iron);
    if (x === 22) continue;
    const z = x === 6 ? 10 : x === 16 ? 7 : 8;
    m.box(x, 10, z, x + 3, 10, 15, 0x211c1c);
    m.box(x, 9, z + 1, x + 3, 9, 14, dark);
    m.put(x + 1, 11, 14, brass(1, x, 2));
    m.box(x + 1, 11, z + 2, x + 2, 11, z + 2, red);
    m.box(x, 5, z, x + 3, 5, 15, ink);
  }
  rope(m, [4, 11, 6], [33, 11, 6], 3, red);
  m.box(19, 12, 0, 24, 16, 0, paper);
  m.box(19, 14, 1, 22, 14, 1, red);
  return m;
}

// 深層の碑。彫られた死者の上半身がくり抜かれ、奥を通る者の影がはまる。
// 下の縁だけ黒ずんでいる。拓本を取ると、ここから一拍遅れて動きをなぞられる。
function hollowStone(): VoxelModel {
  const m = new VoxelModel(33, 19, 46), slab = col(SLATE, 0.05);
  m.box(0, 0, 0, 32, 18, 2, slab); m.box(1, 1, 3, 31, 17, 4, grey);
  m.box(3, 3, 5, 29, 15, 7, slab);
  for (let z = 8; z <= 44; z++) {
    const w = z < 34 ? 12 : Math.round(Math.sqrt(144 - (z - 33) ** 2));
    const collar = z === 9 || z === 34;
    // 肩・首・後頭部を抜く。石に残った道具の跡も裏から見える。
    const gap = z < 17 ? -1 : z < 26 ? 6 : z < 29 ? 6 - (z - 25) : z < 32 ? 2 :
      z <= 38 ? Math.round(Math.sqrt(16 - (z - 35) ** 2)) : -1;
    for (let x = -w; x <= w; x++) {
      const r = Math.abs(x);
      if (r <= gap) continue;
      const outer = r === w || z === 44 || collar, edge = r === gap + 1;
      // 顔の周りは石を両面から彫り込む。斜め上からも後頭部と肩の間に括れが残る。
      const thick = z >= 26 && r < 9 ? 1 : outer ? 5 : 4;
      m.box(x + 16, 9 - thick, z, x + 16, 9 + thick, z, edge && z > 16 ? 0x28252b : outer ? grey : slab);
      if (z >= 11 && z < 16 && r < 10 && (z & 1) && hh(x, 4, z) < 0.72)
        for (const y of [4, 14]) m.put(16 + x, y, z, ink);
    }
    if (z >= 14 && z < 33) for (const x of [6, 26]) for (const y of [4, 14]) m.put(x, y, z, grey(x, y, z));
  }
  for (const y of [4, 14]) {
    m.box(8, y, 16, 24, y, 16, iron);
    for (const x of [7, 25]) m.box(x, y, 16, x + 1, y, 17, brass);
    m.box(14, y < 9 ? 7 : 11, 41, 18, y < 9 ? 7 : 11, 41, brass);
  }
  return m;
}

// 削り滓に埋もれた石板と、刃を布に包んだままの鑿。
function stoneDust(): VoxelModel {
  const m = new VoxelModel(35, 25, 10), slate = col(SLATE);
  m.box(5, 3, 0, 29, 19, 4, slate); m.box(4, 3, 5, 30, 5, 6, grey);
  for (let x = 5; x < 30; x++) for (let y = 6; y < 19; y++) {
    const d = x - 13;
    const b = (d * d + (y - 9) ** 2) < 6 || (y > 12 && Math.abs(d) < 4 + (y - 13) * 0.48);
    m.put(x, y, 5, b ? 0x201e26 : slate(x, y, 4));
  }
  m.box(19, 8, 6, 27, 15, 6, paper); m.box(20, 7, 7, 22, 15, 7, bone);
  for (let y = 8; y < 16; y += 3) m.box(22, y, 7, 29, y, 7, iron);
  m.box(25, 6, 8, 25, 15, 8, red);
  for (let i = 0; i < 64; i++) {
    const x = Math.floor(hh(i, 6, 18) * 31);
    const y = Math.floor(hh(i, 8, 15) * 5) + 19;
    m.box(x, y, 0, x + (i % 3), y, i % 2, i % 2 ? slate : grey);
  }
  return m;
}

export const CITY_OBJECTS = {
  fleshingBeam, docket, hollowStone, stoneDust,
  blanks: () => pattern(false), cavity: () => pattern(true), counter: countingBoard,
  hides, scroll, physic, drained: () => physic(true), crown, die, slate, boiler, cradle, defaced,
  codex: () => codex(false), sealed: () => codex(true),
};
