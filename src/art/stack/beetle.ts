// 骸喰い虫。三本ずつ支え替える脚、割れた翅の白い筋と骨の鋏。
// 噛む前は前脚を浮かせて体を反らす。転がる前は脚ごと丸める。
import { Model, Part, add, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const SHELL = 1, BONE = 2, GLOW = 3, LEG = 4;
const MATS: Mat[] = [];
MATS[SHELL] = { r: rp(0x2c2a33, 0.34, 0.45) }; // 黒く艶のある殻（明るい段が強い＝艶）
MATS[LEG] = { r: (() => { const r = rp(0x2c2a33, 0.34, 0.45); return [r[1], r[2], r[3], 0x0c0b0e] as Ramp; })() };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[GLOW] = { r: R(0xd8eec0, 0xd8eec0, 0xd8eec0, 0xd8eec0), flat: 0xc8dcb0, glow: true };

export type BtPose = 'walk' | 'attack' | 'brace' | 'run' | 'brake' | 'stagger' | 'down';
export const BT_POSES: [BtPose, number][] = [['walk', 4], ['attack', 7], ['brace', 3], ['run', 6], ['brake', 3], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function beetle(pose: BtPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose==='run'|| pose==='brace'|| pose==='brake') m = curled(pose,f,r);
    else m = pose === 'down' ? flipped(r) : build(pose, f, r);
    cache.set(key, m);
  }
  return m;
}

function build(pose: 'walk' | 'attack' | 'stagger', f: number, r: number): Model {
  const m = new Model(r, MATS, 12, 13);
  const bite = pose === 'attack', walk = pose === 'walk';
  const lean = walk ? [0.34, 0, -0.34, 0][f] : bite ? 0 : f ? -1.2 : 1.6;
  const up = walk ? f % 2 * 0.43 : bite ? [0.1, 1.56, 3.74, 1.24, -0.3, 0.1, 0.5][f] : f ? -0.55 : 2.1;
  const push = walk ? 0 : bite ? [0, -0.55, -1, 3.48, 2.1, 1.3, 0][f] : f ? -0.36 : -1.3;
  const open = bite ? [0.88, 1.9, 3.8, 0.63, 0.12, 1.56, 0.61][f] : walk ? 0.53 : f ? 0.1 : 2;
  const body: V3 = [lean, -0.74 + push * 0.51, 2.35 + up * 0.45];
  // 中脚の対角にある前後脚と同時に踏み、次に残りの三脚を浮かす。
  for (const sd of [-1, 1]) for (const i of [-1, 0, 1]) {
    const p = sd < 0 ? Part.LegR : Part.LegL, group = (i === 0 ? 1 : -1) * sd;
    const phase = (f + (group < 0 ? 2 : 0)) % 4;
    const swing = walk ? [1.9, 0, -1.9, 0][phase] : push * (i === 1 ? 1.15 : 0.28);
    const rise = walk ? (phase === 3 ? 1.36 : 0) : bite ? (i === 1 ? Math.max(0, up * 0.84) : 0) :
      sd * lean < 0 ? (f ? 0.82 : 3.44) : 0;
    const knee: V3 = [lean + sd * 3.87, i * 2.04 + swing * 0.58, 2.26 + rise * 0.7];
    const foot: V3 = [sd * (5.3 - rise * 0.34), i * 3.58 + swing, 0.54 + rise];
    m.cap(p, add(body, [0, i * 1.29, -0.35]), knee, 0.61, LEG, true);
    m.cap(p, knee, foot, 0.52, LEG, true);
  }
  m.ell(Part.Body, body, 2.86, 3.48, 2.17, (x, y, z) => {
    const seam = x - lean + (z - body[2]) * lean * 0.5;
    if (z <= body[2]) return LEG;
    return Math.abs(seam) <= 0.61 || (Math.abs(seam) < 2.1 && Math.abs(y - body[1] - 1) <= 0.5) ? BONE : SHELL;
  });
  const hc: V3 = [lean * 1.28, 2.68 + push, 2.16 + up];
  m.cap(Part.Body, body, hc, 1.45, SHELL);
  m.ell(Part.Head, hc, 1.76, 1.66, 1.2, SHELL);
  for (const sd of [-1, 1]) {
    const base = add(hc, [sd * 0.94, 0.68, -0.3]);
    const tip = add(hc, [sd * (1.12 + open), 3.34 - open * 0.27, -0.2 + up * 0.2]);
    const hook = add(hc, [sd * (open * 0.85 - 0.25), 4.12 - open * 0.35, -0.31 + up * 0.2]);
    m.cap(Part.ItemR, base, tip, 0.77, BONE, true);
    m.cap(Part.ItemR, tip, hook, 0.57, BONE, true);
    m.feature(add(hc, [sd * 1.1, 1.1, 0.53]), [sd * 0.4, 0.9, 0.2], GLOW);
    m.cap(Part.Extra, add(hc, [sd * 0.7, 0.47, 0.84]), add(hc, [sd * 1.98, -0.8, 2.6]), 0.38, LEG, true);
  }
  return m;
}

/** 倒れ：仰向けに転がり、脚を天へ縮める。 */
function flipped(r: number): Model {
  const m = new Model(r, MATS, 8, 6);
  m.ell(Part.Body, [0, 0, 1.4], 2.4, 3.0, 1.3, SHELL);
  for (const y of [-1.4, 0.2, 1.8]) for (const sd of [-1, 1]) m.cap(Part.LegR, [sd * 1.2, y, 2.4], [sd * 1.6, y + 0.4, 3.6], 0.42, LEG, true);
  m.ell(Part.Head, [0, 3.0, 1.2], 1.1, 0.9, 0.8, SHELL);
  return m;
}

/** 縮めた脚を腹へ抱え、割れた白い筋を残して殻ごと前へ転がる。 */
function curled(pose:'brace'|'run'|'brake',f:number,r:number):Model {
  const m=new Model(r,MATS,9,12);
  const fold=pose==='brace'?[0.24,0.64,1][f]:pose==='brake'?[1,0.54,0.15][f]:1;
  const a=pose==='run'?f*Math.PI/3:pose==='brake'?[-0.67,-0.31,0][f]:0;
  const c=Math.cos(a), s=Math.sin(a), dz=2.1+fold*1.6;
  const at=(x:number,y:number,z:number):V3=>[x,y*c+z*s,dz+z*c-y*s];
  m.ell(Part.Body,[0,0,dz],2.7,3.6,dz,(x,y,z)=>{
    const u=y*c-(z-dz)*s, h=y*s+(z-dz)*c;
    if (h<-0.7) return Math.abs(u)>2.5?BONE:LEG;
    return Math.abs(x)<0.56 || Math.abs(u-1)<0.58 ? BONE:SHELL;
  });
  const spread=1-fold, head=at(0,3.2,-fold);
  m.ell(Part.Head,head,1.35,1.18,1.12,SHELL);
  for (const side of [-1,1]) {
    m.ell(Part.Head,at(side*0.85,3.8,0.1-fold),0.65,0.65,0.68,GLOW);
    m.cap(Part.ItemR,head,at(side*(1+spread),3+spread*2,-2),0.6,BONE,true);
    for (let j=-1;j<=1;j++) {
      m.cap(Part.Extra,at(side*2,j*1.9,-0.8),at(side*(2.6+spread*3),j*1.2,-2.3),0.6,LEG,true);
    }
  }
  return m;
}
