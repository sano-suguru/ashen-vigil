import { describe, expect, test } from 'vitest';
import { buildModel, type ModelName } from '../../src/art/models';
import { MAT, matOf } from '../../src/render/voxel';
import { rafterHold, rafters, shingleCourses } from '../../src/render/stack';
import { BUILDING_SCALE, CATHEDRAL_BODY } from '../../src/game/constants';

describe('斜面に削って焼く板屋根', () => {
  // 板屋根を斜面に削って焼くモデル（南北の棟の家と、東西の棟の倉庫・こけら葺きの鍛冶場（段 1、火の落ちた 4））。
  const fine: [ModelName, number][] = [...[...Array(7).keys()].map((v): [ModelName, number] => ['house', v]), ['storehouse', 0], ['smithy', 1], ['smithy', 4]];
  // 粉挽きの町の水車小屋（町の印の 0）も削る屋根だが、北の屋根が崩れ落ちていて、崩れた縁は板が一層しか残らないので、ここには入れない。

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

  test('粉挽きの町の水車小屋（町の印の 0）は、型1の民家と同じ作りの板屋根でも、板の並びが違う', () => {
    const mill = buildModel('townmark', 0).shingleRoof!, house = buildModel('house', 1).shingleRoof!;
    for (const side of [0, 1])
      expect(Array.from(shingleCourses(mill, BUILDING_SCALE)[side].pitch.slice(0, 8))).not.toEqual(Array.from(shingleCourses(house, BUILDING_SCALE)[side].pitch.slice(0, 8)));
  });

  test('板の段は、棟の段のほかは段ごとに重なりの幅が違い、どのピクセルもちょうど一つの段に入る', () => {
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

  test('型1の民家の棟は、垂木の所でたわみを支えて波打ち、今のたわみより深くは沈まない', () => {
    const r = buildModel('house', 1).shingleRoof!;
    expect(r.rafters).toBe(true);
    const hold = rafterHold(r, BUILDING_SCALE);
    // 支える割合は 0〜1（1 を超えると平らな斜面より上に出て、モデルの外を描く。0 を下回ると殻を突き抜けて屋根裏がのぞく）。
    for (const h of hold) {
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
    }
    // 垂木は屋根の両端にあり、間隔が揃わない。間の真ん中ほど沈み、垂木の所で支える。
    const raft = rafters(r);
    expect(raft[0]).toBe(r.lo);
    expect(raft[raft.length - 1]).toBe(r.hi);
    const gaps = raft.slice(1).map((x, i) => x - raft[i]);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(3);
    expect(new Set(gaps).size).toBeGreaterThan(1);
    const at = (x: number): number => hold[Math.round((x - r.lo) * BUILDING_SCALE)];
    for (let i = 1; i + 1 < raft.length; i++) expect(at(raft[i])).toBeGreaterThan(at((raft[i] + raft[i + 1]) / 2));
    // ほかの削る屋根（と、屋根の崩れた水車小屋）は、選んだ時だけ。
    for (const [name, v] of [['storehouse', 0], ['smithy', 1], ['townmark', 0]] as [ModelName, number][]) expect(buildModel(name, v).shingleRoof!.rafters).toBeFalsy();
  });

  test('聖都の町家の板屋根も、棟が垂木の所で波打つ（スレートの町家は焼く時に削らない）', () => {
    // 型 1・2 は板屋根、0 はスレート。
    for (const v of [1, 2]) expect(buildModel('townhouse', v).shingleRoof!.rafters).toBe(true);
    expect(buildModel('townhouse', 0).shingleRoof).toBeUndefined();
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
  // 尖り屋根（鐘楼の上 z 37 から）の、置かれている一番上（尖り屋根の色は素材の印を持たないので、素材でなく置かれた物で見る）。
  const topAt = (x: number, y: number): number => { for (let z = m.h - 1; z >= 37; z--) if (m.get(x, y, z)) return z; return -1; };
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
    const heights = new Set<number>();
    for (let x = 41; x <= 51; x++) for (const y of [13, 27]) heights.add(topAt(x, y));
    expect(heights.size).toBe(1);
    // 段の縁に足したスレート：西面の外から二つ目の列（x 40）は、ただの段なら y によらず同じ高さ。足した所だけ一つ高い。
    const h0 = Math.min(...[...Array(11).keys()].map((i) => topAt(40, 15 + i)));
    let added = 0;
    for (let y = 15; y <= 25; y++) if (topAt(40, y) === h0 + 1) added++;
    expect(added).toBeGreaterThan(0);
  });

  test('尖り屋根の根元の石の縁は、四隅も含めて一周同じ石の色（稜線のスレートの色・苔・西面の色抜けを塗らない）', () => {
    const lum = (v: number): number => ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255);
    // 縁の一周（x 39..53・y 13..27 の外周）。石の色のわずかな揺らしの外に外れる所がない。
    const ring: number[] = [];
    for (let x = 39; x <= 53; x++) for (const y of [13, 27]) ring.push(lum(m.get(x, y, topAt(x, y))));
    for (let y = 14; y <= 26; y++) for (const x of [39, 53]) ring.push(lum(m.get(x, y, topAt(x, y))));
    const mean = ring.reduce((p, q) => p + q, 0) / ring.length;
    for (const l of ring) expect(Math.abs(l - mean)).toBeLessThan(20);
  });

  test('尖塔の頂の金の十字に横木がある（モデルの高さの中に収まる）', () => {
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
    for (let k = 2; k <= 6; k++)
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const hx = 46 + sx * k, hy = 20 + sy * k;
        // 稜線の外側の隣（x に一つ、y に一つ）。どちらも、稜線の高さから一段下がった同じ高さ。
        expect(topAt(hx + sx, hy), `${hx + sx},${hy}`).toBe(topAt(hx, hy + sy));
      }
  });
});


describe('井戸', () => {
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
});

describe('大聖堂の屋根', () => {
  const m = buildModel('cathedral', 0);
  // モデルの中の本体の置き場所（基壇の張り出しと高さ）。身廊の屋根は本体の x 22..44・y 22..92、棟は x 33。
  const P = CATHEDRAL_BODY.x;
  const slateTop = (x: number, y: number): number => {
    for (let z = m.h - 1; z > CATHEDRAL_BODY.z; z--) {
      const v = m.get(x + P, y + P, z);
      if (v && matOf(v) === MAT.slate) return z;
    }
    return -1;
  };

  test('身廊の段の縁は、風上の西を向く斜面ほど所々ずれて、一直線に揃わない', () => {
    // 斜面の各列（x）で、棟に沿ってその列のふつうの高さより一つ高い所（棟側の段のスレートがずれて重なった所）の数。
    // 塔と抜けた柱間の間（y 50..58）で見る。
    const jogs = (xs: number[]): number => {
      let n = 0;
      for (const x of xs) {
        const hs = [...Array(9).keys()].map((i) => slateTop(x, 50 + i));
        const base = Math.min(...hs);
        n += hs.filter((h) => h > base).length;
      }
      return n;
    };
    const west = jogs([24, 25, 26, 27, 28, 29, 30, 31]), east = jogs([35, 36, 37, 38, 39, 40, 41, 42]);
    expect(west).toBeGreaterThan(8);
    expect(west).toBeGreaterThan(east * 1.5);
  });

  test('身廊の棟瓦は棟に並び、抜けた柱間に近い所だけ飛んでいる', () => {
    const cap = slateTop(33, 80);
    for (let y = 78; y <= 82; y++) expect(slateTop(33, y), `${y}`).toBe(cap);
    let gone = 0;
    for (let y = 72; y <= 76; y++) if (slateTop(33, y) < cap) gone++;
    expect(gone).toBeGreaterThan(0);
  });

  test('身廊の屋根の表は、苔や煤の付いた所もスレートの印を持つ', () => {
    for (let y = 50; y <= 58; y++)
      for (let x = 23; x <= 43; x++) {
        let z = m.h - 1;
        while (z > 0 && !m.get(x + P, y + P, z)) z--;
        expect(matOf(m.get(x + P, y + P, z)), `${x},${y},${z}`).toBe(MAT.slate);
      }
  });
});

describe('聖都の寄棟と急な切妻のスレート屋根', () => {
  test('市の館の寄棟は、端の面の段の縁を揃えたまま（稜線をぎざぎざにしない）', () => {
    const m = buildModel('markethall', 0);
    // 屋根の外枠（x 0..43・y 1..23、軒の高さ 21、勾配 1.25、寄棟 1.25）。roof() と同じ式で各柱の表の高さを出す。
    const top = (x: number, y: number): number => {
      const t = y - 1, l = x;
      const d = Math.min(Math.min(t, 22 - t), Math.min(l, 43 - l) * 1.25);
      return 21 + Math.floor(d * 1.25 + 1e-6);
    };
    let ends = 0;
    for (let y = 2; y <= 22; y++)
      for (let x = 1; x <= 42; x++) {
        if (top(x, y) === top(21, y)) continue; // 長い斜面
        ends++;
        let z = m.h - 1;
        while (z > 0 && !m.get(x, y, z)) z--;
        expect(z, `${x},${y}`).toBe(top(x, y));
      }
    expect(ends).toBeGreaterThan(50);
  });

  test('市の館の寄棟も、棟（端の面の間）に棟瓦が並ぶ', () => {
    const m = buildModel('markethall', 0);
    // 棟は y 12、高さ 34（軒 21 + 11 × 1.25）。端の面の間は x 9..34、鐘の小塔は x 19..23。
    for (let x = 10; x <= 17; x++) expect(m.get(x, 12, 35), `${x}`).toBeTruthy();
  });

  test('小礼拝堂の急な屋根も、風上の西の斜面ほど段の縁にスレートが一枚載る', () => {
    const m = buildModel('oratory', 0);
    // 屋根は x 3..22・y 4..34、棟は x 12.5。棟に沿って、列のふつうの高さより高い所を数える（鐘楼の下の南の端は除く）。
    const surf = (x: number, y: number): number => { let z = m.h - 1; while (z > 0 && !m.get(x, y, z)) z--; return z; };
    const extra = (xs: number[]): number => {
      let n = 0;
      for (const x of xs) {
        const hs = [...Array(20).keys()].map((i) => surf(x, 6 + i));
        n += hs.filter((h) => h > Math.min(...hs)).length;
      }
      return n;
    };
    const west = extra([5, 6, 7, 8, 9, 10]), east = extra([15, 16, 17, 18, 19, 20]);
    expect(west).toBeGreaterThan(6);
    expect(west).toBeGreaterThan(east * 1.5);
  });
});
