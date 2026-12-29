import { Part, type V3 } from '../kit';
import { BELT, BANDAGE, CLOTH_D, IRON, IRON_D, LEATHER, LINEN, ROPE, ROPE_D, STEEL, WET, WOOD } from '../resmats';
import { body, cord, dye, hand, neck, pose, shift, type Person } from './person';

const boatman = body('gatherer', 'm', 3, 2, 2);

/** 乾いた側で舟を待つ時は櫂を横へ、聖堂では柄に引っ掛かった濡れた紐をほどいている。 */
export function nils(home: boolean): Person {
  return {
    look: boatman, offset: home ? 1.81 : 0.47, beats: home ? [2.46, 0.39, 0.29, 0.51, 0.23, 0.14, 0.6, 0.4] : [3.63, 0.23, 0.32, 0.26, 0.78, 0.32, 0.26, 0.26],
    draw(f, bob) {
      const t = [0, 0.17, 0.52, 0.87, 1, 0.78, 0.36, 0.13][f];
      const thumb = [0, 0.22, 0.74, 0.86, 0.45, 0.75, 0.56, 0.2][f];
      const c = pose(boatman, bob, home ? hand(thumb, [-2.7, 4, 16.1], [2, 4.8, 16.6]) : hand(t, [-5, 1.8, 17], [-4.4, 3.9, 18.7]),
        home ? [5, 3.4, 13.6] : hand(t, [1.1, 4.3, 12.1], [2.6, 5.3, 14.3]),
        { lean: home ? 0.12 + t * 0.08 : 0.1 - t * 0.08, twist: home ? t * 0.21 : -0.19 + t * 0.14, stride: [-1.1, 1.24] });
      const { m, hc, g } = c;
      const cap = dye(m, 0x554332), tar = dye(m, 0x322622);
      // 帽子の前半分だけを持ち上げる。鍔には舟と同じタールの跡。
      m.disk(Part.Head, shift(hc, 0, 0, 1.41), [-0.15, -0.28, 1], 4.82, 1.1,
        (x, y, _z, r) => r > 0.84 || (x < 0 && y < 1.4) ? tar : cap);
      m.ell(Part.Head, shift(hc, 0, -0.5, 2.6), 2.8, 2.5, 1.65, cap);
      neck(c, WET, CLOTH_D, 1);
      if (home) {
        // 断面は膨らませ、舟を突く先端は水に黒ずみ、地面から動かない。
        const p: V3 = [6, 3, 1];
        m.cap(Part.ItemL, p, [4.2, 4, 23], 0.88, WOOD);
        m.cap(Part.ItemL, p, [5.52, 3, 7], 1.7, LEATHER);
        m.cap(Part.ItemL, [5.24, 3, 0.65], [6.73, 3, 0.65], 0.89, tar);
        cord(m, ROPE, 0.64, [4.5, 4, 17.7], g.handR, shift(g.handR, 1.1 + t, 0, -4 - 1.4 * t));
        return m;
      }
      const p = hand(2.2, g.handL, g.handR), q = hand(2.04, g.handR, g.handL);
      m.cap(Part.ItemR, p, q, 0.85, WOOD);
      m.cap(Part.ItemR, shift(p, 0, -1, 0), shift(p, 0, 1.1, 0), 0.93, LEATHER);
      const blade = hand(1.3, g.handR, g.handL);
      m.cap(Part.ItemL, blade, q, 1.65, (_x, _y, _z, k) => k > 0.7 ? tar : LEATHER);
      m.cap(Part.ItemL, shift(blade, 0, -1.4, 0), shift(q, 0, -1.55, 0), 1.1, tar);
      return m;
    },
  };
}

const grave = body('gravekeeper', 'm', 1, 1, 1);
export const sinker: Person = {
  look: grave, beats: [2.9, 0.39, 0.38, 0.21, 0.38, 0.18, 0.51, 0.39], offset: 4.36,
  draw(f, bob) {
    const t = [0, .26, .72, 1, 1, .78, .44, .12][f];
    const pull = [0, 0, 0, 0, 0.36, 0.87, 1, 0.45][f];
    const c = pose(grave, bob, hand(t, [-5, 3.9, 15.6], [1, 4.67, 12.2]),
      [3.74, 3.63, 13.8 + 1.6 * pull], { lean: 0.25 + t * 0.28 - pull * 0.23, stride: [1.31, -0.42], crouch: t });
    const { m, g, T, sho } = c;
    const stone = dye(m, 0x7d8273), reed = dye(m, 0xa49159);
    for (let x = -3; x <= 3; x++) {
      m.cap(Part.Extra, T([x * 0.87, -1.8, sho + 0.4]), T([x * 1.35, -2.3, sho - 4.4 + (x % 3)]), 0.81, x % 2 ? reed : LEATHER);
    }
    const p = shift(g.handL, -0.67 + pull * 0.86, 0.42, -6 + pull);
    m.ell(Part.ItemL, p, 3.14, 2.48, 3.2, (_x, y, z) => y > p[1] || z > p[2] + 1 ? stone : IRON_D);
    cord(m, ROPE, .78, g.handR, shift(p, -2.19, 1.6, 0), shift(p, 0, 1.4, -3.4), shift(p, 2.3, 1.7, -1), g.handL);
    cord(m, ROPE_D, .62, shift(p, -3, 0.6, 0), shift(p, 0, 2.6, -0.4), shift(p, 3, 0.6, 0));
    cord(m, ROPE, .69, g.handL, shift(p, 0, 2.65, -0.2), shift(p, 0, 1.89, -3.2));
    return m;
  },
};

const vendor = body('blacksmith', 'f', 3, 2, 2);
export const eelwife: Person = {
  look: vendor, beats: [3.12, 0.41, 0.16, 0.56, 0.22, 0.36, 0.17, 0.69], offset: 2.27,
  draw(f, bob) {
    const h = [0, 0.48, 0.73, 1, 1, 0.47, 0.33, 0.18][f], cut = [0, 0, 0.48, 1, 0.42, 0.93, 0.76, 0.23][f];
    const c = pose(vendor, bob, hand(cut, [-4.4, 2.39, 12.3], [-0.93, 5.4, 13.18]),
      hand(h, [5.25, 1.07, 16.1], [4.9, 4.1, 21.6]), { lean: 0.13 * cut, twist: 0.23 * cut, stride: [-0.94, 0.98] });
    const { m, T, hc, g, sho, belt } = c;
    const skin = dye(m, 0x4c5342);
    // 油の付いた布を高く結ぶ。一本だけ串を抜き、下ごしらえの刃を腹側へ当てる。
    m.ell(Part.Head, shift(hc, 0, -0.54, 1.2), 3.07, 3.04, 1.88, BANDAGE);
    m.cap(Part.Head, shift(hc, 2.1, -0.82, 2.4), shift(hc, 3.5, -2.4, 3.65), 1.05, LINEN);
    m.cap(Part.Body, T([-2.42, 1.67, sho]), T([1.13, 2.13, belt]), 0.74, BELT);
    const p = g.handL;
    m.cap(Part.ItemL, shift(p, -1.3, 0, 0), shift(p, 3.67, -0.12, 0.1), 0.76, IRON);
    for (let i = 0; i < 3; i++) {
      const top = shift(p, 1.88 * i - 0.76, 0, -0.92);
      const mid = shift(top, i ? 0.46 : -cut * 2, 1.37, -4.57 - 0.5 * i);
      const end = shift(top, i ? 1.5 - h * 2.63 : -cut * 3 - 0.49, -0.1, -8.74 - i % 2);
      m.cap(Part.ItemL, top, mid, 0.99, i === 1 ? WET : skin);
      m.cap(Part.ItemL, mid, end, 0.86, i === 1 ? IRON : skin);
      cord(m, LINEN, 0.45, shift(top, 0, 0.88, 0), shift(mid, 0, 0.83, 0));
    }
    m.cap(Part.ItemR, g.handR, shift(g.handR, 2.37, 0.77, 0.83), 0.84, STEEL);
    return m;
  },
};
