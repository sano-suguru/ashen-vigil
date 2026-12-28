import { describe, expect, it } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import { virtueHit } from '../../src/game/virtues';
import type { Foe, Hit } from '../../src/game/types';
import { SOLID } from '../../src/world/zone';

// 屍者の斬撃弱点と、体勢を崩した相手への補正。
const exposed = 1.1 * 1.4;

function swing() {
  const g = arena();
  wear(g, 'great', 'weapon', { virtues: ['butcher'] });
  const h: Hit = { type: 'cut', basic: true, step: 2, dmg: 10, crit: -1 };
  virtueHit(g, h, true);
  const target = (dx = 48) => foe(g, 'zombie', dx, 0, { still: true, hp: 1e5 });
  const cut = (f: Foe, amount = 12) => {
    f.bleed = amount; f.bleedT = 4;
    hitFoe(g, f, h, g.hero.x, g.hero.y);
    expect(f.bleed).toBe(0);
    expect(f.bleedT).toBe(0);
  };
  const burst = () => {
    g.takeFx();
    run(g, 6);
    const fx = g.takeFx();
    return { hits: fx.filter(e => e.k === 'hit'), blades: fx.filter(e => e.art === 'cleaver') };
  };
  return { g, h, target, cut, burst };
}

describe('血抜き', () => {
  it.each([1, 2, 4, 64])('重なった傷が%d個でも、一人に一撃。深い傷の倍で止まる', count => {
    const { target, cut, burst } = swing();
    const group = Array.from({ length: count }, () => target());
    for (const f of group) cut(f);
    const { hits, blades } = burst();
    expect(hits).toHaveLength(count);
    expect(new Set(hits.map(e => e.id))).toEqual(new Set(group.map(f => f.id)));
    expect(blades).toHaveLength(1);
    const base = 12 * 5 * exposed * Math.min(2, 1 + (count - 1) / 3);
    for (const e of hits) {
      expect(e.n).toBeGreaterThanOrEqual(base * 0.93);
      expect(e.n).toBeLessThanOrEqual(base * 1.07);
    }
  });
  it.each([true, false])('近い別の敵に届く。深い傷を先に斬る順番に左右されない（%s）', first => {
    const { target, cut, burst } = swing();
    const ally = target(76);
    cut(target(28), first ? 18 : 3); cut(target(54), first ? 3 : 18);
    const n = burst().hits.find(e => e.id === ally.id)?.n;
    const base = (18 + 3 / 3) * 5 * exposed;
    expect(n).toBeGreaterThanOrEqual(base * 0.93);
    expect(n).toBeLessThanOrEqual(base * 1.07);
  });
  it('同じ振りで時間差があっても、前の血を浴びた相手を二度巻き込まない', () => {
    const { target, cut, burst } = swing();
    const a = target(28), b = target(62), c = target(90);
    cut(a);
    expect(burst().hits.map(e => e.id)).toEqual([a.id, b.id]);
    cut(b);
    expect(burst().hits.map(e => e.id)).toEqual([c.id]);
  });
  it('壁越しにも、倒れてすでに消えた相手にも当たらない', () => {
    const { g, target, cut, burst } = swing();
    const a = target(28), wall = target(68), dead = target(22);
    for (let i = -24; i <= 24; i++) g.zone.nav[g.zone.cellOf(a.x + 20, a.y + i)] = SOLID;
    expect(g.zone.sees(a.x, a.y, wall.x, wall.y)).toBe(false);
    cut(a);
    dead.state = 'dead';
    expect(burst().hits.map(e => e.id)).toEqual([a.id]);
  });
});
