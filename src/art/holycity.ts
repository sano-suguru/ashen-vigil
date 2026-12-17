// 聖都の試作のモデル（大聖堂・市壁・壁の塔・大門）。集落の聖堂・石壁より一回り大きく、高さで都の大きさを見せる。
// 向きの決まりは models.ts と同じ（x 東、y 南、z 上。戸口は南面。壁は x 方向に伸びる）。
import { VoxelModel, shade, pick, withMat, matOf, MAT } from '../render/voxel';
import { CATHEDRAL_ROSE, CATHEDRAL_BODY, CATHEDRAL_LANCETS, HOLY_DECK, BUILDING_SCALE, TOWNHOUSE_FLOORS, TOWNHOUSE_FRONT, TOWNHOUSE_DEPTH, TOWNHOUSE_JET } from '../game/constants';
import { C, FACE, hh, jit, mix, vn, masonry, walls, roof, roofColor, gables, mossTops, windowAt, homeWindow, woodC, ironC, doorAt, chimney, timberC, rubble, charBeam, sootStone, fineShingleRoof, spireFace, spireHip, spireCourses, type Face, type RoofSpec, type RoofInfo } from './models';

const stained = (seed: number) => (i: number, j: number): number => {
  if (j % 4 === 3) return 0x2a2826; // 鉛の横桟
  return shade(pick(C.stained, i, j, seed), 0.95 + hh(i, j, seed) * 0.15);
};

/** 尖頭窓（色ガラス）。 */
function lancet(m: VoxelModel, face: Face, x: number, y: number, z: number, h: number, seed: number, lit: boolean): void {
  windowAt(m, face, x, y, z, { w: 2, h, glass: stained(seed), frame: C.pale[0], sill: C.pale[1], lit, radius: 50, arch: true });
  const f = FACE[face];
  m.put(x, y, z + h + 1, C.pale[0]);
  m.put(x + f.ax, y + f.ay, z + h + 1, C.pale[0]);
}

/**
 * 細い尖塔（四角錐）。頂に金の十字。村の聖堂の尖り屋根と同じく、面ごとにスレートを葺いて列を面の中でずらし、段の縁に所々一枚足す。
 * 苔は日の当たらない北面の下の方だけ。風上の西面は雨風に晒されて色が抜けている。
 */
function spire(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z0: number, slope: number, S: number): number {
  const sp: RoofSpec = {
    x0, y0, x1, y1, z0, axis: 'x', slope, hip: 1,
    color: (x, y, z, d, maxD) => {
      const face = spireFace(x, y, x0, y0, x1, y1);
      const hip = spireHip(x, y, x0, y0, x1, y1);
      const u = face === 'n' || face === 's' ? x : y;
      const course = Math.floor((z + Math.floor(hh(u >> 1, face.charCodeAt(0), 0, S + 8) * 2)) / 2);
      let c = pick(C.slate, u >> 1, course, S);
      // 湿りの抜けない下の方ほど、黒ずんだ瓦が混じる。
      if (hh(u, course, 1, S) < 0.3 - (z - z0) * 0.01) c = shade(c, 0.88);
      if (d < 1) return jit(C.paleDark[0], x, y, z, 0.04);
      if (hip && d < maxD - 0.5) c = shade(C.slate[2], 0.8);
      if (!hip && face === 'n' && z < z0 + 14 && vn(x, y, z, 3, S) > 0.62 + (z - z0) * 0.02) c = mix(c, C.moss[2], 0.4);
      if (!hip && face === 'w') c = mix(c, 0x8a8e90, 0.12);
      return jit(c, x, y, z, 0.05);
    },
  };
  const info = roof(m, sp);
  spireCourses(m, sp, info, S);
  const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
  const tip = info.top(cx, cy);
  m.box(cx, cy, tip + 1, cx, cy, Math.min(m.h - 1, tip + 6), C.gold);
  m.box(cx - 1, cy, tip + 4, cx + 1, cy, tip + 4, shade(C.gold, 0.9));
  return tip;
}

/**
 * 聖都のスレート屋根の傷み（大聖堂・市の館・小礼拝堂・納骨堂）。揺らぎはどれもその建物の事情から付ける。
 * - 段の縁：風上の西を向く斜面ほど、所々のスレートがずれて一つ先まで重なる。抜けた柱間（hole）の縁では、火で釘が緩んでどの斜面もずれる。
 * - 棟瓦：棟に丸い瓦を並べる。抜けた柱間に近い所は飛んでいる。
 * - 塔との取り合い：屋根に立つ塔（tower。交差部の塔・鐘の小塔・円蓋）の壁を伝い落ちる雨で、塔に近いほど苔と黒い筋（筋は斜面を軒へ流れる向き）。
 * - 北を向く斜面：乾かないので地衣が付く（軒に近いほど多い）。
 * - 抜けた柱間のまわり：燃え移りかけた煤。
 * 屋根の外枠を広げないよう、どれも屋根のある柱の中で足し引きする。寄棟の端の面は段の縁を揃えたままにする（稜線がぎざぎざになる）。
 */
function slateWear(m: VoxelModel, r: RoofSpec, info: RoofInfo, s: number, tower: { x0: number; y0: number; x1: number; y1: number }, hole?: [number, number]): void {
  const along = r.axis; // 棟の通る向き
  const a0 = along === 'x' ? r.x0 : r.y0, a1 = along === 'x' ? r.x1 : r.y1;
  const t0 = along === 'x' ? r.y0 : r.x0, t1 = along === 'x' ? r.y1 : r.x1;
  const ridge = Math.round((t0 + t1) / 2);
  const P = (a: number, t: number): [number, number] => (along === 'x' ? [a, t] : [t, a]);
  const top = (a: number, t: number) => info.top(...P(a, t));
  const at = (a: number, t: number, z: number) => m.get(...P(a, t), z);
  const isSlate = (c: number) => !!c && matOf(c) === MAT.slate;
  const S_ = (c: number) => withMat(c, MAT.slate);
  // 抜けた柱間からの距離（棟に沿って）。柱間のない屋根は遠い。
  const fromHole = (a: number): number => (!hole || along !== 'y' ? 99 : a < hole[0] ? hole[0] - a : a > hole[1] ? a - hole[1] : 0);
  // 長い斜面の上か（寄棟の端の面では、高さが棟に沿って変わる）。
  const mid = Math.round((a0 + a1) / 2);
  const side = (a: number, t: number) => top(a, t) === top(mid, t);
  // 段の縁：棟側の段の表を、軒側の段へ一つ延ばす（一枚か二枚ずつ）。
  for (const dir of [-1, 1]) {
    // 西を向く斜面（棟が南北なら x の小さい側）が風上。棟が東西なら両斜面とも、西の端ほど風を受ける。
    const windward = along === 'y' && dir < 0;
    for (let t = ridge + dir; t > t0 && t < t1; t += dir) {
      const te = t + dir;
      if (te <= t0 || te >= t1) break;
      for (let a = a0 + 1; a < a1; ) {
        const west = along === 'x' ? 1 - (a - a0) / (a1 - a0) : 0;
        const p = (windward ? 0.42 : 0.04) + 0.25 * west + (fromHole(a) < 5 ? 0.35 : 0);
        const on = hh(a, t, 6, s) < p;
        const len = 1 + (hh(a, t, 5, s) < 0.4 ? 1 : 0);
        for (let i = 0; i < len && a + i < a1; i++) {
          const aa = a + i, z = top(aa, t);
          // 軒側の段の表の上に一枚載せる（勾配のきつい屋根では段の差が二つ以上あり、その段の縦の面の下の縁が欠ける）。
          const zo = top(aa, te);
          if (!on || !side(aa, t) || !side(aa, te) || zo >= z || at(aa, te, zo + 1) || !at(aa, te, zo)) continue;
          const c = at(aa, t, z);
          if (isSlate(c)) m.put(...P(aa, te), zo + 1, S_(shade(c & 0xffffff, 0.92)));
        }
        a += len + 1 + Math.floor(hh(a, t, 7, s) * 3);
      }
    }
  }
  // 棟瓦（塔の中は塔の壁があるので置かない。抜けた柱間に近い所は飛んでいる）。
  // 棟の高さは棟の中ほどで測る（寄棟の端では軒の高さになる）。端の面の上には棟がないので、そこは下の有無で外れる。
  const peak = top(mid, ridge);
  const tA0 = along === 'x' ? tower.x0 : tower.y0, tA1 = along === 'x' ? tower.x1 : tower.y1;
  for (let a = a0 + 1; a < a1; a++) {
    if (a >= tA0 && a <= tA1) continue;
    const h = fromHole(a);
    if (h < 6 && hh(a, 1, 3, s) < 0.8 - h * 0.12) continue;
    // 屋根の幅が奇数だと棟は二列になるので、両方に載せる（片側だけだと棟が片寄って見える）。
    for (const rt of [ridge - 1, ridge, ridge + 1]) {
      if (top(mid, rt) !== peak || !at(a, rt, peak)) continue;
      const [x, y] = P(a, rt);
      m.put(x, y, peak + 1, S_(jit(shade(0x3a3f45, (a - a0) % 2 ? 0.9 : 1.05), x, y, peak + 1, 0.05, s)));
    }
  }
  // 色。柱の層をみな塗る（切り口に元の色の帯を残さない）。
  const tT0 = along === 'x' ? tower.y0 : tower.x0, tT1 = along === 'x' ? tower.y1 : tower.x1;
  for (let a = a0; a <= a1; a++)
    for (let t = t0; t <= t1; t++) {
      // 塔の壁の前（斜面を横切る向きで塔の幅の中）だけ、塔からの近さ。
      const inT = t >= tT0 && t <= tT1;
      const gap = a < tA0 ? tA0 - a : a > tA1 ? a - tA1 : -1;
      const near = inT && gap > 0 ? Math.max(0, 1 - gap / 6 - 0.3 * hh(a >> 1, t, 9, s)) : 0;
      // 筋は雨の流れに沿って、棟から軒へ（棟に沿う位置が同じ続き）。
      const streak = near > 0.2 && hh(a, 0, 10, s) < 0.45;
      const north = along === 'x' && t < ridge - 3 && vn(a, t, 0, 3, s + 11) > 0.84 - 0.025 * (ridge - t);
      const h = fromHole(a);
      const soot = h > 0 && h < 5 && hh(a, t >> 1, 12, s) < 0.85 - h * 0.18;
      if (near <= 0 && !north && !soot) continue;
      for (let z = top(a, t) + 1; z > top(a, t) - info.thick; z--) {
        const c = at(a, t, z);
        if (!isSlate(c)) continue;
        let col = c & 0xffffff;
        if (near > 0) col = mix(col, pick(C.moss, a, t, 0), 0.5 * near);
        if (streak) col = shade(col, 0.72);
        if (north) col = mix(col, 0x7f8055, 0.3);
        if (soot) col = mix(col, pick(C.char, a, t, z), 0.65 - h * 0.1);
        m.put(...P(a, t), z, S_(jit(col, a, t, z, 0.03, s)));
      }
    }
}

/**
 * 大聖堂。長い身廊を南北に通し、南（正面）に二つの塔と大扉、北に後陣、真ん中に袖廊と交差部の尖塔。
 * 側廊の外の控え壁から身廊の壁へ、飛び梁を架ける。高い基壇に乗せ、正面に大階段を下ろす（町のどの屋根より高く見せる）。
 * 都が落ちた時に、東の塔の尖塔は折れ、身廊の屋根の一柱間が抜けた。
 */
export function cathedral(): VoxelModel {
  const body = cathedralBody();
  const P = CATHEDRAL_PAD, T = CATHEDRAL_PLINTH, steps = T * 2 + 2;
  const m = new VoxelModel(body.w + P * 2, body.d + P + steps, body.h + T);
  const S = 905;
  const fy1 = 99; // 正面の壁の外（cathedralBody と同じ）
  // 基壇：建物の下の広さに少し足して、切石を積む。先に広さのフラグだけ立ててから積む（重なる所を何度も積み直さない）。
  const plinth = new Uint8Array(m.w * m.d);
  for (let y = 0; y < body.d; y++)
    for (let x = 0; x < body.w; x++) {
      let under = false;
      for (let z = 0; z < 4 && !under; z++) under = !!body.get(x, y, z);
      if (!under) continue;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 4 || y + dy > fy1 + 6) continue;
        plinth[x + P + dx + (y + P + dy) * m.w] = 1;
      }
    }
  for (let Y = 0; Y < m.d; Y++)
    for (let X = 0; X < m.w; X++) {
      if (!plinth[X + Y * m.w]) continue;
      for (let z = 0; z < T; z++) m.put(X, Y, z, z === T - 1 ? jit(pick(C.paleDark, X >> 1, Y >> 1, S), X, Y, z, 0.06) : masonry(X + Y, z, S, X, Y, { moss: 0.9, dark: true, pale: true }));
    }
  for (let z = 0; z < body.h; z++)
    for (let y = 0; y < body.d; y++)
      for (let x = 0; x < body.w; x++) {
        const v = body.vox[body.idx(x, y, z)];
        if (v) m.vox[m.idx(x + P, y + P, z + T)] = v;
      }
  for (const l of body.lights) m.light(l.x + P, l.y + P, l.z + T, l.radius);
  // 正面の大階段（基壇の縁から南へ下りる）。
  const sx0 = P + 18, sx1 = P + body.w - 19, sy0 = P + fy1 + 7;
  for (let k = 0; k < T; k++) {
    const y = sy0 + k * 2;
    m.box(sx0 - k, y, 0, sx1 + k, y + 1, T - 1 - k, (x, yy, z) => (z === T - 1 - k ? jit(pick(C.pale, x >> 1, yy, S), x, yy, z, 0.06) : masonry(x, z, S + 1, x, yy, { moss: 0.6, dark: true, pale: true })));
  }
  // 階段の脇の灯台（生き残りが火を絶やさない）。
  for (const x of [sx0 - T - 1, sx1 + T + 1]) {
    m.box(x - 1, sy0 + T, 0, x + 1, sy0 + T + 2, 5, (xx, yy, z) => masonry(xx + yy, z, S + 2, xx, yy, { moss: 0.4, pale: true }));
    m.box(x - 1, sy0 + T, 6, x + 1, sy0 + T + 2, 6, C.ironDark);
    m.put(x, sy0 + T + 1, 7, C.emberHot);
    m.light(x, sy0 + T + 1, 8, 50);
  }
  mossTops(m, 0.05, S + 3);
  return m;
}

/** 基壇の張り出しと高さ（モデルのマス）。薔薇窓の位置（CATHEDRAL_ROSE）はこれを足した所。 */
const CATHEDRAL_PAD = CATHEDRAL_BODY.x, CATHEDRAL_PLINTH = CATHEDRAL_BODY.z;

function cathedralBody(): VoxelModel {
  const W = 66, D = 108, H = 128;
  const m = new VoxelModel(W, D, H);
  const S = 901;
  const st = (soot: number) => (u: number, z: number, _l: number, _f: Face, x: number, y: number) => masonry(u, z, S, x, y, { moss: 0.5, soot, pale: true });
  const nx0 = 23, nx1 = 43, ny0 = 22, ny1 = 92, nH = 42; // 身廊
  const ax0 = 13, ax1 = 53, aH = 20; // 側廊の外の壁
  const ty0 = 36, ty1 = 48, tx0 = 5, tx1 = 61; // 袖廊
  // 基壇
  m.box(ax0 - 2, ny0 - 2, 0, ax1 + 2, ny1 + 2, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true, pale: true }));
  m.box(tx0 - 2, ty0 - 2, 0, tx1 + 2, ty1 + 2, 0, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true, pale: true }));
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
  const nr: RoofSpec = { x0: nx0 - 1, y0: ny0, x1: nx1 + 1, y1: ny1, z0: nH - 1, axis: 'y', slope: 1.15, color: roofColor('slate', S, 0) };
  const nri = roof(m, nr);
  // 交差部の塔（下で建てる）と、落ちた日に抜けた柱間（下で抜く）。
  const crossing = { x0: 27, y0: 36, x1: 39, y1: 48 }, holeY: [number, number] = [60, 71];
  slateWear(m, nr, nri, S, crossing, holeY);
  gables(m, nr, nri, nx0, ny0, nx1, ny1, nH + 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0, soot: 0.1, pale: true }));
  // 袖廊
  walls(m, tx0, ty0, tx1, ty1, 1, nH - 2, st(0.15));
  const tr: RoofSpec = { x0: tx0, y0: ty0 - 1, x1: tx1, y1: ty1 + 1, z0: nH - 3, axis: 'x', slope: 1.15, color: roofColor('slate', S + 1, 0) };
  const tri = roof(m, tr);
  slateWear(m, tr, tri, S + 1, crossing);
  gables(m, tr, tri, tx0, ty0, tx1, ty1, nH - 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0, soot: 0.1, pale: true }));
  // 袖廊の妻の丸窓
  for (const x of [tx0, tx1])
    for (let y = ty0; y <= ty1; y++)
      for (let z = nH - 2; z <= nH + 10; z++) {
        const d = Math.hypot(y - 42, z - (nH + 3));
        if (d <= 4.6) m.put(x, y, z, d <= 1.2 ? C.stained[3] : d < 3.6 ? (Math.round(Math.atan2(z - nH - 3, y - 42) * 2.5) % 2 ? C.stained[0] : C.stained[2]) : C.pale[0]);
      }
  // 側廊の窓と控え壁、身廊の高窓、飛び梁（袖廊をよけて柱間ごとに）
  const bays = [32, 54, 62, 70, 78, 86];
  for (const by of bays) {
    for (const [wx, dir] of [[ax0, -1], [ax1, 1]] as const) {
      m.box(wx + dir, by, 0, wx + dir * 3, by + 1, aH + 4, (x, y, z) => masonry(y + x, z, S + 2, x, y, { moss: 0.8, pale: true }));
      m.box(wx + dir, by, aH + 5, wx + dir * 2, by + 1, aH + 8, (x, y, z) => masonry(y + x, z, S + 2, x, y, { moss: 0.4, pale: true }));
      m.put(wx + dir, by, aH + 9, C.pale[2]);
      // 飛び梁：控え壁の頂から身廊の壁の肩へ
      const to = dir < 0 ? nx0 - 1 : nx1 + 1;
      m.beam([wx + dir * 1.5, by + 0.5, aH + 7], [to, by + 0.5, nH - 4], 0.6, (x, y, z) => masonry(Math.round(x + z), Math.round(z), S + 4, Math.round(x), Math.round(y), { moss: 0.2, pale: true }));
    }
  }
  // 北の端の柱間の窓（中に灯は届かない）と、夜に内から灯る窓（CATHEDRAL_LANCETS。夜の灯りも同じ並びを使う）。
  lancet(m, 'w', ax0, 28, 5, 9, S + 28, false);
  lancet(m, 'e', ax1, 28, 5, 9, S + 29, false);
  lancet(m, 'w', nx0, 28, aH + 6, 12, S + 30, false);
  lancet(m, 'e', nx1, 28, aH + 6, 12, S + 31, false);
  for (const [x, y, z, h, face] of CATHEDRAL_LANCETS) lancet(m, face, x, y, z, h, S + x * 7 + y, false);
  // 後陣（北の半円）と半円錐の屋根
  const acx = 33, acy = ny0, ar = 11;
  for (let y = 0; y <= acy; y++)
    for (let x = acx - ar - 2; x <= acx + ar + 2; x++) {
      const r = Math.hypot(x - acx, y - acy);
      if (r <= ar + 0.5 && r > ar - 0.9) for (let z = 0; z <= nH - 6; z++) m.put(x, y, z, masonry(Math.round(Math.atan2(y - acy, x - acx) * 10), z, S + 5, x, y, { moss: 0.6, soot: 0.12, pale: true }));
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
    for (let z = 6; z <= 26; z++) m.put(x, y, z, z === 26 ? C.pale[0] : z % 4 === 3 ? 0x2a2826 : shade(pick(C.stained, z, y, 3), 0.92));
  }
  // 交差部の塔と細い尖塔
  const { x0: cx0, x1: cx1, y0: cy0, y1: cy1 } = crossing, cH = nH + 20;
  walls(m, cx0, cy0, cx1, cy1, nH - 4, cH, st(0.15));
  for (const face of ['s', 'n', 'e', 'w'] as Face[]) {
    const fx = face === 'e' ? cx1 : face === 'w' ? cx0 : 31, fy = face === 's' ? cy1 : face === 'n' ? cy0 : 40;
    windowAt(m, face, fx, fy, nH + 5, { w: 3, h: 6, glass: () => 0x22201e, frame: C.pale[0], sill: C.pale[1], lit: false, arch: true });
  }
  for (const [x, y] of [[cx0, cy0], [cx1, cy0], [cx0, cy1], [cx1, cy1]]) m.box(x, y, cH + 1, x, y, cH + 4, (xx, yy, z) => (z === cH + 4 ? C.pale[2] : jit(C.pale[2], xx, yy, z)));
  spire(m, cx0 + 1, cy0 + 1, cx1 - 1, cy1 - 1, cH + 1, 5.2, S + 7);
  // 正面の二つの塔（南）
  const fy0 = 84, fy1 = 99, fH = 86;
  for (const [x0, x1] of [[ax0, ax0 + 13], [ax1 - 13, ax1]]) {
    walls(m, x0, fy0, x1, fy1, 0, fH, (u, z, len, _f, x, y) => {
      if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.pale : C.paleDark, z >> 1, u, S), x, y, z, 0.04);
      return masonry(u, z, S + 6, x, y, { moss: 0.5, soot: 0.14, pale: true });
    });
    m.box(x0 + 1, fy0 + 1, fH, x1 - 1, fy1 - 1, fH, C.paleDark[0]);
    for (const z of [aH + 2, nH + 2, fH - 12]) walls(m, x0 - 1, fy0 - 1, x1 + 1, fy1 + 1, z, z, (u, zz, _l, _f, x, y) => jit(C.pale[1], x, y, zz + u, 0.05));
    // 鐘の階の開口（各面に二つ）
    for (const face of ['s', 'e', 'w', 'n'] as Face[]) {
      const along = face === 's' || face === 'n';
      const fx = face === 'e' ? x1 : face === 'w' ? x0 : 0, fy = face === 's' ? fy1 : face === 'n' ? fy0 : 0;
      for (const o of [3, 8]) {
        const px = along ? x0 + o : fx, py = along ? fy : fy0 + o + 1;
        windowAt(m, face, px, py, fH - 10, { w: 3, h: 8, glass: () => 0x1e1c1a, frame: C.pale[0], sill: C.pale[1], lit: false, arch: true });
      }
      if (face === 's') lancet(m, 's', x0 + 6, fy1, nH - 6, 9, S + x0, false);
    }
    // 角の控え壁
    for (const [bx, by] of [[x0 - 1, fy1], [x1 + 1, fy1], [x0 - 1, fy0 + 2], [x1 + 1, fy0 + 2]]) m.box(bx, by, 0, bx, by - 1, nH, (x, y, z) => masonry(y, z, S + 8, x, y, { moss: 0.8, pale: true }));
    for (const [px, py] of [[x0, fy0], [x1, fy0], [x0, fy1], [x1, fy1]]) m.box(px, py, fH + 1, px, py, fH + 5, (x, y, z) => (z === fH + 5 ? C.pale[2] : jit(C.pale[2], x, y, z)));
    spire(m, x0, fy0, x1, fy1, fH + 1, 4.2, S + x0);
  }
  // 正面の壁（塔の間）と大扉、薔薇窓
  const gx0 = ax0 + 14, gx1 = ax1 - 14;
  m.box(gx0, fy1 - 2, 0, gx1, fy1, nH + 4, (x, y, z) => masonry(x, z, S + 9, x, y, { moss: 0.4, soot: 0.12, pale: true }));
  for (let x = gx0; x <= gx1; x++) for (let z = nH + 5; z <= nH + 5 + Math.min(x - gx0, gx1 - x); z++) m.put(x, fy1 - 2, z, masonry(x, z, S + 9, x, fy1 - 2, { moss: 0, soot: 0.1, pale: true }));
  const rx = CATHEDRAL_ROSE.x - CATHEDRAL_PAD, rz = CATHEDRAL_ROSE.z - CATHEDRAL_PLINTH;
  for (let x = gx0 + 1; x < gx1; x++)
    for (let z = rz - 7; z <= rz + 7; z++) {
      const d = Math.hypot(x - rx, z - rz);
      if (d > 6.6) continue;
      const a = Math.atan2(z - rz, x - rx);
      const c = d <= 1.3 ? C.stained[3] : d > 5.6 ? C.pale[0] : Math.round(a * 12 / Math.PI) % 2 ? (d > 3.5 ? C.stained[0] : C.stained[5]) : 0x2a2826;
      m.put(x, CATHEDRAL_ROSE.y - CATHEDRAL_PAD, z, c);
    }
  m.light(rx, fy1 + 2, rz, 52);
  // 大扉：三重の迫り石のアーチ
  for (let x = gx0 + 2; x <= gx1 - 2; x++)
    for (let z = 0; z <= 28; z++) {
      const dx = x - 33;
      const inner = 13 + Math.sqrt(Math.max(0, 25 - dx * dx)) * 2;
      if (Math.abs(dx) <= 4 && z <= inner) {
        let c = shade(pick(C.wood, x, 3, 9), 0.6);
        if (z === 2 || z === 8) c = ironC(x, fy1, z);
        if (dx === 0) c = 0x2a221c;
        m.put(x, fy1 + 1, z, jit(c, x, fy1 + 1, z, 0.06));
      } else if (Math.abs(dx) <= 7 && z <= inner + 3) {
        m.put(x, fy1 + 1, z, jit(C.pale[(x + z) % 3], x, fy1 + 1, z, 0.05));
        m.put(x, fy1 + 2, z, jit(C.pale[(x + z + 1) % 3], x, fy1 + 2, z, 0.05));
      }
    }
  // 正面の石段
  for (let k = 0; k < 4; k++) m.box(gx0 - 2 - k, fy1 + 3 + k, 0, gx1 + 2 + k, fy1 + 3 + k, Math.max(0, 2 - k), (x, y, z) => jit(pick(C.paleDark, x >> 1, y, S), x, y, z, 0.08));
  m.light(33, fy1 + 3, 10, 46);
  // 落ちた日の傷：東の塔の尖塔が折れ、身廊の屋根の一柱間が抜けた。
  const ex0 = ax1 - 13;
  for (let y = fy0 - 1; y <= fy1 + 1; y++)
    for (let x = ex0 - 1; x <= ax1 + 1; x++) {
      const cut = fH + 6 + Math.floor(hh(x, y, 1, S) * 5) + (x - ex0 > 7 ? 3 : 0);
      for (let z = cut; z < H; z++) m.put(x, y, z, 0);
    }
  for (let y = holeY[0]; y <= holeY[1]; y++)
    for (let x = nx0 - 1; x <= nx1 + 1; x++) {
      const edge = Math.min(y - holeY[0], holeY[1] - y) + hh(x, y, 2, S) * 2.5;
      if (edge < 1) continue;
      for (let z = nH - 1; z < cH; z++) {
        const v = m.get(x, y, z);
        if (!v) continue;
        // 抜けた縁は垂木が焦げて覗く。
        m.put(x, y, z, edge < 2.2 && hh(x, y, z, S + 3) < 0.5 ? pick(C.char, x, y, z) : 0);
      }
    }
  charBeam(m, [nx0 + 2, 62, nH + 4], [nx1 - 3, 69, nH + 1], 0.6);
  mossTops(m, 0.08, S + 30);
  return m;
}

/**
 * 市壁の一区画（石壁より厚く高い。上に通路と、手すりのような胸壁）。x 方向に 32。外は +y。
 * 戦の砦に見えないよう狭間は刻まず、外の面に白い石の帯を回す。v=0 は無地、v=1 は破られた区画、
 * v=2 は聖人の像を収めた壁龕、v=3 は破れた教団の旗を垂らす。v=4 は破れ目の隣の無地の区画で、破れ目から入った火に焼かれた。
 * v=5 は破れ目を塞いだ区画（持ちこたえている都）。
 */
export function cityWall(v = 0): VoxelModel {
  const m = cityWallWhole(v === 1 || v === 4 || v === 5 ? 0 : v);
  if (v === 4) { scorchWall(m, 936); return m; }
  if (v === 5) { patchedBreach(m, 937); return m; }
  if (v !== 1) return m;
  // 破れ目：真ん中が根元近くまで崩れ、崩れた石は内と外へ流れる。縁は煤で黒い。
  const S = 935;
  for (let x = 0; x < 32; x++) {
    const k = Math.max(0, 1 - Math.abs(x - 15.5) / 12);
    if (k <= 0) continue;
    const cut = Math.round(34 - k * 31 + (hh(x, 0, 2, S) - 0.5) * 5);
    for (let y = 0; y < 10; y++) for (let z = Math.max(2, cut); z < 34; z++) m.put(x, y, z, 0);
    for (let y = 0; y < 10; y++) for (let z = Math.max(2, cut - 4); z < cut; z++) { const c = m.get(x, y, z); if (c) m.put(x, y, z, mix(c & 0xffffff, C.char[1], 0.45)); }
  }
  rubble(m, 16, 9, 11, 3, 6, S, 0.2);
  rubble(m, 15, 1, 9, 2, 4, S + 1, 0.2);
  return m;
}

function cityWallWhole(v: number): VoxelModel {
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
  // 外の面の白い帯石（聖域の白い石と同じ石を、都の壁にも回した）
  for (let x = 0; x < 32; x++) m.put(x, 9, 20, paleTop(x, 9, 20, S + 5));
  m.box(0, 2, zWalk, 31, 7, zWalk, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y, S), x, y, z, 0.05));
  // 胸壁：外は胸の高さの壁に白い笠石、内は低い縁。親柱の上に小さな尖り石。
  for (let x = 0; x < 32; x++) {
    for (let z = zWalk + 1; z <= zWalk + 3; z++) m.put(x, 8, z, z === zWalk + 3 ? paleTop(x, 8, z, S + 6) : masonry(x, z, S, x, 8, { moss: 0.3, soot: 0.06 }));
    m.put(x, 1, zWalk + 1, paleTop(x, 1, zWalk + 1, S + 7));
    if (x % 8 === 3) { m.put(x, 8, zWalk + 4, paleTop(x, 8, zWalk + 4, S + 8)); m.put(x, 8, zWalk + 5, C.pale[1]); }
  }
  if (v === 2) {
    // 聖人の壁龕：尖頭の暗い窪みに白い像。下に溶けた蝋燭と手向けの跡。
    for (let x = 12; x <= 19; x++)
      for (let z = 8; z <= 22; z++) {
        const dx = Math.abs(x - 15.5);
        if (z > 18 + (3.5 - dx) * 1.2) continue;
        m.put(x, 8, z, 0x1c1a18);
        m.put(x, 9, z, dx > 3 || z > 21 ? paleTop(x, 9, z, S + 9) : 0);
      }
    for (let x = 12; x <= 19; x++) m.put(x, 9, 7, paleTop(x, 9, 7, S + 10));
    const st = (x: number, y: number, z: number) => jit(pick(C.pale, x, z, S + 11), x, y, z, 0.05);
    m.box(15, 8, 8, 16, 8, 16, st);
    m.box(15, 8, 17, 16, 8, 18, st);
    m.put(15, 8, 19, peeledGold(15, 8, 19, S)); m.put(16, 8, 19, peeledGold(16, 8, 19, S + 1));
    for (const x of [13, 18]) { m.put(x, 9, 8, 0x9a9280); m.put(x, 9, 9, 0x8a8270); }
  } else if (v === 3) {
    // 破れた教団の旗（白地に金の聖印、煤と雨で汚れて裾が千切れた）
    for (let x = 12; x <= 19; x++)
      for (let z = 9; z <= zWalk + 2; z++) {
        if (z < 9 + Math.floor(hh(x, 3, 1, S) * 8) || hh(x, z, 6, S) < 0.1) continue;
        const sigil = (x === 15 || x === 16) && z >= 16 && z <= 22 || (z === 20 && x >= 13 && x <= 18);
        m.put(x, 9, z, sigil ? shade(C.gold, 0.75) : shade(0x8c8474, 0.62 + hh(x, z, 2, S) * 0.2));
      }
  }
  weatherWall(m, zWalk, S + 12);
  mossTops(m, 0.18, S + 4);
  return m;
}

/**
 * 市壁の風雨の傷み。張り出した帯石と笠石の下に雨の筋が垂れ、霜で割れた面の石が抜け、
 * 日の当たらない内の面（-y）の根元から苔が這い上がる。
 */
function weatherWall(m: VoxelModel, zWalk: number, S: number): void {
  for (let x = 0; x < 32; x++) {
    // 雨の筋：帯石（z20）と笠石の下。長さは列ごとに違う。
    for (const [z0, len] of [[19, 2 + hh(x, 1, 0, S) * 9], [zWalk + 2, hh(x, 2, 0, S) < 0.4 ? 0 : 2 + hh(x, 3, 0, S) * 5]] as const)
      for (let z = z0; z > z0 - len; z--) { const c = m.get(x, 8, z); if (c && hh(x, z, 4, S) > 0.15) m.put(x, 8, z, shade(c & 0xffffff, 0.8 + (z0 - z) / len * 0.15)); }
    // 内の面の根元の苔：塊ごとに高さが違う。
    const mh = 4 + Math.round(vn(x, 0, 0, 5, S + 1) * 8);
    for (let z = 4; z < mh; z++) { const c = m.get(x, 1, z); if (c && hh(x, z, 5, S) < 0.75 - (z - 4) / mh * 0.5) m.put(x, 1, z, mix(c & 0xffffff, C.moss[hh(x, z, 6, S) < 0.5 ? 0 : 1], 0.55)); }
  }
  // 抜けた石：上ほど霜が入りやすい。外の面の二目分が抜けて、奥が暗く覗く。
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(hh(i, 7, 0, S) * 30) + 1, z = 9 + Math.floor(Math.sqrt(hh(i, 8, 0, S)) * 16);
    if (z === 20 || m.get(x, 9, z)) continue; // 帯石と旗・壁龕は残す
    for (const dx of [0, 1]) { m.put(x + dx, 8, z, 0); const c = m.get(x + dx, 7, z); if (c) m.put(x + dx, 7, z, shade(c & 0xffffff, 0.55)); }
  }
}

/**
 * 塞いだ破れ目：崩れた所を、間に合わせの色の違う石で積み直し、帯石も笠石も戻らないまま、上を板の囲いで塞いだ。
 * 積み直した石の縁には崩れた日の煤が残り、足もとには使い切れなかった瓦礫。
 */
function patchedBreach(m: VoxelModel, S: number): void {
  const zWalk = 28;
  const cutAt = (x: number) => {
    const k = Math.max(0, 1 - Math.abs(x - 15.5) / 12);
    return k <= 0 ? 99 : Math.round(34 - k * 31 + (hh(x, 0, 2, S - 2) - 0.5) * 5);
  };
  const patch = (x: number, y: number, z: number) => {
    const c = masonry(x * 2 + (z >> 1), z, S + 1, x, y, { moss: 0.1, soot: 0.15 });
    return mix(c & 0xffffff, 0x8e8676, 0.4); // 雨と煤にまだ染まらない、古い壁より明るい新しい石
  };
  for (let x = 0; x < 32; x++) {
    const cut = cutAt(x);
    if (cut >= 34) continue;
    const top = zWalk - 3; // 積み直した石はここまで（その上は板の囲い）
    for (let y = 1; y <= 8; y++)
      for (let z = Math.max(4, cut); z < 34; z++) {
        if (z <= top) m.put(x, y, z, patch(x, y, z));
        else if (z <= zWalk && y >= 2 && y <= 7) m.put(x, y, z, z === zWalk ? jit(pick(C.wood, x, y, S), x, y, z, 0.06) : 0);
        else m.put(x, y, z, 0);
      }
    // 外の帯石は戻さない。崩れ目の縁の煤。
    m.put(x, 9, 20, 0);
    for (let y = 1; y <= 8; y++) for (let z = Math.max(4, cut - 3); z < cut; z++) { const c = m.get(x, y, z); if (c) m.put(x, y, z, mix(c & 0xffffff, C.char[1], 0.35)); }
    // 板の囲い：外の縁に縦板を並べ、ところどころ杭を高く。
    for (let z = top + 1; z <= zWalk + 4; z++) m.put(x, 8, z, z > zWalk + 3 && x % 3 ? 0 : woodC(x, 8, z));
    if (x % 5 === 2) for (let z = top; z <= zWalk + 6; z++) m.put(x, 8, z, z > zWalk + 4 ? shade(woodC(x, 8, z), 0.8) : woodC(x, 7, z));
  }
  rubble(m, 15, 9, 7, 2, 3, S + 3, 0.1);
}

/** 破れ目から入った火が、隣の区画の内の面を下から舐めた煤（下ほど濃い）と、熱で割れて落ちた笠石。 */
function scorchWall(m: VoxelModel, S: number): void {
  for (let x = 0; x < 32; x++) {
    const reach = 10 + vn(x, 0, 0, 4, S) * 16;
    for (let y = 1; y <= 2; y++)
      for (let z = 4; z < reach; z++) {
        const c = m.get(x, y, z);
        if (c) m.put(x, y, z, mix(c & 0xffffff, C.char[1], 0.7 * (1 - (z - 4) / reach) + 0.15));
      }
    // 熱で笠石が割れて落ちた所。
    if (hh(x, 9, 9, S) < 0.18) for (let z = 29; z <= 31; z++) m.put(x, 1, z, 0);
  }
  rubble(m, 8 + Math.floor(hh(1, 1, 1, S) * 14), 0, 4, 2, 2, S + 1, 0.4);
}

/**
 * 壁の塔（丸い塔）。砦の塔に見えないよう狭間と胸壁を刻まず、頂に白い帯を回す。
 * v=0 は急な尖り屋根に金の十字、v=1 は頂の吹き抜けに鐘を吊り、低い円錐の屋根を載せる。
 */
export function wallTower(v: number): VoxelModel {
  const m = new VoxelModel(24, 24, v === 0 ? 92 : 66);
  const S = 941 + v, c0 = 11.5, R = 10.5, top = 40;
  const belfry = v === 1;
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
      if (!shell) continue;
      // 白い帯石（中ほどと頂）
      m.put(x, y, 20, paleTop(x, y, 20, S + 2));
      m.put(x, y, top, paleTop(x, y, top, S + 3));
      if (belfry) {
        // 鐘の吹き抜け：四方に尖頭の開口、柱は白い石
        const open = a % 14 > 4;
        for (let z = top + 1; z <= top + 10; z++) if (!open || z > top + 8) m.put(x, y, z, z > top + 8 ? paleTop(x, y, z, S + 4) : masonry(a, z, S, x, y, { moss: 0.2, soot: 0.1, pale: true }));
      }
    }
  // 屋根
  const z0 = belfry ? top + 11 : top + 1, slope = belfry ? 1.4 : 4.2;
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const r = Math.hypot(x - c0, y - c0);
      if (r > R + 0.6) continue;
      const a = Math.round((Math.atan2(y - c0, x - c0) + Math.PI) * 9);
      const z = z0 + Math.floor((R + 0.6 - r) * slope);
      for (let k = 0; k < 3; k++) {
        let c = pick(C.slate, a >> 1, (z - k) >> 1, S);
        if ((z - k) % 2 === 0) c = shade(c, 0.9);
        m.put(x, y, z - k, jit(c, x, y, z - k, 0.05));
      }
    }
  const tip = z0 + Math.floor((R + 0.6) * slope);
  if (belfry) {
    // 鐘（吹き抜けの真ん中に吊る）
    m.box(11, 11, top + 9, 12, 12, top + 10, C.ironDark);
    for (let z = top + 3; z <= top + 8; z++) { const r = 1.2 + (top + 8 - z) * 0.35; m.cyl(11.5, 11.5, z, z, r, (x, y, zz) => jit(C.bronze, x, y, zz, 0.06)); }
    m.box(12, 12, tip + 1, 12, 12, Math.min(m.h - 1, tip + 3), C.iron);
  } else {
    // 金の十字
    m.box(12, 12, tip + 1, 12, 12, Math.min(m.h - 1, tip + 7), C.gold);
    m.box(10, 12, tip + 5, 14, 12, tip + 5, shade(C.gold, 0.9));
  }
  // 風雨の傷み：帯石と頂の帯の下に雨の筋、根元に苔の塊（向きごとに高さが違う）。
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const r = Math.hypot(x - c0, y - c0);
      if (r > R + 0.5 || r < R - 1.2) continue;
      const a = Math.round((Math.atan2(y - c0, x - c0) + Math.PI) * 9);
      for (const [z0, len] of [[19, 2 + hh(a, 1, 0, S) * 10], [top - 1, 1 + hh(a, 2, 0, S) * 7]] as const)
        for (let z = z0; z > z0 - len; z--) { const c = m.get(x, y, z); if (c) m.put(x, y, z, shade(c & 0xffffff, 0.8 + (z0 - z) / len * 0.15)); }
      const mh = 5 + Math.round(vn(a, 0, 0, 4, S + 5) * 9);
      for (let z = 5; z < mh; z++) { const c = m.get(x, y, z); if (c && hh(a, z, 5, S) < 0.7 - (z - 5) / mh * 0.5) m.put(x, y, z, mix(c & 0xffffff, C.moss[1], 0.5)); }
    }
  // 外の面の頂の帯の下に、見張りの吊り灯（見張りの立つ塔だけ夜に灯る）。
  m.put(12, 23, top - 2, C.iron); m.put(12, 23, top - 3, C.glassDim); m.put(12, 23, top - 4, C.iron); m.put(12, 22, top - 2, C.iron);
  m.light(12, 23, top - 3, 50);
  // 細い尖頭窓（矢狭間ではなく、階段の明かり取り）
  for (const [x, y] of [[12, 1], [1, 12], [22, 12], [12, 22]]) for (let z = 25; z <= 31; z++) m.put(x, y, z, z === 31 ? C.pale[0] : 0x24221f);
  return m;
}

/**
 * 大門：巡礼の門。二つの塔に挟まれた門の館を、聖域と同じ白い石で建てる（町に入る最初の一歩で、神の都と分かるように）。
 * 狭間は刻まず、塔には尖り屋根と金の十字、アーチの上の壁龕に光輪を戴く聖人の像。通り道は y 方向に抜ける。x 方向に 48。
 */
export function cityGate(): VoxelModel {
  const m = new VoxelModel(48, 22, 80);
  const S = 951;
  const tH = 46, mH = 36;
  // 門の館
  m.box(13, 2, 0, 34, 19, mH, (x, y, z) => masonry(x + (y === 2 || y === 19 ? 0 : 3), z, S, x, y, { moss: 0.5, soot: 0.08, pale: true }));
  // 手すりの胸壁と、角の尖り石
  for (let x = 13; x <= 34; x++) for (const y of [2, 19]) {
    m.put(x, y, mH + 1, paleTop(x, y, mH + 1, S + 5));
    if (x % 2 === 0 || x === 13 || x === 34) m.put(x, y, mH + 2, pale(x, mH + 2, S + 6, x, y, 0.1, 0.1));
    m.put(x, y, mH + 3, paleTop(x, y, mH + 3, S + 7));
  }
  m.box(14, 3, mH, 33, 18, mH, (x, y, z) => jit(pick(C.paleDark, x >> 1, y, S), x, y, z, 0.05));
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
      m.put(x, y, 0, jit(pick(C.paleDark, x >> 1, y >> 1, S), x, y, 0, 0.06));
    }
    for (const y of [2, 19]) for (let z = Math.floor(t) + 1; z <= t + 1.5; z++) m.put(x, y, z, jit(C.pale[(x + z) % 3], x, y, z, 0.05));
    // 落とし格子（半ば上がった姿）
    for (let z = 9; z <= t; z++) if (x % 2 === 0 || z % 3 === 0) m.put(x, 6, z, ironC(x, 6, z));
  }
  // 両脇の塔
  for (const [x0, x1] of [[0, 13], [34, 47]]) {
    m.box(x0, 0, 0, x1, 21, 3, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 1, dark: true, pale: true }));
    walls(m, x0, 0, x1, 21, 4, tH, (u, z, len, _f, x, y) => {
      if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.pale : C.paleDark, z >> 1, u, S), x, y, z, 0.04);
      return masonry(u, z, S + 2, x, y, { moss: 0.5, soot: 0.1, pale: true });
    });
    m.box(x0 + 1, 1, tH, x1 - 1, 20, tH, C.paleDark[0]);
    for (const y of [0, 21]) for (let z = 18; z <= 24; z++) m.put(Math.round((x0 + x1) / 2), y, z, 0x24221f);
    // 尖り屋根と金の十字
    spire(m, x0 + 1, 3, x1 - 1, 18, tH + 1, 2.6, S + x0);
  }
  // アーチの上の壁龕：光輪を戴く聖人の像（巡礼を迎えて両手を開く）
  for (let x = 20; x <= 27; x++)
    for (let z = 22; z <= 35; z++) {
      const dx = Math.abs(x - 23.5);
      if (z > 31 + (3.5 - dx) * 1.2) continue;
      m.put(x, 20, z, 0x1c1a18); m.put(x, 19, z, 0x1c1a18);
      if (dx > 3 || z > 34) m.put(x, 21, z, paleTop(x, 21, z, S + 8));
    }
  {
    const st = (x: number, y: number, z: number) => jit(pick(C.pale, x, z, S + 9), x, y, z, 0.05);
    m.box(23, 20, 22, 24, 20, 30, st);
    m.box(21, 20, 28, 26, 20, 28, st); // 開いた両手
    m.box(23, 20, 31, 24, 20, 32, st);
    for (let a = 0; a < Math.PI * 2; a += 0.25) m.put(Math.round(23.5 + Math.cos(a) * 2.5), 20, Math.round(32 + Math.sin(a) * 2.5), peeledGold(23, 20, 32, S + Math.round(a * 10)));
  }
  // 門の脇の吊り灯（門番が夜通し絶やさない。灯りは左右対称に二つ：light.ts が一つ目の灯りを x で反転した位置に二つ目を置く）。
  for (const x of [15, 32]) { m.put(x, 21, 16, C.iron); m.put(x, 21, 17, C.glassDim); m.put(x, 21, 18, C.iron); }
  m.light(15, 21, 17, 60);
  // 旗（塔の頂から南へ垂らす）
  for (const x of [6, 41])
    for (let z = tH - 16; z <= tH - 2; z++)
      for (let k = 0; k < 4; k++) {
        // 破れて裾が千切れた旗
        if (z < tH - 16 + Math.floor(hh(x + k, 7, 1, S) * 7) || hh(x + k, z, 5, S) < 0.12) continue;
        m.put(x + k, 22 - 1, z, (z - (tH - 16)) % 6 === 0 ? shade(C.gold, 0.7) : shade(0x8c8474, 0.62 + hh(x + k, z, 2, S) * 0.2)); // 白地の教団旗（煤けた）
      }
  // 扉の木（開いて内へ）
  for (let z = 1; z <= 14; z++) { m.put(16, 16, z, woodC(16, 16, z)); m.put(31, 16, z, woodC(31, 16, z)); }
  mossTops(m, 0.15, S + 4);
  return m;
}

// ---------------------------------------------------------------------------
// 都の町家・市の館・噴水・露店
// ---------------------------------------------------------------------------

/** 漆喰の色（町家ごとに少し違う）。 */
const PLASTER_TINTS = [0x6e6960, 0x6c6458, 0x67655f, 0x6a5e55, 0x726e66, 0x615d53]; // 煤と雨で灰に沈んだ漆喰

function tintPlaster(x: number, y: number, z: number, tint: number, s: number): number {
  let c = jit(mix(tint, pick(C.plaster, x >> 1, y >> 1, z + s), 0.35), x, y, z, 0.04);
  if (vn(x, y, z, 4, s + 11) > 0.64) c = shade(c, 0.88);
  return c;
}

/** 町家の形の数。0..7 は無事な家、8..15 は屋根の抜けた家、16..23 は焼けた家（形は v % 8）。 */
export const TOWNHOUSE_SHAPES = 8;
export const TOWNHOUSE_VARIANTS = TOWNHOUSE_SHAPES * 3;
// 下の町（人の町）の家は低く（たいてい二階）、上の階が通りへせり出し、古びて左右へ傾く。神の都の白い台との差を高さで見せる。
const TH_FLOORS = TOWNHOUSE_FLOORS, TH_FRONT = TOWNHOUSE_FRONT, TH_DEPTH = TOWNHOUSE_DEPTH;
/** 壁の上の端での傾き（モデルのマス。正は東へ）。一階建ては傾けない（屋根だけずれて見える）。 */
const TH_LEAN = [2, -3, 3, -2, 0, 3, -3, 2];
/** 傾きのぶん、モデルの左右に足す空き。 */
const TH_LEAN_PAD = 3;
/** 上の階ごとのせり出し（モデルのマス）。 */
const TH_JET = TOWNHOUSE_JET;
const TH_GF = 7, TH_FH = 7; // 一階の高さ、上の階の高さ

function thDims(i: number) {
  const floors = TH_FLOORS[i], fw = TH_FRONT[i], dep = TH_DEPTH[i];
  const jet = TH_JET * (floors - 1);
  return { floors, fw, dep, jet, D: dep + jet + 4, wallTop: TH_GF - 1 + (floors - 1) * TH_FH, lean: floors > 1 ? TH_LEAN[i] : 0 };
}


/**
 * 都の町家。狭い間口を通り（南）へ向け、妻を通りに見せる。一階は石で店の戸口、上の階は木組みで、
 * 階ごとに通りの側へせり出し、上ほど左右へ傾く。型ごとに階の数・間口・屋根・漆喰の色・傾きが違う。
 */
export function townhouse(v: number): VoxelModel {
  const shape = v % TOWNHOUSE_SHAPES, harm = Math.floor(v / TOWNHOUSE_SHAPES);
  const m = townhouseWhole(shape);
  const { wallTop, lean } = thDims(shape);
  if (harm === 1) ruinRoof(m, 1131 + shape * 13, wallTop + 1);
  if (harm === 2) { burnOut(m, 1171 + shape * 13, wallTop + 1); m.shingleRoof = undefined; }
  if (lean) shearX(m, TH_GF, wallTop, lean);
  if (m.shingleRoof) m.shingleRoof.ridge += lean; // 屋根は傾いた上の階ごとずれる
  return m;
}

/** 一階（z0 より下）はまっすぐのまま、上を x へずらして傾ける。ずれは z1 で lean に達し、その上（屋根）はそのまま載る。 */
function shearX(m: VoxelModel, z0: number, z1: number, lean: number): void {
  const dx = (z: number) => (z < z0 ? 0 : Math.round(lean * Math.min(1, (z - z0 + 1) / (z1 - z0 + 1))));
  const src = m.vox.slice(), panes = m.litPanes?.slice();
  m.vox.fill(0);
  m.litPanes?.fill(0);
  for (let z = 0; z < m.h; z++) {
    const s = dx(z);
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const i = m.idx(x, y, z), c = src[i];
        if (!c || !m.inside(x + s, y, z)) continue;
        const j = m.idx(x + s, y, z);
        m.vox[j] = c;
        if (panes && m.litPanes) m.litPanes[j] = panes[i];
      }
  }
  for (const p of [...m.chimneys, ...m.lights]) p.x += dx(Math.floor(p.z));
}

/** 屋根の抜けた家：屋根の真ん中が落ち、落ちた瓦と梁が床に積もる。 */
function ruinRoof(m: VoxelModel, S: number, wallTop: number): void {
  const cx = m.w / 2 + (hh(1, 2, 3, S) - 0.5) * m.w * 0.3, cy = m.d * (0.35 + hh(2, 3, 4, S) * 0.3);
  const rx = m.w * 0.42, ry = m.d * 0.32;
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const r = Math.hypot((x - cx) / rx, (y - cy) / ry) + (vn(x, y, 0, 3, S) - 0.5) * 0.5;
      if (r > 1) continue;
      const cut = wallTop - 1 - Math.floor((1 - r) * 4);
      for (let z = cut; z < m.h; z++) {
        const c = m.get(x, y, z);
        if (!c) continue;
        m.put(x, y, z, r > 0.82 && hh(x, y, z, S) < 0.5 ? pick(C.timber, x, y, z) : 0);
      }
    }
  m.chimneys.length = 0;
  rubble(m, Math.round(cx), Math.round(cy), Math.round(rx * 0.6), Math.round(ry * 0.6), 3, S, 0.15);
  charBeam(m, [Math.round(cx - rx * 0.6), Math.round(cy - 2), wallTop - 2], [Math.round(cx + rx * 0.4), Math.round(cy + 3), 1], 0.5);
}

/** 焼けた家：上の階は焼け落ち、残った石の一階と木組みの柱は煤で黒い。中は灰と焦げた梁。 */
function burnOut(m: VoxelModel, S: number, wallTop: number): void {
  for (let y = 0; y < m.d; y++)
    for (let x = 0; x < m.w; x++) {
      const top = 7 + Math.floor(vn(x, y, 0, 4, S) * (wallTop - 3));
      for (let z = 0; z < m.h; z++) {
        const c = m.get(x, y, z);
        if (!c) continue;
        if (z > top) { m.put(x, y, z, 0); continue; }
        const n = vn(x, y, z, 3, S + 1);
        const k = Math.min(1, 0.35 + z / Math.max(8, top) * 0.6 + (n - 0.5) * 0.6);
        m.put(x, y, z, mix(c & 0xffffff, pick(C.char, x, y, z), k));
      }
    }
  m.chimneys.length = 0;
  m.lights.length = 0;
  rubble(m, Math.round(m.w / 2), Math.round(m.d / 2), Math.round(m.w * 0.35), Math.round(m.d * 0.3), 3, S, 0.8);
  charBeam(m, [2, Math.round(m.d * 0.3), 9], [m.w - 3, Math.round(m.d * 0.7), 1], 0.6);
  charBeam(m, [m.w - 3, Math.round(m.d * 0.25), 6], [3, Math.round(m.d * 0.6), 0], 0.5);
}

/**
 * 町家の屋根の揺らぎ。どれもこの家の事情から付ける（棟は南北に通り、斜面は東と西を向く）。
 * - 棟のたわみ：古い家で、棟木が支えのない中ほどで下がる。傾いた家ほど深い。
 * - ずれた屋根材：傾いて下がった側の斜面ほど、スレートが段の縁からずれて一つ先まで重なる。
 *   板屋根は焼く時に斜面へ削り（村の倉庫と同じ）、下がった側の軒の板が中ほどでずり下がる。棟の線は型1の民家と同じく、手で据えた垂木の所で支えて波打つ。
 * - 煙突の下：煤の筋が棟から軒へ流れる。
 * - 裏（北の妻寄り）：裏の小路は日が当たらず、軒寄りに苔が付く。
 * 屋根の外枠（当たり）を広げないよう、どれも屋根のある柱の中で足し引きする。
 */
function townhouseRoof(m: VoxelModel, r: RoofSpec, info: RoofInfo, kind: 'slate' | 'shingle', s: number, lean: number, chim: { x0: number; y0: number; x1: number; y1: number }): void {
  const roofMat = kind === 'slate' ? MAT.slate : MAT.shingle;
  const isRoof = (c: number) => !!c && matOf(c) === roofMat;
  const ridgeX = (r.x0 + r.x1) / 2, peak = info.top(Math.round(ridgeX), r.y0);
  const top = (x: number, y: number) => info.top(x, y);
  const down = lean >= 0 ? 1 : -1; // 下がった側（東が +1）
  const ya = r.y0 + Math.round((r.y1 - r.y0) * 0.25), yb = r.y0 + Math.round((r.y1 - r.y0) * 0.75);
  if (kind === 'shingle') {
    // 下がった側の軒の板が、たわんだ中ほどでずり下がる。
    const slip: [number, number] = [ya + 1 + Math.floor(hh(1, 2, 3, s) * 3), yb - 1 - Math.floor(hh(2, 3, 4, s) * 3)];
    m.shingleRoof = fineShingleRoof(r, info, down < 0 ? slip : [0, 0], down > 0 ? slip : [0, 0], 17 + (s % 11), true);
  }
  // 棟のたわみ：中ほどの棟寄りの層を、たわみの深さだけ除く。
  const depth = Math.abs(lean) >= 2 ? 2 : 1;
  for (let y = ya; y <= yb; y++) {
    const k = Math.round(depth * Math.sin(Math.PI * (y - ya) / (yb - ya)));
    if (k <= 0) continue;
    for (let x = r.x0; x <= r.x1; x++)
      for (let z = peak; z > peak - k; z--) if (isRoof(m.get(x, y, z)) && z > top(x, y) - info.thick + 1) m.put(x, y, z, 0);
  }
  // 段の縁のずれ（スレートだけ。板屋根は焼く時に削る）。
  if (kind === 'slate')
    for (const dir of [-1, 1]) {
      const p = dir === down ? 0.3 : 0.07;
      for (let x = Math.round(ridgeX) + dir; x > r.x0 && x < r.x1; x += dir) {
        const xe = x + dir;
        if (xe <= r.x0 || xe >= r.x1) break;
        for (let y = r.y0 + 1; y < r.y1; ) {
          const on = hh(x, y, 6, s) < p;
          const len = 1 + (hh(x, y, 5, s) < 0.4 ? 1 : 0);
          for (let i = 0; i < len && y + i < r.y1; i++) {
            const yy = y + i, z = m.get(x, yy, top(x, yy)) ? top(x, yy) : -1;
            if (!on || z < 0 || top(xe, yy) !== z - 1 || m.get(xe, yy, z) || !m.get(xe, yy, z - 1)) continue;
            const c = m.get(x, yy, z);
            if (isRoof(c)) m.put(xe, yy, z, withMat(shade(c & 0xffffff, 0.92), roofMat));
          }
          y += len + 1 + Math.floor(hh(x, y, 7, s) * 3);
        }
      }
    }
  // 色：煙突の下の煤の筋と、裏の軒寄りの苔。屋根の柱の層をみな塗る。
  const chSide = (chim.x0 + chim.x1) / 2 < ridgeX ? -1 : 1;
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++) {
      const below = (x - ridgeX) * chSide > 0 && y >= chim.y0 && y <= chim.y1 + 1 && hh(x >> 1, y, 8, s) < 0.75;
      const eave = Math.abs(x - ridgeX) / ((r.x1 - r.x0) / 2);
      const moss = y < r.y0 + 6 && eave > 0.45 && vn(x, y, 0, 3, s + 11) > 0.8 - 0.04 * (r.y0 + 6 - y);
      if (!below && !moss) continue;
      for (let z = top(x, y) + 1; z > top(x, y) - info.thick; z--) {
        const c = m.get(x, y, z);
        if (!isRoof(c)) continue;
        let col = c & 0xffffff;
        if (below) col = mix(col, pick(C.char, x, y, z), 0.55);
        if (moss) col = mix(col, pick(C.moss, x, y, 0), 0.45);
        m.put(x, y, z, withMat(jit(col, x, y, z, 0.03, s), roofMat));
      }
    }
}

function townhouseWhole(v: number): VoxelModel {
  const S = 1101 + v * 17;
  const { floors, fw, dep, jet } = thDims(v);
  const roofK = (['slate', 'shingle', 'shingle', 'slate', 'shingle', 'shingle', 'slate', 'shingle'] as const)[v % 8];
  const tint = PLASTER_TINTS[v % PLASTER_TINTS.length];
  const FH = TH_FH, gf = TH_GF;
  const L = TH_LEAN_PAD;
  const W = fw + 2 + L * 2, D = dep + jet + 4;
  const H = gf + (floors - 1) * FH + Math.ceil(fw / 2 * 1.5) + 10;
  const m = new VoxelModel(W, D, H);
  const x0 = 1 + L, x1 = fw + L, y0 = 2, yFront = y0 + dep - 1; // 一階の外枠
  // 一階：石
  walls(m, x0, y0, x1, yFront, 0, gf - 1, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.stoneLight : C.stone, z >> 1, 0, S), x, y, z, 0.05);
    return masonry(u, z, S, x, y, { moss: 0.5, soot: 0.1 });
  });
  // 上の階：木組み。階ごとに南（通り）へせり出し、張り出しの下に腕木が並ぶ。
  let top = gf - 1;
  const fy0 = y0;
  let fy1 = yFront;
  for (let f = 1; f < floors; f++) {
    fy1 += TH_JET;
    const zl = top + 1, zh = top + FH;
    for (let x = x0; x <= x1; x += 2) {
      for (let k = 0; k < TH_JET; k++) m.put(x, fy1 - k, zl - 1, timberC(x, fy1 - k, zl - 1));
      m.put(x, fy1 - TH_JET, zl - 2, timberC(x, fy1 - TH_JET, zl - 2)); // 腕木の根もと
    }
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
  const rs: RoofSpec = { x0: x0 - 1, y0: fy0 - 1, x1: x1 + 1, y1: fy1 + 1, z0: top, axis: 'y', slope: 1.45, color: roofColor(roofK, S, 0) };
  const ri = roof(m, rs);
  const chx = (v % 2) ? x0 + 1 : x1 - 2;
  townhouseRoof(m, rs, ri, roofK, S + 9, thDims(v).lean, { x0: chx, y0: fy0 + 3, x1: chx + 1, y1: fy0 + 4 });
  gables(m, rs, ri, x0, fy0, x1, fy1, top + 1, (u, z, x, y) => {
    const mid = (x1 - x0) / 2;
    if (Math.abs(u - mid) < 0.6 || z === top + 1 || (z - top) % 5 === 0) return timberC(x, y, z);
    return tintPlaster(x, y, z, tint, S + 3);
  }, m.shingleRoof ? 1 : 0);
  // 一階：店の戸口と、跳ね上げの店先の板。
  const cx = Math.floor((x0 + x1) / 2);
  doorAt(m, 's', x0 + 2, yFront, 0, 3, 5, { step: C.stoneDark[0] });
  // 戸口の左の柱の前に吊り灯（人の住む家だけ夜に灯す。所は townhouseLamp と同じ）。
  m.put(x0 + 1, yFront + 1, 6, C.iron); m.put(x0 + 1, yFront + 1, 5, C.glassDim); m.put(x0 + 1, yFront + 1, 4, C.iron);
  const shop = x0 + 7;
  if (shop + 4 < x1) {
    for (let x = shop; x <= Math.min(x1 - 2, shop + 5); x++) {
      for (let z = 1; z <= 4; z++) m.put(x, yFront, z, z === 4 ? C.stoneLight[0] : shade(pick(C.wood, x, z, S), 0.55));
      m.put(x, yFront + 1, 4, woodC(x, yFront + 1, 4)); // 跳ね上げた板
      m.put(x, yFront + 2, 4, woodC(x, yFront + 2, 4));
      m.put(x, yFront + 1, 1, woodC(x, yFront + 1, 1)); // 台
    }
  }
  // 上の階の窓（南は並べて、北と脇は少なく）。人の住む夜に灯る（灯るかは聖都のレイアウトが家ごとに決める）。
  const door = { face: 's' as const, top: 5 };
  for (let f = 1; f < floors; f++) {
    const z = gf + (f - 1) * FH + 2;
    const fyS = yFront + f * TH_JET;
    for (let x = x0 + 2; x + 1 < x1; x += 4) homeWindow(m, door, 's', x, fyS, z, { w: 2, h: 3, frame: C.timber[0] });
    homeWindow(m, door, 'n', cx, y0, z, { w: 2, h: 3, frame: C.timber[0] });
  }
  // 屋根窓と煙突
  const dz = ri.top(cx, Math.round((fy0 + fy1) / 2));
  homeWindow(m, door, 's', cx - 1, fy1 + 1, top + 3, { w: 2, h: 2, frame: C.timber[0] });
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
  const m = new VoxelModel(44, 25, 52);
  const S = 1201;
  const x0 = 2, x1 = 41, y0 = 3, y1 = 21, gH = 10, uH = 21;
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
  const rs: RoofSpec = { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2, z0: uH, axis: 'x', slope: 1.25, hip: 1.25, color: roofColor('slate', S, 0) };
  const ri = roof(m, rs);
  // 小さな鐘の塔
  const bx = 21, by = 12, bz = ri.top(bx, by);
  slateWear(m, rs, ri, S, { x0: bx - 2, y0: by - 2, x1: bx + 2, y1: by + 2 });
  m.box(bx - 2, by - 2, bz - 2, bx + 2, by + 2, bz + 6, (x, y, z) => ((x === bx - 2 || x === bx + 2) && (y === by - 2 || y === by + 2)) || z <= bz || z >= bz + 6 ? timberC(x, y, z) : 0);
  m.box(bx - 1, by - 1, bz + 1, bx + 1, by + 1, bz + 3, C.bronze);
  for (let k = 0; k < 6; k++) m.box(bx - 3 + Math.ceil(k / 2), by - 3 + Math.ceil(k / 2), bz + 7 + k, bx + 3 - Math.ceil(k / 2), by + 3 - Math.ceil(k / 2), bz + 7 + k, (x, y, z) => jit(pick(C.slate, x, z, S), x, y, z, 0.05));
  m.box(bx, by, bz + 13, bx, by, bz + 16, C.gold);
  // アーケードの下の灯と、荷
  for (const [x, y] of [[9, 8], [15, 15], [30, 8], [35, 15]]) m.box(x, y, 1, x + 2, y + 2, 2, (xx, yy, z) => woodC(xx, yy, z));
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
      else if (r <= 8.4) m.put(x, y, 2, withMat(jit(mix(0x1e2a26, C.moss[2], vn(x, y, 0, 3, S) > 0.6 ? 0.5 : 0.1), x, y, 2, 0.06), MAT.stone));
    }
  m.box(9, 9, 1, 12, 12, 10, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 0.5 }));
  m.box(8, 8, 10, 13, 13, 11, C.stoneLight[1]);
  // 聖者の像（衣と頭、掲げた手）
  m.box(9, 10, 12, 12, 11, 19, (x, y, z) => jit(pick(C.stoneLight, x, z, S), x, y, z, 0.05));
  // 掲げた手は肘から折れ、首は水盤の縁に落ちている（水はもう流れず、淀む）。
  m.box(12, 10, 18, 13, 10, 20, C.stoneLight[0]);
  m.box(3, 15, 3, 4, 16, 4, C.stoneLight[2]);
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
      // 捨てられた露店：布は破れて垂れ、色も褪せる。風を受ける前と両脇の縁ほど裂けてほつれ、
      // 中ほどは雨が溜まって腐った所に穴が一つ開く（でたらめに散らすと、虫食いのように見える）。
      const edge = Math.min(11 - y, x, 15 - x);
      if (hh(x, y, v, 77) < 0.5 - 0.2 * edge) continue;
      const hx = 6 + (v % 3), hy = 5 + (v % 2);
      if (Math.hypot(x - hx, (y - hy) * 1.4) < 1.6 + hh(x, y, v + 1, 77)) continue;
      m.put(x, y, z, withMat(shade(Math.floor(x / 2) % 2 ? shade(cloth, 1.1) : cloth, 0.75), MAT.board));
    }
  for (let x = 0; x <= 15; x++) if (hh(x, v, 3, 77) > 0.3) for (let z = 8 + (x % 2) - Math.floor(hh(x, v, 4, 77) * 4); z <= 9; z++) m.put(x, 11, z, withMat(shade(cloth, 0.7), MAT.board));
  // 品：籠・瓶・布の束
  const goods = [[0x8a6a3a, 0x6a7a3a, 0x9a4a3a], [0x5a6a7a, 0x8a8a8a, 0x4a5a6a], [0xa08a50, 0x7a5a3a, 0x6a6a4a], [0x7a3a3a, 0x5a3a5a, 0x3a5a3a]][v % 4];
  // 品はほとんど持ち去られ、残りは台から落ちて散らばる。
  for (let k = 0; k < 6; k++) {
    const x = 2 + k * 2, col = shade(goods[k % 3], 0.7);
    if (k % 3 === 1) m.box(x, 5, 5, x + 1, 6, 5, col);
    else if (k % 3 === 0) m.box(x - 1, 11, 0, x, 11, 0, col);
  }
  return m;
}

// ---------------------------------------------------------------------------
// 聖域（大聖堂のまわり）の建物と、落ちた都の跡
// ---------------------------------------------------------------------------

/** 台の高さ（ボクセル）。 */
const DECK_OUT = Math.round(HOLY_DECK.outer / BUILDING_SCALE), DECK_IN = Math.round(HOLY_DECK.inner / BUILDING_SCALE);
/** 白い石（聖域の石）。 */
const pale = (u: number, z: number, s: number, x: number, y: number, moss = 0.4, soot = 0.12) => masonry(u, z, s, x, y, { moss, soot, pale: true });
/** 白い石の笠石・踏み面（積み目のない明るい面）。 */
const paleTop = (x: number, y: number, z: number, s: number) => jit(pick(C.pale, x >> 1, y >> 1, s), x, y, z, 0.05);
/** 剥げかけた金（石の地がところどころ覗く）。 */
const peeledGold = (x: number, y: number, z: number, s: number) => (vn(x, y, z, 2.5, s) > 0.55 ? jit(pick(C.paleDark, x, z, s), x, y, z, 0.05) : jit(C.gold, x, y, z, 0.08));

/**
 * 聖域の擁壁：持ち上げた台の縁を、地面から台の上まで白い石で積み、上に手すり壁を立てる。x 方向に 24。外の面は +y（台は -y の側）。
 * 地面から積むので、モデルの真ん中を台の縁のすぐ外に置く。v=1 は押し寄せた群れに崩された区画（手すりが落ち、外へ瓦礫がこぼれる）。
 */
export function sanctumWall(v: number): VoxelModel {
  const T = DECK_OUT;
  const m = new VoxelModel(24, 10, T + 5);
  const S = 1401 + v;
  for (let x = 0; x < 24; x++) {
    // 崩れた区画は、真ん中が台の高さの半ばまで欠ける。
    const gap = v === 1 ? Math.max(0, 1 - Math.abs(x - 11.5) / 9) : 0;
    const top = Math.round(T - 1 - gap * T * 0.5 + (v === 1 ? (hh(x, 0, 1, S) - 0.5) * 2 : 0));
    for (let z = 0; z <= top; z++) {
      const y1 = z < 3 ? 8 : 7; // 根石は外へ一段張り出す
      for (let y = 0; y <= y1; y++) m.put(x, y, z, z === top && gap === 0 ? paleTop(x, y, z, S) : pale(x + (y === y1 ? 0 : 3), z, S, x, y, 0.6, 0.15));
    }
    if (gap > 0) continue;
    // 縁の蛇腹（台の上の面の縁を外へ張り出す）と、手すり壁（親柱の間に細い手すり子）。
    m.put(x, 8, T - 1, paleTop(x, 8, T - 1, S + 1));
    const post = x % 6 === 0 || x === 23;
    for (let z = T; z <= T + 3; z++) {
      const solid = post || z === T || z === T + 3 || x % 2 === 0;
      if (solid) for (const y of [5, 6]) m.put(x, y, z, z === T + 3 || post ? paleTop(x, y, z, S + 2) : pale(x, z, S + 3, x, y, 0.2, 0.1));
    }
    if (post) m.put(x, 5, T + 4, paleTop(x, 5, T + 4, S + 4));
  }
  // 付け柱（外の面を区切る）
  for (const x of [0, 12, 23]) if (v === 0 || x !== 12) m.box(x, 8, 0, x, 9, T - 2, (xx, y, z) => pale(y + xx, z, S + 5, xx, y, 0.7));
  if (v === 1) {
    rubble(m, 12, 8, 7, 2, 3, S, 0);
    rubble(m, 9, 3, 5, 2, 2, S + 1, 0);
  }
  mossTops(m, 0.15, S + 6);
  return m;
}

function stairDims(v: number): { W: number; D: number } {
  const T = v ? DECK_IN : DECK_OUT;
  return { W: v ? 36 : 44, D: T * 2 + 4 };
}

/**
 * 台へ上る大階段。奥（-y）が上。v=0 は地面から外の台へ（DECK_OUT）、v=1 は外の台から大聖堂の台へ（DECK_IN）。
 * 両脇の袖壁は段に沿って下り、下の端に台座を立てる。踏み面の縁は、長く踏まれて欠けた所がある。
 */
export function grandStair(v: number): VoxelModel {
  const { W, D } = stairDims(v), T = v ? DECK_IN : DECK_OUT, side = 3;
  const m = new VoxelModel(W + side * 2, D, T + 6);
  const S = 2201 + v;
  const hAt = (y: number) => Math.min(T, Math.ceil((D - y) / 2));
  for (let y = 0; y < D; y++) {
    const h = hAt(y), tread = (D - y) % 2 === 1 || y < 4;
    for (let x = side; x < W + side; x++)
      for (let z = 0; z < h; z++) {
        if (z === h - 1 && tread && y >= 4 && hh(x, y, 3, S) < 0.05) continue; // 欠けた縁
        m.put(x, y, z, z === h - 1 ? paleTop(x, y, z, S) : pale(x, z, S + 1, x, y, 0.5, 0.08));
      }
    // 袖壁：段の高さより 2 高く、下の端は台座。
    for (const x0 of [0, W + side]) {
      const top = y >= D - 5 ? Math.max(h + 2, 6) : h + 2;
      m.box(x0, y, 0, x0 + side - 1, y, top - 1, (x, yy, z) => (z === top - 1 ? paleTop(x, yy, z, S + 2) : pale(yy + x, z, S + 3, x, yy, 0.6)));
    }
  }
  mossTops(m, 0.1, S + 4);
  return m;
}

/**
 * 巨像：家より高い聖人の像。高い台座に立ち、深く頭巾をかぶって顔は見えない。正面は +y。
 * v=0 は剣を地に突いて柄に両手を重ねる、v=1 は両腕で光輪を掲げる、v=2 は首と腕が落ちた（落ちた日に打ち壊された）。
 */
export function colossus(v: number): VoxelModel {
  const m = new VoxelModel(24, 24, 104);
  const S = 2301 + v;
  const cx = 11.5, cy = 11.5;
  // 台座：段の根石、銘の帯（暗い溝）、蛇腹。
  m.box(0, 0, 0, 23, 23, 1, (x, y, z) => pale(x + y, z, S, x, y, 1));
  m.box(2, 2, 2, 21, 21, 13, (x, y, z) => (z === 9 && (x === 2 || x === 21 || y === 2 || y === 21) && (x + y) % 3 ? jit(pick(C.paleDark, x, y, S), x, y, z, 0.05) : pale(x + y, z, S + 1, x, y, 0.6)));
  m.box(1, 1, 14, 22, 22, 15, (x, y, z) => paleTop(x, y, z, S + 2));
  // 衣：裾が広く、胸へ細る。襞は向きで明暗を付け、肩から雨の筋が下りる。
  const robe = (x: number, y: number, z: number) => {
    const a = Math.atan2(y - cy, x - cx), fold = Math.sin(a * 9 + z * 0.04);
    let c = pick(C.pale, Math.floor(a * 3), z >> 2, S + 3);
    c = shade(c, 0.88 + fold * 0.13); // 襞の溝を深く
    if (vn(x, y, z * 0.3, 2.2, S + 4) > 0.68) c = shade(c, 0.78); // 雨の筋
    if (z < 22 && vn(x, y, z, 3, S + 5) > 0.7) c = mix(c, C.moss[1], 0.4);
    return jit(c, x, y, z, 0.04); // 彫った一枚の石（石積みの目地を描く素材を付けない）
  };
  const broken = v === 2;
  // 衣の形：人の背丈の割り（頭は全身の八分の一ほど）。裾は少し広がり、脚の上は真っすぐ、帯で締め、胸から肩へ張る。
  // 肩幅を裾より広くして、瓶や塔ではなく人の肩に見せる。z ごとの横（rx）と奥（ry）の半径。
  const prof = (z: number): [number, number] => {
    if (z < 22) return [7.8 - (z - 16) * 0.13, 6 - (z - 16) * 0.1];
    if (z < 50) return [7 - (z - 22) * 0.03, 5.4 - (z - 22) * 0.02];
    if (z < 64) return [6.2 + (z - 50) * 0.19, 4.8 + (z - 50) * 0.03];
    return [8.9 - (z - 64) * 0.55, 5.2 - (z - 64) * 0.25];
  };
  const robeTop = broken ? 64 : 68;
  for (let z = 16; z <= robeTop; z++) {
    if (broken && z > 58 && hh(z, 0, 0, S) < (z - 58) / 7) continue;
    const [rx, ry] = prof(z);
    m.ell(cx, cy, z, rx, ry, 0.6, robe);
  }
  // 片膝を前へ：重心を片足に掛けた立ち姿で、衣の前に膝の膨らみが出る。
  m.ell(cx + 2.4, cy + 4.2, 36, 2.6, 1.6, 6, robe);
  // 裾から覗く両足。
  for (const sd of [-1, 1]) m.box(cx + sd * 2.5 - 1, cy + 6, 16, cx + sd * 2.5 + 1, cy + 8, 17, (x, y, z) => pale(x + y, z, S + 9, x, y, 0.3));
  // 帯（縄の結び目が前に垂れる）。
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const [rx, ry] = prof(50);
    m.put(cx + Math.cos(a) * (rx + 0.4), cy + Math.sin(a) * (ry + 0.4), 50, jit(C.paleDark[0], Math.round(a * 9), 0, 50, 0.05));
  }
  m.box(cx - 0.5, cy + 6, 41, cx + 0.5, cy + 6, 49, C.paleDark[0]);
  // 背の外套：肩から裾まで真っすぐ垂れ、前の細い衣と横の影の形を分ける。
  for (let z = 20; z <= (broken ? 60 : 65); z++)
    for (let y = Math.floor(cy - 6.2); y <= cy - 1; y++)
      for (let x = Math.floor(cx - 8.6); x <= Math.ceil(cx + 8.6); x++) {
        const dx = (x - cx) / (7.2 + (z - 20) * 0.03), dy = (y - cy + 1.2) / 5;
        if (dx * dx + dy * dy <= 1 && dx * dx + dy * dy > 0.55) m.put(x, y, z, robe(x, y, z));
      }
  // 裾の縁取りの金（剥げかけ）
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const x = cx + Math.cos(a) * 7.6, y = cy + Math.sin(a) * 5.8;
    m.put(x, y, 16, peeledGold(Math.round(x), Math.round(y), 16, S));
    m.put(x, y, 17, peeledGold(Math.round(x), Math.round(y), 17, S + 1));
  }
  if (!broken) {
    // 頭巾：肩に落ちる襟（カウル）の上に丸い頭。頂は丸く、後ろへ少し垂れる。前は深く開いて顔が陰になる。
    m.ell(cx, cy, 69, 5.6, 4.8, 2, robe);
    m.ell(cx, cy + 0.3, 75.5, 4.2, 4.4, 5.5, robe);
    m.ell(cx, cy - 2, 79, 2.4, 2.2, 2.4, robe);
    m.box(cx - 1.5, cy + 2, 72, cx + 1.5, cy + 5, 77, (x, y, z) => (y >= cy + 3 ? (y === cy + 3 ? 0x1a1816 : 0) : robe(x, y, z)));
  } else {
    // 落ちた首が台座の上に転がり、肩の折れ口は荒れたまま。
    m.ell(4, 19, 18.5, 3.4, 3.2, 3, robe);
    rubble(m, 19, 5, 3, 3, 2, S + 6, 0);
  }
  // 腕：太い袖で、手首の所で袖口が広がる。
  const arm = (sh: [number, number, number], el: [number, number, number], hd: [number, number, number]) => {
    m.beam(sh, el, 2.3, robe);
    m.beam(el, hd, 2, robe);
    m.ell(hd[0], hd[1], hd[2], 2.6, 2.6, 1.8, robe);
  };
  if (v === 0) {
    // 剣：切っ先を台座に突き、胸の前で柄に両手を重ねる。
    const sy = cy + 7.5;
    m.box(cx - 0.5, sy, 16, cx + 0.5, sy, 54, (x, y, z) => jit(shade(pick(C.paleDark, x, z >> 3, S), z < 20 ? 0.85 : 1), x, y, z, 0.03));
    m.box(cx - 5, sy - 1, 55, cx + 5, sy, 56, (x, y, z) => peeledGold(x, y, z, S + 7));
    m.box(cx - 0.5, sy, 57, cx + 0.5, sy, 61, C.paleDark[1]);
    for (const sd of [-1, 1]) arm([cx + sd * 8.2, cy, 64], [cx + sd * 8.6, cy + 2, 52], [cx + sd * 1.8, sy - 0.5, 59]);
    m.ell(cx, sy - 0.5, 60, 2.6, 1.6, 2, robe); // 重ねた両手
  } else if (v === 1) {
    // 両腕を掲げ、頭の上に光輪を持ち上げる。
    for (const sd of [-1, 1]) arm([cx + sd * 8.2, cy, 65], [cx + sd * 9.4, cy + 0.5, 76], [cx + sd * 6.8, cy + 1, 87]);
    for (let a = 0; a < Math.PI * 2; a += 0.03) {
      const x = cx + Math.cos(a) * 8, z = 94 + Math.sin(a) * 8;
      for (const dy of [0, 1]) m.put(x, cy + dy, z, peeledGold(Math.round(x), cy + dy, Math.round(z), S + 8));
    }
  } else {
    // 残った片腕は肘で折れている。
    m.beam([cx - 8.2, cy, 60], [cx - 8.6, cy + 2, 52], 2.3, robe);
  }
  return m;
}

/** 柱廊の一区画：白い円柱を三本並べ、上に梁を渡す。長さは x。v=1 は柱が一本倒れ、梁が落ちた。 */
export function colonnade(v: number): VoxelModel {
  const m = new VoxelModel(24, 10, 36);
  const S = 2401 + v;
  m.box(0, 1, 0, 23, 8, 1, (x, y, z) => (z === 1 ? paleTop(x, y, z, S) : pale(x + y, z, S, x, y, 0.8)));
  for (const x of [4, 12, 20]) {
    const fallen = v === 1 && x === 20;
    const top = fallen ? 7 : 29;
    const drums = [4];
    while (drums[drums.length - 1] < top - 4) drums.push(drums[drums.length - 1] + 5 + Math.floor(hh(x, drums.length, 5, S) * 4));
    m.cyl(x, 4.5, 2, 3, 2.6, (xx, y, z) => paleTop(xx, y, z, S + 1));
    m.cyl(x, 4.5, 4, top, 1.9, (xx, y, z) => {
      const a = Math.atan2(y - 4.5, xx - x);
      // 円柱は鼓石を積む。鼓の高さは石ごとに違い、継ぎ目の高さは柱ごとにずれる（定規で揃えた帯にしない）。
      const drum = drums.filter((d) => d <= z).length;
      const c = shade(pick(C.pale, drum, x, S + 2), Math.round(a * 4) % 2 ? 0.92 : 1); // 縦溝
      return jit(drums.indexOf(z) > 0 ? shade(c, 0.86) : c, xx, y, z, 0.04); // 根もとの石は台座に据わるので継ぎ目を見せない
    });
    if (!fallen) m.box(x - 2, 2, 28, x + 2, 7, 30, (xx, y, z) => paleTop(xx, y, z, S + 4));
  }
  const a1 = v === 1 ? 14 : 23;
  m.box(0, 2, 31, a1, 7, 33, (x, y, z) => pale(x, z, S + 5, x, y, 0.1, 0.18));
  m.box(0, 1, 34, a1, 8, 34, (x, y, z) => paleTop(x, y, z, S + 6));
  if (v === 1) {
    // 倒れた柱の胴と、落ちた梁。
    m.beam([16, 9, 1], [23, 9, 2], 1.6, (x, y, z) => paleTop(x, y, z, S + 7));
    rubble(m, 19, 4, 4, 3, 3, S + 8, 0);
  }
  return m;
}

/** 小礼拝堂：細く高い石の堂。急な屋根の妻の上に鐘を吊る小さな鐘楼。v=1 は屋根が焼け落ちた姿。 */
export function oratory(v: number): VoxelModel {
  const m = new VoxelModel(26, 40, 62);
  const S = 1501 + v;
  const x0 = 4, x1 = 21, y0 = 4, y1 = 34, wH = 26;
  m.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 0, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true, pale: true }));
  walls(m, x0, y0, x1, y1, 1, wH, (u, z, _l, _f, x, y) => (v === 1 ? sootStone(u, z, S, x, y, wH) : masonry(u, z, S, x, y, { moss: 0.5, soot: 0.12, pale: true })));
  for (const y of [y0 + 1, y0 + 9, y0 + 17, y0 + 25, y1 - 1])
    for (const [x, d] of [[x0 - 1, -1], [x1 + 1, 1]] as const) m.box(x, y, 1, x + d, y, 14 - (d < 0 ? 0 : 1), (xx, yy, z) => masonry(yy, z, S + 1, xx, yy, { moss: 0.8, pale: true }));
  for (const y of [y0 + 5, y0 + 13, y0 + 21]) {
    lancet(m, 'w', x0, y, 7, 12, S + y, false);
    lancet(m, 'e', x1, y, 7, 12, S + y + 1, false);
  }
  doorAt(m, 's', 11, y1, 1, 4, 9, { frame: C.pale[0], arch: true, step: C.paleDark[0] });
  lancet(m, 's', 12, y1, 13, 9, S + 7, false);
  if (v === 0) {
    const rs: RoofSpec = { x0: x0 - 1, y0: y0, x1: x1 + 1, y1: y1, z0: wH, axis: 'y', slope: 1.9, color: roofColor('slate', S, 0) };
    const ri = roof(m, rs);
    // 南の妻の上の鐘楼（下で建てる）から伝う雨。
    slateWear(m, rs, ri, S, { x0: 10, y0: y1 - 2, x1: 15, y1 });
    gables(m, rs, ri, x0, y0, x1, y1, wH + 1, (u, z, x, y) => masonry(u, z, S, x, y, { moss: 0.2, soot: 0.1, pale: true }));
    // 南の妻の上の鐘楼
    const bz = ri.top(12, y1) + 1;
    m.box(10, y1 - 2, bz - 6, 15, y1, bz + 7, (x, y, z) => ((x === 10 || x === 15) || z <= bz - 5 || z >= bz + 6 ? masonry(x + y, z, S + 2, x, y, { moss: 0.3, pale: true }) : 0));
    m.box(12, y1 - 1, bz, 13, y1 - 1, bz + 3, C.bronze);
    m.box(12, y1 - 1, bz + 8, 13, y1 - 1, bz + 12, C.ironDark);
  } else {
    // 焼け落ちた屋根：妻の三角だけが立ち、中は灰と梁。
    const rs: RoofSpec = { x0: x0 - 1, y0: y0, x1: x1 + 1, y1: y1, z0: wH, axis: 'y', slope: 1.9, color: () => 0 };
    const ri = roof(m, rs);
    gables(m, rs, ri, x0, y0, x1, y1, wH + 1, (u, z, x, y) => sootStone(u, z, S, x, y, wH + 10));
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) for (let z = wH + 1; z < m.h; z++) m.put(x, y, z, 0);
    charBeam(m, [x0 + 1, y0 + 8, wH], [x1 - 1, y0 + 14, 2], 0.6);
    charBeam(m, [x1 - 2, y0 + 18, wH - 2], [x0 + 2, y0 + 24, 1], 0.6);
    rubble(m, 12, 20, 6, 9, 3, S, 0.7);
  }
  mossTops(m, 0.1, S + 3);
  return m;
}

/** 鐘楼：聖域の角に独り立つ高い四角の塔。上の階は四面に開口、鐘を吊り、細い尖塔を戴く。 */
export function belltower(): VoxelModel {
  const m = new VoxelModel(20, 20, 128);
  const S = 1601;
  const x0 = 2, x1 = 17, H = 80;
  m.box(x0 - 1, x0 - 1, 0, x1 + 1, x1 + 1, 3, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true, pale: true }));
  walls(m, x0, x0, x1, x1, 4, H, (u, z, len, _f, x, y) => {
    if (u === 0 || u === len) return jit(pick(Math.floor(z / 2) % 2 ? C.pale : C.stone, z >> 1, u, S), x, y, z, 0.04);
    return masonry(u, z, S, x, y, { moss: 0.5, soot: 0.14, pale: true });
  });
  for (const z of [24, 48, H - 16]) walls(m, x0 - 1, x0 - 1, x1 + 1, x1 + 1, z, z, (u, zz, _l, _f, x, y) => jit(C.pale[1], x, y, zz + u, 0.05));
  for (const face of ['s', 'e', 'w', 'n'] as Face[]) {
    const along = face === 's' || face === 'n';
    const fx = face === 'e' ? x1 : face === 'w' ? x0 : 0, fy = face === 's' ? x1 : face === 'n' ? x0 : 0;
    for (const o of [4, 10]) windowAt(m, face, along ? x0 + o : fx, along ? fy : x0 + o + 1, H - 13, { w: 3, h: 10, glass: () => 0x1a1816, frame: C.pale[0], sill: C.pale[1], lit: false, arch: true });
    windowAt(m, face, along ? x0 + 7 : fx, along ? fy : x0 + 8, 30, { w: 2, h: 6, glass: () => 0x1a1816, frame: C.pale[0], lit: false, arch: true });
  }
  m.box(8, 8, H - 12, 11, 11, H - 6, C.bronze);
  m.box(9, 9, H - 13, 10, 10, H - 13, C.bronze);
  for (const [x, y] of [[x0, x0], [x1, x0], [x0, x1], [x1, x1]]) m.box(x, y, H + 1, x, y, H + 6, (xx, yy, z) => (z === H + 6 ? C.pale[2] : jit(C.pale[2], xx, yy, z)));
  spire(m, x0 + 1, x0 + 1, x1 - 1, x1 - 1, H + 1, 4.4, S);
  doorAt(m, 's', 8, x1, 4, 3, 7, { frame: C.pale[0], arch: true });
  mossTops(m, 0.1, S + 3);
  return m;
}

/** 聖人の像：高い台座に立つ衣の像。v=0 は祈る手、v=1 は剣を立てた像、v=2 は首と腕の落ちた像。 */
export function saint(v: number): VoxelModel {
  const m = new VoxelModel(12, 12, 40);
  const S = 1701 + v;
  const st = (x: number, y: number, z: number) => jit(mix(pick(C.stoneLight, x, z, S), C.moss[1], vn(x, y, z, 3, S) > 0.75 ? 0.4 : 0), x, y, z, 0.05);
  m.box(2, 2, 0, 9, 9, 1, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true }));
  m.box(3, 3, 2, 8, 8, 13, (x, y, z) => masonry(x + y, z, S + 1, x, y, { moss: 0.6 }));
  m.box(2, 2, 14, 9, 9, 14, C.stoneLight[1]);
  // 衣（裾が広い）
  for (let z = 15; z <= 30; z++) {
    const r = z < 20 ? 2.6 : z < 27 ? 2.1 : 1.8;
    m.ell(5.5, 5.5, z, r, r * 0.8, 0.5, st);
  }
  const headless = v === 2;
  if (!headless) {
    m.ell(5.5, 5.5, 32.5, 1.4, 1.4, 1.6, st);
    m.box(4, 4, 33, 7, 7, 34, (x, y, z) => (z === 34 || x === 4 || x === 7 ? jit(C.stoneLight[0], x, y, z, 0.05) : 0)); // 頭巾
  }
  if (v === 0) m.box(5, 8, 25, 6, 8, 28, st); // 胸の前で合わせた手
  if (v === 1) {
    m.box(5, 8, 15, 6, 8, 29, C.iron);
    m.box(4, 8, 25, 7, 8, 25, C.iron);
    m.box(4, 7, 27, 7, 8, 28, st);
  }
  if (headless) {
    // 落ちた首と腕が台座の脇に転がる。
    m.ell(10, 2, 1.5, 1.3, 1.3, 1.3, st);
    m.box(0, 9, 0, 3, 10, 0, st);
  }
  // 足元の蝋燭の跡（溶けて流れた蝋）
  for (const [x, y] of [[3, 10], [8, 10], [10, 6]]) { m.put(x, y, 0, 0x8a8270); m.put(x, y, 1, v === 2 ? 0x5a554a : 0x9a9280); }
  // 巡礼が上げた蝋燭の灯（打ち壊された像には上げない。夜に灯るかは聖都のレイアウトが決める）。
  if (v !== 2) { m.put(5, 10, 0, 0x8a8270); m.put(5, 10, 1, 0x9a9280); for (const x of [3, 5, 8]) m.put(x, 10, 2, C.emberHot); }
  m.light(5, 10, 2, 24); // 真ん中の蝋燭の火（夜の灯りの所。light.ts）
  return m;
}

/** 納骨堂：低く重い白い石の堂（聖域の台の上）。壁の外の壁龕に頭骨を並べ、鉄の扉を閉ざす。屋根の上に小さな円蓋。 */
export function ossuary(): VoxelModel {
  const m = new VoxelModel(34, 28, 44);
  const S = 1801;
  const x0 = 2, x1 = 31, y0 = 3, y1 = 24, wH = 18;
  m.box(x0 - 1, y0 - 1, 0, x1 + 1, y1 + 1, 1, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true, pale: true }));
  walls(m, x0, y0, x1, y1, 2, wH, (u, z, _l, _f, x, y) => masonry(u, z, S, x, y, { moss: 0.7, soot: 0.2, dark: true, pale: true }));
  // 壁龕と頭骨（南と東西）
  const skull = (x: number, y: number, z: number) => { m.put(x, y, z, C.bone); m.put(x, y, z + 1, shade(C.bone, 1.08)); };
  for (let x = x0 + 2; x < x1 - 1; x += 3)
    for (const z of [5, 9, 13]) {
      if (x > 13 && x < 20 && z < 13) continue; // 扉
      m.put(x, y1, z, 0x1a1816); m.put(x, y1, z + 1, 0x1a1816);
      if (hh(x, z, 1, S) < 0.8) skull(x, y1 + 1, z);
    }
  for (let y = y0 + 3; y < y1 - 1; y += 3)
    for (const z of [6, 11]) for (const x of [x0 - 1, x1 + 1]) if (hh(y, z, x, S) < 0.7) skull(x, y, z);
  // 鉄の扉と、上の髑髏の浮き彫り
  for (let x = 14; x <= 19; x++) for (let z = 2; z <= 12; z++) m.put(x, y1, z, (x + z) % 3 === 0 ? C.ironDark : C.iron);
  for (let x = 13; x <= 20; x++) m.put(x, y1, 13, C.pale[0]);
  skull(16, y1 + 1, 15); skull(17, y1 + 1, 15);
  // 低い寄棟の屋根と円蓋
  const rs: RoofSpec = { x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1, z0: wH, axis: 'x', slope: 0.9, hip: 0.9, color: roofColor('slate', S, 0) };
  const ri = roof(m, rs);
  const dz = ri.top(16, 13);
  // 真ん中の円蓋（下で載せる）から伝う雨。
  slateWear(m, rs, ri, S, { x0: 12, y0: 9, x1: 21, y1: 18 });
  for (let z = 0; z <= 8; z++) {
    const r = Math.sqrt(Math.max(0, 1 - (z / 8.5) ** 2)) * 5;
    m.cyl(16.5, 13.5, dz + z, dz + z, r, (x, y, zz) => jit(pick(C.slate, x, zz, S), x, y, zz, 0.05));
  }
  m.box(16, 13, dz + 9, 17, 14, dz + 13, C.ironDark);
  mossTops(m, 0.15, S + 3);
  return m;
}

/** 地下墓所の入口：低い白い石の囲いの中に、闇へ下りる石段。前に格子の門。 */
export function cryptGate(): VoxelModel {
  const m = new VoxelModel(24, 30, 26);
  const S = 1901;
  m.box(1, 1, 0, 22, 28, 1, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true, pale: true }));
  // 下りる石段（北へ下る。奥ほど暗く）
  for (let y = 6; y <= 26; y++)
    for (let x = 8; x <= 15; x++) {
      const k = (y - 6) / 20;
      m.put(x, y, 1, shade(pick(C.paleDark, x, y >> 1, S), 1 - (1 - k) * 0.85));
      if (y < 12) m.put(x, y, 0, 0x0e0d0c);
    }
  // 囲いの壁（入口の両脇と奥）
  m.box(5, 4, 2, 7, 27, 7, (x, y, z) => masonry(y, z, S, x, y, { moss: 0.8, pale: true }));
  m.box(16, 4, 2, 18, 27, 7, (x, y, z) => masonry(y, z, S, x, y, { moss: 0.8, pale: true }));
  m.box(5, 2, 2, 18, 5, 16, (x, y, z) => masonry(x, z, S + 1, x, y, { moss: 0.5, dark: true, pale: true }));
  // 奥の入口のアーチ（暗い口）
  for (let x = 8; x <= 15; x++) for (let z = 2; z <= 11; z++) {
    const dx = (x - 11.5) / 4;
    if (z < 8 + Math.sqrt(Math.max(0, 1 - dx * dx)) * 3) { m.put(x, 5, z, 0x0c0b0a); m.put(x, 4, z, 0x0c0b0a); }
  }
  // 上の破風と石の十字
  for (let x = 5; x <= 18; x++) for (let z = 17; z <= 17 + Math.min(x - 5, 18 - x) * 0.7; z++) m.put(x, 3, z, masonry(x, z, S + 1, x, 3, { moss: 0.3, pale: true }));
  m.box(11, 3, 22, 12, 3, 25, C.pale[2]);
  m.box(10, 3, 24, 13, 3, 24, C.pale[2]);
  // 手前の鉄格子の門（半ば開いて）
  for (let x = 8; x <= 15; x++) for (let z = 2; z <= 9; z++) if (x % 2 === 0 || z === 9) m.put(x - (x > 11 ? 0 : 0), 27, z, x > 11 ? 0 : C.iron);
  for (let y = 22; y <= 27; y++) for (let z = 2; z <= 9; z++) if (y % 2 === 0 || z === 9) m.put(15, y, z, C.iron);
  // 手向けの蝋燭
  for (const [x, y] of [[6, 28], [17, 28], [19, 26]]) { m.put(x, y, 2, 0x9a9280); m.put(x, y, 3, C.emberHot); }
  mossTops(m, 0.2, S + 3);
  return m;
}

/** 墓の型の数：0〜3 は人の墓（灰色の石）、4〜7 は聖者の棺（白い石と金。聖域の台の上）。 */
export const TOMB_VARIANTS = 8;

/**
 * 都の墓。v<4 は人の墓：切石の墓所に、石棺・高い石の十字・小さな尖塔の墓標と鉄の柵。v で並びが違う。
 * v>=4 は聖者の棺：段の台座に白い石棺を据え、蓋に横たわる聖者の像を彫る。縁は剥げかけた金、足もとに溶けた蝋燭。
 */
export function tomb(v: number): VoxelModel {
  if (v >= 4) return saintTomb(v - 4);
  const m = new VoxelModel(18, 18, 22);
  const S = 2001 + v * 7;
  m.box(1, 1, 0, 16, 16, 0, (x, y, z) => jit(pick(C.stoneDark, x >> 1, y >> 1, S), x, y, z, 0.07));
  // 鉄の柵（ところどころ倒れて欠ける）
  for (let i = 1; i <= 16; i++)
    for (const [x, y] of [[i, 1], [i, 16], [1, i], [16, i]]) {
      if (hh(x, y, 0, S) < 0.18) continue;
      if (i % 2 === 0) for (let z = 1; z <= 4; z++) m.put(x, y, z, z === 4 ? C.ironDark : C.iron);
      else m.put(x, y, 3, C.iron);
    }
  const stone = (x: number, y: number, z: number) => jit(mix(pick(C.stoneLight, x, z, S), C.moss[0], vn(x, y, z, 3, S) > 0.7 ? 0.45 : 0), x, y, z, 0.05);
  const kinds = [[0, 1, 2], [1, 0, 0], [2, 1, 1], [0, 2, 0]][v % 4];
  kinds.forEach((k, i) => {
    const cx = 3 + i * 5, cy = 3 + (i % 2) * 2;
    if (k === 0) { // 石棺
      m.box(cx - 1, cy, 1, cx + 2, cy + 8, 3, stone);
      m.box(cx - 2, cy - 1, 4, cx + 3, cy + 9, 4, stone);
    } else if (k === 1) { // 高い十字
      m.box(cx, cy + 6, 1, cx + 1, cy + 7, 12, stone);
      m.box(cx - 2, cy + 6, 9, cx + 3, cy + 7, 10, stone);
      m.box(cx - 1, cy + 5, 1, cx + 2, cy + 8, 2, stone);
    } else { // 尖塔の墓標
      m.box(cx - 1, cy + 4, 1, cx + 2, cy + 7, 7, stone);
      for (let z = 8; z <= 15; z++) { const r = Math.max(0, 1.6 - (z - 8) * 0.22); m.box(Math.round(cx + 0.5 - r), Math.round(cy + 5.5 - r), z, Math.round(cx + 0.5 + r), Math.round(cy + 5.5 + r), z, stone); }
    }
  });
  mossTops(m, 0.25, S + 3);
  return m;
}

function saintTomb(k: number): VoxelModel {
  const m = new VoxelModel(18, 18, 22);
  const S = 2051 + k * 5;
  // 二段の台座
  m.box(1, 1, 0, 16, 16, 0, (x, y, z) => paleTop(x, y, z, S));
  m.box(3, 2, 1, 14, 15, 2, (x, y, z) => pale(x + y, z, S + 1, x, y, 0.6, 0.1));
  // 石棺（南北に長い。k で向きの揺れと像の形を変える）
  const x0 = 5, x1 = 12, y0 = 3, y1 = 14;
  m.box(x0, y0, 3, x1, y1, 7, (x, y, z) => (z === 5 && (x === x0 || x === x1 || y === y0 || y === y1) ? peeledGold(x, y, z, S + 2) : pale(x + y, z, S + 3, x, y, 0.3, 0.15)));
  m.box(x0 - 1, y0 - 1, 8, x1 + 1, y1 + 1, 8, (x, y, z) => (x === x0 - 1 || x === x1 + 1 || y === y0 - 1 || y === y1 + 1 ? peeledGold(x, y, z, S + 4) : paleTop(x, y, z, S + 4)));
  // 蓋に横たわる聖者（頭は北。胸の上で手を組む・剣を抱く）
  const fig = (x: number, y: number, z: number) => jit(shade(pick(C.pale, x, y, S + 5), 0.95), x, y, z, 0.04);
  m.ell(8.5, 5.5, 10, 1.6, 1.6, 1.4, fig); // 頭
  m.box(7, 7, 9, 10, 12, 10, fig); // 体
  m.box(8, 13, 9, 9, 14, 10, fig); // 足
  if (k % 2) m.box(8, 7, 11, 9, 13, 11, (x, y, z) => peeledGold(x, y, z, S + 6)); // 抱いた剣
  else m.box(8, 9, 11, 9, 10, 11, fig); // 組んだ手
  // 足もとの溶けた蝋燭と、手向けの花の枯れ跡
  for (const [x, y] of [[3, 15], [14, 15], [14, 3]]) { m.put(x, y, 3, 0x9a9280); m.put(x, y, 4, 0x8a8270); }
  if (k >= 2) m.put(10, 15, 3, 0x4a3a30);
  mossTops(m, 0.1, S + 7);
  return m;
}

/** 通りを塞ぐ守りの跡：倒した荷車と樽・木箱、尖らせた杭。x に長い（通りを横切る）。v で形が違う。 */
export function barricade(v: number): VoxelModel {
  const m = new VoxelModel(22, 12, 14);
  const S = 2101 + v;
  // 倒した荷車（横倒しの床板と車輪）
  m.box(3 + v * 2, 4, 1, 12 + v * 2, 5, 7, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.cyl(7 + v * 2, 6.5, 1, 1, 2.6, (x, y, z) => woodC(x, y, z));
  // 木箱と樽
  m.box(14, 3, 0, 17, 6, 3, (x, y, z) => woodC(x, y, z));
  m.cyl(19, 5, 0, 4, 1.8, (x, y, z) => (z % 3 === 1 ? C.ironDark : woodC(x, y, z)));
  if (v === 1) m.box(1, 3, 0, 4, 6, 2, (x, y, z) => woodC(x, y, z, C.woodGrey));
  // 外（+y）へ向けた尖らせた杭
  for (let x = 1; x <= 20; x += 3) m.beam([x, 6, 0], [x + 0.5, 11, 5], 0.4, (xx, yy, z) => (z > 4 ? 0x6a5a48 : woodC(xx, yy, z)));
  // 焦げ跡と、守った者の矢
  for (let i = 0; i < 6; i++) m.put(2 + Math.round(hh(i, 1, 0, S) * 17), 7, 2 + Math.round(hh(i, 2, 0, S) * 4), 0x2a2420);
  return m;
}

/** 吊り檻：太い柱から腕を出し、鉄の檻を吊る。中に骨。 */
export function gibbet(): VoxelModel {
  const m = new VoxelModel(16, 12, 48);
  const S = 2201;
  m.box(2, 4, 0, 5, 7, 1, (x, y, z) => masonry(x + y, z, S, x, y, { moss: 1, dark: true }));
  m.box(3, 5, 2, 4, 6, 40, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.box(3, 5, 40, 13, 6, 41, (x, y, z) => woodC(x, y, z, C.woodGrey));
  m.beam([4, 5.5, 34], [9, 5.5, 40], 0.4, (x, y, z) => woodC(Math.round(x), Math.round(y), Math.round(z), C.woodGrey));
  m.box(11, 5, 32, 11, 6, 39, C.ironDark); // 鎖
  for (let z = 18; z <= 31; z++)
    for (let y = 3; y <= 8; y++)
      for (let x = 8; x <= 14; x++) {
        const edge = x === 8 || x === 14 || y === 3 || y === 8;
        if (!edge && z !== 18 && z !== 31) continue;
        if (edge && z !== 18 && z !== 31 && z % 4 !== 2 && (x + y) % 2 === 1) continue;
        m.put(x, y, z, z === 31 || z === 18 ? C.ironDark : C.iron);
      }
  for (const [x, y, z] of [[11, 5, 19], [10, 6, 19], [12, 5, 20], [11, 6, 22]]) m.put(x, y, z, C.bone);
  m.put(11, 5, 23, shade(C.bone, 1.1));
  return m;
}

// ---------------------------------------------------------------------------
// 下の町（人の町）の祈りと恐れの印：辻の祠・火刑台
// ---------------------------------------------------------------------------

/**
 * 辻の祠：通りの交わる所に人が建てた小さな祈りの場。灰色の石と木で、神の都の白い石とは違う。
 * v0 は石の柱の上に小さな切妻の龕と聖者、v1 は木の小屋根の下に粗い聖者の像、v2 は焼けて倒れた祠。
 * 足もとに溶けた蝋燭と手向けの物（今も誰かが灯す）。
 */
export function wayShrine(v: number): VoxelModel {
  const m = new VoxelModel(12, 12, 32);
  const S = 2301 + v * 7;
  const st = (x: number, y: number, z: number) => masonry(x + y, z, S, x, y, { moss: 0.8, soot: 0.2 });
  const fig = (x: number, y: number, z: number) => jit(pick(C.stoneLight, x, z, S + 1), x, y, z, 0.05);
  m.box(2, 2, 0, 9, 9, 0, (x, y, z) => masonry(x + y, z, S + 2, x, y, { moss: 1, dark: true }));
  if (v === 2) {
    // 倒れた柱と、割れた龕。蝋燭は消えたまま。
    m.box(3, 3, 1, 8, 8, 2, (x, y, z) => mix(st(x, y, z), pick(C.char, x, y, z), 0.5));
    m.beam([5, 6, 3], [11, 1, 1.5], 1.2, (x, y, z) => mix(st(Math.round(x), Math.round(y), Math.round(z)), pick(C.char, x, y, 0), 0.6));
    m.ell(2, 10, 1.5, 1.4, 1.2, 1.2, fig);
    for (const [x, y] of [[9, 9], [1, 6]]) m.put(x, y, 1, 0x5a554a);
    return m;
  }
  const candles = (z: number, pts: number[][]) => {
    for (const [x, y] of pts) { m.put(x, y, z, 0x9a9280); m.put(x, y, z + 1, C.emberHot); }
    m.light(5, 10, z + 1, 24); // 真ん中の蝋燭の火（夜の灯りの所。light.ts）
  };
  if (v === 0) {
    m.box(4, 4, 1, 7, 7, 12, st); // 柱
    m.box(2, 2, 13, 9, 9, 14, st); // 龕の台
    // 龕：南に大きく口を開け、奥を暗くして、色の淡い聖者を立てる（遠くからも祠と分かる）。
    m.box(2, 2, 15, 9, 9, 24, (x, y, z) => (y >= 4 && x >= 3 && x <= 8 && z <= 22 ? 0 : st(x, y, z)));
    m.box(3, 3, 15, 8, 3, 22, C.stoneDark[2]);
    const lightFig = (x: number, y: number, z: number) => jit(pick(C.pale, x, z, S + 1), x, y, z, 0.04);
    m.ell(5.5, 5.5, 18, 1.3, 1.1, 2.8, lightFig);
    m.ell(5.5, 5.5, 21.3, 0.9, 0.9, 0.9, lightFig);
    for (let z = 25; z <= 28; z++) m.box(1 + (z - 25), 1, z, 10 - (z - 25), 10, z, (x, y, zz) => jit(pick(C.slate, x, y, zz), x, y, zz, 0.05)); // 石の切妻
    m.box(5, 5, 29, 6, 6, 31, C.ironDark); // 鉄の十字
    m.box(4, 5, 30, 7, 6, 30, C.ironDark);
    candles(1, [[3, 9], [8, 9], [5, 10]]);
  } else {
    // 木の小屋根：二本の柱と、粗い石の台に載る像。
    m.box(3, 4, 1, 8, 7, 6, st);
    m.box(2, 3, 7, 9, 8, 7, (x, y, z) => woodC(x, y, z, C.woodGrey));
    m.ell(5.5, 5.5, 10, 1.4, 1.2, 3, fig);
    m.ell(5.5, 5.5, 14, 1, 1, 1, fig);
    for (const x of [2, 9]) m.box(x, 3, 8, x, 3, 17, (xx, y, z) => woodC(xx, y, z, C.woodGrey));
    for (let z = 18; z <= 21; z++) {
      const k = z - 18;
      m.box(1 + k, 1, z, 10 - k, 9, z, (x, y, zz) => (x === 1 + k || x === 10 - k ? woodC(x, y, zz) : jit(pick(C.shingle, x, y, zz), x, y, zz, 0.06)));
    }
    m.box(4, 8, 2, 5, 8, 3, 0x4a3a30); // 手向けの枯れた花
    candles(8, [[3, 8], [8, 8]]);
  }
  mossTops(m, 0.12, S + 9);
  return m;
}

/**
 * 火刑台：感染した者・魔女とされた者を焼いた所。人の町の裁きの印。
 * v0 は焼け跡（黒い杭に鎖、灰の輪、骨）、v1 は組みかけて焼かずに残った薪の山（落ちた日に間に合わなかった）。
 */
export function pyre(v: number): VoxelModel {
  const m = new VoxelModel(20, 20, 36);
  const S = 2401 + v * 7;
  const cx = 9.5, cy = 9.5;
  // 石の低い台
  for (let y = 1; y <= 18; y++)
    for (let x = 1; x <= 18; x++) {
      const r = Math.hypot(x - cx, y - cy);
      if (r > 8.6) continue;
      m.put(x, y, 0, r > 7.6 ? masonry(Math.round(Math.atan2(y - cy, x - cx) * 8), 0, S, x, y, { moss: 0.6, dark: true }) : jit(pick(v === 0 ? C.ash : C.soil, x, y, 0), x, y, 0, 0.06));
    }
  const post = (x: number, y: number, z: number) => (v === 0 ? jit(pick(C.char, x, y, z), x, y, z, 0.05) : woodC(x, y, z, C.woodGrey));
  m.box(9, 9, 1, 10, 10, 32, post); // 杭
  m.box(7, 9, 26, 12, 10, 26, post); // 腕の横木
  // 鎖
  for (let z = 14; z <= 22; z += 2) m.put(9 + ((z >> 1) % 2), 11, z, (z >> 1) % 2 ? C.ironDark : C.rust);
  if (v === 0) {
    // 焼け残りの太い薪と、灰に沈んだ骨。燠がまだ少し赤い。
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + hh(i, 1, 0, S) * 0.4, r0 = 2, r1 = 5 + hh(i, 2, 0, S) * 2.5;
      m.beam([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, 1.5 + hh(i, 3, 0, S) * 2], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, 1], 0.7, (x, y, z) => jit(pick(C.char, x, y, z), x, y, z, 0.06));
    }
    for (const [x, y, z] of [[11, 12, 1], [12, 12, 1], [7, 11, 1], [8, 7, 2]]) m.put(x, y, z, C.bone);
    m.ell(12.5, 7.5, 1.5, 1, 1, 0.9, () => shade(C.bone, 1.05)); // 頭骨
    for (const [x, y] of [[8, 12], [11, 8], [6, 9]]) m.put(x, y, 1, C.emberHot);
    m.light(cx, cy, 3, 26);
  } else {
    // 薪の束を杭に立てかけて円錐に積む。
    for (let z = 1; z <= 11; z++) {
      const r = 7 - z * 0.5;
      for (let y = 0; y < 20; y++)
        for (let x = 0; x < 20; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d > r || d < r - 2.2) continue;
          m.put(x, y, z, (Math.round(Math.atan2(y - cy, x - cx) * 6) + z) % 3 === 0 ? pick(C.timber, x, y, z) : woodC(x, y, z));
        }
    }
    m.box(4, 15, 1, 8, 16, 2, (x, y, z) => woodC(x, y, z)); // 積み残しの薪
  }
  return m;
}

/**
 * 聖都の火の鉢（篝火の型 1）：白い石の四角い台座に、細い柱と柱頭、その上に金の縁の青銅の大鉢。生き残りが絶やさない火。
 * 村の篝火と同じ足もとの広さ（9 マス）に収め、高さで格を見せる。炎の根元の高さは BRAZIER_FIRE_Z[1]。
 */
export function holyFireBowl(): VoxelModel {
  const m = new VoxelModel(9, 9, 19);
  const S = 2501, c = 4;
  m.box(0, 0, 0, 8, 8, 0, (x, y, z) => paleTop(x, y, z, S));
  m.box(1, 1, 1, 7, 7, 2, (x, y, z) => pale(x + y, z, S + 1, x, y, 0.5, 0.1));
  m.box(1, 1, 3, 7, 7, 3, (x, y, z) => paleTop(x, y, z, S + 2));
  // 柱：角を落とした細い四角に、金の帯を一本。
  m.box(3, 3, 4, 5, 5, 12, (x, y, z) => (z === 8 ? peeledGold(x, y, z, S + 3) : (x === 3 || x === 5) && (y === 3 || y === 5) && z % 3 === 0 ? 0 : pale(x + y, z, S + 4, x, y, 0.2, 0.15)));
  m.box(2, 2, 13, 6, 6, 13, (x, y, z) => paleTop(x, y, z, S + 5)); // 柱頭
  // 青銅の大鉢（上ほど開く）。縁は剥げかけた金、中に燠と組んだ薪。上の縁は煤で黒い。
  for (let z = 14; z <= 17; z++)
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 9; x++) {
        const r = Math.hypot(x - c, y - c), rr = 2.2 + (z - 14) * 0.75;
        if (r <= rr && (r > rr - 1 || z === 14)) m.put(x, y, z, z === 17 ? peeledGold(x, y, z, S + 6) : mix(jit(C.bronze, x, y, z, 0.08), C.char[0], z === 16 ? 0.35 : 0.1));
        else if (r <= rr - 1 && z === 16) m.put(x, y, z, hh(x, y, z, S) < 0.4 ? C.emberHot : pick(C.char, x, y, z));
      }
  m.beam([2, 4, 16.5], [6.5, 4, 17.5], 0.5, C.wood[0]);
  m.beam([4, 2, 16.5], [4, 6.5, 17.5], 0.5, C.wood[2]);
  m.light(4.5, 4.5, 18, 90);
  mossTops(m, 0.05, S + 7);
  return m;
}
