import { test, expect } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { SOLID } from '../../src/world/zone';

const dummy = { still: true, hp: 1e6 };

test('杖の通常射撃とホーミング。近い一人に吸われず、左右の敵へ一発ずつ届く', () => {
  for (const family of ['rite', 'bow']) for (const d of [79,135,210]) for (const reverse of [false,true]) {
    const g = arena(), { x, y } = g.hero;
    wear(g,family,'weapon',{ virtues: family === 'bow' ? ['hound'] : [] });
    const left = foe(g,'rat',d,-55,dummy);
    const mid = foe(g,'zombie',d,0,dummy);
    const right = foe(g,'rat',d,55,dummy);
    if (reverse) g.foes.reverse();
    const hits: number[] = [];
    g.probe = (f,h) => { if (h?.basic) hits.push(f.id); };
    for (const side of [-1,1]) run(g,61,i => ({attack: !i, ax:x+2*d, ay:y+110*side}));
    expect(hits).toEqual([left.id,right.id]);
    expect(mid.hp).toBe(mid.max);
  }
});

test('狙った敵が動く、隠れる、別の敵が割り込む、途中で壁が閉まる', () => {
  for (const mode of ['move','hide','cross','wall']) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'bow','weapon',{ virtues: ['hound'] });
    const closest = foe(g,'rat',146,40,dummy);
    const marked = foe(g,'rat',236,0,dummy);
    run(g,13,i => ({attack: !i, ax:x+236, ay:y}));
    expect(g.shots[0]?.guided?.id).toBe(marked.id);
    if (mode === 'move') marked.y += 27;
    if (mode === 'hide') marked.hidden = true;
    if (mode === 'cross') closest.y = y;
    if (mode === 'wall') g.zone.nav[g.zone.cellOf(x+128,y)] = SOLID;
    run(g,60);
    expect(marked.hp < marked.max).toBe(mode === 'move');
    expect(closest.hp < closest.max).toBe(mode === 'hide' || mode === 'cross');
  }
});

test('正面が空なら横へ曲がる。貫いた後や反射の後は最初の狙いに戻らない', () => {
  const g = arena(), { x, y } = g.hero;
  wear(g,'bow','weapon',{ virtues:['hound','drill'] });
  const first = foe(g,'zombie',111,0,dummy);
  const other = foe(g,'zombie',216,44,dummy);
  run(g,46,i => ({attack:!i,ax:x+300,ay:y}));
  expect(first.hp).toBeLessThan(first.max);
  expect(other.hp).toBeLessThan(other.max);

  const bank = arena();
  wear(bank,'bow','weapon',{ virtues:['bank','hound'] });
  const near = foe(bank,'zombie',224,0,dummy);
  run(bank,12,i => ({attack:!i,ax:x+300,ay:y}));
  expect(bank.shots[0].guided?.id).toBe(near.id);
  for (let k = -50; k <= 50; k+=8) bank.zone.nav[bank.zone.cellOf(x+120,y+k)] = SOLID;
  run(bank,12);
  expect(bank.shots[0].banks).toBe(1);
  expect(bank.shots[0].guided).toBeUndefined();
  expect(near.hp).toBe(near.max);
});
