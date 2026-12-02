// 頂（設計書 §32 の 3）：性格ごとの候補から記録の重みで一度だけ決まり、役割に尽くして亡くなった人の名を冠する。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Peak from '../../src/game/peak';
import * as Village from '../../src/game/village';
import * as Residents from '../../src/game/residents';
import * as Keepsakes from '../../src/game/keepsakes';
import { tally, work } from '../../src/game/tally';
import { PEAK_NAMES, KIND_NAMES, type SettlementKind } from '../../src/world/names';
import { newGame, fencedOf, addAdults, jumpToDusk } from '../helpers/game';

/** 性格を変えた集落（候補を決めるため）。 */
function withKind(g: Game, kind: SettlementKind): Settlement {
  const s = fencedOf(g);
  s.kind = kind;
  return s;
}

/** 何度も引き直して、頂の役割ごとの回数を数える。 */
function draws(g: Game, s: Settlement, n = 300): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    s.peak = undefined;
    const p = Peak.choosePeak(g, s);
    out[p.role] = (out[p.role] ?? 0) + 1;
  }
  return out;
}

describe('頂の選び方（§32）', () => {
  test('どの性格の頂の候補にも役割がある', () => {
    for (const k of Object.keys(KIND_NAMES) as SettlementKind[]) for (const n of PEAK_NAMES[k]) expect(Peak.PEAK_ROLE[n], n).toBeDefined();
  });

  test('記録の重い役割が出やすいが、必ずではない', () => {
    const g = newGame();
    const s = withKind(g, 'stonefort');
    s.raidsSurvived = 40;
    const d = draws(g, s);
    expect(d.fort).toBeGreaterThan(220);
    expect((d.inn ?? 0) + (d.grave ?? 0)).toBeGreaterThan(0);
  });

  test('記録がなければ、候補はおおよそ同じくらい出る（一つ目に偏らない）', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    s.raidsSurvived = 0;
    s.tally = {};
    const d = draws(g, s);
    for (const r of ['abbey', 'healing', 'grave']) expect(d[r] ?? 0, r).toBeGreaterThan(50);
  });

  test('一度決まった頂は変わらない', () => {
    const g = newGame();
    const s = withKind(g, 'farm');
    const p = Peak.choosePeak(g, s);
    s.raidsSurvived = 999;
    tally(s, 'burials', 999);
    expect(Peak.choosePeak(g, s)).toBe(p);
    expect(Village.tier(g, s).index < 3 || Village.tier(g, s).name === p.name).toBe(true);
    expect(Peak.stageNameOf(s, 3)).toBe(p.name);
  });

  test('頂に届いた知らせには、頂の名前と理由の一行が入る', () => {
    const g = newGame();
    const s = withKind(g, 'stonefort');
    s.raidsSurvived = 7;
    s.peak = { role: 'fort', base: '城塞', name: '城塞', why: '7度の夜襲を越えて、石を積み上げた', day: 1 };
    const t = Village.stageRiseText(s, 2, 3);
    expect(t.head).toBe(`${s.name}は、城塞と呼ばれるようになった`);
    expect(t.body).toContain('石の砦だった所は、いまでは城塞と呼ばれる。7度の夜襲を越えて、石を積み上げた。');
  });
});

describe('頂に名を冠する人（§32）', () => {
  test('役割の記録の三分の一以上を担って亡くなった人の名を冠する', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    const [p] = addAdults(g, s, 1);
    tally(s, 'heals', 12);
    work(p, 'heals', 5);
    // 生きている間は名を冠さない。
    expect(Peak.honoree(g, s, 'healing')).toBeUndefined();
    Residents.die(g, p, '老衰');
    expect(Peak.honoree(g, s, 'healing')).toBe(p);
    s.peak = undefined;
    // 施療の重みを大きくし（その人の働きも同じだけ）、施療院が選ばれるまで引き直す。
    tally(s, 'heals', 200);
    work(p, 'heals', 100);
    let pk = Peak.choosePeak(g, s);
    for (let i = 0; i < 50 && pk.role !== 'healing'; i++) { s.peak = undefined; pk = Peak.choosePeak(g, s); }
    expect(pk.role).toBe('healing');
    expect(pk.name).toBe(`${p.name}の施療院`);
  });

  test('三分の一に届かない・数が少なすぎる時は、名を冠さない', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    const [a, b] = addAdults(g, s, 2);
    tally(s, 'heals', 30);
    work(a, 'heals', 9);
    Residents.die(g, a, '老衰');
    expect(Peak.honoree(g, s, 'healing')).toBeUndefined();
    // 一人で全部を担っても、数が少なすぎれば付けない（別の世界で）。
    const g2 = newGame();
    const s2 = withKind(g2, 'abbey');
    const [c] = addAdults(g2, s2, 1);
    tally(s2, 'heals', 2);
    work(c, 'heals', 2);
    Residents.die(g2, c, '老衰');
    expect(Peak.honoree(g2, s2, 'healing')).toBeUndefined();
    void b;
  });

  test('砦は、夜に集落を守って倒れた騎士・見張り（古い順の一人目）の名を冠する', () => {
    const g = newGame();
    const s = fencedOf(g);
    const w = g.rOf(s).find((r) => r.job === 'watchman')!;
    jumpToDusk(g);
    w.x = s.gates[0].x; w.y = s.gates[0].y;
    Residents.die(g, w, '屍者に襲われた');
    expect(s.watchFell?.map((o) => o.name)).toEqual([w.name]);
    expect(s.swords).toEqual([]);
    expect(Peak.honoree(g, s, 'fort')).toBe(w);
  });

  test('司祭が弔う・治すと、その人の働きに数える', () => {
    const g = newGame();
    const s = fencedOf(g);
    const priest = g.rOf(s).find((r) => r.job === 'priest')!;
    tally(s, 'burials', 1, priest);
    expect(priest.work?.burials).toBe(1);
    void Keepsakes;
  });
});
