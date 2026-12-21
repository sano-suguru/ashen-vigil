import { expect, test } from 'vitest';
import { newGame, reload, adultOf } from '../helpers/game';
import type { Game } from '../../src/game/game';
import * as Eq from '../../src/game/equipment';
import * as Body from '../../src/game/body';
import * as Ex from '../../src/game/expedition';
import * as Hero from '../../src/game/hero';
import { heroTorchLit } from '../../src/game/watch';
import { skill } from '../../src/game/skills';
import { N_FREE, N_WALL } from '../../src/world/world';
import { BOW_DRAW } from '../../src/game/beat';

function press(g: Game, input: Partial<Body.BodyInput>, dt = 1 / 30) {
  Body.update(g, dt, { mx: 0, my: 0, attack: false, dodge: false, block: false, swap: false,
    aimX: g.body.x + 105, aimY: g.body.y, ...input });
}

function field() {
  const g = newGame();
  g.home.stock.wood = 10;
  Eq.makeArchery(g, g.home, true);
  Eq.makeArchery(g, g.home, false);
  press(g, { weapon: true });
  g.undead = [];
  g.animals = [];
  for (let x = 0; x <= Body.BOW_REACH; x++) g.world.nav[g.world.cellOf(g.body.x + x, g.body.y)] = N_FREE;
  return g;
}

function draw(g: Game) {
  press(g, { attack: true, draw: true });
  for (let t = 0; t < BOW_DRAW; t += 1 / 30) press(g, { draw: true });
}

test('倉庫の木から弓と矢を作り、X で両手を使い、元の剣と灯りに戻れる', () => {
  let g = field();
  expect(g.home.stock.wood).toBe(10 - Eq.BOW_WOOD - 1);
  expect(Eq.hasBow(g)).toBe(true);
  expect(Eq.spare(Eq.own(g))?.chapel).toBe(true);
  press(g, { block: true });
  expect(g.body.blocking).toBe(false);
  expect(g.body.parryT).toBe(0);
  press(g, { weapon: true });
  expect(g.body.gear.sword).toBe(1);
  press(g, { swap: true });
  expect(heroTorchLit(g)).toBe(true);
  press(g, { weapon: true });
  expect(heroTorchLit(g)).toBe(false);
  g = reload(g);
  expect(Eq.hasBow(g)).toBe(true);
  expect(Eq.arrowCount(Eq.own(g).pack)).toBe(Eq.ARROW_BATCH);
  press(g, { weapon: true });
  expect(heroTorchLit(g)).toBe(true);
  expect(Eq.own(g).worn.sword?.chapel).toBe(true);
});

test('弓を引いて離すと矢を一本使い、鹿は着弾時に倒れ、狩る技が育つ', () => {
  const g = field(), k = g.body;
  const x = k.x + 105, y = k.y;
  g.animals.push({ kind: 'deer', id: g.id(), x, y, homeX: x, homeY: y, hp: 40, heading: 0, vx: 0, vy: 0, t: 1, state: 'idle', anim: 0 });
  const deer = g.animals[0], before = skill(Hero.heroOf(g), 'hunt'), stock = g.home.arrows;
  const weight = Ex.load(g);
  draw(g);
  expect(g.bowAim?.animal).toBe(deer.id);
  press(g, {});
  expect(k.action).toBe('none');
  expect(deer.hp).toBe(40);
  expect(g.heroShots).toHaveLength(1);
  expect(Ex.load(g)).toBe(weight - 1);
  expect(g.home.arrows).toBe(stock);
  press(g, {}, 0.5);
  expect(deer.state).toBe('down');
  expect(skill(Hero.heroOf(g), 'hunt')).toBeGreaterThan(before);
});

test('早く離す、右で中断、画面を閉じる、持ち替えると矢を放たない。矢がなくても斬りかからない', () => {
  const g = field();
  press(g, { attack: true, draw: true });
  press(g, {});
  for (const cancel of [{ block: true }, { cancelDraw: true }, { weapon: true }]) {
    draw(g);
    press(g, cancel);
    expect(g.bowAim).toBeNull();
    expect(g.heroShots).toHaveLength(0);
  }
  expect(Eq.hasBow(g)).toBe(false);
  press(g, { weapon: true });
  Eq.moveArrows(g);
  draw(g);
  press(g, {});
  expect(g.heroShots).toHaveLength(0);
  expect(g.body.action).toBe('none');
  Eq.moveArrows(g, g.drops[0]);
  expect(Eq.arrowCount(Eq.own(g).pack)).toBe(Eq.ARROW_BATCH);
});

test('地上の矢は柵に遮られ、放った後で移動した敵には外れ、立ち止まった敵には当たる', () => {
  const g = field(), k = g.body;
  const u = g.spawnUndead('zombie', k.x + 105, k.y, -1);
  const hp = u.hp;
  const cell = g.world.cellOf(k.x + 50, k.y);
  g.world.nav[cell] = N_WALL;
  draw(g);
  expect(g.bowAim?.blocked).toBe(true);
  press(g, {});
  expect(g.heroShots).toHaveLength(0);
  g.world.nav[cell] = N_FREE;
  draw(g);
  expect(g.bowAim?.aim).toBe(u.id);
  press(g, {});
  u.y += 25;
  press(g, {}, 0.5);
  expect(u.hp).toBe(hp);
  u.y -= 25;
  draw(g);
  press(g, {});
  press(g, {}, 0.5);
  expect(u.hp).toBeLessThan(hp);
});

test('正面の矢で骸骨兵の構えは崩れず、背中からなら傷を負わせる', () => {
  const g = field(), k = g.body;
  const u = g.spawnUndead('skeleton', k.x + 105, k.y, -1);
  u.heading = Math.PI;
  u.guard = 10;
  const hp = u.hp;
  draw(g);
  press(g, {});
  press(g, {}, 0.5);
  expect(u.guard).toBe(10);
  expect(u.hp).toBe(hp);
  u.heading = 0;
  draw(g);
  press(g, {});
  press(g, {}, 0.5);
  expect(u.hp).toBeLessThan(hp);
});

test('狩人は弓と矢を持つ。予備に選んだ槍と持ち替えても品は増えず、満杯なら木材を使わない', () => {
  const g = newGame(), r = adultOf(g, g.home)!;
  r.job = 'hunter';
  Hero.possess(g, r);
  const o = Eq.own(g);
  expect(Eq.spare(o)?.type).toBe('bow');
  const spear = { type: 'spear' } as const;
  o.pack.push(spear);
  Eq.readyWeapon(g, spear);
  const n = o.pack.length;
  press(g, { weapon: true });
  expect(Hero.weaponOf(g).kind).toBe('spear');
  g.body.carrying.food = Ex.roomFor(g, 'food');
  const wood = g.home.stock.wood;
  Eq.makeArchery(g, g.home, false);
  expect(g.home.stock.wood).toBe(wood);
  press(g, { weapon: true });
  expect(o.worn.sword).toBe(spear);
  expect(o.pack.length).toBe(n);
});

test('鹿を見つけても剣のまま。射た直後に敵が迫っても弓のままで、X を押すと剣に戻る', () => {
  const g = field(), k = g.body;
  press(g, { weapon: true });
  const x = k.x + 105, y = k.y;
  g.animals.push({ id: g.id(), kind: 'deer', x, y, homeX: x, homeY: y, state: 'idle', t: 2, hp: 40, heading: 0, anim: 0, vx: 0, vy: 0 });
  press(g, {});
  expect(Hero.weaponOf(g).kind).toBe('sword');
  press(g, { weapon: true });
  draw(g);
  press(g, {});
  g.spawnUndead('zombie', k.x + 12, k.y, -1);
  press(g, {});
  expect(Hero.weaponOf(g).kind).toBe('bow');
  press(g, { weapon: true });
  expect(Hero.weaponOf(g).kind).toBe('sword');
  expect(g.heroShots).toHaveLength(1);
  press(g, {}, 0.5);
  expect(g.animals[0].state).toBe('down');
});

test('大剣は盾を装備したまま両手で振る。R で松明に替わらず、片手剣に戻せば盾で弾ける', () => {
  const g = newGame(), k = g.body;
  const shield = Eq.own(g).worn.shield;
  Ex.grantRelic(g, 'headsman');
  expect(Eq.activeOffhand(g)).toBe('both');
  press(g, { swap: true, block: true, blockTap: true });
  expect(k.blocking).toBe(false);
  expect(k.parryT).toBe(0);
  expect(k.parryBuf).toBe(0);
  expect(heroTorchLit(g)).toBe(false);
  press(g, { attack: true });
  expect(k.action).toBe('attack');
  expect(k.comboW).toBe('sword');
  for (let n = 0; n < 45; n++) press(g, {});
  press(g, { weapon: true });
  expect(Eq.own(g).worn.shield).toBe(shield);
  expect(Eq.activeOffhand(g)).toBe('shield');
  press(g, { block: true });
  expect(k.blocking).toBe(true);
  expect(k.parryT).toBeGreaterThan(0);
});

test('狩り弓を使う間だけ騎士の盾のスタミナ回復補正が止まる', () => {
  const g = field(), k = g.body;
  Ex.grantRelic(g, 'lostshield');
  k.stamina = 0;
  press(g, {}, 0.5);
  expect(k.stamina).toBeCloseTo(Body.BODY.regen * 0.5);
  press(g, { weapon: true });
  k.stamina = 0;
  press(g, {}, 0.5);
  expect(k.stamina).toBeCloseTo(Body.BODY.regen * 0.5 * 1.15);
});

test('大剣を使う間だけ巨人の肋の盾の回避の負担が止まる', () => {
  const g = newGame(), k = g.body;
  Ex.grantRelic(g, 'ribshield');
  Ex.grantRelic(g, 'headsman');
  expect(Eq.activeOffhand(g)).toBe('both');
  k.stamina = k.maxStamina;
  press(g, { dodge: true });
  expect(k.stamina).toBeCloseTo(k.maxStamina - Body.BODY.dodgeCost);
  for (let n = 0; n < 15; n++) press(g, {});
  press(g, { weapon: true });
  k.stamina = k.maxStamina;
  press(g, { dodge: true });
  expect(k.stamina).toBeCloseTo(k.maxStamina - Body.BODY.dodgeCost * 1.6);
});

test('松明から大剣に替えて保存しても樹を燃やさず、片手剣に持ち替えると再び灯る', () => {
  let g = newGame();
  press(g, { swap: true });
  Ex.grantRelic(g, 'headsman');
  g = reload(g);
  expect(heroTorchLit(g)).toBe(false);
  const k = g.body;
  const tree = g.spawnUndead('tree', k.x + 7, k.y, -1);
  const hp = tree.hp;
  press(g, { attack: true });
  for (let n = 0; n < 45; n++) press(g, {});
  expect(tree.hp).toBeLessThan(hp);
  expect(tree.fireT ?? 0).toBe(0);
  press(g, { weapon: true });
  expect(heroTorchLit(g)).toBe(true);
});
