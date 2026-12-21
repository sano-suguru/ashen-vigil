// 描く向きを落ち着かせる（src/render/facing.ts）。
// フローフィールドに沿って斜めに歩くと、動きはほぼ 45°（4 方向のちょうど境目）になり、ときどき 1 フレームだけ跳ねる。
// 動きの角度が揺れても、描く向きが細かく行き来してはいけない。
import { describe, expect, test } from 'vitest';
import type { Dir } from '../../src/art/kinds';
import { steadyDir, turnSeen, FACE_HOLD, TURN_HOLD, TURN_RATE, type FaceState } from '../../src/render/facing';
import { worldStep, viewStep, FIG_STEPS } from '../../src/art/figures';
import * as UndeadSys from '../../src/game/undead';
import { newGame, run, noRaids, jumpToDusk, STEP } from '../helpers/game';
import type { Game } from '../../src/game/game';
import { N_FREE } from '../../src/world/world';

/** 集落の北西の斜め（330 から外へ）で、まわりの開けた所（木や岩のマスに置かない）。 */
// 広く開けた所を選ぶ（木の脇を回り込む本当の曲がりではなく、斜めに歩く時の揺れを見るため）。
function northwestOf(g: Game): { x: number; y: number } {
  for (let d = 330; d < 600; d += 4) {
    const x = g.home.x - d, y = g.home.y - d;
    let open = true;
    for (let dy = -40; dy <= 40 && open; dy += 8) for (let dx = -40; dx <= 40 && open; dx += 8) open = g.world.nav[g.world.cellOf(x + dx, y + dy)] === N_FREE;
    if (open) return { x, y };
  }
  throw new Error('北西に開けた所がない');
}

/** 向きの並びを描く向きへ通す。frameOf(t) は歩きのフレーム。返すのは描く向きの並び。 */
function shown(dirs: Dir[], dt: number, walking = true, frameOf = (t: number) => Math.floor(t * 4)): Dir[] {
  let st: FaceState | undefined;
  return dirs.map((d, i) => (st = steadyDir(st, d, walking, frameOf(i * dt), i * dt)).dir);
}

/** 切り替わりの回数と、そのうち 0.5 秒以内に元の向きへ戻った回数。 */
function flips(seq: readonly number[], dt: number): { switches: number; back: number } {
  let switches = 0, back = 0, prev = -1, lastT = -1e9;
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] === seq[i - 1]) continue;
    switches++;
    if (seq[i] === prev && i * dt - lastT < 0.5) back++;
    prev = seq[i - 1];
    lastT = i * dt;
  }
  return { switches, back };
}

describe('描く向き', () => {
  const dt = 1 / 60;

  test('斜めに歩いて 1 フレームだけ向きが跳ねても、描く向きは変わらない', () => {
    // 左（1）へ歩きながら、0.3 秒ごとに 1 フレームだけ背中（3）へ跳ねる。5 秒。
    const dirs = Array.from({ length: 300 }, (_, i) => (i % 18 === 9 ? 3 : 1) as Dir);
    expect(flips(dirs, dt).back).toBeGreaterThan(10);
    const out = shown(dirs, dt);
    expect(flips(out, dt).switches).toBe(0);
    expect(out.every((d) => d === 1)).toBe(true);
  });

  test('本当に向きを変えたら、少し遅れて描く向きも変わる', () => {
    // 1 秒で左から背中へ向きを変える。歩きのフレームが変わらなくても FACE_HOLD 秒で追いつく。
    const dirs = Array.from({ length: 180 }, (_, i) => (i < 60 ? 1 : 3) as Dir);
    for (const frameOf of [(t: number) => Math.floor(t * 4), () => 0]) {
      const out = shown(dirs, dt, true, frameOf);
      const at = out.indexOf(3);
      expect(at).toBeGreaterThan(60);
      expect((at - 60) * dt).toBeLessThanOrEqual(FACE_HOLD + dt);
      expect(out.slice(at).every((d) => d === 3)).toBe(true);
    }
  });

  test('新しい向きが隣り合う二つの間で毎フレーム揺れても、描く向きは古い向きに残らない', () => {
    // 16 方向：東（0）へ歩いていた者が南へ曲がり、向きが 3 と 4 の境目で毎フレーム入れ替わる。
    let st: FaceState<number> | undefined;
    const out: number[] = [];
    for (let i = 0; i < 120; i++) {
      const want = i < 30 ? 0 : i % 2 ? 4 : 3;
      st = steadyDir(st, want, true, Math.floor(i * dt * 4), i * dt);
      out.push(st.dir);
    }
    const at = out.findIndex((d, i) => i >= 30 && d !== 0);
    expect(at).toBeGreaterThan(30);
    expect((at - 30) * dt).toBeLessThanOrEqual(FACE_HOLD + dt);
    // 切り替わった後は、揺れている二つのどちらか（古い 0 には戻らない）。
    expect(out.slice(at).every((d) => d === 3 || d === 4)).toBe(true);
  });

  test('境目に沿ってジグザグに歩き、二つの向きに何分の一秒ずつ交互に留まっても、描く向きはすぐには戻らない', () => {
    // 右（2）に 0.5 秒、前（0）に 0.3 秒ずつ交互に。どちらも FACE_HOLD 以上続く。6 秒。
    const dirs = Array.from({ length: 360 }, (_, i) => ((i % 48) < 30 ? 2 : 0) as Dir);
    const out = shown(dirs, dt);
    expect(flips(out, dt).back).toBe(0);
    expect(flips(out, dt).switches).toBeGreaterThan(0); // 固まったままにはならない
  });

  test('歩いて向きを変えた後、立ち止まって別の向きになれば、そこから歩き出す向きへはすぐ切り替わる', () => {
    // 右（2）から前（0）へ歩いて切り替え、立ち止まって左（3）を向き、すぐ右へ歩き出す。右は左からの戻りではない。
    let st = steadyDir<Dir>(undefined, 2, true, 0, 0);
    st = steadyDir<Dir>(st, 0, true, 0, 0.1);
    st = steadyDir<Dir>(st, 0, true, 1, 0.25);
    expect(st.dir).toBe(0);
    st = steadyDir<Dir>(st, 3, false, 1, 0.3);
    expect(st.dir).toBe(3);
    for (let t = 0.35, f = 2; t <= 0.6; t += 0.05, f++) st = steadyDir<Dir>(st, 2, true, f, t);
    expect(st.dir).toBe(2);
  });

  test('歩いていない時（立ち止まる・攻撃する）は、すぐその向きになる', () => {
    const dirs: Dir[] = [1, 1, 3, 3, 2];
    expect(shown(dirs, dt, false)).toEqual(dirs);
  });

  // 描く時（renderer.ts）と同じく、動きの角度（u.heading）の 16 方向を毎フレーム落ち着かせる。
  // 歩きのフレームの始まり（u.anim。生まれる時に乱数で決まる）を何通りか変える。始まり次第で、向きのずれが
  // 足の運びの切り替わりに届くか届かないかが変わり、一つの始まりだけでは偶然に通ることがあった。
  test.each([0, 0.05, 0.1, 0.15, 0.2])('夜に集落へ斜めに歩いてくる屍者でも、描く向きはすぐには戻らない（歩きの始まり %s）', (anim) => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    // 集落の斜め（北西）に屍者を置き、歩かせる。流れは隣の 8 マスの真ん中へ順に向かうので、動きはジグザグになる。
    const at = northwestOf(g);
    const u = UndeadSys.spawn(g, 'zombie', at.x, at.y, -1);
    u.sid = g.home.id;
    u.anim = anim;
    const moved: number[] = [], out: number[] = [];
    let st: FaceState<number> | undefined, t = 0, px = u.x, py = u.y;
    const trail: { dx: number; dy: number }[] = [];
    run(g, 12, {
      each: () => {
        t += STEP;
        if (u.deadT > 0) return;
        if (u.moving) { moved.push(worldStep(Math.atan2(u.y - py, u.x - px))); trail.push({ dx: u.x - px, dy: u.y - py }); }
        px = u.x; py = u.y;
        st = steadyDir(st, worldStep(u.heading), u.moving, Math.floor(u.anim * 4), t);
        if (u.moving) out.push(st.dir);
      },
    });
    expect(out.length).toBeGreaterThan(60);
    expect(flips(moved, STEP).back, '動きの向きはジグザグに揺れている').toBeGreaterThan(0);
    expect(flips(out, STEP).back).toBe(0);
    // 描く向きは、終わりの 1.5 秒に動いた向きの平均（ジグザグを均した向き）から一段より離れない（向きを止めて揺れを消したのではない）。
    const last = trail.slice(-Math.round(1.5 / STEP)), sx = last.reduce((a, m) => a + m.dx, 0), sy = last.reduce((a, m) => a + m.dy, 0);
    const avg = worldStep(Math.atan2(sy, sx)), d = Math.abs(out[out.length - 1] - avg) % FIG_STEPS;
    expect(Math.min(d, FIG_STEPS - d), '平均の動きの向きを向く').toBeLessThanOrEqual(1);
  });
});

// スプライトスタッキングのモデルは 16 方向で描く（設計書 §10）。描く向きは動きの角度から決める。
describe('16 方向の描く向き', () => {
  test('ワールドの向きとカメラの回りから、立体の角度の番号を決める（0 でこちらを向く）', () => {
    // 下（南）へ向かう者は、カメラが回っていなければこちらを向く。
    expect(viewStep(worldStep(Math.PI / 2), 0)).toBe(0);
    // 右（東）へ向かう者は、画面の右を向く（4 つ先）。左は 12、上（北）は 8。
    expect(viewStep(worldStep(0), 0)).toBe(12);
    expect(viewStep(worldStep(Math.PI), 0)).toBe(4);
    expect(viewStep(worldStep(-Math.PI / 2), 0)).toBe(8);
    // 斜め（右下）は、その間の番号になる（4 方向に丸めない）。
    expect(viewStep(worldStep(Math.PI / 4), 0)).toBe(14);
    // カメラを 90° 回すと、同じ者の画面の上での向きも 4 つずれる。
    expect(viewStep(worldStep(Math.PI / 2), Math.PI / 2)).toBe(4);
    expect(FIG_STEPS).toBe(16);
  });

  test('歩く住民の動きの向きは、実際に動いた向きと同じ角度になる', () => {
    const g = newGame();
    noRaids(g);
    let checked = 0;
    for (let i = 0; i < 300 && checked < 30; i++) {
      // 家から出た瞬間は、戸口の前へ移されるだけなので数えない。
      const before = g.residents.map((r) => [r.x, r.y, r.inside == null ? 0 : 1]);
      run(g, 0.1);
      g.residents.forEach((r, j) => {
        if (!r.alive || r.inside != null || !before[j] || before[j][2]) return;
        const dx = r.x - before[j][0], dy = r.y - before[j][1];
        if (Math.hypot(dx, dy) < 1.5) return;
        const d = r.heading - Math.atan2(dy, dx);
        expect(Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))).toBeLessThan(0.5);
        checked++;
      });
    }
    expect(checked).toBeGreaterThan(10);
  });
});

// その場で向き直る骸骨兵は、盾を構えたまま足を踏み替えて描く（renderer.ts）。向き直っている最中かは、実際の向きの変わりで見る。
describe('向き直っている最中', () => {
  /** 向きの角度の並びを 1/60 秒ごとに見せ、向き直っている最中とみなした並びを返す。 */
  function seen(hs: number[]): boolean[] {
    const st: FaceState<number> = { dir: 0, want: 0, since: 0, frame: 0 };
    return hs.map((h, i) => turnSeen(st, h, i / 60));
  }

  test('向きが変わり続ける間は向き直っているとみなし、止まって TURN_HOLD たてばみなさない', () => {
    const hs = [0, 0.05, 0.1, 0.15, 0.2, ...Array(30).fill(0.2)];
    const out = seen(hs);
    expect(out.slice(1, 5).every(Boolean)).toBe(true);
    expect(out[4 + Math.ceil(TURN_HOLD * 60) + 1]).toBe(false);
  });

  test('狙う者がどの方角にいても、向きの変わらない者（持ち場の向きを守って立つ列・行く手を塞がれた者）は踏み替えない', () => {
    expect(seen(Array(20).fill(1.3)).some(Boolean)).toBe(false);
  });

  test('同じ時刻に何度描いても（影と姿）、前の描きと比べて取りこぼさない', () => {
    const st: FaceState<number> = { dir: 0, want: 0, since: 0, frame: 0 };
    turnSeen(st, 0, 0);
    expect(turnSeen(st, 0.05, 1 / 60)).toBe(true);
    expect(turnSeen(st, 0.05, 1 / 60)).toBe(true); // 二度目の描き（同じ時刻）でも向き直っているまま
  });

  test('ゲームの 1 歩が挟まらず、向きの変わらない描きが一度入っても、踏み替えは途切れない', () => {
    const out = seen([0, 0.05, 0.05, 0.1, 0.1, 0.15]);
    expect(out.slice(1).every(Boolean)).toBe(true);
  });

  test('ゆっくり動く獲物を目で追う程度の向きの変わり（TURN_RATE より遅い）では、踏み替えない', () => {
    const slow = Array.from({ length: 40 }, (_, i) => (i / 60) * TURN_RATE * 0.5);
    expect(seen(slow).some(Boolean)).toBe(false);
  });

  test('しばらく見ていなかった間（振りかぶり・歩き）に溜まった向きの差は、その間の長さで割って速さを見る', () => {
    const st: FaceState<number> = { dir: 0, want: 0, since: 0, frame: 0 };
    turnSeen(st, 0, 0);
    expect(turnSeen(st, 0.4, 1)).toBe(false); // 1 秒で 0.4 ラジアン：向き直りではない
  });
});
