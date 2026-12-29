// 生前の仕事の道具を残したまま、列を離れた死者。
import { add, hsh, type Model, type V3 } from './kit';
import { Body, rig, stride, reel, type Rig, type BossArt } from './boss/body';
import { animal, action, beat, B, H, E, R, L, links, buckle, mottled, taper, Dye as C, type Motion, type Pose } from './wildkit';

function stand(p: Pose, f: number, o: Partial<Rig>): Rig {
  if (p === 'stagger') return reel(f);
  if (p === 'down') return rig({ handR: [-10, 1, 13], handL: [9, 2, 20], footL: [5, 1, 0], footR: [-4, 0, 0] });
  const g = rig(o);
  if (p === 'walk') stride(g, f, 4.2, 1.86);
  return g;
}
function worker(m: Model, g: Rig, coat: C, belt: C, low: C, wide: number, hem: number) {
  const b = new Body(m, g, { hip: 14, waist: 17, sho: 24, head: 27.7, wide });
  b.legs({ thigh: 1.95, shin: 1.5, mat: C.Char, low, boot: C.Leather, foot: 1.85 });
  b.barrel(hem, 15, (t) => [wide * (1.1 - 0.32 * t), 4.5 - t], (x, y, z) => z < hem + hsh(x, y, 0) * 1.85 ? 0 : x < -2 && y > 2.5 ? low : coat);
  b.barrel(13.4, 25, (t) => [wide * (0.74 + 0.26 * t), 3.45 + 0.6 * t], (x, y, z) => Math.abs(x + z * 0.79 - 15.6) < 0.96 ? belt : hsh(x, y, z) < 0.14 ? low : coat);
  b.barrel(13.2, 15, () => [wide * 0.92, 4.1], belt);
  b.tcap([0, 0, 24], [0, 0, 27], 2.45, C.Marrow);
  return b;
}
function skull(b: Body, p: Pose, jaw: C) {
  b.hball([0, 0.35, 27.9], 3.21, 3.15, 3.68, C.Marrow);
  b.hball([0, 2.32, 26.2], 2.2, 1.3, 2.08, (x, _y, z) => z > 25.8 && z < 26.5 && Math.abs(x) < 1.6 ? C.Pit : jaw);
  b.hball([0, 2.9, 28.22], 2.4, 0.85, 1.05, C.Pit);
  if (p !== 'down') b.eyes(1.37, 3.62, 28.26, C.Eye);
}
function arms(b: Body, coat: C, guard: C, hand = C.Marrow) {
  for (const d of [-1, 1] as const) b.arm(d, { up: 1.85, fore: 1.64, mat: coat, low: guard, hand, out: 1.46 });
}
function upright(half: number, height: number, attacks: Motion[], make: BossArt['make']): BossArt {
  return { ...animal(1.13, half, height, attacks, make), laid: 20 };
}

export const STRAYS: Record<string, BossArt> = {
  gleaner: upright(24, 39, ['grab', 'sweep'], (m, p, f) => {
    const s = Math.sin(beat(p, f)), cut = p === 'sweep', reach = p === 'grab', q = action(p, f);
    const g = stand(p, f, {
      drop: 2.2 + Math.max(0, -q), lean: reach ? 0.67 - q * 0.4 : 0.58, twist: cut ? -q * 0.93 : -s * 0.17,
      handR: cut ? [-2 - q * 10, 8 - q * 6, 14] : [-6 + s, reach ? 8 - q * 6 : 5, 12 - s * 2],
      handL: [6.7, 5 - s * 2, 15 + s + q * 3], nod: 0.09,
    });
    const b = worker(m, g, C.Rag, C.Oak, C.Skin, 5.34, 8.7);
    arms(b, C.Rag, C.Skin); skull(b, p, C.Skin);
    // 一方だけ縁が千切れた麦藁帽。背負う穂束には人骨が混ざる。
    b.hball([0, -0.1, 30.8], 4.6, 4.3, 2.7, C.Ochre);
    b.head([-7, -7, 28.4], [7, 7, 31], (x, y, z) => Math.hypot(x, y) < 7 - hsh(x, y, 0) && z > 28.76 - x * 0.13 && z < 30 - x * 0.13 && !(x < -4 && y > 1.4) ? C.Flax : 0);
    for (let i = -4; i <= 4; i++) b.tcap([i * 0.78, -5.3, 9.4], [i * 1.4 + 2.1, -7.6, 27 + Math.abs(i % 3) * 1.33], 0.84, i === 2 ? C.Wax : i % 2 ? C.Ochre : C.Straw, E);
    b.tcap([-4.3, -6.7, 15], [4.7, -6.8, 15.3], 0.96, C.Leather, E);
    const a = g.handR, tip = add(a, [cut ? -q * 4 : -0.5, 6, 3]);
    m.cap(R, add(a, [0, -2, -1]), tip, 0.84, C.Oak, true);
    let prev = tip;
    for (let i = 1; i <= 7; i++) {
      const end = add(tip, [3.7 - Math.cos(i * 0.47) * 3.7, Math.sin(i * 0.47) * 4.4, 0.35 * i]);
      m.cap(R, prev, end, 1.34 - 0.12 * i, i < 4 ? C.Steel : C.Edge, true); prev = end;
    }
  }),
  pavise: upright(24, 39, [['attack', 5], 'kneel'], (m, p, f) => {
    const reload = p === 'kneel', aim = p === 'attack', s = Math.sin(beat(p, f));
    const pull = reload ? [0,0.39,0.74,1][f] : 0;
    const g = stand(p, f, {
      drop: reload ? 6.8 - 2.5 * pull : aim ? [2.3, 1.5, 1.1, 1.6, 3.1][f] : 0.42,
      lean: reload ? 0.45 - 0.3 * pull : aim ? [0.05, 0.12, 0.23, -0.08, 0.03][f] : 0.07, kneel: reload,
      handR: aim ? [[-7.2, -6, -5, -6, -7][f], [2.6, 4.1, 5.4, 2.1, 4.5][f], [18, 22, 25, 24, 20][f]]
        : [-5, reload ? 6.2 : 4.2, reload ? 12 + 4 * pull : 18 + s],
      handL: reload ? [-2+1.8*Math.cos(f*2), 8-pull*2, 11+5*pull+2*Math.sin(2*f)] : [3,6.5,17.5],
      twist: reload ? Math.sin(f * 2) * 0.18 : aim ? [-0.36, -0.16, 0.04, -0.21, -0.35][f] : 0,
      nod: reload ? 0.52 - 0.36 * pull : aim ? [0.24, 0.12, 0.04, -0.24, 0.16][f] : -0.1,
    });
    const b = worker(m, g, C.Iron, C.Leather, C.Grey, 6.54, 10);
    arms(b, C.Steel, C.Iron, C.Leather); skull(b, p, C.Iron);
    b.hball([0, 0, 30.5], 4, 3.7, 2.9, C.Steel);
    b.hball([0, 0, 29.7], 5.44, 5.22, 1.05, C.Edge);
    const x = reload ? 9 : aim ? 3.4 : 6, y = aim ? 9 : 6.7, z = aim || reload ? 1.3 : 3.5 + s;
    // 板を地面に突き立て、欠き取った左上の窓から狙う。
    m.fill(L, [x - 7.2, y - 2.5, z], [x + 7.2, y + 1.8, z + 24], (a, b0, c) => {
      const u = Math.abs(a - x), h = c - z;
      if (b0 < y - 0.7 - u * 0.19 || b0 > y + 1.32 - u * 0.19 || h < u * 0.49 || h > 24 - u * 0.27 || a < x - 2 && h > 18) return 0;
      if (u > 6 || h < 1.33 + u * 0.49 || h > 22.7 - u * 0.27 || h > 3 && h < 4.4) return C.Iron;
      return u < 1.13 || Math.abs(h - 14) < 1.16 ? C.Wax : u > 4 ? C.Leather : C.Blood;
    });
    buckle(m, L, [x, y + 1.2, z + 14], 2);
    const axis = g.handR, end = add(axis, [0, reload ? 6 + 2 * pull : 9.2, reload ? -8.6 + pull * 7.7 : aim ? [8.8, 4.5, 0.46, 3.1, -3.7][f] : 6.4]);
    if (reload) {
      const hub=add(axis,[2,0,0]);
      m.cap(R,axis,hub,1.68,C.Iron);
      m.cap(R,hub,g.handL,0.85,C.Edge,true);
    }
    m.cap(R, add(axis, [0, -4.7, -0.5]), end, 1.21, C.Sap);
    for (const side of [-1, 1]) {
      const edge = add(end, [side * 6.8, -2.45, -0.55]);
      m.cap(R, end, edge, 0.94, C.Iron);
      const hook:V3=reload ? [axis[0],end[1]+(axis[1]-end[1])*pull,end[2]+(axis[2]-end[2])*pull] : aim && f < 3 ? axis : end;
      m.cap(R, edge, hook, 0.48, C.Wax, true);
    }
    if (aim && f < 3) {
      const point = add(end, [0, 3, 1.6 + (end[2] - axis[2]) * 0.28]);
      m.cap(R, add(axis, [0, 0, 1.6]), point, 0.65, C.Wax, true);
      taper(m, R, point, add(point, [0, 2.4, 0.5]), 1.56, 0.23, C.Edge);
    }
  }),
  coal: upright(25, 43, ['heave', 'bash'], (m, p, f) => {
    const s = Math.sin(beat(p, f)), q = action(p, f);
    const g = stand(p, f, { lean: 0.37 - q * 0.3, drop: 1.7 + Math.abs(q), handR: [-7.3, 3.3 + s, 15 + 3 * q], handL: [2, 9 - q * 5, 16 + q * 5] });
    const b = worker(m, g, C.Char, C.Rust, C.Grey, 6.24, 8.7);
    arms(b, C.Grey, C.Rust); skull(b, p, C.Char);
    b.hball([0, -0.5, 29.7], 3.83, 3.46, 2.45, C.Rag);
    b.hcap([-4, 0, 28], [4, 0, 28], 0.76, C.Rust);
    // 背中の籠を傾けると、隙間から火の粉が漏れる。
    const c = b.T([0, -7, 23]);
    m.ell(E, c, 6.5, 5.3, 8, (x, y, z) => z > c[2] + 3 ? (hsh(x, y, z) > 0.58 && p !== 'down' ? C.Coal : C.Blood) : Math.floor(z) % 4 ? C.Leather : C.Iron);
    for (let i = -2; i <= 2; i++) m.cap(E, add(c, [i * 2.4, -3.6, -4]), add(c, [i * 2.46, -3.7, 6]), 0.57, C.Oak, true);
    const end = add(g.handL, [5, 7, p === 'bash' ? -2 + q * 6 : -10 * q]);
    m.cap(R, g.handR, end, 1, C.Sap);
    m.ell(R, end, 3.22, 3.6, 1.24, C.Steel);
    if (p === 'heave' && f < 2) m.ell(R, add(end, [0, 0, 1.4]), 2.7, 2.52, 1.77, mottled(C.Coal, C.Wound));
  }),
  climber: upright(26, 43, ['chain', 'chop'], (m, p, f) => {
    const sling = p === 'chain', q = action(p, f), s = Math.sin(beat(p, f));
    const g = stand(p, f, { lean: 0.27 - 0.35 * q, twist: 0.28 + q * (sling ? 0.64 : -0.64),
      footL: [4.1, 4 - q * 2, 0], footR: [-3, -2.4, 0], drop: 1.5 + Math.abs(q),
      handR: [-7 + q * 2, 4 - q * 5, 17 + (sling ? 0 : 10 * q) + s * 2],
      handL: [7 + q * 2, 3 - (sling ? q * 9 : 0), 16 + (sling ? 6 * q : 0) - s],
    });
    const b = worker(m, g, C.Leather, C.Iron, C.Oak, 6, 10.75);
    arms(b, C.Iron, C.Marrow); skull(b, p, C.Bone);
    b.hball([0, 0, 30.1], 3.95, 4, 2.7, C.Rust);
    b.hball([0, 0, 29.2], 4.7, 4.65, 1.16, C.Iron);
    b.hball([0, 3.9, 30.2], 1.35, 0.9, 1.36, p === 'down' ? C.Grey : C.Wick);
    for (let i = 0; i < 3; i++) {
      const y = -4 - i;
      m.disk(E, b.T([0, y, 19]), [0, -1, 0.22], 6.45, 1.32,
        (_x, _y, _z, r) => r < 0.2 || r > 0.8 ? C.Steel : r * 12 % 2 < 1 ? C.Iron : C.Grey);
    }
    const handle = g.handR, tip = add(handle, [-1.42, p === 'chop' ? 4.3 - 6 * q : -2.8, p === 'chop' ? 6 + 6 * q : 10]);
    m.cap(R, add(handle, [0.93, -1.6, -4]), tip, 0.91, C.Oak, true);
    for (const side of [-1, 1]) taper(m, R, tip, add(tip, [0.35, side * 6.4, -2.4]), 2, 0.45, C.Steel);
    const line = g.handL, hook = add(line, [sling && f === 2 ? 0 : 3.6, sling && f === 2 ? 9.7 : 1.5, sling && f < 2 ? 6 : -5]);
    links(m, L, b.T([4.2, -4.4, 18]), line, 4);
    links(m, L, line, hook, sling ? 0 : 1);
    taper(m, L, hook, add(hook, [-3.4, 1, 2.88]), 1.62, 0.42, C.Edge);
  }),
  penitent: upright(27, 43, [['kneel', 7], ['chain', 7]], (m, p, f) => {
    const low = p === 'kneel', swing = p === 'chain';
    const fist: V3 = swing ? [
      [-8, -11, -10, -8, -4, -7, -8][f], [2, -3, -6, 5, 13, 8, 5][f], [16, 21, 28, 30, 16, 11, 14][f],
    ] : [-6.6, 4.4, 16];
    // 石板を開く前に鎖を掌に巻き、胸金を繰り返し地に押し当てる。
    const hold = low ? [14, 19, 12, 6, 7.4, 11, 13][f] : 0;
    const g = stand(p, f, {
      lean: low ? [0.14, 0.11, 0.35, 0.62, 0.59, 0.46, 0.29][f] :
        swing ? [0.1, 0.01, -0.23, -0.13, 0.43, 0.52, 0.28][f] : 0.12,
      twist: swing ? [-0.07, -0.44, -0.74, -0.23, 0.52, 0.38, 0.17][f] : 0,
      kneel: low && f > 0, drop: low ? [3, 5.1, 6, 7.3, 6.9, 6.6, 6.2][f] :
        swing ? [0.9, 1.5, 1.2, 0.4, 2.8, 3.1, 1.4][f] : 0.46,
      nod: low ? [0.11, -0.08, 0.19, 0.62, 0.48, 0.28, 0.07][f] : 0.04,
      handR: low ? [f === 0 ? -5.7 : -2.3, 9, hold] : fist,
      handL: low ? [1.7, 9, hold] : swing ? [8, 2 - (f - 3) * 2.4, 16] : [4.5, 4.4, 19],
    });
    const b = worker(m, g, C.Pilgrim, C.Gilt, C.Iron, 6.8, low ? 5.8 : 4.5);
    arms(b, C.Pilgrim, C.Iron, C.Steel);
    // 細長い鉄の仮面。膝をつくと背の二枚の石板が開く。
    b.head([-5, -5, 23.6], [5, 5, 39], (x, y, z) => {
      const r = Math.min(4.44, (39 - z) * 0.45);
      return Math.hypot(x, y - 0.18) < r ? Math.abs(x) < 0.65 && y > 0 ? C.Gilt : z < 26.2 ? C.Iron : z < 29 && z > 27.65 && y > 2 ? C.Pit : C.Steel : 0;
    });
    if (p !== 'down') b.eyes(1.36, 4.17, 28.25, C.Wick);
    for (const side of [-1, 1]) {
      const a = b.T([side * 3.6, -4.9, 17]), top = add(a, [side * (low ? [1.2, 2.9, 6, 12.8, 11, 9.9, 8.7][f] : 1.2), -2, low ? [12, 12, 11, 7.1, 8.7, 9.4, 10.7][f] : 12]);
      for (let i = -2; i <= 2; i++) {
        m.cap(E, add(a, [i, 0, -1.8]), add(top, [i, 0, 0]), 1.16, Math.abs(i) === 2 ? C.Gilt : C.Marrow);
      }
      if (low && f >= 3) m.cap(E, add(a, [0, -1, 0]), add(top, [0, -1, 0]), 0.71, C.Wick);
    }
    // 振り切った二コマは鎖と錘を射程いっぱいに別描きする。
    if (swing && (f === 4 || f === 5)) return;
    const end: V3 = low ? [
      [-11, -7, -5, -7, -9, -8, -6][f], [6, 9, 12, 14, 12, 9, 9][f], Math.max(2.7, hold - 8),
    ] : swing ? [
      [-11, -15, -15, -11, 0, 0, -9][f], [8, -12, -17, -3, 0, 0, 15][f], [8, 17, 30, 38, 0, 0, 5][f],
    ] : add(g.handR, [-2.3, 1.6, -8]);
    links(m, R, g.handR, end, low ? 2 : swing && f < 4 ? 0.7 : 1.6, C.Gilt);
    m.ell(R, end, 2.33, 2.66, 2.84, C.Iron);
    m.disk(R, end, [0, 0, 1], 2.87, 1.3, () => C.Gilt);
    if (low) buckle(m, L, [0, 9.83, hold - 1.6], 3.13);
  }),
  organ: animal(1.12, 23, 49, [['call', 10]], (m, p, f) => {
    const s = Math.sin(beat(p, f)), dead = p === 'down', sounding = p === 'call', c = dead ? 1 : p === 'stagger' ? (f ? 6.4 : 10) : 12 + s;
    // 一列につき吸気と排気。体の右（立体の X 負側）から鳴らす時は 2→3 から始める。
    const actionPipe = sounding && f >= 2 && f <= 7;
    const bank = actionPipe ? Math.floor(f / 2) - 2 : 0;
    const stroke = actionPipe && f % 2 === 1;
    // 二組の脚で運ぶ。音を溜めると腹の蛇腹が開く。
    for (const d of [-1, 1]) for (const side of [-1, 1]) {
      const x = side * 6.6, q = d * side * s, y = d * 3.4;
      const hip: V3 = [x, y, c], knee: V3 = [x + 0.62 * side, y + q * 2 + 1.7, c * 0.5], foot: V3 = [x, y + q * 4, dead ? 0.8 : 1.1 + Math.max(0, -q) * 1.44];
      m.cap(B, hip, knee, 1.96, C.Pilgrim); m.cap(B, knee, foot, 1.36, C.Bone);
      m.ell(B, foot, 1.81, 2.22, 1.42, C.Iron);
    }
    const h = c + (dead ? 3.4 : p === 'stagger' ? (f ? 4.2 : 8) : sounding ? [8.7, 11.3, 13, 7.7, 11.6, 5.3, 13, 7.7, 4.3, 6.2][f] : 7.62);
    m.box(B, -9.8, -4.8, c, 9.8, 4.8, h, (_x, _y, z) => Math.floor(z - c) % 2 ? C.Leather : C.Blood);
    for (const z of [c, h]) m.box(E, -10.4, -5.3, z - 1, 10.4, 5.3, z + 1.2, (x, y) => Math.abs(x) > 9 || y > 4 ? C.Gilt : C.Oak);
    for (let i = -4; i <= 4; i++) {
      const x = i * 2.12, y = (i % 2) * 1.62, vent = actionPipe && Math.round(i / 3) === bank;
      const tip: V3 = dead ? [x * 1.51, 12 + y, 1.83] : [
        x * 1.28 + (p === 'stagger' ? (f ? 4 : -3) : vent ? bank * 3 : 0),
        y + (vent ? stroke ? 9.7 : 4.1 : p === 'stagger' ? (f ? 8 : -3) : 1.7),
        h + 20 - Math.abs(i) * 2.5 + 1.6 * (i % 2) + (vent ? stroke ? 1 : 3 : 0),
      ];
      m.cap(E, [x, y, h], tip, 1.57, i % 2 ? C.Steel : C.Gilt);
      m.disk(E, tip, [0, 0.33, 1], 2.21, 1.3, (_x, _y, _z, r) => r > 0.61 ? C.Wax : vent ? stroke ? C.Coal : C.Wick : C.Pit);
      if (vent) m.cap(E, [x, y + 1, h + 2], add(tip, [0, 1.35, -0.9]), 0.67, stroke ? C.Wax : C.Wick, true);
      if (i % 2) m.cap(L, [x, 4.36, h], [x, 7.62, h - (vent && stroke ? 4.5 : 1)], 0.98, C.Wax);
    }
    if (!dead) {
      m.ell(H, [0, 5.13, c + 3.78], 3.26, 3.28, 4.73, C.Wax);
      m.ell(H, [0, 8.05, c + 2.78], 1.25, 0.87, sounding ? stroke ? 3.4 : 1.55 : 0.82, C.Pit);
      for (const k of [-1, 1]) m.feature([k * 1.32, 7.94, c + 5.45], [0, 1, 0.21], C.Eye);
    }
  }),
};
