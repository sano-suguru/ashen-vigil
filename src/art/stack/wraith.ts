// 亡霊を積み重ねで作り込む。見本は前のドット絵（消した）。
//   宙に浮く灰青の長衣と、先が後ろへ折れた尖った頭巾。顔は暗い穴に淡く光る両目。袖口から骨の長い爪。
//   脚はなく、裾は破れて切れ切れになり、下へ薄れる筋（地面には届かない）。
// 姿：歩き 4（浮き沈み）・攻撃 3（両腕を振り上げる → 前へ掴みかかる → 戻る）・構え・よろめき 2（形が裂けて横へずれる）・
//   倒れ（地面に広がった暗い布と、立ちのぼる薄い筋）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const BODY = 1, HOLE = 2, GLOW = 3, CLAW = 4, WISP = 5, WISP_D = 6, SLEEVE = 7;
const MATS: Mat[] = [];
MATS[BODY] = { r: R(0x58676b, 0x3c464b, 0x283035, 0x1a2024) }; // WR_LIT・WR_BODY・WR_SHADE・WR_DEEP
MATS[SLEEVE] = { r: R(0x3c464b, 0x283035, 0x1a2024, 0x12171a) }; // 袖は胴より一段暗い（ドット絵の袖は SHADE と DEEP）
MATS[HOLE] = { r: R(0x07090b, 0x07090b, 0x07090b, 0x07090b), flat: 0x07090b };
MATS[GLOW] = { r: R(0xdff6c8, 0xdff6c8, 0xdff6c8, 0xdff6c8), flat: 0xdff6c8, glow: true };
MATS[CLAW] = { r: R(0xb9b5a0, 0x9a9684, 0x6e6b5c, 0x4c4a40) }; // 骨の爪：明るすぎると大きな白い手に見えるので、ドット絵の色を明るい段に
MATS[WISP] = { r: R(0x58676b, 0x3c464b, 0x283035, 0x1a2024), dither: true };
MATS[WISP_D] = { r: R(0x3c464b, 0x283035, 0x1a2024, 0x12171a), dither: true };

export type WrPose = 'walk' | 'attack' | 'pass' | 'moult' | 'swear' | 'beckon' | 'guard' | 'stagger' | 'down';
export const WR_POSES: [WrPose, number][] = [['walk', 4], ['attack', 3], ['pass', 4], ['moult', 7], ['swear',6], ['beckon', 6], ['guard', 1], ['stagger', 2], ['down', 1]];

interface Rig { bob: number; lean: number; handR: V3; handL: V3; slice?: number; drift?: number; wave?: boolean }

function rigOf(pose: WrPose, f: number): Rig {
  const reach = (b: number): Rig => ({ bob: b, lean: 0.12, handR: [-2.3, 7.4, 18.2 + b], handL: [2.3, 7.2, 18.0 + b] });
  switch (pose) {
    case 'walk': return reach([0, 1, 2, 1][f]);
    case 'attack':
      if (f === 0) return { bob: 2, lean: -0.05, handR: [-3.6, 1.2, 31.5], handL: [3.6, 1.2, 31.5] };
      if (f === 1) return { bob: 0, lean: 0.32, handR: [-1.9, 9.6, 17.4], handL: [1.9, 9.4, 17.2] };
      return { ...reach(1), lean: 0.02 };
    case 'pass': return {
      // 両腕を水平に広げてから一度畳む。通り過ぎる間は低く傾いて指を開く。
      bob:[1,0,1.8,2.4][f], lean:[-0.15,-0.23,0.84,1.09][f],
      handR:[[-10,1,23],[-4.3,-8,17],[-9,10,17],[-11.6,4,14]][f] as V3,
      handL:[[10,1,23],[4.3,-8,17],[9,10,17],[11.6,4,14]][f] as V3,
      drift:[1.2,2,11,15][f],
    };
    case 'swear': {
      // 見届ける間、片手で口を覆い、もう片方で水面を指す。
      const x=[6,5,2,1,1,1][f];
      return {bob:[1,0,0,1,2,1][f],lean:[-0.05,0.11,0.15,0.18,0.16,0.15][f],
        handR:[-x,6,[19,22,25,27,27,27][f]],handL:[5,4+f,17-f*1.7]};
    }
    // 一羽を胸元に招き、指をばらばらに開く。投げ下ろす瞬間だけ両袖が垂れる。
    case 'moult': {
      const x=[8,5,2,10,13,11,5][f],z=[14,20,28,30,25,9,11][f];
      return {bob:[0,1,2,3,3,0,0][f],lean:[0.07,-0.06,-0.09,0,0.06,0.32,0.24][f],wave:true,
        handR:[-x,6,z],handL:[x,5,z+2]};
    }
    // 夜番は肘を外へ張り、頭巾の上で、ないはずの灯を二度振る。
    case 'beckon': return {
      bob: 1, lean: -0.06, wave: true,
      handR: [[-7,4,23],[-10,3,29],[-11,3,33],[-8,5,35],[-5,5,36],[-2,5,35]][f] as V3,
      handL: [2.2,5.3,21+f/3],
    };
    case 'guard': return { bob: 1, lean: 0.06, handR: [-1.5, 4.2, 19.6], handL: [1.5, 4.2, 19.6] };
    case 'stagger': return { bob: f ? -1 : 0, lean: -0.18 - f * 0.08, handR: [-8.4, 0.6, 19.2], handL: [8.4, 1.0, 18.8], slice: f + 1 };
    default: return reach(0);
  }
}

const cache = new Map<string, Model>();
export function wraith(pose: WrPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? fallen(r) : build(rigOf(pose, f), r, f); cache.set(key, m); }
  return m;
}

function build(g: Rig, r: number, f: number): Model {
  const m = new Model(r, MATS, g.drift ? 23 : g.wave ? 18 : 15, g.wave ? 45 : 38);
  const b = g.bob, waist = 9 + b, sho = 25 + b;
  const pivot: V3 = [0, 0, waist];
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);

  // 胴：肩が最も広く、下へすぼまる。裾は破れて切れ切れ。縦の襞は暗い一段。
  m.fill(Part.Body, [-5, g.drift ? -9 : -6, waist - 2], [5, g.drift ? 19 : 8, sho + 1.5], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.4 || lz < waist) return 0;
    const t = (sho - lz) / (sho - waist); // 0 肩 … 1 裾
    const hw = lz > sho - 0.8 ? 2.4 + (sho - lz) * 0.9 : 3.1 - t * 1.0, hd = 2.1 - t * 0.5;
    if ((lx / hw) ** 2 + (ly / hd) ** 2 > 1) return 0;
    if (lz < waist + 3 && hsh(lx * 1.3, ly, lz * 0.8, 23 + f) < (waist + 3 - lz) * 0.18) return 0;
    const th = Math.atan2(ly / hd, lx / hw);
    if (((((th / (2 * Math.PI)) * 7) % 1) + 1) % 1 < 0.2 && lz < sho - 1) return SLEEVE; // 襞
    return BODY;
  });
  // 頭巾：住民の頭ほどの大きさの尖り。先は後ろへ折れる。顔は小さな暗い穴で、奥に淡く光る両目。
  const hc = T([0, 0.4, sho + 2.6]);
  m.fill(Part.Head, add(hc, [-4, -5, -4]), add(hc, [4, 4, 6]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    const dz = lz - (sho + 2.6), dy = ly - 0.4;
    if (dz < -2.8 || dz > 5.4) return 0;
    const rad = dz < 0.6 ? 2.55 * Math.sqrt(Math.max(0, 1 - ((dz - 0.6) / 3.4) ** 2)) : 2.55 * (1 - (dz - 0.6) / 4.6);
    const back = dz > 1.6 ? -(dz - 1.6) * 0.42 : 0; // 先は後ろへ
    if (Math.hypot(lx, dy - back) > Math.max(0.6, rad)) return 0;
    if (dy > 0.9 && Math.abs(lx) < 1.65 && dz > -1.5 && dz < 1.3) return HOLE; // 顔の穴
    return BODY;
  });
  for (const sx of [-1.15, 1.05]) m.feature(T([sx, 2.75, sho + 2.75]), rot([0, 1, 0], [0, 0, 0], g.lean), GLOW);
  // 袖：肩から暗い布が垂れ、袖口は広がって下へ垂れる。先から骨の長い爪が三本。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 2.7, 0, sho - 0.6]), hand = i === 0 ? g.handR : g.handL;
    const raised = g.wave && !i;
    const elbow: V3 = raised ? [-7.6,1.5,25.8+Math.min(3,f*1.2)] : add(lerp3(sh, hand, 0.5), [sd * 0.5, -0.4, -0.6]);
    m.cap(part, sh, elbow, 1.15, SLEEVE);
    m.cap(part, elbow, hand, 1.2, SLEEVE);
    const dir = norm(sub(hand, elbow));
    m.cap(part, hand, add(add(hand, scale(dir, 0.4)), [0, 0, -1.4]), 1.3, SLEEVE); // 垂れる袖口
    if (raised) {
      m.ell(part, hand, 1.8, 1.35, 1.7, CLAW);
      for (let k=-1; k<=1; k++) {
        const a = add(hand,[k,0,0.7]), b = add(hand,[k*2.7,k*0.6,5.1-Math.abs(k)]);
        m.cap(part,a,b,0.51,CLAW,true);
        m.ell(part,b,0.75,0.73,0.82,GLOW);
      }
      m.cap(part,hand,add(hand,[2,2,1.7]),0.7,CLAW,true);
      continue;
    }
    let side = norm(cross(dir, [0, 0, 1]));
    if (Math.hypot(...side) < 0.3) side = [1, 0, 0];
    for (const k of [-1, 0, 1]) {
      const base = add(hand, add(scale(dir, 0.9), scale(side, k * 0.55)));
      const tip = add(base, add(scale(dir, 2.2 - Math.abs(k) * 0.5), [0, 0, -0.5]));
      m.cap(part, base, tip, 0.45, CLAW, true);
    }
  }
  // 裾の筋：細く、下へ行くほど薄れる（網目で半ば透ける）。横からは後ろへ流れる。
  for (let i = -2; i <= 2; i++) {
    const len = 3.5 + hsh(i, 0, 0, 9) * 3.5 - Math.abs(i) * 0.8 + ((i + f) % 3 === 0 ? 0.8 : 0);
    const a = T([i * 1.0, 0.2 * ((i * 7) % 3 - 1), waist + 0.3]);
    const tip = add(a, [i * 0.3, -(g.drift ?? 1.2) - (f % 2) * 0.5, g.drift ? -len*0.5 : -len]);
    m.cap(Part.Extra, a, tip, 0.55, Math.abs(i) >= 2 ? WISP_D : WISP);
  }
  if (g.slice) sliceShift(m, g.slice);
  return m;
}

/** よろめき：形が裂ける。いくつかの層を横へずらす（ドット絵の「段を横へずらす」）。 */
function sliceShift(m: Model, seed: number): void {
  const plane = m.w * m.d;
  for (let k = 0; k < m.h; k++) {
    const h = hsh(k * 0.5, seed, 0, 41);
    if (h > 0.32) continue;
    const s = (hsh(k * 0.5, seed, 1, 42) < 0.5 ? -1 : 1) * Math.max(1, Math.round(m.r));
    const mat = m.mat.slice(k * plane, (k + 1) * plane), thin = m.thin.slice(k * plane, (k + 1) * plane), part = m.part.slice(k * plane, (k + 1) * plane);
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        const src = i - s, at = k * plane + j * m.w + i;
        const o = src >= 0 && src < m.w ? j * m.w + src : -1;
        m.mat[at] = o >= 0 ? mat[o] : 0; m.thin[at] = o >= 0 ? thin[o] : 0; m.part[at] = o >= 0 ? part[o] : 0;
      }
  }
}

/** 倒れ：地面に広がった暗い布（ところどころ抜ける）と、暗い影と顔の穴、立ちのぼる薄い筋。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 15, 12);
  m.fill(Part.Body, [-8, -6, 0], [8, 6, 1.6], (x, y, z) => {
    if (z > 1.3 - ((x / 7) ** 2 + (y / 4.5) ** 2) * 0.6) return 0;
    if ((x / 7.2) ** 2 + (y / 4.6) ** 2 > 1) return 0;
    return hsh(x, y, 0, 31) < 0.2 ? 0 : BODY;
  });
  m.ell(Part.Head, [-2.2, 0.6, 1.4], 2.6, 2.2, 1.0, SLEEVE); // 崩れた頭巾
  m.box(Part.Head, -3.4, 1.6, 1.2, -1.6, 2.6, 2.2, HOLE);
  for (let i = 0; i < 6; i++) m.cap(Part.Extra, [-5 + i * 2, (i % 2) - 0.5, 1.6], [-5 + i * 2 + 0.4, (i % 2) - 0.5, 3.2 + (i % 3)], 0.5, WISP);
  return m;
}

function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
