// 亡者の声と足音の出どころ（設計書 §37「夜のうめき声」「近づく亡者の足音」）：本物の亡者の方向と遠さから鳴る。
import { describe, expect, test } from 'vitest';
import { approachers, groanSources, pickGroan, GROAN_FAR, MAX_STEPPERS, STEP_FAR } from '../../src/audio/sources';
import * as Undead from '../../src/game/undead';
import { emptyWorld, newGame } from '../helpers/game';

const panOf = (hx: number) => (x: number) => Math.max(-1, Math.min(1, (x - hx) / 300));

describe('夜のうめき声の出どころ', () => {
  test('灯りの外の、うめく亡者だけが出どころになる。左右は亡者のいる側', () => {
    const g = newGame();
    emptyWorld(g);
    const k = g.body;
    const near = Undead.spawn(g, 'zombie', k.x + 40, k.y, -1); // 灯りの中
    const right = Undead.spawn(g, 'zombie', k.x + 300, k.y, -1);
    const left = Undead.spawn(g, 'bloated', k.x - 500, k.y, -1);
    Undead.spawn(g, 'skeleton', k.x + 200, k.y, -1); // うめかない
    Undead.spawn(g, 'wraith', k.x - 200, k.y, -1);
    Undead.spawn(g, 'zombie', k.x + GROAN_FAR + 50, k.y, -1); // 遠すぎる
    const dead = Undead.spawn(g, 'zombie', k.x, k.y + 250, -1);
    dead.deadT = 1;
    const hanging = Undead.spawn(g, 'hanged', k.x, k.y - 350, -1);
    hanging.hang = true; // 枝で待ち伏せている間は黙る
    expect(near).toBeTruthy();
    const list = groanSources(g.undead, k.x, k.y, 150, panOf(k.x));
    expect(list.map((s) => Math.round(s.d))).toEqual([300, 500]);
    expect(list[0].pan).toBeGreaterThan(0);
    expect(list[1].pan).toBeLessThan(0);
    expect(right && left).toBeTruthy();
  });

  test('亡者がいなければ鳴らさない。近いほど選ばれやすい', () => {
    expect(pickGroan([])).toBeNull();
    const list = [{ pan: 1, d: 200 }, { pan: -1, d: 1000 }];
    let n = 0, x = 0.123;
    const rnd = () => (x = (x * 9301 + 0.49297) % 1);
    for (let i = 0; i < 2000; i++) if (pickGroan(list, rnd)!.pan > 0) n++;
    expect(n / 2000).toBeGreaterThan(0.75);
    expect(n / 2000).toBeLessThan(0.92);
  });
});

describe('近づく亡者の足音', () => {
  const toward = (u: { x: number; y: number; heading: number; moving: boolean }, x: number, y: number) => {
    u.heading = Math.atan2(y - u.y, x - u.x);
    u.moving = true;
  };

  test('こちらへ歩いてくる、足音を立てる亡者の、近い二体だけ。種類ごとの足音', () => {
    const g = newGame();
    emptyWorld(g);
    const k = g.body;
    const z = Undead.spawn(g, 'zombie', k.x + 120, k.y, -1);
    const s = Undead.spawn(g, 'skeleton', k.x - 200, k.y, -1);
    const kn = Undead.spawn(g, 'deadknight', k.x, k.y + 300, -1);
    const w = Undead.spawn(g, 'wraith', k.x + 90, k.y, -1); // 浮いているので音がない
    const away = Undead.spawn(g, 'zombie', k.x - 100, k.y, -1); // 離れていく
    const still = Undead.spawn(g, 'zombie', k.x, k.y - 100, -1); // 立ち止まっている
    const close = Undead.spawn(g, 'zombie', k.x + 30, k.y + 20, -1); // 近すぎる（攻撃の音に任せる）
    const far = Undead.spawn(g, 'skeleton', k.x + STEP_FAR + 40, k.y, -1);
    for (const u of [z, s, kn, w, close, far]) toward(u, k.x, k.y);
    toward(away, k.x - 400, k.y);
    still.moving = false;
    const pan = panOf(k.x);
    let list = approachers(g.undead, k.x, k.y, pan);
    expect(list.length).toBe(MAX_STEPPERS);
    expect(list.map((a) => [a.id, a.sound])).toEqual([[z.id, 'shuffle'], [s.id, 'bone_step']]);
    expect(list[0].pan).toBeGreaterThan(0);
    expect(list[1].pan).toBeLessThan(0);
    // 近い二体が倒れれば、次に近い屍騎士の鎧の足音
    z.deadT = 1; s.deadT = 1;
    list = approachers(g.undead, k.x, k.y, pan);
    expect(list.map((a) => [a.id, a.sound])).toEqual([[kn.id, 'armor_step']]);
  });
});
