import { expect, test } from 'vitest';
import { buildModel, MODEL_VARIANTS } from '../../src/art/models';
import { Game } from '../../src/game/game';
import { spot } from '../../src/game/paths/wayside';
import { loadGame, saveGame } from '../../src/game/save';
import { deepen, spotLook, spotShown, useSpot } from '../../src/game/spots';
import { KEEPS } from '../../src/game/story';
import { BELONGINGS, belonging, type Belonging } from '../../src/world/land/belongings';

const site: Record<Belonging, string> = {
  ledger: 'fort', ring: 'swords', key: 'marsh', doll: 'inn', tooth: 'quarry', lens: 'tower', seal: 'city',
};

test('拾える品と持ち去った跡は、どれも色を抜いても違う姿になる', () => {
  expect([...BELONGINGS].sort()).toEqual(Object.keys(KEEPS).sort());
  const seen = new Set<string>();
  for (const name of ['belonging', 'offering'] as const) {
    for (let v = 0; v < MODEL_VARIANTS[name]; v++) {
      const m = buildModel(name, v), bits = new Uint8Array(m.w * m.h);
      for (let z = 0; z < m.h; z++) for (let x = 0; x < m.w; x++) for (let y = 0; y < m.d; y++) {
        if (m.get(x, y, z)) bits[x + m.w * z] = 1;
      }
      expect(bits.reduce((a, b) => a + b, 0)).toBeGreaterThan(30);
      const key = bits.join('');
      expect(seen.has(key), name + v).toBe(false);
      seen.add(key);
    }
  }
});

test.each(BELONGINGS)('%s は拾ってから読み直しても、一段深い夜に入っても跡だけが残る', id => {
  const g = new Game({ seed: 42 });
  g.enter(site[id]);
  const p = spot(g, id), { look, after } = belonging(id);
  expect(spotLook(g, p)).toEqual(look);
  expect(g.zone.fits(p.x, p.y, 6)).toBe(true);
  useSpot(g, p);
  expect(spotLook(g, p)).toEqual(after);
  const z = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(spotLook(z, spot(z, id))).toEqual(after);
  deepen(z); z.enter(site[id]);
  const empty = spot(z, id);
  expect(spotShown(z, empty)).toBe(false);
  expect(spotLook(z, empty)).toEqual(after);
  expect(z.flags['got:' + id]).toBe(1);
});
