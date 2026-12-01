// 第6段階で足した職業（設計書 §26 G）：墓守・薬師・行商人・鐘つき・祓い手。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Jobs from '../../src/game/jobs';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Miasma from '../../src/game/miasma';
import * as Travel from '../../src/game/travel';
import { rollRaid } from '../../src/game/undead';
import { dayLen } from '../../src/game/time';
import { newGame, run, toDay, jumpToDusk, noRaids, adultOf, addAdults, breakAltar } from '../helpers/game';
import type { Job } from '../../src/art/pixels';
import { RING_R } from '../../src/game/constants';

function withJob(g: Game, job: Job, s = g.home) {
  const r = adultOf(g, s)!;
  r.job = job;
  r.look = { ...r.look, job };
  return r;
}

describe('墓守', () => {
  test('夕暮れに、今夜起き上がるはずの亡骸を見守って一晩遅らせる（一人一度）', () => {
    const g = newGame();
    noRaids(g);
    withJob(g, 'gravekeeper');
    const victim = g.rOf(g.home).find((r) => r.job !== 'gravekeeper' && r.job !== 'priest')!;
    Residents.die(g, victim, '確かめのため');
    const c = g.corpses.find((x) => x.rid === victim.id)!;
    c.riseDay = g.clock.day;
    c.staged = false;
    // 弔いを止める（司祭を外す）。
    for (const p of g.rOf(g.home).filter((r) => r.job === 'priest')) p.job = 'farmer';
    jumpToDusk(g);
    expect(c.kept).toBe(true);
    expect(g.corpses.includes(c)).toBe(true);
    expect(c.riseDay).toBe(g.clock.day + 1);
  });

});

describe('薬師', () => {
  test('薬師のいる集落では、薬草一つで二人の感染を治せる', () => {
    const g = newGame();
    const s = g.home;
    const [a, b] = g.rOf(s).filter((r) => r.age >= 15);
    Funeral.infect(g, a); Funeral.infect(g, b);
    s.stock.herb = 1;
    expect(Jobs.herbCost(g, s)).toBe(1);
    withJob(g, 'herbalist');
    expect(Jobs.herbCost(g, s)).toBe(0.5);
    expect(Funeral.treatInfection(g, s, a, null)).toBe('cured');
    expect(Funeral.treatInfection(g, s, b, null)).toBe('cured');
    expect(s.stock.herb).toBe(0);
  });
});

describe('行商人', () => {
  test('余っている物を足りない集落へ運び、礼の物を持ち帰る。家を空けている間は集落の人数に数えない', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    addAdults(g, s, 3);
    const p = withJob(g, 'peddler');
    s.stock.wood = 200;
    const other = g.settlements.find((o) => o !== s && !o.fallen)!;
    other.stock.wood = 0;
    other.stock.food = 400;
    const plan = Jobs.tradePlan(g, s);
    expect(plan?.res).toBe('wood');
    Travel.peddle(g);
    for (let i = 0; i < 5 && !p.trip; i++) { g.clock.day++; Travel.peddle(g); }
    expect(p.trip?.kind).toBe('peddler');
    expect(g.rOf(s)).not.toContain(p);
    // 着くまで進める（遠くの旅は数字で歩く）。
    run(g, 2000, { until: () => !!p.trip?.back || !p.alive, step: 0.5 });
    expect(other.stock.wood).toBeGreaterThan(0);
    run(g, 3000, { until: () => !p.trip || !p.alive, step: 0.5 });
    if (p.alive) {
      expect(p.sid).toBe(s.id);
      expect(p.trip).toBeNull();
    }
  });
});

describe('鐘つき', () => {
  test('夕方に鐘を鳴らし、皆が早く籠もる。鐘の音は死者を寄せる（その夜の襲撃が少し強い）', () => {
    const g = newGame();
    const s = g.home;
    withJob(g, 'bellringer');
    toDay(g);
    g.clock.t = dayLen(g.clock.day) - 74;
    run(g, 2);
    expect(s.belledDay).toBe(g.clock.day);
    // 襲撃の強さ（同じくじで比べる）。
    const st = g.rng.state;
    const loud = rollRaid(g, s).budget;
    g.rng.state = st;
    s.belledDay = -1;
    const quiet = rollRaid(g, s).budget;
    expect(loud).toBeGreaterThanOrEqual(quiet);
  });
});

describe('祓い手', () => {
  test('祓い手のいる集落の騎士は、主を弱らせて挑める。清めは司祭より強い', () => {
    const g = newGame();
    const village = g.settlements.find((o) => g.npc(o.knightId))!;
    const n = g.npc(village.knightId)!;
    const before = Miasma.npcPower(g, village, n.gear);
    withJob(g, 'exorcist', village);
    expect(Miasma.npcPower(g, village, n.gear)).toBeGreaterThan(before);
    const site = g.world.sites.find((o) => o.kind === 'graveyard')!;
    breakAltar(g, site);
    const m = Miasma.miasma(g, site);
    for (const p of g.rOf(village).filter((r) => r.job === 'priest')) p.job = 'farmer';
    village.cleanseDay = -1;
    (site as { x: number }).x = village.x + RING_R + 120; (site as { y: number }).y = village.y; // 集落の土地のすぐ外
    g.clock.t = 80;
    Miasma.abstractCleanse(g, village);
    expect(m - Miasma.miasma(g, site)).toBeGreaterThanOrEqual(Miasma.CLEANSE_SUB * 2);
  });
});

describe('務めの割り当て', () => {
  test('大きくなった集落では、新しい大人に新しい務めが回ってくる', () => {
    const g = newGame();
    const s = g.home;
    addAdults(g, s, 8);
    for (const r of g.rOf(s)) if (r.job === 'gatherer') r.job = 'none';
    s.stock.wood += 999;
    const kid = g.makeResident(s.id, 'm', 15, 'none', 'born', s.x, s.y);
    Residents.assignJobs(g, s);
    expect(kid.job).not.toBe('none');
    // 基本の務めが満ちた大きな集落なら、新しい務めを置く（行商人・鐘つき）。
    const none = () => 0;
    expect(Jobs.wantSpecial(g, s, 10, none)).not.toBeNull();
    expect(Jobs.wantSpecial(g, s, 3, none)).toBeNull();
    const all = () => 1;
    expect(Jobs.wantSpecial(g, s, 10, all)).toBeNull();
  });
});
