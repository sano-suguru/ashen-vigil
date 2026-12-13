import { describe, expect, test } from 'vitest';
import { buildModel, WATCHTOWER_PARAPET_TOP, type ModelName } from '../../src/art/models';
import { MAT, matOf } from '../../src/render/voxel';
import { shingleCourses } from '../../src/render/stack';
import { BUILDING_SCALE } from '../../src/game/constants';

describe('斜面に削って焼く板屋根', () => {
  // 板屋根を斜面に削って焼く模型（南北の棟の家と、東西の棟の倉庫・こけら葺きの鍛冶場（段 1、火の落ちた 4））。
  const fine: [ModelName, number][] = [...[...Array(7).keys()].map((v): [ModelName, number] => ['house', v]), ['storehouse', 0], ['smithy', 1], ['smithy', 4]];

  test('妻壁は屋根の板の層まで上がらない（削った板の間から壁の角が段ごとに覗かない）', () => {
    let models = 0;
    for (const [name, v] of fine) {
      const m = buildModel(name, v);
      const r = m.shingleRoof;
      if (!r) continue;
      models++;
      let gable = 0;
      for (let y = 0; y < m.d; y++)
        for (let x = 0; x < m.w; x++)
          for (let z = 1; z < m.h - 1; z++) {
            const below = m.vox[m.idx(x, y, z - 1)], here = m.vox[m.idx(x, y, z)];
            // 屋根の板のすぐ下の壁（妻壁の上端）は、屋根の一番下の層に入り込まない：その板の上にも、もう一層の板がある。
            if (!below || (matOf(below) !== MAT.stone && matOf(below) !== MAT.board) || !here || matOf(here) !== MAT.shingle) continue;
            // 棟が東西に通る屋根は、軒の下にも板壁があるので、妻壁（東西の端の列。軒の出は 2）だけを数える。
            if (r.axis === 'x' && x !== r.lo + 2 && x !== r.hi - 3) continue;
            gable++;
            expect(matOf(m.vox[m.idx(x, y, z + 1)]), `${name}:${v} ${x},${y},${z}`).toBe(MAT.shingle);
          }
      expect(gable, `${name}:${v}`).toBeGreaterThan(0);
    }
    // 型1の民家・倉庫・こけら葺きの鍛冶場の二つ（どれかが削る屋根でなくなったら気づく）。
    expect(models).toBe(4);
  });

  test('棟が東西に通る倉庫の屋根も、棟を横切る向きを y に取り、棟に沿って屋根の端から端まで削る', () => {
    const m = buildModel('storehouse', 0), r = m.shingleRoof!;
    expect(r.axis).toBe('x');
    // 棟の位置の柱に、屋根のいちばん高い板がある。
    const ra = Math.floor(r.ridge - 0.5);
    let top = -1;
    for (let z = m.h - 1; z >= 0; z--) if (matOf(m.vox[m.idx(Math.floor((r.lo + r.hi) / 2), ra, z)]) === MAT.shingle) { top = z; break; }
    expect(top + 1).toBe(r.peak);
    // 倉庫の板の並びは民家と別にする（民家と同じ並びの屋根が隣に並ばない）。
    const house = buildModel('house', 1).shingleRoof!;
    expect(r.seed).not.toBe(house.seed);
    expect(Array.from(shingleCourses(r, BUILDING_SCALE)[0].pitch.slice(0, 8))).not.toEqual(Array.from(shingleCourses(house, BUILDING_SCALE)[0].pitch.slice(0, 8)));
  });

  test('板の段は、棟の段のほかは段ごとに重なりの幅が違い、どの画素もちょうど一つの段に入る', () => {
    const r = buildModel('house', 1).shingleRoof!;
    const sides = shingleCourses(r, BUILDING_SCALE);
    for (const cs of sides) {
      expect(cs.pitch[0]).toBe(4);
      expect(new Set(cs.pitch.slice(1, 8)).size).toBeGreaterThan(1);
      for (let y = 0; y < cs.of.length; y++) {
        const c = cs.of[y];
        expect(y).toBeGreaterThanOrEqual(cs.top[c]);
        expect(y).toBeLessThan(cs.top[c] + cs.pitch[c]);
      }
    }
    // 東西の斜面で段の並びは別。
    expect(Array.from(sides[0].pitch.slice(0, 8))).not.toEqual(Array.from(sides[1].pitch.slice(0, 8)));
  });
});

describe('一層の屋根', () => {
  test('継ぎ当ての小屋の天幕は、たるんだ所でも隣の段との間に透ける隙間がない', () => {
    const m = buildModel('house', 6);
    // 屋根の高さの範囲（腰壁と支えの柱は除く）で、柱ごとに置かれた段の下端と上端。
    const span = (x: number, y: number): [number, number] | null => {
      if (x >= 13 && x <= 14 && y >= 11 && y <= 12) return null;
      let lo = 99, hi = -1;
      for (let z = 4; z <= 12; z++) if (m.get(x, y, z)) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
      return hi < 0 ? null : [lo, hi];
    };
    for (let y = 3; y <= 20; y++)
      for (let x = 3; x <= 24; x++)
        for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
          if (nx > 24 || ny > 20) continue; // 屋根の外（炉）
          const a = span(x, y), b = span(nx, ny);
          if (!a || !b) continue;
          // 低い方の上端と高い方の下端の間が 2 以上空くと、その段の側面から中が透ける。
          expect(Math.max(a[0], b[0]) - Math.min(a[1], b[1]), `${x},${y} と ${nx},${ny}`).toBeLessThanOrEqual(1);
        }
  });
});

describe('鍛冶場の緩い屋根', () => {
  // 屋根の表（作業小屋の屋根の範囲）の高さ。
  const surface = (m: ReturnType<typeof buildModel>, x: number, y: number): number => {
    for (let z = m.h - 1; z >= 11; z--) {
      const v = m.get(x, y, z);
      if (v && (matOf(v) === MAT.thatch || matOf(v) === MAT.slate || matOf(v) === MAT.shingle)) return z;
    }
    return -1;
  };

  test('茅とスレートの段の縁は、棟に沿って一直線に揃わない', () => {
    for (const v of [0, 2]) {
      const m = buildModel('smithy', v);
      // 南の斜面の各列で、段が一つ下がる所（軒へ向かって）の位置。列ごとに違う所がある。
      let jogs = 0;
      for (let y = 13; y < 23; y++) {
        const edgeAt = new Set<number>();
        for (let x = 1; x <= 18; x++) edgeAt.add(surface(m, x, y) - surface(m, x, y + 1));
        if (edgeAt.size > 1) jogs++;
      }
      expect(jogs, `${v}`).toBeGreaterThan(2);
    }
  });

  test('煙突のそばの煤は、表だけでなく屋根の下の層まで塗る（切り口に明るい層を残さない）', () => {
    const lum = (v: number): number => ((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11;
    for (const v of [0, 1, 2]) {
      const m = buildModel('smithy', v);
      // 茅は東の端の二列を刈るので、その西（東の妻壁 x 19 より内）で見る。
      for (const [x, y] of v === 0 ? [[18, 4], [17, 2]] : [[21, 4], [20, 2]]) {
        const z = surface(m, x, y);
        const below = m.get(x, y, z - 1);
        expect(below, `${v} ${x},${y}`).not.toBe(0);
        expect(Math.abs(lum(m.get(x, y, z)) - lum(below)), `${v} ${x},${y}`).toBeLessThan(12);
      }
    }
  });

  test('茅の東の端は表の一層を刈っても、下の層が残って屋根に穴が開かない', () => {
    const m = buildModel('smithy', 0);
    let trimmed = 0;
    // 軒の角（y 0・24）も刈る（角だけ残ると一つ出っ張る）。
    for (let y = 0; y <= 24; y++) {
      for (const x of [20, 21]) expect(surface(m, x, y), `${x},${y}`).toBeGreaterThan(0);
      // 東の端の列は、屋根の表の高さ（軒 13 から勾配 0.5 で棟へ上がる）より一段低い。
      if (surface(m, 21, y) === 13 + Math.floor(Math.min(y, 24 - y) * 0.5) - 1) trimmed++;
    }
    expect(trimmed).toBe(25);
  });
});


describe('聖堂の屋根', () => {
  const m = buildModel('chapel', 0);
  const slateTop = (x: number, y: number, from = 10): number => {
    for (let z = m.h - 1; z >= from; z--) {
      const v = m.get(x, y, z);
      if (v && matOf(v) === MAT.slate) return z;
    }
    return -1;
  };

  test('身廊の段の縁は、風を受ける西ほど所々ずれて、一直線に揃わない', () => {
    // 南の斜面の各列で、軒側の隣の列との高さの差が列の中で揃っていない所の数（西半分と東半分）。
    const jogs = (xa: number, xb: number): number => {
      let n = 0;
      for (let y = 21; y < 30; y++) {
        const diffs = new Set<number>();
        for (let x = xa; x <= xb; x++) diffs.add(slateTop(x, y) - slateTop(x, y + 1));
        if (diffs.size > 1) n++;
      }
      return n;
    };
    expect(jogs(8, 23)).toBeGreaterThan(3);
    expect(jogs(8, 23)).toBeGreaterThanOrEqual(jogs(24, 39));
  });

  test('棟瓦は棟に並び、風上の西の端だけ所々飛んでいる。石十字の所は空ける', () => {
    const peak = slateTop(20, 20);
    let east = 0, westGone = 0;
    for (let x = 26; x <= 38; x++) if (m.get(x, 20, peak)) east++;
    // 石十字のための隙間（x 7..9）の外で、風上の端の数列（x 10..12）。
    for (let x = 10; x <= 12; x++) if (!m.get(x, 20, peak)) westGone++;
    expect(east).toBe(13);
    expect(westGone).toBeGreaterThan(0);
  });

  test('鐘楼の尖り屋根は、根元の雨仕舞いの縁（いちばん外の列）を揃えたまま、段の縁にスレートを足す', () => {
    // 根元の縁は、尖り屋根の外枠（x 39..53, y 13..27）のいちばん外の列。どこも同じ高さ。
    // 尖り屋根の色は素材の印を持たないので、置かれている一番上で見る。
    const topAt = (x: number, y: number): number => { for (let z = m.h - 1; z >= 37; z--) if (m.get(x, y, z)) return z; return -1; };
    const heights = new Set<number>();
    for (let x = 41; x <= 51; x++) for (const y of [13, 27]) heights.add(topAt(x, y));
    expect(heights.size).toBe(1);
    // 段の縁に足したスレート：西面の外から二つ目の列（x 40）は、ただの段なら y によらず同じ高さ。足した所だけ一つ高い。
    const h0 = Math.min(...[...Array(11).keys()].map((i) => topAt(40, 15 + i)));
    let added = 0;
    for (let y = 15; y <= 25; y++) if (topAt(40, y) === h0 + 1) added++;
    expect(added).toBeGreaterThan(0);
  });

  test('尖塔の頂の金の十字に横木がある（模型の高さの中に収まる）', () => {
    let bar = 0;
    // 十字は尖塔の頂（z 60）より上。
    for (let z = 61; z < m.h; z++) if (m.get(45, 20, z) && m.get(47, 20, z)) bar++;
    expect(bar).toBe(1);
  });

  test('身廊の屋根の表は、苔が付いた所もスレートの印を持つ（焼く時に屋根の側面と模様で描く）', () => {
    for (let y = 10; y <= 30; y++)
      for (let x = 10; x <= 38; x++) {
        let z = m.h - 1;
        while (z > 0 && !m.get(x, y, z)) z--;
        expect(matOf(m.get(x, y, z)), `${x},${y},${z}`).toBe(MAT.slate);
      }
  });

  test('尖り屋根の稜線は両側とも揃っていて、稜線のすぐ脇の段にスレートを足さない', () => {
    // 稜線（|x-46| == |y-20|）のすぐ外の列は、同じ面のただの段と同じ高さ。
    const topAt = (x: number, y: number): number => { for (let z = m.h - 1; z >= 37; z--) if (m.get(x, y, z)) return z; return -1; };
    for (let k = 2; k <= 6; k++)
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const hx = 46 + sx * k, hy = 20 + sy * k;
        // 稜線の外側の隣（x に一つ、y に一つ）。どちらも、稜線の高さから一段下がった同じ高さ。
        expect(topAt(hx + sx, hy), `${hx + sx},${hy}`).toBe(topAt(hx, hy + sy));
      }
  });
});


describe('井戸と見張り台', () => {
  test('井戸の板屋根は斜面に削って焼き、柱は屋根の板の二層の下で止める（削った斜面から柱の角が覗かない）', () => {
    const m = buildModel('well', 0);
    expect(m.shingleRoof!.axis).toBe('x');
    for (const x of [1, 10])
      for (const y of [5, 6]) {
        let z = m.h - 1;
        // 柱の一番上：屋根の板でない一番上の物。
        while (z > 0 && !(m.get(x, y, z) && matOf(m.get(x, y, z)) !== MAT.shingle)) z--;
        expect(matOf(m.get(x, y, z + 1)), `${x},${y}`).toBe(MAT.shingle);
        expect(matOf(m.get(x, y, z + 2)), `${x},${y}`).toBe(MAT.shingle);
      }
  });

  test('板のずり下がりを持つ屋根は、ずれる三段目が屋根の幅の中にある（小さな屋根では起きない）', () => {
    for (const [name, v] of [['house', 1], ['storehouse', 0], ['smithy', 1], ['well', 0]] as [ModelName, number][]) {
      const r = buildModel(name, v).shingleRoof!;
      const top3 = shingleCourses(r, BUILDING_SCALE)[0].top[3];
      const small = top3 >= r.halfWidth * BUILDING_SCALE;
      for (const slip of [r.slipLo, r.slipHi]) expect(small && slip[1] > slip[0], `${name}:${v}`).toBe(false);
      if (name === 'well') expect(small).toBe(true);
    }
  });

  test('見張り台の床は板の印を持ち、火籠の下は煤けて、人の歩く真ん中より暗い', () => {
    const m = buildModel('watchtower', 0);
    // 床の高さは、上に何もない真ん中で求める（火籠の下は柱が立っている）。
    let dz = m.h - 1;
    while (dz > 0 && !m.get(7, 7, dz)) dz--;
    const lum = (v: number): number => ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255);
    expect(matOf(m.get(7, 7, dz))).toBe(MAT.board);
    expect(matOf(m.get(4, 4, dz))).toBe(MAT.board);
    // 歩く所の明るい方は、継ぎ目でない板の数枚の平均で比べる（継ぎ目は暗い）。
    const walk = [6, 7, 8, 9].map((y) => lum(m.get(7, y, dz))).sort((a, b) => b - a).slice(0, 3);
    expect(lum(m.get(4, 4, dz))).toBeLessThan((walk.reduce((a, b) => a + b) / 3) * 0.7);
  });

  test('見張り台の北の胸壁は、雨の集まる角の近くで手すりの下の板が朽ちて欠けている', () => {
    const m = buildModel('watchtower', 0);
    // 手すり（胸壁のいちばん上）の一つ下の段で、北の面（y 1）の角寄り（x 3..5・10..12）に欠けがある。
    const gap = (x: number): boolean => !m.get(x, 1, WATCHTOWER_PARAPET_TOP - 1);
    // 角にいちばん近い板はいつも欠け、見張り口の脇（x 6・9）は残る。
    expect(gap(3) && gap(12)).toBe(true);
    expect(gap(6) || gap(9)).toBe(false);
  });
});

