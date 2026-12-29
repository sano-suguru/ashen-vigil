// 一突き目に留めた穂先、二突き目の石突き、三突き目から飛んでいく影。
import type { Game } from './game';
import type { Foe, Hit, Item } from './types';
import { circle, strike } from './combat';
import { plant } from './javelins';
import { hypot } from '../core/math';
import { BUTT_TIME } from './handling';

export interface GuardPoint {
  x: number; y: number; startX: number; startY: number; dir: number; life: number;
  seen: Set<number>; weapon?: Item; hit: Hit;
}

export function keepPoint(g: Game, dt: number): void {
  const p = g.braced, h = g.hero;
  if (!p) return;
  p.life -= dt;
  if (p.life <= 0 || h.dead > 0 || p.weapon !== g.gear.weapon || h.act?.kind === 'dodge'
    || h.act?.kind === 'stagger' || hypot(h.x - p.startX, h.y - p.startY) >= 18 || !g.zone.sees(h.x,h.y,p.x,p.y)) {
    g.braced = undefined;
    return;
  }
  const struck = strike(g, circle(p.x,p.y,13), p.hit, { seen: p.seen, from: h });
  if (struck.length) g.fx({ k: 'caughtPoint', x: p.x, y: p.y, a: p.dir, z: 11 });
}

function butt(g: Game, dir: number, base: number, front: Foe[], supply: Hit['supply']): void {
  const h = g.hero, a = h.act, weapon = g.gear.weapon, kit = g.kit;
  if (a?.kind !== 'attack') return;
  const seen = new Set(front.map(f => f.id));
  a.lever = true;
  a.tick = (_, t) => {
    if (t - a.hitAt + 1e-6 < BUTT_TIME) return;
    delete a.tick;
    if (h.dead > 0 || weapon !== g.gear.weapon) return;
    const { x, y } = h;
    // 穂先で押した相手には二度当てない。横と背に潜り込んだ敵も払う。
    strike(g, circle(x, y, 27), { kit, supply, type: 'blunt', dmg: base * 0.63, push: 215, poise: 22, far: true }, { seen });
    if (h.statuses.root <= 0) {
      h.vx -= Math.cos(dir) * 220; h.vy -= Math.sin(dir) * 220;
    }
    g.fx({ k: 'haft', art: 'heelSweep', x, y, r: 27, a: dir, type: 'blunt' });
  };
}

export function spearStroke(g: Game, i: number, dir: number, base: number, reach: number, front: Foe[], supply?: Hit['supply']): void {
  const h = g.hero, { x, y } = h, c = Math.cos(dir), s = Math.sin(dir);
  if (i === 0 && g.flag('v.brace') && !g.lastIntent.mx && !g.lastIntent.my) {
    const bx = x+c*reach, by = y+s*reach;
    // 一人が構えられるのは一本だけ。突いた時からそこにいた敵を直後にもう一度打たない。
    g.braced = undefined;
    if (!g.zone.blocksShot(bx,by) && g.zone.sees(x,y,bx,by)) {
      g.braced = { x: bx, y: by, startX: x, startY: y, dir, life: 0.75,
        seen: new Set(front.map(f => f.id)), weapon: g.gear.weapon,
        hit: { kit: g.kit, supply, dmg: base * 0.85, type: 'pierce', push: 180, root: 0.7, poise: 34, far: true } };
      g.fx({ k: 'setPoint', x: bx, y: by, a: dir });
    }
  }
  if (i === 1 && g.flag('v.butt')) butt(g, dir, base, front, supply);
  if (i !== 2 || !g.flag('v.javelin')) return;
  // 先頭の体にすぐ刺してしまうと、呼び戻す槍が毎回足元に残る。
  const shadow = g.shoot({
    team: 'hero', x, y, z: 16, vx: c * 500, vy: s * 500, r: 7,
    hit: { kit: g.kit, supply, type: 'pierce', dmg: base * 0.56, push: 50, poise: 16, far: true },
    life: 0.48, pierce: 0, chain: 0, ret: false, look: 'shadowSpear', home: 0,
    plant: 6, onEnd: plant,
  });
  for (const f of front) shadow.seen.add(f.id);
  g.fx({ k: 'castShadow', x, y, a: dir });
}
