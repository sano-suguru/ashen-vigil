// 構えている敵を遅らせた時、攻撃より先に足元の予兆だけが消えないこと。
import { expect, test } from 'vitest';
import { arena, foe, run } from '../helpers/game';
import { FOES } from '../../src/game/foes';
import { stagger } from '../../src/game/combat';

function begin(kind: string, move: string) {
  const g = arena(), f = foe(g, kind, 145, 0, { rank: 3 });
  f.state = 'act'; f.wait = 0; f.phase = 1; f.tgt = g.hero;
  f.script = FOES[kind].moves.find(m => m.id === move)!.run(g, f);
  g.hero.ghost = 5;
  return { g, f };
}

test.each([
  ['turnkey', 'lock'], ['undersong', 'verse'], ['swordchild', 'orbit'], ['root', 'cage'],
  ['pierman', 'courses'], ['pierman', 'river'], ['nameless', 'blank'], ['heartward', 'beat'],
  ['plague', 'tide'], ['wickman', 'eclipse'],
])('%s の %s は攻撃範囲も安全な場所も、構えと同じ速度で進み、中断で消える', (kind, move) => {
  const { g, f } = begin(kind, move);
  f.slow = 5;
  run(g, 9);
  const on = g.tells.slice();
  expect(on.length).toBeGreaterThan(0);
  if (move === 'tide' || move === 'eclipse') expect(on.some(t => t.safe)).toBe(true);
  const t = on[0].t;
  f.stop = 22;
  run(g, 22);
  expect(on[0].t).toBe(t);
  run(g, 23);
  for (const s of on) {
    expect(g.tells).toContain(s);
    expect(s.t).toBeCloseTo(t + 23 * 0.75 / 60, 6);
    expect(s.t).toBeLessThan(s.dur);
  }
  stagger(g, f);
  expect(g.tells).toHaveLength(0);
});

test('すでに落ち始めた剣は子の動きが止まっても落ちる。呼び戻す手を止めれば帰りの刃は消える', () => {
  const { g, f } = begin('swordchild', 'recall');
  run(g, 6);
  const loose = g.tells.slice();
  expect(loose.length).toBe(7);
  const t = loose[0].t;
  f.stop = 18;
  run(g, 18);
  expect(loose[0].t).toBeCloseTo(t + 0.3, 6);
  run(g, 30);
  expect(g.takeFx().filter(e => e.k === 'sword')).toHaveLength(7);
  expect(g.tells).toHaveLength(0);
  run(g, 44);
  expect(g.tells.filter(t => t.shape === 'line')).toHaveLength(7);
  stagger(g, f);
  expect(g.tells).toHaveLength(0);
  run(g, 62);
  expect(g.takeFx().filter(e => e.k === 'swords')).toHaveLength(0);
});
