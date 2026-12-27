// 中層。階下の手前で引き返しても、動かした仕掛けと開けた階段はそのまま。
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { circle, inShape, line, ring } from '../combat';
import { HIGHSET } from '../../world/land/highset';
import { angle, at, cache, dist, done, downhill, fall, flag, forward, hurtBoth, lure, mark, near, rouse, spot, wound } from './wayside';

function drain(g: Game, cause: string): void {
  if (flag(g, 'drained')) return;
  done(g, 'drained');
  const p = mark(g, 'reach');
  g.mechState.high = 0; g.hero.wet = g.zone.wade(g.hero.x, g.hero.y);
  g.fx({ k: 'splash', ...p, r: 142 });
  g.note(cause + '　下り階段が露出した。', 'place');
}

function powder(g: Game) {
  if (flag(g, 'spent')) return;
  done(g, 'oil'); done(g, 'spent');
  g.note('導火線を伝って、左右の塔に火が走る。', 'warn');
  const c = mark(g, 'c'), oil = spot(g, 'oil');
  fall(g, circle(oil.x, oil.y, 134), 1.23, 'ember', 'slam', 33, 'fire', 186);
  for (const id of ['b', 'd']) {
    const q = mark(g, id);
    g.after(0.54, () => fall(g, line(c.x, c.y, angle(c, q), dist(c, q), 57), 1.23, 'ember', 'crackline', 42, 'fire', 116));
    g.after(1.23, () => fall(g, circle(q.x, q.y, 184), 0.96, 'ember', 'slam', 46, 'fire', 204));
  }
}

function cutBranch(g: Game, i: number) {
  if (flag(g, 'cut' + i)) return;
  done(g, 'knot' + i); done(g, 'cut' + i);
  const q = spot(g, 'knot' + i), c = mark(g, ['a', 'c', 'e'][i]);
  g.fx({ k: 'rope', x: q.x, y: q.y, a: angle(q, c), r: dist(q, c) });
  if (i === 2) {
    cache(g, c, 'last', ['snatch', 'hook', 'harpoon', 'stake']);
    g.note('一人分の重みが、音もなく地面に下りた。', 'place');
    return;
  }
  const d = angle(c, q) + (i === 1 ? Math.PI / 2 : 0), p = forward(c, d, -158);
  fall(g, line(p.x, p.y, d, 324, 55), 0.87, 'root', 'crackline', 37, 'blunt', 201);
}

function snuff(g: Game, i: number) {
  const p = spot(g, 'wick' + i);
  for (const l of g.zone.lights) if (dist(p, l) < 3) { l.k = 0; l.fire = false; }
}

export const BETWEEN: Record<string, Mech> = {
  gallowsmid: {
    tick(g) {
      if (flag(g, 'stirred:pit') || g.hero.dead > 0 || (!at(g, 'edge', 151) && !at(g, 'lip', 153) && !at(g, 'c', 209))) return;
      const c = mark(g, 'c');
      g.fx({ k: 'bonerise', ...c, r: 129 });
      for (const f of rouse(g, 'pit')) lure(g, f, c, 6);
      g.note('土が沈んだ。前後の穴からも手が伸びてくる。', 'warn');
    },
  },
  fortmid: {
    tick(g, dt) {
      if (flag(g, 'drained') || g.hero.dead > 0) return;
      const m = g.mechState;
      m.t = ((m.t ?? 0) + dt) % 13;
      m.high = Math.max(0, Math.min(1, m.t * 0.8, 9 - m.t));
      const h = g.hero, c = mark(g, 'b'), a = mark(g, 'a');
      if (!m.high && at(g, 'reach', 157)) { drain(g, '踊り場の止め金を掛けた。'); return; }
      const cell = ['a', 'b', 'd', 'e', 'z'].find(k => at(g, k, k === 'b' ? 451 : 294));
      if (!cell) return;
      if (!m.warned) { m.warned = 1; g.note('水位が上下している。鎖は横の小部屋まで続く。', 'info'); }
      if (m.high === 0) {
        h.wet = 0;
        if (m.flood) { g.note('鎖がたるみ、一時水が引いた。', 'info'); m.flood = 0; }
        return;
      }
      m.flood = 1;
      const dir = angle(c, a), drift = 82 * m.high;
      if (h.ghost <= 0) {
        g.heroMove(Math.cos(dir) * drift * dt, Math.sin(dir) * drift * dt);
        h.wet = m.high;
      }
      if (g.tick % 10 === 0) {
        const p = forward(h, dir, (g.tick * 7 % 147) - 76, (g.tick * 13 % 163) - 83);
        g.fx({ k: 'splash', ...p, r: 29, a: dir });
      }
      for (const f of near(g, mark(g, cell), 259)) if (f.z < 5) {
        f.vx += Math.cos(dir) * drift * dt * 5; f.vy += Math.sin(dir) * drift * dt * 5;
      }
    },
    use(g, s) { if (s.id === 'plug') drain(g, '鎖が水車に絡まった。'); },
    dead(g, f) { if (f.name && f.name === g.zone.packs[f.pack - 1]?.name) drain(g, '番人の手から鎖が落ちた。'); },
  },
  swordsmid: {
    use(g, s) {
      if (s.id !== 'seam') return;
      const c = mark(g, 'c');
      for (const f of g.foes) if (f.pack) lure(g, f, c, 10.8);
      g.mechState.clash = 12;
      g.note('二枚の旗の下から、違う号令が聞こえる。', 'warn');
    },
    tick(g, dt) {
      const m = g.mechState;
      if (!(m.clash > 0)) return;
      m.clash -= dt;
      if (g.tick % 29) return;
      const soldiers = near(g, mark(g, 'c'), 285), fighting = new Set<number>();
      for (const f of soldiers) {
        if (fighting.has(f.id) || f.hp <= 0) continue;
        const foe = soldiers.find(q => q.hp > 0 && q.pack !== f.pack && !fighting.has(q.id) && dist(q, f) < 95);
        if (!foe) continue;
        fighting.add(foe.id); fighting.add(f.id);
        g.fx({ k: 'foeswing', x: f.x, y: f.y, a: angle(f, foe), r: dist(f, foe) });
        wound(g, foe, f, 17, 'cut', 34); wound(g, f, foe, 17, 'pierce', 41);
      }
    },
  },
  bridgemid: {
    tick(g, dt) {
      if (flag(g, 'oil') || g.hero.dead > 0 || !at(g, 'c', 1114)) return;
      const m = g.mechState;
      m.t = (m.t ?? 1.2) - dt;
      if (m.t > 0) return;
      m.t = 3.25;
      m.turn = ((m.turn ?? 0) + 1) % 6;
      const p = mark(g, m.turn % 2 ? 'b' : 'd'), c = mark(g, 'c');
      const d = angle(p, c), t = forward(p, d, -116, 75 * (Math.floor(m.turn / 2) - 1));
      fall(g, line(t.x, t.y, d, dist(p, c) * 1.72, 33), 1.4, 'track', 'ray', 23, 'pierce', 106);
    },
    use(g, s) { if (s.id === 'oil') powder(g); },
    blow(g, shape, hit) {
      const s = spot(g, 'oil');
      if ((hit.type === 'fire' || hit.burn) && inShape(shape, s.x, s.y, 17)) powder(g);
    },
  },
  abbeymid: {
    use(g, s) {
      if (s.id === 'wax') g.note('鐘の音が遠のいた。水面だけが震えている。', 'place');
      if (s.id === 'bare') g.note('水の下から息を継ぐ声がする。', 'place');
    },
    tick(g, dt) {
      const k = ['b', 'c', 'd'].find(x => at(g, x, 429)), m = g.mechState;
      if (!k || g.hero.dead > 0) return;
      m.bell = (m.bell ?? 0.85) - dt;
      if (m.bell > 0) return;
      m.bell = 5.8;
      const p = mark(g, k);
      g.fx({ k: 'bell', ...p, r: 64 });
      const waxed = flag(g, 'wax') && !flag(g, 'bare');
      for (let i = 0; i < 3; i++) {
        const s = ring(p.x, p.y, 158 + i * 129, 27 + i * 129);
        g.after(i * 0.67, () => {
          g.tell(null, s, 1, true, !!waxed, waxed ? 'safe' : 'water');
          g.after(1, () => {
            g.fx({ k: 'ring', ...p, r: s.r, type: 'holy' });
            hurtBoth(g, s, 15, 'holy', 68, 17, !waxed);
          });
        });
      }
    },
  },
  innmid: {
    use(g, s) {
      if (s.id === 'sign') {
        g.note('帳場のすぐ裏で、寝台の軋む音がした。', 'info');
      } else if (s.id === 'lift' || s.id === 'hook') {
        done(g, 'eleventh');
        if (s.id === 'lift') {
          for (const f of rouse(g, 'bill')) lure(g, f, s, 5);
          g.note('帳場の主が、宿賃を取りに来た。', 'warn');
        } else g.note('帳場を通らずに降りられる。', 'place');
      }
    },
  },
  treemid: {
    use(g, s) { if (s.id.startsWith('knot')) cutBranch(g, +s.id.slice(-1)); },
    blow(g, s) {
      for (let i = 0; i < 3; i++) {
        if (flag(g, 'knot' + i)) continue;
        const p = spot(g, 'knot' + i);
        if (inShape(s, p.x, p.y, 14)) cutBranch(g, i);
      }
    },
  },
  chapelmid: {
    enter(g) { for (let i = 0; i < 5; i++) if (flag(g, 'wick' + i)) snuff(g, i); },
    use(g, s) {
      if (!s.id.startsWith('wick')) return;
      const i = +s.id.slice(-1);
      snuff(g, i);
      if (i === 4) {
        for (const f of rouse(g, 'five')) g.wake(f);
        g.note('椅子の脚が石をひっかいた。', 'warn');
      } else if (i === 3) {
        // 眠る時間。まだ見つけられていない寝台には近づいても気取られない。
        done(g, 'quiet');
        g.note('寝台から、深い寝息が漏れている。', 'place');
      } else if (i === 0) {
        for (const f of near(g, mark(g, 'b'), 241)) lure(g, f, s, 7);
        g.note('廊下に足音が響く。', 'warn');
      } else if (i === 1) {
        for (const f of near(g, mark(g, 'd'), 223)) lure(g, f, mark(g, 'z'), 10);
        g.note('誰かが祭壇へ歩き出した。', 'info');
      } else {
        const p = mark(g, 'c');
        for (const f of near(g, p, 871)) if (f.kind !== 'wraith') lure(g, f, p, 12);
        g.note('食器が触れ合う。部屋の両側から人が来る。', 'warn');
      }
    },
    tick(g) {
      if (!flag(g, 'quiet') || g.tick % 14) return;
      for (const f of g.foes) if (f.state === 'sleep' && !f.name) f.cds.unseen = 0.65;
    },
  },
  quarrymid: {
    tick(g, dt) {
      if (flag(g, 'brake') || !at(g, 'c', 1120) || g.hero.dead > 0) return;
      const m = g.mechState;
      m.t = (m.t ?? 0.4) - dt;
      if (m.t > 0) return;
      const start = mark(g, 'z'), c = mark(g, 'c'), end = mark(g, 'b');
      m.t = 7.3;
      if (!m.warned) { g.note('坂の上から、鎖がほどける音がする。', 'warn'); m.warned = 1; }
      const d = angle(start, end), p = forward(start, d, 89);
      g.fx({ k: 'chain', x: c.x, y: c.y, a: d, r: 67 });
      g.tell(null, line(p.x, p.y, d, dist(p, end), 33), 1.53, true, false, 'track');
      g.after(1.53, () => {
        if (!flag(g, 'brake')) downhill(g, p, end, ['highset', HIGHSET.oresled], 456, 32, 34);
      });
    },
    use(g, s) { if (s.id === 'brake') g.note('滑車が止まった。', 'place'); },
  },
  valleymid: {
    tick(g) {
      if (!at(g, 'c', 610) || g.tick % 10) return;
      const c = mark(g, 'spine'), group = near(g, c, 329);
      for (const f of group) {
        const q = group.find(k => f !== k && dist(f, k) < 82 && k.kind !== 'beetle');
        if (!q) continue;
        if (!g.mechState.warned && dist(g.hero, f) < 228) {
          g.note('寄り合った骨が、互いを庇っている。引き離せ。', 'info');
          g.mechState.warned = 1;
        }
        f.cds.shelter = 0.43;
        if (f.id < q.id && (g.tick + 10 * f.id) % 50 === 0) g.fx({ k: 'chain', x: f.x, y: f.y, a: angle(f, q), r: dist(f, q) });
      }
    },
  },
  towermid: {
    tick(g) {
      if (flag(g, 'sky') || !at(g, 'c', 126)) return;
      const s = spot(g, 'aim');
      if (s.look && dist(s, g.hero) < 69) s.look[2] = g.hero.aim - Math.PI / 2;
    },
    use(g, s) {
      if (s.id !== 'aim' || flag(g, 'sky')) return;
      const d = g.hero.aim, p = mark(g, 'star');
      g.fx({ k: 'starline', x: s.x, y: s.y, a: d, r: 260 });
      const a = angle(s, p);
      if (Math.cos(d - a) < 0.935) {
        g.note('鏡の光は、青い花の上を外れた。', 'info');
        return;
      }
      done(g, 'sky');
      g.fx({ k: 'star', ...p, r: 49 });
      g.note('星図の裏板が落ちた。', 'place');
    },
  },
  manormid: {
    use(g, s) {
      if (s.id === 'platter') g.note('窯の裏で、無数の脚が鳴った。肉の匂いを追ってくる。', 'warn');
      if (s.id === 'serve') {
        for (const f of g.foes) if (f.kind === 'beetle' || f.kind === 'zombie') lure(g, f, s, 19);
        g.note('裏口の向こうへ、皿を出した手を引き込まれかけた。', 'warn');
        cache(g, s, 'servant', ['butcher', 'exchange', 'blight']);
      }
    },
    tick(g) {
      if (!flag(g, 'platter') || flag(g, 'serve') || g.tick % 22) return;
      for (const f of near(g, g.hero, 771)) if (f.kind === 'beetle' || f.kind === 'zombie') {
        lure(g, f, g.hero, 1.2, true);
      }
    },
  },
  cryptmid: {
    use(g, s) {
      if (s.id !== 'draw' && s.id !== 'protest') return;
      done(g, 'ticket');
      if (s.id === 'draw') {
        g.note('白。階下の扉を一人だけ通れる。', 'place');
      } else {
        g.note('底の白い札が廊下に散った。階下から兵の声がする。', 'warn');
        cache(g, s, 'box', ['snatch', 'hallow', 'exchange']);
      }
    },
  },
};
