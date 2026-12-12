// 屍馬（設計書 §28）：ひらけた所で獲物との間が 60〜140 なら、嘶く予兆の後にまっすぐ突進する。
// 当たれば屍者の倍の一撃（住民ははね飛ぶ）。柵や建物に突っ込むと傷を与え、自分も倒れて起き上がれない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, CHARGE } from '../../src/game/undead';
import { B_BATTLE, B_FARM, B_SWAMP } from '../../src/world/terrain';
import { isWall, isGate } from '../../src/game/buildings';
import * as Gate from '../../src/game/gate';
import * as Village from '../../src/game/village';
import { newGame, run, addAdults, noRaids, toDay } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import { CELL } from '../../src/game/constants';
import { friendlyPassable } from '../../src/world/nav';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

/** 集落から離れた、ひらけた空き地に屍馬を一体置き、主人公を的にする。 */
function horseFacingBody(g: Game, gap: number): ReturnType<Game['spawnUndead']> {
  noRaids(g);
  toDay(g);
  // ひらけた横一列を探す（屍馬から主人公までの間に何もない所）
  // 集落の外の、まわりの行を順に見る（世界ごとに水や森の場所が違うので、決まった一列だけを見ない）。
  for (const [x, y] of [-1, 1].flatMap((sx) => [0, -120, 120, -240, 240, -360, 360].flatMap((dy) => Array.from({ length: 25 }, (_, i) => [g.home.x + sx * (500 + i * 40), g.home.y + dy])))) {
    let ok = true;
    for (let s = -20; s <= gap + 20; s += 4) if (g.world.nav[g.world.cellOf(x + s, y)] !== 0) { ok = false; break; }
    if (!ok) continue;
    const u = g.spawnUndead('horse', x, y, -1);
    u.sid = g.home.id;
    g.body.x = x + gap; g.body.y = y;
    u.targetKind = 'body';
    return u;
  }
  throw new Error('ひらけた所が見つからない');
}

describe('屍馬', () => {
  test('体力 90、ふだんは屍者より少し速いだけ', () => {
    expect(USTATS.horse.hp).toBe(90);
    expect(USTATS.horse.speed).toBeGreaterThan(USTATS.zombie.speed);
    expect(USTATS.horse.speed).toBeLessThan(USTATS.zombie.speed * 1.5);
  });

  test('ひらけた所で主人公との間が 60〜140 なら、嘶く予兆（0.7 秒）の後に突進して当たる', () => {
    const g = newGame();
    const u = horseFacingBody(g, 100);
    const hp = g.body.hp;
    run(g, 0.2, { each: keepNight(g) });
    expect(u.rearT).toBeGreaterThan(0); // 嘶いている
    expect(g.body.hp).toBe(hp);
    run(g, CHARGE.rear + CHARGE.time, { keepKnight: false, each: () => { keepNight(g)(); g.body.invulnT = 0; } });
    expect(g.body.hp).toBeLessThan(hp);
  });

  test('近すぎても遠すぎても突進しない', () => {
    for (const gap of [30, 200]) {
      const g = newGame();
      const u = horseFacingBody(g, gap);
      run(g, 0.3, { each: keepNight(g) });
      expect(u.rearT ?? 0).toBe(0);
      expect(u.dashT ?? 0).toBe(0);
    }
  });

  test('回避の最中の主人公はすり抜け、突進はまっすぐ走り抜けて、そのあと息を整える', () => {
    const g = newGame();
    const u = horseFacingBody(g, 100);
    const hp = g.body.hp;
    run(g, CHARGE.rear + 0.05, { each: keepNight(g) });
    expect(u.dashT).toBeGreaterThan(0);
    run(g, CHARGE.time, { keepKnight: false, each: () => { keepNight(g)(); g.body.invulnT = 0.3; } });
    expect(g.body.hp).toBe(hp);
    expect(u.restT ?? 0).toBeGreaterThan(0);
  });

  test('当たった住民は傷を負い、はね飛ばされる。噛まないので感染しない', () => {
    const g = newGame();
    const u = horseFacingBody(g, 100);
    g.body.x = g.home.x - 900;
    const [r] = addAdults(g, g.home, 1);
    r.x = u.x + 6; r.y = u.y; r.task = null; r.hp = 100;
    u.dashX = 1; u.dashY = 0; u.dashT = CHARGE.time;
    const x0 = r.x;
    UndeadSys.update(g, 1 / 30);
    expect(100 - r.hp).toBeGreaterThanOrEqual(USTATS.horse.dmg * CHARGE.dmgMul * 0.9);
    expect(r.x - x0).toBeGreaterThan(8);
    expect(r.infectedDay).toBeUndefined();
  });

  test('はね飛ばされた住民は、柵の手前で止まり、柵の向こうへは飛ばない', () => {
    const g = newGame();
    const u = horseFacingBody(g, 100);
    g.body.x = g.home.x - 900;
    // 屍馬の前に、南北に立つ柵を一枚立てる（マスの境に線が来るようにして、厚さ一マスの柵にする）。
    const wx = Math.floor((u.x + 24) / CELL) * CELL + CELL / 2;
    const w = g.addBuilding(g.home, 'palisade', wx, u.y, Math.PI / 2, true);
    Village.rebuildNav(g);
    const [r] = addAdults(g, g.home, 1);
    r.x = wx - 9; r.y = u.y; r.task = null; r.hp = 100;
    u.x = r.x - 6;
    expect(friendlyPassable(g.world.nav[g.world.cellOf(r.x, r.y)])).toBe(true);
    u.dashX = 1; u.dashY = 0; u.dashT = CHARGE.time;
    UndeadSys.update(g, 1 / 30);
    expect(r.hp).toBeLessThan(100);
    expect(r.x, '柵の手前にいる').toBeLessThan(w.x);
    expect(friendlyPassable(g.world.nav[g.world.cellOf(r.x, r.y)])).toBe(true);
  });

  test('突進のまま柵に突っ込むと、柵に大きな傷を与え、自分は倒れて 2.5 秒起き上がれない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    // 自分の集落の柵の一区画の外側に置き、柵へ向けて走らせる。
    // 門は昼は開いていて通れる（§31）ので、門でない柵を選ぶ。
    let wall = g.bOf(g.home).find((b) => isWall(b.type) && !isGate(b.type) && b.progress >= 1 && !b.broken);
    if (!wall) { const b = Village.plan(g, g.home, 'palisade')!; b.progress = 1; wall = b; g.navDirty = true; run(g, 0.1); }
    const w = wall!;
    // 柵を新しく立てた区画が門なら、閉めておく（閉じた門はアンデッドには柵と同じ。§31）。
    if (isGate(w.type)) { Gate.setOpen(g, w, false); run(g, 0.1); }
    const ox = w.x - g.home.x, oy = w.y - g.home.y, l = Math.hypot(ox, oy);
    const u = g.spawnUndead('horse', w.x + (ox / l) * 30, w.y + (oy / l) * 30, -1);
    u.sid = g.home.id;
    g.body.x = g.home.x - 2000;
    // 門のそばを通る住民がいれば集落の真ん中へ移す（通り道の住民に当たると、柵の手前で止まる）。
    for (const r of g.rOf(g.home)) if (Math.hypot(r.x - u.x, r.y - u.y) < 80 || Math.hypot(r.x - w.x, r.y - w.y) < 80) { r.x = g.home.x; r.y = g.home.y; r.task = null; }
    const hp = w.hp;
    u.dashX = -ox / l; u.dashY = -oy / l; u.dashT = CHARGE.time;
    run(g, 0.5, { each: keepNight(g) });
    expect(w.hp).toBeLessThanOrEqual(hp - CHARGE.wallDmg + 1);
    expect(u.staggerT).toBeGreaterThan(CHARGE.down - 0.6);
  });

  test('突進で家を破れば、中の者は外へ出される（ほかの破る道と同じ）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && b.progress >= 1 && !b.broken)!;
    expect(house, '家がある').toBeTruthy();
    const [r] = addAdults(g, g.home, 1);
    Residents.enter(g, r, house);
    house.hp = 1;
    // 家の戸口と反対の側から、家へ向けて走らせる。
    const ox = house.x - house.doorX, oy = house.y - house.doorY, l = Math.hypot(ox, oy) || 1;
    const far = Math.max(house.w, house.d) / 2 + 14;
    const u = g.spawnUndead('horse', house.x + (ox / l) * far, house.y + (oy / l) * far, -1);
    u.sid = g.home.id;
    g.body.x = g.home.x - 2000;
    u.dashX = -ox / l; u.dashY = -oy / l; u.dashT = CHARGE.time;
    for (let i = 0; i < 30 && !house.broken; i++) { u.burnT = 0; UndeadSys.update(g, 1 / 30); }
    expect(house.broken).toBe(true);
    expect(r.inside).toBeNull();
    expect(house.occupants).not.toContain(r.id);
  });

  test('古戦場と農地から来る群れの屍者の枠の 8% ほどが屍馬になる。6 日目から、一つの群れに三体まで', () => {
    const g = newGame();
    const N = 4000;
    let battle = 0, farm = 0, swamp = 0, early = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.promoteHorse(g, {}, { biome: B_BATTLE }, 8, 'zombie') === 'horse') battle++;
      if (UndeadSys.promoteHorse(g, {}, { biome: B_FARM }, 8, 'zombie') === 'horse') farm++;
      if (UndeadSys.promoteHorse(g, {}, { biome: B_SWAMP }, 8, 'zombie') === 'horse') swamp++;
      if (UndeadSys.promoteHorse(g, {}, { biome: B_FARM }, 3, 'zombie') === 'horse') early++;
    }
    expect(battle / N).toBeGreaterThan(0.06); expect(battle / N).toBeLessThan(0.1);
    expect(farm / N).toBeGreaterThan(0.06); expect(farm / N).toBeLessThan(0.1);
    expect(swamp).toBe(0);
    expect(early).toBe(0);
    const raid = {};
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.promoteHorse(g, raid, { biome: B_BATTLE }, 8, 'zombie') === 'horse') n++;
    expect(n).toBe(3);
  });
});
