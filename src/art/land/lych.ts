// 墓地の門。通り道を跨ぐ屋根は桁から上を別に描く。
// 屋根を門柱と一体で彫ると、上から見て形のある所がすべて壁になる。
import { grain, BOG, SLIME, STRAW, REED } from './parts';
import { board, blue, brass, dark, flax, grey, hh, ink, iron, line, loop, paper, red, VoxelModel, wood, col } from './daily';

const plinth = col([0x827967, 0x797256, 0x6c6557, 0x676050], 0.05);
const oak = grain([0x513622, 0x43311c, 0x4d3726, 0x3a281b], 'z');
const tar = grain(BOG, 'z'), mortar = 0x40372d;
const wrought = col([0x35302b, 0x3b3531, 0x262321]);
const latch = 0xb6945a;

/** 聖堂。石台に開いたままの棺。枕と藁の間には背中と肩の跡が残る。 */
function openCoffin() {
  const m = new VoxelModel(40, 28, 23);
  for (const c of [3, 36]) {
    const sign = c === 3 ? -1 : 1;
    m.box(c - 2, 3, 0, c + 2, 24, 2, grey);
    for (const y of [3, 9, 15, 21]) m.box(c - 2, y, 2, c + 2, Math.min(y + 4, 25), 4, plinth);
    for (const y of [4, 23]) {
      m.box(c - 2, y - 2, 3, c + 2, y + 2, 6, plinth);
      m.box(c - 1, y - 1, 6, c + 1, y + 1, 20, oak);
      for (const h of [7, 17]) {
        m.box(c - 2, y - 2, h, c + 2, y + 2, h + 1, wrought);
        for (const s of [1, -1]) m.put(c, y + 2 * s, h + 1, latch);
      }
      const d = y < 10 ? 1 : -1;
      line(m, [[c, y, 13], [c, y + d * 6, 20]], 1.12, wood);
      m.box(c - 2, y - 2, 20, c + 2, y + 2, 21, dark);
      m.box(c - 1, y - 1, 22, c + 1, y + 1, 22, brass);
    }
    for (const y of [7, 12, 16, 20]) m.box(c, y, 4, c, y, 9, wood);
    m.box(c - 1, 6, 9, c + 1, 21, 10, dark);
    // 門柱の間には弔いの蝋を立てる受け皿が二つ。
    for (const y of [9, 18]) {
      m.cyl(c, y, 10, 11, 1.86, brass);
      m.cyl(c, y, 11, 11, 0.8, ink);
    }
    // 舟形の留め金と扉の落ちた蝶番。
    m.box(c + sign * 2, 3, 9, c + sign * 2, 5, 12, wrought);
    m.put(c + sign * 2, 4, 12, latch);
    for (const y of [5, 22]) m.put(c - sign * 2, y, 6, 0x524936);
  }
  m.box(16, 3, 0, 23, 24, 3, plinth);
  for (const y of [4, 12, 20]) m.box(15, y, 1, 24, y + 2, 3, grey);
  for (let y = 3; y < 25; y++) {
    const x = y < 5 || y >= 17 ? 17 : 16;
    m.box(x, y, 4, 39 - x, y, 7, board);
    if (y > 3 && y < 24) {
      m.box(x + 1, y, 5, 38 - x, y, 7, 0);
      m.box(x + 1, y, 4, 38 - x, y, 5, col(STRAW));
    }
    if ([7, 15, 21].includes(y)) {
      m.box(x, y, 4, x, y, 7, wrought);
      m.box(39 - x, y, 4, 39 - x, y, 7, wrought);
      for (const i of [x, 39 - x]) m.put(i, y, 7, latch);
    }
  }
  m.ell(19.5, 5.6, 5.3, 2.24, 1.74, 1.4, paper);
  m.ell(19.5, 11, 5.5, 2.19, 4.25, 0.93, ink);
  m.box(19, 14, 5, 20, 21, 5, mortar);
  m.box(18, 4, 7, 21, 6, 7, 0);
  // 蓋は脇の壁に立て掛けてある。内側から抜けた釘が残っている。
  for (let y = 5; y <= 23; y++) {
    const height = y < 8 || y > 19 ? 7 : 8;
    line(m, [[6, y, 1], [5, y, height]], 0.61, y === 13 || y === 19 ? iron : oak);
    if (y % 4 === 0) m.put(6, y, height - 1, latch);
  }
  return m;
}

// 沼の礼拝堂。葦を束ね直した控えと、五つの灯を移した石の受け皿。
function vigil() {
  const m = new VoxelModel(40, 28, 22), reeds = col(REED);
  for (const x of [3, 36]) {
    for (const y of [4, 13, 23]) {
      const ly = (y === 13 ? 17 : 20);
      m.cyl(x, y, 0, ly, 1.6, tar);
      for (const z of [4, 14]) m.cyl(x, y, z, z + 1, 2, flax);
      for (const s of [-1, 1]) line(m, [[x + s * 2, y, 1], [x + s, y + 2, ly - 3]], 0.6, reeds);
    }
    for (const z of [6, 10, 19]) line(m, [[x, 3, z], [x, 24, z]], 0.9, tar);
    for (let k = 0; k < 11; k++) {
      const y = 5 + k * 1.7;
      line(m, [[x + 2.4, y, 1], [x + 2, y - 2, 9 + 5 * hh(x, k, 0, 6)]], 0.63, reeds);
    }
  }
  for (const y of [6, 19]) m.box(16, y, 0, 23, y + 2, 5, grey);
  m.box(16, 3, 5, 23, 24, 6, plinth);
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 21 : 18, y = 4 + 5 * i;
    m.cyl(x, y, 7, 7, 1.2, grey);
    m.cyl(x, y, 8, 8, 1.88, brass);
    m.put(x, y, 8, ink);
  }
  return m;
}

export function lychgate(v: number): VoxelModel {
  return v === 1 ? openCoffin() : vigil();
}

/** 棟は通り道の向き。南北の破風に切った十字と棺の輪。沼側は葦で葺いてある。 */
export function lychRoof(v: number): VoxelModel {
  const m = new VoxelModel(44, 32, 50), marsh = v === 0;
  const beam = marsh ? tar : oak;
  const moss = col(SLIME), slate = grain([0x513d37, 0x603d2c, 0x594233, 0x453634, 0x392c2a], 'x');
  const gilt = grain([0x97804e, 0x7d693a, 0x876539, 0xb4955f], 'z');
  for (const x of [5, 38]) m.box(x - 1, 2, 20, x + 1, 29, 22, beam);
  for (const y of [3, 7, 15, 24, 28]) {
    const eave = y === 3 || y === 28;
    m.box(4, y, 21, 39, y, 22, beam);
    for (const x of [4, 39]) {
      line(m, [[x, y, 21], [21.5, y, 38]], 1.2, eave && !marsh ? board : beam);
      if (eave) {
        const sign = x === 4 ? 1 : -1;
        line(m, [[x + 5 * sign, y, 21], [x + 13 * sign, y, 29], [x + 13 * sign, y, 32]], 0.9, beam);
        m.box(Math.min(x, x + sign * 4), y - 1, 21, Math.max(x, x + sign * 4), y + 1, 22, brass);
      }
    }
    if (!eave) continue;
    m.box(21, y, 21, 22, y, 38, dark);
    const a = y === 3 ? 2 : 29;
    if (marsh) {
      line(m, [[13, a, 26], [21, a, 24], [31, a, 26]], 0.71, flax);
      for (const x of [16, 23, 28]) {
        const h = 21 - x % 3;
        m.box(x, a, h, x, a, 26, flax);
        m.cyl(x, a, h - 1, h + 1, 1.09, x === 23 ? red : paper);
      }
    } else {
      loop(m, 22, a, 28, 5.15, gilt);
      m.box(21, a - 1, 22, 22, a + 1, 35, wrought);
      m.box(16, a - 1, 29, 27, a + 1, 30, wrought);
      for (const t of [-1, 1]) {
        m.box(21, a + t, 22, 22, a + t, 35, gilt);
        m.box(16, a + t, 29, 27, a + t, 30, gilt);
        m.put(22, a + t, 29, 0xc9aa68);
      }
    }
  }
  for (let x = 0; x < 44; x++) {
    const h = Math.min(x, 43 - x), z = 20 + h;
    for (let y = 1; y <= 30; y++) {
      if (marsh) {
        const split = (x > 33 && y >= 9 && y < 13) || (x < 9 && y >= 17 && y < 19);
        if (split || h < 3 && hh(0, y, x, 8) < 0.23) continue;
        const c = REED[Math.floor(hh(h >> 2, y, 0, 8) * REED.length)];
        m.box(x, y, z - 2, x, y, z + (y % 3 ? 0 : 1), h % 5 === 1 ? flax : c);
        if (h < 4 && hh(x, y, 0, 16) < 0.28) m.box(x, y, z - 3 - Math.floor(hh(x, y, 1, 7) * 7), x, y, z, moss);
      } else {
        const u = y + ((h >> 1) % 2) * 2;
        const c = hh(x, y, 0, 11) < (h < 4 ? 0.16 : 0.022) ? moss : slate;
        m.box(x, y, z - 2, x, y, z - 1, beam);
        m.put(x, y, z, u % 4 ? c(h >> 1, u >> 2, z >> 1) : dark(x, y, z));
        if (!(h % 2) && u % 4) m.put(x, y, z + 1, c(h >> 1, u >> 2, z >> 1));
      }
    }
  }
  m.box(21, 0, 40, 22, 31, 42, beam);
  if (marsh) {
    for (const y of [2, 8, 26]) {
      line(m, [[17, y, 36], [24, y, 44]], 1, tar);
      line(m, [[26, y, 36], [19, y, 44]], 1, tar);
      m.box(21, y - 1, 41, 22, y + 1, 42, flax);
    }
  } else {
    for (const y of [3, 27]) {
      m.box(21, y, 40, 22, y + 1, 48, wrought);
      m.box(19, y, 46, 24, y + 1, 46, wrought);
      m.box(21, y - 1, 44, 22, y + 2, 44, gilt);
      m.box(21, y, 48, 22, y + 1, 49, gilt);
    }
  }
  return m;
}

/** 主を土に還した蝋と、穢れを包んだ血染めの布。 */
export function votive(v: number): VoxelModel {
  const m = new VoxelModel(7, 7, 7);
  if (v) {
    m.cyl(3, 3, 0, 4, 1.34, paper);
    m.box(2, 3, 1, 2, 3, 3, 0xe4d3af);
    m.put(3, 3, 5, ink);
  } else {
    m.ell(3, 3, 1.88, 2.17, 2.17, 2.1, red);
    m.cyl(3, 3, 4, 4, 1.12, flax);
    line(m, [[1, 3, 6], [3, 3, 5], [5, 3, 6]], 0.86, red);
    m.box(3, 5, 1, 3, 5, 3, ink);
  }
  return m;
}


/** 棺の足元に一つ残った遺品。生前の姿に対応し、持ち替えても変わらない。 */
export function keepsake(v: number): VoxelModel {
  const m = new VoxelModel(10, 10, 8);
  if (v === 0) {
    // 焦げた旗の縁は手前だけ棺を越えて垂れる。
    for (let i = 0; i < 7; i++) {
      const n = 1 + Math.round(3 * hh(i, v, 4, 7));
      m.box(i + 2, n, 3, i + 2, 8, 3, i === 7 ? brass : red);
      m.box(i + 2, 9, n - 1, i + 2, 9, 3, i === 7 ? brass : red);
      m.put(i + 2, n, 3, ink);
    }
  } else if (v === 1) {
    // 御車の房飾り。
    line(m, [[3, 0, 0], [4, 1, 1], [6, 4, 2]], 0.7, flax);
    m.cyl(5, 4, 2, 3, 1.4, brass);
    for (let i = -2; i < 3; i++) {
      line(m, [[5, 5, 2], [5 + i, 7 + i % 2, 3]], 0.75, i ? blue : () => 0x5c7aa7);
    }
  } else if (v === 2) {
    m.box(3, 2, 0, 6, 6, 1, paper);
    m.box(3, 3, 2, 6, 3, 2, flax);
    m.box(4, 4, 2, 5, 5, 2, red);
    m.put(5, 5, 2, 0xc03a28);
  } else if (v === 3) {
    line(m, [[4, 0, 0], [5, 2, 1], [5, 5, 1]], 0.68, flax);
    m.cyl(5, 5, 1, 2, 1.7, brass);
    m.cyl(5, 5, 0, 0, 2.23, brass);
    m.put(5, 5, 3, latch);
    m.put(4, 6, 1, ink);
  } else if (v === 4) {
    m.box(1, 1, 3, 8, 7, 3, board);
    line(m, [[2, 2, 4], [7, 6, 4]], 0.72, paper);
    line(m, [[2, 6, 4], [7, 2, 4]], 0.72, paper);
    m.put(3, 5, 4, 0);
    m.put(4, 5, 4, 0);
  } else {
    // ほどけた革帯と真鍮の名札。
    line(m, [[3, 1, 0], [6, 3, 1], [5, 5, 1], [3, 4, 0], [3, 3, 2]], 0.84, () => 0x824329);
    m.box(4, 6, 2, 5, 7, 2, brass);
    m.put(3, 2, 2, latch); m.put(5, 7, 2, 0xd0a053);
  }
  return m;
}
