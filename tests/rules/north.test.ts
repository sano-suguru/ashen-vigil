import { expect, test } from 'vitest';
import { rosePosition } from '../../src/ui/north';

test('方位記号は余白に収まり、通った道、未踏の頼まれ事の印、矢じりを覆わない', () => {
  const clear = () => false;
  const blank = rosePosition(326, [], clear)!;
  expect(blank).toEqual({ x: 27, y: 35 });
  const road = (x: number, y: number) => x < 45 && y < 50;
  expect(rosePosition(326, [], road)).not.toEqual(blank);
  const kept = [blank];
  for (let i = 1; i < 8; i++) {
    const p = rosePosition(326, kept, road)!;
    expect(p).toBeDefined();
    expect(p.x).toBeGreaterThan(19);
    expect(p.x).toBeLessThan(306);
    expect(p.y).toBeGreaterThan(28);
    expect(p.y).toBeLessThan(306);
    expect(kept.every(q => Math.abs(q.x - p.x) > 30 || Math.abs(q.y - p.y) > 40)).toBe(true);
    kept.push(p);
  }
  expect(rosePosition(326, [], () => true)).toBeUndefined();
});
