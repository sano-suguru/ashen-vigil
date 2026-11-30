// 暦（設計書 §27）：一年はひとつの季節。四つの年が巡り、紀年は「大崩れから◯年」。年の出来事の名前・集落の数え方。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { eraOf, eraText, eraYearName, yearName, calendarText, setSeasonPlan, seasonStart } from '../../src/game/time';
import { yearTitle, yearLabel, settlementAge, bornEra } from '../../src/game/calendar';
import { whenText, townYearName, townEra, loreRecords, kanjiNum } from '../../src/world/history';
import * as Npc from '../../src/game/npc';
import * as Places from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Birth from '../../src/game/birth';
import * as Review from '../../src/game/review';
import { newGame, reload, noRaids, addAdults, jumpToDawn, jumpToDusk, nearestRuin, breakAltar } from '../helpers/game';

describe('紀年と年の名前（§27）', () => {
  test('世界の一日目は「大崩れから（歴史の◯年前）年」の芽吹きの年。二日ごとに年が変わり、四つの年が巡る', () => {
    const g = newGame();
    const base = g.world.history.yearsAgo;
    expect(eraOf(1)).toBe(base);
    expect(calendarText(1)).toBe(`大崩れから${base}年・芽吹きの年`);
    expect([1, 3, 5, 7, 9].map(yearName)).toEqual(['芽吹きの年', '灼けの年', '実りの年', '凍ての年', '芽吹きの年']);
    expect([1, 2, 3, 9].map(eraOf)).toEqual([base, base, base + 1, base + 4]);
    expect(eraYearName(base + 6)).toBe('実りの年');
    expect(eraYearName(base - 1)).toBe('凍ての年');
  });

  test('疫病が始まった年は「大崩れの年」、それより前は「大崩れの◯年前」', () => {
    expect(eraText(14)).toBe('大崩れから14年');
    expect(eraText(0)).toBe('大崩れの年');
    expect(eraText(-5)).toBe('大崩れの5年前');
  });

  test('長い冬の世界では、凍ての年が三日続く', () => {
    const g = newGame();
    setSeasonPlan([2, 2, 2, 3]);
    const base = g.world.history.yearsAgo;
    expect([7, 8, 9].map(yearName)).toEqual(['凍ての年', '凍ての年', '凍ての年']);
    expect(yearName(10)).toBe('芽吹きの年');
    expect(eraOf(10)).toBe(base + 4);
    expect(seasonStart(10)).toBe(true);
    setSeasonPlan([2, 2, 2, 2]);
  });

  test('年が変わると、皆が一つ年を取り、記録に「大崩れから◯年、灼けの年が来た」と残る', () => {
    const g = newGame();
    noRaids(g);
    const r = g.residents.find((o) => o.alive && !o.sworn)!;
    const age = r.age;
    jumpToDawn(g);
    jumpToDawn(g);
    expect(g.clock.day).toBe(3);
    expect(r.age).toBe(age + 1);
    expect(g.chronicle.some((e) => e.text.startsWith(`大崩れから${g.world.history.yearsAgo + 1}年、灼けの年が来た。`))).toBe(true);
  });
});

describe('始まる前の歴史の年（§27）', () => {
  test('町が落ちた年の名前は年から決まり、最後の町は始まりの前の凍ての年に落ちた', () => {
    const g = newGame();
    const h = g.world.history;
    const home = h.towns.find((t) => t.home)!;
    expect(townEra(home)).toBe(h.yearsAgo - 1);
    expect(townYearName(h, home)).toBe('凍ての年');
    for (const t of h.towns) {
      expect(townYearName(h, t)).toBe(eraYearName(townEra(t)));
      expect(whenText(h, t)).toContain(townYearName(h, t));
    }
    const t = h.towns.find((o) => !o.home)!;
    expect(loreRecords(h).find((o) => o.id === `town:${t.id}`)!.text).toContain(whenText(h, t));
  });
});

describe('年の出来事の名前（§27）', () => {
  test('終わった年だけ、いちばん大きな出来事で呼ばれる。同じ大きさなら早い方', () => {
    const g = newGame();
    const era = eraOf(g.clock.day);
    g.markYear(5, '灰原村で、一夜に三人が死んだ');
    g.markYear(3, '黒沢が開かれた');
    g.markYear(3, '石丘が開かれた', g.clock.day + 1);
    expect(yearTitle(g, era)).toBeUndefined();
    g.clock.day += 2;
    expect(yearTitle(g, era)).toBe('黒沢が開かれた');
    g.markYear(1, '黒沢が落ちた', g.clock.day - 1);
    expect(yearTitle(g, era)).toBe('黒沢が落ちた');
    expect(yearLabel(g, era)).toBe(`${eraText(era)}・${eraYearName(era)}――黒沢が落ちた年`);
    expect(yearTitle(g, era + 1)).toBeUndefined();
  });

  test('始まる前の年は、その年に落ちた町で呼ばれる', () => {
    const g = newGame();
    const t = g.world.history.towns.find((o) => !o.home)!;
    const first = g.world.history.towns.filter((o) => o.year === t.year).sort((a, b) => a.order - b.order)[0];
    expect(yearTitle(g, townEra(t))).toBe(`${first.name}が落ちた`);
  });

  test('集落が落ちる・祭壇が砕かれる・集落が開かれる・騎士が永く倒れると、年の名前の候補が残る', () => {
    const g = newGame();
    noRaids(g);
    const camp = g.settlements[2] ?? g.settlements[1];
    Places.fall(g, camp);
    expect(g.yearMarks.some((m) => m.rank === 1 && m.text === `${camp.name}が落ちた`)).toBe(true);
    const site = nearestRuin(g);
    breakAltar(g, site);
    expect(g.yearMarks.some((m) => m.rank === 2 && m.text === `${site.name}の祭壇が砕かれた`)).toBe(true);
    const from = g.home;
    const founders = addAdults(g, from, 2);
    const s = Places.found(g, from.x + 1500, from.y, founders, from);
    expect(g.yearMarks.some((m) => m.rank === 3 && m.text === `${s.name}が開かれた`)).toBe(true);
    // NPC の騎士がもう目覚めない時。
    const npc = g.npcs.find((n) => !n.gone)!;
    Npc.lose(g, npc, `騎士${npc.name}は、もう目覚めない。`);
    expect(g.yearMarks.some((m) => m.rank === 4 && m.text === `騎士${npc.name}が倒れた`)).toBe(true);
  });

  test('自分の集落で一夜に三人以上が死ぬと、年の名前の候補が残る', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    const more = addAdults(g, s, 5);
    jumpToDusk(g);
    for (const r of more.slice(0, 3)) Residents.die(g, r, '屍者に襲われて');
    jumpToDawn(g);
    expect(g.yearMarks.some((m) => m.rank === 5 && m.text === `${s.name}で、一夜に三人が死んだ` && m.day === g.clock.day - 1)).toBe(true);
  });

  test('出来事の候補は保存され、古い保存（候補なし）も読める', () => {
    const g = newGame();
    g.markYear(2, '黒い井戸の祭壇が砕かれた');
    expect(reload(g).yearMarks).toEqual(g.yearMarks);
    const save = JSON.parse(JSON.stringify(g.save()));
    delete save.yearMarks;
    const g2 = new Game(save.seed, save);
    expect(g2.yearMarks).toEqual([]);
    expect(calendarText(g2.clock.day)).toContain('芽吹きの年');
  });
});

describe('集落の数え方（§27）', () => {
  test('「今年開かれた」から「開かれて◯年」へ。落ちれば「開かれて◯年で落ちた」、跡に住み直せば「住み直された」', () => {
    const g = newGame();
    noRaids(g);
    const home = g.home;
    expect(settlementAge(g, home)).toBe('今年開かれた');
    g.clock.day += 10;
    expect(settlementAge(g, home)).toBe('開かれて五年');
    g.clock.day += 26;
    expect(settlementAge(g, home)).toBe('開かれて十八年');
    g.clock.day -= 26;
    const camp = g.settlements[2] ?? g.settlements[1];
    Places.fall(g, camp);
    expect(settlementAge(g, camp)).toBe(`開かれて${kanjiNum(eraOf(g.clock.day) - eraOf(camp.foundedDay))}年で落ちた`);
    expect(settlementAge(g, camp, true)).not.toContain('落ちた');
    const s = Places.found(g, camp.x, camp.y, addAdults(g, home, 2), home);
    expect(settlementAge(g, s)).toBe('今年住み直された');
  });
});

describe('生まれた年（§27）', () => {
  test('生まれた年は、いまの年齢から逆に数える。生まれの場面と振り返りに出る', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    const r = Hero.heroOf(g)!;
    expect(bornEra(g, r)).toBe(eraOf(g.clock.day) - Math.floor(r.age));
    const scene = Birth.birthScene(g, r);
    expect(scene.lines[0]).toContain(`いまから十年前、${eraText(bornEra(g, r), kanjiNum)}`);
    const rv = Review.review(g, r);
    expect(rv.born).toContain(eraYearName(bornEra(g, r)));
    expect(rv.born.endsWith('に生まれた。')).toBe(true);
  });
});
