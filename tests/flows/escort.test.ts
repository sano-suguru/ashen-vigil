// 通しの流れ：騎士が人を連れて道を歩き、行き先の集落の住民になる（設計書 §14）。
import { expect, test } from 'vitest';
import * as Travel from '../../src/game/travel';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport, toDay, walker, fieldSpot } from '../helpers/game';

test('移り住みを頼んだ住民を、ほかの集落まで連れていくと、その集落の住民になる', () => {
  // S3-34
  const g = newGame();
  const vs = g.settlements.find((s) => s.knightId != null)!;
  toDay(g);
  const asked = g.rOf(g.home).find((r) => r.age >= 15)!;
  teleport(g, asked.x, asked.y + 10);
  Travel.askToMove(g, asked, vs);
  run(g, dayLen(g.clock.day) - 40 - g.clock.t, {
    input: walker(g, vs.x, vs.y, [asked]),
    // 道のりで番人のそばを通ることもある。仕組みを見る確かめなので、連れている人は倒れないようにする。
    each: () => { asked.hp = Math.max(asked.hp, 80); },
    until: () => asked.sid === vs.id || !asked.alive,
  });
  expect(asked.sid).toBe(vs.id);
});

test('流れ者を、縛られた集落まで連れていける', () => {
  // S3-36
  const g = newGame();
  toDay(g);
  const dest = g.home;
  const spot = fieldSpot(g, dest);
  teleport(g, spot.x, spot.y);
  const w = Travel.spawnWanderer(g)!;
  w.x = g.knight.x + 20; w.y = g.knight.y + 10; w.path = [];
  Travel.follow(g, w, true);
  run(g, dayLen(g.clock.day) * 0.6, { input: walker(g, dest.x, dest.y, [w]), until: () => w.sid >= 0 || !w.alive });
  expect(w.sid).toBe(dest.id);
});
