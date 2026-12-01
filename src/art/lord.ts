/**
 * 祭壇の主（背丈42、角の先まで）。騎士と同じく専用の描き方にする。
 * 形：角の生えた小さめの兜が、張り出した肩当ての間に沈む。胸は厚く、腰でくびれ、
 * 腰当てと破れた赤い垂れ布が広がり、太い脚で立つ。背には破れた外套。大剣は切っ先を地に引きずる。
 * 暗い黒鉄の体に、明るいのは燠のような目と、刃の縁だけ。
 */
import { type Buf, type Col, type Ramp, type UndeadPose, hash, lieDown, withA } from './pixels';

// 色はこの中で作る（pixels.ts とは互いに読み込み合うので、読み込み時に向こうの関数を呼ばない）。
function hex(s: string, a = 255): Col {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
const mix = (a: Col, b: Col, t: number): Col => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t), 255];
const PALE = hex('#efe6d0'), DEEP = hex('#1a120e');
const ramp = (s: string, hi = 0.22, lo = 0.34): Ramp => { const c = hex(s); return [mix(c, PALE, hi), c, mix(c, DEEP, lo), mix(c, DEEP, 0.6)]; };

const PL = ramp('#3c3a41', 0.26, 0.34); // 黒鉄の鎧
const PL_D = ramp('#2e2c32', 0.2, 0.32); // 陰の板（脚・遠い側）
const RAG = ramp('#4c1f1b', 0.15, 0.3); // 褪せた赤の布
const CAPE = ramp('#2a1715', 0.12, 0.3); // 外套（ほとんど黒い赤）
const HORN = ramp('#6a5d4a', 0.3, 0.3);
const RUST = hex('#6a3f2a');
const EMBER = hex('#f08a40');
const SLIT = hex('#0e0a08');
const BL: [Col, Col, Col] = [hex('#a8a49a'), hex('#6c6962'), hex('#46443f')];
const GRIP = hex('#2e2219');
const ARC = hex('#d8b0a0');

type V = 0 | 1 | 3;
type P2 = [number, number];
interface LP {
  dy: number; // 上体の上下（負で上）
  lean: number; // 頭と胸の前後（横向き。負で前）
  R: P2; L: P2; // 手（正面基準。背面は左右反転）
  ang: number; // 大剣の向き（度。0＝右、90＝下）
  feet: [number, number]; // 正面：足の上がり／横：足の前後
  arc: boolean;
  bladeFront: boolean; // 体より手前に描く
}

function poseOf(v: V, pose: UndeadPose, f: number): LP {
  const side = v === 1;
  const p: LP = side
    ? { dy: 0, lean: 0, R: [-2, -16], L: [-1, -17], ang: 127, feet: [0, 0], arc: false, bladeFront: true }
    : { dy: 0, lean: 0, R: [-11, -16], L: [10, -16], ang: 114, feet: [0, 0], arc: false, bladeFront: true };
  switch (pose) {
    case 'walk': {
      const s = [-3, 0, 3, 0][f];
      if (side) { p.feet = [s, -s]; p.dy = f % 2 === 0 ? 1 : 0; p.R = [-2 - Math.sign(s), -16 + p.dy]; }
      else { p.feet = [f === 1 ? 2 : 0, f === 3 ? 2 : 0]; p.dy = f % 2 ? -1 : 0; p.R[1] += p.dy; p.L[1] += p.dy + (f === 1 ? -1 : 0); }
      break;
    }
    case 'attack':
      if (f === 0) {
        p.dy = -1;
        if (side) { p.R = [2, -36]; p.L = [3, -35]; p.ang = -40; p.lean = 1; p.feet = [-1, 2]; }
        else { p.R = [-8, -37]; p.L = [-6, -36]; p.ang = -110; p.bladeFront = false; }
      } else if (f === 1) {
        p.dy = 2; p.arc = true;
        if (side) { p.R = [-10, -21]; p.L = [-9, -22]; p.ang = 180; p.lean = -2; p.feet = [-4, 3]; }
        else { p.R = [-1, -20]; p.L = [1, -20]; p.ang = 15; }
      } else {
        p.dy = 2;
        if (side) { p.R = [-9, -14]; p.L = [-8, -15]; p.ang = 110; p.lean = -2; p.feet = [-4, 3]; }
        else { p.R = [-2, -15]; p.L = [0, -15]; p.ang = 95; }
      }
      break;
    case 'guard':
      p.dy = 1;
      if (side) { p.R = [-6, -24]; p.L = [-5, -25]; p.ang = -80; p.feet = [-2, 2]; }
      else { p.R = [-2, -24]; p.L = [0, -24]; p.ang = -90; }
      break;
    case 'stagger':
      p.dy = 1 + f;
      if (side) { p.R = [5, -22]; p.L = [6, -23]; p.ang = 60; p.lean = 2 + f; p.feet = [2, -2]; }
      else { p.R = [-14, -23]; p.L = [13, -23]; p.ang = 150; p.lean = f === 0 ? -1 : 1; }
      break;
    default: break;
  }
  if (v === 3) {
    // 背面は正面の左右反転（右手が画面の右）
    p.R = [-p.R[0] - 1, p.R[1]]; p.L = [-p.L[0] - 1, p.L[1]];
    p.ang = 180 - p.ang;
    p.bladeFront = !p.bladeFront;
  }
  return p;
}

/** 太さのある線（手足）。左の列を明るく、右を暗く。 */
function limb(t: Buf, x0: number, y0: number, x1: number, y1: number, w: number, R: Ramp): void {
  for (const [x, y] of t.pts(x0, y0, x1, y1)) for (let i = 0; i < w; i++) t.p(x + i, y, i === 0 ? R[0] : i === w - 1 ? R[2] : R[1]);
}

function drawBlade(t: Buf, gx: number, gy: number, ang: number): void {
  const a = (ang * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
  const at = (s: number, o: number): P2 => [Math.round(gx + dx * s - dy * o), Math.round(gy + dy * s + dx * o)];
  const L = 19;
  for (let s = 2; s <= L; s++) {
    for (let o = -1; o <= 1; o++) {
      if (s === L && o !== 0) continue;
      if (o === 1 && hash(s, 3, 77) < 0.18) continue; // 刃こぼれ
      const [x, y] = at(s, o);
      t.p(x, y, o === -1 ? BL[0] : o === 0 ? (hash(s, 1, 78) < 0.15 ? RUST : BL[1]) : BL[2]);
    }
  }
  for (let o = -3; o <= 3; o++) { const [x, y] = at(1, o); t.p(x, y, PL[Math.abs(o) === 3 ? 2 : 1]); }
  for (let s = -3; s <= 0; s++) { const [x, y] = at(s, 0); t.p(x, y, GRIP); }
  const [px, py] = at(-4, 0); t.p(px, py, PL[0]);
}

function drawArcFx(t: Buf, v: V): void {
  let cx = 0, cy = -14, rx = 22, ry = 9, a0 = 15, a1 = 165;
  if (v === 1) { cx = -4; cy = -20; rx = 18; ry = 15; a0 = 95; a1 = 265; }
  else if (v === 3) { cy = -40; rx = 20; ry = 6; a0 = 200; a1 = 340; }
  const acc = new Map<string, number>();
  for (let i = 0; i <= 160; i++) {
    const tt = i / 160, an = ((a0 + (a1 - a0) * tt) * Math.PI) / 180;
    const env = Math.pow(Math.sin(Math.PI * tt), 0.6);
    for (let d = 0; d < 3; d++) {
      const x = Math.round(cx + Math.cos(an) * (rx - d)), y = Math.round(cy + Math.sin(an) * (ry - d));
      const al = env * [235, 150, 70][d], key = x + ',' + y;
      if ((acc.get(key) ?? 0) < al) acc.set(key, al);
    }
  }
  for (const [key, al] of acc) { const [x, y] = key.split(',').map(Number); t.p(x, y, withA(ARC, al)); }
}

// ---- 正面・背面 -------------------------------------------------------------------------

function frontBack(t: Buf, v: 0 | 3, p: LP, f: number): void {
  const dy = p.dy, hip = -16 + dy, back = v === 3;
  const lean = p.lean;
  // 外套：肩の後ろから地面へ広がり、裾は裂ける。正面では脚の外側にのぞく。
  const capeTop = -30 + dy;
  for (let y = capeTop; y <= -1; y++) {
    const tt = (y - capeTop) / (-1 - capeTop);
    const half = Math.round(8 + tt * 4);
    for (let x = -half; x <= half - 1; x++) {
      if (y > -6 && hash(x, 0, 51 + f) < (y + 6) / 6) continue;
      t.p(x, y, x === -half ? CAPE[0] : (x + 20) % 3 === 0 ? CAPE[2] : CAPE[1]);
    }
  }
  // 脚：太い脛当て・膝当て・広い鉄靴
  for (const s of [0, 1] as const) {
    const left = s === 0; // 画面の左の脚
    const lift = p.feet[back ? 1 - s : s];
    const x0 = left ? -6 : 2, yb = -1 - lift;
    for (let y = hip; y <= yb; y++) {
      const knee = y === hip + Math.floor((yb - hip) / 2);
      const w = knee ? 5 : 4, xa = x0 - (knee && left ? 1 : 0);
      for (let i = 0; i < w; i++) t.p(xa + i, y, knee ? (i === 0 ? PL[0] : PL[1]) : i === 0 ? PL_D[0] : i === w - 1 ? PL_D[2] : PL_D[1]);
    }
    t.hl(x0 + (left ? -1 : 0), x0 + (left ? 3 : 4), yb, PL_D[2]); // 鉄靴の先
    t.hl(x0 + (left ? -1 : 0), x0 + (left ? 3 : 4), yb - 1, PL_D[1]);
  }
  // 腰当て：腰から腿へ広がる二段の板
  for (let y = hip - 3; y <= hip + 2; y++) {
    const e = Math.max(0, Math.floor((y - hip + 3) / 2));
    for (let x = -6 - e; x <= 5 + e; x++) t.p(x, y, x === -6 - e ? PL[0] : x === 5 + e ? PL[2] : y === hip - 1 || y === hip + 2 ? PL[2] : PL[1]);
  }
  // 垂れ布：腰の前（背面では後ろ）から膝下へ、裂けた赤
  if (!back) {
    for (let y = hip - 3; y <= hip + 9; y++) for (let x = -3; x <= 2; x++) {
      if (y >= hip + 6 && hash(x, y, 61) < (y - hip - 5) * 0.25) continue;
      t.p(x, y, x === -3 ? RAG[0] : x === 2 ? RAG[2] : (x === 0 && y > hip) ? RAG[2] : RAG[1]);
    }
  }
  // 胴：厚い胸から腰へ絞る
  const ys = -31 + dy;
  for (let y = ys; y < hip - 3; y++) {
    const k = y - ys;
    const half = k <= 4 ? 7 : k <= 7 ? 6 : 5;
    for (let x = -half + lean; x <= half - 1 + lean; x++) {
      let c = x === -half + lean ? PL[0] : x === half - 1 + lean ? PL[2] : PL[1];
      if (!back && x === -1 + lean && k >= 1 && k <= 7) c = PL[0]; // 胸の稜線
      if (!back && k === 8) c = PL[3]; // 胸当ての下端
      if (back && x === -1 + lean) c = PL[2];
      t.p(x, y, c);
    }
  }
  t.hl(-5 + lean, 4 + lean, hip - 4, PL[3]); // 帯
  if (!back) t.rect(-1 + lean, hip - 4, 2, 1, RUST);
  if (back) {
    // 背面：外套が背中を覆う
    for (let y = ys + 1; y <= hip + 4; y++) {
      const half = Math.round(7 + (y - ys) / 6);
      for (let x = -half; x <= half - 1; x++) t.p(x, y, x === -half ? CAPE[0] : (x + 20) % 3 === 0 ? CAPE[2] : CAPE[1]);
    }
  }
  // 兜と角
  const hx = lean + (p.lean ? Math.sign(p.lean) : 0);
  const ht = -39 + dy, hb = -32 + dy;
  t.hl(-3 + lean, 2 + lean, hb + 1, PL[2]); // 喉当て
  for (let y = ht; y <= hb; y++) for (let x = -3 + hx; x <= 2 + hx; x++) {
    if (y === ht && (x === -3 + hx || x === 2 + hx)) continue;
    t.p(x, y, x === -3 + hx || y === ht ? PL[0] : x === 2 + hx ? PL[2] : PL[1]);
  }
  if (!back) {
    t.hl(-2 + hx, 1 + hx, ht + 3, SLIT);
    t.p(-2 + hx, ht + 3, EMBER); t.p(1 + hx, ht + 3, EMBER);
    t.vl(-1 + hx, ht, ht + 2, PL[0]);
    t.p(-2 + hx, ht + 5, SLIT); t.p(1 + hx, ht + 5, SLIT);
  } else t.vl(-1 + hx, ht, hb - 1, PL[2]);
  const horn = (x0: number, dir: number) => {
    const pts: P2[] = [[0, 0], [1, -1], [2, -2], [2, -3], [2, -4], [1, -5], [1, -6]];
    pts.forEach(([dx2, dy2], i) => { t.p(x0 + dx2 * dir, ht + 2 + dy2, i > 4 ? HORN[0] : HORN[1]); if (i < 3) t.p(x0 + dx2 * dir, ht + 3 + dy2, HORN[2]); });
  };
  horn(-4 + hx, -1); horn(3 + hx, 1);
  // 腕と肩当て
  const arm = (side: 0 | 1, hand: P2) => {
    const sx = side === 0 ? -9 + lean : 7 + lean, sy = ys + 3;
    limb(t, sx, sy, hand[0], hand[1], 3, side === 0 ? PL : PL_D);
    t.rect(hand[0], hand[1], 3, 3, PL[1]); t.hl(hand[0], hand[0] + 2, hand[1], PL[0]); // 籠手
  };
  const pauldron = (cx: number) => {
    t.ell(cx, ys + 2.5, 4.2, 3.4, (x, y) => (y === ys + 3 || y === ys + 5 ? PL[3] : x < cx - 1.5 ? PL[0] : x > cx + 1.5 ? PL[2] : PL[1]));
    const sp = cx < 0 ? Math.floor(cx) - 1 : Math.floor(cx) + 1; // 棘
    t.p(sp, ys - 2, PL[0]); t.p(sp, ys - 1, PL[1]);
  };
  const Rh: P2 = [p.R[0] - 1, p.R[1] - 1], Lh: P2 = [p.L[0] - 1, p.L[1] - 1];
  const blade = () => drawBlade(t, p.R[0], p.R[1], p.ang);
  if (!p.bladeFront) blade();
  if (!back) { arm(0, Rh); arm(1, Lh); } else { arm(1, Rh); arm(0, Lh); }
  pauldron(-9 + lean); pauldron(8 + lean);
  if (p.bladeFront) { blade(); t.rect(Rh[0], Rh[1], 3, 3, PL[1]); t.hl(Rh[0], Rh[0] + 2, Rh[1], PL[0]); }
  if (p.arc) drawArcFx(t, v);
}

// ---- 横向き（左向きに描く） ---------------------------------------------------------------

function sideView(t: Buf, p: LP, f: number): void {
  const dy = p.dy, hip = -16 + dy, lean = p.lean;
  const leg = (dxFoot: number, far: boolean) => {
    const R = far ? PL_D : PL;
    const n = -1 - hip;
    for (let y = hip; y <= -1; y++) {
      const x = -2 + Math.round((dxFoot * (y - hip)) / n);
      const knee = y === hip + Math.floor(n / 2);
      for (let i = 0; i < 4; i++) t.p(x + i - (knee && !far ? 1 : 0), y, far ? R[2] : i === 0 ? R[0] : i === 3 ? R[2] : R[1]);
      if (y >= -2) t.hl(x - 2, x + 3, y, far ? R[3] : R[2]); // 鉄靴は前へ長い
    }
  };
  const ys = -31 + dy;
  const lx = (y: number) => Math.round(lean * (hip - y) / (hip - ys));
  // 遠い腕（後ろ）
  limb(t, 1 + lean, ys + 3, p.L[0], p.L[1], 3, PL_D);
  leg(p.feet[1], true);
  // 外套：背から後ろへ流れ、裾が裂ける
  for (let y = ys; y <= -1; y++) {
    const tt = (y - ys) / (-1 - ys);
    const x0 = 1 + lx(y), x1 = 4 + Math.round(tt * 7) + (y > -8 ? (f % 2) : 0);
    for (let x = x0; x <= x1; x++) {
      if (y > -6 && hash(x, 0, 52 + f) < (y + 6) / 6) continue;
      t.p(x, y, x === x1 ? CAPE[2] : (x + 20) % 3 === 0 ? CAPE[2] : CAPE[1]);
    }
  }
  leg(p.feet[0], false);
  // 腰当てと垂れ布
  for (let y = hip - 3; y <= hip + 2; y++) for (let x = -5; x <= 3; x++) t.p(x, y, x === -5 ? PL[0] : x === 3 ? PL[2] : y === hip - 1 ? PL[2] : PL[1]);
  for (let y = hip - 3; y <= hip + 8; y++) for (let x = -6; x <= -4; x++) {
    if (y >= hip + 5 && hash(x, y, 62) < (y - hip - 4) * 0.25) continue;
    t.p(x + (y > hip + 4 ? (f % 2) : 0), y, x === -6 ? RAG[0] : RAG[1]);
  }
  // 胴：胸が前へ張り、背は平ら
  for (let y = ys; y < hip - 3; y++) {
    const k = y - ys, o = lx(y);
    const a = (k <= 5 ? -5 : -4) + o, z = 3 + o;
    for (let x = a; x <= z; x++) t.p(x, y, x === a ? PL[0] : x === z ? PL[2] : k === 8 ? PL[3] : PL[1]);
  }
  t.hl(-4, 3, hip - 4, PL[3]);
  // 兜：前に目の切れ込み、角は後ろへ反ってから上へ
  const hx = lean, ht = -39 + dy, hb = -32 + dy;
  for (let y = ht; y <= hb; y++) for (let x = -4 + hx; x <= 1 + hx; x++) {
    if (y === ht && (x === -4 + hx || x === 1 + hx)) continue;
    t.p(x, y, x === -4 + hx || y === ht ? PL[0] : x === 1 + hx ? PL[2] : PL[1]);
  }
  t.hl(-4 + hx, -2 + hx, ht + 3, SLIT); t.p(-4 + hx, ht + 3, EMBER);
  t.p(-4 + hx, ht + 5, SLIT);
  // 横からは近い角だけ：後ろへ張り出し、上で前へ反る
  const hp: P2[] = [[0, 0], [1, -1], [2, -2], [2, -3], [2, -4], [1, -5], [0, -6]];
  hp.forEach(([a, b2], i) => { t.p(hx + a, ht + 2 + b2, i > 4 ? HORN[0] : HORN[1]); if (i < 3) t.p(hx + a, ht + 3 + b2, HORN[2]); });
  // 近い腕・肩当て・大剣
  const blade = () => drawBlade(t, p.R[0], p.R[1], p.ang);
  if (!p.bladeFront) blade();
  limb(t, -2 + lean, ys + 3, p.R[0] - 1, p.R[1] - 1, 3, PL);
  t.ell(-1 + lean, ys + 2.5, 4, 3.4, (x, y) => (y === ys + 3 || y === ys + 5 ? PL[3] : x < -2 + lean ? PL[0] : x > 0 + lean ? PL[2] : PL[1]));
  t.p(-1 + lean, ys - 2, PL[0]); t.p(-1 + lean, ys - 1, PL[1]);
  if (p.bladeFront) blade();
  t.rect(p.R[0] - 1, p.R[1] - 1, 3, 3, PL[1]); t.hl(p.R[0] - 1, p.R[0] + 1, p.R[1] - 1, PL[0]);
  if (p.arc) drawArcFx(t, 1);
}


/** 祭壇の主を b（足元が原点）に描く。dir 2 は呼び手が左右反転する。 */
export function drawAltarLord(b: Buf, dir: 0 | 1 | 2 | 3, pose: UndeadPose, f: number): void {
  if (pose === 'down') {
    lieDown(b, (s) => frontBack(s, 0, poseOf(0, 'walk', 1), 0), dir === 2 || dir === 3);
    return;
  }
  const v: V = dir === 2 ? 1 : (dir as V);
  const p = poseOf(v, pose, f);
  if (v === 1) sideView(b, p, f);
  else frontBack(b, v, p, f);
}
