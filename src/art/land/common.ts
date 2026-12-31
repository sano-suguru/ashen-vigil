// どこにでもある物の、土地ごとの形。農地は戦の残り物と畑の木、沼は杭と編んだ枝、高地は空積みの石と焼けた坑木で作る。
// 番号の決まりは world/land/common.ts。元の型と同じ間隔で並ぶので、幅はそろえてある。
import { localOf, type LocalKind } from '../../world/land/common';
import { C, VoxelModel, hh, jit, pick, shade, vn, col, grain, line, rope, disc, wheel, drape, sheaf, mound, floor, water, skull, rock, dry, cover, WOOD, DARK, GREY, BARK, TURF, SOIL, BOG, SLIME, REED, PEAT, SLATE, ASHY, BURNT, RUST, BONE, IRON, ROPE, RED, BLUE, CREAM, STRAW, quiet } from './parts';

const wood = grain(WOOD, 'z'), grey = grain(GREY, 'z'), greyX = grain(GREY, 'x'), bog = grain(BOG, 'z'), bogX = grain(BOG, 'x'), soil = col(SOIL), slime = col(SLIME), reed = col(REED, 0.12), burnt = col([...BURNT, 0x3a3634]), ash = col(ASHY, 0.06);
const iron = (x: number, y: number, z: number): number => jit(vn(x, y, z, 3, 21) > 0.66 ? pick(RUST, x, y, z) : pick(IRON, x >> 1, y >> 1, z), x, y, z, 0.08);
const FORT = [0x7a7260, 0x6e6756, 0x857c69, 0x645d4e], BOGSTONE = [0x4c5048, 0x42463f, 0x575b51, 0x3a3e37];
const pile = (m: VoxelModel, x: number, y: number, h: number, r = 1, dx = 0, dy = 0): void => m.beam([x, y, 0], [x + dx, y + dy, h], r, (a, b, z) => (z < 3 + hh(a, b, 0, 4) * 3 ? slime(a, b, z) : bog(a, b, z)));

// ---- 火鉢：炎の根元の高さは constants.ts の BRAZIER_FIRE_Z ----
/** 農地：折れた槍三本を縛り、鉄の籠を据えた陣の篝。 */
function spearFire(lit = true): VoxelModel {
  // 足は太く暗くする。細い木の色のままだと地面に溶け、火籠だけが宙に浮いて見える。
  const m = new VoxelModel(17, 17, 23), c = 8;
  floor(m, c, c, 6, 6, col([...SOIL, ...BURNT]), 2, 0.6);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, x = c + Math.cos(a) * 6, y = c + Math.sin(a) * 6; m.beam([x, y, 0], [c - Math.cos(a) * 3.4, c - Math.sin(a) * 3.4, 19], 1.15, (px, py, z) => jit(z % 5 === 0 ? 0x5a4428 : 0x33271b, px, py, z, 0.14)); m.box(c - Math.cos(a) * 3.8, c - Math.sin(a) * 3.8, 20, c - Math.cos(a) * 3.8, c - Math.sin(a) * 3.8, 21, IRON[2]); }
  m.cyl(c, c, 9, 10, 1.7, (_x, _y, z) => ROPE[z & 1]);
  for (let z = 11; z <= 16; z++) for (let i = 0; i < 40; i++) { const a = i / 6.366, r = 2.6 + (z - 11) * 0.42; if (z === 11 || z === 13 || z === 16 || i % 5 === 0) m.put(c + Math.cos(a) * r, c + Math.sin(a) * r, z, iron(i, 0, z)); }
  m.cyl(c, c, 11, 14, 2.6, (x, y, z) => (z === 14 && lit ? (hh(x, y, z) < 0.5 ? C.emberHot : C.ember) : C.char[(x + y) % C.char.length])); m.beam([5, 9, 14], [10, 6, 16], 0.5, burnt); m.beam([7, 5, 14], [9, 11, 16], 0.5, burnt); return m;
}
/** 沼：編んだ枝に泥を塗った火床を、藻のついた杭で水から上げてある。 */
function clayFire(lit = true): VoxelModel {
  const m = new VoxelModel(17, 17, 14), c = 8;
  floor(m, c, c, 8, 7, water, 3, 0.85); for (const [x, y] of [[4, 4], [12, 5], [5, 12], [12, 12]] as const) pile(m, x, y, 6, 0.9, (8 - x) * 0.2, (8 - y) * 0.2);
  for (let z = 4; z <= 9; z++) { const r = 4 + (z - 4) * 0.5; m.cyl(c, c, z, z, r, (x, y) => { const d = Math.hypot(x - c, y - c), a = Math.round(Math.atan2(y - c, x - c) * 5); if (d < r - 1.3 && z > 5) return z === 6 ? (lit && hh(x, y, z) < 0.4 ? C.emberHot : C.char[0]) : 0; return hh(a >> 1, z >> 1, 0, 3) < 0.42 ? ((a + z) % 2 ? 0x5c5238 : 0x443c2a) : jit(pick([0x6e6250, 0x625746, 0x7a6d58], x >> 1, y >> 1, z), x, y, z, 0.08); }); }
  m.beam([5, 8, 7], [11, 9, 9], 0.6, burnt); m.beam([8, 5, 7], [7, 11, 9], 0.6, burnt); for (let i = 0; i < 5; i++) m.put(12, 7 + (i % 2), 4 - i, slime(i, 0, 0)); return m;
}
/** 高地：鉱滓と平石を輪に積んだ低い炉。風上の石だけを高くしてある。 */
function slagFire(): VoxelModel {
  const m = new VoxelModel(21, 21, 11), c = 10;
  floor(m, c, c, 10, 9, ash, 4, 0.55);
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) { const d = Math.hypot(x - c, y - c), a = Math.atan2(y - c, x - c), h = 3 + (a < -0.4 && a > -2.7 ? 5 : 0) + hh(Math.round(a * 3), 0, 0) * 1.6; if (d < 7.6 && d > 4.4) for (let z = 0; z <= h; z++) m.put(x, y, z, hh(Math.round(a * 3), z >> 1, 0, 5) < 0.18 ? jit(0x23252b, x, y, z, 0.2) : dry(SLATE, 3)(Math.round(a * 7) + 40, 0, z)); else if (d <= 4.4) { m.put(x, y, 0, C.char[0]); m.put(x, y, 1, hh(x, y, 1) < 0.35 ? C.emberHot : hh(x, y, 2) < 0.5 ? C.ember : C.char[1]); } }
  m.beam([6, 11, 2], [14, 9, 4], 0.9, burnt); m.beam([9, 6, 2], [11, 14, 4], 0.9, burnt); return m;
}

// ---- 柵（杭の並び） ----
/** 農地：先を尖らせた杭。間を編み垣と盾で塞いである。 */
function campPale(k: number): VoxelModel {
  const m = new VoxelModel(32, 9, 20);
  for (let i = 0; i < 9; i++) { const x = 1.5 + i * 3.6, h = 13 + hh(i, 1, k, 2) * 4, l = (hh(i, 2, k, 2) - 0.5) * 2; if (k === 1 && i === 5) { m.beam([x, 4, 0], [x, 4, 4], 1.2, wood); m.beam([x, 5, 0], [x + 6, 8, 1], 1, wood); continue; } m.beam([x, 4, 0], [x + l, 4, h], 1.3, grain(WOOD, 'z', i)); m.beam([x + l, 4, h], [x + l, 4, h + 2], 0.5, 0x9c8666); }
  m.beam([0, 5.4, 9], [31, 5.4, 9.6], 0.7, greyX); mound(m, 16, 5, 17, 4, 2, soil, k);
  const a = k ? 1 : 15; for (let x = a; x < a + 14; x++) for (let z = 1; z < 11; z++) if (hh(x, z, k, 5) > 0.05) m.put(x, 6 + ((x >> 1) + z) % 2, z, jit(((x >> 1) + z) % 2 ? 0x7a6644 : 0x57482f, x, 6, z, 0.08));
  const s = k ? 24 : 7; disc(m, [s, 7, 9], 4.6, [0.1, 1, 0.1], (u, v, d) => (d < 0.22 ? IRON[2] : d > 0.86 ? IRON[0] : pick(k ? (Math.abs(u) < 0.25 ? CREAM : BLUE) : (u * v > 0 ? RED : CREAM), Math.round(u * 5), Math.round(v * 5), 1)), 0.7); if (k) drape(m, 10, 6, 13, 6, 13, 8, () => RED[1], 3, 0.8); return m;
}
/** 沼：杭に枝と葦を編み込んだ塀。下は藻に覆われ、葦の穂が不揃いに出る。 */
function reedPale(k: number): VoxelModel {
  const m = new VoxelModel(32, 7, 19);
  for (let i = 0; i < 5; i++) pile(m, 2 + i * 7, 3, 13 + hh(i, 0, k) * 4, 1.2, (hh(i, 1, k) - 0.5) * 2.4, 0);
  const gone = (x: number, z: number): boolean => (k === 1 ? Math.hypot((x - 20) / 6, (z - 9) / 5) < 1 : x > 27 && z > 8);
  for (let x = 0; x < 32; x++) { const top = 11 + hh(x, 2, k, 3) * 5; for (let z = 0; z < top; z++) { if (gone(x, z)) continue; const band = z === 3 || z === 4 || z === 9 || z === 10; m.put(x, band ? 4 : 3 + (hh(x, 3, k) < 0.3 ? 1 : 0), z, band ? jit((x >> 1) % 2 ? 0x4c4632 : 0x35321f, x, z, k, 0.1) : z < 3 && hh(x, z, k) < 0.6 ? slime(x, 3, z) : z > top - 3 ? jit(0x6a5a44, x, z, k, 0.1) : jit(shade(REED[(x * 3 + k) % 4], 0.8 + 0.25 * hh(x, 5, k)), x, 0, z >> 2, 0.06)); if (band && (x >> 1) % 2) m.put(x, 2, z, 0x4c4632); } }
  floor(m, 16, 3, 17, 4, water, k + 4, 0.7); if (k === 0) { rope(m, [9, 5, 14], [23, 5, 14], 2); drape(m, 14, 5, 16, 5, 12, 7, () => 0xa8a898, 2, 0.7); } else { m.beam([15, 4, 5], [25, 6, 0], 0.8, bogX); skull(m, 9, 4, 15, true); } return m;
}
/** 高地：低い空積みの上に、焼け残りの坑木と錆びた鉄板を立てた塀。根もとに灰が溜まる。 */
function charPale(k: number): VoxelModel {
  const m = new VoxelModel(32, 9, 19);
  for (let x = 0; x < 32; x++) for (let y = 2; y <= 6; y++) { const h = 5 + hh(x >> 2, y >> 1, k) * 1.6; for (let z = 0; z < h; z++) m.put(x, y, z, dry(SLATE, k)(x, y >> 2, z)); }
  for (let i = 0; i < 6; i++) { const x = 2 + i * 5.6, h = 12 + hh(i, 1, k, 6) * 5; if (k === 0 && i === 4) { m.beam([x, 4, 4], [x + 1, 4, 8], 1.2, burnt); continue; } m.beam([x, 4, 4], [x + (hh(i, 2, k) - 0.5) * 2, 4, h], 1.2, burnt); }
  m.beam([1, 5.4, 10], [30, 5.4, 9 + k * 2], 0.7, burnt); const s = k ? 3 : 8; for (let x = s; x < s + 11; x++) for (let z = 6; z < 15 + (x % 7 === 0 ? 1 : 0); z++) { if (x + z > s + 23) continue; m.put(x, 6, z, (x - s) % 5 === 1 && (z === 7 || z === 13) ? 0x1c1a1a : iron(x >> 1, x >> 2, z >> 1)); }
  if (k) { rope(m, [17, 6, 13], [30, 6, 12], 4, iron); m.beam([22, 6, 6], [26, 8, 0], 0.7, burnt); } for (let x = 0; x < 32; x++) for (let y = 6; y < 9; y++) { const h = 3 * vn(x, y, 0, 6, k + 2) - (y - 6) * 0.8; for (let z = 0; z < h; z++) m.put(x, y, z, ash(x, y, z)); } return m;
}

// ---- 石垣 ----
/** 農地：砦の切石の壁。角のそろった段に矢が刺さり、崩れた所から芯の土が出る。 */
function fortWall(k: number): VoxelModel {
  const m = new VoxelModel(32, 9, 24);
  for (let x = 0; x < 32; x++) for (let y = 1; y <= 6; y++) { const u = k ? (x - 6) / 13 : 0, h = k ? 7 + 13 * Math.min(1, Math.abs(u - 0.6) ** 1.6 * 1.1) - hh(x >> 1, y >> 1, 1) * 2 : 19 + (x % 11 < 6 ? 3 : 0) - (hh(x >> 2, 0, 0) < 0.12 ? 3 : 0); for (let z = 0; z < h; z++) { const row = z >> 2, o = (x + (row & 1) * 4) % 8, joint = o === 0 || z % 4 === 0, core = k === 1 && y > 2 && y < 5 && z > h - 3; m.put(x, y, z, core ? soil(x, y, z) : jit(shade(pick(FORT, (x + (row & 1) * 4) >> 3, row, k), joint ? 0.68 : 1), x, y, z, 0.05)); } }
  for (let x = 0; x < 32; x++) for (let y = 0; y < 8; y++) for (let z = 23; z > 0; z--) if (m.get(x, y, z)) { if (vn(x, y, 0, 3, k) > 0.62) m.put(x, y, z, pick(TURF, x, y, z)); break; }
  if (!k) { m.box(17, 5, 8, 18, 7, 14, 0x14120f); m.box(16, 7, 7, 19, 7, 15, 0); for (const [x, z] of [[5, 12], [9, 9], [25, 14]] as const) { m.beam([x, 6, z], [x + 1, 8, z + 2], 0.5, 0x8a7a5a); m.put(x + 1, 8, z + 3, CREAM[2]); } } else for (let i = 0; i < 8; i++) rock(m, 8 + hh(i, 1, 0) * 14, 6.4 + hh(i, 2, 0) * 2, 1 + (i % 2), 1.8, 1.5, 1.6, FORT, i); return m;
}
/** 沼：沈んで傾いた石垣。根が割り込み、苔が厚くかぶさる。 */
function sunkWall(k: number): VoxelModel {
  const m = new VoxelModel(32, 9, 20);
  for (let x = 0; x < 32; x++) for (let y = 1; y <= 7; y++) { const h = (k ? 9 : 14) + Math.sin(x * 0.24 + k * 2) * 3 - Math.abs(y - 4) * 0.7; for (let z = 0; z < h; z++) { const yy = y + (z > 7 ? 1 : 0), g = vn(x, yy, z, 5, 7 + k); m.put(x, yy, z, z > h - 2.4 || z < 2 || g > 0.62 ? (hh(x, yy, z) < 0.25 ? 0x6a8048 : slime(x, yy, z)) : jit(shade(pick(BOGSTONE, (x + (z >> 2) * 3) >> 2, z >> 2, k), (x + (z >> 2) * 3) % 5 === 0 || z % 4 === 0 ? 0.55 : 1), x, yy, z, 0.06)); } }
  line(m, k ? [[4, 8, 0], [9, 8, 6], [12, 5, 11], [20, 5, 9], [27, 8, 0]] : [[26, 5, 19], [24, 8, 13], [27, 8, 7], [23, 8, 0]], 1, col([0x3a3226, 0x443b2d])); if (!k) line(m, [[24, 8, 13], [17, 8, 8], [14, 8, 0]], 0.8, col([0x3a3226, 0x443b2d])); for (let i = 0; i < 7; i++) { const x = 2 + i * 4.4; for (let j = 0; j < 3 + hh(i, 0, k) * 5; j++) m.put(x, 8, 12 - j - k * 3, slime(i, j, 0)); } floor(m, 16, 7, 17, 3, water, 3, 0.6); return m;
}
/** 高地：目地のない平石の壁。上に石を立てて並べ、風の筋に雪と灰が残る。 */
function slateWall(k: number): VoxelModel {
  const m = new VoxelModel(32, 9, 21);
  for (let x = 0; x < 32; x++) { const fall = k ? Math.max(0, 1 - Math.abs(x - 21) / 7) * 9 : 0, h = 14 - fall + hh(x >> 3, 0, k) * 1.4; for (let z = 0; z < h; z++) { const w = 3.4 - z * 0.08; for (let y = Math.ceil(4 - w); y <= 4 + w; y++) { const row = z >> 1, u = x + ((row * 5) % 7), c = pick(SLATE, Math.floor(u / 7), row, k); m.put(x, y, z, jit(shade(c, z & 1 ? (u % 7 === 0 ? 0.6 : 1.1) : 0.62), x, y, z, 0.05)); } } if (fall < 1) { const t = x >> 1, up = 3 + hh(t, 1, k) * 3; if (hh(t, 2, k) > 0.12) for (let z = Math.floor(h); z < h + up; z++) for (let y = 2; y <= 6; y++) if (Math.abs(y - 4) < 2.8 - (z - h) * 0.3) m.put(x, y, z, jit(shade(SLATE[(t + k) % 4], x & 1 ? 0.8 : 1.05), t, y, z, 0.05)); } }
  if (k) for (let i = 0; i < 10; i++) rock(m, 15 + hh(i, 1, 0) * 13, 6 + hh(i, 2, 0) * 2, 0.8 + (i % 3), 2.2, 1.5, 1, SLATE, i); for (let x = 0; x < 32; x++) for (let y = 7; y < 9; y++) if (vn(x, y, 0, 5, 3) > 0.45) { m.put(x, y, 0, ash(x, y, 0)); if (y === 7) m.put(x, y, 1, ash(x, y, 1)); } cover(m, ASHY, 0.24, k + 3); return m;
}

// ---- 畑や道の囲い（生け垣の代わり） ----
/** 農地：編み倒した茨の垣。赤い実が残り、ところどころ杭で支える。 */
function thornHedge(k: number): VoxelModel {
  const m = new VoxelModel(24, 8, 13), leaf = [0x3e4428, 0x4a4a2c, 0x353a24, 0x5a4a2c];
  for (let i = 0; i < 6; i++) m.beam([2 + i * 4, 4, 0], [5 + i * 4, 4, 9 + hh(i, 0, k) * 2], 0.7, grain(BARK, 'z')); for (let x = 0; x < 24; x++) { const h = 8 + Math.sin(x * 0.5 + k) * 1.4 - (k && x > 9 && x < 15 ? 5 : 0); for (let z = 1; z < h; z++) for (let y = 1; y < 7; y++) if (Math.abs(y - 4) < 3 - Math.abs(z - h * 0.55) * 0.3 && hh(x, y, z, k) < 0.62) m.put(x, y, z, hh(x, y, z, 9) < 0.05 ? 0x8a2a20 : jit(pick(leaf, x >> 1, y >> 1, z >> 1), x, y, z, 0.12)); }
  for (const x of [2, 12, 21]) m.beam([x, 4, 0], [x, 4, 11], 0.8, wood); if (k) for (let x = 8; x < 17; x++) for (let z = 1; z < 8; z++) m.put(x, 5 + ((x >> 1) + z) % 2, z, ((x >> 1) + z) % 2 ? 0x7a6644 : 0x57482f); return m;
}
/** 沼：葦の束を寝かせて杭で留めた、低い波除け。 */
function reedFence(k: number): VoxelModel {
  const m = new VoxelModel(24, 8, 11);
  for (const [y, z] of [[3, 1.6], [5, 1.6], [4, 4.4]] as const) { if (k && z > 3) { sheaf(m, [0, y, z], [13, y, z], 1.7, REED, REED, k); continue; } sheaf(m, [0, y, z], [23, y, z], 1.8, REED, REED, k + y); } for (let i = 0; i < 4; i++) { pile(m, 2 + i * 6.4, 2 + (i & 1) * 4, 8 + hh(i, 0, k) * 2, 0.9, 0, 1 - (i & 1) * 2); } for (let i = 0; i < 9; i++) { const x = 1 + hh(i, 1, k) * 21; m.beam([x, 6, 0], [x + 1, 6, 5 + hh(i, 2, k) * 5], 0.5, reed); } floor(m, 12, 5, 12, 3, water, k, 0.7); return m;
}
/** 高地：割れた石板を一枚ずつ地に立てた囲い。錆びた針金で綴じてある。 */
function slabFence(k: number): VoxelModel {
  const m = new VoxelModel(24, 7, 12);
  for (let i = 0; i < 6; i++) { if (k && i === 3) { m.box(12, 4, 0, 16, 6, 1, col(SLATE)); continue; } const x0 = i * 4, h = 6 + hh(i, 1, k) * 4, l = (hh(i, 2, k) - 0.5) * 0.24, c = SLATE[(i + k) % 4]; for (let z = 0; z < h; z++) for (let x = 0; x < 4; x++) { if (z > h - 2 && x === (i & 1 ? 0 : 3)) continue; const y = Math.round(3 + z * l); m.put(x0 + x, y, z, jit(shade(c, x === 0 ? 0.7 : z > h - 1.4 ? 1.2 : 1), x0 + x, y, z, 0.06)); m.put(x0 + x, y + 1, z, jit(shade(c, 0.85), x0 + x, y, z, 0.06)); } } for (let x = 0; x < 24; x++) m.put(x, 5, 5 - (x % 8 === 4 ? 1 : 0), RUST[x % 3]); for (let x = 0; x < 24; x++) if (vn(x, 0, 0, 4, k) > 0.4) m.put(x, 5, 0, ash(x, 0, 0)); return m;
}

// ---- 道を塞ぐ物 ----
/** 農地：荷車を横倒しにして、大盾と槍を並べた陣の口。 */
function fieldBlock(k: number): VoxelModel {
  const m = new VoxelModel(24, 15, 19);
  if (!k) { for (let x = 1; x < 23; x++) for (let z = 1; z < 13; z++) m.put(x, 6 - (z >> 3), z, z % 4 === 0 ? 0x2f2720 : greyX(x, 0, z)); wheel(m, [6, 9, 6], 5.4, [0, 1, 0.1]); wheel(m, [18, 3, 11], 5, [0.1, 1, 0.3], { gone: 1 }); m.beam([1, 7, 13], [23, 7, 12], 0.9, wood); }
  else { for (const x of [2, 13]) for (let z = 0; z < 15; z++) for (let i = 0; i < 8; i++) if (!(z > 13 && (i < 1 || i > 6))) m.put(x + i, 6 - Math.round(z * 0.15) + (Math.abs(i - 3.5) < 1.5 ? 1 : 0), z, i === 0 || i === 7 ? DARK[1] : pick(Math.abs(i - 3.5) < 1 || Math.abs(z - 9) < 1 ? CREAM : x > 5 ? RED : BLUE, i, z >> 2, x)); m.beam([0, 4, 7], [23, 4, 7], 1, wood); }
  for (let i = 0; i < 4; i++) m.beam([2 + i * 6, 3, 0], [4 + i * 6, 13, 13 + (i & 1) * 2], 0.6, (x, y, z) => (z > 12 ? IRON[2] : wood(x, y, z))); for (let i = 0; i < 4; i++) m.ell(3 + i * 5, 11, 1.6, 2.6, 1.9, 1.7, col([0x7a6c52, 0x6c5f48])); return m;
}
/** 沼：引き上げた舟を伏せ、杭と網で押さえた塞ぎ。 */
function marshBlock(k: number): VoxelModel {
  const m = new VoxelModel(24, 15, 18);
  if (!k) { for (let x = 0; x < 24; x++) { const u = (x - 12) / 13, w = 5.4 * Math.sqrt(Math.max(0, 1 - u * u)); for (let z = 0; z < 13; z++) { const s = 1 - ((z - 6) / 7) ** 2, y = 7 - w * Math.sqrt(Math.max(0, s)); if (s < 0.05) continue; m.put(x, y, z, jit(shade(pick([0x4a4032, 0x40372b, 0x54493a], x >> 3, z, 1), z % 3 === 0 ? 0.62 : 1), x, y, z, 0.07)); m.put(x, 7, z, z === 1 || z === 11 || x % 7 === 3 ? 0x5e5240 : 0x241f18); } } }
  else { for (const [y, z, r] of [[5, 3, 3], [9, 2.6, 2.6], [7, 8, 2.8]] as const) m.beam([0, y, z], [23, y + 0.6, z], r, (a, b, c) => (c > z + r * 0.4 && vn(a, b, c, 4, 2) > 0.45 ? slime(a, b, c) : grain(BARK, 'x')(a, b, c))); for (let i = 0; i < 6; i++) m.beam([2 + i * 4, 7, 9], [1 + i * 4.4, 11 + (i % 2) * 2, 13 + hh(i, 0, 0) * 4], 0.6, col([0x3a3226, 0x443b2d])); }
  for (const x of [2, 12, 21]) { pile(m, x, 10, 14 + (x % 3), 1, 0.6, -2); } for (let x = 0; x < 24; x++) for (let z = 1; z < 11; z++) if (((x + z) % 4 === 0 || (x - z + 40) % 4 === 0) && hh(x >> 2, z >> 2, k) > 0.25) m.put(x, 12 - (z >> 2), z, 0x6e6a4c); floor(m, 12, 9, 12, 6, water, 5, 0.7); return m;
}
/** 高地：坑木を斜めに組み、石塊と鎖で締めた塞ぎ。 */
function highBlock(k: number): VoxelModel {
  const m = new VoxelModel(26, 14, 20), along = grain([0x7a6a52, 0x6b5c47, 0x887860], 'x'), up = grain(k ? BURNT : DARK, 'z');
  // 太い坑木を横に積み、二本の杭と平石で押さえる。同じ向きの太い線だけにして、遠目にも「積んで塞いだ」と読ませる。
  for (const [z, x0, x1, r] of [[2.4, 1, 24, 2.4], [7, 2, 25, 2.2], [11.2, 0, 22, 2]] as const) { m.beam([x0, 6, z], [x1, 6, z + (z > 10 ? 1 : 0)], r, along); for (const x of [x0, x1]) disc(m, [x, 6, z + (z > 10 && x > 9 ? 1 : 0)], r, [1, 0, 0], (_u, _v, d) => (d > 0.7 ? DARK[1] : 0xa08c68), 0.6); }
  for (const x of [5, 19]) { m.beam([x, 9.4, 0], [x + (k ? 1 : 0), 9.4, 18 - (x >> 3)], 1.2, up); for (const z of [6, 12]) m.box(x - 1, 11, z, x + 1, 11, z, RUST[0]); }
  if (!k) { m.box(9, 9, 0, 16, 12, 6, (x, y, z) => jit(shade(pick(SLATE, x >> 3, y >> 2, z >> 1), z & 1 ? 1.08 : 0.84), x, y, z, 0.05)); m.box(10, 9, 7, 15, 11, 8, (x, y, z) => jit(SLATE[2], x, y, z, 0.05)); }
  else wheel(m, [12, 11, 6], 5.4, [0, 1, 0.25], { gone: 0.1, c: IRON });
  mound(m, 4, 11, 4.4, 2.4, 2, ash, 2); mound(m, 21, 11, 4, 2, 2, ash, 5); cover(m, ASHY, 0.16, 4); return m;
}

// ---- 墓の入口（北が奥、南が口） ----
/** 農地：芝をかぶった塚の横腹に、大石を組んだ口。口の脇に、名の代わりの武具。 */
function barrowGate(): VoxelModel {
  const m = new VoxelModel(40, 32, 25), st = [0x6e6a58, 0x625e4e, 0x787462, 0x585546];
  for (let y = 0; y < 25; y++) for (let x = 0; x < 40; x++) { const d = Math.hypot((x - 19.5) / 16.5, (y - 9) / 13), h = d < 1 ? 21 * Math.sqrt(1 - d * d) + (vn(x, y, 0, 5, 3) - 0.5) * 3 : 0, mouth = x > 13 && x < 26 && y > 8; for (let z = 0; z < h; z++) { if (mouth && z < 13) continue; m.put(x, y, z, z > h - 2 ? (vn(x, y, 0, 3, 5) > 0.74 ? soil(x, y, z) : jit(pick(TURF, x, y, z), x, y, z, 0.1)) : soil(x, y, z)); } }
  const slab = (x0: number, x1: number, y0: number, y1: number, h: number, s: number): void => m.box(x0, y0, 0, x1, y1, h, (x, y, z) => jit(shade(pick(st, x >> 2, y >> 2, (z >> 2) + s), 0.88 + 0.24 * hh(x >> 1, y >> 1, z >> 2, s)), x, y, z, 0.05));
  slab(10, 13, 9, 25, 13, 1); slab(26, 29, 9, 24, 13, 2); slab(7, 10, 21, 28, 9, 3); slab(29, 32, 20, 27, 7, 4); m.box(8, 17, 14, 31, 25, 17, (x, y, z) => (Math.abs(x - 19.5) > 11 && z !== 15 ? 0 : jit(shade(pick(st, x >> 3, y >> 2, 1), z === 17 ? 1.1 : 0.94), x, y, z, 0.05)));
  for (let y = 9; y < 32; y++) for (let x = 14; x < 26; x++) m.put(x, y, 0, y < 14 ? 0x080706 : shade(pick(st, x >> 2, y >> 1, 3), Math.min(1, 0.25 + (y - 14) * 0.06))); m.box(14, 9, 0, 25, 9, 13, 0x070606); for (let x = 9; x < 31; x += 3) m.put(x, 25, 16, 0x2e2a22); for (let i = 0; i < 9; i++) m.put(10 + hh(i, 1, 0) * 18, 26, 13 - hh(i, 2, 0) * 4, 0x4a4030);
  disc(m, [6, 28.4, 4], 4.4, [0.2, 1, 0.3], (u, v, d) => (d < 0.22 ? IRON[2] : d > 0.86 ? IRON[0] : pick(Math.abs(u) < 0.2 || Math.abs(v) < 0.2 ? CREAM : RED, Math.round(u * 5), Math.round(v * 5), 1)), 0.7); m.beam([33, 29, 0], [31, 27, 14], 0.6, wood); m.box(31, 27, 15, 31, 27, 17, IRON[2]); skull(m, 34, 28, 0, true); return m;
}
/** 沼：根と丸太で支えた穴。口の上を太い根がまたぎ、下り口に板を渡す。 */
function rootGate(): VoxelModel {
  const m = new VoxelModel(38, 32, 25), root = col([0x3a3226, 0x322b21, 0x443b2d, 0x3e4632]);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 38; x++) { const d = Math.hypot((x - 18.5) / 16, (y - 9) / 13.5), h = d < 1 ? 17 * (1 - d * d) + (vn(x, y, 0, 4, 6) - 0.5) * 5 : 0, k = Math.abs(x - 18.5 - Math.sin(y * 0.3)); for (let z = 0; z < h; z++) { if (y > 8 && k < 6.4 - z * 0.32) continue; m.put(x, y, z, z > h - 2 && vn(x, y, 0, 3, 5) > 0.35 ? slime(x, y, z) : jit(pick(PEAT, x, y, z), x, y, z, 0.12)); } }
  m.box(12, 8, 0, 25, 8, 12, 0x080706); for (let y = 9; y < 32; y++) for (let x = 13; x < 25; x++) m.put(x, y, 0, y < 13 ? 0x080706 : y % 4 === 0 ? 0 : shade(pick(GREY, x >> 2, y >> 2, 0), Math.min(0.95, 0.2 + (y - 13) * 0.07)));
  line(m, [[6, 28, 0], [10, 24, 9], [18, 20, 16], [27, 23, 12], [31, 28, 0]], 1.7, root); line(m, [[18, 20, 16], [15, 12, 20], [8, 6, 17]], 1.5, root); line(m, [[12, 23, 11], [11, 27, 4], [13, 30, 0]], 1, root); line(m, [[25, 22, 13], [26, 25, 6], [24, 28, 0]], 1, root); line(m, [[27, 23, 12], [34, 18, 9], [37, 14, 0]], 1.2, root); line(m, [[10, 24, 9], [3, 20, 7], [0, 16, 0]], 1.2, root);
  for (let i = 0; i < 12; i++) { const x = 13 + i; for (let k = 0; k < 2 + hh(i, 0, 3) * 7; k++) m.put(x, 22, 14 - k - Math.abs(i - 5.5) * 0.4, k > 3 ? 0x54483a : slime(i, k, 0)); } for (const [x, y] of [[8, 29], [30, 30]] as const) { pile(m, x, y, 12, 1); skull(m, x - 1, y, 13, true); } rope(m, [8, 29, 10], [30, 30, 10], 4); drape(m, 17, 30, 19, 30, 7, 5, () => 0xa8a898, 2, 0.6); floor(m, 18, 28, 17, 4, water, 5, 0.35); return m;
}
/** 高地：岩に開けた坑口。坑木の枠に札が下がり、軌条が中から出てくる。 */
function aditGate(): VoxelModel {
  const m = new VoxelModel(40, 32, 27), prop = [0x6a5c48, 0x5d503f, 0x766752];
  for (let y = 0; y < 22; y++) for (let x = 0; x < 40; x++) { const d = (Math.abs(x - 19.5) / 16.5) ** 2.2 + ((y - 8) / 14) ** 2, q = vn(x >> 1, y >> 1, 0, 3, 8), h = d < 1 ? 23 * (1 - d * 0.62) - (Math.round(q * 4) * 2) : 0; for (let z = 0; z < h; z++) { if (y > 7 && x > 12 && x < 27 && z < 15) continue; const strat = (z + Math.round(x * 0.15 + q * 3)) % 5; m.put(x, y, z, z > h - 1.3 && vn(x, y, 0, 4, 2) > 0.5 ? ash(x, y, z) : jit(shade(pick(SLATE, x >> 2, y >> 2, z >> 2), strat === 0 ? 0.62 : 0.95), x, y, z, 0.06)); } }
  m.box(13, 7, 0, 26, 7, 15, 0x070707); for (const y of [23, 16]) { const s = y === 23 ? 1 : 0.6, c = grain(prop.map((p) => shade(p, s)), 'z'); m.beam([13, y, 0], [14, y, 15], 1.6, c); m.beam([26, y, 0], [25, y, 15], 1.6, c); m.beam([10, y, 17], [29, y, 17], 1.7, grain(prop.map((p) => shade(p, s)), 'x')); } for (let x = 11; x < 29; x++) for (let y = 14; y < 24; y++) if (hh(x >> 2, 0, y >> 3) > 0.12) m.put(x, y, 19, greyX(x, y, 0));
  for (let y = 8; y < 32; y++) { const s = Math.min(1, 0.15 + (y - 8) * 0.06); for (let x = 14; x < 26; x++) m.put(x, y, 0, y < 12 ? 0x070707 : (y % 4 === 0 ? shade(DARK[1], s) : shade(pick([0x4a4742, 0x55524c], x, y, 0), s))); for (const x of [16, 23]) m.put(x, y, 1, shade(RUST[y % 3], s)); }
  m.box(17, 25, 13, 22, 25, 16, (x, _y, z) => ((x + z) % 3 === 0 && z < 16 ? 0x22201c : 0x8a8068)); rope(m, [18, 25, 17], [18, 25, 16]); m.beam([30, 26, 0], [33, 22, 13], 0.7, grey); line(m, [[30, 22, 14], [33, 22, 13], [36, 23, 11]], 0.7, iron); for (let i = 0; i < 16; i++) rock(m, (i % 2 ? 3 : 30) + hh(i, 1, 0) * 8, 22 + hh(i, 2, 0) * 6, 1, 2.4, 2, 1.8, SLATE, i); m.beam([28, 25, 14], [28, 27, 14], 0.5, iron); m.box(27, 27, 9, 29, 28, 12, (x, _y, z) => (x === 28 && z > 9 && z < 12 ? 0x6a5c38 : IRON[1])); return m;
}

// ---- 口の両脇に立つ像 ----
/** 農地：荒く彫った石の兵。顔は削れ、剣の柄に両手を重ねる。首に麦の輪。 */
function stoneSoldier(): VoxelModel {
  const m = new VoxelModel(21, 15, 38), st = (x: number, y: number, z: number): number => jit(shade(pick([0x868069, 0x7a7462, 0x928b74], x >> 2, y >> 2, z >> 2), 0.9 + 0.2 * hh(x >> 1, y >> 1, z >> 1)), x, y, z, 0.05), dim = (k: number) => (x: number, y: number, z: number): number => shade(st(x, y, z), k);
  m.box(3, 2, 0, 17, 13, 4, dry(FORT, 2));
  // 脚の間・腰のくびれ・肩の張りを大きく取る。遠目に柱と見分けられるのは、この三つの幅の差だけ。
  for (const x of [7.4, 12.6]) { m.cyl(x, 7, 5, 12, 1.9, dim(0.9)); m.box(x - 1.4, 8, 5, x + 1.4, 10, 5, st); }
  for (let z = 12; z < 18; z++) { const w = 5.4 - (z - 12) * 0.36; for (let y = 4; y < 11; y++) for (let x = 3; x < 18; x++) if ((Math.abs(x - 10) / w) ** 2.4 + (Math.abs(y - 7) / 3.2) ** 2.4 < 1) m.put(x, y, z, shade(st(x, y, z), x % 3 === 0 && y > 8 ? 0.68 : 0.96)); }
  m.box(6, 4, 18, 14, 10, 18, dim(0.6)); for (let z = 19; z < 26; z++) { const w = 4 + (z - 19) * 0.36; for (let y = 4; y < 11; y++) for (let x = 3; x < 18; x++) if ((Math.abs(x - 10) / w) ** 2.6 + (Math.abs(y - 7) / 3) ** 2.4 < 1) m.put(x, y, z, st(x, y, z)); }
  for (const k of [-1, 1]) { m.ell(10 + k * 6, 7, 24.6, 2.2, 2.4, 2.2, dim(1.08)); line(m, [[10 + k * 6.6, 7, 23], [10 + k * 6.4, 8, 19], [10 + k * 1.6, 11, 17.5]], 1.2, dim(1.04)); }
  m.box(10, 12, 5, 10, 12, 16, dim(1.2)); m.box(9, 12, 7, 11, 12, 16, dim(1.12)); m.box(7, 12, 17, 13, 12, 17, dim(0.8)); m.ell(10, 12, 19.6, 1.2, 1.2, 1.2, st);
  m.cyl(10, 7, 26, 27, 1.7, dim(0.7)); m.ell(10, 7, 30, 2.6, 2.7, 3, st); m.box(8, 9, 29, 12, 10, 29, 0x3a372c); m.box(10, 9, 27, 10, 10, 29, dim(0.8)); m.cyl(10, 7, 31, 31, 4.4, dim(0.94)); m.ell(10, 7, 32.4, 2.8, 2.8, 2.2, dim(1.06));
  for (let i = 0; i < 26; i++) { const a = i / 4.1; m.put(10 + Math.cos(a) * 4.4, 7 + Math.sin(a) * 3.8, 26 + (i % 2), STRAW[i % 5]); } cover(m, TURF, 0.16, 3); return m;
}
/** 沼：杭に彫った番の像。目と口の穴だけが深く、枝の角と、濡れた布の襟巻き。 */
function bogGuard(): VoxelModel {
  const m = new VoxelModel(17, 13, 37), cx = 8, cy = 6;
  floor(m, 8, 7, 7, 5, water, 2, 0.8); for (let z = 0; z < 28; z++) { const r = z > 17 ? 3.5 - Math.abs(z - 21) * 0.06 : 2.9 + (z < 4 ? 0.6 : 0); m.cyl(cx + z * 0.03, cy, z, z, r, (x, y) => (z < 4 + hh(x, y, 0) * 4 ? slime(x, y, z) : z === 17 ? 0x241f18 : shade(grain([0x4c4434, 0x413a2c, 0x574e3c], 'z')(x, y, z), 1.05))); }
  for (const x of [6, 10]) m.box(x, 8, 22, x + 1, 9, 24, 0x0c0a08); m.box(8, 9, 20, 9, 10, 22, 0x574e3c); m.box(7, 8, 18, 10, 9, 19, 0x0c0a08); for (const k of [-1, 1]) { line(m, [[8.6 + k * 2, 6, 27], [8.6 + k * 5, 6, 30], [8.6 + k * 6, 5, 35]], 0.6, bog); line(m, [[8.6 + k * 5, 6, 30], [8.6 + k * 7.4, 7, 32]], 0.5, bog); }
  for (let i = 0; i < 30; i++) { const a = i / 4.77; for (let k = 0; k < 3; k++) m.put(cx + Math.cos(a) * 3.9, cy + Math.sin(a) * 3.9, 15 - k, jit([0x3e6a68, 0x355c5c, 0xa8a898][(i >> 2) % 3], i, k, 0, 0.08)); } drape(m, 5, 10, 8, 10, 14, 9, (u) => (u < 0.5 ? 0x3e6a68 : 0xa8a898), 3, 0.8); for (const x of [6, 10]) { m.put(x, 10, 12, BONE[1]); m.put(x, 10, 11, BONE[2]); } return m;
}
/** 高地：平石を積んだ人の形。両腕に当たる長い石が、道の先を指す。 */
function stackMan(): VoxelModel {
  const m = new VoxelModel(23, 13, 33), slab = (cx: number, cy: number, z: number, w: number, d: number, h: number, s: number): void => { for (let k = 0; k < h; k++) for (let y = Math.ceil(cy - d); y <= cy + d; y++) for (let x = Math.ceil(cx - w); x <= cx + w; x++) if (Math.abs(x - cx) / w + Math.abs(y - cy) / d < 1.72 - hh(s, 1, 0) * 0.2) m.put(x, y, z + k, jit(shade(SLATE[s % 4], k === 0 ? 0.62 : k === h - 1 ? 1.14 : 0.95), x, y, z + k, 0.05)); };
  slab(6, 6, 0, 3.4, 4, 4, 1); slab(16, 6, 0, 3.4, 4, 4, 2); slab(6.4, 6, 4, 3, 3.4, 4, 3); slab(15.6, 6, 4, 3, 3.4, 4, 0); slab(11, 6, 8, 7.6, 4.4, 3, 2); slab(11, 6, 11, 4.8, 3.8, 3, 1); slab(10.6, 6, 14, 5.2, 3.6, 3, 3); slab(12.4, 6, 17, 10, 3, 3, 0); slab(11, 6, 20, 4.4, 3.4, 2, 2); slab(11.2, 6, 22, 2.8, 2.8, 4, 1); slab(11, 6, 26, 3.8, 3.4, 2, 3);
  m.box(3, 8, 9, 4, 8, 9, 0); rope(m, [4, 9, 19], [20, 9, 19], 3, iron); m.box(11, 9, 12, 13, 9, 16, 0x8a8068); m.put(12, 9, 13, 0x22201c); m.put(12, 9, 15, 0x22201c); for (let i = 0; i < 6; i++) rock(m, 2 + i * 3.8, 10 + (i & 1), 0.6, 1.5, 1.3, 1.1, SLATE, i); cover(m, ASHY, 0.4, 5); return m;
}

// ---- 墓石（1 ボクセル = 1.3。ほかの物の半分の細かさ） ----
/** 農地：柵木を組んだ十字、鍬の刃を打った鉄の十字、兜を伏せて折れた十字。 */
function fieldGrave(k: number): VoxelModel {
  const m = new VoxelModel(17, 26, 22); mound(m, 8, 15, 6.4, 10, 4, (x, y, z) => (vn(x, y, 0, 3, k) > 0.45 && k < 2 ? pick(TURF, x, y, z) : soil(x, y, z)), k);
  if (k === 0) { m.box(7, 4, 0, 9, 5, 19, wood); m.box(2, 4, 12, 14, 5, 14, grain(WOOD, 'x')); for (let i = 0; i < 5; i++) m.put(6 + i, 6, 15 - i, ROPE[i & 1]); for (let i = 0; i < 5; i++) m.put(10 - i, 6, 15 - i, ROPE[i & 1]); for (let i = 0; i < 26; i++) { const a = i / 4.1; m.put(8 + Math.cos(a) * 3.4, 6, 9 + Math.sin(a) * 3.4, STRAW[i % 5]); } }
  else if (k === 1) { m.box(4, 3, 0, 12, 7, 4, dry(FORT, 1)); m.box(7, 4, 4, 9, 5, 20, iron); m.box(2, 4, 13, 14, 5, 14, iron); disc(m, [8, 5, 13.6], 5, [0, 1, 0], (_u, _v, d) => (d > 0.78 ? RUST[1] : 0), 0.7); for (const [x, z] of [[2, 12], [14, 12], [2, 15], [14, 15], [6, 20], [10, 20]] as const) m.put(x, 5, z, IRON[1]); }
  else { m.beam([8, 4, 0], [6, 5, 10], 1.2, wood); m.box(6, 5, 11, 7, 5, 12, 0xa08a68); m.beam([1, 14, 5], [15, 19, 4], 1.1, grain(WOOD, 'x')); for (let y = 9; y < 23; y++) for (let x = 4; x < 13; x++) if (Math.hypot((x - 8) / 4.4, (y - 16) / 6.6) < 1) for (let z = 0; z < 8; z++) m.put(x, y, z, z ? 0 : 0x120e0b); m.beam([5, 13, 1], [10, 20, 1], 0.6, col(BONE)); m.ell(12, 8, 3, 3, 3, 3, iron); m.box(11, 11, 2, 13, 11, 3, 0x14130f); } return m;
}
/** 沼：小さな屋根を載せた板、舟の舳先を立てた標、水に呑まれて倒れた板。 */
function marshGrave(k: number): VoxelModel {
  const m = new VoxelModel(17, 26, 23); mound(m, 8, 15, 6.4, 10, 2, col(PEAT), k + 3); floor(m, 8, 17, 8, 9, water, k, 0.4);
  if (k === 0) { m.box(6, 5, 0, 10, 6, 17, (x, y, z) => (z < 5 ? slime(x, y, z) : (z === 9 || z === 12) && x > 6 && x < 10 ? 0x201c14 : grain([0x5a5240, 0x4e4736], 'z')(x, y, z))); for (let x = 1; x <= 15; x++) for (let y = 3; y <= 9; y++) for (const o of [0, 1]) m.put(x, y, 21 - Math.round(Math.abs(x - 8) * 0.8) - o, o ? BOG[1] : vn(x, y, 0, 2, 3) > 0.5 ? slime(x, y, 0) : grain(GREY, 'y')(x, y, 0)); m.put(8, 9, 1, 0xd4caa4); m.put(8, 9, 2, 0xd4caa4); }
  else if (k === 1) { for (let z = 0; z < 20; z++) { const w = 5 * Math.sqrt(1 - z / 21), y = 4 - Math.round((z / 20) ** 2 * 3); for (let x = Math.ceil(8 - w); x <= 8 + w; x++) { const s = Math.abs(x - 8) > w - 1.2; m.put(x, y + (s ? 3 : 1), z, z < 4 ? slime(x, y, z) : z % 3 === 0 ? 0x2c261d : jit(0x574c3b, x, y, z, 0.1)); if (s) m.put(x, y + 2, z, 0x4a4032); } } m.box(4, 6, 11, 12, 6, 12, 0x5e5240); drape(m, 6, 8, 9, 8, 11, 7, () => 0xa8a898, 2, 0.6); }
  else { m.beam([4, 6, 0], [8, 9, 8], 2, grain([0x5a5240, 0x4e4736], 'z')); m.beam([2, 6, 0], [6, 9, 9], 1, slime); for (let y = 11; y < 25; y++) for (let x = 3; x < 14; x++) if (Math.hypot((x - 8) / 5, (y - 17.5) / 6.6) < 1) { m.put(x, y, 0, water(x, y, 0)); m.put(x, y, 1, 0); m.put(x, y, 2, 0); } m.beam([10, 16, 0], [11, 15, 4], 0.7, 0x8e9a88); m.put(10, 15, 5, 0x9aa694); m.put(12, 15, 5, 0x9aa694); m.put(11, 14, 6, 0x9aa694); } return m;
}
/** 高地：石板に小石を載せた標、石を積んで覆った墓、割れて灰に沈んだ墓。 */
function highGrave(k: number): VoxelModel {
  const m = new VoxelModel(17, 26, 21);
  if (k === 0) { mound(m, 8, 15, 6, 9, 3, ash, 1); for (let z = 0; z < 17; z++) for (let x = 3; x <= 13; x++) { if (x + z > 26 || (z > 14 && x < 5)) continue; for (let y = 4; y < 7; y++) m.put(x, y, z, jit(shade(SLATE[1], y === 6 ? (z > 5 && z < 13 && z % 3 === 0 && x > 4 && x < 12 && hh(x, z, 0) < 0.8 ? 0.5 : 1.1) : 0.8), x, y, z >> 1, 0.05)); } for (const [x, z] of [[5, 17], [8, 17], [10, 16], [7, 19]] as const) rock(m, x, 5, z, 1.5, 1.5, 1.2, SLATE, x); }
  else if (k === 1) { for (let i = 0; i < 60; i++) { const a = hh(i, 1, 0) * 6.28, r = Math.sqrt(hh(i, 2, 0)); rock(m, 8 + Math.cos(a) * r * 5.6, 14 + Math.sin(a) * r * 9, 1 + (1 - r) * 4.6, 2.2, 2, 1.7, SLATE, i); } m.box(6, 2, 0, 10, 3, 14, (x, y, z) => jit(shade(SLATE[2], x === 6 ? 0.7 : 1.05), x, y, z, 0.05)); m.beam([8, 4, 13], [15, 5, 18], 0.5, grey); drape(m, 12, 5, 15, 5, 17, 5, () => 0x7c5a48, 3, 0.8); }
  else { for (let z = 0; z < 8; z++) for (let x = 3; x <= 13; x++) if (z < 4 + Math.abs(x - 6) * 0.6) for (let y = 4; y < 7; y++) m.put(x, y, z, jit(shade(SLATE[3], z > 3 ? 1.1 : 0.9), x, y, z, 0.06)); m.box(4, 10, 2, 12, 17, 3, (x, y, z) => (x + y > 26 ? 0 : jit(SLATE[0], x, y, z, 0.07))); mound(m, 9, 19, 7, 6, 4, ash, 4); m.beam([5, 20, 4], [10, 22, 5], 0.6, col(BONE)); skull(m, 11, 17, 4, true); } return m;
}

// 点火前は炭の黒だけが残る。火を描く側で空の火鉢を区別できるようにする。
export const UNLIT = { coldBasket: () => spearFire(false), coldClay: () => clayFire(false) };
const SHAPE: Record<LocalKind, readonly ((k: number) => VoxelModel)[]> = {
  brazier: [() => spearFire(), () => clayFire(), slagFire], palisade: [campPale, reedPale, charPale], stonewall: [fortWall, sunkWall, slateWall], hedge: [thornHedge, reedFence, slabFence],
  barricade: [fieldBlock, marshBlock, highBlock], cryptgate: [barrowGate, rootGate, aditGate], saint: [stoneSoldier, bogGuard, stackMan], gravestone: [fieldGrave, marshGrave, highGrave],
};
/** 土地の型の形。元の型の番号なら null を返し、元の形に任せる。 */
export function localShape(kind: string, v: number): VoxelModel | null {
  const f = SHAPE[kind as LocalKind], l = f && localOf(kind as LocalKind, v);
  return l ? quiet(f[l[0]](l[1])) : null;
}
