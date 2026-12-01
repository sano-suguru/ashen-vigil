/*
 * knight.ts — 騎士（主人公とほかの集落の騎士）のドット絵。
 *
 * 背丈は約30ドット（兜の飾り布まで）。住民の大人（約25）より少し高い、細い姿で描く。
 *   - 体は黒に近い鉄。明るいのは刃・盾の縁・金の小さな印・兜の飾り布だけにする。
 *   - 縁取りは人物全体の外側に一周だけ。内側の境目は、左（光の側）を明るく右を暗くして分ける。
 * 座標と Sprite の約束は pixels.ts と同じ（足の下の行が y=0、中央は -1 と 0 の列の間、上が負）。
 * 同じ引数には同じ Sprite を返す。
 */

import { FRAME_COUNTS, type Dir, type KnightPose, type Sprite, type UndeadPose } from './pixels';

type Col = readonly [number, number, number, number];
type Ramp = readonly [Col, Col, Col, Col]; // 明・中・陰・深い陰
const hex = (s: string, a = 255): Col => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), a];
const ramp = (a: string, b: string, c: string, d: string): Ramp => [hex(a), hex(b), hex(c), hex(d)];

/** 騎士の武具（剣 0..2・鎧 0..2・盾 0..1）。色と刃の長さで見た目に出す。 */
export interface KnightGearLook {
  sword: number;
  armor: number;
  shield: number;
}

// ---------------------------------------------------------------------------------------------
// 色
// ---------------------------------------------------------------------------------------------

const OUT = hex('#0b0a0c');
const SLIT = hex('#060507');
const RIVET = hex('#8d93a0');
const ARC = hex('#efe9d8', 150);
const CAPE = ramp('#2c2a31', '#1f1d23', '#151418', '#0f0e11');
const GOLD = ramp('#c9a85e', '#8f7440', '#5c4a2a', '#3e3220');
const PLUME = ramp('#a4463b', '#74302a', '#4c1e1b', '#331412');
const SH_RIM = [hex('#cfcabd'), hex('#8a867c')] as const;
const WOOD = ramp('#7a5a37', '#5e452a', '#45321f', '#2e2215');
const FL = [hex('#fff3c0'), hex('#f7c65a'), hex('#e2802e'), hex('#a8421c')] as const;

interface Pal {
  ir: Ramp; tab: Ramp; blade: readonly [Col, Col, Col]; bladeLen: number; mail: boolean;
  plume: Ramp; cape: Ramp;
  /** 兜の目の切れ込みに灯る光（屍騎士）。 */
  eye?: Col;
  /** 裾やマントの破れ（屍騎士）。 */
  torn?: boolean;
  /** 屍騎士：盾は欠けて印が褪せ、羽根飾りは折れた根元だけ、鎧に錆の斑。 */
  dead?: boolean;
  /** 空の鎧（設計書 §28）：中身がない。盾・マント・羽根飾りを持たず、兜の奥は真っ暗。 */
  hollow?: boolean;
}
const IRONS: Ramp[] = [
  ramp('#5d626e', '#363944', '#25272e', '#17181d'), // 鉄
  ramp('#76818f', '#46505e', '#2a313c', '#181c23'), // 鎖帷子：青みの鉄に細かな目
  ramp('#b0b6c0', '#6a707c', '#3c414a', '#22252b'), // 板金：明るく磨いた鋼
];
const TABS: Ramp[] = [
  ramp('#5e2a24', '#43201d', '#2e1716', '#1e1010'),
  ramp('#5e2a24', '#43201d', '#2e1716', '#1e1010'),
  ramp('#8a3027', '#64221d', '#431815', '#2a0f0d'), // 板金には深紅の陣羽織
];
const BLADES: [Col, Col, Col][] = [
  [hex('#b4b1a6'), hex('#8a877e'), hex('#615e57')], // 古い剣：鈍い
  [hex('#f6f3e8'), hex('#bdbab0'), hex('#7d7a72')],
  [hex('#fffdf4'), hex('#dcd9cf'), hex('#9a978e')], // 長剣：冴えた鋼
];
const CORPSE_PAL: Pal = {
  ir: ramp('#6c5a4c', '#4a3c33', '#352b25', '#221c18'),
  tab: ramp('#4a3a34', '#3a2e2a', '#2a2220', '#1c1715'),
  blade: [hex('#8c7a66'), hex('#6e5e4e'), hex('#4e4238')], bladeLen: 11, mail: false,
  plume: ramp('#6a5a50', '#544840', '#3e3530', '#2a2420'), cape: CAPE,
};
/** 屍騎士（行方知れずの騎士の成れの果て）：錆びた鎧・色の抜けた陣羽織・破れたマント・緑に灯る目。 */
const DEAD_PAL: Pal = {
  // 鎧は黒ずんだ鉄（騎士より暗く、青みが抜ける）。茶色一色にせず、錆は斑で置く。
  ir: ramp('#5e5a55', '#3b3835', '#282624', '#191817'),
  tab: ramp('#4a2e29', '#36231f', '#261917', '#191110'), // 色の抜けた陣羽織（元は騎士と同じ赤）
  blade: [hex('#8e8a80'), hex('#6a665e'), hex('#4c4943')], bladeLen: 11, mail: false,
  plume: ramp('#5a4440', '#45332f', '#332623', '#221a18'), cape: ramp('#2e2a26', '#221f1c', '#181614', '#100e0d'),
  eye: hex('#b8e0a0'), torn: true, dead: true,
};
/** 空の鎧：落ちた町の兵の、錆びた古い鎧。陣羽織は朽ちて鉄と同じ色に沈み、剣は欠けた古い長剣。 */
const HOLLOW_PAL: Pal = {
  ir: ramp('#625c54', '#3e3a35', '#2a2724', '#1a1817'),
  tab: ramp('#3a3632', '#2c2926', '#201e1c', '#151413'),
  blade: [hex('#86817a'), hex('#625e58'), hex('#45423e')], bladeLen: 12, mail: true,
  plume: ramp('#3a3632', '#2c2926', '#201e1c', '#151413'), cape: ramp('#3a3632', '#2c2926', '#201e1c', '#151413'),
  eye: hex('#050405'), torn: true, dead: true, hollow: true,
};
const RUST = [hex('#7a4a30'), hex('#5c3524')] as const;

function palOf(gear: KnightGearLook): Pal {
  const a = Math.max(0, Math.min(2, gear.armor)), s = Math.max(0, Math.min(2, gear.sword));
  return { ir: IRONS[a], tab: TABS[a], blade: BLADES[s], bladeLen: 10 + s * 2, mail: a === 1, plume: PLUME, cape: CAPE };
}

// ---------------------------------------------------------------------------------------------
// 描く板
// ---------------------------------------------------------------------------------------------

const W = 56, H = 60, AX = 28, AY = 52;

class Buf {
  readonly d = new Uint8ClampedArray(W * H * 4);
  idx(x: number, y: number): number {
    const X = Math.round(x) + AX, Y = Math.round(y) + AY;
    return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : (Y * W + X) * 4;
  }
  p(x: number, y: number, c: Col): void {
    const i = this.idx(x, y);
    if (i < 0 || c[3] === 0) return;
    const d = this.d;
    if (c[3] >= 255 || d[i + 3] === 0) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.max(c[3], d[i + 3]); return; }
    const a = c[3] / 255;
    for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - a) + c[k] * a;
  }
  rect(x: number, y: number, w: number, h: number, c: Col): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c);
  }
  hl(x0: number, x1: number, y: number, c: Col): void { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.p(x, y, c); }
  vl(x: number, y0: number, y1: number, c: Col): void { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.p(x, y, c); }
  pts(x0: number, y0: number, x1: number, y1: number): [number, number][] {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const out: [number, number][] = [];
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      out.push([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return out;
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: (x: number, y: number, u: number, v: number) => Col | null): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
      if (u * u + v * v > 1) continue;
      const col = c(x, y, u, v);
      if (col) this.p(x, y, col);
    }
  }
  /** 2ドット幅の手足。左（光の側）の列を明るく。 */
  limb(x0: number, y0: number, x1: number, y1: number, hi: Col, mid: Col): void {
    for (const [x, y] of this.pts(x0, y0, x1, y1)) { this.p(x, y, hi); this.p(x + 1, y, mid); }
  }
  flip(): void {
    const d = this.d;
    for (let y = 0; y < H; y++) for (let x = 0; x < W >> 1; x++) {
      const i = (y * W + x) * 4, j = (y * W + (W - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) { const t = d[i + k]; d[i + k] = d[j + k]; d[j + k] = t; }
    }
  }
  /** 立ち姿を横に寝かせる（頭が左、headRight で右）。足の点を中心に、地面に沿わせる。 */
  lay(headRight: boolean): void {
    const s = this.d.slice();
    this.d.fill(0);
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s[(y * W + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return;
    const len = y1 - y0 + 1, thick = x1 - x0 + 1;
    const bx = AX - (len >> 1), by = AY - thick;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      if (!s[i + 3]) continue;
      let nx = y - y0;
      if (headRight) nx = len - 1 - nx;
      const ny = x1 - x;
      const j = ((by + ny) * W + bx + nx) * 4;
      if (j < 0 || j >= s.length) continue;
      for (let k = 0; k < 4; k++) this.d[j + k] = s[i + k];
    }
  }
  /** 人物全体の外側だけに縁取り（内側の境目には引かない）。 */
  outline(): void {
    const m = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) m[i] = this.d[i * 4 + 3] >= 128 ? 1 : 0;
    const set = (i: number, c: Col) => { const o = i * 4; this.d[o] = c[0]; this.d[o + 1] = c[1]; this.d[o + 2] = c[2]; this.d[o + 3] = c[3]; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (m[i]) continue;
      const L = x > 0 && m[i - 1], R = x < W - 1 && m[i + 1], U = y > 0 && m[i - W], D = y < H - 1 && m[i + W];
      if (!(L || R || U || D)) continue;
      set(i, OUT);
    }
  }
  tint(c: Col, t: number): void {
    const d = this.d;
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      if (!d[o + 3]) continue;
      for (let k = 0; k < 3; k++) d[o + k] += (c[k] - d[o + k]) * t;
    }
  }
  sprite(): Sprite {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (ctx) { const img = ctx.createImageData(W, H); img.data.set(this.d); ctx.putImageData(img, 0, 0); }
    return { canvas: cv, ax: AX, ay: AY };
  }
}

// ---------------------------------------------------------------------------------------------
// 姿勢
// ---------------------------------------------------------------------------------------------

type V = 0 | 1 | 3; // 正面・横（いつも左向きで描き、右向きは裏返す）・背面
type Off = 'shield' | 'torch';

interface Rig {
  bob: number;
  lift: [number, number]; // 正面・背面：足を上げる（右, 左）
  stride: [number, number]; // 横：足先の前後（右, 左）。負が前（左）。
  hR: [number, number]; hL: [number, number]; // 手の位置
  sword: number; // 剣の向き（度、0=右、90=下）
  swordLen: number; // 刃の長さの差（武具の長さに足す）
  shield: 'carry' | 'block';
  arc: boolean;
  armsOut: boolean;
}

// 背丈 30（飾り布込み）：兜 -28..-24・喉 -23・胴 -22..-15（肩から腰へ絞る）・帯 -14・脚 -12..-1。
const HIP = -12, WAIST = -15, SHO = -22, HELM_B = -24, HELM_T = -28;

function rigOf(v: V, off: Off, pose: KnightPose, f: number): Rig {
  const r: Rig = { bob: 0, lift: [0, 0], stride: [0, 0], hR: [0, 0], hL: [0, 0], sword: 0, swordLen: 0, shield: 'carry', arc: false, armsOut: false };
  if (v === 0) { r.hR = [-5, -14]; r.hL = [3, -15]; r.sword = 116; }
  else if (v === 3) { r.hR = [3, -14]; r.hL = [-5, -15]; r.sword = 64; }
  else { r.hR = [0, -14]; r.hL = [-2, -15]; r.sword = 122; }
  // 松明は胸の高さに掲げる。
  if (off === 'torch') r.hL = v === 0 ? [4, -19] : v === 3 ? [-6, -19] : [-4, -18];
  if (pose === 'idle') r.bob = f % 2;
  if (pose === 'walk') {
    const k = f % 4;
    if (v === 1) {
      const s = [-3, 0, 3, 0][k];
      r.stride = [s, -s];
      r.bob = k % 2 === 0 ? 0 : -1;
      r.hR = [r.hR[0] + Math.round(s / 2), r.hR[1]];
      if (off === 'shield') r.hL = [r.hL[0] - Math.round(s / 2), r.hL[1]];
    } else {
      r.lift = [k === 1 ? 1 : 0, k === 3 ? 1 : 0];
      r.bob = k % 2 === 1 ? -1 : 0;
      r.hR = [r.hR[0], r.hR[1] - (k === 3 ? 1 : 0)];
      if (off === 'shield') r.hL = [r.hL[0], r.hL[1] - (k === 1 ? 1 : 0)];
    }
  }
  if (pose === 'attack') {
    if (v === 1) {
      if (f === 0) { r.hR = [2, -25]; r.sword = -35; r.stride = [1, -1]; }
      if (f === 1) { r.hR = [-7, -18]; r.sword = 174; r.arc = true; r.stride = [-3, 2]; r.bob = 1; }
      if (f === 2) { r.hR = [-5, -14]; r.sword = 142; r.stride = [-2, 2]; }
    } else if (v === 0) {
      if (f === 0) { r.hR = [-6, -26]; r.sword = -112; }
      if (f === 1) { r.hR = [-1, -16]; r.sword = 75; r.swordLen = -3; r.arc = true; r.bob = 1; }
      if (f === 2) { r.hR = [2, -14]; r.sword = 35; }
    } else {
      if (f === 0) { r.hR = [5, -26]; r.sword = -65; }
      if (f === 1) { r.hR = [0, -21]; r.sword = -92; r.swordLen = -5; r.arc = true; r.bob = 1; }
      if (f === 2) { r.hR = [-3, -16]; r.sword = 160; }
    }
  }
  if (pose === 'block') {
    r.bob = 1;
    if (off === 'shield') {
      r.shield = 'block';
      if (v === 0) r.hL = [-1, -18];
      else if (v === 1) { r.hL = [-5, -18]; r.stride = [-2, 2]; }
      else r.hL = [-1, -18];
    } else {
      // 松明の時は剣を斜めに立てて受ける。
      if (v === 0) { r.hR = [-3, -17]; r.sword = -60; }
      else if (v === 1) { r.hR = [-4, -17]; r.sword = -115; r.stride = [-2, 2]; }
      else { r.hR = [2, -18]; r.sword = -120; r.swordLen = -4; }
    }
  }
  if (pose === 'hurt') {
    r.bob = 1; r.armsOut = true;
    if (v === 0) { r.hR = [-7, -18]; r.sword = 150; if (off === 'shield') r.hL = [5, -18]; }
    else if (v === 1) { r.hR = [3, -18]; r.sword = 30; r.stride = [2, -1]; }
    else { r.hR = [6, -18]; r.sword = 30; if (off === 'shield') r.hL = [-7, -18]; }
  }
  return r;
}

// ---------------------------------------------------------------------------------------------
// 部品
// ---------------------------------------------------------------------------------------------

function drawSword(b: Buf, P: Pal, hx: number, hy: number, ang: number, len: number): void {
  const rad = (ang * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad);
  let px = -dy, py = dx;
  if (py < 0) { px = -px; py = -py; }
  const at = (s: number, o = 0): [number, number] => [Math.round(hx + dx * s + px * o), Math.round(hy + dy * s + py * o)];
  { const [x, y] = at(-2); b.p(x, y, GOLD[1]); }
  { const [x, y] = at(-1); b.p(x, y, P.ir[2]); }
  for (let o = -2; o <= 2; o++) { const [x, y] = at(1, o); b.p(x, y, o === 0 ? GOLD[0] : GOLD[2]); }
  // 刃：細く長く明るい
  for (let s = 2; s <= len; s++) { const [x, y] = at(s); b.p(x, y, s < len * 0.6 ? P.blade[0] : P.blade[1]); }
  { const [x, y] = at(len + 1); b.p(x, y, P.blade[2]); }
}

function drawShield(b: Buf, P: Pal, v: V, mode: 'carry' | 'block', hx: number, hy: number): void {
  // 凧形の盾。正面を向けた時は暗い面に明るい縁と小さな金の印。
  const rows: [number, number][] = [[0, 4], [0, 4], [0, 4], [0, 4], [1, 3], [1, 3], [2, 2]];
  let ox = hx, oy = hy - 4, narrow = false, back = false;
  if (v === 0) { ox = mode === 'block' ? hx - 2 : hx + 1; oy = mode === 'block' ? hy - 3 : hy - 5; }
  if (v === 3) { back = true; narrow = mode !== 'block'; ox = mode === 'block' ? hx - 2 : hx - 1; oy = hy - 5; }
  if (v === 1) { narrow = true; ox = mode === 'block' ? hx - 1 : hx - 2; oy = hy - 4; }
  rows.forEach(([a0, a1], j) => {
    if (narrow) { a0 = Math.min(a0, 1); a1 = Math.min(a1, 2); if (j >= 5) { a0 = 1; a1 = 1; } }
    for (let i = a0; i <= a1; i++) {
      const rimL = i === a0 || j === 0, rimR = i === a1 || j === rows.length - 1;
      let c: Col;
      if (back && narrow) c = i === a0 ? P.ir[1] : P.ir[3];
      else if (back) c = rimL || rimR ? P.ir[2] : j % 3 === 1 ? P.ir[3] : CAPE[0];
      else if (narrow) c = i === a0 ? (P.dead ? P.ir[0] : SH_RIM[1]) : P.tab[2];
      else if (rimL) c = P.dead ? P.ir[0] : SH_RIM[0];
      else if (rimR) c = P.dead ? P.ir[2] : SH_RIM[1];
      else c = i <= 1 ? P.tab[0] : P.tab[2];
      if (P.dead && !narrow && j === 0 && i >= a1 - 1) continue; // 欠けた角
      if (P.dead && !narrow && j === 1 && i === a1) continue;
      b.p(ox + i, oy + j, c);
    }
  });
  if (P.dead) {
    // 褪せた印と、斜めの裂け目
    if (!back && !narrow) { b.vl(ox + 2, oy + 1, oy + 4, GOLD[3]); b.p(ox + 1, oy + 2, GOLD[3]); b.p(ox + 3, oy + 2, GOLD[3]); b.p(ox + 1, oy + 4, SLIT); b.p(ox + 2, oy + 5, SLIT); }
    return;
  }
  if (!back && !narrow) { b.vl(ox + 2, oy + 1, oy + 4, GOLD[1]); b.p(ox + 2, oy + 2, GOLD[0]); b.p(ox + 1, oy + 2, GOLD[1]); b.p(ox + 3, oy + 2, GOLD[2]); }
}

/** 松明の柄。炎の根元の位置を返す（炎は縁取りの後に描く）。 */
function drawTorch(b: Buf, hx: number, hy: number): [number, number] {
  b.vl(hx, hy - 3, hy + 1, WOOD[1]);
  b.vl(hx + 1, hy - 3, hy + 1, WOOD[2]);
  b.hl(hx, hx + 1, hy - 4, WOOD[3]);
  return [hx, hy - 5];
}

function drawFlame(b: Buf, x: number, y: number, phase: number): void {
  const p = ((phase % 4) + 4) % 4;
  const hgt = [4, 5, 4, 6][p], sw = [0, 1, 0, -1][p];
  b.ell(x + 1, y - 1, 3, 3, () => hex('#f7c65a', 40));
  for (let j = 0; j < hgt; j++) {
    const t = j / hgt, off = Math.round(sw * t), wd = j < hgt - 2 ? 1 : 0;
    for (let i = -wd; i <= wd + 1; i++) {
      if (wd === 0 && i > 0) continue;
      const c = t < 0.3 ? (i === 0 || i === 1 ? FL[0] : FL[1]) : t < 0.7 ? FL[1] : FL[2];
      b.p(x + i + off, y - j, c);
    }
  }
  b.p(x + sw, y - hgt, FL[3]);
}

function drawArc(b: Buf, v: V): void {
  if (v === 1) { for (let i = 0; i <= 10; i++) { const t = (i / 10) * Math.PI * 0.9 + Math.PI * 0.55; b.p(Math.round(-3 + Math.cos(t) * 9), Math.round(-15 + Math.sin(t) * 7), ARC); } }
  else { for (let i = 0; i <= 12; i++) { const t = (i / 12) * Math.PI * 0.85 + Math.PI * 0.08; b.p(Math.round(-1 + Math.cos(t) * 9), Math.round(-10 + Math.sin(t) * 4), ARC); } }
}

function drawLegs(b: Buf, P: Pal, v: V, r: Rig): void {
  const I = P.ir, hip = HIP + r.bob;
  if (v !== 1) {
    // 長く細い脚。片足に重心を乗せ、もう片足は少し外へ（正面・背面）。
    ([[-2, 0, -3], [0, 1, 2]] as const).forEach(([hx, s, fx]) => {
      const yb = -1 - r.lift[v === 0 ? s : 1 - s];
      const n = yb - hip;
      for (let y = hip; y <= yb; y++) {
        const x = hx + Math.round(((fx - hx) * (y - hip)) / n);
        b.p(x, y, I[1]); b.p(x + 1, y, I[2]);
        if (y === hip + 6) b.p(x, y, I[0]); // 膝
        if (y === yb - 3) b.p(x, y, RIVET);
      }
      b.p(fx < 0 ? fx - 1 : fx + 2, yb, I[2]); // つま先を外へ
    });
    return;
  }
  for (const s of [1, 0] as const) {
    const far = s === 0; // 左向きの時、剣の右手側が奥
    const dx = r.stride[s];
    const n = -1 - hip;
    let fx = 0;
    for (let y = hip; y <= -1; y++) {
      const t = (y - hip) / n;
      const knee = dx < 0 ? Math.round(Math.sin(t * Math.PI) * -1.5) : dx > 0 ? Math.round(Math.sin(t * Math.PI)) : 0;
      const x = -1 + Math.round(dx * t) + knee;
      fx = x;
      b.p(x, y, far ? I[2] : I[1]);
      b.p(x + 1, y, far ? I[3] : I[2]);
      if (!far && y === -4) b.p(x, y, RIVET);
    }
    b.hl(fx - 2, fx - 1, -1, far ? I[3] : I[2]); // とがったつま先
  }
}

function drawTorso(b: Buf, P: Pal, v: V, r: Rig): void {
  const I = P.ir, T = P.tab;
  const o = r.bob, ys = SHO + o, wy = WAIST + o, hip = HIP + o;
  // 肩から腰へ絞る逆三角形
  const span = (y: number): [number, number] => {
    const k = y - ys;
    if (v === 1) return k < 2 ? [-3, 1] : k < 5 ? [-2, 1] : [-1, 1];
    return k < 2 ? [-4, 3] : k < 4 ? [-3, 2] : [-2, 1];
  };
  for (let y = ys; y <= wy; y++) {
    const [a0, a1] = span(y);
    for (let x = a0; x <= a1; x++) {
      let c = x === a0 ? I[0] : x === a1 ? I[2] : I[1];
      if (P.mail && x !== a0 && (x + y) % 2 === 0) c = I[2];
      b.p(x, y, c);
    }
  }
  // 腰：細い帯と短い草摺り
  b.hl(v === 1 ? -1 : -2, 1, wy + 1, I[3]);
  const k0 = v === 1 ? -1 : -3, k1 = v === 1 ? 1 : 2;
  for (let y = wy + 2; y <= hip + 1; y++) for (let x = k0; x <= k1; x++) b.p(x, y, x === k0 ? I[1] : I[2]);
  // 陣羽織：胸から脚の間へ垂れる細く長い布。裾は尖る。
  if (v !== 1) {
    // 2 ドット幅の細い垂れ布。帯の下で少し広がり、裾は尖る。
    const bot = hip + 6;
    for (let y = ys + 3; y <= bot; y++) {
      if (y === bot) { b.p(-1, y, T[2]); continue; }
      const w = y > wy && y < bot - 1 ? 2 : 1;
      for (let x = -w; x <= w - 1; x++) b.p(x, y, x < -1 ? T[0] : x < 0 ? T[1] : T[2]);
    }
  } else {
    for (let y = ys + 3; y <= hip + 5; y++) { const x = -2 - (y > hip ? Math.floor((y - hip) / 3) : 0); b.p(x, y, T[1]); b.p(x + 1, y, T[2]); }
  }
}

function drawCape(b: Buf, P: Pal, v: V, r: Rig, f: number): void {
  if (P.hollow) return; // 空の鎧にマントはない
  const o = r.bob, ys = SHO + o, CAPE = P.cape;
  // 裾は斜めに切れ、片側へなびく。屍騎士のマントは深く裂ける。
  const ragged = (x: number, y: number, bot: number) => (y > bot - 2 && (x * 7 + y + f) % 3 === 0) || (!!P.torn && y > bot - 6 && (x * 5 + y * 3) % 7 === 0);
  if (v === 3) {
    for (let x = -6; x <= 9; x++) {
      const bot = -5 - Math.max(0, Math.floor((x + 1) / 2)); // 右ほど短く
      for (let y = ys; y <= bot; y++) {
        const k = y - ys, l = -4 - Math.floor(k / 7), rr = 3 + Math.floor(k / 4);
        if (x < l || x > rr || ragged(x, y, bot)) continue;
        b.p(x, y, x === l ? CAPE[0] : (x + 20) % 3 === 0 ? CAPE[3] : (x + 20) % 3 === 1 ? CAPE[0] : CAPE[1]); // ひだ
      }
    }
  } else if (v === 1) {
    const sway = r.stride[0] !== 0 ? 1 : 0;
    for (let y = ys; y <= -4; y++) {
      const k = y - ys, e = Math.floor(k / 3) + (k > 10 ? sway : 0);
      for (let x = 1; x <= 2 + e; x++) {
        const bot = -5 - Math.floor((x - 1) / 2); // 後ろほど短い斜めの裾
        if (y > bot || ragged(x, y, bot)) continue;
        b.p(x, y, x === 2 + e ? CAPE[2] : x === 1 ? CAPE[0] : CAPE[1]);
      }
    }
  } else {
    // 正面：盾の側の肩から後ろへ流れる裾がのぞく
    for (let y = ys; y <= -5; y++) {
      const k = y - ys;
      b.p(-5 - Math.floor(k / 9), y, CAPE[1]);
      const rr = 4 + Math.floor(k / 4);
      const bot = -5 - Math.floor(Math.max(0, rr - 5) / 2);
      for (let x = 4; x <= rr; x++) if (y <= bot && !ragged(x, y, bot)) b.p(x, y, x === rr ? CAPE[2] : CAPE[1]);
    }
  }
}

function drawPlume(b: Buf, P: Pal, v: V, r: Rig, f: number): void {
  if (P.hollow) return;
  const PLUME = P.plume;
  // 兜の頂から流れる暗い赤の飾り布（頭の差し色）。
  const t = HELM_T + r.bob, w = f % 2;
  if (P.dead) {
    // 折れた羽根飾り：根元と、一房だけ垂れた残り
    if (v === 1) { b.hl(-1, 0, t - 1, PLUME[1]); b.p(1, t, PLUME[2]); b.p(1, t + 1, PLUME[3]); }
    else { b.hl(-1, 0, t - 1, PLUME[1]); b.p(1, t, PLUME[2]); b.p(2, t + 1, PLUME[3]); }
    return;
  }
  if (v === 1) {
    const pts: [number, number][] = [[-1, t - 1], [0, t - 1], [1, t], [2, t + 1], [3, t + 1 + w], [4, t + 2 + w]];
    pts.forEach(([x, y], i) => { b.p(x, y, i < 2 ? PLUME[0] : i < 4 ? PLUME[1] : PLUME[2]); if (i > 1 && i < 4) b.p(x, y + 1, PLUME[2]); });
  } else if (v === 0) {
    b.hl(-1, 0, t - 1, PLUME[0]);
    const pts: [number, number][] = [[1, t], [2, t + 1], [3, t + 2], [3, t + 3 + w]];
    pts.forEach(([x, y], i) => b.p(x, y, i < 2 ? PLUME[1] : PLUME[2]));
  } else {
    b.hl(-1, 0, t - 1, PLUME[1]);
    for (let y = t; y <= t + 5; y++) { const x = -1 + Math.floor((y - t) / 3) + (y > t + 3 ? w : 0); b.p(x, y, PLUME[1]); b.p(x + 1, y, PLUME[2]); }
  }
}

function drawHelm(b: Buf, P: Pal, v: V, r: Rig): void {
  // 細く縦長の兜（4×5）。上は丸く、正面に一本の目の切れ込み。
  const I = P.ir, t = HELM_T + r.bob, bt = HELM_B + r.bob;
  const [x0, x1] = v === 1 ? [-3, 0] : [-2, 1];
  for (let y = t; y <= bt; y++) for (let x = x0; x <= x1; x++) {
    if (y === t && (x === x0 || x === x1)) continue;
    b.p(x, y, x === x0 || y === t ? I[0] : x === x1 ? I[2] : I[1]);
  }
  b.hl(v === 1 ? -2 : -1, v === 1 ? -1 : 0, bt + 1, I[2]); // 喉当て
  const sy = t + 2;
  if (v === 0) { b.hl(x0, x1, sy, SLIT); b.p(-1, sy + 2, SLIT); if (P.eye) { b.p(-2, sy, P.eye); b.p(1, sy, P.eye); } }
  else if (v === 1) { b.hl(x0, x0 + 1, sy, SLIT); b.p(x0, sy + 2, SLIT); if (P.eye) b.p(x0, sy, P.eye); }
  else b.vl(-1, t + 1, bt, I[2]);
}

function drawArm(b: Buf, P: Pal, sx: number, sy: number, hx: number, hy: number, far: boolean): void {
  b.limb(sx, sy, hx, hy, far ? P.ir[2] : P.ir[0], far ? P.ir[3] : P.ir[2]);
  b.rect(hx, hy, 2, 2, far ? P.ir[3] : P.ir[1]);
}

/** 立ち姿（立つ・歩く・斬る・受ける・怯む）。炎の位置を返す。 */
function drawStanding(b: Buf, P: Pal, dir: Dir, off: Off, pose: KnightPose, f: number): [number, number] | null {
  const v: V = dir === 2 ? 1 : (dir as V);
  const r = rigOf(v, off, pose, f);
  const ys = SHO + r.bob;
  let flame: [number, number] | null = null;
  const sword = () => drawSword(b, P, r.hR[0] + 1, r.hR[1] + 1, r.sword, P.bladeLen + r.swordLen);
  const offhand = () => {
    if (P.hollow) return; // 空の鎧は盾を持たない
    if (off === 'shield') drawShield(b, P, v, r.shield, r.hL[0], r.hL[1]);
    else flame = drawTorch(b, r.hL[0], r.hL[1]);
  };
  const raised = pose === 'attack' && f === 0;
  if (v === 0) {
    drawCape(b, P, v, r, f);
    drawLegs(b, P, v, r);
    drawTorso(b, P, v, r);
    drawPlume(b, P, v, r, f);
    drawHelm(b, P, v, r);
    drawArm(b, P, 3, ys + 1, r.hL[0] + (r.shield === 'block' ? 2 : 0), r.hL[1], false);
    if (raised) { sword(); drawArm(b, P, -5, ys + 1, r.hR[0], r.hR[1], false); }
    else { drawArm(b, P, -5, ys + 1, r.hR[0], r.hR[1], false); sword(); }
    offhand();
  } else if (v === 3) {
    const swordBehind = pose === 'attack' ? f < 2 : pose === 'block' && off === 'torch';
    offhand();
    if (swordBehind) sword();
    drawLegs(b, P, v, r);
    drawTorso(b, P, v, r);
    drawArm(b, P, -5, ys + 1, r.hL[0], r.hL[1], false);
    drawArm(b, P, 3, ys + 1, r.hR[0], r.hR[1], false);
    drawCape(b, P, v, r, f);
    drawHelm(b, P, v, r);
    drawPlume(b, P, v, r, f);
    if (!swordBehind) sword();
  } else {
    // 左向き：右手（剣）が奥、左手（盾・松明）が手前。右向きは描いてから裏返すので逆になる。
    const swordNear = dir === 2;
    const arm = (h: [number, number], far: boolean) => drawArm(b, P, -1, ys + 1, h[0], h[1], far);
    if (swordNear) { offhand(); arm(r.hL, true); } else { sword(); arm(r.hR, true); }
    drawPlume(b, P, v, r, f);
    drawCape(b, P, v, r, f);
    drawLegs(b, P, v, r);
    drawTorso(b, P, v, r);
    drawHelm(b, P, v, r);
    if (swordNear) { arm(r.hR, false); sword(); } else { arm(r.hL, false); offhand(); }
  }
  if (r.arc) drawArc(b, v);
  return flame;
}

/** 回避：マントにくるまって低く転がる。 */
function drawDodge(b: Buf, P: Pal, dir: Dir, off: Off): [number, number] | null {
  const v: V = dir === 2 ? 1 : (dir as V);
  const I = P.ir;
  b.ell(0, -6, 6, 5, (x, y) => (x < -2 && y < -8 ? CAPE[0] : x > 2 || y > -3 ? CAPE[2] : CAPE[1]));
  // 丸めた背の鎧と、向く側に寄せた兜
  b.ell(-1, -8, 3.5, 2.5, (_x, y) => (y < -9 ? I[0] : I[1]));
  if (v === 1) { b.rect(-5, -10, 4, 4, I[1]); b.hl(-5, -4, -9, SLIT); b.p(-2, -11, PLUME[0]); b.p(-1, -11, PLUME[1]); b.p(0, -10, PLUME[2]); }
  else if (v === 0) { b.rect(-2, -6, 4, 4, I[1]); b.hl(-2, 1, -5, SLIT); b.hl(-1, 0, -7, PLUME[0]); }
  else { b.hl(-1, 0, -11, PLUME[1]); b.p(0, -10, PLUME[2]); }
  drawSword(b, P, v === 1 ? 3 : -3, -3, v === 1 ? 20 : 160, P.bladeLen - 5);
  if (off === 'torch') return drawTorch(b, v === 1 ? -6 : 4, -4);
  drawShield(b, P, v === 3 ? 3 : 1, 'carry', v === 1 ? -6 : 3, -2);
  return null;
}

// ---------------------------------------------------------------------------------------------
// 公開
// ---------------------------------------------------------------------------------------------

const cache = new Map<string, Sprite>();

export function knightSprite(offhand: Off, dir: Dir, pose: KnightPose, frame: number, gear: KnightGearLook = { sword: 1, armor: 0, shield: 0 }): Sprite {
  const n = FRAME_COUNTS[pose] ?? 1;
  const f = ((Math.trunc(frame) % n) + n) % n;
  // 松明の炎は、止まった姿勢でも生の frame でゆらぐ。
  const phase = offhand === 'torch' ? ((Math.trunc(frame) % 4) + 4) % 4 : 0;
  const key = `${offhand}|${dir}|${pose}|${f}|${phase}|${gear.sword}${gear.armor}${gear.shield}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const P = palOf(gear);
  const b = new Buf();
  let flame: [number, number] | null = null;
  if (pose === 'down') {
    drawStanding(b, P, 0, 'shield', 'idle', 0);
    b.lay(dir === 2 || dir === 3);
    b.outline();
  } else {
    flame = pose === 'dodge' ? drawDodge(b, P, dir, offhand) : drawStanding(b, P, dir, offhand, pose, f);
    if (dir === 2) { b.flip(); if (flame) flame = [-flame[0] - 2, flame[1]]; }
    b.outline();
    if (flame) drawFlame(b, flame[0], flame[1], phase);
  }
  if (pose === 'hurt') b.tint(hex('#c84a38'), 0.16);
  const s = b.sprite();
  cache.set(key, s);
  return s;
}

/** 騎士の亡骸（行方知れずの騎士）。錆びて色の抜けた鎧で横たわる。 */
export function knightCorpseSprite(): Sprite {
  const hit = cache.get('corpse');
  if (hit) return hit;
  const b = new Buf();
  drawStanding(b, CORPSE_PAL, 0, 'shield', 'idle', 0);
  b.lay(false);
  b.outline();
  b.tint(hex('#6c6a64'), 0.22);
  const s = b.sprite();
  cache.set('corpse', s);
  return s;
}

/** 鎧の明るい面に錆の斑を置く（色を合わせて、鎧の画素だけ）。 */
function rustSpots(b: Buf, P: Pal): void {
  const d = b.d;
  const same = (i: number, c: Col) => d[i] === c[0] && d[i + 1] === c[1] && d[i + 2] === c[2];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (!d[i + 3]) continue;
    const lit = same(i, P.ir[0]), mid = same(i, P.ir[1]);
    if (!lit && !mid) continue;
    const h = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100;
    if (h < (lit ? 16 : 5)) { const c = RUST[lit ? 0 : 1]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }
  }
}

/** 屍騎士。姿勢はアンデッドの呼び方（構え＝受ける・崩れ＝怯む）。 */
export function deadKnightSprite(dir: Dir, pose: UndeadPose, frame: number): Sprite {
  const kp: KnightPose = pose === 'guard' ? 'block' : pose === 'stagger' ? 'hurt' : pose;
  const n = FRAME_COUNTS[kp] ?? 1;
  const f = ((Math.trunc(frame) % n) + n) % n;
  const key = `dead|${dir}|${kp}|${f}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new Buf();
  if (kp === 'down') {
    drawStanding(b, DEAD_PAL, 0, 'shield', 'idle', 0);
    b.lay(dir === 2 || dir === 3);
  } else {
    drawStanding(b, DEAD_PAL, dir, 'shield', kp, f);
    if (dir === 2) b.flip();
  }
  rustSpots(b, DEAD_PAL);
  b.outline();
  const s = b.sprite();
  cache.set(key, s);
  return s;
}

/** 鎧の継ぎ目からこぼれる灰（空の鎧）：暗い鉄の画素の下の縁に、淡い灰を少し置く。 */
function ashSpots(b: Buf, P: Pal): void {
  const d = b.d;
  const dark = (i: number) => d[i + 3] && d[i] === P.ir[2][0] && d[i + 1] === P.ir[2][1] && d[i + 2] === P.ir[2][2];
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, below = ((y + 1) * W + x) * 4;
    if (!dark(i) || d[below + 3]) continue;
    if ((((x * 2654435761) ^ (y * 40503)) >>> 0) % 100 < 45) { d[below] = 168; d[below + 1] = 160; d[below + 2] = 150; d[below + 3] = 255; }
  }
}

/** 空の鎧（設計書 §28）。姿勢はアンデッドの呼び方（崩れ＝膝をつく）。 */
export function hollowArmorSprite(dir: Dir, pose: UndeadPose, frame: number): Sprite {
  const kp: KnightPose = pose === 'guard' ? 'block' : pose === 'stagger' ? 'hurt' : pose;
  const n = FRAME_COUNTS[kp] ?? 1;
  const f = ((Math.trunc(frame) % n) + n) % n;
  const key = `hollow|${dir}|${kp}|${f}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new Buf();
  if (kp === 'down') {
    drawStanding(b, HOLLOW_PAL, 0, 'shield', 'idle', 0);
    b.lay(dir === 2 || dir === 3);
  } else {
    drawStanding(b, HOLLOW_PAL, dir, 'shield', kp, f);
    if (dir === 2) b.flip();
    // 膝をつく：構えが尽きると、鎧が膝から崩れて沈む（脚の下半分が地に隠れる）。
    if (pose === 'stagger') sink(b, 6);
  }
  rustSpots(b, HOLLOW_PAL);
  ashSpots(b, HOLLOW_PAL);
  b.outline();
  const s = b.sprite();
  cache.set(key, s);
  return s;
}

/** 絵を n 画素だけ下へずらし、地面（AY）より下に出た所を消す（膝をついて沈んだ姿）。 */
function sink(b: Buf, n: number): void {
  const d = b.d;
  for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, src = y - n >= 0 ? ((y - n) * W + x) * 4 : -1;
    for (let c = 0; c < 4; c++) d[i + c] = src >= 0 && y <= AY ? d[src + c] : 0;
  }
}
