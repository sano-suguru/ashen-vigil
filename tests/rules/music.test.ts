// 音楽の一日の予定（設計書 §35「場面ごとの鳴り方」）：時刻だけで性格を変え、一節鳴らしたら長く黙る。
import { describe, expect, test } from 'vitest';
import { Rng } from '../../src/core/rng';
import { DUSK_LEAD, planDay } from '../../src/audio/music';
import { DAY_LEN, NIGHT_LEN } from '../../src/game/constants';

const plans = (season: number, n = 200) => {
  const rng = new Rng(season * 1000 + 7);
  return Array.from({ length: n }, () => planDay(season, DAY_LEN[season], NIGHT_LEN[season], () => rng.next()));
};

describe('音楽の一日の予定', () => {
  test('夜明けは鐘のあとにハープの一節。夕暮れは鐘のあとに二節', () => {
    for (const s of [0, 1, 2, 3]) for (const ev of plans(s, 20)) {
      const dl = DAY_LEN[s];
      expect(ev[0]).toMatchObject({ t: 9, a: 'dawnHarp' });
      const dusk = ev.filter((e) => e.a === 'duskPhrase').map((e) => e.t);
      expect(dusk).toEqual([dl - DUSK_LEAD + 9, dl - 32]);
    }
  });

  test('昼の節は 2〜3（夏 3〜4・冬 1〜2）で、一節のあと 40 秒以上黙り、日没の前 100 秒は鳴らさない', () => {
    const range: Record<number, [number, number]> = { 0: [2, 3], 1: [3, 4], 2: [2, 3], 3: [1, 2] };
    for (const s of [0, 1, 2, 3]) {
      const counts = new Set<number>();
      for (const ev of plans(s)) {
        const day = ev.filter((e) => e.a === 'dayPhrase').map((e) => e.t);
        counts.add(day.length);
        expect(day.length).toBeLessThanOrEqual(range[s][1]);
        for (const t of day) {
          expect(t).toBeGreaterThanOrEqual(40);
          expect(t).toBeLessThanOrEqual(DAY_LEN[s] - 100);
        }
        for (let i = 1; i < day.length; i++) expect(day[i] - day[i - 1]).toBeGreaterThanOrEqual(22 + 40);
      }
      // 冬は昼が短いので節が減ることがあるが、多い方の数は出る。
      expect(counts.has(range[s][1])).toBe(true);
    }
  });

  test('夜は旋律を止め、低い弦の一音（1〜2 回・冬は 2 回）とときどきハープの欠片だけ', () => {
    for (const s of [0, 1, 2, 3]) {
      let frag = 0;
      const all = plans(s);
      for (const ev of all) {
        const dl = DAY_LEN[s], nl = NIGHT_LEN[s];
        const night = ev.filter((e) => e.t >= dl);
        for (const e of night) {
          expect(['nightLow', 'nightFrag']).toContain(e.a);
          expect(e.t).toBeLessThan(dl + nl);
        }
        const low = night.filter((e) => e.a === 'nightLow').length;
        if (s === 3) expect(low).toBe(2);
        else expect([1, 2]).toContain(low);
        frag += night.some((e) => e.a === 'nightFrag') ? 1 : 0;
      }
      const rate = frag / all.length;
      expect(rate).toBeGreaterThan(s === 3 ? 0.25 : 0.45);
      expect(rate).toBeLessThan(s === 3 ? 0.55 : 0.75);
    }
  });

  test('予定は時刻の順に並ぶ', () => {
    for (const ev of plans(0, 50)) for (let i = 1; i < ev.length; i++) expect(ev[i].t).toBeGreaterThanOrEqual(ev[i - 1].t);
  });
});
