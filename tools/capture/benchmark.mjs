// 使い始めの一回と同じ場面での再撮影を分ける。済んだ素材を読む時間は実写の時間に数えない。
import { availableParallelism, cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { createTake, finishTake, hash, readTake } from './files.mjs';
import { options, range, ticks } from './plan.mjs';

function median(values) {
  const x = [...values].sort((a, b) => a - b);
  return (x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2;
}

async function stress(rt, n, tick) {
  const cdp = await rt.page.context().newCDPSession(rt.page);
  const samples = [], times = [], pixels = new Set();
  const sample = async i => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    samples.push({ i, usedSize, backingStorageSize, nodeRss: process.memoryUsage().rss });
  };
  try {
    const start = performance.now();
    const interval = Math.max(1, Math.ceil(n / 10));
    let expected;
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      if (!await rt.call('restore', '@benchmark')) throw new Error('繰り返し試験の保存点が失われました');
      const f = await rt.call('frame', tick, 'png');
      if (!f.image || !f.meta.ready) throw new Error(`${i + 1} 回目の描画に失敗しました`);
      pixels.add(hash(Buffer.from(f.image, 'base64')));
      const digest = await rt.call('digest');
      expected ??= digest;
      if (digest !== expected) throw new Error(`${i + 1} 回目の再生結果が最初と異なります`);
      times.push(performance.now() - t);
      if (!i || (i + 1) % interval === 0 || i + 1 === n) await sample(i + 1);
    }
    const span = Math.max(1, Math.floor(n / 5));
    return { n, samples, distinctPng: pixels.size, digest: expected, totalMs: performance.now() - start,
      firstMs: median(times.slice(0, span)), lastMs: median(times.slice(-span)), medianMs: median(times) };
  } finally { await cdp.detach(); }
}

export async function benchmark(rt, run, args, load) {
  const repeat = range(args.repeat ?? 3, 'repeat', 1, 20, true);
  const n = range(args.stress ?? 0, 'stress', 0, 2000, true);
  const recipe = await rt.call('recipe');
  const { scene } = recipe;
  if (['choose', 'title'].includes(scene.preset)) throw new Error('benchmark には clash など風景や人物の場面を指定してください');
  const seconds = Math.min(3, scene.duration);
  const middle = Math.floor(seconds * 15 / 2) / 15;
  const take = { ...createTake('benchmark'), source: rt.version, recipe, args, boot: rt.timing, load, trials: [],
    platform: { ...rt.platform, os: process.platform, node: process.version, cpu: cpus()[0]?.model,
      cores: availableParallelism(), ram: totalmem(), lpThreads: process.env.LP_NUM_THREADS } };
  const output = options('still', {}, scene);
  await rt.configure(output);
  await rt.call('seek', 0);
  const measure = async (name, trial, fn) => {
    const start = performance.now();
    const result = await fn();
    const ms = performance.now() - start;
    if (result?.success === false) throw new Error(`${name} の試験に失敗しました。 ${JSON.stringify(result.validation ?? result.error)}`);
    const row = { name, trial, ms };
    if (result?.id) {
      const item = readTake(result.id);
      Object.assign(row, { id: result.id, timing: item.timing, bytes: item.files.reduce((n, f) => n + f.bytes, 0),
        digest: item.digest, counts: result.counts, cacheHit: result.cacheHit });
    } else if (name !== 'inspect' && name !== 'camera') row.detail = result;
    take.trials.push(row);
    return result;
  };
  // 初回描画にはシェーダーの準備が含まれる。二回目以降に混ぜない。
  await measure('first', 0, () => run({ cmd: 'still', fresh: true }));
  for (let i = 1; i <= repeat; i++) {
    const test = (name, fn) => measure(name, i, fn);
    await test('reuse', () => run({ cmd: 'load', scene }));
    await test('inspect', () => run({ cmd: 'inspect' }));
    await test('camera', () => run({ cmd: 'camera', angle: 292.5 }));
    await rt.call('setCamera', recipe.camera, true);
    await test('still', () => run({ cmd: 'still', fresh: true }));
    await test('cached', () => run({ cmd: 'still' }));
    await test('three', () => run({ cmd: 'still', stills: 3, duration: seconds, fresh: true }));
    await test('compare', () => run({ cmd: 'compare', angles: 8, time: middle }));
    const peak = await test('find', () => run({ cmd: 'find', peak: true, minEnemies: 0, seconds }));
    await rt.call('seek', ticks(middle));
    await test('save', () => rt.call('save', '@benchmark'));
    await rt.call('seek', ticks(seconds));
    await test('restore', () => rt.call('restore', '@benchmark'));
    await test('profile', () => rt.call('profile'));
    await rt.call('seek', 0);
    const movie = async (name, cmd, angle) => {
      const result = await test(name, () => run({ cmd, time: 0, duration: seconds, fresh: true, ...(angle != null && { angle }) }));
      if (result.digest !== peak.endDigest) throw new Error(`${name} で描画なしの再生と結果が異なります`);
    };
    if (args.videos) {
      await movie('preview', 'preview');
      await movie('retake', 'preview', 22.5);
    }
    if (args.production) await movie('render', 'render');
    await rt.configure(output);
  }
  if (n) take.stress = await stress(rt, n, ticks(seconds));
  await rt.call('seek', 0);
  const names = [...new Set(take.trials.map(r => r.name))];
  take.medianMs = Object.fromEntries(names.map(name => [name, median(take.trials.filter(r => r.name === name).map(r => r.ms))]));
  finishTake(take);
  return { id: take.id, scene: scene.name, repeat, seconds, boot: take.boot, load, medianMs: take.medianMs,
    stress: take.stress, manifest: join(take.dir, 'manifest.json') };
}
