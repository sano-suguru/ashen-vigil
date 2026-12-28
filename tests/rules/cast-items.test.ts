import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { affects, beginCast, canSet, wornTick } from '../../src/game/accessories';
import { hitFoe, hurtHero } from '../../src/game/combat';
import { setSkill } from '../../src/game/learn';
import { WEAPONS } from '../../src/game/weapons';
import { SKILLS, SKILL_IDS } from '../../src/game/skills';

const traps = SKILL_IDS.filter(id => canSet(SKILLS[id]));
test.each(traps)('%s を設置して3秒以上待つ。残り火と血の代償は、同じ敵に重なっても最初の一撃のみ', id => {
  const g = arena(), h = g.hero, s = SKILLS[id];
  g.level = 20;
  if (s.fam in WEAPONS) wear(g, s.fam);
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  wear(g, 'charm', 'amulet', { virtues: ['brand', 'martyr'] });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  learn(g, id);
  const before = h.hp = g.stats.hp;
  run(g, 195, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.traps).toHaveLength(1);
  expect(h.hp).toBeLessThan(before);
  const paid = affects(s, 'martyr');
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().filter(e => e.k === 'ray')).toHaveLength(0);
  const struck = foe(g, 'zombie', 100, 0, { hp: 1e6, still: true });
  for (const dx of [72, 113, 123]) foe(g, 'zombie', dx, 3, { hp: 1e6, still: true });
  run(g, 112);
  expect(g.traps).toHaveLength(0);
  expect(g.buffed('kindled')).toBe(true);
  hitFoe(g, struck, { dmg: 10, type: 'cut', basic: true }, h.x, h.y);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.patches.some(p => p.kind === 'fire')).toBe(true);
  run(g, 72);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().filter(e => e.k === 'ray')).toHaveLength(paid ? 1 : 0);
});

test('空振りした技に払った血と残り火は、次の別の技に移らない', () => {
  const g = arena();
  wear(g, 'charm', 'amulet', { virtues: ['brand', 'martyr'] });
  learn(g, 'bash');
  g.hero.hp = g.stats.hp;
  run(g, 24, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.hero.hp).toBeLessThan(g.stats.hp);
  const f = foe(g, 'zombie', 45, 0, { hp: 1e4, still: true });
  hitFoe(g, f, { skill: 'riposte', type: 'cut', dmg: 10 }, g.hero.x, g.hero.y);
  run(g, 12);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().some(e => e.k === 'ray')).toBe(false);
});

test('技の欄を入れ替えても鐘綱を引いた技が半減し、同じ技を別の欄から使ってもエコーは出ない', () => {
  const g = arena(), h = g.hero;
  g.level = 15;
  wear(g, 'ring', 'ring1', { virtues: ['echo'] });
  wear(g, 'charm', 'amulet', { virtues: ['bellrope'] });
  learn(g, 'nova', 0);
  learn(g, 'bash', 1);
  beginCast(g, SKILLS.nova, g.params[0]!);
  h.cds.nova = 4; h.cds.bash = 2;
  h.x += 70; wornTick(g, 0.1);
  setSkill(g, 1, 'nova');
  expect(g.skillBar[0]?.id).toBe('bash');
  h.x -= 70; wornTick(g, 0.1);
  expect(h.cds.nova).toBe(2);
  expect(h.cds.bash).toBe(2);
  beginCast(g, SKILLS.nova, g.params[1]!);
  h.cds.nova = 0;
  wornTick(g, 0.1);
  expect(g.buffed('bellrope')).toBe(false);
  expect(beginCast(g, SKILLS.nova, g.params[1]!).echo).toBe(0);
  expect(beginCast(g, SKILLS.bash, g.params[0]!).echo).toBe(1);
});

test('範囲集中と範囲拡大を別々に装備すると、技を休んだ後だけ広がる', () => {
  const g = arena();
  wear(g, 'ring', 'ring1', { virtues: ['radius'] });
  wear(g, 'charm', 'amulet', { virtues: ['miniature'] });
  learn(g, 'nova');
  const p = g.params[0]!;
  expect(p.area).toBeCloseTo(0.6);
  const after = beginCast(g, SKILLS.nova, p);
  expect(after.area).toBeCloseTo(0.87);
  expect(after.dmg).toBeCloseTo(1.4);
  expect(beginCast(g, SKILLS.nova, p).area).toBeCloseTo(0.6);
  run(g, 185);
  expect(beginCast(g, SKILLS.nova, p).area).toBeCloseTo(0.87);
});

test('護りが割れた傷で硝子の護りも出る。元の祈りの反撃は待たせず一度だけ', () => {
  const g = arena(), h = g.hero;
  wear(g, 'mail', 'body', { virtues: ['window'] });
  learn(g, 'aegis');
  h.hp = g.stats.hp;
  const f = foe(g, 'zombie', -50, 0, { hp: 1e5, still: true });
  run(g, 20, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(h.ward).toBeGreaterThan(0);
  h.hp = g.stats.hp * 0.52;
  hurtHero(g, g.stats.hp * 0.54, 'cut', f.x, f.y, { foe: f });
  expect(g.takeFx().filter(e => e.art === 'aegisBreak')).toHaveLength(1);
  expect(f.hp).toBeLessThan(f.max);
  expect(h.ward).toBeCloseTo(g.stats.hp * 0.30);
  expect(g.onWardBreak).toBeNull();
});

test('移動と防御では待ち伏せを空費しない。地面に残る火を直接の一撃と数えない', () => {
  const g = arena();
  wear(g, 'boots', 'feet', { virtues: ['sentry'] });
  learn(g, 'riposte');
  run(g, 70);
  run(g, 10, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.hero.cds.riposte).toBeGreaterThan(0);
  expect(g.hero.cds['v.sentry']).toBeFalsy();
  for (const id of ['snatch', 'bite', 'wallop']) {
    expect(affects(SKILLS.firewalk, id)).toBe(false);
    expect(affects(SKILLS.flurry, id)).toBe(true);
  }
});
