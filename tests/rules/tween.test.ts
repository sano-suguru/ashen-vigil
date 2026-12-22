import { describe, expect, it } from 'vitest';
import { Tween, TWEEN_JUMP } from '../../src/render/tween';
import { advancePlay, playClock, stepPart, STEP } from '../../src/game/play-step';
import { heroPose, type HeroAloft, type Perch } from '../../src/game/watch';
import { lightSources, nextLightFrame } from '../../src/game/light';
import type { Game } from '../../src/game/game';
import { newGame, walk } from '../helpers/game';

const SPEED = 56;

function fake() {
  const body = { x: 500, y: 500 };
  const game = {
    hitStop: 0, body, residents: [], npcs: [], undead: [], animals: [], corpses: [], fx: [] as { t: number }[],
    watchPerch: new Map<number, { at: { x: number; y: number }; perch: { x: number; y: number }; h: number }>(),
    update(dt: number) { body.x += SPEED * dt; },
  };
  return { game: game as unknown as Game, raw: game, body };
}

/** hz の画面（フレームの間隔に ±jitter 秒の揺れ）で歩かせ、フレームごとの「描いた移動量 ÷ 経った時間」を返す。 */
function speeds(hz: number, jitter: number): number[] {
  const { game, body } = fake(), clock = playClock(), tween = new Tween(), out: number[] = [];
  let last = NaN;
  for (let i = 0; i < hz * 2; i++) {
    const dt = 1 / hz + Math.sin(i * 12.9898) * jitter;
    advancePlay(game, clock, dt, null, (g) => tween.before(g));
    tween.draw(game, stepPart(clock), () => {
      if (i > hz / 2) out.push((body.x - last) / dt);
      last = body.x;
    });
  }
  return out;
}

describe('前の歩と今の歩の間の位置で描く', () => {
  it.each([60, 75, 120, 144, 240])('%i Hz の画面でも、一定の速さで歩けば毎フレーム同じ速さで動いて見える', (hz) => {
    for (const v of speeds(hz, 0.0003)) expect(v).toBeCloseTo(SPEED, 3);
  });

  it('描き終えたら元の値に戻す。描く途中で投げても、同じ物を二度数えても', () => {
    const { game, raw, body } = fake(), tween = new Tween();
    raw.watchPerch.set(1, { at: body, perch: { x: 0, y: 0 }, h: 0.2 });
    raw.fx.push({ t: 0.1 });
    tween.before(game);
    body.x = 501.1; raw.watchPerch.get(1)!.h = 0.4; raw.fx[0].t = 0.2;
    expect(() => tween.draw(game, 0.5, () => {
      expect(body.x).toBeCloseTo(500.55);
      expect(raw.watchPerch.get(1)!.h).toBeCloseTo(0.3);
      expect(raw.fx[0].t).toBeCloseTo(0.15);
      throw new Error('描けない');
    })).toThrow('描けない');
    expect([body.x, body.y, raw.watchPerch.get(1)!.h, raw.fx[0].t]).toEqual([501.1, 500, 0.4, 0.2]);
  });

  it('見張り台・石壁の上を歩く主人公も、描く位置（heroPose）が前の歩と今の歩の間になる', () => {
    const g = newGame(), tween = new Tween(), k = g.body;
    const foot = { x: k.x, y: k.y, z: 0 }, top = { x: k.x + 10, y: k.y, z: 40 };
    const perch = { bid: -1, x: top.x, y: top.y, z: 40, time: 1, foot, top } as unknown as Perch;
    g.watchPerch.set(g.heroRid, { at: { x: k.x, y: k.y }, perch, h: 1, up: true, hero: true, sid: g.homeSid, draw: 0, loose: 0 } as HeroAloft);
    tween.before(g);
    perch.x += 1; // body.ts は上を歩く主人公の位置を perch に持つ
    tween.draw(g, 0.5, () => { expect(heroPose(g)!.x).toBeCloseTo(top.x + 0.5); });
    expect(heroPose(g)!.x).toBe(top.x + 1);
  });

  it.each(['residents', 'npcs', 'undead', 'animals', 'corpses'] as const)('%s も間の位置で描き、元に戻す', (list) => {
    const { game, raw } = fake(), tween = new Tween(), o = { x: 100, y: 200 };
    (raw[list] as object[]).push(o);
    tween.before(game);
    o.x += 1; o.y -= 2;
    tween.draw(game, 0.25, () => expect(o).toEqual({ x: 100.25, y: 199.5 }));
    expect(o).toEqual({ x: 101, y: 198 });
  });

  it('長虫は、頭と胴の節が同じだけ補われる', () => {
    const { game, raw } = fake(), tween = new Tween();
    const worm = { x: 100, y: 100, segs: [{ x: 90, y: 100 }, { x: 80, y: 100 }] };
    (raw.undead as object[]).push(worm);
    tween.before(game);
    for (const p of [worm, ...worm.segs]) p.x += 1;
    tween.draw(game, 0.5, () => expect([worm, ...worm.segs].map((p) => p.x)).toEqual([100.5, 90.5, 80.5]));
    expect([worm, ...worm.segs].map((p) => p.x)).toEqual([101, 91, 81]);
  });

  it('鴉の飛ぶ高さと、人狼の跳ぶ高さも間を補う。跳び始めの一歩は補わない', () => {
    const { game, raw } = fake(), tween = new Tween();
    const crow = { x: 0, y: 0, fly: 40 }, wolf = { x: 0, y: 0, hopT: 0.3 }, start = { x: 0, y: 0, hopT: 0 };
    (raw.undead as object[]).push(crow, wolf, start);
    tween.before(game);
    crow.fly = 38; wolf.hopT = 0.28; start.hopT = 0.5;
    // 跳び始めは 0 から跳ぶ長さへ変わる。間を取ると、一瞬だけ跳ぶ途中の高さに見える。
    tween.draw(game, 0.5, () => { expect(crow.fly).toBeCloseTo(39); expect(wolf.hopT).toBeCloseTo(0.29); expect(start.hopT).toBe(0.5); });
    expect([crow.fly, wolf.hopT, start.hopT]).toEqual([38, 0.28, 0.5]);
  });

  it('一歩で遠くへ移された物と、覚えていない世界・捨てた後は、今の位置で描く', () => {
    const { game, body } = fake(), other = fake(), tween = new Tween();
    const seen = (g: Game, b: { x: number }) => { let x = NaN; tween.draw(g, 0.5, () => { x = b.x; }); return x; };
    tween.before(game);
    body.x += TWEEN_JUMP + 1;
    expect(seen(game, body)).toBe(body.x);
    other.body.x += 1;
    expect(seen(other.game, other.body)).toBe(other.body.x);
    tween.before(game);
    body.x += 1;
    expect(seen(game, body)).toBe(body.x - 0.5);
    tween.clear();
    expect(seen(game, body)).toBe(body.x);
  });

  it('ヒットストップの間も、描く位置は後ろへ戻らない', () => {
    const { game, body } = fake(), clock = playClock(), tween = new Tween();
    const update = game.update.bind(game);
    let n = 0, last = -Infinity;
    game.update = (dt, inp) => { update(dt, inp); if (++n === 10) game.hitStop = 0.06; };
    for (let i = 0; i < 120; i++) {
      advancePlay(game, clock, 1 / 144, null, (g) => tween.before(g));
      tween.draw(game, stepPart(clock), () => { expect(body.x).toBeGreaterThanOrEqual(last - 1e-9); last = body.x; });
    }
    expect(n).toBeGreaterThan(30);
  });

  it('描画で補っても、世界の成り行きは変わらない', () => {
    const play = (tweened: boolean) => {
      const g = newGame(), tween = new Tween();
      for (let i = 0; i < 1200; i++) {
        tween.before(g);
        g.update(STEP, walk(g, 1, 0.3));
        if (tweened) tween.draw(g, 0.4, () => { nextLightFrame(g); lightSources(g); heroPose(g); });
      }
      return [g.body, ...g.residents, ...g.npcs, ...g.animals, ...g.undead].map((o) => [o.x, o.y]);
    };
    expect(play(true)).toEqual(play(false));
  });
});
