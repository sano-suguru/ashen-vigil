import { expect, test } from 'vitest';
import { afflict, bleed, burn, rot } from '../../src/game/ailments';
import { hitFoe, hurtHero } from '../../src/game/combat';
import { BOSSES } from '../../src/game/deep-bosses';
import { FOES } from '../../src/game/foes';
import { Game } from '../../src/game/game';
import { useSkill } from '../../src/game/hero';
import { setSkill } from '../../src/game/learn';
import { loadGame, saveGame } from '../../src/game/save';
import type { Fall } from '../../src/game/return-trip';
import { lastDuel, matchDuel, prepare } from '../../src/ui/duel';
import { DUEL_NOTES, observed } from '../../src/ui/duel-notes';
import { act, arena, foe, learn, run } from '../helpers/game';

function field() {
  const g = arena(), h = g.hero;
  const f = foe(g, 'foreman', 100, 0, { still: true, hp: 100000, rank: 3 });
  f.boss = f.kind;
  run(g, 1);
  expect(g.boss).toBe(f);
  return { g, h, f };
}

test('主の名が出た後の一戦だけ。薬は飲み終えた本数、護りは実際に防いだ分。過剰な一撃を足さない', () => {
  const { g, h, f } = field();
  const start = h.hp, flasks = h.flasks;
  h.ward = 2; h.wardT = 10;
  hurtHero(g, 25, 'cut', f.x, f.y, { foe: f });
  expect(g.duel?.ward).toBe(2);
  expect(g.duel?.wounds.cut).toBeCloseTo(start - h.hp);
  expect(g.duel?.blocks).toBe(1);
  hurtHero(g, 9, 'pierce', h.x - 40, h.y, { foe: f });
  expect(g.duel?.blocks).toBe(1);
  run(g, 1, { flask: true });
  run(g, 1, { dodge: true });
  expect(g.duel?.drinks).toBe(0);
  expect(g.duel?.dodges).toBe(1);
  run(g, 50);
  run(g, 22, { flask: true });
  expect(g.duel?.drinks).toBe(1);
  expect(h.flasks).toBe(flasks - 1);
  const hp = h.hp;
  g.duel!.moves.push('rhythm');
  f.hp = 31660.1;
  hurtHero(g, 10000, 'holy', f.x, f.y, { foe: f });
  const d = g.lastFall?.duel!;
  expect(d).toMatchObject({ seconds: 1, remaining: 32, lord: f.kind, flasks: flasks - 1, dodges: 1, drinks: 1, moves: ['rhythm'] });
  expect(d.wounds.holy).toBeCloseTo(hp);
  expect(g.duel).toBeUndefined();
  expect(lastDuel(g)).toBeUndefined();
  f.hp = f.max; f.preparing = 'last';
  expect(d.moves).toEqual(['rhythm']);
  expect(d.remaining).toBe(32);
});

test('床を踏んだ傷と、薬を飲めば消える火傷・腐りを分ける。護りが時間で消えても吸収には数えない', () => {
  const { g, h } = field();
  g.ward(12, 0.05);
  run(g, 5);
  g.heroDot(7, 'fire');
  expect(g.duel!.ward).toBe(0);
  expect(g.duel!.lingering).toBe(0);
  const floor = g.duel!.wounds.fire!;
  afflict(h, 'burn', 4, 0.5); afflict(h, 'rot', 6, 0.7);
  run(g, 31);
  expect(g.duel!.lingering).toBeGreaterThan(2);
  expect(g.duel!.lingering).toBeCloseTo(g.duel!.wounds.fire! - floor + g.duel!.wounds.taint!);
});

test('鎧が割れている間の傷と、味方の出血・腐りは数える。地形で付いた火と別の敵は除く', () => {
  const { g, h, f } = field();
  const pierce = () => hitFoe(g, f, { type: 'pierce', dmg: 10, basic: true }, h.x, h.y);
  const start = f.hp;
  pierce();
  const before = start - f.hp;
  f.cds.shatter = 5;
  pierce();
  const through = start - f.hp;
  hitFoe(g, foe(g, 'zombie', -50), { type: 'pierce', dmg: 10 }, h.x, h.y);
  hitFoe(g, f, { type: 'blunt', dmg: 10, hazard: true }, h.x, h.y);
  burn(f, 6); bleed(f, 10, g.kit); rot(f, 4, g.kit);
  run(g, 30);
  const d = g.duel!;
  expect(d.strikes.pierce).toBeCloseTo(through);
  expect(d.resisted.pierce).toBeCloseTo(before);
  expect(d.strikes.blunt).toBeUndefined();
  expect(d.strikes.fire).toBeUndefined();
  expect(d.ailments).toBeCloseTo(d.strikes.cut! + d.strikes.taint!);
  expect(d.ailments).toBeGreaterThan(0);
  burn(f, 13, g.kit);
  run(g, 30);
  expect(d.strikes.fire).toBeGreaterThan(0);
});

test('入力、空振りと命中を区別。手を替えても前の技が残り、連撃やエコーを重複して数えない', () => {
  const { g, h, f } = field();
  learn(g, 'whirl');
  h.spirit = 0;
  run(g, 10, { skills: 1 });
  expect(g.duel!.short).toEqual({ whirl: 1 });
  expect(g.duel!.skills).toEqual({});
  run(g, 1);
  h.spirit = g.stats.spirit;
  g.params[0]!.echo = 1;
  run(g, 80, i => i === 0 ? { skills: 1 } : {});
  expect(g.duel!.skills).toEqual({ whirl: 1 });
  expect(prepare(g, { ...g.duel!, seconds: 1, remaining: 2, lord: f.kind, bar: ['whirl'], moves: [], flasks: 0 })?.slot).toBe(0);
  learn(g, 'aegis');
  run(g, 1, { attack: true }); run(g, 1, { dodge: true }); run(g, 45);
  expect(g.duel!.swings).toBe(0);
  run(g, 32, i => i === 0 ? { attack: true } : {});
  expect(g.duel!.swings).toBe(1);
  g.heroDown(f);
  const d = g.lastFall!.duel!;
  expect(d.bar).toContain('aegis');
  expect(d.bar).not.toContain('whirl');
  expect(d.skills.whirl).toBe(1);
  expect(d.skills.aegis).toBeUndefined();
  expect(prepare(g, d)?.note).toContain('護りの祈り');
  setSkill(g, 0, null);
  expect(prepare(g, d)?.note ?? '').not.toContain('護りの祈り');
});

test('仕切り直しと撤退で古い一戦を切る。大群に現れた主、野の敵には記録を付けない', () => {
  const { g, f } = field();
  g.duel!.moves.push('last');
  run(g, 12, { attack: true });
  g.bossReset(f);
  expect(g.duel).toBeUndefined();
  f.state = 'chase';
  run(g, 1);
  expect(g.duel?.swings).toBe(0);
  g.heroDown(f);
  expect(g.lastFall!.duel!.moves).not.toContain('last');
  const a = arena(), b = foe(a, 'warden', 96, 0, { rank: 3 });
  b.boss = b.kind; b.horde = true;
  run(a, 4);
  expect(a.duel).toBeUndefined();
  a.heroDown(b);
  expect(a.lastFall!.duel).toBeUndefined();
});

test('戦いの記録を読み直す。最後に別の敵にとどめを刺されても主を選べ、主に一度も当てていなければ相性は教えない', () => {
  const g = new Game({ seed: 42, origin: 'watch' });
  g.enter('home'); g.enter('quarrydeep');
  const f = g.foes.find(q => q.boss === 'foreman')!;
  g.placeHero(g.zone.near(f.x + 68, f.y, 7));
  g.wake(f); run(g, 1);
  expect(g.duel).toBeDefined();
  learn(g, 'aegis');
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  run(g, 6);
  const add = foe(g, 'zombie', 60);
  g.heroDown(add); g.revive();
  const d = lastDuel(g)!;
  expect(matchDuel(g, d)).toBeUndefined();
  expect(d.skills.aegis).toBe(1);
  g.flags['faced:foreman'] = 1;
  const good = saveGame(g);
  const saved = loadGame(good)!;
  expect(lastDuel(saved)).toEqual(d);
  expect(matchDuel(saved, d)?.id).toBe('track:foreman');
  expect(saved.lastFall?.cause?.kind).toBe('zombie');
  for (const bad of [{ lord: 'unknown' }, { moves: ['ferry'] }, { bar: ['pierce', 'pierce'] }, { skills: { missing: 1 } }, { swings: -5 }, { strikes: null }]) {
    const copy = structuredClone(good);
    Object.assign((copy.s.lastFall as Fall).duel!, bad);
    expect(loadGame(copy)).toBeNull();
  }
  saved.enter('high');
  expect(lastDuel(saved)).toBeUndefined();
  expect(saved.lastFall).toBeNull();
});

test('全ての主に通常時と死に際の手掛かり。構えたことのない技は伏せる', () => {
  expect(Object.keys(DUEL_NOTES).sort()).toEqual(Object.keys(BOSSES).sort());
  for (const [id, notes] of Object.entries(DUEL_NOTES)) {
    expect(Object.keys(notes).length).toBeGreaterThanOrEqual(2);
    expect(observed(id, [])).toBeUndefined();
    expect(observed(id, ['last'])).toBe(notes.last);
    for (const [move, clue] of Object.entries(notes)) {
      expect(FOES[id].moves.some(m => m.id === move)).toBe(true);
      expect(observed(id, [move])).toBe(clue);
    }
  }
});

test('選んでから構えるまでに中断された技や、足場がなく即座に終わった技を記録しない', () => {
  const { g, f } = field();
  function start() {
    f.state = 'act'; f.wait = 0; f.preparing = 'last';
    f.script = f.def.moves.find(m => m.id === 'last')!.run(g, f);
  }
  start();
  g.stopScript(f); f.state = 'stagger';
  run(g, 1);
  expect(g.duel!.moves).toEqual([]);
  start();
  f.script = (function* () { return; })();
  run(g, 1);
  expect(g.duel!.moves).toEqual([]);
  start();
  run(g, 3);
  expect(g.duel!.moves).toEqual(['last']);
  expect(observed(f.kind, g.duel!.moves)).toBe(DUEL_NOTES.foreman.last);
  g.heroDown(f);
  expect(g.lastFall!.duel!.moves).toEqual(['last']);
});
