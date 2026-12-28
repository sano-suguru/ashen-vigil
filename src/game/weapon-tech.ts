// 近接武器の細工。振る前の間合い、当たる相手、振った後の地面の三か所で働く。
import { plant } from './javelins';
import type { Game } from './game';
import type { Foe, Hit } from './types';
import { arc, circle, hitFoe, inShape, line, stagger, strike } from './combat';
import { hypot } from '../core/math';
import { GIANTS } from './giants';
import { FOES } from './foes';
import { handling } from './handling';
import type { Swing } from './weapons';
import { aid } from './kindling';

const large = (f: Foe): boolean => f.rank === 3 || f.r >= 15 || f.scale >= 1.7;
/** 薙ぎ払って運べる体。足の細い巨人は通路に入れるが、引きずれる重さではない。 */
export const movable = (f: Foe): boolean => f.rank < 3 && !GIANTS[f.kind] && !FOES[f.kind].rooted && f.r < 23;
export const driveFoe = (f: Foe, dir: number, speed: number): void => {
  const k = speed * (f.rank === 2 ? 0.36 : f.rank === 1 ? 0.7 : 1);
  f.vx = Math.cos(dir) * k; f.vy = Math.sin(dir) * k;
  // 鉤や返しで引く向きは一打の押す力とは別に決まる。手前の杭へ引きずり込む時も深く刺さる。
  if (f.horde && k > 60) f.cds.driven = 0.64;
};

/**
 * 追撃で届く相手を狙った時だけ一歩伸びる。短い突きと幅のある薙ぎで
 * 届く場所は違う。途中で壁や手前の敵を追い越せないのは通常の一歩と同じ。
 */
export function pursuitStep(g: Game, swing?: Swing): number {
  const h = g.hero, { x, y, aim } = h;
  if (!g.buffed('pursuit') || !g.flag('v.pursuit') || h.statuses.root > 0 || g.mechState.aboard || h.dead > 0) return 0;
  if (hypot(g.lastIntent.ax - x, g.lastIntent.ay - y) < 14) return 0;
  const s = swing ?? handling(g.family(), g.gear.weapon).swings[h.comboT > 0 ? h.combo % 3 : 0];
  const c = Math.cos(aim), v = Math.sin(aim), ordinary = s.lunge * s.wind;
  const foes = g.foesNear(x + c * 68, y + v * 68, 132);
  let step = 52;
  for (let i = 4; i <= step; i += 4) {
    if (!g.zone.passes(x + c*i, y + v*i, 4)) { step = i - 4; break; }
  }
  for (const f of foes) {
    if (f.state === 'dead' || f.hidden) continue;
    const dx = f.x-x, dy = f.y-y, u = c*dx + v*dy, w = c*dy - v*dx, r = f.r + 15;
    if (u > 0 && Math.abs(w) < r) step = Math.min(step, u - Math.sqrt(r*r - w*w));
  }
  if (step <= ordinary + 3) return 0;
  const a = aim + (s.bias ?? 0), r = s.reach * (1 + g.stats.area / 300);
  const at = (d: number) => s.shape === 'circle' ? circle(x+c*(d+s.w), y+v*(d+s.w), r)
    : (s.shape === 'line' ? line : arc)(x+c*d, y+v*d, a, r, s.w);
  const near = at(ordinary), far = at(step);
  for (const f of foes) {
    if (f.hidden || f.state === 'dead' || f.state === 'rise' || f.immune > 0) continue;
    const dx = f.x-x, dy = f.y-y;
    if (dx*c + dy*v <= 0 || Math.abs(c*dy - v*dx) > f.r + 26) continue;
    if (inShape(far,f.x,f.y,f.r) && !inShape(near,f.x,f.y,f.r) && g.zone.sees(x,y,f.x,f.y)) return step;
  }
  return 0;
}

export function readyBlow(g: Game, i: number, dir: number, reach: number, hit: Hit): number {
  const h = g.hero, { x, y } = h;
  if (g.buffed('retort') && g.flag('v.retort')) {
    h.buffs.retort = 0;
    strike(g, arc(x, y, dir, 46, 2), { type: 'blunt', dmg: g.stats.wpn * 0.8, far: true, poise: 48, stop: 2 });
    g.fx({ k: 'cone', art: 'bash', x, y, a: dir, r: 46, type: 'blunt' });
  }
  if (i === 2 && g.flag('v.spit')) { hit.push = 300; reach *= 2; }
  if (i === 1 && g.flag('v.hook')) { hit.push = 0; reach *= 1.4; }
  if (g.flag('v.load') && !(h.cds['v.load'] > 0)) {
    const swat = arc(x, y, dir, 85, 2.45);
    hit.poise = (hit.poise ?? 0) * 2;
    g.shots = g.shots.filter(s => {
      if (s.team !== 'foe' || !inShape(swat, s.x, s.y, s.r)) return true;
      g.fx({ k: 'clang', x: s.x, y: s.y, a: dir, z: s.z });
      return false;
    });
    g.fx({ k: 'cone', art: 'bash', x, y, a: dir, r: 80, type: 'cut' });
  }
  h.cds['v.load'] = 1;
  if (g.flag('v.lining') && g.buffed('spark')) {
    h.buffs.spark = 0;
    g.igniteAt(x, y, 60);
    hit.burn = (hit.burn ?? 0) + g.stats.wpn * 0.2;
    g.fx({ k: 'blast', x, y, a: dir, r: 35, type: 'fire' });
  }
  return reach;
}

/** 同じ振りを複数の相手に当てたとき、最初の相手の重さや姿勢を次に持ち越さない。 */
export function contact(g: Game, f: Foe, h: Hit, dir: number): Hit {
  if (h.far || h.quiet) return h;
  const k = g.hero;
  if (h.pin && large(f)) h = { ...h, poise: (h.poise ?? 0) + 68 };
  if (g.flag('v.wallop') && (h.push ?? 0) >= 0) h = { ...h, push: Math.min(560, (h.push ?? 0) + 170) };
  if (h.basic && g.flag('v.quarry')) {
    if (!(f.cds.shatter > 0)) g.fx({ k: 'clang', x: f.x, y: f.y, z: 16, a: dir });
    f.cds.shatter = 3;
  }
  if (g.flag('v.giant') && large(f) && Math.cos(dir - f.heading) > -0.25) {
    h = { ...h, slow: 1.6, poise: (h.poise ?? 0) + 24 };
    g.fx({ k: 'thud', text: 'giant', x: f.x, y: f.y, a: dir, r: 18, type: 'blunt' });
  }
  if (!h.basic) return h;
  if (h.step === 0 && g.flag('v.disarm') && f.state === 'act' && f.poseT < f.poseHit) {
    if (f.rank === 0 && !(f.cds.disarm > 0)) { stagger(g, f, 0.55); f.cds.disarm = 2.5; }
    else h = { ...h, poise: (h.poise ?? 0) + 48 };
  }
  if (h.step === 2 && g.flag('v.cleave') && f.state === 'stagger') {
    if (f.rank === 0) { f.hp = Math.min(f.hp, 1); g.fx({ k: 'execute', x: f.x, y: f.y, a: dir }); }
    else h = { ...h, bleed: g.stats.wpn * 0.6 };
  }
  if (g.flag('v.harpoon') && hypot(f.x - k.x, f.y - k.y) < 44) h = { ...h, bleed: (h.bleed ?? 0) + g.stats.wpn * 0.22 };
  return h;
}

export function struck(g: Game, f: Foe, hit: Hit): void {
  if (hit.far || hit.quiet || f.hp <= 0) return;
  const h = g.hero, d = hypot(h.x - f.x, h.y - f.y), a = Math.atan2(f.y - h.y, f.x - h.x);
  if (hit.skill && g.flag('v.snatch') && d > 62) {
    if (movable(f)) driveFoe(f, a + Math.PI, Math.min(520, (d - 25) * 7));
    else f.mark = Math.max(f.mark, 3);
  }
  if (hit.basic) {
    const dir = h.act?.dir ?? h.aim;
    if (g.flag('v.gong') && hit.step === 0) { f.cds.gong = 2.7; f.mark = Math.max(f.mark, 2.7); }
    if (!movable(f)) return;
    if (hit.step === 1 && g.flag('v.hook')) {
      const x = h.x + Math.cos(dir) * 32 - f.x, y = h.y + Math.sin(dir) * 32 - f.y;
      driveFoe(f, Math.atan2(y, x), Math.min(500, hypot(x, y) * 7.5));
    }
    if (g.flag('v.harpoon') && d >= 44) driveFoe(f, a + Math.PI, (d - 23) * 7);
    if (hit.step === 2 && g.flag('v.spit')) driveFoe(f, dir, 355);
    if (hit.step === 2 && g.flag('v.toss')) { driveFoe(f, hit.scatter ? Math.atan2(f.y - hit.scatter.y, f.x - hit.scatter.x) : hit.drive ?? a, 465); f.cds.toss = 0.36; }
    if (hit.step === 0 && g.flag('v.batter') && (g.lastIntent.mx || g.lastIntent.my)) {
      driveFoe(f, dir + (Math.sin(a - dir) < 0 ? -1.32 : 1.32), 390);
    }
  }
  if (movable(f) && (hit.pin || g.flag('v.wallop')) && !(f.cds.impactLock > 0)) {
    delete f.bolt;
    f.cds.impact = 0.38;
    if (hit.pin) f.cds.pin = 0.38;
  }
}

/** 一打の後、実際に壁で動きが止まったときだけ。水際や見えない経路の境界では発動させない。 */
export function pushed(g: Game, f: Foe, x: number, y: number, dt: number): void {
  if (f.cds.toss > 0) {
    const other = g.foesNear(f.x, f.y, f.r + 23).find(q => q !== f && !q.hidden && q.state !== 'dead' && q.state !== 'rise' && hypot(q.x - f.x, q.y - f.y) < q.r + f.r + 4);
    if (other) {
      f.cds.toss = 0;
      hitFoe(g, other, { type: 'blunt', dmg: g.stats.wpn, far: true, push: 240, poise: 45 }, x, y);
      g.fx({ k: 'slam', x: f.x, y: f.y, a: f.hitDir, r: 28, type: 'blunt' });
    }
  }
  if (!(f.cds.impact > 0)) return;
  const dx = f.vx * dt, dy = f.vy * dt, speed = hypot(f.vx, f.vy);
  if (speed < 45 || hypot(x + dx - f.x, y + dy - f.y) < speed * dt * 0.25) return;
  const z = g.zone, r = Math.min(f.r, 7) + 3;
  const across = (x: number, y: number) => z.blocksShot(x, y) || z.nav[z.cellOf(x, y)] >= 4;
  if (!across(f.x + Math.sign(dx) * r, f.y) && !across(f.x, f.y + Math.sign(dy) * r)) return;
  const pin = f.cds.pin > 0;
  f.cds.impact = f.cds.pin = f.vx = f.vy = 0; f.cds.impactLock = 2.1;
  if (pin && f.horde && !(f.immune > 0)) aid(g, f.bolt?.station);
  hitFoe(g, f, { type: pin ? 'pierce' : 'blunt', dmg: f.bolt?.dmg ?? g.stats.wpn * 0.9, far: true, poise: 70, root: pin ? 1.7 : 0, stop: 4,
    ...(f.bolt ? { facility: 'ballista', hazard: true } : {}) }, x, y);
  delete f.bolt;
  g.fx({ k: 'slam', art: 'stake', x: f.x, y: f.y, r: 30, a: f.hitDir, type: 'blunt' });
}

export function aftermath(g: Game, i: number, dir: number, count: number, base: number, reach: number): void {
  const h = g.hero, { x, y } = h, c = Math.cos(dir), s = Math.sin(dir), w = g.works;
  if (i === 1 && g.flag('v.scissor')) {
    strike(g, arc(x, y, dir + Math.PI, 43, 2.6), { type: 'blunt', dmg: base * 0.8, push: 220, poise: 35, far: true });
    g.fx({ k: 'cone', art: 'bash', x, y, a: dir + Math.PI, r: 43, type: 'blunt' });
  }
  if (count >= 2 && g.flag('v.hew')) g.after(0.2, () => {
    if (h.dead > 0) return;
    strike(g, arc(x, y, dir + Math.PI, 65, 3.6), { type: 'cut', dmg: base * 0.65, push: 150, poise: 20, far: true });
    g.fx({ k: 'whirl', x, y, a: dir + Math.PI, r: 64, type: 'cut' });
  });
  if (g.flag('v.trail')) {
    if (g.buffed('emberTrail')) {
      const n = Math.min(7, Math.ceil(hypot(x - w.coalX, y - w.coalY) / 26));
      for (let j = 0; j <= n; j++) {
        const a = j / Math.max(n, 1);
        const tx = w.coalX + (x - w.coalX) * a, ty = w.coalY + (y - w.coalY) * a;
        if (!g.zone.sees(x, y, tx, ty)) continue;
        g.patch('fire', tx, ty, 18, 2.2, { dmg: base * 0.14, type: 'fire', burn: g.stats.wpn * 0.09 }, 0.55);
      }
    }
    w.coalX = x; w.coalY = y; g.buff('emberTrail', 2);
  }
  if (i === 0 && g.flag('v.brace') && !g.lastIntent.mx && !g.lastIntent.my) {
    const bx = x + c * reach, by = y + s * reach, seen = new Set<number>();
    g.fx({ k: 'post', art: 'stake', x: bx, y: by, r: 18, a: dir });
    g.during(0.75, () => {
      if (hypot(h.x - x, h.y - y) < 18 && h.dead <= 0) strike(g, circle(bx, by, 13), { dmg: base * 0.85, type: 'pierce', push: 180, root: 0.7, poise: 34, far: true }, { seen, from: h });
    });
  }
  if (i === 1 && g.flag('v.butt')) {
    strike(g, circle(x, y, 27), { type: 'blunt', dmg: base * 0.63, push: 215, poise: 22, far: true });
    h.vx -= c * 220; h.vy -= s * 220;
    g.fx({ k: 'stomp', x, y, r: 25, a: dir, type: 'blunt' });
  }
  if (i !== 2) return;
  if (g.flag('v.javelin')) g.shoot({
    team: 'hero', x, y, z: 16, vx: c * 500, vy: s * 500, r: 7, hit: { type: 'pierce', dmg: base * 0.56, push: 50, poise: 16, far: true },
    life: 0.48, pierce: 0, chain: 0, ret: false, look: 'spear', home: 0,
    plant: 6, onEnd: plant,
  });
  if (g.flag('v.quake')) {
    const bx = x + c * 22, by = y + s * 22, seen = new Set<number>();
    for (const delay of [0.22, 0.55, 0.9]) g.after(delay, () => {
      strike(g, circle(bx, by, 58), { type: 'blunt', dmg: base * 0.42, ground: true, poise: 55, far: true }, { seen, from: { x, y } });
      g.fx({ k: 'thud', x: bx, y: by, r: 57, type: 'blunt' });
    });
  }
  if (g.flag('v.gong')) {
    const marked = g.foesNear(x, y, 310).filter(f => f.cds.gong > 0 && f.state !== 'dead').slice(0, 5);
    const seen = new Set<number>();
    for (const f of marked) {
      f.cds.gong = 0;
      strike(g, circle(f.x, f.y, 54), { type: 'blunt', dmg: base * 0.6, poise: 38, far: true }, { seen });
      g.fx({ k: 'bell', x: f.x, y: f.y, r: 55 });
    }
  }
  if (g.flag('v.rubble')) for (let j = -1; j <= 1; j++) {
    const bx = x + c * 88 - s * 42 * j, by = y + s * 88 + c * 42 * j;
    if (g.zone.blocksShot(bx, by)) continue;
    g.lob(x, y, bx, by, 'stone', () => {
      strike(g, circle(bx, by, 27), { type: 'blunt', dmg: base * 0.32, poise: 30, far: true });
      g.fx({ k: 'thud', x: bx, y: by, r: 25, type: 'blunt' });
    });
  }
  if (g.flag('v.satellites')) {
    g.orbs = g.orbs.filter(o => !o.satellite);
    g.orbs.push({ t: 0, life: 4, n: 2, r: 38, hit: { type: 'holy', dmg: base * 0.48, far: true, poise: 16 }, seen: new Map(), fuel: [1, 1], look: 'holy', still: null, satellite: true });
  }
  if (g.flag('v.beacon')) g.summon('decoy', x + c * 84, y + s * 84, 2.4, { type: 'holy', dmg: 0 }, g.stats.hp * 0.15, 'beacon');
}

/** 命中点を結ぶ。倒した敵をもう一度叩かない。 */
export function connect(g: Game, f: Foe): void {
  const w = g.works;
  if (g.buffed('conduit')) {
    const d = hypot(w.lightX - f.x, w.lightY - f.y);
    if (d > 20 && d < 360 && g.zone.sees(w.lightX, w.lightY, f.x, f.y)) {
      const a = Math.atan2(f.y - w.lightY, f.x - w.lightX);
      const ray = line(w.lightX, w.lightY, a, d, 10);
      g.fx({ k: 'ray', x: w.lightX, y: w.lightY, a, r: d, type: 'holy' });
      const seen = new Set([f.id]);
      g.after(0.03, () => strike(g, ray, { type: 'holy', dmg: g.stats.wpn * 0.67, far: true, poise: 12 }, { seen }));
    }
  }
  w.lightX = f.x; w.lightY = f.y; g.buff('conduit', 3);
}
