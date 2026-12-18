// シミュレーションはゲーム側で実行し、ブラウザが返すフレームをメモリから直接 ffmpeg に渡す。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { finished } from 'node:stream/promises';
import { analyze, fileInfo, validation } from './verify.mjs';
import { cached, createTake, finishTake, hash, sourceVersion, writeJson } from './files.mjs';
import { summarize } from './plan.mjs';

function encoder(path, { width, height, format, fps, crf }, preview, signal) {
  const input = format === 'rgba'
    ? ['-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0', '-vf', 'vflip']
    : ['-f', 'image2pipe', '-framerate', String(fps), '-c:v', format === 'jpeg' ? 'mjpeg' : 'png', '-i', 'pipe:0'];
  const ff = spawn('ffmpeg', [
    '-nostdin', '-v', 'error', '-xerror', ...input, '-an', '-c:v', 'libx264',
    '-threads', '3', '-preset', preview ? 'veryfast' : 'medium', '-crf', String(crf),
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path,
  ], { stdio: ['pipe', 'ignore', 'pipe'], signal, killSignal: 'SIGKILL' });
  let error = '';
  ff.stderr.setEncoding('utf8').on('data', chunk => { error = (error + chunk).slice(-4000); });
  const done = once(ff, 'close').catch(e => { error = e.message; return [-1]; });
  const writing = finished(ff.stdin).catch(e => { error ||= e.message; });
  return {
    async feed(data) {
      if (error || ff.stdin.destroyed) throw new Error(`ffmpeg が止まりました。 ${error}`);
      if (!ff.stdin.write(data)) await Promise.race([once(ff.stdin, 'drain'), writing]);
    },
    async close(cancel) {
      if (cancel) ff.kill();
      ff.stdin.end();
      const [code] = await done;
      await writing;
      if (!cancel && (code !== 0 || error)) throw new Error(`ffmpeg が失敗しました（${code}）。 ${error}`);
    },
  };
}

// analyze でフレームを間引く前に集計する。重なる敵が最も多いフレームは sheet --ids ID@index で確認できる。
export function takeStats(take) {
  let overlapPeak;
  for (const { index, tick, enemyOverlap } of take.frames) {
    if (enemyOverlap > (overlapPeak?.count ?? 0)) overlapPeak = { index, tick, count: enemyOverlap };
  }
  return {
    counts: summarize(take.events), overlapPeak, eventView: take.eventView,
    beforeFirstFrame: take.leadEvents && summarize(take.leadEvents),
    afterLastFrame: take.tailEvents && summarize(take.tailEvents),
  };
}

export function summary(take, cacheHit = false) {
  const { id, frames, recipe, validation, dir, kind } = take;
  const { width, height, fps } = take.output;
  const movie = ['preview', 'render'].includes(kind);
  const samples = frames.length === 1 ? frames : [frames[0], frames.at(-1)];
  return {
    success: validation.ok, id, scene: recipe.scene.name, kind, cacheHit, count: frames.length, size: [width, height],
    fps: movie ? fps : undefined, duration: movie ? frames.length / fps : undefined,
    times: samples.map(f => f.time), visibleEnemies: samples.map(f => f.visibleEnemies), heroVisible: samples.map(f => f.heroVisible),
    subjects: take.expect?.clearSubject ? samples.map(f => f.subject) : undefined,
    ...takeStats(take), digest: take.digest, validation, output: join(dir, take.files[0].name),
    sheet: take.sheet ? join(dir, take.sheet) : undefined, manifest: join(dir, 'manifest.json'),
    timing: cacheHit ? undefined : take.timing,
  };
}

export function startTiming() {
  return { steps: 0, advanceMs: 0, prepareMs: 0, drawMs: 0, encodeMs: 0, chunksBaked: 0, modelsBaked: 0,
    captureMs: 0, transportMs: 0, diskMs: 0, feedMs: 0, flushMs: 0, verifyMs: 0 };
}

/** 文字を含むゲーム UI も撮影するときはページ全体を、それ以外は Canvas だけを取得する。 */
export async function readFrame(rt, tick, output, timing, subject, cards) {
  const start = performance.now();
  const frame = output.format === 'rgba'
    ? await rt.pixels.read(rt.page, tick, output, subject)
    : await rt.call('frame', tick, output.format, subject);
  rt.check();
  const end = performance.now();
  const { meta, image, ...times } = frame;
  for (const key of Object.keys(times)) timing[key] += times[key];
  timing.transportMs += Math.max(0, end - start - times.advanceMs - times.prepareMs - times.drawMs - times.encodeMs - (times.captureMs ?? 0));
  let data;
  if (output.format === 'page') {
    if (cards) await cards(tick);
    data = await rt.page.screenshot({ type: 'png', animations: 'disabled' });
    rt.check();
  } else if (output.format === 'rgba') {
    data = image;
  } else {
    if (!image) throw new Error('描画面から画像を取り出せませんでした。解像度を確認してください');
    data = Buffer.from(image, 'base64');
  }
  timing.captureMs += performance.now() - end;
  return { data, meta };
}

export function saveImage(take, name, data) {
  const start = performance.now();
  writeFileSync(join(take.dir, name), data, { flag: 'wx' });
  take.timing.diskMs += performance.now() - start;
  take.files.push({ name, hash: hash(data), bytes: data.length });
}

export async function inspectMedia(take, signal) {
  const start = performance.now();
  const sheet = take.frames.length > 1;
  const stats = await analyze(take, sheet, signal);
  take.validation = validation(take, stats);
  if (sheet) {
    // 不採用の候補が混じる場合だけ、保存済みの静止画から判定入りの比較画像を作り直す。
    if (take.kind === 'compare' && take.validation.approved < stats.length) await analyze(take, true, signal);
    take.sheet = 'sheet.png';
    take.files.push(fileInfo(take.dir, take.sheet));
  }
  for (const [i, stat] of stats.entries()) take.frames[i].image = stat;
  take.timing.verifyMs += performance.now() - start;
}

export async function record(rt, { kind, recipe, plan, output, expect, fresh, cards, range, focus, replayOf, expectedDigest }) {
  const start = performance.now();
  const video = kind === 'render' || kind === 'preview';
  const platform = video ? rt.moviePlatform() : rt.platform;
  const key = hash({ source: rt.version, platform, kind, recipe, plan, output, expect, range, focus });
  const existing = !fresh && cached(key);
  if (existing) {
    // キャッシュを使った後の inspect や find --peak でも、再撮影時と同じ画角を使う。
    await rt.configure({ ...output, hud: false });
    return summary(existing, true);
  }

  const take = { ...createTake(kind), source: rt.version, platform, key, recipe, plan, output, expect, range, focus, replayOf, expectedDigest,
    files: [], frames: [], timing: startTiming() };
  const { dir, timing } = take;
  const movie = video ? encoder(join(dir, 'clip.mp4'), output, kind === 'preview', rt.signal) : null;
  let overlay, closed = false;
  try {
    await rt.configure(output);
    if (cards) overlay = await cards(rt.page, recipe.scene);
    let previous;
    for (let i = 0; i < plan.samples.length; i++) {
      const tick = plan.samples[i];
      // スロー再生で同じ tick が続く場合は、描画済みのフレームを再利用する。
      const next = tick === previous?.meta.tick ? previous : await readFrame(rt, tick, output, timing, expect.clearSubject, overlay?.show);
      previous = next;
      take.frames.push({ ...next.meta, index: i });
      if (focus?.tick === tick && tick !== plan.samples[i - 1]) {
        take.eventView = await rt.call('eventView', focus.type, range?.occurrence ?? 1);
      }
      if (movie) {
        const t = performance.now();
        await movie.feed(next.data);
        timing.feedMs += performance.now() - t;
      } else saveImage(take, String(i).padStart(4, '0') + '.png', next.data);
    }
    if (movie) {
      const t = performance.now();
      await movie.close(false);
      closed = true;
      timing.flushMs = performance.now() - t;
      take.files.push(fileInfo(dir, 'clip.mp4'));
    }
    const end = await rt.call('seek', plan.stopTick);
    timing.advanceMs += end.advanceMs;
    timing.steps += end.steps;
    take.digest = await rt.call('digest');
    const events = await rt.call('events');
    const first = plan.samples[0], last = plan.samples.at(-1);
    // イベント発生時に撮影を開始しても、発生順はシーンの先頭から数える。
    if (focus) take.priorOccurrences = events.filter(e => !e.abstract && !e.setup && e.type === focus.type && e.tick < first).length;
    take.events = events.filter(e => e.tick >= first && e.tick <= last);
    // 指定区間内でも、先頭フレームより前と最終フレームより後のイベントは検証対象から除く。
    const lead = events.filter(e => e.tick >= plan.startTick && e.tick < first);
    const tail = events.filter(e => e.tick > last && e.tick < plan.stopTick);
    if (lead.length) take.leadEvents = lead;
    if (tail.length) take.tailEvents = tail;
    await inspectMedia(take, rt.signal);
    if (rt.version !== sourceVersion()) throw new Error('撮影中にコードが変わりました。start で新しい版を起動してください');
    timing.totalMs = performance.now() - start;
    finishTake(take, key);
    return summary(take);
  } catch (error) {
    writeJson(join(dir, 'failed.json'), { message: error.message, source: take.source, kind, recipe, plan, output, timing, errors: rt.errors });
    throw error;
  } finally {
    if (movie && !closed) await movie.close(true);
    await overlay?.close();
    if (output.hud && rt.healthy) await rt.call('hideUi');
  }
}
