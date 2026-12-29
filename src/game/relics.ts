// 固有品のうち、死体・建物・過去の一打など別の時点にまたがるもの。
// 足場を変える物も区画を出れば消える。経路地図に一時障害物を焼き込まない。
import { build, type Sprout } from './barricade';
import { runOn } from './ground-path';
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe, Hit } from './types';
import { circle, line, strike } from './combat';
import { hypot } from '../core/math';
import { FOES } from './foes';
import { Keepsakes } from './keepsakes';
import { Hearth } from './hearth';
import { Revenants } from './revenants';
import { Rites } from './rites';
import { Archery } from './archery';
import { wings } from './javelins';
import { Retinue } from './retinue';
import { Earth, collapse } from './earth';
import { Horn } from './horn';
import { Iron } from './iron';
import { Alchemy } from './alchemy';
import { Prayers } from './prayers';
import { UNIQUES } from './uniques';

export interface RelicWall { swung?: boolean; x: number; y: number; dir: number; half: number; time: number; life: number; kind: 'stone' | 'thorns' | 'bars' | 'bolt' | 'piles' }
export interface Blade { x: number; y: number; dir: number; life: number }
export class Relics {
  prayers = new Prayers();
  alchemy = new Alchemy();
  iron = new Iron();
  horn = new Horn();
  earth = new Earth();
  retinue = new Retinue();
  archery = new Archery();
  rites = new Rites();
  dead = new Revenants();
  hearth = new Hearth();
  keeps = new Keepsakes();
  walls: RelicWall[] = [];
  sprout?: Sprout;
  swords: Blade[] = [];
  tolls = 0;
  tick(dt: number): void {
    if (this.walls.length) this.walls = this.walls.filter(w => (w.time += dt) < w.life);
    if (this.swords.length) this.swords = this.swords.filter(s => (s.life -= dt) > 0);
  }
  /** 斜めの鎖や長い射線も、最初に触れた壁を返す。端の外側から壁面を横切る場合も含める。 */
  across(x: number, y: number, x1: number, y1: number, radius = 0): RelicWall | undefined {
    let first: RelicWall | undefined, nearest = Infinity;
    for (const w of this.walls) {
      const half = w.half + radius, depth = 4 + radius;
      const dx = x - w.x, dy = y - w.y;
      if (Math.abs(dx) > half + depth + Math.abs(x1 - x) || Math.abs(dy) > half + depth + Math.abs(y1 - y)) continue;
      const c = Math.cos(w.dir), s = Math.sin(w.dir);
      const u = c * dx + s * dy, v = c * (x1 - w.x) + s * (y1 - w.y);
      const a = c * dy - s * dx, b = c * (y1 - w.y) - s * (x1 - w.x);
      if (u > depth && v > depth || u < -depth && v < -depth || a >= half && b >= half || a <= -half && b <= -half) continue;
      if (Math.abs(u) <= depth && Math.abs(a) < half) {
        // 壁の出現時に重なった者は、反対側へ抜けず、壁に沿うか来た側に戻れる。
        if (Math.abs(v) >= Math.abs(u) && v * u >= 0) continue;
        return w;
      }
      let enter = 0, end = 1;
      if (Math.abs(v - u) > 1e-9) {
        const edge = Math.sign(v - u) * depth;
        enter = Math.max(enter, (-edge - u) / (v - u));
        end = Math.min(end, (edge - u) / (v - u));
      }
      if (Math.abs(b - a) > 1e-9) {
        const edge = Math.sign(b - a) * half;
        enter = Math.max(enter, (-edge - a) / (b - a));
        end = Math.min(end, (edge - a) / (b - a));
      }
      if (enter <= end && enter < nearest) { nearest = enter; first = w; }
    }
    return first;
  }
}

export function relicKill(g: Game, f: Foe, h: Hit): void {
  if (h.far || f.noLoot && !f.horde || f.traits.includes('unquiet') && !f.cds.risen) return;
  const kit = h.kit ?? g.kit, { weapon, stats } = kit;
  const { x, y } = f;
  if (weapon === 'thousand') {
    const store = g.relics.swords;
    if (store.length === 7) store.shift();
    store.push({ x, y, dir: f.hitDir, life: 12 });
    g.fx({ k: 'plant', x, y, a: f.hitDir, text: 'thousand' });
  }
  if (weapon === 'murder' && !FOES[f.kind].nobody && !(g.hero.cds['v.crows'] > 0)) {
    g.hero.cds['v.crows'] = 0.38;
    const dmg = stats.wpn * 0.95;
    g.after(0.19, () => {
      const body = g.bodies.find(b => b.id === f.id && !b.used);
      if (!body) return;
      const skip = new Set<number>();
      for (let n = 0; n < 2; n++) {
        const q = g.nearest(x, y, 235, skip);
        if (!q || g.shots.filter(s => s.look === 'raven').length >= 6) break;
        skip.add(q.id);
        const a = Math.atan2(q.y - y, q.x - x) + (n ? -0.82 : 0.82);
        g.shoot({ team: 'hero', x, y, z: 16, vx: Math.cos(a) * 270, vy: Math.sin(a) * 270, r: 8,
          hit: { kit, dmg, type: 'pierce', far: true, bleed: dmg * 0.17, push: 55, poise: 17 },
          life: 1.25, pierce: 0, chain: 0, ret: false, look: 'raven', home: 0, through: true,
          onTick(_, s) {
            if (q.state !== 'dead' && s.t > 0.06) {
              const dir = Math.atan2(q.y - s.y, q.x - s.x);
              s.vx = Math.cos(dir) * 335; s.vy = Math.sin(dir) * 335;
            }
            s.z = 12 + 23 * Math.sin(Math.min(1, s.t / 0.52) * Math.PI);
          },
        });
      }
      if (skip.size) { g.takeCorpse(body); g.fx({ k: 'crows', x, y, text: 'murder' }); }
    });
  }
}

/** 技一回につき一度だけ。追加で分かれた方向や追撃からは再発動しない。 */
export function relicCast(c: Cast): void {
  const { g, id, x, y, dir, P } = c, kit = P.kit ?? g.kit, wp = kit.stats.wpn, h = g.hero;
  for (const unique of kit.uniques) {
    if (UNIQUES[unique].skill !== id) continue;
    g.fx({ k: 'relic', x, y, a: dir, text: unique });
  }
  g.relics.prayers.cast(c);
  g.relics.iron.cast(c);
  if (id === 'lunge') g.relics.retinue.march(c);
  if (P.f.has('blades')) {
    const swords = g.relics.swords.splice(0);
    for (const [i, blade] of swords.entries()) {
      const dx = x - blade.x, dy = y - blade.y, a = Math.atan2(dy, dx), r = hypot(dx, dy);
      if (r > 520) continue;
      g.after(i * 0.045, () => {
        g.shoot({ team: 'hero', x: blade.x, y: blade.y, z: 14, vx: Math.cos(a) * 610, vy: Math.sin(a) * 610,
          r: 9, hit: { kit, type: 'cut', dmg: wp * 1.1, poise: 14, push: 54, far: true },
          life: Math.max(0.05, r / 610), pierce: 4, chain: 0, ret: false, look: 'sword', home: 0 });
      });
    }
  }
  if (P.f.has('breach')) build(c, 'stone', 39, 54, 2.8);
  if (P.f.has('barrier')) {
    const at = runOn(g, x, y, dir, 206);
    if (at >= 18) g.after(0.045 * Math.floor(Math.max(0, at - 26) / 30), () => build(c, 'piles', at, 69, 2.5));
  }
  if (P.f.has('horn')) g.relics.horn.call(c);
  if (P.f.has('fault')) collapse(c);
  if (P.f.has('sacrifice')) {
    const total = g.relics.tolls;
    g.relics.tolls = (total + 1) % 3;
    if (total === 2) {
      // 質流れの剣。止められたときも実際に踏んだ所で交わり、壁裏に届かない。
      const act = h.act;
      g.after(0.12, () => {
        if (h.act !== act || h.dead > 0) return;
        for (const sign of [-1, 1]) {
          const d = dir + sign * Math.PI / 4, bx = h.x - Math.cos(d) * 58, by = h.y - Math.sin(d) * 58;
          strike(g, line(bx, by, d, 116, 13), { kit, type: 'cut', dmg: wp * 2.2, far: true, bleed: wp * 0.25, poise: 26 }, { from: h });
          g.fx({ k: 'pawn', art: 'copperEdge', x: bx, y: by, r: 116, a: d, type: 'cut' });
        }
      });
    } else {
      g.gainSpirit(6); g.buff('credit', 2.3);
    }
  }
  if (P.f.has('wings')) wings(c);
}

/** 棺貫き。抜いた穴の周りにいた者にも釘が当たる。 */
export function relicWound(g: Game, f: Foe, hit: Hit): void {
  g.relics.prayers.hit(g, f, hit);
  if (hit.basic) g.relics.rites.tug(g, f);
  if (hit.bowshot !== undefined) g.relics.archery.hit(g, f, hit);
  if (hit.far || !hit.skill) return;
  const kit = hit.kit ?? g.kit;
  if (hit.skill === 'pierce' && kit.statFlags.staple && !(f.cds.staple > 0)) {
    f.cds.staple = 2.2;
    const x = f.x, y = f.y, dmg = 0.75 * kit.stats.wpn, a = f.hitDir;
    g.fx({ k: 'nail', art: 'coffinNail', x, y, a });
    g.after(0.7, () => {
      strike(g, circle(x, y, 38), { kit, dmg, type: 'pierce', far: true, root: 0.75, poise: 15 });
      g.fx({ k: 'nailpull', art: 'nailHole', x, y, a });
    });
  }
}
