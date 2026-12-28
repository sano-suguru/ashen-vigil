import { expect, test } from 'vitest';
import { holylamp } from '../../src/art/works';
import { Game } from '../../src/game/game';
import { mechOf } from '../../src/game/mechanisms';
import { REMNANT } from '../../src/world/land/remnantset';
import { spotLook, spotShown, useSpot } from '../../src/game/spots';
import { spot } from '../../src/game/paths/wayside';
import { arena, foe, run } from '../helpers/game';

function at(id: string) { const g = new Game({ seed: 11 }); g.enter('home'); g.enter(id); return g; }
function go(g: Game, mark: string) {
  const p = g.zone.mark(mark); g.hero.x = p.x; g.hero.y = p.y;
}
function time(g: Game, sec: number) {
  const m = mechOf(g.zone.id)!;
  for (let i = 0; i < sec * 60; i++) { g.hero.wet = 0; m.tick!(g, 1 / 60); }
}
const press = (g: Game, id: string) => useSpot(g, spot(g, id));

test('鐘の音が違う。順を間違えると水が戻る。同じ鐘で百人呼び出せない', () => {
  const g = at('abbey');
  go(g, 'low'); time(g, 1); expect(g.hero.wet).toBeCloseTo(1);
  press(g, 'belllow'); time(g, 1.5); expect(g.hero.wet).toBeCloseTo(2 / 3);
  const n = g.foes.length;
  for (let i = 0; i < 20; i++) press(g, 'bellthin');
  time(g, 1.5);
  expect(g.hero.wet).toBeCloseTo(1); expect(g.foes.length - n).toBeLessThanOrEqual(10);
  expect(g.foes.slice(n).every(f => f.noLoot)).toBe(true);
  g.takeFx();
  for (const k of ['low', 'crack', 'thin']) press(g, 'bell' + k);
  expect(g.takeFx().filter(e => e.k === 'bell').map(e => e.text)).toEqual(['belllow', 'bellcrack', 'bellthin']);
  time(g, 4); expect(g.hero.wet).toBe(0); expect(g.flags['abbey/open']).toBe(1);
});

test('霧の宿は戸が開いている。灯をともせば息が戻り、宿のそばは安全', () => {
  const g = at('inn');
  expect(g.zone.marks.has('bossgate')).toBe(false);
  go(g, 'well'); time(g, 5);
  expect(g.hero.statuses.rot).toBe(0);
  time(g, 1.1); expect(g.hero.statuses.rot).toBeGreaterThan(0);
  g.hero.statuses.rot = 0;
  const lamp = () => spotLook(g, spot(g, 'lamp1'));
  expect(lamp()).toEqual(['remnantset', REMNANT.darkLamp, 0]);
  press(g, 'lamp1'); time(g, 7); expect(g.hero.statuses.rot).toBe(0); expect(g.mechState.breath).toBe(0);
  expect(lamp()).toEqual(['remnantset', REMNANT.innLamp, 0]);
  expect(g.zone.lights.filter(l => l.smoke === 'covered')).toHaveLength(1);
  go(g, 'hall'); time(g, 7); expect(g.hero.statuses.rot).toBe(0);
  g.enter('home'); g.enter('inn');
  expect(lamp()).toEqual(['remnantset', REMNANT.innLamp, 0]);
  expect(g.zone.lights.filter(l => l.smoke === 'covered')).toHaveLength(1);
});

test('巨木は生垣の前で根を誘って抜ける。三つの心臓は残せる', () => {
  const g = at('tree');
  go(g, 'bossgate'); g.foes = g.foes.filter(f => f.kind === 'rootheart');
  g.hero.ghost = 3;
  run(g, 102); expect(g.flags['tree/open']).toBe(1);
  expect(g.foes.filter(f => f.kind === 'rootheart')).toHaveLength(3);
  g.enter('home'); g.enter('tree');
  const bars = g.zone.props.filter(p => p.tag === 'bossgate');
  expect(bars.length).toBeGreaterThan(0);
  expect(bars.every(p => p.hidden)).toBe(true);
  const p = g.zone.mark('bossgate');
  expect(g.zone.free(p.x, p.y)).toBe(true);
});

test('三つの心臓のどれを壊しても奥へ行ける。消えた脈は戻らない', () => {
  const g = at('tree'), guard = 'tree/heart1';
  const f = g.foes.find(q => g.zone.packs[q.pack - 1]?.guard === guard)!;
  const m = g.zone.lights.filter(l => l.pulse).length;
  f.hp = 0; f.state = 'dead'; g.onFoeDead(f);
  expect(g.flags['tree/open']).toBe(1);
  expect(g.flags['won:tree/heart0']).toBeUndefined();
  expect(g.zone.lights.filter(l => l.pulse)).toHaveLength(m - 1);
  g.enter('home'); g.enter('tree');
  expect(g.zone.lights.filter(l => l.pulse)).toHaveLength(m - 1);
});

test.each([5, 7, 42, 9377])('礼拝堂 %i で消した灯から光が消え、戻っても芯が落ちたままになる', seed => {
  const g = new Game({ seed }); g.enter('chapel');
  function lit(i: number) {
    const p = spot(g, 'snuff' + i);
    const model = holylamp(spotLook(g, p)![1]);
    return [model.lights.length, g.zone.lights.filter(l => l.x === p.x && l.y === p.y && l.r === 340).length];
  }
  expect(lit(2)).toEqual([1, 1]);
  press(g, 'snuff2');
  expect(lit(2)).toEqual([0, 0]);
  g.enter('marsh'); g.enter('chapel');
  expect(lit(2)).toEqual([0, 0]);
  for (const i of [0, 1, 3, 4]) expect(lit(i)).toEqual([1, 1]);
});

test('礼拝堂は一灯で開き、三灯の蝋と五灯の床下は別の報酬。消した後から起きた者にも影響する', () => {
  const g = at('chapel'), cache = spot(g, 'dark-chest');
  press(g, 'snuff0'); expect(g.flags['chapel/open']).toBe(1);
  for (let i = 1; i <= 2; i++) press(g, 'snuff' + i);
  expect(g.drops.some(d => d.item)).toBe(true);
  expect(spotShown(g, cache)).toBe(false);
  const power = () => g.foes.find(f => g.zone.packs[f.pack - 1]?.wake === 'snuff2' && f.rank === 0)!.dmgK;
  const m = power();
  press(g, 'snuff3'); press(g, 'snuff4');
  expect(spotShown(g, cache)).toBe(true); expect(power()).toBeCloseTo(m * 1.21);
  g.enter('home'); g.enter('chapel'); expect(power()).toBeCloseTo(m * 1.21);
});

test('敵の火の境目で同じ火に重ねて焼かれない。強い方が先でも後でも同じ', () => {
  const exposure = (d: number[]) => {
    const g = arena(), h = g.hero, was = h.hp;
    d.forEach((n, i) => g.foePatch('fire', h.x + (i ? 13 : -13), h.y, 24, 4, n));
    run(g, 26);
    const first = was - h.hp;
    run(g, 30);
    return [first, was - h.hp];
  };
  const one = exposure([8]);
  expect(one[0]).toBeGreaterThan(0);
  expect(one[1]).toBeGreaterThan(one[0]);
  expect(exposure([4, 8])).toEqual(one);
  expect(exposure([8, 4])).toEqual(one);
});

test('三つの根に近づき、進路の棘・退路の縄・追手ごと潰す横木を見分ける', () => {
  for (const i of [0,1,2]) {
    const g = at('tree'), h = g.hero;
    const f = g.foes.find(q => g.zone.packs[q.pack - 1]?.guard === 'tree/heart' + i)!;
    expect(f.kind).toBe('rootheart');
    expect(f.tint).toBe(i);
    expect(f.rank).toBe(0);
    g.foes = [f]; f.state = 'chase'; f.vx = 115;
    const x = f.x, p = g.zone.near(f.x-118, f.y, 7);
    h.x = p.x; h.y = p.y; h.wx = 80; h.ghost = 2;
    g.tick = 132;
    mechOf('tree')!.tick!(g, 1/60);
    const warn = g.tells.find(t => t.omen === ['root','noose','shadow'][i])!;
    expect(f.cds.signal).toBe(1);
    if (i === 0) expect(warn.x).toBeCloseTo(h.x+24);
    if (i === 1) expect(warn.x).toBeLessThan(h.x);
    if (i === 2) {
      expect(warn.shape).toBe('line');
      const q = foe(g,'zombie',0,0,{ still:true }), hp = q.hp;
      h.x = f.x - 58;
      run(g,65);
      expect(q.hp).toBeLessThan(hp);
    } else {
      run(g,65);
      expect(g.foes.some(q => q.kind === 'hanged' && q.noLoot && q.pack === f.pack)).toBe(i === 1);
      if (!i) expect(g.takeFx().some(e => e.k === 'rootring')).toBe(true);
    }
    expect(f.x).toBe(x);
    f.hp = 0; f.state = 'dead'; g.onFoeDead(f);
    expect(g.foes.some(q => q.noLoot && q.pack === f.pack && q.hp > 0)).toBe(false);
  }
});

test('根が切れたら、予告も次の落下も消える', () => {
  const g = at('tree'), h = g.hero;
  const f = g.foes.find(q => g.zone.packs[q.pack - 1]?.guard === 'tree/heart2')!;
  f.state = 'chase'; g.foes = [f];
  h.x = f.x; h.y = f.y + 90;
  g.tick = 132;
  mechOf('tree')!.tick!(g, 1/60);
  expect(g.tells.some(t => t.by === f.kind)).toBe(true);
  f.hp = 0; f.state = 'dead'; g.onFoeDead(f);
  expect(g.tells.some(t => t.by === f.kind)).toBe(false);
  run(g, 66);
  expect(g.takeFx().some(e => e.k === 'bough')).toBe(false);
});
