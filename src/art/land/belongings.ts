// 一度しか拾えない品。遠目でも消えた所が分かるよう、空いた金具や日焼けしていない布を残す。
import { VoxelModel, type ColorFn } from '../../render/voxel';
import { BELONGINGS, SACRA, type Belonging } from '../../world/land/belongings';
import {
  ash, bronze, coal, cord, edge, end, flint, gold, gore, ink, iron, ivory, leaf, ledger,
  leg, linen, loop, oak, old, pine, rags, rock, rust, trestle, vellum, wax,
} from './letters';

function hoop(m: VoxelModel, x: number, y: number, z: number, r: number, metal: ColorFn, width: number) {
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, b = (i + 1) * Math.PI / 16;
    m.beam([x + r * Math.cos(a), y, z + r * Math.sin(a)], [x + r * Math.cos(b), y, z + r * Math.sin(b)], width, metal);
  }
}

const KEEP: Record<Belonging, (m: VoxelModel, gone: boolean) => void> = {
  ledger(m, gone) {
    // 死者の列に付ける鉛の札。割った封の片方は紐の先。
    trestle(m, 3, 4, 26, 15, 9);
    m.box(4, 6, 10, 23, 18, 10, old);
    m.box(5, 5, 11, 6, 14, 11, gore);
    m.beam([5, 14, 11], [8, 20, 8], 0.6, gore);
    m.cyl(8, 20, 7, 9, 1.74, wax);
    m.cyl(26, 7, 10, 13, 1.84, iron);
    m.cyl(26, 7, 14, 14, 1.11, coal);
    m.beam([26, 7, 14], [22, 5, 20], 0.57, linen);
    for (let n = 0; n < 3; n++) {
      m.box(25, 10 + 3 * n, 10, 27, 11 + 3 * n, 10, edge);
      m.put(25, 10 + 3 * n, 10, coal);
    }
    if (gone) return;
    ledger(m, 8, 6, 11);
    m.box(18, 12, 14, 21, 12, 14, wax);
    m.box(14, 5, 13, 16, 5, 14, rust);
    m.box(14, 17, 13, 16, 17, 14, bronze);
    m.put(15, 17, 14, gold);
  },
  ring(m, gone) {
    // 溝には腕だけが沈んだ。兜の鼻当てに指が掛かっている。
    m.ell(15, 12, 0, 14.5, 8, 1.6, ash);
    m.ell(20, 10, 3, 6.3, 5.4, 4.4, iron);
    m.box(14, 9, 3, 26, 11, 4, rust);
    m.box(20, 12, 2, 21, 16, 6, rust);
    m.beam([2, 15, 2], [10, 10, 6], 2.7, rags);
    m.beam([7, 12, 6], [10, 10, 7], 2.3, rust);
    m.ell(13, 11, 7, 4.5, 3, 1.6, ivory);
    for (let i = 0; i < 4; i++) {
      const x = 12 + 2 * i;
      m.beam([x, 12, 8], [x + 3, 16, 7 - i % 2], 0.62, ivory);
      m.beam([x + 3, 16, 7 - i % 2], [x + 3, 17, 4], 0.56, ivory);
    }
    m.beam([15, 10, 7], [18, 8, 5], 0.94, ivory);
    if (gone) return;
    hoop(m, 16, 14, 8, 2.6, gold, 0.91);
    m.box(14, 13, 10, 18, 15, 11, bronze);
    m.box(15, 14, 12, 17, 15, 12, 0xffd879);
  },
  key(m, gone) {
    // 鎖がちぎれた下に、杭に届いた一番高い水の跡。
    for (const x of [10, 17]) {
      m.box(x, 8, 0, x + 5, 11, x + 10, leg);
      m.box(x, 8, 0, x + 5, 12, 4, leaf);
      m.box(x, 8, 5, x + 5, 12, 5, 0x827250);
    }
    m.box(7, 9, 16, 25, 12, 20, oak);
    for (const x of [9, 22]) m.box(x, 12, 17, x + 1, 13, 18, iron);
    m.beam([12, 12, 19], [12, 17, 19], 1, iron);
    m.beam([21, 12, 19], [21, 16, 19], 1, rust);
    hoop(m, 21, 16, 18, 1.6, rust, 0.72);
    loop(m, 21, 15, 16, 1, 2, iron);
    hoop(m, 21, 16, 14, 1.7, rust, 0.67);
    if (gone) return;
    hoop(m, 12, 16, 17, 3.15, gold, 1.01);
    m.box(11, 15, 4, 13, 17, 14, bronze);
    m.box(12, 18, 4, 12, 18, 14, gold);
    m.box(14, 15, 5, 17, 17, 9, gold);
    m.box(16, 15, 7, 17, 17, 7, 0);
  },
  doll(m, gone) {
    // 宿の馬房。籠が倒れて、編んだ縁と藁が地面に広がる。
    for (let x = 6; x < 27; x += 4) {
      m.beam([x, 4, 0], [x - 3, 14, 1], 0.88, cord);
      m.beam([x, 4, 1], [x, 3, 10 + x % 3], 0.84, pine);
    }
    for (let z = 2; z < 11; z += 2) m.box(4, z % 4 + 2, z, z === 10 ? 20 : 27, z % 4 + 3, z, pine);
    for (let n = 3; n < 29; n++) m.beam([n, 7 + n % 4, 1], [n + n % 5, 13 + n % 8, 0], 0.43, cord);
    if (gone) return;
    for (const i of [-1, 1]) {
      m.beam([15 + i * 2, 12, 5], [15 + i * 4, 18, 3], 1.77, linen);
      m.ell(15 + i * 4, 19, 3, 1.81, 1.73, 2.34, gore);
      m.beam([15 + i * 2, 10, 10], [15 + i * 7, 14, 6], 1.27, linen);
      m.ell(15 + i * 7, 14, 6, 1.6, 1.8, 1.8, vellum);
    }
    for (let z = 4; z < 12; z++) m.ell(15, 11, z, 7 - 0.4 * z, 3, 1, z < 6 ? gore : rags);
    m.box(13, 13, 10, 17, 13, 11, gore);
    m.ell(15, 10, 15, 4.9, 4.2, 4.7, vellum);
    m.ell(15, 9, 18, 5.3, 3.76, 2.4, cord);
    // ドルテは最初に右の目を確かめる。
    for (const x of [12, 18]) {
      m.box(x - 1, 12, 15, x + 1, 14, 17, vellum);
      m.box(x, 14, 15, x + 1, 14, 16, coal);
    }
    m.box(14, 14, 13, 16, 14, 13, ink);
    m.beam([10, 9, 17], [8, 12, 9], 1.23, cord);
    m.box(7, 11, 10, 9, 13, 11, wax);
  },
  tooth(m, gone) {
    // 石と一緒に割り出された臼歯。歯根は石に沿って三つで揃わない。
    for (const [x, y, r] of [[10, 7, 7], [23, 9, 6], [8, 14, 5], [19, 15, 7]]) {
      m.ell(x, y, 1, r, 0.8 * r, r * 0.68, flint);
    }
    m.box(8, 7, 3, 22, 16, 5, rock);
    m.box(11, 7, 6, 21, 14, 6, coal);
    m.beam([5, 15, 0], [5, 13, 9], 1.6, iron);
    m.beam([26, 5, 1], [28, 3, 13], 1.8, rust);
    if (gone) return;
    for (const [x, y, h] of [[13, 8, 6], [17, 13, 4], [21, 9, 5]]) {
      const r = Math.min(x + 1, 19);
      m.beam([x - 3, y, h], [r, y - 1, 10], 1.6, vellum);
      m.beam([r, y - 1, 10], [x, y, 15], 2.35, ivory);
    }
    m.ell(16, 11, 16, 7.6, 6.4, 4.7, ivory);
    for (const x of [12, 19]) for (const y of [8, 14]) m.ell(x, y, 19, 4, 3.6, 3.5 + (x + y) % 3, linen);
    m.box(11, 16, 16, 21, 16, 16, ink);
    m.beam([12, 17, 19], [15, 15, 21], 0.63, ink);
  },
  lens(m, gone) {
    // 鏡筒は外れた。星見の硝子には、割れた天窓の青だけが残る。
    for (const [x, y] of [[5, 15], [24, 18], [17, 3]]) m.beam([x, y, 0], [15, 11, 9], 1.59, leg);
    m.cyl(15, 11, 8, 9, 5.6, bronze);
    for (const x of [6, 24]) {
      m.beam([x, 11, 14], [15, 11, 8], 1.31, rust);
      m.cyl(x, 11, 13, 17, 1.28, bronze);
      m.box(x - 1, 12, 16, x + 1, 13, 16, edge);
    }
    m.beam([21, 11, 10], [26, 22, 4], 0.92, bronze);
    if (gone) return;
    hoop(m, 15, 11, 17, 7.5, gold, 1.11);
    m.ell(15, 11, 17, 6.7, 2.48, 6.7, (x, y, z) => {
      if (x + z > 39 || x + z < 25) return 0x465669;
      if (x + z === 34 || x + z === 35) return 0xcae0df;
      return y > 12 ? 0x669eab : 0x477789;
    });
    hoop(m, 15, 12, 17, 6.92, bronze, 0.61);
  },
  seal(m, gone) {
    // 運河の水門にひっかかった革袋。封蝋と印の柄には城壁の狭間。
    for (let i = 0; i < 3; i++) {
      m.box(5 + i * 8, 4, 0, 11 + i * 8, 18 + i, 1 + i % 2, end);
      m.box(5 + i * 8, 12, 2, 5 + i * 8, 17, 2, leaf);
    }
    m.box(4, 7, 3, 25, 8, 4, old);
    m.ell(12, 11, 4, 7.5, 6.3, 2.42, gore);
    m.ell(12, 11, 6, 6.5, 5.6, 1.5, ash);
    m.box(19, 9, 4, 25, 16, 4, vellum);
    m.cyl(22, 13, 5, 5, 2.88, wax);
    for (const x of [20, 22]) m.put(x, 13, 5, 0x4b1a19);
    m.beam([23, 7, 0], [28, 10, 12], 0.65, leaf);
    m.beam([26, 9, 0], [27, 4, 8], 0.51, leaf);
    if (gone) return;
    m.cyl(12, 11, 6, 7, 5, bronze);
    m.cyl(12, 11, 8, 8, 5.5, gold);
    m.cyl(12, 11, 9, 10, 4, bronze);
    m.cyl(12, 11, 11, 15, 2, iron);
    m.ell(12, 11, 16, 4, 3.8, 3.7, gore);
    m.cyl(12, 11, 18, 18, 3.5, gold);
    m.box(10, 9, 19, 14, 12, 19, bronze);
    for (const x of [10, 12, 14]) m.box(x, 9, 20, x, 12, 21, gold);
  },
};

export function lostItem(v: number) {
  const m = new VoxelModel(32, 24, 28);
  KEEP[BELONGINGS[v >> 1]](m, v % 2 === 1);
  return m;
}

/** 持ち出しても台に影が残る。天板のくぼみと遺品は同じ向き。 */
export function saintGift(v: number): VoxelModel {
  const m = new VoxelModel(24, 18, 32);
  const thing = SACRA[v % SACRA.length];
  if (v >= SACRA.length) {
    m.box(1, 1, 0, 22, 16, 0, flint);
    for (const x of [2, 21]) for (const y of [2, 15]) m.put(x, y, 1, gold);
    // 天板の奥の縁から留め具が立つ。くぼみだけでは、見下ろした時に兜も灯も点に潰れる。
    if (thing === 'helm') {
      for (const x of [4, 18]) {
        m.box(x, 6, 1, x + 1, 7, 11, bronze);
        m.box(x, 8, 1, x + 1, 8, 9, gold);
      }
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 16, b = a + Math.PI / 16;
        m.beam([12 + 7 * Math.cos(a), 7, 10 + 6 * Math.sin(a)], [12 + 7 * Math.cos(b), 7, 10 + 6 * Math.sin(b)], 1.03, gold);
      }
      m.box(5, 7, 10, 18, 8, 11, bronze);
      m.box(11, 8, 4, 12, 9, 12, gold);
      m.ell(11, 8, 1, 6, 5.5, 0.9, coal);
      m.box(5, 8, 1, 17, 14, 1, coal);
      m.box(7, 10, 1, 15, 11, 1, edge);
      m.box(11, 8, 1, 12, 14, 1, gold);
    } else if (thing === 'lamp') {
      for (const z of [2, 11]) m.box(5, 6, z, 17, 8, z + 1, gold);
      for (const x of [7, 16]) m.box(x, 6, 2, x + 1, 7, 12, bronze);
      m.beam([6, 7, 12], [11, 7, 15], 0.93, gold);
      m.beam([11, 7, 15], [17, 7, 12], 0.93, gold);
      hoop(m, 11, 7, 17, 2.5, bronze, 0.8);
      loop(m, 11, 5, 1, 3, 2, bronze, 0.8);
      m.box(8, 7, 1, 14, 13, 1, coal);
      m.box(6, 7, 1, 16, 7, 1, bronze);
      m.box(6, 14, 1, 16, 14, 1, bronze);
      m.box(11, 9, 1, 11, 12, 1, gold);
    } else {
      m.box(9, 6, 1, 13, 7, 12, bronze);
      m.box(10, 8, 1, 12, 8, 12, coal);
      m.box(4, 6, 12, 18, 8, 13, gold);
      m.box(11, 6, 14, 12, 8, 19, bronze);
      m.cyl(11, 7, 20, 21, 1.7, gold);
      m.box(3, 8, 1, 21, 10, 1, coal);
      m.box(8, 3, 1, 9, 14, 1, bronze);
      m.box(10, 9, 1, 20, 9, 1, edge);
      m.cyl(3, 9, 1, 1, 1.7, gold);
    }
    return m;
  }

  if (thing === 'helm') {
    m.ell(12, 8, 9, 8, 6.8, 8.7, iron);
    m.cyl(12, 8, 0, 8, 7.5, iron);
    m.cyl(12, 8, 0, 1, 8, bronze);
    m.box(5, 10, 7, 19, 15, 8, coal);
    m.box(5, 12, 9, 19, 15, 10, bronze);
    m.box(11, 15, 2, 13, 16, 9, gold);
    m.box(12, 13, 9, 12, 15, 13, gold);
    for (const y of [6, 10]) m.box(11, y, 16, 13, y + 1, 19, gold);
    for (const x of [6, 8, 16, 18]) m.box(x, 13, 3, x, 14, 5, coal);
    m.beam([12, 12, 15], [12, 4, 18], 0.97, bronze);
  } else if (thing === 'lamp') {
    m.cyl(12, 9, 0, 1, 7, bronze);
    m.cyl(12, 9, 2, 2, 6.3, gold);
    for (const x of [7, 17]) for (const y of [5, 13]) m.cyl(x, y, 2, 12, 1, bronze);
    m.cyl(12, 9, 3, 8, 3.2, ivory);
    m.ell(12, 9, 10, 1.3, 1.3, 2.74, 0xffdf98);
    m.cyl(12, 9, 12, 13, 7.4, bronze);
    for (let i = 0; i < 4; i++) m.cyl(12, 9, 14 + i, 14 + i, 5.8 - i, i === 0 ? gold : leaf);
    hoop(m, 12, 9, 20, 3, gold, 0.72);
    m.light(12, 10, 10, 42);
  } else {
    // 刃を伏せると、手前の柱と重なる。割れた剣先を下にして立てる。
    m.box(10, 8, 0, 14, 9, 18, iron);
    for (const x of [10, 14]) m.box(x, 9, x === 10 ? 2 : 0, x, 9, 17, edge);
    m.box(12, 10, 1, 12, 10, 18, 0x849696);
    m.box(5, 7, 18, 19, 10, 19, bronze);
    for (const x of [5, 19]) m.cyl(x, 9, 17, 19, 1.7, gold);
    m.cyl(12, 9, 20, 26, 1.6, gore);
    for (const z of [20, 24, 26]) m.cyl(12, 9, z, z, 1.8, gold);
    m.ell(12, 9, 28, 2.6, 1.6, 2.2, bronze);
    m.box(11, 11, 18, 13, 11, 20, 0xd8be68);
    m.put(12, 12, 19, wax);
    m.beam([8, 7, 18], [6, 8, 8], 1.35, gore);
  }
  return m;
}
