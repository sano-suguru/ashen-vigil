import { expect, test } from 'vitest';
import { act, arena, foe, learn, run, wear } from '../helpers/game';
import { hurtHero } from '../../src/game/combat';
import { Game } from '../../src/game/game';
import { skillReady, useSkill } from '../../src/game/hero';
import { setSkill } from '../../src/game/learn';
import { loadGame, saveGame } from '../../src/game/save';
import { forecast } from '../../src/game/skill-forecast';
import { skillText } from '../../src/ui/describe';
import { charge, lampTarget, markArt, markedArt, skillPrice, spiritLine, spiritNumber, support } from '../../src/ui/skill-support';

test('目安は技を追う。欄を替えたら気力、再使用時間、護りと一撃の表示も同じ技についてくる', () => {
  const g = arena();
  g.level = 25;
  wear(g, 'spear');
  wear(g, 'robe', 'body', { unique: 'thorncoat', affixes: [['dur', 20], ['cost', 5.45], ['hp', 95]] });
  learn(g, 'hurl');
  learn(g, 'aegis', 5);
  const before = forecast(g, 'aegis');
  markArt(g, 'aegis');
  expect(lampTarget(g)).toBeCloseTo(22.692);
  setSkill(g, 0, 'aegis');
  expect(g.skillBar[5]?.id).toBe('hurl');
  expect(g.params[0]).toMatchObject({ cost: before.P.cost, cd: before.P.cd });
  expect(g.params[5]?.cost).toBe(forecast(g, 'hurl').P.cost);
  const v = support(g, before);
  expect(v?.strike).toBe('消滅時 ');
  const h = g.hero;
  h.spirit = lampTarget(g);
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  expect(h.spirit).toBe(0);
  expect(h.cds.aegis).toBeCloseTo(before.P.cd);
  for (let i = 0; i < 20 && !h.ward; i++) run(g, 1);
  expect(h.ward).toBeGreaterThan(0);
  expect(v?.first).toEqual([`護り ${Math.round(h.ward)}`, '最長 9.6秒']);
  expect(h.wardT).toBeCloseTo(9.6, 1);
  expect(h.ward).toBeCloseTo(g.stats.hp * 0.3);
});

test('印を残しても一回分は差し押さえない。支払いを血に替えても基本の印を動かさない', () => {
  const g = arena();
  g.level = 15;
  wear(g, 'spear');
  learn(g, 'hurl');
  learn(g, 'aegis', 2);
  markArt(g, 'aegis');
  const h = g.hero;
  h.spirit = lampTarget(g);
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  expect(h.spirit).toBe(lampTarget(g) - charge(g, 'hurl'));
  expect(skillReady(g, 2)).toBe('spirit');
  wear(g, 'mail', 'body', { virtues:['pawned'] });
  h.hp = g.stats.hp;
  expect(skillReady(g, 2)).toBe('');
  expect(forecast(g, 'aegis').hp).toBeGreaterThan(0);
  expect(lampTarget(g)).toBe(24);
  markArt(g, 'hurl');
  expect(markedArt(g, 'aegis')).toBe(false);
  expect(lampTarget(g)).toBe(10);
  wear(g, 'ring', 'ring1', { affixes:[['cost', 18]] });
  expect(lampTarget(g)).toBeCloseTo(8.2);
  setSkill(g, 0, null);
  expect(lampTarget(g)).toBe(0);
  setSkill(g, 1, 'hurl');
  expect(lampTarget(g)).toBeCloseTo(8.2);
});

test('旅を再開した時も一つ。血だけの技には空の印を刻まない', () => {
  const g = new Game({ seed: 37, origin: 'knight' });
  g.level = 23;
  g.enter('home');
  learn(g, 'aegis');
  learn(g, 'raise', 1);
  markArt(g, 'aegis'); markArt(g, 'raise');
  const back = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(markedArt(back, 'aegis')).toBe(true);
  expect(markedArt(back, 'raise')).toBe(false);
  expect(lampTarget(back)).toBe(charge(back, 'aegis'));
  expect(lampTarget(back)).toBeGreaterThan(0);
  markArt(back, 'aegis');
  expect(lampTarget(back)).toBe(0);
});

test('必要な気力に端数があっても、一回分貯まる直前は表示でも届かない', () => {
  for (const n of [1.002, 7.11, 14, 22.6905, 24.99999999, 25.1, 29.775, 30, 33.95]) {
    expect(spiritNumber(n - 0.000001, n)).toBeLessThan(skillPrice(n));
    expect(spiritNumber(n, n)).toBe(skillPrice(n));
    expect(spiritNumber(n + 0.01, n)).toBeGreaterThanOrEqual(skillPrice(n));
    expect(spiritNumber(n + 1, n)).toBe(Math.floor(n + 1));
  }
});

test('薬煙は装備の回復量を、巡りの祈りは命中した敵の数を読む', () => {
  for (const id of ['smoke','nova']) {
    const g = arena(), h = g.hero;
    g.level = 18;
    wear(g, 'mail', 'body', { affixes: [['heal', 32], ['dur', 20]] });
    learn(g, id);
    const f = forecast(g, id), info = support(g, f);
    h.hp = 50; h.lastHitT = 0;
    if (id === 'nova') {
      for (const x of [-40, 55]) foe(g,'zombie',x,0,{still:true,hp:10000});
    }
    run(g, 21, i => i ? {} : { skills: 1 });
    const unit = (h.hp - 50) / (id === 'nova' ? 2 : 1);
    expect(unit).toBeCloseTo(g.stats.hp * (id === 'nova' ? 0.022 : 0.03 * 1.32));
    expect(info?.first[0]).toContain(String(Number(unit.toFixed(1))));
    if (id === 'smoke') expect(info?.first[1]).toBe('7.2秒');
  }
});

test('返し刃の猶予と取り戻す気力。構え直すまでの時間とは別', () => {
  const g = arena(), h = g.hero;
  g.level = 24;
  wear(g, 'sword', 'weapon', { affixes: [['spiritHit', 2]] });
  wear(g, 'helm', 'head', { affixes: [['dur', 20]] });
  learn(g, 'riposte');
  const f = forecast(g, 'riposte');
  expect(spiritLine(g)).toContain('さらに 6');
  expect(support(g,f)?.first).toEqual(['構え 0.54秒','弾くと気力 +22']);
  h.spirit = 30; h.hp = g.stats.hp;
  useSkill(g,0,act({},g));
  for (let i = 0; i < 20 && !g.parry; i++) run(g,1);
  expect(g.parry!.t).toBeCloseTo(0.54, 1);
  const old = h.spirit;
  hurtHero(g, 60, 'cut', h.x + 20, h.y);
  expect(h.spirit).toBeCloseTo(old + 22);
  expect(h.hp).toBeCloseTo(g.stats.hp);
});

test('どの影の体力か。両翼、起こせる死者の数、衣が食べるものを区別する', () => {
  const g = arena();
  g.level = 24;
  wear(g, 'helm', 'head', { unique: 'roll' });
  learn(g, 'warden');
  const f = forecast(g,'warden'), info = support(g,f);
  run(g, 28, i => i ? {} : { skills:1 });
  expect(g.allies.length).toBe(3);
  for (const a of g.allies) {
    expect(info?.first[a.role === 'wing' ? 1 : 0]).toContain(String(Math.round(a.max)));
    expect(info?.first[2]).toContain(String(a.life));
  }
  wear(g, 'helm', 'head', { unique:'crown' });
  expect(support(g,forecast(g,'raise'))?.first.slice(0,2)).toEqual(['一度に4体まで','上限 9体']);
  expect(support(g,forecast(g,'shroud'))?.first[0]).toContain('毎秒');
  wear(g, 'robe','body',{ unique:'pall' });
  expect(skillText(forecast(g,'shroud'))).toContain('骸');
  expect(support(g,forecast(g,'shroud'))?.first[0]).toContain('血の代わりに骸');
});
