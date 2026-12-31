import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import type { Game } from '../../src/game/game';

function arrow(g: Game, virtue: string) {
  wear(g, 'bow', 'weapon', { virtues: [virtue] });
  run(g, 14, { attack: true });
  const hit = g.shots[0].hit;
  g.shots = [];
  return hit;
}

test('火炎は強い火の長さを戻し、油に引火する。腐敗は打ち重ねた分が残る', () => {
  const g = arena(), fire = arrow(g, 'flame');
  run(g, 60);
  const rot = arrow(g, 'blight');
  const f = foe(g, 'skeleton', 20, 0, { still: true, hp: 2000 });
  const q = foe(g, 'zombie', 36, 0, { still: true, hp: 2000 });
  const strike = (h: typeof fire) => hitFoe(g, f, h, g.hero.x, g.hero.y);
  strike({ ...fire, burn: fire.burn! * 2 });
  const first = f.burn;
  expect(first).toBeGreaterThan(0);
  run(g, 60);
  expect(f.burnT).toBeLessThan(3.2);
  strike(fire);
  expect([f.burn, f.burnT]).toEqual([first, 4]);
  strike(rot);
  const d = f.rot;
  expect(d).toBeGreaterThan(0);
  run(g, 12);
  strike(rot);
  expect([f.rot, f.rotT]).toEqual([d * 2, 6]);
  f.oil = 4;
  strike(fire);
  expect(f.oil).toBe(0);
  run(g, 12);
  expect(q.burnT).toBeGreaterThan(3);
  run(g, 249);
  expect(f.burn).toBe(0);
  expect(f.rot).toBeGreaterThan(0);
  run(g, 120);
  expect(f.rot).toBe(0);
});

test('聖印が付くのは放った時の武器で決まる。元が聖属性の杖や、祈りの直撃にも効く', () => {
  for (const cast of ['basic', 'volley', 'smite']) {
    for (const before of [true, false]) {
      const g = arena();
      const weapon = (active: boolean) => wear(g, cast === 'volley' ? 'bow' : 'rite', 'weapon', { virtues: active ? ['hallow'] : [] });
      weapon(before);
      if (cast !== 'basic') learn(g, cast);
      const f = foe(g, 'zombie', 105, 0, { still: true, hp: 1e5 });
      run(g, 1, cast === 'basic' ? { attack: true } : { skills: 1 });
      for (let i = 0; i < 40 && g.shots.length === 0 && !g.hero.act?.fired; i++) run(g, 1);
      if (cast !== 'smite') expect(g.shots.length).toBeGreaterThan(0);
      weapon(!before);
      run(g, 46);
      expect(f.hp).toBeLessThan(f.max);
      expect(f.cds.hallow > 0, cast).toBe(before);
    }
  }
});

test('聖印の付いた前衛は後ろの射手の一発だけを受け止める。能力の印や足止めだけでは防げない', () => {
  const trial = (mode: string) => {
    const g = arena(), h = g.hero, hit = arrow(g, 'hallow');
    const f = foe(g, 'zombie', 62, 0, { still: true, hp: 1000 });
    const a = foe(g, 'archer', 161, 0, { still: true });
    if (mode === 'talent') { delete hit.hallow; g.statFlags.holymark = 1; }
    if (mode === 'ally') hit.far = true;
    if (mode === 'straight') { f.state = 'chase'; f.poise = 1; }
    if (mode === 'standing') f.state = 'chase';
    hitFoe(g, f, { ...hit, push: 0 }, h.x, h.y);
    if (mode === 'expired') run(g, 192);
    if (mode === 'sidestep') f.y += 32;
    if (mode === 'dead') hitFoe(g, f, { type: 'cut', dmg: 1e5 }, h.x, h.y);
    if (mode === 'talent') expect(f.mark).toBeGreaterThan(0);
    const fire = () => {
      g.foeShot(mode === 'own' ? f : a, Math.PI, 300, 1, 'pierce', 'arrow');
      run(g, 35);
    };
    const hp = h.hp;
    fire();
    if (mode === 'straight') {
      expect(f.mark).toBeGreaterThan(0);
      expect(h.hp).toBe(hp);
      expect(g.takeFx().filter(e => e.art === 'intercede')).toHaveLength(1);
      hitFoe(g, f, { ...hit, push: 0 }, h.x, h.y);
      fire();
    }
    expect(h.hp, mode).toBeLessThan(hp);
  };
  for (const m of ['straight', 'standing', 'talent', 'sidestep', 'ally', 'own', 'expired', 'dead']) trial(m);
});
