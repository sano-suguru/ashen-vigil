// 夜に籠もる所（家・倉・聖堂）を失った住民（§26・§31）。
import { describe, expect, test } from 'vitest';
import { isStanding } from '../../src/game/buildings';
import { jumpToDusk, newGame, noRaids, run, standSpot } from '../helpers/game';

describe('籠もる所のない夜', () => {
  test('籠もる所がどこにもなく、そばに屍者がいれば、その場で立ち尽くさずに屍者から離れる', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 2);
    for (const b of g.bOf(s)) if (b.type === 'house' || b.type === 'storehouse' || b.type === 'chapel') { b.hp = 0; b.broken = true; b.occupants = []; }
    g.navDirty = true;
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && o.age < 15) ?? g.rOf(s).find((o) => o.id !== g.heroRid && o.job === 'farmer')!;
    for (const o of g.rOf(s)) if (o.inside != null && !isStanding(g.building(o.inside)!)) o.inside = null;
    const at = standSpot(g, s.x, s.y, 80)!;
    r.inside = null; r.task = null; r.x = at.x; r.y = at.y; r.hp = 100;
    const u = g.spawnUndead('zombie', at.x + 45, at.y, -1);
    u.hp = 1e6; u.spd = 0;
    run(g, 0.1);
    const d0 = Math.hypot(r.x - u.x, r.y - u.y);
    run(g, 3);
    expect(r.alive).toBe(true);
    expect(Math.hypot(r.x - u.x, r.y - u.y)).toBeGreaterThan(d0 + 30);
  });
});
