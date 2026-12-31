import type { Game } from '../game';
import { openGate, type Mech } from '../mechanisms';
import { REMNANT } from '../../world/land/remnantset';
import { circle, inShape, line } from '../combat';
import { at, cache, dist, done, downhill, flag, hurtBoth, lure, mark, near, rouse, spot, undo, angle, type Point } from './wayside';

const bells = ['a-bell', 'e-bell', 'b-bell', 'd-bell'];
const signals = ['signal-b', 'signal-d', 'signal-e'];
const lit = (g: Game, p: Point, z = 21) => {
  g.zone.lights.push({ x: p.x, y: p.y, r: 282, rgb: [1, 0.65, 0.4], k: 1, z, flicker: 0.5, fire: true });
};

function releaseCart(g: Game) {
  const s = spot(g, 'chock'), to = mark(g, 'z'), d = angle(s, to);
  const pin = g.movingProps.find(q => q.kind === 'remnantset' && q.v === REMNANT.taut);
  if (!pin) return;
  done(g, 'chock');
  pin.v = REMNANT.splitpin;
  g.mechState.recoil = 0.48;
  g.fx({ k: 'stir', x: pin.x, y: pin.y, text: 'rope', z: 17 });
  g.tell(null, line(s.x, s.y, d, dist(s, to), 29), 1.17, true, false, 'track');
  g.fx({ k: 'wallhit', x: s.x, y: s.y }); g.note('荷車が坂を下ってくる。', 'warn');
  // 蹴った瞬間に静物の表示が消える。予兆の間も車体を残す。
  const cart = { x: s.x, y: s.y, kind: 'handcart', v: 0, dir: d };
  g.movingProps.push(cart);
  g.after(1.17, () => {
    g.movingProps.splice(g.movingProps.indexOf(cart), 1);
    downhill(g, s, to, ['handcart', 0], 272, 27, 28, p => {
      if (dist(p, to) < 192) cache(g, p, 'third', ['wallop', 'quake', 'bank']);
      g.movingProps.push({ ...p, kind: 'wreckcart', v: 0, dir: d });
    });
  });
}

export const FARMLAND: Record<string, Mech> = {
  orchard: {
    use(g, s) {
      if (s.id !== 'basket') return;
      g.fx({ k: 'roots', x: s.x, y: s.y, r: 113 });
      g.note('籠の下から、刃の入った枝が伸びてきた。', 'warn');
    },
    // 追うのは枝切りと樹の間へ踏み込んだ足だけ。二列の外を回って離れることもできる。
    tick(g, dt) {
      if (!flag(g, 'basket') || !at(g, 'd', 192)) return;
      const m = g.mechState;
      m.thorn = (m.thorn ?? 0) - dt;
      if (m.thorn > 0 || !near(g, mark(g, 'd'), 235).some(f => f.kind === 'tree')) return;
      m.thorn = 3;
      const s = circle(g.hero.x, g.hero.y, 43);
      g.tell(null, s, 0.91, true, false, 'root');
      g.after(0.91, () => {
        g.fx({ k: 'roots', x: s.x, y: s.y, r: s.r });
        hurtBoth(g, s, 10, 'pierce');
      });
    },
  },
  shutvillage: {
    use(g, s) {
      if (s.id === 'knock') g.note('「……兄さん？」', 'place');
      if (s.id === 'shutters') {
        const p = mark(g, 'y');
        g.fx({ k: 'gateopen', ...p }); g.note('「グレーテ、裏の戸だ」', 'place');
      }
      if (s.id === 'answer') g.note('三つの戸で、閂が跳ねた。', 'warn');
      g.fx({ k: 'wallhit', x: s.x, y: s.y });
    },
  },
  taxcamp: {
    use(g, s) {
      if (s.id !== 'decree') return;
      const p = mark(g, 'levy');
      for (const f of near(g, mark(g, 'c'), 352)) lure(g, f, p, 20);
      g.fx({ k: 'bell', ...p, r: 220 }); g.note('「荷を検める。道を空けろ」', 'place');
    },
  },
  bonepit: {
    enter(g) { if (flag(g, 'quiet')) lit(g, spot(g, 'ossuary'), 25); },
    wait(g, id) { return id === 'ossuary' && !g.bodies.some(b => !b.used && dist(b, spot(g, id)) <= 260); },
    use(g, s) {
      if (s.id !== 'ossuary') return;
      const remains = g.bodies.filter(b => !b.used && dist(b, s) <= 260);
      if (!remains.length) { g.note('炉は空だ。床に骨を引きずった跡がある。', 'info'); return; }
      for (const b of remains) {
        g.takeCorpse(b);
        g.fx({ k: 'snuff', x: b.x, y: b.y });
      }
      done(g, 'quiet'); lit(g, s, 25);
      hurtBoth(g, circle(s.x, s.y, 110), Math.min(38, 7 * remains.length), 'holy', 245, 40, false);
      g.note('火が骨を呑む。床を掻く音がやんだ。', 'place');
    },
    tick(g) {
      if (flag(g, 'quiet') || g.tick % 24 || !at(g, 'c', 382)) return;
      const p = mark(g, 'c');
      for (const b of g.bodies) if (!b.used && !b.raised && b.t > 6.3 && dist(p, b) < 255) {
        // ここで起きた骨は炉に投げられるが、二度と起き上がらない。
        g.takeCorpse(b);
        const f = g.rise('skeleton', b.x, b.y, g.zoneLevel());
        f.noLoot = true;
        break;
      }
    },
  },
  sheepfold: {
    enter(g) { if (flag(g, 'open')) openGate(g, true); },
    wait(g, id) { return bells.includes(id) && id !== bells.find(k => !flag(g, k)); },
    use(g, s) {
      if (!bells.includes(s.id)) return;
      const n = bells.filter(k => flag(g, k)).length;
      g.fx({ k: 'bell', x: s.x, y: s.y, r: n * 49, text: 'fold', n: bells.indexOf(s.id) });
      if (s.id !== bells[n - 1]) {
        for (const k of bells) undo(g, k);
        g.note('鈴を掻き消す犬の声。柵が軋んで閉まる。', 'warn');
        if (!flag(g, 'loose')) {
          done(g, 'loose');
          for (let i = 0; i < 3; i++) g.rise('dog', s.x + 50 - i * 45, s.y - 65, g.zoneLevel()).noLoot = true;
        }
      } else if (n === bells.length) openGate(g);
      else g.note(['', '鴉が啼いた。', '犬が起きた。', '柵がひとつ外れた。'][n], 'place');
    },
  },
  drywell: {
    enter(g) {
      for (const k of signals) {
        if (flag(g, 'bucket')) lit(g, spot(g, k), 36); else undo(g, k);
      }
    },
    use(g, s) {
      if (!signals.includes(s.id)) return;
      lit(g, s, 36);
      g.mechState[s.id] = 38;
      if (!signals.every(k => flag(g, k))) { g.note('篝火は38秒もつ。三つを同時に。', 'info'); return; }
      done(g, 'bucket');
      rouse(g, 'wellup');
      const p = mark(g, 'c');
      g.fx({ k: 'crank', ...p }); g.note('村の真ん中で、井戸の綱が張った。', 'place');
    },
    tick(g, dt) {
      if (flag(g, 'bucket')) return;
      const m = g.mechState;
      for (const k of signals) if (m[k] > 0 && (m[k] -= dt) <= 0) {
        undo(g, k);
        const p = spot(g, k);
        const i = g.zone.lights.findIndex(l => l.r === 282 && dist(l, p) < 1);
        if (i >= 0) g.zone.lights.splice(i, 1);
        g.fx({ k: 'snuff', x: p.x, y: p.y }); g.note('篝火がひとつ消えた。', 'warn');
      }
    },
  },
  beehives: {
    enter(g) {
      const spared = flag(g, 'drawn');
      if (spared) for (let i = 0; i < 3; i++) if (i + 1 !== spared) lit(g, spot(g, 'hive-' + i), 13);
    },
    use(g, s) {
      if (!s.id.startsWith('hive-') || flag(g, 'drawn')) return;
      const n = +s.id.slice(-1);
      done(g, 'drawn', n + 1);
      for (let i = 0; i < 3; i++) if (i !== n) {
        const p = spot(g, 'hive-' + i);
        g.fx({ k: 'blast', x: p.x, y: p.y, type: 'fire', r: 88 });
        hurtBoth(g, circle(p.x, p.y, 126), 22, 'fire');
        lit(g, p, 13);
      }
      cache(g, s, 'wax', [['lining', 'furnace', 'rearguard'], ['spines', 'stake', 'drill'], ['bloom', 'tripwire', 'caltrops']][n]);
      if (n === 1) rouse(g, 'sting');
      g.note(['蜜の下に、蝋で固めた包み。', '針が一斉に動き出した。', '藁の底に、結び目のない糸。'][n], 'place');
    },
  },
  wagonyard: {
    enter(g) {
      // 走り切る前に死んだり門をくぐった場合は、荷も車止めもまだ残る。
      const spent = flag(g, 'gift:third');
      if (!spent) undo(g, 'chock');
      g.movingProps.push({ ...mark(g, 'knot'), kind: 'remnantset', v: spent ? REMNANT.splitpin : REMNANT.taut, dir: 0 });
      if (spent) g.movingProps.push({ ...mark(g, 'z'), kind: 'wreckcart', v: 0, dir: angle(mark(g, 'b'), mark(g, 'z')) });
    },
    use(g, s) {
      if (s.id === 'chock') releaseCart(g);
    },
    blow(g, s, h) {
      if (flag(g, 'chock') || h.hazard || h.facility || !(h.dmg > 0)) return;
      const p = mark(g, 'knot');
      if (inShape(s, p.x, p.y, 14) && g.zone.sees(s.x, s.y, p.x, p.y)) releaseCart(g);
    },
    tick(g, dt) {
      const m = g.mechState;
      if (m.recoil > 0) m.recoil -= dt;
      if (m.noticed || flag(g, 'chock') || !at(g, 'knot', 186)) return;
      m.noticed = 1;
      g.note('赤い結び目から車止めまで、綱が張ってある。', 'place');
    },
  },
};
