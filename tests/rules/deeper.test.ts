import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { makeFoe } from '../../src/game/foe-ai';
import { hurtHero } from '../../src/game/combat';
import { FOES } from '../../src/game/foes';
import { WORLD, levelFor } from '../../src/game/places';
import { HUNTS } from '../../src/game/hunts';
import { openHunts } from '../../src/game/hunting';
import { nextRite, buryBoss, deepen, talk } from '../../src/game/spots';
import { LEVEL_CAP, foeHp, foeDmg, weaponPower } from '../../src/game/scale';
import { loadGame, saveGame } from '../../src/game/save';

function returned(): Game {
  const g = new Game({ seed: 42, origin: 'knight' });
  g.enter('home'); g.level = 30; g.refresh();
  return g;
}

test('大聖堂で連戦する二人は、深い夜の体力の上乗せを分け合う', () => {
  const g = returned(), h = g.hero;
  const rise = (boss: string, depth: number) => {
    g.depth = depth;
    return makeFoe(g, boss, h.x, h.y, g.level, { boss }).max;
  };
  const solo = rise('headsman', 4) / rise('headsman', 0) - 1;
  expect(solo).toBeGreaterThan(0);
  for (const boss of ['bishop', 'firstkeeper']) {
    expect(rise(boss, 0) / FOES[boss].hp).toBeCloseTo(rise('headsman', 0) / FOES.headsman.hp);
    expect(rise(boss, 4) / rise(boss, 0) - 1).toBeCloseTo(solo / 2);
  }
});

test('夜の深さは主にも呼ばれた者にも段階として加算しない。体力・傷・運には上限がある', () => {
  const g = returned(), h = g.hero;
  const measure = (depth: number) => {
    g.depth = depth;
    const f = makeFoe(g, 'firstkeeper', h.x - 100, h.y, g.level, { boss: 'firstkeeper' });
    const q = g.rise('skeleton', f.x, f.y, f.level, f);
    expect([f.level, q.level]).toEqual([g.level, g.level]);
    h.hp = g.stats.hp; h.aim = h.heading = 0; h.ghost = h.dead = 0;
    hurtHero(g, FOES.firstkeeper.dmg * f.dmgK, 'cut', f.x, f.y, { foe: f });
    return { hp: f.max, ordinary: q.max, hit: g.stats.hp - h.hp, luck: g.luck() };
  };
  const start = measure(0);
  let prev = start;
  for (const d of [1, 2, 8, 64, 10000]) {
    const m = measure(d);
    expect(m.hp).toBeGreaterThan(prev.hp); expect(m.hp).toBeLessThan(start.hp * 1.35);
    expect(m.hp).toBeLessThan(start.hp * 1.09);
    expect(m.ordinary).toBeGreaterThan(prev.ordinary);
    expect(m.ordinary).toBeLessThan(start.ordinary * 1.18);
    expect(m.hit).toBeGreaterThan(prev.hit); expect(m.hit).toBeLessThan(start.hit * 1.2);
    expect(m.luck).toBeGreaterThan(prev.luck); expect(m.luck).toBeLessThan(start.luck + 0.41);
    prev = m;
  }
});

test('聖都を越えて装備を鍛えていけば、同じ一撃を重ねる回数が倍にはならない', () => {
  const blows = (n: number) => foeHp(n) / weaponPower(n);
  for (let n = 30; n <= LEVEL_CAP; n++) {
    expect(foeHp(n)).toBeGreaterThan(foeHp(n - 1));
    expect(foeDmg(n)).toBeGreaterThan(foeDmg(n - 1));
    expect(blows(n)).toBeCloseTo(blows(30), 10);
    expect(foeDmg(n)).toBeLessThan(foeDmg(30) * 1.8);
  }
});

test('前哨と地図で知らせる強さは実際に出る敵と同じ', () => {
  const g = returned();
  for (const depth of [0, 3]) {
    g.depth = depth;
    g.enter('field');
    const lv = levelFor(WORLD.field, g.level, g.depth);
    expect(lv).toBe(depth ? g.level : WORLD.field.cap);
    expect(g.zoneLevel()).toBe(lv);
    expect(g.foes.length).toBeGreaterThan(0);
    expect(new Set(g.foes.map(f => f.level))).toEqual(new Set([lv]));
  }
});

test('亡骸の前で示す増分だけが残る。弔う力が尽きても大群には来ない', () => {
  const g = returned(), id = 'headsman';
  for (const amount of [12, 3, 1.3]) {
    delete g.flags['done:' + id];
    const gift = nextRite(g, id);
    expect(gift).toEqual(['critDmg', amount]);
    buryBoss(g, id);
    expect(g.rites.at(-1)).toEqual(gift);
  }
  g.flags['rite:' + id] = 30;
  delete g.flags['done:' + id]; delete g.flags['buried:' + id];
  expect(nextRite(g, id)[1]).toBe(0);
  buryBoss(g, id);
  expect(g.rites).toHaveLength(3);
  expect(g.flags['buried:' + id]).toBe(1);
});

test('夜の頼みを済ませてから結末を選んでも、未払いの礼を帰って一度だけ受け取れる', () => {
  const g = returned(), h = HUNTS[0];
  g.flags['hunt:' + h.id] = g.flags['said:hunt-' + h.id] = g.flags['won:hunt/' + h.id] = 1;
  deepen(g);
  const back = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(openHunts(back)).not.toContain(h);
  const paid = 'said:paid-' + h.id;
  expect(back.flags[paid]).toBeUndefined();
  for (let i = 0; i < 12 && !back.flags[paid]; i++) talk(back, h.by);
  expect(back.flags[paid]).toBe(1);
  deepen(back);
  expect(back.flags[paid]).toBe(1);
  expect(openHunts(back)).not.toContain(h);
});
