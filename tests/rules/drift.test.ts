// 川を流れてくる物（設計書 §48「季節」）：秋は岸の広葉樹から落ちた葉が下流へ流れ、増水の間は枝が流れる。
// 流れ方は場所から決まり（曲がりの外へ寄る・岸と淀みに捕まってやがて離れる）、新しい物は画面の外から流れ込む。
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import { Drift, EDGE, type Where } from '../../src/render/drift';
import { riverLooks } from '../../src/render/shore';
import { newGame } from '../helpers/game';

/** テストから参照する、流れている物の中身。 */
interface Item { ri: number; t: number; off: number; branch: boolean; head: number; vel: number; hold: number; eddy: boolean; cool: number; seed: number; age: number; gone: number }

describe('川を流れてくる物', () => {
  // 流れる物の揺れと足す場所は描画側の Math.random で振るので、テストごとに決まった列に替える
  // （そのままだと、引いた瞬間に新しく映った所へ一つも並ばない回が 20 回に 1 回ほど出て、落ちたり通ったりする）。
  let rand: MockInstance<() => number>;
  beforeEach(() => {
    let a = 12345;
    rand = vi.spyOn(Math, 'random').mockImplementation(() => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    });
  });
  afterEach(() => { rand.mockRestore(); });
  const w = newGame(6).world;
  // 葉の多い所：岸の広葉樹の多い川の点（湖の外）。
  const d0 = new Drift();
  d0.update(w, 0.016, { x0: -1, y0: -1, x1: -1, y1: -1 }, true, false, 1);
  const load = (d0 as unknown as { load: { leaves: Float32Array[]; lake: Uint8Array[] } }).load;
  let best = { ri: 0, i: 0, v: -1 }, bare = { ri: 0, i: 0, v: 2 };
  const alone = (ri: number, i: number) => {
    const p = w.rivers[ri].pts[i];
    return !w.rivers.some((o, oi) => oi !== ri && o.pts.some((q) => Math.abs(q.x - p.x) < 120 && Math.abs(q.y - p.y) < 120));
  };
  load.leaves.forEach((a, ri) => a.forEach((v, i) => {
    if (i < 10 || i > a.length - 10 || load.lake[ri][i]) return;
    if (v > best.v) best = { ri, i, v };
    // 木のない川は、ほかの川から離れた所で見る（見る四角に、葉の流れるほかの川が入らないように）。
    if (v < bare.v && alone(ri, i)) bare = { ri, i, v };
  }));
  const around = (ri: number, i: number) => { const p = w.rivers[ri].pts[i]; return { x0: p.x - 300, y0: p.y - 300, x1: p.x + 300, y1: p.y + 300 }; };
  const items = (d: Drift) => (d as unknown as { items: Item[] }).items;
  const place = (d: Drift, ri: number, t: number, off: number, branch: boolean): Item =>
    (d as unknown as { place: (ri: number, t: number, off: number, branch: boolean, age: number) => Item }).place(ri, t, off, branch, 2);
  const where = (d: Drift, it: Item): Where => d.where(w, it, { x: 0, y: 0, dir: 0, fx: 0, fy: 0 });
  /** 画面の中（受け取った範囲から縁の幅を除いた所）か。 */
  const onScreen = (v: { x0: number; y0: number; x1: number; y1: number }, p: Where) => p.x > v.x0 + EDGE && p.x < v.x1 - EDGE && p.y > v.y0 + EDGE && p.y < v.y1 - EDGE;

  test('秋は、岸の広葉樹の多い川に葉が流れ、下流へ進む', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(5);
    // 淀みに捕まって戻る物もあるので、流れている物の全体で見る。
    const list = [...items(d)], t0 = list.reduce((a, it) => a + it.t, 0);
    for (let n = 0; n < 30; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(list.reduce((a, it) => a + it.t, 0)).toBeGreaterThan(t0);
  });

  test('岸に葉の落ちる木のない川には流れてこない', () => {
    expect(bare.v).toBeLessThan(0.02);
    const d = new Drift(), p = w.rivers[bare.ri].pts[bare.i];
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, { x0: p.x - 40, y0: p.y - 40, x1: p.x + 40, y1: p.y + 40 }, true, false, 1);
    expect(d.count).toBeLessThan(3);
  });

  test('秋でも増水でもなければ流れず、流れていた物は消える', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(0);
    for (let n = 0; n < 90; n++) d.update(w, 1 / 30, view, false, false, 1);
    expect(d.count).toBe(0);
  });

  test('増水の間は枝が流れる（数は少ない）', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 300; n++) d.update(w, 1 / 30, view, false, true, 1);
    // 上限は流れている物の数。湖や川の終わりに着いて薄れていく物は数えない（足すかどうかも、それを除いて数える）。
    const flowing = items(d).filter((it) => it.gone < 0).length;
    expect(flowing).toBeGreaterThan(0);
    expect(flowing).toBeLessThanOrEqual(6);
  });

  test('世界が変わると、前の世界の川を流れていた物は持ち越さない（前の川の番号で新しい世界を引かない）', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(0);
    const other = newGame(7).world;
    d.update(other, 1 / 30, { x0: -1, y0: -1, x1: -1, y1: -1 }, true, false, 1);
    expect(d.count).toBe(0);
  });

  test('位置と向きは、川の点をまたいでも跳ばない（点の間をなめらかにつなぐ）', () => {
    const d = new Drift(), pts = w.rivers[best.ri].pts;
    // 点の向きが曲がっている所を選ぶ。
    let i = best.i, most = 0;
    for (let j = best.i - 8; j < best.i + 8; j++) {
      const a = Math.atan2(pts[j].y - pts[j - 1].y, pts[j].x - pts[j - 1].x), b = Math.atan2(pts[j + 1].y - pts[j].y, pts[j + 1].x - pts[j].x);
      const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
      if (turn > most) { most = turn; i = j; }
    }
    expect(most).toBeGreaterThan(0.03);
    const it = { ri: best.ri, t: i - 0.001, off: 0.6 } as Item, before = where(d, it);
    it.t = i + 0.001;
    const after = where(d, it);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.1);
    expect(Math.abs(after.dir - before.dir)).toBeLessThan(most / 10);
  });

  test('新しい物は画面の外に足して流れ込ませ、画面の中に湧かせない', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    d.update(w, 1 / 30, view, true, false, 1);
    items(d).length = 0;
    const known = new Set<Item>();
    let added = 0;
    for (let n = 0; n < 120; n++) {
      d.update(w, 1 / 30, view, true, false, 1);
      for (const it of items(d)) {
        if (known.has(it)) continue;
        known.add(it);
        // 岸の木から画面の中の水面に落ちる葉は、薄く現れたばかりの姿で、岸の近くに落ちる。
        if (onScreen(view, where(d, it))) { expect(it.age).toBeLessThan(0.1); expect(Math.abs(it.off)).toBeGreaterThan(0.45); continue; }
        added++;
      }
    }
    expect(added).toBeGreaterThan(5);
  });

  test('画面ごと切り替わった時は、画面の中にもすぐ見えきった姿で並ぶ', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    d.update(w, 1 / 30, view, true, false, 1);
    const shown = items(d).filter((it) => onScreen(view, where(d, it)));
    expect(shown.length).toBeGreaterThan(3);
    for (const it of shown) expect(it.age).toBeGreaterThanOrEqual(1.5);
  });

  test('流れていない間を挟んで流れ始めた時は、目の前の水面に一度に湧かせない', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    d.update(w, 1 / 30, view, true, false, 1);
    for (let n = 0; n < 90; n++) d.update(w, 1 / 30, view, false, false, 1);
    expect(d.count).toBe(0);
    // 足された時の位置で見る（足した後に流れて画面へ入るのはよい）。
    const known = new Set<Item>();
    for (let n = 0; n < 20; n++) {
      d.update(w, 1 / 30, view, false, true, 1);
      for (const it of items(d)) if (!known.has(it)) { known.add(it); expect(onScreen(view, where(d, it))).toBe(false); }
    }
    expect(known.size).toBeGreaterThan(0);
  });

  test('曲がりでは外の岸へ寄せられる', () => {
    const L = riverLooks(w);
    let at = { ri: 0, i: 0, b: 0 };
    w.rivers.forEach((r, ri) => r.pts.forEach((_, i) => {
      if (i < 20 || i > r.pts.length - 20 || L.rivers[ri].speed[i] < 0.3) return;
      const b = L.bends[ri][i];
      if (Math.abs(b) > Math.abs(at.b)) at = { ri, i, b };
    }));
    expect(Math.abs(at.b)).toBeGreaterThan(0.3);
    const d = new Drift(), p = w.rivers[at.ri].pts[at.i];
    d.update(w, 1 / 30, { x0: p.x - 300, y0: p.y - 300, x1: p.x + 300, y1: p.y + 300 }, false, true, 1);
    items(d).length = 0;
    const list = Array.from({ length: 8 }, (_, k) => { const it = place(d, at.ri, at.i - 1, 0, true); it.cool = 1e9; it.seed = k; return it; });
    for (let n = 0; n < 45; n++) d.update(w, 1 / 30, { x0: p.x - 300, y0: p.y - 300, x1: p.x + 300, y1: p.y + 300 }, false, true, 1);
    const mean = list.reduce((a, it) => a + it.off, 0) / list.length;
    // 曲がりの内は off と曲がりが同じ向き。外へ寄るので、向きが逆になる。
    expect(mean * at.b).toBeLessThan(0);
  });

  test('岸と淀みに捕まった物は、しばらく留まってから離れ、また流れに乗る', () => {
    const view = around(best.ri, best.i);
    for (const eddy of [false, true]) {
      const d = new Drift();
      d.update(w, 1 / 30, view, false, true, 1);
      items(d).length = 0;
      const it = place(d, best.ri, best.i, eddy ? 0.5 : 0.85, true);
      it.hold = 2; it.eddy = eddy; it.vel = 0;
      const t0 = it.t;
      for (let n = 0; n < 45; n++) d.update(w, 1 / 30, view, false, true, 1);
      expect(it.hold).toBeGreaterThan(0);
      // 留まっている間は、ほとんど下流へ進まない。
      expect(Math.abs(it.t - t0)).toBeLessThan(0.5);
      for (let n = 0; n < 45; n++) d.update(w, 1 / 30, view, false, true, 1);
      expect(it.hold).toBeLessThanOrEqual(0);
      expect(it.cool).toBeGreaterThan(0);
      const t1 = it.t;
      for (let n = 0; n < 90; n++) d.update(w, 1 / 30, view, false, true, 1);
      expect(it.t).toBeGreaterThan(t1);
    }
  });

  test('画面の外の縁に足す物は、横へずらした位置でも画面の中に出ない', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    d.update(w, 1 / 30, view, false, true, 1);
    let n = 0;
    for (let f = 0; f < 600; f++) {
      items(d).length = 0;
      d.update(w, 1 / 30, view, false, true, 1);
      for (const it of items(d)) { n++; expect(onScreen(view, where(d, it))).toBe(false); }
    }
    expect(n).toBeGreaterThan(100);
  });

  test('引いて広く映すようになっても、それまで映っていた水面に一度に湧かせない', () => {
    const d = new Drift(), near = around(best.ri, best.i), p = w.rivers[best.ri].pts[best.i];
    for (let f = 0; f < 30; f++) d.update(w, 1 / 30, near, false, true, 1);
    items(d).length = 0;
    const far = { x0: p.x - 560, y0: p.y - 560, x1: p.x + 560, y1: p.y + 560 };
    // 新しく映った所には並ぶが、前から映っていた所（near の画面の中）には湧かない。
    // 湧いた時の位置で見る（near の画面のすぐ外に並んだ物が、その後に流れて入ってくるのは湧いたのではない）。
    const known = new Set<Item>();
    for (let f = 0; f < 20; f++) {
      d.update(w, 1 / 30, far, false, true, 1);
      // 引いたフレームのうちに、新しく映った所へ並べる（縁に足して流れ込むのを待たない）。
      if (f === 0) expect(items(d).some((it) => onScreen(far, where(d, it)) && !onScreen(near, where(d, it)))).toBe(true);
      for (const it of items(d)) if (!known.has(it)) { known.add(it); expect(onScreen(near, where(d, it))).toBe(false); }
    }
    expect(d.count).toBeGreaterThan(0);
  });

  test('川が画面の縁から入ってきた時（それまで画面に川がなかった時）も、画面の中に一度に湧かせない', () => {
    const p = w.rivers[best.ri].pts[best.i];
    const box = (cx: number, cy: number) => ({ x0: cx - 300, y0: cy - 300, x1: cx + 300, y1: cy + 300 });
    const riverOn = (v: ReturnType<typeof box>) => w.rivers.some((r) => r.pts.some((q) => onScreen(v, { x: q.x, y: q.y, dir: 0, fx: 0, fy: 0 })));
    // 画面の中に川がなく、少し寄せると入ってくる所を探す（川から離れる向きを、いくつか試す。川の流れる向きによっては、一つの向きでは離れられない）。
    let away: ReturnType<typeof box> | null = null, toward: ReturnType<typeof box> | null = null;
    for (let k = 0; k < 16 && !away; k++) {
      const ux = Math.cos((k / 16) * Math.PI * 2), uy = Math.sin((k / 16) * Math.PI * 2);
      let s = 0;
      while (riverOn(box(p.x + ux * s, p.y + uy * s)) && s < 600) s += 5;
      if (s >= 600) continue;
      away = box(p.x + ux * s, p.y + uy * s);
      toward = box(p.x + ux * (s - 40), p.y + uy * (s - 40));
    }
    expect(away).not.toBeNull();
    expect(riverOn(away!)).toBe(false);
    expect(riverOn(toward!)).toBe(true);
    const d = new Drift();
    for (let f = 0; f < 30; f++) d.update(w, 1 / 30, away!, false, true, 1);
    // 縁に流れていた物がちょうど出ていった所（足りない分を足す時）。
    items(d).length = 0;
    const known = new Set<Item>();
    for (let f = 0; f < 30; f++) {
      d.update(w, 1 / 30, toward!, false, true, 1);
      for (const it of items(d)) if (!known.has(it)) { known.add(it); expect(onScreen(toward!, where(d, it))).toBe(false); }
    }
  });

  test('画面が遠くへ切り替わったフレームのうちに並べる（数え直しの間を待って、遅れて一度に湧かせない）', () => {
    // 遠くの画面：葉の多い所からいちばん遠い川の点。
    const b = w.rivers[best.ri].pts[best.i];
    let fr = { ri: 0, i: 0, d: -1 };
    w.rivers.forEach((r, ri) => r.pts.forEach((q, i) => { const dd = Math.hypot(q.x - b.x, q.y - b.y); if (dd > fr.d) fr = { ri, i, d: dd }; }));
    const d = new Drift(), far = around(fr.ri, fr.i), view = around(best.ri, best.i);
    expect(Math.hypot(far.x0 - view.x0, far.y0 - view.y0)).toBeGreaterThan(600);
    for (let f = 0; f < 5; f++) d.update(w, 1 / 30, far, true, false, 1);
    d.update(w, 1 / 30, view, true, false, 1);
    expect(items(d).filter((it) => onScreen(view, where(d, it))).length).toBeGreaterThan(3);
  });
});
