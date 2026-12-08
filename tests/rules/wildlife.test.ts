// 獣（設計書 §17）：主人公から遠い獣は、毎コマではなく、何コマかぶんをまとめて動かす（画面にも狩りにも出ないため）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Animal } from '../../src/game/types';
import { newGame, reload, STEP, teleport, toDay, noRaids, jumpToDawn, standSpot } from '../helpers/game';
import { inRing } from '../../src/game/settlement';
import { N_BLOCK } from '../../src/world/world';
import { CELL, GRID_W } from '../../src/game/constants';

/** 主人公から縦横ともに far より遠い（near なら近い）、歩いている獣を一頭。 */
function animalAt(g: Game, far: boolean): Animal {
  const k = g.body;
  const a = g.animals.find((o) => o.state !== 'down' && (far ? Math.abs(o.x - k.x) > 2600 || Math.abs(o.y - k.y) > 2600 : Math.abs(o.x - k.x) < 1000 && Math.abs(o.y - k.y) < 1000));
  expect(a, far ? '遠い獣' : '近い獣').toBeTruthy();
  // 逃げも向きの変え直しもしない、まっすぐ歩いている獣にする。
  a!.state = 'walk';
  a!.t = 100;
  a!.vx = 1;
  a!.vy = 0;
  return a!;
}

describe('獣', () => {
  test('主人公の近くの獣は毎コマ動く', () => {
    const g = newGame();
    g.body.x = g.animals[0].x + 200;
    g.body.y = g.animals[0].y;
    const a = animalAt(g, false);
    const x0 = a.x;
    g.update(STEP, null);
    expect(a.x).toBeGreaterThan(x0);
  });

  test('遠い獣は溜めた時間でまとめて動き、動いた道のりは毎コマ動いた時と同じ。読み込んでも溜めた分は残る', () => {
    const g = newGame();
    const a = animalAt(g, true);
    const x0 = a.x;
    const step = 0.025; // 4 コマで 0.1 秒
    g.update(step, null);
    expect(a.x).toBe(x0);
    expect(a.lag).toBeCloseTo(step, 6);
    const g2 = reload(g);
    const b = g2.animals.find((o) => o.id === a.id)!;
    for (const x of [g, g2]) for (let i = 0; i < 3; i++) x.update(step, null);
    for (const o of [a, b]) {
      expect(o.x).toBeCloseTo(x0 + 0.1, 6);
      expect(o.lag).toBe(0);
    }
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
    for (let dy = -90; dy <= 90; dy++) for (let dx = 0; dx < 3; dx++) {
      const k = wx + dx + (wy + dy) * GRID_W;
      g.world.baseNav[k] = N_BLOCK; g.world.nav[k] = N_BLOCK;
    }
    g.world.baseVersion++;
    g.world.navVersion++;
    // 狩人は柵の外、壁の手前に立たせる（柵の内からは、門まで回る分を数えない）。
    const at = standSpot(g, s.x + 380, ay, 30, (x, y) => !inRing(s, x, y) && x < (wx - 1) * CELL)!;
    r.x = at.x; r.y = at.y;
    const an: Animal = { id: g.id(), kind: 'deer', x: ax, y: ay, dir: 0, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: ax, homeY: ay };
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
    // その日のうちだけ覚え、夜明けに忘れる。
    jumpToDawn(g);
    expect(r.huntGaveUp).toBeUndefined();
  });

  test('柵の内にいる狩人は、外の獲物へ向かう時、まず獲物に近い門から外へ出る', () => {
    const g = newGame();
    noRaids(g);
    const s = g.settlements.find((o) => !o.fallen && o.gates.length > 0)!;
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
    const an: Animal = { id: g.id(), kind: 'deer', x: ax, y: ay, dir: 0, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle', t: 999, anim: 0, homeX: ax, homeY: ay };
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

