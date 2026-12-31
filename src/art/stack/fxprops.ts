// エフェクトの中に出てくる物の立体（鐘・虎挟み・壺・樽・灯・骨・手・墓の影）。
// 技の名の物が、その場に本当に現れて見えるようにするため、光や線ではなく物の形で作る。前は +x。
import { Model, Part, ramp, hsh, type Mat, type V3 } from './kit';

const M = (list: (number | Mat)[]): Mat[] => { const out: Mat[] = []; list.forEach((c, i) => { out[i + 1] = typeof c === 'number' ? { r: ramp(c, 0.3, 0.38) } : c; }); return out; };
const lit = (c: number): Mat => ({ r: [c, c, c, c], flat: c, glow: true });
const memo = new Map<string, Model>();
const once = (key: string, make: () => Model): Model => { let m = memo.get(key); if (!m) memo.set(key, (m = make())); return m; };

// 鉄輪を巻いた挽き臼。目の欠けと溝の傾きで一回転が読める。
export function stoneWheel(frame: number): Model {
  return once('stoneWheel' + frame, () => {
    const m = new Model(1, M([0x8b7960,0xa49675,0x4b4541,0x342f31,0x6a4a37,0xc69958,0x9c3826]), 14, 23);
    const a = frame * Math.PI / 8;
    m.fill(Part.Body, [-10,-5,0], [10,5,20], (x,y,z) => {
      const u = z - 10, r = Math.hypot(x,u), t = Math.atan2(x,u) - a;
      if (r > 10 || Math.abs(y) > 3.6 || r < 1.85) return 0;
      if (r > 8.3) {
        if (Math.sin(t*5) > 0.83) return Math.cos(t)>0.9 ? 7 : 5;
        return Math.abs(y) > 2.7 ? 3 : 4;
      }
      if (r < 3) return 6;
      if (Math.cos(t + 0.43) > 0.954) return 3;
      if (Math.sin(6*t + r*0.42) > 0.7) return 4;
      const k = hsh(Math.floor(r),Math.floor(3*Math.cos(t)),Math.floor(4*Math.sin(t)));
      return k < 0.2 ? 3 : k < 0.6 ? 1 : 2;
    });
    return m;
  });
}

/** 藁を編んだ巣桶。二つの口のうち、蜂が残る方にだけ蜜が溜まる。 */
export function skepModel(brood: number): Model {
  return once('skep' + brood, () => {
    const m = new Model(1, M([0x925b2d, 0xc7934a, 0x64432d, 0x3d2518, 0x241811, 0x9a3221, 0xebba63]), 13, 25);
    for (const side of [-1, 1]) m.box(Part.Body, -7, side * 6 - 1.1, 0, 7, side * 6 + 1.1, 3, 4);
    m.disk(Part.Body, [0, 0, 2.6], [0, 0, 1], 10.5, 1.82, () => 3);
    m.fill(Part.Body, [-10, -10, 3], [10, 10, 19], (x, y, z) => {
      const row = Math.floor((z - 3) / 2.47), u = Math.hypot(x, y);
      const w = 9.8 - Math.max(0, z - 8) ** 2 * 0.048;
      if (u > w - (0.48 * Math.cos((z - 3) * 2.54) + 0.24)) return 0;
      if (x > 5 && Math.abs(Math.abs(y) - 3.4) < 1.93 && z < 8)
        return z < 5.6 && (brood > 1 || y > 0) ? 7 : 5;
      if (row === 1 && Math.abs(y) > 6) return 6;
      return row % 2 ? (hsh(x, y, z) < 0.8 ? 1 : 3) : (hsh(x, y, z) < 0.6 ? 2 : 1);
    });
    for (const k of [-1, 1]) {
      m.cap(Part.Extra, [-6, k * 6, 9], [-3.4, k * 3.1, 19], 0.75, 4);
      m.cap(Part.Extra, [-3.4, k * 3.1, 19], [1.4, k * 2.2, 20.8], 0.76, 1);
    }
    m.cap(Part.Extra, [0.4, 2.2, 20.8], [0.4, -2.2, 20.8], 0.98, 1);
    return m;
  });
}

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

// ───── 装備の特別な効果に出てくる物

/** 石切り場の切り石。角の立った直方体で、面に矢（楔）の跡が並ぶ。rope は縄を掛けて運ぶ石。 */
export function blockModel(h: number, rope = false): Model {
  return once(`block${h}${rope}`, () => { const m = new Model(1, M([0x7e7a70, 0x565248, 0x3c3932, 0x8a6a3c]), 11, h + 3), w = rope ? 5 : 8, d = rope ? 4 : 6;
    m.box(Part.Body, -w, -d, 0, w, d, h, (x, y, z) => (rope && (Math.abs(x) < 1 || Math.abs(y) < 1) ? 4 : z > h - 2 && Math.abs(Math.abs(x) % 5 - 2.5) < 0.8 ? 3 : Math.abs(Math.round(x * 2) / 2) > w - 1 || Math.abs(y) > d - 1 ? (z > h - 1.5 ? 2 : 1) : hsh(Math.round(x), Math.round(y), Math.round(z)) < 0.08 ? 2 : 1)); if (rope) m.ell(Part.Extra, [0, 0, h + 1], 1.8, 1.8, 1.4, 4); return m; });
}
/** 打ち込む杭。頭は木槌に叩かれて潰れ、首に鉄の輪が掛かる。 */
export function stakeModel(): Model {
  return once('stake', () => { const m = new Model(1, M([0x8a6238, 0x5c4024, 0x74787e, 0xc09a62]), 9, 42); m.fill(Part.Body, [-7, -7, 0], [7, 7, 40], (x, y, z) => { const r = z < 34 ? 4.2 + Math.sin(z * 0.6) * 0.15 : 5.2 + hsh(Math.round(Math.atan2(y, x) * 3), 1, 0) * 1.2, d = Math.hypot(x, y); return d > r ? 0 : z > 38 ? 4 : Math.abs(z - 32) < 1.6 || Math.abs(z - 9) < 1.2 ? 3 : Math.floor((Math.atan2(y, x) + 3.2) * 2.2) % 3 === 0 ? 2 : 1; }); return m; });
}
/** 髑髏。前は +x。 */
export function skullModel(): Model {
  return once('skull', () => { const m = new Model(1, M([0xe2d8ba, 0xa89c7c, 0x18140f]), 8, 13); m.ell(Part.Head, [-0.6, 0, 7], 4.8, 4.2, 4.4, 1); m.box(Part.Body, 0, -2.6, 0.6, 3.6, 2.6, 3.8, (_x, y, z) => (z > 2 && z < 2.8 ? 3 : Math.round(y * 1.2) % 2 ? 2 : 1)); for (const s of [-1, 1]) m.ell(Part.Extra, [3.4, s * 1.9, 6.2], 1.7, 1.4, 1.5, 3); m.ell(Part.Extra, [4, 0, 4.2], 1, 0.7, 0.9, 3); return m; });
}
/** 薬売りの瓶。赤い薬が入り、口に栓がある。 */
export function flaskModel(q: number): Model {
  return once(`flask${q}`, () => { const m = new Model(1, M([[0x6e8a86, 0x8a7a4c, 0x86605c][q % 3], [0xb23a4a, 0xc07a2c, 0x7a4a8c][q % 3], 0xc09a64, 0xe8e0c4]), 5, 14); m.ell(Part.Body, [0, 0, 4], 3.6, 3.6, 4, (_x, _y, z) => (z < 4.6 ? 2 : 1)); m.cap(Part.Body, [0, 0, 7], [0, 0, 10], 1.2, 1); m.cap(Part.Head, [0, 0, 10.6], [0, 0, 11.6], 1.3, 3); m.box(Part.Extra, 2.6, -1.4, 3, 3.8, 1.4, 5.4, 4); return m; });
}
/** 夜回りの角灯。鉄の枠と笠、硝子の中の火。蝋燭を地に立てる敵の印と取り違えないよう、鉄の形を主にする。 */
export function watchLampModel(small = false): Model {
  return small ? once('watchlamp-s', () => { const m = new Model(1, M([0x4c4e56, lit(0xffd070), 0x7a7c84, lit(0xfff6d0)]), 6, 15); m.box(Part.Body, -3, -3, 0, 3, 3, 1.4, 1); m.box(Part.Body, -2, -2, 1.4, 2, 2, 6.4, (_x, _y, z) => (z > 2.4 && z < 5 ? 4 : 2)); for (const x of [-2.6, 2.6]) for (const y of [-2.6, 2.6]) m.cap(Part.ArmL, [x, y, 1], [x, y, 6.6], 0.6, 1); m.fill(Part.Head, [-4, -4, 6.4], [4, 4, 9.6], (x, y, z) => (Math.max(Math.abs(x), Math.abs(y)) < 3.8 - (z - 6.4) ? (z < 7.4 ? 3 : 1) : 0)); for (let i = 0; i <= 8; i++) { const a = (i / 8) * 3.1416; m.ell(Part.Extra, [0, Math.cos(a) * 1.8, 9.6 + Math.sin(a) * 2.4], 0.6, 0.6, 0.6, 3); } return m; }) : once('watchlamp', () => { const m = new Model(1, M([0x4c4e56, lit(0xffd070), 0x7a7c84, lit(0xfff6d0)]), 8, 22); m.box(Part.Body, -4.4, -4.4, 0, 4.4, 4.4, 1.8, 1); m.box(Part.Body, -3, -3, 1.8, 3, 3, 9.6, (_x, _y, z) => (z > 3 && z < 7 ? 4 : 2)); for (const x of [-3.7, 3.7]) for (const y of [-3.7, 3.7]) m.cap(Part.ArmL, [x, y, 1], [x, y, 10], 0.8, 1); m.fill(Part.Head, [-6, -6, 9.6], [6, 6, 14.6], (x, y, z) => (Math.max(Math.abs(x), Math.abs(y)) < 5.6 - (z - 9.6) * 1 ? (z < 10.8 ? 3 : 1) : 0)); for (let i = 0; i <= 10; i++) { const a = (i / 10) * 3.1416; m.ell(Part.Extra, [0, Math.cos(a) * 2.6, 14.6 + Math.sin(a) * 3.4], 0.7, 0.7, 0.7, 3); } return m; });
}
/** 振り香炉。真鍮の玉の透かしから熾が見える。 */
export function censerModel(): Model {
  return once('censer', () => { const m = new Model(1, M([0xb88c3c, 0x7a5624, lit(0xff9a40)]), 7, 15); m.ell(Part.Body, [0, 0, 5.4], 4.6, 4.6, 4.4, (x, y, z) => (Math.abs(z - 5.4) < 0.8 ? 2 : z > 5.8 && z < 8.4 && Math.floor((Math.atan2(y, x) + 3.2) * 1.9) % 2 === 0 ? 3 : 1)); m.cap(Part.Head, [0, 0, 9.6], [0, 0, 11.6], 1.3, 2); m.cap(Part.LegL, [0, 0, 0], [0, 0, 1.4], 2, 2); return m; });
}

export function penitentFlail(): Model {
  return once('penitentFlail', () => {
    const m = new Model(1, M([0x484453, 0xc08c38, 0xe2c57a]), 7, 10);
    m.ell(Part.Body, [0, 0, 4], 2.87, 2.94, 3.3, 1);
    m.disk(Part.Extra, [0, 0, 4], [0, 0, 1], 3.3, 1.4, () => 2);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      m.cap(Part.Extra, [2 * Math.cos(a), 2 * Math.sin(a), 4], [4 * Math.cos(a), 4 * Math.sin(a), 4], 0.81, 3, true);
    }
    return m;
  });
}

/** 聖堂ごと背負う囚人の大香炉。二本の鎖を通す環は拳ほどもある。 */
export function shrineCenser(): Model {
  return once('shrineCenser', () => {
    const m = new Model(1, M([0xb88c3c, 0x704b26, lit(0xff9139), 0x47444a, 0xd8ba70, lit(0xffdd89)]), 12, 26);
    m.ell(Part.Body, [0, 0, 10], 8.5, 8.5, 9.8, (x, y, z) => {
      if (Math.abs(z - 10) < 1.6) return 4;
      if (z < 3 || z > 17) return 2;
      const a = Math.cos(Math.atan2(y, x) * 8);
      return a > 0.34 ? z > 11 ? 6 : 3 : a > -0.3 ? 2 : 1;
    });
    m.cap(Part.Head, [0, 0, 18], [0, 0, 20], 2.3, 2);
    m.cap(Part.LegL, [0, 0, 0], [0, 0, 1.6], 3.2, 4);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * i / 10;
      m.ell(Part.Extra, [Math.cos(a) * 3, 0, 20 + Math.sin(a) * 3], 1.08, 1.16, 1, 5);
    }
    return m;
  });
}
/** 鐘楼の頂。四本柱と切妻の屋根だけを、鐘の上に載せる。 */
export function belfryModel(): Model {
  return once('belfry', () => { const m = new Model(1, M([0x6e4e30, 0x4c5462, 0x343a46, 0xb08a40]), 20, 48); for (const x of [-9, 9]) for (const y of [-11, 11]) m.box(Part.LegL, x - 1.4, y - 1.4, 0, x + 1.4, y + 1.4, 30, 1); m.box(Part.Body, -10.4, -12.4, 0, 10.4, -9.6, 2.4, 1); m.box(Part.Body, -10.4, 9.6, 0, 10.4, 12.4, 2.4, 1); m.fill(Part.Head, [-14, -16, 29], [14, 16, 43], (x, y, z) => { const e = 15 - (z - 29) * 1.05; return Math.abs(y) < e && Math.abs(x) < 12.6 && Math.abs(y) > e - 3.6 ? (Math.floor((z - 29) / 2.4 + (Math.floor(x / 3) % 2) * 0.5) % 2 ? 2 : 3) : 0; }); m.cap(Part.Extra, [0, 0, 43], [0, 0, 47], 0.8, 4); return m; });
}

/** 横倒しの樽。箍の鋲と塗りつぶした板が一緒に回る。+x へ転がる。 */
export function rollingKegModel(frame: number): Model {
  return once(`roll${frame}`, () => {
    const m = new Model(1, M([0x9c6032, 0x594024, 0x454047, 0xa8a7a3, 0xb0311b, 0x3e2316]), 14, 18);
    m.fill(Part.Body, [-8, -8, 0], [8, 8, 16], (x, y, z) => {
      const d = Math.hypot(x, z - 7.5), u = Math.abs(y), w = 7.5 - 0.027 * u * u;
      const a = Math.atan2(z - 7.5, x) + frame * Math.PI / 4, k = Math.floor(a * 8 / Math.PI + 16);
      if (u >= 4 && u < 6 && d <= w + 0.4) return d > w - 0.5 && !(k % 4) ? 4 : 3;
      if (d > w) return 0;
      if (u > 6.9) {
        const h = Math.round(Math.sin(a) * d);
        return d > w - 1 || !(h % 3) ? 6 : d < 1.5 ? 4 : 2;
      }
      if (u < 1.6 && (k & 2)) return 5;
      return (k & 1) ? 1 : 2;
    });
    return m;
  });
}

/** 外れた鐘の舌。球を貫く芯と裂けた革紐。 */
export function clapperModel(): Model {
  return once('tongue', () => {
    const m = new Model(1, M([0x86602c, 0xdeb05e, 0x413224, 0x623e29, 0x464756]), 14, 47);
    m.ell(Part.Body, [0, 0, 10], 9.8, 9.8, 9.7, (x, y, z) =>
      Math.abs(z - 10) < 1.5 || Math.abs(z - 5) < 0.8 ? 2 : hsh(x, y, z) > 0.9 ? 3 : 1);
    m.cap(Part.Body, [0, 0, 1], [0, 0, 27], 2.1, 5);
    for (const z of [18, 21, 25]) m.disk(Part.Extra, [0, 0, z], [0, 0, 1], 3.8, 1.4, () => 2);
    for (const side of [-1, 1]) {
      m.cap(Part.ItemR, [0, side * 1.9, 26], [-2, side * 1.6, 33], 1, 4);
      m.cap(Part.ItemR, [-2, side * 1.6, 33], [-2 + side * 3, side * 4, 38 + side * 2], 1, 4, true);
    }
    return m;
  });
}

/** 角床。表面だけが焼入れされた鋼、角は打った棒を丸めるための円錐。 */
export function anvilModel(): Model {
  return once('anvil', () => {
    const m = new Model(1, M([0x514743, 0x8e8682, 0x353037, lit(0xd3531e), 0xbdb6a5]), 23, 20);
    m.fill(Part.Body, [-12, -7, 0], [11, 7, 18], (x, y, z) => {
      if (z < 3) return Math.abs(x) < 10 && (Math.abs(x) > 4 || Math.abs(y) < 5) ? 3 : 0;
      if (z >= 13) {
        if (x < -6 && Math.abs(y) < 1.6 && x > -10) return 0;
        return z > 16 ? 5 : z > 15 ? 2 : z < 14 ? 4 : 1;
      }
      const r = (z - 8) ** 2 / 6;
      return Math.abs(y) < 3 + r && Math.abs(x) < 5 + r ? 1 : 0;
    });
    for (let x = 10; x < 22; x++) m.disk(Part.Extra, [x, 0, 15], [1, 0, 0], 3.5 * (22 - x) / 12 + 0.3, 1.2, () => x < 14 ? 1 : 2);
    return m;
  });
}

/** 葬列の空棺。先は足元へ狭まり、納めた棺にだけ十字を留めた蓋がかぶさる。 */
export function bierModel(full: boolean): Model {
  return once(`bier|${full}`, () => {
    const m = new Model(1, M([0x593728, 0x372016, 0x946747, 0x171315, 0x504337, 0xcb9547, 0xe8d6bc]), 25, 18);
    const width = (x: number) => x < -9 ? 10 + (x + 9) * 0.46 : 10 - (x + 9) * 0.153;
    m.fill(Part.Body, [-18, -10, 3], [18, 10, 14], (x, y, z) => {
      const d = width(x) - Math.abs(y);
      if (d < 0) return 0;
      if (z > 12) {
        if (!full) return 0;
        if (Math.abs(y) < 1.25 && x > -13 && x < 10 || Math.abs(x + 7) < 1.1 && Math.abs(y) < 6) return 7;
        return d < 1 || Math.abs(x) > 17 ? 3 : Math.floor(y + 10) % 4 ? 1 : 2;
      }
      if (d < 1.6 || Math.abs(x) > 16.5) {
        if (Math.abs(Math.abs(x) - 10) < 1.4) return z > 10 ? 6 : 5;
        return z > 11 ? 3 : z > 7 ? 1 : 2;
      }
      return z < 5 ? 4 : 0;
    });
    for (const side of [-1, 1]) {
      m.cap(Part.ArmL, [-23, 5 * side, 3], [23, 5 * side, 3], 1.6, 2);
      for (const x of [-10, 10]) m.ell(Part.ItemL, [x, side * width(x), 8], 1.6, 1.5, 1.2, 6);
    }
    return m;
  });
}

/** 不寝番の燭台の台座。大釘を左右二本ずつ打った脚と、潰れた六つの蝋受け。 */
export function watchStand(): Model {
  return once('vigil-stand', () => {
    const m = new Model(1, M([0x412f20, 0x795338, 0xb78646, 0xc5af7a, 0x636059, 0xf2d89c]), 22, 43);
    m.disk(Part.Body, [0, 0, 3], [0, 0, 1], 6, 4, () => 1);
    m.disk(Part.Body, [0, 0, 5], [0, 0, 1], 7.3, 1.4, () => 3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      m.cap(Part.Body, [a * 2, b, 5], [a * 7, b * 6, 1.2], 1.2, 2);
      m.ell(Part.Body, [a * 7, b * 6, 1.1], 1.8, 1.8, 1.2, 5);
    }
    m.cap(Part.Body, [0, 0, 5], [0, 0, 31], 1.45, 2);
    for (const z of [8, 17, 26]) m.ell(Part.Extra, [0, 0, z], 3, 3, 2, 3);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, x = 12 * Math.cos(a), y = 12 * Math.sin(a);
      m.cap(Part.Body, [0, 0, 17], [x, y, 21], 1.3, 2);
      m.cap(Part.Body, [x, y, 20], [x, y, 24], 1.2, 3);
      m.disk(Part.Extra, [x, y, 24], [0, 0, 1], 3.4, 1.6, () => 2);
      m.ell(Part.Extra, [x, y, 25], 2.5, 2.3, 1.4, i % 2 ? 4 : 6);
    }
    m.cap(Part.Body, [-5, 0, 30], [5, 0, 30], 1.2, 3);
    m.cap(Part.Body, [0, 0, 29], [0, 0, 35], 1.2, 3);
    return m;
  });
}

/** 根を食う母の鎌脚。踏み込むと背の縄が沈んで節が立ち、象牙の左右の爪が最後に噛み合う。 */
export function mandibleModel(frame: number): Model {
  return once('mandible' + frame, () => {
    const m = new Model(1, M([0x3a231d, 0x6e4537, 0xb2885a, 0xf0d5a2, 0x957241, 0x514b24, 0xa99952, lit(0xfed17a)]), 26, 25);
    const [lift, spread, press] = [
      [0, 0, 0], [0.08, 0.2, 0], [0.45, 0.6, 1], [0.82, 1, 1], [1, 1, 1],
      [0.96, 0.81, 1], [0.8, 0.6, 1], [0.32, 0.22, 1], [0.08, 0, 1],
    ][frame];
    const z = 4 - press * 2;
    m.ell(Part.Body, [-4, 0, z], 11.8, 10.5, 4.2, (x, y, h) => {
      if (h < z - 1) return 1;
      const k = (x + Math.abs(y) * 0.42 + 18) % 5;
      return k < 1 ? 1 : k < 2 ? 7 : 6;
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const dx = i * 6;
        m.cap(Part.Extra, [-11 + dx, side * 8, z + 1], [-6 + dx, 0, z + 4], 1.17, (x, y) => Math.sin(x - y * side) > 0.35 ? 3 : 5);
      }
      const a: V3 = [-4, side * 7, z], b: V3 = [2, side * (11 + 4 * spread), 4 + lift * 4];
      const c: V3 = [10 + 2 * lift, side * (9 + 8 * spread), 4 + lift * 11];
      const tip: V3 = [14 + 3 * lift, side * (0.5 + 12 * spread), 3 + lift * 16];
      m.cap(Part.Body, a, b, 3.7, 1);
      m.cap(Part.Body, b, c, 3, (_x, _y, h, k) => h < b[2] ? 1 : k > 0.8 ? 3 : 2);
      m.cap(Part.Extra, [1, b[1], b[2] + 3.1], [9, c[1], c[2] + 2.3], 1, 3);
      m.cap(Part.Head, c, tip, 2.8, (_x, _y, _z, t) => t < 0.62 ? 3 : 4);
      m.cap(Part.Head, tip, [tip[0] + 2, tip[1] - side * (2 + 4 * spread), tip[2] - 2], 1.32, 4);
      m.cap(Part.Head, [6, b[1], b[2] + 1.7], [8, b[1] - side * 5, b[2] + 3.6], 1.4, 4);
      m.ell(Part.Extra, [2, side * 5.5, z + 3.3], 1.6, 1.4, 1.3, frame ? 8 : 5);
    }
    return m;
  });
}
