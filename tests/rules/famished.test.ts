// 飢えの獣（主の系統の一つ目。設計書 §51）：世界に一頭・起きる前は骸を食らう・飛びかかって押し倒す・回避で蹴りとばす・
// 盾で受けられない鎖・深手で退いて骸を食べ、食べるほど一撃が重くなる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as M from '../../src/game/miasma';
import { FAMISHED } from '../../src/game/undead';
import { newGame, reload, run, teleport, toDay, idle, guardsOf } from '../helpers/game';

/** 獣を起こす（飢えの町の穢れの元のそばへ行き、近づかれて起きた獣を返す）。 */
function wake(g: Game): { s: Site; u: Undead } {
  toDay(g);
  const s = Ex.famishedSite(g)!;
  teleport(g, s.sourceX, s.sourceY + 60);
  run(g, 0.5);
  const u = Ex.lordOf(g, s.id)!;
  return { s, u };
}

/** 主人公を獣の正面 d に、獣の方を向けて置く（獣は動きを止めておく）。 */
function face(g: Game, u: Undead, d: number): void {
  g.body.x = u.x; g.body.y = u.y + d; g.body.facing = -Math.PI / 2;
  u.crouchT = 0; u.leapT = 0; u.landT = 0; u.chainT = 0; u.cooldown = 0; u.chainCd = 9; u.eat = undefined;
  u.targetKind = 'body'; // 狙いは決まった間ごとに選び直すので、選ぶのを待たずに主人公を狙わせる
}

/** 獣が身を沈めた所から、まっすぐ主人公へ跳ばせる。 */
function pounce(g: Game, u: Undead): void {
  const d = Math.hypot(g.body.x - u.x, g.body.y - u.y);
  u.dashX = (g.body.x - u.x) / d; u.dashY = (g.body.y - u.y) / d;
  u.crouchT = 0.01;
}

describe('飢えの獣', () => {
  test('世界に一頭だけ、飢えで落ちた町の跡にいて、町の名で「〜の獣」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.famishedSite(g)!;
    expect(s.source?.cause).toBe('famine');
    expect(Ex.famishedSite(newGame())?.id).toBe(s.id); // シードで決まる
    expect(Ex.lordName(g, s)).toMatch(/の獣$/);
    const other = g.world.sites.find((o) => o !== s && o.kind === 'ruin');
    if (other) expect(Ex.lordName(g, other)).not.toMatch(/の獣$/);
  });

  test('起きる前から骸のそばで食らっていて遠くから見え、近づくと起きる。番人は出さない', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.famishedSite(g)!;
    teleport(g, s.sourceX, s.sourceY + FAMISHED.see - 30);
    run(g, 0.3);
    const u = Ex.lordOf(g, s.id)!;
    expect(u.form).toBe('famished');
    expect(u.feeding).toBe(true);
    expect(guardsOf(g, s)).toEqual([]);
    teleport(g, u.x, u.y + 50);
    run(g, 0.2);
    expect(u.feeding).toBe(false);
  });

  test('盾で受けた飛びかかりに押し倒され、首を噛まれ続ける。回避で蹴りとばすと起き上がる', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 60);
    pounce(g, u);
    const block = () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y });
    run(g, 1, { input: block, until: () => !!g.body.pinned });
    expect(g.body.pinned?.by).toBe(u.id);
    // 押し倒されている間は噛まれ続ける（歩いても動けない）。
    const hp = g.body.hp, at = { x: g.body.x, y: g.body.y };
    run(g, FAMISHED.biteEvery * 1.5, { keepKnight: false, input: () => ({ ...idle(g), mx: 1 }) });
    expect(g.body.hp).toBeLessThan(hp);
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(8);
    // 回避で蹴りとばす：スタミナを大きく使い、獣はよろめく。
    g.body.stamina = g.body.maxStamina;
    run(g, 0.2, { input: () => ({ ...idle(g), dodge: true }), until: () => !g.body.pinned });
    expect(g.body.pinned).toBeUndefined();
    expect(g.body.stamina).toBeLessThanOrEqual(g.body.maxStamina - FAMISHED.kick + 1);
    expect(u.staggerT).toBeGreaterThan(0);
  });

  test('スタミナが足りなければ蹴りとばせない', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 60);
    pounce(g, u);
    run(g, 1, { input: () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y }), until: () => !!g.body.pinned });
    g.body.stamina = FAMISHED.kick - 5;
    g.body.staminaDelay = 99;
    run(g, 0.3, { input: () => ({ ...idle(g), dodge: true }) });
    expect(g.body.pinned?.by).toBe(u.id);
  });

  test('押し倒している獣がよろめくと、主人公は放される', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 60);
    pounce(g, u);
    run(g, 1, { input: () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y }), until: () => !!g.body.pinned });
    expect(g.body.pinned?.by).toBe(u.id);
    u.staggerT = 1; // 連れの騎士に打たれてよろめいた
    run(g, 0.1, { input: () => idle(g) });
    expect(g.body.pinned).toBeUndefined();
    expect(u.pin).toBeUndefined();
  });

  test('盾を構えずに飛びかかりを受けると、押し倒されずに裂かれる。着地の後は隙がある', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 60);
    pounce(g, u);
    const hp = g.body.hp;
    run(g, 1, { keepKnight: false, input: () => idle(g), until: () => g.body.hp < hp });
    expect(g.body.hp).toBeLessThan(hp);
    expect(g.body.pinned).toBeUndefined();
    expect(u.landT).toBeGreaterThan(0);
  });

  test('寄りすぎると枷の鎖で払われ、盾で受けても防げない', () => {
    const g = newGame();
    const { u } = wake(g);
    face(g, u, 16);
    u.chainCd = 0;
    const hp = g.body.hp;
    run(g, FAMISHED.chainWind + 0.3, { keepKnight: false, input: () => ({ ...idle(g), block: true, aimX: u.x, aimY: u.y }), until: () => g.body.hp < hp });
    expect(g.body.hp).toBeLessThan(hp - 5);
  });

  test('深手を負うと近くの骸へ退いて食べる。食べた骸は消えるが穢れは下がらず、一撃が重くなり、逃げ帰っても戻らない', () => {
    const g = newGame();
    const { s, u } = wake(g);
    teleport(g, s.sourceX, s.sourceY + 140); // 獣の届かない所で見ている
    u.targetKind = 'none';
    const meals = () => M.bonesOf(g, s).filter((r) => r.starved).length;
    const n = meals(), m = M.miasma(g, s), power = u.power ?? 1;
    u.hp = u.maxHp * 0.5;
    run(g, 20, { until: () => meals() < n });
    expect(meals()).toBe(n - 1);
    expect(M.miasma(g, s)).toBe(m);
    expect(g.siteState[s.id].fed).toBe(1);
    expect(u.power).toBeCloseTo(power * (1 + FAMISHED.fedDmg));
    // セーブして読み込み直し、次に起きた獣も食べた分だけ強い。
    const g2 = reload(g);
    g2.undead = [];
    g2.siteState[s.id].lordDownDay = -1;
    const { u: u2 } = wake(g2);
    expect(u2.power).toBeCloseTo(power * (1 + FAMISHED.fedDmg));
  });

  test('骸を先に運び出せば、深手を負っても食べる物がない', () => {
    const g = newGame();
    const { s, u } = wake(g);
    teleport(g, s.sourceX, s.sourceY + 140);
    g.remains = g.remains.filter((r) => !(r.starved && r.site === s.id));
    u.targetKind = 'none';
    u.hp = u.maxHp * 0.5;
    run(g, 2);
    expect(u.eat).toBeUndefined();
    expect(g.siteState[s.id].fed ?? 0).toBe(0);
  });
});
