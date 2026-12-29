import { expect, test } from 'vitest';
import { arena, run, wear } from '../helpers/game';
import { bind, unbind } from '../../src/game/craft';
import { SLOTS } from '../../src/game/gear';
import { TAINT_IDS } from '../../src/game/taints';
import { DODGE_GAP, DODGE_LEN } from '../../src/game/hero';

function kit() {
  const g = arena();
  g.level = 17; g.rites = []; g.gear = {}; g.talents = {};
  const list = SLOTS.map(({slot},i) => wear(g, ['sword','helm','mail','gauntlets','boots','ring','ring','charm'][i],
    slot, { level:11, affixes:[], virtues:[] }));
  return {g,list};
}

test.each(TAINT_IDS)('%sの宿る予備を着けて三つ以上重なっても、利点と代償は同じく二つ分', id => {
  const {g,list} = kit();
  const first = g.stats;
  list[0].taint = list[1].taint = id;
  g.refresh();
  const two = g.stats, flags = g.statFlags;
  expect(two).not.toEqual(first);
  for (const it of list.slice(2)) {
    it.taint = id; g.refresh();
    expect(g.stats).toEqual(two);
    expect(g.statFlags).toEqual(flags);
  }
  expect(g.stats.hp).toBeGreaterThan(first.hp*0.7);
  expect(g.stats.flask).toBeGreaterThan(0);
  g.hero.hp = g.stats.hp/2;
  g.heal(20);
  expect(g.hero.hp).toBeGreaterThan(g.stats.hp/2);
  for (const it of list.slice(2)) unbind(g,it);
  expect(g.taints).toHaveLength(6);
  expect(g.stats).toEqual(two);
});

test('鍛冶場で三つ目の同種を宿そうとしても、手元の穢れも元の品もそのまま', () => {
  const {g,list} = kit();
  g.taints = ['grudge','grudge','grudge','voices'];
  const [a,b,c] = list;
  expect(bind(g,a,'grudge')).toBe(true);
  expect(bind(g,b,'grudge')).toBe(true);
  expect(bind(g,c,'voices')).toBe(true);
  expect(bind(g,c,'grudge')).toBe(false);
  expect(c.taint).toBe('voices');
  expect(g.taints).toEqual(['grudge']);
  unbind(g,b);
  expect(bind(g,c,'grudge')).toBe(true);
  expect(c.taint).toBe('grudge');
  expect(g.taints).toEqual(['grudge','voices']);
  expect(g.stats.critDmg).toBe(120);
  expect(g.stats.flask).toBe(1);
});

test('根の技範囲を二重に得ると回避の間隔も二つ分延びる。直後に外しても待ち時間は続く', () => {
  const {g,list} = kit();
  list[1].taint = list[6].taint = 'root'; g.refresh();
  expect(g.stats.area).toBe(50);
  run(g,1,{dodge:true});
  unbind(g,list[1]);
  expect(g.hero.dodgeCd).toBeCloseTo(DODGE_LEN+DODGE_GAP+0.7);
});

test('回避を二回ためてから身軽を外すと、余分な一回は残らない', () => {
  const {g} = kit();
  g.talents.light=1; g.refresh(); run(g,80);
  expect(g.hero.dodges).toBe(2);
  g.talents.light=0; g.refresh();
  expect(g.hero.dodges).toBe(1);
  g.talents.light=1; g.refresh();
  expect(g.hero.dodges).toBe(1);
});
