import { expect, test } from 'vitest';
import { foe, run, learn, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { SOLID } from '../../src/world/zone';
import { hurtHero, hitFoe } from '../../src/game/combat';

const east = (i: number) => ({ skills: i ? 0 : 1 });
const turn = (i: number) => ({ skills: i ? 0 : 1, ax: i < 10 ? 2400 : i < 23 ? 2143 : 2550, ay: i < 10 ? 2048 : i < 23 ? 1630 : 1953 });

test('名無しの鉄札は一回の入力で三方向へ進める。途中で曲がればそこにしか届かない', () => {
  const g = heirloom('sword', 'erasedname');
  const a = foe(g, 'zombie', 55, 0, { still: true, hp: 1e6 });
  const b = foe(g, 'zombie', 95, -60, { still: true, hp: 1e6 });
  const c = foe(g, 'zombie', 162, -93, { still: true, hp: 1e6 });
  const out = foe(g, 'zombie', 193, 0, { still: true, hp: 1e6 });
  run(g, 50, turn);
  for (const f of [a, b, c]) expect(f.hp).toBeLessThan(f.max);
  expect(out.hp).toBe(out.max);
  expect(g.hero.x).toBeCloseTo(2238, -1);
  expect(g.hero.y).toBeCloseTo(1953, -1);
  expect(g.hero.ghost).toBeLessThanOrEqual(0);
  expect(g.hero.cds.lunge).toBeGreaterThan(1);
  expect(g.takeFx().filter(e => e.art === 'slipCut')).toHaveLength(3);
});

test.each([false, true])('回避で踏み込みを中断（鉄札 %s）。回避の後で勝手にもう一度進まない', triple => {
  const g = heirloom('sword', ...(triple ? ['erasedname'] : []));
  if (!triple) learn(g, 'lunge');
  run(g, 6, east);
  const x = g.hero.x;
  run(g, 54, i => ({ dodge: i === 0, my: 1 }));
  expect(g.hero.x).toBeCloseTo(x);
  expect(g.hero.y).toBeGreaterThan(2120);
  expect(g.takeFx().filter(e => e.k === 'dash')).toHaveLength(1);
});

test('鏡は受け流しに成功した時だけ現れる。継続ダメージと正面には使わず、背への一撃だけを防ぐ', () => {
  const g = heirloom('sword', 'mirror'), h = g.hero, p = g.relics.retinue;
  const f = foe(g, 'skeleton', -119, 2, { still: true, hp: 1e6 });
  run(g, 9, east);
  expect(p.mirror).toBeNull();
  hurtHero(g, 34, 'cut', h.x + 22, h.y);
  expect(h.hp).toBe(g.stats.hp);
  expect(p.mirror).not.toBeNull();
  run(g, 34);
  hurtHero(g, 15, 'taint', h.x - 13, h.y, { dot: true });
  hurtHero(g, 20, 'cut', h.x + 12, h.y);
  expect(p.mirror).not.toBeNull();
  const hp = h.hp;
  expect(hp).toBeLessThan(g.stats.hp);
  hurtHero(g, 34, 'pierce', h.x - 18, h.y, { foe: f });
  expect(h.hp).toBe(hp);
  expect(p.mirror).toBeNull();
  expect(f.hp).toBeLessThan(f.max);
  hurtHero(g, 6, 'pierce', h.x - 16, h.y, { foe: f });
  expect(h.hp).toBeLessThan(hp);
  expect(g.takeFx().filter(e => e.art === 'lookingGlass')).toHaveLength(1);
});

test('鏡は主人公の背中に従って向きを変える。四秒後には守ってくれない', () => {
  const g = heirloom('sword', 'mirror'), h = g.hero;
  run(g, 7, east);
  hurtHero(g, 29, 'blunt', h.x + 12, h.y);
  run(g, 60, { ax: h.x - 42 });
  hurtHero(g, 13, 'cut', h.x - 16, h.y);
  expect(g.relics.retinue.mirror).not.toBeNull();
  run(g, 190);
  expect(g.relics.retinue.mirror).toBeNull();
  const hp = h.hp;
  hurtHero(g, 31, 'cut', h.x - 16, h.y);
  expect(h.hp).toBeLessThan(hp);
});

test.each([false, true])('葬列は歩いた道の骸を一つだけ納める。角を曲がった先でだけ火葬する（骸あり %s）', full => {
  const g = heirloom('sword', 'erasedname', 'procession');
  if (full) for (const dy of [-42, -64]) {
    const f = foe(g, 'zombie', 95, dy, { hp: 1 });
    hitFoe(g, f, { dmg: 12, type: 'blunt' }, 2048, 2048);
  }
  run(g, 50, turn);
  const q = g.relics.retinue.biers[0];
  expect(q.path.length).toBeGreaterThan(4);
  expect(q.y).toBeLessThan(2029);
  expect(q.x).toBeCloseTo(2143, -1);
  wear(g, 'mace');
  run(g, 90);
  expect(g.bodies).toHaveLength(full ? 1 : 0);
  expect(g.relics.retinue.biers).toHaveLength(0);
  if (full) {
    const p = g.patches.find(p => p.kind === 'fire')!;
    expect(p.x).toBeCloseTo(2238, -1);
    expect(p.y).toBeCloseTo(1953, -1);
  } else expect(g.patches.some(p => p.kind === 'fire')).toBe(false);
});

test.each([false, true])('葬列に追いつかれても棺は一度だけ落ちる。三歩目で壁沿いに曲がる %s', turn => {
  const g = heirloom('sword', 'erasedname', 'procession'), h = g.hero, z = g.zone;
  for (let i = -160; i <= 16; i += 4) z.nav[z.cellOf(h.x + 16, h.y + i)] = SOLID;
  run(g, 28, east);
  const b = g.relics.retinue.biers[0];
  expect(b.path).toHaveLength(0);
  expect(b.x).toBeCloseTo(h.x, -1);
  run(g, 76, turn ? { ax: h.x, ay: h.y - 100 } : {});
  const falls = g.takeFx().filter(e => e.art === 'emptyBier');
  expect(falls).toHaveLength(1);
  expect(falls[0].x).toBeCloseTo(h.x, -1);
  expect(falls[0].y).toBeCloseTo(turn ? 1953 : 2048, -1);
  expect(g.relics.retinue.biers).toHaveLength(0);
});

test('主人公と葬列の間に戸が下りたら、棺は手前で止まり追い直さない', () => {
  const g = heirloom('sword', 'erasedname', 'procession'), z = g.zone;
  run(g, 24, east);
  z.nav[z.cellOf(2064, 2048)] = SOLID;
  run(g, 12);
  expect(g.hero.x).toBeGreaterThan(2200);
  const falls = g.takeFx().filter(e => e.art === 'emptyBier');
  expect(falls).toHaveLength(1);
  expect(falls[0].x).toBeLessThan(2064);
  expect(g.relics.retinue.biers).toHaveLength(0);
});

test('空の棺にも重量がある。追ってきた敵が押し戻され、二度は当たらない', () => {
  const g = heirloom('sword', 'procession');
  run(g, 21, east);
  const f = foe(g, 'zombie', -38, 0, { hp: 1e6, still: true });
  const x = f.x;
  run(g, 53);
  expect(f.x).toBeGreaterThan(x);
  expect(g.takeFx().filter(e => e.id === f.id && e.k === 'hit')).toHaveLength(1);
  expect(g.patches.some(p => p.kind === 'fire')).toBe(false);
});

test('質流れの剣は最初の二回だけ払い戻し、三度目は止められた足元で十字が交わる', () => {
  const g = heirloom('sword', 'pricetag', 'erasedname');
  // 三連続の斬撃でも銅貨は一回の入力で一枚。
  run(g, 48, east);
  expect(g.relics.tolls).toBe(1);
  expect(g.buffed('credit')).toBe(true);
  expect(g.takeFx().filter(e => e.k === 'pawn')).toHaveLength(0);

  const q = heirloom('sword', 'pricetag'), h = q.hero;
  for (const n of [1, 2]) {
    const spirit = h.spirit;
    run(q, 27, i => ({ ...east(i), ax: h.x + 160 }));
    expect(h.spirit).toBeGreaterThanOrEqual(spirit - 8.1);
    expect(q.relics.tolls).toBe(n);
    expect(q.takeFx().filter(e => e.k === 'pawn')).toHaveLength(0);
  }
  const near = foe(q, 'armor', 14, 0, { still: true, hp: 1e6 });
  const far = foe(q, 'zombie', 93, 28, { still: true, hp: 1e6 });
  const side = foe(q, 'zombie', -37, -37, { still: true, hp: 1e6 });
  const x = h.x;
  run(q, 18, i => ({ ...east(i), ax: x + 100 }));
  expect(q.relics.tolls).toBe(0);
  expect(q.takeFx().filter(e => e.k === 'pawn')).toHaveLength(2);
  expect(near.hp).toBeLessThan(near.max);
  expect(far.hp).toBe(far.max);
  expect(side.hp).toBeLessThan(side.max);
});
