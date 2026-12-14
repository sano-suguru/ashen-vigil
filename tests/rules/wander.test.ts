import { describe, it, expect } from 'vitest';
import { newGame, teleport, run, jumpToDusk, jumpToDawn, emptyWorld, fighter } from '../helpers/game';
import * as Wander from '../../src/game/wander';
import { miasma } from '../../src/game/miasma';
import { dist } from '../../src/core/math';
import { RING_R, WORLD_W, WORLD_H } from '../../src/game/constants';
import { N_FREE } from '../../src/world/world';
import type { Game } from '../../src/game/game';

/** 濃さが at 以上で、場所の番人の持ち場から離れた、歩ける所。 */
function wildSpot(g: Game, at: number, below = 2, gap = 300): { x: number; y: number } {
  for (let y = 300; y < WORLD_H - 300; y += 40)
    for (let x = 300; x < WORLD_W - 300; x += 40) {
      const w = Wander.wildAt(g, x, y);
      if (w < at || w >= below || g.world.nav[g.world.cellOf(x, y)] !== N_FREE) continue;
      if (g.world.sites.some((s) => dist(s.x, s.y, x, y) < s.r + gap)) continue;
      return { x, y };
    }
  throw new Error('濃い野が見つからない');
}

const wanderers = (g: Game) => g.undead.filter((u) => u.wander && u.deadT <= 0);

describe('野の穢れ（§53）', () => {
  it('場所の穢れから染み出し、集落の柵の内では 0、場所を浄めると薄まる', () => {
    const g = newGame();
    expect(Wander.wildAt(g, g.home.x, g.home.y)).toBe(0);
    const s = g.world.sites.slice().sort((a, b) => miasma(g, b) - miasma(g, a))[0];
    const at = { x: s.x + s.r + 300, y: s.y };
    const before = Wander.wildAt(g, at.x, at.y);
    expect(before).toBeGreaterThan(0);
    for (const o of g.world.sites) g.siteState[o.id].miasma = 0;
    Wander.invalidate(g);
    expect(Wander.wildAt(g, at.x, at.y)).toBe(0);
  });

  it('旅人の夜のくじは、濃い野ほど危ない', () => {
    expect(Wander.nightRisk(0.9)).toBeGreaterThan(Wander.nightRisk(0.4));
    expect(Wander.nightRisk(0)).toBeLessThan(1);
  });
});

describe('さまよう死者（§53）', () => {
  it('夜の濃い野では、主人公の画面の外に這い出し、上限を超えない。集落へは向かわない', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    const seen = new Set<number>();
    let near = 0;
    run(g, 40, {
      each: () => {
        for (const u of wanderers(g)) {
          if (seen.has(u.id)) continue;
          seen.add(u.id);
          if (dist(u.x, u.y, g.body.x, g.body.y) < 600) near++;
        }
      },
      input: () => null,
    });
    expect(seen.size).toBeGreaterThan(0);
    expect(near).toBe(0);
    expect(wanderers(g).length).toBeLessThanOrEqual(Wander.CAP_NIGHT + 2);
    for (const u of wanderers(g)) {
      expect(u.sid).toBe(-1);
      expect(u.anchor).toBeDefined();
      for (const s of g.settlements) expect(dist(u.anchor!.x, u.anchor!.y, s.x, s.y)).toBeGreaterThan(RING_R);
    }
  });

  it('薄い野や清められた集落のそばには出ない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + RING_R + 40);
    jumpToDusk(g);
    run(g, 30);
    expect(wanderers(g).length).toBe(0);
  });

  it('持ち場に入った主人公を追う', () => {
    const g = newGame();
    emptyWorld(g, true);
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    const u = wanderers(g)[0];
    expect(u).toBeDefined();
    g.body.x = u.anchor!.x + 40; g.body.y = u.anchor!.y;
    const d0 = dist(u.x, u.y, g.body.x, g.body.y);
    run(g, 4, { each: () => { g.body.x = u.anchor!.x + 40; g.body.y = u.anchor!.y; } });
    expect(u.targetKind).toBe('body');
    expect(dist(u.x, u.y, g.body.x, g.body.y)).toBeLessThan(d0);
  });

  for (const deep of [false, true])
    it(deep ? 'とりわけ濃い野の者は、夜明けにも沈まず昼に残る' : '夜明けには土に沈む', () => {
      const g = newGame();
      const p = deep ? wildSpot(g, Wander.DAY_AT + 0.03, 2, 120) : wildSpot(g, Wander.NIGHT_AT + 0.05, Wander.DAY_AT - 0.1);
      teleport(g, p.x, p.y);
      jumpToDusk(g);
      run(g, 60, { until: () => wanderers(g).length > 0 });
      const u = wanderers(g)[0];
      u.x = p.x + 30; u.y = p.y; u.anchor = { x: u.x, y: u.y, r: Wander.HOME_R };
      jumpToDawn(g);
      run(g, 5);
      expect(g.undead.includes(u)).toBe(deep);
      if (deep) expect(u.burnT).toBe(0);
    });

  it('倒しても場所の穢れは下がらない', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    const before = g.world.sites.map((s) => miasma(g, s));
    const killed = g.stats.killed;
    const u = wanderers(g)[0];
    const input = fighter(g, () => (u.deadT > 0 ? null : u));
    run(g, 40, { input, until: () => u.deadT > 0 });
    expect(g.stats.killed).toBeGreaterThan(killed);
    expect(g.world.sites.map((s) => miasma(g, s))).toEqual(before);
  });

  it('主人公から遠ざかった者は消える（近くにだけ姿を出す）', () => {
    const g = newGame();
    const p = wildSpot(g, 0.8);
    teleport(g, p.x, p.y);
    jumpToDusk(g);
    run(g, 60, { until: () => wanderers(g).length > 0 });
    expect(wanderers(g).length).toBeGreaterThan(0);
    g.body.x = g.home.x; g.body.y = g.home.y;
    run(g, 0.2);
    expect(g.undead.some((u) => u.wander)).toBe(false);
  });
});
