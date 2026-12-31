import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { buildZone } from '../../src/game/places';
import { run } from '../helpers/game';

test('屋根の下に二本の通路があり、棺・石台と柱では止まる。沼では木や岩も避ける', () => {
  for (const id of ['home', 'chapel']) for (const seed of [1, 3, 26, 31, 42]) {
    const z = buildZone(id, seed), gate = z.props.find(p => p.kind === 'lychgate')!;
    const { x, y } = gate;
    for (const d of [-21, 21]) {
      const clear = Array.from({ length: 105 }, (_, i) => z.fits(x + d, y + i - 52, 6));
      expect(clear.every(Boolean), `${id} ${seed} 側道 ${d}`).toBe(true);
      expect(z.sees(x + d, y - 44, x + d, y + 44)).toBe(true);
    }
    for (const d of [-41, 0, 41]) {
      expect(z.fits(x + d, y - 17, 6)).toBe(false);
      expect(z.sees(x + d, y - 44, x + d, y + 44)).toBe(false);
    }
  }
});

test('聖堂で起きた位置から門に触れ、棺の脇を抜ける。反対側からも戻れる', () => {
  const g = new Game({ seed: 42 });
  g.enter('home');
  const { hero: h } = g, { x, y } = g.zone.mark('gate');
  expect(h.x).toBe(x); expect(h.y).toBe(y - 46);
  run(g, 1, { use: true });
  expect(g.asks.some(a => a.kind === 'travel' && a.id === 'gate')).toBe(true);
  g.asks.length = 0;
  run(g, 12, { mx: -1 });
  run(g, 57, { my: 1 });
  expect(h.y - y).toBeGreaterThan(48);
  run(g, 24, { mx: 1 });
  run(g, 57, { my: -1 });
  expect(h.x - x).toBeGreaterThan(14);
  expect(h.y - y).toBeLessThan(-39);
  g.revive(); run(g, 61);
  expect(g.zone.fits(h.x, h.y, 6)).toBe(true);
  expect(g.near?.spot?.id).toBe('gate');
});
