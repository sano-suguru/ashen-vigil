import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { fireWeapon, reflectShot } from '../../src/game/ballistics';
import { handling } from '../../src/game/handling';
import { swing } from '../../src/game/swing';
import { heirloom } from '../helpers/heirloom';
import { kill } from '../../src/game/combat';
import { makeItem } from '../../src/game/gear';
import { SKILLS } from '../../src/game/skills';
import { virtueFlask, virtueOnHit, virtueOnHurt, virtueOnKill, virtueSkill, virtueSwing } from '../../src/game/virtues';
import type { Hit } from '../../src/game/types';

// 初撃より遅く出る追撃にも、元の武器の威力と状態異常を使う。着弾までに袋から強い同系統へ持ち替える。
function followUp(id: string, swap: boolean) {
  const g = arena(), h = g.hero;
  wear(g, 'sword', 'weapon', { level: 3, virtues: id === 'rift' ? [id] : [] });
  const opt = { virtues: [id] };
  if (id === 'belfry' || id === 'stray') wear(g, 'helm', 'head', opt);
  if (id === 'knives' || id === 'shards') wear(g, 'gauntlets', 'hands', opt);
  if (id === 'furnace' || id === 'spines') wear(g, 'mail', 'body', opt);
  if (id === 'ossuary' || id === 'pyre') wear(g, 'ring', 'ring1', opt);
  if (id === 'nightwatch') wear(g, 'charm', 'amulet', opt);
  const next = makeItem(g.rng, { level: 32, rank: 0, source: 'starter', base: 'sword' });
  next.affixes = [['dmg', 80], ['poiseDmg', 91], ['burn', 90], ['bleed', 67]];
  g.addItem(next);
  const kit = g.kit;
  h.spirit = g.stats.spirit;
  const source = foe(g, 'zombie', 34, 0, { still: true });
  source.state = 'dead'; source.hp = 0; source.burnT = 3;
  const victim = foe(g, 'zombie', id === 'rift' ? 96 : id === 'knives' ? 85 : 58, 0, { still: true, hp: 9999 });
  run(g, 1);
  const direct: Hit = { kit, type: 'cut', dmg: 10, basic: true };
  const trace: number[][] = [];
  g.probe = (f, hit, n) => {
    if (f !== victim || !hit) return;
    trace.push([g.tick, n, f.burn, f.bleed, f.poise]);
    expect(hit.kit === kit).toBe(true);
  };
  if (id === 'belfry') virtueSkill(g, SKILLS.lunge, 4);
  else if (id === 'furnace' || id === 'spines') {
    for (let i = 0; i < 4; i++) virtueOnHurt(g, g.stats.hp * 0.1);
  } else if (id === 'ossuary' || id === 'stray' || id === 'pyre') virtueOnKill(g, source, direct);
  else if (id === 'shards') {
    const front = foe(g, 'zombie', 24, 0, { still: true });
    virtueOnHit(g, front, direct, 0);
  } else {
    if (id === 'nightwatch') virtueFlask(g);
    virtueSwing(g, true, 0, g.stats.wpn, 85, () => {});
  }
  if (swap) g.equip(next);
  run(g, 48);
  expect(trace.length).toBeGreaterThan(0);
  return trace;
}

test.each(['belfry', 'rift', 'knives', 'nightwatch', 'shards', 'stray', 'ossuary', 'pyre', 'furnace', 'spines'])(
  '追撃 %s の直前に持ち替えても、命中した時刻と傷の並びは同じ', id => {
    expect(followUp(id, true)).toEqual(followUp(id, false));
  });

test('矢が割れた後に装備の出所だけ残る。別の弓の貫通や分裂は破片には移らない', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['fork'] });
  foe(g, 'zombie', 65, 0, { still: true });
  const kit = g.kit;
  fireWeapon(g, 0, 0, { dmg: 9, basic: true, type: 'pierce' }, 340, 1, 0);
  wear(g, 'bow', 'weapon', { virtues: ['fork', 'drill'] });
  for (let i = 0; i < 18 && g.shots.every(s => s.look !== 'shard'); i++) run(g, 1);
  const shards = g.shots.filter(s => s.look === 'shard');
  expect(shards).toHaveLength(2);
  for (const s of shards) {
    expect(s.hit.kit === kit).toBe(true);
    expect(s.split).toBeFalsy();
    expect(s.pierce).toBe(0);
    expect(s.hit.basic).toBeFalsy();
  }
});

test('弦を張り始めた後、矢より先に持ち替えても踏んだ相手への出血は同じ', () => {
  const g = arena(), h = g.hero;
  wear(g, 'bow', 'weapon', { virtues: ['tripwire'] });
  const kit = g.kit;
  const shoot = (step: number, a: number, r: number) => fireWeapon(g, step, a, { dmg: 9, step, basic: true, type: 'pierce' }, r, 1, 0);
  shoot(1, 0, 360);
  run(g, 12);
  shoot(2, Math.PI / 2, 75);
  wear(g, 'great', 'weapon', { affixes: [['bleed', 200]] });
  run(g, 30);
  expect(g.wires).toHaveLength(1);
  const q = g.wires[0];
  const f = foe(g, 'zombie', (q.x + q.bx) / 2 - h.x, (q.y + q.by) / 2 - h.y, { hp: 1000 });
  run(g, 1);
  expect(f.bleed).toBeCloseTo(kit.stats.wpn * 0.3 * (1 + kit.stats.bleed / 100));
});

test('杖が骸をかすめて起こす従者には、射撃した時の力を渡す', () => {
  const g = arena(), f = foe(g, 'zombie', 123);
  kill(g, f, { type: 'cut', dmg: 40 }, 0);
  wear(g, 'rite', 'weapon', { virtues: ['ferry'] });
  const kit = g.kit;
  fireWeapon(g, 0, 0, { dmg: 11, type: 'holy', basic: true }, 327, 1, 0);
  wear(g, 'great', 'weapon');
  run(g, 48);
  const thrall = g.allies.find(a => a.kind === 'thrall');
  expect(thrall?.hit.kit === kit).toBe(true);
  expect(thrall?.hit.dmg).toBeCloseTo(kit.stats.wpn * 0.75);
});

test('撃ち返した矢には盾の時点の装備を渡す。撃たれた時や命中時の装備は使わない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'bow');
  const s = g.shoot({ team: 'foe', x: h.x + 8, y: h.y, z: 14, vx: -380, vy: 0, r: 4, life: 2,
    hit: { type: 'pierce', dmg: 14 }, chain: 0, pierce: 0, ret: false, look: 'arrow', home: 0 });
  wear(g, 'sword', 'weapon', { virtues: ['reflect'] });
  h.aim = h.heading = 0;
  const kit = g.kit;
  expect(reflectShot(g, s)).toBe(true);
  wear(g, 'great');
  const f = foe(g, 'zombie', 106, 0, { still: true });
  const shots: Hit[] = [];
  g.probe = (v, hit) => { if (f === v && hit) shots.push(hit); };
  run(g, 24);
  expect(shots).toHaveLength(1);
  expect(shots[0].kit === kit).toBe(true);
});

test.each(['hoarse', 'keystone', 'lastmeal', 'hound', 'ballast', 'pestle', 'second'])(
  '遺品と第三打の細工 %s は指輪を替える前の一撃を覚えている', id => {
    const base = id === 'hoarse' || id === 'keystone' ? 'great' : id === 'ballast' || id === 'pestle' ? 'mace' : 'sword';
    const g = id === 'second' ? heirloom('sword') : heirloom(base, id);
    if (id === 'second') wear(g, 'sword', 'weapon', { virtues: ['second'] });
    const kit = g.kit, h = g.hero;
    const next = makeItem(g.rng, { level: 32, rank: 0, source: 'starter', kind: 'ring', base: 'ring' });
    next.affixes = [['dmg', 80], ['poiseDmg', 90], ['rot', 70]];
    g.addItem(next);
    const at: Record<string, [number,number]> = {
      hoarse:[85,0], keystone:[206,45], lastmeal:[94,0], hound:[143,0], ballast:[36,-74], pestle:[125,0], second:[29,0],
    };
    const target = foe(g, 'zombie', ...at[id], { still:true, hp:1e5 });
    run(g, 1);
    h.aim = 0;
    if (id === 'hoarse' || id === 'keystone') {
      run(g, 21, i => ({ skills:+!i, ax:h.x+246 }));
    } else if (id === 'lastmeal') {
      const carrier = foe(g,'zombie',30,0,{still:true});
      h.hp *= 0.5;
      run(g, 32, i => ({ flask:i === 0 }));
      run(g, 22, { attack:true });
      expect(g.relics.prayers.cup?.carrier === carrier).toBe(true);
      g.relics.prayers.attack(g,carrier);
    } else swing(g, handling(g.family(), g.gear.weapon).swings[2], 2);
    g.equip(next, 'ring2');
    expect(g.kit !== kit).toBe(true);
    let caught = 0;
    g.probe = (f, hit) => {
      if (f !== target || !hit?.far) return;
      expect(hit.kit === kit).toBe(true);
      caught++;
    };
    run(g, 68);
    expect(caught).toBeGreaterThan(0);
  });
