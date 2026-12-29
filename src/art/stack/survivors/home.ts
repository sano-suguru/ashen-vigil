import { Part, type V3 } from '../kit';
import { BRONZE, CLOTH_D, GOLD, HAIR_D, HERB, HERB_L, IRON, IRON_D, LEATHER_D, LINEN, LINEN_D, ROPE, ROPE_D, STEEL, STRING, WOOD } from '../resmats';
import { band, body, cord, dye, hand, neck, pose, shift, type Person } from './person';

const old = body('blacksmith', 'm', 0, 4, 2, 'elder');

export const smith: Person = {
  look: old, beats: [2.37, 0.31, 0.39, 0.63, 0.19, 0.25, 0.17, 0.44, 0.39], offset: 2.47,
  draw(f, bob) {
    // 炉を建てる前から手元にある槌。鉄の頭に新しい楔をあて、緩みを確かめる。
    const h = [0, 0.32, 0.81, 1, 1, 1, 0.96, 0.62, 0.24][f];
    const push = [0, 0, 0.41, 0.78, 1, 0.82, 1, 0.6, 0.19][f];
    const c = pose(old, bob, hand(h, [-5.1, 1.3, 11.7], [-3.9, 5, 14.2]),
      hand(push, [4.2, 2.5, 12.8], [0.23, 5.46, 18]), { stoop: 1, lean: 0.08 + 0.16 * h, twist: 0.14 * push, stride: [0.9, -1.2] });
    const { m, g, T, belt, sho } = c;
    const soot = dye(m, 0x332b24);
    const grip = g.handR, top = shift(grip, 1.27 + h * 1.2, 0.47, 4.11 - 0.37 * h);
    m.cap(Part.ItemR, shift(grip, -0.91, 0, -3.47), top, 0.89, WOOD);
    m.cap(Part.ItemR, shift(top, -2.78, 0, 1), shift(top, 1.83, 0, -0.64), 1.64,
      (_x, _y, _z, t) => t < 0.12 ? STEEL : t > 0.75 ? IRON : IRON_D);
    m.cap(Part.ItemL, g.handL, shift(g.handL, -1.49, 0, 1.32), 0.68, BRONZE, true);
    m.cap(Part.Body, T([-3.8, -1, sho + 0.14]), T([-2, 2.14, sho - 1.6]), 0.91, soot);
    for (const s of [-1, 1]) {
      m.cap(Part.Extra, T([3.34, -1.2 + s, belt + 2]), T([3.78, -1.2 - s, belt - 5]), 0.57, IRON_D, true);
    }
    m.ell(Part.Body, T([3.77, -1.41, belt - 1.4]), 0.93, 1.33, 0.92, GOLD);
    return m;
  },
};

const medic = body('herbalist', 'f', 4, 2, 1);
export const herbalist: Person = {
  look: medic, beats: [1.83, 0.28, 0.19, 0.24, 0.14, 0.23, 0.12, 0.29, 0.19, 0.32], offset: 0.33,
  draw(f, bob) {
    const up = [0, 0.7, 1, 0.24, 0.1, 0.83, 1, 0.15, 0.07, 0][f];
    const turn = [0, 0, 0.52, 1, 0.71, 0.32, 0.92, 0.4, -0.21, -0.56][f];
    const c = pose(medic, bob, [-2.4 + turn, 4 + 0.94 * turn, 16.62 + 2.68 * up],
      [2.5, 4, 13.6 + 0.45 * up], { lean: 0.24 - up * 0.15, twist: 0.1 * turn, stride: [-0.86, 1.45] });
    const { m, g, T, belt } = c;
    const clay = dye(m, 0x916754), glaze = dye(m, 0xbbad8c);
    const p = shift(g.handL, -2.17, 0.29, 0.25);
    m.ell(Part.ItemL, p, 2.47, 2.36, 1.85, clay);
    band(m, shift(p, 0, 0, 0.87), 2.58, 1.2, glaze);
    band(m, shift(p, 0, 0, 1.47), 1.6, 1, HERB);
    const tip = shift(p, 0.87 * turn, 0.33, 1.37 + 2 * up);
    m.cap(Part.ItemR, tip, g.handR, 0.93, WOOD);
    m.ell(Part.ItemR, tip, 1, 1, 1, up > 0.5 ? HERB_L : LEATHER_D);
    // 洗って返された小瓶を結わえてある。
    const glass = dye(m, 0x729690);
    cord(m, ROPE, 0.63, T([-2.1, 0, belt]), T([-3.1, 0.4, belt - 2.09]), T([-3.1, -1.5, belt - 3.02]));
    for (let i = 0; i < 2; i++) m.ell(Part.Body, T([-3.1, 0.4 - 2 * i, belt - 3 - i]), 1.1, 0.9, 1.4, i ? glass : HERB);
    return m;
  },
};

const scout = body('hunter', 'f', 4, 1, 0);

export const lookout: Person = {
  look: scout, beats: [1.93, 0.22, 0.3, 0.88, 0.28, 0.67, 0.25, 0.91, 0.25, 0.2], offset: 1.32,
  draw(f, bob) {
    const turn = [0, -0.28, -0.72, -1, -0.52, 0, 0.54, 1, 0.79, 0.36][f];
    const h = [0, 0.41, 0.8, 1, 1, 1, 1, 1, 0.64, 0.28][f];
    const c = pose(scout, bob, hand(h, [-4, 1.8, 12.84], [-1.3 + 2.25 * turn, 3.84, 22.21]),
      [5 + turn * 0.49, 1.89 - 0.85 * turn, 13.4], { twist: -0.39 * turn, lean: 0.05 + h * 0.08, headDx: turn * 0.71, stride: [1.76, -1.48] });
    const { m, T, sho, g } = c;
    const blue = dye(m, 0x405b75);
    neck(c, blue, CLOTH_D, 2.89);
    // 目を覆ったまま三つの道へ顔を向ける。弓は片手に下げたまま、地面に下端をついている。
    const a: V3 = [4, 0.8, 1], b: V3 = [6.1 + turn, 0.13 - turn, 24.1];
    cord(m, WOOD, 0.79, a, [4.7, 2.53, 7.42], g.handL, shift(g.handL, 0.91, 0.23, 5.9), b);
    cord(m, STRING, 0.45, a, b);
    const horn = T([-3.8, -1.7, sho - 7.44]);
    cord(m, ROPE_D, 0.62, T([2.32, 1.24, sho]), T([0.1, 2.29, sho - 3.52]), horn);
    m.cap(Part.Extra, horn, shift(horn, 0.89, -1.19, 3.64), 1.36, LINEN_D);
    m.cap(Part.Extra, shift(horn, 0.89, -1.19, 3.64), shift(horn, 3.3, -2.27, 5.23), 0.82, GOLD);
    band(m, horn, 1.79, 1.35, BRONZE);
    return m;
  },
};

const acolyte = body('priest', 'm', 2, 0, 0);

export const priest: Person = {
  look: acolyte, beats: [4.13, 0.46, 0.32, 0.46, 1.1, 0.38, 0.29, 0.56], offset: 3.9,
  draw(f, bob) {
    const take = [0, 0.34, 1, 1, 1, 1, 1, 0.46][f];
    const up = [0, 0, 0, 0.47, 1, 0.57, 0, 0][f];
    const c = pose(acolyte, bob, [-3.54 + take * 2.3 - up * 2.1, 4.42 + take * 0.86, 15.4 + take * 2.27 + up * 4.76],
      [3.34, 4.43, 14.9], { lean: 0.18 * take, twist: 0.11 * up, stoop: 0.63 * up });
    const { m, g, T, belt } = c;
    const [x, y, z] = g.handL;
    const box = dye(m, 0x68472f);
    // 箱の口は開けたまま。手に取る札も、隣の札も、同じ墨の筋。
    m.box(Part.ItemL, x - 6.63, y - 1.7, z - 1.2, x + 0.1, y + 2.38, z + 2.04,
      (a, _b, h) => a < x - 5.77 || a > x - 0.76 || h < z ? LEATHER_D : box);
    m.ell(Part.ItemL, [x - 3.41, y + 2.4, z + 1.12], 1, 0.75, 0.75, BRONZE);
    for (let i = 0; i < 5; i++) {
      const tip: V3 = i === 1 && up > 0 ? shift(g.handR, 0, 0.45, -0.16)
        : [x - 5.48 + i * 1.1, y + (i % 2 ? 0.69 : -0.49), z + 2.63];
      m.cap(Part.ItemR, shift(tip, 0, 0.05, -1.4), shift(tip, i % 2 ? -0.28 : 0.38, 0, 1.66), 0.74,
        (_a, _b, _h, k) => k > 0.65 && k < 0.86 ? HAIR_D : LINEN);
    }
    for (const s of [-1, 1]) {
      cord(m, LINEN_D, 0.76, T([2.74 * s, 1.2, belt + 3.2]), T([2 * s, 1.5, belt - 4]), T([2.32 * s, 1.79, 1.6]));
    }
    return m;
  },
};
