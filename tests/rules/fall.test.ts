// 破られた建物の崩れ落ち方（src/render/stack.ts の fallingRuin）：破られた一撃のすぐ後に大きく沈み、ゆっくり瓦礫に落ち着く。
import { describe, expect, test } from 'vitest';
import { fallingRuin, FALL_BAKE } from '../../src/render/stack';

describe('崩れ落ちる建物', () => {
  const total = 0.8;
  test('破られてすぐに沈み始め、0.2 秒で背丈の 4 分の 1 より深く沈む（立ったまま通られて見えない）', () => {
    expect(fallingRuin(0, total)).toBeLessThan(1.05); // 途中の画像を焼く数フレームは、傷んだ姿のまま
    expect(FALL_BAKE).toBeLessThan(0.1);
    expect(fallingRuin(0.2, total)).toBeGreaterThan(1.25);
  });

  test('沈み方は止まらず、崩れ落ちる間じゅう進む（途中で沈み切って止まらない）', () => {
    let last = 1;
    for (let t = 0; t <= total; t += 1 / 60) {
      const r = fallingRuin(t, total);
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
    expect(fallingRuin(total * 0.6, total)).toBeLessThan(1.75); // 半ばを過ぎても、まだ沈み切っていない
    expect(fallingRuin(total, total)).toBeGreaterThanOrEqual(1.75); // 終わりに、いちばん深い段
  });
});
