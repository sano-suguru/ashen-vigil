// 生まれのくじ（設計書 §26 A）：どの生まれも世界の中の本当の人と集落の上に置かれ、乗り移った主人公として遊べる。
import { beforeAll, describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { Rng } from '../../src/core/rng';
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Oath from '../../src/game/oath';
import * as Events from '../../src/game/events';
import type { BirthKind } from '../../src/game/types';
import { SEED, run, toDusk, newGame, addAdults, reload } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import { RECORDS_KEY } from '../../src/game/constants';
import { B_SWAMP, B_HIGH, B_FARM } from '../../src/world/terrain';
import { AGE_DAYS } from '../../src/game/time';

const KINDS = Object.keys(Birth.BIRTHS) as Exclude<BirthKind, 'legacy'>[];

function born(kind: BirthKind | 'lottery', seed = SEED, first = false): Game {
  return new Game(seed, undefined, { birth: kind, first });
}

describe('生まれ（§26 A）', () => {
  test.each(KINDS.filter((k) => k !== 'foundling'))('%s：世界の集落に置かれ、主人公として乗り移っている', (kind) => {
    const g = born(kind);
    const r = Hero.heroOf(g)!;
    expect(r, '主人公がいない').toBeDefined();
    expect(r.alive).toBe(true);
    expect(r.birth).toBe(kind);
    expect(g.body.rid).toBe(r.id);
    const s = g.settlement(r.sid)!;
    expect(s && !s.fallen).toBe(true);
    expect(Hero.sworn(g)).toBe(false);
    // 年齢もくじ（§33 の 21）。子どもとして始まる人生はない。
    expect(r.age).toBeGreaterThanOrEqual(15);
    expect(r.age).toBeLessThanOrEqual(['priest', 'pioneer', 'infected'].includes(kind) ? 19 : 40);
    expect(g.body.maxHp).toBe(60);
    // 最初の集落には、誓いを立てた騎士がいる。
    expect(Oath.knightsOf(g, g.settlements[0]).length).toBeGreaterThan(0);
    // 幼いころの物語が記録に残る。
    expect(r.record.some((n) => n.text.includes('初めて歩いた'))).toBe(true);
    // 一日を越せる（壊れない）。
    run(g, 60);
    expect(g.settlements.some((s) => !s.fallen)).toBe(true);
  });

  test('両親がそろう生まれは、若ければその集落の夫婦の子になる。親が生きていられない年なら、両親はもう亡くなっている', () => {
    for (const kind of Birth.GENTLE) {
      const g = born(kind);
      const young = Birth.realize(g, kind as 'farmer', 16, new Rng(5));
      const [f, m] = young.parents.map((id) => g.resident(id));
      expect(f?.alive && m?.alive, `${kind}：両親がそろっていない`).toBe(true);
      expect(f!.sid).toBe(young.sid);
      expect(f!.spouseId).toBe(m!.id);
      expect(f!.children).toContain(young.id);
      expect([f!.job, m!.job]).toContain(kind);
      expect(young.job).toBe(kind);
      const old = Birth.realize(g, kind as 'farmer', 34, new Rng(6));
      const ps = old.parents.map((id) => g.resident(id)).filter((p) => !!p);
      expect(ps.length).toBe(2);
      for (const p of ps) {
        expect(p!.alive).toBe(false);
        expect(p!.deathDay!).toBeLessThan(g.clock.day);
        expect(p!.age).toBeLessThanOrEqual(42);
      }
      expect(old.record.some((n) => n.text.includes('生まれた'))).toBe(true);
    }
  });

  test('「農夫の子」は、農夫の親が母の側でも農夫の家の仕事を継ぐ', () => {
    const g = born('farmer');
    const s = g.settlements[0];
    const dad = g.makeResident(s.id, 'm', 40, 'gatherer', 'founder', s.x, s.y);
    const mom = g.makeResident(s.id, 'f', 38, 'farmer', 'founder', s.x, s.y);
    const kid = g.makeResident(s.id, 'f', 16, 'none', 'born', s.x, s.y);
    kid.parents = [dad.id, mom.id];
    kid.birth = 'farmer';
    expect(Events.familyJob(g, kid)).toBe('farmer');
    // 生まれの名がなければ、これまで通り生きている父の仕事。
    kid.birth = undefined;
    expect(Events.familyJob(g, kid)).toBe('gatherer');
  });

  test('孤児・徒弟の親は始まる前の歴史で亡くなっていて、亡骸は残らない', () => {
    for (const kind of ['orphan', 'apprentice'] as const) {
      const g = born(kind);
      const r = Hero.heroOf(g)!;
      const ps = r.parents.map((id) => g.resident(id)).filter((p) => !!p);
      expect(ps.length).toBeGreaterThan(0);
      for (const p of ps) {
        expect(p!.alive).toBe(false);
        expect(p!.deathDay!).toBeLessThanOrEqual(0);
      }
      expect(g.corpses.some((c) => ps.some((p) => p!.id === c.rid))).toBe(false);
    }
  });

  test('感染者の子：親の一人が感染していて、薬草がなければ三日目の夕暮れに死ぬ', () => {
    const g = born('infected');
    const r = Hero.heroOf(g)!;
    const sick = r.parents.map((id) => g.resident(id)).find((p) => p?.infectedDay != null);
    expect(sick).toBeDefined();
    expect(r.stigmaUntil!).toBeGreaterThan(g.clock.day);
  });

  test('開拓者の子は、柵のない野営地に生まれる', () => {
    const g = born('pioneer');
    const s = g.settlement(Hero.heroOf(g)!.sid)!;
    expect(g.bOf(s).some((b) => b.type === 'palisade')).toBe(false);
  });

  test('名のある騎士の末裔は、歴史の騎士の名を受け継ぐ', () => {
    const g = born('scion');
    const r = Hero.heroOf(g)!;
    expect(g.world.history.knights.some((k) => k.name === r.lineage)).toBe(true);
  });

  test('最初の一生は穏やかな生まれだけを引く。くじは偏りを持って、まれな生まれも出る', () => {
    const g = born('farmer');
    const firsts = new Set<string>(), any = new Map<string, number>();
    const rng = new Rng(9);
    for (let i = 0; i < 400; i++) firsts.add(Birth.draw(g, rng, true));
    for (let i = 0; i < 3000; i++) { const k = Birth.draw(g, rng, false); any.set(k, (any.get(k) ?? 0) + 1); }
    for (const k of firsts) expect(Birth.GENTLE).toContain(k);
    expect(firsts.size).toBeGreaterThanOrEqual(3);
    // よくある生まれは、たまにの生まれより出やすい。
    expect(any.get('farmer')!).toBeGreaterThan(any.get('orphan')! * 1.4);
    expect(any.get('scion') ?? 0).toBeGreaterThan(0);
  });

  test('始まりに選べる生まれは、くじの生まれのすべてと既定の騎士とくじ。知らない生まれは選べない（開発の ?birth= とツールの --birth=）', () => {
    expect([...Birth.START_BIRTHS].sort()).toEqual([...KINDS, 'knight', 'lottery'].sort());
    for (const k of Birth.START_BIRTHS) expect(Birth.isStartBirth(k)).toBe(true);
    for (const k of ['bound', 'legacy', '', 'Farmer']) expect(Birth.isStartBirth(k)).toBe(false);
  });

  test('生まれのくじに「生まれつき縛られた者」はない。くじで最初から騎士として生まれることはない（§29）', () => {
    expect(Object.keys(Birth.BIRTHS)).not.toContain('bound');
    const g = born('farmer');
    const rng = new Rng(3);
    for (let i = 0; i < 500; i++) {
      const k = Birth.draw(g, rng, false);
      expect(k).not.toBe('bound');
    }
    for (const seed of [1, 2, 3]) expect(Hero.sworn(born('lottery', seed))).toBe(false);
  });

  test('同じ季節の子を、ほかの集落から選ぶ', () => {
    const g = born('farmer');
    const r = Hero.heroOf(g)!;
    expect(g.life.peers.length).toBeGreaterThanOrEqual(1);
    for (const id of g.life.peers) {
      const p = g.resident(id)!;
      expect(p.id).not.toBe(r.id);
      expect(Math.abs(p.age - r.age)).toBeLessThanOrEqual(1);
    }
  });

  test('くじを引いた世界も、夜を越せる', () => {
    const g = born('lottery', SEED + 7, true);
    toDusk(g);
    expect(g.settlements.some((s) => !s.fallen)).toBe(true);
  });
});

describe('生まれる前に亡くなった人の死に方（§15 の 5）', () => {
  const ALL: Birth.PastCause[] = ['疫病で死んだ', '夜の襲撃で死んだ', '冬を越せずに死んだ'];
  const tally = (g: Game, s: Game['settlements'][number], yearsAgo = 6) => {
    const rng = new Rng(11), c: Record<string, number> = {};
    for (let i = 0; i < 600; i++) { const k = Birth.pastCause(g, s, yearsAgo, rng, ALL); c[k] = (c[k] ?? 0) + 1; }
    return c;
  };

  test('沼の集落は疫病、高地の集落は冬で亡くなった人が多い（土地と同じ歴史から選ぶ）', () => {
    const g = newGame();
    const s = g.home, biome = s.biome;
    s.biome = B_FARM;
    const farm = tally(g, s);
    s.biome = B_SWAMP;
    const swamp = tally(g, s);
    s.biome = B_HIGH;
    const high = tally(g, s);
    s.biome = biome;
    expect(swamp['疫病で死んだ']).toBeGreaterThan(farm['疫病で死んだ'] * 1.4);
    expect(high['冬を越せずに死んだ']).toBeGreaterThan(farm['冬を越せずに死んだ'] * 1.4);
  });

  test('その頃にその集落で本当に亡くなった人がいれば、同じ死に方が多くなる', () => {
    const g = newGame();
    const s = g.home;
    const before = tally(g, s, 3);
    // 三年ほど前に、この集落で二人が飢えて死んだことにする。
    for (const r of addAdults(g, s, 2)) { r.alive = false; r.deathDay = g.clock.day - 3 * AGE_DAYS; r.deathCause = '飢えて死んだ'; }
    const after = tally(g, s, 3);
    expect(after['冬を越せずに死んだ']).toBeGreaterThan(before['冬を越せずに死んだ'] * 1.5);
  });

  test('その頃の本当の死に方を正しく読む：夜襲で襲われたのは夜の襲撃、感染に蝕まれたのは噛まれて', () => {
    const POOL: Birth.PastCause[] = ['疫病で死んだ', '夜の襲撃で死んだ', '冬を越せずに死んだ', '噛まれて死んだ'];
    const count = (cause: string) => {
      const gg = newGame();
      for (const r of addAdults(gg, gg.home, 3)) { r.alive = false; r.deathDay = gg.clock.day - 3 * AGE_DAYS; r.deathCause = cause; }
      const rng = new Rng(5), c: Record<string, number> = {};
      for (let i = 0; i < 600; i++) { const k = Birth.pastCause(gg, gg.home, 3, rng, POOL); c[k] = (c[k] ?? 0) + 1; }
      return c;
    };
    const raid = count('夜襲で屍者に襲われた'), bite = count('感染に蝕まれた');
    expect(raid['夜の襲撃で死んだ']).toBeGreaterThan(raid['噛まれて死んだ'] ?? 0);
    expect(bite['噛まれて死んだ']).toBeGreaterThan(bite['疫病で死んだ'] ?? 0);
  });

  test('産褥で亡くなるのは、起こりうる者の死に方に入れた時だけ', () => {
    const g = newGame();
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) expect(Birth.pastCause(g, g.home, 2, rng, ALL)).not.toBe('産褥で死んだ');
  });
});

describe('生まれの候補（§26 A）', () => {
  /** 候補を待つ世界（主人公はまだいない）。 */
  function waiting(seed = SEED, first = false): Game {
    return new Game(seed, undefined, { birth: 'choose', first });
  }

  test('候補を待つ世界には、まだ主人公がいない', () => {
    const g = waiting();
    expect(Hero.heroOf(g)).toBeUndefined();
    expect(g.life.lives).toEqual([]);
  });

  test('候補を作っても世界は変わらず、何度作っても同じ顔ぶれになる', () => {
    const g = waiting();
    const before = JSON.stringify(g.save());
    const a = Birth.firstCandidates(g);
    expect(JSON.stringify(g.save())).toBe(before);
    const b = Birth.firstCandidates(g);
    expect(b.map((c) => c.card)).toEqual(a.map((c) => c.card));
  });

  test('候補は三、四人で、向きが重ならないように出る。務めは向きに合う', () => {
    for (const seed of [SEED, 7, 21]) {
      const cs = Birth.firstCandidates(waiting(seed));
      expect(cs.length).toBeGreaterThanOrEqual(3);
      expect(cs.length).toBeLessThanOrEqual(4);
      expect(new Set(cs.map((c) => c.lean)).size).toBeGreaterThanOrEqual(3);
      for (const c of cs) {
        if (c.lean === 'fight') expect(c.job).toBe(c.kind === 'apprentice' ? undefined : 'watchman');
        if (c.lean === 'carry') expect(c.job).toBe('peddler');
        if (c.lean === 'rite' && c.job) expect(['gravekeeper', 'exorcist', 'bellringer', 'priest']).toContain(c.job);
      }
    }
  });

  test('選んだ候補は、見せた人と同じ人として生まれ、主人公になる', () => {
    const g = waiting();
    const cs = Birth.firstCandidates(g);
    const c = cs[cs.length - 1];
    const r = Birth.beginAs(g, c);
    expect(Hero.heroOf(g)).toBe(r);
    expect(r.name).toBe(c.card.name);
    expect(r.sid).toBe(c.sid);
    expect(Math.floor(r.age)).toBe(c.card.age);
    expect(r.birth).toBe(c.kind);
    if (c.job) expect(r.job).toBe(c.job);
    expect(g.life.lives).toEqual([r.id]);
  });

  test('初めて遊ぶ時は、よくある生まれだけ。村を育てる向きの一人に、柵と騎士のいる集落で印が付く', () => {
    for (const seed of [SEED, 7, 21]) {
      const g = waiting(seed, true);
      const cs = Birth.firstCandidates(g);
      expect(cs.every((c) => c.card.rarity === 'common')).toBe(true);
      expect(cs.every((c) => c.age >= 18 && c.age <= 25)).toBe(true);
      const marked = cs.filter((c) => c.mark);
      expect(marked.length).toBe(1);
      expect(marked[0].lean).toBe('tend');
      const s = g.settlement(marked[0].sid)!;
      expect(Oath.knightsOf(g, s).length).toBeGreaterThan(0);
      expect(g.bOf(s).some((b) => b.type === 'palisade' && b.progress >= 1)).toBe(true);
    }
  });

  describe('二度目からの候補', () => {
    // 二つの検査で重なるシード 1〜6 は一度だけ引く。ゲームや候補の代わりに、画面ごとの数だけを残す。
    function count(seed: number) {
      const cs = Birth.firstCandidates(waiting(seed));
      return {
        people: cs.length,
        names: new Set(cs.map((c) => c.card.name)).size,
        odd: cs.filter((c) => c.card.rarity !== 'common').length,
        marked: cs.some((c) => c.mark),
      } as const;
    }

    let firstSix: readonly ReturnType<typeof count>[];
    beforeAll(() => { firstSix = Array.from({ length: 6 }, (_, i) => count(i + 1)); });

    test('たまに・まれな生まれは、一つの画面に一人まで。二度目からは時々混ざる', () => {
      let odd = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const screen = firstSix[seed - 1] ?? count(seed);
        expect(screen.odd, `シード ${seed}`).toBeLessThanOrEqual(1);
        expect(screen.marked, `シード ${seed}`).toBe(false);
        odd += screen.odd;
      }
      expect(odd).toBeGreaterThan(0);
      expect(odd).toBeLessThan(12);
    });

    test('候補どうしで名前が重ならない', () => {
      for (const [i, screen] of firstSix.entries()) expect(screen.names, `シード ${i + 1}`).toBe(screen.people);
    });
  });

  test('長く続いた世界（記録の一覧が上限まで埋まった）でも、候補を作ると世界は元のまま', () => {
    const g = born('infected');
    for (let i = 0; i < 260; i++) g.addLog(`古い出来事${i}`);
    Residents.die(g, Hero.heroOf(g)!, '老衰');
    const before = JSON.stringify(g.save());
    Birth.laterCandidates(g);
    expect(JSON.stringify(g.save())).toBe(before);
  });

  test('候補を待つ間（主人公がまだいない）は保存しない', () => {
    const g = waiting();
    const n = g.persists;
    g.persist();
    expect(g.persists).toBe(n);
  });

  test('死んだ後の「生まれを選ぶ誰か」の候補は、読み込み直しても同じ。選ぶと一生が続く', () => {
    const g = born('farmer');
    const dead = Hero.heroOf(g)!;
    Residents.die(g, dead, '老衰');
    expect(g.lifeOver).not.toBeNull();
    const a = Birth.laterCandidates(g);
    expect(a.length).toBeGreaterThanOrEqual(3);
    const b = Birth.laterCandidates(reload(g));
    expect(b.map((c) => c.card)).toEqual(a.map((c) => c.card));
    const r = Birth.beginAs(g, a[0]);
    expect(g.lifeOver).toBeNull();
    expect(Hero.heroOf(g)).toBe(r);
    expect(g.life.lives).toEqual([dead.id, r.id]);
    expect(r.name).toBe(a[0].card.name);
  });

  test('くじで始める世界（画面のないツール）は、候補の一人として生まれる', () => {
    const g = born('lottery');
    const r = Hero.heroOf(g)!;
    expect(r).toBeDefined();
    const cs = Birth.firstCandidates(waiting());
    expect(cs.map((c) => c.card.name)).toContain(r.name);
  });
});

describe('生まれの候補：レビューで見つかったこと', () => {
  test('落ち着いた集落が無く、野営地だけが残った世界でも、候補が出る', () => {
    const g = born('farmer');
    const live = g.settlements.filter((s) => !s.fallen && !s.holy);
    const camp = live[live.length - 1];
    for (const s of live) if (s !== camp) s.fallen = true;
    for (const b of g.bOf(camp)) if (b.type === 'palisade' || b.type === 'house') b.progress = 0.5;
    Residents.die(g, Hero.heroOf(g)!, '老衰');
    expect(Birth.laterCandidates(g).length).toBeGreaterThan(0);
  });

  test('世界の一日目に選んだ候補の集落は、細かく動かす集落に入り、一日目の知らせはその集落の言葉になる', () => {
    const g = new Game(SEED, undefined, { birth: 'choose' });
    const cs = Birth.firstCandidates(g);
    const c = cs.find((o) => o.sid !== 0) ?? cs[0];
    const r = Birth.beginAs(g, c);
    expect(g.detailed.has(r.sid)).toBe(true);
    const s = g.settlement(r.sid)!;
    const want = r.sid === 0 ? `${s.name}の生き残りは` : `${s.name}の朝。`;
    expect(g.log.some((e) => e.text.includes(want))).toBe(true);
  });
});

describe('生まれの候補：レビュー2回目で見つかったこと', () => {
  test('集落が一つしか残らず、置ける向きが一つでも、候補は三人出る', () => {
    const g = born('farmer');
    const live = g.settlements.filter((s) => !s.fallen && !s.holy);
    const last = live[live.length - 1];
    for (const s of live) if (s !== last) s.fallen = true;
    for (const b of g.bOf(last)) if (b.type === 'palisade' || b.type === 'chapel' || b.type === 'graveplot') b.progress = 0.5;
    Residents.die(g, Hero.heroOf(g)!, '老衰');
    expect(Birth.laterCandidates(g).length).toBeGreaterThanOrEqual(3);
  });

  test('候補を作っても、住民が持つ物（務め・旅）は同じ物のまま', () => {
    const g = born('farmer');
    Residents.die(g, Hero.heroOf(g)!, '老衰');
    const held = g.residents.filter((r) => r.alive && r.task).map((r) => [r, r.task] as const);
    expect(held.length).toBeGreaterThan(0);
    Birth.laterCandidates(g);
    for (const [r, t] of held) expect(r.task).toBe(t);
  });
});

describe('生まれの候補：レビュー3回目で見つかったこと', () => {
  test('生まれで集落が決まる型（開拓者の子）も、候補を作る時に決めた集落に置く', () => {
    const g = born('farmer');
    const camps = g.settlements.filter((s) => !s.fallen && !s.holy && g.bOf(s).filter((b) => b.type === 'house' && b.progress >= 1).length <= 1 && !g.bOf(s).some((b) => b.type === 'palisade' && b.progress >= 1));
    expect(camps.length).toBeGreaterThan(1);
    const want = camps[camps.length - 1];
    const r = Birth.realize(g, 'pioneer', 16, new Rng(5), { sid: want.id });
    expect(r.sid).toBe(want.id);
  });

  test('前の世界から託された記録は、候補を選んで世界を初めて残すまで手放さない', () => {
    localStorage.setItem(RECORDS_KEY, JSON.stringify({}));
    try {
      const g = new Game(SEED, undefined, { birth: 'choose' });
      expect(localStorage.getItem(RECORDS_KEY)).not.toBeNull();
      Birth.beginAs(g, Birth.firstCandidates(g)[0]);
      g.persist();
      expect(localStorage.getItem(RECORDS_KEY)).toBeNull();
    } finally {
      localStorage.clear();
    }
  });
});
