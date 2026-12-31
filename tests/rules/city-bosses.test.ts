// 聖都の主と、主の間の物の決まり（src/game/bosses.ts・deep-bosses.ts、置き方は src/world/gen/arena/city.ts）。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { hitFoe, stagger } from '../../src/game/combat';
import type { Foe } from '../../src/game/types';
import { act } from '../helpers/game';

function meet(place: string, id: string): { g: Game; f: Foe } {
  const g = new Game({ seed: 5 }); g.enter(place); g.level = 40; g.refresh(); g.foes = []; const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === id)).find((q) => q.boss)!; g.foes = [f]; f.state = 'chase'; return { g, f };
}
/** 技を一つだけ走らせる。each は毎コマの前に呼ぶ。 */
function play(g: Game, f: Foe, move: string, secs: number, each: () => void = () => {}): void {
  f.script = FOES[f.kind].moves.find((m) => m.id === move)!.run(g, f); f.state = 'act'; f.wait = 0;
  for (let i = 0; i < secs * 60 && (f.state as string) === 'act'; i++) { each(); g.hero.hp = g.stats.hp; g.update(act({}, g)); }
}
const stand = (g: Game, x: number, y: number): void => { const p = g.zone.near(x, y, 7); g.hero.x = p.x; g.hero.y = p.y; g.hero.vx = g.hero.vy = 0; };

test('積まれた聖者は、自分の一打で聖遺物台を割ると崩れ、その聖者の技が弱る', () => {
  const { g, f } = meet('crypt', 'reliquary'), lamp = g.zone.posts.find((p) => p.tag === 'saint:lamp')!, a = Math.atan2(f.homeY - lamp.y, f.homeX - lamp.x);
  const beams = (): number => { let n = 0; const seen = new Set<unknown>(); stand(g, f.homeX, f.homeY); play(g, f, 'hymn', 1.7, () => { for (const t of g.tells) if (t.shape === 'circle' && !seen.has(t)) { seen.add(t); n++; } }); return n; };
  const before = beams(), p = g.zone.near(lamp.x + Math.cos(a) * 60, lamp.y + Math.sin(a) * 60, 10); g.tells = [];
  f.x = p.x; f.y = p.y; g.hero.x = lamp.x; g.hero.y = lamp.y; play(g, f, 'slam', 2);
  expect(lamp.low).toBe(true); expect(f.state).toBe('stagger'); f.state = 'chase'; for (let i = 0; i < 90; i++) { f.state = 'stagger'; f.stateT = 9; g.update(act({}, g)); }
  expect(beams()).toBeLessThan(before * 0.7);
});
test('大司教の薙ぐ光は柱の陰に届かず、庇った柱は折れる', () => {
  const { g, f } = meet('cathedral', 'bishop'), pier = g.zone.posts.map((p) => ({ p, d: Math.hypot(p.x - f.x, p.y - f.y) })).sort((q, r) => q.d - r.d)[0].p, a = Math.atan2(pier.y - f.y, pier.x - f.x); let hurt = 0;
  // 薙ぐ間、柱から見て大司教の真裏に立ち続ける。
  g.hero.hp = g.stats.hp; play(g, f, 'beam', 5, () => { if (g.hero.hp < g.stats.hp - 1) hurt++; const p = g.zone.near(pier.x + Math.cos(a) * 34, pier.y + Math.sin(a) * 34, 6); g.hero.x = p.x; g.hero.y = p.y; });
  expect(hurt).toBe(0); expect(pier.low).toBe(true);
});
test('最初の番人は、数え石の方へ踏み込むと、閂が引っ掛かって転ぶ', () => {
  const { g, f } = meet('cathedral', 'firstkeeper'), s = g.zone.posts.map((p) => ({ p, d: Math.hypot(p.x - f.x, p.y - f.y) })).filter((q) => q.d > 60).sort((q, r) => q.d - r.d)[0].p, a = Math.atan2(s.y - f.y, s.x - f.x);
  g.hero.x = s.x + Math.cos(a) * 30; g.hero.y = s.y + Math.sin(a) * 30; play(g, f, 'lunge', 3);
  expect(s.low).toBe(true); expect(f.state).toBe('stagger');
});
test('閂の両端の鎖は中央を空ける。間で待ち、横木を引く間に脇へ出れば無傷', () => {
  const { g, f } = meet('cathedral', 'firstkeeper'), h = g.hero;
  g.tells = [];
  for (const [flank, step, cut, struck] of [[0, 0, false, true], [0, 35, false, false], [-23, -35, true, false], [23, 35, true, false]] as const) {
    const action = FOES[f.kind].moves.find(m => m.id === 'yoke')!.run(g, f);
    h.hp = g.stats.hp; h.ghost = h.ward = h.stop = 0; h.x = f.x + 49; h.y = f.y;
    h.heading = h.aim = Math.PI; h.vx = h.vy = 0;
    g.tells = []; g.takeFx(); f.vx = f.vy = 0;
    action.next();
    expect(g.tells.map(t => [t.omen, t.y - f.y, t.dir])).toEqual([['chain', -23, 0], ['chain', 23, 0]]);
    h.y = f.y + flank; action.next();
    expect(h.hp < g.stats.hp).toBe(cut);
    expect(g.takeFx().filter(e => e.k === 'chain')).toHaveLength(2);
    h.y = f.y + step;
    action.next();
    expect(g.tells[2]).toMatchObject({ x: f.x, y: f.y, dir: 0, shape: 'line', w: 18 });
    const hp = h.hp;
    action.next();
    expect(h.hp < hp).toBe(struck);
    const events = g.takeFx();
    expect(events.filter(e => e.k === 'gatebar')).toHaveLength(1);
    if (struck) { expect(events.some(e => e.k === 'shield')).toBe(true); expect(h.vx).toBeGreaterThan(0); }
  }
});

test('鎖を打った番人を崩したら、横木の予兆も当たりも残らない', () => {
  const { g, f } = meet('cathedral', 'firstkeeper');
  stand(g, f.x + 45, f.y);
  f.script = FOES[f.kind].moves.find(m => m.id === 'yoke')!.run(g, f); f.state = 'act'; f.wait = 0;
  for (let i = 0; i < 85 && f.pose !== 'bash'; i++) g.update(act({}, g));
  expect(f.pose).toBe('bash'); expect(g.tells.some(t => t.foe === f.id)).toBe(true);
  stagger(g, f, 2.5);
  expect(g.tells.some(t => t.foe === f.id)).toBe(false);
  for (let i = 0; i < 74; i++) g.update(act({}, g));
  expect(g.takeFx().some(e => e.k === 'gatebar')).toBe(false);
});

test('名を消された番人が石を彫る間に打つと、石が割れて下敷きになる。放っておくと癒える', () => {
  for (const hit of [true, false]) {
    const { g, f } = meet('cryptdeep', 'nameless'); f.hp = f.max * 0.6; const n = g.zone.posts.length, hp = f.hp; stand(g, f.x + 60, f.y); let t = 0;
    play(g, f, 'carve', 8, () => { if (hit && ++t === 100) hitFoe(g, f, { dmg: f.max * 0.2, type: 'blunt', far: true }, g.hero.x, g.hero.y); });
    expect(g.zone.posts.length).toBe(hit ? n - 1 : n); if (hit) expect(f.state).toBe('stagger'); else expect(f.hp).toBeGreaterThan(hp);
  }
});

test('名を一度奪い終えた石は盾のまま残る。同じ石から再び回復はできない', () => {
  const { g, f } = meet('cryptdeep', 'nameless');
  const move = FOES[f.kind].moves.find(q => q.id === 'carve')!;
  const p = g.zone.posts[0];
  for (const q of g.zone.posts.slice(1)) g.zone.fell(q);
  f.hp = f.max * 0.58;
  stand(g, f.x + 96, f.y);
  expect(move.when?.(g, f)).toBe(true);
  play(g, f, 'carve', 8);
  expect(f.hp).toBeCloseTo(f.max * 0.612);
  expect(g.zone.posts).toContain(p); expect(p.erased).toBe(true);
  expect(move.when?.(g, f)).toBe(false);
});

test('攻撃をせず石の根元へ回避しても名を奪う手を止められる', () => {
  const { g, f } = meet('cryptdeep', 'nameless');
  f.hp = f.max * 0.63; const n = g.zone.posts.length;
  stand(g, f.x + 96, f.y);
  f.script = FOES[f.kind].moves.find(m => m.id === 'carve')!.run(g, f); f.state = 'act'; f.wait = 0;
  for (let i = 0; i < 142 && !f.carving; i++) g.update(act({}, g));
  const p = f.carving!;
  expect(p).toBeDefined();
  stand(g, p.x, p.y + 91);
  for (let i = 0; i < 28; i++) g.update(act({ my: -1, dodge: i === 0 }, g));
  expect(g.zone.posts.length).toBe(n - 1);
  expect(f.state).toBe('stagger'); expect(f.carving).toBeUndefined();
  expect(f.hp).toBeCloseTo(f.max * 0.63);
});
