// 建てている建物の脇の、資材の山を置く所（設計書 §33 普請の見た目。src/render/pilespot.ts）。
import { describe, expect, it } from 'vitest';
import { PILE_GAP, PileSpots, pileFree, pileSpot, type PileSurround, type PileWorld } from '../../src/render/pilespot';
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
const build = (type: BuildingType, dx: number, dy: number, rot = 0, variant?: number): Building => g.addBuilding(g.home, type, at.x + dx, at.y + dy, rot, false, undefined, variant);

/** 山の置き場所を建物のローカル座標（モデルの南が正面）に戻す。 */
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

  it('建て始める前の柵の区画（杭と縄を張った線）にも掛けない', () => {
    const b = build('storehouse', 0, 0);
    const first = pileSpot(b, true, among([b]));
    const fence = build('palisade', first.x - b.x, first.y - b.y);
    expect(fence.progress).toBe(0);
    const p = pileSpot(b, true, among([b, fence]));
    expect(p).not.toEqual(first);
    expect(pileFree(b, p, among([b, fence]))).toBe(true);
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

describe('置いた山を記録しておく', () => {
  const scaffolded = (o: Building) => o.type !== 'house' && o.type !== 'farm';
  const worldOf = (buildings: Building[]): PileWorld => ({ world: open, buildings, building: (id) => buildings.find((q) => q.id === id), scaffolded });
  const supplied = (b: Building, progress = 0.3) => { b.supplied = true; b.progress = progress; return b; };

  it('一度置いた山は、隣が足場を組み始めても動かさない', () => {
    const b = supplied(build('storehouse', 0, 0));
    const piles = new PileSpots();
    const list = [b];
    const first = piles.at(b, worldOf(list));
    // 山の右の脇に、体は掛からず足場なら掛かる所へ隣の鍛冶場を置き、資材を届けて足場を組ませる。
    const o = build('smithy', first.x - b.x + PILE_LENGTH / 2 + PILE_GAP + bodyRect({ ...b, type: 'smithy', x: 0, y: 0, variant: 0 }).x1 + 4, first.y - b.y);
    list.push(o);
    expect(piles.at(b, worldOf(list))).toEqual(first);
    supplied(o);
    expect(piles.at(b, worldOf(list))).toEqual(first);
    // 新しく置く山なら、その足場を避ける。
    expect(new PileSpots().at(b, worldOf(list))).not.toEqual(first);
  });

  it('山の上に建物の体が建てば、別の所へ移す', () => {
    const b = supplied(build('storehouse', 0, 0));
    const piles = new PileSpots();
    const list = [b];
    const first = piles.at(b, worldOf(list));
    const o = build('house', first.x - b.x, first.y - b.y);
    list.push(o);
    const p = piles.at(b, worldOf(list));
    expect([p.x, p.y]).not.toEqual([first.x, first.y]);
    expect(onBody(o, p)).toBe(false);
  });

  it('新しく置く山は、建てている家の山を避ける', () => {
    const b = supplied(build('storehouse', 0, 0));
    const first = new PileSpots().at(b, worldOf([b]));
    // 家の戸口の脇の山が、倉庫の山を置く所に来るように家を置く（家の体は掛からない）。
    // 家の形は乱数で決まり、形で戸口の位置が変わるので、二軒とも同じ形にする。
    const h = build('house', 0, 0, 0, 0);
    const hp = pileSpot(h, false, among([h]));
    const house = supplied(build('house', first.x - hp.x, first.y - hp.y, 0, 0));
    const near = pileSpot(house, false, among([house]));
    expect(Math.hypot(near.x - first.x, near.y - first.y)).toBeLessThan(1);
    const list = [b, house];
    expect(onBody(house, first)).toBe(false);
    const p = new PileSpots().at(b, worldOf(list));
    expect([p.x, p.y]).not.toEqual([first.x, first.y]);
    // 家に資材が届いていなければ（山がなければ）、避けない。
    house.supplied = false;
    expect(new PileSpots().at(b, worldOf(list))).toEqual(first);
  });
  it('戸口の脇に戻した山も、その上に建物の体が建てば移す', () => {
    const b = supplied(build('storehouse', 0, 0));
    // 建物から離れた所（足場の外の四つの所）を道にした世界で、戸口の脇に戻させる。
    let roads = true;
    const world = Object.create(open) as World;
    world.groundAt = (x: number, y: number) => (roads && Math.hypot(x - b.x, y - b.y) > b.d / 2 + 30 ? G_ROAD : 0);
    const of = (list: Building[]): PileWorld => ({ ...worldOf(list), world });
    const piles = new PileSpots();
    const first = piles.at(b, of([b]));
    expect(pileSpot(b, true, among([b], () => false, world)).fallback).toBe(true);
    // 足場の外が空いても、戸口の脇の山はそのまま。
    roads = false;
    expect(piles.at(b, of([b]))).toEqual(first);
    // 戸口の脇の山の上に家が建てば、空いた所へ移す。
    const h = build('house', first.x - b.x, first.y - b.y + 4);
    const p = piles.at(b, of([b, h]));
    expect(onBody(h, p)).toBe(false);
    expect(pileFree(b, p, among([b, h], () => false, world))).toBe(true);
  });
});
