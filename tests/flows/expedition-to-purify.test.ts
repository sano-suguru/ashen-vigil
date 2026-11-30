// 通しの流れ：遠征 → 倒れて落とす → 拾って持ち帰る → 鍛冶場で剣を打つ → 祭壇の主を討つ → 浄化（設計書 §5・§20）。
// 一つ一つの決まりは rules/ で確かめる。ここでは、それらが一続きに繋がっているかだけを見る。
import { expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport, toDay, guard, fighter, walk, knockDown, guardsOf, finishCleanse } from '../helpers/game';

const STEP = 1 / 30;

test('遠征から浄化まで、一続きに進められる', () => {
  const g = newGame();
  const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
  const defend = (input?: () => ReturnType<ReturnType<typeof fighter>>) => ({ step: STEP, input: () => { guard(g); return input ? input() : null; } });

  // 廃村の番人を片付け、瓦礫を漁って鉄を上限まで運ぶ。
  toDay(g);
  teleport(g, ruin.x - ruin.r - 60, ruin.y);
  run(g, 1);
  const fight = fighter(g, undefined, STEP);
  run(g, 60, { ...defend(fight), until: () => guardsOf(g, ruin).length === 0 });
  expect(guardsOf(g, ruin)).toHaveLength(0);
  g.undead = g.undead.filter((u) => u.kind !== 'altarlord');
  for (const { p, i } of g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id).slice(0, 4)) {
    run(g, 1, defend());
    teleport(g, p.x, p.y + 6);
    if (Ex.startSalvage(g, i)) break;
    run(g, Ex.SALVAGE_TIME + 0.5, defend());
  }
  expect(Ex.carried(g)).toBe(Ex.CARRY_MAX);

  // 昼に倒れて鉄を落とし、夕方に目覚めて拾いに戻り、持ち帰って納める。
  expect(knockDown(g, ruin.id) || knockDown(g)).toBe(true);
  expect(g.drops).toHaveLength(1);
  run(g, dayLen(g.clock.day) + 5, { step: STEP, keepKnight: false, until: () => !g.knight.dead });
  expect(g.knight.dead).toBe(false);
  teleport(g, g.drops[0].x, g.drops[0].y);
  Ex.pickDrop(g, g.drops[0].id);
  const iron0 = g.home.stock.iron;
  teleport(g, g.home.x, g.home.y + 30);
  run(g, 0.5);
  expect(g.home.stock.iron).toBe(iron0 + Ex.CARRY_MAX);

  // 夜を越し、鍛冶場を建てて鉄の剣を打ってもらう。
  run(g, 400, { ...defend(), until: () => !g.night });
  g.home.stock.wood += 200; g.home.stock.stone += 120; g.home.stock.iron += 80; g.home.stock.food += 60;
  g.home.priority = 'smithy';
  run(g, 300, { ...defend(), until: () => !!Ex.smithy(g, g.home) });
  expect(Ex.hasBlacksmith(g, g.home)).toBe(true);
  Ex.orderForge(g, g.home, 'sword', 1);
  expect(run(g, 900, { ...defend(), until: () => g.knight.gear.sword === 1 })).toBe(true);

  // 剣を手に祭壇の主を討ち、祭壇を砕いて、浄化まで仕上げる。
  while (g.night) run(g, 5, defend());
  toDay(g);
  teleport(g, ruin.altarX, ruin.altarY + Ex.LORD_WAKE + 10);
  run(g, 3, { step: STEP, input: () => walk(g, 0, -1, { x: ruin.altarX, y: ruin.altarY }), until: () => !!Ex.lordOf(g, ruin.id) });
  const lord = Ex.lordOf(g, ruin.id)!;
  expect(lord).toBeDefined();
  const hit = fighter(g, () => (lord.deadT <= 0 ? lord : null), STEP);
  expect(run(g, 240, { ...defend(hit), until: () => !Ex.lordOf(g, ruin.id) })).toBe(true);
  run(g, 60, { ...defend(fighter(g, undefined, STEP)), until: () => !g.undead.some((u) => u.leash === ruin.id && u.deadT <= 0 && u.burnT <= 0) });
  run(g, 1, defend());
  teleport(g, ruin.altarX, ruin.altarY + 20);
  Ex.startBreakAltar(g, ruin);
  run(g, Ex.ALTAR_TIME + 0.5, defend());
  expect(Miasma.altarUp(g, ruin)).toBe(false);
  finishCleanse(g, ruin);
  expect(ruin.purified).toBe(true);
});
