// 荷車を積み重ねで作り込む。見本は前のドット絵（消した）。
//   腐れた板の荷台（板の継ぎ目と柱、ところどころ黒ずみ、一枚抜けて中の亡骸がのぞく）。錆びた鉄の輪の大きな車輪が二つ、
//   輻は木。引き手の方へ伸びる轅と、後ろの支え木。荷台には亡骸が積まれ（ぼろ布の胴・灰緑の頭）、横から垂れた腕が揺れ、
//   後ろから裸足の足がはみ出し、上にこわばった腕が突き出る。
// 姿：歩き 7（車輪が一回転）・轅を振り下ろす・突進・急停止・構え（空の荷台）・よろめき 2・倒れ（壊れた荷車：傾いた荷台、外れた車輪、こぼれた骨）。
import { Model, Part, hsh, add, type Mat, type Ramp, type V3 } from './kit';

const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const WOOD = 1, WOOD_D = 2, RIM = 3, RUST = 4, RAG = 5, SKIN = 6, SLIT = 7, BONE = 8, HUB = 9;
const MATS: Mat[] = [];
MATS[WOOD] = { r: rp(0x4c3b2a, 0.22, 0.36) };
MATS[WOOD_D] = { r: rp(0x3a2c1f, 0.18, 0.34) }; // 板の継ぎ目・柱・黒ずみ
MATS[RIM] = { r: rp(0x4a4b51, 0.22, 0.3) };
MATS[RUST] = { r: rp(0x7a5844, 0.18, 0.3) };
MATS[RAG] = { r: rp(0x4a4438, 0.2, 0.34) };
MATS[SKIN] = { r: rp(0x7b8868, 0.2, 0.32) };
MATS[SLIT] = { r: [0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08], flat: 0x0e0a08 };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[HUB] = { r: rp(0x6a5038, 0.22, 0.34) };

export type CtPose = 'walk' | 'attack' | 'brace' | 'run' | 'brake' | 'guard' | 'stagger' | 'down';
export const CT_POSES: [CtPose, number][] = [['walk', 7], ['attack', 4], ['brace', 3], ['run', 11], ['brake', 5], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function cart(pose: CtPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? broken(r) : build(pose, f, r); cache.set(key, m); }
  return m;
}

const BX = 10.5, BY0 = -15, BY1 = 14, BZ0 = 9, BZ1 = 17;
function build(pose: CtPose, f: number, r: number): Model {
  // 車軸を支点にする。近間では轅を高く上げて叩きつけ、走り出す前には低く構え直す。
  const pitch = pose==='attack'?[0.14,0.52,-0.36,-0.23][f]:pose==='brace'?[0.09,-0.02,-0.21][f]:
    pose==='run'?[-0.19,-0.16,-0.1,-0.08,-0.14,-0.2,-0.17,-0.15,-0.14,-0.16,-0.18][f]:
    pose==='brake'?[-0.32,-0.12,0.19,0.11,-0.06][f]:
    pose==='stagger'?(f?-0.21:0.2):0;
  // 走る間は二回転で一度荷が浮く。錆びた継ぎ目は輻と一緒に回る。
  const spin = pose === 'walk' ? -2 * f * Math.PI / 7 : pose === 'run' ? -4 * f * Math.PI / 11 :
    pose === 'brake' ? [-0.46,-0.51,-0.36,-0.32,-0.41][f] : f * Math.PI / 16;
  const m = new Model(r, MATS, 28, 29), c=Math.cos(pitch), sn=Math.sin(pitch);
  const turn = ([x,y,z]:V3):V3=>[x,y*c-(z-6)*sn,6+y*sn+(z-6)*c];
  const fill = (part:Part,test:(x:number,y:number,z:number)=>number) => {
    m.fill(part,[-BX-1,-24,0],[BX+1,24,28],(x,y,z)=>test(x,y*c+(z-6)*sn,6-y*sn+(z-6)*c));
  };
  // 荷台：板の壁（厚さ 1.2）と床。板の継ぎ目は 3 ごと、柱は四隅と横の中ほど。抜けた板の穴。
  fill(Part.Body, (x, y, z) => {
    if (Math.abs(x) > BX || y < BY0 || y > BY1 || z < BZ0 || z > BZ1) return 0;
    const wall = Math.abs(x) > BX - 1.2 || y < BY0 + 1.2 || y > BY1 - 1.2, floor = z < BZ0 + 1.2;
    if (!wall && !floor) return 0;
    if (Math.abs(x) > BX - 1.2 && y > -2.5 && y < 3 && z > 12 && z < 14) return 0; // 抜けた板
    const post = (Math.abs(x) > BX - 1.2 && [BY0, -5, 5, BY1].some((py) => Math.abs(y - py) < 0.9)) || (Math.abs(x) < 0.9 && wall && !floor);
    if (post) return WOOD_D;
    if (Math.abs(((z - BZ0) % 3) - 0.3) < 0.45 || hsh(x, y, z, 177) < 0.08) return WOOD_D;
    return WOOD;
  });
  // 轅：引き手の方へ、後ろの支え木。
  for (const side of [-1,1]) {
    const end = turn([side*5,BY1+12,10.5]);
    m.cap(Part.Extra,turn([side*6,BY1,11.5]),end,1,side<0?WOOD:WOOD_D,true);
    m.ell(Part.Extra,end,1.35,1.5,1.4,RUST);
  }
  m.cap(Part.Extra,turn([-5.4,BY1+8,11]),turn([5.4,BY1+8,11]),1,WOOD_D);
  const prop=turn([0,BY0-1.5,1.5]);
  m.cap(Part.Extra,turn([0,BY0+1,BZ0]),[prop[0],prop[1],Math.max(0.7,prop[2])],0.7,WOOD_D,true);
  // 車軸と車輪。
  m.cap(Part.Extra, [-BX - 1.5, 0, 6], [BX + 1.5, 0, 6], 0.7, WOOD_D);
  for (const sd of [-1, 1]) wheel(m, [sd * (BX + 1.8), 0, 6], 6, spin, sd < 0 ? Part.ItemR : Part.ItemL);
  if (pose!=='guard') heap(m,f,turn,fill,pitch,pose==='run');
  else for (const [x, y] of [[-6, -8], [5, 6]]) m.ell(Part.Extra, [x, y, BZ0 + 1.6], 1.6, 1.2, 0.4, RAG); // 空の荷台に残る布切れ
  return m;
}

/** 車輪：錆びた鉄の輪（ところどころ錆）、木の輻 8 本（回る）、こしき。厚さ 1.4。 */
function wheel(m: Model, c: V3, rad: number, spin: number, part: Part): void {
  m.fill(part, add(c, [-1, -rad - 1, -rad - 1]), add(c, [1, rad + 1, rad + 1]), (x, y, z) => {
    if (Math.abs(x - c[0]) > 0.7) return 0;
    const dy = y - c[1], dz = z - c[2], d = Math.hypot(dy, dz);
    if (d > rad) return 0;
    const a = Math.atan2(dz, dy) - spin;
    if (d > rad - 1.2) return Math.cos(a + 0.5) > 0.83 || Math.sin(3*a) < -0.95 ? RUST : RIM;
    if (d < 1.0) return HUB;
    const k = ((a / (Math.PI / 4)) % 1 + 1) % 1;
    return Math.min(k, 1 - k) * (Math.PI / 4) * d < 0.55 ? WOOD : 0;
  });
}

/** 荷台の亡骸の山：ぼろ布の胴と灰緑の頭が重なり、腕が垂れ、足がはみ出し、こわばった腕が突き出る。 */
function heap(m: Model, f: number, at:(p:V3)=>V3, fill:(p:Part,test:(x:number,y:number,z:number)=>number)=>void, pitch:number, rush:boolean): void {
  fill(Part.Extra, (x, y, z) => {
    if (Math.abs(x)>BX-1.2 || y<BY0+1.2 || y>BY1-1.2 || z<BZ0+1) return 0;
    const h = BZ1 + 1.4 + 1.6 * Math.cos(x * 0.3) * Math.cos(y * 0.18) + hsh(Math.floor(x / 2), Math.floor(y / 2), 0, 181) * 1.5;
    if (z > h) return 0;
    const k = hsh(Math.floor(x / 2), Math.floor(y / 2.5), Math.floor(z), 183);
    return k < 0.3 ? SKIN : k < 0.7 ? RAG : WOOD_D;
  });
  // 頭（落ちくぼんだ目・垂れた顎）。前の縁に垂れた頭と、山の上の頭。
  for (const [p, out] of [[[-3, BY1 - 0.4, BZ1 + 0.6], [0, 1, 0]], [[4, -4, BZ1 + 3.6], [0, 0, 1]], [[-6, -10, BZ1 + 2.8], [0, 0, 1]]] as [V3, V3][]) {
    m.ell(Part.Head,at(p),1.4,1.4,1.3,SKIN);
    const normal:V3=[0,out[1]*Math.cos(pitch)-out[2]*Math.sin(pitch),out[1]*Math.sin(pitch)+out[2]*Math.cos(pitch)];
    m.feature(at(add(p,scale(out,1.4))),normal,SLIT);
  }
  // 荷台の横から垂れて揺れる腕。
  const sw=(f%2)*0.6, arm=at([BX-0.4,1,BZ1+0.6]);
  m.cap(Part.Extra,arm,add(arm,[1,sw-(rush?4:0)-pitch*5,rush?-3:-5]),0.7,SKIN);
  m.cap(Part.Extra,at([2,BY0+1,BZ1+1]),at([2.4,BY0-4,BZ1+1.6]),0.75,RAG);
  m.ell(Part.Extra,at([2.5,BY0-4.6,BZ1+1.8]),0.7,0.9,0.6,SKIN);
  m.cap(Part.Extra,at([1,3,BZ1+3.4]),at([2,4.4,BZ1+7.4]),0.65,SKIN);
  // 荷車を押す腕。走る間は後ろへ、急停止では荷台の外へ投げ出される。
  for (const side of [-1,1]) {
    const start=at([side*6.2,-1,BZ1+1]), u=rush?-8+sw:9*Math.sin(-pitch*3);
    const elbow=add(start,[side*2,u*0.4,3]), end=add(elbow,[side*2.6,u*0.65,-0.5+sw]);
    m.cap(Part.Extra,start,elbow,1,RAG);
    m.cap(Part.Extra,elbow,end,0.72,SKIN,true);
    m.ell(Part.Extra,end,1,1.5,0.7,SKIN);
  }
}

/** 倒れ：壊れた荷車。傾いて崩れた荷台、外れた車輪、こぼれた骨。 */
function broken(r: number): Model {
  const m = new Model(r, MATS, 28, 12);
  m.fill(Part.Body, [-12, -16, 0], [12, 15, 8], (x, y, z) => {
    const top = 6.4 - (x + 11) * 0.18; // 片側へ傾く
    if (Math.abs(x) > 10.5 || y < -14 || y > 13 || z > top || z < top - 3.2) return 0;
    if (z > top - 1.2 || Math.abs(x) > 9.3 || Math.abs(y + 0.5) > 12.3) return Math.abs(((y + 20) % 4) - 0.4) < 0.5 ? WOOD_D : WOOD;
    return 0;
  });
  m.cap(Part.Extra, [-6, 13, 2.4], [-9, 22, 0.8], 0.75, WOOD, true); // 折れた轅
  m.cap(Part.Extra, [6, 13, 3.4], [12, 20, 1.0], 0.75, WOOD_D, true);
  wheel(m, [-13, 2, 6], 6, 0.4, Part.ItemR); // 残った車輪
  // 外れて地に倒れた車輪
  m.fill(Part.ItemL, [9, -14, 0], [24, 0, 2], (x, y, z) => {
    const d = Math.hypot(x - 16, y + 7);
    if (z > 1.4 || d > 6) return 0;
    if (d > 4.8) return hsh(x, y, 0, 175) < 0.25 ? RUST : RIM;
    if (d < 1) return HUB;
    const a = Math.atan2(y + 7, x - 16) - 0.3, k = ((a / (Math.PI / 4)) % 1 + 1) % 1;
    return Math.min(k, 1 - k) * (Math.PI / 4) * d < 0.55 ? WOOD : 0;
  });
  for (const [x, y] of [[-8, -6], [-4, 4], [1, -8], [-2, 9], [4, 2], [-7, 8]]) m.cap(Part.Extra, [x, y, 6.5], [x + 1.4, y + 0.8, 6.2], 0.5, BONE);
  m.ell(Part.Extra, [3, -3, 6.8], 1.2, 1.2, 1.0, BONE);
  return m;
}

function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
