// 住民を積み重ねで作り込む。見本は前のドット絵（消した）。
// 体（脚・上着・帯・腕・首・頭・髪・顔）は皆で同じ作りにし、務めごとの帽子・道具・前掛けなどを足していく。
// 姿：立つ 2（息で頭がわずかに沈む）・歩き 4・働く 2（振り上げる・打ち下ろす）・攻撃 3（振り上げる・突く・振り抜く）・倒れ 1（仰向け）。
//
// 一体目：大人の男の農夫（髪 1・肌 1・服 0）。麦わら帽子（広いつば・顔につばの影）・茶の上着・革の帯・暗いズボン・長靴。
//   鍬はふだん右手で杖のように立てて持ち（刃は頭の上）、働く時は振り上げて地面へ打ち下ろす。
// 二体目：大人の女の薬師（髪 1＝まとめ髪・肌 1・服 0）。女の体つき（胴が一段短く、肩と腰が細い）に、すねまでのスカート。
//   三角巾（後ろへ三角に垂れる）・緑の前掛け（胸当てと腰から下の前）・縄の帯・右腰の薬草の束・背の籠・右手の鎌。
// 三体目：男の子（髪 1＝短い髪・肌 1・服 0。務めなし）。背丈 16 のうち頭が 5（ドット絵の RIG_CHILD）。首はなく頭が肩に乗る。
//   細い胴（大人の 3 分の 2 の幅）・腰までの短い上着（裾は広がらない）・革の帯・細い脚。帽子も道具もない。
//   働く：深くしゃがみ、両手を代わる代わる前の低い所へ伸ばす。攻撃：拳を胸へ引く → 右足を踏み込んで突く → 腕を下ろす。
import { Model, Part, laid, laidProne, hsh, add, lerp3, thrustTrail, ramp, type Mat, type V3 } from './kit';

import { SKIN, SKIN_SH, HAIR, CLOTH, CLOTH_D, PANTS_M, BOOTS, BELT, STRAW, STRAW_D, WOOD, IRON, BUCKLE, APRON, APRON_D, SCARF, SCARF_D, ROPE, HERB, HERB_L, STEEL, SHIRT, SHIRT_D, SICK_SPOT, BLOOD, FROST, ASH, WET, TWIG, TWIG_G, BANDAGE, matsOf, garbOf, frameOf, backShift, type Look, type Garb3, type Frame } from './resmats';
import { gearOf, holdGear, hoeTool, RES_TOOL, rigHold, headOf, rigJob, posture, rigRisen, risenFace, armMat, torsoOf, beltOf, girlHead, greyHead } from './resgear';
export type { Look, Hold } from './resmats';

export const FARMER: Look = { sex: 'm', age: 'adult', job: 'farmer', hair: 1, skin: 1, cloth: 0 };
export const HERBALIST: Look = { sex: 'f', age: 'adult', job: 'herbalist', hair: 1, skin: 1, cloth: 0 };
export const BOY: Look = { sex: 'm', age: 'child', job: 'none', hair: 1, skin: 1, cloth: 0 };

export type ResPose = 'idle' | 'walk' | 'work' | 'attack' | 'down' | 'climb' | 'fallen' | 'hurt';
// 働く・攻撃は 4 フレーム。働く：振り上げる途中 → 振り上げ切る（溜め） → 打つ → 跳ね返り。攻撃：溜め → 打つ → 振り抜く → 戻る。
// 務めごとの姿は 2 フレーム（働く）・3 フレーム（攻撃）で作ってあり、足りないフレームは前後の姿の間を取って作る（rigOf）。
// 梯子を登る（§36）は 4 フレーム：右手を上の段へ伸ばし左足を上げる → 両手両足が揃う → 左右を入れ替える → 揃う。
// 倒れ伏す（§45）は 2 フレーム（うつ伏せのほふく前進）：右の肘を前へ出す → 左の肘を前へ出す（ゆっくり行き来させ、這う・もがく姿にする）。
// 打たれた（のけぞる）は 1 フレーム：立つ姿から上体を後ろへ反らし、腰を落として両手を後ろへ跳ね上げる。
export const RES_POSES: [ResPose, number][] = [['idle', 2], ['walk', 4], ['work', 4], ['attack', 4], ['down', 1], ['climb', 4], ['fallen', 2], ['hurt', 1]];

export interface Rig {
  crouch: number;
  bob: number; // 頭だけの沈み
  stride: [number, number];
  lift: [number, number];
  /** 胴を前へ倒す角度。 */
  lean: number;
  handR: V3; handL: V3;
  /** 道具の柄の向き（手から先へ）。 */
  tool: V3;
  /** 背の籠を下ろしている（倒れ：籠を背負ったまま寝かせると、籠に体が乗り上げる）。 */
  noBasket?: boolean;
  /** 左手の道具の向き（鍛冶屋の火ばさみ・狩人の弓など）。 */
  toolL?: V3;
  /** 弓の腹の向き（弦から弓の背へ。弓の面は toolL とこの向きで決まる）。 */
  belly?: V3;
  /** 道具の長さ（杖など、姿で持ち方が変わる物）。 */
  reach?: number;
  /** 主人公（騎士でない住民が戦う姿）：片手武器なら左手に丸盾か松明。 */
  hero?: import('./knight').Off;
  /** 主人公の右手の物（ドット絵の heroSprite の weapon）：剣・槍・杖・務めの道具。 */
  weapon?: 'sword' | 'spear' | 'stick' | 'tool';
  /** 丸盾の面の向き（外側）。 */
  shieldN?: V3;
  /** 手の物を持たない（亡骸。帽子や背の物は残す）。 */
  bare?: boolean;
  /** 宙に吊られている（脚をそろえ、つま先が下を向く）。 */
  dangle?: boolean;
  /** 頭を横へ傾ける量（吊られ屍）。 */
  headDx?: number;
  /** 弓を引いている。 */
  drawn?: boolean;
  /** 肘の位置（決めなければ肩と手の間から求める。肩に担ぐ時など）。 */
  elbowR?: V3; elbowL?: V3;
  /** 曲がった背（老人）：首から上を前へ出す量。 */
  stoop?: number;
  /** 槍を突いている（主人公の槍は、構えていない時は穂先を上へ立てるが、突く間は寝かせたまま）。 */
  thrust?: boolean;
  /** 両手で持った石の真ん中（矢が尽きて落とす石。§36）。 */
  stone?: V3;
  /** 摘み取った薬草の束（右手に握る）。 */
  herb?: V3;
  /** 刈り入れで抱えている穂の束（左手）。 */
  sheaf?: V3;
  /** 斧の刃の向き（柄から刃先へ）。決めなければ柄の向きから求める（振り下ろす向きの前）。 */
  blade?: V3;
  /** 鐘の綱を握る所（両手の間。綱は上から垂れてここを通る）。 */
  rope?: V3;
  /** 胴をひねる角度（上から見て、正は胸が右を向き、右の肩が後ろへ下がる）。肩でいっぱいに回し、帯から下と頭は回さない。 */
  twist?: number;
  /** 手の物が地面や台（畑・金床・木の根元）へ届く姿（働く）。体つきで背が違っても、膝で高さを合わせて同じ所へ届かせる（fitRig）。 */
  low?: boolean;
}

/** quirk は職業の姿勢の癖（立つ・歩く姿だけ。resgear の posture）を付けるか。立ち姿から別の姿を作る時は付けない。 */
function rigOf(l: Look, pose: ResPose, f: number, quirk = true): Rig {
  const r0 = rigOf0(l, pose, f, quirk), r = pose === 'work' && workReachesDown(l) ? { ...r0, low: true } : r0;
  return l.hurt ? wounded(l, pose, r) : r;
}

/** 手の物で打つ・摘む・刈る・手当てする物（地面・金床・木の根元・倒れた人）。祈る・綱を引く・弓・石は届かせない。 */
const DOWN_HOLDS: ReadonlySet<NonNullable<Look['hold']>> = new Set(['hoe', 'smith', 'axe', 'pick', 'hammer', 'reap', 'pluck', 'tend', 'butcher', 'knife']);
/** 務めの道具で働く姿が、地面や台へ届かない務め（司祭の祈り・見張りの稽古・狩人の弓・鐘つきと祓い手の振る物・行商人の杖）。 */
const UPRIGHT_WORK: ReadonlySet<Look['job']> = new Set(['priest', 'watchman', 'hunter', 'bellringer', 'exorcist', 'peddler']);
function workReachesDown(l: Look): boolean {
  return l.hold ? DOWN_HOLDS.has(l.hold) : !UPRIGHT_WORK.has(l.job);
}

/**
 * 深手の姿（§40）：立つ・歩く時に少し前かがみになり、空いた左手で脇腹を押さえる
 * （左手に物を持つ姿・主人公の盾と松明はそのまま）。
 */
export function wounded(l: Look, pose: string, g: Rig): Rig {
  // 子どもの主人公の姿は大人の数を縮めて作る（resgear の rigHero）ので、沈みも同じ割合で縮める。
  if (pose !== 'idle' && pose !== 'walk') return g;
  const kid = l.age === 'child', r: Rig = { ...g, lean: g.lean + 0.2, crouch: g.crouch + (kid && g.hero ? 0.48 : 0.8), stoop: (g.stoop ?? 0) + 0.6 };
  if (!r.toolL && !r.stone && !r.drawn && !r.hero) r.handL = kid ? [1.1, 1.9, 6.8] : [1.6, 2.8, 12.4 - r.crouch];
  return r;
}

function rigOf0(l: Look, pose: ResPose, f: number, quirk = true): Rig {
  const r = rigPose(l, pose, f);
  return quirk && !l.risen && (pose === 'idle' || pose === 'walk') ? posture(l, r) : r; // 持ち替えた物を持っていても、同じ職業なら同じ姿勢
}

/** 姿のリグ（職業の姿勢の癖を付ける前）。 */
function rigPose(l: Look, pose: ResPose, f: number): Rig {
  if (pose === 'climb') return rigClimb(l, f);
  if (pose === 'hurt') return recoil(l, rigPose(l, 'idle', 0));
  if (l.risen) return rigRisen(l, pose, f);
  // 鍬（畑の世話）・火ばさみと大槌（鍛える）は、その務めの働く姿を借りる（農夫・鍛冶屋でない主人公も同じ姿で振る）。
  if ((l.hold === 'hoe' || l.hold === 'smith') && l.age !== 'child') return rigPose({ ...l, hold: undefined, job: l.hold === 'hoe' ? 'farmer' : 'blacksmith' }, pose, f);
  if (l.hold && l.age !== 'child') return rigHold(l, pose, f);
  // 狩人の働く姿（狩り）は、振る道具の拍子ではなく、弓を引いて放つ 4 フレーム（resgear.ts の rigHunter）。
  if (pose === 'work' && l.job === 'hunter' && l.age === 'adult') return rigBase(l, pose, f);
  if (pose === 'work') {
    // 0 振り上げる途中（打った姿から振り上げた姿への半ば）・1 振り上げ切る・2 打つ・3 打った後の跳ね返り。
    const up = rigBase(l, 'work', 0), down = rigBase(l, 'work', 1);
    return f === 0 ? between(down, up, 0.5) : f === 1 ? up : f === 2 ? down : between(down, up, 0.2);
  }
  if (pose === 'attack' && f === 3) return between(rigBase(l, 'attack', 2), rigBase(l, 'idle', 0), 0.5);
  return rigBase(l, pose, f);
}

/**
 * のけぞる姿：手にする物（務めの道具・抱えた荷）はそのままに、立つ姿の上体を後ろへ反らし、腰を落として両手を後ろ上へ跳ね上げる。
 * 子どもは体の大きさに縮める。
 */
function recoil(l: Look, g: Rig): Rig {
  const k = l.age === 'child' ? 0.6 : 1;
  const back = (h: V3, side: number): V3 => [h[0] + side * 1.6 * k, h[1] - 1.8 * k, h[2] + 2.4 * k];
  const tilt = (v: V3): V3 => { const w: V3 = [v[0], v[1] - 0.45, v[2]], n = Math.hypot(w[0], w[1], w[2]); return [w[0] / n, w[1] / n, w[2] / n]; };
  return {
    ...g, lean: g.lean - 0.24, crouch: g.crouch + 1 * k, bob: 0.8 * k, stride: [-1.2 * k, 0.8 * k],
    handR: back(g.handR, -1), handL: back(g.handL, 1), tool: tilt(g.tool), ...(g.toolL ? { toolL: tilt(g.toolL) } : {}),
  };
}

/**
 * 梯子を登る（§36）：梯子の方（前）を向き、両手で前の段を握る。手と反対の足を上の段へ上げ、左右を代わる代わる。
 * 手の物は持たない（両手は梯子に）。務めの道具・弓は、登り切ってから持つ（描画側が hold を渡さない）。
 */
function rigClimb(l: Look, f: number): Rig {
  const fem = l.sex === 'f', crouch = 0.4;
  const hip = (l.age === 'child' ? 6 : l.age === 'elder' ? 10 : 11) - crouch;
  // 肩の付け根（build と同じ）。手は腕の長さ（付け根から 6 ほど）の内に置く。
  const shz = hip + torsoLen(l) - 0.8, shx = fem ? 3.5 : 3.9;
  // 0 右手が上・左足が上 → 1 揃う → 2 左手が上・右足が上 → 3 揃う。
  const s = [1, 0, -1, 0][f];
  // 上の手は肩より外へ開いて頭の脇の高さ（後ろから見ても、頭と帽子に隠れずに手が上下するのが見えるように）。
  // 下の手は胸の前で、肘を外へ張って曲げる。
  const hand = (k: number, side: number): V3 => [side * (shx + 0.5), 2.6, shz + 3.6 + k * 2];
  const elbow = (k: number, side: number): V3 => {
    const t = (k + 1) / 2, lo: V3 = [side * (shx + 1.7), 1.4, shz - 1.4], hi: V3 = [side * (shx + 0.9), 1.3, shz + 2.8];
    return lerp3(lo, hi, t);
  };
  return {
    crouch, bob: 0, lean: 0.08, stride: [1.6, 1.6], lift: [s < 0 ? 3.6 : s ? 0 : 1.8, s > 0 ? 3.6 : s ? 0 : 1.8],
    handR: hand(s, -1), handL: hand(-s, 1), elbowR: elbow(s, -1), elbowL: elbow(-s, 1), tool: [0, 0, -1], bare: true,
  };
}

/** 二つの姿の間（t＝0 で a、1 で b）。手と道具の向きは間を取り、向きは長さをそろえ直す。 */
export function between(a: Rig, b: Rig, t: number): Rig {
  const L = (x: number, y: number) => x + (y - x) * t;
  const V = (x: V3, y: V3): V3 => [L(x[0], y[0]), L(x[1], y[1]), L(x[2], y[2])];
  const D = (x: V3, y: V3): V3 => { const v = V(x, y), n = Math.hypot(v[0], v[1], v[2]); return n < 0.25 ? (t < 0.5 ? x : y) : [v[0] / n, v[1] / n, v[2] / n]; };
  const near = t < 0.5 ? a : b;
  return {
    ...near,
    crouch: L(a.crouch, b.crouch), bob: L(a.bob, b.bob), lean: L(a.lean, b.lean),
    stride: [L(a.stride[0], b.stride[0]), L(a.stride[1], b.stride[1])], lift: [L(a.lift[0], b.lift[0]), L(a.lift[1], b.lift[1])],
    handR: V(a.handR, b.handR), handL: V(a.handL, b.handL), tool: D(a.tool, b.tool),
    toolL: a.toolL && b.toolL ? D(a.toolL, b.toolL) : near.toolL,
    belly: a.belly && b.belly ? D(a.belly, b.belly) : near.belly,
    elbowR: a.elbowR && b.elbowR ? V(a.elbowR, b.elbowR) : near.elbowR,
    elbowL: a.elbowL && b.elbowL ? V(a.elbowL, b.elbowL) : near.elbowL,
    reach: a.reach != null && b.reach != null ? L(a.reach, b.reach) : near.reach,
  };
}

/** 道具の先の長さ（振りの軌跡を描くため）。弓・素手は軌跡を描かない。 */
function tipLen(l: Look): number {
  if (l.hold) return l.hold === 'axe' || l.hold === 'pick' ? 7.5 : l.hold === 'hammer' ? 5.6 : 0;
  if (l.age === 'child') return 0;
  switch (l.job) {
    case 'watchman': return 13;
    case 'hunter': case 'priest': return 0;
    case 'farmer': case 'gravekeeper': return 8;
    case 'herbalist': case 'bellringer': case 'exorcist': return 4.5;
    case 'peddler': return 7;
    default: return 6;
  }
}

/**
 * 振りの軌跡（立体の座標）：攻撃の「打つ」フレームと、斧・つるはし・槌で打つフレームに、溜めの姿から打つ姿までの道具の先の跡を描く。
 * この大きさでは道具そのものの動きが読みにくいので、跡で振った向きと速さを見せる（騎士・主人公の剣の弧と同じ考え）。
 */
export function resTrail(l: Look, pose: ResPose, f: number): { p: V3; w: number }[] | null {
  if (l.risen) return null;
  const strike = (pose === 'attack' && f === 1) || (pose === 'work' && f === 2 && !!l.hold && l.hold !== 'bow' && l.hold !== 'stone');
  if (!strike) return null;
  const len = tipLen(l);
  if (len <= 0) return null;
  const a = fitRig(l, rigOf(l, pose, f - 1)), b = fitRig(l, rigOf(l, pose, f));
  if (b.thrust) return thrustTrail(b.handR, b.tool, len);
  const out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, r = between(a, b, t);
    const tip = add(r.handR, [r.tool[0] * len * (r.reach ? r.reach / 9 : 1), r.tool[1] * len, r.tool[2] * len]);
    out.push({ p: tip, w: 0.5 + 2.2 * Math.sin(t * Math.PI) * t });
  }
  return out;
}

function rigBase(l: Look, pose: ResPose, f: number): Rig {
  if (l.age === 'child') return rigChild(pose, f);
  if (l.age === 'adult' && l.job === 'herbalist') return rigHerb(pose, f);
  if (l.age === 'adult' && l.job === 'farmer') return rigFarmer(pose, f);
  return rigJob(l, pose, f);
}

/**
 * 子ども（務めなし・道具なし）。腰 6・肩 11.6（しゃがむと下がる）。手は肩から 4 ほど下（腰の帯の少し上）に下がる。
 * 働く（ドット絵：深くしゃがみ、右手を前の低い所 → 右手は左へ払い、左手が前へ）：草をむしる・物を拾うような手。
 * 攻撃（ドット絵：引く → 突く → 下ろす）：拳を胸の脇へ引き、右足を踏み込んで胸の高さへ突き出し、腕を下ろす。
 */
function rigChild(pose: ResPose, f: number): Rig {
  const r: Rig = { crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0, handR: [-2.75, 0.45, 7.3], handL: [2.75, 0.3, 7.3], tool: [0, 0, -1] };
  switch (pose) {
    case 'idle':
      r.bob = f ? 0.6 : 0;
      break;
    case 'walk': {
      // ドット絵は脚 6 に歩幅 3 と大きい。子どもの小走りらしく、腕も大きく振る（道具がないので両腕とも）。
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 2.1, -s * 2.1];
      r.lift = [f === 3 ? 0.9 : 0, f === 1 ? 0.9 : 0];
      r.crouch = f % 2 ? -0.35 : 0;
      r.handR = [-2.75, 0.45 - s * 1.7, 7.6 + Math.abs(s) * 0.3];
      r.handL = [2.75, 0.3 + s * 1.7, 7.6 + Math.abs(s) * 0.3];
      break;
    }
    case 'work':
      // しゃがむ（腰 4）・前へ倒れる。片手を前の低い所へ、もう片手は下げるか払う。
      r.crouch = 2; r.lean = 0.3;
      if (f === 0) { r.handR = [-0.9, 5.0, 5.3]; r.handL = [2.8, 1.8, 5.3]; }
      else { r.handR = [1.9, 3.9, 4.6]; r.handL = [0.4, 5.0, 5.4]; }
      break;
    case 'attack':
      if (f === 0) { r.lean = -0.05; r.handR = [-2.3, -1.3, 9.9]; r.handL = [3.0, 0.9, 7.4]; }
      if (f === 1) { r.crouch = 0.8; r.lean = 0.16; r.stride = [1.7, -1.4]; r.handR = [-0.9, 5.4, 9.6]; r.handL = [2.8, -1.0, 7.0]; }
      if (f === 2) { r.lean = 0.05; r.stride = [0.6, -0.4]; r.handR = [-2.9, 1.1, 7.2]; }
      break;
  }
  return r;
}

/**
 * 薬師：短い鎌は、ふだん右手に下げて持つ（刃は前へ曲がる）。鍬のように杖にしないので、歩く時は両腕を振る。
 * 働く：振り上げる → 深くかがんで足元の草を刈る。攻撃：振り上げる → 前へ突き出して引っかける（刃先は下） → 体の前を振り抜く。
 */
function rigHerb(pose: ResPose, f: number): Rig {
  const r: Rig = { crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0, handR: [-3.8, 0.7, 12.1], handL: [3.8, 0.3, 12.1], tool: [0.05, 0.3, -1] };
  const raise = () => { r.handR = [-4.4, -1.6, 22.0]; r.tool = [-0.4, -0.7, 0.6]; r.lean = -0.06; };
  switch (pose) {
    case 'idle':
      r.bob = f ? 0.7 : 0;
      break;
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 2.6, -s * 2.6];
      r.lift = [f === 3 ? 1.1 : 0, f === 1 ? 1.1 : 0];
      r.crouch = f % 2 ? -0.4 : 0;
      r.handR = [-3.8, 0.7 - s * 1.8, 12.3];
      r.handL = [3.8, 0.3 + s * 1.8, 12.3];
      r.tool = [0.05, 0.3 - s * 0.4, -1];
      break;
    }
    case 'work':
      if (f === 0) raise();
      else { r.crouch = 1.6; r.lean = 0.36; r.handR = [-1.8, 5.6, 9.2]; r.tool = [0.3, 0.55, -0.78]; r.handL = [2.2, 4.8, 10.2]; }
      break;
    case 'attack':
      if (f === 0) { raise(); r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.6, 6.4, 15.4]; r.tool = [0.05, 1, 0.04]; r.handL = [3.6, -0.6, 12.4]; }
      if (f === 2) { r.lean = 0.14; r.stride = [1.8, -1.6]; r.handR = [2.0, 4.4, 11.4]; r.tool = [0.6, 0.45, -0.65]; }
      break;
  }
  return r;
}

function rigFarmer(pose: ResPose, f: number): Rig {
  const r: Rig = { crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0, handR: [-4.4, 0.9, 12.2], handL: [4.3, 0.2, 11.4], tool: [0.06, 0.08, 1] };
  switch (pose) {
    case 'idle':
      r.bob = f ? 0.7 : 0;
      break;
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 2.8, -s * 2.8];
      r.lift = [f === 3 ? 1.2 : 0, f === 1 ? 1.2 : 0];
      r.crouch = f % 2 ? -0.4 : 0;
      r.handL = [4.3, 0.2 + s * 1.8, 11.6]; // 鍬を持たない左手は大きく振る
      r.handR = [-4.4, 0.9 - s * 0.5, 12.2];
      break;
    }
    case 'work':
      if (f === 0) { r.handR = [-3.2, -1.4, 24.5]; r.tool = [0.08, -0.55, 0.83]; r.lean = -0.08; }
      else { r.crouch = 1; r.lean = 0.16; r.handR = [-1.2, 4.6, 13.4]; r.tool = [0.06, 0.72, -0.69]; r.handL = [1, 4, 13.6]; }
      break;
    case 'attack':
      if (f === 0) { r.handR = [-3.2, -1.4, 24.5]; r.tool = [0.08, -0.55, 0.83]; r.lean = -0.08; r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.4, 5.6, 16]; r.tool = [0.05, 1, -0.05]; }
      if (f === 2) { r.lean = 0.12; r.stride = [1.8, -1.6]; r.handR = [1.4, 5, 12]; r.tool = [0.45, 0.55, -0.7]; }
      break;
  }
  return r;
}

/**
 * 亡骸（ドット絵の corpseSprite）：倒れの姿から手の物を外し、仰向けに寝かせる（色の灰への寄せは焼く時の tint）。
 * 感染していれば病の色と斑。
 */
export function corpse(l: Look, r = 1): Model {
  const key = `corpse:${JSON.stringify(l)}:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = laid(build(l, { ...downRig(l), bare: true }, r), 12);
    if (l.sick) sickSpots(m);
    cache.set(key, m);
  }
  return m;
}

/**
 * 布に包んで縄で縛った亡骸（疫病の穢れの元のまわりの死の跡。設計書 §51）：亡骸の形を一回り太らせて手足の隙間を埋め、
 * 全体を布にし、体の長さに沿って三か所を縄で縛る。人の大きさは亡骸と同じなので、まわりの人と並べても縮まない。
 */
export function shroud(l: Look, r = 1, eyes = false): Model {
  const key = `shroud:${l.sex}${l.age}:${r}:${eyes ? 1 : 0}`;
  let m = cache.get(key);
  if (m) return m;
  const c = corpse({ ...l, hold: undefined }, r);
  m = new Model(c.r, SHROUD_MATS, c.w / 2 / c.r, c.h / c.r);
  const solid = (i: number, j: number, k: number) => i >= 0 && j >= 0 && k >= 0 && i < c.w && j < c.d && k < c.h && c.mat[c.idx(i, j, k)] !== 0;
  let jlo = 1e9, jhi = 0;
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        // 手足の間の隙間だけを布で埋める（両側に体がある所）。太らせると、人ではなく俵に見える。
        const on = solid(i, j, k) || (solid(i - 1, j, k) && (solid(i + 1, j, k) || solid(i + 2, j, k))) || (solid(i, j, k + 1) && solid(i, j, k - 1));
        if (!on) continue;
        m.mat[m.idx(i, j, k)] = SH_CLOTH;
        jlo = Math.min(jlo, j); jhi = Math.max(jhi, j);
      }
  const len = Math.max(1, jhi - jlo);
  const bands = [0.24, 0.5, 0.78].map((t) => Math.round(jlo + t * len));
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        const at = m.idx(i, j, k);
        if (!m.mat[at]) continue;
        // 縄は二列で締め、布は体を横切る皺で明暗を分け、大きめの斑の染みを置く（細かく散らすとノイズに見える）。
        m.mat[at] = bands.some((b) => j === b || j === b + 1) ? SH_ROPE : hsh(i * 0.3, j * 0.3, k * 0.5, 91) < 0.26 ? SH_STAIN : (j + (i >> 2)) % 4 === 0 ? SH_FOLD : SH_CLOTH;
      }
  // 疫病の塊になる山の包み：頭の所の布が裂け、白く濁った目が二つ光る（夜、灯りの外でも山に何かがいると気づける印。設計書 §51）。
  if (eyes) {
    let si = 0, sj = 0, n = 0, top = 0;
    for (let k = 0; k < c.h; k++) for (let j = 0; j < c.d; j++) for (let i = 0; i < c.w; i++) if (c.part[c.idx(i, j, k)] === Part.Head && c.mat[c.idx(i, j, k)]) { si += i; sj += j; n++; top = Math.max(top, k); }
    if (n) {
      // 目は一つ 2×2 の大きさにする（1 ピクセルだと、夜の画面で見えなかった）。
      const ci = Math.round(si / n), cj = Math.round(sj / n), gap = Math.max(2, Math.round(2 * r));
      for (const di of [-gap, gap - 1]) {
        for (const [ei, ej] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          for (let k = m.h - 1; k >= 0; k--) {
            const at = m.idx(ci + di + ei, cj + ej, k);
            if (m.mat[at]) { m.mat[at] = SH_EYE; break; }
          }
        }
      }
    }
  }
  cache.set(key, m);
  return m;
}
/**
 * 包んだ布の色：暗い灰の布に、明るい麻縄の縛り目と、黒ずんだ染み。死者の群れの骨の山（白く晒した骨）と明るさで分かれるよう、
 * 布は暗くし、縛った縄を明るく浮かせて「縄で縛った包み」と読ませる（布と骨がどちらも淡いと、穢れの元の光で同じ黄色い塊になる）。
 */
const SH_CLOTH = 1, SH_FOLD = 2, SH_STAIN = 3, SH_ROPE = 4, SH_EYE = 5;
const SHROUD_MATS: Mat[] = [
  { r: ramp(0) },
  { r: ramp(0x4a4842, 0.16, 0.34) },
  { r: ramp(0x393833, 0.14, 0.34) },
  { r: ramp(0x241f18, 0.12, 0.3) },
  { r: ramp(0xa08c5e, 0.2, 0.3) },
  { r: ramp(0xe8f2d4), flat: 0xe8f2d4, glow: true }, // 布の裂け目から光る、白く濁った目
];

/**
 * 焼けた骸（大火で落ちた町の穢れの元のまわり。設計書 §51）：亡骸の形のまま炭になり、上の面に灰が積もり、ひびに残り火が光る。
 * 人の大きさは亡骸と同じ（まわりの人と並べても縮まない）。
 */
export function charred(l: Look, r = 1): Model {
  const key = `charred:${l.sex}${l.age}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  const c = corpse({ ...l, hold: undefined }, r);
  m = new Model(c.r, CHAR_MATS, c.w / 2 / c.r, c.h / c.r);
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        if (c.mat[c.idx(i, j, k)] === 0) continue;
        const top = k + 1 >= c.h || c.mat[c.idx(i, j, k + 1)] === 0;
        // 炭の黒を主にし、上の面に灰を少し（灰が多いと骨の淡い色に寄り、焼けた人の黒い形が読めない）。炭の面に、まれに残り火のひび（細かく散らすとノイズに見えるので少なく）。
        m.mat[m.idx(i, j, k)] = top && hsh(i * 0.5, j * 0.5, k, 77) < 0.18 ? CH_ASH : hsh(i * 0.4, j * 0.4, k * 0.5, 78) < 0.03 ? CH_EMBER : (i + j + k) % 3 === 0 ? CH_CHAR2 : CH_CHAR;
      }
  cache.set(key, m);
  return m;
}
/**
 * 飢えて死んだ骸（飢えで落ちた町の穢れの元のまわり。設計書 §51）：亡骸の形から胴の両脇を削って痩せさせ、腹をへこませ、
 * 服は色の抜けたぼろにして、胸の裂け目から肋の浮いた肌を覗かせる。人の大きさは亡骸と同じ（まわりの人と並べても縮まない）。
 */
export function starved(l: Look, r = 1, bones = false): Model {
  const key = `${bones ? 'forsaken' : 'starved'}:${l.sex}${l.age}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  const c = corpse({ ...l, hold: undefined }, r);
  m = new Model(c.r, bones ? FORSAKEN_MATS : STARVED_MATS, c.w / 2 / c.r, c.h / c.r);
  // 胴の長さ（寝かせた形なので、体の長さは j、頭が小さい j の側、上が k）。胴は首（頭の下の端）から肩と腰の間の長さまで。
  // 帯から下のスカートと子どもの衣も胴と同じ部位なので、部位だけで測ると裾まで胴に数えてしまう。
  let neck = -1;
  for (let k = 0; k < c.h; k++)
    for (let j = 0; j < c.d; j++)
      for (let i = 0; i < c.w; i++) if (c.mat[c.idx(i, j, k)] && c.part[c.idx(i, j, k)] === Part.Head) neck = Math.max(neck, j);
  const jlo = neck + 1, jhi = jlo + Math.round(torsoLen(l) * r) - 1, jmid = (jlo + jhi) / 2;
  const inTorso = (j: number) => j >= jlo && j <= jhi;
  // 胴の幅は段（j）ごとに測る（肩と腰で幅が違う）。
  const ilo = new Int16Array(c.d).fill(9999), ihi = new Int16Array(c.d).fill(-1);
  for (let k = 0; k < c.h; k++)
    for (let j = jlo; j <= Math.min(jhi, c.d - 1); j++)
      for (let i = 0; i < c.w; i++) if (c.mat[c.idx(i, j, k)] && c.part[c.idx(i, j, k)] === Part.Body) { ilo[j] = Math.min(ilo[j], i); ihi[j] = Math.max(ihi[j], i); }
  const open = (i: number, j: number, k: number) => k + 1 >= c.h || c.mat[c.idx(i, j, k + 1)] === 0;
  for (let k = 0; k < c.h; k++)
    for (let j = 0; j < c.d; j++)
      for (let i = 0; i < c.w; i++) {
        const at = c.idx(i, j, k), src = c.mat[at];
        if (!src) continue;
        const torso = c.part[at] === Part.Body && inTorso(j);
        // 胴の両脇を削る（子どもの細い胴は削ると途切れるので削らない）。
        if (torso && ihi[j] - ilo[j] >= 5 && (i === ilo[j] || i === ihi[j])) continue;
        // 腹（胴の下半分）の上の面を一段削って、へこませる。
        if (torso && j > jmid && k > 1 && open(i, j, k)) continue;
        const to = m.idx(i, j, k);
        m.part[to] = c.part[at];
        if (src === SKIN || src === SKIN_SH) m.mat[to] = src === SKIN ? ST_SKIN : ST_SKIN_D;
        else if (src === HAIR) m.mat[to] = ST_HAIR;
        // 胸（胴の上半分）の上の面は、ぼろが裂けて肌が覗き、肋が横の筋になって浮く。
        else if (torso && j <= jmid && j > jlo + 1 && open(i, j, k) && hsh(i * 0.5, j * 0.3, k, 83) < 0.6) m.mat[to] = j % 2 ? ST_SKIN : ST_RIB;
        else m.mat[to] = hsh(i * 0.4, j * 0.4, k * 0.5, 84) < 0.3 ? ST_RAG_D : ST_RAG;
      }
  cache.set(key, m);
  return m;
}
/** 腰から肩までの胴の長さ（体を作る所と、飢えた骸で胴を測る所で同じ値を使う）。女の胴は一段短い。 */
export function torsoLen(l: Look): number {
  return l.age === 'child' ? 5.6 : l.sex === 'f' ? 7.3 : 8.2;
}
/**
 * 見捨てられて一人で死んだ者の骸（見捨てられた町の穢れの元のまわり。設計書 §51）：飢えた骸と同じ痩せた形を、
 * 何年も野ざらしで骨になった色にする。肌は褪せた骨、肋の間は暗い隙、ぼろは色の抜けた毛織り。
 */
export function forsaken(l: Look, r = 1): Model {
  return starved(l, r, true);
}

/**
 * 寝床で毛布をかけたまま骨になった者（見捨てられた町の、戸を内から閉ざした家の中。設計書 §51）：亡骸の形の手足の隙間を
 * 毛布で埋め（布の亡骸と同じ）、頭だけが骨で出る。毛布は褪せた赤茶の毛織りに、体を横切る折り目。
 */
export function abed(l: Look, r = 1): Model {
  const key = `abed:${l.sex}${l.age}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  const c = corpse({ ...l, hold: undefined }, r);
  m = new Model(c.r, ABED_MATS, c.w / 2 / c.r, c.h / c.r);
  const solid = (i: number, j: number, k: number) => i >= 0 && j >= 0 && k >= 0 && i < c.w && j < c.d && k < c.h && c.mat[c.idx(i, j, k)] !== 0;
  for (let k = 0; k < m.h; k++)
    for (let j = 0; j < m.d; j++)
      for (let i = 0; i < m.w; i++) {
        const at = c.idx(i, j, k);
        if (solid(i, j, k) && c.part[at] === Part.Head) {
          // 頭蓋：目と鼻の穴は、上を向いた顔の面の暗い窪み。
          const top = k + 1 >= c.h || c.mat[c.idx(i, j, k + 1)] === 0;
          m.mat[m.idx(i, j, k)] = top && hsh(i, j, k, 85) < 0.18 ? AB_HOLE : AB_BONE;
          continue;
        }
        const on = solid(i, j, k) || (solid(i - 1, j, k) && (solid(i + 1, j, k) || solid(i + 2, j, k))) || (solid(i, j, k + 1) && solid(i, j, k - 1));
        if (!on) continue;
        m.mat[m.idx(i, j, k)] = (j + (i >> 2)) % 5 === 0 ? AB_FOLD : AB_WOOL;
      }
  cache.set(key, m);
  return m;
}
/** 寝床の骸の色：褪せた骨と目の穴、褪せた赤茶の毛布と折り目。 */
const AB_BONE = 1, AB_HOLE = 2, AB_WOOL = 3, AB_FOLD = 4;
const ABED_MATS: Mat[] = [
  { r: ramp(0) },
  { r: ramp(0xa8a290, 0.18, 0.34) },
  { r: ramp(0x2a2620, 0.1, 0.3) },
  { r: ramp(0x6a4638, 0.16, 0.34) },
  { r: ramp(0x50342a, 0.14, 0.32) },
];
/** 野ざらしの骸の色（STARVED_MATS と同じ並び）：褪せた骨、骨の影、肋の間の隙、灰色の髪、色の抜けた毛織りのぼろ。 */
const FORSAKEN_MATS: Mat[] = [
  { r: ramp(0) },
  { r: ramp(0xa8a290, 0.18, 0.34) },
  { r: ramp(0x86806e, 0.16, 0.34) },
  { r: ramp(0x2a2620, 0.1, 0.3) },
  { r: ramp(0x6a6862, 0.14, 0.34) },
  { r: ramp(0x4a4e50, 0.14, 0.32) },
  { r: ramp(0x363a3c, 0.12, 0.3) },
];

/**
 * 飢えた骸の色：血の気の失せた灰色の肌と、肋の影、灰色の髪、暗いぼろ。肌は明るい黄土色にしない（穢れの元の光を受けて黄色い塊に飛ぶ）。
 * 肌とぼろの明暗の差で、横たわる人の形と肋を読ませる。
 */
const ST_SKIN = 1, ST_SKIN_D = 2, ST_RIB = 3, ST_HAIR = 4, ST_RAG = 5, ST_RAG_D = 6;
const STARVED_MATS: Mat[] = [
  { r: ramp(0) },
  { r: ramp(0x86847a, 0.16, 0.34) },
  { r: ramp(0x6c6a60, 0.14, 0.34) },
  { r: ramp(0x3a3830, 0.12, 0.3) },
  { r: ramp(0x5a5a56, 0.14, 0.34) },
  { r: ramp(0x3e3a32, 0.14, 0.32) },
  { r: ramp(0x2e2a24, 0.12, 0.3) },
];

/** 焼けた骸の色：炭の黒と焦げ茶、上に積もった灰、ひびの残り火（夜に光る）。 */
const CH_CHAR = 1, CH_CHAR2 = 2, CH_ASH = 3, CH_EMBER = 4;
const CHAR_MATS: Mat[] = [
  { r: ramp(0) },
  { r: ramp(0x1e1a17, 0.14, 0.3) },
  { r: ramp(0x2c221a, 0.14, 0.3) },
  { r: ramp(0x6a665e, 0.16, 0.34) },
  { r: ramp(0xc8642a), flat: 0xc8642a, glow: true },
];

/** 姿のリグ（倒れは寝かせる前の立ち姿・倒れ伏しは這う姿）。体つきを重ねる前（fitRig の前）。 */
export function rigFor(l: Look, pose: ResPose, f: number): Rig {
  return pose === 'down' ? downRig(l) : pose === 'fallen' ? fallenRig(l, f) : rigOf(l, pose, f);
}

const cache = new Map<string, Model>();
export function resident(l: Look, pose: ResPose, f: number, r = 1): Model {
  const key = `${l.hold ?? ''}${l.aim ?? ''}${l.sex}${l.age}${l.job}${l.hair}${l.skin}${l.cloth}${l.grey ? 'g' : ''}${l.sick ? 's' : ''}${l.risen ? 'z' : ''}${l.zombie ? 'Z' : ''}${l.hanged ? 'h' : ''}${l.armor ?? ''}${l.variant ?? ''}${l.garb ?? ''}${l.hurt ? 'w' : ''}${l.bandage ? 'b' : ''}:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：道具を体に沿わせた立ち姿を、仰向けに寝かせる（薬師の籠は下ろす）。
    const g = rigFor(l, pose, f);
    m = pose === 'down' ? laid(build(l, g, r), 12) : pose === 'fallen' ? laidProne(build(l, g, r), FALLEN_H) : build(l, g, r);
    if (l.sick) sickSpots(m);
    if (l.risen) risenRot(m);
    if (l.variant) variantDetail(m, l.variant, f);
    cache.set(key, m);
    if (cache.size > 900) cache.delete(cache.keys().next().value!); // 住民は見た目の組み合わせが多いので、古い物から捨てる
  }
  return m;
}

/**
 * 起き上がった住民の傷み：髪は抜けて地肌がのぞき（ドット絵：髪の 4 割を抜く）、服は破れて肌と古い血がのぞく
 * （破れは胴の下半分と裾に寄せる。細かく散らすと迷彩のようなノイズになる。ドット絵と同じ考え）。
 */
function risenRot(m: Model): void {
  let zlo = 1e9, zhi = 0;
  for (let i = 0; i < m.mat.length; i++) if (m.mat[i] === CLOTH || m.mat[i] === SHIRT) { const z = Math.floor(i / (m.w * m.d)); zlo = Math.min(zlo, z); zhi = Math.max(zhi, z); }
  const mid = zlo + (zhi - zlo) * 0.55;
  for (let i = 0; i < m.mat.length; i++) {
    const mt = m.mat[i];
    const x = i % m.w, y = Math.floor(i / m.w) % m.d, z = Math.floor(i / (m.w * m.d));
    if (mt === HAIR && hsh(x * 0.5, y * 0.5, z * 0.5, 7) < 0.35) m.mat[i] = SKIN;
    if ((mt === CLOTH || mt === SHIRT) && z < mid) {
      const h = hsh(x * 0.5, y * 0.5, z * 0.5, 5);
      if (h < 0.12) m.mat[i] = SKIN; else if (h > 0.95) m.mat[i] = BLOOD;
    }
  }
}

/**
 * 屍者の変わり種の仕上げ（ドット絵の variantDetail）：凍え屍は上を向いた面の半分に霜、灰被りは体に灰の斑、
 * 溺れ屍は頭と肩に濡れた光（歩くと場所が変わる＝滴り）、枝絡みは頭と肩から小枝が突き出る（先に葉）。
 */
function variantDetail(m: Model, v: NonNullable<Look['variant']>, f: number): void {
  const top = (i: number) => { const z = Math.floor(i / (m.w * m.d)); return z + 1 >= m.h || !m.mat[i + m.w * m.d]; };
  let zmax = 0;
  for (let i = 0; i < m.mat.length; i++) if (m.mat[i]) zmax = Math.max(zmax, Math.floor(i / (m.w * m.d)));
  const twigs: number[] = [];
  for (let i = 0; i < m.mat.length; i++) {
    const mt = m.mat[i];
    if (!mt || m.mats[mt].flat != null) continue;
    const x = i % m.w, y = Math.floor(i / m.w) % m.d, z = Math.floor(i / (m.w * m.d));
    const h = hsh(x, y, z, 31);
    if (v === 'frost' && top(i) && h < 0.5) m.mat[i] = FROST;
    else if (v === 'ashen' && h < 0.07) m.mat[i] = ASH;
    else if (v === 'drowned' && top(i) && z > zmax * 0.6 && hsh(x, y, z + f * 7, 33) < 0.12) m.mat[i] = WET;
    else if (v === 'thorn' && top(i) && z > zmax * 0.62 && h < 0.03) twigs.push(i);
  }
  // 小枝：上を向いた面から、斜め上へ 2〜3 ボクセル。先に葉。
  for (const [n, i] of twigs.slice(0, 5).entries()) {
    const x = i % m.w, y = Math.floor(i / m.w) % m.d, z = Math.floor(i / (m.w * m.d));
    const sx = n % 2 ? 1 : -1;
    for (let k = 1; k <= 3; k++) {
      const X = x + Math.round(sx * k * 0.6), Z = z + k;
      if (X < 0 || X >= m.w || Z >= m.h) break;
      const at = m.idx(X, y, Z);
      m.mat[at] = k === 3 ? TWIG_G : TWIG; m.thin[at] = 1; m.part[at] = Part.Extra;
    }
  }
}

/** 病の斑：肌のボクセルの 4 分の 1 ほどを灰緑の斑にする（ドット絵の sickRecolor と同じ割合）。 */
export function sickSpots(m: Model): void {
  for (let i = 0; i < m.mat.length; i++) {
    if (m.mat[i] !== SKIN && m.mat[i] !== SKIN_SH) continue;
    const x = i % m.w, y = Math.floor(i / m.w) % m.d, z = Math.floor(i / (m.w * m.d));
    if (hsh(x * 0.5, y * 0.5, z * 0.5, 77) < 0.24) m.mat[i] = SICK_SPOT;
  }
}

/** 倒れ伏した者を寝かせた時の高さ（上体を起こすので、亡骸より高い）。 */
const FALLEN_H = 16;
/**
 * 倒れ伏した姿（§45。寝かせる前の立ち姿で作り、うつ伏せに寝かせる）：亡骸（仰向けに伸び切って手の物もない）と見分けられ、
 * 這う姿に見えるよう、ほふく前進の形にする。胴はわずかに反らせて（うつ伏せに寝かせると胸が少し浮く）、両肘を地につき、
 * 前腕を地に這わせる。片方の肘を頭の脇まで前へ出し、もう片方は胸の脇へ引いて、フレームごとに左右を入れ替える（腕立てのように伸ばさない）。
 * 手の物は落としている。前（+y）が地面の側、上（+z）が頭の先。
 */
function fallenRig(l: Look, f: number): Rig {
  const kid = l.age === 'child';
  const k = kid ? 0.6 : 1;
  const r: Rig = { ...rigOf(l, 'idle', 0, false), bare: true, noBasket: true, bob: 0, crouch: 0, stride: [0.3, -0.3], lift: [0, 0] };
  r.lean = f ? -0.34 : -0.28; // 肘で胸と頭を持ち上げ、前を見る（亡骸のように伸び切らない）
  // 肩の高さ（build の sho と同じ割り出し）から、肘と手を置く。地面の側（+y）は胸の前の面のすぐ外。
  const sho = (kid ? 6 : l.age === 'elder' ? 10 : 11) + torsoLen(l);
  const ground = 2.6 * k;
  const fwd = (side: number): [V3, V3] => [[side * 3.0 * k, ground, sho + 3.2 * k], [side * 1.7 * k, ground + 0.4, sho + 7.4 * k]];
  const back = (side: number): [V3, V3] => [[side * 3.8 * k, ground, sho - 3.0 * k], [side * 2.6 * k, ground + 0.4, sho + 1.0 * k]];
  const [eR, hR] = f ? back(-1) : fwd(-1), [eL, hL] = f ? fwd(1) : back(1);
  r.elbowR = eR; r.handR = hR; r.elbowL = eL; r.handL = hL;
  return r;
}

/** 倒れの姿（道具を体に沿わせた立ち姿。寝かせる前）。 */
function downRig(l: Look): Rig {
  const old = l.age !== 'elder' && (l.job === 'herbalist' || l.job === 'farmer' || (l.age === 'child' && l.sex === 'm'));
  return l.age === 'child' && !old ? rigOf(l, 'idle', 0, false) : !old ? rigJob(l, 'down', 0)
    : l.job === 'herbalist'
    ? { ...rigOf(l, 'idle', 0, false), handR: [-3.9, 0.4, 12], tool: [0, 0.06, -1], noBasket: true }
    : { ...rigOf(l, 'idle', 0, false), handR: [-4.4, 0.6, 12], tool: [0, 0.06, -1] };
}

export interface Ctx {
  m: Model; l: Look; G: Garb3; F: Frame; g: Rig; r: number; fem: boolean; kid: boolean; elder: boolean;
  hip: number; belt: number; sho: number;
  /** 胴の中の点を世界へ（胴の傾き）。 */
  T: (p: V3) => V3;
  /** 世界の点を胴の中へ。 */
  Ti: (x: number, y: number, z: number) => V3;
  /** 胴の面に付く物（紐・帯の結び目・背の物）の点を、既定の体の寸法で書いたまま、体つき（§54）の幅と厚みに合わせて世界へ。 */
  Tb: (p: V3) => V3;
  /** Ti で形を決める m.fill の範囲（胴をひねった時は、回した胴が収まるよう横に広げる）。 */
  B: (lo: V3, hi: V3) => [V3, V3];
  legs: [V3, V3, V3][];
  /** 頭の中心（頭を作ってから入る）。 */
  hc: V3;
}

/** 働く姿のリグ（騎士の働く姿が、住民の働く姿をリターゲットして使う。knight.ts の rigWork）。 */
export function workRig(l: Look, f: number): Rig { return rigOf(l, 'work', f); }

/** 住民の体を、決めた姿で組む（主人公など、ほかのスプライトが使う）。 */
export function buildRes(l: Look, g: Rig, r: number): Model { return build(l, g, r); }

/**
 * 姿のリグは、体つき（§54 の職業の体）を重ねる前の体の寸法で作ってある。体つきで肩が上下した分だけ、手と手に付いた物を肩と一緒に動かす
 * （肩幅の差は、腕の向きで吸わせる）。地面や台へ届く姿（low）は、手を動かさずに膝を曲げ伸ばしして肩を元の高さへ戻す（道具が浮かず、沈まない）。
 * 背の低い体は、しゃがんでいる分までしか腰を上げられないので、振り上げた姿では手が下がる（打つ姿はしゃがむので、道具は届く）。
 * 描く体（build）と、手の物の先から求める物（振りの軌跡・松明の炎）は、どれもこれを通したリグを使う。
 */
const KNEE_SLACK = 0.2;
export function fitRig(l: Look, g: Rig): Rig {
  const F = frameOf(l), dz = F.leg + F.torso;
  if (!dz) return g;
  // 背の低い体が膝を伸ばして腰を上げられるのは、その姿でしゃがんでいる分と、曲げた膝のゆとりまで（脚を伸ばさない）。足りない分は手を下げる。
  const lift = g.low ? Math.max(dz, -Math.max(0, g.crouch) - KNEE_SLACK) : 0, rest = dz - lift;
  if (g.low && !rest) return { ...g, crouch: g.crouch + dz };
  const up = (p: V3): V3 => [p[0], p[1], p[2] + rest];
  const o = (p: V3 | undefined): V3 | undefined => (p ? up(p) : undefined);
  return { ...g, crouch: g.crouch + lift, handR: up(g.handR), handL: up(g.handL), elbowR: o(g.elbowR), elbowL: o(g.elbowL), stone: o(g.stone), herb: o(g.herb), sheaf: o(g.sheaf), rope: o(g.rope) };
}

function build(l: Look, g0: Rig, r: number): Model {
  const g = fitRig(l, g0), F = frameOf(l);
  // 吊られている時は、縄を高く伸ばすため背の高い箱。背の高い体つきは、振り上げた手の物が切れないよう、伸びた分だけ高くする。
  const m = new Model(r, matsOf(l), 15, (g.dangle ? 46 : 32) + Math.max(0, F.leg + F.torso));
  const G: Garb3 = garbOf(l);
  const fem = l.sex === 'f', kid = l.age === 'child', elder = l.age === 'elder', herb = l.job === 'herbalist' && !kid && !elder;
  const farmer = l.job === 'farmer' && !kid && !elder;
  const SH = G.shirt != null ? SHIRT : CLOTH, SH_D = G.shirt != null ? SHIRT_D : CLOTH_D;
  const apr = herb || G.apron === 'short'; // 胸当てのある短い前掛け（薬師・大工）
  // 女の体は胴が一段短い（ドット絵の RIG_ADULT_F：胴 8・腕 7。脚と頭は男と同じ）。
  // 子どもは脚 6・胴 6（ドット絵の RIG_CHILD）。帯は腰のすぐ上。
  const hip = (kid ? 6 : elder ? 10 : 11) + F.leg - g.crouch, belt = hip + (kid ? 0.55 : 1), sho = hip + torsoLen(l) + F.torso;
  const pivot: V3 = [0, 0, hip];
  // 胴の傾き（前へ倒す）と、ひねり（腰を軸に回す）。胴の中の点を世界へ・世界の点を胴の中へ。
  // ひねりは胴の軸まわりで、高さで変わる：帯から下は回さず（脚・裾は前のまま）、肩でいっぱいに回し、首から上は戻す
  // （顔は打つ先を向いたまま）。肩掛け・頭巾・長い髪は、その間を高さに沿ってなめらかにつなぐ。
  const tw = g.twist ?? 0;
  const twAt = (lz: number): number => {
    if (lz <= belt) return 0;
    if (lz < sho - 1) return tw * (lz - belt) / (sho - 1 - belt);
    if (lz < sho + 0.5) return tw;
    if (lz < sho + 2) return tw * (sho + 2 - lz) / 1.5;
    return 0;
  };
  const T = tw ? (p: V3): V3 => rot(yaw(p, twAt(p[2])), pivot, g.lean) : (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = tw
    ? (x: number, y: number, z: number): V3 => { const q = rot([x, y, z], pivot, -g.lean); return yaw(q, -twAt(q[2])); }
    : (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);
  const B = (lo: V3, hi: V3): [V3, V3] => (tw ? twistBox(lo, hi, tw) : [lo, hi]);
  const Tb = (p: V3): V3 => T([p[0] * F.wide, p[1] * F.deep, p[2]]);
  const ctx: Ctx = { m, l, G, F, g, r, fem, kid, elder, hip, belt, sho, T, Ti, Tb, B, legs: [], hc: [0, 0, 0] };

  // 脚：ズボンと長靴。膝は前へ曲がる。
  const legs = ctx.legs;
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    if (kid) {
      // 子どもの細い脚（ドット絵は 1 ピクセル）。回しても点線にならないよう太さは 2 ボクセル（半径 0.85）に保ち、
      // 細さは左右の脚の間を詰めて出す。腿とすねの長さを保って膝を前へ出す（深くしゃがんでも脚が縮まない）。
      const top: V3 = [side * 0.8, 0, hip];
      const foot: V3 = [side * 0.9, g.stride[i], 0.85 + g.lift[i]];
      const mid = lerp3(top, foot, 0.5), half = Math.hypot(foot[1] - top[1], foot[2] - top[2]) / 2;
      const knee = add(mid, [0, Math.max(0.35, Math.sqrt(Math.max(0, 2.7 * 2.7 - half * half))), 0]);
      legs.push([top, knee, foot]);
      m.cap(part, top, knee, 0.85, PANTS_M);
      m.cap(part, knee, foot, 0.85, (_x, _y, z) => (z < foot[2] + 1.5 ? BOOTS : PANTS_M));
      m.box(part, foot[0] - 0.85, foot[1] - 0.75, foot[2] - 0.85, foot[0] + 0.85, foot[1] + 1.5, foot[2] + 0.15, BOOTS);
      continue;
    }
    const top: V3 = [side * 1.0, 0, hip];
    const foot: V3 = g.dangle ? [side * 0.95, 0.2, 1.6] : [side * 1.2, g.stride[i], 1 + g.lift[i]];
    const knee = add(lerp3(top, foot, 0.5), [0, g.dangle ? 0.15 : 0.6 + g.crouch * 1.2 + g.lift[i] * 1.2, 0]);
    legs.push([top, knee, foot]);
    m.cap(part, top, knee, 1.0 * F.thigh, PANTS_M);
    m.cap(part, knee, foot, 0.95 * Math.sqrt(F.thigh), (_x, _y, z) => (z < foot[2] + 2.2 ? BOOTS : PANTS_M));
    // 宙に吊られている時は、力の抜けた足先が下を向く（ドット絵の dangle）。
    if (g.dangle) m.box(part, foot[0] - 1, foot[1] - 0.8, foot[2] - 1.6, foot[0] + 1, foot[1] + 1.0, foot[2] + 0.2, BOOTS);
    else m.box(part, foot[0] - 1, foot[1] - 0.9, foot[2] - 1, foot[0] + 1, foot[1] + 1.9, foot[2] + 0.2, BOOTS);
  }

  if (torsoOf(ctx)) {
    // 務めの装い（長衣・スカートのない女の上着など）は resgear.ts で作る。
  } else if (fem) {
    // スカート：腰からすねの半ば（ドット絵と同じく脚の 6 割）まで。裾へ広がり、縦の襞は暗い。裾の一回りも暗い。
    // 歩く時は、前へ出た脚に押されて裾が前後へ伸びる（脚が布を突き抜けないように）。
    const hem = hip - 6.2;
    const legY = ([a, k, f]: [V3, V3, V3], z: number): number => {
      const [p, q] = z >= k[2] ? [a, k] : [k, f];
      const t = Math.max(0, Math.min(1, (p[2] - z) / (p[2] - q[2] || 1)));
      return p[1] + (q[1] - p[1]) * t;
    };
    const ly = legs.map((L) => legY(L, hem + 0.6));
    const reachF = Math.max(...ly) + 1.3, reachB = -Math.min(...ly) + 1.3;
    const apBot = hip - 2.6; // 前掛けは腰から下へ短く（ドット絵：腰の 2 段下まで）
    m.fill(Part.Body, [-6, -6, hem - 0.5], [6, 6, belt + 0.6], (x, y, z) => {
      if (z > belt + 0.4 || z < hem) return 0;
      const t = Math.min(1, (belt - z) / (belt - hem)); // 0 腰 … 1 裾
      const hw = (2.75 + t * 1.85) * F.wide, base = (1.9 + t * 1.35) * F.deep, k = t * t;
      const hd = y >= 0 ? Math.max(base, base + (reachF - base) * k) : Math.max(base, base + (reachB - base) * k);
      const apron = apr && z >= apBot && y > 0 && Math.abs(x) <= (2.15 + t * 0.6) * F.wide;
      const e = (x / hw) ** 2 + (y / (hd + (apron ? 0.6 : 0))) ** 2;
      if (e > 1) return 0;
      if (apron && (x / hw) ** 2 + (y / hd) ** 2 > 0.8) return z < apBot + 0.6 ? APRON_D : APRON;
      if (z < hem + 0.7) return CLOTH_D;
      const th = Math.atan2(y / hd, x / hw);
      const fold = (((th / (2 * Math.PI)) * 9) % 1 + 1) % 1;
      if (t > 0.2 && fold < 0.24 * Math.min(1, (t - 0.2) * 3)) return CLOTH_D;
      return CLOTH;
    });
    // 胴着：肩から腰へ細く絞る（女の体は肩も腰も男より細い）。薬師は胸当ての前掛けを重ねる。
    m.fill(Part.Body, ...B([-5, -4, belt - 1], [5, 5, sho + 1.5]), (x, y, z) => {
      const [lx, ly2, lz] = Ti(x, y, z);
      if (lz > sho + 0.6 || lz < belt - 0.4) return 0;
      let hw: number, hd: number;
      if (lz > sho - 1.2) { hw = 3.25 - (lz - (sho - 1.2)) * 0.85; hd = 1.6; }
      else { const t = Math.max(0, (lz - belt) / (sho - 1.2 - belt)); hw = 2.45 + t * 0.7; hd = 1.45 + t * 0.25; }
      hw *= F.wide; hd *= F.deep;
      const bib = apr && Math.abs(lx) <= 2.0 * F.wide && lz <= sho - 1.3;
      if (Math.abs(lx) > hw || ly2 < -hd || ly2 > hd + (bib ? 0.6 : 0)) return 0;
      // 丸い襟ぐり：首の前を少し開ける（閉じると、頭の下のくぼみが暗い影になり、髭のように見える）。
      if (ly2 > 0.2 && lz > sho - 0.5 - Math.max(0, 0.6 - Math.abs(lx) * 0.5) && Math.abs(lx) < 1.5) return 0;
      if (bib && ly2 > hd - 0.4) return lz > sho - 1.7 ? APRON_D : APRON;
      return SH; // ふだんは服の色（鎧を着た主人公は鎧の色）
    });
  } else if (kid) {
    // 子どもの上着：細い胴（ドット絵の胴幅 4 ピクセル）で、くびれも裾の広がりもない。帯のすぐ下で終わり、裾の縁は暗い。
    // 腹は少し丸く前へ（子どもの体つき）。首の前は丸く開け、首の付け根の肌を見せる（あごの下が髭のような影にならないように）。
    m.fill(Part.Body, ...B([-4, -4, hip - 2], [4, 4, sho + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (lz > sho + 0.5 || lz < hip - 0.9) return 0;
      let hw: number, hd: number;
      if (lz > sho - 1.0) { hw = 2.25 - (lz - (sho - 1.0)) * 0.75; hd = 1.4; } // 肩は丸い
      else { const t = Math.max(0, Math.min(1, (lz - hip) / (sho - 1.0 - hip))); hw = 2.15 + t * 0.1; hd = 1.55 - t * 0.15; }
      if ((lx / hw) ** 4 + (ly / (ly > 0 ? hd : 1.4)) ** 4 > 1) return 0; // 角の丸い四角
      if (ly > 0.2 && lz > sho - 0.45 - Math.max(0, 0.5 - Math.abs(lx) * 0.45) && Math.abs(lx) < 1.3) return 0;
      if (lz < hip - 0.35) return CLOTH_D; // 裾の縁
      return CLOTH;
    });
  } else {
    // 上着：肩から腰まで。帯の下は短い裾が少し広がり、縁は暗い。
    m.fill(Part.Body, ...B([-5, -4, hip - 4], [5, 5, sho + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (lz > sho + 0.6 || lz < hip - 3) return 0;
      let hw: number, hd = 1.6;
      if (lz < belt) { const t = (belt - lz) / 3; hw = 3.2 + t * 0.7; hd = 1.8 + t * 0.5; }
      else if (lz > sho - 1.2) hw = 3.6 - (lz - (sho - 1.2)) * 0.8; // 肩は丸い
      else hw = 3.1 + (lz - belt) * 0.07;
      hw *= F.wide; hd *= F.deep;
      if (Math.abs(lx) > hw || Math.abs(ly) > hd) return 0;
      if (lz < hip - 2.2) return hsh(lx, 0, 0, 9) < 0.3 ? 0 : SH_D; // 裾の縁（少し不揃い）
      if (Math.abs(lx) < 0.5 && ly > 1 && lz > belt + 3) return SH_D; // 胸の合わせ目
      return SH;
    });
  }
  if (beltOf(ctx)) {
    // 務めの帯は resgear.ts で作る。
  } else if (herb) {
    // 縄の帯：前掛けの上から腰に巻き、前で結んで端を垂らす。
    m.fill(Part.Body, ...B([-5, -5, belt - 1], [5, 5, belt + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt - 0.15) > 0.5) return 0;
      return (lx / (3.0 * F.wide)) ** 2 + (ly / ((ly > 0 ? 2.8 : 2.05) * F.deep)) ** 2 <= 1 ? ROPE : 0;
    });
    const knot = Tb([-0.7, 2.7, belt + 0.1]);
    m.ell(Part.Body, knot, 0.65, 0.6, 0.6, ROPE);
    m.cap(Part.Body, knot, Tb([-1.0, 2.95, belt - 1.4]), 0.45, ROPE);
    // 前掛けの紐：首に掛ける紐と、背中で交差して腰で結ぶ紐（結び目と垂れ）。
    for (const sd of [-1, 1]) {
      m.cap(Part.Body, Tb([sd * 1.7, 2.0, sho - 1.4]), Tb([sd * 1.0, -0.4, sho + 0.9]), 0.45, APRON_D);
      m.cap(Part.Body, Tb([sd * 2.5, -1.55, sho - 0.7]), Tb([-sd * 1.6, -1.5, belt + 0.7]), 0.45, APRON_D);
    }
    const tie = Tb([0, -2.0, belt + 0.2]);
    m.ell(Part.Body, tie, 0.75, 0.55, 0.55, APRON_D);
    m.cap(Part.Body, tie, Tb([-0.5, -2.3, belt - 1.9]), 0.45, APRON_D);
    m.cap(Part.Body, tie, Tb([0.6, -2.2, belt - 1.6]), 0.45, APRON_D);
    // 右腰に吊った薬草の束：縄で縛った茎と、垂れた葉（若い葉は明るい）。脇の少し後ろ（鎌と重ならないように）。
    const hb: V3 = [-3.15 * F.wide, -0.5, belt - 0.2];
    m.ell(Part.ItemL, hb, 0.6, 0.6, 0.55, ROPE);
    m.fill(Part.ItemL, [hb[0] - 1.4, hb[1] - 1.4, hb[2] - 4], [hb[0] + 1.4, hb[1] + 1.4, hb[2]], (x, y, z) => {
      const dz = hb[2] - z; // 0..3.6
      if (dz < 0.4 || dz > 3.6) return 0;
      const rad = 0.55 + Math.min(dz, 2.4) * 0.28 - Math.max(0, dz - 2.8) * 0.5;
      if (Math.hypot(x - hb[0], y - hb[1]) > rad) return 0;
      if (dz > 2.6 && hsh(x, y, z, 3) < 0.35) return 0; // 葉先は不揃い
      return hsh(x, y, z, 5) < 0.35 ? HERB_L : HERB;
    });
  } else if (kid) {
    // 細い革の帯と留め金（ドット絵：帯の真ん中の一つ左に明るい金具）。
    m.fill(Part.Body, ...B([-4, -4, belt - 1], [4, 4, belt + 1]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt) > 0.45) return 0;
      return (lx / 2.55) ** 2 + (ly / (ly > 0 ? 1.85 : 1.6)) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(T([-0.6, 1.8, belt]), T2n([0, 1, 0], g.lean), BUCKLE);
  } else {
    // 革の帯と留め金。
    m.fill(Part.Body, ...B([-5, -4, belt - 1], [5, 5, belt + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt - 0.4) > 0.5) return 0;
      return (lx / (3.45 * F.wide)) ** 2 + (ly / (1.95 * F.deep)) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(Tb([-1.5, 2, belt + 0.4]), T2n([0, 1, 0], g.lean), BUCKLE);
  }

  // 腕：袖は上着の色、手は肌。肘は外へ少し張る。女の肩は細い。
  // 子どもの腕は細く短い（ドット絵：腕 5・太さ 1）。太さは 2 ボクセルを保つ。
  const shx = (kid ? 2.55 : fem ? 3.5 : 3.9) * F.wide;
  const shz = sho - (kid ? 0.6 : 0.8);
  const shR = T([-shx, 0, shz]), shL = T([shx, 0, shz]);
  const SL = armMat(ctx);
  const arm = (part: Part, sh: V3, hand: V3, side: number) => {
    if (kid) {
      const elbow = add(lerp3(sh, hand, 0.5), [side * 0.3, -0.45, 0]);
      m.cap(part, sh, elbow, 0.85, SL);
      m.cap(part, elbow, hand, 0.8, (_x, _y, _z, t) => (t > 0.75 ? SKIN : SL));
      m.ell(part, hand, 0.85, 0.85, 0.85, SKIN);
      return;
    }
    const elbow = (side < 0 ? g.elbowR : g.elbowL) ?? add(lerp3(sh, hand, 0.5), [side * 0.5, -0.6, 0]);
    // 細い腕も太さ 2 ボクセル（半径 0.85）を割らない（回すと点線になる）。
    const ra = Math.max(0.85, F.arm), rf = Math.max(0.85, 0.9 * F.arm), rh = Math.max(0.9, 0.95 * Math.sqrt(F.arm));
    m.cap(part, sh, elbow, ra, SL);
    m.cap(part, elbow, hand, rf, (_x, _y, _z, t) => (t > 0.78 ? SKIN : SL));
    m.ell(part, hand, rh, rh, rh, SKIN);
  };
  arm(Part.ArmR, shR, g.handR, -1);
  arm(Part.ArmL, shL, g.handL, 1);
  // 手当てを受けた人は、左の二の腕に白い包帯を巻く（§40）。
  if (l.bandage) {
    const elbow = kid ? add(lerp3(shL, g.handL, 0.5), [0.3, -0.45, 0]) : g.elbowL ?? add(lerp3(shL, g.handL, 0.5), [0.5, -0.6, 0]);
    m.cap(Part.ArmL, lerp3(shL, elbow, 0.3), lerp3(shL, elbow, 0.65), kid ? 0.95 : 1.15, BANDAGE);
  }

  if (kid) {
    if (fem) girlHead(ctx); else boyHead(m, g, T, sho);
    // 子どもの主人公も、右手の物と左手の丸盾か松明を持つ（前は頭を作ったところで返し、素手のままだった）。
    if (g.hero) gearOf(ctx);
    return m;
  }

  // 首・頭。
  const neck = T([0, fem ? 0.3 : 0.1, sho + (fem ? -0.2 : 0.4)]);
  const stoop = g.stoop ?? 0;
  const hc = add(T([0, 0.3 + stoop, sho + 3.2 - stoop * 0.35]), [g.headDx ?? 0, 0, -g.bob]);
  ctx.hc = hc;
  m.cap(Part.Head, neck, add(neck, [0, 0, 1.2]), 0.85, SKIN);
  // 襟ぐりからのぞく首の付け根（胴着の内側の暗い穴を見せない）。
  if (fem) m.ell(Part.Head, T([0, 0.75, sho - 0.2]), 1.35, 1.0, 0.8, SKIN);
  // 目は描かない（この大きさでは目の 1 ピクセルがかえって顔を硬くする。顔は肌の色と帽子・頭巾の影で見せる）。
  if (herb) {
    // 髪はまとめ髪。頭の後ろの髷は三角巾に包まれ、三角巾の下の縁からは、こめかみと襟足の髪がのぞく。
    m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => {
      const dy = y - hc[1], dz = z - hc[2];
      if ((dy < -0.7 || (Math.abs(x - hc[0]) > 1.9 && dy < -0.3)) && dz > -1.6) return HAIR;
      return SKIN;
    });
    // 三角巾：頭の上から後ろを包む（前は額の上まで、後ろは襟足の上まで）。額の縁は暗い一段。
    // 後ろには髷のふくらみがあり、その下から三角の端が背へ垂れる。結び目の端が首の後ろへ少し跳ねる。
    const bun: V3 = [hc[0], hc[1] - 2.3, hc[2] + 0.2];
    const edge = (dy: number) => 0.45 + 0.14 * dy; // 前は額の上、後ろは頭の半ば（その下に髪がのぞく）
    m.ell(Part.Head, bun, 1.2, 1.1, 1.1, HAIR);
    m.fill(Part.Head, [hc[0] - 4, hc[1] - 5, hc[2] - 4], [hc[0] + 4, hc[1] + 4, hc[2] + 4], (x, y, z) => {
      const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
      const inHead = (dx / 2.95) ** 2 + (dy / 2.95) ** 2 + (dz / 3.1) ** 2 <= 1;
      const inBun = Math.hypot(x - bun[0], y - bun[1], z - bun[2]) <= 1.6;
      if ((inHead || inBun) && dz > edge(dy)) return dy > 0.4 && dz < edge(dy) + 0.6 ? SCARF_D : SCARF;
      // 背へ垂れる三角：先が下。少し後ろへ反らす。
      const top = 0.15, tip = -1.25;
      if (dz <= top && dz >= tip) {
        const w = (dz - tip) * 1.25, yc = -3.0 - (top - dz) * 0.45;
        if (Math.abs(dx) <= w && Math.abs(dy - yc) <= 0.62) return Math.abs(dx) > w - 0.55 ? SCARF_D : SCARF;
      }
      return 0;
    });
  } else if (!farmer) {
    headOf(ctx);
  } else {
    // 髪は後ろと横（帽子の下からのぞく）。
    m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => {
      const back = y < hc[1] - 0.7, side = Math.abs(x - hc[0]) > 1.9 && y < hc[1] + 0.6;
      if ((back || side) && z > hc[2] - 1.4) return HAIR;
      if (z > hc[2] + 0.5 && y > hc[1] - 0.2) return SKIN_SH; // つばの影
      return SKIN;
    });
  }

  if (herb || farmer) greyHead(ctx); // 三角巾・麦わら帽子の下の白髪（帽子のない頭と頭巾は headOf の中で）
  if (l.risen) risenFace(ctx);
  if (herb) {
    // 背の籠：肩の上から背の半ばまで。平たい楕円の筒で、口は少し広い。編み目は斜めの暗い筋、口の縁と底は暗い。
    // 口からは摘んだ薬草がのぞく。籠の負い紐は肩に掛かり、正面から肩の上に見える。
    if (!g.noBasket) {
      // 籠の大きさは体つきで変えず、背の面に沿うよう前後だけを動かす。
      const bt = sho + 0.8, bb = sho - 4.9, bc: V3 = [0, -3.25 + backShift(F), 0];
      m.fill(Part.Extra, ...B([-4, -6, bb - 0.5], [4, 0, bt + 3]), (x, y, z) => {
        const [lx, ly, lz] = Ti(x, y, z);
        if (lz > bt || lz < bb) return 0;
        const tz = (lz - bb) / (bt - bb);
        const rx = 2.45 + tz * 0.35, ry = 1.45 + tz * 0.2;
        const q = (lx / rx) ** 2 + ((ly - bc[1]) / ry) ** 2;
        if (q > 1) return 0;
        if (lz > bt - 0.8) return q < 0.45 ? (hsh(lx, ly, 0, 8) < 0.25 ? HERB_L : HERB) : STRAW_D; // 口の縁と、中の薬草
        if (lz < bb + 0.7) return STRAW_D;
        const u = Math.atan2(ly - bc[1], lx) * 2.2; // 周りの長さに近い
        return (((u + lz) % 2.4) + 2.4) % 2.4 < 0.75 ? STRAW_D : STRAW;
      });
      // 口からのぞく薬草の茎と葉。三角巾と色が続かないよう、真ん中を避けて左右と奥に、暗い緑を多く。
      for (const [dx, dy, h, c] of [[-1.5, -3.0, 1.6, HERB], [1.4, -3.2, 1.9, HERB], [-0.3, -4.0, 1.4, HERB_L], [0.7, -3.9, 1.0, HERB]] as [number, number, number, number][]) {
        const a = T([dx, dy + backShift(F), bt - 0.5]), b2 = T([dx * 1.3, dy - 0.4 + backShift(F), bt + h]);
        m.cap(Part.Extra, a, b2, 0.5, c);
        m.ell(Part.Extra, b2, 0.7, 0.7, 0.55, c);
      }
      // 負い紐：籠の口から肩を越え、脇の前へ。
      for (const sd of [-1, 1]) {
        const p0 = T([sd * 1.6, -2.0 + backShift(F), bt - 0.4]), p1 = Tb([sd * 2.3, 0.1, sho + 0.75]), p2 = Tb([sd * 2.7, 1.6, sho - 2.6]);
        m.cap(Part.Extra, p0, p1, 0.45, STRAW_D);
        m.cap(Part.Extra, p1, p2, 0.45, STRAW_D);
      }
    }
    if (g.hero) gearOf(ctx); // 主人公：左手の丸盾か松明（右手は務めの道具のまま、ほかの武器ならそれ）
    if (g.bare || (g.hero && g.weapon && g.weapon !== 'tool')) return m;
    if (l.hold) { holdGear(ctx); return m; }
    // 鎌：短い柄と、大きな三日月の刃。刃は柄の先から前へ伸び、内へ曲がる。内側の研いだ縁は明るい。
    const td = norm(g.tool), hd = g.handR;
    m.cap(Part.ItemR, add(hd, scale(td, -0.9)), add(hd, scale(td, 2.4)), 0.6, WOOD, true);
    // 刃の面は、できるだけ寝かせる（面の向きを上へ）。見下ろしの角度では、寝た三日月はどの向きからも C の形に見える。
    // 立てた面は、多くの向きから刃の厚みの一本の線か塊にしか見えない。刃先は内（前・体の中ほど）へ曲げる。
    // 下げて持つ時（柄がほぼ真下）は寝かせられないので、面を前と外の間へ向ける。
    let bd: V3;
    if (Math.abs(td[2]) < 0.85) {
      const n = norm(sub([0, 0, 1], scale(td, td[2])));
      bd = norm(cross(n, td));
      if (dot(bd, [0.6, 1, -0.3]) < 0) bd = scale(bd, -1);
    } else {
      const pref: V3 = [-0.75, 1, -0.6];
      bd = norm(sub(pref, scale(td, dot(pref, td))));
    }
    const ac = norm(cross(td, bd));
    const C = add(hd, add(scale(td, 4.3), scale(bd, 2.45)));
    m.fill(Part.ItemR, add(C, [-4, -4, -4]), add(C, [4, 4, 4]), (x, y, z) => {
      const d: V3 = [x - C[0], y - C[1], z - C[2]];
      if (Math.abs(dot(d, ac)) > 0.62) return 0;
      const u = dot(d, td), w = dot(d, bd);
      const ang = Math.atan2(w, u) * (180 / Math.PI);
      if (ang < -126 || ang > 75) return 0;
      const tip = Math.max(0, (ang - 15) / 60);
      const ro = 3.15 - tip * 0.85, ri = 1.95 + tip * 0.55, rho = Math.hypot(u, w);
      if (rho > ro || rho < ri) return 0;
      return rho < ri + 0.35 ? STEEL : IRON;
    }); // 細い物の拾い方（thin）にしない：三日月の内の穴まで埋まってしまう
    return m;
  }

  if (!farmer) { gearOf(ctx); return m; }

  // 麦わら帽子：低い山と、広くて縁の少し垂れるつば。編み目は明るさの斑。山の付け根は暗い。
  // 見下ろしの角度だと、水平なつばは顔を隠してしまう（ドット絵はほぼ真横から描くので、つばは一本の線）。
  // そこで帽子を少し後ろへ傾け（つばの前を上げ）、顔がつばの下からのぞくようにする。
  const hb = hc[2] + 1.7, tilt = 0.32;
  m.fill(Part.Head, [hc[0] - 6, hc[1] - 6, hb - 2], [hc[0] + 6, hc[1] + 6, hb + 4], (x, y, z) => {
    const dy = y - hc[1], rr = Math.hypot(x - hc[0], dy);
    const zz = z - dy * tilt; // 傾けた帽子の中の高さ
    const droop = Math.max(0, rr - 2.6) * 0.36;
    // つば：縁の一回りは暗く（形が読めるように）、編み目は明るさの斑。
    if (rr <= 4.2 && zz >= hb - droop - 0.62 && zz <= hb - droop + 0.62) return rr > 3.5 ? STRAW_D : hsh(x, y, 0, 4) < 0.25 ? STRAW_D : STRAW;
    // 山：高めで頂は丸い。付け根に暗い帯。
    const top = hb + 3 - Math.max(0, rr - 1.2) * 0.9;
    if (rr <= 2.1 && zz > hb && zz <= top) return zz < hb + 0.9 ? STRAW_D : hsh(x, y, z, 6) < 0.15 ? STRAW_D : STRAW;
    return 0;
  });

  if (g.hero) gearOf(ctx);
  if (g.bare || (g.hero && g.weapon && g.weapon !== 'tool')) return m;
  if (l.hold) { holdGear(ctx); return m; }
  // 鍬（農夫の務めの道具）。
  hoeTool(m, g.handR, g.tool, RES_TOOL);
  return m;
}

/**
 * 子どもの頭：首はなく、肩に乗る（ドット絵：頭の下の段が肩の段に重なる）。大きさは大人とほぼ同じ（背丈の約 3 分の 1）。
 * 短い髪：頭の上と後ろ、耳の上の横を覆い、前は額に前髪が下りる（ドット絵の正面は上の 2 段が髪）。
 * 帽子がないので、髪は頭より一回り外へ盛って形を作る（地肌と同じ大きさだと、見下ろしで頭が肌の玉に見える）。毛先は少し不揃い。
 * 目は描かない。小さな鼻のふくらみだけ（横から見た向きが分かるように。ドット絵の横顔も鼻の 1 ピクセルが出る）。
 */
function boyHead(m: Model, g: Rig, T: (p: V3) => V3, sho: number): void {
  const neck = T([0, 0.25, sho - 0.4]);
  m.cap(Part.Head, neck, add(neck, [0, 0, 1.1]), 0.8, SKIN);
  m.ell(Part.Head, T([0, 0.65, sho - 0.15]), 1.1, 0.85, 0.65, SKIN); // 襟ぐりからのぞく首の付け根
  const hc = add(T([0, 0.3, sho + 2.05]), [0, 0, -g.bob]);
  // 髪の区分け：dy は前（+）・後ろ（-）、dz は上（+）。前の生え際は額の上、横は耳の上、後ろは襟足まで。
  const hairAt = (x: number, y: number, z: number): boolean => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    const ragged = hsh(x, y, z, 11) < 0.3 ? 0.3 : 0;
    if (dz > 0.5 + ragged + Math.max(0, dy) * 0.28) return true; // 上と前髪（見下ろしでは頭の上が広く見えるので、前の生え際は高め）
    if (dy < -0.55 && dz > -1.5 + ragged) return true; // 後ろ
    if (Math.abs(dx) > 1.6 && dy < 0.6 && dz > -0.3 + ragged) return true; // 耳の上の横
    return false;
  };
  m.ell(Part.Head, add(hc, [0, -0.15, 0.12]), 2.55, 2.6, 2.62, (x, y, z) => (hairAt(x, y, z) && y - hc[1] < 1.3 ? HAIR : 0));
  m.ell(Part.Head, hc, 2.32, 2.32, 2.45, (x, y, z) => (hairAt(x, y, z) ? HAIR : SKIN));
  m.ell(Part.Head, T([0, 0.3 + 2.25, sho + 1.75 - g.bob]), 0.5, 0.5, 0.55, SKIN); // 鼻
}

/** x 軸まわりに、中心 c で角度 a だけ前へ倒す。 */
function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function T2n(n: V3, a: number): V3 { return rot(n, [0, 0, 0], a); }
/** 箱 lo..hi を z 軸まわりに 0 から a まで（ひねりは高さで変わる）回した時に、どの角度でも収まる箱。 */
function twistBox(lo: V3, hi: V3, a: number): [V3, V3] {
  let x0 = lo[0], y0 = lo[1], x1 = hi[0], y1 = hi[1];
  for (let k = 1; k <= 8; k++) {
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) {
      const [rx, ry] = yaw([x, y, 0], (a * k) / 8);
      x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, ry); y1 = Math.max(y1, ry);
    }
  }
  return [[x0 - 0.2, y0 - 0.2, lo[2]], [x1 + 0.2, y1 + 0.2, hi[2]]]; // 刻みの間でふくらむ分
}
/** z 軸（体の真ん中を通る縦の軸）まわりに角度 a だけ回す（胴のひねり）。 */
export function yaw(p: V3, a: number): V3 {
  if (!a) return p;
  const co = Math.cos(a), si = Math.sin(a);
  return [p[0] * co - p[1] * si, p[0] * si + p[1] * co, p[2]];
}
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
