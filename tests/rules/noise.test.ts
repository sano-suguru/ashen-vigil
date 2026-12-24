// 値ノイズを順に引くヘルパー（RowNoise・BandNoise）：地面のチャンクを焼く時に、同じマスの乱数を引き直さずに引く。
// 地面の見た目を変えないため、どんな順に引いても valueNoise と寸分違わない値を返すこと。
import { describe, expect, test } from 'vitest';
import { valueNoise, fbm, RowNoise, RowFbm, BandNoise } from '../../src/core/rng';
import { fieldNoise, fieldNoiseRow, groundNoise } from '../../src/world/surface';
import { CELL, GRID_W, GRID_H } from '../../src/game/constants';
import { TCELL, TW, TH } from '../../src/world/terrain';

// 小さなシードと、ゲームが選び得る大きなシード（乱数の計算が 2^53 を超えて丸まる）。
const SEEDS = [7, 1987654321 + 9];

describe('RowNoise', () => {
  test('左から右へ走っても、行を変えても、飛び飛びに引いても valueNoise と同じ値', () => {
    for (const seed of SEEDS) {
      const n = new RowNoise(seed);
      // チャンクを焼く時と同じ走査順（行ごとに左から右へ。マスの右隣へ移る・行が変わる・マスの中にとどまる）。
      for (let y = 300; y < 330; y++)
        for (let x = 1020; x < 1100; x++) expect(n.at(x / 6, y / 6)).toBe(valueNoise(x / 6, y / 6, seed));
      // 戻る・飛ぶ・行をまたぐ。
      for (const [x, y] of [[50, 50], [49, 50], [400, 12], [401, 13], [401, 13], [-3.5, 7.25], [0, 0]])
        expect(n.at(x / 5, y / 5)).toBe(valueNoise(x / 5, y / 5, seed));
    }
  });
});

describe('RowFbm', () => {
  test('一行ずつ走っても、飛び飛びに引いても fbm と同じ値（古い畑の跡の fieldNoiseRow も fieldNoise と同じ）', () => {
    for (const seed of SEEDS)
      for (const oct of [2, 3, 4]) {
        const n = new RowFbm(seed, oct);
        for (let y = 300; y < 310; y++)
          for (let x = 1020; x < 1100; x++) expect(n.at(x / 40, y / 40)).toBe(fbm(x / 40, y / 40, seed, oct));
        for (const [x, y] of [[50, 50], [49, 50], [-3.5, 7.25], [0, 0]]) expect(n.at(x / 7, y / 7)).toBe(fbm(x / 7, y / 7, seed, oct));
      }
    const f = fieldNoiseRow(42);
    for (let x = 0; x < 3000; x += 8) expect(f.at(x, 812)).toBe(fieldNoise(x, 812, 42));
  });
});

describe('BandNoise', () => {
  test('帯の一行ぶんが、ドットごとの valueNoise と同じ値', () => {
    for (const seed of SEEDS)
      for (const scale of [6, 23, 140]) {
        const x0 = 256 * 23;
        const n = new BandNoise(seed, scale, x0, 256);
        // 上から一行ずつ（マスの行が変わる所を含む）と、戻った行。
        for (const y of [0, 1, 5, 6, 7, 139, 140, 141, 2903, 3071, 6])
          expect([...n.row(y)]).toEqual(Array.from({ length: 256 }, (_, i) => valueNoise((x0 + i) / scale, y / scale, seed)));
      }
  });
});

test('川の流れと道路のうねりを行ごとに求めても、各マスで直接引く値と一致する', () => {
  for (const seed of SEEDS) {
    const river = new BandNoise(seed + 5, 3, 0, TW);
    const road = new BandNoise(seed + 13, 260 / TCELL, 0.5, TW);
    for (const y of [0, 1, 3, 16, TH - 1]) {
      expect([...river.row(y)]).toEqual(Array.from({ length: TW }, (_, x) => valueNoise(x / 3, y / 3, seed + 5)));
      expect([...road.row(y + 0.5)]).toEqual(Array.from({ length: TW }, (_, x) =>
        valueNoise((x * TCELL + TCELL / 2) / 260, (y * TCELL + TCELL / 2) / 260, seed + 13)));
    }
  }
});

test('古い畑・林・森の空き地のノイズは、行や列を飛ばしてもマスの中心で引いた fbm と同じ', () => {
  const cell = CELL, width = GRID_W, height = GRID_H, sample = fbm;
  const columns = Array.from({ length: width }, (_, i) => (i * 5) % width);
  for (const seed of SEEDS)
    for (const scale of [260, 300, 200]) {
      const noise = groundNoise(seed, scale);
      for (const y of [0, 1, 37, height - 1, 1]) {
        noise.setRow(y);
        expect(columns.map((x) => noise.at(x))).toEqual(columns.map((x) =>
          sample((x * cell + cell / 2) / scale, (y * cell + cell / 2) / scale, seed, 3)));
      }
    }
});
