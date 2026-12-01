// 穢れの樹を積み重ねで作り込む。見本は今のドット絵（pixels.ts の drawTree・rootSprite）。高さ 48 ほど。
//   根に死者を抱え込んだ、黒く枯れた大木。幹は根元が太く上へ細りながら捩じれ、樹皮には捩じれた筋。
//   裂け目の中に頭蓋（鈍く光る目）と肋、腐れた手が外へ伸びる。樹皮に骨が埋もれる。根は地を這って広がり、
//   根元には亡骸が半ば呑まれる（布と灰緑の肌、片腕）。枝は捩じれて天へ爪のように広がり、布切れが垂れる。
// 姿：歩き 4（枝先がゆっくり揺れる）・攻撃 3（根を突き出す時、幹が震える）・構え・よろめき 2・倒れ（折れた切り株と横たわる幹）。
// 根の絵：予兆（盛り上がって割れる土、跳ねる土の 2 コマ）と、突き出た根（四本、先は鋭く骨のように白い）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from '../../src/art/stack/kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const BARK = 1, BARK_D = 2, SKIN = 3, RAG = 4, BONE = 5, SLIT = 6, GLOW = 7, ROOT = 8, DIRT = 9, DIRT_D = 10;
const MATS: Mat[] = [];
MATS[BARK] = { r: rp(0x3a302a, 0.2, 0.4) };
MATS[BARK_D] = { r: rp(0x2a221d, 0.16, 0.36) }; // 捩じれた樹皮の筋
MATS[SKIN] = { r: rp(0x5f6a52, 0.2, 0.34) };
MATS[RAG] = { r: rp(0x4a4438, 0.2, 0.34) };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[GLOW] = { r: R(0xd8eec0, 0xd8eec0, 0xd8eec0, 0xd8eec0), flat: 0xc8dcb0, glow: true };
MATS[ROOT] = { r: rp(0x6a5644, 0.26, 0.4) }; // 土から出たばかりの根は、幹より明るい
MATS[DIRT] = { r: rp(0x4a3c2c, 0.2, 0.36) };
MATS[DIRT_D] = { r: rp(0x2e251b, 0.16, 0.32) };

export type TrPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const TR_POSES: [TrPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function tree(pose: TrPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? fallen(r) : build(pose === 'walk' ? [0, 1, 0, -1][f] : 0, pose === 'attack' ? (f % 2 ? 1 : -1) : 0, r);
    cache.set(key, m);
  }
  return m;
}

function build(sway: number, shake: number, r: number): Model {
  const m = new Model(r, MATS, 22, 52);
  const axis = (z: number): V3 => [Math.sin(z * 0.22) * 1.5 + shake * Math.min(1, z / 10), Math.cos(z * 0.18) * 0.9 - 0.9, z];
  // 幹：根元は太く、上へ細りながら捩じれる。樹皮には螺旋の筋。
  m.fill(Part.Body, [-9, -9, 0], [9, 9, 32], (x, y, z) => {
    if (z > 31) return 0;
    const a = axis(z), rad = 2.2 + 3.2 * Math.max(0, 1 - z / 30) ** 1.4 + (z < 3 ? (3 - z) * 0.6 : 0);
    const dx = x - a[0], dy = y - a[1], d = Math.hypot(dx, dy);
    if (d > rad) return 0;
    // 裂け目（前の面）：中は暗い。
    // 口は開け（中の頭蓋と肋が見えるように）、奥だけ暗く塗る。
    if (dy > 0 && z > 9 && z < 19.5 && Math.abs(dx) < (z < 11 || z > 17 ? 0.9 : 1.7) && dy > rad - 2.4) return dy > rad - 1.0 ? 0 : SLIT;
    const th = Math.atan2(dy, dx);
    if (((th / (2 * Math.PI)) * 6 + z * 0.16) % 1 < 0.2 || hsh(x, y, z, 7) < 0.06) return BARK_D;
    return BARK;
  });
  // 裂け目の中の頭蓋（鈍く光る目）・肋・外へ伸びる腐れた手。樹皮に埋もれた骨。
  const sp = (z: number): V3 => { const a = axis(z), rad = 2.2 + 3.2 * Math.max(0, 1 - z / 30) ** 1.4; return [a[0], a[1] + rad - 1.5, z]; };
  m.ell(Part.Extra, sp(15), 0.9, 0.8, 0.9, BONE);
  m.feature(add(sp(15), [-0.4, 0.8, -0.1]), [0, 1, 0], GLOW);
  for (const z of [12, 10.2]) m.cap(Part.Extra, add(sp(z), [-0.9, 0, 0]), add(sp(z), [0.9, 0, 0]), 0.45, BONE);
  const hand0 = add(sp(11), [0.8, 0.4, 0]);
  m.cap(Part.Extra, hand0, add(hand0, [2.6, 2.4, -2.6]), 0.6, SKIN);
  m.ell(Part.Extra, add(hand0, [3.0, 2.8, -3.0]), 0.7, 0.7, 0.6, SKIN);
  for (const [z, a] of [[22, 2.2], [5, -1.2], [26, -2.4]]) { const p = axis(z), rad = 2.2 + 3.2 * Math.max(0, 1 - z / 30) ** 1.4; m.ell(Part.Body, [p[0] + Math.cos(a) * rad, p[1] + Math.sin(a) * rad, z], 0.6, 0.6, 0.5, BONE); }
  // 根：地を這って広がる（太い根と、その上の細い根）。
  for (const [ang, len] of [[3.3, 16], [2.5, 11], [-0.2, 12], [0.6, 17], [4.4, 9], [1.4, 8], [5.2, 13]] as [number, number][]) {
    const base: V3 = [shake * 0.3, -0.9, 1.6], tip: V3 = [Math.cos(ang) * len, Math.sin(ang) * len * 0.8 - 0.9, 0.5];
    m.cap(Part.Extra, base, lerp3(base, tip, 0.55), 1.2, BARK);
    m.cap(Part.Extra, lerp3(base, tip, 0.55), tip, 0.75, BARK_D);
  }
  // 根元に半ば呑まれた亡骸：根に沿って寝た布の胴、灰緑の頭、上へ伸びる片腕。
  const cb: V3 = [6.5, 3.2, 1.0];
  m.cap(Part.Extra, cb, add(cb, [3.6, 1.6, 0]), 1.2, RAG);
  m.ell(Part.Head, add(cb, [4.6, 2.2, 0.4]), 1.2, 1.2, 1.1, SKIN);
  m.feature(add(cb, [4.6, 3.3, 0.6]), [0, 1, 0], SLIT);
  m.cap(Part.Extra, add(cb, [0.4, 0, 0.6]), add(cb, [-1.6, 1.2, 4.0]), 0.55, SKIN);
  // 枝：捩じれて、天へ爪のように広がる。先は細る。枝先はゆっくり揺れる。
  const brs: [V3, V3][] = [
    [[0, -1, 28], [-12, -3, 40]], [[-7, -2.5, 36], [-16, -5, 44]], [[0, -1, 29], [11, 1, 42]], [[6, 0.6, 37], [15, 2, 47]],
    [[0, -1, 30], [2, 0, 48]], [[-10, -2.5, 38], [-8, -1, 46]], [[0, -0.6, 29], [-3, 9, 41]], [[0, -1.2, 29], [3, -11, 43]], [[-1.5, 6, 37], [2, 10, 45]],
  ];
  const tops: V3[] = [];
  for (const [a0, b0] of brs) {
    const b1: V3 = add(b0, [b0[0] > 0 ? sway : -sway, 0, 0]);
    const a1 = add(a0, [shake * 0.8, 0, 0]);
    const mid = add(lerp3(a1, b1, 0.5), [Math.sin(b0[0]) * 1.2, Math.cos(b0[1]) * 1.0, 0.6]);
    m.cap(Part.ItemR, a1, mid, 1.1, BARK);
    m.cap(Part.ItemR, mid, b1, 0.62, BARK_D, true);
    tops.push(b1);
  }
  m.cap(Part.Body, [shake * 0.8, -1, 27], [shake, -1, 32], 1.6, BARK);
  // 枝から垂れる布切れ（揺れる）。
  for (const [p, n] of [[lerp3(brs[0][0], tops[0], 0.85), 5], [lerp3(brs[2][0], tops[2], 0.85), 4]] as [V3, number][]) {
    m.cap(Part.Extra, p, add(p, [sway * 0.4, 0, -n]), 0.6, RAG);
  }
  return m;
}

/** 倒れ：折れた切り株（ささくれた上端）と、横たわる幹と枝。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 22, 12);
  m.fill(Part.Body, [-6, -6, 0], [6, 6, 8], (x, y, z) => {
    const d = Math.hypot(x, y + 0.9);
    if (d > 4.6) return 0;
    const top = 5.2 + hsh(Math.floor(x), Math.floor(y), 0, 9) * 2.2;
    if (z > top) return 0;
    return z > top - 0.8 ? BARK_D : BARK;
  });
  m.cap(Part.Body, [4, -0.4, 2.6], [26, 1.4, 2.0], 2.6, BARK);
  m.cap(Part.Body, [10, -0.2, 2.4], [24, 1.2, 1.8], 1.6, BARK_D);
  for (const [a, b] of [[[16, 1, 2.4], [20, 6, 4.4]], [[22, 1, 2], [27, -4, 3.6]], [[19, 0.6, 2.4], [23, -6, 1.2]]] as [V3, V3][]) m.cap(Part.ItemR, a, b, 0.7, BARK_D, true);
  for (const [x, y] of [[-8, 3], [-5, -6], [8, -7], [11, 7]]) m.cap(Part.Extra, [0, 0, 0.8], [x, y, 0.5], 0.9, BARK_D);
  return m;
}

// ---------------------------------------------------------------------------------------------
// 根の絵
// ---------------------------------------------------------------------------------------------

export const ROOT_POSES: [string, number][] = [['mound', 2], ['root', 1]];
/** 根：予兆（盛り上がって割れる土。跳ねる土が 2 コマで動く）と、突き出た根（四本、先は鋭く骨のように白い）。 */
export function root(kind: string, f: number, r = 1): Model {
  const key = `root:${kind}:${f}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  m = new Model(r, MATS, 10, 26);
  m.ell(Part.Body, [0, 0, 0.6], 7, 5, 1.6, (x, y, z) => (Math.abs(x * 0.6 - y) < 0.4 || Math.abs(x + y * 0.8 - 2) < 0.4 ? DIRT_D : z > 1.2 ? DIRT : DIRT_D));
  if (kind === 'mound') {
    for (const [x, y, k] of [[-4, 1, 0], [4, -1, 1], [1, 3, 0], [-2, -3, 1]] as [number, number, number][]) {
      const up = (f + k) % 2 ? 2.4 : 1.4;
      m.ell(Part.Extra, [x + (f % 2 ? 0.6 : 0) * Math.sign(x), y, up], 0.7, 0.7, 0.6, k ? DIRT : DIRT_D);
    }
  } else {
    for (const [x0, y0, x1, y1, h] of [[-4, 0.5, -7, 1, 14], [-0.5, -0.5, -1, -1, 22], [3, 0, 6, -1.5, 16], [1, 2, 3, 4, 10]] as [number, number, number, number, number][]) {
      // 根元は太く、先は鋭い（芯のある棒を細らせて重ねる）。先は骨のように白い。
      const a: V3 = [x0, y0, 0.5], b: V3 = [x1, y1, h];
      m.cap(Part.ItemR, a, lerp3(a, b, 0.5), 1.4, ROOT);
      m.cap(Part.ItemR, lerp3(a, b, 0.5), lerp3(a, b, 0.85), 0.95, ROOT);
      m.cap(Part.ItemR, lerp3(a, b, 0.85), b, 0.6, BONE, true);
      m.cap(Part.ItemR, add(a, [0.6, 0.4, 0]), lerp3(add(a, [0.6, 0.4, 0]), b, 0.4), 1.0, DIRT);
    }
  }
  cache.set(key, m);
  return m;
}
