// 道を歩く巨体。足の運び、構える得物、倒れ込む向きは体の組み方から決める。
// 歩行中は半歩ごとに接地。down の三枚は支えが外れた瞬間、落下、残骸。
import { add, lerp3, hsh, type V3, type Model } from './kit';
import { GIANT_SIZE, harrowRig, keelRig, kilnRig, prisonerRig } from '../../core/colossi';
import { GRIPS, grip } from '../../core/censer';
import type { BossArt } from './boss/body';
import { animal, B, H, E, R, L, limb, links, eye, buckle, mottled, taper, Dye as C, type Pose } from './wildkit';

function tall(half: number, height: number, poses: Pose[], make: BossArt['make']): BossArt {
  const body = animal(1, half, height, poses, make, 3);
  body.n.idle = 1;
  return { ...body, display: GIANT_SIZE };
}

function bowleg(m: Model, side: number, root: V3, knee: V3, foot: V3, girth: number, skin: C, ankle: C) {
  const q = limb(side, true);
  m.cap(q, root, knee, girth * 1.16, skin);
  m.ell(q, knee, girth * 1.26, girth * 1.3, girth * 1.32, ankle);
  m.cap(q, knee, foot, girth * 0.85, skin);
  m.ell(q, foot, girth * 1.25, girth * 1.95, girth * 0.79, ankle);
}

function harrow(m: Model, p: Pose, f: number, loosed = false) {
  const { tilt, v, wind, z, right, leg, clasp } = harrowRig(p, f);
  const swing = p === 'sweep', cut = p === 'chop';
  const lean = p === 'stagger' ? -3 : cut ? 2 - 6 * wind : 4, turn = swing ? -wind : Math.sin(v) * 0.18;
  const hips: V3 = [Math.sin(v) * 1.5, -3 * tilt, z], neck: V3 = [turn * 3, lean + 10 * tilt, z + 18 * (1 - tilt)];
  // 両脚の向きが逆に折れた鋤。片膝だけを細い縄で繋いである。
  for (const side of [-1, 1]) {
    const { step, raise, knee } = side < 0 ? right : leg(side);
    const foot: V3 = [side * 10.5, 3 + step * 7 + raise * 0.55 - tilt * 19, 2.26 + raise];
    const root = add(hips, [side * 4.5, 0, 0]);
    bowleg(m, side, root, knee, foot, 2.63, C.Oak, C.Iron);
    taper(m, limb(side, true), foot, add(foot, [0, 5.7, -1.74]), 2.4, 0.31, C.Steel);
    if (loosed && side < 0) {
      // 解けた縄と、膝の中を通していた木の栓。
      m.cap(E, knee, add(knee, [-4.3, 1.8, 1.4]), 1.42, C.Sap);
      for (const d of [-1,1]) {
        const fringe = add(knee,[d * 4,1,-4]);
        m.cap(E, knee, fringe, 1.25, C.Flax);
        taper(m,E,fringe,add(fringe,[1,step * 6 + 4,-4.2]),1.33,0.53,C.Straw);
      }
    } else {
      for (let i = -1; i <= 1; i++) m.disk(limb(side, true), add(knee, [0, 0, i]), [0, 0, 1], 3.7, 0.84, () => side < 0 ? C.Straw : C.Leather);
      if (side < 0) buckle(m, E, clasp, 2.49);
    }
    m.cap(B, root, add(neck, [side * 5.7, 0, 0]), 2.4, C.Leather);
  }
  m.cap(B, hips, neck, 5.64, mottled(C.Rag, C.Leather));
  // 麦束を締めた胸と破れた麻布。
  for (let i = 0; i < 24; i++) {
    const a = i * 0.262, x = Math.sin(a), y = Math.cos(a);
    const top = add(neck, [x * 9.7, y * 6.5, -2]);
    const waist = add(hips, [x * 6, y * 5, 4 * (1 - tilt)]);
    const end = add(hips, [x * (10 + tilt * 3) + turn * 4, y * 7 - 2, -Math.max(0, (8 - i % 5) * (1 - tilt))]);
    m.cap(B, waist, top, 1.28, i % 3 === 0 ? C.Straw : C.Ochre);
    taper(m, E, waist, end, 2.36, 0.68, i % 2 ? C.Rag : C.Blood);
  }
  m.disk(B, add(hips, [0, 0, 3]), [0, 0.2, 1], 7.7, 2, () => C.Leather);
  // 横木と、片側が欠けた柄。
  const beam = add(neck, [0, -3.58, 0]), sideR = add(beam, [-15, -turn * 7, 1.35]), sideL = add(beam, [15, turn * 7, -1]);
  m.cap(E, sideR, sideL, 2.45, mottled(C.Oak, C.Sap));
  for (let i = 0; i < 8; i++) {
    const base = lerp3(sideR, sideL, (i + 0.43) / 8);
    taper(m, E, base, add(base, [i - 3.5, -2.5 - tilt * 8, (i % 3 + 6) * (1 - tilt)]), 1.57, 0.42, C.Bone);
  }
  const grip: V3 = [-7 + turn * 9, 12 + turn * 4, Math.max(3, z + (cut ? wind * 15 : 0))];
  const second = add(grip, [8 - Math.abs(turn) * 3, 1 + turn * 4, 4 * (1 - tilt)]);
  for (const [d, from, to] of [[-1, sideR, grip], [1, sideL, second]] as const) {
    const elbow = add(lerp3(from, to, 0.5), [d * 3.4, -1.5, -3.8]), q = limb(d);
    m.cap(q, from, elbow, 2.58, C.Rag); m.cap(q, elbow, to, 1.87, C.Marrow);
    m.ell(q, to, 2.23, 2.85, 2.37, C.Bone);
    links(m, q, from, elbow, 3.84, C.Ochre);
  }
  const head = add(neck, [0, 4.2, 2 + wind * 2]);
  m.ell(H, head, 5.56, 5.56, 6.35, mottled(C.Wax, C.Bone));
  m.ell(H, add(head, [0, 4.8, -2]), 3.4, 4.82, 4.16, C.Marrow);
  for (const d of [-1, 1]) {
    const a = add(head, [d * 3, 0, 2.8]), b = add(a, [d * 7.4, -1.33, 1.54]);
    m.cap(H, a, b, 2.07, C.Bone);
    taper(m, H, b, add(b, [d * 2.5, 1.37, 6.6]), 2.38, 0.26, C.Wax);
    if (tilt < 1) eye(m, head[0] + d * 3.55, head[1] + 3.66, head[2] + 1, d);
    m.ell(H, add(head, [d * 1.68, 8.74, -2.36]), 0.96, 1, 1.27, C.Pit);
  }
  const end: V3 = [swing ? 22 - 16 * turn * turn : 19, 12 + turn * 19, Math.max(4, z + 5 + (cut ? 18 * wind : 1))];
  if (loosed) {
    const split = lerp3(second,end,0.43);
    m.cap(R,add(grip,[-9,-turn * 6,-2.8]),split,1.45,C.Oak);
    for (const d of [-1,1]) taper(m,R,split,add(split,[3+d,0.5,d*2.4]),1.17,0.31,C.Sap);
    return;
  }
  m.cap(R, add(grip, [-9, -turn * 6, -2.8]), end, 1.28, C.Sap);
  // 横木の遠い端から内側へ返る長い刃。
  let prev = end;
  for (let i = 1; i <= 10; i++) {
    const to = add(end, [Math.sin(i * 0.34) * 6.9 - i * 0.72, (Math.cos(i * 0.27) - 1) * 10, (cut ? -1.62 : -0.57) * i * (1 - tilt)]);
    m.cap(R, prev, to, 2.13 - i * 0.15, i < 5 ? C.Steel : C.Edge, true);
    prev = to;
  }
}

function keel(m: Model, p: Pose, f: number, loosed = false) {
  const { sink, act, leg, forward, glide, net, z, at, head, clasp } = keelRig(p, f);
  // 船を支える六人分の長い脚。左右と中央が交互に接地する。
  for (const side of [-1, 1]) for (let i = -1; i <= 1; i++) {
    const odd = side * (i ? 1 : -1), step = odd * Math.sin(leg + i * 0.3);
    const lift = p === 'walk' || glide ? Math.max(0, Math.cos(leg + i * 0.3) * odd) * 6.5 : p === 'rear' && i === -1 ? Math.max(0, act) * 8 : 0;
    const root = at(side * 9, i * 10, -2.36);
    const elbow: V3 = [side * (16 + 3.5 * sink), 15 * i + step * 3.3, z + 2 + lift * 0.5];
    const end: V3 = [side * (18 - i * i * 3 + sink * 4), i * 19 + step * (glide ? 9 : 6) - (glide ? 4 : 0), 1.5 + lift], q = limb(side, true);
    m.cap(q, root, elbow, 2.14, C.Turquoise);
    m.ell(q, elbow, 2.6, 3.1, 3, C.Marrow);
    taper(m, q, elbow, end, 2.65, 0.87, C.Bone);
    m.cap(q, end, add(end, [-side * 2.3, 2.5, -0.7]), 1.23, C.Pit);
    links(m, q, root, elbow, 5.21, C.Iron);
  }
  // 船縁、肋材を兼ねた人骨、左右不揃いの外板。
  for (let j = 0; j < 6; j++) {
    const v = j * 0.2;
    for (const d of [-1, 1]) {
      let prev = at(0, -23, 3.2 + v * 8);
      for (let i = -5; i <= 6; i++) {
        const y = i * 3.83;
        const u = Math.max(0, 1 - y * y / 555), end = at(d * u ** 0.66 * (13.4 - v * 4), y, u * -4.4 + 1 + v * 10.2);
        if (!(d === -1 && i === -2 && j > 3)) m.cap(B, prev, end, 1.72, j % 3 === 0 ? C.Oak : j === 5 ? C.Moss : C.Leather);
        if (!j && !(i % 2)) m.cap(E, end, at(0, y, 1.3), 1.41, C.Marrow);
        prev = end;
      }
    }
  }
  for (const k of [-3, -2, -1, 0, 1, 2, 3]) {
    const y = k * 5, w = 13 - Math.abs(k) * 1.44;
    m.cap(E, at(-w, y, 6), at(w, y, 6), 1.08, k % 2 ? C.Marrow : C.Sap);
    for (const d of [-1, 1]) m.cap(E, at(d * (w + 1), y, -4), at(d * w, y, 7.33), 0.98, C.Sap);
  }
  m.ell(B, at(0, -3, 5.7), 7.6, 12.4, 3.67, mottled(C.Moss, C.Rag));
  m.ell(H, head, 7.98, 6.8, 6, mottled(C.Turquoise, C.Moss));
  for (const d of [-1, 1]) {
    const open = loosed ? 4 : forward && act > 0 ? 7 : 2;
    const bottom = add(head, [d * (1.7 + open), 6, -5]);
    m.cap(H, add(head, [d * 5, -1, 1]), bottom, 2.71, C.Bone);
    if (loosed) taper(m,H,bottom,add(bottom,[d,1,-1.7]),2.04,1.23,C.Blood);
    else taper(m, H, bottom, add(bottom, [-d * open, 4, -5]), 2.52, 0.28, C.Wax);
    if (sink < 1) eye(m, head[0] + d * 4.55, head[1] + 4.33, head[2] + 3.36, d, C.Wisp);
    if (loosed) {
      const splinter = at(d * 14,9,-1);
      taper(m, E, at(d * 6,4,5),splinter,1.9,1.18,C.Sap);
      links(m, E, splinter, add(splinter,[d*2,2,-7]),0.5,C.Flax);
      continue;
    }
    const tip = at(d * (net ? 17 - act * 6 : 14), 17 + (net ? -act * 7 : 0), net ? act * 8 + 4 : -5);
    m.cap(d < 0 ? R : L, at(d * 6, 4, 5), tip, 1.76, C.Oak);
    for (const u of [-1, 0, 1]) links(m, E, at(d * 13, u * 5, 1), add(tip, [u, u, -1]), 6.88, C.Flax);
    links(m, E, tip, add(tip, [-d * 0.6, 0, -8]), 0.44, C.Turquoise);
  }
  if (loosed) m.ell(H,clasp,3.5,1.62,1.22,C.Pit);
  else buckle(m, H, clasp, 3.8);
  // 断ち切られた帆桁。帆は濡れて片側だけ垂れ下がる。
  const mast = at(-3 - sink * 11, -13, 25 - 12 * sink);
  m.cap(E, at(0, -6, 4), mast, 1.23, C.Oak);
  m.cap(E, add(mast, [-8, 2, -2]), add(mast, [9, -2, -0.3]), 0.97, C.Sap);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    taper(m, E, add(mast, [8.8 - 2.8 * i, -2 + 4 * t, -1 - t]),
      add(mast, [10 - 2.62 * i, -5 - 2 * Math.sin(leg + t), -4 - 9 * t - i % 2]), 2.2, 0.53, i === 2 ? C.Blood : C.Flax);
  }
  links(m, E, mast, at(5, 18, 6), 3, C.Marrow);
}

function kiln(m: Model, p: Pose, f: number, loosed = false) {
  const { fallK, w, q, throwFire, point, grate, clasp } = kilnRig(p, f);
  const fire = loosed ? C.Pit : p === 'down' ? C.Blood : C.Coal;
  for (const d of [-1, 1]) {
    const lift = p === 'walk' ? 2.4 * Math.max(0, d * Math.cos(w)) : 0;
    const foot: V3 = [d * 8, -2 + d * Math.sin(w) * 5 - fallK * 8, 2.6 + lift];
    bowleg(m, d, point(d * 5, 0, -1), point(d * 8.2, 3.2, -6.2), foot, 3.6, C.Iron, C.Grey);
  }
  // 陶管を積んだ炉。継ぎ目を跨がないように少しずつずらす。
  for (let j = 0; j < 10; j++) {
    const r = 9 + Math.sin(Math.PI * (j + 1) / 9) * 4.3, top = j * 3.9;
    m.disk(B, point(0, 0, top), [0, 0, 1], r, fallK > 0.5 ? 2 : 4.1, (x, y, z, u) => {
      if (j === 9) return u < 0.68 ? fire : C.Iron;
      if (u > 0.88 && (j === 1 || j === 5 || j === 8)) return C.Iron;
      const a = Math.atan2(y, x) * 1.67 + (j % 2) * 0.5;
      return a - Math.floor(a) < 0.095 ? C.Char : hsh(x, y, z) < 0.25 ? C.Leather : j < 3 ? C.Grey : C.Rust;
    });
  }
  for (const d of [-1, 1]) {
    const pound = d < 0 ? p === 'chop' : p === 'bash', fore = pound ? 4 - 9 * q : Math.sin(w) * d * 3;
    const height = Math.max(4.75, 6 + (pound ? 16 * (q + 0.22) : 0));
    const shoulder = point(d * 11, 0, 19.12), elbow: V3 = [d * 21, fore, height + 15 - fallK * 12], fist: V3 = [d * 21.5, 10 + fore, height];
    const a = limb(d);
    m.ell(a, shoulder, 6, 7.5, 7, C.Iron);
    m.cap(a, shoulder, elbow, 4.35, C.Grey);
    m.ell(a, elbow, 5.6, 6, 6.33, C.Steel);
    m.disk(a, add(elbow, [d * 5, 0, 0]), [1, 0, 0], 4.25, 2.2, (_x, _y, _z, r) => r < 0.6 ? C.Ochre : C.Char);
    m.cap(a, elbow, fist, 4.24, C.Iron);
    // 指は鉄の箍を打った三本の石柱。
    for (const i of [-1, 0, 1]) {
      const to = add(fist, [i * 3.8, 0, 0]);
      m.box(a, to[0] - 1.85, to[1] - 3.2, to[2] - 4.3, to[0] + 1.85, to[1] + 6, to[2] + 3,
        (x, y, z) => z > to[2] - 1 && z < to[2] + 1 ? C.Char : hsh(x, y, z) < 0.23 ? C.Marrow : C.Grey);
    }
    m.cap(E, point(d * 8, -8, 19), point(d * 11, -9, 40 + d * 3), 2.27, C.Iron);
    m.disk(E, point(d * 11, -9, 41 + d * 3), [0, 0, 1], 3.57, 2, (_x, _y, _z, r) => r < 0.58 ? fire : C.Steel);
    links(m, E, point(0, -11, 24), elbow, 7, C.Iron);
  }
  const jaw = point(0, 12.5, 13.2);
  m.ell(H, jaw, 8.4, 3, 8.82, C.Iron);
  m.disk(H, add(jaw, [0, 2.3, 0]), [0, 1, 0.16], 6.35, 2.12, (_x, _y, _z, r) => r > 0.84 ? C.Rust : fire);
  for (let i = -2; i <= 2; i++) {
    const x = i * 2.3;
    m.cap(H, add(jaw, [x, 3.4, -5]), add(jaw, [x, 3.1 - throwFire * 2, 6 + (throwFire < 0 ? 4 : 0)]), 0.82, C.Char, true);
  }
  // 背後の通風口は開いたまま。崩れると灰に埋まる。
  if (loosed) {
    m.ell(E,grate,6.37,2.05,6.46,C.Char);
    m.disk(E,clasp,[0,-1,0.33],5.1,1.7,() => C.Pit);
    for (const d of [-1,1]) {
      const hinge = add(grate,[4*d,-1,4.4]);
      m.cap(E,hinge,add(hinge,[d*4,-4,-4.4]),1.11,C.Rust);
      m.cap(E,add(grate,[3*d,-1,-4]),add(hinge,[d*3,-4,-6.4]),1.27,C.Iron);
    }
  } else {
    m.ell(E, grate, 5.72, 2.42, 5.29, C.Rust);
    m.disk(E, clasp, [0, -1, 0.33], 4.8, 1.89, (_x, _y, _z, r) => r > 0.87 ? C.Gilt : fire);
  }
  if (p === 'down') for (let i = 0; i < 22; i++) {
    const a = 2.47 * i, r = fallK * (6 + i % 6 * 4);
    m.ell(B, [Math.sin(a) * r, Math.cos(a) * r, 1], 2, 4, 1.85, i % 3 ? C.Rust : C.Char);
  }
}

function shrine(m: Model, p: Pose, f: number, loosed = false) {
  const { bowed, w, s, key, bend, swing, z, back, clasp } = prisonerRig(p, f);
  const head: V3 = [swing * 4, 9 + 10 * bowed + bend * 3, back + 1.3 - 3.66 * bend];
  for (const side of [-1, 1]) {
    const sink = p === 'kneel' ? Math.min(1, bend * (side < 0 ? 1.28 : 1)) : bend;
    const root: V3 = [side * 4, 0, z], knee: V3 = [side * 7, 3 + side * s * 3 + 5 * sink, z * 0.54 * (1 - sink) + 3.1 * sink];
    const foot: V3 = [side * 7, side * s * 7 - bowed * 18 - 2.8 * sink, 2 + (p === 'walk' ? Math.max(0, side * Math.cos(w)) * 4 : 0)];
    bowleg(m, side, root, knee, foot, 2.74, C.Marrow, C.Iron);
    m.ell(limb(side, true), knee, 3.71, 3.8, 4, C.Steel);
    m.cap(B, root, [side * 8, 0, back], 3.83, C.Char);
    links(m, E, add(foot, [0, 0, 1.9]), [side * 12.3, -9.4 - bowed * 7, 1], 1.46);
  }
  m.cap(B, [0, 1, z], [0, 0, back], 7.21, mottled(C.Pilgrim, C.Blood));
  for (let i = 0; i < 19; i++) {
    const a = i * 0.33, x = Math.sin(a), y = Math.cos(a);
    const hem: V3 = [12 * x + swing * 4, 8 * y + s, Math.max(0.5, z - 15 - i % 4)];
    m.cap(B, [8 * x, 6.5 * y, z + 4], hem, 2.32, i % 3 === 0 ? C.Leather : C.Pilgrim);
    m.ell(B, hem, 2.41, 2.44, 1.4, C.Ochre);
  }
  // 背に負った聖堂は落下すると左側から割れる。
  for (const d of [-1, 1]) {
    const a = d * 8 - bowed * 7, z1 = back + 3, peak = z1 + 18 * (1 - bowed * 0.77);
    if (loosed && d > 0) {
      m.box(E,a-6,-12,z1-10,a+7,-2,z1-6,C.Grey);
      for (let i=-1; i<=1; i++) {
        const y = -6+i*4;
        taper(m,E,[a-4,y,z1-8],[a+9,y,z1+i*3],2.44,0.44,i ? C.Sap : C.Marrow);
      }
      links(m,E,[a+4,-11,z1-6],[a+7,-12,z1-18],0.73,C.Gilt);
    } else {
      m.box(E, a - 7.9, -13, z1 - 11, a + 7.92, -2, peak, (x, y, h) => {
        const u = Math.abs(x - a), slit = Math.abs(u - 3.4);
        if (u > 8 - bowed * 2) return 0;
        if (h > peak - 7.5) return u > (peak - h) * 1.12 ? 0 : h > peak - 6 ? C.Turquoise : C.Gilt;
        if (u < 1.18 || u > 6.6 || h < z1 - 8.6 || h > peak - 9) return hsh(x, y, h) > 0.89 ? C.Ochre : C.Gilt;
        if (slit < 1.38 && h > z1 - 5 && h < peak - 10 - slit) {
          if (y < -10.7 || y > -3.76) return 0;
          return p === 'down' || h < peak - 13 || hsh(x, y, h) < 0.22 ? C.Pit : C.Wick;
        }
        return C.Sap;
      });
      for (const u of [-1, 1]) {
        m.cap(E, [a + u * 6.8, -13.24, z1 - 7], [a + u * 6.8, -13.24, peak - 8], 0.95, C.Oak);
        m.cap(E, [a + u * 6.8, -1.9, z1 - 7], [a + u * 6.8, -1.9, peak - 8], 0.83, C.Flax);
        for (const h of [z1 - 7, peak - 8]) {
          m.cap(E, [a - 7.6, -13, h], [a + 7.6, -13, h], 0.88, C.Marrow);
          m.cap(E, [a + u * 7.8, -12.6, h], [a + u * 7.8, -1, h], 0.87, C.Oak);
        }
      }
      if (bowed < 0.6) {
        m.disk(E, [a + d * 8, -7.3, z1 + 1], [1, 0, 0], 4.7, 1.4, (_x, _y, _z, u) => u > 0.8 || u < 0.24 ? C.Wax : C.Blood);
        m.cap(E, [a, -7, peak - 2], [a, -7, peak + 5], 0.92, C.Wax);
        m.cap(E, [a - 2.36, -7, peak + 2], [a + 2.36, -7, peak + 2], 0.91, C.Gilt);
      }
    }
    m.cap(B, [a, -9, z1 - 6], [d * 7, 4, z + 1], 1.7, C.Leather);
    const shoulder: V3 = [d * 10 + swing * 3, 2 - d * swing * 4, back - 3];
    const hand: V3 = key ? grip(key, d) : [d * 8 + swing * 9, 12 + d * swing * 6, z + 2.1];
    const elbow: V3 = key ? [d * 12 + swing * 9, hand[1] * 0.46, (hand[2] + back) * 0.5 - 6.4]
      : [d * 14.4, 5 + swing * d * 7, z + 5];
    m.ell(limb(d), shoulder, 5.3, 6.5, 5.23, C.Steel);
    m.cap(limb(d), shoulder, elbow, 3.16, C.Iron);
    m.cap(limb(d), elbow, hand, 2.3, C.Bone);
    m.ell(limb(d), hand, 3.14, 2.68, 3, C.Steel);
    if (d > 0 && loosed) {
      links(m, L, elbow, add(elbow,[2,-2,-6.2]),0.83);
    } else if (d > 0) {
      links(m, L, elbow, clasp, 1.04);
      buckle(m, L, clasp, 2.91);
    }
    // 振り出した香炉は描画時に両の拳とつなぐ。
    if (key) continue;
    const weight: V3 = [swing * 23, 17 - Math.abs(swing) * 10, Math.max(4, z - 13 + Math.abs(swing) * 10)];
    links(m, R, hand, weight, 2.43, C.Ochre);
    if (d === 1) {
      m.ell(R, weight, 5.44, 5.92, 6.8, (x, y, h) => Math.abs(h - weight[2]) > 3 || Math.cos((x + y) * 2) > 0.4 ? C.Gilt : p === 'down' ? C.Char : C.Wick);
      m.disk(R, weight, [0, 0, 1], 6.17, 1.26, () => C.Iron);
    }
  }
  m.cap(H, [0, 0, back], head, 4, C.Bone);
  m.ell(H, head, 4.93, 5.62, 6.55, C.Char);
  m.ell(H, add(head, [0, 3.2, -1.4]), 4.41, 3.19, 6.3, (x, _y, h) => Math.abs(x - head[0]) < 0.88 ? C.Gilt : Math.abs(h - head[2]) < 1.23 ? C.Pit : C.Marrow);
  if (bowed < 1) for (const d of [-1, 1]) m.feature(add(head, [d * 1.9, 6.14, 0]), [0, 1, 0.3], C.Wick);
}

const ship = tall(32, 56, ['chain', 'grab', 'rear'], keel);
ship.n.run = 7;
// 助走の接地で後ろの足先だけ船尾より深く引く。
ship.span = { run: 33 };

const prisoner = tall(32, 75, [], shrine);
for (const [pose, keys] of Object.entries(GRIPS)) prisoner.n[pose as Pose] = keys.length;

export const COLOSSI: Record<string, BossArt> = {
  harrow: tall(35, 62, ['sweep', 'chop', 'stomp'], harrow),
  keel: ship,
  kiln: tall(32, 64, ['chop', 'bash', 'spill'], kiln),
  shrinebearer: prisoner,
};

// 同じ歩幅・骨組みのまま、切った物は構え直しても骸になっても戻らない。
for (const [id, make] of Object.entries({ harrow, keel, kiln, shrinebearer: shrine })) {
  COLOSSI[id + ':loose'] = { ...COLOSSI[id], make: (m,p,f) => make(m,p,f,true) };
}
