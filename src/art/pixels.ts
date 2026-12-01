/*
 * pixels.ts — 2D pixel-art sprites for residents, undead and wildlife (the knight is in knight.ts).
 *
 * Everything is drawn procedurally into small RGBA buffers (no image files) and turned into
 * canvases on demand. Body parts are composited without lines between them; the finished figure gets one
 * near-black outline around the outside only, as knight.ts does.
 *
 * Conventions
 *   - 1 sprite pixel = 1 world unit. Draw with image smoothing off.
 *   - Sprite.ax / Sprite.ay is the feet point: the row just below the feet, centred between the
 *     two middle columns. Draw at (worldX - ax, worldY - ay).
 *   - Dir: 0 = facing the camera (south on screen), 1 = left, 2 = right, 3 = away (north).
 *   - frame may be any integer; it is wrapped by the per-pose count in FRAME_COUNTS.
 *     The knight's torch flame flickers with a 4-phase cycle driven by the raw frame number,
 *     even for single-frame poses, so pass an ever-increasing tick for a live flame.
 *   - Every function caches: identical arguments return the identical Sprite object.
 */

import { deadKnightSprite } from './knight';
import { drawAltarLord } from './lord';

export type Dir = 0 | 1 | 2 | 3;
export interface Sprite { canvas: HTMLCanvasElement; ax: number; ay: number }
export type Job = 'farmer' | 'gatherer' | 'hunter' | 'carpenter' | 'blacksmith' | 'priest' | 'watchman' | 'gravekeeper' | 'herbalist' | 'peddler' | 'bellringer' | 'exorcist' | 'knight' | 'none';
export interface ResidentLook { sex: 'm' | 'f'; age: 'child' | 'adult' | 'elder'; job: Job; hair: number; skin: number; cloth: number }
export type KnightPose = 'idle' | 'walk' | 'attack' | 'block' | 'dodge' | 'hurt' | 'down';
export type ResidentPose = 'idle' | 'walk' | 'work' | 'attack' | 'down';
export type UndeadKind = 'zombie' | 'skeleton' | 'wraith' | 'altarlord' | 'deadknight' | 'bloated' | 'banner' | 'hanged' | 'horse' | 'dog' | 'crow' | 'cart' | 'bell' | 'worm' | 'tree' | 'beetle' | 'armor';
/** 土地ごとの変わり種（設計書 §19）：溺れ屍・灰被り・凍え屍・枝絡み。 */
export type UndeadVariant = 'drowned' | 'ashen' | 'frost' | 'thorn';
export type UndeadPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export type AnimalKind = 'deer' | 'rabbit' | 'boar';
export type AnimalPose = 'idle' | 'walk' | 'run' | 'down';

/**
 * Frames per pose (shared by every sprite family):
 *   idle 2 (breath / grazing), walk 4, run 4, attack 3 (wind-up, strike, recover),
 *   work 2 (raise, strike), block 1, dodge 1, hurt 1, guard 1, stagger 2, down 1.
 */
export const FRAME_COUNTS: { walk: 4; attack: 3; work: 2; run: 4; [k: string]: number } = {
  idle: 2, walk: 4, run: 4, attack: 3, work: 2, block: 1, dodge: 1, hurt: 1, guard: 1, stagger: 2, down: 1,
};

/** Number of palette entries for ResidentLook.hair / skin / cloth (indices are wrapped). */
export const LOOK_COUNTS: { hair: number; skin: number; cloth: number } = { hair: 6, skin: 4, cloth: 6 };

// ---------------------------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------------------------

export type Col = readonly [number, number, number, number];
export type Ramp = readonly [Col, Col, Col, Col]; // highlight, mid, shade, deep shade

function hex(s: string, a = 255): Col {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
function mix(a: Col, b: Col, t: number): Col {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t), Math.round(a[3] + (b[3] - a[3]) * t),
  ];
}
export const withA = (c: Col, a: number): Col => [c[0], c[1], c[2], Math.round(a)];
const DEEP = hex('#1a120e');
const PALE = hex('#efe6d0');
function rampOf(c: Col, hi = 0.22, lo = 0.34): Ramp {
  return [mix(c, PALE, hi), c, mix(c, DEEP, lo), mix(c, DEEP, 0.6)];
}
const ramp = (s: string, hi?: number, lo?: number): Ramp => rampOf(hex(s), hi, lo);

const OUT = hex('#0b0a0c');
const EYE = hex('#2a1a14');
const SLIT = hex('#0e0a08');
const IRON = ramp('#686a70', 0.3, 0.36);
const IRON_D = ramp('#4a4b51', 0.22, 0.3);
const STEEL: Ramp = [hex('#e4e0d4'), hex('#b2aea4'), hex('#807c74'), hex('#58544e')];
const RUSTY = ramp('#7a5844', 0.18, 0.3);
const TABARD = ramp('#7a412b', 0.2, 0.32);
const GOLD = ramp('#a48848', 0.25, 0.32);
const LEATHER = ramp('#6a4a2f');
const BOOTS = ramp('#4a3727', 0.2, 0.3);
const WOOD = ramp('#7a5a37');
const STRAW = ramp('#ae955c', 0.25, 0.3);
const LINEN = ramp('#867e69');
const ROPE = ramp('#8c8064');
const BONE = ramp('#a59c82', 0.3, 0.38); // 古い骨：明るすぎず、暗い体の中で差し色になる程度
const RIB_GAP = hex('#1f1b18'); // 肋骨の間（抜けて背景が見えると細かくなりすぎる）
const SK_RAG = ramp('#4a4136', 0.2, 0.3); // 骸骨兵の腰布
const SK_EYE = hex('#d0502e');
const ZSKIN = ramp('#7b8868', 0.2, 0.32);
const ZRAG = ramp('#57503f');
const HOOD = ramp('#4d5338');
const ROBE = ramp('#57544f', 0.25, 0.32);
const GAMB = ramp('#6e6349', 0.2, 0.3);
const LORD = ramp('#3d3b40', 0.25, 0.3);
const HORN = ramp('#6a5d4a', 0.3, 0.3);
const EMBER = hex('#f08a40');
const ZEYE = hex('#cdc68e');
const STRING = hex('#d8d0b8', 210);
const FL = [hex('#fff3c0'), hex('#f7c65a'), hex('#e2802e'), hex('#a8421c')];
const ARC_KNIGHT = hex('#ece6d2');
const ARC_FOE = hex('#d8b0a0');
const HOT = hex('#d8662c');

const SKINS: Ramp[] = ['#d6b090', '#bf8f6e', '#98694b', '#7a5540'].map((s) => ramp(s, 0.2, 0.3));
const HAIRS: Col[] = ['#3a2c24', '#4a3524', '#6c4a2c', '#92744a', '#7a3a24', '#5c5249'].map((s) => hex(s));
const CLOTHS: Ramp[] = ['#55443a', '#3e4653', '#474f36', '#6a5838', '#57322c', '#6c6658'].map((s) => ramp(s));
const PANTS: Ramp[] = ['#3a3029', '#302e2c', '#3a352b', '#2c3038'].map((s) => ramp(s, 0.18, 0.3));
const GREY_HAIR = hex('#b9b4aa');
// 第6段階の職業の色（§26 G）。
const CLOAK_BLACK = ramp('#2e2b30', 0.18, 0.3);
const HERB_G = ramp('#5b6e40', 0.22, 0.32);
const ASH_CLOAK = ramp('#8a8478', 0.22, 0.32); // 祓い師：灰をかぶった白っぽい長衣（司祭の暗い長衣と分ける）
const TRAVEL_HOOD = ramp('#3b3a37', 0.2, 0.3);
const BELL_CAPE = ramp('#4d3b52', 0.22, 0.3); // 鐘つきのくすんだ紫
const SCARF = ramp('#8a9466', 0.2, 0.3); // 薬師の三角巾（くすんだ若草）
const SHAWL = ramp('#37333a', 0.2, 0.3); // 老いた女の肩掛け（どの服とも分かれる暗い色）
const BRONZE = ramp('#9c7a3c', 0.3, 0.32);

// ---------------------------------------------------------------------------------------------
// Pixel buffer
// ---------------------------------------------------------------------------------------------

/** 描く板（祭壇の主など、別の画面の描き手も使う）。 */
export class Buf {
  readonly d: Uint8ClampedArray;
  ox = 0;
  oy = 0;
  constructor(readonly w: number, readonly h: number) {
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  like(): Buf {
    const b = new Buf(this.w, this.h);
    b.ox = this.ox;
    b.oy = this.oy;
    return b;
  }
  aRaw(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3];
  }
  setRaw(x: number, y: number, c: Col, replace = false): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || c[3] <= 0) return;
    const d = this.d, i = (y * this.w + x) * 4;
    if (replace || c[3] >= 255 || d[i + 3] === 0) {
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3];
      return;
    }
    const sa = c[3] / 255, da = d[i + 3] / 255, oa = sa + da * (1 - sa);
    for (let k = 0; k < 3; k++) d[i + k] = (c[k] * sa + d[i + k] * da * (1 - sa)) / oa;
    d[i + 3] = oa * 255;
  }
  p(x: number, y: number, c: Col | null | undefined): void {
    if (c) this.setRaw(Math.round(x) + this.ox, Math.round(y) + this.oy, c);
  }
  put(x: number, y: number, c: Col): void {
    this.setRaw(Math.round(x) + this.ox, Math.round(y) + this.oy, c, true);
  }
  a(x: number, y: number): number {
    return this.aRaw(Math.round(x) + this.ox, Math.round(y) + this.oy);
  }
  clr(x: number, y: number): void {
    const X = Math.round(x) + this.ox, Y = Math.round(y) + this.oy;
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
    this.d.fill(0, (Y * this.w + X) * 4, (Y * this.w + X) * 4 + 4);
  }
  rect(x: number, y: number, w: number, h: number, c: Col): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c);
  }
  hl(x0: number, x1: number, y: number, c: Col): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.p(x, y, c);
  }
  vl(x: number, y0: number, y1: number, c: Col): void {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.p(x, y, c);
  }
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
  line(x0: number, y0: number, x1: number, y1: number, c: Col): void {
    for (const [x, y] of this.pts(x0, y0, x1, y1)) this.p(x, y, c);
  }
  thick(x0: number, y0: number, x1: number, y1: number, s: number, c: Col): void {
    for (const [x, y] of this.pts(x0, y0, x1, y1)) this.rect(x, y, s, s, c);
  }
  /** Filled ellipse; (cx, cy) in continuous coordinates (pixel x covers [x, x+1)). */
  ell(cx: number, cy: number, rx: number, ry: number, c: Col | ((x: number, y: number, u: number, v: number) => Col | null)): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
        if (u * u + v * v <= 1) this.p(x, y, typeof c === 'function' ? c(x, y, u, v) : c);
      }
    }
  }
  outline(c: Col, th = 24): void {
    const w = this.w, h = this.h, m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = this.d[i * 4 + 3] >= th ? 1 : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (m[i]) continue;
        const L = x > 0 && m[i - 1], R = x < w - 1 && m[i + 1], U = y > 0 && m[i - w], D = y < h - 1 && m[i + w];
        if (L || R || U || D) this.setRaw(x, y, c, true);
      }
    }
  }
  paste(s: Buf, dx = 0, dy = 0): void {
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const i = (y * s.w + x) * 4;
        if (s.d[i + 3] > 0) this.setRaw(x + dx, y + dy, [s.d[i], s.d[i + 1], s.d[i + 2], s.d[i + 3]]);
      }
    }
  }
  flipped(): Buf {
    const b = this.like();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4, j = (y * this.w + (this.w - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) b.d[j + k] = this.d[i + k];
      }
    }
    return b;
  }
  /** Tint every non-outline pixel towards c. */
  tint(c: Col, t: number): void {
    for (let i = 0; i < this.w * this.h; i++) {
      const d = this.d, o = i * 4;
      if (d[o + 3] === 0 || (d[o] === OUT[0] && d[o + 1] === OUT[1] && d[o + 2] === OUT[2])) continue;
      for (let k = 0; k < 3; k++) d[o + k] = d[o + k] + (c[k] - d[o + k]) * t;
    }
  }
  /** false にすると、仕上げの縁取りを付けない（死霊のように自前で縁を描く物）。 */
  edge = true;
  sprite(): Sprite {
    if (this.edge) this.outline(OUT);
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(this.w, this.h);
      img.data.set(this.d);
      ctx.putImageData(img, 0, 0);
    }
    return { canvas: cv, ax: this.ox, ay: this.oy };
  }
}

function makeBuf(w: number, h: number, ax: number, ay: number): Buf {
  const b = new Buf(w, h);
  b.ox = ax;
  b.oy = ay;
  return b;
}

/** Draw one outlined part on its own layer, then composite. */
function part(b: Buf, fn: (t: Buf) => void, ol: Col | null = null): void {
  const t = b.like();
  fn(t);
  if (ol) t.outline(ol);
  b.paste(t);
}

export function hash(x: number, y: number, s = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const wrap = (f: number, n: number): number => (((Math.trunc(f) % n) + n) % n);
const frames = (pose: string): number => FRAME_COUNTS[pose] ?? 1;

// ---------------------------------------------------------------------------------------------
// Humanoid rig
// ---------------------------------------------------------------------------------------------

type View = 0 | 1 | 3; // front, side (always drawn facing left), back
type Side = 'R' | 'L';
/** shoulder：道具を肩に担ぐ（手は胸の前、柄は肩の上へ）。 */
type ArmSt = 'hang' | 'staff' | 'shoulder' | 'raise' | 'strike' | 'chop' | 'follow' | 'guard' | 'reach' | 'up' | 'chest' | 'out' | 'torch' | 'block' | 'thrust' | 'pull';
type ItemKind = 'sword' | 'rsword' | 'greatblade' | 'hoe' | 'axe' | 'hammer' | 'tongs' | 'spear' | 'bow' | 'torch' | 'heater' | 'round' | 'stick' | 'spade' | 'sickle' | 'bell' | 'censer' | 'banner';

/** neck：頭と肩の間の首の段（0 なら頭が肩に乗る）。背丈は leg + torso + neck + head - 1。 */
interface Rig { leg: number; torso: number; head: number; tw: number; hw: number; armW: number; legW: number; armLen: number; stoop: number; k: number; neck?: number }
// 背丈の表（設計の基準は騎士の約30）：大人の男 25・女 24。
const RIG_ADULT: Rig = { leg: 11, torso: 9, head: 5, neck: 1, tw: 3, hw: 2, armW: 1, legW: 2, armLen: 8, stoop: 0, k: 1.1 };
const RIG_ADULT_F: Rig = { ...RIG_ADULT, torso: 8, armLen: 7 };
// 子ども 16（頭が背丈の約 3 分の 1）・老人 23（背が曲がり、頭が前へ下がる）。
const RIG_CHILD: Rig = { leg: 6, torso: 6, head: 5, tw: 2, hw: 2, armW: 1, legW: 1, armLen: 5, stoop: 0, k: 0.8 };
const RIG_ELDER: Rig = { ...RIG_ADULT, leg: 10, stoop: 1 };
const RIG_ZOMBIE: Rig = { ...RIG_ADULT, stoop: 2 };
// 骸骨兵 30（円錐の兜の先まで）：首の骨が見え、住民より細く高い。
const RIG_SKEL: Rig = { leg: 13, torso: 10, head: 5, neck: 1, tw: 3, hw: 2, armW: 1, legW: 1, armLen: 10, stoop: 0, k: 1.3 };

interface Garb {
  skin: Ramp; hand?: Ramp; hair: Ramp | null; hairStyle: 'short' | 'long' | 'bald' | 'bun';
  shirt: Ramp; sleeve: Ramp; pants: Ramp; boots: Ramp;
  skirt?: Ramp; robe?: Ramp; apron?: Ramp; belt?: Ramp; tabard?: Ramp; trim?: Ramp; cape?: Ramp;
  plate?: boolean; quilt?: boolean; torn?: boolean; bones?: boolean; quiver?: boolean; symbol?: boolean; beard?: boolean; emblem?: boolean;
  /** 背の荷（第6段階の職業）：薬草籠・背負子。 */
  basket?: boolean; pack?: boolean;
  /** 膝までの外套（前は開いて脚が見える）。祓い手の灰の外套。 */
  mantle?: Ramp;
  /** 前掛けを膝まで（鍛冶屋の革の前掛け）。 */
  apronLong?: boolean;
  /** 腰の道具袋（大工）・腰に下げた縄の束（採集人）。 */
  pouch?: boolean; coil?: boolean;
  /** 肩を覆う短いケープ（鐘つき）。 */
  capelet?: Ramp;
  /** 腹が膨れて張り出す（膨れ屍）。 */
  belly?: number;
  /** 腰に吊った薬草の束（薬師）。 */
  herbs?: boolean;
  hat: 'none' | 'straw' | 'hood' | 'cowl' | 'kettle' | 'horned' | 'cap' | 'scarf' | 'brim';
  hatR?: Ramp;
  face: 'human' | 'zombie' | 'skull' | 'helm';
  eye?: Col;
}

interface Pose {
  bob: number; crouch: number;
  lift: [number, number]; stride: [number, number]; // [R, L]
  R: ArmSt; L: ArmSt; swing: [number, number]; handDy: number;
  itemR?: ItemKind; itemL?: ItemKind;
  headDx: number; headDy: number;
  /** 杖を持つ手を前（正面では外側）へ出す量（老人の杖）。 */
  staffOut?: number;
  /** 宙に吊られている：両脚をそろえ、つま先が下を向く（吊られ屍）。 */
  dangle?: boolean;
  arc?: Col; drawn: boolean; hem: number; flame: number;
}
const basePose = (): Pose => ({
  bob: 0, crouch: 0, lift: [0, 0], stride: [0, 0], R: 'hang', L: 'hang', swing: [0, 0], handDy: 0,
  headDx: 0, headDy: 0, drawn: false, hem: 0, flame: 0,
});

function walkCycle(ps: Pose, v: View, f: number, amp = 2): void {
  f = wrap(f, 4);
  if (v === 1) {
    const s = [-amp, 0, amp, 0][f];
    ps.stride = [s, -s];
    ps.swing = [-s, s];
    ps.crouch = f % 2 === 0 ? 1 : 0;
  } else {
    ps.lift = [f === 1 ? 1 : 0, f === 3 ? 1 : 0];
    ps.swing = [f === 3 ? 1 : 0, f === 1 ? 1 : 0];
  }
  ps.hem = [0, 1, 0, -1][f];
}

function handAt(v: View, s: Side, st: ArmSt, r: Rig, ys: number): [number, number] {
  const a = r.armW, tw = r.tw, al = r.armLen;
  const K = (n: number) => Math.round(n * r.k);
  if (v === 1) {
    const sx = -Math.ceil(a / 2);
    switch (st) {
      case 'hang': case 'staff': return [sx, ys + al - a + 1];
      case 'shoulder': return [sx - 1, ys + K(3)];
      case 'raise': return [sx + K(3), ys - K(4)];
      case 'strike': return [sx - K(6), ys + K(2)];
      case 'chop': return [sx - K(5), ys + K(4)];
      case 'follow': return [sx - K(4), ys + K(6)];
      case 'guard': return [sx - K(3), ys + K(2)];
      case 'reach': return [sx - K(7), ys + K(3)];
      case 'up': return [sx - 1, ys - K(4)];
      case 'chest': return [sx - 1, ys + K(2)];
      case 'out': return [sx + K(4), ys + K(2)];
      case 'torch': return [sx - K(5), ys + K(3)];
      case 'block': return [sx - K(4), ys + K(1)];
      case 'thrust': return [sx - K(6), ys + K(3)];
      case 'pull': return [sx + K(2), ys + K(3)];
    }
  }
  let x = -tw - a, y = ys + al - a;
  switch (st) {
    case 'hang': case 'staff': break;
    case 'shoulder': x = -tw - a + 2; y = ys + K(3); break;
    case 'raise': x = -tw - a - 1; y = ys - K(4); break;
    case 'strike': x = -a; y = ys + K(4); break;
    case 'chop': x = -a; y = ys + K(5); break;
    case 'follow': x = tw - a + 1; y = ys + K(5); break;
    case 'guard': x = -a; y = ys + K(2); break;
    case 'reach': x = -tw - a + 2; y = ys + K(4); break;
    case 'up': x = -tw - a; y = ys - K(4); break;
    case 'chest': x = -a + 1; y = ys + K(2); break;
    case 'out': x = -tw - a - K(2); y = ys + K(2); break;
    case 'torch': x = -tw - a - 1; y = ys + K(2); break;
    case 'block': x = -a; y = ys + K(2); break;
    case 'thrust': x = -a + 1; y = ys + K(4); break;
    case 'pull': x = -a + 1; y = ys + K(1); break;
  }
  if (r.tw >= 3 && a >= 2 && x < -a) x += 1;
  if ((v === 0 && s === 'L') || (v === 3 && s === 'R')) x = -x - a;
  if (v === 3 && (st === 'strike' || st === 'chop' || st === 'guard' || st === 'reach' || st === 'thrust' || st === 'block')) y -= K(2);
  return [x, y];
}

const ANG_F: Record<ArmSt, number> = { hang: 100, staff: -95, shoulder: -118, raise: -125, strike: 70, chop: 82, follow: 20, guard: -60, reach: 90, up: -90, chest: -90, out: 160, torch: -105, block: 90, thrust: 88, pull: 88 };
const ANG_S: Record<ArmSt, number> = { hang: 120, staff: -100, shoulder: -55, raise: -45, strike: 180, chop: 135, follow: 140, guard: -105, reach: 180, up: -90, chest: -90, out: 30, torch: -95, block: -90, thrust: 180, pull: 180 };
const ANG_B: Partial<Record<ArmSt, number>> = { strike: -90, chop: -95, guard: -115, thrust: -90, pull: -90, block: -90, reach: -90 };
function angOf(v: View, s: Side, st: ArmSt): number {
  if (v === 1) return ANG_S[st];
  if (v === 0) return s === 'R' ? ANG_F[st] : 180 - ANG_F[st];
  const bR = ANG_B[st] ?? 180 - ANG_F[st];
  return s === 'R' ? bR : 180 - bR;
}

function drawHuman(b: Buf, g: Garb, r: Rig, v: View, ps: Pose, rNear: boolean): void {
  const hipY = -r.leg - ps.bob + ps.crouch;
  const ys = hipY - r.torso;
  // 前かがみは横から見ると頭が深く下がるが、正面・背面では一段だけ（頭が肩に埋まらないように）。
  const yh = ys - r.head + 1 - (r.neck ?? 0) + (v === 1 ? r.stoop : Math.min(1, r.stoop)) + ps.headDy;
  const hx = ps.headDx - (v === 1 ? r.stoop * 2 : 0); // 曲がった背は、横から見ると頭が前へ突き出る
  const a = r.armW;
  const shoulder = (s: Side): [number, number] => {
    if (v === 1) return [-Math.ceil(a / 2) - r.stoop, ys + 1]; // 曲がった背は肩も前へ
    const left = (v === 0) === (s === 'R');
    const ins = r.tw >= 3 && a >= 2 ? 1 : 0; // 腕は肩の内側から：肩幅を頭の倍ほどに抑える
    const drop = r.tw >= 3 && a < 2 ? 1 : 0; // 細い腕はなで肩の一段下から
    return [left ? -r.tw - a + ins : r.tw - ins, ys + drop];
  };
  const hand = (s: Side): [number, number] => {
    const st = s === 'R' ? ps.R : ps.L;
    let [x, y] = handAt(v, s, st, r, ys);
    if (st === 'hang' || st === 'staff') {
      const sw = ps.swing[s === 'R' ? 0 : 1];
      if (v === 1) x += sw;
      else if (sw > 0) y -= 1;
      y += ps.handDy;
    }
    if (st === 'staff' && ps.staffOut) {
      const outward = (v === 0) === (s === 'R') ? -1 : 1;
      x += v === 1 ? -ps.staffOut : outward;
    }
    return [x, y];
  };
  const flames: [number, number][] = [];
  const armP = (s: Side) => {
    const [sx, sy] = shoulder(s);
    const [hx2, hy2] = hand(s);
    const far = v === 1 && (s === 'R') !== rNear;
    part(b, (t) => drawArm(t, g, r, v, s, sx, sy, hx2, hy2, far));
  };
  const itemP = (s: Side) => {
    const kind = s === 'R' ? ps.itemR : ps.itemL;
    if (!kind) return;
    const st = s === 'R' ? ps.R : ps.L;
    const [hx2, hy2] = hand(s);
    const gx = hx2 + (a >> 1), gy = hy2 + (a >> 1);
    const res: { f: [number, number] | null } = { f: null };
    part(b, (t) => { res.f = drawItem(t, kind, gx, gy, angOf(v, s, st), v, st, ps); });
    if (res.f) flames.push(res.f);
    if (kind !== 'heater' && kind !== 'round') {
      const H = g.hand ?? g.skin;
      if (g.bones) b.p(hx2, hy2, H[1]);
      else b.rect(hx2, hy2, a, a, H[1]);
    }
  };
  const isFront = (s: Side): boolean => {
    const st = s === 'R' ? ps.R : ps.L;
    const k = s === 'R' ? ps.itemR : ps.itemL;
    if (!k) return false;
    if (st === 'block') return true;
    return v === 3 && (st === 'raise' || st === 'up');
  };
  const legsP = () => part(b, (t) => drawLegs(t, g, r, v, hipY, ps, rNear));
  const torsoP = () => part(b, (t) => drawTorso(t, g, r, v, ys, hipY, ps));
  const headP = () => part(b, (t) => {
    // 首：頭と肩を分ける細い段（頭巾や兜は首まで覆う）。
    if (r.neck && g.face === 'skull') for (let y = yh + r.head; y < ys; y++) t.p(v === 1 ? hx : hx - 1, y, BONE[2]);
    if (r.neck && g.face !== 'helm' && g.face !== 'skull') for (let y = yh + r.head; y < ys; y++) t.hl(v === 1 ? hx - 2 : hx - 1, v === 1 ? hx - 1 : hx, y, g.skin[2]);
    drawHead(t, g, r, v, hx, yh, ys);
  });
  const backP = () => { if (g.quiver || g.cape || g.basket || g.pack) part(b, (t) => drawBackAcc(t, g, r, v, ys, hipY)); };

    if (v === 0) {
    backP(); legsP(); torsoP(); headP();
    armP('R'); itemP('R'); armP('L'); itemP('L');
  } else if (v === 3) {
    if (!isFront('R')) itemP('R');
    if (!isFront('L')) itemP('L');
    armP('R'); armP('L'); legsP(); torsoP(); headP(); backP();
    if (isFront('R')) itemP('R');
    if (isFront('L')) itemP('L');
  } else {
    const near: Side = rNear ? 'R' : 'L', far: Side = rNear ? 'L' : 'R';
    if (!isFront(far)) itemP(far);
    armP(far); backP(); legsP(); torsoP(); headP(); armP(near); itemP(near);
    if (isFront(far)) itemP(far);
  }
  for (const [x, y] of flames) drawFlame(b, x, y, ps.flame);
  if (ps.arc) drawArc(b, v, r, ps.arc);
}

function drawLegs(t: Buf, g: Garb, r: Rig, v: View, hipY: number, ps: Pose, rNear: boolean): void {
  const lw = r.legW;
  if (v !== 1) {
    for (const s of [0, 1] as const) {
      const left = (v === 0) === (s === 0);
      const yb = -1 - ps.lift[s];
      if (g.bones) {
        // 腿の骨・膝の節・すねの骨・足。膝は外へ一つ張り出す。
        const x = left ? -2 : 1, out = left ? -1 : 1;
        const knee = hipY + Math.floor((yb - hipY) / 2);
        t.vl(x, hipY, knee - 1, BONE[1]);
        t.p(x, knee, BONE[0]); t.p(x + out, knee, BONE[2]);
        t.vl(x, knee + 1, yb, left ? BONE[1] : BONE[2]);
        t.p(x + out, yb, BONE[2]);
        continue;
      }
      const x0 = left ? -lw : 0;
      // 大人の脚は下へ向かって少し開き、膝から下に隙間ができる（宙に吊られている時は開かない）。
      const splay = r.tw >= 3 && !ps.dangle ? 1 : 0;
      for (let y = hipY; y <= yb; y++) {
        const R = y >= yb - 1 ? g.boots : g.pants;
        const dx = Math.round((splay * (y - hipY)) / Math.max(1, yb - hipY)) * (left ? -1 : 1);
        for (let i = 0; i < lw; i++) {
          let c = R[1];
          if (left && i === 0) c = R[0];
          else if ((left && i === lw - 1) || (!left && i === lw - 1)) c = R[2];
          t.p(x0 + i + dx, y, c);
        }
      }
      if (splay) t.p(left ? x0 - 2 : x0 + lw + 1, yb, g.boots[2]); // つま先を外へ
      if (ps.dangle) {
        // 力の抜けた足：足首から先が下へ垂れる
        t.p(left ? x0 + lw - 1 : x0, yb, g.boots[1]);
        t.p(left ? x0 + lw - 1 : x0, yb + 1, g.boots[2]);
        if (lw > 1) t.p(left ? x0 : x0 + lw - 1, yb, g.boots[2]);
      }
      if (g.plate) t.p(x0 + (left ? 1 : lw - 2), hipY + Math.floor((yb - hipY) / 2), g.pants[0]);
    }
    return;
  }
  const xTop = -Math.ceil(lw / 2);
  const order = rNear ? [1, 0] : [0, 1];
  for (const s of order) {
    const far = (s === 0) !== rNear;
    const dx = ps.stride[s];
    const yb = -1 - ps.lift[s];
    const n = Math.max(1, yb - hipY);
    let xb = xTop;
    for (let y = hipY; y <= yb; y++) {
      const x = xTop + Math.round((dx * (y - hipY)) / n);
      xb = x;
      if (g.bones) {
        t.p(x, y, far ? BONE[2] : y === hipY + Math.floor(n / 2) ? BONE[0] : BONE[1]);
        if (y === hipY + Math.floor(n / 2)) t.p(x - 1, y, far ? BONE[3] : BONE[2]); // 膝
        continue;
      }
      const R = y >= yb - 1 ? g.boots : g.pants;
      for (let i = 0; i < lw; i++) t.p(x + i, y, far ? R[2] : i === 0 ? R[0] : R[1]);
    }
    if (ps.dangle) t.p(xb, yb + 1, far ? g.boots[2] : g.boots[1]); // 吊られている：つま先が下を向く
    else t.p(xb - 1, yb, g.bones ? BONE[2] : far ? g.boots[2] : g.boots[1]);
    if (g.plate && !far) t.p(xTop + Math.round(dx / 2), hipY + Math.floor(n / 2), g.pants[0]);
  }
}

function drawArm(t: Buf, g: Garb, r: Rig, v: View, s: Side, sx: number, sy: number, hx: number, hy: number, far: boolean): void {
  const a = r.armW;
  if (g.bones) {
    t.line(sx, sy, hx, hy, far ? BONE[2] : BONE[1]);
    t.p(Math.round((sx + hx) / 2), Math.round((sy + hy) / 2), far ? BONE[1] : BONE[0]); // 肘
    if (s === 'R' && !far) {
      // 剣の腕にだけ錆びた肩当て（左右で形が違い、骨だけの棒にならない）。
      const outward = v === 1 ? 0 : ((v === 0) === (s === 'R')) ? -1 : 1;
      const px = v === 1 ? sx - 1 : outward < 0 ? sx - 1 : sx - 1;
      t.rect(px, sy - 1, 3, 2, IRON_D[1]);
      t.hl(px, px + 2, sy - 1, IRON_D[0]);
      t.p(outward < 0 ? px : px + 2, sy + 1, IRON_D[2]);
      t.p(px + 1, sy, RUSTY[2]);
    } else t.p(sx, sy, far ? BONE[1] : BONE[0]);
    return;
  }
  const S = g.sleeve;
  t.thick(sx, sy, hx, hy, a, far ? S[2] : S[1]);
  if (g.plate) {
    const P = g.shirt;
    if (v === 1) {
      t.rect(sx - 1, sy - 1, a + 2, 3, far ? P[2] : P[1]);
      t.hl(sx - 1, sx + a, sy - 1, far ? P[1] : P[0]);
    } else {
      const outward = ((v === 0) === (s === 'R')) ? -1 : 1;
      if (r.tw >= 5) {
        // 大きな体の肩当ては、張り出して形の角を作る。
        const px = outward < 0 ? sx - 2 : sx;
        t.rect(px, sy - 1, a + 2, 4, P[1]);
        t.hl(px, px + a + 1, sy - 1, P[0]);
        t.hl(px, px + a + 1, sy + 2, P[2]);
      } else {
        const px = outward < 0 ? sx - 1 : sx;
        t.rect(px, sy, a + 1, 3, P[1]);
        t.hl(px, px + a, sy, P[0]);
      }
    }
  }
  const H = g.hand ?? g.skin;
  t.rect(hx, hy, a, a, far ? H[2] : H[1]);
}

function drawTorso(t: Buf, g: Garb, r: Rig, v: View, ys: number, hipY: number, ps: Pose): void {
  const tw = r.tw;
  if (g.bones) {
    // 肋骨の籠（間は暗く埋める）・背骨・腰の帯と腰布。
    const B = BONE, cage = 6;
    if (v !== 1) {
      for (let i = 0; i < cage; i++) {
        const y = ys + i, half = i === 0 ? tw : i >= cage - 2 ? tw - 1 : tw;
        for (let x = -half; x <= half - 1; x++) {
          let c: Col = i % 2 === 1 ? RIB_GAP : x === -half ? B[1] : x === half - 1 ? B[2] : B[1];
          if (i === 0) c = v === 0 ? (x === -half || x === half - 1 ? B[1] : B[0]) : B[1];
          t.p(x, y, c);
        }
      }
      if (v === 0) t.vl(-1, ys + 1, ys + cage - 2, B[0]); // 胸の骨
      else { t.vl(-1, ys + 1, ys + cage - 1, B[2]); t.p(-tw + 1, ys + 1, B[1]); t.p(tw - 2, ys + 1, B[2]); }
      for (let y = ys + cage; y < hipY - 1; y++) t.p(-1, y, (y - ys) % 2 ? B[1] : B[2]); // 背骨
    } else {
      for (let i = 0; i < cage; i++) {
        const y = ys + i, a = i === 0 ? -1 : i >= cage - 2 ? -1 : -2;
        for (let x = a; x <= 1; x++) t.p(x, y, x === 1 ? B[2] : i % 2 === 1 && x < 1 ? RIB_GAP : x === a ? B[0] : B[1]);
      }
      for (let y = ys + cage; y < hipY - 1; y++) t.p(1, y, (y - ys) % 2 ? B[1] : B[2]);
    }
    // 腰の帯と、前後に垂れた破れた腰布（骨盤を隠し、腰に暗い塊を作る）
    const R = SK_RAG, by = hipY - 1;
    if (v !== 1) {
      t.hl(-tw + 1, tw - 2, by, LEATHER[2]);
      for (let y = by + 1; y <= by + 5; y++) for (let x = -2; x <= 1; x++) {
        if (y >= by + 4 && hash(x, y, 41 + v) < 0.45) continue;
        t.p(x, y, x === -2 ? R[0] : x === 1 ? R[2] : R[1]);
      }
      if (v === 0) t.p(0, by, RUSTY[0]); // 留め金
    } else {
      t.hl(-2, 2, by, LEATHER[2]);
      for (let y = by + 1; y <= by + 4; y++) for (let x = -2; x <= 1; x++) {
        if (y >= by + 3 && hash(x, y, 43) < 0.45) continue;
        if (x === -1 && y > by + 1) continue; // 前と後ろの二枚の間
        t.p(x + ps.hem * (y - by > 2 ? 1 : 0), y, x <= -1 ? R[1] : R[2]);
      }
    }
    return;
  }
  const x0 = -tw, x1 = v === 1 ? tw - 2 : tw - 1;
  const long = g.robe ?? g.skirt;
  if (long) {
    // 長衣は足元まで、スカートはすねまで（脚と足が見える）。
    const bottom = g.robe ? -1 : r.tw >= 3 ? Math.round(hipY + (-1 - hipY) * 0.62) : -2;
    for (let y = hipY - 1; y <= bottom; y++) {
      const e = Math.floor((y - hipY + 3) / (g.robe ? 6 : 4)); // 長衣はまっすぐ垂れ、スカートは広がる
      const sway = v === 1 && y >= bottom - 1 ? ps.hem : 0;
      const a = x0 - e + sway, z = x1 + e + sway;
      for (let x = a; x <= z; x++) {
        if (g.torn && y === bottom && hash(x, y, 3) < 0.4) continue;
        let c = long[1];
        if (x === a) c = long[0];
        else if (x === z || y === bottom) c = long[2];
        else if ((x - a) % 3 === 2 && y > hipY) c = long[2];
        t.p(x, y, c);
      }
    }
  }
  const S = g.shirt;
  // 肩から腰へ絞る（大人の体）。大きな体ほど深く絞る。
  const waist = (y: number): number => (r.tw >= 3 && y - ys >= Math.ceil(r.torso / 2) && y < hipY ? Math.max(1, Math.floor(r.tw / 3)) : r.tw >= 5 && y - ys >= 3 && y < hipY ? 1 : 0);
  for (let y = ys; y < hipY; y++) {
    // 肩はなで肩に（上の一段を細く）、腰へ絞る。
    // 膨れた腹：胴の下半分が横（横向きでは前）へ張り出す。くびれは作らない。
    const bulge = g.belly ? Math.max(0, Math.round(g.belly * Math.sin(Math.PI * (0.5 + ((y - ys) / (hipY - ys) - 0.72) * 0.85)))) : 0; // いちばん張るのは腹（胴の下 3 割）
    const k = (g.belly ? 0 : waist(y)) - bulge + (r.tw >= 3 && v !== 1 && y === ys ? 1 : 0);
    // 横から見た曲がった背：上の三段を前へ出し、背中を丸く張り出させる。
    const hunch = v === 1 && r.stoop > 0 && y < ys + 3 ? r.stoop : 0;
    const a0 = x0 + k - hunch, a1 = x1 - (v === 1 ? (g.belly ? -Math.min(1, bulge) : 0) : k) + (hunch && y === ys + 1 ? 1 : 0);
    for (let x = a0; x <= a1; x++) {
      let c = S[1];
      if (x === a0) c = S[0];
      else if (x === a1) c = S[2];
      else if (g.quilt && (y - ys) % 2 === 1 && (x + y) % 2 === 0) c = S[2];
      t.p(x, y, c);
    }
  }
  if (!long && !g.plate && r.tw >= 3) {
    // 上着の裾：細い腰から腿の半ばへ広がる（腰のくびれが形になる）。
    for (let y = hipY; y <= hipY + 3; y++) {
      const e = Math.floor((y - hipY) / 2);
      const a0 = x0 - e, a1 = x1 + (v === 1 ? 0 : e);
      for (let x = a0; x <= a1; x++) {
        if (y === hipY + 3 && (x + (g.torn ? 1 : 0)) % 2 !== 0) continue;
        t.p(x, y, x === a0 ? S[0] : x >= a1 - 1 || y === hipY + 3 ? S[2] : S[1]);
      }
    }
  } else if (!long && !g.plate) t.hl(x0, x1, hipY, S[2]); // tunic hem over the hips
  if (g.plate) t.p(x0 + 1, ys + 1, S[0]);
  if (g.belt) {
    t.hl(x0, x1, hipY - 1, g.belt[1]);
    if (v === 0) t.p(-1, hipY - 1, g.belt === ROPE ? ROPE[0] : IRON[0]);
    if (g.belt === ROPE && v !== 3) t.vl(v === 1 ? x0 : -2, hipY, hipY + 2, ROPE[1]);
  }
  if (v === 0 && !g.plate && !g.robe && g.hat !== 'hood' && g.face !== 'zombie') t.hl(-1, 0, ys, g.skin[2]);
  if (g.apron) {
    // 前掛け：首紐と腰紐で留める。横と背面にも紐と結び目が見える。鍛冶屋のは膝まで。
    const A = g.apron, bot = hipY + (g.apronLong ? 6 : 2);
    if (v === 0) {
      for (let y = ys + 2; y <= bot; y++) for (let x = x0 + 1; x <= x1 - 1; x++) t.p(x, y, x === x0 + 1 ? A[0] : y === bot ? A[2] : A[1]);
      t.p(x0 + 1, ys + 1, A[1]);
      t.p(x1 - 1, ys + 1, A[1]);
    } else if (v === 1) {
      t.vl(x0, ys + 2, bot, A[1]);
      t.vl(x0 - 1, hipY - 1, bot, A[2]);
      t.line(x0, ys + 1, x0 + 2, ys - 1, A[2]); // 首紐
      t.hl(x0 + 1, x1, hipY - 1, A[2]); t.p(x1 + 1, hipY, A[1]); // 腰紐と結び目
    } else {
      t.line(x0 + 1, ys + 1, x1 - 1, hipY - 2, A[2]); t.line(x1 - 1, ys + 1, x0 + 1, hipY - 2, A[2]); // 背中で交差する紐
      t.hl(x0 + 1, x1 - 1, hipY - 1, A[1]);
      t.p(-1, hipY, A[2]); t.p(0, hipY + 1, A[2]); // 結び目と垂れ
    }
  }
  if (g.pouch) {
    // 腰の道具袋（右腰。正面からは画面の右、背面は左、横は後ろ腰）。
    const px = v === 0 ? x1 : v === 3 ? x0 - 1 : x1 - 1;
    t.rect(px, hipY - 1, 2, 3, LEATHER[1]); t.hl(px, px + 1, hipY - 1, LEATHER[0]); t.p(px + 1, hipY - 2, WOOD[0]); // 袋から覗く柄
  }
  if (g.capelet) {
    // 肩のケープ：肩を覆い、腕の付け根まで下りる。裾は前でわずかに短い。
    const C = g.capelet;
    for (let y = ys; y <= ys + 3; y++) {
      const e = y === ys ? 0 : 1;
      if (v === 1) {
        for (let x = x0 - 1; x <= x1 + 1; x++) if (!(y === ys + 3 && x < x0 + 1)) t.p(x, y, x === x0 - 1 ? C[0] : x === x1 + 1 ? C[2] : C[1]);
      } else {
        for (let x = x0 - e; x <= x1 + e; x++) {
          if (y === ys + 3 && v === 0 && x > x0 && x < x1) continue; // 前は短い
          t.p(x, y, x === x0 - e ? C[0] : x === x1 + e ? C[2] : y === ys ? C[0] : C[1]);
        }
      }
    }
  }
  if (g.herbs) {
    // 腰に吊った薬草の束：緑の葉と、縛った茎。
    const hx2 = v === 0 ? x0 : v === 3 ? x1 - 1 : x0;
    for (const [dx, dy, c] of [[0, 0, ROPE[1]], [0, 1, HERB_G[1]], [1, 1, HERB_G[0]], [0, 2, HERB_G[2]], [1, 2, HERB_G[1]], [1, 3, HERB_G[2]]] as [number, number, Col][]) t.p(hx2 + dx, hipY + dy, c);
  }
  if (g.coil) {
    // 腰に下げた縄の束（左腰）。
    const cx = v === 0 ? x1 : v === 3 ? x0 - 1 : x1 - 1;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 1], [2, 1], [0, 2], [1, 2]]) t.p(cx + dx, hipY + dy, ROPE[dy === 0 ? 0 : 1]);
  }
  if (g.tabard) {
    const T = g.tabard, Tr = g.trim ?? T;
    const tx0 = v === 1 ? x0 : x0 + 1, tx1 = v === 1 ? x1 - 1 : x1 - 1;
    for (let y = ys; y <= hipY + 2; y++) {
      const k = r.tw >= 5 ? waist(y) : 0;
      for (let x = tx0; x <= tx1; x++) {
        if (x < tx0 + k || (v !== 1 && x > tx1 - k)) continue;
        if (v === 1 && x > tx0 + 1 && y < hipY - 2) continue;
        if (y === hipY + 2 && (x + (g.torn ? 1 : 0)) % 2 === 0) continue;
        if (g.torn && hash(x, y, 11) < 0.14) continue;
        let c = T[1];
        if (x === tx0) c = T[0];
        else if (x === tx1) c = T[2];
        if (y === hipY + 1) c = Tr[2];
        t.p(x, y, c);
      }
    }
    if (g.belt) t.hl(tx0, tx1, hipY - 1, g.belt[1]);
    if (g.emblem && v === 0) {
      t.vl(-1, ys + 2, ys + 5, Tr[0]);
      t.vl(0, ys + 2, ys + 5, Tr[1]);
      t.hl(-2, 1, ys + 3, Tr[0]);
    }
    if (g.emblem && v === 3) t.hl(-1, 0, ys + 3, Tr[2]);
  }
  if (g.torn) {
    // 破れ目は胴の下半分と裾に寄せ、数を絞る（細かく散らすと迷彩のようなノイズになる）。
    for (let y = ys + Math.floor((hipY - ys) / 2); y < hipY; y++) {
      for (let x = x0; x <= x1; x++) {
        const hsh = hash(x, y, 5);
        if (hsh < 0.12) t.p(x, y, g.skin[2]);
        else if (hsh > 0.95) t.p(x, y, hex('#4a2620'));
      }
    }
    t.p(x0 + 1, ys + 2, hex('#4a2620')); // 胸の古い血の染み
  }
  if (g.symbol && v === 0) {
    t.vl(-1, ys + 2, ys + 5, GOLD[0]);
    t.hl(-2, 0, ys + 3, GOLD[1]);
    t.p(-1, ys + 1, ROPE[2]);
  }
  if (g.quiver && v === 0) t.line(x0 + 1, ys, x1 - 1, hipY - 2, LEATHER[2]);
  if (g.mantle) {
    // 外套：肩から膝へ広がり、裾は裂ける。正面は前が開き、横と背面は体を覆う。
    const M = g.mantle, hem = hipY + 4;
    const torn = (x: number, y: number) => y >= hem - 1 && hash(x, 0, 31) < (y - hem + 2) / 3;
    for (let y = ys; y <= hem; y++) {
      const e = y > hipY ? 1 : 0;
      if (v === 0) {
        if (y === ys) { t.hl(x0 - 1, x1 + 1, y, M[0]); continue; }
        for (const [x, c] of [[x0 - 1 - e, M[0]], [x0 - e, M[1]], [x1 + e, M[2]], [x1 + 1 + e, M[2]]] as [number, Col][]) if (!torn(x, y)) t.p(x, y, c);
      } else if (v === 3) {
        for (let x = x0 - 1 - e; x <= x1 + 1 + e; x++) if (!torn(x, y)) t.p(x, y, x === x0 - 1 - e ? M[0] : (x + 9) % 3 === 0 ? M[2] : M[1]);
      } else {
        if (!torn(x0, y)) t.p(x0, y, M[0]);
        for (let x = x1 - 1; x <= x1 + 1 + e; x++) if (!torn(x, y)) t.p(x, y, x === x1 + 1 + e ? M[2] : M[1]);
      }
    }
  }
}

function drawBackAcc(t: Buf, g: Garb, r: Rig, v: View, ys: number, hipY: number): void {
  const tw = r.tw;
  if (g.cape) {
    const C = g.cape, bottom = -2;
    if (v === 3) {
      for (let y = ys; y <= bottom; y++) {
        const e = Math.floor((y - ys) / 4);
        for (let x = -tw - e; x <= tw - 1 + e; x++) {
          // 裾は長さの違う裂け目になる
          const cut = Math.floor(hash(x, 0, 21) * 6);
          if (y > bottom - cut) continue;
          t.p(x, y, x === -tw - e ? C[0] : (x - tw) % 3 === 0 ? C[2] : C[1]);
        }
      }
    } else if (v === 1) {
      for (let y = ys; y <= bottom; y++) {
        const e = Math.floor((y - ys) / 4);
        for (let x = tw - 3; x <= tw - 1 + e; x++) {
          if (y > bottom - 3 && hash(x, 0, 22) < (y - bottom + 3) / 4) continue;
          t.p(x, y, x === tw - 1 + e ? C[2] : C[1]);
        }
      }
    } else {
      for (let y = ys + 1; y <= bottom; y++) {
        for (let x = -tw - 1; x <= tw; x++) {
          if (y > bottom - 3 && hash(x, 0, 23) < (y - bottom + 3) / 4) continue;
          t.p(x, y, C[2]);
        }
      }
    }
  }
  // 薬師の薬草籠（§26 G）。
  if (g.basket) {
    const W = STRAW, top = ys - 1, bot = ys + 4;
    if (v === 3) {
      for (let y = top; y <= bot; y++) for (let x = -tw + 1; x <= tw - 2; x++) t.p(x, y, (y + x) % 3 === 0 ? W[2] : W[1]);
      t.p(-1, top - 1, HERB_G[1]); t.p(1, top - 1, HERB_G[0]); t.p(0, top - 2, HERB_G[1]);
    } else if (v === 1) {
      for (let y = top; y <= bot; y++) for (let x = tw - 2; x <= tw; x++) t.p(x, y, x === tw ? W[2] : W[1]);
      t.p(tw - 1, top - 1, HERB_G[1]); t.p(tw, top - 2, HERB_G[0]);
    } else {
      t.p(-tw, top + 1, W[2]); t.p(tw - 1, top + 1, W[2]);
    }
  }
  // 行商人の背負子：木の枠に、布で包んだ荷を縄で縛って積む。荷は頭の後ろから覗く。
  if (g.pack) {
    const top = ys - 4, mid = ys + 1, bot = ys + 6;
    const bundle = (x0: number, x1: number) => {
      for (let y = top; y < mid; y++) for (let x = x0; x <= x1; x++) t.p(x, y, x === x0 || y === top ? LINEN[0] : x === x1 ? LINEN[2] : LINEN[1]);
      t.hl(x0, x1, top + 2, ROPE[2]); // 縄
    };
    if (v === 3) {
      bundle(-tw, tw - 1);
      for (let y = mid; y <= bot; y++) { t.p(-tw, y, WOOD[1]); t.p(tw - 1, y, WOOD[2]); }
      t.hl(-tw, tw - 1, mid + 2, WOOD[2]);
    } else if (v === 1) {
      bundle(tw - 2, tw + 1);
      for (let y = mid; y <= bot; y++) t.p(tw, y, WOOD[2]);
    } else {
      // 正面からは、頭の両脇から荷の肩がのぞく
      t.hl(-tw, -2, top + 1, LINEN[1]); t.hl(1, tw - 1, top + 1, LINEN[2]);
      t.hl(-tw, -2, top + 2, ROPE[2]); t.hl(1, tw - 1, top + 2, ROPE[2]);
    }
  }
  if (g.quiver) {
    const Q = LEATHER;
    if (v === 3) {
      t.thick(tw - 3, ys - 1, -tw + 2, hipY - 3, 2, Q[1]);
      t.p(tw - 3, ys - 2, LINEN[0]); t.p(tw - 2, ys - 3, LINEN[1]); t.p(tw - 4, ys - 2, LINEN[1]);
    } else if (v === 1) {
      t.thick(tw - 2, ys - 1, tw - 1, ys + 5, 2, Q[2]);
      t.p(tw - 2, ys - 2, LINEN[0]); t.p(tw - 1, ys - 3, LINEN[1]);
    } else {
      t.p(-tw + 1, ys - 1, LINEN[0]); t.p(-tw, ys - 2, LINEN[1]);
    }
  }
}

function drawHead(t: Buf, g: Garb, r: Rig, v: View, hx: number, yh: number, ys: number): void {
  const H = r.head, hw = r.hw;
  const small = hw <= 2;
  const x0 = hx - hw, x1 = v === 1 && !small ? hx + hw - 2 : hx + hw - 1;
  const yb = yh + H - 1, eyeY = yh + Math.floor(H / 2);
  const corner = (x: number, y: number) => (x === x0 || x === x1) && (y === yh || y === yb);
  if (g.face === 'helm') { drawHelm(t, g, r, v, hx, x0, x1, yh, yb, eyeY); return; }
  if (g.face === 'skull') { drawSkull(t, g, v, hx, x0, x1, yh, yb, eyeY); return; }
  const S = g.skin;
  for (let y = yh; y <= yb; y++) {
    for (let x = x0; x <= x1; x++) {
      if (corner(x, y)) continue;
      t.p(x, y, x === x1 || (y === yb && v === 0) ? S[2] : S[1]);
    }
  }
  const zombie = g.face === 'zombie';
  const eyes = (shade: boolean) => {
    const ec = zombie ? ZEYE : EYE;
    if (v === 0 && small) {
      // 小さな顔は目を描かず、鼻筋の陰だけ（屍者は光る目）。
      if (zombie) { t.p(hx - 1, eyeY, ec); t.p(hx, eyeY, S[3]); t.p(hx, eyeY + 1, S[3]); } // 片目だけ淡く光り、もう片方は暗い眼窩
      else t.p(hx, eyeY + 1, S[2]);
    } else if (v === 0) {
      t.p(hx - 2, eyeY, ec); t.p(hx + 1, eyeY, ec);
      if (zombie) { t.hl(hx - 1, hx, eyeY + 2, EYE); t.p(hx - 2, eyeY + 1, S[3]); t.p(hx + 1, eyeY + 1, S[3]); }
    } else if (v === 1) {
      t.p(x0 + 1, eyeY, ec);
      if (!shade && g.hat !== 'hood' && g.hat !== 'cowl') t.p(x0 - 1, eyeY + 1, S[1]); // 鼻（頭巾の中では描かない）
      if (zombie) t.p(x0, eyeY + 2, EYE);
    }
  };
  eyes(false);
  if (v === 1 && g.hat !== 'hood' && g.hat !== 'cowl') t.p(x1 - 2, eyeY, S[2]); // ear
  const Hr = g.hair;
  if (Hr && g.hat !== 'hood' && g.hat !== 'cowl') {
    const style = g.hairStyle;
    const put = (x: number, y: number, c?: Col) => {
      if (y <= yb && corner(x, y)) return;
      if (zombie && hash(x, y, 7) < 0.4) return;
      t.p(x, y, c ?? Hr[1]);
    };
    if (v === 0) {
      if (style !== 'bald') {
        for (let x = x0; x <= x1; x++) { put(x, yh, x < hx ? Hr[0] : Hr[1]); put(x, yh + 1); }
        put(x0, yh + 2); put(x1, yh + 2, Hr[2]);
        if (!small) for (let x = x0 + 1; x < hx; x++) put(x, yh + 2);
      } else {
        for (let y = yh + 2; y <= yh + 4; y++) { put(x0, y); put(x1, y, Hr[2]); }
      }
      if (style === 'long') {
        for (let y = yh + 2; y <= yb + 2; y++) { put(x0, y); put(x1, y, Hr[2]); }
        for (let y = yb + 1; y <= yb + 2; y++) { put(x0 + 1, y); put(x1 - 1, y, Hr[2]); }
        // 肩へ流れる髪：頭の外側にも垂らして形を作る。
        if (small) for (let y = yh + 1; y <= yb + 4; y++) { t.p(x0 - 1, y, y < yb + 4 ? Hr[0] : Hr[1]); if (y > yh + 2) t.p(x1 + 1, y, Hr[2]); }
      }
      if (style === 'bun') { t.p(hx - 1, yh - 1, Hr[0]); t.p(hx, yh - 1, Hr[1]); }
      if (g.beard) for (let y = eyeY + 2; y <= yb + 1; y++) for (let x = x0 + 1; x <= x1 - 1; x++) if (!(y === yb + 1 && (x === x0 + 1 || x === x1 - 1))) put(x, y, y === eyeY + 2 && (x === hx - 1 || x === hx) ? S[2] : Hr[1]);
    } else if (v === 1) {
      if (style !== 'bald') {
        for (let x = x0; x <= x1; x++) { put(x, yh, x < hx ? Hr[0] : Hr[1]); put(x, yh + 1); }
        for (let y = yh + 2; y <= yb - 2; y++) for (let x = x1 - 2; x <= x1; x++) put(x, y, x === x1 ? Hr[2] : Hr[1]);
        put(x0 + 1, yh + 2); put(x0 + 2, yh + 2);
        t.p(x1 - 3, eyeY, S[2]);
      } else {
        for (let y = yh + 2; y <= yh + 4; y++) { put(x1 - 1, y); put(x1, y, Hr[2]); }
      }
      if (style === 'long') for (let y = yb - 2; y <= yb + 3; y++) { put(x1 - 1, y); put(x1, y, Hr[2]); if (y < yb + 2) put(x1 - 2, y); }
      if (style === 'bun') { t.p(x1 + 1, yh + 2, Hr[1]); t.p(x1 + 1, yh + 3, Hr[2]); }
      if (g.beard) for (let y = eyeY + 2; y <= yb + 1; y++) for (let x = x0; x <= x0 + 3; x++) put(x, y);
    } else {
      if (style !== 'bald') {
        for (let y = yh; y <= yb - 1; y++) for (let x = x0; x <= x1; x++) put(x, y, y === yh && x < hx ? Hr[0] : x === x1 ? Hr[2] : Hr[1]);
      } else {
        for (let y = yh + 3; y <= yh + 5; y++) for (let x = x0; x <= x1; x++) put(x, y);
      }
      if (style === 'long') for (let y = yb; y <= yb + 3; y++) for (let x = x0 + 1; x <= x1 - 1; x++) put(x, y, x === x1 - 1 ? Hr[2] : Hr[1]);
      if (style === 'bun') { t.p(hx - 1, yh + 2, Hr[0]); t.p(hx, yh + 2, Hr[0]); t.p(hx - 1, yh + 3, Hr[1]); t.p(hx, yh + 3, Hr[1]); }
    }
  }
  switch (g.hat) {
    case 'straw': {
      const T = STRAW;
      for (let y = yh - 1; y <= yh + 1; y++) for (let x = x0 + 1; x <= x1 - 1; x++) t.p(x, y, y === yh + 1 ? T[2] : x === x0 + 1 || y === yh - 1 ? T[0] : T[1]);
      t.hl(x0 - 2, x1 + 2, yh + 2, T[1]);
      t.p(x0 - 2, yh + 2, T[0]);
      if (v === 0) t.hl(x0, x1, yh + 3, S[2]);
      if (v === 1) for (let x = x0; x <= x0 + 2; x++) t.p(x, yh + 3, S[2]);
      break;
    }
    case 'scarf': {
      // 三角巾（薬師）：頭の上を包み、後ろへ三角に垂れる。正面は額の上に縁。
      const C = g.hatR ?? SCARF;
      for (let y = yh - 1; y <= yh + 1; y++) for (let x = x0; x <= x1; x++) {
        if (y === yh - 1 && (x === x0 || x === x1)) continue;
        t.p(x, y, y === yh - 1 || x === x0 ? C[0] : x === x1 ? C[2] : C[1]);
      }
      if (v === 0) t.hl(x0, x1, yh + 1, C[2]);
      else if (v === 1) { t.p(x1 + 1, yh + 1, C[1]); t.p(x1 + 1, yh + 2, C[2]); t.p(x1 + 2, yh + 3, C[2]); }
      else { t.hl(x0, x1, yh + 2, C[1]); t.hl(hx - 1, hx, yh + 3, C[2]); t.p(hx - 1, yh + 4, C[2]); }
      break;
    }
    case 'brim': {
      // 平たいつばの旅の帽子（行商人）：低く平たい山と、暗い広いつば。
      const C = g.hatR ?? TRAVEL_HOOD;
      t.hl(x0, x1, yh - 1, C[0]);
      t.hl(x0, x1, yh, C[1]);
      t.hl(x0 - 2, x1 + 2, yh + 1, C[2]);
      t.p(x0 - 2, yh + 1, C[1]);
      if (v === 0) t.hl(x0, x1, yh + 2, S[3]); // つばの影
      break;
    }
    case 'cap': {
      // 布の頭巾（大工）：頭の上を覆い、耳の脇まで下りる明るい布。
      const C = g.hatR ?? LINEN;
      for (let y = yh - 1; y <= yh + 1; y++) for (let x = x0; x <= x1; x++) {
        if (y === yh - 1 && (x === x0 || x === x1)) continue;
        t.p(x, y, y === yh - 1 || x === x0 ? C[0] : x === x1 ? C[2] : C[1]);
      }
      if (v === 0) { t.p(x0, yh + 2, C[1]); t.p(x1, yh + 2, C[2]); }
      else if (v === 1) { t.p(x1, yh + 2, C[2]); t.p(x1 - 1, yh + 2, C[1]); }
      else t.hl(x0, x1, yh + 2, C[2]);
      break;
    }
    case 'kettle': {
      const I = IRON;
      for (let y = yh - 1; y <= yh + 1; y++) for (let x = x0; x <= x1; x++) {
        if (y === yh - 1 && (x === x0 || x === x1)) continue;
        t.p(x, y, x === x0 || y === yh - 1 ? I[0] : x === x1 ? I[2] : I[1]);
      }
      if (v === 1) t.hl(x0 - 2, x1 + 1, yh + 2, I[2]);
      else t.hl(x0 - 1, x1 + 1, yh + 2, I[2]);
      if (v !== 3) t.p(hx - 1, yh - 1, I[0]);
      break;
    }
    case 'hood': case 'cowl': {
      const Hd = g.hatR ?? HOOD, cowl = g.hat === 'cowl';
      if (v === 0) {
        for (let y = yh - 1; y <= yb; y++) for (let x = x0; x <= x1; x++) {
          if (y === yh - 1 && (x === x0 || x === x1)) continue;
          // 顔の窓：小さな頭は左右 1 ドットずつだけ頭巾で縁取る。
          const face = y >= yh + 2 && (small ? x >= x0 + 1 && x <= x1 - 1 : x >= x0 + 2 && x <= x1 - 2);
          if (face) { if (cowl) t.p(x, y, y === yh + 2 ? S[3] : S[2]); continue; }
          t.p(x, y, x === x0 ? Hd[0] : x === x1 ? Hd[2] : Hd[1]);
        }
        if (!cowl) t.p(hx - 1, yh - 2, Hd[1]);
        if (cowl && !small) { t.p(hx - 2, eyeY, EYE); t.p(hx + 1, eyeY, EYE); }
        t.hl(-r.tw - 1, r.tw, ys, Hd[1]);
        t.hl(-r.tw, r.tw - 1, ys + 1, Hd[2]);
      } else if (v === 1) {
        for (let y = yh - 1; y <= yb; y++) for (let x = x0; x <= x1 + 1; x++) {
          if (y === yh - 1 && (x === x0 || x === x1 + 1)) continue;
          const face = y >= yh + 2 && x <= x0 + (small ? 1 : 2);
          if (face) { if (cowl) t.p(x, y, y === yh + 2 ? S[3] : S[2]); continue; }
          t.p(x, y, x === x1 + 1 ? Hd[2] : y === yh - 1 ? Hd[0] : Hd[1]);
        }
        if (cowl) t.p(x0 + 1, eyeY, EYE);
        if (!cowl) { t.p(x1 + 2, yh, Hd[2]); t.p(x1 + 2, yh + 1, Hd[2]); }
        t.hl(-r.tw + 1, r.tw - 1, ys, Hd[1]);
        t.hl(-r.tw + 1, r.tw - 1, ys + 1, Hd[2]);
      } else {
        for (let y = yh - 1; y <= yb; y++) for (let x = x0; x <= x1; x++) {
          if (y === yh - 1 && (x === x0 || x === x1)) continue;
          t.p(x, y, x === x0 ? Hd[0] : x === x1 ? Hd[2] : Hd[1]);
        }
        if (!cowl) { t.p(hx - 1, yh - 2, Hd[1]); t.vl(hx - 1, yb, ys + 3, Hd[2]); }
        t.hl(-r.tw - 1, r.tw, ys, Hd[1]);
        t.hl(-r.tw, r.tw - 1, ys + 1, Hd[2]);
      }
      break;
    }
    default: break;
  }
}

function drawHelm(t: Buf, g: Garb, r: Rig, v: View, hx: number, x0: number, x1: number, yh: number, yb: number, eyeY: number): void {
  const I = g.shirt;
  const top = yh - 1;
  for (let y = top; y <= yb; y++) {
    for (let x = x0; x <= x1; x++) {
      if (y === top && (x === x0 || x === x1)) continue;
      let c = I[1];
      if (x === x0 || y === top) c = I[0];
      else if (x === x1 || y === yb) c = I[2];
      t.p(x, y, c);
    }
  }
  const sy = eyeY - 1;
  if (v === 0) {
    t.vl(hx - 1, top, sy - 1, I[0]);
    t.hl(x0 + 1, x1 - 1, sy, SLIT);
    t.p(hx - 1, sy, I[2]);
    t.p(hx - 3, sy + 2, SLIT); t.p(hx + 2, sy + 2, SLIT);
    if (r.head > 8) { t.p(hx - 3, sy + 4, SLIT); t.p(hx + 2, sy + 4, SLIT); t.hl(x0 + 1, x1 - 1, sy + 1, I[2]); }
    if (g.eye) { t.p(hx - 2, sy, g.eye); t.p(hx + 1, sy, g.eye); }
  } else if (v === 1) {
    t.hl(x0, x0 + 3, sy, SLIT);
    t.p(x0 + 1, sy + 2, SLIT);
    t.p(x1 - 1, sy + 1, I[0]);
    t.vl(hx - 1, top, sy - 1, I[0]);
    if (g.eye) t.p(x0 + 1, sy, g.eye);
  } else {
    t.vl(hx - 1, top, yb - 1, I[0]);
    t.p(x0 + 1, sy + 1, I[0]); t.p(x1 - 1, sy + 1, I[0]);
  }
  if (g.hat === 'horned') {
    const Hn = HORN;
    const horn = (bx: number, dir: number, c: Ramp) => {
      const pts: [number, number][] = [[0, 1], [1, 0], [2, -1], [2, -2], [2, -3], [1, -4], [1, -5]];
      pts.forEach(([dx, dy], i) => {
        t.p(bx + dx * dir, yh + dy, i > 4 ? c[0] : c[1]);
        if (i < 3) t.p(bx + dx * dir, yh + dy + 1, c[2]);
      });
    };
    if (v === 1) horn(x1 - 1, 1, Hn);
    else { horn(x0, -1, Hn); horn(x1, 1, Hn); }
  }
}

function drawSkull(t: Buf, g: Garb, v: View, hx: number, x0: number, x1: number, yh: number, yb: number, _eyeY: number): void {
  const B = BONE;
  // 頭蓋：上 2 段は兜に隠れ、目の穴・鼻の穴・歯の 3 段が見える。顎は一回り細い。
  for (let y = yh; y <= yb; y++) {
    for (let x = x0; x <= x1; x++) {
      if (y === yb && (x === x0 || x === x1)) continue;
      if (v === 1 && y === yb && x === x1 - 1) continue;
      t.p(x, y, x === x0 ? B[0] : x === x1 ? B[2] : B[1]);
    }
  }
  const ey = yh + 2;
  if (v === 0) {
    t.p(hx - 2, ey, g.eye ?? SLIT); t.p(hx + 1, ey, g.eye ?? SLIT);
    t.p(hx, ey + 1, SLIT);
    t.p(hx - 1, yb, SLIT); t.p(hx + 1 - 1, yb, B[2]);
  } else if (v === 1) {
    t.p(x0 + 1, ey, g.eye ?? SLIT);
    t.p(x0, ey + 1, SLIT);
    t.p(x0 + 1, yb, SLIT);
    t.p(x1, ey + 1, B[3]);
  } else {
    t.vl(hx - 1, ey, yb - 1, B[2]);
  }
  // 錆びた鉄の円錐の兜：先が尖り、前には鼻当て。縁は張り出さない（帽子に見えないように）。
  const I = IRON_D, rim = yh + 1;
  if (v === 1) {
    t.p(hx, yh - 2, I[1]);
    t.hl(hx - 1, hx + 1, yh - 1, I[1]); t.p(hx - 1, yh - 1, I[0]);
    t.hl(x0, x1, yh, I[1]); t.p(x0, yh, I[0]); t.p(x1, yh, I[2]);
    t.hl(x0, x1, rim, I[2]); t.p(x0 - 1, rim, I[2]);
    t.p(x0 - 1, rim + 1, I[2]); // 鼻当て
    t.p(hx + 1, rim, RUSTY[2]);
  } else {
    t.p(hx - 1, yh - 2, I[v === 0 ? 0 : 1]);
    t.hl(hx - 2, hx, yh - 1, I[1]); t.p(hx - 2, yh - 1, I[0]);
    t.hl(x0, x1, yh, I[1]); t.p(x0, yh, I[0]); t.p(x1, yh, I[2]);
    t.hl(x0, x1, rim, I[2]);
    t.p(x1, rim, RUSTY[2]);
    if (v === 0) { t.p(hx - 1, rim, I[0]); t.p(hx - 1, rim + 1, I[2]); }
  }
}

function drawItem(t: Buf, kind: ItemKind, gx: number, gy: number, ang: number, v: View, st: ArmSt, ps: Pose): [number, number] | null {
  const rad = (ang * Math.PI) / 180, dx = Math.cos(rad), dy = Math.sin(rad);
  let px = -dy, py = dx;
  if (py < -0.01 || (Math.abs(py) <= 0.01 && px > 0)) { px = -px; py = -py; }
  const at = (s: number, o = 0): [number, number] => [Math.round(gx + dx * s + px * o), Math.round(gy + dy * s + py * o)];
  const seg = (s0: number, s1: number, c: Col, o = 0) => { const [a, b] = at(s0, o), [c2, d] = at(s1, o); t.line(a, b, c2, d, c); };
  const dot = (s: number, o: number, c: Col) => { const [x, y] = at(s, o); t.p(x, y, c); };
  switch (kind) {
    case 'sword': case 'rsword': {
      const rust = kind === 'rsword';
      const Bl = rust ? IRON : STEEL, L = rust ? 8 : 9; // 錆びた剣も刃は鉄の灰色（腕の骨と茶色で溶けないように）、錆は点で
      seg(-2, -1, LEATHER[2]);
      dot(-3, 0, rust ? RUSTY[2] : GOLD[1]);
      for (let o = rust ? -1 : -2; o <= (rust ? 1 : 2); o++) dot(1, o, rust ? RUSTY[2] : IRON[1]);
      seg(2, L, Bl[1]);
      seg(2, Math.floor(L / 2), Bl[0]);
      dot(L + 1, 0, rust ? Bl[2] : Bl[0]);
      if (rust) { dot(4, 0, RUSTY[1]); dot(7, 0, RUSTY[2]); dot(L + 1, 0, RUSTY[2]); }
      return null;
    }
    case 'greatblade': {
      seg(-4, 0, LEATHER[2]);
      dot(-5, 0, HORN[1]);
      for (let o = -3; o <= 3; o++) dot(1, o, LORD[o === 0 ? 0 : 1]);
      { const [a0, b0] = at(2), [a1, b1] = at(17); t.thick(a0, b0, a1, b1, 2, STEEL[3]); }
      seg(2, 17, STEEL[2], 0);
      seg(2, 12, STEEL[1], 0);
      dot(18, 0, STEEL[2]);
      dot(9, 1, RUSTY[2]); dot(14, 0, RUSTY[1]); dot(6, 1, RUSTY[3]);
      return null;
    }
    case 'hoe':
      seg(-5, 8, WOOD[1]);
      dot(8, 1, IRON[1]); dot(8, 2, IRON[1]); dot(7, 2, IRON[2]); dot(8, 3, IRON[0]);
      return null;
    case 'banner': {
      // 軍旗：長い竿の先に横木、破れた旗が後ろへなびく（歩くとはためく）。骸骨兵より高く突き出る。
      seg(-6, 28, WOOD[2]);
      seg(-6, 28, WOOD[2], 1);
      const [tx, ty] = at(28, 0);
      t.p(tx, ty - 1, RUSTY[1]); // 竿の先の金具
      const back = v === 1 ? 1 : v === 0 ? -1 : 1; // 旗がなびく向き（横向きは後ろ＝右）
      const W = v === 1 ? 8 : 6, H = 8;
      t.hl(tx, tx + back * (W + 1), ty, WOOD[1]); // 横木
      for (let i = 1; i <= W; i++) {
        const wave = Math.round(Math.sin(i * 0.9 + ps.hem * 1.3) * 0.8);
        const len = H - (hash(i, 0, 91) < 0.35 ? 2 + Math.floor(hash(i, 1, 91) * 3) : 0); // 破れて長さが不揃い
        for (let j = 1; j <= len; j++) {
          const c = j === len ? BANNER_RAG[2] : i === 1 ? BANNER_RAG[0] : (i + j) % 4 === 0 ? BANNER_RAG[2] : BANNER_RAG[1];
          t.p(tx + back * i, ty + j + wave, c);
        }
      }
      // 色の抜けた紋（何の軍だったかも分からない）
      t.p(tx + back * 3, ty + 3, BANNER_MARK); t.p(tx + back * 3, ty + 4, BANNER_MARK); t.p(tx + back * 4, ty + 3, BANNER_MARK);
      return null;
    }
    case 'stick':
      // 杖：服に埋もれないよう明るい木の色、頭に握りのこぶ。
      seg(-7, 3, WOOD[1]);
      dot(3, 0, WOOD[0]); dot(4, 0, WOOD[0]);
      return null;
    case 'spade':
      seg(-5, 6, WOOD[1]);
      for (let s = 7; s <= 9; s++) for (let o = -1; o <= 1; o++) dot(s, o, o === -1 ? IRON[0] : IRON[1]);
      dot(10, 0, IRON[2]);
      return null;
    case 'sickle':
      // 鎌：短い柄と、大きな三日月の刃（内側が研いだ明るい刃）。
      seg(-1, 2, WOOD[1]);
      dot(3, 0, IRON[1]); dot(4, 0, IRON[1]); dot(5, 1, IRON[1]); dot(6, 2, IRON[2]); dot(6, 3, IRON[2]); dot(5, 4, IRON[2]);
      dot(4, 1, STEEL[0]); dot(5, 2, STEEL[0]); dot(5, 3, STEEL[1]);
      return null;
    case 'bell': {
      // 手鐘：柄だけを傾け、鐘はいつも口を下にまっすぐ描く（傾けるとドットが崩れるため）。
      seg(-1, 2, WOOD[1]);
      const [bx, by] = at(3);
      t.p(bx, by, BRONZE[1]);
      t.hl(bx - 1, bx + 1, by + 1, BRONZE[1]); t.p(bx - 1, by + 1, BRONZE[0]);
      t.hl(bx - 1, bx + 1, by + 2, BRONZE[1]); t.p(bx - 1, by + 2, BRONZE[0]); t.p(bx + 1, by + 2, BRONZE[2]);
      t.hl(bx - 2, bx + 2, by + 3, BRONZE[0]); t.p(bx + 2, by + 3, BRONZE[2]);
      t.p(bx, by + 4, IRON_D[1]); // 舌
      return null;
    }
    case 'censer': {
      // 鎖で吊った香炉：鎖だけを傾け、炉はまっすぐ吊るす。火の点がのぞき、煙が立ちのぼる。
      seg(-1, 3, IRON_D[1]);
      const [sx, sy] = at(4);
      t.hl(sx - 1, sx + 1, sy, BRONZE[0]);
      t.hl(sx - 1, sx + 1, sy + 1, BRONZE[1]); t.p(sx + 1, sy + 1, BRONZE[2]);
      t.p(sx, sy + 2, BRONZE[2]);
      t.p(sx, sy, EMBER);
      const smoke = withA(hex('#c8c4b8'), 150);
      t.p(sx + 1, sy - 2, smoke); t.p(sx, sy - 3, withA(smoke, 120)); t.p(sx + 1, sy - 4, withA(smoke, 90)); t.p(sx + 2, sy - 5, withA(smoke, 60));
      return null;
    }
    case 'axe':
      seg(-2, 7, WOOD[1]);
      for (let s = 5; s <= 7; s++) { dot(s, 1, IRON[1]); dot(s, 2, s === 5 ? IRON[2] : IRON[1]); dot(s, 3, STEEL[0]); }
      dot(7, -1, IRON[2]);
      return null;
    case 'hammer':
      // 槌：柄の先に、両側へ張り出した鉄の頭。
      seg(-1, 5, WOOD[1]);
      for (let s = 5; s <= 7; s++) for (let o = -2; o <= 1; o++) dot(s, o, s === 5 ? IRON[0] : o === 1 ? IRON[2] : IRON[1]);
      return null;
    case 'tongs':
      seg(-1, 6, IRON_D[1]);
      seg(1, 6, IRON_D[2], 1);
      dot(7, 0, HOT); dot(7, 1, HOT);
      return null;
    case 'spear':
      seg(-8, 10, WOOD[1]);
      seg(11, 12, STEEL[1]);
      dot(13, 0, STEEL[0]);
      dot(11, 1, STEEL[2]); dot(11, -1, STEEL[2]);
      return null;
    case 'torch': {
      seg(-1, 3, WOOD[2]);
      dot(4, 0, LEATHER[1]);
      const [fx, fy] = at(4);
      return [fx, fy - 1];
    }
    case 'bow': {
      const bul = dx >= -0.01 ? 1 : -1, ext = 5;
      for (let j = -ext; j <= ext; j++) {
        const x = gx + bul * Math.round(2 * (1 - (j * j) / (ext * ext)));
        t.p(x, gy + j, Math.abs(j) > 3 ? WOOD[2] : WOOD[1]);
      }
      if (ps.drawn) {
        const pxs = gx - bul * 3;
        t.line(gx, gy - ext, pxs, gy, STRING);
        t.line(gx, gy + ext, pxs, gy, STRING);
        t.hl(pxs, gx + bul * 3, gy, WOOD[0]);
        t.p(gx + bul * 4, gy, STEEL[0]);
      } else {
        t.vl(gx, gy - ext + 1, gy + ext - 1, STRING);
      }
      return null;
    }
    case 'heater': case 'round':
      drawShield(t, kind, v, st, gx, gy);
      return null;
  }
  return null;
}

function drawShield(t: Buf, kind: 'heater' | 'round', v: View, st: ArmSt, gx: number, gy: number): void {
  let cx = gx, cy = gy - 1, mode: 'face' | 'back' | 'narrow' = 'face';
  if (v === 0) cx = gx + (st === 'block' ? 0 : 1);
  else if (v === 3) mode = 'back';
  else if (st === 'block') { mode = 'narrow'; cx = gx - 1; }
  if (kind === 'heater') {
    const rows: [number, number][] = [[0, 5], [0, 5], [0, 5], [0, 5], [0, 5], [0, 5], [1, 4], [2, 3]];
    const narrowRows: [number, number][] = [[0, 2], [0, 2], [0, 2], [0, 2], [0, 2], [0, 2], [0, 1], [1, 1]];
    const R = mode === 'narrow' ? narrowRows : rows;
    const ox = cx - (mode === 'narrow' ? 1 : 3), oy = cy - 4;
    R.forEach(([a, b], j) => {
      for (let i = a; i <= b; i++) {
        let c: Col;
        const rim = j === 0 || i === a || i === b || j === R.length - 1;
        if (mode === 'back') c = rim ? IRON[2] : j === 2 || j === 5 ? LEATHER[2] : WOOD[i % 2 ? 1 : 2];
        else if (mode === 'narrow') c = i === 0 ? IRON[0] : rim ? IRON[2] : TABARD[i === 1 ? 1 : 2];
        else if (rim) c = j === 0 || i === a ? IRON[0] : IRON[2];
        else c = i <= 2 ? TABARD[i === 1 ? 0 : 1] : GOLD[2];
        t.p(ox + i, oy + j, c);
      }
    });
    if (mode === 'face') { t.p(ox + 2, oy + 3, TABARD[3]); t.p(ox + 3, oy + 4, TABARD[3]); t.p(ox + 4, oy + 2, GOLD[1]); }
    return;
  }
  // battered round shield
  if (mode === 'narrow') {
    t.ell(cx + 0.5, cy + 0.5, 1.6, 3.6, (x) => (x <= cx - 1 ? IRON[1] : WOOD[2]));
    return;
  }
  t.ell(cx + 0.5, cy + 0.5, 3.6, 3.6, (x, y, u, w) => {
    const d = Math.sqrt(u * u + w * w);
    if (d > 0.74) return IRON[2];
    if (mode === 'back') return y === cy - 1 || y === cy + 1 ? LEATHER[2] : WOOD[2];
    if (x === cx && y === cy) return IRON[0];
    return (x - cx + 8) % 2 ? WOOD[1] : WOOD[2];
  });
  t.clr(cx + 3, cy - 2); t.clr(cx + 2, cy - 3); t.clr(cx + 3, cy - 3); t.clr(cx + 2, cy - 2);
  if (mode === 'face') t.p(cx - 1, cy + 1, WOOD[3]);
}

function drawFlame(b: Buf, x: number, y: number, phase: number): void {
  const p = wrap(phase, 4);
  const hgt = [4, 5, 4, 6][p], sw = [0, 1, 0, -1][p];
  b.ell(x + 0.5, y - 1, 3, 3, withA(FL[1], 40));
  for (let j = 0; j < hgt; j++) {
    const tt = j / hgt, off = Math.round(sw * tt);
    const wd = j < hgt - 2 ? 1 : 0;
    for (let i = -wd; i <= wd; i++) {
      let c = FL[1];
      if (tt >= 0.7) c = FL[3];
      else if (Math.abs(i) === wd && wd > 0) c = FL[2];
      else if (tt < 0.4) c = FL[0];
      b.p(x + i + off, y - j, c);
    }
  }
  if (p === 1 || p === 3) b.p(x + (p === 1 ? 2 : -2), y - hgt - 1, FL[2]);
}

function drawArc(b: Buf, v: View, r: Rig, c: Col): void {
  const k = r.k, total = r.leg + r.torso;
  let cx = 0, cy: number, rx: number, ry: number, a0: number, a1: number;
  if (v === 0) { cy = -total * 0.5; rx = 12 * k; ry = 7 * k; a0 = 15; a1 = 165; }
  else if (v === 3) { cy = -total * 1.55; rx = 11 * k; ry = 4 * k; a0 = 200; a1 = 340; }
  else { cx = -2 * k; cy = -total * 0.7; rx = 10 * k; ry = 9 * k; a0 = 95; a1 = 265; }
  const acc = new Map<string, number>();
  for (let i = 0; i <= 120; i++) {
    const tt = i / 120, an = ((a0 + (a1 - a0) * tt) * Math.PI) / 180;
    const env = Math.pow(Math.sin(Math.PI * tt), 0.6);
    for (let d = 0; d < 3; d++) {
      const x = Math.round(cx + Math.cos(an) * (rx - d)), y = Math.round(cy + Math.sin(an) * (ry - d));
      const al = env * [235, 150, 70][d], key = x + ',' + y;
      if ((acc.get(key) ?? 0) < al) acc.set(key, al);
    }
  }
  for (const [key, al] of acc) {
    const [x, y] = key.split(',').map(Number);
    b.p(x, y, withA(c, al));
  }
}

/** Render a figure standing (front view) and lay it on the ground, head left (or right). */
export function lieDown(b: Buf, drawStanding: (s: Buf) => void, headRight: boolean): void {
  const s = b.like();
  drawStanding(s);
  let minX = s.w, maxX = -1, minY = s.h, maxY = -1;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.aRaw(x, y) > 0) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (maxX < 0) return;
  const Lw = maxY - minY + 1, Lh = maxX - minX + 1;
  const bx = b.ox - Math.floor(Lw / 2), by = b.oy - Lh + 1;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const i = (y * s.w + x) * 4;
    if (s.d[i + 3] === 0) continue;
    let nx = y - minY;
    const ny = maxX - x;
    if (headRight) nx = Lw - 1 - nx;
    b.setRaw(bx + nx, by + ny, [s.d[i], s.d[i + 1], s.d[i + 2], s.d[i + 3]]);
  }
}

// ---------------------------------------------------------------------------------------------
// Knight
// ---------------------------------------------------------------------------------------------

const KW = 56, KH = 60, KAX = 28, KAY = 52;

function knightPose(off: 'shield' | 'torch', v: View, pose: KnightPose, f: number, flame: number): Pose {
  const ps = basePose();
  ps.itemR = 'sword';
  ps.itemL = off === 'shield' ? 'heater' : 'torch';
  ps.L = off === 'torch' ? 'torch' : 'hang';
  ps.flame = flame;
  switch (pose) {
    case 'idle': ps.headDy = f; break;
    case 'walk': walkCycle(ps, v, f); break;
    case 'attack':
      ps.R = (['raise', 'strike', 'follow'] as const)[f];
      if (f === 0) { ps.headDx = v === 1 ? 1 : 0; }
      if (f === 1) { ps.arc = ARC_KNIGHT; ps.crouch = 1; if (v === 1) { ps.headDx = -1; ps.stride = [-2, 2]; } }
      if (f === 2 && v === 1) ps.stride = [-1, 1];
      break;
    case 'block':
      ps.crouch = 1;
      if (off === 'shield') ps.L = 'block';
      else ps.R = 'guard';
      if (v === 1) ps.stride = [-1, 1];
      break;
    case 'hurt':
      ps.R = 'out';
      if (off === 'shield') ps.L = 'out';
      ps.headDx = v === 1 ? 1 : 0;
      ps.headDy = v === 1 ? 0 : -1;
      ps.crouch = 1;
      break;
    default: break;
  }
  return ps;
}

const MAIL = ramp('#5d636d', 0.3, 0.36);
const PLATE = ramp('#8b9098', 0.38, 0.4);

/** 決まった色だけを塗り替える。 */
function recolor(b: Buf, map: [Col, Col][], dither?: (x: number, y: number) => boolean, ditherMap?: [Col, Col][]): void {
  const d = b.d;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const o = (y * b.w + x) * 4;
      if (d[o + 3] === 0) continue;
      const use = dither && ditherMap && dither(x, y) ? ditherMap : map;
      for (const [from, to] of use) {
        if (d[o] === from[0] && d[o + 1] === from[1] && d[o + 2] === from[2]) {
          d[o] = to[0]; d[o + 1] = to[1]; d[o + 2] = to[2];
          break;
        }
      }
    }
}

// ---------------------------------------------------------------------------------------------
// Residents
// ---------------------------------------------------------------------------------------------

const RW = 48, RH = 56, RAX = 24, RAY = 46;

function lookGarb(look: ResidentLook): { g: Garb; rig: Rig; job: Job } {
  const child = look.age === 'child', elder = look.age === 'elder', fem = look.sex === 'f';
  const job: Job = child ? 'none' : look.job;
  const skin = SKINS[wrap(look.skin, SKINS.length)];
  let hc = HAIRS[wrap(look.hair, HAIRS.length)];
  if (elder) hc = mix(hc, GREY_HAIR, 0.7);
  const hair = rampOf(hc, 0.2, 0.32);
  const cloth = CLOTHS[wrap(look.cloth, CLOTHS.length)];
  const pants = PANTS[wrap(look.cloth, PANTS.length)];
  const g: Garb = {
    skin, hair, hairStyle: fem ? (wrap(look.hair, 2) === 0 ? 'long' : 'bun') : elder && wrap(look.hair, 2) === 0 ? 'bald' : 'short',
    shirt: cloth, sleeve: cloth, pants, boots: BOOTS, belt: LEATHER, hat: 'none', face: 'human',
  };
  if (fem) g.skirt = cloth;
  if (elder && !fem) g.beard = true;
  if (elder && fem) g.capelet = SHAWL; // 老いた女は肩掛け
  switch (job) {
    case 'farmer': g.hat = 'straw'; break;
    case 'gatherer': g.sleeve = skin; g.belt = ROPE; g.coil = true; break; // むき出しの腕・肩に担ぐ斧・腰の縄
    case 'hunter': g.hat = 'hood'; g.hatR = HOOD; g.quiver = true; break;
    case 'carpenter': g.apron = LINEN; g.hat = 'cap'; g.hatR = LINEN; g.pouch = true; break; // 布の頭巾・前掛け・腰の道具袋
    case 'blacksmith': g.apron = LEATHER; g.apronLong = true; g.sleeve = skin; break; // 広い肩・膝までの革の前掛け・むき出しの腕
    case 'priest': g.robe = ROBE; g.shirt = ROBE; g.sleeve = ROBE; g.skirt = undefined; g.hat = 'cowl'; g.hatR = ROBE; g.symbol = true; g.belt = ROPE; break;
    case 'watchman': g.shirt = GAMB; g.sleeve = GAMB; g.quilt = true; g.hat = 'kettle'; g.skirt = undefined; break;
    case 'gravekeeper': g.robe = CLOAK_BLACK; g.shirt = CLOAK_BLACK; g.sleeve = CLOAK_BLACK; g.skirt = undefined; g.hat = 'hood'; g.hatR = CLOAK_BLACK; g.belt = ROPE; break;
    case 'herbalist': g.apron = HERB_G; g.basket = true; g.belt = ROPE; g.hat = 'scarf'; g.hatR = SCARF; g.herbs = true; break; // 三角巾・緑の前掛け・腰の薬草・背の籠
    case 'peddler': g.pack = true; g.hat = 'brim'; g.hatR = TRAVEL_HOOD; g.belt = LEATHER; break; // 平たいつばの旅の帽子・背負子・杖
    case 'bellringer': g.capelet = BELL_CAPE; g.belt = ROPE; g.coil = true; break; // 肩のケープ・大きな鐘・腰の縄
    // 祓い手：外へ出て清める人。暗い上着とズボンに、膝までの灰の外套と頭巾、鎖の香炉（司祭の長衣・聖印とは別の形）。
    case 'exorcist': g.mantle = ASH_CLOAK; g.hat = 'hood'; g.hatR = ASH_CLOAK; g.shirt = CLOAK_BLACK; g.sleeve = ASH_CLOAK; g.skirt = undefined; g.belt = LEATHER; break;
    // 騎士（§29）：ふだんの体は鎖の上着と兜。武具の絵は騎士の体（knight.ts の絵）で描く。
    case 'knight': g.shirt = GAMB; g.sleeve = GAMB; g.quilt = true; g.hat = 'kettle'; g.skirt = undefined; g.belt = LEATHER; break;
    default: break;
  }
  let rig = child ? RIG_CHILD : elder ? RIG_ELDER : fem ? RIG_ADULT_F : RIG_ADULT;
  if (job === 'blacksmith' && !child) rig = { ...rig, tw: 4 }; // 鍛冶屋は肩幅の広い厚い体
  return { g, rig, job };
}

function toolsOf(job: Job, elder: boolean): { R?: ItemKind; L?: ItemKind } {
  switch (job) {
    case 'farmer': return { R: 'hoe' };
    case 'gatherer': return { R: 'axe' };
    case 'hunter': return { L: 'bow' };
    case 'carpenter': return { R: 'hammer' };
    case 'blacksmith': return { R: 'hammer', L: 'tongs' };
    case 'watchman': return { R: 'spear' };
    case 'gravekeeper': return { R: 'spade' };
    case 'herbalist': return { R: 'sickle' };
    case 'peddler': return { R: 'stick' };
    case 'bellringer': return { R: 'bell' };
    case 'exorcist': return { R: 'censer' };
    case 'knight': return { R: 'spear' };
    default: return elder && job === 'none' ? { R: 'stick' } : {};
  }
}

function residentPose(job: Job, elder: boolean, v: View, pose: ResidentPose, f: number): Pose {
  const ps = basePose();
  const tools = toolsOf(job, elder);
  ps.itemR = tools.R;
  ps.itemL = tools.L;
  const pole = ps.itemR === 'hoe' || ps.itemR === 'spear' || ps.itemR === 'stick' || ps.itemR === 'spade';
  if (pole) ps.R = 'staff';
  if (job === 'gatherer' && (pose === 'idle' || pose === 'walk')) ps.R = 'shoulder';
  if (elder && ps.R === 'staff') ps.staffOut = 2; // 老人の杖は体の前に突く
  switch (pose) {
    case 'idle': ps.headDy = f; break;
    case 'walk': walkCycle(ps, v, f, elder ? 1 : 3); break;
    case 'work':
      if (job === 'hunter') { ps.L = 'strike'; ps.R = 'chest'; ps.drawn = f === 0; }
      else if (job === 'priest') { ps.R = ps.L = f === 0 ? 'up' : 'chest'; ps.headDy = f === 0 ? 0 : 1; }
      else if (job === 'watchman') { ps.R = ps.L = f === 0 ? 'pull' : 'guard'; }
      else if (ps.itemR) {
        ps.R = f === 0 ? 'raise' : 'chop';
        if (job === 'blacksmith') ps.L = 'guard';
        if (f === 1) ps.crouch = 1;
      } else { ps.crouch = 2; ps.R = f === 0 ? 'chop' : 'follow'; ps.L = f === 0 ? 'hang' : 'chop'; }
      break;
    case 'attack':
      if (job === 'watchman') {
        ps.R = ps.L = (['pull', 'thrust', 'guard'] as const)[f];
        if (f === 1) { ps.crouch = 1; if (v === 1) { ps.stride = [-2, 2]; ps.headDx = -1; } }
      } else if (job === 'hunter') {
        ps.L = f === 2 ? 'hang' : 'strike'; ps.R = f === 0 ? 'chest' : f === 1 ? 'pull' : 'hang'; ps.drawn = f === 0;
      } else {
        ps.R = (ps.itemR ? (['raise', 'strike', 'follow'] as const) : (['pull', 'strike', 'hang'] as const))[f];
        if (job === 'blacksmith') ps.L = 'guard';
        if (f === 1) { ps.crouch = 1; if (v === 1) { ps.stride = [-2, 2]; ps.headDx = -1; } }
      }
      break;
    default: break;
  }
  return ps;
}

export function residentSprite(look: ResidentLook, dir: Dir, pose: ResidentPose, frame: number, sick = false): Sprite {
  const f = wrap(frame, frames(pose));
  const key = `${look.sex}|${look.age}|${look.job}|${wrap(look.hair, LOOK_COUNTS.hair)}|${wrap(look.skin, LOOK_COUNTS.skin)}|${wrap(look.cloth, LOOK_COUNTS.cloth)}|${dir}|${pose}|${f}|${sick ? 1 : 0}`;
  const hit = residentCache.get(key);
  if (hit) return hit;
  const { g, rig, job } = lookGarb(look);
  let b = makeBuf(RW, RH, RAX, RAY);
  const v: View = dir === 2 ? 1 : (dir as View);
  if (pose === 'down') {
    lieDown(b, (s) => drawHuman(s, g, rig, 0, basePose(), false), dir === 2 || dir === 3);
  } else {
    drawHuman(b, g, rig, v, residentPose(job, look.age === 'elder', v, pose, f), dir === 2);
  }
  if (sick) sickRecolor(b, g.skin);
  if (dir === 2) b = b.flipped();
  const s = b.sprite();
  residentCache.set(key, s);
  return s;
}
const residentCache = new Map<string, Sprite>();

// ---------------------------------------------------------------------------------------------
// 第6段階：騎士でない主人公（設計書 §26）。住民の姿のまま、手の物と左手の盾（板の丸盾）か松明で戦う。
// ---------------------------------------------------------------------------------------------

export type HeroWeapon = 'stick' | 'tool' | 'spear' | 'sword';

export function heroSprite(look: ResidentLook, offhand: 'shield' | 'torch', weapon: HeroWeapon, dir: Dir, pose: KnightPose, frame: number, armor = 0, sick = false): Sprite {
  const f = wrap(frame, frames(pose));
  const flame = offhand === 'torch' ? wrap(frame, 4) : 0;
  const key = `${look.sex}|${look.age}|${look.job}|${wrap(look.hair, LOOK_COUNTS.hair)}|${wrap(look.skin, LOOK_COUNTS.skin)}|${wrap(look.cloth, LOOK_COUNTS.cloth)}|${offhand}|${weapon}|${dir}|${pose}|${f}|${flame}|${armor}|${sick ? 1 : 0}`;
  const hit = heroCache.get(key);
  if (hit) return hit;
  const base = lookGarb(look);
  const g: Garb = { ...base.g };
  // 鍛冶場で打った鎧は、服の上に見える。
  if (armor === 1) { g.shirt = MAIL; g.sleeve = MAIL; g.apron = undefined; g.robe = undefined; }
  if (armor >= 2) { g.shirt = PLATE; g.sleeve = PLATE; g.apron = undefined; g.robe = undefined; }
  const tool = toolsOf(base.job, look.age === 'elder').R;
  const itemR: ItemKind = weapon === 'sword' ? 'sword' : weapon === 'spear' ? 'spear' : weapon === 'stick' ? 'stick' : tool && tool !== 'spear' ? tool : 'axe';
  let b = makeBuf(KW, KH, KAX, KAY);
  const v: View = dir === 2 ? 1 : (dir as View);
  if (pose === 'down') {
    lieDown(b, (t) => drawHuman(t, g, base.rig, 0, basePose(), false), dir === 2 || dir === 3);
  } else {
    const ps = knightPose(offhand, v, pose === 'dodge' ? 'walk' : pose, f, flame);
    ps.itemR = itemR;
    ps.itemL = offhand === 'shield' ? 'round' : 'torch';
    const pole = itemR === 'spear' || itemR === 'stick' || itemR === 'hoe';
    if (pole && (pose === 'idle' || pose === 'walk')) ps.R = 'staff';
    if (pose === 'dodge') { ps.crouch = 2; ps.headDy = 1; }
    if (base.job === 'hunter') ps.itemL = offhand === 'shield' ? 'round' : 'torch';
    drawHuman(b, g, base.rig, v, ps, dir === 2);
  }
  if (sick) sickRecolor(b, g.skin);
  if (pose === 'hurt') b.tint(hex('#c84a38'), 0.16);
  if (dir === 2) b = b.flipped();
  const s = b.sprite();
  heroCache.set(key, s);
  return s;
}
const heroCache = new Map<string, Sprite>();

// ---------------------------------------------------------------------------------------------
// 第5段階：感染した住民・亡骸・起き上がった住民（設計書 §19）
// ---------------------------------------------------------------------------------------------

const SICK_SPOT = hex('#5d6a4c');

/** 感染：顔が青白くなり、灰緑の斑が出る。 */
function sickRecolor(b: Buf, skin: Ramp): void {
  const pale = (c: Col, i: number): Col => mix(mix(c, hex('#d0d4c8'), 0.3), ZSKIN[i], 0.55);
  const map: [Col, Col][] = skin.map((c, i) => [c, pale(c, i)] as [Col, Col]);
  const spots: [Col, Col][] = skin.map((c) => [c, SICK_SPOT] as [Col, Col]);
  recolor(b, map, (x, y) => hash(x, y, 77) < 0.24, spots);
}

/** 亡骸：横たわった姿を、血の気のない色に。 */
export function corpseSprite(look: ResidentLook, headRight: boolean, infected = false): Sprite {
  const key = `${look.sex}|${look.age}|${look.job}|${wrap(look.hair, LOOK_COUNTS.hair)}|${wrap(look.skin, LOOK_COUNTS.skin)}|${wrap(look.cloth, LOOK_COUNTS.cloth)}|${headRight ? 1 : 0}|${infected ? 1 : 0}`;
  const hit = corpseCache.get(key);
  if (hit) return hit;
  const { g, rig } = lookGarb(look);
  const b = makeBuf(RW, RH, RAX, RAY);
  lieDown(b, (s) => drawHuman(s, g, rig, 0, basePose(), false), headRight);
  if (infected) sickRecolor(b, g.skin);
  b.tint(hex('#7c7a74'), 0.32);
  const s = b.sprite();
  corpseCache.set(key, s);
  return s;
}
const corpseCache = new Map<string, Sprite>();

/** 起き上がった住民：その人の髪・服・帽子のまま、屍者の肌と姿勢で。 */
export function risenSprite(look: ResidentLook, dir: Dir, pose: UndeadPose, frame: number): Sprite {
  const f = wrap(frame, frames(pose));
  const key = `${look.sex}|${look.age}|${look.job}|${wrap(look.hair, LOOK_COUNTS.hair)}|${wrap(look.skin, LOOK_COUNTS.skin)}|${wrap(look.cloth, LOOK_COUNTS.cloth)}|${dir}|${pose}|${f}`;
  const hit = risenCache.get(key);
  if (hit) return hit;
  const base = lookGarb(look);
  const skin: Ramp = [mix(base.g.skin[0], ZSKIN[0], 0.7), mix(base.g.skin[1], ZSKIN[1], 0.7), mix(base.g.skin[2], ZSKIN[2], 0.7), mix(base.g.skin[3], ZSKIN[3], 0.7)];
  const dull = (r: Ramp | undefined): Ramp | undefined => r && [mix(r[0], ZRAG[0], 0.35), mix(r[1], ZRAG[1], 0.35), mix(r[2], ZRAG[2], 0.35), mix(r[3], ZRAG[3], 0.35)];
  const g: Garb = {
    ...base.g, skin, hand: skin, face: 'zombie', torn: true, symbol: false,
    shirt: dull(base.g.shirt)!, sleeve: base.g.sleeve === base.g.skin ? skin : dull(base.g.sleeve)!, skirt: dull(base.g.skirt), robe: dull(base.g.robe), apron: dull(base.g.apron),
  };
  const rig = look.age === 'child' ? { ...RIG_CHILD, stoop: 1 } : { ...RIG_ADULT, stoop: 2 };
  let b = makeBuf(RW, RH, RAX, RAY);
  const v: View = dir === 2 ? 1 : (dir as View);
  if (pose === 'down') lieDown(b, (s) => drawHuman(s, g, { ...rig, stoop: 0 }, 0, basePose(), false), dir === 2 || dir === 3);
  else drawHuman(b, g, rig, v, undeadPose('zombie', v, pose, f), dir === 2);
  if (dir === 2) b = b.flipped();
  const s = b.sprite();
  risenCache.set(key, s);
  return s;
}
const risenCache = new Map<string, Sprite>();

// ---------------------------------------------------------------------------------------------
// Undead
// ---------------------------------------------------------------------------------------------

const ZOMBIE_G: Garb = {
  skin: ZSKIN, hair: ramp('#3a3129'), hairStyle: 'short', shirt: ZRAG, sleeve: ZSKIN, pants: ramp('#433f39'), boots: ramp('#352c26'),
  torn: true, hat: 'none', face: 'zombie',
};
const SKEL_G: Garb = {
  skin: BONE, hand: BONE, hair: null, hairStyle: 'short', shirt: BONE, sleeve: BONE, pants: BONE, boots: BONE,
  bones: true, hat: 'none', face: 'skull', eye: SK_EYE,
};

function undeadPose(kind: UndeadKind, v: View, pose: UndeadPose, f: number): Pose {
  const ps = basePose();
  if (kind === 'zombie') {
    ps.R = ps.L = 'reach';
    switch (pose) {
      case 'walk':
        walkCycle(ps, v, f, 1);
        ps.lift = v === 1 ? [0, 0] : ps.lift;
        ps.headDy = f % 2;
        break;
      case 'attack':
        if (f === 0) { ps.R = ps.L = 'raise'; ps.headDx = v === 1 ? 1 : 0; }
        if (f === 1) { ps.R = ps.L = 'strike'; ps.crouch = 1; ps.headDx = v === 1 ? -2 : 0; ps.headDy = 1; if (v === 1) ps.stride = [-2, 2]; }
        break;
      case 'guard': ps.R = ps.L = 'guard'; ps.crouch = 1; break;
      case 'stagger': ps.R = ps.L = 'out'; ps.headDx = v === 1 ? 1 + f : f === 0 ? -1 : 1; ps.crouch = f; break;
      default: break;
    }
    return ps;
  }
  if (kind === 'hanged') {
    // 吊られ屍：吊られている間（guard で描く）は力なく垂れ、頭が傾き、つま先が下を向く。落ちた後は屍者と同じ。
    if (pose === 'guard') {
      ps.R = ps.L = 'hang';
      ps.headDx = 1;
      ps.headDy = 1;
      ps.dangle = true;
      return ps;
    }
    return undeadPose('zombie', v, pose, f);
  }
  if (kind === 'banner') {
    // 旗持ちの骸骨：両手で竿を立てて持つ。攻撃は竿の石突きで突く。
    ps.itemR = 'banner';
    ps.R = 'staff';
    switch (pose) {
      case 'walk': walkCycle(ps, v, f); ps.R = 'staff'; break;
      case 'attack':
        ps.L = (['raise', 'strike', 'follow'] as const)[f];
        if (f === 1) { ps.crouch = 1; if (v === 1) ps.stride = [-2, 2]; }
        break;
      case 'stagger': ps.L = 'out'; ps.headDx = v === 1 ? 1 + f : f === 0 ? 1 : -1; ps.headDy = f; ps.crouch = f; break;
      default: break;
    }
    return ps;
  }
  if (kind === 'skeleton') {
    ps.itemR = 'rsword';
    ps.itemL = 'round';
    switch (pose) {
      case 'walk': walkCycle(ps, v, f); break;
      case 'attack':
        ps.R = (['raise', 'strike', 'follow'] as const)[f];
        if (f === 1) { ps.arc = ARC_FOE; ps.crouch = 1; if (v === 1) { ps.stride = [-2, 2]; ps.headDx = -1; } }
        break;
      case 'guard': ps.L = 'block'; ps.crouch = 1; if (v === 1) ps.stride = [-1, 1]; break;
      case 'stagger':
        ps.L = 'out'; ps.R = f === 0 ? 'raise' : 'out';
        ps.headDx = v === 1 ? 1 + f : f === 0 ? 1 : -1;
        ps.headDy = f;
        ps.crouch = f;
        if (v === 1) ps.stride = [1, -2];
        else ps.lift = f === 0 ? [1, 0] : [0, 1];
        break;
      default: break;
    }
    return ps;
  }
  return ps;
}

// 死霊：暗く半ば透ける細い影。肩がいちばん広く、下へすぼまって破れた裾の筋になり、地面の上で消える。
// 明るいのは光る目と骨の指だけ。背丈は兜の騎士と同じほど（頭巾の先 -31）で、描画でさらに少し浮く。
const WR_BODY = hex('#3c464b', 228);
const WR_LIT = hex('#58676b', 228);
const WR_SHADE = hex('#283035', 228);
const WR_DEEP = hex('#1a2024', 228);
const WR_HOLE = hex('#07090b', 245);
const WR_GLOW = hex('#dff6c8');
const WR_CLAW = hex('#b9b5a0', 235);
const WR_OUT = withA(hex('#0b0d10'), 200);

function drawWraith(b: Buf, v: View, pose: UndeadPose, f: number): void {
  if (pose === 'down') {
    // 崩れた影：地面に広がった暗い布と、立ちのぼる薄い筋
    part(b, (t) => {
      t.ell(0, -1.5, 7, 2, (x) => (hash(x, 1, 31) < 0.2 ? null : withA(WR_BODY, 170)));
      t.ell(-2, -2, 3, 1.5, withA(WR_SHADE, 200));
      t.rect(-3, -3, 2, 1, WR_HOLE);
    }, withA(WR_OUT, 120));
    for (let i = 0; i < 6; i++) b.p(-5 + i * 2, -4 - (i % 3), withA(WR_LIT, 70));
    return;
  }
  const bob = pose === 'walk' ? [0, -1, -2, -1][f] : pose === 'attack' ? [-2, 0, -1][f] : pose === 'stagger' ? [0, 1][f] : -1;
  const lean = pose === 'attack' ? [1, -3, -1][f] : pose === 'stagger' ? [2, 3][f] : 0; // 横向きで頭が前後へ動く量
  b.ell(0, -1, 3.5, 1.1, hex('#000000', 50));
  const top = -31 + bob;
  const sh0 = top + 6; // 肩の段（頭巾は住民の頭ほどの大きさ）
  const waist = -9 + bob; // ここから下は裾の筋
  const arms: ArmSt = pose === 'attack' ? (['raise', 'reach', 'reach'] as const)[f] : pose === 'guard' ? 'guard' : pose === 'stagger' ? 'out' : 'reach';
  const side = v === 1;
  // 横向きは体が前（左）へ傾き、裾は後ろ（右）へ流れる。
  const tilt = (y: number) => (side ? Math.round(((y - sh0) / (waist - sh0)) * 2) : 0);
  const hx = side ? lean - 1 : 0;
  part(b, (t) => {
    // 胴：肩が最も広く、下へすぼまる
    for (let y = sh0; y <= waist; y++) {
      const tt = (y - sh0) / (waist - sh0);
      const half = y === sh0 ? 2 : Math.round(3 - tt);
      const c0 = side ? Math.round(lean * (1 - tt)) + tilt(y) : 0;
      const xs = c0 - half, xe = c0 + half;
      for (let x = xs; x <= xe; x++) {
        if (y > waist - 3 && hash(x, y, 23 + f) < (y - waist + 3) * 0.18) continue; // 裾は破れて切れ切れ
        let c = WR_BODY;
        if (x === xs) c = WR_LIT;
        else if (x === xe) c = WR_DEEP;
        else if (!side && x === c0 + 1 && y > sh0 + 3) c = WR_SHADE; // 縦の襞
        else if (side && x === xe - 1) c = WR_SHADE;
        t.put(x, y, c);
      }
    }
    // 頭巾：先が後ろへ折れた尖り。顔は小さな暗い穴。
    for (let j = 0; j < 7; j++) {
      const y = top + j;
      const half = j === 0 ? 0 : j === 1 ? 1 : 2;
      const cx = hx + (j === 0 && side ? 1 : 0);
      for (let x = cx - half; x <= cx + half; x++) t.put(x, y, x === cx - half ? WR_LIT : x === cx + half ? WR_DEEP : j <= 1 ? WR_LIT : WR_BODY);
    }
    if (v === 0) {
      t.rect(-1, top + 3, 3, 3, WR_HOLE);
      t.put(-1, top + 4, WR_GLOW); t.put(1, top + 4, WR_GLOW);
    } else if (side) {
      t.rect(hx - 2, top + 3, 2, 3, WR_HOLE);
      t.put(hx - 2, top + 4, WR_GLOW);
    } else {
      t.vl(hx, top + 2, top + 6, WR_SHADE);
    }
    // 袖：肩から暗い布が垂れ、先から骨の長い指が出る
    const sy = sh0 + 1;
    const arm = (sx: number, ex: number, ey: number, far: boolean) => {
      const P = t.pts(sx, sy, ex, ey);
      P.forEach(([x, y], i) => {
        t.put(x, y, far ? WR_DEEP : WR_SHADE);
        if (i < P.length - 1) t.put(x, y + 1, far ? WR_SHADE : WR_BODY);
        if (i > P.length / 2) t.put(x, y + 2, withA(far ? WR_DEEP : WR_SHADE, 150)); // 袖口が垂れる
      });
      const dx = Math.sign(ex - sx) || 0, dy = Math.sign(ey - sy);
      // 骨の指は小さく（細い爪が二、三本のぞく程度）
      const C2 = withA(WR_CLAW, 160);
      if (Math.abs(ex - sx) >= Math.abs(ey - sy)) {
        t.put(ex + dx, ey, WR_CLAW); t.put(ex + dx, ey + 1, WR_CLAW); t.put(ex + 2 * dx, ey + 1, C2);
      } else {
        t.put(ex, ey + dy, WR_CLAW); t.put(ex - 1, ey + 2 * dy, C2); t.put(ex + 1, ey + 2 * dy, C2);
      }
    };
    if (side) {
      const [ex, ey] = arms === 'reach' ? [hx - 9, sy + 3] : arms === 'raise' ? [hx - 3, sy - 8] : arms === 'guard' ? [hx - 4, sy + 4] : [hx + 6, sy + 4];
      arm(hx + 1, ex + 2, ey + 1, true);
      arm(hx, ex, ey, false);
    } else {
      const spread = arms === 'out' ? 9 : arms === 'raise' ? 6 : arms === 'guard' ? 2 : 4;
      const ey = arms === 'raise' ? sy - 8 : arms === 'reach' ? sy + 8 : sy + 6;
      arm(-3, -spread, ey, v === 3); arm(3, spread, ey, v === 3);
    }
  }, WR_OUT);
  // 裾の筋：細く、下へ行くほど薄れ、地面には届かない（輪郭線なし）
  const base = waist;
  for (let i = -2; i <= 2; i++) {
    const x0 = (side ? tilt(waist) : 0) + i;
    const len = 4 + Math.floor(hash(i, 0, 9) * 4) + ((i + f) % 3 === 0 ? 1 : 0) - Math.abs(i);
    for (let j = 1; j <= len; j++) {
      const x = x0 + (side ? Math.floor(j / 2) + (f % 2) * (j > 3 ? 1 : 0) : (j > 2 && hash(i, j, 5) < 0.3 ? Math.sign(i) : 0));
      const a = 210 * (1 - j / (len + 1));
      if (hash(i, j + f, 17) < 0.12) continue;
      b.p(x, base + j, withA(Math.abs(i) >= 2 ? WR_SHADE : WR_BODY, a));
    }
  }
  if (pose === 'stagger') {
    // 形が裂ける：いくつかの段を横へずらす
    const c = b.like();
    c.paste(b);
    b.d.fill(0);
    for (let y = 0; y < c.h; y++) {
      const sh = hash(y, f, 41) < 0.3 ? (hash(y, f, 42) < 0.5 ? -1 : 1) : 0;
      for (let x = 0; x < c.w; x++) {
        const i = (y * c.w + x) * 4;
        if (c.d[i + 3]) b.setRaw(x + sh, y, [c.d[i], c.d[i + 1], c.d[i + 2], Math.round(c.d[i + 3] * 0.8)]);
      }
    }
  }
}

/** 散らばった骨：低く広がる山。頭蓋は骸骨兵の頭と同じ大きさで、横に転がる。 */
function drawBones(b: Buf): void {
  const B = BONE;
  part(b, (t) => {
    // 長い骨が二本交わる（両端の節は一段太い）
    t.line(-7, -1, 0, -2, B[1]); t.vl(-8, -2, -1, B[0]); t.p(1, -2, B[0]); t.p(1, -3, B[1]);
    t.line(-3, -3, 3, -1, B[2]); t.p(-4, -3, B[1]); t.p(4, -1, B[1]); t.p(4, -2, B[2]);
    // 背骨と、反った肋骨
    t.hl(1, 6, -1, B[2]);
    for (const x of [2, 4, 6]) { t.p(x, -2, B[1]); t.p(x - 1, -3, B[0]); }
    t.p(7, -2, B[2]); // 骨盤のかけら
  });
  part(b, (t) => {
    // 頭蓋：上が丸く、眼窩が二つ、顎はない
    t.hl(-6, -4, -5, B[0]);
    t.hl(-7, -3, -4, B[1]); t.p(-7, -4, B[0]);
    t.hl(-7, -3, -3, B[2]);
    t.p(-6, -4, SLIT); t.p(-4, -4, SLIT); t.p(-5, -3, B[3]);
  });
}

// 膨れ屍（設計書 §28）：水と腐れでふくれた死者。屍者より背は低く（約 22）、腹が横に張り出す。
// 暗い灰緑の肌に黒ずんだ筋と斑、裂けて張りつめた服。小さな頭が肩に埋まり、細い腕がだらりと下がる。
const BLOAT = ramp('#5c6858', 0.24, 0.34);
const BLOAT_ARM = ramp('#4a5547', 0.2, 0.32); // 腕は胴より一段暗く（胴に溶けないように）
const BLOAT_VEIN = hex('#3b4640');
const BLOAT_SPOT = hex('#4f5a49');
const BLOAT_RAG = ramp('#4a4438', 0.18, 0.3);
const BANNER_RAG = ramp('#5c2a22', 0.16, 0.3); // 色の抜けた軍旗
// 吊られ屍（設計書 §28）：首を吊られて青黒くなった肌。首に縄。
const HANG_SKIN = ramp('#666772', 0.22, 0.34);
const BANNER_MARK = hex('#8a7a5e');
const BLOAT_BRUISE = [hex('#4d4258'), hex('#3c4652'), hex('#5a4a4e')]; // 張った腹の、紫や青に変わった痣
const BLOAT_SHINE = hex('#93a088'); // 張りつめた皮のてかり
const BLOAT_SPLIT = hex('#24191a'); // 裂け目
const BLOAT_OOZE = hex('#8f8236'); // 裂け目からにじむ汁
const BLOAT_BOIL = hex('#c4be66'); // 膿んだ腫れ物
const BLOAT_G: Garb = {
  // 腹は服が裂けて肌が出る（服の切れ端は肩と腰だけ）。
  skin: BLOAT, hair: ramp('#2e2a24'), hairStyle: 'short', shirt: BLOAT, sleeve: BLOAT_ARM, hand: BLOAT_ARM, pants: BLOAT_RAG, boots: ramp('#2a2520'),
  belly: 3.4, hat: 'none', face: 'zombie',
};
// 背丈 22：脚が短く、胴が太い。腕も膨れて太い。
const RIG_BLOAT: Rig = { leg: 8, torso: 9, head: 5, neck: 1, tw: 4, hw: 2, armW: 2, legW: 3, armLen: 8, stoop: 0, k: 1.1 };

// 屍馬（設計書 §28）：戦で死んだ馬の骸。腐れた皮の下に肋が浮き、たてがみは抜け落ち、腐れた馬具の切れ端が残る。目は白く濁る。
// 皮は黒に近い炭色に沈め、骨（淡い）と裂けた肉（暗い赤）と光る目だけを浮かせる。
const HORSE = ramp('#363234', 0.24, 0.34);
const HORSE_RIB = ramp('#a59c82', 0.28, 0.34);
const HORSE_FLESH = ramp('#6e2a24', 0.18, 0.32); // 皮が裂けてのぞく肉
const HORSE_EYE = hex('#e8f2d4');
const HORSE_GLOW = hex('#d8eec0', 110);
// 腐れの斑：灰緑に崩れた皮、紫がかった痣、毛の抜けた地肌
const HORSE_ROT = [hex('#4a4b3c'), hex('#433a46'), hex('#5a4c40'), hex('#3e4238')];

/** 皮の色をまだらに腐らせる（皮の色の画素だけ）。一色の黒馬に見えないように。 */
function rotHide(t: Buf, salt: number): void {
  const d = t.d, H = HORSE;
  const skin = (i: number) => H.slice(0, 3).some((c) => d[i] === c[0] && d[i + 1] === c[1] && d[i + 2] === c[2]);
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
    const i = (y * t.w + x) * 4;
    if (!d[i + 3] || !skin(i)) continue;
    // 斑は塊になるように、粗い格子でまとめて決める
    const h = hash(x >> 1, y >> 1, salt), h2 = hash(x, y, salt + 1);
    if (h < 0.32) {
      const c = HORSE_ROT[Math.floor(h * 12.5) % 4];
      const dark = d[i] < H[1][0]; // 影の側は暗いまま
      d[i] = dark ? Math.round(c[0] * 0.75) : c[0]; d[i + 1] = dark ? Math.round(c[1] * 0.75) : c[1]; d[i + 2] = dark ? Math.round(c[2] * 0.75) : c[2];
    } else if (h2 < 0.05) { d[i] = 24; d[i + 1] = 20; d[i + 2] = 20; } // 腐れて空いた小さな穴
  }
}
const HORSE_TACK = hex('#2f241b');

/** 屍馬の絵。横向き（左向き）は鹿と同じく形を一つずつ置く。肩の高さは騎士の胸ほど（約 19）。 */
function drawHorse(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const H = HORSE, R = HORSE_RIB;
  if (pose === 'down') {
    // 横倒しの骸：肋のあらわな胴、投げ出された脚、地に伏した長い頭
    part(b, (t) => {
      for (const [x0, x1] of [[-9, -12], [-5, -7], [5, 8], [9, 12]]) t.line(x0, -2, x1, 0, H[2]);
      t.ell(0, -4, 10, 3.2, (x, y) => (y <= -6 ? H[0] : (x >= -5 && x <= 5 && (x + 20) % 2 === 0 && y <= -3) ? R[1] : H[1]));
      t.line(-10, -4, -16, -3, H[1]); t.line(-10, -3, -16, -2, H[2]);
      t.rect(-20, -4, 4, 2, H[1]); t.p(-17, -4, SLIT);
      t.line(10, -5, 14, -3, H[2]);
    });
    return;
  }
  const rear = pose === 'attack' && f === 0; // 嘶いて前足を上げる（突進の予兆）
  const gallop = pose === 'attack' && f > 0; // 突進
  const fallen = pose === 'stagger'; // 柵に突っ込んで膝をつく
  const by = fallen ? 6 : gallop ? -1 : 0;
  if (v === 1) {
    // 横向き（左向き）。馬の形の要：斜め下へ長く伸びる頭、付け根の太い首、胸の張り出し、
    // 前脚の膝、後脚の太い腿と後ろへ折れる飛節、高い所から垂れる尾。
    // 屍の印：顔の半分は頭蓋、外れかけた下顎、骨盤ののぞく尻、骨だけの前脚の脛、垂れた皮、背に残る矢。
    const B = BONE;
    const lift = rear ? -5 : 0; // 嘶くと前が持ち上がる
    const tilt = (x: number) => Math.round(((9 - x) / 18) * lift);
    const walkK = (ph: number) => wrap(f + ph, 4);
    // 脚：付け根 → 膝（前）／飛節（後）→ 球節 → 蹄
    const leg = (t: Buf, far: boolean, hind: boolean) => {
      const C = far ? H[2] : H[1], D = far ? H[3] : H[2];
      const x0 = hind ? (far ? 7 : 5) : (far ? -6 : -8);
      let sw = 0, up = 0;
      if (pose === 'walk') {
        const k = walkK((hind ? 2 : 0) + (far ? 1 : 0));
        sw = [-2, 0, 2, 0][k];
        up = k === 1 ? 1 : 0;
        if (hind && !far) up = 0; // 後脚の一本を引きずる
      }
      if (gallop) sw = hind ? (f === 1 ? 5 : -2) : (f === 1 ? -6 : 2);
      const y0 = -12 + by + tilt(x0);
      if (fallen) { t.line(x0, y0, x0 - 3, -2, C); t.line(x0 - 3, -2, x0 + 1, -1, D); return; }
      if (rear && !hind) {
        // 前脚を胸の前へ掻き上げる
        t.line(x0, y0, x0 - 3, y0 - 4, C); t.line(x0 - 3, y0 - 4, x0 - 5, y0 - 1, D); t.p(x0 - 5, y0, HOOF);
        return;
      }
      if (hind) {
        // 太い腿（3）→ 後ろへ折れる飛節 → 前へ戻る管 → 蹄
        const hx = x0 + 2 + Math.round(sw / 3), hy = -6 - up;
        for (let i = 0; i < 3; i++) t.line(x0 - 1 + i, y0, hx - 1 + Math.min(i, 1), hy, i === 0 ? (far ? H[1] : H[0]) : C);
        t.line(hx, hy, x0 + sw, -1 - up, D);
        t.p(x0 + sw, -1 - up, HOOF); t.p(x0 + sw - 1, -1 - up, HOOF);
        return;
      }
      // 前脚：前腕（2）→ 膝 → 管（1）→ 蹄。近い前脚は、膝から下が骨だけ。
      const kx = x0 + Math.round(sw / 2), ky = -6 - up;
      t.line(x0, y0, kx, ky, C); t.line(x0 + 1, y0, kx + 1, ky, D);
      const bone = !far;
      t.line(kx, ky + 1, x0 + sw, -2 - up, bone ? B[1] : D);
      t.p(kx, ky, bone ? B[0] : C); // 膝（骨がのぞく）
      t.p(x0 + sw, -1 - up, HOOF); t.p(x0 + sw - 1, -1 - up, HOOF);
    };
    part(b, (t) => { leg(t, true, false); leg(t, true, true); rotHide(t, 103); });
    part(b, (t) => {
      // 胴：胸が前へ張り出し、き甲が高く、尻は丸く落ちる
      const top = (x: number) => (x <= -8 ? -19 : x <= -5 ? -21 : x <= 4 ? -19 : x <= 7 ? -20 : x === 8 ? -19 : -17) + by + tilt(x);
      const bot = (x: number) => (x <= -9 ? -14 : x <= -6 ? -11 : x <= 3 ? -10 : x <= 6 ? -12 : -14) + by + tilt(x);
      for (let x = -10; x <= 9; x++) for (let y = top(x); y <= bot(x); y++) {
        let c = y === top(x) ? H[0] : y >= bot(x) - 1 ? H[2] : x <= -9 ? H[0] : H[1];
        if (hash(x, y, 93) < 0.05) c = H[3];
        t.p(x, y, c);
      }
      // 脇腹の皮が裂け、暗い赤の肉の中に白い肋が浮く
      const FL = HORSE_FLESH;
      // 裂け目：楕円の、縁の不揃いな傷（毛布の縞に見えないよう、形は崩す）
      const wy = (top(-1) + bot(-1)) / 2 + 0.5;
      t.ell(-1, wy, 4.6, 3.2, (x, y, u, w) => {
        const r = u * u + w * w;
        if (r > 0.7 && hash(x, y, 95) < 0.45) return null;
        return r > 0.75 ? FL[1] : w < -0.4 ? FL[0] : w > 0.5 ? FL[3] : FL[2];
      });
      // 肋：弓なりに曲がって、傷の中に浮く（長さも不揃い）
      for (const [rx, len] of [[-3, 3], [-1, 4], [1, 3]] as [number, number][]) {
        for (let i = 0; i < len; i++) {
          const y = Math.round(wy - 1.5 + i), x = rx - Math.round(((i - 1) * (i - 1)) / 3);
          t.p(x, y, i === 0 ? R[0] : R[1]);
        }
      }
      // 首の付け根と肩にも、裂けた肉
      for (const [x, y] of [[-8, -17], [-7, -17], [-8, -16], [-9, -15], [-7, -15]]) t.p(x, y + by + tilt(x), (x + y) % 2 ? FL[1] : FL[2]);
      // 尻の肉が抜けて、骨盤と腿の骨がのぞく（縁は裂けた赤い肉）
      t.rect(4, top(4) + 1, 5, 4, HORSE_FLESH[2]);
      t.rect(5, top(5) + 1, 3, 3, H[3]);
      t.p(6, top(6) + 1, B[1]); t.p(7, top(7) + 2, B[1]); t.p(5, top(5) + 3, B[2]); t.line(6, top(6) + 3, 6, bot(6) - 1, B[2]);
      // 腹から裂けて垂れた皮（歩くと揺れる）
      const flap = pose === 'walk' ? f % 2 : 0;
      t.p(-1, bot(-1) + 1, H[2]); t.p(-1 + flap, bot(-1) + 2, H[3]); t.p(1, bot(1) + 1, H[3]);
      // 腐れた腹帯と錆びた留め金
      t.vl(-5, top(-5) + 1, bot(-5), HORSE_TACK); t.p(-5, bot(-5) - 2, RUSTY[0]);
      // 背に残った古い矢（戦で死んだ馬）
      // 一本は斜め後ろへ長く（白い矢羽）、もう一本は折れて短い
      t.line(-1, top(-1), 3, top(-1) - 4, WOOD[2]); t.p(4, top(-1) - 5, withA(PALE, 170)); t.p(3, top(-1) - 5, withA(PALE, 110));
      t.line(4, top(4), 5, top(4) - 2, WOOD[2]);
      // 尾：尻の高い所から垂れる、ぼろぼろの毛
      const sw = pose === 'walk' ? f % 2 : gallop ? 2 : 0;
      t.line(9, top(9) - 1, 11 + sw, -9 + by, H[2]); t.line(10, top(9), 12 + sw, -10 + by, H[3]); t.p(11 + sw, -8 + by, H[3]);
      // 首：き甲と胸から、頭へ弓なりに。付け根は太く、上へ細る。
      const droop = pose === 'walk' || pose === 'guard' ? 2 : 0; // ふだんは頭を低く垂れる
      const px = rear ? -13 : gallop ? -17 : -15, py = (rear ? -32 : gallop ? -25 : -28 + droop) + by; // 項（うなじ）
      const crest0 = { x: -5, y: top(-5) }, throat0 = { x: -10, y: -14 + by + tilt(-10) };
      const throat1 = { x: px + 1, y: py + 4 };
      for (let y = py; y <= throat0.y; y++) {
        const fx = y <= throat1.y ? px : throat1.x + ((throat0.x - throat1.x) * (y - throat1.y)) / (throat0.y - throat1.y);
        const bx = y >= crest0.y ? crest0.x : px + 2 + ((crest0.x - px - 2) * (y - py)) / (crest0.y - py);
        const a0 = Math.round(Math.min(fx, bx)), a1 = Math.round(Math.max(fx, bx));
        for (let x = a0; x <= a1; x++) t.p(x, y, x === a1 ? H[0] : x === a0 ? H[2] : H[1]);
      }
      // 抜け残ったたてがみ
      for (const i of [1, 2, 4]) { const x = Math.round(px + 2 + ((crest0.x - px - 2) * i) / 5), y = Math.round(py + ((crest0.y - py) * i) / 5); t.p(x + 1, y - 1, H[3]); }
      // 頭：項から斜め下へ長く。額は広く、鼻面へ細まる。手前半分は皮が落ちて頭蓋。
      const L = 8, dx = -0.72, dy = 0.7; // 頭の向き（左下）
      for (let i = 0; i <= L; i++) {
        const w = i < 3 ? 3 : i < 6 ? 2 : 2; // 額は広く、鼻面へ細まる
        const cx = px + dx * i, cy = py + dy * i;
        for (let j = 0; j <= w; j++) {
          const x = Math.round(cx + 0.7 * j), y = Math.round(cy + 0.7 * j);
          const skull = i >= 2 && i <= 6 && j <= 1; // 鼻筋から額にかけて骨が出る
          t.p(x, y, skull ? (j === 0 ? B[0] : B[1]) : j === 0 ? H[0] : j === w ? H[2] : H[1]);
        }
      }
      const ex = Math.round(px + dx * 2 + 0.7), ey = Math.round(py + dy * 2 + 0.7);
      t.p(ex, ey, SLIT); t.p(ex + 1, ey, HORSE_EYE); t.p(ex + 1, ey - 1, HORSE_GLOW); t.p(ex + 2, ey, HORSE_GLOW); // 眼窩と、うっすら光る濁った目
      t.p(Math.round(px + 1), py - 1, H[1]); t.p(Math.round(px + 2), py - 2, H[2]); // 耳（片方は千切れている）
      // 外れかけた下顎：口元から少し離れて垂れ、歯がのぞく
      const mx = Math.round(px + dx * L), my = Math.round(py + dy * L);
      t.p(mx, my + 2, B[0]); t.p(mx + 1, my + 2, B[0]); // 上の歯
      t.line(mx + 1, my + 4, mx + 5, my + 1, H[2]); t.p(mx + 2, my + 4, B[1]); // 下顎と歯
      t.p(mx + 3, my + 4, withA(hex('#4a2620'), 220)); // 垂れる汁
      t.line(mx + 4, my - 2, mx + 6, my, HORSE_TACK); // 腐れた頭絡
      if (rear) { t.p(mx - 1, my + 1, withA(PALE, 130)); t.p(mx - 2, my, withA(PALE, 80)); } // 嘶きの息
      // 崩れた形：背骨の節と腰骨が皮を突き破り、腹や首から肉と皮が垂れ、輪郭が欠ける
      for (let x = -4; x <= 7; x += 2) t.p(x, top(x) - 1, x === 6 ? B[0] : B[2]); // 背骨の節
      t.p(6, top(6) - 2, B[1]); t.p(7, top(7) - 1, B[1]); // 突き出た腰骨
      for (let x = -7; x <= 6; x++) {
        const h = hash(x, 7, 97);
        if (h < 0.35) { // 腹から垂れる肉と皮
          const len = 1 + Math.floor(h * 8) + (pose === 'walk' && (x + f) % 3 === 0 ? 1 : 0);
          for (let j = 1; j <= len; j++) t.p(x, bot(x) + j, j === len ? HORSE_FLESH[3] : (x % 2 ? H[2] : HORSE_FLESH[2]));
        }
        if (h > 0.8 && x > -5) t.clr(x, top(x)); // 欠けた背の輪郭
      }
      // 首の喉元が食いちぎられて欠け、汁が垂れる
      const tx2 = Math.round((px + 1 - 10) / 2), ty2 = Math.round((py + 4 + (-14 + by)) / 2);
      t.clr(tx2, ty2); t.clr(tx2 + 1, ty2 + 1); t.p(tx2 + 1, ty2, HORSE_FLESH[2]); t.p(tx2 + 1, ty2 + 2, HORSE_FLESH[3]);
      // 脇腹の傷から垂れる汁
      t.p(-2, bot(-2) + 1, HORSE_FLESH[3]); t.p(-2, bot(-2) + 2, withA(HORSE_FLESH[3], 180));
      rotHide(t, 101);
    });
    part(b, (t) => { leg(t, false, false); leg(t, false, true); rotHide(t, 105); });
    return;
  }
  // 正面・背面。正面は縦長の顔をこちらへ向け、背面は丸い尻と垂れた尾。横向きと同じ腐れの印を置く。
  const Bn = BONE, FLh = HORSE_FLESH;
  const front = v === 0;
  const lift = rear ? -4 : 0;
  const cy = -15 + by + lift; // 胴の中心
  // 奥の脚（正面では後脚、背面では前脚）：胴の陰に少しのぞく
  part(b, (t) => {
    for (const x of [-4, 3]) {
      if (fallen) { t.line(x, cy + 3, x + (x < 0 ? -2 : 2), -1, H[3]); continue; }
      const up = pose === 'walk' && wrap(f + (x < 0 ? 2 : 0), 4) === 1 ? 1 : 0;
      t.vl(x, cy + 3, -1 - up, H[3]);
      if (!front) t.p(x + (x < 0 ? -1 : 1), -6, H[3]); // 背面の後脚は飛節が外へ張る
      t.p(x, -1 - up, HOOF);
    }
    rotHide(t, 111);
  });
  // 手前の脚（正面では前脚、背面では後脚）
  part(b, (t) => {
    for (const x of [-3, 1]) {
      const near = x < 0; // 画面の左の脚（正面では近い前脚：脛が骨だけ）
      if (fallen) { t.line(x, cy + 4, x + (near ? -3 : 3), -2, H[2]); t.line(x + (near ? -3 : 3), -2, x + (near ? -1 : 1), -1, H[2]); continue; }
      if (rear && front) {
        // 前脚を胸の前へ掻き上げる
        t.line(x, cy + 3, x + (near ? -1 : 1), cy - 1, H[1]); t.line(x + (near ? -1 : 1), cy - 1, x, cy + 2, H[2]);
        t.p(x, cy + 3, HOOF);
        continue;
      }
      const up = pose === 'walk' && wrap(f + (near ? 0 : 2), 4) === 1 ? 1 : 0;
      const spread = gallop ? (near ? -1 : 1) : 0;
      const kneeY = front ? -7 : -6;
      for (let y = cy + 4; y <= -1 - up; y++) {
        const k = y === kneeY - up;
        const xx = x + (y > kneeY ? spread : 0);
        const bone = front && near && y > kneeY - up;
        t.p(xx, y, bone ? Bn[1] : k ? H[0] : H[1]);
        t.p(xx + 1, y, bone ? Bn[2] : k ? H[1] : H[2]);
        if (k) t.p(near ? xx - 1 : xx + 2, y, front ? H[2] : H[1]); // 膝（背面は飛節）の張り
      }
      t.hl(x + spread, x + spread + 1, -1 - up, HOOF);
    }
    rotHide(t, 113);
  });
  // 胴：正面は広い胸、背面は丸い尻
  part(b, (t) => {
    const rx = front ? 5.2 : 6.2, ry = front ? 4.6 : 5.2;
    t.ell(-0.5, cy + 0.5, rx, ry, (_x, _y, u, w) => {
      if (u * -0.6 + w * -0.8 > 0.5) return H[0];
      if (u > 0.55 || w > 0.6) return H[2];
      return H[1];
    });
    if (front) {
      // 胸の皮が裂け、肉と、胸骨の先がのぞく
      t.ell(1.5, cy + 1.5, 2, 2, (x, y) => (hash(x, y, 115) < 0.25 ? null : FLh[2]));
      t.p(1, cy + 1, Bn[1]); t.p(2, cy + 2, Bn[2]);
      // 腐れた胸帯と錆びた留め金
      t.hl(-5, 3, cy - 2, HORSE_TACK); t.p(-2, cy - 2, RUSTY[0]);
    } else {
      // 突き出た腰骨と、肉の抜けた尻の傷
      t.p(-5, cy - 4, Bn[1]); t.p(-4, cy - 5, Bn[0]); t.p(4, cy - 4, Bn[1]); t.p(3, cy - 5, Bn[0]);
      t.ell(-2.5, cy + 0.5, 2, 1.6, FLh[2]); t.p(-3, cy, Bn[2]); t.p(-2, cy + 1, Bn[1]);
      t.vl(-1, cy - 4, cy + 3, H[3]); // 背骨の筋
      // 尾：尻の高い所から垂れる、ぼろぼろの毛（尾骨がのぞく）
      const sw = pose === 'walk' ? f % 2 : gallop ? 1 : 0;
      t.p(-1, cy - 5, Bn[1]);
      for (let y = cy - 4; y <= cy + 7; y++) {
        const x = -1 + (y > cy + 2 ? sw : 0);
        if (hash(1, y, 117) < 0.15) continue;
        t.p(x, y, y < cy - 1 ? Bn[2] : H[3]);
        if (y > cy + 1 && hash(2, y, 117) < 0.5) t.p(x + 1, y, H[2]);
      }
    }
    // 腹から垂れる肉と皮
    for (const x of [-4, -2, 1, 3]) {
      const len = 1 + Math.floor(hash(x, 9, 119) * 3) + (pose === 'walk' && (x + f) % 3 === 0 ? 1 : 0);
      for (let j = 1; j <= len; j++) t.p(x, Math.round(cy + ry - 0.5) + j, j === len ? FLh[3] : FLh[2]);
    }
    // 欠けた輪郭
    for (let x = -5; x <= 4; x++) if (hash(x, 3, 121) > 0.82) t.clr(x, Math.round(cy - ry + 0.5));
    rotHide(t, 123);
  });
  // 首と頭
  part(b, (t) => {
    const droop = pose === 'walk' || pose === 'guard' ? 2 : 0;
    const top = (rear ? -36 : gallop ? -28 : -32 + droop) + by; // 額の上端
    if (!front) {
      // 背面：尻の上に、首の付け根と頭の後ろ、耳が少し見える
      const ny = cy - 5;
      t.rect(-2, top + 4, 3, ny - top - 4, H[2]);
      t.hl(-2, 0, top + 4, H[1]);
      t.p(-3, top + 2, H[2]); t.p(-3, top + 3, H[3]); t.p(1, top + 2, H[2]); t.p(1, top + 3, H[3]); // 耳
      t.p(-2, top + 7, H[3]); t.p(0, top + 9, Bn[2]); // 首の傷と骨
      rotHide(t, 125);
      return;
    }
    // 首：胸の上から頭の後ろへ（頭に隠れる）
    t.rect(-2, top + 8, 4, cy - 4 - (top + 8), H[2]);
    // 顔：額は広く（両端に目）、頬から鼻面へ細まり、鼻先で少し広がる。皮の落ちた所は鼻筋と片目のまわりだけ。
    const rows = 11;
    const span = (j: number): [number, number] => (j === 0 ? [-2, 1] : j <= 3 ? [-3, 2] : j <= 5 ? [-2, 2] : j <= 9 ? [-2, 1] : [-2, 1]);
    for (let j = 0; j < rows; j++) {
      const [x0, x1] = span(j);
      for (let x = x0; x <= x1; x++) {
        let c = x === x0 ? H[0] : x === x1 ? H[2] : H[1];
        if (j >= 6 && x === -1) c = H[2]; // 鼻筋の陰
        t.p(x, top + j, c);
      }
    }
    // 皮の落ちた所：鼻筋の骨と、右目のまわりの頭蓋（明るすぎないよう、陰の骨色を多く）
    for (let j = 2; j <= 8; j++) t.p(0, top + j, j === 2 ? Bn[0] : Bn[2]);
    t.p(1, top + 2, Bn[1]); t.p(2, top + 3, Bn[2]); t.p(1, top + 4, Bn[2]); t.p(1, top + 3, SLIT); // 眼窩
    // 目：顔の両脇で、うっすら光る（左は濁った目、右は眼窩の奥の光）
    t.p(-3, top + 3, HORSE_EYE); t.p(-4, top + 3, HORSE_GLOW); t.p(-3, top + 2, HORSE_GLOW);
    t.p(1, top + 3, HORSE_GLOW);
    // 耳（左は立ち、右は千切れて短い）
    t.p(-2, top - 1, H[1]); t.p(-2, top - 2, H[2]); t.p(-3, top - 1, H[2]); t.p(1, top - 1, H[2]);
    // 鼻先と、外れかけた下顎：歯がのぞき、汁が垂れる
    const my = top + rows;
    t.p(-2, my - 1, SLIT); t.p(1, my - 1, SLIT); // 鼻の穴
    t.p(-1, my, Bn[0]); t.p(0, my, Bn[0]); // 上の歯
    t.hl(-2, 1, my + 2, H[2]); t.p(-1, my + 2, Bn[1]); t.p(1, my + 3, withA(hex('#4a2620'), 220)); // 垂れた下顎と汁
    t.p(-2, my + 1, SLIT); t.p(1, my + 1, SLIT); // 外れた顎の隙間
    // 腐れた頭絡
    t.hl(-3, 2, top + 5, HORSE_TACK); t.p(-3, top + 5, RUSTY[1]);
    if (rear) { t.p(-1, my + 4, withA(PALE, 130)); t.p(-2, my + 5, withA(PALE, 80)); } // 嘶きの息
    rotHide(t, 127);
  });
}

// 屍犬（設計書 §28）：飢えて死んだ犬の骸。屍馬と同じ腐れの色（斑の皮・裂けた肉・骨）。
// 背骨と肋が皮を突き上げ、首の毛は逆立ち、唇は腐れ落ちて歯茎と牙がむき出し。片目だけ白く光り、片耳は千切れ、尾は骨だけ。
const DOG_GUM = hex('#7a3a34');

function drawDog(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const H = HORSE, Bn = BONE, FL = HORSE_FLESH;
  if (pose === 'down') {
    part(b, (t) => {
      t.ell(0, -2.5, 7, 2, (_x, y) => (y <= -4 ? H[1] : H[2]));
      for (let x = -3; x <= 3; x += 2) t.p(x, -3, Bn[2]);
      t.line(-6, -2, -10, -1, H[2]); t.p(-11, -1, Bn[1]); t.p(-10, -2, Bn[0]); // 地に伏した頭と牙
      t.line(4, -1, 7, 0, H[3]); t.line(-3, -1, -5, 0, H[3]);
      t.line(7, -3, 10, -2, Bn[2]);
      rotHide(t, 131);
    });
    return;
  }
  const crouch = pose === 'attack' && f === 0; // 身を沈める（飛びかかる予兆）
  const leap = pose === 'attack' && f === 1; // 跳ぶ
  const bite = pose === 'attack' && f === 2; // 噛みつく
  const yelp = pose === 'stagger';
  const by = crouch ? 3 : leap ? -4 : yelp ? 1 : 0;
  if (v === 1) {
    // 横向き（左向き）。頭を低く下げ、肩を怒らせる。
    // 肩が盛り上がって胸は深く、腹は骨と皮だけに細く巻き上がる（飢えた犬の形）
    const top = (x: number) => (x <= -6 ? -10 : x <= -3 ? -12 : x <= 0 ? -11 : -10) + by;
    const bot = (x: number) => (x <= -4 ? -5 : x <= -2 ? -6 : x <= 4 ? -8 : -7) + by;
    const leg = (t: Buf, far: boolean, hind: boolean) => {
      const C = far ? H[3] : H[1], D = far ? H[3] : H[2];
      const x0 = hind ? (far ? 5 : 4) : (far ? -4 : -5);
      let sw = 0, up = 0;
      if (pose === 'walk') { const k = wrap(f + (hind ? 2 : 0) + (far ? 1 : 0), 4); sw = [-2, 0, 2, 0][k]; up = k === 1 ? 1 : 0; }
      if (leap) { sw = hind ? 4 : -4; up = 2; }
      if (crouch) sw = hind ? -1 : 1;
      const y0 = bot(x0);
      if (hind) {
        // 後脚：腿から飛節で後ろへ折れ、細い管が前へ戻る（近い一本は骨だけ）
        const hx = x0 + 2 + Math.round(sw / 3), hy = -3 - up + (crouch ? 1 : 0);
        t.line(x0, y0, hx, hy, C); t.line(x0 - 1, y0, hx - 1, hy, C);
        t.line(hx, hy, x0 + sw, -1 - up, !far ? Bn[2] : D);
        t.p(x0 + sw - 1, -1 - up, HOOF);
        return;
      }
      t.line(x0, y0, x0 + sw, -1 - up, C);
      t.p(x0 + sw, -1 - up, HOOF); t.p(x0 + sw - 1, -1 - up, HOOF);
    };
    part(b, (t) => { leg(t, true, false); leg(t, true, true); rotHide(t, 133); });
    part(b, (t) => {
      for (let x = -6; x <= 6; x++) for (let y = top(x); y <= bot(x); y++) {
        let c = y === top(x) ? H[0] : y === bot(x) ? H[2] : H[1];
        if (hash(x, y, 135) < 0.06) c = H[3];
        t.p(x, y, c);
      }
      // 肋が皮を突き上げ、脇腹の裂け目から肉がのぞく
      for (const rx of [-3, -1, 1]) t.line(rx, top(rx) + 1, rx - 1, bot(rx) - 1, H[3]);
      for (const rx of [-3, -1]) t.p(rx, top(rx) + 2, Bn[2]);
      t.p(1, bot(1) - 1, FL[2]); t.p(2, bot(2) - 1, FL[2]); t.p(2, bot(2), FL[3]);
      // 背骨の節と、骨盤のかど
      for (const x of [-4, 0, 4]) t.p(x, top(x) - 1, Bn[2]); // 背骨の節（少なく、のこぎりの歯に見えないように）
      t.p(5, top(5), Bn[1]);
      // 尾：骨だけ。後ろへ下がる
      const tw = pose === 'walk' ? f % 2 : 0;
      for (let i = 1; i <= 4; i++) t.p(6 + i, top(6) + Math.floor(i * 0.8) + (i > 2 ? tw : 0), i % 2 ? Bn[1] : Bn[2]);
      // 首：肩から前下へ、太く。毛が逆立つ
      const hx = (bite ? -13 : leap ? -12 : -11), hy = (crouch ? -8 : bite ? -10 : leap ? -12 : -10) + by - (crouch ? 3 : 0) + (yelp ? -2 : 0);
      t.line(-6, top(-6), hx + 2, hy, H[1]); t.line(-6, top(-6) + 1, hx + 2, hy + 1, H[1]); t.line(-6, top(-6) + 3, hx + 3, hy + 3, H[2]);
      t.p(-7, top(-6) - 1, H[3]); t.p(-8, top(-6) - 1, H[2]); // 首の後ろの逆立った毛（ひと房）
      // 頭：細長い鼻面。唇が腐れ落ちて、歯茎と牙がむき出し。
      t.rect(hx, hy, 3, 3, H[1]); t.hl(hx, hx + 2, hy, H[0]);
      const mouth = bite || leap ? 1 : 0; // 噛む時は口が開く
      t.hl(hx - 4, hx - 1, hy + 1, H[1]); // 鼻面の上
      t.hl(hx - 4, hx - 1, hy + 2, DOG_GUM); // むき出しの歯茎
      t.p(hx - 4, hy + 3, Bn[0]); t.p(hx - 2, hy + 3, Bn[0]); // 上の牙
      t.hl(hx - 4, hx - 1, hy + 3 + mouth, H[2]); t.p(hx - 3, hy + 3 + mouth, Bn[1]); // 下顎と牙
      if (mouth) t.p(hx - 2, hy + 3, SLIT);
      t.p(hx - 5, hy + 1, SLIT); // 鼻先
      t.p(hx + 1, hy + 1, HORSE_EYE); t.p(hx + 1, hy, HORSE_GLOW); // 片目だけ白く光る
      t.p(hx + 2, hy - 1, H[1]); t.p(hx + 2, hy - 2, H[2]); // 立った耳（もう片方は千切れて見えない）
      rotHide(t, 137);
    });
    part(b, (t) => { leg(t, false, false); leg(t, false, true); rotHide(t, 139); });
    return;
  }
  // 正面・背面
  const front = v === 0;
  part(b, (t) => {
    for (const x of front ? [-3, 2] : [-3, 2]) {
      const up = pose === 'walk' && wrap(f + (x < 0 ? 0 : 2), 4) === 1 ? 1 : 0;
      const spread = leap ? (x < 0 ? -1 : 1) : 0;
      t.line(x, -6 + by, x + spread, -1 - up, H[2]);
      t.p(x + spread, -1 - up, HOOF);
      if (!front && x < 0) t.p(x, -3, Bn[2]); // 骨のぞく飛節
    }
    for (const x of [-2, 1]) t.vl(x, -5 + by, -1, H[3]); // 奥の脚
    rotHide(t, 141);
  });
  part(b, (t) => {
    // 胴：肩を怒らせた胸（背面は尻）。背骨の節が出る
    t.ell(-0.5, -8.5 + by, 3.8, 2.8, (_x, _y, u, w) => (u * -0.6 + w * -0.8 > 0.5 ? H[0] : u > 0.5 || w > 0.5 ? H[2] : H[1]));
    t.p(-1, -11 + by, Bn[2]); t.p(0, -11 + by, Bn[1]);
    if (front) {
      // 頭：低く突き出し、むき出しの歯茎と牙、片目だけ光る、片耳は千切れて短い
      const hy = (crouch ? -6 : leap ? -12 : -9) + by;
      t.rect(-2, hy - 3, 4, 3, H[1]); t.hl(-2, 1, hy - 3, H[0]);
      t.hl(-2, 1, hy, DOG_GUM); t.p(-2, hy + 1, Bn[0]); t.p(1, hy + 1, Bn[0]); t.p(-1, hy + 1, Bn[1]); t.p(0, hy + 1, Bn[1]); // 牙
      if (bite || leap) t.hl(-1, 0, hy + 2, SLIT);
      t.p(-2, hy - 2, HORSE_EYE); t.p(-3, hy - 2, HORSE_GLOW); t.p(1, hy - 2, H[3]); // 片目
      t.p(-3, hy - 4, H[1]); t.p(-3, hy - 5, H[2]); t.p(2, hy - 4, H[2]); // 耳
      for (const x of [-3, 2]) t.p(x, hy - 3 + 1, H[3]); // 逆立った毛
      t.p(1, -7 + by, FL[2]); t.p(1, -6 + by, FL[3]); // 胸の裂け目
    } else {
      // 背面：骨だけの尾が垂れ、尻の肉が抜けて骨盤がのぞく。頭と耳が肩の上に少し
      t.p(-1, -10 + by, Bn[1]);
      for (let i = 0; i < 4; i++) t.p(-1 + (i > 1 && pose === 'walk' ? f % 2 : 0), -9 + by + i, i % 2 ? Bn[2] : Bn[1]);
      t.p(-3, -9 + by, FL[2]); t.p(2, -9 + by, Bn[2]);
      t.p(-3, -13 + by, H[2]); t.p(2, -13 + by, H[2]); t.hl(-2, 1, -12 + by, H[2]);
    }
    rotHide(t, 143);
  });
}

// 屍喰い鴉（設計書 §28）：死者の肉を食って穢れた鴉。羽はぼろぼろに抜けて、ところどころ骨と腐れた地肌がのぞく。
// 目は白く濁って光る。黒に近い羽（わずかに紫）に、骨・肉・目だけを浮かせる。翼を広げて 10 ほど。
const CROW = ramp('#28252c', 0.22, 0.4);
const CROW_BEAK = ramp('#5a544a', 0.3, 0.36);

/** 鴉の翼（肩から先へ、ぼろぼろの風切り羽）。dy は翼の先の上下（負で上）。骨は翼の前縁にのぞく。 */
function crowWing(t: Buf, sx: number, sy: number, dir: number, dy: number, salt: number, span = 5): void {
  const C = CROW, Bn = BONE;
  for (let i = 1; i <= span; i++) {
    const x = sx + dir * i, y = sy + Math.round((dy * i) / span);
    t.p(x, y, i <= 2 ? C[1] : C[0]); // 前縁
    // 風切り羽：前縁から垂れる。ところどころ抜けて隙間がある
    const len = i === span ? 0 : i >= span - 1 ? 1 : 2;
    for (let k = 1; k <= len; k++) if (hash(i, k, salt) > 0.28) t.p(x, y + k, k === len ? C[3] : C[2]);
  }
  t.p(sx + dir * 2, sy + Math.round((dy * 2) / span), Bn[1]); // 羽の抜けた所にのぞく骨
}

function drawCrow(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const C = CROW, K = CROW_BEAK, Bn = BONE;
  if (pose === 'down') {
    // 落ちた鴉：仰向けに転がり、翼を地に投げ出す
    part(b, (t) => {
      t.ell(0, -1.5, 2.5, 1.2, (_x, y) => (y <= -2 ? C[1] : C[2]));
      t.line(-2, -1, -6, 0, C[2]); t.line(2, -1, 6, -1, C[2]);
      t.p(-4, -1, Bn[2]); t.p(-3, -2, C[3]); t.p(3, -2, HORSE_FLESH[2]);
      t.p(-3, 0, K[1]); t.p(-4, 0, K[2]); // 嘴
      t.p(1, -3, Bn[1]); t.p(0, -3, Bn[2]); // 天を向いた足
    });
    return;
  }
  const flying = pose === 'walk' || pose === 'attack';
  const warn = pose === 'attack' && f === 0; // 急降下の前に舞い上がる（翼を高く上げ、嘴を開く）
  const dive = pose === 'attack' && f > 0; // 急降下（翼をすぼめる）
  const pecking = pose === 'stagger' && f % 2 === 1; // 地に降りて、ついばむ
  // 羽ばたき：上・中・下・中
  const flap = warn ? -4 : dive ? -1 : pose === 'walk' ? [-4, -1, 2, -1][wrap(f, 4)] : 0;
  if (v === 1) {
    // 横向き（左向き）。羽ばたく翼は横からは上下に伸びる形に見える。
    const by = flying ? -5 : -4;
    const sideWing = (t: Buf, dy: number, salt: number, far: boolean) => {
      // 肩から翼の先へ、前縁は後ろへ傾く。先は風切り羽が抜けて指のように分かれる。
      const n = Math.max(1, Math.abs(dy)), sg = Math.sign(dy) || -1;
      const y0 = sg < 0 ? by - 1 : by + 1;
      for (let i = 0; i <= n; i++) {
        const y = y0 + sg * i, lx = -1 + Math.round(i * 0.45);
        if (i === n && n >= 3) {
          // 抜けて分かれた風切り羽
          for (const [fx, fy] of [[0, 0], [2, 0], [3, 1]] as const) t.p(lx + fx, y - sg * fy, far ? C[3] : fx ? C[2] : C[1]);
          continue;
        }
        const w = i === 0 ? 4 : Math.max(1, 3 - Math.floor(i / 2));
        for (let x = lx; x <= lx + w; x++) {
          if (i > 0 && x === lx + w && hash(x, i, salt) < 0.5) continue; // 抜けた羽
          t.p(x, y, far ? C[3] : x === lx ? C[1] : C[2]);
        }
      }
      if (!far && n >= 3) t.p(-1 + Math.round(2 * 0.45), y0 + sg * 2, Bn[2]); // 前縁にのぞく骨
    };
    const dy = dive ? -1 : warn ? -6 : pose === 'walk' ? [-6, -2, 4, -2][wrap(f, 4)] : 0;
    if (flying) part(b, (t) => sideWing(t, dy, 151, true));
    part(b, (t) => {
      // 胴：まるい卵形。羽の抜けた腹から腐れた地肌と肋がのぞく（とまっている時は胸を起こす）
      const cy = flying ? by : -3;
      t.ell(flying ? 0.5 : 1, cy, 2.5, flying ? 1.5 : 1.8, (x, y) => (y < cy ? C[1] : hash(x, y, 153) < 0.2 ? C[3] : C[2]));
      t.p(0, cy + 1, HORSE_ROT[0]); t.p(1, cy + 1, Bn[2]);
      // 尾：ぼろぼろの扇（とまっている時は後ろ下へ）
      if (flying) { t.p(3, by, C[1]); t.p(4, by, C[2]); t.p(5, by, C[3]); t.p(4, by + 1, C[3]); }
      else { t.p(4, -3, C[1]); t.p(5, -2, C[2]); t.p(6, -2, C[3]); t.p(5, -1, C[3]); }
      // 頭と太い嘴（ついばむ時は地面へ下がる）
      const hx = flying ? -3 : pecking ? -3 : -2, hy = flying ? by - 1 : pecking ? -2 : -6;
      t.rect(hx - 1, hy - 1, 2, 2, C[1]); t.p(hx, hy - 1, C[0]);
      if (!flying) t.p(hx + (pecking ? 1 : 0), hy + 1, C[2]); // 首
      t.p(hx - 2, hy, K[1]); t.p(hx - 3, hy + (pecking ? 1 : 0), K[2]);
      if (warn) t.p(hx - 2, hy + 1, K[2]); // 開いた嘴
      t.p(hx - 1, hy - 1, HORSE_EYE); // 白く濁って光る目
      t.p(hx - 1, hy - 2, HORSE_GLOW);
      if (!flying) {
        // たたんだ翼（羽が抜けて骨がのぞく）と、細い脚
        t.hl(0, 3, -4, C[1]); t.p(2, -3, Bn[2]); t.p(4, -2, C[3]);
        t.p(0, -1, K[2]); t.p(2, -1, K[3]);
        t.hl(-1, 0, 0, K[2]); t.p(2, 0, K[3]);
      }
      if (dive) { t.hl(-1, 3, by - 1, C[1]); t.p(2, by - 1, Bn[2]); t.p(4, by - 1, C[2]); } // すぼめた翼
    });
    if (flying && !dive) part(b, (t) => sideWing(t, dy, 157, false));
    return;
  }
  // 正面・背面：翼を左右に広げる
  const front = v === 0;
  part(b, (t) => {
    const by = flying ? -5 : -4;
    if (flying) {
      const span = dive ? 3 : 5;
      crowWing(t, -1, by - 1, -1, flap, 161, span);
      crowWing(t, 1, by - 1, 1, flap, 163, span);
    }
    t.ell(0, by, 1.6, flying ? 1.6 : 2.2, (x, y) => (y < by ? C[1] : hash(x, y, 165) < 0.2 ? C[3] : C[2]));
    t.p(front ? 1 : -1, by + 1, front ? HORSE_FLESH[2] : Bn[2]); // 羽の抜けた所
    // 尾（背面で見える）
    if (!front) { t.p(0, by + 2, C[2]); t.p(-1, by + 3, C[3]); t.p(1, by + 3, C[3]); }
    // 頭
    const hy = pecking ? by + 1 : by - 2;
    t.rect(-1, hy - 1, 2, 2, C[1]);
    if (front) {
      t.p(-1, hy - 1, HORSE_EYE); t.p(0, hy - 1, C[2]); // 片目だけ光る
      t.p(0, hy + 1, K[1]); t.p(0, hy + 2, K[2]); // 嘴は手前へ
      if (warn) t.p(-1, hy + 1, K[2]);
    } else t.p(0, hy - 1, Bn[2]); // 後頭部の禿げた骨
    if (!flying) { t.p(-1, -1, K[2]); t.p(1, -1, K[2]); t.p(-1, 0, K[2]); t.p(1, 0, K[2]); }
  });
}

// 死者の荷車（設計書 §28）：屍者二体が引く、古い木の荷車。荷台に亡骸が積み重なり、手足がはみ出して揺れる。
// 板は腐れて黒ずみ、一枚抜けている。車輪は歪んで、鉄の輪は錆びている。長さ 36・高さ 20 ほど。
const CART_WOOD = ramp('#4c3b2a', 0.22, 0.36);
const CART_RAG = ramp('#4a4438', 0.2, 0.34);

/** 荷台に積み重なった亡骸（横向き）。x0..x1 の荷台の上に、横たわった体が三つ重なる。 */
function corpseHeap(t: Buf, x0: number, x1: number, top: number, f: number): void {
  const S = ZSKIN, R = CART_RAG;
  // 一体：布の胴（ぼろの濃淡）、灰緑の頭、少しだけ見える腕
  const body = (bx0: number, bx1: number, y: number, headLeft: boolean, salt: number) => {
    for (let x = bx0; x <= bx1; x++) {
      t.p(x, y - 2, hash(x, salt, 185) < 0.3 ? R[0] : R[1]);
      t.p(x, y - 1, hash(x, salt, 187) < 0.25 ? S[2] : R[2]);
    }
    const hx = headLeft ? bx0 - 2 : bx1 + 1;
    t.rect(hx, y - 3, 2, 2, S[1]); t.p(hx + (headLeft ? 0 : 1), y - 3, S[0]);
    t.p(headLeft ? hx - 1 : hx + 2, y - 2, S[2]); // 垂れた顎
    t.p(hx + (headLeft ? 1 : 0), y - 2, SLIT); // 落ちくぼんだ目
  };
  body(x0 + 2, x0 + 11, top, true, 1);
  body(x0 + 13, x1 - 1, top, false, 2);
  body(x0 + 7, x0 + 17, top - 2, true, 3);
  // 重なりの影
  t.p(x0 + 12, top - 1, SLIT); t.p(x0 + 18, top - 3, SLIT);
  // 荷台の横から垂れて揺れる腕
  const sw = f % 2;
  t.vl(x0 + 9, top, top + 4, S[2]); t.p(x0 + 9 + sw, top + 5, S[1]);
  // 後ろからはみ出す足（裸足の足先）
  t.line(x1, top - 2, x1 + 4, top - 1, R[2]); t.p(x1 + 5, top - 1, S[1]); t.p(x1 + 5, top - 2, S[2]);
  // 上に突き出た、こわばった腕
  t.line(x0 + 14, top - 4, x0 + 16, top - 7, S[2]); t.p(x0 + 17, top - 8, S[1]);
}

/** 歪んだ車輪（横から見た丸）。spin は輻（や）の回り具合。 */
function cartWheel(t: Buf, cx: number, cy: number, r: number, spin: number, far: boolean): void {
  const W = CART_WOOD, rim = far ? IRON[3] : IRON[2];
  t.ell(cx, cy, r, r - 0.6, (x, y) => {
    const d = Math.hypot(x - cx, (y - cy) * 1.1);
    return d > r - 1.2 ? (hash(x, y, 175) < 0.25 ? RUSTY[2] : rim) : null;
  });
  for (let i = 0; i < 4; i++) {
    const a = spin + (i * Math.PI) / 4;
    t.line(Math.round(cx - Math.cos(a) * (r - 1)), Math.round(cy - Math.sin(a) * (r - 1)), Math.round(cx + Math.cos(a) * (r - 1)), Math.round(cy + Math.sin(a) * (r - 1)), far ? W[3] : W[2]);
  }
  t.p(cx, cy, far ? W[3] : W[1]);
}

function drawCart(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const W = CART_WOOD, S = ZSKIN;
  const loaded = pose !== 'guard';
  if (pose === 'down') {
    // 壊れた荷車：傾いて崩れた荷台、外れた車輪、こぼれた骨
    part(b, (t) => {
      t.rect(-14, -6, 22, 4, W[2]); t.hl(-14, 7, -6, W[1]);
      for (let x = -12; x <= 6; x += 4) t.vl(x, -5, -3, W[3]);
      t.line(8, -6, 14, -2, W[2]); t.line(-14, -5, -22, -2, W[2]);
      cartWheel(t, 12, -5, 5, 0.4, false);
      for (const [x, y] of [[-8, -7], [-4, -8], [1, -7], [-2, -1], [4, -1]] as const) t.p(x, y, BONE[1]);
      t.p(-6, -7, BONE[2]); t.p(3, -8, BONE[0]);
    });
    return;
  }
  const spin = (wrap(f, 4) * Math.PI) / 8;
  if (v === 1) {
    // 横向き（左向き＝引き手の方）
    part(b, (t) => cartWheel(t, 3, -6, 6, spin + 0.2, true));
    part(b, (t) => {
      // 荷台：腐れた板。一枚抜けて、中の亡骸がのぞく
      for (let y = -16; y <= -9; y++) for (let x = -15; x <= 14; x++) {
        let c = y === -16 ? W[0] : y === -9 ? W[3] : (y + 16) % 3 === 0 ? W[2] : W[1];
        if (hash(x, y, 177) < 0.08) c = W[3];
        t.p(x, y, c);
      }
      for (const x of [-15, -5, 5, 14]) t.vl(x, -16, -9, W[2]); // 柱
      t.hl(-2, 3, -13, loaded ? S[2] : SLIT); t.hl(-2, 3, -12, SLIT); // 抜けた板
      // 轅：引き手の腰へ
      t.line(-15, -12, -26, -11, W[1]); t.line(-15, -11, -26, -10, W[2]);
      // 後ろの支え木
      t.line(13, -9, 15, -2, W[2]);
      if (loaded) corpseHeap(t, -13, 12, -16, f);
      else { t.p(-8, -17, S[2]); t.p(6, -17, CART_RAG[2]); } // 空の荷台に残る布切れ
    });
    part(b, (t) => cartWheel(t, 0, -6, 6, spin, false));
    return;
  }
  // 正面（v=0、こちらへ来る）・背面（v=3）：荷台の端の板と、左右の車輪
  const front = v === 0;
  part(b, (t) => {
    for (const sx of [-1, 1]) {
      // 車輪は横から見て細い楕円
      // 車輪は斜め前から見えて、細い楕円になる（輪の内側に輻がのぞく）
      t.ell(sx * 12, -6, 2.6, 6, (x, y) => (Math.abs(x - sx * 12) < 1.2 && Math.abs(y + 6) < 4.5 ? W[3] : y < -10 ? IRON[1] : hash(x, y, 189) < 0.2 ? RUSTY[2] : IRON[2]));
      t.p(sx * 12, -6, W[1]);
    }
    t.hl(-10, 10, -6, W[3]); // 車軸
    for (let y = -17; y <= -9; y++) for (let x = -11; x <= 11; x++) {
      let c = y === -17 ? W[0] : y === -9 ? W[3] : (y + 17) % 3 === 0 ? W[2] : W[1];
      if (hash(x, y, 179) < 0.08) c = W[3];
      t.p(x, y, c);
    }
    t.vl(-11, -17, -9, W[2]); t.vl(11, -17, -9, W[2]); t.vl(0, -17, -9, W[2]);
    if (front) {
      // 轅：こちら（引き手）へ伸びる
      t.line(-6, -9, -7, -2, W[1]); t.line(6, -9, 7, -2, W[1]);
    }
    if (loaded) {
      // 端の板の上に盛り上がった亡骸
      for (let x = -10; x <= 10; x++) {
        const h = 3 + Math.round(1.6 * Math.cos(x * 0.3) + hash(x, 2, 181) * 1.5);
        for (let y = -17 - h; y < -17; y++) {
          const k = hash(x >> 1, y, 183);
          t.p(x, y, y === -17 - h ? (k < 0.5 ? S[0] : CART_RAG[0]) : k < 0.4 ? S[1] : k < 0.75 ? CART_RAG[1] : CART_RAG[2]);
        }
      }
      const sw = f % 2;
      if (front) {
        // 前の縁に垂れた頭と、腕
        t.rect(-4, -18, 3, 3, S[1]); t.p(-3, -17, SLIT); t.p(-4, -16, SLIT);
        t.vl(5, -17, -12, S[1]); t.p(5 + sw, -11, S[0]);
      } else {
        // 後ろからはみ出した二本の足
        t.vl(-4, -17, -12, S[1]); t.p(-4, -11, S[2]);
        t.vl(3, -17, -13, CART_RAG[1]); t.p(3 + sw, -12, S[1]);
      }
    }
  });
}

// 弔い鐘（設計書 §28）：墓所の小さな鐘楼から落ちた古い鐘が、朽ちた木の櫓に吊られている。綱はなく、舌がひとりでに揺れる。
// 鐘は錆びて緑青を吹き、口の縁は欠け、ひびが一本走る。足元には骨が散る。高さ 34 ほど。
const BELL_METAL = ramp('#55634f', 0.26, 0.4);
const BELL_RUST = ramp('#6a4630', 0.2, 0.34);

function drawBell(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const W = CART_WOOD, M = BELL_METAL, Bn = BONE;
  if (pose === 'down') {
    // 崩れ落ちた櫓と、割れて横倒しの鐘
    part(b, (t) => {
      t.line(-14, -2, 6, -4, W[2]); t.line(-6, -1, 13, -3, W[1]); t.line(-10, -3, -2, -9, W[2]);
      t.ell(2, -5, 5, 4, (x, y) => (x === 1 || (x === 3 && y < -5) ? SLIT : y < -6 ? M[0] : hash(x, y, 191) < 0.25 ? BELL_RUST[1] : M[1]));
      t.vl(7, -8, -2, M[2]); // 口の縁
      for (const [x, y] of [[-12, 0], [-8, 1], [10, 0], [12, -1]] as const) t.p(x, y, Bn[1]);
    });
    return;
  }
  // 揺れ：予兆の間、吊り元を軸に左右へ
  const ang = pose === 'attack' ? [-0.28, 0, 0.28, 0][wrap(f, 4)] : 0;
  const side = v === 1;
  const px = side ? 5 : 12; // 柱の開き（横からは狭く見える）
  part(b, (t) => {
    // 奥の柱（横向きの時だけ、もう一組が暗く見える）
    if (side) { t.line(-px + 2, 0, -2, -31, W[3]); t.line(px + 2, 0, 4, -31, W[3]); }
    // 櫓：開いた二本の柱と、梁。腐れて黒ずみ、ささくれている
    const tx = side ? 3 : 5;
    t.line(-px - 3, 0, -tx, -31, W[2]); t.line(-px - 2, 0, -tx + 1, -31, W[1]);
    t.line(px + 3, 0, tx, -31, W[2]); t.line(px + 2, 0, tx - 1, -31, W[1]);
    t.hl(-tx - 3, tx + 3, -32, W[0]); t.hl(-tx - 3, tx + 3, -31, W[2]); t.p(-tx - 4, -32, W[3]); t.p(tx + 4, -31, W[3]);
    if (!side) t.line(-px + 1, -10, px - 1, -10, W[3]); // 貫き
    // 足元に散る骨と、黒ずんだ土
    for (const [x, y] of [[-10, 0], [-6, 1], [7, 0], [11, 1], [3, 2]] as const) t.p(x, y, Bn[hash(x, y, 193) < 0.5 ? 1 : 2]);
    t.p(-7, 0, Bn[0]); t.p(8, -1, Bn[2]);
  });
  part(b, (t) => {
    // 鐘：吊り元（0, -30）を軸に揺れる。上はすぼまり、口は広がる
    const ox = 0, oy = -30;
    const at = (x: number, y: number, c: Col) => {
      const dy = y - oy;
      t.p(Math.round(ox + x * Math.cos(ang) - dy * Math.sin(ang)), Math.round(oy + x * Math.sin(ang) + dy * Math.cos(ang)), c);
    };
    // 鐘の形：丸い頭、まっすぐな胴、口で広がる（上から一行ずつの半幅）
    const HW = [2, 3, 4, 4, 4, 4, 4, 4, 5, 5, 6, 7, 7];
    for (let i = 0; i < HW.length; i++) {
      const y = -29 + i, hw = HW[i];
      for (let x = -hw; x <= hw; x++) {
        let c = x <= -hw + 1 ? M[0] : x >= hw - 1 ? M[2] : M[1];
        if (i === 0 && Math.abs(x) === hw) c = M[2];
        if (i === 8) c = x <= -hw + 1 ? M[0] : M[0]; // 胴の帯（明るい筋）
        if (i !== 8 && hash(x, y, 195) < 0.12) c = BELL_RUST[1]; // 錆
        if (i === HW.length - 1) c = Math.abs(x) <= hw - 1 ? (x === 2 ? SLIT : M[3]) : M[2]; // 口の縁（一か所欠ける）
        at(x, y, c);
      }
    }
    at(0, -30, IRON[2]); at(-1, -30, IRON[3]); at(1, -30, IRON[3]); // 吊り金具
    for (let y = -27; y <= -21; y++) at(Math.round((y + 27) * 0.4) - 1, y, SLIT); // 一本のひび
    // 舌：口の下にのぞき、鐘より遅れて揺れる
    const tx = Math.round(Math.sin(-ang * 1.6) * 3);
    t.p(tx, -16, IRON[2]); t.p(tx, -15, IRON[3]);
    at(-2, -26, HORSE_GLOW); // 鈍い照り（緑がかって光る）
  });
}

// 背骨の長虫（設計書 §28）：古戦場の無数の背骨が数珠のようにつながった骨の虫。頭は獣の頭蓋で、顎が左右に開く。
// 節ごとに肋骨が脚のように両脇へ出て、地を掻く。骨の色に古い血の黒ずみ。高さ 6 ほど。
const WORM_STAIN = hex('#4a2a22');

/** 長虫の頭（獣の頭蓋）。 */
function drawWormHead(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const Bn = BONE;
  if (pose === 'down') {
    part(b, (t) => {
      t.ell(0, -2, 3, 1.6, (_x, y) => (y < -2 ? Bn[1] : Bn[2]));
      t.hl(-5, -2, -1, Bn[2]); t.p(-1, -2, SLIT); t.p(-4, -1, Bn[3]);
    });
    return;
  }
  const rear = pose === 'attack' && f === 0; // 頭を持ち上げる（噛む前）
  const bite = pose === 'attack' && f >= 1; // 低く突っ込んで噛む
  const lift = rear ? -3 : bite ? 1 : 0;
  const scut = pose === 'walk' ? f % 2 : 0;
  if (v === 1) {
    // 横向き（左向き）：長い鼻面の頭蓋。下顎は噛む時に大きく開く
    part(b, (t) => {
      const y0 = -4 + lift;
      t.ell(1.5, y0 - 1, 2.5, 2, (_x, y) => (y < y0 - 1 ? Bn[0] : Bn[1])); // 頭頂
      t.hl(-5, 0, y0, Bn[1]); t.hl(-5, -1, y0 - 1, Bn[0]); // 鼻面
      t.p(0, y0 - 1, SLIT); t.p(0, y0 - 2, HORSE_GLOW); // 眼窩の鈍い光
      t.p(-4, y0 - 1, SLIT); // 鼻の穴
      for (let x = -5; x <= -1; x += 2) t.p(x, y0 + 1, Bn[0]); // 上の歯
      const jaw = bite || rear ? 2 : 1;
      t.line(-4, y0 + jaw, 1, y0 + 1, Bn[2]); // 下顎
      if (bite || rear) for (let x = -4; x <= -2; x += 2) t.p(x, y0 + jaw - 1, Bn[0]);
      t.p(2, y0, WORM_STAIN); t.p(-2, y0, Bn[3]);
      // 頭の下の肋骨の脚
      t.line(1, y0 + 1, 0 - scut, 0, Bn[2]); t.line(3, y0 + 1, 3 + scut, 0, Bn[3]);
    });
    return;
  }
  const front = v === 0;
  part(b, (t) => {
    const y0 = -5 + lift;
    // 頭蓋の丸み
    t.ell(0, y0, 2.5, 2, (_x, y) => (y < y0 ? Bn[0] : Bn[1]));
    if (front) {
      t.p(-1, y0, SLIT); t.p(1, y0, SLIT); t.p(-1, y0 - 1, HORSE_GLOW); t.p(1, y0 - 1, HORSE_GLOW); // 眼窩
      t.p(0, y0 + 1, SLIT); // 鼻の穴
      // 左右に開く顎（噛む時は大きく）
      const w = bite || rear ? 5 : 3;
      t.line(-1, y0 + 2, -w, y0 + 3, Bn[1]); t.line(1, y0 + 2, w, y0 + 3, Bn[1]);
      t.p(-w, y0 + 2, Bn[0]); t.p(w, y0 + 2, Bn[0]); // 顎の先の牙
      t.p(-w + 1, y0 + 4, Bn[2]); t.p(w - 1, y0 + 4, Bn[2]);
    } else {
      t.p(0, y0 + 2, Bn[2]); t.p(0, y0 + 3, Bn[1]); // 首の骨
      t.p(-1, y0 - 1, WORM_STAIN);
    }
    // 肋骨の脚
    t.line(-2, y0 + 2, -4 - scut, 0, Bn[2]); t.line(2, y0 + 2, 4 + scut, 0, Bn[2]);
  });
}

/** 長虫の胴の一節（背骨一つと、脚のような肋骨一対）。i は頭からの番号、f は脚の動き。 */
export function wormSegSprite(i: number, f: number, down = false): Sprite {
  const ff = down ? 0 : wrap(f + i, 2);
  const key = `wormseg|${i % 3}|${ff}|${down ? 1 : 0}`;
  const hit = undeadCache.get(key);
  if (hit) return hit;
  const b = makeBuf(16, 12, 8, 10);
  const Bn = BONE;
  part(b, (t) => {
    if (down) {
      t.hl(-1, 1, -1, Bn[2]); t.p(-3, 0, Bn[3]); t.p(3, -1, Bn[3]);
      return;
    }
    // 椎骨：丸い椎体と、上へ突き出た棘
    t.rect(-1, -4, 3, 2, Bn[1]); t.hl(-1, 1, -4, Bn[0]); t.p(0, -5, Bn[1]);
    if (i % 3 === 1) t.p(1, -3, WORM_STAIN); // 古い血の黒ずみ
    // 肋骨の脚：両脇へ曲がって地を掻く（一つおきに前後へ）
    const s = ff ? 1 : -1;
    t.line(-1, -3, -3, -2, Bn[2]); t.line(-3, -2, -4 + s, 0, Bn[2]);
    t.line(1, -3, 3, -2, Bn[2]); t.line(3, -2, 4 - s, 0, Bn[2]);
  });
  const sp = b.sprite();
  undeadCache.set(key, sp);
  return sp;
}

// 穢れの樹（設計書 §28）：根に死者を抱え込んだ、黒く枯れた大木。幹は捩じれ、裂け目から骨と腐れた手がのぞく。
// 根元には亡骸が半ば呑まれ、枝には布切れが垂れる。高さ 48 ほど。
const TREE_BARK = ramp('#3a302a', 0.2, 0.4);
const TREE_SKIN = ramp('#5f6a52', 0.2, 0.34);

function drawTree(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const W = TREE_BARK, Bn = BONE, S = TREE_SKIN, R = CART_RAG;
  if (pose === 'down') {
    // 倒れた樹：折れた切り株と、横たわる幹
    part(b, (t) => {
      t.rect(-4, -6, 8, 6, W[2]); t.hl(-4, 3, -6, W[0]); t.p(-2, -7, W[1]); t.p(2, -7, W[2]);
      t.line(4, -3, 26, -1, W[1]); t.line(4, -2, 26, 0, W[2]); t.line(5, -4, 24, -2, W[2]);
      t.line(16, -2, 20, -7, W[2]); t.line(22, -1, 27, -5, W[3]);
      for (const x of [-8, -5, 8, 11]) t.p(x, 0, W[3]);
    });
    return;
  }
  const shake = pose === 'attack' ? (f % 2 ? 1 : -1) : 0; // 根を突き出す時、幹が震える
  const sway = pose === 'walk' ? [0, 1, 0, -1][wrap(f, 4)] : 0; // 枝先がゆっくり揺れる
  const mirror = v === 3 ? -1 : 1; // 背面は枝の向きを逆に
  part(b, (t) => {
    // 根：地を這って広がる
    for (const [x1, y1] of [[-16, 1], [-11, 2], [12, 2], [17, 0], [-6, 2], [6, 3]] as const) {
      t.line(shake, -2, x1 * mirror, y1, W[2]); t.line(shake, -3, Math.round(x1 * 0.7) * mirror, y1 - 1, W[1]);
    }
    // 根元に半ば呑まれた亡骸（布と灰緑の肌、片腕）
    const cx = 7 * mirror;
    t.hl(cx - 3, cx + 4, -1, R[1]); t.hl(cx - 2, cx + 3, -2, R[0]);
    t.rect(cx + 4 * mirror, -3, 2, 2, S[1]); t.p(cx + 4 * mirror, -2, SLIT);
    t.line(cx - 2, -2, cx - 5 * mirror, -5, S[2]); t.p(cx - 5 * mirror, -6, S[1]);
  });
  part(b, (t) => {
    // 幹：根元は太く、上へ細りながら捩じれる
    for (let y = -30; y <= -1; y++) {
      const k = (y + 30) / 29; // 0 上 → 1 根元
      const hw = Math.round(2 + 3 * k);
      const cx = Math.round(Math.sin((y + 30) * 0.22) * 1.5) + shake;
      for (let x = cx - hw; x <= cx + hw; x++) {
        let c = x <= cx - hw + 1 ? W[0] : x >= cx + hw - 1 ? W[3] : W[1];
        if ((x + y * 2) % 7 === 0) c = W[2]; // 捩じれた樹皮の筋
        t.p(x, y, c);
      }
    }
    // 裂け目：中に肋と頭蓋、腐れた手が外へ伸びる
    const sx = shake;
    for (let y = -19; y <= -9; y++) { const w = y < -16 || y > -11 ? 0 : 1; t.hl(sx - w, sx + w + 1, y, SLIT); }
    t.p(sx, -15, Bn[1]); t.p(sx + 1, -15, Bn[1]); t.p(sx, -14, HORSE_GLOW); // 頭蓋と鈍く光る目
    for (const y of [-12, -10]) { t.p(sx, y, Bn[2]); t.p(sx + 1, y, Bn[2]); } // 肋
    t.line(sx + 2, -11, sx + 5, -8, S[1]); t.p(sx + 6, -8, S[0]); t.p(sx + 6, -7, S[2]); // 伸びる手
    t.p(sx - 3, -22, Bn[2]); t.p(sx + 3, -5, Bn[3]); // 樹皮に埋もれた骨
  });
  part(b, (t) => {
    // 枝：捩じれて、天へ爪のように広がる
    const br: [number, number, number, number][] = [[0, -28, -14, -40], [-8, -36, -18, -44], [0, -29, 12, -42], [7, -37, 17, -47], [0, -30, 2, -48], [-12, -38, -9, -46]];
    for (const [x0, y0, x1, y1] of br) {
      const tip = x1 > 0 ? sway : -sway;
      t.line((x0 + shake) * mirror, y0, (x1 + tip) * mirror, y1, W[x0 === 0 ? 1 : 2]);
    }
    t.line(shake, -28, shake, -32, W[1]);
    // 枝から垂れる布切れ
    for (const [x, y, n] of [[-14, -40, 5], [12, -42, 4]] as const) {
      for (let i = 1; i <= n; i++) t.p((x + (i > 2 ? sway : 0)) * mirror, y + i, i % 2 ? R[1] : R[2]);
    }
  });
}

/** 穢れの樹の根の予兆（phase 0：盛り上がった土）と、突き出た根（phase 1）。 */
export function rootSprite(phase: 0 | 1, f = 0): Sprite {
  const key = `root|${phase}|${phase ? 0 : f % 2}`;
  const hit = undeadCache.get(key);
  if (hit) return hit;
  const b = makeBuf(32, 32, 16, 28);
  const W = ramp('#6a5644', 0.26, 0.4), D = ramp('#4a3c2c', 0.2, 0.36); // 土から出たばかりの根は、幹より明るい
  part(b, (t) => {
    // 盛り上がって割れる土
    t.ell(0, -1, 7, 2, (_x, y) => (y < -1 ? D[0] : D[1]));
    t.p(-1, -1, D[3]); t.p(2, -2, D[3]);
    if (phase === 0) { t.p(-4 + (f % 2), -3, D[0]); t.p(4 - (f % 2), -3, D[1]); return; } // 跳ねる土
    // 突き出た根：三本、先は鋭く
    for (const [x0, x1, h] of [[-5, -8, 14], [-1, -1, 22], [3, 7, 16], [1, 3, 10]] as const) {
      t.line(x0, 0, x1, -h, W[0]); t.line(x0 + 1, 0, x1 + 1, -h + 2, W[1]); t.line(x0 + 2, 0, x1 + 1, -h + 5, W[2]);
      t.p(x1, -h - 1, BONE[0]); t.p(x1 + 1, -h, BONE[1]);
    }
  });
  const sp = b.sprite();
  undeadCache.set(key, sp);
  return sp;
}

// 墓虫（設計書 §28）：屍肉を食って肥えた、手のひらより大きな甲虫（長さ 6 ほど）。
// 黒く艶のある殻に骨のような白い筋が走り、脚が多く、顎は鋏のように大きい。
const BEETLE_SHELL = ramp('#2c2a33', 0.34, 0.45);

function drawBeetle(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const C = BEETLE_SHELL, Bn = BONE;
  if (pose === 'down') {
    // 仰向けに転がり、脚を天へ縮める
    part(b, (t) => {
      t.ell(0, -1.5, 3, 1.2, (_x, y) => (y < -1 ? C[2] : C[3]));
      for (const x of [-2, 0, 2]) { t.p(x, -3, C[3]); t.p(x + (x > 0 ? 1 : 0), -4, C[2]); }
    });
    return;
  }
  const bite = pose === 'attack' && f % 2 === 1; // 顎を開いて噛む・かじる
  const step = pose === 'walk' ? f % 2 : 0;
  if (v === 1) {
    // 横向き（左向き）
    part(b, (t) => {
      // 奥の脚
      for (const [x, k] of [[-2, 0], [0, 1], [2, 0]] as const) t.line(x, -2, x + ((k + step) % 2 ? 1 : -1), 0, C[3]);
      // 殻：丸く盛り上がる。艶と、骨のような白い筋
      t.ell(0.5, -3, 3.2, 1.8, (_x, y) => (y < -4 ? C[0] : y < -3 ? C[1] : C[2]));
      t.p(-1, -4, Bn[1]); t.p(1, -4, Bn[1]); t.p(3, -3, Bn[2]); // 筋
      t.p(0, -5, C[0]); // 艶
      // 頭と、鋏のような顎
      t.p(-3, -3, C[1]); t.p(-3, -2, C[2]);
      t.p(-4, -3 - (bite ? 1 : 0), Bn[2]); t.p(-5, -3 - (bite ? 1 : 0), Bn[1]);
      t.p(-4, -2 + (bite ? 1 : 0), Bn[2]); t.p(-5, -2 + (bite ? 1 : 0), Bn[1]);
      t.p(-3, -4, C[3]); t.p(-4, -5, C[3]); // 触角
      // 手前の脚
      for (const [x, k] of [[-2, 1], [0, 0], [2, 1]] as const) t.line(x, -2, x + ((k + step) % 2 ? 1 : -1), 0, C[2]);
    });
    return;
  }
  const front = v === 0;
  part(b, (t) => {
    // 脚：左右に三本ずつ
    for (const [y, k] of [[-3, 0], [-2, 1], [-1, 0]] as const) {
      const s2 = (k + step) % 2 ? 1 : 0;
      t.line(-2, y, -4, y + 1 - s2, C[2]); t.line(2, y, 4, y + 1 - (1 - s2), C[2]);
    }
    // 殻：背中から見ると割れた羽の筋が白く走る
    t.ell(0, -3, 2.4, 2, (x, y) => (y < -4 ? C[0] : x > 0 ? C[2] : C[1]));
    if (!front) { t.vl(0, -5, -1, Bn[2]); t.p(-1, -4, Bn[1]); t.p(1, -2, Bn[1]); }
    else {
      // 正面：頭と、左右に開く顎
      t.hl(-1, 1, -2, C[1]);
      const w = bite ? 3 : 2;
      t.p(-w, -1, Bn[1]); t.p(w, -1, Bn[1]); t.p(-1, -1, Bn[2]); t.p(1, -1, Bn[2]);
      t.p(-1, -3, HORSE_GLOW); t.p(1, -3, HORSE_GLOW); // 鈍く光る目
    }
  });
}

// 空の鎧（設計書 §28）：中身のない鎧の上半身だけが宙に浮く。兜・胸当て・肩当て・籠手・草摺が互いに離れて浮かび、
// その隙間から、中に宿った霊の気が淡く漏れる。脚はなく、腰の下は霊気の尾になって消える。
const HA = ramp('#5a5650', 0.26, 0.42); // 錆びた古い鉄
const GH1 = hex('#c8f0dc', 210); // 霊気：明るい芯
const GH2 = hex('#86c8b0', 130);
const GH3 = hex('#5a9c8a', 70); // 霊気：薄い外側

function drawHollowArmor(b: Buf, v: View, pose: UndeadPose, f: number): void {
  const M = HA, R = RUSTY;
  if (pose === 'down') {
    // ばらばらに転がった鎧と、こぼれた灰（霊気は抜けている）
    part(b, (t) => {
      t.ell(-11, -3, 2.5, 2, (_x, y) => (y < -3 ? M[0] : M[1])); t.p(-12, -3, SLIT); // 兜
      for (let x = -6; x <= 3; x++) t.vl(x, -4 + (x < -4 || x > 1 ? 1 : 0), -1, x === -1 ? M[0] : M[1]); // 胸当て
      t.ell(6, -2, 2, 1.5, M[2]); t.ell(-16, -1, 2, 1.2, M[2]); // 肩当て
      t.line(2, 0, 15, -3, IRON[1]); t.line(2, -1, 15, -4, IRON[0]); t.hl(1, 3, -1, M[2]); // 剣
      for (const x of [-8, -3, 1, 5]) t.p(x, 0, hex('#a8a096'));
    }, OUT);
    return;
  }
  const broken = pose === 'stagger'; // 構えが尽きて崩れた：部品が落ちて重なり、霊気が弱まる
  const k4 = wrap(f, 4);
  const bob = pose === 'walk' ? [0, -1, -1, 0][k4] : 0;
  const lift = broken ? 0 : 8 + bob; // 宙に浮く高さ
  const gap = broken ? 0 : pose === 'walk' ? 2 + (k4 % 2) : 2; // 部品の間（息をするように開く）
  const raise = pose === 'attack' && f === 0, swing = pose === 'attack' && f === 1;
  const side = v === 1, back = v === 3;
  const fauldB = -4 - lift, fauldT = fauldB - 3; // 草摺（二段）
  const brB = fauldT - gap - 1, brT = brB - 9; // 胸当て
  const hB = brT - gap - 1, hT = hB - 6; // 兜
  // 胸当ての半幅（上は広く、腰へ絞る）
  const BW = side ? [3, 3, 3, 3, 3, 3, 2, 2, 2, 2] : [6, 6, 6, 5, 5, 4, 4, 3, 3, 3];
  const shX = side ? 2 : 7 + gap; // 肩当ての付け根
  // 霊気：部品の後ろに満ちる淡い光と、腰の下でうねって消える長い尾（輪郭はつけない）
  part(b, (t) => {
    const a = broken ? 0.45 : 1;
    const g = (c: Col) => withA(c, Math.round(c[3] * a));
    t.ell(side ? 0 : 0, (hT + fauldB) / 2, side ? 5 : 8, (fauldB - hT) / 2 + 1, g(GH3));
    const n = broken ? 2 : 10;
    for (let i = 1; i <= n; i++) {
      const w = Math.max(0, Math.round(3.5 * (1 - i / (n + 1))));
      const sx = Math.round(Math.sin(i * 0.55 + k4 * 1.2) * (i / 4));
      t.hl(sx - w, sx + w, fauldB + i, g(i < 4 ? GH2 : GH3));
    }
    if (!broken) {
      for (const y of [brT - 1, brB + 1]) { t.hl(-4, 4, y, GH2); t.hl(-1, 1, y, GH1); } // 兜と胸、胸と草摺の間
      if (gap > 2) { t.hl(-2, 2, brT - 2, GH2); t.hl(-2, 2, brB + 2, GH2); }
      if (!side) for (const sg of [-1, 1]) t.vl(sg * (BW[0] + 1), brT - 1, brT + 2, GH1); // 肩の隙間
    }
  });
  // 胴の部品：草摺・胸当て・兜
  part(b, (t) => {
    // 草摺：二段の板が、下ほど広がる
    for (let y = fauldT; y <= fauldB; y++) {
      const w = y < fauldT + 2 ? 3 : 4, o = side ? 1 : 0;
      for (let x = -w + o; x <= w - o; x++) t.p(x, y, y === fauldT || y === fauldT + 2 ? M[1] : M[2]);
    }
    if (!side) for (let x = -3; x <= 3; x += 2) t.p(x, fauldB, M[3]);
    // 胸当て：上は広い肩、腰へ絞る。中央の稜と錆。首元の開きから霊気がのぞく
    for (let i = 0; i <= 9; i++) {
      const y = brT + i, w = BW[i];
      const x0 = side ? -w - (i > 1 && i < 6 ? 1 : 0) : -w, x1 = side ? w - 1 : w;
      for (let x = x0; x <= x1; x++) {
        let c = side ? (x <= x0 + 1 ? M[0] : x >= x1 ? M[2] : M[1]) : (x === 0 && !back ? M[0] : x < -1 ? M[1] : x > 1 ? M[2] : M[1]);
        if (i === 0 && !side) c = M[0];
        if (hash(x, y, 201) < 0.1) c = R[1];
        t.p(x, y, c);
      }
    }
    if (!side && !back) { t.hl(-1, 1, brT, SLIT); t.p(0, brT, GH1); } // 首元の開き
    if (!side) t.hl(-BW[6], BW[6], brT + 6, M[3]); // 腹の板の継ぎ目
    // 兜：上へ尖る。目の切れ込みに霊気の光
    const HW = [1, 2, 2, 3, 3, 3, 3];
    for (let i = 0; i <= 6; i++) {
      const y = hT + i, w = HW[i];
      for (let x = -w; x <= w; x++) {
        const xx = x + (side ? -1 : 0);
        t.p(xx, y, x === -w ? M[0] : x === w ? M[2] : M[1]);
      }
    }
    t.p(side ? -1 : 0, hT - 1, M[1]); // 兜の頂
    if (!back) {
      const sy = hT + 3;
      if (side) { t.hl(-4, -2, sy, SLIT); t.p(-3, sy, GH1); t.p(-4, sy + 2, SLIT); }
      else { t.hl(-3, 3, sy, SLIT); t.p(-1, sy, GH1); t.p(1, sy, GH1); for (const x of [-1, 1]) t.p(x, sy + 2, SLIT); }
    } else t.vl(0, hT, hB, M[2]);
  }, OUT);
  // 肩当て：大きく張り出し、胸から離れて浮く（二枚重ね）
  part(b, (t) => {
    const pad = (sg: number, near: boolean) => {
      const x0 = sg * shX;
      const rows = [3, 4, 4, 3];
      rows.forEach((w, i) => {
        const y = brT - 2 + i + (i === 3 ? 1 : 0);
        for (let k = 0; k < w; k++) {
          const x = x0 + sg * k - (sg < 0 ? 0 : 0);
          t.p(x, y, i === 0 ? M[0] : k === w - 1 ? M[2] : near ? M[1] : M[2]);
        }
      });
    };
    if (side) pad(1, true); else { pad(-1, true); pad(1, false); }
  }, OUT);
  // 籠手と剣：腕はなく、籠手だけが宙で剣を握る。小手の一片が肩と籠手の間に浮く
  part(b, (t) => {
    const gx = raise ? (side ? -2 : -shX + 2) : swing ? (side ? -10 : -shX - 4) : side ? -6 : -shX - 1;
    const gy = raise ? hT - 3 : swing ? brT + 2 : brT + 8;
    if (!raise) t.rect(side ? -4 : -shX - 1, brT + 3, 2, 3, M[2]); // 小手
    t.rect(gx - 1, gy, 3, 3, M[1]); t.hl(gx - 1, gx + 1, gy, M[0]); t.p(gx + 1, gy + 2, M[3]);
    if (!side) { const ox = shX + 1; t.rect(ox, brT + 3, 2, 3, M[2]); t.rect(ox, brT + 7, 3, 2, M[2]); t.p(ox, brT + 9, M[3]); t.p(ox + 2, brT + 9, M[3]); } // もう片方の小手と、開いた籠手
    // 長い剣：刃は二筋。鍔と柄頭
    const [ex, ey] = raise ? [gx + 3, gy - 15] : swing ? [gx - 15, gy + 5] : [gx - 4, gy + 15];
    t.line(gx, gy + 1, ex, ey, IRON[0]); t.line(gx + 1, gy + 1, ex + 1, ey, IRON[2]);
    if (raise) t.hl(gx - 2, gx + 3, gy - 1, M[2]); else t.hl(gx - 2, gx + 2, gy + 3, M[2]); // 鍔
    t.p(raise ? gx : gx + 1, raise ? gy + 3 : gy - 1, M[0]); // 柄頭
  }, OUT);
  // 部品の継ぎ目から、霊気の小さな筋が立ちのぼる（前に）
  if (!broken) part(b, (t) => {
    t.p(-1 + (k4 % 2), brT - 2 - gap, GH1);
    t.p(shX + 1, brT - 3 - (k4 > 1 ? 1 : 0), GH2);
    t.p(1, fauldB + 2 + (k4 % 2), GH1);
  });
}

/** 吊られ屍の装い（屍者の装いを、首を吊られた肌の色にしたもの）。 */
function hangG(): Garb {
  return { ...ZOMBIE_G, skin: HANG_SKIN, sleeve: HANG_SKIN, hair: ramp('#2a2626') };
}

/** 首の縄。吊られている間は縄が上へ伸びる（枝へ）。落ちた後は切れた縄が胸に垂れる。 */
function noose(b: Buf, v: View, hanging: boolean, f: number): void {
  part(b, (t) => {
    // 首まわりの縄（RIG_ZOMBIE の胴の上端 -20 のすぐ上）
    const ny = hanging ? -21 : -20 + 0;
    const nx = v === 1 ? (hanging ? -1 : -5) : 0;
    t.hl(nx - 2, nx + 1, ny, ROPE[1]);
    t.p(nx + 1, ny - 1, ROPE[0]); // 結び目
    if (hanging) {
      // 縄は頭の横から上へまっすぐ（ゆっくり揺れるのは描く側で）
      for (let y = ny - 2; y >= ny - 22; y--) t.p(nx + 1, y, y % 3 === 0 ? ROPE[2] : ROPE[1]);
    } else {
      // 切れた縄の端が胸に垂れて揺れる
      const sw = f % 2;
      t.p(nx + 1, ny + 1, ROPE[1]); t.p(nx + 1 + sw, ny + 2, ROPE[1]); t.p(nx + 1 + sw, ny + 3, ROPE[2]);
    }
  });
}

/** 破れてしぼんだ跡（倒れた姿）：地に広がった皮と服の切れ端。 */
function drawBloated(b: Buf, _v: View, _pose: UndeadPose, _f: number): void {
  const B = BLOAT;
  part(b, (t) => {
    t.ell(0, -2, 8, 2.4, (x, y) => (hash(x, y, 81) < 0.15 ? BLOAT_SPOT : y <= -3 ? B[1] : B[2]));
    t.ell(-6, -3, 2, 1.6, B[1]);
    t.p(-7, -3, SLIT);
    for (let x = -3; x <= 4; x += 2) t.p(x, -3, BLOAT_RAG[1]);
  });
}

/** 膨れた腹の黒ずんだ筋と斑（肌の色の上にだけ置く）。 */
/** 膨れた腹：痣・てかり・裂け目からにじむ汁・膿んだ腫れ物（肌の色の上にだけ置く）。破れる寸前に見せる。 */
function bloatMarks(b: Buf, v: View, f: number): void {
  const d = b.d, ox = b.ox, oy = b.oy;
  const isSkin = (x: number, y: number) => {
    const i = ((y + oy) * b.w + x + ox) * 4;
    return d[i + 3] > 0 && BLOAT.slice(0, 3).some((c) => d[i] === c[0] && d[i + 1] === c[1] && d[i + 2] === c[2]);
  };
  // 肩に残った服の切れ端（裂けて腹は出ている）
  const ys = -8 - 9; // 胴の上端（RIG_BLOAT の脚 8・胴 9）
  for (let x = -6; x <= 5; x++) for (let y = ys; y <= ys + 2; y++) {
    if (!isSkin(x, y) || (y === ys + 2 && hash(x, 3, 87) < 0.5) || (y === ys + 1 && hash(x, 4, 87) < 0.2)) continue;
    b.p(x, y, y === ys ? BLOAT_RAG[0] : BLOAT_RAG[1]);
  }
  const sx = v === 1 ? -2 : 0; // 横向きは腹が前（左）へ出る
  // 痣：腹の肌にまだらに
  for (let y = -15; y <= -8; y++) for (let x = -8; x <= 7; x++) {
    if (!isSkin(x, y)) continue;
    const h = hash(x, y, 89);
    if (h < 0.2) b.p(x, y, BLOAT_BRUISE[Math.floor(h * 15) % 3]);
  }
  if (v === 3) {
    // 背中にも痣と、ひとつ腫れ物
    if (isSkin(1, -12)) b.p(1, -12, BLOAT_BOIL);
    return;
  }
  // てかり：張りつめた腹の上側
  for (const [x, y] of [[-4, -14], [-3, -14], [-4, -13], [-2, -15]]) if (isSkin(x + sx, y)) b.p(x + sx, y, BLOAT_SHINE);
  // 裂け目：腹を斜めに走り、縁から汁がにじむ。下へ一滴垂れる（歩くと伸び縮みする）。
  const crack: [number, number][] = v === 1 ? [[-3, -14], [-3, -13], [-4, -12], [-4, -11], [-3, -10]] : [[-1, -14], [0, -13], [0, -12], [1, -11], [1, -10], [2, -9]];
  for (const [x, y] of crack) if (isSkin(x, y)) { b.p(x, y, BLOAT_SPLIT); if (isSkin(x + 1, y)) b.p(x + 1, y, BLOAT_OOZE); }
  const [ex, ey] = crack[crack.length - 1];
  b.p(ex, ey + 1, BLOAT_OOZE);
  if (f % 2 === 0) b.p(ex, ey + 2, withA(BLOAT_OOZE, 200));
  // 膿んだ腫れ物（小さな明るい点に、暗い縁）
  for (const [x, y] of v === 1 ? [[-3, -15], [-1, -11], [-4, -9]] : [[-4, -11], [3, -14], [4, -10], [-2, -9]]) {
    if (!isSkin(x, y)) continue;
    b.p(x, y, BLOAT_BOIL);
    if (isSkin(x + 1, y + 1)) b.p(x + 1, y + 1, BLOAT_SPOT);
  }
  // 黒ずんだ筋
  for (const [x, y] of [[-2, -12], [3, -12], [2, -13], [-3, -10]]) if (isSkin(x + sx, y)) b.p(x + sx, y, BLOAT_VEIN);
}

function drawBonePile(b: Buf): void {
  // 骸骨兵の崩れた跡：骨の山に、錆びた剣・割れた盾・転がった兜
  part(b, (t) => drawItem(t, 'rsword', -9, -2, 5, 1, 'hang', basePose()));
  part(b, (t) => {
    t.ell(6.5, -2.5, 3.6, 2.2, (x, y, u, w) => (Math.sqrt(u * u + w * w) > 0.72 ? IRON[2] : (x + y) % 2 ? WOOD[1] : WOOD[2]));
    t.clr(9, -3); t.clr(9, -2);
  });
  drawBones(b);
  part(b, (t) => {
    // 円錐の兜が横倒し
    t.hl(-11, -9, -2, IRON_D[1]); t.p(-12, -2, IRON_D[2]); t.hl(-10, -9, -3, IRON_D[0]); t.p(-8, -2, IRON_D[2]); t.p(-9, -1, RUSTY[2]);
  });
}

export function bonesSprite(v: number): Sprite {
  const key = `bones|${v % 2}`;
  const hit = undeadCache.get(key);
  if (hit) return hit;
  let b = makeBuf(RW, RH, RAX, RAY);
  drawBones(b);
  if (v % 2) b = b.flipped();
  const s = b.sprite();
  undeadCache.set(key, s);
  return s;
}

/** 変わり種の屍者の装い（設計書 §19）。 */
const VARIANT_G: Record<UndeadVariant, Garb> = {
  drowned: { ...ZOMBIE_G, skin: ramp('#5f7c76', 0.2, 0.32), sleeve: ramp('#5f7c76', 0.2, 0.32), shirt: ramp('#34463f'), pants: ramp('#2f3a36'), hair: ramp('#3c5236') },
  ashen: { ...ZOMBIE_G, skin: ramp('#8b8882', 0.18, 0.3), sleeve: ramp('#8b8882', 0.18, 0.3), shirt: ramp('#4a4744'), pants: ramp('#3c3a38'), hair: ramp('#6a6662') },
  frost: { ...ZOMBIE_G, skin: ramp('#a6b6c2', 0.22, 0.3), sleeve: ramp('#a6b6c2', 0.22, 0.3), shirt: ramp('#5c6c7a'), pants: ramp('#48525e'), hair: ramp('#dce6ec'), eye: hex('#bfe6ff') },
  thorn: { ...ZOMBIE_G, skin: ramp('#5d4b37', 0.2, 0.32), sleeve: ramp('#5d4b37', 0.2, 0.32), shirt: ramp('#3c4a2c'), pants: ramp('#33301f'), hair: ramp('#4b5a2e') },
};

/** 変わり種の仕上げ：溺れ屍の滴り、灰被りの灰、凍え屍の霜、枝絡みの小枝。 */
function variantDetail(b: Buf, variant: UndeadVariant, f: number): void {
  const d = b.d;
  const tops: [number, number][] = [];
  for (let x = 0; x < b.w; x++) for (let y = 0; y < b.h; y++) if (d[(y * b.w + x) * 4 + 3] > 0) { tops.push([x, y]); break; }
  if (variant === 'drowned') {
    for (let i = 0; i < 4; i++) {
      const [x, y] = tops[Math.floor(hash(i, f, 5) * tops.length)] ?? [0, 0];
      b.setRaw(x, y + 6 + ((f + i) % 3) * 3, hex('#7ea2a0', 200));
    }
  } else if (variant === 'ashen') {
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(hash(i, 1, 9) * b.w), y = Math.floor(hash(i, 2, 9) * b.h);
      if (d[(y * b.w + x) * 4 + 3] > 0) b.setRaw(x, y, hex('#b4afa6'));
    }
  } else if (variant === 'frost') {
    for (const [x, y] of tops) if (hash(x, y, 13) < 0.5) b.setRaw(x, y, hex('#eef6fa'));
    for (let i = 0; i < 3; i++) {
      const [x, y] = tops[Math.floor(hash(i, 3, 17) * tops.length)] ?? [0, 0];
      b.setRaw(x, y + 9, hex('#d6ecf6', 220)); b.setRaw(x, y + 10, hex('#d6ecf6', 140));
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const [x, y] = tops[Math.floor(hash(i, 4, 21) * tops.length)] ?? [0, 0];
      b.setRaw(x, y - 1, hex('#4a3a28')); b.setRaw(x + (i % 2 ? 1 : -1), y - 2, hex('#4a3a28')); b.setRaw(x + (i % 2 ? 2 : -2), y - 3, hex('#5a6a34'));
    }
  }
}

/** 骨（起き上がって討たれた者・弔われなかった者。設計書 §19）。 */

export function undeadSprite(kind: UndeadKind, dir: Dir, pose: UndeadPose, frame: number, variant?: UndeadVariant): Sprite {
  const f = wrap(frame, frames(pose));
  const key = `${kind}|${dir}|${pose}|${f}|${variant ?? ''}`;
  const hit = undeadCache.get(key);
  if (hit) return hit;
  if (kind === 'deadknight') return deadKnightSprite(dir, pose, frame); // 騎士と同じ描き方（knight.ts）
  if (kind === 'zombie' && variant) {
    let b = makeBuf(RW, RH, RAX, RAY);
    const v: View = dir === 2 ? 1 : (dir as View);
    const g = VARIANT_G[variant];
    const rig = variant === 'frost' ? { ...RIG_ZOMBIE, stoop: 1, tw: 4 } : RIG_ZOMBIE;
    if (pose === 'down') lieDown(b, (s) => drawHuman(s, g, { ...rig, stoop: 0 }, 0, basePose(), false), dir === 2 || dir === 3);
    else {
      drawHuman(b, g, rig, v, undeadPose('zombie', v, pose, f), dir === 2);
      variantDetail(b, variant, f);
    }
    if (dir === 2) b = b.flipped();
    const s = b.sprite();
    undeadCache.set(key, s);
    return s;
  }
  const lord = kind === 'altarlord';
  let b = lord ? makeBuf(96, 92, 48, 76) : kind === 'cart' ? makeBuf(72, 44, 36, 34) : kind === 'tree' ? makeBuf(72, 66, 36, 56) : makeBuf(RW, RH, RAX, RAY);
  const v: View = dir === 2 ? 1 : (dir as View);
  if (kind === 'wraith') {
    drawWraith(b, v, pose, f);
  } else if (kind === 'horse') {
    drawHorse(b, v, pose, f);
  } else if (kind === 'dog') {
    drawDog(b, v, pose, f);
  } else if (kind === 'crow') {
    drawCrow(b, v, pose, f);
  } else if (kind === 'cart') {
    drawCart(b, v, pose, f);
  } else if (kind === 'bell') {
    drawBell(b, v, pose, f);
  } else if (kind === 'worm') {
    drawWormHead(b, v, pose, f);
  } else if (kind === 'tree') {
    drawTree(b, v, pose, f);
  } else if (kind === 'beetle') {
    drawBeetle(b, v, pose, f);
  } else if (kind === 'armor') {
    drawHollowArmor(b, v, pose, f);
  } else if (kind === 'hanged') {
    const g = hangG();
    if (pose === 'down') lieDown(b, (s) => drawHuman(s, g, { ...RIG_ZOMBIE, stoop: 0 }, 0, basePose(), false), dir === 2 || dir === 3);
    else {
      const hanging = pose === 'guard';
      drawHuman(b, g, hanging ? { ...RIG_ZOMBIE, stoop: 0 } : RIG_ZOMBIE, v, undeadPose('hanged', v, pose, f), dir === 2);
      noose(b, v, hanging, f);
    }
  } else if (kind === 'bloated') {
    if (pose === 'down') drawBloated(b, v, pose, f);
    else {
      // 腕は膨れて重く、だらりと下がる（掴みかかるのは攻撃の時だけ）。
      const ps = undeadPose('zombie', v, pose, f);
      if (pose === 'walk' || pose === 'idle' as UndeadPose) { ps.R = ps.L = 'hang'; ps.swing = [0, 0]; }
      // 腹は歩くたびに脈打つように膨らむ（破れる寸前）。
      const pulse = pose === 'walk' ? (f % 2 ? 0.8 : 0) : pose === 'attack' && f === 1 ? 1 : 0;
      drawHuman(b, { ...BLOAT_G, belly: 3.4 + pulse }, RIG_BLOAT, v, ps, dir === 2);
      bloatMarks(b, v, f);
    }
  } else if (lord) {
    drawAltarLord(b, dir, pose, f); // 専用の描き方（lord.ts）
  } else if (pose === 'down') {
    if (kind === 'skeleton') drawBonePile(b);
    else if (kind === 'banner') { drawBones(b); part(b, (t) => { t.line(-12, -1, 9, -3, WOOD[2]); t.hl(4, 9, -2, BANNER_RAG[2]); }); }
    else {
      lieDown(b, (s) => drawHuman(s, ZOMBIE_G, { ...RIG_ZOMBIE, stoop: 0 }, 0, basePose(), false), dir === 2 || dir === 3);
    }
  } else {
    const bony = kind === 'skeleton' || kind === 'banner';
    const g = bony ? SKEL_G : ZOMBIE_G;
    const rig = bony ? RIG_SKEL : RIG_ZOMBIE;
    drawHuman(b, g, rig, v, undeadPose(kind, v, pose, f), dir === 2);
  }
  if (dir === 2) b = b.flipped();
  if (kind === 'wraith' || kind === 'armor') b.edge = false; // 霊気には輪郭をつけない（鎧の部品は部品ごとに輪郭）
  const s = b.sprite();
  undeadCache.set(key, s);
  return s;
}
const undeadCache = new Map<string, Sprite>();

// ---------------------------------------------------------------------------------------------
// Wildlife
// ---------------------------------------------------------------------------------------------

// 獣も暗い体に：鹿は灰がかった茶、腹と尻だけ淡い。
const DEER = ramp('#67523d', 0.22, 0.32);
const DEER_PALE = hex('#9a8a70');
const ANTLER = ramp('#a39679', 0.22, 0.3);
const HOOF = hex('#2a1e16');
const HARE = ramp('#6f6352', 0.24, 0.3);
const HARE_TAIL = hex('#d9d2c2');
const BOAR = ramp('#433931', 0.2, 0.3);
const BRISTLE = hex('#241d18');
const SNOUT = hex('#8c7466');
const TUSK = hex('#ddd2b6');

const DEAD_EYE = hex('#120c0a');

function legPhase(pose: AnimalPose, f: number, ph: number, amp: number): number {
  if (pose === 'walk') return [-1, 0, 1, 0][wrap(f + ph, 4)] * amp;
  return 0;
}

function drawDeer(b: Buf, v: View, pose: AnimalPose, f: number): void {
  const D = DEER;
  if (pose === 'down') {
    part(b, (t) => {
      t.line(-4, -1, -6, 1, D[2]); t.line(-2, -1, -3, 2, D[2]);
      t.line(3, -1, 4, 2, D[2]); t.line(5, -1, 7, 1, D[2]);
    });
    part(b, (t) => {
      t.ell(0.5, -3, 6.5, 2.6, (_x, y) => (y <= -5 ? D[0] : y >= -1 ? DEER_PALE : D[1]));
      t.thick(-6, -3, -9, -2, 2, D[1]);
      t.rect(-12, -3, 3, 2, D[1]); t.p(-13, -2, D[2]);
      t.p(-10, -3, DEAD_EYE);
      t.line(-9, -4, -8, -7, ANTLER[1]); t.p(-7, -6, ANTLER[1]);
      t.p(7, -4, DEER_PALE);
    });
    return;
  }
  if (v === 1) {
    // 横向き（左向き）：深い胸・引き締まった腹・張った尻。前脚はまっすぐ、後ろ脚は飛節で後ろへ折れる。
    const run = pose === 'run';
    const by = run ? [0, -1, -2, -1][f] : 0;
    const graze = pose === 'idle' && f === 1;
    const top = (x: number) => (x <= -6 ? -11 : x <= -3 ? -13 : x >= 6 ? -11 : -12) + by;
    const bot = (x: number) => (x <= -6 ? -8 : x <= -3 ? -7 : x >= 6 ? -9 : -8) + by;
    // 脚：付け根 → 膝（飛節）→ 蹄。sw は前後の振り、up は蹄の持ち上げ。
    const leg = (t: Buf, x: number, hind: boolean, sw: number, up: number, far: boolean) => {
      const y0 = bot(x) - 1, fx = x + sw, fy = -1 - up;
      const kx = hind ? x + 1 + Math.round(sw / 2) : x + Math.round(sw / 2), ky = hind ? -5 - up : -4 - up;
      const C = far ? D[2] : D[1];
      t.line(x, y0, kx, ky, C); t.line(x + (hind ? -1 : 1), y0, kx + (hind ? -1 : 0), ky - 1, C); // 腿は二筋
      t.line(kx, ky, fx, fy, far ? D[3] : D[2]);
      t.p(fx, fy, HOOF);
    };
    const swing = (ph: number): [number, number] => {
      if (run) { const k = wrap(f + ph, 4); return [[-3, -1, 2, 1][k], [0, 1, 0, 2][k]]; }
      if (pose === 'walk') { const k = wrap(f + ph, 4); return [[-1, 0, 1, 0][k], k === 1 ? 1 : 0]; }
      return [0, 0];
    };
    const legsP = (far: boolean) => part(b, (t) => {
      const [s0, u0] = swing(far ? 2 : 0), [s1, u1] = swing(far ? 0 : 2);
      leg(t, far ? -3 : -4, false, s0, u0, far);
      leg(t, far ? 5 : 4, true, run ? -s1 : s1, u1, far);
    });
    legsP(true);
    part(b, (t) => {
      for (let x = -6; x <= 6; x++) for (let y = top(x); y <= bot(x); y++) {
        let c = D[1];
        if (y === top(x)) c = D[0];
        else if (y === bot(x)) c = x >= -2 && x <= 4 ? DEER_PALE : D[2];
        else if (x >= 5 && y >= top(x) + 1) c = DEER_PALE; // 尻の白
        else if (x >= 2 && y === bot(x) - 1) c = D[2]; // 腿の付け根の陰
        t.p(x, y, c);
      }
      t.p(7, -11 + by, D[2]); // 尾
      // 首と頭
      const hy = graze ? 9 : 0, hx = graze ? -1 : 0;
      if (graze) { t.line(-5, -12 + by, -8, -5 + by, D[1]); t.line(-6, -11 + by, -8, -6 + by, D[1]); t.line(-5, -10 + by, -7, -6 + by, D[2]); }
      else { t.line(-5, -13 + by, -7, -17 + by, D[1]); t.line(-6, -12 + by, -8, -16 + by, D[1]); t.line(-5, -11 + by, -7, -15 + by, D[2]); t.p(-7, -14 + by, DEER_PALE); }
      const X = -9 + hx, Y = -17 + by + hy;
      t.rect(X, Y, 2, 2, D[1]); t.p(X, Y, D[0]); // 頭
      t.hl(X - 2, X - 1, Y + 1, D[1]); t.p(X - 2, Y + 1, D[2]); t.p(X - 1, Y, D[1]); // 鼻面
      t.p(X, Y, EYE);
      t.p(X + 2, Y - 1, D[1]); t.p(X + 3, Y - 1, D[2]); // 耳
      // 角：後ろへ反る主の枝と、前へ一本ずつの枝
      t.vl(X + 1, Y - 4, Y - 1, ANTLER[1]); t.p(X, Y - 2, ANTLER[0]); // 主の枝と前の枝
      t.line(X + 1, Y - 4, X + 3, Y - 6, ANTLER[1]); t.p(X + 4, Y - 6, ANTLER[2]); // 後ろへ反る
      t.line(X + 1, Y - 4, X, Y - 6, ANTLER[0]);
    });
    legsP(false);
    return;
  }
  const lift = pose === 'walk' || pose === 'run' ? f % 2 === 1 ? (f === 1 ? [1, 0] : [0, 1]) : [0, 0] : [0, 0];
  const by = pose === 'run' ? [0, -1, -1, 0][f] : 0;
  const graze = pose === 'idle' && f === 1;
  part(b, (t) => {
    // hind legs (behind)
    t.vl(-3, -6 + by, -2, D[2]); t.vl(2, -6 + by, -2, D[2]);
  });
  part(b, (t) => {
    t.ell(0, -9 + by, 4, 3.6, (x, y) => (v === 3 && y >= -10 + by && y <= -8 + by && (x === -1 || x === 0) ? DEER_PALE : x >= 2 ? D[2] : x <= -3 ? D[0] : D[1]));
  });
  part(b, (t) => {
    t.vl(-2, -6 + by, -1 - lift[0], D[1]); t.p(-2, -1 - lift[0], HOOF);
    t.vl(1, -6 + by, -1 - lift[1], D[1]); t.p(1, -1 - lift[1], HOOF);
  });
  const hy = graze ? 5 : 0;
  part(b, (t) => {
    if (v === 0) {
      t.rect(-1, -14 + by + hy, 2, 4, D[1]);
      t.rect(-2, -17 + by + hy, 4, 4, D[1]);
      t.hl(-2, 1, -17 + by + hy, D[0]);
      t.hl(-1, 0, -14 + by + hy, D[2]);
      t.p(-2, -16 + by + hy, EYE); t.p(1, -16 + by + hy, EYE);
    } else {
      t.rect(-2, -16 + by + hy, 4, 3, D[2]);
    }
    t.hl(-4, -3, -17 + by + hy, D[1]); t.hl(2, 3, -17 + by + hy, D[1]);
    t.line(-2, -18 + by + hy, -3, -21 + by + hy, ANTLER[1]); t.p(-4, -20 + by + hy, ANTLER[0]);
    t.line(1, -18 + by + hy, 2, -21 + by + hy, ANTLER[1]); t.p(3, -20 + by + hy, ANTLER[0]);
  });
}

function drawRabbit(b: Buf, v: View, pose: AnimalPose, f: number): void {
  const H = HARE;
  if (pose === 'down') {
    part(b, (t) => {
      t.ell(0, -1.6, 3, 1.5, H[1]);
      t.ell(-3, -1.5, 1.4, 1.2, H[1]);
      t.hl(-6, -5, -2, H[2]); t.hl(-6, -5, -1, H[2]);
      t.p(3, -1, HARE_TAIL);
      t.p(1, 0, H[2]); t.p(-1, 0, H[2]);
      t.p(-3, -2, DEAD_EYE);
    });
    return;
  }
  const hop = pose === 'run' ? [0, -1, -2, -1][f] : pose === 'walk' ? [0, -1, 0, 0][f] : 0;
  const stretch = (pose === 'run' && (f === 1 || f === 2)) || (pose === 'walk' && f === 1);
  const earDown = pose === 'idle' && f === 1;
  part(b, (t) => {
    if (v === 1) {
      if (stretch) t.ell(0.5, -2.5 + hop, 3.4, 1.6, (_x, y) => (y >= -2 + hop ? H[2] : H[1]));
      else t.ell(0.5, -2.5 + hop, 2.8, 2, (_x, y) => (y >= -1 + hop ? H[2] : H[1]));
      t.ell(-2.5, -4 + hop, 1.6, 1.5, H[1]);
      t.p(-3, -4 + hop, EYE);
      t.line(-1, -5 + hop, earDown ? 1 : 0, earDown ? -6 + hop : -8 + hop, H[2]);
      t.line(-2, -5 + hop, -2, -8 + hop, H[1]);
      t.p(3, -3 + hop, HARE_TAIL);
      if (stretch) t.hl(3, 4, -1 + hop, H[2]);
      else t.hl(1, 2, -1 + hop, H[2]);
    } else {
      t.ell(0, -2.5 + hop, 2.6, 2, H[1]);
      t.ell(0, -4.5 + hop, 2, 1.6, v === 0 ? H[1] : H[2]);
      t.vl(-1, -6 + hop, earDown ? -7 + hop : -8 + hop, H[1]);
      t.vl(0, -6 + hop, -8 + hop, H[2]);
      if (v === 0) { t.p(-2, -5 + hop, EYE); t.p(1, -5 + hop, EYE); }
      else { t.p(-1, -2 + hop, HARE_TAIL); t.p(0, -2 + hop, HARE_TAIL); }
    }
  });
}

function drawBoar(b: Buf, v: View, pose: AnimalPose, f: number): void {
  const B = BOAR;
  if (pose === 'down') {
    part(b, (t) => {
      t.line(-3, -1, -4, 1, B[2]); t.line(4, -1, 5, 1, B[2]);
    });
    part(b, (t) => {
      t.ell(1, -3, 6.5, 2.6, (_x, y) => (y <= -5 ? B[0] : B[1]));
      for (let x = -3; x <= 5; x += 2) t.p(x, -6, BRISTLE);
      t.rect(-9, -4, 4, 3, B[1]); t.rect(-11, -3, 2, 2, SNOUT);
      t.p(-9, -1, TUSK); t.p(-7, -3, DEAD_EYE);
    });
    return;
  }
  if (v === 1) {
    // 横向き（左向き）：肩が盛り上がり、尻へ低くなる。頭は長い楔で、鼻先と牙が前へ出る。脚は短い。
    const run = pose === 'run';
    const by = run ? [0, -1, -1, 0][f] : 0;
    const root = pose === 'idle' && f === 1 ? 1 : 0; // 鼻で地面を掘る
    const top = (x: number) => (x <= -3 ? -11 : x <= 0 ? -12 + Math.max(0, x + 1) : x <= 4 ? -10 : -9) + by;
    const bot = (x: number) => (x >= 6 ? -6 : -5) + by;
    const legsP = (far: boolean) => part(b, (t) => {
      for (const [x, ph] of (far ? [[-2, 2], [5, 0]] : [[-3, 0], [4, 2]]) as [number, number][]) {
        const sw = run ? (x < 0 ? [-2, -1, 1, 1][f] : [2, 1, -1, -1][f]) : legPhase(pose, f, ph, 1);
        const C = far ? B[2] : B[1];
        t.line(x, -5 + by, x + sw, -1, C); t.line(x + 1, -5 + by, x + 1 + sw, -2, far ? B[3] : B[2]);
        t.hl(x + sw - 1, x + sw, -1, HOOF);
      }
    });
    legsP(true);
    part(b, (t) => {
      for (let x = -4; x <= 7; x++) for (let y = top(x); y <= bot(x); y++) {
        let c = B[1];
        if (y === top(x)) c = B[0];
        else if (y >= bot(x) - 1) c = B[2];
        else if (hash(x, y, 71) < 0.18) c = B[2]; // 粗い毛並み
        t.p(x, y, c);
      }
      // たてがみ：肩から背へ逆立つ
      for (let x = -4; x <= 3; x++) if ((x + 9) % 2 === 0) t.p(x, top(x) - 1, BRISTLE);
      t.p(8, -9 + by, B[2]); t.p(8, -8 + by, B[2]); // 尾
      // 頭：肩から前下へ細る楔
      const r = root;
      for (let x = -10; x <= -5; x++) {
        const y0 = -10 + Math.round((x + 5) * -0.6 * -1) + by + r, y1 = -5 + by + r;
        for (let y = Math.max(y0, -10 + by + r + Math.max(0, -5 - x)); y <= y1; y++) t.p(x, y, y === y1 ? B[2] : x === -10 ? SNOUT : B[1]);
      }
      t.p(-11, -6 + by + r, SNOUT); t.p(-11, -5 + by + r, SNOUT);
      t.p(-9, -7 + by + r, TUSK); t.p(-9, -8 + by + r, TUSK); // 反り上がる牙
      t.p(-7, -8 + by + r, EYE);
      t.p(-5, -11 + by + r, B[2]); t.p(-4, -12 + by + r, B[1]); // 耳
    });
    legsP(false);
    return;
  }
  const lift = pose === 'walk' || pose === 'run' ? (f === 1 ? [1, 0] : f === 3 ? [0, 1] : [0, 0]) : [0, 0];
  part(b, (t) => {
    t.vl(-3, -3, -1 - lift[0], B[2]); t.p(-3, -1 - lift[0], HOOF);
    t.vl(2, -3, -1 - lift[1], B[2]); t.p(2, -1 - lift[1], HOOF);
  });
  part(b, (t) => {
    t.ell(0, -5.5, 4.6, 3.6, (x, y) => (y <= -8 ? B[0] : x >= 2 ? B[2] : B[1]));
    for (let x = -3; x <= 2; x += 2) t.p(x, -9, BRISTLE);
    if (v === 3) { t.p(-1, -5, B[2]); t.p(-1, -4, B[2]); }
  });
  if (v === 0) {
    const root = pose === 'idle' && f === 1 ? 1 : 0;
    part(b, (t) => {
      t.rect(-3, -7 + root, 6, 5, B[1]);
      t.hl(-3, 2, -7 + root, B[0]);
      t.rect(-1, -3 + root, 2, 2, SNOUT);
      t.p(-2, -3 + root, TUSK); t.p(1, -3 + root, TUSK);
      t.p(-2, -6 + root, EYE); t.p(1, -6 + root, EYE);
      t.p(-3, -8 + root, B[2]); t.p(2, -8 + root, B[2]);
    });
  } else {
    part(b, (t) => { t.p(-3, -9, B[2]); t.p(2, -9, B[2]); });
  }
}

export function animalSprite(kind: AnimalKind, dir: Dir, pose: AnimalPose, frame: number): Sprite {
  const f = wrap(frame, frames(pose));
  const key = `${kind}|${dir}|${pose}|${f}`;
  const hit = animalCache.get(key);
  if (hit) return hit;
  let b = kind === 'deer' ? makeBuf(32, 28, 16, 24) : kind === 'boar' ? makeBuf(28, 22, 14, 19) : makeBuf(16, 14, 8, 12);
  const v: View = dir === 2 ? 1 : (dir as View);
  if (kind === 'deer') drawDeer(b, v, pose, f);
  else if (kind === 'boar') drawBoar(b, v, pose, f);
  else drawRabbit(b, v, pose, f);
  if (dir === 2) b = b.flipped();
  const s = b.sprite();
  animalCache.set(key, s);
  return s;
}
const animalCache = new Map<string, Sprite>();
