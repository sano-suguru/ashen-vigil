import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { makeItem } from '../../src/game/gear';
import { WEAPONS } from '../../src/game/weapons';
import { UNIQUES } from '../../src/game/uniques';
import { canSet } from '../../src/game/accessories';
import { SKILLS, SKILL_IDS } from '../../src/game/skills';
import { fireWeapon } from '../../src/game/ballistics';

test('矢の着弾直前に持ち替えた大剣の断頭も、千刃の剣も、射手の矢には移らない', () => {
  for (const dx of [86, 371]) {
    const g = arena();
    wear(g, 'bow');
    const f = foe(g, 'zombie', dx, 0, { hp: 9000, still: true });
    const s = makeItem(g.rng, { level: 20, source: 'starter', base: 'great', rank: 0 });
    s.virtues = ['cleave', 'pursuit']; g.addItem(s);
    fireWeapon(g, 2, 0, { type: 'pierce', basic: true, step: 2, dmg: 12 }, 456, 1, 0);
    run(g, 2); g.equip(s); run(g, 62);
    expect(f.hp).toBeLessThan(f.max);
    expect(f.hp).toBeGreaterThan(8900);
    f.hp = 1;
    const old = g.items.find(i => i.base === 'bow')!;
    const blade = makeItem(g.rng, { level: 15, unique: 'thousand', source: 'starter' });
    g.equip(old); g.addItem(blade);
    fireWeapon(g, 0, 0, { type: 'pierce', basic: true, step: 0, dmg: 12 }, 456, 1, 0);
    run(g, 2); g.equip(blade); run(g, 62);
    expect(f.hp).toBe(0);
    expect(g.relics.swords).toHaveLength(0);
  }
});

test('群鴉の弓で放ったかどうかは、矢が届く前に別の弓を装備しても変わらない', () => {
  for (const first of [false, true]) {
    const g = arena(), bow = makeItem(g.rng, { base: 'bow', level: 12, source: 'starter', rank: 0 });
    const ravens = makeItem(g.rng, { unique: 'murder', level: 12, source: 'starter' });
    g.addItem(bow); g.addItem(ravens); g.equip(first ? ravens : bow);
    const f = foe(g, 'zombie', 188, 0, { hp: 1, still: true });
    foe(g, 'zombie', 246, 38, { hp: 1000, still: true });
    fireWeapon(g, 0, 0, { type: 'pierce', basic: true, step: 0, dmg: 12 }, 414, 1, 0);
    run(g, 5);
    expect(f.hp).toBe(1);
    g.equip(first ? bow : ravens);
    run(g, 53);
    expect(f.hp).toBe(0);
    expect(g.takeFx().some(q => q.k === 'crows')).toBe(first);
  }
});

function lay(id: string, unique: string, swap: boolean) {
  const g = arena({ seed: 7 }), s = SKILLS[id], base = s.fam in WEAPONS ? s.fam : 'sword';
  g.level = 26;
  wear(g, base, 'weapon', { level: 12, affixes: [['crit', -180]] });
  if (unique) {
    const it = makeItem(g.rng, { level: 12, unique });
    if (it.kind === 'weapon') it.affixes = [['crit', -180]];
    g.addItem(it); g.equip(it);
  }
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  learn(g, id);
  // 会心・基礎攻撃力・追撃の出血が混じると、傷の並びか量が変わる。
  const stronger = makeItem(g.rng, { base, level: 27, source: 'starter', rank: 0 });
  stronger.affixes = [['dmg', 240], ['crit', 180], ['poiseDmg', 100], ['rot', 100], ['burn', 100], ['bleed', 100]];
  g.addItem(stronger);
  run(g, 130, i => ({ skills: i ? 0 : 1 }));
  expect(g.traps).toHaveLength(1);
  if (swap) g.equip(stronger);
  g.takeFx();
  const targets = [100, 72, 113, 123, 163, 201].map(d => foe(g, 'zombie', d, 0, { still: true, hp: 1e6 }));
  const hits: number[] = [];
  g.probe = (f, _h, d) => hits.push(targets.indexOf(f), d);
  run(g, 164);
  expect(hits.length).toBeGreaterThan(0);
  return { hits, hp: targets.map(f => f.hp), relics: g.takeFx().filter(e => e.k === 'relic').map(e => e.text) };
}

test.each(SKILL_IDS.filter(id => canSet(SKILLS[id])))('設置した %s の直撃・固有の追撃は武器を替えても同じ', id => {
  for (const u of ['', ...Object.keys(UNIQUES).filter(k => UNIQUES[k].skill === id && UNIQUES[k].kind !== 'hands')]) {
    expect(lay(id, u, true), u || id).toEqual(lay(id, u, false));
  }
});
