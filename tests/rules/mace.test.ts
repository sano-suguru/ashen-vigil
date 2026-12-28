import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { handling } from '../../src/game/handling';
import { swing } from '../../src/game/swing';
import { SOLID, WALLED } from '../../src/world/zone';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';

const still = { still: true, hp: 5000 };
function fence(g: Game, material: number): void {
  for (let i = -100; i <= 100; i += 8) g.zone.nav[g.zone.cellOf(g.hero.x + 56, g.hero.y + i)] = material;
}

test('鈴を付けるのは向かい合った列の近い五体。順番を入れ替えても同じ五体の周囲へ一度ずつ響く', () => {
  for (const rev of [false,true]) {
    const g = arena({ seed: 42 }), { x, y } = g.hero;
    const w = wear(g, 'mace', 'weapon', { level: 3, make: 3, virtues: ['gong'] });
    const fs = [[25,-4],[35,0],[39,-18],[42,21],[17,-21],[17,17],[26,27],[26,-27]]
      .map(([dx, dy]) => foe(g, 'rat', dx, dy, still));
    if (rev) g.foes.reverse();
    const steps = handling('mace', w).swings;
    run(g, 1);
    swing(g, steps[0], 0);
    const marked = fs.filter(f => f.cds.gong > 0);
    expect(marked.map(f => fs.indexOf(f))).toEqual([0,1,4,5,6]);
    expect(g.takeFx().filter(e => e.k === 'tune')).toHaveLength(1);
    fs.forEach((f,i) => { f.x = x + 84 + i*19; f.y = y + (-1)**i*63; });
    run(g, 1);
    const echoes: Foe[] = [];
    g.probe = (f,h) => {
      if (!h?.far) return;
      expect(fs.some(e => e.cds.gong > 0)).toBe(false);
      echoes.push(f);
    };
    swing(g, steps[2], 2);
    expect(g.takeFx().filter(e => e.art === 'resound').map(e => e.x).sort()).toEqual(marked.map(f => f.x).sort());
    expect(echoes).toHaveLength(fs.length);
    expect(new Set(echoes)).toEqual(new Set(fs));
  }
});

test('三打目の直撃で死んだ敵の鈴は鳴る。既に外れた鈴は鳴らない', () => {
  const g = arena();
  const w = wear(g, 'mace', 'weapon', { virtues: ['gong'] });
  const steps = handling('mace', w).swings;
  const f = foe(g, 'zombie', 36, 0, still);
  run(g, 1);
  swing(g, steps[0], 0);
  run(g, 190);
  swing(g, steps[2], 2);
  expect(g.takeFx().some(e => e.art === 'resound')).toBe(false);
  f.x = g.hero.x + 36;
  swing(g, steps[0], 0);
  expect(f.cds.gong).toBeGreaterThan(0);
  f.hp = 1;
  swing(g, steps[2], 2);
  expect(f.hp).toBeLessThanOrEqual(0);
  expect(g.takeFx().filter(e => e.art === 'resound')).toHaveLength(1);
});

test('鎖の鉄球を落とした場所は三度揺れる。柵の向こうは飛び越えた石だけが届く', () => {
  for (const material of [SOLID, WALLED]) {
    const g = arena(), { x, y } = g.hero;
    const w = wear(g, 'mace', 'weapon', { make: 2, virtues: ['quake','rubble'] });
    const near = foe(g, 'zombie', 24, 0, still), behind = foe(g, 'rat', 73, 0, still);
    const edge = foe(g, 'rat', 86, 32, still);
    const high = foe(g, 'crow', 28, -24, still); high.z = 53;
    const far = foe(g, 'zombie', 150, 14, still);
    fence(g, material);
    run(g, 1, { ax: x+150, ay: y });
    swing(g, handling('mace',w).swings[2], 2);
    const hits: Foe[] = [];
    g.probe = (f,h) => { if (h?.far) hits.push(f); };
    const start = x + 39;
    expect(g.lobs.map(l => l.x0)).toEqual([start,start,start]);
    expect(g.lobs.map(l => l.x1 - x)).toEqual([141,150,141]);
    g.hero.x -= 60;
    run(g, 90, { ax: x-200, ay: y });
    const events = g.takeFx();
    expect(events.filter(e => e.art === 'tremorDust').map(e => e.x)).toEqual([start,start,start]);
    expect(events.filter(e => e.art === 'chips')).toHaveLength(3);
    expect(hits.filter(f => f === near)).toHaveLength(1);
    expect(hits.filter(f => f === far)).toHaveLength(1);
    expect(hits).not.toContain(edge);
    // 柵越しでも鉄球自体は届く。打撃の押し出しで石の落ちる所まで運んだ場合だけ石に当たる。
    expect(hits.filter(f => f === behind)).toHaveLength(material === WALLED ? 1 : 0);
    expect(behind.x - x > 110).toBe(material === WALLED);
    expect(hits).not.toContain(high);
  }
});

test('溜め打ちは全武器で正面を払う。大矢を装填しても、倍の重みを失わない', () => {
  for (const family of ['sword','great','spear','mace','bow','rite'] as const) {
    const g = arena(), { x, y } = g.hero;
    const w = wear(g, family, 'weapon', { virtues: family === 'bow' ? ['stake'] : [] });
    wear(g, 'gauntlets', 'hands', { virtues: ['load'] });
    fence(g, SOLID);
    const add = (dx: number, z: number, team: 'hero' | 'foe' = 'foe') =>
      g.shoot({ team, x:x+dx, y, z, vx:-200, vy:0, r:5, hit:{type:'blunt',dmg:8}, life:1.3,
        chain:0, home:0, pierce:0, ret:false, look:'arrow' });
    const shots = [add(-55,13),add(35,13),add(44,61),add(73,16),add(112,12),add(35,13,'hero')];
    const step = handling(family,w).swings[0];
    g.hero.aim = 0;
    swing(g, step, 0);
    expect(shots.map(q => g.shots.includes(q))).toEqual([true,false,true,true,true,true]);
    const next = add(29,12);
    swing(g, step, 0);
    expect(g.shots).toContain(next);
    if (family === 'bow') expect(g.shots.filter(s => s.hit.pin).map(s => s.hit.poise)).toEqual([92,46]);
  }
});
