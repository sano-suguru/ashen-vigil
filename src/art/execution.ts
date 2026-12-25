// 処刑場の丘の物：見物人を入れない杭の柵と堀、罪人を引き入れた門、裏手の崩れた切れ目、
// 首切り台・晒し台・吊り籠・首を晒した杭。どれもこの場所のために作り、ほかの場所の物を使い回さない
// （村の柵や崩れた家を置くと、そこが何の場所だったかが読めなくなる）。
//
// 柵の一切れ（0〜3）は、x が輪に沿う向き、y が輪の外へ向かう向き（y の小さい側が丘の内）。
// 杭は y = STAKE_Y の列に立ち、その外に堀が通る。モデルの真ん中は y = SEG_D / 2 なので、置く側は真ん中を輪から外へ
// (SEG_D / 2 - STAKE_Y) マスずらす（world.ts）。
import { VoxelModel, pick, shade, MAT, withMat } from '../render/voxel';
import { C, hh, jit, mix, timberC, woodC, ironC } from './models';
import { SEG_W, SEG_D, STAKE_Y, EX_FENCE, EX_HEADS, EX_GATE, EX_BREACH, EX_BLOCK, EX_PILLORY, EX_GIBBET, EX_POLE, EX_GALLOWS, EX_GALLOWS_DOWN, EX_WHEEL, EX_WHEEL_DOWN, EX_DECK } from '../world/execution';

export { EXECUTION_VARIANTS } from '../world/execution';

/** 雨に晒されて灰色になった杭の木。 */
const STAKE = [0x5b554d, 0x524c45, 0x645d54, 0x48433d];
/** 堀に溜まった黒い水（穢れの色。泥の茶を混ぜる）。 */
const DITCH_WATER = [0x161b1c, 0x1a1f1d, 0x14181a, 0x1d221e];
/** 掘り上げた土の、乾いた所と湿った所。 */
const DUG = [0x3f3429, 0x463a2e, 0x392f25, 0x4a3d30, 0x352c23];

function stakeC(x: number, y: number, z: number): number {
  return withMat(jit(pick(STAKE, x, y, z), x, y, z, 0.07), MAT.beam);
}
function dugC(x: number, y: number, z: number): number {
  return jit(pick(DUG, x, y, z), x, y, z, 0.06);
}
function waterC(x: number, y: number, z: number): number {
  return jit(pick(DITCH_WATER, x, y, z), x, y, z, 0.04);
}
function boneC(x: number, y: number, z: number): number {
  return jit(C.bone, x, y, z, 0.08);
}

/** 晒した首：骨の白に、乾いた皮と髪の暗い色。 */
function head(m: VoxelModel, x: number, y: number, z: number): void {
  m.put(x, y, z, boneC(x, y, z));
  m.put(x, y, z + 1, hh(x, y, z, 3) < 0.5 ? 0x2a221d : 0x3a2e26);
  m.put(x + 1, y, z, mix(C.bone, C.stain, 0.4));
}

/**
 * 杭の列の土塁：堀を掘った土を内に盛った土手。膝より高く、歩けるマスの幅の倍ほど厚くする：細い杭だけでは、
 * 塞ぐマスが杭の間で途切れ、柵の間をすり抜けられた（歩けるマスは、マスの真ん中がモデルの高い柱にかかるかで塞ぐ）。
 */
function bank(m: VoxelModel, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++)
    for (let y = 1; y <= 7; y++) {
      const top = y >= 2 && y <= 6 ? 4 - (hh(x, y, 0, 8) < 0.2 ? 1 : 0) * (y === 2 || y === 6 ? 1 : 0) : 2;
      for (let z = 0; z <= top; z++) m.put(x, y, z, z === top && hh(x, y, z, 7) < 0.35 ? jit(pick(C.moss, x, y, z), x, y, z, 0.06) : dugC(x, y, z));
    }
}

/** 堀：杭の外の溝に溜まった黒い水と、外の縁の掘り上げた土。 */
function ditch(m: VoxelModel, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++) {
    for (let y = 8; y <= 11; y++) m.put(x, y, 0, waterC(x, y, 0));
    m.put(x, 12, 0, dugC(x, 12, 0));
    if (hh(x, 12, 1, 9) < 0.5) m.put(x, 12, 1, dugC(x, 12, 1));
  }
}

/** 杭を一本立てる。高さは杭ごとに揃わない（打ち込んだ深さも、朽ち方も違う）。先は尖らせた一点。 */
function stake(m: VoxelModel, x: number, y: number, z0: number, top: number): void {
  for (let z = z0; z < top; z++) m.put(x, y, z, stakeC(x, y, z));
  m.put(x, y, top, mix(pick(STAKE, x, y, top), 0x2e2924, 0.4));
}

const LAP = 2;
/** 杭の柵の一切れ（heads なら、晒した首の杭を交える）。 */
function fence(heads: boolean): VoxelModel {
  // 土塁と堀は両端へ LAP マス余らせ、隣の一切れと重ねる。ちょうどの幅だと、輪の外ほど広がる継ぎ目で堀が段になって切れた。
  const m = new VoxelModel(SEG_W + LAP * 2, SEG_D, 18);
  bank(m, 0, SEG_W + LAP * 2 - 1);
  ditch(m, 0, SEG_W + LAP * 2 - 1);
  for (let x = LAP; x < SEG_W + LAP; x += 2) {
    const y = STAKE_Y + (hh(x, 0, 0, 4) < 0.3 ? 1 : 0);
    stake(m, x, y, 5, 10 + Math.floor(hh(x, y, 0, 5) * 3));
  }
  // 杭を束ねた横木（内の側）。
  for (let x = LAP; x < SEG_W + LAP; x++) m.put(x, STAKE_Y - 1, 8, timberC(x, STAKE_Y - 1, 8));
  if (heads) {
    // 門へ向かう者に見せるため、外の側へ一本高く突き出した杭に首を晒す。
    stake(m, LAP + 7, STAKE_Y + 1, 5, 15);
    head(m, LAP + 7, STAKE_Y + 1, 16);
    m.put(LAP + 7, STAKE_Y + 2, 14, mix(C.stain, 0x2a1a16, 0.3));
  }
  return m;
}

/** 罪人を引き入れた門：両側に高い門柱、間は堀を渡る土の道。扉は外れて内に倒れている。 */
function gate(): VoxelModel {
  const m = new VoxelModel(SEG_W, SEG_D, 20);
  bank(m, 0, 2);
  bank(m, 13, SEG_W - 1);
  ditch(m, 0, 2);
  ditch(m, 13, SEG_W - 1);
  // 堀を渡る土の道（踏み固めた暗い土）。
  for (let x = 3; x <= 12; x++) for (let y = 0; y < SEG_D; y++) m.put(x, y, 0, jit(pick(C.soil, x, y, 0), x, y, 0, 0.05));
  for (const x of [0, 2, 13, 15]) stake(m, x, STAKE_Y, 5, 11 + (x & 1));
  // 門柱：太い二本。上に首を一つずつ晒す。
  for (const x of [1, 14]) {
    for (let z = 0; z <= 15; z++) for (const y of [STAKE_Y, STAKE_Y + 1]) m.put(x, y, z, timberC(x, y, z));
    head(m, x, STAKE_Y, 16);
  }
  // 片側の門柱から垂れた鎖（罪人をつないだ）。
  for (let z = 9; z <= 13; z++) m.put(2, STAKE_Y + 1, z, ironC(2, STAKE_Y + 1, z));
  // 外れて内に倒れた扉（低いので塞がない）。
  for (let x = 4; x <= 7; x++) for (let y = 0; y <= 2; y++) m.put(x, y, 1, woodC(x, y, 1, C.woodGrey));
  return m;
}

/** 裏手の崩れた切れ目：朽ちた杭が倒れ、土塁が崩れて堀を埋め、人一人が抜けられるすき間になった。 */
function breach(): VoxelModel {
  const m = new VoxelModel(SEG_W, SEG_D, 16);
  bank(m, 0, 2);
  bank(m, 13, SEG_W - 1);
  ditch(m, 0, 2);
  ditch(m, 13, SEG_W - 1);
  for (const x of [0, 2, 13, 15]) stake(m, x, STAKE_Y, 5, 9 + (x & 1));
  // 崩れて堀を埋めた土（低い小山）。
  for (let x = 3; x <= 12; x++)
    for (let y = 2; y <= 12; y++) {
      m.put(x, y, 0, dugC(x, y, 0));
      if (hh(x, y, 0, 6) < 0.25) m.put(x, y, 1, dugC(x, y, 1));
    }
  // 倒れた杭（地に伏せて、外へ向かって転がる）。
  m.beam([4, 3, 1], [7, 10, 1], 0.5, stakeC);
  m.beam([10, 4, 1], [12, 11, 1], 0.5, stakeC);
  m.beam([6, 2, 1], [10, 2, 1], 0.5, stakeC);
  // 折れて残った杭の根元。
  for (const x of [5, 9, 11]) stake(m, x, STAKE_Y, 1, 2);
  return m;
}

/** 首切り台：丸太の台と食い込んだ斧、台の黒い染みと、まわりの土に吸われた血。 */
function block(): VoxelModel {
  const m = new VoxelModel(12, 10, 8);
  for (let x = 0; x < 12; x++)
    for (let y = 0; y < 10; y++) if (Math.hypot(x - 5.5, y - 4.5) < 4.6 && hh(x, y, 0, 2) < 0.55) m.put(x, y, 0, mix(pick(C.soil, x, y, 0), C.stain, 0.6));
  m.box(4, 3, 0, 7, 6, 3, (x, y, z) => woodC(x, y, z));
  m.box(4, 3, 4, 7, 6, 4, (x, y, z) => mix(woodC(x, y, z), C.stain, 0.7));
  m.beam([7, 5, 4], [10, 7, 7], 0.5, (x, y, z) => woodC(x, y, z, C.wood));
  m.box(6, 4, 5, 7, 5, 5, ironC);
  return m;
}

/** 晒し台：柱に首と手を挟む板。挟まれたまま朽ちた者の布が垂れる。 */
function pillory(): VoxelModel {
  const m = new VoxelModel(12, 6, 16);
  m.box(5, 2, 0, 6, 3, 13, timberC);
  m.box(1, 2, 10, 10, 3, 11, (x, y, z) => woodC(x, y, z, C.woodGrey));
  // 首と手の穴。
  for (const x of [3, 5, 8]) m.put(x, 2, 10, 0);
  // 挟まれた者の名残：垂れた布と骨の手。
  for (let z = 5; z <= 9; z++) m.put(5, 1, z, jit(0x3e3230, 5, 1, z, 0.08));
  m.put(3, 1, 10, boneC(3, 1, 10));
  m.put(8, 1, 10, boneC(8, 1, 10));
  m.put(5, 1, 10, boneC(5, 1, 10));
  return m;
}

/** 吊り籠：柱から張り出した腕に鎖で吊った鉄の籠。中に骨が残る。 */
function gibbet(): VoxelModel {
  const m = new VoxelModel(12, 8, 22);
  m.box(1, 3, 0, 2, 4, 19, timberC);
  m.box(1, 3, 19, 9, 4, 20, timberC);
  m.beam([2, 3, 15], [5, 3, 19], 0.5, timberC);
  for (let z = 15; z <= 18; z++) m.put(8, 3, z, ironC(8, 3, z));
  // 籠：縦の鉄の棒と、上下の輪。
  for (let x = 6; x <= 10; x++)
    for (let y = 1; y <= 5; y++) {
      const edge = x === 6 || x === 10 || y === 1 || y === 5;
      if (edge && (x + y) % 2 === 0) for (let z = 7; z <= 13; z++) m.put(x, y, z, ironC(x, y, z));
      if (edge) { m.put(x, y, 7, ironC(x, y, 7)); m.put(x, y, 14, ironC(x, y, 14)); }
    }
  // 中の骨（崩れて籠の底に溜まった）。
  for (const [x, y, z] of [[7, 3, 8], [8, 2, 8], [9, 3, 8], [8, 3, 9], [8, 3, 12], [8, 4, 8]] as const) m.put(x, y, z, boneC(x, y, z));
  return m;
}

/** 首を晒した杭（一本）。晒しの道に並ぶ。 */
function headStake(): VoxelModel {
  const m = new VoxelModel(4, 4, 16);
  m.put(1, 1, 0, pick(C.soil, 1, 1, 0));
  m.put(2, 2, 0, pick(C.soil, 2, 2, 0));
  stake(m, 1, 1, 0, 11);
  head(m, 1, 1, 12);
  return m;
}

/** 刑場の杭：首切り役人が最後に刎ねた者たちの首を晒した杭。首は弔える骨として上に載せて描き、下ろすと杭だけが残る。先に乾いた血の染み。 */
function pole(): VoxelModel {
  const m = new VoxelModel(4, 4, 16);
  m.put(1, 1, 0, pick(C.soil, 1, 1, 0));
  m.put(2, 2, 0, pick(C.soil, 2, 2, 0));
  stake(m, 1, 1, 0, 11);
  m.put(1, 1, 10, mix(pick(STAKE, 1, 1, 10), 0x3a1612, 0.55));
  return m;
}

/** 吊られた者：袋を被せた頭、縄で束ねた体、垂れた足。 */
function hangedMan(m: VoxelModel, x: number, y: number, top: number, s: number): void {
  const cloth = [0x4a4238, 0x3a3a40, 0x54402f][s % 3];
  for (let z = top - 3; z < top; z++) m.put(x, y, z, 0x8a7a5a);
  m.box(x - 1, y, top - 6, x, y + 1, top - 4, (a, b, c) => jit(0x8f8468, a, b, c, 0.1));
  m.box(x - 1, y, top - 12, x + 1, y + 1, top - 7, (a, b, c) => jit(c === top - 9 ? 0x8a7a5a : cloth, a, b, c, 0.1));
  m.box(x - 1, y, top - 15, x - 1, y, top - 13, (a, b, c) => jit(shade(cloth, 0.7), a, b, c, 0.1));
  m.box(x + 1, y, top - 16, x + 1, y, top - 13, (a, b, c) => jit(shade(cloth, 0.7), a, b, c, 0.1));
}

/** 絞首台：二本の柱と梁、筋交い、三つの縄。主の斧で折れると、梁ごと崩れて残骸になる。 */
function gallowsFrame(down: boolean): VoxelModel {
  const W = 26, m = new VoxelModel(W, 10, 30);
  // 踏み荒らされ、血の染みた土と、柱の根を固めた石。
  for (const x of [2, 22]) for (let i = 0; i < 9; i++) { const a = x + (i % 3) - 0.5, y = 3 + Math.floor(i / 3); m.put(a, y, 0, jit(pick(C.stoneDark, a, y, 0), a, y, 0, 0.1)); if (i % 2) m.put(a, y, 1, jit(pick(C.stoneDark, a, y, 1), a, y, 1, 0.1)); }
  if (down) {
    for (const [x, h] of [[2, 6], [22, 3]] as const) { m.box(x, 4, 0, x + 1, 5, h, timberC); m.put(x, 4, h + 1, C.wood[0]); m.put(x + 1, 5, h + 1, C.wood[0]); }
    m.beam([4, 7, 1], [19, 2, 1], 0.9, timberC); m.beam([6, 1, 1], [13, 8, 1], 0.5, timberC); m.beam([17, 8, 0], [24, 6, 1], 0.6, timberC);
    for (let i = 0; i < 7; i++) m.put(8 + i, 5 + Math.round(Math.sin(i) * 1.4), 1, 0x8a7a5a);
    m.box(10, 6, 0, 14, 7, 1, (x, y, z) => jit(0x4a4238, x, y, z, 0.12)); m.put(15, 6, 1, 0x8f8468); m.put(15, 7, 1, 0x8f8468);
    return m;
  }
  for (const x of [2, 22]) m.box(x, 4, 0, x + 1, 5, 26, timberC);
  m.box(0, 4, 26, W - 1, 5, 27, timberC);
  m.beam([4, 4, 20], [8, 4, 26], 0.5, timberC); m.beam([21, 4, 20], [17, 4, 26], 0.5, timberC);
  for (const y of [1, 8]) for (const x of [2, 23]) m.beam([x, y, 0], [x, 4.5, 8], 0.5, timberC);
  // 梁の上に留まった烏の代わりに、打ち付けた罪の札。
  m.box(10, 6, 25, 15, 6, 28, (x, y, z) => woodC(x, y, z, C.woodGrey)); for (const x of [11, 12, 14]) m.put(x, 6, 27, C.stain);
  hangedMan(m, 7, 4, 26, 0); hangedMan(m, 18, 4, 26, 1);
  // 空いた縄が一つ、次の者を待つ。
  for (let z = 18; z < 26; z++) m.put(13, 4, z, 0x8a7a5a); for (const [x, z] of [[12, 17], [14, 17], [12, 16], [14, 16], [13, 15]] as const) m.put(x, 4, z, 0x9a8a66);
  return m;
}

/** 車刑の輪：杭の上に寝かせた車輪と、輻に編み込まれた者。 */
function wheel(down: boolean): VoxelModel {
  const m = new VoxelModel(17, 17, 24), c = 8, hub = down ? 2 : 19;
  for (let y = 5; y <= 11; y++) for (let x = 5; x <= 11; x++) if (Math.hypot(x - c, y - c) < 3.4 && hh(x, y, 0, 3) < 0.7) m.put(x, y, 0, mix(pick(C.soil, x, y, 0), C.stain, 0.45));
  m.box(7, 7, 0, 8, 8, down ? 4 : 18, timberC);
  const at = (x: number): number => (down ? Math.max(0, Math.round((x - 2) * 0.34)) : hub);
  for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) {
    const d = Math.hypot(x - c, y - c), a = Math.atan2(y - c, x - c), sp = Math.abs(Math.sin(a * 4)) * d < 1.1;
    if (down && a > 0.5 && a < 1.5) continue; // 欠けた縁
    if (d > 6.4 && d < 8.2) { m.put(x, y, at(x), timberC(x, y, hub)); if (d > 7.4) m.put(x, y, at(x) + 1, ironC(x, y, hub)); } else if (d < 1.8 || (d < 7 && sp)) m.put(x, y, at(x), woodC(x, y, hub));
  }
  if (!down) { m.beam([3, 8, 20], [12, 8, 20], 1, (x, y, z) => jit(0x5a4a3e, x, y, z, 0.12)); m.ell(13, 8, 20.5, 1.2, 1.2, 1.2, boneC); m.beam([5, 8, 20], [2, 13, 20], 0.5, boneC); m.beam([5, 8, 20], [3, 3, 20], 0.5, boneC); m.beam([11, 9, 20], [12, 14, 19], 0.5, boneC); for (let z = 14; z < 19; z++) m.put(2, 13, z, 0x54402f); }
  return m;
}

/** 刑吏の壇：板張りの高い台と階段。上に首切り台と、受けの籠、罪状を読む机。主はここから降りて来る。 */
function deck(): VoxelModel {
  const W = 40, D = 26, m = new VoxelModel(W, D, 26), H = 6;
  for (let x = 2; x < 38; x += 7) for (const y of [2, 16]) m.box(x, y, 0, x + 1, y + 1, H - 1, timberC);
  for (let y = 1; y <= 18; y++) for (let x = 1; x < 39; x++) { if (hh(x >> 2, y, 0, 41) < 0.05) continue; const b = Math.hypot(x - 20, (y - 12) * 1.2) < 5.5 && hh(x, y, 1, 4) < 0.75; m.put(x, y, H, b ? mix(woodC(x, y >> 1, H, C.woodGrey), C.stain, 0.7) : woodC(x >> 3, y, H, C.woodGrey)); }
  for (let x = 1; x < 39; x++) for (let z = 1; z < H; z++) if ((x % 5) && hh(x >> 1, z, 0, 42) < 0.8) m.put(x, 18, z, shade(woodC(x >> 1, 18, z, C.woodGrey), 0.75));
  for (let i = 0; i < 3; i++) m.box(15, 19 + i * 2, 0, 25, 20 + i * 2, H - 2 - i * 2 + 1, (x, y, z) => shade(woodC(x, y, z, C.woodGrey), 0.92));
  // 首切り台と籠
  m.box(18, 11, H + 1, 22, 14, H + 4, (x, y, z) => woodC(x, y, z)); m.box(18, 11, H + 5, 22, 14, H + 5, (x, y, z) => (Math.abs(x - 20) < 1 && y > 12 ? 0 : mix(woodC(x, y, z), C.stain, 0.75)));
  m.box(18, 16, H + 1, 21, 18, H + 3, (x, _y, z) => ((x + z) % 2 ? 0x7a6440 : 0x5a4a30)); for (const [x, y] of [[19, 16], [20, 17]] as const) { m.put(x, y, H + 4, boneC(x, y, 9)); m.put(x, y, H + 5, 0x2a221d); }
  // 後ろの旗竿二本と、破れた領主の旗。
  for (const x of [3, 36]) { m.box(x, 2, H, x, 2, 25, timberC); for (let z = 13; z < 24; z++) for (let k = 1; k <= 5; k++) { const q = x === 3 ? x + k : x - k; if (z < 16 && hh(q, z, 0, 6) < 0.6) continue; m.put(q, 2, z, jit(k === 3 || z === 20 ? 0x8a7440 : 0x5a2220, q, 2, z, 0.12)); } }
  // 罪状を読む机と、束ねた札。
  m.box(30, 6, H + 1, 34, 8, H + 4, (x, y, z) => woodC(x, y, z)); m.box(31, 6, H + 5, 33, 7, H + 5, (x, y, z) => jit(0xb8a884, x, y, z, 0.1));
  // 研ぎ直した斧と予備の柄。
  m.beam([7, 5, H + 1], [7, 3, H + 11], 0.5, timberC); m.box(7, 3, H + 9, 10, 3, H + 12, ironC);
  return m;
}

export function executionPiece(v: number): VoxelModel {
  switch (v) {
    case EX_GALLOWS: return gallowsFrame(false);
    case EX_GALLOWS_DOWN: return gallowsFrame(true);
    case EX_WHEEL: return wheel(false);
    case EX_WHEEL_DOWN: return wheel(true);
    case EX_DECK: return deck();
    case EX_FENCE: return fence(false);
    case EX_HEADS: return fence(true);
    case EX_GATE: return gate();
    case EX_BREACH: return breach();
    case EX_BLOCK: return block();
    case EX_PILLORY: return pillory();
    case EX_GIBBET: return gibbet();
    case EX_POLE: return pole();
    default: return headStake();
  }
}
