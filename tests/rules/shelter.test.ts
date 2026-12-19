// 夜に籠もる所（家・倉・聖堂）を失った住民（§26・§31）。
import { describe, expect, test } from 'vitest';
import { isStanding } from '../../src/game/buildings';
import * as Watch from '../../src/game/watch';
import * as Residents from '../../src/game/residents';
import type { Game } from '../../src/game/game';
import { fencedOf, jumpToDusk, newGame, noRaids, run, standSpot, teleport } from '../helpers/game';
import { ringR } from '../../src/game/ring';
import type { Settlement } from '../../src/game/types';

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

describe('籠もる所のない夜', () => {
  test('届く範囲の内側だけを見て、同じ距離なら先にいた敵を選ぶ', () => {
    const g = newGame();
    const { x, y } = standSpot(g, g.home.x, g.home.y, 80)!;
    g.undead = [];
    g.spawnUndead('zombie', x + 10, y, -1);
    g.spawnUndead('zombie', x + 8, y + 8, -1);
    expect(Residents.foeNear(g, x, y, 10)).toBeUndefined();
    const first = g.spawnUndead('zombie', x, y + 5, -1);
    g.spawnUndead('zombie', x - 5, y, -1);
    expect(Residents.foeNear(g, x, y, 10)).toBe(first);
  });

  test('最後の敵がいなくなった時も逃げるのをやめる', () => {
    const g = newGame();
    const { r, at } = homeless(g);
    g.spawnUndead('zombie', at.x + 45, at.y, -1);
    run(g, 0.1);
    expect(r.task?.kind).toBe('flee');
    g.undead = [];
    run(g, 0.1);
    expect(r.task).toBeNull();
    expect(r.moving).toBe(false);
  });

  test('籠もる所がどこにもなく、そばに屍者がいれば、その場で立ち尽くさずに屍者から離れる', () => {
    const g = newGame();
    const { r, at } = homeless(g);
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
    const { r, at } = homeless(g);
    const c = g.spawnUndead('crow', at.x + 40, at.y, -1);
    c.hp = 1e6; c.spd = 0;
    let fled = 0;
    run(g, 3, { each: () => { if (r.task?.kind === 'flee') fled++; } });
    expect(fled).toBe(0);
  });

  test('輪の縁へ追い詰められても、縁に沿って逃げる（立ち尽くさない）', () => {
    const g = newGame();
    const s = fencedOf(g);
    const { r } = homeless(g, s);
    const R = ringR(s);
    const edge = standSpot(g, s.x + R - 26, s.y, 10)!;
    r.x = edge.x; r.y = edge.y;
    const u = g.spawnUndead('zombie', edge.x - 45, edge.y, -1);
    u.hp = 1e6; u.spd = 0;
    run(g, 0.2);
    expect(r.task?.kind, '逃げ始める').toBe('flee');
    expect(Math.hypot(r.task!.x - s.x, r.task!.y - s.y), '輪の外へは出ない').toBeLessThan(R);
  });

  test('逃げる先に、もう一体の屍者がいる所は選ばない', () => {
    const g = newGame();
    const { r, at } = homeless(g);
    const a = g.spawnUndead('zombie', at.x + 40, at.y, -1);
    const b = g.spawnUndead('zombie', at.x - 100, at.y, -1);
    for (const u of [a, b]) { u.hp = 1e6; u.spd = 0; }
    run(g, 0.2);
    const t = r.task!;
    expect(t?.kind).toBe('flee');
    expect(Math.hypot(t.x - b.x, t.y - b.y)).toBeGreaterThanOrEqual(60);
  });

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

  test('着けずに諦めた夜に、逃げ込む先の建物が崩されても、諦めた籠もる所の戸口へ向かい直さない', () => {
    const g = newGame();
    const { s, r } = homeless(g);
    const house = g.bOf(s).find((b) => b.type === 'house')!;
    const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
    for (const b of [house, ch]) { b.broken = false; b.hp = b.maxHp; }
    g.navDirty = true;
    r.homeId = house.id;
    g.homeHold.set(r.id, { day: g.clock.day, night: g.night });
    Residents.setTask(g, r, 'flee', ch.doorX, ch.doorY, ch.id);
    ch.hp = 0; ch.broken = true;
    run(g, 0.2);
    expect(r.task?.targetId ?? -1).not.toBe(house.id);
  });
});
