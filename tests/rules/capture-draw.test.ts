// 撮影の一枚目で待つものと、再撮影へ持ち越すもの。画素は実際の WebGL の試写でも確かめる。
import { expect, test } from 'vitest';
import { restore, snapshot } from '../../src/capture/checkpoint';
import { CaptureDraw, sameGround } from '../../src/capture/draw';
import { Ground } from '../../src/render/ground';
import { SteadyFacing } from '../../src/render/facing';
import { SnowPrints } from '../../src/render/prints';
import type { FrameControl, Renderer } from '../../src/render/renderer';
import { newGame } from '../helpers/game';

test('戻った時の地面は同じ写しからだけ再利用し、見える範囲は変更したコマで焼き終える', () => {
  const game = newGame(), w = game.world, point = snapshot(game);
  const a = new Ground(w), box = { x0: 20, y0: 20, x1: 40, y1: 40 }, m = [1, 0, 0, 1, 0, 0];
  a.draw(m, box, 0, true);
  expect(a.count).toBe(1); // 周囲の塊を先読みしない
  const next = restore(point).world;
  expect(sameGround(w, next)).toBe(true);
  const b = new Ground(next, undefined, a);
  a.dispose();
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(0);
  b.setSnow(1, [], [], true);
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(1);
  expect(b.snowFade).toBeNull();
  next.groundDirty.push(box);
  expect(sameGround(next, w)).toBe(false);
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(2);
  b.dispose();

  next.ground[0] ^= 1;
  expect(sameGround(w, next)).toBe(false);
  next.ground[0] ^= 1;
  next.blightSafe.push({ x: 1, y: 1, r: 5 });
  expect(sameGround(w, next)).toBe(false);
  next.blightSafe.pop();
  next.props.find(p => p.kind === 'cliff')!.hidden = true;
  expect(sameGround(w, next)).toBe(false);
});

test('同じ歩行の途中の写しに何度戻っても、次の向きと雪の足跡を引き継ぐ', () => {
  const actor = {}, facing = new SteadyFacing(), snow = new SnowPrints();
  const walk = (key: object, x: number) => snow.update(x / 40, [{ key, x, y: 0, feet: 'boot' }], () => 1, () => 0.5);
  facing.step(actor, 1, true, 1, 0);
  facing.step(actor, 2, true, 1, 0.05);
  walk(actor, 0);
  walk(actor, 4);
  const aim = facing.motion([actor]), prints = snow.motion([actor]);
  walk(actor, 12);
  const result = snow.motion([actor]);
  for (let i = 0; i < 2; i++) {
    const next = {};
    facing.resume(aim, [next]);
    snow.resume(prints, [next]);
    expect(facing.step(next, 2, true, 2, 0.06)).toBe(1);
    expect(facing.step(next, 2, true, 3, 0.2)).toBe(2);
    walk(next, 12);
    expect(snow.motion([next])).toEqual(result);
  }
});

test('撮影の更新と描画の乱数を分け、WebGL 失敗時にも揺れや拡大を持ち越さない', () => {
  const game = newGame(), before = game.rng.state;
  const eye = { x: 12, y: 32, zoom: 2 };
  const gl = { isContextLost: () => false, drawingBufferWidth: 64, drawingBufferHeight: 36, NO_ERROR: 0, getError: () => 0 };
  const particles: number[] = [], shake: number[] = [];
  let control: FrameControl;
  const renderer = {
    canvas: { width: 64, height: 36 }, cam: { ...eye }, post: { gl }, photo: true, ground: { baked: 0 },
    setWorld(_g: unknown, c: FrameControl) { control = c; c.step = () => { particles.push(c.random()); }; },
    *warm() { yield { done: 1, total: 1 }; },
    render() { this.cam.x += 5; this.cam.zoom *= 2; shake.push(control.random()); },
  };
  const draw = new CaptureDraw(renderer as unknown as Renderer);
  draw.reset(game);
  draw.step(game, 20);
  expect(draw.frame(game, 20).ready).toBe(true);
  draw.step(game, 21);
  draw.reset(game);
  draw.step(game, 20);
  draw.step(game, 21);
  expect(particles.slice(0, 2)).toEqual(particles.slice(2));
  gl.getError = () => 0x0502;
  expect(() => draw.frame(game, 20)).toThrow(/WebGL2.*0x502/);
  expect(shake[0]).toBe(shake[1]);
  expect(renderer.cam).toEqual(eye);
  expect(game.rng.state).toBe(before);
});
