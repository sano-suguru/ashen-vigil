import { REMNANT as R } from '../../world/land/remnantset';
import { DAY_LEN } from '../clock';
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { stagger } from '../combat';
import { dist, done, flag, forward, mark, near, type Point } from './wayside';

type Wind = { c: Point; d: number; u: number; w: number; length: number; ash: boolean };

/** 吹きつづける風葬地の谷とは違い、横に長い一波が走る。灰は東へ、峠は谷へ吹き下ろす。 */
export function front(g: Game): Wind | null {
  const ash = dist(mark(g, 'ash'), g.hero) < 678;
  const c = mark(g, ash ? 'ash' : 'saddle');
  if (!ash && dist(g.hero, c) > 621) return null;
  const length = ash ? 339 : 287, w = ash ? 272 : 237;
  const t = ((g.day * DAY_LEN + g.time + (g.zone.seed % 431) / 60) % 8.7);
  if (t > 5.35) return null;
  return { c, d: ash ? 0 : -Math.PI / 2, u: (t / 5.35 * 2 - 1) * (length + 115), w, length, ash };
}

export function pressure(g: Game, b: Wind, p: Point): number {
  const x = p.x - b.c.x, y = p.y - b.c.y, u = b.ash ? x : -y, v = b.ash ? y : x;
  if (Math.abs(u - b.u) >= 96 || Math.abs(v) >= b.w || Math.abs(u) > b.length + 50) return 0;
  const q = forward(p, b.d, -111);
  if (!g.zone.sees(p.x, p.y, q.x, q.y)) return 0;
  return (1 - ((u - b.u) / 96) ** 2) * Math.min(1, (b.w - Math.abs(v)) / 48);
}

function bare(g: Game) {
  const p = g.zone.props.find(p => p.tag === 'brick');
  if (p) p.variant = R.fired;
}

export const DOWNWIND: Mech = {
  enter(g) {
    if (flag(g, 'uncovered')) bare(g);
  },
  use(g, s) {
    if (s.id !== 'brick') return;
    g.flags['salvage:high'] = 1;
    g.note('割れていない耐火煉瓦を集めた。聖堂の油火の炉に使える。', 'place');
  },
  tick(g, dt) {
    const b = front(g), h = g.hero, m = g.mechState;
    m.squall = 0;
    if (!b) { m.signal = 0; return; }
    const strength = pressure(g, b, h), dx = b.ash ? 1 : 0, dy = b.ash ? 0 : -1;
    m.cross = b.d; m.squall = strength;
    if (!m.signal && Math.abs((b.ash ? h.x - b.c.x : b.c.y - h.y) - b.u) < 283) {
      m.signal = 1;
      g.fx({ k: 'downwind', ...forward(h, b.d, -134), a: b.d });
    }
    if (b.ash && !flag(g, 'uncovered') && b.u >= -172 && b.u < -116) {
      const q = mark(g, 'brick');
      done(g, 'uncovered'); bare(g);
      g.fx({ k: 'stir', ...q, text: 'gravel', z: 19 });
      for (let i = -2; i <= 2; i++) g.fx({ k: 'gust', ...forward(q, 0, 0, i * 10), a: 0, r: 174 });
    }
    if (strength > 0 && h.dead <= 0 && h.act?.kind !== 'dodge' && h.z < 6) {
      // 盾を風上に向けると踏みとどまれる。
      const brace = g.family() === 'sword' && Math.cos(h.heading - b.d) < -0.5;
      const shove = strength * dt * (brace ? 9 : 44);
      g.heroMove(dx * shove, dy * shove);
    }
    for (const f of near(g, b.c, 524)) {
      if (f.state === 'sleep' || f.immune > 0 || f.hp <= 0 || f.r > 18) continue;
      const k = pressure(g, b, f);
      if (!k) continue;
      if (f.kind === 'kite' && f.z > 9 && !(f.cds.blasted > 0) && k > 0.38) {
        f.cds.blasted = 4.5; f.z = 0; stagger(g, f, 1.51);
        g.fx({ k: 'stir', x: f.x, y: f.y, text: 'gravel', z: 4 });
      }
      const force = dt * k * (f.kind === 'armor' ? 67 : f.kind === 'kite' ? 860 : 348);
      f.vx += dx * force; f.vy += dy * force;
    }
    for (const s of g.shots) {
      const k = pressure(g, b, s) * (s.r > 7 ? 37 : 132) * dt;
      s.vx += dx * k; s.vy += dy * k;
    }
    for (const p of g.patches) {
      if (p.follow || p.kind !== 'smoke' && p.kind !== 'fire') continue;
      const k = pressure(g, b, p) * (p.kind === 'fire' ? 75 : 125) * dt;
      if (!k || g.zone.blocksShot(p.x + dx * k, p.y + dy * k)) continue;
      p.x += dx * k; p.y += dy * k;
    }
    if (g.tick % 8 === 0) {
      const q = forward(b.c, b.d, b.u, ((g.tick * 23) % (2 * b.w)) - b.w);
      if (pressure(g, b, q) > 0.4) g.fx({ k: 'gust', ...q, a: b.d, r: 237 });
    }
  },
};
