// 地面を流れる雲の影（設計書 §24「空」）：雲の量は天候と日で決まり、晴れでも雲ひとつない日がある。描画の側の決まりだが、量の決め方と、
// 日の影を薄める雲の影のテクスチャ（sunMask）が地面の雲の影と同じ所・同じ幅で薄め、使い回しても毎フレーム作ったテクスチャと同じに見えることを確かめる。
import { describe, expect, test } from 'vitest';
import { coverCut, daySky, windAngle, texData, CLOUD_MIX, CLOUD_TEX, CLOUD_SOFT, CLOUD_SHARP, SKY, Clouds } from '../../src/render/clouds';
import { Camera } from '../../src/render/camera';
import { newGame } from '../helpers/game';

// 重いループの中で import した値を読まないよう、ローカル変数にコピーする（AGENTS.md）。
const MIX = CLOUD_MIX, TEXN = CLOUD_TEX, SOFT = CLOUD_SOFT, SHARP = CLOUD_SHARP;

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
  /**
   * 地面の雲の影（仕上げのシェーダー）の濃さ 0..1。仕上げと同じく、模様を重ねて切り目でやわらかく切った値を画面の 4 分の 1 のテクスチャ（sky）の
   * 点ごとに求め、なめらかに読んでから変わり目を狭める。
   */
  const ground = (p: ReturnType<Clouds['params']>, tex: Uint8Array, w: number, h: number) => {
    const read = (ch: number, u: number, v: number) => {
      const fx = u * TEXN - 0.5, fy = v * TEXN - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
      const at = (a: number, b: number) => tex[((((b % TEXN) + TEXN) % TEXN) * TEXN + (((a % TEXN) + TEXN) % TEXN)) * 4 + ch] / 255;
      return (at(ix, iy) * (1 - ax) + at(ix + 1, iy) * ax) * (1 - ay) + (at(ix, iy + 1) * (1 - ax) + at(ix + 1, iy + 1) * ax) * ay;
    };
    const sw = Math.ceil(w / 4), sh = Math.ceil(h / 4), soft = new Float32Array(sw * sh);
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
      const sx = (i + 0.5) / sw, sy = (j + 0.5) / sh;
      const a = read(0, sx * p.u[0] + sy * p.u[1] + p.u[2], sx * p.v[0] + sy * p.v[1] + p.v[2]);
      const b = read(1, sx * p.u2[0] + sy * p.u2[1] + p.u2[2], sx * p.v2[0] + sy * p.v2[1] + p.v2[2]);
      const t = Math.min(1, Math.max(0, (b + (a - b) * MIX - (p.cut - SOFT)) / (2 * SOFT)));
      soft[j * sw + i] = t * t * (3 - 2 * t);
    }
    return (x: number, y: number): number => {
      const fx = (x / w) * sw - 0.5, fy = (y / h) * sh - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
      const at = (i: number, j: number) => soft[Math.min(sh - 1, Math.max(0, j)) * sw + Math.min(sw - 1, Math.max(0, i))];
      const s = (at(ix, iy) * (1 - ax) + at(ix + 1, iy) * ax) * (1 - ay) + (at(ix, iy + 1) * (1 - ax) + at(ix + 1, iy + 1) * ax) * ay;
      return Math.min(1, Math.max(0, (s - 0.5) * SHARP + 0.5));
    };
  };
  const sky = (c: Inner, spd: number) => { Object.assign(c, { started: true, cov: 0.5, k: 0.36, night: 1, ang: 0.7, spd }); c.drift(0); };

  test.each([[W, H], [W * 2, H * 2]])('物の影は、地面の雲の影と同じ所で、同じ狭い幅で薄れる（%i×%i）', (W, H) => {
    const cam = new Camera();
    cam.w = W; cam.h = H; cam.fit(H); cam.x = 3000; cam.y = 1500; cam.angle = cam.aim();
    const C = new Clouds(), c = C as unknown as Inner;
    sky(c, 24);
    c.cov = 0.3;
    C.sunMask(cam, W, H);
    const fade = c.mask.fade, at = ground(C.params(cam, W, H), texData(), W, H);
    // 地面の影の外（まわり R ピクセルまで日なた）では薄めず、内（まわりまで影）ではすっかり薄める。変わり目の中は地面と同じ濃さに近い。
    // ピクセルの細かい画面では、模様も縁も同じ割合で大きく映るので、R も同じ割合で広げる。
    const R = 3 * (W / 1600);
    let out = 0, inn = 0, edge = 0, sum = 0;
    for (let y = 7; y < H; y += 9) for (let x = 7; x < W; x += 9) {
      let lo = 1, hi = 0;
      for (const [dx, dy] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) { const v = at(x + dx, y + dy); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const got = smooth(c, x, y) / fade, g = at(x, y);
      if (hi === 0) { out++; expect(got).toBeLessThan(0.02); expect(C.coverAt(x, y)).toBe(0); }
      else if (lo === 1) { inn++; expect(got).toBeGreaterThan(0.98); }
      else { edge++; sum += Math.abs(got - g); }
    }
    expect(out).toBeGreaterThan(100);
    expect(inn).toBeGreaterThan(100);
    expect(edge).toBeGreaterThan(20);
    expect(sum / edge).toBeLessThan(0.06);
  });

  test('カメラと雲が動いても、毎フレーム作り直したテクスチャとほぼ同じ濃さで、作り直すのはたまにだけ', () => {
    const cam = new Camera();
    cam.w = W; cam.h = H; cam.fit(H); cam.x = 3000; cam.y = 1500; cam.angle = cam.aim();
    for (const [spd, walk] of [[24, 0], [24, 70], [52, 70]]) {
      const R = new Clouds(), F = new Clouds(), r = R as unknown as Inner, f = F as unknown as Inner;
      sky(r, spd);
      let sum = 0, max = 0, n = 0;
      const frames = 240;
      for (let i = 0; i < frames; i++) {
        r.drift(1 / 60);
        cam.x += (walk / 60) * 0.8; cam.y += (walk / 60) * 0.6;
        Object.assign(f, { started: true, cov: r.cov, k: r.k, night: r.night, ang: r.ang, spd: r.spd, offX: r.offX, offY: r.offY, shown: r.shown, maskAt: null });
        expect(R.sunMask(cam, W, H)).not.toBeNull();
        F.sunMask(cam, W, H);
        for (let y = 15; y < H; y += 60) for (let x = 15; x < W; x += 60) {
          const e = Math.abs(smooth(r, x, y) - smooth(f, x, y));
          sum += e; max = Math.max(max, e); n++;
        }
      }
      expect(sum / n).toBeLessThan(0.003);
      expect(max).toBeLessThan(0.15);
      expect(r.maskBuilds).toBeLessThan(frames / 3);
    }
  });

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

  test('向きや寄せが変わると作り直し、雲のかからない所は薄めない', () => {
    const cam = new Camera();
    cam.w = W; cam.h = H; cam.fit(H); cam.x = 3000; cam.y = 1500; cam.angle = cam.aim();
    const C = new Clouds(), c = C as unknown as Inner;
    sky(c, 24);
    c.cov = 0.15; // 雲のかからない所もある空
    C.sunMask(cam, W, H);
    C.sunMask(cam, W, H);
    expect(c.maskBuilds).toBe(1);
    cam.angle += Math.PI / 4;
    C.sunMask(cam, W, H);
    expect(c.maskBuilds).toBe(2);
    cam.zoom *= 1.1;
    C.sunMask(cam, W, H);
    expect(c.maskBuilds).toBe(3);
    // 回し終えた後は、動いた時に一度だけ余白を付けて作り直し、その後は使い回す。
    C.sunMask(cam, W, H);
    expect(c.maskBuilds).toBe(3);
    cam.x += 1;
    C.sunMask(cam, W, H);
    cam.x += 1;
    C.sunMask(cam, W, H);
    expect(c.maskBuilds).toBe(4);
    // 画面の四角ごとに、薄める所があるかはテクスチャの点を見て決める。
    let some = 0, none = 0;
    for (let y = 0; y < H; y += 64) for (let x = 0; x < W; x += 64) {
      let any = false;
      for (let v = y; v < y + 64; v += 4) for (let u = x; u < x + 64; u += 4) if (C.coverAt(u, v) > 0) any = true;
      if (any) { some++; expect(C.coversIn(x, y, 64, 64)).toBe(true); }
      // まわり（引き伸ばしてにじむ 1 点）まで雲がなければ、引かない。
      else if (![-20, 84].some((o) => [-20, 32, 84].some((q) => C.coverAt(x + o, y + q) > 0 || C.coverAt(x + q, y + o) > 0))) { none++; expect(C.coversIn(x, y, 64, 64)).toBe(false); }
    }
    expect(some).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(0);
  });
});

test('その日の風（灰の筋の向き）は、冷たい風に引かれず、時が流れる間は止まり（流れ終えたらそろえ）、ふつうに日が変わるとしばらくかけて次の日の風になる', () => {
  const g = newGame();
  const c = new Clouds();
  c.step(g, 1 / 60, 0);
  const day = g.clock.day;
  expect(c.dayWind).toBe(windAngle(g.world.seed, day));
  // 冷たい風が吹くと、雲は引かれて回るが、その日の風は変わらない。
  for (let i = 0; i < 600; i++) c.step(g, 1 / 60, 0, false, c.dayWind + 1.5);
  expect(Math.abs(c.windDir - c.dayWind)).toBeGreaterThan(0.5);
  expect(c.dayWind).toBe(windAngle(g.world.seed, day));
  // 時が流れる間は、日が変わっても止まったまま。流れ終えたら、何日も前の風から移らずに、その日の風にそろえる。
  g.clock.day = day + 3;
  c.step(g, 1 / 60, 0, true);
  expect(c.dayWind).toBe(windAngle(g.world.seed, day));
  c.step(g, 1 / 60, 0);
  expect(c.dayWind).toBe(windAngle(g.world.seed, day + 3));
  expect(c.dayWindMix).toBe(1);
  // ふつうに日が替わった直後は前の日の風が残り、しばらくかけて新しい日の風だけになる（灰の筋と流れが一度に向きを変えない）。
  g.clock.day = day + 4;
  c.step(g, 1 / 60, 0);
  expect(c.dayWind).toBe(windAngle(g.world.seed, day + 4));
  expect(c.prevDayWind).toBe(windAngle(g.world.seed, day + 3));
  expect(c.dayWindMix).toBeLessThan(0.05);
  for (let i = 0; i < 60 * 10; i++) c.step(g, 1 / 60, 0);
  expect(c.dayWindMix).toBeGreaterThan(0.3);
  expect(c.dayWindMix).toBeLessThan(0.7);
  for (let i = 0; i < 60 * 15; i++) c.step(g, 1 / 60, 0);
  expect(c.dayWindMix).toBe(1);
});
