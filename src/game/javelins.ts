// 地面に刺さった槍と飛んでいる槍を別々に数えると、連打で余計な一投が出る。
// 戻す操作が見込んでいる本数は手を離れてから手元へ向き直るまで。
import type { Game } from './game';
import type { Cast, Params } from './skills';
import type { Hit, Shot } from './types';
import { liftShot } from './flight';
import { line, strike } from './combat';
import { hypot } from '../core/math';

type Point = { x: number; y: number };
export function quiver(g: Game, P: Params): { n: number; max: number } {
  let n = g.stuck.length;
  for (const s of g.shots) if (s.plant) n++;
  const max = P.f.has('tether') ? 6 : 3;
  return { n: Math.min(n, max), max };
}

export const RECALL = 2.4;
export const TIED_IN = 0.6, FERRY = 0.9, FERRY_WAIT = 0.65;

export function nextThrow(g: Game, P: Params, first: boolean, aim?: Point) {
  const { n, max } = quiver(g, P), tied = P.f.has('tether');
  // 銅貨の印がある時は、六本揃っていてもその一本を抜きに行く。
  if (first && P.f.has('warp') && g.stuck.length) {
    const target = aim ?? g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340);
    const passage = passageTo(g, target.x, target.y);
    if (passage) return { count: 1, tied, back: false, passage };
  }
  const back = first && n >= max;
  const count = back ? max : !tied ? 1 : first ? Math.min(3, max - n) : 3;
  return { count, tied, back, passage: undefined };
}

/** 通常攻撃の「ジャベリン」でも同じ槍として扱う。寿命だけが短い。 */
export function plant(g: Game, s: Shot): void {
  if (g.hero.dead > 0) return;
  const dir = Math.atan2(s.vy, s.vx);
  const max = g.gear.hands?.unique === 'tether' ? 6 : 3;
  while (g.stuck.length >= max) g.stuck.shift();
  g.stuck.push({ x: s.x, y: s.y, dir, t: s.plant ?? 6, shadow: s.look === 'shadowSpear' });
  g.fx({ k: 'haft', x: s.x, y: s.y, a: dir });
}

function passageTo(g: Game, ax: number, ay: number) {
  const h = g.hero;
  let closest = 50, aim: Point | undefined;
  for (const p of g.stuck) {
    const d = hypot(p.x - ax, p.y - ay);
    if (d > closest || hypot(p.x - h.x, p.y - h.y) > 365 || !g.zone.sees(h.x, h.y, p.x, p.y)) continue;
    aim = p; closest = d;
  }
  if (!aim) return;
  const p = g.zone.near(aim.x, aim.y, 5, 24);
  if (g.zone.passes(p.x, p.y, 4) && g.zone.sees(h.x, h.y, p.x, p.y)) return { spear: aim, p };
}

export function crossing(g: Game, ax: number, ay: number): Point | undefined {
  return passageTo(g, ax, ay)?.spear;
}

function crossToSpear(c: Cast, hit: Hit, { spear, p }: { spear: Point; p: Point }): void {
  const { g } = c, h = g.hero;
  g.stuck = g.stuck.filter(s => s !== spear);
  const d = hypot(h.x - p.x, h.y - p.y), a = Math.atan2(p.y - h.y, p.x - h.x);
  g.fx({ k: 'ferry', x: h.x, y: h.y, a, r: d, text: 'farecoin' });
  strike(g, line(h.x, h.y, a, d, 12 * c.P.area), { ...hit, dmg: hit.dmg * FERRY, poise: 32 });
  g.placeHero(p); h.ghost = Math.max(h.ghost, 0.18);
  h.cds.hurl = Math.max(h.cds.hurl, FERRY_WAIT);
  g.fx({ k: 'pullout', art: 'recall', x: h.x, y: h.y });
}

const motion = (p: Point, q: Point, speed: number, r: number, hit: Hit) => {
  const a = Math.atan2(q.y - p.y, q.x - p.x);
  return { team: 'hero' as const, x: p.x, y: p.y, z: 12, vx: speed * Math.cos(a), vy: speed * Math.sin(a), r, hit,
    life: Math.max(0.01, hypot(p.x - q.x, p.y - q.y) / speed), pierce: 99, chain: 0, ret: false, look: 'spear', home: 0 };
};

/** 手甲は狙った点に集め、束になって戻る。離れた敵を引っかけた所から、別の列へ歩いて通せる。 */
function recall(c: Cast, hit: Hit): void {
  const { g } = c, all: Point[] = g.stuck.splice(0);
  g.shots = g.shots.filter(s => {
    if (!s.plant) return true;
    all.push(s); return false;
  });
  const tied = c.P.f.has('tether'), aim = tied ? { x: c.ax, y: c.ay } : g.hero;
  const seen = [new Set<number>(), new Set<number>()];
  let wait = 0, caught = 0;
  const limit = tied ? 6 : 3;
  for (const [i, p] of all.slice(-limit).entries()) {
    g.fx({ k: 'pullout', art: 'recall', x: p.x, y: p.y });
    const shot = g.shoot(motion(p, aim, 760, 9 * c.P.area, tied ? { ...hit, dmg: hit.dmg * TIED_IN, push: 34 } : hit));
    if (!tied) { shot.back = true; shot.life += 0.32; continue; }
    // 同じ敵の頭上に六本をまとめても、左右一度ずつまで。
    shot.seen = seen[i % 2];
    shot.onEnd = (_g, s) => { if (hypot(s.x - aim.x, s.y - aim.y) <= 16) caught++; };
    wait = Math.max(wait, shot.life);
  }
  if (!tied) return;
  g.fx({ k: 'gather', art: 'knot', x: aim.x, y: aim.y });
  g.after(wait + 0.064, () => {
    if (g.hero.dead > 0 || !caught) return;
    const shot = g.shoot({ ...motion(aim, g.hero, 615, 14 * c.P.area, { ...hit, dmg: hit.dmg * (0.76 + 0.14 * caught), bypass: true, poise: 61, push: 265 }),
      look: 'boundSpears' });
    shot.back = true; shot.life += 0.64;
    g.fx({ k: 'bundle', art: 'breakCord', x: aim.x, y: aim.y });
  });
}

export function hurl(c: Cast, out: Hit, returning: Hit): void {
  const { g, P } = c;
  const { count, back, passage } = nextThrow(g, P, c.first, { x: c.ax, y: c.ay });
  if (passage) { crossToSpear(c, returning, passage); return; }
  if (back) { recall(c, returning); return; }
  // 残り一、二本でも投げられる。追加詠唱は影だけで、槍そのものは増やさない。
  // 近くで三本とも当て続けるより、行きで列を広く刺し、束ねる一点を選んで仕留める。
  let seen: Set<number> | undefined;
  for (let i = 0; i < count; i++) {
    const a = c.dir + (i - (count - 1) / 2) * 0.235, x = Math.cos(a), y = Math.sin(a);
    const shot = g.shoot({ team: 'hero', x: c.x + x * 10, y: c.y + y * 10, z: 13, vx: 620 * x, vy: 620 * y, r: 7 * P.area,
      hit: out, life: 0.55, pierce: P.pierce, chain: 0, ret: false,
      look: 'spear', home: P.home, ...(c.first ? { plant: 12, onEnd: plant } : {}) });
    liftShot(shot, c.sight);
    if (seen) shot.seen = seen;
    else seen = shot.seen;
  }
}


/** 鳥影の靴。足を離れた羽根は、着地の瞬間に狙っていた一点で交わる。 */
export function wings(c: Cast): void {
  const { g, dir, x, y } = c, h = g.hero, act = h.act;
  const base = g.power('pierce', 'spear', ['shot'], c.P.kit) * c.k;
  const left = new Set<number>(), right = new Set<number>();
  let done = false;
  for (const side of [-1, 1]) {
    const a = dir + side * 1.2, own = side < 0 ? left : right, across = side < 0 ? right : left;
    let turned = false, flight = 0;
    g.shoot({ team: 'hero', x, y, z: 12, vx: Math.cos(a) * 368, vy: Math.sin(a) * 368, r: 6,
      hit: { kit: c.P.kit, dmg: base * 1.19, type: 'pierce', poise: 12, far: true,
        onHit(_, f) {
          own.add(f.id);
          if (done || !across.has(f.id) || h.dead > 0 || h.act?.skill === 'vault' && h.act !== act) return;
          h.cds.vault = Math.min(h.cds.vault, 0.12);
          g.fx({ k: 'pinion', art: 'pairedWings', x: f.x, y: f.y, a: dir });
          done = true;
        } },
      look: 'pinion', life: 0.85, pierce: 3, ret: false, home: 0, chain: 0,
      onTick(_, s) {
        if (!turned) {
          // 速い槍でも遅い槍でも、二枚が折り返す合図は足の接地。
          if (act && h.act === act && h.z > 0) {
            s.z = 12 + 20 * Math.sin(Math.min(1, s.t / 0.2) * Math.PI / 2);
            return;
          }
          const aim = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 378);
          const d = Math.max(0.15, hypot(aim.x - s.x, aim.y - s.y) / 645);
          s.vx = (aim.x - s.x) / d; s.vy = (aim.y - s.y) / d;
          flight = d;
          s.life = s.t + flight + 0.075;
          turned = true;
        }
        s.z = 11 + 21 * Math.max(0, (s.life - s.t - 0.075) / flight);
      } });
  }
}
