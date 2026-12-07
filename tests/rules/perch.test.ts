// 主人公が見張り台・石段に登って射る（設計書 §36）：F で登り降り、上では下から届かない、引いて放つ、狙った時の場所へ飛ぶ矢。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as Body from '../../src/game/body';
import * as Watch from '../../src/game/watch';
import { BOW_DRAW } from '../../src/game/motion';
import { lightAt } from '../../src/game/light';
import { die } from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Werewolf from '../../src/game/werewolf';
import * as Travel from '../../src/game/travel';
import * as Funeral from '../../src/game/funeral';
import * as UndeadSys from '../../src/game/undead';
import { findTarget } from '../../src/interact';
import { addAdults, fencedOf, jumpToDusk, newGame, noRaids, run, teleport, toDay } from '../helpers/game';

/** 主人公のそばの柵の村（夜の襲撃は止める）と、その見張り台。主人公は梯子の下に立つ。 */
function atTowerFoot(g: Game): { s: Settlement; tower: Game['buildings'][number] } {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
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
    expect(g.body.perched).toBeFalsy();
    run(g, Watch.LADDER_TIME);
    expect(Watch.heroPerchOf(g)).not.toBeNull();
    expect(g.body.perched).toBe(true);
    // 降りるにも時間がかかり、降り切れば地面に戻る。
    Watch.heroDescend(g);
    run(g, Watch.LADDER_TIME * 0.5);
    expect(g.heroPerch).not.toBeNull();
    expect(g.body.perched).toBe(false);
    run(g, Watch.LADDER_TIME);
    expect(g.heroPerch).toBeNull();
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
    const at = g.heroPerch!.at;
    const saved = g.save().body;
    expect(Math.hypot(saved.x - at.x, saved.y - at.y)).toBeLessThan(0.01);
    expect(saved.perched).toBe(false);
    Watch.heroDescend(g);
    run(g, 0.05);
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
  });

  test('台が壊れれば地面に落ち、また下から届く', () => {
    const g = newGame();
    const { tower } = atTowerFoot(g);
    toDay(g);
    climbUp(g);
    const at = { ...g.heroPerch!.at };
    tower.broken = true;
    run(g, 0.1);
    expect(g.heroPerch).toBeNull();
    expect(g.body.perched).toBe(false);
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

  test('上で倒れた主人公の亡骸は、登り口に残る', () => {
    const g = newGame();
    atTowerFoot(g);
    toDay(g);
    climbUp(g);
    const at = { ...g.heroPerch!.at }, rid = g.heroRid!;
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'crow');
    run(g, 0.1);
    expect(g.heroPerch).toBeNull();
    const c = g.corpses.find((o) => o.rid === rid);
    expect(c, '亡骸がある').toBeTruthy();
    expect(Math.hypot(c!.x - at.x, c!.y - at.y)).toBeLessThan(0.01);
  });

  test('上に立つ住民が旅に出れば、登り口に下りてから出る（台の上に描かれ続けない）', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    const to = g.settlements.find((o) => o !== s && !o.fallen)!;
    Travel.startTrip(g, r, 'migrant', to, to.x, to.y);
    expect(g.watchPerch.has(r.id)).toBe(false);
    expect(Watch.poseOf(g, r)).toBeNull();
    expect(Math.hypot(r.x - rp.foot.x, r.y - rp.foot.y)).toBeLessThan(0.01);
  });

  test('鴉は上に立つ者を、その高さまで降りてつつく（塔の中ほどをつつかない）', () => {
    const g = newGame();
    const { s, tower } = atTowerFoot(g);
    toDay(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    const e = { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true };
    g.watchPerch.set(r.id, e);
    Watch.climb(g, s, r, rp.foot, 0.01);
    // 立つ所のそばに、弔われていない亡骸を置き、その上に鴉を一羽。
    const [d] = addAdults(g, s, 1);
    d.x = rp.foot.x; d.y = rp.foot.y; d.alive = false; d.task = null; d.inside = null;
    const c = Funeral.addCorpse(g, d, false);
    const [u] = UndeadSys.spawnFlock(g, c, 1);
    u.cooldown = 0; u.x = c.x; u.y = c.y - 20;
    g.body.x = s.x - 2000; g.body.y = s.y;
    r.hp = 100;
    let at: number | null = null;
    run(g, 4, {
      each: () => {
        // 朝の降りる決まりに降ろされないよう、上に立たせ続ける。
        e.h = 1; e.up = true; g.watchPerch.set(r.id, e); Watch.placeAloft(r, e);
        if (at == null && r.hp < 100) at = u.fly ?? 0;
      },
      until: () => at != null,
    });
    expect(at, 'つついた').not.toBeNull();
    expect(at!).toBeGreaterThan(rp.z);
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
    const at = { ...g.heroPerch!.at };
    run(g, Watch.LADDER_TIME * 0.4);
    Body.hurtBody(g, 5, g.body.x + 10, g.body.y, 1, 'zombie');
    run(g, 0.3);
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(0.01);
    expect(g.heroPerch).not.toBeNull();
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
    expect(g.heroPerch!.aim).toBe(u.id);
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
    expect(g.heroPerch!.aim).toBeNull();
    run(g, 0.03, { input: () => aimAt(at.x, at.y, false) });
    expect(s.arrows).toBe(9);
    expect(g.heroShots[0]?.uid).toBeNull();
    const u = dummy(g, at);
    const hp = u.hp;
    run(g, 1, { each: () => { u.x = at.x; u.y = at.y; } });
    expect(u.hp).toBeLessThan(hp);
    expect(g.fx.some((f) => f.kind === 'arrow' && f.life > 2)).toBe(false);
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
      u.heading = Math.atan2(hy, hx);
      let t = 0;
      const each = () => { u.x = at.x + hx * v * t; u.y = at.y + hy * v * t; u.moving = true; t += 1 / 60; };
      run(g, BOW_DRAW + 0.2, { input: () => aimAt(at.x, at.y, true), each: () => { u.x = at.x; u.y = at.y; u.moving = true; } });
      run(g, 1 / 60, { input: () => aimAt(u.x + hx * lead, u.y + hy * lead, false), each: () => { u.moving = true; } });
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
    // 届く広さの内で、灯りの届かない所（見張り台の火皿の明かりの端より外）を探す。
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
    expect(g.heroPerch).not.toBeNull();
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
