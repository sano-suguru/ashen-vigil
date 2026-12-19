// 第4段階（設計書 §17）のボクセルモデル：特別な場所と歴史の場所の目印、滅んだ町の目印、
// 土地の種類ごとの物（崖・薬草・葦・焼けた木・古戦場の残骸）、集落の性格ごとの家。
// どれも遠くから見分けがつくよう、形の輪郭（高さ・傾き・横への広がり）を変えてある。
import { VoxelModel, shade, pick, MAT, withMat, matOf } from '../render/voxel';
import { LAMP_CHAPEL } from '../game/constants';
import { PIER_W, PIER_D, PIER_H, PIER_LAND_ROW, PIER_X0, PIER_X1, PIER_Y1, PIER_DECK_Z, PIER_ROPE_X1, PIER_ROPE_Z, PIER_POSTS, PIER_BOXES, pierPartOf } from './pier';
import {
  C, hh, jit, mix, vn, rng, masonry, walls, roof, roofColor, rubble, charBeam, ashFloor, mossTops, groundTop, doorAt, windowAt, homeWindow, chimney,
  barrel, crate, woodpile, lantern, timberC, woodC, ironC, boards, sootStone, deadTree, buildHouseBody, gables, type HouseSpec, type RoofSpec, type HomeDoor,
  ridgeCapC, type RoofInfo,
} from './models';

type V3 = [number, number, number];

const WATER = [0x1b2628, 0x20302f, 0x182222, 0x24332f];
const REED = [0x6a6a3c, 0x5e6034, 0x76703e, 0x545a30];
const BRONZE = [0x6b5833, 0x5d4a2a, 0x7a6638, 0x4c5a3e];
const ROPE = 0x6e5e42;
const CLOTH = [0x4a3a32, 0x3e3230, 0x564038];
const BANNER = [0x6a2a24, 0x5a2420, 0x74302a];

function stoneC(x: number, y: number, z: number, s = 0): number {
  let c = jit(pick(C.stone, x >> 1, z >> 1, s), x, y, z, 0.06);
  if (vn(x, y, z, 3, s) > 0.7) c = mix(c, pick(C.moss, x, y, z), 0.5);
  return withMat(c, MAT.stone);
}
function boneC(x: number, y: number, z: number): number {
  let c = jit(C.bone, x, y, z, 0.08);
  if (hh(x, y, z, 5) < 0.15) c = shade(c, 0.82);
  return c;
}
function waterPlane(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, s: number): void {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (vn(x, y, 0, 5, s) < 0.25) continue;
      m.put(x, y, 0, jit(pick(WATER, x, y, s), x, y, 0, 0.05));
    }
}
function reeds(m: VoxelModel, n: number, s: number): void {
  const R = rng(s);
  for (let i = 0; i < n; i++) {
    const x = Math.round(R() * (m.w - 1)), y = Math.round(R() * (m.d - 1));
    if (m.get(x, y, 1)) continue;
    const h = 2 + Math.floor(R() * 4);
    for (let z = 0; z <= h; z++) m.put(x, y, z, pick(REED, x, y, z));
  }
}
function crow(m: VoxelModel, x: number, y: number, z: number): void {
  m.put(x, y, z, 0x16141a);
  m.put(x, y, z + 1, 0x1e1c22);
  m.put(x + 1, y, z + 1, 0x2a2622);
}
function hanged(m: VoxelModel, x: number, y: number, zTop: number, len: number): void {
  for (let z = zTop - len; z <= zTop; z++) m.put(x, y, z, ROPE);
  const b = zTop - len - 1;
  m.box(x, y, b - 6, x, y, b - 1, (xx, yy, zz) => jit(pick(CLOTH, xx, yy, zz), xx, yy, zz, 0.08));
  m.put(x, y, b, 0x8a7a68);
  m.put(x - 1, y, b - 3, pick(CLOTH, x, y, b));
  m.put(x + 1, y, b - 3, pick(CLOTH, x + 1, y, b));
}

// ---------------------------------------------------------------------------
// 特別な場所の目印（LANDMARKS の並び：bell, gallows, bridge, giant, lamp, manor, swords, hangtree, quarry, stars, inn, beacon, knightgrave, origin）
// ---------------------------------------------------------------------------

/** 鐘の沈んだ修道院：沼に半ば沈んだ壁と、傾いた鐘楼。 */
function bellAbbey(): VoxelModel {
  const m = new VoxelModel(44, 40, 72);
  const S = 3100;
  waterPlane(m, 0, 0, 43, 39, S);
  // 沈んだ修道院の壁（上の方だけ水から出ている）
  walls(m, 4, 8, 30, 34, 0, 9, (u, z, _len, face, x, y) => {
    const top = 4 + Math.floor(vn(u, face.charCodeAt(0), 0, 4, S) * 6);
    if (z > top) return 0;
    return mix(masonry(u, z, S, x, y, { moss: 1 }), 0x2a3a30, z < 2 ? 0.5 : 0);
  });
  for (const x of [9, 15, 21]) for (let z = 4; z <= 7; z++) m.put(x, 34, z, 0);
  // 傾いた鐘楼：一段ずつ横へずらして積む
  for (let z = 0; z <= 58; z++) {
    const ox = Math.round(z * 0.17), oy = Math.round(z * 0.05);
    const x0 = 30 + ox, y0 = 14 + oy;
    for (let y = y0; y <= y0 + 7; y++)
      for (let x = x0; x <= x0 + 7; x++) {
        const edge = x === x0 || x === x0 + 7 || y === y0 || y === y0 + 7;
        if (!edge) continue;
        // 鐘の窓
        if (z >= 44 && z <= 52 && ((x > x0 + 2 && x < x0 + 5) || (y > y0 + 2 && y < y0 + 5))) continue;
        m.put(x, y, z, masonry(x + y, z, S + 1, x, y, { moss: z < 8 ? 1 : 0.4 }));
      }
    if (z === 54) m.box(x0 - 1, y0 - 1, z, x0 + 8, y0 + 8, z + 1, (x, y, zz) => jit(C.stoneDark[1], x, y, zz));
  }
  // 屋根（尖り）と鐘
  for (let k = 0; k < 10; k++) {
    const z = 56 + k, ox = Math.round(z * 0.17), oy = Math.round(z * 0.05);
    const r = 4.5 - k * 0.45;
    m.cyl(30 + ox + 3.5, 14 + oy + 3.5, z, z, Math.max(0.6, r), (x, y, zz) => jit(pick(C.slate, x, y, zz), x, y, zz, 0.06));
  }
  const bz = 46, box = 30 + Math.round(bz * 0.17) + 3.5, boy = 14 + Math.round(bz * 0.05) + 3.5;
  for (let z = bz; z <= bz + 5; z++) m.cyl(box + (z - bz) * 0.15, boy, z, z, 2.6 - (z - bz) * 0.3, (x, y, zz) => jit(pick(BRONZE, x, y, zz), x, y, zz, 0.08));
  m.put(Math.round(box), Math.round(boy), bz - 1, 0x4c5a3e);
  reeds(m, 70, S);
  m.light(box, boy, bz, 30);
  return m;
}

/**
 * 処刑場の丘：丘の頂に立つ絞首台と鴉。丘は地形の盛り土で描くので、モデルに台座の土は持たない
 * （台座ごと焼くと、地面に置いた置物に見えた。設計書 §60）。首切り台・柵・門・晒し台などは別の物（art/execution.ts）。
 */
function gallows(): VoxelModel {
  const m = new VoxelModel(46, 32, 44);
  // 板の台
  m.box(8, 8, 5, 36, 22, 6, (x, y, z) => woodC(x, y, z, C.woodGrey));
  for (const [x, y] of [[8, 8], [36, 8], [8, 22], [36, 22]]) m.box(x, y, 0, x, y, 5, timberC);
  // 絞首台の横木と柱
  m.box(12, 15, 7, 13, 16, 36, timberC);
  m.box(32, 15, 7, 33, 16, 36, timberC);
  m.box(10, 15, 37, 35, 16, 38, timberC);
  m.beam([13, 15, 30], [18, 15, 36], 0.6, timberC);
  m.beam([32, 15, 30], [27, 15, 36], 0.6, timberC);
  for (const x of [17, 23, 29]) hanged(m, x, 16, 36, 6);
  // 鴉
  for (const x of [11, 15, 26, 34]) crow(m, x, 15, 39);
  crow(m, 6, 20, 0);
  crow(m, 39, 12, 0);
  return m;
}

/** 崩れた大橋：両岸の橋脚とアーチ、真ん中が落ちている（x の向きに長い）。 */
function brokenBridge(): VoxelModel {
  // 崩れた大橋の、落ちた真ん中の区間の跡（橋そのものは石のアーチ橋の部品で描く：render/bridges.ts の brokenBridgeOf）。
  // 落ちた石は水の中に低く積もるだけにする（桁より高いと、橋の形と落ちた所が石の山に埋もれて読めない）。
  // x が橋の向き（落ちた所は真ん中の x 8..16）、y が流れの向き（+y が下流）。渡る道（真ん中の y 8..16）の上は膝より低い石だけ。
  const m = new VoxelModel(24, 24, 10);
  const S = 3300;
  const wetStone = (x: number, y: number, z: number) => {
    const c = masonry(x + y, z, S, x, y, { moss: 0.5 });
    return z < 2 ? mix(c, 0x2a3230, 0.45) : c;
  };
  // 渡る道の下：水から頭を出す石（落ちた所に固まる）。
  for (let i = 0; i < 12; i++) {
    const x = 8 + hh(i, 0, 0, S) * 8, y = 8 + hh(i, 1, 0, S) * 8, r = 0.8 + hh(i, 2, 0, S) * 1.2;
    m.ell(x, y, 0, r * 1.2, r, Math.min(1.5, r), wetStone);
  }
  // 流れに押されて下流へ寄った石の山（上流の側は小さい）。
  rubble(m, 12, 5, 3, 2, 2, S, 0);
  rubble(m, 17, 19, 3, 2, 3, S + 1, 0);
  // 下流に落ちて傾いた桁の塊：敷石の面が斜めに見え、上の縁は桁の高さに届かない。
  for (let x = 7; x <= 13; x++)
    for (let y = 18; y <= 22; y++) {
      const top = 1 + Math.round((x - 7) * 0.5);
      for (let z = 0; z <= top; z++) m.put(x, y, z, z === top ? jit(mix(pick(C.stoneLight, x >> 1, y >> 1, 9), 0x8c826e, 0.55), x, y, z, 0.05) : wetStone(x, y, z));
    }
  // 折れた旗竿と、水に垂れた旗（下流の石の山に刺さり、渡る道にはかからない）。
  m.beam([16, 21, 2], [21, 18, 9], 0.4, C.ironDark);
  m.box(19, 19, 3, 21, 21, 6, (x, y, z) => jit(0x4a2a24, x, y, z, 0.08));
  return m;
}

/** 巨人の骨の谷：大地から生える肋骨のアーチと、頭蓋。 */
function giantBones(): VoxelModel {
  const m = new VoxelModel(72, 44, 46);
  const S = 3400;
  // 背骨
  m.beam([6, 22, 2], [60, 22, 4], 2.2, boneC);
  // 肋骨（両側に弧を描いて上へ）
  for (let i = 0; i < 7; i++) {
    const x = 12 + i * 7, h = 40 - Math.abs(i - 3) * 4;
    for (const side of [-1, 1]) {
      let prev: V3 = [x, 22, 3];
      for (let k = 1; k <= 12; k++) {
        const t = k / 12;
        const p: V3 = [x + t * 3, 22 + side * Math.sin(t * Math.PI * 0.8) * 18, 3 + Math.sin(t * Math.PI * 0.62) * h];
        m.beam(prev, p, 1.3 - t * 0.5, boneC);
        prev = p;
      }
    }
  }
  // 頭蓋（半ば埋もれて）
  m.ell(64, 22, 6, 7, 9, 8, boneC);
  m.ell(66, 18, 8, 2, 2, 2, 0x1a1614);
  m.ell(66, 26, 8, 2, 2, 2, 0x1a1614);
  m.box(68, 17, 0, 71, 27, 3, (x, y, z) => (x % 2 === 0 && z > 1 ? 0 : boneC(x, y, z)));
  // 周りの岩と崩れた骨片
  rubble(m, 20, 40, 6, 3, 3, S, 0);
  rubble(m, 44, 4, 5, 3, 3, S + 1, 0);
  for (let i = 0; i < 20; i++) {
    const x = Math.round(hh(i, 0, 0, S) * 70), y = Math.round(hh(i, 1, 0, S) * 43);
    m.beam([x, y, 0], [x + 2, y + 1, 1], 0.5, boneC);
  }
  mossTops(m, 0.12, S + 2);
  return m;
}

/** 灯りの消えない礼拝堂の窓と灯の、琥珀のガラス（村の聖堂の色ガラスと同じく暗めに置き、夜の光は描画が重ねる）。 */
export const LAMP_GLASS = [0x8a6630, 0x7a5a2c, 0x967038, 0x6e5228];
/** 灯塔の灯の芯（昼も燃えているので、窓より明るい）。 */
const LAMP_FLAME = 0xc89048;

/**
 * 灯りの消えない礼拝堂：森の奥の小さな石の礼拝堂と、その脇の墓地に立つ「死者の灯塔」。
 * 灯塔は細い石の柱の上に、四方をアーチで開けた灯室を載せ、中に小さな灯を吊る（灯の光は描画が重ねる）。
 * 細く高い柱は遠くからの目印になり、鐘楼のある村の聖堂とも形で見分けがつく。
 * 窓・控え壁・戸口・屋根は村の聖堂（models.ts の chapel）と同じ作り方。灯と窓の位置は light.ts と同じ所（LAMP_CHAPEL）。
 */
function lampChapel(): VoxelModel {
  const L = LAMP_CHAPEL;
  const m = new VoxelModel(L.size[0], L.size[1], 56);
  const S = 3500;
  const amber = (i: number, j: number, seed: number) => shade(pick(LAMP_GLASS, i, j, seed), 0.95 + hh(i, j, seed) * 0.12);
  const [nx0, nx1] = L.walls, ny0 = 8, ny1 = L.front, wallH = 13, ncx = (nx0 + nx1) / 2;
  // 基壇と壁
  m.box(nx0 - 1, ny0 - 1, 0, nx1 + 1, ny1 + 1, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  walls(m, nx0, ny0, nx1, ny1, 1, wallH, (u, z, _l, _f, x, y) => masonry(u, z, S, x, y, { moss: 0.7, soot: 0.08 }));
  // 控え壁（三段に細る）と、その間の尖頭窓（琥珀のガラスに鉛の桟）
  for (const by of L.buttresses)
    for (const [xx, dir] of [[nx1, 1], [nx0, -1]] as const) {
      m.box(xx + dir, by, 0, xx + dir, by, 8, (x, y, z) => masonry(y, z, S + 2, x, y, { moss: 0.8 }));
      m.box(xx + dir * 2, by, 0, xx + dir * 2, by, 4, (x, y, z) => masonry(y, z, S + 2, x, y, { moss: 1 }));
      m.put(xx + dir, by, 9, C.stoneLight[0]);
      m.put(xx + dir * 2, by, 5, C.stoneLight[1]);
    }
  const glass = (seed: number) => (i: number, j: number): number => (i === 1 && j < 6) || j === 3 ? 0x2a2826 : amber(i, j, seed);
  L.sideWindows.forEach((y, i) => {
    for (const face of ['e', 'w'] as const) {
      const x = face === 'e' ? nx1 : nx0;
      windowAt(m, face, x, y, L.windowZ, { w: 3, h: 6, glass: glass(i * 2 + (face === 'e' ? 0 : 1)), frame: C.stoneLight[0], sill: C.stoneLight[1], radius: 40, arch: true });
      const peak = L.windowZ + 6;
      m.put(x, y + 1, peak, amber(3, 3, i)); // 尖頭
      m.put(x, y, peak, C.stoneLight[0]);
      m.put(x, y + 2, peak, C.stoneLight[0]);
    }
  });
  // 屋根（急なスレート。森の湿りで苔が乗る）と妻
  const rs: RoofSpec = {
    x0: nx0 - 1, y0: ny0, x1: nx1 + 1, y1: ny1, z0: wallH - 1, axis: 'y', slope: 1.3,
    color: (x, y, z) => { const c = pick(C.slate, (x + y) >> 1, z, S + 5); return jit(vn(x, y, z, 4, S) > 0.62 ? mix(c, C.moss[2], 0.5) : c, x, y, z, 0.05); },
  };
  const ri = roof(m, rs);
  gables(m, rs, ri, nx0, ny0, nx1, ny1, wallH + 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0.2, soot: 0.08 }));
  // 正面（南の妻）：迫石の戸口と石段、その上の丸窓、妻の頂の石の十字
  for (let x = ncx - 3; x <= ncx + 3; x++)
    for (let z = 1; z <= 9; z++) {
      const dx = x - ncx;
      const archTop = 5.5 + Math.sqrt(Math.max(0, 4.2 - dx * dx)) * 1.2;
      if (z > archTop + 1.2) continue;
      if (Math.abs(dx) <= 1.5 && z <= archTop - 0.3) {
        let c = shade(pick(C.wood, x, 3, 9), 0.62);
        if (z === 2 || z === 5) c = ironC(x, ny1, z);
        m.put(x, ny1, z, jit(c, x, ny1, z, 0.06));
      } else m.put(x, ny1 + 1, z, jit(C.stoneLight[(x + z) % 3], x, ny1 + 1, z, 0.05));
    }
  m.box(ncx - 3, ny1 + 2, 0, ncx + 3, ny1 + 3, 0, (x, y, z) => jit(C.stoneDark[1], x, y, z, 0.08));
  const [rx, ry, rz] = L.rose;
  for (let x = rx - 3; x <= rx + 3; x++)
    for (let z = rz - 3; z <= rz + 3; z++) {
      const d = Math.hypot(x - rx, z - rz);
      if (d > 3) continue;
      m.put(x, ry, z, d > 2.1 || d < 0.5 ? C.stoneLight[0] : shade(amber(x, z, 7), Math.round(Math.atan2(z - rz, x - rx) * 4 / Math.PI + 8) % 2 ? 1 : 0.8));
    }
  const gt = ri.top(Math.round(ncx), ny1);
  m.box(ncx, ny1, gt + 1, ncx, ny1, gt + 4, C.stoneLight[2]);
  m.box(ncx - 1, ny1, gt + 3, ncx + 1, ny1, gt + 3, C.stoneLight[2]);
  // 後陣（北の半円）と細い窓
  const ar = 5;
  for (let y = 0; y < ny0; y++)
    for (let x = nx0; x <= nx1; x++) {
      const r = Math.hypot(x - ncx, y - ny0);
      if (r <= ar && r > ar - 1.3) for (let z = 0; z <= 8; z++) m.put(x, y, z, masonry(Math.round(Math.atan2(y - ny0, x - ncx) * 8), z, S + 3, x, y, { moss: 0.8 }));
      if (r <= ar + 1) {
        const top = 9 + Math.floor((ar + 1 - r) * 1.1);
        for (let k = 0; k < 2; k++) m.put(x, y, top - k, jit(pick(C.slate, x, y, top - k), x, y, top - k, 0.06));
      }
    }
  for (let z = 3; z <= 6; z++) m.put(Math.round(ncx), ny0 - ar, z, z === 6 ? C.stoneLight[0] : amber(z, 0, 9));
  // 死者の灯塔：台・細い柱・四方の開いた灯室・尖り屋根と十字
  const [lx, ly, lz] = L.lamp;
  m.box(lx - 3, ly - 3, 0, lx + 3, ly + 3, 0, (x, y, z) => jit(C.stoneDark[(x + y) & 3], x, y, z, 0.08));
  m.box(lx - 2, ly - 2, 1, lx + 2, ly + 2, 1, (x, y, z) => jit(C.stoneLight[(x + y) % 3], x, y, z, 0.06));
  m.box(lx - 1, ly - 1, 2, lx + 1, ly + 1, lz - 4, (x, y, z) => masonry(x + y, z, S + 6, x, y, { moss: z < 8 ? 0.8 : 0.2 }));
  const floor = lz - 3, cap = lz + L.lampCap;
  m.box(lx - 2, ly - 2, floor, lx + 2, ly + 2, floor, (x, y, z) => (Math.abs(x - lx) === 2 || Math.abs(y - ly) === 2 ? jit(C.stoneLight[1], x, y, z, 0.05) : jit(C.stoneDark[0], x, y, z, 0.05)));
  // 尖り屋根は灯室より先に組む（屋根の殻の軒は下へ厚く、あとから灯室の壁とアーチで上書きする）。
  const sp: RoofSpec = {
    x0: lx - 2, y0: ly - 2, x1: lx + 2, y1: ly + 2, z0: cap + 2, axis: 'x', slope: 3.4, hip: 1,
    color: (x, y, z, d) => jit(d < 1 ? C.stoneDark[0] : pick(C.slate, (x + y) >> 1, z >> 1, S + 9), x, y, z, 0.05),
  };
  const tip = roof(m, sp).top(lx, ly);
  walls(m, lx - 2, ly - 2, lx + 2, ly + 2, floor + 1, cap, (u, z, _l, _f, x, y) => {
    const open = u >= 1 && u <= 3 && z <= (u === 2 ? cap - 1 : cap - 2);
    if (open) return 0;
    return u === 0 || u === 4 ? jit(C.stone[(z + u) % 6], x, y, z, 0.05) : jit(C.stoneLight[(x + y + z) % 3], x, y, z, 0.05);
  });
  m.box(lx - 2, ly - 2, cap + 1, lx + 2, ly + 2, cap + 1, (x, y, z) => jit(C.stoneLight[(x + y) % 3], x, y, z, 0.05));
  // 灯：鎖で吊った小さな灯籠（鉄の笠と台に、琥珀のガラス）
  m.box(lx, ly, lz + 3, lx, ly, cap, C.ironDark);
  m.put(lx, ly, lz + 2, C.iron);
  m.put(lx, ly, lz + 1, LAMP_FLAME);
  m.put(lx, ly, lz, LAMP_FLAME);
  m.put(lx, ly, lz - 1, C.iron);
  m.light(lx, ly, lz, 90);
  m.box(lx, ly, tip + 1, lx, ly, tip + 4, C.ironDark);
  m.box(lx - 1, ly, tip + 3, lx + 1, ly, tip + 3, C.ironDark);
  // 灯守りたちの墓（灯塔の前に寄せて並ぶ）
  for (const [gx, gy] of L.graves) {
    m.box(gx, gy, 0, gx + 2, gy, 3, (x, y, z) => (z === 3 && (x === gx || x === gx + 2) ? 0 : jit(C.stone[2], x, y, z, 0.1)));
    m.box(gx, gy - 2, 0, gx + 2, gy - 1, 0, C.soil[1]);
  }
  // 苔と蔦（森の奥で長く放っておかれた）。蔦は日の当たらない北ほど多く、壁・灯塔・墓石の根元から外側を這い上がり、上ほど細る。
  // 窓と戸口は塞がない。身廊と後陣の内側には生やさない。
  mossTops(m, 0.2, S + 2);
  const opening = (x: number, y: number, z: number): boolean =>
    ((x <= nx0 || x >= nx1) && z >= L.windowZ - 1 && z <= L.windowZ + 7 && L.sideWindows.some((wy) => y >= wy - 1 && y <= wy + 3)) ||
    (y >= ny1 && Math.abs(x - ncx) <= 4 && z <= 10) || (y >= ny1 && Math.hypot(x - rx, z - rz) <= 4);
  const inside = (x: number, y: number): boolean =>
    (x > nx0 && x < nx1 && y > ny0 && y < ny1) || (y <= ny0 && Math.hypot(x - ncx, y - ny0) < ar);
  const clings = (x: number, y: number, z: number): boolean =>
    x >= 0 && y >= 0 && x < m.w && y < m.d && !m.get(x, y, z) && !opening(x, y, z) && !inside(x, y) &&
    !!(m.get(x + 1, y, z) || m.get(x - 1, y, z) || m.get(x, y + 1, z) || m.get(x, y - 1, z));
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const roots: [number, number][] = [];
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) if (clings(x, y, 1) && hh(x, y, 7, S) < 0.16 * (1.4 - y / m.d)) roots.push([x, y]);
  for (const [x0, y0] of roots) {
    const top = 3 + Math.floor(hh(x0, y0, 8, S) * 9);
    let x = x0, y = y0;
    for (let z = 1; z <= top; z++) {
      if (!clings(x, y, z)) {
        const next = sides.map(([a, b]) => [x + a, y + b] as const).find(([a, b]) => clings(a, b, z));
        if (!next) break;
        [x, y] = next;
      }
      m.put(x, y, z, pick(C.leaf, x, y, z));
      for (const [a, b] of sides)
        if (hh(x + a, y + b, z, S + 9) < 0.55 * (1 - z / top) && clings(x + a, y + b, z)) m.put(x + a, y + b, z, pick(C.leaf, x + a, y + b, z));
    }
  }
  return m;
}

/** 焼けた領主の館：煤けた高い塔と崩れた館（煙は描画側で吐かせる）。 */
function burntManor(): VoxelModel {
  const m = new VoxelModel(54, 46, 68);
  const S = 3600;
  ashFloor(m, 0, 0, 53, 45, S);
  // 館の壁（低く崩れている）
  walls(m, 4, 14, 40, 42, 0, 20, (u, z, _len, face, x, y) => {
    const top = 8 + Math.floor(vn(u, face.charCodeAt(0), 0, 4, S) * 12);
    if (z > top) return 0;
    if (z > 4 && z < 10 && u % 7 === 3) return 0;
    return sootStone(u, z, S, x, y, 20);
  });
  // 塔
  for (let z = 0; z <= 58; z++)
    for (let y = 4; y <= 16; y++)
      for (let x = 34; x <= 46; x++) {
        const edge = x === 34 || x === 46 || y === 4 || y === 16;
        if (!edge) continue;
        if (z > 50 && hh(x, y, 0, S) < (z - 50) * 0.12) continue;
        if (z % 12 > 7 && z % 12 < 11 && (x === 40 || y === 10)) continue; // 窓
        m.put(x, y, z, sootStone(x + y, z, S + 1, x, y, 40));
      }
  for (const [x, y] of [[34, 4], [46, 4], [34, 16], [46, 16]]) m.box(x, y, 58, x, y, 62, (xx, yy, zz) => sootStone(xx, zz, S, xx, yy, 60));
  // 焼け落ちた梁
  charBeam(m, [8, 18, 18], [24, 34, 0], 0.8);
  charBeam(m, [36, 20, 16], [14, 30, 2], 0.7);
  charBeam(m, [40, 10, 40], [30, 24, 0], 0.7);
  rubble(m, 20, 26, 8, 6, 4, S, 0.6);
  rubble(m, 40, 32, 5, 5, 3, S + 1, 0.7);
  // 燠火
  for (let i = 0; i < 18; i++) m.put(Math.round(10 + hh(i, 0, 0, S) * 30), Math.round(18 + hh(i, 1, 0, S) * 22), 1, C.emberHot);
  m.light(40, 10, 52, 60);
  return m;
}

/** 千の剣の野の中心：破れた軍旗を掲げた旗竿と、積まれた剣。 */
function swordField(): VoxelModel {
  const m = new VoxelModel(24, 24, 52);
  const S = 3700;
  rubble(m, 12, 12, 7, 7, 3, S, 0);
  m.box(11, 11, 0, 12, 12, 48, (x, y, z) => (z % 9 === 0 ? C.ironDark : woodC(x, y, z, C.wood)));
  // 破れた旗
  for (let z = 30; z <= 46; z++)
    for (let x = 13; x <= 22; x++) {
      if (hh(x, z, 0, S) < 0.12 + (x - 13) * 0.05) continue;
      const sag = Math.round((x - 13) * 0.3);
      m.put(x, 12, z - sag, jit(pick(BANNER, x, z, 0), x, 12, z, 0.1));
    }
  m.put(11, 11, 49, C.gold);
  // 突き立った剣
  for (let i = 0; i < 14; i++) {
    const a = i * 0.45, d = 5 + (i % 3) * 3;
    const x = 12 + Math.cos(a) * d, y = 12 + Math.sin(a) * d;
    const lean = (hh(i, 0, 0, S) - 0.5) * 3;
    m.beam([x, y, 1], [x + lean, y, 9], 0.4, (xx, yy, zz) => (hh(xx, yy, zz) < 0.3 ? C.rust : 0x6a6a70));
    m.put(x + lean, y, 9, C.ironDark);
    m.put(x + lean - 1, y, 8, C.ironDark);
    m.put(x + lean + 1, y, 8, C.ironDark);
  }
  return m;
}

/** 首吊りの巨木：森から突き出る枯れた巨木と、吊られた者たち。 */
function hangTree(): VoxelModel {
  const m = new VoxelModel(56, 56, 92);
  const S = 3800;
  const R = rng(S);
  const col = (x: number, y: number, z: number) => {
    let c = jit(pick(C.deadBark, x, y, z >> 1), x, y, z, 0.08);
    if (hh(x, y, z, S) < 0.1) c = shade(c, 0.7);
    return c;
  };
  m.beam([28, 28, 0], [27, 29, 40], 4, col);
  m.beam([27, 29, 40], [29, 27, 70], 2.6, col);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    m.beam([28, 28, 3], [28 + Math.cos(a) * 12, 28 + Math.sin(a) * 12, 0], 1.6, col);
  }
  const tips: V3[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.71 + R() * 0.4, z0 = 34 + i * 4;
    const len = 14 + R() * 8;
    const end: V3 = [28 + Math.cos(a) * len, 28 + Math.sin(a) * len, z0 + 6 + R() * 10];
    m.beam([28, 28, z0], end, 1.3, col);
    m.beam(end, [end[0] + Math.cos(a + 0.6) * 6, end[1] + Math.sin(a + 0.6) * 6, end[2] + 6], 0.6, col);
    tips.push(end);
  }
  // 吊られた者たち
  for (const t of tips.slice(0, 6)) {
    const x = Math.round(t[0]), y = Math.round(t[1]), z = Math.round(t[2]) - 1;
    if (x < 2 || y < 2 || x > 53 || y > 53 || z < 20) continue;
    hanged(m, x, y, z, 5 + Math.floor(R() * 4));
  }
  for (let i = 0; i < 6; i++) crow(m, Math.round(tips[i][0]), Math.round(tips[i][1]), Math.round(tips[i][2]) + 1);
  return m;
}

/** 石切り場の奈落：切り立った縁と石材の山、滑車の塔。 */
function quarryPit(): VoxelModel {
  const m = new VoxelModel(60, 56, 56);
  const S = 3900;
  // 穴：縁を高く盛り、底は暗く
  for (let y = 0; y < 56; y++)
    for (let x = 0; x < 60; x++) {
      const d = Math.hypot((x - 26) / 22, (y - 28) / 20);
      if (d < 1) m.put(x, y, 0, d < 0.85 ? jit(0x141312, x, y, 0, 0.1) : stoneC(x, y, 0, S));
      else if (d < 1.35) {
        const h = Math.round(4 + (1.35 - d) * 18 + vn(x, y, 0, 3, S) * 4);
        for (let z = 0; z <= h; z++) m.put(x, y, z, stoneC(x, y, z, S + (z % 3)));
      }
    }
  // 内側の段（削った跡）
  for (let k = 0; k < 3; k++) for (let a = 0; a < 6.28; a += 0.05) {
    const x = Math.round(26 + Math.cos(a) * (19 - k * 4)), y = Math.round(28 + Math.sin(a) * (17 - k * 4));
    m.put(x, y, 1, shade(C.stone[k], 0.6 - k * 0.12));
  }
  // 滑車の塔
  m.box(48, 6, 0, 49, 7, 44, timberC);
  m.box(54, 6, 0, 55, 7, 40, timberC);
  m.box(46, 5, 42, 56, 8, 44, timberC);
  m.beam([48, 6, 44], [30, 26, 46], 0.8, timberC);
  for (let a = 0; a < 6.28; a += 0.2) m.put(Math.round(51 + Math.cos(a) * 4), 6, Math.round(38 + Math.sin(a) * 4), C.wood[3]);
  for (let z = 10; z <= 45; z++) m.put(30, 26, z, ROPE);
  // 切り出した石材
  for (let i = 0; i < 8; i++) {
    const x = 6 + (i % 4) * 5, y = 50 - Math.floor(i / 4) * 5;
    m.box(x, y, 0, x + 3, y + 2, 2 + (i % 2) * 2, (xx, yy, zz) => jit(C.stoneLight[(xx + zz) % 4], xx, yy, zz, 0.04));
  }
  return m;
}

/** 星見の塔：細く高い塔と、天辺の観測台。 */
function starTower(): VoxelModel {
  const m = new VoxelModel(26, 26, 112);
  const S = 4000;
  m.cyl(13, 13, 0, 3, 10, (x, y, z) => stoneC(x, y, z, S));
  for (let z = 4; z <= 96; z++) {
    const r = 6.5 - z * 0.02;
    m.cyl(12.5, 12.5, z, z, r, (x, y, zz) => {
      const d = Math.hypot(x - 12.5, y - 12.5);
      if (d < r - 1.2) return 0;
      if (zz % 16 > 10 && zz % 16 < 14 && Math.abs(x - 12.5) < 1) return 0x2a2830;
      return masonry(Math.round(Math.atan2(y - 12.5, x - 12.5) * 6), zz, S, x, y, { moss: zz < 20 ? 0.6 : 0.1 });
    });
  }
  // 観測台と環
  m.cyl(12.5, 12.5, 97, 98, 9, (x, y, z) => jit(C.stoneDark[1], x, y, z));
  for (let a = 0; a < 6.28; a += 0.08) {
    m.put(Math.round(12.5 + Math.cos(a) * 9), Math.round(12.5 + Math.sin(a) * 9), 99, C.ironDark);
    m.put(Math.round(12.5 + Math.cos(a) * 6), 12, Math.round(104 + Math.sin(a) * 6), C.bronze);
  }
  m.beam([12.5, 12.5, 99], [16, 9, 108], 0.6, C.bronze);
  m.put(16, 9, 109, 0x9aa0c8);
  m.light(16, 9, 108, 40);
  return m;
}

/** 沈んだ宿場：沼から屋根だけを出した宿と、灯ったままの篝火。 */
function sunkenInn(): VoxelModel {
  const m = new VoxelModel(48, 38, 34);
  const S = 4100;
  waterPlane(m, 0, 0, 47, 37, S);
  const s: HouseSpec = { w: 48, d: 38, h: 34, bx0: 6, by0: 8, bx1: 38, by1: 28, wallH: 5, base: 0, style: 'plank', roof: 'thatch', ridge: 'x', slope: 0.9, over: 2, seed: S };
  buildHouseBody(m, s);
  // 水に浸かった壁の下を暗く
  for (let y = 0; y < 38; y++) for (let x = 0; x < 48; x++) for (let z = 0; z <= 3; z++) { const v = m.get(x, y, z); if (v && !WATER.includes(v & 0xffffff)) m.put(x, y, z, mix(v & 0xffffff, 0x1e2a28, 0.6)); }
  chimney(m, 30, 16, 32, 18, 0, 26, S);
  // 看板
  m.box(4, 30, 0, 4, 30, 14, timberC);
  m.box(4, 30, 13, 9, 30, 13, timberC);
  m.box(7, 30, 9, 10, 30, 12, (x, y, z) => (x === 8 && z === 10 ? C.gold : woodC(x, y, z, C.woodGrey)));
  // 篝火（灯ったまま）
  m.box(41, 32, 0, 43, 34, 5, C.ironDark);
  m.box(41, 32, 6, 43, 34, 6, C.emberHot);
  m.light(42, 33, 8, 70);
  reeds(m, 90, S);
  return m;
}

/** 狼煙の砦：四角い塔と、天辺の狼煙台（煙は描画側で吐かせる）。 */
function beaconFort(): VoxelModel {
  const m = new VoxelModel(44, 44, 60);
  const S = 4200;
  walls(m, 2, 2, 41, 41, 0, 9, (u, z, _len, face, x, y) => {
    if (face === 's' && u > 16 && u < 22 && z < 7) return 0;
    if (z === 9 && u % 3 === 0) return 0;
    const top = 9 - (vn(u, face.charCodeAt(0), 0, 3, S) < 0.25 ? 5 : 0);
    return z > top ? 0 : masonry(u, z, S, x, y, { moss: 0.5 });
  });
  for (let z = 0; z <= 46; z++)
    for (let y = 14; y <= 28; y++)
      for (let x = 14; x <= 28; x++) {
        const edge = x === 14 || x === 28 || y === 14 || y === 28;
        if (!edge && z !== 46) continue;
        if (z > 8 && z % 10 > 5 && z % 10 < 9 && (x === 21 || y === 21)) continue;
        m.put(x, y, z, masonry(x + y, z, S + 1, x, y, { moss: 0.3 }));
      }
  for (let x = 14; x <= 28; x += 2) for (const y of [14, 28]) m.put(x, y, 47, jit(C.stone[2], x, y, 47));
  for (let y = 14; y <= 28; y += 2) for (const x of [14, 28]) m.put(x, y, 47, jit(C.stone[2], x, y, 47));
  // 狼煙台
  m.box(19, 19, 47, 23, 23, 49, C.ironDark);
  m.box(20, 20, 50, 22, 22, 51, C.emberHot);
  m.light(21, 21, 52, 80);
  return m;
}

/** 騎士の墓：石棺と横たわる騎士の像、突き立てた剣。 */
function knightTomb(): VoxelModel {
  const m = new VoxelModel(30, 22, 26);
  const S = 4300;
  m.box(2, 2, 0, 27, 19, 1, (x, y, z) => jit(C.stoneDark[1], x, y, z));
  m.box(6, 6, 2, 23, 15, 7, (x, y, z) => stoneC(x, y, z, S));
  m.box(5, 5, 8, 24, 16, 8, (x, y, z) => jit(C.stoneLight[1], x, y, z));
  // 像（兜・胸・足）
  m.ell(9, 10.5, 9.5, 2, 2, 1.5, (x, y, z) => jit(0x5a5e66, x, y, z));
  m.box(11, 8, 9, 20, 13, 10, (x, y, z) => jit(0x5a5e66, x, y, z, 0.05));
  m.beam([12, 10.5, 11], [19, 10.5, 11], 0.5, 0x6a6e78);
  // 突き立てた剣
  m.box(25, 10, 2, 25, 11, 20, (_x, _y, z) => (z > 16 ? C.ironDark : 0x8a8e98));
  m.box(23, 10, 17, 27, 11, 17, C.gold);
  m.put(25, 10, 21, C.gold);
  // 枯れた花輪
  for (let a = 0; a < 6.28; a += 0.4) m.put(Math.round(25 + Math.cos(a) * 2), Math.round(10.5 + Math.sin(a) * 2), 2, pick([0x5a4a3a, 0x6a3a3a, 0x4a4a30], a * 10, 0, 0));
  mossTops(m, 0.25, S);
  return m;
}

/** 疫病の出どころ：黒い井戸と、それを囲む歪んだ立石。 */
function originWell(): VoxelModel {
  const m = new VoxelModel(44, 44, 30);
  const S = 4400;
  for (let y = 0; y < 44; y++) for (let x = 0; x < 44; x++) {
    const d = Math.hypot(x - 22, y - 22);
    if (d < 21) m.put(x, y, 0, jit(d < 10 ? 0x1e2418 : pick(C.char, x, y, 0), x, y, 0, 0.08));
  }
  m.cyl(22, 22, 1, 5, 6, (x, y, z) => {
    const d = Math.hypot(x - 22, y - 22);
    if (d < 4.5) return z === 1 ? 0x0e120c : 0;
    return mix(masonry(Math.round(Math.atan2(y - 22, x - 22) * 8), z, S, x, y), 0x24301c, 0.4);
  });
  for (let a = 0; a < 6.28; a += 0.3) m.put(Math.round(22 + Math.cos(a) * 3), Math.round(22 + Math.sin(a) * 3), 2, C.sickly);
  m.light(22, 22, 4, 90);
  // 歪んだ立石の輪
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const x = 22 + Math.cos(a) * 15, y = 22 + Math.sin(a) * 15;
    const h = 14 + (i % 3) * 5;
    m.beam([x, y, 0], [x + Math.cos(a) * 3, y + Math.sin(a) * 3, h], 1.4, (xx, yy, zz) => (zz % 4 === 0 && hh(xx, yy, zz) < 0.4 ? C.sickly : jit(pick([0x3c3a37, 0x34322f, 0x2a2826], xx, yy, zz), xx, yy, zz, 0.07)));
  }
  // 井戸の上の滑車の残骸
  m.beam([17, 22, 5], [19, 22, 16], 0.6, C.char[0]);
  m.beam([27, 22, 5], [25, 22, 16], 0.6, C.char[0]);
  m.beam([18, 22, 16], [26, 22, 16], 0.5, C.char[1]);
  for (let z = 6; z <= 15; z++) m.put(22, 22, z, ROPE);
  return m;
}

// ---------------------------------------------------------------------------
// 滅んだ町の目印（TOWN_KINDS の並び：mill, inn, smith, market, abbey, fort, quarry, charcoal, ferry）
// ---------------------------------------------------------------------------

/** 水車の軸の位置（水車小屋のモデルのボクセル）。水車は南（川の側）の壁ぎわに立つ。 */
export const MILL_WHEEL = { x: 20, y: 19, z: 9 } as const;
/** 水車の半径（ワールドの単位）。棟の高さまで届く。 */
const WHEEL_R = 21;

/**
 * 水車（水車小屋の部品）。建物の粗い粒で丸を描くとガタガタの塊になるので、人と同じ細かい粒（1 ボクセル＝1 単位）で作る。
 * 前と後ろの輪に、輻と羽根板を渡す。羽根は一枚折れて失せ、前の輪も一か所欠けている。水に晒されて灰色に褪せている。
 * 軸はモデルの真ん中（x と y）、高さ MILL_WHEEL.z（建物の粒）にある。
 */
export function millWheel(): VoxelModel {
  const W = WHEEL_R * 2 + 3, D = 12, cx = W / 2, cz = MILL_WHEEL.z * 2.5;
  const m = new VoxelModel(W, D, Math.ceil(cz + WHEEL_R + 2));
  const S = 4510;
  const wood = (x: number, y: number, z: number, k = 1) => jit(shade(pick(C.woodGrey, x >> 2, z >> 2, S), k), x, y, z, 0.05, S);
  const fronts = [2, D - 3];
  for (const y0 of fronts) {
    // 輪：二つ分の幅の帯。前の輪は、東の下で一か所欠けている。
    for (let x = 0; x < W; x++)
      for (let z = 0; z < m.h; z++) {
        const r = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
        if (r > WHEEL_R || r < WHEEL_R - 2.2) continue;
        const a = Math.atan2(z + 0.5 - cz, x + 0.5 - cx);
        if (y0 === D - 3 && a > -0.9 && a < -0.55) continue;
        for (let y = y0; y <= y0 + 1; y++) m.put(x, y, z, wood(x, y, z, r > WHEEL_R - 1 ? 1.18 : 0.92));
      }
    // 輻（八本）。
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      m.beam([cx, y0 + 0.5, cz], [cx + Math.cos(a) * (WHEEL_R - 1.5), y0 + 0.5, cz + Math.sin(a) * (WHEEL_R - 1.5)], 0.7, (x, y, z) => wood(x, y, z, 1.05));
    }
  }
  // 羽根板：前と後ろの輪の間に渡す。一枚は折れて失せている。
  for (let k = 0; k < 16; k++) {
    if (k === 5) continue;
    const a = (k / 16) * Math.PI * 2;
    for (let t = WHEEL_R - 4; t <= WHEEL_R - 1; t++) {
      const x = Math.floor(cx + Math.cos(a) * t), z = Math.floor(cz + Math.sin(a) * t);
      if (z < 0) continue;
      m.box(x, fronts[0], z, x, fronts[1] + 1, z, wood(x, 0, z, 0.8));
    }
  }
  // 軸と、締めた鉄の輪。
  m.box(Math.floor(cx) - 1, 0, Math.floor(cz) - 1, Math.floor(cx) + 1, D - 1, Math.floor(cz) + 1, C.ironDark);
  return m;
}

function townMill(): VoxelModel {
  // 石の粉挽き小屋（人の住む家と同じ、小ぶりな切石と板屋根）。北の屋根が落ちて中がのぞき、南（川の側）の壁ぎわに羽根の折れた水車が残る。
  const spec: HouseSpec = { w: 30, d: 24, h: 26, bx0: 3, by0: 3, bx1: 17, by1: 16, wallH: 9, base: 0, style: 'stone', roof: 'shingle', ridge: 'y', slope: 1.0, over: 1, seed: 4500, fineShingles: { east: [10, 12], west: [5, 7], seed: 3 } };
  const m = new VoxelModel(spec.w, spec.d, spec.h);
  buildHouseBody(m, spec);
  m.smallStones = true;
  // 屋根の落ちた所：北の端から棟を越えて、壁の上も崩れている。落ちた板は中に積もる。
  for (let x = 1; x <= 19; x++)
    for (let y = 1; y <= 9; y++) {
      const hole = y + (x > 10 ? (x - 10) * 0.5 : 0) + (hh(x, y, 0, 4501) - 0.5) * 2 < 8;
      if (!hole) continue;
      for (let z = 1; z < spec.h; z++) if (z > 7 + Math.floor(hh(x, y, 1, 4502) * 3)) m.put(x, y, z, 0);
    }
  for (let x = 4; x <= 16; x++)
    for (let y = 4; y <= 8; y++) if (hh(x, y, 2, 4503) < 0.45) m.put(x, y, hh(x, y, 3, 4503) < 0.5 ? 0 : 1, withMat(pick(C.char, x, y, 0), MAT.board));
  // 戸口は北（町の側。水車のある南は川に向く）。戸板は失せ、中は暗い（穢れの光は、この戸口と落ちた屋根から漏れる）。
  for (let x = 9; x <= 11; x++) for (let z = 0; z <= 5; z++) m.put(x, 3, z, 0);
  m.box(8, 3, 6, 12, 3, 6, withMat(C.wood[2], MAT.beam));
  // 水車の下の、石で組んだ水路（水車そのものは細かい粒の別の部品 millWheel。描くのは renderer の townmark）。
  for (let x = MILL_WHEEL.x - 9; x <= MILL_WHEEL.x + 9; x++) {
    for (const y of [MILL_WHEEL.y - 2, MILL_WHEEL.y + 2]) for (let z = 0; z <= 2; z++) m.put(x, y, z, masonry(x, z, 4506, x, y, { moss: 0.9, dark: true }));
    for (let y = MILL_WHEEL.y - 1; y <= MILL_WHEEL.y + 1; y++) m.put(x, y, 0, jit(pick(WATER, x, y, 4507), x, y, 0, 0.05));
  }
  // 壁へ通る軸の受け。
  m.box(MILL_WHEEL.x - 1, MILL_WHEEL.y - 3, MILL_WHEEL.z - 1, MILL_WHEEL.x + 1, MILL_WHEEL.y - 2, MILL_WHEEL.z + 1, C.ironDark);
  return m;
}
function townInn(): VoxelModel {
  const m = new VoxelModel(28, 20, 22);
  m.box(3, 3, 0, 3, 3, 18, (x, y, z) => pick(C.char, x, y, z));
  m.box(3, 3, 17, 13, 3, 17, (x, y, z) => pick(C.char, x, y, z));
  for (let z = 11; z <= 16; z++) m.put(10, 3, z, z < 12 ? 0 : ROPE);
  m.box(8, 3, 8, 13, 3, 11, (x, y, z) => (z === 9 && x === 10 ? C.gold : woodC(x, y, z, C.woodGrey)));
  // 倒れた荷車と樽
  m.box(14, 8, 1, 24, 14, 3, (x, y, z) => woodC(x, y, z));
  for (let a = 0; a < 6.28; a += 0.2) m.put(Math.round(16 + Math.cos(a) * 3), 15, Math.round(3 + Math.sin(a) * 3), C.char[1]);
  barrel(m, 6, 14, 0, 4, 1.6);
  barrel(m, 9, 16, 0, 4, 1.6);
  crate(m, 22, 2, 0, 3, 3, 3);
  return m;
}
function townSmith(): VoxelModel {
  const m = new VoxelModel(24, 22, 26);
  const S = 4700;
  m.box(14, 4, 0, 19, 9, 22, (x, y, z) => sootStone(x + y, z, S, x, y, 22));
  m.box(15, 5, 1, 18, 8, 4, 0x1a1614);
  // 金床
  m.box(6, 12, 0, 8, 14, 2, C.char[0]);
  m.box(4, 12, 3, 11, 14, 4, C.iron);
  m.put(3, 13, 4, C.iron);
  m.beam([9, 13, 5], [12, 16, 6], 0.4, C.wood[2]);
  m.box(11, 15, 6, 13, 17, 7, C.ironDark);
  for (let i = 0; i < 8; i++) m.put(2 + i * 2, 19, 0, i % 2 ? C.rust : C.ironDark);
  ashFloor(m, 2, 2, 21, 20, S);
  return m;
}
function townMarket(): VoxelModel {
  const m = new VoxelModel(30, 26, 18);
  const S = 4800;
  // 噴水の縁
  m.cyl(15, 13, 0, 2, 5, (x, y, z) => (Math.hypot(x - 15, y - 13) < 3.8 ? (z === 0 ? 0x1e2428 : 0) : stoneC(x, y, z, S)));
  m.box(14, 12, 0, 16, 14, 7, (x, y, z) => stoneC(x, y, z, S));
  // 屋台の骨組み
  for (const [x0, y0] of [[2, 2], [22, 18]]) {
    for (const [dx, dy] of [[0, 0], [5, 0], [0, 4], [5, 4]]) m.box(x0 + dx, y0 + dy, 0, x0 + dx, y0 + dy, 8 - (dx + dy) % 3, (x, y, z) => pick(C.char, x, y, z));
    for (let x = x0; x <= x0 + 5; x++) if (hh(x, y0, 0, S) < 0.6) m.put(x, y0, 8, pick(CLOTH, x, y0, 8));
  }
  crate(m, 4, 20, 0, 3, 2, 2);
  barrel(m, 25, 4, 0, 3, 1.4);
  return m;
}
function townAbbey(): VoxelModel {
  const m = new VoxelModel(26, 14, 34);
  const S = 4900;
  // 崩れた妻壁と、鐘のない鐘の窓
  for (let x = 2; x <= 23; x++) {
    const top = 28 - Math.abs(x - 12.5) * 1.6 + (hh(x, 0, 0, S) - 0.5) * 3;
    for (let z = 0; z <= top; z++) {
      if (z > 8 && z < 18 && x > 9 && x < 16 && !(z > 15 && Math.abs(x - 12.5) > 2)) continue;
      if (z > 21 && z < 26 && Math.abs(x - 12.5) < 1.6) continue;
      for (const y of [6, 7]) m.put(x, y, z, sootStone(x, z, S, x, y, 30));
    }
  }
  rubble(m, 12, 11, 7, 2.5, 3, S, 0.2);
  return m;
}
function townFort(): VoxelModel {
  const m = new VoxelModel(24, 24, 26);
  const S = 5000;
  m.cyl(12, 12, 0, 22, 9, (x, y, z) => {
    const d = Math.hypot(x - 12, y - 12);
    if (d < 7) return 0;
    const top = 12 + vn(x, y, 0, 3, S) * 12;
    if (z > top) return 0;
    if (z > 4 && z < 9 && Math.abs(x - 12) < 1) return 0;
    return sootStone(x + y, z, S, x, y, 22);
  });
  rubble(m, 19, 20, 4, 3, 3, S, 0.2);
  return m;
}
function townQuarry(): VoxelModel {
  const m = new VoxelModel(26, 22, 26);
  for (let i = 0; i < 9; i++) {
    const x = 2 + (i % 3) * 6, y = 2 + Math.floor(i / 3) * 6, z = Math.floor(i / 4) * 3;
    m.box(x, y, z, x + 4, y + 3, z + 2, (xx, yy, zz) => jit(C.stoneLight[(xx + zz) % 4], xx, yy, zz, 0.04));
  }
  m.box(21, 4, 0, 21, 4, 22, timberC);
  m.beam([21, 4, 22], [12, 12, 20], 0.6, timberC);
  for (let z = 10; z <= 20; z++) m.put(12, 12, z, ROPE);
  return m;
}
function townCharcoal(): VoxelModel {
  const m = new VoxelModel(28, 22, 14);
  const S = 5200;
  for (const [x, y, r] of [[8, 8, 6], [20, 12, 5], [10, 17, 4]] as const) {
    m.ell(x, y, 0, r, r, r * 0.9, (xx, yy, zz) => (hh(xx, yy, zz, S) < 0.15 ? 0 : jit(pick(C.char, xx, yy, zz), xx, yy, zz, 0.1)));
    m.put(x, y, Math.round(r * 0.9), 0x1a1614);
  }
  woodpile(m, 22, 2, 5, 2, 3, 'x');
  return m;
}
function townFerry(): VoxelModel {
  const m = new VoxelModel(28, 18, 14);
  // ひっくり返った渡し舟と、杭
  m.ell(13, 9, 0, 10, 4, 4, (x, y, z) => (z === 0 ? 0 : jit(pick(C.woodGrey, x, y, z), x, y, z, 0.06)));
  for (let x = 4; x <= 22; x += 3) m.put(x, 9, 4, C.char[0]);
  for (const [x, y] of [[2, 2], [7, 2], [12, 2], [2, 15], [24, 15]]) m.box(x, y, 0, x, y, 6 + (x % 3), timberC);
  m.box(2, 2, 5, 12, 2, 5, ROPE);
  return m;
}
// ---------------------------------------------------------------------------
// 墓所の穢れの元（GRAVE_FORMS の並び：rows, grove, sunken, ossuary, charred。設計書 §51）
// 墓所の死者の骨を納めた霊廟・納骨堂が穢れ、戸口（+y）から骨があふれて前の土へ流れ出している。
// ---------------------------------------------------------------------------

/** 戸口から前へ流れ出した骨の山（戸口の前ほど高く、外へ行くほど薄くまばらに）。頭骨がところどころ混じる。 */
function boneSpill(m: VoxelModel, cx: number, y0: number, y1: number, z0: number, h0: number, s: number): void {
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / Math.max(1, y1 - y0);
    const half = 2.5 + t * 6, top = h0 * (1 - t) * (1 - t);
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const side = Math.abs(x - cx) / half;
      if (side > 1 || hh(x, y, 0, s) < t * 0.55 + side * 0.3) continue;
      const h = Math.max(0, Math.round(top * (1 - side * side) + vn(x, y, 0, 2, s) * 1.2));
      for (let z = z0; z <= z0 + h; z++) m.put(x, y, z, boneC(x, y, z));
    }
  }
  // 頭骨：白い塊に暗い眼窩。
  const R = rng(s + 1);
  for (let i = 0; i < 5; i++) {
    const y = Math.round(y0 + 1 + R() * (y1 - y0 - 2) * 0.7), x = Math.round(cx + (R() - 0.5) * 6);
    let z = z0;
    while (z < m.h - 2 && m.get(x, y, z)) z++;
    m.put(x, y, z, shade(C.bone, 1.08));
    m.put(x + 1, y, z, shade(C.bone, 1.04));
    m.put(x, y + 1, z, 0x2a2622);
    m.put(x + 1, y + 1, z, 0x2a2622);
  }
}

/** 石の霊廟（列の墓所・森の墓地・沈む墓所・焼けた墓所）。form で傷み方を変える。 */
function mausoleum(form: 'rows' | 'grove' | 'sunken' | 'charred'): VoxelModel {
  const W = 28, D = 32;
  const m = new VoxelModel(W, D, 32);
  const S = 5300 + form.length * 17;
  const sunk = form === 'sunken' ? 4 : 0; // 沼に沈んだ分（下の段を作らずに、上だけ残す）
  const x0 = 6, x1 = 21, y0 = 4, y1 = 18, cx = (x0 + x1) / 2, wallTop = 11 - sunk;
  const stone = (u: number, z: number, x: number, y: number) =>
    form === 'charred' ? sootStone(u, z, S, x, y, wallTop) : masonry(u, z, S, x, y, { moss: form === 'grove' ? 1 : form === 'sunken' ? 0.8 : 0.4, dark: form !== 'rows' });
  if (sunk) waterPlane(m, 0, 0, W - 1, D - 1, S);
  // 基壇（沈む墓所は水の下）と壁。
  if (!sunk) m.box(x0 - 2, y0 - 2, 0, x1 + 2, y1 + 2, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 0.6, dark: true }));
  walls(m, x0, y0, x1, y1, 1, wallTop, (u, z, _l, _f, x, y) => stone(u, z, x, y));
  // 隅の柱（壁より一段太く高い）。
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) m.box(x - 1, y - 1, 1, x + 1, y + 1, wallTop + 1, (xx, yy, zz) => jit(C.stoneLight[(xx + zz) % 3], xx, yy, zz, 0.06));
  // 屋根：重い石板の切妻。棟は奥から手前へ（+y の妻が正面）。
  const rs: RoofSpec = {
    x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1, z0: wallTop + 1, axis: 'y', slope: 0.9, thick: 2,
    color: (x, y, z) => form === 'charred' ? jit(pick(C.char, x, y, z), x, y, z, 0.08) : jit(vn(x, y, z, 4, S) > (form === 'grove' ? 0.45 : 0.68) ? mix(pick(C.stoneDark, x >> 1, y >> 1, S), C.moss[2], 0.5) : pick(C.stoneDark, x >> 1, y >> 1, S), x, y, z, 0.05),
  };
  const ri = roof(m, rs);
  gables(m, rs, ri, x0, y0, x1, y1, wallTop + 1, (u, z, x, y) => stone(u, z, x, y));
  // 正面の妻の頂の石の十字（焼けた霊廟は折れて欠ける）。
  const peak = ri.top(Math.round(cx), y1 + 1) + 1;
  if (form !== 'charred') {
    m.box(Math.round(cx), y1 + 1, peak, Math.round(cx), y1 + 1, peak + 4, (x, y, z) => jit(C.stoneLight[1], x, y, z));
    m.box(Math.round(cx) - 1, y1 + 1, peak + 3, Math.round(cx) + 1, y1 + 1, peak + 3, (x, y, z) => jit(C.stoneLight[1], x, y, z));
  } else m.put(Math.round(cx), y1 + 1, peak, jit(C.stoneLight[1], 0, 0, 0));
  // 戸口：中は暗く、鉄の扉は破られて外へ倒れている。
  for (let x = Math.round(cx) - 2; x <= Math.round(cx) + 2; x++)
    for (let z = 1; z <= Math.min(8, wallTop - 1); z++) {
      if (z === 8 && Math.abs(x - cx) > 1) continue;
      m.put(x, y1, z, 0);
      m.put(x, y1 - 1, z, 0x141210);
    }
  for (let x = Math.round(cx) - 3; x <= Math.round(cx) + 3; x++) m.put(x, y1, Math.min(9, wallTop), jit(C.stoneLight[0], x, y1, 9));
  m.box(Math.round(cx) + 3, y1 + 2, 1, Math.round(cx) + 7, y1 + 3, 1, (x, y, z) => ironC(x, y, z));
  // 中から骨が戸口を越えてあふれ、前の土へ流れ出している。
  boneSpill(m, cx, y1 - 1, D - 1, 1, 5 - sunk / 2, S);
  if (form === 'grove') {
    // 木の根が壁を這い、横の壁を裂いている。
    for (let i = 0; i < 4; i++) {
      const x = x0 + 1 + i * 4, z1 = wallTop + 2 - (i % 2) * 3;
      m.beam([x, y0 - 2, 0], [x + 1, y0, z1], 0.7, (xx, yy, zz) => jit(0x3a2e22, xx, yy, zz, 0.08));
    }
    for (let z = 2; z <= wallTop; z++) for (let y = 9; y <= 12; y++) if (Math.abs(y - 10.5) < 1 + (wallTop - z) * 0.15) m.put(x1, y, z, 0);
    m.beam([x1 + 3, 10, 0], [x1, 10.5, wallTop - 2], 0.8, (xx, yy, zz) => jit(0x3a2e22, xx, yy, zz, 0.08));
    mossTops(m, 0.6, S);
  } else if (form === 'charred') {
    // 屋根の奥が焼け落ち、梁が焦げて残っている。
    for (let y = y0 - 1; y <= y0 + 6; y++) for (let x = x0 - 1; x <= x1 + 1; x++) for (let z = wallTop + 1; z < m.h; z++) if (vn(x, y, 0, 3, S) < 0.75) m.put(x, y, z, 0);
    charBeam(m, [x0, y0 + 3, wallTop + 1], [x1, y0 + 5, wallTop + 3]);
    charBeam(m, [x0 + 2, y0 + 1, wallTop + 1], [x0 + 6, y0 + 6, 1]);
  } else if (form === 'sunken') {
    reeds(m, 26, S);
  } else mossTops(m, 0.25, S);
  return m;
}

/** 岩の納骨堂（高地の墓所）：岩に穿たれた戸口から、骨があふれ出している。 */
function rockOssuary(): VoxelModel {
  const m = new VoxelModel(30, 32, 22);
  const S = 5300;
  m.ell(15, 13, 0, 13, 10, 14, (x, y, z) => stoneC(x, y, z, S + (z >> 2)));
  // 岩に穿たれた戸口
  for (let x = 12; x <= 18; x++) for (let z = 0; z <= 9; z++) {
    if (z > 7 && Math.abs(x - 15) > 2) continue;
    for (let y = 14; y <= 24; y++) m.put(x, y, z, 0);
    m.put(x, 13, z, 0x141210);
  }
  for (let x = 11; x <= 19; x++) m.put(x, 22, 10, jit(C.stoneLight[0], x, 22, 10));
  boneSpill(m, 15, 14, 31, 0, 6, S);
  mossTops(m, 0.3, S);
  return m;
}

const GRAVE_MARKS = [() => mausoleum('rows'), () => mausoleum('grove'), () => mausoleum('sunken'), rockOssuary, () => mausoleum('charred')];

// ---------------------------------------------------------------------------
// 土地の物
// ---------------------------------------------------------------------------

/** 薬草：淡い花をつけた草の株。 */
export function herb(v: number): VoxelModel {
  // 沼の草や茂みは暗い緑なので、葉は白っぽい銀緑の株にし、背の高い花穂を立てて形と色の両方で見分けられるようにする。
  const m = new VoxelModel(11, 11, 10);
  const R = rng(5500 + v);
  const flower = v === 0 ? [0xf2ecc4, 0xe4dca8, 0xfaf4d8] : [0xc8b4f0, 0xb49ce0, 0xdccaf8];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R() * 0.4, r = 3 + R() * 1.5;
    m.beam([5, 5, 0.5], [5 + Math.cos(a) * r, 5 + Math.sin(a) * r, 1 + R()], 0.6, (x, y, z) => jit(z < 1 ? 0x6a8a58 : 0x9cb88a, x, y, z, 0.08));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + R(), r = i === 0 ? 0 : 1.5;
    const x = 5 + Math.cos(a) * r, y = 5 + Math.sin(a) * r, h = 5 + R() * 2.5;
    m.beam([5, 5, 0], [x, y, h], 0.4, (xx, yy, zz) => jit(0x7a9a68, xx, yy, zz, 0.08));
    m.ell(x, y, h + 0.5, 1.2, 1.2, 1, (xx, yy, zz) => pick(flower, xx, yy, zz));
  }
  return m;
}

/** 古戦場の残骸：荷車・剣の束・盾と槍・骨・兜。 */
export function wreck(v: number): VoxelModel {
  const m = new VoxelModel(14, 12, 10);
  const S = 5600 + v;
  if (v === 0) {
    m.box(2, 3, 1, 11, 8, 2, (x, y, z) => pick(C.char, x, y, z));
    for (let a = 0; a < 6.28; a += 0.2) m.put(Math.round(4 + Math.cos(a) * 3), 9, Math.round(3 + Math.sin(a) * 3), C.char[1]);
    m.beam([11, 5, 2], [13, 2, 0], 0.5, C.char[0]);
  } else if (v === 1) {
    for (let i = 0; i < 5; i++) m.beam([3 + i * 2, 6 + (i % 2), 0], [3 + i * 2 + (i - 2) * 0.6, 6, 8], 0.4, (x, y, z) => (hh(x, y, z) < 0.35 ? C.rust : 0x6a6a70));
  } else if (v === 2) {
    m.cyl(6, 6, 0, 0, 3.5, (x, y) => (Math.hypot(x - 6, y - 6) > 2.5 ? C.ironDark : pick(BANNER, x, y, 0)));
    m.beam([1, 2, 0], [12, 9, 2], 0.4, C.wood[2]);
    m.put(12, 9, 2, C.iron);
  } else if (v === 3) {
    m.ell(7, 6, 0, 3, 2, 1.5, boneC);
    m.ell(4, 4, 1, 1.4, 1.4, 1.4, boneC);
    m.beam([8, 3, 0], [12, 5, 0], 0.4, boneC);
  } else {
    m.ell(6, 6, 0.5, 2.2, 2.2, 2.2, (x, y, z) => (z < 1 ? 0 : jit(0x5a5e66, x, y, z, 0.1)));
    m.put(5, 4, 1, 0x1a1614);
    m.beam([8, 7, 0], [12, 10, 0], 0.4, C.rust);
  }
  void S;
  return m;
}

/** 錆びた残骸（灰の荒野）と武具の残骸（古戦場）。variant 1 は漁り尽くした姿。 */
export function scrapPile(kind: 'scrap' | 'arms', v: number): VoxelModel {
  const m = new VoxelModel(14, 12, 8);
  const S = kind === 'scrap' ? 5700 : 5800;
  const h = v === 0 ? 4 : 1.5;
  m.ell(7, 6, 0, 6, 5, h, (x, y, z) => jit(hh(x, y, z, S) < 0.5 ? (kind === 'scrap' ? C.rust : 0x5a5a60) : pick(C.ash, x, y, z), x, y, z, 0.1));
  if (v === 0) {
    if (kind === 'scrap') {
      m.beam([2, 3, 2], [11, 8, 5], 0.5, C.ironDark);
      for (let a = 0; a < 6.28; a += 0.3) m.put(Math.round(9 + Math.cos(a) * 2.5), 3, Math.round(4 + Math.sin(a) * 2.5), C.rust);
    } else {
      for (let i = 0; i < 4; i++) m.beam([3 + i * 2, 4, 2], [4 + i * 2, 9, 6], 0.4, i % 2 ? C.rust : 0x6a6a70);
      m.ell(10, 8, 4, 1.8, 1.8, 1.4, 0x5a5e66);
    }
  }
  return m;
}

/** 焼けた木（灰の荒野）。 */
export function charredTree(): VoxelModel {
  const m = deadTree(0);
  for (let i = 0; i < m.vox.length; i++) {
    const v = m.vox[i];
    if (!v) continue;
    const c = v & 0xffffff;
    m.vox[i] = (mix(c, 0x1e1a18, 0.7) & 0xffffff) | 0x1000000;
  }
  return m;
}

/** 高地の岩山（大きな岩）。 */
export function crag(): VoxelModel {
  const m = new VoxelModel(18, 16, 22);
  const S = 5900;
  for (let z = 0; z < 22; z++)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 18; x++) {
        const r = (1 - z / 24) * 7.5 + vn(x, y, z, 3, S) * 2;
        if (Math.hypot(x - 9, y - 8) > r) continue;
        let c = vn(x, y, z, 4, S + 1) < 0.4 ? C.stoneDark[(z >> 2) % 4] : C.stone[(z >> 1) % 6];
        if (z % 3 === 0) c = shade(c, 0.9);
        m.put(x, y, z, jit(c, x, y, z, 0.05));
      }
  mossTops(m, 0.3, S + 2);
  return m;
}

/** 葦（沼地）と枯れ藪（灰の荒野）。 */
export function reedBush(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 10);
  const S = 6000 + v;
  const R = rng(S);
  if (v === 2) {
    for (let i = 0; i < 26; i++) {
      const x = 1 + R() * 7, y = 1 + R() * 7, h = 4 + R() * 5;
      m.beam([x, y, 0], [x + (R() - 0.5), y + (R() - 0.5), h], 0.4, (xx, yy, zz) => (zz > h - 1.5 && i % 4 === 0 ? 0x4a3a28 : pick(REED, xx, yy, zz)));
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = R() * Math.PI * 2, len = 2 + R() * 2;
      m.beam([4, 4, 0], [4 + Math.cos(a) * len, 4 + Math.sin(a) * len, 1 + R() * 3], 0.4, (x, y, z) => jit(0x3a3430, x, y, z, 0.1));
    }
  }
  return m;
}

/** 沼の沈んだ墓（4・5）と、焼けた木の十字（6）。 */
export function graveExtra(v: number): VoxelModel {
  const m = new VoxelModel(8, 6, 9);
  const S = 6100 + v;
  if (v === 6) {
    m.box(3, 2, 0, 3, 2, 7, (x, y, z) => pick(C.char, x, y, z));
    m.box(1, 2, 5, 5, 2, 5, (x, y, z) => pick(C.char, x, y, z));
    m.box(2, 1, 0, 4, 3, 0, (x, y, z) => pick(C.ash, x, y, z));
    return m;
  }
  // 沈みかけて傾いた墓石と、水たまり
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if (Math.hypot(x - 4, y - 3) < 3.5 && hh(x, y, 0, S) < 0.8) m.put(x, y, 0, pick(WATER, x, y, 0));
  const tilt = v === 4 ? 0.45 : -0.4;
  for (let z = 1; z <= 5; z++) {
    const off = Math.round(z * tilt);
    for (let x = 2; x <= 5; x++) {
      if (z === 5 && (x === 2 || x === 5)) continue;
      m.put(x + off, 2, z, stoneC(x, 2, z, S));
      m.put(x + off, 3, z, mix(stoneC(x, 3, z, S), 0x3a4a3a, 0.3));
    }
  }
  return m;
}

/** 高地の石の廃屋（3）と、腐った高床の廃屋（4）と、町の跡の聖堂の跡（5）。 */
export function ruinExtra(v: number): VoxelModel {
  if (v === 5) return chapelRuin();
  const m = new VoxelModel(30, 26, 18);
  const S = 6200 + v;
  if (v === 3) {
    walls(m, 5, 5, 24, 20, 0, 10, (u, z, _len, face, x, y) => {
      const top = 3 + Math.floor(vn(u, face.charCodeAt(0), 0, 3, S) * 8);
      return z > top ? 0 : masonry(u, z, S, x, y, { moss: 0.8 });
    });
    rubble(m, 15, 12, 5, 4, 3, S, 0);
    rubble(m, 26, 22, 3, 2, 2, S + 1, 0);
    return m;
  }
  waterPlane(m, 0, 0, 29, 25, S);
  for (const [x, y] of [[5, 5], [24, 5], [5, 20], [24, 20], [14, 5], [14, 20]]) m.box(x, y, 0, x, y, 6 + (x % 4), (xx, yy, zz) => jit(pick(C.timber, xx, yy, zz), xx, yy, zz, 0.08));
  for (let x = 5; x <= 24; x++) for (let y = 5; y <= 20; y++) if (hh(x, y, 0, S) < 0.45) m.put(x, y, 6, woodC(x, y, 6, C.woodGrey));
  charBeam(m, [5, 5, 7], [20, 18, 1], 0.5);
  reeds(m, 40, S);
  return m;
}


/**
 * 町の跡の聖堂の跡（設計書 §15 の置き場所の決まり 1）：南（戸口）を広場に向けた細長い身廊と、北の丸い後陣。
 * 正面の妻壁だけが高く焼け残り、尖った戸口の上が欠けている。横の壁は低く崩れ、細い窓の跡が並ぶ。
 * 中には落ちた鐘と瓦礫。
 */
function chapelRuin(): VoxelModel {
  const m = new VoxelModel(30, 30, 26);
  const S = 6290;
  const x0 = 8, x1 = 21, y0 = 9, y1 = 27;
  // 身廊の床（煤けた敷石）
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.put(x, y, 0, jit(hh(x, y, 0, S) < 0.3 ? shade(C.stone[0], 0.6) : shade(pick(C.stone, x, y, S), 0.75), x, y, 0, 0.06));
  walls(m, x0, y0, x1, y1, 0, 22, (u, z, len, face, x, y) => {
    if (face === 'n') return 0; // 北は後陣へ開く
    if (face === 's') {
      // 正面の妻壁：三角に高く、尖った戸口。上の左が欠けている。
      const mid = (x1 - x0) / 2, k = Math.abs(u - mid);
      const top = 22 - k * 1.3 - (u < mid - 2 && u > 1 ? 6 + Math.floor(vn(u, 1, 0, 2, S) * 4) : 0);
      if (z > top) return 0;
      if (k <= 2 && z <= 7 + (2 - k)) return 0; // 尖った戸口
      if (k <= 1 && z >= 13 && z <= 15) return 0; // 丸窓の跡
      return masonry(u, z, S, x, y, { soot: 0.5 });
    }
    // 横の壁：低く崩れ、ところどころ窓の跡が残る。
    const top = 4 + Math.floor(vn(u, face.charCodeAt(0), 0, 3, S) * 9) + (u > len - 4 ? 5 : 0);
    if (z > top) return 0;
    if (u % 5 === 2 && z >= 5 && z <= 9) return 0;
    return masonry(u, z, S, x, y, { soot: 0.35, moss: 0.4 });
  });
  // 後陣（北の丸い壁）。半分ほど崩れている。
  const ax = (x0 + x1) / 2, ay = y0;
  for (let a = 0; a <= Math.PI; a += 0.06) {
    const x = Math.round(ax + Math.cos(a) * 6.5), y = Math.round(ay - Math.sin(a) * 6.5);
    const top = 3 + Math.floor(vn(Math.round(a * 10), 7, 0, 3, S) * 10);
    for (let z = 0; z <= top; z++) m.put(x, y, z, masonry(Math.round(a * 12), z, S, x, y, { soot: 0.3, moss: 0.5 }));
  }
  for (let y = ay - 6; y <= ay; y++) for (let x = x0 + 1; x < x1; x++) if (Math.hypot(x - ax, y - ay) < 6) m.put(x, y, 0, shade(pick(C.stone, x, y, S), 0.7));
  // 落ちた鐘（傾いて半ば埋もれている）
  m.ell(17, 21, 2, 2.6, 2.6, 2.6, (x, y, z) => (z > 4 ? 0 : jit(hh(x, y, z, S) < 0.3 ? mix(C.bronze, 0x3e5a48, 0.5) : C.bronze, x, y, z, 0.08)));
  m.put(17, 21, 5, shade(C.bronze, 0.7));
  // 瓦礫と落ちた梁
  rubble(m, 11, 14, 3, 4, 3, S, 0.4);
  rubble(m, 19, 11, 2, 2, 2, S + 1, 0.4);
  rubble(m, 4, 22, 3, 2, 2, S + 2, 0.2);
  charBeam(m, [x0 + 1, 16, 9], [x1 - 2, 22, 0], 0.6);
  return m;
}

// ---------------------------------------------------------------------------
// 集落の性格ごとの家（house の 4・5・6）
// ---------------------------------------------------------------------------

/**
 * 丸太小屋（家の型 4）の板葺きの屋根。森の中の小屋で、板は斧で割った手割り。
 * - 軒先：手割りの板は長さが揃わず、所々の板が一枚ずつ下へ長く出る。乾かない北の軒ほど板が反って、よく出る。戸口と窓の上（cutSouth の x の範囲）だけは、雨垂れが当たらないよう切り詰めてある。
 * - 北の斜面：森の陰で乾かず、苔が厚い（軒に近いほど）。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足す。
 */
function logCabinRoof(m: VoxelModel, r: RoofInfo, x0: number, y0: number, x1: number, y1: number, s: number, cutSouth: [number, number][]): void {
  const B = (c: number, x: number, y: number, z: number): number => withMat(jit(c, x, y, z, 0.06, s), MAT.shingle);
  const ridgeY = Math.round((y0 + y1) / 2);
  for (const [y, south] of [[y0, false], [y1, true]] as const)
    for (let x = x0; x <= x1; x++) {
      if (south && cutSouth.some(([a, b]) => x >= a - 1 && x <= b + 1)) continue;
      if (hh(x >> 1, y, 4, s) > (south ? 0.3 : 0.55) || hh(x, y, 5, s) < 0.3) continue;
      const z = r.top(x, y) - r.thick;
      m.put(x, y, z, B(shade(pick(C.shingle, x, 7, s), 0.7), x, y, z));
    }
  for (let y = y0; y < ridgeY; y++)
    for (let x = x0; x <= x1; x++) {
      const z = r.top(x, y), c = m.get(x, y, z);
      // 棟木（いちばん高い段）には苔を付けない。
      if (c && z < r.top(x, ridgeY) && vn(x, y, 0, 4, s + 9) > 0.62 - 0.04 * (ridgeY - y)) m.put(x, y, z, withMat(mix(c & 0xffffff, pick(C.moss, x, y, z), 0.5), MAT.shingle));
    }
}

/** 黒い丸太小屋（森の狩人・木こり）。 */
function logCabin(): VoxelModel {
  const s: HouseSpec = { w: 28, d: 24, h: 26, bx0: 5, by0: 5, bx1: 22, by1: 18, wallH: 8, base: 0, style: 'plank', roof: 'shingle', ridge: 'x', slope: 1.1, over: 2, seed: 71 };
  const m = new VoxelModel(s.w, s.d, s.h);
  const r = buildHouseBody(m, s);
  logCabinRoof(m, r, s.bx0 - s.over, s.by0 - s.over, s.bx1 + s.over, s.by1 + s.over, s.seed, [[9, 11], [16, 17]]);
  // 丸太の段（壁を横縞の黒い丸太に塗り直す）
  for (let z = 0; z <= s.wallH; z++)
    for (let y = s.by0; y <= s.by1; y++)
      for (let x = s.bx0; x <= s.bx1; x++) {
        if (!(x === s.bx0 || x === s.bx1 || y === s.by0 || y === s.by1) || !m.get(x, y, z)) continue;
        const c = z % 2 === 0 ? 0x2e2620 : 0x3a3028;
        m.put(x, y, z, jit(c, x, y, z, 0.06));
      }
  for (const [x, y] of [[s.bx0 - 1, s.by0], [s.bx1 + 1, s.by0], [s.bx0 - 1, s.by1], [s.bx1 + 1, s.by1]]) for (let z = 0; z <= s.wallH; z += 2) m.put(x, y, z, 0x4a3c30);
  const door: HomeDoor = { face: 's', top: 6 };
  doorAt(m, 's', 9, 18, 0, 3, 6);
  homeWindow(m, door, 's', 16, 18, 3, { w: 2, h: 2, shutter: true });
  chimney(m, 20, 10, 21, 12, 0, r.top(20, 11) + 3, 72);
  // 干した獣の皮と角
  m.box(23, 8, 3, 23, 12, 6, (x, y, z) => jit(0x6a5038, x, y, z, 0.1));
  for (const [dx, dz] of [[-1, 0], [-2, 1], [1, 0], [2, 1], [0, 0]] as const) m.put(10 + dx, 19, 7 + dz, C.bone);
  woodpile(m, 1, 6, 10, 2, 4, 'y');
  return m;
}

/**
 * 高床の家（家の型 5）の葦葺き。沼の上で乾く間がなく、葦は重く湿っている。
 * - 棟：束ねた葦を棟に載せ、縄で一定の間に縛る。
 * - 軒：湿った葦が南北の軒で所々垂れる（日の当たらない北ほど）。戸口と窓の上（cutSouth の x の範囲）は、出入りと明かりのために刈ってある。
 * - 軒に近い所：水の照り返しで乾かず、黒い黴の斑が出る（家の葦の色付け tint は黴に掛けない）。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足す。
 */
function stiltReeds(m: VoxelModel, r: RoofInfo, x0: number, y0: number, x1: number, y1: number, s: number, cutSouth: [number, number][], tint: (c: number) => number): void {
  const T = (c: number): number => withMat(c, MAT.thatch);
  const ridgeY = Math.round((y0 + y1) / 2), peak = r.top(x0, ridgeY);
  for (let x = x0; x <= x1; x++) {
    const tie = (x - x0) % 4 === 1;
    for (const y of [ridgeY - 1, ridgeY + 1]) m.put(x, y, peak, tint(ridgeCapC(x, y, peak, s, tie)));
    m.put(x, ridgeY, peak + 1, tint(ridgeCapC(x, ridgeY, peak + 1, s, tie)));
  }
  for (const [y, north] of [[y0, true], [y1, false]] as const)
    for (let x = x0; x <= x1; ) {
      const len = 2 + Math.floor(hh(x, y, 1, s) * 3);
      const droop = hh(x, y, 2, s) < (north ? 0.7 : 0.45);
      for (let i = 0; i < len && x + i <= x1; i++) {
        const x_ = x + i;
        if (!droop || (!north && cutSouth.some(([a, b]) => x_ >= a - 1 && x_ <= b + 1))) continue;
        const z = r.top(x_, y) - r.thick;
        m.put(x_, y, z, tint(T(jit(shade(pick(C.thatch, x_, 3, s), 0.6), x_, y, z, 0.06, s))));
      }
      x += len;
    }
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.min(y - y0, y1 - y), z = r.top(x, y), c = m.get(x, y, z);
      if (c && d < 4 && vn(x, y, 0, 3, s + 11) > 0.55 + 0.06 * d) m.put(x, y, z, T(mix(c & 0xffffff, 0x34372a, 0.45)));
    }
}

/** 高床の家（沼地）：杭の上の床と、葦葺きの屋根、梯子。 */
function stiltHouse(): VoxelModel {
  const m = new VoxelModel(28, 26, 30);
  const lift = 6;
  for (const [x, y] of [[5, 5], [22, 5], [5, 19], [22, 19], [13, 5], [13, 19]]) m.box(x, y, 0, x, y, lift, (xx, yy, zz) => jit(pick(C.timber, xx, yy, zz), xx, yy, zz, 0.06));
  m.box(4, 4, lift, 23, 20, lift, (x, y, z) => woodC(x, y, z, C.woodGrey));
  const s: HouseSpec = { w: 28, d: 26, h: 30, bx0: 6, by0: 6, bx1: 21, by1: 18, wallH: 0, base: 0, style: 'plank', roof: 'thatch', ridge: 'x', slope: 1.25, over: 3, seed: 81 };
  // 壁と屋根は床の上に（z を持ち上げて組む）
  const tmp = new VoxelModel(28, 26, 30 - lift);
  // 壁は窓が軒の下に覗くだけ高くする（低いと、垂れた葦の軒先が表の窓をどの向きからも隠す）。
  const wallH = 11;
  const r = buildHouseBody(tmp, { ...s, wallH });
  // 葦は明るい黄土色に（素材で選ぶ。高さで選ぶと、軒の葦が残り板の妻壁が染まる）。黴は染めずに暗く残すので、葦を足す前に染める。
  const ochre = (c: number): number => mix(c, 0x7a7040, 0.35);
  for (let z = 0; z < tmp.h; z++)
    for (let y = 0; y < tmp.d; y++)
      for (let x = 0; x < tmp.w; x++) {
        const v = tmp.get(x, y, z);
        if (v && matOf(v) === MAT.thatch) tmp.put(x, y, z, ochre(v));
      }
  stiltReeds(tmp, r, s.bx0 - s.over, s.by0 - s.over, s.bx1 + s.over, s.by1 + s.over, s.seed, [[12, 14], [17, 18]], ochre);
  // 素材は保ってコピーする（落とすと葦と板の模様が描かれない）。
  for (let z = 0; z < tmp.h; z++)
    for (let y = 0; y < tmp.d; y++)
      for (let x = 0; x < tmp.w; x++) {
        const v = tmp.vox[tmp.idx(x, y, z)];
        if (v) m.put(x, y, z + lift + 1, v);
      }
  const door: HomeDoor = { face: 's', top: lift + 6 };
  doorAt(m, 's', 12, 18, lift + 1, 3, 5);
  homeWindow(m, door, 's', 17, 18, lift + 3, { w: 2, h: 2 });
  // 梯子
  for (let z = 0; z <= lift; z++) { m.put(12, 22 - Math.round(z * 0.4), z, C.wood[1]); m.put(14, 22 - Math.round(z * 0.4), z, C.wood[1]); if (z % 2 === 0) m.put(13, 22 - Math.round(z * 0.4), z, C.wood[3]); }
  waterPlane(m, 0, 0, 27, 25, 82);
  reeds(m, 20, 83);
  // 吊るした魚と網
  m.box(24, 10, lift + 2, 24, 14, lift + 4, ROPE);
  for (const y of [11, 13]) m.put(24, y, lift + 1, 0x8a9088);
  return m;
}

/** 継ぎ当ての小屋（灰の荒野）：天幕と鉄板。 */
function patchedShack(): VoxelModel {
  const m = new VoxelModel(28, 24, 22);
  const S = 6300;
  // 低い石積みの腰壁
  walls(m, 5, 5, 22, 18, 0, 3, (u, z, _l, face, x, y) => (face === 's' && u >= 7 && u <= 9 ? 0 : masonry(u, z, S, x, y, { moss: 0, soot: 0.4 })));
  // 天幕の屋根（つぎはぎの布と鉄板）
  // 鉄板は固く、まっすぐ張る。布は棟に沿って支えの柱（x 13〜14）から離れた所で一段たるみ、軒では裾がほつれて続けて垂れる。
  // 鉄板は縁から風にあおられるので、縁（隣が鉄板でない所）に石を載せる。軒の高さは変えない（下げると当たりの形が変わる）。
  const zAt = (d: number): number => 4 + Math.round(d * 0.9);
  // 屋根の外は鉄板でない（外周の鉄板は縁として石を載せる）。
  const isIron = (x: number, y: number): boolean => x >= 3 && x <= 24 && y >= 3 && y <= 20 && vn(x, y, 0, 4, S) < 0.35;
  const dOf = (y: number): number => Math.min(y - 3, 20 - y);
  const sagOf = (x: number, y: number): number => {
    const p = vn(x, y, 0, 4, S);
    return p >= 0.35 && p < 0.6 && dOf(y) >= 2 && Math.abs(x - 13.5) > 4 && hh(x >> 1, y >> 1, 3, S) < 0.7 ? 1 : 0;
  };
  for (let y = 3; y <= 20; y++)
    for (let x = 3; x <= 24; x++) {
      const d = dOf(y);
      const patch = vn(x, y, 0, 4, S);
      const iron = patch < 0.35, cloth = !iron && patch < 0.6;
      const sag = sagOf(x, y);
      const z = zAt(d) - sag;
      const c = iron ? jit(mix(C.rust, C.ironDark, hh(x, y, 0, S)), x, y, z, 0.08) : cloth ? jit(pick(CLOTH, x, y, 0), x, y, z, 0.08) : jit(0x5a5246, x, y, z, 0.08);
      m.put(x, y, z, c);
      // たるんだ所と棟側の隣の段の差が 2 になる所は、隣の下に布の折れ目を足して隙間を塞ぐ（屋根は一層なので、塞がないと中が透ける）。
      const yUp = y < 12 ? y + 1 : y - 1;
      if (sag && zAt(dOf(yUp)) - sagOf(x, yUp) - z >= 2) {
        // 隣の段の材の色で塞ぐ（鉄板の下に布の色が覗かないように）。
        const p = vn(x, yUp, 0, 4, S), zz = z + 1;
        const up = p < 0.35 ? mix(C.rust, C.ironDark, hh(x, yUp, 0, S)) : p < 0.6 ? pick(CLOTH, x, yUp, 0) : 0x5a5246;
        m.put(x, yUp, zz, jit(shade(up, 0.75), x, yUp, zz, 0.08));
      }
      if (cloth && d === 0 && hh(x >> 2, y, 4, S) < 0.5) m.put(x, y, z - 1, shade(c, 0.8));
      const edge = iron && (!isIron(x - 1, y) || !isIron(x + 1, y) || !isIron(x, y - 1) || !isIron(x, y + 1));
      if (edge && d >= 1 && hh(x >> 1, y >> 1, 5, S) < 0.3 && hh(x, y, 6, S) < 0.35) m.put(x, y, z + 1, jit(pick(C.stoneDark, x, y, 0), x, y, z + 1, 0.06));
    }
  m.box(13, 11, 0, 14, 12, 14, timberC);
  doorAt(m, 's', 12, 18, 0, 3, 4);
  // 炉と煤
  m.box(24, 14, 0, 26, 16, 3, (x, y, z) => masonry(x + y, z, S + 1, x, y, { soot: 0.8 }));
  m.put(25, 15, 4, C.emberHot);
  m.light(25, 15, 5, 40);
  crate(m, 1, 20, 0, 3, 3, 2);
  for (let i = 0; i < 6; i++) m.put(2 + i * 3, 22, 0, i % 2 ? C.rust : C.ironDark);
  return m;
}

/** house の新しい型。 */
export function houseExtra(v: number): VoxelModel {
  if (v === 4) return logCabin();
  if (v === 5) return stiltHouse();
  return patchedShack();
}

/** 目印（LANDMARKS の並び。その後に墓所の納骨堂・霊廟が GRAVE_FORMS の並びで続く）。 */
export function landmark(v: number): VoxelModel {
  return [bellAbbey, gallows, brokenBridge, giantBones, lampChapel, burntManor, swordField, hangTree, quarryPit, starTower, sunkenInn, beaconFort, knightTomb, originWell, ...GRAVE_MARKS][v]?.() ?? new VoxelModel(1, 1, 1);
}

/**
 * 渡し場の朽ちた桟橋（渡し場の町の、川べりの飾り。穢れの元は町の中の渡し舟の目印。town.ts の ferryLanding）。
 * 陸の端に舟を繋いだ杭と綱、南へ桁と板。板は所々抜け、先は崩れて杭だけが残る。形の決め（大きさ・陸の端・杭）は art/pier.ts。
 * 陸の端・水の上の先・幅は world/town.ts の PIER_LAND・PIER_WATER・PIER_HALF_W が使うので、変えたら合わせる。
 */
export function ferryPier(): VoxelModel {
  const m = new VoxelModel(PIER_W, PIER_D, PIER_H);
  const S = 5310;
  const plank = (x: number, y: number, z: number) => jit(shade(pick(C.woodGrey, y, x >> 2, S), hh(x, y, 0, S) < 0.3 ? 0.82 : 1), x, y, z, 0.06, S);
  const X0 = PIER_X0, X1 = PIER_X1, Y0 = PIER_LAND_ROW, Y1 = PIER_Y1, D = PIER_DECK_Z;
  const [moor, moor2, ...posts] = PIER_POSTS;
  // 舟を繋いだ杭（陸の端の両脇）と綱。
  for (const [x, y, h] of [moor, moor2]) m.box(x, y, 0, x, y, h, timberC);
  m.box(moor[0], Y0, PIER_ROPE_Z, PIER_ROPE_X1, Y0, PIER_ROPE_Z, () => ROPE);
  // 両脇の桁。
  for (let y = Y0; y <= Y1 - 6; y++) {
    m.put(X0, y, D - 1, timberC(X0, y, D - 1));
    m.put(X1, y, D - 1, timberC(X1, y, D - 1));
  }
  for (let y = Y0; y <= Y1; y++) {
    // 抜けた板：所々と、先へ行くほど多く。先の三列は崩れて杭だけ。先の方の板は片側が欠ける。
    if (hh(0, y, 1, S) < 0.12 + (y - Y0) * 0.012 || y > Y1 - 3) continue;
    const x0 = y > Y1 - 9 && hh(1, y, 0, S) < 0.5 ? X0 + 2 : X0, x1 = y > Y1 - 9 && hh(2, y, 0, S) < 0.4 ? X1 - 2 : X1;
    for (let x = x0; x <= x1; x++) m.put(x, y, D, plank(x, y, D));
  }
  // 桁を支える杭：二列。一本は折れて短い。
  for (const [x, y, h] of posts) m.box(x, y, 0, x, y, h, timberC);
  return m;
}

/**
 * 桟橋（全体のモデル src。冬は雪を積もらせた物）から、分けて描く型 v（art/pier.ts の pierPartOf。1 は板とその下、2 からは杭）を切り出す。
 * 型の四角（PIER_BOXES）だけの小さなモデルにする（全体の大きさのまま焼くと、杭一本ごとに桟橋全体の大きさの画像になる）。
 * 雪は切る前の全体に積もらせる（切ってから積もらせると、板より下だけ残した杭の切り口のてっぺんに雪が載る）。
 */
export function ferryPierPart(src: VoxelModel, v: number): VoxelModel {
  const [x0, x1, y0, y1] = PIER_BOXES[v], partOf = pierPartOf;
  const m = new VoxelModel(x1 - x0, y1 - y0, src.h);
  for (let z = 0; z < src.h; z++)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) if (partOf(x, y, z) === v) m.vox[m.idx(x - x0, y - y0, z)] = src.vox[src.idx(x, y, z)];
  return m;
}

/** 町の目印（TOWN_KINDS の並び）。 */
export function townmark(v: number): VoxelModel {
  return [townMill, townInn, townSmith, townMarket, townAbbey, townFort, townQuarry, townCharcoal, townFerry][v]?.() ?? new VoxelModel(1, 1, 1);
}

void groundTop;
void lantern;
void ironC;
void boards;
void roof;
void roofColor;
