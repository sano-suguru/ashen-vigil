// 地面を流れる雲の影（設計書 §24「空」）：雲の量は天候と日で決まり、晴れでも雲ひとつない日がある。描画の側の決まりだが、量の決め方だけを確かめる。
import { describe, expect, test } from 'vitest';
import { coverCut, daySky, CLOUD_MIX } from '../../src/render/clouds';

describe('雲の影', () => {
  test('切り目で切ると、影に入る割合が雲の量になる（二枚の模様を重ねても）', () => {
    // 決まった並びの点で数える（でたらめに引かない）。
    const N = 400;
    for (const cov of [0.1, 0.24, 0.5, 0.8]) {
      const t = coverCut(cov);
      let n = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (CLOUD_MIX * ((i + 0.5) / N) + (1 - CLOUD_MIX) * ((j + 0.5) / N) > t) n++;
      expect(Math.abs(n / (N * N) - cov)).toBeLessThan(0.01);
    }
  });

  test('晴れの日は、雲ひとつない日もあれば雲のある日もあり、同じ世界の同じ日は同じ空', () => {
    const covs = Array.from({ length: 200 }, (_, d) => daySky(7, d, 'clear', 1, 0.6).cov);
    expect(covs.filter((c) => c === 0).length).toBeGreaterThan(20);
    expect(covs.filter((c) => c > 0).length).toBeGreaterThan(20);
    expect(daySky(7, 13, 'clear', 1, 0.6)).toEqual(daySky(7, 13, 'clear', 1, 0.6));
  });

  test('霧の日は空が見えず、雨の日は雲が多い', () => {
    for (let d = 0; d < 50; d++) {
      expect(daySky(3, d, 'rain', 0, 0.5).cov).toBeGreaterThan(0.6);
      expect(daySky(3, d, 'cloudy', 0, 0.5).cov).toBeGreaterThan(daySky(3, d, 'clear', 0, 0.5).cov);
    }
  });
});
