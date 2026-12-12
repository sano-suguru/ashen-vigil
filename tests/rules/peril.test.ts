// 非常時の声（設計書 §19・§36）：警鐘・柵の内の敵・そばの敵の間は、住民は普段の言葉を話さず、短い叫びだけを言う。
// 毎日の小さな出来事と手引きの一言は、収まるまで待つ。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Watch from '../../src/game/watch';
import * as Residents from '../../src/game/residents';
import * as Events from '../../src/game/events';
import * as Tips from '../../src/game/tips';
import * as Hero from '../../src/game/hero';
import { perilLines } from '../../src/game/lines';
import { ringR } from '../../src/game/ring';
import { dayLen } from '../../src/game/time';
import { addAdults, noRaids, toDay } from '../helpers/game';

/** 昼の、主人公の村。敵は一人もいない。 */
function quietDay(): { g: Game; s: Settlement } {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  g.undead.length = 0;
  const s = g.settlement(Hero.heroOf(g)!.sid)!;
  addAdults(g, s, 4);
  return { g, s };
}

function ring(g: Game, s: Settlement): void {
  g.watchAlarm.set(s.id, { x: s.x, y: s.y, quiet: 0 });
}

/** その人が非常時に言いうる言葉のすべて。 */
function perilOf(r: Resident): Set<string> {
  return new Set([...perilLines(r.job, r.age, false, false), ...perilLines(r.job, r.age, true, false), ...perilLines(r.job, r.age, true, true)]);
}

describe('非常時か', () => {
  test('敵のいない昼は非常時でない。警鐘が鳴れば非常時', () => {
    const { g, s } = quietDay();
    expect(Watch.inPeril(g, s, s.x, s.y)).toBe(false);
    ring(g, s);
    expect(Watch.inPeril(g, s, s.x, s.y)).toBe('foe');
  });

  test('柵の内に死者がいれば、離れた所でも非常時。鴉は話し手のそばにいる時だけ', () => {
    const { g, s } = quietDay();
    const R = ringR(s);
    const crow = g.spawnUndead('crow', s.x + R * 0.6, s.y, -1);
    crow.fly = 0;
    expect(Watch.inPeril(g, s, s.x - R * 0.6, s.y)).toBe(false);
    expect(Watch.inPeril(g, s, crow.x + 20, crow.y)).toBe('crow');
    g.spawnUndead('zombie', s.x + R * 0.6, s.y, -1);
    expect(Watch.inPeril(g, s, s.x - R * 0.6, s.y)).toBe('foe');
  });

  test('そばにいるのが鴉だけなら、逃げていなくても鴉のことを叫ぶ', () => {
    const { g, s } = quietDay();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.id !== g.heroRid)!;
    r.task = null;
    const crow = g.spawnUndead('crow', r.x + 30, r.y, -1);
    crow.fly = 0;
    const ok = new Set(perilLines(r.job, r.age, false, true));
    for (let i = 0; i < 8; i++) expect(ok.has(Residents.lineFor(g, r))).toBe(true);
  });
});

describe('非常時の吹き出し', () => {
  test('警鐘の間のつぶやきは、その人の非常時の言葉だけ', () => {
    const { g, s } = quietDay();
    ring(g, s);
    const people = g.rOf(s).filter((r) => r.alive && r.id !== g.heroRid);
    expect(people.length).toBeGreaterThan(0);
    for (const r of people) {
      const ok = perilOf(r);
      for (let i = 0; i < 12; i++) expect(ok.has(Residents.lineFor(g, r))).toBe(true);
    }
  });

  test('警鐘がやめば、普段の言葉に戻る', () => {
    const { g, s } = quietDay();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.id !== g.heroRid)!;
    r.task = null;
    const ok = perilOf(r);
    const said = Array.from({ length: 12 }, () => Residents.lineFor(g, r));
    expect(said.some((l) => !ok.has(l))).toBe(true);
  });

  test('非常時は、毎日の小さな出来事が起きない（収まれば起きうる）', () => {
    const { g, s } = quietDay();
    g.body.x = s.x; g.body.y = s.y;
    // 小さな出来事が起きる昼の半ばにする。
    g.clock.t = dayLen(g.cal, g.clock.day) * 0.5;
    const hero = Hero.heroOf(g)!;
    const key = `m${g.clock.day}`;
    ring(g, s);
    Events.daily(g);
    expect(hero.deedsOf?.[key]).toBeUndefined();
    g.watchAlarm.delete(s.id);
    Events.daily(g);
    expect(hero.deedsOf?.[key]).toBe(1);
  });

  test('非常時は手引きを話し始めず、話の途中でもやめる', () => {
    const { g, s } = quietDay();
    g.body.x = s.x; g.body.y = s.y;
    const speaker = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight')!;
    speaker.x = s.x + 30; speaker.y = s.y; speaker.inside = null;
    g.tipsSeen = [];
    ring(g, s);
    g.tipsPending = ['work'];
    g.tipRestT = 0; g.tipCheckT = 0;
    Tips.update(g, 0.6);
    expect(g.tipSpeaking).toBeNull();
    expect(g.tipsSeen).not.toContain('work');
    // 収まれば話し始め、また鳴れば途中でやめる（ほかの住民のつぶやきと重ならないよう、つぶやきは止めておく）。
    g.watchAlarm.delete(s.id);
    for (const o of g.residents) o.sayT = 0;
    g.tipRestT = 0; g.tipCheckT = 0;
    Tips.update(g, 0.6);
    expect(g.tipSpeaking).not.toBeNull();
    const who = g.resident(g.tipSpeaking!.rid)!;
    ring(g, s);
    Tips.update(g, 0.1);
    expect(g.tipSpeaking).toBeNull();
    expect(who.sayText).toBeNull();
    // やめた手引きは、収まってから初めから話し直す（できごとには二度残さない）。
    expect(g.tipsPending).toContain('work');
    expect(g.tipsSeen).not.toContain('work');
    const told = () => g.log.filter((e) => e.text.includes('手が空いているなら')).length;
    const logs = told();
    g.watchAlarm.delete(s.id);
    g.tipRestT = 0; g.tipCheckT = 0;
    Tips.update(g, 0.6);
    expect(g.tipSpeaking?.id).toBe('work');
    expect(g.tipSpeaking?.i).toBe(0);
    expect(told()).toBe(logs);
  });
});
