import { expect, test } from 'vitest';
import { goal } from '../../src/game/goals';
import { Game } from '../../src/game/game';
import { circle, hitFoe, kill, strike } from '../../src/game/combat';
import { spotLook, spotShown, useSpot } from '../../src/game/spots';
import { mechOf } from '../../src/game/mechanisms';
import { at, dist, flag, mark, spot } from '../../src/game/paths/wayside';
import { CITYSET, LINEN_FRAMES, LINEN_START } from '../../src/world/land/cityset';
import { HIGHSET } from '../../src/world/land/highset';
import { MARSHSET } from '../../src/world/land/marshset';
import { FIELDSET } from '../../src/world/land/fieldset';
import { REMNANT } from '../../src/world/land/remnantset';
import { NOTES } from '../../src/game/story';
import { foe, run, act } from '../helpers/game';

function enter(id: string, seed = 42) {
  const g = new Game({ seed });
  g.enter(id); g.hero.ghost = 0; g.time = 120;
  // 一撃で倒れないようにし、敵と時間は通常通り動かす。
  g.hero.ward = 100000; g.hero.wardT = 600;
  return g;
}
function here(g: Game, id: string) {
  const p = mark(g, id);
  g.hero.x = p.x; g.hero.y = p.y;
  return p;
}
function tap(g: Game, id: string) {
  const p = spot(g, id);
  expect(p, id).toBeTruthy();
  expect(spotShown(g, p), id).toBe(true);
  g.hero.x = p.x; g.hero.y = p.y; useSpot(g, p);
}
const hidden = (g: Game, id: string) => !spotShown(g, spot(g, id));
const spent = (g: Game, id: string) => g.drops.some(d => d.item?.virtues.includes(id));
const guard = (g: Game) => g.foes.find(f => f.name && g.zone.packs[f.pack - 1]?.name);

test('実らない果樹園は、通り抜けても静か。籠を持ち出す時だけ樹が動く', () => {
  const g = enter('orchard');
  here(g, 'z'); run(g, 100);
  expect(g.foes).toHaveLength(0);
  tap(g, 'basket');
  expect(guard(g)?.name).toContain('ヨスト');
  expect(g.foes.filter(f => f.kind === 'tree')).toHaveLength(2);
  run(g, 8);
  expect(g.tells.some(t => t.omen === 'root')).toBe(true);
});

test('戸を二度叩けば裏で櫃の音がする。三度目まで番人は起きない', () => {
  const g = enter('shutvillage');
  const box = g.zone.spots.find(s => s.when === 'shutters' && s.kind === 'chest')!;
  const door = () => g.zone.spots.filter(s => ['knock', 'shutters', 'answer'].includes(s.id))
    .flatMap(s => { const look = spotLook(g, s); return look ? [look[1]] : []; });
  expect(spotShown(g, box)).toBe(false);
  expect(door()).toEqual([REMNANT.boltDoor]);
  tap(g, 'knock'); expect(door()).toEqual([REMNANT.peephole]);
  tap(g, 'shutters'); expect(door()).toEqual([REMNANT.slip]);
  expect(spotShown(g, box)).toBe(true); expect(guard(g)).toBeUndefined();
  tap(g, 'answer'); expect(guard(g)).toBeTruthy();
  const count = g.foes.length;
  g.enter('home'); g.enter('shutvillage');
  expect(g.foes.length).toBe(count);
  expect(hidden(g, 'answer')).toBe(true);
  expect(door()).toEqual([REMNANT.openDoor]);
});

test('徴税人は遠くの荷車まで実際に歩く。手を出せばすぐ向き直る', () => {
  const g = enter('taxcamp'), f = guard(g)!;
  const cart = spot(g, 'decree');
  expect(spotLook(g, cart)).toEqual(['handcart', 0, 0]);
  tap(g, 'decree'); here(g, 'd');
  expect(spotLook(g, cart)).toEqual(['handcart', 1, 0]);
  expect(dist(mark(g, 'levy'), cart)).toBeLessThan(6);
  const p = mark(g, 'levy'), d = dist(p, f);
  run(g, 384); expect(dist(p, f)).toBeLessThan(d - 140);
  expect(f.tgt === f.bait).toBe(true);
  hitFoe(g, f, { dmg: 6, type: 'cut' }, g.hero.x, g.hero.y);
  expect(f.cds.bait).toBe(0);
});

test('骨穴で倒した者の骨を焼ける。放置すると一度だけ起き、新しい骨から経験も出ない', () => {
  const g = enter('bonepit');
  here(g, 'c'); g.foes = [];
  tap(g, 'ossuary'); expect(flag(g, 'quiet')).toBe(0);
  expect(spotLook(g, spot(g, 'ossuary'))?.[1]).toBe(REMNANT.firepit);
  const f = foe(g, 'skeleton', 42);
  kill(g, f, { dmg: 1, type: 'blunt' }, 0);
  run(g, 410); const q = g.foes.find(x => x.id !== f.id)!;
  expect(q.noLoot).toBe(true); const xp = g.xp;
  kill(g, q, { dmg: 1, type: 'blunt' }, 0); run(g, 425);
  expect(g.xp).toBe(xp); expect(g.foes).toHaveLength(0);
  tap(g, 'ossuary'); expect(flag(g, 'quiet')).toBe(1);
  for (const revisit of [false, true]) {
    if (revisit) { g.enter('home'); g.enter('bonepit'); }
    const fire = spot(g, 'ossuary');
    expect(spotLook(g, fire)?.[1]).toBe(REMNANT.hotPit);
    expect(g.zone.lights.filter(l => l.fire && dist(l, fire) < 1)).toHaveLength(1);
  }
});

test('囲いの鈴を鳴らす順は柱に残る。間違えると最初から。狼まで鳴らすと開く', () => {
  const g = enter('sheepfold');
  let at = -1;
  for (const id of ['a-bell', 'e-bell', 'b-bell', 'd-bell']) {
    const word = /「(.+)」/.exec(spot(g, id).label)![1], pos = NOTES['shep-count'].text.indexOf(word);
    expect(pos).toBeGreaterThan(at); at = pos;
  }
  const bells = ['a-bell', 'e-bell', 'b-bell', 'd-bell'];
  const row = () => bells.map(id => spotLook(g, spot(g, id))?.[1]);
  const still = [REMNANT.crowBell, REMNANT.houndBell, REMNANT.eweBell, REMNANT.wolfBell];
  expect(row()).toEqual(still);
  tap(g, 'a-bell'); expect(row()).toEqual([REMNANT.crowRung, ...still.slice(1)]);
  tap(g, 'b-bell'); expect(flag(g, 'a-bell')).toBe(0);
  expect(row()).toEqual(still);
  g.takeFx();
  expect(flag(g, 'open')).toBe(0);
  for (const id of bells) tap(g, id);
  expect(flag(g, 'open')).toBe(1);
  expect(row()).toEqual([REMNANT.crowRung, REMNANT.houndRung, REMNANT.eweRung, REMNANT.wolfRung]);
  expect(g.takeFx().filter(e => e.k === 'bell' && e.text === 'fold').map(e => e.n)).toEqual([0, 1, 2, 3]);
});

test('井戸の篝火は消える。三つを揃えると井戸から水番が起き、櫃が残る', () => {
  const g = enter('drywell'); g.foes = [];
  const basket = () => spotLook(g, spot(g, 'signal-b'));
  expect(basket()).toEqual(['remnantset', REMNANT.coldBasket, 0]);
  tap(g, 'signal-b'); tap(g, 'signal-d');
  expect(basket()).toEqual(['brazier', 2, 0]);
  expect(g.foes.length).toBeGreaterThan(0);
  for (let i = 0; i < 60 * 39; i++) { g.foes = []; g.update(act({}, g)); }
  expect(flag(g, 'signal-b')).toBe(0); expect(flag(g, 'signal-d')).toBe(0);
  expect(basket()).toEqual(['remnantset', REMNANT.coldBasket, 0]);
  for (const id of ['signal-b', 'signal-d', 'signal-e']) tap(g, id);
  expect(guard(g)?.name).toContain('水番');
  expect(flag(g, 'bucket')).toBe(1);
  expect(basket()).toEqual(['brazier', 2, 0]);
});

test('養蜂場で欲しい細工の箱だけを残せる。ほかの箱からは取れない', () => {
  for (const n of [0, 1, 2]) {
    const g = enter('beehives');
    tap(g, 'hive-' + n);
    expect([['lining', 'furnace', 'rearguard'], ['stake', 'drill', 'spines'], ['tripwire', 'caltrops', 'bloom']][n].some(id => spent(g, id))).toBe(true);
    expect(!!guard(g)).toBe(n === 1);
    for (const revisit of [false, true]) {
      if (revisit) { g.enter('home'); g.enter('beehives'); }
      expect(g.zone.spots.some(s => s.id.startsWith('hive-') && spotShown(g, s))).toBe(false);
      for (let i = 0; i < 3; i++) {
        const hive = spot(g, 'hive-' + i);
        expect(spotLook(g, hive)?.[1]).toBe(n === i ? [FIELDSET.wax, FIELDSET.thorns, FIELDSET.straw][n] : FIELDSET.burntHives);
        expect(g.zone.lights.filter(l => l.fire && dist(l, hive) < 1)).toHaveLength(n === i ? 0 : 1);
      }
    }
  }
});

test('遠い荷車の傷はその場で癒えない。仲間に起こされても残り、主人公を追って諦めた時は癒える', () => {
  const g = enter('wagonyard', 1);
  tap(g, 'chock'); here(g, 'a');
  const f = guard(g)!;
  run(g, 590);
  expect(f.hp).toBeGreaterThan(f.max * 0.6);
  expect(f.hp).toBeLessThan(f.max);
  expect(f.state).toBe('sleep');
  const hp = f.hp;
  g.wake(f); run(g, 48);
  expect(f.hp).toBe(hp);
  here(g, 'z'); g.wake(f); run(g, 12);
  expect(f.tgt).toBe(g.hero);
  here(g, 'a'); run(g, 270);
  expect(f.hp).toBeGreaterThan(hp);
});

test('待ち列から伸びた綱の赤い結び目だけが切れる。重ねて撃っても荷車は一台', () => {
  const g = enter('wagonyard', 8); g.foes = [];
  const p = here(g, 'knot'), hit = circle(p.x, p.y, 6);
  const carts = () => g.movingProps.filter(q => q.kind === 'handcart');
  const pin = () => g.movingProps.find(q => q.kind === 'remnantset')!.v;
  expect(pin()).toBe(REMNANT.taut);
  strike(g, circle(p.x + 36, p.y, 5), { dmg: 73, type: 'cut', basic: true });
  strike(g, hit, { hazard: true, dmg: 500, type: 'fire' });
  strike(g, hit, { dmg: 0, type: 'blunt' });
  expect(hidden(g, 'chock')).toBe(false);
  for (let i = 0; i < 4; i++) strike(g, hit, { basic: true, type: 'cut', dmg: 10 });
  expect(hidden(g, 'chock')).toBe(true);
  expect(pin()).toBe(REMNANT.splitpin);
  expect(carts()).toHaveLength(1);
  expect(dist(carts()[0], mark(g, 'b'))).toBeLessThan(5);
  run(g, 174);
  expect(carts()).toHaveLength(1);
  expect(dist(carts()[0], mark(g, 'b'))).toBeGreaterThan(390);
  run(g, 365);
  expect(g.hero.ward).toBe(100000);
  expect(flag(g, 'gift:third')).toBe(1);
  g.enter('home'); g.enter('wagonyard');
  expect(hidden(g, 'chock')).toBe(true);
  expect(pin()).toBe(REMNANT.splitpin);
  expect(g.movingProps.filter(q => q.kind === 'wreckcart')).toHaveLength(1);
  strike(g, hit, { dmg: 100, type: 'blunt' });
  expect(carts()).toHaveLength(0);
});

test('発車しかけた荷を見捨てて帰ると、次に来た時は綱を切り直せる', () => {
  const g = enter('wagonyard', 1);
  tap(g, 'chock'); run(g, 101);
  g.enter('home'); g.enter('wagonyard');
  expect(hidden(g, 'chock')).toBe(false);
  const p = here(g, 'knot');
  strike(g, circle(p.x, p.y, 7), { type: 'blunt', dmg: 10 });
  expect(hidden(g, 'chock')).toBe(true);
  expect(g.movingProps.filter(q => q.kind === 'handcart')).toHaveLength(1);
  expect(flag(g, 'gift:third')).toBe(0);
});

test('荷車は横切る主人公と敵に一度だけ当たり、脇道は安全。最後まで落ちれば車内の品を掘れる', () => {
  const g = enter('wagonyard', 1); g.foes = [];
  tap(g, 'chock');
  here(g, 'c');
  const middle = foe(g, 'armor', 0, 3, { still: true, hp: 5000 }), by = foe(g, 'armor', 0, 92, { still: true, hp: 5000 });
  run(g, 540);
  expect(g.hero.ward).toBeLessThan(100000);
  expect(middle.hp).toBeLessThan(5000); expect(by.hp).toBe(5000);
  expect(g.takeFx().filter(e => e.id === middle.id && e.k === 'hit')).toHaveLength(1);
  expect(flag(g, 'gift:third')).toBe(1);
});


test('鰻番の筌は岸まで時間がかかる。途中の脚を持つ死者を釣り、ひっくり返すと蛭が這い出す', () => {
  const g = enter('eelhouse'); g.foes = [];
  const f = foe(g, 'worm', 0);
  Object.assign(f, mark(g, 'c')); f.state = 'sleep';
  const winch = spot(g, 'haul'), pot = spot(g, 'empty');
  tap(g, 'haul'); expect(hidden(g, 'empty')).toBe(true);
  expect(spotLook(g, winch)?.[1]).toBe(REMNANT.capstan);
  expect(spotLook(g, pot)).toBeUndefined();
  run(g, 360); expect(g.movingProps).toHaveLength(1); expect(f.bait).toBeDefined();
  const pulled = g.movingProps[0];
  expect(pulled.v).toBe(MARSHSET.creel);
  expect(g.zone.wade(pulled.x, pulled.y)).toBeGreaterThan(0.5);
  run(g, 440); expect(g.movingProps).toHaveLength(0);
  expect(spotLook(g, pot)?.[1]).toBe(MARSHSET.beached);
  tap(g, 'empty');
  expect(spotLook(g, pot)?.[1]).toBe(MARSHSET.drained);
  expect(g.foes.filter(q => q.kind === 'leech')).toHaveLength(6);
  expect(flag(g, 'gift:haul')).toBe(1);
});

test('筌は水路の中を通り、途中で岸を離れた場合だけ引き直せる', () => {
  const g = enter('eelhouse', 9377);
  g.foes = [];
  tap(g, 'haul'); run(g, 125);
  expect(g.movingProps.length).toBe(1);
  g.enter('home'); g.enter('eelhouse'); g.foes = [];
  expect(g.movingProps.length).toBe(0); expect(hidden(g, 'empty')).toBe(true);
  tap(g, 'haul');
  for (let i = 0; i < 33; i++) {
    run(g, 20);
    if (i < 2 || i > 30) continue;
    const p = g.movingProps[0];
    expect(g.zone.wade(p.x, p.y)).toBeGreaterThan(0.5);
    expect(g.zone.pass(p.x, p.y)).toBe(true);
  }
  run(g, 140); g.enter('home'); g.enter('eelhouse');
  expect(hidden(g, 'haul')).toBe(true); expect(hidden(g, 'empty')).toBe(false);
  tap(g, 'empty'); g.enter('home'); g.enter('eelhouse');
  expect(spotLook(g, spot(g, 'empty'))?.[1]).toBe(MARSHSET.drained);
  expect(hidden(g, 'empty')).toBe(true);
});

test('沈み道では水流に足を取られ、流れの途切れる間にまっすぐ進める', () => {
  const g = enter('sunkway'); g.foes = [];
  const c = here(g, 'c');
  g.tick = 350 - (g.zone.seed & 255); run(g, 94);
  expect(dist(g.hero, c)).toBeGreaterThan(36);
  expect(dist(g.hero, mark(g, 'y'))).toBeLessThan(dist(c, mark(g, 'y')));
  here(g, 'c'); g.tick += 134; run(g, 85);
  expect(at(g, 'c', 6)).toBe(true);
});

test('歌う洞では、石から出て戻る声をよける。圏外で待っても門は開かない', () => {
  const g = enter('singinghole'); g.foes = [];
  tap(g, 'pitch'); run(g, 33);
  expect(g.tells.some(t => t.shape === 'circle' && t.omen === 'water')).toBe(true);
  run(g, 29); expect(g.tells.some(t => t.shape === 'ring')).toBe(true);
  here(g, 'b'); run(g, 1440);
  expect(flag(g, 'open')).toBe(0);
  for (let i = 0; i < 1320; i++) { here(g, 'c'); run(g, 1); }
  expect(flag(g, 'open')).toBe(1);
});

test('炭焼きの村では同じ窯でも、昼は犬、月の出る夜は犬とその主人が出る', () => {
  for (const night of [true, false]) {
    const g = enter('charcoaltown'); g.foes = [];
    if (night) { g.time = 378; if ((g.day + g.zone.seed) % 3 === 0) g.day++; }
    tap(g, 'kennel');
    expect(g.foes.some(q => q.kind === 'werewolf')).toBe(night);
    expect(g.foes.filter(q => q.kind === 'dog').length).toBeGreaterThan(2);
  }
});

test('塩釜から立つ湯気は帯で敵の鎧を緩める。塩水を抜けば、次の噴出は止まる', () => {
  const g = enter('saltpans'); here(g, 'c'); g.foes = [];
  const p = mark(g, 'c-1'), f = foe(g, 'armor', 0, 0, { still: true, hp: 20000 });
  Object.assign(f, p); g.tick = 106;
  run(g, 7); expect(g.tells.some(t => t.shape === 'line' && t.omen === 'water')).toBe(true);
  run(g, 54); expect(f.cds.shatter).toBeGreaterThan(0);
  const pans = (variant: number) => g.zone.props.filter(p => p.kind === 'marshset' && p.variant === variant);
  const n = pans(MARSHSET.brine).length;
  expect(n).toBeGreaterThanOrEqual(12);
  expect(g.tells.some(t => t.omen === 'water')).toBe(true);
  const hp = f.hp;
  tap(g, 'brine'); run(g, 2);
  expect(g.tells.some(t => t.omen === 'water')).toBe(false);
  expect(pans(MARSHSET.dry)).toHaveLength(n);
  run(g, 498); expect(f.hp).toBe(hp);
  g.enter('home'); g.enter('saltpans');
  expect(spotLook(g, spot(g, 'brine'))?.[1]).toBe(MARSHSET.sluiced);
  expect(pans(MARSHSET.dry)).toHaveLength(n);
  expect(pans(MARSHSET.brine)).toHaveLength(0);
});

test('見張り小屋の煙で獣と死者が離れる。誘導先を一団で共有する', () => {
  const g = enter('watchpost'); g.foes = [];
  const pair = ['dog', 'stilt', 'zombie'].map(k => foe(g, k, 90));
  const fire = () => spotLook(g, spot(g, 'last'));
  expect(fire()).toEqual(['remnantset', REMNANT.coldClay, 0]);
  tap(g, 'last');
  expect(fire()).toEqual(['brazier', 3, 0]);
  expect(g.baitFlow.size).toBe(2);
  expect(pair[1].bait?.trail).toBe(pair[2].bait?.trail);
  expect(pair[0].bait?.trail).not.toBe(pair[1].bait?.trail);
  g.enter('home'); g.enter('watchpost');
  expect(fire()).toEqual(['brazier', 3, 0]);
  expect(g.zone.lights.filter(l => l.smoke === 'signal')).toHaveLength(1);
  expect(g.baitFlow.size).toBe(0);
});

test('蝋燭は消えても取り直せる。回避で蝋をこぼし、溜まった蝋で継ぎ足せる', () => {
  const g = enter('candlehouse'); g.foes = [];
  g.takeFx();
  tap(g, 'mould'); expect(flag(g, 'melt')).toBe(0);
  expect(g.takeFx().some(f => f.k === 'mech')).toBe(false);
  expect(spotLook(g, spot(g, 'mould'))?.[1]).toBe(MARSHSET.waxChain);
  const n = g.zone.lights.length;
  tap(g, 'taper');
  const light = g.zone.lights[n], tip = light.z;
  expect(goal(g)).toContain('32秒'); expect(light.person).toBe(true);
  run(g, 11, i => ({ dodge: i === 0, mx: 1 })); expect(g.mechState.wax).toBeLessThan(28);
  expect(goal(g)).toContain('27秒'); expect(light.z).toBeLessThan(tip);
  expect(dist(light, g.hero)).toBeCloseTo(14);
  here(g, 'drip'); run(g, 3); expect(g.mechState.wax).toBeGreaterThan(31);
  run(g, 1450); expect(light.z).toBeLessThan(tip - 8);
  tap(g, 'taper'); expect(g.zone.lights).toHaveLength(n + 1);
  expect(goal(g)).toContain('32秒');
  run(g, 2000); expect(g.zone.lights).toHaveLength(n);
  tap(g, 'taper'); tap(g, 'mould'); run(g, 3);
  expect(flag(g, 'melt')).toBe(1);
  expect(g.zone.lights).toHaveLength(n);
  g.enter('home'); g.enter('candlehouse');
  expect(spotLook(g, spot(g, 'mould'))?.[1]).toBe(MARSHSET.melted);
  expect(spotLook(g, spot(g, 'taper'))?.[1]).toBe(MARSHSET.waxstump);
  expect(goal(g)).not.toContain('蝋燭');
});

test('罠を切れば鉄、狼を誘えば毛皮の逸品。外した罠で足は止まらない', () => {
  const g = enter('snarewood'); g.foes = [];
  tap(g, 'snare0'); run(g, 3);
  expect(g.hero.statuses.root).toBe(0);
  here(g, 'wire1'); const f = foe(g, 'werewolf', 2, 2, { hp: 5000 });
  run(g, 2); expect(f.root).toBeGreaterThan(1); expect(flag(g, 'gift:pelt')).toBe(1);
  here(g, 'wire2'); run(g, 3); expect(g.hero.statuses.root).toBeGreaterThan(0);
  g.enter('home'); g.enter('snarewood');
  for (const [i, v] of [MARSHSET.cutSnare, MARSHSET.sprung, MARSHSET.sprung, MARSHSET.wire].entries()) {
    expect(spotLook(g, spot(g, 'snare' + i))?.[1]).toBe(v);
    expect(hidden(g, 'snare' + i)).toBe(i < 3);
  }
});

test('坑夫の牢は支柱を手で引くか、離れて武器を当てて抜ける。崩れる間はまだ通れない', () => {
  for (const manual of [true, false]) {
    const g = enter('gaol'); g.foes = [];
    const p = spot(g, 'brace');
    if (manual) tap(g, 'brace');
    else strike(g, circle(p.x, p.y, 6), { dmg: 4, type: 'pierce', far: true });
    expect(flag(g, 'open')).toBe(0);
    run(g, 76); expect(spotLook(g, p)?.[1]).toBe(HIGHSET.shoring);
    run(g, 9); expect(spotLook(g, p)?.[1]).toBe(HIGHSET.fallen);
    expect(flag(g, 'open')).toBe(1);
    g.enter('home'); g.enter('gaol');
    expect(spotLook(g, spot(g, 'brace'))?.[1]).toBe(HIGHSET.fallen);
    expect(g.zone.free(mark(g, 'bossgate').x, mark(g, 'bossgate').y)).toBe(true);
  }
});

test('風上と石垣の裏で同じ矢の軌道が違う。速さの倍率で流したようには見せない', () => {
  const g = enter('windgraves'); g.foes = [];
  const p = here(g, 'c'), f = foe(g, 'archer', 0);
  g.foeShot(f, 0, 180, 10, 'pierce', 'arrow');
  const arrow = g.shots[0];
  Object.assign(arrow, p); g.tick = 377 - g.zone.seed % 263 + 120;
  const m = mechOf(g.zone.id)!;
  for (let i = 0; i < 12; i++) m.tick!(g, 1 / 60);
  // 風除けの裏
  expect(Math.abs(arrow.vy)).toBeLessThan(0.1);
  arrow.x -= 237;
  for (let i = 0; i < 12; i++) m.tick!(g, 1 / 60);
  expect(Math.abs(arrow.vy)).toBeGreaterThan(15);
  expect(Math.hypot(arrow.vx, arrow.vy)).toBeCloseTo(180);
});

test('灰汁は炎を消して敵の鎧を緩める。先に割った後から火で沸かすこともできる', () => {
  for (const first of [true, false]) {
    const g = enter('kilnunder'); g.foes = [];
    const p = spot(g, 'pot-0');
    const f = foe(g, 'armor', 36, 0, { hp: 5000 }); f.x = p.x + 50; f.y = p.y;
    if (first) g.foePatch('fire', p.x, p.y, 35, 3, 1);
    tap(g, p.id);
    if (!first) {
      expect(f.cds.shatter).toBeUndefined();
      strike(g, circle(p.x, p.y, 12), { dmg: 12, type: 'fire' });
      run(g, 54);
    }
    expect(spotLook(g, p)?.[1]).toBe(HIGHSET.broken);
    expect(f.cds.shatter).toBeGreaterThan(0); expect(flag(g, 'gift:alkali')).toBe(1);
    expect(g.patches.some(q => q.kind === 'fire')).toBe(false);
  }
});

test('灰の村では転がると梁から敵が来る。立ち止まれば取っ手が現れる', () => {
  const g = enter('ashvillage'); g.foes = [];
  here(g, 'dolls'); run(g, 9, i => ({ dodge: i === 0 })); expect(g.foes.length).toBeGreaterThan(0);
  expect(flag(g, 'uncovered')).toBe(0);
  g.foes = []; run(g, 44); here(g, 'dolls'); run(g, 182);
  expect(flag(g, 'uncovered')).toBe(1);
});

test('鋳場の鐘は舌を戻して打つと飛来弾を返す。響く間は打ち直せない', () => {
  const g = enter('foundry'); g.foes = [];
  const bell = () => ['cast', 'strike'].filter(id => spotLook(g, spot(g, id))?.[1] === HIGHSET.testBell);
  expect(bell()).toEqual(['cast']);
  tap(g, 'tongue'); expect(bell()).toEqual(['cast']);
  tap(g, 'cast'); expect(bell()).toEqual(['strike']);
  const f = foe(g, 'archer', 88), c = here(g, 'c');
  g.foeShot(f, Math.PI, 190, 14, 'pierce', 'arrow');
  strike(g, circle(c.x, c.y, 23), { type: 'cut', dmg: 19 });
  expect(g.shots[0].team).toBe('hero'); expect(g.shots[0].vx).toBeGreaterThan(0);
  g.takeFx();
  g.foeShot(f, Math.PI, 190, 14, 'pierce', 'arrow'); tap(g, 'strike'); expect(g.shots[1].team).toBe('foe');
  expect(g.takeFx().some(e => e.k === 'bell' || e.k === 'mech')).toBe(false);
  expect(goal(g)).toContain('鐘を打てるまで');
  g.shots = []; g.foes = []; run(g, 804);
  expect(goal(g)).not.toContain('鐘を打てるまで');
  tap(g, 'strike'); expect(g.takeFx().some(e => e.k === 'bell')).toBe(true);
});

test('竈はパンを焼くか名簿を焼くかが残る。補給を選べば襲われない', () => {
  for (const id of ['bread', 'smoke']) {
    const g = enter('ovenhouse'); g.hero.flasks = 0;
    tap(g, id);
    expect(g.hero.flasks === g.stats.flask).toBe(id === 'bread');
    expect(!!guard(g)).toBe(id === 'smoke');
    g.enter('home'); g.enter('ovenhouse');
    expect(hidden(g, 'bread') && hidden(g, 'smoke')).toBe(true);
    expect(spotLook(g, spot(g, 'bread'))?.[1]).toBe(id === 'bread' ? HIGHSET.eaten : HIGHSET.bread);
    expect(spotLook(g, spot(g, 'smoke'))?.[1]).toBe(id === 'smoke' ? HIGHSET.burnt : HIGHSET.ration);
  }
});

test('坑道の三つの返事で鉱石が見える。もう一度答えると呼び役が起きる', () => {
  const g = enter('echomine');
  const n = g.zone.lights.length;
  for (let i = 0; i < 3; i++) {
    tap(g, 'hail');
    const lights = g.zone.lights.slice(n);
    expect(lights).toHaveLength(i + 1);
    g.enter('home'); g.enter('echomine');
    expect(g.zone.lights.slice(n)).toEqual(lights);
  }
  expect(flag(g, 'ore')).toBe(1); expect(guard(g)).toBeUndefined();
  tap(g, 'hail'); expect(guard(g)).toBeTruthy(); expect(hidden(g, 'hail')).toBe(true);
  g.enter('home'); g.enter('echomine');
  expect(g.zone.lights).toHaveLength(n + 3);
  expect(spotLook(g, spot(g, 'hail'))).toEqual(spot(g, 'hail').look);
});

test('石工の墓碑には最初の一人だけを納め、親方を連れ込んだ時だけ逸品になる', () => {
  for (const rank of [0, 1, 2]) {
    const g = enter('masoncamp'); tap(g, 'slate');
    expect(spotLook(g, spot(g, 'slate'))?.[1]).toBe(HIGHSET.waiting);
    const master = guard(g)!;
    const f = rank === 2 ? master : rank === 1 ? g.foes.find(q => q.pack === master.pack && q.kind === 'skeleton')! : foe(g, 'armor', 40, 0);
    f.x = g.hero.x + 40; f.y = g.hero.y; f.traits = [];
    expect(f.kind).toBe(rank === 1 ? 'skeleton' : 'armor');
    kill(g, f, { dmg: 5, type: 'cut' }, 0); run(g, 5);
    expect(flag(g, 'filled')).toBe(1);
    expect(!!flag(g, 'gift:epitaph')).toBe(rank === 2);
    expect(spotLook(g, spot(g, 'slate'))?.[1]).toBe(HIGHSET.epitaph);
    g.enter('home'); g.enter('masoncamp');
    expect(spotLook(g, spot(g, 'slate'))?.[1]).toBe(HIGHSET.epitaph);
  }
});

test('なめし液を踏むと臭いで敵に見つかる。洗えば離れた手は眠ったまま', () => {
  const g = enter('tannery'); g.foes = [];
  const p = here(g, 'spill0');
  const guard = foe(g, 'hand', 322); guard.state = 'sleep'; guard.homeX = guard.x; guard.homeY = guard.y;
  run(g, 48); expect(g.mechState.stain).toBe(1); expect(guard.state).not.toBe('sleep');
  tap(g, 'rinse'); expect(g.mechState.stain).toBe(0);
  expect(dist(g.hero, p)).toBeGreaterThan(500);
  const second = foe(g, 'hand', 328); second.state = 'sleep'; run(g, 58);
  expect(second.state).toBe('sleep');
});

test('名簿を消すと番兵の目をすり抜けられる。武器を振ると、静かに通れなくなる', () => {
  const g = enter('namestore');
  tap(g, 'ink');
  const f = g.foes.find(q => q.cds.unseen > 0)!;
  expect(f).toBeTruthy(); expect(hidden(g, 'copied')).toBe(true);
  strike(g, circle(g.hero.x, g.hero.y, 21), { dmg: 8, type: 'cut', basic: true });
  expect(flag(g, 'blot')).toBe(1);
  expect(f.cds.unseen).toBe(0);
});

const registers = (g: Game) => ['ink', 'copied'].map(id => spotLook(g, spot(g, id)));

test('名簿を潰すと詰所の番兵は棚へ寄る。書記とその供は書かれた名を覚えている', () => {
  const g = enter('namestore', 1);
  const hall = mark(g, 'd'), scribe = guard(g)!;
  const guards = g.foes.filter(f => dist(f, hall) < 194);
  expect(guards.length).toBeGreaterThan(1);
  tap(g, 'ink');
  expect(registers(g)).toEqual([['remnantset', REMNANT.defaced, 0], ['remnantset', REMNANT.sealed, 0]]);
  expect(g.foes.filter(f => f.pack === scribe.pack).every(f => !f.cds.unseen)).toBe(true);
  run(g, 220);
  here(g, 'd'); run(g, 32);
  expect(guards.every(f => f.state === 'sleep' && f.post && dist(f, hall) > 73)).toBe(true);
  g.hero.x = guards[0].x; g.hero.y = guards[0].y;
  run(g, 1);
  expect(guards.some(f => f.state !== 'sleep')).toBe(true);
  expect(flag(g, 'blot')).toBe(0);
  strike(g, circle(hall.x, hall.y, 14), { dmg: 8, type: 'cut', basic: true });
  expect(guards.every(f => !f.post && !f.cds.unseen)).toBe(true);
  g.enter('home'); g.enter('namestore');
  expect(g.foes.every(f => !f.cds.unseen)).toBe(true);
  expect(registers(g)).toEqual([['remnantset', REMNANT.defaced, 0], ['remnantset', REMNANT.sealed, 0]]);
});

test('名を写すと奥の原本だけが閉じ、書記に察知される。写しを得た後に村名を消すことはできない', () => {
  const g = enter('namestore');
  tap(g, 'copied');
  expect(flag(g, 'gift:first')).toBe(1);
  expect(hidden(g, 'ink')).toBe(true);
  expect(guard(g)!.state).not.toBe('sleep');
  expect(registers(g)).toEqual([['remnantset', REMNANT.scroll, 0], ['remnantset', REMNANT.sealed, 0]]);
  g.enter('home'); g.enter('namestore');
  expect(hidden(g, 'copied')).toBe(true);
  expect(hidden(g, 'ink')).toBe(true);
  expect(registers(g)).toEqual([['remnantset', REMNANT.scroll, 0], ['remnantset', REMNANT.sealed, 0]]);
});

test('施療院で薬は二重に取れない。空瓶を置くこともできない', () => {
  const g = enter('hospice'); g.hero.flasks = 0;
  g.takeFx(); tap(g, 'give');
  expect(g.takeFx().some(e => e.k === 'mech' && e.type === 'give')).toBe(false);
  expect(flag(g, 'give')).toBe(0); expect(guard(g)).toBeUndefined();
  tap(g, 'take'); expect(g.hero.flasks).toBe(g.stats.flask); expect(guard(g)).toBeTruthy(); expect(hidden(g, 'give')).toBe(true);
  expect(spotLook(g, spot(g, 'give'))?.[1]).toBe(CITYSET.cots);
  expect(spotLook(g, spot(g, 'take'))?.[1]).toBe(REMNANT.drained);
  const h = enter('hospice'), n = h.hero.flasks;
  tap(h, 'give'); expect(h.hero.flasks).toBe(n - 1); expect(guard(h)).toBeUndefined();
  expect(flag(h, 'gift:pillow')).toBe(1);
  expect(h.takeFx().some(e => e.k === 'mech' && e.type === 'give')).toBe(true);
  expect(spotLook(h, spot(h, 'give'))?.[1]).toBe(CITYSET.tonic);
  expect(spotLook(h, spot(h, 'take'))?.[1]).toBe(REMNANT.physic);
});

test('鐘の真下で戦うと番が起きるが、綱を先に断ち切れば起きない', () => {
  for (const cut of [true, false]) {
    const g = enter('underbells'), p = here(g, 'c');
    if (cut) tap(g, 'mute');
    strike(g, circle(p.x, p.y, 45), { dmg: 10, type: 'blunt', basic: true });
    expect(!!guard(g)).toBe(!cut);
    expect(spotLook(g, spot(g, 'mute'))?.[1]).toBe(cut ? CITYSET.cutRope : CITYSET.ropes);
  }
});

test('鋳貨を打つ瞬間に回避で抜ければ無傷で裏が打てる。踏み外すと打てない', () => {
  for (const fast of [true, false]) {
    const g = enter('mint'); g.foes = [];
    tap(g, 'blank'); g.tick = 203;
    const p = here(g, 'die0'), hp = g.hero.ward;
    run(g, 52);
    if (fast) run(g, 5, i => ({ dodge: i === 0, my: 1 }));
    else { here(g, 'a'); run(g, 5); }
    expect(g.hero.ward).toBe(hp); expect(!!flag(g, 'stamped')).toBe(fast);
    expect(dist(g.hero, p) < 100).toBe(fast);
    tap(g, 'pay'); expect(!!flag(g, 'gift:coin')).toBe(fast);
  }
});

test('習い字の家は昼には空。夜、奥の教室では斬撃を返し、矢に線で応じる', () => {
  const g = enter('schoolhouse');
  here(g, 'z'); run(g, 30); expect(g.foes.length).toBe(0);
  g.time = 390; run(g, 30); expect(g.foes.length).toBeGreaterThan(0);
  const q = circle(g.hero.x, g.hero.y, 36);
  strike(g, q, { dmg: 8, type: 'cut' });
  expect(g.tells.some(t => t.omen === 'holy' && t.shape === 'circle')).toBe(true);
  g.tick += 165;
  strike(g, q, { dmg: 8, type: 'pierce', far: true });
  expect(g.tells.some(t => t.omen === 'holy' && t.shape === 'line')).toBe(true);
});

test('揺れる白布は見た目と答えが一致し、他の白布を開けると洗い女が出る', () => {
  for (const right of [true, false]) {
    const g = enter('laundry'); here(g, 'c'); run(g, 15);
    const lines = g.zone.spots.filter(s => s.id.startsWith('linen')), pair = lines.filter(s => s.look![1] >= LINEN_START);
    expect(pair).toHaveLength(1);
    const moving = pair[0], still = lines.find(q => q !== moving)!;
    const frames = new Set<number>();
    for (let i = 0; i < LINEN_FRAMES; i++) {
      frames.add(spotLook(g, moving)![1]); run(g, 8);
      expect(lines.every(q => q.look![2] === 0)).toBe(true);
      expect(lines.filter(q => q.look![1] === CITYSET.sheets)).toHaveLength(4);
    }
    expect(frames.size).toBe(LINEN_FRAMES);
    const lifted = right ? moving : still;
    g.takeFx(); tap(g, lifted.id);
    const sounds = g.takeFx();
    expect(sounds.some(e => e.k === 'mech' && e.type === lifted.id)).toBe(true);
    expect(sounds.some(e => e.k === 'unpin')).toBe(right);
    expect(sounds.some(e => e.k === 'gateopen')).toBe(false);
    expect(!!guard(g)).toBe(!right);
    expect(!!flag(g, 'clean')).toBe(right);
    expect(spotLook(g, lifted)?.[1]).toBe(CITYSET.gathered);
    if (right) expect(spotLook(g, still)?.[1]).toBe(CITYSET.sheets);
    else expect(spotShown(g, moving)).toBe(true);
  }
});

test('棺屋を値札のない棺まで引き寄せると、縄が足を取る。人のいない裏庭では起きない', () => {
  const g = enter('coffinshop');
  const p = here(g, 'hole'); run(g, 30); expect(flag(g, 'measured')).toBe(0);
  tap(g, 'measure'); const f = guard(g)!;
  here(g, 'hole'); f.x = p.x + 28; f.y = p.y + 5;
  run(g, 10); expect(f.root).toBeGreaterThan(0); expect(flag(g, 'gift:twine')).toBe(1);
});

test.each([['wagonyard', 8, 'repairs'], ['watchpost', 9377, 'alarm'], ['windgraves', 42, 'folded'], ['echomine', 9377, 'tally']] as const)('%s：横道を確保しても手掛かりの実物は残る', (id, seed, key) => {
  const g = enter(id, seed);
  expect(g.zone.props.some(p => p.kind === 'remnantset' && p.variant === REMNANT[key])).toBe(true);
  if (id === 'wagonyard') {
    const p = mark(g, 'b'), q = mark(g, 'z');
    expect(g.zone.sees(p.x, p.y, q.x, q.y)).toBe(true);
  }
});
