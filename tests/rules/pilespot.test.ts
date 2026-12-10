// 建てている建物の脇の、資材の山を置く所（設計書 §33 普請の見た目。src/render/pilespot.ts）。
import { describe, expect, it } from 'vitest';
import { PILE_GAP, pileFree, pileSpot, type PileSurround } from '../../src/render/pilespot';
import { G_ROAD, type World } from '../../src/world/world';
import { SCAFFOLD_REACH } from '../../src/art/scaffold';
import { PILE_DEPTH, PILE_LENGTH } from '../../src/art/buildpile';
import { bodyBox, bodyRect } from '../../src/game/buildings';
import type { Building, BuildingType } from '../../src/game/types';
import { fieldSpot, newGame } from '../helpers/game';

const g = newGame();
const at = fieldSpot(g, g.home, 700);
/** 水も木も道もない、開けた地面の世界（建物の避け方だけを見るため）。 */
const open = (() => {
  const w = Object.create(g.world) as World;
  Object.defineProperty(w, 'baseNav', { value: new Uint8Array(g.world.baseNav.length) });
  Object.defineProperty(w, 'water', { value: { edge: new Float32Array(g.world.water.edge.length).fill(100) } });
  w.groundAt = () => 0;
  return w;
})();
/** 周りの物：建物の一覧と、開けた地面（足場はどれも組んでいない）。 */
const among = (buildings: Building[], scaffolding: (o: Building) => boolean = () => false, world: World = open): PileSurround => ({ world, buildings, scaffolding });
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
        expect(clearOfScaffold(b, pileSpot(b, true, among([b]))), `${type} ${rot}`).toBe(true);
      }
  });

  it('足場のない建物は、戸口の脇に置く（足場を組む時より建物に近い）', () => {
    const b = build('storehouse', 0, 0);
    const near = pileSpot(b, false, among([b])), far = pileSpot(b, true, among([b]));
    expect(Math.hypot(near.x - b.doorX, near.y - b.doorY)).toBeLessThan(PILE_LENGTH);
    expect(far.y - b.y).toBeGreaterThan(near.y - b.y);
  });

  it('正面の外に別の建物があれば、その体に掛からない所へ移す', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, among([b]));
    const o = build('house', first.x - b.x, first.y - b.y + 10);
    const p = pileSpot(b, true, among([b, o]));
    expect(p).not.toEqual(first);
    expect(onBody(o, p)).toBe(false);
    expect(clearOfScaffold(b, p)).toBe(true);
  });

  it('どこも塞がっていれば、戸口の脇に置く', () => {
    const b = build('storehouse', 0, 0);
    const all = [b];
    for (let i = 0; i < 4; i++) {
      const p = pileSpot(b, true, among(all));
      if (p.x === pileSpot(b, false, among(all)).x && p.y === pileSpot(b, false, among(all)).y) break;
      all.push(build('house', p.x - b.x, p.y - b.y));
    }
    const p = pileSpot(b, true, among(all)), near = pileSpot(b, false, among(all));
    expect([p.x, p.y, p.fallback]).toEqual([near.x, near.y, true]);
  });
  it('隣の建物が足場を組んでいれば、その足場の分も避ける', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, among([b]));
    // 山の右の脇に、山の縁から足場の張り出しより近い所に隣の建物の体を置く（体だけなら掛からない）。
    const o = build('smithy', first.x - b.x + PILE_LENGTH / 2 + PILE_GAP + bodyRect({ ...b, type: 'smithy', x: 0, y: 0, variant: 0 }).x1 + 4, first.y - b.y);
    expect(pileSpot(b, true, among([b, o]))).toEqual(first);
    const p = pileSpot(b, true, among([b, o], (q) => q === o));
    expect(p).not.toEqual(first);
  });

  it('道や水・木の上には置かない', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, among([b]));
    // 建物の正面の先を道にした世界。
    const world = Object.create(open) as World;
    world.groundAt = (_x: number, y: number) => (y > first.y - PILE_DEPTH ? G_ROAD : 0);
    const p = pileSpot(b, true, among([b], () => false, world));
    expect(p).not.toEqual(first);
    expect(p.y).toBeLessThan(first.y - PILE_DEPTH);
  });
  it('隣の建物の山と重ねない', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, among([b]));
    const o = build('storehouse', 300, 0, 0.5); // 向きの違う隣
    const p = pileSpot(b, true, { ...among([b, o]), pileOf: (q) => (q === o ? first : undefined) });
    expect(p.fallback).toBe(false);
    // 二つの山は離れていて、どちらの側から確かめても空いている。
    expect(pileFree(b, p, { ...among([b, o]), pileOf: (q) => (q === o ? first : undefined) })).toBe(true);
    expect(pileFree(o, first, { ...among([b, o]), pileOf: (q) => (q === b ? p : undefined) })).toBe(true);
  });
});
