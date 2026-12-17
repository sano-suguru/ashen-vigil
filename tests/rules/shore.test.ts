// 水の見た目の値：速さと色の寄り（設計書 §48「見た目」。render/shore.ts）。
import { describe, expect, test } from 'vitest';
import { riverLooks, shoreAt, newShore, waterColor, bankColor, iceColor, moonSheen, flowTexel, OUT } from '../../src/render/shore';
import { Ground } from '../../src/render/ground';
import { CELL as CELL_, GRID_W as GRID_W_, WORLD_W as WORLD_W_, WORLD_H as WORLD_H_ } from '../../src/game/constants';
import { newGame } from '../helpers/game';
import { World } from '../../src/world/world';
// マスをすべて見るループで使うので、import した値をローカル変数にコピーする。
const CELL = CELL_, GRID_W = GRID_W_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;

/**
 * ok を満たす世界を、first のシードから順に探す（川と湖の並びは作り方の調整で変わるので、シードを決め打ちしない）。
 * first は前に見つかったシードで、世界を作る数を減らすためだけに先に見る。
 */
function findWorld(ok: (w: World) => boolean, first: number[] = []): World {
  for (const seed of new Set([...first, 12345, ...Array.from({ length: 30 }, (_, i) => i + 1)])) {
    const w = new World(seed);
    if (ok(w)) return w;
  }
  throw new Error('見本の世界が見つからない');
}

describe('水の見た目の値', () => {
  const w = newGame(7).world;
  const L = riverLooks(w);

  test('速さは川に沿って変わり、速い所（白波）も遅い所（澱み）もある', () => {
    const all = L.rivers.flatMap((r) => Array.from(r.speed));
    expect(all.filter((v) => v > 0.6).length).toBeGreaterThan(0);
    expect(all.filter((v) => v < 0.2).length).toBeGreaterThan(0);
  });

  test('湖の中を抜ける所は流れがない', () => {
    let seen = 0;
    w.rivers.forEach((r, ri) =>
      r.pts.forEach((p, i) => {
        if (w.water.nearLake(p.x, p.y) < 0) return;
        seen++;
        expect(L.rivers[ri].speed[i]).toBe(0);
      }),
    );
    expect(seen).toBeGreaterThan(0);
  });

  test('支流の色は合流のすぐ下流で、支流の来た側にだけ残る', () => {
    const ri = L.rivers.findIndex((r) => r.plume.some((k, i) => i % 4 === 0 && k > 0.9));
    expect(ri).toBeGreaterThanOrEqual(0);
    const lk = L.rivers[ri], pts = w.rivers[ri].pts;
    const i = Array.from({ length: pts.length }, (_, k) => k).find((k) => lk.plume[k * 4] > 0.9)! + 1;
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
    // 流れに直角な向きの、支流の来た側（外積が正の側が (-fy, fx)）。
    const nx = (-(b.y - a.y) / l) * lk.side[i], ny = ((b.x - a.x) / l) * lk.side[i];
    const tint = (sgn: number) => { const s = shoreAt(w, p.x + nx * sgn * p.w * 0.6, p.y + ny * sgn * p.w * 0.6, newShore()); return [s.tr, s.tg, s.tb]; };
    const own = [lk.tint[i * 3], lk.tint[i * 3 + 1], lk.tint[i * 3 + 2]], trib = [lk.plume[i * 4 + 1], lk.plume[i * 4 + 2], lk.plume[i * 4 + 3]];
    const dist = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    if (dist(own, trib) < 1) return; // 同じ色の水どうしなら違いは出ない
    expect(dist(tint(1), trib)).toBeLessThan(dist(tint(-1), trib));
  });

  test('湖の中を抜ける川は、湖の中では水の深さに筋を残さない（湖の岸からの深さだけで決まる）', () => {
    // 口から離れた所まで川が湖の中を抜ける、大きな湖のある世界で見る。
    const w = newGame().world, L = riverLooks(w);
    const s = newShore();
    // 湖と川の水が触れる所：湖のマスで、隣に湖の外の水のマスがある所（川の口だけでなく、川が湖の縁に沿って流れる所も）。
    const touch: { x: number; y: number }[] = [];
    for (let k = GRID_W; k < w.water.lake.length - GRID_W; k++) {
      if (w.water.lake[k] < 0) continue;
      if ([1, -1, GRID_W, -GRID_W].some((d) => w.water.lake[k + d] < 0 && w.water.edge[k + d] < 0)) touch.push({ x: (k % GRID_W) * CELL + CELL / 2, y: Math.floor(k / GRID_W) * CELL + CELL / 2 });
    }
    let seen = 0;
    for (const r of w.rivers)
      for (const p of r.pts) {
        const k = Math.floor(p.x / CELL) + Math.floor(p.y / CELL) * GRID_W;
        if (w.water.lake[k] < 0 || w.water.lakeAt(p.x, p.y) > -12) continue; // 岸から離れた湖の中だけ
        // 湖と川の水が触れる所の近くは、陸までの距離で測る（湖と川の水が触れる所の試し）。
        if (L.mouths.some((m) => Math.hypot(p.x - m.x, p.y - m.y) < 80) || touch.some((t) => Math.hypot(p.x - t.x, p.y - t.y) < 80)) continue;
        seen++;
        shoreAt(w, p.x, p.y, s);
        expect(s.lake).toBe(true);
        expect(Math.abs(s.e - w.water.lakeAt(p.x, p.y))).toBeLessThan(0.5);
      }
    expect(seen).toBeGreaterThan(0);
  });

  test('睡蓮の葉は流れのない所（湖の岸寄り）に群れて出て、流れの速い所には出ない', () => {
    const s = newShore(), seed = w.seed;
    // 葉の色は暗い緑（緑が赤と青より強い）。
    const leafy = (x: number, y: number) => {
      shoreAt(w, x, y, s);
      if (s.e >= 0) return false;
      waterColor(s, false, x, y, 0.5, seed);
      return OUT[1] > OUT[0] + 15 && OUT[1] > OUT[2] + 15;
    };
    let lakeLeaf = 0, fastLeaf = 0, fastSeen = 0;
    for (const l of w.lakes)
      for (let a = 0; a < 6.28; a += 0.02)
        for (let d = 0.6; d < 1; d += 0.05) if (leafy(l.x + Math.cos(a) * l.r * d, l.y + Math.sin(a) * l.r * d)) lakeLeaf++;
    L.rivers.forEach((lk, ri) =>
      w.rivers[ri].pts.forEach((p, i) => {
        if (lk.speed[i] < 0.6) return;
        fastSeen++;
        for (let o = -0.5; o <= 0.5; o += 0.25) if (leafy(p.x + o * p.w, p.y)) fastLeaf++;
      }),
    );
    expect(lakeLeaf).toBeGreaterThan(0);
    expect(fastSeen).toBeGreaterThan(0);
    expect(fastLeaf).toBe(0);
  });

  /** 湖の沖（深さ 25 より深い）と岸寄り（深さ 3..10）の点。速い川の真ん中の点。 */
  const at = (x: number, y: number) => shoreAt(w, x, y, newShore());
  const lakeDeep: { x: number; y: number }[] = [], lakeShallow: { x: number; y: number }[] = [];
  for (const l of w.lakes)
    for (let y = l.y - l.r * 1.5; y < l.y + l.r * 1.5; y += 9)
      for (let x = l.x - l.r * 1.5; x < l.x + l.r * 1.5; x += 9) {
        const s = at(x, y);
        if (!s.lake) continue;
        if (s.e < -25) lakeDeep.push({ x, y });
        else if (s.e < -3 && s.e > -10) lakeShallow.push({ x, y });
      }
  const fastPt = (() => {
    for (let ri = 0; ri < L.rivers.length; ri++) {
      const i = L.rivers[ri].speed.findIndex((v) => v > 0.7);
      if (i >= 0) return w.rivers[ri].pts[i];
    }
    throw new Error('速い川がない');
  })();
  const lum = () => OUT[0] * 0.3 + OUT[1] * 0.59 + OUT[2] * 0.11;
  const mean = (ps: { x: number; y: number }[], f: (x: number, y: number) => number) => ps.reduce((t, p) => t + f(p.x, p.y), 0) / ps.length;

  test('凍った水は、深い所ほど暗い氷で、雪より暗い', () => {
    const seed = w.seed;
    expect(lakeDeep.length).toBeGreaterThan(20);
    expect(lakeShallow.length).toBeGreaterThan(20);
    const ice = (x: number, y: number) => { iceColor(at(x, y), x, y, 0.5, seed); return lum(); };
    const deep = mean(lakeDeep, ice), shallow = mean(lakeShallow, ice);
    expect(deep).toBeLessThan(shallow);
    // 氷の上の雪（SNOW_ON_ICE。地面の雪も同じくらい明るい）より、沖の氷はずっと暗い。
    expect(deep).toBeLessThan(150);
  });

  test('夜の照り返しは、静かな湖の沖で強く、岸の際と凍った水で弱い', () => {
    const seed = w.seed;
    const open = mean(lakeDeep, (x, y) => moonSheen(at(x, y), x, y, false, seed));
    const ice = mean(lakeDeep, (x, y) => moonSheen(at(x, y), x, y, true, seed));
    const edge = mean(lakeDeep, (x, y) => { const s = at(x, y); s.e = -0.5; return moonSheen(s, x, y, false, seed); });
    expect(open).toBeGreaterThan(ice);
    expect(open).toBeGreaterThan(edge * 4);
  });

  test('増水の川は岸寄りほど濁り、深い芯は暗い水のまま残る', () => {
    const seed = w.seed, p = fastPt;
    const s = at(p.x, p.y);
    s.flood = true; s.walk = 0;
    waterColor(s, false, p.x, p.y, 0.5, seed);
    const coreBrown = OUT[0] - OUT[2];
    // 岸の近くの水（深さ 1）。
    s.e = -1;
    waterColor(s, false, p.x, p.y, 0.5, seed);
    const edgeBrown = OUT[0] - OUT[2];
    expect(edgeBrown).toBeGreaterThan(coreBrown);
    expect(coreBrown).toBeLessThan(0); // 芯は青みが残る
  });

  test('増水の川の暗い芯は、湖に入っても口で切れずに続き、縁ほど濁る', () => {
    // 川が湖へ流れ込む口の多い世界。
    const inLake = (wm: World, m: { x: number; y: number; fx: number; fy: number; w: number }) => shoreAt(wm, m.x + m.fx * m.w * 1.5, m.y + m.fy * m.w * 1.5, newShore()).lake;
    const wm = findWorld((o) => riverLooks(o).mouths.filter((m) => inLake(o, m)).length > 3);
    const seed = wm.seed;
    const brown = (x: number, y: number) => {
      const s = shoreAt(wm, x, y, newShore());
      s.flood = true; s.walk = 0;
      waterColor(s, false, x, y, 0.5, seed);
      return { lake: s.lake, b: OUT[0] - OUT[2] };
    };
    // 口のすぐ内（川幅の 1.5 倍入った所）の真ん中と、帯の縁。口が近くに並ぶ所では別の川の帯が重なるので、多くの口で見る。
    let seen = 0, ok = 0;
    for (const m of riverLooks(wm).mouths) {
      const x = m.x + m.fx * m.w * 1.5, y = m.y + m.fy * m.w * 1.5;
      const core = brown(x, y);
      if (!core.lake) continue;
      seen++;
      const side = brown(x - m.fy * m.w * 1.3, y + m.fx * m.w * 1.3);
      if (core.b < 0 && side.b > core.b) ok++;
    }
    expect(seen).toBeGreaterThan(3);
    expect(ok).toBeGreaterThanOrEqual(seen * 0.7);
  });

  test('湖から離れた川は、湖と川の水の境の扱いを受けない（深さも見え方もそのまま）', () => {
    // シード 5 には、湖のまわりの測る範囲の縁に川の岸がかかる所がある。
    const w5 = newGame(5).world, wf = w5.water, s = newShore();
    // 見るのは湖のまわり（湖の外枠から 200 まで。測る範囲の縁はこの中にある）。
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < wf.lake.length; k++) {
      if (wf.lake[k] < 0) continue;
      const gx = k % GRID_W, gy = (k - gx) / GRID_W;
      x0 = Math.min(x0, gx * CELL); y0 = Math.min(y0, gy * CELL); x1 = Math.max(x1, gx * CELL); y1 = Math.max(y1, gy * CELL);
    }
    let seen = 0, bad = 0;
    for (let y = Math.max(2, y0 - 200); y < Math.min(WORLD_H, y1 + 200); y += 2)
      for (let x = Math.max(2, x0 - 200); x < Math.min(WORLD_W, x1 + 200); x += 2) {
        if (wf.lakeAt(x, y) < 63.9 || wf.at(x, y) >= 0) continue;
        seen++;
        shoreAt(w5, x, y, s);
        if (Math.abs(s.e - wf.at(x, y)) > 0.01 || s.lk > 0) bad++;
      }
    expect(seen).toBeGreaterThan(1000);
    expect(bad).toBe(0);
  });

  describe('湖と川の水が、口でなく横で触れる所（川が湖の縁に沿って流れる所）', () => {
    const s = newShore();
    // 湖のマスと、隣の川の水のマス（湖の外の水）の境の点。口から続く川の水の中の点は除く。
    const sidePts = (o: World) => {
      const lk = o.water.lake, ed = o.water.edge, out: { x: number; y: number; dx: number; dy: number }[] = [];
      for (let k = 0; k < lk.length; k++) {
        if (lk[k] < 0) continue;
        const gx = k % GRID_W, gy = (k - gx) / GRID_W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k2 = k + dx + dy * GRID_W;
          if (k2 < 0 || k2 >= lk.length || lk[k2] >= 0 || ed[k2] >= -4) continue;
          const x = (gx + 0.5 + dx * 0.5) * CELL, y = (gy + 0.5 + dy * 0.5) * CELL;
          if (shoreAt(o, x - dx * 4, y - dy * 4, s).mouth >= 0.3) continue;
          out.push({ x, y, dx, dy });
        }
      }
      return out;
    };
    // 増水の水の茶色さ（赤から青を引く）。水面の模様に左右されないよう、まわりのドットで均す。
    const brownIn = (o: World, x: number, y: number) => {
      let a = 0, c = 0;
      for (let j = -4; j <= 4; j += 2)
        for (let i = -4; i <= 4; i += 2) {
          shoreAt(o, x + i, y + j, s);
          if (s.e >= -3) continue;
          s.flood = true; s.walk = 0;
          waterColor(s, false, x + i, y + j, 0.5, o.seed);
          a += OUT[0] - OUT[2]; c++;
        }
      return c >= 12 ? a / c : NaN;
    };
    /** 境をまたいで、湖の側の手前（-12）から川の側（12）まで色を測れる点か（水が細くて、まわりのドットが水の外へ出る所は測れない）。 */
    const across = (o: World, p: { x: number; y: number; dx: number; dy: number }) => {
      for (let t = -12; t <= 12; t += 4) if (Number.isNaN(brownIn(o, p.x + p.dx * t, p.y + p.dy * t))) return false;
      return true;
    };
    // 川が湖の縁に沿って流れ、水が横で触れる所が多く、そこで色も測れる世界。
    const w2 = findWorld((o) => { const ps = sidePts(o); return ps.length > 5 && ps.filter((p) => across(o, p)).length > 5; }, [24]);
    const pts = sidePts(w2);
    const brown = (x: number, y: number) => brownIn(w2, x, y);

    test('触れる所の水は、両側の水より浅くならない（水の中に浅い筋ができない）', () => {
      expect(pts.length).toBeGreaterThan(5);
      let ok = 0;
      for (const p of pts) {
        const e = (t: number) => shoreAt(w2, p.x + p.dx * t, p.y + p.dy * t, s).e;
        if (e(-4) <= Math.max(e(-16), e(14))) ok++;
      }
      expect(ok).toBeGreaterThanOrEqual(pts.length * 0.8);
    });

    test('増水の時、色は境の線で切れず、湖の側へなめらかに移る', () => {
      // 一つの刻み（4 ドット）で、湖の側から川の側までの色の差のほとんどが変わっていれば、境の線で切れている。
      let seen = 0, ok = 0;
      for (const p of pts) {
        let prev = brown(p.x - p.dx * 12, p.y - p.dy * 12), step = 0, lo = prev, hi = prev;
        for (let t = -8; t <= 12; t += 4) {
          const b = brown(p.x + p.dx * t, p.y + p.dy * t);
          step = Math.max(step, Math.abs(b - prev));
          lo = Math.min(lo, b); hi = Math.max(hi, b);
          prev = b;
        }
        if (step !== step) continue;
        seen++;
        if (step <= 20 || step <= (hi - lo) * 0.45) ok++;
      }
      expect(seen).toBeGreaterThan(5);
      expect(ok).toBeGreaterThanOrEqual(seen * 0.9);
    });
  });

  test('増水の間は、岸を越えた泥水が草地へ広がる（ふだんは広がらない）', () => {
    const seed = w.seed, p = fastPt;
    const s = at(p.x, p.y);
    s.inner = 0; s.e = 1.5; s.lake = false;
    let wet = 0, dry = 0;
    for (let i = 0; i < 40; i++) {
      const x = p.x + i * 3, y = p.y;
      s.flood = true;
      if (bankColor(s, x, y, 0.5, seed, 60, 80, 50) && OUT[0] > OUT[1]) wet++;
      s.flood = false;
      if (bankColor(s, x, y, 0.5, seed, 60, 80, 50) && OUT[0] > OUT[1]) dry++;
    }
    expect(wet).toBeGreaterThan(dry);
  });
});

describe('水の流れの動き（§48）', () => {
  const w = newGame(7).world;
  const L = riverLooks(w);
  // 川の点の、流れのテクスチャの 1 ピクセル（R・G を -1..1 の流れに戻す）。
  const texel = (x: number, y: number) => {
    const d = new Uint8ClampedArray(4);
    flowTexel(shoreAt(w, x, y, newShore()), d, 0);
    return { vx: (d[0] - 128) / 127, vy: (d[1] - 128) / 127, k: d[2] / 255 };
  };
  const pts = w.rivers.flatMap((r, ri) => r.pts.map((p, i) => ({ p, ri, i, v: L.rivers[ri].speed[i] }))).filter((o) => o.i > 2 && o.i < w.rivers[o.ri].pts.length - 3 && w.water.nearLake(o.p.x, o.p.y) < 0);

  test('模様は下流へ動き、早瀬ほど速く、澱みはほとんど動かない', () => {
    const fast = pts.reduce((a, b) => (b.v > a.v ? b : a)), slow = pts.reduce((a, b) => (b.v < a.v ? b : a));
    for (const o of [fast, slow]) {
      const t = texel(o.p.x, o.p.y), q = w.rivers[o.ri].pts[o.i + 2], r = w.rivers[o.ri].pts[o.i - 2];
      expect(t.k).toBe(1);
      if (o === fast) expect(t.vx * (q.x - r.x) + t.vy * (q.y - r.y)).toBeGreaterThan(0);
    }
    const sf = Math.hypot(texel(fast.p.x, fast.p.y).vx, texel(fast.p.x, fast.p.y).vy), ss = Math.hypot(texel(slow.p.x, slow.p.y).vx, texel(slow.p.x, slow.p.y).vy);
    expect(sf).toBeGreaterThan(0.5);
    expect(ss).toBeLessThan(0.25);
  });

  test('湖は動かない（流れのテクスチャでは水の印だけ。模様のかすかさは仕上げが速さ 0 から決める）', () => {
    // 湖は窪みの等高線の形なので、中心が水とは限らない。湖の沖（岸から遠い所）を探す。
    let at = { x: 0, y: 0, e: 0 };
    for (const lk of w.lakes)
      for (let y = lk.y - lk.r; y < lk.y + lk.r; y += 16)
        for (let x = lk.x - lk.r; x < lk.x + lk.r; x += 16) {
          const e = w.water.lakeAt(x, y);
          if (e < at.e) at = { x, y, e };
        }
    expect(at.e).toBeLessThan(-40);
    const t = texel(at.x, at.y);
    expect(Math.abs(t.vx) + Math.abs(t.vy)).toBeLessThan(0.02);
    expect(t.k).toBe(1);
  });

  test('凍った水は動かさない（流れのテクスチャを焼かない）', () => {
    const p = pts[Math.floor(pts.length / 2)].p, cx = Math.floor(p.x / 256), cy = Math.floor(p.y / 256);
    const bake = (g: Ground) => (g as unknown as { bakeChunk(w: unknown, cx: number, cy: number): { f: unknown } }).bakeChunk(w, cx, cy);
    expect(bake(new Ground(w)).f).not.toBeNull();
    const mode = w.riverMode;
    w.setRiverMode('frozen');
    try {
      expect(bake(new Ground(w)).f).toBeNull();
    } finally {
      w.setRiverMode(mode);
    }
  });
});
