// 傷の手当て（設計書 §40）：祈りをやめて診る・夜の聖堂の手当て（一人一晩に一度・夜番は持ち場へ戻る・聖堂の前の騎士）・
// 主人公も夜に診てもらえる・手当ての間は相手が立ち止まる・追うのは 20 秒まで・包帯。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Undead from '../../src/game/undead';
import type { Resident, Settlement } from '../../src/game/types';
import { chapelOf } from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Funeral from '../../src/game/funeral';
import { herbalistCure, priestHeal } from '../../src/game/body';
import { RING_R } from '../../src/game/constants';
import { addAdults, fencedOf, jumpToDusk, knightOf, newGame, noRaids, run, teleport, toDay, walk, fieldSpot, standSpot, clearFallen } from '../helpers/game';

/** 主人公のそばの柵の村（大人を足し、夜の襲撃は止める）。 */
function village(g: Game): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y + 60);
  run(g, 1);
  return s;
}

const priestOf = (g: Game, s: Settlement) => g.rOf(s).find((r) => r.job === 'priest' && r.age >= 15)!;

describe('司祭の手当て（§40）', () => {
  test('祈っている司祭も、傷ついた人がいれば祈りをやめて診に行く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const ch = chapelOf(g, s)!;
    p.task = { kind: 'pray', phase: 0, t: 0, targetId: ch.id, x: ch.doorX, y: ch.doorY + 8 };
    run(g, 6, { until: () => p.task?.kind === 'pray' && p.task.t > 0.5 });
    const o = g.rOf(s).find((r) => r !== p && r.age >= 15 && r.job !== 'knight' && r.job !== 'priest' && r.inside == null)!;
    o.hp = 30;
    expect(run(g, 4, { until: () => p.task?.kind === 'heal' })).toBe(true);
  });

  test('手当ての間、相手は立ち止まって司祭の方を向き、終わると包帯を巻く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const o = g.rOf(s).find((r) => r !== p && r.age >= 15 && r.job !== 'knight' && r.job !== 'priest' && r.inside == null)!;
    o.hp = 30;
    p.task = { kind: 'heal', phase: 0, t: 0, targetId: o.id, x: o.x, y: o.y };
    expect(run(g, 30, { until: () => Residents.heldBy(g, o) != null })).toBe(true);
    const x = o.x, y = o.y;
    run(g, 1);
    expect(Math.hypot(o.x - x, o.y - y)).toBeLessThan(0.5);
    run(g, 4, { until: () => o.hp > 60 });
    expect(o.hp).toBeGreaterThan(60);
    expect(g.bandaged.get(o.id)).toBe(g.clock.day);
  });

  test('相手との間が 20 秒縮まらなければ手当てをやめ、しばらくはその相手を選び直さない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const o = g.rOf(s).find((r) => r !== p && r.age >= 15 && r.job !== 'knight' && r.job !== 'priest')!;
    o.hp = 30;
    p.task = { kind: 'heal', phase: 0, t: 0, targetId: o.id, x: o.x, y: o.y };
    const task = p.task;
    // 相手を司祭から遠ざけ続ける。
    run(g, 22, { each: () => { o.x = p.x + 300; o.y = p.y; } });
    expect(p.task).not.toBe(task);
    // 諦めた直後は、相手がそばへ戻ってきても、その相手を診に行かない。
    o.x = s.x + 10; o.y = s.y + 10; o.task = null;
    const ch = chapelOf(g, s)!;
    p.x = ch.doorX; p.y = ch.doorY + 8; p.pathFor = '';
    p.task = { kind: 'pray', phase: 0, t: 0, targetId: ch.id, x: ch.doorX, y: ch.doorY + 8 };
    let again = false;
    run(g, 5, { each: () => { o.x = s.x + 10; o.y = s.y + 10; if (p.task?.kind === 'heal' && p.task.targetId === o.id) again = true; } });
    expect(again).toBe(false);
  });

  test('感染した騎士の主人公を、昼の司祭は診に行こうとして足踏みしない（主人公は話しかけて診てもらう）', () => {
    const g = newGame();
    clearFallen(g);
    noRaids(g);
    const s = g.home;
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const p = priestOf(g, s);
    const hr = Hero.heroOf(g)!;
    expect(hr.job).toBe('knight');
    for (const o of g.rOf(s)) if (o !== hr) { o.infectedDay = undefined; o.hp = 100; }
    hr.infectedDay = g.clock.day;
    p.task = null;
    // 仕事を選んではその場で捨てるのを繰り返すと、仕事のない「歩く姿」のまま一歩も動かない。
    let stuck = 0;
    run(g, 3, { each: () => { if (p.inside == null && p.task == null && p.state === 'walk') stuck++; } });
    expect(stuck).toBe(0);
  });

  test('感染した騎士の主人公を、昼の薬師も診に行こうとして足踏みしない', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const hr = Hero.heroOf(g)!;
    const h = g.rOf(s).find((o) => o !== hr && o.age >= 15 && o.job !== 'priest' && o.job !== 'knight' && o.inside == null)!;
    h.job = 'herbalist';
    s.stock.herb = 5;
    for (const o of g.rOf(s)) if (o !== hr) { o.infectedDay = undefined; o.hp = 100; }
    hr.infectedDay = g.clock.day;
    h.task = null;
    // 仕事を終えたフレームに一度だけ仕事なしになるのは、ふつうの移り変わり。続けて止まるかを数える。
    let run_ = 0, most = 0;
    run(g, 3, { each: () => { run_ = h.inside == null && h.task == null && h.state === 'walk' ? run_ + 1 : 0; most = Math.max(most, run_); } });
    expect(most).toBeLessThan(3);
  });

  test('感染した主人公は、騎士でなくても、昼の司祭・薬師は追わない（話しかけて診てもらう）', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    noRaids(g);
    const s = g.home;
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const hr = Hero.heroOf(g)!;
    expect(hr.job).not.toBe('knight');
    const p = priestOf(g, s);
    const h = g.rOf(s).find((o) => o !== hr && o !== p && o.age >= 15 && o.job !== 'knight' && o.inside == null)!;
    h.job = 'herbalist';
    s.stock.herb = 5;
    for (const o of g.rOf(s)) if (o !== hr) { o.infectedDay = undefined; o.hp = 100; }
    hr.infectedDay = g.clock.day;
    p.task = null;
    h.task = null;
    let chased = false;
    run(g, 3, { each: () => { for (const o of [p, h]) if (o.task?.kind === 'heal' && o.task.targetId === hr.id) chased = true; } });
    expect(chased).toBe(false);
  });

  test('感染した騎士は、住民の記録が輪の外に残っていても、体が集落にいれば司祭が診に行く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const k = knightOf(g, s)!;
    const kr = g.resident(k.rid!)!;
    for (const o of g.rOf(s)) { o.infectedDay = undefined; o.hp = 100; }
    k.assault = undefined;
    k.x = s.x + 20; k.y = s.y + 20;
    kr.x = s.x + 2000; kr.y = s.y;
    kr.infectedDay = g.clock.day;
    p.task = null;
    expect(run(g, 3, { each: () => { k.x = s.x + 20; k.y = s.y + 20; }, until: () => p.task?.kind === 'heal' && p.task.targetId === kr.id })).toBe(true);
  });

  test('感染した騎士は、住民の記録が輪の外に残っていても、体が集落にいれば薬師が診に行く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const k = knightOf(g, s)!;
    const kr = g.resident(k.rid!)!;
    const h = g.rOf(s).find((o) => o.age >= 15 && o.job !== 'priest' && o.job !== 'knight' && o.inside == null)!;
    h.job = 'herbalist';
    s.stock.herb = 5;
    for (const o of g.rOf(s)) { o.infectedDay = undefined; o.hp = 100; }
    k.assault = undefined;
    k.x = s.x + 20; k.y = s.y + 20;
    kr.x = s.x + 2000; kr.y = s.y;
    kr.infectedDay = g.clock.day;
    h.task = null;
    expect(run(g, 3, { each: () => { k.x = s.x + 20; k.y = s.y + 20; }, until: () => h.task?.kind === 'heal' && h.task.targetId === kr.id })).toBe(true);
  });

  test('手当てに向かう相手が柵の輪の外へ離れたら、司祭は柵の外まで追わず、戻らなければ諦める（騎士でも同じ）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const k = knightOf(g, s)!;
    const kr = g.resident(k.rid!)!;
    for (const o of g.rOf(s)) { o.infectedDay = undefined; o.hp = 100; }
    k.assault = undefined;
    k.hp = k.maxHp * 0.3;
    k.x = s.x + 20; k.y = s.y + 20;
    p.task = { kind: 'heal', phase: 0, t: 0, targetId: kr.id, x: k.x, y: k.y };
    const task = p.task;
    let far = 0;
    run(g, 22, { each: () => { k.x = s.x + 1200; k.y = s.y; far = Math.max(far, Math.hypot(p.x - s.x, p.y - s.y)); } });
    expect(p.task).not.toBe(task);
    expect(far).toBeLessThan(RING_R + 40);
  });

  test('手当ての最中に相手が柵の輪の外へ離れたら、手当ての姿のまま立ち止まらない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const k = knightOf(g, s)!;
    const kr = g.resident(k.rid!)!;
    for (const o of g.rOf(s)) { o.infectedDay = undefined; o.hp = 100; }
    k.assault = undefined;
    k.x = s.x + 20; k.y = s.y + 20;
    p.task = { kind: 'heal', phase: 0, t: 0, targetId: kr.id, x: k.x, y: k.y };
    expect(run(g, 20, { each: () => { k.hp = k.maxHp * 0.3; k.x = s.x + 20; k.y = s.y + 20; }, until: () => p.task?.kind === 'heal' && p.task.phase === 1 && p.task.t > 0.5 })).toBe(true);
    run(g, 1, { each: () => { k.x = s.x + 1200; k.y = s.y; } });
    // 手当ての姿（phase 1）のままでなく、追う形に戻っている。
    expect(p.task?.kind === 'heal' && p.task.phase === 1).toBe(false);
  });

  test('感染した人を追って諦めた司祭は、しばらくその人を選び直さない（§40）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const o = g.rOf(s).find((r) => r !== p && r.age >= 15 && r.job !== 'knight' && r.job !== 'priest')!;
    for (const x of g.rOf(s)) { x.infectedDay = undefined; x.hp = 100; }
    o.infectedDay = g.clock.day;
    p.task = { kind: 'heal', phase: 0, t: 0, targetId: o.id, x: o.x, y: o.y };
    const task = p.task;
    run(g, 22, { each: () => { o.x = p.x + 300; o.y = p.y; } });
    expect(p.task).not.toBe(task);
    o.x = s.x + 10; o.y = s.y + 10; o.task = null;
    p.task = null;
    let again = false;
    run(g, 5, { each: () => { o.x = s.x + 10; o.y = s.y + 10; if (p.task?.kind === 'heal' && p.task.targetId === o.id) again = true; } });
    expect(again).toBe(false);
  });

  test('傷ついた騎士は、住民の記録が建物の中に残っていても、体が外にいれば司祭が診に行く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const p = priestOf(g, s);
    const k = knightOf(g, s)!;
    const kr = g.resident(k.rid!)!;
    for (const o of g.rOf(s)) { o.infectedDay = undefined; o.hp = 100; }
    k.hp = k.maxHp * 0.3;
    k.assault = undefined;
    k.x = s.x + 20; k.y = s.y + 20;
    Residents.enter(g, kr, chapelOf(g, s)!);
    p.task = null;
    expect(run(g, 3, { each: () => { k.x = s.x + 20; k.y = s.y + 20; }, until: () => p.task?.kind === 'heal' && p.task.targetId === kr.id })).toBe(true);
  });
});

describe('夜の手当て（§40）', () => {
  test('司祭は夜を聖堂で明かす', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const p = priestOf(g, s);
    const ch = chapelOf(g, s)!;
    expect(run(g, 60, { until: () => p.inside === ch.id })).toBe(true);
  });

  test('聖堂へ退いた夜番を一晩に一度診る。診てもらった夜番は持ち場へ戻り、二度目の深手では朝まで休む', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    run(g, 60, { until: () => p.inside === ch.id });
    const w = g.rOf(s).find((r) => r.age >= 15 && r.job !== 'priest' && r.job !== 'knight' && r.job !== 'watchman' && r.infectedDay == null)!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [w.id] });
    w.hp = 40;
    expect(run(g, 60, { until: () => w.inside === ch.id })).toBe(true);
    expect(run(g, 10, { until: () => w.hp >= 60 })).toBe(true);
    expect(run(g, 5, { until: () => w.inside == null })).toBe(true);
    // 二度目の深手：もう診ない。聖堂で休む。
    w.hp = 40;
    run(g, 40, { until: () => w.inside === ch.id });
    const hp = w.hp;
    run(g, 15);
    expect(w.inside).toBe(ch.id);
    expect(w.hp).toBeLessThan(hp + 5);
  });

  test('聖堂の前に退いた騎士は、司祭が戸口から出て診て、聖堂へ戻る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    run(g, 60, { until: () => p.inside === ch.id });
    const n = knightOf(g, s)!;
    n.hp = 15;
    expect(run(g, 60, { until: () => n.hp > 30 })).toBe(true);
    expect(run(g, 40, { until: () => p.inside === ch.id })).toBe(true);
  });

  test('夜に診に出た騎士が柵の輪の外へ離れたら、司祭は外で待たずに聖堂へ戻る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    run(g, 60, { until: () => p.inside === ch.id });
    const n = knightOf(g, s)!;
    n.assault = undefined;
    n.hp = 15; n.x = ch.doorX + 10; n.y = ch.doorY + 12;
    expect(run(g, 2, { each: () => { n.hp = 15; }, until: () => p.task?.kind === 'heal' })).toBe(true);
    expect(run(g, 8, { each: () => { n.hp = 15; n.x = s.x + 1200; n.y = s.y; }, until: () => p.inside === ch.id })).toBe(true);
  });

  test('診に行けない騎士（祭壇へ挑みに出ている）へは、夜の司祭は出ては戻るを繰り返さない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    run(g, 60, { until: () => p.inside === ch.id });
    const n = knightOf(g, s)!;
    const low = () => { n.hp = 15; n.x = ch.doorX + 10; n.y = ch.doorY + 12; n.assault = 0; };
    let outs = 0, was = p.inside;
    run(g, 20, { each: () => { low(); if (was === ch.id && p.inside !== ch.id) outs++; was = p.inside; } });
    expect(outs).toBe(0);
  });

  test('診に出た騎士のそばへ敵が寄って諦めても、その夜のうちに診直す。敵がそばにいる間は出ていかない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    expect(run(g, 60, { until: () => p.inside === ch.id })).toBe(true);
    const n = knightOf(g, s)!;
    n.hp = 15;
    const low = () => { n.hp = Math.min(n.hp, 15); };
    // 深手の騎士が聖堂の前に退き、司祭が診に出る。
    expect(run(g, 60, { each: low, until: () => p.task?.kind === 'heal' })).toBe(true);
    const day = g.clock.day;
    expect(g.nightTended.get(n.rid!)).toBe(day);
    // 騎士のそばへ屍者が寄り、手当てを始められないまま諦める（動かず倒れない屍者にする）。
    const u = Undead.spawn(g, 'zombie', n.x + 20, n.y, -1);
    const pin = () => { low(); u.x = n.x + 20; u.y = n.y; u.hp = u.maxHp; u.deadT = 0; u.attackT = 0; };
    expect(run(g, 40, { each: pin, until: () => p.task?.kind !== 'heal' })).toBe(true);
    expect(n.hp).toBeLessThan(20);
    // 屍者がそばにいる間は、もう出ていかない（印は外れている）。
    let out = false;
    run(g, 70, { each: () => { pin(); out ||= p.task?.kind === 'heal'; } });
    expect(out).toBe(false);
    expect(g.nightTended.get(n.rid!)).not.toBe(day);
    // 屍者がいなくなれば、同じ夜のうちに診る。
    u.x += 2000;
    u.deadT = 1;
    expect(run(g, 40, { until: () => n.hp > 30 })).toBe(true);
    expect(g.clock.day).toBe(day);
    expect(g.nightTended.get(n.rid!)).toBe(day);
  });

  test('主人公も、夜に聖堂で診てもらえる（一日に一度）', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    noRaids(g);
    const r = Hero.heroOf(g) as Resident;
    const s = g.settlement(r.sid)!;
    jumpToDusk(g);
    g.body.hp = g.body.maxHp * 0.3;
    const before = g.body.hp;
    priestHeal(g, s);
    expect(g.body.hp).toBeGreaterThan(before);
    expect(g.bandaged.get(r.id)).toBe(g.clock.day);
  });
});

describe('聖堂に籠もった主人公（§40）', () => {
  /** 夜、司祭のいる聖堂に主人公が籠もる。 */
  function shelteredInChapel(): { g: Game; s: Settlement; ch: NonNullable<ReturnType<typeof chapelOf>> } {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const ch = chapelOf(g, s)!;
    const p = priestOf(g, s);
    expect(run(g, 60, { until: () => p.inside === ch.id })).toBe(true);
    Hero.shelter(g, ch.id);
    return { g, s, ch };
  }

  test('司祭が中で診ると、主人公の体が癒える（住民の記録だけ上げて、体に書き戻されて消えない）', () => {
    const { g } = shelteredInChapel();
    const r = Hero.heroOf(g)!;
    g.body.hp = g.body.maxHp * 0.3;
    const before = g.body.hp;
    expect(run(g, 10, { keepKnight: false, until: () => g.body.hp >= before + g.body.maxHp * 0.3 })).toBe(true);
    // 住民の記録は、次のフレームで体からコピーされる。
    run(g, 0.1, { keepKnight: false });
    expect(r.hp).toBeGreaterThan(55);
    expect(g.bandaged.get(r.id)).toBe(g.clock.day);
    // 同じ夜に話しかけても、傷はもう診ない（一日に一度）。
    const hp = g.body.hp;
    expect(priestHeal(g, g.settlement(r.sid))).toContain('今夜はもう');
    expect(g.body.hp).toBe(hp);
  });

  test('夜に傷を診てもらった後でも、話しかければ感染は治してもらえる', () => {
    const { g, s } = shelteredInChapel();
    const r = Hero.heroOf(g)!;
    g.body.hp = g.body.maxHp * 0.3;
    expect(run(g, 10, { keepKnight: false, until: () => g.bandaged.get(r.id) === g.clock.day })).toBe(true);
    Funeral.infect(g, r);
    s.stock.herb = 5;
    expect(priestHeal(g, s)).toContain('感染が引いていく');
    expect(r.infectedDay).toBeUndefined();
  });

  test('昼に司祭に診てもらった日は、夜の聖堂では診ない（一日に一度）。ほかの人の番を取らない', () => {
    const { g, s, ch } = shelteredInChapel();
    const r = Hero.heroOf(g)!;
    g.body.healedDay = g.clock.day;
    g.body.hp = g.body.maxHp * 0.3;
    // 主人公より傷の浅い住民も聖堂にいる。
    const o = g.rOf(s).find((x) => x.age >= 15 && x.job !== 'priest' && x.job !== 'knight' && x.id !== r.id && x.infectedDay == null)!;
    Residents.leave(g, o);
    o.inside = ch.id;
    ch.occupants.push(o.id);
    o.hp = 50;
    const before = g.body.hp;
    expect(run(g, 10, { keepKnight: false, until: () => o.hp >= 80 })).toBe(true);
    expect(g.body.hp).toBeLessThan(before + g.body.maxHp * 0.1);
  });
});

describe('話しかけて感染を治してもらう（§40）', () => {
  test('昼に司祭に傷を診てもらった日でも、話しかければ感染は治してもらえる（傷の手当てだけが一日に一度）', () => {
    const g = newGame();
    const s = g.home;
    const r = Hero.heroOf(g)!;
    g.body.hp = g.body.maxHp * 0.3;
    s.stock.herb = 5;
    priestHeal(g, s);
    expect(g.body.healedDay).toBe(g.clock.day);
    Funeral.infect(g, r);
    expect(priestHeal(g, s)).toContain('感染が引いていく');
    expect(r.infectedDay).toBeUndefined();
    // 傷はもう診ない。
    g.body.hp = g.body.maxHp * 0.3;
    const hp = g.body.hp;
    expect(priestHeal(g, s)).toContain('今日はもう');
    expect(g.body.hp).toBe(hp);
  });

  /** 集落の薬師（いなければ大人の一人を薬師にする）を、柵のそばに立たせる。 */
  function herbalist(g: Game, s: Settlement): Resident {
    const h = g.rOf(s).find((o) => o.job === 'herbalist' && o.age >= 15)
      ?? g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight' && o.job !== 'priest')!;
    h.job = 'herbalist';
    if (h.inside != null) Residents.leave(g, h);
    h.x = s.x; h.y = s.y + 20;
    return h;
  }

  test('薬師に話しかければ、薬草で主人公の感染を治してもらえる（司祭のいない集落でも）', () => {
    const g = newGame();
    const s = g.home;
    for (const p of g.rOf(s).filter((o) => o.job === 'priest')) p.job = 'farmer';
    const h = herbalist(g, s);
    const r = Hero.heroOf(g)!;
    Funeral.infect(g, r);
    s.stock.herb = 3;
    const msg = herbalistCure(g, s, h);
    expect(msg).toContain(h.name);
    expect(msg).toContain('感染');
    expect(r.infectedDay).toBeUndefined();
    // 薬師のいる集落では、薬草一つで二人を治せる（§26 G）。知らせも使った分を言う。
    expect(s.stock.herb).toBe(2.5);
    expect(msg).toContain('薬草 -0.5');
    expect(g.log.some((l) => l.text.includes('の感染を治した。（薬草 -0.5）'))).toBe(true);
  });

  test('薬草が足りなければ、薬師は治せない（祈りで遅らせることもしない）', () => {
    const g = newGame();
    const s = g.home;
    const h = herbalist(g, s);
    const r = Hero.heroOf(g)!;
    Funeral.infect(g, r);
    const day = r.infectedDay;
    s.stock.herb = 0;
    expect(herbalistCure(g, s, h)).toContain('薬草');
    expect(r.infectedDay).toBe(day);
  });

  test('柵から遠く離れた薬師（沼へ摘みに出ている）は、蓄えの薬草を使えないので治せない', () => {
    const g = newGame();
    const s = g.home;
    const h = herbalist(g, s);
    const r = Hero.heroOf(g)!;
    Funeral.infect(g, r);
    s.stock.herb = 3;
    h.x = s.x + RING_R + 400;
    herbalistCure(g, s, h);
    expect(r.infectedDay).not.toBeUndefined();
    expect(s.stock.herb).toBe(3);
  });

  test('昼に傷を診てもらった日でも、薬師は感染を治す', () => {
    const g = newGame();
    const s = g.home;
    const h = herbalist(g, s);
    const r = Hero.heroOf(g)!;
    g.body.healedDay = g.clock.day;
    Funeral.infect(g, r);
    s.stock.herb = 3;
    herbalistCure(g, s, h);
    expect(r.infectedDay).toBeUndefined();
  });
});

describe('深手の姿（§40）', () => {
  test('深手（体力 4 割未満）の主人公は、歩みが 0.85 倍に重い', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    // 東へ歩く道の上が乾いて開けた野（浅い水に入ると足が重くなり、比べられない）。
    const p = standSpot(g, s.x, s.y, 520, (x, y) => {
      for (let dx = 0; dx <= 160; dx += 4) if (!Residents.canStand(g, x + dx, y) || g.world.waterEdge(x + dx, y) < 12) return false;
      return true;
    }) ?? fieldSpot(g, s);
    const pace = (hp: number) => {
      g.body.x = p.x; g.body.y = p.y;
      run(g, 0.2, { keepKnight: false, each: () => { g.body.hp = hp; }, input: () => walk(g, 1, 0) });
      const x = g.body.x;
      run(g, 0.5, { keepKnight: false, each: () => { g.body.hp = hp; }, input: () => walk(g, 1, 0) });
      return g.body.x - x;
    };
    const full = pace(g.body.maxHp), deep = pace(g.body.maxHp * 0.3);
    expect(deep / full).toBeCloseTo(0.85, 1);
  });
});
