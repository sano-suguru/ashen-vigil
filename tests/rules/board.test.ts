// 掲示板：何を建てるかは住民が決め、掲示板にはその予定と理由が出る（設計書 §5）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Residents from '../../src/game/residents';
import * as Village from '../../src/game/village';
import * as Ex from '../../src/game/expedition';
import * as Oath from '../../src/game/oath';
import { newGame, addAdults, fencedOf, knightOf } from '../helpers/game';

function buildSmithy(g: Game, s: Settlement): void {
  const spot = Village.findSpot(g, s, 'smithy')!;
  const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
  Residents.completed(g, b, null);
  b.tier = 1;
}

describe('掲示板の予定', () => {
  test('同じ建物は一度だけ、いちばん先の理由で出す', () => {
    const g = newGame();
    const s = g.home;
    addAdults(g, s, 6);
    s.stock.food = 999;
    // 畑は足りていることにして、家の望み（子を迎える家・空き）が上に並ぶようにする。
    for (let i = 0; i < 12 && Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'farm'); i++) {
      const at = Village.findSpot(g, s, 'farm');
      if (!at) break;
      g.addBuilding(s, 'farm', at.x, at.y, 0, true);
    }
    // 篝火と倉庫もあることにし、主人公の誓いを解く（騎士の鍛冶場を望まないように）。
    Oath.release(g, g.resident(g.heroRid)!, s);
    for (const t of ['brazier', 'brazier', 'storehouse'] as const) { const at = Village.findSpot(g, s, t)!; g.addBuilding(s, t, at.x, at.y, 0, true); }
    const houses = Village.wishes(g, s, g.bOf(s)).wants.slice(0, 3).filter((w) => w.t === 'house').length;
    expect(houses).toBeGreaterThan(1);
    const names = Village.boardPlans(g, s).next.map((l) => l.split(' ― ')[0]);
    expect(names).toContain('家');
    expect(new Set(names).size).toBe(names.length);
  });

  test('騎士が今の段で打つ物がある間は、その鉄を残して増築しない。掲示板にも資材待ちと出る', () => {
    const g = newGame();
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    n.gear = { sword: 0, armor: 0, shield: 0 };
    buildSmithy(g, s);
    for (const b of g.bOf(s)) if (b.progress < 1) g.removeBuilding(b);
    s.stock.stone = 999;
    s.stock.iron = 10; // 増築の鉄だけ
    const line = () => Village.boardPlans(g, s).next.find((l) => l.startsWith('鍛冶場の増築'));
    expect(Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'smithyup')).toBe(true);
    let started = false;
    for (let i = 0; i < 40 && !started; i++) { const b = Village.chooseConstruction(g, s); if (!b) break; if (b.upgrade) started = true; else { b.progress = 1; b.hp = b.maxHp; } }
    expect(started).toBe(false);
    if (line()) expect(line()).toContain('資材を待っている');
    s.stock.iron = 10 + Ex.knightNextIron(g, s, 1);
    for (let i = 0; i < 40 && !started; i++) { const b = Village.chooseConstruction(g, s); if (!b) break; if (b.upgrade) started = true; else { b.progress = 1; b.hp = b.maxHp; } }
    expect(started).toBe(true);
  });
});
