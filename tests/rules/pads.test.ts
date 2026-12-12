// 坂に建てた物の土台（render/lift.ts）：物の下を平らにならし、物が手前の地面に一直線に切り落とされないようにする。
import { describe, expect, test } from 'vitest';
import { Camera } from '../../src/render/camera';
import { LiftField, type PadSpot } from '../../src/render/lift';
import { CLIFF_LIFT_MAX, type CliffMap } from '../../src/world/cliffs';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame } from '../helpers/game';

/** 家ほどの大きさの敷地。 */
const W = 40, D = 30;

/** 敷地の上の点（縁まで）。 */
function footprint(sp: PadSpot): [number, number][] {
  const out: [number, number][] = [];
  const c = Math.cos(sp.rot), s = Math.sin(sp.rot);
  for (let v = -sp.d / 2; v <= sp.d / 2; v += 5) for (let u = -sp.w / 2; u <= sp.w / 2; u += 5) out.push([sp.x + u * c - v * s, sp.y + u * s + v * c]);
  return out;
}

/**
 * 崖の壁から離れた坂の上の敷地を探す（敷地の上で高さが騎士の背丈の 3 分の 1 より大きく変わり、まわりに崖の壁ほど急な所がない）。
 * 崖の壁は本当に手前の物を隠すので、ここでは除く。
 */
function slopeSpots(map: CliffMap, n: number): PadSpot[] {
  const out: PadSpot[] = [];
  for (let y = 300; y < WORLD_H - 300 && out.length < n; y += 47)
    for (let x = 300; x < WORLD_W - 300 && out.length < n; x += 43) {
      // ほかの敷地の土台が届かないくらい離す。
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 260)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let v = -D / 2; v <= D / 2; v += 5) for (let u = -W / 2; u <= W / 2; u += 5) { const l = map.lift(x + u, y + v); lo = Math.min(lo, l); hi = Math.max(hi, l); }
      if (hi - lo < 10) continue;
      let steep = false;
      for (let v = -90; v <= 90 && !steep; v += 3) for (let u = -90; u <= 90 && !steep; u += 3) {
        const a = map.lift(x + u, y + v), b = map.lift(x + u + 3, y + v), c = map.lift(x + u, y + v + 3);
        if (Math.hypot(b - a, c - a) / 3 > 0.5) steep = true;
      }
      if (!steep) out.push({ id: out.length + 1, x, y, rot: out.length % 2 ? 0.4 : 0, w: W, d: D, field: out.length % 3 === 0 });
    }
  return out;
}

function cameraOn(lift: LiftField): Camera {
  const cam = new Camera();
  cam.fit(900);
  cam.ground = (x, y) => lift.at(x, y);
  cam.liftMax = CLIFF_LIFT_MAX;
  cam.groundMax = (x0, y0, x1, y1) => lift.maxIn(x0, y0, x1, y1);
  return cam;
}

/**
 * 敷地の点のうち、どれかの向きのカメラで、手前の地面に隠れる点の数。物は敷地の真ん中の地面の高さに据えた一枚の絵なので、
 * 敷地の点は、真ん中の高さにある点として測る（その点の地面がそれより高ければ、物はそこで地面に沈んでいる）。
 */
function buriedCount(cam: Camera, lift: LiftField, spots: PadSpot[]): number {
  let n = 0;
  for (let k = 0; k < 16; k++) {
    cam.angle = (k * Math.PI) / 8;
    for (const sp of spots) {
      const z0 = lift.at(sp.x, sp.y);
      for (const [x, y] of footprint(sp)) {
        const z = z0 - lift.at(x, y);
        if (z < -0.5 || cam.buried(x, y, z) > 0.5) n++;
      }
    }
  }
  return n;
}

describe('坂に建てた物の土台', () => {
  const g = newGame();
  const map = g.world.cliffs;
  const spots = slopeSpots(map, 4);

  test('土台がなければ坂の上の物は手前の地面に隠れ、土台があれば、どの向きから見ても隠れない', () => {
    expect(spots.length).toBeGreaterThanOrEqual(3);
    const bare = new LiftField(map, WORLD_W, WORLD_H);
    expect(buriedCount(cameraOn(bare), bare, spots)).toBeGreaterThan(0);
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    lift.setPads(spots);
    expect(buriedCount(cameraOn(lift), lift, spots)).toBe(0);
  });

  test('物の下は、敷地のいちばん高い所の高さで平ら', () => {
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    lift.setPads(spots);
    for (const sp of spots) {
      const pts = footprint(sp);
      const hi = Math.max(...pts.map(([x, y]) => map.lift(x, y)));
      for (const [x, y] of pts) expect(lift.at(x, y)).toBeGreaterThanOrEqual(hi - 1e-6);
      const h0 = lift.at(pts[0][0], pts[0][1]);
      for (const [x, y] of pts) expect(lift.at(x, y)).toBeCloseTo(h0, 6);
    }
  });

  test('土台から離れた所の高さは変えず、物がなくなれば土台も消える', () => {
    const bare = new LiftField(map, WORLD_W, WORLD_H);
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    expect(lift.setPads(spots).length).toBe(spots.length);
    for (const sp of spots) for (const [dx, dy] of [[90, 0], [-90, 0], [0, 80], [0, -80]]) expect(lift.at(sp.x + dx, sp.y + dy)).toBe(bare.at(sp.x + dx, sp.y + dy));
    expect(lift.setPads(spots)).toEqual([]); // 変わらなければ焼き直さない
    expect(lift.setPads([]).length).toBe(spots.length);
    for (const sp of spots) for (const [x, y] of footprint(sp)) expect(lift.at(x, y)).toBe(bare.at(x, y));
  });
});
