import { kill } from '../../src/game/combat';
import { WINGS } from '../../src/world/gen/sites/wing';
import type { Foe } from '../../src/game/types';
import { HUNTS } from '../../src/game/hunts';
// 探索の決まり：倒れる・戻る・主を倒す・弔う・人と話す。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { act, arena, run } from '../helpers/game';
import { bindBoss, buryBoss, choose, deepen, onBossDead, settleNamed, spotShown, talk, usablePortal, useSpot } from '../../src/game/spots';
import { hitFoe } from '../../src/game/combat';
import { makeFoe } from '../../src/game/foe-ai';
import { HORDES } from '../../src/game/hordes';
import { loadGame, saveGame } from '../../src/game/save';
import { addStruct, scrap } from '../../src/game/base';
import { WALLED } from '../../src/world/zone';
import { setSkill } from '../../src/game/learn';
import { buy, purse, wares, forge, temper, change, forgeCost, commission, commissions } from '../../src/game/craft';
import { NOTES, PEOPLE } from '../../src/game/story';
import { LANDS } from '../../src/game/places';
import { BYWAY_LIST, type Trick } from '../../src/world/gen/sites/byway';
import { DEEP_LIST, MID_LIST } from '../../src/world/gen/sites/deep';

const at = (zone: string): Game => { const g = new Game({ seed: 11 }); g.enter('home'); if (zone !== 'home') g.enter(zone); return g; };

test('倒れると、素材だけを倒れた所に落とし、門で起き上がる。経験と装備は失わない', () => {
  const g = at('gallows'); g.bag.iron = 9; g.xp = 20; const w = g.gear.weapon, x = g.hero.x + 60;
  g.hero.x = x; g.heroDown(null); run(g, 260);
  expect(g.zone.id).toBe('home'); expect(g.xp).toBe(20); expect(g.gear.weapon).toBe(w); expect(g.bag.iron + g.store.iron).toBe(4); expect(g.lost!.mats.iron).toBe(9);
  g.enter('gallows'); const d = g.drops.find((q) => q.key === 'lost')!; expect(d.x).toBe(x);
  g.foes = []; g.hero.x = d.x; g.hero.y = d.y; run(g, 1); run(g, 1, { use: true }); expect(g.bag.iron).toBe(9); expect(g.lost).toBeNull();
});

test('本拠地へ戻ると、素材が蔵に入る', () => { const g = at('field'); g.bag.wood = 7; const n = g.store.wood; g.enter('home'); expect(g.bag.wood).toBe(0); expect(g.store.wood).toBe(n + 7); });

test('弔うか宿すかは一度だけで、どちらにも得と失う物がある', () => {
  const mk = (): Game => { const g = at('gallows'), f = makeFoe(g, 'headsman', g.hero.x, g.hero.y, 3, { boss: 'headsman' }); onBossDead(g, f); return g; };
  const a = mk(); buryBoss(a, 'headsman'); expect(a.rites.length).toBe(1); expect(a.taints.length).toBe(0); bindBoss(a, 'headsman'); expect(a.taints.length).toBe(0);
  const b = mk(); bindBoss(b, 'headsman'); expect(b.taints.length).toBe(1); expect(b.rites.length).toBe(0); expect(b.flags['bound:headsman']).toBe(1);
});

test('弔わずに去った主の亡骸は、戻っても残っている', () => {
  const g = at('gallows'); onBossDead(g, makeFoe(g, 'headsman', 2000, 2000, 3, { boss: 'headsman' }));
  g.enter('home'); g.enter('gallows'); expect(g.zone.spots.some((s) => s.kind === 'remains')).toBe(true); expect(g.foes.some((f) => f.boss)).toBe(false);
});

test('仕掛けは区画に入り直しても元の様子のまま', () => {
  const g = at('gallows'); for (const i of [0, 1, 2]) useSpot(g, g.zone.spots.find((s) => s.id === `hang${i}`)!);
  expect(g.flags['gallows/open']).toBe(1); g.enter('home'); g.enter('gallows');
  const m = g.zone.mark('bossgate'); expect(g.zone.free(m.x, m.y)).toBe(true);
});

test('前哨は灯すと門から行け、薬と体力が戻る', () => {
  const g = at('field'), s = g.zone.spots.find((q) => q.kind === 'post')!; g.foes = []; g.hero.hp = 5; g.hero.flasks = 0;
  useSpot(g, s); expect(g.flags['post:field']).toBe(1); expect(g.hero.hp).toBe(g.stats.hp); expect(g.hero.flasks).toBe(g.stats.flask);
});

test('頼まれた品を渡すかどうかで、もらえる物が変わる', () => {
  for (const k of [0, 1]) { const g = at('field'); g.flags['got:ring'] = 1; const t = talk(g, 'widow'); expect(t.choose).toBeDefined(); choose(g, t, k); expect(!!g.flags['learn:keg']).toBe(k === 0); expect(g.bag.dust > 0).toBe(k === 1); expect(talk(g, 'widow').choose).toBeUndefined(); }
});

test('誰に何度話しても、言葉に詰まらない', () => {
  for (const id of Object.keys(PEOPLE)) { const g = at('home'); for (let i = 0; i < 30; i++) { const t = talk(g, id); expect(t.lines.length, id).toBeGreaterThan(0); if (t.choose) choose(g, t, i % t.choose.length); } }
});

test('市の品は残滓で買え、同じ日には同じ物が並び、買った物は消える', () => {
  const g = at('field'); g.bag.dust = 999; const a = wares(g, 'market'), b = wares(g, 'market'); expect(a).toEqual(b);
  const n = g.items.length, p = purse(g); expect(buy(g, a[0])).toBe(true); expect(g.items.length).toBe(n + 1); expect(purse(g)).toBe(p - a[0].cost); expect(wares(g, 'market').some((w) => w.id === a[0].id)).toBe(false);
  g.bag.dust = 0; g.store.dust = 0; expect(buy(g, a[1])).toBe(false);
});

test('鍛冶場では、狙った効果が必ず付き、名のある品も選んで打てる', () => {
  const g = arena(); g.homeZone = g.zone; g.level = 12; g.store = { wood: 0, stone: 0, iron: 9999, dust: 9999 };
  for (let i = 0; i < 12; i++) { const it = forge(g, 'sword', 'fire')!; expect(it.affixes.filter(([k]) => ['fire', 'burn', 'dur', 'dmg'].includes(k)).length).toBeGreaterThanOrEqual(2); }
  const it = forge(g, 'sword', 'steel')!; g.level = 16; const v = it.affixes[0][1]; temper(g, it); expect(it.level).toBe(16); expect(it.affixes[0][1]).toBeGreaterThanOrEqual(v); expect(change(g, it, 0, 'steel')).toBe(true);
  expect(commission(g, 'headsman')).toBeNull(); g.flags['known:headsman'] = 1; expect(commission(g, 'headsman')!.unique).toBe('headsman');
  g.store.iron = 0; expect(forge(g, 'sword', 'fire')).toBeNull(); expect(forgeCost(g).iron).toBeGreaterThan(0);
});

test('技は自由に選び直せる。細工は装備を外すと消え、別の武器に残らない', () => {
  const g = arena(), original = g.gear.weapon!;
  const sword = { ...original, id: 0, virtues: ['reflect'] };
  g.addItem(sword); g.equip(sword);
  setSkill(g, 0, 'smite'); setSkill(g, 0, 'lunge');
  expect(g.skillBar[0]).toEqual({ id: 'lunge' });
  expect(g.flag('v.reflect')).toBe(1);
  g.equip(original); expect(g.flag('v.reflect')).toBe(0);
  g.equip(sword); expect(g.flag('v.reflect')).toBe(1);
  expect(g.store.dust).toBe(6);
  run(g, 1, act());
});

test.each(DEEP_LIST)('$id：奥の階へは、上の主を倒し、途中の階の番を倒すまで下りられない', (d) => {
  const m = MID_LIST.find((q) => q.up === d.up)!, g = at(d.up!), p = g.zone.portals.find((q) => q.to === m.id)!, boss = p.need!.slice('slain:'.length);
  expect(usablePortal(g, p), d.id).not.toBe(''); expect(g.zone.packs.some((q) => q.boss === boss), d.id).toBe(true);
  g.flags[`slain:${boss}`] = 1; expect(usablePortal(g, p), d.id).toBe('');
  g.enter(m.id); const q = g.zone.portals.find((o) => o.to === d.id)!; expect(usablePortal(g, q), m.id).not.toBe('');
  const i = g.zone.packs.findIndex((o) => o.guard === `${m.id}/guard`); g.foes = []; for (const f of g.spawnPack(i)) { f.traits = []; f.state = 'dead'; g.onFoeDead(f); }
  expect(usablePortal(g, q), m.id).toBe(''); g.enter(d.id); expect(g.zone.portals[0].to).toBe(m.id);
});

test('奥の階では、立ち止まっていると傷を負う', () => {
  for (const d of DEEP_LIST) {
    const g = at(d.id), z = g.zone.mark('z'); g.foes = []; g.zone.packs.forEach((_p, i) => { (g.cleared[d.id] ??= {})[i] = g.day; });
    g.hero.x = z.x; g.hero.y = z.y; g.hero.ghost = 0; const hp = g.hero.hp;
    for (let i = 0; i < 900 && g.hero.hp >= hp; i++) { g.foes = []; g.boss = null; g.update(act({}, g)); }
    expect(g.hero.hp, d.id).toBeLessThan(hp);
  }
});

/** 仕掛けを、書いてある通りに解く。 */
const SOLVE: Record<Trick, (g: Game) => void> = {
  pulls: (g) => { for (const i of [0, 1, 2]) press(g, i); },
  lamps: (g) => { for (const i of [0, 1, 2, 3]) press(g, i); },
  graves: (g) => { for (const i of [0, 1, 2, 3]) if (!g.flags[`${g.zone.id}/open`]) press(g, i); },
  wards: (g) => { for (const f of [...g.foes]) if (g.zone.packs[f.pack - 1]?.guard) { f.immune = 0; f.hidden = false; hitFoe(g, f, { dmg: 1e6, type: 'blunt' }, g.hero.x, g.hero.y); } run(g, 3); },
  order: (g) => { for (const i of [...BYWAY_LIST, ...MID_LIST, ...DEEP_LIST].find((b) => b.id === g.zone.id)!.order!) press(g, i); },
  race: (g) => { for (const i of [0, 1, 2]) press(g, i); },
  call: (g) => { press(g, 0); for (let i = 0; i < 60 * 40 && !g.flags[`${g.zone.id}/open`]; i++) { g.foes = []; g.hero.ghost = 1; g.hero.hp = g.stats.hp; g.update(act({}, g)); } },
};
const press = (g: Game, i: number): void => { const s = g.zone.spots.find((q) => q.id === `key${i}`)!; g.hero.x = s.x; g.hero.y = s.y; useSpot(g, s); };

test.each([...BYWAY_LIST, ...MID_LIST, ...DEEP_LIST])('$id：寄り道の仕掛けを解くと奥が開き、入り直しても開いたまま', (b) => {
  const g = at(b.id), shut = g.zone.mark('bossgate'); expect(g.zone.free(shut.x, shut.y)).toBe(false);
  SOLVE[b.trick](g); expect(g.zone.free(shut.x, shut.y)).toBe(true);
  g.enter('home'); g.enter(b.id); const m = g.zone.mark('bossgate'); expect(g.zone.free(m.x, m.y)).toBe(true);
});

test('土地の主の始末をつけると、早送りを見せて緑が戻る', () => {
  const g = at('bridge'), n = g.zone.props.length + g.zone.decor.length, f = makeFoe(g, 'rider', 0, 0, 9, { boss: 'rider' } as never);
  onBossDead(g, f); buryBoss(g, 'rider'); expect(g.asks.some((a) => a.kind === 'lapse')).toBe(true);
  g.enter('home'); g.enter('bridge'); expect(g.zone.props.length + g.zone.decor.length).not.toBe(n);
});

test('深い夜へ進むと主と仕掛けは戻り、身につけた物と本拠地は残る', () => {
  const g = at('gallows'), it = { ...g.gear }; for (const i of [0, 1, 2]) useSpot(g, g.zone.spots.find((s) => s.id === `hang${i}`)!);
  onBossDead(g, makeFoe(g, 'headsman', 0, 0, 5, { boss: 'headsman' } as never)); buryBoss(g, 'headsman'); g.flags['post:field'] = 1; g.level = 20;
  const rites = g.rites.length; deepen(g);
  expect(g.depth).toBe(1); expect(g.flags['slain:headsman']).toBeUndefined(); expect(g.flags['gallows/open']).toBeUndefined();
  expect(g.gear).toEqual(it); expect(g.level).toBe(20); expect(g.rites.length).toBe(rites); expect(g.flags['post:field']).toBe(1);
  g.enter('gallows'); expect(g.foes.some((f) => f.boss === 'headsman') || g.zone.packs.some((p) => p.boss === 'headsman')).toBe(true);
});

test('主の間から一歩出ただけでは主は癒えず、離れ続けると元へ戻る', () => {
  const g = at('gallows'), i = g.zone.packs.findIndex((p) => p.boss); if (!g.foes.some((f) => f.boss)) g.spawnPack(i);
  const f = g.foes.find((q) => q.boss)!; g.foes = [f]; f.state = 'chase'; g.boss = f; f.hp = f.max * 0.4;
  const q = Array.from({ length: 64 }, (_, k) => ({ x: f.homeX + Math.cos(k / 10) * 640, y: f.homeY + Math.sin(k / 10) * 640 })).find((o) => g.zone.passes(o.x, o.y, 5))!, out = (n: number): void => { for (let k = 0; k < n; k++) { f.cds = Object.fromEntries(Object.keys(f.cds).map((c) => [c, 9])); g.hero.x = q.x; g.hero.y = q.y; g.hero.hp = g.stats.hp; g.update(act({}, g)); } };
  out(120); expect(f.hp).toBeLessThan(f.max * 0.5); out(240); expect(f.hp).toBe(f.max);
});

test('深い夜でも、灯した前哨のまわりには敵が戻らず、主の品は鍛冶場で打てる', () => {
  const g = at('home'); g.level = 30; g.flags['known:headsman'] = g.flags['slain:headsman'] = 1; for (const l of ['field', 'marsh', 'high', 'city']) g.flags[`post:${l}`] = 1;
  const n = commissions(g).length; deepen(g); expect(commissions(g).length).toBe(n);
  for (const l of ['field', 'marsh', 'high', 'city']) { g.enter(l, 'post'); expect(g.foes.filter((f) => Math.hypot(f.x - g.hero.x, f.y - g.hero.y) < 240).length, l).toBe(0); }
});
test('同じ主を何度弔っても、力は際限なく増えない', () => {
  const g = at('gallows'); for (let i = 0; i < 20; i++) { delete g.flags['done:headsman']; buryBoss(g, 'headsman'); }
  const first = g.rites[0][1]; expect(g.rites.reduce((a, r) => a + r[1], 0)).toBeLessThan(first * 1.7);
});

test('名のある敵の亡骸は、離れても読み直しても残り、始末をつけると消える', () => {
  const g = at('field'), f = makeFoe(g, 'zombie', g.hero.x + 30, g.hero.y, 3, { rank: 2 }); f.state = 'dead'; g.onFoeDead(f);
  const left = (q: Game): number => q.drops.filter((d) => d.key === 'remains').length;
  expect(left(g)).toBe(1); g.enter('home'); expect(left(g)).toBe(0); g.enter('field'); expect(left(g)).toBe(1);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!; expect(left(q)).toBe(1);
  settleNamed(q, q.drops.find((d) => d.key === 'remains')!.id, true); q.enter('home'); q.enter('field'); expect(left(q)).toBe(0);
});

test('礼拝堂の灯を消した代償は、入り直しても残る', () => {
  const mean = (snuffed: number): number => { const g = at('home'); for (let i = 0; i < snuffed; i++) g.flags[`chapel/snuff${i}`] = 1; g.enter('chapel'); const l = g.foes.filter((f) => !f.boss); return l.reduce((n, f) => n + f.dmgK, 0) / l.length; };
  expect(mean(2) / mean(0)).toBeCloseTo(1.21, 1);
});

test('角度を付けて重ねた柵の一枚を片付けても、残りの当たりは欠けない', () => {
  const g = at('home'), a = addStruct(g, 'palisade', 2378, 1990, 0, 1, 1), z = g.zone, had = [...z.nav.keys()].filter((k) => z.nav[k] === WALLED);
  const b = addStruct(g, 'palisade', a.x + 14, a.y + 8, 0.7, 1, 1); scrap(g, b);
  expect([...z.nav.keys()].filter((k) => z.nav[k] === WALLED)).toEqual(had);
});

test('剣を抜き終えた塚に入り直しても、近づくまで主は眠っている', () => {
  const g = at('swords'); for (const i of [0, 1, 2]) useSpot(g, g.zone.spots.find((s) => s.id === `sword${i}`)!);
  g.enter('home'); g.enter('swords'); run(g, 120); expect(g.foes.some((f) => f.boss)).toBe(true); expect(g.boss).toBeNull();
});

test('渡し終えた頼まれ品は、深い夜でも二つは出ない', () => {
  const g = at('fort'), s = g.zone.spots.find((q) => q.kind === 'keep')!; expect(s).toBeTruthy(); useSpot(g, s); deepen(g); g.enter('fort');
  expect(spotShown(g, g.zone.spots.find((q) => q.id === s.id)!)).toBe(false);
});

test('見張りの言葉に、遊びの側の用語が出ない', () => { for (const h of HORDES) expect(h.hint + h.sign).not.toMatch(/主人公|プレイヤー|敵/); });

test('順のある印は、違えると初めからになる。順は、その場所の書き置きから読み取れる', () => {
  for (const b of [...BYWAY_LIST, ...MID_LIST, ...DEEP_LIST].filter((q) => q.trick === 'order')) {
    const at_ = b.order!.map((i) => NOTES[b.note].text.indexOf(b.marks![i])); expect(at_.every((v, i) => v >= 0 && (!i || v > at_[i - 1])), b.id).toBe(true);
    const g = at(b.id), n = (): number => [0, 1, 2, 3].filter((i) => g.flags[`${b.id}/key${i}`]).length;
    press(g, b.order![0]); expect(n()).toBe(1); press(g, b.order![2]); expect(n(), b.id).toBe(0); expect(g.flags[`${b.id}/open`]).toBeUndefined();
  }
});

test('眠らぬ頼みの相手は一人だけ立ち、敵が溢れていても起き上がって片づく', () => {
  for (const id of ['suitor', 'floater', 'potwatcher', 'knocker']) {
    const h = HUNTS.find((q) => q.id === id)!, g = at(h.land); g.flags[`hunt:${id}`] = 1; g.time = 350; g.hero.ghost = 1e9;
    const m = g.zone.mark(h.at), far = [...g.zone.marks.values()].sort((a, b) => Math.hypot(b.x - m.x, b.y - m.y) - Math.hypot(a.x - m.x, a.y - m.y))[0]; g.hero.x = far.x; g.hero.y = far.y;
    while (g.foes.length < 140) g.foes.push(makeFoe(g, 'zombie', far.x, far.y, 1)); run(g, 62);
    const live = (): Foe[] => g.foes.filter((f) => f.hunt === id && f.state !== 'dead');
    expect(live().length, id).toBe(1); kill(g, live()[0], { dmg: 1, type: 'cut' }, 0); run(g, 150); expect(live().length, id).toBe(1);
    kill(g, live()[0], { dmg: 1, type: 'cut' }, 0); run(g, 150); expect(live().length, id).toBe(0); expect(g.flags[`won:hunt/${id}`], id).toBe(1);
  }
});

test('火をつけ直しても、起きた群れは重ならない', () => {
  const g = at('drywell'); g.foes = []; press(g, 0); const n = g.foes.length; expect(n).toBeGreaterThan(0); delete g.flags['drywell/key0']; press(g, 0); expect(g.foes.length).toBe(n);
});

test('そろえる火は、間に合わなければ消える', () => {
  const b = BYWAY_LIST.find((q) => q.trick === 'race')!, g = at(b.id); press(g, 0); press(g, 1); expect(g.flags[`${b.id}/key0`]).toBe(1);
  for (let i = 0; i < 60 * 41; i++) { g.foes = []; g.hero.hp = g.stats.hp; g.update(act({}, g)); } expect(g.flags[`${b.id}/key0`]).toBeUndefined();
  press(g, 2); expect(g.flags[`${b.id}/open`]).toBeUndefined();
});

test('主のいる場所には、結末の大聖堂を除いて奥の階がある', () => {
  const up = new Set(DEEP_LIST.map((d) => d.up)); for (const l of LANDS) for (const s of l.sites) if (s !== 'cathedral') expect(up.has(s), s).toBe(true);
});

test('夜の頼まれ事は、引き受けた相手だけが夜に立ち、倒して知らせると礼があり、二度は出ない', () => {
  for (const h of HUNTS) {
    const g = at(h.land), stand = (): Foe | undefined => { g.hero.ghost = 1; for (let i = 0; i < 61; i++) g.update(act({}, g)); return g.foes.find((f) => f.hunt === h.id); };
    expect(g.zone.marks.has(h.at), h.id).toBe(true); expect(g.zone.marks.get(h.at)).toBeDefined();
    g.time = 350; expect(stand(), h.id).toBeUndefined();
    for (let i = 0; i < 12 && !g.flags[`hunt:${h.id}`]; i++) { for (const q of HUNTS) if (g.flags[`hunt:${q.id}`]) g.flags[`won:hunt/${q.id}`] = 1; talk(g, h.by); }
    expect(g.flags[`hunt:${h.id}`], h.id).toBe(1);
    g.time = 100; expect(stand(), h.id).toBeUndefined(); g.time = 350;
    const m = g.zone.mark(h.at), far = [...g.zone.marks.values()].sort((a, b) => Math.hypot(b.x - m.x, b.y - m.y) - Math.hypot(a.x - m.x, a.y - m.y))[0]; g.hero.x = far.x; g.hero.y = far.y;
    const f = stand()!; expect(f.name).toBe(h.name); f.traits = []; f.state = 'dead'; g.onFoeDead(f); g.foes = [];
    expect(g.flags[`won:hunt/${h.id}`]).toBe(1); for (let i = 0; i < 12 && !g.flags[`said:paid-${h.id}`]; i++) talk(g, h.by); expect(g.flags[`said:paid-${h.id}`], h.id).toBe(1);
    expect(stand(), h.id).toBeUndefined();
  }
});

test('主を支える者を先に倒すと、主は初めから弱っていて、離れて癒えてもそこまで', () => {
  for (const id of Object.keys(WINGS)) {
    const g = at(id), i = g.zone.packs.findIndex((p) => p.guard === `${id}/wing`), j = g.zone.packs.findIndex((p) => p.boss); expect(i, id).toBeGreaterThan(-1);
    g.foes = []; const boss = g.spawnPack(j).find((f) => f.boss)!; expect(boss.hp).toBe(boss.max);
    for (const f of g.spawnPack(i)) { f.traits = []; f.state = 'dead'; g.onFoeDead(f); }
    expect(boss.hp, id).toBeCloseTo(boss.max * 0.85); boss.hp = 1; g.bossReset(boss); expect(boss.hp).toBeCloseTo(boss.max * 0.85);
  }
});

test('倒した番は、日が経っても戻らない', () => {
  for (const id of ['gallows', 'gallowsmid', 'shutvillage']) {
    const g = at(id), won = g.zone.packs.flatMap((p, i) => (p.guard?.startsWith(`${id}/`) ? [i] : [])); expect(won.length, id).toBeGreaterThan(0);
    for (const i of won) for (const f of g.foes.filter((q) => q.pack === i + 1)) { f.traits = []; f.state = 'dead'; g.onFoeDead(f); }
    g.day += 30; g.enter('home'); g.enter(id); for (const i of won) expect(g.foes.some((f) => f.pack === i + 1), id).toBe(false);
  }
});
