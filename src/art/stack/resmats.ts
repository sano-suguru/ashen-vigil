// 住民の色（素材）と見た目の選び方。色は 前のドット絵と同じ（SKINS・HAIRS・CLOTHS・PANTS・務めごとの色）。
// 素材の番号は、体の組み立て（resident.ts）と務めの持ち物（resgear.ts）で共に使う。
import { ramp, mix, type Mat } from './kit';

export const SKINS = [0xd6b090, 0xbf8f6e, 0x98694b, 0x7a5540];
export const HAIRS = [0x3a2c24, 0x4a3524, 0x6c4a2c, 0x92744a, 0x7a3a24, 0x5c5249];
export const CLOTHS = [0x55443a, 0x3e4653, 0x474f36, 0x6a5838, 0x57322c, 0x6c6658];
export const PANTS = [0x3a3029, 0x302e2c, 0x3a352b, 0x2c3038];
const GREY_HAIR = 0xb9b4aa;
/** 老いが来た人の、一夜で白くなった髪。 */
const WHITE_HAIR = 0xd8d4cc;
/** 主人公の鎧の色（ドット絵の MAIL・PLATE）。 */
const MAIL_C = 0x5d636d, PLATE_C = 0x8b9098;

export type Job = 'farmer' | 'gatherer' | 'hunter' | 'carpenter' | 'blacksmith' | 'priest' | 'watchman' | 'gravekeeper' | 'herbalist' | 'peddler' | 'bellringer' | 'exorcist' | 'knight' | 'none';
export interface Look {
  sex: 'm' | 'f'; age: 'adult' | 'child' | 'elder'; job: Job; hair: number; skin: number; cloth: number;
  /** 老いが来て髪が白い（§33 の 18）。姿と務めの装いはそのまま、髪の色だけが変わる。 */
  grey?: boolean;
  /** 聖都の役目の装い（§56）。 */
  garb?: import('../kinds').HolyGarb;
  sick?: boolean; risen?: boolean; zombie?: boolean; hanged?: boolean;
  /** 屍者の変わり種（設計書 §19。ドット絵の VARIANT_G）：溺れ屍・灰被り・凍え屍・枝絡み。 */
  variant?: 'drowned' | 'ashen' | 'frost' | 'thorn';
  /** 鍛冶場で打った鎧（主人公）：1 は鎖帷子、2 は板金。服の上に見え、前掛けと長衣は外す（ドット絵の heroSprite と同じ）。 */
  armor?: number;
  /**
   * 務めの道具の代わりに手にする物（どの務めでも）：木を切る斧・石を割るつるはし・建てる槌、
   * 見張り台・石壁の上の弓と、矢が尽きた時に落とす石（設計書 §36）。
   */
  hold?: Hold;
  /** 槍を突く高さ（§38）：-1 は低い敵へ斜め下、1 は宙の敵へ斜め上。決めなければ胸の高さで水平に。 */
  aim?: -1 | 1;
  /** 深手（体力 4 割未満）：前かがみで、片手で脇腹を押さえる（§40）。 */
  hurt?: boolean;
  /** 手当てを受けた：左の二の腕に包帯（§40）。 */
  bandage?: boolean;
}
/** tend は手当て：両手を相手へかざす（§40）。 */
export type Hold = 'axe' | 'pick' | 'hammer' | 'bow' | 'stone' | 'tend' | 'knife' | 'pluck' | 'pray' | 'reap' | 'hoe' | 'smith' | 'butcher' | 'rope';

// 素材の番号（0 は空き）。
export const SKIN = 1, SKIN_SH = 2, HAIR = 3, CLOTH = 4, CLOTH_D = 5, PANTS_M = 6, BOOTS = 7, BELT = 8, STRAW = 9, STRAW_D = 10, WOOD = 11, IRON = 12, BUCKLE = 14;
export const APRON = 15, APRON_D = 16, SCARF = 17, SCARF_D = 18, ROPE = 19, HERB = 20, HERB_L = 21, STEEL = 22;
// 務めの装い（採集人から先）。上着の色を務めの色に替える時は SHIRT・SHIRT_D を使う（CLOTH はいつも服の色）。
export const SHIRT = 23, SHIRT_D = 24, ROPE_D = 25, HAIR_D = 26, IRON_D = 27, LEATHER = 28, LEATHER_D = 29, LINEN = 30, LINEN_D = 31;
export const HOOD = 32, HOOD_D = 33, GOLD = 34, BRONZE = 35, HOT = 36, EMBER = 37, SMOKE = 38, STRING = 39, CAPE = 40, CAPE_D = 41;
export const ROBE = 42, ROBE_D = 43, SHAWL = 44, SHAWL_D = 45, FEATHER = 46, STICK_W = 47, SICK_SPOT = 48, ZEYE = 49, BLOOD = 50, SOCKET = 51;
// 屍者の変わり種の仕上げ：凍え屍の霜・灰被りの灰・溺れ屍の濡れた光・枝絡みの小枝と葉。
export const FROST = 52, ASH = 53, WET = 54, TWIG = 55, TWIG_G = 56;
/** 手当ての包帯（§40）。 */
export const BANDAGE = 57;
/** 聖騎士団の陣羽織の赤い十字（§56）。 */
export const MARK = 58;

/** 務めの装い。前のドット絵の lookGarb と同じ選び方。 */
export interface Garb3 {
  /** 上着の色（ふだんは服の色。見張りの綿入れ・祓い手の黒い上着など）。 */
  shirt?: number;
  /** 袖：服の色・肌（むき出しの腕）・別の色。 */
  sleeve: 'cloth' | 'skin' | 'shirt' | 'hood';
  skirt: boolean;
  hair: 'short' | 'long' | 'bun' | 'bald';
  beard: boolean;
  belt: 'leather' | 'rope' | 'none';
  hat: 'straw' | 'scarf' | 'hood' | 'cowl' | 'cap' | 'kettle' | 'brim' | 'mitre' | 'none';
  /** 頭巾・帽子の色。 */
  hatCol?: number;
  coil?: boolean;
  /** 前掛け：短い（胸から腰の下まで）・長い（膝まで。鍛冶屋）。色は apronCol。 */
  apron?: 'short' | 'long';
  apronCol?: number;
  /** 足元までの長衣（司祭・墓守）。色は shirt。 */
  robe?: boolean;
  /** 胸の金の聖印（司祭）。 */
  symbol?: boolean;
  /** 綿入れの刺し子（見張り）。 */
  quilt?: boolean;
  /** 腰の道具袋（大工）。 */
  pouch?: boolean;
  /** 肩を覆う短いケープ（鐘つきの紫・老いた女の肩掛け）。色の組の番号（CAPE か SHAWL）。 */
  capelet?: number;
  /** 膝までの外套（祓い手の灰の外套。前は開く）。色は頭巾と同じ HOOD。 */
  mantle?: boolean;
  /** 背負子（行商人）。 */
  pack?: boolean;
  /** 背の矢筒（狩人）。 */
  quiver?: boolean;
  /** 胸の赤い十字（聖騎士団の白い陣羽織。§56）。 */
  cross?: boolean;
}

export function garbOf(l: Look): Garb3 {
  const fem = l.sex === 'f', elder = l.age === 'elder', child = l.age === 'child';
  const job: Job = child ? 'none' : l.job;
  const g: Garb3 = {
    sleeve: 'cloth', skirt: fem, belt: 'leather', hat: 'none', beard: elder && !fem,
    hair: fem ? (l.hair % 2 === 0 ? 'long' : 'bun') : elder && l.hair % 2 === 0 ? 'bald' : 'short',
  };
  if (elder && fem) g.capelet = SHAWL; // 老いた女は肩掛け
  if (l.zombie) { g.sleeve = 'skin'; g.belt = 'none'; g.skirt = false; return g; } // 屍者（前のドット絵の ZOMBIE_G）：むき出しの腕・帯なし
  switch (job) {
    case 'farmer': g.hat = 'straw'; break;
    case 'gatherer': g.sleeve = 'skin'; g.belt = 'rope'; g.coil = true; break; // むき出しの腕・肩に担ぐ斧・腰の縄
    case 'herbalist': g.belt = 'rope'; g.hat = 'scarf'; break;
    case 'carpenter': g.hat = 'cap'; g.hatCol = 0x867e69; g.apron = 'short'; g.apronCol = 0x867e69; g.pouch = true; break; // 布の頭巾・亜麻の前掛け・腰の道具袋
    case 'blacksmith': g.sleeve = 'skin'; g.apron = 'long'; g.apronCol = 0x6a4a2f; break; // 膝までの革の前掛け・むき出しの腕
    case 'priest': g.robe = true; g.shirt = 0x57544f; g.sleeve = 'shirt'; g.skirt = false; g.hat = 'cowl'; g.hatCol = 0x57544f; g.symbol = true; g.belt = 'rope'; break;
    case 'watchman': g.shirt = 0x6e6349; g.sleeve = 'shirt'; g.quilt = true; g.hat = 'kettle'; g.skirt = false; break; // 綿入れ・鍋兜・槍
    case 'gravekeeper': g.robe = true; g.shirt = 0x2e2b30; g.sleeve = 'shirt'; g.skirt = false; g.hat = 'hood'; g.hatCol = 0x2e2b30; g.belt = 'rope'; break; // 黒い長衣と頭巾・鋤
    case 'peddler': g.pack = true; g.hat = 'brim'; g.hatCol = 0x3b3a37; break; // 平たいつばの旅の帽子・背負子・杖
    case 'bellringer': g.capelet = CAPE; g.belt = 'rope'; g.coil = true; break; // 肩のケープ・手鐘・腰の縄
    // 祓い手：暗い上着とズボンに、膝までの灰の外套と頭巾、鎖の香炉（司祭の長衣・聖印とは別の形）。
    case 'exorcist': g.mantle = true; g.hat = 'hood'; g.hatCol = 0x8a8478; g.shirt = 0x2e2b30; g.sleeve = 'hood'; g.skirt = false; break;
    case 'hunter': g.hat = 'hood'; g.hatCol = 0x4d5338; g.quiver = true; break; // 緑の頭巾・背の矢筒・左手の弓
    case 'knight': g.shirt = 0x6e6349; g.sleeve = 'shirt'; g.quilt = true; g.hat = 'kettle'; g.skirt = false; break; // 騎士の務めの住民を住民の体で描く時（騎士の体と屍騎士の姿で描かない所）：綿入れ・鍋兜
    default: break;
  }
  if (!child && l.garb) holyGarb(g, l.garb);
  if (l.armor) { g.shirt = l.armor >= 2 ? PLATE_C : MAIL_C; g.sleeve = 'shirt'; g.apron = undefined; g.robe = false; }
  return g;
}

/**
 * 聖都の役目の装い（§56）。務めの装いの上に重ねる。
 * 大司教は白い長衣に冠と緋の肩掛け、修道士は茶の長衣と頭巾、聖騎士団は白い陣羽織に赤い十字と兜、
 * 衛兵は都の青い綿入れ、商人は背負子を下ろして赤いつばの帽子と前掛け、パン焼きは白い頭巾と前掛け、織り手は青い前掛けと三角巾。
 */
function holyGarb(g: Garb3, k: import('../kinds').HolyGarb): void {
  switch (k) {
    case 'archbishop': g.robe = true; g.shirt = 0xd6cfbc; g.sleeve = 'shirt'; g.skirt = false; g.hat = 'mitre'; g.symbol = true; g.capelet = CAPE; g.belt = 'none'; break;
    case 'monk': g.robe = true; g.shirt = 0x5a4632; g.sleeve = 'shirt'; g.skirt = false; g.hat = 'hood'; g.hatCol = 0x5a4632; g.symbol = false; g.belt = 'rope'; break;
    case 'templar': g.shirt = 0xd2cbb7; g.sleeve = 'shirt'; g.quilt = false; g.hat = 'kettle'; g.skirt = false; g.cross = true; break;
    case 'guard': g.shirt = 0x3e4a5c; g.sleeve = 'shirt'; g.quilt = true; g.hat = 'kettle'; g.skirt = false; break;
    case 'merchant': g.pack = false; g.hat = 'brim'; g.hatCol = 0x6b2f2a; g.apron = 'short'; g.apronCol = 0x7a6a4a; break;
    case 'baker': g.hat = 'cap'; g.hatCol = 0xd6cfbd; g.apron = 'short'; g.apronCol = 0xd6cfbd; break;
    case 'weaver': g.hat = 'scarf'; g.apron = 'short'; g.apronCol = 0x4a5a7a; break;
  }
}

/**
 * 体つき（設計書 §54）：職業ごとの背丈・肩幅・胴の厚み・腕と脚の太さ。身なりと合わせて、遠目の形で職業が分かるようにする。
 * 性別と年齢の体つきの上に重ね、同じ職業なら誰でも同じ（人ごとの差は付けない）。子どもは務めがないので、どれも重ねない。
 */
export interface Frame {
  /** 脚を伸ばす長さ（腰が上がる）。 */
  leg: number;
  /** 胴を伸ばす長さ（肩が上がる）。 */
  torso: number;
  /** 肩と胴の幅の倍。 */
  wide: number;
  /** 胴の厚みの倍。 */
  deep: number;
  /** 腕の太さの倍。 */
  arm: number;
  /** 脚の太さの倍。 */
  thigh: number;
}
const PLAIN: Frame = { leg: 0, torso: 0, wide: 1, deep: 1, arm: 1, thigh: 1 };
// 表にない職業を作れないよう、すべての職業に答える。騎士（騎士の体で描く）と務めのない人は既定の体。
// 前かがみ・腰を落とすなどの姿勢の癖は、ここに入れると横たわる姿にもかかるので、立つ・歩く姿だけに付ける resgear.ts の posture に置く。
const FRAMES: Record<Job, Frame> = {
  knight: PLAIN, none: PLAIN,
  blacksmith: { leg: -0.3, torso: 0, wide: 1.25, deep: 1.2, arm: 1.3, thigh: 1 }, // 炉の前の厚い胸と太い腕
  priest: { leg: 1.2, torso: 0.9, wide: 0.82, deep: 0.88, arm: 0.88, thigh: 1 }, // 細く背が高く、背筋が伸びる
  watchman: { leg: 0.5, torso: 0.5, wide: 1.15, deep: 1.12, arm: 1.15, thigh: 1 }, // 大柄でがっしり（§26 F：見張りの体は大きい）
  gravekeeper: { leg: 0, torso: -0.3, wide: 0.8, deep: 0.85, arm: 0.85, thigh: 1 }, // 痩せて、立つ・歩く時は背を丸める（resgear の posture）
  farmer: { leg: -0.5, torso: -0.2, wide: 1.12, deep: 1.12, arm: 1.1, thigh: 1.22 }, // 畑で踏ん張る、ずんぐりした体と太い脚
  gatherer: { leg: 0, torso: 0, wide: 1.06, deep: 1.04, arm: 1.28, thigh: 1 }, // 斧を振る太い腕。立つ・歩く時は少し前かがみ（resgear の posture）
  hunter: { leg: 0.7, torso: 0.2, wide: 0.9, deep: 0.88, arm: 0.95, thigh: 0.92 }, // 細身でやや背が高い。立つ・歩く時は腰を少し落とす（resgear の posture）
  carpenter: { leg: 0, torso: 0.1, wide: 1.06, deep: 1.22, arm: 1.12, thigh: 1.05 }, // 中背で、木を担ぐ厚い胴
  herbalist: { leg: -0.6, torso: -0.3, wide: 0.86, deep: 0.86, arm: 0.86, thigh: 0.9 }, // 小柄で細い
  peddler: { leg: 0, torso: 0, wide: 1.02, deep: 1, arm: 1, thigh: 1.06 }, // 中背。背負子の重みで、立つ・歩く時は前かがみ（resgear の posture）
  bellringer: { leg: 0, torso: 0, wide: 1.04, deep: 1.06, arm: 1.15, thigh: 1 }, // 綱を引く腕。立つ・歩く時は肩が丸い（resgear の posture）
  exorcist: { leg: 0.8, torso: 0.6, wide: 0.86, deep: 0.86, arm: 0.88, thigh: 0.95 }, // 細く背が高く、背筋が伸びる（司祭より少し低く、外套で輪郭が違う）
};
/** 背に負う物（籠・背負子・矢筒）を、胴の厚みで背の面が前後した分だけ動かす量（既定の体の背の面は 1.8 ほど後ろ）。物の大きさは変えない。 */
export const backShift = (F: Frame): number => -1.8 * (F.deep - 1);
export function frameOf(l: Look): Frame {
  return l.age === 'child' ? PLAIN : FRAMES[l.job];
}

const VARIANTS: Record<NonNullable<Look['variant']>, { skin: number; hi: number; lo: number; shirt: number; pants: number; hair: number }> = {
  drowned: { skin: 0x5f7c76, hi: 0.2, lo: 0.32, shirt: 0x34463f, pants: 0x2f3a36, hair: 0x3c5236 },
  ashen: { skin: 0x8b8882, hi: 0.18, lo: 0.3, shirt: 0x4a4744, pants: 0x3c3a38, hair: 0x6a6662 },
  frost: { skin: 0xa6b6c2, hi: 0.22, lo: 0.3, shirt: 0x5c6c7a, pants: 0x48525e, hair: 0xdce6ec },
  thorn: { skin: 0x5d4b37, hi: 0.2, lo: 0.32, shirt: 0x3c4a2c, pants: 0x33301f, hair: 0x4b5a2e },
};

export function matsOf(l: Look): Mat[] {
  const M: Mat[] = [];
  const skin = SKINS[l.skin % 4];
  const hairC = l.grey ? mix(HAIRS[l.hair % 6], WHITE_HAIR, 0.82) : l.age === 'elder' ? mix(HAIRS[l.hair % 6], GREY_HAIR, 0.7) : HAIRS[l.hair % 6];
  M[SKIN] = { r: ramp(skin, 0.2, 0.3) };
  M[SKIN_SH] = { r: ramp(mix(skin, 0x1a120e, 0.3), 0.15, 0.3) }; // つばの影に入った顔
  if (l.sick) {
    // 病（感染）：顔が青白くなり、灰緑の斑が出る（前のドット絵の sickRecolor と同じ式）。斑は resident.ts で散らす。
    const zs = ramp(0x7b8868, 0.2, 0.32), pale = (c: number, i: number) => mix(mix(c, 0xd0d4c8, 0.3), zs[i], 0.55);
    const sk = ramp(skin, 0.2, 0.3), sh = ramp(mix(skin, 0x1a120e, 0.3), 0.15, 0.3);
    M[SKIN] = { r: [pale(sk[0], 0), pale(sk[1], 1), pale(sk[2], 2), pale(sk[3], 3)] };
    M[SKIN_SH] = { r: [pale(sh[0], 0), pale(sh[1], 1), pale(sh[2], 2), pale(sh[3], 3)] };
  }
  M[SICK_SPOT] = { r: ramp(0x5d6a4c, 0.15, 0.3) };
  M[ZEYE] = { r: ramp(0xcdc68e), flat: 0xcdc68e, glow: true }; // 屍者の淡く光る目
  M[SOCKET] = { r: ramp(0x2a1a14), flat: 0x2a1a14 }; // 暗い眼窩・口
  M[BLOOD] = { r: ramp(0x4a2620, 0.15, 0.3) }; // 古い血の染み
  M[HAIR] = { r: ramp(hairC, 0.2, 0.32) };
  M[HAIR_D] = { r: ramp(mix(hairC, 0x1a120e, 0.25), 0.18, 0.3) }; // 髪の束の間・毛先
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
  M[IRON_D] = { r: ramp(0x4a4b51, 0.22, 0.3) };
  M[APRON] = { r: ramp(0x5b6e40, 0.22, 0.32) }; // HERB_G
  M[APRON_D] = { r: ramp(mix(0x5b6e40, 0x1a120e, 0.25), 0.2, 0.3) }; // 前掛けの裾・紐
  M[SCARF] = { r: ramp(0x8a9466, 0.2, 0.3) };
  M[SCARF_D] = { r: ramp(mix(0x8a9466, 0x1a120e, 0.3), 0.2, 0.3) }; // 三角巾の額の縁
  M[ROPE] = { r: ramp(0x8c8064) };
  M[ROPE_D] = { r: ramp(mix(0x8c8064, 0x1a120e, 0.3)) }; // 縄の巻きの間
  M[HERB] = { r: ramp(0x5b6e40, 0.22, 0.32) };
  M[HERB_L] = { r: ramp(mix(0x5b6e40, 0xc8d890, 0.25), 0.2, 0.3) }; // 若い葉
  M[STEEL] = { r: [0xe4e0d4, 0xb2aea4, 0x807c74, 0x58544e] }; // 研いだ刃（前のドット絵の STEEL）
  M[LEATHER] = { r: ramp(0x6a4a2f) };
  M[LEATHER_D] = { r: ramp(mix(0x6a4a2f, 0x1a120e, 0.3)) };
  M[LINEN] = { r: ramp(0x867e69) };
  M[LINEN_D] = { r: ramp(mix(0x867e69, 0x1a120e, 0.25)) };
  M[GOLD] = { r: ramp(0xa48848, 0.25, 0.32) };
  M[BRONZE] = { r: ramp(0x9c7a3c, 0.3, 0.32) };
  M[HOT] = { r: ramp(0xd8662c), flat: 0xd8662c, glow: true }; // 焼けた鉄
  M[EMBER] = { r: ramp(0xf08a40), flat: 0xf08a40, glow: true }; // 香炉の火
  M[SMOKE] = { r: ramp(0xc8c4b8), dither: true };
  M[STRING] = { r: ramp(0xd8d0b8, 0.2, 0.25) }; // 弓の弦
  M[STICK_W] = { r: ramp(mix(0x7a5a37, 0xefe6d0, 0.18)) }; // 杖：服に埋もれないよう明るい木
  M[FEATHER] = { r: ramp(0xb8b0a0, 0.2, 0.3) }; // 矢羽
  // 上着の色：務めの色があればそれ、なければ服の色。
  M[SHIRT] = M[CLOTH]; M[SHIRT_D] = M[CLOTH_D];
  M[HOOD] = M[CLOTH]; M[HOOD_D] = M[CLOTH_D];
  M[CAPE] = M[CLOTH]; M[CAPE_D] = M[CLOTH_D];
  M[ROBE] = M[CLOTH]; M[ROBE_D] = M[CLOTH_D];
  const G = garbOf(l);
  if (G.hatCol != null) setPair(M, HOOD, G.hatCol, 0.22, 0.34);
  if (G.capelet === CAPE) setPair(M, CAPE, l.garb === 'archbishop' ? 0x7a2a26 : 0x4d3b52, 0.22, 0.3); // 鐘つきのくすんだ紫（大司教は緋）
  M[MARK] = { r: ramp(0x8e2a24, 0.22, 0.3) };
  if (G.apronCol != null) setPair(M, APRON, G.apronCol, 0.22, 0.34);
  if (G.shirt != null) setPair(M, SHIRT, G.shirt, 0.22, 0.34);
  if (l.armor) setPair(M, SHIRT, G.shirt!, l.armor >= 2 ? 0.38 : 0.3, l.armor >= 2 ? 0.4 : 0.36); // 鎧は明るい段が強い（磨いた鉄）
  M[SHAWL] = { r: ramp(0x37333a, 0.2, 0.3) };
  M[SHAWL_D] = { r: ramp(mix(0x37333a, 0x1a120e, 0.3), 0.2, 0.3) };
  if (l.zombie) {
    // 屍者（前のドット絵の ZOMBIE_G）：灰緑の肌・暗い髪・ぼろの上着・暗いズボンと長靴。
    M[SKIN] = { r: ramp(0x7b8868, 0.2, 0.32) }; M[SKIN_SH] = { r: ramp(mix(0x7b8868, 0x1a120e, 0.3), 0.15, 0.3) };
    M[HAIR] = { r: ramp(0x3a3129) }; M[HAIR_D] = { r: ramp(mix(0x3a3129, 0x1a120e, 0.25)) };
    M[CLOTH] = { r: ramp(0x57503f) }; M[CLOTH_D] = { r: ramp(mix(0x57503f, 0x1a120e, 0.18)) };
    M[PANTS_M] = { r: ramp(0x433f39) }; M[BOOTS] = { r: ramp(0x352c26) };
    M[SHIRT] = M[CLOTH]; M[SHIRT_D] = M[CLOTH_D];
    if (l.hanged) { // 吊られ屍（hangG）：青みのある灰の肌、暗い髪
      M[SKIN] = { r: ramp(0x666772, 0.22, 0.34) }; M[SKIN_SH] = { r: ramp(mix(0x666772, 0x1a120e, 0.3), 0.15, 0.3) };
      M[HAIR] = { r: ramp(0x2a2626) }; M[HAIR_D] = { r: ramp(mix(0x2a2626, 0x1a120e, 0.25)) };
    }
  }
  if (l.risen) {
    // 起き上がった住民（前のドット絵の risenSprite）：肌は屍者の肌へ 7 割、服は屍者のぼろの色へ 3 割 5 分寄せる。
    const zs = ramp(0x7b8868, 0.2, 0.32), zr = ramp(0x57503f);
    const to = (r: [number, number, number, number], z: number[], t: number) => r.map((c, i) => mix(c, z[i], t)) as [number, number, number, number];
    if (!l.zombie) { M[SKIN] = { r: to(M[SKIN].r, zs, 0.7) }; M[SKIN_SH] = { r: to(M[SKIN_SH].r, zs, 0.7) }; } // 屍者は自分の肌の色のまま
    for (const k of [CLOTH, CLOTH_D, SHIRT, SHIRT_D, APRON, APRON_D, HOOD, HOOD_D]) M[k] = { r: to(M[k].r, zr, 0.35) };
  }
  if (l.zombie && l.variant) {
    // 変わり種の色（ドット絵の VARIANT_G：肌・上着・ズボン・髪）。
    const V = VARIANTS[l.variant];
    M[SKIN] = { r: ramp(V.skin, V.hi, V.lo) }; M[SKIN_SH] = { r: ramp(mix(V.skin, 0x1a120e, 0.3), 0.15, 0.3) };
    M[CLOTH] = M[SHIRT] = { r: ramp(V.shirt) }; M[CLOTH_D] = M[SHIRT_D] = { r: ramp(mix(V.shirt, 0x1a120e, 0.18)) };
    M[PANTS_M] = { r: ramp(V.pants) };
    M[HAIR] = { r: ramp(V.hair) }; M[HAIR_D] = { r: ramp(mix(V.hair, 0x1a120e, 0.25)) };
    if (l.variant === 'frost') M[ZEYE] = { r: ramp(0xbfe6ff), flat: 0xbfe6ff, glow: true }; // 凍え屍の青白い目
  }
  M[FROST] = { r: ramp(0xeef6fa, 0.1, 0.2) };
  M[ASH] = { r: ramp(0xb4afa6, 0.15, 0.25) };
  M[WET] = { r: ramp(0x7ea2a0, 0.2, 0.3) };
  M[TWIG] = { r: ramp(0x4a3a28) };
  M[TWIG_G] = { r: ramp(0x5a6a34) };
  M[BANDAGE] = { r: ramp(0xdcd4c0, 0.2, 0.28) }; // 包帯：服に埋もれない白い布
  return M;
}
/** 色の組（中の色と、縁・襞の暗い色）を素材の番号へ入れる。 */
export function setPair(M: Mat[], at: number, c: number, hi = 0.22, lo = 0.34): void {
  M[at] = { r: ramp(c, hi, lo) };
  M[at + 1] = { r: ramp(mix(c, 0x1a120e, 0.22), Math.max(0.15, hi - 0.04), lo) };
}
