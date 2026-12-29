import { expect, test } from 'vitest';
import { circle } from '../../src/game/combat';
import { FOES } from '../../src/game/foes';
import { arena, foe, run } from '../helpers/game';

test.each([0, 3.99, 4.3, 4.7])('撤退までの間に刻まれた番人の影は予兆と同時に消す。部屋を離れて %s 秒からの一手', away => {
  const g = arena(), h = g.hero;
  const f = foe(g, 'nameless', -252, 0, { rank: 3, still: true });
  f.boss = 'nameless'; f.pack = 5; g.boss = f;
  f.hp = f.max * 0.4; f.phase = 1; f.homeX = h.x - 690; f.away = away;
  f.burnT = f.bleedT = f.rotT = 4; f.burn = f.bleed = f.rot = 18;
  FOES.nameless.moves.find(q => q.id === 'erase')!.run(g, f).next();
  const other = foe(g, 'zombie', -73, 0, { still: true }); other.pack = 12;
  const seen = g.tell(other, circle(other.x, h.y, 37), 4);
  run(g, 68);
  expect(g.tells).toContain(seen);
  expect(g.tells.some(q => q.by === 'nameless')).toBe(away === 0);
  run(g, 20);
  if (away) {
    expect(g.boss).toBeNull();
    expect(h.hp).toBe(g.stats.hp);
    expect(f.hp).toBe(f.max);
    expect(f.burnT + f.bleedT + f.rotT).toBe(0);
  } else {
    expect(g.boss).toBe(f);
    expect(h.hp).toBeLessThan(g.stats.hp);
    expect(f.hp).toBeLessThan(f.max * 0.4);
  }
});

test.each(['討伐', '撤退'])('%s で終わらせるのは主と従者の攻撃だけ。別の群れの矢と地形の火、主人公の追撃は残す', how => {
  const g = arena(), h = g.hero;
  const f = foe(g, 'nameless', -350, 0, { rank: 3 });
  f.boss = 'nameless'; f.pack = 1; g.boss = f;
  const aide = foe(g, 'archer', -285); aide.pack = f.pack;
  const outside = foe(g, 'archer', -180); outside.pack = 3;
  let shots = 0, hero = 0;
  for (const a of [f, aide, outside]) {
    g.foeShot(a, 0, 60, 10, 'pierce', 'arrow');
    g.foePatch('fire', a.x, a.y, 24, 2, 5, a.id);
    g.tell(a, circle(a.x, a.y, 20), 1, true);
    g.foeAfter(a, 0.4, () => { shots++; });
  }
  g.foePatch('fire', h.x + 120, h.y, 24, 3, 10);
  g.after(0.3, () => { hero++; });
  if (how === '撤退') {
    g.bossReset(f);
    // 同じ主をすぐに起こしても先ほどの攻撃は戻らない。
    g.wake(f);
  } else {
    f.hp = 0; f.state = 'dead'; g.onFoeDead(f);
  }
  expect(g.patches.map(p => p.from)).toEqual([outside.id, undefined]);
  expect(g.shots.map(p => p.from)).toEqual([outside.id]);
  expect(g.tells.map(p => p.from)).toEqual([outside.id]);
  expect(aide.state).toBe('dead');
  run(g, 32);
  expect(shots).toBe(1);
  expect(hero).toBe(1);
});
