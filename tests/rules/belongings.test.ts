import { expect, test } from 'vitest';
import { buildModel, MODEL_VARIANTS } from '../../src/art/models';
import { Game } from '../../src/game/game';
import { spot } from '../../src/game/paths/wayside';
import { loadGame, saveGame } from '../../src/game/save';
import { BASES } from '../../src/game/gear';
import { ERRANDS, handover, keeps, LESSONS } from '../../src/game/keeps';
import { knows } from '../../src/game/learn';
import { virtuesFor } from '../../src/game/properties';
import { choose, deepen, spotLook, spotShown, talk, useSpot } from '../../src/game/spots';
import { KEEPS, PEOPLE } from '../../src/game/story';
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

function find(g: Game, who: string, done: () => boolean) {
  for (let i = 0; i <= PEOPLE[who].talk.length; i++) {
    const t = talk(g, who);
    if (t.choose || done()) return t;
  }
  throw new Error(who + 'の話が進まない');
}

test.each(BELONGINGS)('%s を先に拾っても依頼が先でも、実際に聞いた話と選んだ返事だけを残す', id => {
  const e = ERRANDS[id], who = e.who;
  expect(e.from).toBe(site[id]);
  for (const reply of [0, 1]) {
    const g = new Game({ seed: 42 });
    expect(keeps(g)).toEqual([]);
    if (reply) {
      if (id === 'ledger') talk(g, 'tobias');
      find(g, who, () => !!g.flags['asked:' + id]);
      expect(keeps(g)).toMatchObject([{ id, state: 'seek', place: site[id], text: e.clue }]);
      expect(handover(g, who)).toBeUndefined();
    }
    g.enter(site[id]); useSpot(g, spot(g, id));
    if (!reply) {
      expect(keeps(g)).toEqual([{ id, name: KEEPS[id], state: 'held', text: e.loose }]);
      expect(handover(g, who)).toBeUndefined();
      if (id === 'ledger') talk(g, 'tobias');
    }
    g.enter(e.to);
    const person = g.zone.spots.find(p => p.data === who && p.kind === 'npc')!;
    expect(spotShown(g, person)).toBe(true);
    const t = find(g, who, () => false);
    expect(t.choose).toHaveLength(2);
    expect(handover(g, who)).toBe(id);
    expect(keeps(g)).toMatchObject([{ id, state: 'held', person: PEOPLE[who].name, place: e.to, near: e.near }]);
    const n = g.items.length;
    const skill = t.choose![0].give!.split(' ')[0].split(':')[1];
    expect(knows(g, skill)).toBe(false);
    choose(g, t, reply);
    expect(knows(g, skill)).toBe(!reply);
    expect(choose(g, t, 1 - reply)).toEqual([]);
    expect(g.items).toHaveLength(n + (reply ? 0 : 1));
    expect(handover(g, who)).toBeUndefined();
    const entry = [{ id, state: 'closed', name: KEEPS[id], person: PEOPLE[who].name, text: e.end[reply] }];
    expect(keeps(g)).toEqual(entry);
    const z = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
    deepen(z);
    expect(keeps(z)).toEqual(entry);
    expect(talk(z, who).choose).toBeUndefined();
  }
});

test.each(Object.keys(LESSONS))('%s の教えには習得前でも習得後でも一度だけ、本人の細工が付いた良品を伴う', id => {
  const l = LESSONS[id], possible = virtuesFor(BASES[l.base].kind).map(v => v.id);
  for (const k of l.gifts) expect(possible).toContain(k);
  const job = BELONGINGS.find(k => PEOPLE[ERRANDS[k].who].talk.some(t => t.choose?.[0].give?.split(' ').includes('skill:' + id)));
  const who = job ? ERRANDS[job].who : 'nun';
  for (const level of [1, 30]) {
    const g = new Game({ seed: 99 });
    if (job) g.flags['got:' + job] = 1;
    else g.flags['slain:reliquary'] = 1;
    g.level = level; g.refresh(); g.takeFx();
    expect(knows(g, id)).toBe(level === 30);
    const n = g.items.length;
    for (let i = 0; i < PEOPLE[who].talk.length + 1; i++) {
      const said = talk(g, who);
      if (said.choose) choose(g, said, 0);
    }
    expect(knows(g, id)).toBe(true);
    expect(g.items).toHaveLength(n + 1);
    const it = g.items[n];
    expect(it).toMatchObject({ base: l.base, rank: 1, level });
    expect(it.virtues).toHaveLength(1);
    expect(l.gifts).toContain(it.virtues[0]);
    expect(it.lock).toBeFalsy();
    const fx = g.takeFx();
    expect(fx.filter(f => f.k === 'learn' && f.text === id)).toHaveLength(level === 1 ? 1 : 0);
    expect(fx.filter(f => f.k === 'takeitem' && f.id === it.id)).toHaveLength(1);
  }
});
