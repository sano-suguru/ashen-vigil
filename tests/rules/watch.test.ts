// 住民の夜の守り（設計書 §36）：夜番の割り当てと交代、見張り台・石段から登って弓で射る、警鐘、大工の継ぎはぎ、夜番の朝。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Resident, Settlement } from '../../src/game/types';
import { isGate, isWall, setChapelTier, WOOD_CHAPEL } from '../../src/game/buildings';
import { ringLv, ringR, TOWER_INSET } from '../../src/game/ring';
import { N_BUILDING, N_FREE, cellCenter, findPath, openCell, residentPassable, standCell, wallBetween } from '../../src/world/nav';
import { chapelOf } from '../../src/game/settlement';
import { damageBuilding } from '../../src/game/village';
import * as Watch from '../../src/game/watch';
import * as Residents from '../../src/game/residents';
import * as Motion from '../../src/game/motion';
import { dayLen } from '../../src/game/time';
import { GRID_W } from '../../src/game/constants';
import { addAdults, campOf, fencedOf, jumpToDawn, jumpToDusk, newGame, noRaids, run, teleport, toDay } from '../helpers/game';
import * as UndeadSys from '../../src/game/undead';
import { W_BOW } from '../../src/game/height';

/** 主人公のそばの（住民を一人ずつ動かす）柵の村。大人を足し（五人目からは見張りが混じる）、夜の襲撃は止める。 */
function village(g: Game, adults = 4): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, adults);
  teleport(g, s.x, s.y);
  run(g, 1);
  expect(g.detailed.has(s.id)).toBe(true);
  return s;
}

/** 門でない、立っている柵の一枚。 */
function fenceOf(g: Game, s: Settlement): Building {
  return g.bOf(s).find((b) => isWall(b.type) && !isGate(b.type) && b.progress >= 1 && !b.broken)!;
}

/** 柵の真ん中から外向きに d 離れた所（d < 0 なら内側）。 */
function side(s: Settlement, b: { x: number; y: number }, d: number): { x: number; y: number } {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy);
  return { x: b.x + (ox / l) * d, y: b.y + (oy / l) * d };
}

/** 今夜の夜番を、この人たちに決める。 */
function setDuty(g: Game, s: Settlement, rs: Resident[]): void {
  g.watchDuty.set(s.id, { day: g.clock.day, rids: rs.map((r) => r.id) });
}

describe('夜番の割り当て（§36）', () => {
  test('柵の村では、輪の段に応じた数から見張りを引いた数の大人が夜番に立つ', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const watchmen = g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15).length;
    const duty = Watch.dutyOf(g, s);
    expect(duty.length).toBe(Math.max(0, Watch.POSTS[ringLv(s)] - watchmen));
    for (const id of duty) expect(Watch.canWatch(g, g.resident(id)!)).toBe(true);
  });

  test('二晩続けては立たない（交代で立つ）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const first = Watch.dutyOf(g, s);
    expect(first.length).toBeGreaterThan(0);
    const watchmen = new Set(g.rOf(s).filter((r) => r.job === 'watchman').map((r) => r.id));
    jumpToDawn(g);
    // 夜明けに欠けた見張りを埋めると夜番が要らなくなるので、この試しでは見張りを増やさない。
    for (const r of g.rOf(s)) if (r.job === 'watchman' && !watchmen.has(r.id)) r.job = 'gatherer';
    jumpToDusk(g);
    const second = Watch.dutyOf(g, s);
    expect(second.length).toBeGreaterThan(0);
    for (const id of second) expect(first).not.toContain(id);
  });

  test('子ども・感染した人・見張りは夜番に立たない。白髪の人は立つ（§33：老いても体は衰えない）', () => {
    const g = newGame();
    const s = village(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    expect(Watch.canWatch(g, { ...r, age: 12 })).toBe(false);
    expect(Watch.canWatch(g, { ...r, age: 40, greyDay: 1 })).toBe(true);
    expect(Watch.canWatch(g, { ...r, infectedDay: 1 })).toBe(false);
    expect(Watch.canWatch(g, { ...r, job: 'watchman' })).toBe(false);
  });
});

/** 今夜の夜番を一人決め、その持ち場（見張り台の梯子の下）に立たせる。 */
function atTower(g: Game, s: Settlement): { r: Resident; tower: Building } {
  const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
  expect(tower, '柵の村に見張り台がある').toBeTruthy();
  jumpToDusk(g);
  const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
  setDuty(g, s, [r]);
  const post = Watch.postOf(g, s, r);
  expect(Watch.perchAt(g, s, post.x, post.y)?.reach).toBe(Watch.TOWER_REACH);
  r.x = post.x; r.y = post.y;
  return { r, tower };
}

/** 動かない、倒れない屍者。 */
function dummy(g: Game, at: { x: number; y: number }): Game['undead'][number] {
  const u = g.spawnUndead('zombie', at.x, at.y, -1);
  u.hp = 1e6; u.spd = 0;
  return u;
}

describe('日暮れの鐘で持ち場へ（§36）', () => {
  test('夜番・見張りは、持ち場に就いたら昼の仕事（建てる・弔うなど）を置き、その道具を持ったまま持ち場へ行かない。逃げる仕事は残す', () => {
    const g = newGame();
    const s = village(g, 6);
    toDay(g);
    // 日暮れの鐘の後（夜番が持ち場へ向かい始める）、夜になる前。夜になれば昼の仕事は消える（Residents.onDusk）。
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 30);
    const rs = g.rOf(s).filter((r) => r.alive && r.age >= 15 && r.job !== 'knight' && r.id !== g.heroRid);
    const duty = rs.filter((r) => r.job !== 'watchman').slice(0, 2);
    const watchman = rs.find((r) => r.job === 'watchman');
    setDuty(g, s, duty);
    const guards = watchman ? [...duty, watchman] : duty;
    const house = g.bOf(s).find((b) => b.type === 'house')!;
    for (const kind of ['build', 'rite'] as const) {
      for (const r of guards) {
        r.inside = null;
        r.task = { kind, phase: 1, t: 0, targetId: house.id, x: r.x, y: r.y };
        r.state = 'work'; r.moving = false;
      }
      run(g, 0.2);
      for (const r of guards) {
        expect(r.task?.kind, `${r.job} ${kind}`).not.toBe(kind);
        if (r.inside == null && !g.watchPerch.has(r.id)) expect(Motion.holdOf(g, r), `${r.job} ${kind}`).toBeUndefined();
      }
    }
    // 警鐘で退く途中の逃げる仕事は残る。
    const r = duty[0];
    Residents.setTask(g, r, 'flee', house.doorX, house.doorY, house.id);
    run(g, 0.05);
    expect(r.task?.kind).toBe('flee');
  });
});

describe('荷を担いだまま（§36）', () => {
  test('運んでいた荷を担いだまま持ち場に就いた夜番は、持ち場に着いたら下ろして蓄えに足し、頭上に荷を載せたまま立たない', () => {
    const g = newGame();
    const s = village(g, 6);
    toDay(g);
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 30);
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.job !== 'watchman' && o.job !== 'knight' && o.id !== g.heroRid)!;
    setDuty(g, s, [r]);
    r.inside = null;
    const post = Watch.postOf(g, s, r);
    // 蓄えから遠い所（持ち場の側の柵の内）に立たせ、木材を担がせる。
    r.x = post.x + (s.x - post.x) * 0.15; r.y = post.y + (s.y - post.y) * 0.15;
    r.carrying = { res: 'wood', amt: 7 };
    // 下ろした 1 フレームの蓄えの増え方を見る（ほかの人も蓄えを使うので、全体の差では見ない）。
    let before = s.stock.wood;
    run(g, 20, { each: () => { before = s.stock.wood; }, until: () => !r.carrying });
    expect(r.carrying).toBeNull();
    expect(s.stock.wood - before).toBe(7);
    expect(Math.hypot(r.x - post.x, r.y - post.y)).toBeLessThan(30);
  });

  test('持ち場へ着く前に継ぎはぎに掛かった夜番の大工も、荷を下ろしてから直す（担いだまま一晩直さない）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.job === 'carpenter' && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    s.stock.wood = 50;
    const post = Watch.postOf(g, s, r);
    const store = g.bOf(s).find((b) => b.type === 'storehouse');
    const far = (o: { x: number; y: number }, x: number, y: number, d: number) => Math.hypot(o.x - x, o.y - y) > d;
    // 持ち場からも蓄えからも遠い柵を傷ませ、その内側に立たせる。
    const b = g.bOf(s).find((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken
      && far(o, post.x, post.y, 120) && (!store || far(o, store.doorX, store.doorY, 120)))!;
    expect(b).toBeTruthy();
    b.hp = b.maxHp * 0.3;
    const p = side(s, b, -16);
    r.inside = null; r.x = p.x; r.y = p.y;
    r.carrying = { res: 'stone', amt: 4 };
    run(g, 20, { until: () => r.state === 'work' });
    expect(r.state).toBe('work');
    expect(r.carrying).toBeNull();
    expect(Math.hypot(r.x - post.x, r.y - post.y)).toBeGreaterThan(60);
  });

  test('警鐘で持ち場でない破れ目へ駆けつけた夜番も、着いたら荷を下ろす（担いだまま破れ目に立たない）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.job !== 'watchman' && o.job !== 'knight' && o.job !== 'carpenter' && o.id !== g.heroRid && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    const post = Watch.postOf(g, s, r);
    const store = g.bOf(s).find((b) => b.type === 'storehouse');
    // 持ち場からも蓄えからも遠い柵の内側で警鐘を鳴らし続ける。
    const b = g.bOf(s).find((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken
      && Math.hypot(o.x - post.x, o.y - post.y) > 120 && (!store || Math.hypot(o.x - store.doorX, o.y - store.doorY) > 120))!;
    const at = side(s, b, -16);
    const from = side(s, b, -50); // 蓄えから遠い所から駆けつける
    r.inside = null; r.x = from.x; r.y = from.y;
    r.carrying = { res: 'stone', amt: 4 };
    const ring = () => { const a = g.watchAlarm.get(s.id); if (a) { a.x = at.x; a.y = at.y; a.quiet = 0; } else g.watchAlarm.set(s.id, { x: at.x, y: at.y, quiet: 0 }); };
    run(g, 30, { each: ring, until: () => !r.moving && Math.hypot(r.x - at.x, r.y - at.y) < 40 });
    expect(Math.hypot(r.x - at.x, r.y - at.y)).toBeLessThan(40);
    expect(r.carrying).toBeNull();
    expect(Math.hypot(r.x - post.x, r.y - post.y)).toBeGreaterThan(60);
  });

  test('深手で聖堂へ退く夜番は、担いでいた荷を置いて退く（担いだまま聖堂に籠もらない）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.job !== 'watchman' && o.job !== 'knight' && o.id !== g.heroRid && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    const post = Watch.postOf(g, s, r);
    r.inside = null; r.x = post.x; r.y = post.y;
    r.hp = 5;
    r.carrying = { res: 'stone', amt: 4 };
    run(g, 0.1);
    expect(r.carrying).toBeNull();
  });

  test('担いでいた荷を蓄えに納める前に、次の荷（木を切った木材）を持っても、前の荷は消えずに蓄えに足される', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.alive && o.age >= 18 && o.job !== 'watchman' && o.job !== 'knight' && o.id !== g.heroRid)!;
    let best = -1, bd = 1e9;
    g.world.props.forEach((p, i) => {
      if (p.kind !== 'tree' || p.amount <= 0) return;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < bd) { bd = d; best = i; }
    });
    const p = g.world.props[best];
    r.inside = null;
    r.x = p.x; r.y = p.y + 7;
    r.task = { kind: 'chop', phase: 1, t: 5.4, targetId: best, x: p.x, y: p.y + 6 };
    r.carrying = { res: 'stone', amt: 3 }; // 昨日の荷
    const stone = s.stock.stone;
    run(g, 1, { until: () => r.carrying?.res === 'wood' }); // 切り終えるのは、次に斧が当たった時（一振りは 0.8 秒）
    expect(r.carrying?.res).toBe('wood');
    expect(s.stock.stone).toBe(stone + 3);
  });
});

describe('高い所から（§36）', () => {
  test('見張り台は柵の内側にぴったり接して建ち、梯子は集落の真ん中を向く', () => {
    const g = newGame();
    const s = village(g);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    expect(Math.hypot(tower.x - s.x, tower.y - s.y)).toBeCloseTo(ringR(s) - TOWER_INSET, -1);
    expect(Math.hypot(tower.doorX - s.x, tower.doorY - s.y)).toBeLessThan(Math.hypot(tower.x - s.x, tower.y - s.y) - 15);
  });

  test('見張り台の上の夜番は、柵の外の屍者を弓で射る（槍の届かない遠くまで）', () => {
    const g = newGame();
    const s = village(g);
    const { r, tower } = atTower(g, s);
    const out = side(s, tower, 60); // 柵に近づいた敵（遠くの敵は引きつけて待つ。§45）
    const u = dummy(g, out);
    const hp0 = u.hp;
    let arrows = 0;
    run(g, 8, { each: () => { u.x = out.x; u.y = out.y; if (g.fx.some((f) => f.kind === 'arrow')) arrows++; } });
    expect(Watch.perchOf(g, r)).not.toBeNull();
    expect(arrows).toBeGreaterThan(0);
    expect(u.hp).toBeLessThan(hp0);
  });

  test('梯子を登るには時間がかかり、登っている間は射らず、下から噛まれる', () => {
    const g = newGame();
    const s = village(g);
    const { r, tower } = atTower(g, s);
    const u = dummy(g, side(s, tower, 100));
    const hp0 = u.hp;
    run(g, Watch.LADDER_TIME * 0.5);
    expect(Watch.aloft(g, r)).toBe(true);
    expect(Watch.perchOf(g, r)).toBeNull();
    expect(Watch.poseOf(g, r)!.z).toBeGreaterThan(0);
    expect(u.hp).toBe(hp0);
    const h0 = r.hp;
    Residents.hurtResident(g, r, 5, 'zombie');
    expect(r.hp).toBeLessThan(h0);
    run(g, Watch.LADDER_TIME);
    expect(Watch.perchOf(g, r)).not.toBeNull();
  });

  test('見張り台の登り口が5マス先にずれる時も、その足元から8未満なら登れる', () => {
    const g = newGame(), s = fencedOf(g), w = g.world;
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    const door = w.cellOf(tower.doorX, tower.doorY);
    w.baseNav.fill(N_FREE);
    w.baseVersion++;
    w.nav.fill(N_BUILDING);
    // 戸口の東5マス目から先だけを、閉じ込められない広さまで空ける。
    w.nav.fill(N_FREE, door + 5, door + 25);
    const foot = cellCenter(door + 5);
    expect(Watch.perchAt(g, s, foot.x + 7.99, foot.y)?.bid).toBe(tower.id);
    expect(Watch.perchAt(g, s, foot.x + 8, foot.y)).toBeNull();
    // 立てるマスがなければ、元の戸口が登り口になる。
    w.nav.fill(N_BUILDING);
    expect(Watch.perchAt(g, s, tower.doorX, tower.doorY)?.bid).toBe(tower.id);
  });

  test('同じ登り口では先に建てた見張り台を選び、建て増し・破損・完成・撤去をすぐに反映する', () => {
    const g = newGame();
    const s = village(g);
    const first = g.bOf(s).find((b) => b.type === 'watchtower')!;
    const climb = () => Watch.perchAt(g, s, first.doorX, first.doorY)?.bid;
    expect(climb()).toBe(first.id);
    // 選ぶ順を確かめるため、同じ場所にもう一つ置く。
    const second = g.addBuilding(s, 'watchtower', first.x, first.y, first.rot, false);
    first.broken = true;
    expect(climb()).toBeUndefined();
    second.progress = 1;
    expect(climb()).toBe(second.id);
    first.broken = false;
    expect(climb()).toBe(first.id);
    g.removeBuilding(first);
    expect(climb()).toBe(second.id);
  });

  test('梯子は台の方を向いて縦に登り、石段は進む方を向いて歩いて上がる（描く姿）', () => {
    const g = newGame();
    const s = village(g);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    const perch = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    expect(perch.ladder).toBeTruthy();
    const at = { x: perch.foot.x, y: perch.foot.y };
    g.watchPerch.set(r.id, { at, perch, h: 0.05, up: true });
    expect(Watch.climbLook(g, r)!.ladder).toBeNull(); // 梯子の下へ歩いていく
    g.watchPerch.set(r.id, { at, perch, h: 0.3, up: true });
    const lo = Watch.climbLook(g, r)!, p0 = Watch.poseOf(g, r)!;
    expect(lo.ladder).toBeGreaterThan(0);
    // 台の方を向く。
    const toTower = Math.atan2(tower.y - perch.foot.y, tower.x - perch.foot.x);
    expect(Math.cos(lo.face - toTower)).toBeGreaterThan(0.9);
    g.watchPerch.get(r.id)!.h = 0.7;
    const p1 = Watch.poseOf(g, r)!;
    // 梯子の上では、横へはほとんど動かずに高さだけが上がる。
    expect(p1.z - p0.z).toBeGreaterThan(Math.hypot(p1.x - p0.x, p1.y - p0.y) * 5);
    expect(Watch.climbLook(g, r)!.ladder).toBeGreaterThan(lo.ladder!);
    g.watchPerch.get(r.id)!.h = 1;
    expect(Watch.climbLook(g, r)).toBeNull(); // 登り切って立っている

    // 石段は梯子の姿にならず、登る時と降りる時で向きが逆になる。
    const b = g.bOf(s).find((o) => o.type === 'palisade' && o.ring != null && o.ring % 2 === 0 && o.progress >= 1)!;
    b.type = 'stonewall';
    g.navDirty = true;
    run(g, 0.2);
    const st = Watch.perchAt(g, s, ...standXY(g, Watch.stairOf(b).foot))!;
    expect(st.ladder).toBeUndefined();
    g.watchPerch.set(r.id, { at: { x: st.foot.x, y: st.foot.y }, perch: st, h: 0.4, up: true });
    const upL = Watch.climbLook(g, r)!;
    expect(upL.ladder).toBeNull();
    g.watchPerch.get(r.id)!.up = false;
    expect(Math.cos(Watch.climbLook(g, r)!.face - upL.face)).toBeLessThan(-0.9);
    g.watchPerch.delete(r.id);
  });

  test('夜が明けると、梯子を時間をかけて降りてから家へ帰る', () => {
    const g = newGame();
    const s = village(g);
    const { r } = atTower(g, s);
    run(g, Watch.LADDER_TIME + 1);
    expect(Watch.perchOf(g, r)).not.toBeNull();
    const at = { x: r.x, y: r.y };
    jumpToDawn(g);
    expect(Watch.aloft(g, r)).toBe(true);
    run(g, Watch.LADDER_TIME + 0.5);
    expect(Watch.aloft(g, r)).toBe(false);
    expect(Math.hypot(r.x - at.x, r.y - at.y) < 8 || r.inside != null || r.task?.kind === 'home').toBe(true);
  });

  test('射て届かない所で警鐘が鳴れば、降りて駆けつける。届く所なら降りずに射る', () => {
    const g = newGame();
    const s = village(g);
    const { r, tower } = atTower(g, s);
    run(g, Watch.LADDER_TIME + 1);
    const p = Watch.perchOf(g, r)!;
    // 届く所の警鐘。
    const nearBy = side(s, tower, -60);
    g.watchAlarm.set(s.id, { x: nearBy.x, y: nearBy.y, quiet: 0 });
    run(g, 1);
    expect(Watch.perchOf(g, r)).not.toBeNull();
    // 輪の向こう側の警鐘。
    const far = { x: 2 * s.x - p.x, y: 2 * s.y - p.y };
    g.watchAlarm.set(s.id, { x: far.x, y: far.y, quiet: 0 });
    run(g, Watch.LADDER_TIME + 4, { each: () => { const a = g.watchAlarm.get(s.id); if (a) a.quiet = 0; else g.watchAlarm.set(s.id, { x: far.x, y: far.y, quiet: 0 }); } });
    expect(Watch.aloft(g, r)).toBe(false);
    expect(Math.hypot(r.x - p.x, r.y - p.y)).toBeGreaterThan(30);
  });

  test('石壁は一枚おきに石段があり、石段から上がった者は石壁の上から射る', () => {
    const g = newGame();
    const s = village(g);
    // テストのため、柵の一枚（区画の番号が偶数）を石壁に建て替える。
    const b = g.bOf(s).find((o) => o.type === 'palisade' && o.ring != null && o.ring % 2 === 0 && o.progress >= 1)!;
    b.type = 'stonewall';
    g.navDirty = true;
    run(g, 0.2);
    expect(Watch.hasStair(b)).toBe(true);
    const foot = Watch.stairOf(b).foot;
    const perch = Watch.perchAt(g, s, ...standXY(g, foot));
    expect(perch?.reach).toBe(Watch.WALL_REACH);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    // 持ち場を石段の下にする（石段から遠い持ち場を消し、破られた所としてこの壁を記録させる）。
    for (const t of g.bOf(s).filter((o) => o.type === 'watchtower')) t.broken = true;
    g.watchBreach.set(s.id, { x: b.x, y: b.y });
    const post = Watch.postOf(g, s, r);
    expect(Watch.perchAt(g, s, post.x, post.y)?.reach).toBe(Watch.WALL_REACH);
    r.x = post.x; r.y = post.y;
    const u = dummy(g, side(s, b, 60));
    const hp0 = u.hp;
    run(g, 8, { each: () => { const o = side(s, b, 60); u.x = o.x; u.y = o.y; } });
    expect(Watch.perchOf(g, r)?.z).toBeGreaterThan(0);
    expect(u.hp).toBeLessThan(hp0);
  });

  test('丸太の柵には上がれず、柵の外の屍者には届かない', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    const inn = side(s, b, -14);
    expect(Watch.perchAt(g, s, inn.x, inn.y)).toBeNull();
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    const out = side(s, b, 16);
    const u = dummy(g, out);
    const hp0 = u.hp;
    run(g, 6, { each: () => { u.x = out.x; u.y = out.y; r.x = inn.x; r.y = inn.y; } });
    expect(u.hp).toBe(hp0);
  });
});

/** 地面の点を、住民の立てるマスの真ん中に寄せる（perchAt に渡す形）。 */
function standXY(g: Game, p: { x: number; y: number }): [number, number] {
  const k = residentPassable(g.world, g.world.cellOf(p.x, p.y)) ? g.world.cellOf(p.x, p.y) : standCell(g.world, p.x, p.y);
  const c = cellCenter(k);
  return [c.x, c.y];
}

describe('矢と石（§36）', () => {
  test('矢の外れは原因から決まる：遠い・灯りの外・悪い天気ほど外れやすく、狩人は当てやすい', () => {
    const g = newGame();
    const s = village(g);
    const foe = { x: s.x, y: s.y };
    g.weather = 'clear';
    const near = Residents.arrowMiss(g, 'farmer', 20, 130, foe), far = Residents.arrowMiss(g, 'farmer', 125, 130, foe);
    expect(far).toBeGreaterThan(near);
    expect(Residents.arrowMiss(g, 'hunter', 125, 130, foe)).toBeLessThan(far);
    expect(Residents.arrowMiss(g, 'watchman', 125, 130, foe)).toBeLessThan(far);
    g.weather = 'storm';
    expect(Residents.arrowMiss(g, 'farmer', 125, 130, foe)).toBeGreaterThan(far);
    g.weather = 'clear';
    // 夜、灯りのない遠い所の敵は、灯りのそばの敵より外れやすい。
    jumpToDusk(g);
    run(g, 30);
    g.body.offhand = 'torch';
    const dark = { x: s.x + 2000, y: s.y + 2000 };
    expect(Residents.arrowMiss(g, 'farmer', 60, 130, dark)).toBeGreaterThan(Residents.arrowMiss(g, 'farmer', 60, 130, { x: g.body.x, y: g.body.y }));
  });

  test('外れた矢は、動く敵の後ろへ、止まった敵なら遠い時は手前・近い時は向こうへ落ちる', () => {
    const moving = { x: 100, y: 0, heading: 0, moving: true };
    expect(Residents.missSpot(0, 0, moving, 100, 130).x).toBeLessThan(100);
    const still = { x: 100, y: 0, heading: Math.PI / 2, moving: false };
    expect(Residents.missSpot(0, 0, still, 100, 130).x).toBeLessThan(100); // 遠い：手前
    expect(Residents.missSpot(0, 0, still, 40, 130).x).toBeGreaterThan(100); // 近い：向こう
  });

  test('射るたびに集落の矢が一本ずつ減る', () => {
    const g = newGame();
    const s = village(g);
    const { tower } = atTower(g, s);
    s.arrows = 30;
    const out = side(s, tower, 60);
    const u = dummy(g, out);
    run(g, 8, { each: () => { u.x = out.x; u.y = out.y; } });
    expect(s.arrows).toBeLessThan(30);
    expect(s.arrows).toBeGreaterThan(20);
  });

  test('飛んでいる矢で倒れる見込みの敵には、ほかの射手は射ない（矢を無駄にしない）', () => {
    const g = newGame();
    const s = village(g);
    const { tower } = atTower(g, s);
    s.arrows = 30;
    const out = side(s, tower, 60);
    const u = dummy(g, out);
    // 着かない（いつまでも飛んでいる）当たり矢を、敵の体力より重くして持たせ続ける。
    run(g, 8, { each: () => { u.x = out.x; u.y = out.y; g.shots = [{ t: 1, uid: u.id, w: W_BOW, hit: true, dmg: u.hp + 1, style: 'pierce', fx: u.x, fy: u.y }]; } });
    expect(s.arrows).toBe(30);
    g.shots = [];
  });

  test('矢が尽きたら、足元に取りついた敵へ石を落とし、集落の石が減る。遠くの敵には届かない', () => {
    const g = newGame();
    const s = village(g);
    const { r, tower } = atTower(g, s);
    s.arrows = 0;
    s.stock.stone = 20;
    run(g, Watch.LADDER_TIME + 0.5);
    const p = Watch.perchOf(g, r)!;
    expect(p).not.toBeNull();
    // 遠くの敵には石は届かない。
    const far = side(s, tower, 100);
    const uf = dummy(g, far);
    run(g, 4, { each: () => { uf.x = far.x; uf.y = far.y; } });
    expect(uf.hp).toBe(1e6);
    expect(s.stock.stone).toBe(20);
    // 柵の足元の敵には落とす。
    const foot = side(s, tower, 34);
    expect(Math.hypot(foot.x - p.x, foot.y - p.y)).toBeLessThan(Watch.DROP_REACH);
    const un = dummy(g, foot);
    run(g, 6, { each: () => { un.x = foot.x; un.y = foot.y; uf.x = far.x; uf.y = far.y; } });
    expect(un.hp).toBeLessThan(1e6);
    expect(s.stock.stone).toBeLessThan(20);
    expect(g.fx.some((f) => f.kind === 'arrow')).toBe(false);
  });

  test('矢も石も尽きたら、高い所から降りて地面で守る', () => {
    const g = newGame();
    const s = village(g);
    const { r } = atTower(g, s);
    run(g, Watch.LADDER_TIME + 0.5);
    expect(Watch.perchOf(g, r)).not.toBeNull();
    s.arrows = 0;
    s.stock.stone = 0;
    run(g, Watch.LADDER_TIME + 1, { each: () => { s.stock.stone = 0; } });
    expect(Watch.aloft(g, r)).toBe(false);
  });

  test('狩人は、見張り台のある集落の矢が少なければ、昼に木材から矢を作る', () => {
    const g = newGame();
    const s = village(g);
    const hunter = g.rOf(s).find((o) => o.job === 'hunter' && o.age >= 15)!;
    expect(hunter, '柵の村に狩人がいる').toBeTruthy();
    s.arrows = 0;
    s.stock.wood = 30;
    expect(Watch.wantsArrows(g, s, true)).toBe(true);
    toDay(g);
    s.arrows = 0;
    s.stock.wood = 30;
    // 木材は、ほかの住民（木こり）が同じ間に納めることもあるので、減った分だけを数える。
    let used = 0, last = s.stock.wood;
    run(g, 60, { until: () => (s.arrows ?? 0) >= Watch.ARROWS_PER_WOOD, each: () => { if (s.stock.wood < last) used += last - s.stock.wood; last = s.stock.wood; } });
    if (s.stock.wood < last) used += last - s.stock.wood;
    expect(s.arrows).toBeGreaterThanOrEqual(Watch.ARROWS_PER_WOOD);
    expect(used).toBeGreaterThan(0);
  });
});

describe('高い所にいる者を襲う敵（§36）', () => {
  /** 見張り台の上に立った夜番。 */
  function perched(g: Game): { s: Settlement; r: Resident } {
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    const post = Watch.postOf(g, s, r);
    r.x = post.x; r.y = post.y;
    run(g, 3);
    expect(Watch.perchOf(g, r)).not.toBeNull();
    return { s, r };
  }

  test('柵の内に入った屍者に足元まで来られても、見張り台の上は噛まれない', () => {
    const g = newGame();
    const { r } = perched(g);
    const u = g.spawnUndead('zombie', r.x + 10, r.y, -1);
    u.hp = 1e6;
    const hp0 = r.hp;
    run(g, 10, { each: () => { u.x = r.x + 10; u.y = r.y; } });
    expect(r.hp).toBe(hp0);
    expect(r.infectedDay).toBeUndefined();
  });

  test('鴉は見張り台の上にも届く', () => {
    const g = newGame();
    const { r } = perched(g);
    const hp0 = r.hp;
    Residents.hurtResident(g, r, 4, 'crow');
    expect(r.hp).toBeLessThan(hp0);
    const hp1 = r.hp;
    Residents.hurtResident(g, r, 12, 'zombie');
    expect(r.hp).toBe(hp1);
  });

  test('見張り台の上で鴉につつかれた住民は、地面と同じくのけぞり、間もなく戻る', () => {
    const g = newGame();
    const { r } = perched(g);
    expect(Motion.recoiling(r)).toBe(false);
    Residents.hurtResident(g, r, 4, 'crow');
    expect(Motion.recoiling(r)).toBe(true);
    run(g, 0.3);
    expect(Motion.recoiling(r)).toBe(false);
  });
});

describe('警鐘（§36）', () => {
  test('夜に柵が破られると警鐘が鳴り、夜番は破れ目へ駆けつけ、近くの家の子どもは聖堂へ移る', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    const ch = chapelOf(g, s)!;
    expect(ch).toBeTruthy();
    // 破れ目のそばの家に子どもを住まわせる。
    const near = side(s, b, -70);
    const house = g.addBuilding(s, 'house', near.x, near.y, 0, true);
    const kid = g.makeResident(s.id, 'f', 8, 'none', 'born', house.doorX, house.doorY);
    g.residentsChanged();
    house.occupants.push(kid.id);
    kid.inside = house.id;
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    run(g, 1);
    damageBuilding(g, b, b.hp + 1);
    expect(b.broken).toBe(true);
    expect(Watch.alarmOf(g, s)).not.toBeNull();
    const d0 = Math.hypot(r.x - b.x, r.y - b.y);
    run(g, 2);
    expect(kid.task?.kind === 'flee' || kid.inside === ch.id).toBe(true);
    run(g, 8);
    expect(Math.hypot(r.x - b.x, r.y - b.y)).toBeLessThan(Math.max(30, d0 - 20));
  });

  test('警鐘が鳴ると、夜番でない大人も家から起きて破れ目へ駆けつけ、警鐘が止めば家へ戻る', () => {
    const g = newGame();
    const s = village(g, 6);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    run(g, 1);
    const duty = Watch.dutyOf(g, s);
    // 夜番ではなく、家に籠もっている、夜番に立てる大人。
    const sleeper = g.rOf(s).find((o) => Watch.canWatch(g, o) && !duty.includes(o.id) && o.inside != null && o.inside === o.homeId)!;
    expect(sleeper).toBeTruthy();
    expect(Watch.onWatch(g, sleeper)).toBe(false);
    damageBuilding(g, b, b.hp + 1);
    expect(Watch.alarmOf(g, s)).not.toBeNull();
    expect(Watch.onWatch(g, sleeper)).toBe(true);
    const d0 = Math.hypot(sleeper.x - b.x, sleeper.y - b.y);
    run(g, 8);
    expect(sleeper.inside).toBeNull();
    expect(Math.hypot(sleeper.x - b.x, sleeper.y - b.y)).toBeLessThan(Math.max(40, d0 - 20));
    // 警鐘が止んだら（柵の内に敵がいないまま静かな時が過ぎたら）、家へ戻る。
    const a = g.watchAlarm.get(s.id)!;
    a.quiet = Watch.ALARM_QUIET;
    run(g, 1);
    expect(Watch.alarmOf(g, s)).toBeNull();
    expect(Watch.onWatch(g, sleeper)).toBe(false);
    run(g, 30, { until: () => sleeper.inside != null });
    expect(sleeper.inside).not.toBeNull();
  });

  test('警鐘で起きた大人は、一撃受けたら聖堂へ退き、その夜はもう起こされない', () => {
    const g = newGame();
    const s = village(g, 6);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    run(g, 1);
    const duty = Watch.dutyOf(g, s);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && !duty.includes(o.id) && o.inside != null && o.inside === o.homeId)!;
    damageBuilding(g, b, b.hp + 1);
    run(g, 2);
    expect(Watch.onWatch(g, r)).toBe(true);
    // 飢えなどで体力が少し減っても、一撃ではないので退かない。
    r.hp -= 0.5;
    run(g, 0.5);
    expect(Watch.onWatch(g, r)).toBe(true);
    Residents.hurtResident(g, r, 5, 'skeleton');
    run(g, 0.5);
    expect(Watch.onWatch(g, r)).toBe(false);
    const ch = chapelOf(g, s)!;
    expect(r.task?.kind === 'flee' && r.task.targetId === ch.id || r.inside === ch.id).toBe(true);
    // 警鐘が止んで、同じ夜にまた鳴っても、もう起こされない。
    g.watchAlarm.get(s.id)!.quiet = Watch.ALARM_QUIET;
    run(g, 1);
    expect(Watch.alarmOf(g, s)).toBeNull();
    Watch.raise(g, s, b.x, b.y);
    expect(Watch.onWatch(g, r)).toBe(false);
  });

  test('警鐘で起きた大人は、一人では敵に斬りかからずに下がって待ち、ほかの守り手（起きた大人も）がそばに来れば数で囲んで叩く', () => {
    const g = newGame();
    const s = village(g, 6);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    setDuty(g, s, []);
    g.undead.length = 0;
    // 家に入った大人が二人そろうまで待つ（日暮れに家へ歩く間）。
    run(g, 30, { until: () => g.rOf(s).filter((o) => o.job !== 'watchman' && Watch.canWatch(g, o) && o.inside != null && o.inside === o.homeId).length >= 2 });
    // 起きる大人を一人だけにし、見張りはいなくして、騎士は遠ざけ、主人公は聖堂に入れる。
    for (const o of g.rOf(s)) if (o.job === 'watchman') o.job = 'farmer';
    const pair = g.rOf(s).filter((o) => Watch.canWatch(g, o) && o.inside != null && o.inside === o.homeId).slice(0, 2);
    expect(pair.length).toBe(2);
    const [r, mate] = pair;
    for (const o of g.rOf(s)) if (o !== r && o.age >= 15) o.hp = 40;
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 2000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    damageBuilding(g, b, b.hp + 1);
    expect(Watch.onWatch(g, r)).toBe(true);
    expect(Watch.onWatch(g, mate)).toBe(false);
    // 起きた大人が破れ目のそばまで来たら、破れ目の方へ間合いの少し内（下がって待つ遠さより近い所）に屍者を置く。
    //   屍者は攻め返さず動かない（斬りかかるかだけを見る）。
    expect(run(g, 15, { until: () => Math.hypot(r.x - b.x, r.y - b.y) < 100 })).toBe(true);
    const l0 = Math.hypot(b.x - r.x, b.y - r.y);
    const at = { x: r.x + ((b.x - r.x) / l0) * 45, y: r.y + ((b.y - r.y) / l0) * 45 };
    const z = UndeadSys.spawn(g, 'zombie', at.x, at.y, -1);
    z.hp = z.maxHp = 9999;
    const hold = { each: () => { z.cooldown = 99; z.attackT = 0; z.x = at.x; z.y = at.y; } };
    run(g, 6, hold);
    expect(z.hp).toBe(9999);
    expect(Math.hypot(r.x - z.x, r.y - z.y)).toBeLessThan(120);
    // もう一人起きた大人が屍者のそばに来れば、二人で囲んで叩く。
    mate.hp = 100;
    if (mate.inside != null) Residents.leave(g, mate);
    // 屍者の、待っている大人の側に置く。
    const l = Math.hypot(r.x - at.x, r.y - at.y);
    mate.x = at.x + ((r.x - at.x) / l) * 20; mate.y = at.y + ((r.y - at.y) / l) * 20;
    g.watchRoused.get(s.id)!.set(mate.id, false);
    run(g, 6, hold);
    expect(z.hp).toBeLessThan(9999);
  });

  test('警鐘で起きた大人が二人、動かない屍者の前で間合いの外に待っていれば、互いを加勢と見て一緒に寄って叩く（待ち合ったままにならない）', () => {
    const g = newGame();
    const s = village(g, 6);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    setDuty(g, s, []);
    g.undead.length = 0;
    // 家に入った大人が二人そろうまで待つ（日暮れに家へ歩く間）。
    run(g, 30, { until: () => g.rOf(s).filter((o) => o.job !== 'watchman' && Watch.canWatch(g, o) && o.inside != null && o.inside === o.homeId).length >= 2 });
    // 見張りはいなくし、騎士は遠ざけ、主人公は聖堂に入れる。起きた大人は二人だけ。
    for (const o of g.rOf(s)) if (o.job === 'watchman') o.job = 'farmer';
    const pair = g.rOf(s).filter((o) => Watch.canWatch(g, o) && o.inside != null && o.inside === o.homeId).slice(0, 2);
    expect(pair.length).toBe(2);
    for (const o of g.rOf(s)) if (!pair.includes(o) && o.age >= 15) o.hp = 40;
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 2000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    damageBuilding(g, b, b.hp + 1);
    const roused = g.watchRoused.get(s.id)!;
    for (const o of pair) {
      if (o.inside != null) Residents.leave(g, o);
      roused.set(o.id, false);
      expect(Watch.onWatch(g, o)).toBe(true);
    }
    // 柵の内側に動かない屍者を置き、二人をその内側に、屍者から待つ遠さ（FRIEND_R の外）に並べる。
    const at = side(s, b, -40);
    const z = UndeadSys.spawn(g, 'zombie', at.x, at.y, -1);
    z.hp = z.maxHp = 9999;
    const hold = { each: () => { z.cooldown = 99; z.attackT = 0; z.x = at.x; z.y = at.y; } };
    const a0 = Math.atan2(s.y - at.y, s.x - at.x);
    // 建物のマスの上には置かない（足元が塞がった者は近くの立てるマスへ出るので、待つ所がずれる）。
    pair.forEach((o, i) => {
      const sign = i ? 1 : -1;
      const a = [0.5, 0.6, 0.4, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2].map((d) => a0 + sign * d).find((a) => {
        const x = at.x + Math.cos(a) * 62, y = at.y + Math.sin(a) * 62;
        return residentPassable(g.world, g.world.cellOf(x, y)) && !wallBetween(g.world, x, y, z.x, z.y);
      });
      expect(a).toBeDefined();
      o.x = at.x + Math.cos(a!) * 62; o.y = at.y + Math.sin(a!) * 62;
    });
    expect(run(g, 4, { ...hold, until: () => z.hp < 9999 })).toBe(true);
  });

  test('警鐘を鳴らした人は、破られた柵の方角や家の主の名を叫び、続けて鳴っても同じ叫びばかりにならない', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    run(g, 1);
    const ringer = () => Watch.ringerOf(g, s)!;
    expect(ringer()).toBeTruthy();
    const said: string[] = [];
    for (let i = 0; i < 6; i++) {
      g.watchAlarm.delete(s.id);
      Watch.raise(g, s, b.x, b.y, b);
      said.push(ringer().sayText ?? "");
    }
    // 方角（北・南東など）か、近くの目印（〇〇のそば・〇〇の方）で、「柵」か「門」を言う。
    for (const t of said) expect(t).toMatch(/((北|南|東|西)|のそば|の方)の(柵|門|石壁|石の門)/);
    // 言い方はシャッフルバッグで選ぶので、同じ叫びばかりにはならない。
    expect(new Set(said).size).toBeGreaterThanOrEqual(4);
    // 家なら、その家に住む人の名。
    const house = g.bOf(s).find((o) => o.type === 'house' && g.rOf(s).some((r) => r.homeId === o.id && r.age >= 15))!;
    const owner = g.rOf(s).find((r) => r.homeId === house.id && r.age >= 15)!;
    g.watchAlarm.delete(s.id);
    Watch.raise(g, s, house.x, house.y, house);
    expect(ringer().sayText).toContain(`${owner.name}の家`);
  });

  test('主人公は警鐘の叫び手に選ばれない（主人公には勝手に叫ばせない）', () => {
    const g = newGame();
    const s = village(g);
    const first = Watch.ringerOf(g, s)!;
    expect(first).toBeTruthy();
    g.body.rid = first.id;
    const next = Watch.ringerOf(g, s);
    expect(next).toBeTruthy();
    expect(next!.id).not.toBe(first.id);
  });

  test('鐘つきが家の中にいれば、外にいる見張りが代わりに叫ぶ（家の中の吹き出しは見えない）', () => {
    const g = newGame();
    const s = village(g, 8);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    run(g, 1);
    const bell = g.rOf(s).find((r) => r.age >= 15 && r.id !== g.heroRid && r.job !== 'watchman' && r.job !== 'knight')!;
    bell.job = 'bellringer';
    bell.inside = g.bOf(s).find((o) => o.type === 'house')!.id;
    const w = g.rOf(s).find((r) => r.job === 'watchman' && r.age >= 15)!;
    w.inside = null;
    expect(Watch.ringerOf(g, s)).toBe(bell);
    expect(Watch.crierOf(g, s)).toBe(w);
    g.watchAlarm.delete(s.id);
    bell.sayText = null;
    Watch.raise(g, s, b.x, b.y, b);
    expect(bell.sayText).toBeNull();
    expect(w.sayText ?? '').not.toBe('');
    // 外にいるほかの鐘つきがいれば、見張りより先にその人が叫ぶ。
    const bell2 = g.rOf(s).find((r) => r.age >= 15 && r.id !== g.heroRid && r !== bell && r !== w && r.job !== 'watchman' && r.job !== 'knight')!;
    bell2.job = 'bellringer';
    bell2.inside = null;
    expect(Watch.crierOf(g, s)).toBe(bell2);
    bell.inside = null;
  });

  test('破れ目の近くに目立つ建物があれば、方角でなく「〇〇のそばの柵」と叫ぶ', () => {
    const g = newGame();
    const s = village(g);
    // ほかの目印（聖堂・鍛冶場・倉庫・井戸・見張り台・墓地）がいちばん遠い柵を選ぶ。
    // テストの井戸のほかに井戸があれば片付ける（同じ種類が二つあると方角を足すため）。
    for (const o of g.bOf(s).filter((o2) => o2.type === 'well')) o.hp = 0, o.broken = true;
    const marks = g.bOf(s).filter((o) => ['chapel', 'smithy', 'storehouse', 'watchtower', 'graveplot'].includes(o.type));
    const far = (o: { x: number; y: number }) => Math.min(...marks.map((m) => Math.hypot(m.x - o.x, m.y - o.y)), 1e9);
    const b = g.bOf(s).filter((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken).sort((p1, p2) => far(p2) - far(p1))[0];
    // ほかの目印は、動かした井戸（130）より遠い。
    expect(far(b)).toBeGreaterThan(140);
    jumpToDusk(g);
    run(g, 1);
    // 破れ目のすぐ内側に井戸を置く（目印）。ほかの目印はそれより遠い。
    const p = side(s, b, -40);
    g.addBuilding(s, 'well', p.x, p.y, 0, true);
    const ringer = () => Watch.ringerOf(g, s)!;
    for (let i = 0; i < 3; i++) {
      g.watchAlarm.delete(s.id);
      Watch.raise(g, s, b.x, b.y, b);
      expect(ringer().sayText).toMatch(/井戸のそばの(柵|石壁)/);
    }
    // 目印がやや遠ければ「〇〇の方」と言う。
    const well = g.bOf(s).find((o) => o.type === 'well' && Math.hypot(o.x - p.x, o.y - p.y) < 1)!;
    const q = side(s, b, -130);
    well.x = q.x; well.y = q.y;
    g.watchAlarm.delete(s.id);
    g.watchNightCried.clear();
    Watch.raise(g, s, b.x, b.y, b);
    expect(ringer().sayText).toMatch(/井戸の方の(柵|石壁)/);
  });

  test('警鐘が鳴っている間に別の所が破られたら、駆けつける所を移し、「も」で叫び直す（叫んだすぐ後と、同じ所では叫ばない）', () => {
    const g = newGame();
    const s = village(g);
    const walls = g.bOf(s).filter((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken);
    // 三つの破れ目は、輪の上で互いに離れた所（同じ所とみなされないように）。
    const b1 = walls[0];
    const byFar = (from: { x: number; y: number }) => [...walls].sort((p1, p2) => Math.hypot(p2.x - from.x, p2.y - from.y) - Math.hypot(p1.x - from.x, p1.y - from.y));
    const b2 = byFar(b1)[0];
    const b3 = walls.filter((o) => o !== b1 && o !== b2).sort((p1, p2) => Math.min(Math.hypot(p2.x - b1.x, p2.y - b1.y), Math.hypot(p2.x - b2.x, p2.y - b2.y)) - Math.min(Math.hypot(p1.x - b1.x, p1.y - b1.y), Math.hypot(p1.x - b2.x, p1.y - b2.y)))[0];
    jumpToDusk(g);
    run(g, 1);
    const ringer = () => Watch.ringerOf(g, s)!;
    const keep = { each: () => { const a = g.watchAlarm.get(s.id); if (a) a.quiet = 0; } };
    Watch.raise(g, s, b1.x, b1.y, b1);
    const first = ringer().sayText;
    expect(first).not.toMatch(/もやられた|も破られた|今度は/);
    // 叫んだすぐ後の、別の所の破れ目：駆けつける所は移るが、叫ばない。
    Watch.raise(g, s, b2.x, b2.y, b2);
    expect(Watch.alarmOf(g, s)).toEqual({ x: b2.x, y: b2.y });
    expect(ringer().sayText).toBe(first);
    // 間が空いた後の、別の所の破れ目は「も」で叫ぶ。
    run(g, 8, keep);
    Watch.raise(g, s, b3.x, b3.y, b3);
    expect(Watch.alarmOf(g, s)).toEqual({ x: b3.x, y: b3.y });
    expect(ringer().sayText).toMatch(/もやられた|も破られた|今度は/);
    // 同じ所がまた破られても、叫び直さない。
    run(g, 8, keep);
    ringer().sayText = null;
    Watch.raise(g, s, b3.x, b3.y, b3);
    expect(ringer().sayText).toBeNull();
    // 叫ばずに流した所（b2）がまた破られたら、今度は叫ぶ。
    run(g, 8, keep);
    Watch.raise(g, s, b2.x, b2.y, b2);
    expect(ringer().sayText).toMatch(/もやられた|も破られた|今度は/);
  });

  test('柵が破られたすぐ内側の家が破られたら、柵とは別の所として叫ぶ', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    const near = side(s, b, -50);
    const house = g.addBuilding(s, 'house', near.x, near.y, 0, true);
    const owner = g.makeResident(s.id, 'f', 30, 'farmer', 'founder', house.doorX, house.doorY);
    owner.homeId = house.id;
    g.residentsChanged();
    jumpToDusk(g);
    run(g, 1);
    const ringer = () => Watch.ringerOf(g, s)!;
    Watch.raise(g, s, b.x, b.y, b);
    run(g, 8, { each: () => { const a = g.watchAlarm.get(s.id); if (a) a.quiet = 0; } });
    Watch.raise(g, s, house.x, house.y, house);
    expect(ringer().sayText).toContain(`${owner.name}の家`);
  });

  test('警鐘が止んでも、同じ夜の次の破れ目は「も」で叫ぶ。夜が明ければ「も」を付けない', () => {
    const g = newGame();
    const s = village(g);
    const walls = g.bOf(s).filter((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken);
    const b1 = walls[0];
    const b2 = [...walls].sort((p1, p2) => Math.hypot(p2.x - b1.x, p2.y - b1.y) - Math.hypot(p1.x - b1.x, p1.y - b1.y))[0];
    jumpToDusk(g);
    run(g, 1);
    const ringer = () => Watch.ringerOf(g, s)!;
    Watch.raise(g, s, b1.x, b1.y, b1);
    expect(ringer().sayText).not.toMatch(/もやられた|も破られた|今度は/);
    // 警鐘が止んだ後、同じ夜の次の破れ目。
    g.watchAlarm.delete(s.id);
    Watch.raise(g, s, b2.x, b2.y, b2);
    expect(ringer().sayText).toMatch(/もやられた|も破られた|今度は/);
    // 次の夜の最初の破れ目には付けない。
    jumpToDawn(g);
    jumpToDusk(g);
    run(g, 1);
    g.watchAlarm.delete(s.id);
    Watch.raise(g, s, b1.x, b1.y, b1);
    expect(ringer().sayText).not.toMatch(/もやられた|も破られた|今度は/);
  });

  test('「中に入られた！」と叫んだすぐ後に柵が破られても、その柵を叫ぶ', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    run(g, 1);
    Watch.raise(g, s, s.x, s.y);
    expect(Watch.ringerOf(g, s)!.sayText).toMatch(/入られた|入り込まれた/);
    Watch.raise(g, s, b.x, b.y, b);
    expect(Watch.ringerOf(g, s)!.sayText).toMatch(/(柵|石壁)/);
  });

  test('昼には警鐘は鳴らない', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    expect(g.night).toBe(false);
    damageBuilding(g, b, b.hp + 1);
    expect(Watch.alarmOf(g, s)).toBeNull();
  });
});

describe('大工の継ぎはぎと、夜番の朝（§36）', () => {
  test('夜番の大工は、傷んだ柵を内側から直し、木材を使う', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.job === 'carpenter' && Watch.canWatch(g, o))!;
    expect(r).toBeTruthy();
    setDuty(g, s, [r]);
    b.hp = b.maxHp * 0.3;
    s.stock.wood = 50;
    const p = side(s, b, -16);
    r.x = p.x; r.y = p.y;
    const hp0 = b.hp;
    run(g, 20);
    expect(b.hp).toBeGreaterThan(hp0);
    expect(s.stock.wood).toBeLessThan(50);
  });

  test('内側の立つ所へ着けない柵（家と柵の間の隙間など）は、諦めたらその夜はほかの柵を直す', () => {
    // 以前は着けない柵へ一晩じゅう向かい直し、12 秒ごとに諦め続けた。
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.job === 'carpenter' && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    s.stock.wood = 50;
    const post = Watch.postOf(g, s, r);
    const fences = g.bOf(s).filter((b) => isWall(b.type) && !isGate(b.type) && b.progress >= 1 && !b.broken)
      .sort((a, b) => Math.hypot(a.x - post.x, a.y - post.y) - Math.hypot(b.x - post.x, b.y - post.y));
    const a = fences[0], b = fences.find((o) => Math.hypot(o.x - a.x, o.y - a.y) > 80)!;
    a.hp = a.maxHp * 0.3;
    b.hp = b.maxHp * 0.3;
    // a の内側の立つ所を、建物のマスの囲いで閉じる（囲いの中は空いているが、外からは入れない）。
    const w = g.world, c = side(s, a, -14), k0 = w.cellOf(c.x, c.y), gx = k0 % GRID_W, gy = (k0 / GRID_W) | 0;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      if (Math.max(Math.abs(x), Math.abs(y)) === 3) w.nav[k] = 2;
      else if (w.nav[k] !== 0 && w.navOwner[k] < 0) w.nav[k] = 0;
    }
    w.navVersion++;
    const p = side(s, a, -60);
    r.x = p.x; r.y = p.y;
    const hp0 = b.hp;
    run(g, 60, { until: () => b.hp > hp0 });
    expect(b.hp, 'ほかの柵を直した').toBeGreaterThan(hp0);
  });

  test('壊れ切った柵は、夜には継ぎはぎで直さない（急ごしらえで塞ぐだけ）', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.job === 'carpenter' && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    damageBuilding(g, b, b.hp + 1);
    s.stock.wood = 50;
    run(g, 30);
    // 塞いだ山は弱いまま。満ちるまでは直さず、木材は塞いだ分だけ使う。
    expect(b.plug).toBe(true);
    expect(b.hp).toBeLessThan(b.maxHp * 0.5);
    expect(s.stock.wood).toBe(48);
  });

  test('傷を負った夜番は、見張りより早く聖堂へ退く', () => {
    const g = newGame();
    const s = village(g);
    const ch = chapelOf(g, s)!;
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    r.hp = 55;
    run(g, 40, { until: () => r.inside === ch.id });
    expect(r.inside).toBe(ch.id);
  });

  test('昨夜の夜番は、朝のうち家で眠る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const duty = Watch.dutyOf(g, s).map((id) => g.resident(id)!);
    expect(duty.length).toBeGreaterThan(0);
    jumpToDawn(g);
    run(g, 30);
    expect(g.clock.t).toBeLessThan(dayLen(g.cal, g.clock.day) * 0.4);
    for (const r of duty) expect(r.inside != null || r.task?.kind === 'home').toBe(true);
  });
});

/** 主人公の集落の家に、大人を二人入れる（夜）。 */
function sleepersInHouse(g: Game): { a: Resident; b: Resident; house: Building } {
  const s = g.home;
  const house = g.bOf(s).find((o) => o.type === 'house' && o.progress >= 1)!;
  const [a, b] = addAdults(g, s, 2);
  for (const r of [a, b]) { Residents.leave(g, r); r.task = null; Residents.enter(g, r, house); }
  return { a, b, house };
}

describe('家の中で死霊に襲われたら（§36）', () => {
  test('家の中で死霊に啜られたら、同じ屋根の下の人と聖堂へ逃げ、叫びは近くの夜番と騎士にだけ届く', () => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const { a, b, house } = sleepersInHouse(g);
    Residents.hurtResident(g, a, 1, 'wraith');
    const ch = chapelOf(g, g.home)!;
    for (const r of [a, b]) {
      expect(r.inside).toBeNull();
      expect(r.task?.kind).toBe('flee');
      expect(r.task?.targetId).toBe(ch.id);
    }
    expect(Watch.callOf(g, g.home, house.doorX + 40, house.doorY)).not.toBeNull();
    expect(Watch.callOf(g, g.home, house.doorX + 2000, house.doorY)).toBeNull();
    // 警鐘は鳴らさない（死霊は柵の内の敵に数えない）。
    expect(Watch.alarmOf(g, g.home)).toBeNull();
  });

  test('外に屍者がうろついていれば、家を出ずに叫ぶだけ', () => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const { a, house } = sleepersInHouse(g);
    UndeadSys.spawn(g, 'zombie', house.doorX + 20, house.doorY + 20, -1);
    Residents.hurtResident(g, a, 1, 'wraith');
    expect(a.inside).toBe(house.id);
    // 叫びは届く。ただし持ち場のそばに敵がいる守り手は、持ち場を離れない。
    expect(g.watchCry.get(g.home.id)?.length).toBeGreaterThan(0);
    expect(Watch.callOf(g, g.home, house.doorX, house.doorY)).toBeNull();
  });
});

describe('叩かれている柵へ寄る（§36）', () => {
  /** 柵を一枚ずつ叩いてみて、寄る所が条件に合う最初の柵（叩いた記録は毎回消す）。 */
  function struckWhere(g: Game, s: Settlement, ok: (at: { x: number; y: number }, b: Building) => boolean): { b: Building; at: { x: number; y: number } } {
    for (const b of g.bOf(s)) {
      if (!isWall(b.type) || isGate(b.type) || b.progress < 1 || b.broken) continue;
      g.watchStruck.delete(s.id);
      Watch.onStruck(g, b);
      const at = g.watchStruck.get(s.id)![0].at;
      g.watchStruck.delete(s.id);
      if (ok(at, b)) return { b, at };
    }
    throw new Error('合う柵がない');
  }

  /** 夜番を一人決めて、持ち場に立たせる（大工は傷んだ柵を継ぎはぎしに行くので外す）。 */
  function guard(g: Game, s: Settlement): { r: Resident; post: { x: number; y: number } } {
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    setDuty(g, s, [r]);
    const post = Watch.postOf(g, s, r);
    r.x = post.x; r.y = post.y;
    return { r, post };
  }

  test('夜に外から叩かれている柵が持ち場の近くにあれば、夜番は門から出ずにその内側へ寄り、叩かれなくなれば持ち場へ戻る', () => {
    const g = newGame();
    const s = village(g);
    const { r, post } = guard(g, s);
    // 高い所の届かない、持ち場から少し離れた柵。
    const { b, at } = struckWhere(g, s, (at, b) => !Watch.perchAt(g, s, at.x, at.y) && Math.hypot(b.x - post.x, b.y - post.y) > 100 && Math.hypot(b.x - post.x, b.y - post.y) < 200);
    let outside = false;
    run(g, 20, { each: () => { if (!b.broken) damageBuilding(g, b, 0.01); if (Math.hypot(r.x - s.x, r.y - s.y) > ringR(s)) outside = true; } });
    expect(Watch.alarmOf(g, s)).toBeNull();
    expect(Math.hypot(r.x - at.x, r.y - at.y)).toBeLessThan(20);
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeLessThan(Math.hypot(b.x - s.x, b.y - s.y));
    expect(outside).toBe(false);
    // 叩かれなくなれば、しばらくして忘れ、持ち場へ戻る。
    run(g, 40, { until: () => Math.hypot(r.x - post.x, r.y - post.y) < 20 });
    expect(g.watchStruck.has(s.id)).toBe(false);
    expect(Math.hypot(r.x - post.x, r.y - post.y)).toBeLessThan(20);
  });

  test('見張りは持ち場（門の内側）から遠い柵へは寄らない。門が叩かれても記録されない（門を空けない）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const w = g.rOf(s).find((o) => o.job === 'watchman' && o.age >= 15) ?? g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    w.job = 'watchman';
    const post = Residents.postOf(g, s, w);
    w.x = post.x; w.y = post.y;
    const far = struckWhere(g, s, (_at, b) => Math.hypot(b.x - post.x, b.y - post.y) > 300).b;
    const gate = g.bOf(s).find((b) => isGate(b.type) && b.progress >= 1)!;
    run(g, 10, { each: () => { damageBuilding(g, far, 0.01); damageBuilding(g, gate, 0.01); } });
    expect(g.watchStruck.get(s.id)?.some((c) => c.bid === far.id)).toBe(true);
    expect(g.watchStruck.get(s.id)?.some((c) => c.bid === gate.id) ?? false).toBe(false);
    expect(Math.hypot(w.x - post.x, w.y - post.y)).toBeLessThan(20);
  });

  test('叩かれている柵に射て届く見張り台が近ければ、その梯子の下へ行って登る。叩かれなくなれば降りて持ち場へ戻る', () => {
    const g = newGame();
    const s = village(g, 9);
    jumpToDusk(g);
    const cand = g.rOf(s).filter((o) => Watch.canWatch(g, o) && o.job !== 'carpenter');
    // 夜番の並びを変えて、持ち場が見張り台の下ではなく、見張り台の届く柵の近くになる人を探す。
    let found: { r: Resident; post: { x: number; y: number }; b: Building; at: { x: number; y: number } } | null = null;
    for (let k = 1; k < cand.length && !found; k++) {
      setDuty(g, s, cand.slice(0, k + 1));
      const r = cand[k], post = Watch.postOf(g, s, r);
      if (Watch.perchAt(g, s, post.x, post.y)) continue;
      try {
        const hit = struckWhere(g, s, (at, b) => Watch.perchAt(g, s, at.x, at.y)?.reach === Watch.TOWER_REACH && Math.hypot(b.x - post.x, b.y - post.y) < 220);
        found = { r, post, ...hit };
      } catch { /* この並びにはない */ }
    }
    expect(found, '見張り台の届く柵の近くに持ち場がある').toBeTruthy();
    const { r, post, b, at } = found!;
    r.x = post.x; r.y = post.y;
    const want = Watch.perchAt(g, s, at.x, at.y)!;
    run(g, 25, { each: () => { if (!b.broken) damageBuilding(g, b, 0.01); }, until: () => Watch.perchOf(g, r) != null });
    expect(Watch.perchOf(g, r)?.bid).toBe(want.bid);
    run(g, 40, { until: () => Math.hypot(r.x - post.x, r.y - post.y) < 20 && !Watch.aloft(g, r) });
    expect(Math.hypot(r.x - post.x, r.y - post.y)).toBeLessThan(20);
  });

  test('夜に叩かれた柵は見張りが寄る先になり、昼に叩かれても記録されない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    const b = fenceOf(g, s);
    Watch.onStruck(g, b);
    r.job = 'watchman';
    expect(Watch.struckOf(g, s, r, b)).not.toBeNull();
    toDay(g);
    g.watchStruck.clear();
    damageBuilding(g, b, 0.01);
    expect(g.watchStruck.has(s.id)).toBe(false);
  });
});

describe('破れ目ふさぎ（§36）', () => {
  /** 夜番を一人決め、破られた柵のそばに立たせる。 */
  function breach(g: Game, s: Settlement, wood = 50): { r: Resident; b: Building } {
    const b = fenceOf(g, s);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    setDuty(g, s, [r]);
    damageBuilding(g, b, b.hp + 1);
    s.stock.wood = wood;
    const p = side(s, b, -40);
    r.x = p.x; r.y = p.y;
    return { r, b };
  }

  test('夜に破られた柵は、そばに敵がいなければ、夜番が内側から荷車と戸板で塞ぐ（木材を使い、塞いだ山は弱い）', () => {
    const g = newGame();
    const s = village(g);
    const { b } = breach(g, s);
    run(g, 30, { until: () => !b.broken });
    expect(b.broken).toBe(false);
    expect(b.plug).toBe(true);
    expect(b.hp).toBeLessThan(b.maxHp * 0.5);
    expect(s.stock.wood).toBe(48);
  });

  test('破れ目のそばに敵がいる間・木材がない時・門は塞がない', () => {
    const g = newGame();
    const s = village(g);
    const { b } = breach(g, s);
    const out = side(s, b, 40);
    const u = dummy(g, out);
    run(g, 15, { each: () => { u.x = out.x; u.y = out.y; } });
    expect(b.broken).toBe(true);
    u.hp = 0; u.deadT = 1;
    const g2 = newGame();
    const s2 = village(g2);
    const { b: b2 } = breach(g2, s2, 1);
    run(g2, 15);
    expect(b2.broken).toBe(true);
    const g3 = newGame();
    const s3 = village(g3);
    jumpToDusk(g3);
    setDuty(g3, s3, [g3.rOf(s3).find((o) => Watch.canWatch(g3, o))!]);
    const gate = g3.bOf(s3).find((x) => isGate(x.type) && x.progress >= 1)!;
    damageBuilding(g3, gate, gate.hp + 1);
    s3.stock.wood = 50;
    run(g3, 20);
    expect(gate.broken).toBe(true);
    expect(gate.plug).toBeFalsy();
  });

  test('破れ目の中に誰かが立っている間は塞がない（壁の中に閉じ込めない）。着けない破れ目は、その夜は選ばない', () => {
    const g = newGame();
    const s = village(g);
    const { r, b } = breach(g, s);
    const o = g.rOf(s).find((x) => x !== r && x.alive)!;
    run(g, 20, { each: () => { o.x = b.x; o.y = b.y; o.inside = null; o.task = null; } });
    expect(b.broken).toBe(true);
    // 誰もいない破れ目を、着けないことにすると選ばない。
    g.watchPlugSkip.set(r.id, new Set([b.id]));
    run(g, 15);
    expect(b.broken).toBe(true);
  });

  test('急ごしらえで塞いだ石壁の石段からは、上がれない（真ん中が崩れたまま）', () => {
    const g = newGame();
    const s = village(g);
    const w = g.addBuilding(s, 'stonewall', s.x + 500, s.y, 0, true);
    w.ring = 0;
    expect(Watch.hasStair(w)).toBe(true);
    w.plug = true;
    expect(Watch.hasStair(w)).toBe(false);
    expect(Watch.stairWall(w)).toBe(true);
  });

  test('塞いだ山がまた破られれば、塞いだフラグは消える。昼に直し切れば、建て直した壁（継ぎはぎ）になる', () => {
    const g = newGame();
    const s = village(g);
    const { b } = breach(g, s);
    run(g, 30, { until: () => !b.broken });
    expect(b.plug).toBe(true);
    damageBuilding(g, b, b.hp + 1);
    expect(b.broken).toBe(true);
    expect(b.plug).toBeFalsy();
    run(g, 30, { until: () => !b.broken });
    expect(b.plug).toBe(true);
    toDay(g);
    s.stock.wood = 100;
    run(g, 200, { until: () => !b.plug });
    expect(b.plug).toBeFalsy();
    expect(b.hp).toBe(b.maxHp);
    expect(b.patched).toBe(true);
  });
});

describe('着けない持ち場（§36）', () => {
  /** 夜番を一人決める（大工は傷んだ柵を継ぎはぎしに行くので外す）。 */
  function onDuty(g: Game, s: Settlement): Resident {
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    setDuty(g, s, [r]);
    return r;
  }

  /** 集落の中の、立てる所（経路探索の始め）。 */
  function inside(g: Game, s: Settlement): { x: number; y: number } {
    return cellCenter(standCell(g.world, s.x, s.y));
  }

  test('持ち場のマスが、まわりの建物・柵に閉じ込められた隙間なら、そばの入れる所を持ち場にする', () => {
    // シード 9・12 では、石壁の石段のそばに見張り台が建ち、石段の下の一マスだけが縦横を塞がれていた（立てても歩いて入れない）。
    const g = newGame();
    const s = village(g);
    const r = onDuty(g, s);
    const p0 = Watch.postOf(g, s, r);
    const w = g.world, k0 = w.cellOf(p0.x, p0.y);
    for (const d of [1, -1, GRID_W, -GRID_W]) w.nav[k0 + d] = 2;
    w.navVersion++;
    const c = inside(g, s);
    expect(findPath(w, c.x, c.y, p0.x, p0.y, -1, 60000), '元の持ち場には入れない').toBeNull();
    const p = Watch.postOf(g, s, r);
    expect(findPath(w, c.x, c.y, p.x, p.y, -1, 60000), '持ち場へ歩いて行ける').not.toBeNull();
    expect(Math.hypot(p.x - p0.x, p.y - p0.y)).toBeLessThan(30);
  });

  test('立つ所の内側がそばまで塞がっていても、柵の外のマスへはずらさない', () => {
    const g = newGame();
    const s = village(g);
    // 柵のすぐ内側の点のまわり（6 マス）の柵の内側を、その一マスを残して建物のマスで塞ぐ（そばの空きは柵の外だけ）。
    const q = side(s, fenceOf(g, s), -14);
    const w = g.world, k0 = w.cellOf(q.x, q.y), gx = k0 % GRID_W, gy = (k0 / GRID_W) | 0;
    w.nav[k0] = 0;
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      const c = cellCenter(k);
      if (k !== k0 && w.nav[k] === 0 && Math.hypot(c.x - s.x, c.y - s.y) < ringR(s) - 6) w.nav[k] = 2;
    }
    w.navVersion++;
    const k = openCell(w, q.x, q.y);
    expect(k).toBeGreaterThanOrEqual(0);
    const c = cellCenter(k);
    expect(wallBetween(w, q.x, q.y, c.x, c.y), '柵を挟んだマスを選ばない').toBe(false);
  });

  test('警鐘の破れ目が閉じ込められた隙間なら、駆けつける所はそばの入れる所（歩く姿のまま止まらない）', () => {
    const g = newGame();
    const s = village(g);
    const r = onDuty(g, s);
    const p0 = Watch.postOf(g, s, r);
    // 破れ目の一マスを残して、まわり 2 マスを建物のマスで塞ぐ（入れる所は 3 マス先）。
    const q = side(s, p0, -40);
    const w = g.world, k0 = w.cellOf(q.x, q.y), gx = k0 % GRID_W, gy = (k0 / GRID_W) | 0;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const k = gx + x + (gy + y) * GRID_W, m = Math.max(Math.abs(x), Math.abs(y));
      if (w.navOwner[k] >= 0) continue;
      w.nav[k] = m === 0 || m === 3 ? 0 : 2;
    }
    w.navVersion++;
    const c = cellCenter(k0);
    const hold = () => g.watchAlarm.set(s.id, { x: c.x, y: c.y, quiet: 0 });
    hold();
    const p = side(s, p0, -100);
    r.x = p.x; r.y = p.y;
    run(g, 15, { each: hold });
    let walking = 0, n = 0;
    run(g, 10, { each: () => { hold(); n++; if (r.state === 'walk') walking++; } });
    expect(walking / n, '歩く姿のコマの割合').toBeLessThan(0.2);
  });

  test('柵の内のそばに入れる所がなくても、柵の外のマスへはずらさない（閉じ込められた隙間でも内に残す）', () => {
    const g = newGame();
    const s = village(g);
    // 柵のすぐ内側の点の、そのマスを建物で塞ぎ、まわりの柵の内側は一マスの隙間（縦横を塞いだマス）だけにする。
    const b = fenceOf(g, s), q = side(s, b, -14), h = side(s, b, -50);
    const w = g.world, k0 = w.cellOf(q.x, q.y), gx = k0 % GRID_W, gy = (k0 / GRID_W) | 0;
    const hole = w.cellOf(h.x, h.y);
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      const c = cellCenter(k);
      if (w.nav[k] === 0 && !wallBetween(w, q.x, q.y, c.x, c.y)) w.nav[k] = 2;
    }
    w.nav[hole] = 0;
    w.navVersion++;
    const k = openCell(w, q.x, q.y);
    const c = cellCenter(k);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(wallBetween(w, q.x, q.y, c.x, c.y), '柵を挟まない').toBe(false);
  });

  test('柵の外から持ち場へ着けない時は、柵の外で立ち止まらない', () => {
    const g = newGame();
    const s = village(g);
    const r = onDuty(g, s);
    const p0 = Watch.postOf(g, s, r);
    const w = g.world, k0 = w.cellOf(p0.x, p0.y), gx = k0 % GRID_W, gy = (k0 / GRID_W) | 0;
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      if (Math.max(Math.abs(x), Math.abs(y)) === 4) w.nav[k] = 2;
      else if (w.nav[k] !== 0 && w.navOwner[k] < 0) w.nav[k] = 0;
    }
    w.navVersion++;
    // 柵の外、持ち場の向かいに立たせる。
    const p = side(s, p0, 70);
    const c = cellCenter(standCell(w, p.x, p.y));
    r.x = c.x; r.y = c.y;
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeGreaterThan(ringR(s));
    run(g, Residents.GIVE_UP_SEC + 10);
    const out = Math.hypot(r.x - s.x, r.y - s.y) > ringR(s) - 4;
    expect(out && g.watchPostHold.has(r.id), '柵の外で立つ覚えを付けない').toBe(false);
    // 道がなくて諦め続ける間は、立つ姿になる（歩く姿のまま柵に向かい続けない）。
    let walking = 0, n = 0;
    run(g, 10, { each: () => { n++; if (r.state === 'walk') walking++; } });
    expect(walking / n, '歩く姿のコマの割合').toBeLessThan(0.5);
  });

  test('持ち場へ歩いて着けなければ、その夜は着けた所で立ち、一晩じゅう歩き続けない', () => {
    const g = newGame();
    const s = village(g);
    const r = onDuty(g, s);
    const p0 = Watch.postOf(g, s, r);
    // 持ち場のまわりを、建物のマスの囲いで閉じる（囲いの中は空いているが、外からは入れない）。囲いは集落の真ん中から見て
    //   持ち場の向こうへずらし、持ち場のすぐ手前を囲いの壁にする（すぐそばまで来て、そこから入れない）。
    const w = g.world, k0 = w.cellOf(p0.x, p0.y);
    const ox = p0.x - s.x, oy = p0.y - s.y, horiz = Math.abs(ox) > Math.abs(oy);
    const gx = (k0 % GRID_W) + (horiz ? 3 * Math.sign(ox) : 0), gy = ((k0 / GRID_W) | 0) + (horiz ? 0 : 3 * Math.sign(oy));
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      if (Math.max(Math.abs(x), Math.abs(y)) === 4) w.nav[k] = 2;
      else if (w.nav[k] !== 0 && w.navOwner[k] < 0) w.nav[k] = 0;
    }
    w.navVersion++;
    const c = inside(g, s);
    expect(findPath(w, c.x, c.y, p0.x, p0.y, -1, 60000), '持ち場には入れない').toBeNull();
    expect(Watch.postOf(g, s, r), '囲いの中は広いので、持ち場はずれない').toEqual(p0);
    const p = side(s, p0, -60);
    r.x = p.x; r.y = p.y;
    run(g, Residents.GIVE_UP_SEC + 10);
    // 着けないと分かった後は、歩く姿のまま止まらない（しばらくの間、歩いているフレームを数える）。
    let walking = 0, n = 0;
    const x0 = r.x, y0 = r.y;
    run(g, 20, { each: () => { n++; if (r.moving || r.state === 'walk') walking++; } });
    expect(walking / n, '歩いているコマの割合').toBeLessThan(0.1);
    expect(Math.hypot(r.x - x0, r.y - y0)).toBeLessThan(10);
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeLessThan(ringR(s));
    expect(g.watchPostHold.has(r.id), '着けない持ち場を覚えた').toBe(true);
    // 夜のうちに囲いが崩れて（地面が変われば）、また持ち場へ歩く。
    const keep = w.nav.slice();
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const k = gx + x + (gy + y) * GRID_W;
      if (Math.max(Math.abs(x), Math.abs(y)) === 4 && w.navOwner[k] < 0) w.nav[k] = 0;
    }
    w.navVersion++;
    run(g, 10, { until: () => Math.hypot(r.x - p0.x, r.y - p0.y) < 8 });
    expect(Math.hypot(r.x - p0.x, r.y - p0.y), '囲いが崩れたら持ち場へ着く').toBeLessThan(8);
    w.nav.set(keep);
    w.navVersion++;
    // 止まった所を離れれば（戦い・警鐘の後など）、離れた所で立ち尽くさず、また持ち場の方へ歩く。
    const q = side(s, p0, -100);
    r.x = q.x; r.y = q.y;
    run(g, 3);
    expect(Math.hypot(r.x - p0.x, r.y - p0.y), '持ち場の方へ戻る').toBeLessThan(Math.hypot(q.x - p0.x, q.y - p0.y) - 15);
  });
});

describe('柵のない村の夜（§55）', () => {
  test('警鐘が鳴ると、起きた大人は聖堂の戸口の前に集まり、ほかの者は家から聖堂へ移る', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    setChapelTier(chapelOf(g, s)!, WOOD_CHAPEL); // 籠もれるのは木の礼拝堂から
    expect(g.bOf(s).some((b) => isWall(b.type) && b.progress > 0), '柵のない村').toBe(false);
    teleport(g, s.x, s.y + 60);
    run(g, 1);
    expect(g.detailed.has(s.id)).toBe(true);
    jumpToDusk(g);
    run(g, 30, { until: () => g.rOf(s).every((o) => o.inside != null) });
    const ch = chapelOf(g, s)!;
    const house = g.bOf(s).find((b) => b.type === 'house' && b.occupants.length)!;
    expect(house, '人の籠もった家がある').toBeTruthy();
    Watch.raise(g, s, house.x, house.y, house);
    const rally = Watch.alarmOf(g, s)!;
    expect(Math.hypot(rally.x - ch.doorX, rally.y - ch.doorY)).toBeLessThanOrEqual(Watch.DOOR_GUARD + 1);
    const roused = g.watchRoused.get(s.id)!;
    const movers = new Set(g.watchMove.map((m) => m.rid));
    for (const b of g.bOf(s).filter((o) => o.type === 'house')) {
      for (const id of b.occupants) {
        if (id === g.heroRid) continue;
        // 起きた大人は戸口を守りに出て、そのほか（子ども・司祭など）は聖堂へ移る。
        expect(roused.has(id) || movers.has(id), `${g.resident(id)!.name}`).toBe(true);
      }
    }
    for (const m of g.watchMove) expect(m.to).toBe(ch.id);
  });

  test('柵のない村の見張りは、柵の線でなく聖堂の戸口の前に立つ', () => {
    const g = newGame();
    const s = campOf(g);
    setChapelTier(chapelOf(g, s)!, WOOD_CHAPEL);
    const r = g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid)!;
    r.job = 'watchman';
    const ch = chapelOf(g, s)!;
    const p = Residents.postOf(g, s, r);
    expect(Math.hypot(p.x - ch.doorX, p.y - ch.doorY)).toBeLessThan(60);
  });
});
