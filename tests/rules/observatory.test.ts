import { expect, test } from 'vitest';
import { act, arena, foe, run } from '../helpers/game';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { stagger } from '../../src/game/combat';
import { HIGHHOLD as H } from '../../src/world/land/highhold';

function aim(move: 'fall' | 'step', wing = false) {
  const g = arena(), h = g.hero, f = foe(g,'stargazer',move === 'step' ? 39 : 234,0,{rank:3});
  if (wing) g.flags['won:test/wing'] = 1;
  f.state = 'act'; f.phase = 1; f.tgt = h; f.wait = 0;
  f.script = FOES.stargazer.moves.find(m => m.id === move)!.run(g,f);
  return {g,h,f};
}

test.each(['交点','輪の内側','一巡目だけ回避','星図を破る'])('星読みの軌道上の当たり方　%s', what => {
  const {g,h,f} = aim('fall'), cx = h.x, cy = h.y;
  run(g,2);
  const t = g.tells.find(t => t.transit)!, q = t.transit!;
  const dx = what === '輪の内側' ? 78 : 0;
  const times: number[] = [];
  for (let i=0; i<207; i++) {
    h.x = cx + dx*Math.cos(q.axis); h.y = cy + dx*Math.sin(q.axis);
    h.hp = g.stats.hp;
    if (i === 72 && what === '一巡目だけ回避') h.ghost = 0.56;
    if (i === 113 && what === '星図を破る') stagger(g,f,3);
    g.update(act({},g));
    if (h.hp < g.stats.hp) {
      expect(Math.hypot(t.x-h.x,t.y-h.y)).toBeLessThanOrEqual(22+h.r+1);
      times.push(q.tick);
    }
  }
  expect(g.tells.some(t => t.transit)).toBe(false);
  if (what === '交点') {
    expect(times).toHaveLength(2);
    expect(times[1] - times[0]).toBeCloseTo(q.steps/2,-1);
  } else if (what === '輪の内側') expect(times).toHaveLength(0);
  else {
    expect(times).toHaveLength(1);
    expect(times[0] > q.steps/2).toBe(what === '一巡目だけ回避');
  }
});

test('弟子の暦を壊すと予告が延びる。遅延や時止めで星図だけが先へ進まない', () => {
  const a = aim('fall'), b = aim('fall',true);
  run(a.g,68); run(b.g,68);
  const t = a.g.tells[0], u = b.g.tells[0];
  expect(t.transit!.tick).toBeGreaterThan(0);
  expect(u.transit!.tick).toBe(-1);
  expect(u.dur-t.dur).toBeCloseTo(0.56);
  const before = [t.x,t.y,t.t,t.transit!.tick];
  a.f.stop = 19;
  run(a.g,19);
  expect([t.x,t.y,t.t,t.transit!.tick]).toEqual(before);
  a.f.slow = 2;
  run(a.g,40);
  expect(t.transit!.tick - before[3]).toBe(30);
});

test.each([0,42])('星読みは鏡を突き抜けずに退く。残る糸を横に %i 外して追う', side => {
  const {g,h,f} = aim('step');
  const x = f.x, y = f.y;
  g.zone.put('highhold',H.LENS,x+136,y,0,{r:22,breaks:H.LENS_DOWN});
  run(g,2);
  const t = g.tells.find(t => t.shape === 'line')!;
  expect(t.r).toBeGreaterThan(100);
  for (let i=0; i<56; i++) {
    const px = f.x, py = f.y;
    g.update(act({},g));
    expect(Math.hypot(f.x-px,f.y-py)).toBeLessThan(9);
    expect(g.zone.fits(f.x,f.y,f.r)).toBe(true);
  }
  expect(f.x).toBeCloseTo(t.x+Math.cos(t.dir)*t.r,4);
  expect(f.y).toBeCloseTo(t.y+Math.sin(t.dir)*t.r,4);
  expect(Math.hypot(f.x-(x+136),f.y-y)).toBeLessThan(137);
  h.x = x+Math.cos(t.dir)*69-Math.sin(t.dir)*side;
  h.y = y+Math.sin(t.dir)*69+Math.cos(t.dir)*side;
  const hp = h.hp;
  run(g,7); expect(h.hp).toBe(hp);
  run(g,9); expect(h.hp<hp).toBe(side===0);
});

test('塔の鏡の台座をかすめる角度でも、予告した終点まで糸をたぐり切る', () => {
  const g = new Game({seed:42});
  g.enter('tower');
  const f = g.spawnPack(g.zone.packs.findIndex(p => p.boss === 'stargazer')).find(f => f.boss)!;
  g.foes = [f];
  f.x = f.homeX + 110; f.y = f.homeY;
  f.tgt = g.hero; f.state = 'act';
  const h = g.zone.near(f.x+Math.cos(3.3)*76,f.y+Math.sin(3.3)*76,8);
  g.hero.x = h.x; g.hero.y = h.y;
  const action = FOES.stargazer.moves.find(m => m.id === 'step')!.run(g,f);
  action.next();
  const t = g.tells.find(t => t.cord)!;
  for (let i=0; i<34; i++) {
    action.next();
    expect(g.zone.fits(f.x,f.y,7)).toBe(true);
  }
  expect(f.x).toBeCloseTo(t.x+Math.cos(t.dir)*t.r,5);
  expect(f.y).toBeCloseTo(t.y+Math.sin(t.dir)*t.r,5);
});
