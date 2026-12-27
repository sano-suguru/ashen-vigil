// 眠らせぬ大司教（大聖堂の身廊）。くじを引かせ、一人を弔わずに門へ据えた者。引く者はくじに入らない（story.ts の cathedral-rule）。
// 口は、自分で書かせた布告の紙で封じてある（「何も言わない方でした。書かせるだけで」）。衣は一度も洗われず、代わりに書いた書記たちの腕が、衣の裂け目から生えている。
// 輪郭：鐘の形に張った重い外衣、二つに割れた高い司教冠、頭の後ろの鉄の輪（火の消えた蝋燭と札）、背より高い司教杖、脇から伸びる書記の腕。
// 光で飾らない。闇で光るのは目だけで、昼は暗い葡萄酒色の衣と、煤けた白の対比で読ませる。
import { Part, hsh, lerp3, add, type V3 } from '../kit';
import { ARM_MATS, S } from '../arms';
import { Body, R, rig, type BossArt, type Rig } from './body';

const COPE = 32, COPE2 = 33, LINE = 34, ALB = 35, ALB2 = 36, BAND = 37, SKIN = 38, SKIN2 = 39, EYE = 40, VOID = 41, TAG = 42, MITRE = 43, IRON = 44, WAX = 45, BOX = 46, INK = 47, PAGE = 48;
const mats = ARM_MATS.slice();
mats[COPE] = { r: R(0x8a3a48, 0x632433, 0x401624, 0x250d17) }; mats[COPE2] = { r: R(0x6e2c3c, 0x4b1b2a, 0x30111d, 0x1d0a12) }; mats[LINE] = { r: R(0x3a2430, 0x271720, 0x180e15, 0x0f090d) };
mats[ALB] = { r: R(0xd8ccae, 0xaea083, 0x776b56, 0x463f35) }; mats[ALB2] = { r: R(0xa8916c, 0x84704f, 0x594a36, 0x352c22) }; mats[BAND] = { r: R(0xe8c46c, 0xb48a3c, 0x755523, 0x453217) };
mats[SKIN] = { r: R(0xb6b09c, 0x8b8472, 0x5a544a, 0x35312c) }; mats[SKIN2] = { r: R(0x8a8372, 0x656052, 0x423e36, 0x282521) }; mats[EYE] = { r: R(0xcfe4ff, 0xcfe4ff, 0xcfe4ff, 0xcfe4ff), flat: 0xbfdcff, glow: true }; mats[VOID] = { r: R(0x0a080a, 0x0a080a, 0x0a080a, 0x0a080a), flat: 0x0a080a };
mats[TAG] = { r: R(0xe2cf9e, 0xb79f6e, 0x7b6845, 0x4a3e2b) }; mats[MITRE] = { r: R(0xf0e6ca, 0xc8ba98, 0x8a7d65, 0x544b3e) }; mats[IRON] = { r: R(0x767a84, 0x4c4f59, 0x2f3139, 0x1c1d23) }; mats[WAX] = { r: R(0xf2e8cc, 0xd0c19c, 0x938567, 0x5a503f) };
mats[BOX] = { r: R(0x7a5a3a, 0x573e29, 0x39291c, 0x231912) }; mats[INK] = { r: R(0x2c2a34, 0x1e1c25, 0x141219, 0x0c0b10) }; mats[PAGE] = { r: R(0xeee2c0, 0xcdbd95, 0x91835f, 0x5a5140) };

interface Look { g: Rig; /** 外衣の開き（0〜1）。 */ open: number; /** 裾の広がり。 */ flare: number; /** 箱の傾き。 */ tip: number; /** 引いた札を掲げる。 */ lot: boolean; /** 箱を持つ手。 */ box: V3; /** 書記の腕の上がり。 */ pens: number }
const CROOK: Partial<Rig> = { handR: [-9.6, 3.4, 20], dir: [-0.06, 0.05, 1], edge: [0.2, 1, 0] };
function pose(p: string, f: number): Look {
  const o: Look = { g: rig({ ...CROOK, drop: 0, lean: 0.06, sway: 0.4, handL: [6.6, 7.4, 17.4] }), open: 0.2, flare: 0, tip: 0, lot: false, box: [4.6, 8.4, 15.6], pens: 0 }, g = o.g;
  switch (p) {
    case 'attack': // 箱から一枚引き、高く掲げ、名指す
      o.lot = true;
      if (f === 0) { g.handL = [4.6, 8.4, 20]; g.nod = 0.3; o.lot = false; } else if (f === 1) { g.handL = [13, 2.4, 41]; g.lean = -0.1; g.twist = 0.25; o.open = 0.5; o.pens = 0.6; } else if (f === 2) { g.handL = [4.4, 16.4, 25]; g.lean = 0.26; g.twist = -0.5; g.sway = 2.4; o.open = 0.6; o.flare = 1; o.pens = 1; } else { g.handL = [3.4, 14.4, 19]; g.lean = 0.2; g.twist = -0.4; g.sway = 1.2; o.open = 0.4; o.pens = 0.5; }
      break;
    case 'slam': // 司教杖を両手で持ち上げ、床へ突き立てる
      g.dir = [0.02, 0.06, 1]; g.edge = [0, 1, 0];
      if (f === 0) { g.handR = [-4, 8, 25]; g.lean = 0; } else if (f === 1) { g.handR = [-3, 6.4, 34]; g.lean = -0.16; g.nod = -0.2; o.open = 0.5; o.pens = 0.7; } else if (f === 2) { g.handR = [-2.4, 11, 15]; g.lean = 0.34; g.drop = 3.4; g.sway = 3; o.flare = 2; o.open = 0.7; o.pens = 1; } else { g.handR = [-2.4, 10.6, 15.4]; g.lean = 0.3; g.drop = 3; g.sway = 1.4; o.flare = 1.2; o.open = 0.5; }
      g.handL = add(g.handR, [0.8, 0.2, 4.6]);
      break;
    case 'sweep': // 杖を寝かせて薙ぐ
      if (f === 0) { g.handR = [-9.4, 0, 21]; g.dir = [-0.8, -0.5, 0.34]; g.twist = -0.5; } else if (f === 1) { g.handR = [-8.4, -4, 22.6]; g.dir = [-0.5, -0.84, 0.2]; g.twist = -0.95; g.lean = -0.04; o.open = 0.4; } else if (f === 2) { g.handR = [-2, 11, 20]; g.dir = [0.1, 0.99, -0.08]; g.twist = 0.1; g.lean = 0.26; g.sway = 2.8; o.flare = 1.4; o.open = 0.6; o.pens = 0.8; } else { g.handR = [5.4, 8.6, 18.6]; g.dir = [0.9, 0.42, -0.1]; g.twist = 0.8; g.lean = 0.2; g.sway = 1.6; o.open = 0.5; }
      g.edge = [0, 0, 1]; g.handL = f === 0 || f === 3 ? [6.8, 7, 18] : add(g.handR, [g.dir[0] * -4.4, g.dir[1] * -4.4, g.dir[2] * -4.4]);
      break;
    case 'rise': // 外衣を開き、箱を頭の上へ
      g.handR = [-13.4, 3, 29]; g.dir = [-0.26, 0, 0.97]; g.handL = [9.4, 4, 40]; g.lean = -0.12; g.nod = -0.3; g.sway = f ? 2.4 : 1; o.open = 1; o.flare = f ? 2.6 : 1.4; o.tip = f ? 1 : 0; o.box = [9.4, 4, 42]; o.pens = 1; break;
    case 'spill': // 箱を傾けて、札をまく
      g.handL = [6.4, 11.4, f ? 21 : 24]; o.box = [6.4, 13, f ? 21 : 25]; o.tip = f ? 1 : 0.4; g.lean = f ? 0.22 : 0; o.open = 0.4; o.pens = f; break;
    case 'guard': g.handR = [-1.4, 9, 24]; g.dir = [0, 0.04, 1]; g.edge = [0.3, 1, 0]; g.handL = [1.4, 9.2, 19]; g.nod = 0.35; g.lean = 0.1; o.open = 0; break;
    case 'kneel': g.drop = 8; g.lean = 0.42; g.nod = 0.5; g.handR = [-5, 10.4, 15]; g.dir = [0.1, 0.24, 0.96]; g.handL = [-3.6, 11, 19]; o.flare = 3.4; o.open = 0.4; o.box = [8.4, 9.4, 2.4]; o.tip = 1; break;
    case 'stagger': g.lean = -0.26 - f * 0.1; g.drop = 1 + f; g.nod = -0.4; g.handR = [-13, 1, 22 - f * 2]; g.dir = [-0.62, -0.1, 0.78]; g.handL = [11.4, 3, 25]; g.sway = -1.6; o.open = 0.8; o.flare = 1.6; o.box = [7.4, 9, 13 - f * 2]; o.tip = 0.7; o.pens = 1; break;
    case 'down':
      if (f < 2) { g.drop = f ? 6.7 : 9; g.lean = f ? 0.12 : 0.31; g.nod = 0.24; }
      g.handR = [-10.4, 1, 14]; g.dir = [-0.1, 0, 1]; g.handL = [9.6, 2, 13]; o.open = 0.5; o.box = [8.6, 3.4, 6]; break;
    default: { const s = Math.sin((f / 4) * 6.2832), c = Math.cos((f / 4) * 6.2832); g.lean = 0.12 + s * 0.03; g.sway = 1.4 + s * 0.9; g.handR = [-9.6, 4 + s, 20 + c * 0.8]; o.pens = 0.2 + s * 0.2; o.flare = 0.4 + c * 0.5; g.drop = c * 0.7; }
  }
  return o;
}

export const BISHOP: BossArt = {
  r: 2, half: 31, height: 68, span: { sweep: 41, stagger: 32 }, mats, n: { walk: 4, attack: 4, slam: 4, sweep: 4, rise: 2, spill: 2, guard: 1, kneel: 1, stagger: 2, down: 3 }, laid: 26,
  make(m, p, f) {
    const o = pose(p, f), { g } = o, b = new Body(m, g, { hip: 17, waist: 19, sho: 28.6, head: 31.4, wide: 6.6 }), top = 17 - g.drop, lift = p === 'kneel' || p === 'down' ? 0 : 1.2, lagY = -g.sway * 1.5;
    /** 裾の襞。外衣の外の半径の倍率。 */
    const pleat = (x: number, y: number, q: number): number => { const a = Math.atan2(y, x); return 1 + (0.05 * Math.cos(a * 13) + 0.03 * Math.cos(a * 7 + 1)) * (0.3 + q); };
    const slit = (q: number): number => 1.5 + q * 2.4 + o.open * (2 + q * 5);
    // 裾：腰から床の上まで。前は割れて、煤けた白衣と札の列が見える。後ろは長く引く。
    m.fill(Part.Body, [-19, -25, 0], [19, 18, top + 0.6], (x, y, z) => {
      const q = Math.min(1, (top - z) / (top - 0.6)); if (q < -0.04 || z < lift + hsh(Math.atan2(y, x) * 5, 0, 1, 3) * 1.4) return 0;
      const k = Math.max(0, q), yy = y - lagY * k * k, back = yy < 0 ? 1 + Math.max(0, k - 0.45) * 0.9 : 1, rx = 6.8 + 5.4 * k ** 0.85 + o.flare * k * k * 1.4, ry = (5.6 + 4.6 * k ** 0.85 + o.flare * k * k) * back, d = Math.hypot(x / rx, yy / ry) / pleat(x, yy, k);
      if (d > 1) return 0;
      const w = slit(k), front = yy > 0 && Math.abs(x) < w;
      if (front) { if (d > 0.88) return 0; if (z < lift + 1.6 && hsh(x, 0, 2, 5) < 0.6) return 0; const c = Math.cos(x * 2.3 + k); return d < 0.62 ? LINE : k > 0.72 && hsh(x * 0.6, 1, z * 0.5, 7) < (k - 0.6) * 1.6 ? ALB2 : c < -0.72 ? ALB2 : ALB; }
      if (d < 0.8) return LINE;
      if (yy > 0 && Math.abs(x) < w + 1.7) return hsh(0, 0, z * 0.9, 2) < 0.14 ? COPE2 : BAND;
      if (z < lift + 3.2 && z > lift + 1.7) return hsh(x * 0.8, y * 0.8, 0, 6) < 0.2 ? COPE2 : BAND;
      if (yy < 0 && Math.abs(x) < 0.9 + k * 0.5) return hsh(0, 0, z * 0.8, 9) < 0.16 ? COPE2 : BAND; // 背を縦に走る金の帯
      // 織り柄：褪せた札の形が、列になって沈む
      const u = Math.atan2(yy, x) * 9, t = z * 0.42; return Math.abs(((u % 3) + 3) % 3 - 1.5) < 0.5 && Math.abs((t % 2) - 1) < 0.5 ? COPE2 : Math.cos(Math.atan2(yy, x) * 13) < -0.8 ? COPE2 : COPE;
    });
    // 胴：外衣が肩から張り出し、前で留め金に寄る。
    b.torso([-10.4, -8, 16.4], [10.4, 8, 31], (x, y, z) => {
      const k = (z - 17) / 13, rx = 6.8 + Math.sin(Math.min(1, k) * 2.7) * 2.2 - Math.max(0, k - 0.8) * 16, ry = 5.6 + Math.sin(Math.min(1, k) * 2.4) * 0.8 - Math.max(0, k - 0.8) * 9; if (rx < 1 || ry < 1) return 0; const d = Math.hypot(x / rx, y / ry) / pleat(x, y, 0.1); if (d > 1) return 0;
      const w = 1.5 + o.open * 2 * (1 - k); if (y > 0 && Math.abs(x) < w && k < 0.86) return d > 0.9 ? 0 : Math.abs(x) < 0.5 ? ALB2 : ALB; if (y > 0 && Math.abs(x) < w + 1.7) return BAND; if (y < 0 && Math.abs(x) < 0.9) return BAND; return Math.cos(Math.atan2(y, x) * 13) < -0.82 || (Math.abs((z % 4) - 2) < 0.5 && Math.abs((x % 4) - 2) < 0.8) ? COPE2 : COPE;
    });
    // 背に垂れる飾りの頭巾：閉じた門の刺繍。
    b.torso([-6, -8.6, 17.4], [6, -4, 28.4], (x, y, z) => { const k = (28 - z) / 10, w = 5.4 * Math.sqrt(Math.max(0, 1 - k ** 3)), at = -6.4 - Math.sin(k * 2.2) * 1 + (x / 6) ** 2 * 2.4; if (Math.abs(x) > w || Math.abs(y - at) > 0.9) return 0; if (Math.abs(x) > w - 0.9 || z < 18.9) return BAND; return Math.abs(x) < 3 && z > 19.8 && z < 25.6 ? (Math.abs(x) < 0.35 || Math.abs(z - 22.6) < 0.45 ? BAND : LINE) : COPE2; }, Part.Extra);
    b.torso([-2.4, 4.6, 25.6], [2.4, 8.4, 28.6], (x, y, z) => (Math.hypot(x / 2.2, (z - 27.1) / 1.5) < 1 && y < 7.6 ? (Math.hypot(x, z - 27.1) < 0.7 ? S.BLOOD : BAND) : 0), Part.Extra);
    // 肩に掛けた帯の両端に、くじの札が連なる。
    const tags = (x0: number, y0: number, z0: number, n: number, sw: number): void => { for (let i = 0; i < n; i++) { const z = z0 - i * 2.9, y = y0 + (z < top ? (top - z) * 0.2 + lagY * 0.2 : 0), x = x0 + Math.sin(i * 2.1 + sw) * 0.4; if (z < 2.4) return; m.box(Part.Extra, x - 1, y - 0.6, z - 2.2, x + 1, y + 0.6, z, (X, _Y, Z) => (Math.abs(X - x) < 0.35 && Z < z - 0.5 && Z > z - 1.8 ? INK : TAG)); m.cap(Part.Extra, [x, y, z], [x, y, z + 0.8], 0.35, S.CORD, true); } };
    { const l = b.T([-2.9, 7.2, 25]), r = b.T([2.9, 7.2, 25]); tags(l[0], l[1], l[2], 7, 0); tags(r[0], r[1], r[2], 6, 1); }
    // 書記の腕：外衣の脇の裂け目から、痩せた腕が四本。羽根ペンと帳面を離さない。
    const scribe = (from: V3, el: V3, h: V3): void => { const a = b.T(from); m.ell(Part.ArmL, a, 1.7, 1.7, 1.9, LINE); m.cap(Part.ArmL, a, el, 1.05, INK); m.cap(Part.ArmL, el, h, 0.8, SKIN); m.ell(Part.ArmL, h, 1.1, 1.1, 1, SKIN2); }, u = o.pens;
    { const h: V3 = [-14.6, 1 + u * 2, 17 + u * 6], t: V3 = add(h, [-3.6, 1.4, 6.6]); scribe([-7.4, -1, 22], [-12.6, -2, 17.4], h); m.cap(Part.Extra, add(h, [1.4, 0.8, -3]), t, 0.45, INK, true); m.fill(Part.Extra, add(h, [-7, -2, 0]), add(h, [3, 5, 10]), (x, y, z) => { const k = (z - h[2]) / 6.6, cx = h[0] - 3.6 * k, cy = h[1] + 1.4 * k; return k > 0.15 && k < 1.16 && Math.abs(y - cy) < 0.6 && Math.abs(x - cx) < Math.sin(Math.min(1, k) * 2.7) * 1.7 - (x < cx && Math.abs((k * 5) % 1.7 - 0.5) < 0.22 ? 0.9 : 0) ? (Math.abs(x - cx) < 0.45 ? INK : S.CLOTH) : 0; }, true); }
    { const h: V3 = [-13.4, -5.4 + u, 24 + u * 5]; scribe([-6.8, -3, 25], [-12, -6, 21.4], h); m.cap(Part.Extra, h, add(h, [-0.4, 0.6, 5.6]), 0.75, S.FEATHER, true); m.cap(Part.Extra, add(h, [-0.2, 0.3, 2]), add(h, [-1.8, 0.8, 7]), 0.6, S.FEATHER, true); }
    { const h: V3 = [14.4, 4.6, 14.4 + u * 3], q: V3 = [14, 0.4, 16.4 + u * 3]; scribe([7.4, 0, 21], [12.6, -1.6, 15.6], h); scribe([6.8, -3, 24.6], [13, -5, 20], q); m.fill(Part.Extra, [9, 0, 12 + u * 3], [21, 9, 22 + u * 3], (x, y, z) => { const dx = x - 15, dy = y - 4.4, dz = z - (16.4 + u * 3) - Math.abs(dx) * 0.3 + dy * 0.5; if (Math.abs(dx) > 4.6 || Math.abs(dy) > 3.2 || Math.abs(dz) > 0.75) return 0; return dz < -0.2 ? BOX : Math.abs(dx) < 0.4 ? INK : Math.abs((dy * 1.6) % 2) < 0.7 && Math.abs(dx) > 0.9 && Math.abs(dx) < 3.9 ? INK : PAGE; }, true); }
    // 頭の後ろの鉄の輪。十二の枝に、火の消えた蝋燭が立ち、札が下がる。
    { const c = b.H([0, -3.4, 39]), up = b.H([0, -3.4, 48]), ux: V3 = [0, (up[1] - c[1]) / 9, (up[2] - c[2]) / 9];
      const at = (a: number, r: number): V3 => [c[0] + Math.sin(a) * r, c[1] + ux[1] * Math.cos(a) * r, c[2] + ux[2] * Math.cos(a) * r];
      for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; m.cap(Part.ItemL, at(a, 9.4), at(a + 0.16, 9.4), 0.85, i % 7 === 3 ? S.RUST : IRON, true); if (i % 2 === 0) m.cap(Part.ItemL, at(a, 6.9), at(a + 0.32, 6.9), 0.5, IRON, true); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.26, q = at(a, 9.8), low = Math.cos(a) < -0.35; m.cap(Part.ItemL, at(a, 6.9), at(a, 11), 0.5, IRON, true); if (low) { const z = q[2] - 1.2; m.cap(Part.Extra, q, [q[0], q[1] - g.sway * 0.3, z - 0.6], 0.35, S.CORD, true); m.box(Part.Extra, q[0] - 1, q[1] - g.sway * 0.4 - 0.5, z - 3.4, q[0] + 1, q[1] - g.sway * 0.4 + 0.5, z - 0.8, (x, _y, Z) => (Math.abs(x - q[0]) < 0.35 && Z < z - 1.3 && Z > z - 3 ? INK : TAG)); } else { const h = 2.4 + hsh(i, 0, 0, 5) * 2.4; m.cap(Part.ItemL, at(a, 10.8), add(at(a, 10.8), [0, 0, h]), 0.95, WAX); m.cap(Part.ItemL, add(at(a, 10.8), [0, 0, h]), add(at(a, 10.8), [0, 0, h + 1]), 0.4, INK, true); m.cap(Part.ItemL, add(at(a, 10.8), [0.7, 0.4, 0.4]), add(at(a, 10.8), [0.8, 0.5, -1.6]), 0.5, WAX, true); } } }
    // 頭：干からびた長い顔。口を布告の紙で封じ、後ろで結ぶ。
    b.hball([0, 0.2, 33], 3.1, 3.4, 3.9, (x, y, z) => (y > 1.6 && Math.abs(Math.abs(x) - 1.3) < 0.8 && Math.abs(z - 33.4) < 0.9 ? VOID : y > 2 && Math.abs(x) < 0.5 && z < 33 && z > 31.6 ? SKIN2 : Math.abs(x) > 2 && z < 32.6 ? SKIN2 : SKIN));
    b.hcap([0, 1.6, 30.2], [0, 1.4, 28.8], 1.9, SKIN2); b.head([-3.4, -3.4, 29.6], [3.4, 5.4, 31.6], (x, y, z) => { const d = Math.hypot(x / 3.3, (y - 0.4) / 3.7); return d > 1 || d < 0.76 ? 0 : y > 1.4 && Math.abs((z * 1.7) % 1.4) < 0.45 && Math.abs(x) < 2.4 ? INK : PAGE; }, Part.Extra);
    for (const s of [-1, 1]) m.ell(Part.Head, b.H([s * 1.4, 4, 33.1]), 0.95, 0.7, 0.7, EYE);
    // 司教冠：前後に割れた高い二枚。金の帯と、縦の帯。
    b.head([-5.4, -5, 35], [5.4, 5, 48.4], (x, y, z) => {
      const k = (z - 35.4) / 12.8; if (k < 0) return Math.hypot(x / 3.5, y / 3.5) < 1 ? BAND : 0;
      const w = k < 0.4 ? 3.5 + k * 3.4 : 4.86 * (1 - (k - 0.4) / 0.62) ** 0.85, cy = 2.2 + k * 1.9, ax = Math.abs(x); if (!(ax < w)) return 0;
      if (k < 0.26 ? Math.hypot(x / w, y / (3.4 + k)) > 1 : Math.abs(Math.abs(y) - cy + x * x * 0.05) > 0.8) return 0;
      if (Math.abs(y) < cy - x * x * 0.05 - 0.2 && k > 0.2) return LINE; if (k < 0.1 || ax > w - 0.62) return BAND; if (ax < 0.55 || (Math.abs(k - 0.36) < 0.035 && ax < 2.4)) return S.BLOOD;
      return hsh(x * 0.5, y, z * 0.35, 8) < 0.2 ? ALB2 : MITRE;
    });
    for (const s of [-1, 1]) { const q = b.H([s * 1.9, -3.8, 35]); b.line([q, add(q, [s * 0.5, -1.6 - g.sway * 0.5, -6]), add(q, [s * 0.8, -2.6 - g.sway, -11])], 0.85, (i) => (i % 5 === 4 ? BAND : MITRE), Part.Extra); }
    // 袖：手首で広く開く。右は司教杖、左はくじの箱か、引いた札。
    for (const s of [-1, 1] as const) { const h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 2.7, fore: 1.3, mat: COPE, low: SKIN2, hand: SKIN, fist: 1.5, out: 2.4 }), part = s < 0 ? Part.ArmR : Part.ArmL, w = lerp3(el, h, 0.72); m.cap(part, el, w, 2.3, (x, y, z, t) => (t > 0.84 ? BAND : hsh(x, y, z, 4) < 0.2 ? COPE2 : COPE)); m.cap(part, lerp3(el, h, 0.4), add(lerp3(el, h, 0.5), [0, -g.sway * 0.3, -4.6]), 1.7, COPE2); }
    if (o.lot) { const h = g.handL; m.box(Part.Extra, h[0] - 1.6, h[1] - 0.7, h[2] + 0.8, h[0] + 1.6, h[1] + 0.7, h[2] + 5.4, (x, _y, z) => (Math.abs(x - h[0]) < 0.4 && z > h[2] + 1.6 && z < h[2] + 4.6 ? INK : TAG)); }
    // くじの箱：鉄の帯の木箱。上の穴から札がはみ出す。
    { const [bx, by, bz] = o.box, t = o.tip * 0.9, c = Math.cos(t), s = Math.sin(t); m.fill(Part.ItemL, [bx - 6, by - 6, bz - 6], [bx + 6, by + 7, bz + 7], (x, y, z) => { const v = (y - by) * c - (z - bz) * s, w = (y - by) * s + (z - bz) * c, u2 = x - bx; if (Math.abs(u2) < 3.4 && Math.abs(v) < 2.7 && Math.abs(w) < 2.6) return Math.abs(u2) > 2.7 || Math.abs(w) > 1.95 ? IRON : w > 1.4 && Math.abs(u2) < 1.4 && Math.abs(v) < 0.9 ? VOID : BOX; if (w >= 2.6 && w < 4.6 + hsh(u2, 0, 0, 2) * 1.4 && Math.abs(u2) < 2.6 && Math.abs(v) < 1.6 && Math.abs((((u2 + 8) * 1.1 + v) % 1.6) - 0.8) < 0.5) return TAG; return 0; }, true);
      if (!o.tip) for (const s2 of [-1, 1]) b.line([b.T([s2 * 2.4, 6.8, 26]), [bx + s2 * 3, by - 0.6, bz + 2]], 0.45, (i) => (i % 2 ? IRON : S.RUST), Part.Extra); else for (let i = 0; i < 7; i++) { const q: V3 = [bx + (hsh(i, 1, 0) - 0.5) * 7, by + 3.4 + hsh(i, 2, 0) * 4, Math.max(1, bz - 1 - i * 2.6)]; m.box(Part.Extra, q[0] - 0.8, q[1] - 0.5, q[2] - 1.1, q[0] + 0.8, q[1] + 0.5, q[2] + 1.1, TAG); } }
    // 司教杖：黒い柄、継ぎ目の金の節、渦の先に札の束。
    const a = b.hold(g.handR, g.dir, g.edge); a.rod(-17, 20, 0.8, INK); a.rod(-17, -18.6, 1, IRON); for (const t of [-8, 6, 13, 19.4]) a.ball(t, 0, 1.35, BAND);
    { let q: [number, number] = [20, 0]; for (let i = 1; i <= 16; i++) { const k = i / 16, an = -1.57 + k * 8.4, r = 5.4 * (1 - k * 0.7), n: [number, number] = [25.4 + Math.sin(an) * r, 0.6 - Math.cos(an) * r * -1]; a.rod(q[0], n[0], 1.05 - k * 0.3, i % 4 === 0 ? BAND : S.BONE, q[1], n[1]); q = n; } a.ball(25.6, 0.8, 1.3, S.BLOOD); }
    for (let i = 0; i < 3; i++) { const q = a.at(21.4 - i * 0.7, 1 + i * 1.7), z = q[2] - 1.6 - i; m.cap(Part.Extra, q, [q[0], q[1], z], 0.35, S.CORD, true); m.box(Part.Extra, q[0] - 0.9, q[1] - 0.55, z - 2.8, q[0] + 0.9, q[1] + 0.55, z, TAG); }
  },
};
