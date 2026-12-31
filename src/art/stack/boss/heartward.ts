// 胸の骨の番（巨人の胸の内）。谷を渡る者に太鼓で「二つ打て、一つ休め」と合図し続け、自分の打つ音で耳を失った番人（story.ts の谷の歌と主の言葉）。
// 輪郭：竹馬のように長い脚の上に、がらんどうの巨きな胸の籠。向こう側が透けて見え、中に小さな鳥の骨が吊ってある。頭は小さく沈み、耳は蝋で塞いである。右手に、人の背ほどのあばらの鎌刃。左手に太鼓の撥、腰に小太鼓。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './body';
import { disc, bundle } from './highparts';

const BONE = 32, BONE2 = 33, BONE3 = 34, SINEW = 35, SINEW2 = 36, CLOTH = 37, CLOTH2 = 38, HIDE = 39, HIDE2 = 40, CORD = 41, BIRD = 42, WAX = 43, EYE = 44, VOID = 45, FEATH = 46, WOOD = 47, EDGE = 48;
const mats = ARM_MATS.slice();
mats[BONE] = { r: R(0xece2ca, 0xbdb097, 0x7f7464, 0x4b443b) }; mats[BONE2] = { r: R(0xccbfa4, 0x988b75, 0x64594b, 0x3a342d) }; mats[BONE3] = { r: R(0x9c8e78, 0x706554, 0x494136, 0x2a2620) }; mats[SINEW] = { r: R(0xa8483e, 0x78302c, 0x4d1e1e, 0x2b1112) }; mats[SINEW2] = { r: R(0x7c322e, 0x572221, 0x381617, 0x200d0e) }; mats[CLOTH] = { r: R(0x5a7078, 0x3e5058, 0x28353b, 0x171f23) }; mats[CLOTH2] = { r: R(0x43565d, 0x2e3c43, 0x1e282d, 0x11181b) };
mats[HIDE] = { r: R(0xe6cc9c, 0xb8996c, 0x7e6748, 0x4b3d2c) }; mats[HIDE2] = { r: R(0xa8845a, 0x7a5d40, 0x51402d, 0x30261c) }; mats[CORD] = { r: R(0xb0905c, 0x806642, 0x54432d, 0x32281c) }; mats[BIRD] = { r: R(0xffffff, 0xdce8ee, 0x98a8b2, 0x5a6670) }; mats[WAX] = { r: R(0xf4dc98, 0xc6a862, 0x8a7240, 0x534527) }; mats[EYE] = { r: R(0xff9a60, 0xff9a60, 0xff9a60, 0xff9a60), flat: 0xff8a48, glow: true }; mats[VOID] = { r: R(0x120e0d, 0x120e0d, 0x120e0d, 0x120e0d), flat: 0x120e0d };
mats[FEATH] = { r: R(0x6e7a80, 0x4b555a, 0x30373b, 0x1b2022) }; mats[WOOD] = { r: R(0x8c6444, 0x634631, 0x412f22, 0x261c15) }; mats[EDGE] = { r: R(0xfffaec, 0xe2d8c0, 0xa89c84, 0x686050) };

function pose(p: string, f: number): Rig {
  const set = (hr: V3, d: V3, e: V3, hl: V3, o: Partial<Rig> = {}): Rig => rig({ handR: hr, dir: d, edge: e, handL: hl, footR: [-4.4, -1.6, 0], footL: [4.4, 2, 0], ...o });
  switch (p) {
    case 'sweep': case 'attack': return [set([-12, 0, 28], [-0.76, -0.5, 0.42], [-0.5, 0.86, 0], [10, 6, 24], { twist: -0.6 }), set([-12, -6, 32], [-0.5, -0.8, 0.34], [-0.86, 0.5, 0], [11, 7, 22], { twist: -1, lean: -0.04, footL: [4.6, 4, 0] }), set([-1, 14, 22], [0.2, 0.97, -0.12], [1, -0.2, 0], [11, 0, 24], { twist: 0.35, lean: 0.36, footL: [4.6, 7, 0], drop: 2.4, sway: 2.6 }), set([11, 8, 18], [0.94, -0.1, -0.24], [0, -1, 0], [9, -4, 26], { twist: 0.95, lean: 0.3, footL: [4.6, 7, 0], drop: 2.6, sway: 1.6 })][f];
    case 'slam': return [set([-6, 3, 36], [0, -0.3, 0.95], [0, 0.95, 0.3], [7, 4, 32], { lean: -0.06 }), set([-4, -4, 43], [0, -0.86, 0.5], [0, 0.5, 0.86], [6, -1, 40], { lean: -0.28, footL: [4.6, 5, 0] }), set([-3, 14, 14], [0.02, 0.9, -0.42], [0, -0.42, -0.9], [7, 13, 10], { lean: 0.6, drop: 4, footL: [4.6, 8, 0], sway: 2.6 }), set([-3, 14, 11], [0.02, 0.88, -0.48], [0, -0.48, -0.88], [7, 13, 8], { lean: 0.66, drop: 5, footL: [4.6, 8, 0], sway: 1.4 })][f];
    // 初打は左腕を高く振りかぶり、鎌を床に突き立てて体を支える。
    case 'downbeat': return [
      set([-10, 5, 26], [-0.34, 0.72, 0.53], [0, 0.44, -0.9], [13, 6, 29], { twist: 0.12 }),
      set([-12, 1, 28], [-0.58, 0.77, -0.12], [0.1, -0.2, -1], [14, -1, 38], { twist: -0.22, lean: -0.15, nod: -0.2 }),
      set([-13, 5, 24], [-0.54, 0.65, -0.51], [0.1, -0.4, -0.84], [12, 1, 46], { twist: -0.45, lean: -0.2, nod: -0.28, sway: -1.1 }),
      set([-11, 7, 21], [-0.44, 0.63, -0.59], [0, -0.7, -0.72], [10, 13, 23], { lean: 0.27, drop: 2.6, nod: 0.31, sway: 3.4 }),
      set([-11, 7, 21], [-0.44, 0.63, -0.59], [0, -0.7, -0.72], [13, 12, 24], { lean: 0.22, drop: 2, nod: 0.18, sway: 2 }),
    ][f];
    // 二打目は右脚に体重を残し、撥の跳ね返りを利用して縁を打つ。
    case 'upbeat': return [
      set([-11, 7, 21], [-0.44, 0.63, -0.59], [0, -0.7, -0.72], [14, 12, 24], { lean: 0.18, drop: 1.8, nod: 0.1, sway: 1.5 }),
      set([-13, 5, 22], [-0.48, 0.6, -0.6], [0, -0.7, -0.72], [19, 7, 32], { twist: -0.42, lean: 0.01, drop: 1.2, sway: -0.8 }),
      set([-11, 6, 21], [-0.42, 0.63, -0.6], [0, -0.7, -0.72], [13, 12, 22], { twist: 0.26, lean: 0.19, drop: 2, nod: 0.23, sway: 2.6 }),
      set([-11, 5, 23], [-0.51, 0.66, -0.48], [0, -0.7, -0.72], [14, 8, 24], { lean: 0.12, drop: 0.9, nod: 0.1, sway: 0.7 }),
    ][f];
    case 'heave': return [set([-11, 2, 24], [-0.3, 0.1, 0.95], [0, 1, 0], [9, 4, 34], { lean: 0.02 }), set([-12, 1, 23], [-0.4, 0, 0.9], [0, 1, 0], [9, 0, 43], { lean: -0.16, twist: 0.24, nod: -0.2 }), set([-12, 2, 23], [-0.4, 0.1, 0.9], [0, 1, 0], [3.4, 10.4, 19.6], { lean: 0.22, drop: 1.8, nod: 0.3, sway: 2.4 }), set([-12, 2, 23], [-0.4, 0.1, 0.9], [0, 1, 0], [6, 9, 26], { lean: 0.12, drop: 1.2, nod: 0.1, sway: 1.4 })][f];
    case 'grab': return [set([-15, 2, 32], [-0.6, 0, 0.8], [0.8, 0, 0.6], [15, 2, 32], { lean: -0.06 }), set([-18, -2, 37], [-0.7, -0.1, 0.7], [0.7, 0, 0.7], [18, -2, 37], { lean: -0.24, nod: -0.3 }), set([-5, 13, 22], [0.7, 0.66, 0.1], [0.6, -0.7, 0], [6, 13, 22], { lean: 0.36, drop: 2.4, sway: 2.4 }), set([-4, 12, 20], [0.76, 0.6, 0.1], [0.6, -0.7, 0], [6, 12, 20], { lean: 0.34, drop: 2.6, sway: 1.4 })][f];
    case 'guard': return set([-9, 6, 30], [0.2, 0.1, 0.97], [0.9, 0.3, 0], [8, 7, 34], { nod: -0.24 });
    case 'stagger': return reel(f, { handR: [-13, 4, 14 - f * 3], dir: [-0.5, 0.6, -0.4], edge: [0, 0, 1], handL: [11, 6, 14], lean: 0.44 + f * 0.16, drop: 4 + f * 3, nod: 0.5 });
    case 'down': return set([-12, 1, 14], [-0.2, 0.1, -0.97], [1, 0, 0], [12, 1, 14], { lean: 0 });
    default: { const g = set([-11.6, 3, 21], [-0.2, -0.62, 0.76], [0.2, 0.7, 0.6], [10.4, 5, 21], { lean: 0.16, drop: 0.6 }); stride(g, f, 5.4, 2.6); const s = Math.sin((f / 4) * 6.2832); g.handL = [10.4, 5 + s * 2.6, 21 + Math.max(0, s) * 2]; g.handR = [-11.6, 3 - s * 1.4, 21]; return g; }
  }
}

export const HEARTWARD: BossArt = {
  r: 1.9, half: 36, height: 67, span: { sweep: 44, grab: 38 }, mats, n: { walk: 4, sweep: 4, slam: 4, heave: 4, downbeat: 5, upbeat: 4, grab: 4, guard: 1, stagger: 2, down: 3 }, laid: 20,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 18.4, waist: 20.4, sho: 34, head: 37.4, wide: 10 }), pk = (i: number): number => [BONE, BONE2, BONE][i % 3];
    // 竹馬のような脚。脛に皮を巻き、足は二本の骨の杭。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.LegR : Part.LegL, ft = s < 0 ? g.footR : g.footL, t = b.T([s * 3.6, 0, 18]), kn: V3 = [ft[0] + s * 0.6, (t[1] + ft[1]) / 2 + 2.4 + g.drop * 0.8, (t[2] + ft[2]) / 2 + 1], an: V3 = [ft[0], ft[1] - 0.4, ft[2] + 2]; bundle(m, part, t, kn, 2, 4, pk, CORD, s); m.ell(part, kn, 2.3, 2.3, 2.4, BONE2); bundle(m, part, kn, an, 1.6, 3, pk, CORD, s + 1); m.cap(part, lerp3(kn, an, 0.34), lerp3(kn, an, 0.72), 2, CLOTH); for (const q of [-1, 1]) m.cap(part, an, [ft[0] + q * 1.5, ft[1] + 3.6, 0.9], 0.9, BONE2); m.cap(part, an, [ft[0], ft[1] - 3, 0.9], 0.85, BONE3); }
    // 骨盤と、垂れた前後の布。
    b.barrel(17, 20.6, (k) => [5.8 - k * 1.8, 3.6 - k * 0.8], BONE2); for (const d of [1, -1]) { const o = b.T([0, d * 3.4, 18.6]), L = Math.max(5, o[2] - (d > 0 ? 7 : 4)); m.fill(Part.Extra, [o[0] - 4, o[1] - 7, o[2] - L], [o[0] + 4, o[1] + 7, o[2] + 0.6], (x, y, z) => { const k = (o[2] - z) / L, c = o[1] + d * 0.8 + (d > 0 ? g.sway * 0.8 : -g.sway * 2.4) * k * k, X = x - o[0]; return Math.abs(X) > 3.2 - k * 0.6 || Math.abs(y - c) > 0.7 || k > 1 - hsh(Math.round(X), d, 1, 2) * 0.3 ? 0 : Math.sin(X * 1.8) < -0.3 ? CLOTH2 : CLOTH; }); }
    // 背骨：腰から首まで、塊が一つずつ見える。
    for (let i = 0; i < 9; i++) { const c = b.T([0, -3.4 - Math.sin(i * 0.36) * 2.6, 19.6 + i * 1.8]); m.ell(Part.Body, c, 1.9, 1.7, 1, i % 2 ? BONE : BONE2); m.cap(Part.Body, c, add(c, [0, -2.2, -0.4]), 0.7, BONE2); }
    // がらんどうの胸の籠。前は胸骨で留まり、間から向こうが見える。
    for (let i = 0; i < 5; i++) { const z = 21.6 + i * 2.95, k = Math.sin(0.7 + (i / 4) * 1.7), rx = 11.6 * k, ry = 8.6 * k; for (const s of [-1, 1]) { let q: V3 | null = null; for (let j = 0; j <= 12; j++) { const a = (j / 12) * 2.9 + 0.14, e: V3 = b.T([s * Math.sin(a) * rx, -Math.cos(a) * ry + 0.4 - 0.6, z + 1.2 - Math.sin(a * 0.5) * 2.6]); if (q) m.cap(Part.Body, q, e, 0.8 - j * 0.012, j < 5 ? BONE3 : i % 3 === 1 ? BONE2 : BONE); q = e; } } } b.tcap([0, 7, 20.8], [0, 7.4, 33], 1.15, BONE2);
    for (const s of [-1, 1]) { b.tcap([s * 1, 6.4, 33.6], [s * 10, 0.6, 35], 1.3, BONE); b.tcap([s * 3, -3.4, 33.4], [s * 9.4, -2.6, 34.6], 1.5, BONE2); for (let i = 0; i < 4; i++) b.tcap([s * (4 + i), -2, 34 - i * 0.6], [s * (6 + i * 0.6), 3.4, 32.6 - i * 2], 0.6, i % 2 ? SINEW : SINEW2); }
    // 籠の中に吊った、小さな鳥の骨。
    { const t = b.T([0, 0.6, 33]), c: V3 = [t[0], t[1] + g.sway * 0.5, t[2] - 6]; m.cap(Part.Extra, t, add(c, [0, 0, 2]), 0.42, CORD, true); m.cap(Part.Extra, add(c, [0, -1.8, 0]), add(c, [0, 1.6, 0.4]), 1.5, BIRD); m.ell(Part.Extra, add(c, [0, 3, 1.8]), 1.25, 1.35, 1.25, BIRD); m.cap(Part.Extra, add(c, [0, 4, 1.8]), add(c, [0, 5.4, 1.4]), 0.5, WAX, true); for (const s of [-1, 1]) { m.cap(Part.Extra, add(c, [s * 0.8, 0, 0.8]), add(c, [s * 4.4, -1.2, 2.4]), 0.65, BIRD, true); m.cap(Part.Extra, add(c, [s * 4.4, -1.2, 2.4]), add(c, [s * 5, -2, -1.6]), 0.55, FEATH, true); } }
    // 頭：肩より低く沈んだ小さな頭蓋。両耳は、溶けた蝋で塞いである。鳥の羽の頭巾。
    m.cap(Part.Head, b.T([0, -2.6, 34]), b.H([0, 0, 37]), 1.5, BONE2); b.hball([0, 1, 38.6], 3.2, 3.5, 3.4, BONE); b.hball([0, 3.2, 36.4], 2, 1.7, 1.3, BONE2); for (const s of [-1, 1]) { b.hball([s * 1.4, 3.7, 38.8], 1, 1, 1, VOID); m.ell(Part.Head, b.H([s * 3.3, 0.6, 38.2]), 1.4, 1.7, 1.8, WAX); m.cap(Part.Head, b.H([s * 3.8, 0.8, 37.4]), b.H([s * 3.9, 1, 34.4]), 0.7, WAX); } b.eyes(1.4, 4.5, 38.7, EYE); for (let i = -2; i <= 2; i++) m.cap(Part.Head, b.H([i * 0.7, 4.7, 36.5]), b.H([i * 0.7, 4.6, 35.4]), 0.3, VOID, true);
    // 深くかぶった頭巾は、後ろへ尖って垂れる。先に、籠の鳥の羽が二枚だけ結んである。
    b.head([-5.4, -6.6, 34.6], [5.4, 5.4, 45], (x, y, z) => { const dz = z - 38.8, q = Math.hypot(x / 4.7, (y - 0.2) / 5, dz / (dz > 0 ? 5 : 4.6)), face = y > 1 && z < 40.6 + Math.abs(x) * -0.3 && Math.abs(x) < 3.5; return q < 1 && q > 0.74 && !face ? (Math.sin(x * 1.5 + z * 0.4) < -0.35 ? CLOTH2 : CLOTH) : 0; }, Part.Extra);
    { const o = b.H([0, -3.4, 41]), k = add(o, [0, -4.4 - g.sway * 0.3, -2.4]), e = add(k, [0, -1 - g.sway * 0.4, -5.4]); m.cap(Part.Extra, o, k, 2.2, CLOTH); m.cap(Part.Extra, k, e, 1.4, CLOTH2); for (const s of [-1, 1]) m.cap(Part.Extra, e, add(e, [s * 1.3, -0.6 - g.sway * 0.4, -5]), 0.75, s < 0 ? FEATH : BIRD, true); }
    // 打面の法線と撥頭から手首の位置を逆算する。前屈みでも撥が太鼓の下を通らない。
    const skin = b.T([4.4, 6.8, 18.4]), face = norm([0.14, 0.8, 0.58]);
    const strike = p === 'downbeat' && f === 3, rim = p === 'upbeat' && f === 2;
    const stick = strike ? norm([-0.66, -0.26, -0.7]) : rim ? norm([-0.86, -0.14, -0.48]) :
      p === 'upbeat' ? norm(f === 1 ? [-0.4, 0.04, 1] : [-0.85, 0.5, -0.16]) :
      p === 'heave' && f >= 2 ? norm([0.1, 0.5, -0.6]) : norm([0.1, 0.62, 0.74]);
    if (strike || rim) {
      const where = add(add(skin,mul(face,4.1)),rim ? [3.5,-0.6,0] : [0,0,0]);
      g.handL = add(where, mul(stick,-7.4));
    }
    // 腕：長い骨に、赤い筋だけが残る。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ArmR : Part.ArmL, sh = b.T([s * 10.4, -0.6, 34]), h = s < 0 ? g.handR : g.handL, el = add(lerp3(sh, h, 0.5), [s * 2.8, -2, -1.6]); m.ell(part, sh, 3, 3, 2.7, BONE2); bundle(m, part, sh, el, 1.8, 3, pk, CORD, s); m.ell(part, el, 2, 2, 2, BONE); bundle(m, part, el, h, 1.5, 3, pk, CORD, s + 1); m.cap(part, add(sh, [0, 1.4, 0]), lerp3(sh, el, 0.8), 0.9, SINEW); m.cap(part, el, lerp3(el, h, 0.8), 0.8, SINEW2); m.ell(part, h, 1.9, 1.9, 1.9, BONE); }
    // 腰の小太鼓。
    { const c = skin, n = face; for (let i = 0; i <= 6; i++) disc(m, Part.ItemL, add(c, mul(n, i * 0.95 - 4)), n, i === 0 || i >= 5 ? 5 : 4.3, 1.1, (q, a) => (i === 6 ? (q > 0.82 ? SINEW2 : q < 0.24 ? HIDE2 : HIDE) : Math.abs(Math.sin(a * 4 + i * 0.5)) < 0.25 ? CORD : i === 0 || i === 5 ? SINEW2 : WOOD)); b.tcap([-6, 4, 33], [2, 8, 21], 0.6, HIDE2, Part.Extra); }
    // 撥：先に皮を巻いた大腿の骨。
    { const h = g.handL, d = stick; m.cap(Part.ItemL, add(h, mul(d, -2.6)), add(h, mul(d, 6)), 0.85, BONE2); m.ell(Part.ItemL, add(h, mul(d, 7.4)), 2.1, 2.1, 2.1, HIDE2); disc(m, Part.ItemL, add(h, mul(d, 5.6)), d, 1.7, 0.9, () => CORD); }
    // あばらの鎌刃：巨人のあばら一本を研いだ、反った刃。
    const a = b.hold(g.handR, g.dir, g.edge); a.rod(-7, 7, 1.05, WOOD); for (const t of [-6, -1.4, 3, 6.4]) a.rod(t, t + 1, 1.45, CORD); a.slab(6, 31, 0.95, (t) => { const q = (t - 6) / 25, c = Math.sin(q * 2.2) * 5.4 - q * 0.8, w = 2 * (1 - q ** 3) + 0.35; return [c - w, c + w]; }, (t, u) => { const q = (t - 6) / 25, c = Math.sin(q * 2.2) * 5.4 - q * 0.8, w = 2 * (1 - q ** 3) + 0.35; return u - c > w - 0.95 ? EDGE : c - u > w - 0.7 ? BONE3 : hsh(t * 0.6, u, 0, 4) < 0.12 ? S.BLOOD : BONE; });
  },
};
