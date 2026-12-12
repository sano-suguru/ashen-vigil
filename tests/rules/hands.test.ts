// 盾か松明か（設計書 §44）：住民の守り手と騎士は、立つ所の明るさで持ち替える。松明を持つ手では弾けず、盾で受けられない（主人公と同じ）。
// 盾で受けた一撃は、主人公と同じくスタミナと引き換えに少しだけ通り、スタミナが尽きると構えが崩れる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Brawl from '../../src/game/brawl';
import * as Hands from '../../src/game/hands';
import * as Residents from '../../src/game/residents';
import * as UndeadSys from '../../src/game/undead';
import * as Npc from '../../src/game/npc';
import * as Watch from '../../src/game/watch';
import { lightAt, lightSources, nextLightFrame } from '../../src/game/light';
import { chapelOf } from '../../src/game/settlement';
import { COMBO, GUARD_BITE, HIT, STAMINA, bodyOf } from '../../src/game/arms';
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
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight' && o.job !== 'watchman')!; // 逃げ出すかも見る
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

  test('受けきれた間は踏みとどまり、退く印も逃げ出しもしない。構えが崩れたら、打たれた時と同じく退き、逃げ出す', () => {
    for (const broke of [false, true]) {
      const { g, s, r, strike } = guardFacing(false);
      if (broke) r.stamina = 1;
      g.watchRoused.set(s.id, new Map([[r.id, false]]));
      r.task = null;
      strike();
      expect(g.watchRoused.get(s.id)!.get(r.id), `崩れた ${broke}`).toBe(broke);
      expect((r.task as { kind: string } | null)?.kind === 'flee', `崩れた ${broke}`).toBe(broke);
      expect(r.hp).toBeLessThan(100);
    }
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

describe('松明と盾の効き目は主人公と同じ（§44）', () => {
  test('松明を持つ騎士の一振りは、死霊・死者の荷車・凍え屍に深く通り、穢れの樹に火を移す。火のない刃は凍え屍に通りにくい', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    n.facing = 0;
    const hurt = (kind: 'wraith' | 'cart' | 'zombie' | 'tree', torch: boolean, frost = false) => {
      g.hands.set('n' + n.id, { torch, t: 99 });
      const u = UndeadSys.spawn(g, kind, n.x + 20, n.y, -1);
      if (frost) u.variant = 'frost';
      u.hp = u.maxHp = 9999;
      Npc.swing(g, n, u, COMBO.sword[0]);
      return { dmg: 9999 - u.hp, u };
    };
    expect(hurt('wraith', true).dmg / hurt('wraith', false).dmg).toBeCloseTo(1.6);
    expect(hurt('cart', true).dmg / hurt('cart', false).dmg).toBeCloseTo(UndeadSys.CART.torch);
    expect(hurt('zombie', true, true).dmg / hurt('zombie', false).dmg).toBeCloseTo(1.6);
    expect(hurt('zombie', false, true).dmg / hurt('zombie', false).dmg).toBeCloseTo(0.8);
    expect(hurt('tree', true).u.fireT).toBe(UndeadSys.TREE.burn);
    expect(hurt('tree', false).u.fireT).toBeUndefined();
  });

  test('松明の手のとどめなら、膨れ屍は破れずに焼け崩れ、人狼の傷は癒えない（住民の一撃も同じ）', () => {
    const { g, s } = night();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.job !== 'knight')!;
    for (const torch of [true, false]) {
      g.gas.length = 0;
      const b = UndeadSys.spawn(g, 'bloated', r.x + 20, r.y, -1);
      b.hp = 1;
      Residents.strikeFoe(g, b, 50, 0, 'blunt', { st: COMBO.tool[0], hit: HIT.melee, torch });
      expect(g.gas.length, `松明 ${torch}`).toBe(torch ? 0 : 1);
      const w = UndeadSys.spawn(g, 'werewolf', r.x + 20, r.y, -1);
      w.hp = w.maxHp = 9999;
      Residents.strikeFoe(g, w, 50, 0, 'blunt', { st: COMBO.tool[0], hit: HIT.melee, torch });
      expect((w.scar ?? 0) > 0).toBe(torch);
    }
    expect(g.strikeFire).toBe(false);
  });

  test('盾を構えて予兆を待つ間は、スタミナの戻りが遅い（松明の手には盾がないので遅くならない）', () => {
    const { g, s } = night();
    const n = knightOf(g, s)!;
    const gain = (plan: boolean, torch: boolean): number => {
      n.stamina = 10; n.staminaDelay = 0; n.dodge = undefined;
      const z = UndeadSys.spawn(g, 'zombie', n.x + 300, n.y, -1);
      z.winding = true; z.attackT = 0;
      if (plan) g.parryPlan.set('n' + n.id, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g), parry: false, dodge: false, end: Residents.nowOf(g) + 9 }] });
      else g.parryPlan.delete('n' + n.id);
      g.hands.set('n' + n.id, { torch, t: 99 });
      Npc.update(g, 0.1);
      z.hp = 0; g.undead.length = 0;
      return n.stamina! - 10;
    };
    const free = gain(false, false);
    expect(free).toBeCloseTo(STAMINA.regen * 0.1);
    expect(gain(true, false)).toBeCloseTo(free * STAMINA.guard);
    expect(gain(true, true)).toBeCloseTo(free);
  });

  test('構えを削る強さは手の物で決まる：剣が最も削り、仕事道具・槍・棒は削りにくい', () => {
    const { g, s } = night();
    const r = g.rOf(s).find((o) => o.alive && o.age >= 15 && o.job !== 'knight')!;
    const drain = (bite: number): number => {
      const sk = UndeadSys.spawn(g, 'skeleton', r.x + 20, r.y, -1);
      sk.heading = Math.PI; sk.guard = 9999;
      Residents.strikeFoe(g, sk, 10, 0, 'blunt', { st: COMBO.tool[0], hit: HIT.melee, guardMul: bite });
      return 9999 - sk.guard;
    };
    expect(drain(GUARD_BITE.sword)).toBeGreaterThan(drain(GUARD_BITE.spear));
    expect(drain(GUARD_BITE.spear)).toBeGreaterThan(drain(GUARD_BITE.tool));
    expect(drain(GUARD_BITE.tool)).toBeGreaterThan(drain(GUARD_BITE.stick));
  });

  test('見張り台・石壁の上の守り手は灯らない（弓か石を持つ。主人公と同じ）', () => {
    const { g, s } = night();
    const tower = g.buildings.find((b) => b.type === 'watchtower' && b.sid === s.id);
    if (!tower) throw new Error('見張り台のない村');
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    expect(Watch.poseOf(g, r)).toBeTruthy();
    Hands.update(g, 0.01);
    expect(Hands.holdsTorch(g, 'r' + r.id)).toBe(false);
    nextLightFrame(g, false);
    expect(lightSources(g).some((l) => l.person && !l.hero && Math.hypot(l.x - rp.x, l.y - rp.y) < 2)).toBe(false);
    g.watchPerch.delete(r.id);
  });
});
