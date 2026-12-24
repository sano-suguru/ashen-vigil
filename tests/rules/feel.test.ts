// 手触り：入力から動き出すまで・当たるまでの時間（設計書「戦い」）。操作の遅れは、ここで守る。
import { describe, expect, test } from 'vitest';
import { act, arena, foe, learn, run, wear } from '../helpers/game';
import { STEP } from '../../src/core/ticks';

const FAMS = ['sword', 'great', 'spear', 'mace', 'bow', 'rite'] as const;
/** cond が初めて成り立つまでの秒。 */
function until(g: ReturnType<typeof arena>, it: Parameters<typeof act>[0], cond: () => boolean, max = 90): number { for (let i = 1; i <= max; i++) { g.update(act(it, g)); if (cond()) return i * STEP; } return Infinity; }

describe('入力への答え', () => {
  test.each(FAMS)('%s：通常攻撃は、押してから 0.12 秒以内に当たる（重い武器の一撃目だけ 0.2 秒以内）', (base) => {
    const g = arena(); wear(g, base);
    const f = foe(g, 'zombie', 24, 0, { still: true, hp: 1e6 });
    expect(until(g, { attack: true }, () => f.hp < f.max)).toBeLessThanOrEqual(base === 'great' || base === 'mace' ? 0.2 : 0.12);
  });

  test('移動と回避は、押した次の更新で動き出す', () => {
    const g = arena(), x = g.hero.x;
    g.update(act({ mx: 1 }, g)); expect(g.hero.x).toBeGreaterThan(x);
    const h = arena(), y = h.hero.x;
    h.update(act({ mx: 1, dodge: true }, h)); expect(h.hero.x - y).toBeGreaterThan(2); expect(h.hero.ghost).toBeGreaterThan(0);
  });

  test.each(FAMS)('%s：攻撃のどの途中でも、回避は次の更新で出る', (base) => {
    for (let at = 1; at < 30; at += 3) {
      const g = arena(); wear(g, base);
      run(g, at, { attack: true });
      g.update(act({ mx: 0, my: 1, dodge: true }, g));
      expect(g.hero.act?.kind, `${at} 更新目`).toBe('dodge');
    }
  });

  test.each(['sword', 'spear', 'bow', 'rite'])('%s：軽い攻撃は、当たった後すぐ歩いて抜けられる', (base) => {
    const g = arena(); wear(g, base);
    const f = foe(g, 'zombie', 24, 0, { still: true, hp: 1e6 });
    until(g, { attack: true }, () => f.hp < f.max);
    expect(until(g, { mx: -1 }, () => g.hero.moving, 60)).toBeLessThanOrEqual(0.12);
  });

  test('当たった後に押した技は、振り終わりを待たずに出る', () => {
    const g = arena(); learn(g, 'lunge');
    const f = foe(g, 'zombie', 24, 0, { still: true, hp: 1e6 });
    until(g, { attack: true }, () => f.hp < f.max);
    expect(until(g, { skills: 1 }, () => g.hero.act?.kind === 'skill')).toBeLessThanOrEqual(0.12);
  });

  test('振っている途中に押した技は覚えていて、次に出せる時に出る', () => {
    const g = arena(); learn(g, 'lunge');
    g.update(act({ attack: true }, g)); g.update(act({ skills: 1 }, g));
    expect(until(g, {}, () => g.hero.act?.kind === 'skill', 40)).toBeLessThanOrEqual(0.4);
  });

  test('押している間は攻撃が続き、離した後に余分に振らない', () => {
    const g = arena(); let swings = 0;
    const count = (n: number, attack: boolean): void => { for (let i = 0; i < n; i++) { g.update(act({ attack }, g)); swings += g.takeFx().filter((e) => e.k === 'swing').length; } };
    count(120, true); expect(swings).toBeGreaterThanOrEqual(4);
    swings = 0; count(90, false); expect(swings).toBeLessThanOrEqual(1);
  });

  test('敵のいない所で押し続けても、その場から流れない', () => { const g = arena(), x = g.hero.x; run(g, 200, { attack: true }); expect(g.hero.x).toBe(x); });

  test('通常攻撃と移動は気力を使わない', () => {
    const g = arena(); g.hero.spirit = g.stats.spirit;
    run(g, 120, (i) => ({ attack: true, mx: i % 2 ? 1 : -1 }));
    expect(g.hero.spirit).toBe(g.stats.spirit);
  });

  test('当たると敵が反応し、止めが入り、押し戻される', () => {
    const g = arena(), f = foe(g, 'zombie', 24, 0, { hp: 1e6 }), x = f.x;
    until(g, { attack: true }, () => f.hp < f.max);
    expect(f.hitT).toBeGreaterThan(0); expect(g.hero.stop).toBeGreaterThan(0);
    expect(g.takeFx().some((e) => e.k === 'hit')).toBe(true);
    run(g, 20); expect(f.x).toBeGreaterThan(x);
  });
});

test('敵の攻撃には、いつも避けられる長さの予兆が出る', () => {
  for (const kind of ['zombie', 'skeleton', 'deadknight', 'bloated', 'horse', 'armor', 'werewolf']) {
    const g = arena(); foe(g, kind, 30); g.hero.ghost = 0;
    let seen = 0;
    for (let i = 0; i < 600 && !seen; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); if (g.tells.length) seen = Math.max(...g.tells.map((t) => t.dur)); }
    expect(seen, kind).toBeGreaterThanOrEqual(0.3);
  }
});

test('角に触れても止まらず、回り込んで進む', () => {
  // 一マスだけ張り出した角へ、まっすぐ・斜めに押し続ける。どの高さから当たっても 1 秒で越える。
  for (let dy = -14; dy <= 14; dy++) for (const my of [0, 0.3, -0.3]) {
    const g = arena({}), z = g.zone, k = z.cellOf(2100, 2052); z.nav[k] = 1; z.navStamp++; g.hero.y = 2052 + dy;
    const l = Math.hypot(1, my); for (let i = 0; i < 70; i++) g.update({ ...act({}, g), mx: 1 / l, my: my / l, ax: 2400, ay: 2052 });
    expect(g.hero.x, `ずれ ${dy} 向き ${my}`).toBeGreaterThan(2120);
  }
});
