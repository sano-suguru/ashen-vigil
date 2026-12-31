// 沼と森の主の間：主の技を、立っている物へ誘えるか（src/game/holds.ts）。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { BOSSES } from '../../src/game/deep-bosses';
import { circle } from '../../src/game/combat';
import { kindle, douse, holds, type Hold } from '../../src/game/holds';
import type { Foe } from '../../src/game/types';
import type { Prop } from '../../src/world/zone';
import { act, run } from '../helpers/game';

const PLACE = { toller: 'abbey', plague: 'inn', root: 'tree', lampkeeper: 'chapel', undersong: 'abbeydeep', ferryman: 'inndeep', broodmother: 'treedeep', wickman: 'chapeldeep' };
type Owner = keyof typeof PLACE;
function meet(id: Owner): { g: Game; f: Foe } {
  const g = new Game({ seed: 5 }); g.enter(PLACE[id]); g.level = 40; g.refresh();
  const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === id)).find((q) => q.boss)!; g.foes = [f]; f.phase = 0; return { g, f };
}
/** 主・物・主人公を一直線に並べて、技を一つ打たせる。主と物の間が空いている向きを選ぶ。 */
function lure(id: Owner, move: string, v: Hold, near: number, past: number): { g: Game; f: Foe; p: Prop } {
  const { g, f } = meet(id), z = g.zone;
  for (const p of holds(g, v)) for (let k = 0; k < 32; k++) {
    const c = Math.cos(k * 0.19635), n = Math.sin(k * 0.19635), free = (d: number): boolean => z.fits(p.x + c * d, p.y + n * d, 8);
    let ok = free(-past); for (let d = 48; d <= near; d += 6) ok &&= free(d);
    if (!ok) continue;
    f.x = p.x + c * near; f.y = p.y + n * near; g.hero.x = p.x - c * past; g.hero.y = p.y - n * past; f.heading = Math.atan2(-n, -c);
    const it = FOES[id].moves.find((m) => m.id === move)!.run(g, f); let wait = 0;
    for (let i = 0; i < 600; i++) { g.hero.hp = g.stats.hp; if ((wait -= 1 / 60) <= 0) { const r = it.next(); if (r.done) break; wait += r.value; } g.foes = []; g.boss = f; g.update(act({}, g)); }
    return { g, f, p };
  }
  throw new Error(`${id} の間に、${v} へ誘える向きがない`);
}

test('主を、間に立つ物へ誘い込むと、物が折れて長くよろめく', () => {
  for (const [id, move, v, near, past] of [['undersong', 'reach', 'lectern', 60, 30], ['ferryman', 'ferry', 'mooring', 110, 60], ['broodmother', 'rush', 'clutch', 110, 60], ['wickman', 'drip', 'vat', 110, 60], ['root', 'lash', 'prop', 90, 40]] as const) {
    const { g, f, p } = lure(id, move, v, near, past);
    expect(g.zone.posts.includes(p), `${id} の ${v}`).toBe(false); expect(f.state, id).toBe('stagger'); expect(f.stateT, id).toBeGreaterThan(1.5);
  }
});
test('平たい物は上を歩け、線をさえぎらない', () => {
  const { g } = meet('plague'), rafts = holds(g, 'raft'); expect(rafts.length).toBeGreaterThan(2);
  for (const p of rafts) { expect(p.flat).toBeTruthy(); expect(g.postOn(p.x - 30, p.y, 0, 60)?.p).not.toBe(p); }
});
test('沼と森の主は、地下の四体も含めて、残りわずかで一度だけ見せる形を持つ', () => {
  for (const id of Object.keys(PLACE)) { expect(FOES[id].moves.filter((m) => m.id === 'last'), id).toHaveLength(1); expect(BOSSES[id].phases.at(-1), id).toBe(0.25); }
});

test.each([true,false])('油が燃えるまでに水桶を割ると、床と体の火も消える（水 %s）', wet => {
  const { g,f } = meet('wickman');
  const j = holds(g,'jar').find(p=>holds(g,'vat').some(v=>Math.hypot(p.x-v.x,p.y-v.y)<106))!;
  const v = holds(g,'vat').find(p=>Math.hypot(p.x-j.x,p.y-j.y)<106)!;
  g.hero.x = v.x+36; g.hero.y = v.y; g.hero.ghost=5;
  g.hero.statuses.burn=2; g.hero.statuses.burnDps=12;
  g.foePatch('fire',v.x,v.y,20,4,20);
  kindle(g,f,circle(j.x,j.y,1));
  expect(g.tells.some(t=>t.fuel==='jar')).toBe(true);
  if (wet) {
    const at = circle(v.x,v.y,1);
    expect(douse(g,at)).toBe(true);
    expect(douse(g,at)).toBe(false);
    expect(g.hero.statuses.burn).toBe(0);
    expect(g.hero.statuses.burnDps).toBe(0);
    expect(g.tells.some(t=>t.fuel==='jar')).toBe(false);
  }
  run(g,58);
  expect(g.patches.filter(p=>p.kind==='fire' && Math.hypot(p.x-j.x,p.y-j.y)<112)).toHaveLength(wet?0:2);
});
