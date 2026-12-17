// 坂に建てた物の土台（render/lift.ts）：物の下を平らにならし、物が手前の地面に一直線に切り落とされないようにする。
import { describe, expect, test } from 'vitest';
import { Camera } from '../../src/render/camera';
import { LiftField, padSpots, padsKey, type PadSpot } from '../../src/render/lift';
import { CLIFF_LIFT_MAX, type CliffMap, type CliffWall } from '../../src/world/cliffs';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_ } from '../../src/game/constants';
import { newGame } from '../helpers/game';

// 敷地を探すループで使うので、ローカル変数にコピーする。
const WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;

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
 * 敷地の点のうち、どれかの向きのカメラで、手前の地面に隠れる点の数。物は敷地の真ん中の地面の高さに据えた一枚のスプライトなので、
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

  test('近くに並んだ土台の間でも、地面の高さは跳ばず、どの敷地も近くの土台に埋もれない', () => {
    const slope = { lift: (_x: number, y: number) => y * 0.3 } as unknown as CliffMap;
    const lift = new LiftField(slope, 2000, 2000);
    // 坂の下の家と上の家（間は角で 10 ほど。村の物はここまで寄って建つ。village.ts の findSpot）、横に並んだ畑。
    const near: PadSpot[] = [
      { id: 1, x: 500, y: 500, rot: 0, w: W, d: D, field: false },
      { id: 2, x: 500, y: 500 - D - 14, rot: 0.2, w: W, d: D, field: false },
      { id: 3, x: 500 + W + 10, y: 505, rot: 0, w: W, d: D, field: true },
    ];
    lift.setPads(near);
    // どの敷地も、自分の土台の高さ（敷地のいちばん高い所）で平ら（近くの高い土台の土手に埋もれない）。
    for (const sp of near) {
      const pts = footprint(sp), hi = Math.max(...pts.map(([x, y]) => slope.lift(x, y)));
      const h0 = lift.exact(sp.x, sp.y);
      expect(h0).toBeGreaterThanOrEqual(hi - 1e-6);
      for (const [x, y] of pts) expect(lift.exact(x, y)).toBeCloseTo(h0, 6);
    }
    let jump = 0;
    for (let y = 380; y <= 580; y += 1.5) for (let x = 420; x <= 640; x += 0.05) jump = Math.max(jump, Math.abs(lift.exact(x + 0.05, y) - lift.exact(x, y)));
    for (let x = 420; x <= 640; x += 1.5) for (let y = 380; y <= 580; y += 0.05) jump = Math.max(jump, Math.abs(lift.exact(x, y + 0.05) - lift.exact(x, y)));
    // 石積みの面の傾き（高さ÷石積みの幅）で 0.05 進んだぶんより大きく変われば、跳んでいる。
    expect(jump).toBeLessThan(0.6);
  });

  test('石積みの値は、メッシュの隣り合う頂点の間で石積みの幅を横切らない（土台の上に石積みの線が出ない）', () => {
    // 壁のない所の値は、CliffMap.lift の既定（d = -48, a = 0, v = 48, hard = 0.5）。
    const slope = {
      lift: (_x: number, y: number, w?: { d: number; a: number; v: number; hard: number }) => {
        if (w) { w.d = -48; w.a = 0; w.v = 48; w.hard = 0.5; }
        return y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(slope, 2000, 2000);
    lift.setPads([{ id: 1, x: 500, y: 500, rot: 0.3, w: 80, d: 60, field: false }, { id: 2, x: 500, y: 430, rot: 0, w: W, d: D, field: false }]);
    const a = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0 }, b = { ...a };
    let bad = 0;
    for (let y = 360; y <= 580; y += 2) for (let x = 400; x <= 600; x += 2)
      for (const [dx, dy] of [[2, 0], [0, 2]]) {
        lift.wallGrid(x, y, a); lift.wallGrid(x + dx, y + dy, b);
        // メッシュの三角の中で補われる値で、v が 0 になる所に石積みが塗られるか（groundgl.ts：立ち具合 0.15 以上、硬さ PAD_HARD - 0.5 より上）。
        // 石積みの縁の頂点どうし（v の差が石積みの幅ほど）は本当の石積みなので、遠く跳ぶ v の間だけを見る。
        if (Math.abs(a.v) < 3 || Math.abs(b.v) < 3 || Math.sign(a.v) === Math.sign(b.v) || Math.abs(a.v - b.v) < 20) continue;
        const t = a.v / (a.v - b.v), at = a.a + (b.a - a.a) * t, ht = a.hard + (b.hard - a.hard) * t;
        if (at > 0.15 && ht > 1.5) bad++;
      }
    expect(bad).toBe(0);
  });

  test('崖の壁は土台の高さに数えない（崖の際の物を崖の高さまで上げない）', () => {
    // y < 440 は高さ 40 の台、その縁 437〜443 が崖の壁。物の敷地は y 450 から（まわりの PAD_MARGIN が壁にかかる）。
    const map3 = {
      lift: (_x: number, y: number, w?: { d: number; a: number }) => {
        if (w) { w.d = -48; w.a = 0; }
        if (Math.abs(y - 440) < 3) { if (w) { w.d = 3 - Math.abs(y - 440); w.a = 1; } return 20 + (440 - y) * 6; }
        return y < 440 ? 40 : 0;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map3, 2000, 2000);
    lift.setPads([{ id: 1, x: 500, y: 465, rot: 0, w: W, d: D, field: false }]);
    expect(lift.at(500, 465)).toBe(0);
  });

  test('平らにならした所には、石積みを塗らない（近くの高い土台の土手が、低い物の庭に塗られない）', () => {
    const slope = {
      lift: (_x: number, y: number, w?: { d: number; a: number; v: number; hard: number }) => {
        if (w) { w.d = -48; w.a = 0; w.v = 48; w.hard = 0.5; }
        return y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(slope, 2000, 2000);
    lift.setPads([{ id: 1, x: 500, y: 500, rot: 0, w: W, d: D, field: false }, { id: 2, x: 500, y: 500 - D - 14, rot: 0.2, w: W, d: D, field: false }]);
    const w = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0 };
    let flat = 0, bad = 0;
    for (let y = 400; y <= 560; y += 2) for (let x = 440; x <= 560; x += 2) {
      const h = lift.exact(x, y);
      if ([[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]].some(([dx, dy]) => Math.abs(lift.exact(x + dx, y + dy) - h) > 1e-6)) continue;
      flat++;
      lift.wallGrid(x, y, w);
      if (w.d > 0 && w.a > 0.15) bad++;
    }
    expect(flat).toBeGreaterThan(100);
    expect(bad).toBe(0);
  });

  test('崖の上の際の物の土台は、崖の壁を越えて崖の下へ広がらない', () => {
    // y < 440 は高さ 40 の台、その縁 437〜443 が崖の壁。物は台の上で、縁が崖の等高線から 9 の所。
    const map4 = {
      lift: (_x: number, y: number, w?: { d: number; a: number; v: number; hard: number }) => {
        if (w) { w.d = -48; w.a = 0; w.v = 48; w.hard = 0.5; }
        if (Math.abs(y - 440) < 3) { if (w) { w.d = 3 - Math.abs(y - 440); w.a = 1; } return 20 + (440 - y) * 6; }
        return y < 440 ? 40 + (440 - y) * 0.3 : 0;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map4, 2000, 2000);
    lift.setPads([{ id: 1, x: 500, y: 416, rot: 0, w: W, d: D, field: false }]);
    for (let y = 444; y <= 470; y += 1) expect(lift.at(500, y)).toBe(0);
  });

  test('崖の際で土台を据えない物も、近くの高い土台の土手に埋もれない', () => {
    // y 297〜303 に崖の壁の印（高さは坂のまま）。下の家は崖の壁が下ろす所にかかるので土台を据えない。上の家とは 10 離れる。
    const map5 = {
      lift: (_x: number, y: number, w?: { d: number; a: number; v: number; hard: number }) => {
        if (w) { w.d = -48; w.a = 0; w.v = 48; w.hard = 0.5; if (Math.abs(y - 300) < 3) { w.d = 3 - Math.abs(y - 300); w.a = 1; w.v = y - 300; } }
        return y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map5, 2000, 2000);
    const low: PadSpot = { id: 1, x: 500, y: 345, rot: 0, w: W, d: D, field: false };
    lift.setPads([low, { id: 2, x: 500, y: 345 + D + 10, rot: 0, w: W, d: D, field: false }]);
    const hi = (low.y + D / 2 + 9) * 0.3;
    for (const [x, y] of footprint(low)) expect(lift.exact(x, y)).toBeLessThanOrEqual(hi + 1e-6);
    expect(lift.exact(500, 330)).toBe(330 * 0.3); // 土台は据えない
  });

  test('向きの付いた土台は、崖の壁を探す所のどこで崖を片付けても、据え直す', () => {
    let wall = true;
    const sp: PadSpot = { id: 1, x: 500, y: 500, rot: 0.4, w: W, d: D, field: false };
    // 崖の壁を探す四角の角（土台の四角から下ろす所の届くまで広げ、回した所）にだけ、崖の壁の印を置く。
    const R = 6 * 3 + 3.5, hw = W / 2 + 9 + R, hd = D / 2 + 9 + R, c = Math.cos(sp.rot), s = Math.sin(sp.rot);
    const cx = sp.x + hw * c - hd * s, cy = sp.y + hw * s + hd * c;
    const map6 = {
      lift: (x: number, y: number, w?: { d: number; a: number; v: number; hard: number }) => {
        if (w) { w.d = -48; w.a = 0; w.v = 48; w.hard = 0.5; if (wall && Math.hypot(x - cx, y - cy) < 3) { w.d = 1; w.a = 1; w.v = 0; } }
        return y * 0.3;
      },
    } as unknown as CliffMap;
    const lift = new LiftField(map6, 2000, 2000);
    lift.setPads([sp]);
    expect(lift.at(sp.x, sp.y)).toBeCloseTo(sp.y * 0.3, 6); // 据えない
    wall = false;
    lift.forget(cx - 3, cy - 3, cx + 3, cy + 3);
    const hi = Math.max(...footprint(sp).map(([x, y]) => map6.lift(x, y)));
    for (const [x, y] of footprint(sp)) expect(lift.at(x, y)).toBeGreaterThanOrEqual(hi - 1e-6);
  });

  describe('門の土台', () => {
    // 門をくぐる道を段が横切ると、毎日通る人が段を上り下りして見えた。
    const gateOn = (lift: (x: number, y: number, w?: CliffWall) => number, ramp = true) => {
      const f = new LiftField({ lift } as unknown as CliffMap, 2000, 2000);
      f.setPads([{ id: 1, x: 1000, y: 1000, rot: 0, w: 80, d: 20, field: false, ramp }]);
      return f;
    };
    const HW = 40 + 9, HD = 10 + 9; // 土台の半分の幅と奥行き（PAD_MARGIN を足す）

    test('通り抜ける向きの縁は、段にせず道のなだらかな坂で下ろし、石積みも土手も塗らない', () => {
      const slope = (_x: number, y: number) => y * 0.3;
      const steepest = (f: LiftField) => {
        let worst = 0, prev = f.exact(1000, 1000 - HD);
        for (let y = 1000 - HD - 1; y > 1000 - 200; y--) { const h = f.exact(1000, y); worst = Math.max(worst, prev - h); prev = h; }
        return worst;
      };
      // 地面の坂（0.3）に、門の坂の傾き（0.3。丸めたいちばん急な所はその 1.5 倍）を足した分まで。
      expect(steepest(gateOn(slope))).toBeLessThanOrEqual(0.3 + 0.3 * 1.5 + 0.05);
      expect(steepest(gateOn(slope, false))).toBeGreaterThan(1);
      const f = gateOn(slope), w = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0 };
      for (let y = 1000 - HD - 1; y > 1000 - 120; y -= 2)
        for (const x of [1000 - 30, 1000, 1000 + 30]) {
          w.d = -100; w.a = 0;
          f.exact(x, y, w);
          expect(w.a, `${x},${y}`).toBe(0);
        }
      // 坂の両脇も、門から離れた所は塗らない土手にする（地面より少し高い道の両脇に、暗い段の面が長く続かない）。
      for (let y = 1000 - HD - 25; y > 1000 - 120; y -= 2)
        for (const x of [1000 - HW - 4, 1000 + HW + 4]) {
          w.d = -100; w.a = 0;
          f.exact(x, y, w);
          expect(w.a, `${x},${y}`).toBe(0);
        }
    });

    test('柵の続く向きの縁は、ほかの土台と同じ段で下ろす', () => {
      // 坂が柵に沿って下る所：門の脇の段は、家の土台の段と同じ高さ・同じ塗り。
      const slope = (x: number) => x * 0.3;
      const gate = gateOn(slope), house = gateOn(slope, false);
      for (const du of [1, 3, 6, 12]) {
        const x = 1000 - HW - du, wg = { d: -100, a: 0, v: 0, nx: 0, ny: 0, hard: 0 }, wh = { d: -100, a: 0, v: 0, nx: 0, ny: 0, hard: 0 };
        expect(gate.exact(x, 1000, wg)).toBeCloseTo(house.exact(x, 1000, wh), 6);
        expect(wg.a).toBeCloseTo(wh.a, 6);
      }
    });

    test('急な地面でも、坂は地面より高い土手の道にならない（坂の長さは門の縁の段で決める）', () => {
      // 地面の坂 1.0、門の縁の段は小さい。
      const steep = (x: number, y: number) => y * 1.0 + (x - 1000) * 0.02;
      const f = gateOn(steep), bare = gateOn(steep, false);
      const edge = f.exact(1000, 1000 - HD) - steep(1000, 1000 - HD);
      for (let y = 1000 - HD - 2; y > 1000 - 140; y -= 2) {
        const above = f.exact(1000, y) - steep(1000, y);
        expect(above, `y=${y}`).toBeLessThanOrEqual(edge + 1e-6);
        expect(above).toBeGreaterThanOrEqual(-1e-6);
      }
      expect(f.exact(1000, 1000 - 140)).toBe(bare.exact(1000, 1000 - 140));
    });

    test('柵に沿って下る地面でも、門柱の脇の坂は急にならない（坂の長さは、門の幅のうちいちばん大きい縁の段で決める）', () => {
      const slope = (x: number) => x * 0.3; // 柵に沿って下る（通り抜ける向きは平ら）
      const f = gateOn(slope);
      for (const x of [1000 - HW + 1, 1000, 1000 + HW - 1]) {
        let worst = 0, prev = f.exact(x, 1000 - HD);
        for (let y = 1000 - HD - 1; y > 1000 - 140; y--) { const h = f.exact(x, y); worst = Math.max(worst, prev - h); prev = h; }
        expect(worst, `x=${x}`).toBeLessThanOrEqual(0.3 * 1.5 + 0.05);
      }
    });

    test('地面が斜めに傾いても、坂と門柱の外の土手は、どこでも高さが跳ばない', () => {
      // 柵に沿っても、通り抜ける向きにも傾く地面。坂の上り側で地面がならした高さを越える所と、門柱の外の土手が門の面を越える所を通る。
      const tilt = (x: number, y: number) => 0.3 * x + 0.3 * y;
      const f = gateOn(tilt);
      const jump = (x0: number, y0: number, x1: number, y1: number) => {
        let worst = 0, prev = f.exact(x0, y0);
        for (let i = 1; i <= 400; i++) { const x = x0 + ((x1 - x0) * i) / 400, y = y0 + ((y1 - y0) * i) / 400, h = f.exact(x, y); worst = Math.max(worst, Math.abs(h - prev)); prev = h; }
        return worst;
      };
      for (const u of [-HW - 10, -30, 0, 39, HW + 10]) for (const sg of [1, -1]) {
        // 一歩（0.3〜0.5）ごとの高さの差が、地面と坂の傾きで説明できる大きさに収まる。
        expect(jump(1000 + u, 1000, 1000 + u, 1000 + sg * 140), `u=${u} sg=${sg}`).toBeLessThan(1);
      }
    });

    test('崖の壁が坂の帯の端にだけかかっても、坂はその手前で終える', () => {
      // 門の真ん中と門柱の線から外れた所（門柱の外の土手の下）だけが、門の外 25 から先で崖の壁（坂の長さは 38 ほど）。
      const cliff = (x: number, y: number, w?: CliffWall) => {
        if (w && y < 1000 - HD - 25 && x > 1000 + HW + 3 && x < 1000 + HW + 12) { w.d = 1; w.a = 1; }
        return y * 0.3;
      };
      const f = gateOn(cliff), open = gateOn((_x: number, y: number) => y * 0.3);
      expect(f.exact(1000, 1000)).toBeGreaterThan(cliff(1000, 1000) + 1);
      expect(open.exact(1000, 1000 - HD - 28)).toBeGreaterThan(cliff(1000, 1000 - HD - 28) + 0.5); // 崖がなければ坂はまだ続く
      for (const x of [1000, 1000 + HW + 6]) expect(f.exact(x, 1000 - HD - 28), `x=${x}`).toBe(cliff(x, 1000 - HD - 28));
    });

    test('坂の届く所に崖の壁があっても、門の土台は据え、坂は崖の壁の手前で終える', () => {
      // 門の外 40 から先が崖の壁（土台の下ろす所の届く所より外）。
      const cliff = (_x: number, y: number, w?: CliffWall) => {
        if (w && y < 1000 - HD - 40) { w.d = 1; w.a = 1; }
        return y * 0.3;
      };
      const f = gateOn(cliff);
      expect(f.exact(1000, 1000)).toBeGreaterThan(cliff(1000, 1000) + 1); // 土台をならしている
      expect(f.exact(1000, 1000 - HD - 45)).toBe(cliff(1000, 1000 - HD - 45)); // 崖の壁の上は、坂で埋めない
    });
  });

  test('土台は建て始めた物にだけ据え、予定地と柵・石壁には据えない（門には据える）', () => {
    const house = g.buildings.find((b) => b.type === 'house' && b.progress >= 1)!;
    const plan = { ...house, id: -1, progress: 0 }, begun = { ...house, id: -2, progress: 0.1 };
    const wall = { ...house, id: -3, type: 'palisade' as const }, step = { ...house, id: -4, type: 'fencestep' as const };
    const stone = { ...house, id: -5, type: 'stonewall' as const }, gate = { ...house, id: -6, type: 'palisade_gate' as const };
    const ids = padSpots([house, plan, begun, wall, step, stone, gate]).map((s) => s.id);
    expect(ids).toEqual([house.id, -2, -6]);
  });

  test('予定地が建て始めれば、土台を据える物のキーが変わる（柵・石壁の建て始めでは変わらない）', () => {
    const house = g.buildings.find((b) => b.type === 'house' && b.progress >= 1)!;
    const plan = { ...house, id: 9001, progress: 0 }, wall = { ...house, id: 9002, type: 'palisade' as const, progress: 0 };
    const list = [house, plan, wall], k0 = padsKey(list);
    wall.progress = 0.1;
    expect(padsKey(list)).toBe(k0);
    plan.progress = 0.01;
    expect(padsKey(list)).not.toBe(k0);
  });

  test('崖を片付けて下の地面が変われば、土台の高さも測り直す', () => {
    let raise = 0;
    const map2 = { lift: (_x: number, y: number) => y * 0.3 + (y < 500 ? raise : 0) } as unknown as CliffMap;
    const lift = new LiftField(map2, 2000, 2000);
    const sp: PadSpot = { id: 1, x: 500, y: 500, rot: 0, w: W, d: D, field: false };
    lift.setPads([sp]);
    const before = lift.at(500, 500);
    raise = 20;
    lift.forget(0, 0, 2000, 2000);
    const hi = Math.max(...footprint(sp).map(([x, y]) => map2.lift(x, y)));
    expect(hi).toBeGreaterThan(before);
    for (const [x, y] of footprint(sp)) expect(lift.at(x, y)).toBeGreaterThanOrEqual(hi - 1e-6);
  });
});

describe('持ち上げた台（聖都の聖域）', () => {
  const g = newGame();
  const map = g.world.cliffs;
  // 崖の壁から離れた所に、台を一つと、その上に家ほどの物を一つ。
  const x = WORLD_W / 2, y = WORLD_H / 2, raise = 30;
  const deck = { x, y, rot: 0.3, w: 300, d: 240, raise };
  const house: PadSpot = { id: 1, x: x + 40, y: y - 30, rot: 0.3, w: W, d: D, field: false };

  test('台の上は、台の下の地面のいちばん高い所より raise だけ高く、台の外の遠い所は地面のまま', () => {
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    lift.setPads(padSpots([], [deck]));
    let hi = -Infinity;
    for (let v = -deck.d / 2; v <= deck.d / 2; v += 8) for (let u = -deck.w / 2; u <= deck.w / 2; u += 8) hi = Math.max(hi, map.lift(x + u * Math.cos(0.3) - v * Math.sin(0.3), y + u * Math.sin(0.3) + v * Math.cos(0.3)));
    expect(lift.at(x, y)).toBeGreaterThan(hi + raise - 2);
    expect(lift.at(x + 400, y + 400)).toBeCloseTo(map.lift(x + 400, y + 400), 3);
  });

  test('台の上の物の土台は台の高さに載り、物のまわりが台より低く押さえられない', () => {
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    lift.setPads([house, ...padSpots([], [deck])]);
    const top = lift.at(x, y);
    for (const [px, py] of footprint(house)) expect(lift.at(px, py)).toBeCloseTo(top, 0);
    // 物の縁の少し外（低い土台の物なら擁壁で押さえられる所）も台の高さ。
    expect(lift.at(house.x + W, house.y)).toBeCloseTo(top, 0);
  });

  test('台の上の台は、下の台の高さに raise を足した高さで、下の台に押し下げられない', () => {
    const lift = new LiftField(map, WORLD_W, WORLD_H);
    const floor = { ...deck, w: 500, d: 440, raise: 0 }, upper = { ...deck, w: 120, d: 100, raise: 25 };
    lift.setPads(padSpots([], [deck, upper, floor]));
    const base = lift.at(x + 130 * Math.cos(0.3) - 0, y + 130 * Math.sin(0.3)); // 外の台の上（内の台の外）
    expect(lift.at(x, y)).toBeCloseTo(base + 25, 0);
    // 床の上の外の台は、床（地面のいちばん高い所にならした高さ）より raise だけ高い。
    const floorTop = lift.at(x + 230 * Math.cos(0.3), y + 230 * Math.sin(0.3));
    expect(base).toBeCloseTo(floorTop + raise, 0);
  });

  test('台の縁に地面から立つ擁壁・大階段・巨像には土台を据えない（据えると台の縁を削る）', () => {
    const list = ['sanctumwall', 'grandstair', 'colossus', 'house'].map((type, i) => ({ id: i + 1, type, x, y, rot: 0, w: 40, d: 30, progress: 1 }));
    expect(padSpots(list as never).map((s) => s.id)).toEqual([4]);
  });
});
