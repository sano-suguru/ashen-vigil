// 本拠地と大群（設計書「拠点と大群」）。
import { FOES } from '../../src/game/foes';
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { useSpot } from '../../src/game/spots';
import { HORDES, planHorde } from '../../src/game/hordes';
import { addStruct, build, cannotBuild, onTop, repairAll, scrap } from '../../src/game/base';
import { BUILDS, BUILD_KINDS } from '../../src/game/builds';
import { defenseClock, goal } from '../../src/game/goals';
import { DAY_LEN, DUSK, HORDE_AT, MIDNIGHT, RECALL_TIME } from '../../src/game/clock';
import { makeFoe } from '../../src/game/foe-ai';
import { act, run } from '../helpers/game';
import type { BuildKind } from '../../src/game/types';

const C = 2048;
function home(seed = 3): Game { const g = new Game({ seed }); g.enter('home'); g.store = { wood: 999, stone: 999, iron: 999, dust: 999 }; return g; }
const place = (g: Game, k: BuildKind, x: number, y: number, rot = 0): void => { expect(cannotBuild(g, k, x, y, rot), k).toBe(''); build(g, k, x, y, rot); };
/** 大群の夜を始める。 */
function begin(g: Game, kind = 'herd'): void { g.schedule(0); g.plan!.kind = kind; g.time = HORDE_AT - 0.01; run(g, 2); expect(g.horde).not.toBeNull(); }
/** いまの寄せの者を、すべて倒したことにする。 */
const clearBout = (g: Game): void => { g.horde!.left = []; g.horde!.coming = 0; g.foes = []; run(g, 2); };
/** 最後の寄せまで退ける。 */
const beat = (g: Game): void => { for (let i = 0; i < 9 && g.horde; i++) { if (g.horde.lull > 0) { g.horde.lull = 0.01; run(g, 2); } clearBout(g); } };

test('最初の大群は三日目に来て、前の日には兆しが分かる', () => {
  const g = home(); g.time = DAY_LEN - 0.01; run(g, 2);
  expect(g.day).toBe(2); expect(g.plan!.day).toBe(3); expect(HORDES.some((h) => h.id === g.plan!.kind && h.sign)).toBe(true);
});

test('建てる物は、どれも灯のまわりに置ける。杭と油火だけは踏み越えて歩ける', () => {
  for (const k of BUILD_KINDS) {
    const g = home(), L = g.zone.mark('lamp'); g.hero.x = L.x + 500; g.hero.y = L.y;
    const at = Array.from({ length: 60 }, (_, i) => ({ x: L.x + Math.cos(i * 2.4) * (70 + i * 4), y: L.y + Math.sin(i * 2.4) * (70 + i * 4) })).find((p) => !cannotBuild(g, k, p.x, p.y, 0));
    expect(at, k).toBeDefined(); expect(g.zone.free(at!.x, at!.y), k).toBe(true);
    place(g, k, at!.x, at!.y);
    if (!BUILDS[k].walls && !['smithy', 'tower', 'herbs'].includes(k)) expect(g.zone.free(at!.x, at!.y), k).toBe(k === 'spikes' || k === 'firepot');
    const b = g.structs[0]; scrap(g, b); expect(g.zone.free(at!.x, at!.y), k).toBe(true);
  }
});

test('置いた直後の物に重ねて指しても失敗に見せないが、素材が足りない時と、隣が空いている時は理由を隠さない', () => {
  const g = home(), x = C + 420, y = C + 60; place(g, 'wall', x, y, 1.57); place(g, 'wall', x, y + 34, 1.57);
  expect(cannotBuild(g, 'wall', x, y, 1.57)).not.toBe(''); expect(onTop(g, 'wall', x, y)).toBe(true);
  expect(onTop(g, 'wall', x, y + 34)).toBe(true); expect(onTop(g, 'wall', x, y + 68)).toBe(false);
  g.store.stone = 0; expect(onTop(g, 'wall', x, y)).toBe(false); expect(cannotBuild(g, 'wall', x, y, 1.57)).toBe('素材が足りない');
});

test.each([['herd', 10], ['crows', 18], ['dogs', 28]] as const)('罠を揃えても、主人公が見ているだけでは守れない：%s Lv%i', (kind, level) => {
  const g = home(); g.level = level; if (level > 10) for (const f of ['slain:rider', 'land:marsh', 'land:high', 'land:city']) g.flags[f] = 1; // 大群の強さは、進んだ土地で決まる
  const L = g.zone.mark('lamp');
  const all: [BuildKind, number][] = [['spikes', 12], ['ballista', 6], ['firepot', 9], ['holylamp', 4]];
  for (const [k, n] of all) for (let i = 0, put = 0; put < n && i < 200; i++) { const a = i * 2.4, d = 90 + i * 2.2, x = L.x + Math.cos(a) * d, y = L.y + Math.sin(a) * d; if (!cannotBuild(g, k, x, y, 0)) { build(g, k, x, y, 0); put++; } }
  expect(g.structs.length).toBe(31); begin(g, kind);
  for (let i = 0; i < 60 * 320 && g.horde; i += 60) run(g, 60);
  expect(g.horde).toBeNull(); expect(g.tally.hordes).toBe(0);
});

test('退けると報酬と能力が増え、次は同じ性格では来ない', () => {
  const g = home(); begin(g);
  const pts = g.points, kind = g.plan!.kind; beat(g);
  expect(g.horde).toBeNull(); expect(g.points).toBeGreaterThan(pts); expect(g.drops.filter((d) => d.item).length).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < 20; i++) expect(planHorde(g, 9).kind).not.toBe(kind);
});

test('寄せの間は静まり、その間だけ直して置ける。灯に触れると次を早められ、道が変わる', () => {
  const g = home(); g.level = 12; g.flags['slain:rider'] = g.flags['land:marsh'] = 1; place(g, 'palisade', C + 420, C + 60, 1.57); begin(g, 'breakers');
  const hd = g.horde!, road = hd.roads[0], w = g.structs[0]; expect(hd.bouts.length).toBe(3); w.hp = 1;
  expect(cannotBuild(g, 'spikes', C + 300, C + 200, 0)).not.toBe(''); repairAll(g); expect(w.hp).toBe(1);
  hd.hp = hd.max * 0.5; clearBout(g); expect(hd.lull).toBeGreaterThan(20); expect(hd.hp).toBeGreaterThan(hd.max * 0.5);
  place(g, 'spikes', C + 300, C + 200); repairAll(g); expect(w.hp).toBe(w.max); expect(g.foes.length).toBe(0);
  useSpot(g, g.zone.spots.find((s) => s.kind === 'rest')!); run(g, 130); expect(hd.bout).toBe(1); expect(hd.roads[0]).not.toBe(road); expect(g.foes.length + hd.coming).toBeGreaterThan(0);
  beat(g); expect(g.horde).toBeNull(); expect(g.tally.hordes).toBe(1);
});

test('敗れると置いた物は壊れて報酬はないが、進み具合は失わず、直して再び挑める', () => {
  const g = home(); place(g, 'palisade', C + 420, C + 60, 1.57); place(g, 'smithy', C + 330, C - 60); begin(g);
  g.level = 4; g.gear.weapon!.virtues = ['retort', 'reflect']; g.horde!.hp = 0; run(g, 1);
  expect(g.horde).toBeNull(); expect(g.structs.some((b) => b.hp < b.max)).toBe(true); expect(g.level).toBe(4); expect(g.gear.weapon!.virtues).toEqual(['retort', 'reflect']); expect(g.drops.length).toBe(0);
  repairAll(g); expect(g.structs.every((b) => b.hp === b.max)).toBe(true); expect(g.plan!.day).toBeGreaterThan(g.day);
});

test('大群の間に倒れても門で起き上がり、灯が弱る', () => {
  const g = home(); begin(g); const hp = g.horde!.hp;
  g.hero.hp = 1; g.hero.ghost = 0; g.heroDown(null); run(g, 220);
  expect(g.hero.dead).toBeLessThanOrEqual(0); expect(g.zone.id).toBe('home'); expect(g.horde).not.toBeNull(); expect(g.horde!.hp).toBeLessThan(hp);
});

test('本拠地にいなければ、置いた物が傷むだけで済む', () => {
  const g = home(); place(g, 'palisade', C + 420, C + 60, 1.57); g.schedule(0);
  g.enter('field'); g.time = MIDNIGHT - 0.01; run(g, 2);
  expect(g.horde).toBeNull(); expect(g.structs[0].hp).toBeLessThan(g.structs[0].max); expect(g.plan!.day).toBeGreaterThan(g.day);
});

describe('大群の予告と帰還', () => {
  function away(at: number) {
    const g = home();
    g.schedule(0); g.enter('field'); g.foes = [];
    g.hero.lastHitT = 5; g.time = at;
    return g;
  }
  test('今夜の襲来と留守の期限を区別し、帰還に使うキーを案内する', () => {
    const g = away(DUSK - 50);
    expect(defenseClock(g)).toBe('今夜、大群');
    g.time = DUSK;
    expect(defenseClock(g)).toBe('襲来まで55秒');
    expect(goal(g,'B')).toContain('B');
    g.time = HORDE_AT;
    expect(defenseClock(g)).toBe('帰還期限 55秒');
    g.boss = makeFoe(g,'headsman',g.hero.x+80,g.hero.y,3);
    expect(goal(g,'B')).toContain('主と戦う間');
    g.startRecall();
    expect(g.recall).toBe(0);
    g.boss = null;
    g.startRecall(); run(g, 10);
    expect(goal(g,'B')).toContain('動かず');
    run(g, 3, {mx:1});
    expect(g.recall).toBe(0);
    expect(g.takeFx().some(e => e.k === 'recallstop')).toBe(true);
    g.startRecall(); g.hero.lastHitT=0; run(g, 1);
    expect(g.recall).toBe(0);
    expect(g.notes.at(-1)?.text).toContain('打たれ');
  });
  test('帰還が間に合えば防衛が始まり、一拍遅れれば留守で決着する', () => {
    for (const ticks of [-1,0,1]) {
      const g = away(MIDNIGHT - RECALL_TIME - ticks/60);
      expect(goal(g,'B').includes('間に合わない')).toBe(ticks<=0);
      g.startRecall();
      run(g, 131);
      expect(g.zone.id).toBe('field');
      run(g, 1);
      expect(g.zone.id).toBe('home');
      run(g, 1);
      expect(!!g.horde).toBe(ticks>0);
      if (ticks>0) {
        expect(defenseClock(g)).toBe('');
        expect(goal(g)).toBe('灯を守れ');
      } else {
        expect(g.plan!.day).toBeGreaterThan(g.day);
        expect(defenseClock(g)).toContain('日');
        expect(g.notes.some(n=>n.text.includes('あなたのいない'))).toBe(true);
      }
    }
  });
});

describe('守り方と、それが効かない相手', () => {
  /** 東の道を壁で完全に塞ぎ、kind の一波を流して、灯まで来た数を見る。 */
  function reached(kind: string): number {
    const g = home(), L = g.zone.mark('lamp');
    // 灯を囲む石壁の輪。
    const r = 150, n = 32;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; addStruct(g, 'wall', L.x + Math.cos(a) * r, L.y + Math.sin(a) * r, a + 1.5708, 1); }
    begin(g); g.horde!.left = []; g.horde!.spawnT = 1e9; g.foes = [];
    g.hero.ghost = 1e9; g.hero.x = C; g.hero.y = C + 600;
    let hits = 0;
    for (let i = 0; i < 6; i++) { const p = g.zone.near(L.x + 330, L.y - 60 + i * 24, 6); const f = makeFoe(g, kind, p.x, p.y, 1); g.foes.push(f); f.horde = true; f.state = 'chase'; f.leash = 1e9; }
    for (let i = 0; i < 60 * 12; i++) { g.horde!.hp = g.horde!.max; g.update(act({}, g)); for (const f of g.foes) if (Math.hypot(f.x - L.x, f.y - L.y) < r - 26) hits++; }
    return hits;
  }
  test('石壁は屍者を足止めするが、犬は跳び越え、死霊はすり抜ける', () => {
    expect(reached('zombie')).toBe(0);
    expect(reached('dog')).toBeGreaterThan(0);
    expect(reached('wraith')).toBeGreaterThan(0);
  });
});

test('置いた物は片付けられ、素材が戻る', () => {
  const g = home(), w = g.store.wood; place(g, 'palisade', C + 420, C + 60, 1.57);
  expect(g.store.wood).toBeLessThan(w); scrap(g, g.structs[0]); expect(g.structs.length).toBe(0); expect(g.store.wood).toBeGreaterThan(w - 6);
});

test('主人公は置いた壁を通れず、門は通れる', () => {
  for (const [kind, ok] of [['palisade', false], ['wall', false], ['gate', true]] as const) {
    const g = home(), L = g.zone.mark('lamp'); g.hero.x = L.x - 70; g.hero.y = L.y;
    for (let i = -4; i <= 4; i++) addStruct(g, kind, L.x - 120, L.y + i * 30, 1.5708, 1);
    run(g, 100, { mx: -1 }); run(g, 40, { mx: -1, attack: true }); expect(g.hero.x < L.x - 140, kind).toBe(ok);
  }
});

test('灯が尽きたら、最後の一人が倒れても静まっていても、その場で敗れる', () => {
  for (const lull of [0, 20]) { const g = home(); begin(g); const h = g.horde!; h.left = []; h.coming = 0; g.foes = []; h.lull = lull; h.hp = -5; run(g, 1); expect(g.horde).toBeNull(); expect(g.tally.hordes).toBe(0); }
});
test('縄の輪に一つ掛かっても、見てから離れれば続きは抜けられる', () => {
  for (const phase of [0, 1]) {
    const g = home(); g.level = 6; const f = makeFoe(g, 'ropewife', C, C + 500, 6, { boss: 'ropewife' }); f.phase = phase; g.hero.x = C + 100; g.hero.y = C + 500;
    const it = FOES.ropewife.moves.find((m) => m.id === 'nooses')!.run(g, f) as Generator<number>;
    let hits = 0, last = 0, wait = 0, tells = 0;
    for (let i = 0; i < 60 * 14; i++) {
      if (wait < 1e8 && (wait -= 1 / 60) <= 0) { const n = it.next(); wait = n.done ? 1e9 : n.value; tells++; }
      g.foes = []; g.hero.hp = 9999; const w = g.tells.filter((t) => t.t > 0.3).at(-1), a = w ? Math.atan2(g.hero.y - w.y, g.hero.x - w.x) : 0; // 0.3 秒で気づいて、輪の中心から離れる
      g.update(act(hits && w ? { mx: Math.cos(a), my: Math.sin(a), dodge: i % 2 === 0 } : {}, g));
      const r = g.hero.statuses.root; if (r > last) hits++; last = r;
    }
    expect(tells).toBeGreaterThan(4); expect(hits, `${phase}`).toBeGreaterThan(0); expect(hits, `${phase}`).toBeLessThanOrEqual(2);
  }
});
