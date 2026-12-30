import { against, opponents, remembered, currentOpponent, weakness } from '../../src/ui/opponents';
import { deepen } from '../../src/game/spots';
import { HORDES } from '../../src/game/hordes';
import { FOES } from '../../src/game/foes';
import { expect, test } from 'vitest';
import { arena, foe, wear } from '../helpers/game';
import { affinity, faced } from '../../src/game/matchup';
import { Game } from '../../src/game/game';
import { saveGame, loadGame } from '../../src/game/save';
import { hitFoe } from '../../src/game/combat';
import { basicType } from '../../src/game/gear';
import { paramsOf } from '../../src/game/hero';
import { Bot, PLANS } from '../../tools/lib/bot';

test('退いても初めて刃を交えた主の弱点は分かる。別の土地の主や戦利品は明かさない', () => {
  const g = new Game({ seed: 42 }); g.enter('home'); g.enter('chapel');
  const lord = g.foes.find(f => f.boss === 'lampkeeper')!;
  expect(lord).toBeDefined();
  lord.cds.arrived = 3.2;
  const jab = () => hitFoe(g, lord, { dmg: 20, type: 'pierce', basic: true }, lord.x + 20, lord.y);
  lord.immune = 3; jab();
  lord.immune = 0; hitFoe(g, lord, { dmg: 20, type: 'blunt', hazard: true }, lord.x, lord.y);
  expect(faced(g)).toBeUndefined();
  expect(jab()).toBeGreaterThan(0);
  expect(faced(g)).toBe(lord);
  expect(lord.cds.study).toBeCloseTo(12.2);
  lord.cds.study = 1; jab();
  expect(lord.cds.study).toBe(1);
  g.bossReset(lord);
  expect(faced(g)).toBe(lord);
  expect(lord.cds.study).toBeUndefined();
  g.enter('home'); expect(faced(g)).toBeUndefined();
  const back = loadGame(saveGame(g))!;
  back.enter('chapel');
  const still = faced(back)!;
  expect(still.boss).toBe('lampkeeper');
  expect(back.flags['known:lampkeeper']).toBeFalsy();
  expect(back.flags['slain:lampkeeper']).toBeFalsy();
  still.state = 'dead';
  expect(faced(back)).toBeUndefined();
});

test('武器を替える前の見立てと、替えた後の技や実際の一撃が一致する。鎧を割った間は耐性だけ消える', () => {
  const g = arena(), f = foe(g, 'lampkeeper', 35, 0, { rank: 3 });
  f.boss = f.kind; f.cds.shatter = 0;
  const sword = wear(g, 'sword', 'weapon', { virtues: ['hallow'] });
  const first = basicType(sword);
  expect(first).toBe('holy');
  expect(paramsOf(g, 'bash').type).toBe(first);
  expect(affinity(f, first)).toBe(-0.4);
  g.stats.crit = 0;
  const hit = () => hitFoe(g, f, { type: first, dmg: 100, skill: 'bash' }, g.hero.x, g.hero.y);
  const weak = hit();
  expect(weak).toBeGreaterThan(55); expect(weak).toBeLessThan(65);
  expect(faced(g)).toBe(f);
  f.cds.shatter = 1;
  expect(affinity(f, first)).toBe(0);
  expect(affinity(f, 'taint')).toBe(0.2);
  expect(hit()).toBeGreaterThan(92);
  const spare = wear(g, 'sword', 'weapon', { virtues: ['blight'] });
  expect(basicType(spare)).toBe('taint');
  expect(paramsOf(g, 'lunge').type).toBe('taint');
  expect(paramsOf(g, 'smite').type).toBe('holy');
});

test('自動プレイも初撃後に初めて袋の剣を比較する。弱点が見える前に持ち替えない', () => {
  const g = arena({ origin: 'knight' }), bot = new Bot(g, PLANS.find(q => q.id === 'counter')!);
  const f = g.boss = foe(g, 'lampkeeper', 75, 0, { rank: 3 });
  f.boss = f.kind; g.items.length = 0;
  const spare = wear(g, 'sword', 'weapon', { level: 3, virtues: ['blight'] });
  const first = wear(g, 'sword', 'weapon', { level: 5, virtues: ['hallow'] });
  g.items.push(spare);
  bot.outfit(); expect(g.gear.weapon).toBe(first);
  hitFoe(g, f, { type: 'holy', dmg: 10, basic: true }, g.hero.x, g.hero.y);
  bot.outfit(); expect(g.gear.weapon).toBe(spare);
});

test('見張りの報せから守り終えるまで、拠点では大群の相手を選び直せる。出先での敗因は消さない', () => {
  const g = new Game({ seed: 42 }); g.enter('home');
  g.plan = { day: g.day + 2, kind: 'wraiths', big: false, lead: null, roads: [0, 1, 2] };
  expect(opponents(g)).toEqual([]);
  g.day++;
  const onWatch = opponents(g);
  expect(against(onWatch)?.kind).toBe('wraith');
  expect(affinity(against(onWatch)!, 'cut')).toBeCloseTo(-0.3);
  expect(affinity(against(onWatch)!, 'holy')).toBeCloseTo(0.5);
  expect(affinity(against(onWatch, 'zombie')!, 'cut')).toBeCloseTo(0.1);
  g.lastFall = { zone: 'quarrydeep', cause: { kind: 'foreman', traits: [] }, raid: false, dropped: false, replaced: false };
  const two = opponents(g);
  expect(against(two)?.kind).toBe('foreman');
  expect(against(two, 'wraith')?.kind).toBe('wraith');
  g.enter('field'); expect(opponents(g)).toEqual([]);
  g.enter('home'); g.day++; g.beginHorde();
  expect(against(opponents(g), 'last')?.kind).toBe('wraith');
  const h = g.horde!;
  h.reserves[1] = { name: '墓鼠', mix: [['rat', 1]], size: 1, hint: '' };
  expect(opponents(g).some(c => c.id === 'rat')).toBe(false);
  h.lull = 3;
  expect(against(opponents(g), 'rat')?.kind).toBe('rat');
  expect(against(opponents(g), 'rat')?.traits).toEqual([]);
  g.endHorde(true);
  expect(opponents(g).some(c => c.id === 'wraith')).toBe(false);
});

test('全ての報せで攻撃の相性と出現する敵が一致する。実際の陣容や乱数を変えない', () => {
  const g = new Game({ seed: 42 }); g.enter('home');
  const initial = g.rng.state;
  for (const army of HORDES) {
    g.plan = { day: g.day, kind: army.id, roads: [0], lead: null, big: true };
    const list = opponents(g);
    expect(list.map(q => q.foe.kind)).toEqual([...army.mix.map(([id]) => id), ...(army.front ? [army.front.giant] : [])]);
    for (const c of list) expect(FOES[c.foe.kind].weak).toBeTruthy();
    expect(g.rng.state).toBe(initial);
  }
});

test('主の名や落とす物を知っても相性は未判明。最初の直撃から出先でも帰還後でも自分で比べられる', () => {
  const g = new Game({ seed: 42 });
  g.enter('home'); g.enter('chapel');
  const lord = g.foes.find(f => f.boss === 'lampkeeper')!;
  g.tracks.lampkeeper = 'chapel';
  expect(remembered(g, 'lampkeeper')).toBeUndefined();
  expect(opponents(g)).toEqual([]);
  hitFoe(g, lord, { dmg: 20, type: 'pierce', basic: true }, lord.x + 20, lord.y);
  lord.cds.shatter = 2;
  // 現地にいる間は一人だけ。いま鎧が割れていればその分を反映する。
  const here = opponents(g);
  expect(here.map(c => c.id)).toEqual(['lord']);
  expect(against(here)).toBe(lord);
  expect(affinity(against(here)!, 'holy')).toBe(0);

  g.enter('home'); g.plan = null;
  const restored = loadGame(saveGame(g))!;
  for (const place of ['home', 'field']) {
    restored.enter(place);
    const first = restored.rng.state;
    const past = opponents(restored);
    expect(currentOpponent(restored)).toBeUndefined();
    expect(against(past)).toBeUndefined();
    expect(past.map(c => c.id)).toEqual(['track:lampkeeper']);
    const target = against(past,'track:lampkeeper')!;
    expect(target.kind).toBe('lampkeeper');
    expect(affinity(target, 'holy')).toBe(-0.4);
    expect(affinity(target, 'taint')).toBe(0.2);
    expect(weakness(target)).toContain('耐性　聖');
    expect(restored.rng.state).toBe(first);
    expect(restored.flags['known:lampkeeper']).toBeFalsy();
  }
  restored.flags['slain:lampkeeper'] = 1;
  expect(remembered(restored,'lampkeeper')?.from).toBe('討伐済み');
  deepen(restored);
  expect(remembered(restored,'lampkeeper')?.from).toBe('土地の主');
});

test('前の戦いの敵、土地で倒した同種の敵、見張りが知らせた大群では別々に比べる', () => {
  const g = new Game({ seed: 42 }); g.enter('home');
  g.flags['known:wraith'] = 1;
  expect(remembered(g,'wraith')).toBeUndefined();
  g.tracks.wraith = 'marsh';
  expect(remembered(g,'wraith')).toBeUndefined();
  g.flags['seen:marsh'] = 1;
  g.tracks.kiln = 'high'; g.flags['seen:high'] = 1;
  g.tracks.firstkeeper = 'cathedral'; g.flags['seen:cathedral'] = 1;
  g.lastFall = { zone:'marsh', cause:{ kind:'wraith', traits:['hard'] }, raid:false, dropped:false, replaced:false };
  g.plan = { day: g.day, kind:'wraiths', roads:[0], lead:null, big:false };
  const list = opponents(g);
  expect(against(list)?.traits).toEqual(['hard']);
  expect(against(list,'wraith')?.traits).toEqual([]);
  expect(against(list,'track:wraith')?.kind).toBe('wraith');
  expect(against(list,'track:wraith')?.traits).toEqual([]);
  expect(list.find(c=>c.id === 'track:kiln')?.from).toBe('以前の巨体');
  expect(list.some(c=>c.foe.kind === 'firstkeeper')).toBe(false);
  g.flags['faced:firstkeeper'] = 1;
  expect(weakness(remembered(g,'firstkeeper')!.foe)).toBe('');
  g.beginHorde();
  expect(remembered(g,'wraith')).toBeUndefined();
  expect(opponents(g).every(c => !c.region)).toBe(true);
  expect(against(opponents(g),'track:kiln')?.kind).toBe('wraith');
  g.endHorde(true);
  expect(against(opponents(g),'track:kiln')?.kind).toBe('kiln');
});
