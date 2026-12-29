// 仕事場で動かす物。通り抜けや主への道の条件を、ここから変更しない。
import { soothe } from '../ailments';
import { REMNANT } from '../../world/land/remnantset';
import type { Game } from '../game';
import type { Mech } from '../mechanisms';
import { circle, line, inShape, type Shape } from '../combat';
import { foeHp } from '../scale';
import { angle, at, dist, done, fall, flag, forward, lure, mark, moving, near, rouse, spot, wound, type Point } from './wayside';

function bar(g: Game, p: Point, dir: number) {
  g.relics.walls.push({ ...p, dir, half: 81, time: 0, life: 11, kind: 'bars' });
  g.fx({ k: 'wallrise', ...p, r: 81, a: dir, text: 'bars' });
  for (const f of near(g, p, 94)) {
    const start = forward(p, dir, 0, -81);
    if (inShape(line(start.x, start.y, dir + Math.PI / 2, 162, 11), f.x, f.y, f.r))
      wound(g, f, p, 106, 'blunt', 97, 140);
  }
}

const team = (g: Game, f: Game['foes'][number]) => g.zone.packs[f.pack - 1]?.guard === g.zone.id + '/wing';
const contacted = (s: Shape, p: Point) => inShape(s, p.x, p.y, 28);
const won = (g: Game) => !!g.flags['won:' + g.zone.id + '/wing'];
const spent = (g: Game) => !!flag(g, 'tool');

function clue(g: Game, message: string) {
  if (spent(g) || flag(g, 'traces') || !at(g, 'tool', 185)) return;
  done(g, 'traces');
  g.note(message, 'info');
}

function emptyWheel(g: Game) {
  const wheel = g.zone.props.find(q => q.tag === 'tool');
  if (wheel) wheel.variant = REMNANT.bare;
}
const gallows: Mech = {
  enter(g) { if (spent(g)) emptyWheel(g); },
  tick(g) { clue(g, '砥石の楔が浮いている。叩けば、向こうへ剣が飛びそうだ。'); },
  blow(g, s, _h, shot) {
    const p = mark(g, 'tool');
    if (spent(g) || !contacted(s, p)) return;
    // 刃が飛ぶのは、台を叩いた手の向こう側。遠くの砥石も射抜ける。
    const d = shot ? Math.atan2(shot.vy, shot.vx) : angle(g.hero, p);
    done(g, 'tool'); g.fx({ k: 'thud', ...p, r: 26 });
    const q = forward(p, d, 17);
    emptyWheel(g);
    moving(g, q, forward(q, d, 272), ['remnantset', REMNANT.greatblade], 717, (v, a, t) => {
      v.z = 42 * (1 - t * t); v.dir = a + Math.PI * (1 + 1.89 * t);
    });
    fall(g, line(q.x, q.y, d, 272, 29), 0.38, 'track', 'sword', 82, 'cut', 236);
    g.note('砥石から刃が跳ねた。', 'warn');
  },
};
const fort: Mech = {
  use(g) {
    const p = mark(g, 'bar1'), q = mark(g, 'bar-1'), a = angle(q, p);
    bar(g, p, a); bar(g, q, a);
    g.note('横の格子が落ちた。曲がった棒が軋んでいる。', 'place');
  },
};

const swords: Mech = {
  use(g, s) {
    g.note('革手袋が、こちらの手を握り返した。', 'info');
    // 布に触れてすぐ離れれば、間に合わない。自分で触れた剣を抜く間だけ、無防備になる。
    const h = g.hero;
    h.statuses.root = Math.max(h.statuses.root, 0.9);
    g.after(0.92, () => {
      if (h.dead || dist(s, h) > 55 || g.boss) return;
      g.summon('shade', s.x, s.y, 27, { type: 'cut', dmg: 22 * foeHp(g.zoneLevel()), poise: 23 }, g.stats.hp);
      g.fx({ k: 'swordring', x: s.x, y: s.y, r: 52, type: 'cut' });
    });
  },
  tick(g) {
    if (!flag(g, 'stirred:procession') && !won(g) && at(g, 'wing', 87)) {
      rouse(g, 'procession'); g.note('司祭が剣を指した。塚で骨が鳴る。', 'warn');
    }
  },
};

const bridge: Mech = {
  tick(g) { clue(g, '金床が鳴るたびに、馬が一斉に振り返る。'); },
  blow(g, s) {
    const p = mark(g, 'tool');
    if (spent(g) || !contacted(s, p)) return;
    done(g, 'tool'); g.fx({ k: 'bell', ...p, r: 73 });
    const horses = near(g, p, 385).filter(q => q.kind === 'horse');
    if (horses.length) g.note('鉄の音に、厩の馬が飛び出した。', 'warn');
    for (const f of horses) {
      g.wake(f);
      const hit = new Set<number>();
      const d = angle(f, p);
      g.stopScript(f); f.state = 'chase'; f.pose = 'run'; f.heading = d; f.think = 0.55;
      f.delays.recover = 0.84;
      f.root = 0;
      g.during(0.54, () => {
        if (f.hp <= 0) return;
        // 蹄鉄を打つ場へ戻る本物の馬をぶつける。馬同士の衝突で止まらせない。
        f.heading = d; f.vx = 442 * Math.cos(d); f.vy = 442 * Math.sin(d);
        for (const q of near(g, f, 25)) if (!q.boss && q.kind !== 'horse' && !hit.has(q.id)) {
          hit.add(q.id); wound(g, q, f, 103, 'blunt', 156, 78);
        }
      });
    }
  },
};

const abbey: Mech = {
  use(g, p) {
    const a = mark(g, 'anchor'), d = angle(p, a), l = dist(p, a);
    g.fx({ k: 'rope', x: p.x, y: p.y, a: d, r: l });
    for (const f of near(g, p, l + 40)) if (!f.boss && inShape(line(p.x, p.y, d, l, 59), f.x, f.y, f.r)) {
      const dir = angle(f, a);
      g.during(0.48, () => {
        if (f.hp > 0 && dist(f, a) > 29) { f.vx = Math.cos(dir) * 369; f.vy = Math.sin(dir) * 369; }
      });
    }
    fall(g, circle(a.x, a.y, 86), 0.8, 'water', 'upwell', 79, 'blunt', 298);
    g.note('七本の綱が、水門に吸い込まれていく。', 'place');
  },
};

const inn: Mech = {
  use(g) {
    const h = g.hero;
    if (h.flasks < g.stats.flask) {
      h.flasks++; g.fx({ k: 'takeflask', x: h.x, y: h.y });
      g.note('封のある一本を、腰に挿した。', 'info');
    } else {
      soothe(h, 'rot'); g.heal(g.stats.hp * 0.26);
      g.ward(g.stats.hp * 0.15, 14);
      g.note('舌の奥がしびれた。胸が少し軽い。', 'info');
    }
  },
  tick(g) {
    if (spent(g) || won(g)) return;
    const m = g.mechState;
    if (m.delivery || g.tick % 18) return;
    const p = mark(g, 'tool');
    const patient = near(g, p, 322).find(f => team(g, f) && f.hp < f.max * 0.75);
    if (!patient) return;
    m.delivery = 1;
    g.fx({ k: 'mech', ...p, text: 'crank' });
    g.note('隙間から薬が出た。使い走りが手を伸ばす。', 'warn');
    g.after(4.3, () => {
      if (patient.hp <= 0 || spent(g) || g.boss || dist(patient, p) > 218) return;
      patient.hp = Math.min(patient.max, patient.hp + patient.max * 0.21);
      g.fx({ k: 'heal', x: patient.x, y: patient.y, n: patient.max * 0.21 });
      done(g, 'tool');
    });
  },
};

const tree: Mech = {
  use(g) {
    for (let k = -1; k <= 1; k++) {
      const p = mark(g, 'furrow' + k);
      g.after(0.17 * (k + 1), () => {
        g.fx({ k: 'splash', ...p, r: 55 });
        fall(g, circle(p.x, p.y, 77), 1.17, 'root', 'roots', 13, 'pierce', 0, () => {
          for (const q of near(g, p, 79)) if (!q.boss && q.z < 7) q.root = Math.max(q.root, q.rank === 2 ? 1.4 : 3);
          if (dist(g.hero, p) < 77 && g.hero.ghost <= 0) g.hero.statuses.root = 0.68;
        });
      });
    }
    g.note('赤い水を吸って、畝が盛り上がった。', 'warn');
  },
};

const chapel: Mech = {
  use(g) {
    const q = mark(g, 'brazier'), path = [mark(g, 'spout'), mark(g, 'gutter'), q];
    for (let j = 0; j < 2; j++) {
      const start = path[j], end = path[j + 1], d = dist(start, end), a = angle(start, end);
      const count = Math.ceil(d / 58);
      for (let i = j; i <= count; i++) {
        const at = forward(start, a, i * d / count);
        g.patch('oil', at.x, at.y, 40, 22, { hazard: true, type: 'blunt', dmg: 0, slow: 1.2, oil: 3 }, 0.33);
      }
    }
    // 点火は火皿の一か所のみ。自分で油を継ぎ足せば、通路の先まで伝う。
    g.after(3.5, () => { if (!g.boss) g.igniteAt(q.x, q.y, 15, false, null); });
    g.note('油の先が、燭台の脚に触れた。', 'warn');
  },
};

const quarry: Mech = {
  use(g) {
    // 抱えた箱を離さない間だけ、人の重みを感じる。引き上げて手を離せば、坑夫も一緒に上がる。
    const p = mark(g, 'tool');
    g.mechState.winding = 3.4;
    spot(g, 'tool').label = '巻き上げ中　滑車のそばに留まる';
    g.fx({ k: 'chain', ...p, a: angle(g.hero, p), r: 32 });
    g.note('一箱だけ重い。巻き上げる間、ここを離れられない。', 'info');
  },
  tick(g, dt) {
    const m = g.mechState;
    if (!(m.winding > 0)) return;
    // 案内が出る手前の取っ手と、滑車本体の中心は離れている。手が届く場所なら最後まで巻ける。
    const handle = spot(g, 'tool');
    if (dist(g.hero, handle) > handle.r + 14 || g.hero.dead || g.boss) {
      handle.label = '空の弁当箱を引き上げる';
      m.winding = 0; g.note('滑車が逆に回る。', 'warn'); return;
    }
    if ((m.winding -= dt) <= 0) {
      done(g, 'tool'); done(g, 'supper'); rouse(g, 'supper');
      const p = spot(g, 'stores');
      g.fx({ k: 'chest', x: p.x, y: p.y, n: 2 });
      g.note('箱の底に、血の付いた鉤が二本。', 'warn');
    }
  },
};

const valley: Mech = {
  use(g) {
    g.note('読み上げられたのは自分の名だ。向こうで兵が膝をつく。', 'info');
    done(g, 'absent');
  },
  tick(g) {
    if (flag(g, 'stirred:rollcall') || won(g) || !at(g, 'wing', 85)) return;
    const file = rouse(g, 'rollcall');
    if (flag(g, 'absent')) {
      // 名があれば、号令を出す者として隊列を反転できる。陣を解いた後は主人公の敵に戻る。
      const rear = file[0];
      if (!rear) return;
      const general = near(g, rear, 318).find(q => team(g, q));
      if (!general) return;
      for (const f of file) {
        const d = angle(f, general);
        lure(g, f, general, 7);
        g.fx({ k: 'swordring', x: f.x, y: f.y, r: 30, type: 'cut' });
        g.after(1.26, () => {
          if (f.hp <= 0 || general.hp <= 0 || g.boss) return;
          const end = forward(f, d, 128);
          const at = dist(general, f) < 124 ? general : end;
          fall(g, circle(at.x, at.y, 43), 0.7, 'shadow', 'sword', 41, 'cut');
        });
      }
    } else g.note('名を呼ばれた兵が出て来た。', 'warn');
  },
};

const tower: Mech = {
  tick(g, dt) {
    if (won(g) || !at(g, 'wing', 297)) return;
    const m = g.mechState;
    m.dial = (m.dial ?? 1.6) - dt;
    if (m.dial > 0) return;
    const p = mark(g, 'tool');
    const side = m.phase || 1;
    m.dial = 3.2; m.phase = -side;
    const q = mark(g, 'noon' + side);
    // 暦の穴から落ちる光。足元の影を追い、途中で反対側の子午線へ逃げれば巻き込まれない。
    const d = angle(p, q), sun = forward(p, d, 95);
    g.fx({ k: 'bell', ...p, r: 40 });
    fall(g, circle(sun.x, sun.y, 98), 1.36, 'star', 'star', 56, 'holy');
  },
};

const manor: Mech = {
  use(g, s) {
    // 鞭を持つ手が倒れれば命令は届かない。放たれた犬は呼び笛の方に来る。
    const f = near(g, s, 418).find(q => team(g, q));
    const dogs = near(g, s, 452).filter(q => q.kind === 'dog');
    if (!dogs.length) { g.note('首輪の内側に指の骨が挟まっている。', 'info'); return; }
    for (const q of dogs) {
      lure(g, q, f ?? s, 8);
      if (!f) continue;
      let caught = false;
      g.during(7.6, () => {
        if (caught || q.hp <= 0 || f.hp <= 0 || g.boss) return;
        if (dist(q, f) < 38) {
          caught = true;
          q.cds.bait = 0;
          wound(g, f, q, 69, 'cut', 0, 43);
          if (f.hp > 0) f.root = 1.2;
          g.fx({ k: 'blood', x: f.x, y: f.y, r: 11 });
        } else if (g.tick % 18 === 0) lure(g, q, f, 0.4, true);
      });
    }
    g.note(f ? '犬が鞭に飛びついた。' : '鎖の音に、残った犬が走ってくる。', 'warn');
  },
};

function sift(g: Game) {
  const p = mark(g, 'handpile');
  g.fx({ k: 'cratebreak', ...p, r: 59 });
  if (!flag(g, 'stirred:rattle')) {
    done(g, 'losthands'); g.note('白い粉が穴を塞いだ。爪を立てる音が止む。', 'place');
    return;
  }
  let n = 0;
  for (const f of near(g, p, 325)) if (f.kind === 'hand') {
    wound(g, f, p, f.max / foeHp(g.zoneLevel()) + 18, 'blunt');
    n++;
  }
  if (n > 0) { g.ward(g.stats.hp * Math.min(n * 0.055, 0.26), 21); g.note('粉が腕に吸い付き、白く固まった。', 'place'); }
}
const crypt: Mech = {
  use(g) { sift(g); },
  tick(g) {
    if (!flag(g, 'stirred:rattle') && !flag(g, 'losthands') && at(g, 'handpile', 124)) {
      rouse(g, 'rattle'); g.note('棺の下から、手ばかりが出て来た。', 'warn');
    }
  },
};

/** 交代の灯が長椅子の間を往復する。直接襲っても足元の光に見つかっても番人が出る。 */
export function watch(g: Game): Point {
  const a = mark(g, 'watch-1'), b = mark(g, 'watch1'), t = 0.5 - 0.5 * Math.cos(g.tick / 89);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
function callWatch(g: Game) {
  if (flag(g, 'stirred:patrol') || won(g)) return;
  rouse(g, 'patrol');
  const p = mark(g, 'tool');
  g.fx({ k: 'bell', ...p, r: 109 });
  g.note('閂を打つ音に、司祭が振り返った。', 'warn');
}
const cathedral: Mech = {
  tick(g) {
    if (flag(g, 'stirred:patrol') || won(g) || !at(g, 'wing', 332)) return;
    if (dist(watch(g), g.hero) < 71 || at(g, 'tool', 79)) callWatch(g);
  },
  blow(g, shape) {
    if (!won(g) && contacted(shape, mark(g, 'tool'))) callWatch(g);
  },
};

const WORKS: Record<string, Mech> = { gallows, fort, swords, bridge, abbey, inn, tree, chapel, quarry, valley, tower, manor, crypt, cathedral };
const local = new Set(['supper', 'rattle', 'procession', 'rollcall', 'patrol']);

/** 入口の仕掛けと脇の部屋を別々に復元。主に挑んでいる間は、脇で新たな攻撃を起こさない。 */
export function withWorkshop(id: string, main: Mech): Mech {
  const m = WORKS[id];
  if (!m) return main;
  return {
    ...main,
    enter(g) {
      main.enter?.(g); m.enter?.(g);
      for (const p of g.zone.packs) if (p.wake && local.has(p.wake) && flag(g, 'stirred:' + p.wake) && !(p.guard && g.flags['won:' + p.guard])) rouse(g, p.wake, false);
    },
    tick(g, dt) {
      main.tick?.(g, dt);
      if (m.tick && (!g.boss && g.hero.dead <= 0 && at(g, 'wing', 536) || g.mechState.winding > 0)) m.tick(g, dt);
    },
    blow(g, shape, h, shot) {
      main.blow?.(g, shape, h, shot);
      if (!g.boss) m.blow?.(g, shape, h, shot);
    },
    use(g, s) {
      if (s.id !== 'tool') { main.use?.(g, s); return; }
      if (!m.use || spent(g) || g.boss || g.mechState.winding > 0) return;
      if (id !== 'quarry') done(g, 'tool');
      m.use(g, s);
    },
  };
}
