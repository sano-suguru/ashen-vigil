// 住民を積み重ねで作り込む。見本は今のドット絵（pixels.ts の lookGarb・residentPose・drawHuman）。
// 体（脚・上着・帯・腕・首・頭・髪・顔）は皆で同じ作りにし、務めごとの帽子・道具・前掛けなどを足していく。
// 姿：立つ 2（息で頭がわずかに沈む）・歩き 4・働く 2（振り上げる・打ち下ろす）・攻撃 3（振り上げる・突く・振り抜く）・倒れ 1（仰向け）。
//
// 一体目：大人の男の農夫（髪 1・肌 1・服 0）。麦わら帽子（広いつば・顔につばの影）・茶の上着・革の帯・暗いズボン・長靴。
//   鍬はふだん右手で杖のように立てて持ち（刃は頭の上）、働く時は振り上げて地面へ打ち下ろす。
// 二体目：大人の女の薬師（髪 1＝まとめ髪・肌 1・服 0）。女の体つき（胴が一段短く、肩と腰が細い）に、すねまでのスカート。
//   三角巾（後ろへ三角に垂れる）・緑の前掛け（胸当てと腰から下の前）・縄の帯・右腰の薬草の束・背の籠・右手の鎌。
import { Model, Part, laid, hsh, add, lerp3, ramp, mix, type Mat, type V3 } from './kit';

// 色は pixels.ts と同じ。
const SKINS = [0xd6b090, 0xbf8f6e, 0x98694b, 0x7a5540];
const HAIRS = [0x3a2c24, 0x4a3524, 0x6c4a2c, 0x92744a, 0x7a3a24, 0x5c5249];
const CLOTHS = [0x55443a, 0x3e4653, 0x474f36, 0x6a5838, 0x57322c, 0x6c6658];
const PANTS = [0x3a3029, 0x302e2c, 0x3a352b, 0x2c3038];

export interface Look { sex: 'm' | 'f'; age: 'adult'; job: 'farmer' | 'herbalist'; hair: number; skin: number; cloth: number }
export const FARMER: Look = { sex: 'm', age: 'adult', job: 'farmer', hair: 1, skin: 1, cloth: 0 };
export const HERBALIST: Look = { sex: 'f', age: 'adult', job: 'herbalist', hair: 1, skin: 1, cloth: 0 };

const SKIN = 1, SKIN_SH = 2, HAIR = 3, CLOTH = 4, CLOTH_D = 5, PANTS_M = 6, BOOTS = 7, BELT = 8, STRAW = 9, STRAW_D = 10, WOOD = 11, IRON = 12, BUCKLE = 14;
const APRON = 15, APRON_D = 16, SCARF = 17, SCARF_D = 18, ROPE = 19, HERB = 20, HERB_L = 21, STEEL = 22;

function matsOf(l: Look): Mat[] {
  const M: Mat[] = [];
  const skin = SKINS[l.skin % 4];
  M[SKIN] = { r: ramp(skin, 0.2, 0.3) };
  M[SKIN_SH] = { r: ramp(mix(skin, 0x1a120e, 0.3), 0.15, 0.3) }; // つばの影に入った顔
  M[HAIR] = { r: ramp(HAIRS[l.hair % 6], 0.2, 0.32) };
  M[CLOTH] = { r: ramp(CLOTHS[l.cloth % 6]) };
  M[CLOTH_D] = { r: ramp(mix(CLOTHS[l.cloth % 6], 0x1a120e, 0.18)) }; // 裾の縁・縫い目
  M[PANTS_M] = { r: ramp(PANTS[l.cloth % 4], 0.18, 0.3) };
  M[BOOTS] = { r: ramp(0x4a3727, 0.2, 0.3) };
  M[BELT] = { r: ramp(0x6a4a2f) };
  M[BUCKLE] = { r: ramp(0x8d8a80, 0.3, 0.3) };
  M[STRAW] = { r: ramp(0xae955c, 0.25, 0.3) };
  M[STRAW_D] = { r: ramp(0x8c7646, 0.2, 0.3) };
  M[WOOD] = { r: ramp(0x7a5a37) };
  M[IRON] = { r: ramp(0x686a70, 0.3, 0.36) };
  M[APRON] = { r: ramp(0x5b6e40, 0.22, 0.32) }; // HERB_G
  M[APRON_D] = { r: ramp(mix(0x5b6e40, 0x1a120e, 0.25), 0.2, 0.3) }; // 前掛けの裾・紐
  M[SCARF] = { r: ramp(0x8a9466, 0.2, 0.3) };
  M[SCARF_D] = { r: ramp(mix(0x8a9466, 0x1a120e, 0.3), 0.2, 0.3) }; // 三角巾の額の縁
  M[ROPE] = { r: ramp(0x8c8064) };
  M[HERB] = { r: ramp(0x5b6e40, 0.22, 0.32) };
  M[HERB_L] = { r: ramp(mix(0x5b6e40, 0xc8d890, 0.25), 0.2, 0.3) }; // 若い葉
  M[STEEL] = { r: [0xe4e0d4, 0xb2aea4, 0x807c74, 0x58544e] }; // 鎌の研いだ内刃（pixels.ts の STEEL）
  return M;
}

export type ResPose = 'idle' | 'walk' | 'work' | 'attack' | 'down';
export const RES_POSES: [ResPose, number][] = [['idle', 2], ['walk', 4], ['work', 2], ['attack', 3], ['down', 1]];

interface Rig {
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
}

function rigOf(l: Look, pose: ResPose, f: number): Rig {
  return l.job === 'herbalist' ? rigHerb(pose, f) : rigFarmer(pose, f);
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

const cache = new Map<string, Model>();
export function resident(l: Look, pose: ResPose, f: number, r = 1): Model {
  const key = `${l.sex}${l.job}${l.hair}${l.skin}${l.cloth}:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：道具を体に沿わせた立ち姿を、仰向けに寝かせる（薬師の籠は下ろす）。
    const down: Rig = l.job === 'herbalist'
      ? { ...rigOf(l, 'idle', 0), handR: [-3.9, 0.4, 12], tool: [0, 0.06, -1], noBasket: true }
      : { ...rigOf(l, 'idle', 0), handR: [-4.4, 0.6, 12], tool: [0, 0.06, -1] };
    m = pose === 'down' ? laid(build(l, down, r), 12) : build(l, rigOf(l, pose, f), r);
    cache.set(key, m);
  }
  return m;
}

function build(l: Look, g: Rig, r: number): Model {
  const m = new Model(r, matsOf(l), 15, 32);
  const fem = l.sex === 'f', herb = l.job === 'herbalist';
  // 女の体は胴が一段短い（ドット絵の RIG_ADULT_F：胴 8・腕 7。脚と頭は男と同じ）。
  const hip = 11 - g.crouch, belt = hip + 1, sho = hip + (fem ? 7.3 : 8.2);
  const pivot: V3 = [0, 0, hip];
  // 胴の傾き（前へ倒す）。胴の中の点を世界へ・世界の点を胴の中へ。
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);

  // 脚：ズボンと長靴。膝は前へ曲がる。
  const legs: [V3, V3, V3][] = [];
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const top: V3 = [side * 1.0, 0, hip];
    const foot: V3 = [side * 1.2, g.stride[i], 1 + g.lift[i]];
    const knee = add(lerp3(top, foot, 0.5), [0, 0.6 + g.crouch * 1.2 + g.lift[i] * 1.2, 0]);
    legs.push([top, knee, foot]);
    m.cap(part, top, knee, 1.0, PANTS_M);
    m.cap(part, knee, foot, 0.95, (_x, _y, z) => (z < foot[2] + 2.2 ? BOOTS : PANTS_M));
    m.box(part, foot[0] - 1, foot[1] - 0.9, foot[2] - 1, foot[0] + 1, foot[1] + 1.9, foot[2] + 0.2, BOOTS);
  }

  if (fem) {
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
      const hw = 2.75 + t * 1.85, base = 1.9 + t * 1.35, k = t * t;
      const hd = y >= 0 ? Math.max(base, base + (reachF - base) * k) : Math.max(base, base + (reachB - base) * k);
      const apron = herb && z >= apBot && y > 0 && Math.abs(x) <= 2.15 + t * 0.6;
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
    m.fill(Part.Body, [-5, -4, belt - 1], [5, 5, sho + 1.5], (x, y, z) => {
      const [lx, ly2, lz] = Ti(x, y, z);
      if (lz > sho + 0.6 || lz < belt - 0.4) return 0;
      let hw: number, hd: number;
      if (lz > sho - 1.2) { hw = 3.25 - (lz - (sho - 1.2)) * 0.85; hd = 1.6; }
      else { const t = Math.max(0, (lz - belt) / (sho - 1.2 - belt)); hw = 2.45 + t * 0.7; hd = 1.45 + t * 0.25; }
      const bib = herb && Math.abs(lx) <= 2.0 && lz <= sho - 1.3;
      if (Math.abs(lx) > hw || ly2 < -hd || ly2 > hd + (bib ? 0.6 : 0)) return 0;
      // 丸い襟ぐり：首の前を少し開ける（閉じると、頭の下のくぼみが暗い影になり、髭のように見える）。
      if (ly2 > 0.2 && lz > sho - 0.5 - Math.max(0, 0.6 - Math.abs(lx) * 0.5) && Math.abs(lx) < 1.5) return 0;
      if (bib && ly2 > hd - 0.4) return lz > sho - 1.7 ? APRON_D : APRON;
      return CLOTH;
    });
  } else {
    // 上着：肩から腰まで。帯の下は短い裾が少し広がり、縁は暗い。
    m.fill(Part.Body, [-5, -4, hip - 4], [5, 5, sho + 1.5], (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (lz > sho + 0.6 || lz < hip - 3) return 0;
      let hw: number, hd = 1.6;
      if (lz < belt) { const t = (belt - lz) / 3; hw = 3.2 + t * 0.7; hd = 1.8 + t * 0.5; }
      else if (lz > sho - 1.2) hw = 3.6 - (lz - (sho - 1.2)) * 0.8; // 肩は丸い
      else hw = 3.1 + (lz - belt) * 0.07;
      if (Math.abs(lx) > hw || Math.abs(ly) > hd) return 0;
      if (lz < hip - 2.2) return hsh(lx, 0, 0, 9) < 0.3 ? 0 : CLOTH_D; // 裾の縁（少し不揃い）
      if (Math.abs(lx) < 0.5 && ly > 1 && lz > belt + 3) return CLOTH_D; // 胸の合わせ目
      return CLOTH;
    });
  }
  if (herb) {
    // 縄の帯：前掛けの上から腰に巻き、前で結んで端を垂らす。
    m.fill(Part.Body, [-5, -5, belt - 1], [5, 5, belt + 1.5], (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt - 0.15) > 0.5) return 0;
      return (lx / 3.0) ** 2 + (ly / (ly > 0 ? 2.8 : 2.05)) ** 2 <= 1 ? ROPE : 0;
    });
    const knot = T([-0.7, 2.7, belt + 0.1]);
    m.ell(Part.Body, knot, 0.65, 0.6, 0.6, ROPE);
    m.cap(Part.Body, knot, T([-1.0, 2.95, belt - 1.4]), 0.45, ROPE);
    // 前掛けの紐：首に掛ける紐と、背中で交差して腰で結ぶ紐（結び目と垂れ）。
    for (const sd of [-1, 1]) {
      m.cap(Part.Body, T([sd * 1.7, 2.0, sho - 1.4]), T([sd * 1.0, -0.4, sho + 0.9]), 0.45, APRON_D);
      m.cap(Part.Body, T([sd * 2.5, -1.55, sho - 0.7]), T([-sd * 1.6, -1.5, belt + 0.7]), 0.45, APRON_D);
    }
    const tie = T([0, -2.0, belt + 0.2]);
    m.ell(Part.Body, tie, 0.75, 0.55, 0.55, APRON_D);
    m.cap(Part.Body, tie, T([-0.5, -2.3, belt - 1.9]), 0.45, APRON_D);
    m.cap(Part.Body, tie, T([0.6, -2.2, belt - 1.6]), 0.45, APRON_D);
    // 右腰に吊った薬草の束：縄で縛った茎と、垂れた葉（若い葉は明るい）。脇の少し後ろ（鎌と重ならないように）。
    const hb: V3 = [-3.15, -0.5, belt - 0.2];
    m.ell(Part.ItemL, hb, 0.6, 0.6, 0.55, ROPE);
    m.fill(Part.ItemL, [hb[0] - 1.4, hb[1] - 1.4, hb[2] - 4], [hb[0] + 1.4, hb[1] + 1.4, hb[2]], (x, y, z) => {
      const dz = hb[2] - z; // 0..3.6
      if (dz < 0.4 || dz > 3.6) return 0;
      const rad = 0.55 + Math.min(dz, 2.4) * 0.28 - Math.max(0, dz - 2.8) * 0.5;
      if (Math.hypot(x - hb[0], y - hb[1]) > rad) return 0;
      if (dz > 2.6 && hsh(x, y, z, 3) < 0.35) return 0; // 葉先は不揃い
      return hsh(x, y, z, 5) < 0.35 ? HERB_L : HERB;
    });
  } else {
    // 革の帯と留め金。
    m.fill(Part.Body, [-5, -4, belt - 1], [5, 5, belt + 1.5], (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt - 0.4) > 0.5) return 0;
      return (lx / 3.45) ** 2 + (ly / 1.95) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(T([-1.5, 2, belt + 0.4]), T2n([0, 1, 0], g.lean), BUCKLE);
  }

  // 腕：袖は上着の色、手は肌。肘は外へ少し張る。女の肩は細い。
  const shx = fem ? 3.5 : 3.9;
  const shR = T([-shx, 0, sho - 0.8]), shL = T([shx, 0, sho - 0.8]);
  const arm = (part: Part, sh: V3, hand: V3, side: number) => {
    const elbow = add(lerp3(sh, hand, 0.5), [side * 0.5, -0.6, 0]);
    m.cap(part, sh, elbow, 1.0, CLOTH);
    m.cap(part, elbow, hand, 0.9, (_x, _y, _z, t) => (t > 0.78 ? SKIN : CLOTH));
    m.ell(part, hand, 0.95, 0.95, 0.95, SKIN);
  };
  arm(Part.ArmR, shR, g.handR, -1);
  arm(Part.ArmL, shL, g.handL, 1);

  // 首・頭。
  const neck = T([0, fem ? 0.3 : 0.1, sho + (fem ? -0.2 : 0.4)]);
  const hc = add(T([0, 0.3, sho + 3.2]), [0, 0, -g.bob]);
  m.cap(Part.Head, neck, add(neck, [0, 0, 1.2]), 0.85, SKIN);
  // 襟ぐりからのぞく首の付け根（胴着の内側の暗い穴を見せない）。
  if (fem) m.ell(Part.Head, T([0, 0.75, sho - 0.2]), 1.35, 1.0, 0.8, SKIN);
  // 目は描かない（この大きさでは目の 1 画素がかえって顔を硬くする。顔は肌の色と帽子・頭巾の影で見せる）。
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
  } else {
    // 髪は後ろと横（帽子の下からのぞく）。
    m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => {
      const back = y < hc[1] - 0.7, side = Math.abs(x - hc[0]) > 1.9 && y < hc[1] + 0.6;
      if ((back || side) && z > hc[2] - 1.4) return HAIR;
      if (z > hc[2] + 0.5 && y > hc[1] - 0.2) return SKIN_SH; // つばの影
      return SKIN;
    });
  }

  if (herb) {
    // 背の籠：肩の上から背の半ばまで。平たい楕円の筒で、口は少し広い。編み目は斜めの暗い筋、口の縁と底は暗い。
    // 口からは摘んだ薬草がのぞく。籠の負い紐は肩に掛かり、正面から肩の上に見える。
    if (!g.noBasket) {
      const bt = sho + 0.8, bb = sho - 4.9, bc: V3 = [0, -3.25, 0];
      m.fill(Part.Extra, [-4, -6, bb - 0.5], [4, 0, bt + 3], (x, y, z) => {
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
        const a = T([dx, dy, bt - 0.5]), b2 = T([dx * 1.3, dy - 0.4, bt + h]);
        m.cap(Part.Extra, a, b2, 0.5, c);
        m.ell(Part.Extra, b2, 0.7, 0.7, 0.55, c);
      }
      // 負い紐：籠の口から肩を越え、脇の前へ。
      for (const sd of [-1, 1]) {
        const p0 = T([sd * 1.6, -2.0, bt - 0.4]), p1 = T([sd * 2.3, 0.1, sho + 0.75]), p2 = T([sd * 2.7, 1.6, sho - 2.6]);
        m.cap(Part.Extra, p0, p1, 0.45, STRAW_D);
        m.cap(Part.Extra, p1, p2, 0.45, STRAW_D);
      }
    }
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

  // 鍬：長い木の柄。先の鉄の刃は柄と直角に、刃先を前（使う人の側）へ向ける。
  const td = norm(g.tool);
  const a = add(g.handR, scale(td, -5)), b = add(g.handR, scale(td, 8.2));
  m.cap(Part.ItemR, a, b, 0.6, WOOD, true);
  const bladeDir = norm(sub(rotTo(td), scale(td, dot(rotTo(td), td))));
  const across = norm(cross(td, bladeDir));
  m.fill(Part.ItemR, add(b, [-5, -5, -5]), add(b, [5, 5, 5]), (x, y, z) => {
    const d: V3 = [x - b[0], y - b[1], z - b[2]];
    const s1 = dot(d, bladeDir), s2 = dot(d, across), s3 = dot(d, td);
    return s1 > -0.3 && s1 < 3.2 && Math.abs(s2) <= 1.1 && Math.abs(s3) <= 0.55 ? IRON : 0;
  });
  return m;
}

/** 刃の向きの元：柄に対して「前（+y）寄り、少し下」。柄がほぼ前を向く時は下。 */
function rotTo(td: V3): V3 {
  return Math.abs(td[1]) > 0.8 ? [0, 0, -1] : [0, 1, -0.3];
}
/** x 軸まわりに、中心 c で角度 a だけ前へ倒す。 */
function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function T2n(n: V3, a: number): V3 { return rot(n, [0, 0, 0], a); }
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
