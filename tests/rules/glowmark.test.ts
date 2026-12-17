// 光る材質（目など）の画素は、焼いた絵で透けぐあいを GLOW_ALPHA にして印を付ける。描く側（scene の figureShader）は、
// この印で闇の中の死者の目を見分けて光らせる（設計書 §58）。こちらを向いた目だけが絵に出るので、背を向けた者の目は光らない。
import { describe, expect, test, vi } from 'vitest';
import { Tile } from '../../src/render/atlas';
import { bake, GLOW_ALPHA, type Model } from '../../src/art/stack/kit';
import { skeleton, bones } from '../../src/art/stack/skeleton';

/** 先に別の姿を焼いてあると、新しい canvas は作らず同じページに詰める。切れに書く画素を直接見る。 */
function pixels(key: string, model: Model, angle: number): Uint8ClampedArray {
  const put = vi.spyOn(Tile.prototype, 'put');
  try {
    bake(key, model, angle);
    expect(put).toHaveBeenCalledTimes(1);
    return put.mock.calls[0][0].data;
  } finally {
    put.mockRestore();
  }
}

/** 印の付いた画素の色（0xRRGGBB）。 */
function marked(put: Uint8ClampedArray): number[] {
  const out: number[] = [];
  for (let i = 0; i < put.length; i += 4) if (put[i + 3] === GLOW_ALPHA) out.push((put[i] << 16) | (put[i + 1] << 8) | put[i + 2]);
  return out;
}

describe('光る画素の印', () => {
  test('こちらを向いた骸骨兵の目は、目の色のまま印が付く', () => {
    const put = pixels('glowmark:front', skeleton('walk', 0), 0);
    const m = marked(put);
    expect(m.length).toBeGreaterThan(0);
    expect(new Set(m)).toEqual(new Set([0xd0502e]));
  });

  test('背を向けた骸骨兵には、印の付いた画素がない', () => {
    const put = pixels('glowmark:back', skeleton('walk', 0), Math.PI);
    expect(marked(put)).toEqual([]);
  });

  test('光る材質のない物（骨の山）には印がなく、ほかの画素は不透明のまま', () => {
    const put = pixels('glowmark:bones', bones(), 0);
    expect(marked(put)).toEqual([]);
    for (let i = 3; i < put.length; i += 4) expect([0, 255]).toContain(put[i]);
  });
});
