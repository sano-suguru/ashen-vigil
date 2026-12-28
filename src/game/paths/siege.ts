// 古戦場。下ろす死体と上げる狼煙はその場で戦いに、持ち去る剣は主の技に関わる。
import type { Game } from '../game';
import { openGate, type Mech } from '../mechanisms';
import { circle, inShape, line } from '../combat';
import { angle, at, cache, dist, done, fall, flag, forward, mark, resume, rouse, spot, undo } from './wayside';
import { FIELDHOLD as H } from '../../world/land/fieldhold';

const cords = ['hang0', 'hang1', 'hang2'];
const fires = ['fire0', 'fire1', 'fire2'];
const left = (g: Game, ids: string[]) => ids.filter(k => !flag(g, k));

function bare(g: Game, id: string) {
  const p = g.zone.props.find(q => q.tag === id);
  if (p) p.variant = 12;
}
function release(g: Game, id: string) {
  done(g, id);
  const p = spot(g, id);
  bare(g, id); rouse(g, id);
  g.fx({ k: 'hangfall', x: p.x, y: p.y - 28, r: 25 });
  if (!flag(g, 'open')) {
    openGate(g);
    g.note('丘で鎖が鳴った。縄を残せば、役人がまた死体を呼ぶ。', 'warn');
  } else if (!left(g, cords).length) {
    g.note('呼び戻せる死体は、もうない。', 'place');
    cache(g, p, 'name', ['hook', 'snatch', 'butcher', 'tally', 'mourner']);
  }
}

const gallows: Mech = {
  enter(g) {
    resume(g);
    if (flag(g, 'open')) openGate(g, true);
    for (const id of cords) if (flag(g, id)) bare(g, id);
  },
  use(g, s) { if (s.kind === 'lower') release(g, s.id); },
  blow(g, s, h) {
    if (h.type !== 'cut' && h.type !== 'pierce') return;
    for (const id of cords) {
      if (flag(g, id)) continue;
      const p = spot(g, id);
      if (inShape(s, p.x, p.y - 32, 17)) release(g, id);
    }
  },
  tick(g, dt) {
    if (!flag(g, 'open') || g.boss || g.hero.dead > 0 || g.flags['slain:headsman']) return;
    const m = g.mechState;
    m.doom = (m.doom ?? 3) - dt;
    if (m.doom > 0) return;
    m.doom = 4.5;
    if (!left(g, cords).length || !['cross', 'gate', 'hill'].some(k => at(g, k, 330))) return;
    const h = g.hero;
    fall(g, circle(h.x + h.wx * 0.2, h.y + h.wy * 0.2, 38), 1.22, 'noose', 'hangfall', 14, 'blunt', 48);
  },
};

function beacon(g: Game, id: string, relay: boolean) {
  const p = spot(g, id);
  g.zone.lights.push({ x: p.x, y: p.y, z: 26, r: 256, rgb: [1, 0.57, 0.23], k: 1.36, flicker: 0.7, fire: true, smoke: 'signal' });
  done(g, id);
  // 返事の火で遠方の隊が地を抜けてこちらまで来ないよう、持ち場に置く。
  rouse(g, id, !relay);
}
function light(g: Game, id: string, relay = false) {
  beacon(g, id, relay);
  const p = spot(g, id), n = fires.indexOf(id);
  if (!flag(g, 'signal')) {
    done(g, 'signal', n + 1);
    g.note(['歩兵がこちらへ回った。守備長の手元には弓兵だけ。', '騎兵の合図に弓兵も動いた。門の奥に残るのは歩兵。', '退却の合図が通った。角笛を吹いても、もう援軍は来ない。'][n], 'place');
  }
  g.fx({ k: 'blast', x: p.x, y: p.y, r: 36, type: 'fire' });
  g.mechState.reply = 5.8;
  if (!left(g, fires).length) openGate(g);
  else if (relay) g.note('次の望楼から煙が上がった。', 'place');
}
const fort: Mech = {
  enter(g) {
    for (const id of fires) if (flag(g, id)) beacon(g, id, true);
    if (flag(g, 'open')) openGate(g, true);
  },
  use(g, s) { if (s.kind === 'light') light(g, s.id); },
  blow(g, s, h) {
    if (h.type !== 'fire' || flag(g, 'open')) return;
    for (const id of left(g, fires)) {
      const p = spot(g, id);
      if (inShape(s, p.x, p.y, 22)) light(g, id);
    }
  },
  tick(g, dt) {
    if (!flag(g, 'signal') || flag(g, 'open') || g.hero.dead > 0) return;
    const m = g.mechState;
    m.reply = (m.reply ?? 5.8) - dt;
    if (m.reply > 0) return;
    const id = left(g, fires).sort((a, b) => dist(g.hero, spot(g, a)) - dist(g.hero, spot(g, b)))[0];
    if (id) light(g, id, true);
  },
};

const swords: Mech = {
  enter(g) { resume(g); },
  use(g, s) {
    if (s.kind !== 'pull' || flag(g, 'sword')) return;
    const i = +s.id.slice(5);
    done(g, 'sword', i + 1);
    g.note(['剣の列が沈んだ。骸は地面から剣を突き出せない。', '頭上で刃が割れた。剣の雨は降ってこない。', '隊長の剣が折れた。塚の兵は起きてこない。'][i], 'place');
    const m = mark(g, 'heap');
    g.fx({ k: 'swordring', x: s.x, y: s.y, r: 74 });
    g.fx({ k: 'gateopen', x: m.x, y: m.y });
    // 抜いた場所に骸を呼び寄せず、塚へ戻るまで待つ。
    rouse(g, s.id);
    rouse(g, 'all', false);
  },
};


// 先に巻上機を回せば橋板は無傷。対岸の留め金を叩き割ると跳ね橋が落ち、通れるが鎖が振れる。
function wave(g: Game, n: number) {
  const id = 'crank0w' + n, again = flag(g, 'came:' + id);
  done(g, 'came:' + id);
  g.zone.packs.forEach((p, i) => {
    if (p.wake !== id || g.foes.some(f => f.pack === i + 1 && f.hp > 0)) return;
    const a = g.spawnPack(i, true);
    if (again) for (const f of a) f.noLoot = true;
  });
}
function broken(g: Game) {
  spot(g, 'crank1').look = ['fieldhold', H.CHAINPOST_DOWN, 0];
}
function free(g: Game) {
  const s = spot(g, 'crank1');
  broken(g); done(g, 'crank1'); openGate(g);
  g.fx({ k: 'quake', x: s.x, y: s.y });
  g.note('留め金が抜けた。橋脚で鎖が振れている。', 'warn');
}
const bridge: Mech = {
  enter(g) {
    if (flag(g, 'crank1')) broken(g);
    if (flag(g, 'open')) openGate(g, true);
  },
  use(g, s) {
    if (s.kind !== 'crank' || flag(g, 'open')) return;
    if (s.id === 'crank1') { free(g); return; }
    undo(g, s.id);
    if (g.mechState.on) return;
    g.mechState = { on: 1, t: 0, x: s.x, y: s.y, wave: 0 };
    g.note('綱を引き切るまで中州を守れ。島を離れると巻き戻る。', 'warn');
  },
  tick(g, dt) {
    const m = g.mechState;
    if (flag(g, 'crank1') && !g.flags['slain:rider'] && !g.boss && g.hero.dead <= 0) {
      const p = mark(g, 'pier'), d = angle(p, mark(g, 'gate')), h = g.hero;
      if (dist(p, h) > 366) return;
      m.whip = (m.whip ?? 0.15) - dt;
      if (m.whip > 0) return;
      m.whip = 2.35;
      const q = forward(p, d, Math.max(-250, Math.min(250, (h.x - p.x) * Math.cos(d) + (h.y - p.y) * Math.sin(d))), -205);
      fall(g, line(q.x, q.y, d + Math.PI / 2, 410, 30), 0.98, 'chain', 'chain', 23, 'blunt', 240);
    }
    if (!m.on) return;
    if (g.hero.dead > 0 || dist(g.hero, spot(g, 'crank0')) > 244) {
      if (g.hero.dead <= 0) g.note('巻上機が空回りした。', 'info');
      g.mechState = {}; return;
    }
    m.t += dt;
    if (g.tick % 60 === 0) g.fx({ k: 'crank', x: m.x, y: m.y, n: m.t / 22 });
    if (m.wave < 3 && m.t >= [0.5, 7, 14][m.wave]) wave(g, m.wave++);
    if (m.t < 22) return;
    done(g, 'crank0'); g.mechState = {};
    openGate(g);
    cache(g, spot(g, 'crank0'), 'toll', ['brand', 'scissor', 'quake', 'stake', 'gatewall', 'harpoon']);
  },
};

export const SIEGE: Record<string, Mech> = { gallows, fort, swords, bridge };
