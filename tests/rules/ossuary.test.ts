// あふれた骨（墓所の主。設計書 §51）：世界に一つ、最初に落ちた町の墓所にいる・起きる前は霊廟の戸口の骨の山が崩れ動いて音を立てる・
// 寄ると骨が寄り集まって立つ・剣で斬ると骨が剥がれ、後で戻って癒える・松明の手で打てば戻らない・骨の腕の叩きつけは盾で受けられる・
// 撒き散らした骨は盾で受けられず、幾つかが骸骨兵に立つ（立つ前なら一撃で崩れる。穢れが濃いほど多い）・主が崩れると骸骨兵も崩れる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import { OSSUARY, damageUndead, spillCount, strikeByHero } from '../../src/game/undead';
import { newGame, run, teleport, toDay, idle, guardsOf } from '../helpers/game';

/** 骨の山のそばへ行き、立ち上がった骨を返す（立ち上がりきるまで待つ）。 */
function wake(g: Game): { s: Site; u: Undead } {
  toDay(g);
  const s = Ex.ossuarySite(g)!;
  const f = g.world.sourceFront(s);
  teleport(g, f.x, f.y + OSSUARY.wake - 20);
  const u = Ex.lordOf(g, s.id)!;
  run(g, OSSUARY.stand + 0.1, { input: () => idle(g), each: () => { u.spillCd = 99; u.cooldown = 99; } });
  return { s, u };
}

/** 主人公を骨から d の所に置き、骨をすぐ動ける状態にする。 */
function ready(g: Game, u: Undead, d: number): void {
  g.body.x = u.x; g.body.y = u.y + d;
  u.slamT = 0; u.spillT = 0; u.spillCd = 0; u.cooldown = 0;
  u.targetKind = 'body';
}

const heapOf = (g: Game, u: Undead) => g.undead.filter((o) => o.heap === u.id && o.deadT <= 0);

describe('あふれた骨', () => {
  test('世界に一つだけ、最初に落ちた町の墓所（家の近くでない）にいて、町の名で「〜のあふれた骨」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.ossuarySite(g)!;
    expect(s.kind).toBe('graveyard');
    expect(g.world.history.towns.find((t) => t.id === s.town)?.order).toBe(1);
    expect(Math.hypot(s.x - g.world.vx, s.y - g.world.vy)).toBeGreaterThan(1000);
    expect(Ex.ossuarySite(newGame())?.id).toBe(s.id);
    expect(Ex.lordName(g, s)).toMatch(/のあふれた骨$/);
    // ほかの墓所には主がいない。
    expect(g.world.sites.filter((o) => o.kind === 'graveyard' && Ex.hasLord(g, o))).toEqual([s]);
  });

  test('起きる前から、骨の山が崩れ動いて音を立てる。寄るまでは立たない', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.ossuarySite(g)!;
    const f = g.world.sourceFront(s);
    teleport(g, f.x, f.y + OSSUARY.hear - 40);
    const sounds: string[] = [];
    run(g, OSSUARY.every + 0.5, { input: () => idle(g), each: () => { for (const e of g.sfx) sounds.push(e.name); } });
    expect(sounds).toContain('skeleton_rattle');
    expect(Ex.lordOf(g, s.id)).toBeUndefined();
  });

  test('寄ると、骨が寄り集まって立ち上がる。番人は出さない', () => {
    const g = newGame();
    const { s, u } = wake(g);
    expect(u.form).toBe('ossuary');
    expect(guardsOf(g, s)).toEqual([]);
  });

  test('剣で斬ると傷の一部が骨として剥がれ、しばらくすると戻って癒える。剣だけでも削りきれる', () => {
    const g = newGame();
    const { u } = wake(g);
    const hp0 = u.hp;
    strikeByHero(g, true, false, true);
    damageUndead(g, u, 40, 0, 0);
    strikeByHero(g, false);
    expect(u.shed?.length).toBe(1);
    expect(u.hp).toBe(hp0 - 40);
    // 骨はよろめいて動けない間にも戻る（持ち場へ戻って癒えるのと分けて見るため、よろめかせておく）。
    run(g, OSSUARY.back + OSSUARY.roll + 0.3, { input: () => idle(g), each: () => { u.staggerT = 1; } });
    expect(u.shed?.length ?? 0).toBe(0);
    expect(u.hp).toBeCloseTo(Math.min(u.maxHp, hp0 - 40 + 40 * OSSUARY.shed), 3);
    expect(u.hp).toBeLessThan(hp0);
  });

  test('松明を持った手で打つと、剥がれた骨は焼けて戻らない', () => {
    const g = newGame();
    const { u } = wake(g);
    const hp0 = u.hp;
    strikeByHero(g, true, true, true);
    damageUndead(g, u, 40, 0, 0);
    strikeByHero(g, false);
    expect(u.shed?.length ?? 0).toBe(0);
    run(g, OSSUARY.back + OSSUARY.roll + 0.3, { input: () => idle(g), each: () => { u.staggerT = 1; } });
    expect(u.hp).toBe(hp0 - 40);
  });

  test('骨の腕の叩きつけは、盾で受けると軽くなる', () => {
    const hurt = (block: boolean) => {
      const g = newGame();
      const { u } = wake(g);
      ready(g, u, 20);
      u.spillCd = 99;
      g.body.offhand = 'shield';
      const hp = g.body.hp;
      const face = Math.atan2(u.y - g.body.y, u.x - g.body.x);
      run(g, OSSUARY.slam + 0.3, {
        keepKnight: false,
        input: () => ({ ...idle(g), aimX: g.body.x + Math.cos(face) * 50, aimY: g.body.y + Math.sin(face) * 50, block }),
        each: () => { g.body.x = u.x; g.body.y = u.y + 20; },
        until: () => (u.armT ?? 0) > 0,
      });
      expect(u.armT).toBeGreaterThan(0);
      return hp - g.body.hp;
    };
    const open = hurt(false), held = hurt(true);
    expect(open).toBeGreaterThan(0);
    expect(held).toBeLessThan(open);
  });

  test('撒き散らした骨は盾で受けられず、幾つかが骸骨兵に立ちはじめる', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, OSSUARY.spillR * 0.5);
    u.cooldown = 99;
    g.body.offhand = 'shield';
    const hp = g.body.hp;
    const face = Math.atan2(u.y - g.body.y, u.x - g.body.x);
    run(g, OSSUARY.spill + 0.2, {
      keepKnight: false,
      input: () => ({ ...idle(g), aimX: g.body.x + Math.cos(face) * 50, aimY: g.body.y + Math.sin(face) * 50, block: true }),
      each: () => { u.cooldown = 99; },
      until: () => heapOf(g, u).length > 0,
    });
    expect(g.body.hp).toBeLessThan(hp);
    const sk = heapOf(g, u);
    expect(sk.length).toBe(spillCount(g, u));
    expect(sk.every((o) => o.kind === 'skeleton' && o.emerge)).toBe(true);
  });

  test('立つ前の骸骨兵は一撃で崩れ、立った後はふつうの骸骨兵', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, OSSUARY.spillR * 0.5);
    u.spillT = 0.01;
    run(g, 0.1, { input: () => idle(g), each: () => { u.cooldown = 99; } });
    const [a, b] = heapOf(g, u);
    expect(a && b).toBeTruthy();
    damageUndead(g, a, 1, 0, 0);
    expect(a.deadT).toBeGreaterThan(0);
    // 主人公は輪のそばにいる（去ると、主が持ち場に戻って骸骨兵は土に還る）。
    run(g, OSSUARY.rise + 0.2, { input: () => idle(g), each: () => { u.cooldown = 99; u.spillCd = 99; g.body.x = u.x; g.body.y = u.y + OSSUARY.spillR * 0.5; } });
    expect(b.emerge).toBeUndefined();
    const hp = b.hp;
    damageUndead(g, b, 1, 0, 0);
    expect(b.deadT).toBe(0);
    expect(b.hp).toBe(hp - 1);
  });

  test('穢れが濃いほど、一度に立つ骸骨兵が多い', () => {
    const g = newGame();
    const { s, u } = wake(g);
    g.siteState[s.id].miasma = 40;
    const thin = spillCount(g, u);
    g.siteState[s.id].miasma = 100;
    const thick = spillCount(g, u);
    expect(thin).toBe(OSSUARY.min);
    expect(thick).toBe(OSSUARY.max);
  });

  test('骨が崩れると、撒いた骨から立った骸骨兵も崩れ、骸が残る', () => {
    const g = newGame();
    const { s, u } = wake(g);
    ready(g, u, OSSUARY.spillR * 0.5);
    u.spillT = 0.01;
    run(g, 0.1, { input: () => idle(g), each: () => { u.cooldown = 99; } });
    expect(heapOf(g, u).length).toBeGreaterThan(0);
    strikeByHero(g, true, false, true);
    damageUndead(g, u, u.hp + 1, 0, 0);
    strikeByHero(g, false);
    expect(heapOf(g, u)).toEqual([]);
    expect(g.siteState[s.id].remains).toBeDefined();
  });
  test('松明で焼いた傷は、主人公が離れて主が持ち場で癒えても戻らない。剣の傷は戻る', () => {
    const g = newGame();
    const { u } = wake(g);
    strikeByHero(g, true, true, true);
    damageUndead(g, u, 60, 0, 0);
    strikeByHero(g, false);
    strikeByHero(g, true, false, true);
    damageUndead(g, u, 40, 0, 0);
    strikeByHero(g, false);
    g.body.x = u.x; g.body.y = u.y + 400; // 持ち場の外へ離れる
    u.targetKind = 'none';
    run(g, 15, { input: () => idle(g), each: () => { u.spillCd = 99; g.body.x = u.x; g.body.y = u.y + 400; } });
    expect(u.hp).toBeCloseTo(u.maxHp - 60, 3);
  });
  test('撒き散らしの身構えをよろめきで止めると、立ち直ってすぐには撒き直さない', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, OSSUARY.spillR * 0.5);
    u.spillT = 0.8;
    u.staggerT = 0.5;
    let again = false;
    run(g, 1.5, { input: () => idle(g), each: () => { u.cooldown = 99; g.body.x = u.x; g.body.y = u.y + OSSUARY.spillR * 0.5; if (u.staggerT <= 0 && u.spillT) again = true; } });
    expect(again).toBe(false);
  });

  test('叩きつけた腕を地面に置いている間は、動かず、ほかの技も出さない（打ち込める隙）', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, 20);
    u.spillCd = 99;
    run(g, OSSUARY.slam + 0.3, { input: () => idle(g), each: () => { g.body.x = u.x; g.body.y = u.y + 20; }, until: () => (u.armT ?? 0) > 0 });
    const x = u.x, y = u.y;
    let spilled = false;
    run(g, 0.4, { input: () => idle(g), each: () => { u.spillCd = 0; g.body.x = x; g.body.y = y + OSSUARY.spillR * 0.6; if (u.spillT) spilled = true; } });
    expect(spilled).toBe(false);
    expect(Math.hypot(u.x - x, u.y - y)).toBeLessThan(0.5);
  });

  test('戦っている間は撒いた骨から立った骸骨兵は残り、主人公が去って主が持ち場に戻ると、手の空いた者は土に還る', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, OSSUARY.spillR * 0.5);
    u.spillT = 0.01;
    run(g, 0.1, { input: () => idle(g), each: () => { u.cooldown = 99; } });
    const n = heapOf(g, u).length;
    expect(n).toBeGreaterThan(0);
    run(g, 2, { input: () => idle(g), each: () => { u.cooldown = 99; u.spillCd = 99; g.body.x = u.x; g.body.y = u.y + OSSUARY.spillR * 0.5; } });
    expect(heapOf(g, u).length).toBe(n);
    // 主人公が遠くへ去る。
    const far = { x: u.x, y: u.y + 1500 };
    run(g, 30, { input: () => idle(g), each: () => { u.spillCd = 99; g.body.x = far.x; g.body.y = far.y; for (const n of g.npcs) n.assault = undefined; } }); // 離れている間に騎士が挑んで討たないように
    expect(u.deadT).toBeLessThanOrEqual(0);
    expect(heapOf(g, u)).toEqual([]);
  });
});
