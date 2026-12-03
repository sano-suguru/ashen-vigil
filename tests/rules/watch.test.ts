// 住民の夜の守り（設計書 §33）：夜番の割り当てと交代、高い所から届く攻撃、警鐘、大工の継ぎはぎ、夜番の朝。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Resident, Settlement } from '../../src/game/types';
import { isGate, isWall } from '../../src/game/buildings';
import { ringLv } from '../../src/game/ring';
import { chapelOf } from '../../src/game/settlement';
import { damageBuilding } from '../../src/game/village';
import * as Watch from '../../src/game/watch';
import * as Residents from '../../src/game/residents';
import { dayLen } from '../../src/game/time';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, newGame, noRaids, run, teleport } from '../helpers/game';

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

describe('夜番の割り当て（§33）', () => {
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
    jumpToDawn(g);
    jumpToDusk(g);
    const second = Watch.dutyOf(g, s);
    expect(second.length).toBeGreaterThan(0);
    for (const id of second) expect(first).not.toContain(id);
  });

  test('子ども・老人・感染した人・見張りは夜番に立たない', () => {
    const g = newGame();
    const s = village(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    expect(Watch.canWatch(g, { ...r, age: 12 })).toBe(false);
    expect(Watch.canWatch(g, { ...r, age: 64 })).toBe(false);
    expect(Watch.canWatch(g, { ...r, infectedDay: 1 })).toBe(false);
    expect(Watch.canWatch(g, { ...r, job: 'watchman' })).toBe(false);
  });
});

describe('高い所から（§33）', () => {
  test('見張り台の上の夜番は、柵の外の屍者に届く', () => {
    const g = newGame();
    const s = village(g);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    expect(tower, '柵の村に見張り台がある').toBeTruthy();
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    const post = Watch.postOf(g, s, r);
    expect(Watch.perchAt(g, s, post.x, post.y)?.reach).toBe(Watch.TOWER_REACH);
    r.x = post.x; r.y = post.y;
    // 見張り台の向きの、柵のすぐ外。
    const out = side(s, tower, 56);
    const u = g.spawnUndead('zombie', out.x, out.y, -1);
    u.hp = 1e6; u.spd = 0;
    const hp0 = u.hp;
    run(g, 6, { each: () => { u.x = out.x; u.y = out.y; } });
    expect(Watch.perchOf(g, r)).not.toBeNull();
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
    const u = g.spawnUndead('zombie', out.x, out.y, -1);
    u.hp = 1e6; u.spd = 0;
    const hp0 = u.hp;
    run(g, 6, { each: () => { u.x = out.x; u.y = out.y; r.x = inn.x; r.y = inn.y; } });
    expect(u.hp).toBe(hp0);
  });
});

describe('高い所にいる者を襲う敵（§33）', () => {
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
});

describe('警鐘（§33）', () => {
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

  test('昼には警鐘は鳴らない', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    expect(g.night).toBe(false);
    damageBuilding(g, b, b.hp + 1);
    expect(Watch.alarmOf(g, s)).toBeNull();
  });
});

describe('大工の継ぎはぎと、夜番の朝（§33）', () => {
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

  test('壊れ切った柵は、夜には直さない', () => {
    const g = newGame();
    const s = village(g);
    const b = fenceOf(g, s);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.job === 'carpenter' && Watch.canWatch(g, o))!;
    setDuty(g, s, [r]);
    damageBuilding(g, b, b.hp + 1);
    s.stock.wood = 50;
    run(g, 20);
    expect(b.broken).toBe(true);
    expect(s.stock.wood).toBe(50);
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
    expect(g.clock.t).toBeLessThan(dayLen(g.clock.day) * 0.4);
    for (const r of duty) expect(r.inside != null || r.task?.kind === 'home').toBe(true);
  });
});
