// 軍役、宿泊、くじ。道を選んだ後もその場に残っている物。
import { VoxelModel, blue, red, paper, brass, wood, iron, rope, hh, grey, gold } from './daily';

// 敵味方の旗を、同じ糸で裏から縫ってある。裂けば槍が外へ傾き、縫い目が別々に垂れる。
function colors(torn: boolean) {
  const m = new VoxelModel(48, 29, 46);
  for (const side of [-1, 1]) {
    const pole = (z: number) => 24 + side * (14 + z * (torn ? 0.154 : 0.013));
    const cloth = side < 0 ? red : blue;
    for (let i = 0; i < 7; i++) {
      const a = i * 1.93, x = pole(0) + Math.cos(a) * 4, y = 12 + Math.sin(a) * 4;
      m.ell(x, y, 1.4, 3, 2.4, 1.7 + hh(i, Math.round(y), side, 43) * 2, grey);
    }
    m.beam([pole(0), 12, 0], [pole(40), 12, 40], 1.13, wood);
    m.beam([pole(38), 12, 38], [pole(44), 12, 44], 0.84, brass);
    m.box(pole(38) - 2, 11, 37, pole(38) + 2, 12, 38, iron);
    for (const z of [19, 20, 33, 34]) m.cyl(pole(z), 12, z, z, 1.75, brass);
    for (let i = 0; i <= 14; i++) {
      const top = torn ? 35 - 1.06 * i : 35 - Math.sin(i / 8) * 2;
      const drop = i < 3 || i > 10 ? 20 : 18 - (i % 4) * 0.89;
      for (let v = 0; v <= drop; v++) {
        const z = top - v;
        const x = pole(z) - side * i * (torn ? 0.67 : 1);
        const y = 12 + i * (torn ? 0.54 : 0.17) + Math.sin(i + v * 0.53) * 0.74;
        if (v > 13 && hh(i, v, side, 39) < 0.12) continue;
        const emblem = side < 0 ? Math.abs(v - 5 - Math.abs(i - 7) * 0.8) < 1.6 :
          (i === 6 || i === 7 || v === 8 || v === 9) && i > 2 && i < 12 && v > 3 && v < 15;
        const tint = emblem ? paper : cloth;
        m.box(x, y, z, x + 0.55, y + 0.67, z + 0.57, tint);
        if (i === 14 && v % 3 === 0) m.put(x, y + 1, z, gold);
      }
    }
    if (torn) rope(m, [pole(23) - side * 9, 20, 19], [24 + side * 3, 24, 0], 4);
  }
  if (!torn) for (let i = 0; i < 6; i++) m.beam([22, 16, 16 + i * 3], [26, 16, 17 + i * 3], 0.5, paper);
  return m;
}

export const UNDERPASS = {
  joined: () => colors(false), divided: () => colors(true),
};
