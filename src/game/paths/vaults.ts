// 街道のすぐ下。進行の鍵は置かず、足を止める、負傷を隠す、火の行き先を読むといった寄り道にする。
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { CELL, GRID_W } from '../constants';
import { REMNANT } from '../../world/land/remnantset';
import { G_BRICK, G_FORD, G_HEWN, G_MOSAIC } from '../../world/surface';
import { heroFacing } from '../handling';
import { ORIGINS } from '../origins';
import { circle, inShape, ring, stagger, type Shape } from '../combat';
import { angle, at, cache, dist, done, fall, flag, lure, mark, near, rouse, spot, undo, wound, type Point } from './wayside';

function quiet(g: Game) {
  const h = g.hero;
  return h.dead <= 0 && !h.act && !h.stop && Math.abs(h.wx) + Math.abs(h.wy) < 3;
}

function uncork(g: Game, i: number) {
  const p = mark(g, 'vat' + i), s = spot(g, 'bung' + i);
  done(g, s.id);
  g.fx({ k: 'cratebreak', x: s.x, y: s.y, a: angle(s, p), r: 31 });
  // 床にこぼれた油も手持ちの油も同じ物として引火する。樽の方だけが主人公も焼く。
  for (const q of [s, { x: p.x - 44, y: p.y }, { x: p.x + 44, y: p.y }]) {
    g.patch('oil', q.x, q.y, 54, 39, { hazard: true, dmg: 0, type: 'blunt', oil: 4, slow: 0.8 }, 0.29);
  }
}

const inBrine = (g: Game, p: Point) => g.zone.wade(p.x, p.y) > 0.1;

function shoulder(g: Game) {
  const h = g.hero, fill = g.mechState.carry;
  if (!fill || h.dead > 0) { g.movingProps.length = 0; return; }
  const d = heroFacing(h);
  const bag = g.movingProps[0] ??= { x: 0, y: 0, kind: 'remnantset', dir: 0, v: REMNANT.laden, carried: true };
  bag.v = fill > 0.67 ? REMNANT.laden : fill > 0.28 ? REMNANT.leaking : REMNANT.dregs;
  bag.x = h.x - Math.cos(d) * 10; bag.y = h.y - Math.sin(d) * 10;
  bag.dir = d + Math.PI / 2;
  bag.z = h.z + 14 - h.wet * 7;
}

// 柱は同じ場所に残る。水面と足の沈みを一緒に下げ、煉瓦の樋と石敷きだけを焼き直す。
function bedOfCistern(g: Game): NonNullable<Game['zone']['drying']> {
  const z = g.zone, c = mark(g, 'c'), ground = z.ground.slice(), edge = z.water.edge.slice();
  const x0 = c.x - 510, x1 = c.x + 510, y0 = c.y - 510, y1 = c.y + 510;
  for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
    const dy = Math.abs((j + 0.5) * CELL - c.y);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      const k = j * GRID_W + i;
      edge[k] = 512;
      if (ground[k] !== G_FORD) continue;
      const dx = Math.abs((i + 0.5) * CELL - c.x);
      const octagon = Math.max(dx, dy, (dx + dy) * 0.71);
      ground[k] = Math.min(dx, dy) < 18 || dx > 429 || dy > 425 ? G_BRICK :
        octagon < 122 || octagon > 165 && octagon < 191 ? G_MOSAIC : G_HEWN;
    }
  }
  return { area: { x0, y0, x1, y1, fadeMs: 420 }, ground, edge };
}

function drainCistern(g: Game) {
  const z = g.zone, w = z.water, { area, ground, edge } = z.drying ?? bedOfCistern(g);
  const x0 = Math.floor(area.x0 / CELL), x1 = Math.floor(area.x1 / CELL) + 1;
  for (let j = Math.floor(area.y0 / CELL); j <= Math.floor(area.y1 / CELL); j++) {
    const k = j * GRID_W, a = k + x0, b = k + x1;
    z.ground.set(ground.subarray(a, b), a); w.edge.set(edge.subarray(a, b), a);
    w.dry.fill(1, a, b); w.shoal.fill(0, a, b);
  }
  g.hero.wet = z.wade(g.hero.x, g.hero.y);
  z.drying = undefined;
  z.groundDirty.push(area);
}

function traceScent(g: Game, at: Point) {
  if (flag(g, 'stirred:howl')) return;
  rouse(g, 'howl', false);
  for (const f of g.foes) if ((f.kind === 'dog' || f.kind === 'werewolf') && f.hp > 0) lure(g, f, at, 19);
  g.fx({ k: 'howl', x: at.x, y: at.y });
}
function crush(g: Game, p: Point) {
  if (flag(g, 'stirred:burst')) return;
  rouse(g, 'burst');
  g.fx({ k: 'quake', x: p.x, y: p.y });
  g.note('頭上の石が鳴る。横木の間が落ちてくる。', 'warn');
  const c = mark(g, 'c'), side = p.x < c.x ? -1 : 1;
  for (let i = 0; i < 6; i++) {
    const q = { x: c.x + (2.5 - i) * 224 * side, y: c.y };
    fall(g, circle(q.x, q.y, 101), 1.2 + i * 0.51, 'shadow', 'rock', 31, 'blunt', 118);
  }
}

function stone(g: Game, s: Shape): boolean {
  const p = mark(g, 'c');
  return Math.abs(s.x - p.x) < 694 && Math.abs(s.y - p.y) < 128;
}

export const BELOW: Record<string, Mech> = {
  barrows: {
    tick(g, dt) {
      const m = g.mechState, p = mark(g, 'bed');
      if (flag(g, 'seventh')) return;
      if (!m.said && at(g, 'c', 252)) {
        m.said = 1;
        g.note('六つの石棺。花の置かれた空き地でだけ、足音が消える。', 'info');
      }
      if (dist(g.hero, p) > 45 || !quiet(g)) { m.still = 0; return; }
      m.still = (m.still ?? 0) + dt;
      if (m.still < 1.65) return;
      done(g, 'seventh');
      rouse(g, 'seventh');
      g.fx({ k: 'bury', ...p });
      g.note('七人目の分の土が沈み、金具が覗いた。', 'place');
    },
    blow(g, s) {
      if (!at(g, 'c', 307) || flag(g, 'stirred:eighth')) return;
      const p = mark(g, 'c');
      if (!inShape(s, p.x, p.y, 182)) return;
      rouse(g, 'eighth'); g.note('鎧の音が重なる。八人目だ。', 'warn');
    },
  },
  cellars: {
    use(g, s) {
      if (s.id.startsWith('bung')) uncork(g, +s.id.slice(4));
      if (s.id === 'lantern') {
        g.igniteAt(s.x, s.y, 132, false, null);
        g.fx({ k: 'blast', x: s.x, y: s.y, type: 'fire', r: 44 });
        g.mechState.lit = 1;
      }
    },
    blow(g, s, hit) {
      for (let i = 0; i < 6; i++) {
        const q = spot(g, 'bung' + i);
        if (!inShape(s, q.x, q.y, 21)) continue;
        if (!flag(g, q.id)) uncork(g, i);
        if (hit.type === 'fire') g.igniteAt(q.x, q.y, 18, false, hit.hazard ? null : hit.kit);
      }
    },
    wait: (g, id) => id === 'lantern' && (!!g.mechState.lit || !g.patches.some(p => p.kind === 'oil')),
  },
  wolfden: {
    tick(g) {
      if (flag(g, 'stirred:howl') || g.hero.dead > 0) return;
      if (at(g, 'a', 211) && !g.mechState.told) {
        g.mechState.told = 1; g.note('血を吸った石だけ、爪で削られている。', 'info');
      }
      if (g.hero.hp > g.stats.hp * 0.55) return;
      traceScent(g, g.hero);
      g.note('傷から垂れた血に、あちこちで鼻を鳴らす音がした。', 'warn');
    },
    dead(g, f) {
      if (f.kind !== 'dog' || flag(g, 'stirred:howl')) return;
      traceScent(g, f);
      g.note('犬の血の匂いに、群れが寄ってくる。', 'warn');
    },
    use(g, s) {
      if (s.id !== 'scraps') return;
      const p = mark(g, 'y');
      traceScent(g, p);
      for (const f of g.foes) if (f.kind === 'dog' || f.kind === 'werewolf') lure(g, f, p, 23);
      g.fx({ k: 'bloodpay', ...p });
      g.note('肉の落ちた穴へ足音が遠ざかる。', 'place');
    },
  },
  saltcellar: {
    enter(g) {
      // 運ぶ途中で戻った時は一袋を元に戻す。皿に載せた時も水に捨てた時も、二袋目はない。
      if (!flag(g, 'spent')) undo(g, 'sack');
    },
    use(g, s) {
      if (flag(g, 'spent')) return false;
      const m = g.mechState;
      if (s.id === 'sack') {
        if (m.carry) return false;
        m.carry = 1;
        shoulder(g);
        g.note('袋の口が閉じない。中央の水に入ると塩が溶ける。', 'info');
      } else if (s.id === 'weigh') {
        if (!m.carry) { g.note('空いた皿の底に、粗い塩が残っている。', 'info'); return false; }
        done(g, 'spent'); m.carry = 0;
        shoulder(g);
        cache(g, s, 'ration', ['contagion', 'molt', 'quack']);
        g.note('塩の重みで皿が下がる。台の隠し底が開いた。', 'place');
      }
    },
    tick(g, dt) {
      const m = g.mechState, h = g.hero;
      if (!m.carry) return;
      if (h.dead > 0 || !inBrine(g, h)) { shoulder(g); return; }
      m.carry = Math.max(0, m.carry - dt * 0.48);
      shoulder(g);
      if (g.tick % 12 === 0) g.fx({ k: 'splash', x: h.x, y: h.y, r: 27 });
      if (m.carry > 0) return;
      // 破れた袋はもう拾えない。荷を捨てて渡れば足元の蛭も動けなくなる。
      done(g, 'spent');
      for (const f of g.foes) if (inBrine(g, f) && f.hp > 0 && ['leech', 'worm', 'bloated'].includes(f.kind)) {
        wound(g, f, h, 72, 'holy');
        if (f.hp > 0) { stagger(g, f, 2.3); f.slow = 8; }
      }
      g.note('塩が板の下に広がり、蛭が一斉に浮いた。', 'place');
    },
    wait(g, id) { return id === 'sack' ? !!g.mechState.carry : id === 'weigh' && !g.mechState.carry; },
  },
  oldmine: {
    blow(g, s, _hit, shot) {
      if (shot?.rang || flag(g, 'stirred:burst') || !stone(g, s)) return;
      if (shot) shot.rang = true;
      const m = g.mechState;
      if (m.sound !== undefined && g.tick - m.sound < 21) return;
      m.echo = m.sound !== undefined && g.tick - m.sound < 168 ? m.echo + 1 : 1;
      m.sound = g.tick;
      g.fx({ k: 'creak', x: s.x, y: s.y, r: m.echo * 22 });
      if (m.echo === 1) g.note('横木が一度、鳴り返した。', 'info');
      if (m.echo === 2) g.note('二度。梁から砂がこぼれる。', 'warn');
      if (m.echo > 2) crush(g, s);
    },
  },
  ashtomb: {
    enter(g) {
      if (flag(g, 'label') && !flag(g, 'peel')) g.mechState.mask = 1;
      if (flag(g, 'peel') && !flag(g, 'gift:ash')) spot(g, 'peel').after = ['remnantset', REMNANT.shards, 0];
    },
    use(g, s) {
      if (s.id === 'label') {
        g.note('「' + ORIGINS[g.origin].name + '」の札が一枚。この間では、死者に混じって歩ける。', 'place');
        g.mechState.mask = 1;
      }
      if (s.id === 'peel') {
        g.mechState.mask = 0;
        cache(g, s, 'ash', ['bounty', 'hallow', 'watcher']);
        for (const f of near(g, s, 1190)) lure(g, f, s, 11);
        g.note('札が白くなる。四方から壺の蓋が落ちる音。', 'warn');
      }
    },
    tick(g) {
      // 読み込み直後、最初の索敵より先に隠す。攻撃した時には最大でも一瞬で気付ける。
      if (!g.mechState.mask) return;
      for (const f of g.foes) if (f.state === 'sleep') f.cds.unseen = 0.032;
    },
    blow(g) {
      if (!g.mechState.mask || flag(g, 'peel')) return;
      done(g, 'peel');
      const jar = spot(g, 'peel');
      jar.after = ['remnantset', REMNANT.shards, 0];
      g.fx({ k: 'potbreak', x: jar.x, y: jar.y, r: 35, a: g.hero.heading });
      g.mechState.mask = 0;
      g.note('壺にひびが入り、自分の名が読めなくなった。', 'warn');
      // 札が割れる一撃で、同じ墓に入った影が一つ、戦列に加わる。
      g.summon('shade', g.hero.x, g.hero.y, 17, { dmg: g.stats.wpn * 0.89, type: 'holy', poise: 12 }, g.stats.hp * 0.72);
    },
    wait: (_g, id) => id === 'peel',
  },
  cistern: {
    enter(g) {
      if (flag(g, 'bottom')) drainCistern(g);
      else g.zone.drying = bedOfCistern(g);
    },
    use(g, s) {
      if (s.id !== 'waste' || flag(g, 'bottom') || g.mechState.run) return false;
      const p = mark(g, 'c');
      g.mechState.run = 5.6;
      s.look = ['remnantset', REMNANT.unchained, 0];
      g.note('鎖が抜ける。柱の向こうへ回れ。', 'warn');
      g.fx({ k: 'gateopen', ...p });
    },
    tick(g, dt) {
      const m = g.mechState;
      if (!m.run) return;
      const c = mark(g, 'c'), h = g.hero;
      m.run = Math.max(0, m.run - dt);
      const pull = (q: Point) => dist(q, c) > 23 && dist(q, c) <= 540 && g.zone.sees(q.x, q.y, c.x, c.y);
      if (m.run <= 4.4) {
        if (pull(h) && h.dead <= 0 && h.ghost <= 0) {
          const d = angle(h, c);
          // 足を取られても徒歩で流れに逆らえる。初めのうちは弱く、白い波が立つ頃に最も強くなる。
          const drag = 39 * Math.min(1, (4.4 - m.run) * 1.38, m.run);
          g.heroMove(dt * Math.cos(d) * drag, dt * Math.sin(d) * drag);
        }
        for (const f of near(g, c, 540)) if (f.z < 10 && pull(f)) {
          const a = angle(f, c);
          f.vx += Math.cos(a) * dt * 934; f.vy += Math.sin(a) * dt * 934;
        }
      }
      if (!m.drain && m.run <= 3.4) {
        m.drain = 1;
        // 水は外から引く。外周を柱より手前までに収め、引いた直後に退いた人を背中から打たない。
        for (const [r, inner, wind] of [[161, 122, 1.37], [103, 68, 1.91]] as const)
          fall(g, ring(c.x, c.y, r, inner), wind, 'water', 'splash', 15, 'blunt', 45);
        fall(g, circle(c.x, c.y, 60), 2.46, 'water', 'splash', 28, 'blunt', 144);
      }
      if (m.run > 0) return;
      done(g, 'bottom'); drainCistern(g);
      g.note('鉄格子に棺と櫃がひっかかった。', 'place');
    },
    wait: (g, id) => id === 'waste' && !!g.mechState.run,
  },
};
