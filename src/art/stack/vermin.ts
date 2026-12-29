// 屍肉を奪うもの、水辺のもの、高地のもの。身を縮めてから伸びる長さを部位ごとに変える。
import { add, lerp3, type V3 } from './kit';
import type { BossArt } from './boss/body';
import { animal, action, beat, B, E, H, L, R, limb, links, eye, mottled, taper, Dye as C } from './wildkit';

export const VERMIN: Record<string, BossArt> = {
  rat: animal(1.05, 18, 14, ['attack', 'crouch'], (m, p, f) => {
    const s = Math.sin(beat(p, f)), wind = action(p, f), dead = p === 'down', hurt = p === 'stagger';
    const spine = dead ? 1 : hurt ? (f ? 3 : 5) : 3.5 + Math.abs(s) + wind;
    const fur = mottled(C.Mange, C.Hide, 0.34);
    m.ell(B, [0, -2, spine], 3.5, 5, dead ? 1.3 : 3.6, fur);
    m.ell(B, [0, 1, spine + 0.2], 2.6, 4.4, dead ? 1 : 2.6, fur);
    const y = p === 'crouch' ? 6 + f * 0.6 : hurt ? (f ? 6 : 3.7) : 5 - wind * 2.4;
    const z = dead ? 1.2 : hurt ? (f ? 2.52 : 8.4) : p === 'crouch' ? (f % 2 ? 2 : 3) : 3.8 + wind * 1.4;
    m.ell(H, [0, y, z], 2.55, 3.4, 2.5, C.Hide);
    m.ell(H, [0, y + 2.8, z - 0.8], 1.6, 1.75, 1, C.Marrow);
    m.ell(H, [0, y + 4.1, z - 0.52], 0.83, 1, 0.75, C.Wound);
    for (const d of [-1, 1]) {
      const a = limb(d, true);
      m.ell(a, [d * 2.5, -3 - s * 1.7, spine * 0.66], 1.65, 2, 2, C.Mange);
      m.cap(a, [d * 2.3, -4, spine / 2], [d * 3, -1 - s * 2, 0.5], 0.82, C.Wound, true);
      const paw: V3 = hurt ? (f ? [d * 4.6, 5, 0.6] : [d * 3.6, 4.3, 3.8]) : [d * 2.6, 4.1 + s * 2 - wind, 0.6];
      m.cap(limb(d), [d * 1.5, 2, spine], paw, 0.75, C.Wound, true);
      m.ell(H, [d * 2, y - 0.8, z + 1.63], 1.28, 0.9, 1.58, C.Blood);
      if (!dead) {
        eye(m, d * 1.6, y + 1.4, z + 0.5, d);
        m.cap(H, [0, y + 3.2, z - 0.84], [d * 0.54, y + 3.5, z - (wind < 0 ? 2.6 : 1.6)], 0.43, C.Wax, true);
      }
    }
    let prev: V3 = [0, -5.7, spine];
    for (let i = 1; i < 7; i++) {
      const next: V3 = [Math.sin(i * 0.86 + s + (hurt ? 1.8 : 0)) * i * 0.57, -5 - i * 1.75, Math.max(0.55, spine - i * (hurt && !f ? -0.63 : 0.89))];
      m.cap(E, prev, next, 1.1 - i * 0.095, C.Wound, true); prev = next;
    }
  }),
  leech: animal(1, 14, 14, ['attack', 'grab'], (m, p, f) => {
    const c = Math.cos(beat(p, f)), high = p === 'grab' ? 8 : p === 'stagger' ? 5 : 0;
    const arch = p === 'down' ? -1.8 : p === 'attack' ? action(p, f) * 4 : 1 + c;
    let head: V3 = [0, -6, 2.5];
    for (let i = 0; i < 10; i++) {
      const t = i / 9, apex = Math.sin(t * Math.PI), z = p === 'down' ? 0.7 : 2.6 + apex * (arch + 1.6) + t * t * high;
      head = [Math.sin(t * 5 + f * 0.7) * (p === 'down' ? 3 : 1.2), -6 + t * (13 - 1.3 * arch - high * 0.44), z];
      m.ell(B, head, 2.2 + apex * 1.1, 2, p === 'down' ? 0.88 : 2.25 + apex * 0.72, i % 2 ? C.Turquoise : C.Moss);
      if (i % 2 && i < 8) m.ell(B, add(head, [0, 0, 2]), 1.75, 1.1, 0.94, C.Bladder);
    }
    m.disk(H, head, [0, 1, 0.54], p === 'grab' || p === 'attack' && f === 2 ? 3.6 : 2.6, 1.7,
      (x, _y, z, r) => r > 0.7 ? C.Wound : r > 0.46 && Math.sin(Math.atan2(x, z - head[2]) * 7) > 0 ? C.Wax : C.Pit);
  }),
  stilt: animal(1.22, 27, 48, ['attack', ['stagger', 3]], (m, p, f) => {
    const s = Math.sin(beat(p, f)), c = Math.cos(beat(p, f)), dead = p === 'down', hurt = p === 'stagger';
    const lunge = p === 'attack' && f >= 2, body = dead ? 3 : hurt ? [18.6, 14, 10][f] : lunge ? 17 : 21 + Math.abs(c) * 1.2;
    for (const d of [-1, 1]) {
      const q = limb(d, true), thigh: V3 = [2 * d, 0, body], hock: V3 = hurt && f === 2 ? [5 * d, -8, d === 1 ? 2.7 : 4.9] : [3 * d, -6 - d * s * 2, body * 0.57];
      const foot: V3 = [d * (dead ? 6 : 3.3), dead ? 10 : 2.8 + d * s * 6.2, 0.72 + (p === 'walk' ? Math.max(0, c * d) * 4 : 0)];
      m.cap(q, thigh, hock, 1.1, C.Marrow); m.ell(q, hock, 1.34, 1.41, 1.44, C.Blood);
      m.cap(q, hock, foot, 0.8, C.Marrow, true);
      for (let i = -1; i <= 1; i++) m.cap(q, foot, add(foot, [i * 1.78, 3.9 - Math.abs(i), -0.4]), 0.61, C.Bone, true);
    }
    m.ell(B, [0, -1, body], 4.7, 7.3, 4.2, mottled(C.Grey, C.Bone));
    for (const d of [-1, 1]) for (let i = 0; i < 5; i++) {
      const spread = lunge ? 1.5 : hurt ? [1.86, 1.39, 0.78][f] : 0.36;
      taper(m, limb(d), [d * 3, 3, body + 1], [d * (4 + (5 - i) * spread), -4 - i * 2, body + 1 - i * 0.52 + (lunge ? 3 : 0)], 2.5, 0.4, i % 2 ? C.Steel : C.Iron);
    }
    const neck: V3 = dead ? [-3, 7, 1.9] : hurt && f ? [1, f === 2 ? 8 : 6, body + (f === 2 ? 2 : 5)] : lunge ? [0, 10, body - 4] : [0, 1, body + 7];
    const skull: V3 = dead ? [-7, 9, 2] : hurt && f ? (f === 2 ? [0, 11, 6.5] : [0, 8, 20]) : lunge ? [0, 15, 8 + (f - 2) * 5] : [0, hurt ? -3 : 6, body + 13 + action(p, f) * 4];
    m.cap(B, [0, 4, body], neck, 1.9, C.Bone); m.cap(H, neck, skull, 1.63, C.Marrow);
    m.ell(H, skull, 2.55, 3.45, 2.7, C.Wax);
    taper(m, H, add(skull, [0, 2, 0]), add(skull, [0, 11.5, lunge ? -7 : -3]), 1.9, 0.33, C.Ochre);
    for (const d of [-1, 1]) {
      m.cap(H, add(skull, [1.5 * d, -1, 1]), add(skull, [d * 2.6, -8, 2 - c]), 0.77, C.Char, true);
      if (!dead) eye(m, d * 1.67, skull[1] + 1.4, skull[2] + 0.2, d, C.Wisp);
    }
  }),
  boglight: animal(1.15, 16, 23, ['call'], (m, p, f) => {
    // 濡れ布の切れ端を引く手提げ灯。脚はなく、消えた灯には皿と輪しか残らない。
    const dead = p === 'down', flare = p === 'call' && f < 3, z = dead ? 1.4 : 7 + Math.sin(beat(p, f)) * 1.5;
    m.disk(B, [0, 0, z], [0, 0, 1], 5.4, 2, (_x, _y, _z, r) => r > 0.7 ? C.Gilt : C.Turquoise);
    if (!dead) {
      for (const d of [-1, 1]) {
        m.cap(E, [d * 4, 0, z], [d * 2, 0, z + 9], 0.6, C.Marrow, true);
        m.cap(E, [d * 2, 0, z + 9], [0, 0, z + 11], 0.6, C.Gilt, true);
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + f * 0.21, x = Math.cos(a), y = Math.sin(a);
        taper(m, L, [x * 4, y * 4, z - 1], [x * (flare ? 10 : 5) + y * 2, y * (flare ? 10 : 6) - 3, 0.6], 1.76, 0.45, i % 2 ? C.Turquoise : C.Grey);
      }
      m.ell(H, [0, 0, z + 3.5], flare ? 4 : 2.7, 2.5, flare ? 5 : 3.7, C.Wisp);
      m.ell(H, [0, 2.1, z + 3.5], 1.4, 0.96, 1.5, C.Pit);
    }
  }),
  kite: animal(1.15, 26, 30, [['heave', 7], ['crouch', 7], ['stagger', 3]], (m, p, f) => {
    const dead = p === 'down', land = p === 'crouch', cast = p === 'heave', hurt = p === 'stagger';
    // 着地で羽を畳み、嘴で礫を寄せ、爪に移す。石を蹴り出したら風を受けて減速する。
    const fold = dead ? 1 : hurt ? [0.29, 0.6, 1][f] : land ? [0.21, 0.76, 1, 1, 0.95, 0.65, 0.19][f] : 0;
    const c = land ? [-0.3, 0, 0, 0, 0.12, 0.42, 0.95][f] : hurt ? [0.6, -0.32, 0][f] : dead ? 0 :
      cast ? [-0.36, 0.36, 0.97, -0.33, -0.76, 0.12, 0.82][f] : Math.cos(beat(p, f));
    const z = dead ? 2 : hurt ? [9.8, 8, 4.5][f] : land ? [7.8, 5.9, 6.8, 5.7, 7.5, 9.3, 11][f] : 11.5 + 1.2 * c;
    const y = land ? [10, 10, 9.6, 7, 5, 3, 3][f] : cast ? [2, 1.5, 5.6, 8.6, 6, 2.4, 2][f] : 3;
    const stone = land || p === 'walk' || cast && f < 3;
    const grasp = land ? f >= 4 : stone;
    const sole = Math.max(1, z - 7);
    m.ell(B, [0, 0, z], 4.5, 6.7, 4.5, mottled(C.Mange, C.Sap));
    for (let i = -2; i <= 2; i++) taper(m, B, [i, -3, z], [i * 2.34, -13.5 + i * i, z + 2], 1.9, 0.65, C.Iron);
    for (const d of [-1, 1]) {
      const q = limb(d), base: V3 = [d * 3, 2.5, z + 1];
      const elbow: V3 = [d * (10 - 5 * fold), 4 - 3 * fold, z + c * 4];
      const tip: V3 = [d * (21 - Math.abs(c) * 3 - 15 * fold), 2 - 8 * fold, z + c * 10];
      for (let i = 0; i < 9; i++) {
        const t = i / 8, root = t < 0.5 ? lerp3(base, elbow, t * 2) : lerp3(elbow, tip, (t - 0.5) * 2);
        const length = 7.9 + Math.sin(i * 0.72);
        taper(m, q, root, add(root, [d * t * (4 - 3 * fold), -length, -1.1]), 2, 0.46, i % 2 ? C.Iron : C.Char);
      }
      m.cap(q, base, elbow, 1.91, C.Marrow); m.cap(q, elbow, tip, 1.1, C.Bone);
      const leg = limb(d, true), heel: V3 = [d * (grasp ? 3.6 : 4.5), land && !grasp ? 3 : y, sole + (grasp ? 1.4 : 0.21)];
      m.cap(leg, [d * 2, 1, z], heel, 0.94, C.Ochre, true);
      for (const toe of [-1, 1]) {
        const claw = add(heel, [d * (grasp ? -0.6 : 0.5), 2.18 * toe, grasp ? -1.76 : -0.36]);
        m.cap(leg, heel, claw, 0.71, C.Ochre, true);
        m.cap(leg, claw, add(claw, [-1.2 * d, 0, grasp ? -1.1 : 0]), 0.53, C.Bone, true);
      }
    }
    if (stone) m.ell(R, [0, y, Math.max(2.7, sole)], 4.2, 3.5, 3.1, mottled(C.Grey, C.Marrow));
    const dip = land ? [0, 0.12, 0.87, 1, 0.62, 0.2, 0][f] : hurt ? 0.57 : 0;
    const h = z + 1 - 2 * dip, b = 12 - 3 * dip;
    m.ell(H, [0, 5, h], 3.7, 2.5, 3.3, C.Bone);
    m.ell(H, [0, 7.6, h + 0.6 - dip], 2.45, 3, 2.28, C.Wound);
    m.cap(H, [0, 9, h + 0.7 - dip], [0, b, h + 0.3 - 1.3 * dip], 1.3, C.Ochre);
    m.cap(H, [0, b, h + 0.6 - 1.3 * dip], [0, b + 0.5, h - 1.36 - 1.2 * dip], 0.7, C.Ochre, true);
    if (!dead) for (const d of [-1, 1]) eye(m, d * 1.8, 8.7, h + 0.9 - dip, d);
  }),
  hand: animal(1.07, 15, 22, ['grab'], (m, p, f) => {
    const recoil = p === 'stagger' && !f, slack = p === 'stagger' && !!f;
    const palm = p === 'down' ? 1.5 : p === 'grab' ? 8 + action(p, f) * 2 : recoil ? 6.8 : slack ? 2.4 : 5;
    m.ell(B, [0, -0.5, palm], 5.5, 5, 2.25, mottled(C.Wax, C.Marrow));
    m.cap(E, [0, -3, palm], [0, -6, palm + 1], 3.44, C.Gilt);
    m.ell(E, [0, -6.7, palm + 1.2], 2.7, 1.5, 2.2, C.Blood);
    for (let i = 0; i < 5; i++) {
      const a = slack ? -1.76 + i * 0.86 : -1.61 + i * 0.72, c = Math.cos(a), s = Math.sin(a);
      const q = i % 2 ? L : R, lift = p === 'walk' ? Math.max(0, Math.cos(beat(p, f) + i * 2.3)) * 3 : 0;
      const knuckle: V3 = [s * 4.5, c * 3, palm], bend: V3 = [s * 7.5, c * 5.7, palm + (p === 'down' ? 0.55 : 2.2)];
      const tip: V3 = p === 'grab' && f < 2 ? [s * 6.2, c * 4.9, 13.8 + c * 4] :
        recoil ? [s * 5, c * 2.7, 9.6 + i % 3] : [s * (slack ? 11.6 : 9), c * (slack ? 9 : 7.4) + lift * 0.77, 0.87 + lift];
      m.cap(q, knuckle, bend, 1.13, C.Bone); m.ell(q, bend, 1.28, 1.2, 1.3, i === 3 ? C.Gilt : C.Marrow);
      m.cap(q, bend, tip, 0.88, C.Wax, true);
      m.feature(tip, [s, c, 0.3], C.Pit);
    }
    links(m, E, [1, -4, palm], [4, -10, 1], 0.8, C.Gilt);
    if (p !== 'down') {
      m.ell(H, [0, 0, palm + 2.1], 1.8, 2, 1.3, C.Blood);
      m.feature([0, 0, palm + 3.3], [0, 0.4, 0.9], C.Wick);
    }
  }),
};
