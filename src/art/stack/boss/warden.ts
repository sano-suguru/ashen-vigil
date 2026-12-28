// 門扉の守備長（狼煙の砦）。命令どおり門を開けず、内の者を閉じ込めたまま死んだ（story.ts の命令書と壁の傷）。
// 輪郭：外した門扉の片側を左腕に鎖で縛り付け、閂の角材を得物に持つ。肩当ては胸壁の形。背には門の巻き上げ機。
// 扉の裏には、内側から引っ掻いた爪の跡。胸当ての裏の鍵は、破れた所から覗く。
// 形態が進むと扉が割れ（warden:1）、鎖に残った端だけを引きずって、閂を両手で振る。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, Arm, S, mul, norm } from '../arms';
import { Body, R, heavySwing, reel, rig, stride, type BossArt, type Rig } from './body';

const IRON = 32, IRON2 = 33, OAK = 34, OAK2 = 35, SEAM = 36, STRAP = 37, CLAW = 38, EYE = 39, VOID = 40, MAIL = 41, TAB = 42, TAB2 = 43, CHAIN = 44, BEAM = 45, BEAM2 = 46;
const mats = ARM_MATS.slice();
mats[IRON] = { r: R(0x8d8f8c, 0x62666a, 0x3f4349, 0x24272c) }; mats[IRON2] = { r: R(0x86705c, 0x5f4c3e, 0x3e322a, 0x241d1a) }; mats[OAK] = { r: R(0x8a6b48, 0x674d33, 0x443323, 0x2a2017) }; mats[OAK2] = { r: R(0x76593b, 0x553f2a, 0x39291c, 0x231a13) };
mats[SEAM] = { r: R(0x33271c, 0x261d15, 0x1a140f, 0x120e0b) }; mats[STRAP] = { r: R(0x5e626a, 0x42464d, 0x2b2e34, 0x1a1c20) }; mats[CLAW] = { r: R(0xd8bf94, 0xb4976a, 0x80694a, 0x4e4030) }; mats[EYE] = { r: R(0xff9a4a, 0xff9a4a, 0xff9a4a, 0xff9a4a), flat: 0xff8a3c, glow: true };
mats[VOID] = { r: R(0x0a090a, 0x0a090a, 0x0a090a, 0x0a090a), flat: 0x0a090a }; mats[MAIL] = { r: R(0x5c5b58, 0x413f3e, 0x2b2a2a, 0x1a1919) }; mats[TAB] = { r: R(0x7a3a2c, 0x5a2a21, 0x3b1c18, 0x231110) }; mats[TAB2] = { r: R(0x5c3a2c, 0x432a21, 0x2c1c17, 0x1b1210) };
mats[CHAIN] = { r: R(0x9a8a78, 0x6c5c4e, 0x443a32, 0x28221e) }; mats[BEAM] = { r: R(0xa8875c, 0x7f6340, 0x55412a, 0x35281b) }; mats[BEAM2] = { r: R(0x8c6e49, 0x685033, 0x453422, 0x2a2016) };

/** 扉の中心・上の向き・幅の向き（外側の面は 上×幅 の向き）。 */
interface Leaf { c: V3; up: V3; w: V3 }
const SIDE: Leaf = { c: [10.2, 5, 15.4], up: [0.1, -0.06, 1], w: [0.72, -0.66, 0] };
// 閂に左手を添える。両手を寄せて振る時と、手を広げて柄を押しつける時で支え方も変わる。
function brace(g: Rig, length: number): [Rig, Leaf] {
  g.dir = norm(g.dir);
  g.handL = add(g.handR,mul(g.dir,length));
  g.edge = Math.abs(g.dir[2]) > 0.8 ? [0,1,0] : [0,0,1];
  return [g,SIDE];
}

function pose(p: string, f: number, bare: boolean): [Rig, Leaf] {
  const at = (g: Rig, c: V3, up: V3, w: V3): [Rig, Leaf] => { g.handL = add(c, [0, -1.6, 1]); return [g, { c, up, w }]; };
  switch (p) {
    // 割れた後の近間。胸の前に横たえた閂で、敵を遠くへ押し戻す。
    case 'attack': if (bare) return brace(rig({
      handR: [[-11,4,14],[-9,6.8,22],[-8.2,13.8,19],[-10,11,16]][f] as V3,
      dir: [1,[-0.2,0.06,0.03,0.15][f],[0.56,0.14,-0.04,-0.17][f]],
      footR: [-4,-4,0], footL:[4,[1,2,8,6.5][f],0], nod:-0.17,
      lean:[0.03,-0.19,0.31,0.24][f], drop:[1,2,1.4,2.1][f],
    }),15.4);
    // 扉ごと体を捨てて打つ：引いて、突き出す。
    { const g = rig({ drop: [1.2, 2.4, 1.4, 1.8][f], lean: [0, -0.1, 0.34, 0.3][f], twist: [0.4, 0.75, -0.5, -0.4][f], footL: [3.6, [1, -1, 7, 7.4][f], 0], footR: [-3.8, [-1.6, -3.4, -4.4, -4.6][f], 0], handR: [-10.4, [-1, 1, -3.4, -3][f], 15], dir: [-0.42, [-0.3, -0.1, -0.7, -0.7][f], 0.8] });
      return at(g, ([[7, 5.4, 16], [8.6, 2.4, 16.4], [1.6, 13.6, 17], [1, 12.8, 16]] as V3[])[f], [0, [-0.1, -0.24, 0.12, 0.16][f], 1], ([[0.9, -0.42, 0], [0.7, -0.7, 0], [1, 0.06, 0], [1, 0.12, 0]] as V3[])[f]); }
    // 扉の陰に沈み込む。駆け出す前の構え。
    case 'crouch': if (bare) { const g = rig({ drop: 3.4 + f, lean: 0.4, nod: -0.2, footL: [3.8, 5.4, 0], footR: [-4, -5.4, 0], handR: [-4, -1.4 - f * 1.4, 14], dir: [0.12, 1, 0.04], edge: [0, 0, 1] }); g.handL = add(g.handR, [2.4, 7, 0.4]); return [g, SIDE]; }
      return at(rig({ drop: 3.6 + f * 1.4, lean: 0.36 + f * 0.1, twist: -0.3, nod: -0.24, footL: [3.8, 5.4, 0], footR: [-4, -5.4 - f, 0], handR: [-9.4, -4.6, 13], dir: [-0.2, -0.94, 0.3] }), [1.6, 10 - f * 1.4, 14], [0, 0.18, 1], [1, 0, 0]);
    case 'run': { const g = rig({ lean: 0.42, nod: -0.24, footR: [-3.4, 0, 0], footL: [3.4, 0, 0], twist: -0.2 }); stride(g, f, 8, 3.4); g.drop += 1.6; if (bare) { g.handR = [-4, 2, 15]; g.dir = [0.12, 1, 0.04]; g.edge = [0, 0, 1]; g.handL = [-1.6, 9, 15.4]; return [g, SIDE]; } g.handR = [-9.4, -4, 14]; g.dir = [-0.2, -0.94, 0.3]; return at(g, [1.4, 12.6, 14.6 + (f % 2) * 0.8], [0, 0.22, 1], [1, 0, 0]); }
    // 頭上で閂を立て、石突を地へ落として波を起こす。手を先端まで滑らせない。
    case 'slam': if (bare) return brace(rig({
      handR: [[-8,7,27],[-1.4,8,37],[-0.9,11,24],[-0.7,11,23.6]][f] as V3,
      dir: [[0.54,0.15,-0.83],[0.05,0.03,-1],[0.04,0.11,-1],[0.05,0.1,-1]][f] as V3,
      footL:[4.5,3,0], footR:[-4.5,-1,0], lean:[0.02,-0.1,0.34,0.41][f],
      drop:[1,0.2,4.6,4.2][f], nod:[0.04,0.21,-0.31,-0.2][f],
    }),7.2);
    // 扉を頭の上へ持ち上げ、地へ叩き付ける。
    { const g = rig({ drop: [1, 0.6, 3.4, 4][f], lean: [-0.06, -0.24, 0.5, 0.56][f], footL: [3.8, 3, 0], footR: [-3.8, -3, 0] }), c = ([[0, 5, 30], [0, -1.6, 36], [0, 13.6, 6], [0, 13.4, 3.4]] as V3[])[f]; const r = at(g, c, ([[0, -0.6, 0.8], [0, -0.95, 0.3], [0, 0.95, -0.12], [0, 1, 0]] as V3[])[f], [1, 0, 0]); g.handL = add(c, f < 2 ? [5, 0, -2] : [5, -7.6, 1.6]); g.handR = add(c, f < 2 ? [-5, 0, -2] : [-5, -7.6, 1.6]); g.dir = [-1, 0.1, 0]; return r; }
    case 'guard': if (bare) return [rig({ drop: 0.6, footR: [-4, 0, 0], footL: [4, 0.6, 0], handR: [-0.8, 7.4, 21.6], handL: [0.8, 7.6, 23.4], dir: [0, 0.03, -1], edge: [1, 0, 0] }), SIDE];
      return at(rig({ drop: 1.8, lean: 0.16, footL: [4, 2, 0], footR: [-4, -1.4, 0], handR: [-10, 0.4, 15.6], dir: [-0.1, 0.1, 1] }), [1.4, 9, 14.4], [0, -0.02, 1], [1, 0, 0]);
    case 'horn': return at(rig({ drop: 0.4, lean: [-0.02, -0.16][f] ?? -0.16, nod: -0.25, handR: [-3.4, 7, 28], dir: [-0.2, 0.9, 0.42] }), SIDE.c, SIDE.up, SIDE.w);
    case 'sweep': { const g = heavySwing('sweep', f); return [g, SIDE]; }
    // 初打の終わりの位置から手首を返し、足元を払って反対側へ掬い上げる。
    case 'backhand': return brace(rig({
      handR:[[6,6,16],[5,3,12],[1,9,14],[-4,6,24]][f] as V3,
      dir:[[0.94,-0.25,-0.15],[0.8,-0.46,-0.38],[-0.28,0.92,-0.17],[-0.75,0.1,0.65]][f] as V3,
      footL:[4,6,0], footR:[-4,[-4,-2,4,5][f],0], twist:[0.7,0.98,-0.24,-0.62][f],
      lean:[0.22,0.38,0.26,0.03][f], drop:[2,3.1,2.4,0.4][f], sway:-1.4,
    }),5.1);
    // 跳ぶ瞬間は脚を縮め、重い閂の腹を押しつけるように着地する。
    case 'leap': return brace(rig({
      handR:[[-11,5,12],[-10,3,33],[-9,12,5],[-9,11,4]][f] as V3,
      dir:[1,[0.13,-0.34,0.06,0][f],[0.2,0.44,-0.14,-0.07][f]],
      footL:[4,4,f===1?5:0], footR:[-4,f===1?-7:-3,f===1?8:0],
      drop:[4,0.1,6.4,5.5][f], lean:[0.43,-0.23,0.75,0.71][f], twist:f===1?-0.4:0, nod:-0.22,
    }),16.2);
    case 'chop': { const g = heavySwing('chop', f); return [g, SIDE]; }
    case 'stagger': { const g = reel(f, { handR: [-11, 1, 12], dir: [-0.5, 0.4, -0.77] }); return at(g, [12.4, 1 - f, 13], [0.34, -0.1, 0.94], [0.8, -0.6, 0]); }
    case 'down': return at(rig({ handR: [-10.4, 0.8, 12], dir: [-0.1, 0.1, -0.98] }), [11, 1, 15], [0.1, 0, 1], [1, 0, 0]);
    default: { const g = rig({ lean: 0.14, footR: [-3.4, 0, 0], footL: [3.4, 0, 0] }); stride(g, f, 3.8, 1.8); const s = Math.sin((f / 4) * 6.2832);
      if (bare) { g.lean = 0.3; g.handR = [-8.6, 2 - s, 12.6]; g.dir = [-0.3, -0.86, -0.36]; g.edge = [0, 0, 1]; g.handL = [9.6, 1.4 + s * 2, 11.6]; return [g, SIDE]; }
      g.handR = [-9.4, 0.8 - s * 1.4, 15.4]; g.dir = [-0.34, -0.22, 0.9]; return at(g, [8.4, 8 + s * 0.6, 14.6 + Math.abs(s) * 0.5], [0.03, -0.04, 1], [0.9, -0.42, 0]); }
  }
}

/** 門扉の片側。鉄の帯が三本、上の角は拱に合わせて丸い。裏は爪の跡。 */
function leaf(a: Arm, broken: boolean): void {
  const W = 7, H = 13.4;
  a.slab(-H, H, 1.05, (t) => {
    if (broken) { const j = hsh(t * 0.5, 0, 0, 3) * 2.4; return t < -1 ? [W * 0.1 - j, W] : t < 5 ? [W * 0.42 + j * 0.6 + (t + 1) * 0.3, W] : null; }
    const arch = t > 4 ? -W + (1 - Math.sqrt(Math.max(0, 1 - ((t - 4) / (H - 4)) ** 2))) * W * 1.7 : -W; return [arch, W];
  }, (t, u, v) => {
    const k = Math.floor((u + W) / 2.34), e = (u + W) / 2.34 - k; const strap = [-9.4, -1, 7.4].some((s) => Math.abs(t - s) < 1.15);
    if (v < 0) { // 裏：閂の受け金と、下へ走る爪の跡
      if (Math.abs(t - 2) < 0.9 && !broken) return STRAP; const g = ((u * 1.1 + t * 0.16) % 1.7 + 1.7) % 1.7; if (g < 0.55 && t < 6 - hsh(u, 0, 0, 2) * 5 && t > -8 + hsh(u, 1, 0, 2) * 5) return CLAW;
      return e < 0.13 ? SEAM : hsh(u, 0, t * 0.3, 1) < 0.3 ? OAK2 : OAK;
    }
    if (strap) return Math.abs((((u + W) % 2.8) - 1.4)) < 0.5 && Math.abs(t - Math.round((t + 1) / 8.4) * 8.4 + 1) < 0.5 ? S.STEEL : hsh(u, t, 0, 4) < 0.24 ? S.RUST : STRAP;
    if (!broken && Math.hypot(t + 5, u + 3.6) < 1.7 && Math.hypot(t + 5, u + 3.6) > 0.9) return S.STEEL;
    if (Math.abs(u) > W - 0.7) return STRAP; if (e < 0.13) return SEAM; return hsh(k, 0, t * 0.35, k + 5) < 0.3 ? OAK2 : OAK;
  });
}
/** 閂の角材。両の端に鉄の沓。 */
function bar(a: Arm, back: number, len: number): void {
  a.slab(-back, len, 1.45, () => [-1.45, 1.45], (t, u, v) => { const end = t > len - 3.6 || t < -back + 2; if (end) return hsh(t, u, v, 3) < 0.25 ? S.RUST : t > len - 0.8 || Math.abs(u) > 1 && Math.abs(v) > 1 ? S.STEEL : STRAP; if (Math.abs(t - len * 0.6) < 0.8) return STRAP; return hsh(u, v, t * 0.3, 6) < 0.32 ? BEAM2 : BEAM; });
  a.rod(len - 3, len - 3, 0.7, S.STEEL, -2.4, 2.4);
}

const make = (bare: boolean): BossArt['make'] => (m, p, f) => {
  const [g, lf] = pose(p, f, bare), b = new Body(m, g, { hip: 14.6, waist: 17.4, sho: 26.4, head: 29, wide: 8.6 });
  b.legs({ thigh: 2.7, shin: 2.3, mat: MAIL, low: IRON, boot: IRON2, foot: 2.5, hipX: 3.2 });
  for (const s of [-1, 1]) { const ft = s < 0 ? g.footR : g.footL; if (!g.kneel) m.ell(s < 0 ? Part.LegR : Part.LegL, [ft[0] + s * 0.4, ft[1] * 0.55 + 2 + g.drop * 0.8, 8.4 - g.drop * 0.3 + ft[2] * 0.5], 2.5, 2.1, 2.2, IRON); }
  // 胴：砦の壁のように角ばった胸当て。左の脇は内から破れ、裏に縫い付けた鍵が覗く。
  b.barrel(16.6, 27.6, (k) => [6.8 + Math.sin(k * 2.7) * 1.7, 4.8 + Math.sin(k * 2.4) * 1.5], (x, y, z) => {
    if (y > 2) { const hx = x - 2, hz = z - 22.4; if (Math.hypot(hx, hz * 0.8) < 3 - hsh(x, 0, z, 3) * 0.8) return VOID; if (Math.hypot(hx, hz * 0.8) < 3.5) return IRON2; }
    if (Math.abs(((z - 16.6) % 3.6) - 0.3) < 0.3) return STRAP; if (Math.abs(x) < 0.4 && y > 0) return STRAP; return hsh(x * 0.4, y * 0.4, z * 0.4, 5) < 0.2 ? IRON2 : IRON;
  }, Part.Body, 3.4);
  { const c = b.T([2, 6.2, 22.4]), u = b.T([2, 6.2, 26.4]), up = norm([u[0] - c[0], u[1] - c[1], u[2] - c[2]]), k = new Arm(m, Part.Extra, c, [-up[0], -up[1], -up[2]], [1, 0, 0]); k.rod(-1.6, 2.2, 0.5, S.GOLD); k.rod(-2.4, -2.4, 0.95, S.GOLD); k.rod(2, 2, 0.45, S.GOLD, 0, 1.2); k.rod(1.1, 1.1, 0.45, S.GOLD, 0, 1); }
  // 裾：鎖かたびらと、燃え残った隊の陣羽織。
  b.barrel(11.4, 17.2, (k) => [8 - k * 0.8, 5.8 - k * 0.7], (x, _y, z) => ((Math.floor(z * 1.4) + Math.floor(x * 1.4 + 40)) % 2 ? MAIL : STRAP));
  { const hz = b.T([0, 6.2, 17]), ln = 12; m.fill(Part.Extra, [-4.4, hz[1] - 4, hz[2] - ln], [4.4, hz[1] + 6, hz[2] + 0.4], (x, y, z) => { const q = (hz[2] - z) / ln, fr = hz[1] - 0.2 + q * (0.6 + g.sway * 0.6); if (Math.abs(x) > 3.6 + q * 0.6 || Math.abs(y - fr) > 0.6 || q > 0.95 - hsh(x * 0.9, 0, 1, 4) * 0.34) return 0; return Math.abs(x) < 0.7 || Math.abs(q - 0.35) < 0.06 ? S.PALE : hsh(x, 0, z * 0.5, 3) < 0.24 + q * 0.3 ? TAB2 : TAB; }, true); }
  b.barrel(16.4, 18.2, () => [7.6, 6], S.HIDE);
  // 背：門の巻き上げ機。鎖の胴と、両の端の取っ手。
  { const l = b.T([-7.4, -7, 21.6]), r = b.T([7.4, -7, 21.6]); m.cap(Part.Extra, l, r, 2.6, (x, _y, z) => (Math.abs(((x + 40) % 1.7) - 0.85) < 0.45 ? CHAIN : (Math.floor(z) + Math.floor(x)) % 3 ? S.RUST : S.DARK)); for (const e of [-1, 1] as const) { const c = b.T([e * 8, -7, 21.6]); m.disk(Part.Extra, c, [1, 0, 0], 4.2, 1.2, (_x, y, z, rr) => (rr > 0.72 || Math.abs(y - c[1]) < 0.7 || Math.abs(z - c[2]) < 0.7 ? OAK : 0)); }
    for (const e of [-1, 1]) b.line([b.T([e * 4, -8.4, 23.4]), b.T([e * 4.6, -3.4, 29.6]), b.T([e * 4.2, 5, 26.6]), b.T([e * 3, 6.9, 19]), b.T([e * 6, 4.6, 17])], 0.75, (i) => (i % 2 ? CHAIN : S.DARK)); }
  // 肩当て：胸壁の形。
  b.arm(-1, { up: 2.5, fore: 2.3, mat: MAIL, low: IRON, hand: IRON2, fist: 1.9 }); const el = b.arm(1, { up: 2.5, fore: 2.3, mat: MAIL, low: IRON, hand: IRON2, fist: 1.9 });
  for (const s of [-1, 1] as const) { const k = s < 0 ? 1 : 0.88, cx = s * 10.2; b.torso([cx - 4.4 * k, -4.4 * k, 22.6], [cx + 4.4 * k, 4.4 * k, 31], (x, y, z) => { const u = Math.abs(x - cx) / k, v = Math.abs(y) / k, o = z > 26.2 ? 4.2 : 3.4; if (u > o || v > o) return 0; if (z > 28.4) { if (u < 2.8 && v < 2.8) return z < 29.6 ? IRON2 : 0; if (u < 1.2 || v < 1.2) return 0; } if (Math.abs(z - 26.4) < 0.4) return STRAP; return (Math.floor((x + y + 40) / 2.2) + Math.floor(z / 1.6)) % 4 === 0 ? IRON2 : IRON; }, s < 0 ? Part.ArmR : Part.ArmL); }
  // 兜：門楼の形。面頬は落とし格子で、奥に目だけが灯る。
  b.head([-3.9, -4, 27], [3.9, 4.4, 36.4], (x, y, z) => { const u = Math.abs(x), v = Math.abs(y), o = z > 33.4 ? 3.9 : 3.4; if (u > o || v > o || u + v > o * 1.62) return 0; if (z > 34.8) { if (u < 2.6 && v < 2.6) return 0; const q = Math.atan2(y, x); if (Math.abs(((q * 4) / 3.1416 + 8.5) % 1 - 0.5) > 0.3) return 0; }
    if (y > 2 && u < 2.5 && z > 28 && z < 33) { if (u < 2.5 - Math.max(0, z - 31.6) * 0.9) { const gx = Math.abs(((x + 10) % 1.6) - 0.4) < 0.32, gz = Math.abs(((z + 0.4) % 1.9) - 0.4) < 0.3; return y > 3 ? (gx || gz ? STRAP : -1) : VOID; } } if (Math.abs(z - 33.6) < 0.4) return STRAP; return hsh(x * 0.5, y * 0.5, z * 0.5, 9) < 0.2 ? IRON2 : IRON; });
  b.eyes(1.2, 3.1, 31, EYE);
  // 左腕の扉（割れた後は、鎖に残った端）。
  if (!bare) { leaf(new Arm(m, Part.ItemL, lf.c, lf.up, lf.w), false); const h = g.handL; b.line([add(el, [0, 0, 1]), h, add(h, [1.4, 0.4, -3]), add(h, [2, 0.6, -7])], 0.7, (i) => (i % 2 ? CHAIN : S.DARK), Part.ItemL); }
  else { const h = p === 'walk' || p === 'stagger' || p === 'down' || p === 'horn' ? g.handL : el, a = new Arm(m, Part.ItemL, add(h, [1.6, 0.6, -3.4]), [0.24, 0.1 - g.sway * 0.08, 0.95], [-0.6, 0.8, 0]); leaf(a, true); b.line([h, add(h, [1.6, -1, -5]), add(h, [2.4, -2 - g.sway, -9])], 0.7, (i) => (i % 2 ? CHAIN : S.DARK), Part.ItemL); }
  if (p === 'horn') { const h = b.H([0, 5, 30]), e = add(h, [-3, 9.6, 5]); m.cap(Part.ItemR, h, lerp(h, e, 0.5), 1, S.BONE); m.cap(Part.ItemR, lerp(h, e, 0.5), e, 1.7, S.BONE); m.ell(Part.ItemR, e, 2.3, 2, 2.3, S.BRONZE); }
  else if (p !== 'slam' || bare) bar(b.hold(g.handR, g.dir, g.edge), p === 'guard' ? 4 : bare ? 5 : 6, bare ? (p === 'guard' ? 20 : 24) : 17);
  if (bare && p !== 'walk' && p !== 'stagger' && p !== 'down' && p !== 'horn') m.ell(Part.ArmL, g.handL, 2, 2, 2, IRON2);
};
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const WARDEN: BossArt = { r: 2.05, half: 27, height: 60, mats, n: { walk: 4, attack: 4, crouch: 2, run: 4, slam: 4, guard: 1, horn: 2, stagger: 2, down: 3 }, laid: 22, make: make(false) };
/** 扉が割れた後。 */
export const WARDEN_BARE: BossArt = { r: 2.05, half: 32, height: 60, span: { sweep: 33, backhand: 34 }, mats, n: { walk: 4, attack: 4, slam: 4, sweep: 4, backhand: 4, chop: 4, leap: 4, guard: 1, crouch: 2, run: 4, horn: 2, stagger: 2, down: 3 }, laid: 22, make: make(true) };
