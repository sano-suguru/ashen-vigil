import { Part, type V3 } from '../kit';
import { BANDAGE, BELT, BRONZE, CLOTH_D, GOLD, HERB_L, IRON, IRON_D, LEATHER_D, LINEN, LINEN_D, ROPE_D, STEEL, WOOD } from '../resmats';
import { band, body, cord, dye, hand, neck, pose, shift, type Person } from './person';

const digger = body('carpenter', 'f', 0, 1, 3);

/** 峠では角灯を崖に向け、聖堂では床の下に何があるか柄の端で叩いて聞く。 */
export function vera(home: boolean): Person {
  return {
    look: digger, offset: home ? 3.06 : 0.21,
    beats: home ? [2.32, 0.39, 0.21, 0.11, 0.29, 0.12, 1.15, 0.28, 0.4] : [2.55, 0.37, 0.21, 0.47, 0.78, 0.32, 0.24, 0.31, 0.45],
    draw(f, bob) {
      const h = [0, 0.33, 0.55, 0.92, 1, 0.79, 0.72, 0.41, 0.13][f];
      const tap = home ? [0, 1, 3, 0, 2.5, 0, 0, 1.2, 0.3][f] : 0;
      const c = pose(digger, bob, [-5.1 + h, 3.36, 13.26 + tap - 0.54 * h],
        home ? hand(h, [4.4, 0.11, 13.3], [5.2, -0.75, 12.7]) : hand(h, [5.11, 0.67, 13.4], [6.1, 4.3, 19.8]),
        { stride: [1.73, -1.19], twist: home ? -0.19 * h : 0.33 * h, lean: 0.16 + (home ? 0.31 : 0.07) * h,
          crouch: home ? 1.45 * h : 0.56, headDx: home ? -0.64 * h : 0.81 * h });
      const { m, g, hc } = c;
      const soot = dye(m, 0x3b3939);
      neck(c, soot, BANDAGE, 2.19);
      m.disk(Part.Head, shift(hc, 0, 0.16, 1.29), [0, 0.18, 1], 3.93, 1.18, (_x, _y, _z, r) => r > 0.84 ? LEATHER_D : BELT);
      m.cap(Part.Head, shift(hc, -2.2, 0, 2.46), shift(hc, 1.79, 0, 2.16), 1.18, soot);
      const p: V3 = [-5.1, 4.41, 0.72 + tap], q = hand(1.54, p, g.handR);
      m.cap(Part.ItemR, p, q, 0.88, WOOD);
      cord(m, IRON, 0.84, shift(q, -5.33, -0.17, -1.7), shift(q, -2.61, 0, -0.08), q, shift(q, 2.49, 0, -0.48));
      m.ell(Part.ItemR, q, 1.43, 1.41, 1.31, IRON_D);
      m.cap(Part.ItemR, shift(q, 2.05, -1.34, -0.39), shift(q, 2.76, 1.18, -0.71), 0.89, STEEL);
      const lamp = shift(g.handL, home ? 0 : 0.76 - h, 0.51, -5.21);
      cord(m, IRON, 0.61, shift(lamp, -1.3, 0, 1.61), g.handL, shift(lamp, 1.3, 0, 1.61));
      const wick = dye(m, 0xf7c777), glass = dye(m, 0x7a5d39);
      m.ell(Part.ItemL, lamp, 1.61, 1.62, 2.38, (x, _y, z) => Math.abs(x - lamp[0]) < 1 && z < lamp[2] + 0.86 ? wick : glass);
      for (const dir of [-1, 1]) {
        band(m, shift(lamp, 0, 0, 2.07 * dir), 1.9, 1.11, IRON_D);
        m.cap(Part.ItemL, shift(lamp, 1.64 * dir, 0, -1.9), shift(lamp, 1.64 * dir, 0, 2.1), 0.51, BRONZE, true);
      }
      return m;
    },
  };
}

const boss = body('blacksmith', 'm', 5, 0, 1);
export const foreman: Person = {
  look: boss, offset: 0.13, beats: [3.3, 0.24, 0.47, 0.22, 0.17, 0.36, 0.16, 0.62, 0.43],
  draw(f, bob) {
    // 喉元の笛へ手をやってから、黒板の列をなぞる。
    const up = [0, 0.42, 1, 1, 1, 1, 1, 0.75, 0.34][f], row = [0, 0, 0, 0.21, 0.47, 0.63, 1, 0.91, 0.47][f];
    const c = pose(boss, bob, hand(up, [-4.78, 2.15, 12], [-1.1 + row * 3.9, 2.9 + row * 2.37, 19 - row * 3.86]),
      hand(up, [5.7, 2.15, 13.41], [4.74, 4.28, 15.1]),
      { stride: [1.51, -0.7], twist: -0.16 + 0.34 * row, stoop: 0.6 + 0.31 * up, lean: row * 0.22 });
    const { m, T, sho, g } = c;
    const fur = dye(m, 0x6c5c4d), slate = dye(m, 0x343538);
    for (const s of [-1, 1]) {
      m.cap(Part.Body, T([s * 1.68, -0.25, sho + 0.4]), T([s * 4.81, 0.32, sho - 1.74]), 2.17, fur);
      m.cap(Part.Body, T([s * 1.47, 1.69, sho]), T([s * 3.91, 1.4, sho - 2.87]), 1.09, LINEN_D);
    }
    const throat = T([0, 2.93, sho - 1.66]);
    cord(m, ROPE_D, 0.59, T([-2.6, 1.7, sho]), throat, T([2.6, 1.7, sho]));
    m.cap(Part.Body, throat, shift(throat, 0.25, 0.75, -2.87), 0.84, GOLD);
    const [x, y, z] = g.handL;
    m.box(Part.ItemL, x - 5.1, y - 0.5, z - 3.43, x + 1, y + 1.2, z + 3.6,
      (a, _b, h) => a < x - 4.22 || a > x || Math.abs(h - z) > 2.55 ? LEATHER_D : slate);
    for (let i = 0; i < 3; i++) {
      m.cap(Part.ItemL, [x - 3.9, y + 1.22, z + 2 - 2 * i], [x - 0.7 - Number(i === 2), y + 1.25, z + 2 - 2 * i], 0.45, BANDAGE, true);
    }
    m.cap(Part.ItemR, g.handR, shift(g.handR, 1.3, 0.73, -0.68), 0.71, LINEN);
    return m;
  },
};

const kitchen = body('none', 'f', 1, 4, 2);
export const cook: Person = {
  look: kitchen, beats: [2.07, 0.29, 0.38, 0.31, 0.42, 0.3, 0.48, 0.82, 0.29, 0.34], offset: 0.88,
  draw(f, bob) {
    const angle = [0, 0.89, 1.91, 3.23, 4.4, 5.8, 6.3, 6.62, 6.58, 6.34][f];
    const lift = [0, 0, 0, 0, 0, 0, 0.51, 1, 0.73, 0.31][f], dx = 1.64 * Math.cos(angle), dy = 1.27 * Math.sin(angle);
    const c = pose(kitchen, bob, [-4.5 + dx * 0.91 - lift, 4.37 + dy, 16.34 + lift * 3.64],
      [2.94, 4.71, 13.1], { lean: 0.14, twist: 0.1 * dx + 0.04, stride: [-1.37, 0.72] });
    const { m, T, hc, sho, belt, g } = c;
    const cap = dye(m, 0x8b5c46), broth = dye(m, 0x616447);
    m.ell(Part.Head, shift(hc, 0, -1.1, 1.87), 3.15, 3.83, 2.01, cap);
    m.cap(Part.Head, shift(hc, 0, -2, 2.5), shift(hc, -1.41, -4.09, 0), 1.67, cap);
    neck(c, LINEN_D, CLOTH_D, 1.24);
    for (const s of [-1, 1]) {
      m.cap(Part.Body, T([1.66 * s, 1.46, sho - 2.53]), T([1.63 * s, 1.82, belt - 4.53]), 1.41, LINEN_D);
    }
    // 鍋の取っ手は布越しに片手で抱え、柄杓を底に沿わせる。苔が残るとすくって見ている。
    const p = shift(g.handL, -3.14, 0.21, -0.65);
    m.ell(Part.ItemL, p, 3.51, 3.07, 3.19, (_x, _y, z) => z > p[2] ? IRON : IRON_D);
    band(m, shift(p, 0, 0, 1.65), 3.57, 1.5, IRON_D);
    band(m, shift(p, 0, 0, 2.21), 2.81, 1.18, broth);
    m.ell(Part.ItemL, g.handL, 1.12, 1.61, 1.25, BANDAGE);
    const tip = shift(p, dx - 1.6 * lift, dy, 2.11 + lift * 3.97);
    m.cap(Part.ItemR, shift(g.handR, -1.27, 0, 1.3), tip, 0.76, WOOD);
    m.ell(Part.ItemR, tip, 1.39, 1.25, 0.96, (x, _y, z) => x < tip[0] && z > tip[2] ? HERB_L : BRONZE);
    return m;
  },
};
