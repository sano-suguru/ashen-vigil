import { expect, test } from 'vitest';
import { newGame, reload, adultOf, knockDown } from '../helpers/game';
import * as Eq from '../../src/game/equipment';
import * as Ex from '../../src/game/expedition';
import * as Hero from '../../src/game/hero';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Review from '../../src/game/review';
import * as Milestones from '../../src/game/milestones';
import * as Miasma from '../../src/game/miasma';

test('荷を下ろして拾い直すと、予備の盾、食料、礼をくれた集落も戻る', () => {
  let g = newGame();
  const o = Eq.own(g);
  Eq.switchItem(g, o.worn.shield!, 'remove');
  expect(g.body.offhand).toBe('torch');
  g.body.carrying = { iron: 3, food: 4 };
  g.body.gifts = [{ res: 'iron', n: 2, sid: 72 }];
  expect(Ex.load(g)).toBe(14);
  expect(Eq.switchItem(g, o.worn.back!, 'remove')).toContain('重すぎる');
  expect(o.worn.back).toBeDefined();
  Eq.switchItem(g, o.worn.back!, 'drop');
  expect(Ex.carryMax(g)).toBe(10);
  expect(Ex.load(g)).toBe(0);
  expect(g.drops).toHaveLength(1);
  g = reload(g);
  Ex.pickDrop(g, g.drops[0].id);
  expect(g.drops).toHaveLength(0);
  expect(g.body.carrying).toEqual({ iron: 3, food: 4 });
  expect(Ex.giftedFrom(g, 72, 'iron')).toBe(2);
  expect(Ex.load(g)).toBe(14);
  const shield = Eq.own(g).pack[0];
  Eq.switchItem(g, shield, 'wear');
  expect(g.body.offhand).toBe('shield');
  expect(Ex.load(g)).toBe(10);
});

test('礼の鉄だけを置いて拾い直しても、もらった集落に納め直せない', () => {
  const g = newGame();
  g.body.carrying = { iron: 2, food: 1 };
  g.body.gifts = [{ res: 'iron', n: 2, sid: 72 }, { res: 'food', n: 1, sid: 73 }];
  Eq.setDown(g, 'iron');
  expect(Ex.giftedFrom(g, 73, 'food')).toBe(1);
  expect(Ex.giftedFrom(g, 72, 'iron')).toBe(0);
  Ex.pickDrop(g, g.drops[0].id);
  expect(Ex.deliverable(g, 72, 'iron')).toBe(0);
  expect(Ex.deliverable(g, 73, 'iron')).toBe(2);
});

test('普通の村人も、荷は死亡時に、武具は火葬した時に一度だけ残す', () => {
  let g = newGame();
  const r = adultOf(g, g.home)!;
  r.job = 'farmer';
  r.carrying = { res: 'food', amt: 2 };
  Residents.die(g, r, '感染', true);
  expect(g.drops[0].load.food).toBe(2);
  expect(g.drops.flatMap(d => d.items ?? [])).toHaveLength(0);
  g = reload(g);
  const c = g.corpses.find(c => c.rid === r.id)!;
  g.home.stock.wood = 0;
  expect(Funeral.finishRite(g, g.home, c, null)).toBe(false);
  expect(g.drops).toHaveLength(1);
  g.home.stock.wood = Funeral.BURN_WOOD;
  expect(Funeral.finishRite(g, g.home, c, null)).toBe(true);
  expect(Funeral.finishRite(g, g.home, c, null)).toBe(false);
  const tools = g.drops.flatMap(d => d.items ?? []).filter(i => i.type === 'tool');
  expect(tools).toEqual([{ type: 'tool', former: r.name }]);
});

test('骨になっても埋葬まで槍を回収できず、弔った後は他人も拾って持ち替えられる', () => {
  const g = newGame();
  const r = adultOf(g, g.home)!;
  r.job = 'watchman';
  Residents.die(g, r, '戦死');
  const c = g.corpses.find(c => c.rid === r.id)!;
  Funeral.rise(g, c);
  expect(g.drops.flatMap(d => d.items ?? [])).toHaveLength(0);
  Funeral.addRemains(g, r.id, g.body.x, g.body.y);
  const bone = g.remains.find(b => b.rid === r.id)!;
  Miasma.buryBoneHere(g, bone, null);
  Miasma.buryBoneHere(g, bone, null);
  const d = g.drops.find(d => d.items?.some(i => i.type === 'spear'))!;
  const spear = d.items!.find(i => i.type === 'spear')!;
  expect(spear.former).toBe(r.name);
  expect(Eq.pickItem(g, d, spear)).toBe(true);
  expect(Eq.pickItem(g, d, spear)).toBe(false);
  Eq.switchItem(g, spear, 'wear');
  expect(Hero.weaponOf(g).kind).toBe('spear');
  expect(g.body.gear.sword).toBe(0);
  expect(Eq.own(g).pack[0].chapel).toBe(true);
});

test('身につけた遺物は埋葬まで故人と共に残り、外した聖堂の物は荷にも遺品にも入らない', () => {
  const g = newGame();
  const dead = Hero.heroOf(g)!;
  const heir = adultOf(g, g.home)!;
  heir.job = 'priest';
  dead.children.push(heir.id);
  Ex.grantRelic(g, 'headsman');
  knockDown(g);
  Review.continueAs(g, dead, heir);
  expect(g.body.relics).toEqual([]);
  expect(g.drops.flatMap(d => d.items ?? [])).toHaveLength(0);
  const c = g.corpses.find(c => c.rid === dead.id)!;
  expect(Funeral.finishRite(g, g.home, c, heir)).toBe(true);
  const items = g.drops.flatMap(d => d.items ?? []);
  expect(items.some(i => i.chapel || i.type === 'sword' || i.type === 'armor')).toBe(false);
  expect(items.filter(i => i.type === 'headsman')).toHaveLength(1);
});

test('持ち方は武器の種類で決まり、盾や矢には付かない', () => {
  for (const type of ['sword', 'knightsword', 'tool', 'stick', 'spear'] as const) {
    const item = { type, tier: 1 };
    expect(Eq.handsRequired(item)).toBe(1);
    expect(Eq.details(item)).toContain('片手');
  }
  for (const type of ['headsman', 'bow'] as const) {
    expect(Eq.handsRequired({ type })).toBe(2);
    expect(Eq.details({ type })).toContain('両手');
  }
  expect(Eq.handsRequired({ type: 'shield' })).toBeUndefined();
  expect(Eq.handsRequired({ type: 'arrow' })).toBeUndefined();
});

test('狩人が生まれの問いで選んだ補強した盾は、弓に持ち替えても残る', () => {
  const g = newGame(), r = adultOf(g, g.home)!;
  r.job = 'hunter';
  Hero.possess(g, r);
  const q = Milestones.purposeQuestion(g, r);
  Milestones.answer(g, r, q, q.choices.findIndex(c => c.gift === 'shield'));
  expect(g.body.gear.shield).toBe(1);
  Eq.quickSwap(g);
  expect(Eq.hasBow(g)).toBe(true);
  Eq.quickSwap(g);
  expect(g.body.gear.shield).toBe(1);
  expect(Ex.gearName(g, 'shield')).toBe('補強した盾');
});
