// 高地と灰の荒野の小物。形は番号（world/land/highset.ts）ごとに一つ。
// 掘り、焼き、鋳た土地の物を、灰が埋めている。粘板岩の青灰・灰の白・焦げの黒・錆を、この土地の色にする。
import { ashroof, greatoven, minehouse } from './homes';
import { HIGHSET as H } from '../../world/land/highset';
import { C, VoxelModel, hh, jit, pick, shade, mix, vn, col, grain, line, rope, disc, wheel, drape, mound, floor, skull, rock, dry, cover, ASHY, SNOW, SLATE, BURNT, RUST, BRONZE, VERDI, IRON, BONE, GREY, DARK, WOOD, RED, ROPE, quiet, type V3 } from './parts';

const ash = col(ASHY, 0.06), burnt = col(BURNT), iron = (x: number, y: number, z: number): number => jit(vn(x, y, z, 3, 21) > 0.62 ? pick(RUST, x, y, z) : pick(IRON, x >> 1, y >> 1, z), x, y, z, 0.08), slate = col(SLATE, 0.06), grey = grain(GREY, 'z'), greyX = grain(GREY, 'x'), dark = grain(DARK, 'z'), bone = col(BONE, 0.05);
/** 風下（南東）へ吹き溜まった灰。 */
const drift = (m: VoxelModel, cx: number, cy: number, rx: number, ry: number, h: number, s = 0): void => {
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) { const u = (x - cx) / rx, v = (y - cy) / ry, e = Math.hypot(u * (u > 0 ? 0.8 : 1.15) - v * 0.3, v) + (vn(x, y, 0, 4, s) - 0.5) * 0.6; if (e > 1.15) continue; if (e > 0.85) { if (hh(x, y, 1, s) < (1.15 - e) * 2.4) m.put(x, y, 0, shade(ash(x, y, 0), 0.9)); continue; } const top = Math.round(h * (0.85 - e) * 1.15); for (let z = 0; z <= top; z++) m.put(x, y, z, shade(ash(x >> 1, y, z), z === top ? ((x + Math.round(vn(x, y, 0, 5, 2) * 6)) % 5 === 0 ? 0.82 : 1) : 0.8)); }
};
/** 平たい石を積む。上ほど細く、段ごとにずれる。 */
function stack(m: VoxelModel, cx: number, cy: number, z0: number, h: number, r0: number, r1: number, s: number): void {
  for (let z = 0; z < h; z++) { const k = z >> 1, t = k / Math.max(1, (h >> 1) - 1), r = r0 + (r1 - r0) * t, ox = (hh(k, 1, s) - 0.5) * 1.6, oy = (hh(k, 2, s) - 0.5) * 1.6, a0 = hh(k, 3, s) * 3; for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) { const dx = x - cx - ox, dy = y - cy - oy, a = Math.atan2(dy, dx) + a0; if (Math.hypot(dx, dy) > r * (0.9 + 0.16 * Math.sin(a * 3) + 0.08 * Math.sin(a * 5 + k))) continue; m.put(x, y, z0 + z, jit(shade(pick(SLATE, Math.round(a * 1.6) + 9, k, s), z & 1 ? 1.12 : 0.66), x, y, z, 0.05)); } }
}

/** 積み石の道しるべ：峠を越えた者が一つずつ積んだ塔。折れた竿に、風で裂けた布の筋。 */
function cairn(): VoxelModel {
  const m = new VoxelModel(30, 28, 36);
  floor(m, 14, 14, 13, 12, ash, 1, 0.4); stack(m, 13, 13, 0, 22, 8.6, 2.4, 3); for (let i = 0; i < 9; i++) { const a = i * 0.72; rock(m, 13 + Math.cos(a) * 10.5, 13 + Math.sin(a) * 10, 0.8, 2 + hh(i, 1, 0), 1.8, 1.4 + hh(i, 2, 0), SLATE, i); }
  m.beam([13, 13, 18], [14, 13, 34], 0.6, grey); drape(m, 15, 13, 26, 15, 33, 4, (u) => (u > 0.8 && hh(Math.round(u * 20), 0, 0) < 0.5 ? 0 : [0x7c5a48, 0x6e5040][Math.round(u * 6) & 1]), 2, 1.6, 0.5); drape(m, 15, 12, 23, 10, 29, 3, () => SNOW[1], 5, 1.4, 0.5); skull(m, 13, 20, 4); return m;
}

/** 鉱石の橇：坂を引き下ろした木の橇。石の山を縄で縛ったまま、片方の滑り木が割れて傾く。 */
function oresled(): VoxelModel {
  const m = new VoxelModel(44, 24, 17);
  for (const y of [5, 17]) { m.box(6, y, 0, 36, y + 1, 1, greyX); line(m, [[36, y + 0.5, 1], [40, y + 0.5, 3], [42, y + 0.5, 7]], 0.8, greyX); } for (const x of [9, 20, 31]) { m.box(x, 4, 2, x + 1, 19, 3, grain(DARK, 'y')); }
  m.box(7, 3, 4, 34, 20, 4, (x, y, z) => (y % 4 === 3 ? 0 : greyX(x, y, z))); for (const y of [3, 20]) for (const x of [8, 20, 33]) m.beam([x, y, 4], [x, y, 9], 0.6, dark);
  for (let i = 0; i < 34; i++) { const r = Math.sqrt(hh(i, 1, 0)) * 10, a = hh(i, 2, 0) * 6.28, x = 20 + Math.cos(a) * r, y = 11.5 + Math.sin(a) * r * 0.62; rock(m, x, y, 5 + (1 - r / 11) * 7, 2.2, 2, 2, i % 4 === 0 ? RUST : i % 4 === 1 ? VERDI : SLATE, i); }
  for (const x of [14, 26]) for (let y = 3; y <= 20; y++) for (let z = 16; z > 3; z--) if (m.get(x, y, z)) { m.put(x, y, z + 1, ROPE[y & 1]); break; } rope(m, [42, 5, 6], [43, 14, 0], 1); rope(m, [42, 18, 6], [43, 14, 0], 1); drift(m, 12, 20, 9, 4, 2, 4); return m;
}

/** 竪坑の巻き上げ機：四つ脚の上の太い胴に縄を巻く。縄は張ったまま、暗い穴へ下りている。 */
function winch(braked = false): VoxelModel {
  const m = new VoxelModel(44, 36, 38), cx = 20, cy = 17;
  for (let y = 3; y < 32; y++) for (let x = 5; x < 36; x++) { const e = Math.max(Math.abs(x - cx), Math.abs(y - cy)); if (e < 8) m.put(x, y, 0, 0x060607); else if (e < 11) { const h = 3 + (hh(x >> 2, y >> 2, 0) < 0.4 ? 1 : 0); for (let z = 0; z <= h; z++) m.put(x, y, z, z === h ? greyX(x, y, z) : dry(SLATE, 1)(x, y, z)); } }
  for (const k of [-1, 1]) for (const s of [-1, 1]) m.beam([cx + k * 14, cy + s * 11, 0], [cx + k * 11, cy + s * 1.5, 30], 1.2, dark); for (const k of [-1, 1]) { m.beam([cx + k * 12.6, cy - 6, 13], [cx + k * 12.6, cy + 6, 13], 0.8, dark); m.beam([cx + k * 11, cy - 3, 30], [cx + k * 11, cy + 3, 30], 1, dark); }
  m.beam([cx - 15, cy, 26], [cx + 17, cy, 26], 1, iron); m.beam([cx - 8, cy, 26], [cx + 8, cy, 26], 3.4, (x, y, z) => (Math.abs(x - cx) < 5 ? shade(ROPE[x & 1], 0.95) : grain(GREY, 'x')(x, y, z))); disc(m, [cx + 10, cy, 26], 6, [1, 0, 0], (_u, _v, d) => (d > 0.8 ? IRON[0] : d < 0.25 || (d > 0.4 && d < 0.5) ? RUST[0] : 0));
  for (const s of [-1, 1]) { m.beam([cx - 15, cy, 26], [cx - 15, cy + s * 6, 26 + s * 3], 0.6, iron); m.beam([cx - 15, cy + s * 6, 26 + s * 3], [cx - 18, cy + s * 6, 26 + s * 3], 0.6, grey); }
  if (braked) {
    m.beam([24, 13, 21], [38, 27, 31], 1.86, grain(WOOD, 'x'));
    m.beam([36, 25, 30], [38, 27, 31], 2.14, col(RED));
    m.ell(39, 28, 32, 1.8, 1.7, 1.6, col(BRONZE));
    rope(m, [36, 27, 30], [35, 30, 18], 2);
  }
  m.beam([cx + 1, cy + 3, 25], [cx + 1, cy + 3, 0], 0.5, (_x, _y, z) => ROPE[z & 1]); m.box(cx - 13, cy - 2, 32, cx + 13, cy + 2, 32, (x, y, z) => (hh(x >> 2, y, 0) < 0.25 ? 0 : greyX(x, y, z))); m.box(37, 24, 0, 42, 29, 5, (x, y, z) => (x === 37 || x === 42 || y === 24 || y === 29 || z === 0 ? (z === 5 || z === 1 ? IRON[1] : grey(x, y, z)) : 0)); drift(m, 9, 31, 8, 4, 2, 6); return m;
}

/** 灰に埋もれた製錬炉：粘土と石の寸胴の炉。口から流れ出した滓（かす）が黒い舌になって固まっている。 */
function bloomery(): VoxelModel {
  const m = new VoxelModel(34, 38, 28), cx = 16, cy = 14;
  for (let z = 0; z < 26; z++) for (let y = 0; y < 30; y++) for (let x = 0; x < 34; x++) { const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx), r = 10 - z * 0.2 + (z > 22 ? 0.8 : 0), top = 24 - (a > -0.6 && a < 0.7 ? 8 * Math.cos(a) : 0) + hh(Math.round(a * 4), 0, 0) * 2; if (d > r || z > top || d < r - 3) continue; if (Math.abs(a - 1.57) < 0.42 && z < 8 - Math.abs(x - cx) * 0.4) continue; m.put(x, y, z, d < r - 2 ? (z > 14 ? 0x5a2c1c : 0x3a1f18) : hh(Math.round(a * 4), z >> 2, 0, 3) < 0.4 ? dry(SLATE, 2)(Math.round(a * 8) + 40, 0, z) : jit(z > 17 ? pick(BURNT, x, y, z) : pick([0x6a5a4c, 0x7a6856, 0x5e4e42], x >> 1, y >> 1, z >> 1), x, y, z, 0.08)); }
  for (const z of [7, 16]) for (let i = 0; i < 70; i++) { const a = i / 11.14, r = 10.4 - z * 0.2; m.put(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, RUST[i % 3]); }
  for (let y = 18; y < 38; y++) for (let x = 5; x < 29; x++) { const w = 3 + (y - 18) * 0.35 + Math.sin(y) * 0.8, k = Math.abs(x - cx - Math.sin(y * 0.3) * 2); if (k < w) for (let z = 0; z <= Math.max(0, 3 - (y - 18) * 0.13 - k * 0.4); z++) m.put(x, y, z, hh(x, y, z, 2) < 0.06 && k < 2 ? C.ember : jit(pick([0x23252b, 0x1b1c21, 0x2e3038], x >> 1, y >> 1, z), x, y, z, 0.12)); }
  drift(m, 6, 8, 7, 8, 7, 3); drift(m, 27, 10, 7, 9, 5, 5); m.beam([25, 20, 3], [33, 27, 1], 0.8, (x, y, z) => (x < 29 ? RUST[1] : grey(x, y, z))); return m;
}

/** 割れた鐘の鋳型：穴から掘り上げた鐘は口が裂け、流れ出した青銅が床で固まった。粘土の殻が半分残る。 */
function bellmould(): VoxelModel {
  const m = new VoxelModel(40, 34, 27), cx = 17, cy = 15, br = (x: number, y: number, z: number): number => (vn(x, y, z, 4, 3) > 0.62 ? jit(pick(VERDI, x, y, z), x, y, z, 0.08) : jit(pick(BRONZE, x >> 1, y >> 1, z >> 1), x, y, z, 0.07));
  floor(m, 18, 16, 17, 15, col([...ASHY, ...BURNT]), 7, 0.5);
  for (let z = 0; z < 25; z++) { const t = z / 22, r = z < 4 ? 12 - z * 0.7 : z < 18 ? 9 - (z - 4) * 0.16 : 6.6 * Math.sqrt(Math.max(0, 1 - ((z - 18) / 5) ** 2)); for (let y = 0; y < 32; y++) for (let x = 0; x < 34; x++) { const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx), crack = Math.abs(a - 1.1 - Math.sin(z * 0.9) * 0.06) < 0.24 * (1 - t); if (d <= r && d > r - 1.7 && !crack) m.put(x, y, z, z === 5 || z === 6 || z === 15 ? shade(br(x, y, z), 0.72) : br(x, y, z)); const shell = r + 3.4 + (hh(Math.round(a * 3), z >> 2, 0) - 0.5); if ((a < -0.5 || a > 2.7) && z < 17 + Math.sin(a * 4) * 4 && d > r + 0.4 && d < shell) m.put(x, y, z, d > shell - 1 ? jit(pick([0x6e4c3a, 0x7c5844, 0x5e4032], x >> 1, y >> 1, z >> 1), x, y, z, 0.08) : 0x2c2420); } }
  m.box(cx - 1, cy - 3, 23, cx + 1, cy + 3, 25, br); for (let y = 24; y < 34; y++) for (let x = 14; x < 40; x++) if (Math.hypot((x - 27) / 11, (y - 27) / 5.4) + (vn(x, y, 0, 3, 1) - 0.5) * 0.5 < 0.9) { m.put(x, y, 0, jit(pick([0x9a7436, 0xa8823e, 0x86642e], x >> 1, y >> 1, 0), x, y, 0, 0.08)); if (Math.hypot((x - 26) / 7, (y - 27) / 3) < 0.9) m.put(x, y, 1, 0xa27c3a); }
  m.beam([33, 10, 0], [36, 14, 0], 1.3, iron); m.beam([31, 7, 1], [37, 17, 1], 0.6, grey); return m;
}

/** 風よけの石垣：弓なりに積んだ空積みの壁。風下に毛布と焚き火の跡、凍えて座ったままの骸。 */
function windwall(): VoxelModel {
  const m = new VoxelModel(48, 28, 16), cx = 23, cy = 27;
  for (let y = 0; y < 26; y++) for (let x = 0; x < 48; x++) { const d = Math.hypot((x - cx) / 1.05, y - cy), a = Math.atan2(y - cy, x - cx); if (d < 18.4 || d > 23.4 || a > -0.38) continue; const h = 12 + Math.sin(a * 5) * 1.6 - (a > -0.9 ? (a + 0.9) * 14 : 0), b = Math.abs(d - 20.9) / 2.6; for (let z = 0; z < h - b; z++) { const k = Math.round(a * 20 / 3 + ((z >> 1) % 2) * 0.5); m.put(x, y, z, jit(shade(pick(SLATE, k + 90, z >> 1, 4), z & 1 ? 1.1 : 0.7), x, y, z, 0.05)); } if (hh(x >> 1, y >> 1, 0) < 0.4 && b < 0.6 && h > 9) for (let z = Math.floor(h); z < h + 1.6; z++) m.put(x, y, z, slate(x, y, z)); }
  drift(m, 24, 4, 16, 3.4, 5, 9); floor(m, 27, 21, 5, 3.4, burnt, 3, 0.9); for (let i = 0; i < 8; i++) rock(m, 27 + Math.cos(i * 0.79) * 5, 21 + Math.sin(i * 0.79) * 3.6, 0.6, 1.2, 1.1, 1.1, SLATE, i); m.beam([24, 20, 1], [30, 22, 1], 0.6, burnt);
  // 毛布にくるまった骸
  m.ell(15, 14, 4, 3.4, 3, 5, (x, y, z) => jit((z % 4) < 1 ? 0x8a7a5c : pick([0x54443a, 0x4a3b32], x >> 1, z >> 1, 0), x, y, z, 0.08)); m.box(13, 16, 0, 16, 21, 2, 0x4a3b32); skull(m, 15, 15, 9, true); drift(m, 13, 20, 5, 4, 2, 2); return m;
}

/** 角の供え物：低い竿に山羊と羊の頭骨を掛け、下に脚の骨を束ねる。群れが死んだ年の数だけある。 */
function ramskulls(): VoxelModel {
  const m = new VoxelModel(36, 18, 25), horn = col([0x4c4238, 0x5a4f42, 0x3e362e]);
  floor(m, 18, 11, 16, 6, ash, 3, 0.5); for (const x of [4, 31]) { m.beam([x - 2, 5, 0], [x, 7, 17], 0.8, grey); m.beam([x + 2, 9, 0], [x, 7, 17], 0.8, grey); } m.beam([1, 7, 16], [35, 7, 15], 0.7, greyX);
  const ram = (x: number, y: number, z: number, s: number): void => { m.ell(x, y, z, 1.8 * s, 1.6, 1.8 * s, bone); m.beam([x, y + 1, z], [x, y + 1.6, z - 4 * s], 0.9 * s, bone); m.put(x - 1, y + 2, z, 0x15110d); m.put(x + 1, y + 2, z, 0x15110d); for (const k of [-1, 1]) line(m, [[x + k, y, z + 1.4], [x + k * 3.4 * s, y, z + 2.4 * s], [x + k * 5 * s, y + 1, z], [x + k * 4.2 * s, y + 2, z - 2.6 * s], [x + k * 3 * s, y + 2.4, z - 1.4 * s]], 0.7 * s, horn); };
  ram(10, 8, 14, 1.15); ram(23, 8, 13, 1.3); m.beam([17, 7, 15], [17, 7, 23], 0.5, grey); ram(17, 7, 22, 0.8);
  for (let i = 0; i < 9; i++) m.beam([9 + i * 0.4, 13 + (i % 3), 0.5 + Math.floor(i / 3)], [22 + i * 0.5, 13 + (i % 3), 0.5 + Math.floor(i / 3)], 0.5, bone); for (const x of [13, 19]) m.box(x, 12, 0, x, 16, 3, ROPE[0]); ram(28, 14, 2, 1); return m;
}

/** 坑木の山：皮をむいた丸太を木口をそろえて積む。端に印の刻み、上に斧と巻いた鎖。 */
function pitprops(): VoxelModel {
  const m = new VoxelModel(40, 26, 20); let n = 0;
  for (const x of [8, 28]) m.box(x, 2, 0, x + 1, 23, 1, dark); for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - r; i++) { const y = 4.5 + i * 4.1 + r * 2, z = 3.4 + r * 3.7, off = Math.round((hh(n, 0, 0) - 0.5) * 5); if (r === 3 && i === 1) continue; m.beam([4 + off, y, z], [34 + off, y, z], 1.9, (x, yy, zz) => (x >= 34 + off || x <= 4 + off ? (Math.hypot(yy - y, zz - z) < 0.9 ? 0x5a4630 : 0x8a7452) : jit(shade(pick([0x7a6c56, 0x6c5f4b, 0x857762], x >> 3, Math.round(yy - y), n), 0.95), x, yy, zz, 0.06))); n++; }
  for (const x of [5, 35]) m.beam([x, 24, 0], [x, 22, 9], 0.7, dark); m.beam([14, 12, 17], [24, 15, 16], 0.5, grey); m.box(13, 10, 16, 15, 13, 18, iron); for (let i = 0; i < 20; i++) m.put(29 + Math.cos(i * 0.6) * (2 + i * 0.05), 20 + Math.sin(i * 0.6) * 2, 11 + (i & 1), IRON[i % 3]); drift(m, 20, 23, 15, 3, 3, 8); return m;
}

/** 煤けた煙突：家は焼け落ち、炉と煙突だけが立つ。炉棚に鍋、床に屋根の焦げた梁。 */
function chimney(): VoxelModel {
  const m = new VoxelModel(44, 34, 46);
  floor(m, 22, 19, 21, 14, col([...BURNT, ...ASHY]), 9, 0.75);
  for (let z = 0; z < 44; z++) { const w = z < 14 ? 11 : z < 21 ? 11 - (z - 14) * 0.8 : 5.2, d = z < 14 ? 5.4 : z < 21 ? 5.4 - (z - 14) * 0.24 : 3.6, top = z > 38; for (let y = 2; y < 17; y++) for (let x = 6; x < 32; x++) { const dx = Math.abs(x - 18.5), dy = Math.abs(y - 8); if (dx > w || dy > d || (z > 22 && dx < w - 2 && dy < d - 2)) continue; if (top && hh(x >> 1, y >> 1, z >> 1) < (z - 38) * 0.2) continue; if (z < 11 && y > 8 && dx < 6 - (z > 8 ? z - 8 : 0)) { if (y < 10) m.put(x, y, z, burnt(x, y, z)); continue; } const soot = Math.max(0, 1 - Math.abs(dx) / 6) * (y > 11 && z > 9 && z < 26 ? 0.8 : 0.15) + (z > 36 ? 0.5 : 0); m.put(x, y, z, mix(dry(z < 20 ? SLATE : [0x6a5048, 0x5e463f, 0x745850], 3)(x, y, z), BURNT[0], soot)); } }
  m.box(7, 12, 12, 30, 15, 13, dark); m.cyl(18, 11, 2, 5, 2.6, (x, y, z) => (z === 5 && Math.hypot(x - 18, y - 11) < 1.7 ? 0x0a0909 : IRON[(x + y) % 3])); m.beam([18, 11, 6], [18, 11, 11], 0.5, iron); m.cyl(9, 13, 14, 16, 1.4, 0x8a6a4a); m.cyl(27, 13, 14, 17, 1.2, 0x5a6470);
  // 焼け残りの壁の根と、落ちた梁
  for (let x = 1; x < 43; x++) for (const y of [2, 31]) if (y === 2 ? x > 31 || x < 6 : x > 25) for (let z = 0; z < 2 + vn(x, y, 0, 3, 4) * 8 - (y === 31 ? 2 : 0); z++) for (let k = 0; k < 3; k++) m.put(x, y + k, z, mix(dry(SLATE, 5)(x, y, z), BURNT[0], hh(x >> 1, z, 0) * 0.6)); m.beam([30, 6, 16], [41, 27, 1], 1.2, burnt); m.beam([5, 28, 1], [27, 22, 2], 1.2, burnt); m.beam([12, 18, 1], [16, 32, 1], 1, burnt);
  for (const [x, y] of [[33, 14], [35, 20]] as const) m.box(x, y, 0, x + 5, y + 1, 1, burnt); drift(m, 36, 9, 6, 6, 4, 4); return m;
}

/** 焼けた門柱：炭になった柱の一本は折れ、横木の片端が落ちて止まる。鉄の飾りと家の印だけが焼け残った。 */
function burntgate(): VoxelModel {
  const m = new VoxelModel(44, 14, 37), ch = (x: number, y: number, z: number): number => (hh(x, y, z, 8) < 0.018 ? C.ember : jit(shade(pick([...BURNT, 0x3a3634], x, y, z >> 2), hh(x, y, z >> 1) < 0.2 ? 1.5 : 1), x, y, z, 0.1));
  for (let z = 0; z < 33; z++) { const r = z > 28 ? 1.6 : 2.4; m.box(6 - r + 0.5, 6 - r + 0.5, z, 6 + r, 6 + r, z, ch); } for (let z = 0; z < 17; z++) m.box(35, 4, z, 38, 8, z, (x, y, zz) => (z > 11 && hh(x, y, 0) * 6 < z - 11 ? 0 : ch(x, y, zz))); m.beam([4, 6, 30], [37, 6, 14], 1.7, ch); m.beam([7, 6, 18], [14, 6, 25], 0.9, ch);
  for (const x of [15, 21]) m.beam([x, 6, 27 - (x - 8) * 0.45], [x, 7, 17 - (x - 8) * 0.4], 0.5, iron); disc(m, [18, 7.4, 13], 4.6, [0, 1, 0.1], (u, v, d) => (d > 0.8 ? IRON[0] : Math.abs(u) < 0.2 || (v > 0 && Math.abs(u) < v * 0.8) ? RUST[2] : 0)); drift(m, 6, 9, 6, 4, 4, 2); drift(m, 36, 9, 7, 4, 5, 3); floor(m, 22, 8, 16, 5, burnt, 4, 0.35); for (const z of [10, 22]) m.box(3, 3, z, 9, 9, z, (x, y) => (x === 3 || x === 9 || y === 3 || y === 9 ? RUST[(x + y) % 3] : 0)); return m;
}

/** 坑道の枠：岩を支える三つ組の坑木。上の木は重みで裂け、間から石と灰がこぼれた。枝の灯掛けは空。 */
function pitframe(): VoxelModel {
  const m = new VoxelModel(46, 16, 35), W = grain([0x6a5c48, 0x5d503f, 0x766752], 'z');
  m.beam([7, 7, 0], [10, 7, 27], 2, W); m.beam([38, 7, 0], [35, 7, 27], 2, W); m.beam([13, 9, 0], [14, 8, 26], 1.2, grain(DARK, 'z')); m.beam([3, 7, 29], [22, 7, 26.6], 2, grain([0x6a5c48, 0x5d503f, 0x766752], 'x')); m.beam([24, 7, 26.4], [43, 7, 29], 2, grain([0x6a5c48, 0x5d503f, 0x766752], 'x')); m.beam([21, 8, 25], [26, 7, 28], 0.6, 0x9a8258); m.beam([10, 7, 20], [16, 7, 26], 0.9, W); m.beam([35, 7, 20], [30, 7, 26], 0.9, W);
  for (let i = 0; i < 9; i++) m.box(4 + i * 4, 3 + (i & 1), 31, 7 + i * 4, 12, 31, greyX); for (let i = 0; i < 26; i++) { const x = 5 + hh(i, 1, 0) * 36; if (Math.abs(x - 23) > 3) rock(m, x, 5 + hh(i, 2, 0) * 5, 33, 2.2, 2, 1.6, SLATE, i); } for (let i = 0; i < 9; i++) rock(m, 19 + hh(i, 3, 0) * 9, 5 + hh(i, 4, 0) * 8, 1 + (i % 3), 2, 1.9, 1.8, SLATE, i); for (let z = 5; z < 27; z++) if (hh(z, 0, 0) < 0.6) m.put(23 + (hh(z, 1, 0) < 0.5 ? 1 : 0), 7, z, ASHY[z % 4]);
  m.beam([36, 9, 17], [36, 12, 18], 0.5, iron); for (let i = 0; i < 6; i++) m.put(8, 9, 10 + i * 2, 0xa08a62); return m;
}

/** 倒れた鉱石車：木の軌条から外れて横倒しになった箱。鉱石がこぼれ、車輪が一つ宙に浮く。 */
function oretub(): VoxelModel {
  const m = new VoxelModel(50, 34, 21);
  for (let i = 0; i < 9; i++) m.box(1 + i * 5.6, 3, 0, 3 + i * 5.6, 15, 0, grain(DARK, 'y')); for (const y of [5, 12]) m.box(0, y, 1, y === 5 ? 48 : 33, y + 1, 2, (x, yy, z) => (z === 2 && hh(x >> 2, yy, 0) < 0.7 ? RUST[x % 3] : greyX(x, yy, z)));
  // 箱：開いた口を南へ向けて倒れる
  for (let x = 9; x <= 31; x++) for (let y = 9; y <= 23; y++) for (let z = 1; z <= 17; z++) { const t = (y - 9) / 14, lo = 3 - t * 2, hi = 14 + t * 3; if (z < lo || z > hi) continue; const e = x < 11 || x > 29 || z < lo + 1.6 || z > hi - 1.6 || y < 11; if (!e) continue; m.put(x, y, z, x === 9 || x === 31 || y === 22 || (x % 9 === 2 && (z > hi - 1.5 || z < lo + 1.5)) ? iron(x, y, z) : greyX(x, y, z)); }
  for (const [x, z] of [[13, 15], [27, 15], [13, 4], [27, 4]] as const) { disc(m, [x, 6, z], 3.6, [0.1, 1, 0], (u, v, d) => (d > 0.72 || d < 0.3 || Math.abs(u * v) < 0.02 ? IRON[Math.round(d * 5) % 3] : 0), 0.7); m.beam([x, 6, z], [x, 9, z], 0.7, iron); }
  for (let i = 0; i < 30; i++) { const a = hh(i, 1, 0), y = 16 + a * 16; rock(m, 20 + (hh(i, 2, 0) - 0.5) * (12 + a * 16), y, 1.5 + (1 - a) * 5 * hh(i, 3, 0), 1.8 + hh(i, 4, 0), 1.7, 1.7, i % 3 === 0 ? RUST : i % 5 === 0 ? VERDI : SLATE, i); } m.beam([38, 22, 1], [46, 30, 1], 0.6, grey); m.beam([44, 32, 1], [48, 27, 2], 0.8, iron); return m;
}

/** 切り出しかけの石：上の角に並ぶ矢穴へ鉄の楔が差さり、割れ目が半ばまで走る。横に槌とてこ、削り屑。 */
function quarryblock(): VoxelModel {
  const m = new VoxelModel(40, 32, 21), st = [0x767a80, 0x6c7076, 0x82868b, 0x646870];
  floor(m, 20, 18, 19, 13, col([0x8a8d90, 0x9a9c9e, 0x707378]), 6, 0.45);
  for (let z = 0; z < 17; z++) for (let y = 4; y <= 21; y++) for (let x = 5; x <= 33; x++) { const crack = Math.abs(x - 20 - Math.sin(z * 0.7) * 0.8) < 0.8 && (z > 6 || y > 16), chip = x + y + z > 66 || (x < 8 && z > 13 && hh(y >> 1, z, 0) < 0.5); if (chip) continue; if (crack && (y > 19 || z > 14)) { m.put(x, y, z, 0x1e2024); continue; } const tool = y === 21 && (x + z * 2) % 7 === 0; m.put(x, y, z, jit(shade(pick(st, x >> 3, y >> 3, z >> 3), tool ? 0.74 : z === 16 ? 1.1 : 1), x, y, z, 0.04)); }
  for (let y = 5; y <= 20; y += 3) { m.box(19, y, 16, 21, y + 1, 16, 0x1e2024); if (y !== 11) m.box(20, y, 16, 20, y + 1, 19, iron); }
  m.beam([28, 7, 17], [30, 16, 17], 0.5, grey); m.box(26, 5, 17, 31, 7, 19, col(IRON)); m.beam([34, 27, 0], [36, 12, 10], 0.6, iron); for (let i = 0; i < 14; i++) rock(m, 6 + hh(i, 1, 0) * 28, 24 + hh(i, 2, 0) * 6, 0.7, 1 + hh(i, 3, 0) * 1.6, 1.4, 1.3, st, i); m.box(3, 23, 0, 10, 28, 4, (x, y, z) => jit(pick(st, x >> 2, y >> 2, z >> 2), x, y, z, 0.05)); return m;
}

/** 彫りかけの像：岩に横たわる、顔のまだない人の像。胸から下は四角い石のまま、のみが刺さって止まる。 */
function statue(): VoxelModel {
  const m = new VoxelModel(26, 48, 21), st = col([0x9a9c9e, 0x909295, 0xa4a6a8], 0.04), rough = (x: number, y: number, z: number): number => jit(shade(pick([0x565b63, 0x4e535b, 0x60656d], x >> 2, y >> 2, z >> 2), (y + z) % 3 === 0 ? 0.8 : 1), x, y, z, 0.05);
  for (let y = 2; y < 46; y++) for (let x = 2; x < 24; x++) { const w = 9.6 + (vn(x, y, 0, 6, 1) - 0.5) * 2; if (Math.abs(x - 12.5) > w) continue; const h = y < 27 ? 4 + (Math.abs(x - 12.5) > 8 ? vn(x, y, 0, 3, 2) * 2 : 0) : Math.min(12, 4 + (y - 26) * 1.6) + (hh(x >> 2, y >> 2, 0) < 0.5 ? 1 : 0); for (let z = 0; z < h; z++) m.put(x, y, z, rough(x, y, z)); }
  // 頭巾をかぶった頭、組んだ手、襞だけが磨かれている
  m.ell(12.5, 7.5, 9, 4, 4.4, 4.6, st); m.ell(12.5, 8.6, 13, 2, 2.4, 1.2, 0x6a6c70); m.ell(12.5, 18, 8, 7, 8, 5, st); for (let y = 22; y < 31; y++) for (let x = 6; x <= 19; x++) for (let z = 5; z < 11 - (y > 28 ? 1 : 0); z++) m.put(x, y, z, shade(st(x, y, z), x % 3 === 0 && z > 8 ? 0.62 : 1));
  for (const k of [-1, 1]) line(m, [[12.5 + k * 7, 14, 9], [12.5 + k * 7.6, 21, 9.6], [12.5 + k * 2, 21, 13]], 1.7, (x, y, z) => shade(st(x, y, z), 1.08)); m.box(11, 17, 14, 14, 22, 15, (x, y, z) => shade(st(x, y, z), x === 12 && z === 15 ? 0.6 : 1.12));
  m.beam([13, 30, 12], [15, 32, 18], 0.6, iron); m.box(17, 35, 14, 21, 37, 16, grey); m.beam([19, 37, 14], [19, 44, 14], 0.6, grain(WOOD, 'y')); for (let i = 0; i < 12; i++) rock(m, 2 + hh(i, 1, 0) * 21, 26 + hh(i, 2, 0) * 20, 0.7, 1.3, 1.3, 1.1, SLATE, i); return m;
}

/** 大ふいご：水車のない高地で、人が踏んだ二つ折りの革の鞴。革は裂け、口の管が炉の方を向いて空しく開く。 */
function bellows(): VoxelModel {
  const m = new VoxelModel(48, 26, 25), cy = 12, leather = [0x5a3a28, 0x4c3022, 0x684630];
  for (let x = 8; x <= 38; x++) { const t = (x - 8) / 30, w = 10 - t * t * 8.4, lo = 5, hi = 7 + (1 - t) * 10; for (let y = Math.ceil(cy - w); y <= cy + w; y++) { const rim = Math.abs(y - cy) > w - 1.4 || x === 8; m.put(x, y, lo, greyX(x, y, lo)); m.put(x, y, lo - 1, rim ? IRON[1] : greyX(x, y, lo)); const zt = Math.round(hi); m.put(x, y, zt, greyX(x, y >> 1, 3)); m.put(x, y, zt + 1, rim || x % 9 === 0 ? iron(x, y, zt) : 0); if (rim) for (let z = lo + 1; z < zt; z++) { if (y > cy && x > 13 && x < 21 && z > 7 && hh(x >> 1, z >> 1, 0) < 0.7) continue; m.put(x, y - Math.sign(y - cy) * (z & 1), z, jit(shade(pick(leather, x >> 2, z, 0), z & 1 ? 0.62 : 1.08), x, y, z, 0.07)); } } }
  m.beam([38, cy, 6], [46, cy, 3], 1.7, iron); m.box(46, cy - 1, 2, 47, cy + 1, 4, 0x0a0909); for (const x of [12, 29]) { m.beam([x, 2, 0], [x, 5, 5], 0.9, dark); m.beam([x, 22, 0], [x, 19, 5], 0.9, dark); m.beam([x, 3, 3], [x, 21, 3], 0.8, grain(DARK, 'y')); } m.beam([1, cy, 20], [18, cy, 16], 0.9, greyX); m.beam([2, cy, 19], [2, cy, 9], 0.5, ROPE[0]); m.box(1, cy - 2, 8, 4, cy + 2, 8, grey); rock(m, 23, cy, 15, 3, 3, 2.4, SLATE, 4); drift(m, 12, 22, 9, 3.6, 4, 6); return m;
}

/** 灰に埋まった荷車：逃げる途中で積もった灰に沈んだ。寝台・籠・椅子を積み、軛の前に骨が一つ。 */
function ashcart(): VoxelModel {
  const m = new VoxelModel(54, 32, 25), r = (x: number, y: number, z: number): V3 => [x, y, z + (x - 22) * 0.12];
  for (let x = 9; x <= 35; x++) for (let y = 7; y <= 22; y++) { const z = 7 + (x - 22) * 0.14; m.put(x, y, z, x % 4 === 0 ? shade(GREY[1], 0.7) : grey(x, y, 0)); if (y === 7 || y === 22 || x === 9) for (let k = 1; k < 7; k++) if (k === 6 || k === 3 || (x + y) % 4 === 0) m.put(x, y, z + k, greyX(x, y, k)); }
  wheel(m, [27, 25, 6], 6.4, [0, 1, 0.12]); wheel(m, [27, 4, 6], 6.4, [0, 1, 0]); m.beam([35, 11, 9], [49, 12, 3], 0.9, greyX); m.beam([35, 18, 9], [49, 17, 3], 0.9, greyX); m.beam([48, 8, 3], [48, 21, 3], 0.9, dark);
  // 積み荷：寝台の枠を立て、椅子を逆さに、布の包み、籠
  for (const y of [9, 20]) m.beam(r(13, y, 8), r(15, y, 22), 0.7, grain(WOOD, 'z')); m.box(13, 9, 17, 14, 20, 18, grain(WOOD, 'y')); m.box(12, 9, 12, 13, 20, 13, grain(WOOD, 'y')); m.ell(21, 12, 11, 4, 4, 3.6, col([0x6a5a50, 0x5c4d45])); m.ell(24, 18, 11, 4, 3, 3.4, col(RED)); m.box(19, 17, 13, 27, 17, 13, ROPE[0]); m.box(28, 10, 10, 33, 15, 11, grain(WOOD, 'x')); for (const [x, y] of [[28, 10], [33, 10], [28, 15], [33, 15]] as const) m.box(x, y, 12, x, y, 18, grain(WOOD, 'z'));
  for (let y = 0; y < 32; y++) for (let x = 0; x < 42; x++) { const h = 10 * Math.exp(-(((x - 6) / 11) ** 2)) * Math.exp(-(((y - 16) / 11) ** 2)) + 3.4 * Math.exp(-(((x - 24) / 13) ** 2) - ((y - 27) / 5) ** 2); if (h < 0.7) continue; for (let z = 0; z <= h; z++) m.put(x, y, z, ash(x, y, z)); } for (let y = 9; y < 21; y++) for (let x = 10; x < 34; x++) if (hh(x >> 1, y >> 1, 0) < 0.35) for (let z = 23; z > 6; z--) if (m.get(x, y, z)) { m.put(x, y, z + 1, ash(x, y, z)); break; } skull(m, 47, 25, 0, true); m.beam([44, 27, 0], [50, 29, 0], 0.5, bone); return m;
}

/** 骨壺の段：石の段に名のない壺が並ぶ。いくつかは割れ、灰が段を伝って下まで流れた。 */
function urnsteps(): VoxelModel {
  const m = new VoxelModel(38, 26, 24), P = [[0x6a4a3c, 0x5e4034], [0x4c535e, 0x424852], [0x8a8478, 0x7c766b], [0x3a3634, 0x322e2c]];
  for (let k = 0; k < 3; k++) m.box(2 + (k === 2 ? 1 : 0), 2, 0, 35 - (k === 2 ? 2 : 0), 21 - k * 7, 3 + k * 4, (x, y, z) => (y > 18 - k * 7 || x < 4 || x > 33 || z > 1 + k * 4 ? dry(SLATE, k)(x, y, z) : SLATE[0]));
  const urn = (x: number, y: number, z: number, h: number, i: number): void => { const p = P[i % 4], broke = hh(i, 7, 0) < 0.28; for (let k = 0; k < h; k++) { const t = k / h, r = t < 0.2 ? 1.3 : t < 0.7 ? 2.3 : t < 0.85 ? 1.4 : 1.7; if (broke && k > h * 0.55) continue; m.cyl(x, y, z + k, z + k, r, (a, b, c) => jit(shade(p[(a + b) & 1], k === Math.floor(h * 0.5) ? 1.35 : 1), a, b, c, 0.05)); } if (broke) for (let j = 0; j < 14; j++) m.put(x + (hh(i, j, 1) - 0.5) * 6, y + 1 + hh(i, j, 2) * 6, z + (hh(i, j, 3) < 0.3 ? 1 : 0), ash(j, i, 0)); else if (i % 3) m.ell(x, y, z + h, 1.4, 1.4, 0.9, shade(p[0], 1.25)); };
  let i = 0; for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) { i++; if (hh(i, 3, 0) < 0.14) continue; urn(6 + j * 5.2 + (hh(i, 1, 0) - 0.5) * 1.6, 18.5 - k * 7, 4 + k * 4, 5 + Math.round(hh(i, 2, 0) * 4), i); } for (let y = 21; y < 26; y++) for (let x = 14; x < 27; x++) if (hh(x, y, 5) < 1.1 - (y - 21) * 0.2) m.put(x, y, 0, ash(x, y, 0)); return m;
}

/** 風に裂けた幟：石で根を固めた三本の竿。布は同じ向きへ流れ、端がほつれて糸になっている。 */
function windpoles(): VoxelModel {
  const m = new VoxelModel(48, 24, 46);
  ([[6, 9, 41, 0], [16, 14, 34, 1], [24, 8, 44, 2]] as const).forEach(([x, y, h, k]) => { const lx = 3 + k; m.beam([x, y, 0], [x + lx, y, h], 0.7, grey); for (let i = 0; i < 7; i++) rock(m, x + Math.cos(i * 0.9) * 2.6, y + Math.sin(i * 0.9) * 2.6, 1, 1.7, 1.6, 1.6 + (i % 2), SLATE, i + k * 9); const pal = [[0x7a4a38, 0x6c4030], [0x5a6674, 0x4e5966], [0x9a9080, 0x8c8272]][k]; for (let u = 0; u < 20; u++) for (let v = 0; v < 13; v++) { const edge = 12 + hh(v, k, 0, 3) * 8, z = h - 2 - v - u * 0.22 - Math.sin(u * 0.45 + k) * 1.2; if (u > edge && (v + k) % 3) continue; if (hh(u >> 1, v >> 1, k, 4) < u * 0.012) continue; m.put(x + lx + u + 1 - v * 0.1, y + Math.sin(u * 0.5 + v * 0.12 + k) * 1.6, z, jit(shade(v === 1 || v === 11 ? BURNT[3] : pal[(u >> 3) & 1], 0.85 + 0.25 * Math.cos(u * 0.5 + k)), u, v, k, 0.07)); } }); drift(m, 32, 15, 11, 4, 2, 7); return m;
}

/** 壊れた天球儀：環の一つが外れて地に刺さる。台の石には、星ではなく灰の降る日が刻まれた。 */
function armillary(): VoxelModel {
  const m = new VoxelModel(36, 32, 40), br = (x: number, y: number, z: number): number => (hh(x >> 1, y >> 1, z >> 1, 3) < 0.45 ? jit(VERDI[(x + z) & 1], x, y, z, 0.08) : jit(pick(BRONZE, x, y, z), x, y, z, 0.06));
  for (let z = 0; z < 9; z++) for (let y = 4; y < 25; y++) for (let x = 5; x < 26; x++) { const e = Math.max(Math.abs(x - 15), Math.abs(y - 14), (Math.abs(x - 15) + Math.abs(y - 14)) * 0.72), r = z < 3 ? 9 : z < 7 ? 5 : 6.4; if (e < r) m.put(x, y, z, z === 5 && y > 17 && x % 3 === 0 ? 0x23262c : dry(SLATE, 2)(x, y, z)); } m.box(14, 13, 9, 16, 15, 13, br);
  const ring = (at: V3, r: number, n: V3, gap0 = 9, gap1 = 9): void => { const l = Math.hypot(...n), [a, b, c] = [n[0] / l, n[1] / l, n[2] / l], u: V3 = Math.abs(c) < 0.9 ? [-b, a, 0] : [1, 0, 0], ul = Math.hypot(...u), U: V3 = [u[0] / ul, u[1] / ul, u[2] / ul], V: V3 = [b * U[2] - c * U[1], c * U[0] - a * U[2], a * U[1] - b * U[0]]; for (let i = 0; i < r * 12; i++) { const t = (i / (r * 12)) * 6.283; if (t > gap0 && t < gap1) continue; for (const q of [r, r - 0.9]) m.put(at[0] + (U[0] * Math.cos(t) + V[0] * Math.sin(t)) * q, at[1] + (U[1] * Math.cos(t) + V[1] * Math.sin(t)) * q, at[2] + (U[2] * Math.cos(t) + V[2] * Math.sin(t)) * q, br(i >> 2, 0, 0)); } };
  const o: V3 = [15, 14, 24]; ring(o, 11, [0, 1, 0.05]); ring(o, 10, [1, 0.25, 0.2], 0.4, 1.7); ring(o, 9.4, [0.25, 0.1, 1]); ring(o, 7, [0.5, -0.4, 0.7]); m.beam([9, 12, 13], [21, 16, 35], 0.6, br); m.ell(15, 14, 24, 2.6, 2.6, 2.6, burnt); ring([28, 23, 6], 8, [0.5, 0.7, 0.35], 4.2, 5.2); drift(m, 28, 25, 7, 5, 3, 3); return m;
}

/** 挽きかけの巨きな骨：山から出た獣の腿の骨を鋸で挽いて売った。鋸は半ばで噛んだまま、屑が白く積もる。 */
function giantbone(): VoxelModel {
  const m = new VoxelModel(52, 26, 20), b = (x: number, y: number, z: number): number => jit(shade(pick(BONE, x >> 2, y >> 1, z >> 1), hh(x >> 1, y, z) < 0.08 ? 0.7 : 1), x, y, z, 0.05);
  for (const x of [12, 36]) { m.beam([x, 4, 0], [x, 17, 8], 0.9, dark); m.beam([x, 20, 0], [x, 7, 8], 0.9, dark); } m.beam([5, 12, 10], [44, 12, 10], 3, b); m.ell(5, 9.4, 11, 4.4, 4, 4.4, b); m.ell(5, 15.4, 10.6, 4, 3.6, 4, b); m.ell(45, 9, 10.6, 4.6, 4, 5, b); m.ell(46, 15.6, 10.4, 4.6, 4, 4.4, b);
  for (let y = 6; y < 19; y++) for (let z = 9; z < 15; z++) if (m.get(27, y, z)) m.put(27, y, z, 0); m.box(27, 1, 10, 27, 24, 14, (x, y, z) => (z === 10 && y % 2 ? 0 : hh(y >> 1, z, x) < 0.35 ? RUST[0] : 0x7c7e84)); for (const y of [0, 24]) m.box(26, y, 9, 28, y + 1, 16, grey); mound(m, 27, 13, 6, 5, 2, col([0xb8b0a0, 0xa8a090]), 2);
  for (let i = 0; i < 3; i++) { m.beam([33 + i * 5, 23, 2], [36 + i * 5, 23, 2], 2, b); for (let y = 22; y <= 24; y++) m.put(37 + i * 5, y, 2, 0x5a4a38); } drift(m, 6, 20, 6, 4, 3, 5); return m;
}

/** 灰汁（あく）の甕の棚：灰から漉した灰汁の甕を石の棚に並べる。一つが割れ、床の石が白く灼けている。 */
function lyejars(): VoxelModel {
  const m = new VoxelModel(42, 22, 29), pot = (x: number, y: number, z: number, h: number, r: number, p: readonly number[], broke = false): void => { for (let k = 0; k < h; k++) { const t = k / (h - 1), q = t > 0.86 ? r * 0.7 : r * (0.62 + 0.38 * Math.sin(Math.min(1, t * 1.25) * Math.PI)); for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const d = Math.hypot(a - x, b - y); if (d > q || (broke && b > y - 1 && k > 2 + hh(a, 0, 0) * 3)) continue; m.put(a, b, z + k, broke && d < q - 1.2 ? 0x1c1917 : k === h - 1 && d < q - 1 ? 0xa4a69c : k > h * 0.55 ? jit(p[0], a, b, k, 0.05) : jit(p[1], a, b, k, 0.06)); } } }, A = [0x7e8276, 0x5e4a3e], B = [0x5e6872, 0x4a4038], D = [0x8a7c66, 0x6a5444];
  for (const z of [0, 13]) { m.box(1, 2, z + (z ? 0 : 2), 40, 12, z + (z ? 1 : 3), slate); for (const x of z ? [2, 20, 37] : [3, 20, 36]) m.box(x, 3, z ? 4 : 0, x + 2, 11, z ? 12 : 1, dry(SLATE, x)); } pot(9, 7, 4, 8, 3.6, A); pot(16, 7, 4, 8, 3.2, D); pot(27, 7, 4, 8, 3.6, B); pot(33, 8, 4, 7, 2.6, A); pot(6, 7, 15, 11, 4, B); pot(14, 7, 15, 9, 3.4, A); pot(23, 7, 15, 12, 4.4, D); pot(33, 7, 15, 10, 3.8, B, true);
  for (let i = 0; i < 8; i++) for (let k = 0; k < 13 + hh(i, 0, 0) * 3; k++) m.put(30 + i, 12, 15 - k, hh(i, k, 0) < 0.8 ? 0xb0b2a8 : 0); floor(m, 33, 17, 7, 4, col([0xb4b6ac, 0xa4a69c, 0xc0c2b8]), 3, 0.85); pot(12, 17, 0, 9, 3.8, D); m.cyl(21, 17, 0, 3, 3.4, (x, y, z) => (Math.hypot(x - 21, y - 17) > 2.2 ? grey(x, y, z) : z === 3 ? ash(x, y, z) : 0)); return m;
}

/** 石板を積んだ柱：洞の天井を支えるため、割った粘板岩を隙間なく積み上げた。脇に木の楔と、数の刻み。 */
function slabpillar(): VoxelModel {
  const m = new VoxelModel(26, 24, 39);
  for (let k = 0; k < 13; k++) { const z = k * 3 - 0, w = (k < 2 ? 9.6 : k > 10 ? 9 : 6.6) + (hh(k, 1, 0) - 0.5) * 1.8, d = (k < 2 ? 8.6 : k > 10 ? 8.4 : 6) + (hh(k, 2, 0) - 0.5) * 1.8, ox = 12 + (hh(k, 3, 0) - 0.5) * 1.6, oy = 11 + (hh(k, 4, 0) - 0.5) * 1.6, sk = (hh(k, 5, 0) - 0.5) * 0.3, c = SLATE[Math.floor(hh(k, 6, 0) * 4)]; for (let y = 0; y < 24; y++) for (let x = 0; x < 26; x++) { const dx = x - ox + (y - oy) * sk, dy = y - oy; if (Math.abs(dx) > w || Math.abs(dy) > d || Math.abs(dx) + Math.abs(dy) > w + d - 2 - hh(k, 7, 0) * 2) continue; m.put(x, y, z, jit(shade(c, 0.6), x, y, z, 0.06)); m.put(x, y, z + 1, jit(c, x >> 1, y, z, 0.07)); m.put(x, y, z + 2, jit(shade(c, 1.16), x >> 1, y >> 1, z, 0.06)); } }
  for (let i = 0; i < 5; i++) for (let z = 13; z < 16; z++) { const x = 8 + i * 2 - (i > 3 ? 1 : 0); for (let y = 20; y > 9; y--) if (m.get(x, y, z)) { m.put(x, y, z, 0xb0b4ba); break; } } for (const [x, y] of [[8, 18], [16, 18], [4, 10]] as const) m.box(x, y, 36, x + 2, y + 1, 37, 0x7a6448); for (let i = 0; i < 6; i++) rock(m, 3 + hh(i, 1, 0) * 19, 20 + hh(i, 2, 0) * 2, 0.7, 1.6, 1.4, 1.2, SLATE, i); cover(m, ASHY, 0.12, 4); return m;
}

// 崩すのは、道脇の備蓄の丸太ではなく、楔が外れかけた土留め。
function shoring(gone: boolean): VoxelModel {
  const m = new VoxelModel(41, 30, 39), sap = grain([0xc69c65, 0x9a734c, 0xb18854], 'z');
  floor(m, 19, 15, 17, 11, ash, 224, 0.33);
  for (const x of [6, 32]) {
    m.box(x - 3, 6, 0, x + 3, 21, 1, dark);
    m.box(x - 2, 8, 1, x + 2, 13, gone ? 8 : 28, grey);
    m.box(x - 3, 7, 3, x + 3, 14, 4, iron);
    for (let k = -1; k <= 1; k++) {
      const z = gone ? 6 : 17;
      m.beam([x + k, 13, z], [x + k + 1, 14, z + hh(k, x, 1) * 7], 0.8, sap);
    }
  }
  if (gone) {
    m.beam([4, 14, 8], [35, 23, 3], 2.2, greyX);
    m.beam([9, 23, 4], [24, 5, 5], 1.9, dark);
    for (let i = 0; i < 24; i++) {
      const x = 4 + hh(i, 31, 0) * 32, y = 3 + hh(i, 18, 2) * 20;
      m.cyl(x, y, 1, 2 + Math.floor(hh(i, 5, 8) * 3), 1.6 + hh(i, 2, 2) * 2, slate);
    }
    rope(m, [6, 14, 5], [31, 24, 2], 1.3);
    return m;
  }
  m.beam([5, 11, 26], [19, 11, 12], 1.6, dark);
  m.beam([31, 11, 26], [23, 11, 19], 1.8, grey);
  m.box(0, 8, 26, 39, 14, 29, greyX);
  m.beam([17, 11, 1], [19, 11, 12], 2.1, grey);
  m.beam([21, 11, 14], [19, 11, 26], 2.1, grey);
  m.beam([17, 13, 9], [19, 13, 14], 1, sap);
  m.beam([20, 13, 12], [22, 13, 16], 1.1, sap);
  for (const z of [9, 10, 16, 17]) m.box(16, 8, z, 22, 14, z, col(ROPE));
  m.beam([19, 14, 11], [25, 25, 3], 0.94, col(ROPE));
  m.box(21, 24, 2, 30, 26, 3, col(RED));
  for (let i = 0; i < 9; i++) {
    const x = 3 + 4 * i;
    m.box(x - 2, 2, 30, x + 1, 20, 31, dark);
    m.cyl(x, 10, 32, 32 + Math.floor(hh(i, 23, 8) * 4), 3.8, slate);
  }
  return m;
}

// 他の鋳型は口が割れている。これだけは梁に吊られ、舌があれば打てる。
function testBell(): VoxelModel {
  const m = new VoxelModel(44, 25, 46);
  const bronze = (x: number, y: number, z: number) => jit(pick(vn(x, y, z, 5, 7) > 0.68 ? VERDI : BRONZE, x, y, z), x, y, z, 0.06);
  floor(m, 21, 11, 19, 10, burnt, 19, 0.5);
  for (const x of [4, 38]) {
    m.box(x - 2, 1, 0, x + 2, 22, 2, grey);
    m.box(x - 2, 9, 0, x + 2, 13, 39, grey);
    m.beam([x, 21, 3], [x, 13, 19], 1.4, dark);
    for (const z of [5, 25, 34]) m.box(x - 3, 8, z, x + 3, 14, z + 1, iron);
    m.box(x - 1, 15, 37, x + 1, 15, 39, bronze);
  }
  m.box(0, 9, 36, 43, 13, 40, greyX);
  m.box(13, 10, 33, 29, 13, 36, dark);
  for (const x of [14, 27]) m.box(x, 8, 33, x + 1, 14, 40, iron);
  m.box(18, 9, 31, 24, 13, 34, bronze);
  for (let z = 12; z <= 31; z++) {
    const r = z <= 17 ? 11 - 0.73 * (z - 12) : z < 28 ? 7.35 - 0.17 * (z - 17) : 5.48 - (z - 28) ** 2 * 0.31;
    const rib = [12, 14, 24, 27].includes(z);
    m.cyl(21, 11, z, z, r + (rib ? 0.56 : 0), (x, y, h) => {
      if (z < 28 && Math.hypot(x - 21, y - 11) < r - 1.58) return 0;
      if (rib) return jit(z === 12 ? 0xd6a969 : 0xb0804b, x, y, h, 0.04);
      const a = Math.atan2(y - 11, x - 21);
      if (z > 18 && Math.abs(z - 21 - Math.sin(a * 9) * 1.4) < 0.5) return 0x392c24;
      return bronze(x, y, h);
    });
  }
  for (const x of [5, 37]) {
    rope(m, [x, 15, 34], [x + (x < 10 ? 4 : -4), 16, 21], 1.2);
    m.box(x - 1, 16, 27, x + 1, 16, 33, col(RED));
  }
  return m;
}

function clapper(): VoxelModel {
  const m = new VoxelModel(31, 20, 15);
  floor(m, 15, 9, 14, 9, ash, 6, 0.35);
  for (const x of [8, 20]) m.box(x - 1, 4, 0, x + 1, 16, 3, grey);
  m.box(2, 9, 4, 29, 11, 6, iron);
  for (const x of [3, 4, 14, 18, 24]) m.cyl(x, 10, 4, 7, 2.2, col(BRONZE));
  for (let z = 2; z <= 10; z++) m.cyl(24, 10, z, z, Math.sqrt(20 - (z - 6) ** 2), col([0x90653b, 0xc68b4b, 0xb58755]));
  m.box(3, 9, 5, 6, 11, 6, dark);
  m.beam([18, 9, 7], [19, 16, 1], 0.86, col(RED));
  return m;
}

// 熾火は一度だけ。片方に手を出した後も、選ばれなかった物がその場に残る。
function kitchen(work: 'bake' | 'ledger', used: boolean): VoxelModel {
  const m = new VoxelModel(38, 25, 24), flax = col([0xb3a380, 0xc7b38f, 0xb5a588]);
  floor(m, 17, 12, 15, 10, ash, 61, 0.37);
  for (const x of [6, 28]) {
    m.box(x - 1, 4, 0, x + 1, 6, 10, dark);
    m.box(x - 1, 17, 0, x + 1, 19, 10, grey);
    m.box(x - 1, 3, 7, x + 1, 20, 8, dark);
  }
  for (let i = 0; i < 3; i++) m.box(2 + i % 2, 3 + i * 6, 10, 32, 8 + i * 6, 11, i === 2 ? greyX : grain(WOOD, 'x', i));
  if (work === 'bake') {
    m.box(8, 7, 12, 21, 16, 12, greyX);
    m.beam([21, 11, 12], [36, 16, 13], 0.9, greyX);
    m.cyl(10, 8, 12, 12, 4.5, flax);
    for (let j = 0; j < 62; j++) {
      const x = 5 + Math.floor(hh(j, 7, 2) * 17), y = 4 + Math.floor(hh(j, 2, 8) * 16);
      m.put(x, y, 12, 0xd4c59c);
    }
    if (!used) {
      for (const x of [11, 18]) {
        m.cyl(x, 13, 13, 14, 3.6, flax);
        m.cyl(x, 13, 15, 16, 2.9, col([0xe3cea8, 0xd9c59b]));
        for (let i = 0; i < 4; i++) m.put(x - 1 + i, 11 + i, 16, 0xa28c68);
      }
      m.cyl(26, 7, 12, 16, 2.36, col([0x6a2620, 0xad4331]));
      m.cyl(26, 7, 17, 19, 1.16, iron); m.put(26, 7, 20, 0xb99062);
    } else {
      m.beam([23, 6, 12], [27, 8, 12], 1.7, col([0x6f3727, 0x892d22]));
      m.put(28, 8, 12, 0x7d8278);
      m.box(12, 18, 12, 18, 18, 12, burnt);
    }
  } else {
    const paper = col([0xd1bb91, 0xc5ad81, 0xb69c70]);
    for (const x of [24, 26, 28]) m.box(x, 4, 12, x + 1, 12, 13, x === 26 ? paper : burnt);
    m.cyl(6, 7, 12, 15, 1.7, iron);
    m.beam([6, 7, 15], [9, 4, 22], 0.85, flax);
    if (used) {
      for (let j = 0; j < 45; j++) {
        const x = 10 + Math.floor(hh(j, 2, 2) * 16), y = 9 + Math.floor(hh(j, 3, 6) * 10);
        m.put(x, y, 12, j % 7 === 0 ? 0xc55326 : 0x352926);
      }
      m.box(16, 15, 12, 19, 18, 12, paper);
    } else {
      m.box(9, 5, 12, 24, 18, 13, col(RED));
      for (const x of [10, 17]) {
        m.box(x, 6, 14, x + 5, 17, 15, paper);
        for (let i = 0; i < 5; i++) m.box(x + 1, 7 + 2 * i, 15, x + 4 - i % 2, 7 + 2 * i, 15, i === 0 ? col(RED) : burnt);
      }
      m.box(16, 6, 15, 16, 18, 15, 0x53321e);
      m.box(21, 17, 15, 22, 20, 15, col(RED));
      m.box(21, 21, 7, 22, 21, 14, col(RED));
    }
  }
  return m;
}

// 石工の寝床と同じ幅の浅い墓。外した蓋と、誰のためとも知れない銘板。
function bedStone(state: 'ready' | 'open' | 'shut'): VoxelModel {
  const m = new VoxelModel(38, 37, 22), cut = col([0x939089, 0x8c8782, 0x88847b]), blood = col([0x693126, 0x7c362a, 0x50201b]);
  floor(m, 18, 18, 15, 15, burnt, 127, 0.38);
  m.box(9, 5, 0, 25, 31, 2, slate);
  m.box(10, 6, 2, 24, 30, 3, cut);
  m.box(11, 7, 3, 23, 29, 3, 0x282021);
  m.box(12, 8, 3, 22, 28, 3, 0x100d0e);
  if (state === 'open') {
    for (const x of [10, 24]) {
      m.box(x, 14, 3, x, 26, 3, blood);
      m.box(x, 19, 3, x + (x === 10 ? 2 : -2), 19, 3, blood);
    }
    for (let x = 0; x < 11; x++) m.box(25 + x, 7, 1 + (x >> 2), 25 + x, 29, 2 + (x >> 2), slate);
    m.beam([25, 7, 2], [31, 8, 4], 0.5, iron);
  } else {
    m.box(10, 6, 4, 24, 29, 5, slate);
    m.box(11, 7, 6, 23, 28, 6, cut);
    m.box(15, 27, 6, 19, 27, 6, iron);
    if (state === 'ready') {
      m.beam([14, 13, 7], [20, 19, 7], 1.1, greyX);
      m.beam([12, 16, 8], [17, 11, 8], 1.15, iron);
      m.beam([12, 19, 7], [18, 23, 7], 0.73, iron);
    } else {
      m.box(16, 7, 6, 17, 24, 6, blood); m.box(10, 13, 6, 24, 14, 6, blood);
      for (let i = 0; i < 16; i++) {
        const k = 4 + i;
        m.put(18 + Math.round(hh(k, 4, 0) * 4), 10 + i, 6, 0x352926);
      }
    }
  }
  for (let z = 4; z < 20; z++) {
    const w = z < 16 ? 6 : Math.round(Math.sqrt(36 - (z - 15) ** 2));
    m.box(17 - w, 4, z, 17 + w, 6, z, cut);
  }
  m.box(12, 7, 7, 22, 7, 15, 0x373334);
  m.box(13, 8, 8, 21, 8, 14, col(BRONZE));
  if (state !== 'ready') {
    for (let x = 14; x <= 20; x++) m.box(x, 9, 10, x, 9, 11 + x % 3, 0x291b17);
    m.box(13, 8, 7, 14, 8, 9, blood);
  }
  return m;
}

/** 架台の大甕。残った破片だけで冷めた後も、どの場所で壊したかが分かる。 */
function lyeJar(broken: boolean) {
  const m = new VoxelModel(30, 30, 25);
  const glaze = col([0x738b7c, 0x758676, 0x809087, 0x62786f]), crust = col([0xc7c0ac, 0xd8d4c2, 0xb2b5a6]);
  floor(m, 14, 15, 12, 11, ash, 35, 0.49);
  for (const y of [6, 18]) m.box(4, y, 0, 24, y + 2, 2, dark);
  for (let z = 3; z < (broken ? 12 : 21); z++) {
    const r = z >= 18 ? (z === 20 ? 6.3 : 5.4) : 5.1 + 3 * Math.sin((z - 3) / 15 * Math.PI);
    m.cyl(14, 13, z, z, r, (x, y, h) => {
      if (broken && z > 5 + Math.floor(hh(x >> 1, y >> 1, 1) * (y < 10 ? 7 : 2))) return 0;
      if (Math.hypot(x - 14, y - 13) < r - 1.4 && z > 4) return !broken && z === 18 ? 0x657665 : 0;
      if (z === 20 || z === 8 || y >= 13 && hh(x, 1, 4) > 0.7 && z > 11) return crust(x, y, h);
      return z === 14 || z === 9 ? 0x423e37 : glaze(x, y, h);
    });
  }
  if (!broken) {
    m.box(11, 7, 19, 13, 17, 21, grey);
    m.beam([12, 17, 21], [24, 24, 21], 0.8, greyX);
  } else for (let j = 0; j < 12; j++) {
    const x = Math.round(15 + 11 * Math.cos(j * 2)), y = Math.round(16 + 9 * Math.sin(j * 2));
    m.cyl(x, y, 1, 1 + j % 3, 1.7, j % 2 ? glaze : crust);
  }
  return m;
}

// 坑口を横に塞ぐ荷車。片側の持ち手を下ろし、轍に石を噛ませている。坑夫が荷台の外へ手を出さず道具を渡す。
function toolcart(): VoxelModel {
  const m = new VoxelModel(47, 24, 28);
  const side = grain(WOOD, 'x'), plank = grain(DARK, 'y'), brass = col(BRONZE);
  for (const y of [3, 20]) {
    m.beam([4, y, 10], [45, y, 2], 1.01, side);
    m.beam([39, y, 3.7], [45, y, 2], 1.25, dark);
    m.box(42, y - 1, 0, 45, y + 1, 1, slate);
  }
  m.box(4, 5, 8, 32, 18, 9, plank);
  for (let x = 4; x <= 31; x += 3) m.box(x, 5, 10, x + 1, 18, 10, grey);
  for (const x of [4, 31]) {
    m.box(x, 4, 6, x + 1, 19, 13, plank);
    m.box(x, 5, 12, x + 1, 19, 13, iron);
    m.box(x, 5, 11, x + 1, 6, 21, grey);
  }
  m.beam([14, 1, 7], [14, 22, 7], 1.24, dark);
  for (const y of [3, 21]) {
    wheel(m, [14, y, 7], 7.46, [0, 1, 0], { thick: 1.08, spin: -0.23, c: WOOD });
    m.ell(14, y, 7, 1.9, 1.87, 1.9, iron);
  }
  for (const x of [8, 20]) m.ell(x, 21, 1.15, 2.8, 2.41, 1.87, slate);
  // 兜の鼻当て、坑夫の革手甲、柄を差し替えた鎚。
  m.ell(10, 13, 13, 3.19, 3.1, 3.21, iron);
  m.box(7, 12, 12, 13, 16, 12, burnt);
  m.box(10, 15, 11, 10, 16, 14, brass);
  for (const x of [22, 26]) {
    m.box(x, 10, 11, x + 2, 15, 13, dark);
    m.box(x, 11, 13, x + 2, 13, 14, iron);
    m.box(x, 10, 14, x + 2, 10, 14, brass);
    for (let k = 0; k < 3; k++) m.put(x + k, 16, 12, 0x695245);
  }
  m.beam([6, 7, 24], [29, 7, 14], 0.92, side);
  m.beam([4, 7, 18], [8, 7, 26], 1.83, iron);
  m.box(15, 5, 11, 17, 7, 25, grey);
  m.beam([14, 5, 24], [33, 6, 23], 0.94, burnt);
  // 通路に張られた布と、掛けられた大剣。刃に入った黒い筋は露出させる。
  for (let x = 18; x < 31; x++) {
    const fold = Math.sin((x - 18) * 0.83);
    m.box(x, 5 + fold, 15 + Math.floor(hh(x, 0, 0, 57) * 3), x, 6 + fold, 23, x % 6 < 2 ? ash : col(RED));
  }
  m.beam([19, 8, 19], [32, 8, 25], 1.17, iron);
  m.beam([19, 8, 19], [14, 8, 17], 0.67, dark);
  m.beam([18, 8, 21], [20, 8, 16], 0.66, brass);
  m.beam([21, 9, 20], [30, 9, 24], 0.51, 0xa8a5a1);
  return m;
}

const MAKE: Record<number, () => VoxelModel> = {
  [H.toolcart]: toolcart,
  [H.bread]: () => kitchen('bake', false), [H.eaten]: () => kitchen('bake', true),
  [H.ration]: () => kitchen('ledger', false), [H.burnt]: () => kitchen('ledger', true),
  [H.tomb]: () => bedStone('ready'), [H.waiting]: () => bedStone('open'), [H.epitaph]: () => bedStone('shut'),
  [H.jar]: () => lyeJar(false), [H.broken]: () => lyeJar(true),
  [H.shoring]: () => shoring(false), [H.fallen]: () => shoring(true), [H.testBell]: testBell, [H.clapper]: clapper,
  [H.cairn]: cairn, [H.oresled]: oresled, [H.winch]: () => winch(), [H.braked]: () => winch(true), [H.bloomery]: bloomery, [H.bellmould]: bellmould, [H.windwall]: windwall, [H.ramskulls]: ramskulls, [H.pitprops]: pitprops, [H.chimney]: chimney, [H.burntgate]: burntgate,
  [H.pitframe]: pitframe, [H.oretub]: oretub, [H.quarryblock]: quarryblock, [H.statue]: statue, [H.bellows]: bellows, [H.ashcart]: ashcart, [H.urnsteps]: urnsteps, [H.windpoles]: windpoles, [H.armillary]: armillary, [H.giantbone]: giantbone,
  [H.lyejars]: lyejars, [H.slabpillar]: slabpillar, [H.ashroof]: ashroof, [H.greatoven]: greatoven, [H.minehouse]: () => minehouse(0), [H.minehouse2]: () => minehouse(1),
};
export function highset(v: number): VoxelModel {
  const f = MAKE[v]; if (!f) throw new Error(`highset:${v} の形がない`);
  return quiet(f());
}
