// 聖都の試作の模型（大聖堂・市壁・壁の塔・大門）。集落の聖堂・石壁より一回り大きく、高さで都の大きさを見せる。
// 向きの決まりは models.ts と同じ（x 東、y 南、z 上。戸口は南面。壁は x 方向に伸びる）。
import { VoxelModel, shade, pick } from '../render/voxel';
import { C, FACE, crenels, hh, jit, mix, vn, masonry, walls, roof, roofColor, gables, mossTops, windowAt, woodC, ironC, type Face, type RoofSpec } from './models';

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
