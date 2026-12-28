// 地下に残った物。脇の飾りと、動かせば道中の危険が変わる物を形から見分ける。
import { VoxelModel, BOG, BRONZE, RED, IRON, GREY, SLATE, DARK, col, grain, rope } from './parts';

const iron = col(IRON), wet = grain(BOG, 'x'), rust = col([0x6e4534, 0x573733, 0x855338]);
const bronze = col(BRONZE), grey = grain(GREY, 'z'), slate = col(SLATE);

function grate(state: 'locked' | 'open' | 'caught'): VoxelModel {
  const m = new VoxelModel(54, 49, 29);
  const old = col([0x52665c, 0x415a53, 0x3f564d]), down = state !== 'locked';
  for (const x of [6, 40]) {
    m.box(x, 9, 0, x + 6, 40, 3, slate);
    m.box(x + 1, 11, 4, x + 5, 37, 4, old);
  }
  m.box(9, 11, 0, 43, 38, 0, 0x101518);
  for (let x = 12; x <= 40; x += 4) m.box(x, 10, 1, x + 1, 39, 2, iron);
  for (const y of [9, 25, 37]) m.box(8, y, 2, 43, y + 2, 4, iron);
  for (const x of [8, 42]) {
    m.box(x - 1, 6, 2, x + 2, 12, 17, grey);
    m.box(x - 2, 5, 14, x + 3, 13, 16, rust);
    m.beam([x, 21, 4], [x, 12, 13], 1.4, wet);
  }
  m.box(5, 7, 17, 46, 11, 20, wet);
  for (let x = 19; x < 33; x++) m.cyl(x, 9, 15, 22, 1.95, (x === 19 || x === 32) ? bronze : iron);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) {
    const a = j * Math.PI / 8, ring = Math.cos(a) * 1.32;
    const x = i % 2 ? 26 + ring : 26, y = 9 + (i % 2 ? 0 : ring);
    const k = 4 * i + 2.36 * Math.sin(a);
    if (down && k > 7) m.put(26 + (k - 8) * 0.66 + (i % 2 ? ring : 0), y + k * 0.89, 5, j < 5 ? 0xab8e68 : 0x493631);
    else m.put(x, y + (down ? k + 3 : k * 0.92), 23 - k * 0.52, j < 6 ? 0xb29877 : 0x3a3432);
  }
  m.beam([40, 9, 19], [48, 12, down ? 9 : 26], 1.46, bronze);
  m.box(47, 12, down ? 8 : 24, 49, 21, down ? 10 : 26, col(RED));
  if (state === 'caught') {
    // 棺の足側が格子へ落ち、頭側だけが石に乗り上げている。
    for (let i = 0; i < 32; i++) {
      const y = 15 + i, x = 14 + i * 0.41, z = 5 + i * 0.12;
      const w = i < 23 ? 4 + i * 0.15 : 7.45 - (i - 23) * 0.47;
      const rim = i === 5 || i === 19 || i === 26;
      m.box(x - w, y, z, x + w, y, z + 6, rim ? rust : wet);
      m.box(x - w + 1, y, z + 7, x + w - 1, y, z + 7, rim ? iron : grain(DARK, 'y'));
      if (i > 6 && i < 28) {
        const d = i === 21 || i === 22 ? 4 : 0.66;
        m.box(x - d, y, z + 8, x + d, y, z + 8, bronze);
      }
    }
    rope(m, [14, 41, 4], [15, 36, 12], 1.6);
  }
  return m;
}

export const CELLAR_OBJECTS = {
  grate: () => grate('locked'), unchained: () => grate('open'), caught: () => grate('caught'),
};
