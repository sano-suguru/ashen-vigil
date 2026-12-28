import type { Game } from '../game';
import type { Foe } from '../types';
import type { Spot } from '../../world/zone';
import { openGate, type Mech } from '../mechanisms';
import { circle, foeStrike, line } from '../combat';
import { dmgOf } from '../foes';
import { foeDmg } from '../scale';
import { angle, at, cache, dist, done, flag, forward, hurtBoth, mark, resume, rouse, spot, undo } from './wayside';

const bells = ['belllow', 'bellcrack', 'bellthin'];
const sounded = (g: Game) => bells.filter(id => flag(g, id)).length;
const pools: [string, number][] = [['low', 145], ['crack', 143], ['thin', 140], ['dorm', 182], ['locks', 132]];
const abbey: Mech = {
  enter(g) {
    g.mechState.tide = 1 - sounded(g) / 3;
    if (sounded(g) === 3) openGate(g, true);
  },
  use(g, s) {
    const n = bells.indexOf(s.id);
    if (n < 0) return;
    g.fx({ k: 'bell', x: s.x, y: s.y, r: 230, text: s.id });
    if (n === sounded(g) - 1) {
      if (n === 2) {
        openGate(g);
        g.note('水門の水が引いた。堂へ下りられる。', 'place');
      } else g.note('水が一段引いた。', 'info');
      return;
    }
    for (const id of bells) undo(g, id);
    g.note('水が戻る。写字室に鐘の順を書き残した者がいる。', 'warn');
    // 何度も間違えても、鳴らし直せないほど水死人が積み重ならないように。
    const room = Math.min(6, 10 - g.inBattle(s, 230));
    for (let i = 0; i < room; i++) {
      const p = forward(s, i * 1.047, 90);
      g.rise(i % 2 ? 'hanged' : 'zombie', p.x, p.y, g.zoneLevel(), undefined, true).noLoot = true;
    }
  },
  tick(g, dt) {
    const m = g.mechState;
    const change = 1 - sounded(g) / 3 - m.tide;
    m.tide += Math.sign(change) * Math.min(Math.abs(change), 0.28 * dt);
    if (!m.tide) return;
    const h = g.hero;
    for (const [id, r] of pools) {
      const c = mark(g, id), d = dist(h, c);
      if (d > r) continue;
      h.wet = Math.max(h.wet, Math.min(1, (r - d) / 32) * m.tide);
      if (h.moving && h.wet > 0.18 && g.tick % 18 === 0) g.fx({ k: 'splash', x: h.x, y: h.y, r: h.wet * 22, a: h.heading });
    }
  },
  wait: (g, id) => bells.includes(id) && bells[sounded(g)] !== id,
};
export const ABBEY_POOLS: readonly [string, number][] = pools;

function lantern(g: Game, s: Spot) {
  g.zone.lights.push({ x: s.x, y: s.y, r: 322, z: 37, rgb: [1, 0.72, 0.4], k: 1.2, flicker: 0.6, fire: true, smoke: 'covered' });
}
// 霧を防げるのは火の周り。道のどこにも鍵はない。一息で走れれば道中の灯りは要らない。
const inn: Mech = {
  enter(g) {
    for (const s of g.zone.spots) if (s.kind === 'light' && flag(g, s.id)) lantern(g, s);
  },
  use(g, s) {
    if (s.kind !== 'light') return;
    lantern(g, s);
    g.mechState.breath = 0;
    g.fx({ k: 'post', x: s.x, y: s.y });
    if (!flag(g, 'lit')) {
      done(g, 'lit');
      g.note('灯のそばで息を整える。広場を抜けた先が宿だ。', 'place');
    }
  },
  tick(g, dt) {
    const h = g.hero, m = g.mechState;
    const safe = h.dead > 0 || g.boss || at(g, 'in', 346) || at(g, 'hall', 367) || at(g, 'lane', 162)
      || g.zone.spots.some(s => (s.kind === 'light' && flag(g, s.id) || s.kind === 'post') && dist(h, s) < 305);
    if (safe) { m.breath = 0; return; }
    m.breath = Math.min(6, (m.breath ?? 0) + dt);
    if (m.breath > 3 && !m.said) { m.said = 1; g.note('霧に毒がある。灯をともすか、宿まで駆け込め。', 'warn'); }
    if (m.breath < 6) return;
    h.statuses.rot = Math.max(h.statuses.rot, 0.6);
    h.statuses.rotDps = Math.max(h.statuses.rotDps, g.stats.hp * 0.026);
  },
};

const severed = (g: Game) => [0, 1, 2].filter(i => g.flags['won:tree/heart' + i]).length;
function wither(g: Game, id: string) {
  const s = g.zone.packs.find(p => p.guard === id)!;
  const i = g.zone.lights.findIndex(p => p.pulse && dist(p, s) < 42);
  if (i >= 0) g.zone.lights.splice(i, 1);
  return s;
}
// 幹まで行く前に、どの枝を残すか試せる。尖った根は走る先を読む。吊り縄からは一人ずつ。
// 重い横木は、進路を横切って落ちる。木の側へ抜ければ、追ってきた敵にぶつけられる。
function branch(g: Game, f: Foe) {
  const h = g.hero, guard = g.zone.packs[f.pack - 1]?.guard;
  if (guard === 'tree/heart1') {
    if (f.cds.noose > 0 || g.inBattle(f, 430) >= 12 ||
        g.foes.some(q => q.pack === f.pack && q.noLoot && q.hp > 0)) return;
    const p = forward(h, angle(f,h), 73);
    const drop = g.zone.near(p.x, p.y, 6, 70);
    if (!g.zone.free(drop.x, drop.y)) return;
    f.cds.signal = 1; f.cds.noose = 8;
    g.mechState['branch' + f.id] = g.tell(f, circle(drop.x, drop.y, 23), 0.92, true, false, 'noose').id;
    g.fx({ k: 'unwind', x: drop.x, y: drop.y });
    g.after(0.92, () => {
      if (f.hp <= 0 || g.boss || g.hero.dead > 0) return;
      g.rise('hanged', drop.x, drop.y, f.level, f, true);
      g.fx({ k: 'hang', x: drop.x, y: drop.y, r: 23 });
    });
  } else if (guard === 'tree/heart2') {
    const d = angle(f, h) + Math.PI/2;
    const a = forward(h, d, -68);
    const s = line(a.x, a.y, d, 136, 18);
    f.cds.signal = 1;
    g.mechState['branch' + f.id] = g.tell(f, s, 1, true, false, 'shadow').id;
    g.fx({ k: 'bendwood', x: h.x, y: h.y });
    g.after(1, () => {
      if (f.hp <= 0 || g.boss || g.hero.dead > 0) return;
      const mid = forward(s, d, s.r * 0.5);
      g.fx({ k: 'bough', x: mid.x, y: mid.y, a: d, r: s.r*0.5 });
      hurtBoth(g, s, dmgOf(f)*1.15, 'blunt', 130, 44);
    });
  } else {
    const c = circle(h.x + h.wx * 0.3, h.y + h.wy * 0.3, 30);
    f.cds.signal = 1;
    g.mechState['branch' + f.id] = g.tell(f, c, 0.82, true, false, 'root').id;
    g.after(0.82, () => {
      if (f.hp <= 0 || g.boss || g.hero.dead > 0) return;
      foeStrike(g, f, c, dmgOf(f) * 0.9, 'pierce', { root: 0.5 });
      g.fx({ k: 'rootring', x: c.x, y: c.y, r: 30 });
    });
  }
}

const tree: Mech = {
  dead(g, f) {
    if (f.kind !== 'rootheart') return;
    const mark = g.mechState['branch' + f.id];
    g.tells = g.tells.filter(t => t.id !== mark);
    for (const q of g.foes) if (q.noLoot && q.pack === f.pack && q.hp > 0) {
      q.hp = 0; q.state = 'dead'; g.stopScript(q);
      g.fx({ k: 'vanish', x: q.x, y: q.y });
    }
  },
  enter(g) {
    if (flag(g, 'open')) openGate(g, true);
    for (const k of ['tree/heart0', 'tree/heart1', 'tree/heart2']) if (g.flags['won:' + k]) wither(g, k);
  },
  won(g, id) {
    if (!id.startsWith('tree/heart')) return;
    g.flags[id] = 1;
    if (!flag(g, 'open')) openGate(g);
    const s = wither(g, id);
    g.note(['地中の脈が一つ止んだ。突き上げる根が減る。', '一枝が枯れた。吊られた者を呼ぶ枝だ。', '重い枝が落ちた。巨木の下に隙間ができた。'][+id.slice(-1)], 'place');
    if (severed(g) === 3) cache(g, s, 'graft', ['hook', 'molt', 'ferry', 'beacon', 'harpoon', 'quake']);
  },
  tick(g, dt) {
    if (g.hero.dead > 0 || g.boss) return;
    const m = g.mechState, h = g.hero;
    const f = g.foes.find(q => q.kind === 'rootheart' && q.hp > 0 && q.state !== 'sleep' && dist(h, q) < 430);
    if (f && g.tick % 132 === 0) branch(g, f);
    if (flag(g, 'open')) return;
    const gate = mark(g, 'bossgate');
    if (dist(gate, h) > 240) return;
    m.beat = (m.beat ?? 0.42) - dt;
    if (m.beat > 0) return;
    if (!m.said) { g.note('根が地を割る。生垣を巻き込める。', 'warn'); m.said = 1; }
    m.beat = 3.7;
    const a = angle(h, gate), b = forward(h, a, -32), s = line(b.x, b.y, a, 122, 26);
    const near = dist(gate, h) < 100;
    g.tell(null, s, 1.08, false, false, 'root');
    g.after(1.08, () => {
      if (flag(g, 'open')) return;
      foeStrike(g, null, s, 14 * foeDmg(g.zoneLevel()), 'pierce', { root: 0.6 });
      for (const d of [5, 42, 83]) g.fx({ k: 'rootring', ...forward(b, a, d), r: 22 });
      if (near) { openGate(g); g.note('生垣が割れた。巨木の根は生きている。', 'warn'); }
    });
  },
};


const snuffs = [0, 1, 2, 3, 4].map(n => 'snuff' + n);
function shade(g: Game) {
  const out = snuffs.filter(id => flag(g, id));
  g.zone.dark = 0.35 + out.length * 0.12;
  // 灯に重なった別の光まで、消すたびに削らない。
  for (const id of out) {
    const p = spot(g, id);
    const i = g.zone.lights.findIndex(l => l.x === p.x && l.y === p.y - 8 && l.r === 340);
    if (i >= 0) g.zone.lights.splice(i, 1);
  }
  return out.length;
}
const chapel: Mech = {
  enter(g) {
    resume(g);
    const n = shade(g);
    for (const f of g.foes) if (!f.boss) f.dmgK *= 1.1 ** n;
    if (n) openGate(g, true);
  },
  use(g, s) {
    if (s.kind !== 'snuff') return;
    const n = shade(g), come = new Set(rouse(g, s.id));
    g.fx({ k: 'snuff', x: s.x, y: s.y });
    for (const f of g.foes) if (!f.boss) f.dmgK *= 1.1 ** (come.has(f) ? n : 1);
    if (n === 1) {
      openGate(g);
      g.note('消すたびに死者の力が増す。最後の灯が消えれば、寮の床下が見える。', 'warn');
    } else if (n === 3) {
      cache(g, s, 'wax', ['hallow', 'gravewax', 'belfry', 'bloom', 'spines', 'beacon']);
      g.note('溶けた蝋に、武具が沈んでいた。', 'place');
    } else if (n === 5) {
      done(g, 'dark'); g.note('寮の床下で、錠が外れた。', 'place');
    }
  },
};

export const FLOODPLAIN: Record<string, Mech> = { abbey, inn, tree, chapel };
