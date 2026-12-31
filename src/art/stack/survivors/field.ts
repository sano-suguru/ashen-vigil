import { Part } from '../kit';
import { BANDAGE, BELT, BRONZE, CLOTH_D, GOLD, IRON, IRON_D, LEATHER, LEATHER_D, LINEN_D, ROPE, ROPE_D, STEEL } from '../resmats';
import { band, body, cord, dye, hand, neck, pose, shift, type Person } from './person';

const soldier = { ...body('none', 'm', 2, 3, 1), armor: 1 };

/** 外に出てからも左手首だけは何度も撫でる。折れた留め金のあったところを巻いている。 */
export function tobias(home: boolean): Person {
  return {
    look: soldier, offset: home ? 3.2 : 0.26,
    beats: home ? [4.11, 0.31, 0.35, 0.23, 0.36, 0.18, 0.39, 0.25, 0.41] : [1.65, 0.29, 0.45, 0.13, 0.16, 0.15, 0.23, 0.51, 0.32],
    draw(f, bob) {
      const grasp = [0, 0.4, 0.78, 1, 0.8, 1, 0.84, 0.63, 0.27][f];
      const tremble = [0, 0.1, -0.2, 0.49, -0.47, 0.61, -0.2, 0.21, 0][f];
      const c = pose(soldier, bob,
        home ? hand(grasp, [-4.4, 0.72, 12.1], [1.2, 4.69, 15.6]) : [-2 + tremble, 5.1 + tremble, 12 + 2.41 * grasp],
        home ? hand(grasp, [4.3, 2, 12], [0, 4.71, 15.3]) : [1 + tremble, 5.41, 11.7 + 2.2 * grasp],
        home ? { lean: 0.23 * grasp, twist: 0.21 * grasp, stride: [1.12, -0.96] } :
          { lean: 0.37, stoop: 1.31, headDx: tremble, stride: [-2.3, 1.31], crouch: 3.1 - 0.86 * grasp });
      const { m, g, T, sho, belt } = c;
      const maroon = dye(m, 0x753425);
      neck(c, maroon, BELT, 1);
      // 被った旗の破れ、鎖帷子の残った片肩。武器と兜はない。
      m.ell(Part.Body, T([-3.36, 0.13, sho + 0.2]), 2.16, 2.22, 2.01, (x, y, z) => (x + y + z) % 3 ? IRON_D : IRON);
      for (let x = 0; x < 5; x++) {
        m.cap(Part.Body, T([x - 1.12, -1.26, sho + 0.49]), T([x - 1.87, -2.34, belt - 0.6 - (x === 2 ? 4 : x % 2)]),
          0.93, x === 1 ? CLOTH_D : maroon);
      }
      const p = shift(g.handL, 1.24, -0.65, 0.33);
      m.ell(Part.ItemL, p, 1.31, 1.61, 1.47, home ? BANDAGE : IRON_D);
      if (!home) {
        const a = shift(p, 0.34, 1.13, -2.76);
        cord(m, IRON, 0.72, p, a, shift(a, -1 + tremble, -0.26, -2.12), shift(a, 1.63 * tremble, 0.06, -3.5));
      }
      return m;
    },
  };
}

const master = body('peddler', 'm', 1, 3, 3);
export const broker: Person = {
  look: master, offset: 0.7, beats: [2.7, 0.42, 0.32, 0.21, 0.31, 0.23, 0.67, 0.48, 0.36],
  draw(f, bob) {
    const h = [0, 0.57, 1, 1, 1, 1, 1, 0.81, 0.38][f], tilt = [0.2, -0.5, 0.61, 0.22, -1, -0.33, -0.64, -0.22, 0][f];
    const coin = [0, 0.34, 0.71, 1, 1, 0.85, 0.79, 0.34, 0][f];
    const c = pose(master, bob, hand(h, [-5.8, 2.17, 15.6], [-4.31, 5.72, 21.79]),
      hand(coin, [4.7, 0.6, 13.23], [0.31, 6.61, 15.5]), { lean: 0.11 + coin * 0.1, stride: [1.52, -1.68], twist: coin * 0.19 });
    const { m, g, hc } = c;
    const indigo = dye(m, 0x493944);
    neck(c, indigo, LINEN_D, 3.61);
    m.cap(Part.Head, shift(hc, 2.13, -0.54, 1.73), shift(hc, 4.76, -2.87, 4.76), 0.81, BRONZE);
    const hinge = shift(g.handR, 0, 0.65, -1.51);
    m.cap(Part.ItemR, g.handR, hinge, 0.72, IRON);
    for (const s of [-1, 1]) {
      const p = shift(hinge, 4.36 * s, 0, tilt * 1.72 * s), pan = shift(p, 0, 0.38, -5.3);
      m.cap(Part.ItemR, hinge, p, 0.73, BRONZE);
      cord(m, ROPE_D, 0.57, shift(pan, -1.58, -0.72, 0), p, shift(pan, 1.65, 0.77, 0));
      band(m, pan, 2.31, 1.1, BRONZE);
      if (s < 0 || f >= 4 && f <= 6) band(m, shift(pan, 0, 0, 1.03), 1.14, 1.1, s > 0 ? GOLD : IRON_D);
    }
    if (f < 4 || f > 6) band(m, shift(g.handL, -1.2, 0.29, 0.66), 0.98, 1.3, GOLD);
    return m;
  },
};

const wife = body('none', 'f', 4, 1, 0);
export const widow: Person = {
  look: wife, beats: [3.29, 0.41, 0.24, 0.48, 0.59, 0.31, 0.66, 0.34], offset: 0.51,
  draw(f, bob) {
    const a = [0, 0.6, 1, 1, 0.8, 0.43, 0.18, 0][f], b = [0, 0, 0.3, 0.81, 1, 0.93, 0.84, 0.37][f];
    const c = pose(wife, bob, hand(a, [-5, 0.51, 12.07], [-3, 4.71, 19.44]),
      hand(b, [4.3, 1.58, 12.67], [2.61, 4.95, 18.44]), { lean: 0.11 + b * 0.1, twist: 0.24 * (b - a), stride: [0.78, -1.2] });
    const { m, g, T, sho, belt } = c;
    const shawl = dye(m, 0x6b6156);
    neck(c, shawl, LINEN_D, 0);
    m.cap(Part.Body, T([-3, 1, sho + 0.3]), T([3.04, 2.17, belt]), 0.87, LEATHER_D);
    m.ell(Part.Body, T([3, 1.89, belt - 1.4]), 1.46, 1.19, 2.2, LEATHER);
    // 揃わない二足の古靴。片方は小さく、片方は脛まである。
    for (const left of [false, true]) {
      const p = left ? g.handL : g.handR, top = shift(p, 0, 0.21, left ? -2.1 : -2.9), heel = shift(top, 0, 0.4, left ? -4.4 : -2.3);
      const skin = left ? LEATHER_D : LEATHER;
      cord(m, ROPE, 0.54, p, top);
      m.cap(Part.Extra, top, heel, left ? 1.62 : 1.22, skin);
      band(m, top, left ? 1.83 : 1.27, 1.37, left ? LEATHER : LINEN_D);
      m.cap(Part.Extra, heel, shift(heel, left ? 0.49 : -0.53, left ? 2.85 : 2.16, 0), left ? 1.5 : 1.17, skin);
    }
    return m;
  },
};

const fin = body('none', 'm', 3, 3, 0, 'child');
export const tollboy: Person = {
  look: fin, offset: 3.16, beats: [1.99, 0.24, 0.15, 0.23, 0.69, 0.28, 0.38, 0.32, 0.31],
  draw(f, bob) {
    const hold = [0, 0.46, 0.8, 1, 1, 0.69, 0.24, 0.03, 0][f];
    const lift = [0, 0, 0, 0.2, 0, 0.14, 0.41, 1, 0.36][f];
    const c = pose(fin, bob, hand(lift, [-2.93, 1.49, 7.86], [-2.23, 2.31, 14.47]),
      hand(hold, [2.66, 1.96, 8.02], [3.98, 5.45, 11.69]), { lean: 0.19 * hold, stride: [0.87, -0.78], headDx: -0.31 * lift });
    const { m, hc, g } = c;
    const blue = dye(m, 0x365873);
    // 下がってきた兜の縁を押し上げる。近衛の青い房だけが残る。
    const p = shift(hc, 0, 0.1 - lift * 0.66, 0.7 + lift * 1.14);
    m.ell(Part.Head, shift(p, 0, -0.43, 1.34), 3.19, 3.21, 2.44, IRON);
    m.disk(Part.Head, p, [0.18, 0.16 - 0.47 * lift, 1], 4.34, 1.32, (_x, _y, _z, t) => t > 0.73 ? IRON_D : STEEL);
    m.cap(Part.Head, shift(p, 2.13, -2, 3), shift(p, 3.35, -4, 0.41 + 1.45 * hold), 0.92, blue);
    m.ell(Part.ItemL, shift(g.handL, 0, 0.16, -1.67), 1.97, 1.54, 1.78, LEATHER_D);
    band(m, shift(g.handL, 0, 0.24, -0.13), 1.78, 1.24, ROPE);
    return m;
  },
};
