// 沼と森の小物。形は番号（world/land/marshset.ts）ごとに一つ。
// 水かさの増した土地で、杭と舟と葦で暮らした跡。黒く濡れた木・藻の緑・枯れ葦の色と、樹に掛けた布の褪せた白と青緑を、この土地の色にする。
import { stilthouse } from './homes';
import { MARSHSET as M } from '../../world/land/marshset';
import { C, VoxelModel, hh, jit, pick, shade, mix, vn, col, grain, line, rope, disc, drape, sheaf, mound, floor, water, skull, rock, dry, cover, BOG, RED, SLIME, REED, PEAT, IRON, ROPE, BONE, BARK, GREY, quiet, type V3 } from './parts';

const bog = grain(BOG, 'z'), bogX = grain(BOG, 'x'), bogY = grain(BOG, 'y'), reed = col(REED, 0.12), slime = col(SLIME), wet = col([0x2c2f24, 0x262a20, 0x32362a]);
const RAG = [0xa8a898, 0x9a9c90, 0xb2b0a0], TEAL = [0x3e6a68, 0x355c5c, 0x4a7672], WAX = [0xc8bc94, 0xb8ac84, 0xd4caa4];
/** 水ぎわの杭：下は藻、上は黒い木。先は朽ちて尖る。 */
function pile(m: VoxelModel, x: number, y: number, h: number, r = 1, dx = 0, dy = 0): void { m.beam([x, y, 0], [x + dx, y + dy, h], r, (a, b, z) => (z < 3 + hh(a, b, 0, 4) * 3 ? slime(a, b, z) : bog(a, b, z))); }

/** 杭上の舟小屋：葦で葺いた切妻を杭で持ち上げ、下に舟を吊る。床は半ば抜け、葦は片側が剥げて垂木が出ている。 */
function boathouse(): VoxelModel {
  const m = new VoxelModel(48, 38, 42), cy = 18;
  floor(m, 24, 19, 23, 18, water, 1);
  for (const x of [6, 22, 40]) for (const y of [7, 29]) { pile(m, x, y, 24, 1.2); m.beam([x, y + (y < 18 ? 3 : -3), 10], [x, y, 18], 0.5, bog); }
  for (const y of [7, 29]) m.beam([4, y, 24], [43, y, 24], 0.9, bogX); for (const x of [6, 22, 40]) m.beam([x, 6, 11], [x, 30, 11], 0.7, bogY);
  for (let x = 5; x < 42; x++) for (let y = 7; y <= 29; y++) { if ((y > 13 && y < 23) || hh(x >> 1, y >> 1, 0, 3) < 0.16) continue; m.put(x, y, 12, bogX(x, y, 0)); }
  // 屋根：棟は x 向き。葦の束を段に葺く。
  for (let x = 1; x < 47; x++) for (let y = 1; y < 36; y++) {
    const k = Math.abs(y - cy), z = 40 - Math.round(k * 0.98), bare = y > cy + 2 && x > 27 && x < 40 && hh(x >> 1, y >> 2, 0, 5) < 0.75; if (z < 22) continue;
    if (bare) { if (x % 5 === 0 || y % 6 === 0) m.put(x, y, z - 1, bog(x, y, z)); continue; }
    const c = jit(shade(pick(REED, x * 2, y >> 2, 1), (y % 5 === 0 ? 0.66 : 0.95) + 0.16 * hh(x, y >> 2, 1)), x, y, z, 0.06), g = vn(x, y, 0, 5, 4) > 0.62 ? mix(c, SLIME[1], 0.6) : c;
    for (let t = 0; t < 3; t++) m.put(x, y, z - t, t ? shade(g, 0.7) : g); if (k > 15 && hh(x, y, 2) < 0.5) m.put(x, y, z - 3, shade(g, 0.8));
  }
  for (let x = 1; x < 47; x++) { m.put(x, cy, 41, shade(REED[2], x % 4 ? 0.9 : 0.55)); } for (const x of [2, 45]) { m.beam([x, 14, 36], [x, 21, 41], 0.5, bog); m.beam([x, 22, 36], [x, 15, 41], 0.5, bog); }
  for (let y = 8; y < 29; y++) for (let z = 13; z < 39 - Math.abs(y - cy); z++) if (!(y > 13 && y < 23 && z < 24) && hh(y, z >> 2, 0, 6) > 0.08) m.put(6, y, z, grain(BOG, 'z', 3)(6, y, z));
  hull(m, 13, 18, 3, 26, 5, 5, 0); for (const x of [16, 34]) { rope(m, [x, 14, 7], [x, 14, 23]); rope(m, [x, 22, 7], [x, 22, 23]); }
  m.beam([43, 31, 0], [36, 33, 13], 0.5, bog); m.beam([46, 33, 0], [39, 35, 13], 0.5, bog); for (let i = 1; i < 6; i++) m.beam([43 - i * 1.2, 31 + i * 0.3, i * 2.2], [46 - i * 1.2, 33 + i * 0.3, i * 2.2], 0.5, bog);
  return m;
}

/** 舟の体：x に長い。rise は両端の反り、tilt は横の傾き。 */
function hull(m: VoxelModel, x0: number, cy: number, z0: number, len: number, w: number, h: number, tilt: number, gone = 0, pal: readonly number[] = [0x4a4032, 0x40372b, 0x54493a]): void {
  for (let x = 0; x <= len; x++) {
    const u = (x / len) * 2 - 1, k = Math.pow(1 - Math.abs(u) ** 2.4, 0.6), W = Math.max(0.4, w * k), rise = Math.abs(u) ** 3 * 3.2;
    for (let y = -Math.ceil(W); y <= W; y++) for (let z = 0; z <= h; z++) {
      const bot = (Math.abs(y) / W) ** 2.6 * h, on = z >= bot - 0.8 && z <= bot + 0.9 || (Math.abs(y) >= W - 1 && z >= bot - 0.5); if (!on) continue; if (gone && y > 0 && z > 1 && hh((x + 3) >> 2, z, 0, 5) < gone) continue;
      const top = z === h, zz = z0 + z + rise + y * tilt; if (zz < 0) continue; m.put(x0 + x, cy + y, zz, jit(shade(pick(pal, x >> 3, z, y > 0 ? 1 : 0), top ? 1.25 : z % 2 ? 0.7 : 1), x, y, z, 0.06));
    }
    if (x % 6 === 3 && Math.abs(u) < 0.8) for (let y = -Math.floor(W - 1); y <= W - 1; y++) m.put(x0 + x, cy + y, z0 + h - 1 + rise + y * tilt, bogY(x, y, 0));
  }
}

/** 鰻の籠：又木に渡した棹へ、細長い編み籠と干した鰻を吊るす。 */
function eelpots(): VoxelModel {
  const m = new VoxelModel(38, 18, 24);
  floor(m, 19, 11, 17, 6, water, 2, 0.8);
  for (const x of [3, 34]) { pile(m, x, 7, 18, 1); m.beam([x, 7, 17], [x - 2, 7, 22], 0.6, bog); m.beam([x, 7, 17], [x + 2, 7, 22], 0.6, bog); } m.beam([1, 7, 19], [36, 7, 19], 0.7, grain(GREY, 'x'));
  const pot = (at: V3, b: V3, r: number): void => { const n = 26; for (let i = 0; i <= n; i++) { const t = i / n, x = at[0] + (b[0] - at[0]) * t, y = at[1] + (b[1] - at[1]) * t, z = at[2] + (b[2] - at[2]) * t, k = t < 0.14 ? r * 0.5 : t < 0.3 ? r * (0.5 + (t - 0.14) * 3.1) : r * (1 - Math.max(0, t - 0.62) * 1.5); m.ell(x, y, z, k, k, Math.max(0.6, b[2] === at[2] ? k : 0.6), (px, py, pz) => { const a = Math.round(Math.atan2(py - y, px - x) * 3); return t < 0.05 ? 0x15130e : jit((a + i) % 2 ? 0x8a7648 : 0x54472c, px, py, pz, 0.08); }); } };
  for (const [x, r] of [[9, 2.4], [16, 2.8], [28, 2.5]] as const) { rope(m, [x, 7, 19], [x, 7, 16.5]); pot([x, 7, 16], [x, 7.5, 4], r); }
  for (const x of [21, 22.6, 24]) { const l = 6 + hh(x, 0, 0) * 5; for (let z = 0; z < l; z++) m.put(x, 7 + Math.round(Math.sin(z * 0.8 + x) * 0.6), 18 - z, z < 2 ? 0x3a3c34 : 0x1c2222); }
  pot([5, 14, 2.4], [17, 15, 2], 2.4); pot([30, 11, 2], [23, 16, 1.8], 2.2); sheaf(m, [31, 15, 1], [37, 12, 1], 1, REED, REED, 4); return m;
}

/** 刈った葦の束：三つを寄せて立て、まだ括らない葦を敷いてある。鎌が刺さったまま。 */
function reeds(): VoxelModel {
  const m = new VoxelModel(28, 26, 25), tip = [0x6a5a44, 0x7a6a50, 0x5c4e3c];
  floor(m, 14, 13, 13, 12, wet, 3, 0.6);
  for (const [x, y, h, r, s] of [[8, 8, 23, 3.2, 1], [18, 9, 21, 3, 2], [13, 16, 19, 2.8, 3]] as const) { sheaf(m, [x, y, 0], [x + (s - 2) * 0.8, y, h * 0.8], r, REED, REED, s * 9); for (let i = 0; i < 22; i++) { const a = hh(i, s, 1) * 6.28, k = hh(i, s, 2) * r * 1.5; m.beam([x, y, h * 0.7], [x + Math.cos(a) * k, y + Math.sin(a) * k, h - 3 + hh(i, s, 3) * 4], 0.5, (px, py, pz) => (pz > h - 4 ? pick(tip, px, py, pz) : reed(px, py, pz))); } }
  for (let i = 0; i < 26; i++) { const y = 19 + hh(i, 1, 7) * 5; m.beam([3 + hh(i, 2, 7) * 5, y, hh(i, 3, 7) * 2], [18 + hh(i, 4, 7) * 8, y + 1, hh(i, 5, 7) * 2], 0.5, reed); }
  line(m, [[23, 17, 1], [24, 18, 5]], 0.5, () => 0x5c4b3a); line(m, [[24, 18, 5], [26, 18, 7], [25, 18, 9], [22, 18, 10]], 0.5, col(IRON)); return m;
}

/** 渡し板：泥の上に並べた丸太と板。何枚かは沈み、間から黒い水がのぞく。踏んで渡れる。 */
function duckboard(): VoxelModel {
  const m = new VoxelModel(38, 14, 4);
  floor(m, 19, 7, 18, 6.4, water, 4, 0.95);
  for (const y of [3, 10]) m.beam([1, y, 1], [36, y, 1], 0.6, bogX);
  for (let i = 0; i < 12; i++) { const x = 1 + i * 3; if (i === 4 || i === 9) continue; const s = Math.round((hh(i, 0, 0, 2) - 0.5) * 2), z = i === 5 ? 1 : 2; for (let y = 1 + s; y <= 12 + s; y++) for (const k of [0, 1]) if (hh(i, y, k, 3) > 0.03) m.put(x + k + (i === 7 ? Math.round(y * 0.2) : 0), y, z, jit(hh(i, y >> 2, 0, 5) < 0.25 ? SLIME[1] : shade(pick(GREY, i, k, 0), k ? 0.72 : 0.95), x, y, z, 0.07)); }
  return m;
}

/** 沈んだ舟：艫から水に呑まれ、舳先だけが浮いて繋ぎ杭に引かれている。中に、縛られた布の包みが二つ。 */
function sunkboat(): VoxelModel {
  const m = new VoxelModel(46, 24, 20);
  floor(m, 22, 13, 22, 11, water, 5);
  const len = 34; for (let x = 0; x <= len; x++) { const u = (x / len) * 2 - 1, W = Math.max(0.5, 7 * Math.pow(1 - Math.abs(u) ** 2.4, 0.6)), lift = -4 + x * 0.24 + Math.max(0, u) ** 3 * 5; for (let y = -Math.ceil(W); y <= W; y++) for (let z = 0; z <= 7; z++) { const bot = (Math.abs(y) / W) ** 2.4 * 7; if (!(Math.abs(z - bot) < 0.9 || (Math.abs(y) >= W - 1.1 && z >= bot))) continue; const zz = z + lift - y * 0.24; if (zz < 0.5 || (y > 2 && x > 9 && x < 17 && z > 3)) continue; m.put(4 + x, 13 + y, zz, jit(shade(pick([0x50463a, 0x463d32, 0x5a4f41], x >> 3, z, y > 0 ? 1 : 0), z === 7 ? 1.25 : z % 2 ? 0.66 : 1), x, y, z, 0.06)); if (zz < 3 && hh(x, y, z) < 0.5) m.put(4 + x, 13 + y, zz, slime(x, y, z)); }
    if (x % 6 === 2 && x > 10 && x < 31) for (let y = -Math.floor(W - 1); y <= W - 1; y++) m.put(4 + x, 13 + y, 6 + lift - y * 0.24, bogY(x, y, 0));
    for (let y = -Math.floor(W - 1); y <= W - 1; y++) if (lift < 1.5) m.put(4 + x, 13 + y, 2, water(x, y, 2)); }
  for (const [x, y] of [[21, 11], [26, 14]] as const) { m.beam([x, y - 2, 6], [x + 6, y - 1, 8], 1.5, col(RAG)); for (const k of [1, 3, 5]) m.ell(x + k, y - 1.6, 7 + k * 0.2, 0.6, 2, 2, ROPE[1]); }
  pile(m, 43, 6, 15, 1.2, 1, -1); rope(m, [38, 12, 11], [43, 6, 12], 2); m.beam([9, 3, 0], [19, 20, 6], 0.5, grain(GREY, 'x')); return m;
}

/** 泥に傾いた道標：指す向きの違う三枚の腕木。吊るした靴は、ここで沈んだ者の物。 */
function signpost(): VoxelModel {
  const m = new VoxelModel(28, 22, 31), P = (z: number): [number, number] => [12 + z * 0.17, 11 - z * 0.05];
  floor(m, 13, 12, 10, 8, water, 6, 0.75); mound(m, 12, 11, 5, 4, 3, col(PEAT), 6); m.beam([12, 11, 0], [17, 9.6, 29], 1.1, (x, y, z) => (z < 6 ? slime(x, y, z) : bog(x, y, z)));
  const arm = (z: number, a: number, L: number): void => { const [x, y] = P(z); for (let i = -2; i <= L; i++) for (let k = 0; k < 4; k++) { if (i > L - 2 && (k === 0 || k === 3)) continue; if (hh(i, k, z) < 0.05) continue; m.put(x + Math.cos(a) * i, y + Math.sin(a) * i, z + k - Math.round(i * 0.12), jit(k === 1 && i > 1 && i < L - 2 && i % 3 ? 0x26221a : shade(pick([0x6e6650, 0x625b48, 0x787058], i >> 2, k, 0), k ? 1 : 0.75), i, k, z, 0.06)); } };
  arm(23, 0.2, 10); arm(18, 2.6, 11); arm(13, 1.2, 8);
  for (const [dx, dz] of [[-6, 0], [-4, 2]] as const) { const x = 15 + dx; rope(m, [x, 14, 19], [x, 14, 13 - dz]); m.box(x, 14, 10 - dz, x + 1, 15, 13 - dz, 0x3a2c20); m.box(x, 15, 9 - dz, x + 1, 17, 10 - dz, 0x2e2219); }
  m.box(16, 9, 29, 18, 10, 30, slime); return m;
}

/** 供物の樹：沈めた者の名を結んだ布を掛ける。枝に布が重なり、根もとに椀と、溶けた蝋。 */
function ragtree(): VoxelModel {
  const m = new VoxelModel(40, 38, 46), b = col([0x37342c, 0x2f2d26, 0x403c32, 0x3a4430], 0.07);
  floor(m, 19, 19, 13, 11, wet, 7, 0.7);
  line(m, [[18, 19, 0], [20, 18, 8], [17, 18, 17], [20, 19, 26]], 2.6, b); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.2; line(m, [[18.6, 19, 5], [19 + Math.cos(a) * 5, 19 + Math.sin(a) * 5, 2.4], [19 + Math.cos(a) * 10, 19 + Math.sin(a) * 9, 0]], 1, b); }
  const L: V3[][] = [[[18, 18, 16], [10, 14, 22], [3, 12, 24]], [[18, 18, 18], [28, 14, 24], [37, 13, 24]], [[20, 19, 25], [14, 26, 32], [9, 33, 32]], [[20, 19, 25], [28, 25, 32], [33, 32, 31]], [[20, 19, 26], [21, 13, 35], [16, 6, 38]], [[20, 19, 26], [22, 21, 36], [26, 20, 43]]];
  L.forEach((l, i) => { line(m, l, 1, b); for (let k = 0; k < 4; k++) { const e = l[1 + (k & 1)]; m.beam(e, [e[0] + (hh(i, k, 1) - 0.5) * 12, e[1] + (hh(i, k, 2) - 0.5) * 12, e[2] + 1 + hh(i, k, 3) * 5], 0.5, b); }
    for (let k = 0; k < 4; k++) { const t = 0.15 + k * 0.24, p = l[1], q = l[2], x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t, pal = [RAG, TEAL, RAG, [0x7a3a30, 0x6c322a]][(i + k) % 4]; drape(m, x, y, x + 1 + (k & 1), y + (i & 1), z, 7 + hh(i, k, 4) * 8, (u, v) => pal[Math.round(v * 5 + u) % pal.length], i * 5 + k, 1.3, 0.3); } });
  for (const [x, y] of [[13, 27], [18, 30], [26, 27]] as const) { m.cyl(x, y, 0, 1, 1.8, 0x5a4634); m.put(x, y, 1, 0x1c2020); m.put(x + 3, y, 0, WAX[0]); m.put(x + 3, y, 1, WAX[2]); } skull(m, 22, 28, 0); return m;
}

/** 炭焼きの窯：土と芝で覆った塚。片側を開けると、組んだ薪がまだ燻っている。 */
function kiln(): VoxelModel {
  const m = new VoxelModel(40, 40, 24), cx = 19, cy = 18, char = col([0x1d1917, 0x27211e, 0x151211]);
  floor(m, 20, 20, 19, 18, char, 8, 0.6);
  for (let z = 0; z <= 18; z++) for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const d = Math.hypot(x - cx, y - cy), r = 14.4 * Math.sqrt(Math.max(0, 1 - (z / 19) ** 1.7)) + (vn(x, y, z, 3, 4) - 0.5) * 1.6; if (d > r) continue; const a = Math.atan2(y - cy, x - cx), open = Math.abs(a - 0.95) < 0.62 && z < 13;
    if (open) { if (d > r - 4) continue; if (d < r - 6.5) { m.put(x, y, z, char(x, y, z)); continue; } const k = Math.round(a * 11), lit = z < 4 && hh(k, z, 0, 3) < 0.35; m.put(x, y, z, lit ? (hh(x, y, z) < 0.5 ? C.emberHot : C.ember) : k % 2 ? jit(BARK[0], x, y, z, 0.08) : hh(k, z >> 2, 0) < 0.4 ? 0x5e4c38 : 0x1a1614); continue; }
    if (d < 2.4 && z > 15) { m.put(x, y, z, z > 16 ? 0 : 0x0e0c0b); continue; }
    m.put(x, y, z, d < 5.5 && z > 13 ? char(x, y, z) : vn(x, y, z, 4, 6) > 0.5 ? jit(pick(SLIME, x, y, z), x, y, z, 0.1) : jit(pick(PEAT, x, y, z), x, y, z, 0.12)); }
  for (const k of [0, 3]) m.beam([6 - k * 0.5, 35 + k * 0.4, 0], [14 - k * 0.3, 22 + k * 0.6, 17], 0.5, 0x5c5444); for (let i = 1; i < 7; i++) { const t = i / 7; m.beam([6 + 8 * t, 35 - 13 * t, 17 * t], [4.5 + 8.6 * t, 36.2 - 12 * t, 17 * t], 0.5, 0x6a614e); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) m.beam([27, 34 + i * 1.8 - 1 + j, 0.8 + j * 1.6], [37, 33 + i * 1.8 - 1 + j, 0.8 + j * 1.6], 0.8, (x, y, z) => (x >= 36 || x <= 27 ? 0x6a5640 : jit(BARK[(i + j) % 4], x, y, z, 0.08))); return m;
}

/** 茸の倒木：苔をかぶった太い幹。棚のような茸が両側に並び、根の板が立ち上がっている。 */
function mushlog(): VoxelModel {
  const m = new VoxelModel(50, 26, 22), cy = 12, bark = col([0x3a3228, 0x322b23, 0x433a2e]);
  for (let x = 6; x < 48; x++) { const r = 6.2 - x * 0.035 + vn(x, 0, 0, 4, 2) * 0.8; for (let y = 0; y < 26; y++) for (let z = 0; z < 14; z++) { const d = Math.hypot(y - cy, z - 5); if (d > r || (d < r - 1.7 && x > 34)) continue; const a = Math.round(Math.atan2(z - 5, y - cy) * 5); m.put(x, y, z, x > 46 || d < r - 1.7 ? (d < 3 ? 0x14100c : jit(0x5c4a34, x, y, z, 0.12)) : z > 8 && vn(x, y, z, 4, 3) > 0.32 ? jit(pick(SLIME, x, y, z), x, y, z, 0.12) : shade(bark(x >> 2, a, 0), a % 2 ? 0.8 : 1.05)); } }
  for (let i = 0; i < 16; i++) { const a = i * 0.4, k = 6 + hh(i, 0, 0, 3) * 6; line(m, [[7, cy, 6], [5, cy + Math.cos(a) * k * 0.6, 6 + Math.sin(a) * k * 0.7], [2 + hh(i, 1, 0) * 3, cy + Math.cos(a) * k, Math.max(0, 7 + Math.sin(a) * k * 1.1)]], 0.9, col([...PEAT, ...BOG])); }
  // 棚の茸：半円の板。縁は白く、根もとは橙。
  for (let i = 0; i < 13; i++) { const k = i % 3 === 2 ? -1 : 1, x = 11 + i * 2.7, z = 3 + hh(i, 1, 0, 6) * 6, r = 2.4 + hh(i, 2, 0, 6) * 1.6, y0 = cy + k * Math.sqrt(Math.max(0, 30 - (z - 5) ** 2)); for (let u = -4; u <= 4; u++) for (let v = 0; v <= 4; v++) { const d = Math.hypot(u, v * 1.1); if (d <= r) { m.put(x + u, y0 + k * v, z, d > r - 1.1 ? 0xd8ccae : d > r - 2 ? 0xb87a3c : 0x8a5228); m.put(x + u, y0 + k * v, z - 1, 0x9a8c70); } } }
  for (const [x, y, z, h] of [[18, 11, 11, 3], [20, 13, 11, 4], [22, 11, 11, 2], [33, 12, 10, 4], [31, 13, 10, 2], [42, 21, 0, 4], [39, 22, 0, 3], [44, 23, 0, 2]] as const) { m.box(x, y, z, x, y, z + h, 0xc8bea4); m.ell(x, y, z + h + 1, 1.7, 1.7, 1, (a, b, c) => (hh(a, b, c, 2) < 0.2 ? 0xd8ccae : jit(0x7a3626, a, b, c, 0.1))); }
  return m;
}

/** 沈めた死者の杭：弔わずに沈めた者を浮かせないための杭と縄。札に数だけが刻まれ、水の際に手が出ている。 */
function bogstakes(): VoxelModel {
  const m = new VoxelModel(38, 32, 20);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 38; x++) { const d = Math.hypot((x - 19) / 17.5, (y - 16) / 14.5) + (vn(x, y, 0, 4, 2) - 0.5) * 0.3; if (d < 0.92) m.put(x, y, 0, water(x, y, 0)); else if (d < 1.08) { m.put(x, y, 0, jit(pick(PEAT, x, y, 0), x, y, 0, 0.1)); if (hh(x, y, 1) < 0.4) m.put(x, y, 1, slime(x, y, 1)); } }
  ([[8, 9, 17, 1.4, -1], [17, 6, 14, -1, 0.6], [28, 9, 18, -1.6, 1], [30, 21, 13, 1.6, 1], [20, 25, 16, 0, -1.4], [8, 21, 14, -1.2, 0]] as const).forEach(([x, y, h, dx, dy], i) => { pile(m, x, y, h, 1, dx, dy); const tx = x + dx * 0.7, ty = y + dy * 0.7, tz = h * 0.7; for (let k = 0; k < 3; k++) m.ell(tx, ty, tz - k, 1.7, 1.7, 0.5, ROPE[k & 1]); rope(m, [tx, ty, tz], [19 + (x - 19) * 0.35, 15 + (y - 15) * 0.35, 0], 1); m.box(tx + 1, ty + 1, tz + 1, tx + 3, ty + 1, tz + 3, (a, _b, c) => ((a + c) % 3 === 0 ? 0x2a251c : 0x8a8068)); if (i % 2) drape(m, tx - 2, ty + 1, tx, ty + 1, tz - 1, 7, () => (i === 3 ? TEAL[0] : RAG[1]), i, 1); });
  m.beam([17, 14, 0], [18, 14, 4], 0.6, 0x8e9a88); m.box(17, 14, 4, 19, 14, 5, 0x9aa694); m.put(16, 14, 5, 0x9aa694); m.put(17, 14, 6, 0x9aa694); m.put(19, 14, 6, 0x9aa694); m.ell(23, 17, 0.6, 2.4, 1.6, 1, col(RAG)); return m;
}

/** 干し網：三本の竿に掛けたまま腐った網。浮きの木と、網に掛かって干からびた魚。 */
function nets(): VoxelModel {
  const m = new VoxelModel(46, 20, 26), P: V3[] = [[3, 9, 23], [22, 7, 24], [42, 10, 22]];
  for (const [x, y, z] of P) { pile(m, x, y, z + 1, 0.9); m.beam([x, y + 7, 0], [x, y, z - 6], 0.5, bog); }
  for (let s = 0; s < 2; s++) { const a = P[s], b = P[s + 1], n = Math.round(b[0] - a[0]); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + i, y = a[1] + (b[1] - a[1]) * t, top = a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * (s ? 7 : 4), end = 2 + Math.sin(t * 5 + s) * 2 + (s === 1 && t > 0.55 ? 6 : 0); for (let z = Math.round(top); z >= end; z--) { const g = (x + z) % 3 === 0 || (x - z + 90) % 3 === 0; if (!g && z !== Math.round(top)) continue; if (hh(x >> 2, z >> 2, s, 6) < 0.12) continue; m.put(x, y + (top - z) * 0.18 + Math.sin(x * 0.7) * 0.7, z, jit(z > top - 1 ? ROPE[0] : mix(0x6e6a4c, SLIME[1], hh(x >> 2, z >> 2, 1) * 0.6), x, z, s, 0.1)); } if (i % 5 === 2) m.ell(x, y, top, 1, 1, 1, 0x7a5a3a); } }
  for (const [x, z] of [[12, 12], [15, 8], [30, 9]] as const) { m.ell(x, 10, z, 0.8, 0.8, 2, 0x8a8c80); m.put(x, 10, z - 3, 0x6a6c62); } for (let i = 0; i < 40; i++) { const x = 30 + hh(i, 1, 3) * 13, y = 13 + hh(i, 2, 3) * 5; m.put(x, y, hh(i, 3, 3) * 2, (i % 2 ? 0x6e6a4c : 0x56583c)); } return m;
}

/** 根上がりの切り株：土が流れて根だけで立つ株。根の檻の中に、頭骨と蝋燭が置かれている。 */
function stiltroot(): VoxelModel {
  const m = new VoxelModel(32, 32, 25), b = col([0x453d32, 0x3a342b, 0x504739, 0x3e4632], 0.08), c = 15.5;
  floor(m, c, c, 13, 13, wet, 9, 0.7);
  for (let z = 12; z < 24; z++) for (let y = 8; y < 24; y++) for (let x = 8; x < 24; x++) { const d = Math.hypot(x - c, y - c), a = Math.atan2(y - c, x - c), r = 4.6 + Math.sin(a * 5) * 0.8 + (z < 15 ? (15 - z) * 0.5 : 0); if (d < r && z < 17 + Math.sin(a * 2 + 1) * 4 + hh(Math.round(a * 4), 0, 0, 2) * 3 && !(d < r - 1.8 && z > 15)) m.put(x, y, z, d < r - 1.6 ? 0x2a2018 : b(x, y, z >> 2)); }
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.1, k = 10 + hh(i, 1, 0, 5) * 4; line(m, [[c + Math.cos(a) * 3, c + Math.sin(a) * 3, 13], [c + Math.cos(a) * 6.5, c + Math.sin(a) * 6.5, 10], [c + Math.cos(a + 0.15) * k * 0.86, c + Math.sin(a + 0.15) * k * 0.86, 4], [c + Math.cos(a + 0.1) * k, c + Math.sin(a + 0.1) * k, 0]], i % 3 ? 1 : 1.4, b); }
  rock(m, c, c, 1, 4, 4, 3, C.stoneDark, 2); skull(m, 14, 15, 4, true); for (const [x, y, h] of [[12, 17, 3], [19, 17, 4], [18, 13, 2]] as const) { m.box(x, y, 2, x, y, 2 + h, WAX[0]); m.put(x, y, 3 + h, C.emberHot); } cover(m, SLIME, 0.4, 3); return m;
}

/** 泥炭の切り場：煉瓦の形に切った泥炭を互い違いに積んで干す。切り口の溝に黒い水が溜まる。 */
function peat(): VoxelModel {
  const m = new VoxelModel(42, 28, 17);
  for (let x = 1; x < 41; x++) for (let y = 17; y < 27; y++) if (hh(x, y, 0, 2) < 0.95) m.put(x, y, 0, water(x, y, 0)); for (let x = 1; x < 41; x++) for (let y = 14; y < 18; y++) for (let z = 0; z < 4 - (y - 14); z++) m.put(x, y, z, z === 3 ? slime(x, y, z) : jit(shade(PEAT[z % 3], x % 5 === 0 ? 0.6 : 1), x, y, z, 0.08));
  const brick = (x: number, y: number, z: number, ax: boolean, s: number): void => m.box(x, y, z, x + (ax ? 4 : 1), y + (ax ? 1 : 4), z + 1, (a, b, c) => jit(shade(pick([0x3c2c20, 0x33251b, 0x453426], s, 0, 0), c === z + 1 ? 1.15 : 0.8), a, b, c, 0.07));
  let s = 0; for (const [cx, cy, n] of [[4, 2, 6], [15, 3, 7], [27, 2, 4]] as const) for (let k = 0; k < n; k++) { const t = Math.floor(k / 3); for (let i = 0; i < 4 - t; i++) if (k % 2) brick(cx + t + i * 2.6, cy + t, k * 2, false, s++); else for (let j = 0; j < 2; j++) if (i < 2) brick(cx + t + i * 5, cy + t + j * 3.4 + (i & 1), k * 2, true, s++); }
  for (const [x, y] of [[34, 11], [37, 8], [30, 21], [12, 21]] as const) brick(x, y, 0, true, s++); m.beam([24, 21, 2], [23, 16, 15], 0.5, grain(GREY, 'z')); m.box(22, 20, 0, 26, 22, 4, col(IRON)); m.box(21, 15, 15, 25, 16, 15, GREY[1]); return m;
}

/** 渡し場の灯柱：曲がった木の腕に、角（つの）を張った灯籠を吊る。火は絶えて、柱に渡した人の数の刻み。 */
function lamppole(): VoxelModel {
  const m = new VoxelModel(24, 18, 40);
  floor(m, 8, 9, 7, 6, water, 10, 0.8); line(m, [[8, 9, 0], [7, 9, 12], [8, 9, 24], [7, 9, 34]], 1.3, (x, y, z) => (z < 5 ? slime(x, y, z) : bog(x, y, z))); line(m, [[7, 9, 33], [12, 9, 37], [18, 9, 35]], 0.9, bog); m.beam([8, 9, 25], [14, 9, 36], 0.5, bog);
  for (const [x, y, h] of [[4, 6, 7], [12, 7, 6], [9, 13, 8]] as const) pile(m, x, y, h, 0.9); for (let z = 4; z < 7; z++) for (let a = 0; a < 26; a++) m.put(8 + Math.cos(a / 4.1) * 4.4, 9 + Math.sin(a / 4.1) * 4, z, ROPE[a & 1]);
  rope(m, [18, 9, 35], [18, 9, 30]); m.box(16, 7, 29, 20, 11, 29, IRON[0]); m.cyl(18, 9, 30, 30, 1.4, IRON[1]); m.box(16, 7, 22, 20, 11, 22, IRON[0]); for (let z = 23; z < 29; z++) for (let y = 7; y <= 11; y++) for (let x = 16; x <= 20; x++) if (x === 16 || x === 20 || y === 7 || y === 11) m.put(x, y, z, (x === 16 || x === 20) && (y === 7 || y === 11) ? IRON[0] : jit(z < 25 ? 0x6a5c38 : 0xa89058, x, y, z, 0.1));
  for (let z = 12; z < 24; z += 2) { m.put(7, 11, z, 0x8a8068); m.put(8, 11, z, 0x8a8068); } drape(m, 9, 10, 9, 11, 20, 8, () => TEAL[1], 3, 1.2); return m;
}

/** 水門：太い柱の間の板戸を、巻き軸で上げ下げした。戸は半ばで噛んで止まり、藻の筋が下がる。 */
function sluice(): VoxelModel {
  const m = new VoxelModel(40, 20, 34);
  floor(m, 20, 12, 19, 7, water, 11);
  for (const x of [6, 32]) { m.box(x, 7, 0, x + 3, 11, 29, (a, b, z) => (z < 7 + hh(a, b, 0) * 4 ? slime(a, b, z) : bog(a, b, z))); m.beam([x + 1, 11, 16], [x + 1, 18, 0], 0.9, bog); m.beam([x + 1, 7, 16], [x + 1, 1, 0], 0.9, bog); }
  m.box(3, 8, 25, 38, 10, 27, bogX); m.box(6, 7, 30, 35, 11, 30, bogX);
  m.beam([10, 9, 22], [31, 9, 22], 1.6, (x, y, z) => (x % 7 < 3 ? ROPE[(x + z) & 1] : grain(GREY, 'x')(x, y, z))); disc(m, [36.5, 9, 22], 5.4, [1, 0, 0], (u, v, d) => (d > 0.78 || d < 0.2 || Math.abs(u) < 0.13 || Math.abs(v) < 0.13 ? grain(GREY, 'z')(Math.round(u * 5), Math.round(v * 5), 1) : 0));
  for (let x = 10; x <= 31; x++) for (let z = 4; z <= 17; z++) { const l = z - 2 + Math.round((x - 20) * 0.1); m.put(x, 9, l, z === 6 || z === 14 ? IRON[(x >> 1) % 3] : z < 9 && hh(x, z >> 2, 0) < 0.55 ? slime(x, 9, z) : shade(grain(GREY, 'z')(x >> 2, 0, z), x % 4 === 0 ? 0.6 : 0.9)); if (z < 7 && hh(x, 1, 1, 4) < 0.35) m.put(x, 10, l - 1, slime(x, 10, z)); }
  rope(m, [13, 9, 21], [13, 9, 15]); rope(m, [28, 9, 21], [28, 9, 16]); for (const [x0, x1] of [[0, 6], [35, 39]]) for (let x = x0; x <= x1; x++) for (let z = 0; z < 9; z++) for (let y = 7; y < 11; y++) m.put(x, y, z, z === 8 ? slime(x, y, z) : dry(C.stoneDark, 2)(x, y, z)); return m;
}

/** 塩釜：低い煉瓦の焚き口に据えた浅い鉄の釜。縁に塩が白く垂れ、板の上に塩の円錐が並ぶ。 */
function saltpan(state: 'cool' | 'hot' | 'empty' = 'cool'): VoxelModel {
  const m = new VoxelModel(42, 32, 17), brick = (x: number, y: number, z: number): number => jit((x + y + (z >> 1) * 3) % 5 === 0 || z % 2 === 0 ? 0x4a3830 : pick([0x6a463a, 0x5c3c32, 0x744e40], (x + y) >> 2, z >> 1, 1), x, y, z, 0.08), salt = col([0xc4c6c0, 0xb4b6b0, 0xd2d4ce], 0.05);
  floor(m, 20, 18, 19, 13, col([0x3a332c, 0x2c2723, 0x9a9a92]), 12, 0.6);
  m.box(5, 4, 0, 30, 21, 6, (x, y, z) => (x > 13 && x < 22 && y > 15 && z < 5 ? (y > 19 ? 0 : z === 0 ? (hh(x, y, 0) < 0.4 ? C.emberHot : C.char[0]) : 0x0d0b0a) : x < 8 || x > 27 || y < 7 || y > 18 ? brick(x, y, z) : C.char[1]));
  for (let y = 2; y <= 23; y++) for (let x = 3; x <= 32; x++) for (let z = 7; z <= 10; z++) { const e = x < 5 || x > 30 || y < 4 || y > 21; if (z === 7 || e) m.put(x, y, z, e && (z === 10 || hh(x + y, 3, 0) < 0.4) ? salt(x, y, z) : col(IRON)(x, y, z)); else if (z === 8) m.put(x, y, z, hh(x >> 1, y >> 1, 0, 4) < 0.55 ? salt(x, y, z) : 0x8a9490); } for (let x = 4; x < 32; x++) for (let k = 0; k < hh(x, 5, 0) * 6; k++) m.put(x, 23, 9 - k, salt(x, 23, k));
  if (state !== 'cool') {
    // 杓子を置いたまま水位を下げる。塩の結晶の切れ目に鉄の地が覗く。
    for (let x = 5; x <= 30; x++) for (let y = 4; y <= 21; y++) {
      const crust = hh(x >> 1, y >> 1, 0, 4), rim = Math.min(x - 5, 30 - x, y - 4, 21 - y);
      if (state === 'empty') m.put(x, y, 8, crust < 0.11 && rim > 1 ? 0x554b3f : jit(0xe2dcca, x, y, 3, 0.09));
      else m.put(x, y, 9, rim < 1 && crust < 0.4 ? salt(x, y, 9) : jit(pick([0x275454, 0x326362, 0x426c65, 0x79a9a0], x >> 2, y, 8), x, y, 3, 0.06));
    }
    if (state === 'empty') m.box(15, 16, 0, 21, 19, 0, col(C.char));
  }
  m.box(33, 5, 3, 41, 28, 3, grain(GREY, 'y')); for (const y of [7, 26]) m.box(35, y, 0, 39, y, 2, bog); for (const y of [9, 16, 23]) for (let z = 0; z < 8; z++) m.cyl(37, y, 4 + z, 4 + z, 3 - z * 0.36, salt); m.beam([9, 28, 1], [27, 26, 1], 1, grain(BARK, 'x')); m.beam([8, 30, 1], [22, 30, 1], 1, grain(BARK, 'x', 3)); line(m, [[12, 26, 1], [16, 12, 13]], 0.5, bog); m.box(15, 11, 9, 18, 14, 10, 0x5c4b3a); return m;
}

// 落とし栓を抜くための長い梃子。支点で受け、短い側に鎖を掛ける。
function valve(open: boolean) {
  const m = new VoxelModel(36, 31, 26), iron = col(IRON), salt = col([0xc4c6c0, 0xd2d4ce, 0xb4ada1]);
  floor(m, 17, 15, 15, 13, wet, 56, 0.55);
  for (const x of [5, 28]) m.box(x - 2, 4, 0, x + 2, 25, 2, bogY);
  m.box(1, 7, 3, 34, 22, 4, bogX);
  for (const y of [6, 22]) m.box(2, y, 5, 34, y + 1, 7, bogX);
  m.box(7, 8, 5, 30, 21, 5, open ? salt : col([0x294744, 0x254747, 0x42695e]));
  m.cyl(9, 15, 6, 7, 6, iron);
  m.cyl(9, 15, 7, 7, 4.4, open ? 0x14110e : 0x2b4945);
  for (const y of [12, 18]) {
    m.box(15, y - 1, 5, 17, y + 1, 16, bog);
    m.beam([23, y, 6], [16, y, 14], 1.1, bog);
  }
  m.box(15, 9, 13, 17, 20, 15, iron);
  m.put(16, 21, 14, 0xbd8b4b);
  const end = open ? 6 : 23, top = open ? 18 : 10;
  m.beam([6, 15, top], [32, 15, end], 1.5, bogX);
  m.beam([27, 15, open ? 8 : 21], [33, 15, end], 1.6, col([0xca8443, 0xb35a2d]));
  m.cyl(9, 15, top - 4, top - 2, 3.8, bog);
  m.cyl(9, 15, top - 2, top - 1, 4.1, iron);
  for (let i = 0; i < 3; i++) rope(m, [8 + i, 13, top - 3], [9, 15, top + 2], 0, col(ROPE));
  for (let x = 5; x < 34; x++) {
    const t = Math.round(hh(x, 12, 2) * 9);
    if (t < 6) m.box(x, 24, 2 + t, x, 24, 7, salt);
  }
  return m;
}

/** 穴の石：傾いた立石の穴に布と縄を通し、骨と歯を下げる。前の窪みに、水と小さな銭。 */
function holestone(): VoxelModel {
  const m = new VoxelModel(28, 20, 34), st = [0x4c5048, 0x42463f, 0x575b51];
  floor(m, 13, 11, 11, 8, wet, 13, 0.8);
  for (let z = 0; z < 31; z++) for (let y = 3; y < 17; y++) for (let x = 0; x < 28; x++) { const lx = x - z * 0.16 - 11, w = (z < 8 ? 6 : 7.4) * Math.sqrt(Math.max(0.05, 1 - ((z - 10) / 22) ** 2)), v = Math.abs(y - 9) / 3.4; if (Math.abs(lx) / w + v * v * 0.6 > 1 + (vn(x, y, z, 3, 5) - 0.5) * 0.25) continue; if (Math.hypot(lx, z - 19) < 2.8) continue; const g = vn(x, y, z, 4, 8); m.put(x, y, z, g > 0.56 || z < 3 ? jit(pick(SLIME, x, y, z), x, y, z, 0.1) : jit(shade(pick(st, x >> 1, z >> 1, 0), 0.9 + g * 0.3), x, y, z, 0.05)); }
  drape(m, 12, 13, 16, 13, 18, 13, (u) => (u < 0.4 ? RAG[0] : u < 0.7 ? TEAL[1] : RAG[2]), 4, 1); rope(m, [7, 13, 21], [21, 13, 21], 4); for (const x of [9, 11, 18, 20]) { m.put(x, 13, 17, BONE[1]); m.put(x, 13, 16, BONE[2]); }
  m.cyl(12, 16, 0, 1, 2.6, col(st)); m.cyl(12, 16, 1, 1, 1.6, 0x18262a); m.put(12, 16, 1, 0x9c8040); skull(m, 18, 16, 0); return m;
}

/** 罠師の仕掛け：若木をたわめた撥ね罠に、獣が吊られたまま。根もとに歯の付いた鉄の罠と、剥いだ皮の枠。 */
function snare(state: 'yard' | 'set' | 'cut' | 'sprung' = 'yard'): VoxelModel {
  const m = new VoxelModel(38, 24, 36), b = col([0x4a4032, 0x40372b, 0x544a3a]);
  floor(m, 18, 13, 16, 9, wet, 14, 0.4); line(m, [[4, 10, 0], [4, 10, 12], [6, 10, 22], [11, 10, 30], [18, 10, 32], [23, 10, 29]], 0.9, b); for (const [x, z, dx] of [[5, 18, -4], [9, 28, -4], [15, 32, 2]] as const) m.beam([x, 10, z], [x + dx, 9, z + 4], 0.5, b);
  rope(m, [23, 10, 29], [23, 10, 21]); m.ell(23, 10, 15, 1.8, 1.8, 4, col([0x6a5640, 0x5c4a36])); m.ell(23, 11, 9.6, 1.4, 2, 1.6, 0x6a5640); m.put(23, 13, 9, 0x2a1a14); m.put(22, 10, 7, 0x6a5640); m.put(24, 10, 7, 0x6a5640); for (const k of [-1, 1]) { m.beam([23 + k, 10, 18], [23, 10, 22], 0.5, 0x5c4a36); m.beam([23 + k, 10, 12], [23 + k * 3, 11, 9], 0.5, 0x5c4a36); } m.put(23, 12, 13, 0x5a201a); m.put(23, 12, 14, 0x5a201a);
  pile(m, 28, 10, 5, 0.8);
  if (state === 'set' || state === 'yard') {
    // 獲物を吊った古い木の前にもう一つ輪がある。こちらだけがまだ掛かる。
    if (state === 'set') {
      m.beam([4, 11, 7], [28, 11, 6], 0.7, 0xd2c496);
      m.beam([6, 11, 7], [13, 14, 1], 0.5, 0x928472);
    }
    for (let a = 0; a < 20; a++) { const t = a * 0.314; m.put(16 + Math.cos(t) * 5, 18 + Math.sin(t) * 4, a % 2 ? 1 : 3, IRON[a % 3]); m.put(16 + Math.cos(t) * 5, 18 + Math.sin(t) * 4, 1, IRON[1]); } m.box(15, 17, 1, 17, 19, 1, IRON[2]);
    m.beam([21, 18, 1], [27, 18, 0], 0.5, col(IRON));
  } else if (state === 'cut') {
    m.beam([4, 11, 6], [7, 12, 1], 0.54, 0xc4baa9);
    m.beam([28, 10, 5], [26, 15, 0], 0.58, 0x968f7a);
    m.box(26, 9, 5, 30, 12, 6, col(RED));
  } else {
    // ワイヤーが切れずに跳ね上がった。木の股に輪が残り、餌の足元が濡れる。
    rope(m, [8, 10, 26], [14, 13, 22], 1);
    disc(m, [14, 14, 18], 4.2, [0, 1, 0], (_x, _y, r) => r > 0.71 ? 0xb4ac93 : 0);
    floor(m, 17, 15, 10, 5, col([0x3e1919, 0x502421]), 14, 0.72);
  }
  // 皮を張った枠
  for (const [a, c] of [[[31, 4, 0], [31, 4, 19]], [[37, 14, 0], [37, 14, 19]], [[31, 4, 18], [37, 14, 18]], [[31, 4, 5], [37, 14, 5]]] as [V3, V3][]) m.beam(a, c, 0.6, b); for (let i = 1; i < 10; i++) for (let z = 7; z < 17; z++) if (Math.hypot((i - 5) / 4, (z - 12) / 5) < 1) m.put(31 + i * 0.6, 4 + i, z, jit(Math.abs(i - 5) < 1 ? 0x5a4030 : 0x7a5c42, i, z, 0, 0.08)); return m;
}

/** 伏せた舟：架台に伏せて底を塗り直す途中。半分だけ黒い樹脂が塗られ、壺と刷毛が残る。 */
function keelup(): VoxelModel {
  const m = new VoxelModel(46, 24, 20), len = 40;
  for (const x of [10, 34]) { m.beam([x, 3, 0], [x, 8, 8], 0.7, bog); m.beam([x, 21, 0], [x, 16, 8], 0.7, bog); m.beam([x, 5, 6], [x, 19, 6], 0.7, bogY); }
  for (let x = 0; x <= len; x++) { const u = (x / len) * 2 - 1, W = Math.max(0.6, 7.4 * Math.pow(1 - Math.abs(u) ** 2.4, 0.6)); for (let y = -Math.ceil(W); y <= W; y++) for (let z = 0; z <= 8; z++) { const bot = 8 - (Math.abs(y) / W) ** 2.5 * 8; if (Math.abs(z - bot) > 1 && !(Math.abs(y) >= W - 1 && z <= bot)) continue; if (y > 2 && x > 24 && x < 29 && z < 6 && z > 2) continue; const tar = x + (hh(y, z, 0, 3) - 0.5) * 5 < 19; m.put(3 + x, 12 + y, 7 + z - Math.abs(u) ** 3 * 3, jit(tar ? pick([0x17150f, 0x1f1c15, 0x12110d], x, y, z) : shade(pick([0x6e6450, 0x625947, 0x7a705a], x >> 3, z, 1), z % 2 ? 0.7 : 1), x, y, z, 0.06)); } if (Math.abs(u) < 0.95) m.put(3 + x, 12, 16 - Math.abs(u) ** 3 * 3, BOG[x % 4]); }
  m.cyl(8, 21, 0, 4, 2.4, (x, y, z) => (Math.hypot(x - 8, y - 21) < 1.6 && z > 2 ? 0x0c0b09 : IRON[1])); m.beam([8, 21, 4], [12, 22, 8], 0.5, GREY[0]); floor(m, 9, 21, 5, 2.5, col([0x15130f, 0x201d17]), 3, 0.5); return m;
}

/** 蝋の切り株：灯を絶やすなと言われ、蝋燭を継ぎ足し続けた株。溶けた蝋が段になって地面まで流れている。 */
function waxstump(): VoxelModel {
  const m = new VoxelModel(28, 28, 21), c = 13.5, wax = col(WAX, 0.05);
  floor(m, c, c, 11, 11, (x, y, z) => (hh(x, y, z, 3) < 0.4 ? wax(x, y, z) : wet(x, y, z)), 15, 0.7);
  for (let z = 0; z < 9; z++) for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const a = Math.atan2(y - c, x - c), d = Math.hypot(x - c, y - c), r = 6.4 + Math.sin(a * 5) * 0.7 + Math.max(0, 3 - z) * 1.1; const run = z > 7 - hh(Math.round(a * 5), 0, 0, 7) * 10; if (d < r) m.put(x, y, z, z === 8 || (d > r - 1.2 && run) ? wax(x, y, z) : jit(shade(BARK[Math.abs(Math.round(a * 5)) % 4], 1.15), x, y, z, 0.08)); else if (run && d < r + 0.9) m.put(x, y, z, wax(x, y, z)); }
  for (let i = 0; i < 24; i++) { const a = i * 2.4, r = Math.sqrt(i) * 1.18, x = Math.round(c + Math.cos(a) * r), y = Math.round(c + Math.sin(a) * r), h = 2 + Math.round(hh(i, 0, 0, 8) * 6) - (i > 16 ? 1 : 0); m.box(x, y, 9, x, y, 9 + h, wax); if (h > 4) m.put(x + 1, y, 9, wax(x, y, 0)); m.put(x, y, 10 + h, i % 5 === 0 ? C.emberHot : 0x1c1814); }
  for (const [x, y, h] of [[4, 18, 3], [22, 20, 2], [21, 6, 4]] as const) { m.box(x, y, 0, x, y, h, wax); m.put(x, y, h + 1, 0x1c1814); m.cyl(x, y, 0, 0, 1.6, wax); } return m;
}

// 蝋引き職人の台。吊り具から降ろせない束が、火にあぶると槽へ抜け落ちる。
function waxChain(free: boolean) {
  const m = new VoxelModel(34, 27, 33), wax = col(WAX, 0.05);
  const bronze = col([0x956033, 0xb1874f, 0x765139]), iron = col([0x363236, 0x615342, 0x53473c]);
  floor(m, 16, 13, 15, 10, wet, 36, 0.5);
  for (const x of [4, 29]) {
    m.box(x - 1, 8, 0, x + 1, 12, 26, bog);
    m.box(x - 2, 7, 2, x + 2, 12, 4, iron);
    m.beam([x, 18, 1], [x, 12, 12], 1.2, bog);
    m.beam([x, 11, 14], [x < 10 ? 11 : 22, 10, 23], 1, bog);
  }
  m.box(1, 9, 23, 32, 11, 26, bogX);
  for (const x of [4, 16, 29]) {
    m.box(x - 1, 8, 22, x + 1, 12, 27, iron);
    m.put(x, 13, 25, 0xbe9151);
  }
  // 槽の銅縁と、こびりついた蝋。
  for (let z = 1; z < 9; z++) m.cyl(16, 14, z, z, 7 + z * 0.42, z === 8 ? bronze : iron);
  m.cyl(16, 14, 8, 8, 8.9, free ? col([0xa58255, 0xcda971, 0xd5bb89]) : wax);
  for (let i = 0; i < 4; i++) {
    const z = 21 - i * 4;
    if (free && i > 0) {
      const x = 11 + i * 2, y = 19 - i * 2;
      m.box(x - 2, y, 9, x + 2, y + 2, 9, iron);
      m.box(x - 1, y + 1, 9, x + 1, y + 1, 9, wax);
      continue;
    }
    for (let j = 0; j < 20; j++) {
      const a = j * Math.PI / 10, dx = Math.round(1.7 * Math.cos(a));
      m.put(16 + (i % 2 ? 0 : dx), 12 + (i % 2 ? dx : 0), z + Math.round(Math.sin(a) * 2.55), j < 8 ? 0x968574 : 0x2f2b2a);
    }
  }
  if (!free) {
    for (let x = 10; x <= 22; x++) {
      const top = 13 + Math.floor(hh(x, 0, 1) * 5);
      m.box(x, 11, 9, x, 15, top, wax);
      m.box(x, 16, 9, x, 16, top - 2, wax);
    }
    m.box(15, 17, 11, 18, 17, 14, bronze);
    m.box(16, 18, 12, 16, 18, 13, 0x201a14);
  }
  for (const x of [7, 10, 14, 15, 17, 23]) {
    const y = 14 + Math.round(Math.sqrt(102 - (x - 16) ** 2));
    m.box(x, y, 2 + Math.round(hh(x, y, 1) * 5), x, y, 8, wax);
  }
  return m;
}

/** 根に絡まれた柱：沈んだ堂の円柱を、上から下りた根が締め上げて傾けている。 */
function rootpillar(): VoxelModel {
  const m = new VoxelModel(24, 24, 40), st = [0x62665c, 0x585c53, 0x6d7166], P = (z: number): [number, number] => [10 + z * 0.09, 11 + z * 0.03];
  m.box(5, 6, 0, 16, 17, 2, (x, y, z) => (hh(x, y, z) < 0.4 ? slime(x, y, z) : dry(st, 1)(x, y, z)));
  for (let z = 3; z < 35; z++) { const [cx, cy] = P(z); if (z > 30 && z < 35) { m.box(cx - 5, cy - 5, z, cx + 5, cy + 5, z, (x, y, zz) => (hh(x >> 1, y >> 1, zz, 4) < 0.2 ? 0 : jit(pick(st, x >> 2, y >> 2, zz), x, y, zz, 0.06))); continue; } for (let y = Math.floor(cy - 5); y <= cy + 5; y++) for (let x = Math.floor(cx - 5); x <= cx + 5; x++) { const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx); if (d < 3.9 + (Math.round(a * 4) % 2 ? 0 : 0.4)) m.put(x, y, z, z % 9 === 3 ? shade(st[1], 0.6) : vn(x, y, z, 4, 2) > 0.62 ? slime(x, y, z) : jit(pick(st, Math.round(a * 2), z >> 3, 0), x, y, z, 0.06)); } }
  for (let i = 0; i < 5; i++) { const pts: V3[] = []; for (let k = 0; k <= 9; k++) { const z = 38 - k * 4.2, [cx, cy] = P(Math.max(0, z)), a = i * 1.26 + k * (i % 2 ? 0.42 : -0.34), r = k > 7 ? 5 + (k - 7) * 2.6 : 4.6; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.max(0, z)]); } line(m, pts, i % 2 ? 0.9 : 1.2, col([0x3a3226, 0x322b21, 0x443b2d])); }
  for (let i = 0; i < 12; i++) { const [cx, cy] = P(30), a = i * 0.53; for (let k = 0; k < 3 + hh(i, 1, 9) * 8; k++) m.put(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 31 - k, slime(i, k, 0)); } return m;
}

/** 舟の棺：くり抜いた舟に布で巻いた者を寝かせ、沈める前に止めた。目の所に銭が二枚。 */
function boatcoffin(): VoxelModel {
  const m = new VoxelModel(44, 22, 14);
  floor(m, 21, 11, 21, 10, water, 16, 0.95); hull(m, 3, 11, 1, 36, 6.6, 6, 0.06, 0.12);
  m.beam([10, 11, 5], [30, 11, 5], 2.4, (x, y, z) => (x % 5 === 0 ? ROPE[(y + z) & 1] : jit(pick(RAG, x >> 1, y, z), x, y, z, 0.06))); m.ell(33, 11, 5.6, 2.4, 2.2, 2.2, col(RAG)); m.put(33, 10, 8, 0x9c8040); m.put(33, 12, 8, 0x9c8040); m.beam([14, 11, 8], [26, 11, 8], 0.5, 0x6b5833); m.box(23, 9, 8, 23, 13, 8, 0x6b5833);
  for (const [x, y] of [[13, 7], [20, 14], [28, 8]] as const) { m.put(x, y, 7, 0x6a5a6a); m.put(x + 1, y, 7, 0x4a5236); } for (const x of [5, 38]) for (const y of [3, 19]) { pile(m, x, y, 11, 0.9); rope(m, [x, y, 9], [x + (x < 20 ? 5 : -5), 11, 7], 1); } return m;
}

/** 塩漬けの樽：箍（たが）の緩んだ樽から塩が吹き、床に白く広がる。いちばん奥の樽の蓋から、髪が出ている。 */
function saltcasks(): VoxelModel {
  const m = new VoxelModel(36, 26, 22), salt = col([0xb8bab4, 0xa8aaa4, 0xc8cac4], 0.05);
  const cask = (cx: number, cy: number, z0: number, h: number, open: number): void => { for (let z = 0; z < h; z++) { const r = 4.2 + Math.sin((z / (h - 1)) * Math.PI) * 0.9; for (let y = Math.floor(cy - 5); y <= cy + 5; y++) for (let x = Math.floor(cx - 5); x <= cx + 5; x++) { const d = Math.hypot(x - cx, y - cy); if (d > r) continue; const a = Math.round(Math.atan2(y - cy, x - cx) * 3); m.put(x, y, z0 + z, z === h - 1 && d < r - 1 ? (open ? salt(x, y, z) : bogX(x, y, z)) : z === 2 || z === h - 3 ? IRON[(a + 9) % 3] : hh(a, z >> 1, cx) < 0.18 ? salt(x, y, z) : shade(pick(BOG, a + 9, 0, 1), 1.3)); } } };
  cask(7, 7, 0, 12, 0); cask(18, 6, 0, 12, 1); cask(28, 8, 0, 12, 0); cask(12, 6, 12, 9, 0); mound(m, 17, 19, 12, 6, 4, salt, 4); m.ell(18, 6, 12, 2.8, 2.8, 2, salt);
  for (let x = 23; x < 34; x++) for (let y = 15; y < 26; y++) for (let z = 0; z < 10; z++) { const d = Math.hypot(y - 20.5, z - 4.6); if (d < 4.8 && (d > 3.6 || x > 32)) m.put(x, y, z, x === 25 || x === 31 ? IRON[z % 3] : shade(pick(BOG, Math.round(Math.atan2(z - 4.6, y - 20.5) * 3) + 9, 0, 2), 1.3)); else if (d <= 3.6 && z < 5) m.put(x, y, z, salt(x, y, z)); }
  for (let k = 0; k < 6; k++) { m.put(28 + (k & 1), 12 + (k > 1 ? 1 : 0), 12 - k, 0x2a211a); m.put(30, 12 + (k > 2 ? 1 : 0), 12 - k, 0x33281f); } return m;
}

// 鰻番の筌。流れに横腹を見せる編み籠と、内側にだけ開く返し口。
// 手前は綱を掛ける口。揚げた後には水が溜まり、ひっくり返すと口の縛りを解いた跡が残る。
function creel(state: 'tow' | 'beached' | 'drained') {
  const m = new VoxelModel(26, 43, 19), x = 12, z = 7;
  const rim = col([0xb9a46a, 0xb4935a, 0x907548]), reed = col([0x6b4e2a, 0x815e34, 0x9b7946]);
  const dry = state === 'drained';
  if (state !== 'tow') floor(m, x, 22, 12, 19, water, 4, dry ? 0.5 : 0.9);
  for (let i = 0; i < 30; i++) {
    const y = i + 4, k = i < 4 ? i * 1.08 + 3.2 : 7.68 - 0.005 * (i - 13) ** 2;
    const hoop = i % 7 === 0 || i === 29;
    for (let j = 0; j < 48; j++) {
      if (dry && j >= 8 && j <= 14 && i > 20) continue;
      const a = j * Math.PI / 24, r = k + ((i + (j >> 1)) % 2 ? 0.24 : -0.17);
      const u = x + r * Math.cos(a), v = z + 0.86 * r * Math.sin(a);
      if (hoop || j % 4 === 0 || i % 2) {
        const c = hoop ? rim : v < 4 ? bog : reed;
        m.put(u, y, v, c(j, i, Math.round(v)));
      }
    }
    if (!dry && i > 3 && i < 25) {
      const t = i * 0.47;
      m.ell(x + Math.sin(t) * 4, y, 7 - 2.4 * Math.cos(t), 2.12, 1.38, 2, slime);
      m.ell(10 - Math.sin(t) * 2.5, y, 6, 2.5, 1, 1.6, wet);
    }
  }
  if (!dry) {
    for (const u of [-1, 1]) rope(m, [x + u * 5, 32, z], [x, 40, z], 1);
    m.ell(x, 39, z, 2, 1.6, 2, col(RED));
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9;
      m.beam([x + 5.5 * Math.cos(a), 33, z + 4.8 * Math.sin(a)], [x + 2 * Math.cos(a), 27, z + 2 * Math.sin(a)], 0.55, reed);
    }
    if (state === 'beached') {
      // 引き上げるまで結び目の下に隠れていた包み。
      m.ell(x, 24, 14, 3.7, 4.3, 2, col(RAG));
      m.box(8, 23, 14, 16, 24, 16, bog);
      m.box(12, 20, 14, 12, 28, 17, rim);
    }
  } else {
    rope(m, [18, 31, z], [23, 38, 1], 1);
    m.ell(19, 39, 1, 3.2, 1.42, 1, col(RED));
    m.beam([6, 32, z], [2, 33, 0], 0.73, rim);
  }
  return m;
}

/** 水門の番小屋。窓は堤を向き、戸に絡めた鎖は窓の内側まで入っている。 */
function lockhouse(): VoxelModel {
  const m = new VoxelModel(42, 31, 34), iron = col(IRON), sill = dry(GREY);
  const pine = grain([0x7b5e42, 0x674f39, 0x726044], 'z'), mark = col(RAG), tar = col([0x161a16, 0x201b16]);
  // 粉を吹いた石の下は一度水をかぶった。手前の通い板は一枚だけ沈んでいる。
  floor(m, 17, 13, 17, 12, wet, 348);
  m.box(4, 4, 0, 28, 20, 6, (x, y, z) => z < 4 + hh(x, y, 19) * 3 ? slime(x, y, z) : sill(x, y, z));
  for (let i = 0; i < 3; i++) m.box(6, 21 + 2 * i, 0, 14, 22 + 2 * i, 5 - 2 * i, bogX);
  for (let x = 16; x <= 29; x += 3) m.box(x, 22, 0, x + 1, 27, x === 22 ? 0 : 2, bogY);
  for (const x of [4, 28]) for (const y of [4, 20]) pile(m, x, y, y === 4 ? 28 : 21, 1.6);
  m.box(5, 5, 7, 27, 19, 19, tar);
  for (let y = 4; y <= 20; y++) {
    const h = 26 - Math.floor((y - 4) * 0.44);
    m.box(4, y, 7, 28, y, h, (x, y, z) => y === 20 && x % 3 === 1 ? bog(x, y, z) : pine(x, y, z));
    for (const x of [4, 28]) m.put(x, y, 10, mark(x, y, 10));
  }
  for (const z of [7, 18]) m.box(3, 20, z, 29, 21, z + 1, z === 7 ? slime : bogX);
  m.box(7, 20, 7, 13, 21, 17, bog);
  m.box(16, 20, 10, 25, 21, 16, tar);
  for (const x of [18, 20, 23]) m.box(x, 22, 10, x, 22, 16, iron);
  m.box(15, 21, 9, 26, 25, 9, bogX);
  m.box(15, 21, 16, 26, 24, 17, bogX);
  m.beam([6, 22, 9], [15, 22, 13], 0.82, bogX);
  rope(m, [5, 23, 15], [19, 23, 13], 1.73, iron);
  m.box(11, 23, 10, 13, 24, 12, 0x9e7543); m.put(12, 24, 11, 0x201d16);
  // 覆いは斜めに重ねた割板。下を通る細い樋から水位標へ落ちる。
  for (let x = 1; x <= 31; x++) {
    const stop = x > 26 ? 22 + (x % 3) : 25 + (x % 2);
    for (let y = 1; y < stop; y++) {
      const z = 30 - Math.floor(y * 0.44);
      m.put(x, y, z - 1, bogY(x, y, z));
      m.put(x, y, z, x % 4 ? bogY(x >> 1, y, z) : y % 5 ? slime(x, y, z) : pine(x, y, z));
    }
  }
  for (const y of [3, 14]) m.box(2, y, 31 - Math.floor(y * 0.44), 30, y + 1, 31 - Math.floor(y * 0.44), bogX);
  m.box(2, 25, 18, 34, 26, 18, bogX);
  m.box(30, 23, 0, 31, 25, 18, bog);
  for (const [x, y] of [[34, 9], [38, 18]]) pile(m, x, y, 13, 1.4);
  m.box(32, 16, 0, 35, 17, 30, bog);
  for (let z = 4; z <= 28; z += 2) m.box(32, 18, z, z % 6 ? 33 : 35, 18, z, z === 10 ? col(RED) : mark);
  m.box(31, 15, 30, 36, 18, 31, bogX);
  rope(m, [34, 9, 11], [38, 18, 11], 3);
  return m;
}

// 引き上げた舟を店に。濡れた品は縁に干し、弓と杖だけを舟底から上げている。
function skiff(): VoxelModel {
  const m = new VoxelModel(50, 28, 31);
  const gunwale = grain(GREY, 'x'), cord = col(ROPE), tips = col(IRON), leather = col(BARK);
  for (const x of [11, 22, 35]) {
    m.box(x - 1, 4, 0, x + 1, 25, 2, bogY);
    m.beam([x, 6, 2], [x, 13, 7], 1.43, bog);
    m.beam([x, 23, 2], [x, 16, 7], 1.43, bog);
  }
  for (let x = 2; x <= 47; x++) {
    const curve = ((x - 24.5) / 23) ** 2;
    const width = Math.round(8.12 * (1 - curve)) + 1, rise = Math.round(5 * curve);
    m.box(x, 14 - width, 4 + rise, x, 14 + width, 5 + rise, bogX);
    for (const side of [-1, 1]) {
      const y = 14 + side * width;
      m.box(x, y, 4 + rise, x, y, 10 + rise, wet);
      m.box(x, y + side, 8 + rise, x, y + side, 10 + rise, bogX);
      m.put(x, y + side, 11 + rise, gunwale(x, y, 11 + rise));
    }
    if (x === 14 || x === 34) m.box(x - 1, 14 - width, 9, x + 1, 14 + width, 10, gunwale);
  }
  // 舷側に濡れた革を掛け、洗い終わった物だけを空いた枝へ。
  for (let x = 17; x <= 26; x++) {
    const y = x % 4 === 1 ? 25 : 24;
    m.box(x, y, 5 + x % 3, x, y, 12, leather);
    m.box(x, 18 + x % 2, 11, x, y, 12, leather);
  }
  for (const x of [11, 37]) {
    m.box(x, 10, 6, x + 1, 11, 25, bog);
    m.box(x - 1, 9, 20, x + 2, 12, 21, cord);
  }
  rope(m, [11, 10, 24], [37, 10, 23], 2.7, cord);
  for (let x = 25; x < 36; x++) {
    const z = 21.6 + (x - 25) * 0.1;
    m.box(x, 10, z - 4 - x % 2, x, 11, z, col(x % 4 === 2 ? RAG : TEAL));
  }
  // 一張りは張った状態で、もう一張りは弦を外して並べる。
  for (const x of [14, 18]) {
    line(m, [[x, 13, 10], [x + 2, 14, 13], [x + 3, 14, 18], [x + 2, 14, 23], [x, 13, 26]], 0.68, reed);
    if (x === 14) m.beam([x, 13, 10], [x, 13, 26], 0.48, col(RAG));
    m.box(x + 3, 14, 17, x + 3, 14, 19, leather);
  }
  for (let i = 0; i < 3; i++) {
    const x = 29 + i * 3, h = 27 - i % 2 * 3;
    m.beam([x + 6, 16, 7], [x - 6, 9, h], 0.74, bog);
    m.beam([x - 6, 9, h], [x - 7, 8, h + 2], 0.78, i ? tips : col(BONE));
  }
  m.box(4, 15, 0, 6, 17, 16, bog);
  for (const y of [13, 15, 17]) rope(m, [5, y, 12], [11, 10, 17], 2, cord);
  return m;
}

const MAKE: Record<number, () => VoxelModel> = {
  [M.lockhouse]: lockhouse, [M.skiff]: skiff,
  [M.creel]: () => creel('tow'), [M.beached]: () => creel('beached'), [M.drained]: () => creel('drained'),
  [M.brine]: () => saltpan('hot'), [M.dry]: () => saltpan('empty'), [M.valve]: () => valve(false), [M.sluiced]: () => valve(true),
  [M.waxChain]: () => waxChain(false), [M.melted]: () => waxChain(true),
  [M.wire]: () => snare('set'), [M.cutSnare]: () => snare('cut'), [M.sprung]: () => snare('sprung'),
  [M.boathouse]: boathouse, [M.eelpots]: eelpots, [M.reeds]: reeds, [M.duckboard]: duckboard, [M.sunkboat]: sunkboat, [M.signpost]: signpost, [M.ragtree]: ragtree, [M.kiln]: kiln, [M.mushlog]: mushlog, [M.bogstakes]: bogstakes,
  [M.nets]: nets, [M.stiltroot]: stiltroot, [M.peat]: peat, [M.lamppole]: lamppole, [M.sluice]: sluice, [M.saltpan]: saltpan, [M.holestone]: holestone, [M.snare]: snare, [M.keelup]: keelup, [M.waxstump]: waxstump,
  [M.rootpillar]: rootpillar, [M.boatcoffin]: boatcoffin, [M.saltcasks]: saltcasks, [M.stilthouse]: () => stilthouse(0), [M.stilthouse2]: () => stilthouse(1),
};
export function marshset(v: number): VoxelModel {
  const f = MAKE[v]; if (!f) throw new Error(`marshset:${v} の形がない`);
  return quiet(f());
}
