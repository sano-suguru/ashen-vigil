// 主の死に際の形（src/game/last-forms.ts）。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { BOSSES } from '../../src/game/deep-bosses';
import { WORLD } from '../../src/game/places';
import { inShape } from '../../src/game/combat';
import { onSafe } from '../../src/game/forms/steps';
import { act, arena, foe } from '../helpers/game';

const OWNERS = ['headsman', 'warden', 'swordheap', 'rider', 'toller', 'plague', 'root', 'lampkeeper', 'quarry', 'bones', 'stargazer', 'manor', 'foreman', 'fallenstar', 'nurse', 'heartward', 'reliquary', 'bishop', 'firstkeeper', 'nameless'];
const probe = new Game({ seed: 1 });
// 奥の階を先に並べ、同じ主が上にもいる時は上の場所を使う。
const PLACE = Object.fromEntries(Object.keys(WORLD).filter((id) => id !== 'home' && !/mid$/.test(id)).sort((a, b) => Number(/deep$/.test(b)) - Number(/deep$/.test(a))).flatMap((id) => { probe.enter(id); return probe.zone.packs.filter((p) => p.boss).map((p) => [p.boss!, id]); }));

/** 0.25 秒遅れて予兆に気づき、いちばん近い安全な所へ歩くか回避する。受けた数を返す。 */
function read(id: string, seed: number, still = false): { hits: number; secs: number } {
  const g = new Game({ seed }); g.enter(PLACE[id]); g.level = 40; g.refresh(); const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === id)).find((q) => q.boss)!;
  const p = g.zone.near(f.x + Math.cos(seed) * 90, f.y + Math.sin(seed) * 90, 8); g.hero.x = p.x; g.hero.y = p.y; f.phase = 2;
  const it = FOES[id].moves.find((m) => m.id === 'last')!.run(g, f); let wait = 0, hits = 0, i = 0;
  for (; i < 60 * 40; i++) {
    g.hero.hp = g.stats.hp; g.patches = []; // 場所の仕掛け（館の落ちる火など）が床に残す火は、形の読みに数えない
    if ((wait -= 1 / 60) <= 0) { const n = it.next(); if (n.done) break; wait += n.value; }
    const h = g.hero, seen = g.tells.filter((t) => t.t > 0.25 && t.t < t.dur + 0.03), beams = seen.length ? Math.min(...seen.map((t) => t.dur - t.t)) : 0, next = seen.filter((t) => t.dur - t.t < beams + 0.15);
    const bad = (x: number, y: number): boolean => !next.some((t) => t.safe && inShape(t, x, y, -6)) && next.some((t) => !t.safe && inShape(t, x, y, h.r + 3));
    let mx = 0, my = 0, dodge = false;
    if (!still && bad(h.x, h.y)) {
      out: for (let d = 10; d < 330; d += 10) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (!bad(x, y) && g.zone.fits(x, y, h.r)) { mx = Math.cos(a); my = Math.sin(a); dodge = i % 2 === 0 && d > beams * 120; break out; } }
    }
    // 回る灯は、形の予兆ではなく灯そのものを見て、迫ったら逆向きに抜ける。
    if (!still && id === 'lampkeeper' && !seen.length) { const a = Math.atan2(h.y - f.y, h.x - f.x), q = a - f.heading, r = q - Math.round(q / 6.2832) * 6.2832; if (Math.abs(r) < 0.5) { const w = a - Math.sign(r) * 1.571; mx = Math.cos(w); my = Math.sin(w); dodge = Math.abs(r) < 0.28 && i % 2 === 0; } }
    g.foes = []; g.update(act({ mx, my, dodge }, g)); if (h.hp < g.stats.hp - 1) hits++;
  }
  return { hits, secs: i / 60 };
}

test('死に際の形は、主ごとに一つずつあり、残りわずかになると必ず出る', () => {
  for (const id of OWNERS) { expect(FOES[id].moves.filter((m) => m.id === 'last'), id).toHaveLength(1); expect(BOSSES[id].phases.at(-1), id).toBe(0.25); expect(PLACE[id], id).toBeTruthy(); }
});
test.each(OWNERS)('死に際の形は、立ち尽くせば当たり、見てから動けばよけられる：%s', (id) => {
  const seen = [1, 2, 3, 4].map((s) => read(id, s)), stay = [1, 2, 3, 4].map((s) => read(id, s, true)), sum = (l: { hits: number }[]): number => l.reduce((n, r) => n + r.hits, 0);
  expect(sum(stay), id).toBeGreaterThan(1); expect(sum(seen), `${id} ${seen.map((r) => r.hits).join()}`).toBeLessThanOrEqual(2); expect(seen[0].secs, id).toBeLessThan(13);
});

test('立っていてよい敷石は、縁に足が掛かっていれば守られ、外れていれば守られない', () => {
  const g = new Game({ seed: 1 }), s = { shape: 'circle', x: 0, y: 0, r: 60, w: 0, dir: 0 } as const;
  for (const [d, ok] of [[0, true], [59, true], [64, true], [70, false]] as const) { g.hero.x = d; g.hero.y = 0; expect(onSafe(g, s), `${d}`).toBe(ok); }
});

test('巨木の根に一度掛かっても、次の列は抜けられる', () => {
  // 掛かるまで立ち尽くし、その後は根の筋を横へ外れる。
  const g = new Game({ seed: 2 }); g.enter('tree'); g.level = 40; g.refresh(); const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === 'root')).find((q) => q.boss)!; f.phase = 1; const p = g.zone.near(f.x, f.y + 120, 8); g.hero.x = p.x; g.hero.y = p.y;
  const it = FOES.root.moves.find((m) => m.id === 'roots')!.run(g, f); let wait = 0, hits = 0, done = false;
  for (let i = 0; i < 60 * 9; i++) {
    g.hero.hp = g.stats.hp; if (!done && (wait -= 1 / 60) <= 0) { const n = it.next(); if (n.done) done = true; else wait += n.value; }
    const a = Math.atan2(g.hero.y - f.y, g.hero.x - f.x) + 1.571, seen = g.tells.some((t) => t.t > 0.25 && inShape(t, g.hero.x, g.hero.y, g.hero.r + 3)); g.foes = [];
    g.update(act(hits && seen ? { mx: Math.cos(a), my: Math.sin(a), dodge: i % 2 === 0 } : {}, g)); if (g.hero.hp < g.stats.hp - 1) hits++;
  }
  expect(hits).toBe(1);
});

test('形態が一度に二つ進んでも、間の変化は掛かり、死に際の形が次に出る', () => {
  const g = new Game({ seed: 3 }); g.enter('fort'); const i = g.zone.packs.findIndex((p) => p.boss); g.foes = []; const f = g.spawnPack(i).find((q) => q.boss)!, v = f.speed; g.hero.x = f.x + 120; g.hero.y = f.y;
  f.state = 'chase'; f.hp = f.max * 0.2; let first = ''; const w = f.cds;
  for (let k = 0; k < 600 && !first; k++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); first = FOES.warden.moves.map((m) => m.id).find((id) => w[id] !== undefined) ?? ''; }
  expect(f.phase).toBe(2); expect(f.speed / v).toBeCloseTo(1.55); expect(first).toBe('last');
});
test('敵が鈍っても、予兆が消えるのと当たるのは同時', () => {
  const g = new Game({ seed: 3 }); g.enter('gallows'); g.foes = []; const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss)).find((q) => q.boss)!; g.foes = [f]; g.hero.x = f.x + 60; g.hero.y = f.y;
  f.state = 'act'; f.script = FOES.headsman.moves.find((m) => m.id === 'sweep')!.run(g, f); f.wait = 0; f.slow = 9; let left = 9;
  for (let k = 0; k < 200; k++) { if (k % 9 === 0) f.stop = 3; g.hero.hp = g.stats.hp; g.update(act({}, g)); if (g.hero.hp < g.stats.hp - 1) break; const t = g.tells.find((q) => q.foe === f.id); if (t) left = t.dur - t.t; }
  expect(g.hero.hp).toBeLessThan(g.stats.hp); expect(Math.abs(left)).toBeLessThan(0.05);
});
test('突進の印は、走り抜けるまで残る（走っている者の先に、いつも見えている）', () => {
  const g = new Game({ seed: 3 }); g.enter('fort'); const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss)).find((q) => q.boss)!; g.foes = [f]; const p = g.zone.near(f.x + 200, f.y, 8); g.hero.x = p.x; g.hero.y = p.y;
  f.state = 'act'; f.script = FOES.warden.moves.find((m) => m.id === 'ram')!.run(g, f); f.wait = 0; let ran = 0;
  for (let k = 0; k < 200; k++) { const x = f.x, y = f.y; g.hero.hp = g.stats.hp; g.update(act({}, g)); if (f.state === 'act' && Math.hypot(f.x - x, f.y - y) > 5) { ran++; expect(g.tells.some((t) => t.foe === f.id && Math.hypot(t.x - f.x, t.y - f.y) < 1)).toBe(true); } }
  expect(ran).toBeGreaterThan(20); expect(g.tells.filter((t) => t.foe === f.id)).toHaveLength(0);
});

test('主は間の外まで追って出ない。打ち合っている最中に、離れたと数えられて癒えない', () => {
  const g = arena(), f = foe(g, 'quarry', -60, 0, { rank: 3 }); f.boss = 'quarry'; f.homeX = f.x; f.homeY = f.y; g.boss = f; f.hp = f.max * 0.6;
  // 一歩ずつ引いて、間の縁（500）まで連れて行く。
  for (let i = 0; i < 60 * 30; i++) { g.hero.hp = g.stats.hp; g.hero.x = Math.min(f.homeX + 540, 2048 + i * 0.6); g.hero.y = 2048; g.update(act({}, g)); expect(Math.hypot(f.x - f.homeX, f.y - f.homeY)).toBeLessThan(505); }
  expect(g.boss).toBe(f); expect(f.hp).toBeLessThan(f.max * 0.61);
  // 遠くに居続けると、戻って癒える。
  for (let i = 0; i < 60 * 8 && g.boss; i++) { g.hero.hp = g.stats.hp; g.hero.x = f.homeX + 700; g.update(act({}, g)); }
  expect(g.boss).toBeNull(); expect(f.hp).toBe(f.max);
});

test.each(['nurse', 'quarry', 'firstkeeper'])('主 %s の飛び出した先で防げば、戻る時間を使わない。距離を開けて初めて癒える', id => {
  const g = arena({ seed: 123456 }), f = foe(g, id, 0, 0, { rank: 3 });
  f.boss = id; g.boss = f; f.hp = f.max * 0.65;
  // 部屋の縁へ飛び込んだ直後。実際に攻撃を受けられる距離で、前の猶予を越えて待つ。
  f.x += 576; f.out = 576;
  let firstHit = false;
  const wait = (distance: number, frames: number) => {
    for (let i = 0; i < frames && g.boss; i++) {
      const h = g.hero;
      h.hp = g.stats.hp; h.x = f.homeX + distance; h.y = f.homeY;
      g.update(act({}, g)); firstHit ||= h.hp < g.stats.hp;
    }
  };
  wait(600, 380);
  expect(firstHit).toBe(true);
  expect(g.boss).toBe(f);
  expect(f.hp).toBeLessThan(f.max * 0.66);
  wait(750, 120); expect(f.away).toBeGreaterThan(0.3);
  wait(380, 15); expect(f.away).toBe(0);
  wait(930, 210); expect(g.boss).toBe(f); expect(f.away).toBeGreaterThan(2.8);
  wait(930, 123); expect(g.boss).toBeNull(); expect(f.hp).toBe(f.max);
});
