import { expect, test } from 'vitest';
import { MODEL_VARIANTS, buildModel } from '../../src/art/models';
import { CAM_BASE } from '../../src/game/constants';
import { footprint } from '../../src/game/footprint';
import { FIELDSET } from '../../src/world/land/fieldset';
import { HIGHHOLD } from '../../src/world/land/highhold';
import { buildZone } from '../../src/game/places';
import { NOTES } from '../../src/game/story';
import { model } from '../../src/render/stack';
import { SNOW_STEPS } from '../../src/render/snow';
import { mosaicWear } from '../../src/render/mosaic';
import { TESTIMONIES, testimony } from '../../src/world/land/testimony';
import { propScale } from '../../src/world/zone';

test('手記の絵は文と対応し、色を落として上・正面・横から見ても同じ形の組がない', () => {
  const seen = new Map<string, string>();
  expect([...TESTIMONIES].sort()).toEqual(Object.keys(NOTES).sort());
  expect(TESTIMONIES.length).toBe(MODEL_VARIANTS.testimony);
  for (const [v, id] of TESTIMONIES.entries()) {
    const { label, look } = testimony(id);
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
  expect(bed.look).toEqual(testimony('md-bed').look);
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

test('細長い骨の束も、踏み越えられる馬の骨も、最初の視点で籠や首輪を覆わない', () => {
  for (const [id, note, kind, v] of [
    ['valleymid', 'valleymid-b', 'highhold', HIGHHOLD.BUNDLE],
    ['wolfden', 'den-name', 'fieldset', FIELDSET.horsebones],
  ] as const) {
    const z = buildZone(id, 42), s = z.spots.find(p => p.data === note)!;
    const a = CAM_BASE, f = footprint(kind + ':' + v)!;
    expect(f.height).toBeGreaterThan(f.reach);
    const blockers = [...z.props, ...z.decor].filter(p => p.kind === kind && p.variant === v);
    expect(blockers.length).toBeGreaterThan(0);
    for (const p of blockers) {
      const dx = p.x - s.x, dy = p.y - s.y;
      const y = Math.sin(a) * dx + Math.cos(a) * dy;
      if (y > 0 && y < 2 * f.height) expect(Math.abs(Math.cos(a) * dx - Math.sin(a) * dy), id).toBeGreaterThan(f.reach);
    }
  }
});

test.each([
  [321, 'quarrymid', 'quarrymid-b'], [9377, 'quarrymid', 'quarrymid-b'], [11, 'chapeldeep', 'cl-turn'],
] as const)('荷降ろし場の梁や当番表の裏に手記の物を隠さない %i %s', (seed, id, key) => {
  const z = buildZone(id, seed), s = z.spots.find(q => q.data === key)!;
  const a = CAM_BASE;
  for (const p of z.props) {
    if (p.hidden) continue;
    const dx = p.x - s.x, dy = p.y - s.y;
    if (Math.abs(dx) > 200 || Math.abs(dy) > 200) continue;
    const along = Math.sin(a) * dx + Math.cos(a) * dy;
    const f = footprint(p.kind + ':' + p.variant);
    if (f && along > 0 && along < 2 * (f.height - 10)) expect(Math.abs(Math.cos(a) * dx - Math.sin(a) * dy), p.kind + ':' + p.variant).toBeGreaterThan(f.reach);
  }
});

test.each(['valley-diggers', 'valley-wing', 'tower-lock', 'tower-stars', 'tower-wing'] as const)('真冬も手前に払った雪の内側で文字や星が消えない %s', key => {
  const v = testimony(key).look[1];
  const dry = model('testimony', v, false), winter = model('testimony', v, SNOW_STEPS);
  let rim = 0, bare = 0;
  for (let y = 0; y < dry.d; y++) for (let x = 0; x < dry.w; x++) {
    for (let z = dry.h - 1; z >= 0; z--) {
      const ground = dry.get(x, y, z);
      if (!ground) continue;
      const changed = ground !== winter.get(x, y, z);
      if (x >= 8 && x <= 23 && y >= 7 && y <= 16) {
        expect(changed, `${x},${y}`).toBe(false);
        bare++;
      } else if (changed) rim++;
      break;
    }
  }
  expect(bare).toBeGreaterThan(100);
  expect(rim).toBeGreaterThan(0);
});
