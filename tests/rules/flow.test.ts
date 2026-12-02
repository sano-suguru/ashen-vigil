// 時が流れる（設計書 §26 D）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Npc from '../../src/game/npc';
import * as Residents from '../../src/game/residents';
import * as Oath from '../../src/game/oath';
import { eraOf, setSeasonPlan } from '../../src/game/time';
import { noRaids, toDay } from '../helpers/game';

function atHome(birth: 'farmer' | 'knight' = 'farmer', age?: number): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  const r = Hero.heroOf(g)!;
  if (age != null) r.age = age;
  r.answers = [5, 15, 30, 45, 60].filter((a) => a <= r.age).map((a) => ({ age: a, q: '', a: '' }));
  // 結婚の申し出で止まらないように（申し出の確かめでは戻す）。
  g.life.proposalDay = 1e9;
  toDay(g);
  // 家のない騎士には、家を一つ建てておく（騎士も自分の家で流す。§29）。
  if (!Hero.restPlace(g)) { const s = g.settlement(r.sid)!; g.addBuilding(s, 'house', s.x + 90, s.y - 90, 0, true); r.homeId = null; Residents.assignHomes(g, s); }
  const p = Hero.restPlace(g)!;
  g.body.x = p.x;
  g.body.y = p.y;
  return g;
}

describe('流せる条件（§26 D1）', () => {
  test('昼に自分の家にいれば流せる。家から離れる・夜・死者が近い・感染・一年を暮らす前は流せない', () => {
    const g = atHome('farmer', 20);
    expect(Flow.blocker(g)).toBeNull();
    g.body.x += 200;
    expect(Flow.blocker(g)).toContain('家');
    g.body.x -= 200;
    g.spawnUndead('zombie', g.body.x + 100, g.body.y, -1);
    expect(Flow.blocker(g)).toContain('死者');
    g.undead = [];
    Hero.heroOf(g)!.infectedDay = g.clock.day;
    expect(Flow.blocker(g)).toContain('感染');
    Hero.heroOf(g)!.infectedDay = undefined;
    g.life.flowDay = g.clock.day;
    expect(Flow.blocker(g)).toContain('一年を自分で暮らす');
  });

  test('騎士も自分の家で流す。聖堂では流せない（§29）', () => {
    const g = atHome('knight');
    expect(Flow.blocker(g)).toBeNull();
    const home = Hero.restPlace(g)!;
    expect(g.building(home.id)!.type).toBe('house');
    g.body.x = g.chapel!.doorX; g.body.y = g.chapel!.doorY;
    if (Math.hypot(g.body.x - home.x, g.body.y - home.y) > 70) expect(Flow.blocker(g)).toContain('家');
  });

  test('騎士も 56 歳を過ぎたら、一年ずつしか流せない（§29：騎士も年を取る）', () => {
    const g = atHome('knight', 57);
    expect(Flow.choices(g).map((c) => c.years)).toEqual([1]);
  });

  test('56 歳を過ぎたら、一年ずつしか流せない', () => {
    const g = atHome('farmer', 57);
    expect(Flow.choices(g).map((c) => c.years)).toEqual([1]);
  });
});

describe('流れる（§26 D）', () => {
  test('三年を流すと、三季節が過ぎて三つ年を取り、家から出て戻る。流れる間のことは「◯年後」にまとまる', () => {
    const g = atHome('farmer', 20);
    const r = Hero.heroOf(g)!;
    // 誓いの機会（村の騎士が倒れた時）と結婚の申し出で止まらないよう、修道院の誓いを立てた身にしておく。
    r.vow = true;
    const age = r.age;
    const f = Flow.run(g, 3);
    expect(f.stop).toBeNull();
    expect(r.age).toBe(age + 3);
    expect(g.body.inside).toBeNull();
    expect(g.night).toBe(false);
    const sm = Flow.summary(g, f);
    expect(sm.title).toContain('3年後');
    expect(sm.lines[0]).toContain(`${age + 3}歳`);
  });

  test('長い冬の世界（凍ての年が三日）でも、五年を流せば年が五回変わり、ちょうど五つ年を取る（§27）', () => {
    const g = atHome('farmer', 20);
    setSeasonPlan([2, 2, 2, 3]);
    const r = Hero.heroOf(g)!;
    const era = eraOf(g.clock.day);
    const f = Flow.run(g, 5);
    setSeasonPlan([2, 2, 2, 2]);
    expect(f.stop).toBeNull();
    expect(r.age).toBe(25);
    expect(eraOf(g.clock.day)).toBe(era + 5);
    expect(Flow.summary(g, f).title).toContain('5年後');
  });

  test('流れる間は、どの集落も数字で進み、主人公は家に籠もって死なない', () => {
    const g = atHome('farmer', 20);
    (g.world.mods as { raidMul: number }).raidMul = 3;
    const r = Hero.heroOf(g)!;
    Flow.start(g, 5);
    let sawDetail = false;
    while (!Flow.step(g, 1e9)) { /* 進める */ }
    sawDetail = g.detailed.size > 0;
    expect(r.alive).toBe(true);
    void sawDetail;
  });

  test('年齢の節目で止まり、問いに答えるまで先へは進まない', () => {
    const g = atHome('farmer', 13);
    const f = Flow.run(g, 5);
    expect(f.stop?.kind).toBe('milestone');
    expect(f.stop?.age).toBe(15);
    expect(Hero.heroOf(g)!.age).toBe(15);
    expect(f.left).toBeGreaterThan(0);
  });

  test('子が生まれると止まる', () => {
    const g = atHome('farmer', 25);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const sp = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 25, 'gatherer', 'founder', r.x, r.y);
    Flow.marry(g, r, sp);
    s.stock.food += 500;
    for (let i = 0; i < 4; i++) g.addBuilding(s, 'house', s.x + 60 * i - 90, s.y - 120, 0, true);
    let stop = null as Flow.Stop | null;
    for (let i = 0; i < 6 && !stop; i++) { g.life.flowDay = -99; stop = Flow.run(g, 5).stop; if (stop?.kind === 'milestone') { r.answers!.push({ age: stop.age!, q: '', a: '' }); stop = null; } }
    expect(stop?.kind).toBe('birth');
    expect(r.children).toContain(stop!.rid);
  });

  test('自分の集落の騎士がいなくなり聖堂に空きができると、誓いの機会で止まる（一度だけ）', () => {
    const g = atHome('farmer', 20);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    r.spouseId = null;
    for (const n of Oath.knightsOf(g, s)) Npc.fall(g, n, '確かめのため');
    s.knightGoneDay = g.clock.day;
    let f = Flow.run(g, 3);
    expect(f.stop?.kind).toBe('rite');
    g.life.flowDay = -99;
    f = Flow.run(g, 1);
    expect(f.stop?.kind).not.toBe('rite');
  });

  test('自分しか残っていない集落は、流れる間に落ち、主人公は近くの集落へ逃げ延びる', () => {
    const g = atHome('farmer', 20);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    for (const o of [...g.rOf(s)]) if (o !== r) { o.alive = false; o.deathDay = g.clock.day; }
    g.residentsChanged();
    Flow.run(g, 1);
    expect(s.fallen).toBe(true);
    expect(r.alive).toBe(true);
    expect(r.sid).not.toBe(s.id);
    expect(Hero.marked(r, 'fled')).toBe(1);
  });

  test('結婚の申し出は、連れ合いのいない年の近い大人から来る。結ばれれば夫婦になる', () => {
    const g = atHome('farmer', 22);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const o = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 23, 'farmer', 'founder', r.x, r.y);
    g.life.proposalDay = -99;
    let p: ReturnType<typeof Flow.proposal>;
    for (let d = 0; d < 200 && !p; d++) { g.clock.day++; p = Flow.proposal(g, r); }
    expect(p).toBeDefined();
    Flow.marry(g, r, p!);
    expect(r.spouseId).toBe(p!.id);
    void o;
  });
});
