// 夕暮れから敵の出現を探し、出現した個体を追える構図を比べる。先に capture start を実行する。
import { send } from '../client.mjs';

async function run(cmd, options) {
  const result = await send({ cmd, ...options });
  if (!result.success) throw new Error(`${cmd} ${result.error ?? result.validation?.errors?.join('、') ?? '撮影に失敗しました'}`);
  return result;
}

try {
  const search = await run('search', {
    scene: { name: 'night-watch', time: 'dusk', duration: 32 },
    seeds: [12345, 42, 310], tries: 3, maxMs: 160000,
    event: 'spawn', cluster: true, within: 1.5,
  });
  const choices = search.candidates.filter(c => c.selectable);
  const best = choices.sort((a, b) => b.found.count - a.found.count)[0];
  const { found: e, same } = await run('pick', { id: best.id });
  if (!same) throw new Error('出現時の状態が変わりました。もう一度探索してください');

  // 同時に出現する敵の位置は異なる場合があるため、選んだ時間帯の最初の1体の出現地点にカメラを合わせる。
  const target = `enemy:${e.actor}`;
  const camera = {
    x: e.x, y: e.y, frame: 0.28, lag: 0.1,
    keys: [{ time: e.time }, { time: e.time + 0.25, target }],
  };
  // 全方向が遮蔽で不採用になっても、理由と比較画像を返す。出現前を含む動画にはこの条件を付けない。
  const views = await send({
    cmd: 'compare', time: e.time + 1, camera, angles: [22.5, 112.5, 202.5, 292.5], lights: ['morning', 'dusk'],
    expect: { clearSubject: target },
  });
  if (!views.success) process.exitCode = 1;
  console.log(JSON.stringify({
    success: views.success, attempts: search.attempts, timedOut: search.timedOut, seed: best.seed, event: e,
    sheet: views.sheet, candidates: views.candidates, approved: views.approved,
    error: views.success ? undefined : views.error ?? '条件を満たす構図がありません。candidates の errors と比較画像を確認してください',
    preview: { cmd: 'preview', event: 'spawn', occurrence: e.occurrence, before: 0.35, after: 3.25 },
  }));
} catch (error) {
  const message = ['ENOENT', 'ECONNREFUSED'].includes(error.code) ? '先に capture start を実行してください' : error.message;
  console.log(JSON.stringify({ success: false, error: message }));
  process.exitCode = 1;
}
