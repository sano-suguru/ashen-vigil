// 起動中の撮影環境で以前の静止画や本番動画を順に再撮影する。元の素材は残す。
import { isDeepStrictEqual } from 'node:util';
import { send } from '../client.mjs';
import { readTake } from '../files.mjs';

function events(take) {
  return [...(take.leadEvents ?? []), ...take.events, ...(take.tailEvents ?? [])].filter(e => !e.setup && !e.abstract);
}

function nearest(take, tick) {
  return take.frames.reduce((a, b) => Math.abs(a.tick - tick) <= Math.abs(b.tick - tick) ? a : b);
}

async function retake(original) {
  const old = readTake(original);
  if (!old.plan || !old.frames?.length) throw new Error('静止画・試写・本番・連番の ID を指定してください');
  const r = await send({ cmd: 'replay', id: original, ...(old.kind !== 'still' && { as: 'preview' }) });
  if (!r.id) throw new Error(r.error ?? '撮り直せませんでした');
  const now = readTake(r.id);
  // fps が異なる場合も、シミュレーション時刻が最も近いフレーム同士を並べる。
  const tick = old.focus?.tick ?? old.frames[Math.floor(old.frames.length / 2)].tick;
  const b = nearest(now, tick), a = nearest(old, b.tick);
  const times = take => events(take).map(e => [e.type, e.tick]);
  return {
    original, id: r.id, scene: r.scene, success: r.success, sourceChanged: r.sourceChanged, same: r.same,
    sameTimes: isDeepStrictEqual(times(old), times(now)), sameEvents: isDeepStrictEqual(events(old), events(now)),
    pair: [original + '@' + a.index, r.id + '@' + b.index], ticks: [a.tick, b.tick], validation: r.validation,
  };
}

const ids = [...new Set(process.argv.slice(2))];
const results = [], sheets = [];
const message = e => ['ENOENT', 'ECONNREFUSED'].includes(e.code) ? '先に capture start を実行してください' : e.message;
if (!ids.length || ids.length > 32) {
  console.log(JSON.stringify({ success: false, error: '撮影 ID を空白で区切って1〜32件指定してください' }));
  process.exitCode = 1;
} else {
  for (const original of ids) {
    try { results.push(await retake(original)); }
    catch (error) { results.push({ original, success: false, error: message(error) }); }
  }
  const pairs = results.filter(r => r.pair);
  for (let i = 0; i < pairs.length; i += 4) {
    const group = pairs.slice(i, i + 4);
    try {
      const r = await send({ cmd: 'sheet', ids: group.flatMap(row => row.pair) });
      if (!r.success) throw new Error(r.error);
      sheets.push({ id: r.id, sheet: r.sheet, originals: group.map(row => row.original) });
    } catch (error) {
      sheets.push({ error: message(error), originals: group.map(row => row.original) });
    }
  }
  const success = results.every(row => row.success) && sheets.every(row => row.sheet);
  console.log(JSON.stringify({ success, results, sheets }));
  if (!success) process.exitCode = 1;
}
