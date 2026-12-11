// 主人公の一撃（src/game/body.ts の swingHit）：槍は幅を狭く遠くまで突き、剣・道具は広く薙ぐ（設計書 §38）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import { BODY, comboStep, hurtBody } from '../../src/game/body';
import { hurtResident, chipResident } from '../../src/game/residents';
import * as Watch from '../../src/game/watch';
import { newGame, noRaids, toDay, fencedOf, teleport, addAdults } from '../helpers/game';

function hero(job: 'watchman' | 'farmer'): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25; r.job = job; Hero.refreshBody(g);
  g.undead.length = 0;
  return g;
}

/** 主人公の向きから角度 ang・距離 d に屍者を置いて一振りし、当たったか。 */
function hits(g: Game, ang: number, d: number): boolean {
  const k = g.body;
  k.facing = 0; k.stamina = 100;
  const u = g.spawnUndead('zombie', k.x + Math.cos(ang) * d, k.y + Math.sin(ang) * d, -1);
  u.hp = 1e5;
  const hp = u.hp;
  // 当たる直前から 1 フレームだけ進める（屍者が歩み寄って間合いが変わらないように）。
  k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
  g.update(1 / 30, null);
  const hit = u.hp < hp;
  g.undead.length = 0;
  return hit;
}

describe('槍と剣の届き方', () => {
  test('見張り生まれの主人公は槍：正面なら剣より遠くまで届き、斜めには届かない', () => {
    const g = hero('watchman');
    expect(Hero.weaponOf(g).kind).toBe('spear');
    expect(hits(g, 0, BODY.attackRange + 7)).toBe(true); // 剣では届かない所
    expect(hits(g, 0.8, 24)).toBe(false); // 剣なら当たる斜め
    expect(hits(g, 0.3, 24)).toBe(true);
  });

  test('仕事道具（と剣）は広く薙ぐ：斜めにも当たり、槍ほど遠くへは届かない', () => {
    const g = hero('farmer');
    expect(Hero.weaponOf(g).kind).toBe('tool');
    expect(hits(g, 0.8, 24)).toBe(true);
    expect(hits(g, 0, BODY.attackRange + 7)).toBe(false);
  });
});

describe('当たりの手応え（§38）', () => {
  test('当たった敵は、打たれた向きへ一度にではなく数フレームかけて滑り、0.3 秒ほどで止まる', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1e5;
    const x0 = u.x;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    const x1 = u.x;
    expect(x1 - x0).toBeLessThan(8 * comboStep(g).knock); // 当たったフレームで全部は動かない（仕事道具は重い一振りで、押し戻しも大きい。§44）
    const xs: number[] = [];
    for (let i = 0; i < 10; i++) { g.update(1 / 30, null); xs.push(u.x); }
    expect(xs[2]).toBeGreaterThan(x1 + 2); // 続くフレームで滑る
    expect(u.kbX).toBeUndefined(); // 止まった
  });

  test('止めの一撃でも、亡骸は打たれた向きへ滑り、打たれた光は引く（倒れた後も白いままにならない）', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1;
    const x0 = u.x;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    expect(u.deadT).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) g.update(1 / 30, null);
    expect(u.x).toBeGreaterThan(x0 + 4);
    expect(u.hurtT).toBe(0);
  });

  test('当たりの閃きは当たり方で形を変える：剣・道具は斬る、槍は突く。血は打った向きへ飛び、地面に跡が残る', () => {
    for (const [job, style] of [['farmer', 'cut'], ['watchman', 'pierce']] as const) {
      const g = hero(job);
      const k = g.body;
      k.facing = 0; k.stamina = 100;
      const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
      u.hp = 1e5;
      g.fx.length = 0;
      k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
      g.update(1 / 30, null);
      const imp = g.fx.find((f) => f.kind === 'impact')!;
      expect(imp.style).toBe(style);
      expect(Math.abs(imp.angle!)).toBeLessThan(0.3); // 主人公から敵へ（右）
      expect(g.fx.find((f) => f.kind === 'blood')?.angle).toBeCloseTo(imp.angle!, 5);
      expect(g.fx.some((f) => f.kind === 'stain')).toBe(true);
    }
  });

  test('主人公の一撃が当たるとヒットストップを求め、外れたら求めない。止めるのは描画側で、世界の進みはそのまま', () => {
    const g = hero('farmer');
    const k = g.body;
    k.facing = 0; k.stamina = 100;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    g.update(1 / 30, null);
    expect(g.hitStop).toBe(0);
    const u = g.spawnUndead('zombie', k.x + 20, k.y, -1);
    u.hp = 1e5;
    k.action = 'attack'; k.actionT = BODY.attackHit - 0.01; k.hitDone = false;
    const t = g.clock.t;
    g.update(1 / 30, null);
    expect(g.hitStop).toBeGreaterThan(0);
    g.update(1 / 30, null);
    expect(g.clock.t).toBeGreaterThan(t);
  });
});

describe('打たれた人の血', () => {
  test('主人公・住民・騎士の血は打った者から離れる向きへ飛び、地面に少し残る。打った者が分からない血は残さない', () => {
    const g = hero('farmer');
    const k = g.body;
    k.hp = k.maxHp; k.blocking = false; k.invulnT = 0;
    g.fx.length = 0;
    hurtBody(g, 5, k.x + 20, k.y, 1, 'zombie', true); // 右から打たれる
    const blood = g.fx.find((f) => f.kind === 'blood')!;
    expect(Math.abs(Math.abs(blood.angle!) - Math.PI)).toBeLessThan(0.01); // 左へ飛ぶ
    expect(g.fx.find((f) => f.kind === 'stain')?.angle).toBeCloseTo(blood.angle!, 5);

    const r = g.residents.find((o) => o.alive && !o.inside && o.id !== g.heroRid && o.age >= 16)!;
    r.x = k.x + 10; r.y = k.y; r.dodge = undefined; g.watchPerch.delete(r.id);
    g.fx.length = 0;
    hurtResident(g, r, 1, 'zombie', false, { x: r.x, y: r.y - 20 }); // 上から打たれる
    expect(g.fx.find((f) => f.kind === 'blood')?.angle).toBeCloseTo(Math.PI / 2, 5);
    expect(g.fx.some((f) => f.kind === 'stain')).toBe(true);

    g.fx.length = 0;
    hurtResident(g, r, 1, 'wraith'); // 壁越しに啜られた傷のように、打った者が分からない
    expect(g.fx.some((f) => f.kind === 'blood')).toBe(true);
    expect(g.fx.some((f) => f.kind === 'stain')).toBe(false);
  });

  test('打った者が打たれた者と同じ場所にいる（足元から来た）時は、向きのない血にして、地面に残さない', () => {
    const g = hero('farmer');
    const r = g.residents.find((o) => o.alive && !o.inside && o.id !== g.heroRid && o.age >= 16)!;
    r.x = g.body.x + 10; r.y = g.body.y; r.dodge = undefined;
    g.fx.length = 0;
    hurtResident(g, r, 1, 'beetle', false, { x: r.x, y: r.y });
    expect(g.fx.find((f) => f.kind === 'blood')?.angle).toBeUndefined();
    expect(g.fx.some((f) => f.kind === 'stain')).toBe(false);
  });

  test('見張り台の上で打たれた血は台の面まで落ちて地面に残さず、梯子の途中なら地面まで落ちて梯子の下に残す', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    addAdults(g, s, 2);
    teleport(g, s.x, s.y);
    toDay(g);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    expect(rp.ladder, '見張り台には梯子がある').toBeTruthy();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 16 && o.id !== g.heroRid)!;
    r.inside = null; r.dodge = undefined;
    const hitAt = (h: number) => {
      const e = { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h, up: true };
      g.watchPerch.set(r.id, e); Watch.placeAloft(r, e);
      const pose = Watch.poseOf(g, r)!;
      g.fx.length = 0;
      r.hp = 100;
      hurtResident(g, r, 1, 'crow', false, { x: pose.x + 20, y: pose.y }); // 台の上に届くのは鴉
      return { pose, blood: g.fx.find((f) => f.kind === 'blood')!, stain: g.fx.find((f) => f.kind === 'stain') };
    };
    const top = hitAt(1);
    expect(top.pose.z).toBeGreaterThan(10);
    expect(top.blood.fall).toBeCloseTo(8, 5); // 胸の高さから台の面まで
    expect(top.stain).toBeUndefined();
    const mid = hitAt(0.45); // 梯子にしがみついている
    expect(mid.blood.fall).toBeCloseTo(mid.blood.z, 5); // 地面まで
    expect(mid.stain).toBeDefined();
    expect(Math.hypot(mid.stain!.x - rp.ladder!.lo.x, mid.stain!.y - rp.ladder!.lo.y)).toBeLessThan(0.01);
  });

  test('家の中で壁越しに啜られた住民の血は、外に描かない', () => {
    const g = hero('farmer');
    const b = g.buildings.find((o) => o.type === 'house')!;
    const r = g.residents.find((o) => o.alive && o.id !== g.heroRid && o.age >= 16)!;
    r.inside = b.id; r.x = g.body.x + 10; r.y = g.body.y; g.watchPerch.delete(r.id);
    g.fx.length = 0;
    hurtResident(g, r, 1, 'wraith');
    expect(r.hp).toBeLessThan(100);
    expect(g.fx.some((f) => f.kind === 'blood' || f.kind === 'stain')).toBe(false);
  });

  test('盾で受けきれずにとどめになった一撃も、打った者から離れる向きへ血が飛ぶ', () => {
    const g = hero('farmer');
    const r = g.residents.find((o) => o.alive && !o.inside && o.id !== g.heroRid && o.age >= 16)!;
    r.x = g.body.x + 10; r.y = g.body.y; r.dodge = undefined; g.watchPerch.delete(r.id);
    r.hp = 0.01;
    g.fx.length = 0;
    chipResident(g, r, 50, 'zombie', { x: r.x + 20, y: r.y });
    expect(g.fx.find((f) => f.kind === 'blood')?.angle).toBeCloseTo(Math.PI, 5);
  });
});
