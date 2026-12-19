// 鳴り続ける鐘（主の系統の五つ目。設計書 §51）：世界に一つ・起きる前は台の鐘がひとりでに鳴って遠くから聞こえる・台に寄ると
// 綱を握った骸が鐘を背負って起き上がる・振りかぶって鳴らすと、音の輪の中の者はすくみ、死霊が集まる・振りかぶる間に打てば止まる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import { TOLLER, damageUndead } from '../../src/game/undead';
import { newGame, run, teleport, toDay, idle, guardsOf, knightOf, fencedOf } from '../helpers/game';
import { hurtNpc } from '../../src/game/npc';
import * as Downed from '../../src/game/downed';

/** 鐘の台のそばへ行き、起き上がった鐘を返す。 */
function wake(g: Game): { s: Site; u: Undead } {
  toDay(g);
  const s = Ex.tollerSite(g)!;
  const fr = Ex.tollerFrame(g, s);
  teleport(g, fr.x, fr.y + TOLLER.wake - 30);
  run(g, 0.2, { input: () => idle(g) });
  return { s, u: Ex.lordOf(g, s.id)! };
}

/** 主人公を鐘から d の所に置き、鐘をすぐ鳴らせる状態にする。 */
function ready(g: Game, u: Undead, d: number): void {
  g.body.x = u.x; g.body.y = u.y + d;
  u.heaveT = 0; u.heaveCd = 0; u.bashT = 0; u.cooldown = 0;
  u.targetKind = 'body';
}

const wraithsOf = (g: Game, s: Site) => g.undead.filter((o) => o.kind === 'wraith' && o.leash === s.id && o.deadT <= 0).length;

describe('鳴り続ける鐘', () => {
  test('世界に一つだけ、見捨てられた町の跡にいて、町の名で「〜の鳴り続ける鐘」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.tollerSite(g)!;
    expect(s.source?.cause).toBe('abandoned');
    expect(Ex.tollerSite(newGame())?.id).toBe(s.id);
    expect(Ex.lordName(g, s)).toMatch(/の鳴り続ける鐘$/);
  });

  test('起きる前から、台の鐘がひとりでに鳴って遠くから聞こえる。寄るまでは起き上がらない', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.tollerSite(g)!;
    const fr = Ex.tollerFrame(g, s);
    teleport(g, fr.x, fr.y + s.r + TOLLER.hear - 60);
    const sounds: string[] = [];
    run(g, TOLLER.every + 0.5, { input: () => idle(g), each: () => { for (const e of g.sfx) sounds.push(e.name); } });
    expect(sounds).toContain('great_bell');
    expect(Ex.lordOf(g, s.id)).toBeUndefined();
  });

  test('台に寄ると、骸が鐘を背負って起き上がる。番人は出さない', () => {
    const g = newGame();
    const { s, u } = wake(g);
    expect(u.form).toBe('toller');
    expect(guardsOf(g, s).filter((o) => o.kind !== 'wraith')).toEqual([]);
  });

  test('振りかぶって鳴らすと、音の輪の中の者はすくんで動けず、輪の縁に死霊が集まる', () => {
    const g = newGame();
    const { s, u } = wake(g);
    ready(g, u, TOLLER.R * 0.6);
    const before = wraithsOf(g, s);
    run(g, TOLLER.toll + 0.1, { input: () => idle(g), until: () => (g.body.cowT ?? 0) > 0 });
    expect(g.body.cowT).toBeGreaterThan(0);
    expect(wraithsOf(g, s)).toBeGreaterThan(before);
    const at = { x: g.body.x, y: g.body.y };
    run(g, TOLLER.cow * 0.6, { input: () => ({ ...idle(g), mx: 1 }) });
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(1);
  });

  test('音の輪の外にいれば、すくまない', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, TOLLER.R * 0.6);
    run(g, TOLLER.toll * 0.5, { input: () => idle(g) });
    expect(u.heaveT).toBeGreaterThan(0);
    g.body.x = u.x; g.body.y = u.y + TOLLER.R + 20; // 振りかぶりを見て輪の外へ出た
    run(g, TOLLER.toll, { input: () => idle(g) });
    expect(g.body.cowT ?? 0).toBe(0);
  });

  test('振りかぶる間に打てば、鳴らせずによろめく', () => {
    const g = newGame();
    const { s, u } = wake(g);
    ready(g, u, TOLLER.R * 0.6);
    run(g, TOLLER.toll * 0.4, { input: () => idle(g) });
    expect(u.heaveT).toBeGreaterThan(0);
    const before = wraithsOf(g, s);
    damageUndead(g, u, 5, 0, 0);
    expect(u.heaveT).toBe(0);
    expect(u.staggerT).toBeGreaterThan(0);
    run(g, TOLLER.toll, { input: () => idle(g) });
    expect(g.body.cowT ?? 0).toBe(0);
    expect(wraithsOf(g, s)).toBe(before);
  });

  test('寄った者は、鐘で横に打たれる', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, 20);
    u.heaveCd = 99;
    const hp = g.body.hp;
    run(g, TOLLER.bash + 0.5, { keepKnight: false, input: () => idle(g), until: () => g.body.hp < hp });
    expect(g.body.hp).toBeLessThan(hp);
  });

  test('台のどちら側から寄って起こしても、鐘は起こした者を狙う', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.tollerSite(g)!;
    const fr = Ex.tollerFrame(g, s), f = g.world.sourceFront(s);
    const a = Math.atan2(fr.y - f.y, fr.x - f.x); // 穢れの元の前から見て、台の向こう側
    teleport(g, fr.x + Math.cos(a) * (TOLLER.wake - 8), fr.y + Math.sin(a) * (TOLLER.wake - 8));
    run(g, 2, { input: () => idle(g), each: () => { g.body.x = fr.x + Math.cos(a) * (TOLLER.wake - 8); g.body.y = fr.y + Math.sin(a) * (TOLLER.wake - 8); } });
    const u = Ex.lordOf(g, s.id)!;
    expect(u).toBeDefined();
    expect(u.targetKind).toBe('body');
  });

  test('鐘で横に打つ予兆の間によろめくと、横打ちはやめる', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, 20);
    u.heaveCd = 99;
    run(g, TOLLER.bash * 0.3, { input: () => idle(g) });
    expect(u.bashT).toBeGreaterThan(0);
    u.staggerT = 0.3;
    const hp = g.body.hp;
    run(g, TOLLER.bash + 0.3, { keepKnight: false, input: () => idle(g), each: () => { u.cooldown = Math.max(u.cooldown, 1); } });
    expect(g.body.hp).toBe(hp);
  });

  test('すくんだまま倒れ伏すと、すくみは消える（起こされた後に、輪もないのにすくまない）', () => {
    const g = newGame();
    toDay(g);
    g.body.cowT = TOLLER.cow;
    Downed.bodyFall(g, 'zombie');
    expect(g.body.down).toBeDefined();
    run(g, 0.05, { input: () => idle(g) });
    expect(g.body.cowT ?? 0).toBe(0);
  });

  test('すくむと、していた振りはやめる', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, TOLLER.R * 0.6);
    u.heaveT = 0.05;
    g.body.action = 'attack'; g.body.actionT = 0.05;
    run(g, 0.1, { input: () => idle(g), until: () => (g.body.cowT ?? 0) > 0 });
    expect(g.body.cowT).toBeGreaterThan(0);
    expect(g.body.action).toBe('none');
  });

  test('NPC の騎士もすくみ、打たれてもすくみは解けない', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, TOLLER.R + 60); // 主人公は輪の外
    const n = knightOf(g, fencedOf(g))!;
    n.x = u.x + 30; n.y = u.y;
    u.targetKind = 'npc'; u.targetId = n.id; u.heaveT = 0.05;
    run(g, 0.1, { input: () => idle(g), each: () => { n.x = u.x + 30; n.y = u.y; } });
    expect(n.cowT).toBeGreaterThan(0);
    hurtNpc(g, n, 1, 'wraith');
    run(g, 0.5, { input: () => idle(g) });
    expect(n.cowT).toBeGreaterThan(0);
  });

  test('集落に覆われて片付いた鐘の台は、台の場所に使わない', () => {
    const g = newGame();
    const s = Ex.tollerSite(g)!;
    const it = g.world.sceneItems.find((o) => o.thing === 'bellframe' && o.site === s.id)!;
    it.cleared = true;
    const fr = Ex.tollerFrame(g, s), f = g.world.sourceFront(s);
    it.cleared = undefined;
    expect(fr).toEqual({ x: f.x, y: f.y });
  });

  test('回避で跳んでいる最中の者は、鐘が鳴ってもすくまない', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, TOLLER.R * 0.8);
    u.heaveT = 0.05;
    run(g, 0.1, { input: () => ({ ...idle(g), dodge: true, my: 1 }) });
    expect(g.body.cowT ?? 0).toBe(0);
  });

  test('すくむ間に打たれても、すくみが解けた時にはのけぞりは残らない', () => {
    const g = newGame();
    toDay(g);
    g.body.cowT = 0.3;
    g.body.action = 'hurt'; g.body.actionT = 0;
    run(g, 0.35, { input: () => idle(g) });
    expect(g.body.action).toBe('none');
  });

  test('鐘を振りかぶる間によろめくと、よろめきが解けても鳴らさない', () => {
    const g = newGame();
    const { u } = wake(g);
    ready(g, u, TOLLER.R * 0.6);
    u.heaveT = TOLLER.toll * 0.5;
    u.staggerT = 0.3; // 傷のないよろめき（弾き・盾打ちなど）
    run(g, TOLLER.toll + 0.3, { input: () => idle(g), each: () => { u.heaveCd = Math.max(u.heaveCd ?? 0, 1); } });
    expect(g.body.cowT ?? 0).toBe(0);
  });

  test('ほかの見捨てられた町の跡を浄めても、鐘の場所は移らない', () => {
    const g = newGame();
    const s = Ex.tollerSite(g)!;
    for (const o of g.world.sites.filter((o) => o !== s && o.kind === 'ruin' && o.source?.cause === 'abandoned')) {
      o.purified = true; g.siteState[o.id].everPurified = true;
      expect(Ex.tollerSite(g)).toBe(s);
      o.purified = false; g.siteState[o.id].everPurified = false;
    }
  });
});
