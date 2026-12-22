// 処刑場の丘の物（設計書 §60）：見物人を入れない杭の柵と堀、罪人を引き入れた門、裏手の崩れた切れ目、
// 首切り台・晒し台・吊り籠・首を晒した杭。どれもこの場所のために作り、ほかの場所の物を使い回さない
// （村の柵や崩れた家を置くと、そこが何の場所だったかが読めなくなる）。
//
// 柵の一切れ（0〜3）は、x が輪に沿う向き、y が輪の外へ向かう向き（y の小さい側が丘の内）。
// 杭は y = STAKE_Y の列に立ち、その外に堀が通る。モデルの真ん中は y = SEG_D / 2 なので、置く側は真ん中を輪から外へ
// (SEG_D / 2 - STAKE_Y) マスずらす（world.ts）。
import { VoxelModel, pick, MAT, withMat } from '../render/voxel';
import { C, hh, jit, mix, timberC, woodC, ironC } from './models';
import { SEG_W, SEG_D, STAKE_Y, EX_FENCE, EX_HEADS, EX_GATE, EX_BREACH, EX_BLOCK, EX_PILLORY, EX_GIBBET, EX_POLE, EX_POLE_HEAD } from '../world/execution';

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

/** 杭の柵の一切れ（heads なら、晒した首の杭を交える）。 */
function fence(heads: boolean): VoxelModel {
  const m = new VoxelModel(SEG_W, SEG_D, 18);
  bank(m, 0, SEG_W - 1);
  ditch(m, 0, SEG_W - 1);
  for (let x = 0; x < SEG_W; x += 2) {
    const y = STAKE_Y + (hh(x, 0, 0, 4) < 0.3 ? 1 : 0);
    stake(m, x, y, 5, 10 + Math.floor(hh(x, y, 0, 5) * 3));
  }
  // 杭を束ねた横木（内の側）。
  for (let x = 0; x < SEG_W; x++) m.put(x, STAKE_Y - 1, 8, timberC(x, STAKE_Y - 1, 8));
  if (heads) {
    // 門へ向かう者に見せるため、外の側へ一本高く突き出した杭に首を晒す。
    stake(m, 7, STAKE_Y + 1, 5, 15);
    head(m, 7, STAKE_Y + 1, 16);
    m.put(7, STAKE_Y + 2, 14, mix(C.stain, 0x2a1a16, 0.3));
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

/** 首の残る刑場の杭：杭の先に、刑場の内（モデルの +y）を向けた首。 */
function poleHead(): VoxelModel {
  const m = pole();
  head(m, 1, 1, 12);
  m.put(1, 2, 12, mix(C.bone, C.stain, 0.25));
  return m;
}

export function executionPiece(v: number): VoxelModel {
  switch (v) {
    case EX_FENCE: return fence(false);
    case EX_HEADS: return fence(true);
    case EX_GATE: return gate();
    case EX_BREACH: return breach();
    case EX_BLOCK: return block();
    case EX_PILLORY: return pillory();
    case EX_GIBBET: return gibbet();
    case EX_POLE: return pole();
    case EX_POLE_HEAD: return poleHead();
    default: return headStake();
  }
}
