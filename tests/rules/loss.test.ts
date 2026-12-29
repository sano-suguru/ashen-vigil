// 得た物を失わないこと、大群の終わり方、前哨と門の決まり。どれも、一度壊れていた所。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { saveGame, loadGame } from '../../src/game/save';
import { makeItem } from '../../src/game/gear';
import { LANDS } from '../../src/game/places';
import { startHorde, updateHorde } from '../../src/game/hordes';
import { useSpot, choose, talk, affordable } from '../../src/game/spots';
import { hitFoe, kill } from '../../src/game/combat';
import { makeFoe } from '../../src/game/foe-ai';
import { strike, circle } from '../../src/game/combat';
import { setSkill } from '../../src/game/learn';
import { affects } from '../../src/game/accessories';
import { SKILLS } from '../../src/game/skills';
import { act, arena, foe, run, learn } from '../helpers/game';

const home = (): Game => { const g = new Game({ seed: 3 }); g.enter('home'); return g; };

test('拾う前の固有装備とその個体の細工は、保存しても、区画を出ても失わない', () => {
  for (const how of ['save', 'leave'] as const) {
    let g = home(); g.enter('field'); const it = makeItem(g.rng, { level: 5, unique: 'charnel' });
    g.dropItem(g.hero.x + 300, g.hero.y, it); expect(it.virtues).toHaveLength(1);
    if (how === 'save') g = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!; else g.enter('home');
    expect(g.items.some((q) => q.unique === 'charnel')).toBe(true); expect(g.items.find(q => q.unique === 'charnel')!.virtues).toEqual(it.virtues);
  }
});
test('離れる時に回収した装備は、着いた先で個体ごとに一度だけ知らせる', () => {
  const g = home();
  const left = [makeItem(g.rng, { level: 7, unique: 'murder' }), makeItem(g.rng, { level: 5, base: 'bow', rank: 2 })];
  for (const it of left) g.dropItem(g.hero.x + 300, g.hero.y, it);
  g.dropMat(g.hero.x + 200, g.hero.y, 'iron', 2);
  g.takeFx(); g.enter('field'); g.enter('home');
  const log = g.takeFx().filter(e => e.k === 'carried' || e.k === 'takeitem');
  expect(log.map(e => e.k)).toEqual(['carried', 'carried']);
  expect(log.map(e => g.items.find(it => it.id === e.id))).toEqual(left);
  expect(new Set(log.map(e => e.id)).size).toBe(2);
});
test('倒れている間に大群が終わっても、報いは残る', () => {
  const g = home(); g.dropItem(g.hero.x + 90, g.hero.y, makeItem(g.rng, { level: 5 })); g.hero.dead = 0.01; g.revive();
  expect(g.drops.length).toBe(1);
});
test('大群は、出てくる途中の者と起き上がる者がいる間は終わらない', () => {
  const g = home(); g.schedule(0); const h = (g.horde = startHorde(g, g.plan!)); h.left = Array(12).fill('zombie'); h.bout = h.bouts.length - 1; h.wave = 2; h.led = true; h.spawnT = 0;
  updateHorde(g, 1 / 60); expect(g.horde).toBe(h); expect(h.coming + g.foes.length).toBe(12);
  const q = home(); q.schedule(0); const w = (q.horde = startHorde(q, q.plan!)); w.bout = w.bouts.length - 1; w.wave = 3; w.left = [];
  const f = makeFoe(q, 'zombie', q.hero.x + 40, q.hero.y, 1, { horde: true }); f.traits = ['unquiet']; q.foes.push(f); kill(q, f, { dmg: 1, type: 'cut' }, 0);
  updateHorde(q, 1 / 60); expect(q.horde).toBe(w); run(q, 60 * 2); expect(q.foes.some((e) => e.horde && e.state !== 'dead')).toBe(true);
});
test('大群の間は、門からも離れられない', () => {
  const g = home(); g.schedule(0); g.beginHorde(); g.asks.length = 0; useSpot(g, g.zone.spots.find((s) => s.kind === 'gate')!); expect(g.asks.length).toBe(0);
});
test('本拠地で得た素材は、そのまま蔵に入る', () => { const g = home(); g.gain('wood', 5); expect(g.store.wood).toBeGreaterThanOrEqual(5); expect(g.bag.wood).toBe(0); });
test('落とされた前哨には敵が居座り、倒すまで灯せない', () => {
  for (const id of ['field', 'gallows', 'fort']) {
    const g = home(); g.flags[`post:${id}`] = 2; g.cleared[id] = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i, g.day])); g.enter(id);
    const i = g.zone.packs.findIndex((p) => p.guard === `post:${id}`); expect(i, id).toBeGreaterThanOrEqual(0); expect(g.foes.some((f) => f.pack === i + 1), id).toBe(true);
  }
});
test('足りない残滓では、通行料を払えない', () => {
  const g = home(); g.bag.dust = 0; g.store.dust = 3; const s = talk(g, 'tollboy');
  expect(affordable(g, s.choose![0].give)).toBe(false); choose(g, s, 0); expect(g.flags['q:toll']).toBeUndefined(); expect(g.store.dust).toBe(3);
  g.store.dust = 9; choose(g, s, 0); expect(g.flags['q:toll']).toBe(1); expect(g.store.dust).toBe(3);
});
test('効果の書いてある能力と穢れは、どれも傷か守りを変える', () => {
  const hit = (set: (g: Game, f: ReturnType<typeof foe>) => void, d = 40): number => { const g = arena({}), f = foe(g, 'zombie', d, 0, { still: true, hp: 1e6 }); f.state = 'chase'; set(g, f); let n = 0; for (let i = 0; i < 400; i++) { if (f.state !== 'stagger' && f.cds.held) f.state = 'stagger'; const a = f.hp; hitFoe(g, f, { dmg: 20, type: 'cut' }, g.hero.x, g.hero.y); n += a - f.hp; } return n / 400; };
  const held = (f: ReturnType<typeof foe>): void => { f.cds.held = 1; };
  expect(hit((g, f) => { held(f); g.statFlags.stagcrit = 1; })).toBeGreaterThan(hit((_g, f) => held(f)) * 1.05);
  expect(hit((g) => { g.statFlags.fardmg = 1; }, 380)).toBeGreaterThan(hit(() => undefined, 380) * 1.15);
  expect(hit((g, f) => { f.oil = 9; g.statFlags.oildmg = 1; })).toBeGreaterThan(hit((_g, f) => { f.oil = 9; }) * 1.15);
  const g = arena({}); g.refresh(); const a = g.stats.armor + 0; g.gear.body = { ...makeItem(g.rng, { level: 5, kind: 'body' }) }; g.refresh(); const b = g.stats.armor; g.gear.body.taint = 'weight'; g.refresh(); expect(b).toBeGreaterThan(a); expect(g.stats.armor).toBeCloseTo(b * 1.6, 1);
});
test('杭の床は空の者に、油火は霊に当たらない', () => {
  const g = arena({}), c = foe(g, 'crow', 40, 0, { still: true }), w = foe(g, 'wraith', 40, 30, { still: true }); run(g, 1); c.z = 26;
  expect(strike(g, circle(c.x, c.y, 60), { dmg: 5, type: 'pierce', ground: true }, { los: false })).not.toContain(c);
  expect(strike(g, circle(c.x, c.y, 60), { dmg: 5, type: 'fire', solid: true }, { los: false })).not.toContain(w);
});
test('切り替えの技は、欄から外すと切れる', () => {
  const g = arena({}); g.level = 25; learn(g, 'shroud', 1); g.toggle('shroud', { r: 10, hit: { dmg: 1, type: 'taint' }, hp: 0.02 }); setSkill(g, 1, null); expect(g.toggles.shroud).toBeUndefined();
});
test('効きようのない細工を技に表示しない', () => {
  for (const [m, list] of [['setpiece', ['orbit', 'raise', 'warden', 'smoke', 'riposte', 'vault', 'leap', 'warcry']], ['fan', ['oil', 'torch', 'firewalk', 'rain']], ['radius', ['raise', 'warden']], ['hound', ['rain']], ['cross', ['firewalk']], ['echo', ['lunge', 'tremor', 'shroud', 'raise']]] as const)
    for (const s of list) expect(affects(SKILLS[s], m), m + ' ' + s).toBe(false);
});

test('別の世界を作っても、持ち物の番号は重ならない', () => {
  const g = home(); for (let i = 0; i < 5; i++) g.addItem(makeItem(g.rng, { level: 3 }));
  new Game({ seed: 3 }); for (let i = 0; i < 5; i++) g.addItem(makeItem(g.rng, { level: 3 }));
  const h = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!; h.addItem(makeItem(h.rng, { level: 3 }));
  expect(new Set(h.items.map((i) => i.id)).size).toBe(h.items.length);
});
test('最後の主の後の大群では、道の知らせは出ない', () => {
  const g = home(); for (const l of LANDS) { g.flags[`slain:${l.lord}`] = 1; g.flags[`land:${l.id}`] = 1; }
  expect(g.nextLand()).toBeNull(); g.flags['land:marsh'] = 0; expect(g.nextLand()?.id).toBe('marsh');
});
test('回し直した仕掛けの波は、経験も物も持たない', () => {
  const g = home(); g.enter('singinghole'); const s = g.zone.spots.find((q) => q.id === 'pitch')!;
  const once = (): boolean[] => { g.foes = []; g.mechState = {}; g.hero.x = s.x; g.hero.y = s.y; useSpot(g, s); for (let i = 0; i < 60; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); } return g.foes.map((f) => !!f.noLoot); };
  const a = once(), b = once(); expect(a.length).toBeGreaterThan(0); expect(a.some(Boolean)).toBe(false); expect(b).toHaveLength(a.length); expect(b.every(Boolean)).toBe(true);
});

test('歌の洞で挑戦を中断すると、古い波の予兆も打撃も消える。再開した波は鳴る',()=>{
  const g=home();
  g.enter('singinghole');
  const p=g.zone.spots.find(q=>q.id==='pitch')!,h=g.hero;
  h.x=p.x;h.y=p.y;
  useSpot(g,p);
  run(g,54);
  const waves=g.tells.filter(t=>t.omen==='water' && t.active);
  expect(waves.length).toBeGreaterThanOrEqual(2);
  g.mechState={};g.foes=[];g.takeFx();
  run(g,1);
  expect(g.tells.some(t=>waves.includes(t))).toBe(false);
  useSpot(g,p);run(g,58);
  expect(g.takeFx().some(q=>q.k==='ring')).toBe(false);
  expect(g.tells.some(t=>t.omen==='water')).toBe(true);
  run(g,18);
  expect(g.takeFx().some(q=>q.k==='ring')).toBe(true);
});
