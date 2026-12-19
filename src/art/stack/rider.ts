// 火を放った騎手（主の系統の三つ目。設計書 §51）を積み重ねで作る。領主の命で町に火を放ち、逃げ遅れて馬ごと焼けた騎手。
//   馬は屍馬の骨組み（horse.ts）を、焼けて炭になった素材で作る：皮は黒い炭で、ひびの奥に熾火が灯り、裂けた脇腹の中は燃えている。
//   たてがみと尾は炎になって後ろへなびく。目は橙に光る。
//   騎手は炭になった体に、煤けた胸甲と兜。焼け焦げて裾の燻るマントが馬の尻へ垂れる。右手に高く掲げた松明（町に火を付けた物）、
//   左手は手綱を握る。体のひびにも熾火が灯る。
// 姿：歩き 4・駆ける 2（attack。身を伏せ、松明を後ろへ流す）・構え・よろめき 2・倒れ（馬ごと横倒し）と、二つの技の予兆。
//   突進 3（rear）：首を振り上げて嘶く → 後ろ脚で高く立ち上がり、前脚で宙を掻く → 前脚を下ろして低く沈み、首を前へ突き出して溜める。
//   踏みつけ 3（stomp）：前へのしかかって前脚を上げる → 前脚を相手の上へ高く突き出す → 前へ踏み下ろし、松明を振り下ろす。
//   どちらも前脚を上げるが、突進は真上へ立ってから低く沈み（まっすぐ駆けてくる）、踏みつけは前へ傾いたまま蹄が相手の上へ出る（その場で踏む）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';
import { build, rigOf, onSide, pitchUp, HY, FX, FY, HX, type Rig, HIDE, BONE, FLESH, EYE, TACK, ROT1, ROT2, ROT3, ROT4, HOLE, RUST, FEATHER, SHAFT, SLIT, HOOF, GUM } from './horse';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x120c0a;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const flat = (c: number): Mat => ({ r: R(c, c, c, c), flat: c, glow: true });

const CHAR = 17, IRON = 18, CLOTH = 19, FIRE = 20, HOT = 21, EMBER = 22, ASH = 23;
const MATS: Mat[] = [];
MATS[HIDE] = { r: rp(0x2a2422, 0.22, 0.34) }; // 炭になった皮
MATS[BONE] = { r: rp(0x8a7e68, 0.26, 0.34) }; // 煤けた骨
MATS[FLESH] = flat(0xd4562a); // 裂けた脇腹の中で燃える肉
MATS[EYE] = flat(0xffb04a);
MATS[TACK] = { r: rp(0x2a1c14, 0.2, 0.3) };
MATS[ROT1] = { r: rp(0x332a26, 0.2, 0.3) };
MATS[ROT2] = { r: rp(0x3c3634, 0.2, 0.3) }; // 灰をかぶった所
MATS[ROT3] = { r: rp(0x1c1716, 0.2, 0.3) };
MATS[ROT4] = { r: rp(0x463e38, 0.2, 0.3) };
MATS[HOLE] = { r: R(0x0c0908, 0x0c0908, 0x0c0908, 0x0c0908), flat: 0x0c0908 };
MATS[RUST] = { r: rp(0x6a4a38, 0.18, 0.3) };
MATS[FEATHER] = { r: rp(0x6a6258, 0.2, 0.3) };
MATS[SHAFT] = { r: rp(0x3a2a1c) };
MATS[SLIT] = flat(0xc8642a);
MATS[HOOF] = { r: rp(0x1e1a18, 0.2, 0.3) };
MATS[GUM] = { r: rp(0x5a2a24, 0.18, 0.3) };
MATS[CHAR] = { r: rp(0x2e2624, 0.24, 0.34) }; // 炭になった騎手の体
MATS[IRON] = { r: rp(0x4a4440, 0.3, 0.36) }; // 煤けた胸甲と兜
MATS[CLOTH] = { r: rp(0x3a2c26, 0.2, 0.32) }; // 焼け焦げたマント
MATS[FIRE] = flat(0xf0782a);
MATS[HOT] = flat(0xffd27a);
MATS[EMBER] = flat(0xb8461e);
MATS[ASH] = { r: rp(0x58504a, 0.2, 0.3) };

export type RdPose = 'walk' | 'attack' | 'rear' | 'stomp' | 'guard' | 'stagger' | 'down';
export const RD_POSES: [RdPose, number][] = [['walk', 4], ['attack', 2], ['rear', 3], ['stomp', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

/** 蹄の位置（体の座標）を、前右・前左・後右・後左の前後のずれと上がりから。 */
const hooves = (o: [number, number, number, number], up: [number, number, number, number] = [0, 0, 0, 0]): [V3, V3, V3, V3] => [
  [-FX, FY + o[0], 1 + up[0]], [FX, FY + o[1], 1 + up[1]], [-HX, HY + o[2], 1 + up[2]], [HX, HY + o[3], 1 + up[3]],
];
/** 馬の姿。駆ける 2 枚は屍馬の駆ける姿（攻撃 1・2）を借り、二つの予兆は騎手の馬だけの姿にする。 */
function horseRig(pose: RdPose, f: number): Rig {
  switch (pose) {
    case 'attack': return rigOf('attack', 1 + f);
    case 'rear':
      // 嘶く：首を振り上げ、前脚が浮きはじめる。
      if (f === 0) return { pitch: 0.2, drop: 0, feet: hooves([2.6, 1.2, 0.8, -0.4], [4.2, 1.2, 0, 0]), poll: [0, 13.8, 25.0], headDir: [0, 0.5, 0.62], knee: [[-FX, 9.6, 12.4], null] };
      // 立ち上がる：後ろ脚を体の下へ踏み込んで高く立ち、折った前脚で宙を掻く（右は前へ伸ばし、左は胸へたたむ）。首は天を仰ぐ。
      if (f === 1) return { pitch: 0.66, drop: 0, feet: [[-FX, 9.8, 17.6], [FX, 7.0, 14.6], [-HX, HY + 2.2, 1], [HX, HY + 1.0, 1]], poll: [0, 14.6, 24.2], headDir: [0, 0.62, 0.42], knee: [[-FX, 8.8, 21.4], [FX, 8.2, 18.6]] };
      // 溜める：前脚を前へ広く踏み下ろして低く沈み、後ろ脚を引き寄せ、首を地へ低く前へ突き出す（ここから駆け出す）。
      return { pitch: -0.1, drop: 1.8, feet: hooves([4.2, 2.6, 3.0, 2.0]), poll: [0, 15.8, 19.4], headDir: [0, 0.93, -0.36] };
    case 'stomp':
      // のしかかる：立ち上がらずに前へ傾き、片方の前脚を胸の高さへ振り上げ、首を弓なりに下げて足元の相手を見る。
      if (f === 0) return { pitch: 0.16, drop: 0.4, feet: [[-FX, 10.4, 7.6], [FX, FY + 1.6, 1], [-HX, HY + 0.6, 1], [HX, HY - 0.4, 1]], poll: [0, 15.2, 21.4], headDir: [0, 0.5, -0.86], knee: [[-FX, 10.6, 13.0], null] };
      // 振りかぶる：後ろ脚を踏ん張り、両の前脚を前へまっすぐ突き出す（蹄が相手の頭の上に来る）。首は前脚の間へ下げる。
      if (f === 1) return { pitch: 0.28, drop: 0.2, feet: [[-FX, 16.0, 11.4], [FX, 15.0, 9.8], [-HX, HY + 1.6, 1], [HX, HY + 0.8, 1]], poll: [0, 15.0, 21.2], headDir: [0, 0.46, -0.88], knee: [[-FX, 11.6, 14.8], [FX, 11.0, 13.8]] };
      // 踏み下ろす：前脚を前へ叩きつけて沈み、後ろ脚は後ろへ突っ張る。
      return { pitch: -0.12, drop: 1.2, feet: hooves([7.0, 5.6, -1.4, -0.6]), poll: [0, 16.2, 18.8], headDir: [0, 0.86, -0.52] };
    default: return rigOf(pose, f);
  }
}

/** 騎手の姿：胴の前への傾き（ラジアン）、松明を持つ右手の、肩からの位置と、松明の向き。 */
interface Seat { lean: number; hand: V3; torch: V3 | null; slump?: number }
function seatOf(pose: RdPose, f: number): Seat {
  switch (pose) {
    case 'attack': return { lean: 0.62, hand: [-1.0, -2.6, 0.6], torch: [0, -0.92, 0.38] }; // 駆ける間は身を伏せ、松明を後ろへ流す
    case 'rear':
      if (f === 0) return { lean: 0.12, hand: [-0.6, 1.4, 3.8], torch: [0, 0.3, 1] }; // 嘶く間、松明を掲げる
      if (f === 1) return { lean: 0.5, hand: [-0.8, 0.2, 4.4], torch: [0, -0.15, 1] }; // 立った馬の背で前へかがみ、松明を高く突き上げる
      return { lean: 0.66, hand: [-1.0, -2.6, 0.6], torch: [0, -0.92, 0.38] }; // 駆ける姿と同じく伏せ、松明を後ろへ流す
    case 'stomp':
      if (f === 0) return { lean: 0.22, hand: [-0.6, 1.0, 4.0], torch: [0, 0.2, 1] };
      if (f === 1) return { lean: 0.16, hand: [-0.8, -2.2, 3.6], torch: [0, -0.86, 0.5] }; // 松明を後ろへ振りかぶる
      return { lean: 0.6, hand: [-0.6, 3.6, -0.8], torch: [0, 0.86, -0.5] }; // 松明を前へ振り下ろす
    case 'stagger': return { lean: -0.2 - f * 0.1, hand: [-1.6, 0.6, -2.8], torch: [-0.3, 0.4, -0.6], slump: 0.4 };
    case 'down': return { lean: -1.35, hand: [-2.0, -1.0, -0.4], torch: null };
    default: return { lean: 0.1 + (pose === 'walk' && f % 2 ? 0.04 : 0), hand: [-0.6, 1.0, 2.8], torch: [0, 0.2, 1] };
  }
}

const cache = new Map<string, Model>();
export function rider(pose: RdPose, f: number, r: number): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose === 'down') {
      // 馬ごと横倒しになった骸：騎手は鞍から仰向けに馬の背へ倒れ、松明は手を離れた。
      const lie: Rig = { pitch: 0, drop: 0, feet: [[-FX - 0.6, FY + 2.6, 2], [FX - 0.4, FY + 0.6, 2.6], [-HX - 0.6, HY - 2.4, 2], [HX, HY - 0.4, 2.8]], poll: [0, 14.4, 17.2], headDir: [0, 0.96, -0.28] };
      m = onSide(make(lie, seatOf('down', 0), r, 0, true));
    } else m = make(horseRig(pose, f), seatOf(pose, f), r, f, false);
    cache.set(key, m);
  }
  return m;
}

function make(g: Rig, seat: Seat, r: number, f: number, down: boolean): Model {
  const m = build(g, r, f, new Model(r, MATS, 21, down ? 34 : 46));
  const hipC: V3 = [0, HY, 14 - g.drop];
  const P = (p: V3): V3 => pitchUp(add(p, [0, 0, -g.drop]), hipC, g.pitch);

  // 炎のたてがみと尾：首と尾の毛の上に、後ろ上へなびく炎の舌。駆ける間ほど長く後ろへ流れる。
  const run = seat.lean > 0.5 ? 1 : 0;
  const nb = P([0, 6.6, 15.8]), poll = P(g.poll);
  if (!down) {
    for (let i = 0; i < 7; i++) {
      const p = lerp3(add(nb, [0, -1.2, 2.6]), add(poll, [0, -0.8, 1.6]), i / 6);
      const len = 1.6 + hsh(i, f, 0, 141) * 1.6 + run * 1.2;
      tongue(m, p, add(p, [0, -len * (0.6 + run * 0.4), len * (0.9 - run * 0.4)]), 0.7);
    }
    const tb = P([0, -8.8, 16.8]);
    for (let i = 0; i < 3; i++) tongue(m, add(tb, [(i - 1) * 0.5, -0.6, -1.0 - i * 1.4]), add(tb, [(i - 1) * 0.6, -3.2 - run * 2.2, 1.2 + i * 0.4 - run * 1.6]), 0.8);
  }

  // 鞍と焼けた鞍敷。
  m.fill(Part.Body, [-5, -5, 14], [5, 4, 22], (x, y, z) => {
    const [, by, bz] = pitchUp(add([x, y, z], [0, 0, 0]), hipC, -g.pitch);
    const bz2 = bz + g.drop;
    if (by < -3.0 || by > 1.6 || bz2 < 16.0 || bz2 > 17.6 || Math.abs(x) > 3.4 + (17.6 - bz2) * 0.4) return 0;
    return bz2 < 16.6 && Math.abs(x) > 3.0 ? (hsh(x, y, 0, 143) < 0.3 ? EMBER : CLOTH) : TACK;
  });

  // 騎手の脚：鞍をまたいで馬の脇へ下り、鐙に足をかける。
  for (const sd of [-1, 1]) {
    const hip = P([sd * 1.6, -0.6, 18.0]), knee = P([sd * 3.8, 1.6, 15.0]), foot = P([sd * 3.9, 0.6, 11.4]);
    m.cap(Part.LegR, hip, knee, 1.25, CHAR);
    m.cap(Part.LegR, knee, foot, 1.0, CHAR);
    m.box(Part.LegR, foot[0] - 0.7, foot[1] - 0.6, foot[2] - 0.8, foot[0] + 0.7, foot[1] + 1.4, foot[2] + 0.2, IRON); // 鉄靴
  }

  // 胴：鞍から上へ、前へ傾ける。煤けた胸甲。
  const base: V3 = [0, -0.6, 18.4];
  const up: V3 = [0, Math.sin(seat.lean), Math.cos(seat.lean)];
  const side: V3 = [1, 0, 0];
  const at = (u: number, s = 0, fwd = 0): V3 => P(add(add(base, scale(up, u)), add(scale(side, s), [0, fwd * Math.cos(seat.lean), -fwd * Math.sin(seat.lean)])));
  m.cap(Part.Body, at(0.6), at(6.0), 2.1, CHAR);
  m.ell(Part.Body, at(4.2, 0, 0.5), 2.3, 1.9, 2.1, IRON); // 胸甲
  m.cap(Part.Body, at(5.6, -2.2), at(5.6, 2.2), 1.0, IRON); // 肩当て
  // 頭と兜：兜は上半分、面頬の隙間に橙の目。
  const head = at(8.2, 0, 0.2 + (seat.slump ?? 0));
  m.ell(Part.Head, head, 1.5, 1.6, 1.7, CHAR);
  m.fill(Part.Head, add(head, [-2, -2, -0.4]), add(head, [2, 2, 2.4]), (x, y, z) => {
    const d = [x - head[0], y - head[1], z - head[2]];
    if (d[2] < -0.2 || (d[0] / 1.75) ** 2 + (d[1] / 1.85) ** 2 + (d[2] / 1.95) ** 2 > 1) return 0;
    return IRON;
  });
  const face = add(head, scale(norm([0, Math.cos(seat.lean) * 1, -Math.sin(seat.lean) * 1 + 0.15]), 1.6));
  for (const sd of [-1, 1]) m.feature(add(face, [sd * 0.55, 0, 0.1]), norm([0, Math.cos(seat.lean), -Math.sin(seat.lean)]), EYE);

  // マント：肩から馬の尻へ垂れる、焼け焦げてちぎれた布。裾は燻っている。
  for (let i = 0; i < 6; i++) {
    const s = -2.0 + i * 0.8;
    const top = at(5.4, s, -1.2), len = 6.5 + hsh(i, 0, 0, 147) * 3 + run * 2;
    const end = add(top, [s * 0.4, -len * (0.55 + run * 0.35), -len * (0.8 - run * 0.4)]);
    if (hsh(i, 1, 0, 147) < 0.2) continue; // 焼け落ちた所
    m.cap(Part.Extra, top, end, 0.7, (_x, _y, _z, t) => (t > 0.82 ? (hsh(i, t * 9, 0, 149) < 0.5 ? EMBER : ASH) : CLOTH));
  }

  // 左手は手綱を握り、手綱は馬の口元へ。
  const lSh = at(5.4, 2.3), lHand = P([1.2, 4.4, 18.0 + seat.lean * 1.5]);
  m.cap(Part.ArmL, lSh, lerp3(lSh, lHand, 0.5), 0.85, CHAR);
  m.cap(Part.ArmL, lerp3(lSh, lHand, 0.5), lHand, 0.75, CHAR);
  if (!down) for (const sd of [-1, 1]) m.cap(Part.Extra, lHand, add(poll, [sd * 1.6, 1.6, -0.8]), 0.3, TACK, true);

  // 右手は松明を握る。
  const rSh = at(5.4, -2.3), rHand = add(rSh, seat.hand);
  m.cap(Part.ArmR, rSh, lerp3(rSh, rHand, 0.5), 0.85, CHAR);
  m.cap(Part.ArmR, lerp3(rSh, rHand, 0.5), rHand, 0.75, CHAR);
  if (seat.torch) {
    const td = norm(seat.torch), tip = add(rHand, scale(td, 4.2));
    m.cap(Part.ItemR, add(rHand, scale(td, -1.4)), tip, 0.4, SHAFT, true);
    m.ell(Part.ItemR, tip, 0.6, 0.6, 0.6, EMBER);
    // 炎：先から上へ（駆ける間は後ろへ）伸びる。フレームごとに揺れる。
    const flick = 0.6 + hsh(f, 0, 0, 151) * 0.8;
    const fl = add(tip, run ? [0, -2.6 - flick, 0.8] : [0, -0.2, 2.2 + flick]);
    tongue(m, tip, fl, 1.1);
  }

  // 炭の皮と体のひびの奥に灯る熾火：点を散らすと斑の模様に見えるので、うねる細い筋にする。
  for (let i = 0; i < m.mat.length; i++) {
    const v = m.mat[i];
    if (v !== CHAR && v !== HIDE) continue;
    const x = (i % m.w) / r, y = (Math.floor(i / m.w) % m.d) / r, z = Math.floor(i / (m.w * m.d)) / r;
    const crack = Math.abs(Math.sin(x * 0.9 + y * 0.55 + Math.sin(z * 0.8) * 1.6) + Math.sin(z * 1.1 - y * 0.45 + x * 0.3));
    if (crack < 0.09) m.mat[i] = EMBER;
  }
  return m;
}

/** 炎の舌：根元は白く熱く、外は橙。先へ細る。 */
function tongue(m: Model, a: V3, b: V3, rad: number): void {
  m.cap(Part.Extra, a, b, rad, (_x, _y, _z, t) => (t < 0.35 ? HOT : FIRE));
  m.cap(Part.Extra, lerp3(a, b, 0.5), b, rad * 0.55, FIRE);
}

function norm(v: V3 | number[]): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
