// 通しの流れ：遠征 → 落として拾う → 持ち帰る → 鍛冶場で剣を打つ → 祭壇の主を討つ → 浄化（設計書 §5・§20）。
// 一つ一つの決まりは rules/ で確かめる。ここでは、それらが一続きに繋がっているかだけを見る。
import { expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import type { Site } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import { newGame, run, teleport, toDay, guard, fighter, walk, guardsOf, finishCleanse, sourceApproach } from '../helpers/game';

const STEP = 1 / 30;

/** a から b の手前（斬りかかれる所）まで、まっすぐ歩いて行ける（間に木や岩がない）。 */
function clearLine(g: Game, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  for (let d = 0; d < l - 20; d += 2) if (!Residents.canStand(g, a.x + ((b.x - a.x) * d) / l, a.y + ((b.y - a.y) * d) / l)) return false;
  return true;
}

/**
 * 廃村の外の、真ん中と根を張った番人（穢れの樹。向こうからは来ない）へまっすぐ歩いて行ける所（試しの操作は回り道を探さないので）。
 * 行ける向きのうち、樹にいちばん近い所を選ぶ（最初に見つかった向きだと、廃村の向こう側から樹まで歩く間に試しの時間が尽きることがある）。
 */
function openApproach(g: Game, s: Site): { x: number; y: number } {
  const trees = guardsOf(g, s).filter((u) => u.kind === 'tree');
  let best: { x: number; y: number } | null = null, bestD = Infinity;
  for (let a = 0; a < 6.3; a += 0.05) {
    const at = { x: s.x + Math.cos(a) * (s.r + 60), y: s.y + Math.sin(a) * (s.r + 60) };
    if (!clearLine(g, at, s) || !trees.every((u) => clearLine(g, at, u))) continue;
    const d = trees.length ? trees.reduce((m, u) => Math.min(m, Math.hypot(u.x - at.x, u.y - at.y)), Infinity) : 0;
    if (d < bestD) { bestD = d; best = at; }
  }
  if (!best) throw new Error('廃村へまっすぐ入れる向きがない');
  return best;
}

test('遠征から浄化まで、一続きに進められる', () => {
  const g = newGame();
  // ほかの集落の騎士や見張りが祭壇に挑みに行けない廃村（夜のうちに先に砕かれないように。§26 J）。そのうち自分の集落にいちばん近い物。
  const ruin = g.world.sites
    .filter((s) => s.kind === 'ruin' && g.settlements.every((o) => o === g.home || Math.hypot(o.x - s.x, o.y - s.y) >= Miasma.REACH_R))
    .sort((a, b) => Math.hypot(a.x - g.home.x, a.y - g.home.y) - Math.hypot(b.x - g.home.x, b.y - g.home.y))[0];
  const defend = (input?: () => ReturnType<ReturnType<typeof fighter>>) => ({ step: STEP, input: () => { guard(g); return input ? input() : null; } });

  // 廃村の番人を片付け、瓦礫を漁って鉄を上限まで運ぶ。
  toDay(g);
  const at0 = openApproach(g, ruin);
  teleport(g, at0.x, at0.y);
  run(g, 1);
  // 番人が出てから、樹へもまっすぐ行ける所へ移る。
  const at = openApproach(g, ruin);
  teleport(g, at.x, at.y);
  const fight = fighter(g, undefined, STEP);
  run(g, 60, { ...defend(fight), until: () => guardsOf(g, ruin).every((u) => u.kind === 'tree') });
  // 樹は根を張って動かない。ほかの番人と戦って動いた後は、樹へまっすぐ行ける所へ移り直す（試しの操作は回り道を探さない）。
  const at2 = openApproach(g, ruin);
  teleport(g, at2.x, at2.y);
  const fight2 = fighter(g, undefined, STEP);
  // 途中で湧いた屍者とも戦うので、樹を倒し終えるまでの時間には幅を持たせる。
  run(g, 120, { ...defend(fight2), until: () => guardsOf(g, ruin).length === 0 });
  expect(guardsOf(g, ruin)).toHaveLength(0);
  g.undead = g.undead.filter((u) => u.kind !== 'sourcelord');
  for (const { p, i } of g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id).slice(0, 4)) {
    run(g, 1, defend());
    g.undead = g.undead.filter((u) => u.kind !== 'sourcelord'); // 祭壇の近くの山では主がまた現れるので、掘る前に除く
    teleport(g, p.x, p.y + 6);
    if (Ex.startSalvage(g, i)) break;
    run(g, Ex.SALVAGE_TIME + 0.5, defend());
  }
  expect(Ex.carried(g)).toBe(Ex.CARRY_MAX);

  // 鉄を落とし、拾い直して持ち帰り、納める（倒れれば一生が終わるので、倒れて落とす所は rules/knight.test.ts で見る）。
  Ex.dropCarried(g);
  expect(g.drops).toHaveLength(1);
  teleport(g, g.drops[0].x, g.drops[0].y);
  Ex.pickDrop(g, g.drops[0].id);
  const iron0 = g.home.stock.iron;
  teleport(g, g.home.x, g.home.y + 30);
  run(g, 0.5);
  expect(g.home.stock.iron).toBe(iron0 + Ex.CARRY_MAX);

  // 夜を越し、鍛冶場を建てて鉄の剣を打ってもらう。
  run(g, 400, { ...defend(), until: () => !g.night });
  g.home.stock.wood += 200; g.home.stock.stone += 120; g.home.stock.iron += 80; g.home.stock.food += 60;
  // 鍛冶場は住民が倉庫と人手のそろった時に建てるので、ここでは建て上がった物を置く（建つまでを待つのは smithy.test）。
  const spot = findSpot(g, g.home, 'smithy')!;
  Residents.completed(g, g.addBuilding(g.home, 'smithy', spot.x, spot.y, 0, true), null);
  run(g, 300, { ...defend(), until: () => Ex.hasBlacksmith(g, g.home) });
  expect(Ex.hasBlacksmith(g, g.home)).toBe(true);
  // 聖堂の剣を返した者として、鉄の剣を打ってもらう（鍛冶場で打つところまでを見るため）。
  g.body.gear.sword = 0;
  Ex.orderForge(g, g.home, 'sword', 1);
  expect(run(g, 900, { ...defend(), until: () => g.body.gear.sword === 1 })).toBe(true);

  // 剣を手に祭壇の主を討ち、骸を火に送って、浄化まで仕上げる。
  while (g.night) run(g, 5, defend());
  toDay(g);
  const near = sourceApproach(g, ruin, Ex.LORD_WAKE + 10);
  teleport(g, near.x, near.y);
  run(g, 3, { step: STEP, input: () => walk(g, near.dx, near.dy, { x: ruin.sourceX, y: ruin.sourceY }), until: () => !!Ex.lordOf(g, ruin.id) });
  const lord = Ex.lordOf(g, ruin.id)!;
  expect(lord).toBeDefined();
  const hit = fighter(g, () => (lord.deadT <= 0 ? lord : null), STEP);
  expect(run(g, 240, { ...defend(hit), until: () => !Ex.lordOf(g, ruin.id) })).toBe(true);
  run(g, 60, { ...defend(fighter(g, undefined, STEP)), until: () => !g.undead.some((u) => u.leash === ruin.id && u.deadT <= 0 && u.burnT <= 0) });
  run(g, 1, defend());
  expect(Miasma.sourceUp(g, ruin)).toBe(false);
  const rm = g.siteState[ruin.id].remains!;
  teleport(g, rm.x, rm.y + 12);
  Ex.startPyre(g, ruin);
  run(g, Ex.PYRE_LIGHT_TIME + Miasma.PYRE_TIME + 2, defend());
  expect(g.siteState[ruin.id].remains ?? null).toBeNull();
  expect(g.siteState[ruin.id].scorch).toHaveLength(1);
  finishCleanse(g, ruin);
  expect(ruin.purified).toBe(true);
});
