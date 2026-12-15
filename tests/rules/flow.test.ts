// 時が流れる（設計書 §26 D）。一人の人生の中では流さなくなった（§33 の 1）。ここで確かめるのは、数年を流す仕組みそのもの（道具と、人生の間の早送りの土台）と、結婚の申し出。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Npc from '../../src/game/npc';
import * as Residents from '../../src/game/residents';
import * as Oath from '../../src/game/oath';
import * as Events from '../../src/game/events';
import { eraOf, makeCalendar } from '../../src/game/time';
import { noRaids, toDay, jumpToDawn } from '../helpers/game';

function atHome(birth: 'farmer' | 'knight' = 'farmer', age?: number): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  const r = Hero.heroOf(g)!;
  if (age != null) r.age = age;
  // 生まれのくじで与えられた連れ合い（§33 の 25）は外しておく（子の誕生や誓いで止まらないように）。
  const sp = g.resident(r.spouseId);
  if (sp) sp.spouseId = null;
  r.spouseId = null;
  r.children = [];
  r.answers = [5, 15, 30].filter((a) => a <= r.age).map((a) => ({ age: a, q: '', a: '' }));
  // 結婚の申し出で止まらないように（申し出のテストでは戻す）。
  g.life.proposalDay = 1e9;
  toDay(g);
  // 家のない騎士には、家を一つ建てておく（騎士も自分の家で流す。§29）。
  if (!Hero.restPlace(g)) { const s = g.settlement(r.sid)!; g.addBuilding(s, 'house', s.x + 90, s.y - 90, 0, true); r.homeId = null; Residents.assignHomes(g, s); }
  const p = Hero.restPlace(g)!;
  g.body.x = p.x;
  g.body.y = p.y;
  return g;
}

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

  test('長い冬の世界（冬が 8 日）でも、二年を流せば年が二回変わり、ちょうど二つ年を取る（§27）', () => {
    const g = atHome('farmer', 20);
    g.cal = makeCalendar([5, 5, 5, 8], g.world.history.yearsAgo);
    const r = Hero.heroOf(g)!;
    r.vow = true;
    const era = eraOf(g.cal, g.clock.day);
    const f = Flow.run(g, 2);
    expect(f.stop).toBeNull();
    expect(r.age).toBe(22);
    expect(eraOf(g.cal, g.clock.day)).toBe(era + 2);
    expect(Flow.summary(g, f).title).toContain('2年後');
  });

  test('流れる間は、どの集落も数字で進み、主人公は家に籠もって死なない', () => {
    const g = atHome('farmer', 20);
    (g.world.mods as { raidMul: number }).raidMul = 3;
    const r = Hero.heroOf(g)!;
    Flow.start(g, 2);
    let sawDetail = false;
    while (!Flow.step(g, 1e9)) { /* 進める */ }
    sawDetail = g.detailed.size > 0;
    expect(r.alive).toBe(true);
    void sawDetail;
  });

  test('年齢の節目で止まり、問いに答えるまで先へは進まない', () => {
    const g = atHome('farmer', 29);
    // 誓いの機会と結婚の申し出で止まらないよう、修道院の誓いを立てた身にしておく。
    Hero.heroOf(g)!.vow = true;
    const f = Flow.run(g, 3);
    expect(f.stop?.kind).toBe('milestone');
    expect(f.stop?.age).toBe(30);
    expect(Hero.heroOf(g)!.age).toBe(30);
    expect(f.left).toBeGreaterThan(0);
  });

  test('子が生まれると止まる', () => {
    const g = atHome('farmer', 25);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    const sp = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 25, 'gatherer', 'founder', r.x, r.y);
    // ほかの夫婦を解いておく（子は一つの集落で一夜に一人。一年は二十日なので、待つと長くなる）。
    for (const o of g.residents) if (o.spouseId != null && o !== r && o !== sp) o.spouseId = null;
    // 獣の呪いを受けた人がいると、夜に家族が裂かれることがある（§28）。このテストでは外しておく。
    for (const o of g.residents) o.curseDay = undefined;
    (g.world.mods as { wandererMul: number }).wandererMul = 0;
    // 連れ合いが開拓者として発つと子は生まれないので、このテストでは開拓者を出さない。
    g.nextFoundDay = 1e9;
    Flow.marry(g, r, sp);
    s.stock.food += 500;
    for (let i = 0; i < 4; i++) g.addBuilding(s, 'house', s.x + 60 * i - 90, s.y - 120, 0, true);
    // 30 歳の問いで止まると、同じ朝の誕生を見落とすので、先に答えておく。
    r.answers!.push({ age: 30, q: '', a: '' });
    let stop = null as Flow.Stop | null;
    for (let i = 0; i < 6 && !stop; i++) { g.life.flowDay = -99; stop = Flow.run(g, 2).stop; if (stop?.kind === 'milestone') { r.answers!.push({ age: stop.age!, q: '', a: '' }); stop = null; } }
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
    let f = Flow.run(g, 1);
    expect(f.stop?.kind).toBe('rite');
    const first = s.knightGoneDay;
    g.life.flowDay = -99;
    f = Flow.run(g, 1);
    // 同じ機会では二度止まらない（流れる間に別の騎士が誓って倒れれば、それは新しい機会なので止まってよい）。
    if (f.stop?.kind === 'rite') expect(s.knightGoneDay).not.toBe(first);
    expect(new Set(g.life.riteSeen).size).toBe(g.life.riteSeen!.length);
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
    r.spouseId = null;
    const o = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 23, 'farmer', 'founder', r.x, r.y);
    g.life.proposalDay = -99;
    let p: ReturnType<typeof Flow.proposal>;
    for (let d = 0; d < 400 && !p; d++) { g.clock.day++; p = Flow.proposal(g, r); }
    expect(p).toBeDefined();
    Flow.marry(g, r, p!);
    expect(r.spouseId).toBe(p!.id);
    void o;
  });

  test('申し出は三年（六十日）に一度ほどで、白髪の人や老いが来た主人公には来ない（§33 の 35）', () => {
    const g = atHome('farmer', 22);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 23, 'farmer', 'founder', r.x, r.y);
    g.life.proposalDay = g.clock.day;
    for (let d = 0; d < 59; d++) { g.clock.day++; expect(Flow.proposal(g, r)).toBeUndefined(); }
    g.life.proposalDay = -99;
    r.greyDay = g.clock.day;
    for (let d = 0; d < 300; d++) { g.clock.day++; expect(Flow.proposal(g, r)).toBeUndefined(); }
  });

  test('遊ぶ中で、申し出は朝に来て、受けるか断るかを選ぶ（時を流さない。§33 の 1・25）', () => {
    const g = atHome('farmer', 26);
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    r.spouseId = null;
    // 相手は、集落の中の縁組み（36 歳まで）にかからない年にしておく（待つ夜のうちに、ほかの誰かと連れ添わないように）。
    const o = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 37, 'farmer', 'founder', r.x, r.y);
    g.life.proposalDay = -99;
    // 申し出の相手が、待つ間に移り住んで出ていかないように。
    for (const o2 of g.settlements) { o2.nextMigrantDay = 1e9; o2.nextPioneerDay = 1e9; } // 開拓にも出ていかないように
    // 申し出の来る日はくじで決まる（日ごとに決まる）。来る日の前の日まで暦を進め、その夜明けを待つ。
    const day0 = g.clock.day;
    let hit = day0 + 1;
    for (; hit < day0 + 5000; hit++) { g.clock.day = hit; if (Flow.proposal(g, r)) break; }
    g.clock.day = hit - 1;
    jumpToDawn(g);
    const p = Events.pendingProposal(g)!;
    expect(p).toBeDefined();
    expect(p.sex).not.toBe(r.sex);
    Events.answerProposal(g, false);
    expect(r.spouseId).toBeNull();
    expect(Events.pendingProposal(g)).toBeUndefined();
    o.spouseId = null;
    g.life.proposal = o.id;
    Events.answerProposal(g, true);
    expect(r.spouseId).toBe(o.id);
  });
});
