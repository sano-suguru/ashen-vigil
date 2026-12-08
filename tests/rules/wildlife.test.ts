// 獣（設計書 §17）：主人公から遠い獣は、毎コマではなく、何コマかぶんをまとめて動かす（画面にも狩りにも出ないため）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Animal } from '../../src/game/types';
import { newGame, reload, STEP } from '../helpers/game';

/** 主人公から縦横ともに far より遠い（near なら近い）、歩いている獣を一頭。 */
function animalAt(g: Game, far: boolean): Animal {
  const k = g.body;
  const a = g.animals.find((o) => o.state !== 'down' && (far ? Math.abs(o.x - k.x) > 2000 || Math.abs(o.y - k.y) > 2000 : Math.abs(o.x - k.x) < 1000 && Math.abs(o.y - k.y) < 1000));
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
});
