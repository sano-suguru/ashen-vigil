// 起動済みの Studio に CLI と同形式の JSON コマンドを送る。ゲームの操作には Runtime.call を使う。
import { join } from 'node:path';
import { Runtime } from './runtime.mjs';
import { cameraArgs, describe, subset, validate } from './commands.mjs';
import { villages } from './villages.mjs';
import { cacheInfo, hash, history, json, merge, prune, readTake, saveFile, sceneOf, scenes, selected, sourceVersion, writeJson } from './files.mjs';
import { bookmark, checkEvent, compare, find, loadVariant, locate, search, survey, visit } from './explore.mjs';
import { HZ, matchEvents, options, range, schedule, ticks } from './plan.mjs';
import { record, takeStats } from './record.mjs';
import { requireLocation, verify } from './verify.mjs';
import { makeSheet } from './sheet.mjs';

export function timings(start, scene, args, fps, movie, found) {
  if (args.times) {
    if (args.event || args.time != null || args.stills || args.every || args.duration || args.end) throw new Error('times は単独で指定してください');
    const samples = args.times.map(v => ticks(range(v, 'times', 0, 600)));
    if (samples.some((t, i) => i && t <= samples[i - 1])) throw new Error('times は撮影時刻の早い順に指定してください');
    return { samples, startTick: samples[0], stopTick: samples.at(-1) };
  }
  let end = args.end, duration = args.duration;
  if (found) {
    const before = range(args.before ?? (movie ? 1 : 0), 'before', 0, 600);
    start = Math.max(0, found.time - before);
    if (args.after != null || movie && end == null && duration == null) end = found.time + range(args.after ?? 2, 'after', 0, 600);
    else if (!movie && before && end == null && duration == null) end = found.time;
  }
  if (!movie && args.stills == null && args.every == null && end == null && duration == null) {
    const tick = ticks(start);
    return { samples: [tick], startTick: tick, stopTick: tick };
  }
  if (end == null && duration == null) end = scene.duration;
  const plan = schedule({ start, duration, end, fps, speed: args.speed, every: args.every, stills: movie ? undefined : args.stills ?? 3 });
  if (found) {
    if (found.tick < plan.startTick || found.tick > plan.stopTick) throw new Error('指定したイベントが撮影区間に含まれません。before と duration を確認してください');
    // 再生速度にかかわらず、イベント発生時の tick を撮影対象に含める。
    const nearest = plan.samples.reduce((a, b) => Math.abs(a - found.tick) <= Math.abs(b - found.tick) ? a : b);
    const at = nearest < found.tick ? plan.samples.lastIndexOf(nearest) : plan.samples.indexOf(nearest);
    plan.samples[at] = found.tick;
  }
  return plan;
}

async function shoot(rt, args, output) {
  const original = await rt.call('recipe');
  const kind = args.cmd;
  output ??= options(kind, args, original.scene);
  requireLocation(args.event, original.scene.expect, args.expect);
  const found = args.event ? await locate(rt, args) : undefined;
  const movie = kind !== 'still';
  const plan = timings(args.time ?? original.time, original.scene, args, output.fps, movie, found);
  const { scene, camera } = original;
  const expect = { ...scene.expect, ...args.expect };
  // 静止画では、シーン全体に対する events と deathAt を明示した場合だけ検証する。
  if (!movie) {
    if (args.expect?.events == null) delete expect.events;
    if (args.expect?.deathAt == null) delete expect.deathAt;
  }
  if (found) expect.events = [...new Set([...(expect.events ?? []), found.type])];
  await rt.call('validate', scene, args.expect);
  const recipe = { scene, camera, tick: plan.startTick, time: plan.startTick / HZ };
  const cards = ['choose', 'title'].includes(scene.preset) ? (await import('../trailer/cards.mjs')).cards : undefined;
  const range = subset(args, 'time event before after occurrence duration end speed times every stills');
  if (range.time == null && !range.event && !range.times) range.time = original.time;
  return record(rt, { kind, recipe, plan, output, expect, range, focus: found, fresh: args.fresh, cards });
}

// 再探索を省くため、撮影区間と入力を再利用し、カメラや出力設定だけを変更する。
export function recapture(take, args) {
  if (!take.plan) throw new Error('画像か動画の ID を指定してください。候補は pick で選びます');
  const kind = args.as ?? take.kind;
  if (!['preview', 'render', 'frames', 'still'].includes(kind) || (kind === 'still') !== (take.kind === 'still')) {
    throw new Error('動画・連番の撮り直しは --as preview、render、frames から選びます。静止画には --full が使えます');
  }
  const { recipe, output: old, range, focus } = take;
  const change = kind !== take.kind;
  const output = options(kind, { hud: old.hud, fx: old.fx,
    ...(!change && { fps: old.fps, crf: old.crf, size: args.full ? undefined : `${old.width}x${old.height}` }), ...args }, recipe.scene);
  let plan = take.plan;
  if (output.fps !== old.fps) {
    if (!range) throw new Error('元の撮影に速度の記録がありません。元の fps で撮り直してください');
    plan = timings(range.time ?? recipe.time, recipe.scene, range, output.fps, kind !== 'still', focus);
    if (plan.startTick !== take.plan.startTick || plan.stopTick !== take.plan.stopTick) throw new Error('撮影の時刻が前回と一致しません');
  }
  return { kind, recipe, plan, output, range, focus, expect: { ...take.expect, ...args.expect }, replayOf: take.id };
}

function exportRecipe(id) {
  const take = readTake(id);
  if (!take.range || !take.plan) throw new Error('区間情報のある画像や動画の ID を指定してください');
  const { width, height, fx, hud, fps, crf } = take.output;
  const { scene, camera } = take.recipe;
  const steps = [{ cmd: 'load', scene }];
  // advance や find でシーンの長さを超えた場合は、対象イベントの発生時刻まで seek して履歴を再生成する。
  if (take.focus?.tick > ticks(scene.duration)) steps.push({ cmd: 'seek', time: take.focus.tick / HZ });
  steps.push({ cmd: take.kind, camera, size: `${width}x${height}`, fx, hud, fps,
    ...(crf != null && { crf }), ...take.range, expect: take.expect });
  return { steps };
}

async function restore(rt, saved, key) {
  const { source, recipe, digest, version } = saved;
  if (version !== 1 || !recipe) throw new Error('保存形式が異なります。シーンの JSON から load してください');
  await rt.call('validate', recipe.scene, undefined, recipe.camera);
  const start = performance.now();
  const local = key && source === rt.version && await rt.call('restore', key);
  const reused = local && hash(subset(local, 'scene camera tick time')) === hash(recipe);
  if (!reused) await visit(rt, recipe);
  const actual = await rt.call('digest');
  if (source === rt.version && digest && actual !== digest) throw new Error('復元した戦闘の状態が保存時と異なります。reset 後に条件から再生してください');
  return { ...await rt.call('recipe'), mode: reused ? 'memory' : 'replay', sourceChanged: source !== rt.version,
    same: digest ? actual === digest : undefined, digest: actual, restoreMs: performance.now() - start };
}

export async function metadata(args, signal) {
  switch (args.cmd) {
    case 'scenes': return args.scene ? describe(args) : { scenes: scenes() };
    case 'help': return describe(args);
    case 'recipe': return args.id ? exportRecipe(args.id) : undefined;
    case 'history': return history(args);
    case 'sheet': return makeSheet(args, signal);
    case 'verify': {
      const result = await verify(args.id, signal);
      return { success: result.ok, ...result };
    }
    case 'analyze': {
      const take = readTake(args.id);
      if (!take.frames?.length) throw new Error('画像または動画の ID を指定してください');
      const sample = take.frames.filter((_, i) => i % Math.max(1, Math.ceil(take.frames.length / (args.limit ?? 4))) === 0);
      return { id: take.id, recipe: take.recipe, output: take.output, ...takeStats(take), frames: sample,
        validation: take.validation, manifest: join(take.dir, 'manifest.json') };
    }
  }
}

export class Studio {
  constructor(runtime) { this.runtime = runtime; }
  static async open() { return new Studio(await new Runtime().open()); }
  async close() { await this.runtime.close(); }

  async run(request) {
    if (this.busy) throw new Error(`${this.busy} を実行中です。一度に一つずつ実行するか batch を使ってください`);
    const args = validate(request);
    this.busy = args.cmd;
    try {
      if (args.cmd !== 'status' && this.runtime.version !== sourceVersion()) {
        throw new Error('ゲーム・アセット・撮影コードが変更されました。start で新しい版を起動して restore してください');
      }
      return await this.#runStep(args);
    } finally { this.busy = null; }
  }

  async #runStep(request) {
    const start = performance.now();
    const result = await this.#execute(request);
    return { success: true, ...result, elapsedMs: Math.round((performance.now() - start) * 10) / 10 };
  }

  async #execute(args) {
    const rt = this.runtime;
    const local = await metadata(args, rt.signal);
    if (local) return local;
    const { cmd } = args;
    switch (cmd) {
      case 'status': return { ...await rt.call('info'), source: rt.version, platform: rt.platform, timing: rt.timing };
      case 'batch': {
        const results = [];
        for (const step of args.steps) {
          try { results.push(await this.#runStep(step)); }
          catch (error) { results.push({ success: false, error: error.message }); }
          if (!results.at(-1).success) return { success: false, failed: results.length - 1, results };
        }
        return { results };
      }
      case 'recipe': return rt.call('recipe');
      case 'catalog': return rt.call('catalog');
      case 'validate': {
        const scene = merge(sceneOf(args.scene), args.set ?? {});
        if (args.seed != null) scene.seed = args.seed;
        await rt.call('validate', scene, args.expect, args.camera);
        return { scene: scene.name, valid: true };
      }
      case 'prune': return prune(args);
      case 'cache':
        if (args.clear) await rt.call('clear');
        return { ...cacheInfo(args), villages: villages(args.clear), memory: await rt.call('info') };
      case 'inspect': return rt.call('inspect', subset(args, 'target visible job limit'));
      case 'pause': return rt.call('pause');
      case 'resume': return rt.call('resume', args.seconds ?? 60, args.repeat, args.speed);
      case 'events': {
        checkEvent(rt, args.event);
        checkEvent(rt, args.then);
        const events = matchEvents(await rt.call('events'), args);
        return { count: events.length, events: events.slice(0, args.limit ?? 20) };
      }
    }
    const info = await rt.call('pause');
    // シーンを切り替える前に時刻と構図を含む再生条件を保存し、例外発生時に復元する。
    // 素材の検証に失敗した場合（success: false）は、原因を調べられるように撮影したシーンを維持する。
    const switching = args.scene != null || args.seed != null || args.set || args.scenes || ['pick', 'restore', 'replay'].includes(cmd);
    const previous = switching && info.scene && !info.playError && await rt.call('recipe');
    try { return await this.#operate(args); }
    catch (error) {
      if (previous && rt.healthy) await visit(rt, previous);
      throw error;
    }
  }

  async #operate(args) {
    const rt = this.runtime, { cmd } = args;
    if (cmd === 'save') {
      const path = saveFile(args.name);
      const { saveMs, ...recipe } = await rt.call('save', args.name);
      const digest = await rt.call('digest');
      writeJson(path, { version: 1, recipe, digest, source: rt.version });
      return { name: args.name, path, saveMs, digest, time: recipe.time };
    }
    if (cmd === 'restore') return restore(rt, json(saveFile(args.name)), args.name);
    if (cmd === 'pick') {
      const candidate = selected(args.id);
      const take = readTake(args.id.split('-')[0]);
      const result = await restore(rt, { ...candidate, source: candidate.source ?? take.source, version: take.version });
      return { ...result, candidate: args.id, found: candidate.found, validation: candidate.validation };
    }
    if (cmd === 'replay') {
      const take = readTake(args.id);
      const job = recapture(take, args);
      requireLocation(job.focus?.type, job.expect);
      await rt.call('validate', job.recipe.scene, job.expect, job.recipe.camera);
      await visit(rt, job.recipe);
      const cards = ['choose', 'title'].includes(job.recipe.scene.preset) ? (await import('../trailer/cards.mjs')).cards : undefined;
      const sourceChanged = rt.version !== take.source;
      const result = await bookmark(rt, async () => {
        const patch = cameraArgs(args);
        if (Object.keys(patch).length) await rt.call('setCamera', patch);
        return record(rt, { ...job, recipe: await rt.call('recipe'), fresh: true, cards,
          expectedDigest: sourceChanged ? undefined : take.digest });
      });
      return { ...result, sourceChanged, same: result.digest === take.digest };
    }
    const shooting = ['still', 'preview', 'render', 'frames'].includes(cmd);
    let load, output;
    const source = args.scene;
    const auto = source == null && cmd !== 'edit' && (args.seed != null || args.set || ['survey', 'benchmark'].includes(cmd))
      && !(await rt.call('info')).scene;
    if (source != null || args.seed != null || args.set || cmd === 'load' || auto) {
      const current = source == null && cmd !== 'load' && !auto && await rt.call('recipe');
      const base = source != null ? sceneOf(source) : current ? current.scene :
        cmd === 'benchmark' ? sceneOf('clash') : { name: 'world', duration: 5 };
      const scene = merge(base, args.set ?? {});
      if (args.seed != null) scene.seed = args.seed;
      // 調整中の時刻と構図を維持するため、シーンを切り替える前に出力形式を検証する。
      if (shooting || cmd === 'compare') output = options(cmd, args, scene);
      const previousBase = current && await rt.call('baseCamera');
      load = await loadVariant(rt, scene, args.set, current, previousBase);
      if (cmd === 'load' || cmd === 'edit') return load;
    }
    if (cmd === 'compare') return compare(rt, args);
    const recipe = await rt.call('recipe');
    if (cmd === 'camera') return rt.call('setCamera', cameraArgs(args));
    if (cmd === 'seek') return rt.call('seek', ticks(range(args.time, 'time', 0, 600)));
    if (cmd === 'advance' || cmd === 'step') {
      const delta = cmd === 'step' ? range(args.frames ?? 1, 'frames', 1, 36000, true) : ticks(args.seconds ?? (args.until ? 10 : 1));
      const result = await rt.call('seek', recipe.tick + delta, { until: args.until });
      return args.until && !result.found ? { ...result, success: false, error: '指定区間にイベントがありません' } : result;
    }
    if (cmd === 'find') return find(rt, args);
    if (cmd === 'benchmark') return (await import('./benchmark.mjs')).benchmark(rt, step => this.#runStep(validate(step)), args, load);
    if (cmd === 'survey' && !args.seeds && !args.thumbnails) return survey(rt, args);
    if (cmd === 'search') return bookmark(rt, () => search(rt, args));
    if (cmd === 'survey') return bookmark(rt, () => survey(rt, args));
    if (shooting) {
      const patch = cameraArgs(args);
      const moved = Object.keys(patch).length > 0;
      const run = async () => {
        if (moved) await rt.call('setCamera', patch);
        return shoot(rt, args, output);
      };
      // 現在の時刻と構図で静止画を 1 枚撮る場合は、チェックポイントの作成を省く。
      const single = cmd === 'still' && !moved && ['event', 'time', 'times', 'stills', 'every', 'duration', 'end'].every(k => args[k] == null);
      return single ? run() : bookmark(rt, run);
    }
    throw new Error(`${cmd} は常駐プロセスの CLI で実行してください`);
  }
}
