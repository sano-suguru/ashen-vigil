// 技（設計書 §26 E）：行いで育ち、上がるほど伸びにくい。住民も同じ仕組みで、取れ高と務め選びに効く。
import { describe, expect, test } from 'vitest';
import * as Skills from '../../src/game/skills';
import { Game } from '../../src/game/game';
import * as Residents from '../../src/game/residents';
import * as Flow from '../../src/game/flow';
import * as Hero from '../../src/game/hero';
import { newGame, addAdults } from '../helpers/game';

function fresh(g: Game, job: Parameters<Game['makeResident']>[3] = 'farmer', age = 20) {
  const r = g.makeResident(g.home.id, 'm', age, job, 'founder', g.home.x, g.home.y);
  r.skills = {};
  return r;
}

describe('技の育ち方（§26 E）', () => {
  test('毎日その仕事をすると、20 まで数日・50 は 8 日（年齢で 4 年）ほど・80 は 60 日（年齢で 30 年）ほど', () => {
    const g = newGame();
    const r = fresh(g, 'none');
    const daysTo = (v: number) => {
      r.skills = {};
      let d = 0;
      while (Skills.skill(r, 'farm') < v && d < 1000) { Skills.practice(g, r, 'farm', Skills.YEAR_PRACTICE / 8); d++; }
      return d;
    };
    expect(daysTo(20)).toBeLessThanOrEqual(3);
    expect(daysTo(50)).toBeGreaterThanOrEqual(6);
    expect(daysTo(50)).toBeLessThanOrEqual(10);
    expect(daysTo(80)).toBeGreaterThan(45);
    expect(daysTo(80)).toBeLessThan(110);
  });

  test('上がるほど伸びにくい。一度に長く練習しても、細かく刻んでも同じ', () => {
    const g = newGame();
    const r = fresh(g, 'none');
    Skills.practice(g, r, 'gather', 100);
    const low = Skills.skill(r, 'gather');
    r.skills = { gather: 70 };
    Skills.practice(g, r, 'gather', 100);
    expect(Skills.skill(r, 'gather') - 70).toBeLessThan(low / 5);
    const a = fresh(g, 'none'), b = fresh(g, 'none');
    Skills.practice(g, a, 'build', 3000);
    for (let i = 0; i < 300; i++) Skills.practice(g, b, 'build', 10);
    expect(Skills.skill(a, 'build')).toBeCloseTo(Skills.skill(b, 'build'), 5);
  });

  test('子どもは伸びやすい。老いても伸びにくくはならない（§33 の 18）。職業と生まれで伸びやすい技・伸びにくい技がある', () => {
    const g = newGame();
    const child = fresh(g, 'none', 10), adult = fresh(g, 'none', 30), old = fresh(g, 'none', 41);
    old.greyDay = g.clock.day;
    expect(Skills.aptitude(child, 'farm')).toBeGreaterThan(Skills.aptitude(adult, 'farm'));
    expect(Skills.aptitude(old, 'farm')).toBe(Skills.aptitude(adult, 'farm'));
    const smith = fresh(g, 'blacksmith');
    expect(Skills.aptitude(smith, 'smith')).toBeGreaterThan(Skills.aptitude(smith, 'hunt'));
    smith.birth = 'apprentice';
    expect(Skills.aptitude(smith, 'smith')).toBeCloseTo(1.5 * 1.5);
  });

  test('30 と 60 を越えると、できることが増えたと記録に残る', () => {
    const g = newGame();
    const r = fresh(g, 'none');
    r.skills = { carry: 29.9 };
    Skills.practice(g, r, 'carry', 50);
    expect(r.record.some((n) => n.text.includes('「運ぶ」の技が身についてきた'))).toBe(true);
  });

  test('住民は毎朝、務めの技を磨く。子どもは家の仕事を手伝って覚える', () => {
    const g = newGame();
    const r = fresh(g, 'farmer');
    const kid = g.makeResident(g.home.id, 'f', 8, 'none', 'born', g.home.x, g.home.y);
    kid.parents = [r.id, null];
    Skills.daily(g);
    expect(Skills.skill(r, 'farm')).toBeGreaterThan(0);
    expect(Skills.skill(kid, 'farm')).toBeGreaterThan(0);
    // 主人公は自分の行いで磨くので、朝には伸びない。
    const hero = g.resident(g.heroRid)!;
    const before = Skills.skill(hero, 'fight');
    Skills.daily(g);
    expect(Skills.skill(hero, 'fight')).toBe(before);
  });

  test('始まりの住民は、年齢と務めの分だけ技を持っている（若い働き手より古参が上）', () => {
    const g = newGame();
    const young = g.makeResident(g.home.id, 'm', 18, 'farmer', 'founder', 0, 0);
    const old = g.makeResident(g.home.id, 'm', 40, 'farmer', 'founder', 0, 0);
    expect(Skills.skill(old, 'farm')).toBeGreaterThan(Skills.skill(young, 'farm'));
    expect(Skills.skill(young, 'farm')).toBeGreaterThan(20);
  });

  test('技は取れ高に効く', () => {
    expect(Skills.yieldMul({ skills: { farm: 90 } } as never, 'farm')).toBeGreaterThan(Skills.yieldMul({ skills: { farm: 10 } } as never, 'farm'));
  });

  test('欠けた大事な務めには、その技の一番高い人が回される', () => {
    const g = newGame();
    const s = g.home;
    for (const r of g.rOf(s).filter((o) => o.job === 'carpenter')) r.job = 'farmer';
    const [a, b] = addAdults(g, s, 2);
    a.job = 'gatherer'; b.job = 'gatherer';
    a.skills = { build: 10 }; b.skills = { build: 60 };
    Residents.assignJobs(g, s);
    expect(b.job).toBe('carpenter');
    expect(a.job).toBe('gatherer');
  });
});

describe('連れ合いの申し込み', () => {
  test('受けてもらえる見込みは技によらず、怖がられている時と墓守の時に下がる', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    const base = Flow.acceptChance(g, r);
    r.skills = { ...r.skills, fight: 100, carry: 100 };
    expect(Flow.acceptChance(g, r)).toBe(base);
    r.stigmaUntil = g.clock.day + 3;
    expect(Flow.acceptChance(g, r)).toBeLessThan(base);
    r.stigmaUntil = undefined;
    r.job = 'gravekeeper';
    expect(Flow.acceptChance(g, r)).toBeLessThan(base);
  });

  test('技の一覧に「話す」はない（話しかけて上げる技は置かない。§26 E）', () => {
    expect(Skills.SKILLS).toHaveLength(9);
    expect(Object.values(Skills.SKILL_NAMES)).not.toContain('話す');
  });
});
