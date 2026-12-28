// 地下に残った物。脇の飾りと、動かせば道中の危険が変わる物を形から見分ける。
import { VoxelModel, BOG, BRONZE, BONE, RED, IRON, GREY, SLATE, DARK, col, grain, floor, rope } from './parts';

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

const chalk = col([0xc6c0af, 0xb2b6ae, 0xd1cbbc]), tan = grain([0xad956e, 0x947d5b, 0xa08458], 'z');
const fat = col(BONE), stain = col([0x462022, 0x411616, 0x381d1b]);
const flesh = col([0x9c3029, 0x92322a, 0x892220, 0x7a2524]);

// 油樽の注ぎ口。栓の赤い頭は床に落ち、真鍮の受け皿は油で黒くなる。
function oiltap(open: boolean): VoxelModel {
  const m = new VoxelModel(28, 37, 24), oak = grain([0x61442c, 0x735236, 0x674b37], 'y');
  for (const x of [6, 17]) {
    m.box(x, 0, 0, x + 4, 10, 15, oak);
    m.beam([x + 2, 5, 13], [x + 2, 16, 1], 1.65, oak);
  }
  m.box(4, 5, 13, 23, 10, 17, oak);
  m.beam([14, 0, 17], [14, 16, 17], 3.1, bronze);
  for (const y of [7, 14]) m.beam([14, y, 17], [14, y + 1, 17], 3.9, rust);
  m.cyl(14, 17, 12, 18, 2.93, bronze);
  m.cyl(14, 17, 12, 12, 1.46, 0x171615);
  m.cyl(14, 22, 0, 3, 7.5, bronze);
  m.cyl(14, 22, 4, 5, 8.6, col([0xb99761, 0x93743d, 0xb28949]));
  m.cyl(14, 22, 5, 5, 7.3, open ? 0x201a18 : col([0x504127, 0x645434]));
  if (!open) {
    m.cyl(14, 17, 10, 12, 2.7, tan);
    m.box(10, 16, 8, 18, 19, 10, flesh);
    m.box(11, 19, 9, 17, 19, 10, 0xba4332);
    m.cyl(14, 11, 20, 22, 1.4, bronze);
    m.box(8, 9, 21, 20, 12, 23, col(RED));
    m.box(9, 12, 23, 19, 12, 23, 0xb65238);
  } else {
    floor(m, 12, 29, 10, 7, col([0x211914, 0x211d1b, 0x201812]), 273);
    m.beam([10, 30, 2], [15, 33, 2], 1.8, flesh);
    m.beam([13, 32, 2], [16, 27, 3], 1.7, tan);
    m.cyl(14, 11, 20, 22, 1.4, bronze);
    m.box(13, 6, 21, 15, 17, 22, col(RED));
    for (let i = 0; i < 4; i++) m.put(16 + i, 22 - i, 6, 0x795d31);
  }
  return m;
}

// 肋と腿が一切れずつ。投げた後に残るのは、包んでいた皮と齧られた骨。
function bait(left: boolean): VoxelModel {
  const m = new VoxelModel(36, 29, 16);
  floor(m, 17, 15, 17, 13, stain, 517, 0.86);
  m.ell(17, 13, 1, 13, 9, 1.6, col([0x6e483a, 0x694735, 0x78523c]));
  m.ell(17, 14, 2, 10, 6, 1.2, stain);
  for (const [x, y] of [[4, 15], [21, 24], [2, 17]]) {
    m.beam([x, y, 1], [x + 7, y - 6, 2], 0.84, fat);
    m.ell(x, y, 1, 1.5, 1.6, 1, fat);
  }
  if (left) {
    m.ell(13, 10, 6, 7.6, 5, 4.6, flesh);
    for (let i = 0; i < 4; i++) {
      const x = 8 + 3 * i;
      m.beam([x, 14, 7], [x + 1, 10, 10], 0.83, fat);
      m.beam([x + 1, 10, 10], [x + 1, 7, 14 - (i % 2)], 0.91, fat);
    }
    m.beam([22, 15, 4], [31, 7, 10], 1.47, fat);
    m.ell(31, 7, 10, 2.4, 2.1, 2.4, fat);
    m.ell(21, 15, 7, 6.8, 5.1, 4.52, flesh);
    for (let i = 0; i < 8; i++) m.ell(17 + i, 18, 9 + Math.sin(i * 0.54) * 1.5, 0.86, 0.64, 0.57, fat);
  }
  return m;
}

// 塩を詰めた袋と、その下に残る結晶。背負った時は口が斜めに開いたまま中身だけが減る。
function grainBag(m: VoxelModel, x: number, y: number, z: number, fill: number) {
  const height = 8 + 8 * fill, w = 4.7 + fill * 3.2;
  for (let i = 0; i < height; i++) {
    const t = i / height;
    const r = w * (1 + Math.sin(Math.PI * t) * 0.19 - 0.18 * t);
    m.ell(x + t, y - t * 2, z + i, r, r * 0.76, 0.74, t > 0.63 && t < 0.76 ? col(RED) : tan);
  }
  m.ell(x + 1, y - 2, z + height, w * 0.82, w * 0.66, 1.74, tan);
  m.ell(x + 1, y - 2, z + height + 1, w * 0.67, w * 0.5, 1.16, chalk);
  rope(m, [x - w + 1, y - 3, z + height], [x + w, y - 3, z + height], -3);
  rope(m, [x + w, y - 3, z + height], [x + w + 1, y + 5, z + 3], 1);
  for (let i = 2; i < height; i += 3) m.put(x, y + w * 0.78, z + i, 0xd7bd8c);
}
function saltbag(picked: boolean) {
  const m = new VoxelModel(36, 32, 25);
  const board = grain([0x624738, 0x78533e, 0x674e3d], 'x');
  for (const y of [2, 9, 16]) m.box(3, y, 0, 30, y + 5, 2, board);
  m.box(7, 1, 3, 8, 23, 3, iron); m.box(24, 1, 3, 25, 23, 3, iron);
  floor(m, 15, 24, 15, 7, chalk, 120, 0.42);
  m.ell(14, 19, 3, 8, 3, 1.26, chalk);
  if (!picked) grainBag(m, 16, 12, 4, 1);
  return m;
}

function load(fill: number) {
  const m = new VoxelModel(24, 22, 21);
  grainBag(m, 11, 11, 0, fill);
  return m;
}

// 縄で札を留めた骨壺。名を消すと書きかすが残り、先に戦えば蓋ごと割れる。
function ashJar(state: 'turned' | 'name' | 'scraped' | 'broken'): VoxelModel {
  const m = new VoxelModel(38, 35, 36);
  const glaze = col([0x486764, 0x4d7272, 0x425457]), lip = col([0x91764b, 0xa88756]);
  for (const x of [7, 25]) m.box(x, 4, 0, x + 5, 22, 5, slate);
  m.box(4, 3, 6, 33, 25, 8, grey);
  m.box(5, 4, 9, 32, 24, 9, iron);
  m.cyl(19, 13, 10, 11, 7, lip);
  const broken = state === 'broken';
  for (let z = 12; z <= 26; z++) {
    const r = 6.2 + 3.8 * Math.sin(Math.PI * (z - 12) / 15);
    if (!broken || z < 20) m.cyl(19, 13, z, z, r, z === 15 || z === 25 ? bronze : glaze);
  }
  if (broken) {
    m.cyl(19, 13, 20, 20, 8.4, iron);
    m.ell(19, 13, 20, 6, 7.5, 1.2, grey);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.68 + 3.1, x = 19 + Math.cos(a) * 8, y = 13 + Math.sin(a) * 8;
      m.beam([x, y, 18], [x, y, 22 + (i * 7) % 6], 1.4, glaze);
    }
    floor(m, 21, 27, 15, 8, grey, 633, 0.64);
    m.ell(26, 26, 2, 6, 5, 2, lip); m.ell(26, 26, 4, 2, 2, 2, glaze);
    m.beam([7, 24, 1], [15, 29, 2], 1.7, glaze);
    m.beam([10, 19, 18], [18, 23, 16], 1.24, 0x252225);
    return m;
  }
  m.cyl(19, 13, 27, 28, 7.6, lip);
  m.ell(19, 13, 29, 8, 8, 2, glaze);
  m.cyl(19, 13, 30, 31, 4.26, lip);
  m.ell(19, 13, 32, 2.2, 2.2, 2.6, glaze);
  rope(m, [12, 13, 28], [19, 24, 24], 0.4);
  rope(m, [26, 14, 28], [19, 24, 24], 0.4);
  if (state !== 'scraped') {
    m.box(16, 23, 14, 22, 24, 25, state === 'turned' ? tan : chalk);
    m.box(17, 25, 23, 20, 25, 25, flesh);
    if (state === 'name') for (const [x, z] of [[18, 21], [19, 20], [19, 19], [20, 19], [18, 17], [19, 16]]) m.put(x, 25, z, 0x2a2022);
  } else {
    m.beam([13, 27, 1], [18, 31, 1], 1.83, chalk);
    m.box(23, 25, 1, 26, 30, 1, tan); m.put(21, 29, 1, 0x733a32);
  }
  return m;
}

export const CELLAR_OBJECTS = {
  oiltap: () => oiltap(false), emptyvat: () => oiltap(true), bait: () => bait(true), hide: () => bait(false),
  saltbag: () => saltbag(false), spill: () => saltbag(true), laden: () => load(1), leaking: () => load(0.48), dregs: () => load(0.08),
  urn: () => ashJar('turned'), namedurn: () => ashJar('name'), scraped: () => ashJar('scraped'), shards: () => ashJar('broken'),
  grate: () => grate('locked'), unchained: () => grate('open'), caught: () => grate('caught'),
};
