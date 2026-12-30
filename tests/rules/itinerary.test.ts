import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { blockedStair, itinerary, stopsFor } from '../../src/game/itinerary';
import { goal } from '../../src/game/goals';
import { deepen, usablePortal } from '../../src/game/spots';
import { loadGame, saveGame } from '../../src/game/save';
import { against, fromStop, opponents } from '../../src/ui/opponents';
import { affinity } from '../../src/game/matchup';
import { basicType } from '../../src/game/gear';
import { forge } from '../../src/game/craft';
import { Trail } from '../../src/ui/trail';
import { DUSK } from '../../src/game/clock';

function night() {
  const g = new Game({ seed: 42, origin: 'hunter' });
  Object.assign(g.flags, { 'end:keep': 1, 'land:marsh': 1, 'land:high': 1,
    'post:high': 1, 'post:tower': 1, 'slain:fallenstar': 1, 'slain:stargazer': 1 });
  for (const zone of ['field','high','tower','towermid','towerdeep']) g.flags['seen:' + zone] = 1;
  g.wish = { id: 'salvo', pair: 'bank', family: 'bow' };
  Object.assign(g.tracks, { kiln: 'high', archer: 'field', fallenstar: 'towerdeep', stargazer: 'tower' });
  deepen(g);
  return g;
}

test('選んだ細工の一方を残す主と他方の土地が重なる。記録のない相手や未踏の道を教えない', () => {
  const g = night(), w = g.wish!;
  const options = stopsFor(g, w);
  expect(options[0]).toEqual({ key:'fallenstar', zone:'towerdeep', kind:'lord', find:['salvo'], local:'bank' });
  expect(options.map(s => s.key).sort()).toEqual(['archer','fallenstar','field','high','kiln']);
  expect(stopsFor(g, { id: 'salvo' }).map(s => s.key)).not.toContain('kiln');
  expect(stopsFor(g, { id: 'double' })).toEqual([]);
  delete g.flags['seen:towermid'];
  expect(itinerary(g, 'towerdeep')).toEqual({ walk: [], via: [] });
  delete g.flags['seen:towerdeep'];
  expect(stopsFor(g, w).map(s => s.key)).not.toContain('fallenstar');
  expect(itinerary(g, 'towerdeep').walk).toEqual([]);
});

test('地図の行き先から武器を比べられるのは相性を覚えた相手だけ。鍛冶で選んだ細工が通常攻撃に反映される', () => {
  const g = night(), stops = stopsFor(g, g.wish!);
  const lord = stops.find(s => s.key === 'fallenstar')!;
  expect(fromStop(g, lord)).toBe('');
  expect(fromStop(g, stops.find(s => s.kind === 'land'))).toBe('');
  const mob = stops.find(s => s.key === 'archer')!;
  expect(fromStop(g, mob)).toBe('track:archer');
  expect(fromStop(g, { ...mob, kind:'hunt' })).toBe('');
  g.tracks.archer = 'high';
  expect(fromStop(g, mob)).toBe('');
  g.flags['faced:fallenstar'] = 1;
  const id = fromStop(g, lord);
  expect(id).toBe('track:fallenstar');
  const foe = against(opponents(g), id)!;
  expect(foe.kind).toBe(lord.key);
  g.store.iron = g.store.dust = 1000;
  expect(affinity(foe, basicType({ base:'rite', virtues:[] }))).toBeCloseTo(-0.4);
  const staff = forge(g, 'rite', 'taint', 3, 'blight')!;
  expect(affinity(foe, basicType(staff))).toBeCloseTo(0.25);
  delete g.flags['faced:fallenstar'];
  expect(against(opponents(g), id)?.kind).not.toBe(lord.key);
});

test('夜明けに他所の前哨を失ったら近道を替え、階段に着く前にも覚えている相手だけを知らせる', () => {
  const g = night(), t = new Trail();
  t.set(g, stopsFor(g, g.wish!)[0]); t.update(g);
  const road = ['tower', 'towermid', 'towerdeep'];
  expect(t.route).toEqual({ walk: ['home','high',...road], via: road });
  expect(t.heading(g)).toContain('門から星見の塔');
  expect(blockedStair(g, road)).toEqual({ zone:'tower', keeper:'stargazer' });
  g.flags['post:tower'] = 2; g.day++;
  t.update(g);
  expect(t.route?.via).toEqual(['high',...road]);
  expect(t.heading(g)).toContain('門から高地');
  delete g.tracks.stargazer;
  expect(blockedStair(g, road)?.keeper).toBeUndefined();
  g.enter('tower'); t.update(g);
  const stair = g.zone.portals.find(p => p.to === 'towermid')!;
  expect(t.step).toBe(stair);
  expect(usablePortal(g, stair)).toBe('この場所の主を倒すと開く');
  g.tracks.stargazer = 'tower';
  expect(usablePortal(g, stair)).toContain('星読み');
  g.flags['slain:stargazer'] = 1;
  expect(t.heading(g)).toBe('◇ 書庫の下へ');
  expect(blockedStair(g, road)).toBeUndefined();
  g.enter('towermid'); t.update(g);
  expect(t.heading(g)).toContain('落ちた星の穴へ');
  g.enter('towerdeep'); t.update(g);
  expect(t.step).toBeUndefined();
  expect(t.heading(g)).toContain('落ちて来た光');
  g.flags['slain:fallenstar'] = 1; t.update(g);
  expect(t.stop).toBeUndefined();
  expect(stopsFor(g, g.wish!).map(s => s.key)).not.toContain('fallenstar');
});

test('探す品はロードしても残り、目印を替えるか新しい土地で同じ相手を倒すと以前の道案内が切れる', () => {
  const g = night(), t = new Trail();
  t.set(g, stopsFor(g, g.wish!).find(s => s.key === 'archer')); t.update(g);
  expect(t.stop).toBeDefined();
  g.tracks.archer = 'high';
  t.update(g);
  expect(t.stop).toBeUndefined();
  t.set(g, stopsFor(g, g.wish!)[0]); t.update(g);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(q.wish).toEqual(g.wish);
  expect(stopsFor(q, q.wish!)).toEqual(stopsFor(g, g.wish!));
  g.wish = { id: 'bank' }; t.update(g);
  expect(t.stop).toBeUndefined();
  g.flags['hunt:nolantern'] = 1;
  g.wish = { id: 'double' };
  const job = stopsFor(g, g.wish)[0];
  expect(job).toMatchObject({kind:'hunt',key:'nolantern'});
  t.set(g, job); t.update(g);
  g.flags['won:hunt/nolantern'] = 1; t.update(g);
  expect(t.stop).toBeUndefined();
  expect(stopsFor(g, g.wish)).toEqual([]);
});

test('深い夜の行き先は自由。帰還の期限と棺の選択を隠さない', () => {
  const g = night();
  expect(goal(g)).toContain('探す品');
  g.enter('tower');
  expect(goal(g)).toBe('星見の塔の主を倒す');
  expect(goal(g, '', '◇ 書庫の下へ')).toBe('◇ 書庫の下へ');
  g.flags['slain:firstkeeper'] = 1;
  expect(goal(g)).toContain('門へ戻り');
  g.plan!.day = g.day; g.time = DUSK;
  expect(goal(g, 'R', '◇ 書庫の下へ')).toContain('R で帰還');
  g.enter('home'); g.plan = null;
  expect(goal(g)).toBe('門で棺を覗く');
});
