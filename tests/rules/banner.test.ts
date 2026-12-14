// 旗持ちの骸骨（設計書 §28）：自分は弱い。旗のまわりのアンデッドが勢いづく（歩み・攻撃・怯まない）。
// 仲間の後ろに付き、騎士が近づくと下がる。倒れると勢いづいていた者が一度だけ足を止める。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, RALLY } from '../../src/game/undead';
import { B_BATTLE, B_FARM } from '../../src/world/terrain';
import { newGame, run, noRaids, toDay } from '../helpers/game';
import { N_FREE } from '../../src/world/world';

/** 集落の東の、集落から離れた空き地（騎士からも遠い）。集落へ向かう道筋に木や岩がない所（足止めされると追い越しが測れない）。 */
function field(g: Game): { x: number; y: number } {
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  // 500 から外へ探し、なければ内へ（集落に近いほど住民や見張りが寄ってくるので、遠い方を先に）。
  const ds: number[] = [];
  for (let d = 500; d < 800; d += 8) ds.push(d);
  for (let d = 492; d >= 360; d -= 8) ds.push(d);
  for (const d of ds)
    for (const oy of [0, -40, 40, -80, 80, -120, 120]) {
      const x = g.home.x + d, y = g.home.y + oy;
      let open = true;
      for (let dy = -16; dy <= 16 && open; dy += 8) for (let dx = -120; dx <= 16 && open; dx += 8) open = g.world.nav[g.world.cellOf(x + dx, y + dy)] === N_FREE;
      if (open) return { x, y };
    }
  throw new Error('東に開けた所がない');
}

describe('旗持ちの骸骨', () => {
  test('自分は骸骨兵より弱く、構えを持たない', () => {
    expect(USTATS.banner.hp).toBeLessThan(USTATS.skeleton.hp);
    expect(USTATS.banner.guard).toBe(0);
  });

  test('旗のまわりのアンデッドは勢いづき、範囲の外や主は勢いづかない', () => {
    const g = newGame();
    const p = field(g);
    const bn = g.spawnUndead('banner', p.x, p.y, -1);
    const near = g.spawnUndead('zombie', p.x + RALLY.r - 10, p.y, -1);
    const bloated = g.spawnUndead('bloated', p.x, p.y + 30, -1);
    const far = g.spawnUndead('zombie', p.x + RALLY.r + 30, p.y, -1);
    const knight = g.spawnUndead('deadknight', p.x - 20, p.y, -1);
    UndeadSys.updateRally(g);
    expect(near.rally).toBe(true);
    expect(bloated.rally).toBe(true);
    expect(far.rally).toBe(false);
    expect(knight.rally).toBe(false);
    expect(bn.rally).toBe(false); // 自分の旗では勢いづかない
  });

  test('勢いづいた屍者は、斬られても怯まない（ふだんは攻撃の予備動作が止まる）', () => {
    const g = newGame();
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.winding = true;
    UndeadSys.damageUndead(g, z, 1, 0, 0);
    expect(z.winding).toBe(false);
    g.spawnUndead('banner', p.x + 20, p.y, -1);
    UndeadSys.updateRally(g);
    z.winding = true;
    UndeadSys.damageUndead(g, z, 1, 0, 0);
    expect(z.winding).toBe(true);
  });

  test('勢いづいた屍者は 2 割速く集落へ向かう', () => {
    const walked = (withBanner: boolean): number => {
      const g = newGame();
      noRaids(g);
      toDay(g);
      const p = field(g);
      const z = g.spawnUndead('zombie', p.x, p.y, -1);
      z.sid = g.home.id;
      if (withBanner) { const bn = g.spawnUndead('banner', p.x + 30, p.y, -1); bn.sid = g.home.id; }
      const d0 = Math.hypot(z.x - g.home.x, z.y - g.home.y);
      for (const u of g.undead) u.burnT = 0;
      run(g, 3, { each: () => { for (const u of g.undead) { u.burnT = 0; } } });
      return d0 - Math.hypot(z.x - g.home.x, z.y - g.home.y);
    };
    const plain = walked(false), rallied = walked(true);
    expect(plain).toBeGreaterThan(5);
    expect(rallied / plain).toBeGreaterThan(1.1);
  });

  test('旗が倒れると、勢いづいていた者が一度だけ足を止め、骸骨兵は構えも崩れる', () => {
    const g = newGame();
    const p = field(g);
    const bn = g.spawnUndead('banner', p.x, p.y, -1);
    const sk = g.spawnUndead('skeleton', p.x + 20, p.y, -1);
    const z = g.spawnUndead('zombie', p.x - 20, p.y, -1);
    const out = g.spawnUndead('zombie', p.x + RALLY.r + 40, p.y, -1);
    UndeadSys.updateRally(g);
    UndeadSys.damageUndead(g, bn, 999, 0, 0);
    expect(sk.staggerT).toBeGreaterThanOrEqual(RALLY.shaken);
    expect(sk.guard).toBe(0);
    expect(z.staggerT).toBeGreaterThanOrEqual(RALLY.shaken);
    expect(out.staggerT).toBe(0);
  });

  test('仲間がいれば前に出ず、仲間より集落の奥に付く。騎士が近づくと下がる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const ally = g.spawnUndead('zombie', p.x - 20, p.y, -1);
    ally.sid = g.home.id;
    // 仲間より集落に近い所に置く。仲間の通り道からは少しずらす（真後ろから来ると、待っている旗持ちを押して一緒に進む）。
    const bn = g.spawnUndead('banner', p.x - 30, p.y + 14, -1);
    bn.sid = g.home.id;
    const toHome = (u: typeof bn) => Math.hypot(u.x - g.home.x, u.y - g.home.y);
    expect(toHome(bn)).toBeLessThan(toHome(ally));
    run(g, 4, { each: () => { for (const u of g.undead) u.burnT = 0; } });
    // 仲間が追い越すまで待ち、仲間の後ろ（集落から見て奥）に付く。
    expect(toHome(bn)).toBeGreaterThan(toHome(ally) + 20);
    // 騎士が近づくと、騎士から離れる。
    g.body.x = bn.x + 30; g.body.y = bn.y;
    const k0 = Math.hypot(bn.x - g.body.x, bn.y - g.body.y);
    run(g, 1, { each: () => { for (const u of g.undead) u.burnT = 0; } });
    expect(Math.hypot(bn.x - g.body.x, bn.y - g.body.y)).toBeGreaterThanOrEqual(k0 - 1);
  });

  test('打ちかかる構えの途中で騎士に寄られた旗持ちは、構えた姿のまま下がらない（構えを解いて下がる）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const bn = g.spawnUndead('banner', p.x, p.y, -1);
    bn.sid = g.home.id;
    bn.winding = true; bn.attackT = 0.1;
    g.body.x = bn.x + 30; g.body.y = bn.y;
    let moved = 0;
    run(g, 1, { each: () => { for (const u of g.undead) u.burnT = 0; }, until: () => { if (bn.moving) { moved++; expect(bn.winding).toBe(false); } return false; } });
    expect(moved).toBeGreaterThan(0);
  });

  test('骸骨兵の枠から、古戦場の群れでは 15% ほど、ほかでは 5% ほどが旗持ちになり、一つの群れに二体まで', () => {
    const g = newGame();
    const N = 4000;
    let battle = 0, farm = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.promoteBanner(g, {}, { biome: B_BATTLE }, 'skeleton') === 'banner') battle++;
      if (UndeadSys.promoteBanner(g, {}, { biome: B_FARM }, 'skeleton') === 'banner') farm++;
    }
    expect(battle / N).toBeGreaterThan(0.12); expect(battle / N).toBeLessThan(0.18);
    expect(farm / N).toBeGreaterThan(0.03); expect(farm / N).toBeLessThan(0.07);
    // 屍者の枠からは出ない。一つの群れに二体まで。
    expect(UndeadSys.promoteBanner(g, {}, { biome: B_BATTLE }, 'zombie')).toBe('zombie');
    const raid = { banners: 0 };
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.promoteBanner(g, raid, { biome: B_BATTLE }, 'skeleton') === 'banner') n++;
    expect(n).toBe(2);
  });
});
