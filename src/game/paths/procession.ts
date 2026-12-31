// 市壁の内側を往復する霊柩車。鐘の舌を後ろから抜けば、衛兵は気付かずに歩き続ける。
import { REMNANT as R } from '../../world/land/remnantset';
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { inShape } from '../combat';
import { angle, dist, done, flag, forward, mark, near, spot } from './wayside';

const carriage = (g: Game) => g.movingProps[0];
const quiet = (g: Game) => !!g.flags['salvage:city'];
const route = (g: Game) => {
  const a = mark(g, 'cortege'), b = mark(g, 'altar'), length = dist(a, b);
  const time = g.mechState.march ?? 0, cross = length / 39, half = cross + 2;
  const back = time % (2 * half) > half, t = time % half;
  const pos = forward(back ? b : a, angle(a, b), Math.min(length, t * 39) * (back ? -1 : 1));
  const turn = Math.max(0, (t - cross) * Math.PI / 2);
  return { ...pos, dir: angle(a, b) + (back ? Math.PI : 0) + turn - Math.PI / 2 };
};

function escort(g: Game, start: boolean) {
  const car = carriage(g), d = car.dir + Math.PI / 2, m = g.mechState;
  const at = spot(g, 'clapper'), p = forward(car, d, -56);
  at.x = p.x; at.y = p.y;
  const broken = flag(g, 'broken');
  let i = 0;
  for (const f of g.foes) if (f.pack === m.company && f.hp > 0) {
    const q = forward(car, d, [105, 51, 51, 16][i % 4], [0, -24, 24, -31][i % 4]);
    i++;
    if (start) {
      const p = g.zone.near(q.x, q.y, 7);
      f.x = p.x; f.y = p.y; f.heading = f.moveDir = d;
    }
    if (!broken) f.post = { ...q, heading: d };
    else delete f.post;
  }
}

export const PROCESSION: Mech = {
  enter(g) {
    const a = g.mechState;
    a.company = g.zone.packs.findIndex(p => p.guard === 'city/mourners') + 1;
    a.march = flag(g, 'broken') ? flag(g, 'stopped') : 2 + Math.abs((g.zone.seed + g.day * 11) % 42);
    g.movingProps.push({ ...route(g), kind: 'remnantset', v: quiet(g) ? R.silent : R.carriage });
    escort(g, true);
    if (flag(g, 'broken')) spot(g, 'clapper').label = '弔鐘から青銅の舌を取る';
  },
  use(g, s) {
    if (s.id !== 'clapper' || quiet(g)) return;
    g.flags['salvage:city'] = 1;
    carriage(g).v = R.silent;
    g.note('青銅の舌で聖灯を強化。近くで回避すると、鐘の音で敵の弾が消える。', 'place');
    g.fx({ k: 'stir', x: s.x, y: s.y, z: 13, text: 'coin' });
  },
  blow(g, s) {
    if (flag(g, 'broken')) return;
    const p = carriage(g);
    if (!p || !inShape(s, p.x, p.y, 32)) return;
    done(g, 'broken'); done(g, 'stopped', g.mechState.march);
    spot(g, 'clapper').label = '弔鐘から青銅の舌を取る';
    g.fx({ k: 'stir', x: p.x, y: p.y, text: 'panel', z: 21 });
    if (!quiet(g)) {
      g.fx({ k: 'peal', x: p.x, y: p.y, r: 98 });
      for (const f of near(g, p, 314)) if (g.zone.sees(p.x, p.y, f.x, f.y)) g.wake(f);
    }
    escort(g, false);
  },
  tick(g, dt) {
    if (flag(g, 'broken')) return;
    const a = g.mechState;
    a.march += dt;
    const car = carriage(g);
    Object.assign(car, route(g));
    const i = Math.floor(a.march * 8) % 3;
    car.v = quiet(g) ? [R.silent, R.silent1, R.silent2][i] : [R.carriage, R.carriage1, R.carriage2][i];
    car.z = i === 2 ? 0.8 : 0;
    escort(g, false);
    if (dist(car, g.hero) > 577) return;
    if (g.tick % 51 === 0) g.fx({ k: 'axle', x: car.x, y: car.y });
    if (!quiet(g)) {
      if (g.tick % 261 === 0) g.fx({ k: 'deathbell', x: car.x, y: car.y });
      if (!flag(g, 'heard') && dist(car, g.hero) < 320) {
        done(g, 'heard');
        g.note('葬列が行く。鐘の舌が、車の後ろに垂れている。', 'info');
      }
    }
  },
};
