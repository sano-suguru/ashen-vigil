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
        const ends = ps.filter((p) => p.part === 'end').map((p) => along(b, p));
        expect(Math.min(...ends)).toBeLessThan(-half);
        expect(Math.max(...ends)).toBeGreaterThan(half);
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
    const ramp = at(b.half + 8);
    expect(ramp).toBeGreaterThan(0);
    expect(ramp).toBeLessThan(top);
    expect(at(b.half + 40)).toBe(0);
  });
});

describe('崩れた大橋', () => {
  test('真ん中の一区間が落ちていて、両隣は崩れかけた桁で胸壁もない。直すと落ちた所に板が渡る', () => {
    const g = newGame();
    const bb = g.world.brokenBridge ?? { x: 1000, y: 800, ang: 0, half: 50, siteId: 0 };
    const { shut, open } = brokenBridgeOf(bb);
    const near = (ps: typeof shut, part: string, r: number) => ps.filter((p) => p.part === part && Math.abs(along(bb, p)) < r);
    expect(near(shut, 'span', 4)).toHaveLength(0);
    expect(near(shut, 'patch', 4)).toHaveLength(0);
    expect(near(shut, 'broken', SPAN_LEN * BRIDGE_SCALE * 1.6).length).toBe(2);
    expect(near(shut, 'rail', SPAN_LEN * BRIDGE_SCALE * 1.4)).toHaveLength(0);
    expect(near(open, 'patch', SPAN_LEN * BRIDGE_SCALE * 0.6)).toHaveLength(1);
  });
});
