// 膨れ屍を積み重ねで作り込む。見本は前のドット絵（消した）。
//   背丈 22：脚が短く、胴が太い。腹は破れる寸前まで張り出し（服は裂けて、切れ端が肩と腰にだけ残る）、
//   痣・てかり・汁のにじむ裂け目・膿んだ腫れ物・黒ずんだ筋。腕も膨れて太く、ふだんはだらりと下がる。小さな頭は屍者の顔。
// 姿：歩き 4（腹が脈打つ）・攻撃 3（両腕を振り上げる → 前へ打ち下ろす → 前へ伸ばす）・構え・よろめき 2・倒れ（地面に広がる塊）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const SKIN = 1, ARM = 2, RAG = 3, BOOT = 4, HAIR = 5, BRUISE1 = 6, BRUISE2 = 7, BRUISE3 = 8, SHINE = 9, SPLIT = 10, OOZE = 11, BOIL = 12, VEIN = 13, SPOT = 14, EYE = 15, SOCKET = 16;
const MATS: Mat[] = [];
MATS[SKIN] = { r: rp(0x5c6858, 0.24, 0.34) };
MATS[ARM] = { r: rp(0x4a5547, 0.2, 0.32) }; // 腕は胴より一段暗く（胴に溶けないように）
MATS[RAG] = { r: rp(0x4a4438, 0.18, 0.3) };
MATS[BOOT] = { r: rp(0x2a2520) };
MATS[HAIR] = { r: rp(0x2e2a24) };
MATS[BRUISE1] = { r: rp(0x4d4258, 0.15, 0.3) }; // 紫や青に変わった痣
MATS[BRUISE2] = { r: rp(0x3c4652, 0.15, 0.3) };
MATS[BRUISE3] = { r: rp(0x5a4a4e, 0.15, 0.3) };
MATS[SHINE] = { r: R(0xb4bea8, 0x93a088, 0x76826c, 0x5c6658) }; // 張りつめた皮のてかり
MATS[SPLIT] = { r: R(0x24191a, 0x24191a, 0x24191a, 0x24191a), flat: 0x24191a }; // 裂け目
MATS[OOZE] = { r: rp(0x8f8236, 0.2, 0.3) }; // にじむ汁
MATS[BOIL] = { r: R(0xd8d27a, 0xc4be66, 0xa09a50, 0x7c7840) }; // 膿んだ腫れ物
MATS[VEIN] = { r: R(0x3b4640, 0x3b4640, 0x2c3530, 0x202724) };
MATS[SPOT] = { r: rp(0x4f5a49, 0.15, 0.3) };
MATS[EYE] = { r: R(0xcdc68e, 0xcdc68e, 0xcdc68e, 0xcdc68e), flat: 0xcdc68e, glow: true };
MATS[SOCKET] = { r: R(0x2a1a14, 0x2a1a14, 0x2a1a14, 0x2a1a14), flat: 0x2a1a14 };

export type BlPose = 'shove' | 'flail' | 'walk' | 'attack' | 'spew' | 'guard' | 'stagger' | 'down' | 'emerge';
export const BL_POSES: [BlPose, number][] = [['walk', 4], ['attack', 3], ['spew', 4], ['flail', 7], ['shove', 6], ['guard', 1], ['stagger', 2], ['down', 1], ['emerge', 6]];

interface Rig { crouch: number; lean: number; stride: [number, number]; pulse: number; sick?: boolean; handR: V3; handL: V3 }

function rigOf(pose: BlPose, f: number): Rig {
  const r: Rig = { crouch: 0, lean: 0.04, stride: [0, 0], pulse: 0, handR: [-6.4, 1.2, 8.6], handL: [6.4, 1.0, 8.6] };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 1.6, -s * 1.6]; r.pulse = f % 2 ? 0.8 : 0; r.lean = 0.04 + Math.abs(s) * 0.02;
      r.handR = add(r.handR, [0, -s * 0.4, 0]); r.handL = add(r.handL, [0, s * 0.4, 0]);
      break;
    }
    case 'attack':
      if (f === 0) { r.lean = -0.04; r.handR = [-4.2, 2.2, 22.5]; r.handL = [4.2, 2.2, 22.5]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.24; r.stride = [2.2, -1.8]; r.pulse = 1; r.handR = [-3.0, 8.4, 11]; r.handL = [3.0, 8.4, 11]; }
      if (f === 2) { r.lean = 0.1; r.handR = [-3.6, 7.6, 14]; r.handL = [3.6, 7.4, 14]; }
      break;
    case 'shove': {
      // 腹に隠していた札を出して片足を踏み込み、先に右の掌で背中を押す。
      r.crouch=[2.7,2.1,1.3,0,1.6,1.2][f];
      r.lean=[0.13,0.06,-0.18,-0.04,0.44,0.22][f];
      r.pulse=[0.8,0.9,2.1,1.2,0.3,0.8][f];
      r.stride=[[-2,2],[-3,2],[-1,2],[2,0],[4,-1],[3,0]][f] as [number,number];
      const x=[3,1,6,7,4,6][f],y=[7,9,5,6,13,9][f],z=[10,14,17,20,15,10][f];
      r.handR=[-x,y,z];r.handL=[5,y-3,z-3];
      break;
    }
    case 'flail': {
      // 水底の石を引きずり、縄を束ね、足を踏み換えて腹の重みで振る。
      r.crouch = [2.2,1.4,0.5,0,0.6,0.3,1.2][f];
      r.lean = [0.31,0.14,-0.08,-0.32,-0.2,-0.26,0.07][f];
      const lead=[-2,-2,1,2,-2,2,-1][f];
      r.stride=[lead,-lead];
      const h=[4,8,12,15,15,16,10][f], w=[5,5,7,7,7,8,6][f];
      r.handR=[-2,w-0.5,h]; r.handL=[1,w,h+0.5];
      break;
    }
    case 'spew':
      // 腹を脇から締めて反り返り、噴き出す瞬間に両腕を背後へ逃がす。
      r.sick=true; r.crouch=[1.1,0,0.5,1.8][f]; r.lean=[0.12,-0.42,0.35,0.48][f];
      r.pulse=[1.3,2.6,0.5,-0.9][f]; r.stride=[-2,2];
      for (const side of [-1,1]) r[side<0?'handR':'handL'] =
        [side*[5.6,4.6,9.2,7.4][f],[6,5,-4,-1][f],[9,14,17,9][f]];
      break;
    case 'guard': r.crouch = 1; r.handR = [-2.4, 5.6, 15.5]; r.handL = [2.4, 5.6, 15.7]; break;
    case 'stagger': r.crouch = f; r.lean = -0.12 - f * 0.04; r.handR = [-9, 0.6, 14]; r.handL = [9, 1.0, 13.6]; break;
    case 'emerge': emerge(r, f); break;
  }
  return r;
}

/** 土の下から這い出す（屍者と同じ流れ。resgear.ts の emergeRisen）。膨れた腹を土から引きずり出す。 */
function emerge(r: Rig, f: number): void {
  switch (f) {
    case 0: r.lean = 0.05; r.handR = [-4.0, 2.0, 24.4]; break;
    case 1: r.lean = 0.1; r.handR = [-6.4, 3.0, 18.8]; r.handL = [6.4, 3.0, 18.8]; break;
    case 2: r.lean = 0.25; r.handR = [-7.6, 3.4, 15.2]; r.handL = [7.6, 3.2, 15.2]; break;
    case 3: r.lean = 0.35; r.handR = [-5.4, 7.2, 8.8]; r.handL = [5.4, 7.0, 8.8]; break;
    case 4: r.crouch = 3; r.lean = 0.3; r.stride = [2.4, -2]; r.handR = [-4.6, 6.6, 7.6]; r.handL = [4.6, 6.2, 7.8]; break;
    default: r.crouch = 1; r.lean = 0.15; r.stride = [1, -1]; r.handR = [-6, 2.8, 9.4]; r.handL = [6, 2.6, 9.4];
  }
}

const cache = new Map<string, Model>();
export function bloated(pose: BlPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? puddle(r) : build(rigOf(pose, f), r, f); cache.set(key, m); }
  return m;
}

function build(g: Rig, r: number, f: number): Model {
  const m = new Model(r, MATS, 15, 30);
  const hip = 8 - g.crouch, sho = hip + 8.6;
  const pivot: V3 = [0, 0, hip];
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);
  // 脚：短く太い、裂けたぼろのズボンと暗い長靴。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const top: V3 = [sd * 2.2, 0, hip], foot: V3 = [sd * 2.6, g.stride[i], 1.3];
    const knee = add(lerp3(top, foot, 0.5), [0, 0.5 + g.crouch, 0]);
    m.cap(part, top, knee, 1.7, RAG);
    m.cap(part, knee, foot, 1.55, (_x, _y, z) => (z < 3 ? BOOT : RAG));
    m.box(part, foot[0] - 1.6, foot[1] - 1.4, foot[2] - 1.3, foot[0] + 1.6, foot[1] + 2.2, foot[2] + 0.4, BOOT);
  }
  // 胴：張り出した腹（前と横へ）と、腹の上に乗る厚い胸と肩。腰には服の切れ端。
  const bc: V3 = [0, 2.0, hip + 3.6]; // 腹は前へ大きく張り出す（横から見て、ドット絵の腹の張り出し 3 より大きく）
  const brx = 5.5 + g.pulse * 0.35, bry = 5.2 + g.pulse * 0.45, brz = 4.8 + g.pulse * 0.2;
  m.fill(Part.Body, [-8, -8, hip - 4], [8, 11, sho + 3], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    const inBelly = (lx / brx) ** 2 + ((ly - bc[1]) / bry) ** 2 + ((lz - bc[2]) / brz) ** 2 <= 1;
    const t = (lz - (hip + 3)) / (sho - (hip + 3));
    const inChest = lz <= sho + 0.4 && lz >= hip + 2 && (lx / (lz > sho - 1.4 ? 4.6 - (lz - (sho - 1.4)) * 1.2 : 4.6)) ** 2 + ((ly + 0.2) / (2.9 - Math.max(0, t) * 0.3)) ** 2 <= 1;
    if (!inBelly && !inChest) return 0;
    if (lz < hip + 0.6 && lz > hip - 1.4) return hsh(lx, 0, 0, 86) < 0.3 ? 0 : RAG; // 腰の切れ端
    if (lz > sho - 2.2) return lz < sho - 1.4 && hsh(lx, ly, 0, 87) < 0.45 ? SKIN : RAG; // 肩の服の切れ端（下の縁は裂ける）
    return SKIN;
  });
  marks(m, T, Ti, bc, brx, bry, f);
  // 腕：膨れて太く、一段暗い。手も同じ色。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 4.6, 0, sho - 1.0]), hand = i === 0 ? g.handR : g.handL;
    const elbow = add(lerp3(sh, hand, 0.5), [sd * 1.0, -0.6, 0]);
    m.cap(part, sh, elbow, 1.65, ARM);
    m.cap(part, elbow, hand, 1.5, ARM);
    m.ell(part, hand, 1.5, 1.5, 1.5, ARM);
  }
  // 頭：小さく、首が短い。髪はまばら。屍者の顔（片目だけ淡く光り、もう片方は暗い眼窩、暗い口）。
  const hc = T([0, 0.6, sho + 2.4]);
  m.cap(Part.Head, T([0, 0.2, sho - 0.4]), add(hc, [0, 0, -1.4]), 1.0, SKIN);
  m.ell(Part.Head, hc, 2.2, 2.2, 2.35, (x, y, z) => (z - hc[2] > 0.7 && y - hc[1] < 1.2 && hsh(x, y, z, 7) > 0.45 ? HAIR : SKIN));
  const n = rot([0, 1, 0], [0, 0, 0], g.lean);
  m.feature(add(hc, [-0.85, 2.05, 0.1]), n, EYE);
  m.feature(add(hc, [0.85, 2.05, 0.1]), n, SOCKET);
  if (g.sick) {
    const jaw=add(hc,[0,1.9,-1]), spit=add(jaw,[0,1.4,0]);
    m.ell(Part.Head,jaw,1.6,1.3,1.65,SPLIT);
    m.ell(Part.Head,spit,1.45,1.1,1.1,OOZE);
    m.cap(Part.Extra,spit,add(spit,[0,[0,0.8,4,0.4][f],[-1,-1,3,-3.7][f]]),0.8,BOIL,true);
    m.feature(spit,n,BOIL);
  } else m.feature(add(hc, [0, 2.0, -1.1]), n, SOCKET);
  return m;
}

/**
 * 腹の印：痣は肌のボクセルにまだらに、てかりは腹の前の上、裂け目は腹の前を斜めに走って縁から汁がにじみ下へ一滴垂れる、
 * 膿んだ腫れ物（明るい点に暗い縁）、黒ずんだ筋。背中にも痣と腫れ物ひとつ。
 */
function marks(m: Model, T: (p: V3) => V3, Ti: (x: number, y: number, z: number) => V3, bc: V3, brx: number, bry: number, f: number): void {
  const r = m.r;
  for (let i = 0; i < m.mat.length; i++) {
    if (m.mat[i] !== SKIN || m.part[i] !== Part.Body) continue;
    const x = (i % m.w + 0.5 - m.c) / r, y = (Math.floor(i / m.w) % m.d + 0.5 - m.c) / r, z = (Math.floor(i / (m.w * m.d)) + 0.5) / r;
    const h = hsh(x, y, z, 89);
    if (h < 0.2) m.mat[i] = [BRUISE1, BRUISE2, BRUISE3][Math.floor(h * 15) % 3];
    else if (h > 0.97) m.mat[i] = VEIN;
    const [, ly, lz] = Ti(x, y, z);
    if (ly > bc[1] + bry * 0.55 && lz > bc[2] + 1.2 && lz < bc[2] + 3.0 && x < -0.5 && x > -3.6) m.mat[i] = SHINE;
  }
  // 裂け目と汁：腹の前の面に沿って、斜めに。
  const surf = (lx: number, lz: number): V3 => {
    const k = 1 - (lx / brx) ** 2 - ((lz - bc[2]) / 4.8) ** 2;
    return T([lx, bc[1] + bry * Math.sqrt(Math.max(0, k)) + 0.1, lz]);
  };
  const crack: [number, number][] = [[-0.6, bc[2] + 2.6], [0.0, bc[2] + 1.6], [0.4, bc[2] + 0.6], [1.0, bc[2] - 0.4], [1.4, bc[2] - 1.4], [2.0, bc[2] - 2.4]];
  for (let i = 0; i + 1 < crack.length; i++) {
    m.cap(Part.Body, surf(...crack[i]), surf(...crack[i + 1]), 0.5, SPLIT);
    m.cap(Part.Body, surf(crack[i][0] + 0.9, crack[i][1]), surf(crack[i + 1][0] + 0.9, crack[i + 1][1]), 0.4, OOZE);
  }
  const end = surf(...crack[crack.length - 1]);
  m.cap(Part.Body, end, add(end, [0, 0.3, f % 2 === 0 ? -2.2 : -1.3]), 0.42, OOZE); // 垂れる一滴
  // 膿んだ腫れ物。
  for (const [lx, dz] of [[-3.6, -0.5], [3.0, 2.4], [3.8, -0.8], [-1.8, -2.6]] as [number, number][]) m.ell(Part.Body, surf(lx, bc[2] + dz), 0.6, 0.6, 0.6, BOIL);
  m.ell(Part.Body, T([0.8, -2.8, bc[2] + 3.2]), 0.6, 0.6, 0.6, BOIL); // 背中のひとつ
}

/** 倒れ：地面に広がった膨れた塊と、その端の頭、点々と残る服の切れ端。 */
function puddle(r: number): Model {
  const m = new Model(r, MATS, 15, 10);
  m.ell(Part.Body, [0.5, 0, 1.6], 8, 4.4, 2.4, (x, y, z) => (hsh(x, y, z, 81) < 0.15 ? SPOT : z < 1.2 ? BRUISE2 : SKIN));
  for (const x of [-3, -1, 1, 3, 5]) m.ell(Part.Body, [x, 0.4, 3.4], 0.6, 1.8, 0.5, RAG);
  m.ell(Part.Head, [-7.4, 0, 1.8], 2.0, 1.8, 1.6, SKIN);
  m.feature([-8.6, 0.5, 2.8], [0, 0, 1], SOCKET);
  return m;
}

function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
