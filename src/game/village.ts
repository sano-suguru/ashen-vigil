// 村：歩行格子の再構築、建設計画、畑の生育、村の段階。
import type { Game } from './game';
import type { Building, BuildingType } from './types';
import { BUILD_DEFS, isWall, isGate, isStanding } from './buildings';
import { CELL, GRID_W, GRID_H, RING_R, RING_SEGMENTS } from './constants';
import { N_BUILDING, N_WALL, N_GATE } from '../world/world';
import { dist, segDist, angleDiff } from '../core/math';
import { seasonOf } from './time';
import { SMITHY_UPGRADE } from './expedition';
import type { Stock, Site } from './types';

/** 歩行格子を地形＋建物から作り直す。 */
export function rebuildNav(g: Game): void {
  const w = g.world;
  w.nav.set(w.baseNav);
  w.navOwner.fill(-1);
  for (const b of g.buildings) {
    if (b.progress < 1) continue;
    const def = BUILD_DEFS[b.type];
    if (def.walkable) continue;
    if (isWall(b.type)) {
      if (b.broken) continue;
      const v = isGate(b.type) ? N_GATE : N_WALL;
      const half = b.w / 2 + 2;
      const ca = Math.cos(b.rot), sa = Math.sin(b.rot);
      const ax = b.x - ca * half, ay = b.y - sa * half, bx = b.x + ca * half, by = b.y + sa * half;
      const minx = Math.floor((Math.min(ax, bx) - 8) / CELL), maxx = Math.ceil((Math.max(ax, bx) + 8) / CELL);
      const miny = Math.floor((Math.min(ay, by) - 8) / CELL), maxy = Math.ceil((Math.max(ay, by) + 8) / CELL);
      for (let gy = Math.max(0, miny); gy <= Math.min(GRID_H - 1, maxy); gy++)
        for (let gx = Math.max(0, minx); gx <= Math.min(GRID_W - 1, maxx); gx++) {
          const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
          if (segDist(cx, cy, ax, ay, bx, by) <= 5.7) {
            const k = gx + gy * GRID_W;
            w.nav[k] = v;
            w.navOwner[k] = b.id;
          }
        }
      continue;
    }
    // 壊れた家も瓦礫として塞ぐ。
    const x0 = Math.floor((b.x - b.w / 2) / CELL), x1 = Math.floor((b.x + b.w / 2 - 0.01) / CELL);
    const y0 = Math.floor((b.y - b.d / 2) / CELL), y1 = Math.floor((b.y + b.d / 2 - 0.01) / CELL);
    for (let gy = Math.max(0, y0); gy <= Math.min(GRID_H - 1, y1); gy++)
      for (let gx = Math.max(0, x0); gx <= Math.min(GRID_W - 1, x1); gx++) {
        const k = gx + gy * GRID_W;
        w.nav[k] = N_BUILDING;
        w.navOwner[k] = b.id;
      }
  }
  w.navVersion++;
}

// ---- 村の段階 ----

export interface Tier {
  index: number;
  name: string;
}

export function ringComplete(g: Game, stone = false): boolean {
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const seg = g.buildings.find((b) => b.ring === i && b.progress >= 1 && (stone ? b.type === 'stonewall' || b.type === 'stonewall_gate' : true));
    if (!seg) return false;
  }
  return true;
}

export function stoneCount(g: Game): number {
  return g.buildings.filter((b) => (b.type === 'stonewall' || b.type === 'stonewall_gate') && b.progress >= 1).length;
}

export function tier(g: Game): Tier {
  const houses = g.buildings.filter((b) => b.type === 'house' && b.progress >= 1).length;
  const towers = g.buildings.filter((b) => b.type === 'watchtower' && b.progress >= 1).length;
  const stone = stoneCount(g);
  if (stone >= RING_SEGMENTS && houses >= 8 && towers >= 3) return { index: 3, name: '城塞都市' };
  if (stone >= RING_SEGMENTS / 2 && towers >= 2) return { index: 2, name: '石の砦' };
  if (ringComplete(g)) return { index: 1, name: '柵の村' };
  return { index: 0, name: '廃村' };
}

// ---- 建設計画 ----

function overlapsAny(g: Game, x: number, y: number, w: number, d: number, margin: number): boolean {
  for (const b of g.buildings) {
    if (isWall(b.type)) continue;
    if (Math.abs(b.x - x) < (b.w + w) / 2 + margin && Math.abs(b.y - y) < (b.d + d) / 2 + margin) return true;
  }
  return false;
}

/** 門から聖堂への通り道を空けておく。 */
function onStreet(g: Game, x: number, y: number, w: number, d: number): boolean {
  const ch = g.chapel;
  if (!ch) return false;
  const r = Math.max(w, d) / 2 + 10;
  for (const gate of g.world.gates) {
    if (segDist(x, y, gate.x, gate.y, ch.x, ch.y + ch.d / 2 + 8) < r) return true;
  }
  return false;
}

/** 新しい建物の置き場所を探す。聖堂に近い空き地から。 */
export function findSpot(g: Game, type: BuildingType): { x: number; y: number } | null {
  const def = BUILD_DEFS[type];
  const { vx, vy } = g.world;
  const margin = type === 'brazier' ? 6 : 10;
  let best: { x: number; y: number } | null = null, bd = 1e9;
  for (let y = vy - RING_R; y <= vy + RING_R; y += 6)
    for (let x = vx - RING_R; x <= vx + RING_R; x += 6) {
      const reach = Math.hypot(Math.abs(x - vx) + def.w / 2, Math.abs(y - vy) + def.d / 2);
      if (reach > RING_R - 16) continue;
      if (overlapsAny(g, x, y, def.w, def.d + 12, margin)) continue;
      if (type !== 'brazier' && onStreet(g, x, y, def.w, def.d)) continue;
      // 種類ごとの好み。
      let score = dist(x, y, vx, vy);
      if (type === 'farm') score = Math.abs(dist(x, y, vx, vy) - RING_R * 0.62);
      if (type === 'watchtower') score = Math.abs(dist(x, y, vx, vy) - (RING_R - 36)) * 2 + nearestTowerPenalty(g, x, y);
      if (type === 'brazier') score = Math.abs(dist(x, y, vx, vy) - (RING_R - 42)) + nearestOfType(g, 'brazier', x, y);
      if (score < bd) { bd = score; best = { x, y }; }
    }
  return best;
}

function nearestTowerPenalty(g: Game, x: number, y: number): number {
  let p = 0;
  for (const b of g.buildings) if (b.type === 'watchtower') p += Math.max(0, 280 - dist(x, y, b.x, b.y)) * 3;
  return p;
}
function nearestOfType(g: Game, t: BuildingType, x: number, y: number): number {
  let p = 0;
  for (const b of g.buildings) if (b.type === t) p += Math.max(0, 140 - dist(x, y, b.x, b.y)) * 3;
  return p;
}

/** 輪のうち、まだ何もない（あるいは柵のままの）区画を、脅威の方角から順に。 */
function nextRingIndex(g: Game, stone: boolean): number | null {
  const threats = g.world.sites.filter((s) => !s.purified).map((s) => Math.atan2(s.y - g.world.vy, s.x - g.world.vx));
  let best: number | null = null, bs = 1e9;
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const segs = g.buildings.filter((b) => b.ring === i);
    if (stone) {
      if (segs.some((b) => b.type === 'stonewall' || b.type === 'stonewall_gate')) continue;
    } else if (segs.length) continue;
    const a = ((i + 0.5) / RING_SEGMENTS) * Math.PI * 2;
    let s = 10;
    for (const t of threats) s = Math.min(s, Math.abs(angleDiff(a, t)));
    if (g.world.gates.some((gt) => gt.ring === i)) s -= 0.4;
    if (s < bs) { bs = s; best = i; }
  }
  return best;
}

/** 鍛冶場（あれば）。 */
function smithyOf(g: Game): Building | undefined {
  return g.buildings.find((b) => b.type === 'smithy');
}

/** 優先に選んだ時の費用。鍛冶場がすでにあれば増築の費用。 */
export function priorityCost(g: Game, type: BuildingType): Partial<Stock> {
  const sm = type === 'smithy' ? smithyOf(g) : undefined;
  if (sm && sm.progress >= 1) return SMITHY_UPGRADE[(sm.tier ?? 1) + 1] ?? {};
  return BUILD_DEFS[type].cost;
}

/** 優先に選んだ時の名前（鍛冶場は「二段目へ増築」など）。 */
export function priorityName(g: Game, type: BuildingType): string {
  const sm = type === 'smithy' ? smithyOf(g) : undefined;
  if (sm && sm.progress >= 1) return `鍛冶場の増築（${['', '', '二', '三'][Math.min(3, (sm.tier ?? 1) + 1)]}段目へ）`;
  return BUILD_DEFS[type].name;
}

function afford(g: Game, c: Partial<Stock>): boolean {
  return (Object.keys(c) as (keyof Stock)[]).every((k) => g.stock[k] >= (c[k] ?? 0));
}

export function canAfford(g: Game, type: BuildingType): boolean {
  return afford(g, priorityCost(g, type));
}

/** 優先の建物がいま建てられるか。建てられない理由を返す。 */
export function priorityBlocker(g: Game, type: BuildingType): string | null {
  if (type === 'stonewall') {
    if (!g.buildings.some((b) => b.type === 'storehouse' && b.progress >= 1)) return '倉庫が要る';
    if (!ringComplete(g)) return '柵の輪がまだ閉じていない';
    if (nextRingIndex(g, true) == null) return 'もう建て替える柵がない';
  }
  if (type === 'palisade' && nextRingIndex(g, false) == null) return '柵の輪はもう閉じている';
  if (type === 'smithy') {
    const sm = smithyOf(g);
    if (sm && (sm.progress < 1 || sm.upgrade)) return '普請の最中';
    if (sm && (sm.tier ?? 1) >= 3) return 'これ以上は大きくできない';
  }
  return null;
}

/** 浄化した場所に畑を置く場所を探す（柵の外）。 */
function findSiteSpot(g: Game, s: Site): { x: number; y: number } | null {
  const def = BUILD_DEFS.farm;
  for (let t = 0; t < 60; t++) {
    const a = (t * 2.399) % (Math.PI * 2), d = s.r * (0.2 + (t % 6) * 0.12);
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (Math.hypot(x - s.altarX, y - s.altarY) < 40) continue;
    if (overlapsAny(g, x, y, def.w, def.d + 12, 10)) continue;
    let blocked = false;
    for (let yy = y - def.d / 2; yy <= y + def.d / 2 && !blocked; yy += 6)
      for (let xx = x - def.w / 2; xx <= x + def.w / 2 && !blocked; xx += 6)
        if (g.world.baseNav[g.world.cellOf(xx, yy)] !== 0 || g.world.props.some((p) => p.r > 0 && Math.hypot(p.x - xx, p.y - yy) < p.r + 4)) blocked = true;
    if (!blocked) return { x, y };
  }
  return null;
}

/** 浄化した場所の畑を一つ計画する。 */
function planSiteFarm(g: Game): Building | null {
  for (const s of g.world.sites) {
    if (!s.purified) continue;
    const here = g.buildings.filter((b) => b.type === 'farm' && Math.hypot(b.x - s.x, b.y - s.y) < s.r + 40).length;
    if (here >= 2) continue;
    const spot = findSiteSpot(g, s);
    if (spot) return g.addBuilding('farm', spot.x, spot.y, 0, false);
  }
  return null;
}

/** 計画を一つ立てる（敷地に置く）。置けたら建物を返す。 */
export function plan(g: Game, type: BuildingType): Building | null {
  if (type === 'palisade' || type === 'stonewall') {
    const stone = type === 'stonewall';
    const i = nextRingIndex(g, stone);
    if (i == null) return null;
    const p = g.ringPos(i);
    const gate = g.world.gates.some((gt) => gt.ring === i);
    const t: BuildingType = stone ? (gate ? 'stonewall_gate' : 'stonewall') : gate ? 'palisade_gate' : 'palisade';
    return g.addBuilding(t, p.x, p.y, p.rot, false, i);
  }
  const spot = findSpot(g, type);
  if (!spot) return null;
  return g.addBuilding(type, spot.x, spot.y, 0, false);
}

function housingCapacity(g: Game): number {
  let cap = 0;
  for (const b of g.buildings) if (b.type === 'house' && b.progress >= 1) cap += BUILD_DEFS.house.capacity!;
  return cap;
}

/** 大工が次に手を付ける仕事を決める。修理 → 建設中 → 優先 → 自動。 */
export function chooseConstruction(g: Game): Building | null {
  // 壊れた・傷んだ建物の修理。
  const damaged = g.buildings
    .filter((b) => b.progress >= 1 && (b.broken || b.hp < b.maxHp * 0.75) && b.maxHp < 9000)
    .sort((a, b) => repairUrgency(b) - repairUrgency(a));
  if (damaged.length) return damaged[0];
  // すでに計画済みのもの（増築中の鍛冶場を含む）。資材が揃わず手付かずの計画は、優先を先にするため後回し。
  const started = g.buildings.find((b) => b.upgrade || (b.progress < 1 && (b.supplied || canAfford(g, b.type))));
  if (started) return started;
  const waiting = g.buildings.find((b) => b.progress < 1);
  if (g.night) return null;
  // 騎士の選んだ優先。
  if (g.priority && !priorityBlocker(g, g.priority) && canAfford(g, g.priority)) {
    const sm = g.priority === 'smithy' ? smithyOf(g) : undefined;
    if (sm) {
      sm.upgrade = { to: (sm.tier ?? 1) + 1, progress: 0, supplied: false };
      g.priority = null;
      return sm;
    }
    const b = plan(g, g.priority);
    if (b) {
      g.priority = null;
      return b;
    }
  }
  if (waiting) return waiting;
  // 自動で決める。
  const alive = g.living.length;
  const houses = housingCapacity(g);
  const farms = g.buildings.filter((b) => b.type === 'farm').length;
  const towers = g.buildings.filter((b) => b.type === 'watchtower').length;
  const braziers = g.buildings.filter((b) => b.type === 'brazier').length;
  const store = g.buildings.some((b) => b.type === 'storehouse');
  const wants: (BuildingType | 'sitefarm')[] = [];
  if (houses < alive) wants.push('house');
  if (nextRingIndex(g, false) != null) wants.push('palisade');
  if (farms < Math.ceil(alive / 3)) wants.push('farm');
  // 浄化した場所に畑を広げる（柵の外。夜に荒らされることがある）。
  if (g.world.sites.some((s) => s.purified) && g.stock.wood >= 14) wants.push('sitefarm');
  if (houses < alive + 2 && g.stock.food > alive * 3) wants.push('house');
  if (braziers < 2) wants.push('brazier');
  if (!store && alive >= 5) wants.push('storehouse');
  if (ringComplete(g) && towers < 2) wants.push('watchtower');
  if (houses < alive + 2) wants.push('house');
  if (braziers < 5 && ringComplete(g)) wants.push('brazier');
  if (store && ringComplete(g) && nextRingIndex(g, true) != null) wants.push('stonewall');
  if (ringComplete(g, true) && towers < 4) wants.push('watchtower');
  for (const t of wants) {
    if (t === 'sitefarm') {
      const b = planSiteFarm(g);
      if (b) return b;
      continue;
    }
    if (!canAfford(g, t)) continue;
    if (priorityBlocker(g, t)) continue;
    const b = plan(g, t);
    if (b) return b;
  }
  return null;
}

function repairUrgency(b: Building): number {
  let u = 1 - b.hp / b.maxHp;
  if (b.broken) u += 1;
  if (b.type === 'chapel') u += 1.5;
  if (isWall(b.type)) u += 0.5;
  return u;
}

/** 修理に要る木材。 */
export function repairCost(b: Building): number {
  const def = BUILD_DEFS[b.type];
  const full = (def.cost.wood ?? 0) + (def.cost.stone ?? 0);
  return Math.max(1, Math.ceil(full * (1 - b.hp / b.maxHp) * 0.5));
}

// ---- 毎 tick ----

export function update(g: Game, dt: number): void {
  const winter = seasonOf(g.clock.day) === 3;
  for (const b of g.buildings) {
    if (b.type === 'farm' && b.progress >= 1 && !winter && b.growth! < 1) {
      // 手入れされていなくても、ゆっくり育つ。
      b.growth = Math.min(1, b.growth! + dt / 1400);
    }
  }
}

export function onDawn(g: Game): void {
  const winter = seasonOf(g.clock.day) === 3;
  if (winter) {
    for (const b of g.buildings) if (b.type === 'farm' && b.growth! > 0 && b.growth! < 1) b.growth = Math.max(0, b.growth! - 0.15);
  }
}

/** 建物に損害を与える。壊れたら true。 */
export function damageBuilding(g: Game, b: Building, amt: number): boolean {
  if (b.broken || b.maxHp >= 9000 || b.progress < 1) return false;
  b.hp = Math.max(0, b.hp - amt);
  if (b.hp <= 0) {
    b.broken = true;
    g.navDirty = true;
    const name = BUILD_DEFS[b.type].name;
    g.addLog(`${name}が破られた！`, 'bad', b.type === 'chapel' || b.type === 'house');
    g.play(isWall(b.type) ? 'wall_hit' : 'door_break', b.x, b.y, 1.3);
    g.shake = Math.max(g.shake, 0.4);
    return true;
  }
  return false;
}

/** 立っている建物のうち、標的になりうるもの。 */
export function standingOccupied(g: Game): Building[] {
  return g.buildings.filter((b) => isStanding(b) && (b.occupants.length > 0 || b.type === 'chapel'));
}
