// 土地ごとの家と、名の由来になる大きな物。どの土地も同じ家を並べると、名を隠した時にどこの集落か分からない。
// 農地は戸を打ち付けた家と編み垣、沼は杭の上の家、高地は石を積んで灰に埋もれた家にする。
import { VoxelModel, hh, jit, pick, shade, mix, vn, col, grain, mound, floor, water, rock, dry, wheel, BOG, SLIME, REED, IRON, WOOD, GREY, DARK, SLATE, ASHY, BURNT, PALE, ROPE, CLAY } from './parts';
import { buildModel } from '../models';

const nail = col(IRON), bog = grain(BOG, 'z'), bogX = grain(BOG, 'x'), bogY = grain(BOG, 'y');

/** 戸か窓を暗く抜き、白木の板を横に打ち付ける。家の南の面 y の外へ板が浮く。 */
function boardUp(m: VoxelModel, x0: number, x1: number, y: number, z0: number, z1: number): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) m.put(x, y, z, 0x15120f);
  // 斜めの板は、この粗さでは段々に崩れて瓦礫に見える。水平の板を、長さを変えて重ねる。
  for (let z = z0 + 1, i = 0; z < z1; z += 3, i++) for (let x = x0 - 2 - (i & 1); x <= x1 + 2 - (i % 3 === 1 ? 1 : 0); x++) for (const k of [0, 1]) m.put(x, y + 1, z + k, x === x0 - 1 || x === x1 + 1 ? nail(x, 0, z) : shade(pick([0xa08a68, 0x947f5e, 0xab9572], x >> 2, i, 1), k ? 1.05 : 0.8));
}
/** 戸を打ち付けた家：戸も窓も板で塞ぎ、戸の前に荷を積んで押さえてある。壁は板が読めるよう、煤けた漆喰だけにする。 */
export function shuthouse(v: number): VoxelModel {
  const m = buildModel('house', v), [x0, x1, y, top] = v ? [5, 23, 21, 9] : [4, 25, 19, 10], daub = [0x4c453a, 0x453f35, 0x524a3f];
  for (let x = 0; x < m.w; x++) for (let z = 0; z < top; z++) for (let q = y + 1; q < m.d; q++) if (z < top - 2) m.put(x, q, z, 0);
  for (let x = x0; x <= x1; x++) for (let z = 0; z <= top; z++) m.put(x, y, z, z < 2 ? dry(PALE, 7)(x, 0, z) : x === x0 || x === x1 || z === top ? grain(DARK, 'z')(x, y, z) : jit(shade(pick(daub, x >> 2, z >> 2, v), vn(x, z, 0, 4, 9) > 0.6 ? 0.8 : 1), x, y, z, 0.05));
  const d = v ? 12 : 11; boardUp(m, d, d + 5, y, 0, 9); boardUp(m, x0 + 3, x0 + 4, y, 3, 8); boardUp(m, x1 - 4, x1 - 3, y, 3, 8);
  m.box(d + 6, y + 1, 0, d + 9, y + 3, 2, grain(WOOD, 'x')); m.box(d + 6, y + 1, 3, d + 8, y + 2, 4, grain(GREY, 'x', 2)); m.beam([d + 1, y + 4, 0], [d + 2, y + 2, 6], 0.6, grain(DARK, 'z'));
  return m;
}
/** 編み垣の囲いの一切れ：杭に柴を編み、上に羊毛が絡んでいる。 */
export function hurdle(): VoxelModel {
  const m = new VoxelModel(30, 5, 13), wattle = col([0x6d5a40, 0x5e4d37, 0x7a6749], 0.12);
  for (let i = 0; i < 6; i++) m.beam([2 + i * 5.2, 2, 0], [2 + i * 5.2 + (hh(i, 1, 1) - 0.5), 2, 11 + hh(i, 0, 0) * 1.6], 0.7, grain(WOOD, 'z', i));
  for (let z = 1; z < 10; z++) for (let x = 0; x < 30; x++) { if (z > 7 && hh(x >> 3, z, 0) < 0.3) continue; const w = Math.sin((x / 5.2) * Math.PI + (z & 1) * Math.PI); m.put(x, 2 + Math.round(w * 0.9), z, shade(wattle(x >> 1, z, 0), z & 1 ? 0.82 : 1.08)); }
  for (const [x, z] of [[8, 9], [19, 7], [20, 8], [26, 9]] as const) { m.put(x, 3, z, 0xa09a88); m.put(x + 1, 3, z - 1, 0x8e8878); }
  return m;
}
/**
 * 杭の上の家。床は人の胸の高さにあり、下に黒い水が見える。南に張り出した縁へ梯子が掛かる。
 * 0 は葦の屋根を深く垂らした家、1 は背の高い板壁の家で、煙出しと干した網を持つ。
 */
export function stilthouse(v: number): VoxelModel {
  const W = v ? 34 : 42, D = 40, F = 9, m = new VoxelModel(W, D, v ? 46 : 40), cx = (W - 1) / 2, hx0 = v ? 6 : 5, hx1 = W - 1 - hx0, hy0 = 5, hy1 = 25, wall = v ? 15 : 8;
  floor(m, cx, 19, W / 2, 19, water, 3 + v);
  for (const x of [3, Math.round(cx), W - 4]) for (const y of [4, 16, 33]) m.beam([x + (hh(x, y, 1) - 0.5) * 2, y, 0], [x, y, F], 1.2, (a, b, z) => (z < 4 + hh(a, b, 0, 4) * 2 ? pick(SLIME, a, b, z) : bog(a, b, z)));
  for (const y of [4, 33]) m.beam([5, y, 1], [W - 6, y, F - 1], 0.5, bogX);
  for (let y = 2; y < 36; y++) for (let x = 1; x < W - 1; x++) { if (y > 27 && hh(x >> 1, 0, 0, 7) < 0.1) continue; m.put(x, y, F, shade(bogY(x >> 1, y, 0), x & 1 ? 1.25 : 1.05)); m.put(x, y, F - 1, bogX(x, y, 1)); }
  // 壁：縦の板。すき間に苔。
  const top = F + wall, dx = Math.round(cx) - 2;
  for (let z = F + 1; z <= top; z++) for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++) {
    if (x !== hx0 && x !== hx1 && y !== hy0 && y !== hy1) continue;
    if (y === hy1 && x >= dx && x <= dx + 4 && z < F + 8) { m.put(x, y - 1, z, 0x14120f); continue; }
    const u = x === hx0 || x === hx1 ? y : x, corner = (x === hx0 || x === hx1) && (y === hy0 || y === hy1);
    m.put(x, y, z, corner ? shade(bog(x, y, z), 0.8) : u % 3 === 0 ? shade(pick(GREY, u, 0, 0), 0.55) : vn(x + y, z, 0, 4, 5) > 0.72 ? mix(pick(GREY, u, z >> 2, 0), SLIME[1], 0.5) : jit(pick(GREY, u >> 1, z >> 3, v), x, y, z, 0.07));
  }
  // 灯の漏れる窓と、戸の上の庇。
  for (const x of [hx0 + 4, hx1 - 5]) for (let z = F + 4; z < F + 7; z++) for (let i = 0; i < 2; i++) m.put(x + i, hy1, z, i ? 0x8a6a34 : 0x6a4e28);
  // 屋根：棟は東西。葦を段に葺き、軒を深く垂らす。
  const cy = (hy0 + hy1) / 2, slope = v ? 1.25 : 1, over = v ? 2 : 4, peak = top + Math.round((cy - hy0 + over) * slope) - Math.round(over * slope) + 1;
  for (let x = hx0 - (v ? 2 : 4); x <= hx1 + (v ? 2 : 4); x++) for (let y = hy0 - over; y <= hy1 + over; y++) {
    const k = Math.abs(y - cy), droop = v ? 0 : Math.round(Math.max(0, Math.abs(x - cx) - (hx1 - hx0) / 2 + 4) * 0.7), z = peak - Math.round(k * slope) - droop; if (x < 0 || x >= W || y < 0) continue;
    const c0 = jit(shade(pick([0x6f7048, 0x646740, 0x7a7a50, 0x5a5d3a], x * 2, y >> 2, 1), ((peak - z) % 5 === 4 ? 0.6 : 0.8) + 0.18 * hh(x, y >> 2, 1)), x, y, z, 0.06), c = vn(x, y, v, 5, 4) > 0.56 ? mix(c0, SLIME[0], 0.62) : c0;
    for (let t = 0; t < 3; t++) if (z - t > F) m.put(x, y, z - t, t ? shade(c, 0.68) : c); if (k > (hy1 - hy0) / 2 + over - 2 && hh(x, y, 2) < 0.55) m.put(x, y, z - 3, shade(c, 0.72));
  }
  for (let y = hy0; y <= hy1; y++) for (let z = top; z < peak - Math.abs(y - cy) * slope - 1; z++) for (const x of [hx0, hx1]) m.put(x, y, z, bog(x, y, z));
  for (let x = Math.max(0, hx0 - 3); x <= Math.min(W - 1, hx1 + 3); x++) m.put(x, Math.round(cy), peak + (v ? 1 : Math.abs(x - cx) > 14 ? -2 : 1), x % 4 ? shade(REED[0], 0.8) : BOG[1]);
  // 縁の手すりと梯子、軒に吊るした物。
  for (const x of [2, W - 3]) { m.beam([x, 27, F], [x, 27, F + 6], 0.5, bog); m.beam([x, 35, F], [x, 35, F + 6], 0.5, bog); m.beam([x, 27, F + 6], [x, 35, F + 5], 0.5, bogY); }
  const lx = Math.round(cx) + 5; for (const x of [lx, lx + 4]) m.beam([x, 39, 0], [x, 35, F + 3], 0.6, grain(GREY, 'z')); for (let i = 1; i < 5; i++) m.beam([lx, 39 - i * 0.7, i * 2.1], [lx + 4, 39 - i * 0.7, i * 2.1], 0.5, grain(GREY, 'x'));
  if (v) { m.box(8, 9, peak - 9, 10, 11, peak + 3, dry(SLATE, 2)); for (let i = 0; i < 12; i++) for (let z = 0; z < 9 - Math.abs(i - 6) * 0.6; z++) if ((i + z) % 2 === 0) m.put(W - 2, 27 + Math.floor(i * 0.66), F + 6 - z, 0x5a5e52); }
  else for (const x of [9, 12, 30, 33]) { const l = 4 + Math.floor(hh(x, 0, 0) * 3); for (let z = 0; z < l; z++) m.put(x, hy1 + 3, top - 4 - z, z < 1 ? ROPE[0] : 0x23292a); }
  return m;
}
/**
 * 沼と森の湿った木。農地の丸い紅葉と、色でも形でも取り違えないようにする。
 * 0 は垂れた枝が幕になる柳、1 は幹の分かれた榛（はん）の木で、段に分かれた暗い葉から苔が下がる。
 */
export function bogtree(v: number): VoxelModel {
  const W = 28, m = new VoxelModel(W, W, v ? 38 : 34), c = 13.5, bark = col([0x2e2a23, 0x37322a, 0x28251f], 0.08), moss = [0x5d6748, 0x525c40, 0x687250], leaf = v ? [0x2f3c28, 0x36442c, 0x283423, 0x3e4a30] : [0x4c5534, 0x434c2f, 0x565f3a, 0x3b442a];
  if (!v) {
    m.beam([c, c, 0], [c - 1.5, c + 1, 12], 2, bark); m.beam([c - 1.5, c + 1, 12], [c + 1.5, c, 24], 1.4, bark);
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4, r = 3 + Math.sqrt((i + 0.5) / 46) * 9.6, x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, z1 = 32 - (r / 12) ** 2 * 9 - hh(i, 0, 0, 3) * 2, z0 = Math.max(3, z1 - 7 - (r / 12) * 13 * (0.6 + hh(i, 1, 0, 3) * 0.6));
      for (let z = Math.round(z1); z > z0; z--) { const t = (z1 - z) / (z1 - z0), wx = Math.round(x + Math.cos(a) * t * 1.2), wy = Math.round(y + Math.sin(a) * t * 1.2), q = jit(shade(pick(leaf, i, z >> 2, 0), 1.12 - t * 0.5), wx, wy, z, 0.08); m.put(wx, wy, z, q); if (t < 0.55) m.put(wx + 1, wy, z, shade(q, 0.86)); if (t < 0.3) { m.put(wx, wy + 1, z, shade(q, 0.92)); m.put(wx - 1, wy, z, q); } }
      if (i % 5 === 0) m.beam([c, c, 23], [x, y, z1 - 1], 0.6, bark);
    }
    return m;
  }
  for (const [dx, dy, h] of [[-5, 1, 30], [4, -3, 34], [3, 5, 25]] as const) {
    m.beam([c + dx * 0.15, c + dy * 0.15, 0], [c + dx * 0.7, c + dy * 0.7, h * 0.5], 1.4, bark); m.beam([c + dx * 0.7, c + dy * 0.7, h * 0.5], [c + dx * 1.1, c + dy * 1.1, h], 0.9, bark);
    for (const [t, r] of [[0.6, 5.6], [0.8, 6.4], [1, 4.4]] as const) {
      const x = c + dx * (0.7 + t * 0.4) + (hh(h, r, 1) - 0.5) * 4, y = c + dy * (0.7 + t * 0.4) + (hh(h, r, 2) - 0.5) * 4, z = h * t;
      m.ell(x, y, z, r, r, 1.7, (px, py, pz) => (vn(px, py, pz, 2, h) < 0.3 ? 0 : jit(shade(pick(leaf, px >> 1, py >> 1, pz), pz > z ? 1.2 : 0.75), px, py, pz, 0.1)));
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 7, qx = Math.round(x + Math.cos(a) * r * 0.8), qy = Math.round(y + Math.sin(a) * r * 0.8), l = 2 + hh(i, h, r * 9) * 5; for (let k = 0; k < l; k++) if (z - 1 - k > 1) m.put(qx, qy, z - 1 - k, shade(pick(moss, i, k, 0), 1 - k * 0.07)); }
    }
  }
  return m;
}
/** 灰に埋もれた家：屋根の上半分だけが灰から出ている。破れた所から引き上げた梯子がのぞく。 */
export function ashroof(): VoxelModel {
  const m = new VoxelModel(46, 40, 24), ash = col(ASHY, 0.05), cy = 19;
  mound(m, 23, 20, 22, 19, 9, ash, 5);
  for (let x = 6; x < 40; x++) for (let y = 5; y < 34; y++) {
    const z = 20 - Math.round(Math.abs(y - cy) * 1.05 + Math.max(0, 0.9 * Math.sin((x - 6) / 34 * Math.PI) * 1.4)), hole = x > 24 && x < 32 && y > cy + 1 && y < cy + 9; if (z < 3) continue;
    if (hole) { if (x % 3 === 0) m.put(x, y, z - 1, grain(BURNT, 'y')(x, y, z)); else for (let q = 0; q < z - 2; q++) m.put(x, y, q, 0x0f0e0e); continue; }
    const c = vn(x, y, 0, 4, 8) > 0.5 ? ash(x, y, z) : jit(shade(pick(SLATE, (x + ((y % 6 < 3 ? 1 : 0) * 2)) >> 2, Math.floor(y / 3), 1), y % 3 === 0 ? 0.62 : 0.95), x, y, z, 0.06); m.put(x, y, z, c); m.put(x, y, z - 1, shade(c, 0.6)); m.put(x, y, z - 2, shade(c, 0.5));
  }
  for (let y = 7; y < 32; y++) for (const x of [7, 38]) for (let z = 2; z < 18 - Math.abs(y - cy) * 1.05; z++) m.put(x, y, z, dry(PALE, 3)(x, y, z));
  m.box(12, 16, 10, 16, 20, 23, (x, y, z) => (z > 21 && x > 12 && x < 16 && y > 16 && y < 20 ? 0 : z > 20 ? shade(pick(BURNT, x, y, z), 1.2) : dry(SLATE, 6)(x, y, z)));
  // 屋根の上へ引き上げた梯子と、窓に並んだ土の人形。
  for (const d of [0, 3]) m.beam([26 + d, 37, 3], [27 + d, 20, 21], 0.6, grain(WOOD, 'y')); for (let i = 1; i < 6; i++) m.beam([26 + i * 0.2, 37 - i * 3, 3 + i * 3.1], [29.5 + i * 0.2, 37 - i * 3, 3 + i * 3.1], 0.5, grain(WOOD, 'x'));
  for (const [x, h] of [[11, 3], [15, 2], [19, 3]] as const) { m.box(x, 34, 5, x + 1, 35, 5 + h, col(CLAY)); m.put(x, 35, 6 + h, CLAY[2]); }
  return m;
}
/** 村じゅうのパンを焼いた大竈：積んだ石と粘土の丸屋根。口はまだ赤く、脇に靴が並ぶ。 */
export function greatoven(): VoxelModel {
  const m = new VoxelModel(44, 40, 38), cx = 21, cy = 17, st = dry([0x6a5a4c, 0x5d4f43, 0x776655, 0x514539], 5);
  floor(m, 22, 22, 21, 17, col(ASHY), 4, 0.6);
  for (let z = 0; z < 22; z++) for (let y = 0; y < 34; y++) for (let x = 2; x < 42; x++) {
    const dx = (x - cx) / 17, dy = (y - cy) / 14.5, d = Math.hypot(dx, dy), r = z < 8 ? 1 : Math.sqrt(Math.max(0, 1 - ((z - 8) / 14) ** 2)); if (d > r) continue;
    const mouth = y > cy + 4 && Math.abs(x - cx) < 6 && z > 3 && z < 13 - ((x - cx) / 6) ** 2 * 4;
    if (mouth) { if (y < cy + 7) m.put(x, y, z, z < 6 ? (hh(x, y, z) < 0.45 ? 0xd8742c : 0x8a3218) : z < 8 ? 0x4a1c12 : 0x1a100d); continue; }
    if (d < r - 0.28 && z < 20) continue;
    m.put(x, y, z, z < 8 ? st(x, y, z) : jit(shade(pick(CLAY, x >> 2, y >> 2, z >> 2), Math.abs(x - cx) < 9 && y > cy + 6 ? 0.55 : 0.92), x, y, z, 0.08));
  }
  m.box(cx - 4, 5, 18, cx + 4, 11, 36, (x, y, z) => (x > cx - 3 && x < cx + 3 && y > 6 && y < 10 && z > 33 ? 0 : z > 32 ? BURNT[(x + y) & 3] : st(x, y, z)));
  for (let x = 9; x < 34; x++) for (let y = 31; y < 35; y++) for (let z = 0; z < 4; z++) m.put(x, y, z, z === 3 ? pick(SLATE, x >> 2, y, 0) : st(x, y, z));
  for (let i = 0; i < 6; i++) { const h = 3 - (i >> 1); m.box(10 + i * 4, 36, 0, 10 + i * 4, 38 - (i >> 2), 0, 0x33271e); if (h > 1 && i < 5) m.put(10 + i * 4, 36, 1, 0x3f3024); }
  m.beam([37, 30, 0], [31, 22, 20], 0.6, grain(WOOD, 'z')); m.box(36, 29, 0, 39, 31, 1, col(WOOD)); return m;
}
/**
 * 坑夫の石積みの家。壁は平たい石を積み、芝と石板の低い屋根が地面の近くまで下りる。風に向けて尻を丸める。
 * 0 は長い飯場、1 は坑木で前庇を支えた一人の小屋。
 */
export function minehouse(v: number): VoxelModel {
  const W = v ? 32 : 46, D = 34, m = new VoxelModel(W, D, v ? 26 : 23), cx = (W - 1) / 2, cy = 15, st = dry(SLATE, 4 + v), hy = 9.5, hx = W / 2 - 3, H = 8;
  const inside = (x: number, y: number, k: number): boolean => { const ax = Math.max(0, Math.abs(x - cx) - (hx - 7)), ay = Math.abs(y - cy); return (ax / (7 - k)) ** 2.4 + (ay / (hy + 1 - k)) ** 2.4 <= 1; };
  for (let z = 0; z <= H; z++) for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (inside(x, y, 0) && !inside(x, y, 2.4)) { const door = y > cy && Math.abs(x - cx) < 2.6 && z < 7; if (!door) m.put(x, y, z, st(x, y, z)); else if (!inside(x, y, 1.4)) continue; else m.put(x, y, z, grain(DARK, 'z')(x, y, z)); }
  for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) if (inside(x, y, -1)) {
    const ax = Math.max(0, Math.abs(x - cx) - (hx - 7)), z = H + 1 + Math.round(Math.max(0, 11 - Math.max(Math.abs(y - cy), ax * 1.35)) * (v ? 1.15 : 0.92)), turf = vn(x, y, v, 5, 6) > 0.5;
    const c = turf ? jit(pick([0x54573a, 0x484c34, 0x616044], x, y, z), x, y, z, 0.1) : jit(shade(pick(SLATE, (x + ((y >> 2) & 1) * 2) >> 2, y >> 2, 2), y % 4 === 0 ? 0.6 : 0.98), x, y, z, 0.05); for (let t = 0; t < 3; t++) m.put(x, y, z - t, shade(c, 1 - t * 0.2));
  }
  // 屋根を押さえる石と縄。
  for (let i = 0; i < (v ? 3 : 5); i++) { const x = Math.round(cx - hx + 6 + i * ((hx * 2 - 12) / (v ? 2 : 4))); for (let y = 4; y < 27; y++) { const z = H + 2 + Math.round(Math.max(0, 11 - Math.abs(y - cy)) * (v ? 1.15 : 0.92)); m.put(x, y, z, ROPE[y & 1]); } rock(m, x, 26, 9, 1.8, 1.6, 1.8, SLATE, i); rock(m, x, 4, 9, 1.8, 1.6, 1.8, SLATE, i + 3); }
  // 坑木の前庇と、戸口の道具。
  const p0 = cx - (v ? 8 : 6), p1 = cx + (v ? 8 : 6); for (const x of [p0, p1]) m.beam([x, 31, 0], [x, 30, 9], 1.1, grain(WOOD, 'z')); m.beam([p0 - 1, 30, 10], [p1 + 1, 30, 10], 1, grain(WOOD, 'x'));
  for (let x = Math.round(p0) - 1; x <= p1 + 1; x++) for (let y = 25; y < 32; y++) if (hh(x >> 2, 0, v) > 0.12) m.put(x, y, 12 - Math.round((y - 25) * 0.25), shade(grain(GREY, 'y')(x, y, 0), x % 4 === 0 ? 0.6 : 1));
  m.box(cx + 2, 29, 5, cx + 3, 30, 7, 0xd49a4a); m.put(cx + 2, 29, 8, IRON[0]);
  if (v) { wheel(m, [4, 30, 5], 5, [0, 1, 0.2]); rock(m, 27, 28, 1, 3.4, 2.8, 2.6, SLATE, 9); } else { for (let i = 0; i < 4; i++) m.beam([33 + i * 2.4, 32, 0], [33 + i * 2.2, 26.5, 9], 0.5, grain(WOOD, 'z', i)); m.beam([6, 30, 0], [9, 27, 9], 0.5, grain(WOOD, 'z')); m.box(7, 26, 8, 12, 27, 9, col(IRON)); for (const c of [[4, 29, 0], [7, 31, 0]] as const) rock(m, c[0], c[1], 1.4, 2.6, 2.2, 2.2, SLATE, 4); }
  return m;
}
