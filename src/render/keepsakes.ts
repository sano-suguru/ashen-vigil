import { skepModel, stoneWheel } from '../art/stack/fxprops';
import { cel, Sheet, turnOf, type P3 } from './cels';
import { FIRE, STEEL, HOLY } from './strikes';

const ink = 0x100f14, tau = 2 * Math.PI;

export function millCel(a: number, arc: number) {
  const d = turnOf(a, 16), frame = Math.round(arc * 16 / tau) % 16;
  return cel('stoneWheel|' + d + '|' + frame, () => {
    const s = new Sheet(d * tau / 16, 15, 29);
    s.model(stoneWheel(frame), [0, 0, 0]);
    return s;
  });
}

/** 藁を輪にして積み、二口のうち蜂が残る側だけ羽音がする。 */
export function skepCel(brood: number, t: number) {
  const f = Math.floor(t * 24) % 12;
  return cel('winter|' + brood + '|' + f, () => {
    const s = new Sheet(0, 24, 31);
    s.model(skepModel(brood), [0, 0, 0], 1.32);
    for (const side of [-1, 1]) {
      const ready = side < 0 || brood > 1;
      if (!ready) continue;
      const a = f * tau / 12 + side * 2.4;
      const p: P3 = [(12 + Math.sin(a) * 4) * side, Math.sin(a * 2) * 4, 11 + Math.cos(a) * 7];
      s.put(p, ink, 0, 5, 3);
      s.put(p, 0xffb12c, 0, 2, 2);
      s.put([p[0], p[1], p[2] + 2 + f % 2], 0xe4e4d7, 0, 3, 2);
    }
    return s;
  });
}

export function hookCel(taut: boolean) {
  return cel(taut ? 'wellhook1' : 'wellhook0', () => {
    const s = new Sheet(0, 12, 19);
    for (const i of [-1, 1]) {
      s.line([0, 0, 3], [i * 7, i, 1], ink, 4);
      s.line([i * 7, i, 1], [i * 5, i, 5], 0x96603a, 2);
    }
    s.line([0, 0, 0], [-2, 0, 9], ink, 6);
    s.line([0, 0, 1], [-2, 0, 9], 0x926446, 3);
    for (const c of [ink, taut ? 0xf6d599 : 0x9b8370]) {
      const r = c === ink ? 4.5 : 2.3;
      s.line([-2, 0, 6], [-5, 0, 10], c, r);
      s.line([-5, 0, 10], [-1, 0, 13], c, r);
      s.line([-1, 0, 13], [1, 0, 10], c, r);
    }
    return s;
  });
}

/** 猟犬の影は潰れた耳と真鍮の首輪。後脚の蹴りで胴が伸び、前脚で着地して次に縮む。 */
export function mastiffCel(a: number, t: number, stop: boolean) {
  const dir = turnOf(a, 16), f = stop ? 8 : Math.floor(t * 27) % 8;
  return cel(`mastiff|${dir}|${f}`, () => {
    const s = new Sheet(dir * tau / 16, 38, 34);
    const z = [12, 13, 14, 14, 13, 12, 10, 11, 9][f], spring = [0, 1, 2, 3, 3, 2, 0, -1, 1][f];
    const rib = 4 + spring, rear = -6 - spring * 0.82, tilt = [0, 0, 1, 1, 2, 0, -2, -2, -3][f];
    const legs = (side: number) => {
      const phase = f === 8 ? 8 : (f + (side > 0 ? 1 : 0)) % 8;
      const y = side * 2.4, col = side < 0 ? 0x252332 : 0x363347;
      const pad: P3 = [[0, 2], [4, 4], [11, 5], [19, 7], [16, 4], [11, 0], [5, 0], [1, 0], [12, 0]].map(([x, h]): P3 => [x, y, h])[phase];
      const paw: P3 = [[-6, 0], [-12, 0], [-18, 1], [-20, 5], [-17, 5], [-9, 4], [-2, 4], [1, 0], [-13, 0]].map(([x, h]): P3 => [x, y, h])[phase];
      for (const w of [5, 3]) {
        const c = w > 3 ? ink : col;
        s.stroke([{ p: [rib, y, z], w: w + 0.6 }, { p: [(pad[0] + rib) / 2 - 2, y, z / 2 + pad[2] * 0.52], w: w - 0.6 }, { p: pad, w: w - 1.4 }], c);
        s.stroke([{ p: [rear, y, z], w: w + 1.5 }, { p: [rear + 2.8, y, z - 3.4], w }, { p: [(paw[0] + rear) / 2 - 2.6, y, (paw[2] + z) * 0.47], w: w - 1 }, { p: paw, w: w - 1.4 }], c);
        for (const p of [paw, pad]) s.line(p, [p[0] + 2, y, p[2]], c, w - 1);
      }
    };
    const side = Math.cos(s.angle) > 0 ? 1 : -1;
    legs(-side);
    s.stroke([{ p: [rear + 1, 0, z + 2], w: 4 }, { p: [rear - 8, 0, z + 5], w: 3 }, { p: [rear - 14, 0, z + 1 + 2 * Math.sin(f)], w: 1 }], ink);
    const head = rib + 7, h = z + tilt;
    s.stroke([{ p: [rear, 0, z + 1], w: 9 }, { p: [-2, 0, z + 1], w: 7 }, { p: [rib, 0, z], w: 13 }, { p: [head, 0, h + 3], w: 10 }], ink);
    s.line([rear, 0, z + 4], [rib, 0, z + 5], 0x393245, 2, 4);
    s.line([rib + 1, 0, z + 6], [head, 0, h + 7], 0x51475c, 3, 2);
    legs(side);
    for (const i of [-1, 1]) {
      const y = i * 3;
      s.line([head, y, h + 4], [head - 5, y + i, h + 8 + i], ink, 6, 2);
      s.line([head - 1, y, h + 5], [head - 5, y, h + 8], 0x423247, 2, 1);
      s.line([head - 4, y, h + 6], [head - 2, 1.33 * y, h - 2], 0x9c642c, 2);
      s.put([head - 3, y * 1.27, h + 2], HOLY[1], 0.3, 2);
      s.put([head + 2, y * 1.42, h + 4], 0xfbc67c, 0.8, 2, 1);
    }
    s.line([head + 1, 0, h + 2], [head + 7, 0, h + 1], ink, 7, 5);
    s.line([head + 2, 0, h], [head + 6.5, 0, h - (stop ? 1 : 2.5)], 0x542024, 3, 1.6);
    for (const y of [2, -2]) s.put([head + 5, y, h - 0.5], 0xf1dfc7, 0.1, 1, 2);
    return s;
  });
}

export function shoeCel(a: number, t: number, left: boolean) {
  const dir = turnOf(a, 16), f = Math.min(5, Math.floor(t * 9));
  return cel(`spur|${dir}|${f}|${+left}`, () => {
    const s = new Sheet(dir * tau / 16, 16, 26);
    const p = (i: number): P3 => [Math.cos(i / 7 * 2.35) * 7, Math.sin(i / 7 * 2.35) * 5, 0];
    for (let i = -7; i < 7; i++) {
      s.line(p(i), p(i + 1), ink, 4);
      s.line(p(i), p(i + 1), f < 3 ? FIRE[3] : 0x5b3022, 2);
      if (f < 3 && i % 3 === 0) s.tongue(p(i), 10 - f * 2, 3, FIRE, f + 7 + i, -5);
    }
    s.put(p(left ? -2 : 2), f < 3 ? FIRE[1] : FIRE[4], 0.3, 2);
    return s;
  });
}

export function sandCel(t: number) {
  const f = Math.max(0, Math.min(9, Math.floor(6.67 * t)));
  return cel('sand|' + f, () => {
    const s = new Sheet(0, 15, 19);
    for (const d of [-1, 1]) {
      const z = d * 10;
      s.line([-8, 0, z], [8, 0, z], ink, 5);
      s.line([-7, 0, z], [7, 0, z], HOLY[2], 2);
      s.line([d * 7, 0, -9], [d * 7, 0, 9], ink, 3);
      s.line([d * 7, 0, -9], [d * 7, 0, 9], HOLY[3], 1);
      s.blade([0, 0, 0], [0, 0, z * 0.83], k => 0.65 + k * 4.3, (k, u) => {
        if (Math.abs(u) > 0.68) return STEEL[1];
        if (d > 0 ? k * 10 < f : k * 10 >= f) return HOLY[2];
        return 0x1e2930;
      }, ink);
    }
    s.put([0, 0, -f * 2 % 7], HOLY[0], 0.49);
    return s;
  });
}

export function tideCel(t: number) {
  const f = Math.min(11, Math.floor(t * 15));
  return cel('ballast|' + f, () => {
    const s = new Sheet(0, 91, 35);
    for (let j = 0; j < 5; j++) {
      const points = [];
      for (let i = 0; i <= 27; i++) {
        const a = tau * j / 5 + f * 0.24 + 0.14 * i, d = 81 - i * 2.65;
        points.push({ p: [Math.cos(a) * d, Math.sin(a) * d, 1 + 0.5 * Math.sin(f + i)] as P3, w: i < 8 ? i * 1.5 + 1 : 12 - (i - 8) * 0.38 });
      }
      s.stroke(points, (k, v) => Math.abs(v) > 0.8 ? 0x212c32 : v < -0.5 && k < 0.6 ? 0x719094 : k > 0.8 ? 0x233239 : 0x394d53);
      const crest = 3 + (f + j * 3) % 8;
      for (let i = crest; i < crest + 6; i++) {
        s.line(points[i].p, points[i + 1].p, i % 2 ? 0xa8bab1 : 0x859d96, 1.85);
        const p = points[i].p;
        if (i % 2) s.put([p[0] + 3, p[1] + 1, 4 + (i + f) % 4], STEEL[0], 0.14, 1);
      }
    }
    // 錨の爪の外側と先端が水面を切る。
    const h = 12 + Math.sin(f / 12 * Math.PI) * 9, a = f * 0.34, rot = (x: number, z: number): P3 => [Math.cos(a) * x, Math.sin(a) * x, z];
    for (const w of [6, 3]) {
      const c = w > 5 ? ink : STEEL[2];
      s.line(rot(0, 1), rot(0, h), c, w);
      s.line(rot(-7, h - 5), rot(7, h - 5), c, w - 1);
      for (const side of [-1, 1]) {
        s.line(rot(0, 1), rot(side * 9, 5), c, w);
        s.line(rot(side * 9, 5), rot(side * 11, 9), c, w + 1.6, 1);
      }
    }
    s.put(rot(0, h), ink, 0, 8);
    s.put(rot(0, h), STEEL[1], 0, 6);
    s.put(rot(0, h), 0x233239, 0, 3);
    return s;
  });
}
