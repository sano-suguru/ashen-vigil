// 主人公＝世界に生まれた一人への乗り移り（設計書 §26）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Residents from '../../src/game/residents';
import { hurtKnight } from '../../src/game/knight';
import { isStanding } from '../../src/game/buildings';
import { newGame, run, jumpToDusk, jumpToDawn, knockDown, addAdults, noRaids } from '../helpers/game';

function commoner(seed = 12345): Game {
  const g = new Game(seed, undefined, { birth: 'farmer' });
  noRaids(g);
  return g;
}

describe('乗り移り（§26）', () => {
  test('生まれつき縛られた者（今までの騎士）は、集落の人数に数えず、年を取らない', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    expect(r.sworn).toBe(true);
    expect(g.rOf(g.home)).not.toContain(r);
    const age = r.age;
    Residents.ageUp(g);
    expect(r.age).toBe(age);
    expect(g.knight.maxHp).toBe(100);
  });

  test('乗り移った住民は、体の位置と傷に合わせて動き、住民の自動の動きはしない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.knight.x += 30;
    g.knight.hp = g.knight.maxHp / 2;
    run(g, 2, { keepKnight: false });
    expect(r.x).toBeCloseTo(g.knight.x);
    expect(r.task).toBeNull();
    expect(Math.round(r.hp)).toBe(50);
  });

  test('屍者は、主人公の住民の記録ではなく体を狙う', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const z = g.spawnUndead('zombie', g.knight.x + 40, g.knight.y, -1);
    z.sid = r.sid;
    run(g, 1);
    expect(z.targetKind === 'resident' && z.targetId === r.id).toBe(false);
  });

  test('騎士でない主人公は、倒れればその場で死に、亡骸が残り、一生の振り返りを待つ。世界は続く', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    knockDown(g);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('屍者に襲われた');
    expect(g.lifeOver?.rid).toBe(r.id);
    expect(g.corpses.some((c) => c.rid === r.id)).toBe(true);
    expect(g.fallen).toBe(false);
    // 鐘が鳴っても目覚めない。
    jumpToDawn(g);
    expect(g.knight.dead).toBe(true);
  });

  test('縛られた騎士は、倒れても聖堂で目覚める（今まで通り）', () => {
    const g = newGame();
    knockDown(g);
    expect(g.lifeOver).toBeNull();
    jumpToDawn(g);
    expect(g.knight.dead).toBe(false);
  });

  test('騎士でない者は屍者に噛まれると感染することがある。騎士は感染しない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.knight.maxHp = 1e6; g.knight.hp = 1e6;
    for (let i = 0; i < 40 && r.infectedDay == null; i++) { g.knight.invulnT = 0; hurtKnight(g, 1, g.knight.x + 5, g.knight.y, 1, 'zombie'); }
    expect(r.infectedDay).not.toBeUndefined();
    const k = newGame();
    const kr = Hero.heroOf(k)!;
    for (let i = 0; i < 40; i++) { k.knight.invulnT = 0; hurtKnight(k, 1, k.knight.x + 5, k.knight.y, 1, 'zombie'); }
    expect(kr.infectedDay).toBeUndefined();
  });

  test('騎士でない主人公は腹が減り、集落の中にいれば蓄えから食べる。食べていれば傷が少しずつ癒える', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    r.satiety = 41;
    g.knight.hp = 20;
    const food = s.stock.food;
    run(g, 20, { keepKnight: false });
    expect(s.stock.food).toBeLessThan(food);
    expect(r.satiety).toBeGreaterThan(80);
    expect(g.knight.hp).toBeGreaterThan(20);
  });

  test('夜は家に籠もって朝を待てる。家が破られたら外へ放り出される', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    addAdults(g, s, 0);
    const house = g.bOf(s).find((b) => b.type === 'house' && isStanding(b))!;
    jumpToDusk(g);
    Hero.shelter(g, house.id);
    expect(g.knight.inside).toBe(house.id);
    expect(house.occupants).toContain(r.id);
    house.hp = 0;
    house.broken = true;
    run(g, 0.2);
    expect(g.knight.inside).toBeNull();
    expect(house.occupants).not.toContain(r.id);
  });

  test('別の住民に乗り移ると、その人の体（体力）と持ち物になる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.knight.gear.sword = 1;
    const other = g.rOf(g.settlement(r.sid)!).find((o) => o.age >= 15 && o.job !== 'watchman' && o !== r)!;
    Hero.possess(g, other);
    expect(g.heroRid).toBe(other.id);
    expect(g.knight.maxHp).toBe(60);
    expect(g.knight.gear.sword).toBe(0);
    // 前の人の持ち物は、その人に残る。
    expect(r.kit?.gear.sword).toBe(1);
    expect(g.knight.x).toBeCloseTo(other.x);
  });

  test('戦いの強さ：騎士は今まで通り、子どもは棒でとても弱い', () => {
    const g = newGame();
    expect(Hero.attackMul(g)).toBeCloseTo(1, 5);
    const c = commoner();
    expect(Hero.weaponOf(c).kind).toBe('stick');
    expect(Hero.attackMul(c)).toBeLessThan(0.3);
  });
});
