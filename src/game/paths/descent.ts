// 中層。階下の手前で引き返しても、動かした仕掛けと開けた階段はそのまま。
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { STEP } from '../../core/ticks';
import { foeDmg } from '../scale';
import { arc, circle, hurtAlly, hurtHero, inShape, line, ring } from '../combat';
import { heroFacing } from '../handling';
import { REMNANT } from '../../world/land/remnantset';
import { MARSHHOLD } from '../../world/land/marshhold';
import { HIGHSET } from '../../world/land/highset';
import { angle, at, cache, dist, done, downhill, fall, flag, forward, hurtBoth, lure, mark, moving, near, rouse, spot, wound, type Point } from './wayside';

function drain(g: Game, cause: string): void {
  if (flag(g, 'drained')) return;
  done(g, 'drained');
  const p = mark(g, 'reach');
  g.mechState.high = 0; g.hero.wet = g.zone.wade(g.hero.x, g.hero.y);
  g.fx({ k: 'splash', ...p, r: 142 });
  g.note(cause + '　下り階段が露出した。', 'place');
}

// 樽の中心からでも半秒迷ってから徒歩で逃げられる。導火線の端、塔の下で同じ火を二度は受けない。
export const BRIDGE_FUSE = { barrel: 1.83, deck: 2.59, tower: 3.28, radius: 119, mouth: 148, end: 205 };
function powder(g: Game) {
  if (flag(g, 'spent')) return;
  done(g, 'oil'); done(g, 'spent');
  g.mechState.fuse = g.tick;
  g.note('火がついた。樽を離れ、導火線の横へ。', 'warn');
  const oil = spot(g, 'oil'), burnt = oil.after, fuse = BRIDGE_FUSE;
  oil.after = oil.look;
  fall(g, circle(oil.x, oil.y, fuse.radius), fuse.barrel, 'ember', 'slam', 33, 'fire', 149, () => { oil.after = burnt; }).fuel = 'powder';
  for (const id of ['b', 'd']) {
    const q = mark(g, id), d = angle(oil, q), a = forward(oil, d, fuse.mouth);
    const deck = line(a.x, a.y, d, dist(oil, q) - fuse.mouth - fuse.end, 39);
    g.after(0.92, () => {
      fall(g, deck, fuse.deck - 0.92, 'ember', 'crackline', 32, 'fire', 116).fuel = 'powder';
    });
    g.after(fuse.barrel, () => {
      fall(g, circle(q.x, q.y, 184), fuse.tower - fuse.barrel, 'ember', 'slam', 46, 'fire', 204).fuel = 'powder';
    });
  }
}

function slideBed(g: Game, settled = false) {
  const bed = spot(g, 'lift'), p = mark(g, 'tucked'), v = MARSHHOLD.bedstead;
  bed.before = undefined; // 閂の側から開けた時は署名がない。
  const rest = () => { g.movingProps.push({ kind: 'marshhold', v, x: p.x, y: p.y, dir: -0.13 }); };
  if (settled) { rest(); return; }
  moving(g, bed, p, ['marshhold', v], 106, (q, _d, t) => {
    q.dir = -0.13 * t; q.z = Math.abs(Math.sin(t * 11)) * (1 - t) * 2;
  }, rest, -angle(bed, p));
}

export function mirrorAligned(g: Game) {
  return Math.cos(g.hero.aim - angle(spot(g, 'aim'), mark(g, 'star'))) >= 0.935;
}

/** 花を起点に穴の列を投影する。端で立つか、横切って追尾弾だけを切るか選べる幅。 */
export function starChart(g: Game) {
  const p = mark(g, 'star'), end = mark(g, 'd');
  return line(p.x, p.y, angle(p, end), dist(p, end) + 39, 22);
}

function setMirror(g: Game) {
  const s = spot(g, 'aim');
  if (s.after) s.after[2] = angle(s, mark(g, 'star')) - Math.PI / 2;
  const path = starChart(g);
  for (let i = 1; i < 9; i++) {
    const p = forward(path, path.dir, i * path.r / 9);
    g.zone.lights.push({ ...p, r: 110, z: 37, k: 0.82, soft: true, rgb: [0.31, 0.63, 1], flicker: 0 });
  }
}

function carryMeat(g: Game) {
  const h = g.hero;
  if (!flag(g, 'platter') || flag(g, 'serve') || h.dead > 0) {
    g.movingProps.length = 0;
    return;
  }
  const a = heroFacing(h), shoulder = forward(h, a, -3, 12);
  const dish = g.movingProps[0] ??= { kind: 'remnantset', v: REMNANT.platter, carried: true, x: 0, y: 0, dir: 0 };
  dish.x = shoulder.x; dish.y = shoulder.y; dish.dir = a;
  dish.z = h.z + 28 + (h.moving ? Math.abs(Math.sin(h.walk)) * 1.7 : 0);
}

// 箱を壊した者を死霊が探し、兵は階段手前の廊下を押さえる。別の部屋で眠ったままにしない。
function collectVotes(g: Game) {
  const crossing = mark(g, 'e');
  for (const f of g.foes) {
    if (!f.pack || f.hp <= 0 || g.zone.packs[f.pack - 1]?.wake !== 'protest') continue;
    if (f.kind === 'wraith') { f.leash = 3170; g.wake(f); }
    else lure(g, f, crossing, 27);
  }
}

// 結び目から見て洞の奥だけを打つ。弧の予兆を一度に当たり判定にせず、横木の先が来た時に一人一度だけ当てる。
function lash(g: Game, knot: Point, d: number) {
  const wind = 0.93, width = 1.98, radius = 164, frames = 22;
  g.fx({ k: 'bendwood', x: knot.x, y: knot.y });
  g.tell(null, arc(knot.x, knot.y, d, radius, width), wind, true, false, 'root');
  g.after(wind, () => {
    const swept = new Set<number>(), raw = 20 * foeDmg(g.zoneLevel());
    let struck = false, n = 0;
    const wood = { kind: 'remnantset', v: REMNANT.switchpole, x: knot.x, y: knot.y, dir: d, z: 0 };
    g.movingProps.push(wood);
    g.fx({ k: 'swingweight', x: knot.x, y: knot.y });
    g.during((frames - 0.5) * STEP, () => {
      const t = ++n / frames;
      const a = d - Math.cos(Math.PI * t) * width / 2, mid = forward(knot, a, radius / 2);
      wood.x = mid.x; wood.y = mid.y; wood.dir = a; wood.z = 4 + Math.sin(t * Math.PI) * 5;
      const area = line(knot.x, knot.y, a, radius, 15);
      const h = g.hero;
      if (!struck && h.dead <= 0 && inShape(area, h.x, h.y, h.r - 1)) {
        const from = forward(h, a - Math.PI / 2, 30);
        struck = true;
        hurtHero(g, raw, 'blunt', from.x, from.y, { push: 221 });
      }
      for (const f of g.foes) if (!swept.has(f.id) && f.hp > 0 && !f.boss && !f.hidden && f.z < 18 && inShape(area, f.x, f.y, f.r)) {
        swept.add(f.id);
        wound(g, f, forward(f, a - Math.PI / 2, 30), 40, 'blunt', 394, 73);
      }
      for (const f of g.allies) if (!swept.has(f.id) && f.hp > 0 && inShape(area, f.x, f.y, f.r)) {
        swept.add(f.id); hurtAlly(g, f, raw);
      }
      g.breakPots(area);
      if (n === frames) {
        const i = g.movingProps.indexOf(wood);
        if (i >= 0) g.movingProps.splice(i, 1);
        g.fx({ k: 'bough', ...mid, a, r: radius / 2 });
      }
    });
  });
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
  if (i === 1) { lash(g, q, angle(q, c)); return; }
  const d = angle(c, q), p = forward(c, d, -158), s = line(p.x, p.y, d, 324, 55);
  g.fx({ k: 'bendwood', x: c.x, y: c.y });
  g.tell(null, s, 0.93, true, false, 'root');
  g.after(0.93, () => {
    g.fx({ k: 'bough', ...forward(p, d, s.r / 2), a: d, r: s.r / 2 });
    hurtBoth(g, s, 37, 'blunt', 201, 78);
  });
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
      if (!cell) { h.wet = g.zone.wade(h.x, h.y); return; }
      if (!m.warned) { m.warned = 1; g.note('水位が上下している。鎖は横の小部屋まで続く。', 'info'); }
      if (m.high === 0) {
        h.wet = 0;
        if (m.flood) { g.note('鎖がたるみ、一時水が引いた。', 'info'); m.flood = 0; }
        return;
      }
      m.flood = 1;
      const dir = angle(c, a), drift = 82 * m.high;
      if (h.ghost <= 0) g.heroMove(Math.cos(dir) * drift * dt, Math.sin(dir) * drift * dt);
      h.wet = m.high;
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
      const c = mark(g, 'c'), m = g.mechState;
      let post = false, column = false;
      for (const f of g.foes) {
        if (f.hp <= 0 || !f.pack || !['deadknight', 'banner', 'skeleton', 'pavise', 'archer'].includes(f.kind)) continue;
        f.regiment = g.zone.packs[f.pack - 1]?.guard === 'swordsmid/guard' ? 'post' : 'column';
        if (f.regiment === 'post') post = true; else column = true;
        lure(g, f, c, 17);
      }
      m.clash = 17;
      if (post || column) g.after(0.41, () => g.fx({ k: 'ranks', ...c }));
      g.note(post && column ? '裂けた旗の両側から、違う号令が聞こえる。' :
        post || column ? '旗の下で兵が向き直った。もう一方の号令はない。' : '旗を裂くと、乾いた糸が落ちた。', post || column ? 'warn' : 'info');
    },
    tick(g, dt) {
      const m = g.mechState;
      if (!(m.clash > 0)) return;
      m.clash -= dt;
      if (m.clash <= 0) {
        for (const f of g.foes) if (f.regiment) { delete f.regiment; f.think = 0; }
        return;
      }
      m.turn = (m.turn ?? 0) - dt;
      if (m.turn > 0) return;
      m.turn = 0.19;
      const c = mark(g, 'c'), troops = g.foes.filter(f => f.regiment && f.hp > 0 && !f.hidden);
      for (const f of troops) {
        if (f.hp <= 0 || !(f.cds.bait > 0) || !f.bait) continue;
        // 廊下ではまず旗へ向かう。敵兵が見えたらその兵へ向き直る。主人公が手を出した相手の標的は奪わない。
        let other, gap = 454;
        for (const q of troops) {
          if (q.regiment === f.regiment || q.hp <= 0) continue;
          const d = dist(f, q);
          if (d < gap && g.zone.sees(f.x, f.y, q.x, q.y)) { gap = d; other = q; }
        }
        if (!other) {
          if (f.bait.trail === undefined) lure(g, f, c, m.clash);
          continue;
        }
        f.bait.x = other.x; f.bait.y = other.y; f.bait.r = other.r;
        f.bait.trail = undefined;
        // 隊列が接する瞬間だけ互いにぶつかる。後は実際に振った剣や飛んだ矢だけが当たる。
        if (gap > 41 || f.cds.locked || other.cds.locked) continue;
        f.cds.locked = other.cds.locked = m.clash;
        g.fx({ k: 'clang', x: (f.x + other.x) / 2, y: (f.y + other.y) / 2, z: 17, a: angle(f, other) });
        wound(g, other, f, 8, 'blunt', 28); wound(g, f, other, 8, 'blunt', 28);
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
    enter(g) { if (flag(g, 'eleventh')) slideBed(g, true); },
    use(g, s) {
      if (s.id === 'sign') {
        g.note('帳場のすぐ裏で、寝台の軋む音がした。', 'info');
      } else if (s.id === 'lift' || s.id === 'hook') {
        done(g, 'eleventh'); slideBed(g);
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
      g.tell(null, line(p.x, p.y, d, dist(p, end), 33), 1.53, true, false, 'track').active = () => !flag(g, 'brake');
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
    enter(g) { if (flag(g, 'sky')) setMirror(g); },
    tick(g) {
      if (flag(g, 'sky') || !at(g, 'c', 126)) return;
      const s = spot(g, 'aim');
      if (s.look && dist(s, g.hero) < 69) s.look[2] = g.hero.aim - Math.PI / 2;
    },
    intercept(g, s) {
      if (s.look !== 'wisp' || s.home <= 0 || !flag(g, 'sky')) return false;
      const path = starChart(g);
      if (!inShape(path, s.x, s.y, s.r)) return false;
      g.fx({ k: 'pinhole', x: s.x, y: s.y, z: s.z, a: path.dir });
      return true;
    },
    use(g, s) {
      if (s.id !== 'aim' || flag(g, 'sky')) return;
      const p = mark(g, 'star'), hit = mirrorAligned(g);
      g.fx({ k: 'starline', x: s.x, y: s.y, a: hit ? angle(s, p) : g.hero.aim, r: dist(s, p) });
      if (!hit) {
        g.note('鏡の光は、青い花の上を外れた。', 'info');
        return;
      }
      done(g, 'sky'); setMirror(g);
      g.fx({ k: 'star', ...p, r: 49 });
      g.note('星図の裏板が落ちた。青い光が死霊の火を消す。', 'place');
    },
  },
  manormid: {
    enter(g) { carryMeat(g); },
    use(g, s) {
      carryMeat(g);
      if (s.id === 'platter') g.note('肉の匂いを追って、無数の脚が鳴った。裏口は食堂を抜けた先だ。', 'warn');
      if (s.id === 'serve') {
        for (const f of g.foes) if (f.kind === 'beetle' || f.kind === 'zombie') lure(g, f, s, 19);
        g.note('裏口の向こうへ、皿を出した手を引き込まれかけた。', 'warn');
        cache(g, s, 'servant', ['butcher', 'exchange', 'blight']);
      }
    },
    tick(g) {
      carryMeat(g);
      if (!g.movingProps.length || g.tick % 22) return;
      for (const f of near(g, g.hero, 771)) if (f.kind === 'beetle' || f.kind === 'zombie') {
        lure(g, f, g.hero, 1.2, true);
      }
    },
  },
  cryptmid: {
    enter(g) { if (flag(g, 'protest')) collectVotes(g); },
    use(g, s) {
      if (s.id !== 'draw' && s.id !== 'protest') return;
      done(g, 'ticket');
      if (s.id === 'draw') {
        g.note('白。階下の扉を一人だけ通れる。', 'place');
      } else {
        rouse(g, 'protest'); collectVotes(g);
        g.note('白、白、白。廊下へ走る鉄靴の音。壁から白い手が出てくる。', 'warn');
        cache(g, s, 'box', ['snatch', 'hallow', 'exchange']);
      }
    },
  },
};
