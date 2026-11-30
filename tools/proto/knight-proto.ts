/*
 * knight-proto.ts — 人物の描き方を見直すための見本（ゲームには使っていない）。
 *
 * 今の騎士（約23ドット・2〜3頭身・部品ごとに縁取り）と比べるため、
 *   - 約34ドット・6頭身ほどの細い体
 *   - 縁取りは人物全体の外側だけ（内側の境目は色の違いで分ける）
 *   - 体は黒に近い暗い鉄、明るいのは刃・盾の縁・少しの金だけ
 * で描く。照り返し（左上の縁を明るくする）は rim で付けたり外したりして比べる。
 *
 * 座標は pixels.ts と同じ：足の下の行が y=0、中央は -1 と 0 の列の間、上が負。
 */

type Col = readonly [number, number, number, number];
const hex = (s: string, a = 255): Col => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), a];

class Buf {
  readonly d: Uint8ClampedArray;
  constructor(readonly w: number, readonly h: number, readonly ox: number, readonly oy: number) {
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  idx(x: number, y: number): number {
    const X = Math.round(x) + this.ox, Y = Math.round(y) + this.oy;
    return X < 0 || Y < 0 || X >= this.w || Y >= this.h ? -1 : (Y * this.w + X) * 4;
  }
  p(x: number, y: number, c: Col): void {
    const i = this.idx(x, y);
    if (i < 0 || c[3] === 0) return;
    const d = this.d;
    if (c[3] >= 255 || d[i + 3] === 0) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.max(c[3], d[i + 3]); return; }
    const a = c[3] / 255;
    for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - a) + c[k] * a;
  }
  a(x: number, y: number): number {
    const i = this.idx(x, y);
    return i < 0 ? 0 : this.d[i + 3];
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
  line(x0: number, y0: number, x1: number, y1: number, c: Col): void { for (const [x, y] of this.pts(x0, y0, x1, y1)) this.p(x, y, c); }
  /** 2ドット幅の手足。左（光の側）の列を明るく。 */
  limb(x0: number, y0: number, x1: number, y1: number, hi: Col, mid: Col): void {
    for (const [x, y] of this.pts(x0, y0, x1, y1)) { this.p(x, y, hi); this.p(x + 1, y, mid); }
  }
  /** 人物全体の外側だけに縁取り。rim のときは左上側の縁を照り返しの色にする。 */
  outline(c: Col, rim: Col | null): void {
    const w = this.w, h = this.h, m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = this.d[i * 4 + 3] >= 128 ? 1 : 0;
    const set = (i: number, col: Col) => { const o = i * 4; this.d[o] = col[0]; this.d[o + 1] = col[1]; this.d[o + 2] = col[2]; this.d[o + 3] = col[3]; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (m[i]) continue;
      const L = x > 0 && m[i - 1], R = x < w - 1 && m[i + 1], U = y > 0 && m[i - w], D = y < h - 1 && m[i + w];
      if (!(L || R || U || D)) continue;
      // 体が右か下にある縁＝人物の左上の縁。
      set(i, rim && (R || D) && !L && !U ? rim : c);
    }
  }
  flip(): void {
    const d = this.d, w = this.w;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w >> 1; x++) {
      const i = (y * w + x) * 4, j = (y * w + (w - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) { const t = d[i + k]; d[i + k] = d[j + k]; d[j + k] = t; }
    }
  }
  canvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    img.data.set(this.d);
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}

// 色：体は黒に近い鉄。明るいのは刃・盾の縁・金だけ。
const OUT = hex('#0b0a0c');
const IR = [hex('#5d626e'), hex('#363944'), hex('#25272e'), hex('#17181d')] as const; // hi, mid, shade, deep
const TAB = [hex('#5e2a24'), hex('#43201d'), hex('#2e1716'), hex('#1e1010')] as const;
const CAPE = [hex('#2c2a31'), hex('#1f1d23'), hex('#151418'), hex('#0f0e11')] as const;
const SLIT = hex('#060507');
const BLADE = [hex('#f6f3e8'), hex('#bdbab0'), hex('#7d7a72')] as const;
const GOLD = [hex('#c9a85e'), hex('#8f7440'), hex('#5c4a2a')] as const;
const SH_RIM = [hex('#cfcabd'), hex('#8a867c')] as const;
const RIVET = hex('#8d93a0');
const PL = [hex('#a4463b'), hex('#74302a'), hex('#4c1e1b')] as const;
const ARC = hex('#efe9d8', 150);

export type Dir = 0 | 1 | 2 | 3;
export type Pose = 'idle' | 'walk' | 'attack' | 'block';
type V = 0 | 1 | 3;

interface Rig {
  bob: number;
  lift: [number, number]; // 正面・背面：足を上げる（R, L）
  stride: [number, number]; // 横：足先の前後（R, L）。負が前（左）。
  hR: [number, number]; hL: [number, number]; // 手の位置
  sword: number; // 剣の向き（度、0=右、90=下）
  swordLen: number;
  shield: 'carry' | 'block';
  arc: boolean;
}

// 背丈 34：兜 -34..-29・喉 -28・胴 -27..-18（肩から腰へ絞る）・腰 -17..-15・脚 -15..-1。
const HIP = -15, WAIST = -18, SHO = -27, HELM_B = -29, HELM_T = -34;

function rigOf(v: V, pose: Pose, f: number): Rig {
  const r: Rig = { bob: 0, lift: [0, 0], stride: [0, 0], hR: [0, 0], hL: [0, 0], sword: 0, swordLen: 16, shield: 'carry', arc: false };
  if (v === 0) { r.hR = [-6, -17]; r.hL = [4, -18]; r.sword = 116; }
  else if (v === 3) { r.hR = [4, -17]; r.hL = [-6, -18]; r.sword = 64; }
  else { r.hR = [0, -17]; r.hL = [-2, -18]; r.sword = 122; }
  if (pose === 'idle') r.bob = f % 2;
  if (pose === 'walk') {
    const k = f % 4;
    if (v === 1) {
      const s = [-4, 0, 4, 0][k];
      r.stride = [s, -s];
      r.bob = k % 2 === 0 ? 0 : -1;
      r.hR = [r.hR[0] + s / 2, r.hR[1]];
      r.hL = [r.hL[0] - s / 2, r.hL[1]];
    } else {
      r.lift = [k === 1 ? 1 : 0, k === 3 ? 1 : 0];
      r.bob = k % 2 === 1 ? -1 : 0;
      r.hR = [r.hR[0], r.hR[1] - (k === 3 ? 1 : 0)];
      r.hL = [r.hL[0], r.hL[1] - (k === 1 ? 1 : 0)];
    }
  }
  if (pose === 'attack') {
    if (v === 1) {
      if (f === 0) { r.hR = [3, -31]; r.sword = -35; r.stride = [1, -1]; }
      if (f === 1) { r.hR = [-8, -22]; r.sword = 174; r.arc = true; r.stride = [-4, 3]; r.bob = 1; }
      if (f === 2) { r.hR = [-6, -17]; r.sword = 142; r.stride = [-3, 2]; }
    } else if (v === 0) {
      if (f === 0) { r.hR = [-7, -32]; r.sword = -112; }
      if (f === 1) { r.hR = [-1, -20]; r.sword = 75; r.swordLen = 12; r.arc = true; r.bob = 1; }
      if (f === 2) { r.hR = [3, -17]; r.sword = 35; }
    } else {
      if (f === 0) { r.hR = [6, -32]; r.sword = -65; }
      if (f === 1) { r.hR = [0, -26]; r.sword = -92; r.swordLen = 10; r.arc = true; r.bob = 1; }
      if (f === 2) { r.hR = [-4, -19]; r.sword = 160; }
    }
  }
  if (pose === 'block') {
    r.shield = 'block'; r.bob = 1;
    if (v === 0) r.hL = [-1, -22];
    else if (v === 1) { r.hL = [-6, -22]; r.stride = [-2, 2]; }
    else r.hL = [-1, -22];
  }
  return r;
}

function drawSword(b: Buf, hx: number, hy: number, ang: number, len: number): void {
  const rad = (ang * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad);
  let px = -dy, py = dx;
  if (py < 0) { px = -px; py = -py; }
  const at = (s: number, o = 0): [number, number] => [Math.round(hx + dx * s + px * o), Math.round(hy + dy * s + py * o)];
  // 柄頭・握り・鍔
  { const [x, y] = at(-2); b.p(x, y, GOLD[1]); }
  { const [x, y] = at(-1); b.p(x, y, IR[2]); }
  for (let o = -2; o <= 2; o++) { const [x, y] = at(1, o); b.p(x, y, o === 0 ? GOLD[0] : GOLD[2]); }
  // 刃：細く長く明るい
  for (let s = 2; s <= len; s++) { const [x, y] = at(s); b.p(x, y, s < len * 0.6 ? BLADE[0] : BLADE[1]); }
  { const [x, y] = at(len + 1); b.p(x, y, BLADE[2]); }
}

function drawShield(b: Buf, v: V, mode: 'carry' | 'block', hx: number, hy: number): void {
  // 凧形の盾。正面を向けた時は暗い面に明るい縁と小さな金の印。
  const rows: [number, number][] = [[0, 6], [0, 6], [0, 6], [0, 6], [0, 6], [0, 6], [1, 5], [2, 4], [3, 3]];
  let ox = hx, oy = hy - 4, narrow = false, back = false;
  if (v === 0) { ox = mode === 'block' ? hx - 3 : hx + 1; oy = mode === 'block' ? hy - 3 : hy - 6; }
  if (v === 3) { back = true; narrow = mode !== 'block'; ox = mode === 'block' ? hx - 3 : hx - 1; oy = hy - 6; }
  if (v === 1) { narrow = true; ox = mode === 'block' ? hx - 1 : hx - 2; oy = hy - 5; }
  rows.forEach(([a0, a1], j) => {
    if (narrow) { a0 = Math.min(a0, 1); a1 = Math.min(a1, 2); if (j >= 7) { a0 = 1; a1 = 1; } }
    for (let i = a0; i <= a1; i++) {
      const rimL = i === a0 || j === 0, rimR = i === a1 || j === rows.length - 1;
      let c: Col;
      if (back && narrow) c = i === a0 ? IR[1] : IR[3];
      else if (back) c = rimL || rimR ? IR[2] : j % 3 === 1 ? IR[3] : CAPE[0];
      else if (narrow) c = i === a0 ? SH_RIM[0] : i === a1 ? SH_RIM[1] : TAB[1];
      else if (rimL) c = SH_RIM[0];
      else if (rimR) c = SH_RIM[1];
      else c = i <= 2 ? TAB[0] : TAB[2];
      b.p(ox + i, oy + j, c);
    }
  });
  if (!back && !narrow) { b.vl(ox + 3, oy + 2, oy + 5, GOLD[1]); b.hl(ox + 2, ox + 4, oy + 3, GOLD[0]); }
}

function drawArc(b: Buf, v: V): void {
  if (v === 1) { for (let i = 0; i <= 10; i++) { const t = (i / 10) * Math.PI * 0.9 + Math.PI * 0.55; b.p(Math.round(-4 + Math.cos(t) * 11), Math.round(-18 + Math.sin(t) * 9), ARC); } }
  else { for (let i = 0; i <= 12; i++) { const t = (i / 12) * Math.PI * 0.85 + Math.PI * 0.08; b.p(Math.round(-1 + Math.cos(t) * 11), Math.round(-12 + Math.sin(t) * 5), ARC); } }
}

function drawLegs(b: Buf, v: V, r: Rig): void {
  const hip = HIP + r.bob;
  if (v !== 1) {
    // 長く細い脚。片足に重心を乗せ、もう片足は少し外へ（正面・背面）。
    ([[-2, 0, -3], [0, 1, 2]] as const).forEach(([hx, s, fx]) => {
      const yb = -1 - r.lift[v === 0 ? s : 1 - s];
      const n = yb - hip;
      for (let y = hip; y <= yb; y++) {
        const x = hx + Math.round(((fx - hx) * (y - hip)) / n);
        b.p(x, y, IR[1]); b.p(x + 1, y, IR[2]);
        if (y === hip + 7) b.p(x, y, IR[0]); // 膝
        if (y === yb - 3) b.p(x, y, RIVET);
      }
      const ex = fx < 0 ? fx - 1 : fx + 2; // つま先を外へ
      b.p(ex, yb, IR[2]);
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
      const knee = dx < 0 ? Math.round(Math.sin(t * Math.PI) * -1.5) : dx > 0 ? Math.round(Math.sin(t * Math.PI) * 1) : 0;
      const x = -1 + Math.round(dx * t) + knee;
      fx = x;
      b.p(x, y, far ? IR[2] : IR[1]);
      b.p(x + 1, y, far ? IR[3] : IR[2]);
      if (!far && y === -4) b.p(x, y, RIVET);
    }
    b.hl(fx - 2, fx - 1, -1, far ? IR[3] : IR[2]); // とがったつま先
  }
}

function drawTorso(b: Buf, v: V, r: Rig): void {
  const o = r.bob, ys = SHO + o, wy = WAIST + o, hip = HIP + o;
  // 肩から腰へ絞る逆三角形
  const span = (y: number): [number, number] => {
    const k = y - ys;
    if (v === 1) return k < 2 ? [-3, 1] : k < 6 ? [-2, 1] : [-1, 1];
    return k < 2 ? [-4, 3] : k < 5 ? [-3, 2] : [-2, 1];
  };
  for (let y = ys; y <= wy; y++) {
    const [a0, a1] = span(y);
    for (let x = a0; x <= a1; x++) b.p(x, y, x === a0 ? IR[0] : x === a1 ? IR[2] : IR[1]);
  }
  // 腰：細い帯と短い草摺り
  b.hl(v === 1 ? -1 : -2, 1, wy + 1, IR[3]);
  for (let y = wy + 2; y <= hip + 1; y++) for (let x = v === 1 ? -1 : -3; x <= (v === 1 ? 1 : 2); x++) b.p(x, y, x === (v === 1 ? -1 : -3) ? IR[1] : IR[2]);
  // 陣羽織：胸から脚の間へ垂れる細く長い布。裾は尖る。
  if (v === 0 || v === 3) {
    const bot = hip + 7;
    for (let y = ys + 3; y <= bot; y++) {
      const w = y > bot - 2 ? (y === bot ? 0 : 1) : 2;
      for (let x = -w + (w ? 0 : -1); x <= w - 1; x++) b.p(x, y, x < 0 ? TAB[1] : TAB[2]);
      if (w === 0) b.p(-1, y, TAB[2]);
    }
  } else {
    for (let y = ys + 3; y <= hip + 6; y++) { const x = -2 - (y > hip ? Math.floor((y - hip) / 3) : 0); b.p(x, y, TAB[1]); b.p(x + 1, y, TAB[2]); }
  }
}

function drawCape(b: Buf, v: V, r: Rig, f: number): void {
  const o = r.bob, ys = SHO + o;
  // 裾は斜めに切れ、片側へなびく。
  const ragged = (x: number, y: number, bot: number) => y > bot - 2 && (x * 7 + y + f) % 3 === 0;
  if (v === 3) {
    for (let x = -6; x <= 9; x++) {
      const bot = -6 - Math.max(0, Math.floor((x + 1) / 2)); // 右ほど短く
      for (let y = ys; y <= bot; y++) {
        const k = y - ys, l = -4 - Math.floor(k / 8), rr = 3 + Math.floor(k / 3);
        if (x < l || x > rr || ragged(x, y, bot)) continue;
        b.p(x, y, x === l ? CAPE[0] : (x + 20) % 4 === 0 ? CAPE[2] : CAPE[1]);
      }
    }
  } else if (v === 1) {
    const sway = r.stride[0] !== 0 ? 1 : 0;
    for (let y = ys; y <= -5; y++) {
      const k = y - ys, e = Math.floor(k / 3) + (k > 12 ? sway : 0);
      const bot = -5;
      for (let x = 1; x <= 2 + e; x++) {
        if (y > bot - 1 - Math.floor((x - 1) / 2)) continue; // 後ろほど短い斜めの裾
        if (ragged(x, y, bot - Math.floor((x - 1) / 2))) continue;
        b.p(x, y, x === 2 + e ? CAPE[2] : x === 1 ? CAPE[0] : CAPE[1]);
      }
    }
  } else {
    // 正面：盾の側の肩から後ろへ流れる裾がのぞく
    for (let y = ys; y <= -5; y++) {
      const k = y - ys;
      b.p(-5 - Math.floor(k / 9), y, CAPE[1]);
      const rr = 4 + Math.floor(k / 3);
      const bot = -5 - Math.floor(Math.max(0, rr - 5) / 2);
      for (let x = 4; x <= rr; x++) if (y <= bot && !ragged(x, y, bot)) b.p(x, y, x === rr ? CAPE[2] : CAPE[1]);
    }
  }
}

function drawPlume(b: Buf, v: V, r: Rig, f: number): void {
  // 兜の頂から流れる暗い赤の飾り布（頭の差し色）。
  const o = r.bob, t = HELM_T + o, w = f % 2;
  if (v === 1) {
    const pts: [number, number][] = [[-1, t - 1], [0, t - 1], [1, t], [2, t], [3, t + 1], [4, t + 1 + w], [5, t + 2 + w], [6, t + 3 + w]];
    pts.forEach(([x, y], i) => { b.p(x, y, i < 3 ? PL[0] : i < 6 ? PL[1] : PL[2]); if (i > 1 && i < 6) b.p(x, y + 1, PL[2]); });
  } else if (v === 0) {
    b.hl(-1, 0, t - 1, PL[0]);
    const pts: [number, number][] = [[1, t], [2, t], [3, t + 1], [4, t + 2], [4, t + 3 + w], [5, t + 4 + w]];
    pts.forEach(([x, y], i) => b.p(x, y, i < 2 ? PL[1] : PL[2]));
  } else {
    b.hl(-1, 0, t - 1, PL[1]);
    for (let y = t; y <= t + 6; y++) { const x = -1 + Math.floor((y - t) / 3) + (y > t + 3 ? w : 0); b.p(x, y, PL[1]); b.p(x + 1, y, PL[2]); }
  }
}

function drawHelm(b: Buf, v: V, r: Rig): void {
  // 細く縦長の兜（4ドット幅）。上は丸く、正面に一本の目の切れ込み。
  const o = r.bob;
  const t = HELM_T + o, bt = HELM_B + o;
  const [x0, x1] = v === 1 ? [-3, 0] : [-2, 1];
  for (let y = t; y <= bt; y++) for (let x = x0; x <= x1; x++) {
    if (y === t && (x === x0 || x === x1)) continue;
    b.p(x, y, x === x0 || y === t ? IR[0] : x === x1 ? IR[2] : IR[1]);
  }
  b.hl(v === 1 ? -2 : -1, v === 1 ? -1 : 0, bt + 1, IR[2]); // 喉当て
  const sy = t + 2;
  if (v === 0) { b.hl(x0, x1, sy, SLIT); b.p(-1, sy + 2, SLIT); }
  else if (v === 1) { b.hl(x0, x0 + 1, sy, SLIT); b.p(x0, sy + 2, SLIT); }
  else { b.vl(-1, t + 1, bt, IR[2]); }
}

function drawArm(b: Buf, sx: number, sy: number, hx: number, hy: number, far: boolean): void {
  b.limb(sx, sy, hx, hy, far ? IR[2] : IR[0], far ? IR[3] : IR[2]);
  b.rect(hx, hy, 2, 2, far ? IR[3] : IR[1]);
}

export function drawKnight(dir: Dir, pose: Pose, frame: number, rim: boolean): HTMLCanvasElement {
  const b = new Buf(56, 60, 28, 52);
  const v: V = dir === 2 ? 1 : (dir as V);
  const f = pose === 'walk' ? frame % 4 : pose === 'attack' ? frame % 3 : pose === 'idle' ? frame % 2 : 0;
  const r = rigOf(v, pose, f);
  const ys = SHO + r.bob;
  const sword = () => drawSword(b, r.hR[0] + 1, r.hR[1] + 1, r.sword, r.swordLen);
  const shield = () => drawShield(b, v, r.shield, r.hL[0], r.hL[1]);
  if (v === 0) {
    drawCape(b, v, r, f);
    drawLegs(b, v, r);
    drawTorso(b, v, r);
    drawPlume(b, v, r, f);
    drawHelm(b, v, r);
    if (r.shield === 'block') { drawArm(b, 3, ys + 1, r.hL[0] + 2, r.hL[1], false); }
    else drawArm(b, 3, ys + 1, r.hL[0], r.hL[1], false);
    if (pose === 'attack' && f === 0) { sword(); drawArm(b, -5, ys + 1, r.hR[0], r.hR[1], false); }
    else { drawArm(b, -5, ys + 1, r.hR[0], r.hR[1], false); sword(); }
    shield();
  } else if (v === 3) {
    shield();
    if (pose === 'attack' && f < 2) sword();
    drawLegs(b, v, r);
    drawTorso(b, v, r);
    drawArm(b, -5, ys + 1, r.hL[0], r.hL[1], false);
    drawArm(b, 3, ys + 1, r.hR[0], r.hR[1], false);
    drawCape(b, v, r, f);
    drawHelm(b, v, r);
    drawPlume(b, v, r, f);
    if (!(pose === 'attack' && f < 2)) sword();
  } else {
    // 左向き：右手（剣）が奥、左手（盾）が手前。右向きは描いてから裏返す。
    const swordNear = dir === 2;
    const farArm = () => drawArm(b, -1, ys + 1, swordNear ? r.hL[0] : r.hR[0], swordNear ? r.hL[1] : r.hR[1], true);
    const nearArm = () => drawArm(b, -1, ys + 1, swordNear ? r.hR[0] : r.hL[0], swordNear ? r.hR[1] : r.hL[1], false);
    if (swordNear) { shield(); farArm(); } else { sword(); farArm(); }
    drawPlume(b, v, r, f);
    drawCape(b, v, r, f);
    drawLegs(b, v, r);
    drawTorso(b, v, r);
    drawHelm(b, v, r);
    nearArm();
    if (swordNear) sword(); else shield();
  }
  if (r.arc) drawArc(b, v);
  if (dir === 2) b.flip(); // 幅は偶数なので足の位置は変わらない
  b.outline(OUT, rim ? hex('#9fb2cf', 230) : null);
  return b.canvas();
}

export const ANCHOR = { ax: 28, ay: 52 };
