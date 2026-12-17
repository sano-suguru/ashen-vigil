// 年代記から作るこれまで（設計書 §33 の 31・C3）：二度目からの人生の子ども時代を、遊んでいる間に本当に起きたことから組み立てる。
// 選ぶ順は 家族 → 前の主人公の行い → 自分の集落 → 世界。一つの年に一つ、上限まで。15 歳で始まる人生は成人の場面から。
import * as Miasma from '../../src/game/miasma';
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Milestones from '../../src/game/milestones';
import * as Review from '../../src/game/review';
import { AGE_DAYS } from '../../src/game/time';
import { newGame, addAdults } from '../helpers/game';

/** 前の主人公（父）と、その子（これから続ける人）。子は世界の一日目より前に生まれている。 */
function family(g: Game): { hero: Resident; kid: Resident } {
  const hero = Hero.heroOf(g)!;
  const [kid] = addAdults(g, g.home, 1);
  kid.parents = [hero.id, null];
  hero.children.push(kid.id);
  kid.bornDay = 1 - 16 * AGE_DAYS;
  kid.age = 16;
  return { hero, kid };
}

/** 世界の n 日目に、その年の名前の候補（集落が落ちた）を足す。 */
function fell(g: Game, day: number, name: string): void {
  g.yearMarks.push({ day, rank: 1, text: `${name}が落ちた` });
}

describe('年代記から作るこれまで（§33 の 31）', () => {
  test('前の主人公の行いが、続き柄で思い出に出る', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    const site = g.world.sites[0];
    g.deeds.push({ kind: 'altar', day: 20, site: site.id, hero: { rid: hero.id, name: hero.name, knight: false } });
    const m = Birth.memories(g, kid);
    expect(m.some((l) => l.text === `父の${hero.name}が、${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}。`)).toBe(true);
  });

  test('縁のない前の主人公は、名前（騎士なら「騎士◯◯」）で出る', () => {
    const g = newGame();
    const { hero } = family(g);
    const [other] = addAdults(g, g.home, 1);
    other.bornDay = 1 - 20 * AGE_DAYS;
    other.age = 20;
    g.clock.day = 40;
    const site = g.world.sites[0];
    g.deeds.push({ kind: 'altar', day: 20, site: site.id, hero: { rid: hero.id, name: hero.name, knight: true } });
    expect(Birth.memories(g, other).some((l) => l.text === `騎士${hero.name}が、${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}。`)).toBe(true);
  });

  test('同じ年なら、家族の出来事が世界の出来事より先に選ばれる', () => {
    const g = newGame();
    const { kid } = family(g);
    const [sib] = addAdults(g, g.home, 1);
    sib.parents = [...kid.parents];
    sib.bornDay = kid.bornDay! + AGE_DAYS;
    g.clock.day = 60;
    sib.alive = false;
    sib.deathDay = 30;
    sib.deathCause = '屍者に襲われた';
    fell(g, 30, '灰原村');
    const m = Birth.memories(g, kid);
    expect(m.some((l) => l.text.startsWith(`${sib.sex === 'm' ? '弟' : '妹'}の${sib.name}が死んだ`))).toBe(true);
    expect(m.some((l) => l.text === '灰原村が落ちた。')).toBe(false);
  });

  test('一つの年に一つ、上限の行数まで（どの人にもある行は別）', () => {
    const g = newGame();
    const { kid } = family(g);
    g.clock.day = 1 + 15 * AGE_DAYS;
    kid.bornDay = 1 - 1 * AGE_DAYS;
    kid.age = 16;
    for (let y = 0; y < 14; y++) fell(g, 2 + y * AGE_DAYS, `町${y}`);
    fell(g, 3, '同じ年の町');
    const m = Birth.memories(g, kid);
    // 数えるのは選ばれる行（世界の出来事）だけ。生まれを形作る行はいつも残る。
    const counted = m.filter((l) => l.text.endsWith('が落ちた。'));
    expect(counted.length).toBeLessThanOrEqual(8);
    const ages = counted.map((l) => l.age);
    expect(new Set(ages).size).toBe(ages.length);
  });

  test('自分の集落が育ったことも、思い出に出る', () => {
    const g = newGame();
    const { kid } = family(g);
    g.clock.day = 40;
    g.home.stages.push({ day: 25, i: 1 });
    expect(Birth.memories(g, kid).some((l) => l.text === `${g.home.name}に、柵が巡った。`)).toBe(true);
  });

  test('世界の一日目からある集落は、思い出の中で「開かれた」とは言わない', () => {
    const g = newGame();
    const { kid } = family(g);
    g.home.foundedDay = 1;
    g.clock.day = 40;
    expect(Birth.memories(g, kid).some((l) => l.text === `${g.home.name}が開かれた。`)).toBe(false);
    g.home.foundedDay = 20;
    expect(Birth.memories(g, kid).some((l) => l.text === `${g.home.name}が開かれた。`)).toBe(true);
  });

  test('同じ年の行は、起きた順に並ぶ（「昨夜」の行は、その年の最後）', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    kid.birth = 'infected';
    g.clock.day = 40;
    const site = g.world.sites[0];
    g.deeds.push({ kind: 'altar', day: 20, site: site.id, hero: { rid: hero.id, name: hero.name, knight: false } });
    const m = Birth.memories(g, kid);
    const deed = m.findIndex((l) => /を(砕いた|鎮めた)。$/.test(l.text));
    const bitten = m.findIndex((l) => l.text.startsWith('昨夜、親が屍者に噛まれた'));
    expect(deed).toBeGreaterThanOrEqual(0);
    expect(m[deed].age).toBe(m[bitten].age);
    expect(deed).toBeLessThan(bitten);
  });

  test('続き柄：祖父母・兄弟・子', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    const [grand, sis, baby] = addAdults(g, g.home, 3);
    hero.parents = [grand.id, null];
    sis.parents = [hero.id, null];
    sis.bornDay = kid.bornDay! - AGE_DAYS;
    kid.children = [baby.id];
    expect(Birth.kinLabel(g, kid, grand)).toBe(grand.sex === 'm' ? '祖父' : '祖母');
    expect(Birth.kinLabel(g, kid, sis)).toBe(sis.sex === 'm' ? '兄' : '姉');
    expect(Birth.kinLabel(g, kid, baby)).toBe(baby.sex === 'm' ? '息子' : '娘');
  });

  test('生まれを形作る行は、同じ年に家族の出来事があっても消えない', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    kid.birth = 'apprentice';
    const [sib] = addAdults(g, g.home, 1);
    sib.parents = [...kid.parents];
    hero.children.push(sib.id);
    sib.bornDay = kid.bornDay! + 6 * AGE_DAYS;
    sib.age = 10;
    g.clock.day = 40;
    const m = Birth.memories(g, kid);
    expect(m.some((l) => l.text.startsWith('鍛冶屋に預けられた'))).toBe(true);
    expect(m.some((l) => l.text === `${sib.sex === 'm' ? '弟' : '妹'}の${sib.name}が生まれた。`)).toBe(true);
  });

  test('直前に死んだ親（前の主人公）の死も出る', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    hero.alive = false;
    hero.deathDay = 39;
    hero.deathCause = '屍者に襲われた';
    const m = Birth.memories(g, kid);
    expect(m.filter((l) => l.text === `父の${hero.name}が死んだ。屍者に襲われた。`).length).toBe(1);
    // 行の年は、いまの年齢を越えない（年の半ばを過ぎていても）。
    kid.bornDay! -= Math.floor(AGE_DAYS * 0.7);
    expect(Math.max(...Birth.memories(g, kid).map((l) => l.age))).toBeLessThanOrEqual(Math.floor(kid.age));
  });

  test('一つになる前の子には、思い出がない', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    kid.bornDay = 40 - Math.floor(AGE_DAYS * 0.3);
    kid.age = 0;
    g.deeds.push({ kind: 'altar', day: 39, site: g.world.sites[0].id, hero: { rid: hero.id, name: hero.name, knight: false } });
    expect(Birth.memories(g, kid)).toEqual([]);
  });

  test('続ける人の記録にも、これまでが残る', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    const site = g.world.sites[0];
    g.deeds.push({ kind: 'altar', day: 20, site: site.id, hero: { rid: hero.id, name: hero.name, knight: false } });
    Review.continueAs(g, hero, kid);
    expect(kid.record.some((e) => e.text === `父の${hero.name}が、${Miasma.sourceTitle(site)}を${Miasma.quell(site).did}。`)).toBe(true);
  });

  test('世界で暮らしてきた人を継ぐと、これまでは本当に記した行と年の順に並び、本当の務めと食い違う行は入らない', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    kid.job = 'knight';
    kid.record = [];
    g.note(kid, `${hero.name}と同じ季節に生まれた。`);
    g.note(kid, '大工の務めを負った。');
    Review.continueAs(g, hero, kid);
    const ages = kid.record.map((e) => e.age ?? 0);
    expect(ages).toEqual([...ages].sort((a, b) => a - b));
    expect(kid.record.some((e) => e.text === '初めて歩いた。')).toBe(true);
    expect(kid.record.some((e) => e.text.endsWith('の務めについた。'))).toBe(false);
  });

  test('世界で育った人を継いでも、本当に記した「初めて」の行は重ならない', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    g.clock.day = 40;
    kid.record = [{ day: 1, age: 2, text: '初めての言葉は「母さん」だった。' }];
    kid.firsts = ['word'];
    Review.continueAs(g, hero, kid);
    expect(kid.record.filter((e) => e.text.startsWith('初めての言葉は')).length).toBe(1);
  });

  test('本当に記した家族の生まれと死は、言い方の違う思い出の行と重ならない', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    const [mate, baby] = addAdults(g, g.home, 2);
    kid.spouseId = mate.id;
    mate.spouseId = kid.id;
    kid.children = [baby.id];
    baby.parents = [kid.id, mate.id];
    baby.age = 1;
    baby.bornDay = 20;
    g.clock.day = 40;
    hero.alive = false;
    hero.deathDay = 30;
    hero.deathCause = '屍者に噛まれた';
    kid.record = [{ day: 20, age: 16, text: `子の${baby.name}が生まれた。` }, { day: 30, age: 16, text: `${hero.name}を亡くした。` }];
    Review.continueAs(g, hero, kid);
    expect(kid.record.filter((e) => e.text.includes(`${baby.name}が生まれた`)).length).toBe(1);
    expect(kid.record.filter((e) => e.text.includes(hero.name) && /死んだ|亡くした/.test(e.text)).length).toBe(1);
  });
});

describe('15 歳の人生は成人の節目から（§33 の 22）', () => {
  test('始まった日に 15 歳なら、成人の場面で迎えられる（司祭と、生きている親の名で）', () => {
    const g = newGame();
    const { hero, kid } = family(g);
    kid.age = 15;
    kid.job = 'none';
    g.life.since = g.clock.day;
    expect(Milestones.startsAtAdulthood(kid)).toBe(true);
    const lines = Milestones.comingOfAge(g, kid);
    expect(lines[0]).toContain(`${g.home.name}の聖堂の前に`);
    expect(lines.join('')).toContain(`父の${hero.name}が`);
    // 生まれの問いに答える前に日が変わっても、まだ務めを選んでいなければ成人の場面から（夜明け前に始まった人生）。
    g.life.since = g.clock.day - 1;
    expect(Milestones.startsAtAdulthood(kid)).toBe(true);
    kid.job = 'farmer';
    expect(Milestones.startsAtAdulthood(kid)).toBe(false);
  });
});
