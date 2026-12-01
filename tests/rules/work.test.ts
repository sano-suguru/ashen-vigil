// 主人公が住民の仕事をする（設計書 §26 E）。手を動かす作業で、技が育つ。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Work from '../../src/game/work';
import * as Skills from '../../src/game/skills';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Miasma from '../../src/game/miasma';
import * as Ex from '../../src/game/expedition';
import { findSpot } from '../../src/game/village';
import { noRaids, run, toDay, breakAltar } from '../helpers/game';

function adult(job: Parameters<Game['makeResident']>[3] = 'farmer', birth: 'farmer' | 'bound' = 'farmer'): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  if (birth !== 'bound') { r.age = 25; r.job = job; Hero.refreshBody(g); }
  return g;
}

/** 作業を終わるまで進める（動かずに）。 */
function finish(g: Game): void {
  run(g, (g.knight.channel?.total ?? 0) + 0.3);
}

describe('主人公の仕事（§26 E）', () => {
  test('畑の世話で実りが進み、刈り入れると集落の蓄えが増え、「耕す」が育つ', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1)!;
    farm.growth = 0.2;
    const v = Skills.skill(r, 'farm');
    expect(Work.startFarm(g, farm)).toBeNull();
    finish(g);
    expect(farm.growth!).toBeGreaterThan(0.25);
    farm.growth = 1;
    // 住民の農夫に同じ畑を先に刈り入れられないように、ほかの住民は手を空けておく。
    for (const o of g.rOf(s)) if (o.id !== r.id) { o.job = 'none'; o.task = null; }
    const food = s.stock.food;
    Work.startFarm(g, farm);
    finish(g);
    expect(s.stock.food).toBeGreaterThan(food + 4);
    expect(Skills.skill(r, 'farm')).toBeGreaterThan(v);
    expect(r.firsts).toContain('harvest');
  });

  test('木を伐ると木材を運び、自分の集落に入ると蓄えに納める', () => {
    const g = adult('gatherer');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const i = g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && Math.hypot(p.x - s.x, p.y - s.y) < 600);
    g.knight.x = g.world.props[i].x; g.knight.y = g.world.props[i].y + 10;
    expect(Work.startGather(g, i)).toBeNull();
    finish(g);
    expect(g.knight.carrying.wood).toBeGreaterThan(0);
    const wood = s.stock.wood;
    g.knight.x = s.x; g.knight.y = s.y + 30;
    run(g, 0.5);
    expect(s.stock.wood).toBeGreaterThan(wood);
    expect(g.knight.carrying.wood ?? 0).toBe(0);
  });

  test('仕留めた獲物を捌くと食料になり、「狩る」が育つ', () => {
    const g = adult('hunter');
    const r = Hero.heroOf(g)!;
    const a = g.animals[0];
    a.state = 'down';
    expect(Work.startButcher(g, a.id)).toBeNull();
    finish(g);
    expect(g.knight.carrying.food).toBeGreaterThan(0);
    expect(Skills.skill(r, 'hunt')).toBeGreaterThan(0);
    expect(g.animals.includes(a)).toBe(false);
  });

  test('建てるのを手伝うと建設が進み、壊れた建物も直せる', () => {
    const g = adult('carpenter');
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    s.stock.wood += 100; s.stock.stone += 100;
    const spot = findSpot(g, s, 'house')!;
    const b = g.addBuilding(s, 'house', spot.x, spot.y, 0, false);
    expect(Work.startBuild(g, b)).toBeNull();
    finish(g);
    expect(b.progress).toBeGreaterThan(0);
    const w = g.bOf(s).find((o) => o.type === 'house' && o.progress >= 1)!;
    w.hp = 1; w.broken = true;
    for (let i = 0; i < 20 && w.broken; i++) { Work.startBuild(g, w); finish(g); }
    expect(w.broken).toBe(false);
  });

  test('「鍛える」30 で、鍛冶場で自分で武具を打てる（「鍛える」60 なら鉄が少なくて済む）', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const spot = findSpot(g, s, 'smithy')!;
    const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    s.stock.iron = 20;
    expect(Work.selfForgeBlocker(g, s, 'sword', 1)).toContain('鍛える');
    r.skills = { ...r.skills, smith: 35 };
    expect(Work.startForge(g, s, 'sword', 1)).toBeNull();
    finish(g);
    expect(g.knight.gear.sword).toBe(1);
    expect(s.stock.iron).toBe(20 - Ex.forgeIron(s, 'sword', 1));
    r.skills.smith = 65;
    expect(Work.selfIron(g, s, 'armor', 1)).toBeLessThan(Ex.forgeIron(s, 'armor', 1));
  });

  test('「治す」30 で傷を手当てでき、60 なら薬草で感染を治せる', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15)!;
    o.hp = 30;
    expect(Work.tendBlocker(g, o)).toContain('治す');
    r.skills = { ...r.skills, heal: 35 };
    Work.startTend(g, o);
    finish(g);
    expect(o.hp).toBeGreaterThan(45);
    Funeral.infect(g, o);
    s.stock.herb = 1;
    expect(Work.tendBlocker(g, o)).toContain('60');
    r.skills.heal = 61;
    Work.startTend(g, o);
    finish(g);
    expect(o.infectedDay).toBeUndefined();
  });

  test('「弔う」30 で、担いできた亡骸を自分で弔える', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.rOf(s).find((x) => x !== r && x.age >= 15 && x.job !== 'priest')!;
    Residents.die(g, o, '確かめのため');
    const c = g.corpses.find((x) => x.rid === o.id)!;
    Funeral.shoulder(g, c);
    expect(Work.buryBlocker(g, s)).toContain('弔う');
    r.skills = { ...r.skills, rite: 31 };
    expect(Work.startBury(g, s)).toBeNull();
    finish(g);
    expect(o.rest === 'buried' || o.rest === 'burned').toBe(true);
    expect(Skills.skill(r, 'rite')).toBeGreaterThan(31);
  });

  test('「弔う」60 で、祭壇のない地を清められる', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const site = g.world.sites.find((s) => s.kind === 'graveyard')!;
    breakAltar(g, site);
    const m = Miasma.miasma(g, site);
    expect(Work.cleanseBlocker(g, site)).toContain('弔う');
    r.skills = { ...r.skills, rite: 61 };
    expect(Work.startCleanse(g, site)).toBeNull();
    finish(g);
    expect(Miasma.miasma(g, site)).toBeLessThan(m);
  });

  test('「運ぶ」で運べる量と連れていける人数が増える', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    expect(Ex.carryMax(g)).toBe(10);
    r.skills = { ...r.skills, carry: 31 };
    expect(Ex.carryMax(g)).toBe(12);
    r.skills.carry = 61;
    expect(Ex.carryMax(g)).toBe(15);
  });

  test('儀式を受けて騎士になると、年を取らず、倒れても聖堂で目覚める。縛めを解けば、また年を取る', () => {
    const g = adult();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const n = g.npc(s.knightId);
    if (n) { n.gone = true; s.knightId = null; }
    const ch = g.chapel!;
    g.knight.x = ch.doorX; g.knight.y = ch.doorY + 10;
    expect(Work.startSwear(g, s)).toBeNull();
    finish(g);
    expect(r.sworn).toBe(true);
    expect(Hero.sworn(g)).toBe(true);
    expect(g.knight.maxHp).toBe(100);
    expect(g.rOf(s)).not.toContain(r);
    const age = r.age;
    Residents.ageUp(g);
    expect(r.age).toBe(age);
    expect(Work.startUnbind(g)).toBeNull();
    finish(g);
    expect(r.sworn).toBe(false);
    expect(g.rOf(s)).toContain(r);
    expect(Hero.marked(r, 'unbound')).toBe(1);
  });

  test('戦えば「戦う」が育ち、攻撃が強くなる', () => {
    const g = adult('watchman');
    const r = Hero.heroOf(g)!;
    r.skills = { ...r.skills, fight: 0 };
    const weak = Hero.attackMul(g);
    r.skills.fight = 80;
    expect(Hero.attackMul(g)).toBeGreaterThan(weak * 1.3);
    expect(Hero.weaponOf(g).kind).toBe('spear');
    expect(g.knight.maxHp).toBe(70);
  });
});
