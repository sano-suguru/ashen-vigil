// 火を放った騎手（主の系統の三つ目。設計書 §51）：世界に一騎・起きる前は焼けた町の通りを巡り蹄の音で分かる・見つけると突進して駆け抜け、
// 通った跡に火を残す・盾で受けると弾き飛ばされる・駆け抜けた後は止まる・寄りすぎると踏みつける・手下は連れない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import { RIDER } from '../../src/game/undead';
import * as Brawl from '../../src/game/brawl';
import { newGame, run, teleport, toDay, idle, guardsOf, knightOf, fencedOf } from '../helpers/game';
import * as M from '../../src/game/miasma';
import * as Npc from '../../src/game/npc';

/** 騎手の町の縁へ行き、巡りはじめた騎手を返す。 */
function approach(g: Game): { s: Site; u: Undead } {
  toDay(g);
  const s = Ex.riderSite(g)!;
  teleport(g, s.x, s.y + s.r + RIDER.hear - 40);
  run(g, 0.3);
  return { s, u: Ex.lordOf(g, s.id)! };
}

/** 騎手を起こし、主人公を騎手の正面 d に、騎手の方を向けて置く（騎手の動きは止めておく）。 */
function face(g: Game, u: Undead, d: number): void {
  u.patrol = undefined; u.told = true;
  g.body.x = u.x; g.body.y = u.y + d; g.body.facing = -Math.PI / 2;
  u.heading = Math.PI / 2;
  u.rearT = 0; u.dashT = 0; u.restT = 0; u.stompT = 0; u.cooldown = 0;
  u.targetKind = 'body';
}

describe('火を放った騎手', () => {
  test('世界に一騎だけ、大火で落ちた町の跡にいる。倒すまでは「〜の燃える騎手」、倒すと「〜に火を放った騎手」と分かる', () => {
    const g = newGame();
    const s = Ex.riderSite(g)!;
    expect(s.source?.cause).toBe('fire');
    expect(Ex.riderSite(newGame())?.id).toBe(s.id);
    expect(Ex.lordName(g, s)).toMatch(/の燃える騎手$/);
    M.lordFell(g, s, { x: s.sourceX, y: s.sourceY + 30, rot: 0 }, '騎士');
    expect(Ex.lordName(g, s)).toMatch(/に火を放った騎手$/);
  });

  test('蹄の音が届く境を越えた時だけ騎手が現れる', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.riderSite(g)!;
    g.body.x = s.x;
    g.body.y = s.y + s.r + RIDER.hear + 0.01;
    Ex.update(g);
    expect(Ex.lordOf(g, s.id)).toBeFalsy();
    g.body.y -= 0.02;
    Ex.update(g);
    expect(Ex.lordOf(g, s.id)?.form).toBe('rider');
  });

  test('近づくと、起きる前から町の通りを巡っていて、蹄の音が聞こえる。番人は出さない', () => {
    const g = newGame();
    const { s, u } = approach(g);
    expect(u.form).toBe('rider');
    expect(u.patrol).toBeDefined();
    const at = { x: u.x, y: u.y };
    const sounds: string[] = [];
    run(g, 2, { input: () => idle(g), each: () => { for (const e of g.sfx) sounds.push(e.name); } });
    expect(Math.hypot(u.x - at.x, u.y - at.y)).toBeGreaterThan(20);
    expect(sounds).toContain('hoof');
    expect(guardsOf(g, s)).toEqual([]);
    expect(u.patrol).toBeDefined(); // まだ見つかっていない
  });

  test('通りの先で見つかると嘶いて起き、突進して獲物を越えて駆け抜け、跡に火を残す', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 120);
    u.patrol = 0; u.told = false;
    run(g, 0.2, { input: () => idle(g) });
    expect(u.patrol).toBeUndefined();
    expect(u.told).toBe(true);
    run(g, 3, { keepKnight: false, input: () => ({ ...idle(g), mx: 1 }), until: () => (u.dashT ?? 0) > 0 });
    expect(u.dashT).toBeGreaterThan(0);
    run(g, 2, { keepKnight: false, input: () => idle(g), until: () => (u.restT ?? 0) > 0 || u.staggerT > 0 });
    expect(g.flames.length).toBeGreaterThan(2);
  });

  test('跡の火の上に立つと焼かれ続ける（盾でも防げない）。火はしばらくで消える', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 200);
    g.undead = g.undead.filter((o) => o !== u);
    g.siteState[s.id].lordDownDay = g.clock.day; // 騎手を起こし直さない
    g.flames.push({ x: g.body.x, y: g.body.y, t: 0, life: RIDER.flameLife });
    const hp = g.body.hp;
    run(g, RIDER.burnEvery * 2.5, { keepKnight: false, input: () => ({ ...idle(g), block: true }) });
    expect(g.body.hp).toBeLessThan(hp - RIDER.burn * 1.5);
    run(g, RIDER.flameLife, { keepKnight: false, input: () => idle(g) });
    expect(g.flames.length).toBe(0);
  });

  test('盾で突進を受けると、傷は減るが大きく弾き飛ばされる', () => {
    const hitBy = (block: boolean) => {
      const g = newGame();
      const { u } = approach(g);
      face(g, u, 90);
      u.rearT = 0.05;
      const hp = g.body.hp, at = { x: g.body.x, y: g.body.y };
      run(g, 1.5, { keepKnight: false, input: () => ({ ...idle(g), block, aimX: u.x, aimY: u.y }), until: () => !!u.struck });
      return { lost: hp - g.body.hp, moved: Math.hypot(g.body.x - at.x, g.body.y - at.y) };
    };
    const open = hitBy(false), guarded = hitBy(true);
    expect(open.lost).toBeGreaterThan(0);
    expect(guarded.lost).toBeLessThan(open.lost);
    expect(guarded.moved).toBeGreaterThan(RIDER.knock * 0.6);
    expect(guarded.moved).toBeGreaterThan(open.moved);
  });

  test('駆け抜けた後は、馬首を返すまで止まる', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 90);
    u.rearT = 0.05;
    run(g, 3, { keepKnight: false, input: () => ({ ...idle(g), dodge: false }), until: () => (u.restT ?? 0) > 0 || u.staggerT > 0 });
    const at = { x: u.x, y: u.y };
    run(g, RIDER.rest * 0.6, { keepKnight: false, input: () => idle(g) });
    expect(Math.hypot(u.x - at.x, u.y - at.y)).toBeLessThan(2);
  });

  test('寄りすぎると、前足で踏みつける', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 22);
    const hp = g.body.hp;
    run(g, RIDER.stomp + 0.3, { keepKnight: false, input: () => idle(g), until: () => g.body.hp < hp });
    expect(g.body.hp).toBeLessThan(hp);
    expect(u.dashT ?? 0).toBe(0);
  });

  test('打たれた後に獲物を見失うと、また通りを巡る（巡ると起きるを行き来しない）', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 120);
    u.hp = u.maxHp * 0.6;
    g.body.x = s.x; g.body.y = s.y + s.r + 300; // 町の外へ逃げた
    const at = { x: u.x, y: u.y };
    const sounds: string[] = [];
    run(g, 3, { keepKnight: true, input: () => idle(g), each: () => { for (const e of g.sfx) sounds.push(e.name); } });
    expect(u.patrol).toBeDefined();
    expect(sounds).toContain('hoof');
    expect(Math.hypot(u.x - at.x, u.y - at.y)).toBeGreaterThan(40);
  });

  test('跡の火に焼かれると、火から離れる向きへのけぞる（決まった向きへ押されない）', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 200);
    g.undead = g.undead.filter((o) => o !== u);
    g.siteState[s.id].lordDownDay = g.clock.day; // 騎手を起こし直さない
    g.flames.push({ x: g.body.x - 4, y: g.body.y, t: 0, life: RIDER.flameLife }); // 火は西
    const x0 = g.body.x;
    run(g, RIDER.burnEvery * 1.5, { input: () => idle(g) });
    expect(g.body.x).toBeGreaterThan(x0); // 東へ
  });

  test('倒れ伏した主人公は、跡の火では焼かれない（起こされるのを待てる）', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 200);
    g.undead = g.undead.filter((o) => o !== u);
    g.siteState[s.id].lordDownDay = g.clock.day; // 騎手を起こし直さない
    g.body.hp = 0;
    run(g, 0.05, { keepKnight: false, input: () => idle(g) });
    g.body.x += 1;
    g.flames.push({ x: g.body.x, y: g.body.y, t: 0, life: RIDER.flameLife });
    run(g, RIDER.burnEvery * 3, { keepKnight: false, input: () => idle(g) });
    expect(g.body.dead).toBeFalsy();
  });

  test('NPC の騎士と住民は、騎手の嘶きと突進を予兆として読み、横へ避ける。踏みつけは盾で受ける', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 90);
    u.rearT = RIDER.rear * 0.5;
    const t = Brawl.tellOf(u)!;
    expect(t).not.toBeNull();
    expect(t.side).toBe(true);
    expect(t.parry).toBe(false);
    u.rearT = 0; u.stompT = RIDER.stomp * 0.5;
    const st = Brawl.tellOf(u)!;
    expect(st.side).toBe(false);
    expect(st.block).toBe(true);
  });

  test('NPC の騎士は、踏みつけの予兆に気づいて応じる', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 200);
    const n = g.npcs[0] ?? null;
    const me = { kind: 'npc' as const, id: n?.id ?? 999, x: u.x, y: u.y + 20 };
    u.targetKind = 'npc'; u.targetId = me.id;
    u.stompT = 0.05; // 予兆の終わりぎわ（気づくのに間に合う）
    expect(Brawl.threatOf(g, me, 100)).toBe(u);
  });

  test('嘶いている間は、まだ横へ跳ばない（向きが決まるのは駆け出してから）', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 120);
    u.rearT = RIDER.rear;
    run(g, RIDER.rear * 0.5, { input: () => idle(g) });
    expect(u.rearT).toBeGreaterThan(0);
    expect(Brawl.dodgeReady(u)).toBe(false);
  });

  test('盾を離した直後（弾きの間だけ）に突進を受けても、構えて受けたとは数えない', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 90);
    u.rearT = 0.05;
    const at = { x: g.body.x, y: g.body.y };
    run(g, 1.5, { keepKnight: false, input: () => idle(g), each: () => { g.body.parryT = 0.2; }, until: () => !!u.struck });
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(RIDER.knock * 0.6);
  });

  test('獲物が去った後、通りを巡る間に傷が癒える', () => {
    const g = newGame();
    const { s, u } = approach(g);
    u.hp = u.maxHp * 0.4;
    u.patrolHp = u.hp;
    g.body.x = s.x; g.body.y = s.y + s.r + 300;
    run(g, 4, { input: () => idle(g) });
    expect(u.patrol).toBeDefined();
    expect(u.hp).toBeGreaterThan(u.maxHp * 0.6);
  });

  test('一度倒した騎手は、骸を送らずに穢れが戻って起き直しても「火を放った騎手」と呼ばれる', () => {
    const g = newGame();
    const s = Ex.riderSite(g)!;
    M.lordFell(g, s, { x: s.sourceX, y: s.sourceY + 30, rot: 0 }, '騎士');
    M.raiseAltar(g, s);
    expect(Ex.lordName(g, s)).toMatch(/に火を放った騎手$/);
  });

  test('主人公がいなければ、巡回の NPC の騎士が通っても騎手は現れない', () => {
    const g = newGame();
    toDay(g);
    const s = Ex.riderSite(g)!;
    const n = knightOf(g, fencedOf(g))!;
    teleport(g, g.home.x, g.home.y);
    n.x = s.x; n.y = s.y + s.r + 60; n.patrol = s.id; n.patrolDay = g.clock.day;
    run(g, 0.3, { input: () => idle(g), each: () => { n.x = s.x; n.y = s.y + s.r + 60; } });
    expect(Ex.lordOf(g, s.id)).toBeUndefined();
  });

  test('一フレームが長くても、突進は柵をすり抜けない', () => {
    const g = newGame();
    const { u } = approach(g);
    face(g, u, 200);
    // 突進の先に、一マスの壁を斜めに置く。
    u.dashX = Math.SQRT1_2; u.dashY = Math.SQRT1_2; u.dashT = 1; u.patrol = undefined; u.rearT = 0;
    const wx = u.x + 30, wy = u.y + 30, c = g.world.cellOf(wx, wy), was = g.world.nav[c];
    g.world.nav[c] = 1;
    let passed = false;
    for (let i = 0; i < 20 && (u.dashT ?? 0) > 0; i++) { g.update(0.05, idle(g)); if ((u.x - wx) * u.dashX! + (u.y - wy) * u.dashY! > 6) passed = true; }
    g.world.nav[c] = was;
    expect(passed).toBe(false);
  });

  test('通りを巡るだけの騎手のそばにいても、祭壇に来たとは見ない（NPC の騎士の挑戦を止めない）', () => {
    const g = newGame();
    const { s, u } = approach(g);
    expect(u.patrol).toBeDefined();
    // 穢れの元からいちばん遠い通りの先で、巡る騎手のそばに立つ。
    const far = Ex.riderPatrol(g, s).sort((a, b) => Math.hypot(b.x - s.sourceX, b.y - s.sourceY) - Math.hypot(a.x - s.sourceX, a.y - s.sourceY))[0];
    u.x = far.x; u.y = far.y;
    // 町の外、穢れの元からは遠く（挑む騎士を止める間の外）、巡る騎手からは近い所。
    const a = Math.atan2(far.y - s.sourceY, far.x - s.sourceX), d0 = Math.hypot(far.x - s.sourceX, far.y - s.sourceY);
    g.body.x = s.sourceX + Math.cos(a) * (d0 + 300); g.body.y = s.sourceY + Math.sin(a) * (d0 + 300);
    expect(Npc.heroAtAltar(g, s)).toBe(false);
    u.patrol = undefined; // 起きた騎手のそばなら、挑みに来ている
    expect(Npc.heroAtAltar(g, s)).toBe(true);
  });

  test('跡の火は、NPC の騎士と住民も焼く', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 200);
    g.undead = g.undead.filter((o) => o !== u);
    g.siteState[s.id].lordDownDay = g.clock.day;
    const n = knightOf(g, fencedOf(g))!;
    const at = { x: g.body.x + 60, y: g.body.y };
    n.x = at.x; n.y = at.y;
    g.flames.push({ x: at.x, y: at.y, t: 0, life: RIDER.flameLife });
    const hp = n.hp;
    run(g, RIDER.burnEvery * 2.5, { input: () => idle(g), each: () => { n.x = at.x; n.y = at.y; } });
    expect(n.hp).toBeLessThan(hp);
  });

  test('屍馬は、よろめいても嘶きと突進を失わない（騎手だけがやめる）', () => {
    const g = newGame();
    toDay(g);
    const h = g.spawnUndead('horse', g.body.x + 300, g.body.y, -1);
    h.rearT = 0.4; h.staggerT = 0.2;
    g.update(0.05, idle(g));
    expect(h.rearT).toBeGreaterThan(0);
  });

  test('狙いを選び直す間合いより遠くにいる町の中の主人公に打たれて起きても、名乗った後にその主人公を狙う', () => {
    const g = newGame();
    const { s, u } = approach(g);
    // 町の中で、騎手から狙いを選び直す間合い（200）より遠い所に主人公を置き、打って起こす。
    const a = Math.atan2(s.y - u.y, s.x - u.x);
    u.x = s.x - Math.cos(a) * 40; u.y = s.y - Math.sin(a) * 40;
    g.body.x = s.x + Math.cos(a) * (s.r + 20); g.body.y = s.y + Math.sin(a) * (s.r + 20);
    expect(Math.hypot(g.body.x - u.x, g.body.y - u.y)).toBeGreaterThan(200);
    u.told = false; u.targetKind = 'none'; u.hp -= 10;
    run(g, 1 / 30, { step: 1 / 30, input: () => idle(g) });
    expect(u.told).toBe(true);
    expect(u.targetKind).toBe('body');
  });

  test('巡る騎手が打たれて起きると、主人公を狙い、すぐ巡りには戻らない', () => {
    const g = newGame();
    const { u } = approach(g);
    u.targetKind = 'none';
    g.body.x = u.x + 100; g.body.y = u.y; // 町の中
    u.hp -= 10;
    run(g, 0.5, { input: () => idle(g) });
    expect(u.patrol).toBeUndefined();
  });

  test('火に入った主人公は、すぐに焼かれる（間の合間に横切っても逃れられない）', () => {
    const g = newGame();
    const { s, u } = approach(g);
    face(g, u, 200);
    g.undead = g.undead.filter((o) => o !== u);
    g.siteState[s.id].lordDownDay = g.clock.day;
    g.flames.push({ x: g.body.x + 200, y: g.body.y, t: 0, life: RIDER.flameLife });
    run(g, RIDER.burnEvery * 0.6, { input: () => idle(g) }); // 火が燃えている間に、焼く間が進む
    g.flames.push({ x: g.body.x, y: g.body.y, t: 0, life: RIDER.flameLife });
    const hp = g.body.hp;
    run(g, 0.1, { keepKnight: false, input: () => idle(g) });
    expect(g.body.hp).toBeLessThan(hp);
  });

  test('ほかの大火の町の跡を浄めても、騎手の場所は移らない', () => {
    const g = newGame();
    const s = Ex.riderSite(g)!;
    for (const o of g.world.sites.filter((o) => o !== s && o.kind === 'ruin' && o.source?.cause === 'fire')) {
      o.purified = true; g.siteState[o.id].everPurified = true;
      expect(Ex.riderSite(g)).toBe(s);
      o.purified = false; g.siteState[o.id].everPurified = false;
    }
  });
});
