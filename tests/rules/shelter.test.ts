// 夜に籠もる所（家・倉・聖堂）を失った住民（§26・§31）。
import { describe, expect, test } from 'vitest';
import { isStanding } from '../../src/game/buildings';
import * as Watch from '../../src/game/watch';
import * as Residents from '../../src/game/residents';
import type { Game } from '../../src/game/game';
import { fencedOf, jumpToDusk, newGame, noRaids, run, standSpot, teleport } from '../helpers/game';
import type { Settlement } from '../../src/game/types';

describe('籠もる所のない夜', () => {
  test('籠もる所がどこにもなく、そばに屍者がいれば、その場で立ち尽くさずに屍者から離れる', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 2);
    for (const b of g.bOf(s)) if (b.type === 'house' || b.type === 'storehouse' || b.type === 'chapel') { b.hp = 0; b.broken = true; b.occupants = []; }
    g.navDirty = true;
    const r = g.makeResident(s.id, 'm', 8, 'none', 'born', s.x, s.y);
    g.residentsChanged();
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

  test('籠もる所がなくても、鴉からは逃げ回らない（鴉は亡骸についばみに来るだけ）', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 2);
    for (const b of g.bOf(s)) if (b.type === 'house' || b.type === 'storehouse' || b.type === 'chapel') { b.hp = 0; b.broken = true; b.occupants = []; }
    g.navDirty = true;
    for (const o of g.rOf(s)) if (o.inside != null) o.inside = null;
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && o.job === 'farmer')!;
    const at = standSpot(g, s.x, s.y, 80)!;
    r.task = null; r.x = at.x; r.y = at.y;
    const c = g.spawnUndead('crow', at.x + 40, at.y, -1);
    c.hp = 1e6; c.spd = 0;
    let fled = 0;
    run(g, 3, { each: () => { if (r.task?.kind === 'flee') fled++; } });
    expect(fled).toBe(0);
  });

  /** 籠もる所をすべて崩した夜の、輪の真ん中のそばに立つ子ども。 */
  function homeless(g: Game, s: Settlement = g.home) {
    noRaids(g);
    if (s !== g.home) teleport(g, s.x, s.y + 40);
    jumpToDusk(g);
    run(g, 2);
    for (const b of g.bOf(s)) if (b.type === 'house' || b.type === 'storehouse' || b.type === 'chapel') { b.hp = 0; b.broken = true; b.occupants = []; }
    g.navDirty = true;
    for (const o of g.rOf(s)) if (o.inside != null) o.inside = null;
    const r = g.makeResident(s.id, 'm', 8, 'none', 'born', s.x, s.y);
    g.residentsChanged();
    expect(Watch.onWatch(g, r)).toBe(false);
    const at = standSpot(g, s.x, s.y, 80)!;
    r.task = null; r.x = at.x; r.y = at.y; r.hp = 100;
    return { s, r, at };
  }

  test('屍者が見えなくなったら、逃げるのをやめて止まる', () => {
    const g = newGame();
    const { r, at } = homeless(g);
    const u = g.spawnUndead('zombie', at.x + 45, at.y, -1);
    u.hp = 1e6; u.spd = 0;
    run(g, 0.3);
    expect(r.task?.kind).toBe('flee');
    u.x += 5000;
    run(g, 0.2);
    expect(r.task).toBeNull();
    expect(r.moving).toBe(false);
  });

  test('柵の向こうの屍者からは逃げない（届かない）', () => {
    const g = newGame();
    const { s, r } = homeless(g, fencedOf(g));
    const w = g.bOf(s).find((b) => b.type === 'palisade' && isStanding(b))!;
    const nx = w.x - s.x, ny = w.y - s.y, l = Math.hypot(nx, ny);
    const inside = standSpot(g, w.x - (nx / l) * 30, w.y - (ny / l) * 30, 20)!;
    r.x = inside.x; r.y = inside.y;
    const u = g.spawnUndead('zombie', w.x + (nx / l) * 25, w.y + (ny / l) * 25, -1);
    u.hp = 1e6; u.spd = 0;
    let fled = 0;
    run(g, 2, { each: () => { if (r.task?.kind === 'flee') fled++; } });
    expect(fled).toBe(0);
  });

  test('立っている建物への逃げ（鐘・家を崩された時）は、屍者がそばにいても、その建物へ向かう方を先にする', () => {
    const g = newGame();
    const { s, r, at } = homeless(g);
    const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
    ch.broken = false; ch.hp = ch.maxHp;
    g.navDirty = true;
    g.homeHold.set(r.id, { day: g.clock.day, night: g.night });
    Residents.setTask(g, r, 'flee', ch.doorX, ch.doorY, ch.id);
    const u = g.spawnUndead('zombie', at.x + 45, at.y, -1);
    u.hp = 1e6; u.spd = 0;
    run(g, 0.5);
    expect(r.task?.targetId).toBe(ch.id);
  });
});
