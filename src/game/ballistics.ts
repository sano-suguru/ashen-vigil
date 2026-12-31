// 弾の振る舞いは矢・灯を放つときだけ決める。迎撃施設や砕けた破片に装備の効果を再適用しない。
import type { Game } from './game';
import type { AttackKit, Hit, Item, Shot } from './types';
import { BANK_LIMIT, BANK_TIME, GUIDED_SPEED, HEAVY_SPEED, SPLINTER, contact, type Contact, rebound, releaseSpeed } from './shot-path';
import { liftShot } from './flight';
import { hypot } from '../core/math';
import { circle, hurtStruct, inShape, line, strike } from './combat';
import { BUILDS } from './builds';
import { aid, banked, station } from './kindling';
import { blocked, facesShield, shieldFacing } from './shield';

export const STAKE_VOLLEY = 2.35, STAKE_POISE = 46;
export const ARROW_RADIUS = 6, STAKE_RADIUS = 11;

export function armShot(g: Game, s: Shot, basic = false, parts?: ReadonlySet<string>): Shot {
  const kit = s.hit.kit ?? g.kit;
  if (!s.hit.kit) s.hit = { ...s.hit, kit };
  const has = (id: string) => parts ? parts.has(id) : kit.statFlags['v.' + id] > 0;
  if (has('drill')) { s.drill = true; s.pierce += 2; }
  if (has('bank')) s.banks = BANK_LIMIT;
  if (has('fork')) s.split = true;
  if (has('hound')) { s.seekAt = 0; s.home += 6; s.vx *= GUIDED_SPEED; s.vy *= GUIDED_SPEED; s.life /= GUIDED_SPEED; }
  if (has('relay')) { s.chain = Math.max(s.chain, 2); s.hops = 0; }
  if (has('return')) { s.ret = s.returning = true; }
  if (has('stake') && (basic || s.hit.skill === 'volley')) {
    // 連ね矢は、範囲を変える装身具の分も乗せてから太くする。
    s.r = basic ? STAKE_RADIUS : s.r * STAKE_RADIUS / ARROW_RADIUS; s.look = 'greatarrow';
    s.hit.pin = true; s.hit.push = 440;
    if (!basic) s.hit.poise = STAKE_POISE;
    s.hit.dmg *= basic ? s.hit.step === 2 ? 1.7 : 1.12 : STAKE_VOLLEY;
    s.vx *= HEAVY_SPEED; s.vy *= HEAVY_SPEED; s.life /= HEAVY_SPEED;
  }
  if (!basic) return s;
  if (has('ferry')) {
    const { stats } = kit;
    s.onTick = (game, shot) => {
      if (!game.bodies.length || game.hero.cds['v.ferry'] > 0) return;
      const b = game.corpses(shot.x, shot.y, 20)[0];
      if (!b || game.allies.filter(a => a.kind === 'thrall').length >= 5) return;
      game.takeCorpse(b); game.hero.cds['v.ferry'] = 1;
      game.summon('thrall', b.x, b.y, 6, { kit, type: 'taint', dmg: stats.wpn * 0.75, poise: 9 }, stats.hp * 0.25);
    };
  }
  return s;
}

// 二射目より三射目が先に着くこともある。射出時に対にし、着弾時に両端が揃ってから結ぶ。
export interface Hitch { bow: Item; t: number; paired: boolean; kit: AttackKit; supply?: Hit['supply']; pin?: { x: number; y: number } }
function tie(g: Game, step: number, supply: Hit['supply']): Shot['hitch'] {
  const bow = g.gear.weapon;
  if (!bow || !g.flag('v.tripwire') || !step) return;
  const q: Hitch | undefined = step === 1 ? { bow, t: 2.6, paired: false, kit: g.kit } : g.hitches[g.hitches.length - 1];
  if (!q || q.bow !== bow || q.paired) return;
  // 先に三射目が刺さる場合も、二つの端を結んだ三射目の一手を使う。
  if (step === 1) g.hitches.push(q); else { q.paired = true; q.supply = supply; }
  return (x, y) => {
    if (q.t <= 0) return;
    if (!q.pin) { q.pin = { x, y }; g.fx({ k: 'snap', x, y }); return; }
    q.t = 0;
    const { x: bx, y: by } = q.pin, d = hypot(bx - x, by - y);
    if (d < 16 || d > 450 || !g.zone.sees(bx, by, x, y)) return;
    if (g.wires.length >= 3) g.wires.shift();
    g.wires.push({ x, y, bx, by, t: 7, kit: q.kit, supply: q.supply });
  };
}
export function tickWires(g: Game, dt: number): void {
  if (g.hitches.length) g.hitches = g.hitches.filter(q => (q.t -= dt) > 0);
  if (!g.wires.length) return;
  for (const w of g.wires) {
    w.t -= dt;
    const ang = Math.atan2(w.by - w.y, w.bx - w.x), d = hypot(w.bx - w.x, w.by - w.y);
    const s = line(w.x, w.y, ang, d, 4);
    if (!g.foesNear((w.x + w.bx) / 2, (w.y + w.by) / 2, d / 2 + 32).some(f => f.state !== 'dead' && !f.hidden && f.z < 12 && inShape(s, f.x, f.y, f.r))) continue;
    const { kit } = w, dmg = kit.stats.wpn;
    strike(g, line(w.x, w.y, ang, d, 18), { kit, supply: w.supply, type: 'cut', dmg, ground: true, far: true, bleed: dmg * 0.3, root: 1.4, poise: 20 });
    g.fx({ k: 'snap', x: (w.x + w.bx) / 2, y: (w.y + w.by) / 2, r: d, a: ang });
    w.t = 0;
  }
  g.wires = g.wires.filter(w => w.t > 0);
}

// 矢が飛び始めるまでに横へずれる射型も、射手から矢尻までは飛行中と同じ壁を調べる。
// 弾き返す壁に近ければ体の中心から射出して、最初の更新で向きを決める。
function clearDraw(g: Game, x: number, y: number, dx: number, dy: number): boolean {
  return !contact(g, g.flag('v.bank') ? 'bank' : 'hero', x, y, dx, dy);
}

/** 通常射撃。連射の二射目は最初の狙いを保持する。 */
export function fireWeapon(g: Game, step: number, dir: number, hit: Hit, reach: number, count: number, spread: number, pose?: string): void {
  const bow = g.family() === 'bow', h = g.hero, x = h.x, y = h.y, v = releaseSpeed(bow,pose);
  const kit = hit.kit ?? g.kit;
  if (!hit.kit) hit = { ...hit, kit };
  if (pose === 'drawback') h.parting = dir;
  const pin = tie(g, step, hit.supply);
  if (step === 2 && g.flag('v.plunge')) {
    const a = Math.min(reach, hypot(g.lastIntent.ax - x, g.lastIntent.ay - y)), tx = x + Math.cos(dir) * a, ty = y + Math.sin(dir) * a;
    const n = g.flag('v.fan') ? 3 : 1;
    const split = !!g.flag('v.fork'), relay = !!g.flag('v.relay'), ret = !!g.flag('v.return');
    const high = (bx: number, by: number, k: number, middle: boolean) => {
      g.lobs.push({ x0: x, y0: y, x1: bx, y1: by, look: 'plunge', t: 0, dur: 0.22 + a / 2200, done() {
        if (g.zone.blocksShot(bx, by)) return;
        if (middle) pin?.(bx, by);
        const down = { ...hit, dmg: hit.dmg * k, bypass: true, bowshot: dir };
        const foes = strike(g, circle(bx, by, 33), down, { from: { x: bx, y: by - 1 } });
        g.fx({ k: 'shothit', x: bx, y: by, z: 2, a: dir, text: 'arrow' });
        const seen = new Set(foes.map(f => f.id));
        if (split && foes.length) fracture(g, { x: bx, y: by, z: 9, hit: down, split, seen, look: 'arrow' }, dir);
        const to = relay && foes.length ? g.nearest(bx, by, 200, seen) : null;
        if (to || ret) {
          const d = Math.atan2((to ?? h).y - by, (to ?? h).x - bx);
          const s = g.shoot({ team: 'hero', x: bx, y: by, z: 11, vx: Math.cos(d) * v, vy: Math.sin(d) * v, r: 6,
            hit: down, life: to ? 0.55 : 1.2, pierce: to ? 0 : 99, chain: to ? 1 : 0, hops: to ? 1 : 0, ret, returning: ret, look: 'arrow', home: 0 });
          if (to) s.seen = seen; else { s.back = true; s.ret = false; }
        }
      } });
    };
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 34;
      high(tx - Math.sin(dir) * o, ty + Math.cos(dir) * o, n === 1 ? 1.6 : 0.75, !o);
    }
    if (g.flag('v.salvo')) g.afterHeld(0.15, () => high(tx, ty, 0.55, false));
    return;
  }
  const sight = h.act?.direct === true ? g.lastIntent.sight : undefined;
  const more = !!g.flag('v.fan'), n = g.flag('v.stake') ? 1 : count + (more ? 2 : 0);
  const one = (a: number, k: number, ox = 0, oy = 0) => {
    const dx = ox + Math.cos(a)*8, dy = oy + Math.sin(a)*8;
    const clear = clearDraw(g, x, y, dx, dy);
    const s = armShot(g, g.shoot({
      team: 'hero', x: clear ? x + dx : x, y: clear ? y + dy : y, z: 13,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: bow ? ARROW_RADIUS : 8,
      hit: { ...hit, dmg: hit.dmg * k }, life: reach / v, pierce: kit.statFlags.pierceall ? 1 : 0, chain: 0, ret: false, look: bow ? 'arrow' : 'mote', home: bow ? 0 : 3,
    }), true);
    return liftShot(s, sight);
  };
  const cross = Math.min(reach, Math.max(35, hypot((sight?.x ?? g.lastIntent.ax) - x, (sight?.y ?? g.lastIntent.ay) - y)));
  for (let i = 0; i < n; i++) {
    const offset = i - (n - 1) / 2;
    let a = dir + offset * (spread || 0.16), ox = 0, oy = 0;
    if (pose === 'parting' && n > 1) {
      // 二射目の方向をそのまま使う。扇に足した二本はそれぞれの外側へ。
      a = (offset < 0 ? h.parting ?? dir : dir) + Math.sign(offset) * (Math.abs(offset) - 0.5) * 0.17;
    } else if (pose === 'cant' && n > 1 && Math.abs(offset) < 1) {
      const side = offset * 24;
      ox = -Math.sin(dir) * side; oy = Math.cos(dir) * side;
      // 柱や壁越しに射出しない。狭い所では弓を立て直す。
      if (clearDraw(g, x, y, ox, oy)) a = dir - Math.atan2(side, cross);
      else { ox = oy = 0; a = dir; }
    }
    const s = one(a, more ? 0.65 : 1, ox, oy);
    if (pin && i === Math.floor(n / 2)) s.hitch = pin;
  }
  if (g.flag('v.salvo')) g.afterHeld(0.15, () => {
    one(dir, 0.55); g.fx({ k: 'shot', x, y, a: dir });
  });
}

export function fracture(g: Game, s: Pick<Shot, 'split' | 'splitSpots' | 'splitScale' | 'x' | 'y' | 'z' | 'hit' | 'seen' | 'look'>, dir: number, foe?: number, bankPost?: string): void {
  if (!s.split) return;
  s.split = false;
  const spots = s.splitSpots;
  if (spots) {
    const key = foe ?? -1 - g.zone.cellOf(s.x, s.y);
    if (spots.size >= 4 || spots.has(key)) return;
    spots.add(key);
  }
  // 複数の敵に刺さっても、一発が生む破片は二つまで。破片は発動の起点にしない。
  for (const sign of [-1, 1]) {
    const a = dir + sign * SPLINTER.angle;
    const q = g.shoot({ team: 'hero', x: s.x, y: s.y, z: s.z, vx: Math.cos(a) * SPLINTER.speed, vy: Math.sin(a) * SPLINTER.speed,
      hit: { kit: s.hit.kit ?? g.kit, supply: s.hit.supply, type: s.hit.type, dmg: s.hit.dmg * 0.5, far: true, poise: 8, push: 40, bypass: s.hit.bypass },
      life: SPLINTER.life, r: 4 * (s.splitScale ?? 1), pierce: 0, chain: 0, look: s.look === 'mote' || s.look === 'moth' ? s.hit.type === 'holy' ? 'wick' : 'mote' : 'shard', ret: false, home: 0 });
    if (bankPost) q.bankPost = bankPost;
    for (const id of s.seen) q.seen.add(id);
  }
}

export { rebound };

/** 飛んでいる間だけでなく、矢の縁が敵に触れる時も両者の間の壁を見る。 */
export function wallAhead(g: Game, s: Shot, x: number, y: number, dx: number, dy: number): Contact | undefined {
  const bolt = s.hit.facility === 'ballista';
  if (s.through && !bolt) return;
  return contact(g, bolt ? 'bolt' : s.banks !== undefined ? 'bank' : s.team, x, y, dx, dy);
}

export function crossWall(g: Game, s: Shot, px: number, py: number): boolean {
  const at = wallAhead(g, s, px, py, s.x - px, s.y - py);
  if (!at) return false;
  if (s.team === 'foe' && (at.station || at.wall)) {
    const f = s.raider ?? g.foeById(s.from);
    const b = at.station ?? g.structs.find(q => q === at.wall);
    if (f?.horde && b) {
      if (BUILDS[b.kind].walls) aid(g, station(b));
      hurtStruct(g, b, s.hit.dmg * (f.dmgK ?? 1));
    }
  }
  return hitWall(g, s, at);
}

/** 壁の前で敵に止められた矢は、壁に対して分裂・反射を起こさない。 */
export function hitWall(g: Game, s: Shot, at: Contact): boolean {
  s.x = at.x; s.y = at.y;
  const a = Math.atan2(s.vy,s.vx);
  g.fx({ k: 'shothit', x: s.x, y: s.y, z: s.z, a, text: s.look, n: s.banks });
  if (s.banks || s.split) {
    const d = at.plane === null ? a + Math.PI : rebound(a, at.plane);
    const speed = hypot(s.vx,s.vy);
    s.vx = Math.cos(d)*speed; s.vy = Math.sin(d)*speed;
    if (s.banks) {
      delete s.rise;
      delete s.guided;
      if (s.seekAt !== undefined) s.seekAt = s.t + 0.09;
      if (g.horde && s.team === 'hero') s.bankPost = banked(g, at.wall);
      s.drilled = false;
      s.banks--; s.hit.bypass = true; s.life = Math.max(s.life, s.t + BANK_TIME);
      fracture(g, s, d, undefined, s.bankPost);
      return false;
    }
    fracture(g, s, d);
  }
  return true;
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
  s.hit = { kit: g.kit, type: s.hit.type, dmg: g.stats.wpn * 1.7, far: true, poise: 32, push: 130, bypass: true };
  delete s.onEnd; delete s.onTick; delete s.arc;
  return true;
}
