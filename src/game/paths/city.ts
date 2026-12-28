import { REMNANT } from '../../world/land/remnantset';
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { circle, inShape, line, type Shape } from '../combat';
import { darkness } from '../clock';
import { at, cache, dist, done, fall, flag, mark, near, rouse, spot, undo, angle, lure } from './wayside';

function registers(g: Game): void {
  const ink = flag(g, 'ink');
  if (!ink && !flag(g, 'copied')) return;
  // 写すか消すかを決めた後も、受付では選んだ跡を、奥では閉じた原本を見せる。
  for (const [id, v] of [['ink', ink ? REMNANT.defaced : REMNANT.scroll], ['copied', REMNANT.sealed]] as const) {
    const p = spot(g, id);
    g.movingProps.push({ kind: 'remnantset', v, x: p.x, y: p.y, dir: p.look![2] });
  }
  if (!ink || flag(g, 'blot')) return;
  const east = mark(g, 'd'), west = mark(g, 'b'), desk = mark(g, 'y');
  const side = Math.sign(east.x - west.x);
  let i = 0, j = 0;
  for (const f of g.foes) {
    // 書記は初めから村名を知っている。配下も含めて書記の室だけが墨に反応しない。
    const pack = g.zone.packs[f.pack - 1];
    if (!pack || pack.name || f.state !== 'sleep') continue;
    f.cds.unseen = 3600;
    if (dist(pack, east) < 159) {
      const x = east.x + 126 * side, y = east.y + (i++ - 2.5) * 49 * Math.sign(desk.y - east.y);
      f.post = { x, y, heading: side > 0 ? 0 : Math.PI };
    } else if (dist(pack, west) < 179) {
      const x = west.x - 77 * side, y = west.y + (j++ - 1) * 94;
      f.post = { x, y, heading: side > 0 ? Math.PI : 0 };
    }
  }
}

function bellStrike(g: Game, s: Shape): void {
  if (flag(g, 'toll') || flag(g, 'mute')) return;
  const c = mark(g, 'c');
  if (!inShape(s, c.x, c.y, 183)) return;
  done(g, 'toll'); rouse(g, 'toll');
  g.fx({ k: 'bell', ...c, r: 323 });
  g.note('天井の上で鐘が割れた。', 'warn');
}

function movingSheet(g: Game): number {
  return (g.zone.seed >>> 3) % 5;
}

export const CAPITAL: Record<string, Mech> = {
  tannery: {
    use(g, s) {
      if (s.id !== 'rinse') return;
      if (g.mechState.stain) {
        g.mechState.stain = 0;
        g.hero.statuses.rot = 0;
        g.note('水に赤い油が浮いた。', 'info');
      } else g.note('水は冷たい。', 'info');
    },
    tick(g) {
      const m = g.mechState, h = g.hero;
      if (g.tick % 4 || h.dead > 0) return;
      if (!m.stain && at(g, 'b', 604) && h.ghost <= 0) {
        for (let i = -2; i <= 2; i++) if (at(g, 'spill' + i, 47)) {
          m.stain = 1;
          g.note('靴に臭いが染みた。角の水盤で洗えそうだ。', 'warn');
          break;
        }
      }
      if (!m.stain) return;
      if (h.moving && g.tick % 16 === 0) g.fx({ k: 'stain', x: h.x, y: h.y });
      if (at(g, 'c', 420) && !flag(g, 'stirred:scent')) {
        rouse(g, 'scent');
        g.note('布の裏で鼻を鳴らす音がした。', 'warn');
      }
      if (g.tick % 36 === 0) for (const f of near(g, h, 489)) if (f.kind === 'hand' || f.kind === 'zombie') g.wake(f);
    },
    wait(g, id) { return id === 'rinse' && !g.mechState.stain; },
  },
  namestore: {
    enter: registers,
    use(g, s) {
      if (s.id !== 'ink' && s.id !== 'copied') return;
      registers(g);
      g.fx({ k: 'stir', x: s.x, y: s.y, z: 24, text: 'paper' });
      if (s.id === 'ink') {
        g.note('番兵が棚に向き直る。体が触れるか、武器を振れば気づかれる。', 'place');
      } else {
        cache(g, s, 'first', ['second', 'echo', 'duel', 'double']);
        for (const f of near(g, s, 1030)) if (f.kind === 'wraith') g.wake(f);
        g.note('写した覚えのない筆跡が重なった。', 'place');
      }
    },
    blow(g) {
      if (!flag(g, 'ink') || flag(g, 'blot')) return;
      done(g, 'blot');
      for (const f of g.foes) if (f.cds.unseen > 0) {
        f.cds.unseen = 0;
        delete f.post;
      }
      g.fx({ k: 'stir', x: g.hero.x, y: g.hero.y, z: 31, text: 'paper' });
      g.note('書庫の奥で頁を繰る音がする。', 'warn');
    },
  },
  hospice: {
    use(g, s) {
      if (s.id === 'take') {
        g.hero.flasks = g.stats.flask;
        rouse(g, 'fever');
        g.note('棚が寝台に当たった。六番が起きる。', 'warn');
      } else if (s.id === 'give') {
        if (!g.hero.flasks) {
          undo(g, 'give');
          g.note('薬瓶が空だ。', 'info');
          return;
        }
        g.hero.flasks--;
        cache(g, s, 'pillow', ['exchange', 'stitch', 'quack', 'bite']);
        g.note('枕の裏に、抜いた歯と包帯があった。', 'place');
      }
    },
    wait(g, id) { return id === 'give' && !g.hero.flasks; },
  },
  underbells: {
    blow: bellStrike,
    use(g, s) {
      if (s.id === 'mute' && !flag(g, 'toll')) {
        g.fx({ k: 'snuff', x: s.x, y: s.y });
        g.note('綱を受け止めた。柱の向こうは静かだ。', 'place');
        g.dropMat(s.x, s.y, 'iron', 12);
      }
    },
  },
  mint: {
    use(g, s) {
      if (s.id === 'blank') g.note('型打ち台の下を通せば裏にも刻める。', 'place');
      if (s.id === 'pay') {
        if (flag(g, 'stamped')) {
          cache(g, s, 'coin', ['bounty', 'return', 'ferry', 'reflect']);
          g.note('表に門。裏には、こちらを向く顔。', 'place');
        } else { g.dropMat(s.x, s.y, 'iron', 35); g.note('裏は磨いたままだ。', 'place'); }
      }
    },
    tick(g) {
      if (!at(g, 'c', 764) || g.hero.dead > 0) return;
      for (let i = 0; i < 4; i++) {
        if ((g.tick + i * 48) % 204 !== 0) continue;
        const p = mark(g, 'die' + i);
        fall(g, circle(p.x, p.y, 68), 0.88, 'shadow', 'thud', 16, 'blunt', 208, () => {
          if (!flag(g, 'blank') || flag(g, 'stamped') || flag(g, 'pay')) return;
          if (dist(g.hero, p) > 71) return;
          done(g, 'stamped');
          g.note('一枚、裏まで打てた。', 'place');
        });
      }
    },
  },
  schoolhouse: {
    tick(g) {
      if (g.tick % 23 || g.hero.dead > 0 || darkness(g.time) < 0.7) return;
      if (at(g, 'z', 478) && !flag(g, 'stirred:evening')) {
        rouse(g, 'evening'); g.note('奥の机から、読み上げる声がする。', 'warn');
      }
      if (at(g, 'd', 340) && !flag(g, 'stirred:extra')) rouse(g, 'extra');
    },
    blow(g, s, hit) {
      if (darkness(g.time) < 0.7 || !at(g, 'z', 452) || (g.mechState.copy ?? 0) > g.tick) return;
      if (hit.hazard || hit.quiet) return;
      g.mechState.copy = g.tick + 151;
      // 机の列の向こうで、こちらの一手をなぞる。習字を始めた者まで巻き込める。
      const p = mark(g, 'z'), h = g.hero;
      const copy = g.zone.near(2 * p.x - h.x, 2 * p.y - h.y, 5, 70);
      const d = angle(copy, h);
      const shape = s.shape === 'line' || hit.far
        ? line(copy.x, copy.y, d, Math.min(414, dist(copy, h) + 69), 19)
        : circle(h.x, h.y, Math.min(91, Math.max(33, s.r)));
      g.fx({ k: 'vanish', ...copy });
      fall(g, shape, 1.17, 'holy', 'star', 11, 'holy');
    },
  },
  laundry: {
    tick(g) {
      if (flag(g, 'clean') || !at(g, 'c', 703)) return;
      const s = spot(g, 'linen' + movingSheet(g));
      if (s.look) s.look[2] = Math.sin(g.tick * 0.061) * 0.41;
      if (g.tick % 92 === 0) g.fx({ k: 'stain', x: s.x + 12, y: s.y + 8 });
    },
    use(g, s) {
      if (!s.id.startsWith('linen')) return;
      if (s.id === 'linen' + movingSheet(g)) {
        done(g, 'clean'); g.fx({ k: 'gateopen', x: s.x, y: s.y });
        g.note('綱の端が、向こうの干し場の櫃に繋がっていた。', 'place');
      } else {
        rouse(g, 'dirty'); g.note('布の下で足が床を蹴った。', 'warn');
      }
    },
    wait(g, id) { return id.startsWith('linen') && id !== 'linen' + movingSheet(g); },
  },
  coffinshop: {
    use(g, s) {
      if (s.id !== 'measure') return;
      g.note('縄が張った。棺屋がこちらの寸法を取りに来る。', 'warn');
      for (const f of rouse(g, 'measure')) { f.leash = 2360; g.wake(f); }
    },
    tick(g) {
      if (!flag(g, 'measure') || flag(g, 'measured') || g.tick % 6) return;
      const p = mark(g, 'hole'), q = g.foes.find(f => f.rank === 2 && f.hp > 0 && g.zone.packs[f.pack - 1]?.wake === 'measure');
      if (!q) return;
      q.leash = 2360;
      if (at(g, 'hole', 171) && dist(q, p) < 210) {
        lure(g, q, p, 2.5);
        if (dist(q, p) < 65) {
          done(g, 'measured'); q.root = 2.1; q.cds.shatter = 8;
          g.fx({ k: 'crank', ...p, n: 1 });
          cache(g, p, 'twine', ['snatch', 'hook', 'stake', 'bloom']);
        }
      }
    },
  },
};
