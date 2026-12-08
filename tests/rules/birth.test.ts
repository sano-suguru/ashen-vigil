// 生まれのくじ（設計書 §26 A）：どの生まれも世界の中の本当の人と集落の上に置かれ、乗り移った主人公として遊べる。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { Rng } from '../../src/core/rng';
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Oath from '../../src/game/oath';
import * as Events from '../../src/game/events';
import type { BirthKind } from '../../src/game/types';
import { SEED, run, toDusk, newGame, addAdults } from '../helpers/game';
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

  test('始まりに選べる生まれは、くじの生まれのすべてと既定の騎士とくじ。知らない生まれは選べない（開発の ?birth= と道具の --birth=）', () => {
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
