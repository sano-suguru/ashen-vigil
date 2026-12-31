import { expect, test } from 'vitest';
import { PoseCache, fold } from '../../src/art/stack/poses';
import { Model, Part, shadeFigure, tipOf } from '../../src/art/stack/kit';
import { projection } from '../../src/art/stack/projection';
import { SQ } from '../../src/render/stack';

test('立体の向きを変えても、薄い刃の四隅と手前の二点の順序が変わらない', () => {
  for (const w of [14, 16]) for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, c = Math.cos(a), s = Math.sin(a), W = Math.ceil(Math.SQRT2 * w) + 4;
    const { center, cells } = projection(w, a, W);
    const expected = new Int32Array(cells.length);
    for (let y = -center, offset = 0; y <= center; y++) for (let x = 0; x < W; x++) {
      function cell(u: number, v: number) {
        const k = x + u - W / 2, h = (y + v) / SQ;
        const X = Math.floor(w / 2 + (k * c + h * s)), Y = Math.floor(w / 2 + (h * c - k * s));
        const inBounds = X >= 0 && X < w && Y >= 0 && Y < w;
        return { id: inBounds ? Y * w + X : -1, z: inBounds ? (Y + 0.5 - w / 2) * c + (X + 0.5 - w / 2) * s : -Infinity };
      }
      const main = [cell(0.5, 0.25), cell(0.5, 0.75)].sort((p, q) => q.z - p.z);
      expected[offset++] = main[0].id; expected[offset++] = main[1].id;
      for (const v of [0.2, 0.8]) for (const u of [0.2, 0.8]) expected[offset++] = cell(u, v).id;
    }
    expect(cells).toEqual(expected);
  }
});

test('外れた刃、奥の目、透ける衣。高さと素材が違う姿で投影表を使い回せる', () => {
  function bake(height: number, veil: boolean) {
    const ramp = [1, 2, 3, 4] as const;
    const m = new Model(1, [{ r: [...ramp] }, { r: [...ramp], flat: 1 }, { r: [...ramp], dither: veil }, { r: [...ramp] }], 8, height);
    m.box(Part.Body, -4, -2, 5, 4, 0, 13, 1);
    m.box(Part.Extra, -5, 2, 5, 5, 3, 15, 2);
    m.cap(Part.ItemR, [6.5, 0, 1], [6.5, 0, height - 1], 0.8, 3, true);
    const { pixels } = shadeFigure(m, 0);
    return [1, 2, 3].map(n => pixels.filter(c => (c >> 3) === n).length);
  }
  const body = bake(17, false), veil = bake(28, true);
  expect(veil[0]).toBeGreaterThan(body[0]);
  expect(veil[1]).toBeLessThan(body[1]);
  expect(veil[2]).toBeGreaterThan(body[2]);
  expect(bake(17, false)).toEqual(body);
});

test('立体を畳んで広げても、先端の位置、刃や目の一画素、陰影が全方向で一致する', () => {
  const cache = new PoseCache(1 << 20);
  const fresh = (r: number) => new Model(r,[{r:[0,0,0,0]},{r:[5,7,9,11]},{r:[13,15,17,19], dither:true}],14,45);
  const thin = fresh(1.95), large = fresh(2.1), empty = fresh(1);
  thin.ell(Part.Head,[5,-3,23],2.5,2,3.4,1);
  thin.cap(Part.ItemR,[1,0,16],[-13.8,-12,30],0.6,2,true);
  thin.feature([5,0,24],[0,1,0],2);
  thin.box(Part.Body,10,-13,14,14,0,38,1);
  large.box(Part.Extra,-13,-13,13,13,1,44,2);
  const models = [thin,large,empty];
  const need = models.map(m => fold(m));
  models.forEach((m,i) => { cache.put(String(i),need[i]); m.sections=undefined; });
  for (let j=0; j<16; j++) models.forEach((original,i) => {
    const a = Math.PI*j/8, ref = shadeFigure(original,a);
    cache.draw(String(i),() => { throw Error('姿を作り直した'); },m => {
      expect(tipOf(m)).toEqual(tipOf(original));
      const p = shadeFigure(m,a);
      expect([p.ax,p.ay,p.width,p.height]).toEqual([ref.ax,ref.ay,ref.width,ref.height]);
      expect(p.pixels.every((v,k) => v===ref.pixels[k])).toBe(true);
    });
  });
  expect(cache.bytes).toBeLessThan(large.mat.length*3);
  const tight = new PoseCache(need[0].cells.byteLength+need[0].runs.byteLength+2000);
  tight.put('thin',need[0]); expect(tight.has('thin')).toBe(true);
  tight.put('large',need[1]); expect(tight.bytes).toBeLessThanOrEqual(tight.limit);
  tight.put('empty',need[2]); expect(tight.has('empty')).toBe(true);
});
