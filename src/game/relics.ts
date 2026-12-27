// 固有品のうち、死体・建物・過去の一打など別の時点にまたがるもの。
// 足場を変える物も区画を出れば消える。経路地図に一時障害物を焼き込まない。
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe, Hit } from './types';
import { arc, circle, line, ring, strike } from './combat';
import { hypot } from '../core/math';
import { FOES } from './foes';
import { Alchemy } from './alchemy';
import { Prayers } from './prayers';
import { UNIQUES } from './uniques';

export interface RelicWall { x: number; y: number; dir: number; half: number; time: number; life: number; kind: 'stone' | 'thorns' | 'bars' }
export interface Blade { x: number; y: number; dir: number; life: number }
export class Relics {
  prayers = new Prayers();
  alchemy = new Alchemy();
  walls: RelicWall[] = [];
  swords: Blade[] = [];
  tolls = 0;
  tick(dt: number): void {
    if (this.walls.length) this.walls = this.walls.filter(w => (w.time += dt) < w.life);
    if (this.swords.length) this.swords = this.swords.filter(s => (s.life -= dt) > 0);
  }
  across(x: number, y: number, x1: number, y1: number, radius = 0): RelicWall | undefined {
    for (const w of this.walls) {
      if (Math.abs(w.x - x) + Math.abs(w.y - y) > (w.half + radius) * 2 + 28) continue;
      const c = Math.cos(w.dir), s = Math.sin(w.dir);
      const u = c * (x - w.x) + s * (y - w.y), v = c * (x1 - w.x) + s * (y1 - w.y);
      // 壁が立った瞬間に中にいた敵を閉じ込めない。
      if (Math.abs(v) >= Math.abs(u) && v * u >= 0 || Math.min(Math.abs(u), Math.abs(v)) > radius + 4 && v * u > 0) continue;
      if (Math.abs(c * (y1 - w.y) - s * (x1 - w.x)) < w.half + radius) return w;
    }
    return undefined;
  }
}

function build(c: Cast, kind: RelicWall['kind'], d: number, half: number, life: number): void {
  const { g, dir } = c;
  const p = g.aimPoint(c.x + Math.cos(dir) * d, c.y + Math.sin(dir) * d, 150);
  const w = { x: p.x, y: p.y, dir, kind, half, life, time: 0 };
  // 同じ品の壁は次の一枚を立てるまで。道を完全に閉ざせない。
  g.relics.walls = g.relics.walls.filter(b => b.kind !== kind);
  g.relics.walls.push(w);
  g.fx({ k: 'wallrise', x: w.x, y: w.y, a: dir, r: half, text: kind });
  if (kind !== 'stone') {
    const pikes = line(w.x + Math.sin(dir) * half, w.y - Math.cos(dir) * half, dir + Math.PI / 2, half * 2, 14);
    const seen = new Set<number>();
    g.during(life, () => {
      if (!g.relics.walls.includes(w)) return;
      strike(g, pikes, { type: 'pierce', dmg: g.stats.wpn, push: kind === 'bars' ? 0 : 110, bleed: kind === 'thorns' ? g.stats.wpn * 0.2 : 0, root: kind === 'bars' ? 1.1 : 0, poise: 28, far: true }, { seen, from: w });
    });
  }
}

export function relicKill(g: Game, f: Foe, h: Hit): void {
  if (h.far || f.noLoot && !f.horde || f.traits.includes('unquiet') && !f.cds.risen) return;
  const weapon = g.gear.weapon?.unique;
  const { x, y } = f;
  if (weapon === 'thousand') {
    const store = g.relics.swords;
    if (store.length === 7) store.shift();
    store.push({ x, y, dir: f.hitDir, life: 12 });
    g.fx({ k: 'plant', x, y, a: f.hitDir, text: 'thousand' });
  }
  if (weapon === 'murder' && !FOES[f.kind].nobody && !(g.hero.cds['v.crows'] > 0)) {
    g.hero.cds['v.crows'] = 0.38;
    const dmg = g.stats.wpn * 0.95;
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
          hit: { dmg, type: 'pierce', far: true, bleed: dmg * 0.17, push: 55, poise: 17 },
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

/** 再び刺さった穂先を指定した時だけ渡る。隔壁を飛ばしたり、足場のない地点へ飛んだりしない。 */
export function crossToSpear(c: Cast): boolean {
  const { g, ax, ay } = c, h = g.hero;
  if (!c.P.f.has('warp') || !c.first) return false;
  const spear = g.stuck.filter(s => hypot(s.x - ax, s.y - ay) <= 50 && hypot(s.x - h.x, s.y - h.y) <= 365)
    .sort((a, b) => hypot(a.x - ax, a.y - ay) - hypot(b.x - ax, b.y - ay))[0];
  if (!spear || !g.zone.sees(h.x, h.y, spear.x, spear.y)) return false;
  const p = g.zone.near(spear.x, spear.y, 5, 24);
  if (!g.zone.passes(p.x, p.y, 4) || !g.zone.sees(h.x, h.y, p.x, p.y)) return false;
  g.stuck.splice(g.stuck.indexOf(spear), 1);
  const d = hypot(h.x - p.x, h.y - p.y), a = Math.atan2(p.y - h.y, p.x - h.x);
  g.fx({ k: 'ferry', x: h.x, y: h.y, a, r: d, text: 'farecoin' });
  strike(g, line(h.x, h.y, a, d, 12), { type: 'pierce', dmg: g.stats.wpn * 2.1, poise: 32, skill: 'hurl' });
  h.x = p.x; h.y = p.y; h.ghost = Math.max(h.ghost, 0.18);
  h.cds.hurl = Math.max(h.cds.hurl, 0.65);
  g.fx({ k: 'pullout', art: 'recall', x: h.x, y: h.y });
  return true;
}

/** 技一回につき一度だけ。追加で分かれた方向や追撃からは再発動しない。 */
export function relicCast(c: Cast): void {
  const { g, id, x, y, ax, ay, dir, P } = c, wp = g.stats.wpn, h = g.hero;
  for (const it of Object.values(g.gear)) {
    if (!it?.unique || UNIQUES[it.unique].skill !== id) continue;
    g.fx({ k: 'relic', x, y, a: dir, text: it.unique });
  }
  g.relics.prayers.cast(c);
  if (P.f.has('blades')) {
    const swords = g.relics.swords.splice(0);
    for (const [i, blade] of swords.entries()) {
      const dx = x - blade.x, dy = y - blade.y, a = Math.atan2(dy, dx), r = hypot(dx, dy);
      if (r > 520) continue;
      g.after(i * 0.045, () => {
        g.shoot({ team: 'hero', x: blade.x, y: blade.y, z: 14, vx: Math.cos(a) * 610, vy: Math.sin(a) * 610,
          r: 9, hit: { type: 'cut', dmg: wp * 1.1, poise: 14, push: 54, far: true },
          life: Math.max(0.05, r / 610), pierce: 4, chain: 0, ret: false, look: 'sword', home: 0 });
      });
    }
  }
  if (P.f.has('breach')) build(c, 'stone', 39, 54, 2.8);
  if (P.f.has('hedge')) build(c, 'thorns', 78, 62, 2.1);
  if (P.f.has('barrier')) build(c, 'bars', Math.min(hypot(ax - x, ay - y), 145), 69, 2.5);
  if (P.f.has('horn')) {
    for (const sign of [-1, 1]) {
      const a = dir + sign * 1.65, angle = a + Math.PI;
      const px = x + Math.cos(a) * 114, py = y + Math.sin(a) * 114;
      const seen = new Set<number>();
      for (let i = 0; i < 8; i++) g.after(0.14 + i * 0.055, () => {
        const bx = px + Math.cos(angle) * i * 25, by = py + Math.sin(angle) * i * 25;
        if (!g.zone.sees(x, y, bx, by)) return;
        if (i === 0) g.fx({ k: 'phantom', art: 'chargeLine', x: bx + Math.cos(angle) * 88, y: by + Math.sin(angle) * 88, a: angle, n: sign });
        strike(g, circle(bx, by, 25), { type: 'blunt', dmg: wp * 1.2, far: true, push: 90, poise: 35 }, { seen });
      });
    }
  }
  if (P.f.has('barred')) {
    // 鎖の内側は動ける。外へ出ようとした相手だけを捕まえる。
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) g.after(0.28 + i * 0.39, () => {
      strike(g, ring(x, y, 79, 58), { type: 'blunt', dmg: wp * 0.8, root: 1.3, poise: 32, far: true }, { seen });
      g.fx({ k: 'ring', x, y, r: 72, type: 'blunt' });
    });
  }
  if (P.f.has('fault')) {
    // 最初の二筋は裂け目の両端。最後に、立っていた地面ごと中央へ崩れる。
    const seen = new Set<number>();
    for (let i = 0; i < 6; i++) g.after(0.44 + i * 0.045, () => {
      const px = x + Math.cos(dir) * (36 + i * 30), py = y + Math.sin(dir) * (36 + i * 30);
      if (!g.zone.sees(x, y, px, py)) return;
      strike(g, circle(px, py, 45), { type: 'blunt', dmg: wp * 1.8, poise: 54, ground: true, push: -180, far: true }, { seen });
      g.fx({ k: 'slam', art: 'hewn', x: px, y: py, a: dir, r: 40, type: 'blunt' });
    });
  }
  if (P.f.has('sacrifice')) {
    const total = g.relics.tolls;
    g.relics.tolls = (total + 1) % 3;
    if (total === 2) {
      // 質流れの剣。三度目の踏み込みで残る二筋の切り口が交わる。
      for (const sign of [-1, 1]) {
        const d = dir + sign * 0.88, bx = x + Math.cos(dir) * 68 - Math.cos(d) * 58, by = y + Math.sin(dir) * 68 - Math.sin(d) * 58;
        g.after(0.18, () => {
          strike(g, line(bx, by, d, 116, 13), { type: 'cut', dmg: wp * 2.2, far: true, bleed: wp * 0.25, poise: 26 });
          g.fx({ k: 'ray', x: bx, y: by, r: 116, a: d, type: 'cut' });
        });
      }
    } else g.gainSpirit(6);
  }
  if (P.f.has('pyrewalk')) {
    g.after(0.42, () => {
      const dx = h.x - x, dy = h.y - y, d = hypot(dx, dy), a = Math.atan2(-dy, -dx);
      if (d < 12) return;
      const bx = h.x, by = h.y, seen = new Set<number>();
      for (let i = 0; i <= 6; i++) g.after(i * 0.055, () => {
        const px = bx - dx * i / 6, py = by - dy * i / 6;
        if (g.zone.blocksShot(px, py)) return;
        strike(g, circle(px, py, 37), { type: 'fire', dmg: wp * 1.2, push: 160, poise: 20, far: true }, { seen, from: { x: bx, y: by } });
        g.fx({ k: 'blast', x: px, y: py, r: 32, a, type: 'fire' });
      });
    });
  }
  if (P.f.has('closeBells')) {
    for (const sign of [-1, 1]) {
      const a = dir + sign * Math.PI / 2;
      const p = g.zone.near(ax + Math.cos(a) * 118, ay + Math.sin(a) * 118, 5);
      g.summon('shade', p.x, p.y, 14 * P.dur, { dmg: wp, type: 'holy', poise: 22 }, g.stats.hp * 0.34);
      g.fx({ k: 'shaderise', art: 'warden', x: p.x, y: p.y });
    }
  }
  if (P.f.has('wings')) {
    for (const sign of [-1, 1]) {
      const a = dir + sign * 1.1;
      g.shoot({ team: 'hero', x, y, z: 14, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, r: 5,
        hit: { dmg: wp * 1.2, type: 'pierce', poise: 12, far: true }, look: 'knife', life: 0.55, pierce: 2, ret: false, home: 0, chain: 0 });
    }
  }
  if (P.f.has('ironTide')) {
    const seen = new Set<number>();
    for (let i = 0; i < 5; i++) g.after(0.48 + i * 0.085, () => {
      const r = (5 - i) * 42;
      strike(g, ring(x, y, r + 18, r - 24), { type: 'blunt', dmg: wp * 1.1, far: true, push: -225, poise: 26 }, { seen });
      g.fx({ k: 'ring', x, y, r, type: 'blunt' });
    });
  }
}

/** 墓門の閂。回避した線上の攻撃を切る。回避を連打しても一本だけ。 */
export function boltDoor(g: Game, x: number, y: number): void {
  if (!g.flag('latch') || g.hero.cds['v.latch'] > 0) return;
  const h = g.hero;
  g.hero.cds['v.latch'] = 3;
  g.after(0.29, () => {
    if (h.dead > 0) return;
    const d = hypot(h.x - x, h.y - y);
    if (d < 12) return;
    const a = Math.atan2(h.y - y, h.x - x);
    const centre = { x: (x + h.x) / 2, y: (y + h.y) / 2 };
    g.relics.walls = g.relics.walls.filter(w => w.kind !== 'bars');
    g.relics.walls.push({ ...centre, dir: a + Math.PI / 2, half: d / 2, time: 0, life: 1.3, kind: 'bars' });
    g.fx({ k: 'wallrise', ...centre, r: d / 2, a: a + Math.PI / 2, text: 'bars' });
  });
}

/** 棺貫き。抜いた穴の周りにいた者にも釘が当たる。 */
export function relicWound(g: Game, f: Foe, hit: Hit): void {
  g.relics.prayers.hit(g, f, hit);
  if (hit.far || !hit.skill) return;
  if (hit.skill === 'pierce' && g.flag('staple') && !(f.cds.staple > 0)) {
    f.cds.staple = 2.2;
    const x = f.x, y = f.y;
    g.after(0.7, () => {
      strike(g, arc(x, y, f.hitDir, 38, 6.3), { dmg: g.stats.wpn * 0.75, type: 'pierce', far: true, root: 0.75, poise: 15 });
      g.fx({ k: 'pullout', art: 'recall', x, y });
    });
  }
}
