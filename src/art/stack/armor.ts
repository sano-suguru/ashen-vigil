// 中身のない鎧を積み重ねで作り込む。見本は前のドット絵（消した）。
//   錆びた古い鉄の部品が、それぞれ離れて宙に浮く：上へ尖る兜（目の切れ込みに霊気の光）、上が広く腰へ絞る胸当て（中央の稜・
//   腹の板の継ぎ目・首元の開き）、二段の草摺、大きく張り出した肩当て（胸から離れて浮く）、小手と籠手。腕はなく、籠手だけが
//   宙で長い剣を握る。部品の間と、腰の下でうねって消える長い尾に、淡い霊気が満ちる。
// 姿：歩き 4（浮き沈み、部品の間が息をするように開く）・縦斬り・小手が離れて回る二段の薙ぎ・構え・
//   よろめき 2（構えが尽きて崩れる：部品が落ちて重なり、霊気が弱まる）・倒れ（ばらばらに転がった鎧と、こぼれた灰）。
import { Model, Part, hsh, add, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const HA = 1, HA_D = 2, RUST = 3, SLIT = 4, GH1 = 5, GH2 = 6, GH3 = 7, BLADE = 8, BLADE_D = 9, ASH = 10;
const MATS: Mat[] = [];
MATS[HA] = { r: rp(0x5a5650, 0.26, 0.42) }; // 錆びた古い鉄
MATS[HA_D] = { r: (() => { const r = rp(0x5a5650, 0.26, 0.42); return [r[2], r[2], r[3], r[3]] as Ramp; })() }; // 板の継ぎ目
MATS[RUST] = { r: rp(0x7a5844, 0.18, 0.3) };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[GH1] = { r: R(0xc8f0dc, 0xc8f0dc, 0xc8f0dc, 0xc8f0dc), flat: 0xc8f0dc, glow: true }; // 霊気：明るい芯
MATS[GH2] = { r: R(0x86c8b0, 0x86c8b0, 0x86c8b0, 0x86c8b0), flat: 0x86c8b0, glow: true, dither: true };
MATS[GH3] = { r: R(0x5a9c8a, 0x5a9c8a, 0x5a9c8a, 0x5a9c8a), flat: 0x5a9c8a, glow: true, dither: true }; // 霊気：薄い外側
MATS[BLADE] = { r: rp(0x686a70, 0.3, 0.36) };
MATS[BLADE_D] = { r: (() => { const r = rp(0x686a70, 0.3, 0.36); return [r[1], r[2], r[3], r[3]] as Ramp; })() };
MATS[ASH] = { r: rp(0xa8a096, 0.2, 0.3) };

export type ArPose = 'walk' | 'attack' | 'spin' | 'reap' | 'guard' | 'stagger' | 'down';
export const AR_POSES: [ArPose, number][] = [['walk', 4], ['attack', 4], ['spin', 6], ['reap', 6], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function armor(pose: ArPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? scattered(r) : build(pose, f, r); cache.set(key, m); }
  return m;
}

function build(pose: ArPose, f: number, r: number): Model {
  const orbit = pose==='spin' || pose==='reap';
  const m = new Model(r, MATS, orbit || pose==='attack' ? 30 : 18, pose==='attack' ? 56 : 44);
  const broken = pose === 'stagger', k4 = f % 4;
  const bob = pose === 'walk' ? [0, 1, 1, 0][k4] : pose==='attack' ? [1,2,-3,-2][f]
    : pose==='spin' ? [-1,-1,0,1,2,1][f] : pose==='reap' ? [0,-1,-2,-3,-3,-1][f] : 0;
  const lift = broken ? 0.3 : 8 + bob, gap = broken ? 0 : pose === 'walk' ? 2 + (k4 % 2) : 2;
  const fauldB = 4 + lift - (broken ? 3.5 : 0), fauldT = fauldB + 3, brB = fauldT + gap + 1, brT = brB + 9, hB = brT + gap + 1, hT = hB + 6.5;
  const shX = 7 + gap;
  const tilt = broken ? (f ? 0.18 : -0.12) : 0; // 崩れる時は胸当てと兜が傾く
  // 草摺：二段の板、下ほど広がる。段の継ぎ目は深い陰。
  m.fill(Part.Body, [-6, -5, fauldB - 0.5], [6, 5, fauldT + 0.5], (x, y, z) => {
    if (z < fauldB || z > fauldT) return 0;
    const lower = z < fauldB + 1.6, rx = lower ? 4.3 : 3.4, ry = lower ? 2.8 : 2.3;
    const q = (x / rx) ** 2 + (y / ry) ** 2;
    if (q > 1 || q < 0.45) return 0;
    if (Math.abs(z - (fauldB + 1.6)) < 0.4) return HA_D;
    return z < fauldB + 0.5 && Math.abs(((x + 9) % 2) - 1) < 0.4 ? HA_D : HA;
  });
  // 胸当て：上は広い肩、腰へ絞る。中央の稜は明るい、腹の板の継ぎ目、錆の斑。首元の開き。
  const BW = [6, 6, 6, 5, 5, 4, 4, 3, 3, 3];
  m.fill(Part.Body, [-7, -5, brB - 1], [7, 5, brT + 1.5], (x, y, z) => {
    const lz = z - (y * Math.sin(tilt)), i = Math.floor(brT - lz);
    if (i < 0 || i > 9 || lz < brB) return 0;
    const hw = BW[i] + 0.4, hd = 2.4 - i * 0.06;
    if ((x / hw) ** 4 + (y / hd) ** 2 > 1) return 0;
    if (i === 0 && Math.abs(x) < 1.6 && y > -0.5) return SLIT; // 首元の開き
    if (Math.abs(i - 6) < 0.5) return HA_D;
    if (hsh(x, y, z, 201) < 0.1) return RUST;
    return HA;
  });
  m.cap(Part.Body, [0, 2.4, brT - 0.6], [0, 2.1, brB + 1.4], 0.55, HA); // 中央の稜
  if (!broken) m.feature([0, 0.6, brT + 0.2], [0, 0, 1], GH1); // 首元からのぞく霊気
  // 兜：上へ尖る。目の切れ込みに霊気の光、縦の稜、頂。
  m.fill(Part.Head, [-4, -4, hB - 0.5], [4, 4, hT + 1.5], (x, y, z) => {
    if (z < hB || z > hT + 1) return 0;
    const t = (z - hB) / (hT - hB), rad = t < 0.45 ? 3.0 : 3.0 * (1 - (t - 0.45) / 0.65);
    if (Math.hypot(x + (broken ? 0.6 : 0), y) > Math.max(0.6, rad)) return 0;
    if (y > 1.6 && Math.abs(z - (hB + 3.6)) < 0.45 && Math.abs(x) < 2.6) return SLIT;
    return Math.abs(x) < 0.45 && y > 0 ? HA : HA;
  });
  for (const sx of [-1.0, 1.0]) m.feature([sx, 2.9, hB + 3.6], [0, 1, 0], GH1);
  // 肩当て：大きく張り出し、胸から離れて浮く（上の縁は明るい二枚重ね）。
  for (const sd of [-1, 1]) {
    const pc: V3 = [sd * (shX - 1.2), 0, brT - 0.6 - (broken ? 2 : 0)];
    m.ell(Part.Extra, pc, 2.6, 2.8, 1.8, (_x, _y, z) => (Math.abs(z - pc[2]) < 0.35 ? HA_D : HA));
  }
  // 小手（宙に浮く一片）と籠手。右の籠手が長い剣を握る。左の籠手は開いて空。
  let hand: V3 = [-shX-0.5,1.4,brT-8-(broken?3:0)], dir: V3 = [-0.25,0.32,-0.91];
  if (pose==='attack') {
    // 一直線の振り下ろし。兜の上で剣先を後ろに倒し、着地とともに刃が前へ走る。
    hand = [[-8,3,32],[-3.4,0,39],[-1.6,9,16],[-2.4,8,10]][f] as V3;
    dir = [[-0.14,0.16,1],[0.1,-0.78,0.63],[0,0.95,-0.52],[0.08,0.71,-0.64]][f] as V3;
  } else if (orbit) {
    // 胸も兜も相手を向いたまま。小手が肩を離れ、大きく一周してから腰の下を逆に回る。
    const high = pose==='spin', a = (high?[-1.42,-2.53,-3.35,-4.19,-5.77,-6.67]:[-0.43,0.97,2.67,4.52,6.04,7.72])[f];
    const d = (high?[9,11,12,13,13,12]:[13,13,13,12,13,9])[f];
    hand = [Math.sin(a)*d,Math.cos(a)*d,high?[21,25,28,27,24,17][f]:[16,11,10,9,10,17][f]];
    dir = [Math.sin(a+(high?0.32:-0.35)),Math.cos(a+(high?0.32:-0.35)),high?0.08:-0.16];
    const fore = add(hand,[-0.28*hand[0],-0.28*hand[1],2]);
    m.ell(Part.ArmR,fore,1.7,1.8,2,HA_D);
    m.cap(Part.Extra,add(fore,[0,0,1]),[-shX,0,brT-3],0.7,GH2,true);
  }
  if (!orbit && (pose!=='attack' || f>=2)) m.box(Part.ArmR, -shX-1.4,-0.9,brT-6.2-(broken?3:0),-shX+0.4,0.9,brT-3.6-(broken?3:0),HA_D);
  m.box(Part.ArmR, hand[0] - 1.3, hand[1] - 1.3, hand[2] - 1.3, hand[0] + 1.3, hand[1] + 1.3, hand[2] + 1.3, HA);
  m.box(Part.ArmL, shX - 0.4, -0.9, brT - 6.2 - (broken ? 3 : 0), shX + 1.4, 0.9, brT - 3.6 - (broken ? 3 : 0), HA_D);
  m.box(Part.ArmL, shX - 0.5, 0.2, brT - 9.6 - (broken ? 3 : 0), shX + 2.2, 2.2, brT - 8.0 - (broken ? 3 : 0), HA_D);
  const bd = norm(dir);
  let wd = cross(bd, [0, 0, 1]);
  if (Math.hypot(...wd) < 0.3) wd = [1, 0, 0];
  wd = norm(wd);
  m.cap(Part.ItemR, add(hand, scale(bd, 1.6)), add(hand, add(scale(bd, 1.6), scale(wd, 0.01))), 0.4, HA); // 鍔の芯
  m.cap(Part.ItemR, add(add(hand, scale(bd, 1.6)), scale(wd, -2.2)), add(add(hand, scale(bd, 1.6)), scale(wd, 2.2)), 0.55, HA_D); // 鍔
  m.ell(Part.ItemR, add(hand, scale(bd, -1.8)), 0.7, 0.7, 0.7, HA); // 柄頭
  m.cap(Part.ItemR, add(add(hand, scale(bd, 2.2)), scale(wd, -0.45)), add(add(hand, scale(bd, 15)), scale(wd, -0.45)), 0.55, BLADE, true);
  m.cap(Part.ItemR, add(add(hand, scale(bd, 2.2)), scale(wd, 0.45)), add(add(hand, scale(bd, 14.6)), scale(wd, 0.45)), 0.55, BLADE_D, true);
  // 霊気：部品の間（兜と胸、胸と草摺、肩の隙間）に満ちる淡い光と、腰の下でうねって消える長い尾。
  const a = broken ? 0 : 1;
  if (a) {
    for (const z of [brT + gap / 2 + 0.5, brB - gap / 2 - 0.5]) {
      m.ell(Part.Extra, [0, 0, z], 4.2, 2.4, 0.6 + gap * 0.25, GH2);
      m.ell(Part.Extra, [0, 0, z], 1.6, 1.0, 0.5, GH1);
    }
    for (const sd of [-1, 1]) m.cap(Part.Extra, [sd * (BW[0] + 1.2), 0, brT - 1], [sd * (BW[0] + 1.2), 0, brT + 1.5], 0.6, GH2);
  }
  const n = broken ? 2 : 10;
  for (let i = 1; i <= n; i++) {
    const w = Math.max(0.6, 3.5 * (1 - i / (n + 1)));
    const sx = Math.sin(i * 0.55 + k4 * 1.2) * (i / 4);
    m.ell(Part.Extra, [sx, 0, fauldB - i * 0.9 + 0.6], w * 0.8, w * 0.55, 0.6, i < 4 ? GH2 : GH3);
  }
  if (!broken) {
    m.ell(Part.Extra, [-1 + (k4 % 2), 0, hB - 0.4 + gap * 0.0 + 0.2], 0.5, 0.5, 0.5, GH1); // 継ぎ目から立ちのぼる筋
    m.ell(Part.Extra, [shX + 1, 0, brT + 2 + (k4 > 1 ? 1 : 0)], 0.5, 0.5, 0.5, GH2);
  }
  return m;
}

/** 倒れ：ばらばらに転がった鎧（兜・胸当て・肩当て・剣）と、こぼれた灰（霊気は抜けている）。 */
function scattered(r: number): Model {
  const m = new Model(r, MATS, 18, 8);
  m.fill(Part.Head, [-15, -3, 0], [-7, 3, 5], (x, y, z) => {
    const t = (-x - 8.5) / 6; // 横倒しの兜（口が x=-8.5）
    if (t < 0 || t > 1) return 0;
    const rad = t < 0.45 ? 2.6 : 2.6 * (1 - (t - 0.45) / 0.6);
    return Math.hypot(y, z - 2.6) <= rad ? (t < 0.15 ? SLIT : HA) : 0;
  });
  m.fill(Part.Body, [-6, -6, 0], [4, 6, 4], (x, y, z) => ((x + 1) / 5) ** 4 + (y / 5) ** 2 <= 1 && z < 2.6 - Math.abs(y) * 0.2 ? (hsh(x, y, z, 201) < 0.1 ? RUST : Math.abs(x + 1) < 0.5 ? HA_D : HA) : 0);
  m.ell(Part.Extra, [6, 3, 1.2], 2.2, 2.4, 1.2, HA);
  m.ell(Part.Extra, [-16, -3, 1.0], 2.0, 2.2, 1.0, HA);
  m.cap(Part.ItemR, [2, -1, 0.6], [15, -4, 0.6], 0.55, BLADE, true);
  m.cap(Part.ItemR, [1, -2, 0.6], [3.5, -0.4, 0.6], 0.55, HA_D);
  for (const [x, y] of [[-8, 4], [-3, 6], [1, 5], [5, -5], [-5, -6]]) m.ell(Part.Extra, [x, y, 0.4], 0.8, 0.8, 0.3, ASH);
  return m;
}

function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
