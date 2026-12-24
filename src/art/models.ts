// プロシージャル生成のボクセルモデル（スプライトスタッキング用）。
// 1ボクセル = ワールド1単位。x 東、y 南、z 上。足元の基準点はフットプリント中心 (w/2, d/2, 0)。
// 柵・石壁・門は x 方向に伸びる（向きは描画側で回す）。扉や窓は主に +y（南）面。
// 壊れた姿・焼けた姿は描画側で作るので、ここでは無傷の姿だけを組む。

import { GATE_FRAMES } from './kinds';
import { lychgate, chest, spikes, firepot, ballista, holylamp, herbbench } from './works';
import { VoxelModel, hash3, shade, pick, MAT, matOf, withMat, LIT_PANE_HI } from '../render/voxel';
import { CHAPEL_LAMPS, CHAPEL_WINDOWS, CHAPEL_BELL_TILT } from '../game/constants';
import { tuft, stones, bonebits, pot, crate as crateModel, dropSack, DROP_KINDS, relic, RELIC_COUNT, reeds, wetRock, driftwood, snag, boulder } from './scatter';
import { scaffold, SCAFFOLD_VARIANTS } from './scaffold';
import { burntHouse, burntCart, wallStub, carcass, BURNT_HOUSE_VARIANTS, WALL_STUB_VARIANTS, CARCASS_VARIANTS } from './fallen';
import { ropeLine, ROPE_LINE_VARIANTS } from './ropeline';
import { buildPile, BUILD_PILE_VARIANTS } from './buildpile';
import { buildBridge, BRIDGE_VARIANTS } from './bridges';
import { PIER_TOPS } from './pier';
import { herb, landmark, townmark, millWheel, ferryPier, ferryPierPart, wreck, scrapPile, charredTree, crag, reedBush, graveExtra, ruinExtra, houseExtra } from './landmarks';
import { executionPiece, EXECUTION_VARIANTS } from './execution';
import { cathedral, cityWall, wallTower, cityGate, townhouse, marketHall, fountain, stall, sanctumWall, oratory, belltower, saint, ossuary, cryptGate, tomb, barricade as cityBarricade, gibbet, TOMB_VARIANTS, grandStair, colossus, colonnade, wayShrine, pyre, holyFireBowl, TOWNHOUSE_VARIANTS } from './holycity';

export type ModelName =
  | 'burnthouse'
  | 'wreckcart'
  | 'wallstub'
  | 'deadstock'
  | 'chapel'
  | 'shrine'
  | 'woodchapel'
  | 'handcart'
  | 'house'
  | 'storehouse'
  | 'well'
  | 'farm'
  | 'palisade'
  | 'palisade_gate'
  | 'stonewall'
  | 'stonewall_gate'
  | 'wallstair'
  | 'fencestep'
  | 'hedge'
  | 'watchtower'
  | 'brazier'
  | 'noticeboard'
  | 'smithy'
  | 'graveplot'
  | 'ashstele'
  | 'camp'
  | 'tree'
  | 'rock'
  | 'stump'
  | 'bush'
  | 'gravestone'
  | 'ruin'
  | 'altar'
  | 'rubble'
  | 'herb'
  | 'landmark'
  | 'townmark'
  | 'millwheel'
  | 'landing'
  | 'wreck'
  | 'execution'
  | 'scrap'
  | 'arms'
  | 'tuft'
  | 'stones'
  | 'bonebits'
  | 'pot'
  | 'crate'
  | 'drop'
  | 'relic'
  | 'keepsword'
  | 'scaffold'
  | 'ropeline'
  | 'buildpile'
  | 'bridge'
  | 'reeds'
  | 'wetrock'
  | 'driftwood'
  | 'snag'
  | 'boulder'
  | 'wallpiece'
  | 'cathedral'
  | 'citywall'
  | 'walltower'
  | 'citygate'
  | 'townhouse'
  | 'markethall'
  | 'fountain'
  | 'stall'
  | 'sanctumwall'
  | 'oratory'
  | 'belltower'
  | 'saint'
  | 'ossuary'
  | 'cryptgate'
  | 'tomb'
  | 'barricade'
  | 'gibbet'
  | 'grandstair'
  | 'colossus'
  | 'colonnade'
  | 'wayshrine'
  | 'pyre'
  | 'lordpyre'
  | 'lychgate'
  | 'chest'
  | 'spikes'
  | 'firepot'
  | 'ballista'
  | 'holylamp'
  | 'herbbench';

/**
 * 長さの向き（x）に n 等分して坂に立てる物（柵・石壁・柵の踏み台と、石壁の内側の石段）。坂の上では一枚の画像の両端で地面の高さが大きく違い、
 * 高い側が手前の地面に沈んで切り落とされる。切れごとにその所の地面に立てれば、どのカメラの向きでも沈まない。
 * 石段は地面ではなく、隣の石壁の切れの高さに立てる（render/pieces.ts の stairParts）。
 */
export const PIECE_BASES = ['palisade', 'stonewall', 'fencestep', 'wallstair', 'hedge'] as const;
export type PieceBase = (typeof PIECE_BASES)[number];
/**
 * 切る数（1 は切らない）。切れ目が地面に立つ所（杭・脚・踏み段）を縦に割らない数だけにする：割ると、半分ずつ違う高さに立つ。
 * 柵の杭は 2 列ごと、踏み台の脚と踏み段は 3 等分の内に収まる。石壁は坂で段々に積んだ形になる。
 */
export const PIECE_COUNTS: Record<PieceBase, readonly number[]> = { palisade: [1, 2, 4, 8], stonewall: [1, 2, 4, 8], fencestep: [1, 3], wallstair: [1, 2, 4], hedge: [1, 2, 4] };

/** 切る物の姿の数の上限（柵は、ふつう・継ぎはぎ・塞いだ山・冬の付け柵の四つ）。 */
export const PIECE_LOOKS = 4;

/** 切れの番号の表（切る数 n と、何番目の切れ p）。 */
const PIECE_CODES: readonly (readonly [number, number])[] = [...new Set(Object.values(PIECE_COUNTS).flat())].filter((n) => n > 1).sort((a, b) => a - b)
  .flatMap((n) => Array.from({ length: n }, (_, p) => [n, p] as const));

/** 垣のモデルの長さ（ボクセル）とバリエーションの数。 */
const HEDGE_W = 22, HEDGE_LOOKS = 3;

export const MODEL_VARIANTS: Record<ModelName, number> = {
  // 積もる物の 20 通り × 鐘の傾き 5 通り（20 ごとに一段。0 が真っすぐ）。
  chapel: 20 * 5,
  // 鐘の傾き 5 通り（20 ごと。石の聖堂の鐘と同じ段の数え方）。
  woodchapel: 20 * 5,
  shrine: 1,
  handcart: 1,
  house: 7,
  storehouse: 1,
  well: 1,
  farm: 5,
  burnthouse: BURNT_HOUSE_VARIANTS,
  wreckcart: 1,
  wallstub: WALL_STUB_VARIANTS,
  deadstock: CARCASS_VARIANTS,
  palisade: 4,
  palisade_gate: 3 + GATE_FRAMES * 2,
  stonewall: 3,
  stonewall_gate: 3 + GATE_FRAMES * 2,
  wallstair: 1,
  fencestep: 1,
  hedge: HEDGE_LOOKS,
  watchtower: 1,
  brazier: 2,
  noticeboard: 1,
  smithy: 6,
  graveplot: 7,
  ashstele: 7,
  camp: 1,
  // 0..7 は基の姿（季節なし）。8.. は広葉樹の季節の姿（8 + 基 + 季節 × 8。treeVariant）。
  tree: 40,
  rock: 4,
  stump: 2,
  bush: 4,
  gravestone: 7,
  ruin: 6,
  altar: 1,
  rubble: 2,
  herb: 2,
  landmark: 19,
  townmark: 9,
  millwheel: 1,
  // 0 は全体、1 は板とその下、2 からは板の上に出る杭（art/landmarks.ts の ferryPierPart）。
  landing: 2 + PIER_TOPS.length,
  wreck: 5,
  execution: EXECUTION_VARIANTS,
  scrap: 2,
  arms: 2,
  tuft: 6,
  stones: 3,
  bonebits: 3,
  pot: 2,
  crate: 2,
  drop: DROP_KINDS.length,
  relic: RELIC_COUNT,
  keepsword: 1,
  // 建物ごとに大きさから組む（番号に大きさ・高さ・向きを詰める。scaffold.ts）。
  scaffold: SCAFFOLD_VARIANTS,
  // 畑の一辺の長さと揃わなさのシードから組む（ropeline.ts）。
  ropeline: ROPE_LINE_VARIANTS,
  // 資材の山：残った丸太と石の数 × 揃わなさのシード（buildpile.ts の buildPileVariant）。
  buildpile: BUILD_PILE_VARIANTS,
  // 橋の種類 × 部品（bridges.ts の bridgeVariant）。
  bridge: BRIDGE_VARIANTS,
  reeds: 6,
  wetrock: 3,
  driftwood: 6,
  snag: 3,
  boulder: 3,
  // 柵・石壁・踏み台を長さの向きに切った一切れ（pieceVariant）。
  wallpiece: PIECE_BASES.length * PIECE_LOOKS * PIECE_CODES.length * 2,
  cathedral: 1,
  citywall: 6,
  walltower: 2,
  citygate: 1,
  townhouse: TOWNHOUSE_VARIANTS,
  markethall: 1,
  fountain: 1,
  stall: 4,
  sanctumwall: 2,
  oratory: 2,
  belltower: 1,
  saint: 3,
  ossuary: 1,
  cryptgate: 1,
  tomb: TOMB_VARIANTS,
  barricade: 2,
  gibbet: 1,
  grandstair: 2,
  colossus: 3,
  colonnade: 2,
  wayshrine: 3,
  pyre: 2,
  lordpyre: 10,
  // 1 は蓋の開いた棺が載っている。
  lychgate: 2,
  // 木の櫃・鉄帯の櫃と、それぞれの開いた姿。
  chest: 4,
  spikes: 1,
  firepot: 1,
  ballista: 1,
  holylamp: 1,
  herbbench: 1,
};

/** モデルを組む。純粋・決定的（呼び出し側でキャッシュする）。 */
export function buildModel(name: ModelName, variant: number): VoxelModel {
  const n = MODEL_VARIANTS[name] ?? 1;
  const v = ((Math.trunc(variant) % n) + n) % n;
  switch (name) {
    case 'lychgate': return lychgate(v);
    case 'chest': return chest(v);
    case 'spikes': return spikes();
    case 'firepot': return firepot();
    case 'ballista': return ballista();
    case 'holylamp': return holylamp();
    case 'herbbench': return herbbench();
    case 'chapel': return chapel(v);
    case 'shrine': return shrine();
    case 'woodchapel': return woodChapel(v);
    case 'handcart': return handcart();
    case 'burnthouse': return burntHouse(v);
    case 'wreckcart': return burntCart();
    case 'wallstub': return wallStub(v);
    case 'deadstock': return carcass(v);
    case 'cathedral': return cathedral();
    case 'citywall': return cityWall(v);
    case 'walltower': return wallTower(v);
    case 'citygate': return cityGate();
    case 'townhouse': return townhouse(v);
    case 'markethall': return marketHall();
    case 'fountain': return fountain();
    case 'stall': return stall(v);
    case 'sanctumwall': return sanctumWall(v);
    case 'oratory': return oratory(v);
    case 'belltower': return belltower();
    case 'saint': return saint(v);
    case 'ossuary': return ossuary();
    case 'cryptgate': return cryptGate();
    case 'tomb': return tomb(v);
    case 'barricade': return cityBarricade(v);
    case 'gibbet': return gibbet();
    case 'grandstair': return grandStair(v);
    case 'colossus': return colossus(v);
    case 'colonnade': return colonnade(v);
    case 'wayshrine': return wayShrine(v);
    case 'pyre': return pyre(v);
    case 'lordpyre': return lordPyre(v);
    case 'house': return kitchenGarden(v >= 4 ? houseExtra(v) : house(v), v);
    case 'storehouse': return storehouse();
    case 'well': return well();
    case 'farm': return farm(v);
    case 'palisade': return palisade(v);
    case 'palisade_gate': return palisadeGate(v);
    case 'stonewall': return stonewall(v);
    case 'stonewall_gate': return stonewallGate(v);
    case 'wallstair': return wallStair();
    case 'fencestep': return fencestep();
    case 'hedge': return hedge(v);
    case 'watchtower': return watchtower();
    case 'brazier': return v === 1 ? holyFireBowl() : brazier();
    case 'noticeboard': return noticeboard();
    case 'smithy': return smithy(v);
    case 'graveplot': return graveplot(v);
    case 'ashstele': return ashStele(v);
    case 'camp': return knightCamp();
    case 'tree': return v >= 8 ? broadleaf((v - 8) & 7, (v - 8) >> 3) : v === 7 ? charredTree() : tree(v);
    case 'rock': return v === 3 ? crag() : rock(v);
    case 'stump': return stump(v);
    case 'bush': return v >= 2 ? reedBush(v) : bush(v);
    case 'gravestone': return v >= 4 ? graveExtra(v) : gravestone(v);
    case 'ruin': return v >= 3 ? ruinExtra(v) : ruin(v);
    case 'altar': return altar();
    case 'rubble': return salvagePile(v);
    case 'herb': return herb(v);
    case 'landmark': return landmark(v);
    case 'townmark': return townmark(v);
    case 'millwheel': return millWheel();
    case 'landing': return v ? ferryPierPart(ferryPier(), v) : ferryPier();
    case 'wreck': return wreck(v);
    case 'execution': return executionPiece(v);
    case 'scrap': return scrapPile('scrap', v);
    case 'arms': return scrapPile('arms', v);
    case 'tuft': return tuft(v);
    case 'stones': return stones(v);
    case 'bonebits': return bonebits(v);
    case 'pot': return pot(v);
    case 'crate': return crateModel(v);
    case 'drop': return dropSack(v);
    case 'relic': return relic(v);
    case 'keepsword': return keepSword();
    case 'scaffold': return scaffold(v);
    case 'ropeline': return ropeLine(v);
    case 'buildpile': return buildPile(v);
    case 'bridge': return buildBridge(v);
    case 'reeds': return reeds(v);
    case 'wetrock': return wetRock(v);
    case 'driftwood': return driftwood(v);
    case 'snag': return snag(v);
    case 'boulder': return boulder(v);
    case 'wallpiece': { const pc = pieceOf(v); return cutPiece(buildModel(pc.base, pc.v), pc.base, pc.n, pc.p, pc.tight); }
  }
  return new VoxelModel(1, 1, 1);
}

/** n 等分した p 番目の切れの、モデルの x の範囲（x0 から x1 の手前まで）。 */
export function pieceSpan(w: number, n: number, p: number): [number, number] {
  return [Math.round((w * p) / n), Math.round((w * (p + 1)) / n)];
}

/** base の型 v を n 等分した p 番目の切れの、wallpiece の番号。tight は継ぎ目を重ねない切れ（pieceRange）。 */
export function pieceVariant(base: PieceBase, v: number, n: number, p: number, tight = false): number {
  const k = PIECE_CODES.findIndex(([a, b]) => a === n && b === p);
  if (k < 0) throw new Error(`切る数 ${n} の ${p} 番目の切れはない`);
  return ((PIECE_BASES.indexOf(base) * PIECE_LOOKS + v) * PIECE_CODES.length + k) * 2 + (tight ? 1 : 0);
}

/** wallpiece の番号から、元の物・型・切る数・何番目の切れ・継ぎ目を重ねないか。 */
export function pieceOf(code: number): { base: PieceBase; v: number; n: number; p: number; tight: boolean } {
  const all = MODEL_VARIANTS.wallpiece, c = ((Math.trunc(code) % all) + all) % all, k = c >> 1;
  const bv = Math.floor(k / PIECE_CODES.length), [n, p] = PIECE_CODES[k % PIECE_CODES.length];
  return { base: PIECE_BASES[Math.floor(bv / PIECE_LOOKS)], v: bv % PIECE_LOOKS, n, p, tight: (c & 1) === 1 };
}

/**
 * base を n 等分した p 番目の切れの、焼くモデルの x の範囲（x0 から x1 の手前まで）。切れ目ごとに片側の切れを一列だけ隣へ延ばして重ねる：
 * 切れごとに焼いた画像はピクセルの揃い方が違い、重ねないと継ぎ目に隙間が透ける。延ばすのは地面に立つ所（脚・踏み段）のない列の側
 * （立つ所の列を隣の切れの高さで重ねると、その所だけ段が割れて見える）。どちらにもあれば右の切れの列へ延ばす。
 * 柵は重ねない（どの列にも杭が立ち、重ねると隣の高さに杭の半分が残る。杭と杭の間の細い隙間は、もともと杭の境に見える）。
 * 石段も重ねない（どの列も踏み面で、重ねると隣の高さに踏み面が二重に出る。切れ目はもともと踏み面の段の境）。
 * 透けて描く時（tight）も重ねない（重ねた列だけ二度塗られて濃くなる）。
 */
export function pieceRange(base: PieceBase, n: number, p: number, tight = false): [number, number] {
  if (tight || base === 'palisade' || base === 'wallstair') return pieceSpan(MODEL_W[base], n, p);
  const key = `${base}:${n}:${p}`;
  let r = ranges.get(key);
  if (!r) {
    const m = buildModel(base, 0);
    const stands = (x: number) => { for (let y = 0; y < m.d; y++) if (m.vox[m.idx(x, y, 0)]) return true; return false; };
    /** 切れ目 x（左の切れの終わり）を、左の切れが右へ延ばして覆うか（でなければ右の切れが左へ延ばす）。 */
    const leftCovers = (x: number) => !stands(x) || stands(x - 1);
    let [x0, x1] = pieceSpan(m.w, n, p);
    if (p > 0 && !leftCovers(x0)) x0--;
    if (p < n - 1 && leftCovers(x1)) x1++;
    r = [x0, x1];
    ranges.set(key, r);
  }
  return r;
}
const ranges = new Map<string, [number, number]>();
/** 切る物のモデルの幅（ボクセル）。 */
export const MODEL_W: Record<PieceBase, number> = { palisade: 32, stonewall: 32, fencestep: 24, wallstair: 16, hedge: HEDGE_W };

/** 元のモデル src（base の型）を n 等分した p 番目の切れ（pieceRange の範囲）。 */
export function cutPiece(src: VoxelModel, base: PieceBase, n: number, p: number, tight = false): VoxelModel {
  const [x0, x1] = pieceRange(base, n, p, tight);
  const m = new VoxelModel(x1 - x0, src.d, src.h);
  for (let z = 0; z < src.h; z++)
    for (let y = 0; y < src.d; y++)
      for (let x = x0; x < x1; x++) m.vox[m.idx(x - x0, y, z)] = src.vox[src.idx(x, y, z)];
  m.smallStones = src.smallStones;
  m.ox = x0;
  m.src = src;
  return m;
}

// ---------------------------------------------------------------------------
// 色と雑音
// ---------------------------------------------------------------------------

const C = {
  stone: [0x6d6a64, 0x64615b, 0x76726b, 0x5c5a55, 0x6a655c, 0x716c63],
  stoneDark: [0x4e4c48, 0x55524d, 0x48463f, 0x5a5751],
  stoneLight: [0x7a766e, 0x726e67, 0x7f7a71, 0x76716a],
  // 聖都の聖域の白い石（雨と煤で汚れた石灰石）。
  pale: [0xa9a397, 0xb1ab9e, 0xa29c90, 0xb7b0a2, 0x9e988c, 0xaca598],
  paleDark: [0x8d877c, 0x958f83, 0x868075, 0x8f897d],
  moss: [0x4a5236, 0x535b3b, 0x414a2f, 0x5a6040],
  wood: [0x5c4b3a, 0x544435, 0x65523f, 0x4c3e31, 0x5f5040],
  woodGrey: [0x5e5850, 0x555048, 0x67615a, 0x4d4842],
  timber: [0x3a2f26, 0x352a21, 0x40342a],
  plaster: [0x8b8376, 0x847c6e, 0x928a7c, 0x7d7668],
  slate: [0x3e4349, 0x464b51, 0x383d43, 0x4d5258, 0x42464a],
  thatch: [0x6f6243, 0x67593b, 0x786a4a, 0x5d5136, 0x6a5d40],
  shingle: [0x4c3f34, 0x56473a, 0x45392f, 0x5d4c3e],
  soil: [0x3f3429, 0x463a2e, 0x392f25, 0x4a3d30],
  char: [0x241f1b, 0x2c2621, 0x1c1916, 0x332c26],
  ash: [0x4e4a45, 0x57524c, 0x46423e, 0x3f3b37],
  leaf: [0x2f3a26, 0x36422b, 0x3d4a30, 0x2b3523, 0x44502f, 0x324028],
  autumn: [0x5e3a24, 0x684028, 0x56402a, 0x6c4a2e, 0x4e3220],
  // 秋の木の、明るめの紅葉（黄・赤・橙。暗い色の世界に浮かない程度に）。
  autumnBright: [0x8a6428, 0x7a3a22, 0x946a30, 0x6e3220, 0x8a5226, 0x7c5a26],
  conifer: [0x1f2b22, 0x243328, 0x2a3a2d, 0x1c271f, 0x30402f],
  bark: [0x3b3129, 0x342b24, 0x433830, 0x2f2620],
  deadBark: [0x4a4540, 0x3f3b37, 0x55504a, 0x5d5751],
  parchment: [0x9a8f72, 0x8c8166, 0xa59a7c, 0x857a5e],
  stained: [0x4b3a55, 0x5c3a35, 0x3a4b55, 0x665a35, 0x3e5040, 0x553040],
  iron: 0x38383d,
  ironDark: 0x26262b,
  rust: 0x7a3b2a,
  gold: 0x9c8040,
  bronze: 0x6b5833,
  glass: 0x5d4a2e,
  glassDim: 0x3e3226,
  bone: 0x8e887a,
  stain: 0x3b1f1d,
  sickly: 0x7d8656,
  water: 0x1b2326,
  ember: 0x6e2e1a,
  emberHot: 0x9a4a22,
  // 鍛冶の炉の、強く焚いた火床（昼でも赤く見える明るさ）。
  forgeHot: 0xc8642a,
  forgeCore: 0xe8a040,
  // 打たれて光る金床の面と、打ち上がった刃。
  anvilFace: 0x8a8c94,
  blade: 0xa0a4ae,
  shieldRed: 0x8a2e22,
  leather: 0x4a3426,
  rope: 0x7a6a4c,
};

function hh(x: number, y: number, z: number, s = 0): number {
  return hash3(x + s * 977, y + s * 331, z + s * 613);
}

/** 色をハッシュで少し揺らす。 */
function jit(c: number, x: number, y: number, z: number, a = 0.06, s = 0): number {
  return shade(c, 1 + (hh(x, y, z, s) - 0.5) * 2 * a);
}

/** 2 色を混ぜる。a の素材はそのまま残す。 */
function mix(a: number, b: number, t: number): number {
  t = Math.max(0, Math.min(1, t));
  if (a >>> 25) return withMat(mix(a & 0xffffff, b, t), a >>> 25);
  const r = ((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t;
  const g = ((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t;
  const bl = (a & 255) * (1 - t) + (b & 255) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 値ノイズ（0..1）。sc が大きいほど模様が大きい。 */
function vn(x: number, y: number, z: number, sc: number, s = 0): number {
  const fx = x / sc, fy = y / sc, fz = z / sc;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const tx = smooth(fx - x0), ty = smooth(fy - y0), tz = smooth(fz - z0);
  let acc = 0;
  for (let dz = 0; dz < 2; dz++)
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const w = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
        acc += w * hh(x0 + dx, y0 + dy, z0 + dz, s);
      }
  return acc;
}

/** 決定的な乱数列。 */
function rng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// 材質（座標 → 色）
// ---------------------------------------------------------------------------

/** 石積み。u は壁に沿った座標。苔は下の方に、煤は上から筋で。 */
function masonry(u: number, z: number, s: number, x: number, y: number, opt: { moss?: number; soot?: number; dark?: boolean; pale?: boolean } = {}): number {
  const row = Math.floor(z / 2);
  const off = (row * 3) % 5;
  const blk = Math.floor((u + off) / 4);
  const pal = opt.pale ? (opt.dark ? C.paleDark : C.pale) : opt.dark ? C.stoneDark : C.stone;
  let c = pick(pal, blk, row, s);
  if (hh(blk, row, s, 7) < 0.12) c = pick(opt.pale ? C.pale : C.stoneLight, blk, row, s + 1);
  if (hh(blk, row, s, 8) < 0.08) c = pick(opt.pale ? C.paleDark : C.stoneDark, blk, row, s + 2);
  if ((u + off) % 4 === 0) c = shade(c, 0.84);
  else if (z % 2 === 0) c = shade(c, 0.93);
  c = jit(c, x, y, z, 0.05, s);
  const moss = opt.moss ?? 0.5;
  if (moss > 0) {
    const m = vn(x, y, z, 3.5, s + 3) + (4 - z) * 0.08 * moss;
    if (m > 0.78 - moss * 0.2) c = mix(c, pick(C.moss, x, y, z), 0.65);
  }
  const soot = opt.soot ?? 0;
  if (soot > 0 && hh(u, 0, s, 9) < 0.35) c = shade(c, 1 - soot * (0.4 + hh(u, 1, s) * 0.5));
  return withMat(c, MAT.stone);
}

/** 縦板。u ごとに板が変わる。 */
function boards(u: number, z: number, s: number, x: number, y: number, pal: number[] = C.wood): number {
  let c = pick(pal, u, 0, s);
  if (hh(u, z, s, 4) < 0.04) c = shade(c, 0.7); // 節
  if (z < 2) c = mix(c, C.soil[1], 0.35);
  return withMat(jit(c, x, y, z, 0.05, s), MAT.board);
}

/** 漆喰。下の方は泥はね、ところどころ染み。 */
function plaster(x: number, y: number, z: number, zBase: number, s: number): number {
  let c = pick(C.plaster, x >> 1, y >> 1, z + s);
  c = jit(c, x, y, z, 0.04, s);
  const st = vn(x, y, z, 4, s + 11);
  if (st > 0.62) c = shade(c, 0.86);
  if (z - zBase < 2) c = mix(c, C.soil[0], 0.3);
  return c;
}

function timberC(x: number, y: number, z: number): number {
  return withMat(jit(pick(C.timber, x, y, z), x, y, z, 0.06), MAT.beam);
}

function woodC(x: number, y: number, z: number, pal: number[] = C.wood): number {
  return jit(pick(pal, x, y, z), x, y, z, 0.05);
}

function ironC(x: number, y: number, z: number): number {
  const c = hh(x, y, z, 5) < 0.18 ? mix(C.iron, C.rust, 0.6) : C.iron;
  return jit(c, x, y, z, 0.08);
}

// ---------------------------------------------------------------------------
// 部品
// ---------------------------------------------------------------------------

type Face = 's' | 'n' | 'e' | 'w';
type WallFn = (u: number, z: number, len: number, face: Face, x: number, y: number) => number;

/** 矩形の外周壁（厚さ1）。 */
function walls(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, col: WallFn): void {
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      m.put(x, y1, z, col(x - x0, z, x1 - x0, 's', x, y1));
      m.put(x, y0, z, col(x1 - x, z, x1 - x0, 'n', x, y0));
    }
    for (let y = y0 + 1; y < y1; y++) {
      m.put(x1, y, z, col(y - y0, z, y1 - y0, 'e', x1, y));
      m.put(x0, y, z, col(y1 - y, z, y1 - y0, 'w', x0, y));
    }
  }
}

const FACE: Record<Face, { ax: number; ay: number; ox: number; oy: number }> = {
  s: { ax: 1, ay: 0, ox: 0, oy: 1 },
  n: { ax: 1, ay: 0, ox: 0, oy: -1 },
  e: { ax: 0, ay: 1, ox: 1, oy: 0 },
  w: { ax: 0, ay: 1, ox: -1, oy: 0 },
};

interface WinOpt {
  w?: number;
  h?: number;
  frame?: number;
  shutter?: boolean;
  lit?: boolean;
  radius?: number;
  glass?: (i: number, j: number) => number;
  sill?: number;
  arch?: boolean;
}

/** 窓。（x,y）は壁面上の左下。face の外向きに鎧戸と窓台が出る。 */
function windowAt(m: VoxelModel, face: Face, x: number, y: number, z: number, o: WinOpt = {}): void {
  const f = FACE[face];
  const w = o.w ?? 2, h = o.h ?? 3;
  const frame = o.frame ?? C.timber[0];
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      const px = x + f.ax * i, py = y + f.ay * i;
      let c = o.glass ? o.glass(i, j) : (o.lit === false ? C.glassDim : jit(C.glass, px, py, z + j, 0.1));
      if (!o.glass && w >= 2 && h >= 3 && j === Math.floor(h / 2)) c = shade(c, 0.6); // 桟
      m.put(px, py, z + j, c);
    }
  const sill = o.sill ?? frame;
  for (let i = -1; i <= w; i++) {
    m.put(x + f.ax * i + f.ox, y + f.ay * i + f.oy, z - 1, sill);
    if (!o.arch) m.put(x + f.ax * i, y + f.ay * i, z + h, frame);
  }
  if (o.arch) {
    for (let i = 0; i < w; i++) m.put(x + f.ax * i, y + f.ay * i, z + h, frame);
  }
  if (o.shutter) {
    for (let j = 0; j < h; j++) {
      for (const i of [-1, w]) {
        const sx = x + f.ax * i + f.ox, sy = y + f.ay * i + f.oy;
        m.put(sx, sy, z + j, j === 0 || j === h - 1 ? shade(C.wood[3], 0.85) : woodC(sx, sy, z + j, C.woodGrey));
      }
    }
  }
  if (o.lit !== false) {
    m.light(x + f.ax * (w - 1) / 2 + f.ox * 1.5 + 0.5, y + f.ay * (w - 1) / 2 + f.oy * 1.5 + 0.5, z + h / 2, o.radius ?? 40);
  }
}

/** 人の住む家の戸口の面と、上の端の高さ（窓の灯り方を決める）。 */
interface HomeDoor {
  face: Face;
  top: number;
}

/**
 * 人の住む家の窓。ガラスは空の色。灯る窓（lit を false にしない）は、人の住む夜だけ描く時に室内の色を重ねる。
 * 戸口と同じ面で戸口の高さまでの窓（炉のある表の部屋）は夜明けまで、ほかの部屋の窓は夜半まで灯る。上段の左の一枚だけ、ガラスも灯りも明るい。
 */
function homeWindow(m: VoxelModel, door: HomeDoor, face: Face, x: number, y: number, z: number, o: WinOpt = {}): void {
  const f = FACE[face];
  const w = o.w ?? 2, h = o.h ?? 3;
  const sash = h >= 3 ? Math.floor(h / 2) : -1;
  // 外から見て左の列（北と東の面は、モデルの軸と左右が逆になる）。
  const left = face === 'n' || face === 'e' ? w - 1 : 0;
  if (o.lit !== false) {
    const panes = (m.litPanes ??= new Uint8Array(m.vox.length));
    const room = face === door.face && z < door.top ? 1 : 2;
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h; j++) panes[m.idx(x + i * f.ax, y + i * f.ay, z + j)] = room | (i === left && j === h - 1 ? LIT_PANE_HI : 0);
  }
  windowAt(m, face, x, y, z, {
    ...o,
    glass: (i, j) => withMat(shade(0x526068, (i === left ? 1 : 0.88) * (j === h - 1 ? 1.12 : 1)), j === sash ? MAT.sash : MAT.pane),
  });
}

/** 扉。face 上の左下 (x,y,z)。 */
function doorAt(m: VoxelModel, face: Face, x: number, y: number, z: number, w = 3, h = 5, opt: { frame?: number; arch?: boolean; step?: number } = {}): void {
  const f = FACE[face];
  const frame = opt.frame ?? C.timber[1];
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      const px = x + f.ax * i, py = y + f.ay * i;
      if (opt.arch && j === h - 1 && (i === 0 || i === w - 1)) {
        m.put(px, py, z + j, frame);
        continue;
      }
      let c = shade(pick(C.wood, i, 7, 3), 0.72);
      if (j === 1 || j === h - 2) c = ironC(px, py, z + j); // 鉄の帯
      m.put(px, py, z + j, jit(c, px, py, z + j, 0.05));
    }
  for (let j = 0; j <= h; j++) {
    for (const i of [-1, w]) m.put(x + f.ax * i, y + f.ay * i, z + j, frame);
  }
  for (let i = -1; i <= w; i++) m.put(x + f.ax * i, y + f.ay * i, z + h, frame);
  // 取っ手
  m.put(x + f.ax * (w - 1) + f.ox, y + f.ay * (w - 1) + f.oy, z + Math.floor(h / 2), C.iron);
  if (opt.step !== undefined) {
    for (let i = -1; i <= w; i++) m.put(x + f.ax * i + f.ox, y + f.ay * i + f.oy, z - 1 >= 0 ? z - 1 : 0, jit(opt.step, x + i, y, 0, 0.08));
  }
}

interface RoofSpec {
  x0: number; y0: number; x1: number; y1: number;
  z0: number;
  axis: 'x' | 'y';
  slope: number;
  hip?: number;
  thick?: number;
  color: (x: number, y: number, z: number, d: number, maxD: number, a: number) => number;
}

interface RoofInfo { top: (x: number, y: number) => number; thick: number }

/** 切妻（hip を与えると寄棟）屋根。外殻だけを置く。 */
function roof(m: VoxelModel, r: RoofSpec): RoofInfo {
  const spanA = r.axis === 'x' ? r.y1 - r.y0 : r.x1 - r.x0;
  const spanL = r.axis === 'x' ? r.x1 - r.x0 : r.y1 - r.y0;
  const maxD = spanA / 2;
  const thick = r.thick ?? Math.max(2, Math.ceil(r.slope) + 1);
  const dist = (x: number, y: number): number => {
    const t = r.axis === 'x' ? y - r.y0 : x - r.x0;
    const l = r.axis === 'x' ? x - r.x0 : y - r.y0;
    let d = Math.min(t, spanA - t);
    if (r.hip) d = Math.min(d, Math.min(l, spanL - l) * r.hip);
    return d;
  };
  const top = (x: number, y: number): number => r.z0 + Math.floor(dist(x, y) * r.slope + 1e-6);
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++) {
      const d = dist(x, y), z = top(x, y);
      for (let k = 0; k < thick; k++) m.put(x, y, z - k, r.color(x, y, z - k, d, maxD, r.axis === 'x' ? x : y));
    }
  return { top, thick };
}

/**
 * 切妻の三角壁。under：屋根の一番下の層より何段下で止めるか（板屋根を斜面に削って焼く家は、削った板の間から妻壁の角が段ごとに覗かないよう 1。
 * 削らずに焼く小さな大きさでは、その段は屋根の板になる）。
 */
function gables(m: VoxelModel, r: RoofSpec, info: RoofInfo, bx0: number, by0: number, bx1: number, by1: number, zFrom: number, col: (u: number, z: number, x: number, y: number) => number, under = 0): void {
  if (r.axis === 'x') {
    for (const x of [bx0, bx1])
      for (let y = by0; y <= by1; y++)
        for (let z = zFrom; z <= info.top(x, y) - info.thick + 1 - under; z++) m.put(x, y, z, col(y - by0, z, x, y));
  } else {
    for (const y of [by0, by1])
      for (let x = bx0; x <= bx1; x++)
        for (let z = zFrom; z <= info.top(x, y) - info.thick + 1 - under; z++) m.put(x, y, z, col(x - bx0, z, x, y));
  }
}

type RoofKind = 'thatch' | 'shingle' | 'slate';

function roofColor(kind: RoofKind, s: number, mossy = 0.5): RoofSpec['color'] {
  return (x, y, z, d, maxD, a) => {
    let c: number;
    const row = Math.floor(d);
    if (kind === 'slate') {
      c = pick(C.slate, Math.floor((a + (row % 2) * 2) / 3), row, s);
      if ((a + (row % 2) * 2) % 3 === 0) c = shade(c, 0.86);
      if (row % 2 === 0) c = shade(c, 0.94);
      if (d >= maxD - 0.5) c = 0x33373c;
    } else if (kind === 'shingle') {
      c = pick(C.shingle, Math.floor((a + (row % 2)) / 2), row, s);
      if ((a + (row % 2)) % 2 === 0) c = shade(c, 0.88);
      if (d >= maxD - 0.5) c = shade(C.timber[0], 1.1);
    } else {
      c = pick(C.thatch, a, Math.floor(d / 3), s);
      c = shade(c, 0.9 + hh(a, 0, s) * 0.2);
      if (d < 1.5) c = shade(c, 0.72); // 軒の厚い切り口
      if (d >= maxD - 1) c = shade(pick(C.thatch, a >> 1, 99, s), 0.78); // 棟押さえ
    }
    c = jit(c, x, y, z, 0.05, s);
    if (mossy > 0) {
      const n = vn(x, y, 0, kind === 'thatch' ? 5 : 3.5, s + 21);
      if (n > 0.74 - mossy * 0.18 && d < maxD - 1) c = mix(c, pick(C.moss, x, y, z), kind === 'thatch' ? 0.55 : 0.45);
    }
    return withMat(c, kind === 'slate' ? MAT.slate : kind === 'shingle' ? MAT.shingle : MAT.thatch);
  };
}

/** 煙突。屋根の上 3 まで伸ばす。 */
function chimney(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, zFrom: number, zTop: number, s: number, flatCap = false): void {
  m.chimneys.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: zTop + 2 });
  m.box(x0, y0, zFrom, x1, y1, zTop, (x, y, z) => {
    let c = masonry(x + y, z, s, x, y, { moss: 0.2 });
    if (z > zTop - 4) c = mix(c, C.char[0], (z - (zTop - 4)) / (flatCap ? 8 : 5));
    return c;
  });
  // 笠石と煤けた口
  if (flatCap) {
    m.box(x0 - 1, y0 - 1, zTop + 1, x1 + 1, y1 + 1, zTop + 1, (x, y) =>
      x < x0 || x > x1 || y < y0 || y > y1 ? 0x80776b : 0x181514);
    return;
  }
  m.box(x0 - 1, y0 - 1, zTop + 1, x1 + 1, y1 + 1, zTop + 1, (x, y, z) => jit(C.stoneDark[1], x, y, z));
  m.box(x0, y0, zTop + 1, x1, y1, zTop + 1, C.char[2]);
  m.box(x0, y0, zTop + 2, x1, y0, zTop + 2, C.stoneDark[2]);
}

function barrel(m: VoxelModel, cx: number, cy: number, z: number, hgt = 4, r = 1.6): void {
  m.cyl(cx, cy, z, z + hgt - 1, r, (x, y, zz) => {
    if (zz === z + 1 || zz === z + hgt - 2) return ironC(x, y, zz);
    return woodC(x, y, zz, C.wood);
  });
  m.cyl(cx, cy, z + hgt - 1, z + hgt - 1, r - 0.6, (x, y, zz) => shade(woodC(x, y, zz), 0.8));
}

function crate(m: VoxelModel, x0: number, y0: number, z0: number, sx: number, sy: number, sz: number, s = 0): void {
  m.box(x0, y0, z0, x0 + sx - 1, y0 + sy - 1, z0 + sz - 1, (x, y, z) => {
    const edge = (x === x0 || x === x0 + sx - 1 ? 1 : 0) + (y === y0 || y === y0 + sy - 1 ? 1 : 0) + (z === z0 || z === z0 + sz - 1 ? 1 : 0);
    const c = edge >= 2 ? C.timber[2] : pick(C.woodGrey, x + y, z, s);
    return jit(c, x, y, z, 0.06);
  });
}

function sack(m: VoxelModel, cx: number, cy: number, z: number): void {
  m.ell(cx, cy, z + 1.2, 1.4, 1.2, 1.6, (x, y, zz) => jit(0x6e6450, x, y, zz, 0.08));
  m.put(cx, cy, z + 3, C.rope);
}

/**
 * 主の骸を送る火。長い向きは x（骸の頭から足の向き）。どの型も同じ大きさの箱で、真ん中が骸の場所。
 * 一つのマスを 2 倍に描く（renderer.ts の PYRE_SCALE）。1 倍の細かいマスでは、主の骸のスプライトより細かくなり、薪が粒の散らばりに見える。
 * v0 は骸の下に井桁に組んだ薪（骸は上に重ねて描く。高さは renderer.ts の PYRE_BED_Z）。
 * v1 は燃え尽きた後の焼け跡（焦げた薪の残りと灰と骨のかけらが、地面に低く広がる）。
 * v2〜v9 は骸を囲む薪の枠（下に詳しく）。
 * 骸の上には積まない：暗い骸の上に渡した薪は骸の模様に見え、外形も骸のままで、積んだことが伝わらない。
 * 周りに積めば骸と薪が並んで見え、明るい木口で薪と分かり、外形が骸より一回り広がる。
 */
function lordPyre(v: number): VoxelModel {
  const W = 33, D = 27, OX = 4, OY = 5, BW = 25, BD = 17;
  const m = new VoxelModel(W, D, 6);
  const cx = (W - 1) / 2, cy = (D - 1) / 2;
  // 薪の色は粒立てず、丸太一本ごとに決めて長さに沿って変えない。木口だけ明るい一色にする（マスごとに揺らすと、この大きさでは土くれに見える）。
  const LOGS = [0x7e5c3a, 0x93704a, 0x6e5032];
  const CUT = 0xd6ae72;
  if (v === 0) {
    // 長い薪（x 向き）と短い薪（y 向き）を一段ずつ交互に渡す。
    for (let layer = 0; layer < 2; layer++) {
      const along = layer === 0;
      for (let k = 0; k < (along ? 5 : 7); k++) {
        const off = 1 + k * 4;
        for (let t = 0; t < (along ? BW : BD); t++) {
          const x = OX + (along ? t : off), y = OY + (along ? off : t);
          if (x >= OX + BW || y >= OY + BD) continue;
          const end = t === 0 || t === (along ? BW : BD) - 1;
          m.put(x, y, layer, end ? CUT : LOGS[(k + layer) % 3]);
        }
      }
    }
    return m;
  }
  if (v === 1) {
    // 焼け跡：焦げた土の上に、燃え残った薪が途切れ途切れに残り、白い灰が吹き溜まり、骨のかけらがのぞく。
    for (let y = 0; y < D; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x - cx) / 15, (y - cy) / 11.5);
        if (d > 1 || (d > 0.8 && hh(x, y, 0, 3300) < (d - 0.8) * 5)) continue;
        const n = hh(x, y, 0, 3301);
        m.put(x, y, 0, n < 0.45 ? 0x4a423a : n < 0.6 ? pick(C.char, x, y, 0) : n < 0.85 ? 0x7a756c : 0xaaa498); // 地を炭一色にすると、骸がまだ残る黒い塊に見える
      }
    for (let k = 0; k < 5; k++) {
      const y = OY + 1 + k * 4;
      for (let x = OX + 1; x < OX + BW - 1; x++) if (hh(x >> 1, k, 1, 3303) >= 0.4) m.put(x, y, 1, C.char[2]); // 燃え落ちて途切れる
    }
    for (const [x, y] of [[11, 10], [19, 14], [15, 8], [13, 15]]) m.put(x, y, 1, C.bone);
    return m;
  }
  // 骸を囲む薪：骸の両脇に沿って長い丸太を積み、頭と足もとに横木を渡す枠。積む一振りごとに一本ずつ増える。
  // 長い平行の丸太は、この大きさでも薪と読める（短い薪を外へ向けて並べると、手前からは市松の粒にしか見えない）。
  // 奥の脇（n）・手前の脇（s）・頭と足もとの横木（ends）を別の型にする（描く側が、骸の前後に分けて描く）。
  // v2〜v4 は n の脇の丸太 1〜3 本、v5〜v7 は s の脇の丸太 1〜3 本、v8〜v9 は横木 1〜2 本。
  const logX = (y0: number, z0: number, k: number) => {
    for (let x = OX - 1; x <= OX + BW; x++)
      for (const dy of [0, 1]) for (const dz of [0, 1]) m.put(x, y0 + dy, z0 + dz, x === OX - 1 || x === OX + BW ? CUT : dz === 1 ? LOGS[k % 3] : shade(LOGS[k % 3], 0.8));
  };
  const logY = (x0: number, z0: number, k: number) => {
    for (let y = OY - 3; y <= OY + BD + 2; y++)
      for (const dx of [0, 1]) for (const dz of [0, 1]) m.put(x0 + dx, y, z0 + dz, y === OY - 3 || y === OY + BD + 2 ? CUT : dz === 1 ? LOGS[(k + 1) % 3] : shade(LOGS[(k + 1) % 3], 0.8));
  };
  if (v <= 4) for (let k = 0; k < v - 1; k++) logX(OY - 3, k * 2, k);
  else if (v <= 7) for (let k = 0; k < v - 4; k++) logX(OY + BD + 1, k * 2, k + 1);
  else for (let k = 0; k < v - 7; k++) logY(k === 0 ? OX + BW + 1 : OX - 3, 2, k);
  return m;
}

/** 薪の山。axis に沿って丸太を積む。 */
function woodpile(m: VoxelModel, x0: number, y0: number, len: number, depth: number, hgt: number, axis: 'x' | 'y', z0 = 0): void {
  for (let z = 0; z < hgt; z++)
    for (let i = 0; i < len; i++)
      for (let j = 0; j < depth; j++) {
        const x = axis === 'x' ? x0 + i : x0 + j;
        const y = axis === 'x' ? y0 + j : y0 + i;
        if (z === hgt - 1 && hh(x, y, z) < 0.3) continue;
        const end = axis === 'x' ? j === 0 || j === depth - 1 : j === 0 || j === depth - 1;
        const ring = (i + z) % 2 === 0;
        const c = end ? (ring ? 0x5e4c38 : 0x51412f) : pick(C.bark, x, y, z);
        m.put(x, y, z0 + z, jit(c, x, y, z, 0.08));
      }
}

function lantern(m: VoxelModel, x: number, y: number, z: number): void {
  m.put(x, y, z + 2, C.ironDark);
  m.put(x, y, z + 1, C.glass);
  m.put(x, y, z, C.ironDark);
}

/** 盛り土・瓦礫の山。 */
function rubble(m: VoxelModel, cx: number, cy: number, rx: number, ry: number, hz: number, s: number, charred = 0.3): void {
  m.ell(cx, cy, 0, rx, ry, hz, (x, y, z) => {
    const r = hh(x, y, z, s);
    if (r < charred * 0.5) return pick(C.char, x, y, z);
    if (r < charred) return pick(C.ash, x, y, z);
    return jit(pick(hh(x, y, z, s + 1) < 0.5 ? C.stone : C.stoneDark, x, y, z), x, y, z, 0.1);
  });
  // ごつごつさせる
  for (let i = 0; i < rx * ry * 0.8; i++) {
    const x = Math.round(cx + (hh(i, 1, s) - 0.5) * rx * 2);
    const y = Math.round(cy + (hh(i, 2, s) - 0.5) * ry * 2);
    let z = 0;
    while (m.get(x, y, z) && z < m.h - 1) z++;
    if (z > 0 && hh(i, 3, s) < 0.7) m.put(x, y, z, jit(pick(C.stone, i, 0, s), x, y, z, 0.12));
  }
}

function groundTop(m: VoxelModel, x: number, y: number): number {
  for (let z = m.h - 1; z >= 0; z--) if (m.get(x, y, z)) return z;
  return -1;
}

/** 上が空いている面に苔をまぶす。 */
function mossTops(m: VoxelModel, amount: number, s: number, x0 = 0, y0 = 0, x1 = m.w - 1, y1 = m.d - 1, pal: number[] = C.moss): void {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const z = groundTop(m, x, y);
      if (z < 1) continue;
      const n = vn(x, y, z, 3, s);
      // 素材の番号は残す（消すと、屋根や石の上の苔だけ壁の側面の明るさで、模様もなく焼かれる）。
      const v = m.get(x, y, z);
      if (n > 1 - amount) m.put(x, y, z, withMat(jit(mix(v & 0xffffff, pick(pal, x, y, z), 0.75), x, y, z, 0.08), matOf(v)));
    }
}

// ---------------------------------------------------------------------------
// 民家
// ---------------------------------------------------------------------------

interface HouseSpec {
  w: number; d: number; h: number;
  bx0: number; by0: number; bx1: number; by1: number;
  wallH: number;
  base: number;
  style: 'timber' | 'stone' | 'plank';
  roof: RoofKind;
  ridge: 'x' | 'y';
  slope: number;
  over: number;
  hip?: number;
  seed: number;
  /**
   * 板屋根を焼く時に斜面として細かく削る（南北に棟の通る切妻だけ）。軒に近い板がずり下がった所（y の範囲）を東西で持つ。
   * seed は板の並びの揺らぎの種（省くと 0。型1の民家）。同じ作りの屋根を持つ別の建物は、違う種で並びを変える。
   */
  fineShingles?: { east: [number, number]; west: [number, number]; seed?: number; /** 棟のたわみを垂木の所で支え、棟の線を波打たせる。 */ rafters?: boolean };
}

function timberWall(spec: HouseSpec, zLo: number, zHi: number): WallFn {
  return (u, z, len, _face, x, y) => {
    if (z < spec.base) return masonry(u, z, spec.seed, x, y, { moss: 0.7 });
    const np = Math.max(1, Math.round(len / 5));
    const sp = len / np;
    const pi = Math.min(np - 1, Math.floor(u / sp));
    const lu = u - pi * sp;
    const post = Math.abs(u - Math.round(u / sp) * sp) < 0.5;
    const mid = zLo + Math.round((zHi - zLo) / 2);
    if (post || z === zLo || z === zHi || z === mid) return timberC(x, y, z);
    // 端の区画に筋交い
    if (pi === 0 || pi === np - 1) {
      const t = z < mid ? (z - zLo) / (mid - zLo) : (z - mid) / (zHi - mid);
      const target = (pi === 0) !== (z < mid) ? t * sp : sp - t * sp;
      if (Math.abs(lu - target) < 0.75) return timberC(x, y, z);
    }
    return plaster(x, y, z, zLo, spec.seed);
  };
}

/**
 * 切妻の板屋根を、焼く時に斜面へ細かく削る形にする。slipLo・slipHi は棟より座標の小さい側・大きい側の斜面で、
 * 軒に近い板がずり下がった所（棟に沿った範囲）。妻壁は屋根の一番下の層まで上げない（gables の under を 1 に）。
 */
export function fineShingleRoof(spec: RoofSpec, info: RoofInfo, slipLo: [number, number], slipHi: [number, number], seed: number, rafters = false): NonNullable<VoxelModel['shingleRoof']> {
  const alongX = spec.axis === 'x';
  const a0 = alongX ? spec.y0 : spec.x0, a1 = alongX ? spec.y1 : spec.x1;
  // 棟は屋根の幅の真ん中（ボクセルの境に来ることもある）。
  const ridge = (a0 + a1 + 1) / 2, ra = Math.floor(ridge - 0.5);
  return {
    axis: spec.axis, ridge, peak: (alongX ? info.top(spec.x0, ra) : info.top(ra, spec.y0)) + 1, slope: spec.slope,
    halfWidth: ridge - a0, lo: alongX ? spec.x0 : spec.y0, hi: (alongX ? spec.x1 : spec.y1) + 1,
    slipLo, slipHi, seed, ...(rafters ? { rafters } : {}),
  };
}

function buildHouseBody(m: VoxelModel, s: HouseSpec): RoofInfo {
  const { bx0, by0, bx1, by1, wallH } = s;
  let wall: WallFn;
  if (s.style === 'timber') wall = timberWall(s, s.base, wallH);
  else if (s.style === 'stone')
    wall = (u, z, len, _f, x, y) => {
      if (u === 0 || u === len) return withMat(jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, 0, s.seed), x, y, z, 0.05), MAT.stone);
      return masonry(u, z, s.seed, x, y, { moss: 0.6, soot: 0.12 });
    };
  else
    wall = (u, z, len, _f, x, y) => {
      if (z < s.base) return masonry(u, z, s.seed, x, y, { moss: 0.7 });
      if (u === 0 || u === len) return timberC(x, y, z);
      return boards(u, z, s.seed, x, y, C.woodGrey);
    };
  walls(m, bx0, by0, bx1, by1, 0, wallH, wall);
  // 土台の石を少し張り出す
  if (s.base > 0)
    for (let x = bx0 - 1; x <= bx1 + 1; x++)
      for (let y = by0 - 1; y <= by1 + 1; y++)
        if (x === bx0 - 1 || x === bx1 + 1 || y === by0 - 1 || y === by1 + 1)
          if (hh(x, y, 0, s.seed) < 0.75) m.put(x, y, 0, masonry(x + y, 0, s.seed + 1, x, y, { moss: 1, dark: true }));
  const over = s.over;
  const spec: RoofSpec = {
    x0: bx0 - over, y0: by0 - over, x1: bx1 + over, y1: by1 + over,
    z0: wallH + 1 - Math.round(over * s.slope),
    axis: s.ridge, slope: s.slope, hip: s.hip,
    color: roofColor(s.roof, s.seed, s.roof === 'slate' ? 0.35 : 0.6),
  };
  if (s.hip) {
    // 寄棟は端も同じだけ張り出す
  }
  const info = roof(m, spec);
  if (s.fineShingles && s.roof === 'shingle' && s.ridge === 'y' && !s.hip) m.shingleRoof = fineShingleRoof(spec, info, s.fineShingles.west, s.fineShingles.east, s.fineShingles.seed ?? 0, s.fineShingles.rafters);
  if (!s.hip) {
    const gc = (u: number, z: number, x: number, y: number): number => {
      if (s.style === 'stone') return masonry(u, z, s.seed, x, y, { moss: 0, soot: 0.15 });
      if (s.style === 'plank') return boards(u, z, s.seed + 5, x, y, C.woodGrey);
      const span = (s.ridge === 'x' ? by1 - by0 : bx1 - bx0);
      if (Math.abs(u - span / 2) < 0.6 || z === wallH + 1) return timberC(x, y, z);
      return plaster(x, y, z, 0, s.seed);
    };
    gables(m, spec, info, bx0, by0, bx1, by1, wallH + 1, gc, m.shingleRoof ? 1 : 0);
  }
  return info;
}

interface Box { x0: number; y0: number; x1: number; y1: number }

/** 茅葺きの棟押さえの藁。縛った横木（tie）の所は締まって少し暗い（濃くしすぎると、棟の上が欠けて見える）。 */
function ridgeCapC(x: number, y: number, z: number, s: number, tie: boolean): number {
  return withMat(jit(shade(pick(C.thatch, x >> 1, 98, s), tie ? 0.68 : 0.84), x, y, z, 0.06, s), MAT.thatch);
}

/**
 * 木骨の茅葺き（家の型 0）の屋根。棟は東西に通り、煙突は東の妻にある。揺らぎはどれもこの家の事情から付ける。
 * - 棟押さえ：束ねた藁を棟に厚く載せ、縛った横木が一定の間で締める。棟木は東の煙突の石組みに支えられ、支えのない西寄りの半ばがたわむ。
 * - 北の軒：日が当たらず湿って重く、苔を抱えて所々垂れる。南の軒は戸口の前なので刈り揃えてある（灯る窓も隠さない）。
 * - けらば：端を巻いた藁で押さえる。西は古くて巻きが痩せた所がある。煙突のまわりは火の粉を嫌って最近葺き替え、明るく揃っている。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足し引きする。
 */
function thatchCottage(m: VoxelModel, r: RoofInfo, x0: number, y0: number, x1: number, y1: number, s: number, chim: Box): void {
  const T = (c: number): number => withMat(c, MAT.thatch);
  const ridgeY = Math.round((y0 + y1) / 2), peak = r.top(x0, ridgeY);
  // 葺き替えた所（煙突のまわり）：縁は乱数でぼかす。
  const fresh = (x: number, y: number): boolean => {
    const dx = (x - (chim.x0 + chim.x1) / 2) / 6.5, dy = (y - (chim.y0 + chim.y1) / 2) / 5;
    return dx * dx + dy * dy < 0.75 + 0.5 * hh(x, y, 0, s + 3);
  };
  const freshC = (x: number, y: number, z: number): number => T(jit(mix(pick(C.thatch, x, z, s), 0x9c8752, 0.45), x, y, z, 0.05, s));
  // 棟がたわむ所：煙突から離れた西寄りの半ば。
  const sag = (x: number): boolean => x >= x0 + 6 && x <= x0 + 14 + (hh(x0, 0, 1, s) < 0.5 ? 1 : 0);
  for (let x = x0; x <= x1; x++) {
    const tie = (x - x0) % 4 === 1;
    const capC = (z: number): number => ridgeCapC(x, ridgeY, z, s, tie);
    for (const y of [ridgeY - 1, ridgeY + 1]) m.put(x, y, peak, fresh(x, y) ? freshC(x, y, peak) : capC(peak));
    if (!sag(x)) m.put(x, ridgeY, peak + 1, capC(peak + 1));
  }
  // 北の軒：湿って垂れる所を、乱数で決めた長さの続きで（一つずつのでこぼこにしない）。西ほど古く、よく垂れる。
  for (let x = x0; x <= x1; ) {
    const len = 2 + Math.floor(hh(x, 1, 0, s) * 4);
    const droop = hh(x, 2, 0, s) < 0.65 - 0.25 * ((x - x0) / (x1 - x0));
    for (let i = 0; i < len && x + i <= x1; i++) {
      const x_ = x + i;
      if (!droop || fresh(x_, y0)) continue;
      const z = r.top(x_, y0) - r.thick;
      m.put(x_, y0, z, T(jit(mix(shade(pick(C.thatch, x_, 3, s), 0.62), pick(C.moss, x_, 0, z), 0.4), x_, y0, z, 0.06, s)));
    }
    x += len;
  }
  // 南の軒は戸口と窓の前を刈り揃え、西の角だけ少し垂れる。
  for (let x = x0; x <= x0 + 2; x++) m.put(x, y1, r.top(x, y1) - r.thick, T(shade(pick(C.thatch, x, 4, s), 0.6)));
  // けらば：巻いた藁を一段下に足す。西は巻きの痩せた所を抜く。
  for (const x of [x0, x1])
    for (let y = y0 + 1; y < y1; y++) {
      if (x === x0 && hh(y >> 1, 5, 0, s) < 0.3) continue;
      const z = r.top(x, y) - r.thick;
      m.put(x, y, z, fresh(x, y) ? freshC(x, y, z) : T(jit(shade(pick(C.thatch, y, 5, s), 0.7), x, y, z, 0.05, s)));
    }
  // 葺き替えた所の表と、北の斜面の苔。
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const z = r.top(x, y);
      if (fresh(x, y)) m.put(x, y, z, freshC(x, y, z));
      else if (y < ridgeY - 1 && vn(x, y, 0, 4, s + 7) > 0.6 - 0.04 * (ridgeY - y)) m.put(x, y, z, T(mix(m.get(x, y, z) & 0xffffff, pick(C.moss, x, y, z), 0.5)));
    }
}

/**
 * 寄棟の茅葺きの長屋（家の型 2）の屋根。棟は東西に長く、煙突は棟の西寄りを突き抜ける。揺らぎはどれもこの家の事情から付ける。
 * - 棟：長い棟木は、煙突の石組みから離れた東寄りでたわむ。
 * - 煙突のまわり：煙を浴び続けて藁が煤け、煙突に近いほど黒い。
 * - 隅：寄棟の四つの隅は雨が集まって傷みが早く、丸く痩せている。
 * - 北の軒：日が当たらず湿って所々垂れる。窓の上だけは、明かりを取るために住人が刈っている。南の軒は戸口の前なので刈り揃えてある。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足し引きする。
 */
function longhouseThatch(m: VoxelModel, r: RoofInfo, x0: number, y0: number, x1: number, y1: number, s: number, chim: Box, northWindows: number[]): void {
  const T = (c: number): number => withMat(c, MAT.thatch);
  const cx = (chim.x0 + chim.x1) / 2, cy = (chim.y0 + chim.y1) / 2;
  // 棟：屋根のいちばん高い段（寄棟なので、両端は隅棟へ下がる）。
  let peak = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) peak = Math.max(peak, r.top(x, y));
  // たわむ所は棟の表の層を抜いて、棟の線を一段沈める。端では北の列だけ抜き、なだらかにする。
  // 寄棟の棟は短く両端が隅棟へ下がるので、棟押さえを積み上げると屋根の上に立てた柵に見える。棟押さえは屋根の色の帯（roofColor）に任せる。
  let ridgeX0 = x1, ridgeX1 = x0;
  for (let x = x0; x <= x1; x++) if (r.top(x, Math.floor(cy)) === peak) { ridgeX0 = Math.min(ridgeX0, x); ridgeX1 = Math.max(ridgeX1, x); }
  // 隅棟へ下がる端の一つ手前までに収める。
  const sagTo = Math.min(ridgeX1 - 1, Math.round(cx) + 11), sagFrom = Math.max(ridgeX0 + 1, sagTo - 5 - (hh(x0, 0, 2, s) < 0.5 ? 1 : 0));
  for (let y = y0; y <= y1; y++)
    for (let x = sagFrom; x <= sagTo; x++) {
      if (r.top(x, y) !== peak) continue;
      const deep = x > sagFrom + 1 && x < sagTo - 1;
      if (deep || y < cy) m.put(x, y, peak, 0);
    }
  // 隅：角の柱は一番下の層だけ残し、その両隣は表の一層を抜いて丸める（下の層が残るので屋根裏は見えない。
  // 角の柱をまるごと抜くと、上から見た形と当たりが変わる）。
  for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    for (let k = 0; k < r.thick - 1; k++) m.put(x, y, r.top(x, y) - k, 0);
    m.put(x + dx, y, r.top(x + dx, y), 0);
    m.put(x, y + dy, r.top(x, y + dy), 0);
  }
  // 北の軒：湿って垂れる所を、乱数で決めた長さの続きで。煙突の温もりが届かない所ほど湿って、よく垂れる。
  // 窓の上（窓は左の列 wx から幅 2、両脇に鎧戸）は刈ってある。
  const trimmed = (x: number): boolean => northWindows.some((wx) => x >= wx - 1 && x <= wx + 2);
  for (let x = x0 + 2; x <= x1 - 2; ) {
    const len = 2 + Math.floor(hh(x, 1, 0, s) * 4);
    const droop = hh(x, 2, 0, s) < 0.35 + 0.4 * Math.min(1, Math.abs(x - cx) / 12);
    for (let i = 0; i < len && x + i <= x1 - 2; i++) {
      const x_ = x + i;
      if (!droop || trimmed(x_)) continue;
      const z = r.top(x_, y0) - r.thick;
      m.put(x_, y0, z, T(jit(mix(shade(pick(C.thatch, x_, 3, s), 0.62), pick(C.moss, x_, 0, z), 0.4), x_, y0, z, 0.06, s)));
    }
    x += len;
  }
  // 煤：煙突に近いほど濃く、縁は乱数でぼかす。北の斜面の苔。
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      // 表の層（棟のたわみで抜いた所は、その下の層。隅は下の層しか残っていないので塗らない）。
      const z = m.get(x, y, r.top(x, y)) ? r.top(x, y) : r.top(x, y) - 1;
      const c = m.get(x, y, z);
      if (!c) continue;
      const d = Math.hypot((x - cx) / 1.3, y - cy) - 1.5 * hh(x, y, 0, s + 5);
      if (d < 4) m.put(x, y, z, T(mix(c & 0xffffff, pick(C.char, x, y, z), 0.6 * (1 - d / 4))));
      else if (y < cy - 1 && vn(x, y, 0, 4, s + 7) > 0.6 - 0.05 * (cy - y)) m.put(x, y, z, T(mix(c & 0xffffff, pick(C.moss, x, y, z), 0.5)));
    }
}

/**
 * 二階建てのスレート葺き（家の型 3）の屋根。棟は東西に通り、西の妻が風を受ける。揺らぎはどれもこの家の事情から付ける。
 * - 棟瓦：棟に丸い瓦を並べる。風上の西の端は瓦が飛んでいる。
 * - 西の軒の角：風に煽られてスレートがずれ、一枚ずつ下へ垂れている。
 * - 煙突の根元：雨仕舞いの漆喰で縁取る。
 * - 北の斜面：乾かないので地衣が付く（軒に近いほど多い）。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足し引きする。
 */
function slateHouse(m: VoxelModel, r: RoofInfo, x0: number, y0: number, x1: number, y1: number, s: number, chim: Box): void {
  const S = (c: number): number => withMat(c, MAT.slate);
  const ridgeY = Math.round((y0 + y1) / 2), peak = r.top(x0, ridgeY);
  for (let x = x0 + 2; x <= x1; x++) m.put(x, ridgeY, peak + 1, S(jit(shade(0x3a3f45, (x - x0) % 2 ? 0.9 : 1.05), x, ridgeY, peak + 1, 0.05, s)));
  // 西の軒の角：表のスレートがずれ落ち、下に一枚ずつ垂れる。
  for (const [y, dy] of [[y0, 1], [y1, -1]])
    for (let i = 0; i < 3; i++) {
      const x = x0 + i, yy = y + (i === 2 ? dy : 0);
      if (hh(x, yy, 3, s) < 0.25) continue;
      const z = r.top(x, yy);
      m.put(x, yy, z, 0);
      m.put(x, yy, z - r.thick, S(jit(pick(C.slate, x, yy, z), x, yy, z, 0.05, s)));
    }
  // 煙突の根元の漆喰（煙突は後で置くので、内側は煙突が上書きする）。
  for (let y = chim.y0 - 1; y <= chim.y1 + 1; y++)
    for (let x = chim.x0 - 1; x <= chim.x1 + 1; x++) {
      const z = r.top(x, y);
      m.put(x, y, z, jit(0x7d7a72, x, y, z, 0.06, s));
    }
  // 北の斜面の地衣。
  for (let y = y0; y < ridgeY; y++)
    for (let x = x0; x <= x1; x++) {
      const z = r.top(x, y), c = m.get(x, y, z);
      if (c && matOf(c) === MAT.slate && vn(x, y, 0, 3, s + 9) > 0.66 - 0.03 * (ridgeY - y)) m.put(x, y, z, S(mix(c & 0xffffff, 0x7f8055, 0.35)));
    }
}

/** 石の小屋。傷んだ西の軒と、差し替えた東の板。 */
function mendCottage(m: VoxelModel, roof: RoofInfo): void {
  // 軒の裏板が落ちた所と、下から当て木をした所。
  for (const [x, y] of [[3, 7], [3, 8], [3, 19], [25, 13], [25, 21]]) {
    m.put(x, y, roof.top(x, y) - 1, 0);
  }
  for (const y of [6, 16, 17]) {
    const z = roof.top(25, y) - 2;
    m.box(24, y, z, 25, y, z, withMat(0x735436, MAT.beam));
  }
  // 新しい板は日焼けが浅く、隣の古い板より明るい。
  for (const [x, y] of [[19, 14], [19, 15], [20, 14], [21, 13], [21, 14], [8, 19], [8, 20]]) {
    const z = roof.top(x, y);
    m.put(x, y, z, withMat(0x6b5340, MAT.shingle));
  }
  // 正面の鎧戸は片側だけ蝶番が外れ、下端が手前に浮いている。
  m.put(21, 22, 6, 0);
  m.put(21, 23, 4, C.wood[2]);
  m.put(21, 23, 3, C.timber[1]);
  m.put(21, 22, 5, C.wood[0]);
  // 屋根裏の窓を支える古い横木と、片側の短い筋交い。
  m.box(10, 22, 11, 18, 22, 11, withMat(C.wood[1], MAT.beam));
  for (let i = 0; i < 3; i++) m.put(11 + i, 22, 12 + i, C.timber[2]);
  // 煙突の笠石の角が一つ欠け、脇を小石で継いでいる。
  const cap = roof.top(14, 6) + 4;
  m.put(16, 6, cap, 0);
  m.put(15, 5, cap - 1, C.stone[3]);
  m.put(12, 5, cap, C.stoneDark[1]);
}

function house(v: number): VoxelModel {
  if (v === 0) {
    // 木骨造り・茅葺き
    const s: HouseSpec = { w: 30, d: 24, h: 28, bx0: 4, by0: 5, bx1: 25, by1: 19, wallH: 11, base: 2, style: 'timber', roof: 'thatch', ridge: 'x', slope: 1.0, over: 2, seed: 11 };
    const m = new VoxelModel(s.w, s.d, s.h);
    const r = buildHouseBody(m, s);
    const chim: Box = { x0: 26, y0: 13, x1: 27, y1: 15 };
    thatchCottage(m, r, s.bx0 - s.over, s.by0 - s.over, s.bx1 + s.over, s.by1 + s.over, s.seed, chim);
    const door: HomeDoor = { face: 's', top: 6 };
    doorAt(m, 's', 8, 19, 0, 3, 6, { step: C.stoneDark[0] });
    homeWindow(m, door, 's', 14, 19, 5, { shutter: true });
    homeWindow(m, door, 's', 20, 19, 5, { shutter: true, lit: false });
    homeWindow(m, door, 'n', 9, 5, 5, { shutter: true, lit: false });
    homeWindow(m, door, 'n', 18, 5, 5, { shutter: true });
    homeWindow(m, door, 'w', 4, 11, 13, { w: 2, h: 2, lit: false });
    homeWindow(m, door, 'e', 25, 9, 5, { w: 2, h: 3, shutter: true, lit: false });
    chimney(m, chim.x0, chim.y0, chim.x1, chim.y1, 0, r.top(27, 14) + 3, 12);
    woodpile(m, 1, 7, 10, 2, 4, 'y');
    barrel(m, 13, 21, 0);
    // 長椅子
    m.box(18, 21, 0, 22, 21, 1, (x, y, z) => (z === 1 ? woodC(x, y, z) : (x === 18 || x === 22 ? C.timber[1] : 0)));
    m.put(5, 21, 0, C.stoneDark[2]);
    // 戸口の上の干し草束
    m.box(9, 20, 7, 9, 20, 8, C.thatch[3]);
    return m;
  }
  if (v === 1) {
    // 石造りの小屋・板葺き。妻側が南を向く
    const s: HouseSpec = { w: 28, d: 26, h: 28, bx0: 5, by0: 5, bx1: 23, by1: 21, wallH: 10, base: 0, style: 'stone', roof: 'shingle', ridge: 'y', slope: 1.0, over: 2, seed: 23, fineShingles: { east: [15, 17], west: [7, 10], rafters: true } };
    const m = new VoxelModel(s.w, s.d, s.h);
    const r = buildHouseBody(m, s);
    m.smallStones = true;
    const door: HomeDoor = { face: 's', top: 6 };
    const win = { w: 2, h: 3, frame: C.wood[2], sill: 0x978e7c };
    doorAt(m, 's', 13, 21, 0, 3, 6, { frame: C.stoneLight[0], step: C.stoneDark[1] });
    homeWindow(m, door, 's', 8, 21, 4, { ...win, shutter: true });
    homeWindow(m, door, 's', 19, 21, 4, { ...win, shutter: true, lit: false });
    homeWindow(m, door, 's', 14, 21, 14, { w: 1, h: 2, lit: false, frame: C.stoneLight[2] });
    homeWindow(m, door, 'e', 23, 9, 4, win);
    homeWindow(m, door, 'e', 23, 15, 4, { ...win, lit: false });
    homeWindow(m, door, 'w', 5, 12, 4, { ...win, shutter: true, lit: false });
    homeWindow(m, door, 'n', 9, 5, 5, { w: 2, h: 2, lit: false });
    chimney(m, 13, 4, 15, 5, 0, r.top(14, 6) + 3, 24, true);
    mendCottage(m, r);
    // 雨水桶と薪
    barrel(m, 4, 23, 0, 4, 1.7);
    woodpile(m, 24, 8, 11, 2, 5, 'y');
    // 小さな畑の畝（家庭菜園）と杭
    for (let x = 1; x <= 3; x++)
      for (let y = 8; y <= 17; y++) m.put(x, y, 0, (y % 3 === 0 ? C.soil[2] : jit(C.soil[1], x, y, 0, 0.1)));
    for (let y = 9; y <= 17; y += 3) m.put(2, y, 1, 0x3f4a2e);
    m.box(0, 7, 0, 0, 7, 2, C.timber[0]);
    m.box(0, 18, 0, 0, 18, 2, C.timber[0]);
    return m;
  }
  if (v === 2) {
    // 長屋・寄棟の茅葺き・板壁
    const s: HouseSpec = { w: 34, d: 22, h: 26, bx0: 4, by0: 5, bx1: 29, by1: 16, wallH: 8, base: 1, style: 'plank', roof: 'thatch', ridge: 'x', slope: 1.15, over: 2, hip: 1.0, seed: 37 };
    const m = new VoxelModel(s.w, s.d, s.h);
    const r = buildHouseBody(m, s);
    const chim: Box = { x0: 11, y0: 10, x1: 12, y1: 11 };
    const northWin = [11, 21];
    longhouseThatch(m, r, s.bx0 - s.over, s.by0 - s.over, s.bx1 + s.over, s.by1 + s.over, s.seed, chim, northWin);
    const door: HomeDoor = { face: 's', top: 6 };
    doorAt(m, 's', 15, 16, 0, 3, 6, { step: C.stoneDark[0] });
    // 戸口の上の鹿の角（狩りの印）
    for (const [dx, dz] of [[-1, 0], [-2, 1], [-2, 2], [1, 0], [2, 1], [2, 2], [0, 0]] as const) m.put(16 + dx, 17, 7 + dz, C.bone);
    homeWindow(m, door, 's', 8, 16, 3, { w: 2, h: 2, shutter: true });
    homeWindow(m, door, 's', 23, 16, 3, { w: 2, h: 2, shutter: true });
    homeWindow(m, door, 'n', northWin[0], 5, 3, { w: 2, h: 2, shutter: true, lit: false });
    homeWindow(m, door, 'n', northWin[1], 5, 3, { w: 2, h: 2, shutter: true });
    homeWindow(m, door, 'e', 29, 10, 3, { w: 2, h: 2, lit: false });
    homeWindow(m, door, 'w', 4, 10, 3, { w: 2, h: 2, lit: false });
    chimney(m, chim.x0, chim.y0, chim.x1, chim.y1, 6, r.top(chim.x0, chim.y0) + 2, 38);
    woodpile(m, 31, 6, 10, 2, 4, 'y');
    barrel(m, 2, 18, 0, 3, 1.4);
    crate(m, 1, 13, 0, 2, 2, 2);
    // 物干しの竿
    m.box(20, 19, 0, 20, 19, 5, C.timber[1]);
    m.box(27, 19, 0, 27, 19, 5, C.timber[1]);
    m.box(20, 19, 5, 27, 19, 5, C.rope);
    m.box(22, 19, 3, 23, 19, 4, 0x5b5547);
    return m;
  }
  // v3: 二階建て・張り出し・スレート屋根
  const s: HouseSpec = { w: 28, d: 26, h: 32, bx0: 5, by0: 5, bx1: 22, by1: 21, wallH: 18, base: 0, style: 'timber', roof: 'slate', ridge: 'x', slope: 0.95, over: 2, seed: 49 };
  const m = new VoxelModel(s.w, s.d, s.h);
  // 一階は石、張り出した二階が木骨
  const g = { x0: 6, y0: 6, x1: 21, y1: 20 };
  walls(m, g.x0, g.y0, g.x1, g.y1, 0, 8, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len) return withMat(jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, 0, 3), x, y, z, 0.05), MAT.stone);
    return masonry(u, z, s.seed, x, y, { moss: 0.7 });
  });
  // 根太の持ち送り
  for (let x = g.x0; x <= g.x1; x += 3) { m.put(x, g.y1 + 1, 8, C.timber[0]); m.put(x, g.y0 - 1, 8, C.timber[0]); }
  for (let y = g.y0; y <= g.y1; y += 3) { m.put(g.x1 + 1, y, 8, C.timber[0]); m.put(g.x0 - 1, y, 8, C.timber[0]); }
  const upper: HouseSpec = { ...s, base: 9 };
  walls(m, s.bx0, s.by0, s.bx1, s.by1, 9, s.wallH, timberWall(upper, 9, s.wallH));
  const spec: RoofSpec = { x0: 3, y0: 3, x1: 24, y1: 23, z0: s.wallH + 1 - 2, axis: 'x', slope: s.slope, color: roofColor('slate', s.seed, 0.35) };
  const r = roof(m, spec);
  gables(m, spec, r, s.bx0, s.by0, s.bx1, s.by1, s.wallH + 1, (u, z, x, y) => (Math.abs(u - 8) < 0.6 || z === s.wallH + 1 ? timberC(x, y, z) : plaster(x, y, z, 0, 5)));
  const chim: Box = { x0: 17, y0: 9, x1: 18, y1: 10 };
  slateHouse(m, r, spec.x0, spec.y0, spec.x1, spec.y1, s.seed, chim);
  const door: HomeDoor = { face: 's', top: 6 };
  doorAt(m, 's', 12, 20, 0, 3, 6, { frame: C.stoneLight[0], step: C.stoneDark[1] });
  homeWindow(m, door, 's', 7, 20, 3, { w: 2, h: 3, sill: C.stoneLight[1], lit: false });
  homeWindow(m, door, 's', 17, 20, 3, { w: 2, h: 3, sill: C.stoneLight[1] });
  homeWindow(m, door, 's', 8, 21, 12, { w: 2, h: 3, shutter: true });
  homeWindow(m, door, 's', 17, 21, 12, { w: 2, h: 3, shutter: true });
  homeWindow(m, door, 'n', 12, 5, 12, { w: 2, h: 3, shutter: true });
  homeWindow(m, door, 'n', 9, 6, 3, { w: 2, h: 2, lit: false, sill: C.stoneLight[1] });
  homeWindow(m, door, 'e', 22, 12, 12, { w: 2, h: 3, lit: false });
  homeWindow(m, door, 'w', 5, 11, 12, { w: 2, h: 3, shutter: true, lit: false });
  homeWindow(m, door, 'e', 23, 12, 21, { w: 2, h: 2, lit: false });
  homeWindow(m, door, 'w', 5, 12, 21, { w: 2, h: 2, lit: false });
  chimney(m, chim.x0, chim.y0, chim.x1, chim.y1, 18, r.top(chim.x0, chim.y0) + 3, 50);
  // 軒先の吊りランタンの腕木
  m.box(15, 21, 6, 15, 23, 6, C.ironDark);
  lantern(m, 15, 23, 3);
  barrel(m, 23, 22, 0, 4, 1.5);
  crate(m, 2, 22, 0, 3, 2, 2);
  crate(m, 2, 21, 2, 2, 2, 2, 1);
  return m;
}

// ---------------------------------------------------------------------------
// 聖堂
// ---------------------------------------------------------------------------

/**
 * 聖堂の身廊の屋根（スレート。棟は東西に通り、東に鐘楼、西に後陣）。揺らぎはどれも聖堂の事情から付ける。
 * - 棟瓦：棟に丸い瓦を並べる。風上の西の端は瓦が飛んでいる。後陣側の石十字の所は空ける。
 * - 段の縁：風を受ける西ほど、所々のスレートがずれて一つ先まで重なる（塔の陰になる東は揃っている）。
 * - 塔との取り合い：鐘楼の壁を伝い落ちる雨で、塔に近いほど苔と黒い筋が付く。
 * - 北の斜面：乾かないので地衣が付く（軒に近いほど多い）。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足し引きする。
 */
function chapelRoof(m: VoxelModel, r: RoofSpec, info: RoofInfo, s: number, tower: Box, crossX: number): void {
  const S_ = (c: number): number => withMat(c, MAT.slate);
  const ridgeY = Math.round((r.y0 + r.y1) / 2), peak = info.top(r.x0, ridgeY);
  const top = (x: number, y: number) => info.top(x, y);
  const west = (x: number) => 1 - (x - r.x0) / (r.x1 - r.x0);
  // 段の縁：棟側の段の表を、軒側の段へ一つ延ばす（一枚か二枚ずつ）。
  for (const dir of [-1, 1])
    for (let y = ridgeY + dir; y > r.y0 && y < r.y1; y += dir) {
      const ye = y + dir;
      if (ye <= r.y0 || ye >= r.y1) break;
      for (let x = r.x0 + 1; x < r.x1; ) {
        const on = hh(x, y, 6, s) < 0.32 * west(x);
        const len = 1 + (hh(x, y, 5, s) < 0.4 ? 1 : 0);
        for (let i = 0; i < len && x + i < r.x1; i++) {
          const xx = x + i, z = top(xx, y);
          if (!on || top(xx, ye) !== z - 1 || m.get(xx, ye, z) || !m.get(xx, ye, z - 1)) continue;
          const c = m.get(xx, y, z);
          if (c && matOf(c) === MAT.slate) m.put(xx, ye, z, S_(shade(c & 0xffffff, 0.92)));
        }
        x += len + 1 + Math.floor(hh(x, y, 7, s) * 3);
      }
    }
  // 棟瓦（風上の西の端の数枚は飛んでいる）。苔と筋より先に置き、塔のそばの瓦も一緒に塗る。
  for (let x = r.x0 + 1; x < r.x1; x++) {
    if (Math.abs(x - crossX) <= 1) continue;
    if (x < r.x0 + 6 && hh(x, 1, 3, s) < 0.6 * west(x)) continue;
    m.put(x, ridgeY, peak + 1, S_(jit(shade(0x3a3f45, (x - r.x0) % 2 ? 0.9 : 1.05), x, ridgeY, peak + 1, 0.05, s)));
  }
  // 色：塔の取り合いの苔と筋、北の斜面の地衣。柱の層をみな塗る（切り口に元の色の帯を残さない）。
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++) {
      // 塔の壁の前（y が塔の幅の中）だけ。塔の外の軒の角には、伝い落ちる壁がない。
      const inY = y >= tower.y0 && y <= tower.y1;
      const near = inY ? Math.max(0, 1 - (tower.x0 - x) / 6 - 0.3 * hh(x >> 1, y, 9, s)) : 0;
      // 筋は雨の流れに沿って、棟から軒へ（同じ x の続き）。
      const streak = near > 0.2 && hh(x, 0, 10, s) < 0.45;
      const lichen = y < ridgeY - 3 && vn(x, y, 0, 3, s + 11) > 0.84 - 0.025 * (ridgeY - y);
      if (!streak && near <= 0 && !lichen) continue;
      for (let z = top(x, y) + 1; z > top(x, y) - info.thick; z--) {
        const c = m.get(x, y, z);
        if (!c || matOf(c) !== MAT.slate) continue;
        let col = c & 0xffffff;
        if (near > 0) col = mix(col, pick(C.moss, x, y, 0), 0.5 * near);
        if (streak) col = shade(col, 0.72);
        if (lichen) col = mix(col, 0x7f8055, 0.3);
        m.put(x, y, z, S_(jit(col, x, y, z, 0.03, s)));
      }
    }
}

/** 尖り屋根の、(x, y) の柱がどの面に属するか（いちばん近い縁の向き）。 */
function spireFace(x: number, y: number, x0: number, y0: number, x1: number, y1: number): Face {
  const d = [x - x0, x1 - x, y - y0, y1 - y];
  const i = d.indexOf(Math.min(...d));
  return (['w', 'e', 'n', 's'] as Face[])[i];
}

/** 尖り屋根の稜線（二つの面の境。いちばん近い縁が二つある所）の上か。底が正方形でなくても稜線を辿る。 */
function spireHip(x: number, y: number, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = [x - x0, x1 - x, y - y0, y1 - y].sort((a, b) => a - b);
  return d[0] === d[1];
}

/**
 * 鐘楼の尖り屋根の段の縁。勾配がきついので段ごとに縦の面が立ち、そのままでは水平な帯が積み上がる。
 * 段の下の縁に所々スレートを一枚足し、縁を一直線に揃えない。風上の西面ほど、雨水の集まる下の段ほど、ずれて重なった所が多い。
 */
function spireCourses(m: VoxelModel, r: RoofSpec, info: RoofInfo, s: number): void {
  for (let y = r.y0 + 1; y < r.y1; y++)
    for (let x = r.x0 + 1; x < r.x1; x++) {
      // 稜線の上（二つの面の境）からは足さない。どちらかの面の向きに数えると、稜線の片側だけがぎざぎざになる。
      if (spireHip(x, y, r.x0, r.y0, r.x1, r.y1)) continue;
      const face = spireFace(x, y, r.x0, r.y0, r.x1, r.y1);
      const [dx, dy] = face === 'w' ? [-1, 0] : face === 'e' ? [1, 0] : face === 'n' ? [0, -1] : [0, 1];
      const ox = x + dx, oy = y + dy;
      const z = info.top(x, y), zo = info.top(ox, oy);
      // 隣（外側）の段が二つ以上低い所だけ。角の稜線と、根元の雨仕舞いの縁（いちばん外の列）は揃えたまま。
      if (ox <= r.x0 || ox >= r.x1 || oy <= r.y0 || oy >= r.y1) continue;
      if (z - zo < 2 || spireFace(ox, oy, r.x0, r.y0, r.x1, r.y1) !== face) continue;
      // 風上の西面ほど、また雨水の集まる下の段ほど、ずれて重なる。
      const low = 1 - (z - r.z0) / (info.top((r.x0 + r.x1) >> 1, (r.y0 + r.y1) >> 1) - r.z0);
      if (hh(x, y, 4, s) >= (face === 'w' ? 0.2 : 0.1) + 0.25 * low) continue;
      const c = m.get(ox, oy, zo);
      // 尖り屋根の色はもとから素材の番号を持たないので、足すスレートも同じにする（番号を付けると、足した所だけ模様が変わる）。
      if (c && !m.get(ox, oy, zo + 1)) m.put(ox, oy, zo + 1, shade(c & 0xffffff, 0.9));
    }
}

/**
 * 聖堂。v % 20 は積もる物（game/keepsakes.ts の chapelLook）：v % 4 が鐘楼の祈りの帯の段、Math.floor(v % 20 / 4) が掛けた灯の数。
 * Math.floor(v / 20) は鐘の傾き（CHAPEL_BELL_TILT。鳴っている間だけ使う）。
 */
function chapel(v = 0): VoxelModel {
  const tilt = CHAPEL_BELL_TILT[Math.floor(v / 20)] ?? 0;
  v %= 20;
  const m = new VoxelModel(56, 40, 64);
  const S = 101;
  const nx0 = 8, nx1 = 39, ny0 = 11, ny1 = 29, wallH = 17;
  // 鐘楼（東）の外枠。身廊の屋根の苔と筋も、この壁から決める。
  const tower: Box = { x0: 40, y0: 14, x1: 52, y1: 26 };
  const stoneFn = (soot: number): WallFn => (u, z, _l, _f, x, y) => masonry(u, z, S, x, y, { moss: 0.6, soot });
  // 基壇
  m.box(nx0 - 1, ny0 - 1, 0, nx1 + 1, ny1 + 1, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  walls(m, nx0, ny0, nx1, ny1, 1, wallH, stoneFn(0.15));
  // 控え壁と尖頭窓
  const bxs = [10, 17, 24, 31, 38];
  for (const bx of bxs) {
    for (const [yy, dir] of [[ny1, 1], [ny0, -1]] as const) {
      m.box(bx, yy + dir, 0, bx + 1, yy + dir, 13, (x, y, z) => masonry(x, z, S + 2, x, y, { moss: 0.8 }));
      m.box(bx, yy + dir * 2, 0, bx + 1, yy + dir * 2, 8, (x, y, z) => masonry(x, z, S + 2, x, y, { moss: 0.9 }));
      m.box(bx, yy + dir * 3, 0, bx + 1, yy + dir * 3, 3, (x, y, z) => masonry(x, z, S + 2, x, y, { moss: 1 }));
      m.box(bx, yy + dir, 14, bx + 1, yy + dir, 14, C.stoneLight[0]);
      m.box(bx, yy + dir * 2, 9, bx + 1, yy + dir * 2, 9, C.stoneLight[1]);
      m.box(bx, yy + dir * 3, 4, bx + 1, yy + dir * 3, 4, C.stoneLight[2]);
    }
  }
  const glass = (seed: number) => (i: number, j: number): number => {
    if (i === 1 && j < 7) return 0x2a2826; // 鉛の縦桟
    if (j === 3) return 0x2a2826;
    return shade(pick(C.stained, i, j, seed), 0.95 + hh(i, j, seed) * 0.15);
  };
  const lancet = (face: Face, x: number, y: number, lit: boolean, seed: number): void => {
    windowAt(m, face, x, y, 5, { w: 3, h: 7, glass: glass(seed), frame: C.stoneLight[0], sill: C.stoneLight[1], lit, radius: 44, arch: true });
    const f = FACE[face];
    m.put(x + f.ax, y + f.ay, 12, shade(pick(C.stained, 3, 3, seed), 0.9)); // 尖頭
    m.put(x + f.ax, y + f.ay, 13, C.stoneLight[0]);
    m.put(x, y, 12, C.stoneLight[0]);
    m.put(x + f.ax * 2, y + f.ay * 2, 12, C.stoneLight[0]);
  };
  const lit = (face: Face, x: number) => CHAPEL_WINDOWS.some(([wx, , wf]) => wx === x && wf === face);
  [13, 20, 27, 34].forEach((cx, i) => {
    lancet('s', cx, ny1, lit('s', cx), 5 + i);
    lancet('n', cx, ny0, lit('n', cx), 15 + i);
  });
  // 屋根（スレート）
  const rs: RoofSpec = { x0: nx0 - 1, y0: ny0 - 2, x1: nx1 + 1, y1: ny1 + 2, z0: wallH - 1, axis: 'x', slope: 1.1, color: roofColor('slate', S, 0) };
  const ri = roof(m, rs);
  chapelRoof(m, rs, ri, S, tower, nx0);
  gables(m, rs, ri, nx0, ny0, nx1, ny1, wallH + 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0, soot: 0.1 }));
  // 西の妻面に丸窓
  for (let y = ny0; y <= ny1; y++)
    for (let z = wallH + 2; z <= wallH + 9; z++) {
      const d = Math.hypot(y - 20, z - (wallH + 5.5));
      if (d <= 3.6) m.put(nx0 - 0, y, z, d <= 1 ? C.stained[3] : d < 2.9 ? (Math.round(Math.atan2(z - wallH - 5.5, y - 20) * 2) % 2 ? C.stained[0] : C.stained[1]) : C.stoneLight[0]);
    }
  m.light(nx0 - 1.5, 20, wallH + 5.5, 40);
  // 後陣（西の半円）
  const ar = 8.5, acx = nx0, acy = 20;
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < nx0; x++) {
      const r = Math.hypot(x - acx, y - acy);
      if (r <= ar && r > ar - 1.2) for (let z = 0; z <= 12; z++) m.put(x, y, z, masonry(Math.round(Math.atan2(y - acy, x - acx) * 8), z, S + 3, x, y, { moss: 0.7, soot: 0.1 }));
      if (r <= ar + 1.5) {
        const top = 13 + Math.floor((ar + 1.5 - r) * 1.05);
        const a = Math.round(Math.atan2(y - acy, x - acx) * 9);
        for (let k = 0; k < 2; k++) {
          let c = pick(C.slate, a, top - k, S);
          if ((top - k) % 2 === 0) c = shade(c, 0.9);
          if (r > ar + 0.8) c = shade(c, 0.8);
          m.put(x, y, top - k, jit(c, x, y, top - k, 0.05));
        }
      }
    }
  for (const ang of [-0.9, 0, 0.9]) {
    const x = Math.round(acx - Math.cos(ang) * ar + 0.4), y = Math.round(acy + Math.sin(ang) * ar);
    for (let z = 4; z <= 9; z++) m.put(x, y, z, z === 9 ? C.stoneLight[0] : shade(pick(C.stained, z, y, 3), 0.9));
    if (ang === 0) m.light(x - 1.5, y + 0.5, 7, 36);
  }
  // 屋根の棟の石十字（後陣側）
  m.box(nx0, 20, ri.top(nx0, 20) + 1, nx0, 20, ri.top(nx0, 20) + 4, C.stoneLight[2]);
  m.box(nx0, 19, ri.top(nx0, 20) + 3, nx0, 21, ri.top(nx0, 20) + 3, C.stoneLight[2]);

  // 鐘楼（東）
  const { x0: tx0, x1: tx1, y0: ty0, y1: ty1 } = tower, tH = 36;
  walls(m, tx0, ty0, tx1, ty1, 0, tH, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, u, S), x, y, z, 0.04);
    return masonry(u, z, S + 4, x, y, { moss: 0.6, soot: 0.12 });
  });
  m.box(tx0 + 1, ty0 + 1, tH, tx1 - 1, ty1 - 1, tH, C.stoneDark[0]);
  // 帯石（下の帯と、鐘楼のアーチの下の台）
  for (const z of [13, 23]) walls(m, tx0 - 1, ty0 - 1, tx1 + 1, ty1 + 1, z, z, (u, zz, _l, _f, x, y) => jit(C.stoneLight[1], x, y, zz + u, 0.05));
  // 鐘楼のアーチ：各面に大きく一つ。角の柱だけを残して開け、上から見下ろしても中の鐘がまるごと見えるようにする。
  for (const face of ['s', 'n', 'e', 'w'] as Face[]) {
    const at = (u: number): [number, number] => [face === 'e' ? tx1 : face === 'w' ? tx0 : tx0 + u, face === 's' ? ty1 : face === 'n' ? ty0 : ty0 + u];
    for (let u = 2; u <= 10; u++) {
      const [x, y] = at(u);
      // 丸い頭：端ほど低く閉じる。
      const e = Math.min(u - 2, 10 - u);
      const top = e === 0 ? 31 : e === 1 ? 32 : 33;
      for (let z = 24; z <= top; z++) m.put(x, y, z, 0);
      // 迫石（アーチの縁の明るい石）
      m.put(x, y, top + 1, C.stoneLight[0]);
    }
  }
  // 鐘楼の床（アーチ越しに見える塔の中の暗がり。鐘が浮き立つよう暗い石）と、鐘を吊る梁（壁から壁へ渡す）。
  m.box(tx0 + 1, ty0 + 1, 22, tx1 - 1, ty1 - 1, 22, (x, y, z) => jit(C.stoneDark[0], x, y, z, 0.05));
  m.box(tx0 + 1, 20, 34, tx1 - 1, 20, 34, (x, y, z) => woodC(x, y, z, C.timber));
  // 鐘：裾の広がった形。吊り手（46, 20, 33.5）を軸に、x と z の面で傾ける（鳴っている間。tilt が 0 なら真っすぐ）。
  {
    const px = 46, pz = 33.5, c = Math.cos(tilt), sn = Math.sin(tilt);
    for (let z = 23; z <= 34; z++)
      for (let y = 15; y <= 25; y++)
        for (let x = 41; x <= 51; x++) {
          const dx = x - px, dz = z - pz;
          const lx = dx * c + dz * sn, lz = -dx * sn + dz * c; // 鐘の向きに戻した位置
          const d = -lz - 0.5; // 冠からの深さ（0..7.5）
          if (d < 0 || d > 7.5) continue;
          const r = d < 1 ? 1.3 : 1.7 + 1.6 * Math.pow((d - 1) / 6.5, 1.6);
          if (Math.hypot(lx, y - 20) > r + 0.35) continue;
          m.put(x, y, z, d >= 6.6 ? shade(C.bronze, 0.72) : d < 2 ? jit(shade(C.bronze, 1.12), x, y, z, 0.06) : jit(C.bronze, x, y, z, 0.1));
        }
  }
  // 尖塔（中心は塔の真ん中）
  const spx = (tx0 + tx1) >> 1, spy = (ty0 + ty1) >> 1;
  const sp: RoofSpec = {
    x0: tx0 - 1, y0: ty0 - 1, x1: tx1 + 1, y1: ty1 + 1, z0: tH + 1, axis: 'x', slope: 3.3, hip: 1,
    // 面ごとにスレートを葺く。列は面の中の横の位置で少しずつずれ、まっすぐな帯にならない。
    // 苔は日の当たらない北面の下の方だけ。風上の西面は雨風に晒されて色が抜けている。
    color: (x, y, z, d, maxD) => {
      const face = spireFace(x, y, tx0 - 1, ty0 - 1, tx1 + 1, ty1 + 1);
      // 稜線（二つの面の境）はどちらの面にも数えない（数えると、西の稜線だけ色が抜ける）。
      const hip = Math.abs(x - spx) === Math.abs(y - spy);
      const u = face === 'n' || face === 's' ? x : y;
      const course = Math.floor((z + Math.floor(hh(u >> 1, face.charCodeAt(0), 0, S + 8) * 2)) / 2);
      let c = pick(C.slate, u >> 1, course, S + 9);
      // 湿りの抜けない下の方ほど、黒ずんだ瓦が混じる。
      if (hh(u, course, 1, S + 9) < 0.3 - (z - tH) * 0.01) c = shade(c, 0.88);
      // 根元の雨仕舞いの縁は石なので、面ごとの色（稜線・苔・西面の色抜け）を塗らない。
      if (d < 1) return jit(C.stoneDark[0], x, y, z, 0.05);
      if (hip && d < maxD - 0.5) c = shade(C.slate[2], 0.8);
      if (!hip && face === 'n' && z < tH + 12 && vn(x, y, z, 3, S) > 0.62 + (z - tH) * 0.02) c = mix(c, C.moss[2], 0.4);
      if (!hip && face === 'w') c = mix(c, 0x8a8e90, 0.12);
      return jit(c, x, y, z, 0.05);
    },
  };
  const spi = roof(m, sp);
  spireCourses(m, sp, spi, S);
  const tipZ = spi.top(46, 20);
  // 尖塔の頂の十字（くすんだ金）
  // 頂はモデルの高さぎりぎりなので、横木は縦木の上から二つ目に置く（はみ出すと置かれずに消える）。
  const crossTop = Math.min(m.h - 1, tipZ + 5);
  m.box(46, 20, tipZ + 1, 46, 20, crossTop, C.gold);
  m.box(45, 20, crossTop - 1, 47, 20, crossTop - 1, shade(C.gold, 0.9));
  // 四隅の小尖塔
  for (const [cx, cy] of [[tx0, ty0], [tx1, ty0], [tx0, ty1], [tx1, ty1]])
    for (let z = tH + 1; z <= tH + 4; z++) m.put(cx, cy, z, z === tH + 4 ? C.stoneLight[2] : jit(C.stone[0], cx, cy, z));
  // 正面の扉口（塔の南面）
  for (let x = 43; x <= 49; x++)
    for (let z = 0; z <= 11; z++) {
      const dx = x - 46;
      const archTop = 7 + Math.sqrt(Math.max(0, 9.5 - dx * dx)) * 1.3;
      if (z > archTop + 1.2) continue;
      if (Math.abs(dx) <= 2 && z <= archTop - 0.3) {
        let c = shade(pick(C.wood, x, 3, 9), 0.62);
        if (z === 1 || z === 6) c = ironC(x, ty1, z);
        if (dx === 0) c = 0x2a221c;
        m.put(x, ty1, z, jit(c, x, ty1, z, 0.06));
      } else {
        m.put(x, ty1 + 1, z, jit(C.stoneLight[(x + z) % 3], x, ty1 + 1, z, 0.05)); // 迫り石
      }
    }
  m.put(45, ty1 + 1, 4, C.iron);
  m.put(47, ty1 + 1, 4, C.iron);
  // 階段
  m.box(42, ty1 + 2, 0, 50, ty1 + 3, 0, (x, y, z) => jit(C.stoneDark[1], x, y, z, 0.08));
  m.box(43, ty1 + 2, 1, 49, ty1 + 2, 1, (x, y, z) => jit(C.stoneDark[3], x, y, z, 0.08));
  // 扉上の壁龕と灯明
  m.box(45, ty1, 15, 47, ty1, 18, 0x2b2825);
  m.put(46, ty1, 16, C.glass);
  m.light(46.5, ty1 + 1.5, 16.5, 36);
  // 塔の細い窓
  for (const [face, x, y] of [['e', tx1, 19], ['n', 45, ty0], ['w', tx0, 18], ['e', tx1, 21]] as [Face, number, number][])
    windowAt(m, face, x, y, face === 'w' ? 21 : 18, { w: 1, h: 4, lit: false, glass: () => 0x22201e, frame: C.stoneLight[0], sill: C.stoneLight[0] });
  // 東面の控え壁
  for (const by of [ty0, ty1 - 1]) {
    m.box(tx1 + 1, by, 0, tx1 + 1, by + 1, 20, (x, y, z) => masonry(y, z, S + 5, x, y, { moss: 0.8 }));
    m.box(tx1 + 2, by, 0, tx1 + 2, by + 1, 10, (x, y, z) => masonry(y, z, S + 5, x, y, { moss: 1 }));
  }
  // 南側の古い墓石と北側の雑草
  for (const [gx, gy] of [[12, 34], [19, 36], [27, 35], [33, 37]]) {
    m.box(gx, gy, 0, gx + 2, gy, 3, (x, y, z) => (z === 3 && (x === gx || x === gx + 2) ? 0 : jit(C.stone[2], x, y, z, 0.1)));
    m.box(gx, gy + 1, 0, gx + 2, gy + 2, 0, C.soil[1]);
  }
  mossTops(m, 0.1, S + 30, 0, 0, m.w - 1, m.d - 1);
  chapelKeepsakes(m, v % 4, Math.floor(v / 4), tx0, tx1, ty0, ty1);
  return m;
}

/**
 * 祈りの場：開いたばかりの村の、木の十字架と祭壇の石。籠もれる屋根はない。
 * 石の聖堂と同じ大きさのモデルの真ん中に置く（格が上がると、同じ所に木の礼拝堂・石の聖堂が建つ）。
 */
function shrine(): VoxelModel {
  const m = new VoxelModel(56, 40, 28);
  const S = 131;
  const cx = 28, cy = 18;
  // 十字架：荒く削った丸太を立て、横木を縄で縛る。
  m.box(cx, cy, 0, cx + 1, cy + 1, 22, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.box(cx - 5, cy, 15, cx + 6, cy + 1, 16, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.box(cx - 1, cy - 1, 14, cx + 2, cy - 1, 17, C.rope);
  // 根元を固める石。
  for (const [x, y] of [[cx - 2, cy], [cx + 3, cy + 1], [cx, cy - 2], [cx + 1, cy + 3], [cx - 1, cy + 2]]) m.box(x, y, 0, x, y, 1, (xx, yy, z) => jit(C.stoneDark[(xx + yy) % 4], xx, yy, z, 0.08));
  // 祭壇の石：十字架の前（南）に据えた平たい石。上に蝋燭と、供えた麦の束。
  m.box(cx - 4, cy + 4, 0, cx + 5, cy + 7, 4, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 0.6 }));
  m.box(cx - 4, cy + 4, 4, cx + 5, cy + 7, 4, (x, y, z) => jit(C.stoneLight[(x + y) % 4], x, y, z, 0.05));
  for (const x of [cx - 3, cx + 4]) { m.put(x, cy + 5, 5, 0xd8cfb8); m.put(x, cy + 5, 6, C.emberHot); }
  m.light(cx + 0.5, cy + 5.5, 6.5, 30);
  m.box(cx, cy + 6, 5, cx + 1, cy + 6, 5, pick(C.thatch, 1, 1, S));
  // 祭壇の前に、膝をつく所の踏み固めた土。
  m.box(cx - 3, cy + 8, 0, cx + 4, cy + 10, 0, (x, y, z) => jit(C.soil[(x + y) % 4], x, y, z, 0.06));
  mossTops(m, 0.15, S + 30, 0, 0, m.w - 1, m.d - 1);
  return m;
}

/**
 * 木の礼拝堂：人が増えた村が木材で建てる、板壁と板屋根の小さな礼拝堂。東の妻に鐘を吊る小さな鐘架を載せる。
 * 石の聖堂と同じ大きさのモデルの中に、石の聖堂の身廊の内に収まるように建てる（石は木のまわりに積んで建て替える）。
 * Math.floor(v / 20) は鐘の傾き（石の聖堂と同じ。鳴っている間だけ使う）。
 */
function woodChapel(v = 0): VoxelModel {
  const tilt = CHAPEL_BELL_TILT[Math.floor(v / 20)] ?? 0;
  const m = new VoxelModel(56, 40, 40);
  const S = 141;
  const x0 = 14, x1 = 42, y0 = 13, y1 = 27, fz = 1, wallH = 13;
  // 束石の上の床
  m.box(x0, y0, 0, x1, y1, 0, (x, y, z) => jit(C.stoneDark[(x * 3 + y) % 4], x, y, z, 0.08));
  m.box(x0, y0, fz, x1, y1, fz, (x, y, z) => woodC(x, y, z, C.timber));
  walls(m, x0, y0, x1, y1, fz + 1, wallH, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len || z === fz + 1 || z === wallH) return timberC(x, y, z);
    if (u % 7 === 0) return timberC(x, y, z);
    return boards(u, z, S, x, y, C.woodGrey);
  });
  const rs: RoofSpec = { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2, z0: wallH - 1, axis: 'x', slope: 1.1, color: roofColor('shingle', S, 0.6) };
  const ri = roof(m, rs);
  gables(m, rs, ri, x0, y0, x1, y1, wallH + 1, (u, z, x, y) => boards(u, z, S + 3, x, y, C.woodGrey), 1);
  // 西の棟の木の十字
  const wt = ri.top(x0 - 2, 20);
  m.box(x0 - 2, 20, wt + 1, x0 - 2, 20, wt + 5, C.timber[2]);
  m.box(x0 - 2, 19, wt + 4, x0 - 2, 21, wt + 4, C.timber[2]);
  // 東の妻の鐘架：棟の上に四本の柱と小屋根、その下に鐘。
  const bx = x1 - 3, by = 20, bz = ri.top(bx, by) + 1;
  for (const [px, py] of [[bx - 2, by - 2], [bx + 2, by - 2], [bx - 2, by + 2], [bx + 2, by + 2]]) m.box(px, py, bz - 2, px, py, bz + 8, (x, y, z) => timberC(x, y, z));
  m.box(bx - 2, by, bz + 8, bx + 2, by, bz + 8, C.timber[0]);
  const bs: RoofSpec = { x0: bx - 3, y0: by - 3, x1: bx + 3, y1: by + 3, z0: bz + 9, axis: 'y', slope: 1, thick: 2, color: roofColor('shingle', S + 5, 0.4) };
  roof(m, bs);
  {
    const px = bx, pz = bz + 7.5, c = Math.cos(tilt), sn = Math.sin(tilt);
    for (let z = bz + 2; z <= bz + 8; z++)
      for (let y = by - 2; y <= by + 2; y++)
        for (let x = bx - 2; x <= bx + 2; x++) {
          const dx = x - px, dz = z - pz;
          const lx = dx * c + dz * sn, lz = -dx * sn + dz * c;
          const d = -lz - 0.5;
          if (d < 0 || d > 4.5) continue;
          const r = d < 1 ? 0.8 : 1 + 0.9 * ((d - 1) / 3.5);
          if (Math.hypot(lx, y - by) > r + 0.35) continue;
          m.put(x, y, z, d >= 4 ? shade(C.bronze, 0.72) : jit(C.bronze, x, y, z, 0.1));
        }
  }
  // 南面の戸口（真ん中）と、戸口の上の灯明
  const dx0 = 27, dx1 = 29;
  for (let x = dx0; x <= dx1; x++)
    for (let z = fz + 1; z <= fz + 8; z++) {
      let c = shade(pick(C.wood, x, 0, S), 0.7);
      if (z === fz + 2 || z === fz + 7) c = ironC(x, y1, z);
      m.put(x, y1, z, jit(c, x, y1, z, 0.05));
    }
  m.box(dx0 - 1, y1, fz + 1, dx0 - 1, y1, fz + 9, C.timber[0]);
  m.box(dx1 + 1, y1, fz + 1, dx1 + 1, y1, fz + 9, C.timber[0]);
  m.box(dx0 - 1, y1, fz + 9, dx1 + 1, y1, fz + 9, C.timber[0]);
  m.put(28, y1 + 1, fz + 10, C.glass);
  m.light(28.5, y1 + 1.5, fz + 10.5, 34);
  m.box(dx0 - 1, y1 + 1, 0, dx1 + 1, y1 + 2, 0, (x, y, z) => woodC(x, y, z, C.timber));
  // 鎧戸の小窓
  for (const x of [18, 36]) windowAt(m, 's', x, y1, fz + 5, { w: 2, h: 3, shutter: true });
  for (const x of [20, 34]) windowAt(m, 'n', x, y0, fz + 5, { w: 2, h: 3, shutter: true, lit: false });
  mossTops(m, 0.08, S + 30, 0, 0, m.w - 1, m.d - 1);
  return m;
}

/** 荷車：開拓者が引いてきた、食料の袋と樽を積んだ荷車（倉庫か礼拝堂が建つまでの食料の置き場）。 */
function handcart(): VoxelModel {
  const m = new VoxelModel(28, 16, 12);
  const S = 151;
  // 車輪（南北に一つずつ）
  for (const y of [2, 13])
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const x = Math.round(12 + Math.cos(a) * 3.5), z = Math.round(3.5 + Math.sin(a) * 3.5);
      if (z >= 0) m.put(x, y, z, z <= 1 ? C.iron : timberC(x, y, z));
    }
  for (const y of [2, 13]) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI; m.beam([12 - Math.cos(a) * 3, y, 3.5 - Math.sin(a) * 3], [12 + Math.cos(a) * 3, y, 3.5 + Math.sin(a) * 3], 0.3, C.timber[1]); }
  // 荷台と側板
  m.box(4, 3, 4, 20, 12, 4, (x, y, z) => boards(x, z, S, x, y, C.wood));
  for (const y of [3, 12]) m.box(4, y, 5, 20, y, 6, (x, yy, z) => boards(x, z, S + 1, x, yy, C.woodGrey));
  // 轅（西へ延ばし、地面に下ろしてある）
  m.beam([4, 5, 4], [0, 5, 1], 0.5, C.timber[0]);
  m.beam([4, 10, 4], [0, 10, 1], 0.5, C.timber[0]);
  // 積み荷：麦の袋・樽・覆いの布
  barrel(m, 17, 6, 5, 4, 1.6);
  barrel(m, 17, 9.5, 5, 4, 1.6);
  sack(m, 8, 6, 5);
  sack(m, 11, 9, 5);
  sack(m, 7, 9, 5);
  m.box(6, 5, 7, 12, 10, 7, (x, y, z) => (hh(x, y, z, S) < 0.3 ? 0 : jit(0x7a7060, x, y, z, 0.06)));
  // 荷台の脇に下ろした袋
  sack(m, 24, 7, 0);
  return m;
}

/**
 * 聖堂に積もる物。鐘で越えた夜の祈りの帯（鐘楼の開口の下に垂らす白い布）と、鎮まった祭壇の数だけの灯（鉄の腕に吊った角灯）。
 * 聖堂の形そのものは変えず、外側に足すだけにする（様式・頂の形は第7段階で作るため）。
 */
function chapelKeepsakes(m: VoxelModel, ribbons: number, lamps: number, tx0: number, tx1: number, ty0: number, ty1: number): void {
  // 祈りの帯：段ごとに、南面の開口の下へ一本ずつ、三段目は東面にも。
  const cloth = (i: number, k: number) => shade(i % 2 ? 0xe2d8c0 : 0xd6ccb2, 1 - k * 0.025);
  const strips: [number, number, 'y' | 'x'][] = [];
  if (ribbons >= 1) strips.push([tx0 + 3, ty1 + 1, 'y']);
  if (ribbons >= 2) strips.push([tx0 + 8, ty1 + 1, 'y']);
  if (ribbons >= 3) strips.push([tx1 + 1, ty0 + 3, 'x'], [tx1 + 1, ty0 + 8, 'x']);
  strips.forEach(([x, y], i) => {
    const len = 6 + (i % 2);
    for (let k = 0; k < len; k++) {
      const sway = k >= len - 2 ? (i % 2 ? 1 : -1) : 0; // 裾だけ風に揺れる
      const px = strips[i][2] === 'y' ? x + sway : x;
      const py = strips[i][2] === 'x' ? y + sway : y;
      m.put(px, py, 22 - k, cloth(i, k));
    }
    m.put(x, y, 23, 0x8a7c62); // 結び目（アーチの台に結ぶ）
  });
  // 灯：塔の扉の両脇、それから身廊の控え壁に。鉄の腕から吊り、夜に灯る。
  for (let i = 0; i < Math.min(lamps, CHAPEL_LAMPS.length); i++) {
    const [x, y] = CHAPEL_LAMPS[i];
    m.put(x, y - 1, 12, C.iron); // 腕
    m.put(x, y, 12, C.iron);
    m.box(x, y, 8, x, y, 11, (_xx, _yy, z) => (z === 8 || z === 11 ? C.iron : 0xffc860));
    m.light(x + 0.5, y + 0.5, 9.5, 30);
  }
}

// ---------------------------------------------------------------------------
// 食料庫（高床の穀物倉）
// ---------------------------------------------------------------------------

/**
 * 倉庫の板屋根の色。棟は東西に通り、戸口は南、荷揚げの滑車は東の妻にある。揺らぎはどれもこの倉庫の事情から付ける。
 * - 南の斜面：日を受けて板が灰色に焼ける。北の斜面は乾かず、軒に近いほど苔が付く。棟を覆う板はどちらにも数えない。
 * - 東の妻のけらば：荷を吊り上げる綱が擦れ、荷が当たって、滑車の下の板が黒ずむ（hoist は荷揚げ口の y の範囲）。
 * - 北の軒：ずり下がった板（shingleRoof の slipLo）の隣の数枚は、差し替えた新しい板。
 * 形は変えず、色だけを塗る（板屋根は焼く時に斜面へ削るので、モデルの形を足し引きすると削る形とぶつかる）。
 */
function storehouseRoof(m: VoxelModel, r: RoofSpec, info: RoofInfo, s: number, hoist: [number, number]): void {
  const slipLo = m.shingleRoof?.slipLo;
  const ridgeY = (r.y0 + r.y1) / 2;
  // ずり下がるのは軒寄りの数段（焼く時に三段目から下をずらす）。差し替えた板もその段に置く。
  const eaveRows = 3;
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++)
      for (let k = 0; k < info.thick; k++) {
        const z = info.top(x, y) - k, c = m.get(x, y, z);
        if (!c || matOf(c) !== MAT.shingle) continue;
        const old = c & 0xffffff;
        let col = old;
        const eave = Math.abs(y - ridgeY) / (ridgeY - r.y0);
        const cap = Math.abs(y - ridgeY) <= 0.5;
        if (cap) { /* 棟を覆う板は南北で揃える */ }
        else if (y > ridgeY) col = mix(col, 0x77746c, 0.12 + 0.18 * hh(x >> 1, y, 1, s));
        else if (eave > 0.45 && vn(x, y, 0, 2.5, s + 9) > 0.9 - 0.3 * eave) col = mix(col, pick(C.moss, x, y, z), 0.3);
        if (x >= r.x1 - 1 && y >= hoist[0] - 2 && y <= hoist[1] + 2) col = shade(col, 0.72 + 0.1 * hh(x, y, 2, s));
        if (slipLo && x >= slipLo[0] - 3 && x < slipLo[0] && y < r.y0 + eaveRows && hh(x, y, 3, s) < 0.7) col = shade(0x63503d, 0.94 + 0.12 * hh(x, 0, 4, s));
        if (col !== old) m.put(x, y, z, withMat(jit(col, x, y, z, 0.03, s), MAT.shingle));
      }
}

function storehouse(): VoxelModel {
  const m = new VoxelModel(32, 24, 24);
  const S = 201;
  const x0 = 4, x1 = 27, y0 = 4, y1 = 17, fz = 3, wallH = 13;
  // 束石（きのこ形の石）
  for (let x = x0; x <= x1; x += 5.75)
    for (const y of [y0, (y0 + y1) / 2, y1]) {
      const cx = Math.round(x), cy = Math.round(y);
      m.box(cx, cy, 0, cx, cy, 1, (xx, yy, z) => jit(C.stone[1], xx, yy, z));
      m.box(cx - 1, cy - 1, 2, cx + 1, cy + 1, 2, (xx, yy, z) => jit(C.stoneLight[0], xx, yy, z, 0.08));
    }
  // 床
  m.box(x0, y0, fz, x1, y1, fz, (x, y, z) => woodC(x, y, z, C.timber));
  walls(m, x0, y0, x1, y1, fz + 1, wallH, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len || z === fz + 1 || z === wallH) return timberC(x, y, z);
    if (u % 6 === 0) return timberC(x, y, z);
    return boards(u, z, S, x, y, C.woodGrey);
  });
  const rs: RoofSpec = { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2, z0: wallH - 1, axis: 'x', slope: 0.9, color: roofColor('shingle', S, 0) };
  const ri = roof(m, rs);
  // 北の斜面は乾かずに傷んで、軒寄りの数枚がずり下がる。日の当たる南の斜面はずれない。
  m.shingleRoof = fineShingleRoof(rs, ri, [19, 23], [0, 0], 5);
  const hoist: [number, number] = [9, 12];
  storehouseRoof(m, rs, ri, S, hoist);
  gables(m, rs, ri, x0, y0, x1, y1, wallH + 1, (u, z, x, y) => boards(u, z, S + 3, x, y, C.woodGrey), 1);
  // 両開きの扉
  for (let x = 13; x <= 18; x++)
    for (let z = fz + 1; z <= fz + 7; z++) {
      let c = shade(pick(C.wood, x, 0, S), 0.75);
      if (z === fz + 2 || z === fz + 6) c = ironC(x, y1, z);
      if (x === 15 || x === 16) c = shade(c, 0.8);
      if (z === fz + 3 && x - 13 === z - fz - 3) c = C.timber[0];
      m.put(x, y1, z, jit(c, x, y1, z, 0.05));
    }
  m.box(12, y1, fz + 1, 12, y1, fz + 8, C.timber[0]);
  m.box(19, y1, fz + 1, 19, y1, fz + 8, C.timber[0]);
  m.box(12, y1, fz + 8, 19, y1, fz + 8, C.timber[0]);
  m.put(15, y1 + 1, fz + 4, C.iron);
  m.put(16, y1 + 1, fz + 4, C.iron);
  // 階段
  for (let i = 0; i < 3; i++) m.box(13, y1 + 1 + i, 0, 18, y1 + 1 + i, fz - 1 - i, (x, y, z) => (z === fz - 1 - i ? woodC(x, y, z) : x === 13 || x === 18 ? C.timber[1] : 0));
  // 妻の荷揚げ口と滑車の腕
  for (const [x, dir] of [[x0, -1], [x1, 1]] as const) {
    // 屋根の一番下の層より下に収める（屋根の板に食い込むと、斜面に削った板の上に戸の色が出る）。
    for (let y = hoist[0]; y <= hoist[1]; y++) for (let z = 14; z <= 16; z++) m.put(x, y, z, y === hoist[0] || y === hoist[1] || z === 16 ? C.timber[0] : shade(C.wood[3], 0.7));
    if (dir === 1) {
      // 腕は棟木を軒の下から妻の外へ延ばした物。屋根の表に出すと、斜面に削った板より角が立ったり、浮いて透けたりする。
      m.box(x + 1, 10, 18, x + 3, 11, 18, C.timber[1]);
      m.box(x + 3, 10, 13, x + 3, 10, 17, C.rope);
      m.box(x + 3, 10, 12, x + 3, 10, 12, C.iron);
    }
  }
  m.light(x1 + 1.5, 10.5, 15.5, 32);
  // 小窓（明かり）
  windowAt(m, 's', 7, y1, fz + 4, { w: 2, h: 2, shutter: true });
  windowAt(m, 'n', 20, y0, fz + 4, { w: 2, h: 2, shutter: true, lit: false });
  windowAt(m, 'n', 8, y0, fz + 4, { w: 2, h: 2, shutter: true, lit: false });
  // 樽・木箱・麻袋
  barrel(m, 6, 20, 0, 4, 1.6);
  barrel(m, 9, 21, 0, 4, 1.6);
  barrel(m, 7.5, 20.5, 4, 3, 1.3);
  crate(m, 21, 19, 0, 3, 3, 3);
  crate(m, 24, 20, 0, 3, 3, 3, 1);
  crate(m, 22, 19, 3, 2, 2, 2, 2);
  sack(m, 11, 22, 0);
  sack(m, 20, 22, 0);
  sack(m, 27, 22, 0);
  // 北側に薪と荷車の車輪
  woodpile(m, 8, 0, 14, 2, 3, 'x');
  m.ell(25, 1, 2.5, 2.4, 0.4, 2.4, (x, y, z) => (Math.hypot(x - 25, z - 2.5) < 1 ? C.timber[0] : woodC(x, y, z)));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 4;
    m.beam([25 - Math.cos(a) * 2, 1, 2.5 - Math.sin(a) * 2], [25 + Math.cos(a) * 2, 1, 2.5 + Math.sin(a) * 2], 0.4, C.timber[1]);
  }
  for (let x = 23; x <= 27; x++) for (let z = 0; z <= 5; z++) if (Math.abs(Math.hypot(x - 25, z - 2.5) - 2.2) > 0.7 && Math.hypot(x - 25, z - 2.5) > 1 && Math.abs(x - 25) > 0 && z !== 2 && z !== 3) m.put(x, 1, z, 0);
  return m;
}

// ---------------------------------------------------------------------------
// 井戸
// ---------------------------------------------------------------------------

function well(): VoxelModel {
  const m = new VoxelModel(12, 12, 17);
  const cx = 5.5, cy = 5.5;
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 12; x++) {
      const r = Math.hypot(x - cx, y - cy);
      if (r <= 4.9 && r > 3.2)
        for (let z = 0; z <= 4; z++) {
          const a = Math.round(Math.atan2(y - cy, x - cx) * 5);
          let c = masonry(a * 2, z, 301, x, y, { moss: 0.9 });
          if (z === 4) c = jit(C.stone[(a + 9) % 6], x, y, z, 0.05);
          m.put(x, y, z, c);
        }
      else if (r <= 3.2) {
        m.put(x, y, 0, C.water);
        m.put(x, y, 1, r > 2.4 ? 0x2a2c2a : C.water);
      }
    }
  // 柱と梁
  for (const x of [1, 10]) {
    m.box(x, 5, 0, x, 6, 12, (xx, yy, z) => timberC(xx, yy, z));
    m.beam([x, 5.5, 8], [x === 1 ? 2.5 : 8.5, 5.5, 11], 0.5, C.timber[1]);
  }
  // 巻き上げ胴
  m.box(2, 5, 9, 9, 6, 10, (x) => (x === 2 || x === 9 ? C.timber[0] : (x % 2 ? C.rope : shade(C.rope, 0.85))));
  m.box(11, 6, 9, 11, 6, 9, C.iron);
  m.box(11, 6, 8, 11, 8, 8, C.iron);
  m.box(11, 8, 7, 11, 8, 8, C.timber[0]);
  // 縄と桶
  m.box(5, 6, 5, 5, 6, 8, C.rope);
  m.box(4, 6, 3, 6, 7, 4, (x, y, z) => (z === 3 ? shade(C.wood[3], 0.7) : x === 5 && y === 6 ? 0 : woodC(x, y, z)));
  m.box(4, 6, 5, 6, 6, 5, C.iron);
  // 小屋根（焼く時に斜面へ削る板屋根）。下の水で湿る北の軒寄りにだけ苔が付く（屋根が小さく、板がずり下がる三段目まではない）。
  const rs: RoofSpec = { x0: 0, y0: 2, x1: 11, y1: 9, z0: 12, axis: 'x', slope: 1, color: roofColor('shingle', 302, 0) };
  const ri = roof(m, rs);
  m.shingleRoof = fineShingleRoof(rs, ri, [0, 0], [0, 0], 13);
  const ridgeY = (rs.y0 + rs.y1 + 1) / 2;
  for (let y = rs.y0; y < ridgeY - 1; y++)
    for (let x = rs.x0; x <= rs.x1; x++)
      if (vn(x, y, 0, 2.5, 303) > 0.45 + 0.12 * (y - rs.y0))
        for (let k = 0; k < ri.thick; k++) {
          const z = ri.top(x, y) - k, c = m.get(x, y, z);
          if (c && matOf(c) === MAT.shingle) m.put(x, y, z, withMat(mix(c & 0xffffff, pick(C.moss, x, y, z), 0.45), MAT.shingle));
        }
  // 柱は屋根の板の二層の下で止める（板の層まで上げると、斜面に削った板より角が立って覗く。妻壁の under と同じ）。
  for (const x of [1, 10]) m.box(x, 5, 12, x, 6, Math.min(ri.top(x, 5), ri.top(x, 6)) - ri.thick, C.timber[0]);
  // 縁石に置かれた手桶
  m.box(9, 9, 5, 9, 9, 5, C.wood[0]);
  return m;
}

// ---------------------------------------------------------------------------
// 畑
// ---------------------------------------------------------------------------

function farm(v: number): VoxelModel {
  const m = new VoxelModel(40, 32, 5);
  const S = 401 + v;
  const fx0 = 2, fx1 = 37, fy0 = 2, fy1 = 29;
  const winter = v === 4;
  // 畝は牛に鋤を引かせて立てるので、まっすぐには通らない。東西に進むうちにゆっくり一つ南北へずれる（溝ごとに違う）。
  // 東西の端は鋤を回す枕地で、畝が途切れて平らな土になる。南の入り口から入る人の歩く所は、踏み固められて畝が崩れる。
  // 畑の作り（畝・枕地・踏み跡・地味）は、作物が育っても変わらないので、育ちの段によらない種で決める。
  const L = 401;
  // 溝 k は y = fy0 + 3k + ずれ。ずれ（-1..1）は溝ごとに、東西へゆっくり変わる（隣の溝とは少なくとも一行の畝で分かれる）。
  const rawDrift = (x: number, k: number): number => Math.floor(vn(x, k * 5, 0, 16, L + 11) * 2.999) - 1;
  // 北の溝が南へずれた所では、すぐ南の溝は北へずれない（間が一行しかないと畝が消え、溝が二行続く）。
  const drift = (x: number, k: number): number => {
    const d = rawDrift(x, k);
    return d === -1 && k > 0 && rawDrift(x, k - 1) === 1 ? 0 : d;
  };
  const furrowAt = (x: number, y: number): number => {
    for (let k = Math.floor((y - fy0 - 1) / 3); k <= Math.floor((y - fy0 + 1) / 3); k++)
      if (k >= 0 && y === fy0 + 3 * k + drift(x, k)) return k;
    return -1;
  };
  const headland = (x: number): boolean => x < fx0 + 2 + (hh(0, 0, 4, L) < 0.5 ? 1 : 0) || x > fx1 - 2;
  const trodden = (x: number, y: number): boolean => Math.abs(x - 19.5 - (fy1 - y) * 0.15) < 1.6 && y > fy1 - 6 + hh(x, 0, 5, L) * 2;
  // 地味の肥えた所ほどよく育ち、垣の際は日陰と根の取り合いで育ちが悪い（0..1）。
  const grow = (x: number, y: number): number => {
    const edge = Math.min(x - fx0, fx1 - x, y - fy0, fy1 - y);
    return Math.max(0, Math.min(1, vn(x, y, 0, 7, L + 13) * 1.3 - 0.1 - (edge < 2 ? 0.35 : 0)));
  };
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const inField = x >= fx0 && x <= fx1 && y >= fy0 && y <= fy1;
      const n = vn(x, y, 0, 6, S);
      const flat = inField && (headland(x) || trodden(x, y));
      const ridge = inField && !flat && furrowAt(x, y) < 0;
      let c: number;
      if (!inField) c = mix(pick(C.soil, x, y, S), 0x3f432f, 0.45);
      else if (winter) {
        c = mix(pick([0x4a443c, 0x504941, 0x46403a], x, y, S), 0x6d6c68, n > 0.6 ? (n - 0.6) * 2.2 : 0);
      } else {
        c = pick(v === 0 ? [0x3a2f25, 0x3f3329, 0x352b22] : C.soil, x, y, S);
        if (flat) c = mix(c, 0x55493a, trodden(x, y) ? 0.35 : 0.15); // 踏まれて締まった土
        else if (!ridge) c = shade(c, 0.78);
      }
      m.put(x, y, 0, jit(c, x, y, 0, 0.07));
      if (!inField) continue;
      if (ridge && (!winter || hh(x, y, 1, S) < 0.4)) {
        let rc = winter ? mix(0x4e4740, 0x6f6e6a, n > 0.55 ? 0.6 : 0.1) : pick(v === 0 ? [0x44372b, 0x4a3c2f, 0x3e3228] : C.soil, x, y, S + 1);
        if (!winter && hh(x, y, 2, S) < 0.08) rc = shade(rc, 1.25); // 土くれ
        m.put(x, y, 1, jit(rc, x, y, 1, 0.06));
      }
      if (!ridge) continue;
      const r = hh(x, y, 3, S), g = grow(x, y);
      // 芽：溝のすぐ南の畝の肩に筋蒔きし、畝ごとに蒔き始めがずれる。地味の痩せた所ほど芽が出ない。
      const sown = furrowAt(x, y - 1);
      if (v === 1 && sown >= 0 && (x + Math.floor(hh(sown, 0, 6, L) * 3)) % 3 === 0 && r < 0.3 + 0.6 * g) m.put(x, y, 2, jit(r < 0.4 ? 0x4b5532 : 0x535c36, x, y, 2, 0.08));
      if (v === 2) {
        if (r < 0.35 + 0.55 * g) m.put(x, y, 2, jit(pick([0x45532d, 0x4d5b32, 0x3f4a2a], x, y, S), x, y, 2, 0.06));
        if (r < 0.5 * g) m.put(x, y, 3, jit(pick([0x52603a, 0x59643c], x, y, S), x, y, 3, 0.06));
      }
      if (v === 3) {
        const lodged = vn(x, y, 0, 4, S + 5) > 0.72; // 倒れた穂
        const top = lodged ? 2 : r < 0.5 - 0.4 * g ? 3 : 4;
        for (let z = 2; z <= top; z++) {
          const c = z === top ? pick([0x93804a, 0x8c7844, 0x9a854e], x, y, S) : pick([0x6f603a, 0x77663c, 0x655736], x, y, z);
          m.put(x, y, z, jit(c, x, y, z, 0.06));
        }
      }
      if (winter && r < 0.12) m.put(x, y, 2, jit(0x5c5340, x, y, 2, 0.1)); // 刈り株
    }
  if (v === 3) {
    // 溝にも少し穂を倒して隙間を埋める
    for (let y = fy0; y <= fy1; y++)
      for (let x = fx0; x <= fx1; x++) {
        if (m.get(x, y, 1) || headland(x) || trodden(x, y)) continue;
        if (hh(x, y, 9, S) < 0.5) m.put(x, y, 1, jit(0x75653c, x, y, 1, 0.08));
      }
  }
  if (v === 4) {
    // 枯れ草
    for (let i = 0; i < 30; i++) {
      const x = 1 + Math.floor(hh(i, 0, S) * 38), y = 1 + Math.floor(hh(i, 1, S) * 30);
      m.put(x, y, 1, jit(0x6a5f48, x, y, 1, 0.1));
    }
  }
  // 編み垣（南に入り口）
  for (let x = 0; x < m.w; x++)
    for (const y of [0, m.d - 1]) {
      if (y === m.d - 1 && x >= 17 && x <= 22) continue;
      fenceCell(m, x, y, x % 5 === 0, x, S);
    }
  for (let y = 1; y < m.d - 1; y++) for (const x of [0, m.w - 1]) fenceCell(m, x, y, y % 5 === 0, y, S);
  // 入り口の杭
  m.box(16, m.d - 1, 0, 16, m.d - 1, 3, C.timber[0]);
  m.box(23, m.d - 1, 0, 23, m.d - 1, 3, C.timber[0]);
  return m;
}

/** 低い編み垣の1マス。 */
function fenceCell(m: VoxelModel, x: number, y: number, post: boolean, u: number, s: number): void {
  if (post) {
    m.box(x, y, 1, x, y, 3, (xx, yy, z) => timberC(xx, yy, z));
    return;
  }
  if (hh(x, y, 0, s + 50) < 0.06) return; // 抜けた所
  for (let z = 1; z <= 2; z++) {
    const c = (u + z) % 2 === 0 ? 0x5e5240 : 0x4f4434;
    m.put(x, y, z, jit(c, x, y, z, 0.08));
  }
}

// ---------------------------------------------------------------------------
// 柵・石壁・門
// ---------------------------------------------------------------------------

function stake(m: VoxelModel, cx: number, cy: number, top: number, r: number, s: number): void {
  const tone = shade(pick(C.wood, s, 0, 7), s % 2 ? 0.86 : 1.06);
  m.cyl(cx, cy, 0, top - 2, r, (x, y, z) => {
    let c = jit(mix(tone, pick(C.bark, x, y, z), 0.35), x, y, z, 0.07, s);
    if (Math.abs(x - cx) > 0.8) c = shade(c, 0.72); // 丸太の境目
    if (z < 2) c = mix(c, C.soil[0], 0.45);
    if (hh(x, y, z, s) < 0.05) c = shade(c, 0.7);
    return c;
  });
  // 尖った先端（削った白っぽい木肌）
  m.cyl(cx, cy, top - 1, top - 1, r * 0.6, (x, y, z) => jit(0x6f5f4a, x, y, z, 0.06));
  m.put(Math.round(cx), Math.round(cy), top, 0x766652);
}

/**
 * 夜に破られた所を、住民が急ごしらえで塞いだ山：横倒しの荷車・木箱・樽・薪の束・立てかけた戸板。
 * x0〜x1 の幅、奥行き 0〜d-1、z0 から積む。
 */
function barricade(m: VoxelModel, x0: number, x1: number, d: number, z0: number, s: number): void {
  const w = x1 - x0 + 1;
  // 家から引き出した物なので、柵の丸太より明るい、使い込んだ板の色。
  const plank = (x: number, y: number, z: number) => jit(pick([0x8a7556, 0x7d6a4e, 0x957f5e], x >> 1, z, s), x, y, z, 0.07, s);
  // 横倒しの荷車：板の箱を横に寝かせ、片側に車輪。
  const cx0 = x0 + Math.floor(w * 0.18), cx1 = cx0 + Math.floor(w * 0.45);
  m.box(cx0, 0, z0, cx1, d - 1, z0 + 5, (x, y, z) => {
    const rim = z === z0 || z === z0 + 5 || x === cx0 || x === cx1;
    return rim ? woodC(x, y, z, C.timber) : plank(x, y, z);
  });
  const wx = cx0 + 2, wz = z0 + 6;
  for (let a = 0; a < 24; a++) {
    const t = (a / 24) * Math.PI * 2;
    m.put(Math.round(wx + Math.cos(t) * 2.5), 0, Math.round(wz + Math.sin(t) * 2.5), ironC(a, 0, wz));
  }
  for (let k = -2; k <= 2; k++) { m.put(wx + k, 0, wz, plank(wx + k, 0, wz)); m.put(wx, 0, wz + k, plank(wx, 0, wz + k)); }
  // 木箱と樽を荷車の脇へ。
  crate(m, cx1 + 1, 0, z0, 4, Math.min(3, d), 4, s);
  crate(m, cx1 + 2, 0, z0 + 4, 3, Math.min(3, d), 3, s + 1);
  if (x1 - (cx1 + 6) >= 2) barrel(m, cx1 + 7, Math.min(1.5, d / 2), z0, 5, 1.4);
  // 薪の束を手前の端に。
  woodpile(m, x0, 0, Math.max(2, cx0 - x0), Math.min(2, d), 3, 'x', z0);
  // 麻袋を荷車の上に。
  for (const [x, z] of [[cx0 + 4, z0 + 6], [cx0 + 6, z0 + 6], [cx0 + 5, z0 + 7]]) m.box(x, 0, z, x + 1, Math.min(2, d - 1), z, (xx, y, zz) => jit(0xb3a07c, xx, y, zz, 0.06, s));
  // 立てかけた戸板（荷車に寄りかかる。黒い鉄の帯）。
  for (let z = 0; z < 10; z++) {
    const x = x1 - 1 - Math.floor(z / 3);
    for (const xx of [x, x - 1, x - 2, x - 3]) if (xx >= x0) m.put(xx, d - 1, z0 + z, z === 2 || z === 7 ? ironC(xx, d - 1, z) : plank(xx, d - 1, z0 + z));
  }
}

/**
 * 柵。v = 1 は破られて建て直した継ぎはぎ（新しい白っぽい杭と、縛り直した縄）。v = 2 は破れ目を急ごしらえで塞いだ山。
 * v = 3 は冬の付け柵：凍った水に打ち込んだ細い杭に、横木を二段縄で縛り、筋交いを渡しただけの軽い柵。
 */
function palisade(v = 0): VoxelModel {
  if (v === 3) return iceFence();
  const m = new VoxelModel(32, 4, 15);
  const S = 501;
  for (let i = 0; i < 16; i++) {
    const cx = 0.75 + i * 2;
    // 塞いだ山の所は、折れた杭の根元だけが残る。
    if (v === 2 && i >= 4 && i <= 11) { stake(m, cx, 1.5, 1 + Math.floor(hh(i, 1, S) * 3), 1.15, i + S); continue; }
    const top = (v === 2 && (i === 3 || i === 12) ? 7 : 11) + Math.floor(hh(i, 0, S) * 3);
    stake(m, cx, 1.5, top, 1.15, i + S);
  }
  if (v === 2) {
    barricade(m, 8, 23, 4, 1, S + 7);
    for (const z of [3, 9]) {
      m.box(0, 3, z, 7, 3, z, (x, y, zz) => woodC(x, y, zz, C.timber));
      m.box(24, 3, z, 31, 3, z, (x, y, zz) => woodC(x, y, zz, C.timber));
    }
    return m;
  }
  // 内側の横木と縄
  for (const z of [3, 9]) {
    m.box(0, 3, z, 31, 3, z, (x, y, zz) => woodC(x, y, zz, C.timber));
    for (let x = 1; x < 32; x += 4) m.put(x, 3, z + 1, shade(C.rope, 0.75));
  }
  // 外側には縄の縛り
  for (let x = 1; x < 32; x += 2) { m.put(x, 0, 7, shade(C.rope, 0.75)); m.put(x, 0, 8, shade(C.rope, 0.65)); }
  if (v === 1) {
    // 継ぎはぎ：真ん中の数本を、皮を剥いだばかりの白っぽい杭に替え、縄を縛り直す。
    for (const i of [6, 7, 9]) {
      const cx = 0.75 + i * 2;
      const t = 10 + (i % 2);
      m.cyl(cx, 1.5, 0, 14, 1.3, () => 0);
      m.cyl(cx, 1.5, 0, t - 2, 1.15, (x, y, z) => jit(z < 2 ? mix(0x9a8466, C.soil[0], 0.4) : 0x9a8466, x, y, z, 0.06, i));
      m.cyl(cx, 1.5, t - 1, t - 1, 0.7, (x, y, z) => jit(0xb09a7a, x, y, z, 0.05));
    }
    for (let x = 11; x <= 20; x++) { m.put(x, 0, 6, 0xb8a47a); m.put(x, 0, 10, 0xb8a47a); }
  }
  return m;
}

/** 冬の付け柵（柵の v = 3）。丸太の柵より低く隙間が多く、冬の間だけの物と見て分かる。 */
function iceFence(): VoxelModel {
  const m = new VoxelModel(32, 4, 15);
  const S = 521;
  // 細い杭：間を空けて、少しずつ傾きと高さを違える。根元は氷に埋まって白っぽい。
  const posts = [1, 6.5, 12, 17.5, 23, 28.5, 31];
  posts.forEach((px, i) => {
    const top = 9 + Math.floor(hh(i, 0, S) * 3);
    m.cyl(Math.min(31, px), 2, 0, top, 0.8, (x, y, z) => {
      const c = jit(mix(pick(C.wood, x, y, z), pick(C.bark, x, y, z), 0.5), x, y, z, 0.08, S + i);
      return z < 1 ? mix(c, 0xb8c4c8, 0.5) : c;
    });
  });
  // 横木：二段。細い枝を縄で縛った物なので、少したわむ。
  for (const z0 of [3, 7]) {
    for (let x = 0; x < 32; x++) {
      const sag = Math.round(Math.sin((x / 5.5) * Math.PI) * 0.4);
      m.put(x, 2, z0 - Math.abs(sag), woodC(x, 2, z0, C.timber));
    }
    for (const px of posts) m.put(Math.min(31, Math.round(px)), 1, z0 + 1, shade(C.rope, 0.75));
  }
  // 筋交い：杭の間に一本おきに斜めの枝。
  for (let i = 0; i + 1 < posts.length; i += 2) {
    const a = posts[i], b = Math.min(31, posts[i + 1]);
    for (let t = 0; t <= 1; t += 0.1) m.put(Math.round(a + (b - a) * t), 2, Math.round(2 + 6 * t), woodC(a, 2, 2, C.timber));
  }
  return m;
}

/**
 * 門の型を、奥（+y。集落の内側）へ off だけ深くしたコピーにする（開いた戸が内側へ張り出すため）。
 * 足元の基準点（中心）は変わらないよう、手前にも同じだけ空きを足す。
 */
function deepen(src: VoxelModel, off: number): VoxelModel {
  const m = new VoxelModel(src.w, src.d + off * 2, src.h);
  for (let z = 0; z < src.h; z++)
    for (let y = 0; y < src.d; y++)
      for (let x = 0; x < src.w; x++) {
        const v = src.vox[src.idx(x, y, z)];
        if (v) m.vox[m.idx(x, y + off, z)] = v;
      }
  for (const l of src.lights) m.light(l.x, l.y + off, l.z, l.radius);
  return m;
}

/**
 * 開いた戸の一枚。蝶番 (hx, hy) から、閉じた時は x の向き dir に伸び、angle だけ内側（+y）へ振れる。
 * top(t) は蝶番から t 離れた所の戸の高さ。color(t, z) は色。
 */
function swungLeaf(m: VoxelModel, hx: number, hy: number, dir: 1 | -1, angle: number, len: number, top: (t: number) => number, color: (t: number, z: number) => number): void {
  const ux = dir * Math.cos(angle), uy = Math.sin(angle);
  // 戸の厚み 2 の向き（外側へ）。
  const nx = dir * uy, ny = -dir * ux;
  for (let t = 0; t <= len; t += 0.5) {
    const px = hx + ux * t, py = hy + uy * t;
    const zt = top(t);
    for (let z = 0; z <= zt; z++) {
      const c = color(t, z);
      m.put(px, py, z, c);
      m.put(px + nx * 0.9, py + ny * 0.9, z, shade(c, 0.82));
    }
  }
}

/**
 * 門の見た目：0 閉じている・1 少し開いている（夜に人を通す間）・2 開いている（昼）。
 * 3 から GATE_FRAMES 枚は開け放つ途中、続く GATE_FRAMES 枚は片戸を少し開ける途中（戸の振れの小さい順。game/gate.ts の gateLook）。
 * 戸の振れ（左・右の角度）を返す。閉じていれば null。
 */
function gateAngles(look: number, fullL: number, fullR: number, ajarR: number): [number, number] | null {
  if (look === 0) return null;
  if (look === 1) return [0.02, ajarR];
  if (look === 2) return [fullL, fullR];
  const i = look - 3;
  const f = ((i % GATE_FRAMES) + 1) / (GATE_FRAMES + 1);
  return i < GATE_FRAMES ? [Math.max(0.02, fullL * f), Math.max(0.02, fullR * f)] : [0.02, Math.max(0.02, ajarR * f)];
}

/** 柵の門の門柱の位置（モデルの端から。もう一本は反対の端から同じだけ）。描画側が、建てる前の門の区画の縄を門柱の間で切るのに使う。 */
export const GATE_POST = 5;

function palisadeGate(look: number): VoxelModel {
  let m = new VoxelModel(32, 6, 19);
  const S = 511;
  // 両端の杭（隣の柵とつながる）
  for (const [cx, top] of [[0.75, 13], [2.75, 12], [29.25, 12], [31.25, 13]] as const) stake(m, cx, 2.5, top, 1.15, Math.round(cx * 7) + S);
  // 太い門柱
  for (const cx of [GATE_POST, 32 - GATE_POST]) {
    m.box(cx - 1, 1, 0, cx + 1, 4, 16, (x, y, z) => {
      let c = jit(mix(C.timber[2], pick(C.bark, x, y, z), 0.3), x, y, z, 0.07);
      if (z < 2) c = mix(c, C.soil[0], 0.4);
      return c;
    });
    m.box(cx, 2, 17, cx, 3, 17, 0x6f5f4a);
    m.box(cx, 2, 18, cx, 2, 18, 0x766652);
  }
  // 冠木（まぐさ）
  m.box(3, 2, 15, 29, 3, 16, (x, y, z) => woodC(x, y, z, C.timber));
  m.beam([6.5, 2.5, 12], [9, 2.5, 14.5], 0.5, C.timber[1]);
  m.beam([25.5, 2.5, 12], [23, 2.5, 14.5], 0.5, C.timber[1]);
  // 門柱の松明受け（外側）
  for (const cx of [GATE_POST, 32 - GATE_POST]) { m.put(cx, 5, 11, C.iron); m.put(cx, 5, 12, C.char[0]); }
  if (look !== 0) {
    // 開いた門：板戸は内側へ振れ、閂は外してある。
    const off = 8;
    m = deepen(m, off);
    const leafC = (t: number, z: number, side: number): number => {
      const x = side < 0 ? 7 + Math.round(t) : 25 - Math.round(t);
      let c = jit(shade(pick(C.wood, x, 0, S), 0.8), x, 3, z, 0.06);
      if (z === 2 || z === 7 || z === 12) c = ironC(x, 3, z);
      return c;
    };
    const [aL, aR] = gateAngles(look, Math.PI * 0.44, Math.PI * 0.46, 0.62)!;
    swungLeaf(m, 6.6, 2.5 + off, 1, aL, 8.8, () => 13, (t, z) => leafC(t, z, -1));
    swungLeaf(m, 25.4, 2.5 + off, -1, aR, 8.8, () => 13, (t, z) => leafC(t, z, 1));
    return m;
  }
  // 板戸（中央で合わさる）
  for (let x = 7; x <= 25; x++)
    for (let z = 0; z <= 13; z++) {
      let c = jit(shade(pick(C.wood, x, 0, S), 0.8), x, 3, z, 0.06);
      if (x === 16) c = 0x241d17;
      if (z === 2 || z === 7 || z === 12) c = ironC(x, 3, z);
      m.put(x, 3, z, c);
      m.put(x, 2, z, x === 16 ? 0x241d17 : jit(shade(pick(C.wood, x, 1, S), 0.7), x, 2, z, 0.06));
    }
  // 鋲
  for (let x = 8; x <= 24; x += 2) for (const z of [2, 7, 12]) m.put(x, 4, z, hh(x, z, 0, S) < 0.12 ? C.rust : C.ironDark);
  // 内側の閂と受け金
  m.box(6, 1, 6, 26, 1, 7, (x, y, z) => woodC(x, y, z, C.timber));
  for (const x of [8, 15, 17, 24]) m.box(x, 1, 5, x, 1, 8, C.iron);
  // 斜めの補強（内側）
  m.beam([8, 1, 1], [15, 1, 5], 0.5, C.wood[3]);
  m.beam([24, 1, 1], [17, 1, 5], 0.5, C.wood[3]);
  m.beam([8, 1, 8], [15, 1, 12], 0.5, C.wood[3]);
  m.beam([24, 1, 8], [17, 1, 12], 0.5, C.wood[3]);
  return m;
}

function wallStone(x: number, y: number, z: number, s: number): number {
  return masonry(x + (y === 0 || y === 5 ? 0 : 2), z, s, x, y, { moss: 0.7, soot: 0.06 });
}

function crenels(m: VoxelModel, x0: number, x1: number, ys: number[], zWalk: number, s: number): void {
  for (let x = x0; x <= x1; x++) {
    const merlon = ((x - x0) % 8) < 5;
    for (const y of ys) {
      m.put(x, y, zWalk + 1, wallStone(x, y, zWalk + 1, s));
      if (!merlon) {
        m.put(x, y, zWalk + 2, jit(C.stone[2], x, y, zWalk + 2, 0.06));
        continue;
      }
      for (let z = zWalk + 2; z <= zWalk + 4; z++) {
        let c = wallStone(x, y, z, s);
        if (z === zWalk + 4) c = jit(C.stone[(x + y) % 6], x, y, z, 0.05);
        if ((x - x0) % 8 === 2 && z === zWalk + 2) c = 0x1d1c1a; // 矢狭間
        m.put(x, y, z, c);
      }
    }
  }
}

/** 石壁。v = 1 は破られて建て直した継ぎはぎ（色の違う新しい石と、木の当て板）。v = 2 は崩れた所を急ごしらえで塞いだ山。 */
function stonewall(v = 0): VoxelModel {
  const m = new VoxelModel(32, 6, 20);
  const S = 601;
  // 末広がりの根石
  m.box(0, 0, 0, 31, 5, 1, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  m.box(0, 1, 2, 31, 4, 15, (x, y, z) => {
    let c = wallStone(x, y, z, S);
    // 上から垂れた雨染み
    if (vn(x, 0, 0, 2, S) > 0.6 && z > 6) c = shade(c, 0.85);
    return c;
  });
  // 通路の板石
  m.box(0, 2, 15, 31, 3, 15, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.05));
  crenels(m, 0, 31, [1, 4], 15, S);
  // 排水口
  for (const x of [7, 23]) { m.put(x, 0, 13, C.stoneLight[0]); m.put(x, 0, 12, 0x2a2826); m.put(x, 5, 13, C.stoneLight[0]); }
  // 根元の草と苔
  mossTops(m, 0.2, S + 4);
  for (let x = 0; x < 32; x++) for (const y of [0, 5]) if (hh(x, y, 2, S) < 0.3) m.put(x, y, 2, jit(pick(C.moss, x, y, 2), x, y, 2, 0.1));
  if (v === 2) {
    // 真ん中が崩れ落ち、崩れた石の上に荷車や木箱を積んで塞いでいる。
    for (let x = 8; x <= 23; x++)
      for (let y = 0; y < 6; y++)
        for (let z = 2; z < 20; z++) {
          // 上ほど広く崩れた V の字（宙に浮く石を残さない）。
          const keep = z < 3 + Math.floor(hh(x, y, 3, S) * 2) || Math.abs(x - 15.5) >= 2 + (z - 3) * 0.5;
          if (!keep) m.vox[m.idx(x, y, z)] = 0;
        }
    for (let x = 8; x <= 23; x++) for (let y = 0; y < 6; y++) if (hh(x, y, 9, S) < 0.5) m.put(x, y, 3, wallStone(x, y, 3, S + 5));
    barricade(m, 9, 22, 6, 3, S + 7);
  }
  if (v === 1) {
    // 継ぎはぎ：崩れた所を、苔も煤もない明るい石で積み直し、木の当て板で押さえる。
    for (let x = 10; x <= 21; x++)
      for (let z = 3; z <= 14; z++) {
        const edge = Math.abs(x - 15.5) + Math.abs(z - 8.5) * 0.7;
        if (edge > 7 + hh(x, z, 1, S) * 1.5) continue;
        // 同じ積み方の目地で、苔も煤もない明るい石。
        for (const y of [1, 4]) m.put(x, y, z, shade(wallStone(x + 3, y, z + 1, S + 9), 1.32));
      }
    // 木の当て板（両面に）。
    for (const x of [12, 19]) for (const y of [0, 5]) m.box(x, y, 3, x, y, 13, (xx, yy, z) => woodC(xx, yy, z, C.timber));
  }
  return m;
}

/** 石壁の内側に沿って上る石段（一枚おきの石壁に付く）。+x へ上り、端で壁の上の通路の高さになる。 */
function wallStair(): VoxelModel {
  const m = new VoxelModel(16, 3, 16);
  const S = 611;
  for (let x = 0; x < 16; x++) {
    const top = Math.min(15, x + 1);
    m.box(x, 0, 0, x, 2, top - 1, (xx, y, z) => masonry(xx + y, z, S, xx, y, { moss: z < 3 ? 1 : 0, dark: true }));
    // 踏み面は明るい板石。
    m.box(x, 0, top, x, 2, top, (xx, y, z) => jit(pick(C.stoneLight, xx >> 1, y, S), xx, y, z, 0.05));
  }
  return m;
}

function stonewallGate(look: number): VoxelModel {
  let m = new VoxelModel(32, 8, 27);
  const S = 611;
  const zWalk = 21;
  m.box(0, 0, 0, 31, 7, 1, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  m.box(0, 0, 2, 31, 7, zWalk, (x, y, z) => {
    let c = masonry(x + (y === 0 || y === 7 ? 0 : 2) + (x === 0 || x === 31 ? y : 0), z, S, x, y, { moss: 0.6, soot: 0.08 });
    // 隅石
    if ((x <= 1 || x >= 30) && (y === 0 || y === 7)) c = jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, 0, S), x, y, z, 0.05);
    return c;
  });
  // アーチの通路
  const archTop = (x: number): number => {
    const dx = (x - 15.5) / 6.6;
    return Math.abs(dx) > 1 ? -1 : 11 + Math.sqrt(1 - dx * dx) * 5;
  };
  for (let x = 8; x <= 23; x++) {
    const t = archTop(x);
    if (t < 0) continue;
    for (let y = 0; y <= 7; y++)
      for (let z = 0; z <= t + 1.2; z++) {
        if (z <= t) m.put(x, y, z, y === 3 || y === 4 ? 0 : 0);
        else if (y === 0 || y === 7) m.put(x, y, z, jit(C.stoneLight[(x + z) % 3], x, y, z, 0.05)); // 迫り石
      }
    // 通路の床
    for (let y = 0; y <= 7; y++) m.put(x, y, 0, jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, 0, 0.06));
  }
  // 木の扉（奥まった位置、両開き）。開いた門では内側へ振れる（後で描く）。
  for (let x = 9; x <= 22 && look === 0; x++) {
    const t = archTop(x);
    if (t < 0) continue;
    for (let z = 1; z <= t; z++) {
      let c = jit(shade(pick(C.wood, x, 0, S), 0.74), x, 4, z, 0.06);
      if (x === 15 || x === 16) c = x === 15 ? 0x241d17 : shade(c, 0.9);
      if (z === 3 || z === 9) c = ironC(x, 4, z);
      if ((z === 6 || z === 12) && x % 2 === 0) c = C.ironDark;
      m.put(x, 4, z, c);
      m.put(x, 3, z, jit(shade(pick(C.wood, x, 2, S), 0.65), x, 3, z, 0.06));
    }
  }
  // 落とし格子の歯（外側に少し下がっている）
  for (let x = 9; x <= 22; x += 2) {
    const t = Math.floor(archTop(x));
    for (let z = t - 1; z <= t; z++) m.put(x, 1, z, C.ironDark);
  }
  m.box(9, 1, Math.floor(archTop(15.5)), 22, 1, Math.floor(archTop(15.5)), 0);
  for (let x = 9; x <= 22; x++) { const t = Math.floor(archTop(x)); m.put(x, 1, t, x % 2 === 1 ? C.ironDark : 0); }
  // 通路の天井
  for (let x = 8; x <= 23; x++) {
    const t = archTop(x);
    if (t < 0) continue;
    for (let y = 1; y <= 6; y++) m.put(x, y, Math.floor(t) + 1, jit(C.stoneDark[0], x, y, t, 0.05));
  }
  // 要石と紋の痕
  m.box(15, 0, 17, 16, 0, 18, C.stoneLight[2]);
  m.box(15, 7, 17, 16, 7, 18, C.stoneLight[2]);
  // 矢狭間
  for (const x of [4, 27])
    for (const y of [0, 7]) for (let z = 10; z <= 14; z++) m.put(x, y, z, z === 14 ? C.stoneLight[0] : 0x1d1c1a);
  // 胸壁と通路
  m.box(0, 1, zWalk, 31, 6, zWalk, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.05));
  // 張り出した石の持ち送りと胸壁
  for (let x = 0; x <= 31; x++) for (const y of [0, 7]) if (x % 3 === 1) m.put(x, y, zWalk - 1, jit(C.stoneLight[1], x, y, zWalk, 0.06));
  crenels(m, 0, 31, [0, 7], zWalk, S + 2);
  // 門の両脇に松明受け
  for (const x of [6, 25]) for (const y of [-1, 8]) { const yy = y < 0 ? 0 : 7; m.put(x, yy, 9, C.iron); m.put(x, yy, 10, C.char[0]); }
  mossTops(m, 0.15, S + 4);
  if (look !== 0) {
    const off = 5;
    m = deepen(m, off);
    const leafC = (x: number, z: number): number => {
      let c = jit(shade(pick(C.wood, x, 0, S), 0.74), x, 4, z, 0.06);
      if (z === 3 || z === 9) c = ironC(x, 4, z);
      if ((z === 6 || z === 12) && x % 2 === 0) c = C.ironDark;
      return c;
    };
    const [aL, aR] = gateAngles(look, Math.PI * 0.45, Math.PI * 0.47, 0.66)!;
    swungLeaf(m, 8.6, 4 + off, 1, aL, 6.8, (t) => Math.floor(archTop(9 + t)), (t, z) => leafC(9 + Math.round(t), z));
    swungLeaf(m, 22.4, 4 + off, -1, aR, 6.8, (t) => Math.floor(archTop(22 - t)), (t, z) => leafC(22 - Math.round(t), z));
  }
  return m;
}

// ---------------------------------------------------------------------------
// 見張り櫓
// ---------------------------------------------------------------------------

/** 踏み台の床の高さ（モデルのマス）。上に立つと、丸太の柵から胸より上が出る。 */
export const FENCESTEP_DECK = 5;

/**
 * 踏み台：丸太の柵の内側に据え付ける、角材を組んだ低くがっしりした台。+y が集落の内側（柵と同じ向きで置く）。
 * 普請の足場（細い柱・板・梯子）に似せない：建てかけに見えないよう、太い角材の脚と厚い板の床、内側の踏み段だけにする。
 */
function fencestep(): VoxelModel {
  const m = new VoxelModel(24, 6, FENCESTEP_DECK + 1);
  const S = 721, z = FENCESTEP_DECK;
  // 太い角材の脚（柵の側と内側に三本ずつ）と、脚をつなぐ梁。
  for (const x of [0, 11, 22]) for (const y of [0, 4]) m.box(x, y, 0, x + 1, y + 1, z - 1, (xx, yy, zz) => timberC(xx, yy, zz));
  for (const y of [0, 5]) m.box(0, y, z - 2, 23, y, z - 1, (xx, yy, zz) => woodC(xx, yy, zz, C.timber));
  // 厚い板の床（板の継ぎ目と、踏まれて明るくなった真ん中）。
  m.box(0, 0, z, 23, 5, z, (x, y, zz) => { const c = boards(x, zz, S, x, y, C.wood); return y >= 2 && y <= 3 ? shade(c, 1.12) : c; });
  // 内側の踏み段（二段）。
  m.box(8, 5, 0, 15, 5, 1, (x, y, zz) => boards(x, zz, S + 1, x, y, C.woodGrey));
  m.box(8, 5, 2, 15, 5, 3, (x, y, zz) => boards(x, zz, S + 2, x, y, C.wood));
  return m;
}

/**
 * 家ごとの垣：杭を打ち、しなる枝を横に編んだ腰ほどの高さの垣。柵（人の背ほど）より低く、上から長い槍が越える。
 * バリエーション v は編み方と杭の高さの違い（家ごとに決まる）。
 */
function hedge(v: number): VoxelModel {
  const m = new VoxelModel(HEDGE_W, 3, 9);
  const S = 811 + v * 37;
  const top = 5;
  // 杭：両端と、間に四、五ボクセルおき。少しずつ高さを違え、先は尖らせない（切りっぱなし）。
  //   杭の列はどのバリエーションでも同じにする（坂で切る時の継ぎ目は v = 0 で決めるので、列がずれると杭が二つに割れる。pieceRange）。
  const posts: number[] = [0.5];
  for (let x = 4; x < HEDGE_W - 3; x += 4 + (posts.length % 2)) posts.push(x + 0.5);
  posts.push(HEDGE_W - 1.5);
  posts.forEach((px, i) => m.cyl(px, 1.5, 0, top + 1 + Math.floor(hh(i, v, 0, S) * 2), 0.75, (x, y, z) => jit(mix(pick(C.wood, x, y, z), pick(C.bark, x, y, z), 0.55), x, y, z, 0.08, S + i)));
  // 編んだ枝：段ごとに杭の表と裏を縫うので、杭の間ごとに手前・奥へ膨らむ。枝の色は皮の灰色と、新しい枝の明るい色が混じる。
  for (let z = 1; z <= top; z++)
    for (let x = 0; x < HEDGE_W; x++) {
      if (m.get(x, 1, z)) continue;
      const span = posts.findIndex((p) => p > x);
      const bulge = (span + z + v) % 2 === 0 ? 0 : 2;
      // 枝は皮を剥かない榛や柳の色（丸太の柵より明るい灰茶）。所々に、編み足した新しい枝の明るい色が混じる。
      const fresh = hh(x >> 2, z, v, S + 3) < 0.25;
      const c = jit(fresh ? mix(C.woodGrey[2], 0xa89870, 0.55) : mix(pick(C.woodGrey, x, 1, z), 0x8a7f66, 0.35), x, 1, z, 0.07, S);
      m.put(x, 1, z, c);
      if (z % 2 === 1 && x % 5 !== (v + z) % 5) m.put(x, bulge, z, shade(c, 0.85));
    }
  return m;
}

/**
 * 家の裏（戸口の反対の北の側）の、軒の下の小さな菜園（家ごとの垣は菜園の側にめぐらす）。膝より低い畝なので、建物の当たり判定には入らない。
 * バリエーションごとに空いたボクセルだけに置き、ほかの小物は上書きしない。
 */
function kitchenGarden(m: VoxelModel, v: number): VoxelModel {
  const S = 907 + v * 13;
  const x0 = 5, x1 = m.w - 6;
  for (let y = 0; y <= 2; y++)
    for (let x = x0; x <= x1; x++) {
      if (m.get(x, y, 0) || m.get(x, y, 1)) continue;
      // 畝は東西に通し、真ん中の行に作物の芽を、端に低い杭を立てる。
      m.put(x, y, 0, y === 1 ? jit(C.soil[1], x, y, 0, 0.1, S) : pick(C.soil, x, y, S));
      if (y === 1 && (x + v) % 3 === 0 && hh(x, y, 0, S) < 0.8) m.put(x, y, 1, jit(hh(x, 1, 1, S) < 0.5 ? 0x3f4a2e : 0x4f5a34, x, y, 1, 0.08, S));
    }
  return m;
}

/** 見張り台の床の高さと、胸壁の上の縁の高さ（モデルのマス）。 */
export const WATCHTOWER_DECK = 29, WATCHTOWER_PARAPET_TOP = WATCHTOWER_DECK + 4;

function watchtower(): VoxelModel {
  const m = new VoxelModel(16, 16, 45);
  const S = 701;
  const pz = WATCHTOWER_DECK;
  const legs: [number, number, number, number][] = [[1, 1, 3, 3], [14, 1, 12, 3], [1, 14, 3, 12], [14, 14, 12, 12]];
  for (const [bx, by, tx, ty] of legs) {
    m.beam([bx, by, 0], [tx, ty, pz], 0.8, (x, y, z) => jit(mix(C.timber[2], pick(C.bark, x, y, z), 0.3), x, y, z, 0.07));
    m.box(bx - 1, by - 1, 0, bx + 1, by + 1, 0, (x, y, z) => jit(C.stoneDark[1], x, y, z, 0.08));
  }
  // 筋交い（各面に X、2段）
  const at = (b: number, t: number, z: number): number => b + (t - b) * (z / pz);
  for (const [z0, z1] of [[3, 14], [15, 27]]) {
    for (const side of [0, 1, 2, 3]) {
      const a = legs[side === 0 ? 0 : side === 1 ? 1 : side === 2 ? 3 : 2];
      const b = legs[side === 0 ? 1 : side === 1 ? 3 : side === 2 ? 2 : 0];
      const p0: [number, number, number] = [at(a[0], a[2], z0), at(a[1], a[3], z0), z0];
      const p1: [number, number, number] = [at(b[0], b[2], z1), at(b[1], b[3], z1), z1];
      const q0: [number, number, number] = [at(b[0], b[2], z0), at(b[1], b[3], z0), z0];
      const q1: [number, number, number] = [at(a[0], a[2], z1), at(a[1], a[3], z1), z1];
      m.beam(p0, p1, 0.5, C.wood[3]);
      m.beam(q0, q1, 0.5, C.wood[1]);
      m.beam(q1, p1, 0.5, C.timber[1]);
    }
  }
  // 床
  // 継ぎ目は隣の板と揃えず、前の列から三〜五段ずらす（一本の線や階段が数枚をまたがない）。焼く時の板は一・六列ほどの幅で、
  // 一つ置きの列の色が隣の板になることもあるので、二列の和（六〜十段）も一周（十二段）にならない幅にする。
  const joints: number[] = [];
  for (let x = 0, j = 2 + Math.floor(hh(0, 0, 1, S) * 12); x <= 14; x++) {
    joints.push(j);
    j = 2 + ((j - 2 + 3 + Math.floor(hh(x, 0, 1, S) * 3)) % 12);
  }
  // 床板は南北に張り（焼く時の板目も南北に入る）、板ごとに継ぎ目の位置が違う。梯子の口（南）から見張り口と警鐘へ人の歩く所は擦れて明るく、火籠（北西の角）の下は煤ける。
  m.box(1, 1, pz, 14, 14, pz, (x, y, z) => {
    if (x === 1 || x === 14 || y === 1 || y === 14) return C.timber[0];
    const joint = joints[x];
    // 雨ざらしの床板は灰色に焼けるが、上から日を受けて白く飛ばないよう、梁の茶に少し寄せる。
    let c = shade(mix(pick(C.woodGrey, x, y < joint ? 0 : 1, S), C.timber[1], 0.25), y === joint ? 0.72 : 0.86);
    const walk = Math.max(0, 1 - Math.min(Math.abs(x - 7.5), Math.abs(y - 7.5)) / 2.5);
    if (walk > 0) c = mix(c, 0x8c8578, 0.3 * walk);
    const soot = Math.max(0, 1 - Math.hypot(x - 2.5, y - 2.5) / 3.5);
    if (soot > 0) c = mix(c, pick(C.char, x, y, z), 0.7 * soot);
    // 板の素材の番号を付けて、焼く時に木目と継ぎ目を描く（一ボクセルの色だけでは、上から見た床がのっぺりする）。
    return withMat(jit(c, x, y, z, 0.05), MAT.board);
  });
  m.box(2, 2, pz - 1, 13, 13, pz - 1, C.timber[1]);
  // 板の胸壁
  // 胸壁の板：風上の西の板は雨風で色が抜け、火籠のそばの板は焦げている。
  walls(m, 1, 1, 14, 14, pz + 1, WATCHTOWER_PARAPET_TOP, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len || z === WATCHTOWER_PARAPET_TOP) return timberC(x, y, z);
    let c = boards(u, z, S, x, y, C.woodGrey);
    if (x === 1) c = withMat(mix(c & 0xffffff, 0x9a968c, 0.22), MAT.board);
    const burn = Math.max(0, 1 - Math.hypot(x - 2.5, y - 2.5) / 3) * (z >= pz + 3 ? 1 : 0.5);
    if (burn > 0) c = withMat(mix(c & 0xffffff, pick(C.char, x, y, z), 0.75 * burn), MAT.board);
    return c;
  });
  // 乾かない北の板は、手すりを伝う雨の集まる角ほど上が朽ちて欠けている（手すりの下の一段を抜く）。
  // 角にいちばん近い板はいつも、その隣は半分ほど、三枚目はまれに。見張り口の脇は残す。
  for (const [x, i] of [[3, 0], [4, 1], [5, 2], [12, 0], [11, 1], [10, 2]] as const)
    if (hh(x, 1, 7, S) < [1, 0.5, 0.2][i]) m.put(x, 1, WATCHTOWER_PARAPET_TOP - 1, 0);
  // 見張り口（胸壁の切り欠き）
  for (const [x, y] of [[7, 1], [8, 1], [1, 7], [1, 8], [14, 7], [14, 8]]) for (let z = pz + 3; z <= pz + 4; z++) m.put(x, y, z, 0);
  // 南面は梯子の口
  for (let x = 6; x <= 9; x++) for (let z = pz + 1; z <= pz + 3; z++) m.put(x, 14, z, 0);
  // 屋根はない（夜に台の上の射手が見えるように）。警鐘は、梯子の口の脇に立てた柱から腕木で吊る。
  m.box(12, 13, pz + 1, 12, 13, pz + 11, C.timber[0]);
  m.box(9, 13, pz + 11, 12, 13, pz + 11, C.timber[1]);
  m.box(10, 13, pz + 9, 10, 13, pz + 10, C.iron);
  m.ell(10, 12.5, pz + 7.5, 1.4, 1.4, 1.5, (x, y, z) => jit(C.bronze, x, y, z, 0.08));
  // 灯り（火籠）：外向きの角に立てた鉄の柱の先に、胸壁より高く吊る。台の床から直に火が出ると、台そのものが燃えて見えるため。
  m.box(2, 2, pz + 1, 3, 3, pz + 5, (x, y, z) => ironC(x, y, z));
  for (let z = pz + 6; z <= pz + 8; z++)
    // 籠は脚の内（1〜4）に収める：台の敷地の縁にはみ出すと、膝より上の物として台の下の地面のマスを塞ぐため。
    for (let y = 1; y <= 4; y++)
      for (let x = 1; x <= 4; x++) {
        const r = Math.hypot(x - 2.5, y - 2.5), rr = 1.6 + (z - pz - 6) * 0.6;
        // 籠の縁（上の縁は鈍い金色の帯で灯りを拾い、夜でも籠の形が見える）と、中で燃える薪。
        if (r <= rr && (r > rr - 1 || z === pz + 6)) m.put(x, y, z, z === pz + 8 ? (hh(x, y, z) < 0.5 ? C.bronze : C.gold) : ironC(x, y, z));
        else if (r <= rr - 1 && z === pz + 7) m.put(x, y, z, hh(x, y, z) < 0.5 ? C.emberHot : C.ember);
      }
  m.light(2.5, 2.5, pz + 8, 70);
  // 梯子（南面）
  const ly = 14.5;
  for (const x of [6, 9]) m.beam([x, ly + 0.5, 0], [x, ly - 0.5, pz + 3], 0.5, (xx, yy, z) => jit(C.wood[2], xx, yy, z, 0.08));
  for (let z = 2; z <= pz; z += 2) m.box(7, Math.round(ly + 0.5 - z / (pz + 3)), z, 8, Math.round(ly + 0.5 - z / (pz + 3)), z, C.wood[0]);
  // 根元の石と薪
  m.box(3, 3, 0, 4, 12, 1, (x, y, z) => jit(pick(C.bark, x, y, z), x, y, z, 0.07));
  barrel(m, 11, 6, 0, 3, 1.4);
  return m;
}

// ---------------------------------------------------------------------------
// 篝火台・掲示板
// ---------------------------------------------------------------------------

function brazier(): VoxelModel {
  // 昼に人影と見間違えないよう、低く幅広い石の台に据えた鉄の鉢にする（脚は見せない）。
  const m = new VoxelModel(9, 9, 7);
  const c = 4;
  const stone = (x: number, y: number, z: number) => jit(pick(C.stoneLight, x, y, z), x, y, z, 0.07);
  // 二段の石の台
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 9; x++) {
      const r = Math.hypot(x - c, y - c);
      if (r <= 4.4) m.put(x, y, 0, stone(x, y, 0));
      if (r <= 3.3) m.put(x, y, 1, stone(x, y, 1));
    }
  // 短い柱
  m.box(3, 3, 2, 5, 5, 2, (x, y, z) => jit(pick(C.stone, x, y, z), x, y, z, 0.06));
  // 鉄の鉢（縁は鈍い金色の帯）と、組んだ薪
  for (let z = 3; z <= 5; z++)
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 9; x++) {
        const r = Math.hypot(x - c, y - c);
        const rr = 2.2 + (z - 3) * 0.9;
        if (r <= rr && (r > rr - 1 || z === 3)) m.put(x, y, z, z === 5 ? (hh(x, y, z) < 0.5 ? C.bronze : C.gold) : ironC(x, y, z));
        else if (r <= rr - 1 && z === 4) m.put(x, y, z, hh(x, y, z) < 0.35 ? C.emberHot : pick(C.char, x, y, z));
      }
  m.beam([2.5, 4, 5], [6.5, 4, 6], 0.5, C.wood[0]);
  m.beam([4, 2.5, 5], [4, 6.5, 6], 0.5, C.wood[2]);
  m.light(4.5, 4.5, 6, 90);
  return m;
}

function noticeboard(): VoxelModel {
  const m = new VoxelModel(12, 4, 15);
  const S = 801;
  for (const x of [1, 10]) m.box(x, 1, 0, x, 2, 13, (xx, yy, z) => timberC(xx, yy, z));
  // 板
  m.box(2, 1, 5, 9, 1, 11, (x, y, z) => boards(x, z, S, x, y, C.woodGrey));
  m.box(2, 2, 5, 9, 2, 11, (x, y, z) => (z === 5 || z === 11 ? C.timber[1] : boards(x, z, S + 1, x, y, C.wood)));
  // 背面の筋交い
  m.beam([2, 0, 5], [9, 0, 11], 0.5, C.timber[2]);
  m.box(1, 0, 8, 10, 0, 8, C.timber[1]);
  // 小屋根
  const rs: RoofSpec = { x0: 0, y0: 0, x1: 11, y1: 3, z0: 12, axis: 'x', slope: 1, thick: 2, color: roofColor('shingle', S, 0.7) };
  roof(m, rs);
  // 羊皮紙の切れ端（南面）
  const scraps: [number, number, number, number][] = [[3, 9, 2, 2], [6, 8, 3, 3], [3, 6, 2, 2], [7, 6, 2, 1], [5, 10, 1, 1]];
  scraps.forEach(([x, z, w, h], i) => {
    for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) {
      let c = pick(C.parchment, x + a, z + b, i);
      if (hh(x + a, z + b, i, S) < 0.25) c = shade(c, 0.75); // 文字の滲み
      m.put(x + a, 3, z + b, jit(c, x + a, 3, z + b, 0.05));
    }
    m.put(x, 3, z + h - 1, i % 2 ? C.rust : C.ironDark); // 釘
  });
  // 背面にも古い貼り紙
  m.box(4, 0, 9, 5, 0, 10, shade(C.parchment[3], 0.8));
  // 足元の石
  m.put(0, 2, 0, C.stoneDark[1]);
  m.put(11, 1, 0, C.stoneDark[2]);
  return m;
}

// ---------------------------------------------------------------------------
// 鍛冶場
// ---------------------------------------------------------------------------

/**
 * 鍛冶場の屋根（作業小屋だけ。棟は東西に通り、緩い勾配）。炉と太い煙突は小屋の東、北は背の石垣。揺らぎはどれも鍛冶場の事情から付ける。
 * - 煤：煙突から降りる煙で、煙突に近い東の端ほど黒い（北の斜面に寄る）。
 * - 苔：北の斜面の軒寄りだけ。炉の熱と煤の届く東では付かない。
 * - 茅（段 0）：束の重なりが揃わず、段の縁が所々一つ先まで垂れる。炉から遠く湿った西ほど多い。東の端は火の粉を嫌って短く刈ってある。
 * - スレート（段 2）：西の妻が風を受けて、西寄りほど段の縁の瓦が所々ずれて一つ先まで重なる。
 * 勾配が緩いので、段の縁は 2 ボクセルごとに並ぶ。茅とスレートは焼く時に削らないので、縁を揃えないのはモデルの形で行う。こけら（段 1）は色だけ。
 */
function smithyRoof(m: VoxelModel, r: RoofSpec, info: RoofInfo, tier: number, s: number, chim: { x: number; y: number }): void {
  const kind = tier === 0 ? MAT.thatch : tier === 1 ? MAT.shingle : MAT.slate;
  const ridgeY = (r.y0 + r.y1) / 2;
  const top = (x: number, y: number) => info.top(x, y);
  // 茅の東の端：火の粉を嫌って短く刈り、表の一層を落とす（下の層が残るので中は見えない）。
  if (tier === 0)
    for (let y = r.y0; y <= r.y1; y++)
      for (const x of [r.x1, r.x1 - 1]) {
        if (x === r.x1 - 1 && hh(x, y >> 1, 8, s) < 0.5) continue;
        const z = top(x, y);
        if (info.thick > 1 && m.get(x, y, z - 1)) m.put(x, y, z, 0);
      }
  // 段の縁を揃えない：棟側の段の表を、軒側へ一つ延ばす（乱数で決めた長さの続きで）。屋根の柱の中にだけ足す。
  // 刈った後に延ばす（先に延ばすと、刈った所の上に延ばした束だけが浮いて残る）。棟の列は段の縁ではないので、その隣から。
  if (tier !== 1) {
    for (const dir of [-1, 1])
      for (let y = Math.round(ridgeY) + dir; y >= r.y0 + 1 && y <= r.y1 - 1; y += dir) {
        const ye = y + dir;
        if (ye <= r.y0 || ye >= r.y1) break;
        for (let x = r.x0 + 1; x < r.x1; ) {
          const len = 2 + Math.floor(hh(x, y, 5, s) * 4);
          const west = 1 - (x - r.x0) / (r.x1 - r.x0);
          const p = tier === 0 ? 0.2 + 0.35 * west : 0.06 + 0.12 * west;
          const on = hh(x, y, 6, s) < p;
          for (let i = 0; i < (tier === 0 ? len : 1) && x + i < r.x1; i++) {
            const xx = x + i, z = top(xx, y);
            // 延ばす先の段が刈られていれば延ばさない（下が空いて浮く）。
            if (!on || top(xx, ye) !== z - 1 || m.get(xx, ye, z) || !m.get(xx, ye, z - 1)) continue;
            const c = m.get(xx, y, z);
            if (c && matOf(c) === kind) m.put(xx, ye, z, withMat(shade(c & 0xffffff, 0.9), kind));
          }
          x += tier === 0 ? len : 2 + Math.floor(hh(x, y, 7, s) * 3);
        }
      }
  }
  // 色：煤と苔。柱の層をみな同じに塗る（表だけ塗ると、けらばと軒の切り口に下の層の明るい色が帯になって覗く）。
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++) {
      const d = Math.hypot((x - chim.x) / 1.2, y - chim.y) - 2.5 * hh(x >> 1, y >> 1, 9, s);
      const soot = Math.min(1, Math.max(0, 1 - (d - 3) / 7));
      const moss = soot === 0 && y < ridgeY - 3 && vn(x, y, 0, 3, s + 11) > 0.92 - 0.25 * ((ridgeY - y) / (ridgeY - r.y0));
      if (soot === 0 && !moss) continue;
      // 段の縁を延ばした束・瓦（top + 1）から、屋根の一番下の層まで。
      for (let z = top(x, y) + 1; z > top(x, y) - info.thick; z--) {
        const c = m.get(x, y, z);
        if (!c || matOf(c) !== kind) continue;
        const col = soot > 0 ? mix(c & 0xffffff, pick(C.char, x, y, 0), 0.8 * soot) : mix(c & 0xffffff, pick(C.moss, x, y, 0), 0.4);
        m.put(x, y, z, withMat(jit(col, x, y, z, 0.03, s), kind));
      }
    }
}

/**
 * 鍛冶場。variant の 0〜2 が段階（一〜三段目）、3 を足すと火の落ちた炉（鍛冶屋がいない）。
 * 遠目で家や倉と見分けられるよう、屋根は西の作業小屋だけに掛け、炉と金床は東の屋根のない庭に出す。
 * 炉の火は上から見え、炉の太い石の煙突が屋根より高く立つ。打ち上がった武具は南（戸口の側）の軒先と庭に並べる。
 */
function smithy(variant = 0): VoxelModel {
  const m = new VoxelModel(34, 26, 32);
  const S = 901;
  const tier = variant % 3, cold = variant >= 3;
  // 段は遠目に分かる材料で見せる（屋根は草→こけら→スレート、壁は板→石、柱は木→石）。小物だけでは見分けられなかった。
  const wallC = (u: number, x: number, y: number, z: number, s: number, moss: number) => (tier === 0 ? boards(u, z, s, x, y, C.woodGrey) : masonry(u, z, s, x, y, { moss, soot: 0.25 }));
  const eave = 13;
  const shedX1 = 19; // 作業小屋の東の端（ここから東が炉の庭）
  // 床（小屋は踏み固めた土と石、庭は灰と煤で黒ずんだ土）
  m.box(2, 3, 0, 31, 23, 0, (x, y, z) => {
    if (x > shedX1 && hh(x >> 1, y >> 1, 1, S) < 0.55) return jit(pick(C.ash, x, y, z), x, y, z, 0.08);
    return jit(hh(x >> 1, y >> 1, 0, S) < 0.5 ? C.stoneDark[2] : pick(C.soil, x, y, z), x, y, z, 0.06);
  });
  // 小屋：背面の石壁と西の腰壁
  m.box(2, 2, 0, shedX1, 3, eave, (x, y, z) => wallC(x, x, y, z, S, 0.6));
  m.box(2, 4, 0, 3, 22, 4, (x, y, z) => wallC(y, x, y, z, S + 1, 0.7));
  m.box(2, 4, 5, 3, 22, 5, (x, y, z) => jit(C.stoneLight[0], x, y, z, 0.06));
  // 柱と桁
  for (const [x, y] of [[2, 22], [10, 22], [shedX1 - 1, 22], [shedX1 - 1, 12]]) m.box(x, y, 0, x + 1, y + 1, eave, (xx, yy, z) => (tier === 2 ? masonry(xx + yy, z, S + 7, xx, yy, { moss: 0.3 }) : timberC(xx, yy, z)));
  m.box(2, 22, eave, shedX1, 23, eave, (x, y, z) => timberC(x, y, z));
  m.box(shedX1 - 1, 4, eave, shedX1, 23, eave, (x, y, z) => timberC(x, y, z));
  // 屋根（作業小屋だけ）と、東西の妻（上半分だけ板張り）
  const rs: RoofSpec = { x0: 0, y0: 0, x1: shedX1 + 2, y1: 24, z0: eave, axis: 'x', slope: 0.5, thick: 2, color: roofColor(tier === 0 ? 'thatch' : tier === 1 ? 'shingle' : 'slate', S, 0) };
  const ri = roof(m, rs);
  // こけら葺きは焼く時に斜面へ削る。苔で湿る北の軒の西寄りの数枚がずり下がる。
  if (tier === 1) m.shingleRoof = fineShingleRoof(rs, ri, [2, 6], [0, 0], 9);
  // 炉の太い煙突（下で積む）の位置。屋根の煤はここから広がる。
  const chim: Box = { x0: 23, y0: 3, x1: 27, y1: 5 };
  smithyRoof(m, rs, ri, tier, S, { x: (chim.x0 + chim.x1) / 2, y: (chim.y0 + chim.y1) / 2 });
  gables(m, rs, ri, 2, 2, shedX1, 23, eave + 1, (u, z, x, y) => boards(u, z, S + 2, x, y, C.woodGrey), m.shingleRoof ? 1 : 0);
  // 庭の北の背の低い石垣（炉の背）
  m.box(shedX1 + 1, 2, 0, 31, 2, 3, (x, y, z) => masonry(x, z, S + 6, x, y, { moss: 0.5, soot: 0.3 }));

  // 炉：庭の奥の大きな石の炉。炭の床は上が開いていて、昼でも赤く見える。火が落ちていれば、黒い炭と灰だけ。
  const hot = (c: number, x: number, y: number, z: number) => (cold ? (c === C.forgeCore || c === C.forgeHot ? pick(C.ash, x, y, z) : pick(C.char, x, y, z)) : c);
  const fx0 = 21, fx1 = 29, fy0 = 3, fy1 = 10, fz = 4;
  m.box(fx0, fy0, 0, fx1, fy1, fz, (x, y, z) => masonry(x + y, z, S + 3, x, y, { moss: 0, soot: z >= fz - 1 ? 0.7 : 0.4 }));
  const fcx = (fx0 + fx1) / 2, fcy = 8;
  m.box(fx0 + 1, 6, fz, fx1 - 1, fy1 - 1, fz, (x, y, z) => {
    const d = Math.hypot((x - fcx) * 0.8, y - fcy);
    return d < 1.3 ? hot(C.forgeCore, x, y, z) : d < 2.6 ? hot(C.forgeHot, x, y, z) : d < 3.6 ? hot(C.emberHot, x, y, z) : pick(C.char, x, y, z);
  });
  // 盛った炭の上にも、燃えている塊
  m.box(fx0 + 2, 7, fz + 1, fx1 - 2, 9, fz + 1, (x, y, z) => {
    const r = hh(x, y, z, S);
    if (Math.hypot((x - fcx) * 0.8, y - fcy) > 2.6 || r < 0.35) return 0;
    return r < 0.6 ? hot(C.forgeHot, x, y, z) : r < 0.8 ? hot(C.emberHot, x, y, z) : pick(C.char, x, y, z);
  });
  // 炉の縁石（明るい石で、火床を縁取る）
  m.box(fx0, fy1, fz, fx1, fy1, fz, (x, y, z) => jit(C.stoneLight[1], x, y, z, 0.08));
  // 炉の奥のフード（炭の床の奥半分だけを覆い、太い煙突へつながる）
  for (let z = fz + 1; z <= fz + 6; z++) {
    const k = Math.min(2, Math.floor((z - fz - 1) / 2));
    m.box(fx0 + k, fy0, z, fx1 - k, 5 - (z > fz + 3 ? 1 : 0), z, (x, y, zz) => masonry(x + y, zz, S + 4, x, y, { moss: 0, soot: 0.7 }));
  }
  // 太い石の煙突（家の煙突の倍ほど太く、屋根の棟より高い）
  chimney(m, chim.x0, chim.y0, chim.x1, chim.y1, fz + 7, 27, S + 5);
  // 煙突の頭に煤けた笠（一回り太い。煙突の笠石 z 28 と同じ高さ）。後ろに石の壁があっても、頭の形で煙突と分かる。
  for (let z = 27; z <= 28; z++) for (let y = 2; y <= 6; y++) for (let x = 22; x <= 28; x++) if (z === 28 || x === 22 || x === 28 || y === 2 || y === 6) m.put(x, y, z, pick(C.char, x, y, z));
  m.light(fcx + 0.5, fcy + 0.5, fz + 2, 70);
  // ふいご（炉の東脇）
  m.box(30, 4, 1, 30, 9, 3, C.timber[0]);
  m.box(30, 5, 4, 30, 8, 5, (x, y, z) => jit(C.leather, x, y, z, 0.1));
  m.box(30, 6, 6, 30, 7, 6, C.timber[1]);

  // 金床：炉の前の庭の真ん中、切り株の上。上の面は打たれて光る。
  m.cyl(25, 16, 0, 3, 2.2, (x, y, z) => (z === 3 ? jit(0x6a563c, x, y, z, 0.08) : pick(C.bark, x, y, z)));
  m.box(24, 15, 4, 26, 17, 4, C.ironDark);
  m.box(24, 16, 5, 26, 16, 5, C.iron);
  m.box(22, 15, 6, 28, 17, 7, (x, _y, z) => (z === 7 ? (x === 22 ? C.iron : C.anvilFace) : C.iron));
  m.box(29, 16, 7, 29, 16, 7, C.iron); // 角
  m.box(21, 16, 7, 21, 16, 7, C.ironDark); // 尻
  m.put(25, 15, 8, C.ironDark); // 置かれた鎚
  m.put(25, 16, 8, C.timber[0]);
  m.put(25, 17, 8, C.timber[0]);
  // 焼き入れの槽（金床の脇）
  m.box(28, 19, 0, 31, 22, 3, (x, y, z) => (z === 3 && x > 28 && x < 31 && y > 19 && y < 22 ? C.water : woodC(x, y, z, C.woodGrey)));
  m.box(28, 19, 1, 31, 22, 1, (x, y, z) => (x === 28 || x === 31 || y === 19 || y === 22 ? ironC(x, y, z) : C.wood[0]));
  // 炭の山（炉の西脇）
  m.ell(20, 12, 0, 1.8, 2.4, 2, (x, y, z) => jit(pick(C.char, x, y, z), x, y, z, 0.1));

  // 小屋の中：壁の道具掛け・研ぎ車・鉄くずと棒材・薪と樽
  m.box(5, 4, 8, 16, 4, 8, C.timber[1]);
  for (let x = 6; x <= 15; x += 2) {
    const len = 2 + Math.floor(hh(x, 0, 0, S) * 3);
    for (let z = 8 - len; z < 8; z++) m.put(x, 4, z, z === 8 - len ? C.iron : x % 4 === 2 ? C.timber[0] : shade(C.iron, 1.3));
  }
  for (let y = 15; y <= 19; y++) for (let z = 1; z <= 5; z++) if (Math.hypot(y - 17, z - 3) <= 2.3) m.put(13, y, z, Math.hypot(y - 17, z - 3) < 0.8 ? C.timber[0] : jit(C.stoneLight[1], 13, y, z, 0.08));
  m.box(12, 16, 0, 12, 16, 3, C.timber[1]);
  m.box(14, 18, 0, 14, 18, 3, C.timber[1]);
  m.ell(6, 9, 0, 2.5, 2.2, 1.8, (x, y, z) => (hh(x, y, z, S) < 0.4 ? C.rust : ironC(x, y, z)));
  for (let i = 0; i < 4; i++) m.box(5 + i, 13, 1, 5 + i, 13, 6, hh(i, 0, 0, S) < 0.5 ? C.rust : C.iron);
  woodpile(m, 32, 12, 9, 2, 4, 'y');
  barrel(m, 16, 7, 0, 4, 1.6);
  // 廃村の瓦礫から担いで戻った鉄くずの山（庭の手前、日の当たる所）。錆びた板や折れた刃の束で、鉄が廃村から来て打ち直されると分かる。
  // 看板は掲げない：お金も商いもなく、皆が顔見知りの集落では、客に知らせる印が要らない。
  m.ell(23, 21, 0, 2.8, 1.8, 2.4, (x, y, z) => {
    const r = hh(x, y, z, S + 8);
    return r < 0.45 ? jit(C.rust, x, y, z, 0.12) : r < 0.75 ? shade(C.rust, 0.7) : ironC(x, y, z);
  });
  for (const [x, y, len] of [[21, 20, 4], [24, 22, 3], [25, 20, 4]] as const) for (let k = 0; k < len; k++) m.put(x + (k >> 1), y, 2 + (k & 1), k % 3 === 0 ? C.rust : shade(C.iron, 1.2));

  if (tier >= 1) {
    // 二段目：二つ目の金床（小屋の中）と、南の軒先に打ち上がった剣の掛け台。
    m.cyl(7, 17, 0, 3, 1.6, (x, y, z) => (z === 3 ? jit(0x6a563c, x, y, z, 0.08) : pick(C.bark, x, y, z)));
    m.box(5, 16, 4, 9, 18, 5, (_x, _y, z) => (z === 5 ? C.anvilFace : C.ironDark));
    m.box(3, 21, 7, 9, 21, 7, C.timber[1]);
    m.box(3, 21, 0, 3, 21, 7, C.timber[0]);
    m.box(9, 21, 0, 9, 21, 7, C.timber[0]);
    for (let x = 4; x <= 8; x++) {
      m.box(x, 21, 1, x, 21, 5, C.blade);
      m.put(x, 21, 6, C.gold);
    }
  }
  if (tier >= 2) {
    // 三段目：庭の南東に鎧掛け（兜・板金の鎧・盾）と、炉の脇の大きなふいご。
    m.box(24, 22, 0, 24, 22, 9, C.timber[0]);
    m.box(23, 22, 5, 25, 22, 8, (x, _y, z) => (z === 5 ? C.leather : (x + z) % 2 === 0 ? shade(C.iron, 1.7) : shade(C.iron, 1.3)));
    m.box(24, 22, 9, 24, 22, 10, shade(C.iron, 1.8));
    m.put(24, 22, 11, C.gold);
    // 立て掛けた盾（赤く塗り、金の鋲）
    for (let y = 21; y <= 23; y++) for (let z = 1; z <= 5; z++) if (Math.hypot(y - 22, z - 3) <= 2.1) m.put(21, y, z, y === 22 && z === 3 ? C.gold : Math.hypot(y - 22, z - 3) > 1.5 ? C.ironDark : C.shieldRed);
    m.box(30, 3, 1, 32, 10, 4, (x, y, z) => (x === 32 ? C.timber[0] : jit(C.leather, x, y, z, 0.1)));
    m.light(fcx + 0.5, fcy + 0.5, fz + 2, 90);
  }
  return m;
}

// ---------------------------------------------------------------------------
// 廃村の瓦礫（主人公が鉄を漁る）。variant 1 は漁り尽くした跡。
// ---------------------------------------------------------------------------

function salvagePile(variant = 0): VoxelModel {
  const m = new VoxelModel(12, 10, 6);
  const S = 2100;
  const spent = variant === 1;
  // 崩れた石と土
  m.ell(6, 5, 0, 5.2, 4.2, spent ? 1.4 : 2.4, (x, y, z) => {
    const r = hh(x, y, z, S);
    if (r < 0.25) return jit(pick(C.stoneDark, x, y, z), x, y, z, 0.08);
    if (r < 0.5) return jit(pick(C.stone, x, y, z), x, y, z, 0.08);
    return jit(pick(C.ash, x, y, z), x, y, z, 0.1);
  });
  // 焦げた梁
  m.beam([1, 2, 1], [10, 7, spent ? 1 : 3], 0.6, (x, y, z) => pick(C.char, x, y, z));
  if (!spent) {
    m.beam([3, 8, 1], [8, 1, 4], 0.5, (x, y, z) => (hh(x, y, z, S) < 0.5 ? C.timber[2] : pick(C.char, x, y, z)));
    // 錆びた鉄（鍋・蝶番・折れた刃）
    for (const [x, y, z] of [[4, 4, 3], [5, 4, 3], [8, 6, 3], [7, 3, 4], [3, 6, 2], [9, 4, 2]] as const) m.put(x, y, z, hh(x, y, z, S) < 0.5 ? C.rust : ironC(x, y, z));
    m.box(6, 5, 3, 7, 5, 3, shade(C.rust, 1.25));
  }
  return m;
}

// ---------------------------------------------------------------------------
// 墓地の区画
// ---------------------------------------------------------------------------

/** 墓地の区画。v は埋まった墓の数（0..6、北に三つ・南に三つ）。 */
function graveplot(v: number): VoxelModel {
  const m = new VoxelModel(28, 20, 6);
  const S = 1001;
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const inside = x > 0 && x < m.w - 1 && y > 0 && y < m.d - 1;
      const c = inside ? pick([0x3a3f2c, 0x353a28, 0x404530, 0x3b3626], x, y, S) : mix(pick(C.soil, x, y, S), 0x3a3f2c, 0.5);
      m.put(x, y, 0, jit(c, x, y, 0, 0.08));
    }
  const slots: [number, number][] = [[6, 6], [14, 6], [22, 6], [6, 13.5], [14, 13.5], [22, 13.5]];
  slots.forEach(([cx, cy], i) => {
    if (i >= v) {
      // 空いた区画：草の間に、杭と縄の跡だけ。
      m.put(Math.round(cx - 2), Math.round(cy - 1), 1, C.wood[3]);
      m.put(Math.round(cx + 2), Math.round(cy - 1), 1, C.wood[3]);
      return;
    }
    // 盛り土の墓と、木の墓標（新しい墓ほど土の色が明るい）。
    const fresh = i === v - 1;
    m.ell(cx, cy + 0.5, 0.3, 1.6, 2.8, 1.4, (x, y, z) => jit(pick(fresh ? [0x4e4032, 0x54453a] : [0x3d3227, 0x43372b, 0x382e24], x, y, z), x, y, z, 0.08));
    const mx = Math.round(cx), my = Math.round(cy - 3.5);
    const stone = i % 3 === 1;
    if (stone) {
      m.box(mx - 1, my, 1, mx + 1, my, 4, (x, y, z) => jit(pick(C.stone, x, y, z), x, y, z, 0.06));
      m.put(mx, my, 5, jit(C.stone[1], mx, my, 5, 0.06));
    } else {
      m.box(mx, my, 1, mx, my, 5, (x, y, z) => woodC(x, y, z, C.woodGrey));
      m.box(mx - 1, my, 4, mx + 1, my, 4, (x, y, z) => woodC(x, y, z, C.woodGrey));
    }
    if (fresh) for (let k = 0; k < 3; k++) m.put(cx - 1 + k, cy + 2, 1, 0x6a5a3a); // 供えた花
  });
  // 柵（南に入り口）
  for (let x = 0; x < m.w; x++)
    for (const y of [0, m.d - 1]) {
      if (y === m.d - 1 && x >= 12 && x <= 15) continue;
      graveFence(m, x, y, x % 4 === 0, S);
    }
  for (let y = 1; y < m.d - 1; y++) for (const x of [0, m.w - 1]) graveFence(m, x, y, y % 4 === 0, S);
  m.box(11, m.d - 1, 1, 11, m.d - 1, 4, C.timber[0]);
  m.box(16, m.d - 1, 1, 16, m.d - 1, 4, C.timber[0]);
  return m;
}

/** 灰の碑。v は刻まれた名の多さの段（0〜6）。名が増えるほど、石を継ぎ足して高くなる。 */
function ashStele(v: number): VoxelModel {
  const m = new VoxelModel(12, 8, 26);
  const S = 1101;
  // 継ぎ足した石の段（四段目から一段ごとに 3 高くなる）。
  const extra = Math.max(0, v - 3) * 3;
  const top = 11 + extra;
  // 煤けた台石と、焼き場の黒い跡。
  for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) m.put(x, y, 0, jit(pick(C.char, x, y, S), x, y, 0, 0.1));
  m.box(2, 2, 1, 9, 5, 1, (x, y, z) => jit(pick(C.stoneDark, x, y, z), x, y, z, 0.05));
  m.box(4, 3, 2, 7, 4, top, (x, y, z) => masonry(x, z, S, x, y, { soot: z > 11 ? 0.2 : 0.5 }));
  // 継ぎ目（新しい石は煤が薄い）。
  for (let z = 12; z <= top; z += 3) m.box(4, 3, z, 7, 4, z, (x, y, zz) => jit(C.stoneDark[1], x, y, zz, 0.05));
  m.box(4, 3, top + 1, 7, 4, top + 1, (x, y, z) => jit(C.stoneLight[0], x, y, z, 0.05));
  // 刻まれた名（南の面に、明るい刻み）。
  const rows = Math.min(3, v) * 3 + extra;
  for (let r = 0; r < rows; r++) {
    const z = top - 1 - r;
    if (z < 2) break;
    for (let x = 4; x <= 7; x++) if (hh(x, r, 3, S) < 0.6) m.put(x, 5, z, 0x8e887a);
  }
  // 灰の小山
  m.put(1, 6, 1, C.ash[0]); m.put(2, 6, 1, C.ash[1]); m.put(10, 1, 1, C.ash[2]);
  return m;
}

/** 集落を守って倒れた騎士の剣（聖堂の前に立てる）：小石を積んだ根元に、切っ先を地に刺した剣と、結んだ布。 */
function keepSword(): VoxelModel {
  const m = new VoxelModel(10, 8, 18);
  const S = 1151;
  // 根元の小石の山
  for (let y = 1; y <= 6; y++)
    for (let x = 2; x <= 7; x++) {
      const d = Math.hypot(x - 4.5, y - 3.5);
      if (d > 2.8) continue;
      m.put(x, y, 0, jit(pick(C.stone, x, y, S), x, y, 0, 0.08));
      if (d < 1.8) m.put(x, y, 1, jit(pick(C.stoneLight, x, y, S), x, y, 1, 0.08));
    }
  // 刃（少し曇った鋼）と、樋の暗い筋
  m.box(4, 3, 2, 5, 3, 12, (x, _y, z) => jit(x === 4 ? 0xc4c4cc : 0x9a9aa4, x, 3, z, 0.04));
  // 鍔・柄・柄頭
  m.box(2, 3, 13, 7, 3, 13, C.iron);
  m.box(4, 3, 14, 5, 3, 16, C.leather);
  m.put(4, 3, 17, C.bronze); m.put(5, 3, 17, C.bronze);
  // 鍔に結んだ布（色あせた赤）
  m.put(6, 4, 12, 0x6a3a32); m.put(6, 4, 11, 0x5c3229); m.put(7, 4, 10, 0x4f2c25);
  return m;
}

/** 行方知れずの騎士の最期の野営地：倒れた天幕・冷えた焚き火・地に刺した剣。 */
function knightCamp(): VoxelModel {
  const m = new VoxelModel(30, 24, 12);
  const S = 1201;
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const d = Math.hypot(x - 15, y - 12);
      if (d < 11 + hh(x, y, 0, S) * 2) m.put(x, y, 0, jit(pick(C.soil, x, y, S), x, y, 0, 0.08));
    }
  // 焚き火の石の輪と炭。
  for (let a = 0; a < 8; a++) m.put(Math.round(17 + Math.cos(a * 0.785) * 2.5), Math.round(14 + Math.sin(a * 0.785) * 2), 1, pick(C.stone, a, 0, S));
  m.put(17, 14, 1, C.char[0]); m.put(16, 14, 1, C.char[2]); m.put(17, 13, 1, C.ash[1]);
  // 倒れた天幕：斜めの布と折れた支柱。
  // 片側の支柱が折れて、布がくさび形に垂れ下がっている。
  for (let y = 4; y <= 11; y++)
    for (let x = 3; x <= 12; x++) {
      const top = Math.max(1, Math.round(6 - Math.abs(x - 5) * (x < 5 ? 1.6 : 0.7) - (y - 4) * 0.25));
      for (let z = 1; z <= top; z++) {
        const edge = z === top || y === 4 || y === 11;
        if (!edge && x > 3 && x < 12) continue;
        if (hh(x, y, z, S) < 0.06) continue;
        const shadeK = x > 5 ? 0.85 : 1;
        m.put(x, y, z, jit(shade(mix(0x7a6e56, 0x4e4a40, hh(x, y, 2, S) * 0.5), shadeK), x, y, z, 0.06));
      }
    }
  m.box(4, 6, 1, 4, 6, 7, C.wood[2]);
  m.box(5, 9, 1, 9, 9, 1, C.wood[3]);
  // 欠けた鞘と、地に刺した剣。
  m.box(20, 6, 1, 24, 6, 1, C.leather);
  m.box(22, 18, 1, 22, 18, 9, 0x8a8a90);
  m.box(21, 18, 7, 23, 18, 7, C.iron);
  m.put(22, 18, 10, C.bronze);
  // 焦げ茶の陣羽織の切れ端。
  m.put(23, 17, 6, 0x5c3a30); m.put(23, 17, 5, 0x4f3229);
  return m;
}

function graveFence(m: VoxelModel, x: number, y: number, post: boolean, s: number): void {
  if (post) {
    m.box(x, y, 1, x, y, 3, (xx, yy, z) => timberC(xx, yy, z));
    return;
  }
  if (hh(x, y, 0, s) < 0.08) return;
  m.put(x, y, 2, jit(shade(C.wood[(x + y) % 5], 0.85), x, y, 2, 0.08));
}

// ---------------------------------------------------------------------------
// 木
// ---------------------------------------------------------------------------

type V3 = [number, number, number];

/** 葉の塊。中身は詰めず、外側の殻だけ置く。 */
function foliage(m: VoxelModel, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: (x: number, y: number, z: number, t: number) => number, s: number): void {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const rough = 0.82 + vn(x, y, z, 2.2, s) * 0.36;
        if (d > rough || d < rough - 0.45) continue;
        if (d > rough - 0.12 && hh(x, y, z, s) < 0.35) continue;
        if (m.get(x, y, z) && hh(x, y, z, s + 1) < 0.5) continue;
        m.put(x, y, z, color(x, y, z, dz));
      }
}

/**
 * 季節の木の姿：広葉樹だけ、春は明るい若葉と花、夏は濃い緑、秋は紅葉、冬は裸の枝になる。
 * 針葉樹・枯れ木・焼けた木は季節で変わらない（冬の雪は、どの物にも焼く時に積もらせる。snowCover）。
 */
export function treeVariant(base: number, season: number): number {
  return base <= 2 ? 8 + base + season * 8 : base;
}

/**
 * 冬：上を向いた面に雪を積もらせる（ところどころ地が覗く）。どの物にも、焼く前に掛ける（stack.ts）。
 * level は雪の深さ（0..1）で、浅いほど地の覗く所が多い。
 */
export function snowCover(m: VoxelModel, seed: number, level = 1): void {
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      for (let z = m.h - 1; z >= 0; z--) {
        const v = m.get(x, y, z);
        if (!v) continue;
        // 燃えている炭（篝火・焚き火・鍛冶の炉）には積もらない。
        const rgb = v & 0xffffff;
        if (rgb === C.ember || rgb === C.emberHot || rgb === C.forgeHot || rgb === C.forgeCore) break;
        // 風で吹き溜まる所と、吹き払われる所（一様に塗らない）。
        if (hh(x, y, 0, seed) < 0.2 + (1 - level) * 0.55 + (vn(x, y, 0, 3, seed) - 0.5) * 0.3) break;
        const c = mix(0xd4d8dc, 0xb8c0cc, hh(x, y, z, seed + 1) * 0.6);
        // 雪を載せても板屋根の傾きは残す。
        m.put(x, y, z, m.shingleRoof && matOf(v) === MAT.shingle ? withMat(c, MAT.snowShingle) : c);
        break;
      }
    }
}

function broadleaf(v: number, season = -1): VoxelModel {
  const size = [[22, 22, 34], [24, 24, 38], [20, 20, 30]][v];
  const m = new VoxelModel(size[0], size[1], size[2]);
  const R = rng(1100 + v * 17);
  const S = 1100 + v;
  const cx = size[0] / 2 - 0.5, cy = size[1] / 2 - 0.5;
  const trunkH = size[2] * 0.48;
  const lean: V3 = [(R() - 0.5) * 2.4, (R() - 0.5) * 2.4, trunkH];
  const barkC = (x: number, y: number, z: number): number => {
    let c = jit(pick(C.bark, x, y, z >> 1), x, y, z, 0.08);
    if (vn(x, y, z, 3, S) > 0.68 && z < 10) c = mix(c, C.moss[0], 0.5);
    return c;
  };
  m.beam([cx, cy, 0], [cx + lean[0] * 0.5, cy + lean[1] * 0.5, trunkH * 0.5], 1.6, barkC);
  m.beam([cx + lean[0] * 0.5, cy + lean[1] * 0.5, trunkH * 0.5], [cx + lean[0], cy + lean[1], trunkH], 1.2, barkC);
  // 根張り
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + R();
    m.beam([cx, cy, 1.5], [cx + Math.cos(a) * 3.6, cy + Math.sin(a) * 3.6, 0], 0.7, barkC);
  }
  // 季節なし（-1）は前からの姿。春は紅葉なし、夏は少し、秋はほとんどが紅葉。
  const autumn = season === 0 ? 0 : season === 1 ? 0.03 : season === 2 ? 0.8 : [0.08, 0.5, 0.18][v];
  const leafC = (x: number, y: number, z: number, t: number): number => {
    const n = vn(x, y, z, 4, S + 7);
    let c = n < autumn ? pick(season === 2 ? C.autumnBright : C.autumn, x, y, z) : pick(C.leaf, x, y, z);
    // 春：明るい若葉と、木によって淡い花。
    if (season === 0) {
      c = mix(c, 0x6a7a38, 0.32);
      // 花をつけるのは、三つの姿のうち一つだけ（森が一面に白くならないように）。
      if (v === 0 && hh(x, y, z, S + 9) < 0.09) c = hh(x, y, z, S + 10) < 0.5 ? 0xb39598 : 0xbcaea4;
    }
    c = shade(c, 0.85 + (t + 1) * 0.12);
    if (n > 0.85) c = shade(c, 0.85);
    return jit(c, x, y, z, 0.06);
  };
  const top: V3 = [cx + lean[0], cy + lean[1], trunkH];
  const blobs: [V3, number][] = [];
  const nb = 5 + Math.floor(R() * 2);
  const maxR = Math.min(size[0], size[1]) / 2 - 4.5;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + R() * 0.6;
    const rr = maxR * (0.55 + R() * 0.4);
    const end: V3 = [top[0] + Math.cos(a) * rr, top[1] + Math.sin(a) * rr, trunkH + 2 + R() * (size[2] - trunkH - 12)];
    const start: V3 = [cx + lean[0] * 0.7, cy + lean[1] * 0.7, trunkH * (0.6 + R() * 0.35)];
    m.beam(start, end, 0.7, barkC);
    blobs.push([end, 3.6 + R() * 1.8]);
  }
  blobs.push([[top[0], top[1], size[2] - 8], 6]);
  if (season === 3) {
    // 冬：葉を落とした裸の枝。枝先から細い小枝を広げる。
    for (const [p] of blobs) {
      for (let i = 0; i < 3; i++) {
        const a = R() * Math.PI * 2;
        m.beam(p, [p[0] + Math.cos(a) * 3.2, p[1] + Math.sin(a) * 3.2, p[2] + 1 + R() * 2.5], 0.45, barkC);
      }
    }
    return m;
  }
  for (const [p, r] of blobs) foliage(m, p[0], p[1], p[2], r * 1.25, r * 1.25, r * 0.95, leafC, S);
  foliage(m, top[0], top[1], trunkH + 6, maxR + 1.5, maxR + 1.5, 6.5, leafC, S + 3);
  return m;
}

function conifer(v: number): VoxelModel {
  const size = v === 0 ? [16, 16, 44] : [14, 14, 36];
  const m = new VoxelModel(size[0], size[1], size[2]);
  const S = 1200 + v;
  const cx = size[0] / 2 - 0.5, cy = size[1] / 2 - 0.5;
  const H = size[2] - 1;
  m.cyl(cx, cy, 0, H - 4, 1.0, (x, y, z) => jit(pick(C.bark, x, y, z), x, y, z, 0.08));
  m.cyl(cx, cy, 0, 1, 1.7, (x, y, z) => jit(pick(C.bark, x, y, z), x, y, z, 0.08));
  const z0 = v === 0 ? 5 : 4;
  const R0 = size[0] / 2 - 0.6;
  const tierH = v === 0 ? 6 : 5;
  for (let z = z0; z <= H; z++) {
    const t = (z - z0) / (H - z0);
    const tf = ((z - z0) % tierH) / tierH;
    const r = Math.max(0.6, R0 * (1 - t * 0.92) * (1 - 0.55 * tf) + 0.5);
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const rough = r * (0.85 + vn(x, y, z, 2, S) * 0.3);
        if (d > rough || d < rough - 2.2) continue;
        if (d > rough - 0.7 && hh(x, y, z, S) < 0.3) continue;
        let c = pick(C.conifer, x, y, z);
        c = shade(c, 1.12 - tf * 0.4);
        if (hh(x, y, z, S + 1) < 0.04) c = 0x3c3a2e; // 枯れ枝
        m.put(x, y, z, jit(c, x, y, z, 0.07));
      }
  }
  m.put(Math.round(cx), Math.round(cy), H, C.conifer[2]);
  return m;
}

function deadTree(v: number): VoxelModel {
  const size = v === 0 ? [20, 20, 36] : [22, 22, 26];
  const m = new VoxelModel(size[0], size[1], size[2]);
  const R = rng(1300 + v * 31);
  const S = 1300 + v;
  const cx = size[0] / 2 - 0.5, cy = size[1] / 2 - 0.5;
  const col = (x: number, y: number, z: number): number => {
    let c = jit(pick(C.deadBark, x, y, z >> 1), x, y, z, 0.08);
    if (hh(x, y, z, S) < 0.12) c = shade(c, 0.7);
    if (z < 6 && vn(x, y, z, 2.5, S) > 0.65) c = mix(c, C.moss[2], 0.5);
    return c;
  };
  const branch = (p: V3, dir: V3, len: number, r: number, depth: number): void => {
    let cur = p;
    const segs = Math.max(2, Math.round(len / 3));
    let d = dir;
    for (let i = 0; i < segs; i++) {
      d = [d[0] + (R() - 0.5) * 0.7, d[1] + (R() - 0.5) * 0.7, d[2] + (R() - 0.5) * 0.3];
      const n = Math.hypot(d[0], d[1], d[2]);
      d = [d[0] / n, d[1] / n, d[2] / n];
      const step = len / segs;
      const nx: V3 = [cur[0] + d[0] * step, cur[1] + d[1] * step, cur[2] + d[2] * step];
      nx[0] = Math.max(1, Math.min(size[0] - 2, nx[0]));
      nx[1] = Math.max(1, Math.min(size[1] - 2, nx[1]));
      nx[2] = Math.min(size[2] - 1, nx[2]);
      const rr = r * (1 - (i / segs) * 0.45);
      m.beam(cur, nx, rr, col);
      if (depth > 0 && i >= 1 && R() < 0.55) {
        const a = R() * Math.PI * 2;
        branch(nx, [Math.cos(a), Math.sin(a), 0.4 + R() * 0.6], len * 0.6, rr * 0.55 < 0.75 ? 0.5 : rr * 0.55, depth - 1);
      }
      cur = nx;
    }
  };
  if (v === 0) {
    branch([cx, cy, 0], [0.15, -0.1, 1], 24, 1.5, 0);
    const mid: V3 = [cx + 1, cy - 0.5, 13];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + R();
      branch([mid[0], mid[1], mid[2] + i * 2.2], [Math.cos(a), Math.sin(a), 0.7], 10 + R() * 4, 0.75, 2);
    }
  } else {
    // 雷に裂かれた低い幹
    branch([cx - 1, cy, 0], [-0.4, 0.1, 1], 15, 1.5, 1);
    branch([cx + 1, cy, 0], [0.5, -0.2, 1], 13, 1.4, 1);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + R();
      branch([cx, cy, 8 + i * 2], [Math.cos(a), Math.sin(a), 0.2], 9, 0.7, 1);
    }
    m.ell(cx, cy, 6, 1.2, 1.2, 3, 0x2a2420); // 裂け目の焦げ
  }
  // 根
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + R() * 0.6;
    m.beam([cx, cy, 1.5], [cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 0], 0.7, col);
  }
  return m;
}

function tree(v: number): VoxelModel {
  if (v <= 2) return broadleaf(v);
  if (v <= 4) return conifer(v - 3);
  return deadTree(v - 5);
}

// ---------------------------------------------------------------------------
// 岩・切り株・茂み
// ---------------------------------------------------------------------------

function rock(v: number): VoxelModel {
  const size = [[9, 8, 6], [12, 10, 8], [15, 13, 10]][v];
  const m = new VoxelModel(size[0], size[1], size[2]);
  const R = rng(1400 + v * 13);
  const S = 1400 + v;
  const blobs: [number, number, number, number, number, number][] = [];
  const nb = 2 + v;
  for (let i = 0; i < nb; i++) {
    const big = i === 0 ? 1 : 0.8;
    const rx = size[0] * (0.34 + R() * 0.1) * big, ry = size[1] * (0.34 + R() * 0.1) * big, rz = size[2] * (0.7 + R() * 0.25) * big;
    blobs.push([size[0] / 2 - 0.5 + (R() - 0.5) * size[0] * 0.3, size[1] / 2 - 0.5 + (R() - 0.5) * size[1] * 0.3, 0, rx, ry, rz]);
  }
  // 割れた面の向き（平面で削る）
  const cuts: [number, number, number, number][] = [];
  for (let i = 0; i < 3 + v; i++) {
    const a = R() * Math.PI * 2, b = 0.3 + R() * 0.9;
    cuts.push([Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b), 0.62 + R() * 0.2]);
  }
  const occ = (x: number, y: number, z: number): boolean => {
    let f = 0;
    for (const [bx, by, bz, rx, ry, rz] of blobs) {
      const dx = (x - bx) / rx, dy = (y - by) / ry, dz = (z - bz) / rz;
      f = Math.max(f, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    const nx = (x - size[0] / 2) / (size[0] / 2), ny = (y - size[1] / 2) / (size[1] / 2), nz = z / size[2];
    for (const [a, b, c, k] of cuts) if (nx * a + ny * b + nz * c > k) return false;
    return f + (vn(x, y, z, 2.5, S) - 0.5) * 0.25 > 0.02;
  };
  for (let z = 0; z < size[2]; z++)
    for (let y = 0; y < size[1]; y++)
      for (let x = 0; x < size[0]; x++) if (occ(x, y, z)) {
        const n = vn(x, y, z, 4, S + 1);
        let c = n < 0.38 ? C.stoneDark[1] : n < 0.62 ? C.stone[1] : C.stone[2];
        if (z % 3 === 0 && vn(x, y, 0, 3, S + 5) > 0.5) c = shade(c, 0.9); // 層理
        if (hh(x, y, z, S) < 0.04) c = 0x7c7d70; // 地衣
        m.put(x, y, z, jit(c, x, y, z, 0.05));
      }
  mossTops(m, 0.3, S + 2);
  // 根元の苔と草
  for (let y = 0; y < size[1]; y++)
    for (let x = 0; x < size[0]; x++) {
      if (m.get(x, y, 0)) continue;
      const adj = m.get(x + 1, y, 0) || m.get(x - 1, y, 0) || m.get(x, y + 1, 0) || m.get(x, y - 1, 0);
      if (adj && hh(x, y, 0, S) < 0.5) m.put(x, y, 0, jit(pick(C.moss, x, y, 0), x, y, 0, 0.1));
    }
  return m;
}

function stump(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, v === 0 ? 5 : 8);
  const S = 1500 + v;
  const cx = 4, cy = 4;
  const top = v === 0 ? 3 : 4;
  m.cyl(cx, cy, 0, top, 2.4, (x, y, z) => jit(pick(C.bark, x, y, z), x, y, z, 0.08));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.25 + 0.3;
    m.beam([cx, cy, 1.2], [cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 0], 0.6, (x, y, z) => jit(pick(C.bark, x, y, z), x, y, z, 0.08));
  }
  if (v === 0) {
    // 切り口の年輪と刺さった斧
    m.cyl(cx, cy, top, top, 2.0, (x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      return Math.round(d * 1.5) % 2 ? 0x6e5a42 : 0x7c6850;
    });
    m.put(cx, cy, top, 0x5a4734);
    m.box(5, 3, top + 1, 6, 3, top + 1, C.iron);
    m.beam([5, 3, top + 1], [7.5, 3, top + 1.5], 0.5, C.wood[2]);
  } else {
    // 折れた幹のぎざぎざ
    for (let y = 1; y <= 7; y++)
      for (let x = 1; x <= 7; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 2.4) continue;
        const hgt = top + Math.floor(hh(x, y, 0, S) * 3.5 + (x - cx) * 0.4);
        for (let z = top + 1; z <= hgt; z++) m.put(x, y, z, d > 1.6 ? pick(C.bark, x, y, z) : (z === hgt ? 0x7a6650 : 0x5e4c3a));
      }
    mossTops(m, 0.3, S);
  }
  return m;
}

function bush(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 7);
  const S = 1600 + v;
  const R = rng(S);
  if (v === 0) {
    const leafC = (x: number, y: number, z: number, t: number): number => jit(shade(pick(C.leaf, x, y, z), 0.85 + (t + 1) * 0.12), x, y, z, 0.07);
    foliage(m, 4, 4, 2.5, 3.6, 3.4, 2.8, leafC, S);
    foliage(m, 3, 5, 2, 2.2, 2.2, 2, leafC, S + 1);
    for (let i = 0; i < 4; i++) {
      const x = Math.round(2 + R() * 5), y = Math.round(2 + R() * 5);
      const z = groundTop(m, x, y);
      if (z > 0) m.put(x, y, z, pick(C.autumn, i, 0, S));
    }
    // 中を少し埋める
    m.ell(4, 4, 1.5, 2, 2, 1.5, C.leaf[3]);
  } else {
    // 茨（枯れかけの枝に暗い実）
    for (let i = 0; i < 12; i++) {
      const a = R() * Math.PI * 2;
      const len = 2.5 + R() * 1.5;
      m.beam([4, 4, 0], [4 + Math.cos(a) * len, 4 + Math.sin(a) * len, 2 + R() * 4], 0.5, (x, y, z) => jit(0x4a3a2e, x, y, z, 0.1));
    }
    for (let i = 0; i < 40; i++) {
      const x = Math.round(1 + R() * 6), y = Math.round(1 + R() * 6), z = Math.round(1 + R() * 4);
      const near = m.get(x + 1, y, z) || m.get(x - 1, y, z) || m.get(x, y + 1, z) || m.get(x, y - 1, z) || m.get(x, y, z - 1);
      if (!near) continue;
      m.put(x, y, z, i % 7 === 0 ? 0x4a1e22 : pick([0x3d4530, 0x4a4a30, 0x56503a], x, y, z));
    }
  }
  return m;
}

// ---------------------------------------------------------------------------
// 墓石
// ---------------------------------------------------------------------------

function gravestone(v: number): VoxelModel {
  const m = new VoxelModel(7, 4, 10);
  const S = 1700 + v;
  const st = (x: number, y: number, z: number): number => {
    let c = jit(pick(C.stone, x, z, S), x, y, z, 0.06);
    if (vn(x, y, z, 2, S) > 0.66) c = mix(c, pick(C.moss, x, y, z), 0.6);
    if (hh(x, y, z, S + 1) < 0.05) c = 0x868676; // 地衣
    return c;
  };
  // 盛り土
  m.box(1, 0, 0, 5, 3, 0, (x, y, z) => jit(pick(C.soil, x, y, z), x, y, z, 0.08));
  if (v === 0) {
    for (let z = 0; z <= 8; z++)
      for (let x = 1; x <= 5; x++) {
        if (z >= 7 && (x === 1 || x === 5)) continue;
        if (z === 8 && (x === 2 || x === 4)) continue;
        for (let y = 1; y <= 2; y++) m.put(x, y, z, st(x, y, z));
      }
    // 刻み（読めない銘）
    for (const [x, z] of [[2, 6], [3, 6], [4, 6], [2, 4], [3, 4], [4, 4], [2, 3], [3, 3]]) m.put(x, 2, z, shade(C.stone[3], 0.72));
  } else if (v === 1) {
    // 石の十字
    m.box(2, 1, 0, 4, 2, 0, st);
    m.box(3, 1, 1, 3, 2, 8, st);
    m.box(1, 1, 6, 5, 2, 6, st);
    m.box(2, 1, 5, 4, 2, 7, (x, y, z) => (x === 3 || z === 6 ? st(x, y, z) : 0));
    for (const [x, z] of [[2, 7], [4, 7], [2, 5], [4, 5]]) m.put(x, 1, z, st(x, 1, z)); // 環
  } else if (v === 2) {
    // 折れた墓石と倒れた破片
    for (let x = 1; x <= 5; x++) {
      const top = 3 + Math.floor(hh(x, 0, 0, S) * 2.5) + (x < 3 ? 1 : 0);
      for (let z = 0; z <= top; z++) for (let y = 1; y <= 1; y++) m.put(x, y, z, st(x, y, z));
      m.put(x, 2, 0, st(x, 2, 0));
    }
    m.box(1, 3, 0, 4, 3, 1, st);
    m.put(5, 3, 0, shade(C.stone[1], 0.9));
  } else {
    // 傾いた墓石
    for (let z = 0; z <= 7; z++) {
      const off = Math.round(z * 0.3);
      for (let x = 1; x <= 5; x++) {
        if (z >= 7 && (x === 1 || x === 5)) continue;
        const xx = x + Math.round(z * 0.15);
        m.put(xx, 1 + off, z, st(xx, 1, z));
        m.put(xx, 0 + off, z, st(xx, 0, z));
      }
    }
    m.put(3, 3, 1, C.soil[2]);
  }
  return m;
}

// ---------------------------------------------------------------------------
// 廃村の残骸
// ---------------------------------------------------------------------------

function sootStone(u: number, z: number, s: number, x: number, y: number, top: number): number {
  let c = masonry(u, z, s, x, y, { moss: 0.6, soot: 0.3 });
  const burn = Math.max(0, (z - top * 0.3) / Math.max(1, top));
  if (vn(x, y, z, 3, s + 4) < 0.25 + burn * 0.6) c = mix(c, C.char[1], 0.4 + burn * 0.3);
  return c;
}

function charBeam(m: VoxelModel, a: V3, b: V3, r = 0.6): void {
  m.beam(a, b, r, (x, y, z) => {
    let c = pick(C.char, x, y, z);
    if (hh(x, y, z, 77) < 0.03) c = 0x4a2a1a; // 燠火の跡
    if (hh(x, y, z, 78) < 0.15) c = C.timber[1];
    return c;
  });
}

function ashFloor(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, s: number): void {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const n = vn(x, y, 0, 3, s);
      m.put(x, y, 0, jit(n < 0.45 ? pick(C.char, x, y, 0) : n < 0.7 ? pick(C.ash, x, y, 0) : pick(C.soil, x, y, 0), x, y, 0, 0.07));
    }
}

function ruin(v: number): VoxelModel {
  const m = new VoxelModel(30, 26, 18);
  const S = 1800 + v;
  const R = rng(S);
  if (v === 0) {
    // 崩れた石の家：壁は不揃い、屋根の梁が中に落ちている
    const x0 = 4, y0 = 4, x1 = 25, y1 = 20;
    ashFloor(m, x0, y0, x1, y1, S);
    walls(m, x0, y0, x1, y1, 0, 15, (u, z, len, face, x, y) => {
      const k = face === 's' || face === 'n' ? x : y;
      const base = face === 'n' ? 11 : face === 'w' ? 13 : face === 'e' ? 6 : 4;
      const top = base + Math.floor(vn(k, face.charCodeAt(0), 0, 3, S) * 6) - (Math.abs(u - len / 2) < 3 && face === 's' ? 5 : 0);
      if (z > top) return 0;
      if (face === 's' && u >= 8 && u <= 10 && z <= 5) return 0; // 戸口
      return sootStone(u, z, S, x, y, 15);
    });
    // 西の妻壁の三角（焼け残り）
    for (let y = y0; y <= y1; y++) for (let z = 13; z <= 13 + Math.min(y - y0, y1 - y) * 0.6 && z < 17; z++) if (y < 15) m.put(x0, y, z, sootStone(y, z, S, x0, y, 17));
    // 戸口の上のまぐさ（焦げ）
    m.box(x0 + 7, y1, 6, x0 + 11, y1, 6, C.char[0]);
    // 窓の穴
    for (const [x, y] of [[x0, 10], [x0, 11]]) for (let z = 6; z <= 8; z++) m.put(x, y, z, 0);
    // 落ちた梁
    charBeam(m, [x0 + 1, 8, 12], [x0 + 9, 13, 0], 0.7);
    charBeam(m, [x0 + 2, 15, 13], [x0 + 12, 9, 1], 0.6);
    charBeam(m, [x1 - 1, 6, 6], [x1 - 8, 18, 0], 0.6);
    charBeam(m, [x0, 12, 13], [x1 - 6, 12, 2], 0.6);
    // 瓦礫
    rubble(m, 17, 11, 4.5, 3.5, 2.5, S, 0.4);
    rubble(m, 15, 22.5, 4, 2, 2, S + 1, 0.2);
    rubble(m, 27, 12, 2, 4, 2.5, S + 2, 0.1);
    // 落ちたスレート
    for (let i = 0; i < 30; i++) {
      const x = Math.round(x0 + 1 + R() * (x1 - x0 - 2)), y = Math.round(y0 + 1 + R() * (y1 - y0 - 2));
      const z = groundTop(m, x, y) + 1;
      if (z < 4) m.put(x, y, z, pick(C.slate, i, 0, S));
    }
  } else if (v === 1) {
    // 焼け落ちた木骨の家：立ち残る煙突と柱
    const x0 = 5, y0 = 5, x1 = 24, y1 = 20;
    ashFloor(m, x0 - 1, y0 - 1, x1 + 1, y1 + 1, S);
    // 低い土台の石
    walls(m, x0, y0, x1, y1, 0, 2, (u, z, _l, face, x, y) => (face === 's' && u >= 9 && u <= 11 ? 0 : z === 2 && hh(x, y, 2, S) < 0.4 ? 0 : sootStone(u, z, S, x, y, 3)));
    // 煙突
    m.box(x1 - 3, y0 + 6, 0, x1 - 1, y0 + 9, 16, (x, y, z) => sootStone(x + y, z, S + 1, x, y, 16));
    m.box(x1 - 2, y0 + 7, 1, x1 - 2, y0 + 8, 4, 0x1a1715);
    for (let y = y0 + 6; y <= y0 + 9; y++) m.put(x1 - 3, y, 17, hh(y, 0, 0, S) < 0.6 ? C.stoneDark[0] : 0);
    // 焦げた柱（高さまちまち、一部傾く）
    const posts: [number, number][] = [[x0, y0], [x0 + 7, y0], [x0 + 14, y0], [x0, y1], [x0 + 7, y1], [x0 + 14, y1], [x1, y1], [x0, y0 + 8]];
    posts.forEach(([x, y], i) => {
      const hgt = 3 + Math.floor(hh(i, 0, 0, S) * 10);
      const lx = (hh(i, 1, 0, S) - 0.5) * 3, ly = (hh(i, 2, 0, S) - 0.5) * 3;
      charBeam(m, [x, y, 0], [x + lx, y + ly, hgt], 0.6);
    });
    // 残った梁の一本と崩れた屋根材
    charBeam(m, [x0, y0, 11], [x0 + 7, y0, 10], 0.5);
    charBeam(m, [x0 + 7, y1, 9], [x0 + 12, y1 - 6, 0], 0.6);
    charBeam(m, [x0 + 2, y0 + 2, 0], [x0 + 12, y0 + 10, 3], 0.6);
    for (let i = 0; i < 70; i++) {
      const x = Math.round(x0 + R() * (x1 - x0)), y = Math.round(y0 + R() * (y1 - y0));
      const z = groundTop(m, x, y) + 1;
      if (z < 3) m.put(x, y, z, hh(i, 0, 1, S) < 0.6 ? pick(C.char, i, 0, S) : shade(pick(C.thatch, i, 0, S), 0.5));
    }
    // ひっくり返った荷車の車輪と鍋
    for (let y = 21; y <= 25; y++) for (let x = 8; x <= 12; x++) { const d = Math.hypot(x - 10, y - 23); if (Math.abs(d - 1.9) < 0.6 || (d < 2 && (x === 10 || y === 23))) m.put(x, y, 1, d < 0.6 ? C.iron : pick(C.char, x, y, 1)); }
    m.ell(16, 13, 0.5, 1.3, 1.3, 1, C.ironDark);
    rubble(m, 26, 22, 2.5, 2, 1.5, S + 2, 0.5);
  } else {
    // 大きな石造りの館の角：窓の残った高い壁
    const x0 = 3, y0 = 3;
    ashFloor(m, x0, y0, 26, 22, S);
    // 北の壁（高い）と西の壁
    for (let x = x0; x <= 26; x++) {
      const top = Math.min(17, Math.floor(17 - Math.max(0, x - 12) * 0.9 + vn(x, 0, 0, 2, S) * 3));
      for (let z = 0; z <= top; z++) m.box(x, y0, z, x, y0 + 1, z, (xx, yy, zz) => sootStone(xx, zz, S, xx, yy, 17));
    }
    for (let y = y0; y <= 22; y++) {
      const top = Math.floor(16 - Math.max(0, y - 8) * 1.1 + vn(0, y, 0, 2, S) * 3);
      for (let z = 0; z <= top; z++) m.box(x0, y, z, x0 + 1, y, z, (xx, yy, zz) => sootStone(yy, zz, S + 1, xx, yy, 17));
    }
    // 尖頭の窓穴（北壁）
    for (let x = 7; x <= 9; x++) for (let z = 7; z <= 13; z++) if (z < 13 || x === 8) m.box(x, y0, z, x, y0 + 1, z, 0);
    for (const x of [6, 10]) m.box(x, y0 + 2, 6, x, y0 + 2, 6, C.stoneLight[0]);
    m.box(7, y0 + 2, 6, 9, y0 + 2, 6, C.stoneLight[1]);
    // 西壁の戸口
    for (let y = 11; y <= 13; y++) for (let z = 0; z <= 5; z++) m.box(x0, y, z, x0 + 1, y, z, 0);
    // 角の控え壁
    m.box(x0 - 2, y0 - 2, 0, x0 - 0, y0 - 0, 10, (x, y, z) => sootStone(x + y, z, S + 2, x, y, 10));
    // 床の一部に石畳
    for (let y = y0 + 2; y <= 15; y++) for (let x = x0 + 2; x <= 16; x++) if (vn(x, y, 0, 3, S + 3) > 0.45) m.put(x, y, 0, jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, 0, 0.06));
    // 倒れた柱と梁
    m.beam([18, 8, 1], [26, 16, 1], 1.2, (x, y, z) => jit(pick(C.stone, x, y, z), x, y, z, 0.08));
    charBeam(m, [x0 + 2, y0 + 2, 15], [16, 14, 0], 0.7);
    charBeam(m, [12, y0 + 2, 12], [20, 18, 0], 0.6);
    charBeam(m, [x0 + 2, 18, 8], [12, 21, 0], 0.5);
    rubble(m, 14, 6, 5, 2.5, 3, S, 0.3);
    rubble(m, 6, 19, 3, 4, 3.5, S + 1, 0.25);
    rubble(m, 23, 20, 3.5, 3, 2, S + 2, 0.4);
    // 錆びた鉄の燭台
    m.box(20, 12, 1, 20, 12, 5, C.rust);
    m.box(19, 12, 5, 21, 12, 5, C.ironDark);
    mossTops(m, 0.25, S + 6, 0, 0, 29, 25);
  }
  return m;
}

// ---------------------------------------------------------------------------
// 穢れた祭壇
// ---------------------------------------------------------------------------

function altar(): VoxelModel {
  const m = new VoxelModel(16, 12, 14);
  const S = 1900;
  const dark = (x: number, y: number, z: number): number => {
    let c = jit(pick(C.stoneDark, x >> 1, z, S), x, y, z, 0.06);
    if (vn(x, y, z, 2.5, S) > 0.7) c = mix(c, C.stain, 0.55);
    if (hh(x, y, z, S + 3) < 0.05) c = mix(c, 0x3a4030, 0.6);
    return c;
  };
  // 二段の基壇
  m.box(0, 0, 0, 15, 11, 0, (x, y, z) => (hh(x, y, 0, S) < 0.12 && (x === 0 || x === 15 || y === 0 || y === 11) ? 0 : dark(x, y, z)));
  m.box(1, 1, 1, 14, 10, 1, dark);
  // 祭壇の石
  m.box(4, 3, 2, 11, 8, 5, (x, y, z) => {
    let c = dark(x, y, z);
    // 側面を流れ落ちた黒い染み
    if ((y === 8 || y === 3 || x === 4 || x === 11) && vn(x + y, 0, 0, 1.5, S + 1) > 0.55) c = mix(C.stain, 0x241414, hh(x, y, z) * 0.6);
    return c;
  });
  m.box(3, 2, 6, 12, 9, 6, (x, y, z) => (x === 3 || x === 12 || y === 2 || y === 9 ? jit(C.stoneDark[0], x, y, z, 0.05) : dark(x, y, z)));
  // 天板の刻印（病んだ光）と血溜まり
  for (let y = 3; y <= 8; y++)
    for (let x = 4; x <= 11; x++) {
      const d = Math.hypot(x - 7.5, y - 5.5);
      if (Math.abs(d - 2.2) < 0.5) m.put(x, y, 6, C.sickly);
      else if (d < 1.2) m.put(x, y, 6, 0x2a1212);
    }
  m.put(7, 5, 7, shade(C.sickly, 0.8));
  m.light(7.5, 5.5, 7.5, 50);
  // 背後の歪んだ立石
  m.beam([7.5, 1.5, 2], [7, 1, 13], 1.3, (x, y, z) => {
    let c = jit(pick([0x3c3a37, 0x34322f, 0x43403b], x, y, z), x, y, z, 0.07);
    if (z > 5 && z % 3 === 0 && hh(x, y, z, S) < 0.4) c = C.sickly; // 刻まれた筋
    return c;
  });
  // 四隅の折れた柱と鎖
  const pillars: [number, number, number][] = [[1, 1, 7], [14, 1, 9], [1, 10, 5], [14, 10, 8]];
  for (const [x, y, hgt] of pillars) {
    m.box(x, y, 1, x, y, hgt, dark);
    m.put(x, y, hgt + 1, hh(x, y, 0, S) < 0.5 ? C.stoneDark[2] : 0);
  }
  m.beam([1, 1, 6], [4, 3, 4], 0.5, (x, y, z) => ((Math.round(x + y + z) % 2) ? C.ironDark : C.rust));
  m.beam([14, 1, 7], [11, 3, 4], 0.5, (x, y, z) => ((Math.round(x + y + z) % 2) ? C.ironDark : C.rust));
  // 蝋燭の燃えさし
  for (const [x, y] of [[3, 9], [12, 9], [3, 2], [12, 2], [5, 10]]) {
    m.put(x, y, 2, 0x8a8268);
    m.put(x, y, 3, hh(x, y, 0, S) < 0.5 ? 0x8a8268 : 0);
  }
  // 骨と頭蓋
  for (const [x, y] of [[6, 10], [9, 10], [13, 6], [2, 5]]) {
    m.box(x, y, 2, x + 1, y, 3, C.bone);
    m.put(x, y + (y > 6 ? 1 : 0), 2, shade(C.bone, 0.85));
    m.put(x, y, 3, x % 2 ? C.bone : shade(C.bone, 0.7));
  }
  m.beam([10, 11, 1], [13, 9, 1], 0.4, shade(C.bone, 0.9));
  m.beam([1, 7, 1], [3, 8, 1], 0.4, shade(C.bone, 0.9));
  // 病んだ苔
  mossTops(m, 0.2, S + 5, 0, 0, 15, 11, [0x4a5236, 0x5a6040, 0x5f6a3c]);
  return m;
}

// 第4段階の目印・新しい形（landmarks.ts）が使う部品。
export type { HomeDoor };
export { C, hh, jit, mix, vn, rng, ridgeCapC, spireFace, spireHip, spireCourses, type RoofInfo, masonry, walls, roof, roofColor, gables, rubble, charBeam, ashFloor, mossTops, groundTop, doorAt, windowAt, homeWindow, chimney, barrel, crate, woodpile, lantern, timberC, woodC, ironC, boards, plaster, sootStone, deadTree, foliage, buildHouseBody, FACE };
export type { HouseSpec, RoofSpec, Face };
