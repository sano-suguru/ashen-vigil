// 高さと届く範囲（設計書 §36「高さと届く範囲」。src/game/height.ts）。
// 届く・届かないは一つの表で決まり、狙いを選ぶ時も当てる時も、主人公も住民も同じ判定を使う。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement, Undead } from '../../src/game/types';
import type { UndeadKind } from '../../src/art/kinds';
import * as Height from '../../src/game/height';
import * as Watch from '../../src/game/watch';
import * as Body from '../../src/game/body';
import * as Hero from '../../src/game/hero';
import * as UndeadSys from '../../src/game/undead';
import { hurtResident } from '../../src/game/residents';
import { STEP, addAdults, fencedOf, newGame, run, teleport, toDay } from '../helpers/game';

/** 柵の村の見張り台の、登り口と台の上。 */
function towerOf(g: Game): { s: Settlement; p: Watch.Perch } {
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  toDay(g);
  const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
  expect(tower, '柵の村に見張り台がある').toBeTruthy();
  const p = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
  expect(p).not.toBeNull();
  return { s, p };
}

/** 住民を、台の上（h = 1）か登る途中（h < 1）に置く。 */
function setAloft(g: Game, r: Resident, p: Watch.Perch, h: number): void {
  r.inside = null;
  const e: Watch.Aloft = { at: { x: p.foot.x, y: p.foot.y }, perch: p, h, up: true };
  g.watchPerch.set(r.id, e);
  Watch.placeAloft(r, e);
}

/** 主人公を、台の上（h = 1）か登る途中（h < 1）に置く。 */
function heroAloft(g: Game, p: Watch.Perch, h: number): void {
  g.body.x = p.foot.x; g.body.y = p.foot.y;
  expect(Watch.heroClimb(g)).toBe(true);
  const e = Watch.heroAloft(g)!;
  e.h = h;
  Watch.placeAloft(g.body, e);
}

/** 主人公でない、騎士でない大人。 */
function folk(g: Game, s: Settlement, n: number): Resident[] {
  return g.rOf(s).filter((r) => r.alive && r.age >= 15 && r.id !== g.heroRid && r.job !== 'knight').slice(0, n);
}

/** 屍者だけを sec 秒動かす（住民と主人公は置いた所に留める）。 */
function undeadOnly(g: Game, sec: number, each: () => void): void {
  for (let t = 0; t < sec; t += STEP) {
    each();
    UndeadSys.update(g, STEP);
  }
}

describe('高さの表', () => {
  test('地上の爪・牙・刃・根は地上と登る途中に届き、鴉・瘴気は台の上にも、死霊は家の中の住民にも届く', () => {
    const { reaches, R_GROUND, R_AIR, R_SPIRIT, H_GONE, H_GROUND, H_CLIMB, H_PERCH, H_INSIDE } = Height;
    const row = (r: Height.Reach) => ([H_GONE, H_GROUND, H_CLIMB, H_PERCH, H_INSIDE] as Height.Level[]).map((l) => reaches(r, l));
    expect(row(R_GROUND)).toEqual([false, true, true, false, false]);
    expect(row(R_AIR)).toEqual([false, true, true, true, false]);
    expect(row(R_SPIRIT)).toEqual([false, true, true, true, true]);
    for (const by of ['zombie', 'skeleton', 'dog', 'werewolf', 'horse', 'beetle', 'tree', 'bloated', 'hanged', 'worm', 'armor', 'deadknight', 'sourcelord']) expect(Height.reachOf(by), by).toBe(R_GROUND);
    expect(Height.reachOf('crow')).toBe(R_AIR);
    expect(Height.reachOf('wraith')).toBe(R_SPIRIT);
  });
});

describe('台の上・登る途中（§36）', () => {
  test('台の上の住民と主人公には、地上の屍者・獣・犬・根・棘が届かず、鴉と死霊は届く', () => {
    const g = newGame();
    const { s, p } = towerOf(g);
    const [r] = folk(g, s, 1);
    setAloft(g, r, p, 1);
    heroAloft(g, p, 1);
    expect(Height.residentLevel(g, r)).toBe(Height.H_PERCH);
    expect(Height.bodyLevel(g)).toBe(Height.H_PERCH);
    const k = g.body;
    for (const by of ['zombie', 'dog', 'werewolf', 'horse', 'beetle', 'tree', 'skeleton']) {
      const hp = r.hp, khp = k.hp;
      hurtResident(g, r, 5, by);
      k.invulnT = 0;
      Body.hurtBody(g, 5, k.x + 10, k.y, 1, by);
      expect(r.hp, `住民に ${by}`).toBe(hp);
      expect(k.hp, `主人公に ${by}`).toBe(khp);
    }
    for (const by of ['crow', 'wraith']) {
      const hp = r.hp, khp = k.hp;
      hurtResident(g, r, 5, by);
      k.invulnT = 0;
      Body.hurtBody(g, 5, k.x + 10, k.y, 1, by);
      expect(r.hp, `住民に ${by}`).toBeLessThan(hp);
      expect(k.hp, `主人公に ${by}`).toBeLessThan(khp);
    }
  });

  test('梯子の途中には、地上の爪も届く', () => {
    const g = newGame();
    const { s, p } = towerOf(g);
    const [r] = folk(g, s, 1);
    setAloft(g, r, p, 0.5);
    heroAloft(g, p, 0.5);
    expect(Height.residentLevel(g, r)).toBe(Height.H_CLIMB);
    expect(Height.bodyLevel(g)).toBe(Height.H_CLIMB);
    const hp = r.hp, khp = g.body.hp;
    hurtResident(g, r, 5, 'zombie');
    Body.hurtBody(g, 5, g.body.x + 10, g.body.y, 1, 'zombie');
    expect(r.hp).toBeLessThan(hp);
    expect(g.body.hp).toBeLessThan(khp);
  });

  test('降り始めれば、もう台の上ではない（体は登り口に戻り、下から届く）', () => {
    const g = newGame();
    const { p } = towerOf(g);
    heroAloft(g, p, 1);
    Watch.heroDescend(g);
    expect(Height.bodyLevel(g)).toBe(Height.H_CLIMB);
  });

  // どの種類の屍者・獣も、狙いを選ぶ所で台の上の者を外す（狙う所ごとに除き忘れていないか）。
  // まず台の上の者だけがそばにいる間、狙わず傷も負わせないことを見る。その後で真下の地面に住民を立たせ、
  // その種類が実際に狙いかかることも確かめる（狙わない種類で、届かないことを確かめた気にならないように）。
  // 旗持ちは主人公から下がって前に出ないので外す（狙いの選び方は骸骨兵と同じ所を通る）。
  const KINDS: UndeadKind[] = ['zombie', 'skeleton', 'dog', 'werewolf', 'horse', 'beetle', 'bloated', 'deadknight', 'armor'];
  for (const kind of KINDS) {
    test(`${kind}：台の上の住民と主人公は狙わず、傷も負わせない。真下の地面の者は狙う`, () => {
      const g = newGame();
      const { s, p } = towerOf(g);
      const [r, low] = folk(g, s, 2);
      setAloft(g, r, p, 1);
      heroAloft(g, p, 1);
      // ほかの住民は家に入れ、そばにいるのは台の上の者だけにする。
      const house = g.bOf(s).find((b) => b.type === 'house')!;
      for (const o of g.rOf(s)) if (o !== r && o.id !== g.heroRid) o.inside = house.id;
      const u: Undead = g.spawnUndead(kind, p.foot.x + 12, p.foot.y, -1);
      u.hp = u.maxHp = 1e6;
      const hp = r.hp, khp = g.body.hp;
      const pin = () => { if (Math.hypot(u.x - p.foot.x, u.y - p.foot.y) > 40) { u.x = p.foot.x + 12; u.y = p.foot.y; } };
      let aimedUp = false;
      undeadOnly(g, 8, () => {
        pin();
        if (u.targetKind === 'body' || (u.targetKind === 'resident' && u.targetId === r.id)) aimedUp = true;
      });
      expect(aimedUp).toBe(false);
      expect(r.hp).toBe(hp);
      expect(g.body.hp).toBe(khp);
      // 真下の地面に立たせれば、狙う。
      low.inside = null;
      let aimedLow = false;
      undeadOnly(g, 8, () => {
        pin();
        if (low.hp < 100) aimedLow = true; // 墓虫は狙いを持たず、そばの者に噛みつく
        low.x = p.foot.x; low.y = p.foot.y; low.hp = 100;
        if (u.targetKind === 'resident' && u.targetId === low.id) aimedLow = true;
      });
      expect(aimedLow, '真下の地面の住民は狙われる').toBe(true);
      expect(r.hp).toBe(hp);
      expect(g.body.hp).toBe(khp);
    });
  }

  test('死霊は台の上の住民の命を啜る', () => {
    const g = newGame();
    const { s, p } = towerOf(g);
    const [r] = folk(g, s, 1);
    setAloft(g, r, p, 1);
    const u = g.spawnUndead('wraith', r.x, r.y, -1);
    u.hp = u.maxHp = 1e6;
    const hp = r.hp;
    undeadOnly(g, 6, () => { u.x = r.x; u.y = r.y; });
    expect(r.hp).toBeLessThan(hp);
  });
});

describe('跳躍・亡骸・建物の中（前と同じ）', () => {
  test('跳びかかっている屍犬・柵を跳ぶ人狼は地上として扱い、剣も槍も上からの矢も届く', () => {
    const g = newGame();
    const dog = g.spawnUndead('dog', 0, 0, -1);
    dog.leapT = 0.2;
    const wolf = g.spawnUndead('werewolf', 0, 0, -1);
    wolf.hopT = 0.2;
    for (const u of [dog, wolf]) {
      expect(Height.undeadLevel(u)).toBe(Height.U_GROUND);
      for (const w of [Height.W_HERO, Height.W_FOOT, Height.W_BOW, Height.W_KNIGHT] as const) expect(Height.hits(w, u)).toBe(true);
    }
  });

  test('亡骸（倒れた住民・主人公）には何も届かず、狙われない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const [r] = folk(g, s, 1);
    r.alive = false;
    expect(Height.residentLevel(g, r)).toBe(Height.H_GONE);
    for (const reach of [Height.R_GROUND, Height.R_AIR, Height.R_SPIRIT, Height.R_NEAR] as const) expect(Height.preyResident(g, reach, r)).toBe(false);
    g.body.dead = true;
    expect(Height.bodyLevel(g)).toBe(Height.H_GONE);
    for (const reach of [Height.R_GROUND, Height.R_AIR, Height.R_SPIRIT, Height.R_NEAR] as const) expect(Height.preyBody(g, reach)).toBe(false);
  });

  test('家の中の住民には死霊だけが届き、建物に入った主人公には何も届かない（瘴気も）', () => {
    const g = newGame();
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    const [r] = folk(g, s, 1);
    const house = g.bOf(s).find((b) => b.type === 'house')!;
    r.inside = house.id;
    let hp = r.hp;
    hurtResident(g, r, 5, 'zombie');
    hurtResident(g, r, 5, 'crow');
    expect(r.hp).toBe(hp);
    hurtResident(g, r, 5, 'wraith');
    expect(r.hp).toBeLessThan(hp);
    // 主人公が建物に入っている間は、瘴気の中にいても足は遅くならず、感染もしない。
    const k = g.body;
    k.inside = house.id;
    hp = k.hp;
    Body.hurtBody(g, 5, k.x + 10, k.y, 1, 'wraith');
    expect(k.hp).toBe(hp);
    k.slowT = 0;
    g.gas.push({ x: k.x, y: k.y, r: 40, t: 0, life: 5, hit: [] });
    UndeadSys.updateGas(g, STEP);
    expect(k.slowT).toBe(0);
    expect(g.gas[0].hit).not.toContain(g.heroRid);
    // 外に出れば、瘴気は届く。
    k.inside = null;
    UndeadSys.updateGas(g, STEP);
    expect(k.slowT).toBeGreaterThan(0);
  });
});

describe('上へ向けた攻撃（§36）', () => {
  test('吊られ屍と潜む枝絡みには誰も届かない。宙の鴉には攻撃ごとの高さまで届く', () => {
    const g = newGame();
    const hang = g.spawnUndead('zombie', 0, 0, -1);
    hang.hang = true;
    const thorn = g.spawnUndead('zombie', 0, 0, -1);
    thorn.lurk = true;
    const all = [Height.W_HERO, Height.W_FOOT, Height.W_BOW, Height.W_HUNT, Height.W_KNIGHT] as const;
    for (const w of all) {
      expect(Height.hits(w, hang)).toBe(false);
      expect(Height.hits(w, thorn)).toBe(false);
    }
    const crow = g.spawnUndead('crow', 0, 0, -1);
    crow.fly = 12; // 剣は届き、槍と上からの矢は届かない
    expect([Height.hits(Height.W_HERO, crow), Height.hits(Height.W_FOOT, crow), Height.hits(Height.W_BOW, crow)]).toEqual([true, false, false]);
    crow.fly = 25; // 狩人の弓と騎士は届く
    expect([Height.hits(Height.W_HERO, crow), Height.hits(Height.W_HUNT, crow), Height.hits(Height.W_KNIGHT, crow)]).toEqual([false, true, true]);
    thorn.lurk = false; // 木から飛び出せば届く
    for (const w of all) expect(Height.hits(w, thorn)).toBe(true);
  });

  test('潜んでいる枝絡みは、主人公の剣の届く所にいても斬れない', () => {
    const g = newGame();
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    toDay(g);
    const k = g.body;
    const u = g.spawnUndead('zombie', k.x + Math.cos(k.facing) * 12, k.y + Math.sin(k.facing) * 12, -1);
    u.lurk = true; u.spd = 0;
    const hp = u.hp;
    run(g, 0.6, { input: () => ({ mx: 0, my: 0, aimX: u.x, aimY: u.y, attack: true, block: false, dodge: false, swap: false }), each: () => { u.lurk = true; } });
    expect(u.hp).toBe(hp);
  });
});

describe('主人公と住民の記録は一つ（§36）', () => {
  test('主人公の高い所の記録は、住民と同じ記録の、主人公である住民の所にある', () => {
    const g = newGame();
    const { p } = towerOf(g);
    heroAloft(g, p, 1);
    expect(g.watchPerch.get(g.heroRid)).toBe(Watch.heroAloft(g));
    const hr = Hero.heroOf(g)!;
    expect(Height.residentLevel(g, hr)).toBe(Height.H_PERCH);
  });

  test('台の上から別の住民に移れば、前の体は登り口に下り、高い所の記録は残らない', () => {
    const g = newGame();
    const { s, p } = towerOf(g);
    heroAloft(g, p, 1);
    const old = Hero.heroOf(g)!;
    const [next] = folk(g, s, 1);
    Hero.possess(g, next);
    expect(g.watchPerch.has(old.id)).toBe(false);
    expect(Watch.heroAloft(g)).toBeNull();
    expect(Math.hypot(old.x - p.foot.x, old.y - p.foot.y)).toBeLessThan(0.01);
    expect(Height.residentLevel(g, old)).toBe(Height.H_GROUND);
  });

  test('夜明けを越えても、上にいる主人公の記録は消えない', () => {
    const g = newGame();
    const { p } = towerOf(g);
    heroAloft(g, p, 1);
    Watch.onDawn(g);
    expect(Watch.heroAloft(g)).not.toBeNull();
  });
});
