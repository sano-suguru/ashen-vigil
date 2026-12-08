// 吊られ屍（設計書 §28）：森の木に吊られて待ち、真下に来た者へ予兆の後に落ちてくる。
// 落ちた所の者に重い一撃。主人公が回避でよければ、落ちた屍はしばらく起き上がれない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, HANG } from '../../src/game/undead';
import { B_FOREST, B_FARM } from '../../src/world/terrain';
import { newGame, run, addAdults, noRaids, toDay } from '../helpers/game';

/** 集落から離れた空き地に、吊られた屍を一体置く（主人公は遠くへ）。 */
function hangingAt(g: Game): ReturnType<Game['spawnUndead']> {
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  const u = g.spawnUndead('hanged', g.home.x + 500, g.home.y, -1);
  u.sid = g.home.id;
  u.hang = true;
  return u;
}

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

describe('吊られ屍', () => {
  test('屍者よりやや遅く、体力は屍者と同じ', () => {
    expect(USTATS.hanged.hp).toBe(USTATS.zombie.hp);
    expect(USTATS.hanged.speed).toBeLessThan(USTATS.zombie.speed);
  });

  test('吊られている間は、誰も来なければ動かず落ちない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = hangingAt(g);
    const x0 = u.x, y0 = u.y;
    run(g, 3, { each: keepNight(g) });
    expect(u.hang).toBe(true);
    expect(u.x).toBe(x0); expect(u.y).toBe(y0);
  });

  test('真下に住民が来ると、きしむ予兆（0.6 秒）の後に落ちて、屍者の倍ほどの一撃を与える', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const u = hangingAt(g);
    const [r] = addAdults(g, g.home, 1);
    r.x = u.x + 4; r.y = u.y; r.task = null; r.hp = 100;
    run(g, 0.2, { each: () => { keepNight(g)(); r.x = u.x + 4; r.y = u.y; } });
    expect(u.hang).toBe(true);
    expect(u.dropT).toBeGreaterThan(0);
    run(g, HANG.warn, { each: () => { keepNight(g)(); r.x = u.x + 4; r.y = u.y; } });
    expect(u.hang).toBe(false);
    expect(100 - r.hp).toBeGreaterThanOrEqual(USTATS.hanged.dmg * HANG.dmgMul * 0.9);
  });

  test('主人公が回避でよけると一撃は当たらず、落ちた屍は 2 秒起き上がれない', () => {
    const g = newGame();
    const u = hangingAt(g);
    g.body.x = u.x + 3; g.body.y = u.y;
    const hp = g.body.hp;
    g.body.invulnT = 0.3; // 回避の最中
    UndeadSys.drop(g, u);
    expect(g.body.hp).toBe(hp);
    expect(u.hang).toBe(false);
    expect(u.staggerT).toBeGreaterThanOrEqual(HANG.missDown);
  });

  test('よけなければ主人公に当たる', () => {
    const g = newGame();
    const u = hangingAt(g);
    g.body.x = u.x + 3; g.body.y = u.y; g.body.invulnT = 0;
    const hp = g.body.hp;
    UndeadSys.drop(g, u);
    expect(g.body.hp).toBeLessThan(hp);
    expect(u.staggerT).toBe(0);
  });

  test('深い森から来る群れでは、屍者の枠の 2 割までが吊られ屍になり（吊る木があれば）、ほかの土地では出ない', () => {
    const g = newGame();
    // 集落と場所の間に木の多い所を選ぶ（木がなければ吊られない）。
    const tree = g.world.props.find((p) => p.kind === 'tree' && !p.hidden && p.amount > 0 && Math.hypot(p.x - g.home.x, p.y - g.home.y) > 600)!;
    const site = { x: g.home.x + (tree.x - g.home.x) * 2, y: g.home.y + (tree.y - g.home.y) * 2 };
    const N = 2000;
    let forest = 0, farm = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.hangSpot(g, { ...site, biome: B_FOREST }, g.home)) forest++;
      if (UndeadSys.hangSpot(g, { ...site, biome: B_FARM }, g.home)) farm++;
    }
    expect(forest).toBeGreaterThan(0);
    expect(forest / N).toBeLessThan(0.25);
    expect(farm).toBe(0);
  });
});
