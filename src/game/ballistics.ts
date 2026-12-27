// 弾の振る舞いは矢・灯を放つときだけ決める。迎撃施設や砕けた破片に装備の効果を再適用しない。
import type { Game } from './game';
import type { Hit, Shot } from './types';
import { WALLED } from '../world/zone';
import { hypot } from '../core/math';
import { circle, inShape, line, strike } from './combat';
import { blocked, facesShield, shieldFacing } from './shield';

export function armShot(g: Game, s: Shot, basic = false): Shot {
  if (g.flag('v.drill')) { s.drill = true; s.pierce += 2; }
  if (g.flag('v.bank')) s.banks = 2;
  if (g.flag('v.fork')) s.split = true;
  if (g.flag('v.hound')) { s.home += 6; s.vx *= 0.85; s.vy *= 0.85; s.life /= 0.85; }
  if (g.flag('v.relay')) { s.chain = Math.max(s.chain, 2); s.relay = true; }
  if (g.flag('v.return')) { s.ret = s.returning = true; }
  if (g.flag('v.stake') && (basic || s.hit.skill === 'volley')) {
    s.r = 11; s.look = 'greatarrow';
    s.hit.pin = true; s.hit.push = 440; s.hit.poise = 46;
    s.hit.dmg *= basic ? s.hit.step === 2 ? 1.7 : 1.12 : 2.35;
    s.vx *= 0.81; s.vy *= 0.81; s.life /= 0.81;
  }
  if (!basic) return s;
  if (g.flag('v.ferry')) {
    s.onTick = (game, shot) => {
      if (!game.bodies.length || game.hero.cds['v.ferry'] > 0) return;
      const b = game.corpses(shot.x, shot.y, 20)[0];
      if (!b || game.allies.filter(a => a.kind === 'thrall').length >= 5) return;
      game.takeCorpse(b); game.hero.cds['v.ferry'] = 1;
      game.summon('thrall', b.x, b.y, 6, { type: 'taint', dmg: game.stats.wpn * 0.75, poise: 9 }, game.stats.hp * 0.25);
    };
  }
  return s;
}

function knot(g: Game, s: Shot, step: number): void {
  const w = g.works;
  if (step === 1) {
    w.wireX = s.x; w.wireY = s.y; g.buff('wire', 2);
    g.fx({ k: 'snap', x: s.x, y: s.y });
  } else if (step === 2 && g.buffed('wire')) {
    g.hero.buffs.wire = 0;
    const d = hypot(w.wireX - s.x, w.wireY - s.y);
    if (d < 16 || d > 450 || !g.zone.sees(w.wireX, w.wireY, s.x, s.y)) return;
    if (g.wires.length >= 3) g.wires.shift();
    g.wires.push({ x: w.wireX, y: w.wireY, bx: s.x, by: s.y, t: 7, dmg: g.stats.wpn });
  }
}
export function tickWires(g: Game, dt: number): void {
  if (!g.wires.length) return;
  for (const w of g.wires) {
    w.t -= dt;
    const ang = Math.atan2(w.by - w.y, w.bx - w.x), d = hypot(w.bx - w.x, w.by - w.y);
    const s = line(w.x, w.y, ang, d, 4);
    if (!g.foesNear((w.x + w.bx) / 2, (w.y + w.by) / 2, d / 2 + 32).some(f => f.state !== 'dead' && !f.hidden && f.z < 12 && inShape(s, f.x, f.y, f.r))) continue;
    strike(g, line(w.x, w.y, ang, d, 18), { type: 'cut', dmg: w.dmg, ground: true, far: true, bleed: w.dmg * 0.3, root: 1.4, poise: 20 });
    g.fx({ k: 'snap', x: (w.x + w.bx) / 2, y: (w.y + w.by) / 2, r: d, a: ang });
    w.t = 0;
  }
  g.wires = g.wires.filter(w => w.t > 0);
}

/** 通常射撃。連射の二射目は最初の狙いを保持する。 */
export function fireWeapon(g: Game, step: number, dir: number, hit: Hit, reach: number, count: number, spread: number): void {
  const bow = g.family() === 'bow', h = g.hero, x = h.x, y = h.y, v = bow ? 620 : 380;
  if (step === 2 && g.flag('v.plunge')) {
    const a = Math.min(reach, hypot(g.lastIntent.ax - x, g.lastIntent.ay - y)), tx = x + Math.cos(dir) * a, ty = y + Math.sin(dir) * a;
    const n = g.flag('v.fan') ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 34, bx = tx - Math.sin(dir) * o, by = ty + Math.cos(dir) * o;
      g.fx({ k: 'shot', art: 'rain', x, y, a: dir });
      g.after(0.28 + i * 0.06, () => {
        if (g.zone.blocksShot(bx, by)) return;
        strike(g, circle(bx, by, 33), { ...hit, dmg: hit.dmg * (n === 1 ? 1.6 : 0.75), bypass: true }, { from: { x: bx, y: by - 1 } });
        g.fx({ k: 'thud', art: 'rain', x: bx, y: by, r: 32, type: 'pierce' });
      });
    }
    return;
  }
  const more = !!g.flag('v.fan'), n = g.flag('v.stake') ? 1 : count + (more ? 2 : 0);
  const pin = g.flag('v.tripwire') && step > 0;
  const one = (a: number, k: number) => armShot(g, g.shoot({
    team: 'hero', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z: 13,
    vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: bow ? 6 : 8,
    hit: { ...hit, dmg: hit.dmg * k }, life: reach / v, pierce: g.flag('pierceall') ? 1 : 0, chain: 0, ret: false, look: bow ? 'arrow' : 'mote', home: bow ? 0 : 3,
  }), true);
  for (let i = 0; i < n; i++) {
    const s = one(dir + (i - (n - 1) / 2) * (spread || 0.16), more ? 0.65 : 1);
    if (pin && i === Math.floor(n / 2)) s.onEnd = (gg, shot) => knot(gg, shot, step);
  }
  const weapon = g.gear.weapon;
  if (g.flag('v.salvo')) g.after(0.15, () => {
    if (h.dead <= 0 && weapon === g.gear.weapon) { one(dir, 0.55); g.fx({ k: 'shot', x, y, a: dir }); }
  });
}

export function fracture(g: Game, s: Shot, dir: number): void {
  if (!s.split) return;
  s.split = false;
  // 複数の敵に刺さっても、一発が生む破片は二つまで。破片は発動の起点にしない。
  for (const sign of [-1, 1]) {
    const a = dir + sign * 0.6;
    const q = g.shoot({ team: 'hero', x: s.x, y: s.y, z: s.z, vx: Math.cos(a) * 410, vy: Math.sin(a) * 410,
      hit: { type: s.hit.type, dmg: s.hit.dmg * 0.5, far: true, poise: 8, push: 40, bypass: s.hit.bypass },
      life: 0.4, r: 4, pierce: 0, chain: 0, look: s.look === 'mote' ? 'mote' : 'knife', ret: false, home: 0 });
    for (const id of s.seen) q.seen.add(id);
  }
}

export const rebound = (direction: number, wall: number): number => 2 * wall - direction;

/** 一マスより速い矢も薄い壁を素通りしないよう、半マスずつ見る。建てた壁は実際に置いた角度を使う。 */
export function crossWall(g: Game, s: Shot, px: number, py: number): boolean {
  const bolt = s.hit.facility === 'ballista';
  if (s.through && !bolt) return false;
  const z = g.zone, dx = s.x - px, dy = s.y - py;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
  const bankShot = s.banks !== undefined;
  const building = (bankShot || bolt) && z === g.homeZone;
  for (let i = 1; i <= steps; i++) {
    const x = px + dx * i / steps, y = py + dy * i / steps;
    const barrier = g.relics.walls.length && (s.team === 'foe' || bankShot) ? g.relics.across(px, py, x, y) : undefined;
    const wall = building && z.nav[z.cellOf(x, y)] === WALLED;
    if (!wall && !barrier && (bolt || !z.blocksShot(x, y))) continue;
    s.x = x - dx / steps; s.y = y - dy / steps;
    const a = Math.atan2(s.vy, s.vx);
    g.fx({ k: 'shothit', x: s.x, y: s.y, z: s.z, a, text: s.look, n: s.banks });
    if (s.banks || s.split) {
      const b = wall ? g.structsNear(x, y, 32).filter(b => b.kind === 'wall' || b.kind === 'palisade').sort((l, r) => hypot(l.x - x, l.y - y) - hypot(r.x - x, r.y - y))[0] : undefined;
      if (b || barrier) {
        const rot = barrier ? barrier.dir + Math.PI / 2 : b!.rot;
        const d = rebound(a, rot), v = hypot(s.vx, s.vy);
        s.vx = Math.cos(d) * v; s.vy = Math.sin(d) * v;
      } else {
        const hitX = z.blocksShot(x, s.y), hitY = z.blocksShot(s.x, y);
        if (hitX || !hitY) s.vx *= -1;
        if (hitY || !hitX) s.vy *= -1;
      }
      if (s.banks) { s.banks--; s.hit.bypass = true; s.life = Math.max(s.life, s.t + 0.4); fracture(g, s, Math.atan2(s.vy, s.vx)); return false; }
      fracture(g, s, Math.atan2(s.vy, s.vx));
    }
    return true;
  }
  return false;
}

export function reflectShot(g: Game, s: Shot): boolean {
  const h = g.hero;
  if (s.team !== 'foe' || !g.flag('v.reflect') || h.cds['v.reflect'] > 0 || h.ghost > 0 || h.dead > 0 || g.parry ||
      hypot(s.x - h.x, s.y - h.y) > h.r + s.r + 5 || !facesShield(g, -s.vx, -s.vy)) return false;
  const u = Math.cos(shieldFacing(h)), v = Math.sin(shieldFacing(h)), dot = s.vx * u + s.vy * v;
  const a = Math.atan2(s.vy - 2 * dot * v, s.vx - 2 * dot * u);
  h.cds['v.reflect'] = 0.6;
  blocked(g, a, true);
  s.team = 'hero'; s.vx = Math.cos(a) * 470; s.vy = Math.sin(a) * 470;
  s.home = s.chain = 0; s.pierce = 1; s.ret = false; s.life = s.t + 0.8;
  s.hit = { type: s.hit.type, dmg: g.stats.wpn * 1.7, far: true, poise: 32, push: 130, bypass: true };
  delete s.onEnd; delete s.onTick; delete s.arc;
  return true;
}
