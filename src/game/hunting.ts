// 夜の頼まれ事の相手を立たせ、倒れたら覚える。相手と言葉は hunts.ts。
import type { Game } from './game';
import { HUNTS, type Hunt } from './hunts';
import { makeFoe } from './foe-ai';
import { DUSK } from './clock';
import { Errand } from './night/errand';
import { marshErrand } from './night/marsh';
import { fieldErrand } from './night/field';
import { hypot } from '../core/math';

/** 引き受けて、まだ倒していない頼み。 */
export const openHunts = (g: Game): Hunt[] => HUNTS.filter((h) => g.flags[`hunt:${h.id}`] && !g.flags[`won:hunt/${h.id}`] && !g.flags[`said:paid-${h.id}`]);
export const huntHour = (g: Game): boolean => g.time > DUSK;

/** 夜になったら、頼まれた相手を居場所に立たせる。すでに近くにいる時は、土から起き上がるところを見せる。 */
export function tickHunts(g: Game): void {
  if (g.tick % 60 || !huntHour(g)) return;
  for (const h of openHunts(g)) {
    if (h.land !== g.zone.id || g.stood[h.id] === g.zoneStamp) continue;
    g.stood[h.id] = g.zoneStamp;
    const m = g.zone.mark(h.at), near = hypot(m.x - g.hero.x, m.y - g.hero.y) < 420, lv = g.zoneLevel() + 1;
    const actors = [h.kind, ...h.with].map((k, i) => {
      const a = i * 2.1, d = i ? 60 + (i % 3) * 22 : 0, p = g.zone.near(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, 6);
      const f = makeFoe(g, k, p.x, p.y, lv, i ? {} : { rank: 2, traits: [...h.traits] });
      if (!i) { f.name = h.name; f.hunt = h.id; f.max = f.hp = f.max * 1.8; }
      if (near) { f.state = 'rise'; f.stateT = f.poseDur = 1.4; f.pose = 'emerge'; }
      g.foes.push(f);
      return f;
    });
    const scene = new Errand(h, m, actors[0], actors.slice(1));
    scene.rule = fieldErrand(g,scene) ?? marshErrand(g,scene);
    g.errands.set(h.id,scene);
  }
}
/** 頼まれた相手が倒れた。 */
export function huntDown(g: Game, f: { hunt?: string; x: number; y: number }): void {
  const h = HUNTS.find((q) => q.id === f.hunt); if (!h) return;
  g.errands.delete(h.id);
  g.flags[`won:hunt/${h.id}`] = 1; g.fx({ k: 'guarddown', x: f.x, y: f.y, text: h.id }); g.note(`「${h.name}」を倒した。頼んだ人に知らせる。`, 'place');
}
