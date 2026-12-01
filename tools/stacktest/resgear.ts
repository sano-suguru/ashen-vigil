// 務めごとの装い・持ち物・姿（採集人から先の住民）。体の組み立ては resident3d.ts の build。
// 農夫・薬師・男の子は resident3d.ts の中で作る（前に作った見た目を変えないため）。
import { Part, hsh, add, lerp3, type V3 } from './kit';
import {
  SKIN, HAIR, HAIR_D, CLOTH, BELT, BUCKLE, ROPE, ROPE_D, WOOD, IRON, IRON_D, STEEL, SHIRT, HOOD,
} from './resmats';
import type { Ctx, Rig, ResPose } from './resident3d';
import type { Look } from './resmats';

// ---------------------------------------------------------------------------------------------
// 小さな道具
// ---------------------------------------------------------------------------------------------
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const scale = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
/** x 軸まわりに前へ倒す（胴の傾きと同じ）。 */
export const rotX = (p: V3, c: V3, a: number): V3 => {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
};

// ---------------------------------------------------------------------------------------------
// 姿
// ---------------------------------------------------------------------------------------------

/** 大人の女の、腕を下ろした手（薬師と同じ）。男は農夫と同じ。 */
function rest(l: Look): Rig {
  const f = l.sex === 'f';
  return {
    crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0,
    handR: f ? [-3.8, 0.7, 12.1] : [-4.3, 0.8, 12.2], handL: f ? [3.8, 0.3, 12.1] : [4.3, 0.2, 12.2], tool: [0, 0.3, -1],
  };
}
/** 歩きの脚と腕（道具を持たない腕は大きく振る）。 */
function walk(r: Rig, l: Look, f: number, swingR = true): number {
  const s = [1, 0, -1, 0][f], st = l.sex === 'f' ? 2.6 : 2.8, lift = l.sex === 'f' ? 1.1 : 1.2;
  r.stride = [s * st, -s * st];
  r.lift = [f === 3 ? lift : 0, f === 1 ? lift : 0];
  r.crouch = f % 2 ? -0.4 : 0;
  r.handL = add(r.handL, [0, s * 1.8, 0.2]);
  if (swingR) r.handR = add(r.handR, [0, -s * 1.8, 0.2]);
  return s;
}

export function rigJob(l: Look, pose: ResPose, f: number): Rig {
  switch (l.job) {
    case 'gatherer': return rigGatherer(l, pose, f);
    default: return rest(l);
  }
}

/**
 * 採集人：斧は、ふだん右肩に担ぐ（手は胸の前、柄は肩の上を越え、斧の頭は肩の後ろ）。
 * 働く：振り上げる → 前の低い所へ打ち下ろす。攻撃：振り上げる → 前へ振り出す（柄は水平） → 体の前を振り抜く。
 */
function rigGatherer(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l);
  const fem = l.sex === 'f', dz = fem ? 0 : 0.9; // 男は肩が 0.9 高い
  const carry = () => {
    r.handR = [-2.0, 2.0, 15.0 + dz]; r.elbowR = [-4.0, 0.6, 13.2 + dz];
    r.tool = [-0.42, -0.38, 0.82]; // 肩の上に乗せ、斧の頭は頭の外（ドット絵：柄は縦から 30 度ほど外へ）
  };
  // 振り上げ：手は頭の上の外、斧は外と後ろへ傾ける（ドット絵：正面から見て柄が外へ斜めに立つ）。
  const raise = () => { r.handR = [-3.5, -0.9, 23.0 + dz]; r.tool = [-0.4, -0.5, 0.77]; r.lean = -0.08; };
  switch (pose) {
    case 'idle': carry(); r.bob = f ? 0.7 : 0; break;
    case 'walk': {
      carry();
      const s = walk(r, l, f, false);
      r.handR = add(r.handR, [0, 0, Math.abs(s) * 0.15]);
      break;
    }
    case 'work':
      if (f === 0) raise();
      else { r.crouch = 1; r.lean = 0.16; r.handR = [-1.2, 4.4, 12.6 + dz]; r.tool = [0.06, 0.62, -0.78]; r.handL = add(r.handL, [0, 1.2, 0.3]); }
      break;
    case 'attack':
      if (f === 0) { raise(); r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.4, 5.6, 15.2 + dz]; r.tool = [0.05, 1, -0.05]; }
      if (f === 2) { r.lean = 0.12; r.stride = [1.8, -1.6]; r.handR = [1.4, 5, 11.2 + dz]; r.tool = [0.45, 0.55, -0.7]; }
      break;
    case 'down': r.handR = [-3.9, 0.5, 11.6 + dz]; r.tool = [0, 0.06, -1]; break;
  }
  return r;
}

// ---------------------------------------------------------------------------------------------
// 体の差し替え
// ---------------------------------------------------------------------------------------------

/** 袖の素材。 */
export function armMat(c: Ctx): number {
  switch (c.G.sleeve) {
    case 'skin': return SKIN;
    case 'shirt': return SHIRT;
    case 'hood': return HOOD;
    default: return CLOTH;
  }
}

/** 務めの胴（長衣・スカートのない女の上着など）。作ったら true。 */
export function torsoOf(_c: Ctx): boolean {
  return false;
}

/** 務めの帯（採集人から先）。作ったら true。農夫・薬師・男の子は false（resident3d.ts の中で作る）。 */
export function beltOf(c: Ctx): boolean {
  const { m, l, T, Ti, belt, fem, G } = c;
  if (isOld(l)) return false;
  // 帯の輪の大きさ：女はスカートの腰、男は上着の腰。
  const rx = fem ? 2.95 : 3.45, ryF = fem ? 2.12 : 1.95, ryB = fem ? 2.02 : 1.95;
  const at = belt + (fem ? 0.15 : 0.4);
  if (G.belt === 'rope') {
    m.fill(Part.Body, [-5, -5, belt - 1], [5, 5, belt + 1.5], (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - at) > 0.5) return 0;
      return (lx / rx) ** 2 + (ly / (ly > 0 ? ryF : ryB)) ** 2 <= 1 ? ROPE : 0;
    });
    // 結び目と、垂れた端（ドット絵：前の右寄りに縄の端が 3 段垂れる）。
    const knot = T([-0.9, ryF - 0.05, at - 0.05]);
    m.ell(Part.Body, knot, 0.65, 0.6, 0.6, ROPE);
    m.cap(Part.Body, knot, T([-1.15, ryF + 0.2, at - 2.4]), 0.45, ROPE);
    m.ell(Part.Body, T([-1.15, ryF + 0.2, at - 2.5]), 0.5, 0.5, 0.45, ROPE_D);
  } else {
    m.fill(Part.Body, [-5, -5, belt - 1], [5, 5, belt + 1.5], (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - at) > 0.5) return 0;
      return (lx / rx) ** 2 + (ly / (ly > 0 ? ryF : ryB)) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(T([-1.2, ryF + 0.05, at]), rotX([0, 1, 0], [0, 0, 0], c.g.lean), BUCKLE);
  }
  if (G.coil) coil(c, rx, at);
  return true;
}
function isOld(l: Look): boolean {
  return l.age !== 'elder' && (l.job === 'farmer' || l.job === 'herbalist' || (l.age === 'child' && l.sex === 'm'));
}

/**
 * 腰に下げた縄の束（左腰の少し後ろ）。巻いた縄の厚い輪で、巻きの間は暗い。帯から吊る短い縄。
 * 細い輪にすると回した時に点線になるので、輪の幅（縄の巻きの束）を太くとる。
 */
function coil(c: Ctx, rx: number, at: number): void {
  const { m, T } = c;
  const cc = T([rx + 0.55, -0.45, at - 2.0]);
  const ax: V3 = norm(T([1, 0.25, at - 2.0]).map((v, i) => v - T([0, 0, at - 2.0])[i]) as V3); // 輪の軸（ほぼ横）
  m.fill(Part.ItemL, add(cc, [-2.2, -2.2, -2.2]), add(cc, [2.2, 2.2, 2.2]), (x, y, z) => {
    const d = sub([x, y, z], cc), along = dot(d, ax);
    if (Math.abs(along) > 0.62) return 0;
    const rr = Math.hypot(d[0] - ax[0] * along, d[1] - ax[1] * along, d[2] - ax[2] * along);
    if (rr > 1.55 || rr < 0.55) return 0;
    return (rr * 2.6) % 1 < 0.32 ? ROPE_D : ROPE; // 巻きの筋
  });
  m.cap(Part.ItemL, T([rx - 0.1, -0.3, at]), add(cc, [0, 0, 1.2]), 0.42, ROPE_D); // 吊る縄
}

// ---------------------------------------------------------------------------------------------
// 頭（帽子のない髪・頭巾など）
// ---------------------------------------------------------------------------------------------

/**
 * 首から上（首は resident3d.ts で作る）。顔は肌と髪だけで、目は描かない。小さな鼻のふくらみで向きを見せる。
 * 帽子のない頭は、髪を頭より一回り外へ盛る（地肌と同じ大きさだと見下ろしで頭が肌の玉に見える）。
 */
export function headOf(c: Ctx): void {
  const { m, G, hc } = c;
  const hatless = G.hat === 'none';
  const hairAt = (x: number, y: number, z: number): boolean => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    const rag = hsh(x, y, z, 11) < 0.3 ? 0.3 : 0;
    if (G.hair === 'bald') return (dy < -0.9 || Math.abs(dx) > 1.9) && dz > -1.3 + rag && dz < 0.5 - rag && dy < 0.5;
    if (dz > 0.62 + rag + Math.max(0, dy) * 0.3) return true; // 上と前髪（前の生え際は高め）
    if (dy < -0.55 && dz > -1.7 + rag) return true; // 後ろ
    if (Math.abs(dx) > 1.65 && dy < 0.7 && dz > -0.5 + rag) return true; // 耳の上の横
    return false;
  };
  const hairCol = (x: number, _y: number, z: number) => (hsh(x * 1.3, 0, z * 0.4, 13) < 0.22 ? HAIR_D : HAIR);
  if (hatless && G.hair !== 'bald') {
    m.ell(Part.Head, add(hc, [0, -0.18, 0.14]), 2.72, 2.78, 2.78, (x, y, z) => (hairAt(x, y, z) && y - hc[1] < 1.4 ? hairCol(x, y, z) : 0));
  }
  m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => (hatless && hairAt(x, y, z) ? hairCol(x, y, z) : SKIN));
  if (G.hair === 'long' && hatless) longHair(c);
  if (G.hair === 'bun' && hatless) m.ell(Part.Head, add(hc, [0, -2.45, 0.7]), 1.3, 1.15, 1.25, HAIR);
  m.ell(Part.Head, add(hc, [0, 2.38, -0.4]), 0.5, 0.5, 0.55, SKIN); // 鼻
}

/**
 * 長い髪：後ろは肩甲骨の上まで背へ垂れ、横は顔の両脇から肩の前へ下りる（ドット絵：横の髪が顎の 2 段下まで、
 * 後ろは頭の下に 4 段）。毛束の筋は暗い一段、毛先は不揃い。
 */
function longHair(c: Ctx): void {
  const { m, hc, sho, T } = c;
  const low = sho - 2.9;
  m.fill(Part.Head, [hc[0] - 3.2, hc[1] - 4.5, low - 1], [hc[0] + 3.2, hc[1] + 1.2, hc[2] + 1], (x, y, z) => {
    const dx = x - hc[0];
    if (z > hc[2] + 0.2 || z < low - 0.8) return 0;
    // 背の面（頭の後ろの丸みから、首を越えて背へ）。
    const [, ly, lz] = c.Ti(x, y, z);
    const back = lz > sho + 0.6 ? hc[1] - Math.sqrt(Math.max(0, 1 - ((z - hc[2]) / 2.75) ** 2)) * 2.7 : -1.65 - Math.max(0, sho + 0.6 - lz) * 0.06;
    const yy = lz > sho + 0.6 ? y : ly;
    const w = 2.35 - Math.max(0, sho - lz) * 0.12;
    if (Math.abs(dx) > w || yy > back + 0.35 || yy < back - 1.15) return 0;
    const tip = low + (hsh(x, 0, 0, 17) < 0.4 ? 0.7 : 0) + (Math.abs(dx) > w - 0.6 ? 0.6 : 0);
    if (lz < tip) return 0;
    return ((dx * 1.4) % 1.6 + 1.6) % 1.6 < 0.42 ? HAIR_D : HAIR; // 毛束の筋
  });
  // 横の髪：顔の両脇から、首の脇を通って肩の前へ。
  for (const sd of [-1, 1]) {
    const a = add(hc, [sd * 2.25, -0.4, 0.4]), b = T([sd * 2.0, 0.35, sho - 0.9]);
    m.cap(Part.Head, a, b, 0.75, (x, _y, z) => (hsh(x, 0, z, 19) < 0.2 ? HAIR_D : HAIR));
    m.cap(Part.Head, add(hc, [sd * 2.15, -1.2, 0.2]), T([sd * 1.9, -0.6, sho - 0.6]), 0.8, HAIR);
  }
}

// ---------------------------------------------------------------------------------------------
// 持ち物
// ---------------------------------------------------------------------------------------------

export function gearOf(c: Ctx): void {
  switch (c.l.job) {
    case 'gatherer': axe(c); break;
    default: break;
  }
}

/**
 * 斧：木の柄と、先の鉄の頭。刃は柄と直角に、振る向きの前へ（振り上げた時は前、前へ振り出した時は下）。
 * 刃先は研いだ明るい縁で、刃は先へ広がる（髭のある斧）。刃の厚みは 1.2 より厚く（薄いと層の間が透ける）。
 */
function axe(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  const top = add(hd, scale(td, 7.0));
  m.cap(Part.ItemR, add(hd, scale(td, -2.2)), add(hd, scale(td, 7.6)), 0.6, WOOD, true);
  let bd = cross(td, [1, 0, 0]);
  if (Math.hypot(...bd) < 0.35) bd = cross(td, [0, 0, 1]);
  bd = norm(bd);
  if (Math.abs(td[0]) > 0.3 && dot(bd, [0, 0.3, -1]) < 0) bd = scale(bd, -1); // 横へ振る時は、刃を下・前へ
  const ac = norm(cross(td, bd));
  m.fill(Part.ItemR, add(top, [-4, -4, -4]), add(top, [4, 4, 4]), (x, y, z) => {
    const d = sub([x, y, z], top), u = dot(d, td), w = dot(d, bd), a = Math.abs(dot(d, ac));
    if (w < -1.0 || w > 3.5) return 0;
    if (w < 0.85) { // 柄を包む受け口と、後ろの小さな出っ張り
      if (Math.abs(u) > 0.95 || a > 0.85) return 0;
      if (w < -0.6 && Math.abs(u) > 0.55) return 0;
      return IRON_D;
    }
    const half = 0.95 + (w - 0.85) * 0.45; // 刃は先へ広がる
    if (u < -half - 0.2 || u > half * 0.75 + 0.15) return 0;
    if (a > 0.72 - (w - 0.85) * 0.06) return 0;
    return w > 2.85 ? STEEL : IRON;
  });
}
