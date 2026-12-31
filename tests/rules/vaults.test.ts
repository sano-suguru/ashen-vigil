import { test, expect } from 'vitest';
import { CHUNK, ChunkBake } from '../../src/render/ground';
import { goal } from '../../src/game/goals';
import { Game } from '../../src/game/game';
import { REMNANT } from '../../src/world/land/remnantset';
import { spotLook, spotShown, useSpot } from '../../src/game/spots';
import { dist, flag, mark, spot } from '../../src/game/paths/wayside';
import { circle, strike } from '../../src/game/combat';
import { loadGame, saveGame } from '../../src/game/save';
import { foe, run } from '../helpers/game';

function enter(id: string) {
  const g = new Game({ seed: 42 }); g.enter(id);
  g.hero.ghost = 0; g.time = 360;
  return g;
}
function walk(g: Game, id: string, dx = 0, dy = 0) {
  const p = mark(g, id);
  g.hero.x = p.x + dx; g.hero.y = p.y + dy;
  return p;
}
function use(g: Game, id: string) {
  const p = spot(g, id); expect(spotShown(g, p)).toBe(true);
  g.hero.x = p.x; g.hero.y = p.y; useSpot(g, p);
}
const swing = (g: Game) => strike(g, circle(g.hero.x, g.hero.y, 41), { dmg: 10, type: 'cut' });

test('七人塚は剣を抜かなければ墓を静かに調べられる。空いた土から一旦離れるとやり直す', () => {
  const g = enter('barrows'), coffer = g.zone.spots.find(s => s.when === 'seventh')!;
  expect(spotShown(g, coffer)).toBe(false);
  walk(g, 'bed'); run(g, 67); walk(g, 'c'); run(g, 4); walk(g, 'bed'); run(g, 47);
  expect(spotShown(g, coffer)).toBe(false);
  run(g, 62); expect(spotShown(g, coffer)).toBe(true);
  expect(flag(g, 'stirred:eighth')).toBe(0);
  swing(g);
  expect(flag(g, 'stirred:eighth')).toBe(1);
  expect(g.foes.some(f => f.kind === 'deadknight')).toBe(true);
});

test('酒蔵の栓を斬って抜ける。火皿から隣の油まで燃え移り、同じ床で重なった火は一度分しか焼かない', () => {
  const g = enter('cellars'); g.foes = [];
  const p = spot(g, 'bung2');
  g.hero.x = p.x; g.hero.y = p.y; swing(g);
  expect(spotShown(g, p)).toBe(false);
  expect(spotLook(g, p)?.[1]).toBe(REMNANT.emptyvat);
  expect(spotLook(g, spot(g, 'bung3'))?.[1]).toBe(REMNANT.oiltap);
  use(g, 'bung3');
  expect(g.patches.filter(q => q.kind === 'oil')).toHaveLength(6);
  use(g, 'lantern'); walk(g, 'c');
  expect(g.patches.some(q => q.kind === 'fire')).toBe(true);
  const hp = g.hero.hp;
  run(g, 32);
  expect(g.hero.hp).toBeLessThan(hp); expect(g.hero.hp).toBeGreaterThan(hp * 0.83);
  expect(g.patches.every(q => q.kind === 'fire' && q.hit.hazard)).toBe(true);
  expect(g.patches).toHaveLength(6);
});

test('獣の穴では、怪我を隠せない時にも、先に肉を投げていれば群れはそちらを覚えている', () => {
  const g = enter('wolfden'); run(g, 11); expect(flag(g, 'stirred:howl')).toBe(0);
  use(g, 'scraps'); g.hero.hp = g.stats.hp * 0.36; run(g, 8);
  expect(spotLook(g, spot(g, 'scraps'))?.[1]).toBe(REMNANT.hide);
  const dogs = g.foes.filter(f => f.kind === 'dog');
  expect(dogs.length).toBeGreaterThan(4);
  for (const f of dogs) expect(dist(f.bait!, mark(g, 'y'))).toBeLessThan(1);
  const bleeding = enter('wolfden'); bleeding.hero.hp = bleeding.stats.hp * 0.4;
  run(bleeding, 10); expect(flag(bleeding, 'stirred:howl')).toBe(1);
  expect(bleeding.foes.some(f => f.kind === 'werewolf' && f.bait && dist(f.bait, bleeding.hero) < 4)).toBe(true);
});

test('足を踏み出さずに浅瀬を出入りしても水深が移動先に合う', () => {
  const g = enter('saltcellar'); g.foes = [];
  const c = walk(g, 'c', 176, 68);
  for (const dx of [0, 176, 0, 176]) {
    g.blink(c.x + dx, c.y + 68);
    expect(g.zone.wade(g.hero.x, g.hero.y)).toBeCloseTo(dx ? 0 : 11 / 14);
    expect(g.hero.wet).toBe(g.zone.wade(g.hero.x, g.hero.y));
  }
});

test('沈んだ塩蔵の一袋。水を避けて届ければ隠し底が開き、溶かせば水中の蛭を止める', () => {
  const g = enter('saltcellar'); use(g, 'sack'); walk(g, 'c', 167);
  expect(g.zone.wade(g.hero.x, g.hero.y)).toBe(0);
  expect(g.zone.wade(mark(g, 'c').x, mark(g, 'c').y)).toBeGreaterThan(0.65); run(g, 32); use(g, 'weigh');
  expect(flag(g, 'gift:ration')).toBe(1); expect(g.movingProps).toHaveLength(0);
  expect(spotLook(g, spot(g, 'weigh'))?.[1]).toBe(REMNANT.weighed);
  expect(spotShown(g, spot(g, 'sack'))).toBe(false);
  const q = enter('saltcellar'); q.foes = []; use(q, 'sack'); walk(q, 'c');
  const fish = foe(q, 'leech', 35, 0, { still: true, hp: 6000 });
  run(q, 130); expect(fish.slow).toBeGreaterThan(5); expect(fish.hp).toBeLessThan(6000);
  expect(q.movingProps).toHaveLength(0);
  expect(spotLook(q, spot(q, 'weigh'))?.[1]).toBe(REMNANT.balance);
  expect(flag(q, 'gift:ration')).toBe(0); expect(spotShown(q, spot(q, 'weigh'))).toBe(false);
});

test('塩の残りは水深に従い、袋を運ぶ途中で蔵を離れた時だけ拾い直せる', () => {
  const g = enter('saltcellar'); g.foes = [];
  use(g, 'weigh');
  expect(spotShown(g, spot(g, 'weigh'))).toBe(true);
  use(g, 'sack'); expect(g.movingProps[0].v).toBe(REMNANT.laden);
  expect(spotShown(g, spot(g, 'sack'))).toBe(false);
  expect(spotLook(g, spot(g, 'sack'))?.[1]).toBe(REMNANT.spill);
  walk(g, 'c', 167); run(g, 80);
  expect(goal(g)).toContain('100％');
  const p = mark(g, 'c'); g.placeHero(p); run(g, 60);
  expect(g.movingProps[0].v).toBe(REMNANT.leaking);
  expect(g.hero.wet).toBeCloseTo(g.zone.wade(p.x, p.y));
  expect(g.mechState.carry).toBeCloseTo(0.52);
  run(g, 42); expect(g.movingProps[0].v).toBe(REMNANT.dregs);
  g.enter('home'); g.enter('saltcellar');
  expect(g.movingProps).toHaveLength(0);
  use(g, 'sack'); use(g, 'weigh');
  g.enter('home'); g.enter('saltcellar');
  expect(spotShown(g, spot(g, 'sack'))).toBe(false);
  expect(spotLook(g, spot(g, 'weigh'))?.[1]).toBe(REMNANT.weighed);
});

test('古い坑道で連撃の一振りや飛び道具の滞在を三打に数えない。三打目で梁の間を崩してくる', () => {
  const g = enter('oldmine'); walk(g, 'c'); g.foes = [];
  run(g, 4); for (let i = 0; i < 14; i++) swing(g);
  expect(g.mechState.echo).toBe(1);
  run(g, 35); swing(g); expect(g.mechState.echo).toBe(2);
  run(g, 193); swing(g); expect(g.mechState.echo).toBe(1);
  run(g, 40); swing(g); run(g, 38); swing(g);
  expect(g.tells.filter(t => t.omen === 'shadow')).toHaveLength(6);
  expect(g.foes.filter(f => f.kind === 'beetle').length).toBeGreaterThanOrEqual(6);
});

test('灰の札に自分の名を付けると間合いの外の敵は気づかない。戦ったら影は一つだけ。名を消した時とは別', () => {
  const g = enter('ashtomb'); use(g, 'label');
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  q.foes = [];
  const f = foe(q, 'armor', 66); f.state = 'sleep'; run(q, 22);
  expect(f.state).toBe('sleep');
  swing(q); swing(q); run(q, 20);
  expect(q.allies.filter(a => a.kind === 'shade')).toHaveLength(1);
  expect(f.state).not.toBe('sleep'); expect(spotShown(q, spot(q, 'peel'))).toBe(false);
  expect(spotLook(q, spot(q, 'peel'))?.[1]).toBe(REMNANT.shards);
  q.enter('home'); q.enter('ashtomb');
  expect(spotLook(q, spot(q, 'peel'))?.[1]).toBe(REMNANT.shards);
  expect(dist(spot(g, 'label'), spot(g, 'peel'))).toBe(0);
  expect(spotLook(g, spot(g, 'label'))).toBeUndefined();
  expect(spotLook(g, spot(g, 'peel'))?.[1]).toBe(REMNANT.namedurn);
  use(g, 'peel');
  expect(spotLook(g, spot(g, 'peel'))?.[1]).toBe(REMNANT.scraped);
  swing(g); expect(g.allies).toHaveLength(0); expect(flag(g, 'gift:ash')).toBe(1);
});

test('聖都の水槽では排水口に敵も寄る。柱の陰には流れが届かず、途中で帰っても鎖を引き直せる', () => {
  const g = enter('cistern'); g.foes = [];
  use(g, 'waste'); run(g, 14); g.enter('home'); g.enter('cistern');
  expect(g.mechState.run).toBeUndefined(); g.foes = [];
  const mouth = () => spotLook(g, spot(g, 'waste'))?.[1];
  expect(mouth()).toBe(REMNANT.grate);
  use(g, 'waste'); walk(g, 'c', 260, 21); g.heroMove(0, -21);
  expect(mouth()).toBe(REMNANT.unchained);
  const f = foe(g, 'armor', -260, -266, { still: true, hp: 3000 });
  const before = g.hero.x, p = mark(g, 'c');
  expect(g.zone.sees(g.hero.x, g.hero.y, p.x, p.y)).toBe(false);
  run(g, 120);
  expect(g.hero.x).toBeCloseTo(before);
  expect(dist(f, p)).toBeLessThan(240);
  expect(flag(g, 'bottom')).toBe(0);
  expect(g.zone.wade(p.x, p.y)).toBeGreaterThan(0.6);
  expect(g.hero.wet).toBeGreaterThan(0.6);
  const blocked = g.zone.nav.slice();
  // 排水中に用意した絵を使っても、終わった後で初めて描く時と同じ床になる。
  const surface = new Uint8ClampedArray(CHUNK * CHUNK * 4);
  const floor = (preview: boolean) => {
    const out = new Uint8ClampedArray(CHUNK * CHUNK * 4);
    const q = new ChunkBake(g.zone, Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK), out, { step: 0, warm: [], shade: [] }, preview ? g.zone.drying : undefined);
    for (let j = 0; j < CHUNK; j++) {
      q.row(j);
      if (preview) q.inundate(j, surface);
    }
    return out;
  };
  const water = floor(false), bed = floor(true);
  expect(bed.some((v, i) => v !== water[i])).toBe(true);
  expect(surface.every((v, i) => v === water[i])).toBe(true);
  run(g, 240);
  expect(g.zone.drying).toBeUndefined();
  expect(floor(false).every((v, i) => v === bed[i])).toBe(true);
  expect(flag(g, 'bottom')).toBe(1);
  expect(g.zone.groundDirty).toHaveLength(1);
  expect(g.hero.wet).toBe(0);
  expect(g.zone.nav.every((v, i) => v === blocked[i])).toBe(true);
  for (const again of [false, true]) {
    if (again) { g.enter('home'); g.enter('cistern'); }
    expect(g.zone.wade(p.x, p.y)).toBe(0);
    expect(mouth()).toBe(REMNANT.caught);
    expect(g.zone.sees(before, p.y, p.x, p.y)).toBe(false);
    const chest = g.zone.spots.find(s => s.when === 'bottom')!;
    expect(spotShown(g, chest)).toBe(true);
    expect(dist(chest, p)).toBeLessThan(84);
  }
});

test('鎖を引いてから歩いて水流を抜けられる。最後まで残るなら内側の波に回避を合わせる', () => {
  for (const [wait, roll] of [[0, false], [240, true], [240, false]] as const) {
    const g = enter('cistern');
    g.foes = []; g.level = 28; g.refresh(); g.hero.hp = g.stats.hp;
    const s = spot(g, 'waste');
    g.placeHero(s); useSpot(g, s);
    const max = g.hero.hp;
    // 排水口を横切る経路。水流に沿って楽に抜ける向きだけで試さない。
    run(g, 348, i => ({ mx: 0, my: i < wait ? 0 : 1, dodge: roll && i === wait, ax: s.x, ay: s.y + 1000 }));
    if (wait && !roll) expect(g.hero.hp).toBeLessThan(max);
    else expect(g.hero.hp).toBe(max);
    expect(g.hero.dead).toBe(0);
    expect(flag(g, 'bottom')).toBe(1);
  }
});

test('坑道に一発だけ長く残った弾の反響は一度だけ', () => {
  const g = enter('oldmine'); walk(g, 'c'); g.foes = [];
  g.shoot({ team: 'hero', x: g.hero.x, y: g.hero.y, z: 6, vx: 22, vy: 0, r: 3, hit: { type: 'pierce', dmg: 28, far: true }, life: 2, pierce: 3, chain: 0, home: 0, ret: false, look: 'arrow' });
  run(g, 117); expect(g.mechState.echo).toBe(1);
  expect(g.shots[0].rang).toBe(true);
  expect(flag(g, 'stirred:burst')).toBe(0);
});
