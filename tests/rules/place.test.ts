// 置き場所の部品（設計書 §15「置き場所の決まり」）：場面の設計図・重みつきのシャッフルバッグ・密度の地図・群れの広がり・焦点のまわりを空ける。
import { describe, expect, test } from 'vitest';
import { Rng } from '../../src/core/rng';
import { placeBlueprint, WeightedBag, density, growCluster, Clearing, near, type Anchor, type Blueprint } from '../../src/world/place';

const anchor: Anchor = { kind: 'door', x: 0, y: 0, dir: 0, r: 4, site: -1 };

describe('場面の設計図', () => {
  test('「前」の部品はアンカーの正面の扇に、「後ろ」は背に置く', () => {
    const bp: Blueprint<'bone' | 'pot'> = { id: 't', rarity: 'common', anchors: ['door'], clear: 20, parts: [{ item: 'bone', rel: 'front', d: [4, 10], n: [3, 3] }, { item: 'pot', rel: 'behind', d: [4, 10], n: [2, 2] }] };
    const out = placeBlueprint(bp, anchor, new Rng(3), () => true)!;
    expect(out.filter((p) => p.item === 'bone')).toHaveLength(3);
    for (const p of out) {
      if (p.item === 'bone') expect(p.x).toBeGreaterThan(0);
      else expect(p.x).toBeLessThan(0);
      const d = Math.hypot(p.x, p.y);
      expect(d).toBeGreaterThanOrEqual(anchor.r + 4 - 1e-9);
      expect(d).toBeLessThanOrEqual(anchor.r + 10 + 1e-9);
    }
  });

  test('欠かせない部品が置けなければ場面ごとやめ、飾りの部品は置けなくてもよい', () => {
    const must: Blueprint<'a'> = { id: 'm', rarity: 'common', anchors: ['door'], clear: 0, parts: [{ item: 'a', rel: 'front', d: [4, 8], n: [1, 1] }] };
    expect(placeBlueprint(must, anchor, new Rng(1), () => false)).toBeNull();
    const opt: Blueprint<'a' | 'b'> = { id: 'o', rarity: 'common', anchors: ['door'], clear: 0, parts: [{ item: 'a', rel: 'around', d: [4, 8], n: [1, 1] }, { item: 'b', rel: 'front', d: [4, 8], n: [1, 1], optional: true }] };
    const out = placeBlueprint(opt, anchor, new Rng(1), (_x, _y, item) => item === 'a');
    expect(out?.map((p) => p.item)).toEqual(['a']);
  });

  test('置ける所が狭い部品は、試す回数（tries）を増やすと、乱数の並びによらず置ける', () => {
    // 置けるのは、まわりの丸のうち 1/20 ほどの狭い扇だけ。
    const narrow = (x: number, y: number) => Math.abs(Math.atan2(y, x) - 1) < 0.16;
    const bp = (tries?: number): Blueprint<'shed'> => ({ id: 's', rarity: 'common', anchors: ['door'], clear: 0, parts: [{ item: 'shed', rel: 'around', d: [10, 20], n: [1, 1], optional: true, tries }] });
    let few = 0, many = 0;
    for (let sd = 1; sd <= 50; sd++) {
      if (placeBlueprint(bp(), anchor, new Rng(sd), narrow)!.length) few++;
      if (placeBlueprint(bp(120), anchor, new Rng(sd), narrow)!.length) many++;
    }
    expect(few, '既定の回数では、くじが外れて置けない時がある').toBeLessThan(45);
    expect(many, '多く試せば、まず置ける').toBeGreaterThanOrEqual(49);
  });
});

describe('重みつきのシャッフルバッグ', () => {
  test('引いた札は、ほかを引き終わるまで出さない（重みが偏っていても）', () => {
    const bag = new WeightedBag<string>(new Rng(9));
    const items = ['よくある', 'たまに', 'まれ'];
    const w = (t: string) => (t === 'よくある' ? 100 : t === 'たまに' ? 1 : 0.01);
    for (let round = 0; round < 5; round++) {
      const got = [bag.draw(items, w), bag.draw(items, w), bag.draw(items, w)];
      expect(new Set(got).size).toBe(3);
    }
  });

  test('重み 0 の札は出ず、引ける札がなければ null', () => {
    const bag = new WeightedBag<string>(new Rng(2));
    for (let i = 0; i < 10; i++) expect(bag.draw(['a', 'b'], (t) => (t === 'a' ? 1 : 0))).toBe('a');
    expect(bag.draw(['a'], () => 0)).toBeNull();
  });
});

describe('密度の地図', () => {
  test('原因の層が濃いほど濃く、空ける所は 0', () => {
    const water = { at: (x: number) => near(Math.abs(x), 0, 100), w: 0.8 };
    expect(density(10, 0, 0.05, [water], null)).toBeGreaterThan(density(90, 0, 0.05, [water], null));
    expect(density(10, 0, 0.05, [water], null, () => true)).toBe(0);
  });

  test('大きなうねりで、濃い所と何もない所ができる', () => {
    const vals: number[] = [];
    for (let i = 0; i < 400; i++) vals.push(density((i % 20) * 37, Math.floor(i / 20) * 37, 0.6, [], { scale: 90, seed: 5, lo: 0.4, hi: 0.6 }));
    expect(vals.some((v) => v === 0)).toBe(true);
    expect(vals.some((v) => v > 0.5)).toBe(true);
  });
});

describe('群れの広がり', () => {
  test('シード点から広がり、真ん中が濃く縁がまばら。通れない所へは広がらない', () => {
    const g = { step: 8, p0: 0.9, decay: 0.6, gens: 5, branch: 3, max: 40 };
    let inner = 0, outer = 0, total = 0;
    for (let sd = 1; sd <= 20; sd++) {
      const ps = growCluster(new Rng(sd), 0, 0, g, (x) => x > -20);
      expect(ps[0]).toMatchObject({ x: 0, y: 0, gen: 0 });
      for (const p of ps) expect(p.x).toBeGreaterThan(-20);
      total += ps.length;
      inner += ps.filter((p) => Math.hypot(p.x, p.y) < 12).length;
      outer += ps.filter((p) => Math.hypot(p.x, p.y) >= 12 && Math.hypot(p.x, p.y) < 30).length;
    }
    expect(total / 20).toBeGreaterThan(5);
    expect(inner / (12 * 12)).toBeGreaterThan(outer / (30 * 30 - 12 * 12));
    const pts = growCluster(new Rng(5), 0, 0, g, () => true);
    // 物どうしは一歩の半分より近づかない。
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThanOrEqual(4 - 1e-9);
  });
});

describe('焦点のまわりを空ける', () => {
  test('点の半径（と余白）の内側を答える', () => {
    const c = new Clearing();
    c.add(100, 100, 20);
    expect(c.has(110, 100)).toBe(true);
    expect(c.has(125, 100)).toBe(false);
    expect(c.has(125, 100, 6)).toBe(true);
    expect(c.has(300, 300, 50)).toBe(false);
  });
});
