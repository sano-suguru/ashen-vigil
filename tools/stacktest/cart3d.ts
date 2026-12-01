// 荷車を積み重ねで作り込む。見本は今のドット絵（pixels.ts の drawCart・cartWheel・corpseHeap）。
//   腐れた板の荷台（板の継ぎ目と柱、ところどころ黒ずみ、一枚抜けて中の亡骸がのぞく）。錆びた鉄の輪の大きな車輪が二つ、
//   輻は木。引き手の方へ伸びる轅と、後ろの支え木。荷台には亡骸が積まれ（ぼろ布の胴・灰緑の頭）、横から垂れた腕が揺れ、
//   後ろから裸足の足がはみ出し、上にこわばった腕が突き出る。
// 姿：歩き 4（車輪が回る）・攻撃 3・構え（空の荷台）・よろめき 2・倒れ（壊れた荷車：傾いた荷台、外れた車輪、こぼれた骨）。
import { Model, Part, hsh, add, type Mat, type Ramp, type V3 } from '../../src/art/stack/kit';

const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const WOOD = 1, WOOD_D = 2, RIM = 3, RUST = 4, RAG = 5, SKIN = 6, SLIT = 7, BONE = 8, HUB = 9;
const MATS: Mat[] = [];
MATS[WOOD] = { r: rp(0x4c3b2a, 0.22, 0.36) };
MATS[WOOD_D] = { r: rp(0x3a2c1f, 0.18, 0.34) }; // 板の継ぎ目・柱・黒ずみ
MATS[RIM] = { r: rp(0x4a4b51, 0.22, 0.3) };
MATS[RUST] = { r: rp(0x7a5844, 0.18, 0.3) };
MATS[RAG] = { r: rp(0x4a4438, 0.2, 0.34) };
MATS[SKIN] = { r: rp(0x7b8868, 0.2, 0.32) };
MATS[SLIT] = { r: [0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08], flat: 0x0e0a08 };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[HUB] = { r: rp(0x6a5038, 0.22, 0.34) };

export type CtPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const CT_POSES: [CtPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function cart(pose: CtPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? broken(r) : build(pose !== 'guard', ((f % 4) * Math.PI) / 8, f, r); cache.set(key, m); }
  return m;
}

const BX = 10.5, BY0 = -15, BY1 = 14, BZ0 = 9, BZ1 = 17;
function build(loaded: boolean, spin: number, f: number, r: number): Model {
  const m = new Model(r, MATS, 28, 26);
  // 荷台：板の壁（厚さ 1.2）と床。板の継ぎ目は 3 ごと、柱は四隅と横の中ほど。抜けた板の穴。
  m.fill(Part.Body, [-BX - 1, BY0 - 1, BZ0], [BX + 1, BY1 + 1, BZ1], (x, y, z) => {
    if (Math.abs(x) > BX || y < BY0 || y > BY1 || z < BZ0 || z > BZ1) return 0;
    const wall = Math.abs(x) > BX - 1.2 || y < BY0 + 1.2 || y > BY1 - 1.2, floor = z < BZ0 + 1.2;
    if (!wall && !floor) return 0;
    if (Math.abs(x) > BX - 1.2 && y > -2.5 && y < 3 && z > 12 && z < 14) return 0; // 抜けた板
    const post = (Math.abs(x) > BX - 1.2 && [BY0, -5, 5, BY1].some((py) => Math.abs(y - py) < 0.9)) || (Math.abs(x) < 0.9 && wall && !floor);
    if (post) return WOOD_D;
    if (Math.abs(((z - BZ0) % 3) - 0.3) < 0.45 || hsh(x, y, z, 177) < 0.08) return WOOD_D;
    return WOOD;
  });
  // 轅：引き手の方へ、後ろの支え木。
  for (const sd of [-1, 1]) m.cap(Part.Extra, [sd * 6, BY1, 11.5], [sd * 5, BY1 + 12, 10.5], 0.75, sd < 0 ? WOOD : WOOD_D, true);
  m.cap(Part.Extra, [0, BY1 + 8, 11], [0, BY1 + 8.5, 11], 0.6, WOOD_D); // 横木
  m.cap(Part.Extra, [0, BY0 + 1, BZ0], [0, BY0 - 1.5, 1.5], 0.7, WOOD_D, true);
  // 車軸と車輪。
  m.cap(Part.Extra, [-BX - 1.5, 0, 6], [BX + 1.5, 0, 6], 0.7, WOOD_D);
  for (const sd of [-1, 1]) wheel(m, [sd * (BX + 1.8), 0, 6], 6, spin * sd, sd < 0 ? Part.ItemR : Part.ItemL);
  if (loaded) heap(m, f);
  else for (const [x, y] of [[-6, -8], [5, 6]]) m.ell(Part.Extra, [x, y, BZ0 + 1.6], 1.6, 1.2, 0.4, RAG); // 空の荷台に残る布切れ
  return m;
}

/** 車輪：錆びた鉄の輪（ところどころ錆）、木の輻 8 本（回る）、こしき。厚さ 1.4。 */
function wheel(m: Model, c: V3, rad: number, spin: number, part: Part): void {
  m.fill(part, add(c, [-1, -rad - 1, -rad - 1]), add(c, [1, rad + 1, rad + 1]), (x, y, z) => {
    if (Math.abs(x - c[0]) > 0.7) return 0;
    const dy = y - c[1], dz = z - c[2], d = Math.hypot(dy, dz);
    if (d > rad) return 0;
    if (d > rad - 1.2) return hsh(y, z, 0, 175) < 0.25 ? RUST : RIM;
    if (d < 1.0) return HUB;
    const a = Math.atan2(dz, dy) - spin;
    const k = ((a / (Math.PI / 4)) % 1 + 1) % 1;
    return Math.min(k, 1 - k) * (Math.PI / 4) * d < 0.55 ? WOOD : 0;
  });
}

/** 荷台の亡骸の山：ぼろ布の胴と灰緑の頭が重なり、腕が垂れ、足がはみ出し、こわばった腕が突き出る。 */
function heap(m: Model, f: number): void {
  m.fill(Part.Extra, [-BX, BY0, BZ0 + 1], [BX, BY1, BZ1 + 5], (x, y, z) => {
    if (Math.abs(x) > BX - 1.2 || y < BY0 + 1.2 || y > BY1 - 1.2) return 0;
    const h = BZ1 + 1.4 + 1.6 * Math.cos(x * 0.3) * Math.cos(y * 0.18) + hsh(Math.floor(x / 2), Math.floor(y / 2), 0, 181) * 1.5;
    if (z > h) return 0;
    const k = hsh(Math.floor(x / 2), Math.floor(y / 2.5), Math.floor(z), 183);
    return k < 0.3 ? SKIN : k < 0.7 ? RAG : WOOD_D;
  });
  // 頭（落ちくぼんだ目・垂れた顎）。前の縁に垂れた頭と、山の上の頭。
  for (const [p, out] of [[[-3, BY1 - 0.4, BZ1 + 0.6], [0, 1, 0]], [[4, -4, BZ1 + 3.6], [0, 0, 1]], [[-6, -10, BZ1 + 2.8], [0, 0, 1]]] as [V3, V3][]) {
    m.ell(Part.Head, p, 1.4, 1.4, 1.3, SKIN);
    m.feature(add(p, scale(out, 1.4)), out, SLIT);
  }
  // 荷台の横から垂れて揺れる腕。
  const sw = (f % 2) * 0.6;
  m.cap(Part.Extra, [BX - 0.4, 1, BZ1 + 0.6], [BX + 0.6, 1 + sw, BZ1 - 4.5], 0.7, SKIN);
  // 後ろからはみ出す足。
  m.cap(Part.Extra, [2, BY0 + 1, BZ1 + 1], [2.4, BY0 - 4, BZ1 + 1.6], 0.75, RAG);
  m.ell(Part.Extra, [2.5, BY0 - 4.6, BZ1 + 1.8], 0.7, 0.9, 0.6, SKIN);
  // 上に突き出た、こわばった腕。
  m.cap(Part.Extra, [1, 3, BZ1 + 3.4], [2, 4.4, BZ1 + 7.4], 0.65, SKIN);
}

/** 倒れ：壊れた荷車。傾いて崩れた荷台、外れた車輪、こぼれた骨。 */
function broken(r: number): Model {
  const m = new Model(r, MATS, 28, 12);
  m.fill(Part.Body, [-12, -16, 0], [12, 15, 8], (x, y, z) => {
    const top = 6.4 - (x + 11) * 0.18; // 片側へ傾く
    if (Math.abs(x) > 10.5 || y < -14 || y > 13 || z > top || z < top - 3.2) return 0;
    if (z > top - 1.2 || Math.abs(x) > 9.3 || Math.abs(y + 0.5) > 12.3) return Math.abs(((y + 20) % 4) - 0.4) < 0.5 ? WOOD_D : WOOD;
    return 0;
  });
  m.cap(Part.Extra, [-6, 13, 2.4], [-9, 22, 0.8], 0.75, WOOD, true); // 折れた轅
  m.cap(Part.Extra, [6, 13, 3.4], [12, 20, 1.0], 0.75, WOOD_D, true);
  wheel(m, [-13, 2, 6], 6, 0.4, Part.ItemR); // 残った車輪
  // 外れて地に倒れた車輪
  m.fill(Part.ItemL, [9, -14, 0], [24, 0, 2], (x, y, z) => {
    const d = Math.hypot(x - 16, y + 7);
    if (z > 1.4 || d > 6) return 0;
    if (d > 4.8) return hsh(x, y, 0, 175) < 0.25 ? RUST : RIM;
    if (d < 1) return HUB;
    const a = Math.atan2(y + 7, x - 16) - 0.3, k = ((a / (Math.PI / 4)) % 1 + 1) % 1;
    return Math.min(k, 1 - k) * (Math.PI / 4) * d < 0.55 ? WOOD : 0;
  });
  for (const [x, y] of [[-8, -6], [-4, 4], [1, -8], [-2, 9], [4, 2], [-7, 8]]) m.cap(Part.Extra, [x, y, 6.5], [x + 1.4, y + 0.8, 6.2], 0.5, BONE);
  m.ell(Part.Extra, [3, -3, 6.8], 1.2, 1.2, 1.0, BONE);
  return m;
}

function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
