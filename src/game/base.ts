// 本拠地：置く・壊れる・直す・罠と弩の働き。
import type { Game } from './game';
import type { BuildKind, Mat, Mats, Structure } from './types';
import { pressed } from './hordes';
import { BUILDS, MAX_BUILD_LEVEL, upgradeCost } from './builds';
import { footprint, eachFootCell, roundOf, WALK_THROUGH } from './footprint';
import { circle, strike, hitFoe } from './combat';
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
function notReady(g: Game, kind: BuildKind, x: number, y: number): string {
  const z = g.homeZone, d = BUILDS[kind];
  if (!z || g.zone !== z) return '本拠地でだけ置ける';
  if (pressed(g)) return '大群の間は置けない';
  const lamp = z.mark('lamp');
  if (hypot(x - lamp.x, y - lamp.y) > BUILD_REACH) return '灯から遠すぎる';
  if (d.limit && g.structs.filter((b) => b.kind === kind).length >= d.limit) return `${d.name}は ${d.limit} までしか置けない`;
  if (!afford(g.store, d.cost)) return '素材が足りない';
  return '';
}
const touches = (kind: BuildKind, x: number, y: number, b: Structure): boolean => { const d = BUILDS[kind]; return hypot(b.x - x, b.y - y) < (d.walls && BUILDS[b.kind].walls ? 20 : (b.r + d.r) * 0.72); };
/** 置けないのが、建っている物に重なるためか。素材が足りない時などは false で、理由を見せる。壁は隣へ吸い付くので、指している物とは別の壁に重なることもある。 */
export function onTop(g: Game, kind: BuildKind, x: number, y: number): boolean { return g.structs.some((b) => touches(kind, x, y, b)) && !notReady(g, kind, x, y); }

/** 置けない理由（置けるなら ''）。画面の表示も同じ関数で決める。 */
export function cannotBuild(g: Game, kind: BuildKind, x: number, y: number, rot: number): string {
  const d = BUILDS[kind], wait = notReady(g, kind, x, y), z = g.homeZone; if (wait || !z) return wait;
  let bad = 0, n = 0;
  const h = g.hero;
  cells(kind, x, y, rot, (k) => { n++; if (z.nav[k] !== FREE && !(d.walls && (z.nav[k] === WALLED || z.nav[k] === GATED))) bad++; });
  if (kind === 'spikes') { if (!z.fits(x, y, 14)) return 'ここには置けない'; } else if (!n || bad > (d.walls ? n * 0.25 : 0)) return 'ここには置けない';
  if (hypot(h.x - x, h.y - y) < d.r * 0.6 + 5 && !d.walls) return '自分が立っている';
  if (g.structs.some((b) => touches(kind, x, y, b))) return 'ほかの物に近すぎる';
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
  // 立っている所に壁を置いた時は、主人公を外へ出す。
  if (g.zone === g.homeZone) { const h = g.hero; if (!g.zone.passes(h.x, h.y, 4)) { const p = g.zone.near(h.x, h.y, 5); h.x = p.x; h.y = p.y; } }
  return b;
}
/** 片付ける。素材は 8 割戻る。 */
export function scrap(g: Game, b: Structure): void {
  if (pressed(g)) return;
  if (b.hp > 0) paintStruct(g, b, false);
  g.structs.splice(g.structs.indexOf(b), 1);
  for (const [k, n] of Object.entries(BUILDS[b.kind].cost)) g.store[k as Mat] += Math.floor((n as number) * 0.8 * Math.max(0.3, b.hp / b.max));
  if (b.kind === 'herbs') g.refresh();
  g.fx({ k: 'scrap', x: b.x, y: b.y });
}
export function upgrade(g: Game, b: Structure): boolean {
  const cost = upgradeCost(b.kind, b.level);
  if (b.level >= MAX_BUILD_LEVEL || !afford(g.store, cost)) return false;
  pay(g.store, cost); b.level++;
  const k = b.hp / b.max; b.max = structMax(g, b.kind, b.level); b.hp = b.max * k;
  if (b.kind === 'herbs') g.refresh();
  g.fx({ k: 'build', x: b.x, y: b.y });
  return true;
}
/** 全部直す代金。壊れきった物は置く時の半分、傷んだ物は傷みに応じて。 */
export function repairCost(g: Game): Partial<Mats> {
  const out: Partial<Mats> = {};
  for (const b of g.structs) { const lost = 1 - b.hp / b.max; if (lost < 0.02) continue; for (const [k, n] of Object.entries(BUILDS[b.kind].cost)) out[k as Mat] = (out[k as Mat] ?? 0) + (n as number) * 0.5 * lost; }
  for (const k in out) out[k as Mat] = Math.ceil(out[k as Mat]!);
  return out;
}
/** 直せる物から直す（素材が足りなければ、足りる所まで）。 */
export function repairAll(g: Game): number {
  if (pressed(g)) return 0;
  let n = 0;
  const order = [...g.structs].filter((b) => b.hp < b.max * 0.98).sort((a, b) => a.hp / a.max - b.hp / b.max);
  for (const b of order) {
    const cost: Partial<Mats> = {}, lost = 1 - b.hp / b.max;
    for (const [k, c] of Object.entries(BUILDS[b.kind].cost)) cost[k as Mat] = Math.ceil((c as number) * 0.5 * lost);
    if (!afford(g.store, cost)) continue;
    pay(g.store, cost);
    const dead = b.hp <= 0; b.hp = b.max; if (dead) paintStruct(g, b, true); n++;
  }
  if (n) g.fx({ k: 'build', x: g.hero.x, y: g.hero.y });
  return n;
}
/** 段階が上がったら、置いた物の丈夫さも合わせる。 */
export function rescale(g: Game): void { for (const b of g.structs) { const k = b.hp / b.max; b.max = structMax(g, b.kind, b.level); b.hp = b.max * k; } }

export function updateBase(g: Game, dt: number): void {
  const h = g.hero;
  for (const b of g.structs) {
    if (b.hitT > 0) b.hitT -= dt;
    if (b.hp <= 0) continue;
    if ((b.cd -= dt) > 0) continue;
    b.cd = 0.25;
    switch (b.kind) {
      case 'spikes': {
        const got = strike(g, circle(b.x, b.y, 24), { dmg: trapPower(g, b.level) * 0.5, type: 'pierce', far: true, ground: true, slow: 0.8, poise: 4 }, { los: false });
        if (got.length) { b.cd = 0.6; b.hp -= b.max * 0.004 * got.length; if (b.hp <= 0) { b.hp = 0; g.structFell(b); } }
        break;
      }
      case 'firepot': {
        const f = g.nearest(b.x, b.y, 120); if (!f) break;
        b.cd = 3.4;
        const { x, y } = f;
        g.lob(b.x, b.y, x, y, 'firepot', () => { strike(g, circle(x, y, 46), { dmg: trapPower(g, b.level) * 0.9, type: 'fire', far: true, solid: true, burn: trapPower(g, b.level) * 0.35, push: 60, poise: 14 }, { los: false }); g.patch('fire', x, y, 38, 3, { dmg: trapPower(g, b.level) * 0.2, type: 'fire', far: true }, 0.5); g.fx({ k: 'blast', x, y, r: 46, type: 'fire' }); });
        break;
      }
      case 'ballista': {
        let best = null, bd = 0;
        for (const f of g.foesNear(b.x, b.y, 330)) { if (f.state === 'dead' || f.hidden || f.state === 'sleep') continue; const v = f.max * (FOES[f.kind].ai === 'fly' ? 6 : 1) / (60 + hypot(f.x - b.x, f.y - b.y)); if (v > bd) { bd = v; best = f; } }
        if (!best) break;
        b.cd = 2.2; b.rot = Math.atan2(best.y - b.y, best.x - b.x);
        g.shoot({ team: 'hero', x: b.x, y: b.y, z: 16, vx: Math.cos(b.rot) * 720, vy: Math.sin(b.rot) * 720, r: 8, hit: { dmg: trapPower(g, b.level) * 2.4, type: 'pierce', far: true, push: 190, poise: 45, stop: 3 }, life: 0.5, pierce: 2, chain: 0, ret: false, look: 'greatarrow', home: 0, through: true });
        g.fx({ k: 'ballista', x: b.x, y: b.y, a: b.rot });
        break;
      }
      case 'holylamp':
        b.cd = 0.7;
        for (const f of g.foesNear(b.x, b.y, 130)) if (f.state !== 'dead' && f.state !== 'sleep') { f.slow = Math.max(f.slow, 0.9); if (FOES[f.kind].sound === 'ghost') hitFoe(g, f, { dmg: trapPower(g, b.level) * 0.9, type: 'holy', far: true, poise: 8 }, b.x, b.y); }
        break;
      case 'tower': {
        const f = g.nearest(b.x, b.y, 280); if (!f || f.state === 'sleep') break;
        b.cd = 1.5;
        const a = Math.atan2(f.y - b.y, f.x - b.x);
        g.shoot({ team: 'hero', x: b.x, y: b.y, z: 60, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, r: 7, hit: { dmg: trapPower(g, b.level) * 0.8, type: 'pierce', far: true, push: 40, poise: 6 }, life: 0.6, pierce: 0, chain: 0, ret: false, look: 'arrow', home: 2, through: true });
        break;
      }
      case 'brazier': if (hypot(h.x - b.x, h.y - b.y) < 130 && h.dead <= 0) h.spirit = Math.min(g.stats.spirit, h.spirit + 0.8); break;
      default: b.cd = 1;
    }
  }
}
