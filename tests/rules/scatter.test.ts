// 地面に散らす飾り（草むら・石・骨と、水辺の葦・岩・流木・大岩・倒れ込んだ木）：置き場所はシードと座標で決まり、集落の中は建物・柵の際だけ、焦げ跡では草が消え、穢れた地面では枯れる（設計書 §10）。
// 野では原因の層と群れで置き、道と見るべき所のまわりは空ける（設計書 §15 の置き場所の決まり 3〜5）。
import { describe, expect, test } from 'vitest';
import { decorIn, DECOR_CELL, type Decor } from '../../src/render/scatter';
import { riverLooks } from '../../src/render/shore';
import { World, G_FOREST, G_VILLAGE, G_ROAD, G_RUIN, G_BRIDGE, N_FREE, N_BUILDING, N_WALL, N_GATE, scorchEdge } from '../../src/world/world';
import { CELL, GRID_W, RING_R } from '../../src/game/constants';
import { valueNoise } from '../../src/core/rng';
import { B_FOREST, B_HIGH } from '../../src/world/terrain';
import { newGame, run, fencedOf } from '../helpers/game';
import * as Places from '../../src/game/settlement';
import type { Game } from '../../src/game/game';
import { Misses } from '../helpers/misses';

// 重いループで使う、world.ts から import した値（テストでは vi.mock の Proxy を通るので、ローカル変数にコピーする）。
const G_ROAD_ = G_ROAD;

/** 中心のまわり（r 以内）のマスの飾りをすべて集める。 */
function around(g: Game | { world: World }, x: number, y: number, r: number): Decor[] {
  const out: Decor[] = [];
  for (let cy = Math.floor((y - r) / DECOR_CELL); cy <= Math.floor((y + r) / DECOR_CELL); cy++)
    for (let cx = Math.floor((x - r) / DECOR_CELL); cx <= Math.floor((x + r) / DECOR_CELL); cx++) decorIn(g.world, cx, cy, out);
  return out;
}
const WATERSIDE = new Set(['reeds', 'wetrock', 'driftwood', 'snag', 'boulder']);
const cellOf = (d: { x: number; y: number }) => Math.floor(d.x / CELL) + Math.floor(d.y / CELL) * GRID_W;

describe('飾りの置き場所', () => {
  test('同じシードなら同じ所に同じ物が出る', () => {
    const a = newGame(), b = newGame();
    expect(around(a, a.home.x + 500, a.home.y, 300)).toEqual(around(b, b.home.x + 500, b.home.y, 300));
  });

  test('野には草むらが多く、空いた所（通れる所）にだけ置く', () => {
    const g = newGame();
    const ds = around(g, g.home.x + 600, g.home.y + 200, 500);
    expect(ds.filter((d) => d.name === 'tuft').length).toBeGreaterThan(20);
    for (const d of ds) if (!WATERSIDE.has(d.name)) expect(g.world.nav[cellOf(d)]).toBe(N_FREE);
  });

  test('水辺の物は原因の所にだけ出る：葦は水際、水の中の岩は流れの速い所か橋脚のそば、流木は州の上。道と橋の上には置かない', () => {
    const g = newGame(), w = g.world;
    const ds: Decor[] = [];
    // 川に沿って見る（どの川も、点ごとのまわり）。
    const seen = new Set<number>();
    for (const r of w.rivers)
      for (let i = 0; i < r.pts.length; i += 8) {
        const p = r.pts[i], cx = Math.floor(p.x / DECOR_CELL), cy = Math.floor(p.y / DECOR_CELL);
        if (seen.has(cx * 4096 + cy)) continue;
        seen.add(cx * 4096 + cy);
        decorIn(w, cx, cy, ds);
      }
    const reeds = ds.filter((d) => d.name === 'reeds'), rocks = ds.filter((d) => d.name === 'wetrock'), drift = ds.filter((d) => d.name === 'driftwood');
    expect(reeds.length).toBeGreaterThan(10);
    expect(rocks.length).toBeGreaterThan(0);
    for (const d of reeds) expect(Math.abs(w.waterEdge(d.x, d.y))).toBeLessThan(6);
    for (const d of drift) expect(w.waterEdge(d.x, d.y)).toBeGreaterThan(-3);
    for (const d of rocks) {
      // 岩は速い点のまわりに散るので、近くの点のうち最も速い所で見る。川の合わさる所では一番近い点が別の川のこともあるので、どの川の点も見る。
      const looks = riverLooks(w);
      const fast = w.rivers.some((r, ri) => r.pts.some((q, j) => Math.abs(q.x - d.x) < q.w + 8 && Math.hypot(q.x - d.x, q.y - d.y) < q.w + 8 && looks.rivers[ri].speed[j] > 0.55));
      const byBridge = w.bridges.some((b) => Math.hypot(b.x - d.x, b.y - d.y) < b.half + 30);
      expect(fast || byBridge).toBe(true);
    }
    for (const d of [...reeds, ...rocks, ...drift]) expect([G_ROAD, G_BRIDGE, G_VILLAGE]).not.toContain(w.ground[cellOf(d)]);
  });

  test('大岩は山の川か石の多い岸の水の中に、倒れ込んだ木は森の川の水の中に出て、どちらも一様には散らない', () => {
    // 川も湖も、水の中と水際を広く見る。いくつかのシードで、どこかに出ることも確かめる。
    let nb = 0, ns = 0;
    for (const seed of [12345, 7, 6]) {
      const w = seed === 12345 ? newGame().world : new World(seed);
      const ds: Decor[] = [], seen = new Set<number>();
      const look = (x: number, y: number) => {
        const cx = Math.floor(x / DECOR_CELL), cy = Math.floor(y / DECOR_CELL);
        if (seen.has(cx * 4096 + cy)) return;
        seen.add(cx * 4096 + cy);
        decorIn(w, cx, cy, ds);
      };
      for (const r of w.rivers) for (let i = 0; i < r.pts.length; i += 8) look(r.pts[i].x, r.pts[i].y);
      for (const l of w.lakes) for (let a = 0; a < 6.28; a += 0.3) look(l.x + Math.cos(a) * l.r, l.y + Math.sin(a) * l.r);
      const biome = (x: number, y: number) => w.terrain.biome[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W];
      for (const d of ds.filter((d) => d.name === 'boulder')) {
        nb++;
        expect(w.waterEdge(d.x, d.y)).toBeLessThan(-3);
        // 山の川の近くか、石の多い岸（どちらも、決めた所から固まりで広がった分だけ離れて見る）。
        let ok = false;
        for (let dy = -30; dy <= 30 && !ok; dy += 10)
          for (let dx = -30; dx <= 30 && !ok; dx += 10)
            if (biome(d.x + dx, d.y + dy) === B_HIGH || valueNoise((d.x + dx) / 70, (d.y + dy) / 70, w.seed + 90) < 0.32) ok = true;
        expect(ok).toBe(true);
      }
      for (const d of ds.filter((d) => d.name === 'snag')) {
        ns++;
        expect(w.waterEdge(d.x, d.y)).toBeLessThan(0);
        // 根（向きの逆へ 12）は岸の上の森。
        const rx = d.x - Math.cos(d.rot) * 12, ry = d.y - Math.sin(d.rot) * 12;
        expect(w.waterEdge(rx, ry)).toBeGreaterThan(-1);
        expect(biome(rx, ry) === B_FOREST || w.ground[cellOf({ x: rx, y: ry })] === G_FOREST).toBe(true);
      }
    }
    expect(nb).toBeGreaterThan(0);
    expect(ns).toBeGreaterThan(0);
  });

  test('集落の中では、建物・柵の際だけに置き、門のそばと骨は置かない', () => {
    const g = newGame();
    run(g, 0.1); // 建物と柵を通れない所のグリッドに入れる
    const ds = around(g, g.home.x, g.home.y, 260).filter((d) => g.world.ground[cellOf(d)] === G_VILLAGE);
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) {
      expect(d.name).not.toBe('bonebits');
      const gx = Math.floor(d.x / CELL), gy = Math.floor(d.y / CELL);
      let wall = false, gate = false;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const n = g.world.nav[gx + dx + (gy + dy) * GRID_W];
          if (n === N_BUILDING || n === N_WALL) wall = true;
          if (n === N_GATE) gate = true;
        }
      expect(wall).toBe(true);
      expect(gate).toBe(false);
    }
  });

  test('家が建って塞がれた所の飾りは消える', () => {
    const g = newGame();
    const ds = around(g, g.home.x + 600, g.home.y + 200, 300);
    const d = ds[0];
    g.world.nav[cellOf(d)] = N_BUILDING;
    expect(around(g, g.home.x + 600, g.home.y + 200, 300).some((e) => e.x === d.x && e.y === d.y)).toBe(false);
  });

  test('焦げ跡の上の草むらは消え、草が戻ると戻る', () => {
    const g = newGame();
    const t = around(g, g.home.x + 600, g.home.y + 200, 300).find((d) => d.name === 'tuft')!;
    const sc = { x: t.x, y: t.y, r: 20, age: 0 };
    g.world.scorches.push(sc);
    const has = () => around(g, g.home.x + 600, g.home.y + 200, 300).some((e) => e.x === t.x && e.y === t.y);
    expect(has()).toBe(false);
    sc.age = 99;
    expect(has()).toBe(true);
  });

  test('焦げ跡で草むらが消えるかは、地面のテクスチャと同じ揺れた縁で決まる', () => {
    const g = newGame();
    // 焦げ跡の縁の揺れる帯（半径の 0.7〜1.3 倍）に草むらの多い所（水や森の多い所では草むらが少なく、縁の揺れを確かめられない）。
    const ring = (x: number, y: number) => around(g, x, y, 300).filter((d) => d.name === 'tuft' && Math.abs(Math.hypot(d.x - x, d.y - y) - 120) < 36).length;
    let cx = g.home.x + 600, cy = g.home.y + 200, most = ring(cx, cy);
    for (let a = 0; a < 6.28 && most < 30; a += 0.5)
      for (const d of [500, 700, 900]) {
        const x = g.home.x + Math.cos(a) * d, y = g.home.y + Math.sin(a) * d, n = ring(x, y);
        if (n > most) { most = n; cx = x; cy = y; }
      }
    const before = around(g, cx, cy, 300).filter((d) => d.name === 'tuft');
    const sc = { x: cx, y: cy, r: 120, age: 0 };
    g.world.scorches.push(sc);
    const after = new Set(around(g, cx, cy, 300).map((d) => `${d.x},${d.y}`));
    let beyondR = 0, insideR = 0;
    for (const d of before) {
      const dd = Math.hypot(d.x - cx, d.y - cy);
      const burnt = dd < scorchEdge(d.x, d.y, sc, g.world.seed);
      expect(after.has(`${d.x},${d.y}`)).toBe(!burnt);
      if (burnt && dd > sc.r) beyondR++;
      if (!burnt && dd < sc.r) insideR++;
    }
    // 縁は円ではない：半径の外で消える草も、内で残る草もある。
    expect(beyondR + insideR).toBeGreaterThan(0);
  });

  test('穢れた地面の上の草むらは、半分ほどが消え、残りは枯れた姿', () => {
    const g = newGame();
    const cx = g.home.x + 600, cy = g.home.y + 200;
    const before = around(g, cx, cy, 300).filter((d) => d.name === 'tuft');
    g.world.blights.push({ x: cx, y: cy, r: 600, site: 0 } as never);
    const after = around(g, cx, cy, 300).filter((d) => d.name === 'tuft');
    expect(after.length).toBeGreaterThan(0);
    expect(after.length).toBeLessThan(before.length);
    for (const d of after) if (g.world.blightAt(d.x, d.y)) expect(d.variant).toBeGreaterThanOrEqual(4);
    expect(after.some((d) => d.variant >= 4)).toBe(true);
  });
});

describe('野の飾りの置き方（§15 の置き場所の決まり 3〜5）', () => {
  const w = new World(12345);
  const W = { world: w };
  const big = around(W, w.vx + 700, w.vy + 300, 900);

  test('一様に散らさず、群れになる（近くの飾りまでの距離が、一様に散らした時よりずっと短い）', () => {
    expect(big.length).toBeGreaterThan(100);
    let sum = 0;
    for (const d of big) {
      let best = 1e9;
      for (const e of big) if (e !== d) best = Math.min(best, Math.hypot(e.x - d.x, e.y - d.y));
      sum += best;
    }
    const mean = sum / big.length;
    // 一様に散らした時の近くの物までの平均の距離は 0.5 / √(密度)。
    const uniform = 0.5 / Math.sqrt(big.length / (1800 * 1800));
    expect(mean).toBeLessThan(uniform * 0.5);
  });

  test('何もない所がある（空のマスが、同じ数を一様に散らした時よりずっと多い）', () => {
    const C = 60, side = Math.ceil(1800 / C), cells = new Set<string>();
    for (const d of big) cells.add(`${Math.floor(d.x / C)},${Math.floor(d.y / C)}`);
    const empty = 1 - cells.size / (side * side);
    const uniformEmpty = Math.exp(-big.length / (side * side));
    expect(empty).toBeGreaterThan(Math.min(0.9, uniformEmpty * 2));
    expect(empty).toBeGreaterThan(0.5);
  });

  test('道の上と、祭壇・瓦礫・壺・場面のまわりには置かない', () => {
    const all = w.sites.flatMap((s) => around(W, s.x, s.y, s.r + 60));
    // 飾りは百万を超える組を見るので、組ごとに expect を呼ばず、失敗した組を集めて一度に確かめる（expect は一回が重い）。
    const bad = new Misses();
    for (const d of [...big, ...all]) {
      const at = `${d.name} (${d.x | 0},${d.y | 0})`;
      if (w.groundAt(d.x, d.y) === G_ROAD_) bad.add(`${at} が道の上`);
      for (const s of w.sites) if (!(Math.hypot(s.sourceX - d.x, s.sourceY - d.y) >= 40)) bad.add(`${at} が祭壇 ${s.id} のそば`);
      for (const p of w.piles) if (!(Math.hypot(p.x - d.x, p.y - d.y) >= 20)) bad.add(`${at} が瓦礫 (${p.x | 0},${p.y | 0}) のそば`);
      for (const c of w.caches) if (!(Math.hypot(c.x - d.x, c.y - d.y) >= 14)) bad.add(`${at} が壺・木箱 (${c.x | 0},${c.y | 0}) のそば`);
      for (const sc of w.scenes) if (!(Math.hypot(sc.x - d.x, sc.y - d.y) >= sc.clear)) bad.add(`${at} が場面 (${sc.x | 0},${sc.y | 0}) のそば`);
    }
    bad.expectNone('置いてはいけない所の飾り');
  });

  test('骨は戦いと死のあった所に濃い（古戦場の真ん中の方が、野より多い）', () => {
    const b = w.history.battle;
    const inBattle = around(W, b.x, b.y, b.r * 0.5).filter((d) => d.name === 'bonebits').length;
    const field = big.filter((d) => d.name === 'bonebits').length;
    expect(inBattle / (b.r * b.r * 0.25)).toBeGreaterThan((field / (900 * 900)) * 3);
  });

  test('草むらは水辺と木の根元に寄る', () => {
    const tufts = big.filter((d) => d.name === 'tuft');
    const near = (d: Decor) => { if (w.waterEdge(d.x, d.y) < 70) return true; return w.props.some((p) => p.kind === 'tree' && Math.abs(p.x - d.x) < 26 && Math.hypot(p.x - d.x, p.y - d.y) < 26); };
    // 同じ広さの一様な点と比べる。
    let rnd = 0;
    for (let i = 0; i < 400; i++) { const x = w.vx - 200 + ((i * 7919) % 1800), y = w.vy - 600 + ((i * 104729) % 1800); if (near({ x, y } as Decor)) rnd++; }
    expect(tufts.filter(near).length / tufts.length).toBeGreaterThan(rnd / 400);
  });

  test('前の置き方（48 四方に候補 6 つのうち半分ほど）より少ない', () => {
    // 前は 1000 四方におよそ 1300（48 四方に 3 つ）。水辺は草むらが寄り、世界の縁は物が少ないので、水と場所から離れた内の野で比べる。
    const ns: number[] = [];
    for (let dy = -2000; dy <= 2000; dy += 250)
      for (let dx = -2500; dx <= 2500; dx += 250) {
        const x = w.vx + dx, y = w.vy + dy;
        if (w.waterEdge(x, y) < 300 || w.sites.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 250) || w.starts.some((s) => Math.hypot(s.x - x, s.y - y) < 700)) continue;
        ns.push(around(W, x, y, 500).length);
      }
    expect(ns.length).toBeGreaterThanOrEqual(12);
    // 前の置き方なら、半径 500 の円におよそ 1020（1000 四方に 1300）。円ごとのばらつきが大きいので、多くの円の平均で見る。
    expect(ns.reduce((a, b) => a + b, 0) / ns.length).toBeLessThan(1000);
  });
});

describe('遊んでいる間に落ちた集落の跡（§15 の置き場所の決まり 1・3）', () => {
  test('石は崩れた家の脇の瓦礫のまわりに、骨は穢れの元と残された壺・木箱のまわりに寄る', () => {
    // 一つの跡の飾りは数が少ないので、いくつかの世界の跡を合わせて傾きを見る。
    type P = { x: number; y: number };
    const stones: boolean[] = [], bones: boolean[] = [], ptsPile: boolean[] = [], ptsDeath: boolean[] = [];
    for (const seed of [12345, 1, 2, 3]) {
      const g = newGame(seed);
      const s = fencedOf(g);
      s.stock.food = 60; s.stock.wood = 60;
      Places.fall(g, s);
      const site = g.world.sites[s.ruinSiteId!];
      const piles = g.world.piles.filter((p) => p.siteId === site.id);
      const caches = g.world.caches.slice(g.world.genCacheCount);
      expect(piles.length).toBeGreaterThan(0);
      const nearPile = (d: P) => piles.some((p) => Math.hypot(p.x - d.x, p.y - d.y) < 46);
      const nearDeath = (d: P) => Math.hypot(site.sourceX - d.x, site.sourceY - d.y) < 60 || caches.some((c) => Math.hypot(c.x - d.x, c.y - d.y) < 30);
      // 瓦礫は場所の円より外の崩れた家の脇にも置くので、場所の円（site.r）ではなく、飾りが跡として撒かれる集落の輪の内で見る。
      const R = RING_R;
      const all = around(g, s.x, s.y, R + 50).filter((d) => g.world.groundAt(d.x, d.y) === G_RUIN && Math.hypot(d.x - s.x, d.y - s.y) < R);
      for (const d of all) if (d.name === 'stones') stones.push(nearPile(d)); else if (d.name === 'bonebits') bones.push(nearDeath(d));
      // 跡の中の一様な点と比べる。
      for (let y = s.y - R; y < s.y + R; y += 9) for (let x = s.x - R; x < s.x + R; x += 9) {
        if (Math.hypot(x - s.x, y - s.y) >= R || g.world.groundAt(x, y) !== G_RUIN) continue;
        ptsPile.push(nearPile({ x, y }));
        ptsDeath.push(nearDeath({ x, y }));
      }
    }
    const rate = (a: boolean[]) => a.filter(Boolean).length / Math.max(1, a.length);
    expect(stones.length + bones.length).toBeGreaterThan(20);
    expect(rate(stones)).toBeGreaterThan(rate(ptsPile));
    expect(bones.length).toBeGreaterThanOrEqual(12);
    expect(rate(bones)).toBeGreaterThan(rate(ptsDeath));
  });

  test('残された壺・木箱の中身は、落ちた時の蓄えから（蓄えがなければ空）', () => {
    const tally = (food: number, wood: number) => {
      let full = 0, n = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const g = newGame(seed);
        const s = fencedOf(g);
        s.stock.food = food; s.stock.wood = wood;
        const before = g.world.caches.length;
        Places.fall(g, s);
        for (const c of g.world.caches.slice(before)) { n++; if (c.res) full++; }
      }
      return { n, full };
    };
    const empty = tally(0, 0), rich = tally(80, 80);
    expect(empty.n).toBeGreaterThan(3);
    expect(empty.full).toBe(0);
    expect(rich.full / rich.n).toBeGreaterThan(0.4);
  });
});
