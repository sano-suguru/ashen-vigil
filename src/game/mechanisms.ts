// 探索場所ごとの仕掛け。動かした物の印から、扉・水・床の様子を決める（入り直しても同じ様子になる）。
import type { Game } from './game';
import type { Foe } from './types';
import type { Spot } from '../world/zone';
import { FREE, SHUT } from '../world/zone';

export interface Mech { enter?(g: Game): void; tick?(g: Game, dt: number): void; use?(g: Game, s: Spot): void; boss?(g: Game, f: Foe): void }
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
/** 巻上機：回し始めてから橋が下りるまで、寄せる群れをしのぐ。途中で離れると、回し直しになる。 */
const CRANK = 26;
const BRIDGE: Mech = {
  enter(g) { if (done(g, ['crank0', 'crank1']) >= 2) openGate(g, true); },
  use(g, s) { delete g.flags[`${g.zone.id}/${s.id}`]; if (g.mechState.on) return; g.mechState = { on: 1 + +s.id.slice(5), t: 0, x: s.x, y: s.y, wave: 0 }; g.note('橋が下りるまで、ここを離れるな。', 'warn'); },
  tick(g, dt) {
    const crank = g.mechState;
    if (!crank.on) return;
    const id = `crank${crank.on - 1}`;
    const h = g.hero, near = Math.hypot(h.x - crank.x, h.y - crank.y) < 230;
    if (h.dead > 0) { g.mechState = {}; return; }
    if (near) crank.t += dt;
    if (g.tick % 60 === 0) g.fx({ k: 'crank', x: crank.x, y: crank.y, n: crank.t / CRANK });
    if (crank.wave < 3 && crank.t >= [0.5, 8, 16][crank.wave]) { spawnWake(g, `${id}w${crank.wave}`); crank.wave++; }
    if (crank.t < CRANK) return;
    g.flags[`${g.zone.id}/${id}`] = 1; g.mechState = {};
    const n = done(g, ['crank0', 'crank1']);
    if (n >= 2) openGate(g); else { g.fx({ k: 'gateopen', x: h.x, y: h.y }); g.note('片側が下りた。もう一つある。', 'place'); }
  },
};
/** 剣の塚：三本とも抜くと、塚が起き上がる。 */
const SWORDS = ['sword0', 'sword1', 'sword2'];
const MECHS: Record<string, Mech> = {
  gallows: all(['hang0', 'hang1', 'hang2']),
  fort: all(['fire0', 'fire1', 'fire2']),
  swords: {
    enter(g) { if (done(g, SWORDS) >= 3) spawnWake(g, 'all'); },
    use(g, s) { if (!SWORDS.includes(s.id)) return; const n = done(g, SWORDS); if (n < 3) { g.note(`あと ${3 - n} 本。`, 'info'); return; } g.note('野の真ん中で、剣が鳴っている。', 'warn'); const m = g.zone.mark('heap'); g.fx({ k: 'gateopen', x: m.x, y: m.y }); spawnWake(g, 'all'); },
  },
  bridge: BRIDGE,
};
void flagged;
export const mechOf = (id: string): Mech | undefined => MECHS[id];
