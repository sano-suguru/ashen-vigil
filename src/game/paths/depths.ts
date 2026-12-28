import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { REMNANT } from '../../world/land/remnantset';
import { circle, hurtAlly, hurtHero, inShape, line, ring, foeStrike } from '../combat';
import { foeDmg, foeHp } from '../scale';
import { STEP } from '../../core/ticks';
import { FIELDHOLD } from '../../world/land/fieldhold';
import { MARSHHOLD } from '../../world/land/marshhold';
import { HIGHHOLD } from '../../world/land/highhold';
import { angle, at, cache, dist, done, fall, flag, forward, hurtBoth, lure, mark, moving, near, rouse, spot, wound } from './wayside';

function down(g: Game, i: number) {
  const tag = 'load' + i, post = g.zone.props.find(p => p.tag === tag);
  if (!post || post.low) return;
  g.zone.open(tag);
  post.variant = FIELDHOLD.LOAD_DOWN; post.hidden = false; post.low = true;
}

function loose(g: Game, i: number) {
  const a = spot(g, 'loom' + i), p = mark(g, 'post' + i);
  done(g, 'loom' + i);
  const m = g.mechState;
  // 敵の攻撃で後から掛かった長い拘束まで解かない。
  if (m.bound === i + 1 && g.hero.statuses.root <= 0.64 - (g.tick - m.snag - 1) * STEP + 0.001) g.hero.statuses.root = 0;
  g.fx({ k: 'rope', x: p.x, y: p.y, a: angle(p, a), r: dist(p, a) });
  fall(g, circle(p.x, p.y, 71), 0.65, 'shadow', 'slam', 31, 'blunt', 154);
  g.after(0.65, () => down(g, i));
}

function cross(g: Game, id: string) {
  const h = g.hero;
  if (g.mechState.inside || h.dead > 0 || g.boss) return;
  g.mechState.inside = 1;
  const out = spot(g, id === 'slit' ? 'crawl' : 'slit'), end = mark(g, id === 'slit' ? 'c' : 'a');
  const target = forward(out, angle(out, end), 43);
  const p = g.zone.near(target.x, target.y, 7);
  g.fx({ k: 'cratebreak', x: h.x, y: h.y, a: h.heading, r: 28 });
  g.note('肩が土に擦れる。向こう側で小さな爪が鳴った。', 'info');
  const x = h.x, y = h.y;
  h.statuses.root = Math.max(h.statuses.root, 0.62);
  g.after(0.62, () => {
    g.mechState.inside = 0;
    if (h.dead > 0 || dist(h, { x, y }) > 44) return;
    g.placeHero(p); h.vx = 0; h.vy = 0;
    g.fx({ k: 'footfall', ...p, text: 'harrow', r: 16 });
  });
}

function darken(g: Game) {
  const pan = spot(g, 'spark');
  for (const l of g.zone.lights) if (dist(l, pan) < 3) { l.k = 0; l.fire = false; }
}

function pitch(g: Game, i: number) {
  if (g.boss || flag(g, 'ash' + i)) return;
  done(g, 'ash' + i);
  if (!i) darken(g);
  const p = mark(g, 'oil' + i);
  g.tell(null, circle(p.x, p.y, 79), 0.78, true, false, 'ember');
  g.after(0.78, () => {
    if (g.boss) return;
    g.fx({ k: 'blast', ...p, r: 71, type: 'fire' });
    g.igniteAt(p.x, p.y, 79);
    g.foePatch('fire', p.x, p.y, 76, 3.7, foeDmg(g.zoneLevel()) * 9);
    hurtBoth(g, circle(p.x, p.y, 79), 18, 'fire', 34);
    const seen = new Set<number>();
    for (const t of [1.2, 2.4, 3.6]) g.after(t, () => {
      if (g.boss) return;
      for (const f of near(g, p, 71)) {
        if (seen.has(f.id) || f.z > 6 || f.boss) continue;
        wound(g, f, p, 18, 'fire'); seen.add(f.id);
      }
    });
  });
  // 凹みに流れ込んだ油が伝う。途中から火を点けた場合は両方へ向かう。
  for (let j = 0; j < 11; j++) if (!flag(g, 'ash' + j) && dist(p, mark(g, 'oil' + j)) < 178) g.after(0.31, () => pitch(g, j));
}

/** 水門から来る押し波。杭の陰を伝えば、足の遅い者でも上れる。 */
export function canal(t: number, across: number): { speed: number; travel: number } {
  const core = Math.max(0, 1 - (across / 96) ** 2);
  const speed = 7 + core * 8, gust = 4 + core * 78;
  // 画面の泡は、流速（cos^4）を積分した距離だけ流す。波の切れ目で、泡が逆走しない。
  const a = Math.PI * t / 5.4;
  return {
    speed: speed + gust * Math.cos(a) ** 4,
    travel: speed * t + gust * (t * 0.375 + (Math.sin(a * 2) * 0.25 + Math.sin(a * 4) / 32) * 5.4 / Math.PI),
  };
}

function boat(g: Game, outbound: boolean) {
  const h = g.hero, m = g.mechState;
  if (m.aboard || h.dead > 0 || g.boss) return;
  const p = mark(g, outbound ? 'piera' : 'piery'), to = mark(g, outbound ? 'piery' : 'piera');
  // 往路は一度、同じ岸へ帰る。先に岸を歩けば、向こうから迎えに来る。
  const circleBack = outbound && !flag(g, 'returned') && !flag(g, 'crossed');
  g.embark(spot(g, outbound ? 'pass' : 'back'));
  const row = (a: { x: number; y: number }, b: { x: number; y: number }, last: boolean) => {
    moving(g, a, b, ['marshhold', MARSHHOLD.raft], 274, (q, d) => {
      if (h.dead > 0 || g.boss) { m.aboard = 0; h.z = 0; return true; }
      const pos = g.zone.near(q.x, q.y, 6);
      h.x = pos.x; h.y = pos.y; h.z = 7; h.wet = 0;
      if (g.tick % 19 === 0) g.fx({ k: 'splash', ...forward(q, d, -21), r: 24, a: d });
    }, () => {
      if (!m.aboard) return;
      if (!last) {
        g.note('舟が向きを変えた。', 'info');
        row(b, a, true);
      } else {
        h.z = 0; m.aboard = 0;
        const landing = spot(g, circleBack || !outbound ? 'pass' : 'back');
        const end = g.zone.near(landing.x, landing.y, 6);
        g.placeHero(end);
        if (circleBack) {
          done(g, 'returned'); g.note('同じ岸だ。舟底に、もう一つ船賃が転がっている。', 'place');
        } else {
          done(g, 'crossed');
          if (flag(g, 'returned')) cache(g, end, 'fare', ['return', 'ferry', 'javelin', 'rewind']);
        }
      }
    }, -Math.PI / 2);
  };
  row(p, circleBack ? mark(g, 'c') : to, !circleBack);
}

function hatch(g: Game, i: number) {
  const k = 'hatch' + i;
  if (flag(g, k)) return;
  done(g, k);
  const p = mark(g, 'brood' + i);
  g.fx({ k: 'cratebreak', ...p, r: 62 });
  if (i === (g.zone.seed >>> 0) % 3) {
    done(g, 'sheep'); g.fx({ k: 'bell', ...p, r: 49 });
    g.note('殻から鈴が転がった。巣の端で土が崩れる。', 'place');
    return;
  }
  rouse(g, k);
  g.note('割れた殻から、次々に子が這い出す。', 'warn');
}

function showSeam(g: Game, digs: number) {
  const p = spot(g, 'mine');
  if (digs >= 3) {
    p.after = ['remnantset', REMNANT.dugout, 0];
    done(g, 'exposed');
  } else if (digs > 0) {
    p.look = ['remnantset', digs === 1 ? REMNANT.chipped : REMNANT.cleft, 0];
    p.label = digs === 1 ? 'ひびに刃を当てる' : '割れ目をこじ開ける';
  }
}

// 一度の崩落。影は三つ重なるが、下にいる者は最も近い岩から一度だけ打たれる。
function caveIn(g: Game) {
  const p = spot(g, 'mine');
  const rocks = [0, 2.12, 4.39].map(a => {
    const q = forward(p, a, 59);
    const area = circle(q.x, q.y, 97);
    g.tell(null, area, 1.65, true, false, 'shadow');
    return area;
  });
  g.after(1.65, () => {
    showSeam(g, 3);
    if (g.boss) return;
    for (const s of rocks) {
      g.fx({ k: 'rock', x: s.x, y: s.y, r: s.r, type: 'blunt' });
      g.breakPots(s);
    }
    const nearest = (q: { x: number; y: number; r: number }, r = q.r) => {
      const s = rocks.reduce((a, b) => dist(q, a) <= dist(q, b) ? a : b);
      return inShape(s, q.x, q.y, r) ? s : undefined;
    };
    const raw = 26, dmg = raw * foeDmg(g.zoneLevel()), h = g.hero, rock = nearest(h, h.r - 1);
    if (rock) hurtHero(g, dmg, 'blunt', rock.x, rock.y, { push: 263 });
    for (const a of g.allies) if (a.hp > 0 && nearest(a)) {
      a.killer = undefined;
      hurtAlly(g, a, dmg);
    }
    for (const f of g.foes) {
      if (f.hp <= 0 || f.boss || f.hidden || f.z >= 18) continue;
      const s = nearest(f);
      if (s) wound(g, f, s, raw * 2, 'blunt', 263, 19);
    }
  });
}

function dig(g: Game): false | void {
  const m = g.mechState;
  if (m.wait > 0 || flag(g, 'vein') || g.boss) return false;
  const p = spot(g, 'mine'), d = angle(p, g.hero);
  m.wait = 1.4;
  m.digs = done(g, 'dug', (m.digs ?? 0) + 1);
  if (m.digs < 3) showSeam(g, m.digs);
  g.fx({ k: 'rock', x: p.x, y: p.y, r: 47 });
  if (m.digs === 1) {
    g.note('下から一度、叩き返された。', 'warn');
    fall(g, line(p.x, p.y, d, 270, 47), 0.82, 'crack', 'crackline', 18, 'blunt');
  } else if (m.digs === 2) {
    rouse(g, 'crack');
    fall(g, ring(p.x, p.y, 213, 66), 1.12, 'bone', 'ribrise', 22, 'pierce');
    g.note('岩の奥が空洞だ。音に虫が集まった。', 'warn');
  } else {
    done(g, 'vein');
    caveIn(g);
    g.note('天井にひびが走った。離れろ。', 'warn');
  }
}

export const DEEPEST: Record<string, Mech> = {
  gallowsdeep: {
    enter(g) { for (let i = 0; i < 4; i++) if (flag(g, 'loom' + i)) down(g, i); },
    blow(g, shape) {
      for (let i = 0; i < 4; i++) {
        if (flag(g, 'loom' + i)) continue;
        const p = spot(g, 'loom' + i), q = mark(g, 'post' + i);
        for (let j = 0; j < 20; j++) {
          const t = j / 20;
          if (!inShape(shape, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, 9)) continue;
          loose(g, i); break;
        }
      }
    },
    use(g, s) { if (s.id.startsWith('loom')) loose(g, +s.id.slice(-1)); },
    tick(g, dt) {
      if (!at(g, 'c', 836)) return;
      const m = g.mechState;
      if (m.knot > 0) { m.knot -= dt; return; }
      const h = g.hero;
      if (h.ghost > 0 || h.act?.kind === 'dodge') return;
      for (let i = 0; i < 4; i++) {
        if (flag(g, 'loom' + i)) continue;
        const p = spot(g, 'loom' + i), q = mark(g, 'post' + i);
        if (dist(h, p) + dist(h, q) > dist(p, q) + 0.9) continue;
        m.bound = i + 1; m.snag = g.tick;
        h.statuses.root = Math.max(h.statuses.root, 0.64);
        m.knot = 2.7;
        g.fx({ k: 'bind', x: h.x, y: h.y, r: 31 });
        if (!m.warn) { m.warn = 1; g.note('足に縄が掛かった。刃や矢で切れる。', 'warn'); }
        fall(g, circle(h.x, h.y, 52), 1.26, 'noose', 'hang', 19, 'blunt', 73).active = () => !flag(g, 'loom' + i);
      }
    },
  },
  swordsdeep: {
    wait(g, id) { return (id === 'slit' || id === 'crawl') && (id === 'crawl' || !!g.mechState.inside || !!flag(g, 'stirred:theft')); },
    use(g, s) { if (s.id === 'slit' || s.id === 'crawl') cross(g, s.id); },
    tick(g) {
      if (!at(g, 'c', 241) || flag(g, 'stirred:theft')) return;
      const chest = g.zone.spots.find(s => s.kind === 'chest' && dist(s, mark(g, 'c')) < 256);
      if (chest && flag(g, chest.id)) {
        rouse(g, 'theft');
        g.note('細い穴から足音が重なって聞こえる。', 'warn');
      }
    },
  },
  bridgedeep: {
    use(g, s) {
      if (s.id !== 'wage') return;
      g.note('家へ送る荷に、袋を一つ戻した。上を行く荷車が止まった。', 'place');
      g.fx({ k: 'gateopen', x: s.x, y: s.y });
    },
    tick(g, dt) {
      if (flag(g, 'wage') || !at(g, 'c', 955)) return;
      const m = g.mechState;
      m.cart = (m.cart ?? 0.25) - dt; if (m.cart > 0) return;
      m.cart = 6.2;
      const c = mark(g, 'c');
      // 頭上の車軸が橋脚を順に踏む。外側の石の下は落ちてこない。
      const sign = m.cross ? 1 : -1;
      m.cross = +(sign === -1);
      if (!m.warned) { m.warned = 1; g.note('頭上を荷車が進む。梁と梁の間から小石が降ってきた。', 'warn'); }
      for (let j = 0; j < 8; j++) {
        const p = forward(c, 0, (j - 3.5) * sign * 193, j % 2 ? 26 : -26);
        g.after(j * 0.47, () => {
          if (flag(g, 'wage') || g.boss) return;
          fall(g, circle(p.x, p.y, 116), 1.22, 'shadow', 'rock', 26, 'blunt', 167);
        });
      }
    },
  },
  chapeldeep: {
    enter(g) { if (flag(g, 'ash0')) darken(g); },
    use(g, s) { if (s.id === 'spark') pitch(g, 0); },
    blow(g, s, hit) {
      if (!(hit.type === 'fire' || hit.burn)) return;
      for (let i = 0; i < 11; i++) {
        const p = mark(g, 'oil' + i);
        if (inShape(s, p.x, p.y, 74)) pitch(g, i);
      }
    },
    tick(g) {
      if (!at(g, 'c', 656) || g.tick % 10) return;
      for (let i = 0; i < 11; i++) {
        if (flag(g, 'ash' + i)) continue;
        const p = mark(g, 'oil' + i), f = near(g, p, 68);
        if (f.some(q => q.burnT > 0) || g.patches.some(q => q.kind === 'fire' && dist(q, p) < q.r + 67)) pitch(g, i);
        for (const q of f) if (q.z < 7 && !q.boss) q.oil = 2.6;
        if (dist(g.hero, p) < 72 && !g.mechState.warn) { g.mechState.warn = 1; g.note('油が靴の底に絡む。倒れかけた火皿がある。', 'info'); }
      }
    },
  },
  valleydeep: {
    tick(g, dt) {
      if (!at(g, 'breast', 1020)) return;
      const m = g.mechState, c = mark(g, 'breast'), h = g.hero;
      const prev = m.pulse ?? -1;
      m.pulse = prev < 0 ? 0 : (prev + dt) % 5.8;
      if (prev >= 0 && m.pulse > prev && (prev > 1.47 || m.pulse <= 1.47)) return;
      const second = m.pulse >= 1.47, part = second ? 1 : -1;
      g.fx({ k: 'pulse', x: c.x, y: h.y, text: 'rib', n: +second });
      // あばらの両側から圧す二拍。重ならない足場まで走り切る間がある。
      for (const sign of [-1, 1]) {
        const p = forward(c, 0, sign * 100, part * 98), s = line(p.x, p.y - 620, 1.570796, 1240, 106);
        g.tell(null, s, 0.94, true, false, 'bone');
      }
      g.after(0.94, () => {
        if (g.boss) return;
        const y = c.y + part * 98;
        if (Math.abs(h.y - y) < 630 && Math.abs(h.x - c.x) <= 222) {
          const p = { x: c.x + Math.sign(h.x - c.x || 1) * 226, y: h.y };
          foeStrike(g, null, circle(p.x, p.y, 241), foeDmg(g.zoneLevel()) * 22, 'blunt', { push: 242 });
        }
        for (const f of near(g, c, 746)) if (Math.abs(f.x - c.x) < 214 && Math.abs(f.y - y) <= 630) wound(g, f, c, 32, 'blunt', 123);
        g.fx({ k: 'ribrise', x: c.x, y: Math.min(y + 580, Math.max(y - 580, h.y)), a: 0, r: 116 });
      });
    },
  },
  fortdeep: {
    use(g, s) {
      if (!s.id.startsWith('cell')) return;
      if (s.id === 'cell2') {
        done(g, 'prison');
        for (const x of [-28, 17]) g.summon('shade', s.x + x, s.y, 38, { type: 'holy', dmg: 12 * foeHp(g.zoneLevel()), poise: 13 }, g.stats.hp * 0.7);
        g.note('二人が牢から出た。片方が奥の金具を外す。', 'place');
      } else {
        g.note(s.id === 'cell0' ? '桶が鳴り、縄の端がこちらへ伸びた。' : '盾を並べて出てくる。後ろにまだいる。', 'warn');
        g.fx({ k: 'splash', x: s.x, y: s.y, r: 110 });
      }
    },
  },
  abbeydeep: {
    blow(g, shape, hit) {
      if (hit.far || !at(g, 'c', 797) || g.mechState.echo > 0) return;
      g.mechState.echo = 2.1;
      const c = mark(g, 'c'), p = g.hero;
      const mirror = 2 * c.x - p.x;
      if (!flag(g, 'stirred:chord')) {
        rouse(g, 'chord'); g.note('武器の音を、向こうの席が歌い返してくる。', 'warn');
      }
      const x = Math.abs(mirror - p.x) > 60 ? mirror : c.x + (shape.dir > 0 ? -163 : 163);
      const s = line(x, p.y, p.x > x ? 0 : Math.PI, Math.abs(p.x - x) + 166, 43);
      fall(g, s, 1.37, 'water', 'coldray', 21, 'holy', 92);
    },
    tick(g, dt) { if (g.mechState.echo > 0) g.mechState.echo -= dt; },
  },
  inndeep: {
    wait(g, id) { return id === 'back' || id === 'pass' && (!!g.mechState.aboard || !!flag(g, 'crossed')); },
    use(g, s) { if (s.id === 'pass' || s.id === 'back') boat(g, s.id === 'pass'); },
    tick(g, dt) {
      const h = g.hero, p = mark(g, 'c');
      if (g.mechState.aboard) { h.wet = 0; h.z = 7; return; }
      if (Math.abs(h.x - p.x) > 149 || Math.abs(h.y - p.y) > 652) return;
      if (!flag(g, 'stirred:wade')) {
        rouse(g, 'wade'); g.note('水を掻く音に、水底の足が動いた。', 'warn');
      }
      h.wet = 1;
      if (h.ghost <= 0) g.heroMove(0, Math.sign(mark(g, 'a').y - p.y) * dt * canal(g.tick / 60, h.x - p.x).speed);
    },
  },
  treedeep: {
    wait(g, id) { return id.startsWith('shell') && !!g.mechState['heard' + id]; },
    use(g, s) {
      if (!s.id.startsWith('shell')) return;
      g.mechState['heard' + s.id] = 1;
      const i = +s.id.slice(-1);
      if (i === (g.zone.seed >>> 0) % 3) {
        g.fx({ k: 'bell', x: s.x, y: s.y, r: 23 });
        g.note('殻の中で、小さな鈴が鳴った。割れば手が届く。', 'info');
      } else {
        g.fx({ k: 'footfall', x: s.x, y: s.y, text: 'keel', r: 15 });
        g.note('中で何かを噛み砕いている。', 'info');
      }
    },
    blow(g, shape) {
      for (let i = 0; i < 3; i++) {
        const p = mark(g, 'brood' + i);
        if (inShape(shape, p.x, p.y, 19)) hatch(g, i);
      }
    },
  },
  quarrydeep: {
    enter(g) {
      const n = flag(g, 'dug');
      if (n) { g.mechState.digs = n; showSeam(g, n); }
    },
    use(g, s) { if (s.id === 'mine') return dig(g); },
    blow(g, s, hit) {
      if (hit.type !== 'blunt' && (hit.poise ?? 0) < 25) return;
      const p = spot(g, 'mine');
      if (inShape(s, p.x, p.y, 21)) dig(g);
    },
    tick(g, dt) { if (g.mechState.wait > 0) g.mechState.wait -= dt; },
    wait(g, id) { return id === 'mine' && g.mechState.wait > 0; },
  },
  towerdeep: {
    use(g, s) { if (s.id === 'cover') g.note('耳栓に歯形がついている。', 'info'); },
    tick(g, dt) {
      const p = mark(g, 'mass'), h = g.hero;
      if (dist(h, p) > 836) return;
      if (!flag(g, 'cover') && dist(h, p) < 441 && !flag(g, 'stirred:callstar')) {
        for (const f of rouse(g, 'callstar')) lure(g, f, p, 2.2);
        g.note('空の穴で、死んだはずの者が自分の名を呼んだ。', 'warn');
      }
      // 石の周りで両軍の飛び道具が内側へ曲がる。速さは変わらない。
      for (const a of g.shots) {
        const r = dist(a, p);
        if (r > 485) continue;
        const v = Math.hypot(a.vx, a.vy), dir = Math.atan2(a.vy, a.vx);
        const d = dir + Math.sin(angle(a, p) - dir) * dt * 12 * (1 - r / 486);
        a.vx = Math.cos(d) * v; a.vy = Math.sin(d) * v;
      }
      if (h.ghost <= 0 && dist(p, h) < 369) {
        const a = angle(h, p);
        g.heroMove(Math.cos(a) * dt * 51, Math.sin(a) * dt * 51);
      }
    },
  },
  manordeep: {
    enter(g) {
      const p = mark(g, flag(g, 'bed') ? 'stable' : 'horse');
      g.movingProps.push({ ...p, dir: -1.4, kind: 'highhold', v: HIGHHOLD.HORSE });
    },
    tick(g, dt) {
      if (flag(g, 'bed') || !at(g, 'c', 437) || !g.movingProps.length) return;
      const p = g.movingProps[0], h = g.hero;
      if (!g.mechState.look) {
        g.note('木馬の脚が軋む。こちらが目を離すと、音が近くなる。', 'info');
        g.mechState.look = 1;
      }
      if (Math.cos(angle(h, p) - h.aim) > 0.35 || !g.zone.sees(h.x, h.y, p.x, p.y)) return;
      const d = angle(p, h), next = forward(p, d, dt * 64);
      if (g.zone.fits(next.x, next.y, 5)) { p.x = next.x; p.y = next.y; p.dir = d - Math.PI / 2 + Math.sin(g.tick * 0.18) * 0.09; }
      const m = g.mechState;
      // こちらを向いた瞬間に止めても、一歩目の音だけは残す。
      if (!m.step || g.tick >= m.step) {
        g.fx({ k: 'creak', x: p.x, y: p.y, r: 21 });
        m.step = g.tick + 40;
      }
      if (dist(p, mark(g, 'stable')) < 73) {
        done(g, 'bed');
        g.note('小さな掌が、木馬の手綱を押さえた。', 'place');
      } else if (dist(p, h) < 21 && !flag(g, 'stirred:noise')) {
        rouse(g, 'noise'); g.note('三つの寝台が一斉に軋んだ。', 'warn');
      }
    },
  },
  cryptdeep: {
    enter(g) {
      if (g.flags['cryptmid/protest']) rouse(g, 'warrant', false);
    },
    use(g, s) {
      if (s.id !== 'print') return;
      done(g, 'record'); rouse(g, 'warrant');
      g.note('削り残した一画をなぞる。炭の粉を踏む音が、こちらより一歩遅い。', 'warn');
    },
    tick(g, dt) {
      if (!flag(g, 'stirred:warrant') || !at(g, 'c', 604)) return;
      const a = g.hero.act, m = g.mechState;
      if (m.mirror > 0) { m.mirror -= dt; return; }
      if (!a || a.t > 0.13 || !['attack', 'skill', 'dodge'].includes(a.kind)) return;
      m.mirror = 1.65;
      const h = g.hero, src = forward(h, a.dir, a.kind === 'dodge' ? 155 : 121);
      const s = line(src.x, src.y, a.dir + Math.PI, a.kind === 'dodge' ? 186 : 284, a.kind === 'skill' ? 54 : 31);
      fall(g, s, 1.06, 'shadow', a.kind === 'skill' ? 'ray' : 'thrust', 25, 'cut', 175);
    },
  },
};

// 主が現れた瞬間からは、主の予兆とその戦場の仕掛けだけを読む。
for (const [id, m] of Object.entries(DEEPEST)) {
  DEEPEST[id] = {
    ...m,
    tick: m.tick && ((g, dt) => { if (!g.boss && g.hero.dead <= 0) m.tick!(g, dt); }),
    blow: m.blow && ((g, s, h) => { if (!g.boss && g.hero.dead <= 0) m.blow!(g, s, h); }),
  };
}
