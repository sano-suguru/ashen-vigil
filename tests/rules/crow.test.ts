// 屍喰い鴉（設計書 §28）：弔われない亡骸が 30 秒ほど野ざらしになると、三〜五羽の群れが降りてくる（昼でも夜でも）。
// 亡骸をついばむと、その晩に起き上がる。亡骸のまわりに来た者へ急降下してつつく（感染しない）。
// 一羽は一太刀で落ち、斬られると残りは散って舞う。亡骸が弔われると飛び去る。
import { bodyOf } from '../../src/game/arms';
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Corpse, Undead } from '../../src/game/types';
import * as UndeadSys from '../../src/game/undead';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import { USTATS, CROW } from '../../src/game/undead';
import { BODY } from '../../src/game/body';
import { newGame, run, addAdults, noRaids, toDay, toDusk, standSpot, fencedOf, teleport, clearFallen } from '../helpers/game';
import * as Watch from '../../src/game/watch';

/** 集落から離れた野に、弔われていない亡骸を置く（主人公は少し離れた所に）。 */
function bareCorpse(g: Game, dx = 900, dy = 0): Corpse {
  const [r] = addAdults(g, g.home, 1);
  r.task = null; r.inside = null;
  // 野の、場所（町の跡・墓所など）の外で、人が立てる所（亡骸とそのまわり 40）に置く。
  let x = g.home.x + dx;
  const y = g.home.y + dy;
  const clear = (x: number) => !g.world.sites.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 60) && [0, 30, -30].every((o) => Residents.canStand(g, x + o, y));
  for (let k = 0; k < 40 && !clear(x); k++) x += 40;
  r.x = x; r.y = y;
  r.alive = false;
  g.body.x = x - 300; g.body.y = g.home.y;
  return Funeral.addCorpse(g, r, false);
}

const crowsOf = (g: Game, c: Corpse): Undead[] => g.undead.filter((u) => u.kind === 'crow' && u.flock === c.id && u.deadT <= 0);

describe('屍喰い鴉', () => {
  test('一羽は弱く、主人公の一太刀で落ちる', () => {
    expect(USTATS.crow.hp).toBe(8);
    expect(BODY.damage).toBeGreaterThanOrEqual(USTATS.crow.hp);
  });

  test('亡骸が 30 秒ほど野ざらしになると、昼でも三〜五羽の群れが降りてくる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    run(g, CROW.wait - 2);
    expect(crowsOf(g, c).length).toBe(0);
    run(g, 3);
    const n = crowsOf(g, c).length;
    expect(n).toBeGreaterThanOrEqual(CROW.min);
    expect(n).toBeLessThanOrEqual(CROW.max);
  });

  test('夜明けの光でも崩れない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    const flock = UndeadSys.spawnFlock(g, c, 4);
    UndeadSys.endNight(g);
    run(g, 3);
    expect(flock.every((u) => u.burnT === 0 && u.deadT <= 0)).toBe(true);
  });

  test('一つの集落のまわりに群れは三つまで', () => {
    const g = newGame();
    clearFallen(g); // 昨夜倒れた町の人の亡骸にも群れが降りる
    noRaids(g);
    toDay(g);
    const cs = [0, 1, 2, 3].map((i) => bareCorpse(g, 900, -300 + i * 200));
    run(g, CROW.wait + 1);
    expect(cs.filter((c) => crowsOf(g, c).length > 0).length).toBe(CROW.flocks);
  });

  test('ついばまれた亡骸は傷み、翌晩ではなくその晩に起き上がる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    expect(c.riseDay).toBe(g.clock.day + 1);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 45, { until: () => !!c.rotted });
    expect(c.rotted).toBe(true);
    expect(c.riseDay).toBe(g.clock.day);
  });

  test('夜についばまれて傷めば、その場で起き上がる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    toDusk(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 45, { until: () => !!c.rotted, each: () => { for (const u of g.undead) u.burnT = 0; } });
    expect(c.rotted).toBe(true);
    expect(g.corpses.includes(c)).toBe(false);
    expect(g.undead.some((u) => u.kind === 'zombie' && u.rid === c.rid)).toBe(true);
  });

  test('亡骸のまわりに来た住民に急降下してつつく。一撃は弱く、噛まないので感染しない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    // 一撃の強さを 1 フレームの減りで測るので、鴉は一羽にする（群れだと二羽が同じフレームにつつくことがある）。
    const flock = UndeadSys.spawnFlock(g, c, 1);
    // 舞い降りてくる遠さはランダムに決まるので、亡骸の上まで来た所から始める。
    for (const u of flock) { u.cooldown = 0; u.x = c.x; u.y = c.y - 20; }
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    let worst = 0, last = 100;
    run(g, 4, {
      each: () => {
        r.x = c.x + 30; r.y = c.y; r.task = null; r.inside = null;
        worst = Math.max(worst, last - r.hp); last = r.hp;
      },
    });
    expect(r.hp).toBeLessThan(100);
    expect(r.alive).toBe(true);
    expect(worst).toBeLessThanOrEqual(CROW.hit * 100 / bodyOf(r.job, r.age).hp + 1e-9); // 健康は体の大きさに対する割合（§44）
    expect(r.infectedDay).toBeUndefined();
  });

  test('地面の者へは、胸の高さまで降りてつつく（頭の上の宙でつつかない）', () => {
    for (const d of [20, 40]) {
      const g = newGame();
      noRaids(g);
      toDay(g);
      const c = bareCorpse(g);
      const [u] = UndeadSys.spawnFlock(g, c, 1);
      u.cooldown = 0; u.x = c.x; u.y = c.y - 10; u.fly = 30; // 高く舞っていた所から
      const [r] = addAdults(g, g.home, 1);
      r.hp = 100;
      let fly = -1;
      run(g, 4, {
        each: () => {
          r.x = c.x + d; r.y = c.y - 10; r.task = null; r.inside = null;
          if (fly < 0 && r.hp < 100) fly = u.fly ?? 0;
        },
        until: () => fly >= 0,
      });
      expect(fly, `${d}`).toBeGreaterThanOrEqual(0);
      expect(Math.abs(fly - 8), `${d}`).toBeLessThan(4); // 胸の高さ（足元 + 8）
    }
  });

  test('亡骸から離れた者は襲わない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    // 一撃の強さを 1 フレームの減りで測るので、鴉は一羽にする（群れだと二羽が同じフレームにつつくことがある）。
    const flock = UndeadSys.spawnFlock(g, c, 1);
    for (const u of flock) u.cooldown = 0;
    const [r] = addAdults(g, g.home, 1);
    r.hp = 100;
    run(g, 4, { each: () => { r.x = c.x + CROW.r + 30; r.y = c.y; r.task = null; r.inside = null; } });
    expect(r.hp).toBe(100);
  });

  test('一羽が斬られると、群れの残りは散って高く舞い、しばらくして亡骸へ戻る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    const flock = UndeadSys.spawnFlock(g, c, 4);
    run(g, 8);
    UndeadSys.damageUndead(g, flock[0], BODY.damage, 0, 0);
    expect(flock[0].deadT).toBeGreaterThan(0);
    const rest = flock.slice(1);
    expect(rest.every((u) => (u.scatterT ?? 0) > 0)).toBe(true);
    run(g, 1.5);
    expect(rest.every((u) => (u.fly ?? 0) > 20)).toBe(true);
    run(g, CROW.scatter + 4);
    expect(rest.every((u) => (u.scatterT ?? 0) <= 0)).toBe(true);
    expect(rest.every((u) => Math.hypot(u.x - c.x, u.y - c.y) < 30)).toBe(true);
  });

  test('亡骸が担がれると、群れは飛び去っていなくなる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 3);
    g.body.x = c.x; g.body.y = c.y;
    expect(Funeral.shoulder(g, c)).toBeNull();
    run(g, CROW.leave + 1);
    expect(crowsOf(g, c).length).toBe(0);
  });

  test('亡骸が弔われてなくなると、群れは飛び去る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = bareCorpse(g);
    UndeadSys.spawnFlock(g, c, 4);
    run(g, 3);
    g.corpses = g.corpses.filter((o) => o !== c);
    run(g, CROW.leave + 1);
    expect(crowsOf(g, c).length).toBe(0);
  });
});

/** 主人公の集落の田畑の内に、弔われていない亡骸を置き、鴉の群れを降ろす。 */
function crowedAtHome(g: Game): Corpse {
  const s = g.home;
  const p = standSpot(g, s.x, s.y, 230, (x, y) => !g.bOf(s).some((b) => Math.hypot(b.x - x, b.y - y) < 60))!;
  const [r] = addAdults(g, s, 1);
  Residents.leave(g, r);
  r.task = null; r.x = p.x; r.y = p.y;
  r.alive = false;
  const c = Funeral.addCorpse(g, r, false);
  UndeadSys.spawnFlock(g, c, 4);
  return c;
}

describe('住民が鴉から身を守る（§28）', () => {
  test('鴉につつかれたら、亡骸から離れる向きへ、鴉の輪の外まで逃げる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedAtHome(g);
    const [r] = addAdults(g, g.home, 1);
    Residents.leave(g, r);
    r.x = c.x + 30; r.y = c.y;
    Residents.hurtResident(g, r, 1, 'crow');
    expect(r.task?.kind).toBe('flee');
    expect(Math.hypot(r.task!.x - c.x, r.task!.y - c.y)).toBeGreaterThan(CROW.r);
    expect(r.task!.x).toBeGreaterThan(c.x - 10); // 亡骸を越えて逃げない
  });

  test('鴉の群がる亡骸のそばへ行く仕事は選ばない（運ぶ人は別）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedAtHome(g);
    run(g, 2, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    for (const r of g.rOf(g.home)) {
      const t = r.task;
      if (!t || r.inside != null || (t.targetId === c.id && (t.kind === 'haul' || t.kind === 'rite'))) continue;
      if (t.kind === 'flee') continue;
      expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeGreaterThan(CROW.r);
    }
  });

  test('その亡骸を運ぶ人は、つつかれても手を止めない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedAtHome(g);
    const [r] = addAdults(g, g.home, 1);
    Residents.leave(g, r);
    r.x = c.x; r.y = c.y;
    r.task = { kind: 'haul', phase: 0, t: 0, x: c.x, y: c.y, targetId: c.id };
    Residents.hurtResident(g, r, 1, 'crow');
    expect(r.task?.kind).toBe('haul');
  });

  test('矢のある集落の狩人は、亡骸に群がる鴉を輪の外から射落とす', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedAtHome(g);
    const [h] = addAdults(g, g.home, 1);
    Residents.leave(g, h);
    h.job = 'hunter';
    h.task = null;
    const p = standSpot(g, c.x, c.y, 130)!;
    h.x = p.x; h.y = p.y;
    g.home.arrows = 40;
    const crows = () => g.undead.filter((u) => u.kind === 'crow' && u.flock === c.id && u.deadT <= 0).length;
    const n0 = crows();
    // 鴉が狩人を襲わないよう、急降下だけ止める（射るテストに絞る）。
    run(g, 12, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    expect(g.home.arrows).toBeLessThan(40);
    expect(crows()).toBeLessThan(n0);
    expect(Math.hypot(h.x - c.x, h.y - c.y)).toBeGreaterThan(CROW.r);
  });

  test('夜の見張りの矢は残す（それより少なければ鴉を射ない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedAtHome(g);
    const [h] = addAdults(g, g.home, 1);
    Residents.leave(g, h);
    h.job = 'hunter';
    h.task = null;
    const p = standSpot(g, c.x, c.y, 130)!;
    h.x = p.x; h.y = p.y;
    g.home.arrows = Watch.ARROW_LOW;
    run(g, 6, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    expect(g.home.arrows).toBe(Watch.ARROW_LOW);
  });
});

describe('高い所の者をつつく（§36）', () => {
  // 登り切って立つ者（h = 1）と、梯子の途中の者（h = 0.5。体は登り口、描く所は梯子の途中）。
  for (const h of [1, 0.5]) {
    test(`鴉は、見張り台の${h >= 1 ? '上に立つ' : '梯子を登る途中の'}者の描く所とその高さまで降りてつつく`, () => {
      const g = newGame();
      noRaids(g);
      const s = fencedOf(g);
      addAdults(g, s, 4);
      teleport(g, s.x, s.y);
      run(g, 1);
      toDay(g);
      const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
      expect(tower, '柵の村に見張り台がある').toBeTruthy();
      const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
      const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
      const e = { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h, up: true };
      // 登り口のそばに弔われていない亡骸を置き、その上に鴉を一羽。
      const [d] = addAdults(g, s, 1);
      d.x = rp.foot.x; d.y = rp.foot.y; d.alive = false; d.task = null; d.inside = null;
      const c = Funeral.addCorpse(g, d, false);
      const [u] = UndeadSys.spawnFlock(g, c, 1);
      u.cooldown = 0; u.x = c.x; u.y = c.y - 20;
      g.body.x = s.x - 2000; g.body.y = s.y;
      r.hp = 100;
      let hit: { x: number; y: number; fly: number; pose: { x: number; y: number; z: number } } | null = null;
      run(g, 4, {
        each: () => {
          // 朝の降りる決まりに動かされないよう、同じ所に留め続ける。
          e.h = h; e.up = true; g.watchPerch.set(r.id, e); Watch.placeAloft(r, e); r.task = null;
          if (!hit && r.hp < 100) hit = { x: u.x, y: u.y, fly: u.fly ?? 0, pose: Watch.poseOf(g, r)! };
        },
        until: () => hit != null,
      });
      expect(hit, 'つついた').not.toBeNull();
      expect(Math.hypot(hit!.x - hit!.pose.x, hit!.y - hit!.pose.y)).toBeLessThan(8);
      expect(hit!.fly).toBeGreaterThan(hit!.pose.z + 4); // 獲物の胸の高さ（足元 + 8）の近くでつつく
    });
  }
});
