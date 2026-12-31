import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { ORIGINS, ORIGIN_IDS, readInscription } from '../../src/game/origins';
import { SKILLS } from '../../src/game/skills';
import { NOTES } from '../../src/game/story';
import { WEAPONS } from '../../src/game/weapons';
import { familyOf, makeItem } from '../../src/game/gear';
import { loot } from '../../src/game/death';
import { skillReady } from '../../src/game/hero';
import { deepen, useSpot } from '../../src/game/spots';
import { loadGame, saveGame } from '../../src/game/save';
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
        expect(full.text).toBe(NOTES[name].text);
        expect(full.memory).toBe(who === id ? addition : undefined);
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

test('遠巻きに倒した初めの良品も足元に届く。同時に落ちた他の品までは吸い寄せない', () => {
  const g = new Game({ seed: 998, origin: 'hunter' });
  g.enter('home'); g.enter('field'); g.foes = [];
  const h = g.hero, near = g.zone.near(h.x + 171, h.y, 5);
  expect(Math.hypot(near.x - h.x, near.y - h.y)).toBeGreaterThan(110);
  const q = foe(g, 'zombie', near.x - h.x, near.y - h.y, { still: true });
  loot(g, q);
  const got = g.drops.find(d => d.first)!.item!;
  const other = makeItem(g.rng, { base: 'bow', level: 1, rank: 2 });
  g.dropItem(q.x, q.y, other);
  run(g, 23);
  expect(g.items).not.toContain(got);
  run(g, 81);
  expect(g.items).toContain(got);
  expect(got.rank).toBe(1);
  expect(got.virtues).toHaveLength(1);
  expect(g.drops.some(d => d.item === other)).toBe(true);
  loot(g, q);
  expect(g.drops.some(d => d.first)).toBe(false);
});

test('最初の前哨をいつ開いても、聖堂の門に触れて初めて棺の中身が手記に残る', () => {
  for (const [i, origin] of ORIGIN_IDS.entries()) {
    const g = new Game({ seed: 7, origin });
    g.enter('home');
    if (i % 2) g.flags['post:field'] = 1;
    if (i >= 4) g.flags['slain:firstkeeper'] = 1;
    const gate = g.zone.spots.find(q => q.kind === 'gate')!;
    expect(g.flags['home/coffin']).toBeFalsy();
    useSpot(g, gate);
    expect(g.asks.at(-1)).toMatchObject({ kind: 'travel', id: 'gate', data: 'coffin' });
    const l = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
    expect(l.origin).toBe(origin);
    expect(l.flags['home/coffin']).toBe(1);
    if (i >= 4) deepen(l);
    useSpot(l, l.zone.spots.find(q => q.kind === 'gate')!);
    expect(l.asks.at(-1)?.kind).toBe('travel');
    expect(l.asks.at(-1)?.data).toBeUndefined();
    expect(l.flags['home/coffin']).toBe(1);
  }
});
