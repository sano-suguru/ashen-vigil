// 村：歩行格子の再構築、建設計画、畑の生育、村の段階。
import type { Game } from './game';
import type { Building, BuildingType } from './types';
import { BUILD_DEFS, isWall, isGate, isStanding } from './buildings';
import { CELL, GRID_W, GRID_H, RING_R, RING_SEGMENTS } from './constants';
import { N_BUILDING, N_WALL, N_GATE } from '../world/world';
import { dist, segDist, angleDiff } from '../core/math';
import { seasonOf } from './time';
import { SMITHY_UPGRADE } from './expedition';
import { chapelOf } from './settlement';
import { KIND_LAYOUT } from './character';
import { scorch } from './funeral';
import { altarUp } from './miasma';
import type { Stock, Site, Settlement } from './types';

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

export function ringComplete(g: Game, s: Settlement, stone = false): boolean {
  const bs = g.bOf(s);
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const seg = bs.find((b) => b.ring === i && b.progress >= 1 && (stone ? b.type === 'stonewall' || b.type === 'stonewall_gate' : true));
    if (!seg) return false;
  }
  return true;
}

export function stoneCount(g: Game, s: Settlement): number {
  return g.bOf(s).filter((b) => (b.type === 'stonewall' || b.type === 'stonewall_gate') && b.progress >= 1).length;
}

/** 集落の段階：野営地 → 柵の村 → 石の砦 → 城塞都市（設計書 §3）。 */
export function tier(g: Game, s: Settlement): Tier {
  if (s.fallen) return { index: -1, name: '廃村' };
  const bs = g.bOf(s);
  const houses = bs.filter((b) => b.type === 'house' && b.progress >= 1).length;
  const towers = bs.filter((b) => b.type === 'watchtower' && b.progress >= 1).length;
  const stone = stoneCount(g, s);
  if (stone >= RING_SEGMENTS && houses >= 8 && towers >= 3) return { index: 3, name: '城塞都市' };
  if (stone >= RING_SEGMENTS / 2 && towers >= 2) return { index: 2, name: '石の砦' };
  if (ringComplete(g, s)) return { index: 1, name: '柵の村' };
  return { index: 0, name: '野営地' };
}

// ---- 建設計画 ----

function overlapsAny(g: Game, s: Settlement, x: number, y: number, w: number, d: number, margin: number): boolean {
  for (const b of g.bOf(s)) {
    if (isWall(b.type)) continue;
    if (Math.abs(b.x - x) < (b.w + w) / 2 + margin && Math.abs(b.y - y) < (b.d + d) / 2 + margin) return true;
  }
  return false;
}

/** 門から聖堂への通り道を空けておく。 */
function onStreet(g: Game, s: Settlement, x: number, y: number, w: number, d: number): boolean {
  const ch = chapelOf(g, s);
  if (!ch) return false;
  const r = Math.max(w, d) / 2 + 10;
  for (const gate of s.gates) {
    if (segDist(x, y, gate.x, gate.y, ch.x, ch.y + ch.d / 2 + 8) < r) return true;
  }
  return false;
}

/** 新しい建物の置き場所を探す。聖堂に近い空き地から。 */
export function findSpot(g: Game, s: Settlement, type: BuildingType): { x: number; y: number } | null {
  const def = BUILD_DEFS[type];
  const { x: vx, y: vy } = s;
  const margin = type === 'brazier' ? 6 : 10;
  let best: { x: number; y: number } | null = null, bd = 1e9;
  for (let y = vy - RING_R; y <= vy + RING_R; y += 6)
    for (let x = vx - RING_R; x <= vx + RING_R; x += 6) {
      const reach = Math.hypot(Math.abs(x - vx) + def.w / 2, Math.abs(y - vy) + def.d / 2);
      if (reach > RING_R - 16) continue;
      if (overlapsAny(g, s, x, y, def.w, def.d + 12, margin)) continue;
      if (type !== 'brazier' && onStreet(g, s, x, y, def.w, def.d)) continue;
      if (blockedGround(g, x, y, def.w, def.d)) continue;
      // 種類ごとの好み。
      let score = dist(x, y, vx, vy);
      if (type === 'farm') score = Math.abs(dist(x, y, vx, vy) - RING_R * 0.62);
      if (type === 'watchtower') score = Math.abs(dist(x, y, vx, vy) - (RING_R - 36)) * 2 + nearestTowerPenalty(g, s, x, y);
      if (type === 'brazier') score = Math.abs(dist(x, y, vx, vy) - (RING_R - 42)) + nearestOfType(g, s, 'brazier', x, y);
      // 墓地は聖堂の裏手（北）に、灰の碑は墓地の脇に（設計書 §19）。
      // 墓地は聖堂の脇（東か西）に。聖堂の真裏だと屋根に隠れて見えない。
      if (type === 'graveplot') score = Math.min(dist(x, y, vx + 125, vy - 40), dist(x, y, vx - 125, vy - 40)) + nearestOfType(g, s, 'house', x, y) * 0.3;
      if (type === 'ashstele') {
        const gp = g.bOf(s).find((b) => b.type === 'graveplot');
        score = gp ? dist(x, y, gp.x + gp.w / 2 + 24, gp.y) : dist(x, y, vx + 70, vy - 100);
      }
      // 家の並べ方は集落の性格で変える（設計書 §17）。環状・一本道沿い・固まって。
      if (type === 'house' || type === 'storehouse' || type === 'smithy') {
        const lay = KIND_LAYOUT[s.kind];
        if (lay === 'ring') score = Math.abs(dist(x, y, vx, vy) - RING_R * 0.52) * 1.5 + Math.abs(y - vy) * 0.1;
        else if (lay === 'street') score = Math.abs(Math.abs(y - (vy + 22)) - 44) * 3 + Math.abs(x - vx) * 0.6;
        else score = dist(x, y, vx, vy - 10) * 1.2;
      }
      if (score < bd) { bd = score; best = { x, y }; }
    }
  return best;
}

/** 足場の下に水や物（木・岩・廃墟）があるか。 */
function blockedGround(g: Game, x: number, y: number, w: number, d: number): boolean {
  for (let yy = y - d / 2; yy <= y + d / 2; yy += 6)
    for (let xx = x - w / 2; xx <= x + w / 2; xx += 6)
      if (g.world.baseNav[g.world.cellOf(xx, yy)] !== 0) return true;
  return false;
}

function nearestTowerPenalty(g: Game, s: Settlement, x: number, y: number): number {
  let p = 0;
  for (const b of g.bOf(s)) if (b.type === 'watchtower') p += Math.max(0, 280 - dist(x, y, b.x, b.y)) * 3;
  return p;
}
function nearestOfType(g: Game, s: Settlement, t: BuildingType, x: number, y: number): number {
  let p = 0;
  for (const b of g.bOf(s)) if (b.type === t) p += Math.max(0, 140 - dist(x, y, b.x, b.y)) * 3;
  return p;
}

/** 輪のうち、まだ何もない（あるいは柵のままの）区画を、脅威の方角から順に。 */
function nextRingIndex(g: Game, st: Settlement, stone: boolean): number | null {
  const threats = g.world.sites.filter((s) => altarUp(g, s) && dist(s.x, s.y, st.x, st.y) < 1600).map((s) => Math.atan2(s.y - st.y, s.x - st.x));
  const own = g.bOf(st);
  let best: number | null = null, bs = 1e9;
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const segs = own.filter((b) => b.ring === i);
    if (stone) {
      if (segs.some((b) => b.type === 'stonewall' || b.type === 'stonewall_gate')) continue;
    } else if (segs.length) continue;
    const a = ((i + 0.5) / RING_SEGMENTS) * Math.PI * 2;
    let s = 10;
    for (const t of threats) s = Math.min(s, Math.abs(angleDiff(a, t)));
    if (st.gates.some((gt) => gt.ring === i)) s -= 0.4;
    if (s < bs) { bs = s; best = i; }
  }
  return best;
}

/** 鍛冶場（あれば）。 */
function smithyOf(g: Game, s: Settlement): Building | undefined {
  return g.bOf(s).find((b) => b.type === 'smithy');
}

/** 優先に選んだ時の費用。鍛冶場がすでにあれば増築の費用。 */
export function priorityCost(g: Game, s: Settlement, type: BuildingType): Partial<Stock> {
  const sm = type === 'smithy' ? smithyOf(g, s) : undefined;
  if (sm && sm.progress >= 1) return SMITHY_UPGRADE[(sm.tier ?? 1) + 1] ?? {};
  return BUILD_DEFS[type].cost;
}

/** 優先に選んだ時の名前（鍛冶場は「二段目へ増築」など）。 */
export function priorityName(g: Game, s: Settlement, type: BuildingType): string {
  const sm = type === 'smithy' ? smithyOf(g, s) : undefined;
  if (sm && sm.progress >= 1) return `鍛冶場の増築（${['', '', '二', '三'][Math.min(3, (sm.tier ?? 1) + 1)]}段目へ）`;
  if (type === 'graveplot') return '墓地を広げる';
  return BUILD_DEFS[type].name;
}

function afford(s: Settlement, c: Partial<Stock>): boolean {
  return (Object.keys(c) as (keyof Stock)[]).every((k) => s.stock[k] >= (c[k] ?? 0));
}

export function canAfford(g: Game, s: Settlement, type: BuildingType): boolean {
  return afford(s, priorityCost(g, s, type));
}

/** 優先の建物がいま建てられるか。建てられない理由を返す。 */
export function priorityBlocker(g: Game, s: Settlement, type: BuildingType): string | null {
  if (type === 'stonewall') {
    if (!g.bOf(s).some((b) => b.type === 'storehouse' && b.progress >= 1)) return '倉庫が要る';
    if (!ringComplete(g, s)) return '柵の輪がまだ閉じていない';
    if (nextRingIndex(g, s, true) == null) return 'もう建て替える柵がない';
  }
  if (type === 'palisade' && nextRingIndex(g, s, false) == null) return '柵の輪はもう閉じている';
  if (type === 'smithy') {
    const sm = smithyOf(g, s);
    if (sm && (sm.progress < 1 || sm.upgrade)) return '普請の最中';
    if (sm && (sm.tier ?? 1) >= 3) return 'これ以上は大きくできない';
  }
  return null;
}

/** 浄化した場所に畑を置く場所を探す（柵の外）。 */
function findSiteSpot(g: Game, st: Settlement, s: Site): { x: number; y: number } | null {
  const def = BUILD_DEFS.farm;
  // 畑は人の背丈に合わせて大きいので、廃墟の間に収まらなければ場所の縁の外まで探す。
  // 候補はどれも場所の中心から s.r * 1.4 以内なので、畑の範囲に届きうる物だけを先に選んでおく（世界中の物を毎回なめない）。
  const reach = s.r * 1.4 + 1;
  const near = g.world.props.filter((p) => p.r > 0
    && Math.abs(p.x - s.x) < reach + def.w / 2 + p.r + 4
    && Math.abs(p.y - s.y) < reach + def.d / 2 + p.r + 4);
  for (let t = 0; t < 60; t++) {
    const a = (t * 2.399) % (Math.PI * 2), d = s.r * (0.2 + (t % 7) * 0.2);
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (Math.hypot(x - s.altarX, y - s.altarY) < 40) continue;
    if (overlapsAny(g, st, x, y, def.w, def.d + 12, 10)) continue;
    if (g.buildings.some((b) => b.type === 'farm' && Math.abs(b.x - x) < def.w + 10 && Math.abs(b.y - y) < def.d + 20)) continue;
    let blocked = false;
    for (let yy = y - def.d / 2; yy <= y + def.d / 2 && !blocked; yy += 6)
      for (let xx = x - def.w / 2; xx <= x + def.w / 2 && !blocked; xx += 6)
        if (g.world.baseNav[g.world.cellOf(xx, yy)] !== 0 || near.some((p) => Math.hypot(p.x - xx, p.y - yy) < p.r + 4)) blocked = true;
    if (!blocked) return { x, y };
  }
  return null;
}

/** 浄化した場所の畑を一つ計画する。 */
function planSiteFarm(g: Game, st: Settlement): Building | null {
  for (const s of g.world.sites) {
    if (!s.purified || dist(s.x, s.y, st.x, st.y) > 1300) continue;
    // 人が住み直した廃村は、その集落の土地。
    if (g.settlements.some((o) => !o.fallen && o !== st && dist(o.x, o.y, s.x, s.y) < RING_R + s.r)) continue;
    if (dist(st.x, st.y, s.x, s.y) < RING_R + s.r) continue;
    const here = g.buildings.filter((b) => b.type === 'farm' && Math.hypot(b.x - s.x, b.y - s.y) < s.r * 1.4 + 40).length;
    if (here >= 2) continue;
    const spot = findSiteSpot(g, st, s);
    if (spot) return g.addBuilding(st, 'farm', spot.x, spot.y, 0, false);
  }
  return null;
}

/** 計画を一つ立てる（敷地に置く）。置けたら建物を返す。 */
export function plan(g: Game, s: Settlement, type: BuildingType): Building | null {
  if (type === 'palisade' || type === 'stonewall') {
    const stone = type === 'stonewall';
    const i = nextRingIndex(g, s, stone);
    if (i == null) return null;
    const p = g.ringPos(s, i);
    const gate = s.gates.some((gt) => gt.ring === i);
    const t: BuildingType = stone ? (gate ? 'stonewall_gate' : 'stonewall') : gate ? 'palisade_gate' : 'palisade';
    return g.addBuilding(s, t, p.x, p.y, p.rot, false, i);
  }
  const spot = findSpot(g, s, type);
  if (!spot) return null;
  return g.addBuilding(s, type, spot.x, spot.y, 0, false);
}

export function housingCapacity(g: Game, s: Settlement): number {
  let cap = 0;
  for (const b of g.bOf(s)) if (b.type === 'house' && b.progress >= 1) cap += BUILD_DEFS.house.capacity!;
  return cap;
}

/** 大工が次に手を付ける仕事を決める。修理 → 建設中 → 優先 → 自動。 */
export function chooseConstruction(g: Game, s: Settlement): Building | null {
  const own = g.bOf(s);
  // 壊れた・傷んだ建物の修理。
  const damaged = own
    .filter((b) => b.progress >= 1 && (b.broken || b.hp < b.maxHp * 0.75) && b.maxHp < 9000)
    .sort((a, b) => repairUrgency(b) - repairUrgency(a));
  if (damaged.length) return damaged[0];
  // すでに計画済みのもの（増築中の鍛冶場を含む）。資材が揃わず手付かずの計画は、優先を先にするため後回し。
  const started = own.find((b) => b.upgrade || (b.progress < 1 && (b.supplied || canAfford(g, s, b.type))));
  if (started) return started;
  const waiting = own.find((b) => b.progress < 1);
  if (g.night) return null;
  // 騎士の選んだ優先。
  if (s.priority && !priorityBlocker(g, s, s.priority) && canAfford(g, s, s.priority)) {
    const sm = s.priority === 'smithy' ? smithyOf(g, s) : undefined;
    if (sm) {
      sm.upgrade = { to: (sm.tier ?? 1) + 1, progress: 0, supplied: false };
      s.priority = null;
      return sm;
    }
    const b = plan(g, s, s.priority);
    if (b) {
      s.priority = null;
      return b;
    }
  }
  if (waiting) return waiting;
  // 自動で決める。
  const alive = g.rOf(s).length;
  const houses = housingCapacity(g, s);
  const farms = own.filter((b) => b.type === 'farm').length;
  const towers = own.filter((b) => b.type === 'watchtower').length;
  const braziers = own.filter((b) => b.type === 'brazier').length;
  const store = own.some((b) => b.type === 'storehouse');
  const ring = ringComplete(g, s);
  const wants: (BuildingType | 'sitefarm')[] = [];
  if (houses < alive) wants.push('house');
  if (nextRingIndex(g, s, false) != null) wants.push('palisade');
  if (farms < Math.ceil(alive / 3)) wants.push('farm');
  // 浄化した場所に畑を広げる（柵の外。夜に荒らされることがある）。
  if (g.world.sites.some((o) => o.purified) && s.stock.wood >= 14) wants.push('sitefarm');
  if (houses < alive + 2 && s.stock.food > alive * 3) wants.push('house');
  if (braziers < 2) wants.push('brazier');
  if (!store && alive >= 5) wants.push('storehouse');
  // 鉄掘りの野営地は鍛冶場を早く建てる。石造りの砦村は石壁を急ぐ。
  if (s.kind === 'ironcamp' && alive >= 4 && !smithyOf(g, s)) wants.push('smithy');
  if (s.kind === 'stonefort' && ring && nextRingIndex(g, s, true) != null) wants.push('stonewall');
  if (ring && towers < 2) wants.push('watchtower');
  if (houses < alive + 2) wants.push('house');
  if (braziers < 5 && ring) wants.push('brazier');
  if (store && ring && nextRingIndex(g, s, true) != null) wants.push('stonewall');
  if (ringComplete(g, s, true) && towers < 4) wants.push('watchtower');
  // 墓地が埋まりかけたら広げる（設計書 §19）。
  const plots = own.filter((b) => b.type === 'graveplot');
  const graves = plots.reduce((n, b) => n + (b.graves?.length ?? 0), 0);
  if (plots.length && graves >= plots.length * 6 - 1 && plots.length < 4) wants.splice(Math.min(2, wants.length), 0, 'graveplot');
  const day = g.clock.day;
  for (const t of wants) {
    // 置き場所が見つからなかった物は、その日はもう探さない（重さ対策。§26 で一生が長くなったため）。
    const key = `${s.id}:${t}:${g.world.navVersion}`;
    if (g.planFail.get(key) === day) continue;
    if (t === 'sitefarm') {
      const b = planSiteFarm(g, s);
      if (b) return b;
      g.planFail.set(key, day);
      continue;
    }
    if (!canAfford(g, s, t)) continue;
    if (priorityBlocker(g, s, t)) continue;
    const b = plan(g, s, t);
    if (b) return b;
    g.planFail.set(key, day);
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
    if (b.type === 'farm' && b.progress >= 1 && !b.broken && !winter && b.growth! < 1 && !g.world.blightAt(b.x, b.y)) {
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
    const s = g.settlement(b.sid);
    g.report(s, `${s && s.id !== g.boundSid ? s.name + 'の' : ''}${name}が破られた！`, 'bad', b.type === 'chapel' || b.type === 'house');
    g.play(isWall(b.type) ? 'wall_hit' : 'door_break', b.x, b.y, 1.3);
    // 壊れた家のまわりに焦げ跡が残る（日がたつと草が戻る。設計書 §19）。
    if (!isWall(b.type)) scorch(g, b.x, b.y, Math.max(b.w, b.d) / 2 + 10);
    g.shake = Math.max(g.shake, 0.4);
    return true;
  }
  return false;
}

/** 立っている建物のうち、標的になりうるもの。 */
export function standingOccupied(g: Game, s: Settlement): Building[] {
  return g.bOf(s).filter((b) => isStanding(b) && (b.occupants.length > 0 || b.type === 'chapel'));
}
