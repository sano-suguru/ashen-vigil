// 地方を渡る街道。行き先には他の道もあり、ここで手を出すかは任意。
import { REMNANT as R } from '../../world/land/remnantset';
import { PROCESSION } from './procession';
import { DOWNWIND } from './downwind';
import type { Mech } from '../mechanisms';
import type { Game } from '../game';
import { circle, foeStrike, inShape, line } from '../combat';
import { foeDmg } from '../scale';
import { angle, dist, done, flag, forward, mark, moving, near, spot, wound, type Point } from './wayside';

function change(g: Game, tag: string, v: number) {
  const p = g.zone.props.find(q => q.tag === tag);
  if (p) p.variant = v;
}

function cut(g: Game) {
  change(g, 'siege', R.unstrung);
  done(g, 'slack');
  spot(g, 'cord').label = 'ねじり紐を回収する';
  g.tells = g.tells.filter(q => q.id !== g.mechState.bolt);
  g.fx({ k: 'stir', ...mark(g, 'string'), text: 'rope', z: 32 });
}

function release(g: Game, p: Point, end: Point) {
  const seen = new Set<number>();
  g.fx({ k: 'bolt_release', ...p });
  moving(g, p, end, ['remnantset', R.quarrel], 388, (q, d, t) => {
    q.z = 14 + 15 * (1 - t);
    if (g.zone.blocksShot(q.x, q.y)) return true;
    const from = forward(q, d, -22);
    for (const f of near(g, q, 12)) if (!seen.has(f.id) && f.z < 26) {
      seen.add(f.id); wound(g, f, from, 74, 'pierce', 213, 65);
    }
    if (!seen.has(-1) && dist(g.hero, q) <= 17) {
      seen.add(-1);
      foeStrike(g, null, circle(q.x, q.y, 12), 24 * foeDmg(g.zoneLevel()), 'pierce', { push: 131, incoming: Math.PI });
    }
  }, q => { g.fx({ k: 'stir', ...q, z: 4, text: 'gravel' }); }, -Math.PI / 2);
}

const field: Mech = {
  enter(g) {
    if (flag(g, 'slack')) {
      change(g, 'siege', R.unstrung);
      spot(g, 'cord').label = 'ねじり紐を回収する';
    }
    if (flag(g, 'barn')) change(g, 'barn', R.brokenBarn);
  },
  use(g, s) {
    if (s.id === 'barn') {
      change(g, 'barn', R.brokenBarn);
      g.fx({ k: 'stir', ...mark(g, 'latch'), z: 23, text: 'panel' });
    } else if (s.id === 'cord') {
      if (!flag(g, 'slack')) cut(g);
      g.flags['salvage:field'] = 1;
      g.note('ねじり紐を回収。すべての弩が敵を壁に縫い止められる。', 'place');
    }
  },
  blow(g, s) {
    const p = mark(g, 'string');
    // 正面の矢溝や車輪を叩くだけでは動き続ける。
    if (!flag(g, 'slack') && (inShape(s, p.x, p.y, 18) || inShape(s, p.x + 7, p.y - 32, 13) || inShape(s, p.x + 7, p.y + 32, 13))) cut(g);
  },
  tick(g, dt) {
    const r = g.mechState, h = g.hero;
    if (!flag(g, 'barn')) {
      const q = mark(g, 'latch');
      if (dist(q, h) < 173 && (r.knock = (r.knock ?? 0) - dt) <= 0) {
        r.knock = 8;
        g.fx({ k: 'stir', ...q, z: 26, text: 'panel' });
        g.after(0.41, () => { if (!flag(g, 'barn')) g.fx({ k: 'stir', ...q, z: 19, text: 'panel' }); });
      }
    }
    if (flag(g, 'slack') || (r.reload = (r.reload ?? 0) - dt) > 0) return;
    const p = mark(g, 'muzzle'), d = h.x - p.x;
    if (d < -4 || d > 512 || Math.abs(h.y - p.y) > 26) return;
    let length = 0;
    while (length < 536 && !g.zone.blocksShot(p.x + length + 4, p.y)) length += 4;
    if (d > length) return;
    r.reload = 5.25;
    g.fx({ k: 'stir', ...mark(g, 'string'), text: 'rope', z: 33 });
    r.bolt = g.tell(null, line(p.x, p.y, 0, length, 13), 0.95, true, false, 'track').id;
    g.after(0.95, () => { if (!flag(g, 'slack')) release(g, p, { x: p.x + length, y: p.y }); });
  },
};

// 両岸の巻き胴を一つの輪に通した渡し。足は舟に残すが、振り向き・射撃・回避は自由。
const ferries = ['pier', 'lock'] as const;

function berth(g: Game, side: number, travel: number) {
  const p = mark(g, ferries[side]), q = mark(g, ferries[1 - side]);
  const a = angle(p, q), length = dist(p, q);
  const d = 63 + travel * (length - 126), sign = flag(g, 'reverse') ? 1 : -1;
  return { ...forward(p, a, d, sign * 34), dir: a - Math.PI / 2 };
}

const marsh: Mech = {
  enter(g) {
    if (g.flags['salvage:marsh']) change(g, 'fishnet', R.barepost);
    for (const i of [0, 1]) g.movingProps.push({ kind: 'remnantset', v: R.punt, ...berth(g, i, 0) });
  },
  use(g, s) {
    const m = g.mechState;
    if (s.kind !== 'ferry' || m.aboard) return;
    g.embark(s, s.id === 'pier' ? 1 : 2);
    m.progress = 0;
    m.startX = g.hero.x; m.startY = g.hero.y;
    g.fx({ k: 'stir', x: s.x, y: s.y, text: 'rope', z: 20 });
    if (!g.flags['salvage:marsh']) g.note('水路の中ほどに網が干してある。刃か矢で切れそうだ。', 'info');
  },
  blow(g, s) {
    const net = mark(g, 'fishnet');
    if (!g.flags['salvage:marsh'] && inShape(s, net.x, net.y, 23)) {
      g.flags['salvage:marsh'] = 1;
      g.fx({ k: 'stir', ...net, z: 32, text: 'rope' });
      g.fx({ k: 'splash', ...net, r: 56 });
      change(g, 'fishnet', R.barepost);
      g.note('漁網を回収。どの杭の床でも敵の足を絡め取れる。', 'place');
    }
  },
  tick(g, dt) {
    const m = g.mechState, h = g.hero;
    if (!m.aboard || h.dead > 0) return;
    const i = m.aboard - 1;
    const close = Math.abs(m.progress - 0.5) < 0.063;
    m.progress = Math.min(1, m.progress + dt * (close && !g.flags['salvage:marsh'] ? 0.078 : 0.234));
    const t = m.progress, v = Math.min(1, Math.max(0, (t - 0.09) / 0.82));
    const line = g.movingProps;
    for (const side of [0, 1]) {
      const p = line[side];
      Object.assign(p, berth(g, side, v));
      if (v > 0 && v < 1 && g.tick % 18 === 0) g.fx({ k: 'splash', ...forward(p, p.dir + Math.PI / 2, -34), r: 21, a: p.dir + Math.PI / 2 });
    }
    const boat = line[i], jump = Math.min(1, Math.min(t, 1 - t) / 0.09), path = spot(g, ferries[1 - i]);
    if (t > 0.91 && !m.endX) {
      const q = g.zone.near(path.x, path.y, 7);
      m.endX = q.x; m.endY = q.y;
    }
    const x = t > 0.91 ? m.endX : m.startX, y = t > 0.91 ? m.endY : m.startY;
    h.x = x + (boat.x - x) * jump; h.y = y + (boat.y - y) * jump;
    h.wet = 0; h.vx = h.wx = h.vy = h.wy = 0;
    if (t < 1) return;
    h.wet = g.zone.wade(h.x, h.y);
    m.aboard = m.endX = 0;
    done(g, 'reverse', 1 - flag(g, 'reverse'));
    line.reverse();
    for (const f of near(g, h, 219)) g.wake(f);
    g.fx({ k: 'stir', x: h.x, y: h.y, text: 'water', z: 10 });
  },
};

export const ROADS: Record<string, Mech> = { field, marsh, high: DOWNWIND, city: PROCESSION };
