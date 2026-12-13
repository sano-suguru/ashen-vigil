// 主人公＝世界に生まれた一人への乗り移り（設計書 §26）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Residents from '../../src/game/residents';
import { hurtBody, eat } from '../../src/game/body';
import { isStanding } from '../../src/game/buildings';
import { PROWLING } from '../../src/game/constants';
import { newGame, run, jumpToDusk, jumpToDawn, knockDown, addAdults, noRaids, fieldSpot, teleport } from '../helpers/game';

function commoner(seed = 12345): Game {
  const g = new Game(seed, undefined, { birth: 'farmer' });
  noRaids(g);
  return g;
}

describe('乗り移り（§26）', () => {
  test('騎士の主人公も集落の人数に数え、年を取る。体は見張りと同じ（§29）', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    expect(r.job).toBe('knight');
    expect(g.rOf(g.home)).toContain(r);
    const age = r.age;
    Residents.ageUp(g);
    expect(r.age).toBe(age + 1);
    expect(g.body.maxHp).toBe(70);
    expect(g.body.maxStamina).toBe(85);
  });

  test('乗り移った住民は、体の位置と傷に合わせて動き、住民の自動の動きはしない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.body.x += 30;
    g.body.hp = g.body.maxHp / 2;
    run(g, 2, { keepKnight: false });
    expect(r.x).toBeCloseTo(g.body.x);
    expect(r.task).toBeNull();
    expect(Math.round(r.hp)).toBe(50);
  });

  test('屍者は、主人公の住民の記録ではなく体を狙う', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const z = g.spawnUndead('zombie', g.body.x + 40, g.body.y, -1);
    z.sid = r.sid;
    run(g, 1);
    expect(z.targetKind === 'resident' && z.targetId === r.id).toBe(false);
  });

  test('騎士でない主人公は、倒れ伏してとどめを刺されれば死に、亡骸が残り、一生の振り返りを待つ。世界は続く', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    // 見張りや騎士が屍者を先に倒さないよう、集落を離れた野で。
    const p = fieldSpot(g, g.settlement(r.sid)!);
    teleport(g, p.x, p.y);
    knockDown(g);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('屍者に襲われた');
    expect(g.lifeOver?.rid).toBe(r.id);
    expect(g.corpses.some((c) => c.rid === r.id)).toBe(true);
    // 鐘が鳴っても目覚めない。
    jumpToDawn(g);
    expect(g.body.dead).toBe(true);
  });

  test('騎士の主人公も、倒れ伏してとどめを刺されれば死ぬ。鐘が鳴っても聖堂では目覚めない（§29）', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    knockDown(g);
    expect(r.alive).toBe(false);
    expect(g.lifeOver?.rid).toBe(r.id);
    jumpToDawn(g);
    expect(g.body.dead).toBe(true);
  });

  test('屍者に噛まれると感染することがある。騎士も同じ（§29）', () => {
    for (const g of [commoner(), newGame()]) {
      const r = Hero.heroOf(g)!;
      g.body.maxHp = 1e6; g.body.hp = 1e6;
      for (let i = 0; i < 40 && r.infectedDay == null; i++) { g.body.invulnT = 0; hurtBody(g, 1, g.body.x + 5, g.body.y, 1, 'zombie'); }
      expect(r.infectedDay).not.toBeUndefined();
    }
  });

  test('騎士の主人公も腹が減り、蓄えから食べる。食べなければ飢える（§29）', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    r.satiety = 60;
    g.home.stock.food = 0;
    g.body.carrying = {};
    run(g, 30, { keepKnight: false });
    expect(r.satiety).toBeLessThan(60);
    g.home.stock.food = 20;
    r.satiety = 39;
    run(g, 2, { keepKnight: false });
    expect(r.satiety).toBeGreaterThan(80);
  });

  test('騎士でない主人公は腹が減り、集落の中にいれば蓄えから食べる。食べていれば傷が少しずつ癒える', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    g.body.carrying = {};
    r.satiety = 41;
    g.body.hp = 20;
    // 蓄えは住民が納めても増えるので、通しの増減ではなく、主人公が食べた刻みの増減で見る。
    let food = 0, sat = 0, ate: number | null = null;
    run(g, 20, {
      keepKnight: false,
      each: () => { food = s.stock.food; sat = r.satiety; },
      until: () => { if (ate == null && r.satiety > sat + 50) ate = food - s.stock.food; return false; },
    });
    expect(ate).toBe(1);
    expect(r.satiety).toBeGreaterThan(80);
    expect(g.body.hp).toBeGreaterThan(20);
  });

  test('聖堂や倉庫で自分から食べると、腹が満ち、傷も少し塞がる。満腹で傷もなければ食べない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    s.stock.food = 10;
    g.body.carrying = {};
    g.body.hp = g.body.maxHp;
    r.satiety = 50;
    eat(g, s);
    expect(r.satiety).toBe(100);
    expect(s.stock.food).toBe(9);

    g.body.eatCd = 0;
    expect(eat(g, s)).toBe('腹は満ちていて、傷もない。');
    expect(s.stock.food).toBe(9);

    g.body.hp = g.body.maxHp / 2;
    eat(g, s);
    expect(g.body.hp).toBeGreaterThan(g.body.maxHp / 2);
    expect(s.stock.food).toBe(8);
  });

  test('勝手に食べた時は、何から食べたかを知らせる。時が流れる間と休んで飛ばす間は知らせない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    s.stock.food = 20;
    g.body.carrying = {};
    g.toasts.length = 0;
    r.satiety = 39;
    run(g, 1, { keepKnight: false });
    expect(g.toasts).toContain(`腹が減り、${s.name}の蓄えから一つ食べた。`);

    g.body.carrying = { food: 2 };
    g.toasts.length = 0;
    r.satiety = 39;
    run(g, 1, { keepKnight: false });
    expect(g.toasts).toContain('腹が減り、持っていた食料から一つ食べた。');
    expect(g.body.carrying.food).toBe(1);

    g.flowing = {} as Game['flowing']; // 中身は見ない。流れているかだけ。
    g.toasts.length = 0;
    r.satiety = 39;
    Hero.update(g, 0.1);
    g.flowing = null;
    expect(r.satiety).toBeGreaterThan(80);
    expect(g.toasts.some((t) => t.includes('一つ食べた'))).toBe(false);

    // 休んで夕方・朝まで飛ばす間も、知らせが溜まって後でまとめて出ないように黙って食べる。
    g.resting = 'dusk';
    g.toasts.length = 0;
    r.satiety = 39;
    Hero.update(g, 0.1);
    g.resting = false;
    expect(r.satiety).toBeGreaterThan(80);
    expect(g.toasts.some((t) => t.includes('一つ食べた'))).toBe(false);
  });

  test('家に籠もって夜を明かすと、傷が最大体力のおよそ 3 割塞がる（§39）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    addAdults(g, s, 0);
    const house = g.bOf(s).find((b) => b.type === 'house' && isStanding(b))!;
    jumpToDusk(g);
    Hero.shelter(g, house.id);
    r.satiety = 100;
    const start = g.body.maxHp * 0.2;
    g.body.hp = start;
    const d = g.clock.day;
    run(g, 1200, { keepKnight: false, until: () => g.clock.day > d });
    const gain = (g.body.hp - start) / g.body.maxHp;
    expect(gain).toBeGreaterThan(0.27);
    expect(gain).toBeLessThan(0.33);
  });

  test('夜は家に籠もって朝を待てる。家が破られたら外へ放り出される', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    addAdults(g, s, 0);
    const house = g.bOf(s).find((b) => b.type === 'house' && isStanding(b))!;
    jumpToDusk(g);
    Hero.shelter(g, house.id);
    expect(g.body.inside).toBe(house.id);
    expect(house.occupants).toContain(r.id);
    house.hp = 0;
    house.broken = true;
    run(g, 0.2);
    expect(g.body.inside).toBeNull();
    expect(house.occupants).not.toContain(r.id);
  });

  test('籠もっている途中で目を覚ますと、戸口に出て、それまでに癒えた分は残る。昼に休む途中ならその場で止まる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    addAdults(g, s, 0);
    const house = g.bOf(s).find((b) => b.type === 'house' && isStanding(b))!;
    jumpToDusk(g);
    Hero.shelter(g, house.id);
    g.resting = 'dawn';
    r.satiety = 100;
    g.body.hp = g.body.maxHp * 0.2;
    run(g, 60, { keepKnight: false });
    const healed = g.body.hp;
    expect(healed).toBeGreaterThan(g.body.maxHp * 0.2);
    expect(Hero.wake(g)).toBe(true);
    expect(g.resting).toBe(false);
    expect(g.body.inside).toBeNull();
    expect(house.occupants).not.toContain(r.id);
    expect(Math.hypot(g.body.x - house.doorX, g.body.y - house.doorY)).toBeLessThan(10);
    expect(g.body.hp).toBe(healed);
    expect(Hero.wake(g)).toBe(false); // もう休んでいない

    jumpToDawn(g);
    const { x, y } = g.body;
    g.resting = 'dusk';
    expect(Hero.wake(g)).toBe(true);
    expect(g.resting).toBe(false);
    expect([g.body.x, g.body.y]).toEqual([x, y]);
  });

  test('獣の姿で夜を過ごしている間は、目を覚ませない（§28）', () => {
    const g = commoner();
    g.body.inside = PROWLING;
    g.resting = 'dawn';
    expect(Hero.wake(g)).toBe(false);
    expect(g.resting).toBe('dawn');
    expect(g.body.inside).toBe(PROWLING);
  });

  test('剣を振りかけたまま家に籠もっても、朝に家を出た時に振りの続きを始めない（攻撃・守りの構えは籠もる時に解く）', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.settlement(r.sid)!;
    addAdults(g, s, 0);
    const house = g.bOf(s).find((b) => b.type === 'house' && isStanding(b))!;
    jumpToDusk(g);
    const k = g.body;
    k.action = 'attack'; k.actionT = 0.05; k.hitDone = false; k.blocking = true;
    Hero.shelter(g, house.id);
    jumpToDawn(g);
    Hero.unshelter(g);
    expect(k.inside).toBeNull();
    expect(k.action).toBe('none');
    expect(k.blocking).toBe(false);
  });

  test('別の住民に乗り移ると、その人の体（体力）と持ち物になる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.body.gear.sword = 1;
    const other = g.rOf(g.settlement(r.sid)!).find((o) => o.age >= 15 && o.job !== 'watchman' && o !== r)!;
    Hero.possess(g, other);
    expect(g.heroRid).toBe(other.id);
    expect(g.body.maxHp).toBe(60);
    expect(g.body.gear.sword).toBe(0);
    // 前の人の持ち物は、その人に残る。
    expect(r.kit?.gear.sword).toBe(1);
    expect(g.body.x).toBeCloseTo(other.x);
  });

  test('乗り移ると、前の人の最期の日と答えていない申し出は持ち越さない', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    g.life.lastDay = g.clock.day;
    g.life.proposal = r.id;
    const other = g.rOf(g.settlement(r.sid)!).find((o) => o.age >= 15 && o !== r)!;
    Hero.possess(g, other);
    expect(g.life.lastDay).toBeUndefined();
    expect(g.life.proposal).toBeUndefined();
    jumpToDusk(g);
    expect(other.alive).toBe(true);
  });

  test('仕える集落が落ちた騎士から離れると、その人は誓いを終えてふつうの人に戻る（体のない騎士を残さない）', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    expect(r.job).toBe('knight');
    const s = g.settlement(r.sid)!;
    const other = g.rOf(s).find((o) => o.age >= 15 && o !== r && o.job !== 'knight')!;
    s.fallen = true;
    Hero.possess(g, other);
    s.fallen = false;
    expect(r.alive).toBe(true);
    expect(r.job).toBe('none');
    expect(r.oathGear).toBeUndefined();
    expect(g.npcs.some((n) => n.rid === r.id)).toBe(false);
    expect(r.record.some((n) => n.text.includes('誓いは終わった'))).toBe(true);
    // 落ちた集落の住民のままでは動かないので、流れ者として生き残りの集落へ向かい、実際に歩き出す。
    expect(r.trip?.kind).toBe('wanderer');
    const x0 = r.x, y0 = r.y;
    run(g, 3, { keepKnight: false });
    expect(Math.hypot(r.x - x0, r.y - y0)).toBeGreaterThan(5);
  });

  test('仕える集落が残っていれば、離れた騎士は NPC の騎士の体で動き続ける', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    const other = g.rOf(g.settlement(r.sid)!).find((o) => o.age >= 15 && o !== r && o.job !== 'knight')!;
    Hero.possess(g, other);
    expect(r.job).toBe('knight');
    expect(g.npcs.some((n) => n.rid === r.id && !n.gone)).toBe(true);
  });

  test('戦いの強さ：騎士の上乗せは見張りと同じ 1.15 倍。務めのない人は棒で弱い（§29）', () => {
    const g = newGame();
    // 騎士・「戦う」25・剣：30 ×（剣 1.0）×（0.6 ＋ 25÷250）× 1.15。
    expect(Hero.attackMul(g)).toBeCloseTo(0.7 * 1.15, 5);
    expect(Hero.weaponOf(g).kind).toBe('sword');
    const c = commoner();
    const h = Hero.heroOf(c)!;
    h.job = 'none';
    h.skills = { ...h.skills, fight: 0 };
    expect(Hero.weaponOf(c).kind).toBe('stick');
    expect(Hero.attackMul(c)).toBeLessThan(0.4);
  });
});

describe('休む間の音', () => {
  test('休む間は世界の音を黙らせ、夕方の鐘だけ鳴らす。時が流れる間は鐘も鳴らさない', () => {
    const g = commoner();
    const { x, y } = g.body;
    g.sfx.length = 0;
    g.resting = 'dusk';
    g.play('chop', x, y);
    g.play('bell_dusk');
    expect(g.sfx.map((s) => s.name)).toEqual(['bell_dusk']);
    g.resting = false;
    g.sfx.length = 0;
    g.flowing = {} as typeof g.flowing;
    g.play('bell_dusk');
    expect(g.sfx).toEqual([]);
    g.flowing = null;
  });
});
