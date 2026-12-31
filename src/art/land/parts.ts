// 三つの土地（農地・沼・高地）の小物に共通の部品：色と、輪・板・布・束・水たまりのような形。
import { type ColorFn, VoxelModel, pick, shade } from '../../render/voxel';
import { C, hh, jit, mix, vn } from '../models';

export type V3 = [number, number, number];
export type Col = (x: number, y: number, z: number) => number;

/** 色の並びから選び、少し揺らす。 */
export const col = (pal: readonly number[], a = 0.08, s = 0): Col => (x, y, z) => jit(pick(pal, x + s, y, z), x, y, z, a, s);
/** 木目：棒や板の長い向きに筋を通す。k は筋の細かさの向き。 */
export const grain = (pal: readonly number[], k: 'x' | 'y' | 'z', s = 0): Col => (x, y, z) => {
  const c = k === 'x' ? pick(pal, x >> 3, y, z + s) : k === 'y' ? pick(pal, x, y >> 3, z + s) : pick(pal, x, y + s, z >> 3);
  return jit(hh(x, y, z, s + 5) < 0.06 ? shade(c, 0.68) : c, x, y, z, 0.05, s);
};

export const STRAW = [0x7e6c44, 0x73623c, 0x88754a, 0x695938, 0x796842], STRAW_NEW = [0x927e52, 0x88754b, 0x9a865a];
export const RED = [0x7a2a24, 0x6c2520, 0x86332a], BLUE = [0x2f4568, 0x283b5a, 0x38507a], CREAM = [0xb6a884, 0xa89a78, 0xc2b592];
// models.ts とは互いに読み込み合うので、読み込みの時に C を見られない。同じ色をここにも書く。
export const WOOD = [0x5c4b3a, 0x544435, 0x65523f, 0x4c3e31, 0x5f5040], GREY = [0x5e5850, 0x555048, 0x67615a, 0x4d4842], DARK = [0x3a2f26, 0x352a21, 0x40342a], BARK = [0x3b3129, 0x342b24, 0x433830, 0x2f2620];
export const TURF = [0x4c5a30, 0x566638, 0x434f2a, 0x5f6c3a], SOIL = [0x3f3429, 0x463a2e, 0x392f25, 0x4a3d30], CLAY = [0x7c6446, 0x72593e, 0x866d4e];
/** 水に浸かって黒ずみ、緑を帯びた木。 */
export const BOG = [0x35342a, 0x2e2e26, 0x3d3b2e, 0x29291f], SLIME = [0x3f5230, 0x4a6036, 0x36482a, 0x566e3c];
export const REED = [0x8b8a58, 0x7c7d4c, 0x9a9864, 0x6f7044], BLACKWATER = [0x10171a, 0x141d1f, 0x0d1315, 0x192426];
export const PEAT = [0x2c211a, 0x251c16, 0x33271e];
/** 灰と雪、焼けた木、青みのある板石。 */
export const ASHY = [0x8f8c88, 0x9c9994, 0x827f7c, 0xa8a5a0], SNOW = [0xc6ced6, 0xb8c2cc, 0xd4dae0];
export const SLATE = [0x565d68, 0x4c535e, 0x616874, 0x444b55], BURNT = [0x1c1a1a, 0x252221, 0x161414, 0x302b29];
export const RUST = [0x7a4128, 0x6a3724, 0x8a4c2e], BONE = [0xb8ae94, 0xaaa088, 0xc4baa0, 0x9c927a], BRONZE = [0x8a6c34, 0x7a5e2c, 0x9a7a3e], VERDI = [0x4c7264, 0x3f6256];
export const ROPE = [0x8a7850, 0x7c6b46], IRON = [0x3c3d44, 0x34353b, 0x45464e], PALE = [0x8d8a84, 0x99958e, 0x827f7a, 0xa29e96];

/** 点の列をつなぐ棒。 */
export function line(m: VoxelModel, pts: readonly V3[], r: number, c: ColorFn): void { for (let i = 1; i < pts.length; i++) m.beam(pts[i - 1], pts[i], r, c); }
/** a から b へ、sag だけたわむ縄。 */
export function rope(m: VoxelModel, a: V3, b: V3, sag = 0, c: Col = col(ROPE)): void {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.5));
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * sag; m.put(x, y, z, c(Math.round(x), Math.round(y), Math.round(z))); }
}
/**
 * 傾いた円板（盾・車輪・石臼）。n は面の向き。f は面の中の座標（u・v、半径 1）から色を返し、0 で穴を空ける。
 */
export function disc(m: VoxelModel, at: V3, r: number, n: V3, f: (u: number, v: number, d: number) => number, thick = 0.6): void {
  const L = Math.hypot(...n), a: V3 = [n[0] / L, n[1] / L, n[2] / L], up: V3 = Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const ux = up[1] * a[2] - up[2] * a[1], uy = up[2] * a[0] - up[0] * a[2], uz = up[0] * a[1] - up[1] * a[0], ul = Math.hypot(ux, uy, uz), u: V3 = [ux / ul, uy / ul, uz / ul];
  const v: V3 = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], R = Math.ceil(r) + 1;
  for (let z = -R; z <= R; z++) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const px = Math.round(at[0]) + x, py = Math.round(at[1]) + y, pz = Math.round(at[2]) + z, dx = px - at[0], dy = py - at[1], dz = pz - at[2];
    if (Math.abs(dx * a[0] + dy * a[1] + dz * a[2]) > thick) continue;
    const p = (dx * u[0] + dy * u[1] + dz * u[2]) / r, q = (dx * v[0] + dy * v[1] + dz * v[2]) / r, d = Math.hypot(p, q);
    if (d > 1) continue;
    const c = f(p, q, d); if (c && pz >= 0) m.put(px, py, pz, c);
  }
}
/** 車輪：輻と鉄の輪。gone の向き（ラジアン）の前後が欠ける。 */
export function wheel(m: VoxelModel, at: V3, r: number, n: V3, o: { gone?: number; c?: readonly number[]; thick?: number; spin?: number } = {}): void {
  const w = o.c ?? GREY;
  disc(m, at, r, n, (u, v, d) => {
    const a = Math.atan2(v, u), x = Math.round(u * 9), y = Math.round(v * 9);
    if (o.gone !== undefined && Math.abs(Math.atan2(Math.sin(a - o.gone), Math.cos(a - o.gone))) < 0.75 && d > 0.3) return 0;
    if (d * r > r - 1.15) return jit(pick(d * r > r - 0.5 ? IRON : w, x, y, 1), x, y, 1, 0.1);
    return d * r < 1.1 || Math.abs(Math.sin((a + (o.spin ?? 0)) * 3)) * d * r < 0.62 ? jit(pick(w, x, y, 2), x, y, 2, 0.08) : 0;
  }, o.thick ?? 0.6);
}
/** 垂れた布：(x0,y0)〜(x1,y1) の線から下へ len まで。裾は破れて揃わない。f は横 u（0〜1）と下への t（0〜1）から色を返す。 */
export function drape(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z: number, len: number, f: (u: number, t: number) => number, s = 0, wave = 0.7, tear = 0.45): void {
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  for (let i = 0; i <= n; i++) {
    const u = i / n, end = len * (1 - tear * hh(i, 1, 0, s)) ;
    for (let k = 0; k < end; k++) {
      const w = Math.sin(i * 1.1 + k * 0.35 + s) * wave * (k / len), x = x0 + (x1 - x0) * u + nx * w, y = y0 + (y1 - y0) * u + ny * w, c = f(u, k / len);
      if (c && z - k >= 0) m.put(x, y, z - k, jit(shade(c, 0.86 + 0.2 * Math.sin(i * 1.3 + s)), i, k, s, 0.06));
    }
  }
}
/** 藁や葦の束：根もとから先へ。腰を縄で締め、両端が開く。 */
export function sheaf(m: VoxelModel, a: V3, b: V3, r: number, pal: readonly number[], tip: readonly number[], s = 0): void {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.6);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, k = r * (0.62 + 0.75 * Math.abs(t - 0.55) ** 1.2 * 1.6);
    m.ell(x, y, z, k, k, 0.7, (px, py, pz) => { if (Math.abs(t - 0.55) < 0.05) return pick(ROPE, px, py, pz); if (t > 0.82 && hh(px, py, pz, s) < 0.35) return 0; return jit(shade(pick(t > 0.72 ? tip : pal, px * 3 + s, py * 3, 0), 0.85 + 0.3 * hh(px, py, 0, s + 1)), px, py, pz, 0.05); });
  }
}
/** 低い塚：土・灰・雪の吹きだまり。縁へなだらかに下がる。 */
export function mound(m: VoxelModel, cx: number, cy: number, rx: number, ry: number, h: number, c: Col, s = 0): void {
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (vn(x, y, 0, 3, s) - 0.5) * 0.3; if (d > 1) continue;
    const top = Math.round(h * (1 - d * d) - 0.3 + hh(x, y, 0, s) * 0.5); for (let z = 0; z <= top; z++) m.put(x, y, z, c(x, y, z));
  }
}
/** 地面の染み：縁を散らした一段だけの面（踏まれた土・水・藁くず）。 */
export function floor(m: VoxelModel, cx: number, cy: number, rx: number, ry: number, c: Col, s = 0, dense = 1): void {
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) { const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (vn(x, y, 0, 3, s + 9) - 0.5) * 0.35; if (d < 1 && hh(x, y, 0, s) < dense * (d > 0.75 ? 0.6 : 1)) m.put(x, y, 0, c(x, y, 0)); }
}
/** 黒い水たまり。縁に泡と藻。 */
export const water: Col = (x, y, z) => (hh(x, y, z, 77) < 0.05 ? pick(SLIME, x, y, z) : jit(pick(BLACKWATER, x, y, z), x, y, z, 0.05));
/** 頭骨（南の側を向く）。 */
export function skull(m: VoxelModel, x: number, y: number, z: number, big = false): void {
  const c = col(BONE, 0.05);
  if (!big) { m.put(x, y, z, c(x, y, z)); m.put(x + 1, y, z, c(x + 1, y, z)); m.put(x, y, z + 1, shade(BONE[0], 1.08)); m.put(x + 1, y, z + 1, shade(BONE[0], 1.02)); m.put(x, y + 1, z + 1, BONE[2]); m.put(x + 1, y + 1, z + 1, BONE[2]); m.put(x, y + 1, z, 0x2a231c); m.put(x + 1, y + 1, z, 0x3a3026); return; }
  m.box(x, y, z + 1, x + 2, y + 2, z + 3, c); m.box(x, y + 2, z, x + 2, y + 2, z, c); m.put(x, y + 2, z + 2, 0x1a1512); m.put(x + 2, y + 2, z + 2, 0x1a1512); m.put(x + 1, y + 2, z + 1, 0x2a231c);
}
/** 上の面に積もった物（雪・灰・苔）を、まばらに載せる。 */
export function cover(m: VoxelModel, pal: readonly number[], k: number, s = 0, up = false): void {
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) for (let z = m.h - 1; z >= 0; z--) if (m.get(x, y, z)) { if (z > 0 && vn(x, y, z, 2.6, s) < k) m.put(x, y, up && z < m.h - 1 ? z + 1 : z, jit(pick(pal, x, y, z), x, y, z, 0.06)); break; }
}
/** 粗い岩・石のかたまり。角を欠いて丸い球に見せない。 */
export function rock(m: VoxelModel, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, pal: readonly number[], s = 0): void {
  for (let z = Math.max(0, Math.floor(cz - rz)); z <= cz + rz; z++) for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const a = Math.abs(x - cx) / rx, b = Math.abs(y - cy) / ry, c = Math.abs(z - cz) / rz, d = Math.max(a, b, c) * 0.55 + (a + b + c) * 0.3 + (vn(x, y, z, 2.2, s) - 0.5) * 0.3;
    if (d < 0.86) m.put(x, y, z, jit(shade(pick(pal, x >> 1, y >> 1, z + s), 0.92 + 0.16 * hh(x >> 1, y >> 1, z >> 1, s)), x, y, z, 0.05));
  }
}
/** 空積みの石：平たい石を段ごとにずらして重ねた塊（x0..x1, y0..y1, 高さ h(x)）。 */
export const dry = (pal: readonly number[], s = 0): Col => (x, y, z) => { const row = z >> 1, u = x + y + ((row * 7) % 5), k = Math.floor(u / (3 + (row % 3))); const c = pick(pal, k, row, s); return jit(u % (3 + (row % 3)) === 0 ? shade(c, 0.6) : z & 1 ? shade(c, 1.08) : shade(c, 0.86), x, y, z, 0.06, s); };
export { C, hh, jit, mix, vn, pick, shade, VoxelModel };

/**
 * 明るい面を抑え、色をくすませる。明るさと輪郭は拾える物と人の合図なので、藁・布・骨・塩のような明るい素材も、景色ではその下に置く。
 * 暗い面はそのまま残すので、形の陰影は消えない。
 */
export function quiet(m: VoxelModel): VoxelModel {
  const { vox } = m, KNEE = 92, KEEP = 0.42, GREYED = 0.2;
  for (let i = 0; i < vox.length; i++) {
    const c = vox[i]; if (!c) continue;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, l = r * 0.3 + g * 0.59 + b * 0.11, k = l > KNEE ? (KNEE + (l - KNEE) * KEEP) / l : 1;
    const f = (q: number): number => Math.max(1, Math.min(255, Math.round((q + (l - q) * GREYED) * k)));
    vox[i] = ((c & 0xff000000) | (f(r) << 16) | (f(g) << 8) | f(b)) >>> 0;
  }
  return m;
}
