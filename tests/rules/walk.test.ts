// 人の歩き方（設計書 §31）：行き先は、いつも人が立てる場所で渡す（建物の中を指せば、そばの立てる所へずらす）・
// 長く近づけなければ諦める・建物の角や柵をすり抜けない・戸口の前の立つ所から中に入る・うろつく行き先は立てる所から選ぶ。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Task } from '../../src/game/types';
import { GRID_W, CELL } from '../../src/game/constants';
import { residentPassable, standCell, cellCenter, N_BUILDING } from '../../src/world/nav';
import { N_WALL, N_BLOCK } from '../../src/world/world';
import { isStanding } from '../../src/game/buildings';
import * as Residents from '../../src/game/residents';
import * as Body from '../../src/game/body';
import { HUNT_PICK } from '../../src/game/wildlife';
import * as Growth from '../../src/game/growth';
import * as Village from '../../src/game/village';
import { dayLen } from '../../src/game/time';
import { newGame, teleport, toDay, jumpToDusk, run, noRaids, standSpot, fieldSpot, STEP, clearFallen, setNav } from '../helpers/game';

const GIVE_UP = Residents.GIVE_UP_SEC;

/** 主人公でない、集落の大人を一人。外に出して、腹を満たしておく。 */
function someone(g: Game): Resident {
  const r = g.rOf(g.home).find((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'priest' && o.job !== 'watchman')!;
  Residents.leave(g, r);
  r.satiety = 100;
  return r;
}

/**
 * 野で、まわり（半径 rad グリッド）がすべて人の通れるマスの、真ん中のグリッド。木や岩は誰も通れないので、
 * 木と岩のほかは開けた所を探し、そこの木と岩を片付ける。
 */
function openCell(g: Game, rad = 14, far = 700): { gx: number; gy: number } {
  const w = g.world;
  const f = fieldSpot(g, g.home, far);
  const fx = Math.floor(f.x / CELL), fy = Math.floor(f.y / CELL);
  const open = (k: number) => residentPassable(w, k) || (w.navOwner[k] < 0 && w.propCell[k] >= 0 && ['tree', 'rock'].includes(w.props[w.propCell[k]].kind));
  for (let r = 0; r < 140; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; // 内側の輪はもう見た
        const gx = fx + dx, gy = fy + dy;
        let ok = true;
        for (let y = -rad; y <= rad && ok; y++) for (let x = -rad; x <= rad && ok; x++) ok = open(gx + x + (gy + y) * GRID_W);
        if (!ok) continue;
        const cx = gx * CELL, cy = gy * CELL, m = (rad + 2) * CELL;
        for (const p of w.props) if ((p.kind === 'tree' || p.kind === 'rock') && Math.abs(p.x - cx) < m && Math.abs(p.y - cy) < m) p.hidden = true;
        w.rebuildBaseNav();
        Village.rebuildNav(g);
        return { gx, gy };
      }
  throw new Error('開けた野が見つからない');
}

function block(g: Game, gx: number, gy: number): void {
  setNav(g, gx + gy * GRID_W, N_BUILDING);
}

/** マスの輪（半径 rad マス）を通れない地面にする（地面の作り直しでも消えない囲い。川の向こうと同じく、道がない）。 */
function moat(g: Game, gx: number, gy: number, rad: number): void {
  const w = g.world;
  for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
    if (Math.abs(x) !== rad && Math.abs(y) !== rad) continue;
    const k = gx + x + (gy + y) * GRID_W;
    setNav(g, k, N_BLOCK);
  }
  w.baseVersion++;
  w.navVersion++;
}

/** マスの中心の座標。 */
const at = (gx: number, gy: number) => ({ x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2 });

/**
 * walkTo を直に呼んで歩かせる。着いたら 'arrived'、仕事を諦めたら 'gave-up'、時間内にどちらもなければ 'walking'。
 * 歩いている間、一度でも通れないグリッドに入ったら passedWall を立てる。
 */
function walkFor(g: Game, r: Resident, x: number, y: number, sec: number, near = 4) {
  const task = r.task;
  let passedWall = false, t = 0;
  for (; t < sec; t += STEP) {
    const arrived = Residents.walkTo(g, r, x, y, STEP, near);
    if (!residentPassable(g.world, g.world.cellOf(r.x, r.y))) passedWall = true;
    if (arrived) return { end: 'arrived' as const, t, passedWall };
    if (r.task !== task) return { end: 'gave-up' as const, t, passedWall };
  }
  return { end: 'walking' as const, t, passedWall };
}

describe('人の歩き方（§31）', () => {
  test('同じ仕事で目標が少し動いた後も、地面が変われば今の位置へ経路を求め直す', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    const r = someone(g);
    const from = at(gx - 6, gy), goal = at(gx, gy);
    r.x = from.x; r.y = from.y;
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    Residents.walkTo(g, r, goal.x, goal.y, STEP);
    const old = r.pathFor;
    const x = goal.x + 2, y = goal.y - 1;
    Residents.walkTo(g, r, x, y, STEP);
    expect(r.pathFor).toBe(old); // 少し動いた目標へは、前の経路をたどる
    g.world.navVersion++;
    g.pathBudget = 0;
    Residents.walkTo(g, r, x, y, STEP);
    expect(r.pathFor).toBe(old);
    g.pathBudget = Infinity;
    Residents.walkTo(g, r, x, y, STEP);
    expect(r.pathFor).toBe(`${Math.round(x)},${Math.round(y)},${g.world.navVersion}`);
  });

  test('仕事の行き先は、建物の中を指しても、そばの立てる所になり、そこへ歩いて着く', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const from = at(gx - 6, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx, gy);
    const task = Residents.setTask(g, r, 'wander', goal.x, goal.y);
    expect(Residents.canStand(g, task.x, task.y), '行き先は立てる所').toBe(true);
    expect(g.world.cellOf(task.x, task.y)).toBe(standCell(g.world, goal.x, goal.y));
    const res = walkFor(g, r, task.x, task.y, 10);
    expect(res.end).toBe('arrived');
    expect(res.passedWall, '建物に入り込まない').toBe(false);
  });

  test('立てない所へ歩かされても、壁をすり抜けず、決まった時間のうちに諦める（歩く側で取り繕わない）', () => {
    // 以前は、行き先まで 14 より近ければ当たり判定なしで壁を抜けて着き、遠ければ壁に向かって足踏みを続けた。
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -8; y <= 8; y++) block(g, gx, gy + y);
    g.world.navVersion++;
    for (const dist of [1, 4]) {
      const r = someone(g);
      const from = at(gx - dist, gy);
      r.x = from.x; r.y = from.y;
      r.task = { kind: 'wander', phase: 0, t: 0, targetId: -1, x: 0, y: 0 };
      const goal = { x: gx * CELL + CELL - 1, y: from.y };
      const res = walkFor(g, r, goal.x, goal.y, Residents.GIVE_UP_SEC + 3);
      expect(res.passedWall, `壁に入り込まない（${dist} 升離れて）`).toBe(false);
      expect(res.end, `諦める（${dist} 升離れて）`).toBe('gave-up');
      expect(r.x).toBeLessThan(gx * CELL);
    }
  });

  test('長く近づけなければ、仕事を諦めて次を選べるようにする（決まった時間のうちに）', () => {
    // 囲いの中の行き先（立てる所だが、道がない）。囲いの外のすぐそばからは、まっすぐ歩いても壁にぶつかるだけ。
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(y) === 2) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const from = at(gx - 3, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx, gy);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, Residents.GIVE_UP_SEC + 3);
    expect(res.end).toBe('gave-up');
    expect(r.task).toBeNull();
    expect(res.passedWall, '囲いをすり抜けない').toBe(false);
  });

  test('道のない遠くの行き先へは、着いたことにせずに諦め、呼び続けても道を探し直さない', () => {
    // 以前は、道がないまま進めなくなると着いたことにして返し（呼ぶ側は離れた所から働き、戸口なら中へ飛んで入った）、
    //   呼び続けると数フレームごとに道を探し直していた。
    const g = newGame();
    const { gx, gy } = openCell(g, 18);
    moat(g, gx, gy, 6);
    const r = someone(g);
    const from = at(gx - 10, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx, gy);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, Residents.GIVE_UP_SEC + 3);
    expect(res.end, '仕事を諦める').toBe('gave-up');
    expect(res.passedWall).toBe(false);
    // 仕事のない歩み（夜に家へ・持ち場へ）のように呼び続けても、着いたことにならず、道も探し直さない。
    let arrived = false, searches = 0;
    for (let t = 0; t < 10; t += STEP) {
      if (Residents.walkTo(g, r, goal.x, goal.y, STEP)) arrived = true;
      if (g.walkNodes > 0) searches++;
    }
    expect(arrived).toBe(false);
    expect(searches).toBeLessThanOrEqual(1);
    expect(Math.hypot(r.x - goal.x, r.y - goal.y)).toBeGreaterThan(5 * CELL);
  });

  test('夜に家へ歩いて着けず待っている人は、屍者が来ても、離れる先がなければ道を探し続けず、着けない戸口へも向かい直さない', () => {
    const g = newGame();
    clearFallen(g); // 町の亡骸が夕暮れに起き上がると、逃げる先を探してしまう
    noRaids(g);
    teleport(g, g.home.x, g.home.y + 30);
    const { gx, gy } = openCell(g, 18, 300);
    jumpToDusk(g);
    const r = someone(g);
    moat(g, gx, gy, 2);
    const p = at(gx, gy);
    r.x = p.x; r.y = p.y; r.task = null;
    run(g, Residents.GIVE_UP_SEC + 2, { step: STEP });
    expect(g.homeHold.has(r.id), '家へ着けずに待っている').toBe(true);
    const u = g.spawnUndead('zombie', p.x + 5 * CELL, p.y, -1);
    u.hp = 1e6; u.spd = 0;
    let searches = 0, ran = 0, door = 0;
    run(g, 30, { step: STEP, each: () => { if (g.walkNodes > 0) searches++; if (r.task?.kind === 'flee') ran++; if (r.task && r.task.targetId >= 0) door++; } });
    expect(ran, '囲いの中に離れる先はない').toBe(0);
    expect(door, '着けない戸口へ向かい直さない').toBe(0);
    expect(searches, '道を探し続けない').toBeLessThanOrEqual(6);
    expect(r.inside).toBeNull();
    expect(Math.hypot(r.x - p.x, r.y - p.y), '囲いの外へ抜けない').toBeLessThan(3 * CELL);
  });

  test('夜に家へ歩いて着けない人は、止まった所で朝を待つ（中へ飛ばず、その夜は戸口へ向かい直さない）', () => {
    const g = newGame();
    clearFallen(g); // 町の亡骸が夕暮れに起き上がると、逃げる先を探してしまう
    noRaids(g);
    teleport(g, g.home.x, g.home.y + 30);
    const { gx, gy } = openCell(g, 18, 300);
    jumpToDusk(g);
    const r = someone(g);
    // 囲いの中に閉じ込める（家への道がない）。
    const w = g.world, ring: [number, number, number][] = [];
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const k = gx + x + (gy + y) * GRID_W; ring.push([k, w.baseNav[k], w.nav[k]]); }
    moat(g, gx, gy, 2);
    const p = at(gx, gy);
    r.x = p.x; r.y = p.y; r.task = null;
    // 諦めるまでは戸口へ向かう。
    run(g, Residents.GIVE_UP_SEC + 2, { step: STEP });
    let moving = 0, n = 0, pf = r.pathFor, replans = 0;
    run(g, 30, { step: STEP, each: () => { n++; if (r.moving) moving++; if (r.pathFor !== pf) { replans++; pf = r.pathFor; } } });
    expect(r.inside, '中へ飛ばない').toBeNull();
    expect(Math.hypot(r.x - p.x, r.y - p.y)).toBeLessThan(2 * CELL);
    expect(moving / n, '歩く姿のコマの割合').toBeLessThan(0.1);
    expect(replans, '道を探し直さない').toBe(0);
    // 朝を待っていても、逃げる時は逃げる（逃げる先へ向かう）。
    const ch = g.bOf(g.home).find((b) => b.type === 'chapel' && isStanding(b))!;
    Residents.setTask(g, r, 'flee', ch.doorX, ch.doorY, ch.id);
    const f = r.task;
    g.update(STEP, null);
    expect(r.task === f && r.moving, '逃げる先へ歩き出す').toBe(true);
    r.task = null;
    // 囲いが取り払われても、その夜は待ち、次の夜は家へ向かう。
    for (const [k, b, n] of ring) { w.baseNav[k] = b; w.nav[k] = n; }
    w.baseVersion++;
    w.navVersion++;
    run(g, 5, { step: STEP });
    expect(r.inside).toBeNull();
    toDay(g);
    jumpToDusk(g);
    expect(run(g, 60, { step: STEP, until: () => r.inside != null })).toBe(true);
  });

  test('夜番明けの朝に家へ歩いて着けない人も、止まった所で待つ（昼まで戸口へ向かい直さない）', () => {
    const g = newGame();
    noRaids(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    g.clock.t = 1;
    const { gx, gy } = openCell(g, 18, 300);
    const r = someone(g);
    if (r.job === 'watchman') r.job = 'farmer';
    g.watchServed.set(r.id, { n: 1, last: g.clock.day - 1 });
    moat(g, gx, gy, 2);
    const p = at(gx, gy);
    r.x = p.x; r.y = p.y; r.task = null;
    run(g, Residents.GIVE_UP_SEC + 2, { step: STEP });
    let moving = 0, n = 0, pf = r.pathFor, replans = 0;
    // 朝のうち（眠る間）だけ見る。
    const noon = dayLen(g.cal, g.clock.day) * 0.4;
    expect(g.clock.t + 10).toBeLessThan(noon);
    run(g, noon - g.clock.t - 1, { step: STEP, each: () => { n++; if (r.moving) moving++; if (r.pathFor !== pf) { replans++; pf = r.pathFor; } } });
    expect(r.inside, '中へ飛ばない').toBeNull();
    expect(moving / n, '歩く姿のコマの割合').toBeLessThan(0.1);
    expect(replans, '道を探し直さない').toBe(0);
  });

  test('囲いの中に倒れた獲物は、道がなければ囲いの外から拾わない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g, 18);
    moat(g, gx, gy, 10);
    const c = at(gx, gy);
    const an = { id: g.id(), kind: 'deer' as const, x: c.x, y: c.y, heading: 0, hp: 0, vx: 0, vy: 0, state: 'down' as const, t: 0, anim: 0, homeX: c.x, homeY: c.y };
    g.animals = [an];
    const r = someone(g);
    r.job = 'hunter';
    r.carrying = null as Resident['carrying'];
    const from = at(gx - 12, gy);
    r.x = from.x; r.y = from.y;
    const task = Residents.setTask(g, r, 'hunt', an.x, an.y, an.id);
    for (let t = 0; t < GIVE_UP + 5 && r.task === task; t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(r.task, '諦める').not.toBe(task);
    expect(r.carrying?.res, '拾わない').not.toBe('food');
    expect(g.animals.includes(an), '獲物は残る').toBe(true);
    expect(r.huntGaveUp?.includes(an.id), 'その日のうちは拾いに行かない').toBe(true);
  });

  test('狩人は、近づけない獲物（囲いの中）を諦めたら、その日のうちは選ばずに追い続けない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    // 囲いは、外から矢の届かない広さ（囲いの外から射て仕留めることはできる）。
    const { gx, gy } = openCell(g, 18, 400);
    moat(g, gx, gy, 10);
    const c = at(gx, gy);
    // 囲いの中の、狩りに選べる唯一の獲物（ほかの獣は除く）。
    const an = { id: g.id(), kind: 'deer' as const, x: c.x, y: c.y, heading: 0, hp: 3, vx: 0, vy: 0, state: 'idle' as const, t: 0, anim: 0, homeX: c.x, homeY: c.y };
    g.animals = [an];
    expect(Math.hypot(an.x - g.home.x, an.y - g.home.y), '狩りに選べる所').toBeLessThan(HUNT_PICK - 30);
    const r = someone(g);
    r.job = 'hunter';
    const from = at(gx - 16, gy);
    r.x = from.x; r.y = from.y;
    Residents.setTask(g, r, 'hunt', an.x, an.y, an.id);
    let chasing = 0;
    for (let t = 0; t < 45; t += STEP) {
      r.satiety = 100;
      g.animals = g.animals.filter((a) => a === an);
      an.x = c.x; an.y = c.y;
      g.update(STEP, null);
      if (r.task?.kind === 'hunt' && r.task.targetId === an.id) chasing += STEP;
    }
    // 一度追って（近づけずに諦めるまで）諦めたら、選び直さない（以前は 45 秒じゅう追い続けた）。
    expect(chasing, '一度で諦め、選び直さない').toBeLessThan(GIVE_UP + 3);
  });

  /** 清めに出た司祭を、鎮まりかけの場所の骨一つへ向かわせる（骨を弔う段から）。 */
  function priestAtBone(g: Game, bone: { x: number; y: number }, from: { x: number; y: number }) {
    const site = g.world.sites.find((o) => o.kind === 'ruin')!;
    g.siteState[site.id].calming = true;
    g.remains = g.remains.filter((o) => o.site !== site.id);
    const b = { id: g.id(), rid: -1, x: bone.x, y: bone.y, site: site.id };
    g.remains.push(b);
    const r = someone(g);
    r.job = 'priest';
    r.cleanseDay = g.clock.day;
    r.x = from.x; r.y = from.y;
    const task = Residents.setTask(g, r, 'cleanse', bone.x, bone.y, site.id);
    // 清める所は、司祭の出た所（骨のそば。骨のない時はここへ戻って清める）。
    task.phase = 1; task.t = 0; task.n = 0; task.x = from.x; task.y = from.y;
    return { r, b, task, site };
  }

  test('清めに出た司祭は、骨のそばの立つ所に着いたら弔う（骨から 10 より離れて着いても、歩く姿のまま止まらない）', () => {
    // 以前は骨との距離（10）で着いたかを見ていて、立つ所（骨の 6 下）の手前 8 で止まると、歩く姿のまま止まり続けた。
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    const c = at(gx, gy);
    const { r, b } = priestAtBone(g, c, at(gx, gy + 6));
    let stood = 0;
    for (let t = 0; t < 20 && g.remains.includes(b); t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
      if (g.remains.includes(b) && r.state === 'walk' && !r.moving) stood += STEP;
    }
    expect(g.remains.includes(b), '骨を弔った').toBe(false);
    expect(stood, '歩く姿のまま止まらない').toBeLessThan(1);
  });

  test('清めに出た司祭は、一番近い骨に手が届かなくても、手の届く別の骨を弔う', () => {
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const { r, b, task, site } = priestAtBone(g, at(gx, gy), at(gx - 5, gy));
    const open = at(gx - 11, gy);
    const far = { id: g.id(), rid: -1, x: open.x, y: open.y, site: site.id };
    g.remains.push(far);
    for (let t = 0; t < 20 && g.remains.includes(far) && r.task === task; t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(g.remains.includes(far), '手の届く骨を弔った').toBe(false);
    expect(g.remains.includes(b), '手の届かない骨は残る').toBe(true);
  });

  test('清めに出た司祭は、囲いの中の骨へ近づけずに諦めても、その骨だけを外して清めを続ける', () => {
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(y) === 2) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const { r, b } = priestAtBone(g, at(gx, gy), at(gx - 3, gy));
    for (let t = 0; t < GIVE_UP + 15 && !g.deeds.some((d) => d.kind === 'cleanse' && d.byRid === r.id); t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(g.remains.includes(b), '囲いの外から弔わない').toBe(true);
    expect(g.deeds.some((d) => d.kind === 'cleanse' && d.byRid === r.id), '清めを続ける').toBe(true);
  });

  test('清めに出た司祭は、骨のすぐ下が柵でも、ほかの側に立って弔う（骨の下の立つ所が柵の向こうにずれても、その骨を外さない）', () => {
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    // 骨を家のマスの下の端に置き、骨の 6 下を柵の列にする（骨の下から近い立つ所は、柵の向こうになる）。
    for (let x = -6; x <= 6; x++) setNav(g, gx + x + (gy + 1) * GRID_W, N_WALL);
    block(g, gx, gy);
    g.world.navVersion++;
    const bone = { x: gx * CELL + CELL / 2, y: gy * CELL + CELL - 1 };
    const { r, b } = priestAtBone(g, bone, at(gx, gy - 4));
    for (let t = 0; t < 20 && g.remains.includes(b); t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(g.remains.includes(b), '弔う').toBe(false);
    expect(r.y, '柵の手前（骨の側）から').toBeLessThan((gy + 1) * CELL);
  });

  test('清めに出た司祭は、柵越しにすぐそばの骨も外さず、柵を回り込んで骨の側から弔う', () => {
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    for (let x = -4; x <= 4; x++) setNav(g, gx + x + (gy + 1) * GRID_W, N_WALL);
    g.world.navVersion++;
    const bone = { x: gx * CELL + CELL / 2, y: gy * CELL + CELL - 1 };
    const { r, b } = priestAtBone(g, bone, { x: bone.x, y: (gy + 2) * CELL + 0.5 });
    expect(Math.hypot(r.x - bone.x, r.y - bone.y)).toBeLessThan(10);
    for (let t = 0; t < 30 && g.remains.includes(b); t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(g.remains.includes(b), '弔う').toBe(false);
    expect(r.y, '柵のこちら側（骨の側）から').toBeLessThan((gy + 1) * CELL);
  });

  test('清めに出た司祭は、手の届く所に立てない骨（塞がった所の奥）は、離れた所から弔わず、向かい続けずに清めへ移る', () => {
    const g = newGame();
    clearFallen(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g);
    // 骨のまわり 5×5 マスを塞ぎ、立つ所を骨から 3 マス（手の届かない所）にずらす。
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const c = at(gx, gy);
    const { r, b, task } = priestAtBone(g, c, at(gx - 6, gy));
    for (let t = 0; t < 30 && r.task === task; t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(r.task, '向かい続けない').not.toBe(task);
    expect(g.deeds.some((d) => d.kind === 'cleanse' && d.byRid === r.id), '清めへ移る').toBe(true);
    expect(g.remains.includes(b), '離れた所から弔わない').toBe(true);
  });

  test('行き先が壁のすぐ向こうでも、壁をすり抜けずに回り込んで着く（回り道の間は諦めない）', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -8; y <= 8; y++) block(g, gx, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    r.x = gx * CELL - 2; r.y = gy * CELL + CELL / 2;
    const goal = { x: (gx + 1) * CELL + 2, y: r.y };
    expect(Math.hypot(goal.x - r.x, goal.y - r.y)).toBeLessThan(14);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 30);
    expect(res.passedWall, '壁をすり抜けない').toBe(false);
    expect(res.end).toBe('arrived');
  });

  test('歩いている途中に壁が建って長い回り道になっても、道を進んでいる間は諦めない', () => {
    const g = newGame();
    const { gx, gy } = openCell(g, 32);
    const r = someone(g);
    const from = at(gx - 3, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx + 3, gy);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    // 数歩進んで、短い道をキャッシュさせる。
    const first = walkFor(g, r, goal.x, goal.y, 0.5);
    expect(first.end).toBe('walking');
    // 行き先の手前に長い壁が建つ（地面が変わる）。回り道は諦めるまでの時間より長くかかる。
    for (let y = -28; y <= 28; y++) block(g, gx, gy + y);
    g.world.navVersion++;
    const res = walkFor(g, r, goal.x, goal.y, 60);
    expect(res.passedWall, '壁をすり抜けない').toBe(false);
    expect(res.end).toBe('arrived');
    expect(res.t, '回り道は諦めるまでの時間より長い').toBeGreaterThan(Residents.GIVE_UP_SEC);
  });

  test('建物の角の向こうへは、角を抜けずに回って着く', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = 0; y <= 3; y++) for (let x = 0; x <= 3; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    // 角（左上）のすぐ左下から、角のすぐ右上へ。まっすぐ行けば角のマスを横切る。
    r.x = gx * CELL - 3; r.y = gy * CELL + 5;
    const goal = { x: gx * CELL + 5, y: gy * CELL - 3 };
    expect(Math.hypot(goal.x - r.x, goal.y - r.y)).toBeLessThan(14);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 10);
    expect(res.passedWall, '角を抜けない').toBe(false);
    expect(res.end).toBe('arrived');
  });

  test('家の立つ所（戸口の前の歩ける一点）へ歩けば着き、中に入れる', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    expect(house).toBeDefined();
    const spot = Residents.doorSpot(g, house);
    expect(Residents.canStand(g, spot.x, spot.y)).toBe(true);
    const from = standSpot(g, house.doorX, house.doorY + 10, 50)!;
    r.x = from.x; r.y = from.y;
    Residents.setTask(g, r, 'home', house.doorX, house.doorY, house.id);
    let arrived = false, passedWall = false;
    for (let t = 0; t < 15 && !arrived; t += STEP) {
      arrived = Residents.walkToDoor(g, r, house, STEP, 5);
      if (!residentPassable(g.world, g.world.cellOf(r.x, r.y))) passedWall = true;
    }
    expect(arrived).toBe(true);
    expect(passedWall).toBe(false);
    Residents.enter(g, r, house);
    expect(r.inside).toBe(house.id);
  });

  test('戸口の上が塞がっていても、立つ所はそばの歩ける所にずれ、そこから中に入れる', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    const k = g.world.cellOf(house.doorX, house.doorY);
    setNav(g, k, N_BUILDING);
    g.world.navVersion++;
    const spot = Residents.doorSpot(g, house);
    expect(Residents.canStand(g, spot.x, spot.y)).toBe(true);
    expect(g.world.cellOf(spot.x, spot.y)).not.toBe(k);
    const from = standSpot(g, house.doorX, house.doorY + 10, 50)!;
    r.x = from.x; r.y = from.y;
    Residents.setTask(g, r, 'home', house.doorX, house.doorY, house.id);
    let arrived = false, passedWall = false;
    for (let t = 0; t < 15 && !arrived; t += STEP) {
      arrived = Residents.walkToDoor(g, r, house, STEP, 5);
      if (!residentPassable(g.world, g.world.cellOf(r.x, r.y))) passedWall = true;
    }
    expect(arrived).toBe(true);
    expect(passedWall).toBe(false);
  });

  test('建物の中を行き先にしたうろつきは、決まった時間のうちに終わる（着くか諦める）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    expect(Residents.canStand(g, house.x, house.y), '家の真ん中には立てない').toBe(false);
    const from = standSpot(g, house.x, house.y, 60)!;
    r.x = from.x; r.y = from.y;
    const task = Residents.setTask(g, r, 'wander', house.x, house.y);
    let t = 0;
    for (; t < Residents.GIVE_UP_SEC + 10 && r.task === task && r.inside == null; t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
    }
    expect(r.task, 'うろつきが終わっている').not.toBe(task);
  });

  test('手の空いた人がうろつく行き先は、立てる所から選ぶ', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const r = someone(g);
    r.job = 'none';
    r.task = null;
    let n = 0, bad = 0;
    for (let i = 0; i < 4000 && n < 150; i++) {
      r.satiety = 100;
      r.inside = null;
      g.update(STEP, null);
      const t = r.task as Task | null;
      if (t?.kind === 'wander') {
        n++;
        if (!Residents.canStand(g, t.x, t.y)) bad++;
        r.task = null;
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(bad).toBe(0);
  });

  test('直しに向かう人は、着くまで木材を払わない（着けずに諦めて選び直すたびに払わない）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    house.hp = Math.floor(house.maxHp / 2);
    g.home.stock.wood = 999;
    // 囲いの中に閉じ込めて、直す所へは着けないようにする。
    const { gx, gy } = openCell(g);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(y) === 2) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const p = at(gx, gy);
    r.x = p.x; r.y = p.y;
    const task = Residents.setTask(g, r, 'build', house.doorX, house.doorY, house.id);
    let steps = 0;
    for (let t = 0; t < 3 && r.task === task && task.phase === 0; t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
      if (task.phase === 0) { steps++; expect(task.paid, '着く前は払わない').toBeFalsy(); }
    }
    expect(steps).toBeGreaterThan(0);
  });
});

describe('木と岩をすり抜けない（§31「見た目とマス」）', () => {
  /** 木を一本立てて、歩けるマスを作り直す。物の番号を返す。 */
  function addTree(g: Game, x: number, y: number): number {
    g.world.props.push({ kind: 'tree', variant: 0, x, y, r: 4, amount: 3 });
    g.world.rebuildBaseNav();
    Village.rebuildNav(g);
    return g.world.props.length - 1;
  }

  test('住民は木の並びをすり抜けず、回り込んで向こうへ着く', () => {
    // 以前は、住民だけが木・岩・廃墟などの物の間をすり抜けていた（主人公・アンデッド・獣は当たる）。
    const g = newGame();
    const { gx, gy } = openCell(g, 20);
    const c = at(gx, gy);
    for (let y = -48; y <= 48; y += 6) addTree(g, c.x, c.y + y);
    expect(residentPassable(g.world, g.world.cellOf(c.x, c.y)), '幹のマスは住民も通れない').toBe(false);
    const r = someone(g);
    const from = at(gx - 4, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx + 4, gy);
    Residents.setTask(g, r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 20);
    expect(res.passedWall, '木をすり抜けない').toBe(false);
    expect(res.end).toBe('arrived');
  });

  test('木を切る人は、手前が塞がっていれば、幹のそばの空いた側に立って切る', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g, 20);
    const c = at(gx, gy);
    // 左右と手前（南）に木。切る木の向こう（北）だけが空いている。
    const i = addTree(g, c.x, c.y);
    for (const [dx, dy] of [[-14, 0], [14, 0], [0, 14], [-14, 14], [14, 14]]) addTree(g, c.x + dx, c.y + dy);
    const spot = Residents.gatherSpot(g, i)!;
    expect(spot, '立つ所がある').not.toBeNull();
    expect(Residents.canStand(g, spot.x, spot.y)).toBe(true);
    expect(spot.y, '空いた北側に立つ').toBeLessThan(c.y);
    expect(Math.hypot(spot.x - c.x, spot.y - c.y), '斧の届く所').toBeLessThan(4 + 12 + 0.01);
    const r = someone(g);
    const from = at(gx - 6, gy - 6);
    r.x = from.x; r.y = from.y;
    r.carrying = null as Resident['carrying'];
    const task = Residents.setTask(g, r, 'chop', spot.x, spot.y, i);
    let passedWall = false, worked = false;
    for (let t = 0; t < 30 && r.task === task && !r.carrying; t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
      if (!residentPassable(g.world, g.world.cellOf(r.x, r.y))) passedWall = true;
      if (task.phase === 1) worked = true;
    }
    expect(passedWall, '木をすり抜けない').toBe(false);
    expect(worked, '切り始めた').toBe(true);
    expect(r.carrying?.res).toBe('wood');
  });

  test('木の幹に掛かって倒れた獲物は、そばの立てる所から拾う（届かずに諦め続けない）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g, 20);
    const c = at(gx, gy);
    addTree(g, c.x, c.y);
    // 獲物は幹のマスの下の端に倒れている。一番近い立てるマス（上）からは、幹のマスをまたいで 6 より遠い。
    const w = g.world;
    const an = { id: g.id(), kind: 'rabbit' as const, x: c.x + 5, y: c.y + 3.5, heading: 0, hp: 0, vx: 0, vy: 0, state: 'down' as const, t: 0, anim: 0, homeX: c.x, homeY: c.y };
    g.animals.push(an);
    expect(residentPassable(w, w.cellOf(an.x, an.y))).toBe(false);
    const k = standCell(w, an.x, an.y);
    expect(Math.abs(cellCenter(k).y - an.y), '立つマスから 6 より遠い').toBeGreaterThan(6);
    const r = someone(g);
    const from = at(gx + 1, gy - 6);
    r.x = from.x; r.y = from.y;
    r.carrying = null as Resident['carrying'];
    const task = Residents.setTask(g, r, 'hunt', an.x, an.y, an.id);
    for (let t = 0; t < 20 && r.task === task && !r.carrying; t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
    }
    expect(r.carrying?.res).toBe('food');
  });

  test('切り株は、建物（建てかけ・畑も）の上・柵の輪の内・人の立つ所では生え直さない（野の切り株は生え直す）', () => {
    const g = newGame();
    const w = g.world;
    const { gx, gy } = openCell(g, 24);
    const c = at(gx, gy);
    const blocked: number[] = [], field: number[] = [];
    const stump = (x: number, y: number, list: number[]) => { w.props.push({ kind: 'stump', variant: 0, x, y, r: 4, amount: 0 }); list.push(w.props.length - 1); };
    // 建てかけの畑（歩ける建物で、歩けるマスの上では建物の印がない）。
    const farm = g.addBuilding(g.home, 'farm', c.x - 60, c.y - 60, 0, false);
    expect(farm.progress).toBeLessThan(1);
    // 人が立っている所。
    const r = someone(g);
    r.x = c.x + 60; r.y = c.y - 60;
    for (let i = 0; i < 20; i++) {
      stump(farm.x + (i % 5) * 3 - 6, farm.y + ((i / 5) | 0) * 3 - 6, blocked);
      stump(g.home.x + (i % 5) * 20 - 40, g.home.y + 60 + ((i / 5) | 0) * 20, blocked); // 柵の輪の内
      stump(r.x + (i % 3) - 1, r.y + ((i / 3) | 0) % 3 - 1, blocked);
      stump(c.x + (i % 5) * 14 - 28, c.y + 40 + ((i / 5) | 0) * 14, field);
    }
    for (let d = 0; d < 30; d++) {
      r.x = c.x + 60; r.y = c.y - 60;
      Growth.onDawn(g); // 切り株から若木が生えるのは growth.ts
    }
    expect(field.some((i) => w.props[i].kind === 'tree'), '野の切り株は生え直す').toBe(true);
    expect(blocked.filter((i) => w.props[i].kind === 'tree').map((i) => `${w.props[i].x | 0},${w.props[i].y | 0}`), '生え直さない').toEqual([]);
  });

  test('拾える所に立てない倒れた獲物（深い水の中など）は、拾いに行かない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const { gx, gy } = openCell(g, 20);
    const c = at(gx, gy);
    // 獲物のまわり 5 マスを、誰も立てない所にする。
    const w = g.world;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const k = gx + x + (gy + y) * GRID_W; w.baseNav[k] = 1; w.nav[k] = 1; }
    w.baseVersion++;
    w.navVersion++;
    const an = { id: g.id(), kind: 'rabbit' as const, x: c.x, y: c.y, heading: 0, hp: 0, vx: 0, vy: 0, state: 'down' as const, t: 0, anim: 0, homeX: c.x, homeY: c.y };
    g.animals.push(an);
    const r = someone(g);
    const from = at(gx + 9, gy);
    r.x = from.x; r.y = from.y;
    const task = Residents.setTask(g, r, 'hunt', an.x, an.y, an.id);
    let t = 0;
    for (; t < 5 && r.task === task; t += STEP) { r.satiety = 100; g.update(STEP, null); }
    expect(r.task, 'すぐに諦める（12 秒歩き続けない）').not.toBe(task);
  });

  test('建物に囲まれて立つ所のなかった木も、建物が無くなれば（地面のバージョンが変わらなくても）また採りに行く', () => {
    const g = newGame();
    const r = someone(g);
    const w = g.world;
    const i = Residents.nearestProp(g, r, 'tree')!;
    expect(i).not.toBeNull();
    const p = w.props[i];
    // 木のまわりの空いたマスを、建物で塞いだことにする（歩ける所のバージョンだけが変わる）。
    const k0 = w.cellOf(p.x, p.y), gx0 = k0 % GRID_W, gy0 = (k0 / GRID_W) | 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const k = gx0 + dx + (gy0 + dy) * GRID_W;
      if (residentPassable(w, k)) w.nav[k] = N_BUILDING;
    }
    w.navVersion++;
    const base = w.baseVersion;
    expect(Residents.gatherSpot(g, i)).toBeNull();
    expect(Residents.nearestProp(g, r, 'tree')).not.toBe(i);
    // 建物が壊れて、歩ける所を作り直した。
    Village.rebuildNav(g);
    expect(w.baseVersion).toBe(base);
    expect(Residents.nearestProp(g, r, 'tree')).toBe(i);
  });

  test('まわりをすべて木に囲まれた木は、立つ所がないので採りに行かない', () => {
    const g = newGame();
    const { gx, gy } = openCell(g, 20);
    const c = at(gx, gy);
    // 14 ずつ（木どうしの一番狭い間）の 3×3 に並べると、真ん中の木のまわりのマスはすべて幹で塞がる。
    let mid = -1;
    for (let dy = -14; dy <= 14; dy += 14) for (let dx = -14; dx <= 14; dx += 14) {
      const i = addTree(g, c.x + dx, c.y + dy);
      if (!dx && !dy) mid = i;
    }
    expect(Residents.gatherSpot(g, mid)).toBeNull();
    // 角の木は外側から切れる。
    expect(Residents.gatherSpot(g, mid - 4)).not.toBeNull();
  });
});

describe('足元が塞がった人', () => {
  test('塞がった所に閉じ込められた住民は、行き先の側へ突き抜けず、いちばん近い立てるマスへ出る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = fieldSpot(g, g.home);
    const r = g.rOf(g.home).find((o) => o.alive)!;
    r.x = p.x; r.y = p.y; r.inside = null;
    // 住民の足元から西へ 7 マス、上下 3 マスを塞ぐ。いちばん近い立てるマスは東。
    const c = g.world.cellOf(r.x, r.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -7; dx <= 1; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
    // 西へ歩かせる。
    for (let i = 0; i < 200 && !residentPassable(g.world, g.world.cellOf(r.x, r.y)); i++) Residents.moveFriendly(g, r, -1, 0);
    expect(residentPassable(g.world, g.world.cellOf(r.x, r.y))).toBe(true);
    expect(r.x).toBeGreaterThan(p.x);
  });

  test('塞がった所に閉じ込められた主人公も、押した向きへ突き抜けず、いちばん近い立てるマスへ出る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = fieldSpot(g, g.home);
    teleport(g, p.x, p.y);
    const c = g.world.cellOf(g.body.x, g.body.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -7; dx <= 1; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
    for (let i = 0; i < 200 && !residentPassable(g.world, g.world.cellOf(g.body.x, g.body.y)); i++) Body.moveFriendly(g, g.body, -1, 0);
    expect(residentPassable(g.world, g.world.cellOf(g.body.x, g.body.y))).toBe(true);
    expect(g.body.x).toBeGreaterThan(p.x);
  });

  test('足元に柵が建った住民は、近い側ではなく、歩いていた向きへ柵を降りる（どちらが内か分からないので）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = fieldSpot(g, g.home);
    const r = g.rOf(g.home).find((o) => o.alive)!;
    r.x = p.x; r.y = p.y; r.inside = null;
    // 足元の縦一列を柵にし、その東の 1 マスを塞ぐ（いちばん近い立てるマスは西）。東へ歩かせる。
    const c = g.world.cellOf(r.x, r.y);
    for (let dy = -3; dy <= 3; dy++) { setNav(g, c + dy * GRID_W, N_WALL); setNav(g, c + dy * GRID_W + 1, N_BLOCK); }
    for (let i = 0; i < 200 && !residentPassable(g.world, g.world.cellOf(r.x, r.y)); i++) Residents.moveFriendly(g, r, 1, 0);
    expect(residentPassable(g.world, g.world.cellOf(r.x, r.y))).toBe(true);
    expect(r.x).toBeGreaterThan(p.x);
  });
});
