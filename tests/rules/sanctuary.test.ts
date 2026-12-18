// 聖堂の育ち方（設計書 §55「聖堂の育ち方」）：祈りの場 → 木の礼拝堂 → 石の聖堂。格ごとにできることが違う。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { chapelTier, isHall, SHRINE, WOOD_CHAPEL, STONE_CHAPEL } from '../../src/game/buildings';
import { chapelOf, fall, found, swingBell } from '../../src/game/settlement';
import { chooseConstruction, damageBuilding, ringComplete } from '../../src/game/village';
import { shelterOf, tierUp } from '../../src/game/residents';
import { oathRoom } from '../../src/game/oath';
import * as Watch from '../../src/game/watch';
import { CHAPEL_FROM } from '../../src/game/constants';
import { addAdults, campOf, fencedOf, jumpToDusk, newGame, noRaids, run, teleport, toDay } from '../helpers/game';

/** 大工に、聖堂の建て替えを計画させる（ほかの物を先に選べば、建ったことにして続ける）。 */
function planUpgrade(g: Game, s: Settlement): Building | null {
  for (let i = 0; i < 40; i++) {
    s.stock.wood = 400; s.stock.stone = 400; s.stock.food = 400;
    for (const o of g.bOf(s)) o.hp = o.maxHp;
    const b = chooseConstruction(g, s);
    if (!b) return null;
    if (b.type === 'chapel' && b.upgrade) return b;
    b.progress = 1;
    b.supplied = true;
  }
  return null;
}

/** 柵のない村の家（人の住む家）を一軒。 */
function houseOf(g: Game, s: Settlement): Building {
  return g.bOf(s).find((b) => b.type === 'house' && g.rOf(s).some((r) => r.homeId === b.id))!;
}

describe('始まりの格', () => {
  test('始まりの集落は石の聖堂、騎士のいる柵の村は木の礼拝堂、小屋の村は祈りの場と小屋と荷車から始まる', () => {
    const g = newGame();
    expect(chapelTier(chapelOf(g, g.home)!)).toBe(STONE_CHAPEL);
    expect(chapelTier(chapelOf(g, fencedOf(g))!)).toBe(WOOD_CHAPEL);
    const camp = campOf(g);
    expect(chapelTier(chapelOf(g, camp)!)).toBe(SHRINE);
    expect(g.bOf(camp).some((b) => b.type === 'house' && b.progress >= 1)).toBe(true);
    expect(g.bOf(camp).some((b) => b.type === 'handcart')).toBe(true);
  });

  test('浄化した場所の跡は石の聖堂を直して使い、木の礼拝堂の村の跡は祈りの場から開き直す', () => {
    const g = newGame();
    const s = fencedOf(g);
    fall(g, s);
    const founders = addAdults(g, g.home, 2);
    const n = found(g, s.x, s.y, founders, g.home);
    expect(chapelTier(chapelOf(g, n)!)).toBe(SHRINE);
    expect(g.bOf(n).some((b) => b.type === 'handcart')).toBe(true);
    const home = g.home;
    fall(g, home);
    const again = found(g, home.x, home.y, addAdults(g, n, 2), n);
    const ch = chapelOf(g, again)!;
    expect(chapelTier(ch)).toBe(STONE_CHAPEL);
    expect(ch.hp).toBeLessThan(ch.maxHp);
  });
});

describe('祈りの場でできること', () => {
  test('籠もれず、食料は荷車に納め、鐘がなく、誓えない。弔いの墓地は持つ', () => {
    const g = newGame();
    const s = campOf(g);
    const ch = chapelOf(g, s)!;
    expect(isHall(ch)).toBe(false);
    const r = g.rOf(s)[0];
    r.homeId = null;
    expect(shelterOf(g, r, s)?.type).not.toBe('chapel');
    expect(g.nearestStore(s, ch.x, ch.y)?.type).toBe('handcart');
    expect(swingBell(g, s, 'ring')).toBe(false);
    expect(oathRoom(g, s)).toBe(false);
  });

  test('家が破られても鐘は鳴らず、叫び声の届く近くの家の大人だけが起きる', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    addAdults(g, s, 3);
    teleport(g, s.x, s.y + 60);
    jumpToDusk(g);
    run(g, 20);
    const house = houseOf(g, s);
    const far = g.rOf(s).find((r) => r.age >= 15 && r.job !== 'watchman' && r.job !== 'priest')!;
    // 一人を、叫び声の届かない遠くの家の中にいることにする。
    far.inside = null;
    far.x = house.x + 900; far.y = house.y;
    Watch.raise(g, s, house.x, house.y, house);
    const roused = g.watchRoused.get(s.id)!;
    expect(roused.has(far.id)).toBe(false);
    expect(g.watchMove.length).toBe(0);
  });
});

describe('建て替え', () => {
  test('大人が増えると、柵より先に木の礼拝堂を建て、荷車を片付ける。祈りの場の所にそのまま建つ', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const adults = g.rOf(s).filter((r) => r.age >= 15).length;
    addAdults(g, s, Math.max(0, CHAPEL_FROM - adults));
    const ch = planUpgrade(g, s);
    expect(ch?.upgrade?.to).toBe(WOOD_CHAPEL);
    expect(g.bOf(s).some((b) => b.type === 'palisade')).toBe(false);
    const at = { x: ch!.x, y: ch!.y };
    ch!.upgrade!.progress = 1;
    tierUp(g, ch!);
    expect(chapelTier(ch!)).toBe(WOOD_CHAPEL);
    expect({ x: ch!.x, y: ch!.y }).toEqual(at);
    chooseConstruction(g, s);
    expect(g.bOf(s).some((b) => b.type === 'handcart')).toBe(false);
    expect(g.nearestStore(s, ch!.x, ch!.y)).toBe(ch);
    expect(oathRoom(g, s)).toBe(true);
  });

  test('木の礼拝堂の村は、柵の輪が閉じて倉庫に石が貯まると、使い続けながら石の聖堂に建て替える', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y + 60);
    toDay(g);
    expect(ringComplete(g, s)).toBe(true);
    const ch = planUpgrade(g, s);
    expect(ch?.upgrade?.to).toBe(STONE_CHAPEL);
    // 建て替えの間も籠もれる。
    expect(isHall(ch!)).toBe(true);
    const r = g.rOf(s).find((o) => o.age >= 15)!;
    r.homeId = null;
    expect(shelterOf(g, r, s)).toBe(ch);
    ch!.upgrade!.progress = 1;
    tierUp(g, ch!);
    expect(chapelTier(ch!)).toBe(STONE_CHAPEL);
    expect(ch!.hp).toBe(ch!.maxHp);
  });

  test('夜襲で破られても格は下がらず、同じ格で直す', () => {
    const g = newGame();
    const s = fencedOf(g);
    const ch = chapelOf(g, s)!;
    damageBuilding(g, ch, ch.maxHp + 1);
    expect(ch.broken).toBe(true);
    expect(chapelTier(ch)).toBe(WOOD_CHAPEL);
    s.stock.wood = 400;
    expect(chooseConstruction(g, s)).toBe(ch);
    expect(chapelTier(ch)).toBe(WOOD_CHAPEL);
  });
});
