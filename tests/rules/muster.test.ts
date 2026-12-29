// 本番で選ばれる技を、実際の主の間で最後まで進める。出た直後に位置と寿命を調べるため敵の移動は止める。
import { expect, test } from 'vitest';
import { planHorde, startHorde } from '../../src/game/hordes';
import { FOES } from '../../src/game/foes';
import { Game } from '../../src/game/game';
import { circle, stagger } from '../../src/game/combat';
import { holds } from '../../src/game/holds';
import { bearing, enlist, holdingSill, furniture, gap, offset, type Point } from '../../src/game/calls/common';
import { CITYHOLD as C } from '../../src/world/land/cityhold';
import { HIGHHOLD as H } from '../../src/world/land/highhold';
import { FIELDHOLD as F } from '../../src/world/land/fieldhold';
import { WALLED } from '../../src/world/zone';
import { arena, foe, run } from '../helpers/game';

const calls = {
  headsman: ['gallows', 'heads'],
  warden: ['fort', 'horn'],
  swordheap: ['swords', 'soldiers'],
  toller: ['abbey', 'flood'],
  plague: ['inn', 'birth'],
  root: ['tree', 'hang'],
  lampkeeper: ['chapel', 'choir'],
  bones: ['valley', 'muster'],
  manor: ['manor', 'hounds'],
  reliquary: ['crypt', 'spill'],
  bishop: ['cathedral', 'wake'],
  firstkeeper: ['cathedral', 'shades'],
  turnkey: ['fortdeep', 'inmates'],
  undersong: ['abbeydeep', 'voices'],
  ferryman: ['inndeep', 'fares'],
  broodmother: ['treedeep', 'shell'],
  foreman: ['quarrydeep', 'shift'],
  ropewife: ['gallowsdeep', 'hung'],
  pierman: ['bridgedeep', 'masons'],
  heartward: ['valleydeep', 'marrow'],
} as const;

function meet(id: keyof typeof calls) {
  const g = new Game({ seed: 42 }), h = g.hero;
  if (id === 'firstkeeper') g.flags['slain:bishop'] = 1;
  const [zone, move] = calls[id];
  g.enter(zone);
  const f = g.foes.find(q => q.boss === id) ?? g.spawnPack(g.zone.packs.findIndex(p => p.boss === id)).find(q => q.boss === id)!;
  g.foes = [f];
  f.tgt = h; f.state = 'act'; f.phase = 1;
  const at = (p: Point) => { h.x = p.x; h.y = p.y; h.heading = h.aim = bearing(h, f); };
  at(g.zone.near(f.x - 68, f.y + 81, h.r));
  const summon = () => FOES[id].moves.find(q => q.id === move)!.run(g, f);
  const play = () => {
    g.foes = [f];
    for (const _ of summon()) { /* 技そのものの待ちだけを進める */ }
    const band = g.foes.slice(1);
    const all = [f, ...band];
    for (const [i, q] of band.entries()) {
      expect(q.noLoot).toBe(true);
      expect(q.pack).toBe(f.pack);
      expect(q.state).toBe('rise');
      expect(g.zone.fits(q.x, q.y, Math.min(7, q.r))).toBe(true);
      expect(gap(q, h)).toBeGreaterThanOrEqual(q.r + h.r);
      for (const p of all.slice(0, i+1)) expect(gap(p, q)).toBeGreaterThanOrEqual(p.r + q.r);
    }
    return band;
  };
  const smash = (p: Point) => g.smash(circle(p.x, p.y, 1));
  return { g, f, h, at, play, summon, smash };
}

test('処刑場で下ろした家の輪だけが空になる。兵や鴉にすり替わらない', () => {
  const { g, play } = meet('headsman');
  const all = play();
  expect(all.map(q => q.kind)).toEqual(['zombie', 'zombie', 'hanged']);
  g.flags['gallows/hang1'] = 1;
  const rest = play();
  expect(rest.map(q => q.kind)).toEqual(['zombie', 'hanged']);
  expect(gap(rest[0], all[0])).toBeLessThan(18);
  expect(gap(rest[1], all[2])).toBeLessThan(18);
});

test('砦の角笛。振り向く前に出た弓兵はその場に残り、歩兵は回り込んだ先に来る', () => {
  const { g, f, h, at, summon } = meet('warden');
  const a = bearing(f, h), it = summon();
  it.next(); it.next();
  const rear = g.foes.slice(1);
  expect(rear.map(q => q.kind)).toEqual(['archer', 'archer']);
  at(offset(f, a + Math.PI / 2, 164));
  it.next();
  expect(g.foes).toHaveLength(5);
  for (const q of rear) expect(Math.cos(bearing(f, q) - a)).toBeLessThan(0);
  for (const q of g.foes.slice(3)) expect(Math.cos(bearing(f, q) - bearing(f, h))).toBeGreaterThan(0.72);
});

test('剣塚の増援は遠い者から順に同じ射線に入る。途中で崩せば二人目からは起きない', () => {
  const { f, h, g, play, summon } = meet('swordheap');
  const a = bearing(f, h);
  const band = play();
  expect(band).toHaveLength(4);
  for (const [i, q] of band.entries()) {
    expect(Math.cos(bearing(f, q) - a)).toBeGreaterThan(0.79);
    if (i) expect(gap(f, band[i-1])).toBeGreaterThan(gap(f, q));
  }
  g.foes = [f]; f.script = summon(); f.wait = 0;
  run(g, 46); expect(g.foes).toHaveLength(2);
  stagger(g, f, 3);
  run(g, 73);
  expect(g.foes).toHaveLength(2);
});

test('牢番が鍵を差した戸に立てば、その房だけを押し返す', () => {
  const { g, f, h, at, summon } = meet('turnkey');
  const it = summon();
  it.next();
  const key = g.tells.find(q => q.sill)!;
  expect(key.safe).toBe(true);
  expect(g.zone.fits(key.x, key.y, h.r)).toBe(true);
  expect(holdingSill(g, key, key.r)).toBe(false);
  at(key);
  expect(holdingSill(g, key, key.r)).toBe(true);
  it.next();
  expect(g.foes).toHaveLength(1);
  it.next();
  expect(g.foes.slice(1).map(q => q.kind)).toEqual(['zombie', 'zombie']);
  stagger(g, f, 3);
  expect(g.tells.some(q => q.sill)).toBe(false);
});

test('吊り荷を折らせれば、そこからは下りない。全ての縄を切っても代わりが現れない', () => {
  const { g, f, play, smash } = meet('ropewife');
  const beams = furniture(g, f, 'fieldhold', F.LOAD);
  expect(beams.length).toBeGreaterThanOrEqual(3);
  expect(play()).toHaveLength(Math.min(4, beams.length));
  beams.forEach(smash);
  expect(play()).toHaveLength(0);
});

test('人柱の石工は一つの切石の表へ集まる。崩れた後は重装兵を呼ばない', () => {
  const { g, f, h, play, smash } = meet('pierman');
  const stones = furniture(g, f, 'fieldhold', F.ASHLARS).sort((p,q) => gap(h,p) - gap(h,q));
  const band = play();
  expect(band.map(q => q.kind)).toContain('armor');
  for (const q of band) expect(gap(q, stones[0])).toBeLessThan(100);
  stones.forEach(smash);
  expect(play().map(q => q.kind)).toEqual(['zombie','zombie']);
});

test('鐘楼を片方落とした時は反対岸から二体だけが上がる', () => {
  const { g, play, smash } = meet('toller');
  const bells = holds(g, 'belfry');
  expect(play()).toHaveLength(4);
  smash(bells[0]);
  const band = play();
  expect(band).toHaveLength(2);
  for (const q of band) expect(gap(q, bells[1])).toBeLessThan(100);
  smash(bells[1]); expect(play()).toHaveLength(0);
});

test('宿の宿泊客は残っても、濡れずに待つと浮き上がる者は来ない', () => {
  const { g, f, at, play } = meet('plague');
  const raft = holds(g, 'raft')[0];
  at(raft);
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie']);
  at(offset(f, 0, 46));
  expect(play().filter(q => q.kind === 'bloated')).toHaveLength(2);
  g.flags['won:inn/wing'] = 1;
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie']);
});

test('首吊りの巨木は二本の縄を先に決め、寄った側にだけ鴉を下ろす', () => {
  const { g, h, f, at, summon } = meet('root');
  const start = { x: h.x, y: h.y };
  for (const side of [1, 2]) {
    at(start); g.foes = [f];
    const it = summon();
    it.next();
    const a = bearing(f, h), d = gap(f, h);
    at(offset(f, a, d, side === 1 ? -88 : 88));
    it.next();
    const rope = g.foes[side], other = g.foes[3-side];
    expect(rope.kind).toBe('hanged'); expect(other.kind).toBe('hanged');
    expect(gap(h, rope)).toBeLessThan(gap(h, other));
    it.next();
    const crow = g.foes[3];
    expect(crow.kind).toBe('crow');
    expect(gap(crow, rope)).toBeLessThan(gap(crow, other));
  }
});

test('灯守りと主人公の間を遮らなくても、影を作る各灯台の光を遮れる', () => {
  const { g, f, at, play, smash } = meet('lampkeeper');
  const stands = holds(g, 'stand'), screens = holds(g, 'screen');
  const before = [];
  for (let i = 0; i < 14; i++) {
    const p = offset(f, 2*Math.PI*i/14, 137);
    at(g.zone.near(p.x, p.y, 9));
    before.push(play().length);
  }
  expect(Math.min(...before)).toBeLessThan(3);
  screens.forEach(smash);
  expect(play()).toHaveLength(3);
  stands.forEach(smash);
  expect(play()).toHaveLength(0);
});

test('聖歌隊は静かにしていれば一人。二拍目だけ動くと霊は一つ、動き続けると二つ', () => {
  const { h, g, f, play, summon } = meet('undersong');
  expect(play().map(q => q.kind)).toEqual(['hanged']);
  g.foes = [f]; let elapsed = 0;
  for (const dt of summon()) {
    elapsed += dt;
    h.moving = elapsed > 1.1;
  }
  expect(g.foes.slice(1).map(q => q.kind)).toEqual(['hanged', 'wraith']);
  expect(play().map(q => q.kind)).toEqual(['hanged', 'wraith','wraith']);
});

test('渡し守は桟橋から順に岸へ上げる。沈没船を割らせると最後の重い客は来ない', () => {
  const { g, play, smash } = meet('ferryman');
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie', 'bloated']);
  holds(g, 'hulk').forEach(smash);
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie']);
});

test('虫の卵床が残っていれば予兆の卵をそのまま割る。腹からこぼれるのは全て失ってから', () => {
  const { g, f, h, play, summon, smash } = meet('broodmother');
  const eggs = holds(g, 'clutch');
  expect(eggs.length).toBeGreaterThan(3);
  const it = summon();
  it.next(); it.next();
  for (const [i,q] of g.foes.slice(1).entries()) expect(gap(eggs[i], q)).toBeLessThan(18);
  expect(holds(g, 'clutch')).toHaveLength(eggs.length - 4);
  holds(g,'clutch').forEach(smash);
  const band = play();
  expect(band).toHaveLength(3);
  for (const q of band) expect(Math.cos(bearing(f, q)-bearing(f, h))).toBeLessThan(0);
});

test('骨の谷で重装を消せば前衛が減り、骨の束を砕けば後衛も崩れる', () => {
  const { g, f, h, play, smash } = meet('bones');
  const all = play();
  const armor = all.find(q => q.kind === 'armor')!, bow = all.find(q => q.kind === 'archer')!;
  expect(gap(armor, h)).toBeLessThan(gap(bow, h));
  g.flags['won:valley/flag2'] = 1;
  expect(play().some(q => q.kind === 'armor')).toBe(false);
  furniture(g, f, 'highhold', H.BUNDLE).forEach(smash);
  expect(play().map(q => q.kind)).toEqual(['archer']);
});

test('館では屍が一頭目の餌ではない。後続二頭をそらし、遠吠えの間に屍を奪うと狙いが戻る', () => {
  const { g, f, play, summon } = meet('manor');
  const corpse = { ...offset(f, f.heading, 250), kind: 'dog', id: 201, t: 4, rank: 0, heading: 0, dir: 0, scale: 1, tint: 0, used: false };
  g.bodies.push(corpse);
  expect(play().map(q => !!q.bait)).toEqual([false,false,true,true]);
  g.foes = [f];
  const it = summon();
  it.next(); it.next();
  g.takeCorpse(corpse);
  it.next();
  expect(g.foes.some(q => q.bait)).toBe(false);
});

test('坑木を折っておくと交替には監督役が来ない', () => {
  const { g, f, play, smash } = meet('foreman');
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie', 'skeleton', 'armor']);
  furniture(g, f, 'highhold', H.PROP).forEach(smash);
  expect(play().map(q => q.kind)).toEqual(['zombie', 'zombie', 'skeleton']);
});

test('胸の奥の弓兵は太鼓を破った後にも背骨に残る', () => {
  const { g, f, play, smash } = meet('heartward');
  expect(play().filter(q => q.kind === 'skeleton')).toHaveLength(3);
  furniture(g, f, 'highhold', H.DRUM).forEach(smash);
  expect(play().map(q => q.kind)).toEqual(['archer','archer']);
});

test('剣・灯・兜。台を壊した順にだけ、聖者の中からこぼれる兵種が失われる', () => {
  const { g, f, play, smash } = meet('reliquary');
  expect(play().map(q => q.kind)).toEqual(['pavise', 'skeleton', 'wraith']);
  smash(furniture(g, f, 'cityhold', C.lamp)[0]);
  expect(play().map(q => q.kind)).toEqual(['pavise', 'skeleton']);
  smash(furniture(g, f, 'cityhold', C.helm)[0]);
  expect(play().map(q => q.kind)).toEqual(['skeleton']);
  smash(furniture(g, f, 'cityhold', C.sword)[0]);
  expect(play()).toHaveLength(0);
});

test('大司教は主人公が長椅子へ目を移す間を取る。両席に目をやれば亡霊は出ない', () => {
  const { g, f, h, summon } = meet('bishop');
  const rows = furniture(g, f, 'cityhold', C.pews);
  for (const off of [0, Math.PI]) {
    g.foes = [f]; const it = summon(); it.next();
    for (const seat of [rows[0], rows[rows.length-1]]) {
      h.heading = bearing(h, seat) + off;
      it.next();
    }
    expect(g.foes.filter(q => q.kind === 'deadknight')).toHaveLength(2);
    expect(g.foes.filter(q => q.kind === 'wraith')).toHaveLength(off ? 2 : 0);
  }
});

test('最初の番人は最後に踏んだ所から順に影を起こす。騎士だけが進行方向を塞ぐ', () => {
  const { g, h, f, at, summon } = meet('firstkeeper');
  const it = summon(), first = offset(f, 0, -88), second = offset(f, Math.PI/2, 95);
  const third = offset(f, 0, 70);
  it.next(); at(first); it.next(); at(second); it.next(); at(third);
  it.next(); it.next(); it.next();
  const [knight, latest, oldest] = g.foes.slice(1);
  expect(knight.kind).toBe('deadknight');
  expect(Math.cos(bearing(h, knight)-bearing(first,h))).toBeGreaterThan(0.6);
  expect(gap(second, latest)).toBeLessThan(gap(first, latest));
  expect(gap(first, oldest)).toBeLessThan(gap(second, oldest));
});

test('大群の主が灯を狙っていても、壁一枚を飛び越して内に援軍を送り込めない', () => {
  const g = arena();
  const f = foe(g, 'warden', -108);
  f.horde = true;
  for (let i = 0; i < 4096; i += 8) g.zone.nav[g.zone.cellOf(1992, i)] = WALLED;
  for (const side of [-90, 10, 90]) {
    const band = enlist(g, f, 'archer', offset(g.hero, 0, 42, side));
    expect(band).toBeUndefined();
    enlist(g, f, 'dog', offset(g.hero, 0, -50, side));
  }
  expect(g.foes.length).toBeGreaterThan(1);
  for (const q of g.foes) expect(q.x).toBeLessThan(1992);
});

test('階段状の柵は角をかすめる線も止める。通用口が開いていても外から内へ部下だけが先回りしない', () => {
  const g = arena(), z = g.zone;
  const x = 2052, y = 2052;
  z.marks.set('lamp', { x, y });
  g.horde = startHorde(g, planHorde(g, 6));
  for (let i = -16; i <= 16; i++) for (const side of [-1, 1]) {
    z.nav[z.cellOf(x+8*i, y+side*8*(16-Math.abs(i)))] = WALLED;
  }
  // 4 刻みで歩くと真横の隙間へ飛び越えてしまった組。
  expect(z.walks(x+132.245, y+9.755, x+11.425, y-96.588)).toBe(false);
  expect(z.walks(x+113.738, y+29.262, x+32.461, y-79.519)).toBe(false);
  z.nav.fill(0);
  const fore = foe(g, 'foreman', x+135-g.hero.x, y+3-g.hero.y);
  fore.horde = true;
  const recruit = enlist(g, fore, 'zombie', { x:x+57, y:y+113 })!;
  expect(recruit.horde).toBe(true);
  expect(recruit.x).toBeGreaterThan(x+128);
});

test('同じ地点に聞こえた三度の遠吠え。足元に重ねず、床に印のあるものを勝手にずらさない', () => {
  const g = arena(), f = foe(g, 'werewolf', -38);
  for (let i = 0; i < 3; i++) {
    const dog = g.rise('dog', f.x, f.y, 1, f, false, 'nearby');
    for (const q of [g.hero, ...g.foes]) if (q !== dog) expect(gap(q, dog)).toBeGreaterThanOrEqual(q.r + dog.r);
  }
  const egg = g.rise('beetle', f.x, f.y, 1, f);
  expect([egg.x, egg.y]).toEqual([f.x, f.y]);
});

test('沼の狭い岸では最初の十六方向の隙間も使う。足場の外や人狼の真下に押し込まない', () => {
  const g = new Game({seed:42}); g.enter('marsh'); g.foes=[];
  const x=2131.8437619239885, y=1740.1506850165028;
  const f = foe(g, 'werewolf', x-g.hero.x, y-g.hero.y);
  foe(g, 'dog', 2128.14943-g.hero.x, 1709.46020-g.hero.y);
  foe(g, 'dog', 2127.89381-g.hero.x, 1724.02089-g.hero.y);
  const puppy = g.rise('dog', 2136.58454, 1740.89920, f.level, f, false, 'nearby');
  expect(g.zone.fits(puppy.x, puppy.y, puppy.r)).toBe(true);
  for (const q of g.foes) if (q !== puppy) expect(gap(q, puppy)).toBeGreaterThanOrEqual(q.r + puppy.r);
});
