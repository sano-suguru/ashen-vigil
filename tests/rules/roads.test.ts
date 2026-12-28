import { expect, test } from 'vitest';
import { DOWNWIND, front, pressure } from '../../src/game/paths/downwind';
import { DAY_LEN } from '../../src/game/clock';
import { buildZone } from '../../src/game/places';
import { Game } from '../../src/game/game';
import { spotShown, useSpot } from '../../src/game/spots';
import { mark, spot, flag, dist } from '../../src/game/paths/wayside';
import { circle, strike } from '../../src/game/combat';
import { REMNANT as R } from '../../src/world/land/remnantset';
import { foe, run } from '../helpers/game';

const enter = (id: string) => {
  const g = new Game({ seed: 42 });
  g.enter(id); g.hero.ghost = 0; g.time = 140; g.foes = [];
  return g;
};
function stand(g: Game, id: string, dx = 0) {
  const p = mark(g, id);
  g.hero.x = p.x + dx; g.hero.y = p.y;
}
const shape = (g: Game, tag: string) => g.zone.props.find(q => q.tag === tag)?.variant;

test.each([
  ['field', 2, R.harvest], ['marsh', 42, R.strand], ['high', 6, R.leeward], ['city', 42, R.bier],
] as const)('%s の入口では街道を塞がず、進む先の出来事を見せる', (id, seed, variant) => {
  const z = buildZone(id, seed), p = z.mark('in');
  const q = z.props.find(o => o.tag === 'margin' && !o.hidden)!;
  expect([q.kind, q.variant]).toEqual(['remnantset', variant]);
  expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(215);
  expect(z.fits(p.x, p.y, 7)).toBe(true);
  const back = z.portals.find(t => t.to === (id === 'city' ? 'high' : 'home'))!;
  expect(z.sees(p.x, p.y, back.x, back.y)).toBe(true);
  if (id === 'city') expect(z.props.some(o => o.kind === 'brazier' && o.variant === 4)).toBe(false);
});

test('農地の納屋は開けるまで静かで、置き去りにした男は再訪しても一人だけ', () => {
  const g = enter('field');
  const inside = () => g.foes.filter(f => g.zone.packs[f.pack - 1]?.wake === 'barn');
  stand(g, 'latch'); run(g, 39, { attack: true, ay: g.hero.y - 80, ax: g.hero.x });
  expect(inside()).toHaveLength(0);
  expect(shape(g, 'barn')).toBe(R.barn);
  useSpot(g, spot(g, 'barn'));
  expect(inside()).toHaveLength(1);
  g.enter('field');
  expect(inside()).toHaveLength(1);
  expect(shape(g, 'barn')).toBe(R.brokenBarn);
  expect(spotShown(g, spot(g, 'barn'))).toBe(false);
});

test('古戦場の据え弩は主人公を捉える。発射前に離れれば射線の敵だけに一度ずつ当たる', () => {
  const g = enter('field');
  stand(g, 'muzzle', 166);
  const a = foe(g, 'zombie', 70, 0, { still: true, hp: 2000 });
  const b = foe(g, 'skeleton', 172, 0, { still: true, hp: 2000 });
  run(g, 18);
  expect(g.tells.some(t => t.id === g.mechState.bolt && t.r > 360)).toBe(true);
  const hp = g.hero.hp;
  g.hero.y += 51;
  run(g, 146);
  expect(g.hero.hp).toBe(hp);
  const hits = g.takeFx().filter(e => e.k === 'hit');
  for (const q of [a, b]) {
    const all = hits.filter(e => e.id === q.id);
    expect(all).toHaveLength(1);
    expect(all[0].type).toBe('pierce');
    expect(all[0].n).toBeGreaterThan(40);
    expect(q.max - q.hp).toBeCloseTo(all[0].n!, 7);
  }
  expect(g.movingProps).toHaveLength(0);
  stand(g, 'muzzle', 166); run(g, 258);
  expect(g.hero.hp).toBeLessThan(hp);
});

test('弦を切ると直前でも発射を止められる。部材は弩まで取りに行く', () => {
  const g = enter('field');
  stand(g, 'muzzle', 167); run(g, 34);
  const hp = g.hero.hp, p = mark(g, 'string');
  strike(g, circle(p.x, p.y, 14), { type: 'cut', dmg: 1 });
  expect(g.tells.some(t => t.id === g.mechState.bolt)).toBe(false);
  expect(flag(g, 'slack')).toBe(1);
  run(g, 120);
  expect(g.hero.hp).toBe(hp);
  expect(g.flags['salvage:field']).toBeUndefined();
  g.enter('field');
  expect(shape(g, 'siege')).toBe(R.unstrung);
  useSpot(g, spot(g, 'cord'));
  expect(g.flags['salvage:field']).toBe(1);
  expect(spotShown(g, spot(g, 'cord'))).toBe(false);
});

test('渡しは往復。網を逃しても引き返して入手でき、入手後は杭だけになる', () => {
  const g = enter('marsh');
  stand(g, 'pier');
  run(g, 1, { use: true });
  expect(g.mechState.aboard).toBe(1);
  run(g, 360);
  expect(dist(g.hero, mark(g, 'lock'))).toBeLessThan(14);
  expect(g.zone.passes(g.hero.x, g.hero.y, 4)).toBe(true);
  expect(g.flags['salvage:marsh']).toBeUndefined();
  run(g, 1, { use: true }); expect(g.mechState.aboard).toBe(2);
  const q = mark(g, 'fishnet');
  run(g, 177, () => ({ ax: q.x, ay: q.y, attack: dist(g.hero, q) < 69 }));
  expect(g.flags['salvage:marsh']).toBe(1);
  run(g, 178);
  expect(dist(g.hero, mark(g, 'pier'))).toBeLessThan(14);
  g.enter('marsh');
  expect(shape(g, 'fishnet')).toBe(R.barepost);
});

test('水路上の死亡で素材が水中に残らない', () => {
  const g = enter('marsh');
  stand(g, 'lock');
  run(g, 1, { use: true }); run(g, 130);
  expect(dist(g.hero, mark(g, 'lock'))).toBeGreaterThan(300);
  g.bag.iron = 7; g.heroDown(null);
  expect(g.lost?.dock).toBe(true);
  expect(g.lost?.mats.iron).toBe(7);
  expect(dist(g.lost!, mark(g, 'lock'))).toBeLessThan(1);
});

function setWind(g: Game, n: number) {
  g.time = 26.1 + n - (g.day * DAY_LEN + g.zone.seed % 431 / 60) % 8.7;
}

test('灰の野では同じ熱風が矢・敵弾・火を押す。油と石の陰には届かない', () => {
  const g = enter('high');
  stand(g, 'ash'); setWind(g, 2.675);
  const c = mark(g, 'ash'), b = front(g)!;
  expect(b.u).toBeCloseTo(0);
  expect(pressure(g, b, c)).toBeCloseTo(1);
  const wall = mark(g, 'ash1');
  const back = { x: wall.x + 56, y: wall.y };
  expect(g.zone.passes(back.x, back.y, 4)).toBe(true);
  expect(pressure(g, { ...b, u: back.x - c.x }, back)).toBe(0);
  const towers = (['hero', 'foe'] as const).map(team => g.shoot({ ...c, team, z: 6, vx: 0, vy: 165, r: 3, hit: { type: 'pierce', dmg: 2 }, life: 4, pierce: 0, chain: 0, ret: false, look: 'arrow', home: 0 }));
  for (const k of ['fire', 'oil'] as const) g.patch(k, c.x, c.y, 29, 6, { type: 'fire', dmg: 2 }, 0.51);
  const q = foe(g, 'kite', 23);
  q.z = 24;
  DOWNWIND.tick!(g, 1 / 60);
  expect(q.z).toBe(0); expect(q.state).toBe('stagger');
  for (const s of towers) expect(s.vx).toBeGreaterThan(2);
  expect(g.patches[0].x).toBeGreaterThan(c.x + 1); expect(g.patches[1].x).toBe(c.x);
});

test('風に払われた荷台は再訪しても露出し、耐火煉瓦は一度だけ使える', () => {
  const g = enter('high');
  const p = spot(g, 'brick');
  expect(spotShown(g, p)).toBe(false);
  stand(g, 'ash'); setWind(g, 1.48);
  run(g, 28);
  expect(shape(g, 'brick')).toBe(R.fired);
  expect(spotShown(g, p)).toBe(true);
  g.enter('high');
  const fresh = spot(g, 'brick');
  expect(spotShown(g, fresh)).toBe(true);
  useSpot(g, fresh); expect(g.flags['salvage:high']).toBe(1);
  expect(spotShown(g, fresh)).toBe(false);
});

function mourners() {
  const g = new Game({ seed: 42 }); g.enter('city');
  g.foes = g.foes.filter(f => g.zone.packs[f.pack - 1]?.guard === 'city/mourners');
  g.hero.ghost = 0;
  expect(g.foes.length).toBe(4);
  return g;
}

test('市壁の葬列。車と衛兵が一緒に進み、後ろから鐘の舌を抜くと音が止まる', () => {
  const g = mourners(), car = g.movingProps[0], start = { ...car };
  run(g, 75);
  expect(dist(car, start)).toBeGreaterThan(41);
  for (const f of g.foes) {
    expect(f.state).toBe('sleep');
    expect(f.walk).toBeGreaterThan(1);
    expect(dist(f, f.post!)).toBeLessThan(8);
  }
  const back = spot(g, 'clapper');
  g.hero.x = back.x; g.hero.y = back.y; g.takeFx();
  run(g, 1, { use: true });
  expect(g.flags['salvage:city']).toBe(1);
  expect(g.foes.every(f => f.state === 'sleep')).toBe(true);
  expect(spotShown(g, back)).toBe(false);
  run(g, 271);
  expect(g.takeFx().some(e => e.k === 'deathbell')).toBe(false);
});

test('車を射ると鐘が鳴り、周囲の別の群れも起きる。止めた位置は再訪しても残る', () => {
  const g = mourners(), car = g.movingProps[0];
  g.hero.x = car.x; g.hero.y = car.y + 79;
  const pass = foe(g, 'skeleton', 32);
  pass.state = 'sleep';
  strike(g, circle(car.x, car.y, 6), { dmg: 1, type: 'pierce', far: true });
  expect(pass.state).toBe('chase');
  expect(g.takeFx().filter(e => e.k === 'peal')).toHaveLength(1);
  expect(g.foes.some(f => f.post)).toBe(false);
  g.enter('city');
  expect(dist(g.movingProps[0], car)).toBeLessThan(1);
  const p = { ...g.movingProps[0] };
  run(g, 87);
  expect(dist(g.movingProps[0], p)).toBe(0);
  expect(spotShown(g, spot(g, 'clapper'))).toBe(true);
});

test.each([1, 4, 5, 42])('修道院側の桟橋からも網を切れる。二艘のすれ違う水は橋の下に隠れない　シード %i', seed => {
  const g = new Game({ seed, origin: 'knight' });
  g.enter('marsh');
  g.foes = []; g.hero.ghost = 0;
  const net = mark(g, 'fishnet'), dock = g.zone.bridges.find(b => b.kind === 'wood')!;
  expect(dist(net, dock) - dock.half).toBeGreaterThanOrEqual(48);
  const p = g.zone.near(net.x, net.y, 6, 60);
  expect(g.zone.fits(p.x, p.y, 6)).toBe(true);
  expect(g.zone.wade(p.x, p.y)).toBe(0);
  g.hero.x = p.x; g.hero.y = p.y;
  run(g, 66, { ax: net.x, ay: net.y, attack: true });
  expect(g.flags['salvage:marsh']).toBe(1);
});
