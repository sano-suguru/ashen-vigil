import { expect, test } from 'vitest';
import { restore, snapshot } from '../../src/capture/checkpoint';
import { hurtBody } from '../../src/game/body';
import type { CaptureEvent } from '../../src/game/capture-event';
import { SAVE_KEY } from '../../src/game/constants';
import type { Game } from '../../src/game/game';
import { BOW_DRAW } from '../../src/game/motion';
import { advancePlay, playClock, STEP } from '../../src/game/play-step';
import { heldBy, holdFor } from '../../src/game/residents';
import { computeFlow } from '../../src/game/undead';
import { heroClimb, heroPerchOf, LADDER_TIME } from '../../src/game/watch';
import { PathJob, resetPathJobs, sameLand } from '../../src/world/nav';
import { fencedOf, idle, newGame, run, teleport } from '../helpers/game';

test('撮影の写しは地形を共有し、伐採・通行・手当て中の判断と人物の索引を別々に戻す。通常の保存は変えない', () => {
  const g = newGame();
  localStorage.setItem(SAVE_KEY, 'プレイヤーの保存');
  const u = g.spawnUndead('zombie', g.body.x + 40, g.body.y, -1);
  g.undeadPaths = new WeakMap([[u, { goal: 5, index: 0, path: [6, 5], until: 1 }]]);
  g.onCapture = () => { throw new Error('前の場面の通知先です'); };
  g.timing = { begin() {}, mark() {} };
  const r = g.living[0], b = g.bOf(g.home)[0];
  holdFor(g, r, 10, 20);
  const i = g.world.props.findIndex((p) => p.kind === 'tree' && !p.hidden);
  const cp = snapshot(g);
  g.undeadPaths.get(u)!.index = 1;
  g.clock.t += 1;
  g.world.props[i].hidden = true;
  g.world.nav.fill(42);
  const a = restore(cp);
  expect(a.world.terrain).toBe(g.world.terrain);
  expect(a.world.water).toBe(g.world.water);
  expect(a.world.props[i].hidden).toBeFalsy();
  expect(a.world.cliffs.props).toBe(a.world.props);
  expect(a.world.nav[0]).not.toBe(42);
  expect(heldBy(a, a.resident(r.id)!)).toMatchObject({ x: 10, y: 20 });
  expect(a.resident(r.id)).toBe(a.living[0]);
  expect(a.building(b.id)).toBe(a.bOf(a.home)[0]);
  const foe = a.undead.find((o) => o.id === u.id)!;
  expect(a.undeadPaths?.get(foe)?.index).toBe(0);
  expect(a.onCapture).toBeUndefined();
  expect(a.timing).toBeNull();
  a.resident(r.id)!.hp = 0;
  a.world.props[i].hidden = true;
  const again = restore(cp);
  expect(again.resident(r.id)!.hp).toBe(r.hp);
  expect(again.world.props[i].hidden).toBeFalsy();
  expect(localStorage.getItem(SAVE_KEY)).toBe('プレイヤーの保存');
});

test('盾で弾いた瞬間から、ヒットストップ・連撃・敵と住民の行動・乱数を繰り返し再現する', () => {
  const g = newGame();
  run(g, 1);
  const k = g.body;
  k.offhand = 'shield';
  const u = g.spawnUndead('skeleton', k.x + 16, k.y, -1);
  const aim = { ...idle(g), aimX: u.x, aimY: u.y };
  g.update(STEP, { ...aim, block: true });
  hurtBody(g, 16, u.x, u.y, 1, u.kind);
  expect(g.hitStop).toBeGreaterThan(0);
  expect(g.fx.some((f) => f.kind === 'parry')).toBe(true);
  const cp = snapshot(g);
  const play = (game: Game) => {
    const clock = playClock();
    const events: [number, CaptureEvent][] = [];
    game.onCapture = (event) => events.push([game.frame, event]);
    const trace = [];
    for (let i = 0; i < 150; i++) {
      advancePlay(game, clock, STEP, { ...aim, attack: true });
      trace.push([game.frame, game.body.action, game.body.combo, game.body.actionT, game.hitStop,
        game.rng.state, game.noticeRng.state, game.fx.map((f) => f.kind)]);
    }
    return { trace, events, body: game.body, enemies: game.undead, residents: game.living, knights: game.npcs };
  };
  const expected = play(g);
  expect(expected.events.some(([, e]) => e.type === 'hit' && e.target === u.id)).toBe(true);
  for (let i = 0; i < 2; i++) expect(play(restore(cp))).toEqual(expected);
});

test('見張り台から放った矢を飛んでいる途中で戻すと、同じ敵に当たり、矢の絵と残り時間が連動する', () => {
  const g = newGame();
  const s = fencedOf(g);
  teleport(g, s.x, s.y);
  const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
  g.body.x = tower.doorX; g.body.y = tower.doorY;
  expect(heroClimb(g)).toBe(true);
  run(g, LADDER_TIME + 0.2);
  const p = heroPerchOf(g)!;
  s.arrows = 10;
  const angle = Math.atan2(p.y - s.y, p.x - s.x);
  const u = g.spawnUndead('zombie', p.x + 80 * Math.cos(angle), p.y + 80 * Math.sin(angle), -1);
  u.spd = 0;
  const aim = { ...idle(g), aimX: u.x, aimY: u.y };
  run(g, BOW_DRAW + 0.2, { input: () => ({ ...aim, draw: true, attack: true }) });
  g.update(STEP, { ...aim, draw: false });
  expect(g.heroShots[0]?.uid).toBe(u.id);
  const cp = snapshot(g);
  const hp = u.hp;
  run(g, 0.5);
  expect(u.hp).toBeLessThan(hp);
  const replay = restore(cp);
  expect(heroPerchOf(replay)).toEqual(p);
  expect(replay.heroShots[0].arrow).toBe(replay.fx.find((f) => f.kind === 'arrow'));
  run(replay, 0.5);
  expect(replay.heroShots).toHaveLength(0);
  expect(replay.undead).toEqual(g.undead);
  expect(replay.fx).toEqual(g.fx);
});

test('柵を越える手間の計算中に保存しても、再開した時に前の場面の建物を参照しない', () => {
  const g = newGame(), s = fencedOf(g);
  g.flows.delete(s.id);
  computeFlow(g, s, false);
  const f = g.flows.get(s.id)!;
  expect(f.pending).toBe(true);
  const cp = snapshot(g);
  f.step(g.world, Infinity);
  expect(f.wallCosts.size).toBeGreaterThan(0);
  for (const b of g.bOf(s)) b.hp = 0;
  const replay = restore(cp);
  const copy = replay.flows.get(s.id)!;
  copy.step(replay.world, Infinity);
  expect(copy.wallCosts).toEqual(f.wallCosts);
  computeFlow(replay, replay.settlements[s.id], false);
  expect(copy.pending).toBe(false);
});

test('進行中の旅の経路探索は、元の探索が終わっても、同じ途中のマスから続けられる', () => {
  const g = newGame(), a = g.home;
  const b = g.settlements.find((s) => s !== a && sameLand(g.world, a.x, a.y, s.x, s.y))!;
  const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
  g.tripPlan = { job, rid: g.living[0].id, tx: b.x, ty: b.y };
  try {
    expect(job.step(10)).toBe(false);
    const cp = snapshot(g);
    expect(cp.path?.cells.length).toBeLessThan(100);
    job.step(Infinity);
    expect(job.result?.length).toBeGreaterThan(10);
    const replay = restore(cp);
    const copy = replay.tripPlan!.job;
    expect(copy.world).toBe(replay.world);
    copy.step(10);
    expect(copy.nodes).toBe(20);
    copy.step(Infinity);
    expect(copy.result).toEqual(job.result);
  } finally {
    resetPathJobs();
  }
});
