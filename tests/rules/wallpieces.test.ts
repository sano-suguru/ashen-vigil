// 坂に立つ柵・石壁・踏み台を、長さの向きに切って切れごとに地面に立てる（render/pieces.ts・art/models.ts の cutPiece）。
import { describe, expect, test } from 'vitest';
import { buildModel, pieceSpan, pieceRange, pieceVariant, MODEL_VARIANTS, PIECE_BASES, PIECE_COUNTS, STAIR_BASE } from '../../src/art/models';
import { pieceBase, wallPieces, ropeSplit, ropeSpans, stairParts, onWallZ, pieceAt, PIECE_RISE, ROPE_MIN } from '../../src/render/pieces';
import { stairOf } from '../../src/game/watch';
import type { Building } from '../../src/game/types';
import { BUILDING_SCALE } from '../../src/game/constants';
import { model as stackModel } from '../../src/render/stack';

describe('切れの模型', () => {
  test('切れを並べ直すと元の模型になり、継ぎ目ごとに一列だけ重なる（柵・石段と、透けて描く切れは重ねない）', () => {
    // 切れごとに焼いた絵は画素の揃い方が違うので、重ねないと継ぎ目に隙間が透ける。
    for (const base of PIECE_BASES)
      for (const tight of [false, true])
        for (let v = 0; v < MODEL_VARIANTS[base]; v++) {
        const whole = buildModel(base, v), lap = !tight && base !== 'palisade' && base !== 'wallstair' ? 1 : 0;
        for (const n of PIECE_COUNTS[base].slice(1)) {
          let x0 = 0;
          for (let p = 0; p < n; p++) {
            const m = buildModel('wallpiece', pieceVariant(base, v, n, p, tight)), [a, b] = pieceRange(base, n, p, tight);
            expect(a).toBe(p === 0 ? 0 : x0 - lap);
            expect([m.w, m.d, m.h]).toEqual([b - a, whole.d, whole.h]);
            expect(m.ox).toBe(a); // 傷みの欠け方と模様を、元の模型のその所と揃える
            for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++)
              expect(m.vox[m.idx(x, y, z)]).toBe(whole.vox[whole.idx(x + a, y, z)]);
            // 重ねた列は、等分した所から外へ一列だけ。
            const [s0, s1] = pieceSpan(whole.w, n, p);
            expect(s0 - a + (b - s1)).toBeLessThanOrEqual(2 * lap);
            x0 = b;
          }
          expect(x0).toBe(whole.w);
        }
      }
  });

  test('切れ目は、地面に立つ所（柵の杭・踏み台の脚と踏み段）を縦に割らない', () => {
    // 割ると、半分ずつ違う高さに立って裂けて見える。石壁は坂で段々に積んだ形になるので除く。
    // 柵の杭は隙間なく並ぶ（杭 i は x = 2i・2i+1 の二列）ので、切れ目は杭と杭の境に来る。
    const pal = buildModel('palisade', 0);
    for (const n of PIECE_COUNTS.palisade.slice(1)) for (let p = 1; p < n; p++) expect(pieceSpan(pal.w, n, p)[0] % 2).toBe(0);
    // 踏み台の脚と踏み段は間を空けて立つので、切れ目の両側の地面に触れる列が、どちらも埋まっていない。
    const fs = buildModel('fencestep', 0);
    for (const n of PIECE_COUNTS.fencestep.slice(1))
      for (let p = 1; p < n; p++) {
        const [x] = pieceSpan(fs.w, n, p);
        for (let y = 0; y < fs.d; y++) expect(!!fs.vox[fs.idx(x - 1, y, 0)] && !!fs.vox[fs.idx(x, y, 0)], `n=${n} x=${x} y=${y}`).toBe(false);
        // 継ぎ目を重ねる列も、地面に立つ所のない列にする（立つ所を隣の切れの高さで重ねると、そこだけ段が割れる）。
        const [, b] = pieceRange('fencestep', n, p - 1), [a] = pieceRange('fencestep', n, p);
        const extra = b > x ? b - 1 : a;
        for (let y = 0; y < fs.d; y++) expect(fs.vox[fs.idx(extra, y, 0)], `n=${n} 重ねる列 ${extra}`).toBe(0);
      }
  });

  test('切れの番号はどれも、元の模型の中の一切れになる', () => {
    const seen = new Set<number>();
    for (const base of PIECE_BASES)
      for (let v = 0; v < 3; v++)
        for (const n of [2, 3, 4, 8])
          for (let p = 0; p < n; p++) for (const tight of [false, true]) seen.add(pieceVariant(base, v, n, p, tight));
    expect(seen.size).toBe(MODEL_VARIANTS.wallpiece);
    expect(Math.min(...seen)).toBe(0);
    expect(Math.max(...seen)).toBe(MODEL_VARIANTS.wallpiece - 1);
  });

  test('雪は元の模型に積もらせてから切る（吹き溜まりが切れ目で途切れず、切る数が変わっても同じ所に積もる）', () => {
    for (const n of [2, 8]) {
      const whole = stackModel('stonewall', 1, 3);
      for (let p = 0; p < n; p++) {
        const m = stackModel('wallpiece', pieceVariant('stonewall', 1, n, p), 3), [a] = pieceRange('stonewall', n, p);
        expect(m.src).toBe(whole);
        for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++)
          expect(m.vox[m.idx(x, y, z)]).toBe(whole.vox[whole.idx(x + a, y, z)]);
      }
    }
  });

  test('門は切らない', () => {
    expect(pieceBase('palisade_gate')).toBeNull();
    expect(pieceBase('stonewall_gate')).toBeNull();
    expect(pieceBase('palisade')).toBe('palisade');
    expect(pieceBase('fencestep')).toBe('fencestep');
  });
});

describe('切り方', () => {
  const W = 32, L = W * BUILDING_SCALE;

  test('平らな所では切らない', () => {
    expect(wallPieces('palisade', () => 7, 100, 100, 0.3, W, BUILDING_SCALE).n).toBe(1);
  });

  test('坂では、どの切れの中でも地面の高さの差が PIECE_RISE に収まるまで細かく切る', () => {
    // 坂の向きと物の向きをいろいろに変え、坂の急さも変える。
    for (const slope of [0.05, 0.1, 0.2, 0.35])
      for (const rot of [0, 0.4, 1.2, 2.5])
        for (const dir of [0, 0.7, 2]) {
          const lift = (x: number, y: number) => 20 + slope * (x * Math.cos(dir) + y * Math.sin(dir));
          const { n, at } = wallPieces('palisade', lift, 300, 200, rot, W, BUILDING_SCALE);
          expect(at.length).toBe(n);
          const piece = L / n, c = Math.cos(rot), s = Math.sin(rot);
          for (const p of at) {
            const h = [-1, 1].map((k) => lift(p.x + c * k * piece / 2, p.y + s * k * piece / 2));
            expect(Math.abs(h[1] - h[0])).toBeLessThanOrEqual(PIECE_RISE + 1e-9);
          }
          // 坂がゆるければ、要るより細かくは切らない。
          const rise = slope * L * Math.abs(Math.cos(rot - dir));
          if (n > 1) expect(rise / (n / 2)).toBeGreaterThan(PIECE_RISE);
        }
  });

  test('段のある地面では、段のかかる切れの中で差が収まるまで切る', () => {
    // 長さの 4 分の 3 は平らで、残りで 8 上がる（土台の縁や崖の台の縁）。端から端の差で数を決めると、段が一つの切れに寄る。
    const lift = (x: number) => (x < 300 + L / 4 ? 0 : Math.min(8, (x - 300 - L / 4) * 8 / (L / 4)));
    const { n, at } = wallPieces('palisade', lift, 300, 200, 0, W, BUILDING_SCALE);
    const piece = L / n;
    for (const p of at) {
      let lo = Infinity, hi = -Infinity;
      for (let t = -piece / 2; t <= piece / 2 + 1e-9; t += piece / 8) { lo = Math.min(lo, lift(p.x + t)); hi = Math.max(hi, lift(p.x + t)); }
      expect(hi - lo).toBeLessThanOrEqual(PIECE_RISE + 1e-9);
    }
  });

  test('踏み台は、脚と踏み段を割らない数でしか切らない', () => {
    const lift = (x: number) => x * 0.35;
    expect(wallPieces('fencestep', lift, 300, 200, 0, 24, BUILDING_SCALE).n).toBe(3);
    expect(wallPieces('fencestep', () => 0, 300, 200, 0, 24, BUILDING_SCALE).n).toBe(1);
  });

  test('切れの真ん中は、物の線の上の、焼いた切れの真ん中に来る', () => {
    const rot = 0.8;
    for (const tight of [false, true]) {
      const pc = wallPieces('stonewall', (x: number) => x * 0.3, 500, 400, rot, W, BUILDING_SCALE);
      expect(pc.n).toBeGreaterThan(1);
      (tight ? pc.tight : pc.at).forEach((p, i) => {
        const [a, b] = pieceRange('stonewall', pc.n, i, tight), t = ((a + b) / 2 - W / 2) * BUILDING_SCALE;
        expect(p.x).toBeCloseTo(500 + Math.cos(rot) * t, 6);
        expect(p.y).toBeCloseTo(400 + Math.sin(rot) * t, 6);
      });
    }
  });
});

describe('坂の石壁の石段（§36）', () => {
  const S = BUILDING_SCALE, W = 32, WALL_Z = 15 * S;
  const lift = (x: number, y: number) => 0.3 * x - 0.12 * y;
  const wall = { x: 400, y: 300, rot: 0.25, w: W * S, type: 'stonewall' } as Building;
  const along = (x: number, y: number) => (x - wall.x) * Math.cos(wall.rot) + (y - wall.y) * Math.sin(wall.rot);

  test('石段は壁の切れと同じ所で切り、切れごとに隣の壁の切れに合わせる', () => {
    // 石段は壁の -x の半分に沿うので、石段を半分の数に切れば、切れ目が壁の切れ目と重なる。
    for (const n of PIECE_COUNTS.stonewall.slice(1)) {
      const parts = stairParts(n, stairOf(wall).mid, wall.rot, S);
      expect(parts.map((q) => q.wall)).toEqual(Array.from({ length: n / 2 }, (_, q) => q));
      for (const q of parts) {
        const t = along(q.x, q.y) / S + W / 2, [a, b] = pieceSpan(W, n, q.wall);
        expect(t).toBeGreaterThan(a);
        expect(t).toBeLessThan(b);
      }
    }
  });

  test('坂でも、石段の上の端は通路の高さに着き、上る者は石段の切れの高さで描く', () => {
    const pc = wallPieces('stonewall', lift, wall.x, wall.y, wall.rot, W, S);
    expect(pc.n).toBeGreaterThan(2);
    const parts = stairParts(pc.n, stairOf(wall).mid, wall.rot, S), st = stairOf(wall);
    // 石段の切れの立つ高さ（隣の壁の切れの地面の高さ）。
    const stand = parts.map((q) => lift(pc.at[q.wall].x, pc.at[q.wall].y));
    // 上の端の切れは、上の端が着く通路の切れ（真ん中の切れ目の -x 側）と同じ高さに立つ。
    expect(stand[stand.length - 1]).toBe(lift(pc.at[pc.n / 2 - 1].x, pc.at[pc.n / 2 - 1].y));
    // 石段を上る者（下の端から上の端へ、高さは 0 から壁の上まで）は、いる所の石段の切れの高さに、上った高さを足した所に描く。
    let gap = 0;
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, x = st.foot.x + (st.top.x - st.foot.x) * u, y = st.foot.y + (st.top.y - st.foot.y) * u, z = WALL_Z * u;
      const t = along(x, y) / S + W / 2;
      if (t < 0) continue; // 石段の下の端より手前（地面の上）
      const q = parts.findIndex((p) => { const [a, b] = pieceSpan(W, pc.n, p.wall); return t <= b + 1e-9 && (t > a + 1e-9 || p.wall === 0); });
      const shown = lift(x, y) + onWallZ(pc, lift, wall, S, x, y, z);
      if (z >= 2 * S) expect(shown).toBeCloseTo(stand[q] + z, 6);
      gap = Math.max(gap, Math.abs(lift(x, y) + z - (stand[q] + z)));
    }
    expect(gap).toBeGreaterThan(1); // その所の地面の高さに描くと、石段から浮き沈みする坂で確かめている
    // 壁の上に立つ所（壁の真ん中）は、通路の切れの高さ。
    expect(lift(wall.x, wall.y) + onWallZ(pc, lift, wall, S, wall.x, wall.y, WALL_Z)).toBeCloseTo(stand[stand.length - 1] + WALL_Z, 6);
    expect(pieceAt(pc.n, W, S, wall.x, wall.y, wall.rot, wall.x, wall.y)).toBe(pc.n / 2 - 1);
  });

  test('石段の下には地面に埋める石積みがあり、どの列も埋めた高さまで詰まっている', () => {
    // 石段は壁の線の地面の高さに立つので、内へ下る坂では下が浮く。埋めた石積みでその隙間を塞ぐ。
    const m = buildModel('wallstair', 0);
    expect(m.buried).toBe(STAIR_BASE);
    for (let x = 0; x < m.w; x++) for (let y = 0; y < m.d; y++) for (let z = 0; z <= STAIR_BASE; z++) expect(m.get(x, y, z), `${x},${y},${z}`).toBeTruthy();
  });

  test('地面にいる者と切らない壁の上の者は、その所の地面と壁の高さのまま', () => {
    expect(onWallZ(null, lift, wall, S, wall.x, wall.y, 0)).toBe(0);
    expect(lift(wall.x + 3, wall.y) + onWallZ(null, lift, wall, S, wall.x + 3, wall.y, WALL_Z)).toBeCloseTo(lift(wall.x, wall.y) + WALL_Z, 6);
  });
});

describe('杭と縄の一辺', () => {
  test('平らな所では分けない', () => {
    expect(ropeSplit(() => 3, 100, 100, 0.5, 80)).toBe(1);
  });

  test('坂では、どの短い辺の中でも地面の高さの差が PIECE_RISE に収まるまで分ける', () => {
    for (const slope of [0.05, 0.15, 0.3])
      for (const rot of [0, 0.9, 2.2])
        for (const len of [40, 64, 101]) {
          const lift = (x: number, y: number) => slope * (x + 0.4 * y);
          const k = ropeSplit(lift, 300, 200, rot, len), c = Math.cos(rot), s = Math.sin(rot);
          if (len / (k + 1) < ROPE_MIN) continue; // 短くなりすぎる所では、そこで止める
          for (const [a, b] of ropeSpans(len, k)) {
            const h = [a, b].map((t) => lift(300 + c * (t - len / 2), 200 + s * (t - len / 2)));
            expect(Math.abs(h[1] - h[0])).toBeLessThanOrEqual(PIECE_RISE + 1e-6);
          }
        }
  });

  test('分けた辺は、隙間も重なりもなく一辺を埋め、杭の間より短くしない', () => {
    for (const len of [37, 64, 120])
      for (let k = 1; k <= Math.floor(len / ROPE_MIN); k++) {
        const sp = ropeSpans(len, k);
        expect(sp[0][0]).toBe(0);
        expect(sp[k - 1][1]).toBe(len);
        for (let i = 1; i < k; i++) expect(sp[i][0]).toBe(sp[i - 1][1]);
        for (const [a, b] of sp) { expect(Number.isInteger(a) && Number.isInteger(b)).toBe(true); expect(b - a).toBeGreaterThanOrEqual(ROPE_MIN - 1); }
      }
    expect(ropeSplit((x) => x * 2, 0, 0, 0, 60)).toBe(Math.floor(60 / ROPE_MIN)); // とても急な坂
  });
});
