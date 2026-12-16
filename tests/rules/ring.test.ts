// 柵の輪：小さく始まり、手狭になると外へ広げる（設計書 §6）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { seasonOf } from '../../src/game/time';
import * as Village from '../../src/game/village';
import { isWall } from '../../src/game/buildings';
import { RING_RADII, FIELD_R } from '../../src/game/constants';
import { ringLv, ringR, ringSegs, wallLv, nextRingR, rimPoint, rimR, rimAt, insideRim, reachR } from '../../src/game/ring';
import { inRing } from '../../src/game/settlement';
import { isOutsideFarm } from '../../src/game/expedition';
import { newGame, fencedOf } from '../helpers/game';

/** いま建てている輪（広げている最中ならその輪）の柵を、残らず建て終える。 */
function buildRing(g: Game, s: Settlement): void {
  for (let b = Village.plan(g, s, 'palisade'); b; b = Village.plan(g, s, 'palisade')) b.progress = 1;
}

/** 畑が柵（区画）にかかるか。 */
const onWall = (f: Building, w: Building) => {
  for (let k = -4; k <= 4; k++) {
    const x = w.x + Math.cos(w.rot) * (w.w / 2) * (k / 4), y = w.y + Math.sin(w.rot) * (w.w / 2) * (k / 4);
    if (Math.abs(x - f.x) < f.w / 2 && Math.abs(y - f.y) < f.d / 2) return true;
  }
  return false;
};
/** 畑が半径 r の線をまたぐか（四隅の内と外が分かれる）。 */
const straddles = (s: Settlement, f: Building, r: number) => {
  const ds = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => Math.hypot(f.x + a * f.w / 2 - s.x, f.y + b * f.d / 2 - s.y));
  return Math.min(...ds) < r + 4 && Math.max(...ds) > r - 4;
};
const walls = (g: Game, s: Settlement, lv: number) => g.bOf(s).filter((b) => isWall(b.type) && b.ring != null && wallLv(b, s) === lv);

/** 広げる前の、次の輪（段1）の線の上の区画 i の位置（輪の半径は広げ始める時に足されるので、ここでは仮に足して測る）。 */
function nextLinePos(g: Game, s: Settlement, i: number): { x: number; y: number; rot: number } {
  s.ringRadii.push(nextRingR(s)!);
  try { return g.ringPos(s, i, s.ringRadii.length - 1); } finally { s.ringRadii.pop(); }
}

describe('柵の輪', () => {
  test('プレイヤーの集落は最も小さい輪から始まり、柵はその輪の上に立つ', () => {
    const g = newGame();
    const s = g.home;
    expect(ringLv(s)).toBe(0);
    buildRing(g, s);
    expect(Village.ringComplete(g, s)).toBe(true);
    expect(walls(g, s, 0)).toHaveLength(ringSegs(s, 0));
    for (const b of walls(g, s, 0)) expect(Math.hypot(b.x - s.x, b.y - s.y)).toBeCloseTo(RING_RADII[0], 0);
    // 輪の内側かどうかは、いまの輪で決まる。
    expect(inRing(s, s.x + RING_RADII[0] - 10, s.y)).toBe(true);
    expect(inRing(s, s.x + RING_RADII[0] + 10, s.y)).toBe(false);
  });

  test('輪が閉じていて手狭なら、外に一回り大きな輪を立て、閉じたら古い輪を取り払って資材の半分が戻る', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    // 新しい輪の線にかかる畑は、ここでは先に片づけておく（畑の扱いは下のテストで）。
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 手狭でなければ広げない。
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(1);
    // 新しい柵は外の輪に立つ（古い輪はまだ残る）。
    buildRing(g, s);
    expect(walls(g, s, 1)).toHaveLength(ringSegs(s, 1));
    for (const b of walls(g, s, 1)) expect(Math.hypot(b.x - s.x, b.y - s.y)).toBeCloseTo(RING_RADII[1], 0);
    expect(walls(g, s, 0)).toHaveLength(ringSegs(s, 0));
    const old = walls(g, s, 0);
    const refund = old.filter((b) => b.type === 'palisade').length * 2 + old.filter((b) => b.type === 'palisade_gate').length * 5;
    const wood = s.stock.wood;
    Village.growRing(g, s);
    expect(ringLv(s)).toBe(1);
    expect(s.ringGrow).toBeUndefined();
    expect(walls(g, s, 0)).toHaveLength(0);
    expect(s.stock.wood).toBe(wood + refund);
    expect(ringR(s)).toBe(RING_RADII[1]);
    // 門は同じ東西の向きのまま、新しい輪の上に。
    for (const gt of s.gates) expect(Math.hypot(gt.x - s.x, gt.y - s.y)).toBeCloseTo(RING_RADII[1], 0);
  });

  test('最も広い輪からは、もう広げない', () => {
    const g = newGame();
    const s = g.home;
    s.ringRadii = [...RING_RADII];
    s.ringLv = RING_RADII.length - 1;
    buildRing(g, s);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
  });

  test('始まりからある柵の村の畑は、柵にかからない', () => {
    const g = newGame();
    const s = fencedOf(g);
    expect(ringLv(s)).toBe(1);
    const farms = g.bOf(s).filter((b) => b.type === 'farm');
    expect(farms.length).toBeGreaterThan(0);
    for (const f of farms) expect(walls(g, s, 1).some((w) => onWall(f, w))).toBe(false);
  });

  test('広げている間に作る畑は、新しい輪の線もまたがない', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    s.cramped = true;
    Village.growRing(g, s);
    for (let n = 0; n < 2; n++) {
      const spot = Village.findSpot(g, s, 'farm')!;
      expect(spot).toBeTruthy();
      const f = g.addBuilding(s, 'farm', spot.x, spot.y, 0, true);
      expect(straddles(s, f, ringR(s, 0))).toBe(false);
      expect(straddles(s, f, ringR(s, 1))).toBe(false);
    }
  });

  test('新しい柵の線にかかる畑は、刈り入れを済ませてから取り払い、その後で柵が立つ', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 新しい輪（段1）の線に、実りかけの畑（線のすぐ外に寄って、隅だけがかかる）と、まだ耕していない畑を置く。
    const p = nextLinePos(g, s, 3), q = nextLinePos(g, s, 11);
    const a = Math.atan2(p.y - s.y, p.x - s.x), off = 40;
    const farm = g.addBuilding(s, 'farm', p.x + Math.cos(a) * off, p.y + Math.sin(a) * off, 0, true);
    farm.growth = 0.5;
    const raw = g.addBuilding(s, 'farm', q.x, q.y, 0, false);
    raw.supplied = true;
    s.cramped = true;
    const wood = s.stock.wood;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(1);
    // 耕した畑には縄が張られ、耕していない畑は片づけられて資材が戻る。
    expect(farm.evict).toBe(true);
    expect(g.building(raw.id)).toBeUndefined();
    expect(s.stock.wood).toBe(wood + 6);
    // 畑のある区画を残して柵が立ち、輪はまだ閉じない。
    buildRing(g, s);
    expect(Village.ringComplete(g, s, false, 1)).toBe(false);
    // 隣の区画の柵も、畑にめり込まない。
    expect(walls(g, s, 1).some((w) => onWall(farm, w))).toBe(false);
    expect(Village.buildBlocker(g, s, 'palisade')).toBe('柵の線にかかる畑の刈り入れを待っている');
    Village.growRing(g, s);
    expect(ringLv(s)).toBe(0);
    // 代わりの畑を先に外へ作る（直す物は無い状態で）。
    for (const o of g.bOf(s)) o.hp = o.maxHp;
    const b = Village.chooseConstruction(g, s);
    expect(b?.type).toBe('farm');
    // 刈り入れを済ませると取り払い、木材の半分が戻る。
    farm.growth = 1;
    const w2 = s.stock.wood;
    s.stock.food = 0;
    Village.afterHarvest(g, farm);
    expect(g.building(farm.id)).toBeUndefined();
    expect(s.stock.wood).toBe(w2 + 3);
    // 畑が無くなれば、残りの区画に柵が立ち、輪が閉じる。
    buildRing(g, s);
    Village.growRing(g, s);
    expect(ringLv(s)).toBe(1);
  });

  test('冬に入ったら、柵の線にかかる畑は刈り入れを待たずに取り払う。荒らされた畑はすぐ片づける', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    const p = nextLinePos(g, s, 3), q = nextLinePos(g, s, 19);
    const farm = g.addBuilding(s, 'farm', p.x, p.y, 0, true);
    const ruined = g.addBuilding(s, 'farm', q.x, q.y, 0, true);
    s.cramped = true;
    Village.growRing(g, s);
    expect(farm.evict).toBe(true);
    expect(ruined.evict).toBe(true);
    ruined.broken = true;
    Village.growRing(g, s);
    expect(g.building(ruined.id)).toBeUndefined();
    expect(g.building(farm.id)).toBeDefined();
    // 冬の夜明け。
    while (seasonOf(g.cal, g.clock.day) !== 3) g.clock.day++;
    Village.onDawn(g);
    expect(g.building(farm.id)).toBeUndefined();
  });


  test('畑は柵の外（集落の田畑の内）にも作られ、そこは夜に荒らされる「柵の外の畑」に数えない', () => {
    const g = newGame();
    const s = g.home;
    const spot = Village.findSpot(g, s, 'farm')!;
    expect(spot).toBeTruthy();
    const d = Math.hypot(spot.x - s.x, spot.y - s.y);
    expect(d).toBeGreaterThan(ringR(s));
    expect(d).toBeLessThan(FIELD_R);
    const farm = g.addBuilding(s, 'farm', spot.x, spot.y, 0, true);
    expect(isOutsideFarm(g, farm)).toBe(false);
  });
});

describe('柵の線を向きで問う（設計書 §55 の囲い足しの土台）', () => {
  test('線の上の点・内か外か・その向きの半径が、同じ線を指す', () => {
    const g = newGame();
    const s = g.home;
    for (const a of [0, 1, 2.5, 4]) {
      const on = rimPoint(s, a, 0);
      expect(Math.hypot(on.x - s.x, on.y - s.y)).toBeCloseTo(rimR(s, a));
      expect(rimAt(s, on.x, on.y)).toBeCloseTo(rimR(s, a));
      const inner = rimPoint(s, a, 10), outer = rimPoint(s, a, -10);
      expect(insideRim(s, inner.x, inner.y)).toBe(true);
      expect(insideRim(s, outer.x, outer.y)).toBe(false);
      expect(insideRim(s, outer.x, outer.y, 20)).toBe(true);
      expect(rimR(s, a)).toBeLessThanOrEqual(reachR(s));
    }
  });
});
