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

test.each([
  ['swordsdeep', 'wd-hole', 'crawl', 9377], ['swordsdeep', 'wd-price', 'slit', 6],
  ['cryptmid', 'cryptmid-b', 'protest', 9377], ['manormid', 'manormid-b', 'serve', 9377],
] as const)('仕掛けが開いても閉じても手記の中央を覆わない %s・%s', (id, name, blocker, seed) => {
  const z = buildZone(id, seed);
  const q = z.spots.find(s => s.data === name)!, door = z.spots.find(s => s.id === blocker)!;
  expect(door.look).toBeDefined();
  const dx = door.x - q.x, dy = door.y - q.y;
  const side = Math.abs(dx * Math.cos(CAM_BASE) - dy * Math.sin(CAM_BASE));
  const front = dx * Math.sin(CAM_BASE) + dy * Math.cos(CAM_BASE);
  for (const look of [door.look, door.before, door.after, door.other]) if (look) {
    const f = footprint(look[0] + ':' + look[1])!;
    expect(f).toBeTruthy();
    if (front > 0 && front * 0.5 < f.height) expect(side, look[0]).toBeGreaterThan(f.reach);
  }
});

test('発掘の日誌は手前の崖上の木から外す。木の根元と紙は同じ高さにない', () => {
  const z = buildZone('valley', 42), q = z.spots.find(s => s.data === 'valley-diggers')!;
  const h = z.cliffs.lift(q.x, q.y);
  const trees = z.props.filter(p => p.kind === 'tree' && !p.hidden && z.cliffs.lift(p.x, p.y) > h + 30);
  expect(trees.length).toBeGreaterThan(0);
  for (const p of trees) {
    const dx = p.x - q.x, dy = p.y - q.y;
    const front = dx * Math.sin(CAM_BASE) + dy * Math.cos(CAM_BASE);
    if (front > 0 && front * 0.5 < z.cliffs.lift(p.x, p.y) - h + 60) {
      expect(Math.abs(dx * Math.cos(CAM_BASE) - dy * Math.sin(CAM_BASE))).toBeGreaterThan(19);
    }
  }
});

test.each([42, 9377, 9999])('戸の開かない村では、墓の列と離れた大工の仕事場で釘箱を読む %i', seed => {
  const z = buildZone('shutvillage', seed), box = z.spots.find(q => q.data === 'shut-count')!;
  const bench = z.props.find(p => p.kind === 'fieldset' && p.variant === FIELDSET.joiner && !p.hidden)!;
  expect(bench).toBeDefined();
  const d = Math.hypot(bench.x - box.x, bench.y - box.y);
  expect(d).toBeGreaterThan(52);
  expect(d).toBeLessThan(175);
  expect(z.fits(box.x, box.y, 12)).toBe(true);
  expect(z.props.some(p => p.kind === 'gravestone' && Math.hypot(p.x - box.x, p.y - box.y) < 80)).toBe(false);
});

test.each([24, 27])('宿の裏口で閂を押す前も後も宿賃の櫃が見え、扉と別に触れる %i', seed => {
  const z = buildZone('innmid', seed);
  const room = z.mark('y'), door = z.spots.find(s => s.id === 'hook')!;
  const q = z.spots.find(s => s.kind === 'chest' && Math.hypot(s.x - room.x, s.y - room.y) < 162)!;
  const dx = door.x - q.x, dy = door.y - q.y;
  expect(Math.hypot(dx, dy)).toBeGreaterThan(46);
  const side = Math.abs(dx * Math.cos(CAM_BASE) - dy * Math.sin(CAM_BASE));
  if (dx * Math.sin(CAM_BASE) + dy * Math.cos(CAM_BASE) > 0) {
    for (const look of [door.look, door.after]) if (look) {
      expect(side).toBeGreaterThan(footprint(look[0] + ':' + look[1])!.reach + 7);
    }
  }
});

test.each([2, 20, 123456])('塩蔵に下りる口の聖像は台座より肩が広い。隣の櫃を肩越しに探させない %i', seed => {
  const z = buildZone('marsh', seed), p = z.mark('drowned');
  const q = z.spots.find(s => s.kind === 'chest' && Math.hypot(s.x - p.x, s.y - p.y) < 246)!;
  expect(q).toBeDefined();
  const saints = z.props.filter(t => !t.hidden && t.kind === 'saint' && Math.hypot(t.x - p.x, t.y - p.y) < 200);
  expect(saints.length).toBeGreaterThan(0);
  for (const t of saints) {
    const dx = t.x - q.x, dy = t.y - q.y;
    const ahead = Math.sin(CAM_BASE) * dx + Math.cos(CAM_BASE) * dy;
    if (ahead > 0 && ahead * 0.5 < 90) expect(Math.abs(Math.cos(CAM_BASE) * dx - Math.sin(CAM_BASE) * dy)).toBeGreaterThan(32);
  }
});
