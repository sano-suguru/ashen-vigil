// 土地ごとの襲撃。手掛かりと割り込みの時間を残す。すでに置かれた仕掛けは、壊されない限り元どおりになる。
import { soothe } from './ailments';
import { solid, runOn } from './ground-path';
import type { Game } from './game';
import type { Body, Foe, Structure } from './types';
import type { Horde } from './hordes';
import { armed, countDefense } from './kindling';
import { GIANTS } from './giants';
import { inShape, line } from './combat';
import { hypot } from '../core/math';

// 灯を狙った印だけが対象。回避中は足元が円に触れたとき、鐘は音の届く全域。
// points と g.tells は同じ印を持つ。予兆を消したら、後から着弾もさせない。
export function smother(g: Game, x: number, y: number, bell = false): number {
  let cleared = 0;
  for (const t of g.tells) {
    if (t.snuff !== 'primed' || hypot(t.x-x,t.y-y) > (bell ? 149 : t.r+g.hero.r)) continue;
    if (!bell && !g.zone.sees(x,y,t.x,t.y)) continue;
    t.snuff = 'cut';
    countDefense(g,'cleared');
    if (!cleared) g.fx({ k: 'douse', x: t.x, y: t.y, r: t.r });
    cleared++;
  }
  if (cleared) g.tells = g.tells.filter(t => t.snuff !== 'cut');
  return cleared;
}

export function snuffLamp(g: Game, f: Foe): void {
  const h = g.horde;
  if (!h || h.hp <= 0 || h.t < (h.nextSnuff ?? 0)) return;
  h.nextSnuff = h.t + 0.68;
  h.fire = Math.max(0,h.fire-10);
  g.hurtLamp(f.def.dmg * f.dmgK,f);
}

type Sack = { bearer: Foe; left: number };
type Pool = {
  x: number; y: number; r: number; t: number;
  current?: { dx: number; dy: number; left: number };
};
type Chain = { miner: Foe; target: Structure; t: number };
type Dirge = { organ: Foe; corpse: Body; t: number };

export const WET = 4.6;
export const TAUT = 1.75;
export const CHANT = 2.3;
export const UNTIE = 2.65;

export interface Siege {
  sacks: Sack[];
  pools: Pool[];
  chains: Chain[];
  dirges: Dirge[];
  warned?: boolean;
}
export const siege = (): Siege => ({ sacks: [], pools: [], chains: [], dirges: [] });

export const jammed = (g: Game, b: Structure): boolean =>
  !!g.horde?.siege?.chains.some(q => q.target === b && q.t >= TAUT && q.miner.hp > 0 && q.miner.state !== 'stagger');

function harvest(g: Game, h: Horde, q: Siege, dt: number) {
  // 遠いうちは荷を下ろさない。聖堂の手前で袋の口を開く。一度だけ。
  q.sacks = q.sacks.filter(s => {
    const f = s.bearer;
    if (f.hp <= 0) return false;
    if (hypot(f.x - h.x, f.y - h.y) > 345 || f.state === 'stagger') return true;
    if (s.left === UNTIE) {
      g.fx({ k: 'stir', x: f.x, y: f.y, z: 17, text: 'rope' });
      if (!q.warned) { q.warned = true; g.note('落穂拾いが袋を開ける。', 'warn'); }
    }
    if ((s.left -= dt) > 0) return true;
    g.fx({ k: 'stir', x: f.x, y: f.y, z: 5, text: 'vermin' });
    for (let i = 0; i < 5; i++) {
      const a = f.heading + 1.257 * i;
      const rat = g.rise('rat', f.x + 14 * Math.cos(a), f.y + 14 * Math.sin(a), f.level, f, true);
      rat.leash = 1e9;
    }
    return false;
  });
}

/** 押し出した水は門を通る。弩の太矢を止める壁は水も止める。
 * 落とした水溜まりと流れて来る水は同じ火を二度消せない。 */
function surge(g: Game, p: Pool, dt: number): void {
  const c = p.current;
  if (!c || p.t <= 0.28) return;
  const speed = p.r >= 40 ? 149 : 181;
  let flow = Math.min(c.left, speed * Math.min(dt, p.t - 0.28));
  // 広い扇でも中心は一つ。斜めの壁や一枚だけの柵で止められるようにする。
  while (flow > 0) {
    const d = Math.min(3, flow);
    const x = p.x + c.dx * d, y = p.y + c.dy * d;
    if (solid(g, x, y)) {
      g.fx({ k: 'splash', x: p.x, y: p.y, r: p.r * 0.79 });
      break;
    }
    p.x = x; p.y = y; c.left -= d; flow -= d;
    if (flow <= 0 && c.left > 0.001) return;
  }
  delete p.current;
}

function floatPool(g: Game, h: Horde, q: Siege, f: Foe, r: number): void {
  const p: Pool = { x: f.x, y: f.y, t: 0, r };
  const d = hypot(h.x - f.x, h.y - f.y);
  if (d >= 220 && !(f.cds.current > 0) && !q.pools.some(a => a.current && hypot(a.x - f.x, a.y - f.y) < 134)) {
    // 勢いをつけてから出す。途中で担い手を倒しても来る。
    f.cds.current = 7;
    p.current = { dx: (h.x - f.x) / d, dy: (h.y - f.y) / d, left: Math.min(f.kind === 'keel' ? 412 : 332, d - 48) };
    if (!q.warned) { q.warned = true; g.note('水が来る。蛭は水の上を滑る。', 'warn'); }
  }
  if (q.pools.length >= 18) {
    const i = q.pools.findIndex(a => !a.current);
    if (i < 0) return;
    q.pools.splice(i, 1);
  }
  q.pools.push(p);
  g.fx({ k: 'splash', x: f.x, y: f.y, r: r * 0.6, text: p.current ? 'surge' : undefined });
}

function carry(p: Pool, f: Foe): void {
  const c = p.current;
  if (!c || p.t < 0.28 || f.state !== 'chase') return;
  // 蛭の横方向の速度や押し戻す一撃を打ち消さない。二つの波の重なりでも加速には上限を置く。
  const speed = f.vx * c.dx + f.vy * c.dy;
  if (speed >= 76 || speed < -26) return;
  f.vx += (76 - speed) * c.dx;
  f.vy += (76 - speed) * c.dy;
}

export function wetPath(g: Game, p: Pool, x: number, y: number): boolean {
  const d = hypot(x - p.x, y - p.y);
  return runOn(g, p.x, p.y, Math.atan2(y - p.y, x - p.x), d) >= d;
}

function tide(g: Game, h: Horde, q: Siege, dt: number) {
  // 水を運ぶ者が通った跡を蛭が伝う。火をぶつければ相殺し、本人も火傷を消せる。
  for (const f of g.foes) if (f.horde && (f.kind === 'keel' || f.kind === 'stilt') && f.hp > 0 && f.moving &&
    !(f.cds.spill > 0) && hypot(f.x - h.x, f.y - h.y) < 560) {
    const r = f.kind === 'keel' ? 46 : 27;
    f.cds.spill = f.kind === 'keel' ? 0.91 : 0.69;
    if (q.pools.some(p => p.r >= r && hypot(p.x - f.x, p.y - f.y) < r)) continue;
    floatPool(g, h, q, f, r);
  }
  const hero = g.hero;
  q.pools = q.pools.filter(p => {
    if ((p.t += dt) > WET) return false;
    surge(g, p, dt);
    if (hypot(p.x - hero.x, p.y - hero.y) <= p.r && wetPath(g, p, hero.x, hero.y)) soothe(hero, 'burn');
    const fire = g.patches.find(a => a.kind === 'fire' && a.t < a.life && hypot(p.x - a.x, p.y - a.y) <= p.r + a.r * 0.67 && wetPath(g, p, a.x, a.y));
    if (fire) {
      fire.life = fire.t; g.fx({ k: 'douse', x: fire.x, y: fire.y, r: fire.r });
      return false;
    }
    for (const f of g.foesNear(p.x, p.y, p.r)) if (f.kind === 'leech' && f.hp > 0 && hypot(p.x - f.x, p.y - f.y) <= p.r && wetPath(g, p, f.x, f.y)) {
      carry(p, f);
      f.k = Math.max(f.k, 0.46);
      f.burn = f.burnT = f.slow = 0; f.burnKit = undefined;
    }
    return true;
  });
}

function foundry(g: Game, q: Siege, dt: number) {
  const hero = g.hero;
  q.chains = q.chains.filter(c => {
    const { miner: f, target: b } = c;
    const d = hypot(f.x - b.x, f.y - b.y);
    const cut = hero.act?.kind === 'dodge' && inShape(line(f.x, f.y, Math.atan2(b.y - f.y, b.x - f.x), d, 5), hero.x, hero.y, 5);
    if (cut || f.hp <= 0 || f.state === 'stagger' || b.hp <= 0 || d > 214 || c.t > TAUT + 5.5) {
      g.fx({ k: 'stir', x: (f.x + b.x) / 2, y: (f.y + b.y) / 2, z: 10, text: 'shackle' });
      if (cut) { f.mark = Math.max(f.mark, 4); f.cds.cable = 8; }
      return false;
    }
    if (c.t < TAUT && c.t + dt >= TAUT) {
      delete b.aim;
      g.fx({ k: 'stir', x: b.x, y: b.y, z: 16, text: 'iron' });
    }
    c.t += dt;
    return true;
  });
  if (q.chains.length >= 2) return;
  for (const f of g.foes) if (f.horde && f.kind === 'climber' && f.hp > 0 && f.state === 'chase' && !(f.cds.cable > 0)) {
    f.cds.cable = 0.46;
    const b = g.structsNear(f.x, f.y, 157).find(b => armed(b) && b.kind !== 'spikes' &&
      hypot(b.x - f.x, b.y - f.y) <= 157 && !q.chains.some(c => c.target === b));
    if (!b) continue;
    q.chains.push({ miner: f, target: b, t: 0 });
    f.cds.cable = 11;
    g.fx({ k: 'stir', x: f.x, y: f.y, z: 14, text: 'shackle' });
    if (!q.warned) { q.warned = true; g.note('鎖を越えるように回避すると切れる。', 'info'); }
    if (q.chains.length >= 2) return;
  }
}

function funeral(g: Game, q: Siege, dt: number) {
  // 一つの亡骸は一度きり。主人公にも使える間を取り、呼ばれた手から次の手は生まれない。
  q.dirges = q.dirges.filter(c => {
    const { organ: f, corpse: b } = c;
    if (b.used || b.raised || !g.bodies.includes(b) || f.hp <= 0 || f.state === 'stagger' || hypot(f.x - b.x, f.y - b.y) > 243) return false;
    if ((c.t += dt) < CHANT) return true;
    b.used = true;
    g.rise('hand', b.x, b.y, f.level, f, true).leash = 1e9;
    return false;
  });
  if (q.dirges.length >= 3) return;
  for (const f of g.foes) if (f.horde && f.kind === 'organ' && f.hp > 0 && f.state !== 'stagger' && !(f.cds.dirge > 0)) {
    f.cds.dirge = 0.58;
    const b = g.corpses(f.x, f.y, 176).find(b => !b.raised && !GIANTS[b.kind] && b.kind !== 'hand' && !q.dirges.some(c => c.corpse === b));
    if (!b) continue;
    q.dirges.push({ organ: f, corpse: b, t: 0 }); f.cds.dirge = 7.7;
    g.fx({ k: 'stir', x: b.x, y: b.y, z: 4, text: 'bone' });
    if (q.dirges.length >= 3) return;
  }
}

export function advanceSiege(g: Game, h: Horde, q: Siege, dt: number): void {
  if (h.kind === 'harvest') harvest(g, h, q, dt);
  if (h.kind === 'shoal') tide(g, h, q, dt);
  if (h.kind === 'bellows') foundry(g, q, dt);
  if (h.kind === 'vespers') funeral(g, q, dt);
}
