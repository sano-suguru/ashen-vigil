// 橋の並べ方と、橋の上の人を持ち上げる高さ（設計書 §48「渡る所」。render/bridges.ts）。
import { describe, expect, test } from 'vitest';
import { bridgePieces, brokenBridgeOf, deckLift } from '../../src/render/bridges';
import { BRIDGE_SCALE, DECK_H, SPAN_LEN } from '../../src/art/bridges';
import type { Bridge } from '../../src/world/world';
import { newGame } from '../helpers/game';

const bridge = (kind: Bridge['kind'], half: number, ang = Math.PI / 8): Bridge => ({ x: 1000, y: 800, ang, half, kind, river: 0, i: 0, roads: 1, link: false });
const along = (b: { x: number; y: number; ang: number }, p: { x: number; y: number }) => (p.x - b.x) * Math.cos(b.ang) + (p.y - b.y) * Math.sin(b.ang);

describe('橋の並べ方', () => {
  test('桁は隙間なく続き、両岸にたもとがある。丸太橋には橋脚も欄干もない', () => {
    for (const kind of ['log', 'wood', 'stone'] as const)
      for (const half of [14, 30, 55]) {
        const b = bridge(kind, half), ps = bridgePieces(b);
        const spans = ps.filter((p) => p.part === 'span').map((p) => ({ a: along(b, p), hl: p.hl })).sort((p, q) => p.a - q.a);
        for (let i = 1; i < spans.length; i++) expect(spans[i].a - spans[i - 1].a).toBeLessThanOrEqual(SPAN_LEN * BRIDGE_SCALE + 1e-6);
        // たもとは岸の上へ（道の橋の half は川の半分の幅 + 12）。桁は水の上だけ。
        const ends = ps.filter((p) => p.part === 'end').map((p) => along(b, p) + Math.sign(along(b, p)) * p.hl);
        expect(Math.min(...ends)).toBeLessThan(-(half - 12) - 8);
        expect(Math.max(...ends)).toBeGreaterThan(half - 12 + 8);
        const reach = Math.max(...ps.filter((p) => p.part === 'span').map((p) => Math.abs(along(b, p)) + p.hl));
        expect(reach).toBeLessThanOrEqual(Math.max(SPAN_LEN * BRIDGE_SCALE, half - 10 + SPAN_LEN * BRIDGE_SCALE) );
        if (kind === 'log') expect(ps.some((p) => p.part === 'pier' || p.part === 'rail')).toBe(false);
        else expect(ps.filter((p) => p.part === 'rail').length).toBe(spans.length * 2);
      }
  });

  test('橋の上の人は桁の高さに、たもとでは坂に沿って低く、橋の脇と岸の先では地面に立つ', () => {
    const b = bridge('stone', 30), ax = Math.cos(b.ang), ay = Math.sin(b.ang);
    const at = (a: number, c = 0) => deckLift([b], b.x + ax * a - ay * c, b.y + ay * a + ax * c);
    const top = DECK_H.stone * BRIDGE_SCALE;
    expect(at(0)).toBe(top);
    expect(at(0, 8.5)).toBe(top); // 渡れる幅の縁（橋の床のマスは真ん中から 9 まで）
    expect(at(0, 14)).toBe(0);
    const ramp = at(b.half - 2);
    expect(ramp).toBeGreaterThan(0);
    expect(ramp).toBeLessThan(top);
    expect(at(b.half + 40)).toBe(0);
  });

  test('崩れた大橋の落ちた所では、凍った川の上を歩く人を持ち上げない。直すと持ち上げる', () => {
    const g = newGame();
    const bb = g.world.brokenBridge ?? { x: 1000, y: 800, ang: 0, half: 50, siteId: 0 };
    const { as, asShut, open } = brokenBridgeOf(bb);
    const patch = open.find((p) => p.part === 'patch')!;
    expect(deckLift([asShut], patch.x, patch.y)).toBe(0);
    expect(deckLift([as], patch.x, patch.y)).toBe(DECK_H.stone * BRIDGE_SCALE);
    // 落ちた所から離れた桁の上は、崩れている間も持ち上げる（桁の中に立って見えないように）。
    const far = open.filter((p) => p.part === 'span').sort((p, q) => Math.abs(along(bb, q)) - Math.abs(along(bb, p)))[0];
    expect(deckLift([asShut], far.x, far.y)).toBe(DECK_H.stone * BRIDGE_SCALE);
  });
});

describe('崩れた大橋', () => {
  test('真ん中の一区間が落ちていて、両隣は崩れかけた桁で胸壁もない。直すと落ちた所に板が渡る', () => {
    const g = newGame();
    const bb = g.world.brokenBridge ?? { x: 1000, y: 800, ang: 0, half: 50, siteId: 0 };
    const { shut, open } = brokenBridgeOf(bb);
    // 落ちた所は、直した時に板を渡す所。そこからの距離で見る。
    const gap = along(bb, open.find((p) => p.part === 'patch')!), step = SPAN_LEN * BRIDGE_SCALE;
    const near = (ps: typeof shut, part: string, r: number) => ps.filter((p) => p.part === part && Math.abs(along(bb, p) - gap) < r);
    expect(near(shut, 'span', step * 0.4)).toHaveLength(0);
    expect(near(shut, 'patch', step)).toHaveLength(0);
    expect(near(shut, 'broken', step * 1.6).length).toBe(2);
    expect(near(shut, 'rail', step * 1.2)).toHaveLength(0);
    expect(near(open, 'patch', step * 0.6)).toHaveLength(1);
  });
});

describe('橋は水をまたぐ', () => {
  test('川幅が揺らいでも、どの橋も水の上を端まで渡る（水が橋の長さからはみ出さない）', () => {
    for (const seed of [12345, 7, 6]) {
      const w = newGame(seed).world;
      for (const b of w.bridges) {
        const ax = Math.cos(b.ang), ay = Math.sin(b.ang);
        expect(w.water.at(b.x, b.y)).toBeLessThan(0);
        for (const sgn of [1, -1]) {
          // 橋が渡る水だけを測る：中心から続く水の端まで。岸の先にある別の流れ（合流のそば）は数えない。
          let reach = 0;
          for (let d = 0; d < b.half + 40 && w.water.at(b.x + ax * d * sgn, b.y + ay * d * sgn) < 0; d += 1) reach = d;
          // 桁は half - 10 まで、その先はたもとの坂。水は桁の端を少し越えるまで。
          expect(reach).toBeLessThan(b.half - 6);
        }
      }
    }
  });

  test('浅瀬と橋は湖の中や湖の縁には置かない（湖は窪みの形で広がり、半径より遠くまで伸びることがある）', () => {
    for (const seed of [12345, 7, 6]) {
      const w = newGame(seed).world;
      for (const c of [...w.fords, ...w.bridges]) expect(w.water.lakeAt(c.x, c.y)).toBeGreaterThanOrEqual(60);
    }
  });
});
