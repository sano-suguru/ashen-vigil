// 屍馬を積み重ねで作り込む。見本は前のドット絵（消した）。戦で死んだ馬の骸。肩の高さは約 19。
//   皮は黒に近い炭色で、灰緑・紫・茶に腐れた斑と、小さな穴。脇腹の皮が裂け、暗い赤の肉の中に白い肋が浮く。
//   尻は肉が抜けて骨盤がのぞき、背骨の節と腰骨が皮を突き破る。近い前脚の脛は骨だけ。腹から皮が垂れる。
//   頭は斜め下へ長く、半分は皮が落ちて頭蓋。うっすら光る濁った目、外れかけた下顎と歯、千切れた耳、腐れた頭絡。
//   まばらに抜け残ったたてがみ、ぼろぼろの尾、背に残った古い矢（一本は長く白い矢羽、一本は折れて短い）、腐れた腹帯。
// 姿：歩き 4（頭を低く垂れる）・攻撃 3（嘶いて前足を上げる → 突進 2 フレーム）・構え・よろめき 2（膝をつく）・倒れ（横倒し）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
export const HIDE = 1, BONE = 2, FLESH = 3, EYE = 4, TACK = 5, ROT1 = 6, ROT2 = 7, ROT3 = 8, ROT4 = 9, HOLE = 10, RUST = 11, FEATHER = 12, SHAFT = 13, SLIT = 14, HOOF = 15;
export const MATS: Mat[] = [];
MATS[HIDE] = { r: rp(0x363234, 0.24, 0.34) };
MATS[BONE] = { r: rp(0xa59c82, 0.28, 0.34) };
MATS[FLESH] = { r: rp(0x6e2a24, 0.18, 0.32) };
MATS[EYE] = { r: R(0xe8f2d4, 0xe8f2d4, 0xe8f2d4, 0xe8f2d4), flat: 0xe8f2d4, glow: true };
MATS[TACK] = { r: rp(0x2f241b, 0.2, 0.3) };
MATS[ROT1] = { r: rp(0x4a4b3c, 0.2, 0.3) };
MATS[ROT2] = { r: rp(0x433a46, 0.2, 0.3) };
MATS[ROT3] = { r: rp(0x5a4c40, 0.2, 0.3) };
MATS[ROT4] = { r: rp(0x3e4238, 0.2, 0.3) };
MATS[HOLE] = { r: R(0x181414, 0x181414, 0x181414, 0x181414), flat: 0x181414 };
MATS[RUST] = { r: rp(0x7a5844, 0.18, 0.3) };
MATS[FEATHER] = { r: rp(0xd8d0b8, 0.2, 0.3) };
MATS[SHAFT] = { r: rp(0x5e452a) };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[HOOF] = { r: rp(0x2a2522, 0.2, 0.3) };
export const GUM = 16;
MATS[GUM] = { r: rp(0x7a3a34, 0.18, 0.3) }; // 屍犬のむき出しの歯茎

export type HsPose = 'walk' | 'attack' | 'rear' | 'brace' | 'run' | 'brake' | 'guard' | 'stagger' | 'down';
/** 攻撃 3（0 は前脚を上げた姿の名残。1・2 は駆ける）と、突進の予兆 3（rear：首を振り上げて嘶く → 後ろ脚で高く立ち、前脚で宙を掻く → 低く沈んで溜める）。 */
export const HS_POSES: [HsPose, number][] = [['walk', 4], ['attack', 3], ['rear', 4], ['brace', 3], ['run', 6], ['brake', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

/** 脚：前右・前左・後右・後左の蹄の位置（体に対する前後の動きと、上がり）。 */
export interface Rig {
  pitch: number; drop: number; // 体を前上へ起こす角度（+ で前が上がる）、体の沈み
  feet: [V3, V3, V3, V3]; // 蹄の位置（体の座標）
  poll: V3; // 項（うなじ）
  headDir: V3;
  kneel?: boolean;
  /** 前脚の膝の位置（前右・前左。体の座標）。宙で前脚を折る・前へ突き出す時だけ渡す（渡さなければ肩と蹄の間）。 */
  knee?: [V3 | null, V3 | null];
}

export const FX = 2.2, FY = 6.0, HX = 2.3, HY = -6.4;
export function rigOf(pose: HsPose, f: number): Rig {
  const st = (fr: number, fl: number, hr: number, hl: number, lift: [number, number, number, number] = [0, 0, 0, 0]): [V3, V3, V3, V3] => [
    [-FX, FY + fr, 1 + lift[0]], [FX, FY + fl, 1 + lift[1]], [-HX, HY + hr, 1 + lift[2]], [HX, HY + hl, 1 + lift[3]],
  ];
  const low: V3 = [0, 12.2, 21.5], lowDir: V3 = [0, 0.62, -0.78];
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f] * 2.4;
      // 対角の脚がそろって動く。後ろの近い脚は一本引きずる（上げない）。
      return { pitch: 0, drop: f % 2 ? 0 : 0.4, feet: st(s, -s, -s, s, [f === 3 ? 1.6 : 0, f === 1 ? 1.6 : 0, 0, f === 3 ? 1.2 : 0]), poll: add(low, [0, 0, f % 2 ? 0 : -0.5]), headDir: lowDir };
    }
    case 'attack':
      if (f === 0) return { pitch: 0.42, drop: 0, feet: st(3.0, 2.4, 0.6, -0.6, [7.5, 9.5, 0, 0]), poll: [0, 13.2, 25.5], headDir: [0, 0.45, -0.89] };
      return f === 1
        ? { pitch: 0.04, drop: -0.4, feet: st(5.4, 3.6, -3.6, -2.4, [2.2, 0.6, 1.0, 0]), poll: [0, 14.6, 21.0], headDir: [0, 0.86, -0.5] }
        : { pitch: -0.03, drop: 0.3, feet: st(-1.2, 0.6, 2.4, 3.6, [0, 1.4, 0, 1.8]), poll: [0, 14.2, 20.6], headDir: [0, 0.88, -0.48] };
    case 'brace':
      // 踏み付ける時と違って頭を下げ、前蹄で土を掻き、後脚を胸の下へ寄せる。
      return {
        pitch: [-0.02,-0.14,-0.19][f], drop:[0,0.7,1.4][f], poll:[0,14.6,19-f*1.2],
        headDir:[0,0.84,-0.54], feet:st([2.5,0.8,-2][f],1.4,1.6+f,0.5+f,[f===0?3.4:f===1?1.2:0,0,0,0]),
      };
    case 'run': {
      // 後肢の蹴り、前へ伸びる飛越、前肢の受け、腹下で束ねる一完歩。
      const fore=[-1,3.5,6,3,-1,-4][f], hind=[-4,-5,-2,1,4,2][f];
      return {
        pitch:[0.15,0.09,-0.06,-0.13,-0.03,0.08][f], drop:[0,-1.6,-0.6,0.8,1,-0.8][f],
        feet:st(fore,fore-2,hind,hind+1.8,[[5,4,0,0],[4,6,1,2],[0,2,3,4],[0,0,4,5],[2,0,1,0],[5,4,0,1]][f] as [number,number,number,number]),
        poll:[0,14.2,19.8+[0,0.8,0.4,-0.5,-1,0][f]],headDir:[0,0.88,-0.49],
      };
    }
    case 'brake':
      return {pitch:[-0.11,0.1,0.03][f],drop:[2,0.75,0.3][f],feet:st(5-f,4-f,3-f*1.3,3-f),
        poll:[0,13,[19,24,22][f]],headDir:[0,0.72,-0.69]};
    case 'rear':
      // 嘶く：首を振り上げ、前脚が浮きはじめる。
      if (f === 0) return { pitch: 0.2, drop: 0, feet: st(2.6, 1.2, 0.8, -0.4, [4.2, 1.2, 0, 0]), poll: [0, 13.8, 25.0], headDir: [0, 0.5, 0.62], knee: [[-FX, 9.6, 12.4], null] };
      // 立ち上がる：後ろ脚を体の下へ踏み込んで高く立ち、折った前脚で宙を掻く（右は前へ伸ばし、左は胸へたたむ）。首は天を仰ぐ。
      if (f === 1) return { pitch: 0.66, drop: 0, feet: [[-FX, 9.8, 17.6], [FX, 7.0, 14.6], [-HX, HY + 2.2, 1], [HX, HY + 1.0, 1]], poll: [0, 14.6, 24.2], headDir: [0, 0.62, 0.42], knee: [[-FX, 8.8, 21.4], [FX, 8.2, 18.6]] };
      // 溜める：前脚を前へ広く踏み下ろして低く沈み、後ろ脚を引き寄せ、首を地へ低く前へ突き出す（ここから駆け出す）。
      if (f===3) return {pitch:-0.04,drop:1.2,feet:st(3,2,1,0),poll:[0,13.6,20],headDir:lowDir};
      return { pitch: -0.1, drop: 1.8, feet: st(4.2, 2.6, 3.0, 2.0), poll: [0, 15.8, 19.4], headDir: [0, 0.93, -0.36] };
    case 'guard': return { pitch: 0, drop: 0.4, feet: st(0.4, -0.3, 0.2, -0.2), poll: low, headDir: lowDir };
    case 'stagger': return { pitch: -0.2 - f * 0.06, drop: 4.2 + f * 0.8, kneel: true, feet: st(1.5, 1.0, 0.4, -0.4), poll: [0, 12.5, 18.5 - f], headDir: [0, 0.7, -0.72] };
    default: return { pitch: 0, drop: 0, feet: st(0, 0, 0, 0), poll: low, headDir: lowDir };
  }
}

const cache = new Map<string, Model>();
export function horse(pose: HsPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose === 'down') {
      // 横倒しの骸：脚を投げ出した立ち姿を、左の脇腹を地に、右の脇腹（裂けた肋）を上へ向けて倒す。
      const lie: Rig = { pitch: 0, drop: 0, feet: [[-FX - 0.6, FY + 2.6, 2], [FX - 0.4, FY + 0.6, 2.6], [-HX - 0.6, HY - 2.4, 2], [HX, HY - 0.4, 2.8]], poll: [0, 14.4, 17.2], headDir: [0, 0.96, -0.28] };
      m = onSide(build(lie, r, 0));
    } else m = build(rigOf(pose, f), r, f, pose === 'rear' ? new Model(r, MATS, 25, 46) : undefined); // 立ち上がると首が高く上がるので、高さを足す
    cache.set(key, m);
  }
  return m;
}

/** 馬を m に作る（m を渡すと、その素材表と高さで作る。騎手の馬は焼けた素材表で、上に騎手を足す）。 */
export function build(g: Rig, r: number, f: number, m = new Model(r, MATS, 25, 37)): Model {
  const hipC: V3 = [0, HY, 14 - g.drop];
  const P = (p: V3): V3 => pitchUp(add(p, [0, 0, -g.drop]), hipC, g.pitch); // 体の点を世界へ
  const Pi = (x: number, y: number, z: number): V3 => add(pitchUp([x, y, z], hipC, -g.pitch), [0, 0, g.drop]); // 世界の点を体へ

  // 胴：胸が前へ張り出し、き甲が高く、尻は丸く落ちる。
  m.fill(Part.Body, [-6, -14, 0], [6, 14, 30], (x, y, z) => {
    const [, by, bz] = Pi(x, y, z), bx = x;
    const topZ = 16.6 + Math.max(0, 1 - ((by - 4.0) / 3.6) ** 2) * 1.6 + Math.max(0, 1 - ((by + 6.0) / 3.0) ** 2) * 0.8; // き甲と尻の高まり
    const botZ = 10.2 + Math.max(0, (Math.abs(by + 0.5) - 4) * 0.25);
    const half = 3.5 - Math.max(0, Math.abs(by + 0.5) - 6) * 0.25;
    const front = 8.2, back = -9.0;
    if (by > front || by < back || bz > topZ || bz < botZ) return 0;
    const ey = by > 0 ? (by / front) ** 4 : (by / back) ** 4, ez = ((bz - (topZ + botZ) / 2) / ((topZ - botZ) / 2)) ** 2;
    if ((bx / half) ** 2 + ey + ez > 1.15) return 0;
    return HIDE;
  });
  // 腐れの斑と小さな穴（皮のボクセルだけ。斑は粗いグリッドでまとめて塊に）。
  rot(m, Part.Body);
  // 脇腹の裂けた傷：両側に、縁の不揃いな楕円。中は暗い赤の肉に、弓なりの白い肋。
  for (const sd of [-1, 1]) {
    m.fill(Part.Body, [-6, -6, 8], [6, 6, 20], (x, y, z) => {
      const [, by, bz] = Pi(x, y, z);
      if (Math.sign(x) !== sd || Math.abs(x) < 2.2) return 0;
      const e = ((by - 0.4 * sd) / 3.6) ** 2 + ((bz - 13.4) / 2.4) ** 2;
      if (e > 1 + (hsh(by, bz, 0, 73 + sd) - 0.5) * 0.5) return 0;
      if (!m.mat[m.idx(Math.floor(m.c + x * r), Math.floor(m.c + y * r), Math.floor(z * r))]) return 0;
      const rib = Math.abs(((by + 8) % 1.4) - 0.7) < 0.35 && bz > 11.6 - ((by * 0.3) % 1) && bz < 15.6;
      return rib ? BONE : FLESH;
    });
  }
  // 尻の肉が抜けて、骨盤と腿の骨がのぞく。背骨の節と突き出た腰骨。
  for (const sd of [-1, 1]) {
    m.ell(Part.Body, P([sd * 2.6, HY - 1.4, 16.0]), 1.2, 1.6, 1.4, FLESH);
    m.ell(Part.Body, P([sd * 2.9, HY - 1.4, 16.2]), 0.7, 1.0, 0.9, BONE);
    m.ell(Part.Body, P([sd * 2.0, HY + 0.6, 18.4]), 0.8, 0.8, 0.8, BONE); // 腰骨
  }
  for (let y = -6; y <= 5; y += 2) m.ell(Part.Body, P([0, y, (y > 1 ? 18.1 : y < -4 ? 17.6 : 16.9) + 0.4]), 0.6, 0.6, 0.6, y === -6 ? BONE : FLESH);
  // 腐れた腹帯と錆びた留め金。
  m.fill(Part.Body, [-6, -2, 8], [6, 6, 20], (x, y, z) => {
    const [, by, bz] = Pi(x, y, z);
    if (Math.abs(by - 3.2) > 0.6 || bz < 9.8 || bz > 18.6) return 0;
    const at = m.mat[m.idx(Math.floor(m.c + x * r), Math.floor(m.c + y * r), Math.floor(z * r))];
    return at && at !== FLESH && at !== BONE ? (hsh(x, 0, z, 97) < 0.12 ? 0 : TACK) : 0;
  });
  m.box(Part.Body, ...P([3.0, 2.8, 11.2]), ...P([3.8, 3.6, 12.2]), RUST);
  // 腹から裂けて垂れた皮（歩くと揺れる）。
  for (let i = 0; i < 6; i++) {
    const y = -5 + i * 1.8, len = 1.2 + hsh(i, 0, 0, 98) * 2;
    if (hsh(i, 1, 0, 98) < 0.4) continue;
    const a = P([(i % 2 ? 1 : -1) * 1.5, y, 10.4]);
    m.cap(Part.Body, a, add(a, [0, (f % 2) * 0.4, -len]), 0.6, i % 3 ? HIDE : FLESH);
  }
  // 背に残った古い矢。
  const ar = P([0.8, -1.5, 17.6]);
  m.cap(Part.Extra, ar, add(ar, [0.4, -3.6, 4.4]), 0.4, SHAFT, true);
  m.cap(Part.Extra, add(ar, [0.32, -2.9, 3.5]), add(ar, [0.42, -3.7, 4.6]), 0.6, FEATHER);
  const ar2 = P([-1.2, 1.6, 18.2]);
  m.cap(Part.Extra, ar2, add(ar2, [-0.4, -0.8, 1.6]), 0.4, SHAFT, true);
  // 尾：尻の高い所から垂れる、ぼろぼろの毛。
  const tb = P([0, -8.8, 16.8]);
  for (const [dx, len] of [[-0.4, 7.0], [0.3, 5.4], [0.0, 8.0]] as [number, number][]) m.cap(Part.Extra, tb, add(tb, [dx, -1.2 - (f % 2) * 0.4, -len]), 0.55, HIDE);

  // 脚。
  const legs: [V3, V3, boolean, boolean][] = [
    [P([-FX, FY, 12.6]), g.feet[0], true, false], [P([FX, FY, 12.6]), g.feet[1], true, true],
    [P([-HX, HY, 13.8]), g.feet[2], false, false], [P([HX, HY, 13.8]), g.feet[3], false, false],
  ];
  legs.forEach(([top, foot0, front, boneShin], i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const foot: V3 = g.kneel && front ? [foot0[0], foot0[1] + 1.5, 1.2] : foot0;
    if (front) {
      // 前脚：前腕 → 膝 → 管 → 蹄。膝をつく時は、膝が地に着き、管は後ろへ折れる。
      const knee: V3 = g.kneel ? [top[0], foot[1] + 2.5, 1.6] : g.knee?.[i] ?? add(lerp3(top, foot, 0.48), [0, 0.5, 0]);
      const fl: V3 = g.kneel ? [top[0], foot[1] - 1.5, 1.0] : foot;
      m.cap(part, top, knee, 1.3, HIDE);
      m.ell(part, knee, 1.0, 1.0, 1.0, boneShin ? BONE : HIDE);
      m.cap(part, knee, fl, 0.85, boneShin ? BONE : HIDE);
      m.box(part, fl[0] - 0.9, fl[1] - 0.8, fl[2] - 1, fl[0] + 0.9, fl[1] + 1.2, fl[2] + 0.4, HOOF);
    } else {
      // 後脚：太い腿 → 後ろへ折れる飛節 → 前へ戻る管 → 蹄。
      const hock: V3 = g.kneel ? [top[0], top[1] - 2.0, 2.0] : [lerp3(top, foot, 0.5)[0], Math.min(top[1], foot[1]) - 2.2, 6.6 + (foot[2] - 1) * 0.6];
      m.cap(part, top, hock, 1.7, HIDE);
      m.cap(part, hock, foot, 0.85, HIDE);
      m.box(part, foot[0] - 0.9, foot[1] - 0.8, foot[2] - 1, foot[0] + 0.9, foot[1] + 1.2, foot[2] + 0.4, HOOF);
    }
  });
  rot(m, Part.LegR); rot(m, Part.LegL); rot(m, Part.ItemR); rot(m, Part.ItemL);

  // 首：胸とき甲から項へ弓なりに。付け根は太く、上へ細る。抜け残ったたてがみ。喉元は食いちぎられて肉がのぞく。
  const nb = P([0, 6.6, 15.8]), poll = add(P(g.poll), [0, 0, 0]);
  const mid = add(lerp3(nb, poll, 0.5), [0, -0.8, 1.0]);
  m.cap(Part.Head, nb, mid, 2.7, HIDE);
  m.cap(Part.Head, mid, poll, 1.9, HIDE);
  m.ell(Part.Head, add(lerp3(nb, mid, 0.5), [0, 1.8, -1.0]), 1.3, 1.0, 1.3, FLESH);
  for (let i = 0; i < 6; i++) {
    if (hsh(i, 0, 0, 33) < 0.4) continue;
    const p = lerp3(add(nb, [0, -1.4, 2.4]), add(poll, [0, -1.0, 1.5]), i / 5);
    m.cap(Part.Head, p, add(p, [0, -1.0, 0.8]), 0.55, HIDE);
  }
  // 頭：項から斜め下へ長い。額は広く、鼻面へ細まる。片側（右）は皮が落ちて頭蓋。
  const hd = norm(g.headDir), L = 8.2;
  const tip = add(poll, scale(hd, L));
  m.fill(Part.Head, add(poll, [-4, -4, -10]), add(tip, [4, 4, 4]), (x, y, z) => {
    const d = sub([x, y, z], poll), u = dot(d, hd);
    if (u < -0.6 || u > L) return 0;
    const w = Math.hypot(...sub(d, scale(hd, u)));
    const rad = 1.9 - (u / L) * 0.8;
    if (w > rad) return 0;
    if (x < -0.8 && u > 1.6 && u < 6.4 && hsh(x, y, z, 41) > 0.25) return BONE; // 片側は頭蓋
    return HIDE;
  });
  const side = norm(cross(hd, [0, 0, 1]));
  for (const sd of [-1, 1]) {
    const e = add(add(poll, scale(hd, 2.2)), add(scale(side, sd * 1.6), [0, 0, 0.6]));
    m.feature(e, scale(side, sd), sd < 0 ? EYE : SLIT); // 頭蓋の側は眼窩の奥に濁った光、皮の側は暗い目
    m.feature(add(e, scale(side, sd * 0.2)), scale(side, sd), EYE);
  }
  m.cap(Part.Head, add(poll, [-0.8, 0, 1.0]), add(poll, [-0.9, -0.5, 3.0]), 0.6, HIDE); // 耳
  m.cap(Part.Head, add(poll, [0.8, 0, 1.0]), add(poll, [0.9, -0.3, 1.8]), 0.6, HIDE); // 千切れた耳
  // 外れかけた下顎（口元から少し離れて垂れ、歯がのぞく）と、腐れた頭絡。
  const jaw0 = add(poll, add(scale(hd, 3.6), [0, 0, -1.8])), jaw1 = add(tip, [0, -0.4, -2.0]);
  m.cap(Part.Head, jaw0, jaw1, 0.7, HIDE);
  m.cap(Part.Head, add(jaw1, [0, -0.8, 0.4]), add(jaw1, [0, -2.2, 0.8]), 0.45, BONE); // 歯
  m.ell(Part.Head, add(tip, [0, 0, -0.6]), 0.7, 0.8, 0.5, BONE); // 上の歯
  m.cap(Part.Head, add(poll, add(scale(hd, 1.2), [-1.9, 0, 0])), add(poll, add(scale(hd, 5.0), [-1.6, 0, -0.6])), 0.4, TACK);
  m.cap(Part.Head, add(poll, add(scale(hd, 1.2), [1.9, 0, 0])), add(poll, add(scale(hd, 5.0), [1.6, 0, -0.6])), 0.4, TACK);
  rot(m, Part.Head);
  return m;
}

/** 皮の腐れの斑（灰緑・紫・茶）と小さな穴。part の皮のボクセルだけ。 */
export function rot(m: Model, part: Part): void {
  const r = m.r;
  for (let i = 0; i < m.mat.length; i++) {
    if (m.mat[i] !== HIDE || m.part[i] !== part) continue;
    const x = (i % m.w) / r, y = (Math.floor(i / m.w) % m.d) / r, z = Math.floor(i / (m.w * m.d)) / r;
    const h = hsh(x * 0.5, y * 0.5, z * 0.5, 61), h2 = hsh(x, y, z, 62);
    if (h < 0.32) m.mat[i] = [ROT1, ROT2, ROT3, ROT4][Math.floor(h * 12.5) % 4];
    else if (h2 < 0.04) m.mat[i] = HOLE;
  }
}

/** 横倒し：右の脇腹（-x）を上へ、左を地に。脚は横へ投げ出される。 */
export function onSide(src: Model): Model {
  const out = new Model(src.r, src.mats, src.w / 2 / src.r, 14);
  let xmax = -1;
  for (let k = 0; k < src.h; k++) for (let j = 0; j < src.d; j++) for (let i = 0; i < src.w; i++) if (src.mat[src.idx(i, j, k)]) xmax = Math.max(xmax, i);
  const zc = Math.round(9 * src.r);
  for (let k = 0; k < src.h; k++)
    for (let j = 0; j < src.d; j++)
      for (let i = 0; i < src.w; i++) {
        const at = src.idx(i, j, k);
        if (!src.mat[at]) continue;
        const ni = out.w / 2 + (k - zc), nk = xmax - i;
        if (ni < 0 || ni >= out.w || nk >= out.h) continue;
        const to = out.idx(ni, j, nk);
        out.mat[to] = src.mat[at]; out.thin[to] = src.thin[at]; out.part[to] = src.part[at];
      }
  return out;
}

export function pitchUp(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co - dz * si, c[2] + dy * si + dz * co];
}
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
