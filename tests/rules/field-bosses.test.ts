// 農地と古戦場の主の間：地形へ誘い込む者への見返り（src/world/gen/arena/field.ts の物と、src/game/bosses.ts・deep-bosses.ts の技）。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import '../../src/game/deep-bosses';
import { circle } from '../../src/game/combat';
import type { Foe } from '../../src/game/types';
import { FIELDHOLD as F } from '../../src/world/land/fieldhold';
import { act } from '../helpers/game';

/** 主の間へ入り、指定の物を一つだけ残す。主と主人公は、その物を挟んで向かい合う（gap は物から主まで、past は物から主人公まで）。 */
function face(place: string, id: string, variant: number | null, gap: number, past: number) {
  const g = new Game({ seed: 1 }); g.enter(place); g.level = 40; g.refresh(); const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === id)).find((q) => q.boss)!; g.foes = [f];
  const p = variant === null ? null : g.zone.posts.find((q) => q.kind === 'fieldhold' && q.variant === variant)!, x = p?.x ?? f.x, y = p?.y ?? f.y; g.zone.posts.splice(0, Infinity, ...(p ? [p] : []));
  let a = 0; for (let k = 0; k < 24; k++) { a = k * 0.2618; const c = Math.cos(a), n = Math.sin(a); if (g.zone.fits(x + c * past, y + n * past, 8) && g.zone.fits(x - c * gap, y - n * gap, 8) && g.zone.fits(x - c * (gap - 30), y - n * (gap - 30), 8)) break; }
  f.x = x - Math.cos(a) * gap; f.y = y - Math.sin(a) * gap; g.hero.x = x + Math.cos(a) * past; g.hero.y = y + Math.sin(a) * past;
  return { g, f, p: p!, a };
}
/** 技を一つ、終わるかよろめくまで進める。受けた数と、よろめいたかを返す。 */
function run(g: Game, f: Foe, move: string, secs = 9): { hits: number; fell: boolean } {
  f.state = 'act'; f.script = FOES[f.kind].moves.find((m) => m.id === move)!.run(g, f); f.wait = 0; const script = f.script; let hits = 0;
  for (let i = 0; i < secs * 60; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); if (g.hero.hp < g.stats.hp - 1) hits++; if ((f.state as string) === 'stagger') return { hits, fell: true }; if (f.script !== script) break; }
  return { hits, fell: false };
}

test('門扉の守備長は、門柱へ突進すると柱を折ってよろめく', () => {
  const { g, f } = face('fort', 'warden', F.GATEPOST, 120, 60); expect(run(g, f, 'ram').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('騎手が火薬の樽へ駆け込むと、樽が爆ぜて長くよろめく', () => {
  const { g, f } = face('bridge', 'rider', F.KEGS, 140, 120); expect(run(g, f, 'charge').fell).toBe(true); for (let i = 0; i < 60; i++) g.update(act({}, g));
  expect(g.zone.posts).toHaveLength(0); expect(f.state).toBe('stagger');
});
test('牢番の鎖は、柱に巻き付いて主人公まで届かない', () => {
  const { g, f } = face('fortdeep', 'turnkey', F.CHAINPOST, 90, 70), r = run(g, f, 'chains'); expect(r.fell).toBe(true); expect(r.hits).toBe(0); expect(g.zone.posts).toHaveLength(0);
});
test('ヒルデの縄が荷の櫓に当たると、荷が落ちる', () => {
  const { g, f } = face('gallowsdeep', 'ropewife', F.LOAD, 50, 74); run(g, f, 'lash'); for (let i = 0; i < 60; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); } expect(g.zone.posts).toHaveLength(0);
});
test('人柱の川の水は、積んだ切石のそばへは届かない', () => {
  const wet = face('bridgedeep', 'pierman', F.ASHLARS, 60, 34); expect(run(wet.g, wet.f, 'river').hits).toBe(0);
  const { g, f, p } = face('bridgedeep', 'pierman', F.ASHLARS, 60, 34); g.smash(circle(p.x, p.y, 4)); expect(run(g, f, 'river').hits).toBeGreaterThan(0);
});
test('人柱が支保工を砕くと、載っていた石を自分がかぶる', () => {
  const { g, f } = face('bridgedeep', 'pierman', F.SHORING, 48, 44); expect(run(g, f, 'press').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('剣拾いの子は、土の柱へ駆け込むと崩してよろめく', () => {
  const { g, f } = face('swordsdeep', 'swordchild', F.EARTHPIER, 110, 60); expect(run(g, f, 'dart').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('剣塚の骸の地を走る剣は、大剣の列で止まる', () => {
  const { g, f } = face('swords', 'swordheap', F.BLADEWALL, 110, 90); expect(run(g, f, 'thicket').hits).toBe(0);
});
