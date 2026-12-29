// 本拠地：置く・壊れる・直す・罠と弩の働き。
import type { Game } from './game';
import type { Hit, Foe, BuildKind, Mat, Mats, Structure } from './types';
import { pressed } from './hordes';
import { BUILDS, BOLT_ARC, BOLT_REACH, MAX_BUILD_LEVEL, upgradeCost, fitted } from './builds';
import { boltLane } from './shot-path';
import { footprint, eachFootCell, roundOf, WALK_THROUGH } from './footprint';
import { circle, strike, hitFoe } from './combat';
import { jammed } from './siege';
import { aid, spend, station } from './kindling';
import { foeHp, foeDmg } from './scale';
import { CELL, GRID_W, GRID_H } from './constants';
import { FREE, WALLED, GATED, SOLID } from '../world/zone';
import { FOES } from './foes';
import { hypot } from '../core/math';

/** 置ける範囲（聖堂の灯からの距離）。大群の来る道の端までは届かない。 */
export const BUILD_REACH = 620;
export const structMax = (g: Game, kind: BuildKind, level: number): number => BUILDS[kind].hp * foeDmg(Math.max(2, g.level)) * (1 + (level - 1) * 0.45);
/**
 * 罠と弩の一打の強さ。主人公の段階とともに伸びるが、敵の体力よりは伸びが遅い（後半は、罠を鍛えて追い付く）。
 * 揃えて並べただけで主人公が見ているだけの夜は、どの大群も越せない強さに留める（tests/rules/horde.test.ts）。
 */
export const trapPower = (g: Game, level: number): number => (36 / (20 + g.level)) * foeHp(Math.max(2, g.level)) * (1 + (level - 1) * 0.3) * (1 + g.stats.ally / 250);

function cells(kind: BuildKind, x: number, y: number, rot: number, f: (k: number) => void): void {
  const d = BUILDS[kind], fp = footprint(`${d.model}:${d.variant}`);
  if (kind === 'spikes') return;
  if (fp) { eachFootCell(fp, x, y, rot, f); return; }
  // 弩や灯のような小さな物は、焼いた足あとを持たず、軸のまわりの円だけを占める（区画の小物と同じ決まり）。
  const r = roundOf({ kind: d.model, variant: d.variant }) ?? 5;
  for (let gy = Math.floor((y - r) / CELL); gy <= Math.floor((y + r) / CELL); gy++) for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) if (hypot((gx + 0.5) * CELL - x, (gy + 0.5) * CELL - y) <= r + CELL * 0.4 && gx >= 0 && gy >= 0 && gx < GRID_W && gy < GRID_H) f(gx + gy * GRID_W);
}
export function paintStruct(g: Game, b: Structure, on: boolean): void {
  const z = g.homeZone, w = BUILDS[b.kind].walls, to = w === 'gate' ? GATED : w === 'wall' ? WALLED : SOLID;
  if (!z || WALK_THROUGH.has(BUILDS[b.kind].model)) return; // 杭と油火は、踏み越えて歩ける
  cells(b.kind, b.x, b.y, b.rot, (k) => { if (on) { if (z.nav[k] === FREE) z.nav[k] = to; } else if (z.nav[k] === to) z.nav[k] = FREE; });
  // 重なっていた隣の壁の分まで空けてしまうので、残った物を塗り直す。
  if (!on) for (const q of g.structs) if (q !== b && q.hp > 0 && Math.hypot(q.x - b.x, q.y - b.y) < 160) paintStruct(g, q, true);
  z.navStamp++;
}

export function afford(m: Mats, cost: Partial<Mats>): boolean { return Object.entries(cost).every(([k, n]) => m[k as Mat] >= (n as number)); }
export function pay(m: Mats, cost: Partial<Mats>): void { for (const [k, n] of Object.entries(cost)) m[k as Mat] -= n as number; }

/** 足元の様子によらない、置けない理由（なければ ''）。 */
function notReady(g: Game, kind: BuildKind, x: number, y: number, moving?: Structure): string {
  const z = g.homeZone, d = BUILDS[kind];
  if (!z || g.zone !== z) return '本拠地でだけ置ける';
  if (pressed(g)) return '大群の間は置けない';
  const lamp = z.mark('lamp');
  if (hypot(x - lamp.x, y - lamp.y) > BUILD_REACH) return '灯から遠すぎる';
  if (moving) return moving.kind === kind && g.structs.includes(moving) && moving.hp > 0 ? '' : '移す前に直す';
  if (d.limit && g.structs.filter((b) => b.kind === kind).length >= d.limit) return `${d.name}は ${d.limit} までしか置けない`;
  if (!afford(g.store, d.cost)) return '素材が足りない';
  return '';
}
const touches = (kind: BuildKind, x: number, y: number, b: Structure): boolean => { const d = BUILDS[kind]; return hypot(b.x - x, b.y - y) < (d.walls && BUILDS[b.kind].walls ? 20 : (b.r + d.r) * 0.72); };
/** 置けないのが、建っている物に重なるためか。素材が足りない時などは false で、理由を見せる。壁は隣へ吸い付くので、指している物とは別の壁に重なることもある。 */
export function onTop(g: Game, kind: BuildKind, x: number, y: number): boolean { return g.structs.some((b) => touches(kind, x, y, b)) && !notReady(g, kind, x, y); }

/** 置けない理由（置けるなら ''）。画面の表示も同じ関数で決める。 */
export function cannotBuild(g: Game, kind: BuildKind, x: number, y: number, rot: number, moving?: Structure): string {
  const d = BUILDS[kind], wait = notReady(g, kind, x, y, moving), z = g.homeZone; if (wait || !z) return wait;
  let bad = 0, n = 0;
  const h = g.hero;
  // 置き直しの予告中は今の足跡だけを除いて判定する。地図を書き換えると毎フレーム経路が無効になる。
  const own = moving && !WALK_THROUGH.has(d.model) ? new Set<number>() : null;
  if (own && moving) cells(kind, moving.x, moving.y, moving.rot, k => own.add(k));
  cells(kind, x, y, rot, (k) => { n++; if (!own?.has(k) && z.nav[k] !== FREE && !(d.walls && (z.nav[k] === WALLED || z.nav[k] === GATED))) bad++; });
  if (kind === 'spikes') { if (!z.fits(x, y, 14)) return 'ここには置けない'; } else if (!n || bad > (d.walls ? n * 0.25 : 0)) return 'ここには置けない';
  if (hypot(h.x - x, h.y - y) < d.r * 0.6 + 5 && !d.walls) return '自分が立っている';
  if (g.structs.some((b) => b !== moving && touches(kind, x, y, b))) return 'ほかの物に近すぎる';
  for (const s of z.spots) if (hypot(s.x - x, s.y - y) < 26 + d.r * 0.5) return '人の通る所は塞げない';
  const gate = z.mark('in');
  if (hypot(gate.x - x, gate.y - y) < 60) return '門の前は塞げない';
  return '';
}

export function build(g: Game, kind: BuildKind, x: number, y: number, rot: number): Structure | null {
  if (cannotBuild(g, kind, x, y, rot)) return null;
  pay(g.store, BUILDS[kind].cost);
  const b = addStruct(g, kind, x, y, rot, 1);
  g.fx({ k: 'build', x, y });
  g.flags[`built:${kind}`] = 1;
  if (kind === 'herbs') g.refresh();
  return b;
}
export function addStruct(g: Game, kind: BuildKind, x: number, y: number, rot: number, level: number, hpK = 1): Structure {
  const max = structMax(g, kind, level), b: Structure = { id: g.nextId(), kind, x, y, r: BUILDS[kind].r, rot, hp: max * hpK, max, cd: g.rng.range(0, 1), hitT: 0, level };
  g.structs.push(b);
  if (b.hp > 0) paintStruct(g, b, true);
  stepAside(g);
  return b;
}

export function moveStructure(g: Game, b: Structure, x: number, y: number, rot: number): boolean {
  if (cannotBuild(g, b.kind, x, y, rot, b)) return false;
  paintStruct(g, b, false);
  b.x = x; b.y = y; b.rot = rot;
  delete b.heading; delete b.aim;
  paintStruct(g, b, true);
  stepAside(g);
  g.fx({ k: 'build', x, y });
  return true;
}

function stepAside(g: Game) {
  // 立っている所に壁を置いた時は、主人公を外へ出す。
  if (g.zone === g.homeZone) { const h = g.hero; if (!g.zone.passes(h.x, h.y, 4)) { const p = g.zone.near(h.x, h.y, 5); g.placeHero(p); } }
}
/** 片付ける。素材は 8 割戻る。 */
export function scrap(g: Game, b: Structure): void {
  if (pressed(g) || !g.structs.includes(b)) return;
  if (b.hp > 0) paintStruct(g, b, false);
  g.structs.splice(g.structs.indexOf(b), 1);
  for (const [k, n] of Object.entries(BUILDS[b.kind].cost)) g.store[k as Mat] += Math.floor((n as number) * 0.8 * Math.max(0.3, b.hp / b.max));
  if (b.kind === 'herbs') g.refresh();
  g.fx({ k: 'scrap', x: b.x, y: b.y });
}
export function upgrade(g: Game, b: Structure): boolean {
  const cost = upgradeCost(b.kind, b.level);
  if (pressed(g) || !g.structs.includes(b) || b.hp <= 0 || b.level >= MAX_BUILD_LEVEL || !afford(g.store, cost)) return false;
  pay(g.store, cost); b.level++;
  const k = b.hp / b.max; b.max = structMax(g, b.kind, b.level); b.hp = b.max * k;
  if (b.kind === 'herbs') g.refresh();
  g.fx({ k: 'build', x: b.x, y: b.y });
  return true;
}
// 一基ずつ直すので端数はその都度切り上げる。総額の表示も同じ単位で計算する。
function mend(b: Structure): Partial<Mats> {
  const cost: Partial<Mats> = {}, lost = 1 - b.hp / b.max;
  for (const [k, c] of Object.entries(BUILDS[b.kind].cost)) cost[k as Mat] = Math.ceil(c * 0.5 * lost);
  return cost;
}
export function repairCost(g: Game): Partial<Mats> {
  const out: Partial<Mats> = {};
  for (const b of g.structs) {
    if (b.hp >= b.max * 0.98) continue;
    for (const [k, n] of Object.entries(mend(b))) out[k as Mat] = (out[k as Mat] ?? 0) + n;
  }
  return out;
}
/** 直せる物から直す（素材が足りなければ、足りる所まで）。 */
export function repairAll(g: Game): number {
  if (pressed(g)) return 0;
  let n = 0;
  const order = [...g.structs].filter((b) => b.hp < b.max * 0.98).sort((a, b) => a.hp / a.max - b.hp / b.max);
  for (const b of order) {
    const cost = mend(b);
    if (!afford(g.store, cost)) continue;
    pay(g.store, cost);
    const dead = b.hp <= 0; b.hp = b.max; if (dead) paintStruct(g, b, true); n++;
  }
  if (n) {
    stepAside(g);
    if (order.some(b => b.kind === 'herbs')) g.refresh();
    g.fx({ k: 'build', x: g.hero.x, y: g.hero.y });
  }
  if (n < order.length) g.note(`資材が足りない。${order.length} 基のうち ${n} 基を修理。`, 'warn');
  return n;
}
/** 段階が上がったら、置いた物の丈夫さも合わせる。 */
export function rescale(g: Game): void { for (const b of g.structs) { const k = b.hp / b.max; b.max = structMax(g, b.kind, b.level); b.hp = b.max * k; } }

const awake = (f: Foe) => f.hp > 0 && !f.hidden && f.state !== 'sleep' && f.state !== 'rise';
const airborne = (f: Foe) => f.z > 12 || FOES[f.kind].sound === 'ghost';
const inside = (b: Structure, f: Foe, r: number) => hypot(f.x - b.x, f.y - b.y) <= r + f.r;
const fixture = (b: Structure, hit: Hit): Hit => ({ ...hit, facility: b.kind, station: station(b), hazard: true, far: true });

function spikes(g: Game, b: Structure) {
  // 鼠を打ち飛ばすと、次の索敵までに幅いっぱいを抜けてしまう。
  // 作動待ちの杭だけは、移動直後に踏んでいる足を毎回拾う。
  const near = g.foesNear(b.x, b.y, 24);
  if (!near.length) { b.cd = 0; return; }
  const net = fitted(g, 'spikes');
  // 跳んだ足に杭は届かない。網があれば低い跳躍を掛け止め、飛び上がり切った獣は通す。
  const list = near.filter(f => awake(f) && !airborne(f) && (net || f.z <= 4) && !(f.cds.puncture > 0));
  if (!list.length) { b.cd = 0; return; }
  if (!spend(g, b)) return;
  const base = trapPower(g, b.level);
  for (const f of list) {
    // 投げ込むと深く刺さる。鎖の端で跳ねても連続では刺さらない。
    const driven = f.cds.driven > 0;
    if (driven && f.horde) aid(g, station(b));
    const catchable = net && !(f.cds.untied > 0) && f.rank < 3 && f.r <= 14;
    f.cds.driven = 0; f.cds.puncture = 0.8;
    if (catchable) {
      b.echo = 0.25; f.cds.untied = 4.7; f.vx = f.vy = 0;
      g.fx({ k: 'ensnare', x: f.x, y: f.y, r: 18, id: f.id });
    }
    hitFoe(g, f, fixture(b, { dmg: base * (driven ? 1.83 : 0.49), type: 'pierce', slow: 0.8, poise: driven ? 36 : 4,
      root: catchable ? (driven ? 2.25 : 1.25) : 0 }), b.x, b.y);
  }
  b.cd = 0.54;
  b.hp -= b.max * 0.004 * list.length;
  if (b.hp <= 0) { b.hp = 0; g.structFell(b); }
}

function oil(g: Game, b: Structure) {
  const list = g.foesNear(b.x, b.y, 135).filter(f => awake(f) && inside(b, f, 121) && !airborne(f) && FOES[f.kind].sound !== 'ghost');
  if (!list.length) return;
  // 油は最初に着火した所を優先。耐火煉瓦の炉では、火を入れた地点まで油が筋を引く。
  let target = list[0], score = -1e9;
  for (const f of list) {
    const v = (f.cds.flare > 0 ? 200 : 0) + (f.root > 0 || f.slow > 0 ? 55 : 0) - hypot(f.x - b.x, f.y - b.y);
    if (v > score) { target = f; score = v; }
  }
  if (!spend(g, b)) return;
  const { x, y } = target, heat = target.cds.flare > 0, power = trapPower(g, b.level);
  b.cd = 3.58;
  const flame = fixture(b, { dmg: power * 0.31, type: 'fire', solid: true, ground: true });
  g.lob(b.x, b.y, x, y, 'firepot', () => {
    strike(g, circle(x, y, 46), fixture(b, { dmg: power * 1.05, type: 'fire', solid: true, ground: true, push: 42, poise: 13 }), { los: false });
    g.patch('fire', x, y, 38, 3, flame, 0.5);
    g.fx({ k: 'blast', x, y, r: 46, type: 'fire' });
  });
  if (heat && fitted(g, 'firepot')) {
    if (target.horde) aid(g, station(b));
    const n = Math.max(1, Math.ceil(hypot(b.x - x, b.y - y) / 35));
    for (let j = 0; j < n; j++) {
      const u = j / n;
      g.patch('fire', b.x + (x - b.x) * u, b.y + (y - b.y) * u, 23, 2.24, flame, 0.48);
    }
  }
}

function sight(g: Game, b: Structure, high: boolean) {
  const range = high ? 289 : BOLT_REACH;
  const x0 = Math.cos(b.rot), y0 = Math.sin(b.rot);
  const list = g.foesNear(b.x, b.y, range).filter(f => {
    if (!awake(f) || !inside(b, f, range)) return false;
    if (high) return true;
    if (airborne(f)) return false;
    const x = f.x - b.x, y = f.y - b.y, d = hypot(x, y);
    return x0 * x + y0 * y >= d * Math.cos(BOLT_ARC) && boltLane(g, b, Math.atan2(y, x), d) >= d;
  });
  let best: Foe | undefined, score = -1e9;
  for (const f of list) {
    const x = f.x - b.x, y = f.y - b.y, r = hypot(x, y) || 1;
    let v = -r / 227 - (f.cds.inSight > 0 ? 1.9 : 0);
    if (high) {
      // 弓は先に駆け込む敵と鳥。鈍った相手は他の射手に任せる。
      v += (airborne(f) ? 4 : 0) + f.speed / 42 - (f.slow > 0 ? 1.8 : 0);
    } else {
      // 太矢は盾と列。実際にその射線で当たる相手を三体まで数える。
      v += (f.r > 18 ? 3.8 : 0) + (f.guard > 0 ? 2.4 : 0) + (f.rank === 3 ? 2 : f.rank * 0.44);
      if (f.cds.spotted > 0 && fitted(g, 'ballista')) v += 3.1;
      if (v + 3 * 1.32 <= score) continue;
      let n = 0;
      for (const q of list) {
        if (q === f) continue;
        const u = q.x - b.x, w = q.y - b.y;
        if (x * u + y * w <= 0 || Math.abs(x * w - y * u) > (8 + q.r) * r) continue;
        v += 1.32;
        if (++n >= 3) break;
      }
    }
    if (v > score) { score = v; best = f; }
  }
  if (!best) return;
  const d = Math.atan2(best.y - b.y, best.x - b.x);
  b.aim = { id: best.id, dir: d, t: high ? 0.22 : 0.49 };
  best.cds.inSight = high ? 0.37 : 0.86;
  b.cd = 0;
}

function shoot(g: Game, b: Structure, dt: number, high: boolean) {
  if (!b.aim) { sight(g, b, high); return; }
  const a = b.aim;
  const target = g.foeById(a.id);
  const f = target && awake(target) ? target : undefined;
  if (f && (high || a.t > 0.21)) {
    const d = Math.atan2(f.y - b.y, f.x - b.x);
    if (high || Math.cos(d - b.rot) >= Math.cos(BOLT_ARC)) a.dir = d;
  }
  b.heading = a.dir;
  if ((a.t -= dt) > 0) { b.cd = 0; return; }
  delete b.aim;
  if (high && !f || !spend(g, b)) return;
  b.cd = high ? 0.99 : 1.96;
  const speed = high ? 519 : 683, power = trapPower(g, b.level);
  const braced = !high && fitted(g, 'ballista') && !!f && f.cds.spotted > 0;
  const hit = high ? fixture(b, { dmg: power * 0.71, type: 'pierce', slow: 1.2, poise: 8, mark: 2.4 }) :
    fixture(b, { dmg: power * 2.08, type: 'pierce', push: braced ? 338 : 155, poise: braced ? 82 : 49, bypass: true, stop: 3, pin: braced, ground: true, solid: true });
  g.shoot({ team: 'hero', x: b.x, y: b.y, z: high ? 91 : 13, vx: Math.cos(a.dir) * speed, vy: Math.sin(a.dir) * speed,
    r: high ? 5 : 8, hit, life: high ? 0.64 : 0.55, pierce: high ? 0 : 3, chain: 0, ret: false, look: high ? 'arrow' : 'greatarrow', home: high ? 3.9 : 0, ...(high ? { quarry: a.id } : {}), through: true });
  g.fx({ k: high ? 'watchshot' : 'ballista', x: b.x, y: b.y, a: a.dir });
}

function consecrate(g: Game, b: Structure) {
  b.cd = 0.73;
  let burn: boolean | undefined;
  for (const f of g.foesNear(b.x, b.y, 130)) if (awake(f) && inside(b, f, 130)) {
    f.slow = Math.max(f.slow, 0.9);
    if (FOES[f.kind].sound !== 'ghost') continue;
    burn ??= spend(g, b);
    if (burn) hitFoe(g, f, fixture(b, { dmg: trapPower(g, b.level) * 0.94, type: 'holy', poise: 8 }), b.x, b.y);
  }
}

/** 聖灯に吊った弔鐘。ひと跳びで複数の灯を鳴らせない。 */
export function ringShelter(g: Game) {
  const h = g.hero;
  if (!g.horde || !fitted(g, 'holylamp') || h.cds.purged > 0) return;
  const lamp = g.structsNear(h.x, h.y, 126).filter(b => b.kind === 'holylamp' && b.hp > 0 && !jammed(g, b) && !(b.echo && b.echo > 0) && hypot(b.x - h.x, b.y - h.y) <= 123)
    .sort((a, b) => hypot(a.x - h.x, a.y - h.y) - hypot(b.x - h.x, b.y - h.y))[0];
  if (!lamp) return;
  const inReach = g.foesNear(lamp.x, lamp.y, 149).filter(q => awake(q) && inside(lamp, q, 149) && (q.rank < 2 || q.r <= 14));
  const caught = g.shots.filter(s => s.team === 'foe' && hypot(lamp.x - s.x, lamp.y - s.y) <= 149);
  if (!inReach.length && !caught.length) return;
  h.cds.purged = 1.92; lamp.echo = 4.5;
  if (caught.length) {
    aid(g, station(lamp), caught.length);
    const clear = new Set(caught);
    g.shots = g.shots.filter(s => !clear.has(s));
    for (const s of caught.slice(0, 9)) g.fx({ k: 'shothit', x: s.x, y: s.y, z: s.z, n: 1 });
  }
  for (const q of inReach) q.mark = Math.max(q.mark, 4);
  g.fx({ k: 'sanctuary', x: lamp.x, y: lamp.y, r: 149, type: 'holy' });
}

export function updateBase(g: Game, dt: number): void {
  const h = g.hero;
  for (const b of g.structs) {
    if (b.hitT > 0) b.hitT -= dt;
    if (b.hp <= 0) continue;
    if (!g.foes.length && b.kind === 'ballista') { delete b.aim; delete b.heading; }
    if (b.aim && !g.foes.length) delete b.aim;
    if (b.echo && b.echo > 0) b.echo -= dt;
    if ((b.cd -= dt) > 0 || jammed(g, b)) continue;
    if (!g.foes.length && b.kind === 'spikes') { b.cd = 0; continue; }
    b.cd = 0.24;
    switch (b.kind) {
      case 'spikes': spikes(g, b); break;
      case 'firepot': oil(g, b); break;
      case 'tower': case 'ballista': shoot(g, b, dt, b.kind === 'tower'); break;
      case 'holylamp': consecrate(g, b); break;
      case 'brazier': if (hypot(h.x - b.x, h.y - b.y) < 130 && h.dead <= 0) h.spirit = Math.min(g.stats.spirit, h.spirit + 0.8); break;
      default: b.cd = 1;
    }
  }
}
