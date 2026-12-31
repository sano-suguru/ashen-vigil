import { expect, test } from 'vitest';
import { SURVIVORS, gesture } from '../../src/art/stack/survivors';
import { CITYSET, WICKET_FRAMES } from '../../src/world/land/cityset';
import { buildModel } from '../../src/art/models';
import { footprint } from '../../src/game/footprint';
import { Game } from '../../src/game/game';
import { NO_INTENT } from '../../src/game/types';
import { FIELDSET } from '../../src/world/land/fieldset';
import { Flow } from '../../src/game/flow';
import { buildZone } from '../../src/game/places';
import { PEOPLE } from '../../src/game/story';

test('各地の話者に専用の姿を割り当て、合流前後は同じ人の顔と体格で仕事を替える', () => {
  const ids = ['home', 'field', 'fort', 'marsh', 'high', 'city'].flatMap(id =>
    buildZone(id, 42).spots.filter(s => s.kind === 'npc').map(s => s.data));
  expect(ids.sort()).toEqual(Object.keys(PEOPLE).sort());
  expect(ids).toEqual(Object.keys(SURVIVORS).sort());
  for (const [there, here] of [['tobias','deserter'], ['vera','miner'], ['nils','ferry'], ['waif','child']]) {
    expect(SURVIVORS[there].look).toBe(SURVIVORS[here].look);
    expect(SURVIVORS[there].draw).not.toBe(SURVIVORS[here].draw);
  }
  expect(new Set(Object.values(SURVIVORS).map(p => p.look)).size).toBe(17);
  expect(SURVIVORS.tollboy.look.age).toBe('child');
  expect(SURVIVORS.waif.look.age).toBe('child');
  expect(SURVIVORS.miner.look.sex).toBe('f');
  expect(SURVIVORS.warder.beats.length).toBe(WICKET_FRAMES);
});

test('名前と色を抜いても姿が重複せず、動きの全コマで道具の先を切らない', () => {
  const silhouettes = new Map<string, string>();
  const clipped = new Set<string>();
  for (const [id, person] of Object.entries(SURVIVORS)) {
    const n = person.beats.length;
    const frames = new Set(Array.from({ length: 701 }, (_, i) => gesture(person, (13 * i) / 700)));
    expect(frames.size, id).toBe(n + 1);
    const shapes = new Set<string>();
    for (const f of frames) {
      const m = person.draw(Math.max(0, f), +(f === -1)), { w, d, h } = m;
      const outline = new Set<number>();
      for (let i = 0; i < m.mat.length; i++) {
        const k = m.mat[i];
        if (!k) continue;
        if (!m.mats[k]) throw new Error(`${id} ${f} 素材${k}`);
        const x = i % w, y = Math.floor(i / w) % d, z = Math.floor(i / (w * d));
        if (x === 0 || x === w - 1 || y === 0 || y === d - 1 || z === h - 1) clipped.add(id);
        outline.add(z * w + x);
        outline.add((h + z) * w + y);
      }
      const signature = [...outline].sort((a, b) => a - b).join(',');
      if (f === 0) {
        expect(silhouettes.get(signature), id).toBeUndefined();
        silhouettes.set(signature, id);
      }
      shapes.add(signature);
    }
    expect(shapes.size, id).toBeGreaterThanOrEqual(5);
  }
  expect([...clipped]).toEqual([]);
});

test('柵、崖、家が重なっていたシードでも立ち位置と話し掛ける所が通じる', () => {
  for (const [id, seed] of [
    ['home', 42], ['field', 42], ['field', 11], ['fort', 1], ['fort', 42], ['fort', 29],
    ['marsh', 42], ['high', 321], ['high', 21], ['city', 9377],
  ] as const) {
    const z = buildZone(id, seed);
    const from = z.mark('in'), flow = new Flow(false, 100000);
    flow.begin(z, from.x, from.y);
    flow.step(z, 1e9);
    for (const q of z.spots.filter(s => s.kind === 'npc')) {
      const message = `${id} ${seed} ${q.data}`;
      expect(z.fits(q.x, q.y, 6), message).toBe(true);
      let ok = false;
      for (let i = 0; i < 16; i++) {
        const x = q.x + Math.cos(i * Math.PI / 8) * 24, y = q.y + Math.sin(i * Math.PI / 8) * 24;
        if (!z.fits(x, y, 7) || !z.sees(x, y, q.x, q.y) || flow.dist(x, y) >= 65535) continue;
        if (z.spots.some(s => s !== q && Math.hypot(s.x - x, s.y - y) < 24)) continue;
        ok = true;
      }
      expect(ok, message).toBe(true);
      if (q.data === 'tobias') {
        const cell = z.props.find(p => p.kind === 'fieldset' && p.variant === FIELDSET.cell && !p.hidden)!;
        expect(Math.hypot(q.x - cell.x, q.y - cell.y)).toBeLessThan(40);
        expect(z.fits(q.x + 12, q.y + 28, 7)).toBe(true);
      }
    }
  }
});

test('石壁の小窓は戸板を動かしても通れる場所を変えず、声と取引をそれぞれの正面から選べる', () => {
  const v = CITYSET.wicket, closed = buildModel('cityset', v);
  const foot = footprint('cityset:' + v)!;
  let farthest = 0;
  for (let i = 1; i < WICKET_FRAMES; i++) {
    const m = buildModel('cityset', v + i);
    expect(footprint('cityset:' + (v + i))!.bits).toEqual(foot.bits);
    farthest = Math.max(farthest, m.vox.reduce((n, c, j) => n + +(c !== closed.vox[j]), 0));
  }
  expect(farthest).toBeGreaterThan(16);

  for (const seed of [13, 27, 30, 42]) {
    const g = new Game({ seed });
    g.enter('city');
    const z = g.zone;
    const wall = z.props.find(p => p.kind === 'cityset' && p.variant === v && !p.hidden)!;
    expect(wall, String(seed)).toBeDefined();
    g.foes = [];
    for (const [id, kind] of [['warder', 'talk'], ['ward', 'trade']]) {
      const s = z.spots.find(q => q.data === id)!;
      expect(z.fits(s.x, s.y + 16, 7)).toBe(true);
      expect(z.blocksShot(s.x, wall.y)).toBe(true);
      g.hero.x = s.x; g.hero.y = s.y + 16;
      g.update({ ...NO_INTENT });
      g.asks.length = 0;
      g.update({ ...NO_INTENT, use: true });
      expect(g.asks).toContainEqual({ id, kind });
    }
  }
});
