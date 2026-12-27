import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { ORIGINS, ORIGIN_IDS, readInscription } from '../../src/game/origins';
import { SKILLS } from '../../src/game/skills';
import { NOTES } from '../../src/game/story';
import { WEAPONS } from '../../src/game/weapons';
import { familyOf, makeItem } from '../../src/game/gear';
import { skillReady } from '../../src/game/hero';
import { foe, run } from '../helpers/game';

test('生前の持ち物を見つける場所は人ごとに違い、書き置きの本文や手がかりは消えない', () => {
  expect(ORIGIN_IDS.map(id => ORIGINS[id].name)).toEqual(['亡国騎士', '近衛兵', '異端審問官', '墓守', '疫病医', '密猟者']);
  for (const id of ORIGIN_IDS) {
    const traces = ORIGINS[id].traces;
    expect(Object.keys(traces).length).toBeGreaterThanOrEqual(3);
    for (const [name, addition] of Object.entries(traces)) {
      expect(NOTES[name], name).toBeDefined();
      for (const who of ORIGIN_IDS) {
        const full = readInscription(who, name, NOTES[name].text);
        expect(full.startsWith(NOTES[name].text)).toBe(true);
        expect(full.includes(addition)).toBe(who === id);
      }
    }
  }
});

test.each(ORIGIN_IDS)('%s は最初の二つの技を持ち、農地で拾った武器と、他の五系統を使える', origin => {
  const g = new Game({ seed: 42, origin }); g.enter('home'); g.enter('field');
  const fam = g.family(), other = g.skillBar[1]!.id;
  expect(g.skillBar.slice(0, 2).map(s => s?.id)).toEqual(ORIGINS[origin].skills);
  expect(g.level).toBe(1); expect(SKILLS[g.skillBar[0]!.id].fam).toBe(fam);
  g.hero.act = null;
  const enemy = foe(g, 'zombie', 23, 0, { hp: 1, still: true });
  run(g, 66, i => ({ attack: i < 32 }));
  expect(enemy.hp).toBeLessThanOrEqual(0);
  const drop = g.drops.find(d => d.item?.kind === 'weapon');
  if (drop) { g.hero.x = drop.x; g.hero.y = drop.y; run(g, 48); }
  const first = g.items.find(i => i.kind === 'weapon' && familyOf(i) === fam && i.rank === 1);
  expect(first?.virtues).toHaveLength(1);
  g.equip(first!);
  for (const base of Object.keys(WEAPONS)) {
    const it = makeItem(g.rng, { base, level: 1, rank: 0, source: 'starter' });
    g.addItem(it); g.equip(it);
    expect(g.family()).toBe(base);
    expect(SKILLS[g.skillBar[0]!.id].fam).toBe(base);
    expect(g.skillBar[1]?.id).toBe(other);
    expect(skillReady(g, 0)).toBe('');
  }
});
