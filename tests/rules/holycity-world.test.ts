// 世界の中の聖都（設計書 §34）：古い街道の交わる所に一つ。まわりは人の土地で、穢れた場所を置かない。夜襲は来ず、落ちない。
import { describe, expect, test } from 'vitest';
import { newGame, jumpToDusk, jumpToDawn, reload } from '../helpers/game';
import { G_HOLY, G_PAVE } from '../../src/world/world';
import { HOLY_WALL, HOLY_LAND, RING_R } from '../../src/game/constants';
import * as Wander from '../../src/game/wander';
import * as Places from '../../src/game/settlement';
import type { Game } from '../../src/game/game';

const holyOf = (g: Game) => g.settlements.find((s) => s.holy)!;
const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('世界の中の聖都', () => {
  test('どの世界にも一つあり、レイアウトのとおりに建物が建ち、地面は白い敷石と石畳', () => {
    for (const seed of [1, 42]) {
      const g = newGame(seed);
      const hs = g.settlements.filter((s) => s.holy);
      expect(hs).toHaveLength(1);
      const s = hs[0], plan = g.world.holy.plan;
      expect(g.bOf(s)).toHaveLength(plan.pieces.length);
      expect(g.bOf(s).some((b) => b.type === 'cathedral')).toBe(true);
      expect(s.name.startsWith('聖都')).toBe(true);
      const deck = plan.decks[0];
      expect(g.world.groundAt(deck.x, deck.y)).toBe(G_HOLY);
      // 大通りの初めの一節は門の外から始まるので、真ん中の一節で見る。
      const a = plan.avenue[plan.avenue.length >> 1];
      expect(g.world.groundAt((a.ax + a.bx) / 2, (a.ay + a.by) / 2)).toBe(G_PAVE);
      // 始まりの集落から遠い（遠くでまだ持ちこたえている）。
      expect(d(s, g.home)).toBeGreaterThan(2800);
    }
  });

  test('古い街道がいくつも聖都の門に集まる', () => {
    for (const seed of [1, 42]) {
      const w = newGame(seed).world;
      const ends = w.oldRoads.flatMap((r) => [r[0], r[r.length - 1]]);
      const atGate = ends.filter((e) => w.holy.plan.gates.some((gt) => d(e, gt) < 80));
      expect(atGate.length).toBeGreaterThanOrEqual(3);
    }
  });

  test('まわりの人の土地には、穢れた場所も古戦場も大崩れの場面もなく、寄りかかって暮らす村が二つある', () => {
    for (const seed of [1, 42]) {
      const g = newGame(seed), w = g.world, h = w.holy;
      for (const s of w.sites) expect(d(s, h) - s.r).toBeGreaterThan(HOLY_WALL + HOLY_LAND);
      expect(d(w.history.battle, h) - w.history.battle.r).toBeGreaterThan(HOLY_WALL + HOLY_LAND);
      for (const sc of w.scenes) expect(d(sc, h)).toBeGreaterThan(HOLY_WALL + HOLY_LAND);
      const villages = w.starts.filter((st) => st.holy);
      expect(villages).toHaveLength(2);
      for (const v of villages) expect(d(v, h)).toBeLessThan(HOLY_WALL + HOLY_LAND);
      // ほかの集落は、聖都の人の土地に開かない。
      for (const st of w.starts.filter((o) => !o.holy)) expect(d(st, h)).toBeGreaterThan(HOLY_WALL + HOLY_LAND);
    }
  });

  test('市壁の内と門の前には、木も岩も生えていない', () => {
    const w = newGame(42).world, h = w.holy;
    const inside = w.props.filter((p) => !p.hidden && d(p, h) < HOLY_WALL + 60);
    expect(inside).toEqual([]);
  });

  test('聖都のまわりの人の土地に、死者は出ない（聖都の清めがいちばん広く効く）', () => {
    const g = newGame(42), h = holyOf(g);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const r = HOLY_WALL + HOLY_LAND - 130; // 濃さのマスは 128 ごとに混ぜて読むので、マス一つ分だけ内側で見る
      expect(Wander.wildAt(g, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r)).toBe(0);
    }
  });

  test('夜襲も季節の終わりの大群も来ず、住む人がいなくても落ちない', () => {
    const g = newGame();
    const s = holyOf(g);
    for (let i = 0; i < 2; i++) {
      jumpToDusk(g);
      expect(s.raid).toBeNull();
      jumpToDawn(g);
    }
    g.checkFall(s);
    expect(s.fallen).toBe(false);
    expect(g.bOf(s).every((b) => !b.broken)).toBe(true);
  });

  test('開拓者は、聖都の人の土地に新しい集落を開かない', () => {
    const g = newGame(42), h = holyOf(g);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const r = HOLY_WALL + RING_R;
      expect(g.world.settlementRoom(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r)).toBe(false);
      // 人の土地のどこにも（寄せた村から離れた所でも）開かない。
      for (const d of [HOLY_WALL + RING_R + 120, HOLY_WALL + HOLY_LAND - 40]) expect(Places.roomFor(g, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d)).toBe(false);
    }
  });

  test('読み込んだ後も、聖都の地面と建物はそのまま', () => {
    const g = newGame(42), deck = g.world.holy.plan.decks[0];
    const n = g.bOf(holyOf(g)).length;
    const g2 = reload(g);
    expect(g2.world.groundAt(deck.x, deck.y)).toBe(G_HOLY);
    expect(g2.bOf(holyOf(g2))).toHaveLength(n);
    expect(holyOf(g2).holy).toBe(true);
  });
});
