// 試し：人物とアンデッドもスプライトスタッキングで描くとどう見えるか。
// ゲーム本体には入っていない。tools/stacktest/people.html から読む。
//
// - 人物の立体は、ワールドの単位で組む（騎士 30・大人の男 25・女 24・屍者 23・骸骨兵 30）。
//   r は 1 単位あたりのボクセル数（1＝ドット絵と同じ粗さ、2＝倍の細かさ）。
// - 焼き方は src/render/stack.ts と同じ「層を下から順に回して重ねる」方式。
//   ただし色は、ボクセルごとに面の向きを近所から求め、画面の左上からの光で明暗をつける
//   （どの角度に回しても、左が明るく右が暗いドット絵の約束を保つため）。
//   最後に外側だけ 1 画素の暗い縁取りを入れる。
import { VoxelModel, hash3, shade } from '../../src/render/voxel';
import { SQ } from '../../src/render/stack';

export type Kind = 'man' | 'woman' | 'zombie' | 'skeleton' | 'knight';
export const KINDS: { kind: Kind; name: string }[] = [
  { kind: 'knight', name: '騎士' },
  { kind: 'man', name: '大人の男' },
  { kind: 'woman', name: '女' },
  { kind: 'zombie', name: '屍者' },
  { kind: 'skeleton', name: '骸骨兵' },
];

type Col = number | ((x: number, y: number, z: number) => number);
type V3 = [number, number, number];

const OUT = 0x0b0a0c;
const SKIN = 0xbf8f6e, HAIR = 0x4a3524, HAIR_F = 0x6c4a2c;
const CLOTH = 0x55443a, CLOTH_F = 0x474f36, PANTS = 0x3a3029, BOOTS = 0x4a3727, LEATHER = 0x6a4a2f, LINEN = 0x867e69;
const ZSKIN = 0x7b8868, ZRAG = 0x57503f, ZEYE = 0xe6dc9a, ZMOUTH = 0x2a1a14;
const BONE = 0xa59c82, SK_RAG = 0x4a4136, SK_EYE = 0xe0583a, RUST = 0x7a5844, RUST_BLADE = 0x8a8478;
const IRON = 0x464a56, IRON_HI = 0x5d626e, TABARD = 0x5e2a24, PLUME = 0x8a3a30, CAPE = 0x26242b, BLADE = 0xcfcabd, GOLD = 0xa48848, WOOD = 0x5e452a, EYE = 0x1a1210;
const GLOWS = new Set([ZEYE, SK_EYE]);

/** 世界の単位で形を置く道具。ボクセルの中心がその形に入っていれば塗る。 */
class Builder {
  readonly m: VoxelModel;
  readonly glow = new Set<number>();
  private readonly c: number;
  constructor(readonly r: number, half = 11, h = 34) {
    const w = Math.ceil(half * r) * 2;
    this.m = new VoxelModel(w, w, Math.ceil(h * r));
    this.c = w / 2;
  }
  private fill(lo: V3, hi: V3, test: (x: number, y: number, z: number) => boolean, col: Col): void {
    const r = this.r, m = this.m, c = this.c;
    const i0 = Math.max(0, Math.floor(c + lo[0] * r)), i1 = Math.min(m.w - 1, Math.ceil(c + hi[0] * r));
    const j0 = Math.max(0, Math.floor(c + lo[1] * r)), j1 = Math.min(m.d - 1, Math.ceil(c + hi[1] * r));
    const k0 = Math.max(0, Math.floor(lo[2] * r)), k1 = Math.min(m.h - 1, Math.ceil(hi[2] * r));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5 - c) / r, y = (j + 0.5 - c) / r, z = (k + 0.5) / r;
          if (!test(x, y, z)) continue;
          const v = typeof col === 'number' ? col : col(x, y, z);
          const at = m.idx(i, j, k);
          if (v === 0) continue;
          if (v === -1) { m.vox[at] = 0; this.glow.delete(at); continue; }
          m.vox[at] = (v & 0xffffff) | 0x1000000;
          if (GLOWS.has(v)) this.glow.add(at); else this.glow.delete(at);
        }
  }
  /** 判定の関数で決める形（lo..hi の範囲だけ調べる）。 */
  fill2(test: (x: number, y: number, z: number) => boolean, lo: V3, hi: V3, col: Col): void {
    this.fill(lo, hi, test, col);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: Col): void {
    this.fill([x0, y0, z0], [x1, y1, z1], (x, y, z) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1, col);
  }
  ell(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, col: Col): void {
    this.fill([cx - rx, cy - ry, cz - rz], [cx + rx, cy + ry, cz + rz], (x, y, z) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1, col);
  }
  /** 2 点を結ぶ太さ rad の棒（端は丸い）。 */
  cap(a: V3, b: V3, rad: number, col: Col): void {
    const lo: V3 = [Math.min(a[0], b[0]) - rad, Math.min(a[1], b[1]) - rad, Math.min(a[2], b[2]) - rad];
    const hi: V3 = [Math.max(a[0], b[0]) + rad, Math.max(a[1], b[1]) + rad, Math.max(a[2], b[2]) + rad];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
    this.fill(lo, hi, (x, y, z) => {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / dd));
      return (x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2 + (z - a[2] - d[2] * t) ** 2 <= rad * rad;
    }, col);
  }
  /** 前（+y）から見て一番手前のボクセルを塗り替える（目・口・模様）。 */
  front(x: number, z: number, col: number, from = 1): void {
    const r = this.r, m = this.m, i = Math.floor(this.c + x * r), k = Math.floor(z * r);
    for (let j = m.d - 1; j >= 0; j--) {
      const at = m.idx(i, j, k);
      if (!m.vox[at]) continue;
      for (let s = 0; s < from; s++) {
        const a2 = m.idx(i, j - s, k);
        if (!m.vox[a2]) break;
        m.vox[a2] = (col & 0xffffff) | 0x1000000;
        if (GLOWS.has(col)) this.glow.add(a2);
      }
      return;
    }
  }
}

export interface Person { m: VoxelModel; glow: Set<number>; r: number }

const cache = new Map<string, Person>();
export function person(kind: Kind, r: number, frame: number): Person {
  const key = `${kind}:${r}:${frame & 3}`;
  let p = cache.get(key);
  if (!p) {
    const b = new Builder(r);
    BUILD[kind](b, frame & 3);
    p = { m: b.m, glow: b.glow, r };
    cache.set(key, p);
  }
  return p;
}

const BUILD: Record<Kind, (b: Builder, f: number) => void> = {
  man(b, f) {
    human(b, f, { skin: SKIN, hair: HAIR, cloth: CLOTH, scale: 1 });
  },
  woman(b, f) {
    const s = Math.sin((f * Math.PI) / 2);
    // 裾の広い服。脚は裾から靴先だけ見える。
    b.box(-2.2, -1 + s * 1.2, 0, -0.7, 1 + s * 1.2, 1.6, BOOTS);
    b.box(0.7, -1 - s * 1.2, 0, 2.2, 1 - s * 1.2, 1.6, BOOTS);
    b.fill2((x, y, z) => z >= 1.2 && z <= 11 && (x / (3.3 + (11 - z) * 0.09)) ** 2 + (y / (2.3 + (11 - z) * 0.07)) ** 2 <= 1, [-5, -4, 1], [5, 4, 11],
      (x, y, z) => (y > 1.2 && Math.abs(x) < 2 && z < 10 ? LINEN : z < 2 && hash3(x * 9, y * 9, 1) < 0.3 ? -1 : CLOTH_F));
    b.box(-2.6, -1.5, 10.5, 2.6, 1.5, 11.5, LEATHER);
    b.box(-3, -1.5, 11.5, 3, 1.5, 17.5, CLOTH_F);
    b.box(-3.5, -1.5, 15.5, 3.5, 1.5, 17.5, CLOTH_F);
    arms(b, 4, 17, 11, -s * 1.5, CLOTH_F, SKIN);
    b.box(-1, -1, 17.5, 1, 1, 18.5, SKIN);
    head(b, 0, 0.2, 21, 2.5, SKIN, HAIR_F, true);
    // 後ろに束ねた長い髪。
    b.box(-2, -2.6, 14.5, 2, -1.4, 21.5, HAIR_F);
  },
  zombie(b, f) {
    const s = Math.sin((f * Math.PI) / 2);
    const lean = (z: number) => Math.max(0, z - 9) * 0.28;
    // 片脚を引きずる。
    b.cap([-1.6, 0, 9.5], [-1.8, 1.8 + s * 1.8, 1], 1.25, (x, y, z) => (z < 3 ? ZSKIN : z < 8 && hash3(x * 7, y * 7, z * 7) < 0.35 ? ZSKIN : PANTS));
    b.cap([1.6, 0, 9.5], [1.9, -1.2 - s * 0.6, 1.4], 1.25, (x, y, z) => (z < 3 ? BOOTS : PANTS));
    // 前のめりの胴。ぼろの穴から肌がのぞく。裾は千切れている。
    b.fill2((x, y, z) => z >= 7.5 && z <= 17.5 && Math.abs(x) <= (z > 13 ? 3.5 : 3) && Math.abs(y - lean(z)) <= 1.6, [-4, -2, 7], [4, 6, 18],
      (x, y, z) => (z < 9.5 && hash3(x * 5, y * 5, z * 3) < 0.45 ? -1 : hash3(Math.floor(x * 0.7), Math.floor(y), Math.floor(z * 0.5)) < 0.22 ? ZSKIN : ZRAG));
    // 前へ突き出した両腕。少しずつ揺れる。
    const sw = s * 0.8;
    b.cap([-4, lean(16.5), 16.5], [-3.4, 7.5 + sw, 15 - sw * 0.5], 1.05, (x, y) => (y > 5.5 ? ZSKIN : ZRAG));
    b.cap([4, lean(16.5), 16.5], [3.6, 7 - sw, 14.4 + sw * 0.5], 1.05, (x, y) => (y > 6 ? ZSKIN : ZRAG));
    b.box(-1, lean(17.5) - 1, 17, 1, lean(17.5) + 1, 18, ZSKIN);
    const hy = lean(20) + 0.4;
    head(b, 0.3, hy, 20, 2.4, ZSKIN, 0x3a342c, false, 0.35);
    b.front(-1 + 0.3, 20.6, ZEYE);
    b.front(1 + 0.3, 20.6, EYE);
    b.front(0.3, 19, ZMOUTH);
    b.front(-0.7, 19, ZMOUTH);
  },
  skeleton(b, f) {
    const s = Math.sin((f * Math.PI) / 2);
    const bone = (x: number, y: number, z: number) => (hash3(x * 11, y * 11, z * 11) < 0.15 ? 0x8a8270 : BONE);
    b.cap([-1.6, 0, 13], [-1.6, s * 2.6, 1], 0.75, bone);
    b.cap([1.6, 0, 13], [1.6, -s * 2.6, 1], 0.75, bone);
    b.box(-2.2, -0.5 + s * 2.6, 0, -1, 1.8 + s * 2.6, 0.9, bone);
    b.box(1, -0.5 - s * 2.6, 0, 2.2, 1.8 - s * 2.6, 0.9, bone);
    b.box(-2.6, -1.2, 12.5, 2.6, 1.2, 14.5, bone);
    // 腰布（千切れた裾）。
    b.fill2((x, y, z) => z >= 9.5 && z <= 14 && (x / 3.2) ** 2 + (y / 2.1) ** 2 <= 1 && (x / 2.4) ** 2 + (y / 1.3) ** 2 >= 1, [-4, -3, 9], [4, 3, 14],
      (x, y, z) => (z < 12 && hash3(Math.floor(x * 2), Math.floor(y * 2), 5) < 0.5 ? -1 : SK_RAG));
    b.cap([0, -0.6, 14], [0, -0.6, 22.5], 0.7, bone);
    // 肋骨：一段おきに輪。間は透けて背骨が見える。
    for (let z = 17; z <= 22; z += 2) b.fill2((x, y, zz) => Math.abs(zz - z) <= 0.5 && (x / 3) ** 2 + ((y - 0.1) / 1.9) ** 2 <= 1 && (x / 2) ** 2 + ((y - 0.1) / 1.0) ** 2 >= 1, [-3.5, -2.5, z - 1], [3.5, 2.5, z + 1], bone);
    b.box(-4.2, -0.8, 22.5, 4.2, 0.8, 23.5, bone);
    const a = s * 1.6;
    b.cap([-4.2, 0, 23], [-4.6, -a, 14.5], 0.7, bone);
    b.cap([4.2, 0, 23], [4.6, 1.5 + a, 15.5], 0.7, bone);
    b.cap([0, 0, 23.5], [0, 0.2, 24.5], 0.7, bone);
    b.ell(0, 0.4, 26.6, 2.4, 2.6, 2.6, bone);
    b.box(-1.5, 1.2, 23.6, 1.5, 2.6, 24.6, bone);
    b.front(-1, 26.6, SK_EYE);
    b.front(1, 26.6, SK_EYE);
    b.front(0, 25.2, 0x1f1b18);
    // 錆びた剣を前へ構える。
    const hy = 1.5 + a;
    b.cap([4.6, hy - 1, 15], [4.6, hy + 1, 15.6], 0.6, WOOD);
    b.box(3.6, hy + 1, 15.2, 5.6, hy + 1.6, 16.2, RUST);
    b.cap([4.6, hy + 1.6, 16], [4.6, hy + 9, 19], 0.55, (x, y, z) => (hash3(x * 9, y * 9, z * 9) < 0.3 ? RUST : RUST_BLADE));
  },
  knight(b, f) {
    const s = Math.sin((f * Math.PI) / 2);
    // マント（背中で揺れる）。
    b.fill2((x, y, z) => z >= 7 && z <= 23 && Math.abs(x) <= 4 + (23 - z) * 0.06 && y <= -1.8 && y >= -2.9 - (23 - z) * 0.05 - (z < 14 ? s * 0.4 : 0), [-6, -4, 7], [6, -1, 23],
      (x, y, z) => (z < 8.5 && hash3(Math.floor(x * 2), 3, 1) < 0.4 ? -1 : CAPE));
    legs(b, s * 2.4, 13, 1.45, (x, y, z) => (z < 3.5 ? 0x2c2e36 : z > 6 && z < 7.2 ? IRON_HI : IRON));
    b.box(-3.6, -1.8, 12, 3.6, 1.8, 22, IRON);
    b.box(-4.2, -1.8, 18, 4.2, 1.8, 22, IRON);
    // 陣羽織（前後）と金の帯。
    b.box(-2.6, 1.8, 8.5, 2.6, 2.3, 20.5, (x, y, z) => (z < 9.5 && hash3(Math.floor(x * 2), 1, 2) < 0.4 ? -1 : TABARD));
    b.box(-3.7, -1.9, 12, 3.7, 1.9, 13, GOLD);
    b.ell(-4.4, 0, 21.5, 1.9, 2.1, 1.4, IRON_HI);
    b.ell(4.4, 0, 21.5, 1.9, 2.1, 1.4, IRON_HI);
    const a = -s * 1.2;
    b.cap([-4.6, 0, 20.5], [-5, 0.5 + a, 13.5], 1.15, IRON);
    b.cap([4.6, 0, 20.5], [5, 1.5 - a, 13.5], 1.15, IRON);
    // 盾（左腕の外側）。
    b.box(-6.6, -2 + a, 11, -5.8, 3.4 + a, 19, (x, y, z) => (y < -1.4 + a || y > 2.8 + a || z < 11.6 || z > 18.4 ? 0xcfcabd : x < -6.2 ? 0x6a3028 : WOOD));
    // 剣：右手から前へ。
    b.cap([5, 1.5 - a, 13.5], [5, -0.5 - a, 13], 0.6, LEATHER);
    b.box(4, 2 - a, 13, 6, 2.6 - a, 14, GOLD);
    b.cap([5, 2.6 - a, 13.6], [5, 10.5 - a, 15.5], 0.55, BLADE);
    // 兜と羽根飾り。
    b.box(-1.2, -1.2, 22, 1.2, 1.2, 23, IRON);
    b.ell(0, 0.1, 25.6, 2.6, 2.7, 3.1, (x, y, z) => (y > 1.4 && Math.abs(z - 25.8) < 0.5 && Math.abs(x) < 2 ? 0x060507 : z > 27.4 ? IRON_HI : IRON));
    b.cap([0, 0.5, 28.8], [0, -3.2, 27], 1.0, PLUME);
  },
};

function legs(b: Builder, sw: number, hip: number, rad: number, col: Col): void {
  b.cap([-1.6, 0, hip - 0.5], [-1.6, sw, 1.2], rad, col);
  b.cap([1.6, 0, hip - 0.5], [1.6, -sw, 1.2], rad, col);
  b.box(-2.5, sw - 0.6, 0, -0.7, sw + 1.8, 1.3, 0x2a2118);
  b.box(0.7, -sw - 0.6, 0, 2.5, -sw + 1.8, 1.3, 0x2a2118);
}

function arms(b: Builder, sx: number, top: number, bottom: number, sw: number, cloth: number, skin: number): void {
  b.cap([-sx, 0, top], [-sx - 0.3, sw, bottom], 1.05, (x, y, z) => (z < bottom + 1.4 ? skin : cloth));
  b.cap([sx, 0, top], [sx + 0.3, -sw, bottom], 1.05, (x, y, z) => (z < bottom + 1.4 ? skin : cloth));
}

function head(b: Builder, x: number, y: number, z: number, rad: number, skin: number, hair: number, long: boolean, thin = 0): void {
  b.ell(x, y, z, rad, rad * 1.02, rad * 1.15, (xx, yy, zz) => {
    const top = zz > z + rad * 0.45, back = yy < y - 0.6, side = zz > z - 0.4 && Math.abs(xx - x) > rad * 0.75 && yy < y + 0.9;
    if (thin && (top || back) && hash3(xx * 5, yy * 5, zz * 5) < thin) return skin;
    return top || back || (long && side) ? hair : skin;
  });
  if (skin === SKIN) {
    b.front(x - 1, z, EYE);
    b.front(x + 1, z, EYE);
  }
}

function human(b: Builder, f: number, o: { skin: number; hair: number; cloth: number; scale: number }): void {
  const s = Math.sin((f * Math.PI) / 2);
  legs(b, s * 2.3, 11, 1.3, (x, y, z) => (z < 3.5 ? BOOTS : PANTS));
  b.box(-3.5, -1.6, 8.5, 3.5, 1.6, 11, o.cloth);
  b.box(-3, -1.5, 10.5, 3, 1.5, 19, o.cloth);
  b.box(-3.5, -1.5, 14.5, 3.5, 1.5, 19, o.cloth);
  b.box(-3.6, -1.7, 10.5, 3.6, 1.7, 11.5, LEATHER);
  arms(b, 4.3, 18.3, 11, -s * 1.8, o.cloth, o.skin);
  b.box(-1, -1, 18.5, 1, 1, 19.6, o.skin);
  head(b, 0, 0.2, 22.3, 2.6, o.skin, o.hair, false);
}

// ---------------------------------------------------------------------------------------------
// 焼き込み
// ---------------------------------------------------------------------------------------------

export interface Baked { canvas: HTMLCanvasElement; ax: number; ay: number; ppu: number }

const bakedCache = new Map<string, Baked>();

/**
 * 回して重ねた 1 枚の絵。angle は stack.ts と同じ向き（0 で正面がこちら）。
 * P は 1 ボクセルあたりの画素。返す絵は 1 単位あたり r×P 画素。
 */
export function bakePerson(p: Person, angle: number, P = 1, outline = true): Baked {
  const key = `${p.m.w}:${cacheId(p)}:${angle.toFixed(4)}:${P}:${outline}`;
  const hit = bakedCache.get(key);
  if (hit) return hit;
  const m = p.m;
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  const R = Math.hypot(hw, hd) * P;
  const W = Math.ceil(R * 2) + 4, H = Math.ceil(R * 2 * SQ + m.h * P) + 4;
  const ax = W / 2, ay = H - Math.ceil(R * SQ) - 2;
  const o32 = new Uint32Array(W * H);

  // 光：画面の左上・少し手前から。モデルの座標へ回して戻す。
  const L = norm([-0.62, 0.3, 0.72]);
  const lm: V3 = [L[0] * c + L[1] * s, -L[0] * s + L[1] * c, L[2]];
  const occ = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.d && z < m.h && m.vox[m.idx(x, y, z)] !== 0;
  const lit = new Uint32Array(m.vox.length);
  for (let z = 0; z < m.h; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const at = m.idx(x, y, z), v = m.vox[at];
        if (!v) continue;
        const col = v & 0xffffff;
        if (p.glow.has(at)) { lit[at] = rgba(col); continue; }
        let nx = 0, ny = 0, nz = 0;
        for (let dz = -1; dz <= 1; dz++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) if ((dx || dy || dz) && occ(x + dx, y + dy, z + dz)) { nx -= dx; ny -= dy; nz -= dz; }
        const n = nx || ny || nz ? norm([nx, ny, nz]) : [0, 0, 1];
        const d = n[0] * lm[0] + n[1] * lm[1] + n[2] * lm[2];
        const feet = 0.8 + 0.2 * Math.min(1, z / (5 * p.r));
        lit[at] = rgba(shade(col, (0.62 + 0.5 * Math.max(0, d) - 0.12 * Math.max(0, -d)) * feet));
      }

  // 層を下から順に。画面の画素から層の座標へ逆に引く（最も近いボクセル）。
  for (let z = 0; z < m.h; z++) {
    const off = z * P;
    for (let Y = 0; Y < H; Y++) {
      const v = (Y + 0.5 - ay + off) / (P * SQ);
      if (Math.abs(v) > R / P + 1) continue;
      for (let X = 0; X < W; X++) {
        const u = (X + 0.5 - ax) / P;
        const mx = Math.floor(u * c + v * s + hw), my = Math.floor(-u * s + v * c + hd);
        if (mx < 0 || my < 0 || mx >= m.w || my >= m.d) continue;
        const at = m.idx(mx, my, z);
        if (!m.vox[at]) continue;
        // 層の厚み P 画素ぶん、上へ積む。
        for (let k = 0; k < P; k++) {
          const yy = Y - k;
          if (yy >= 0) o32[X + yy * W] = lit[at];
        }
      }
    }
  }
  if (outline) {
    const ol = rgba(OUT), src = o32.slice();
    for (let Y = 0; Y < H; Y++)
      for (let X = 0; X < W; X++) {
        const i = X + Y * W;
        if (src[i]) continue;
        if ((X > 0 && src[i - 1]) || (X < W - 1 && src[i + 1]) || (Y > 0 && src[i - W]) || (Y < H - 1 && src[i + W])) o32[i] = ol;
      }
  }
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  img.data.set(new Uint8ClampedArray(o32.buffer));
  ctx.putImageData(img, 0, 0);
  const out = { canvas: cv, ax, ay, ppu: p.r * P };
  bakedCache.set(key, out);
  return out;
}

const ids = new WeakMap<Person, number>();
let nextId = 1;
function cacheId(p: Person): number {
  let i = ids.get(p);
  if (!i) ids.set(p, (i = nextId++));
  return i;
}

function norm(v: number[]): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function rgba(c: number): number {
  return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
}
