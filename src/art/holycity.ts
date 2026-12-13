// 聖都の試作の模型（大聖堂・市壁・壁の塔・大門）。集落の聖堂・石壁より一回り大きく、高さで都の大きさを見せる。
// 向きの決まりは models.ts と同じ（x 東、y 南、z 上。戸口は南面。壁は x 方向に伸びる）。
import { VoxelModel, shade, pick, withMat, MAT } from '../render/voxel';
import { C, FACE, crenels, hh, jit, mix, vn, masonry, walls, roof, roofColor, gables, mossTops, windowAt, woodC, ironC, doorAt, chimney, timberC, type Face, type RoofSpec } from './models';

const stained = (seed: number) => (i: number, j: number): number => {
  if (j % 4 === 3) return 0x2a2826; // 鉛の横桟
  return shade(pick(C.stained, i, j, seed), 0.95 + hh(i, j, seed) * 0.15);
};

/** 尖頭窓（色ガラス）。 */
function lancet(m: VoxelModel, face: Face, x: number, y: number, z: number, h: number, seed: number, lit: boolean): void {
  windowAt(m, face, x, y, z, { w: 2, h, glass: stained(seed), frame: C.stoneLight[0], sill: C.stoneLight[1], lit, radius: 50, arch: true });
  const f = FACE[face];
  m.put(x, y, z + h + 1, C.stoneLight[0]);
  m.put(x + f.ax, y + f.ay, z + h + 1, C.stoneLight[0]);
}

/** 細い尖塔（四角錐）。頂に金の十字。 */
function spire(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z0: number, slope: number, S: number): number {
  const sp: RoofSpec = {
    x0, y0, x1, y1, z0, axis: 'x', slope, hip: 1,
    color: (x, y, z, d) => {
      let c = pick(C.slate, (x + y) >> 1, z >> 1, S);
      if ((x + y + (z >> 2)) % 3 === 0) c = shade(c, 0.9);
      if (d < 1) c = C.stoneDark[0];
      if (vn(x, y, z, 4, S) > 0.78) c = mix(c, C.moss[2], 0.35);
      return jit(c, x, y, z, 0.05);
    },
  };
  const info = roof(m, sp);
  const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
  const tip = info.top(cx, cy);
  m.box(cx, cy, tip + 1, cx, cy, Math.min(m.h - 1, tip + 6), C.gold);
  m.box(cx - 1, cy, tip + 4, cx + 1, cy, tip + 4, shade(C.gold, 0.9));
  return tip;
}

/**
 * 大聖堂。長い身廊を南北に通し、南（正面）に二つの塔と大扉、北に後陣、真ん中に袖廊と交差部の尖塔。
 * 側廊の外の控え壁から身廊の壁へ、飛び梁を架ける。
 */
export function cathedral(): VoxelModel {
  const W = 66, D = 108, H = 104;
  const m = new VoxelModel(W, D, H);
  const S = 901;
  const st = (soot: number) => (u: number, z: number, _l: number, _f: Face, x: number, y: number) => masonry(u, z, S, x, y, { moss: 0.5, soot });
  const nx0 = 23, nx1 = 43, ny0 = 22, ny1 = 92, nH = 32; // 身廊
  const ax0 = 13, ax1 = 53, aH = 16; // 側廊の外の壁
  const ty0 = 36, ty1 = 48, tx0 = 5, tx1 = 61; // 袖廊
  // 基壇
  m.box(ax0 - 2, ny0 - 2, 0, ax1 + 2, ny1 + 2, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  m.box(tx0 - 2, ty0 - 2, 0, tx1 + 2, ty1 + 2, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  // 側廊（外の壁と、身廊へ上る片流れの屋根）
  walls(m, ax0, ny0 + 8, ax1, ny1, 1, aH, st(0.1));
  for (let y = ny0 + 7; y <= ny1 + 1; y++) {
    for (let x = ax0 - 1; x < nx0; x++) {
      const z = aH + Math.floor((x - (ax0 - 1)) * 0.75);
      for (let k = 0; k < 2; k++) m.put(x, y, z - k, jit(pick(C.slate, x >> 1, (y + (z & 1)) >> 1, S + 3), x, y, z - k, 0.05));
    }
    for (let x = nx1 + 1; x <= ax1 + 1; x++) {
      const z = aH + Math.floor(((ax1 + 1) - x) * 0.75);
      for (let k = 0; k < 2; k++) m.put(x, y, z - k, jit(pick(C.slate, x >> 1, (y + (z & 1)) >> 1, S + 3), x, y, z - k, 0.05));
    }
  }
  // 身廊の壁と屋根
  walls(m, nx0, ny0, nx1, ny1, 1, nH, st(0.18));
  const nr: RoofSpec = { x0: nx0 - 1, y0: ny0, x1: nx1 + 1, y1: ny1, z0: nH - 1, axis: 'y', slope: 1.15, color: roofColor('slate', S, 0.3) };
  const nri = roof(m, nr);
  gables(m, nr, nri, nx0, ny0, nx1, ny1, nH + 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0, soot: 0.1 }));
  // 袖廊
  walls(m, tx0, ty0, tx1, ty1, 1, nH - 2, st(0.15));
  const tr: RoofSpec = { x0: tx0, y0: ty0 - 1, x1: tx1, y1: ty1 + 1, z0: nH - 3, axis: 'x', slope: 1.15, color: roofColor('slate', S + 1, 0.3) };
  const tri = roof(m, tr);
  gables(m, tr, tri, tx0, ty0, tx1, ty1, nH - 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0, soot: 0.1 }));
  // 袖廊の妻の丸窓
  for (const x of [tx0, tx1])
    for (let y = ty0; y <= ty1; y++)
      for (let z = nH - 2; z <= nH + 10; z++) {
        const d = Math.hypot(y - 42, z - (nH + 3));
        if (d <= 4.6) m.put(x, y, z, d <= 1.2 ? C.stained[3] : d < 3.6 ? (Math.round(Math.atan2(z - nH - 3, y - 42) * 2.5) % 2 ? C.stained[0] : C.stained[2]) : C.stoneLight[0]);
      }
  // 側廊の窓と控え壁、身廊の高窓、飛び梁（袖廊をよけて柱間ごとに）
  const bays = [32, 54, 62, 70, 78, 86];
  for (const by of bays) {
    for (const [wx, dir] of [[ax0, -1], [ax1, 1]] as const) {
      m.box(wx + dir, by, 0, wx + dir * 3, by + 1, aH + 4, (x, y, z) => masonry(y + x, z, S + 2, x, y, { moss: 0.8 }));
      m.box(wx + dir, by, aH + 5, wx + dir * 2, by + 1, aH + 8, (x, y, z) => masonry(y + x, z, S + 2, x, y, { moss: 0.4 }));
      m.put(wx + dir, by, aH + 9, C.stoneLight[2]);
      // 飛び梁：控え壁の頂から身廊の壁の肩へ
      const to = dir < 0 ? nx0 - 1 : nx1 + 1;
      m.beam([wx + dir * 1.5, by + 0.5, aH + 7], [to, by + 0.5, nH - 4], 0.6, (x, y, z) => masonry(Math.round(x + z), Math.round(z), S + 4, Math.round(x), Math.round(y), { moss: 0.2 }));
    }
  }
  for (const wy of [28, 58, 66, 74, 82]) {
    lancet(m, 'w', ax0, wy, 5, 7, S + wy, false);
    lancet(m, 'e', ax1, wy, 5, 7, S + wy + 1, false);
    lancet(m, 'w', nx0, wy, aH + 6, 8, S + wy + 2, wy === 66);
    lancet(m, 'e', nx1, wy, aH + 6, 8, S + wy + 3, wy === 74);
  }
  for (const wx of [10, 17, 47, 54]) {
    lancet(m, 's', wx, ty1, 6, 10, S + wx, wx === 17);
    lancet(m, 'n', wx, ty0, 6, 10, S + wx + 5, false);
  }
  // 後陣（北の半円）と半円錐の屋根
  const acx = 33, acy = ny0, ar = 11;
  for (let y = 0; y <= acy; y++)
    for (let x = acx - ar - 2; x <= acx + ar + 2; x++) {
      const r = Math.hypot(x - acx, y - acy);
      if (r <= ar + 0.5 && r > ar - 0.9) for (let z = 0; z <= nH - 6; z++) m.put(x, y, z, masonry(Math.round(Math.atan2(y - acy, x - acx) * 10), z, S + 5, x, y, { moss: 0.6, soot: 0.12 }));
      if (r <= ar + 1.6) {
        const top = nH - 5 + Math.floor((ar + 1.6 - r) * 1.1);
        const a = Math.round(Math.atan2(y - acy, x - acx) * 10);
        for (let k = 0; k < 2; k++) {
          let c = pick(C.slate, a, top - k, S);
          if ((top - k) % 2 === 0) c = shade(c, 0.9);
          m.put(x, y, top - k, jit(c, x, y, top - k, 0.05));
        }
      }
    }
  for (const ang of [-1.1, -0.4, 0.4, 1.1]) {
    const x = Math.round(acx + Math.sin(ang) * ar), y = Math.round(acy - Math.cos(ang) * ar);
    for (let z = 6; z <= 18; z++) m.put(x, y, z, z === 18 ? C.stoneLight[0] : z % 4 === 3 ? 0x2a2826 : shade(pick(C.stained, z, y, 3), 0.92));
  }
  // 交差部の塔と細い尖塔
  const cx0 = 27, cx1 = 39, cy0 = 36, cy1 = 48, cH = nH + 14;
  walls(m, cx0, cy0, cx1, cy1, nH - 4, cH, st(0.15));
  for (const face of ['s', 'n', 'e', 'w'] as Face[]) {
    const fx = face === 'e' ? cx1 : face === 'w' ? cx0 : 31, fy = face === 's' ? cy1 : face === 'n' ? cy0 : 40;
    windowAt(m, face, fx, fy, nH + 5, { w: 3, h: 6, glass: () => 0x22201e, frame: C.stoneLight[0], sill: C.stoneLight[1], lit: false, arch: true });
  }
  for (const [x, y] of [[cx0, cy0], [cx1, cy0], [cx0, cy1], [cx1, cy1]]) m.box(x, y, cH + 1, x, y, cH + 4, (xx, yy, z) => (z === cH + 4 ? C.stoneLight[2] : jit(C.stone[0], xx, yy, z)));
  spire(m, cx0 + 1, cy0 + 1, cx1 - 1, cy1 - 1, cH + 1, 3.6, S + 7);
  // 正面の二つの塔（南）
  const fy0 = 84, fy1 = 99, fH = 60;
  for (const [x0, x1] of [[ax0, ax0 + 13], [ax1 - 13, ax1]]) {
    walls(m, x0, fy0, x1, fy1, 0, fH, (u, z, len, _f, x, y) => {
      if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, u, S), x, y, z, 0.04);
      return masonry(u, z, S + 6, x, y, { moss: 0.5, soot: 0.14 });
    });
    m.box(x0 + 1, fy0 + 1, fH, x1 - 1, fy1 - 1, fH, C.stoneDark[0]);
    for (const z of [aH + 2, nH + 2, fH - 12]) walls(m, x0 - 1, fy0 - 1, x1 + 1, fy1 + 1, z, z, (u, zz, _l, _f, x, y) => jit(C.stoneLight[1], x, y, zz + u, 0.05));
    // 鐘の階の開口（各面に二つ）
    for (const face of ['s', 'e', 'w', 'n'] as Face[]) {
      const along = face === 's' || face === 'n';
      const fx = face === 'e' ? x1 : face === 'w' ? x0 : 0, fy = face === 's' ? fy1 : face === 'n' ? fy0 : 0;
      for (const o of [3, 8]) {
        const px = along ? x0 + o : fx, py = along ? fy : fy0 + o + 1;
        windowAt(m, face, px, py, fH - 10, { w: 3, h: 8, glass: () => 0x1e1c1a, frame: C.stoneLight[0], sill: C.stoneLight[1], lit: false, arch: true });
      }
      if (face === 's') lancet(m, 's', x0 + 6, fy1, nH - 6, 9, S + x0, false);
    }
    // 角の控え壁
    for (const [bx, by] of [[x0 - 1, fy1], [x1 + 1, fy1], [x0 - 1, fy0 + 2], [x1 + 1, fy0 + 2]]) m.box(bx, by, 0, bx, by - 1, nH, (x, y, z) => masonry(y, z, S + 8, x, y, { moss: 0.8 }));
    for (const [px, py] of [[x0, fy0], [x1, fy0], [x0, fy1], [x1, fy1]]) m.box(px, py, fH + 1, px, py, fH + 5, (x, y, z) => (z === fH + 5 ? C.stoneLight[2] : jit(C.stone[0], x, y, z)));
    spire(m, x0, fy0, x1, fy1, fH + 1, 2.6, S + x0);
  }
  // 正面の壁（塔の間）と大扉、薔薇窓
  const gx0 = ax0 + 14, gx1 = ax1 - 14;
  m.box(gx0, fy1 - 2, 0, gx1, fy1, nH + 4, (x, y, z) => masonry(x, z, S + 9, x, y, { moss: 0.4, soot: 0.12 }));
  for (let x = gx0; x <= gx1; x++) for (let z = nH + 5; z <= nH + 5 + Math.min(x - gx0, gx1 - x); z++) m.put(x, fy1 - 2, z, masonry(x, z, S + 9, x, fy1 - 2, { moss: 0, soot: 0.1 }));
  const rz = nH - 6;
  for (let x = gx0 + 1; x < gx1; x++)
    for (let z = rz - 7; z <= rz + 7; z++) {
      const d = Math.hypot(x - 33, z - rz);
      if (d > 6.6) continue;
      const a = Math.atan2(z - rz, x - 33);
      const c = d <= 1.3 ? C.stained[3] : d > 5.6 ? C.stoneLight[0] : Math.round(a * 12 / Math.PI) % 2 ? (d > 3.5 ? C.stained[0] : C.stained[5]) : 0x2a2826;
      m.put(x, fy1 + 1, z, c);
    }
  m.light(33, fy1 + 2, rz, 52);
  // 大扉：三重の迫り石のアーチ
  for (let x = gx0 + 2; x <= gx1 - 2; x++)
    for (let z = 0; z <= 20; z++) {
      const dx = x - 33;
      const inner = 9 + Math.sqrt(Math.max(0, 25 - dx * dx)) * 1.6;
      if (Math.abs(dx) <= 4 && z <= inner) {
        let c = shade(pick(C.wood, x, 3, 9), 0.6);
        if (z === 2 || z === 8) c = ironC(x, fy1, z);
        if (dx === 0) c = 0x2a221c;
        m.put(x, fy1 + 1, z, jit(c, x, fy1 + 1, z, 0.06));
      } else if (Math.abs(dx) <= 7 && z <= inner + 3) {
        m.put(x, fy1 + 1, z, jit(C.stoneLight[(x + z) % 3], x, fy1 + 1, z, 0.05));
        m.put(x, fy1 + 2, z, jit(C.stoneLight[(x + z + 1) % 3], x, fy1 + 2, z, 0.05));
      }
    }
  // 正面の石段
  for (let k = 0; k < 4; k++) m.box(gx0 - 2 - k, fy1 + 3 + k, 0, gx1 + 2 + k, fy1 + 3 + k, Math.max(0, 2 - k), (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.08));
  m.light(33, fy1 + 3, 10, 46);
  mossTops(m, 0.08, S + 30);
  return m;
}

/** 市壁の一区画（石壁より厚く高い。上に通路と胸壁、外に矢狭間）。x 方向に 32。 */
export function cityWall(): VoxelModel {
  const m = new VoxelModel(32, 10, 34);
  const S = 931, zWalk = 28;
  m.box(0, 0, 0, 31, 9, 3, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
  // 外へ末広がりの根（外は +y）
  m.box(0, 9, 4, 31, 9, 8, (x, y, z) => masonry(x, z, S + 2, x, y, { moss: 0.9, dark: true }));
  m.box(0, 1, 4, 31, 8, zWalk - 1, (x, y, z) => {
    let c = masonry(x + (y === 1 || y === 8 ? 0 : 3), z, S, x, y, { moss: 0.5, soot: 0.06 });
    if (vn(x, 0, 0, 2, S) > 0.62 && z > 10 && y === 8) c = shade(c, 0.84); // 雨染み
    return c;
  });
  m.box(0, 2, zWalk, 31, 7, zWalk, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.05));
  crenels(m, 0, 31, [1, 8], zWalk - 1, S);
  // 矢狭間
  for (const x of [8, 24]) for (let z = 14; z <= 19; z++) m.put(x, 8, z, 0x24221f);
  mossTops(m, 0.18, S + 4);
  return m;
}

/** 壁の塔（丸い塔。v=0 は円錐の屋根、v=1 は胸壁の開いた頂）。 */
export function wallTower(v: number): VoxelModel {
  const m = new VoxelModel(24, 24, v === 0 ? 70 : 46);
  const S = 941 + v, c0 = 11.5, R = 10.5, top = 40;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const r = Math.hypot(x - c0, y - c0);
      if (r > R + 0.5) continue;
      const a = Math.round((Math.atan2(y - c0, x - c0) + Math.PI) * 9);
      const shell = r > R - 1.2;
      for (let z = 0; z <= top; z++) {
        if (!shell && z < top) continue;
        const base = z < 6 && r > R - 0.4;
        m.put(x, y, z, base ? masonry(a, z, S + 1, x, y, { moss: 1, dark: true }) : z === top && !shell ? jit(pick(C.stoneDark, x, y, S), x, y, z, 0.05) : masonry(a, z, S, x, y, { moss: 0.5, soot: 0.08 }));
      }
      // 頂の帯石と胸壁
      if (r > R - 1.2) {
        m.put(x, y, top - 4, jit(C.stoneLight[1], x, y, top - 4, 0.05));
        if (a % 5 < 3) for (let z = top + 1; z <= top + 3; z++) m.put(x, y, z, masonry(a, z, S, x, y, { moss: 0.3 }));
        else m.put(x, y, top + 1, masonry(a, top + 1, S, x, y, { moss: 0.3 }));
      }
      // 円錐の屋根
      if (v === 0 && r <= R - 1.5) {
        const z = top + 3 + Math.floor((R - 1.5 - r) * 2.6);
        for (let k = 0; k < 2; k++) {
          let c = pick(C.slate, a >> 1, (z - k) >> 1, S);
          if ((z - k) % 2 === 0) c = shade(c, 0.9);
          m.put(x, y, z - k, jit(c, x, y, z - k, 0.05));
        }
      }
    }
  if (v === 0) {
    const tip = top + 3 + Math.floor((R - 1.5) * 2.6);
    m.box(12, 12, tip + 1, 12, 12, Math.min(m.h - 1, tip + 4), C.iron);
  }
  // 矢狭間
  for (const [x, y] of [[12, 1], [1, 12], [22, 12], [12, 22]]) for (let z = 16; z <= 21; z++) m.put(x, y, z, 0x24221f);
  for (const [x, y] of [[5, 4], [19, 19]]) for (let z = 28; z <= 32; z++) m.put(x, y, z, 0x24221f);
  return m;
}

/** 大門（二つの塔に挟まれた門の館）。通り道は y 方向に抜ける。x 方向に 48。 */
export function cityGate(): VoxelModel {
  const m = new VoxelModel(48, 22, 66);
  const S = 951;
  const tH = 46, mH = 36;
  // 門の館
  m.box(13, 2, 0, 34, 19, mH, (x, y, z) => masonry(x + (y === 2 || y === 19 ? 0 : 3), z, S, x, y, { moss: 0.5, soot: 0.08 }));
  crenels(m, 13, 34, [2, 19], mH, S);
  m.box(14, 3, mH, 33, 18, mH, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.05));
  // 通り道のアーチ（y に抜ける）
  const arch = (x: number): number => {
    const dx = (x - 23.5) / 6.5;
    return Math.abs(dx) > 1 ? -1 : 14 + Math.sqrt(1 - dx * dx) * 6;
  };
  for (let x = 16; x <= 31; x++) {
    const t = arch(x);
    if (t < 0) continue;
    for (let y = 2; y <= 19; y++) {
      for (let z = 1; z <= t; z++) m.put(x, y, z, 0);
      m.put(x, y, 0, jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, 0, 0.06));
    }
    for (const y of [2, 19]) for (let z = Math.floor(t) + 1; z <= t + 1.5; z++) m.put(x, y, z, jit(C.stoneLight[(x + z) % 3], x, y, z, 0.05));
    // 落とし格子（半ば上がった姿）
    for (let z = 9; z <= t; z++) if (x % 2 === 0 || z % 3 === 0) m.put(x, 6, z, ironC(x, 6, z));
  }
  // 両脇の塔
  for (const [x0, x1] of [[0, 13], [34, 47]]) {
    m.box(x0, 0, 0, x1, 21, 3, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true }));
    walls(m, x0, 0, x1, 21, 4, tH, (u, z, len, _f, x, y) => {
      if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, u, S), x, y, z, 0.04);
      return masonry(u, z, S + 2, x, y, { moss: 0.5, soot: 0.1 });
    });
    m.box(x0 + 1, 1, tH, x1 - 1, 20, tH, C.stoneDark[0]);
    crenels(m, x0, x1, [0, 21], tH, S + 3);
    for (const y of [0, 21]) for (let z = 18; z <= 24; z++) m.put(Math.round((x0 + x1) / 2), y, z, 0x24221f);
    // 低い寄棟の屋根
    const r: RoofSpec = { x0: x0 + 1, y0: 1, x1: x1 - 1, y1: 20, z0: tH + 1, axis: 'x', slope: 1.6, hip: 1.6, color: roofColor('slate', S + x0, 0.2) };
    roof(m, r);
  }
  // 門の上の紋（聖印の浮き彫り）と灯
  for (const y of [21]) {
    m.box(22, y, 24, 25, y, 31, C.stoneLight[2]);
    m.box(20, y, 28, 27, y, 29, C.stoneLight[2]);
    m.put(23, y, 28, C.gold); m.put(24, y, 28, C.gold);
  }
  for (const x of [15, 32]) { m.put(x, 21, 16, C.iron); m.put(x, 21, 17, C.glass); m.light(x, 22.5, 17, 40); }
  // 旗（塔の頂から南へ垂らす）
  for (const x of [6, 41])
    for (let z = tH - 16; z <= tH - 2; z++)
      for (let k = 0; k < 4; k++) m.put(x + k, 22 - 1, z, (z - (tH - 16)) % 6 === 0 ? C.gold : shade(0x6b2a2a, 0.85 + hh(x + k, z, 2, S) * 0.2));
  // 扉の木（開いて内へ）
  for (let z = 1; z <= 14; z++) { m.put(16, 16, z, woodC(16, 16, z)); m.put(31, 16, z, woodC(31, 16, z)); }
  mossTops(m, 0.15, S + 4);
  return m;
}

// ---------------------------------------------------------------------------
// 都の町家・市の館・噴水・露店
// ---------------------------------------------------------------------------

/** 漆喰の色（町家ごとに少し違う）。 */
const PLASTER_TINTS = [0x968c7a, 0x9a8462, 0x8d8a80, 0x8f7564, 0xa09684, 0x86806c];

function tintPlaster(x: number, y: number, z: number, tint: number, s: number): number {
  let c = jit(mix(tint, pick(C.plaster, x >> 1, y >> 1, z + s), 0.35), x, y, z, 0.04);
  if (vn(x, y, z, 4, s + 11) > 0.64) c = shade(c, 0.88);
  return c;
}

export const TOWNHOUSE_VARIANTS = 8;
const TH_FLOORS = [3, 2, 3, 4, 2, 3, 3, 2], TH_FRONT = [17, 19, 15, 17, 21, 19, 15, 17], TH_DEPTH = [22, 24, 22, 20, 24, 22, 24, 20];

/** 町家の模型の大きさ（間口・奥行き。模型のマス）。並べる時に使う。 */
export function townhouseSize(v: number): { w: number; d: number } {
  const i = v % TOWNHOUSE_VARIANTS;
  return { w: TH_FRONT[i] + 2, d: TH_DEPTH[i] + TH_FLOORS[i] + 4 };
}

/**
 * 都の町家。狭い間口を通り（南）へ向け、妻を通りに見せる。一階は石で店の戸口、上の階は木組みで、
 * 階ごとに通りの側へせり出す。型ごとに階の数・間口・屋根・漆喰の色が違う。
 */
export function townhouse(v: number): VoxelModel {
  const S = 1101 + v * 17;
  const floors = TH_FLOORS[v % 8];
  const fw = TH_FRONT[v % 8]; // 間口
  const dep = TH_DEPTH[v % 8];
  const roofK = (['slate', 'shingle', 'slate', 'slate', 'shingle', 'shingle', 'slate', 'shingle'] as const)[v % 8];
  const tint = PLASTER_TINTS[v % PLASTER_TINTS.length];
  const FH = 7, gf = 7; // 階の高さ、一階の高さ
  const jet = floors; // せり出しの合計
  const W = fw + 2, D = dep + jet + 4;
  const H = gf + (floors - 1) * FH + Math.ceil(fw / 2 * 1.5) + 10;
  const m = new VoxelModel(W, D, H);
  const x0 = 1, x1 = fw, y0 = 2, yFront = y0 + dep - 1; // 一階の外枠
  // 一階：石
  walls(m, x0, y0, x1, yFront, 0, gf - 1, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, 0, S), x, y, z, 0.05);
    return masonry(u, z, S, x, y, { moss: 0.5, soot: 0.1 });
  });
  // 上の階：木組み。階ごとに南（通り）と北へ一つせり出す。
  let top = gf - 1, fy0 = y0, fy1 = yFront;
  for (let f = 1; f < floors; f++) {
    fy1 += 1; fy0 -= f === 1 ? 0 : 0;
    const zl = top + 1, zh = top + FH;
    // せり出しの梁の頭（床の下に並ぶ）
    for (let x = x0; x <= x1; x += 2) m.put(x, fy1, zl - 1, timberC(x, fy1, zl - 1));
    walls(m, x0, fy0, x1, fy1, zl, zh, (u, z, len, face, x, y) => {
      const post = u === 0 || u === len || (face === 's' || face === 'n' ? u % 4 === 0 : u % 6 === 0);
      if (post || z === zl || z === zh) return timberC(x, y, z);
      // 窓下の斜めの筋交い（南面だけ）
      if (face === 's' && z < zl + 3 && Math.abs((u % 4) - (z - zl)) < 0.6 && u % 8 < 4) return timberC(x, y, z);
      return tintPlaster(x, y, z, tint, S);
    });
    top = zh;
  }
  // 屋根：棟を南北に通し、妻を通りへ。
  const rs: RoofSpec = { x0: x0 - 1, y0: fy0 - 1, x1: x1 + 1, y1: fy1 + 1, z0: top, axis: 'y', slope: 1.45, color: roofColor(roofK, S, 0.3) };
  const ri = roof(m, rs);
  gables(m, rs, ri, x0, fy0, x1, fy1, top + 1, (u, z, x, y) => {
    const mid = (x1 - x0) / 2;
    if (Math.abs(u - mid) < 0.6 || z === top + 1 || (z - top) % 5 === 0) return timberC(x, y, z);
    return tintPlaster(x, y, z, tint, S + 3);
  });
  // 一階：店の戸口と、跳ね上げの店先の板。
  const cx = Math.floor((x0 + x1) / 2);
  doorAt(m, 's', x0 + 2, yFront, 0, 3, 5, { step: C.stoneDark[0] });
  const shop = x0 + 7;
  if (shop + 4 < x1) {
    for (let x = shop; x <= Math.min(x1 - 2, shop + 5); x++) {
      for (let z = 1; z <= 4; z++) m.put(x, yFront, z, z === 4 ? C.stoneLight[0] : shade(pick(C.wood, x, z, S), 0.55));
      m.put(x, yFront + 1, 4, woodC(x, yFront + 1, 4)); // 跳ね上げた板
      m.put(x, yFront + 2, 4, woodC(x, yFront + 2, 4));
      m.put(x, yFront + 1, 1, woodC(x, yFront + 1, 1)); // 台
    }
    m.light(shop + 2.5, yFront + 1.5, 3, 30);
  }
  // 上の階の窓（南は並べて、北と脇は少なく）。灯る窓は型ごとに散らす。
  for (let f = 1; f < floors; f++) {
    const z = gf + (f - 1) * FH + 2;
    const fyS = yFront + f;
    for (let x = x0 + 2; x + 1 < x1; x += 4) windowAt(m, 's', x, fyS, z, { w: 2, h: 3, frame: C.timber[0], lit: hh(x, f, v, S) < 0.35, radius: 34 });
    windowAt(m, 'n', cx, y0, z, { w: 2, h: 3, frame: C.timber[0], lit: false });
  }
  // 屋根窓と煙突
  const dz = ri.top(cx, Math.round((fy0 + fy1) / 2));
  windowAt(m, 's', cx - 1, fy1 + 1, top + 3, { w: 2, h: 2, frame: C.timber[0], lit: hh(v, 3, 1, S) < 0.4 });
  const chx = (v % 2) ? x0 + 1 : x1 - 2;
  chimney(m, chx, fy0 + 3, chx + 1, fy0 + 4, top - 2, dz + 2, S + 2);
  // 看板（型ごとに）：鉄の腕に吊った板
  if (v % 3 !== 2) {
    const sx = x1 - 1, sz = gf + 1;
    m.box(sx, yFront + 1, sz + 3, sx, yFront + 3, sz + 3, C.iron);
    m.box(sx, yFront + 3, sz, sx, yFront + 3, sz + 2, pick([0x6b3a2a, 0x3a4a5a, 0x5a5a2a], v, 0, S));
  }
  mossTops(m, 0.12, S + 5);
  return m;
}

/** 市の館：一階は石のアーケード（吹き抜け）、上は木組みの広間、寄棟の屋根に小さな鐘の塔。x に長い。 */
export function marketHall(): VoxelModel {
  const m = new VoxelModel(50, 30, 56);
  const S = 1201;
  const x0 = 2, x1 = 47, y0 = 4, y1 = 25, gH = 10, uH = 22;
  m.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 0, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, z, 0.06));
  // 柱とアーチ（四面）
  for (let x = x0; x <= x1; x++)
    for (const y of [y0, y1]) {
      const k = (x - x0) % 6;
      const pier = k === 0 || k === 1;
      for (let z = 1; z <= gH; z++) {
        const arch = !pier && z < gH - 1 - (k === 2 || k === 5 ? 1 : 0);
        if (!arch) m.put(x, y, z, masonry(x, z, S, x, y, { moss: 0.4, soot: 0.08 }));
      }
    }
  for (let y = y0; y <= y1; y++)
    for (const x of [x0, x1]) {
      const k = (y - y0) % 7;
      const pier = k === 0 || k === 1;
      for (let z = 1; z <= gH; z++) if (pier || z >= gH - 2) m.put(x, y, z, masonry(y, z, S, x, y, { moss: 0.4, soot: 0.08 }));
    }
  // 中の柱
  for (let x = x0 + 6; x < x1; x += 6) for (const y of [y0 + 7, y1 - 7]) m.box(x, y, 1, x + 1, y + 1, gH, (xx, yy, z) => masonry(xx, z, S + 1, xx, yy, { moss: 0.2 }));
  // 上の広間（木組みと漆喰）
  walls(m, x0, y0, x1, y1, gH + 1, uH, (u, z, len, _f, x, y) => {
    if (u % 5 === 0 || u === len || z === gH + 1 || z === uH) return timberC(x, y, z);
    if (z === gH + 6 && u % 5 !== 0) return timberC(x, y, z);
    return tintPlaster(x, y, z, 0x9a8a6c, S);
  });
  for (let x = x0 + 2; x < x1 - 2; x += 5) {
    windowAt(m, 's', x, y1, gH + 3, { w: 2, h: 3, frame: C.timber[0], lit: x % 3 === 0 });
    windowAt(m, 'n', x, y0, gH + 3, { w: 2, h: 3, frame: C.timber[0], lit: false });
  }
  const rs: RoofSpec = { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2, z0: uH, axis: 'x', slope: 1.25, hip: 1.25, color: roofColor('slate', S, 0.25) };
  const ri = roof(m, rs);
  // 小さな鐘の塔
  const bx = 24, by = 14, bz = ri.top(bx, by);
  m.box(bx - 2, by - 2, bz - 2, bx + 2, by + 2, bz + 6, (x, y, z) => ((x === bx - 2 || x === bx + 2) && (y === by - 2 || y === by + 2)) || z <= bz || z >= bz + 6 ? timberC(x, y, z) : 0);
  m.box(bx - 1, by - 1, bz + 1, bx + 1, by + 1, bz + 3, C.bronze);
  for (let k = 0; k < 6; k++) m.box(bx - 3 + Math.ceil(k / 2), by - 3 + Math.ceil(k / 2), bz + 7 + k, bx + 3 - Math.ceil(k / 2), by + 3 - Math.ceil(k / 2), bz + 7 + k, (x, y, z) => jit(pick(C.slate, x, z, S), x, y, z, 0.05));
  m.box(bx, by, bz + 13, bx, by, bz + 16, C.gold);
  // アーケードの下の灯と、荷
  for (const x of [8, 26, 40]) m.light(x, y1 - 2, 7, 34);
  for (const [x, y] of [[9, 9], [15, 19], [33, 10], [38, 18]]) m.box(x, y, 1, x + 2, y + 2, 2, (xx, yy, z) => woodC(xx, yy, z));
  mossTops(m, 0.08, S + 9);
  return m;
}

/** 広場の噴水：八角の水盤と、聖者の像を戴いた柱。 */
export function fountain(): VoxelModel {
  const m = new VoxelModel(22, 22, 30);
  const S = 1301, c = 10.5;
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < 22; x++) {
      const dx = Math.abs(x - c), dy = Math.abs(y - c);
      const r = Math.max(dx, dy, (dx + dy) * 0.72);
      if (r <= 10.5) m.put(x, y, 0, jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, 0, 0.05));
      if (r <= 9.5 && r > 8.4) for (let z = 1; z <= 3; z++) m.put(x, y, z, z === 3 ? C.stoneLight[(x + y) % 3] : masonry(x + y, z, S, x, y, { moss: 0.8 }));
      else if (r <= 8.4) m.put(x, y, 2, withMat(jit(shade(0x3b5560, 0.9 + hh(x, y, 1, S) * 0.2), x, y, 2, 0.06), MAT.stone));
    }
  m.box(9, 9, 1, 12, 12, 10, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 0.5 }));
  m.box(8, 8, 10, 13, 13, 11, C.stoneLight[1]);
  // 聖者の像（衣と頭、掲げた手）
  m.box(9, 10, 12, 12, 11, 19, (x, y, z) => jit(pick(C.stoneLight, x, z, S), x, y, z, 0.05));
  m.box(10, 10, 20, 11, 11, 22, C.stoneLight[2]);
  m.box(12, 10, 18, 13, 10, 23, C.stoneLight[0]);
  m.put(13, 10, 24, C.gold);
  // 口から落ちる水
  for (const [x, y] of [[10, 8], [8, 11], [13, 11], [11, 13]]) for (let z = 3; z <= 8; z++) m.put(x, y, z, withMat(0x6d8b94, MAT.stone));
  return m;
}

/** 市の露店：布の屋根を張った台に、品を並べる。v で布の色と品が違う。 */
export function stall(v: number): VoxelModel {
  const m = new VoxelModel(16, 12, 14);
  const cloth = [0x7a3a30, 0x3e5a6a, 0x8a7a40, 0x4e6a3e][v % 4];
  for (const [x, y] of [[1, 2], [14, 2], [1, 10], [14, 10]]) m.box(x, y, 0, x, y, y === 10 ? 9 : 11, (xx, yy, z) => woodC(xx, yy, z));
  m.box(1, 4, 4, 14, 10, 4, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.box(2, 9, 0, 13, 10, 3, (x, y, z) => woodC(x, y, z));
  // 布の屋根（前へ下がる）と、縞
  for (let y = 1; y <= 11; y++)
    for (let x = 0; x <= 15; x++) {
      const z = 12 - Math.floor((y - 1) * 0.3);
      m.put(x, y, z, withMat(Math.floor(x / 2) % 2 ? shade(cloth, 1.15) : cloth, MAT.board));
    }
  for (let x = 0; x <= 15; x++) m.put(x, 11, 8 + (x % 2), withMat(cloth, MAT.board));
  // 品：籠・瓶・布の束
  const goods = [[0x8a6a3a, 0x6a7a3a, 0x9a4a3a], [0x5a6a7a, 0x8a8a8a, 0x4a5a6a], [0xa08a50, 0x7a5a3a, 0x6a6a4a], [0x7a3a3a, 0x5a3a5a, 0x3a5a3a]][v % 4];
  for (let k = 0; k < 6; k++) {
    const x = 2 + k * 2, col = goods[k % 3];
    m.box(x, 5 + (k % 2), 5, x + 1, 6 + (k % 2), 5 + 1 + (k % 3 === 0 ? 1 : 0), col);
  }
  return m;
}
