// 探索場所ごとの仕掛け。動かした物の印から、扉・水・床の様子を決める（入り直しても同じ様子になる）。
import { FLOODPLAIN } from './paths/floodplain';
import { SIEGE } from './paths/siege';
import { BELOW } from './paths/vaults';
import { DEEPEST } from './paths/depths';
import { BETWEEN } from './paths/descent';
import { CAPITAL } from './paths/city';
import { HEIGHTS } from './paths/high';
import { MARSHES } from './paths/marsh';
import { FARMLAND } from './paths/field';
import { resume } from './paths/wayside';
import type { Game } from './game';
import type { Foe, Hit, Shot } from './types';
import type { Spot } from '../world/zone';
import { FREE, SHUT } from '../world/zone';
import { circle, foeStrike, strike, type Shape } from './combat';
import { foeDmg } from './scale';

export interface Mech {
  enter?(g: Game): void;
  tick?(g: Game, dt: number): void;
  use?(g: Game, s: Spot): void;
  /** 主人公の一撃で、当てた物や鳴った場所に反応する。 */
  blow?(g: Game, s: Shape, h: Hit, shot?: Shot): void;
  boss?(g: Game, f: Foe): void;
  /** 蘇りを含めて最期の一撃だけ。亡骸を残さない鎧なども対象になる。 */
  dead?(g: Game, f: Foe): void;
  /** 番の付いた群れ（pack.guard）を倒した。 */
  won?(g: Game, guard: string): void;
  /** まだ触れても進まない物か（順のある仕掛け）。自動プレイが、手がかりを読んだ人のように順を守るのに使う。 */
  wait?(g: Game, id: string): boolean;
}
const done = (g: Game, ids: readonly string[]): number => ids.filter((i) => g.flags[`${g.zone.id}/${i}`]).length;
/** 主の間の扉を開ける。 */
export function openGate(g: Game, quiet = false): void {
  const z = g.zone, m = z.marks.get('bossgate');
  z.open('bossgate');
  for (let k = 0; k < z.nav.length; k++) if (z.nav[k] === SHUT) z.nav[k] = FREE;
  z.navStamp++;
  g.flags[`${z.id}/open`] = 1;
  if (!quiet) { g.fx({ k: 'gateopen', x: m?.x ?? g.hero.x, y: m?.y ?? g.hero.y }); g.note('奥の門が開いた。', 'place'); }
}
/** 決まった数だけ動かすと奥が開く仕掛け。 */
const all = (ids: readonly string[]): Mech => ({
  enter(g) { if (done(g, ids) >= ids.length) openGate(g, true); },
  use(g, s) { if (!ids.includes(s.id)) return; const n = done(g, ids); if (n >= ids.length) openGate(g); else g.note(`あと ${ids.length - n}。`, 'info'); },
});
const flagged = (g: Game, id: string): boolean => !!g.flags[`${g.zone.id}/${id}`];
const spawnWake = (g: Game, id: string): void => { g.zone.packs.forEach((p, i) => { if (p.wake === id && !(p.boss && g.flags[`slain:${p.boss}`])) g.spawnPack(i, true); }); };
const PROPS = ['prop0', 'prop1', 'prop2'], WELLS = ['well0', 'well1', 'well2'];
const RELICS_ = ['relic0', 'relic1', 'relic2'], ALTARS = ['altar0', 'altar1', 'altar2'];
/** 像の向き（回すたびに一つ進む）と、書き置きの答え。 */
const FACES = ['門', '火', '墓', '空'] as const, STATUES: Record<string, number> = { king: 2, knight: 1, child: 3 };
const turn = (g: Game, s: Spot): void => { if (s.look) s.look = [s.look[0], s.look[1], (g.flags[`tower/${s.id}v`] ?? 0) * 1.5708]; };
/** 番の群れを決まった数だけ倒すと奥が開く。 */
const guards = (ids: readonly string[], tick: (g: Game) => void): Mech => {
  const n = (g: Game): number => ids.filter((i) => g.flags[`won:${g.zone.id}/${i}`]).length;
  return { enter(g) { if (n(g) >= ids.length) openGate(g, true); }, tick, won(g, id) { if (!ids.some((i) => id === `${g.zone.id}/${i}`)) return; g.flags[id] = 1; if (n(g) >= ids.length) openGate(g); else g.note(`あと ${ids.length - n(g)}。`, 'info'); } };
};
const MECHS: Record<string, Mech> = {
  ...SIEGE,
  ...FLOODPLAIN,
  // 支えを外すと、上の段が崩れる。下にいる者はみな潰れるので、離れるか、おびき寄せる。
  quarry: {
    ...all(PROPS),
    use(g, s) {
      if (!PROPS.includes(s.id)) return;
      g.fx({ k: 'quake', x: s.x, y: s.y }); g.note('支えが鳴った。離れろ。', 'warn');
      for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 18 * Math.sqrt(i) * 2.2, c = circle(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 44); g.tell(null, c, 1.7 + i * 0.05, false, false, 'shadow'); g.after(1.7 + i * 0.05, () => { g.fx({ k: 'rock', x: c.x, y: c.y, r: 44, type: 'blunt' }); strike(g, c, { dmg: 60 + g.stats.wpn * 9, type: 'blunt', push: 80, poise: 90, stop: 0 }); foeStrike(g, null, c, 26 * foeDmg(g.zoneLevel()), 'blunt', { push: 160 }); }); }
      const n = done(g, PROPS); g.after(3.2, () => { if (n >= PROPS.length) openGate(g); else g.note(`段が一つ落ちた。あと ${PROPS.length - n}。`, 'info'); });
    },
  },
  // 呼び旗が立っている間、まわりの骨は何度でも起きる。旗から先に折る。
  valley: guards(['flag0', 'flag1', 'flag2'], (g) => {
    if (g.tick % 60) return;
    for (const f of g.foes) if (f.kind === 'boneflag' && f.state !== 'dead' && f.state !== 'sleep') {
      const b = g.bodies.find((q) => !q.used && q.t > 3 && q.kind !== 'boneflag' && Math.hypot(q.x - f.x, q.y - f.y) < 340);
      if (b && g.foes.length < 60) { g.takeCorpse(b); g.rise(b.kind === 'archer' ? 'archer' : 'skeleton', b.x, b.y, f.level, f, true); g.fx({ k: 'rally', x: b.x, y: b.y }); }
    }
  }),
  // 三つの像を、書き置きのとおりの方へ向ける。
  tower: {
    enter(g) { for (const s of g.zone.spots) if (s.kind === 'statue') turn(g, s); if (g.flags['tower/open']) openGate(g, true); },
    use(g, s) {
      if (s.kind !== 'statue' || g.flags['tower/open']) return;
      const k = `tower/${s.id}v`; g.flags[k] = ((g.flags[k] ?? 0) + 1) % 4; turn(g, s);
      g.note(`${s.data}の像は、いま「${FACES[g.flags[k]]}」を見ている。`, 'info');
      if (Object.entries(STATUES).every(([id, v]) => (g.flags[`tower/${id}v`] ?? 0) === v)) { openGate(g); spawnWake(g, 'aligned'); }
    },
    wait: (g, id) => id in STATUES && (!!g.flags['tower/open'] || (g.flags[`tower/${id}v`] ?? 0) === STATUES[id]),
  },
  // 火が部屋から部屋へ回る。井戸の水を流した所は、もう燃えない。
  manor: {
    ...all(WELLS),
    use(g, s) { if (!WELLS.includes(s.id)) return; g.fx({ k: 'douse', x: s.x, y: s.y, r: 300 }); g.patches = g.patches.filter((p) => p.team === 'hero' || Math.hypot(p.x - s.x, p.y - s.y) > 420); const n = done(g, WELLS); if (n >= WELLS.length) { openGate(g); g.note('広間の扉の火が消えた。', 'place'); } else g.note(`火が引いた。あと ${WELLS.length - n}。`, 'info'); },
    tick(g) {
      if (g.tick % 50 || g.boss) return;
      const h = g.hero, z = g.zone;
      if (h.dead > 0 || done(g, WELLS) >= WELLS.length) return;
      const w = z.spots.filter((s) => WELLS.includes(s.id)).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0], e = z.mark('in');
      if (!w || flagged(g, w.id) || Math.hypot(h.x - e.x, h.y - e.y) < 360) return;
      const a = g.rng.range(0, 6.283), d = g.rng.range(70, 240), p = z.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), c = circle(p.x, p.y, 30);
      g.tell(null, c, 1, false, false, 'ember'); g.after(1, () => { g.foePatch('fire', p.x, p.y, 30, 5, 5 * foeDmg(g.zoneLevel())); g.fx({ k: 'blast', x: p.x, y: p.y, r: 24, type: 'fire' }); });
    },
  },
  // 散らされた三つの遺品を拾い、台に納める。
  crypt: {
    enter(g) { if (done(g, ALTARS) >= 3) openGate(g, true); },
    use(g, s) {
      if (s.kind === 'relic') { g.note('遺品を拾った。空いた台に納める。', 'info'); return; }
      const n = done(g, ALTARS); if (!ALTARS.includes(s.id)) return;
      if (n > done(g, RELICS_)) { delete g.flags[`crypt/${s.id}`]; g.note('納める遺品がない。', 'info'); return; }
      g.fx({ k: 'bury', x: s.x, y: s.y }); if (n >= 3) openGate(g); else g.note(`名が一つ、元の所へ戻った。あと ${3 - n}。`, 'info');
    },
    wait: (g, id) => ALTARS.includes(id) && done(g, RELICS_) <= done(g, ALTARS),
  },
  // 大司教が倒れると、番人の間が開く。
  cathedral: {
    enter(g) { if (g.flags['slain:bishop']) openGate(g, true); },
    boss(g, f) { if (f.boss === 'bishop') openGate(g); if (f.boss === 'firstkeeper') g.note('すべてが静かになった。門へ戻る。', 'place'); },
  },
};
const WALKS: Record<string, Mech> = Object.fromEntries(Object.entries({ ...FARMLAND, ...MARSHES, ...HEIGHTS, ...CAPITAL, ...BELOW, ...BETWEEN, ...DEEPEST }).map(([id, m]) => [id, {
  ...m,
  enter(g: Game) { resume(g); m.enter?.(g); },
}]));
export const mechOf = (id: string): Mech | undefined => MECHS[id] ?? WALKS[id];
