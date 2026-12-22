// 崖の置き方と形（設計書 §17）：崖は高地の大きな縁にだけ続き、形は地形の等高線に沿う。
import { describe, expect, test, vi } from 'vitest';
import { CLIFF_MIN_CHAIN, CLIFF_MIN_HILL, CLIFF_PROP_GAP, N_FREE } from '../../src/world/world';
import { CELL, GRID_W, GRID_H } from '../../src/game/constants';
import { CliffMap, CLIFF_JUT, CLIFF_RISE, CLIFF_RISE_HI, CLIFF_RISE_LO, CLIFF_WALL, type CliffWall } from '../../src/world/cliffs';
import { TCELL, TW, TH } from '../../src/world/terrain';
import type { Prop } from '../../src/game/types';
import { Misses } from '../helpers/misses';

// 百万に近い点を見るループで使う、import した値（ローカル変数にコピーする）。
const CELL_ = CELL, CLIFF_WALL_ = CLIFF_WALL, inWall = CliffMap.inWall, N_FREE_ = N_FREE, GRID_W_ = GRID_W, GRID_H_ = GRID_H, CLIFF_RISE_ = CLIFF_RISE;
import { newGame, SEED } from '../helpers/game';

describe('崖（§17）', () => {
  const g = newGame();
  const w = g.world, t = w.terrain, levels = t.cliffLevels;
  const cliffs = w.props.filter((p) => p.kind === 'cliff');

  test('崖は、小さな丘の頂を囲まず、短くしか続かない所にも置かない', () => {
    expect(cliffs.length, '崖がある').toBeGreaterThan(50);
    // 同じ等高線で隣り合う崖をたどった並びの長さ。
    for (const p of cliffs) {
      const seen = new Set([p]), stack = [p];
      while (stack.length && seen.size < CLIFF_MIN_CHAIN) {
        const a = stack.pop()!;
        for (const b of cliffs)
          if (!seen.has(b) && b.level === a.level && Math.hypot(a.x - b.x, a.y - b.y) < TCELL * 1.6) { seen.add(b); stack.push(b); }
      }
      expect(seen.size, `崖 (${p.x | 0},${p.y | 0}) の並び`).toBeGreaterThanOrEqual(CLIFF_MIN_CHAIN);
    }
    // 崖の高い側の、その等高線より高いマスのかたまりの広さ。
    for (const p of cliffs) {
      const L = levels[p.level!];
      const tx = Math.floor(p.x / TCELL), ty = Math.floor(p.y / TCELL);
      let s0 = -1;
      for (let dy = -1; dy <= 1 && s0 < 0; dy++) for (let dx = -1; dx <= 1 && s0 < 0; dx++) { const k = tx + dx + (ty + dy) * TW; if (t.h[k] >= L) s0 = k; }
      expect(s0, '崖のそばに高い側がある').toBeGreaterThanOrEqual(0);
      const seen = new Set([s0]), stack = [s0];
      while (stack.length && seen.size < CLIFF_MIN_HILL) {
        const k = stack.pop()!, kx = k % TW;
        for (const j of [kx > 0 ? k - 1 : -1, kx < TW - 1 ? k + 1 : -1, k - TW, k + TW])
          if (j >= 0 && j < TW * TH && !seen.has(j) && t.h[j] >= L) { seen.add(j); stack.push(j); }
      }
      expect(seen.size, `崖 (${p.x | 0},${p.y | 0}) の丘`).toBeGreaterThanOrEqual(CLIFF_MIN_HILL);
    }
  });

  test('崖の物は自分の等高線の上にあり、隣の崖との間で崖が低くならない', () => {
    const m = w.cliffs;
    for (const p of cliffs) {
      expect(m.at(p.x, p.y, 20), `崖 (${p.x | 0},${p.y | 0})`).toBe(true);
      expect(m.li).toBe(p.level);
      expect(Math.abs(m.v - m.jut)).toBeLessThan(2);
      expect(m.f).toBeCloseTo(1, 5);
    }
    for (const a of cliffs)
      for (const b of cliffs) {
        if (a === b || a.level !== b.level) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 20) continue;
        m.at((a.x + b.x) / 2, (a.y + b.y) / 2, 20);
        expect(m.f, '隣の崖との間').toBeCloseTo(1, 5);
      }
  });
});

test('崖の縁から足元までの帯には、ほかの物（木・岩・茂みなど）を置かない', () => {
  for (const seed of [SEED, SEED + 1, SEED + 2]) {
    const w = newGame(seed).world;
    const gap = CLIFF_PROP_GAP - 0.5, bad = new Misses();
    for (const p of w.props) {
      if (p.kind === 'cliff') continue;
      if (w.cliffs.onBand(p.x, p.y, gap) !== false) bad.add(`${p.kind} (${p.x | 0},${p.y | 0})`);
    }
    bad.expectNone(`シード ${seed} の崖の帯にある物`);
  }
});

test('通れるマスは、どこも崖の壁にかからない（壁の途中に人が浮いて描かれない。跳ぶのは崖の塞いだ帯の中だけ）', () => {
  // 等高線からの距離は高さと勾配からの見積もりで、勾配の変わる所や崖の消える先では、真ん中が帯の外でもマスの角が壁にかかっていた。
  // そうなりやすいシードも含めて見る。
  for (const seed of [SEED, SEED + 2, SEED + 5]) {
    const w = newGame(seed).world, m = w.cliffs;
    const seen = new Set<number>();
    // 百万に近い点を見るので、点ごとに expect を呼ばず、壁にかかった点を集めて一度に確かめる（expect は一回が重い）。
    const bad = new Misses();
    let cells = 0, tall = 0;
    for (const p of w.props) {
      if (p.kind !== 'cliff' || p.hidden) continue;
      const gx0 = Math.floor((p.x - 70) / CELL), gy0 = Math.floor((p.y - 70) / CELL);
      for (let gy = gy0; gy < gy0 + 18; gy++)
        for (let gx = gx0; gx < gx0 + 18; gx++) {
          const k = gx + gy * GRID_W_;
          if (gx < 0 || gy < 0 || gx >= GRID_W_ || gy >= GRID_H_ || seen.has(k)) continue;
          seen.add(k);
          if (w.nav[k] !== N_FREE_) continue;
          cells++;
          // 人の体はマスの中のどこにでも立つので、隅と縁まで細かく見る。
          let hi = -Infinity;
          for (let j = 0; j <= 4; j++)
            for (let i = 0; i <= 4; i++) {
              const x = gx * CELL_ + (i * CELL_) / 4, y = gy * CELL_ + (j * CELL_) / 4;
              hi = Math.max(hi, m.lift(x, y));
              const wall = m.at(x, y, CLIFF_WALL_) && inWall(m.v, m.f, m.rise);
              if (wall) bad.add(`シード ${seed} の通れるマス (${gx},${gy}) の (${x},${y})`);
            }
          if (hi > CLIFF_RISE_ * 0.9) tall++;
        }
    }
    bad.expectNone('崖の壁にかかる通れるマスの点');
    expect(cells).toBeGreaterThan(1000);
    expect(tall, '高い側に立てるマスがある').toBeGreaterThan(100);
  }
});

test('地図全体を作り直す時の崖の帯のマスは、崖の物ごとに一つずつ測った時と同じ（崖を片付けた後も）', () => {
  // 作り直す時は、重なる崖の物どうしで、また崖が変わらなければ前に作り直した時と、マスを測った結果を使い回す（world.ts の cliffMemo）。
  // 使い回しても、物ごとに測り直した時とマスが変わらない。
  const g = newGame();
  const w = g.world;
  const marked = (): Map<Prop, number[]> => {
    const seen = new Map<Prop, number[]>();
    const real = w.eachCliffCell.bind(w);
    const spy = vi.spyOn(w, 'eachCliffCell').mockImplementation((p, each) => {
      const ks: number[] = [];
      seen.set(p, ks);
      real(p, (k) => { ks.push(k); each(k); });
    });
    try {
      w.rebuildBaseNav();
    } finally {
      spy.mockRestore();
    }
    return seen;
  };
  const check = (when: string): number => {
    const seen = marked();
    expect(seen.size, `${when}：崖がある`).toBeGreaterThan(20);
    const bad: string[] = [];
    let n = 0;
    for (const [p, ks] of seen) {
      const one: number[] = [];
      w.eachCliffCell(p, (k) => one.push(k));
      if (one.join() !== ks.join()) bad.push(`(${p.x | 0},${p.y | 0})`);
      n += ks.length;
    }
    expect(bad, `${when}：使い回して測ったマスが違う崖`).toEqual([]);
    return n;
  };
  const n0 = check('始まり');
  expect(check('崖が変わらないまま作り直した時')).toBe(n0);
  const shown = () => w.props.filter((p) => p.kind === 'cliff' && !p.hidden);
  for (const p of shown().slice(0, 3)) w.openSettlement(p.x, p.y, 120);
  const n1 = check('集落を開いた後');
  for (const p of shown().slice(10, 25)) p.hidden = true;
  const n2 = check('崖を片付けた後');
  expect(check('片付けた後にもう一度作り直した時')).toBe(n2);
  expect(n1, '集落を開くと崖が減る').toBeLessThan(n0);
  expect(n2, '片付けると崖が減る').toBeLessThan(n1);
});

test('壁の向きと等高線からの距離で、壁の上と下の折れ目へ点を寄せられる（描くメッシュの縁をまっすぐにするのに使う）', () => {
  const g = newGame();
  const m = g.world.cliffs;
  const w: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0.5 }, w2: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0.5 };
  let n = 0, worst = 0;
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden) continue;
    for (const [dx, dy] of [[3, 1], [-2, 4], [1, -3]]) {
      const x = p.x + dx, y = p.y + dy;
      expect(m.lift(x, y, w)).toBe(m.lift(x, y));
      if (w.a < 0.3) continue;
      for (const crease of [-CLIFF_WALL / 2, CLIFF_WALL / 2]) {
        if (Math.abs(w.v - crease) > 1) continue;
        m.lift(x + w.nx * (w.v - crease), y + w.ny * (w.v - crease), w2);
        worst = Math.max(worst, Math.abs(w2.v - crease));
        n++;
      }
    }
  }
  expect(n).toBeGreaterThan(50);
  expect(worst).toBeLessThan(0.25);
});

test('崖の高さと形は崖ごとに違い、違いには原因がある（奥の盛り上がり・岩の硬さ。§17）', () => {
  const g = newGame();
  const m = g.world.cliffs, t = m.terrain;
  const rows: { rise: number; jut: number; fall: number; behind: number }[] = [];
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden || !m.at(p.x, p.y, 20) || m.f < 0.99) continue;
    // 奥の盛り上がり（台の奥の方の地形の高さ）。
    rows.push({ rise: m.rise, jut: m.jut, fall: m.fall, behind: t.hAt(p.x - m.nx * 80, p.y - m.ny * 80) - m.level });
  }
  expect(rows.length).toBeGreaterThan(50);
  const rises = rows.map((r) => r.rise);
  // 高さは幅いっぱいに散らばる（どこも同じ高さにしない）。
  expect(Math.max(...rises) - Math.min(...rises)).toBeGreaterThan((CLIFF_RISE_HI - CLIFF_RISE_LO) / 2);
  // 崩れていない崖では、奥の盛り上がりの高い半分の方が、低い半分より壁が高い。
  const whole = rows.filter((r) => r.fall < 0.05).sort((a, b) => a.behind - b.behind);
  const half = Math.floor(whole.length / 2), mean = (a: typeof whole) => a.reduce((s, r) => s + r.rise, 0) / a.length;
  expect(mean(whole.slice(half))).toBeGreaterThan(mean(whole.slice(0, half)) + 4);
  // 張り出す所と下がる所があり、崩れた所は一部だけ。
  expect(rows.some((r) => r.jut > CLIFF_JUT / 2) && rows.some((r) => r.jut < -CLIFF_JUT / 2)).toBe(true);
  const fallen = rows.filter((r) => r.fall > 0.5).length / rows.length;
  expect(fallen).toBeGreaterThan(0);
  expect(fallen).toBeLessThan(0.4);
});

test('裾は柔らかい崖の足元にだけあり、硬い崖の足元は平らなまま（全部の崖に付けない。§17）', () => {
  const g = newGame();
  const m = g.world.cliffs;
  let withApron = 0, bare = 0, n = 0;
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden || !m.at(p.x, p.y, 20) || m.f < 0.99) continue;
    n++;
    // 壁の下の端の少し先（低い側）の、裾より先の地面からの高さ（下の段の崖の台の上にある崖もあるので、差で見る）。
    const apron = m.apron, soft = m.soft, nx = m.nx, ny = m.ny, d = CLIFF_WALL / 2 + 1 - m.v;
    const z = m.lift(p.x + nx * d, p.y + ny * d) - m.lift(p.x + nx * (d + 10), p.y + ny * (d + 10));
    // 足元の先がすぐまた坂（隣の段や丘）の所は、平らかを見られないので数えない。
    const beyond = Math.abs(m.lift(p.x + nx * (d + 10), p.y + ny * (d + 10)) - m.lift(p.x + nx * (d + 30), p.y + ny * (d + 30)));
    if (apron < 0.01 && beyond < 1) { bare++; expect(z, `硬い崖 (${p.x | 0},${p.y | 0}) の足元`).toBeLessThan(1); }
    if (soft > 0.9) { withApron++; expect(z, `柔らかい崖 (${p.x | 0},${p.y | 0}) の足元`).toBeGreaterThan(m.rise * 0.05); }
  }
  expect(n).toBeGreaterThan(50);
  expect(withApron).toBeGreaterThan(0);
  expect(bare / n).toBeGreaterThan(0.2);
});
