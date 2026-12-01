// ゲームの夜を一つ流し、アンデッドの歩く向き（コマごとの動き）を記録して、
// 向きの切り替え方ごとに「絵が切り替わる回数」と「すぐ元へ戻る切り替わり」を数える。
// node tools/stacktest/headings.mjs で走らせる（描画は使わない）。
import { newGame, toDusk, run, STEP } from '../../tests/helpers/game';
import { faceSteps, POLICIES } from './facing';
import { steadyDir, type FaceState } from '../../src/render/facing';

const g = newGame();
toDusk(g);
const tracks = new Map<number, { t: number; a: number; moving: boolean; anim: number }[]>();
const dirs = new Map<number, { t: number; d: number }[]>();
// ゲームの描画と同じく、描く向きを落ち着かせた後の向き（src/render/facing.ts）。
const shown = new Map<number, { t: number; d: number }[]>();
const states = new Map<number, FaceState>();
let t = 0;
run(g, 240, {
  each: () => {
    t += STEP;
    for (const u of g.undead) {
      if (u.deadT > 0 || u.kind !== 'zombie') continue;
      const tr = tracks.get(u.id) ?? [];
      tracks.set(u.id, tr);
      const prev = (u as any)._p as [number, number] | undefined;
      const dx = prev ? u.x - prev[0] : 0, dy = prev ? u.y - prev[1] : 0;
      // 本当に歩いている時だけ（押し合い・その場の小さな揺れは除く）。速さ 4 単位/秒以上。
      const walking = u.moving && Math.hypot(dx, dy) / STEP > 4;
      (u as any)._p = [u.x, u.y];
      const dl = dirs.get(u.id) ?? [];
      dirs.set(u.id, dl);
      if (walking) dl.push({ t, d: u.dir });
      // 屍者の歩きのコマは anim × 4（renderer.ts の drawUndead と同じ）。
      const st = steadyDir(states.get(u.id), u.dir, walking, Math.floor(u.anim * 4), t);
      states.set(u.id, st);
      const sl = shown.get(u.id) ?? [];
      shown.set(u.id, sl);
      if (walking) sl.push({ t, d: st.dir });
      if (walking) tr.push({ t, a: Math.atan2(dy, dx), moving: true, anim: u.anim });
      else tr.push({ t, a: NaN, moving: false, anim: u.anim });
    }
  },
});
if ((globalThis as any).process?.env.DUMP) {
  const [id, tr] = [...tracks.entries()].sort((a, b) => b[1].filter((p) => p.moving).length - a[1].filter((p) => p.moving).length)[0];
  const dl = dirs.get(id)!;
  const mv = tr.filter((p) => p.moving).slice(40, 100);
  console.log(mv.map((p, i) => `${p.t.toFixed(2)} ${(p.a * 180 / Math.PI).toFixed(0)}° dir${dl.find((d) => d.t === p.t)?.d}`).join('\n'));
}
let movingSec = 0;
for (const tr of tracks.values()) movingSec += tr.filter((p) => p.moving).length * STEP;
console.log(`屍者 ${tracks.size} 体・歩いていた時間の合計 ${movingSec.toFixed(0)} 秒（夜の始めの 240 秒）`);
const rows: Record<string, string>[] = [];
// 今のゲームが実際に持っている向き（u.dir。4 方向）と、描く時に落ち着かせた向きの切り替わり。
for (const [name, src] of [['今のゲームの向き（u.dir・4 方向）', dirs], ['描く向き（落ち着かせた後・4 方向）', shown]] as const) {
  let sw = 0, back = 0;
  for (const dl of src.values()) {
    let cur = -1, prev = -1, lastT = -1e9;
    for (const s of dl) {
      if (s.d === cur) continue;
      if (cur >= 0) { sw++; if (s.d === prev && s.t - lastT < 0.5) back++; prev = cur; lastT = s.t; }
      cur = s.d;
    }
  }
  rows.push({ 切り替え方: name, '切り替わり／歩いた1分': (sw / movingSec * 60).toFixed(1), 'うち0.5秒以内に戻る': (back / movingSec * 60).toFixed(1) });
}
for (const p of POLICIES) {
  let sw = 0, back = 0;
  for (const tr of tracks.values()) {
    const r = faceSteps(tr, p);
    sw += r.switches;
    back += r.back;
  }
  rows.push({ 切り替え方: p.name, '切り替わり／歩いた1分': (sw / movingSec * 60).toFixed(1), 'うち0.5秒以内に戻る': (back / movingSec * 60).toFixed(1) });
}
console.table(rows);
