// 起動中のシーンで、戦闘の複数の瞬間を8方向から比較する。列は向き、行は指定したイベントの順。
import { send } from '../client.mjs';

async function compare(events) {
  if (!events.length || events.length > 8) throw new Error('戦闘のイベントを1〜8件指定してください。例 parry hit combo3');
  const steps = events.map((event, index) => ({
    cmd: 'compare', event, occurrence: events.slice(0, index + 1).filter(name => name === event).length,
    angles: 8, expect: { heroVisible: true, minEnemies: 1, unobstructed: true, maxEnemyOverlap: 0 },
  }));
  // 比較の途中でシーンやカメラが切り替わらないように、一つの batch で撮る。
  const batch = await send({ cmd: 'batch', steps });
  if (!batch.results) throw new Error(batch.error);
  const rows = batch.results.map((r, i) => ({
    event: events[i], occurrence: steps[i].occurrence, time: r.time, id: r.id, sheet: r.sheet,
  }));
  for (const [i, r] of batch.results.entries()) {
    if (!r.success || r.candidates.length !== 8) {
      const reason = r.error ?? r.omitted?.[0]?.reason ?? r.candidates?.[0]?.errors[0] ?? '8方向を比較できませんでした';
      return { success: false, rows, error: `${i + 1}行目の ${events[i]} で比較を中止しました。${reason}` };
    }
  }
  const ids = batch.results.flatMap(r => r.candidates.map(c => c.id));
  const grid = await send({ cmd: 'sheet', ids, columns: 8 });
  if (!grid.success) return { success: false, rows, error: grid.error };
  const columns = batch.results[0].candidates.map(({ angle }, i) => {
    const shots = batch.results.map(r => r.candidates[i]);
    const ok = shots.every(c => c.ok);
    return { angle, ok, pick: ok ? grid.candidates[i].id : undefined,
      minEnemies: Math.min(...shots.map(c => c.visibleEnemies)),
      warningRows: shots.flatMap((c, j) => c.warnings.length ? [j + 1] : []) };
  });
  const success = columns.some(c => c.ok);
  return { success, id: grid.id, sheet: grid.sheet, rows, columns,
    error: success ? undefined : '全時点の検証に合格した方向がありません。比較画像の CHECK と各行の検証結果を確認してください' };
}

try {
  const result = await compare(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if (!result.success) process.exitCode = 1;
} catch (error) {
  const message = ['ENOENT', 'ECONNREFUSED'].includes(error.code) ? '先に capture start を実行してください' : error.message;
  console.log(JSON.stringify({ success: false, error: message }));
  process.exitCode = 1;
}
