// 暦（設計書 §27・§33）：一年は春夏秋冬の四季で、季節は 5 日。紀年は「大崩れから◯年」。年の出来事の名前・集落の数え方。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { eraOf, eraText, seasonName, calendarText, makeCalendar, seasonStart, yearStart, dayOf, seasonDays, dayArc, phaseName } from '../../src/game/time';
import { yearTitle, yearLabel, settlementAge, bornEra } from '../../src/game/calendar';
import { whenText, townEra, loreRecords, kanjiNum, townLabel } from '../../src/world/history';
import * as Npc from '../../src/game/npc';
import * as Places from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Birth from '../../src/game/birth';
import * as Review from '../../src/game/review';
import { World } from '../../src/world/world';
import { rollStartSeason } from '../../src/world/traits';
import { Rng } from '../../src/core/rng';
import { SEED, SPRING, newGame, reload, noRaids, addAdults, jumpToDawn, jumpToDusk, nearestRuin, breakAltar } from '../helpers/game';

describe('紀年と季節（§27・§33）', () => {
  test('世界の一日目は「大崩れから（歴史の◯年前）年」の春。季節は 5 日で、四季で一年（20 日）', () => {
    const g = newGame(SEED, SPRING);
    const base = g.world.history.yearsAgo;
    expect(eraOf(g.cal, 1)).toBe(base);
    expect(calendarText(g.cal, 1)).toBe(`大崩れから${base}年・春`);
    expect([1, 6, 11, 16, 21].map((d) => seasonName(g.cal, d))).toEqual(['春', '夏', '秋', '冬', '春']);
    expect([1, 20, 21, 41].map((d) => eraOf(g.cal, d))).toEqual([base, base, base + 1, base + 2]);
    expect([1, 6, 21].map((d) => yearStart(g.cal, d))).toEqual([true, false, true]);
    expect([1, 5, 6].map((d) => dayOf(g.cal, d))).toEqual([1, 5, 1]);
    expect(seasonDays(g.cal, 1)).toBe(5);
  });

  test('一日のうちの位置は、日の弧（昼と夜それぞれ 0〜1）と時間帯の名前で表す', () => {
    const g = newGame(SEED, SPRING);
    expect(dayArc(g.cal, g.clock)).toEqual({ night: false, at: 0 });
    jumpToDusk(g);
    expect(dayArc(g.cal, g.clock).night).toBe(true);
    expect(typeof phaseName(g.cal, g.clock)).toBe('string');
  });

  test('疫病が始まった年は「大崩れの年」、それより前は「大崩れの◯年前」', () => {
    expect(eraText(14)).toBe('大崩れから14年');
    expect(eraText(0)).toBe('大崩れの年');
    expect(eraText(-5)).toBe('大崩れの5年前');
  });

  test('暦はゲームごとに持つ：別のゲームを作っても、先のゲームの季節は変わらない', () => {
    // 以前は暦をモジュールに置き、ゲームを作るたびに上書きしていた（並べて持つと、先のゲームが後のゲームの暦で動いた）。
    // 長い冬の世界（冬が 8 日）のゲームを作り、その後にふつうの世界のゲームを作る。
    const w = new World(SEED);
    w.mods.winterDays = 8;
    const a = new Game(w.seed, undefined, SPRING, w);
    const b = newGame(SEED, SPRING);
    expect(seasonName(a.cal, 23)).toBe('冬');
    expect(seasonName(b.cal, 23)).toBe('春');
    // 読み込み直したゲームは、世界から同じ暦を作り直す。
    expect(reload(b).cal).toEqual(b.cal);
  });

  test('長い冬の世界では、冬が 8 日続く', () => {
    const g = newGame(SEED, SPRING);
    const base = g.world.history.yearsAgo;
    g.cal = makeCalendar([5, 5, 5, 8], base);
    expect([16, 20, 23].map((d) => seasonName(g.cal, d))).toEqual(['冬', '冬', '冬']);
    expect(seasonDays(g.cal, 16)).toBe(8);
    expect(seasonName(g.cal, 24)).toBe('春');
    expect(eraOf(g.cal, 24)).toBe(base + 1);
    expect(seasonStart(g.cal, 24)).toBe(true);
  });

  test('季節が変わると記録に残り、年が変わると皆が一つ年を取って「大崩れから◯年、春が来た」と残る', () => {
    const g = newGame(SEED, SPRING);
    noRaids(g);
    const r = g.residents.find((o) => o.alive)!;
    const age = r.age;
    while (g.clock.day < 6) jumpToDawn(g);
    expect(r.age).toBe(age);
    expect(g.chronicle.some((e) => e.text.startsWith('夏が来た。'))).toBe(true);
    while (g.clock.day < 21) jumpToDawn(g);
    expect(r.age).toBe(age + 1);
    expect(g.chronicle.some((e) => e.text.startsWith(`大崩れから${g.world.history.yearsAgo + 1}年、春が来た。`))).toBe(true);
  });
});

describe('世界が始まる季節', () => {
  test('冬から始まる世界：一日目は冬の一日目で、年は次の春に変わる', () => {
    const g = newGame(SEED, { season: 3 });
    const base = g.world.history.yearsAgo;
    expect(calendarText(g.cal, 1)).toBe(`大崩れから${base}年・冬`);
    expect(seasonStart(g.cal, 1)).toBe(true);
    expect(yearStart(g.cal, 1)).toBe(false);
    expect([1, 5, 6, 11].map((d) => seasonName(g.cal, d))).toEqual(['冬', '冬', '春', '夏']);
    expect([5, 6].map((d) => eraOf(g.cal, d))).toEqual([base, base + 1]);
    expect(yearStart(g.cal, 6)).toBe(true);
    expect(g.world.riverMode).not.toBe('normal');
  });

  test('冬から始まると、最初の春で皆が一つ年を取り「大崩れから◯年、春が来た」と残る', () => {
    const g = newGame(SEED, { season: 3 });
    noRaids(g);
    const r = g.residents.find((o) => o.alive)!;
    const age = r.age;
    while (g.clock.day < 6) jumpToDawn(g);
    expect(r.age).toBe(age + 1);
    expect(g.chronicle.some((e) => e.text.startsWith(`大崩れから${g.world.history.yearsAgo + 1}年、春が来た。`))).toBe(true);
  });

  test('初めて遊ぶプレイヤーの最初の世界は春から。ほかは世界のくじの季節から', () => {
    const w = new World(SEED);
    (w as { startSeason: number }).startSeason = 2;
    expect(seasonName(new Game(w.seed, undefined, { birth: 'lottery', first: true }, w).cal, 1)).toBe('春');
    expect(seasonName(new Game(w.seed, undefined, { birth: 'lottery' }, w).cal, 1)).toBe('秋');
  });

  test('読み込み直しても、始まった季節は変わらない（最初の世界の春も、世界のくじに戻らない）', () => {
    const w = new World(SEED);
    (w as { startSeason: number }).startSeason = 3;
    const g = new Game(w.seed, undefined, { birth: 'lottery', first: true }, w);
    expect(reload(g).cal).toEqual(g.cal);
    const h = newGame(SEED, { season: 1 });
    expect(seasonName(reload(h).cal, 1)).toBe('夏');
  });

  test('始まる季節のくじ：どの季節からも始まり、長い冬の世界は冬から始まりやすい', () => {
    const tally = (traits: Parameters<typeof rollStartSeason>[1]) => {
      const n = [0, 0, 0, 0], rng = new Rng(1);
      for (let i = 0; i < 2000; i++) n[rollStartSeason(rng, traits)]++;
      return n;
    };
    const plain = tally(['legion']), cold = tally(['longwinter']);
    expect(plain.every((c) => c > 0)).toBe(true);
    expect(cold[3]).toBeGreaterThan(plain[3] * 1.8);
    expect(cold[3]).toBeGreaterThan(Math.max(cold[0], cold[1], cold[2]));
  });
});

describe('始まる前の歴史の年（§27）', () => {
  test('町が落ちた年は紀年で語られ、最後の町は始まりの前の年に落ちた', () => {
    const g = newGame(SEED, SPRING);
    const h = g.world.history;
    const home = h.towns.find((t) => t.home)!;
    expect(townEra(home)).toBe(h.yearsAgo - 1);
    for (const t of h.towns) expect(whenText(h, t)).toBe(eraText(townEra(t), kanjiNum));
    const t = h.towns.find((o) => !o.home)!;
    expect(loreRecords(h).find((o) => o.id === `town:${t.id}`)!.text).toContain(whenText(h, t));
  });
});

describe('年の出来事の名前（§27）', () => {
  test('終わった年だけ、いちばん大きな出来事で呼ばれる。同じ大きさなら早い方', () => {
    const g = newGame(SEED, SPRING);
    const era = eraOf(g.cal, g.clock.day);
    g.markYear(5, '灰原村で、一夜に三人が死んだ');
    g.markYear(3, '黒沢が開かれた');
    g.markYear(3, '石丘が開かれた', g.clock.day + 1);
    expect(yearTitle(g, era)).toBeUndefined();
    g.clock.day += 20;
    expect(yearTitle(g, era)).toBe('黒沢が開かれた');
    g.markYear(1, '黒沢が落ちた', g.clock.day - 1);
    expect(yearTitle(g, era)).toBe('黒沢が落ちた');
    expect(yearLabel(g, era)).toBe(`${eraText(era)}――黒沢が落ちた年`);
    expect(yearTitle(g, era + 1)).toBeUndefined();
  });

  test('始まる前の年は、その年に落ちた町で呼ばれる（人の名と分かれるよう、町の種類を添える）', () => {
    const g = newGame(SEED, SPRING);
    const t = g.world.history.towns.find((o) => !o.home)!;
    const first = g.world.history.towns.filter((o) => o.year === t.year).sort((a, b) => a.order - b.order)[0];
    expect(yearTitle(g, townEra(t))).toBe(`${townLabel(first)}が落ちた`);
    expect(townLabel(first)).not.toBe(first.name);
    expect(townLabel(first).startsWith(first.name)).toBe(true);
  });

  test('集落が落ちる・祭壇が砕かれる・集落が開かれる・騎士が永く倒れると、年の名前の候補が残る', () => {
    const g = newGame(SEED, SPRING);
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
    // NPC の騎士が倒れた時。
    const npc = g.npcs.find((n) => !n.gone)!;
    Npc.fall(g, npc, '確かめのため', `騎士${npc.name}が倒れた。`);
    expect(g.yearMarks.some((m) => m.rank === 4 && m.text === `騎士${npc.name}が倒れた`)).toBe(true);
  });

  test('自分の集落で一夜に三人以上が死ぬと、年の名前の候補が残る', () => {
    const g = newGame(SEED, SPRING);
    noRaids(g);
    const s = g.home;
    const more = addAdults(g, s, 5);
    jumpToDusk(g);
    for (const r of more.slice(0, 3)) Residents.die(g, r, '屍者に襲われて');
    jumpToDawn(g);
    expect(g.yearMarks.some((m) => m.rank === 5 && m.text === `${s.name}で、一夜に三人が死んだ` && m.day === g.clock.day - 1)).toBe(true);
  });

  test('出来事の候補は保存される', () => {
    const g = newGame(SEED, SPRING);
    g.markYear(2, '黒い井戸の祭壇が砕かれた');
    const g2 = reload(g);
    expect(g2.yearMarks).toEqual(g.yearMarks);
    expect(calendarText(g2.cal, g2.clock.day)).toContain('春');
  });
});

describe('集落の数え方（§27）', () => {
  test('「今年開かれた」から「開かれて◯年」へ。落ちれば「開かれて◯年で落ちた」、跡に住み直せば「住み直された」', () => {
    const g = newGame(SEED, SPRING);
    noRaids(g);
    const home = g.home;
    expect(settlementAge(g, home)).toBe('今年開かれた');
    g.clock.day += 10;
    expect(settlementAge(g, home)).toBe('今年開かれた');
    g.clock.day += 90;
    expect(settlementAge(g, home)).toBe('開かれて五年');
    g.clock.day += 260;
    expect(settlementAge(g, home)).toBe('開かれて十八年');
    g.clock.day -= 260;
    const camp = g.settlements[2] ?? g.settlements[1];
    Places.fall(g, camp);
    expect(settlementAge(g, camp)).toBe(`開かれて${kanjiNum(eraOf(g.cal, g.clock.day) - eraOf(g.cal, camp.foundedDay))}年で落ちた`);
    expect(settlementAge(g, camp, true)).not.toContain('落ちた');
    const s = Places.found(g, camp.x, camp.y, addAdults(g, home, 2), home);
    expect(settlementAge(g, s)).toBe('今年住み直された');
  });
});

describe('生まれた年（§27）', () => {
  test('生まれた年は、いまの年齢から逆に数える。生まれの場面と振り返りに出る', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    const r = Hero.heroOf(g)!;
    expect(bornEra(g, r)).toBe(eraOf(g.cal, g.clock.day) - Math.floor(r.age));
    const scene = Birth.birthScene(g, r);
    expect(scene.lines[0]).toContain(`いまから${kanjiNum(Math.floor(r.age))}年前、${eraText(bornEra(g, r), kanjiNum)}`);
    const rv = Review.review(g, r);
    expect(rv.born).toContain(eraText(bornEra(g, r), kanjiNum));
    expect(rv.born.endsWith('に生まれた。')).toBe(true);
  });
});
