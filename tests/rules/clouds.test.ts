// 地面を流れる雲の影：雲の量は天候と日で決まり、晴れでも雲ひとつない日がある。描画の側の決まりだが、量の決め方と、
// 日の影を薄める雲の影のテクスチャ（sunMask）が地面の雲の影と同じ所・同じ幅で薄め、使い回しても毎フレーム作ったテクスチャと同じに見えることを確かめる。
import { describe, expect, test } from 'vitest';
import { coverCut, daySky, windAngle, CLOUD_MIX, SKY, Clouds } from '../../src/render/clouds';
import { Camera } from '../../src/render/camera';

// 重いループの中で import した値を読まないよう、ローカル変数にコピーする（AGENTS.md）。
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

describe('日の影を薄める雲の影のテクスチャ', () => {
  type Inner = { started: boolean; cov: number; k: number; night: number; ang: number; spd: number; offX: number; offY: number; shown: number; maskAt: unknown; maskImg: { data: Uint8ClampedArray } | null; mask: { width: number; height: number; x0: number; y0: number; kx: number; ky: number; fade: number }; maskBuilds: number; drift(dt: number): void };
  const W = 1600, H = 900;
  /** 引き伸ばして描く時と同じ、なめらかな読み方での濃さ。 */
  const smooth = (c: Inner, x: number, y: number): number => {
    const img = c.maskImg!, mk = c.mask!, iw = mk.width, ih = mk.height;
    const fx = (x - mk.x0) * mk.kx - 0.5, fy = (y - mk.y0) * mk.ky - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
    const at = (a: number, b: number) => img.data[(Math.min(ih - 1, Math.max(0, b)) * iw + Math.min(iw - 1, Math.max(0, a))) * 4 + 3] / 255;
    return ((at(ix, iy) * (1 - ax) + at(ix + 1, iy) * ax) * (1 - ay) + (at(ix, iy + 1) * (1 - ax) + at(ix + 1, iy + 1) * ax) * ay) * mk.fade;
  };
  const sky = (c: Inner, spd: number) => { Object.assign(c, { started: true, cov: 0.5, k: 0.36, night: 1, ang: 0.7, spd }); c.drift(0); };

  test('雲の量が変わる間も、使い回したテクスチャの縁は作り直したテクスチャとほぼ同じ', () => {
    const cam = new Camera();
    cam.w = W; cam.h = H; cam.fit(H); cam.x = 3000; cam.y = 1500; cam.angle = cam.aim();
    const R = new Clouds(), F = new Clouds(), r = R as unknown as Inner, f = F as unknown as Inner;
    sky(r, 24);
    let max = 0;
    for (let i = 0; i < 120; i++) {
      // 春と夏の晴れや天候の移り変わりのように、雲の量がゆっくり増える。
      r.cov += 0.00005;
      r.drift(0);
      Object.assign(f, { started: true, cov: r.cov, k: r.k, night: r.night, ang: r.ang, spd: r.spd, offX: r.offX, offY: r.offY, shown: r.shown, maskAt: null });
      R.sunMask(cam, W, H);
      F.sunMask(cam, W, H);
      for (let y = 15; y < H; y += 30) for (let x = 15; x < W; x += 30) max = Math.max(max, Math.abs(smooth(r, x, y) - smooth(f, x, y)));
    }
    expect(max).toBeLessThan(0.05);
  });

});

