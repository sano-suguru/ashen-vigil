// 主人公が見張り台・石段に登って射る（設計書 §36）：F で登り降り、上では下から届かない、引いて放つ、狙った時の場所へ飛ぶ矢。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as Body from '../../src/game/body';
import * as Watch from '../../src/game/watch';
import * as Height from '../../src/game/height';
import { BOW_DRAW } from '../../src/game/motion';
import { lightAt } from '../../src/game/light';
import { die, hurtResident } from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Werewolf from '../../src/game/werewolf';
import { findTarget } from '../../src/interact';
import { addAdults, fencedOf, jumpToDusk, newGame, noRaids, run, teleport, toDay } from '../helpers/game';
import { ringSegs, wallLv } from '../../src/game/ring';
import { BUILDING_SCALE } from '../../src/game/constants';
import { angleDiff } from '../../src/core/math';
import { N_BUILDING } from '../../src/world/world';
import { wallBetween } from '../../src/world/nav';

/** 主人公のそばの柵の村（夜の襲撃は止める）と、その見張り台。主人公は梯子の下に立つ。 */
function atTowerFoot(g: Game): { s: Settlement; tower: Game['buildings'][number] } {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  // 狩人は矢を作らない（作った矢が足されると、射た矢の数え方を確かめられない）。作りかけの手も止める。
  for (const o of g.rOf(s)) {
    if (o.job === 'hunter') o.job = 'farmer';
    if (o.task?.kind === 'fletch') o.task = null;
  }
  teleport(g, s.x, s.y);
  run(g, 1);
  const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
  expect(tower, '柵の村に見張り台がある').toBeTruthy();
  g.body.x = tower.doorX; g.body.y = tower.doorY;
  return { s, tower };
}

/** 動かない、倒れない屍者。 */
function dummy(g: Game, at: { x: number; y: number }): Game['undead'][number] {
  const u = g.spawnUndead('zombie', at.x, at.y, -1);
  u.hp = 1e6; u.spd = 0;
  return u;
}

/** 狙い (x, y) で、引く（draw）か離すかの入力。 */
function aimAt(x: number, y: number, draw: boolean): BodyInput {
  return { mx: 0, my: 0, aimX: x, aimY: y, attack: draw, draw, block: false, dodge: false, swap: false };
}

/** 台の上へ登り切らせる。 */
function climbUp(g: Game): Watch.Perch {
  expect(Watch.heroClimb(g)).toBe(true);
  run(g, Watch.LADDER_TIME + 0.2);
  const p = Watch.heroPerchOf(g);
  expect(p).not.toBeNull();
  return p!;
}

/** 台の上から、柵の外の向きへ遠さ d の点。 */
function outward(s: Settlement, p: { x: number; y: number }, d: number): { x: number; y: number } {
  const ox = p.x - s.x, oy = p.y - s.y, l = Math.hypot(ox, oy);
  return { x: p.x + (ox / l) * d, y: p.y + (oy / l) * d };
}

describe('主人公が登る（§36）', () => {
  test('梯子の下で登れ、登るには時間がかかり、登り切るまで高い所に立っていない', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    expect(Watch.heroClimbAt(g, g.body.x, g.body.y)).not.toBeNull();
    expect(Watch.heroClimb(g)).toBe(true);
    run(g, Watch.LADDER_TIME * 0.5);
    expect(Watch.heroPerchOf(g)).toBeNull();
    expect(Watch.heroPose(g)!.z).toBeGreaterThan(0);
    expect(Height.bodyLevel(g)).toBe(Height.H_CLIMB);
    run(g, Watch.LADDER_TIME);
    expect(Watch.heroPerchOf(g)).not.toBeNull();
    expect(Height.bodyLevel(g)).toBe(Height.H_PERCH);
    // 降りるにも時間がかかり、降り切れば地面に戻る。
    Watch.heroDescend(g);
    run(g, Watch.LADDER_TIME * 0.5);
    expect(Watch.heroAloft(g)).not.toBeNull();
    expect(Height.bodyLevel(g)).not.toBe(Height.H_PERCH);
    run(g, Watch.LADDER_TIME);
    expect(Watch.heroAloft(g)).toBeNull();
  });

  test('遠くからは登れない', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    g.body.x = tower.doorX + 60;
    expect(Watch.heroClimbAt(g, g.body.x, g.body.y)).toBeNull();
    expect(Watch.heroClimb(g)).toBe(false);
  });

  test('上に立てば下からの爪は届かず、鴉と死霊は届く。登っている途中は下から届く', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    Watch.heroClimb(g);
    run(g, Watch.LADDER_TIME * 0.5);
    let hp = g.body.hp;
    Body.hurtBody(g, 10, g.body.x + 10, g.body.y, 1, 'zombie');
    expect(g.body.hp).toBeLessThan(hp);
    run(g, Watch.LADDER_TIME);
    g.body.invulnT = 0;
    hp = g.body.hp;
    Body.hurtBody(g, 10, g.body.x + 10, g.body.y, 1, 'zombie');
    expect(g.body.hp).toBe(hp);
    g.body.invulnT = 0;
    Body.hurtBody(g, 10, g.body.x + 10, g.body.y, 1, 'crow');
    expect(g.body.hp).toBeLessThan(hp);
  });

  test('夜番がもう上にいても登れ、二人は別の所に立つ', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    const p = climbUp(g);
    expect(Math.hypot(p.x - rp.x, p.y - rp.y)).toBeGreaterThan(5);
    // 住民も、登り切って立てば体の場所が上の立つ所。保存では登り口に下ろす。
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    expect(Math.hypot(r.x - rp.x, r.y - rp.y)).toBeLessThan(0.01);
    const sr = g.save().residents.find((o) => o.id === r.id)!;
    expect(Math.hypot(sr.x - rp.foot.x, sr.y - rp.foot.y)).toBeLessThan(0.01);
    g.watchPerch.delete(r.id);
  });

  test('登り切れば体の場所も上の立つ所へ移り、降り始めれば登り口へ戻る。保存では登り口に下ろす', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    expect(Math.hypot(g.body.x - p.x, g.body.y - p.y)).toBeLessThan(0.01);
    const at = Watch.heroAloft(g)!.at;
    const saved = g.save().body;
    expect(Math.hypot(saved.x - at.x, saved.y - at.y)).toBeLessThan(0.01);
    Watch.heroDescend(g);
    run(g, 0.05);
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
  });

  test('台が壊れれば地面に落ち、また下から届く', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    toDay(g);
    climbUp(g);
    const at = { ...Watch.heroAloft(g)!.at };
    tower.broken = true;
    run(g, 0.1);
    expect(Watch.heroAloft(g)).toBeNull();
    expect(Height.bodyLevel(g)).not.toBe(Height.H_PERCH);
    // 建物の上に残らず、登り口に落ちる。
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
    tower.broken = false;
  });

  test('上に立つ住民が倒れれば、亡骸は登り口に残る', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    expect(Math.hypot(r.x - rp.x, r.y - rp.y)).toBeLessThan(0.01);
    die(g, r, '死霊に命を啜られた');
    expect(g.watchPerch.has(r.id)).toBe(false);
    const c = g.corpses.find((o) => o.rid === r.id);
    expect(c, '亡骸がある').toBeTruthy();
    expect(Math.hypot(c!.x - rp.foot.x, c!.y - rp.foot.y)).toBeLessThan(0.01);
  });

  test('上から射て倒した屍者は、主人公の倒した数に入る', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 10;
    const at = outward(s, p, 60);
    const u = dummy(g, at);
    u.hp = 1;
    const hr = Hero.heroOf(g)!;
    expect(hr, '主人公は住民でもある').toBeTruthy();
    const before = Hero.marked(hr, 'kills');
    run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x, at.y, true), each: () => { u.x = at.x; u.y = at.y; } });
    run(g, 1, { input: () => aimAt(at.x, at.y, false), each: () => { u.x = at.x; u.y = at.y; } });
    expect(u.deadT).toBeGreaterThan(0);
    expect(Hero.marked(hr, 'kills')).toBe(before + 1);
  });

  test('上に立つ見張りに主人公が移れば、体は登り口に下りる', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    Hero.possess(g, r);
    expect(g.watchPerch.has(r.id)).toBe(false);
    expect(Math.hypot(g.body.x - rp.foot.x, g.body.y - rp.foot.y)).toBeLessThan(0.01);
  });

  test('上で倒れた主人公は登り口に倒れ伏し、亡骸も登り口に残る', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    climbUp(g);
    const at = { ...Watch.heroAloft(g)!.at }, rid = g.heroRid!;
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'crow');
    run(g, 0.1);
    expect(Watch.heroAloft(g)).toBeNull();
    // 体力が尽きると、まず登り口に倒れ伏す（§45）。倒れている間にまた打たれれば死ぬ。
    expect(g.body.down).toBeTruthy();
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'crow');
    run(g, 0.1);
    const c = g.corpses.find((o) => o.rid === rid);
    expect(c, '亡骸がある').toBeTruthy();
    expect(Math.hypot(c!.x - at.x, c!.y - at.y)).toBeLessThan(0.01);
  });

  test('上で傷を負えば、血は上に立つ者の高さで散る（地面の近くに出ない）', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    toDay(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    r.hp = 100;
    g.fx.length = 0;
    hurtResident(g, r, 5, 'crow');
    const blood = g.fx.find((f) => f.kind === 'blood')!;
    expect(blood, '血が散る').toBeTruthy();
    expect(blood.z).toBeGreaterThan(rp.z);
    // 主人公も。
    climbUp(g);
    g.fx.length = 0;
    g.body.invulnT = 0;
    Body.hurtBody(g, 5, g.body.x + 5, g.body.y, 1, 'crow');
    const hb = g.fx.find((f) => f.kind === 'blood')!;
    expect(hb, '主人公の血が散る').toBeTruthy();
    expect(hb.z).toBeGreaterThan(Watch.heroAloft(g)!.perch.z);
  });

  test('上に立つ住民が獣に変われば、獣は登り口に出る', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    const u = Werewolf.turn(g, r);
    expect(g.watchPerch.has(r.id)).toBe(false);
    expect(Math.hypot(u.x - rp.foot.x, u.y - rp.foot.y)).toBeLessThan(0.01);
  });

  test('見張りが梯子の途中にいても、梯子の下では F で登れる（上の者と地面から話さない）', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    toDay(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 0.5, up: true });
    r.x = rp.foot.x; r.y = rp.foot.y;
    const t = findTarget(g);
    expect(t?.kind).toBe('perch');
    g.watchPerch.delete(r.id);
  });

  test('夜、上で倒れた見張りの亡骸が梯子の下にあっても、F で登れる（昼は亡骸が先）', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    die(g, r, '死霊に命を啜られた');
    g.body.x = rp.foot.x; g.body.y = rp.foot.y;
    toDay(g);
    expect(findTarget(g)?.kind).not.toBe('perch');
    jumpToDusk(g);
    run(g, 2);
    g.body.x = rp.foot.x; g.body.y = rp.foot.y;
    expect(g.night).toBe(true);
    expect(findTarget(g)?.kind).toBe('perch');
  });

  test('登っている途中に打たれても、体は登り口から押し出されない', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    Watch.heroClimb(g);
    const at = { ...Watch.heroAloft(g)!.at };
    run(g, Watch.LADDER_TIME * 0.4);
    Body.hurtBody(g, 5, g.body.x + 10, g.body.y, 1, 'zombie');
    run(g, 0.3);
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
    expect(Watch.heroAloft(g)).not.toBeNull();
  });
});

describe('主人公が上から射る（§36）', () => {
  test('引き切ってから離すと、狙った敵へ矢が飛んで当たり、集落の矢が一本減る', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 10;
    const at = outward(s, p, 80);
    const u = dummy(g, at);
    // マウスは敵から少し外れていても吸い付く。
    run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x + 12, at.y, true) });
    expect(Watch.heroAloft(g)!.aim).toBe(u.id);
    run(g, 0.05, { input: () => aimAt(at.x + 12, at.y, false), each: () => { u.x = at.x; u.y = at.y; } });
    expect(s.arrows).toBe(9);
    const hp = u.hp;
    run(g, 1, { each: () => { u.x = at.x; u.y = at.y; } });
    expect(u.hp).toBeLessThan(hp);
  });

  test('引き切る前に離せば射ない', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 10;
    const at = outward(s, p, 80);
    dummy(g, at);
    run(g, BOW_DRAW * 0.4, { input: () => aimAt(at.x, at.y, true) });
    run(g, 0.5, { input: () => aimAt(at.x, at.y, false) });
    expect(s.arrows).toBe(10);
  });

  test('飛ぶ間に敵が狙った所から離れれば外れ、矢は地面に刺さって残る', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 10;
    const at = outward(s, p, 110);
    const u = dummy(g, at);
    run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x, at.y, true), each: () => { u.x = at.x; u.y = at.y; } });
    run(g, 0.03, { input: () => aimAt(at.x, at.y, false), each: () => { u.x = at.x; u.y = at.y; } });
    const hp = u.hp;
    // 放った直後に、敵が横へ大きく動く。
    run(g, 1, { each: () => { u.x = at.x + 40; u.y = at.y; } });
    expect(u.hp).toBe(hp);
    expect(g.fx.some((f) => f.kind === 'arrow' && f.life > 2 && f.tx === at.x)).toBe(true);
  });

  test('狙いを付けずに射た矢も、落ちた所の敵に当たれば残らない', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 10;
    const at = outward(s, p, 80);
    // 敵のいない所へ射て、飛んでいる間に敵が落ちる所へ来る。
    run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x, at.y, true) });
    expect(Watch.heroAloft(g)!.aim).toBeNull();
    run(g, 0.03, { input: () => aimAt(at.x, at.y, false) });
    expect(s.arrows).toBe(9);
    expect(g.heroShots[0]?.uid).toBeNull();
    const u = dummy(g, at);
    const hp = u.hp;
    run(g, 1, { each: () => { u.x = at.x; u.y = at.y; } });
    expect(u.hp).toBeLessThan(hp);
    // 落ちた所に刺さった矢は残らない（狩人など、ほかの者の外れた矢は数えない）。
    expect(g.fx.some((f) => f.kind === 'arrow' && f.life > 2 && Math.hypot(f.tx! - at.x, f.ty! - at.y) < 30)).toBe(false);
  });

  test('走る敵は、足元を狙えば外れ、進む先にマウスを置いて射れば当たる', () => {
    const shotAt = (lead: number): boolean => {
      const g = newGame();
      const { s } = atTowerFoot(g);
      toDay(g);
      const p = climbUp(g);
      s.arrows = 10;
      const at = outward(s, p, 110);
      const u = dummy(g, at);
      // 台から見て横へ走る（速い敵）。
      const ox = at.x - p.x, oy = at.y - p.y, l = Math.hypot(ox, oy), hx = -oy / l, hy = ox / l, v = 45;
      // 向きも毎フレーム決める（屍者は止まっていても、まわりの物へ向きを変えることがある）。
      const head = Math.atan2(hy, hx);
      u.heading = head;
      let t = 0;
      const each = () => { u.x = at.x + hx * v * t; u.y = at.y + hy * v * t; u.moving = true; u.heading = head; t += 1 / 60; };
      run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x, at.y, true), each: () => { u.x = at.x; u.y = at.y; u.moving = true; u.heading = head; } });
      run(g, 1 / 60, { input: () => aimAt(u.x + hx * lead, u.y + hy * lead, false), each: () => { u.moving = true; u.heading = head; } });
      const sh = g.heroShots[0];
      expect(sh?.uid).toBe(u.id);
      run(g, 1, { each, step: 1 / 60 });
      // 外れた主人公の矢だけが、落ちた所に刺さって残る（住民の矢が当たっても数えない）。
      return !g.fx.some((f) => f.kind === 'arrow' && f.life > 2 && f.tx === sh!.x && f.ty === sh!.y);
    };
    expect(shotAt(0)).toBe(false);
    expect(shotAt(16)).toBe(true);
  });

  test('夜、灯りの届かない所の敵には印が付かず、灯りの中の敵には付く', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    climbUp(g);
    jumpToDusk(g);
    run(g, 40);
    expect(g.night).toBe(true);
    const p = Watch.heroPerchOf(g)!;
    g.body.offhand = 'shield';
    // 届く広さの内で、灯りの届かない所（見張り台の火籠の明かりの端より外）を探す。
    let dark: { x: number; y: number } | null = null;
    for (let d = 100; d < p.reach - 2 && !dark; d += 2) {
      const q = outward(s, p, d);
      if (lightAt(g, q.x, q.y) < 0.1) dark = q;
    }
    expect(dark, '届く広さの内に暗い所がある').not.toBeNull();
    dummy(g, dark!);
    expect(Body.aimTarget(g, dark!.x, dark!.y)).toBeNull();
    const lit = outward(s, p, 30);
    expect(lightAt(g, lit.x, lit.y)).toBeGreaterThanOrEqual(0.1);
    const u = dummy(g, lit);
    expect(Body.aimTarget(g, lit.x, lit.y)?.id).toBe(u.id);
  });

  test('木に紛れた敵には吸い付かない', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    const at = outward(s, p, 60);
    const u = dummy(g, at);
    u.lurk = true;
    expect(Body.aimTarget(g, at.x, at.y)).toBeNull();
    u.lurk = false;
    expect(Body.aimTarget(g, at.x, at.y)?.id).toBe(u.id);
  });

  test('上にいる間、川が変わって岸へ寄せる決まりは主人公を動かさない', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    Body.unstick(g);
    expect(Math.hypot(g.body.x - p.x, g.body.y - p.y)).toBeLessThan(0.01);
    run(g, 0.1);
    expect(Watch.heroAloft(g)).not.toBeNull();
  });

  test('矢が尽きたら石を落とし、集落の石が減る', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    const p = climbUp(g);
    s.arrows = 0; s.stock.stone = 5;
    const at = outward(s, p, 25);
    const u = dummy(g, at);
    run(g, 0.7, { input: () => aimAt(at.x, at.y, true) });
    run(g, 0.05, { input: () => aimAt(at.x, at.y, false) });
    expect(s.stock.stone).toBe(4);
    const hp = u.hp;
    run(g, 1, { each: () => { u.x = at.x; u.y = at.y; } });
    expect(u.hp).toBeLessThan(hp);
  });
});

describe('石段の登り口（§36）', () => {
  /** 石壁の輪の村で、石段のある壁と石段の向き。 */
  function stairVillage() {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    toDay(g);
    for (const b of g.bOf(s)) if (b.type === 'palisade' && b.progress >= 1) b.type = 'stonewall';
    g.navDirty = true;
    run(g, 0.2);
    const w = g.bOf(s).find((b) => Watch.hasStair(b) && b.progress >= 1 && !b.broken)!;
    const st = Watch.stairOf(w);
    const n = { x: -Math.sin(w.rot), y: Math.cos(w.rot) }, u = { x: Math.cos(w.rot), y: Math.sin(w.rot) };
    /** 石段の下の端から上へ k（0〜1）の所の、石段の線から集落の側へ r の点。 */
    const beside = (k: number, r: number) => ({ x: st.foot.x + (st.top.x - st.foot.x) * k + n.x * r, y: st.foot.y + (st.top.y - st.foot.y) * k + n.y * r });
    return { g, s, tower, w, st, n, u, beside };
  }
  /** 石段の内の縁から集落の側へ少しの所（石段の線から）。 */
  const SIDE = 4.5 * BUILDING_SCALE;

  test('石段の下半分の横（集落の側）に立っていても F で登れ、石段の内の縁の近くから上がり始める', () => {
    const { g, w, beside } = stairVillage();
    const at = beside(0.3, SIDE);
    const c = Watch.heroClimbAt(g, at.x, at.y)!;
    expect(c?.perch.bid).toBe(w.id);
    expect(Math.hypot(c.perch.foot.x - at.x, c.perch.foot.y - at.y)).toBeLessThan(Watch.HERO_CLIMB_R);
    // 下の端の登り口からは遠い（横から登れなければ、下の端まで歩くことになる）。
    const end = beside(0, 0);
    expect(Math.hypot(at.x - end.x, at.y - end.y)).toBeGreaterThan(Watch.HERO_CLIMB_R);
  });

  test('石段の横から登る時は、横の面まで歩いて面に沿って上がり、石段に乗る。宙に浮かず、石段の面より下を通らない', () => {
    const { g, w, beside } = stairVillage();
    const at = beside(0.3, SIDE);
    g.body.x = at.x; g.body.y = at.y;
    const c = Watch.heroClimbAt(g, at.x, at.y)!;
    const full = Watch.perchAt(g, g.settlements.find((q) => q.id === c.sid)!, Watch.stairOf(w).foot.x, Watch.stairOf(w).foot.y)!;
    expect(full.bid).toBe(w.id);
    // 石段を上がる速さは下の端からと同じ。横の面をよじ登る間は、目で追える長さがある。
    expect(c.perch.side, '石段の上へ踏み上がる点').toBeTruthy();
    const side = c.perch.side!;
    const speed = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, sec: number) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / sec;
    expect(speed(side.onto, c.perch.top, (Height.TOP_AT - side.at[2]) * c.perch.time)).toBeCloseTo(speed(full.foot, full.top, Height.TOP_AT * full.time), 3);
    expect((side.at[1] - side.at[0]) * c.perch.time).toBeGreaterThan(0.15);
    expect(side.at[0] * c.perch.time).toBeGreaterThan(0.05);
    expect(Watch.heroClimb(g)).toBe(true);
    const st = Watch.stairOf(w), len = Math.hypot(st.top.x - st.foot.x, st.top.y - st.foot.y), ux = (st.top.x - st.foot.x) / len, uy = (st.top.y - st.foot.y) / len;
    const zTop = c.perch.top.z;
    let onStair = false, rising = false;
    for (let i = 0; i < 60 && Watch.heroPerchOf(g) == null; i++) {
      run(g, c.perch.time / 30);
      const q = Watch.heroPose(g);
      if (!q) continue;
      // 石段の横の面まで歩いて石段の高さまで上がる間は、血は地面に落ち、上がる間は石段の方を向く。
      const e = Watch.heroAloft(g)!, o = side.onto, edge = side.edge;
      if (e.h > 0 && e.h < side.at[1]) expect(Watch.heroBleed(g).surface).toBe(0);
      if (e.h > side.at[0] + 0.005 && e.h < side.at[1] - 0.005) {
        // 石段の横の面に沿って上がる（宙に浮かない）。
        rising = true;
        expect(Math.abs(angleDiff(Watch.heroLook(g)!.face, Math.atan2(o.y - edge.y, o.x - edge.x)))).toBeLessThan(0.01);
        expect(Math.hypot(q.x - edge.x, q.y - edge.y)).toBeLessThan(0.01);
      }
      // 石段の幅の内では、その所の石段の面より下にいない（横の面を抜けない）。
      const k = ((q.x - st.foot.x) * ux + (q.y - st.foot.y) * uy) / len, off = Math.abs((q.x - st.foot.x) * -uy + (q.y - st.foot.y) * ux);
      if (off < 1.5 * BUILDING_SCALE - 0.5 && k > 0 && k < 1) { onStair = true; expect(q.z).toBeGreaterThanOrEqual(zTop * k - 0.5); }
    }
    expect(onStair, '石段の線の上を通る').toBe(true);
    expect(rising, '石段の高さまで上がる間を見た').toBe(true);
    expect(Watch.heroPerchOf(g)).not.toBeNull();
    // 降りる時も、横の面を降りる間は石段の方を向く。
    Watch.heroDescend(g);
    let falling = false;
    for (let i = 0; i < 90 && Watch.heroAloft(g); i++) {
      run(g, c.perch.time / 30);
      const e = Watch.heroAloft(g);
      if (!e || e.up !== false || !(e.h > side.at[0] + 0.005 && e.h < side.at[1] - 0.005)) continue;
      falling = true;
      expect(Math.abs(angleDiff(Watch.heroLook(g)!.face, Math.atan2(side.onto.y - side.edge.y, side.onto.x - side.edge.x)))).toBeLessThan(0.01);
    }
    expect(falling, '横の面を降りる間を見た').toBe(true);
  });

  test('石段の横の面に別の建物が接していれば、横からは登らない（建物をよじ登らない）', () => {
    const { g, s } = stairVillage();
    // 横の面のマスが石段のマスになっている石段を使う（壁の向きによっては、面のマスが石段の外の空いたマスになり、そこを塞いでも隣のマスの面から登れる）。
    const found = g.bOf(s).filter((b) => Watch.hasStair(b) && b.progress >= 1 && !b.broken).map((w) => {
      const st = Watch.stairOf(w), n = { x: -Math.sin(w.rot), y: Math.cos(w.rot) };
      const at = { x: st.foot.x + (st.top.x - st.foot.x) * 0.3 + n.x * SIDE, y: st.foot.y + (st.top.y - st.foot.y) * 0.3 + n.y * SIDE };
      const c = Watch.heroClimbAt(g, at.x, at.y);
      return { w, at, side: c?.perch.bid === w.id ? c.perch.side : undefined };
    }).find(({ w, side }) => side && g.world.navOwner[g.world.cellOf(side.edge.x, side.edge.y)] === w.id);
    expect(found, '横の面のマスが石段の石段がある').toBeTruthy();
    const { w, at, side } = found!;
    const k = g.world.cellOf(side!.edge.x, side!.edge.y), was = [g.world.nav[k], g.world.navOwner[k]];
    g.world.nav[k] = N_BUILDING; g.world.navOwner[k] = w.id + 100000;
    try {
      expect(Watch.heroClimbAt(g, at.x, at.y)?.perch.side).toBeUndefined();
    } finally {
      g.world.nav[k] = was[0]; g.world.navOwner[k] = was[1];
    }
  });

  test('石段の上半分の横からは登らない（横から見れば壁ほどの高さ）', () => {
    const { g, w, beside } = stairVillage();
    const at = beside(0.85, SIDE);
    expect(Watch.heroClimbAt(g, at.x, at.y)?.perch.bid).not.toBe(w.id);
  });

  test('下の端を少し越えた、集落の側の所からも登れる（下の端の登り口から測る）', () => {
    const { g, s, w, st, n, u } = stairVillage();
    const sf = Watch.perchAt(g, s, st.foot.x, st.foot.y)!.foot;
    const past = { x: st.foot.x - u.x * 5 + n.x * 6, y: st.foot.y - u.y * 5 + n.y * 6 };
    expect(wallBetween(g.world, past.x, past.y, sf.x, sf.y)).toBe(false);
    expect(Watch.heroClimbAt(g, past.x, past.y)?.perch.bid).toBe(w.id);
  });

  test('壁のすぐ外からは登れない', () => {
    const { g, w, st, n, beside } = stairVillage();
    // 石段は壁の線から内へ off 寄っている。
    const off = (st.top.x - w.x) * n.x + (st.top.y - w.y) * n.y;
    for (const k of [0.1, 0.3, 0.45, 0.6, 0.75, 0.9]) {
      const outside = beside(k, -off - 3);
      expect(Watch.heroClimbAt(g, outside.x, outside.y)).toBeNull();
    }
  });

  test('見張り台は梯子の下から HERO_CLIMB_R の内でだけ登れる', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    toDay(g);
    const f = Watch.heroClimbAt(g, tower.doorX, tower.doorY)!.perch.foot;
    const ix = tower.doorX - tower.x, iy = tower.doorY - tower.y, l = Math.hypot(ix, iy);
    const at = (r: number) => ({ x: f.x + (ix / l) * r, y: f.y + (iy / l) * r });
    expect(Watch.heroClimbAt(g, at(Watch.HERO_CLIMB_R - 2).x, at(Watch.HERO_CLIMB_R - 2).y)?.perch.bid).toBe(tower.id);
    expect(Watch.heroClimbAt(g, at(25).x, at(25).y)?.perch.bid).not.toBe(tower.id);
  });

  test('見張り台の梯子の下との間が建物で塞がれていれば登れない（体が建物を抜けて寄らない）', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    toDay(g);
    const f = Watch.heroClimbAt(g, tower.doorX, tower.doorY)!.perch.foot;
    const ix = tower.doorX - tower.x, iy = tower.doorY - tower.y, l = Math.hypot(ix, iy);
    const at = { x: f.x + (ix / l) * 14, y: f.y + (iy / l) * 14 };
    expect(Watch.heroClimbAt(g, at.x, at.y)?.perch.bid).toBe(tower.id);
    const ends = [g.world.cellOf(at.x, at.y), g.world.cellOf(f.x, f.y)];
    const k = [0.3, 0.4, 0.5, 0.6, 0.7].map((q) => g.world.cellOf(at.x + (f.x - at.x) * q, at.y + (f.y - at.y) * q)).find((c) => !ends.includes(c))!;
    expect(k).toBeDefined();
    const was = g.world.nav[k];
    g.world.nav[k] = N_BUILDING;
    try {
      expect(Watch.heroClimbAt(g, at.x, at.y)?.perch.bid).not.toBe(tower.id);
    } finally {
      g.world.nav[k] = was;
    }
  });

  test('石段の下に見張り台が建っていても、石段の横からは石段を登る（台の梯子へ取り違えない）', () => {
    const { g, s, tower, w, st, beside } = stairVillage();
    // 台の梯子の下（戸口で決まる）を、石段の下の端に重ねる。
    const sf = Watch.perchAt(g, s, st.foot.x, st.foot.y)!.foot;
    tower.doorX = sf.x; tower.doorY = sf.y;
    expect(Watch.perchAt(g, s, sf.x, sf.y)?.bid, '石段の下の端で、台が先に見つかる').toBe(tower.id);
    const at = beside(0.4, SIDE);
    expect(Watch.heroClimbAt(g, at.x, at.y)?.perch.bid).toBe(w.id);
  });
});

describe('高い所の上を歩く（§36）', () => {
  /** 移動の向き (mx, my) の入力。 */
  const walk = (mx: number, my: number): BodyInput => ({ mx, my, aimX: g0.x, aimY: g0.y, attack: false, block: false, dodge: false, swap: false });
  const g0 = { x: 0, y: 0 };

  test('見張り台の上では、台の広さの中だけ歩ける（降りずに、台の外へは出ない）', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    toDay(g);
    const p0 = { ...climbUp(g) };
    for (const [mx, my] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      run(g, 3, { input: () => walk(mx, my) });
      const p = Watch.heroPerchOf(g)!;
      expect(p, '上に立ったまま').not.toBeNull();
      expect(Math.hypot(p.x - tower.x, p.y - tower.y)).toBeLessThan(Watch.DECK_HALF * Math.SQRT2 + 0.5);
    }
    const p = Watch.heroPerchOf(g)!;
    expect(Math.hypot(p.x - p0.x, p.y - p0.y)).toBeGreaterThan(3);
    expect(Math.hypot(g.body.x - p.x, g.body.y - p.y)).toBeLessThan(0.01);
  });

  test('石壁の上では、登った石段の壁と両隣の壁の上を歩ける。その先・破れた壁へは行けない', () => {
    const g = newGame();
    const { s } = atTowerFoot(g);
    toDay(g);
    for (const b of g.bOf(s)) if (b.type === 'palisade' && b.progress >= 1) b.type = 'stonewall';
    g.navDirty = true;
    run(g, 0.2);
    const w = flankedStair(g, s);
    const f = Watch.stairOf(w).foot;
    const c = Watch.heroClimbAt(g, f.x, f.y)!;
    expect(c).toBeTruthy();
    g.body.x = c.perch.foot.x; g.body.y = c.perch.foot.y;
    expect(Watch.heroClimb(g)).toBe(true);
    run(g, Watch.STAIR_TIME + 0.2);
    const e = Watch.heroAloft(g)!;
    const R = Math.hypot(w.x - s.x, w.y - s.y), a0 = Math.atan2(w.y - s.y, w.x - s.x), seg = (Math.PI * 2) / ringSegs(s, wallLv(w, s));
    // 輪に沿って一方へ歩き続ける。
    const tan = () => { const p = e.perch, a = Math.atan2(p.y - s.y, p.x - s.x); return { mx: -Math.sin(a), my: Math.cos(a) }; };
    run(g, 12, { input: () => { const t = tan(); return walk(t.mx, t.my); } });
    const p = e.perch, a = Math.atan2(p.y - s.y, p.x - s.x);
    const da = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0)));
    expect(Watch.heroPerchOf(g)).not.toBeNull();
    expect(da).toBeGreaterThan(seg * 0.6);
    expect(da).toBeLessThanOrEqual(seg * 1.5 + 1e-6);
    expect(Math.abs(Math.hypot(p.x - s.x, p.y - s.y) - R)).toBeLessThan(1);
    // 両隣の壁が破れていれば、その上へは行けない。
    const at = (k: number) => ({ x: s.x + Math.cos(a0 + k * seg) * R, y: s.y + Math.sin(a0 + k * seg) * R });
    const next = g.bOf(s).find((o) => o !== w && o.type === 'stonewall' && Math.hypot(o.x - at(1).x, o.y - at(1).y) < 6)
      ?? g.bOf(s).find((o) => o !== w && o.type === 'stonewall' && Math.hypot(o.x - at(-1).x, o.y - at(-1).y) < 6)!;
    expect(Watch.perchStep(g, e, next.x, next.y)).not.toBeNull();
    next.broken = true;
    expect(Watch.perchStep(g, e, next.x, next.y)).toBeNull();
  });

  test('隣の壁の上に立っている間にその壁が破られたら、石段の下へ落ちる', () => {
    const { g, s, e, w, seg, R, a0 } = onWall();
    const next = neighbor(g, s, w, seg, R, a0);
    e.perch.x = next.x; e.perch.y = next.y;
    Watch.placeAloft(g.body, e);
    run(g, 0.1);
    expect(Watch.heroPerchOf(g)).not.toBeNull();
    next.broken = true;
    run(g, 0.1);
    expect(Watch.heroAloft(g)).toBeNull();
  });

  test('石段から離れた所で降りる時は、石段の上まで歩いて戻ってから降りる（体が飛ばない）', () => {
    const { g, s, e, w, seg, R, a0 } = onWall();
    const home = { x: e.perch.x, y: e.perch.y };
    const next = neighbor(g, s, w, seg, R, a0);
    e.perch.x = next.x; e.perch.y = next.y;
    Watch.placeAloft(g.body, e);
    Watch.heroDescend(g);
    let jump = 0, last = { x: g.body.x, y: g.body.y };
    run(g, 6, { each: () => { jump = Math.max(jump, Math.hypot(g.body.x - last.x, g.body.y - last.y)); last = { x: g.body.x, y: g.body.y }; }, until: () => !Watch.heroAloft(g) });
    expect(Watch.heroAloft(g)).toBeNull();
    // 歩いて戻る間は少しずつ動き、飛ぶのは、登り切った所から降りる時（もとからの、立つ所から登り口まで）だけ。
    expect(jump).toBeLessThanOrEqual(Math.hypot(home.x - e.at.x, home.y - e.at.y) + 2); // 戻り切る最後の一歩の分
    expect(Math.hypot(next.x - e.at.x, next.y - e.at.y)).toBeGreaterThan(Math.hypot(home.x - e.at.x, home.y - e.at.y) + 10);
  });
});

/** 石壁の輪にして、石段から石壁の上へ登り切った主人公。 */
function onWall() {
  const g = newGame();
  const { s } = atTowerFoot(g);
  toDay(g);
  for (const b of g.bOf(s)) if (b.type === 'palisade' && b.progress >= 1) b.type = 'stonewall';
  g.navDirty = true;
  run(g, 0.2);
  const w = flankedStair(g, s);
  const f = Watch.stairOf(w).foot;
  const c = Watch.heroClimbAt(g, f.x, f.y)!;
  g.body.x = c.perch.foot.x; g.body.y = c.perch.foot.y;
  expect(Watch.heroClimb(g)).toBe(true);
  run(g, Watch.STAIR_TIME + 0.2);
  const e = Watch.heroAloft(g)!;
  const R = Math.hypot(w.x - s.x, w.y - s.y), a0 = Math.atan2(w.y - s.y, w.x - s.x), seg = (Math.PI * 2) / ringSegs(s, wallLv(w, s));
  return { g, s, e, w, seg, R, a0 };
}

/** 両隣も石壁の、石段のある壁（隣が門だと、その先へは歩けない）。 */
function flankedStair(g: Game, s: Settlement): Game['buildings'][number] {
  const w = g.bOf(s).find((b) => {
    if (!Watch.hasStair(b) || b.progress < 1 || b.broken) return false;
    const R = Math.hypot(b.x - s.x, b.y - s.y), a0 = Math.atan2(b.y - s.y, b.x - s.x), seg = (Math.PI * 2) / ringSegs(s, wallLv(b, s));
    return [1, -1].every((k) => g.bOf(s).some((o) => o.type === 'stonewall' && Math.hypot(o.x - s.x - Math.cos(a0 + k * seg) * R, o.y - s.y - Math.sin(a0 + k * seg) * R) < 6));
  });
  expect(w, '両隣が石壁の石段').toBeTruthy();
  return w!;
}

/** 石段の壁の隣の石壁。 */
function neighbor(g: Game, s: Settlement, w: Game['buildings'][number], seg: number, R: number, a0: number): Game['buildings'][number] {
  const at = (k: number) => ({ x: s.x + Math.cos(a0 + k * seg) * R, y: s.y + Math.sin(a0 + k * seg) * R });
  return g.bOf(s).find((o) => o !== w && o.type === 'stonewall' && Math.hypot(o.x - at(1).x, o.y - at(1).y) < 6)
    ?? g.bOf(s).find((o) => o !== w && o.type === 'stonewall' && Math.hypot(o.x - at(-1).x, o.y - at(-1).y) < 6)!;
}
