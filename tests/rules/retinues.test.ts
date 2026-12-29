import { expect, test } from 'vitest';
import { arena, foe, run } from '../helpers/game';
import { HORDES, comingCompany, nextRoads, startHorde, updateHorde } from '../../src/game/hordes';
import { delay, entry, reinforcements } from '../../src/game/retinues';
import { LANDS } from '../../src/game/places';
import { FOES } from '../../src/game/foes';

const camp = (seed = 0) => {
  const g = arena({ seed });
  g.zone.marks.set('lamp', { x: 2048, y: 2048 });
  for (const [i, x] of [2780, 1350, 2280].entries()) g.zone.marks.set('road' + i, { x, y: i === 2 ? 1400 : 2048 });
  g.level = 28;
  return g;
};

test('各襲撃の最初の寄せは主力だけ。予告した列が実際に来る。同じ夜に同じ増援を繰り返さない', () => {
  const g = camp(42);
  for (const l of LANDS) g.flags['land:' + l.id] = g.flags['slain:' + l.lord] = 1;
  for (const k of HORDES.filter(k => !k.front)) {
    const seen = new Set<string>();
    for (let nightNo = 0; nightNo < 8; nightNo++) {
      const h = startHorde(g, { day: 3, kind: k.id, roads: [0, 1, 2].slice(0, k.roads), lead: null, big: false });
      g.horde = h;
      expect(h.level).toBe(28);
      expect(new Set(h.left)).toEqual(new Set(k.mix.map(([id]) => id)));
      expect(comingCompany(h)).toBeUndefined();
      const night = new Set<string>();
      for (let i = 1; i < 3; i++) {
        h.lull = 0.01;
        const r = comingCompany(h)!;
        expect(night.has(r.name)).toBe(false);
        expect(r.mix.some(([id]) => FOES[id].name === r.name)).toBe(true);
        night.add(r.name); seen.add(r.name);
        const roads = nextRoads(h);
        updateHorde(g, 1 / 60);
        expect(h.roads).toEqual(roads);
        expect(h.roads.every(r => [0, 1, 2].includes(r))).toBe(true);
        expect(comingCompany(h)).toBe(r);
        expect(r.mix.every(([id]) => h.left.includes(id))).toBe(true);
      }
    }
    expect(seen.size, k.id).toBeGreaterThanOrEqual(3);
  }
});

test('まだ通えない土地の列は付いて来ない。シードを戻せば顔ぶれも順序も再現する', () => {
  const roll = () => {
    const g = camp(81);
    const list = HORDES.flatMap(k => reinforcements(g, k.id, 28));
    expect(list.some(q => q.land)).toBe(false);
    expect(list.every(q => q.mix.every(([f]) => FOES[f]))).toBe(true);
    return list.map(q => q.name);
  };
  expect(roll()).toEqual(roll());
});

test('弓兵と随伴歩兵は別の道、獣は二手、攻城の列では荷車が先を行く', () => {
  const roads = [2, 0];
  expect(entry('archers', roads, 0, 'archer', 0)).toBe(2);
  expect(entry('archers', roads, 0, 'skeleton', 0)).toBe(0);
  expect(entry('archers', roads, 1, 'archer', 0)).toBe(0);
  expect(entry('dogs', roads, 0, 'dog', 0)).not.toBe(entry('dogs', roads, 0, 'dog', 1));
  expect(delay('dogs', 'dog', 7) - delay('dogs', 'dog', 6)).toBeGreaterThan(1);
  expect(delay('breakers', 'cart', 3)).toBeLessThan(delay('breakers', 'zombie', 0));
});

test('月の獣は灯のそばの生者に向かう。遠くへ逃げると追いかけず灯に戻る', () => {
  const g = camp();
  g.horde = startHorde(g, { day: 1, kind: 'hunt', roads: [0, 1], lead: null, big: false });
  const wolf = foe(g, 'werewolf', 188), foot = foe(g, 'skeleton', 208);
  wolf.think = foot.think = 0;
  wolf.horde = foot.horde = true;
  run(g, 1);
  expect(wolf.tgt === g.hero).toBe(true);
  expect(foot.tgt === g.horde).toBe(true);
  g.hero.y += 310;
  wolf.think = 0; wolf.state = 'chase'; wolf.delays.recover = 1;
  run(g, 1);
  expect(wolf.tgt === g.horde).toBe(true);
});

test('車や門破りの後ろを歩く者も数え、出現待ちに次の波を繰り上げない', () => {
  const g = camp();
  const h = g.horde = startHorde(g, { day: 1, kind: 'breakers', roads: [0], lead: null, big: false });
  h.left = Array(35).fill('zombie'); h.total = h.left.length;
  h.spawnT = 0;
  updateHorde(g, 1 / 60);
  expect(h.coming).toBeGreaterThan(5);
  expect(g.foes).toHaveLength(0);
  updateHorde(g, 1 / 60);
  expect(h.spawnT).toBeGreaterThan(12);
  expect(h.spawnT).toBeLessThan(18);
});

test('鼠が来る道は袋を担ぐ一行の反対側。一本道の夜は予告にない道へ出さない', () => {
  for (let wave = 0; wave < 3; wave++) {
    const road = entry('harvest', [2, 0], wave, 'gleaner', 5);
    expect(entry('harvest', [2, 0], wave, 'rat', 1)).toBe(road === 2 ? 0 : 2);
    expect(entry('harvest', [1], wave, 'rat', 1)).toBe(1);
    expect(delay('harvest', 'rat', 3)).toBeGreaterThan(delay('harvest', 'gleaner', 12));
    expect(delay('harvest', 'rat', 10)).toBeGreaterThan(delay('harvest', 'rat', 3) + 1);
  }
});

test('川の水と蛭は西の橋。次の寄せから屍者と迷い火は陸路を来る', () => {
  const g = camp();
  const h = startHorde(g, { day: 1, kind: 'shoal', roads: [1], lead: null, big: false });
  for (const r of [1, 0, 2]) {
    for (let w = 0; w < 3; w++) {
      for (const k of ['stilt', 'leech', 'keel']) expect(entry(h.kind, h.roads, w, k, 0)).toBe(1);
      for (const k of ['zombie', 'boglight']) expect(entry(h.kind, h.roads, w, k, 0)).toBe(r);
    }
    h.roads = nextRoads(h);
    h.bout++;
  }
});
