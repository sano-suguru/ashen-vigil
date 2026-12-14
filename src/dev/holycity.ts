// 開発用（聖都の試作を見るため）：今の世界に聖都の殻を一つ置く。人も夜襲も動かさない、見た目だけの物。
// 撮影の道具から `await import('/src/dev/holycity.ts')` で読み込んで使う。ゲームの中からは読み込まない。
import type { Game } from '../game/game';
import type { Settlement } from '../game/types';
import { Rng } from '../core/rng';
import { lotOf } from '../game/buildings';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';
import { G_ROAD, G_PAVE, G_HOLY, G_WATER, G_FORD, G_BRIDGE } from '../world/world';
import { townhouseSize, grandStairSize } from '../art/holycity';
import { BUILDING_SCALE } from '../game/constants';
import { planHolyCity, type CityPlan, type CityState } from '../world/holycity';
import { segDistance } from '../world/place';

/** 聖都を置ける所を探す（集落・場所から離れ、水が入らず、なるべく平らな所）。 */
export function findSpot(g: Game, R: number): { x: number; y: number; gap: number } | null {
  // 離す幅を狭めながら探す（gap：集落・場所から空けた幅）。
  for (const gap of [260, 120, 40, 0]) {
    const at = findSpotGap(g, R, gap);
    if (at) return { ...at, gap };
  }
  return null;
}

function findSpotGap(g: Game, R: number, gap: number): { x: number; y: number } | null {
  const w = g.world;
  let best: { x: number; y: number } | null = null, bs = -1e9;
  for (let y = R + 220; y < WORLD_H - R - 220; y += 48)
    for (let x = R + 220; x < WORLD_W - R - 220; x += 48) {
      if (g.settlements.some((s) => Math.hypot(s.x - x, s.y - y) < R + 330 + gap * 0.4)) continue;
      if (w.sites.some((s) => Math.hypot(s.x - x, s.y - y) < R + s.r + gap)) continue;
      if (w.waterEdge(x, y) < R + 30 - Math.max(0, 60 - gap)) continue;
      let lo = 1e9, hi = -1e9;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        for (const f of [0, 0.5, 1]) {
          const h = w.terrain.hAt(x + Math.cos(a) * R * f, y + Math.sin(a) * R * f);
          lo = Math.min(lo, h); hi = Math.max(hi, h);
        }
      }
      const score = -(hi - lo) - Math.hypot(x - g.home.x, y - g.home.y) * 0.002;
      if (score > bs) { bs = score; best = { x, y }; }
    }
  return best;
}

/** 聖都の殻を置く。置いた所の骨組みを返す。 */
export function placeHolyCity(g: Game, R: number, at?: { x: number; y: number }, seed = 7, state: CityState = 'holding'): (CityPlan & { sid: number; gap: number }) | null {
  const spot = at ?? findSpot(g, R);
  if (!spot) return null;
  const w = g.world;
  // 本門は、いちばん近い集落の向き（街道の来る向き）。
  const near = g.settlements.slice().sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
  const main = Math.atan2(near.y - spot.y, near.x - spot.x);
  const plan = planHolyCity(new Rng(seed), spot.x, spot.y, R, main, {
    ok: (x, y) => w.waterEdge(x, y) > 24,
    lot: (t, v) => {
      if (t !== 'townhouse' && t !== 'grandstair') return lotOf(t, v ?? 0);
      const z = t === 'townhouse' ? townhouseSize(v ?? 0) : grandStairSize(v ?? 0);
      return { w: Math.round(z.w * BUILDING_SCALE), d: Math.round(z.d * BUILDING_SCALE) };
    },
  }, state);
  w.clearAround(spot.x, spot.y, R + 70, true);
  w.paintVillage(spot.x, spot.y, R + 20);
  // 通りと広場を踏み固めた道にする。
  const x0 = Math.max(0, Math.floor((spot.x - R - 120) / CELL)), x1 = Math.min(GRID_W - 1, Math.ceil((spot.x + R + 120) / CELL));
  const y0 = Math.max(0, Math.floor((spot.y - R - 120) / CELL)), y1 = Math.min(GRID_H - 1, Math.ceil((spot.y + R + 120) / CELL));
  for (let gy = y0; gy <= y1; gy++)
    for (let gx = x0; gx <= x1; gx++) {
      const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
      const k = gx + gy * GRID_W, cur = w.ground[k];
      if (cur === G_WATER || cur === G_FORD || cur === G_BRIDGE) continue;
      // 聖域の台の上は一面の白い敷石（上の神の都）。下の町の通りと広場は、擦り減った灰色の石畳（人の町）。
      const deck = plan.decks[0], du = (cx - deck.x) * Math.cos(main) + (cy - deck.y) * Math.sin(main), dv = -(cx - deck.x) * Math.sin(main) + (cy - deck.y) * Math.cos(main);
      if (Math.abs(du) < deck.w / 2 && Math.abs(dv) < deck.d / 2) { w.ground[k] = G_HOLY; continue; }
      const paved = plan.avenue.some((s) => segDistance(cx, cy, s) < 27) || plan.streets.some((s) => segDistance(cx, cy, s) < 15) || plan.squares.some((q) => Math.hypot(cx - q.x, cy - q.y) < q.r + 4);
      if (paved) w.ground[k] = G_PAVE;
      else if (plan.lanes.some((s) => segDistance(cx, cy, s) < 11)) w.ground[k] = G_ROAD;
    }
  w.groundDirty.push({ x0: spot.x - R - 140, y0: spot.y - R - 140, x1: spot.x + R + 140, y1: spot.y + R + 140 });
  // 聖域の台（見た目の高さだけ。歩く・当たるは平らなまま）。
  w.terraces.push(...plan.decks);
  const s: Settlement = { ...g.home, id: g.settlements.length, name: '聖都', x: spot.x, y: spot.y, kind: 'abbey', gates: [], fallen: false, raid: null };
  g.settlements.push(s);
  // 灯る物（町家・門・塔・祠）は、骨組みの決めた所だけ灯す。火の鉢は持ちこたえる都でも落ちた都でも、聖域の者が絶やさない。
  const LIT = new Set(['townhouse', 'citygate', 'walltower', 'wayshrine', 'saint']);
  for (const p of plan.pieces) {
    const b = g.addBuilding(s, p.type, p.x, p.y, p.rot, true, undefined, p.variant ?? 0);
    if (LIT.has(p.type)) b.unlit = !p.lit;
  }
  return { ...plan, sid: s.id, gap: 'gap' in spot ? (spot as { gap: number }).gap : -1 };
}
