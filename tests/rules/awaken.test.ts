import { expect, test } from 'vitest';
import { BOSS_ART } from '../../src/art/stack/boss';
import { QUIET } from '../../src/game/awaken';
import { stagger } from '../../src/game/combat';
import { BOSSES } from '../../src/game/deep-bosses';
import { updateFoes, wakePack } from '../../src/game/foe-ai';
import { Game } from '../../src/game/game';

const place: Record<string, string> = {
  headsman: 'gallows', warden: 'fort', swordheap: 'swords', rider: 'bridge',
  toller: 'abbey', plague: 'inn', root: 'tree', lampkeeper: 'chapel',
  quarry: 'quarry', bones: 'valley', stargazer: 'tower', manor: 'manor',
  reliquary: 'crypt', bishop: 'cathedral', firstkeeper: 'cathedral',
  ropewife: 'gallowsdeep', swordchild: 'swordsdeep', pierman: 'bridgedeep', wickman: 'chapeldeep',
  heartward: 'valleydeep', turnkey: 'fortdeep', undersong: 'abbeydeep', ferryman: 'inndeep',
  broodmother: 'treedeep', foreman: 'quarrydeep', fallenstar: 'towerdeep', nurse: 'manordeep', nameless: 'cryptdeep',
};
function meet(boss: string) {
  const g = new Game({ seed: 42 });
  g.enter(place[boss]);
  const id = g.zone.packs.findIndex(p => p.boss === boss);
  const f = g.spawnPack(id)[0];
  g.foes = [f]; g.hero.x = f.x; g.hero.y = f.y + 65;
  g.takeFx();
  return { g, f };
}

test.each(Object.keys(BOSSES))('%s が振り向く先に、その戦場で実際に壊れる物がある', boss => {
  const { g, f } = meet(boss);
  wakePack(g, f);
  let frames = 0;
  const poses = new Set<string>();
  while (f.state === 'act' && frames++ < 124) {
    updateFoes(g, 1 / 60);
    if (f.pose !== 'idle') poses.add(f.pose);
    expect(f.immune).toBe(0);
  }
  expect(f.state).toBe('chase'); expect(f.script).toBeNull();
  expect(frames).toBeGreaterThan(28);
  expect(poses.size).toBeGreaterThan(0);
  for (const pose of poses) expect(BOSS_ART[boss].n).toHaveProperty(pose);
  const fx = g.takeFx().filter(e => e.k === 'stir');
  expect(fx.length).toBeGreaterThanOrEqual(2);
  expect(fx.some(e => g.zone.posts.some(p =>
    Math.hypot(e.x + (e.r ?? 0) * Math.cos(e.a ?? 0) - p.x, e.y + (e.r ?? 0) * Math.sin(e.a ?? 0) - p.y) < 0.01
    || (e.x === p.x && e.y === p.y)
  ))).toBe(true);
  expect(g.hero.hp).toBe(g.stats.hp);
  expect(g.shots.length + g.tells.length).toBe(0);
  expect(QUIET[boss][1]).toBeTruthy();
});

test('打てば途中でも崩れる。遠くへ離れて眠らせても、登場の隙を何度も作れない', () => {
  const { g, f } = meet('headsman');
  wakePack(g, f);
  updateFoes(g, 1 / 60);
  expect(f.pose).toBe('chain');
  stagger(g, f); expect(f.script).toBeNull();
  g.bossReset(f); wakePack(g, f);
  expect(f.state).toBe('chase'); expect(f.script).toBeNull();
});

test('大群では部屋の物を呼ばない。大傷で目覚めた時は死に際の技を優先できる', () => {
  const { g, f } = meet('quarry');
  f.horde = true; wakePack(g, f);
  expect(f.script).toBeNull();
  f.state = 'sleep'; f.horde = false; f.hp = f.max * 0.2;
  wakePack(g, f); expect(f.script).toBeNull();
});
