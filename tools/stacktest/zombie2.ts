// 試し 2：屍者を、今のドット絵と同じ姿・同じ色の段で作り込み、焼き方も工夫する。
// 「スプライトスタッキングがだめなのか、作り込みが足りないだけなのか」を切り分けるため、
// 焼き方の工夫は一つずつ入り切りできる。
//
// 焼き方の工夫：
//   ramp     色の段：光の当たり方を連続でなく、素材ごとの 4 段（明・中・陰・深い陰）に丸める（ドット絵と同じ色数）。
//   lines    内側の線：体の部位（腕・脚・頭・胴）の境目で、奥側の画素を深い陰にする（ドット絵の内側の境目と同じ）。
//   thin     細い物の拾い方：画素の真ん中で外れても、画素の中のどこかに細い物（指など）が掛かれば塗る。
//   features 目鼻の置き直し：目・口は立体の点として持ち、見えている向きなら必ず 1 画素置く。
import { hash3 } from '../../src/render/voxel';
import { SQ } from '../../src/render/stack';

export interface BakeOpts {
  ramp: boolean; lines: boolean; thin: boolean; features: boolean;
  /** ちらつき対策：ss 倍の細かさで重ねて多数決でまとめる（1 で使わない）。 */
  ss?: number;
  /** ちらつき対策：輪郭の 1 画素の出っ張りと欠けを均す。 */
  clean?: boolean;
}
export const ALL: BakeOpts = { ramp: true, lines: true, thin: true, features: true };
export const NONE: BakeOpts = { ramp: false, lines: false, thin: false, features: false };

type Ramp = [number, number, number, number];
const PALE = 0xefe6d0, DEEP = 0x1a120e, OUT = 0x0b0a0c;
function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** pixels.ts の rampOf と同じ作り方。 */
function ramp(c: number, hi = 0.22, lo = 0.34): Ramp {
  return [mix(c, PALE, hi), c, mix(c, DEEP, lo), mix(c, DEEP, 0.6)];
}

// 素材。色はドット絵の屍者（pixels.ts の ZOMBIE_G）と同じ。
const enum M { Skin = 1, Rag, Pants, Boots, Hair, Blood, Eye, Dark, Wound }
const MATS: Record<number, { r: Ramp; flat?: number }> = {
  [M.Skin]: { r: ramp(0x7b8868, 0.2, 0.32) },
  [M.Rag]: { r: ramp(0x57503f) },
  [M.Pants]: { r: ramp(0x433f39) },
  [M.Boots]: { r: ramp(0x352c26) },
  [M.Hair]: { r: ramp(0x3a3129) },
  [M.Blood]: { r: ramp(0x4a2620, 0.12, 0.3) },
  [M.Eye]: { r: ramp(0xcdc68e), flat: 0xcdc68e },
  [M.Dark]: { r: ramp(0x2a1a14), flat: 0x2a1a14 },
  [M.Wound]: { r: ramp(0x7b8868, 0.2, 0.32), flat: mix(0x7b8868, DEEP, 0.32) },
};

type V3 = [number, number, number];
interface Feature { p: V3; n: V3; mat: M }

export class Zombie {
  readonly w: number; readonly d: number; readonly h: number;
  readonly mat: Uint8Array;
  readonly thin: Uint8Array;
  /** 体の部位（胴・頭・左右の腕・左右の脚）。内側の線は部位の境目に引く。 */
  readonly part: Uint8Array;
  readonly features: Feature[] = [];
  readonly c: number;
  constructor(readonly r: number) {
    this.w = this.d = 24 * r;
    this.h = 28 * r;
    this.c = this.w / 2;
    this.mat = new Uint8Array(this.w * this.d * this.h);
    this.thin = new Uint8Array(this.mat.length);
    this.part = new Uint8Array(this.mat.length);
  }
  idx(i: number, j: number, k: number) { return i + (j + k * this.d) * this.w; }
  /** すべてのボクセルの中心（ワールドの単位）で test を呼び、返った素材を置く（0 は何もしない、-1 は消す）。 */
  each(part: number, test: (x: number, y: number, z: number) => number, thin = false): void {
    const r = this.r, c = this.c;
    for (let k = 0; k < this.h; k++)
      for (let j = 0; j < this.d; j++)
        for (let i = 0; i < this.w; i++) {
          const v = test((i + 0.5 - c) / r, (j + 0.5 - c) / r, (k + 0.5) / r);
          if (!v) continue;
          const at = this.idx(i, j, k);
          if (v < 0) { this.mat[at] = 0; this.thin[at] = 0; continue; }
          this.mat[at] = v;
          this.thin[at] = thin ? 1 : 0;
          this.part[at] = part;
        }
  }
  /** 目鼻：立体の表面にも塗り、点としても覚えておく。 */
  feature(x: number, y: number, z: number, n: V3, mat: M): void {
    this.features.push({ p: [x, y, z], n, mat });
    const r = this.r, i = Math.floor(this.c + x * r), k = Math.floor(z * r);
    for (let j = this.d - 1; j >= 0; j--) if (this.mat[this.idx(i, j, k)]) { this.mat[this.idx(i, j, k)] = mat; return; }
  }
}

const zcache = new Map<string, Zombie>();
/** 歩きの f コマ目（0..3）。 */
export function zombie(r: number, f: number): Zombie {
  const key = `${r}:${f & 3}`;
  let z = zcache.get(key);
  if (!z) zcache.set(key, (z = build(r, f & 3)));
  return z;
}

function build(r: number, f: number): Zombie {
  const m = new Zombie(r);
  const s = [0, 1, 0, -1][f];
  const bob = f % 2; // ドット絵と同じく、一歩ごとに頭が 1 下がる
  const lean = (z: number) => (z > 10 ? (z - 10) * 0.22 : 0);
  const h = (x: number, y: number, z: number, n: number) => hash3(Math.floor(x * r), Math.floor(y * r), Math.floor(z * r) * 31 + n);

  // 脚：腰を軸に前後へ振る。前へ出る脚は少し上がる。
  for (const side of [-1, 1]) {
    const sw = side * s * 2, lift = sw > 0 ? 1 : 0, xc = side * 1.5;
    m.each(side < 0 ? 5 : 6, (x, y, z) => {
      const zz = z - lift;
      if (zz < 0 || z > 11) return 0;
      const yo = sw * (11 - z) / 11;
      if (Math.abs(x - xc) > 1) return 0;
      if (Math.abs(y - yo) <= 1) return zz < 2.5 ? M.Boots : M.Pants;
      if (zz < 1.2 && y - yo > 0 && y - yo <= 2) return M.Boots; // つま先
      return 0;
    });
  }
  // 胴：前のめり。肩は丸く、裾は膝の上で千切れる。破れ目は下半分に寄せて数を絞る（ドット絵と同じ）。
  m.each(1, (x, y, z) => {
    if (z < 5.5 || z > 19) return 0;
    const yy = y - lean(z);
    const hw = z < 10 ? 3.5 + (10 - z) * 0.12 : z > 16.5 ? 4 : 3.5;
    if (Math.abs(x) > hw || Math.abs(yy) > 1.6) return 0;
    if (z > 18 && Math.abs(x) > 3) return 0;
    if (z < 7.5 && h(x, 0, 0, 3) < (7.5 - z) / 2.2) return 0;
    if (z > 10 && z < 14.5) {
      const t = h(x, y, z, 5);
      if (t < 0.12) return M.Wound;
      if (t > 0.95) return M.Blood;
    }
    return M.Rag;
  });
  // 胸の古い血の染み。
  m.each(1, (x, y, z) => (x > -3 && x < -1 && z > 15.5 && z < 17.5 && y - lean(z) > 1 && y - lean(z) < 1.7 ? M.Blood : 0));
  // 首と頭。頭は前へ出て、一歩ごとに沈む。髪はまばら。
  const hy = lean(21) + 1, hz = 22 - bob;
  m.each(2, (x, y, z) => (Math.abs(x) <= 1 && Math.abs(y - lean(19.5) - 0.4) <= 1 && z > 18.5 && z < hz - 1.6 ? M.Skin : 0));
  m.each(2, (x, y, z) => {
    const dx = x / 2.6, dy = (y - hy) / 2.6, dz = (z - hz) / 2.8;
    if (dx * dx + dy * dy + dz * dz > 1) return 0;
    const hairy = z > hz + 1.3 || (y < hy - 1.2 && z > hz - 1.2);
    return hairy && h(x, y, z, 7) > 0.4 ? M.Hair : M.Skin;
  });
  // 目鼻：片目だけ淡く光り、もう片方は暗い眼窩。口は暗い 2 画素。
  const fy = hy + 2.4;
  m.feature(-1.5, fy, hz + 0.3, [0, 1, 0], M.Eye);
  m.feature(1.5, fy, hz + 0.3, [0, 1, 0], M.Dark);
  m.feature(-0.5, fy, hz - 1.4, [0, 1, 0], M.Dark);
  m.feature(0.5, fy, hz - 1.4, [0, 1, 0], M.Dark);
  // 腕：肩から前へまっすぐ突き出す（袖はなく肌のまま。肩口だけぼろ）。手は交互に少し上下する。
  for (const side of [-1, 1]) {
    const y0 = lean(18) - 0.5, y1 = lean(18) + 8, z0 = 18 - bob, z1 = 17 - bob + (side * s > 0 ? 1 : 0);
    const x0 = side * 4, x1 = side * 3.5;
    m.each(side < 0 ? 3 : 4, (x, y, z) => {
      if (y < y0 || y > y1) return 0;
      const t = (y - y0) / (y1 - y0), ax = x0 + (x1 - x0) * t, az = z0 + (z1 - z0) * t;
      if (Math.abs(x - ax) > 1 || Math.abs(z - az) > 1) return 0;
      return t < 0.2 ? M.Rag : M.Skin;
    });
    // 指：1 ボクセルの細い物。
    m.each(side < 0 ? 3 : 4, (x, y, z) => (Math.abs(x - x1) <= 0.6 && y > y1 && y <= y1 + 1.6 && Math.abs(z - (z1 - 0.5)) <= 0.5 && h(x, 0, z, 9) < 0.75 ? M.Skin : 0), true);
  }
  return m;
}

// ---------------------------------------------------------------------------------------------
// 焼き込み
// ---------------------------------------------------------------------------------------------

export interface Baked { canvas: HTMLCanvasElement; ax: number; ay: number; ppu: number }
const bcache = new Map<string, Baked>();

export function bakeZombie(m: Zombie, angle: number, o: BakeOpts, P = 1): Baked {
  const key = `${m.r}:${zcacheKey(m)}:${angle.toFixed(4)}:${+o.ramp}${+o.lines}${+o.thin}${+o.features}:${o.ss ?? 1}:${+!!o.clean}:${P}`;
  const hit = bcache.get(key);
  if (hit) return hit;
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  const R = Math.hypot(hw, hd) * P;
  const W = Math.ceil(R * 2) + 4, H = Math.ceil(R * 2 * SQ + m.h * P) + 4;
  const ax = W / 2, ay = H - Math.ceil(R * SQ) - 2;
  const col = new Uint32Array(W * H);
  const dep = new Float32Array(W * H).fill(-1e9);
  const idx = new Int32Array(W * H).fill(-1);
  // 画面の左上・少し手前からの光をモデルの座標へ。手前（見ている向き）も。
  const L = norm([-0.62, 0.3, 0.72]);
  const lm: V3 = [L[0] * c + L[1] * s, -L[0] * s + L[1] * c, L[2]];
  const cosE = Math.sqrt(1 - SQ * SQ);
  const occ = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < m.w && y < m.d && z < m.h && m.mat[m.idx(x, y, z)] !== 0;

  // ボクセルごとの色。
  const lit = new Uint32Array(m.mat.length);
  for (let z = 0; z < m.h; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const at = m.idx(x, y, z), mt = m.mat[at];
        if (!mt) continue;
        const def = MATS[mt];
        if (def.flat != null && (o.ramp || mt === M.Eye)) { lit[at] = rgba(def.flat); continue; }
        let nx = 0, ny = 0, nz = 0, filled = 0;
        for (let dz = -1; dz <= 1; dz++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) if ((dx || dy || dz) && occ(x + dx, y + dy, z + dz)) { nx -= dx; ny -= dy; nz -= dz; filled++; }
        const n = nx || ny || nz ? norm([nx, ny, nz]) : ([0, 0, 1] as V3);
        const d = n[0] * lm[0] + n[1] * lm[1] + n[2] * lm[2];
        if (o.ramp) {
          // 4 段に丸める。くぼみ（近所が詰まっている所）と足元は一段暗く。
          let i = d > 0.55 ? 0 : d > -0.05 ? 1 : d > -0.55 ? 2 : 3;
          if (filled > 19 && i < 3) i++;
          if (z < 1.5 * m.r && i < 2) i = 2;
          lit[at] = rgba(def.r[i]);
        } else {
          const feet = 0.8 + 0.2 * Math.min(1, z / (5 * m.r));
          lit[at] = rgba(shadeC(def.r[1], (0.62 + 0.5 * Math.max(0, d) - 0.12 * Math.max(0, -d)) * feet));
        }
      }

  // 層を下から順に重ねる。奥行き（手前ほど大きい）と、どのボクセルかも覚えておく。
  // ss > 1 の時は ss 倍の細かさで重ねてから、ss×ss の区画ごとに多数決で 1 画素へまとめる。
  const S = Math.max(1, o.ss ?? 1);
  const RW = W * S, RH = H * S, RAX = ax * S, RAY = ay * S, RP = P * S;
  const rcol = S === 1 ? col : new Uint32Array(RW * RH);
  const rdep = S === 1 ? dep : new Float32Array(RW * RH).fill(-1e9);
  const ridx = S === 1 ? idx : new Int32Array(RW * RH).fill(-1);
  const sub = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]];
  for (let z = 0; z < m.h; z++) {
    const off = z * RP;
    for (let Y = 0; Y < RH; Y++) {
      for (let X = 0; X < RW; X++) {
        const look = (fx: number, fy: number) => {
          const u = (X + fx - RAX) / RP, v = (Y + fy - RAY + off) / (RP * SQ);
          const mx = Math.floor(u * c + v * s + hw), my = Math.floor(-u * s + v * c + hd);
          if (mx < 0 || my < 0 || mx >= m.w || my >= m.d) return -1;
          const at = m.idx(mx, my, z);
          return m.mat[at] ? at : -1;
        };
        let at = look(0.5, 0.5);
        if (at < 0 && o.thin && S === 1) for (const [a, b] of sub) { const t = look(0.5 + a, 0.5 + b); if (t >= 0 && m.thin[t]) { at = t; break; } }
        if (at < 0) continue;
        const mx = at % m.w, my = Math.floor(at / m.w) % m.d;
        const vv = (mx + 0.5 - hw) * s + (my + 0.5 - hd) * c; // 画面の下向き（手前）の位置
        const dpt = (vv * cosE + (z + 0.5) * SQ) / m.r;
        for (let k = 0; k < RP; k++) {
          const p = X + (Y - k) * RW;
          if (Y - k < 0) continue;
          rcol[p] = lit[at]; rdep[p] = dpt; ridx[p] = at;
        }
      }
    }
  }
  if (S > 1) {
    // 多数決：区画の半分以上が埋まっていれば塗る。色は区画の中で一番多い色（細い物は 1 つでも掛かれば残す）。
    const need = (S * S) / 2;
    const count = new Map<number, number>();
    for (let Y = 0; Y < H; Y++)
      for (let X = 0; X < W; X++) {
        count.clear();
        let n = 0, best = -1, bestN = 0, thin = -1;
        for (let j = 0; j < S; j++)
          for (let i = 0; i < S; i++) {
            const q = X * S + i + (Y * S + j) * RW;
            if (ridx[q] < 0) continue;
            n++;
            if (m.thin[ridx[q]]) thin = q;
            const k = rcol[q], cn = (count.get(k) ?? 0) + 1;
            count.set(k, cn);
            if (cn > bestN) { bestN = cn; best = q; }
          }
        if (n < need) { if (thin < 0 || !o.thin) continue; best = thin; }
        const p = X + Y * W;
        col[p] = rcol[best]; dep[p] = rdep[best]; idx[p] = ridx[best];
      }
  }
  if (o.clean) cleanSilhouette(col, dep, idx, W, H, m);

  // 目鼻の置き直し：見えている向きで、手前に隠す物がなければ 1 画素置く。
  if (o.features) {
    for (const f of m.features) {
      const [x, y, z] = f.p;
      const X = Math.floor(ax + (x * c - y * s) * m.r * P), Y = Math.floor(ay + ((x * s + y * c) * SQ - z) * m.r * P);
      const nv = f.n[0] * s + f.n[1] * c; // 法線の手前向きの成分
      if (nv < 0.35 || X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const p = X + Y * W;
      const fd = (x * s + y * c) * cosE + z * SQ;
      if (dep[p] - fd > 1.2) continue;
      col[p] = rgba(MATS[f.mat].flat ?? MATS[f.mat].r[3]);
    }
  }

  // 内側の線：隣の画素が別の部位で手前にある所（奥側）を、その素材の深い陰にする。
  if (o.lines) {
    const out = col.slice();
    for (let Y = 1; Y < H - 1; Y++)
      for (let X = 1; X < W - 1; X++) {
        const p = X + Y * W;
        if (!col[p] || idx[p] < 0) continue;
        const mt = m.mat[idx[p]];
        if (mt === M.Eye) continue;
        let edge = false;
        for (const q of [p - 1, p + 1, p - W, p + W]) if (col[q] && idx[q] >= 0 && m.part[idx[q]] !== m.part[idx[p]] && dep[q] - dep[p] > 0.6) edge = true;
        if (edge) out[p] = rgba(mix(MATS[mt].r[3], OUT, 0.4));
      }
    col.set(out);
  }

  // 外側の縁取り。
  const ol = rgba(OUT), src = col.slice();
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const i = X + Y * W;
      if (src[i]) continue;
      if ((X > 0 && src[i - 1]) || (X < W - 1 && src[i + 1]) || (Y > 0 && src[i - W]) || (Y < H - 1 && src[i + W])) col[i] = ol;
    }
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  img.data.set(new Uint8ClampedArray(col.buffer));
  ctx.putImageData(img, 0, 0);
  const b = { canvas: cv, ax, ay, ppu: m.r * P };
  bcache.set(key, b);
  return b;
}

/**
 * 輪郭を均す。回すたびに出たり消えたりしやすいのは、輪郭の 1 画素の出っ張りと欠け。
 * 欠け（4 方向のうち 3 つ以上が埋まった空き）は埋め、出っ張り（埋まった隣が 1 つ以下）は削る。
 * 細い物（指）と目鼻の素材は残す。
 */
function cleanSilhouette(col: Uint32Array, dep: Float32Array, idx: Int32Array, W: number, H: number, m: Zombie): void {
  const src = idx.slice();
  for (let Y = 1; Y < H - 1; Y++)
    for (let X = 1; X < W - 1; X++) {
      const p = X + Y * W, nb = [p - 1, p + 1, p - W, p + W];
      const filled = nb.filter((q) => src[q] >= 0);
      if (src[p] < 0) {
        if (filled.length < 3) continue;
        // 埋める色は、横の隣を優先（縦に借りると層の段がずれる）。
        const q = src[p - 1] >= 0 ? p - 1 : src[p + 1] >= 0 ? p + 1 : filled[0];
        col[p] = col[q]; dep[p] = dep[q]; idx[p] = src[q];
      } else if (filled.length <= 1) {
        const at = src[p];
        if (m.thin[at] || m.mat[at] === M.Eye) continue;
        const diag = [p - W - 1, p - W + 1, p + W - 1, p + W + 1].filter((q) => src[q] >= 0).length;
        if (filled.length + diag > 2) continue;
        col[p] = 0; dep[p] = -1e9; idx[p] = -1;
      }
    }
}

const zid = new WeakMap<Zombie, number>();
let zn = 1;
function zcacheKey(m: Zombie): number {
  let i = zid.get(m);
  if (!i) zid.set(m, (i = zn++));
  return i;
}
function norm(v: number[]): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function shadeC(c: number, f: number): number {
  const ch = (s: number) => Math.min(255, Math.max(0, Math.round(((c >> s) & 255) * f)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
function rgba(c: number): number {
  return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
}
