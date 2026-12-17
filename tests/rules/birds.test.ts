// 地面の小鳥（設計書 §10「地面の小鳥」）：昼、畑の跡・森の縁の草地・集落の地面に群れがいて、近づくと飛び立ち、しばらくして誰もいなければ降りてくる。
// 描画の側の決まりだが、置き場所の決め方と、飛び立つ・降りる流れだけを確かめる。
import { describe, expect, test } from 'vitest';
import { birdSky, flockAt, Birds, FLY, SHY, type BirdLand, type Flock, type Shy } from '../../src/render/birds';
import { G_FIELD, G_GRASS, G_FOREST, G_VILLAGE, G_ROAD } from '../../src/world/world';
import { B_FARM, B_ASH } from '../../src/world/terrain';

const land = (ground: (x: number, y: number) => number, o: Partial<BirdLand> = {}): BirdLand => ({
  groundAt: ground, biomeAt: () => B_FARM, blightAt: () => false, freeAt: () => true, ...o,
});
const summer = birdSky({ season: 1, weather: 'clear', dk: 0 });

/** 40×40 のマスに置かれた群れ。 */
function flocks(l: BirdLand, sky = summer, season = 1): Flock[] {
  const out: Flock[] = [];
  for (let iy = 0; iy < 40; iy++) for (let ix = 0; ix < 40; ix++) { const f = flockAt(l, ix, iy, season, sky); if (f) out.push(f); }
  return out;
}

describe('地面の小鳥', () => {
  test('昼に出て、夜・雨・嵐の日は出ない。冬は少ない', () => {
    expect(summer).toBeGreaterThan(0);
    expect(birdSky({ season: 1, weather: 'clear', dk: 0.8 })).toBe(0);
    expect(birdSky({ season: 1, weather: 'rain', dk: 0 })).toBe(0);
    expect(birdSky({ season: 1, weather: 'storm', dk: 0 })).toBe(0);
    expect(birdSky({ season: 3, weather: 'clear', dk: 0 })).toBeLessThan(summer);
  });

  test('畑の跡に多く、ただの草地に少なく、道・灰の荒野・穢れた地面・歩けない所にはいない', () => {
    const field = flocks(land(() => G_FIELD)).length, grass = flocks(land(() => G_GRASS)).length;
    expect(field).toBeGreaterThan(grass);
    expect(grass).toBeGreaterThan(0);
    expect(flocks(land(() => G_ROAD))).toHaveLength(0);
    expect(flocks(land(() => G_FIELD, { biomeAt: () => B_ASH }))).toHaveLength(0);
    expect(flocks(land(() => G_FIELD, { blightAt: () => true }))).toHaveLength(0);
    expect(flocks(land(() => G_FIELD, { freeAt: () => false }))).toHaveLength(0);
  });

  test('森の縁の草地は鶸、畑の跡は雲雀、集落は雀。森の縁の草地はただの草地より多い', () => {
    // 縦の帯ごとに草地と森を交互にする（どの草地の点も 70 以内に森がある）。
    const edge = land((x) => (Math.floor(x / 100) % 2 ? G_FOREST : G_GRASS));
    const ef = flocks(edge);
    expect(ef.length).toBeGreaterThan(0);
    expect(ef.every((f) => f.kind === 'finch')).toBe(true);
    expect(ef.length * 2).toBeGreaterThan(flocks(land(() => G_GRASS)).length);
    expect(flocks(land(() => G_FIELD)).every((f) => f.kind === 'lark')).toBe(true);
    expect(flocks(land(() => G_VILLAGE)).every((f) => f.kind === 'sparrow')).toBe(true);
  });

  test('一様に散らばらない：濃い所と何もない所がある', () => {
    // 5×5 マスのブロックごとの群れの数が、ブロックによって大きく違う。
    const l = land(() => G_FIELD), n: number[] = [];
    for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
      let c = 0;
      for (let iy = 0; iy < 5; iy++) for (let ix = 0; ix < 5; ix++) if (flockAt(l, bx * 5 + ix, by * 5 + iy, 1, summer)) c++;
      n.push(c);
    }
    expect(Math.max(...n) - Math.min(...n)).toBeGreaterThanOrEqual(8);
  });

  test('空が暗くなると、群れは減るだけで、別の所に湧かない', () => {
    const l = land(() => G_FIELD), half = summer * 0.5;
    for (let iy = 0; iy < 30; iy++) for (let ix = 0; ix < 30; ix++) {
      if (flockAt(l, ix, iy, 1, half)) expect(flockAt(l, ix, iy, 1, summer)).not.toBeNull();
    }
  });

  test('冬は群れが大きい', () => {
    const l = land(() => G_FIELD), sum = (fs: Flock[]) => fs.reduce((a, f) => a + f.n, 0) / fs.length;
    expect(sum(flocks(l, summer, 3))).toBeGreaterThan(sum(flocks(l, summer, 1)));
  });

  test('近づくと飛び立ち、去り、しばらくして誰もいなければ降りてくる', () => {
    const b = new Birds(), f: Flock = { x: 100, y: 100, kind: 'lark', n: 4, seed: 0.3 };
    const far: Shy[] = [], near: Shy[] = [[120, 100, SHY * SHY]];
    b.step(0.1);
    expect(b.visit(1, f, far)?.st).toBe('ground'); // 画面に入ったばかりの群れは地面にいる
    b.sweep();
    b.step(0.1);
    const s = b.visit(1, f, near)!;
    expect(s.st).toBe('up');
    expect(Math.cos(s.ang)).toBeLessThan(0); // 近づいた者から離れる向きへ
    b.sweep();
    let t = 0;
    while (t < FLY + 0.2) { b.step(0.1); t += 0.1; b.visit(1, f, near); b.sweep(); }
    expect(b.visit(1, f, near)).toBeNull(); // 去った
    // そばに人がいる間は降りてこない。
    for (let i = 0; i < 1000; i++) { b.step(0.1); b.visit(1, f, near); b.sweep(); }
    b.step(0.1);
    expect(b.visit(1, f, near)).toBeNull();
    b.sweep();
    b.step(0.1);
    expect(b.visit(1, f, far)?.st).toBe('down');
    b.sweep();
    for (let i = 0; i < 30; i++) { b.step(0.1); b.visit(1, f, far); b.sweep(); }
    b.step(0.1);
    expect(b.visit(1, f, far)?.st).toBe('ground');
  });

  test('画面の中で日が暮れると飛び去り、朝に群れが来ると降りてくる', () => {
    const b = new Birds(), f: Flock = { x: 0, y: 0, kind: 'lark', n: 3, seed: 0.5 };
    b.step(0.1); b.visit(2, f, []); b.sweep();
    b.step(0.1);
    expect(b.visit(2, null, [])?.st).toBe('up');
    b.sweep();
    for (let i = 0; i < 30; i++) { b.step(0.1); b.visit(2, null, []); b.sweep(); }
    b.step(0.1);
    expect(b.visit(2, null, [])).toBeNull();
    b.sweep();
    // 群れのいないマスも記録しているので、来た時は降りてくる（急に湧かない）。
    for (let i = 0; i < 700; i++) { b.step(0.1); b.visit(2, null, []); b.sweep(); }
    b.step(0.1);
    expect(b.visit(2, f, [])?.st).toBe('down');
  });
});
