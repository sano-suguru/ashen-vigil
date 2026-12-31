// 高地。切り出した石の行き先、谷を動かす旗、像の視線、焼けた館の消火。
import { soothe } from '../ailments';
import type { Game } from '../game';
import type { Spot } from '../../world/zone';
import { openGate, type Mech } from '../mechanisms';
import { circle, inShape, line } from '../combat';
import { foeDmg } from '../scale';
import { angle, at, cache, dist, done, flag, forward, hurtBoth, mark, near, resume, rouse, spot, type Point } from './wayside';
import { HIGHHOLD as H } from '../../world/land/highhold';

function wreck(g: Game, id: string) {
  const p = g.zone.props.find(q => q.tag === 'stone:' + id);
  if (p && !p.low) { g.zone.open(p.tag!); p.low = true; p.hidden = false; p.variant = H.DERRICK_DOWN; }
}
function slide(g: Game, s: Spot) {
  done(g, s.id);
  // 落ちる段は一枚。影の重なりで同じ一撃を何度も受けない。
  const a = angle(s, mark(g, 'pit')), c = forward(s, a, 42), e = forward(s, a, -104);
  const o = forward(s, a, 0, -142);
  const under = s.id === 'prop0' ? circle(c.x, c.y, 109)
    : s.id === 'prop1' ? line(e.x, e.y, a, 284, 48) : line(o.x, o.y, a + Math.PI / 2, 285, 57);
  g.note(['吊り石が落ちる。影から出ろ。', '石が斜面を滑り出した。横へ逃げろ。', '切り口から崩れる。崖を離れろ。'][+s.id.slice(-1)], 'warn');
  g.fx({ k: 'quake', x: s.x, y: s.y });
  g.tell(null, under, 1.65, true, false, 'shadow').cast = 'rock';
  g.after(1.65, () => {
    wreck(g, s.id);
    const crushed = near(g, s, 242).filter(f => f.z < 16 && !f.boss && inShape(under, f.x, f.y, f.r));
    hurtBoth(g, under, 32, 'blunt', 166, 92);
    for (let i = 0; i < 6; i++) {
      const p = under.shape === 'circle' ? forward(under, i * Math.PI / 3, 62)
        : forward(under, under.dir, 24 + 46 * i, i % 2 ? 14 : -14);
      g.fx({ k: 'rock', ...p, r: 40, type: 'blunt' });
    }
    if (crushed.length >= 2) {
      cache(g, s, 'pit', ['giant', 'bank', 'stake', 'rubble', 'quake', 'spit', 'martyr']);
      g.note('割れた石の下に、石工の荷がある。', 'place');
    }
    if (!flag(g, 'open')) {
      openGate(g, true);
      g.note('奈落に落ちた石が、崖下の道を塞ぐ岩を砕いた。', 'place');
    }
  });
}
const props = ['prop0', 'prop1', 'prop2'];
const quarry: Mech = {
  enter(g) {
    for (const id of props) if (flag(g, id)) wreck(g, id);
    // 崩れかけている間に立ち去っても、岩が浮いたままにならない。
    if (props.some(id => flag(g, id))) openGate(g, true);
  },
  use(g, s) { if (s.kind === 'break') slide(g, s); },
  blow(g, s) {
    for (const id of props) {
      if (flag(g, id)) continue;
      const p = spot(g, id);
      if (inShape(s, p.x, p.y - 29, 19)) slide(g, p);
    }
  },
};

// 呼び旗が起こすのは近くの骨。討伐を義務にせず、死体を使う装備でも旗の仕事を奪える。
const valley: Mech = {
  tick(g) {
    if (g.tick % 60) return;
    for (const f of g.foes) if (f.kind === 'boneflag' && f.hp > 0 && f.state !== 'sleep') {
      const b = g.bodies.find(q => !q.used && q.t > 2.7 && q.kind !== 'boneflag' && dist(q, f) < 340);
      if (!b || g.inBattle(f, 380) >= 13 || (f.cds.lift ?? 0) > 0) continue;
      g.takeCorpse(b);
      // 旗印は王に従う兵種を示す。支援役や重装は同時に一人、弓は二人まで。
      const guard = g.zone.packs[f.pack - 1]?.guard;
      const rank = guard === 'valley/flag0' ? 'archer' : guard === 'valley/flag2' ? 'armor' : 'banner';
      const full = g.foes.filter(q => q.pack === f.pack && q.noLoot && q.hp > 0 && q.kind === rank).length >= (rank === 'archer' ? 2 : 1);
      g.rise(full ? 'skeleton' : rank, b.x, b.y, f.level, f, true);
      f.cds.lift = rank === 'armor' ? 4.3 : 2.4; f.cds.signal = 1;
      g.fx({ k: 'salute', x: f.x, y: f.y, text: rank });
      g.fx({ k: 'rally', x: b.x, y: b.y });
      if (!g.mechState.shown) {
        g.mechState.shown = 1; g.note('谷の旗が骨を呼び戻す。先に旗を折るか、亡骸を使え。', 'warn');
      }
    }
  },
  won(g, guard) {
    if (!guard.startsWith('valley/flag')) return;
    g.flags[guard] = 1;
    const p = g.zone.packs.find(q => q.guard === guard)!;
    for (const f of near(g, p, 412)) if (f.noLoot && g.zone.packs[f.pack - 1]?.guard === guard) {
      f.state = 'dead'; f.hp = 0; g.stopScript(f);
      g.fx({ k: 'bones', x: f.x, y: f.y });
    }
    g.note(['射手の旗が折れた。王の呼ぶ列から弓が消える。', '軍旗が土に落ちた。王の列に旗持ちは加わらない。', '前衛の旗が折れた。鎧の列が崩れる。'][+guard.slice(-1)], 'place');
  },
};

export const FACES = ['門', '火', '墓', '空'] as const;
const bearings: Record<string, number> = { king: 2, knight: 1, child: 3 };
function turn(g: Game, s: Spot) {
  const n = flag(g, s.id + 'v'), p = g.zone.props.find(q => q.tag === 'statue:' + s.id);
  // 四角い台座は四方で共通。回すのは実際に描画している像。
  if (p) p.rot = n * Math.PI / 2;
  s.label = `${s.data}の像を回す（今は${FACES[n]}）`;
}
const tower: Mech = {
  enter(g) {
    resume(g);
    for (const s of g.zone.spots) if (s.kind === 'statue') turn(g, s);
    if (flag(g, 'open')) openGate(g, true);
  },
  use(g, s) {
    if (s.kind !== 'statue' || flag(g, 'open')) return;
    const k = s.id + 'v', n = done(g, k, (flag(g, k) + 1) % 4);
    turn(g, s);
    g.fx({ k: 'mech', x: s.x, y: s.y, text: 'stone' });
    g.note(`${s.data}が「${FACES[n]}」を向いた。`, 'info');
    if (Object.entries(bearings).every(([id, v]) => flag(g, id + 'v') === v)) {
      openGate(g); rouse(g, 'aligned', false);
    }
  },
  wait: (g, id) => id in bearings && (!!flag(g, 'open') || flag(g, id + 'v') === bearings[id]),
};

// 館を焼いた時に外された樋。堰はそれぞれ別の一帯へ流れ込む。
// 燃えやすい布を敷いた広間への通路は、留まるより炎が通り過ぎた直後に抜ける方が安全。
export const ROOMS = [
  ['well0', 'kitchens', 'drive', 'court', 'gallery', 'library'],
  ['well1', 'kennels', 'chapel', 'cellar'],
  ['well2', 'stairs'],
];
function corner(g: Game, p: Point) {
  let n = -1, d = Infinity;
  for (let i = 0; i < ROOMS.length; i++) for (const room of ROOMS[i]) {
    const k = dist(p, mark(g, room));
    if (k < d) { n = i; d = k; }
  }
  return n;
}
function flare(g: Game, p: Point, sector: number) {
  if (flag(g, 'well' + sector) || g.boss) return;
  const q = g.zone.near(p.x, p.y, 5, 35);
  if (dist(q, p) > 43 || !g.zone.fits(q.x, q.y, 4)) return;
  const c = circle(q.x, q.y, 33);
  g.tell(null, c, 1.12, true, false, 'ember');
  g.after(1.12, () => {
    if (flag(g, 'well' + sector) || g.boss) return;
    g.foePatch('fire', q.x, q.y, 33, 3.6, 4.8 * foeDmg(g.zoneLevel()));
    g.fx({ k: 'blast', x: q.x, y: q.y, r: 28, type: 'fire' });
    // 火中に追い込んだ犬や鎧にも火はつく。プレイヤーの装備の火とは区別する。
    hurtBoth(g, c, 12, 'fire', 12, 10, false);
  });
}
const manor: Mech = {
  enter(g) { resume(g); },
  use(g, s) {
    if (s.kind !== 'break') return;
    const i = +s.id.slice(-1);
    rouse(g, s.id);
    for (const room of ROOMS[i]) {
      const p = mark(g, room);
      g.fx({ k: 'douse', x: p.x, y: p.y, r: 136 });
    }
    g.patches = g.patches.filter(p => p.team === 'hero' || p.kind !== 'fire' || corner(g, p) !== i);
    g.note(['厨房と回廊の火が消えた。書庫の箱が開く。', '犬舎へ水が流れ込む。主の笛に答える犬が減った。', '階段の炎が消えた。広間の敷物に水が染みる。'][i], 'place');
  },
  tick(g, dt) {
    if (g.boss || g.hero.dead > 0 || g.flags['slain:manor'] || at(g, 'in', 345) || at(g, 'hall', 295)) return;
    const m = g.mechState, h = g.hero, area = corner(g, h);
    if (area < 0) return;
    if (flag(g, 'well' + area)) {
      if (h.statuses.burn > 0 && at(g, 'well' + area, 120)) soothe(h, 'burn');
      return;
    }
    m.delay = (m.delay ?? 0.5) - dt;
    if (m.delay > 0) return;
    m.delay = 6.2;
    if (!m.said) {
      m.said = 1;
      g.note('火が床を走る。井戸水を流すか、火の通った後を抜けろ。', 'warn');
    }
    const a = angle(mark(g, 'stairs'), mark(g, 'hall'));
    const across = a + Math.PI / 2, origin = { x: h.x + h.wx * 0.32, y: h.y + h.wy * 0.32 };
    // 風は広間から裏口へ吹き抜ける。炎の筋は狙い直さず、予兆を追って抜けられる。
    for (let i = 0; i < 9; i++) {
      const p = forward(origin, across, (i - 4) * 48, (i - 4) * 10);
      g.after(i * 0.215, () => flare(g, p, area));
    }
  },
};
export const ESCARPMENT: Record<string, Mech> = { quarry, valley, tower, manor };
