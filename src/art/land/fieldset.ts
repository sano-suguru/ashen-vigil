// 農地と古戦場の小物。形は番号（world/land/fieldset.ts）ごとに一つ。
// 刈り入れの途中で人がいなくなった畑の物と、その畑を踏んで過ぎた戦の残り物。藁の黄・褪せた旗の赤と青・錆を、この土地の色にする。
import { shuthouse, hurdle } from './homes';
import { FIELDSET as F } from '../../world/land/fieldset';
import { C, VoxelModel, hh, jit, pick, shade, mix, vn, col, grain, line, rope, disc, wheel, drape, sheaf, mound, floor, skull, rock, dry, cover, STRAW, STRAW_NEW, RED, BLUE, CREAM, GREY, WOOD, DARK, BARK, TURF, SOIL, CLAY, RUST, BONE, IRON, ROPE, PALE, quiet, type V3 } from './parts';

const wood = grain(WOOD, 'z'), grey = grain(GREY, 'x'), dark = grain(DARK, 'z'), iron = (x: number, y: number, z: number): number => jit(vn(x, y, z, 3, 21) > 0.7 ? pick(RUST, x, y, z) : pick(IRON, x >> 1, y >> 1, z), x, y, z, 0.08), soil = col(SOIL), strawOn = col(STRAW, 0.14);

/** 干し草の掛け木：両端の三つ又に渡した棹へ草を掛けて干す。片側は半ばで取り込むのをやめ、棹がむき出し。 */
function hayrack(): VoxelModel {
  const m = new VoxelModel(34, 15, 21);
  floor(m, 17, 7, 16, 7, strawOn, 1, 0.3);
  for (const x of [3, 17, 30]) { m.beam([x, 1, 0], [x, 9, 18], 0.8, wood); m.beam([x, 13, 0], [x, 5, 18], 0.8, wood); }
  m.beam([0, 7, 16], [33, 7, 16], 0.8, grain(GREY, 'x')); for (const [y, z] of [[3, 7], [11, 7]] as const) m.beam([1, y, z], [32, y, z], 0.5, grain(GREY, 'x', 2));
  for (let x = 1; x < 33; x++) {
    if (x > 19 && x < 27) { if (hh(x, 0, 0, 3) < 0.4) for (let z = 13; z < 17; z++) m.put(x, 8, z, pick(STRAW, x, 0, z)); continue; }
    const end = 3 + Math.floor(hh(x, 1, 0, 4) * 4), thick = 1.4 + hh(x >> 2, 2, 0, 4);
    for (let z = end; z <= 18; z++) for (const k of [-1, 1]) {
      const y0 = 7 + k * (18 - z) * 0.36;
      for (let j = 0; j <= thick * (z > 15 ? 0.6 : 1); j++) { const y = Math.round(y0 + k * j); m.put(x, y, z, jit(shade(pick(z < end + 3 ? STRAW_NEW : STRAW, x, 0, k + 1), 0.8 + 0.35 * hh(x, z >> 2, k + 1, 5)), x, y, z, 0.07)); }
    }
  }
  return m;
}

/** 藁塚：芯の杭に藁を積んだ塚。片側を切り取ったまま、差した藁切り鎌の下から長靴が二本出ている。 */
function haystack(): VoxelModel {
  const m = new VoxelModel(28, 28, 30), cx = 14, cy = 13;
  floor(m, cx, cy, 14, 14, strawOn, 2, 0.45);
  for (let z = 0; z <= 25; z++) {
    const r = z < 9 ? 9.6 + z * 0.16 : 11 * Math.pow(1 - (z - 9) / 18, 0.72), skew = z * 0.08;
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
      const d = Math.hypot(x - cx - skew, y - cy), a = Math.atan2(y - cy, x - cx);
      if (d > r + (hh(Math.round(a * 9), z >> 1, 0, 6) - 0.5) * 1.2) continue;
      if (y - cy > 4.5 && z < 17 && x > 6) continue; // 切り取った面
      const cut = y - cy > 3.4 && z < 17, band = (z + Math.round(a * 2)) % 4 === 0;
      m.put(x, y, z, jit(shade(pick(cut ? STRAW_NEW : STRAW, Math.round(a * 14), cut ? z >> 1 : 0, z >> 2), cut ? 0.86 + 0.2 * (z & 1) : band ? 0.76 : 0.98), x, y, z, 0.07));
    }
  }
  m.box(16, 13, 24, 16, 13, 29, wood);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; rope(m, [16, 13, 26], [15 + Math.cos(a) * 11.6, 13 + Math.sin(a) * 11.6, 7], -3); rock(m, 15 + Math.cos(a) * 11.4, 13 + Math.sin(a) * 11.4, 6, 1.2, 1.2, 1.6, C.stone, i); }
  for (const x of [11, 14]) { m.box(x, 17, 0, x + 1, 22, 1, col([0x33261d, 0x3c2d22])); m.box(x, 22, 0, x + 1, 23, 3, col([0x2a1f18, 0x33261d])); m.put(x, 18, 1, BLUE[0]); }
  line(m, [[21, 18, 8], [22, 21, 15]], 0.5, wood); m.box(20, 17, 6, 22, 18, 8, iron);
  return m;
}

/** 壊れた案山子：死んだ兵の陣羽織と鉄帽子を着せてある。片腕は折れて垂れ、肩に鴉が一羽。 */
function scarecrow(): VoxelModel {
  const m = new VoxelModel(30, 12, 30);
  floor(m, 14, 6, 6, 5, soil, 3); floor(m, 14, 7, 8, 5, strawOn, 4, 0.35);
  m.beam([14, 6, 0], [15.5, 5, 25], 0.9, wood); m.beam([2, 6, 18], [16, 5, 20], 0.7, wood); m.beam([18, 5, 20], [26, 7, 14], 0.7, wood);
  for (let z = 6; z <= 20; z++) { const w = z > 17 ? 3 : 2.4 + (17 - z) * 0.14; for (let x = Math.floor(15 - w); x <= 15 + w; x++) for (const y of [4, 5, 6, 7]) { if (z < 10 && hh(x, y > 5 ? 1 : 0, 0, 7) < (10 - z) * 0.2) continue; if (y > 4 && y < 7 && x > 14 - w && x < 14 + w && z > 7) { m.put(x, y, z, pick(STRAW, x, y, z)); continue; } m.put(x, y, z, jit(z === 12 ? 0x4a3426 : x > 15 ? RED[(z >> 2) % 3] : CREAM[(z >> 2) % 3], x, y, z, 0.09)); } }
  // 袖：張った腕からは破れて垂れ、折れた腕の側は肘で止まる
  for (let x = 5; x <= 12; x++) for (let k = 0; k < 3 + hh(x, 1, 0) * 5; k++) for (const y of [5, 6, 7]) if (k < 3 || y === 7) m.put(x, y, 20 - Math.round((12 - x) * 0.15) - k, jit(CREAM[(x >> 2) % 3], x, y, k, 0.09)); for (let i = 0; i < 6; i++) for (let k = 0; k < 4 + hh(i, 2, 0) * 3; k++) for (const y of [5, 6, 7]) if (k < 3 || y === 7) m.put(18 + i, y, 20 - Math.round(i * 0.75) - k, jit(RED[(i >> 1) % 3], i, y, k, 0.09));
  for (const [x, z] of [[1, 18], [0, 19], [1, 17], [2, 19], [3, 17], [26, 13], [27, 14], [27, 12], [26, 12]] as const) { m.put(x, 6, z, STRAW_NEW[x % 3]); m.put(x, 7, z, STRAW[x % 5]); }
  m.ell(15.5, 5, 23.2, 2.4, 2.3, 2.6, col([0x9a8a66, 0x8c7c5a])); m.put(14, 7, 24, 0x1c1612); m.put(17, 7, 24, 0x1c1612); m.box(14, 7, 22, 17, 7, 22, 0x3b2a20); m.cyl(15.5, 5, 25, 25, 3.8, iron); m.ell(15.5, 5, 26.2, 2.4, 2.4, 2.2, iron);
  m.box(7, 5, 21, 9, 6, 22, 0x17161a); m.box(9, 5, 23, 10, 6, 24, 0x17161a); m.put(11, 6, 23, 0x8a7436); m.box(4, 5, 20, 6, 6, 20, 0x201f24); return m;
}

/** 立て組の麦束：六つ寄せて穂を上に立てた束と、組まれずに倒れた二つ。 */
function sheaves(): VoxelModel {
  const m = new VoxelModel(36, 24, 19);
  floor(m, 17, 11, 17, 11, strawOn, 5, 0.35);
  for (let i = 0; i < 4; i++) { const x = 5 + i * 7.4, j = (hh(i, 0, 0) - 0.5) * 2; if (i === 2) { sheaf(m, [x, 3, 0], [x + 1, 11, 14], 2.3, STRAW, STRAW_NEW, i * 9); continue; } sheaf(m, [x + j, 3.4, 0], [x, 11.4, 15], 2.3, STRAW, STRAW_NEW, i * 9); sheaf(m, [x - j, 16, 0], [x + 0.6, 8.6, 15], 2.3, STRAW, STRAW_NEW, i * 9 + 4); }
  sheaf(m, [14, 21, 1.8], [27, 18, 1.8], 2.2, STRAW, STRAW_NEW, 51); m.beam([31, 21, 0], [33, 13, 12], 0.5, wood); for (const k of [-1, 1]) m.beam([33, 13, 11], [33 + k * 1.6, 11, 16], 0.5, wood); return m;
}

/** 脱穀場：板で囲った土間に、打ちかけの藁と麦粒の山。殻竿が二本、放り出されて、土間の隅に黒い染み。 */
function threshing(): VoxelModel {
  const m = new VoxelModel(40, 32, 12);
  for (let y = 1; y < 31; y++) for (let x = 1; x < 39; x++) { const d = Math.hypot((x - 20) / 19, (y - 16) / 15); if (d < 1) m.put(x, y, 0, hh(x, y, 0, 8) < 0.2 ? pick(STRAW, x, y, 0) : Math.hypot(x - 29, y - 22) < 5 && hh(x, y, 0, 9) < 0.8 ? mix(CLAY[0], C.stain, 0.75) : jit(shade(pick(CLAY, x >> 1, y >> 1, 0), 0.96), x, y, 0, 0.05)); if (d < 1.05 && d > 0.94 && Math.atan2(y - 16, x - 20) < 2.4) m.put(x, y, 1, grey(x, y, 1)); if (d < 1.05 && d > 0.94 && (x + y) % 7 === 0) m.box(x, y, 0, x, y, 3, wood); }
  mound(m, 11, 11, 7, 6, 6, (x, y, z) => jit(pick([0x8c7644, 0x826d3e, 0x967f4c], x, y, z), x, y, z, 0.1), 2);
  for (let i = 0; i < 90; i++) { const x = 18 + hh(i, 1, 0, 3) * 15, y = 5 + hh(i, 2, 0, 3) * 13, l = 1 + hh(i, 3, 0, 3) * 3, a = hh(i, 4, 0, 3) * 3; m.beam([x, y, 1], [x + Math.cos(a) * l, y + Math.sin(a) * l, 1 + (i % 3 === 0 ? 1 : 0)], 0.5, () => pick(STRAW_NEW, i, 0, 0)); }
  m.beam([14, 27, 1], [28, 24, 1], 0.5, wood); m.beam([28, 24, 1], [33, 19, 1], 0.9, dark); m.beam([20, 7, 2], [7, 23, 1], 0.5, wood); m.beam([7, 23, 1], [12, 27, 1], 0.9, dark);
  // 箕（ふるい籠）と、立てかけた木の又鍬
  disc(m, [18, 23, 2], 3.4, [0.2, 0.3, 1], (u, v, d) => (d > 0.8 ? 0x7a6440 : (Math.round(u * 6) + Math.round(v * 6)) % 2 ? 0xa08a58 : 0x8a7648));
  m.beam([5, 4, 0], [9, 9, 11], 0.5, wood); for (const k of [-1, 0, 1]) m.beam([9 + k, 9 - k * 0.6, 9], [10 + k * 1.6, 10 - k, 11], 0.5, GREY[1]);
  return m;
}

/** 蜜蜂の籠：板屋根の下の棚に、藁を巻いて編んだ籠が三つ。一つは落ちて割れ、黒い巣が見える。 */
function skeps(trim?: 'wax' | 'thorns' | 'straw'): VoxelModel {
  const m = new VoxelModel(32, trim ? 22 : 18, trim ? 34 : 21);
  const skep = (cx: number, cy: number, z0: number): void => { for (let z = 0; z < 8; z++) { const r = z < 5 ? 3.4 : 3.4 * Math.sqrt(1 - ((z - 4) / 4.4) ** 2); m.cyl(cx, cy, z0 + z, z0 + z, r, (x, y) => jit(shade(pick(STRAW_NEW, Math.round(Math.atan2(y - cy, x - cx) * 3), z, 0), z & 1 ? 0.68 : 0.98), x, y, z, 0.05)); } m.put(cx, cy + 3, z0 + 1, 0x18120c); m.put(cx + 1, cy + 3, z0 + 1, 0x18120c); m.put(cx, cy, z0 + 8, STRAW[3]); };
  for (const x of [1, 30]) { m.box(x, 2, 0, x, 2, 18, dark); m.box(x, 12, 0, x, 12, 14, dark); m.beam([x, 2, 5], [x, 12, 5], 0.5, dark); }
  m.box(0, 3, 5, 31, 11, 5, grain(GREY, 'x')); m.box(15, 3, 0, 16, 4, 4, dark); m.box(15, 10, 0, 16, 11, 4, dark);
  skep(6, 7, 6); skep(15, 7, 6);
  // 板屋根（奥が高い）。右の端は落ちた。
  for (let x = 0; x < 25; x++) for (let y = 0; y < 15; y++) { if (x > 20 && hh(x, y >> 2, 0, 4) < 0.5) continue; const z = 19 - Math.round(y * 0.33); m.put(x, y, z, jit(shade(pick(C.shingle, x >> 1, y >> 2, 1), y % 4 === 0 ? 0.7 : 1.05), x, y, z, 0.07)); if (hh(x >> 1, y >> 1, 0, 6) < 0.2) m.put(x, y, z, pick(TURF, x, y, z)); }
  m.beam([25, 4, 17], [30, 12, 6], 0.5, grey);
  // 落ちて割れた籠
  for (let z = 0; z < 6; z++) for (let y = 9; y < 18; y++) for (let x = 19; x < 29; x++) { const d = Math.hypot(x - 24, (y - 13.5), (z - 1) * 1.1); if (d < 4.3 && d > 2.8 && !(x > 24 && z > 2)) m.put(x, y, z, jit(shade(pick(STRAW, x, y, 0), (x & 1) ? 0.7 : 1), x, y, z, 0.06)); }
  if (trim === 'wax') {
    // 巣板が張り出し、軒から蜜が垂れている。
    for (const x of [4, 12, 19]) {
      const len = x === 12 ? 9 : 5;
      for (let i = 0; i <= len; i++) for (let j = -3; j < 4; j++) {
        if (i * i + j * j * 3 > len * len) continue;
        const c = (j - Math.floor(i / 2)) % 3 === 0 && i % 2 === 0 ? 0x834616 : 0xeeb949;
        m.put(x + j, 14 + (i >> 2), 14 - i, jit(c, j, x, i, 0.085));
      }
      m.box(x, 16, 13 - len, x, 16, 15 - len, 0xffce65);
    }
  } else if (trim === 'thorns') {
    // 取り払おうとした者を刺した針を、軒に集めてある。
    for (let i = 0; i < 8; i++) {
      const x = 2 + 3 * i, h = 25 + (i % 2) * 7;
      const u = x + Math.round((i - 3) * 0.6);
      m.beam([x, 11, 14], [u, 17, h - 2], 0.99, 0x95867a);
      m.beam([u, 16, h - 5], [u, 17, h], 0.67, 0xe9e1ce);
      m.box(x, 12, 16, x, 16, 17, iron);
    }
    m.box(0, 14, 17, 24, 14, 18, dark);
    for (let x = 0; x <= 24; x++) m.put(x, 15, 18 + x % 2, 0xc7ae81);
  } else if (trim === 'straw') {
    for (const x of [6, 19]) {
      for (let i = 0; i < 21; i++) {
        const u = x + hh(i, 2, x) * 12 - 6, tone = i % 3 === 0 ? 0xc6a760 : i % 3 === 1 ? 0x95723c : 0xffdf97;
        m.beam([x, 15, 15], [u, 14 + i % 5, 23 + 9 * hh(i, x, 0)], 0.67, tone);
        m.beam([x, 15, 15], [u, 15 + i % 6, 3 + hh(i, x, 0) * 4], 0.75, tone);
      }
      m.box(x - 2, 12, 13, x + 2, 18, 16, dark);
      m.box(x - 2, 17, 15, x + 3, 19, 15, 0x822517);
      m.box(x - 1, 17, 10, x, 19, 15, 0xac3828);
    }
  }
  m.box(22, 13, 0, 25, 14, 3, (x, _y, z) => ((x + z) % 2 ? 0x2a1c10 : 0x4a3218)); floor(m, 24, 14, 6, 3, col([0x3a2814, 0x4a3418]), 3, 0.5);
  return m;
}

/** 盾の印：地の色と、金か白の一本。 */
const arms = (a: readonly number[], b: readonly number[], k: number) => (u: number, v: number, d: number): number => {
  if (d < 0.2) return IRON[2]; if (d > 0.88) return hh(Math.round(u * 9), Math.round(v * 9), k) < 0.4 ? RUST[1] : IRON[0];
  if (hh(Math.round(u * 5), Math.round(v * 5), k, 2) < 0.1) return 0x4a3a2a;
  const on = k % 3 === 0 ? Math.abs(u) < 0.2 || Math.abs(v) < 0.2 : k % 3 === 1 ? u * v > 0 : Math.abs(u - v) < 0.4; return jit(pick(on ? b : a, Math.round(u * 6), Math.round(v * 6), k), Math.round(u * 9), Math.round(v * 9), k, 0.07);
};

/** 盾の山：戦の後に剥いで積んだ盾と槍。真ん中に、折れて傾いだ軍旗。 */
function shields(): VoxelModel {
  const m = new VoxelModel(36, 28, 38), gold = [0x9a8040, 0x8a7238];
  floor(m, 18, 15, 17, 12, soil, 5, 0.7); mound(m, 18, 11, 12, 8, 5, soil, 5);
  // 剥いだ鎖帷子と革の上に、盾を立てかけて並べる。
  mound(m, 18, 11, 9, 6, 8, (x, y, z) => jit((x + y + z) % 2 ? 0x4a4c54 : 0x34363c, x, y, z, 0.1), 7);
  const put = (at: V3, r: number, n: V3, a: readonly number[], b: readonly number[], k: number): void => disc(m, at, r, n, arms(a, b, k), 0.75);
  put([26, 12, 6], 6, [1, 0.12, 0.1], BLUE, gold, 4); put([10, 9, 6], 6, [-1, 0.1, 0.1], [0x5a5030, 0x4c4428], gold, 3); put([20, 14, 12], 5.6, [0.1, 0.06, 1], BLUE, CREAM, 0);
  put([24, 19, 6], 6, [0.14, 1, 0.12], BLUE, CREAM, 1); put([12, 18.4, 6], 6.2, [-0.12, 1, 0.14], RED, CREAM, 3); put([18, 21, 4.6], 5, [0.04, 1, 0.1], CREAM, RED, 2);
  // 軍旗：竿は傾ぎ、裂けた布が垂れる。
  m.beam([17, 11, 6], [22, 8, 35], 0.8, wood); m.beam([22, 8, 33], [9, 11, 31], 0.6, wood); m.box(21, 7, 36, 23, 9, 36, 0x9c8040); m.put(22, 8, 37, 0x9c8040);
  drape(m, 9, 12, 21, 9, 31, 16, (u, t) => (Math.abs(u - 0.5) < 0.13 || Math.abs(t - 0.36) < 0.09 ? CREAM[0] : hh(Math.round(u * 6), Math.round(t * 6), 0, 3) < 0.05 ? 0 : RED[Math.round(u * 5) % 3]), 7, 1.2, 0.45);
  for (const [a, b] of [[[3, 14, 0], [13, 11, 19]], [[33, 10, 0], [24, 10, 21]], [[31, 5, 0], [22, 9, 17]]] as [V3, V3][]) { m.beam(a, b, 0.6, wood); m.box(b[0], b[1], b[2] + 1, b[0], b[1], b[2] + 3, IRON[2]); }
  m.ell(31, 21, 2, 2.6, 2.6, 2.6, iron); m.box(30, 23, 1, 32, 23, 2, 0x17161a); m.beam([2, 22, 1], [10, 25, 1], 0.5, col([0x6c6e76, 0x5e6068])); m.beam([4, 21, 1], [4, 25, 1], 0.5, 0x6b5833);
  return m;
}

/** 逆茂木：丸太に尖らせた杭を互い違いに貫いた馬防ぎ。先に、外套と兜が引っ掛かっている。 */
function spikes(): VoxelModel {
  const m = new VoxelModel(38, 20, 19);
  floor(m, 19, 10, 18, 8, soil, 4, 0.6);
  m.beam([1, 10, 7], [36, 10, 7], 1.7, grain([...BARK, ...DARK], 'x'));
  for (let i = 0; i < 12; i++) { const x = 3 + i * 2.9, k = i % 2 ? 1 : -1, h = 15 + hh(i, 0, 0, 5) * 2; if (i === 7) { m.beam([x, 10 - k * 8, 0], [x, 10 + k, 8], 0.8, wood); continue; } m.beam([x, 10 - k * 8, 0], [x + 0.6, 10 + k * 7, h], 0.85, grain(WOOD, 'z', i)); m.beam([x + 0.5, 10 + k * 6, h - 1.6], [x + 0.6, 10 + k * 7.4, h + 1], 0.5, 0xa08a68); }
  for (const x of [2, 19, 35]) for (let z = 5; z <= 9; z++) for (let y = 8; y <= 12; y++) if (y === 8 || y === 12 || z === 5 || z === 9) m.put(x, y, z, pick(ROPE, x, y, z));
  drape(m, 10, 16, 17, 17, 15, 10, () => BLUE[1], 4, 1); m.ell(26.5, 17, 17, 2, 2, 1.8, iron); floor(m, 13, 17, 5, 2.5, col([C.stain, 0x4a2622]), 5, 0.6);
  return m;
}

/** 馬の骨：鞍と馬衣を着けたまま倒れ、肋の間に槍が立つ。 */
function horsebones(): VoxelModel {
  const m = new VoxelModel(38, 22, 20), b = col(BONE, 0.06);
  floor(m, 19, 12, 17, 9, soil, 6, 0.7); floor(m, 18, 13, 9, 6, col(TURF), 7, 0.5);
  line(m, [[31, 8, 3], [27, 8, 7], [20, 7, 8], [13, 7, 7.4], [8, 8, 4], [3, 10, 1]], 0.8, b);
  for (let i = 0; i < 7; i++) { const x = 13.5 + i * 2.1, r = 6.4 - Math.abs(i - 3) * 0.5; for (const k of [-1, 1]) { if (k > 0 && i === 5) continue; line(m, [[x, 7, 8], [x, 7 + k * r * 0.7, 7], [x + 0.4, 7 + k * r, 3.6], [x + 0.6, 7 + k * (r - 1), 0.6]], 0.5, b); } }
  m.ell(8.5, 8, 4, 2.2, 3.6, 2.2, b); m.ell(8.5, 8, 4.6, 1, 2, 2, 0);
  // 頭：長い鼻面と、面当ての鉄
  m.ell(33, 9, 3, 2.4, 2, 2.4, b); m.beam([33, 10, 2.4], [35, 17, 1.2], 1.4, b); m.put(32, 11, 4, 0x1a1512); m.put(35, 11, 4, 0x1a1512); m.box(33, 9, 5, 34, 14, 4, iron);
  line(m, [[9, 11, 3], [12, 17, 1], [6, 20, 0]], 0.7, b); line(m, [[8, 5, 3], [4, 2, 1], [10, 0, 0]], 0.6, b); line(m, [[27, 11, 4], [23, 18, 1], [28, 20, 0]], 0.7, b); line(m, [[28, 6, 4], [31, 2, 1], [25, 1, 0]], 0.6, b);
  // 鞍と、裂けた馬衣
  m.box(18, 5, 8, 23, 9, 9, col([0x4a3022, 0x3e281c])); m.box(18, 5, 10, 18, 9, 11, 0x33211a); m.box(23, 6, 10, 23, 8, 12, 0x33211a); drape(m, 17, 10, 24, 10, 8, 7, (u) => (Math.round(u * 7) % 3 ? RED[0] : CREAM[1]), 3, 0.8); drape(m, 17, 4, 24, 4, 8, 6, (u) => (Math.round(u * 7) % 3 ? RED[1] : CREAM[2]), 4, 0.8);
  m.beam([15, 8, 2], [9, 13, 18], 0.5, wood); m.box(20, 14, 0, 20, 15, 1, IRON[1]);
  return m;
}

/** 投石機の残骸：片方の脚が折れ、腕は二つに裂けて前へ落ちた。石の箱だけが重く沈んでいる。 */
function trebuchet(): VoxelModel {
  const m = new VoxelModel(62, 34, 54), W = grain([...DARK, ...BARK], 'x'), P = grain(WOOD, 'z');
  floor(m, 28, 17, 27, 15, soil, 8, 0.5);
  for (const y of [6, 26]) m.box(6, y, 0, 50, y + 1, 2, W); for (const x of [8, 27, 47]) m.box(x, 4, 1, x + 1, 30, 3, grain(DARK, 'y'));
  // 手前の櫓は片脚が折れて傾き、奥の櫓だけが軸を支えている。
  m.beam([14, 7, 2], [27, 7, 33], 1.4, P); m.beam([42, 7, 2], [29, 7, 33], 1.4, P); m.beam([19, 7, 14], [36, 7, 14], 0.9, W); m.beam([28, 1, 2], [28, 7, 28], 0.8, P);
  m.beam([14, 27, 2], [28, 25, 29], 1.4, P); m.beam([42, 27, 2], [38, 27, 11], 1.4, P); m.beam([38, 27, 11], [37, 28, 14], 0.6, 0x9a8258); m.beam([33, 30, 1], [50, 32, 1], 1.2, P); m.beam([28, 4, 33], [28, 28, 29], 1.2, iron);
  // 腕：短い側に石の箱、長い側は空へ伸び、裂けた先から投げ縄が垂れる。
  m.beam([15, 16, 15], [28, 16, 31], 2, W); m.beam([28, 16, 31], [46, 16, 48], 1.4, grain(BARK, 'x')); m.beam([46, 16, 48], [48, 16, 51], 0.5, 0x9a8258); m.beam([46, 17, 48], [50, 17, 49], 0.5, 0x9a8258); for (const t of [0.2, 0.5, 0.8]) m.ell(28 + 18 * t, 16, 31 + 17 * t, 1.9, 1.9, 1.2, ROPE[0]);
  rope(m, [46, 16, 47], [52, 18, 1], -2); rope(m, [44, 16, 46], [47, 21, 1], 2); m.ell(50, 20, 0, 3, 2, 1.4, col([0x4a3426, 0x3e2b20]));
  m.box(8, 9, 4, 19, 23, 13, (x, y, z) => (x === 8 || x === 19 || y === 9 || y === 23 || z === 4 ? (z === 5 || z === 12 || y === 11 || y === 21 ? iron(x, y, z) : grey(x, z, y)) : 0)); for (let i = 0; i < 18; i++) rock(m, 10 + hh(i, 1, 0) * 7, 11 + hh(i, 2, 0) * 10, 12 + hh(i, 3, 0) * 2, 2, 2, 1.8, C.stoneLight, i); m.beam([13, 12, 13], [15, 16, 16], 0.8, iron); m.beam([13, 20, 13], [15, 16, 16], 0.8, iron);
  // 撃つはずだった石の玉
  for (const [x, y, z] of [[55, 8, 2], [59, 11, 2], [55, 13, 2], [56.4, 10.6, 5.4]] as const) m.ell(x, y, z, 2.6, 2.6, 2.6, col(C.stoneLight)); return m;
}

/** 跳ね釣瓶の井戸：又木に渡した長い棹。片端の石が下がり、釣瓶は高く跳ね上がったまま。 */
function wellsweep(): VoxelModel {
  const m = new VoxelModel(48, 18, 46);
  floor(m, 36, 9, 10, 8, col(CLAY), 9, 0.8);
  m.beam([19, 9, 0], [19, 9, 17], 1.3, grain(BARK, 'z')); m.beam([19, 9, 16], [16.5, 9, 24], 0.9, grain(BARK, 'z', 1)); m.beam([19, 9, 16], [21.5, 9, 24], 0.9, grain(BARK, 'z', 2)); m.box(16, 8, 20, 22, 10, 20, iron);
  m.beam([1, 9, 6], [38, 9, 41], 0.9, grain(GREY, 'x')); rock(m, 3, 9, 6.5, 3.2, 3.2, 3.6, C.stoneLight, 3); for (const z of [5, 8]) for (let y = 6; y <= 12; y++) m.put(4, y, z, ROPE[0]);
  rope(m, [38, 9, 41], [37, 9, 21]); m.cyl(37, 9, 15, 20, 2, (x, y, z) => (z === 16 || z === 19 ? IRON[0] : wood(x, y, z))); m.box(35, 9, 21, 39, 9, 21, IRON[1]); m.box(36, 9, 20, 38, 9, 20, 0);
  for (let z = 0; z <= 5; z++) for (let y = 1; y < 18; y++) for (let x = 27; x < 46; x++) { const d = Math.hypot(x - 36, y - 9); if (d < 7.6 && d > 4.4) { if (z === 5 && hh(x >> 1, y >> 1, 0, 4) < 0.35) continue; m.put(x, y, z, dry(C.stoneLight, 4)(Math.round(Math.atan2(y - 9, x - 36) * 6), 0, z)); } else if (d <= 4.4 && z === 0) m.put(x, y, 0, 0x0c0f11); }
  cover(m, TURF, 0.25, 7); m.box(27, 14, 0, 33, 17, 2, (x, y, z) => (z === 2 && x > 27 && x < 33 && y > 14 && y < 17 ? 0x1c2628 : grey(x, y, z)));
  return m;
}

/** 林檎を潰す石臼：円い石の溝に立てた輪を馬に引かせて回した。溝に黒く饐えた絞り滓、脇に腐った林檎の山。 */
function cidermill(): VoxelModel {
  const m = new VoxelModel(38, 34, 18), cx = 18, cy = 16;
  for (let z = 0; z <= 4; z++) for (let y = 0; y < 34; y++) for (let x = 0; x < 38; x++) { const d = Math.hypot(x - cx, y - cy); if (d > 14.6 || (z === 4 && d < 13.4 && d > 7.4) || (z === 3 && d < 12.6 && d > 8.4)) continue; const a = Math.round(Math.atan2(y - cy, x - cx) * 5); m.put(x, y, z, z === 2 && d < 12.8 && d > 8 ? pick([0x3a2616, 0x4a2f1a, 0x2e1e12], x, y, 0) : jit(shade(pick(C.stoneLight, a, z >> 1, 1), (a & 3) === 0 && d > 13.4 ? 0.8 : 1), x, y, z, 0.06)); }
  m.cyl(cx, cy, 4, 13, 1.5, dark); m.beam([cx, cy, 9.6], [36, 21, 10], 0.9, grain(WOOD, 'x'));
  disc(m, [27.4, 18.6, 9], 6.6, [1, 0.28, 0], (u, v, d) => (d < 0.14 ? DARK[0] : jit(shade(pick(C.stone, Math.round(u * 4), Math.round(v * 4), 2), d > 0.86 ? 1.1 : 0.95), Math.round(u * 9), Math.round(v * 9), 3, 0.07)), 1.5);
  rope(m, [36, 21, 10], [33, 29, 1], 2);
  for (let i = 0; i < 46; i++) { const a = hh(i, 1, 0, 8) * 6.28, r = Math.sqrt(hh(i, 2, 0, 8)) * 5; const x = 7 + Math.cos(a) * r, y = 28 + Math.sin(a) * r * 0.8; let z = 0; while (m.get(x, y, z) && z < 5) z++; m.put(x, y, z, pick([0x7a2a1c, 0x5a3018, 0x3e2414, 0x8a4a22, 0x6e6a2a], i, 0, 0)); }
  return m;
}

/** 起こしかけの畝に残った犂：片方の車輪は外れ、軛（くびき）だけが前に落ちている。牛はいない。 */
function plough(): VoxelModel {
  const m = new VoxelModel(40, 20, 15);
  for (let x = 1; x < 26; x++) for (let y = 4; y < 16; y++) { const f = (y - 4) % 6, z1 = f < 2 ? 0 : f < 5 ? 2 : 1; for (let z = 0; z < z1 - (hh(x, y, 0, 3) < 0.2 ? 1 : 0); z++) m.put(x, y, z, soil(x, y, z)); }
  m.beam([8, 10, 5], [28, 10, 6], 1, grain(WOOD, 'x')); m.beam([10, 10, 5], [1, 7, 12], 0.7, wood); m.beam([11, 10, 5], [2, 14, 12], 0.7, wood); m.beam([5, 8.5, 8.6], [5, 12, 8.6], 0.5, wood);
  m.beam([12, 10, 5], [17, 10, 0], 0.9, dark); for (let i = 0; i < 7; i++) m.box(12 + i, 11 + Math.floor(i / 3), Math.max(0, 1), 13 + i, 12 + Math.floor(i / 3), 5 - Math.floor(i / 2), i > 4 ? iron : grey); m.beam([20, 10, 6], [22, 10, 0], 0.5, col(IRON));
  wheel(m, [28, 5.4, 4.4], 4.6, [0.1, 1, 0]); m.beam([28, 5, 4.4], [28, 14, 3], 0.7, dark); wheel(m, [26, 16, 1], 4.4, [0.15, 0.1, 1], { gone: 0.6 });
  rope(m, [28, 10, 6], [35, 10, 1], 1); m.beam([35, 3, 2], [35, 17, 1.4], 1, grain(WOOD, 'y')); for (const y of [5, 14]) { m.beam([35, y - 1.6, 1], [38, y - 1.6, 1], 0.5, dark); m.beam([35, y + 1.6, 1], [38, y + 1.6, 1], 0.5, dark); m.beam([38, y - 1.6, 1], [38, y + 1.6, 1], 0.5, dark); }
  return m;
}

/** 置き盾の列：石弓兵が身を隠した大楯。矢を受けたまま二枚が立ち、一枚は前へ倒れている。 */
function pavises(): VoxelModel {
  const m = new VoxelModel(38, 20, 21);
  floor(m, 19, 9, 17, 8, soil, 11, 0.4);
  const pav = (x0: number, a: readonly number[], b: readonly number[], k: number): void => {
    for (let z = 0; z <= 17; z++) for (let i = 0; i < 9; i++) { if (z > 15 && (i < 1 || i > 7)) continue; if (z === 17 && (i < 2 || i > 6)) continue; const y = 9 - Math.round(z * 0.18) + (Math.abs(i - 4) < 2 ? 1 : 0), rim = i === 0 || i === 8 || z === 0; const on = k ? Math.abs(i - 4) < 1 || Math.abs(z - 11) < 1 : (i + (z >> 1)) % 6 < 3; if (hh(i, z, k, 5) < 0.03) continue; const c = rim ? DARK[1] : jit(pick(on ? b : a, i >> 1, z >> 2, k), i, z, k, 0.08); m.put(x0 + i, y, z, c); m.put(x0 + i, y - 1, z, grain(GREY, 'z')(x0 + i, y - 1, z)); }
    m.beam([x0 + 4, 5, 11], [x0 + 4, 0, 0], 0.5, dark);
    for (let i = 0; i < 4; i++) { const x = x0 + 1 + Math.floor(hh(i, k, 0, 7) * 7), z = 4 + Math.floor(hh(i, k, 1, 7) * 10); m.beam([x, 9, z], [x + (i % 2 ? 1 : -1), 14, z + 2], 0.5, 0x6e5f44); m.put(x + (i % 2 ? 1 : -1), 14, z + 3, CREAM[2]); }
  };
  pav(2, BLUE, CREAM, 1); pav(13, RED, [0x9a8040, 0x8a7238], 0);
  for (let y = 4; y <= 18; y++) for (let i = 0; i < 9; i++) { const c = Math.abs(i - 4) < 1 || Math.abs(y - 8) < 1; m.put(26 + i + Math.floor(y / 9), y, 1 + (Math.abs(i - 4) < 2 ? 1 : 0), i === 0 || i === 8 ? DARK[1] : jit(pick(c ? RED : CREAM, i >> 1, y >> 2, 0), i, y, 2, 0.08)); }
  m.beam([22, 15, 1], [28, 17, 1], 0.5, wood); m.beam([24, 13, 1], [25, 19, 1], 0.5, col(IRON)); for (let i = 0; i < 5; i++) m.beam([8 + i, 14 + (i % 3), 0], [13 + i, 16 + (i % 2), 0], 0.5, 0x8a7a5a);
  return m;
}

/** 土を詰めた籠の土塁：柴で編んだ大籠を並べて塹壕の縁を守った。一つは裂けて土をこぼす。 */
function gabions(): VoxelModel {
  const m = new VoxelModel(42, 24, 22), wick = (a: number, z: number, x: number, y: number): number => jit(shade(a % 3 === 0 ? 0x8a744c : (z >> 1) % 2 ? 0x74603e : 0x54442c, 1), x, y, z, 0.08);
  const basket = (cx: number, cy: number, h: number, open: boolean): void => { for (let z = 0; z <= h; z++) for (let y = Math.floor(cy - 6); y <= cy + 6; y++) for (let x = Math.floor(cx - 6); x <= cx + 6; x++) { const d = Math.hypot(x - cx, y - cy), a = Math.round(Math.atan2(y - cy, x - cx) * 5) + 30; if (d > 5.3) continue; if (d > 4.2) { if (open && y > cy + 1 && z > 2 + hh(a, 0, 0) * 3) continue; if (z > h - 3 && a % 3) continue; m.put(x, y, z, wick(a, z, x, y)); } else if (z < h - (open ? Math.max(0, Math.round((y - cy + 2) * 1.7)) : 4 - hh(x >> 1, y >> 1, 0) * 2)) m.put(x, y, z, z === 0 ? soil(x, y, z) : jit(pick([0x3a2f25, 0x322820, 0x43372c], x >> 1, y >> 1, z), x, y, z, 0.12)); } };
  basket(6, 8, 15, false); basket(17.5, 7, 16, false); basket(29, 8, 14, true); mound(m, 30, 16, 8, 7, 6, soil, 3); for (let i = 0; i < 7; i++) rock(m, 24 + hh(i, 1, 0) * 13, 15 + hh(i, 2, 0) * 7, 2 + hh(i, 3, 0) * 2, 1.4, 1.4, 1.3, C.stone, i);
  for (let x = 32; x <= 41; x++) for (let y = 11; y <= 22; y++) for (let z = 0; z <= 11; z++) { const d = Math.hypot(y - 16.5, z - 5.2); if (d < 5.4 && d > 4.2) m.put(x, y, z, wick(Math.round(Math.atan2(z - 5, y - 16) * 5) + 30, x, y, z)); else if (d <= 4.2 && z < 5 && x < 40) m.put(x, y, z, soil(x, y, z)); }
  for (const [x, y, h] of [[12, 13, 21], [23, 12, 19]] as const) { m.beam([x, y, 0], [x + 1, y - 3, h], 0.6, wood); m.box(x + 1, y - 3, h, x + 1, y - 3, h + 1, IRON[2]); } m.beam([2, 17, 1], [21, 19, 1], 0.8, grain(GREY, 'x')); m.ell(9, 20, 1.8, 2.4, 2.4, 2.2, iron); m.box(8, 22, 1, 10, 22, 2, 0x14130f); return m;
}

/** 兵の塚標：盛り土に剣を十字に立て、兜を掛けてある。名は無く、盾が一枚もたせてあるだけ。 */
function wargrave(): VoxelModel {
  const m = new VoxelModel(20, 28, 25);
  mound(m, 9.5, 16, 7, 11, 5, (x, y, z) => (z > 1 && vn(x, y, z, 3, 5) > 0.42 ? pick(TURF, x, y, z) : soil(x, y, z)), 4);
  for (let i = 0; i < 16; i++) { const a = i * 0.393; rock(m, 9.5 + Math.cos(a) * 7.4, 16 + Math.sin(a) * 10.6, 0.8, 1.7, 1.7, 1.6, C.stoneLight, i); }
  m.box(9, 5, 2, 10, 5, 13, (x, y, z) => (vn(x, y, z, 3, 2) > 0.6 ? RUST[z % 3] : 0x767880)); m.box(5, 5, 14, 14, 5, 15, 0x7a6438); m.box(9, 5, 16, 10, 5, 19, 0x4a3426); m.ell(9.5, 5, 20.4, 3, 3, 2.8, iron); m.cyl(9.5, 5, 18, 18, 3.8, (x, y, z) => (Math.hypot(x - 9.5, y - 5) > 1.4 ? iron(x, y, z) : 0)); m.box(8, 8, 19, 11, 8, 19, 0x14130f);
  disc(m, [10, 9, 7], 5, [0.1, 1, 0.12], arms(BLUE, CREAM, 0), 0.75); for (const [x, y] of [[7, 20], [9, 21], [11, 19], [12, 22]] as const) { m.put(x, y, 5, 0x4a5a30); m.put(x, y, 6, [0x8a5a6a, 0x8a6a30][x & 1]); } drape(m, 5, 6, 7, 6, 14, 8, () => RED[1], 4, 0.8); return m;
}

/** 飼い葉桶と繋ぎの横木：くり抜いた丸太の桶に古い干し草。切れた手綱が二本、横木に結ばれたまま。 */
function manger(): VoxelModel {
  const m = new VoxelModel(36, 18, 17);
  floor(m, 18, 12, 16, 5, strawOn, 12, 0.4);
  for (const x of [2, 32]) { m.box(x, 2, 0, x + 1, 3, 14, dark); m.put(x, 2, 15, 0x6f5f4a); } m.beam([0, 2.5, 12], [35, 2.5, 12], 0.8, grain(BARK, 'x'));
  for (let x = 4; x <= 31; x++) for (let y = 5; y <= 13; y++) for (let z = 2; z <= 8; z++) { const d = Math.hypot((y - 9) / 4.4, (z - 8) / 6); if (d > 1 || (d < 0.72 && x > 5 && x < 30)) { if (d < 0.72 && z < 7 + (hh(x >> 1, y, 0, 4) < 0.5 ? 1 : 0)) m.put(x, y, z, strawOn(x, y, z)); continue; } m.put(x, y, z, grain(GREY, 'x')(x, y, z)); }
  for (const x of [8, 26]) { m.beam([x, 5, 0], [x, 13, 5], 0.8, dark); m.beam([x, 13, 0], [x, 5, 5], 0.8, dark); }
  rope(m, [9, 3, 12], [12, 6, 3], 2); rope(m, [22, 3, 12], [21, 3, 5]); rope(m, [27, 3, 12], [29, 14, 0], -1); disc(m, [16, 3, 8], 3.4, [0, 1, 0.1], (_u, _v, d) => (d > 0.62 ? 0x4a3022 : 0));
  m.cyl(33, 13, 0, 5, 2.2, (x, y, z) => (z === 1 || z === 4 ? IRON[0] : z === 5 && Math.hypot(x - 33, y - 13) < 1.4 ? 0x1c2628 : grey(x, y, z))); return m;
}

/** 実らない林檎の木：毎年切り詰めて瘤になった幹に梯子が掛かり、籠の中の実は黒く萎びている。 */
function appletree(): VoxelModel {
  const m = new VoxelModel(34, 32, 40), 
    // 細い枝の色をマスごとに選ぶと、枝が明るい点と暗い点に切れて、網目の欠けのように見えた。色は広いむらと、日の当たる側だけで変える。
    b = (x: number, y: number, z: number): number => jit(shade(vn(x, y, z, 5, 3) > 0.56 ? 0x5a5247 : 0x4b453d, 0.92 + z * 0.006), x, y, z, 0.03);
  floor(m, 16, 16, 13, 12, col([...C.autumn, ...TURF]), 13, 0.4);
  line(m, [[15, 14, 0], [14, 14, 6], [17, 15, 13]], 2.4, b); line(m, [[17, 15, 13], [13, 14, 19]], 2, b);
  const limbs: V3[][] = [[[17, 15, 12], [24, 17, 18], [26, 18, 26], [30, 16, 30]], [[14, 14, 18], [7, 12, 23], [6, 9, 30]], [[14, 14, 18], [14, 20, 25], [10, 25, 31]], [[17, 15, 13], [19, 8, 21], [23, 4, 28]], [[14, 14, 18], [16, 14, 26], [18, 16, 33]]];
  limbs.forEach((l, i) => { line(m, l, 1.5, b); const e = l[l.length - 1]; m.ell(e[0], e[1], e[2], 2, 2, 1.8, b); for (let k = 0; k < 9; k++) { const a = hh(i, k, 1) * 6.28, u = 3 + hh(i, k, 2) * 5; m.beam(e, [e[0] + Math.cos(a) * u * 0.6, e[1] + Math.sin(a) * u * 0.6, e[2] + u * 0.8], 0.75, b); if (k % 3 === 0) m.put(e[0] + Math.cos(a) * u * 0.6, e[1] + Math.sin(a) * u * 0.6, e[2] + u * 0.6, [0x7a4a20, 0x8a2c1c, 0x6a5a28][i % 3]); } });
  for (const k of [0, 3]) m.beam([21 + k, 27, 0], [14 + k * 0.8, 17, 24], 0.8, 0x6e5e44); for (let i = 1; i < 6; i++) { const t = i / 6; m.beam([21 - 7 * t, 27 - 10 * t, 24 * t], [24 - 7.6 * t, 27 - 10 * t, 24 * t], 0.5, 0x7c6a4c); }
  for (const [x, y] of [[8, 25], [28, 24]] as const) { m.cyl(x, y, 0, 4, 2.8, (px, py, z) => (Math.hypot(px - x, py - y) > 1.8 ? ((px + z) % 2 ? 0x8a7248 : 0x6a5636) : z > 3 ? pick([0x3a2218, 0x2a1a14, 0x6a2a1c], px, py, 0) : 0x4a3a26)); } for (let i = 0; i < 9; i++) m.put(9 + hh(i, 1, 9) * 18, 21 + hh(i, 2, 9) * 9, 0, pick([0x3a2218, 0x6a2a1c], i, 0, 0));
  return m;
}

/** 羊飼いの車小屋：丸屋根の小屋を車輪に載せ、群れと一緒に丘を移った。戸は開いたまま、敷き藁が見える。 */
function shepwagon(): VoxelModel {
  const m = new VoxelModel(40, 28, 32);
  floor(m, 20, 14, 18, 11, col(TURF), 14, 0.35);
  for (let x = 7; x <= 31; x++) for (let z = 7; z <= 27; z++) for (let y = 5; y <= 21; y++) {
    const yy = (y - 13) / 8.4, top = 18 + Math.sqrt(Math.max(0, 1 - yy * yy)) * 8;
    if (z > top) continue; const end = x === 7 || x === 31, side = y === 5 || y === 21, skin = z > top - 1.3 && z > 17;
    if (skin) { m.put(x, y, z, jit(shade(pick(C.shingle, x >> 2, Math.round(yy * 6), 3), x % 6 === 0 ? 0.68 : 1.12), x, y, z, 0.06)); continue; }
    if (z === 7) { m.put(x, y, z, grey(x, y, z)); continue; }
    if (!end && !side) continue; if (x === 7 && Math.abs(y - 13) < 4 && z < 21) { m.put(x + 1, y, z, z < 10 ? pick(STRAW, x, y, z) : 0x15110d); m.put(x, y, z, 0); continue; }
    m.put(x, y, z, jit(shade(pick([0x6e6a4a, 0x686446, 0x746f4d], Math.floor((end ? y : x) / 4), 0, 2), (end ? y : x) % 4 === 0 ? 0.74 : 1), x, y, z, 0.03)); // 板は四マス幅。一マスおきの継ぎ目は、離れると網目に見えた
  }
  m.box(18, 22, 13, 23, 22, 17, (x, _y, z) => (x === 18 || x === 23 || z === 13 || z === 17 ? DARK[0] : 0x14110d)); m.box(24, 22, 13, 27, 23, 17, grey); m.box(6, 8, 9, 6, 9, 20, 0); for (let i = 0; i < 6; i++) m.box(6 - i, 8, 8, 6 - i, 8, 19, grain(GREY, 'z'));
  for (const x of [12, 27]) { for (const y of [3, 23]) wheel(m, [x, y, 5], 5, [0, 1, 0], { c: WOOD }); m.beam([x, 3, 5], [x, 23, 5], 0.9, dark); }
  m.box(1, 11, 0, 4, 15, 1, grey); m.box(3, 11, 2, 5, 15, 4, grey); m.beam([31, 13, 6], [39, 15, 1], 0.9, dark); m.box(26, 8, 25, 27, 9, 30, iron);
  line(m, [[33, 24, 0], [31, 22, 15], [32, 22, 17], [34, 22, 16]], 0.5, wood); for (let i = 0; i < 3; i++) m.ell(36 - i * 2, 25, 1, 1.6, 1.4, 1.3, col([0xa8a090, 0xb4ac9c])); return m;
}

/** 潰れた陣幕：芯の柱が傾いて、縞の天幕が半分だけ立っている。綱は切れ、中に寝床と櫃。 */
function tent(): VoxelModel {
  const m = new VoxelModel(46, 40, 36), cx = 19, cy = 20;
  floor(m, 22, 21, 20, 17, soil, 15, 0.5);
  m.beam([20, 21, 0], [15, 19, 33], 0.9, wood); m.ell(15, 19, 33.6, 1.2, 1.2, 1.2, 0x9c8040); drape(m, 14, 19, 6, 18, 32, 5, () => BLUE[1], 3, 1.2, 0.6);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 46; x++) {
    const dx = x - cx, dy = y - cy, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy), R = 17.5 + Math.sin(a * 6) * 0.9; if (d > R + 6) continue;
    const stripe = Math.floor(((a + 3.1416) / 6.2832) * 16) % 2, c = stripe ? RED : CREAM, up = a < -0.5 || a > 1.9; // 立っている側
    if (up) { const t = d / R; if (t > 1) continue; const z = t < 0.78 ? 27 - 15 * t * 1.15 : 13.5 - (t - 0.78) * 60; for (let k = 0; k < (t > 0.75 ? 5 : 2); k++) m.put(x - Math.round((27 - z) * -0.12), y, z - k, jit(shade(pick(c, Math.round(a * 4), Math.round(d / 3), 0), 0.86 + 0.16 * Math.sin(a * 16)), x, y, Math.round(z), 0.06)); }
    else { const f = Math.sin(d * 0.7 + a * 5) * 1.3 + Math.sin(a * 11) * 0.9; if (d > 3 && d < R + 4 + Math.sin(a * 9) * 2) { const z = Math.max(1, Math.round((1 - d / 26) * 6 + f)); for (let k = 0; k <= Math.min(2, z); k++) m.put(x, y, z - k, jit(shade(pick(c, Math.round(a * 4), Math.round(d / 3), 0), 0.72 + 0.12 * f), x, y, z, 0.07)); } }
  }
  for (const [x, y] of [[2, 6], [6, 36], [1, 24]] as const) { m.beam([x, y, 0], [x, y, 2], 0.5, dark); rope(m, [x, y, 2], [cx + (x - cx) * 0.75, cy + (y - cy) * 0.75, 11], 1); }
  m.box(33, 26, 0, 39, 30, 4, (x, y, z) => (x === 33 || x === 39 || z === 4 ? iron(x, y, z) : wood(x, y, z))); m.beam([30, 35, 0], [42, 34, 1], 0.5, wood); return m;
}

/** 塚の石室の支え：立てた大石二つに蓋石を渡す。面には渦と、数を刻んだ傷。 */
function orthostat(): VoxelModel {
  const m = new VoxelModel(34, 16, 32), st = [0x6e6a58, 0x625e4e, 0x787462, 0x585546];
  const slab = (x0: number, w: number, h: number, lean: number, s: number): void => { for (let z = 0; z <= h; z++) for (let y = 4; y <= 12; y++) for (let x = 0; x < w; x++) { const u = (x - (w - 1) / 2) / (w / 2), v = (y - 8) / 4.6; if (Math.max(Math.abs(u), Math.abs(v)) * 0.6 + (Math.abs(u) + Math.abs(v)) * 0.35 + (z / h) * 0.12 > 0.98 + (hh(x >> 1, z >> 2, y >> 1, s) - 0.5) * 0.16) continue; m.put(x0 + x + z * lean, y, z, jit(shade(pick(st, x >> 1, y >> 1, (z >> 2) + s), 0.9 + 0.2 * hh(x >> 2, z >> 1, y >> 1, s)), x, y, z, 0.05)); } };
  slab(2, 9, 23, 0.05, 1); slab(23, 9, 22, -0.06, 2);
  for (let x = 0; x < 34; x++) for (let y = 2; y < 15; y++) for (let z = 22; z <= 28; z++) { const e = Math.abs(x - 16.5) / 17.4 + Math.abs(z - 25) / 12 + Math.abs(y - 8) / 24; if (e < 1 + (hh(x >> 2, y >> 1, z >> 1, 6) - 0.5) * 0.14) m.put(x, y, z, jit(pick(st, x >> 2, y >> 1, z >> 1), x, y, z, 0.07)); }
  const cut = (x: number, z: number): void => { for (let y = 15; y > 4; y--) if (m.get(x, y, z)) { m.put(x, y, z, 0x2e2a22); return; } };
  for (let i = 0; i < 22; i++) { const a = i * 0.62, r = 0.4 + i * 0.13; cut(Math.round(7 + Math.cos(a) * r), Math.round(14 + Math.sin(a) * r)); } for (let i = 0; i < 4; i++) { cut(25 + i, 9 + i % 2); cut(25 + i, 10); cut(25 + i, 11); cut(25 + i, 16); cut(25 + i, 15); }
  cover(m, TURF, 0.42, 5); for (let i = 0; i < 9; i++) { const x = 6 + hh(i, 1, 4) * 22; for (let k = 0; k < 3 + hh(i, 2, 4) * 6; k++) m.put(x + Math.sin(k) * 0.5, 14, 23 - k, 0x4a4030); } skull(m, 15, 9, 0); skull(m, 18, 11, 0); return m;
}

/** 名のある兵の石棺：蓋に鎧の姿を彫り、胸に本物の錆びた剣を置く。片側の壁は破られ、骨が引き出されている。 */
function slabtomb(): VoxelModel {
  const m = new VoxelModel(24, 38, 17), st = dry(C.stoneLight, 3);
  floor(m, 12, 19, 11, 18, soil, 5, 0.4); m.box(4, 3, 0, 18, 33, 1, st);
  m.box(5, 4, 2, 17, 32, 7, (x, y, z) => { if (x > 15 && y > 14 && y < 24 && z > 2 + hh(0, y, 0, 3) * 2) return 0; return x < 7 || x > 15 || y < 6 || y > 30 ? jit(shade(pick(C.stone, x >> 1, y >> 2, z >> 1), z === 7 || y % 7 === 0 ? 0.76 : 1), x, y, z, 0.06) : 0x14120f; });
  m.box(4, 3, 8, 18, 33, 9, (x, y, z) => jit(pick(C.stoneLight, x >> 2, y >> 2, z), x, y, z, 0.05));
  const fig = col(PALE, 0.05); m.box(8, 13, 10, 14, 22, 12, fig); m.box(8, 23, 10, 10, 30, 11, fig); m.box(12, 23, 10, 14, 30, 11, fig); m.ell(11, 9, 11, 2.4, 2.6, 2.4, fig); m.box(10, 11, 12, 12, 11, 12, 0x3a3834); m.box(8, 5, 10, 14, 7, 10, fig); m.box(6, 13, 10, 7, 19, 11, fig); m.box(15, 13, 10, 16, 19, 11, fig);
  m.beam([11, 12, 13.4], [11, 28, 12.4], 0.5, (x, y, z) => (hh(x, y, z) < 0.5 ? RUST[0] : IRON[2])); m.box(8, 15, 13, 14, 15, 13, 0x6b5833);
  skull(m, 20, 21, 0, true); line(m, [[17, 17, 3], [22, 16, 0]], 0.5, col(BONE)); line(m, [[19, 26, 0], [22, 30, 0]], 0.5, col(BONE)); for (let i = 0; i < 5; i++) rock(m, 19 + (i % 3) * 1.6, 14 + i * 2.6, 0.8, 1.3, 1.5, 1.4, C.stone, i); return m;
}

/** 割れた大樽：台に寝かせた葡萄酒の大樽。鏡板が抜け、床に黒い染みが広がる。中に誰かの手。 */
function tun(): VoxelModel {
  const m = new VoxelModel(38, 30, 25), cy = 13, cz = 12;
  floor(m, 28, 16, 10, 12, col([0x2e1418, 0x3a191d, 0x27100f]), 6, 0.9);
  for (const x of [6, 21]) { m.box(x, 3, 0, x + 2, 23, 2, grain(DARK, 'y')); rock(m, x + 1, 5, 3, 2, 3, 2.6, DARK, 1); rock(m, x + 1, 21, 3, 2, 3, 2.6, DARK, 2); }
  for (let x = 2; x <= 28; x++) { const r = 9 + Math.sin(((x - 2) / 26) * Math.PI) * 1.9; for (let y = 0; y < 27; y++) for (let z = 1; z < 25; z++) { const d = Math.hypot(y - cy, z - cz); if (d > r || (d < r - 1.6 && x > 3)) continue; const a = Math.round(Math.atan2(z - cz, y - cy) * 5.2); if (x > 17 && a === 5) continue; const hoop = x === 3 || x === 4 || x === 9 || x === 21 || x === 26 || x === 27; m.put(x, y, z, hoop && d > r - 1 ? iron(x, y, z) : jit(shade(pick([0x5a3c26, 0x64452c, 0x4e3422], a, 0, 1), hh(x, a, 0) < 0.12 ? 0.75 : 1), x, y, z, 0.05)); } }
  for (let y = 6; y < 20; y++) for (let z = 3; z < 7 + Math.round(hh(y, 0, 0, 2) * 5); z++) if (Math.hypot(y - cy, z - cz) < 8) m.put(27, y, z, grain([0x5a3c26, 0x64452c], 'z')(27, y >> 1, z));
  for (let k = 0; k < 14; k++) for (let j = 0; j < 3; j++) m.put(29 + Math.floor(k * 0.55), 20 + j + (k >> 2), 0 + (k < 5 ? 1 : 0), 0x64452c); line(m, [[24, 15, 5], [29, 16, 4], [31, 17, 1]], 0.8, col([0x7a6a58, 0x6c5c4c])); m.box(31, 16, 0, 33, 18, 0, 0x7a6a58);
  m.box(12, 12, 23, 14, 14, 24, DARK[0]); return m;
}

/** 選り分けた骨の箱：矢の箱に頭骨だけ、縄で束ねた腿の骨、札を付けた兜。敵味方に分けようとして、途中でやめている。 */
function skullcrates(): VoxelModel {
  const m = new VoxelModel(38, 26, 18), box = (x0: number, y0: number, w: number, d: number, h: number): void => m.box(x0, y0, 0, x0 + w, y0 + d, h, (x, y, z) => (x === x0 || x === x0 + w || y === y0 || y === y0 + d ? (z === 0 || z === h || x + y === x0 + y0 || (x === x0 + w && y === y0 + d) ? DARK[0] : grain(GREY, 'x')(x, y, z >> 1)) : z < h - 1 ? 0x2a231c : 0));
  box(2, 3, 13, 9, 7); box(18, 2, 11, 9, 6);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) skull(m, 3 + i * 3 + (j & 1), 5 + j * 4, 6 + (hh(i, j, 0) < 0.3 ? 1 : 0), false); for (let i = 0; i < 5; i++) skull(m, 5 + i * 2, 7 + (i % 2), 9 + (i % 2) * 1); skull(m, 8, 7, 12);
  for (let i = 0; i < 9; i++) m.beam([20 + i, 4 + (i % 3) * 2, 6 + (i % 2)], [19 + i, 9, 11 + (i % 4)], 0.5, col(BONE)); // 立てて詰めた腕の骨
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6 - r; i++) { const y = 15 + i * 1.7 + r * 0.8; m.beam([18, y, r * 1.6 + 0.6], [33, y, r * 1.6 + 0.6], 0.7, col(BONE, 0.09, r * 9 + i)); } for (const x of [21, 30]) for (let r = 0; r <= 7; r++) { m.put(x, 14 + r * 0.6, r, ROPE[0]); m.put(x, 25 - r * 0.6, r, ROPE[0]); }
  for (const [x, y, c] of [[5, 18, RED[2]], [10, 20, BLUE[2]]] as const) { m.ell(x, y, 2, 2.4, 2.4, 2.4, iron); m.box(x - 1, y + 2, 1, x + 1, y + 2, 2, 0x14130f); m.box(x, y + 3, 1, x + 1, y + 3, 3, c); } skull(m, 14, 22, 0, true); skull(m, 34, 6, 0, true); return m;
}

// 残すと決めた巣箱の両隣。焦げた脚と、燃え尽きて板から崩れ落ちた籠。
function burntHives(): VoxelModel {
  const m = new VoxelModel(32, 22, 34);
  const char = col(C.char);
  for (const x of [1, 30]) {
    m.box(x, 4, 0, x, 5, x === 1 ? 12 : 7, char);
    m.beam([x, 5, 5], [x, 11, 1], 0.79, char);
  }
  for (let i = 0; i < 7; i++) m.beam([2, 5 + i, 4], [30 - i * 2, 8 + i, 1], 0.85, char);
  for (const x of [8, 19]) {
    m.ell(x, 12, 3, 5, 4, 3.4, (x, y, z) => hh(x, y, z) < 0.1 ? 0xd64e12 : char(x, y, z));
    m.ell(x, 12, 6, 3, 3, 2.7, (x, y, z) => (x + y + z) % 6 ? 0x3e3027 : 0xe58129);
  }
  m.beam([1, 6, 11], [16, 4, 1], 1.22, char);
  m.light(14, 12, 8, 7);
  return m;
}

/** 戸板に横木を渡す大工の作業馬。外して来た古い扉に、内側から抜いた釘と三本の刻みが残る。 */
function joiner(): VoxelModel {
  const m = new VoxelModel(46, 32, 32), oak = grain(WOOD, 'x'), face = grain(GREY, 'z');
  // 雨に当たって灰色になった扉を裏に立てる。閂の受けを縦桟に通す。
  for (let i = 0; i < 5; i++) for (let z = 0; z < 30 - (i === 3 ? 4 : i === 0 ? 1 : 0); z++) {
    const x = 2 + i * 4, y = 8 - Math.floor(z / 7);
    m.box(x, y - 2, z, x + 3, y, z, i % 2 ? face : wood);
    m.put(x, y, z, 0x342c21);
  }
  for (const [y, z] of [[9, 5], [6, 22]] as const) {
    m.box(1, y, z, 22, y + 1, z + 2, oak);
    for (const x of [4, 10, 18]) m.put(x, y + 2, z + 1, 0x34251d);
  }
  for (const x of [4, 16]) m.box(x, 7, 13, x + 1, 10, 17, iron);
  m.box(3, 8, 14, 19, 9, 16, 0);
  for (const x of [10, 12, 14]) m.box(x, 5, 25, x, 6, 28, col(CREAM));
  // 作業馬の上で二枚だけ横木が付いたところ。手前には釘を打ち損じた痕。
  for (const x of [12, 35]) {
    for (const y of [11, 27]) m.beam([x, y, 0], [x, 19, 14], 1.45, dark);
    m.box(x - 1, 12, 6, x + 1, 26, 6, oak);
    m.box(x - 1, 9, 12, x + 1, 28, 14, wood);
  }
  for (let y = 11; y < 26; y += 4) m.box(y % 3 + 4, y, 15, 40 - y % 3, y + 3, 16, y % 3 === 0 ? grey : oak);
  for (const x of [11, 32]) {
    m.box(x, 9, 17, x + 3, 26, 18, face);
    for (const y of [13, 17, 21]) m.put(x + 1, y, 19, 0x261f1b);
  }
  m.box(13, 24, 19, 13, 24, 22, iron);
  m.beam([13, 24, 22], [15, 25, 23], 0.7, iron);
  m.beam([18, 14, 17], [27, 23, 17], 0.82, 0x95714b);
  m.beam([24, 26, 18], [30, 20, 18], 1.37, iron);
  for (const y of [5, 8, 12]) m.box(24, y, 0, 44, y + 2, 1, grey);
  for (let i = 0; i < 27; i++) {
    const x = 6 + i * 19 % 37, y = Math.floor(24 + hh(i, 1, 0, 27) * 7);
    m.box(x, y, 0, x + i % 3, y, 0, i % 5 ? 0x998059 : 0x6c3e25);
  }
  return m;
}

/** 砦の板牢。左の戸は手前に開き切り、錠は外され、敷居の外まで鎖を引いた跡。 */
function cell(): VoxelModel {
  const m = new VoxelModel(36, 35, 29);
  const oak = grain(DARK, 'y'), end = grain(WOOD, 'x');
  // 奥の板にだけ日を刻んだ。手前の二枚はむしり取られている。
  for (let x = 4; x < 32; x += 3) {
    m.box(x, 3, 1, x + 2, 4, 21 + (x % 4 === 1 ? 1 : 0), x % 2 ? wood : dark);
    m.box(x, 5, 2, x, 5, 20, dark);
  }
  for (const z of [2, 19]) m.box(4, 5, z, 31, 6, z + 2, grey);
  for (const x of [10, 12, 14, 16, 22, 24]) m.box(x, 6, 10 + x % 3, x, 6, 14, col(PALE));
  m.beam([9, 6, 10], [17, 6, 14], 0.58, col(PALE));
  for (const x of [5, 30]) {
    for (const y of [3, 20]) {
      m.box(x - 1, y - 1, 0, x + 1, y + 1, 25, wood);
      for (const z of [0, 3, 20, 23]) m.box(x - 2, y - 1, z, x + 2, y + 1, z, iron);
    }
    for (const z of [1, 17, 22]) m.box(x - 1, 2, z, x + 1, 21, z + 1, oak);
    for (let y = 8; y < 19; y += 3) m.box(x, y, 0, x, y, 23, iron);
  }
  for (const x of [24, 27]) m.box(x, 19, 1, x, 20, 22, iron);
  for (const z of [3, 14]) m.box(22, 19, z, 31, 21, z + 1, grey);
  m.box(21, 20, 2, 22, 21, 22, iron);
  m.box(3, 19, 22, 32, 21, 24, end);
  // 墨の付いた囚人札と、外した南京錠。
  m.box(28, 22, 15, 31, 22, 19, col(CREAM));
  m.box(29, 23, 16, 29, 23, 18, dark);
  m.box(21, 22, 10, 23, 23, 11, iron);
  m.box(21, 22, 6, 22, 23, 8, col(RUST));
  m.box(21, 22, 8, 21, 22, 10, iron);
  // 蝶番から地面を擦った戸の角へ。鉄の棒の隙間から横の杭が見える。
  for (const z of [2, 9, 19]) m.beam([5, 21, z + 1], [1, 33, z], 1.13, oak);
  for (let i = 0; i <= 4; i++) {
    const x = 5 - i, y = 21 + 3 * i;
    m.box(x, y, i === 4 ? 0 : 2, x, y, 21 - (i >> 2), iron);
  }
  for (let x = 4; x <= 30; x += 4) m.box(x, 2, 0, x + 3, 19, 0, oak);
  for (let i = 0; i < 19; i++) {
    const x = 8 + i * 3 % 19, y = 7 + i * 7 % 12;
    m.box(x, y, 1, x + 2, y, 1, strawOn);
  }
  for (let y = 10; y < 30; y++) {
    const x = 21 - Math.round((y - 10) * 0.35);
    m.put(x, y, y < 19 ? 2 : 0, y % 3 ? 0x544232 : 0x997b59);
  }
  m.box(3, 3, 23, 31, 5, 24, grey);
  for (const x of [3, 25, 28]) m.box(x, 1, 25, x + 2, 22, 26, oak);
  return m;
}

// 庇に転用した古い青旗。鎖帷子には売り札、槍は石突きを土に突き立てている。
function spoils(): VoxelModel {
  const m = new VoxelModel(39, 25, 33);
  const board = grain(WOOD, 'x'), tarp = col(BLUE), hide = col(BARK);
  for (const x of [5, 30]) {
    m.box(x, 4, 0, x + 1, 6, 27, wood);
    for (const y of [11, 18]) m.box(x, y, 0, x + 1, y + 1, 8, dark);
    m.box(x - 1, 4, 6, x + 2, 18, 7, dark);
    m.beam([x, 5, 17], [x, 15, 23], 0.73, wood);
    m.beam([x, 5, 26], [x, 17, 23], 1.03, dark);
  }
  m.box(1, 5, 25, 34, 6, 26, board);
  for (let x = 1; x <= 33; x++) {
    if (x > 24 && x < 28) continue;
    for (let y = 4; y <= 17 + x % 2; y++) {
      const z = 27 - (y - 4) * 0.24 - Math.sin((x - 4) * 0.12) * 2.2;
      m.put(x, y, z, x === 14 || x === 18 || y === 14 ? 0xafa581 : tarp(x, y, z));
    }
    const z = 24 - Math.sin((x - 4) * 0.12) * 2.2;
    m.box(x, 17, z - 1 - x % 3, x, 17, z, x < 12 || x > 20 ? tarp : col(CREAM));
  }
  m.box(3, 9, 8, 33, 19, 9, board);
  m.box(4, 7, 12, 30, 7, 13, dark);
  // 買い手に向けた盾。外した握り革を裏の卓に置いている。
  disc(m, [24, 20, 6], 6.46, [0.13, 1, 0.14], (u, v, r) =>
    r > 0.8 ? 0x434646 : Math.abs(u) < 0.14 || Math.abs(v) < 0.14 ? 0x9c854c : u < 0 ? 0x66291d : 0x433b32);
  m.ell(24, 21.28, 6, 2.14, 1.17, 2.14, iron);
  for (const y of [11, 13, 16]) {
    m.box(5, y, 10, 24, y, 10, y === 13 ? hide : iron);
    m.box(8, y - 1, 10, 8, y + 1, 11, dark);
    m.put(5, y, 11, 0x9f8246);
  }
  for (let x = 10; x < 20; x++) {
    m.box(x, 8, x < 12 || x >= 18 ? 15 : 11, x, 9, 18, (a, _b, z) => (a + z) % 2 ? 0x3e3c3e : 0x656263);
  }
  m.beam([15, 6, 25], [15, 7, 18], 0.74, col(ROPE));
  m.box(13, 10, 14, 14, 10, 16, col(CREAM));
  m.put(14, 11, 15, 0x312117);
  for (const x of [30, 34, 37]) {
    const y = x - 25, tip = 27 + x % 3;
    m.beam([x - 2, y + 1, 0], [x, y, tip], 0.84, wood);
    m.beam([x, y, tip], [x + 1, y, tip + 3], 0.98, iron);
    m.box(x - 1, y, tip - 3, x, y + 1, tip - 1, col(RED));
  }
  return m;
}

const MAKE: Record<number, () => VoxelModel> = {
  [F.spoils]: spoils, [F.joiner]: joiner, [F.cell]: cell,
  [F.wax]: () => skeps('wax'), [F.thorns]: () => skeps('thorns'), [F.straw]: () => skeps('straw'), [F.burntHives]: burntHives,
  [F.hayrack]: hayrack, [F.haystack]: haystack, [F.scarecrow]: scarecrow, [F.sheaves]: sheaves, [F.threshing]: threshing, [F.skeps]: skeps, [F.shields]: shields, [F.spikes]: spikes, [F.horsebones]: horsebones, [F.trebuchet]: trebuchet,
  [F.wellsweep]: wellsweep, [F.cidermill]: cidermill, [F.plough]: plough, [F.pavises]: pavises, [F.gabions]: gabions, [F.wargrave]: wargrave, [F.manger]: manger, [F.appletree]: appletree, [F.shepwagon]: shepwagon, [F.tent]: tent,
  [F.orthostat]: orthostat, [F.slabtomb]: slabtomb, [F.tun]: tun, [F.skullcrates]: skullcrates, [F.shuthouse]: () => shuthouse(0), [F.shuthouse2]: () => shuthouse(1), [F.hurdle]: hurdle,
};
export function fieldset(v: number): VoxelModel {
  const f = MAKE[v]; if (!f) throw new Error(`fieldset:${v} の形がない`);
  return quiet(f());
}
