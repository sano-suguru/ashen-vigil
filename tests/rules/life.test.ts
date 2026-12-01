// 死と一生の振り返り、別の誰かとして続ける（設計書 §26 C）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Review from '../../src/game/review';
import * as Flow from '../../src/game/flow';
import * as Residents from '../../src/game/residents';
import { hurtKnight } from '../../src/game/knight';
import { noRaids, jumpToDusk, toDawn } from '../helpers/game';

/** 主人公を屍者の一撃で倒す（騎士でなければ、その場で死ぬ）。 */
function knockDown(g: Game): void {
  g.knight.hp = 1;
  g.knight.invulnT = 0;
  g.knight.blocking = false;
  hurtKnight(g, 50, g.knight.x + 5, g.knight.y, 1, 'zombie');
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

  test('続ける人：子・縁者・同じ集落の誰か・新しく生まれる誰か', () => {
    const g = commoner();
    const { r, kid } = grownWithFamily(g);
    knockDown(g);
    const c = Review.successors(g, r);
    expect(c[0]).toMatchObject({ kind: 'child', rid: kid.id });
    expect(c.some((x) => x.kind === 'neighbor')).toBe(true);
    expect(c[c.length - 1].kind).toBe('newborn');
    expect(c.length).toBeGreaterThanOrEqual(3);
    expect(c.length).toBeLessThanOrEqual(5);
  });

  test('子として続けると、その子に乗り移り、形見（身に着けた物）を受け継ぐ。世界は続いている', () => {
    const g = commoner();
    const { r, kid } = grownWithFamily(g);
    g.knight.gear.sword = 1;
    const day = g.clock.day;
    knockDown(g);
    const text = Review.continueAs(g, r, kid);
    expect(text).toContain('形見');
    expect(g.heroRid).toBe(kid.id);
    expect(g.knight.gear.sword).toBe(1);
    expect(g.lifeOver).toBeNull();
    expect(g.life.lives).toEqual([r.id, kid.id]);
    expect(g.clock.day).toBe(day);
    // 親の亡骸はそこにあり、弔える。
    expect(g.corpses.some((c) => c.rid === r.id)).toBe(true);
  });

  test('他人として続けると、形見は受け継がない', () => {
    const g = commoner();
    const { r } = grownWithFamily(g);
    g.knight.gear.sword = 1;
    knockDown(g);
    const c = Review.successors(g, r).find((x) => x.kind === 'neighbor')!;
    const o = g.resident(c.rid)!;
    Review.continueAs(g, r, o);
    expect(g.knight.gear.sword).toBe(0);
  });

  test('新しく生まれる誰か：いまの世界の集落に赤子として生まれ、幼いころが流れて 10 歳になる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    knockDown(g);
    const baby = Flow.newborn(g, 'farmer');
    expect(baby.age).toBe(0);
    expect(g.heroRid).toBe(baby.id);
    expect(g.lifeOver).toBeNull();
    let f = Flow.run(g, 10, true);
    // 5 歳の問いで止まる。
    expect(f.stop?.kind).toBe('milestone');
    expect(f.stop?.age).toBe(5);
    baby.answers = [{ age: 5, q: '', a: '' }];
    f = Flow.run(g, f.left, true);
    expect(Math.floor(baby.age)).toBe(10);
    expect(baby.record.some((n) => n.text.includes('生まれた'))).toBe(true);
    void r;
  });

  test('老いの最期：老衰が来ると、その日の夕暮れに息を引き取る（自分で迎える）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    r.age = 70;
    Hero.lastDay(g);
    expect(r.alive).toBe(true);
    jumpToDusk(g);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('老衰');
    expect(g.lifeOver?.rid).toBe(r.id);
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
