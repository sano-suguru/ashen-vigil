import { Part } from '../kit';
import { BANDAGE, BELT, CLOTH_D, GOLD, IRON, IRON_D, LEATHER_D, LINEN, ROPE_D, STEEL, WOOD } from '../resmats';
import { band, body, cord, dye, hand, neck, pose, shift, type Person } from './person';

const boy = body('none', 'm', 5, 1, 1, 'child');

/** 順番を忘れないように、四つの木片を通した紐を持っている。門の外では数え、聖堂では足元に垂らして遊ぶ。 */
export function waiting(home: boolean): Person {
  return {
    look: boy, beats: home ? [2.9, 0.28, 0.23, 0.2, 0.17, 0.21, 0.24, 0.37] : [4.5, 0.28, 0.46, 0.35, 0.51, 0.42, 0.27, 0.32],
    offset: home ? 2.15 : 0.17,
    draw(f, breath) {
      const k = [0, 0.25, 0.7, 1, 1, 0.8, 0.48, 0.17][f], sway = [0, 1, 1.6, 0.3, -1.8, -2.4, -0.9, 0.7][f];
      const c = pose(boy, breath,
        home ? [-2.9 + sway * 0.38, 1.5, 8.1 + k] : hand(k, [-2.4, 2.3, 8.4], [-2.7, 3.3, 11]),
        home ? [2.7, 0.7 + k, 8.1] : hand(k, [2.6, 2.6, 9.4], [2.1, 3.2, 12.1]),
        { crouch: home ? 0.21 + 0.49 * k : 0.2, stride: [0.66, -0.8], lean: home ? 0.14 * k : -0.13 + 0.24 * k });
      const { m, g, hc, T, sho } = c;
      const blue = dye(m, 0x486c7c);
      m.ell(Part.Body, T([0, 0, sho]), 2.33, 1.86, 0.94, blue);
      m.cap(Part.Extra, T([-1.7, 0, sho]), T([-1.9, -1.5 - 0.19 * k, sho - 4]), 0.87, blue);
      band(m, shift(hc, 0, 0, 1.45), 2.85, 1.3, LEATHER_D);
      m.ell(Part.Head, shift(hc, -0.65, -0.2, 2.3), 2.91, 2.52, 1.55, dye(m, 0x9c5135));
      const a = g.handR, b = home ? shift(a, sway, 0.7 + k * 1.25, -5.5) : g.handL;
      const mid = shift(hand(0.5, a, b), home ? sway * 0.3 : 0, home ? 0.5 : 1.2, home ? 0 : -1.4);
      cord(m, ROPE_D, 0.53, a, mid, b);
      for (const i of [0, 1, 2, 3]) {
        const pt = i < 2 ? hand(0.3 + i * 0.5, a, mid) : hand(0.2 + (i - 2) * 0.5, mid, b);
        m.ell(Part.ItemR, pt, 0.71, 0.79, 0.74, i % 2 ? BANDAGE : WOOD);
      }
      return m;
    },
  };
}

const clerk = body('none', 'm', 2, 0, 2, 'elder');

/** 声の主は窓を出ない。両開きの戸板を押し出し、指の届く所だけを開け、閂をかけ直す。 */
export const warder: Person = {
  look: clerk, facing: Math.PI / 2, beats: [2.8, 0.29, 0.26, 0.24, 1.68, 0.36, 0.25, 0.33], offset: 3.31,
  draw(f, bob) {
    const open = [0, 0.17, 0.49, 0.78, 1, 0.66, 0.31, 0.07][f];
    const c = pose(clerk, bob, [-3.1, 4 + 3.52 * open, 17], [2.13, 4 + 4.65 * open, 17.5], { stoop: 0.7, lean: 0.08 + open * 0.32 });
    const { m } = c;
    const timber = dye(m, 0x503930), beam = dye(m, 0x342620), grey = dye(m, 0x696360);
    // 小屋全体は道路に張り出さない。背面も中の腰や足を見せない。
    for (const s of [-1, 1]) {
      m.box(Part.Body, 7 * s - 1.3, -4.8, 0, 7 * s + 1.3, 6, 24.9, grey);
      m.box(Part.Extra, 7 * s - 1.5, 5, 0, 7 * s + 1.5, 6.8, 25.5, (x, _y, z) => z % 6 < 1 ? IRON_D : x * s < 7 ? timber : beam);
    }
    m.box(Part.Body, -7, -5.5, 0, 7, -3.3, 24.3, (x, _y, z) => z % 8 < 1 ? beam : Math.floor(x / 3) % 2 ? timber : LEATHER_D);
    m.box(Part.Extra, -7, 4, 0, 7, 5.8, 16, x => Math.floor(x / 3) % 2 ? timber : LEATHER_D);
    for (const z of [3, 11, 23]) m.box(Part.Extra, -8, 5.7, z, 8, 6.9, z + 1.4, IRON_D);
    m.box(Part.Extra, -7.1, 3.8, 15, 7.1, 9.3, 16.5, WOOD);
    for (const x of [-5, 0, 5]) m.box(Part.Extra, x - 0.55, 5, 16, x + 0.55, 6.3, 24, IRON);
    // 蝶番は動かさず、見返しの鋲まで戸板と一緒に押し出す。
    for (const s of [-1, 1]) {
      const a = open * 1.86;
      const x = s * (5.62 - 5 * Math.cos(a)), y = 7.1 + 5 * Math.sin(a);
      for (let z = 17.42; z < 23; z++) {
        m.cap(Part.Extra, [s * 5.62, 7.1, z], [x, y, z], 0.82, (_u, _v, _h, t) =>
          t < 0.15 || z < 18.5 || z > 21.5 ? timber : t > 0.79 ? LEATHER_D : WOOD);
      }
      m.ell(Part.Extra, [x, y + 0.63, 20], 1.06, 0.91, 0.96, GOLD);
      m.cap(Part.Extra, [s * 4.56, 6, 10], [s * 4.56, 8, 15.42], 0.98, IRON_D);
      m.cap(Part.Extra, [s * 8.45, 4, 20], [s * 9.55, 4, 25], 1, timber);
    }
    m.box(Part.Extra, -9, -5.28, 23.9, 9, 7.51, 25.5, beam);
    // 板葺きの差し掛け。雨を流す鼻先だけを鉄で巻く。
    for (let y = -6; y < 10; y++) {
      const z = 27.4 - y * 0.34;
      m.box(Part.Extra, -10.4, y, z - 1.3, 10.4, y + 1.12, z + 0.9,
        x => y === 9 ? IRON : y % 4 === 0 || (x + 13 + (y < 0 ? 2 : 0)) % 5 < 1 ? beam : y < 4 ? grey : timber);
    }
    return m;
  },
};

const copyist = body('priest', 'f', 0, 0, 0);
export const nun: Person = {
  look: copyist, beats: [1.6, 0.33, 0.14, 0.13, 0.16, 0.17, 0.14, 0.14, 0.18, 0.26], offset: 1.7,
  draw(f, bob) {
    const k = [0, 0.5, 1, 1, 1, 1, 1, 1, 0.7, 0.35][f];
    const tip = [-1, -1, -1, -0.1, 1, -1, -0.16, 1.3, 1, 0][f];
    const c = pose(copyist, bob, [-3.6 + k * (2.5 + tip), 4.75, 19 - k * 1.72],
      [2.9, 4.33, 15.2], { lean: 0.05 + 0.2 * k, twist: 0.08 * k });
    const { m, hc, T, sho, g } = c;
    const ink = dye(m, 0x272331);
    // 白い額布と、肩に垂れた写本師の黒いヴェール。
    m.cap(Part.Head, shift(hc, -1.95, 1.6, 0.8), shift(hc, 1.95, 1.6, 0.8), 0.87, BANDAGE);
    m.ell(Part.Head, shift(hc, 0, -0.3, 1.4), 3.48, 3.13, 1.93, ink);
    for (const side of [-1, 1]) m.cap(Part.Head, shift(hc, side * 2.1, -1, 1.6), T([side * 3, -1.4, sho - 5.3]), 1.27, ink);
    neck(c, LINEN, BANDAGE, 0);
    const [x, y, z] = g.handL;
    m.box(Part.ItemL, x - 5.6, y - 1.4, z - 0.2, x + 1, y + 2.4, z + 0.9, BELT);
    m.box(Part.ItemL, x - 5.3, y - 1.3, z + 0.8, x + 0.72, y + 2.2, z + 1.8, (a, b) => a < x - 4.8 || b < y || a > x - 1 ? BANDAGE : LINEN);
    const nib = [g.handR[0] + 0.5, 5.6, z + 1.7 + (1 - k) * 2] as const;
    const quill = shift(g.handR, -2.5, -0.3, 5);
    cord(m, CLOTH_D, 0.54, [...nib], g.handR, quill);
    m.cap(Part.ItemR, shift(g.handR, -1.6, 0, 2.5), quill, 0.9, STEEL);
    return m;
  },
};
