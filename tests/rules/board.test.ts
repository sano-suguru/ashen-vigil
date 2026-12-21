// 掲示板：何を建てるかは住民が決め、掲示板にはその予定と理由が出る（設計書 §5）。
import { chapelOf } from '../../src/game/settlement';
import { setChapelTier, STONE_CHAPEL } from '../../src/game/buildings';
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
    for (const t of ['brazier', 'brazier', 'storehouse'] as const) {
      // 輪に空きがなくても、あることにする（置き場所はこの試しに関わらない）。
      const at = Village.findSpot(g, s, t) ?? { x: s.x, y: s.y + 1000 };
      g.addBuilding(s, t, at.x, at.y, 0, true);
    }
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
    setChapelTier(chapelOf(g, s)!, STONE_CHAPEL); // 石を聖堂の建て替えに回さない
    s.stock.stone = 999;
    s.stock.iron = 10; // 増築の鉄だけ
    const line = () => Village.boardPlans(g, s).next.find((l) => l.startsWith('鍛冶場の増築'));
    expect(Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'smithyup')).toBe(true);
    let started = false;
    for (let i = 0; i < 40 && !started; i++) { const b = Village.chooseConstruction(g, s); if (!b) break; if (b.upgrade) started = true; else { b.progress = 1; b.hp = b.maxHp; } }
    expect(started).toBe(false);
    expect(line() === undefined || line()!.includes('先に打つ武具の鉄を残している')).toBe(true);
    s.stock.iron = 10 + Ex.knightNextIron(g, s, 1);
    for (let i = 0; i < 40 && !started; i++) { const b = Village.chooseConstruction(g, s); if (!b) break; if (b.upgrade) started = true; else { b.progress = 1; b.hp = b.maxHp; } }
    expect(started).toBe(true);
  });

  test('資材が届かず手を付けられない計画は、建てている欄に資材待ちと出し、同じ物はまとめて数える', () => {
    const g = newGame();
    const s = g.home;
    for (const b of g.bOf(s)) if (b.progress < 1) g.removeBuilding(b);
    s.stock.wood = s.stock.stone = 0;
    for (let i = 0; i < 2; i++) { const at = Village.findSpot(g, s, 'house')!; g.addBuilding(s, 'house', at.x, at.y, 0, false); }
    const plans = Village.boardPlans(g, s);
    expect(plans.doing).toEqual(['家 ×2（資材を待っている）']);
    expect(plans.stalled).toBe(true);
  });

  test('大工は修理の急ぐ順に、同じなら建物の順に直し、資材が届いた建てかけを資材待ちより先に選ぶ', () => {
    const g = newGame();
    const s = g.home;
    for (const b of g.bOf(s)) {
      if (b.progress < 1) g.removeBuilding(b);
      else b.hp = b.maxHp;
    }
    s.stock.wood = s.stock.stone = 0;
    const house = (x: number, done: boolean) => g.addBuilding(s, 'house', s.x + x, s.y, 0, done);
    const waiting = house(-120, false), ready = house(-40, false);
    ready.supplied = true;
    const first = house(40, true), second = house(120, true);
    first.hp = first.maxHp / 2;
    second.hp = second.maxHp / 4;
    expect(Village.chooseConstruction(g, s)).toBe(second);
    second.hp = second.maxHp / 2;
    expect(Village.chooseConstruction(g, s)).toBe(first);
    first.hp = first.maxHp;
    second.hp = second.maxHp;
    expect(Village.chooseConstruction(g, s)).toBe(ready);
    g.removeBuilding(ready);
    expect(Village.chooseConstruction(g, s)).toBe(waiting);
  });

  test('今日は置き場所が見つからなかった物は、次に建てる物に出さない', () => {
    const g = newGame();
    const s = g.home;
    const before = Village.boardPlans(g, s).next;
    expect(before.length).toBeGreaterThan(0);
    // 大工が探して見つからなかったことにする（chooseConstruction と同じキー）。
    const first = Village.wishes(g, s, g.bOf(s)).wants.find((w) => before[0].includes(w.why))!;
    g.planFailDay = g.clock.day;
    g.planFail.set(Village.failKey(g, s, g.bOf(s))(first.t), g.clock.day);
    expect(Village.boardPlans(g, s).next).not.toContain(before[0]);
  });

  test('資材のそろった物を、待つ物より先に出す（大工はそろった最初の物に取りかかる）', () => {
    const g = newGame();
    const s = g.home;
    for (const b of g.bOf(s)) if (b.progress < 1) g.removeBuilding(b);
    addAdults(g, s, 6);
    s.stock.wood = 3; s.stock.stone = 10; // 篝火（木材2・石2）は建てられ、家（木材18）は建てられない
    const { next } = Village.boardPlans(g, s);
    const waits = next.map((l) => l.includes('資材を待っている'));
    expect(waits).toContain(false);
    expect(waits.indexOf(true) === -1 || waits.lastIndexOf(false) < waits.indexOf(true)).toBe(true);
  });
});

