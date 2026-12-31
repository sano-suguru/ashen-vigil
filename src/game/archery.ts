// 猟具。罠の歯は一度しか外へ出ない。矢が届いた瞬間の敵を目印にし、後から武器を持ち替えても向きが変わらない。
import type { Game } from './game';
import type { Cast } from './skills';
import type { AttackKit, Foe, Hit } from './types';
import { woundHeight } from './foes';
import { strike, circle } from './combat';
import { movable } from './weapon-tech';
import { hypot } from '../core/math';

type Site = { x: number; y: number };
interface Tooth { f: Foe; r: number; t: number; hit: Hit }
interface Cloud { f: Foe | null; origin: Site; r: number; t: number }

export class Archery {
  teeth: Tooth[] = [];
  cloud: Cloud | null = null;

  tick(g: Game, dt: number): void {
    if (g.hero.dead > 0) { this.teeth.length = 0; this.cloud = null; return; }
    if (this.teeth.length) this.teeth = this.teeth.filter(q => q.f.hp > 0 && (q.t -= dt) > 0);
    if (this.cloud) {
      const q = this.cloud;
      if ((q.t -= dt) <= 0) { this.cloud = null; return; }
      const f = q.f;
      if (f && (f.hp <= 0 || f.hidden || f.state === 'sleep' || hypot(f.x - g.hero.x, f.y - g.hero.y) > 645)) {
        q.f = null; q.origin = g.hero;
        g.fx({ k: 'wispBack', x: g.hero.x, y: g.hero.y });
      }
    }
  }

  /** 一斉射撃では最初に射抜いた敵に降る。雨そのものや破片で行き先は変わらない。 */
  hit(g: Game, f: Foe, hit: Hit): void {
    if (hit.bowshot === undefined || hit.hazard || hit.facility) return;
    if (this.cloud && hit.basic && f.hp > 0 && this.cloud.f !== f && !(g.hero.cds.cloud > 0)) {
      this.cloud.f = f;
      g.hero.cds.cloud = 0.18;
      g.fx({ k: 'rainChange', art: 'rainFeather', x: f.x, y: f.y });
    }
    if (!this.teeth.length) return;
    const i = this.teeth.findIndex(q => q.f === f);
    if (i < 0) return;
    const q = this.teeth.splice(i, 1)[0], angle = hit.bowshot, dx = Math.cos(angle), dy = Math.sin(angle);
    // 歯は矢が入った方向に飛ぶ。壁とぶつかればその手前で落ちる。
    let d = 0;
    while (d < 102 && !g.zone.blocksShot(f.x + (d + 5) * dx, f.y + (d + 5) * dy)) d += 5;
    const x = f.x + d * dx, y = f.y + d * dy;
    g.fx({ k: 'looseTooth', x: f.x, y: f.y, a: angle });
    g.lob(f.x, f.y, x, y, 'jaw', () => {
      g.trap(x, y, q.r, 7, 'bloodyJaw', () => {
        strike(g, circle(x, y, q.r * 1.3), { ...q.hit, dmg: q.hit.dmg * 1.15, bypass: true, root: 1.6 });
        g.fx({ k: 'snap', art: 'teeth', x, y, r: q.r });
      });
    });
  }

  jaw(c: Cast, hit: Hit): void {
    const { g, ax, ay, P } = c, r = 26 * P.area, saw = P.f.has('saw');
    const make = (x: number, y: number, side: boolean) => g.trap(x, y, r, 14 * P.dur, side ? 'snare' : saw ? 'saw' : 'jaw', () => {
      const caught = strike(g, circle(x, y, r * 1.3), hit);
      if (side) {
        for (const f of caught) if (movable(f) && g.zone.sees(ax, ay, f.x, f.y)) {
          f.vx = (ax - f.x) * 7.5; f.vy = (ay - f.y) * 7.5;
        }
      } else if (saw && caught.length) {
        const f = caught.filter(f => f.hp > 0 && !this.teeth.some(t => t.f === f))
          .sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y))[0];
        if (f) {
          if (this.teeth.length === 5) this.teeth.shift();
          this.teeth.push({ f, hit, r, t: 6 });
        }
      }
      g.fx({ k: side ? 'ensnare' : 'snap', art: side ? 'reef' : saw ? 'teeth' : 'snap', x, y, r: r * 1.3 });
    });
    const hub = make(ax, ay, false);
    if (!P.f.has('drag')) return;
    for (const side of [-1, 1]) {
      const d = side * Math.max(58, Math.min(82, r * 2.6)), x = ax - Math.sin(c.dir) * d, y = ay + Math.cos(c.dir) * d;
      if (g.zone.passes(x, y, 3) && g.zone.sees(ax, ay, x, y)) make(x, y, true).hub = hub;
    }
  }

  rain(c: Cast, hit: Hit): void {
    const { g, P } = c, r = 66 * P.area;
    const follows = P.f.has('weather') && !c.repeat;
    const n = follows ? 13 : 9, step = follows ? 0.215 : 0.14, length = 0.25 + (n - 1) * step;
    const start = { x: c.ax, y: c.ay };
    const cloud: Cloud | null = follows ? { f: null, origin: c.first ? g.hero : start, t: length + 0.12, r } : null;
    if (cloud) this.cloud = cloud;
    for (let i = 0; i < n; i++) g.after(0.14 + i * step, () => {
      if (cloud && this.cloud !== cloud) return;
      const { x, y } = cloud?.f ?? cloud?.origin ?? start;
      g.fx({ k: 'rain', art: 'rain', x, y, r, type: P.type });
      // 落下が見えてから、最初の鏃が地面に届く間に判定する。
      g.after(0.11, () => strike(g, circle(x, y, r), hit, { los: false }));
    });
  }
}

/** 二羽は同じ骸から出て、別々の傷口を狙う。片方が先に当たっても獲物を分ける。 */
export function scatterCrows(g: Game, fallen: Foe, kit: AttackKit): void {
  if (g.hero.cds['v.crows'] > 0) return;
  g.hero.cds['v.crows'] = 0.38;
  const { id, x, y } = fallen;
  const power = g.power('pierce', 'bow', ['ally'], kit);
  g.after(0.19, () => {
    const body = g.bodies.find(b => b.id === id && !b.used);
    if (!body) return;
    const taken = new Set<number>();
    const prey = () => {
      let best: Foe | undefined, distance = Infinity;
      for (const f of g.foesNear(x, y, 235)) {
        if (f.hidden || f.hp <= 0 || f.immune > 0 || f.state === 'rise' || f.state === 'sleep' || taken.has(f.id)) continue;
        const d = hypot(f.x - x, f.y - y) - f.r - (f.bleedT > 0 ? 300 : 0);
        if (d < distance) { distance = d; best = f; }
      }
      if (best) taken.add(best.id);
      return best;
    };
    const capacity = 6 - g.shots.filter(s => s.look === 'raven').length;
    for (let i = 0; i < Math.min(capacity, 2); i++) {
      let target = prey();
      if (!target) break;
      const a = Math.atan2(target.y - y, target.x - x) + (i ? -1.34 : 1.34);
      let changed = false;
      g.shoot({ team: 'hero', x, y, z: 10, vx: Math.cos(a) * 218, vy: Math.sin(a) * 218, r: 7,
        hit: { kit, dmg: power, type: 'pierce', far: true, bleed: power * 0.16, push: 55, poise: 17 },
        life: 1.25, pierce: 0, chain: 0, ret: false, look: 'raven', home: 0, through: true, swoop: -1,
        onTick(_, s, dt) {
          // 狙いを失えば一度だけ向き直る。探す範囲は元の骸から広げない。
          if (!target || target.hp <= 0 || target.hidden || target.state === 'sleep') {
            target = changed ? undefined : prey();
            changed = true;
            if (!target) { s.swoop = -1; s.life = 0; return; }
          }
          const dx = target.x - s.x, dy = target.y - s.y, d = hypot(dx, dy);
          // 両翼へ開いてから弧を描いて頭上へ。近すぎる時は頭の高さまで下りる間に行き過ぎないようにする。
          const angle = Math.atan2(s.vy, s.vx), delta = Math.atan2(dy, dx) - angle;
          const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
          const way = Math.sign(turn) * Math.min(Math.abs(turn), dt * (s.t < 0.06 ? 0 : 19));
          const toward = angle + way;
          const speed = s.t < 0.12 ? 218 : Math.min(405, d * 21) * (0.25 + 0.75 * Math.max(0, Math.cos(turn)));
          s.vx = Math.cos(toward) * speed; s.vy = Math.sin(toward) * speed;
          if (s.t < 0.13) {
            s.z = 10 + Math.sin(s.t / 0.13 * Math.PI / 2) * 34;
            return;
          }
          const end = woundHeight(target);
          const high = Math.min(1, Math.max(0, d - target.r - s.r) / 56);
          const dz = end + (44 - end) * high - s.z;
          s.z += Math.sign(dz) * Math.min(Math.abs(dz), dt * 265);
          s.swoop = Math.abs(s.z - end) <= 8 ? target.id : -1;
          // 最後の一瞬までにこちらの矢が届けば、飛び立った後からでも傷口を作れる。
          const cut = target.bleedT > 0;
          s.hit.dmg = power * (cut ? 1.68 : 0.83);
          s.hit.bypass = cut;
          s.hit.onHit = cut ? tear : undefined;
        },
      });
    }
    if (taken.size) { g.takeCorpse(body); g.fx({ k: 'crows', x, y, text: 'murder' }); }
  });
}

function tear(g: Game, f: Foe): void {
  g.fx({ k: 'talons', x: f.x, y: f.y, z: woundHeight(f), a: f.hitDir });
}
