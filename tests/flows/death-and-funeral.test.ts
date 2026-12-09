// 通しの流れ：屍者に襲われて死ぬ → 亡骸 → 司祭が弔う／弔えなければ翌晩に起き上がる → 騎士が討つ → 骨と墓碑（設計書 §19）。
import * as Downed from '../../src/game/downed';
import { expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import * as Funeral from '../../src/game/funeral';
import { GRAVE_SLOTS } from '../../src/game/buildings';
import { newGame, run, teleport, toDay, toDusk, toDawn, addAdults, adultOf, fighter, noRaids } from '../helpers/game';

/** 屍者を住民のそばに置き、襲われて死ぬまで進める（柵の内、聖堂の前で）。 */
function killedByZombie(g: Game, r: Resident): void {
  r.x = g.home.x + 20; r.y = g.home.y + 40; r.task = null;
  r.hp = 5;
  const z = g.spawnUndead('zombie', r.x + 6, r.y, -1);
  z.sid = r.sid;
  // 体力が尽きた大人は倒れ伏す（§45）。そばに味方が立っていれば屍者は狙わないので、倒れたらとどめを刺す。
  run(g, 60, { each: () => { if (r.down) Downed.struckDown(g, r); if (r.alive) { z.x = r.x + 6; z.y = r.y; } }, until: () => !r.alive });
  g.undead = g.undead.filter((u) => u !== z);
}

test('屍者に襲われて死んだ住民は、亡骸になり、司祭に弔われて墓碑が残る', () => {
  const g = newGame();
  noRaids(g);
  addAdults(g, g.home, 6);
  teleport(g, g.home.x, g.home.y + 40);
  toDay(g);
  g.home.stock.wood = 40;
  const v = adultOf(g, g.home)!;
  killedByZombie(g, v);
  expect(v.alive).toBe(false);
  expect(g.corpses.some((c) => c.rid === v.id)).toBe(true);
  expect(run(g, 300, { until: () => v.rest != null })).toBe(true);
  expect(v.rest === 'buried' || v.rest === 'burned').toBe(true);
  expect(Funeral.epitaph(g, v.id)).toContain(v.name);
});

test('弔えなかった亡骸は翌晩その人の姿で起き上がり、主人公が討つと骨と「討たれた」の墓碑が残る', () => {
  const g = newGame();
  noRaids(g);
  addAdults(g, g.home, 6);
  teleport(g, g.home.x, g.home.y + 40);
  toDay(g);
  for (const b of Funeral.graveplots(g, g.home)) while ((b.graves ??= []).length < GRAVE_SLOTS) b.graves.push(-99);
  const each = () => { g.home.stock.wood = 0; g.home.stock.stone = 0; };
  each();
  const v = adultOf(g, g.home)!;
  killedByZombie(g, v);
  // 噛まれて感染していれば同じ晩に起き上がるので、感染していない亡骸にする（翌晩に起き上がる）。
  const c = g.corpses.find((o) => o.rid === v.id)!;
  c.infected = undefined; c.riseDay = g.clock.day + 1;
  // 屍喰い鴉についばまれると同じ晩に起き上がるので、このテストでは鴉を寄せつけない（§28）。
  const keepCrowsOff = () => { each(); c.bareT = 0; };
  toDusk(g, { each: keepCrowsOff });
  toDawn(g, { each: keepCrowsOff });
  toDusk(g, { each: keepCrowsOff });
  const risen = g.undead.find((u) => u.rid === v.id);
  expect(risen).toBeDefined();
  expect(v.rest).toBe('risen');
  teleport(g, risen!.x, risen!.y + 20);
  const fight = fighter(g, () => (risen!.deadT <= 0 ? risen! : null));
  run(g, 120, { each, input: fight, until: () => v.rest === 'slain' });
  expect(v.rest).toBe('slain');
  expect(g.remains.some((r) => r.rid === v.id)).toBe(true);
  expect(Funeral.restText(g, v)).toContain('討たれた');
});
