// 音楽の一日の予定（設計書 §35「場面ごとの鳴り方」）：時刻だけで性格を変え、一節鳴らしたら長く黙る。
import { describe, expect, test } from 'vitest';
import { Rng } from '../../src/core/rng';
import { AEOLIAN, DORIAN, DUSK_LEAD, PHRYGIAN, planDay, vary, type Note } from '../../src/audio/music';
import { DAY_LEN, NIGHT_LEN } from '../../src/game/constants';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Birth from '../../src/game/birth';
import { noRaids } from '../helpers/game';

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

/** 主人公を大人にして、連れ合いと子を持たせる。 */
function family() {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  const r = Hero.heroOf(g)!;
  r.age = 40;
  const s = g.settlement(r.sid)!;
  const sp = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 38, 'gatherer', 'founder', r.x, r.y);
  Flow.marry(g, r, sp);
  const kid = g.makeResident(s.id, 'm', 16, 'hunter', 'born', r.x, r.y);
  kid.parents = r.sex === 'm' ? [r.id, sp.id] : [sp.id, r.id];
  r.children.push(kid.id);
  sp.children.push(kid.id);
  const stranger = g.makeResident(s.id, 'm', 30, 'hunter', 'founder', r.x, r.y);
  g.residentsChanged();
  return { g, r, sp, kid, stranger, s };
}

// つながりのある人の弔いで哀歌が鳴ることは、弔いのテスト（funeral.test.ts）にある。
describe('人生の出来事の音楽（§35）', () => {
  test('つながりのある人：家族（連れ合い・子・親・孫・兄弟姉妹）だけ', () => {
    const { g, r, sp, kid, stranger, s } = family();
    expect(Hero.tiedToHero(g, sp)).toBe(true);
    expect(Hero.tiedToHero(g, kid)).toBe(true);
    expect(Hero.tiedToHero(g, stranger)).toBe(false);
    // 親の分からない人どうしは兄弟姉妹ではない。
    r.parents = [null, null];
    stranger.parents = [null, null];
    expect(Hero.tiedToHero(g, stranger)).toBe(false);
    expect(Hero.tiedToHero(g, r)).toBe(false);
    const grand = g.makeResident(s.id, 'f', 1, 'hunter', 'born', r.x, r.y);
    grand.parents = [kid.id, null];
    kid.children.push(grand.id);
    expect(Hero.tiedToHero(g, grand)).toBe(true);
    const sib = g.makeResident(s.id, 'f', 35, 'hunter', 'born', r.x, r.y);
    const parent = g.makeResident(s.id, 'm', 60, 'hunter', 'founder', r.x, r.y);
    r.parents = [parent.id, null];
    sib.parents = [parent.id, null];
    expect(Hero.tiedToHero(g, sib)).toBe(true);
    expect(Hero.tiedToHero(g, parent)).toBe(true);
  });

  test('主人公の死で主題が止まり、続ける人として始まる時に継ぐ人の主題が鳴る', () => {
    const { g, r } = family();
    g.music.length = 0;
    Hero.ended(g, r, '屍者に襲われた');
    expect(g.lifeOver).not.toBeNull();
    expect(g.music).toEqual(['death']);
    g.music.length = 0;
    Birth.lotteryLife(g, 'farmer');
    expect(g.music).toEqual(['heir']);
  });

  test('はじめの一生が始まる時には、継ぐ人の主題を鳴らさない', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    expect(g.music).toEqual([]);
  });
});

describe('旋律の変奏', () => {
  const line: Note[] = [[69, 1], [74, 1], [72, 1.5], [69, 0.5], [67, 1], [null, 1], [62, 3]];
  test('拍の合計（最後を伸ばした時は 1 拍多い）と最後の音の高さを変えず、旋法の外の音を足さない', () => {
    for (const mode of [DORIAN, AEOLIAN, PHRYGIAN]) {
      const rng = new Rng(11);
      const seen = new Set<string>();
      for (let i = 0; i < 300; i++) {
        const v = vary(line, mode, () => rng.next());
        seen.add(JSON.stringify(v));
        const sum = v.reduce((a, n) => a + n[1], 0);
        expect([9, 10]).toContain(sum);
        expect(v[v.length - 1][0]).toBe(62);
        for (const [m, b] of v) {
          expect(b).toBeGreaterThan(0);
          if (m !== null && !line.some((n) => n[0] === m)) expect(mode).toContain(m % 12);
        }
      }
      // くじで何通りにも変わる。
      expect(seen.size).toBeGreaterThan(8);
    }
  });
});
