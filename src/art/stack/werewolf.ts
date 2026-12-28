// 人狼を積み重ねで作る。人が獣になった姿。背丈は 34 ほど（騎士より高い）。
//   後ろ脚で立つが、背を丸めて前へ大きくかがむ。脚は獣の脚（膝が前、踵が後ろへ折れ、つま先で立つ）。
//   毛は黒に近い灰茶で、胸と腹は少し明るい。長い腕の先に骨色の鉤爪。狼の頭で、耳が立ち、口が裂けて牙がのぞく。
//   目は屍者の白い濁りではなく、生きた獣の琥珀色に光る（アンデッドとの違い）。腰に人だった時の服の切れ端が残る。
// 左右から爪を振って噛み付く。遠くからは腕を後ろに引いて沈んでから跳ぶ。遠吠えは喉を反らす。
import { Model, Part, hsh, laid, ramp, type Mat, type V3 } from './kit';

export type WwPose = 'scent' | 'lap' | 'run' | 'walk' | 'attack' | 'return' | 'bite' | 'crouch' | 'pounce' | 'howl' | 'guard' | 'stagger' | 'down';
export const WW_POSES: [WwPose, number][] = [
  ['scent',6], ['lap',7], ['run',6], ['walk', 4], ['attack', 4], ['return', 4], ['bite', 4], ['crouch', 2], ['pounce', 5], ['howl', 4],
  ['guard', 1], ['stagger', 2], ['down', 1],
];

const FUR = 1, FUR2 = 2, BELLY = 3, CLAW = 4, EYE = 5, MOUTH = 6, TOOTH = 7, RAG = 8, NOSE = 9, PAD = 10;
const MATS: Mat[] = [];
MATS[FUR] = { r: ramp(0x3b342e, 0.24, 0.34) };
MATS[FUR2] = { r: ramp(0x4c433a, 0.22, 0.34) };
MATS[BELLY] = { r: ramp(0x6a5c4c, 0.22, 0.32) };
MATS[CLAW] = { r: ramp(0xb7ab90, 0.26, 0.34) };
MATS[EYE] = { r: [0xf0b848, 0xf0b848, 0xf0b848, 0xf0b848], flat: 0xf0b848, glow: true };
MATS[MOUTH] = { r: ramp(0x5c1e1a, 0.18, 0.3) };
MATS[TOOTH] = { r: ramp(0xe4dcc4, 0.2, 0.3) };
MATS[RAG] = { r: ramp(0x55463a, 0.2, 0.32) };
MATS[NOSE] = { r: [0x141012, 0x141012, 0x141012, 0x141012], flat: 0x141012 };
MATS[PAD] = { r: ramp(0x2a2422, 0.2, 0.3) };

/** リグ：腰・肩・頭の位置と、手足の先。x は右（こちらから見て左）が -。 */
interface Rig {
  hip: V3; chest: V3; head: V3;
  /** 頭の向き（鼻面の伸びる向き）。 */
  snout: V3;
  /** 足先（右・左）と、膝の前への出（右・左）。 */
  feet: [V3, V3];
  knee: [number, number];
  /** 手先（右・左）。 */
  hands: [V3, V3];
  mouth: number;
  tail: number;
}

function rigOf(pose: WwPose, f: number): Rig {
  const base: Rig = {
    hip: [0, -1.5, 15.5], chest: [0, 4.5, 25], head: [0, 8.6, 28.6], snout: [0, 0.92, -0.1],
    feet: [[-3, 0.5, 0.6], [3, 0.5, 0.6]], knee: [3.2, 3.2], hands: [[-5.6, 6.5, 10], [5.6, 6.5, 10]], mouth: 0, tail: 0,
  };
  switch (pose) {
    case 'lap': {
      const t=[0.25,0.71,1,0.76,1,0.86,0.39][f];
      return {...base,hip:[0,-3,14],chest:[0,5,23-5*t],head:[0,10+3*t,24-10*t],
        snout:[0,1,-0.56*t],feet:[[-5,-6,0.6],[4,-2,0.6]],knee:[5,4],
        hands:[[-8,11,12-5*t],[9,12,13-5*t]],mouth:f%2?1:2,tail:1};
    }
    case 'scent': {
      // 前脚をついて鼻先を地面すれすれに下ろし、最後の一息だけ獲物の方へ首を上げる。
      const low=[0.3,0.79,1,0.91,1,0.79][f], side=[0,0.4,1,0.15,-1,0][f];
      return { ...base,hip:[0,-4,15-3*low],chest:[0,6,24-11*low],
        head:[side*3.8,10,27-18*low],snout:[side*0.26,1,-0.62*low],
        feet:[[-4,-6,0.6],[4,-1,0.6]],knee:[4,5],hands:[[-7,10,9-8*low],[7,7,9-8*low]],tail:1 };
    }
    case 'run': {
      // 首輪を外した犬は四つ脚に戻る。前脚を突き、後脚を腹の下へ駆り込み、背を伸ばして跳ねる。
      const x=[-8,-3,2,4,0,-7][f], y=[15,11,7,5,10,16][f];
      const arm=[1,1,1.6,4,9,6][f], leg=[7,4,1,1,1,4][f], up=[2,-1,-3,-1,1,4][f];
      return { ...base,hip:[0,-5,12+up],chest:[0,6,15+up],head:[0,12,16+up],snout:[0,1,-0.19],mouth:1,
        feet:[[-3,x-2,leg],[3,x,leg]],hands:[[-5.8,y-3,arm],[5.8,y,arm]],tail:1 };
    }
    case 'walk': {
      const s = [1, 0, -1, 0][f] * 4.2, up = [0, 1.6, 0, 1.6][f], bob = f % 2 ? -0.5 : 0;
      return {
        ...base, hip: [0, -1.5, 15.5 + bob], chest: [0, 4.8, 24.6 + bob], head: [0, 9.0, 28.0 + bob],
        feet: [[-3, 0.5 + s, 0.6 + (f === 1 ? up : 0)], [3, 0.5 - s, 0.6 + (f === 3 ? up : 0)]],
        // 腕は脚と逆に振る（右脚が前なら左腕が前）。
        hands: [[-5.8, 6 - s * 0.8, 10.5], [5.8, 6 + s * 0.8, 10.5]], tail: f % 2,
      };
    }
    case 'attack': {
      // 左脚を軸に、立てた右の爪を斜めに振り下ろす。
      const claw: V3[] = [[-13, 3, 24], [-15, 6, 30], [-4, 18, 19], [4, 12, 13]];
      return { ...base, chest: [[-1, -1, 1, 1][f], 5, 25 - f], head: [1, 9, 28 - f * 1.8],
        hands: [claw[f], [7, 7 - f, 14]], feet: [[-3.6, -2 + f * 1.4, 0.6], [3, 3, 0.6]], mouth: 0.7 };
    }
    case 'return': {
      // 体を沈めたまま左の爪で下からすくい上げる。右脚に乗せ替え、顎を引く。
      const claw: V3[] = [[10, 5, 12], [13, 8, 10], [6, 18, 22], [-2, 14, 31]];
      return { ...base, hip: [0, -1, 12 + f], chest: [1 - f * 0.7, 5, 20 + f * 2], head: [-1.2, 9 - f, 22 + f * 2.4],
        hands: [[3 - f * 3.8, 11 - f * 2, 12 + f], claw[f]], feet: [[-3.6, 3, 0.6], [3, 2 - f * 1.6, 0.6]], mouth: 0.8 };
    }
    case 'bite': {
      const lean = [0, -1, 5, 2][f];
      return { ...base, hip: [0, -1, 15 - lean * 0.5], chest: [0, 4 + lean, 25 - lean],
        head: [0, 8 + lean * 1.2, 28 - lean * 2], snout: [0, 0.9, -0.45],
        hands: [[-8, 4 + lean * 1.5, 14 - lean * 1.2], [7, 6 + lean, f ? 17 - lean * 1.8 : 23]],
        feet: [[-3.6, 3, 0.6], [3, -2 + lean, 0.6]], mouth: [0.6, 1.6, 0.15, 0.4][f], tail: 1 };
    }
    case 'crouch':
      return { ...base, hip: [0, -3, 13 - f * 4], chest: [0, 4, 21 - f * 6], head: [0, 8, 24 - f * 7],
        snout: [0, 1, -0.16], knee: [5, 5], hands: [[-7, 7 - f * 12, 9], [7, 7 - f * 12, 9]] };
    case 'pounce': {
      // 後ろ脚は離陸時に伸び切り、着地前に畳む。爪で地を引っ掻き、次の一歩を踏み出す。
      const leg = [-5, -7, -3, 2, 0][f], z = [2, 6, 5, 0.6, 0.6][f];
      const arm = [9, 17, 15, 11, 4][f], h = [20, 24, 14, 4, 9][f];
      const chest = [22, 21, 20, 14, 19][f];
      return { ...base, hip: [0, -2, [15, 18, 17, 10, 12][f]], chest: [0, 6, chest],
        head: [0, 11, chest + 2], snout: [0, 0.95, f === 2 ? -0.56 : -0.16],
        feet: [[-3.6, leg, z], [3.6, leg - 1, z]], knee: f < 2 ? [1, 1] : [4, 4],
        hands: [[-6, arm, h], [6, arm, h]], mouth: f === 3 ? 0 : 1, tail: 1 };
    }
    case 'howl': {
      const rise = [0.18, 0.85, 1, 0.44][f];
      return { ...base, chest: [0, 4 - 4 * rise, 23 + rise * 5], head: [0, 8 - 9 * rise, 25 + rise * 8],
        snout: [0, 1 - 0.78 * rise, rise], hands: [[-7 - rise * 3, 7 - 11 * rise, 15], [7 + rise * 3, 7 - 11 * rise, 15]], mouth: rise * 1.5 };
    }
    case 'guard':
      return { ...base, hip: [0, -2, 13.5], chest: [0, 4.2, 22.4], head: [0, 8.4, 25.6], hands: [[-6.2, 7.5, 13], [6.2, 7.5, 13]], knee: [4.2, 4.2], mouth: 1 };
    case 'stagger':
      return { ...base, hip: [0, -2.2, 15], chest: [0, 2.6, 25.5], head: [0, 4.6, 30.4 + f * 0.6], snout: [0, 0.55, 0.8], hands: [[-7, 3, 14], [7, 2, 13 + f]], mouth: 1 };
    default:
      return base;
  }
}

const cache = new Map<string, Model>();
export function werewolf(pose: WwPose, f: number): Model {
  const key = `${pose}:${f}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? laid(build(rigOf('guard', 0)), 14) : build(rigOf(pose, f));
    cache.set(key, m);
  }
  return m;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mid = (a: V3, b: V3, t = 0.5): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function build(g: Rig): Model {
  const m = new Model(1, MATS, g.head[1] > 10 || g.hands.some(p => p[1] > 15) ? 24 : 20, g.head[2] >= 32 ? 44 : 40);
  const fur = (x: number, y: number, z: number) => (hsh(x, y, z, 3) < 0.22 ? FUR2 : FUR);
  // 胴：腰から胸へ前に傾いた太い胴。胸と腹は明るい毛。肩は盛り上がる。
  const up = sub(g.chest, g.hip), len = Math.hypot(up[0], up[1], up[2]);
  const n: V3 = [up[0] / len, up[1] / len, up[2] / len];
  m.fill(Part.Body, [-7, g.hip[1] - 7, g.hip[2] - 6], [7, g.chest[1] + 7, g.chest[2] + 6], (x, y, z) => {
    const p = sub([x, y, z], g.hip);
    const t = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / len;
    if (t < -0.12 || t > 1.08) return 0;
    const c = mid(g.hip, g.chest, Math.max(0, Math.min(1, t)));
    const q = sub([x, y, z], c);
    // 胴の断面：左右に広く、肩の方ほど太い。腰はくびれる。
    const half = 3.4 + t * 2.6, depth = 2.8 + t * 1.6;
    // 前（腹側）の向き：胴の向きに垂直で、+y の側。
    const fy = -n[2], fz = n[1];
    const front = q[1] * fy + q[2] * fz;
    if ((q[0] / half) ** 2 + (front / depth) ** 2 > 1) return 0;
    if (front > depth * 0.45 && Math.abs(q[0]) < half * 0.6) return BELLY;
    return fur(x, y, z);
  });
  // 首の後ろの逆立った毛（肩の上のたてがみ）。
  for (let i = 0; i < 5; i++) {
    const p = mid(g.chest, g.head, 0.15 + i * 0.12);
    m.cap(Part.Body, [p[0] + (i % 2 ? 1 : -1) * 0.8, p[1] - 2.2, p[2] + 1.2], [p[0], p[1] - 3.6, p[2] + 3.2 + (i % 2)], 0.7, FUR2);
  }
  // 首。
  m.cap(Part.Body, g.chest, g.head, 2.6, fur);
  // 頭：狼の頭蓋と、前へ伸びる鼻面。耳が立つ。
  // 鼻面・顎・口・牙・耳・目は、頭の向き（前 f・上 hu・横 x）で置く。うつむく・のけぞる姿でも、顔の形が崩れない。
  const h = g.head, HR: V3 = [2.9, 3.0, 2.7];
  m.ell(Part.Head, h, HR[0], HR[1], HR[2], fur);
  const fl = Math.hypot(g.snout[0], g.snout[1], g.snout[2]) || 1;
  const f: V3 = [g.snout[0] / fl, g.snout[1] / fl, g.snout[2] / fl];
  const ul = Math.hypot(-f[0] * f[2], -f[1] * f[2], 1 - f[2] * f[2]) || 1;
  const hu: V3 = [-f[0] * f[2] / ul, -f[1] * f[2] / ul, (1 - f[2] * f[2]) / ul];
  /** 頭の中心から、前へ a・上へ b・横（右が -）へ c。 */
  const at = (a: number, b: number, c: number): V3 => [h[0] + f[0] * a + hu[0] * b + c, h[1] + f[1] * a + hu[1] * b, h[2] + f[2] * a + hu[2] * b];
  const tip = at(5.4, -0.5, 0);
  m.cap(Part.Head, at(1.2, -0.4, 0), tip, 1.5, fur);
  // 下顎（口を開けると下がる）。口の中は鼻面と顎の間に収め、外から見えるのは開いた隙間だけにする。
  m.cap(Part.Head, at(1.4, -1.6, 0), at(5.1, -1.9 - g.mouth * 1.4, 0), 1.0, FUR2);
  if (g.mouth) m.cap(Part.Head, at(2.4, -1.4, 0), at(4.8, -1.5 - g.mouth * 0.7, 0), 0.6, MOUTH);
  for (const sx of [-0.9, 0.9]) {
    m.cap(Part.Head, at(5.0, -1.0, sx), at(5.0, -1.9 - g.mouth * 0.4, sx), 0.35, TOOTH, true);
    m.cap(Part.Head, at(-0.6, 2.0, sx * 1.8), at(-1.4, 4.8, sx * 2.4), 0.8, (_x, _y, _z, t) => (t > 0.5 ? FUR2 : FUR));
  }
  m.feature(at(5.9, -0.2, 0), f, NOSE);
  // 目：頭蓋の表面ちょうど（埋めると、塗ったボクセルと焼く時に置き直すピクセルがずれて、片目が二つに割れる）。
  // 向きは斜め前：正面からは両目、真横からは片目が見え、後ろからは見えない。表面には塗らず、焼く時の 1 ピクセルだけにする。
  for (const sx of [-1, 1]) {
    const d: V3 = [f[0] * 0.62 + hu[0] * 0.36 + sx * 0.5, f[1] * 0.62 + hu[1] * 0.36, f[2] * 0.62 + hu[2] * 0.36];
    const k = 1 / Math.sqrt((d[0] / HR[0]) ** 2 + (d[1] / HR[1]) ** 2 + (d[2] / HR[2]) ** 2);
    const p: V3 = [h[0] + d[0] * k, h[1] + d[1] * k, h[2] + d[2] * k];
    m.feature(p, [f[0] * 0.7 + sx * 0.7, f[1] * 0.7, f[2] * 0.7 + 0.1], EYE, false);
  }
  // 腕：肩から肘、手首へ。長く、手先に鉤爪。
  const shoulders: [V3, V3] = [[g.chest[0] - 4.6, g.chest[1] - 0.4, g.chest[2] - 0.6], [g.chest[0] + 4.6, g.chest[1] - 0.4, g.chest[2] - 0.6]];
  for (let i = 0; i < 2; i++) {
    const sh = shoulders[i], hd = g.hands[i], part = i === 0 ? Part.ArmR : Part.ArmL;
    const el: V3 = [mid(sh, hd)[0] + (i === 0 ? -1.2 : 1.2), mid(sh, hd)[1] - 1.6, mid(sh, hd)[2] + 0.6];
    m.cap(part, sh, el, 1.9, fur);
    m.cap(part, el, hd, 1.4, fur);
    m.ell(part, hd, 1.5, 1.5, 1.3, PAD);
    // 前肢に体重を預ける時は指の付け根を返す。肘から真っ直ぐ延ばすと爪が土に埋まる。
    if(hd[2]<3.6){
      for(const o of [-0.86,0,0.86]){
        const toe:V3=[hd[0]+o,hd[1]+1.6,0.66*hd[2]];
        m.cap(part,hd,toe,0.64,PAD);
        m.cap(part,toe,[toe[0]+o*0.4,toe[1]+2.1,0.43],0.42,CLAW,true);
      }
      continue;
    }
    // 鉤爪：手の向き（肘から手へ）の先へ、三本。
    const d = sub(hd, el), dl = Math.hypot(d[0], d[1], d[2]) || 1;
    for (const o of [-0.8, 0, 0.8]) {
      const b: V3 = [hd[0] + o, hd[1] + (d[1] / dl) * 1.2, hd[2] + (d[2] / dl) * 1.2];
      m.cap(part, b, [b[0] + (d[0] / dl) * 2.2, b[1] + (d[1] / dl) * 2.2 + 0.6, b[2] + (d[2] / dl) * 2.2 - 0.8], 0.35, CLAW, true);
    }
  }
  // 脚：腰から膝（前へ）、踵（後ろへ）、つま先。
  for (let i = 0; i < 2; i++) {
    const hip: V3 = [g.hip[0] + (i === 0 ? -2.8 : 2.8), g.hip[1], g.hip[2] - 1];
    const ft = g.feet[i], part = i === 0 ? Part.LegR : Part.LegL;
    const knee: V3 = [mid(hip, ft)[0], mid(hip, ft)[1] + g.knee[i], hip[2] - (hip[2] - ft[2]) * 0.42];
    const hock: V3 = [ft[0], ft[1] - 2.6, ft[2] + 4.2];
    m.cap(part, hip, knee, 2.6, fur);
    m.cap(part, knee, hock, 1.7, fur);
    m.cap(part, hock, [ft[0], ft[1] + 1.2, ft[2]], 1.2, FUR2);
    m.ell(part, [ft[0], ft[1] + 1.6, ft[2]], 1.4, 2.0, 0.8, PAD);
    for (const o of [-0.7, 0.7]) m.cap(part, [ft[0] + o, ft[1] + 3.2, ft[2]], [ft[0] + o, ft[1] + 4.4, ft[2] - 0.4], 0.35, CLAW, true);
  }
  // 腰に残った人の服の切れ端（裂けた布が垂れる）。
  m.fill(Part.Extra, [g.hip[0] - 4.4, g.hip[1] - 4, g.hip[2] - 4], [g.hip[0] + 4.4, g.hip[1] + 4, g.hip[2] + 0.6], (x, y, z) => {
    const q = sub([x, y, z], g.hip);
    const r = Math.hypot(q[0] / 4.1, q[1] / 3.4);
    if (r > 1 || r < 0.78) return 0;
    // 裾はぎざぎざに裂けている。
    const cut = -3.6 + hsh(x, y, 0, 11) * 2.4;
    return q[2] < cut ? 0 : RAG;
  });
  // 尾：腰の後ろから垂れる。
  const tb: V3 = [g.hip[0], g.hip[1] - 3.2, g.hip[2] - 0.5];
  m.cap(Part.Extra, tb, [tb[0] + (g.tail ? 1.2 : -0.8), tb[1] - 4.8, tb[2] - 5.5], 1.3, fur);
  return m;
}
