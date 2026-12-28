import { expect, test } from 'vitest';
import { MODEL_VARIANTS, buildModel } from '../../src/art/models';
import { buildZone } from '../../src/game/places';
import { NOTES } from '../../src/game/story';
import { mosaicWear } from '../../src/render/mosaic';
import { TESTIMONIES, testimony } from '../../src/world/land/testimony';
import { propScale } from '../../src/world/zone';

test('手記の絵は文と対応し、色を落として上・正面・横から見ても同じ形の組がない', () => {
  const seen = new Map<string, string>();
  expect(TESTIMONIES.length).toBe(MODEL_VARIANTS.testimony);
  for (const [v, id] of TESTIMONIES.entries()) {
    const { label, look } = testimony(id)!;
    expect(NOTES[id]?.text, id).toBeTruthy();
    expect(look.slice(0, 2)).toEqual(['testimony', v]);
    expect(label).not.toBe('調べる');
    const m = buildModel('testimony', v), { w, d, h } = m;
    const top = new Uint8Array(w * d), front = new Uint8Array(w * h), end = new Uint8Array(d * h);
    for (let z = 0; z < h; z++) for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
      if (!m.get(x, y, z)) continue;
      top[x + y * w] = front[x + z * w] = end[y + z * d] = 1;
    }
    expect(top.reduce((a, b) => a + b, 0) * propScale(look[0], v) ** 2, id).toBeGreaterThan(120);
    const shape = [top.join(''), front.join(''), end.join('')].join('/');
    expect(seen.get(shape), id).toBeUndefined();
    seen.set(shape, id);
  }
});

test.each([42, 9377, 123456])('崖・柵・櫃と重なっていた手記を読むための足場を確保する %s', seed => {
  for (const id of ['swordsdeep', 'abbeydeep', 'valleydeep', 'windgraves', 'namestore', 'hospice', 'bridge']) {
    const z = buildZone(id, seed);
    for (const s of z.spots.filter(s => s.kind === 'note')) {
      expect(z.fits(s.x, s.y, 12), id + '/' + s.data).toBe(true);
      for (const other of z.spots) if (other !== s) expect(Math.hypot(s.x - other.x, s.y - other.y), id + '/' + s.data).toBeGreaterThanOrEqual(46);
      if (s.data === 'vd-drum') {
        const h = z.cliffs.lift(s.x, s.y);
        for (let i = 0; i < 8; i++) {
          const a = (i + 0.5) * Math.PI / 4;
          for (let d = 16; d < 80; d += 4) {
            const diff = z.cliffs.lift(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d) - h;
            expect(diff - d * 0.5).toBeLessThan(1);
          }
        }
      }
    }
  }
});

test.each([42, 9377, 123456])('寝台の移動に合わせて、煤の下に隠れた模様が戸口から寝台まで続く %s', seed => {
  const z = buildZone('manordeep', seed), door = z.mark('nurseryDoor');
  const bed = z.spots.find(s => s.data === 'md-bed')!;
  expect(bed.look).toEqual(testimony('md-bed')!.look);
  const dx = bed.x - door.x, dy = bed.y - door.y, len = Math.hypot(dx, dy);
  const finish = mosaicWear(z, () => true)!;
  const red = (t: number, offset: number) => {
    const rgb = [110, 100, 90];
    finish(door.x + t * dx - dy / len * offset, door.y + t * dy + dx / len * offset, 0.5, rgb);
    return rgb[0];
  };
  for (const t of [0.2, 0.45, 0.66, 0.85]) {
    expect(red(t, 0)).toBeGreaterThan(Math.min(red(t, -42), red(t, 42)) + 20);
  }
});
