// 天気の移り変わり（設計書 §49）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Weather } from '../../src/game/types';
import * as Wx from '../../src/game/weather';
import { World } from '../../src/world/world';
import { DAYS_PER_SEASON } from '../../src/game/constants';
import { dayLen, nightLen, seasonOf, makeCalendar } from '../../src/game/time';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { newGame, jumpToDusk } from '../helpers/game';

/** 天気が移った一つ。at はその日の夜明けからの秒。 */
interface Change { day: number; at: number; night: boolean; from: Weather; to: Weather; told: boolean }

/**
 * 天気だけを何通りも流す時は、世界の性格（霧・冬の長さ）が決まった所で生成を止める。
 * 時計は一日目のまま。紀年は天気に関わらない。地形や暮らしも進める時は newGame を使う。
 */
function weatherGame(seed: number): Game {
  const g = newGame();
  const w = new World(seed, true);
  for (const stage of w.build()) if (stage === 'rivers') break;
  g.world = w;
  g.cal = makeCalendar([DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON, w.mods.winterDays], g.cal.eraBase);
  Wx.init(g);
  return g;
}

/** 時計と天気だけを一歩進める（世界の暮らしは動かさない）。 */
function tick(g: Game, step: number): void {
  g.clock.t += step;
  const total = dayLen(g.cal, g.clock.day) + nightLen(g.cal, g.clock.day);
  if (g.clock.t >= total) { g.clock.t -= total; g.clock.day++; }
  Wx.update(g, step);
}

/**
 * 時計と天気だけを進める（世界の暮らしは動かさない）。天気が移るたびに記録する。
 * told は、移る前にその天気の兆しを出してあったか。
 */
function spin(g: Game, days: number, step = 2): { changes: Change[]; spells: Map<Weather, number[]> } {
  const changes: Change[] = [], spells = new Map<Weather, number[]>();
  const end = g.clock.day + days;
  let since = 0;
  while (g.clock.day < end) {
    const was = g.wx.now, next = g.wx.plan[0];
    tick(g, step);
    since += step;
    if (g.wx.now !== was) {
      changes.push({ day: g.clock.day, at: g.clock.t, night: g.night, from: was, to: g.wx.now, told: !!next?.told });
      if (!spells.has(was)) spells.set(was, []);
      spells.get(was)!.push(since);
      since = 0;
    }
  }
  return { changes, spells };
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

describe('天気の移り変わり', () => {
  test('天気は一日の途中でも変わる', () => {
    const g = newGame();
    const { changes } = spin(g, 40);
    const midday = changes.filter((c) => !c.night && c.at > 60 && c.at < dayLen(g.cal, c.day) - 60);
    expect(midday.length).toBeGreaterThan(10);
  });

  test('種類ごとに続く長さが違う：嵐は短く、晴れは長い。すぐ変わる時も、日をまたいで続く時もある', () => {
    const g = newGame();
    const { spells } = spin(g, 160);
    const storm = spells.get('storm') ?? [], clear = spells.get('clear') ?? [];
    expect(storm.length).toBeGreaterThan(3);
    expect(mean(storm) * 2).toBeLessThan(mean(clear));
    const all = [...spells.values()].flat();
    expect(all.some((d) => d < 150)).toBe(true);
    expect(all.some((d) => d > 600)).toBe(true);
  });

  test('次の天気は今の天気の隣へ移る：晴れからいきなり嵐になるのは、夏の夕立と春一番だけ', () => {
    const g = newGame();
    const { changes } = spin(g, 200);
    const jumps = changes.filter((c) => c.from === 'clear' && c.to === 'storm');
    for (const c of jumps) expect([0, 1]).toContain(seasonOf(g.cal, c.day));
    expect(changes.filter((c) => c.from === 'storm' && c.to === 'clear').length).toBe(0);
  });

  test('季節に合う天気：冬は雨と嵐がなく、冬のほかは雪がない', () => {
    const g = newGame();
    const { changes } = spin(g, 200);
    for (const c of changes) {
      const s = seasonOf(g.cal, c.day);
      // 季節の変わり目に残っていた天気は、すぐ移る（その移った先を見る）。
      if (s === 3) expect(['rain', 'storm']).not.toContain(c.to);
      else expect(c.to).not.toBe('snow');
    }
  });

  test('夜に変わる天気は、夕方までに兆しが出ている', () => {
    const g = newGame();
    const { changes } = spin(g, 120);
    const night = changes.filter((c) => c.night);
    expect(night.length).toBeGreaterThan(10);
    for (const c of night) expect(c.told, `${c.day}日 ${c.from}→${c.to}`).toBe(true);
  });

  test('できごとの欄に出る兆しは、夜の天気の分だけ（夕方に一行）', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'clear';
    const dl = dayLen(g.cal, g.clock.day);
    // 昼に変わる雨：兆しは出る（住民の言葉）が、欄には出さない。
    g.clock.t = 100;
    g.wx.left = 50;
    g.wx.plan = [{ w: 'rain', dur: 60, told: false }, { w: 'clear', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.wx.plan[0].told).toBe(true);
    expect(Wx.coming(g)).toBe('rain');
    expect(g.log.length).toBe(0);
    // 夕方：夜に入る雨と嵐なら、いちばん荒れる嵐の一行だけ。
    g.weather = 'clear';
    g.clock.t = dl - 79;
    g.wx.left = 100;
    g.wx.plan = [{ w: 'rain', dur: 100, told: false }, { w: 'storm', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.map((l) => l.text)).toEqual(['遠くで雷が鳴っている。今夜は荒れる。']);
  });

  test('夕方のすぐ後に変わる天気も、昼の兆しが出ていれば夜の知らせになる', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'clear';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 95;
    g.wx.left = 60; // 夕方の少し後に雨になる
    g.wx.plan = [{ w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1); // 昼の兆し
    expect(g.wx.plan[0].told).toBe(true);
    g.clock.t = dl - 79;
    Wx.update(g, 0.1); // 夕方
    expect(g.log.map((l) => l.text)).toEqual(['西の空が暗い。夜は雨になりそうだ。']);
  });

  test('霧は夜から明け方に出て、日が高くなる前に消える。季節が霧ばかりにはならない', () => {
    const g = newGame();
    const { changes } = spin(g, 200);
    const into = changes.filter((c) => c.to === 'fog'), out = changes.filter((c) => c.from === 'fog');
    expect(into.length).toBeGreaterThan(5);
    for (const c of into) expect(c.night).toBe(true);
    for (const c of out) { expect(c.night).toBe(false); expect(c.at).toBeLessThan(dayLen(g.cal, c.day) * 0.45); }
    // 季節ごとの霧は二つまで。
    const per = new Map<string, number>();
    for (const c of into) { const k = `${Math.floor((c.day - 1) / g.cal.yearLen)}:${seasonOf(g.cal, c.day)}`; per.set(k, (per.get(k) ?? 0) + 1); }
    for (const n of per.values()) expect(n).toBeLessThanOrEqual(2);
  });

  test('明け方に霧の出る夜は、夕方の見張りにも分かっている', () => {
    const g = newGame();
    let found = false;
    for (let i = 0; i < 60 && !found; i++) {
      spin(g, 1);
      g.clock.t = dayLen(g.cal, g.clock.day) - 70; // 夕方（夜の天気を決めた後）
      g.wx.nightDay = 0;
      Wx.planNight(g);
      if (g.wx.plan.some((e) => e.w === 'fog')) { found = true; expect(Wx.foggyNight(g)).toBe(true); }
    }
    expect(found).toBe(true);
  });
});

describe('面白さのための手', () => {
  test('偏りすぎを防ぐ：雨と嵐がいつまでも続かない', () => {
    // 続く長さは乱数で決まるので、世界をいくつか見る（荒れた天気を選びにくくするだけで、長さに上限はない）。
    // 一つの世界だけで 3 日の内を見ていたが、天気の決まりを変える前から 3 日を超える世界があった（3.3 日）。
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = weatherGame(seed);
      let rough = 0, most = 0;
      const end = g.clock.day + 200;
      while (g.clock.day < end) {
        tick(g, 2);
        const w = g.wx.now;
        rough = w === 'rain' || w === 'storm' ? rough + 2 : 0;
        most = Math.max(most, rough);
      }
      expect(most, `${seed}`).toBeLessThan(dayLen(g.cal, 1) * 3.5);
    }
  });

  test('偏りすぎを防ぐ：季節らしい天気は、たいていその季節のうちに一度は出る', () => {
    let ok = 0, all = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = weatherGame(seed);
      const seen = new Map<string, Set<Weather>>();
      const end = g.clock.day + g.cal.yearLen * 3;
      while (g.clock.day < end) {
        const k = `${Math.floor((g.clock.day - 1) / g.cal.yearLen)}:${seasonOf(g.cal, g.clock.day)}`;
        if (!seen.has(k)) seen.set(k, new Set());
        tick(g, 5);
        seen.get(k)!.add(g.wx.now);
      }
      for (const [k, ws] of seen) { all++; if (ws.has((['rain', 'clear', 'rain', 'snow'] as Weather[])[Number(k.split(':')[1])])) ok++; }
    }
    expect(ok / all).toBeGreaterThan(0.85);
  });

  test('流れを見て振る：大きな被害の出た夜の明けは、荒れた天気が上がり、続く天気も穏やかに傾く', () => {
    const roughShare = (mood: number, deaths: number | null) => {
      let r = 0, n = 0;
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const g = weatherGame(seed);
        spin(g, 2 + (seed % 3)); // 夏の前の、春の終わり
        g.wx.mood = mood;
        if (deaths != null) Wx.onDawn(g, deaths);
        const end = g.clock.day + 2;
        while (g.clock.day < end) { tick(g, 5); n++; if (g.wx.now === 'rain' || g.wx.now === 'storm') r++; }
      }
      return r / n;
    };
    expect(roughShare(0, 3)).toBeLessThan(roughShare(1, null));
  });

  test('被害の出た朝に嵐なら、早めに上がる', () => {
    const g = newGame();
    g.clock.day = 3;
    g.weather = 'storm';
    g.wx.left = 300;
    Wx.onDawn(g, 3);
    expect(g.wx.left).toBeLessThanOrEqual(30);
    expect(g.wx.mood).toBe(-1);
  });

  /** 冬の、その年まだ雪の降っていない日に、次に雪が来るようにしておく。 */
  const beforeFirstSnow = (g: Game, t: number) => {
    while (seasonOf(g.cal, g.clock.day) !== 3) g.clock.day++;
    g.weather = 'cloudy';
    g.wx.season = 3;
    g.wx.firstSnowYear = -1;
    g.clock.t = t;
    g.wx.left = 0.05;
    g.wx.plan = [{ w: 'snow', dur: 3000, told: true }];
  };

  test('節目：初雪はできごとの欄に出さず、その日は住民が話す', () => {
    const g = newGame();
    g.log.length = 0;
    beforeFirstSnow(g, 100);
    Wx.update(g, 0.1);
    expect(g.wx.now).toBe('snow');
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(true);
    expect(g.log.some((l) => l.text.includes('初雪'))).toBe(false);
  });

  test('節目：夜に降り始めた初雪は、明けた日に住民が話す', () => {
    const g = newGame();
    beforeFirstSnow(g, 0);
    g.clock.t = dayLen(g.cal, g.clock.day) + 50;
    g.wx.nightDay = g.clock.day;
    Wx.update(g, 0.1);
    expect(g.wx.now).toBe('snow');
    tick(g, nightLen(g.cal, g.clock.day));
    expect(g.night).toBe(false);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(true);
  });

  test('節目：夜を飛ばす間に降り始めた初雪も、明けた日に住民が話す', () => {
    const g = newGame();
    beforeFirstSnow(g, 100);
    g.wx.left = 200;
    g.passNight();
    expect(g.night).toBe(false);
    tick(g, 0.1); // 明けた朝の一コマ
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(true);
  });

  test('節目：年の最後の夜に降った初雪は、春になった朝には話さず、次の冬の初雪はまた話す', () => {
    const g = newGame();
    g.clock.day = g.cal.yearLen;
    beforeFirstSnow(g, 0);
    g.clock.t = dayLen(g.cal, g.clock.day) + 50;
    g.wx.nightDay = g.clock.day;
    Wx.update(g, 0.1);
    tick(g, nightLen(g.cal, g.clock.day));
    expect(seasonOf(g.cal, g.clock.day)).toBe(0);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(false);
    beforeFirstSnow(g, 100);
    g.wx.firstSnowYear = 0; // 去年の冬の初雪は降った
    Wx.update(g, 0.1);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(true);
  });

  test('節目：時が流れる間に降った初雪は、流れが止まったその日の昼に話す', () => {
    const g = newGame();
    beforeFirstSnow(g, 100);
    g.flowing = {} as NonNullable<Game['flowing']>;
    Wx.update(g, 0.1);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(false);
    g.flowing = null;
    tick(g, 1);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(true);
  });

  test('夕方に来て日暮れ前に終わる嵐は、昼の兆しの遠雷で知らせる', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'cloudy';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 145;
    g.wx.left = 70;
    g.wx.plan = [{ w: 'storm', dur: 70, told: false }, { w: 'cloudy', dur: 5000, told: false }];
    g.sfx.length = 0;
    Wx.update(g, 0.1);
    expect(g.sfx.some((x) => x.name === 'thunder')).toBe(true);
  });

  test('夕方に入るのと同じ一コマで嵐が来たら、夕方の知らせを重ねない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'cloudy';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79.95;
    g.wx.left = -0.05;
    g.wx.plan = [{ w: 'storm', dur: 500, told: true }, { w: 'cloudy', dur: 5000, told: false }];
    g.sfx.length = 0;
    Wx.update(g, 0.1);
    expect(g.wx.now).toBe('storm');
    expect(g.log.length).toBe(0);
    expect(g.sfx.some((x) => x.name === 'thunder')).toBe(false);
  });

  test('嵐の中で、夜の雨は知らせない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'storm';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 200;
    g.wx.plan = [{ w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.length).toBe(0);
  });

  test('夕方の知らせは、日暮れ前に終わる天気を数えない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'cloudy';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 5;
    g.wx.plan = [{ w: 'storm', dur: 60, told: true }, { w: 'cloudy', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.length).toBe(0);
  });

  test('節目：前の年に降った初雪の知らせを、時が流れた後の冬に持ち越さない', () => {
    const g = newGame();
    beforeFirstSnow(g, 100);
    g.clock.day += g.cal.yearLen * 2;
    g.wx.plan = [];
    g.wx.left = 1000;
    g.wx.firstSnowYear = 0;
    g.wx.snowNews = true;
    Wx.update(g, 0.1);
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(false);
  });

  test('初雪の日でも、これから来る天気の兆しを先に話す', () => {
    const g = newGame();
    beforeFirstSnow(g, 100);
    Wx.update(g, 0.1);
    g.wx.left = 50;
    g.wx.plan = [{ w: 'fog', dur: 300, told: true }];
    expect(Wx.lines(g).some((l) => l.startsWith('初雪'))).toBe(false);
  });

  test('節目：長い日照りの後の雨は大雨で、長く降る（長さは決めた時に決まり、決めてある先の天気をずらさない）', () => {
    const g = newGame();
    g.clock.day = 3;
    g.weather = 'cloudy';
    g.wx.dry = 5000;
    g.wx.left = 1;
    g.wx.plan = [];
    for (let i = 0; i < 50 && g.wx.plan[0]?.w !== 'rain'; i++) { g.wx.plan = []; Wx.extend(g); }
    const e = g.wx.plan[0];
    expect(e.w).toBe('rain');
    expect(e.mark).toBe('heavy');
    const dur = e.dur;
    g.log.length = 0;
    Wx.update(g, 2);
    expect(g.weather).toBe('rain');
    expect(g.wx.heavy).toBe(true);
    expect(g.wx.left).toBeCloseTo(dur - 1, 5);
    expect(g.log.some((l) => l.text.includes('大雨'))).toBe(true);
  });

  test('節目：春一番は、吹く年の春の初めに、曇りや晴れからいきなり来る長い嵐', () => {
    let gales = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = weatherGame(seed);
      g.log.length = 0;
      spin(g, g.cal.yearLen * 2);
      gales += g.log.filter((l) => l.text.startsWith('春一番')).length;
    }
    // 吹く年も吹かない年もある。
    expect(gales).toBeGreaterThan(1);
    expect(gales).toBeLessThan(16);
  });
});

describe('見た目と効きは少しずつ移る', () => {
  test('降り始めは、篝火の弱まりも雨の強さに合わせて間をとる', () => {
    const g = newGame();
    jumpToDusk(g);
    expect(g.night).toBe(true);
    g.addBuilding(g.home, 'brazier', g.body.x + 30, g.body.y, 0, true);
    g.weather = 'clear'; nextLightFrame(g);
    const r0 = lightSources(g).filter((l) => l.fire)[0].r;
    g.wx.now = 'rain'; g.wx.from = 'clear'; g.wx.mix = 0.5; nextLightFrame(g);
    const r1 = lightSources(g).filter((l) => l.fire)[0].r;
    expect(r1 / r0).toBeCloseTo(0.875, 2);
    expect(Wx.weights(g).rain).toBeCloseTo(0.5, 5);
  });

  test('荒れる前は、空（雲）が先の天気へ寄る', () => {
    const g = newGame();
    g.weather = 'cloudy';
    g.wx.left = 30;
    g.wx.plan = [{ w: 'rain', dur: 200, told: true }];
    expect(Wx.sky(g)).toBe('rain');
    g.wx.left = 500;
    expect(Wx.sky(g)).toBe('cloudy');
  });
});

describe('川は降った雨のたまり具合で増す', () => {
  const autumn = (g: Game) => { for (let d = 1; d < 200; d++) if (seasonOf(g.cal, d) === 2) { g.clock.day = d; return; } };

  test('にわか雨一つでは増さず、降り続くと増し、やんでもしばらく引かない', () => {
    const g = newGame();
    autumn(g);
    g.clock.t = 30;
    g.applyWeather();
    expect(g.world.riverMode).toBe('normal');
    g.weather = 'rain';
    g.wx.left = 1e4; g.wx.plan = [];
    Wx.update(g, 90);
    expect(g.wx.swollen).toBe(false);
    for (let i = 0; i < 40; i++) Wx.update(g, 10);
    expect(g.wx.swollen).toBe(true);
    expect(g.riverDue).toBe(true);
    // フレームの終わりに川を変える。
    g.update(1 / 20, null);
    expect(g.world.riverMode).toBe('flood');
    expect(g.log.some((l) => l.text.includes('雨が続いて川が増した'))).toBe(true);
    // やんでもしばらくは引かない。
    g.weather = 'clear';
    for (let i = 0; i < 15; i++) Wx.update(g, 10);
    expect(g.wx.swollen).toBe(true);
    for (let i = 0; i < 60; i++) Wx.update(g, 10);
    expect(g.wx.swollen).toBe(false);
    g.update(1 / 20, null);
    expect(g.world.riverMode).toBe('normal');
  });
});

describe('保存', () => {
  test('天気の移り変わりは保存して読み込んでも続く', async () => {
    const { reload } = await import('../helpers/game');
    const g = newGame();
    spin(g, 3);
    const before = JSON.stringify(g.wx);
    const h = reload(g);
    expect(JSON.stringify(h.wx)).toBe(before);
  });
});

describe('レビューで見つかった筋書き', () => {
  test('被害の出た朝に雨なら、兆しの出ていた嵐も来させず、穏やかに上がる', () => {
    const g = newGame();
    g.clock.day = 3;
    g.weather = 'rain';
    g.wx.left = 200;
    g.wx.plan = [{ w: 'storm', dur: 150, told: true }, { w: 'rain', dur: 150, told: true }];
    Wx.onDawn(g, 3);
    expect(g.wx.plan.some((e) => e.w === 'storm' || e.w === 'rain')).toBe(false);
  });

  test.each(['昼', '夜'])('霧へ移り始めたばかりの時は、矢の外れやすさも晴れの時とほとんど同じ（%s）', async (time) => {
    const Residents = await import('../../src/game/residents');
    const g = newGame();
    if (time === '夜') jumpToDusk(g);
    expect(g.night).toBe(time === '夜');
    const foe = { x: g.home.x + 100, y: g.home.y };
    g.weather = 'clear';
    const clear = Residents.arrowMiss(g, 'farmer', 60, 130, foe);
    g.weather = 'fog';
    const fog = Residents.arrowMiss(g, 'farmer', 60, 130, foe);
    g.wx.from = 'clear'; g.wx.mix = 0.02;
    const early = Residents.arrowMiss(g, 'farmer', 60, 130, foe);
    expect(fog).toBeGreaterThan(clear + 0.05);
    expect(early - clear).toBeLessThan((fog - clear) * 0.1);
  });

  test('予定に同じ天気が続けて並ばず、移りきらないほど短い天気も残らない', () => {
    const g = newGame();
    g.clock.day = 3;
    g.weather = 'cloudy';
    g.wx.left = 100;
    g.wx.plan = [{ w: 'rain', dur: 100, told: false }, { w: 'cloudy', dur: 100, told: false }, { w: 'clear', dur: 5, told: false }, { w: 'cloudy', dur: 100, told: false }];
    Wx.onDawn(g, 3);
    expect(g.wx.plan).toHaveLength(0);
    expect(g.wx.left).toBeCloseTo(405, 5);
  });

  test('明け方の霧を立てても、予定の後ろにあった春一番は、その年のうちに吹かせる', () => {
    let saw = 0;
    for (let seed = 1; seed <= 40 && saw < 3; seed++) {
      const g = weatherGame(seed);
      for (let d = 1; d < 200; d++) if (seasonOf(g.cal, d) === 0) { g.clock.day = d; break; }
      g.wx.season = 0; g.wx.fogs = 0;
      g.clock.t = dayLen(g.cal, g.clock.day) - 80; // 夜の天気を決める夕方
      // 夜の予定の後ろに春一番を置き、霧が出たら、その春一番が予定から消えてもフラグが戻る。
      g.wx.left = 30; g.wx.plan = [{ w: 'clear', dur: 1e4, told: false }, { w: 'storm', dur: 200, told: false, mark: 'gale' }];
      g.wx.galeDue = false;
      Wx.planNight(g, false);
      if (g.wx.plan.some((e) => e.w === 'fog')) {
        saw++;
        expect(g.wx.plan.some((e) => e.mark === 'gale') || g.wx.galeDue).toBe(true);
      }
    }
    expect(saw).toBeGreaterThan(0);
  });

  test('昨夜の死者の数が分からない夜明けは、平和な夜として荒れやすくしない', () => {
    const g = newGame();
    g.wx.mood = 0;
    Wx.onDawn(g, null);
    expect(g.wx.mood).toBe(0);
    Wx.onDawn(g, 0);
    expect(g.wx.mood).toBeGreaterThan(0);
  });

  test('春一番を吹かせるフラグは、春が過ぎると持ち越さない', () => {
    const g = newGame();
    g.wx.galeDue = true;
    for (let d = 1; d < 200; d++) if (seasonOf(g.cal, d) === 1) { g.clock.day = d; break; }
    Wx.update(g, 1);
    expect(g.wx.galeDue).toBe(false);
  });

  test('夜を飛ばす間に降り続いた雨も、川へたまる', () => {
    const g = newGame();
    g.weather = 'rain';
    g.wx.left = 1e5;
    g.wx.soak = 0;
    g.clock.t = dayLen(g.cal, g.clock.day) + 1;
    Wx.skip(g, nightLen(g.cal, g.clock.day) - 2);
    expect(g.wx.soak).toBeGreaterThan(0);
    expect(g.wx.dry).toBe(0);
  });

  test('昼から夜を飛ばしても、夜の天気は夕方に決まる（知らせは出さない）', () => {
    const g = newGame();
    g.log.length = 0;
    const day = g.clock.day;
    g.clock.t = dayLen(g.cal, day) * 0.6;
    g.wx.nightDay = 0;
    g.passNight();
    expect(g.wx.nightDay).toBe(day);
    expect(g.log.some((l) => /夜は|今夜|明け方は/.test(l.text))).toBe(false);
  });

  test('昼の雨がやんで夜にまた降るなら、夕方に知らせ、住民も話す', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'cloudy'; // 昼の雨はもうやんでいる
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 100;
    g.wx.plan = [{ w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.map((l) => l.text)).toEqual(['西の空が暗い。夜は雨になりそうだ。']);
    expect(Wx.coming(g)).toBe('rain');
  });

  test('晴れの夕方に、晴れ間の兆しは話さない', () => {
    const g = newGame();
    g.weather = 'clear';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 200;
    g.wx.plan = [{ w: 'cloudy', dur: 100, told: false }, { w: 'clear', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(Wx.coming(g)).toBe(null);
  });

  test('日暮れの後まで続く雨の中では、夜の短い晴れ間の後の雨を知らせない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'rain';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 200;
    g.wx.plan = [{ w: 'cloudy', dur: 20, told: false }, { w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.length).toBe(0);
    expect(Wx.coming(g)).toBe(null);
  });

  test('嵐が日暮れの後まで続くなら、夜の短い晴れ間の後の雨は知らせない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'storm';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 200;
    g.wx.plan = [{ w: 'cloudy', dur: 20, told: false }, { w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.length).toBe(0);
    expect(Wx.coming(g)).toBe(null);
  });

  test('昼の雨の中で、すぐにまた降る雨の兆しは話さない', () => {
    const g = newGame();
    g.weather = 'rain';
    g.clock.t = 100;
    g.wx.left = 20;
    g.wx.plan = [{ w: 'cloudy', dur: 30, told: true }, { w: 'rain', dur: 300, told: true }];
    expect(Wx.coming(g)).toBe(null);
  });

  test('雨が日暮れ前にまた降り出すなら、夜の知らせにしない', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'rain';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 10;
    g.wx.plan = [{ w: 'cloudy', dur: 20, told: false }, { w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.length).toBe(0);
  });

  test('嵐の中で、嵐の後の雨は住民も話さない', () => {
    const g = newGame();
    g.weather = 'storm';
    g.clock.t = 100;
    g.wx.left = 30;
    g.wx.plan = [{ w: 'rain', dur: 300, told: true }];
    expect(Wx.coming(g)).toBe(null);
  });

  test('夜の予定のないまま夜を飛ばしても、夜の天気を決める', () => {
    const g = newGame();
    const day = g.clock.day;
    g.clock.t = dayLen(g.cal, day) + 10;
    g.wx.nightDay = 0;
    g.passNight();
    expect(g.wx.nightDay).toBe(day);
  });

  test('嵐の後に夜通し雨が続くなら、その後の晴れ間を話さない', () => {
    const g = newGame();
    g.weather = 'storm';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 30;
    g.wx.plan = [{ w: 'rain', dur: nightLen(g.cal, g.clock.day) - 100, told: false }, { w: 'clear', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(Wx.coming(g)).toBe(null);
  });

  test('夕方の雨が少しやんで晴れ、すぐまた降る夜は、住民は晴れ間を話す', () => {
    const g = newGame();
    g.weather = 'rain';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 30;
    g.wx.plan = [{ w: 'clear', dur: 30, told: false }, { w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(Wx.coming(g)).toBe('clear');
  });

  test('明け方の近くで夜を決めても、今の天気を霧で断ち切らない', () => {
    const g = newGame();
    const toDawnAt = (sec: number, rs: number) => {
      g.weather = 'clear';
      g.clock.t = dayLen(g.cal, g.clock.day) + nightLen(g.cal, g.clock.day) - sec;
      g.wx.left = 1e5; // 夜の予定を足さず、霧の乱数が最初の乱数になるように
      g.wx.plan = [];
      g.wx.fogs = 0;
      g.wx.rs = rs;
      Wx.planNight(g, false);
    };
    // 日暮れに決めれば霧の出る乱数の状態を探す（霧が出ると決まる乱数の状態）。
    let rs = 1;
    for (; rs < 1000; rs++) {
      toDawnAt(nightLen(g.cal, g.clock.day), rs);
      if (g.wx.plan.some((e) => e.w === 'fog')) break;
    }
    expect(rs).toBeLessThan(1000);
    // 同じ乱数で明け方の近くに決めると、霧は置かず、今の晴れも断ち切らない。
    toDawnAt(30, rs);
    expect(g.wx.left).toBe(1e5);
    expect(g.wx.plan).toEqual([]);
  });

  test('夜を飛ばして季節が替わったら、夜明けの仕事の前に、季節に合わない先の天気を外す', () => {
    const g = newGame();
    let d = 1;
    while (!(seasonOf(g.cal, d) === 2 && seasonOf(g.cal, d + 1) === 3)) d++;
    g.clock.day = d;
    g.clock.t = dayLen(g.cal, d) + 1;
    g.weather = 'cloudy';
    Wx.update(g, 0.01); // 秋の見立てに合わせる
    g.wx.nightDay = d;
    g.wx.left = nightLen(g.cal, d) + 200; // 曇りのまま明け、明けた後に秋の見立ての雨が来る予定
    g.wx.plan = [{ w: 'rain', dur: 600, told: true }, { w: 'cloudy', dur: 600, told: false }];
    g.passNight(); // 夜明けの仕事（onDawn）までで止まり、update は通らない
    expect(seasonOf(g.cal, g.clock.day)).toBe(3);
    expect(g.wx.season).toBe(3);
    expect(g.wx.now).toBe('cloudy');
    expect(g.wx.plan.some((e) => e.w === 'rain' || e.w === 'storm')).toBe(false);
  });

  test('夜を飛ばす間に来た春一番と大雨は、できごとの欄に出さない', () => {
    const g = newGame();
    for (const mark of ['gale', 'heavy'] as const) {
      g.log.length = 0;
      g.clock.t = dayLen(g.cal, g.clock.day) + 1;
      g.weather = 'cloudy';
      g.wx.nightDay = g.clock.day;
      g.wx.left = 50;
      g.wx.plan = [{ w: mark === 'gale' ? 'storm' : 'rain', dur: 1e5, told: true, mark }];
      g.passNight();
      expect(g.wx.now).toBe(mark === 'gale' ? 'storm' : 'rain'); // 飛ばす間に来ている
      expect(g.log.some((l) => /春一番|大雨/.test(l.text))).toBe(false);
      expect(g.wx.heavy).toBe(mark === 'heavy'); // 大雨の降り方（川へのたまり）は変わらない
    }
    // 昼から飛ばした時、夕方までに来た物も出さない。
    g.log.length = 0;
    g.clock.t = dayLen(g.cal, g.clock.day) * 0.6;
    g.weather = 'cloudy';
    g.wx.nightDay = g.clock.day;
    g.wx.left = 30;
    g.wx.plan = [{ w: 'rain', dur: 1e5, told: true, mark: 'heavy' }];
    g.passNight();
    expect(g.wx.now).toBe('rain');
    expect(g.log.some((l) => /大雨/.test(l.text))).toBe(false);
  });

  test('天気を直接替えたら、兆しの出ていた先の天気は来ず、空も替えた天気のまま', () => {
    const g = newGame();
    g.clock.t = 100;
    g.weather = 'cloudy';
    g.wx.left = 30;
    g.wx.plan = [{ w: 'storm', dur: 200, told: true }];
    expect(Wx.sky(g)).toBe('storm');
    g.weather = 'clear';
    expect(Wx.sky(g)).toBe('clear');
    expect(g.wx.plan.some((e) => e.w === 'storm')).toBe(false);
  });

  test('天気を直接替えて捨てた春一番は、まだ吹かせる', () => {
    const g = newGame();
    g.wx.galeDue = false; // 春一番を決めた時にフラグは使った
    g.wx.plan = [{ w: 'storm', dur: 300, told: true, mark: 'gale' }];
    g.weather = 'clear';
    expect(g.wx.galeDue).toBe(true);
  });

  test('夕方の嵐がやんで長く晴れ、夜中に雨が来るなら、夕方に知らせ、住民も雨を話す', () => {
    const g = newGame();
    g.log.length = 0;
    g.weather = 'storm';
    const dl = dayLen(g.cal, g.clock.day);
    g.clock.t = dl - 79;
    g.wx.left = 30;
    g.wx.plan = [{ w: 'clear', dur: 200, told: false }, { w: 'rain', dur: 5000, told: false }];
    Wx.update(g, 0.1);
    expect(g.log.map((l) => l.text)).toEqual(['西の空が暗い。夜は雨になりそうだ。']);
    expect(Wx.coming(g)).toBe('rain');
  });
});
