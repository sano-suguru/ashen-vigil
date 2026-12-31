import { expect, test } from 'vitest';
import { hitFoe, hurtHero, kill, stagger } from '../../src/game/combat';
import { escort } from '../../src/game/champions';
import { makeFoe } from '../../src/game/foe-ai';
import { onHeroHurt } from '../../src/game/triggers';
import { SOLID } from '../../src/world/zone';
import { openings } from '../../src/ui/quarry';
import { arena, foe, run } from '../helpers/game';

const hit = { type:'cut' as const, dmg:10, far:true, crit:-2 };

function horn(kind='gleaner', land='field') {
  const g = arena();
  Object.assign(g.zone, { id:land });
  const f = foe(g,kind,160,0,{rank:1,hp:400});
  f.traits = ['calling']; f.pack = 21;
  f.hp = f.max * 0.5;
  hitFoe(g,f,hit,g.hero.x,g.hero.y);
  expect(f.cds.calling).toBeGreaterThan(0.8);
  return { g, f };
}

test.each([
  ['field', 'gleaner', ['rat','rat','rat','rat']],
  ['marsh', 'werewolf', ['dog','dog']],
  ['high', 'coal', ['beetle','beetle','beetle']],
  ['city', 'penitent', ['hand','hand','hand','hand']],
] as const)('%s の援軍は角笛の後、一度だけ地元の群れを呼ぶ。増えた相手を倒しても装備は増えない', (land, id, expected) => {
  const {g,f} = horn(id,land);
  expect(g.takeFx().some(q => q.k==='horn')).toBe(true);
  run(g,49);
  expect(g.foes.length).toBe(1);
  run(g,9);
  const guards = g.foes.filter(q => q!==f);
  expect(guards.map(q => q.kind)).toEqual(expected);
  expect(guards.every(q => q.state==='rise' && q.pack===f.pack && q.noLoot && g.zone.free(q.x,q.y))).toBe(true);
  run(g,20);
  hitFoe(g,f,hit,g.hero.x,g.hero.y);
  run(g,60);
  expect(g.foes.filter(q => q.pack===21 && q.noLoot).length).toBe(expected.length);
});

test('援軍の予兆は硬直中に進まず、短いよろめきで止まる。中断しても呼び直せない', () => {
  const {g,f} = horn();
  f.stop = 29;
  run(g,63);
  expect(g.foes.length).toBe(1);
  expect(f.cds.calling).toBeGreaterThan(0);
  stagger(g,f,0.08);
  run(g,17);
  expect(f.state).not.toBe('stagger');
  hitFoe(g,f,hit,g.hero.x,g.hero.y);
  run(g,72);
  expect(f.cds.calling).toBe(0);
  expect(g.foes.length).toBe(1);
});

test('呼んでいる間に倒せば届かない。蘇っても一度使った角笛は吹けない', () => {
  const {g,f} = horn();
  f.traits.push('unquiet');
  const name = f.name = '麦刈りハンス';
  run(g,29);
  kill(g,f,hit,0);
  run(g,180);
  const living = g.foes.filter(q => q.hp>0);
  expect(living.map(q => q.name)).toEqual([name]);
  const q = living[0];
  expect(q.traits).toEqual(['calling']);
  expect(q.tint).toBe(f.tint);
  q.hp = q.max*0.4;
  hitFoe(g,q,hit,g.hero.x,g.hero.y);
  run(g,60);
  expect(g.foes.filter(p => p.hp>0)).toHaveLength(1);
});

test('護衛は仲間との距離、壁、よろめきで切れる。効果が切れると実際の通りも変わる', () => {
  const g = arena(), f = foe(g,'zombie',100,0,{hp:1000,rank:1}), q = foe(g,'skeleton',168);
  f.traits = ['warded'];
  run(g,1);
  expect(escort(g,f)).toBe(q);
  const first = hitFoe(g,f,hit,g.hero.x,g.hero.y);
  q.x+=48; expect(escort(g,f)).toBeUndefined();
  q.x-=48;
  const at = g.zone.cellOf(f.x+34,f.y), before = g.zone.nav[at];
  g.zone.nav[at]=SOLID; expect(escort(g,f)).toBeUndefined();
  g.zone.nav[at]=before; expect(escort(g,f)).toBe(q);
  stagger(g,q);
  expect(escort(g,f)).toBeUndefined();
  expect(hitFoe(g,f,hit,g.hero.x,g.hero.y)).toBeGreaterThan(first*1.18);
});

test('強敵の弱点表示には硬化、鎧割り、再起の聖への弱さが反映される', () => {
  const g = arena(), f = foe(g,'zombie',42);
  const plain = openings(f);
  f.traits = ['hard'];
  expect(openings(f)).toContain('打撃');
  f.cds.shatter = 1;
  expect(openings(f)).toBe(plain);
  f.traits.push('unquiet');
  expect(openings(f)).toBe('弱点 聖');
});

test('反撃のトゲで絶命した側は同じ一打で吸血しない', () => {
  const g = arena(), f = foe(g,'zombie',16);
  f.traits = ['drinking']; f.hp=1; g.stats.thorns = 10;
  onHeroHurt(g,20,'cut',{foe:f});
  expect([f.state,f.hp]).toEqual(['dead',0]);
});

test('動かない樹には歩いた時の火、俊足、よろめきで止められない援軍が付かない', () => {
  const g = arena();
  for (let i=0;i<100;i++) {
    const f = makeFoe(g,'tree',2000,2000,5,{rank:2});
    expect(f.traits).toHaveLength(2);
    expect(f.traits.some(t=>['calling','swift','burning'].includes(t))).toBe(false);
  }
});


test('最初に名のある強敵を討っても、最初の良品と別に相手の装備が落ちる', () => {
  const g = arena();
  Object.assign(g.zone, {id:'field'});
  kill(g,foe(g,'gleaner',42,0,{rank:2}),hit,0);
  const gear = g.drops.filter(d => d.item);
  expect(gear.filter(d => d.first)).toHaveLength(1);
  expect(gear.some(d => !d.first && !d.item?.unique)).toBe(true);
});

test('名のある人狼の吸血は、守りの膜を通った傷だけ。三連撃をまとめて受けても一度', () => {
  const g = arena(), f = foe(g, 'werewolf', 25, 2, { hp: 24440, rank: 2 }), h = g.hero;
  f.traits = ['drinking'];
  h.hp = g.stats.hp = 800; h.ward = 400; h.heading = Math.PI;
  f.hp = 3000;
  const claw = () => hurtHero(g, 110, 'cut', f.x, f.y, { foe:f });
  claw();
  expect(h.hp).toBe(800);
  expect(f.hp).toBe(3000);
  h.ward = 70;
  claw();
  const taken = 800 - h.hp;
  expect(taken).toBeGreaterThan(0);
  expect(f.hp).toBeGreaterThan(3000);
  expect(f.hp - 3000).toBeLessThanOrEqual(taken * 7.01);
  const hp = f.hp;
  claw(); claw();
  expect(f.hp).toBe(hp);
  expect(f.draughts).toBe(2);
});

test('吸血を三度使い切ると、蘇生した後も同じ相手からは吸えない', () => {
  const g = arena(), f = foe(g, 'werewolf', 180, 2, { hp: 24440, rank: 2, still: true }), h = g.hero;
  f.traits = ['drinking', 'unquiet'];
  h.hp = g.stats.hp = 1300;
  f.hp = 3000;
  for (let i = 0; i < 3; i++) {
    hurtHero(g, 90, 'cut', f.x, f.y, { foe:f });
    expect(f.draughts).toBe(2 - i);
    run(g, 165);
  }
  expect(f.hp).toBeLessThanOrEqual(3000 + 0.24 * f.max);
  const hp = f.hp;
  hurtHero(g, 90, 'cut', f.x, f.y, { foe:f });
  expect(f.hp).toBe(hp);
  kill(g, f, hit, 0);
  run(g, 105);
  const returned = g.foes.find(q => q.kind === 'werewolf' && q !== f)!;
  expect(returned.draughts).toBe(0);
  returned.hp = 200;
  hurtHero(g, 90, 'cut', returned.x, returned.y, { foe:returned });
  expect(returned.hp).toBe(200);
});
