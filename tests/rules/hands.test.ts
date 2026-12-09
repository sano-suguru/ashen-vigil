// 盾か松明か（設計書 §44）：住民の守り手と騎士は、立つ所の明るさで持ち替える。松明を持つ手では弾けず、盾で受けられない（主人公と同じ）。
// 盾で受けた一撃は、主人公と同じくスタミナと引き換えに少しだけ通り、スタミナが尽きると構えが崩れる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Brawl from '../../src/game/brawl';
import * as Hands from '../../src/game/hands';
import * as Residents from '../../src/game/residents';
import * as UndeadSys from '../../src/game/undead';
import { lightAt, nextLightFrame } from '../../src/game/light';
import { chapelOf } from '../../src/game/settlement';
import { bodyOf } from '../../src/game/arms';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, knightOf, newGame, noRaids, run, teleport } from '../helpers/game';

/** 主人公のそばの柵の村の夜。襲撃は止め、主人公は聖堂の中に。 */
function night(): { g: Game; s: Settlement } {
  const g = newGame();
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  run(g, 1);
  jumpToDusk(g);
  g.undead.length = 0;
  g.body.inside = chapelOf(g, s)!.id;
  nextLightFrame(g, true);
  return { g, s };
}

/** 置いてある灯りの、明るい所と暗い所。 */
function spots(g: Game, s: Settlement): { lit: { x: number; y: number }; dark: { x: number; y: number } } {
  let lit = null as { x: number; y: number } | null, dark = null as { x: number; y: number } | null;
  for (let d = 0; d < 600 && (!lit || !dark); d += 6) {
    for (let a = 0; a < Math.PI * 2; a += 0.3) {
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d, l = lightAt(g, x, y, true);
      if (!lit && l > Hands.HANDS.bright + 0.1) lit = { x, y };
      if (!dark && l < Hands.HANDS.dark - 0.05) dark = { x, y };
    }
  }
  if (!lit || !dark) throw new Error('明るい所と暗い所が見つからない');
  return { lit, dark };
}

/** 手を決め直させて、松明を持っているか。 */
function decide(g: Game, key: string): boolean {
  const h = g.hands.get(key);
  if (h) h.t = 0;
  Hands.update(g, 0.01);
  return Hands.holdsTorch(g, key);
}

describe('盾か松明か（§44）', () => {
  test('騎士は暗がりで松明を取り、明るい所で戦う時だけ盾に替える。駆けつける間（戦っていない間）は松明のまま', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const { lit, dark } = spots(g, s);
    const key = 'n' + n.id;
    n.x = dark.x; n.y = dark.y;
    expect(decide(g, key)).toBe(true);
    n.x = lit.x; n.y = lit.y;
    expect(decide(g, key)).toBe(true); // 敵がいない：持ったまま
    UndeadSys.spawn(g, 'zombie', lit.x + 30, lit.y, -1);
    expect(decide(g, key)).toBe(false); // 明るい所で戦う：盾
    n.x = dark.x; n.y = dark.y;
    expect(decide(g, key)).toBe(true);
  });

  test('明るさが松明を取る所と盾に替える所の間なら、いま持っている物のまま', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const key = 'n' + n.id;
    let mid = null as { x: number; y: number } | null;
    for (let d = 0; d < 600 && !mid; d += 3) for (let a = 0; a < Math.PI * 2 && !mid; a += 0.2) {
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d, l = lightAt(g, x, y, true);
      if (l > Hands.HANDS.dark + 0.03 && l < Hands.HANDS.bright - 0.03) mid = { x, y };
    }
    expect(mid).toBeTruthy();
    n.x = mid!.x; n.y = mid!.y;
    UndeadSys.spawn(g, 'zombie', mid!.x + 30, mid!.y, -1);
    g.hands.set(key, { torch: true, t: 0 });
    expect(decide(g, key)).toBe(true);
    g.hands.set(key, { torch: false, t: 0 });
    expect(decide(g, key)).toBe(false);
  });

  test('夜に武器を取る時は、明るい所でなければ松明を持って出る', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const key = 'n' + n.id;
    const { lit } = spots(g, s);
    let mid = null as { x: number; y: number } | null;
    for (let d = 0; d < 600 && !mid; d += 3) for (let a = 0; a < Math.PI * 2 && !mid; a += 0.2) {
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d, l = lightAt(g, x, y, true);
      if (l > Hands.HANDS.dark + 0.03 && l < Hands.HANDS.bright - 0.03) mid = { x, y };
    }
    n.x = mid!.x; n.y = mid!.y;
    g.hands.delete(key);
    Hands.update(g, 0.01);
    expect(Hands.holdsTorch(g, key)).toBe(true);
    n.x = lit.x; n.y = lit.y;
    g.hands.delete(key);
    Hands.update(g, 0.01);
    expect(Hands.holdsTorch(g, key)).toBe(false);
  });

  test('振りかぶりに気づいて構えている間は持ち替えない。昼は誰も松明を持たない', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const { dark } = spots(g, s);
    const key = 'n' + n.id;
    n.x = dark.x; n.y = dark.y;
    g.hands.set(key, { torch: false, t: 0 });
    const z = UndeadSys.spawn(g, 'zombie', dark.x + 16, dark.y, -1);
    z.winding = true; z.attackT = 0.1;
    const start = Residents.nowOf(g) - z.attackT;
    g.parryPlan.set(key, { last: -1e9, plans: [{ foe: z.id, start, parry: false, dodge: false, end: start + UndeadSys.USTATS.zombie.wind + 0.1 }] });
    expect(decide(g, key)).toBe(false);
    // 振り下ろして、届いた後の間も過ぎた。
    z.winding = false;
    g.clock.t += UndeadSys.USTATS.zombie.wind + 0.1;
    expect(decide(g, key)).toBe(true);
    jumpToDawn(g);
    Hands.update(g, 0.01);
    expect(g.hands.size).toBe(0);
  });

  test('松明を持つ手では弾きにいかない（主人公と同じ）', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const key = 'n' + n.id;
    const m: Brawl.Fighter = { kind: 'npc', id: n.id, x: n.x, y: n.y };
    g.hands.set(key, { torch: true, t: 99 });
    let any = false;
    for (let i = 0; i < 40; i++) {
      const z = UndeadSys.spawn(g, 'zombie', n.x + 16, n.y, -1);
      z.winding = true; z.attackT = 0;
      g.parryPlan.delete(key);
      any ||= Brawl.willParry(g, m, z, 100, false);
      z.winding = false;
    }
    expect(any).toBe(false);
  });
});

describe('盾で受ける（§44）', () => {
  /** 柵の内の夜番と、その夜番を狙って振りかぶる屍者。夜番はその振りかぶりに気づいていて、弾かないと決めている。 */
  function guardFacing(torch: boolean, kind: 'zombie' | 'worm' = 'zombie') {
    const { g, s } = night();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight')!;
    if (r.inside != null) Residents.leave(g, r);
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    r.hp = 100; r.stamina = undefined; r.heading = 0; r.state = 'fight';
    const z = UndeadSys.spawn(g, kind, r.x + 14, r.y, -1);
    z.hp = z.maxHp = 9999;
    z.targetKind = 'resident'; z.targetId = r.id; z.winding = true; z.attackT = UndeadSys.USTATS[kind].wind - 0.001; z.cooldown = 0;
    g.parryPlan.set('r' + r.id, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g) - z.attackT, parry: false, dodge: false, end: Residents.nowOf(g) + 9 }] });
    g.hands.set('r' + r.id, { torch, t: 99 });
    const strike = () => { z.x = r.x + 14; z.y = r.y; r.heading = 0; UndeadSys.update(g, 0.01); };
    return { g, s, r, z, strike };
  }

  test('気づいた一撃を盾で受けると、スタミナが減り、傷は少しだけ通る。噛まれても感染しない', () => {
    const { g, r, z, strike } = guardFacing(false);
    (g.rng as { chance?: unknown }).chance = () => true; // 噛まれれば必ず感染するくじにしても
    try { strike(); } finally { delete (g.rng as { chance?: unknown }).chance; }
    expect(z.winding).toBe(false);
    const full = UndeadSys.USTATS.zombie.dmg * 100 / bodyOf(r.job, r.age).hp;
    expect(r.stamina).toBeLessThan(bodyOf(r.job, r.age).stamina);
    expect(100 - r.hp).toBeGreaterThan(0);
    expect(100 - r.hp).toBeLessThan(full * 0.2);
    expect(r.infectedDay).toBeUndefined();
  });

  test('スタミナが尽きると構えが崩れ、半分の傷を受けてよろめく', () => {
    const { r, strike } = guardFacing(false);
    r.stamina = 1;
    strike();
    const full = UndeadSys.USTATS.zombie.dmg * 100 / bodyOf(r.job, r.age).hp;
    expect(r.stamina).toBe(0);
    expect(100 - r.hp).toBeCloseTo(full * 0.5, 3);
    expect(r.cooldown).toBeGreaterThanOrEqual(1);
  });

  test('松明を持つ手と、下から来る長虫は、盾で受けられない', () => {
    for (const [torch, kind] of [[true, 'zombie'], [false, 'worm']] as const) {
      const { r, strike } = guardFacing(torch, kind);
      strike();
      expect(r.stamina).toBeUndefined();
      expect(100 - r.hp).toBeCloseTo(UndeadSys.USTATS[kind].dmg * 100 / bodyOf(r.job, r.age).hp, 3);
    }
  });

  test('騎士も、気づいた一撃を盾で受ける（鎧を通った後の重さだけスタミナが減る）', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    n.hp = n.maxHp; n.stamina = undefined; n.facing = 0; n.action = 'none';
    const z = UndeadSys.spawn(g, 'zombie', n.x + 14, n.y, -1);
    z.hp = z.maxHp = 9999;
    z.targetKind = 'npc'; z.targetId = n.id; z.winding = true; z.attackT = UndeadSys.USTATS.zombie.wind - 0.001; z.cooldown = 0;
    g.parryPlan.set('n' + n.id, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g) - z.attackT, parry: false, dodge: false, end: Residents.nowOf(g) + 9 }] });
    g.hands.set('n' + n.id, { torch: false, t: 99 });
    z.x = n.x + 14; z.y = n.y; n.facing = 0;
    UndeadSys.update(g, 0.01);
    expect(z.winding).toBe(false);
    expect(n.stamina).toBeLessThan(bodyOf('knight', 30).stamina);
    expect(n.maxHp - n.hp).toBeGreaterThan(0);
    expect(n.maxHp - n.hp).toBeLessThan(UndeadSys.USTATS.zombie.dmg * 0.2);
  });
});
