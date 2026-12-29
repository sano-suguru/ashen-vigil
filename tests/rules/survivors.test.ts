import { expect, test } from 'vitest';
import { SURVIVORS, gesture } from '../../src/art/stack/survivors';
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
  expect(SURVIVORS.warder.facing).toBeDefined();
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
