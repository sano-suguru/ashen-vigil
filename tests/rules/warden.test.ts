// 守りを率いた者（主の系統の四つ目。設計書 §51）：世界に一人・穢れの元の前に骸骨兵が列を組んで立っていて遠くから見える・
// 寄ると長が叫んで起きる・長は列の後ろから号令で列を押し出し、囲ませる・長を討つと列は崩れる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import { WARDEN, guardsFrom } from '../../src/game/undead';
import { newGame, run, teleport, toDay, idle, guardsOf, knightOf, fencedOf } from '../helpers/game';

/** 守りの町の縁の外へ行き、現れた長と列を返す。 */
function approach(g: Game): { s: Site; u: Undead; line: Undead[] } {
  toDay(g);
  const s = Ex.wardenSite(g)!;
  const f = g.world.sourceFront(s);
  teleport(g, f.x, f.y + WARDEN.wake + 60);
  run(g, 0.3, { input: () => idle(g) });
  const u = Ex.lordOf(g, s.id)!;
  return { s, u, line: g.undead.filter((o) => o.rank?.lord === u?.id) };
}

/** 長を起こし、主人公を長から d の所に置く。 */
function wake(g: Game, u: Undead, d: number): void {
  g.body.x = u.x; g.body.y = u.y + d;
  u.standing = true;
  run(g, 0.05, { input: () => idle(g), each: () => { u.hp = Math.min(u.hp, u.maxHp - 1); } });
}

describe('守りを率いた者', () => {
  test('世界に一人だけ、夜の群れで落ちた町の跡にいて、町の名で「〜の守りを率いた者」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.wardenSite(g)!;
    expect(s.source?.cause).toBe('horde');
    expect(Ex.wardenSite(newGame())?.id).toBe(s.id);
    expect(Ex.lordName(g, s)).toMatch(/の守りを率いた者$/);
  });

  test('遠くから、穢れの元の前に骸骨兵が列を組んで立っているのが見える。寄るまでは動かず、番人も出ない', () => {
    const g = newGame();
    const { s, u, line } = approach(g);
    expect(u.form).toBe('warden');
    expect(u.standing).toBe(true);
    expect(line.length).toBeGreaterThanOrEqual(WARDEN.min);
    expect(line.every((o) => o.kind === 'skeleton')).toBe(true);
    const at = line.map((o) => ({ x: o.x, y: o.y }));
    run(g, 1, { input: () => idle(g) });
    line.forEach((o, i) => expect(Math.hypot(o.x - at[i].x, o.y - at[i].y)).toBeLessThan(2));
    expect(guardsOf(g, s).filter((o) => !o.rank)).toEqual([]);
  });

  test('寄ると長が叫んで起き、列が長と主人公の間に組まれる', () => {
    const g = newGame();
    const { u, line } = approach(g);
    g.body.x = u.x; g.body.y = u.y + WARDEN.wake - 20;
    run(g, 0.2, { input: () => idle(g) });
    expect(u.standing).toBe(false);
    run(g, 1.2, { input: () => idle(g) });
    // 列の真ん中は、長より主人公の側にある。
    const cx = line.reduce((a, o) => a + o.x, 0) / line.length, cy = line.reduce((a, o) => a + o.y, 0) / line.length;
    expect(Math.hypot(cx - g.body.x, cy - g.body.y)).toBeLessThan(Math.hypot(u.x - g.body.x, u.y - g.body.y));
  });

  test('長は列の後ろに立ち、主人公から間を取る', () => {
    const g = newGame();
    const { u } = approach(g);
    wake(g, u, 60);
    run(g, 2, { input: () => idle(g) });
    expect(Math.hypot(u.x - g.body.x, u.y - g.body.y)).toBeGreaterThan(WARDEN.keep * 0.7);
  });

  test('叫ぶ予兆の後、遠い獲物へは列ごと押し出し、近い獲物は囲ませる', () => {
    const g = newGame();
    const { u, line } = approach(g);
    wake(g, u, 160);
    u.order = 'hold'; u.orderT = 0;
    run(g, WARDEN.shout + 0.2, { input: () => idle(g) });
    expect(u.order).toBe('advance');
    const g2 = newGame();
    const r2 = approach(g2);
    wake(g2, r2.u, 50);
    r2.u.order = 'hold'; r2.u.orderT = 0;
    run(g2, WARDEN.shout + 0.2, { input: () => idle(g2) });
    expect(r2.u.order).toBe('surround');
    run(g2, 2.5, { input: () => idle(g2) });
    // 囲む：列の骸骨兵が主人公の四方に散る（主人公から見た向きが半周より広がる）。
    const quads = new Set(r2.line.filter((o) => o.deadT <= 0).map((o) => Math.floor(((Math.atan2(o.y - g2.body.y, o.x - g2.body.x) + Math.PI) / (Math.PI / 2)) % 4)));
    expect(quads.size).toBeGreaterThanOrEqual(3);
    void line;
  });

  test('扉を掲げた長は、ゆっくりとしか向き直れない', () => {
    const g = newGame();
    const { u } = approach(g);
    wake(g, u, 60);
    u.heading = 0;
    g.body.x = u.x; g.body.y = u.y + 60; // 長の真横（向きから 90 度）
    run(g, 0.3, { input: () => idle(g) });
    expect(Math.abs(u.heading)).toBeLessThanOrEqual(WARDEN.turn * 0.3 + 0.05);
  });

  test('正面の一撃は掲げた扉で受け、横や後ろからの一撃は受けられない', () => {
    const g = newGame();
    const { u } = approach(g);
    expect(u.maxGuard).toBeGreaterThan(0);
    expect(guardsFrom(u, u.heading)).toBe(true);
    expect(guardsFrom(u, u.heading + Math.PI / 2)).toBe(false);
    expect(guardsFrom(u, u.heading + Math.PI)).toBe(false);
  });

  test('長のまわりを走って回り込むと、扉のない側に出られる', () => {
    const g = newGame();
    const { u } = approach(g);
    wake(g, u, 45);
    let a = Math.atan2(g.body.y - u.y, g.body.x - u.x), open = false;
    run(g, 2, { input: () => idle(g), each: () => {
      a += 2.4 / 20; // 速く回る
      g.body.x = u.x + Math.cos(a) * 45; g.body.y = u.y + Math.sin(a) * 45;
      if (!guardsFrom(u, a)) open = true;
    } });
    expect(open).toBe(true);
  });

  test('傷を負ったまま持ち場へ戻った長は、立ち尽くしたまま癒え、叫び直さない', () => {
    const g = newGame();
    const { s, u, line } = approach(g);
    line[0].hp -= 10;
    u.hp -= 30;
    g.body.x = s.x; g.body.y = s.y + s.r + 400; // 町の外へ去った
    run(g, 6, { input: () => idle(g) });
    // 起き直すたびに、長の名が頭上へ出る（叫びと画面の揺れと共に）。
    const name = Ex.lordName(g, s);
    let named = 0;
    run(g, 1, { input: () => idle(g), each: () => { named += g.fx.filter((f) => f.kind === 'text' && f.text === name && f.t === 0).length; } });
    expect(u.standing).toBe(true);
    expect(named).toBe(0);
    expect(u.hp).toBe(u.maxHp);
  });

  test('列の数は、場所の穢れが濃いほど多い', () => {
    const count = (m: number) => {
      const g = newGame();
      g.siteState[Ex.wardenSite(g)!.id].miasma = m;
      return approach(g).line.length;
    };
    expect(count(40)).toBe(WARDEN.min);
    expect(count(100)).toBe(WARDEN.max);
  });

  test('列の骸骨兵は、動く間は列の向きを向き、横にいる主人公の方へ毎フレーム向き直らない', () => {
    const g = newGame();
    const { u, line } = approach(g);
    wake(g, u, 90);
    u.heading = Math.PI / 2; u.order = 'hold'; u.orderT = 9;
    g.body.x = u.x + 90; g.body.y = u.y; // 長の真横
    run(g, 0.2, { input: () => idle(g), each: () => { u.order = 'hold'; u.orderT = 9; } });
    const far = line.filter((o) => Math.hypot(o.x - g.body.x, o.y - g.body.y) > 30);
    expect(far.length).toBeGreaterThan(0);
    for (const o of far) expect(Math.abs(Math.atan2(Math.sin(o.heading - u.heading), Math.cos(o.heading - u.heading)))).toBeLessThan(0.5);
  });

  test('立ち尽くす間に、巡回の騎士が列を打つと、長が起き、列の骸骨兵も打ち返す', () => {
    const g = newGame();
    const { s, u, line } = approach(g);
    g.body.x = s.x; g.body.y = s.y + s.r + 400; // 主人公は町の外
    run(g, 0.2, { input: () => idle(g) });
    const n = knightOf(g, fencedOf(g))!;
    const o = line[0];
    n.x = o.x + Math.cos(o.heading) * 14; n.y = o.y + Math.sin(o.heading) * 14;
    o.hp -= 10;
    const hp = n.hp;
    run(g, 2.5, { input: () => idle(g), each: () => { n.x = o.x + Math.cos(o.heading) * 14; n.y = o.y + Math.sin(o.heading) * 14; n.hp = Math.max(n.hp, 1); } });
    expect(u.standing).toBe(false);
    expect(n.hp).toBeLessThan(hp);
  });

  test('長を討つと、列は崩れる', () => {
    const g = newGame();
    const { u, line } = approach(g);
    wake(g, u, 120);
    u.hp = 0; u.deadT = 0.01;
    run(g, 0.5, { input: () => idle(g) });
    expect(line.every((o) => o.deadT > 0 || !g.undead.includes(o))).toBe(true);
  });

  test('ほかの夜の群れの町の跡を浄めても、長の場所は移らない', () => {
    const g = newGame();
    const s = Ex.wardenSite(g)!;
    for (const o of g.world.sites.filter((o) => o !== s && o.kind === 'ruin' && o.source?.cause === 'horde')) {
      o.purified = true; g.siteState[o.id].everPurified = true;
      expect(Ex.wardenSite(g)).toBe(s);
      o.purified = false; g.siteState[o.id].everPurified = false;
    }
  });
});
