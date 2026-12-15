// 光る材質（目など）の画素は、焼いた絵で透けぐあいを GLOW_ALPHA にして印を付ける。描く側（renderer の undeadNormal）は、
// この印で闇の中の死者の目を見分けて光らせる（設計書 §58）。こちらを向いた目だけが絵に出るので、背を向けた者の目は光らない。
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { bake, GLOW_ALPHA } from '../../src/art/stack/kit';
import { skeleton, bones } from '../../src/art/stack/skeleton';

/** 焼いた絵の画素（putImageData に渡された物）を受け取る。 */
let put: Uint8ClampedArray | null = null;
const doc = globalThis as unknown as { document: { createElement: unknown } };
let was: unknown;
beforeEach(() => {
  was = doc.document.createElement;
  doc.document.createElement = () => ({
    width: 0, height: 0,
    getContext: () => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img: { data: Uint8ClampedArray }) => { put = img.data.slice(); },
    }),
  });
});
afterEach(() => { doc.document.createElement = was; put = null; });

/** 印の付いた画素の色（0xRRGGBB）。 */
function marked(): number[] {
  const out: number[] = [];
  for (let i = 0; i < put!.length; i += 4) if (put![i + 3] === GLOW_ALPHA) out.push((put![i] << 16) | (put![i + 1] << 8) | put![i + 2]);
  return out;
}

describe('光る画素の印', () => {
  test('こちらを向いた骸骨兵の目は、目の色のまま印が付く', () => {
    bake('glowmark:front', skeleton('walk', 0), 0);
    const m = marked();
    expect(m.length).toBeGreaterThan(0);
    expect(new Set(m)).toEqual(new Set([0xd0502e]));
  });

  test('背を向けた骸骨兵には、印の付いた画素がない', () => {
    bake('glowmark:back', skeleton('walk', 0), Math.PI);
    expect(marked()).toEqual([]);
  });

  test('光る材質のない物（骨の山）には印がなく、ほかの画素は不透明のまま', () => {
    bake('glowmark:bones', bones(), 0);
    expect(marked()).toEqual([]);
    for (let i = 3; i < put!.length; i += 4) expect([0, 255]).toContain(put![i]);
  });
});
