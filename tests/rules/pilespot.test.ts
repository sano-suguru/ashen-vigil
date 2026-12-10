// 建てている建物の脇の、資材の山を置く所（設計書 §33 普請の見た目。src/render/pilespot.ts）。
import { describe, expect, it } from 'vitest';
import { pileSpot } from '../../src/render/pilespot';
import { SCAFFOLD_REACH } from '../../src/art/scaffold';
import { PILE_DEPTH, PILE_LENGTH } from '../../src/art/buildpile';
import { bodyBox, bodyRect } from '../../src/game/buildings';
import type { Building, BuildingType } from '../../src/game/types';
import { fieldSpot, newGame } from '../helpers/game';

const g = newGame();
const at = fieldSpot(g, g.home, 700);
const build = (type: BuildingType, dx: number, dy: number, rot = 0): Building => g.addBuilding(g.home, type, at.x + dx, at.y + dy, rot, false);

/** 山の置き場所を建物の手元の座標（模型の南が正面）に戻す。 */
const local = (b: Building, p: { x: number; y: number }) => {
  const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dy = p.y - b.y;
  return { lx: dx * c + dy * s, ly: -dx * s + dy * c };
};
/** 山の全体が、どの面の足場（壁から SCAFFOLD_REACH まで）よりも外にあるか。 */
const clearOfScaffold = (b: Building, p: { x: number; y: number }) => {
  const { lx, ly } = local(b, p), r = bodyRect(b);
  const x0 = r.x0 - b.x - SCAFFOLD_REACH, x1 = r.x1 - b.x + SCAFFOLD_REACH, y0 = r.y0 - b.y - SCAFFOLD_REACH, y1 = r.y1 - b.y + SCAFFOLD_REACH;
  return lx - PILE_LENGTH / 2 >= x1 || lx + PILE_LENGTH / 2 <= x0 || ly - PILE_DEPTH / 2 >= y1 || ly + PILE_DEPTH / 2 <= y0;
};
/** 山の真ん中が、建物 o の体の中にあるか。 */
const onBody = (o: Building, p: { x: number; y: number }) => {
  const r = bodyBox(o);
  return p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1;
};

describe('資材の山を置く所', () => {
  it('足場を組む建物では、どの向きに建てても山を足場の外に置く', () => {
    for (const type of ['storehouse', 'smithy', 'chapel', 'watchtower'] as const)
      for (const rot of [0, 0.5, Math.PI / 2, 3.3]) {
        const b = build(type, 0, 0, rot);
        expect(clearOfScaffold(b, pileSpot(b, true, [b])), `${type} ${rot}`).toBe(true);
      }
  });

  it('足場のない建物は、戸口の脇に置く（足場を組む時より建物に近い）', () => {
    const b = build('storehouse', 0, 0);
    const near = pileSpot(b, false, [b]), far = pileSpot(b, true, [b]);
    expect(Math.hypot(near.x - b.doorX, near.y - b.doorY)).toBeLessThan(PILE_LENGTH);
    expect(far.y - b.y).toBeGreaterThan(near.y - b.y);
  });

  it('正面の外に別の建物があれば、その体に掛からない所へ移す', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, [b]);
    const o = build('house', first.x - b.x, first.y - b.y + 10);
    const p = pileSpot(b, true, [b, o]);
    expect(p).not.toEqual(first);
    expect(onBody(o, p)).toBe(false);
    expect(clearOfScaffold(b, p)).toBe(true);
  });

  it('どこも塞がっていれば、戸口の脇に置く', () => {
    const b = build('storehouse', 0, 0);
    const all = [b];
    for (let i = 0; i < 4; i++) {
      const p = pileSpot(b, true, all);
      if (p.x === pileSpot(b, false, all).x && p.y === pileSpot(b, false, all).y) break;
      all.push(build('house', p.x - b.x, p.y - b.y));
    }
    expect(pileSpot(b, true, all)).toEqual(pileSpot(b, false, all));
  });
});
