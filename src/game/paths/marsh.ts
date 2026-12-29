import type { Game } from '../game';
import { openGate, type Mech } from '../mechanisms';
import { circle, line, ring, hurtHero } from '../combat';
import { heroFacing } from '../handling';
import { darkness } from '../clock';
import { foeDmg } from '../scale';
import { MARSHSET } from '../../world/land/marshset';
import { at, cache, dist, done, fall, flag, forward, lure, mark, moving, near, rouse, undo, angle, wound } from './wayside';

function fullMoon(g: Game): boolean {
  return darkness(g.time) >= 0.68 && (g.day + g.zone.seed) % 3 !== 0;
}

// 腰帯の真鍮の受け皿。残りが短くなるほど芯が下がり、照らす範囲も狭まる。
function carryTaper(g: Game) {
  const m = g.mechState, h = g.hero, light = g.zone.lights[m.torch];
  const a = heroFacing(h) + 1.65, y = m.roll ? 9 : 19 + Math.cos(h.walk * Math.PI * 4) * 0.65;
  light.x = h.x + Math.cos(a) * 14; light.y = h.y + Math.sin(a) * 14;
  light.z = h.z + y + 4 + m.wax * 0.46; light.r = 73 + m.wax * 5.5;
}

function douse(g: Game) {
  const m = g.mechState;
  if (m.torch === undefined) return;
  g.zone.lights.splice(m.torch, 1);
  m.wax = 0;
  delete m.torch;
}

function emptyPans(g: Game) {
  // 同じ鉄釜の中の水だけを替える。通路と当たり判定には触れない。
  for (const p of g.zone.props) if (p.kind === 'marshset' && p.variant === MARSHSET.brine) p.variant = MARSHSET.dry;
}

function watchFire(g: Game) {
  const p = mark(g, 'c');
  g.zone.lights.push({ ...p, z: 23, r: 345, rgb: [1, 0.55, 0.28], k: 1.45, fire: true, flicker: 0.6, smoke: 'signal' });
}

export const MARSHES: Record<string, Mech> = {
  eelhouse: {
    enter(g) { if (flag(g, 'haul') && !flag(g, 'landed')) undo(g, 'haul'); },
    use(g, s) {
      if (s.id === 'empty') {
        cache(g, s, 'haul', ['hook', 'harpoon', 'bite', 'piledriver']);
        g.note('結び目の奥で、まだ何かが脈打っている。', 'warn');
        return;
      }
      if (s.id !== 'haul') return;
      g.note('魚かごが寄ってくる。中で何かが暴れている。', 'place');
      moving(g, mark(g, 'z'), mark(g, 'a'), ['marshset', MARSHSET.creel], 173, (p, d, t) => {
        const k = Math.min(1, t * 17, (1 - t) * 17);
        p.dir = d - Math.PI / 2 + k * (0.081 * Math.sin(t * 45) + 0.048 * Math.sin(t * 169));
        p.z = k * (1.2 * Math.sin(t * 76) + 0.84 * Math.sin(t * 155) - 0.42);
        for (const f of near(g, p, 232)) if (f.kind === 'leech' || f.kind === 'worm' || f.kind === 'bloated') lure(g, f, p, 2.5, true);
        if (g.tick % 27 === 0) g.fx({ k: 'splash', x: p.x, y: p.y, a: d, r: 22 });
      }, () => {
        done(g, 'landed');
        g.fx({ k: 'stir', ...mark(g, 'a'), text: 'panel', z: 7 });
        g.note('岸で魚かごが横倒しになった。', 'place');
      }, -Math.PI / 2);
    },
  },
  sunkway: {
    tick(g, dt) {
      const c = mark(g, 'c'), to = mark(g, 'y'), d = angle(c, to);
      const lane = (q: { x: number; y: number }) => Math.abs(q.y - c.y) < 137 && Math.abs(q.x - c.x) < 705;
      // 岸へ向けて水が寄せる。流れが緩むのは同じ向きの葦が止まる間。
      const t = (g.tick + (g.zone.seed & 255)) % 350;
      const h = g.hero, speed = t < 224 ? Math.sin(Math.PI * t / 224) * 124 : 0;
      g.mechState.speed = speed;
      if (speed && at(g, 'c', 1030) && t % 8 === 0) {
        const p = forward(c, d, t * 1.16 - 130, (Math.imul(g.tick, 193) % 1140) - 570);
        g.fx({ k: 'splash', x: p.x, y: p.y, a: d, r: 34 });
      }
      if (lane(h) && h.dead <= 0 && h.ghost <= 0) {
        if (!g.mechState.current) { g.mechState.current = 1; g.note('古い道を横切って、水が走る。', 'info'); }
        g.heroMove(Math.cos(d) * speed * dt, Math.sin(d) * speed * dt);
        h.wet = 0.86;
      }
      if (speed) for (const f of g.foes) if (f.state !== 'sleep' && lane(f) && f.z < 6 && !['leech', 'tree', 'stilt'].includes(f.kind)) {
        f.vx += Math.cos(d) * speed * dt * 5;
        f.vy += Math.sin(d) * speed * dt * 5;
      }
    },
  },
  singinghole: {
    enter(g) { if (flag(g, 'open')) openGate(g, true); },
    use(g, s) {
      if (s.id !== 'pitch' || g.mechState.on || flag(g, 'open')) return;
      g.mechState = { on: 1, t: 0, x: s.x, y: s.y, wave: 0 };
      g.note('声は石へ戻ってくる。途切れるまで、洞の中で凌げ。', 'warn');
    },
    tick(g, dt) {
      const m = g.mechState;
      if (!m.on) return;
      if (g.hero.dead > 0) { g.mechState = {}; return; }
      if (Math.hypot(g.hero.x - m.x, g.hero.y - m.y) < 282) m.t += dt;
      const c = mark(g, 'c');
      if (m.wave < 3 && m.t > [0.2, 7, 15][m.wave]) {
        const k = ['bass', 'breath', 'end'][m.wave++];
        const repeat = flag(g, 'sung-' + k);
        for (const [i, p] of g.zone.packs.entries()) if (p.wake === k && !g.foes.some(f => f.pack === i + 1 && f.hp > 0)) {
          for (const f of g.spawnPack(i, true)) if (repeat) f.noLoot = true;
        }
        done(g, 'sung-' + k);
        g.fx({ k: 'bell', ...c, r: 233 });
        // 外へ進む声と内へ帰る声。最後の一声は中心にだけ来る。
        const seq = m.wave === 1 ? [0, 91, 183] : m.wave === 2 ? [183, 91, 0] : [0];
        seq.forEach((r, i) => {
          g.after(i * 0.61, () => {
            if (!m.on || m !== g.mechState) return;
            const t=fall(g, r ? ring(c.x, c.y, r + 86, r) : circle(c.x, c.y, 86), 0.98, 'water', 'ring', 12, 'holy');
            t.active=()=>g.mechState===m && !!m.on && g.hero.dead<=0;
          });
        });
      }
      if (g.tick % 60 === 0) g.fx({ k: 'crank', ...c, n: m.t / 21 });
      if (m.t >= 21) { g.mechState = {}; openGate(g); }
    },
  },
  charcoaltown: {
    use(g, s) {
      if (s.id !== 'kennel') return;
      g.fx({ k: 'snuff', x: s.x, y: s.y });
      if (fullMoon(g)) {
        rouse(g, 'moon');
        g.note('窯の奥で、四頭が一斉に吠え出した。', 'warn');
      } else {
        rouse(g, 'smell');
        g.note('窯から獣の臭いが漏れる。戸の裏に爪の跡。', 'place');
      }
    },
    tick(g) {
      if (g.tick % 44 || flag(g, 'stirred:moon') || !fullMoon(g) || !at(g, 'e', 404)) return;
      rouse(g, 'moon'); g.fx({ k: 'howl', ...mark(g, 'e') });
    },
  },
  saltpans: {
    enter(g) { if (flag(g, 'brine')) emptyPans(g); },
    use(g, s) {
      if (s.id !== 'brine') return;
      emptyPans(g);
      g.fx({ k: 'splash', x: s.x, y: s.y, r: 126 });
      g.note('塩水が抜け、白い底が見えた。', 'place');
    },
    tick(g) {
      if (flag(g, 'brine') || g.boss || g.hero.dead > 0) return;
      for (const [k, id] of ['b', 'c', 'd'].entries()) {
        if (!at(g, id, 470)) continue;
        const n = (g.tick + 85 * k + 120) % 312;
        if (n !== 0 && n !== 43 && n !== 86) continue;
        const p = mark(g, id + (n / 43 - 1));
        const d = angle(mark(g, id + '-1'), mark(g, id + '1')) + Math.PI / 2, q = forward(p, d, -123);
        const t = fall(g, line(q.x, q.y, d, 246, 31), 0.87, 'water', 'splash', 11, 'fire', 43, () => {
          for (const f of near(g, p, 119)) {
            f.rot = f.rotT = 0; f.rotKit = undefined; f.cds.shatter = 6;
          }
        });
        t.active = () => !flag(g, 'brine');
      }
    },
  },
  watchpost: {
    enter(g) { if (flag(g, 'last')) watchFire(g); },
    use(g, s) {
      if (s.id !== 'last') return;
      const p = mark(g, 'c');
      watchFire(g);
      // 火を見た死者が集まり、犬と狼は森の反対側へ走る。
      for (const f of g.foes) {
        if (f.noLoot || f.rank >= 2) continue;
        const away = ['dog', 'werewolf'].includes(f.kind);
        const to = mark(g, away ? 'y' : 'c');
        lure(g, f, to, away ? 18 : 35);
      }
      g.fx({ k: 'blast', ...p, r: 65, type: 'fire' });
      g.note('死者は煙へ。獣は森の窪地へ駆けていく。', 'place');
    },
  },
  candlehouse: {
    use(g, s) {
      const m = g.mechState;
      if (s.id === 'taper') {
        if (m.wax > 31 || flag(g, 'melt')) return false;
        if (!m.wax) {
          m.torch = g.zone.lights.length;
          g.zone.lights.push({ x: g.hero.x, y: g.hero.y, r: 0, rgb: [0.97, 0.76, 0.45], k: 1.18, z: 0, fire: true, flicker: 0.7, person: true, smoke: 'covered' });
        }
        m.wax = 32; m.drip = 0; m.roll = 0;
        carryTaper(g); g.note('転がると、受け皿から蝋がこぼれる。', 'place');
      } else if (s.id === 'mould') {
        if (!m.wax) { g.note('芯に火が要る。', 'info'); return false; }
        done(g, 'melt'); douse(g);
        g.note('鎖が蝋の中へ沈んだ。', 'place');
      }
    },
    tick(g, dt) {
      const m = g.mechState, h = g.hero;
      if (!m.wax) return;
      m.wax -= dt;
      const rolling = h.act?.kind === 'dodge';
      if (rolling && !m.roll) {
        m.wax -= 5;
        g.fx({ k: 'snuff', x: h.x, y: h.y });
      }
      m.roll = +rolling;
      if (!m.drip && at(g, 'drip', 66)) {
        m.drip = 1; m.wax = Math.min(32, m.wax + 17);
        g.note('床の蝋が芯に絡む。', 'info');
      }
      if (m.wax <= 0 || h.dead > 0) {
        douse(g);
        if (h.dead <= 0) { g.fx({ k: 'snuff', x: h.x, y: h.y }); g.note('火が消えた。', 'info'); }
      } else carryTaper(g);
    },
    wait(g, id) { return id === 'taper' ? !!g.mechState.wax : id === 'mould' && !g.mechState.wax; },
  },
  snarewood: {
    use(g, s) {
      if (!s.id.startsWith('snare')) return;
      g.fx({ k: 'wallhit', x: s.x, y: s.y });
      g.dropMat(s.x, s.y, 'iron', 3);
    },
    tick(g) {
      for (let i = 0; i < 6; i++) {
        const k = 'snare' + i;
        if (flag(g, k) || flag(g, 'sprung' + i)) continue;
        const p = mark(g, 'wire' + i), h = g.hero;
        if (dist(h, p) > 530) continue;
        const f = near(g, p, 24).find(q => q.z < 7 && !q.boss && q.state !== 'sleep');
        if (f) {
          wound(g, f, p, 55, 'pierce', 0, 54);
          f.root = Math.max(f.root, f.rank > 1 ? 1.4 : 2.6);
          if (f.kind === 'werewolf') cache(g, p, 'pelt', ['bloom', 'tripwire', 'hook', 'quarry']);
        } else if (dist(h, p) < 26 && h.ghost <= 0 && h.dead <= 0) {
          hurtHero(g, 8 * foeDmg(g.zoneLevel()), 'pierce', p.x, p.y, { root: 0.66 });
        } else continue;
        done(g, 'sprung' + i); g.fx({ k: 'roots', ...p, r: 31 });
      }
    },
  },
};
