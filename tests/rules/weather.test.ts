// 天候と川・季節・アンデッドの変わり種（設計書 §17・§19）。
import { describe, expect, test } from 'vitest';
import { ICING_SHARE, type Game } from '../../src/game/game';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { seasonOf, seasonDay, makeCalendar, dayLen, nightLen } from '../../src/game/time';
import { variantFor, applyVariant, USTATS } from '../../src/game/undead';
import { B_SWAMP, B_ASH, B_FOREST, B_HIGH } from '../../src/world/terrain';
import { G_WATER, G_FORD, G_BRIDGE, N_BLOCK, SHOAL_WALK, SHOAL_LOW, SHOAL_DRY } from '../../src/world/world';
import type { World, RiverMode } from '../../src/world/world';
import { GRID_W, GRID_H, CELL } from '../../src/game/constants';
import * as Village from '../../src/game/village';
import { newGame, jumpToDusk, STEP } from '../helpers/game';

/** 世界の端から離れた、川と浅瀬のグリッド。 */
function riverCells(g: Game): { water: number; ford: number } {
  const inner = (k: number) => { const gx = k % GRID_W, gy = Math.floor(k / GRID_W); return gx > 4 && gy > 4 && gx < GRID_W - 5 && gy < GRID_H - 5; };
  // 水は、浅くて歩いて入れる所でない（ふだん塞ぐ）マス。
  return { water: g.world.ground.findIndex((v, k) => v === G_WATER && inner(k) && g.world.cellBlocks(k, 'normal')), ford: g.world.ground.findIndex((v, k) => v === G_FORD && inner(k)) };
}

/** その季節の n 日目（0 始まり）の日。 */
function dayIn(g: Game, season: number, n: number): number {
  for (let d = 1; d < 200; d++) if (seasonOf(g.cal, d) === season && seasonDay(g.cal, d) === n) return d;
  throw new Error('no day');
}

/**
 * 浅瀬と橋と源と湖の口から離れた川の点のうち、両の岸の陸から、川のまわりの箱の中だけを歩いて向こう岸へ着けるものの位置。
 * 川の様子を変えて、渡れる所が増えていないかを比べる。
 */
function crossings(w: World, mode: RiverMode): Set<string> {
  w.setRiverMode(mode);
  const out = new Set<string>();
  const D8 = [1, -1, GRID_W, -GRID_W, GRID_W + 1, GRID_W - 1, -GRID_W + 1, -GRID_W - 1];
  w.rivers.forEach((r, ri) => r.pts.forEach((p, i) => {
    if (i % 6 || i < 6 || i > r.pts.length - 7) return;
    // 源の先を回り込むのは、川を渡るのではない（箱に源が入る点は見ない）。
    if (Math.hypot(p.x - r.pts[0].x, p.y - r.pts[0].y) < 90 + 30) return;
    if (w.fords.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 160) || w.bridges.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 160) || w.water.lakeAt(p.x, p.y) < 90 + p.w * 3 + 24) return; // 湖の口の浅い所（川幅の 3 倍ほど広がる）は歩いて渡れる（§48）
    const q = r.pts[i + 3], o = r.pts[i - 3], fl = Math.hypot(q.x - o.x, q.y - o.y) || 1, nx = -(q.y - o.y) / fl, ny = (q.x - o.x) / fl;
    const bank = (s: number) => {
      for (let d = p.w + 6; d < p.w + 50; d += 2) { const k = w.cellOf(p.x + nx * s * d, p.y + ny * s * d); if (w.ground[k] !== G_WATER && !w.cellBlocks(k) && w.nav[k] === 0) return k; }
      return -1;
    };
    const a = bank(1), b = bank(-1);
    if (a < 0 || b < 0) return;
    const gx0 = Math.floor((p.x - 90) / CELL), gy0 = Math.floor((p.y - 90) / CELL), S = Math.ceil(180 / CELL);
    const seen = new Set([a]), todo = [a];
    while (todo.length) {
      const k = todo.pop()!;
      for (const d of D8) {
        const j = k + d, gx = j % GRID_W, gy = Math.floor(j / GRID_W);
        if (gx < gx0 || gy < gy0 || gx >= gx0 + S || gy >= gy0 + S || seen.has(j)) continue;
        if (w.ground[j] === G_FORD || w.ground[j] === G_BRIDGE || w.cellBlocks(j) || w.nav[j] !== 0) continue;
        if (j === b) { out.add(`${ri}:${i}`); return; }
        seen.add(j); todo.push(j);
      }
    }
  }));
  return out;
}

/** 浅さ（water.shoal）が lo〜hi の水のマス。 */
function shoalCells(w: World, lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < w.ground.length; k++) if (w.ground[k] === G_WATER && w.water.shoal[k] > lo && w.water.shoal[k] <= hi) out.push(k);
  return out;
}

describe('天候', () => {

  test('雨の日は篝火・松明の照らす範囲が 0.75 倍', () => {
    const g = newGame();
    jumpToDusk(g);
    expect(g.night).toBe(true);
    g.addBuilding(g.home, 'brazier', g.body.x + 30, g.body.y, 0, true); // 主人公のそばに篝火を一つ置く
    g.weather = 'clear'; nextLightFrame(g);
    const lit0 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
    g.weather = 'rain'; nextLightFrame(g);
    const lit1 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
    expect(lit0.length).toBeGreaterThan(0);
    expect(lit1[0] / lit0[0]).toBeCloseTo(0.75, 2);
  });

  test('雪の日は歩みが 0.85 倍', () => {
    const g = newGame();
    g.weather = 'snow'; g.applyWeather();
    expect(g.world.walkMul(g.home.x, g.home.y)).toBeCloseTo(0.85, 2);
  });
});

describe('川', () => {
  test('冬は（初めの数日を過ぎると）川が凍り、どこでも歩いて渡れる', () => {
    const g = newGame();
    const { water } = riverCells(g);
    g.clock.day = dayIn(g, 3, g.cal.plan[3] - 1); g.weather = 'cloudy'; g.applyWeather();
    expect(g.world.riverMode).toBe('frozen');
    expect(g.world.baseNav[water]).not.toBe(N_BLOCK);
  });

  test('春は浅瀬が渡れない', () => {
    const g = newGame();
    const { ford } = riverCells(g);
    g.clock.day = 1; g.weather = 'cloudy'; g.applyWeather();
    expect(g.world.riverMode).toBe('flood');
    if (ford >= 0) expect(g.world.baseNav[ford]).toBe(N_BLOCK);
  });

  test('増水中に木を切ったり育てたりしても、水が引けば残っている木だけが通行を塞ぐ', () => {
    const g = newGame(), w = g.world;
    w.setRiverMode('frozen');
    const k = shoalCells(w, SHOAL_LOW, SHOAL_WALK).find((i) => w.nav[i] === 0 && w.baseNav[i] === 0)!;
    expect(k).toBeDefined();
    const x = (k % GRID_W + 0.5) * CELL, y = (Math.floor(k / GRID_W) + 0.5) * CELL;
    const first = w.props.length;
    for (let i = 0; i < 2; i++) w.props.push({ kind: 'tree', variant: 0, x, y, r: 4, amount: 3 });
    w.setRiverMode('flood');
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    expect(w.propCell[k]).toBe(-1); // 水が塞ぐ間は木の番号が消えている。
    w.props[first + 1].amount = 0;
    w.clearProp(first + 1);
    w.setRiverMode('low');
    expect(w.propCell[k]).toBe(first);
    expect(w.nav[k]).toBe(N_BLOCK);
    w.setRiverMode('flood');
    w.props[first].amount = 0;
    w.clearProp(first);
    w.setRiverMode('low');
    expect(w.nav[k]).toBe(0);
    expect(w.propCell[k]).toBe(-1);

    // 作り直した時には木のなかった水のマスに、あとから若木が育つ。
    w.setRiverMode('flood');
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    w.props[first].amount = 3;
    w.propSolidified(first);
    w.setRiverMode('low');
    expect(w.nav[k]).toBe(N_BLOCK);
    expect(w.propCell[k]).toBe(first);
  });

  test('水の上へあとから加わった祭壇も、凍った時に通り抜けられない', () => {
    const g = newGame(), w = g.world;
    w.setRiverMode('frozen');
    const k = w.ground.findIndex((v, i) => v === G_FORD && w.nav[i] === 0 && w.baseNav[i] === 0);
    expect(k).toBeGreaterThanOrEqual(0);
    const x = (k % GRID_W + 0.5) * CELL, y = (Math.floor(k / GRID_W) + 0.5) * CELL;
    w.setRiverMode('flood');
    // 半径を 0 にして、祭壇をこのマスの真ん中へ置く。
    w.addSite('ruin', '跡', x, y, 0, g.rng);
    w.setRiverMode('frozen');
    expect(w.propCell[k]).toBe(-1);
    expect(w.baseNav[k]).toBe(N_BLOCK);
    expect(w.nav[k]).toBe(N_BLOCK);
  });

  test('夜明けの川の様子は続くフレームで変え、獣はその後に増やす（夜明けのフレームを軽くする）', () => {
    const g = newGame();
    const d = g.clock.day;
    g.clock.t = dayLen(g.cal, d) + nightLen(g.cal, d) - STEP / 2;
    // 獣を減らしておく（夜明けの仕事で増える。増やすのは川を変えた後）。
    g.animals = g.animals.slice(0, 10);
    g.update(STEP, null);
    expect(g.clock.day).toBe(d + 1);
    expect(g.animals.length).toBe(10);
    const s = seasonOf(g.cal, g.clock.day);
    const want = s === 3 ? (seasonDay(g.cal, g.clock.day) < Math.max(1, Math.round(g.cal.plan[3] * ICING_SHARE)) ? 'icing' : 'frozen') : s === 0 || g.wx.swollen ? 'flood' : s === 1 ? 'low' : 'normal';
    // 必ず川の様子が変わるように、いまの様子をずらしておく。
    if (g.world.riverMode === want) g.world.setRiverMode(want === 'frozen' ? 'normal' : 'frozen');
    // 次のフレームは木の伐採と育ち。川はまだ変えない。
    g.update(STEP, null);
    expect(g.world.riverMode).not.toBe(want);
    // その次のフレームの終わりに川を変える（同じフレームの住民に、陸のつながりを数え直させない）。獣はまだ増やさない。
    g.update(STEP, null);
    expect(g.world.riverMode).toBe(want);
    expect(g.dawnStage).toBe(2);
    // 歩行グリッドは作り直さない（水のマスだけ直したグリッドが、作り直したグリッドと同じ）。
    expect(g.navDirty).toBe(false);
    const nav = g.world.nav.slice(), owner = g.world.navOwner.slice();
    Village.rebuildNav(g);
    let diff = 0;
    for (let k = 0; k < nav.length; k++) if (nav[k] !== g.world.nav[k] || owner[k] !== g.world.navOwner[k]) diff++;
    expect(diff).toBe(0);
    // 次のフレームで陸のつながりを数え直し、その次のフレームで獣を増やす（重い二つを 1 フレームに重ねない）。
    g.update(STEP, null);
    expect(g.dawnStage).toBe(1);
    const before = g.animals.length;
    g.update(STEP, null);
    expect(g.dawnStage).toBe(0);
    expect(g.animals.length).toBeGreaterThan(before);
  });

  test('ふだんは浅瀬が渡れ、川は渡れない', () => {
    const g = newGame();
    const { water, ford } = riverCells(g);
    g.clock.day = dayIn(g, 2, 1); g.weather = 'clear'; g.applyWeather();
    expect(g.world.riverMode).toBe('normal');
    expect(g.world.baseNav[water]).toBe(N_BLOCK);
    if (ford >= 0) expect(g.world.baseNav[ford]).not.toBe(N_BLOCK);
  });
});

describe('季節の川（§48）', () => {
  test('冬の初めの日は岸の縁だけ凍って歩け、川の真ん中は流れていて渡れない', () => {
    const g = newGame();
    g.clock.day = dayIn(g, 3, 0); g.weather = 'cloudy'; g.applyWeather();
    expect(g.world.riverMode).toBe('icing');
    expect(g.log.some((l) => l.text.includes('岸から凍り始めた'))).toBe(true);
    const w = g.world;
    let ice = 0, open = 0;
    for (const r of w.rivers) for (const p of r.pts) {
      if (p.w < 24 || w.water.lakeAt(p.x, p.y) < 60) continue;
      const k = w.cellOf(p.x, p.y);
      if (w.ground[k] !== G_WATER || w.water.shoal[k] > SHOAL_WALK) continue;
      if (w.cellBlocks(k)) open++;
      // 真ん中から岸へ 3/4 の所は、岸の縁の氷。
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = w.cellOf(p.x + dx * p.w * 0.75, p.y + dy * p.w * 0.75);
        if (w.ground[j] === G_WATER && w.water.edge[j] > -p.w * 0.4 && w.water.edge[j] < -2 && w.iceDepth(j) > 0 && !w.cellBlocks(j)) { ice++; break; }
      }
    }
    expect(open).toBeGreaterThan(20);
    expect(ice).toBeGreaterThan(20);
  });

  test('凍り始めの通行と足元の判定は、描画用の氷の深さと一致する', () => {
    const w = newGame().world;
    w.setRiverMode('icing');
    const water = G_WATER, width = GRID_W, cell = CELL;
    let frozen = 0, open = 0;
    for (let k = 0; k < w.ground.length; k++) {
      if (w.ground[k] !== water) continue;
      const depth = w.iceDepth(k);
      const blocked = w.cellBlocks(k, 'normal') && -w.water.edge[k] >= depth;
      if (w.cellBlocks(k) !== blocked) throw new Error(`マス ${k} の通行が氷の深さと異なる`);
      if (depth === 0) { open++; continue; }
      frozen++;
      // 同じマスでも足元は水際からの距離で決まる。氷の端ちょうどは水。
      const x = (k % width + 0.5) * cell, y = (Math.floor(k / width) + 0.5) * cell;
      if (w.onIce(x, y, -depth) || !w.onIce(x, y, -depth / 2)) throw new Error(`マス ${k} の氷の端が異なる`);
    }
    expect(frozen).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(0);
  });

  test('冬の初めの岸の氷でも、夏の渇水でも、浅瀬と橋のほかに渡れる所は増えない', () => {
    for (const seed of [12345, 7]) {
      const w = newGame(seed).world;
      const base = crossings(w, 'normal');
      for (const m of ['icing', 'low'] as const) for (const c of crossings(w, m)) expect(base.has(c), `${seed} ${m} ${c}`).toBe(true);
      w.setRiverMode('normal');
    }
  });

  test('夏は水が引き、浅く入れる所が広がる（渡れる浅瀬はそのまま）', () => {
    const g = newGame();
    g.clock.day = dayIn(g, 1, 0); g.weather = 'clear'; g.applyWeather();
    expect(g.world.riverMode).toBe('low');
    const w = g.world, more = shoalCells(w, SHOAL_LOW, SHOAL_WALK);
    expect(more.length).toBeGreaterThan(50);
    expect(more.filter((k) => !w.cellBlocks(k)).length).toBe(more.length);
    expect(w.wadeDepth((more[0] % GRID_W + 0.5) * CELL, (Math.floor(more[0] / GRID_W) + 0.5) * CELL)).toBe(0);
    // 干上がった州の上では足が水に沈まない。
    const dry = shoalCells(w, SHOAL_DRY + 0.08, 1).map((k) => ({ x: (k % GRID_W + 0.5) * CELL, y: (Math.floor(k / GRID_W) + 0.5) * CELL }))
      .filter((q) => w.water.shoalAt(q.x, q.y) > SHOAL_DRY + 0.07 && w.waterEdge(q.x, q.y) < -1);
    expect(dry.length).toBeGreaterThan(10);
    for (const q of dry) expect(w.soakAt(q.x, q.y)).toBe(0);
    g.clock.day = dayIn(g, 2, 0); g.applyWeather();
    expect(g.world.riverMode).toBe('normal');
    expect(more.filter((k) => w.cellBlocks(k)).length).toBeGreaterThan(more.length / 2);
    expect(dry.filter((q) => w.soakAt(q.x, q.y) > 0).length).toBeGreaterThan(dry.length / 2);
    expect(g.log.some((l) => l.text.includes('水かさが戻った'))).toBe(true);
  });
});

describe('季節', () => {
  test('長い冬の世界では冬が 8 日', () => {
    const g = newGame();
    g.cal = makeCalendar([5, 5, 5, 8], g.world.history.yearsAgo);
    expect(seasonOf(g.cal, 16)).toBe(3);
    expect(seasonOf(g.cal, 23)).toBe(3);
    expect(seasonOf(g.cal, 24)).toBe(0);
  });
});

describe('アンデッドの変わり種', () => {
  const count = (g: Game, b: number, winter = false) => {
    g.clock.day = winter ? 16 : 8;
    const m = new Map<string, number>();
    for (let i = 0; i < 300; i++) { const v = variantFor(g, b, 0, 0) ?? 'なし'; m.set(v, (m.get(v) ?? 0) + 1); }
    return m;
  };

  test('土地ごとの変わり種：沼は溺れ屍・灰の荒野は灰被り・深い森は枝絡み・高地と冬は凍え屍', () => {
    const g = newGame();
    expect(count(g, B_SWAMP).get('drowned') ?? 0).toBeGreaterThan(60);
    expect(count(g, B_ASH).get('ashen') ?? 0).toBeGreaterThan(60);
    expect(count(g, B_FOREST).get('thorn') ?? 0).toBeGreaterThan(50);
    const high = count(g, B_HIGH).get('frost') ?? 0;
    expect(high).toBeGreaterThan(50);
    expect(count(g, B_HIGH, true).get('frost') ?? 0).toBeGreaterThan(high);
  });

  test('凍え屍は硬くて遅い', () => {
    const g = newGame();
    const z = g.spawnUndead('zombie', g.home.x + 500, g.home.y, -1);
    applyVariant(g, z, 'frost');
    expect(z.maxHp).toBeGreaterThan(USTATS.zombie.hp * 1.3);
    expect(z.spd ?? 1).toBeLessThan(1);
  });
});
