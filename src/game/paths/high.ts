import { HIGHSET } from '../../world/land/highset';
import type { Game } from '../game';
import { openGate, type Mech } from '../mechanisms';
import { circle, inShape, line, stagger, type Shape } from '../combat';
import { at, cache, dist, done, fall, flag, forward, lure, mark, near, rouse, spot, angle, type Point } from './wayside';

function closeTomb(g: Game) {
  const p = spot(g, 'slate');
  p.after = ['highset', HIGHSET.epitaph, p.look?.[2] ?? 0];
}

function taps(s: Shape, p: Point, r: number): boolean {
  return inShape(s, p.x, p.y, r);
}

// 声の回数は区画を離れても残る。返事のあった坑道の印もそれに揃える。
function voiceLight(g: Game, n: number) {
  const p = mark(g, ['e', 'y', 'f'][n - 1]);
  g.zone.lights.push({ ...p, z: 73, r: 249, k: 1.1, fire: false, soft: true, rgb: [0.66, 0.74, 0.98], flicker: 0.14 });
  return p;
}

function giveWay(g: Game): void {
  if (g.mechState.giving || flag(g, 'open')) return;
  const p = spot(g, 'brace'), dest = mark(g, 'z'), d = angle(p, dest);
  // 梁が軋む予兆の間はまだ立っている。崩落した瞬間に残骸に替える。
  const fallen = p.after;
  p.after = p.look;
  done(g, 'brace'); g.mechState.giving = 1;
  g.note('土留めが軋む。', 'warn');
  rouse(g, 'brace');
  g.fx({ k: 'wallhit', x: p.x, y: p.y });
  const q = forward(p, d, -91);
  fall(g, line(q.x, q.y, d, 316, 36), 1.34, 'crack', 'slam', 17, 'blunt', 276, () => {
    p.after = fallen;
    openGate(g, true); rouse(g, 'breach');
    g.fx({ k: 'postfell', x: p.x, y: p.y, text: 'timber', r: 79 });
    g.note('落ちた土の向こうにも格子がある。', 'place');
  });
}

function splash(g: Game, i: number): void {
  const p = spot(g, 'pot-' + i);
  if (flag(g, 'spilt' + i)) return;
  done(g, p.id); done(g, 'spilt' + i);
  g.fx({ k: 'potbreak', x: p.x, y: p.y });
  const n = g.patches.length;
  g.patches = g.patches.filter(q => q.kind !== 'fire' || dist(q, p) > 177);
  if (g.patches.length < n) {
    for (const f of near(g, p, 192)) {
      f.cds.shatter = 9; f.burn = f.burnT = f.oil = 0; f.burnKit = undefined;
      if (f.rank < 2) stagger(g, f, 1.46);
    }
    g.fx({ k: 'splash', x: p.x, y: p.y, r: 138 });
    g.note('灰汁が沸き、鎧の継ぎ目を開いた。', 'place');
    cache(g, p, 'alkali', ['shards', 'disarm', 'rubble']);
    return;
  }
  g.note('灰汁がこぼれた。火を浴びせれば沸く。', 'warn');
  g.mechState['lye' + i] = 7;
  g.foePatch('rot', p.x, p.y, 79, 7, 1.72);
}

function peal(g: Game): void {
  const m = g.mechState;
  if (!flag(g, 'cast') || m.silent > 0) return;
  m.silent = 13.3; m.peal = g.tick;
  const p = mark(g, 'c');
  g.fx({ k: 'bell', ...p, r: 342 });
  for (const f of near(g, p, 426)) {
    if (f.kind === 'bell' || f.kind === 'wraith') {
      f.mark = 6; stagger(g, f, 1.83);
    } else g.wake(f);
  }
  for (const s of g.shots) if (s.team === 'foe' && dist(s, p) < 426) {
    s.team = 'hero'; s.vx *= -1.3; s.vy *= -1.3; s.home = 0;
    s.hit = { type: 'holy', dmg: g.stats.wpn * 1.42, hazard: true, far: true };
    s.life = s.t + 0.85;
  }
  g.note('鐘の音が返ってくる。', 'place');
}

export const HEIGHTS: Record<string, Mech> = {
  gaol: {
    enter(g) {
      if (flag(g, 'open')) openGate(g, true);
      else if (flag(g, 'brace')) giveWay(g);
    },
    use(g, s) { if (s.id === 'brace') giveWay(g); },
    blow(g, s) { if (!flag(g, 'brace') && taps(s, spot(g, 'brace'), 16)) giveWay(g); },
  },
  windgraves: {
    tick(g, dt) {
      const c = mark(g, 'c'), lee = mark(g, 'lee'), d = angle(c, mark(g, 'z'));
      const t = (g.tick + g.zone.seed % 263) % 377;
      if (t > 264) return;
      const k = Math.sin(t * Math.PI / 264);
      // 風除けには後ろに一人隠れるだけの幅がある。弾速は変えず、風に直角な成分だけが流れる。
      for (const s of g.shots) {
        const v = Math.hypot(s.vx, s.vy);
        if (v < 20 || dist(s, c) > 682 || dist(s, lee) < 104) continue;
        const a = Math.atan2(s.vy, s.vx), q = a + Math.sin(d - a) * k * 194 * dt / v;
        s.vx = v * Math.cos(q); s.vy = v * Math.sin(q);
      }
      if (!at(g, 'c', 779)) return;
      if (!g.mechState.wind) { g.mechState.wind = 1; g.note('横風が矢をさらう。石垣の裏で旗が垂れている。', 'place'); }
      if (t % 7 === 0) {
        const p = forward(g.hero, d, -210, g.tick * 39 % 340 - 170);
        g.fx({ k: 'gust', ...p, a: d, r: 383 });
      }
    },
  },
  kilnunder: {
    use(g, s) { if (s.id.startsWith('pot-')) splash(g, +s.id.slice(-1)); },
    blow(g, s, hit) {
      for (let i = 0; i < 3; i++) {
        if (!flag(g, 'pot-' + i) && taps(s, spot(g, 'pot-' + i), 14)) splash(g, i);
        if (g.mechState['lye' + i] > 0 && hit.type === 'fire' && taps(s, spot(g, 'pot-' + i), 78)) boil(g, i);
      }
    },
    tick(g, dt) {
      for (let i = 0; i < 3; i++) {
        const k = 'lye' + i;
        if (!(g.mechState[k] > 0)) continue;
        g.mechState[k] -= dt;
        if (g.patches.some(p => p.kind === 'fire' && dist(p, spot(g, 'pot-' + i)) <= 79 + p.r)) boil(g, i);
      }
    },
  },
  ashvillage: {
    tick(g, dt) {
      if (flag(g, 'uncovered')) return;
      const m = g.mechState, h = g.hero;
      if (!at(g, 'dolls', 114) || h.dead > 0) {
        if (m.dig) m.dig = 0;
        return;
      }
      if (!m.found) { m.found = 1; g.note('足を止めると灰が落ち着く。窓の下に取っ手が見えた。', 'info'); }
      if (h.act || h.moving) {
        m.dig = 0;
        if (h.act?.kind === 'dodge' && !flag(g, 'stirred:rafters')) rouse(g, 'rafters');
        return;
      }
      m.dig = (m.dig ?? 0) + dt;
      if (g.tick % 28 === 0) g.fx({ k: 'snuff', ...mark(g, 'dolls') });
      if (m.dig >= 2.7) {
        done(g, 'uncovered');
        g.fx({ k: 'gateopen', ...mark(g, 'dolls') }); g.note('灰の下から車輪と櫃が出た。', 'place');
      }
    },
  },
  foundry: {
    use(g, s) {
      if (s.id === 'tongue') g.note('重い。広間に吊るした鐘と、同じ刻印だ。', 'place');
      if (s.id === 'cast') g.fx({ k: 'wallhit', x: s.x, y: s.y });
      if (s.id === 'strike') {
        if (g.mechState.silent > 0) { g.note('鐘はまだ震えている。', 'info'); return false; }
        peal(g);
      }
    },
    blow(g, s) { if (flag(g, 'cast') && taps(s, mark(g, 'c'), 25)) peal(g); },
    tick(g, dt) { if (g.mechState.silent > 0) g.mechState.silent -= dt; },
    wait(_g, id) { return id === 'strike'; },
  },
  ovenhouse: {
    use(g, s) {
      if (s.id === 'bread') {
        g.hero.flasks = g.stats.flask; g.heal(0.5 * g.stats.hp);
        g.note('釜底から、まだ温かいパンと薬瓶。', 'place');
      } else if (s.id === 'smoke') {
        cache(g, s, 'ledger', ['martyr', 'mourner', 'stray', 'pyre']);
        g.fx({ k: 'blast', x: s.x, y: s.y, r: 135, type: 'fire' });
        g.note('煙に手足が生えた。', 'warn');
      }
    },
  },
  echomine: {
    enter(g) {
      for (let i = 1; i <= Math.min(3, flag(g, 'voices')); i++) voiceLight(g, i);
    },
    use(g, s) {
      if (s.id !== 'hail') return;
      const n = done(g, 'voices', flag(g, 'voices') + 1);
      if (n >= 4) {
        done(g, 'fourth'); rouse(g, 'fourth');
        g.fx({ k: 'bell', ...mark(g, 'a'), r: 234 });
        g.note('口を閉じても、声が返ってくる。', 'warn');
        return;
      }
      g.fx({ k: 'crank', ...voiceLight(g, n), n: n / 3 });
      if (n === 3) done(g, 'ore');
      g.note(['', '遠くで灯が揺れた。', '……二つ。', '三つ目の灯の下で、箱が開いた。'][n], 'place');
    },
    wait(g, id) { return id === 'hail' && flag(g, 'voices') >= 3; },
  },
  masoncamp: {
    enter(g) { if (flag(g, 'filled')) closeTomb(g); },
    // 墓石は一人分。刻んだ場で斃れた者を先に取るため、雑兵を離してから親方を連れ込む。
    use(g, s) {
      if (s.id !== 'slate') return;
      g.note('「最初の一人をここへ」　溝に血が残る。', 'place');
      const to = mark(g, 'c');
      for (const f of near(g, mark(g, 'z'), 172)) lure(g, f, to, 18);
    },
    tick(g) {
      if (!flag(g, 'slate') || flag(g, 'filled')) return;
      const p = mark(g, 'c');
      if (g.tick % 90 === 0 && at(g, 'c', 280)) g.tell(null, circle(p.x, p.y, 154), 1.25, true, true, 'safe');
    },
    dead(g, f) {
      if (!flag(g, 'slate') || flag(g, 'filled') || f.noLoot) return;
      const p = mark(g, 'c');
      if (dist(p, f) > 154) return;
      done(g, 'filled'); closeTomb(g);
      const b = g.bodies.find(q => q.id === f.id);
      if (b) g.takeCorpse(b);
      // 親方と一緒に来た骸骨の pack にも同じ名が付く。本人の銘で見分ける。
      if (f.name && f.name === g.zone.packs[f.pack - 1]?.name) {
        cache(g, p, 'epitaph', ['rubble', 'wallop', 'anchored', 'piledriver']);
        g.note('石に親方の名が残った。日付は空白。', 'place');
      } else {
        g.dropMat(p.x, p.y, 'stone', 36);
        g.note('石は埋まった。用意してあった石材が余る。', 'place');
      }
    },
  },
};

function boil(g: Game, i: number) {
  const p = spot(g, 'pot-' + i);
  g.mechState['lye' + i] = 0;
  g.patches = g.patches.filter(q => q.kind !== 'fire' && q.kind !== 'rot' || dist(q, p) > 142);
  fall(g, circle(p.x, p.y, 139), 0.82, 'water', 'splash', 13, 'fire', 94, () => {
    for (const f of near(g, p, 171)) f.cds.shatter = 7;
    cache(g, p, 'alkali', ['shards', 'disarm', 'rubble']);
  });
}
