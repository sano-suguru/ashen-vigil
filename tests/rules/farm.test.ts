import { describe, expect, test } from 'vitest';
import { buildModel } from '../../src/art/models';

describe('畑のモデル', () => {
  // 畑の中は x 2..37・y 2..29。畝は z 1 の土、作物は z 2 から上。
  const ridge = (m: ReturnType<typeof buildModel>, x: number, y: number): boolean => m.get(x, y, 1) !== 0;

  test('畝は鋤を引いて立てるので、東西に一直線には通らない', () => {
    const m = buildModel('farm', 0);
    // 畝の溝（z 1 の空いた所）の y が、x の途中で変わる行がいくつもある。
    let bends = 0;
    for (let y = 4; y <= 27; y++) {
      let prev: boolean | null = null, flips = 0;
      for (let x = 6; x <= 34; x++) {
        const r = ridge(m, x, y);
        if (prev !== null && r !== prev) flips++;
        prev = r;
      }
      if (flips > 0) bends++;
    }
    expect(bends).toBeGreaterThan(6);
  });

  test('東西の端は鋤を回す枕地で、南の入り口から入る所は踏み固められて、畝が立たない', () => {
    for (const v of [0, 2]) {
      const m = buildModel('farm', v);
      for (let y = 4; y <= 27; y++) {
        expect(ridge(m, 2, y), `${v} 西の枕地 ${y}`).toBe(false);
        expect(ridge(m, 37, y), `${v} 東の枕地 ${y}`).toBe(false);
      }
      // 入り口（x 17..22 の南）のすぐ内側。
      for (const x of [19, 20]) expect(ridge(m, x, 28), `${v} 踏み跡 ${x}`).toBe(false);
    }
  });

  test('作物は垣の際より、畑の真ん中の方がよく育っている', () => {
    const m = buildModel('farm', 2);
    const tall = (x0: number, x1: number, y0: number, y1: number): number => {
      let n = 0, all = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ridge(m, x, y)) { all++; if (m.get(x, y, 2)) n++; }
      return n / Math.max(1, all);
    };
    // 垣の際（北と南の端の行）と、際を除いた畑全体の平均を比べる（地味の斑に左右されないよう広く取る）。
    expect(tall(6, 33, 3, 3) + tall(6, 33, 28, 28)).toBeLessThan(tall(6, 33, 5, 26) * 2);
  });

  test('畝の並び・枕地・踏み跡は、作物が育っても同じ（耕し直さない）', () => {
    const plan = (v: number): string => {
      const m = buildModel('farm', v);
      let out = '';
      for (let y = 2; y <= 29; y++) for (let x = 2; x <= 37; x++) out += ridge(m, x, y) ? '1' : '0';
      return out;
    };
    // 耕したて（0）と、作物の陰に土の畝が残る芽（1）・育ち中（2）を比べる。
    expect(plan(1)).toBe(plan(0));
    expect(plan(2)).toBe(plan(0));
  });

  test('溝は一本ずつ揺れるので、隣の溝とくっついて二行続きの溝にならない', () => {
    const m = buildModel('farm', 0);
    // 枕地（東西の端）と入り口の踏み跡（x 15..24 の南の数行）は畝のない平らな土なので、そこを除いた畑全体で見る。
    for (let x = 5; x <= 35; x++)
      for (let y = 2; y <= 28; y++) {
        if (x >= 15 && x <= 24 && y >= 22) continue;
        const furrow = (yy: number): boolean => !ridge(m, x, yy);
        expect(furrow(y) && furrow(y + 1), `${x},${y}`).toBe(false);
      }
  });
});

