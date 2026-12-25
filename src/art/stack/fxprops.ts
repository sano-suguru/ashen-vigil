// エフェクトの中に出てくる物の立体（鐘・虎挟み・壺・樽・灯・骨・手・墓の影）。
// 技の名の物が、その場に本当に現れて見えるようにするため、光や線ではなく物の形で作る。前は +x。
import { Model, Part, ramp, hsh, type Mat, type V3 } from './kit';

const M = (list: (number | Mat)[]): Mat[] => { const out: Mat[] = []; list.forEach((c, i) => { out[i + 1] = typeof c === 'number' ? { r: ramp(c, 0.3, 0.38) } : c; }); return out; };
const lit = (c: number): Mat => ({ r: [c, c, c, c], flat: c, glow: true });
const memo = new Map<string, Model>();
const once = (key: string, make: () => Model): Model => { let m = memo.get(key); if (!m) memo.set(key, (m = make())); return m; };

/** 鐘。sway は揺れ（ラジアン）。gold は祈りの光で編んだ鐘、そうでなければ青銅。 */
export function bellModel(h: number, gold: boolean, sway = 0, yoke = true): Model {
  return once(`bell${h}${gold}${sway.toFixed(1)}${yoke}`, () => {
    const m = new Model(1, gold ? M([0xd8a83c, 0xfff0b4, 0x8a6020, 0x5c4018]) : M([0x7c6a3c, 0xb09a5c, 0x4c4026, 0x4a3522]), h * 0.8, h * 1.5), R = h * 0.42, top = h * 1.12, co = Math.cos(sway), si = Math.sin(sway);
    m.fill(Part.Body, [-h * 0.75, -h * 0.6, 0], [h * 0.75, h * 0.6, h * 1.5], (x, y, z) => {
      const dz = top - z, lx = x * co - dz * si, lz = dz * co + x * si; // 吊り元を軸に振れる
      if (lz < 0 || lz > h) return 0;
      const t = lz / h, prof = t < 0.12 ? 0.35 + t * 2.6 : 0.62 + 0.1 * t + (t > 0.72 ? ((t - 0.72) / 0.28) ** 1.6 * 0.32 : 0), d = Math.hypot(lx, y) / R;
      if (d > prof || t > 0.3 && d < prof - 0.26) return 0;
      return t > 0.93 || Math.abs(t - 0.24) < 0.03 || Math.abs(t - 0.7) < 0.025 ? 2 : t > 0.8 && hsh(lx, y, lz) < 0.2 ? 3 : 1;
    });
    const tip: V3 = [si * h * 1.02, 0, top - co * h * 1.02];
    m.cap(Part.Extra, [si * h * 0.5, 0, top - co * h * 0.5], tip, 0.7, 3); m.ell(Part.Extra, tip, h * 0.09 + 0.6, h * 0.09 + 0.6, h * 0.09 + 0.6, 3);
    if (yoke) { m.box(Part.ItemR, -1.4, -R - 3, top, 1.4, R + 3, top + 2.4, 4); }
    return m;
  });
}
/** 降る鐘：象牙色の小さな鐘。据えた鐘（青銅・枠付き）と取り違えないよう、丸く低く、縁だけを金にして罅を入れる。 */
export function chimeModel(sway: number): Model {
  return once(`chime${sway.toFixed(1)}`, () => {
    const h = 26, m = new Model(1, M([0xe4d8b8, 0xd8a83c, 0x5a4420, 0x9a8a64]), 24, 44), co = Math.cos(sway), si = Math.sin(sway), top = 30;
    m.fill(Part.Body, [-20, -15, 0], [20, 15, 38], (x, y, z) => {
      const dz = top - z, lx = x * co - dz * si, lz = dz * co + x * si; if (lz < 0 || lz > h) return 0;
      const t = lz / h, prof = t < 0.3 ? 8 * Math.sqrt(1 - ((0.3 - t) / 0.3) ** 2) + 1 : 9 + 3.4 * ((t - 0.3) / 0.7) ** 2.4, d = Math.hypot(lx, y); if (d > prof || t > 0.36 && d < prof - 2.4) return 0;
      const a = Math.atan2(y, lx), crack = Math.abs(a - 0.9 - Math.sin(lz * 0.8) * 0.13) < 0.09 && t > 0.3; return crack ? 3 : t > 0.88 || Math.abs(t - 0.36) < 0.035 ? 2 : hsh(Math.round(lx), Math.round(y), Math.round(lz)) < 0.025 ? 4 : 1;
    });
    m.ell(Part.Head, [-si * 2, 0, top + 1], 2.6, 1.4, 2.6, 2); const tip: V3 = [si * h * 0.98, 0, top - co * h * 0.98]; m.ell(Part.Extra, tip, 2.4, 2.4, 2.4, 3); return m;
  });
}
/** 据えた鐘の柱（地に立つ二本の足と横木）。 */
export function bellFrame(h: number, gold: boolean): Model {
  return once(`frame${h}${gold}`, () => {
    const m = new Model(1, gold ? M([0x7a5a34, 0xb88c44]) : M([0x5a4530, 0x6d6a66]), h * 0.8, h * 1.6), R = h * 0.42 + 4, top = h * 1.12;
    for (const s of [-1, 1]) { m.cap(Part.LegR, [-4, s * R, 0], [0, s * (R - 1), top + 1], 1.2, 1); m.cap(Part.LegL, [4, s * R, 0], [0, s * (R - 1), top + 1], 1.2, 1); }
    m.box(Part.Body, -1.5, -R - 1.5, top + 0.4, 1.5, R + 1.5, top + 3, 1); for (const s of [-1, 1]) m.box(Part.Extra, -1.9, s * R - 1, top, 1.9, s * R + 1, top + 3.4, 2);
    return m;
  });
}
/** 虎挟み。open は歯の開き（1 で地に伏せ、0 で閉じる）。 */
export function jawModel(open: number): Model {
  return once(`jaw${open.toFixed(1)}`, () => {
    const m = new Model(1, M([0x6e7078, 0xb8bcc4, 0x6a3a24, 0x3a3228]), 15, 16), a = open * 1.45, co = Math.cos(a), si = Math.sin(a);
    m.disk(Part.Body, [0, 0, 0.8], [0, 0, 1], 4, 1.4, () => 3); m.box(Part.Body, -10, -0.8, 0, 10, 0.8, 1.2, 1);
    for (const s of [-1, 1]) for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * 3.1416, u = Math.cos(t) * 9, v = Math.sin(t) * 9, p: V3 = [u, s * v * si, 0.8 + v * co];
      m.ell(s < 0 ? Part.ArmR : Part.ArmL, p, 0.95, 0.95, 0.95, 1);
      if (i % 3 === 1) { const q: V3 = [u * 0.98, s * (v * si + (open > 0.5 ? 0.4 : -0.9)), 0.8 + v * co + (open > 0.5 ? 3 : 1.3)]; m.cap(Part.ItemR, p, q, 0.6, 2, true); }
    }
    for (const s of [-1, 1]) m.ell(Part.Extra, [s * 9.6, 0, 1.2], 1.6, 1.6, 1.6, 4);
    return m;
  });
}
export function potModel(fire: boolean): Model {
  return once(`pot${fire}`, () => { const m = new Model(1, M(fire ? [0x8a4a30, 0x5e3220, 0xd8c49a, lit(0xffc04a)] : [0x4a463e, 0x2e2b28, 0xb8a47a, 0x141210]), 7, 16); m.ell(Part.Body, [0, 0, 5], 4.6, 4.6, 4.8, (_x, _y, z) => (Math.abs(z - 6.4) < 0.7 ? 3 : 1)); m.cap(Part.Head, [0, 0, 9], [0, 0, 11], 1.9, 2); m.ell(Part.Extra, [0, 0, 12], 1.4, 1.4, 1.3, 4); return m; });
}
export function kegModel(): Model {
  return once('keg', () => { const m = new Model(1, M([0x7a4e2c, 0x4a4c52, 0x5a3820, 0xd8c49a, 0xa03424]), 10, 24); m.fill(Part.Body, [-8, -8, 0], [8, 8, 16], (x, y, z) => { const r = 5.6 + 1.7 * Math.sin((z / 15) * 3.1416), d = Math.hypot(x, y); if (z > 15 || d > r) return 0; if (Math.abs(z - 3) < 0.9 || Math.abs(z - 12) < 0.9) return 2; if (z > 14 && d < r - 1) return 3; if (d > r - 1 && Math.abs(z - 7.5) < 1.6 && Math.floor((Math.atan2(y, x) + 3.2) * 2.6) % 2 === 0) return 5; return (Math.floor((Math.atan2(y, x) + 3.2) * 3) & 1) ? 1 : 3; }); m.cap(Part.Extra, [0, 0, 15], [1.6, 0, 19], 0.6, 4); return m; });
}
/** 吊り灯籠（巡る灯）。 */
export function lanternModel(): Model {
  return once('lantern', () => { const m = new Model(1, M([0x4a4438, lit(0xffe9a8), 0xb08a40]), 6, 15); m.box(Part.Body, -2.6, -2.6, 0, 2.6, 2.6, 1.2, 1); m.box(Part.Body, -1.9, -1.9, 1.2, 1.9, 1.9, 6.4, 2); for (const [x, y] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) m.cap(Part.ArmL, [x, y, 1], [x, y, 6.6], 0.5, 1); m.box(Part.Head, -2.8, -2.8, 6.4, 2.8, 2.8, 7.4, 1); m.cap(Part.Head, [0, 0, 7.4], [0, 0, 9.2], 1.3, 3); m.cap(Part.Extra, [0, 0, 9.4], [0, 0, 12.5], 0.5, 1); return m; });
}
/** 地から突き出る骨の手。grip は握りの深さ（0 で開く）。 */
export function handModel(grip: number, h = 15): Model {
  return once(`hand${grip.toFixed(1)}${h}`, () => {
    const m = new Model(1, M([0xb8ae90, 0x8a8068, 0x54492e]), 9, h + 10);
    m.cap(Part.ArmR, [0, -1.1, 0], [0, -0.7, h * 0.58], 0.8, 2); m.cap(Part.ArmL, [0, 1.1, 0], [0, 0.8, h * 0.58], 0.8, 2); m.ell(Part.Body, [0, 0, h * 0.64], 1.2, 2.7, 1.7, 1);
    // 指は間を空けて開き、先を鉤に曲げる。詰めて立てると、輪郭の線で潰れて杯に見える
    for (let i = 0; i < 4; i++) { const u = i - 1.5, y = u * 1.7, a: V3 = [0, y, h * 0.7], b: V3 = [grip * 1.8, u * 2.9, h * (0.98 - Math.abs(u) * 0.05)], c: V3 = [2 + grip * 4, u * 3.3, h * (1.2 - grip * 0.16 - Math.abs(u) * 0.07)]; m.cap(Part.ItemR, a, b, 0.6, 1); m.cap(Part.ItemR, b, c, 0.5, i % 2 ? 1 : 2); }
    m.cap(Part.ItemL, [0, 2.4, h * 0.6], [grip * 2, 5.6, h * 0.8], 0.55, 1); return m;
  });
}
/** 骨の刃（肋の片割れ）。 */
export function ribModel(): Model { return once('rib', () => { const m = new Model(1, M([0xd2c8a8, 0x9a8e6c]), 11, 8); for (let i = 0; i < 14; i++) { const t = i / 14, a = -1.2 + t * 2.4; m.ell(Part.Body, [Math.cos(a) * 9 - 5, Math.sin(a) * 8, 3], 1.5 * (1 - Math.abs(t - 0.5)), 1.5 * (1 - Math.abs(t - 0.5)), 1, t < 0.2 || t > 0.8 ? 2 : 1); } return m; }); }
