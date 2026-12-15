// 主人公の手作業の姿と音（設計書 §37）：住民の同じ仕事と同じ物を持ち、同じ拍子で動き、打つ瞬間に同じ音と屑を出す。
// 打つ先の方を向き、打つ先がなくなれば手を止める。金槌の音を時間で鳴らす使い回しはしない。
import { hasSourceThing } from '../../src/world/source';
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Work from '../../src/game/work';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Ex from '../../src/game/expedition';
import * as Body from '../../src/game/body';
import { heroWork, plantsTorch } from '../../src/game/motion';
import { findSpot } from '../../src/game/village';
import * as Places from '../../src/game/settlement';
import { noRaids, run, toDay, teleport, guard } from '../helpers/game';

function adult(job: Parameters<Game['makeResident']>[3] = 'farmer'): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25; r.job = job; Hero.refreshBody(g);
  return g;
}

/** 作業が終わるまで（止まるまで）進め、鳴った音の名前を数える。 */
function sounds(g: Game, each?: () => void): Map<string, number> {
  g.sfx.length = 0;
  const out = new Map<string, number>();
  for (let n = 0; n < 30 * 40 && g.body.channel; n++) {
    each?.();
    g.update(1 / 30, null);
  }
  for (const e of g.sfx) out.set(e.name, (out.get(e.name) ?? 0) + 1);
  return out;
}

describe('手作業の姿（描くためだけ）', () => {
  test('住民の同じ仕事と同じ物を持つ。司祭の弔い・清めは司祭の祈り、薬師の薬草摘みは鎌のまま', () => {
    const at = (kind: string, job = 'farmer') => heroWork({ kind, t: 0 }, job)!;
    expect(at('chop').hold).toBe('axe');
    expect(at('mine').hold).toBe('pick');
    expect(at('salvage').hold).toBe('pick');
    expect(at('build').hold).toBe('hammer');
    expect(at('forge').hold).toBe('smith');
    expect(at('tend').hold).toBe('hoe');
    expect(at('harvest').hold).toBe('reap');
    expect(at('herb').hold).toBe('pluck');
    expect(at('herb', 'herbalist').hold).toBeUndefined();
    expect(at('butcher').hold).toBe('butcher');
    expect(at('tendwound').hold).toBe('tend');
    for (const k of ['bury', 'cleanse', 'keep', 'swear', 'unbind']) expect(at(k).hold).toBe('pray');
    expect(at('bury', 'priest').hold).toBeUndefined();
    expect(at('bell').hold).toBe('rope');
    expect(at('altar').attack).toBe(true);
    expect(heroWork(null, 'farmer')).toBeNull();
  });

  test('祭壇を砕く間は手の武器で打つので、松明は手に持ったまま。穢れの元を鎮める祈りとほかの手作業では地面に立てる', () => {
    expect(plantsTorch({ kind: 'altar' })).toBe(false);
    expect(plantsTorch({ kind: 'altar', quell: true })).toBe(true);
    expect(heroWork({ kind: 'altar', t: 0.5, quell: true }, 'farmer')?.hold).toBe('pray');
    for (const kind of ['tend', 'harvest', 'forge', 'butcher', 'tendwound', 'bury', 'cleanse', 'keep', 'bell', 'swear', 'unbind', 'herb']) expect(plantsTorch({ kind })).toBe(true);
  });

  test('騎士の体でも、どの手作業の姿も組める', async () => {
    const { knightWork, rigWork } = await import('../../src/art/stack/knight');
    for (const h of ['axe', 'pick', 'hammer', 'hoe', 'smith', 'butcher', 'tend', 'pray', 'pluck', 'reap', 'rope'] as const) {
      for (let f = 0; f < 4; f++) expect(knightWork(h, f).mat.some((v) => v > 0)).toBe(true);
    }
    // 綱は頭の上で握り、引き下ろす。
    expect(rigWork('rope', 1).handR[2]).toBeGreaterThan(rigWork('rope', 2).handR[2] + 6);
    expect(rigWork('rope', 1).rope).toBeDefined();
  });
});

describe('手作業の音と向き', () => {
  test('畑の世話：畝に沿って向き、鍬の音と土くれを一振りごとに。終わりに金槌の音を重ねない', () => {
    const g = adult();
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1)!;
    farm.growth = 0.2;
    for (const o of g.rOf(s)) if (o.id !== g.heroRid) { o.job = 'none'; o.task = null; }
    g.body.x = farm.x + 3; g.body.y = farm.y + 2;
    g.body.offhand = 'torch';
    expect(Work.startFarm(g, farm)).toBeNull();
    expect(Math.abs(Math.cos(g.body.facing - farm.rot))).toBeGreaterThan(0.99); // 畝の向き
    expect(Body.plantedTorch(g.body)).not.toBeNull();
    let soil = false;
    const n = sounds(g, () => { soil ||= g.fx.some((f) => f.kind === 'chips' && f.color === 'soil'); });
    expect(n.get('hoe') ?? 0).toBeGreaterThanOrEqual(4);
    expect(n.has('build')).toBe(false);
    expect(soil).toBe(true);
  });

  test('刈り入れ：穂を引き抜くたびに茎の音', () => {
    const g = adult();
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1)!;
    farm.growth = 1;
    for (const o of g.rOf(s)) if (o.id !== g.heroRid) { o.job = 'none'; o.task = null; }
    expect(Work.startFarm(g, farm)).toBeNull();
    expect(g.body.channel?.kind).toBe('harvest');
    const n = sounds(g);
    expect(n.get('reap') ?? 0).toBeGreaterThanOrEqual(4);
    expect(n.has('build')).toBe(false);
  });

  test('捌く：獲物の方を向き、引き切るたびに小刀の音。獲物がなくなれば手を止める', () => {
    const g = adult('hunter');
    const a = g.animals[0];
    a.state = 'down'; a.hp = 0;
    g.body.x = a.x + 8; g.body.y = a.y;
    expect(Work.startButcher(g, a.id)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99);
    const n = sounds(g);
    expect(n.get('whittle') ?? 0).toBeGreaterThanOrEqual(2);
    expect(n.has('build')).toBe(false);
    expect(g.body.carrying.food).toBeGreaterThan(0);
    const b = g.animals[0];
    b.state = 'down'; b.hp = 0;
    g.body.carrying = {};
    g.body.x = b.x + 8; g.body.y = b.y;
    Work.startButcher(g, b.id);
    run(g, 0.5);
    g.animals = g.animals.filter((o) => o !== b);
    run(g, 0.2);
    expect(g.body.channel).toBeNull();
  });

  test('鍛える：鍛冶場の方を向き、打つたびに金床の音と火花', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const spot = findSpot(g, s, 'smithy')!;
    const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    s.stock.iron = 20;
    r.skills = { ...r.skills, smith: 35 };
    g.body.x = b.x + 30; g.body.y = b.y;
    expect(Work.startForge(g, s, 'sword', 1)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99);
    g.sfx.length = 0;
    run(g, 3);
    const n = g.sfx.filter((e) => e.name === 'anvil' && e.x === b.x && e.y === b.y).length;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(g.fx.some((f) => f.kind === 'spark')).toBe(true);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false);
  });

  test('手当て：相手の方を向き、静かな祈りの音（金槌の音ではない）', () => {
    const g = adult('priest');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15)!;
    o.hp = 40; o.task = null;
    g.body.x = o.x + 10; g.body.y = o.y;
    expect(Work.startTend(g, o)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99);
    // 相手は手当ての間、その場に立ち止まる（仕事があっても歩き出さない）。
    const x0 = o.x, y0 = o.y;
    const n = sounds(g);
    expect(Math.hypot(o.x - x0, o.y - y0)).toBeLessThan(2);
    expect(o.hp).toBeGreaterThan(40);
    expect(n.get('heal') ?? 0).toBeGreaterThanOrEqual(2);
    expect(n.has('build')).toBe(false);
  });

  test('弔う：弔い始めに亡骸を弔いの場へ下ろし、その前で祈る。途中でやめれば、下ろした亡骸は集落の者が弔う', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15 && x.job !== 'priest')!;
    Residents.die(g, o, '確かめのため');
    const c = g.corpses.find((x) => x.rid === o.id)!;
    Funeral.shoulder(g, c);
    r.skills = { ...r.skills, rite: 31 };
    expect(Work.startBury(g, s)).toBeNull();
    expect(g.body.corpse).toBeNull();
    expect(c.carrier).toBeUndefined();
    expect(c.staged).toBe(true);
    expect(g.body.channel?.corpse).toBe(c.id);
    // 途中でやめる（動く）と、亡骸は弔いの場に残る。
    run(g, 1);
    g.update(1 / 30, { mx: 1, my: 0, aimX: g.body.x + 1, aimY: g.body.y, attack: false, block: false, dodge: false, swap: false });
    expect(g.body.channel).toBeNull();
    expect(g.corpses.includes(c)).toBe(true);
    expect(c.staged).toBe(true);
  });

  test('弔う：主人公が弔っている間、司祭はその亡骸に手を出さない', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15 && x.job !== 'priest')!;
    if (!g.rOf(s).some((x) => x.job === 'priest')) { const p = g.rOf(s).find((x) => x !== r && x !== o && x.age >= 15)!; p.job = 'priest'; }
    Residents.die(g, o, '確かめのため');
    const c = g.corpses.find((x) => x.rid === o.id)!;
    Funeral.shoulder(g, c);
    r.skills = { ...r.skills, rite: 31 };
    expect(Work.startBury(g, s)).toBeNull();
    for (let n = 0; n < 30 * 4 && g.body.channel; n++) {
      g.update(1 / 30, null);
      expect(g.residents.some((x) => x.task?.kind === 'rite' && x.task.targetId === c.id)).toBe(false);
    }
  });

  test('刈り入れ：住民が先に刈り終えたら手を止める。手当て：相手が歩み去ったら手を止める', () => {
    const g = adult('priest');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1)!;
    farm.growth = 1;
    expect(Work.startFarm(g, farm)).toBeNull();
    run(g, 0.5);
    farm.growth = 0;
    run(g, 0.2);
    expect(g.body.channel).toBeNull();
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15)!;
    o.hp = 40;
    g.body.x = o.x + 10; g.body.y = o.y;
    expect(Work.startTend(g, o)).toBeNull();
    o.x += 60;
    run(g, 0.2);
    expect(g.body.channel).toBeNull();
  });

  test('弔う：祈りの音で弔い終え、亡骸が弔われる', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15 && x.job !== 'priest')!;
    Residents.die(g, o, '確かめのため');
    Funeral.shoulder(g, g.corpses.find((x) => x.rid === o.id)!);
    r.skills = { ...r.skills, rite: 31 };
    expect(Work.startBury(g, s)).toBeNull();
    const n = sounds(g);
    expect(n.get('heal') ?? 0).toBeGreaterThanOrEqual(2);
    expect(n.has('build')).toBe(false);
    expect(o.rest === 'buried' || o.rest === 'burned').toBe(true);
  });

  test('鐘：綱を引く間は金槌の音を鳴らさず、終わりに鐘が鳴る', () => {
    const g = adult('bellringer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    expect(Work.startBell(g, s)).toBeNull();
    const n = sounds(g);
    expect(n.has('build')).toBe(false);
    expect(g.bells.has(s.id)).toBe(true); // 引き終えると鐘が揺れ始め、端に振れるたびに鳴る（settlement.ts の stepBells）
    g.sfx.length = 0;
    for (let i = 0; i < 30 * 10 && g.bells.has(s.id); i++) g.update(1 / 30, null);
    expect(g.sfx.filter((e) => e.name === 'bell_strike')).toHaveLength(Places.RINGS.ring.strikes);
  });

  test('祭壇を砕く：祭壇の方を向き、手の武器で打つたびに壁を打つ音と石片', () => {
    const g = new Game(12345);
    toDay(g);
    const site = g.world.sites.find((s) => !hasSourceThing(s))!;
    g.siteState[site.id].lordDownDay = g.clock.day;
    g.siteState[site.id].guardDay = g.clock.day;
    teleport(g, site.sourceX + 20, site.sourceY);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    expect(Ex.canBreakAltar(g, site)).toBe(true);
    g.body.offhand = 'torch';
    Ex.startBreakAltar(g, site);
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99);
    expect(Body.plantedTorch(g.body)).toBeNull(); // 松明は手に持ったまま
    g.sfx.length = 0;
    run(g, 2, { each: () => guard(g) });
    const n = g.sfx.filter((e) => e.name === 'wall_hit' && e.x === site.sourceX && e.y === site.sourceY).length;
    expect(n).toBeGreaterThanOrEqual(2);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false);
  });

  test('穢れの元を鎮める：打ち砕かず、ひざまずいて祈る（松明は地面に立て、石を打つ音も石片も出ない。§51）', () => {
    const g = new Game(12345);
    toDay(g);
    const site = g.world.sites.find((s) => s.source)!;
    g.siteState[site.id].lordDownDay = g.clock.day;
    g.siteState[site.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(site);
    teleport(g, f.x, f.y);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    expect(Ex.canBreakAltar(g, site)).toBe(true);
    g.body.offhand = 'torch';
    Ex.startBreakAltar(g, site);
    expect(g.body.channel?.quell).toBe(true);
    expect(Body.plantedTorch(g.body)).not.toBeNull();
    g.sfx.length = 0;
    g.fx.length = 0;
    run(g, 2, { each: () => guard(g) });
    expect(g.sfx.some((e) => e.name === 'wall_hit')).toBe(false);
    expect(g.fx.some((e) => e.kind === 'chips')).toBe(false);
  });
});
