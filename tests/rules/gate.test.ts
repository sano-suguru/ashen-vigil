// 門は昼に開き、夜に閉ざす（設計書 §31）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import * as Gate from '../../src/game/gate';
import * as Events from '../../src/game/events';
import * as Travel from '../../src/game/travel';
import * as UndeadSys from '../../src/game/undead';
import { isGate } from '../../src/game/buildings';
import { CELL, GRID_W } from '../../src/game/constants';
import { findTarget, promptText, toggleGate } from '../../src/interact';
import { N_FREE, N_GATE, N_WALL } from '../../src/world/world';
import { cellCenter, wallBetween } from '../../src/world/nav';
import * as Residents from '../../src/game/residents';
import { ringR } from '../../src/game/ring';
import { addAdults, fencedOf, knightOf, jumpToDawn, jumpToDusk, newGame, noRaids, reload, run, teleport, toDay, walk } from '../helpers/game';

/** 柵の村と、その建ち上がった門。主人公をそばに置いて、住民一人ずつ動かす集落にする。 */
function gateOf(g: Game): { s: Settlement; b: Building } {
  const s = fencedOf(g);
  const b = g.bOf(s).find((o) => isGate(o.type) && o.progress >= 1 && !o.broken)!;
  expect(b, '柵の村に門がある').toBeTruthy();
  teleport(g, s.x, s.y);
  return { s, b };
}

/** 門のマスの値（どれも同じはず）。 */
function cellsOf(g: Game, b: Building): number[] {
  return g.gateCells.get(b.id)!.map((k) => g.world.nav[k]);
}

/** 門の外側（集落の中心から遠い側）・内側の、門の真ん中から d 離れた地点。 */
function side(s: Settlement, b: Building, d: number): { x: number; y: number } {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy);
  return { x: b.x + (ox / l) * d, y: b.y + (oy / l) * d };
}

/** 門のそばの誰も立っていない所へ主人公をどける。 */
function away(g: Game, s: Settlement): void {
  g.body.x = s.x;
  g.body.y = s.y;
}

describe('門の開け閉め（§31）', () => {
  test('門は夜明けに開き、日暮れに閉まる。開いている門のマスは誰でも通れ、閉じた門のマスは通れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    expect(b.open).toBe(true);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
    jumpToDusk(g);
    run(g, 3);
    expect(b.open).toBe(false);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
    jumpToDawn(g);
    expect(b.open).toBe(true);
    // 門は重く、開き切るまでは通れない。
    expect(cellsOf(g, b).every((v) => v === N_GATE), '開け始めはまだ通れない').toBe(true);
    run(g, Gate.SWING.open.open + 0.2);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
  });

  test('戸は時間をかけて動く：開ける途中・閉める途中のフレームがあり、閉め始めたらもう通れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    expect(Gate.gateLook(g, b)).toBe(2);
    Gate.setOpen(g, b, false);
    expect(cellsOf(g, b).every((v) => v === N_GATE), '閉め始めたら通れない').toBe(true);
    run(g, Gate.SWING.open.shut / 2);
    const mid = Gate.gateLook(g, b);
    expect(mid, '閉める途中のフレーム').toBeGreaterThanOrEqual(3);
    run(g, Gate.SWING.open.shut);
    expect(Gate.gateLook(g, b)).toBe(0);
    Gate.setOpen(g, b, true);
    run(g, Gate.SWING.open.open / 2);
    expect(Gate.gateLook(g, b), '開ける途中の絵').toBeGreaterThanOrEqual(3);
    expect(cellsOf(g, b).every((v) => v === N_GATE), '開き切るまで通れない').toBe(true);
    run(g, Gate.SWING.open.open);
    expect(Gate.gateLook(g, b)).toBe(2);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
  });

  test('開け閉めでは住民の道を引き直さない（歩けるマスのバージョンは変わらない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { b } = gateOf(g);
    const v = g.world.navVersion;
    Gate.setOpen(g, b, false);
    Gate.setOpen(g, b, true);
    expect(g.world.navVersion).toBe(v);
  });

  test('昼は、主人公は開いた門を通って集落に入れる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    const out = side(s, b, 20);
    g.body.x = out.x; g.body.y = out.y;
    const dx = s.x - b.x, dy = s.y - b.y, l = Math.hypot(dx, dy);
    run(g, 1.5, { input: () => walk(g, dx / l, dy / l) });
    expect(Math.hypot(g.body.x - s.x, g.body.y - s.y)).toBeLessThan(ringR(s) - 8);
  });

  test('開いた門でも、通れるのは戸の幅だけ。両脇の門柱のあたりは柵と同じく通れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    const w = g.world;
    const door = g.gateCells.get(b.id)!;
    expect(door.length, '戸のマスがある').toBeGreaterThan(0);
    expect(door.every((k) => w.nav[k] === N_FREE)).toBe(true);
    // 門のマスのうち戸でない所（門柱）は、開いていても塞がっている。
    const posts: number[] = [];
    for (let k = 0; k < w.navOwner.length; k++) if (w.navOwner[k] === b.id && !door.includes(k)) posts.push(k);
    expect(posts.length, '門柱のマスがある').toBeGreaterThan(0);
    expect(posts.every((k) => w.nav[k] === N_WALL)).toBe(true);
    // 門柱のマスへ外からまっすぐ（マスの並びに沿って）歩いても、そこで止まる。
    let nx = -Math.sin(b.rot), ny = Math.cos(b.rot);
    if (nx * (s.x - b.x) + ny * (s.y - b.y) < 0) { nx = -nx; ny = -ny; }
    const sx = Math.abs(nx) >= Math.abs(ny) ? Math.sign(nx) : 0, sy = sx === 0 ? Math.sign(ny) : 0;
    const step = sx + sy * GRID_W;
    const post = posts.find((k) => w.nav[k - step] === N_FREE && w.nav[k - 2 * step] === N_FREE)!;
    expect(post, '外から歩いて当たれる門柱').toBeDefined();
    const pc = cellCenter(post);
    g.body.x = pc.x - sx * 2 * CELL; g.body.y = pc.y - sy * 2 * CELL;
    run(g, 1.5, { input: () => walk(g, sx, sy) });
    expect(w.cellOf(g.body.x, g.body.y), '門柱の手前で止まる').toBe(post - step);
    // 戸のマスなら通れる。
    const through = door.find((k) => w.nav[k - step] === N_FREE && w.nav[k + step] === N_FREE);
    expect(through, '前後が空いた戸のマス').toBeDefined();
    const dc = cellCenter(through!);
    g.body.x = dc.x - sx * 2 * CELL; g.body.y = dc.y - sy * 2 * CELL;
    run(g, 1.5, { input: () => walk(g, sx, sy) });
    expect((g.body.x - dc.x) * sx + (g.body.y - dc.y) * sy, '戸を抜けて内に入る').toBeGreaterThan(CELL);
  });

  test('開いた門の門柱に突き当たったアンデッドは、門をかじらない。閉じた門ならかじる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    const w = g.world;
    const door = g.gateCells.get(b.id)!;
    let post = -1;
    for (let k = 0; k < w.navOwner.length && post < 0; k++) if (w.navOwner[k] === b.id && !door.includes(k)) post = k;
    expect(post, '門柱のマスがある').toBeGreaterThanOrEqual(0);
    const pc = cellCenter(post);
    expect(UndeadSys.blockingWall(g, pc.x, pc.y), '開いた門').toBeNull();
    Gate.setOpen(g, b, false);
    expect(UndeadSys.blockingWall(g, pc.x, pc.y), '閉じた門').toBe(b);
    expect(UndeadSys.blockingWall(g, cellCenter(door[0]).x, cellCenter(door[0]).y), '閉じた戸').toBe(b);
  });

  test('夜の閉じた門は、主人公も通れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const out = side(s, b, 20);
    g.body.x = out.x; g.body.y = out.y;
    const dx = s.x - b.x, dy = s.y - b.y, l = Math.hypot(dx, dy);
    run(g, 1.5, { input: () => walk(g, dx / l, dy / l) });
    expect(Math.hypot(g.body.x - s.x, g.body.y - s.y)).toBeGreaterThan(ringR(s));
  });

  test('門の前の F は、内からは「門を開ける／閉める」。夜に開ければ、閉めるまでアンデッドも通れる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    // 門の内に立つ。
    const inn = side(s, b, -9);
    g.body.x = inn.x; g.body.y = inn.y;
    const t = findTarget(g);
    expect(t?.kind).toBe('gate');
    expect(promptText(t!, g).text).toBe('F：門を開ける');
    // 閉じている時の、門の外からのフローフィールドの遠さ（門を壊す手間が乗る）。
    g.flowDirty = true;
    UndeadSys.computeFlow(g, s);
    const probe = side(s, b, 24);
    const shut = g.flows.get(s.id)!.costAt(g.world, probe.x, probe.y);
    expect(toggleGate(g, b)).toContain('闇の者も');
    expect(b.open).toBe(true);
    run(g, Gate.SWING.open.open + 0.1);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
    expect(promptText(findTarget(g)!, g).text).toBe('F：門を閉める');
    UndeadSys.computeFlow(g, s);
    const open = g.flows.get(s.id)!.costAt(g.world, probe.x, probe.y);
    expect(open).toBeLessThan(shut - 10);
    // 屍者は開いた門を壊さずに通り抜けて入ってくる。
    const u = g.spawnUndead('zombie', probe.x, probe.y, -1);
    u.sid = s.id;
    u.hp = 1e6;
    const hp = b.hp;
    // 主人公が門のそばの内にいる間は開いたまま（離れれば見張りが閉める。§45）。門の戸口からはどいて立つ。
    const by = side(s, b, -40);
    g.body.x = by.x; g.body.y = by.y;
    // 門のそばの見張りは真ん中へどける（屍者が戸口で見張りと斬り合って止まらず、通り抜けるかを見る）。
    const clearGate = () => { for (const r of g.rOf(s)) if (Math.hypot(r.x - b.x, r.y - b.y) < 80) { r.x = s.x; r.y = s.y; } };
    run(g, 6, { until: () => Math.hypot(u.x - s.x, u.y - s.y) < ringR(s) - 12, each: () => { g.body.x = by.x; g.body.y = by.y; g.body.hp = g.body.maxHp; clearGate(); } });
    expect(Math.hypot(u.x - s.x, u.y - s.y)).toBeLessThan(ringR(s) - 12);
    expect(b.hp).toBe(hp);
    // 閉めると、また壊さないと通れない。
    u.deadT = 2;
    run(g, 3);
    Gate.setOpen(g, b, false);
    run(g, 0.2);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
  });

  test('夜に主人公が開けた門は、主人公が門から離れたら見張りが閉める（§45）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const inn = side(s, b, -9);
    g.body.x = inn.x; g.body.y = inn.y;
    toggleGate(g, b);
    expect(b.open).toBe(true);
    // そばにいる間は開いたまま。
    run(g, 3, { each: () => { g.body.x = inn.x; g.body.y = inn.y; } });
    expect(b.open).toBe(true);
    // 離れれば閉まる。
    away(g, s);
    run(g, 1);
    expect(b.open).toBe(false);
  });

  test('夜、閉じた門の外からは開けられず、叩いて見張りに少しだけ開けてもらう', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const out = side(s, b, 9);
    g.body.x = out.x; g.body.y = out.y;
    const t = findTarget(g);
    expect(t?.kind).toBe('gate');
    expect(promptText(t!, g).text).toBe('F：門を叩く');
    expect(toggleGate(g, b)).toContain('叩いた');
    expect(b.open, '門は開け放たれない').toBe(false);
    // 閂を外し、片戸が開き切るまでは通れない。
    run(g, Gate.KNOCK_DELAY + Gate.SWING.ajar.open - 0.2);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
    run(g, 0.4);
    expect(g.gateAjar.has(b.id)).toBe(true);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
    // 歩いて入れる。通ったら閉まる。
    const dx = s.x - b.x, dy = s.y - b.y, l = Math.hypot(dx, dy);
    run(g, 1.5, { input: () => walk(g, dx / l, dy / l) });
    expect(Math.hypot(g.body.x - s.x, g.body.y - s.y)).toBeLessThan(ringR(s) - 8);
    run(g, Gate.CALL_AJAR_TIME + 2);
    expect(cellsOf(g, b).every((v) => v === N_GATE), '通った後は閉まる').toBe(true);
  });

  test('住民が一人もいない集落の閉じた門は、外からも開けられる（閂を掛ける者がいない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    Gate.setOpen(g, b, false);
    for (const r of g.rOf(s)) r.alive = false;
    g.residentsChanged();
    run(g, 2);
    const out = side(s, b, 9);
    g.body.x = out.x; g.body.y = out.y;
    expect(promptText(findTarget(g)!, g).text).toBe('F：門を開ける');
  });

  test('門の中に誰かいる間は閉まらず、出たら閉まる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    g.body.x = b.x; g.body.y = b.y;
    toggleGate(g, b);
    expect(b.open).toBe(false);
    run(g, 0.5);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
    away(g, s);
    run(g, 0.2);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
  });

  test('夜に遅れて戻る住民は、見張りが少しだけ開けて通し、通ったらすぐ閉める。少し開いている間はアンデッドも通れる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const [r] = addAdults(g, s, 1);
    const out = side(s, b, 30);
    r.x = out.x; r.y = out.y; r.task = null; r.inside = null;
    let ajar = false;
    let undeadOk = false;
    run(g, 40, {
      each: () => {
        if (g.gateAjar.has(b.id)) {
          ajar = true;
          // 少し開いている間、門のマスはアンデッドにも通れる。
          if (cellsOf(g, b).every((v) => v === N_FREE)) undeadOk = true;
        }
      },
      until: () => r.inside != null,
    });
    expect(r.inside, '家に帰り着いた').not.toBeNull();
    expect(ajar).toBe(true);
    expect(undeadOk).toBe(true);
    expect(b.open).toBe(false);
    run(g, 3);
    expect(cellsOf(g, b).every((v) => v === N_GATE), '通った後は閉まる').toBe(true);
  });

  test('夜に門の外へ出された感染者も、開けてもらって外の小屋へ行ける（閉じた門で道が切れない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const [r] = addAdults(g, s, 1);
    // 集落の中心から、外の小屋へ歩かせる（門を通らないと出られない）。
    r.x = s.x; r.y = s.y + 10; r.task = null; r.inside = null;
    r.infectedDay = g.clock.day;
    r.exiled = g.clock.day;
    const shed = Events.shedOf(g, s);
    const reached = run(g, 60, { until: () => Math.hypot(r.x - shed.x, r.y - shed.y) < 12 });
    expect(reached).toBe(true);
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeGreaterThan(ringR(s));
  });

  test('夜に近くの集落へ逃げ込む旅人も、門を開けてもらって聖堂に入れる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const [r] = addAdults(g, s, 1);
    const far = g.settlements.find((o) => o.id !== s.id && !o.fallen)!;
    Travel.startTrip(g, r, 'wanderer', far, far.x, far.y);
    const out = side(s, b, 40);
    r.x = out.x; r.y = out.y;
    const reached = run(g, 60, { until: () => r.trip?.shelter === s.id });
    expect(reached).toBe(true);
  });

  test('夜の見張りは、柵の外の敵のために門を開けさせない（門越しには槍も届かない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const [r] = addAdults(g, s, 1);
    r.job = 'watchman';
    const at = side(s, b, -16);
    r.x = at.x; r.y = at.y; r.task = null; r.inside = null;
    const p = side(s, b, 34);
    const u = g.spawnUndead('zombie', p.x, p.y, -1);
    u.sid = s.id;
    u.hp = 1e6;
    let opened = false;
    run(g, 4, { each: () => { if (g.gateAjar.has(b.id) || g.gateKnock.has(b.id)) opened = true; } });
    expect(opened).toBe(false);
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeLessThan(ringR(s));
    expect(u.hp, '閉じた門越しには当たらない').toBe(1e6);
  });

  test('夜の NPC の騎士は、柵の外の敵に門を開けさせて打って出る（門越しには斬らない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const n = knightOf(g, s)!;
    const inn = side(s, b, -20);
    n.x = inn.x; n.y = inn.y; n.path = []; n.pathFor = '';
    const p = side(s, b, 40);
    const u = g.spawnUndead('zombie', p.x, p.y, -1);
    u.sid = s.id;
    u.hp = 1e6;
    let opened = false, hitThrough = false;
    const hp0 = u.hp;
    let last = u.hp;
    run(g, 10, {
      each: () => {
        if (g.gateAjar.has(b.id)) opened = true;
        // 傷を負ったこのフレームに、騎士と屍者の間に柵か閉じた門があれば、壁越しに斬ったことになる。
        if (u.hp < last && wallBetween(g.world, n.x, n.y, u.x, u.y)) hitThrough = true;
        last = u.hp;
      },
      until: () => u.hp < hp0,
    });
    expect(opened, '門を開けさせた').toBe(true);
    expect(hitThrough, '閉じた門越しには斬らない').toBe(false);
    expect(u.hp, '開けた門から出て斬り合った').toBeLessThan(hp0);
  });

  test('門のすぐ外に群れがいる夜は、NPC の騎士が打って出ようとしても門を開けない（外から戻る者には開ける）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const n = knightOf(g, s)!;
    const inn = side(s, b, -20);
    n.x = inn.x; n.y = inn.y; n.path = []; n.pathFor = '';
    const foes = [34, 44, 54].map((d) => {
      const p = side(s, b, d);
      const u = g.spawnUndead('zombie', p.x, p.y, -1);
      u.sid = s.id; u.hp = 1e6;
      return u;
    });
    const pin = () => foes.forEach((u, i) => { const p = side(s, b, 34 + i * 10); u.x = p.x; u.y = p.y; });
    let opened = false;
    run(g, 6, { each: () => { pin(); if (g.gateAjar.has(b.id) || g.gateKnock.has(b.id)) opened = true; } });
    expect(Gate.besieged(g, b)).toBe(true);
    expect(opened, '群れの前で門を開けない').toBe(false);
    expect(Math.hypot(n.x - s.x, n.y - s.y), '騎士は柵の内に留まる').toBeLessThan(ringR(s));
    // 外から戻る者（打って出る者でない）が突き当たれば、群れがいても開ける（締め出さない）。
    Gate.knock(g, b.id);
    for (let i = 0; i < 20; i++) { Gate.knock(g, b.id); Gate.update(g, 1 / 20); }
    expect(g.gateAjar.has(b.id)).toBe(true);
  });

  test('ほかの者のために少し開けた門も、群れの前へ打って出る者のためには開けたままにしない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    // 外から戻る者が叩いて、門が少し開き切るまで待つ。
    for (let i = 0; i < 200 && !(g.gateAjar.has(b.id) && Gate.passableNow(g, b)); i++) { Gate.knock(g, b.id); Gate.update(g, 1 / 20); }
    expect(Gate.passableNow(g, b)).toBe(true);
    for (const d of [34, 44, 54]) { const p = side(s, b, d); g.spawnUndead('zombie', p.x, p.y, -1).sid = s.id; }
    expect(Gate.besieged(g, b)).toBe(true);
    // 柵の内から門へ歩く打って出る者は、開いた門を開けたままにさせない（そのうち閉まる）。
    const inn = side(s, b, -10), out = side(s, b, 10);
    for (let i = 0; i < 200 && g.gateAjar.has(b.id); i++) { Gate.knockAhead(g, inn.x, inn.y, out.x - inn.x, out.y - inn.y, 1 / 20, true); Gate.update(g, 1 / 20); }
    expect(g.gateAjar.has(b.id), '閉まった').toBe(false);
  });

  test('住民が一人もいない集落の門は、誰も開けない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    for (const r of g.rOf(s)) { r.alive = false; }
    g.residentsChanged();
    for (let i = 0; i < 40; i++) { Gate.knock(g, b.id); Gate.update(g, 1 / 20); }
    expect(g.gateAjar.has(b.id)).toBe(false);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
  });

  test('開け閉めは保存に残る（主人公が昼に閉めた門は、読み込み直しても閉じたまま）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    Gate.setOpen(g, b, false);
    run(g, 0.2);
    const g2 = reload(g);
    run(g2, 0.2);
    const b2 = g2.building(b.id)!;
    expect(b2.open).toBe(false);
    expect(g2.gateCells.get(b2.id)!.every((k) => g2.world.nav[k] === N_GATE)).toBe(true);
  });

  test('動かない記録（NPC の騎士の住民の記録・数字で動かす集落の住民）が門の上にあっても、日暮れに門は閉まる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    const rec = g.rOf(s).find((o) => o.job === 'knight')!;
    expect(rec, '柵の村に NPC の騎士がいる').toBeTruthy();
    const c = cellCenter(g.gateCells.get(b.id)![0]);
    rec.x = c.x; rec.y = c.y; rec.inside = null;
    jumpToDusk(g);
    run(g, 1);
    expect(cellsOf(g, b).every((v) => v === N_GATE)).toBe(true);
  });

  test('続いて通る者がいれば、少し開けた門は開けたまま（一人ずつ開け閉めしない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const people = addAdults(g, s, 2);
    people.forEach((r, i) => { const p = side(s, b, 30 + i * 16); r.x = p.x; r.y = p.y; r.task = null; r.inside = null; });
    let opens = 0, was = false;
    run(g, 40, {
      each: () => { const now = g.gateAjar.has(b.id); if (now && !was) opens++; was = now; },
      until: () => people.every((r) => r.inside != null),
    });
    expect(people.every((r) => r.inside != null)).toBe(true);
    expect(opens).toBe(1);
  });

  test('何人が同時に突き当たっても、開くまでの間は同じ（半秒ほど）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    let frames = 0;
    while (!g.gateAjar.has(b.id) && frames < 100) {
      for (let i = 0; i < 4; i++) Gate.knock(g, b.id);
      Gate.update(g, 1 / 20);
      frames++;
    }
    expect(frames / 20).toBeGreaterThanOrEqual(Gate.KNOCK_DELAY - 0.06);
  });

  test('開けさせずに歩く者は、閉じた門の前で止まる（門を抜けず、道も引き直さない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    jumpToDusk(g);
    run(g, 2);
    const [r] = addAdults(g, s, 1);
    const inn = side(s, b, -14);
    r.x = inn.x; r.y = inn.y; r.task = null; r.inside = null;
    const to = side(s, b, 8);
    const keys = new Set<string>();
    for (let i = 0; i < 60; i++) {
      Residents.walkTo(g, r, to.x, to.y, 1 / 20, 4, false);
      if (i > 5) keys.add(r.pathFor ?? '');
    }
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeLessThan(Math.hypot(b.x - s.x, b.y - s.y));
    expect(keys.size, '道を引き直さない').toBe(1);
    expect(g.gateAjar.has(b.id) || g.gateKnocked.has(b.id)).toBe(false);
  });

  test('住民が一人もいない集落の門は、日暮れに閉めない（夜に旅人が門の前で立ち尽くさない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    for (const r of g.rOf(s)) r.alive = false;
    g.residentsChanged();
    jumpToDusk(g);
    run(g, 1);
    expect(b.open).toBe(true);
    expect(cellsOf(g, b).every((v) => v === N_FREE)).toBe(true);
  });

  test('閉め待ちの門の中に人がいるまま読み込み直しても、閉じ込めない（出てから閉まる）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = gateOf(g);
    away(g, s);
    const [r] = addAdults(g, s, 1);
    const c = cellCenter(g.gateCells.get(b.id)![0]);
    r.x = c.x; r.y = c.y; r.task = null; r.inside = null;
    Gate.setOpen(g, b, false);
    expect(g.gatePending.has(b.id)).toBe(true);
    const g2 = reload(g);
    g2.update(1 / 20, null);
    const r2 = g2.resident(r.id)!;
    const k = g2.world.cellOf(r2.x, r2.y);
    expect(g2.gateCells.get(b.id)!.includes(k), 'まだ門の中にいる').toBe(true);
    expect(g2.world.nav[k]).toBe(N_FREE);
    expect(g2.gatePending.has(b.id)).toBe(true);
  });
});
