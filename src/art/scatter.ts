// 地面に散らす小物のボクセルモデル：草むら・石・骨（飾り）と、調べられる壺・木箱。
// どれも 1 ボクセル＝ワールドの 1 単位で描く小さな物（騎士の背丈 30 に対して、壺と木箱は膝ほど）。
import { VoxelModel, shade, pick } from '../render/voxel';
import { C, hh, jit, mix } from './models';

// 草は地面より少し暗い葉に、先だけ明るい色（闇の中で草むらの形が浮く程度に）。
const GRASS = [0x3a4a2a, 0x43532e, 0x334227, 0x4a5a32];
const GRASS_TIP = [0x62723e, 0x5a6a3a, 0x6c7a42];
const DRY = [0x4e4632, 0x463f2e, 0x564c36, 0x3e382a];
const DRY_TIP = [0x6a5e44, 0x625840, 0x72664a];
const CLAY = [0x7a4c34, 0x6e442f, 0x84553a, 0x683f2c];

/** 草むら。v 0〜3 は青い草、4・5 は枯れた草（穢れた地面の上）。 */
export function tuft(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 8);
  const dry = v >= 4;
  const s = 300 + v;
  const n = 14 + (v % 3) * 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hh(i, 0, 0, s) * 1.2;
    const lean = 0.8 + hh(i, 1, 0, s) * 2.4;
    const h = 3 + Math.floor(hh(i, 2, 0, s) * (v % 2 ? 5 : 4));
    const bx = 4 + Math.cos(a) * hh(i, 3, 0, s) * 2.4, by = 4 + Math.sin(a) * hh(i, 3, 0, s) * 2.4;
    for (let z = 0; z <= h; z++) {
      const t = z / h;
      const x = bx + Math.cos(a) * lean * t * t, y = by + Math.sin(a) * lean * t * t;
      const tip = z >= h - 1;
      const c = dry ? (tip ? pick(DRY_TIP, i, z, s) : pick(DRY, i, z, s)) : tip ? pick(GRASS_TIP, i, z, s) : pick(GRASS, i, z, s);
      m.put(x, y, z, shade(c, z === 0 ? 0.7 : 1));
    }
  }
  return m;
}

/** 小石の寄り集まり（2〜4 個）。上に苔が乗ることもある。 */
export function stones(v: number): VoxelModel {
  const m = new VoxelModel(10, 10, 4);
  const s = 400 + v;
  const n = 2 + (v % 3);
  for (let i = 0; i < n; i++) {
    const cx = 2.5 + hh(i, 0, 0, s) * 5, cy = 2.5 + hh(i, 1, 0, s) * 5;
    const r = 1.5 + hh(i, 2, 0, s) * (i === 0 ? 1.6 : 1);
    m.ell(cx, cy, 0, r * 1.2, r, r * 0.9, (x, y, z) => {
      let c = jit(pick(C.stone, i, 0, s), x, y, z, 0.06);
      if (z >= r * 0.6 && hh(x, y, z, s) < 0.35) c = mix(c, pick(C.moss, x, y, z), 0.6);
      return c;
    });
  }
  return m;
}

/** 骨のかけら：頭の骨と長い骨、またはあばら。 */
export function bonebits(v: number): VoxelModel {
  const m = new VoxelModel(12, 10, 4);
  const s = 500 + v;
  const bone = (x: number, y: number, z: number): number => jit(C.bone, x, y, z, 0.08, s);
  if (v % 3 !== 2) {
    // 頭の骨（目の穴は暗く）
    m.ell(4, 4, 1, 1.8, 2.1, 1.6, bone);
    m.put(3, 6, 1, 0x2a2622);
    m.put(5, 6, 1, 0x2a2622);
    m.put(4, 6, 0, shade(C.bone, 0.7));
  }
  // 長い骨（両端が太い）
  const a = hh(1, 0, 0, s) * Math.PI;
  const lx = 7 + Math.cos(a) * 3.5, ly = 5 + Math.sin(a) * 3.5, rx = 7 - Math.cos(a) * 3.5, ry = 5 - Math.sin(a) * 3.5;
  m.beam([lx, ly, 0], [rx, ry, 0], 0.4, bone);
  m.put(lx, ly, 1, bone(lx, ly, 1));
  m.put(rx, ry, 1, bone(rx, ry, 1));
  if (v % 3 === 2) {
    // あばら（弧が並ぶ）
    for (let i = 0; i < 4; i++) for (let k = -2; k <= 2; k++) m.put(2 + i * 2, 4 + k, Math.abs(k) < 2 ? 1 : 0, bone(2 + i * 2, 4 + k, 0));
  }
  return m;
}

/** 壺。v 0 は無傷、1 は調べた後の割れた姿（下半分と、散らばったかけら）。 */
export function pot(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 9);
  const s = 600;
  const prof = [2.2, 3.0, 3.4, 3.5, 3.3, 2.8, 2.2, 2.0, 2.5];
  const broken = v === 1;
  for (let z = 0; z < prof.length; z++) {
    m.cyl(4, 4, z, z, prof[z], (x, y, zz) => {
      if (broken && zz > 2 + Math.floor(hh(x, y, 0, s) * 3)) return 0;
      let c = pick(CLAY, x + y, zz, s);
      if (zz === 4) c = shade(c, 0.78); // 胴の帯
      if (zz >= 7) c = shade(c, 1.1);
      return jit(c, x, y, zz, 0.05);
    });
  }
  // 口の中は暗く
  m.cyl(4, 4, broken ? 1 : 7, 8, broken ? 2.2 : 1.4, (_x, _y, z) => (broken && z > 2 ? 0 : 0x1e1814));
  if (broken) {
    for (let i = 0; i < 6; i++) {
      const a = hh(i, 0, 0, s) * Math.PI * 2, d = 3.6 + hh(i, 1, 0, s) * 1.2;
      m.put(4 + Math.cos(a) * d, 4 + Math.sin(a) * d, 0, pick(CLAY, i, 0, s));
    }
  }
  return m;
}

/** 木箱。v 0 は無傷、1 は調べた後の蓋が外れ板の抜けた姿。 */
export function crate(v: number): VoxelModel {
  const m = new VoxelModel(11, 10, 8);
  const s = 700;
  const broken = v === 1;
  const x0 = 2, y0 = 2, x1 = 8, y1 = 7, z1 = 6;
  m.box(x0, y0, 0, x1, y1, z1, (x, y, z) => {
    const ex = x === x0 || x === x1, ey = y === y0 || y === y1, ez = z === 0 || z === z1;
    const edge = (ex ? 1 : 0) + (ey ? 1 : 0) + (ez ? 1 : 0);
    const shell = edge >= 1;
    if (!shell) return broken ? 0 : 0x241c16;
    if (broken && ez && z === z1) return 0; // 蓋なし
    if (broken && ey && y === y1 && !ex && z > 1 && z < 5 && x > 3) return 0; // 抜けた板
    if (edge >= 2) return jit(C.timber[2], x, y, z, 0.06);
    // 板の継ぎ目（2 ボクセルごと）
    const c = pick(C.woodGrey, ex ? y : x, Math.floor(z / 2), s);
    return jit(z % 2 === 0 ? shade(c, 0.86) : c, x, y, z, 0.05);
  });
  if (broken) {
    // 外れた蓋の板
    m.box(0, 8, 0, 6, 8, 0, (x, y, z) => jit(pick(C.woodGrey, x, 1, s), x, y, z, 0.06));
    m.box(9, 3, 0, 9, 8, 0, (x, y, z) => jit(pick(C.woodGrey, y, 2, s), x, y, z, 0.06));
  }
  return m;
}

/** 落とし物の中身の並び（末尾は資源の入っていない荷）。 */
export const DROP_KINDS = ['iron', 'food', 'wood', 'stone', 'herb', 'equipment'] as const;

/**
 * 落とし物：口を縄で縛って立てた麻袋と、手前にこぼれた中身ひとつ（鉄の棒・包み・薪・石・薬草）。
 * 拾える物なので、場面の飾りの裂けた麻袋（relic の sack。寝て平たい）と紛れないよう、膨らんで立った姿にする。
 */
export function dropSack(v: number): VoxelModel {
  const m = new VoxelModel(13, 12, 11);
  const s = 950 + v;
  const cloth = (x: number, y: number, z: number): number => {
    let c = pick(HEMP, x, y + z, s);
    if ((x + z) % 3 === 0) c = shade(c, 0.88); // 織り目
    return jit(c, x, y, z, 0.05);
  };
  // 胴：下が重みで膨らみ、上へすぼまる。
  const prof = [3.0, 3.7, 4.0, 3.9, 3.6, 3.1, 2.4];
  for (let z = 0; z < prof.length; z++) m.cyl(5, 5, z, z, prof[z], (x, y, zz) => shade(cloth(x, y, zz), zz === 0 ? 0.72 : 1));
  // 縛った口の縄と、その上に寄せた布。
  m.cyl(5, 5, 7, 7, 1.3, (x, y, z) => jit(C.timber[0], x, y, z, 0.06));
  m.cyl(5, 5, 8, 8, 1.7, (x, y, z) => shade(cloth(x, y, z), 1.1));
  m.put(6.6, 5, 9, shade(cloth(6, 5, 9), 1.15));
  m.put(4.2, 4.2, 9, shade(cloth(4, 4, 9), 1.08));
  m.put(5, 5.8, 10, shade(cloth(5, 6, 10), 1.12));
  // 手前（南）にこぼれた中身。地面に紛れないよう、袋より明るいか色の違う物にする。
  const kind = DROP_KINDS[v] ?? 'iron';
  if (kind === 'equipment') {
    // 遺品や下ろした袋や背負い箱。口に幅のある金色の帯を結ぶ。
    m.cyl(5, 5, 7, 7, 1.8, () => 0xb18a45);
    m.beam([5, 7, 7], [6, 9, 2], 0.6, () => 0xd2aa62);
  } else if (kind === 'iron') {
    m.beam([7, 10, 0], [12, 8, 0], 0.8, (x, y, z) => (hh(x, y, z, s) < 0.5 ? jit(pick(BRIGHT_RUST, x, y, s), x, y, z, 0.08) : jit(0x74747c, x, y, z, 0.1, s))); // 錆びた鉄の棒
    m.put(12, 8, 1, 0x9a9aa2);
  } else if (kind === 'food') {
    m.ell(9.5, 9.2, 0.8, 2.4, 1.6, 1.4, (x, y, z) => jit(pick(LINEN, x, y, s), x, y, z, 0.05)); // 布の包み
    m.put(9.5, 9.2, 2, C.timber[0]);
  } else if (kind === 'wood') {
    m.beam([6, 10, 1.1], [12, 9, 1.1], 1.1, (x, y, z) => jit(pick(C.wood, x, y, s), x, y, z, 0.06)); // 薪
    m.put(12, 9, 1, 0xb09468); // 切り口
    m.put(12, 9, 0, 0xa08a60);
  } else if (kind === 'stone') {
    m.ell(9.5, 9, 0.8, 2.2, 1.7, 1.5, (x, y, z) => jit(pick(PALE_STONE, x, y, s), x, y, z, 0.07)); // 割った石
  } else {
    for (let i = 0; i < 5; i++) m.beam([7.5, 10, 0], [7.5 + 4 * Math.cos(-0.2 - i * 0.35), 10 + 1.5 * Math.sin(-0.2 - i * 0.35), i % 2], 0.45, (x, y, z) => jit(pick(HERB_GREEN, x, y, i), x, y, z, 0.1)); // 薬草の束
  }
  return m;
}

/** 落とし物の麻袋の色：晒した麻。地面の土や枯れ草より明るく、遠目にも拾える物と分かる。 */
const HEMP = [0xa8956c, 0x9e8b64, 0xb29f76];
const LINEN = [0xc4b48e, 0xbaa984];
const BRIGHT_RUST = [0xa25a34, 0x965230, 0xae6640];
const PALE_STONE = [0x9a968c, 0x8e8a80, 0xa6a296];
const HERB_GREEN = [0x5a8a3c, 0x66983f, 0x4e7c36];

// ---- 場面の小物----
// どれも飾り（当たらず、調べられず、保存もしない）。調べられる壺・木箱と紛れないよう、倒れた・壊れた・打ちつけた姿にする。

/** 場面の小物の並び（relic の変わり種の番号）。 */
export const RELIC = {
  remains: 0, // 倒れた騎士の骸（錆びた鎖帷子）
  sword: 1, // 折れた剣
  helm: 2, // 錆びた兜（横倒し）
  crow: 3, // とまった鴉（羽を畳んで動かない）
  spear: 6, // 折れた槍
  wheel: 8, // 外れた車輪
  sack: 9, // 裂けた麻袋
  bouquet: 10, // 枯れた花束
  candles: 11, // 燃え尽きた蝋燭
  flowers: 12, // 花の咲いた草むら
  blackwater: 13, // 亡骸の山からにじむ黒い水
  ashbed: 15, // 逃げ込んだ人ごと焼けた跡の、燻る灰の床
  charbeam: 16, // 焼け落ちた梁
  emptysack: 18, // 中身のない、裂けてしぼんだ麻袋
  starflower: 19, // 割れた星図に根を張った青い花
} as const;
export const RELIC_COUNT = 20;

const RUST = [0x6a3a28, 0x5a3424, 0x74452e, 0x4e3a30];
const GRAIN = [0x8a7a52, 0x7e6e48, 0x94845a];
const SACK = [0x6e5e44, 0x64553e, 0x76654a];
const PETAL = [0xb8b49a, 0xa8a08a, 0xc4bca0, 0x9a8aa0];
const WAX = [0x9a9078, 0x8a8268];

function rust(x: number, y: number, z: number, s: number): number {
  return hh(x, y, z, s) < 0.45 ? jit(pick(RUST, x, y, s), x, y, z, 0.08) : jit(C.iron, x, y, z, 0.1, s);
}

export function relic(v: number): VoxelModel {
  switch (v) {
    case RELIC.remains: return remains();
    case RELIC.sword: return brokenSword();
    case RELIC.helm: return helm();
    case RELIC.crow: return crow();
    case RELIC.spear: return brokenSpear();
    case RELIC.wheel: return wheel(true);
    case RELIC.sack: return sack();
    case RELIC.bouquet: return bouquet();
    case RELIC.candles: return candles();
    case RELIC.blackwater: return blackWater();
    case RELIC.ashbed: return ashBed();
    case RELIC.charbeam: return charBeams();
    case RELIC.emptysack: return emptySack();
    case RELIC.starflower: return starflower();
    default: return flowers();
  }
}

/** 仰向けに倒れた騎士の骸：鎖帷子の胴と腕と脚の骨、頭の骨。 */
function remains(): VoxelModel {
  const m = new VoxelModel(22, 12, 4);
  const s = 810;
  const bone = (x: number, y: number, z: number): number => jit(C.bone, x, y, z, 0.08, s);
  m.ell(4, 6, 1, 2, 2.2, 1.6, bone); // 頭
  m.put(5, 5, 2, 0x2a2622); m.put(5, 7, 2, 0x2a2622);
  m.box(7, 3, 0, 13, 9, 1, (x, y, z) => ((x + y) % 2 === 0 ? rust(x, y, z, s) : shade(rust(x, y, z, s), 0.8))); // 鎖帷子
  m.beam([8, 2, 0], [12, 0, 0], 0.5, bone); // 腕
  m.beam([8, 10, 0], [11, 11, 0], 0.5, bone);
  m.beam([14, 4, 0], [20, 3, 0], 0.5, bone); // 脚
  m.beam([14, 8, 0], [19, 10, 0], 0.5, bone);
  return m;
}

/** 折れた剣：柄と短い刃、少し離れて切っ先。 */
function brokenSword(): VoxelModel {
  const m = new VoxelModel(16, 8, 2);
  const s = 820;
  m.box(1, 3, 0, 3, 3, 0, C.leather); // 柄
  m.box(4, 1, 0, 4, 5, 0, (x, y, z) => rust(x, y, z, s)); // 鍔
  m.box(5, 3, 0, 9, 3, 0, (x, y, z) => (x === 9 ? shade(C.iron, 1.2) : rust(x, y, z, s))); // 折れた刃
  m.box(12, 5, 0, 15, 5, 0, (x, y, z) => rust(x, y, z, s + 1)); // 切っ先
  return m;
}

/** 錆びた兜（横倒し）：丸い鉢と、のぞき穴の暗い帯。 */
function helm(): VoxelModel {
  const m = new VoxelModel(8, 8, 6);
  const s = 830;
  m.ell(4, 4, 2, 3, 3.2, 2.6, (x, y, z) => (y >= 6 ? 0 : rust(x, y, z, s)));
  for (let x = 2; x <= 5; x++) m.put(x, 6, 2, 0x1e1a18);
  m.put(4, 1, 5, shade(C.iron, 0.8)); // 鶏冠の名残
  return m;
}

/**
 * とまった鴉：羽を畳み、飛び立たない（屍喰い鴉と紛れないよう、目を光らせない）。背に青みの艶。
 */
function crow(): VoxelModel {
  const m = new VoxelModel(10, 6, 7);
  // 黒い羽に、背と翼の肩の青みがかった艶（暗い穢れの地面に沈まないよう、艶ははっきりと）。
  const black = (x: number, y: number, z: number): number => (z >= 3 && y <= 2 ? jit(0x6a7488, x, y, z, 0.08, 840) : z >= 2 && y >= 4 ? jit(0x444a58, x, y, z, 0.08, 841) : jit(0x1c1c20, x, y, z, 0.1, 840));
  m.ell(4, 3, 2.4, 2.6, 1.7, 1.7, black); // 胴
  m.ell(6.6, 3, 4.6, 1.2, 1.1, 1.1, black); // 頭
  m.put(8, 3, 4, 0x8a8272); // くちばし
  m.box(0, 3, 2, 1, 3, 3, black); // 尾
  m.put(4, 2, 0, 0x4a443a); m.put(4, 4, 0, 0x4a443a); // 脚
  return m;
}

/** 折れた槍：長い柄の半ばで折れ、穂先のついた方が少し離れて落ちている。 */
function brokenSpear(): VoxelModel {
  const m = new VoxelModel(24, 6, 2);
  const s = 870;
  m.beam([1, 2, 0], [12, 3, 0], 0.4, (x, y, z) => jit(C.wood[0], x, y, z, 0.08));
  m.put(12, 3, 1, shade(C.wood[2], 1.2)); // 折れ口
  m.beam([15, 4, 0], [20, 4, 0], 0.4, (x, y, z) => jit(C.wood[1], x, y, z, 0.08));
  m.box(21, 3, 0, 23, 5, 0, (x, y, z) => rust(x, y, z, s));
  return m;
}

/** 車輪：外れて横倒し（lying）。 */
function wheel(lying: boolean): VoxelModel {
  const m = new VoxelModel(11, 11, lying ? 2 : 11);
  const s = 880;
  for (let a = 0; a < Math.PI * 2; a += 0.12) {
    const x = 5 + Math.cos(a) * 4.5, y = 5 + Math.sin(a) * 4.5;
    m.put(x, y, 0, jit(pick(C.wood, Math.round(a * 3), 0, s), x, y, 0, 0.08));
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.beam([5, 5, 0], [5 + Math.cos(a) * 4.2, 5 + Math.sin(a) * 4.2, 0], 0.3, (x, y, z) => jit(C.wood[3], x, y, z, 0.08));
  }
  m.put(5, 5, 1, C.iron);
  return m;
}


/** 裂けた麻袋と、こぼれた中身。 */
function sack(): VoxelModel {
  const m = new VoxelModel(11, 8, 4);
  const s = 900;
  m.ell(4, 4, 1.2, 3.2, 2.4, 1.6, (x, y, z) => jit(pick(SACK, x, y, s), x, y, z, 0.06));
  m.put(7, 4, 1, 0x2a241c);
  for (let i = 0; i < 8; i++) m.put(7 + hh(i, 0, 0, s) * 3.5, 2 + hh(i, 1, 0, s) * 4, 0, pick(GRAIN, i, 0, s));
  return m;
}

/** 中身のない麻袋：裂けてしぼみ、平たく潰れている（穀物はこぼれていない。飢えで空になった蔵の外）。 */
function emptySack(): VoxelModel {
  const m = new VoxelModel(12, 9, 2);
  const s = 905;
  m.ell(5, 4.5, 0.4, 4, 3, 0.9, (x, y, z) => (hh(x >> 1, y >> 1, 0, s) < 0.18 ? 0 : jit(shade(pick(SACK, x, y, s), z ? 1.12 : 0.9), x, y, z, 0.06)));
  m.beam([8, 3, 0], [11, 1, 0], 0.5, (x, y, z) => jit(pick(SACK, x, y, s + 1), x, y, z, 0.06)); // 裂けて垂れた口
  m.put(9, 5, 0, 0x2a241c);
  return m;
}

/** 枯れた花束：麻紐で束ねた茎と、色の抜けた花。 */
function bouquet(): VoxelModel {
  const m = new VoxelModel(9, 5, 3);
  const s = 910;
  for (let i = 0; i < 5; i++) m.beam([1, 2, 0], [6, 1 + i * 0.6, 0], 0.3, (x, y, z) => jit(DRY[i % 4], x, y, z, 0.06));
  m.put(3, 2, 1, C.rope);
  for (let i = 0; i < 5; i++) m.put(6 + hh(i, 0, 0, s) * 2, 0.5 + i * 0.8, 1, shade(pick(PETAL, i, 0, s), 0.7));
  return m;
}

/**
 * 床や窪みに溜まった黒い水：平たい溜まり。黄緑の明るい縁で囲むと、平らなシールか敵の攻撃の印に見えたので、縁は濡れた土の暗がりにし、
 * 水だと分かる印は、奥の岸の暗い映り・滴の広がる波紋・手前寄りの短い空の映りで見せる。
 */
function blackWater(): VoxelModel {
  const W = 40, D = 26;
  const m = new VoxelModel(W, D, 1);
  const s = 940;
  for (let y = 0; y < D; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - (W - 1) / 2) / ((W - 1) / 2), dy = (y - (D - 1) / 2) / ((D - 1) / 2), q = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      // 岸は大きく入り組ませる（内へだけ。外へはみ出すと、置く側が見る半ばの長さを越えて道や亡骸にかかる）。
      const r = q + 0.12 + 0.14 * Math.sin(a * 2 + 0.8) + 0.09 * Math.sin(a * 5 + 2) + (hh(x >> 1, y >> 1, 0, s) - 0.5) * 0.1;
      if (q > 1 || r > 1) continue;
      if (r > 0.88) { if (hh(x, y, 0, s + 2) < 0.6) m.put(x, y, 0, jit(0x2a251d, x, y, 0, 0.1)); continue; }
      if (r > 0.8) { m.put(x, y, 0, jit(0x1b1914, x, y, 0, 0.08)); continue; }
      const ring = Math.hypot((x - 15) / 1.5, y - 11), wave = Math.abs(ring - 2.4) < 0.45 || Math.abs(ring - 5) < 0.4 && a > -1;
      const run = hh(x >> 2, y, 0, s + 1), shine = dy > -0.1 && (y & 1) === 0 && run < 0.2;
      m.put(x, y, 0, shine ? jit(0x46545a, x, y, 0, 0.06) : wave ? 0x2f3b3e : dy < -0.35 ? jit(0x0d1113, x, y, 0, 0.06) : jit(0x172023, x, y, 0, 0.06));
    }
  return m;
}





/** 燻る灰の床：灰色の灰に炭のかけらが混じり、ところどころ残り火が赤く覗く。縁は焦げた土。 */
function ashBed(): VoxelModel {
  const W = 46, D = 32;
  const m = new VoxelModel(W, D, 1);
  const s = 970;
  for (let y = 0; y < D; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - (W - 1) / 2) / ((W - 1) / 2), dy = (y - (D - 1) / 2) / ((D - 1) / 2), r = Math.hypot(dx, dy) + (hh(x >> 2, y >> 2, 0, s) - 0.5) * 0.4;
      if (r > 1) continue;
      const k = hh(x >> 1, y >> 1, 0, s + 1);
      const c = r > 0.82 ? jit(0x2a2420, x, y, 0, 0.1) : k < 0.04 ? 0xb4552a : k < 0.2 ? jit(0x1a1614, x, y, 0, 0.1) : jit(pick([0x6e6a62, 0x625e56, 0x7a756c], x, y, s), x, y, 0, 0.08);
      m.put(x, y, 0, c);
    }
  return m;
}

/** 焼け落ちた梁：太い梁が三本、交わって倒れる。炭の黒に、上の面の灰と、割れ目の残り火。 */
function charBeams(): VoxelModel {
  const m = new VoxelModel(40, 30, 8);
  const s = 980;
  const char = (x: number, y: number, z: number): number => (z >= 3 && hh(x >> 1, y >> 1, z, s) < 0.5 ? jit(0x6a665e, x, y, z, 0.08) : hh(x, y, z, s + 1) < 0.05 ? 0xb4552a : jit((x + y) % 3 ? 0x1e1a17 : 0x2c221a, x, y, z, 0.08));
  m.beam([2, 6, 1.6], [37, 10, 1.6], 1.6, char);
  m.beam([6, 26, 1.6], [30, 4, 4.6], 1.5, char);
  m.beam([20, 27, 1.4], [38, 20, 1.4], 1.3, char);
  return m;
}

/** 燃え尽きた蝋燭（二、三本と垂れた蝋）。 */
function candles(): VoxelModel {
  const m = new VoxelModel(6, 5, 5);
  const s = 920;
  for (const [x, y, h] of [[1, 1, 3], [3, 2, 2], [4, 4, 1]]) {
    for (let z = 0; z <= h; z++) m.put(x, y, z, jit(pick(WAX, x, z, s), x, y, z, 0.05));
    m.put(x, y, h + 1, 0x1e1a16); // 黒い芯
    m.put(x + 1, y, 0, shade(WAX[0], 0.9)); // 垂れた蝋
  }
  return m;
}

/** 花の咲いた草むら：青い草に、白と淡い紫の小さな花。 */
function flowers(): VoxelModel {
  const m = tuft(1);
  const s = 930;
  for (let i = 0; i < 7; i++) {
    const x = 1.5 + hh(i, 0, 0, s) * 6, y = 1.5 + hh(i, 1, 0, s) * 6, z = 3 + Math.floor(hh(i, 2, 0, s) * 3);
    m.put(x, y, z, pick(PETAL, i, 0, s));
  }
  return m;
}

function starflower(): VoxelModel {
  const m = new VoxelModel(27, 27, 19);
  // 目盛りの欠けた真鍮の盤から、三本だけ明かりに向かって伸びる。
  const { sin, cos, PI } = Math;
  for (let i = 0; i < 84; i++) {
    if (i > 21 && i < 32 || i >= 67 && i < 73) continue;
    const a = i * PI / 42, r = 12;
    m.put(13 + cos(a) * r, 13 + sin(a) * r, 0, i % 7 ? 0x806033 : 0xd5ae66);
    if (!(i % 7)) for (let u = r - 2; u < r; u++) m.put(13 + cos(a) * u, 13 + sin(a) * u, 0, 0x936f40);
  }
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 7 + i % 4;
    m.beam([13, 13, 1], [13 + r * cos(a), 13 + r * sin(a), 1 + (i % 3) * 1.8], 1.31, i % 3 ? 0x374e39 : 0x4a684e);
  }
  for (const [x, y, z] of [[8, 12, 11], [19, 11, 9], [14, 17, 15]]) {
    m.beam([13, 13, 1], [x, y, z], 0.9, 0x5c775d);
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3 + x;
      for (let r = 1; r <= 4; r++) {
        const u = x + r * cos(a), v = y + r * sin(a);
        m.put(u, v, z - 1 + r * 0.36, 0x253e8a);
        m.put(u, v, z + r * 0.36, r === 4 ? 0x86c7fc : r === 3 ? 0x3472dc : 0x3453b5);
      }
    }
    m.put(x, y, z + 1, 0xffe8a2);
  }
  return m;
}

// ---- 水辺の飾り（置き場所は render/scatter.ts の水辺の決まり）----

const REED = [0x4a5230, 0x535a34, 0x42492b, 0x5a5e38];
const REED_TIP = [0x7a7448, 0x6e6a42, 0x847a4e];
const CATTAIL = [0x4a3424, 0x553c28];

/** 葦の群れ：細く背の高い茎と、ところどころ穂（蒲の穂）。v で茎の数と背が変わる。 */
export function reeds(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 16);
  const s = 700 + v;
  const n = 9 + (v % 3) * 4;
  for (let i = 0; i < n; i++) {
    const a = hh(i, 0, 0, s) * Math.PI * 2, rr = hh(i, 1, 0, s) * 3.2;
    const bx = 4 + Math.cos(a) * rr, by = 4 + Math.sin(a) * rr;
    const h = 8 + Math.floor(hh(i, 2, 0, s) * (6 + (v % 2) * 2));
    const lean = (hh(i, 3, 0, s) - 0.5) * 2.2, ld = hh(i, 4, 0, s) * Math.PI * 2;
    for (let z = 0; z <= h; z++) {
      const t = z / h;
      const x = bx + Math.cos(ld) * lean * t * t, y = by + Math.sin(ld) * lean * t * t;
      const c = z >= h - 1 ? pick(REED_TIP, i, z, s) : pick(REED, i, z, s);
      m.put(x, y, z, shade(c, z === 0 ? 0.65 : 1));
    }
    // 穂：茎の上に、茶色の太い所を二つ。
    if (hh(i, 5, 0, s) < 0.3) for (let z = h - 3; z <= h - 2; z++) m.put(bx + Math.cos(ld) * lean * 0.6, by + Math.sin(ld) * lean * 0.6, z, pick(CATTAIL, i, z, s));
  }
  return m;
}

/** 水の中の岩：濡れて暗い下の方と、乾いた上、水際を回る白い泡。 */
export function wetRock(v: number): VoxelModel {
  const m = new VoxelModel(12, 12, 5);
  const s = 800 + v;
  const r = 2.2 + (v % 3) * 0.7;
  const cx = 6 + (hh(0, 0, 0, s) - 0.5), cy = 6 + (hh(1, 0, 0, s) - 0.5);
  m.ell(cx, cy, 0, r * 1.25, r, r * 0.85, (x, y, z) => {
    // 川の石は濡れて暗い（明るい石の色のままだと、水の上で白く浮く）。
    let c = jit(mix(pick(C.stoneDark, x >> 1, y >> 1, s), 0x2c3432, 0.2), x, y, z, 0.07);
    if (z < 1.5) c = mix(c, 0x1e2624, 0.5); // 濡れた所
    else if (hh(x, y, z, s) < 0.25) c = mix(c, pick(C.moss, x, y, z), 0.5);
    return c;
  });
  // 泡：水際を途切れ途切れに回る。
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    if (hh(k, 7, 0, s) < 0.55) continue;
    const fx = cx + Math.cos(a) * (r * 1.25 + 1), fy = cy + Math.sin(a) * (r + 1);
    if (m.get(Math.round(fx), Math.round(fy), 0)) continue;
    m.put(fx, fy, 0, jit(0x88908e, k, 0, 0, 0.05));
  }
  return m;
}

/** 流木：岸に打ち上がって白く晒された幹と、折れた枝。 */
export function driftwood(v: number): VoxelModel {
  const m = new VoxelModel(16, 8, 3);
  const k = v % 3, s = 900 + k;
  const L = 10 + k * 2, y0 = 3 + hh(0, 0, 0, s) * 2, tilt = (hh(1, 0, 0, s) - 0.5) * 2;
  const c = (x: number, y: number, z: number) => jit(mix(pick(C.woodGrey, x >> 1, 0, s), 0x9a9284, 0.4), x, y, z, 0.05);
  m.beam([8 - L / 2, y0 - tilt, 0.6], [8 + L / 2, y0 + tilt, 0.6], 0.9 + (k % 2) * 0.3, c);
  // 根の側の太い所と、折れた枝。
  m.ell(8 - L / 2, y0 - tilt, 0.6, 1.4, 1.4, 1.2, c);
  m.beam([8 + 1, y0 + tilt * 0.2, 1], [8 + 3, y0 + 3, 1.6], 0.4, c);
  return m;
}

/** 倒れ込んだ木：岸から水へ斜めに沈む幹と、岸の側に立った根の板。根は土をつけたまま。 */
export function snag(v: number): VoxelModel {
  const m = new VoxelModel(30, 14, 9);
  const s = 950 + v;
  const L = 20 + (v % 3) * 3, y0 = 7 + (hh(0, 0, 0, s) - 0.5) * 2, bow = (hh(1, 0, 0, s) - 0.5) * 3;
  const bark = (x: number, y: number, z: number) => jit(mix(pick(C.wood, x >> 1, 0, s), 0x2e2a24, z < 1 ? 0.5 : 0.15), x, y, z, 0.06);
  // 幹：根の側（x 小）は高く、梢の側は水に沈む。
  const x0 = 4, x1 = x0 + L;
  m.beam([x0, y0, 3.2], [x0 + L * 0.55, y0 + bow, 1.6], 1.4, bark);
  m.beam([x0 + L * 0.55, y0 + bow, 1.6], [x1, y0 + bow * 0.4, 0.3], 1.0, bark);
  // 折れた太い枝が二、三本、水面から突き出す。
  for (let k = 0; k < 2 + (v % 2); k++) {
    const t = 0.45 + k * 0.17, bx = x0 + L * t, by = y0 + bow * (1 - t * 0.6);
    const side = hh(k, 2, 0, s) < 0.5 ? -1 : 1;
    m.beam([bx, by, 1.4], [bx + 2, by + side * (3 + hh(k, 3, 0, s) * 2), 3 + hh(k, 4, 0, s) * 3], 0.5, bark);
  }
  // 根の板：幹の付け根に立つ平たい円盤。土と根の筋。
  m.ell(x0 - 1, y0, 4, 1.4, 4.2, 4, (x, y, z) => {
    const c = hh(x, y, z, s) < 0.4 ? pick(C.soil, x, y, z) : pick(C.wood, x, y, z);
    return jit(mix(c, 0x3a3026, 0.3), x, y, z, 0.07);
  });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + hh(k, 5, 0, s);
    m.beam([x0 - 1, y0, 4], [x0 - 2, y0 + Math.cos(a) * 6, 4 + Math.sin(a) * 4.5], 0.35, (x, y, z) => jit(0x3e342a, x, y, z, 0.08));
  }
  return m;
}

/** 水の中の大岩：早瀬や石の多い岸に、二つ三つ寄り添う。上は苔、下は濡れて黒く、上流の側に泡。 */
export function boulder(v: number): VoxelModel {
  const m = new VoxelModel(20, 20, 9);
  const s = 980 + v;
  const n = 1 + (v % 3);
  for (let i = 0; i < n; i++) {
    const r = (i === 0 ? 4.2 : 2.4) + hh(i, 0, 0, s) * 1.2;
    const cx = 10 + (i === 0 ? 0 : (hh(i, 1, 0, s) - 0.5) * 10), cy = 10 + (i === 0 ? 0 : (hh(i, 2, 0, s) - 0.5) * 10);
    m.ell(cx, cy, 0, r * 1.15, r, r * 0.9, (x, y, z) => {
      // 川の岩は濡れて、岸の岩より暗い。上の乾いた所に苔。
      let c = jit(mix(pick(C.stoneDark, x >> 1, y >> 1, s), 0x2c3432, 0.25), x, y, z, 0.08);
      if (z < 1.5) c = mix(c, 0x1e2624, 0.55);
      else if (z > r * 0.45 && hh(x >> 1, y >> 1, 0, s) < 0.5) c = mix(c, pick(C.moss, x, y, z), 0.6);
      return c;
    });
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      if (hh(k, 7, i, s) < 0.6) continue;
      const fx = cx + Math.cos(a) * (r * 1.15 + 1), fy = cy + Math.sin(a) * (r + 1);
      if (m.get(Math.round(fx), Math.round(fy), 0)) continue;
      m.put(fx, fy, 0, jit(0x88908e, k, i, 0, 0.05));
    }
  }
  return m;
}
