// 近接武器の細工。振る前の間合い、当たる相手、振った後の地面の三か所で働く。
import { contact as blocksPath } from './shot-path';
import type { Game } from './game';
import type { Act, Foe, Hit } from './types';
import { arc, circle, inShape, line, stagger, strike } from './combat';
import { hypot } from '../core/math';
import { GIANTS } from './giants';
import { FOES } from './foes';
import { freeFraction } from './ground-path';
import { canImpact } from './impact';
import { handling } from './handling';
import type { Swing } from './weapons';

const large = (f: Foe): boolean => f.rank === 3 || f.r >= 15 || f.scale >= 1.7;
/** 薙ぎ払って運べる体。足の細い巨人は通路に入れるが、引きずれる重さではない。 */
export const movable = (f: Foe): boolean => f.rank < 3 && !GIANTS[f.kind] && !FOES[f.kind].rooted && f.r < 23;
/** 広い道に立つ巨体も、根や旗も通常の群れに配置できる。雑兵を即座に仕留める手からは外す。 */
export const rankAndFile = (f: Foe): boolean => f.rank === 0 && movable(f);
export const driveFoe = (f: Foe, dir: number, speed: number): void => {
  const k = speed * (f.rank === 2 ? 0.36 : f.rank === 1 ? 0.7 : 1);
  f.vx = Math.cos(dir) * k; f.vy = Math.sin(dir) * k;
  // 鉤や返しで引く向きは一打の押す力とは別に決まる。手前の杭へ引きずり込む時も深く刺さる。
  if (f.horde && k > 60) f.driven = 0.64;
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

export function shieldBlow(g: Game, a: Act): void {
  const { x, y } = g.hero, { dir } = a;
  if (g.zone === g.homeZone) a.supply = { spent: false };
  strike(g, arc(x, y, dir, 46, 2), { supply: a.supply, type: 'blunt', dmg: g.stats.wpn * 0.8, far: true, poise: 48, stop: 2 });
  g.fx({ k: 'cone', art: 'retort', x, y, a: dir, r: 46, type: 'blunt' });
}

export function readyBlow(g: Game, i: number, dir: number, reach: number, hit: Hit): number {
  const h = g.hero, { x, y } = h;
  if (i === 2 && g.flag('v.spit')) {
    hit.push = 300;
    reach *= 2;
    const wall = blocksPath(g,'hero',x,y,Math.cos(dir)*reach,Math.sin(dir)*reach);
    if (wall) reach = hypot(wall.x-x,wall.y-y);
  }
  if (i === 1 && g.flag('v.hook')) { hit.push = 0; reach *= 1.4; }
  if (g.flag('v.load') && !(h.cds['v.load'] > 0)) {
    const swat = arc(x, y, dir, 85, 2.45);
    hit.poise = (hit.poise ?? 0) * 2;
    g.shots = g.shots.filter(s => {
      if (s.team !== 'foe' || s.z > 30 + s.r || !inShape(swat, s.x, s.y, s.r) || blocksPath(g, 'foe', s.x, s.y, x-s.x, y-s.y)) return true;
      g.fx({ k: 'clang', art: 'cutQuill', x: s.x, y: s.y, a: Math.atan2(s.y-y, s.x-x), z: s.z });
      return false;
    });
    g.fx({ k: 'cone', art: 'clearBlades', x, y, a: dir, r: 85, type: 'cut' });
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
  const k = g.hero, kit = h.kit ?? g.kit;
  if (h.pin && large(f)) h = { ...h, poise: (h.poise ?? 0) + 68 };
  if (kit.statFlags['v.wallop'] && (h.push ?? 0) >= 0) h = { ...h, push: Math.min(560, (h.push ?? 0) + 170) };
  if (h.basic && kit.statFlags['v.quarry']) {
    if (!(f.cds.shatter > 0)) g.fx({ k: 'clang', x: f.x, y: f.y, z: 16, a: dir });
    f.cds.shatter = 3;
  }
  if (kit.statFlags['v.giant'] && large(f) && Math.cos(dir - f.heading) > -0.25) {
    h = { ...h, slow: 1.6, unbalance: f.id, poise: (h.poise ?? 0) + 24 };
    g.fx({ k: 'thud', text: 'giant', x: f.x, y: f.y, a: dir, r: 18, type: 'blunt' });
  }
  if (!h.basic) return h;
  if (h.step === 1 && kit.statFlags['v.butt'] && hypot(f.x-k.x,f.y-k.y) <= f.r + 27) {
    h = { ...h, push: (h.push ?? 0) + 215, poise: (h.poise ?? 0) + 22 };
  }
  if (h.step === 0 && kit.statFlags['v.disarm'] && f.state === 'act' && f.poseT < f.poseHit) {
    if (!rankAndFile(f)) h = { ...h, unbalance: f.id, poise: (h.poise ?? 0) + 48 };
    else if (!(f.cds.disarm > 0)) {
      stagger(g, f, 0.55); f.cds.disarm = 2.5;
      g.fx({ k: 'clang', x: f.x, y: f.y, z: 16, a: dir });
    }
  }
  if (h.step === 2 && kit.statFlags['v.cleave'] && f.state === 'stagger') {
    if (rankAndFile(f)) { f.hp = Math.min(f.hp, 1); g.fx({ k: 'execute', x: f.x, y: f.y, a: dir }); }
    else h = { ...h, bleed: (h.bleed ?? 0) + kit.stats.wpn * 0.6 };
  }
  if (kit.statFlags['v.harpoon'] && hypot(f.x - k.x, f.y - k.y) < 44) h = { ...h, bleed: (h.bleed ?? 0) + kit.stats.wpn * 0.22 };
  return h;
}

export function struck(g: Game, f: Foe, hit: Hit): void {
  if (hit.far || hit.quiet || f.hp <= 0) return;
  const h = g.hero, kit = hit.kit ?? g.kit, d = hypot(h.x - f.x, h.y - f.y), a = Math.atan2(f.y - h.y, f.x - h.x);
  if (hit.skill && kit.statFlags['v.snatch'] && d > 62) {
    if (movable(f)) driveFoe(f, a + Math.PI, Math.min(520, (d - 25) * 7));
    else f.mark = Math.max(f.mark, 3);
  }
  if (hit.basic) {
    const dir = h.act?.dir ?? h.aim;
    if (kit.statFlags['v.gong'] && hit.step === 0) f.cds.gong = 2.7;
    if (!movable(f)) return;
    if (hit.step === 1 && kit.statFlags['v.hook']) {
      const x = h.x + Math.cos(dir) * 32 - f.x, y = h.y + Math.sin(dir) * 32 - f.y;
      driveFoe(f, Math.atan2(y, x), Math.min(500, hypot(x, y) * 7.5));
    }
    if (kit.statFlags['v.harpoon'] && d >= 44) driveFoe(f, a + Math.PI, (d - 23) * 7);
    if (hit.step === 2 && kit.statFlags['v.spit']) driveFoe(f, dir, kit.statFlags['v.wallop'] ? 480 : 355);
    if (hit.step === 2 && kit.statFlags['v.toss']) {
      driveFoe(f, hit.scatter ? Math.atan2(f.y - hit.scatter.y, f.x - hit.scatter.x) : hit.drive ?? a, 465);
      f.thrown = hit.toss ?? { kit, seen: new Set([f.id]) }; f.cds.toss = 0.36;
    }
    if (hit.step === 0 && kit.statFlags['v.batter']) {
      const { mx, my } = g.lastIntent;
      if (mx * Math.cos(dir) + my * Math.sin(dir) > 0.5 * hypot(mx, my)) {
        driveFoe(f, dir + (Math.sin(a - dir) < 0 ? -1.32 : 1.32), 390);
      }
    }
  }
  if (movable(f) && (hit.pin || kit.statFlags['v.wallop']) && canImpact(f, !!hit.pin)) {
    f.wallHit = { kit, dmg: kit.stats.wpn * 0.9, pin: !!hit.pin };
    f.cds.impact = 0.38;
  }
}

export function aftermath(g: Game, i: number, dir: number, base: number): void {
  const h = g.hero, { x, y } = h, c = Math.cos(dir), s = Math.sin(dir), w = g.works;
  if (g.flag('v.trail') && g.gear.weapon && g.zone.pass(x,y)) {
    if (g.buffed('emberTrail') && w.coalBlade === g.gear.weapon.id) {
      const dx = w.coalX-x, dy = w.coalY-y, d = hypot(dx,dy);
      // 新しい一振りの足元から火花が戻る。転移や舟で離れた岸を一面の火にしない。
      const reach = Math.min(1,520/Math.max(1,d));
      const end = reach * freeFraction(g,x,y,dx*reach,dy*reach,true);
      const n = Math.ceil(d*end/26);
      const fire: Hit = { kit:g.kit, dmg:base*0.14, type:'fire', burn:g.stats.wpn*0.09, ground:true };
      for (let j=0; j<=n; j++) {
        const u = j*end/Math.max(n,1);
        g.patch('fire', x+dx*u, y+dy*u, 18, 2.2, fire, 0.55);
      }
    }
    w.coalX = x; w.coalY = y; w.coalDir = dir; w.coalBlade = g.gear.weapon.id; g.buff('emberTrail', 2);
  }
  if (i !== 2) return;
  if (g.flag('v.satellites')) {
    g.orbs = g.orbs.filter(o => !o.satellite);
    g.orbs.push({ t: 0, life: 4, n: 2, r: 48, heading: dir,
      hit: { kit:g.kit, type: 'holy', dmg: base * 0.48, far: true, poise: 16 },
      seen: new Map(), fuel: [1, 1], look: 'holy', still: null, satellite: true });
  }
  if (g.flag('v.beacon')) g.summon('decoy', x + c * 84, y + s * 84, 2.4, { type: 'holy', dmg: 0 }, g.stats.hp * 0.15, 'beacon');
}

/** 射線上の二点を結ぶ。分かれた弾も貫いた弾も最初の点から糸を張るので、
 * 三人を貫いた時は一人目と三人目の間で二人目が焼ける。 */
export function connect(g: Game, f: Foe, kit = g.kit, spool?: Hit['spool']): void {
  const w = g.works;
  const at = { x:f.x, y:f.y, id:f.id };
  const old = g.buffed('conduit') ? { x:w.lightX, y:w.lightY, id:w.lightFoe } : undefined;
  const start = spool ? (spool.start ??= old ?? at) : old;
  w.lightX = at.x; w.lightY = at.y; w.lightFoe = f.id; g.buff('conduit', 3);
  if (!start || start.id === at.id || (spool && spool.count >= 3)) return;
  const dx = at.x - start.x, dy = at.y - start.y, d = hypot(dx,dy);
  if (d <= 20 || d >= 360 || !g.zone.sees(start.x,start.y,at.x,at.y)) return;
  const a = Math.atan2(dy,dx), ray = line(start.x,start.y,a,d,10);
  if (spool) spool.count++;
  g.fx({ k: 'ray', art: 'filament', x:start.x, y:start.y, z:11, a, r:d, n:11, type:'holy' });
  g.after(0.03, () => {
    if (!g.zone.sees(start.x,start.y,at.x,at.y)) return;
    const hit: Hit = { type:'holy', kit, dmg:kit.stats.wpn*0.67, far:true, poise:12 };
    const crossed = strike(g, ray, hit, { seen: spool?.burnt, allow(q) {
      if (q.id === start.id || q.id === at.id || q.cds.thread > 0) return false;
      const t = (q.x-start.x)*dx + (q.y-start.y)*dy;
      return t > 0 && t < d*d;
    } });
    for (const q of crossed) q.cds.thread = 0.18;
  });
}
