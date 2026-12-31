import { expect, test } from 'vitest';
import { heirloom } from '../helpers/heirloom';
import { foe, run, wear } from '../helpers/game';
import { hurtHero } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

const target = { hp: 1e6, still: true };
const first = (i: number) => ({ skills: i === 0 ? 1 : 0 });
test('断罪の影の中を守り抜けば遠くの敵も崩す。即座に出れば狭く強い一打', () => {
  for (const move of [false, true]) {
    const g = heirloom('mace', 'judge'), b = g.relics.iron;
    run(g, 25, first);
    const p = b.bell!;
    expect(p.x).toBeGreaterThan(g.hero.x);
    const left = foe(g, 'zombie', 29, 10, target);
    const right = foe(g, 'zombie', 29, 91, target);
    run(g, 29, { mx: move ? -1 : 0 });
    expect(b.bell === null).toBe(move);
    run(g, 20);
    expect(b.bell).toBeNull();
    expect(left.hp).toBeLessThan(left.max);
    expect(right.hp === right.max).toBe(move);
    expect(g.takeFx().filter(e => e.art === (move ? 'ironVerdict' : 'breakingBell'))).toHaveLength(1);
  }
});

test('振り子を打つまで静かに待ち、選んだ方向の敵だけに往復一度ずつ当たる', () => {
  const g = heirloom('mace', 'clapper'), b = g.relics.iron;
  run(g, 61, first);
  const f = foe(g, 'zombie', 111, 0, target), north = foe(g, 'zombie', 0, -105, target);
  run(g, 18);
  expect(b.tongue?.d).toBe(0);
  g.takeFx();
  run(g, 36, i => ({ attack: i === 0 }));
  expect(b.tongue!.d).toBeGreaterThan(132);
  expect(f.hp).toBeLessThan(f.max);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === f.id)).toHaveLength(1);
  run(g, 42);
  expect(b.tongue).toBeNull();
  expect(north.hp).toBe(north.max);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === f.id)).toHaveLength(1);
  expect(f.x).toBeLessThan(2159);
});

test('振り子の軌道は城壁で折り返す。叩かなかった舌は消える', () => {
  const g = heirloom('mace', 'clapper');
  run(g, 69, first);
  g.zone.nav[g.zone.cellOf(2156, 2048)] = SOLID;
  const f = foe(g, 'zombie', 124, 0, target);
  run(g, 31, { attack: true });
  expect(g.relics.iron.tongue!.reach).toBeLessThan(108);
  run(g, 230);
  expect(f.hp).toBe(f.max);
  run(g, 207, first);
  expect(g.relics.iron.tongue).toBeNull();
  expect(g.takeFx().filter(e => e.k === 'swingweight')).toHaveLength(1);
});

test('髄を一片ずつ巻き、毒では失わない。半減も回復も一度きり', () => {
  const g = heirloom('mace', 'marrow'), h = g.hero, b = g.relics.iron;
  for (const dy of [0, 11, -11, 18, -18]) foe(g, 'zombie', 32, dy, target);
  run(g, 31, first);
  expect(b.splints).toHaveLength(3);
  const events = g.takeFx().filter(e => e.k === 'hit');
  expect(events.length).toBe(10);
  for (const f of g.foes) {
    expect(events.filter(e => e.id === f.id)).toHaveLength(2);
    // 骨割りが崩れを消費するので、検証中の敵の自発攻撃を止める。
    f.state = 'stagger'; f.stateT = 999;
  }
  hurtHero(g, 19, 'taint', 2010, 2048, { dot: true });
  expect(b.splints).toHaveLength(3);
  const hp = h.hp;
  hurtHero(g, 100, 'blunt', 2010, 2048);
  const loss = hp - h.hp, now = h.hp;
  expect(b.splints).toHaveLength(2);
  run(g, 344);
  expect(b.splints).toHaveLength(0);
  expect(h.hp - now).toBeCloseTo(0.04 * g.stats.hp, 3);
  const after = h.hp;
  hurtHero(g, 100, 'blunt', 2010, 2048);
  expect(after - h.hp).toBeCloseTo(2 * loss, 3);
});

test('金床は立っているだけでは落ちない。三歩歩いて止まれば、次に狙った方向を打つ', () => {
  const g = heirloom('mace', 'anvil'), b = g.relics.iron;
  run(g, 73, first);
  expect(b.shoes?.steps).toBe(0);
  run(g, 101, { mx: 1 });
  expect(b.shoes?.steps).toBe(3);
  const f = foe(g, 'armor', 0, -44, target);
  const far = foe(g, 'zombie', 0, -126, target);
  const other = foe(g, 'zombie', 121, 0, target);
  const aim = { ax: g.hero.x, ay: g.hero.y - 200 };
  run(g, 22, aim);
  expect(f.hp).toBe(f.max);
  run(g, 29, aim);
  expect(f.cds.shatter).toBeGreaterThan(2);
  expect(far.hp).toBeLessThan(far.max);
  expect(other.hp).toBe(other.max);
  expect(b.shoes?.steps).toBe(0);
  run(g, 196, aim);
  expect(g.takeFx().filter(e => e.art === 'dropAnvil')).toHaveLength(1);
});

test('鍵束は鎖に触れた時に掛かり、中心は安全。足止めは一度だけ', () => {
  const g = heirloom('mace', 'judge', 'swallowedkey');
  run(g, 31, first);
  const f = foe(g, 'zombie', 40, 0, target);
  run(g, 7);
  expect(f.root).toBe(0);
  f.x += 37;
  run(g, 1);
  expect(f.root).toBeGreaterThan(1);
  run(g, 110);
  expect(f.root).toBeLessThanOrEqual(0);
  expect(g.takeFx().filter(e => e.art === 'ironCuff')).toHaveLength(1);
});

test('鳥籠は通常の三輪の外まで広がり、帰りに一度だけ引く。設置した所から鳴る', () => {
  const g = heirloom('mace', 'clapper', 'birdcage');
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  g.refresh();
  foe(g, 'zombie', 97, 0, target);
  const outer = foe(g, 'zombie', 305, 0, target);
  run(g, 52, first);
  expect(outer.hp).toBe(outer.max);
  expect(g.relics.iron.tongue?.x).toBeGreaterThan(2135);
  run(g, 52);
  expect(outer.x).toBeLessThan(2353);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === outer.id)).toHaveLength(1);
});
