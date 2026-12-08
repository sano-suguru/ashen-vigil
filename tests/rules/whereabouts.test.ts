// 人がいまどこにいるか（whereabouts.ts）：主人公は体、NPC の騎士は騎士の体、体のない騎士はどこにもいない、ほかは住民の記録。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import { whereIs, outdoorsOf } from '../../src/game/whereabouts';
import { chapelOf } from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import { fencedOf, knightOf, newGame, noRaids } from '../helpers/game';

describe('人の居場所', () => {
  test('主人公は、騎士でもそうでなくても、体の所にいる', () => {
    for (const g of [newGame(), new Game(12345, undefined, { birth: 'farmer' })]) {
      const hr = Hero.heroOf(g)!;
      hr.x = g.body.x + 500;
      expect(whereIs(g, hr)).toBe(g.body);
    }
  });

  test('NPC の騎士は体の所にいて、記録の位置や建物の中かは見ない。体がなければどこにもいない', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    kr.x = n.x + 500;
    Residents.enter(g, kr, chapelOf(g, s)!);
    expect(whereIs(g, kr)).toBe(n);
    expect(outdoorsOf(g, kr)).toBe(n);
    n.gone = n.dead = true;
    expect(whereIs(g, kr)).toBeNull();
  });

  test('ふつうの住民は記録の所にいる。建物の中なら外にはいない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const r = g.rOf(s).find((o) => o.job !== 'knight' && o.id !== g.heroRid)!;
    Residents.leave(g, r);
    expect(whereIs(g, r)).toBe(r);
    Residents.enter(g, r, chapelOf(g, s)!);
    expect(whereIs(g, r)).toBe(r);
    expect(outdoorsOf(g, r)).toBeNull();
    r.alive = false;
    expect(whereIs(g, r)).toBeNull();
  });
});
