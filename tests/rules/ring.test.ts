// 柵の輪：小さく始まり、手狭になると一方に区画を囲い足す。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { seasonOf } from '../../src/game/time';
import * as Village from '../../src/game/village';
import { isWall, turnedHalf } from '../../src/game/buildings';
import { G_WATER } from '../../src/world/world';
import { toggleGate } from '../../src/interact';
import * as Residents from '../../src/game/residents';
import * as Gate from '../../src/game/gate';
import * as Watch from '../../src/game/watch';
import { findPath } from '../../src/world/nav';
import { RING_RADII, FIELD_R } from '../../src/game/constants';
import { innerWall, ringLv, ringR, ringSegs, wallLv, rimPoint, rimR, rimAt, insideRim, reachR, sharedSegs, lineOf, wallSegs } from '../../src/game/ring';
import { defenseOf } from '../../src/game/life';
import { inRing } from '../../src/game/settlement';
import { isOutsideFarm } from '../../src/game/expedition';
import { jumpToDawn, jumpToDusk, newGame, fencedOf, reload, run, teleport, toDay, noRaids, clearFallen } from '../helpers/game';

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

/**
 * 広げる前の、次の段（最初の門の外へ囲い足した線）の、囲い足した区画のうち j 番目の位置
 * （次の段の形は広げ始める時に足されるので、ここでは仮に足して測る）。
 */
function nextLinePos(g: Game, s: Settlement, j: number): { x: number; y: number; rot: number } {
  s.ringRadii.push(ringR(s));
  (s.ringShapes ??= [])[s.ringRadii.length - 1] = Village.annexShape(s, s.gates[0])!;
  try {
    const next = s.ringRadii.length - 1, keep = sharedSegs(s, ringLv(s), next);
    const fresh = [...Array(ringSegs(s, next)).keys()].filter((i) => !keep.has(i) && !lineOf(s, next)[i].side);
    return g.ringPos(s, fresh[j], next);
  } finally { s.ringRadii.pop(); s.ringShapes.length = s.ringRadii.length; }
}

describe('柵の輪', () => {
  test('プレイヤーの集落は最も小さい輪から始まり、柵はその輪の上に立つ', () => {
    const g = newGame();
    clearFallen(g); // 町の壁の残りは柵の線の一部になる（fallen.test.ts）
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

  test('同じ区画に柵と石壁が重なっても一つと数え、最後の石壁が建ち上がると石の輪になる', () => {
    const g = newGame(), s = g.home;
    clearFallen(g);
    buildRing(g, s);
    const first = Village.plan(g, s, 'stonewall')!;
    for (let b = Village.plan(g, s, 'stonewall'); b; b = Village.plan(g, s, 'stonewall')) b.progress = 1;
    expect(Village.ringComplete(g, s)).toBe(true);
    expect(Village.ringComplete(g, s, true)).toBe(false);
    const fence = walls(g, s, 0).find((b) => b.ring === first.ring && b !== first)!;
    g.removeBuilding(fence);
    expect(Village.ringComplete(g, s)).toBe(false);
    first.progress = 1;
    expect(Village.ringComplete(g, s, true)).toBe(true);
  });

  test('輪が閉じていて手狭なら、門の外に区画を囲い足し、閉じたら内に入った古い柵だけを取り払って資材の半分が戻る', () => {
    const g = newGame();
    clearFallen(g); // 町の壁の残りは柵の線の一部になる（fallen.test.ts）
    const s = g.home;
    buildRing(g, s);
    // 新しい柵の線にかかる畑は、ここでは先に片づけておく（畑の扱いは下のテストで）。
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 手狭でなければ広げない。
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(1);
    // 門の外の側だけが外へ出て、反対の側は今の輪のまま。
    const gate = s.gates[0], other = s.gates[1];
    expect(rimR(s, gate.angle, 1)).toBeGreaterThan(ringR(s) + 50);
    expect(rimR(s, other.angle, 1)).toBe(ringR(s));
    // 土台のままの所の柵は建て直さず、囲い足した区画の柵だけが新しく立つ。
    const before = walls(g, s, 0).length;
    const keep = sharedSegs(s, 0, 1);
    buildRing(g, s);
    expect(walls(g, s, 1)).toHaveLength(ringSegs(s, 1) - keep.size);
    expect(walls(g, s, 0)).toHaveLength(before);
    const old = walls(g, s, 0).filter((b) => ![...keep.values()].includes(b.ring!));
    expect(old.length).toBeGreaterThan(0);
    const refund = old.filter((b) => b.type === 'palisade').length * 2 + old.filter((b) => b.type === 'palisade_gate').length * 5;
    const wood = s.stock.wood;
    Village.growRing(g, s);
    expect(ringLv(s)).toBe(1);
    expect(s.ringGrow).toBeUndefined();
    expect(walls(g, s, 0)).toHaveLength(0);
    expect(walls(g, s, 1)).toHaveLength(ringSegs(s, 1));
    expect(Village.ringComplete(g, s)).toBe(true);
    expect(s.stock.wood).toBe(wood + refund);
    // 囲い足した側の門は区画の外の柵へ移り、反対の門はそのまま。
    expect(Math.hypot(s.gates[0].x - s.x, s.gates[0].y - s.y)).toBeCloseTo(rimR(s, gate.angle), 0);
    expect(Math.hypot(s.gates[1].x - s.x, s.gates[1].y - s.y)).toBeCloseTo(ringR(s), 0);
    for (const gt of s.gates) expect(walls(g, s, 1).find((b) => b.ring === gt.ring)?.type).toBe('palisade_gate');
    // 囲い足した区画は、内に入る。
    const deep = rimPoint(s, gate.angle, 20);
    expect(inRing(s, deep.x, deep.y)).toBe(true);
  });

  /** 柵の輪を、残らず石に建て替える。 */
  function stoneRing(g: Game, s: Settlement): void {
    for (let b = Village.plan(g, s, 'stonewall'); b; b = Village.plan(g, s, 'stonewall')) {
      for (const o of walls(g, s, ringLv(s))) if (o !== b && o.ring === b.ring) g.removeBuilding(o);
      b.progress = 1;
    }
    expect(Village.ringComplete(g, s, true)).toBe(true);
  }
  /** 区画を一度囲い足し、柵を閉じる。 */
  function annex(g: Game, s: Settlement): void {
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeDefined();
    buildRing(g, s);
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
  }
  /** 石の輪の村を、一度囲い足した所まで進める。 */
  function innerVillage(): { g: Game; s: Settlement; gate: Building } {
    const g = newGame(), s = g.home;
    clearFallen(g);
    noRaids(g);
    buildRing(g, s);
    stoneRing(g, s);
    annex(g, s);
    Village.rebuildNav(g);
    return { g, s, gate: g.bOf(s).find((b) => b.type === 'stonewall_gate' && innerWall(b, s))! };
  }

  test('石壁の輪を囲い足すと、内に入る石壁と門は隙間なく残り、保存しても残る', () => {
    const { g, s, gate } = innerVillage();
    const keep = new Set(sharedSegs(s, 0, 1).values());
    const old = [...Array(ringSegs(s, 0)).keys()].filter((i) => !keep.has(i));
    const left = g.bOf(s).filter((b) => innerWall(b, s));
    expect(left.map((b) => b.ring).sort((a, b) => a! - b!)).toEqual(old);
    expect(left.every((b) => b.type.startsWith('stonewall'))).toBe(true);
    expect(gate).toBeDefined();
    const h = reload(g);
    expect(h.bOf(h.home).filter((b) => innerWall(b, h.home))).toHaveLength(left.length);
  });

  test('内に入る線に木の柵が混じれば、石壁も取り払う（途切れた線では籠もれない）', () => {
    const g = newGame(), s = g.home;
    clearFallen(g);
    buildRing(g, s);
    stoneRing(g, s);
    const w = walls(g, s, 0).find((b) => b.ring === s.gates[0].ring)!;
    g.removeBuilding(w);
    buildRing(g, s);
    annex(g, s);
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(0);
  });

  test('石壁を残して囲い足しを重ねても、脇の線は残さず、囲い足した所のどこへも内から歩いて行ける', () => {
    const { g, s } = innerVillage();
    for (let n = 0; n < 2; n++) { stoneRing(g, s); annex(g, s); }
    Village.rebuildNav(g);
    for (const b of g.bOf(s).filter((b) => innerWall(b, s))) expect(lineOf(s, b.ringLv)[b.ring!].side).toBe(false);
    const from = rimPoint(s, s.gates[1].angle, 40);
    let tried = 0;
    for (const seg of lineOf(s)) {
      if (seg.side || seg.r <= ringR(s)) continue;
      const to = rimPoint(s, seg.a, 45);
      if (g.world.nav[g.world.cellOf(to.x, to.y)] !== 0) continue;
      tried++;
      expect(findPath(g.world, from.x, from.y, to.x, to.y), `向き ${seg.a}`).toBeTruthy();
    }
    expect(tried).toBeGreaterThan(3);
  });

  test('内に残した石壁と門の前後には家を建てず、囲い足した区画にはまだ家が建つ', () => {
    const { g, s } = innerVillage();
    const inner = g.bOf(s).filter((b) => innerWall(b, s));
    let out = 0;
    for (let n = 0; n < 40; n++) {
      const h = Village.plan(g, s, 'house');
      if (!h) break;
      h.progress = 1;
      if (Math.hypot(h.x - s.x, h.y - s.y) > ringR(s)) out++;
      for (const w of inner) {
        const { hw, hd } = turnedHalf(w.w, w.d, w.rot);
        expect(Math.abs(w.x - h.x) < hw + h.w / 2 && Math.abs(w.y - h.y) < hd + h.d / 2).toBe(false);
      }
    }
    expect(out).toBeGreaterThan(0);
  });

  test('石の輪でも、土地に深い区画が収まらない大きな輪は、石壁を取り払ってふつうに囲い足す', () => {
    const g = newGame(), s = fencedOf(g);
    clearFallen(g);
    expect(ringR(s)).toBe(RING_RADII[1]);
    buildRing(g, s);
    stoneRing(g, s);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeDefined();
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    buildRing(g, s);
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(0);
  });

  test('内に残した門は夜も開いていて、外の囲いが破られて警鐘が鳴ると閉まり、夜明けにまた開く', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    run(g, 3);
    const outer = g.bOf(s).find((b) => b.type.endsWith('_gate') && !innerWall(b, s))!;
    expect(outer.open).toBe(false);
    expect(gate.open).toBe(true);
    Watch.raise(g, s, outer.x, outer.y, outer);
    run(g, 5);
    expect(gate.open).toBe(false);
    expect(Gate.innerGate(g, gate)).toBe(true);
    jumpToDawn(g);
    expect(gate.open).toBe(true);
  });

  test('もう一方の門の外を囲い足す時も、その区画の奥行きで石壁を残すか決める（先に囲い足した区画に引きずられない）', () => {
    // 先の区画が深くても、新しい区画が浅ければ（外の柵がまだ木）、そこの石壁は残さない。
    const { g, s } = innerVillage();
    const had = g.bOf(s).filter((b) => innerWall(b, s)).length;
    s.gates.reverse();
    annex(g, s);
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(had);
    // 先の区画が浅くて石壁が残っていなくても、新しい区画が深ければ、そこの石壁は残す。
    const h = newGame(), t = h.home;
    clearFallen(h);
    buildRing(h, t);
    annex(h, t);
    expect(h.bOf(t).filter((b) => innerWall(b, t))).toHaveLength(0);
    stoneRing(h, t);
    annex(h, t); // 浅い区画の両脇へ広げるより、深い区画の置けるもう一方の門を先に選ぶ
    expect(h.bOf(t).filter((b) => innerWall(b, t)).length).toBeGreaterThan(0);
  });

  /** 囲い足した形を cells に決めて（ふつうの広げ方では遠回りになる形を直に作る）、柵を閉じる。 */
  function growTo(g: Game, s: Settlement, cells: number[]): void {
    s.ringRadii.push(ringR(s));
    s.ringShapes![s.ringRadii.length - 1] = cells;
    s.ringGrow = s.ringRadii.length - 1;
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    buildRing(g, s);
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
  }

  test('石壁を残せない広げ方をしたら、つながる所に前に残した石壁も取り払う。輪を一周しても止まらずに終わる', () => {
    const { g, s } = innerVillage();
    const base = ringR(s), cells = s.ringShapes![ringLv(s)]!;
    growTo(g, s, cells.map((r) => Math.max(r, base + 95)));
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(0);
    growTo(g, s, cells.map((_, i) => base + (i < 10 ? 135 : 95)));
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(0);
  });

  test('内に入る弧に水の側があれば、石壁は残さない（冬に凍ると、門を閉めても入られる）', () => {
    const g = newGame(), s = g.home;
    clearFallen(g);
    noRaids(g);
    buildRing(g, s);
    stoneRing(g, s);
    const i = s.gates[0].ring! + 1, p = g.ringPos(s, i);
    g.world.ground[g.world.cellOf(p.x, p.y)] = G_WATER;
    s.openSegs = [[i]];
    g.removeBuilding(g.bOf(s).find((b) => isWall(b.type) && b.ring === i)!);
    annex(g, s);
    expect(g.bOf(s).filter((b) => innerWall(b, s))).toHaveLength(0);
  });

  test('夜に内に残した門を開けても、警鐘が鳴っていなければ、離れた後も開いたまま', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    run(g, 3);
    toggleGate(g, gate);
    expect(gate.open).toBe(false);
    toggleGate(g, gate);
    expect(gate.open).toBe(true);
    run(g, 20);
    expect(gate.open).toBe(true);
  });

  test('石壁を残した集落でも、建てた家と見張り台の戸口へは、囲いの内を歩いて行ける', () => {
    for (const seed of [2, 4]) { // どちらも、確かめずに建てると行けない家ができた世界
      const g = newGame(seed), s = g.home;
      clearFallen(g);
      buildRing(g, s);
      for (let n = 0; n < 3; n++) {
        stoneRing(g, s);
        annex(g, s);
        for (const [type, max] of [['house', 20], ['watchtower', 2], ['brazier', 3]] as const) for (let k = 0; k < max; k++) {
          const b = Village.plan(g, s, type);
          if (!b) break;
          b.progress = 1;
        }
      }
      Village.rebuildNav(g);
      const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
      for (const b of g.bOf(s)) if (b.type === 'house' || b.type === 'watchtower')
        expect(findPath(g.world, ch.doorX, ch.doorY + 6, b.doorX, b.doorY + 6), `${seed} の ${b.type}`).toBeTruthy();
    }
  });

  test('囲いが無傷なら、内に敵が現れて警鐘が鳴っても、内に残した門は閉めない', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    run(g, 3);
    Watch.raise(g, s, s.x, s.y + 60);
    expect(gate.open).toBe(true);
    // 囲いの水の側が凍って空いていれば、そこが破れ目なので閉める。
    (s.openSegs ??= [])[ringLv(s)] = [0];
    const p = g.ringPos(s, 0);
    g.world.ground[g.world.cellOf(p.x, p.y)] = G_WATER;
    g.world.riverMode = 'frozen';
    Watch.raise(g, s, s.x, s.y + 60);
    expect(gate.open).toBe(false);
  });

  test('内に残した石壁が叩かれたら、守り手はその石壁の石段に上がって射る', () => {
    const { g, s } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    run(g, 3);
    for (const b of g.bOf(s).filter((b) => b.type === 'watchtower')) g.removeBuilding(b);
    const wall = g.bOf(s).find((b) => innerWall(b, s) && Watch.hasStair(b))!;
    g.watchStruck.clear();
    Watch.onStruck(g, wall);
    expect(g.watchStruck.get(s.id)![0].perch).toBe(true);
  });

  test('夜に外の柵と内の石壁が両方破られたら、守り手は遠くても外の柵から塞ぐ', () => {
    const { g, s } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const inner = g.bOf(s).find((b) => innerWall(b, s) && b.type === 'stonewall')!;
    const outer = g.bOf(s).find((b) => b.type === 'palisade' && !innerWall(b, s))!;
    s.stock.wood = 50;
    for (const b of [inner, outer]) Village.damageBuilding(g, b, b.hp + 1);
    r.x = s.x + (inner.x - s.x) * 0.8; r.y = s.y + (inner.y - s.y) * 0.8;
    run(g, 90, { until: () => !inner.broken || !outer.broken });
    expect([outer.broken, inner.broken]).toEqual([false, true]);
  });

  test('内に残した門が閉まった後でも、内にいる守り手は門を開けてもらって外の破れ目を塞ぐ', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const outer = g.bOf(s).find((b) => b.type === 'palisade' && !innerWall(b, s) && lineOf(s)[b.ring!].r > ringR(s) && !lineOf(s)[b.ring!].side)!;
    s.stock.wood = 50;
    Village.damageBuilding(g, outer, outer.hp + 1);
    expect(gate.open).toBe(false);
    r.x = s.x + (gate.x - s.x) * 0.7; r.y = s.y + (gate.y - s.y) * 0.7;
    r.path = [];
    run(g, 90, { until: () => !outer.broken });
    expect(outer.broken).toBe(false);
  });

  test('門を開けさせない歩き方（敵と戦う・下がる）では、閉じた内の門に突き当たっても開かない', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    Gate.shutInner(g, s.id);
    const r = g.rOf(s).find((o) => o.id !== g.heroRid && Watch.canWatch(g, o))!;
    const at = (k: number) => ({ x: s.x + (gate.x - s.x) * k, y: s.y + (gate.y - s.y) * k });
    const tryWalk = (knock: false | 'inner') => {
      Object.assign(r, at(1.15)); r.path = []; r.pathFor = '';
      const to = at(0.7);
      for (let i = 0; i < 60; i++) { Residents.walkTo(g, r, to.x, to.y, 1 / 30, 4, knock); Gate.update(g, 1 / 30); if (g.gateAjar.has(gate.id)) return true; }
      return false;
    };
    expect(tryWalk(false)).toBe(false);
    expect(tryWalk('inner')).toBe(true);
  });

  test('外の囲いに柵の欠けた所があれば、壊れた物が残っていなくても、内に敵が入った時に門を閉める', () => {
    const { g, s, gate } = innerVillage();
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    g.removeBuilding(g.bOf(s).find((b) => b.type === 'palisade' && !innerWall(b, s))!);
    Watch.raise(g, s, s.x, s.y + 60);
    expect(gate.open).toBe(false);
  });

  test('外の柵と内の石壁が両方破られたら、外の柵から直す', () => {
    const { g, s } = innerVillage();
    const inner = g.bOf(s).find((b) => innerWall(b, s) && b.type === 'stonewall')!;
    const outer = g.bOf(s).find((b) => b.type === 'palisade' && !innerWall(b, s))!;
    for (const b of [inner, outer]) { b.broken = true; b.hp = 0; }
    expect(Village.chooseConstruction(g, s)).toBe(outer);
    outer.broken = false; outer.hp = outer.maxHp;
    expect(Village.chooseConstruction(g, s)).toBe(inner);
  });

  test('囲い足しを重ねると、同じ門の外の区画が両脇へ広がる', () => {
    const g = newGame();
    const s = g.home;
    const first = Village.annexShape(s, s.gates[0])!;
    s.ringRadii.push(ringR(s));
    s.ringShapes = [undefined, first];
    s.ringLv = 1;
    const second = Village.annexShape(s, s.gates[0])!;
    const wide = (cells: number[]) => cells.filter((r) => r > ringR(s)).length;
    expect(wide(second)).toBe(wide(first) + 2);
    expect(Math.max(...second)).toBe(Math.max(...first));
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
      expect(straddles(s, f, rimAt(s, f.x, f.y, 0))).toBe(false);
      expect(straddles(s, f, rimAt(s, f.x, f.y, 1))).toBe(false);
    }
  });

  test('新しい柵の線にかかる落ちた町の跡は、残りの木と石を蓄えに入れて取り払う', () => {
    const g = newGame();
    clearFallen(g);
    const s = g.home;
    buildRing(g, s);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    const p = nextLinePos(g, s, 0);
    const ruin = g.addBuilding(s, 'burnthouse', p.x, p.y, 0, true);
    ruin.left = { wood: 4, stone: 5 };
    s.cramped = true;
    const { wood, stone } = s.stock;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(1);
    expect(g.building(ruin.id)).toBeUndefined();
    expect(s.stock.wood).toBe(wood + 4);
    expect(s.stock.stone).toBe(stone + 5);
  });

  test('新しい柵の線にかかる畑は、刈り入れを済ませてから取り払い、その後で柵が立つ', () => {
    const g = newGame();
    const s = g.home;
    clearFallen(g);
    buildRing(g, s);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 新しい輪（段1）の線に、実りかけの畑（線のすぐ外に寄って、隅だけがかかる）と、まだ耕していない畑を置く。
    const p = nextLinePos(g, s, 0), q = nextLinePos(g, s, 3);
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
    clearFallen(g); // 町の壁の残りは柵の線の一部になる（fallen.test.ts）
    const s = g.home;
    buildRing(g, s);
    const p = nextLinePos(g, s, 0), q = nextLinePos(g, s, 3);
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

describe('水と崖の側の柵', () => {
  test('柵を立てない区画（深い水・崖の上）には柵を計画せず、輪が閉じたかと石壁の数はその区画を除いて見る', () => {
    const g = newGame();
    clearFallen(g); // 町の壁の残りは柵の線の一部になる（fallen.test.ts）
    const s = g.home;
    const n = ringSegs(s);
    s.openSegs = [[3, 4, 5]];
    buildRing(g, s);
    expect(walls(g, s, 0).map((b) => b.ring)).not.toContain(4);
    expect(walls(g, s, 0)).toHaveLength(n - 3);
    expect(Village.ringComplete(g, s)).toBe(true);
    expect(wallSegs(s)).toBe(n - 3);
  });

  test('囲い足す線の門の区画が深い水の上に乗るなら、その線では広げない（門のない側ができない）', () => {
    const g = newGame();
    const s = g.home;
    buildRing(g, s);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 東の門の外の土地が深い水だとする（柵の下の地面を、東の門のまわりだけ深い水に見せる）。
    const real = g.world.noFenceAt.bind(g.world);
    g.world.noFenceAt = (x, y) => (Math.hypot(x - s.x, y - s.y) > ringR(s) + 40 && Math.abs(Math.atan2(y - s.y, x - s.x)) < 0.3) || real(x, y);
    try {
      s.cramped = true;
      Village.growRing(g, s);
      // 東では広げず、西の門の側へ広げる。
      expect(s.ringGrow).toBe(1);
      expect(rimR(s, 0, 1)).toBe(ringR(s));
      expect(rimR(s, Math.PI, 1)).toBeGreaterThan(ringR(s) + 50);
    } finally {
      g.world.noFenceAt = real;
    }
  });

  test('柵の長さの全体が深い水の上の区画は柵を立てない所、陸の区画は立てる所', () => {
    const g = newGame();
    const w = g.world;
    // いちばん太い川の真ん中に、流れに沿って柵を置いてみる。
    const r = w.rivers.reduce((a, b) => (Math.max(...b.pts.map((p) => p.w)) > Math.max(...a.pts.map((p) => p.w)) ? b : a));
    const i = r.pts.reduce((k, p, j) => (p.w > r.pts[k].w ? j : k), 0), p = r.pts[i], q = r.pts[Math.min(i + 1, r.pts.length - 1)];
    const along = Math.atan2(q.y - p.y, q.x - p.x);
    expect(w.fenceSeg(p.x - Math.sin(along) * 200, p.y + Math.cos(along) * 200, p.x, p.y, along)).toBe('open');
    const s = g.home, at = g.ringPos(s, 0, 0);
    expect(w.fenceSeg(s.x, s.y, at.x, at.y, at.rot)).toBe('wall');
  });

  test('真ん中が深い水にかかる柵も、陸にかかる端の内から大工が建て、輪が閉じる', () => {
    // シード 2 のプレイヤーの集落は、川べりに開き、始まりの輪の一区画の真ん中が深い水にかかる。
    const g = newGame(2);
    noRaids(g);
    toDay(g);
    const s = g.home;
    let wet = -1;
    for (let i = 0; i < ringSegs(s); i++) {
      const p = g.ringPos(s, i, 0);
      if (g.world.noFenceAt(p.x, p.y) && g.world.fenceSeg(s.x, s.y, p.x, p.y, p.rot) === 'wall') wet = i;
    }
    expect(wet).toBeGreaterThanOrEqual(0);
    for (let b = Village.plan(g, s, 'palisade'); b; b = Village.plan(g, s, 'palisade')) if (b.ring !== wet) b.progress = 1;
    s.stock.wood = 200;
    s.stock.food = 200;
    const wall = g.bOf(s).find((b) => isWall(b.type) && b.ring === wet)!;
    expect(run(g, 300, { until: () => wall.progress >= 1 })).toBe(true);
    expect(Village.ringComplete(g, s)).toBe(true);
  });
});

describe('柵の線を向きで問う（囲い足しの土台）', () => {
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

describe('囲い足し', () => {
  test('二段目の輪から始まる柵の村も、門の外に区画を囲い足せる', () => {
    const g = newGame();
    const s = fencedOf(g);
    expect(ringR(s)).toBe(RING_RADII[1]);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBe(ringLv(s) + 1);
  });
});

describe('囲い足した区画と畑', () => {
  test('囲い足した区画の内には畑を作らない（家を建てるために囲い足した所）', () => {
    const g = newGame();
    const s = fencedOf(g);
    for (const b of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(b);
    // 東の門の外へ囲い足した形にする（柵は建て終えたことにしない。形だけで畑の置き場所を見る）。
    s.ringRadii.push(ringR(s));
    (s.ringShapes ??= [])[s.ringRadii.length - 1] = Village.annexShape(s, s.gates[0])!;
    s.ringLv = s.ringRadii.length - 1;
    for (let n = 0; n < 8; n++) {
      const spot = Village.findSpot(g, s, 'farm');
      if (!spot) break;
      const f = g.addBuilding(s, 'farm', spot.x, spot.y, 0, true);
      const inside = Math.hypot(f.x - s.x, f.y - s.y) < rimAt(s, f.x, f.y);
      expect(inside && rimAt(s, f.x, f.y) > ringR(s), '囲い足した区画の内').toBe(false);
    }
  });

});


describe('冬の付け柵', () => {
  // シード 12 の八つ目の集落（沼の高床の村）は、輪の二区画が湖の深い水の上で、柵を立てない。
  const setup = () => {
    const g = newGame(12);
    noRaids(g);
    toDay(g);
    const s = g.settlements[7];
    expect(Village.waterSegs(g, s)).toEqual([21, 22]);
    s.stock.wood = 200;
    s.stock.food = 200;
    // 建てかけ・傷んだ物を片付けておく（大工は傷んだ物を先に直す）。
    for (const b of g.bOf(s)) { b.progress = 1; b.hp = b.maxHp; b.broken = false; b.plug = undefined; }
    return { g, s };
  };
  const ice = (g: Game, s: Settlement) => g.bOf(s).filter((b) => b.winter);
  const finish = (g: Game, s: Settlement) => { for (let b = Village.chooseConstruction(g, s); b?.winter && b.progress < 1; b = Village.chooseConstruction(g, s)) b.progress = 1; };

  test('岸が凍り始めると、水の側の付け柵を建てたい物の先頭に置いて掲示板にも出し、全部が凍った時に付け柵のない水の側を破れ目と数える', () => {
    const { g, s } = setup();
    expect(Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'icefence')).toBe(false);
    g.world.setRiverMode('icing');
    expect(Village.wishes(g, s, g.bOf(s)).wants[0].t).toBe('icefence');
    expect(Village.boardPlans(g, s).next[0]).toMatch(/^付け柵 ― /);
    // 岸だけが凍る間は、真ん中の流れがまだ渡れないので破れ目ではない。
    expect(Village.iceBreach(g, s)).toBe(false);
    g.world.setRiverMode('frozen');
    expect(Village.iceBreach(g, s)).toBe(true);
    const def0 = defenseOf(g, s);
    g.world.setRiverMode('icing');
    finish(g, s);
    expect(ice(g, s).map((b) => b.ring).sort()).toEqual([21, 22]);
    g.world.setRiverMode('frozen');
    expect(Village.iceBreach(g, s)).toBe(false);
    expect(defenseOf(g, s)).toBeGreaterThan(def0);
    g.world.setRiverMode('normal');
  });

  test('資材を待つ建てかけの物があっても、付け柵を先に計画する。建ち上がっても柵の輪が閉じたとは記さない', () => {
    const { g, s } = setup();
    const wall = g.addBuilding(s, 'stonewall', s.x, s.y + 400, 0, false);
    s.stock.stone = 0;
    g.world.setRiverMode('icing');
    expect(Village.chooseConstruction(g, s)?.winter).toBe(true);
    g.removeBuilding(wall);
    const n = g.chronicle.length;
    expect(run(g, 300, { until: () => ice(g, s).length === 2 && ice(g, s).every((o) => o.progress >= 1) })).toBe(true);
    expect(g.chronicle.slice(n).some((c) => c.text.includes('輪が閉じた'))).toBe(false);
    g.world.setRiverMode('normal');
  });

  test('建てかけの付け柵をほかの建てかけより先に続け、木材が一つ分なら払えるまで次の付け柵を計画しない', () => {
    const { g, s } = setup();
    g.world.setRiverMode('icing');
    const house = g.addBuilding(s, 'house', s.x, s.y + 400, 0, false);
    house.supplied = true;
    s.stock.wood = 4;
    const first = Village.chooseConstruction(g, s)!;
    expect(first.winter).toBe(true);
    // まだ払っていない付け柵があるうちは、二つ目を計画せず、その付け柵へ戻る。
    expect(Village.chooseConstruction(g, s)).toBe(first);
    expect(ice(g, s)).toHaveLength(1);
    first.supplied = true;
    s.stock.wood = 0;
    // 払った付け柵は、払った家より先に続ける。
    expect(Village.chooseConstruction(g, s)).toBe(first);
    g.removeBuilding(house);
    g.world.setRiverMode('normal');
  });

  test('解けて取り払った付け柵は、昔の景色の記録に残さない', () => {
    const { g, s } = setup();
    g.world.setRiverMode('icing');
    finish(g, s);
    const n = g.gone.length;
    g.world.setRiverMode('normal');
    Village.tidyIceFences(g, s);
    expect(ice(g, s)).toEqual([]);
    expect(g.gone.length).toBe(n);
  });

    test('凍っている間に囲い足しが閉じても、立っている付け柵は新しい輪の付け柵として数える', () => {
    const { g, s } = setup();
    g.world.setRiverMode('icing');
    finish(g, s);
    g.world.setRiverMode('frozen');
    for (const f of g.bOf(s).filter((b) => b.type === 'farm')) g.removeBuilding(f);
    s.cramped = true;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeDefined();
    for (let b = Village.plan(g, s, 'palisade'); b; b = Village.plan(g, s, 'palisade')) b.progress = 1;
    Village.growRing(g, s);
    expect(s.ringGrow).toBeUndefined();
    expect(ice(g, s)).toHaveLength(2);
    expect(Village.iceBreach(g, s)).toBe(false);
    g.world.setRiverMode('normal');
  });

    test('柵を立てていない村は、付け柵を立てない', () => {
    const { g, s } = setup();
    for (const b of g.bOf(s).filter((b) => isWall(b.type))) g.removeBuilding(b);
    g.world.setRiverMode('icing');
    expect(Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'icefence')).toBe(false);
    g.world.setRiverMode('normal');
  });

  test('付け柵の一覧は、建て始めと撤去で入れ替わり、建ち上がりや破損はその場で反映する', () => {
    const { g, s } = setup();
    g.world.setRiverMode('icing');
    finish(g, s);
    g.world.setRiverMode('frozen');
    const [first, second] = ice(g, s);
    expect(Village.iceBreach(g, s)).toBe(false);
    first.broken = true;
    expect(Village.iceBreach(g, s)).toBe(true);
    first.broken = false;
    expect(Village.iceBreach(g, s)).toBe(false);
    g.removeBuilding(second);
    expect(Village.iceBreach(g, s)).toBe(true);
    g.world.setRiverMode('icing');
    const next = Village.chooseConstruction(g, s)!;
    expect(next.winter).toBe(true);
    expect(next.ring).toBe(second.ring);
    g.world.setRiverMode('frozen');
    expect(Village.iceBreach(g, s)).toBe(true);
    next.progress = 1;
    expect(Village.iceBreach(g, s)).toBe(false);
    g.world.setRiverMode('normal');
  });

  test('全部が凍るまでに建て切れなかった付け柵はやめて払った木材を戻し、解けたら（大工がいなくても）付け柵を取り払って木材の半分を戻す', () => {
    const { g, s } = setup();
    g.world.setRiverMode('icing');
    const done = Village.chooseConstruction(g, s)!;
    done.progress = 1;
    const half = Village.chooseConstruction(g, s)!;
    half.supplied = true;
    s.stock.wood -= 4;
    expect(ice(g, s)).toHaveLength(2);
    let wood = s.stock.wood;
    g.world.setRiverMode('frozen');
    Village.chooseConstruction(g, s);
    expect(ice(g, s)).toEqual([done]);
    expect(s.stock.wood).toBe(wood + 4);
    for (const r of g.rOf(s).filter((r) => r.job === 'carpenter')) r.job = 'farmer';
    wood = s.stock.wood;
    // 春の雪解けの日（川の様子を季節から決め直す）。
    g.clock.day = g.cal.yearLen * Math.ceil(g.clock.day / g.cal.yearLen) + 1;
    g.applyWeather();
    expect(ice(g, s)).toEqual([]);
    expect(s.stock.wood).toBe(wood + 2);
    g.world.setRiverMode('normal');
  });
});
