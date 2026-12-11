// カメラの寄せ具合（設計書 §10）：騎士の背丈が画面の高さに占める割合で決める。
import { describe, expect, test } from 'vitest';
import { Camera, FRAME_STD, FRAME_MIN, FRAME_MAX } from '../../src/render/camera';
import { LiftField } from '../../src/render/lift';
import { CLIFF_LIFT_MAX } from '../../src/world/cliffs';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame } from '../helpers/game';

/** 騎士（背丈 30）の頭と足の、画面での高さの差。 */
function knightOnScreen(cam: Camera): number {
  return cam.toScreen(cam.x, cam.y, 0).y - cam.toScreen(cam.x, cam.y, 30).y;
}

describe('寄せ具合', () => {
  test('標準では、騎士の背丈が画面の高さの約 12%', () => {
    const cam = new Camera();
    cam.fit(900);
    expect(FRAME_STD).toBe(0.12);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(0.12, 5);
  });

  test('窓の大きさが変わっても、騎士の見える割合は変わらない', () => {
    for (const h of [540, 900, 1300]) {
      const cam = new Camera();
      cam.fit(h);
      expect(knightOnScreen(cam) / h).toBeCloseTo(FRAME_STD, 5);
    }
  });

  test('ホイールで 9〜15% の間を寄せ・引きでき、その外へは出ない', () => {
    const cam = new Camera();
    cam.fit(900);
    for (let i = 0; i < 40; i++) cam.zoomBy(1, 900); // 引き切る
    expect(FRAME_MIN).toBe(0.09);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MIN, 5);
    for (let i = 0; i < 40; i++) cam.zoomBy(-1, 900); // 寄せ切る
    expect(FRAME_MAX).toBe(0.15);
    expect(knightOnScreen(cam) / 900).toBeCloseTo(FRAME_MAX, 5);
  });

  test('寄せ・引きした割合は、窓の大きさを変えても保たれる', () => {
    const cam = new Camera();
    cam.fit(900);
    cam.zoomBy(-2, 900);
    const share = knightOnScreen(cam) / 900;
    expect(share).toBeGreaterThan(FRAME_STD);
    cam.fit(1300);
    expect(knightOnScreen(cam) / 1300).toBeCloseTo(share, 5);
  });

  test('箱庭のぼかしは、標準より引いた時だけかかり、いちばん引くと最大', () => {
    const cam = new Camera();
    cam.fit(900);
    expect(cam.miniature()).toBe(0);
    cam.zoomBy(-3, 900); // 寄せる
    expect(cam.miniature()).toBe(0);
    for (let i = 0; i < 40; i++) cam.zoomBy(1, 900); // 引き切る
    expect(cam.miniature()).toBe(1);
    cam.frame = (FRAME_STD + FRAME_MIN) / 2;
    expect(cam.miniature()).toBeCloseTo(0.5, 5);
  });
});

test('台に隠れる所は、地面の高さの上限で測り飛ばしても、たどって測った時と同じ（崖のそばでは隠れる）', () => {
  const g = newGame();
  const lift = new LiftField(g.world.cliffs, WORLD_W, WORLD_H);
  const cam = new Camera();
  cam.fit(900);
  cam.ground = (x, y) => lift.at(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  let n = 0, hid = 0;
  for (const p of g.world.props) {
    if (p.kind !== 'cliff' || p.hidden || n >= 600) continue;
    for (const rot of [0, 3, 5]) {
      cam.rotIndex = rot; cam.angle = (rot * Math.PI) / 4;
      for (const [dx, dy] of [[6, 0], [0, -7], [-5, 5], [40, 30]]) {
        const x = p.x + dx, y = p.y + dy;
        cam.groundMax = null;
        const slow = [cam.buried(x, y), cam.buryEdge(x, y, 0, 20)];
        cam.groundMax = (x0, y0, x1, y1) => lift.maxIn(x0, y0, x1, y1);
        expect([cam.buried(x, y), cam.buryEdge(x, y, 0, 20)]).toEqual(slow);
        if (slow[1]) hid++;
        n++;
      }
    }
  }
  expect(n).toBeGreaterThan(400);
  expect(hid).toBeGreaterThan(20);
});
