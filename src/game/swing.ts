// 通常攻撃の命中。構えと間合いは handling、当てた時に働く細工は weapon-tech で決める。
import { basicType } from './gear';
import type { Game } from './game';
import type { Foe, Hit } from './types';
import { WEAPONS, type Swing } from './weapons';
import { arc, circle, line, strike } from './combat';
import { temperOf, virtueHit, virtueSwing } from './virtues';
import { readyBlow, aftermath, movable } from './weapon-tech';
import { swingDoor } from './hinge';
import { turnMill } from './mill';
import { fireWeapon } from './ballistics';
import { hypot } from '../core/math';

function sweep(g: Game, s: Swing, hit: Hit, i: number, a: number, reach: number): number {
  const h = g.hero;
  const seen = s.pose === 'bit' ? new Set<number>() : undefined;
  const got = strike(g, arc(h.x, h.y, a, reach, s.w), hit, { seen }).length;
  if (seen) {
    const x = h.x, y = h.y, weapon = g.gear.weapon;
    // 振り抜いた刃が背後に回る。近すぎて両方の弧に重なる一体には一度だけ。
    g.after(0.12, () => {
      if (h.dead > 0 || weapon !== g.gear.weapon || h.act?.kind === 'dodge' || h.act?.kind === 'stagger') return;
      strike(g, arc(x, y, a + Math.PI, reach * 0.87, 1.66), { ...hit, dmg: hit.dmg * 0.73 }, { seen });
      g.fx({ k: 'swing', art: 'backbit', x, y, text: hit.far ? 'ghost' : temperOf(g), a: a + Math.PI, r: reach * 0.87, n: i, type: g.family() });
    });
  }
  return got;
}

// 三叉の穂は手前には引かず、左右から次の一突きの幅に集める。大物は動かない。
function align(g: Game, foes: Foe[], a: number) {
  const h = g.hero;
  const u = -Math.sin(a), v = Math.cos(a);
  for (const f of foes) if (movable(f) && f.hp > 0 && f.immune <= 0) {
    const side = (f.x - h.x) * u + (f.y - h.y) * v;
    const speed = Math.max(-196, Math.min(196, side * 8)) * (f.rank ? 0.6 : 1);
    f.vx -= u * speed; f.vy -= v * speed;
  }
}

/** shade は、少し遅れて同じ所をなぞる影の一打（virtues.ts「二度死んだ兵」）。向きを覚えておき、ほかの効果は起こさない。 */
export function swing(g: Game, s: Swing, i: number, shade?: number): void {
  const weapon = g.gear.weapon;
  const h = g.hero, fam = g.family(), w = WEAPONS[fam], last = i === 2, dir = shade ?? h.act?.dir ?? h.aim, st = g.stats;
  let reach = s.reach * (1 + st.area / 300);
  const near = s.shape !== 'shot';
  const type = basicType(weapon);
  // 大矢や曲射は本数の代わりに威力を得る。長弓で一本に束ねた分を二度足さない。
  const replace = fam === 'bow' && last && (g.flag('v.stake') || g.flag('v.plunge'));
  const base = g.power(type, fam, near ? ['melee'] : ['shot']) * (replace ? w.swings[i].mult : s.mult);
  const crit = h.buffs.dodgecrit > 0 ? 0.25 : 0, anchor = g.flag('anchor') > 0;
  const hit: Hit = { dmg: shade === undefined ? base : base * 0.6, type, push: anchor ? -120 : s.push, poise: s.poise, stop: s.stop, basic: true, step: i, crit, ...(last && g.flag('finisherbleed') ? { bleed: st.wpn * 0.5 } : {}) };
  if (shade === undefined && g.zone === g.homeZone) hit.supply = { spent: false };
  if (shade === undefined) virtueHit(g, hit, last); else { hit.far = true; delete hit.basic; }
  if (shade === undefined) reach = readyBlow(g, i, dir, reach, hit);
  let got = 0, dx = h.x, dy = h.y;
  const a = dir + (s.bias ?? 0);
  if (s.pose === 'pick' || s.pose === 'longdraw') hit.bypass = true;
  if (s.pose === 'lift') hit.drive = dir;
  if (s.shape === 'arc') {
    got = sweep(g, s, hit, i, a, reach);
  } else if (s.shape === 'line') {
    const foes = strike(g, line(h.x, h.y, a, reach, s.w), hit, { max: s.pose === 'pick' ? 1 : undefined });
    got = foes.length;
    if (s.pose === 'prongs' && shade === undefined) align(g, foes, a);
  } else if (s.shape === 'circle') {
    const distance = hypot(g.lastIntent.ax - h.x, g.lastIntent.ay - h.y);
    const point = s.pose === 'beacon'
      ? g.aimPoint(h.x + Math.cos(a) * distance, h.y + Math.sin(a) * distance, s.w)
      : { x: h.x + Math.cos(a) * s.w, y: h.y + Math.sin(a) * s.w };
    dx = point.x; dy = point.y;
    if (s.pose === 'starfall' || s.pose === 'beacon') hit.scatter = point;
    got = strike(g, circle(dx, dy, reach), hit, { from: h }).length;
  } else {
    if (shade === undefined && weapon?.unique === 'winter') g.relics.keeps.sting(g, hit);
    fireWeapon(g, i, dir, hit, s.reach, s.n ?? 1, s.w, s.pose);
  }
  if (got && shade === undefined) h.stop = Math.max(h.stop, Math.min(4, s.stop)); // 自分も一瞬止まり、当たった重さが手に返る
  g.fx({ k: 'swing', x: dx, y: dy, a, r: reach, n: i, type: fam, art: s.pose, text: shade === undefined ? temperOf(g) : 'ghost' });
  if (shade !== undefined) return;
  if (g.relics.walls.length && g.flag('latch')) swingDoor(g, dir);
  aftermath(g, i, dir, got, base, reach);
  virtueSwing(g, last, dir, base, reach, () => { if (h.dead <= 0 && weapon === g.gear.weapon) swing(g, s, i, dir); }, hit.supply);
  if (last && g.flag('houndstrike')) g.relics.keeps.send(g, dir, base);
  if (last && weapon?.unique === 'winter') g.relics.keeps.hive(g, dir);
  if (weapon?.unique === 'pestle') turnMill(g, last ? circle(dx, dy, reach) : arc(dx, dy, a, reach, s.w), dir, last, base);
  if (last && anchor) g.relics.keeps.drag(g, dir, base);
}
