// 灯りのゆらぎ（設計書 §10「灯りのゆらぎ」）：火は不規則にゆらいで風で強まり、穢れた祭壇はゆっくり脈打ち、祈りの灯りや家の灯りはほとんど揺れない。
import { describe, expect, test } from 'vitest';
import { flame, breath, waver, seedAt } from '../../src/render/flicker';
import type { LightSource } from '../../src/game/light';

const fire: LightSource = { x: 300, y: 420, z: 12, r: 115, flicker: 1, warm: 1, power: 1, fire: true };
/** t0 から dt ごとに n 回の値。 */
const series = (f: (t: number) => number, n = 2000, dt = 1 / 60, t0 = 10) => Array.from({ length: n }, (_, i) => f(t0 + i * dt));
const spread = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };

describe('灯りのゆらぎ', () => {
  test('火は揺れるが、大きく外れない', () => {
    const v = series((t) => waver(fire, t, 0.5, 0));
    expect(spread(v)).toBeGreaterThan(0.02);
    expect(Math.min(...v)).toBeGreaterThan(0.6);
    expect(Math.max(...v)).toBeLessThan(1.25);
  });

  test('風が強いほど火は大きく揺れる', () => {
    const calm = spread(series((t) => flame(t, 0.3, 0.1))), storm = spread(series((t) => flame(t, 0.3, 1.4)));
    expect(storm).toBeGreaterThan(calm * 1.4);
  });

  test('火は決まった周期で繰り返さない（ずらしても重ならない）', () => {
    const a = series((t) => flame(t, 0.3, 0.5), 600), b = series((t) => flame(t + 2 * Math.PI / 11, 0.3, 0.5), 600);
    const diff = a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
    expect(diff).toBeGreaterThan(0.01);
  });

  test('場所が違う火は、違う揺れ方をする', () => {
    const a = series((t) => waver(fire, t, 0.5, 0), 300), b = series((t) => waver({ ...fire, x: 900 }, t, 0.5, 0), 300);
    expect(a.some((x, i) => Math.abs(x - b[i]) > 0.02)).toBe(true);
    expect(seedAt(300, 420)).toBe(seedAt(300, 420));
  });

  test('穢れた祭壇はゆっくり脈打つ（細かく揺れない）', () => {
    const altar: LightSource = { x: 50, y: 60, z: 10, r: 80, flicker: 0.5, warm: 0, power: 0, color: [0.55, 0.75, 0.35], pulse: true };
    const v = series((t) => waver(altar, t, 1.4, 0), 600);
    expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(0.2);
    // 1/60 秒ごとの変わり方は、火よりずっと小さい。
    const step = (s: number[]) => s.slice(1).reduce((a, x, i) => a + Math.abs(x - s[i]), 0) / (s.length - 1);
    expect(step(v)).toBeLessThan(step(series((t) => waver(fire, t, 1.4, 0), 600)) / 3);
    expect(breath(0, 0.2)).toBeGreaterThanOrEqual(0);
  });

  test('祈りの灯り・浄めた祭壇・家の灯りは、火よりずっと揺れない', () => {
    const prayer: LightSource = { x: 10, y: 10, z: 14, r: 105, flicker: 0.4, warm: 0.8, power: 0.7, color: [1, 0.8, 0.42], night: true };
    const cleansed: LightSource = { ...prayer, flicker: 0.15, color: [0.66, 0.82, 1] };
    const home: LightSource = { x: 10, y: 10, z: 12, r: 62, flicker: 0.3, warm: 0.9, power: 0.35, home: true };
    const f = spread(series((t) => waver(fire, t, 0.5, 0)));
    for (const l of [prayer, cleansed, home]) expect(spread(series((t) => waver(l, t, 1.4, 0)))).toBeLessThan(f * 0.5);
  });

  test('人の持つ松明は、歩いても揺れ方が跳ばない（場所でなく番号でずらす）', () => {
    const torch: LightSource = { ...fire, person: true };
    // 1/60 秒ごとに 3 歩ずつ動いても、揺れはなめらか。
    const v = series((t) => waver({ ...torch, x: 300 + t * 180 }, t, 0.5, 4), 300);
    const jumps = v.slice(1).map((x, i) => Math.abs(x - v[i]));
    expect(Math.max(...jumps)).toBeLessThan(0.08);
  });
});
