import { figures, type Tile } from '../../render/atlas';
// 人物をスプライトスタッキングで作るための共通のヘルパー（屍者の試し zombie2.ts で決めたやり方を、どの人物にも使えるようにした物）。
//
// 立体：ワールドの単位で組む（1 単位＝r ボクセル）。x は東、y は南、z は上。正面は +y（角度 0 でこちらを向く）。
//       こちらを向いた時、人物の右手は画面の左、つまり -x の側になる。
// 素材：前のドット絵の rampOf と同じ作りの 4 段の色（明・中・陰・深い陰）。光る物・半ば透ける物（網目で描く）も選べる。
// 焼き方：屍者の試しと同じ 4 つの工夫（色の段・部位の境目の線・細い物の拾い方・目鼻の置き直し）を常に入れる。
import { hash3 } from '../../render/voxel';
import { SQ } from '../../render/stack';

export type TrailColor = readonly [number, number, number, number];
export type V3 = [number, number, number];
export type Ramp = [number, number, number, number];

const PALE = 0xefe6d0, DEEP = 0x1a120e;
export const OUT = 0x0b0a0c;

export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
/** 前のドット絵の rampOf と同じ作り方。 */
export function ramp(c: number, hi = 0.22, lo = 0.34): Ramp {
  return [mix(c, PALE, hi), c, mix(c, DEEP, lo), mix(c, DEEP, 0.6)];
}

export interface Mat {
  r: Ramp;
  /** 光の当たり方によらない色（目・暗い穴）。 */
  flat?: number;
  /** 光る（目など）。焼いた画像ではアルファを GLOW_ALPHA にしてフラグにし、描く側が死者の画像で夜に光らせる（設計書 §58）。 */
  glow?: boolean;
  /** 半ば透ける（市松の網目で描く。振りの軌跡など）。 */
  dither?: boolean;
}

interface Feature { p: V3; n: V3; mat: number }

/** 部位。内側の線は、別の部位どうしの境目に引く。 */
export const enum Part { Body = 1, Head, ArmR, ArmL, LegR, LegL, ItemR, ItemL, Extra }

export class Model {
  readonly w: number; readonly d: number; readonly h: number;
  readonly mat: Uint8Array;
  readonly thin: Uint8Array;
  readonly part: Uint8Array;
  readonly features: Feature[] = [];
  readonly c: number;
  constructor(readonly r: number, readonly mats: Mat[], half = 13, height = 40) {
    this.w = this.d = Math.ceil(half * r) * 2;
    this.h = Math.ceil(height * r);
    this.c = this.w / 2;
    this.mat = new Uint8Array(this.w * this.d * this.h);
    this.thin = new Uint8Array(this.mat.length);
    this.part = new Uint8Array(this.mat.length);
  }
  idx(i: number, j: number, k: number) { return i + (j + k * this.d) * this.w; }

  /**
   * lo..hi の範囲のボクセルの中心（ワールドの単位）で test を呼び、返った素材を置く。
   * 0 は何もしない、-1 は消す。thin の物は、ピクセルの中心で外れても掛かっていれば描く（指・刃など）。
   */
  fill(part: Part, lo: V3, hi: V3, test: (x: number, y: number, z: number) => number, thin = false): void {
    const r = this.r, c = this.c;
    const i0 = Math.max(0, Math.floor(c + lo[0] * r)), i1 = Math.min(this.w - 1, Math.ceil(c + hi[0] * r));
    const j0 = Math.max(0, Math.floor(c + lo[1] * r)), j1 = Math.min(this.d - 1, Math.ceil(c + hi[1] * r));
    const k0 = Math.max(0, Math.floor(lo[2] * r)), k1 = Math.min(this.h - 1, Math.ceil(hi[2] * r));
    for (let k = k0; k <= k1; k++)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const v = test((i + 0.5 - c) / r, (j + 0.5 - c) / r, (k + 0.5) / r);
          if (!v) continue;
          const at = this.idx(i, j, k);
          if (v < 0) { this.mat[at] = 0; this.thin[at] = 0; this.part[at] = 0; continue; }
          this.mat[at] = v;
          this.thin[at] = thin ? 1 : 0;
          this.part[at] = part;
        }
  }
  box(part: Part, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number | ((x: number, y: number, z: number) => number)): void {
    this.fill(part, [x0, y0, z0], [x1, y1, z1], (x, y, z) => (x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1 ? (typeof col === 'number' ? col : col(x, y, z)) : 0));
  }
  ell(part: Part, c: V3, rx: number, ry: number, rz: number, col: number | ((x: number, y: number, z: number) => number)): void {
    this.fill(part, [c[0] - rx, c[1] - ry, c[2] - rz], [c[0] + rx, c[1] + ry, c[2] + rz], (x, y, z) =>
      ((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 + ((z - c[2]) / rz) ** 2 <= 1 ? (typeof col === 'number' ? col : col(x, y, z)) : 0);
  }
  /** 2 点を結ぶ太さ rad の棒（端は丸い）。col に t（a から b への 0..1）も渡す。 */
  cap(part: Part, a: V3, b: V3, rad: number, col: number | ((x: number, y: number, z: number, t: number) => number), thin = false): void {
    const lo: V3 = [Math.min(a[0], b[0]) - rad, Math.min(a[1], b[1]) - rad, Math.min(a[2], b[2]) - rad];
    const hi: V3 = [Math.max(a[0], b[0]) + rad, Math.max(a[1], b[1]) + rad, Math.max(a[2], b[2]) + rad];
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
    this.fill(part, lo, hi, (x, y, z) => {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / dd));
      if ((x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2 + (z - a[2] - d[2] * t) ** 2 > rad * rad) return 0;
      return typeof col === 'number' ? col : col(x, y, z, t);
    }, thin);
  }
  /** 円盤（盾など）。中心 c、面の向き n、半径 rad、厚み th。col に中心からの距離（0..1）も渡す。 */
  disk(part: Part, c: V3, n: V3, rad: number, th: number, col: (x: number, y: number, z: number, rr: number) => number): void {
    const l = Math.hypot(n[0], n[1], n[2]) || 1, nn = [n[0] / l, n[1] / l, n[2] / l];
    const R = rad + th;
    this.fill(part, [c[0] - R, c[1] - R, c[2] - R], [c[0] + R, c[1] + R, c[2] + R], (x, y, z) => {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const along = dx * nn[0] + dy * nn[1] + dz * nn[2];
      if (Math.abs(along) > th / 2) return 0;
      const rr = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
      return rr <= rad ? col(x, y, z, rr / rad) : 0;
    });
  }
  /**
   * 目鼻：立体の表面にも塗り、点としても保持する（見えている向きなら必ず 1 ピクセル置く）。
   * 表面は n の向きから探す。paint を false にすると表面には塗らず、焼く時に置き直す 1 ピクセルだけにする
   * （塗ったボクセルは向きと隠れの判定を通らないので、後ろから見えたり、置き直すピクセルと並んで目が二つに割れたりする）。
   */
  feature(p: V3, n: V3, mat: number, paint = true): void {
    this.features.push({ p, n, mat });
    if (!paint) return;
    const r = this.r;
    for (let s = 3; s >= -3; s -= 0.5) {
      const x = p[0] + n[0] * s, y = p[1] + n[1] * s, z = p[2] + n[2] * s;
      const i = Math.floor(this.c + x * r), j = Math.floor(this.c + y * r), k = Math.floor(z * r);
      if (i < 0 || j < 0 || k < 0 || i >= this.w || j >= this.d || k >= this.h) continue;
      const at = this.idx(i, j, k);
      if (this.mat[at]) { this.mat[at] = mat; return; }
    }
  }
}

/**
 * 立った姿を、仰向けに寝かせた新しい立体にする（前（+y）が上、頭が -y の側）。
 * 足元（z=0）が y=+len/2 あたりに来るよう、体の真ん中を原点に寄せ、いちばん低い所を地面に置く。
 */
export function laid(m: Model, height = 12): Model {
  const out = new Model(m.r, m.mats, m.w / 2 / m.r, height);
  let zmax = 0, ymin = 1e9;
  for (let k = 0; k < m.h; k++) for (let j = 0; j < m.d; j++) for (let i = 0; i < m.w; i++) if (m.mat[m.idx(i, j, k)]) { zmax = Math.max(zmax, k); ymin = Math.min(ymin, j); }
  const len = zmax + 1, mid = Math.floor(len / 2);
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        const at = m.idx(i, j, k);
        if (!m.mat[at]) continue;
        const nj = out.d / 2 + (mid - k), nk = j - ymin;
        if (nj < 0 || nj >= out.d || nk >= out.h) continue;
        const to = out.idx(i, nj, nk);
        out.mat[to] = m.mat[at]; out.thin[to] = m.thin[at]; out.part[to] = m.part[at];
      }
  for (const f of m.features) {
    const [x, y, z] = f.p;
    out.features.push({ p: [x, (mid - z * m.r) / m.r, y - (ymin - m.c) / m.r], n: [f.n[0], -f.n[2], f.n[1]], mat: f.mat });
  }
  return out;
}

/**
 * 立った姿を、うつ伏せに寝かせた新しい立体にする（背が上、頭が +y の側）。倒れ伏して這う者（§45）。
 * 頭を立った姿の前（+y）の側に置くので、立った姿と同じ向きで描けば、頭が向き（這う向き）の先に来る。
 * laid を体の長い軸まわりに半回転し、さらに鉛直の軸まわりに半回転した形（鏡に映した姿にはならない）。
 */
export function laidProne(m: Model, height = 12): Model {
  const out = new Model(m.r, m.mats, m.w / 2 / m.r, height);
  let zmax = 0, ymax = -1;
  for (let k = 0; k < m.h; k++) for (let j = 0; j < m.d; j++) for (let i = 0; i < m.w; i++) if (m.mat[m.idx(i, j, k)]) { zmax = Math.max(zmax, k); ymax = Math.max(ymax, j); }
  const len = zmax + 1, mid = Math.floor(len / 2);
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        const at = m.idx(i, j, k);
        if (!m.mat[at]) continue;
        const ni = i, nj = out.d / 2 + (k - mid), nk = ymax - j;
        if (ni < 0 || ni >= out.w || nj < 0 || nj >= out.d || nk >= out.h) continue;
        const to = out.idx(ni, nj, nk);
        out.mat[to] = m.mat[at]; out.thin[to] = m.thin[at]; out.part[to] = m.part[at];
      }
  for (const f of m.features) {
    const [x, y, z] = f.p;
    out.features.push({ p: [x, (z * m.r - mid) / m.r, (ymax - m.c) / m.r - y], n: [f.n[0], f.n[2], -f.n[1]], mat: f.mat });
  }
  return out;
}

/** 決まった揺らぎ（0..1）。 */
export function hsh(x: number, y: number, z: number, n = 0): number {
  return hash3(Math.floor(x * 2), Math.floor(y * 2), Math.floor(z * 2) * 31 + n);
}

/** 点 p を、x 軸まわり（前後に倒す）に、中心 c で角度 a だけ回す（+ で前へ倒れる）。 */
export function pitch(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------------------------------------------------------------------------------------------
// 焼き込み
// ---------------------------------------------------------------------------------------------

export interface Baked { tile: Tile; ax: number; ay: number; ppu: number }
const bcache = new Map<string, Baked>();
/** 焼いた画像をキャッシュする数（ゲームでは 16 方向 × 姿 × 人物の種類ぶん要る）。 */
const MAX_BAKED = 3000;
export function clearBakes(): void { bcache.clear(); }

/** 立体を角度 angle で焼く。key は立体を見分ける名前（同じ名前・角度ならキャッシュを返す）。 */
/** tint の 3 つ目を true にすると、ドット絵の tint と同じく縁取りは寄せない（騎士の怯みなど前に作った物は寄せたまま）。 */
export function bake(key: string, m: Model, angle: number, tint?: [number, number] | [number, number, boolean]): Baked {
  const ck = `${key}:${angle.toFixed(4)}:${tint ? tint.join(',') : ''}`;
  const hit = bcache.get(ck);
  if (hit?.tile.touch()) { bcache.delete(ck); bcache.set(ck, hit); return hit; } // 使った物を新しい側へ
  const b = colorFigure(shadeFigure(m, angle), m.mats, tint);
  bcache.set(ck, b);
  if (bcache.size > MAX_BAKED) bcache.delete(bcache.keys().next().value!); // いちばん長く使っていない物を捨てる
  return b;
}

/** 透明は 0、輪郭は 1。下位 3 ビットに陰の段、上位に素材番号（1 以上）を残し、色違いの姿で共有する。 */
export interface FigureShading {
  pixels: Uint16Array;
  width: number; height: number;
  ax: number; ay: number; ppu: number;
}
const OUTLINE = 1, INNER = 4;

export function shadeFigure(m: Model, angle: number): FigureShading {
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  const R = Math.hypot(hw, hd);
  const W = Math.ceil(R * 2) + 4, H = Math.ceil(R * 2 * SQ + m.h) + 4;
  const ax = W / 2, ay = H - Math.ceil(R * SQ) - 2;
  const col = new Uint16Array(W * H);
  const dep = new Float32Array(W * H).fill(-1e9);
  const idx = new Int32Array(W * H).fill(-1);
  const L = norm([-0.62, 0.3, 0.72]);
  const lm: V3 = [L[0] * c + L[1] * s, -L[0] * s + L[1] * c, L[2]];
  const cosE = Math.sqrt(1 - SQ * SQ);

  // 層を下から順に重ねる。奥行き（手前ほど大きい）と、どのボクセルかも記録する。
  const look = (u: number, v: number, z: number) => {
    const mx = Math.floor(u * c + v * s + hw), my = Math.floor(-u * s + v * c + hd);
    if (mx < 0 || my < 0 || mx >= m.w || my >= m.d) return -1;
    const at = m.idx(mx, my, z);
    return m.mat[at] ? at : -1;
  };
  const sub = [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]];
  const front = (at: number) => ((at % m.w) + 0.5 - hw) * s + ((Math.floor(at / m.w) % m.d) + 0.5 - hd) * c;

  // ボクセルごとの色：面の向き（近所から求める）と光で、4 段のどれかに丸める。くぼみと足元は一段暗く。
  const lit = new Uint8Array(m.mat.length);
  for (let z = 0; z < m.h; z++) {
    let x0 = W, x1 = -1, y0 = H, y1 = -1, hasThin = false;
    const dz0 = z === 0 ? 0 : -1, dz1 = z === m.h - 1 ? 0 : 1;
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const at = m.idx(x, y, z), mt = m.mat[at];
        if (!mt) continue;
        if (m.thin[at]) hasThin = true;
        // 色を決める時に、この層にあるボクセルの中心を画面に映して外枠を取る。
        const u = x + 0.5 - hw, v = y + 0.5 - hd;
        const px = ax + u * c - v * s, py = ay - z + (u * s + v * c) * SQ;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px);
        y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        const def = m.mats[mt];
        if (def.flat != null) continue;
        let nx = 0, ny = 0, nz = 0, filled = 0;
        // 周囲の 26 点ごとに箱の内外を判定せず、行の両端だけを先に決める。
        const dx0 = x === 0 ? 0 : -1, dx1 = x === m.w - 1 ? 0 : 1;
        const dy0 = y === 0 ? 0 : -1, dy1 = y === m.d - 1 ? 0 : 1;
        for (let dz = dz0; dz <= dz1; dz++)
          for (let dy = dy0; dy <= dy1; dy++) {
            const row = m.idx(x, y + dy, z + dz);
            for (let dx = dx0; dx <= dx1; dx++) if (m.mat[row + dx]) { nx -= dx; ny -= dy; nz -= dz; filled++; }
          }
        filled--; // 自分自身は数えない（向きへの寄与は 0）。
        const n = nx || ny || nz ? norm([nx, ny, nz]) : ([0, 0, 1] as V3);
        const d = n[0] * lm[0] + n[1] * lm[1] + n[2] * lm[2];
        let i = d > 0.55 ? 0 : d > -0.05 ? 1 : d > -0.55 ? 2 : 3;
        if (filled > 19 && i < 3) i++;
        if (z < 1.5 * m.r && i < 2) i = 2;
        lit[at] = i;
      }

    // ピクセルの中で試す点がボクセルに届く範囲だけを調べる。中心から角までは回しても 1 未満。
    if (x1 < x0) continue;
    const left = Math.max(0, Math.floor(x0 - 1)), right = Math.min(W, Math.ceil(x1 + 1));
    const top = Math.max(0, Math.floor(y0 - 1)), bottom = Math.min(H, Math.ceil(y1 + 1));
    for (let Y = top; Y < bottom; Y++) {
      const v0 = (Y + 0.25 - ay + z) / SQ, v1 = (Y + 0.75 - ay + z) / SQ;
      for (let X = left; X < right; X++) {
        // 縦は SQ（0.5）でつぶれるので、1 ピクセルの行に奥行きのボクセルが 2 列入る。2 点で拾い、手前の方を取る
        // （1 点だけだと、奥行き 1 ボクセルの薄い物（陣羽織など）が、角度によって丸ごと消える）。
        let at = look(X + 0.5 - ax, v0, z);
        const at2 = look(X + 0.5 - ax, v1, z);
        if (at2 >= 0 && (at < 0 || front(at2) > front(at))) at = at2;
        if (at < 0 && hasThin) for (const [a, b] of sub) {
          const t = look(X + a - ax, (Y + b - ay + z) / SQ, z);
          if (t >= 0 && m.thin[t]) { at = t; break; }
        }
        if (at < 0) continue;
        if (m.mats[m.mat[at]].dither && (X + Y) % 2 === 0) continue;
        const mx = at % m.w, my = Math.floor(at / m.w) % m.d;
        const vv = (mx + 0.5 - hw) * s + (my + 0.5 - hd) * c;
        const p = X + Y * W;
        col[p] = (m.mat[at] << 3) | lit[at];
        dep[p] = (vv * cosE + (z + 0.5) * SQ) / m.r; idx[p] = at;
      }
    }
  }

  // 目鼻の置き直し：見えている向きで、手前に隠す物がなければ 1 ピクセル置く。
  for (const f of m.features) {
    const [x, y, z] = f.p;
    const X = Math.floor(ax + (x * c - y * s) * m.r), Y = Math.floor(ay + ((x * s + y * c) * SQ - z) * m.r);
    const nv = f.n[0] * s + f.n[1] * c;
    if (nv < 0.35 || X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const p = X + Y * W;
    const fd = (x * s + y * c) * cosE + z * SQ;
    if (dep[p] - fd > 1.2) continue;
    col[p] = (f.mat << 3) | 3;
  }

  // 内側の線：別の部位が手前にある境目の、奥側のピクセルを深い陰にする。
  // 隣の画素は有無だけを見るので、陰の段はその場で書き換えられる。
  for (let Y = 1; Y < H - 1; Y++)
    for (let X = 1; X < W - 1; X++) {
      const p = X + Y * W;
      if (!col[p] || idx[p] < 0) continue;
      const def = m.mats[m.mat[idx[p]]];
      if (def.flat != null || def.dither) continue;
      for (const q of [p - 1, p + 1, p - W, p + W]) {
        if (!col[q] || idx[q] < 0 || m.part[idx[q]] === m.part[idx[p]] || dep[q] - dep[p] <= 0.6) continue;
        if (m.mats[m.mat[idx[q]]].dither) continue;
        col[p] = (m.mat[idx[p]] << 3) | INNER;
        break;
      }
    }

  // 外側の縁取り（半ば透ける物のまわりには付けない）。
  const src = col.slice();
  const solid = (q: number) => src[q] && !(idx[q] >= 0 && m.mats[m.mat[idx[q]]].dither);
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const i = X + Y * W;
      if (src[i]) continue;
      if ((X > 0 && solid(i - 1)) || (X < W - 1 && solid(i + 1)) || (Y > 0 && solid(i - W)) || (Y < H - 1 && solid(i + W))) col[i] = OUTLINE;
    }
  return { pixels: col, width: W, height: H, ax, ay, ppu: m.r };
}

export function colorFigure(shading: FigureShading, mats: Mat[], tint?: [number, number] | [number, number, boolean]): Baked {
  const { pixels, width, height, ax, ay, ppu } = shading;
  const tile = figures.allocate(width, height);
  const img = tile.image();
  const col = new Uint32Array(img.data.buffer, img.data.byteOffset, pixels.length);
  const ol = rgba(OUT);
  for (let i = 0; i < pixels.length; i++) {
    const code = pixels[i];
    if (!code) continue;
    if (code === OUTLINE) { col[i] = ol; continue; }
    const def = mats[code >> 3], shade = code & 7;
    if (shade === INNER) { col[i] = rgba(mix(def.r[3], OUT, 0.4)); continue; }
    const color = rgba(def.flat ?? def.r[shade]);
    col[i] = def.glow ? glowMark(color) : color;
  }
  // 色を一色へ寄せる（怯んだ時の赤みなど。ドット絵の tint と同じ）。
  if (tint) {
    const [tc, t] = tint, tr = (tc >> 16) & 255, tg = (tc >> 8) & 255, tb = tc & 255, keep = tint[2] === true;
    for (let i = 0; i < col.length; i++) {
      const v = col[i];
      if (!v || (keep && v === ol) || v >>> 24 === GLOW_ALPHA) continue; // 光るピクセル（目・火）は寄せない（暗い色に寄せると光が鈍る）
      const r = v & 255, g2 = (v >> 8) & 255, b2 = (v >> 16) & 255;
      col[i] = ((v & 0xff000000) | (Math.round(b2 + (tb - b2) * t) << 16) | (Math.round(g2 + (tg - g2) * t) << 8) | Math.round(r + (tr - r) * t)) >>> 0;
    }
  }
  tile.put(img);
  return { tile, ax, ay, ppu };
}

/**
 * 振った物の先の跡（立体の座標）：溜めの姿（手 h0・向き d0）から打つ姿（手 h1・向き d1）まで、刃の向きを球面でなめらかに回し、
 * 手はまっすぐ動かして、長さ len の先が通った所を並べる。跡は打つ姿の刃先で終わる（剣とつながって見える）。
 * 太さは振り始めが細く、振り切る手前で最も太い（速さの見せ方）。
 */
export function swingTrail(h0: V3, d0: V3, h1: V3, d1: V3, len: number, wMax: number, n = 16): { p: V3; w: number }[] {
  const a = norm(d0), b = norm(d1);
  const cos = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const om = Math.acos(cos), so = Math.sin(om);
  const out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ka = so < 1e-4 ? 1 - t : Math.sin((1 - t) * om) / so, kb = so < 1e-4 ? t : Math.sin(t * om) / so;
    const d: V3 = [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
    const h: V3 = [h0[0] + (h1[0] - h0[0]) * t, h0[1] + (h1[1] - h0[1]) * t, h0[2] + (h1[2] - h0[2]) * t];
    out.push({ p: [h[0] + d[0] * len, h[1] + d[1] * len, h[2] + d[2] * len], w: 0.4 + wMax * Math.sin(t * Math.PI * 0.85) * t });
  }
  return out;
}

/**
 * 突きの跡（立体の座標）：穂先の先へ短く鋭く伸びる筋（槍は柄に沿ってまっすぐ動くので、弧では柄に隠れて見えない）。
 * 穂先のすぐ前が最も太く、先へ細くなる。柄の上にも少し重ねて、穂先とつながって見えるようにする。
 */
export function thrustTrail(hand: V3, dir: V3, len: number): { p: V3; w: number }[] {
  const d = norm(dir), out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, s = len - 5 + t * 11;
    out.push({ p: [hand[0] + d[0] * s, hand[1] + d[1] * s, hand[2] + d[2] * s], w: 0.3 + 2.2 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * (1 - t) });
  }
  return out;
}

/**
 * 動きの跡（振りの軌跡など）を、画面の上の太さつきの線として焼く。立体と同じ原点・同じ 1 単位＝ppu ピクセル。
 * 半ば透ける一色（ドット絵の ARC_FOE と同じ色）で、縁取りはしない。
 */
export function bakeTrail(key: string, pts: { p: V3; w: number }[], angle: number, ppu = 1, color: TrailColor = [216, 176, 160, 158]): Baked {
  const ck = `trail:${key}:${angle.toFixed(4)}:${ppu}`;
  const hit = bcache.get(ck);
  if (hit?.tile.touch()) { bcache.delete(ck); bcache.set(ck, hit); return hit; } // 使った物を新しい側へ
  const c = Math.cos(angle), s = Math.sin(angle);
  const sp = pts.map(({ p, w }) => ({ x: (p[0] * c - p[1] * s) * ppu, y: ((p[0] * s + p[1] * c) * SQ - p[2]) * ppu, w: w * ppu }));
  const pad = 4, x0 = Math.floor(Math.min(...sp.map((q) => q.x - q.w))) - pad, y0 = Math.floor(Math.min(...sp.map((q) => q.y - q.w))) - pad;
  const x1 = Math.ceil(Math.max(...sp.map((q) => q.x + q.w))) + pad, y1 = Math.ceil(Math.max(...sp.map((q) => q.y + q.w))) + pad;
  const W = x1 - x0, H = y1 - y0;
  const tile = figures.allocate(W, H);
  const img = tile.image();
  // ピクセルごとに、線までの近さと、その場所の太さを比べる（ぼかさない）。
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const px = X + x0 + 0.5, py = Y + y0 + 0.5;
      for (let i = 0; i + 1 < sp.length; i++) {
        const a = sp[i], b = sp[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
        const w = (a.w + (b.w - a.w) * t) / 2;
        if ((px - a.x - dx * t) ** 2 + (py - a.y - dy * t) ** 2 <= w * w) { img.data.set(color, (Y * W + X) * 4); break; }
      }
    }
  tile.put(img);
  const out = { tile, ax: -x0, ay: -y0, ppu };
  bcache.set(ck, out);
  if (bcache.size > MAX_BAKED) bcache.delete(bcache.keys().next().value!);
  return out;
}

/**
 * 松明の炎（ドット絵の drawFlame と同じ形・色）。1 単位＝1 ピクセルの小さな画像で、根元が (ax, ay)。
 * 炎は立体にせず、画面の上に描く（揺らぎが 4 フレームで、向きによらない）。
 */
export function flameSprite(phase: number): Baked {
  const p = ((phase % 4) + 4) % 4, ck = `flame:${p}`;
  const hit = bcache.get(ck);
  if (hit?.tile.touch()) { bcache.delete(ck); bcache.set(ck, hit); return hit; } // 使った物を新しい側へ
  const W = 9, H = 10, ox = 3, oy = 8;
  const tile = figures.allocate(W, H);
  const img = tile.image();
  const dot = (x: number, y: number, rgb: number, a = 255) => {
    // 根元の淡い光は一番下の行より下にもかかる。
    if (y < H) img.data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, a], (y * W + x) * 4);
  };
  const FL = [0xfff3c0, 0xf7c65a, 0xe2802e, 0xa8421c];
  for (let y = -4; y <= 2; y++) for (let x = -2; x <= 4; x++) if ((x - 1) ** 2 + (y + 1) ** 2 <= 9) dot(ox + x, oy + y, FL[1], 41);
  const hgt = [4, 5, 4, 6][p], sw = [0, 1, 0, -1][p];
  for (let j = 0; j < hgt; j++) {
    const t = j / hgt, off = Math.round(sw * t), wd = j < hgt - 2 ? 1 : 0;
    for (let i = -wd; i <= wd + 1; i++) {
      if (wd === 0 && i > 0) continue;
      dot(ox + i + off, oy - j, t < 0.3 ? (i === 0 || i === 1 ? FL[0] : FL[1]) : t < 0.7 ? FL[1] : FL[2]);
    }
  }
  dot(ox + sw, oy - hgt, FL[3]);
  tile.put(img);
  const b = { tile, ax: ox, ay: oy, ppu: 1 };
  bcache.set(ck, b);
  if (bcache.size > MAX_BAKED) bcache.delete(bcache.keys().next().value!);
  return b;
}

/** 立体の点が、角度 angle で焼いた画像のどこに来るか（原点からのピクセル。1 単位＝1）。 */
export function project(p: V3, angle: number): [number, number] {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [p[0] * c - p[1] * s, (p[0] * s + p[1] * c) * SQ - p[2]];
}

function norm(v: number[]): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
/**
 * 光るピクセルのアルファ。見た目は不透明と変わらず、描く側（scene の figureShader）が光るピクセルを見分けるフラグになる。
 * 画像を重ねて一枚にする時（figures.ts の compose）も、下が透明なら値はそのまま残る。
 */
export const GLOW_ALPHA = 254;
function glowMark(v: number): number {
  return ((v & 0x00ffffff) | (GLOW_ALPHA << 24)) >>> 0;
}

function rgba(c: number): number {
  return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
}
