// テストの土台：必要な状態を直接作る。シミュレーションで偶然その状態になるのを待たない。
import { Game, type GameOpts } from '../../src/game/game';
import { NO_INTENT, type Foe, type Intent, type Item, type SlotName } from '../../src/game/types';
import { makeFoe } from '../../src/game/foe-ai';
import { makeItem } from '../../src/game/gear';
import { FREE, Zone } from '../../src/world/zone';
import { setSkill } from '../../src/game/learn';
import { computeStats } from '../../src/game/hero';

/** 何もない広い野に、主人公だけが立っている。 */
export function arena(o: Partial<GameOpts> = {}): Game {
  const g = new Game({ seed: 7, ...o }), z = new Zone({ id: 'test', seed: 1, name: '試し', level: 1 });
  z.nav.fill(FREE); z.marks.set('in', { x: 2048, y: 2048 });
  g.zone = z; g.hero.x = g.hero.y = 2048; g.hero.ghost = 0; g.time = 60;
  g.heroFlow.begin(z, 2048, 2048); g.heroFlow.step(z, 1e9); g.takeFx();
  return g;
}
/** 目的地だけに浅瀬を作る。 */
export function poolAt(g: Game, p: { x: number; y: number }) {
  for (let i = -16; i <= 16; i += 8) for (let j = -16; j <= 16; j += 8) {
    const k = g.zone.cellOf(p.x + i, p.y + j);
    g.zone.water.dry[k] = 0; g.zone.water.edge[k] = -12;
  }
}

/** 敵を (dx, dy) に置く。still なら動かず、打っても倒れない。 */
export function foe(g: Game, kind: string, dx: number, dy = 0, o: { level?: number; rank?: number; still?: boolean; hp?: number } = {}): Foe {
  const f = makeFoe(g, kind, g.hero.x + dx, g.hero.y + dy, o.level ?? 1, { rank: o.rank ?? 0, traits: [] });
  f.state = 'chase'; if (o.still) { f.state = 'stagger'; f.stateT = 1e9; f.speed = 0; f.poise = f.poiseMax = 1e9; }
  if (o.hp) f.hp = f.max = o.hp;
  g.foes.push(f); return f;
}
export const act = (o: Partial<Intent> = {}, g?: Game): Intent => ({ ...NO_INTENT, ax: (g?.hero.x ?? 2048) + 100, ay: g?.hero.y ?? 2048, ...o });
export function run(g: Game, ticks: number, it: Partial<Intent> | ((i: number) => Partial<Intent>) = {}): void { for (let i = 0; i < ticks; i++) g.update(act(typeof it === 'function' ? it(i) : it, g)); }
export function wear(g: Game, base: string, slot: SlotName = 'weapon', o: Partial<Item> = {}): Item { const it = { ...makeItem(g.rng, { level: 1, base, rank: 0, source: 'starter', kind: slot === 'weapon' ? 'weapon' : slot.replace(/\d/, '') as never }), ...o }; g.gear[slot] = it; computeStats(g); return it; }
export function learn(g: Game, id: string, slot = 0): void { g.flags[`learn:${id}`] = 1; setSkill(g, slot, id); g.refresh(); g.hero.spirit = g.stats.spirit; }
