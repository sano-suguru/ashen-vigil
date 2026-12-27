// 猟具。罠の歯は一度しか外へ出ない。矢が届いた瞬間の敵を目印にし、後から武器を持ち替えても向きが変わらない。
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe, Hit } from './types';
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
