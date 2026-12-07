// 地面を流れる雲の影（設計書 §24「空」）：雲の量は天候と日で決まり、晴れでも雲ひとつない日がある。描画の側の決まりだが、量の決め方だけを確かめる。
import { describe, expect, test } from 'vitest';
import { coverCut, daySky, windAngle, CLOUD_MIX, SKY } from '../../src/render/clouds';

// 重い繰り返しの中で読み込んだ値を読まないよう、手元に写す（CLAUDE.md）。
const MIX = CLOUD_MIX;

describe('雲の影', () => {
  test('切り目で切ると、影に入る割合が雲の量になる（二枚の模様を重ねても）', () => {
    // 決まった並びの点で数える（でたらめに引かない）。
    const N = 400;
    for (const cov of [0.1, 0.24, 0.5, 0.8]) {
      const t = coverCut(cov);
      let n = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (MIX * ((i + 0.5) / N) + (1 - MIX) * ((j + 0.5) / N) > t) n++;
      expect(Math.abs(n / (N * N) - cov)).toBeLessThan(0.01);
    }
  });

  test('晴れの日は、雲ひとつない日もあれば雲のある日もあり、同じ世界の同じ日は同じ空', () => {
    const covs = Array.from({ length: 200 }, (_, d) => daySky(7, d, 'clear', 1, 0.6).cov);
    expect(covs.filter((c) => c === 0).length).toBeGreaterThan(20);
    expect(covs.filter((c) => c > 0).length).toBeGreaterThan(20);
    expect(daySky(7, 13, 'clear', 1, 0.6)).toEqual(daySky(7, 13, 'clear', 1, 0.6));
  });

  test('霧の日は空が見えず影がなく、雨と曇りの日は晴れより雲が多い', () => {
    expect(SKY.fog.k).toBe(0);
    for (let d = 0; d < 50; d++) {
      expect(daySky(3, d, 'rain', 0, 0.5).cov).toBeGreaterThan(0.6);
      expect(daySky(3, d, 'cloudy', 0, 0.5).cov).toBeGreaterThan(daySky(3, d, 'clear', 0, 0.5).cov);
    }
  });
});

test('風には世界ごとに吹きやすい向きがあり、日ごとの振れは小さい日が多い', () => {
  // 二つの日の向きの差（近い回り方）。吹きやすい向きのまわりで振れるので、真逆にはならず、近い日が多い。
  const diff = (a: number, b: number) => { let x = a - b; x -= Math.round(x / (Math.PI * 2)) * Math.PI * 2; return Math.abs(x); };
  const ds = Array.from({ length: 300 }, (_, d) => diff(windAngle(11, d), windAngle(11, d + 1)));
  expect(Math.max(...ds)).toBeLessThan(Math.PI * 0.85);
  expect(ds.filter((x) => x < 0.8).length).toBeGreaterThan(ds.length / 2);
});
