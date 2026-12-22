// 獣（設計書 §17）：一人ずつ動かす集落を選ぶ中心から遠い獣は、動かさずに置いておく（画面にも狩りにも出ないため）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Animal } from '../../src/game/types';
import { newGame, STEP, teleport, toDay, noRaids, jumpToDawn, standSpot, fencedOf } from '../helpers/game';
import { inRing } from '../../src/game/settlement';
import { landR } from '../../src/game/ring';
import { landShots } from '../../src/game/residents';
import * as Wildlife from '../../src/game/wildlife';
import { N_BLOCK, N_FREE } from '../../src/world/world';
import { CELL, DETAIL_FAR, GRID_W, RING_R } from '../../src/game/constants';

/** 主人公から縦か横に遠い、歩いている獣を一頭。 */
function farAnimal(g: Game): Animal {
  const k = g.body;
  const a = g.animals.find((o) => o.state !== 'down' && (Math.abs(o.x - k.x) > 2600 || Math.abs(o.y - k.y) > 2600));
  expect(a, '遠い獣').toBeTruthy();
  // 逃げも向きの変え直しもしない、まっすぐ歩いている獣にする。
  a!.state = 'walk';
  a!.t = 100;
  a!.vx = 1;
  a!.vy = 0;
  return a!;
}

/** 縦横 48 の内がすべて歩けて、集落・屍者・ほかの獣から離れた所。 */
function openGround(g: Game): { x: number; y: number } {
  const clear = (x: number, y: number) => {
    for (let dy = -48; dy <= 48; dy += CELL) for (let dx = -48; dx <= 48; dx += CELL) if (g.world.nav[g.world.cellOf(x + dx, y + dy)] !== N_FREE) return false;
    const far = (o: { x: number; y: number }, r: number) => Math.hypot(o.x - x, o.y - y) > r;
    // 場所から離す（主人公が場所に近づくと番人が起き上がり、獣が逃げる）。
    return g.settlements.every((o) => far(o, RING_R + 120)) && g.world.sites.every((o) => far(o, o.r + 600)) && g.undead.every((u) => far(u, 200)) && g.animals.every((o) => far(o, 300));
  };
  for (let r = 500; r < 3500; r += 50) {
    const p = standSpot(g, g.home.x, g.home.y, r, clear);
    if (p) return p;
  }
  throw new Error('開けた所がない');
}

describe('獣', () => {
  test('始まりの獣は、どれも歩けるマス（動く時に見るのと同じ nav）に立っている', () => {
    for (const seed of [12345, 7, 2024]) {
      const g = newGame(seed);
      expect(g.animals.length, `シード ${seed} の獣`).toBeGreaterThan(0);
      const stuck = g.animals.filter((a) => g.world.nav[g.world.cellOf(a.x, a.y)] !== N_FREE);
      expect(stuck.map((a) => `${a.kind}@${Math.round(a.x)},${Math.round(a.y)}`), `シード ${seed}`).toEqual([]);
    }
  });

  test('群れが減った次の歩では、前の歩の末尾の敵から逃げない', () => {
    const g = newGame();
    const { x, y } = openGround(g);
    g.body.x = x + 200; g.body.y = y;
    const a: Animal = { id: g.id(), kind: 'deer', x, y, heading: 0, hp: 40, vx: 0, vy: 0, state: 'idle', t: 10, anim: 0, homeX: x, homeY: y };
    g.animals = [a];
    g.undead = [];
    for (let i = 0; i < 32; i++) g.spawnUndead('zombie', x + 200, y, -1);
    const last = g.spawnUndead('zombie', x + 20, y, -1);
    Wildlife.update(g, STEP);
    expect(a.state).toBe('run');
    last.deadT = 1;
    a.state = 'idle'; a.t = 10;
    Wildlife.update(g, STEP);
    expect(a.state).toBe('idle');
    g.undead.length = 1;
    g.undead[0].x = x - 20;
    Wildlife.update(g, STEP);
    expect(a.vx).toBeGreaterThan(0);
  });

  test('遠い群れの後ろにいる敵からも逃げる。距離100の敵と倒れた敵は数えない', () => {
    const g = newGame();
    const { x, y } = openGround(g);
    g.body.x = x + 200; g.body.y = y;
    const a: Animal = { id: g.id(), kind: 'deer', x, y, heading: 0, hp: 40, vx: 0, vy: 0, state: 'idle', t: 10, anim: 0, homeX: x, homeY: y };
    g.animals = [a];
    g.undead = [];
    for (let i = 0; i < 32; i++) g.spawnUndead('zombie', x + 100, y, -1);
    g.spawnUndead('zombie', x - 1, y, -1).deadT = 1;
    Wildlife.update(g, STEP);
    expect(a.state).toBe('idle');
    g.spawnUndead('zombie', x + 30, y + 40, -1);
    for (let i = 0; i < 31; i++) g.spawnUndead('zombie', x - 200, y, -1);
    g.spawnUndead('zombie', x - 30, y + 40, -1);
    Wildlife.update(g, STEP);
    expect(a.state).toBe('run');
    expect(a.x).toBe(x);
    expect(a.y).toBeLessThan(y);
  });

  test('主人公の近くの獣は毎フレーム動く', () => {
    const g = newGame();
    // 木も水も集落も屍者もない開けた所に獣を置き、東へまっすぐ歩かせる。主人公はその東に。
    const p = openGround(g);
    const a: Animal = { id: g.id(), kind: 'deer', x: p.x, y: p.y, heading: 0, hp: 999, vx: 1, vy: 0, state: 'walk', t: 100, anim: 0, homeX: p.x, homeY: p.y };
    g.animals.push(a);
    g.body.x = a.x + 200;
    g.body.y = a.y;
    const x0 = a.x;
    g.update(STEP, null);
    expect(a.x).toBeGreaterThan(x0);
  });

  test('足元のマスが塞がっても（水が上がる・物が建つ）、獣はそこに閉じ込められず、歩けるマスへ出る', () => {
    const g = newGame();
    const p = openGround(g);
    const a: Animal = { id: g.id(), kind: 'deer', x: p.x, y: p.y, heading: 0, hp: 999, vx: 1, vy: 0, state: 'walk', t: 100, anim: 0, homeX: p.x, homeY: p.y };
    g.animals.push(a);
    g.body.x = a.x + 200;
    g.body.y = a.y;
    // 獣の足元とまわり 1 マスを塞ぐ。
    const c = g.world.cellOf(a.x, a.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g.world.nav[c + dy * GRID_W + dx] = N_BLOCK;
    for (let i = 0; i < 200; i++) Wildlife.update(g, STEP);
    expect(g.world.nav[g.world.cellOf(a.x, a.y)]).toBe(N_FREE);
  });

  test('集落の輪の内に入ってしまった獣（輪が広がった・塞がったマスから出た先が輪の内）は、そこで足踏みせず輪の外へ出る', () => {
    const g = newGame();
    const s = g.settlements[0];
    const R = landR(s) + 20;
    // 輪の縁の少し内の、歩けるマスに置く。
    let a: Animal | null = null;
    for (let ang = 0; ang < Math.PI * 2 && !a; ang += 0.1) {
      const x = s.x + Math.cos(ang) * (R - 12), y = s.y + Math.sin(ang) * (R - 12);
      if (g.world.nav[g.world.cellOf(x, y)] === N_FREE) a = { id: g.id(), kind: 'deer', x, y, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 0, anim: 0, homeX: x, homeY: y };
    }
    expect(a, '輪の縁の内の歩けるマス').toBeTruthy();
    g.animals.push(a!);
    g.body.x = s.x + 2000;
    g.body.y = s.y;
    g.body.dead = false;
    for (let i = 0; i < 400; i++) Wildlife.update(g, STEP);
    expect(Math.hypot(a!.x - s.x, a!.y - s.y)).toBeGreaterThanOrEqual(R);
  });

  test('遠い獣は動かず、主人公が近づくとまた動く', () => {
    const g = newGame();
    const a = farAnimal(g);
    const x0 = a.x, y0 = a.y;
    for (let i = 0; i < 20; i++) g.update(STEP, null);
    expect([a.x, a.y]).toEqual([x0, y0]);
    teleport(g, a.x + 200, a.y);
    for (let i = 0; i < 4; i++) g.update(STEP, null);
    expect(a.x === x0 && a.y === y0).toBe(false);
  });

  test('狩人が追っている獲物は、遠くへ逃げても止めない（止まった獲物を射たないように）', () => {
    const g = newGame();
    const a = farAnimal(g);
    const r = g.residents.find((o) => o.alive)!;
    r.task = { kind: 'hunt', phase: 0, t: 0, targetId: a.id, x: a.x, y: a.y };
    const x0 = a.x, y0 = a.y;
    // 住民の仕事が先に変わらないよう、獣だけを進める。
    for (let i = 0; i < 4; i++) Wildlife.update(g, STEP);
    expect(a.x === x0 && a.y === y0).toBe(false);
  });

  test('集落のすぐそばの短い一歩でも、遠くからの大きな一歩でも、輪に入る向きだけ引き返す', () => {
    const g = newGame(), p = openGround(g), a = farAnimal(g), s = g.home;
    g.animals = [a];
    g.undead = [];
    g.body.x = p.x - 200; g.body.y = p.y;
    for (const gap of [1, 6]) {
      a.x = p.x; a.y = p.y;
      a.vx = 20; a.vy = 2;
      s.x = p.x + landR(s) + 20 + gap;
      s.y = p.y;
      Wildlife.update(g, (gap + 1) / 20);
      expect(a.x).toBe(p.x);
      expect(a.vx).toBe(-20);
      expect(a.y).toBeGreaterThan(p.y);
      expect(a.vy).toBe(2);
    }
  });

  test('一歩で動かす範囲を越える時も、追われて遠くまで逃げた時も、集落の輪に入らない', () => {
    const g = newGame();
    const p = openGround(g);
    const a = farAnimal(g);
    g.animals = [a];
    g.undead = [];
    a.x = p.x; a.y = p.y; a.vx = 22;
    const s = g.home;
    // 今の位置は動かす範囲の端。東へ一歩進むと、その範囲の外にある輪の中に入る。
    s.x = a.x + landR(s) + 20 + 0.1;
    s.y = a.y;
    g.body.x = a.x - (DETAIL_FAR + Wildlife.HUNT_PICK + 300);
    g.body.y = a.y;
    Wildlife.update(g, STEP);
    expect(a.x).toBe(p.x);
    expect(a.vx).toBe(-22);
    // 主人公が離れても、狩人が追っている獲物は同じ輪で引き返す。
    g.body.x -= 500;
    a.vx = 22;
    const hunter = g.residents.find((r) => r.alive)!;
    hunter.task = { kind: 'hunt', phase: 0, t: 0, targetId: a.id, x: a.x, y: a.y };
    Wildlife.update(g, STEP);
    expect(a.x).toBe(p.x);
    expect(a.vx).toBe(-22);
  });

  test('狩人の数が同じでも、追う獲物を替えたら遠くの新しい獲物を動かす', () => {
    const g = newGame(), a = farAnimal(g);
    const b = { ...a, id: g.id() };
    g.animals = [a, b];
    const r = g.residents.find((o) => o.alive)!;
    r.task = { kind: 'hunt', phase: 0, t: 0, targetId: a.id, x: a.x, y: a.y };
    Wildlife.update(g, STEP);
    expect(b.t).toBe(100);
    const t = a.t;
    r.task.targetId = b.id;
    Wildlife.update(g, STEP);
    expect(a.t).toBe(t);
    expect(b.t).toBeLessThan(100);
  });

  test('遠くで追われていない獲物にも、飛んでいた矢が着いた時から朽ちるまでの時間が流れる', () => {
    const g = newGame(), a = farAnimal(g);
    Wildlife.update(g, STEP);
    g.shots.push({ t: 0, aid: a.id, hit: true, dmg: a.hp, style: 'pierce', fx: a.x - 40, fy: a.y });
    landShots(g, STEP);
    expect(a.state).toBe('down');
    Wildlife.update(g, STEP);
    expect(a.t).toBe(STEP);
  });

  test('範囲のすぐ外の獣も、中心が少しずつ近づいて境目に来た歩で動き始める', () => {
    const g = newGame(), a = farAnimal(g);
    const far = DETAIL_FAR + Wildlife.HUNT_PICK + 300;
    g.body.x = a.x + far + 100;
    g.body.y = a.y;
    Wildlife.update(g, STEP);
    g.body.x = a.x + far + 1;
    Wildlife.update(g, STEP);
    expect(a.t).toBe(100);
    g.body.x = a.x + far;
    Wildlife.update(g, STEP);
    expect(a.t).toBeLessThan(100);
  });

  test('遠くで倒れた獲物も、放っておけば朽ちる', () => {
    const g = newGame();
    const a = farAnimal(g);
    a.state = 'down';
    a.t = 240 - STEP / 2;
    g.update(STEP, null);
    expect(g.animals).not.toContain(a);
  });

  test('主人公が倒れている間は、体のそばでなく聖堂のまわりの獣を動かす（一人ずつ動かす集落と同じ中心から測る）', () => {
    const g = newGame();
    expect(g.chapel, '始まりの集落の聖堂').toBeTruthy();
    const a = farAnimal(g);
    teleport(g, a.x + 200, a.y);
    g.body.dead = true;
    const x0 = a.x, y0 = a.y;
    // 聖堂のそばの獣は動く（ほかの獣はどけて、聖堂の近くに開けた所を探す）。
    g.animals = [a];
    const p = openGround(g);
    expect(Math.hypot(p.x - g.chapel!.x, p.y - g.chapel!.y), '聖堂からの遠さ').toBeLessThan(2000);
    const b: Animal = { id: g.id(), kind: 'deer', x: p.x, y: p.y, heading: 0, hp: 999, vx: 1, vy: 0, state: 'walk', t: 100, anim: 0, homeX: p.x, homeY: p.y };
    g.animals.push(b);
    for (let i = 0; i < 4; i++) g.update(STEP, null);
    expect([a.x, a.y]).toEqual([x0, y0]);
    expect(b.x).toBeGreaterThan(p.x);
  });

  test('狩人は、大きく回り道をしないと届かない獲物をあきらめ、もう狙わない', () => {
    const g = newGame();
    noRaids(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const s = g.home;
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50 && o.id !== g.heroRid)!;
    r.job = 'hunter'; r.inside = null; r.task = null; r.satiety = 100;
    // 集落と獲物の間に、南北に長い壁を立てる（端を大きく回らないと届かない）。
    const ax = s.x + 520, ay = s.y + 40;
    const wx = Math.floor((s.x + 420) / CELL), wy = Math.floor(ay / CELL);
    // 壁のまわりの木や水は除き、壁の両端を回れば届くようにする（回り道のない、閉じた所に獲物を置かない）。
    for (let dy = -110; dy <= 110; dy++) for (let dx = -10; dx < 28; dx++) {
      const k = wx + dx + (wy + dy) * GRID_W;
      if (g.world.baseNav[k] === N_BLOCK) { g.world.baseNav[k] = N_FREE; g.world.nav[k] = N_FREE; }
    }
    for (let dy = -90; dy <= 90; dy++) for (let dx = 0; dx < 3; dx++) {
      const k = wx + dx + (wy + dy) * GRID_W;
      g.world.baseNav[k] = N_BLOCK; g.world.nav[k] = N_BLOCK;
    }
    g.world.baseVersion++;
    g.world.navVersion++;
    // 狩人は柵の外、壁の手前に立たせる（柵の内からは、門まで回る分を数えない）。
    const at = standSpot(g, s.x + 380, ay, 30, (x, y) => !inRing(s, x, y) && x < (wx - 1) * CELL)!;
    r.x = at.x; r.y = at.y;
    const an: Animal = { id: g.id(), kind: 'deer', x: ax, y: ay, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: ax, homeY: ay };
    g.animals.push(an);
    r.task = { kind: 'hunt', phase: 0, t: 0, n: 0, targetId: an.id, x: an.x, y: an.y };
    for (let i = 0; i < 20 && r.task?.kind === 'hunt' && r.task.targetId === an.id; i++) { r.satiety = 100; g.update(STEP, null); }
    expect(r.task?.kind === 'hunt' && r.task.targetId === an.id).toBe(false);
    expect(r.huntGaveUp).toContain(an.id);
    // その後、狩りに出ても、その獲物は選ばない。
    for (let i = 0; i < 400; i++) {
      r.satiety = 100;
      g.update(STEP, null);
      if (r.task?.kind === 'hunt') expect(r.task.targetId).not.toBe(an.id);
    }
    // その日のうちだけ記録し、夜明けに消す。
    jumpToDawn(g);
    expect(r.huntGaveUp).toBeUndefined();
  });

  test('狩人は、まわりを塞がれて道のまったくない獲物を、すぐにあきらめ、もう狙わない', () => {
    const g = newGame();
    noRaids(g);
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const s = g.home;
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50 && o.id !== g.heroRid)!;
    r.job = 'hunter'; r.inside = null; r.task = null; r.satiety = 100;
    // 獲物のまわりを空け、その外を堀のような塞がりの輪で囲む（輪の内は広く、外とつながらない）。
    const ax = s.x + 420, ay = s.y + 40;
    const cx = Math.floor(ax / CELL), cy = Math.floor(ay / CELL);
    for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
      const k = cx + dx + (cy + dy) * GRID_W;
      const d = Math.hypot(dx, dy);
      const v = d >= 6 && d < 9 ? N_BLOCK : N_FREE;
      if (v === N_BLOCK || g.world.baseNav[k] === N_BLOCK) { g.world.baseNav[k] = v; g.world.nav[k] = v; }
    }
    g.world.baseVersion++;
    g.world.navVersion++;
    // 狩人は柵の外、輪の手前に立たせる。
    const at = standSpot(g, ax - 140, ay, 20, (x, y) => !inRing(s, x, y))!;
    r.x = at.x; r.y = at.y;
    const an: Animal = { id: g.id(), kind: 'deer', x: ax, y: ay, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: ax, homeY: ay };
    g.animals.push(an);
    r.task = { kind: 'hunt', phase: 0, t: 0, n: 0, targetId: an.id, x: an.x, y: an.y };
    // 歩みを諦める時間（GIVE_UP_SEC）を待たず、道を引いてすぐにあきらめる。
    for (let i = 0; i < 20 && r.task?.kind === 'hunt' && r.task.targetId === an.id; i++) { r.satiety = 100; g.update(STEP, null); }
    expect(r.task?.kind === 'hunt' && r.task.targetId === an.id).toBe(false);
    expect(r.huntGaveUp).toContain(an.id);
    // その後、狩りに出ても、その獲物は選ばない。
    for (let i = 0; i < 400; i++) {
      r.satiety = 100;
      g.update(STEP, null);
      if (r.task?.kind === 'hunt') expect(r.task.targetId).not.toBe(an.id);
    }
  });

  test('柵の内にいる狩人は、外の獲物へ向かう時、まず獲物に近い門から外へ出る', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g); // 柵の立っている集落
    teleport(g, s.x, s.y + 30);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50 && o.id !== g.heroRid)!;
    r.job = 'hunter'; r.inside = null; r.task = null;
    const in0 = standSpot(g, s.x, s.y + 40, 60, (x, y) => inRing(s, x, y, -40))!;
    r.x = in0.x; r.y = in0.y;
    // 門の一つの外、少し離れた所に獲物を置く。
    const gt = s.gates[0];
    const l = Math.hypot(gt.x - s.x, gt.y - s.y);
    const ax = gt.x + ((gt.x - s.x) / l) * 200, ay = gt.y + ((gt.y - s.y) / l) * 200;
    const an: Animal = { id: g.id(), kind: 'deer', x: ax, y: ay, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: ax, homeY: ay };
    g.animals.push(an);
    r.task = { kind: 'hunt', phase: 0, t: 0, n: 0, targetId: an.id, x: an.x, y: an.y };
    let out = false;
    for (let i = 0; i < 30 / STEP && r.task?.targetId === an.id && !out; i++) {
      r.satiety = 100;
      g.update(STEP, null);
      if (!inRing(s, r.x, r.y)) out = true;
    }
    expect(out, '柵の外へ出た').toBe(true);
    // 出た所は、獲物に近い門のそば。
    expect(Math.hypot(r.x - gt.x, r.y - gt.y)).toBeLessThan(80);
  });
});

