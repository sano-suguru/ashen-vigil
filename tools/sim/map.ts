// 世界全体の地面を、マス一つを 1 ドットにした PNG に書き出す（並べる試し。設計書 §15）。
// 川・湖・浅瀬・橋・道と土地を色分けし、高さで明暗をつけ、集落と場所に印を打つ。シードごとに 1 枚。
// 使い方：npm run sim:map -- [シード...]（省略時は 1〜6）。書き出す所は tools/sim/out/map/。
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Game } from '../../src/game/game';
import { G_GRASS, G_ROAD, G_FOREST, G_WATER, G_GRAVE, G_RUIN, G_VILLAGE, G_FORD, G_BRIDGE, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, G_OLDROAD } from '../../src/world/world';
import { GRID_W, GRID_H, CELL } from '../../src/game/constants';

const COLOR: Record<number, [number, number, number]> = {
  [G_GRASS]: [104, 112, 70], [G_ROAD]: [170, 150, 110], [G_OLDROAD]: [128, 124, 84], [G_FOREST]: [52, 78, 46], [G_WATER]: [48, 92, 140], [G_GRAVE]: [90, 84, 90],
  [G_RUIN]: [110, 96, 84], [G_VILLAGE]: [150, 130, 96], [G_FORD]: [110, 160, 190], [G_BRIDGE]: [200, 120, 60], [G_SWAMP]: [66, 84, 74],
  [G_WASTE]: [64, 58, 54], [G_ROCK]: [128, 124, 114], [G_BATTLE]: [112, 86, 64], [G_FIELD]: [140, 130, 70],
};

function crcTable(): Uint32Array {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
}
const CRC = crcTable();
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  let c = 0xffffffff; for (const b of td) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  const crc = Buffer.alloc(4); crc.writeUInt32BE((c ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, td, crc]);
}
function png(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const seeds = process.argv.slice(2).map(Number);
if (!seeds.length) seeds.push(1, 2, 3, 4, 5, 6);
mkdirSync('tools/sim/out/map', { recursive: true });
for (const seed of seeds) {
  const t0 = Date.now();
  const g = new Game(seed);
  const w = g.world;
  const ms = Date.now() - t0;
  const rgb = new Uint8Array(GRID_W * GRID_H * 3);
  let water = 0;
  for (let gy = 0; gy < GRID_H; gy++)
    for (let gx = 0; gx < GRID_W; gx++) {
      const k = gx + gy * GRID_W, gr = w.ground[k];
      if (gr === G_WATER || gr === G_FORD || gr === G_BRIDGE) water++;
      const c = COLOR[gr] ?? [255, 0, 255];
      const x = gx * CELL + 4, y = gy * CELL + 4;
      const h = w.terrain.hAt(x, y), nw = w.terrain.hAt(x - 24, y - 24);
      const wet = gr === G_WATER || gr === G_FORD;
      const k2 = wet ? 1 : 0.7 + h * 0.6 + (h - nw) * 6;
      for (let i = 0; i < 3; i++) rgb[k * 3 + i] = Math.max(0, Math.min(255, c[i] * k2));
    }
  const dot = (x: number, y: number, r: number, c: [number, number, number]) => {
    const cx = Math.round(x / CELL), cy = Math.round(y / CELL);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const px = cx + dx, py = cy + dy;
      if (px < 0 || py < 0 || px >= GRID_W || py >= GRID_H || dx * dx + dy * dy > r * r) continue;
      const k = (px + py * GRID_W) * 3; rgb[k] = c[0]; rgb[k + 1] = c[1]; rgb[k + 2] = c[2];
    }
  };
  for (const s of w.sites) dot(s.x, s.y, 3, s.kind === 'special' ? [230, 200, 60] : s.kind === 'ruin' ? [160, 60, 50] : [150, 150, 170]);
  for (const s of g.settlements) dot(s.x, s.y, 5, s.id === g.homeSid ? [255, 255, 255] : [240, 170, 80]);
  const file = `tools/sim/out/map/${seed}.png`;
  writeFileSync(file, png(GRID_W, GRID_H, rgb));
  console.log(`シード ${seed}：${file}  作る ${ms}ms  水 ${(water / (GRID_W * GRID_H) * 100).toFixed(2)}%  川 ${w.rivers.length}本`);
}
