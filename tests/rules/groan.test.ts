// 夜のうめき声の出どころ（設計書 §37「夜のうめき声」）：闇の中にいる本物の亡者の方向と遠さから鳴る。
import { describe, expect, test } from 'vitest';
import { groanSources, pickGroan, GROAN_FAR } from '../../src/audio/sources';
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
