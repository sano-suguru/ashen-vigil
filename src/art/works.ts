// 本拠地の門と、主人公が置く守りの物・宝の櫃のモデル。
import { VoxelModel, shade, pick, hash3 } from '../render/voxel';
import { C, hh, jit } from './models';

const wood = (s: number) => (x: number, y: number, z: number) => jit(pick(C.timber, x >> 1, y >> 1, s), x, y, z, 0.08, s);
const plank = (s: number) => (x: number, y: number, z: number) => jit(pick(C.wood, x, z >> 1, s), x, y, z, 0.07, s);
const grey = (s: number) => (x: number, y: number, z: number) => jit(pick(C.woodGrey, x >> 1, y, s), x, y, z, 0.07, s);
const stoneC = (s: number) => (x: number, y: number, z: number) => jit(pick(C.stone, (x + z) >> 1, y >> 1, s), x, y, z, 0.07, s);

/**
 * 門（lychgate）：墓地の入口の、屋根を掛けた門。真ん中に棺を置く石の台がある。人は台の脇を通る。
 * v = 1 は蓋の開いた棺が載っている（主人公の起き上がった棺）。
 */
export function lychgate(v: number): VoxelModel {
  const m = new VoxelModel(30, 20, 26), S = 6101;
  for (const x of [4, 25]) {
    m.box(x - 1, 3, 0, x + 1, 16, 3, stoneC(S));
    for (const y of [4, 15]) { m.box(x, y, 4, x, y, 15, wood(S)); m.beam([x, y, 11], [x === 4 ? x + 3 : x - 3, y, 15], 0.5, wood(S + 1)); }
    m.box(x, 4, 15, x, 15, 15, wood(S));
    for (let y = 5; y < 15; y += 2) m.box(x, y, 4, x, y, 8, grey(S));
    m.box(x, 4, 9, x, 15, 9, wood(S + 2));
  }
  m.box(3, 4, 16, 26, 4, 16, wood(S)); m.box(3, 15, 16, 26, 15, 16, wood(S));
  for (let y = 0; y < 20; y++) {
    const k = Math.min(y, 19 - y), z = 15 + Math.round(k * 0.92);
    for (let x = 1; x <= 28; x++) {
      if (hh(x >> 1, y >> 1, 3, S) < 0.05) continue;
      const c = jit(shade(pick(C.shingle, x >> 1, y >> 1, S), (y & 1) ? 0.86 : 1.05), x, y, z, 0.07, S);
      m.put(x, y, z, c); m.put(x, y, z - 1, shade(c, 0.7));
      if (hh(x, y, 9, S) < 0.13) m.put(x, y, z, jit(pick(C.moss, x, y, S), x, y, z, 0.1));
    }
  }
  m.box(1, 9, 24, 28, 10, 24, wood(S + 3));
  m.box(11, 6, 0, 18, 13, 2, stoneC(S + 4));
  if (v === 1) {
    m.box(12, 5, 3, 17, 14, 5, plank(S + 5)); m.box(13, 6, 4, 16, 13, 5, 0); m.box(13, 6, 3, 16, 13, 3, jit(0x4c463c, 1, 1, 1));
    m.beam([20, 6, 1], [20, 14, 4], 1, plank(S + 6));
  }
  m.light(4, 17, 12, 90);
  return m;
}

/** 宝の櫃：木の櫃と鉄帯の櫃。2・3 は開いた姿。 */
export function chest(v: number): VoxelModel {
  const m = new VoxelModel(18, 14, 14), iron = (v & 1) === 1, open = v >= 2, S = 6201 + v;
  m.box(2, 3, 0, 15, 10, 5, plank(S));
  const band = iron ? C.bronze : C.ironDark;
  for (const x of [2, 6, 11, 15]) m.box(x, 3, 0, x, 10, 5, band);
  if (open) {
    m.box(3, 4, 4, 14, 9, 5, 0); m.box(3, 4, 3, 14, 9, 3, 0x1a1512);
    m.box(2, 2, 5, 15, 2, 10, plank(S)); for (const x of [2, 6, 11, 15]) m.box(x, 2, 5, x, 2, 10, band);
  } else {
    m.box(2, 3, 6, 15, 10, 7, plank(S + 1)); m.box(2, 4, 8, 15, 9, 8, plank(S + 1));
    for (const x of [2, 6, 11, 15]) { m.box(x, 3, 6, x, 10, 7, band); m.box(x, 4, 8, x, 9, 8, band); }
    m.box(8, 11, 4, 9, 11, 6, iron ? C.gold : C.iron);
  }
  return m;
}

/** 杭の床。漁網は四隅で留め、踏まれると中央をすくい上げる。 */
export function spikes(v: number): VoxelModel {
  const m = new VoxelModel(30, 30, 16), S = 6301, drawn = v === 2;
  for (let y = 2; y < 28; y++) for (let x = 2; x < 28; x++) if (hh(x, y, 0, S) < 0.8) m.put(x, y, 0, jit(pick(C.soil, x >> 1, y >> 1, S), x, y, 0, 0.12));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = 5 + i * 6 + (j & 1) * 2, y = 5 + j * 6, h = 7 + Math.floor(hash3(i, j, S) * 4);
    m.beam([x, y, 0], [x + 1.6, y + 1.2, h], 1, grey(S)); m.put(x + 2, y + 1, h, 0xb1a384);
  }
  if (v) {
    for (const x of [3, 27]) for (const y of [3, 27]) {
      m.cyl(x, y, 0, 9, 1.4, wood(S));
      m.cyl(x, y, 6, 7, 1.7, C.rope); m.put(x, y, 10, 0xbca681);
    }
    for (let y = 0; y <= 24; y++) for (let x = 0; x <= 24; x++) {
      const edge = Math.min(x, y, 24 - x, 24 - y);
      if (!edge) m.put(3+x, 3+y, 7, (x+y)%3 ? C.rope : 0xa5936a);
      else if ((x+y)%6 === 0 || (x-y)%6 === 0) {
        const z = drawn ? 7 + edge*0.6 : 7 - edge*0.35;
        m.put(3+x, 3+y, z, x%3 ? 0x678078 : 0xa4aa88);
      }
    }
    for (const x of [3, 27]) for (const y of [10, 20]) m.ell(x, y, 7, 1.4, 1, 1, 0xba9050);
  }
  return m;
}

/** 油火。炉を挟んで二本の腕が壺を跳ね上げる。割れやすい土の壺だけを取り換える。 */
export function firepot(v: number): VoxelModel {
  const m = new VoxelModel(26, 26, 23), S = 6401, kiln = v & 1, arm = v >> 1;
  m.box(3, 3, 0, 22, 22, 0, grey(S));
  for (const x of [4, 21]) {
    m.box(x-1, 3, 1, x+1, 22, 2, wood(S));
    m.box(x, 8, 2, x, 15, 3, C.iron);
  }
  const pot = (x: number, y: number, z: number) => {
    m.ell(x, y, z, 3, 3, 3.4, (a,b,c) => jit(0x865139, a,b,c,0.14,S));
    m.cyl(x, y, z+3, z+4, 1.7, 0x472c23); m.put(x-1, y+1, z+2, 0xbd7752);
  };
  pot(7, 6, 4); pot(18, 6, 4);
  if (kiln) {
    // 炉口の下の二段に通風口。黒く焼けた目地で組み方を読ませる。
    const brick = (x: number, y: number, z: number) => jit(z < 6 ? 0x7d4233 : 0xac5d39, x,y,z,0.13,S);
    for (let i = 0; i < 3; i++) {
      const z=1+i*3;
      m.box(7, 9, z, 18, 18, z+2, 0x371f19);
      for (const y of [9,18]) for (const x of [7,13]) m.box(x, y, z+1, x+4, y, z+2, brick);
      for (const x of [7,18]) m.box(x, 10, z+1, x, 17, z+2, brick);
    }
    m.box(11,17,2,14,18,5,0x241914); m.box(12,18,2,13,18,2,0xe6782c);
    m.box(6, 8, 10, 19, 19, 10, C.ironDark);
  } else m.box(8,10,1,17,17,5,wood(S+1));
  const z=kiln ? 11 : 6;
  m.cyl(13,13,z,z+1,4.4,C.iron); m.cyl(13,13,z+2,z+2,3.6,0x882b13); m.cyl(13,13,z+3,z+3,2.5,C.ember);
  const y = [20, 14, 18][arm], top = [5, 15, 12][arm];
  for (const x of [5,20]) {
    m.beam([x,9,1],[x,12,8],1,C.ironDark);
    m.beam([x,12,8],[x,y,top],1.2,wood(S+4));
    m.put(x,13,9,0xb19062);
  }
  m.box(5,y-1,top,20,y,top,C.ironDark);
  if (arm === 0) pot(12,20,top+3);
  m.light(13,13,z+4,62);
  return m;
}

/** 据え弩。二つの束をねじる枠と、巻上機から前へ飛び出す太矢。射線は南（+y）。 */
export function ballista(v: number): VoxelModel {
  const m = new VoxelModel(40, 40, 21), S = 6501, torsion = v & 1, pull = v >> 1;
  const nock = [17,13,8,24][pull], tip = [23,21,18,25][pull];
  m.cyl(20, 20, 0, 7, 2.3, wood(S));
  m.cyl(20, 20, 7, 8, 4, C.iron);
  for (const [x, y] of [[9, 11], [30, 11], [20, 30]] as const) {
    m.beam([x,y,1], [20,20,7], 1.5, wood(S));
    m.box(x-1,y-1,0,x+1,y+1,1,C.ironDark);
  }
  m.box(17, 5, 9, 23, 32, 11, plank(S)); m.box(19, 5, 12, 21, 32, 12, grey(S));
  for (const x of [17,23]) m.box(x, 7, 12, x, 31, 12, C.ironDark);
  m.box(12, 6, 9, 28, 7, 10, C.iron);
  for (const side of [-1, 1]) {
    const x = 20+side*7, xt = 20+side*18;
    m.box(x-1, 5, 8, x+1, 8, 12, wood(S+3));
    m.put(x, 6, 13, C.gold);
    m.beam([20,29,11], [x,26,11], 1.5, wood(S+1));
    m.beam([x,26,11], [xt,tip,11], 1.2, wood(S+1));
    if (torsion) {
      m.box(x-4, 24, 8, x+4, 28, 9, C.ironDark);
      m.cyl(x,26,9,16,2.5,(a,b,c)=>((b+c+side*a)%3 ? 0x96744b : 0xd1b06d));
      for (const z of [9,15]) m.cyl(x,26,z,z,3.1,C.iron);
      m.box(x-1, 25, 16, x+1, 27, 16, 0xba904f);
      m.beam([x, 26, 13], [xt, tip, 13], 0.96, C.bronze);
      m.beam([x, 26, 8], [20+side*3, 14, 10], 0.9, C.iron);
    }
    m.cyl(xt,tip,10,13,1.1,C.iron);
    m.beam([xt,tip,13], [20,nock,13], torsion ? 0.85 : 0.58, torsion ? 0xe1bd7a : 0xb5ab94);
  }
  if (pull !== 3) {
    const t = nock+21;
    m.box(20, nock, 13, 20, t-1, 13, 0xbb8952);
    m.box(19,nock+1,13,21,nock+3,13,0x8e4730);
    for (let i=0; i<4; i++) m.box(20-(i>>1), t-i, 13, 20+(i>>1), t-i, 13, i ? 0x979695 : 0xdacfb9);
  }
  return m;
}

/** 聖灯。葬列から舌を持ち帰ると、柱の間に鐘を掛ける。 */
export function holylamp(v: number): VoxelModel {
  const m = new VoxelModel(18, 18, 33), S = 6601;
  m.box(4,4,0,13,13,2,stoneC(S)); m.box(5,5,3,12,12,4,stoneC(S+1));
  if (v) {
    for (const x of [3,14]) {
      m.box(x-1,7,0,x+1,10,18,stoneC(S+2));
      for (const z of [4,15]) m.box(x-1,6,z,x+1,11,z,C.bronze);
    }
    const s = v===2 ? 1 : v===3 ? -1 : 0;
    const tone = (x:number,y:number,z:number) => jit(z < 12 ? 0x58746a : 0x7c8c77,x,y,z,0.09,S);
    m.box(2,6,17,15,11,18,stoneC(S));
    m.cyl(8,9,14,16,1.6,0x9d8456);
    m.cyl(8,9+s,11,14,2.9,tone); m.cyl(8,9+s,10,11,3.4,tone);
    m.cyl(8,9+s*2,9,9,4.3,C.bronze); m.cyl(8,9+s*2,8,8,4.2,0xba9959);
    m.beam([8,9+s*2,8],[8,10+s*4,6],0.8,C.iron);
    m.ell(8,10+s*4,6,1.6,1.5,1.5,0xd8ae61);
  } else m.box(7,7,5,10,10,17,stoneC(S+2));
  m.box(5,5,18,12,12,18,stoneC(S));
  for (const x of [6,11]) for (const y of [6,11]) m.box(x,y,19,x,y,24,C.ironDark);
  m.box(7,7,19,10,10,22,0xe8dca0); m.box(5,5,25,12,12,25,stoneC(S));
  m.box(6,6,26,11,11,27,stoneC(S)); m.box(8,8,28,9,9,29,C.gold);
  m.light(9,9,21,120);
  return m;
}

/** 薬草の作業台。 */
export function herbbench(): VoxelModel {
  const m = new VoxelModel(34, 20, 22), S = 6701;
  for (const x of [3, 30]) for (const y of [4, 15]) m.box(x, y, 0, x, y, 7, wood(S));
  m.box(2, 3, 8, 31, 16, 8, plank(S)); m.box(2, 3, 9, 31, 3, 18, plank(S + 1)); m.box(3, 4, 13, 30, 6, 13, grey(S));
  for (let i = 0; i < 6; i++) { const x = 5 + i * 5; m.box(x, 4, 14, x + 1, 5, 16, [0x4a5236, 0x5c3a35, 0x3e5040, 0x6a5d40, 0x4b3a55, 0x7c5a26][i]); }
  m.ell(10, 11, 10, 3, 3, 2, (x, y, z) => jit(0x5c5a55, x, y, z, 0.1)); m.box(18, 9, 9, 24, 13, 9, C.parchment[0]); m.box(26, 8, 9, 28, 10, 12, 0x3e5040);
  for (let x = 4; x < 30; x += 4) m.box(x, 3, 17, x + 1, 4, 20, pick(C.moss, x, 1, S));
  return m;
}
