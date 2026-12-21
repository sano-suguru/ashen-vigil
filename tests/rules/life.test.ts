// 死と一生の振り返り、別の誰かとして続ける（設計書 §26 C）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Review from '../../src/game/review';
import * as Flow from '../../src/game/flow';
import * as Residents from '../../src/game/residents';
import * as Birth from '../../src/game/birth';
import { Rng } from '../../src/core/rng';
import { seasonOf, seasonStart, seasonDays, dayOf } from '../../src/game/time';
import { hurtBody } from '../../src/game/body';
import { noRaids, jumpToDusk, jumpToDawn, toDawn, toDay, fencedOf, knightOf, teleport, newGame } from '../helpers/game';
import * as Life from '../../src/game/life';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import * as UndeadSys from '../../src/game/undead';

/** 主人公を屍者の一撃で倒し、倒れ伏したところへもう一撃（§45：体力が尽きるとまず倒れ伏し、倒れている間に打たれると死ぬ）。 */
function knockDown(g: Game): void {
  g.body.hp = 1;
  g.body.invulnT = 0;
  g.body.blocking = false;
  hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
  hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
}

function commoner(birth: 'farmer' | 'orphan' = 'farmer'): Game {
  const g = new Game(12345, undefined, { birth });
  noRaids(g);
  return g;
}

/** 主人公を大人にして、家族を持たせる。 */
function grownWithFamily(g: Game) {
  const r = Hero.heroOf(g)!;
  r.age = 40;
  const s = g.settlement(r.sid)!;
  const sp = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 38, 'gatherer', 'founder', r.x, r.y);
  Flow.marry(g, r, sp);
  const kid = g.makeResident(s.id, 'm', 16, 'hunter', 'born', r.x, r.y);
  kid.parents = r.sex === 'm' ? [r.id, sp.id] : [sp.id, r.id];
  r.children.push(kid.id);
  sp.children.push(kid.id);
  g.residentsChanged();
  return { r, sp, kid, s };
}

describe('一生の振り返り（§26 C）', () => {
  test('振り返りには、歩んだ道・家族・技・珍しい経歴が並ぶ。点数はない', () => {
    const g = commoner('orphan');
    const { r } = grownWithFamily(g);
    Hero.mark(g, 'altar');
    knockDown(g);
    const rv = Review.review(g, r);
    expect(rv.death).toContain('屍者に襲われた');
    expect(rv.path.some((p) => p.text.includes('初めて歩いた'))).toBe(true);
    expect(rv.family.some((f) => f.startsWith('子：'))).toBe(true);
    expect(rv.titles.map((t) => t.id)).toContain('birth:orphan');
    expect(rv.titles.find((t) => t.id === 'altar')?.nth).toBe(1);
    expect(JSON.stringify(rv)).not.toMatch(/点/);
  });

  test('同じ人の振り返りを何度開いても、経歴の数えは増えない', () => {
    const g = commoner('orphan');
    const r = Hero.heroOf(g)!;
    knockDown(g);
    Review.review(g, r);
    Review.review(g, r);
    expect(g.life.titles!['birth:orphan']).toBe(1);
  });

  test('続ける人：子・縁者・同じ集落の誰か・生まれを選ぶ誰か', () => {
    const g = commoner();
    const { r, kid } = grownWithFamily(g);
    knockDown(g);
    const c = Review.successors(g, r);
    expect(c[0]).toMatchObject({ kind: 'child', rid: kid.id });
    expect(c.some((x) => x.kind === 'neighbor')).toBe(true);
    expect(c[c.length - 1].kind).toBe('lottery');
    expect(c.length).toBeGreaterThanOrEqual(3);
    expect(c.length).toBeLessThanOrEqual(5);
  });

  test('子として続けても形見は親の亡骸に残り、世界は続いている', () => {
    const g = commoner();
    const { r, kid } = grownWithFamily(g);
    g.body.gear.sword = 1;
    const day = g.clock.day;
    knockDown(g);
    const text = Review.continueAs(g, r, kid);
    expect(text).not.toContain('形見');
    expect(g.heroRid).toBe(kid.id);
    expect(g.body.gear.sword).toBe(0);
    expect(r.outfit?.worn.sword?.tier).toBe(1);
    expect(g.lifeOver).toBeNull();
    expect(g.life.lives).toEqual([r.id, kid.id]);
    expect(g.clock.day).toBe(day);
    // 親の亡骸はそこにあり、弔える。
    expect(g.corpses.some((c) => c.rid === r.id)).toBe(true);
  });

  test('他人として続けると、形見は受け継がない', () => {
    const g = commoner();
    const { r } = grownWithFamily(g);
    g.body.gear.sword = 1;
    knockDown(g);
    const c = Review.successors(g, r).find((x) => x.kind === 'neighbor')!;
    const o = g.resident(c.rid)!;
    Review.continueAs(g, r, o);
    expect(g.body.gear.sword).toBe(0);
  });

  test('生まれを選ぶ誰か（型を決めて）：いまの世界の集落の、15〜40 歳の誰かになる。時は流れない（§33 の 23）', () => {
    const g = commoner();
    knockDown(g);
    const day = g.clock.day;
    const o = Birth.lotteryLife(g, 'farmer');
    expect(o.age).toBeGreaterThanOrEqual(15);
    expect(o.age).toBeLessThanOrEqual(40);
    expect(g.heroRid).toBe(o.id);
    expect(g.lifeOver).toBeNull();
    expect(g.clock.day).toBe(day);
    expect(g.flowing).toBeNull();
    expect(o.record.some((n) => n.text.includes('生まれた'))).toBe(true);
  });

  test('生まれのくじで引いた誰かの記録は、思い出の行と今の暮らしの行が年の順に並ぶ', () => {
    const g = commoner();
    const o = Birth.lotteryLife(g, 'farmer');
    const ages = o.record.map((n) => n.age ?? 0);
    expect(new Set(ages).size).toBeGreaterThan(3);
    expect(ages).toEqual(ages.slice().sort((a, b) => a - b));
  });
});

describe('寿命：白髪と最期の季節（§33 の 15・18）', () => {
  test('老いは 38〜42 歳のどこかで来る（人ごとのくじ。季節も決まっている）', () => {
    const g = commoner();
    const ages = new Set<number>();
    for (const r of g.residents) { const o = Residents.oldAgeOf(g, r); ages.add(o.age); expect(o.season).toBeGreaterThanOrEqual(0); expect(o.season).toBeLessThanOrEqual(3); }
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(38);
    expect(Math.max(...ages)).toBeLessThanOrEqual(42);
  });

  test('老いの季節が来た朝、髪が一夜で白くなり、その季節のうちに最期の日が来て、夕暮れに自分の足で息を引き取る。体は衰えない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    r.age = 45;
    const body = Hero.bodyOf(r);
    while (!seasonStart(g.cal, g.clock.day + 1)) jumpToDawn(g);
    expect(r.greyDay).toBeUndefined();
    jumpToDawn(g);
    expect(r.greyDay).toBe(g.clock.day);
    expect(r.look.grey).toBe(true);
    expect(r.endDay!).toBeGreaterThan(g.clock.day);
    expect(r.endDay!).toBeLessThanOrEqual(g.clock.day + seasonDays(g.cal, g.clock.day) - dayOf(g.cal, g.clock.day));
    expect(r.record.some((n) => n.text.includes('髪が白く'))).toBe(true);
    expect(Hero.bodyOf(r)).toEqual(body);
    const season = seasonOf(g.cal, g.clock.day);
    while (g.clock.day < r.endDay!) jumpToDawn(g);
    expect(g.life.lastDay).toBe(g.clock.day);
    expect(seasonOf(g.cal, g.clock.day)).toBe(season);
    expect(r.alive).toBe(true);
    jumpToDusk(g);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('老衰');
    expect(g.lifeOver?.rid).toBe(r.id);
  });

  test('住民も同じ：白髪になってもその季節の最期まで務めを続け、最期の日の朝に老衰で亡くなる', () => {
    const g = commoner();
    const r = g.residents.find((o) => o.alive && o.id !== g.heroRid && o.job !== 'none' && o.job !== 'knight')!;
    r.age = 45;
    const job = r.job;
    while (!seasonStart(g.cal, g.clock.day)) jumpToDawn(g);
    if (r.greyDay == null) jumpToDawn(g);
    while (!seasonStart(g.cal, g.clock.day)) jumpToDawn(g);
    expect(r.greyDay).toBeDefined();
    expect(r.job).toBe(job);
    while (r.alive && g.clock.day <= r.endDay!) jumpToDawn(g);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('老衰');
    expect(r.deathDay).toBe(r.endDay);
  });
});

describe('生まれのランダムに決める年齢（§33 の 21）', () => {
  test('最初の一生は 18〜25 歳。ふだんは 15〜40 歳で、若い方が出やすい。親がそばにいて成り立つ生まれは 15〜19 歳', () => {
    const rng = new Rng(7);
    const first = Array.from({ length: 300 }, () => Birth.drawAge(rng, true, 'farmer'));
    expect(Math.min(...first)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...first)).toBeLessThanOrEqual(25);
    const all = Array.from({ length: 3000 }, () => Birth.drawAge(rng, false, 'farmer'));
    expect(Math.min(...all)).toBe(15);
    expect(Math.max(...all)).toBe(40);
    const young = all.filter((a) => a <= 24).length / all.length, old = all.filter((a) => a >= 35).length / all.length;
    expect(young).toBeGreaterThan(0.4);
    expect(young).toBeLessThan(0.5);
    expect(old).toBeGreaterThan(0.15);
    expect(old).toBeLessThan(0.25);
    for (let i = 0; i < 100; i++) expect(Birth.drawAge(rng, false, 'infected')).toBeLessThanOrEqual(19);
  });

  test('大人で始まる人生は務めを持ち、親の年を越えていれば親はもう亡くなっている。老いの頃を越えた年では始まらない', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = new Game(seed, undefined, { birth: 'farmer' });
      const r = Hero.heroOf(g)!;
      expect(r.age).toBeGreaterThanOrEqual(15);
      expect(r.age).toBeLessThanOrEqual(40);
      expect(r.look.age).toBe('adult');
      if (r.age >= 16) expect(r.job).not.toBe('none');
      expect(Residents.oldAgeOf(g, r).age).toBeGreaterThan(r.age);
      for (const id of r.parents) {
        const p = g.resident(id);
        if (p && p.alive) expect(p.age).toBeLessThanOrEqual(39);
      }
    }
  });

  test('世界は終わらない：生き残りがいなくなっても進み続け、続ける人は「遠くから流れ着いた誰か」だけになる（§30）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    knockDown(g);
    for (const s of g.settlements) for (const o of [...g.rOf(s)]) Residents.die(g, o, '確かめのため');
    for (const o of g.residents) if (o.alive && o.trip) Residents.die(g, o, '確かめのため');
    expect(g.residents.some((o) => o.alive)).toBe(false);
    expect(g.emptySince).toBe(g.clock.day);
    const day = g.clock.day;
    toDawn(g);
    expect(g.clock.day).toBe(day + 1);
    const succ = Review.successors(g, r);
    expect(succ.map((c) => c.kind)).toEqual(['drifter']);
  });
});

describe('LOD', () => {
  test('夜に一人ずつ動かし始めた集落でも、騎士の住民は家へ入れない（騎士は体が動き、住民の規則では外へ出ない）', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    const kr = g.resident(knightOf(g, s)!.rid!)!;
    // 主人公をいちばん遠い集落へ置いて畳み、夜に戻って起こす。
    const far = g.settlements.reduce((a, b) => (Math.hypot(b.x - s.x, b.y - s.y) > Math.hypot(a.x - s.x, a.y - s.y) ? b : a));
    teleport(g, far.x, far.y + 60);
    Life.updateDetail(g, false);
    expect(g.detailed.has(s.id)).toBe(false);
    jumpToDusk(g);
    teleport(g, s.x, s.y + 60);
    Life.updateDetail(g, false);
    expect(g.detailed.has(s.id)).toBe(true);
    expect(kr.inside).toBeNull();
  });
});

describe('数字で進める集落の働き手', () => {
  test('主人公はその場にいないので、数字で進める集落の働き手に数えない（主人公一人が農夫でも畑は手入れされない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = g.home, hero = g.resident(g.heroRid)!;
    hero.job = 'farmer';
    for (const r of g.rOf(s)) if (r !== hero && r.job === 'farmer') r.job = 'gatherer';
    const farms = g.bOf(s).filter((b) => b.type === 'farm' && b.progress >= 1 && !b.broken);
    expect(farms.length, '始まりの集落に畑がある').toBeGreaterThan(0);
    expect(seasonOf(g.cal, g.clock.day), '冬でない').not.toBe(3);
    expect(farms.some((f) => !g.world.blightSpot(f.x, f.y)), '穢れていない畑がある').toBe(true);
    for (const f of farms) f.growth = 0;
    Life.abstractTick(g, s, 60);
    for (const f of farms) expect(f.growth).toBe(0);
    // 時が流れる間は、主人公は自分の集落で暮らしているので、務めの分だけ働く。
    g.flowing = {} as NonNullable<Game['flowing']>;
    try {
      Life.abstractTick(g, s, 60);
      expect(farms.some((f) => f.growth! > 0)).toBe(true);
    } finally {
      g.flowing = null;
    }
    for (const f of farms) f.growth = 0;
    // 同じ所で、ほかの住民が農夫なら育つ（季節や穢れのせいで育たないのではない）。
    const farmer = g.rOf(s).find((r) => r !== hero && r.age >= 15 && r.job === 'gatherer')!;
    farmer.job = 'farmer';
    Life.abstractTick(g, s, 60);
    expect(farms.some((f) => f.growth! > 0)).toBe(true);
  });
});

describe('数字の夜襲の死霊（§36）', () => {
  /** 死霊の来る頃の、主人公から遠い柵の村。 */
  function farVillage(lit: boolean) {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, WORLD_W - 50, WORLD_H - 50);
    s.foundedDay = g.clock.day - 20;
    const fires = g.bOf(s).filter((b) => b.type === 'brazier' || b.type === 'watchtower');
    expect(fires.length, '柵の村に火がある').toBeGreaterThan(0);
    for (const b of fires) b.unlit = !lit;
    return { g, s };
  }
  const wraithDead = (g: Game) => g.residents.filter((r) => !r.alive && (r.deathCause ?? '').includes('死霊')).length;

  test('死霊は柵を抜けるので、守りが強さを上回る夜でも、籠もった人を啜り殺すことがある。火が灯るほど少ない', () => {
    const deaths = (lit: boolean) => {
      const { g, s } = farVillage(lit);
      let n = 0;
      for (let i = 0; i < 40 && !s.fallen; i++) {
        const power = Life.defenseOf(g, s) - 1; // 守りは破られない
        expect(UndeadSys.wraithsOf(g, s, power), '群れに死霊が入る').toBeGreaterThan(0);
        const before = wraithDead(g), alive = g.rOf(s);
        Life.resolveRaid(g, s, power, 'normal');
        n += wraithDead(g) - before;
        // 守りが勝つので、死霊のほかに斃れるのは、押されて前に立つ騎士か見張りだけ。
        const other = alive.filter((r) => !r.alive && !(r.deathCause ?? '').includes('死霊'));
        expect(other.every((r) => r.job === 'knight' || r.job === 'watchman'), '死霊のほかには、前に立つ者しか死なない').toBe(true);
      }
      return n;
    };
    const dark = deaths(false), lit = deaths(true);
    expect(dark, '火のない夜は啜り殺される').toBeGreaterThan(0);
    expect(lit).toBeLessThan(dark);
  });

  test('死霊に人を奪われた夜は、次の夜襲が和らぐ（人を失った日を記録する）。最後の一人は死霊では奪わない', () => {
    const { g, s } = farVillage(false);
    const power = 400;
    for (let i = 0; i < 30 && wraithDead(g) === 0; i++) Life.resolveRaid(g, s, Math.min(power, Life.defenseOf(g, s) - 1), 'normal');
    expect(wraithDead(g)).toBeGreaterThan(0);
    expect(s.lossDay, '人を失ったのはその夜（前の日）').toBe(g.clock.day - 1);
    // 一人だけ残して、死霊の多い夜を何度も越す。
    const keep = g.rOf(s).find((r) => r.id !== g.heroRid)!;
    for (const r of g.rOf(s)) if (r !== keep && r.id !== g.heroRid) Residents.die(g, r, 'テスト');
    const last = g.rOf(s).filter((r) => r.id !== g.heroRid);
    expect(last.length).toBe(1);
    const before = wraithDead(g);
    for (let i = 0; i < 60; i++) Life.resolveRaid(g, s, Math.max(1, Life.defenseOf(g, s) - 1), 'normal');
    expect(last[0].alive).toBe(true);
    expect(wraithDead(g)).toBe(before);
  });

  test('一人ずつ動かしている集落の残りの分には、死霊の分を数えない（死霊はその場で動いている。出なかった死霊が見えないまま人を奪わない）', () => {
    const { g, s } = farVillage(false);
    g.detailed.add(s.id);
    try {
      for (let i = 0; i < 30; i++) Life.resolveRaid(g, s, Math.max(1, Life.defenseOf(g, s) - 1), 'normal');
      expect(wraithDead(g)).toBe(0);
    } finally {
      g.detailed.delete(s.id);
    }
  });

  test('死霊の数は日暮れに組んだ群れで決める（夜のうちに場所が浄められても、その夜の群れは変わらない）', () => {
    const { g, s } = farVillage(false);
    // 守りは破られない（守り切った夜に前に立つ者が斃れて守りが下がるので、夜ごとに測る）。
    const power = () => Math.max(1, Life.defenseOf(g, s) - 1);
    // 日暮れの群れに死霊がいなければ、夜明けに見積もり直しても死霊には奪われない。
    for (let i = 0; i < 30; i++) Life.resolveRaid(g, s, power(), 'normal', 0);
    expect(wraithDead(g)).toBe(0);
    // 日暮れの群れが死霊ばかりなら、奪われる。
    for (let i = 0; i < 30 && wraithDead(g) === 0; i++) Life.resolveRaid(g, s, power(), 'normal', 0.5);
    expect(wraithDead(g)).toBeGreaterThan(0);
  });

  test('一人ずつ動いた後に畳んで返した死霊は、夜明けに数え直さない（もう家の中の人を襲った）', () => {
    const { g, s } = farVillage(false);
    const power = Math.max(1, Life.defenseOf(g, s) - 1);
    for (let i = 0; i < 30; i++) Life.resolveRaid(g, s, power, 'normal', 0.5, power * 0.5);
    expect(wraithDead(g)).toBe(0);
  });
});
