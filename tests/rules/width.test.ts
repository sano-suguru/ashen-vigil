import { test, expect } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { affects } from '../../src/game/accessories';
import { forecast } from '../../src/game/skill-forecast';
import { SKILLS, SKILL_IDS } from '../../src/game/skills';
import { WEAPONS } from '../../src/game/weapons';

const east = (i: number) => ({ skills: +!i, ax: 2240, ay: 2048 });
const modes = [['miniature', 0.6], ['radius', 1.45]] as const;

test('範囲を狭める技と休んで広げられる技は同じ。召喚の威力も範囲も変えない', () => {
  const g = arena();
  wear(g, 'ring', 'ring1', { virtues: ['miniature'] });
  wear(g, 'ring', 'ring2', { virtues: ['radius'] });
  for (const id of SKILL_IDS) {
    const s = SKILLS[id], ally = s.tags.includes('ally');
    for (const [mod] of modes) expect(affects(s, mod), id).toBe(!ally);
    const f = forecast(g, id);
    expect(f.expanded, id).toBe(!ally);
    expect(f.P.area, id).toBeCloseTo(ally ? 1 : 0.87);
    expect(f.P.dmg, id).toBeCloseTo(ally ? 1 : 1.4);
  }
});

test.each(modes)('%s の幅は飛び道具にも帳面どおりに働く。飛ぶ距離・本数・速さは保つ', (mod, scale) => {
  for (const [id, n, r, speed] of [
    ['volley', 5, 6, 640], ['longshot', 1, 10, 950], ['hurl', 1, 7, 620],
    ['sending', 5, 7, 260], ['lance', 1, 9, 560], ['bones', 12, 6, 380],
  ] as const) {
    const g = arena(), s = SKILLS[id];
    g.level = 24;
    if (s.fam in WEAPONS) wear(g, s.fam);
    wear(g, 'ring', 'ring1', { virtues: [mod] });
    learn(g, id);
    const f = forecast(g, id);
    expect(f.P.area).toBeCloseTo(scale);
    run(g, 23, east);
    expect(g.shots, id).toHaveLength(n);
    for (const shot of g.shots) {
      expect(shot.r, id).toBeCloseTo(r * scale);
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(speed);
    }
  }
});

test.each(modes)('%s は槍を束ねてからも、放った灯にも残る', (mod, scale) => {
  const g = heirloom('spear', 'tether');
  wear(g, 'ring', 'ring1', { virtues: [mod] });
  learn(g, 'hurl');
  for (let i = 0; i < 6; i++) g.stuck.push({ x: 2304, y: 2048 + 5 * i, dir: 0, t: 8 });
  run(g, 9, east);
  expect(g.shots).toHaveLength(6);
  for (const shot of g.shots) expect(shot.r).toBeCloseTo(9 * scale);
  run(g, 11);
  expect(g.shots).toHaveLength(1);
  expect(g.shots[0].look).toBe('boundSpears');
  expect(g.shots[0].r).toBeCloseTo(14 * scale);

  const light = heirloom('rite');
  wear(light, 'ring', 'ring1', { virtues: [mod] });
  learn(light, 'orbit');
  run(light, 29, east);
  expect(light.orbs[0].r).toBeCloseTo(54 * scale);
  run(light, 11, east);
  expect(light.shots).toHaveLength(3);
  for (const shot of light.shots) expect(shot.r).toBeCloseTo(10 * scale);
});

test.each(modes)('%s の星見の大弓。地面に見える星と、後で落ちる星の外縁が一致する', (mod, scale) => {
  const g = heirloom('bow', 'starfall');
  wear(g, 'ring', 'ring1', { virtues: [mod] });
  learn(g, 'longshot');
  run(g, 29, east);
  const p = g.takeFx().find(e => e.art === 'starFletch')!;
  expect(p.r).toBeCloseTo(44 * scale);
  for (const sign of [1, -1]) {
    const f = foe(g, 'zombie', p.x - g.hero.x, 0, { still: true, hp: 1e5 });
    f.y = p.y + sign * (p.r! + f.r + sign);
  }
  run(g, 27);
  expect(g.foes[0].hp).toBe(g.foes[0].max);
  expect(g.foes[1].hp).toBeLessThan(g.foes[1].max);
});

test('渡し守の銅貨で刺した槍まで渡る。指輪で道幅だけを絞るか広げる', () => {
  for (const [mod, expected] of [['', 4], ['miniature', 1], ['radius', 5]] as const) {
    const g = heirloom('spear', 'farecoin');
    if (mod) wear(g, 'ring', 'ring2', { virtues: [mod] });
    learn(g, 'hurl');
    g.stuck.push({ x: 2240, y: 2048, dir: 0, t: 5 });
    for (let i = 0; i < 5; i++) {
      const f = foe(g, 'zombie', 30 + i * 30, 0, { still: true, hp: 1e5 });
      f.y += f.r + 6 + i * 2;
    }
    run(g, 20, east);
    expect(g.hero.x, mod).toBeCloseTo(2240);
    expect(g.foes.filter(f => f.hp < f.max), mod).toHaveLength(expected);
  }
});

test('大矢と分裂。元の矢を基準に太さを示す。破片には技を絞った分だけが残る', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['stake', 'fork'] });
  wear(g, 'ring', 'ring1', { virtues: ['miniature'] });
  learn(g, 'volley');
  const f = forecast(g, 'volley');
  expect(f.width).toBeCloseTo(1.1);
  const target = foe(g, 'zombie', 106, 0, { still: true, hp: 1e4 });
  run(g, 10, east);
  expect(g.shots).toHaveLength(1);
  expect(g.shots[0].r).toBeCloseTo(6 * f.width!);
  run(g, 12);
  const bits = g.shots.filter(s => s.look === 'shard');
  expect(target.hp).toBeLessThan(target.max);
  expect(bits).toHaveLength(2);
  for (const shot of bits) expect(shot.r).toBeCloseTo(4 * 0.6);
});
