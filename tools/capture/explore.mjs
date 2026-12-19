// 候補ごとに ID と撮影条件を保存する。pick で候補 ID を指定すれば、入力を再探索せずに再現できる。
import { join } from 'node:path';
import { cameraArgs, subset } from './commands.mjs';
import { createTake, finishTake, hash, merge, object, sceneOf } from './files.mjs';
import { HZ, highlight, matchEvents, options, range, summarize, ticks } from './plan.mjs';
import { inspectMedia, readFrame, saveImage, startTiming } from './record.mjs';
import { requireLocation } from './verify.mjs';

const candidateId = (take, i) => take.id + '-' + String(i + 1).padStart(2, '0');

export async function visit(rt, recipe) {
  const info = await rt.call('info');
  // 再生エラーが残っていると recipe が失敗するため、保存済みのシーンを直接読み込む。
  const current = info.scene && info.playError == null && await rt.call('recipe');
  if (!current || hash(current.scene) !== hash(recipe.scene)) await rt.call('load', recipe.scene);
  await rt.call('setCamera', recipe.camera, true);
  return rt.call('seek', recipe.tick);
}

// 時刻や装備だけを変更した場合は、調整済みのカメラ設定を引き継ぐ。
// シードやシーン既定のカメラ設定が変わった場合は、変更後の設定を使う。
export async function loadVariant(rt, scene, patch, previous, base) {
  const loaded = await rt.call('load', scene);
  if (!previous || Object.hasOwn(patch ?? {}, 'camera') ||
      (previous.scene.seed ?? 12345) !== (scene.seed ?? 12345) ||
      hash(base) !== hash(loaded.camera) || hash(previous.camera) === hash(loaded.camera)) return loaded;
  try {
    await rt.call('setCamera', previous.camera, true);
    return { ...loaded, camera: previous.camera };
  } catch (error) {
    // 変更後のシーンに追従対象が存在しない場合などは、編集前の状態を復元する。
    await visit(rt, previous);
    throw error;
  }
}

export async function bookmark(rt, work) {
  const previous = await rt.call('save', '@return');
  try { return await work(); }
  finally {
    if (rt.healthy) await rt.call('hideUi');
    if (rt.healthy && !await rt.call('restore', '@return')) await visit(rt, previous);
  }
}

export function checkEvent(rt, name) {
  if (name != null && !rt.capabilities.events.includes(name)) throw new Error(`未知のイベント「${name}」です。 ${rt.capabilities.events.join(', ')}`);
}

export async function locate(rt, args, optional = false, throughTick = 0) {
  checkEvent(rt, args.event);
  const at = range(args.occurrence ?? 1, 'occurrence', 1, 10000, true);
  const match = async () => matchEvents(await rt.call('events'), args)[at - 1];
  let found = await match();
  if (!found) {
    const { scene, tick } = await rt.call('recipe');
    const end = Math.max(ticks(scene.duration), throughTick);
    if (tick < end) await rt.call('seek', end);
    found = await match();
  }
  if (!found && !optional) throw new Error(`${args.event} が ${at} 回見つかりません。search で配置か入力を変えてください`);
  return found;
}

async function simulate(rt, args, deadline) {
  if (!args.event && !args.peak && !args.cluster) throw new Error('event、peak（敵の最多）、cluster（イベントの密度）のいずれかを指定してください');
  checkEvent(rt, args.event);
  checkEvent(rt, args.then);
  const recipe = await rt.call('recipe');
  const tick = ticks(args.seconds ?? recipe.scene.duration);
  await rt.call('seek', 0);
  const progress = await rt.call('seek', tick, { deadline, peak: !!args.peak });
  const events = await rt.call('events');
  const found = highlight(events, progress.peak, args);
  const endDigest = await rt.call('digest');
  const result = { found, counts: summarize(events), endDigest, endTick: progress.tick, advanceMs: progress.advanceMs, timedOut: progress.timedOut };
  if (found && !progress.timedOut) {
    await rt.call('seek', found.tick);
    result.recipe = await rt.call('recipe');
    result.digest = await rt.call('digest');
  }
  return result;
}

export async function find(rt, args) {
  const match = await simulate(rt, args, Date.now() + (args.maxMs ?? 30000));
  const { recipe, ...result } = match;
  return { ...result, success: !!recipe, error: match.timedOut ? '探索の時間を超えました' : recipe ? undefined : '指定区間に条件と一致するイベントがありません' };
}

export async function search(rt, args) {
  const previous = await rt.call('recipe'), base = await rt.call('baseCamera');
  const { scene } = previous;
  const take = { ...createTake('search'), source: rt.version, query: args, candidates: [] };
  const variants = args.variants ?? [{}], seeds = args.seeds ?? [scene.seed ?? 12345];
  const tries = range(args.tries ?? Math.min(variants.length * seeds.length, 100), 'tries', 1, 100, true);
  const deadline = Date.now() + (args.maxMs ?? 30000);
  let timedOut = false;
  for (const seed of seeds) {
    for (const patch of variants) {
      if (take.candidates.length >= tries || Date.now() >= deadline) { timedOut = Date.now() >= deadline; break; }
      const id = candidateId(take, take.candidates.length);
      const variant = merge({ ...scene, seed }, patch);
      await rt.call('validate', variant);
      try {
        await loadVariant(rt, variant, patch, previous, base);
        const result = await simulate(rt, args, deadline);
        take.candidates.push({ id, seed: variant.seed, patch, ...result });
        if (result.timedOut) { timedOut = true; break; }
      } catch (error) {
        if (!rt.healthy) throw error;
        take.candidates.push({ id, seed: variant.seed, patch, error: error.message });
      }
      if (args.first && take.candidates.at(-1).recipe) break;
    }
    if (timedOut || take.candidates.length >= tries || (args.first && take.candidates.at(-1)?.recipe)) break;
  }
  finishTake(take);
  const matches = take.candidates.filter(c => c.recipe);
  return { success: !!matches.length, id: take.id, attempts: take.candidates.length, timedOut, matches: matches.length,
    candidates: take.candidates.map(({ id, seed, counts, found, error, recipe }) => ({ id, seed, counts, found, error, selectable: !!recipe })),
    manifest: join(take.dir, 'manifest.json'), error: matches.length ? undefined : '一致する候補がありません。時間、入力、配置を確認してください' };
}

function compareList(recipe, args) {
  if (args.scenes) return args.scenes.map(name => ({ scene: sceneOf(name), patch: cameraArgs(args) }));
  const base = cameraArgs(args);
  const angles = args.angles ?? (base.angle != null || args.sizes || args.lights || args.weathers || args.variants ? [undefined] : 8);
  const rotations = Array.isArray(angles) ? angles : Array.from({ length: range(angles, 'angles', 1, 32, true) }, (_, i) => 22.5 + i * 360 / angles);
  const requests = [];
  for (const variant of args.variants ?? [{}]) for (const light of args.lights ?? [undefined]) for (const weather of args.weathers ?? [undefined]) {
    const { camera = {}, ...change } = object(variant, 'variants');
    if (light !== undefined) change.light = light;
    if (weather !== undefined) change.weather = weather;
    const scene = merge(recipe.scene, change);
    for (const frame of args.sizes ?? [undefined]) for (const angle of rotations) {
      const patch = { ...base, ...object(camera, 'camera') };
      if (frame !== undefined) patch.frame = frame;
      if (angle !== undefined) patch.angle = angle;
      requests.push({ scene, patch, keepCamera: Object.keys(change).every(key => ['light', 'weather', 'day', 'time', 'season'].includes(key)) });
      if (requests.length > 64) throw new Error('一度に比較できるのは64通りまでです。角度・場所・時刻を絞ってください');
    }
  }
  return requests;
}

function missing(rt, error, scene, index) {
  if (!error.missingSubject || !rt.healthy) throw error;
  return { index, scene: scene.name, reason: error.message };
}

// 1回の進行で同じシーンを最大8構図まで準備する。画像は1枚ずつ転送し、ブラウザにためない。
async function prepareGroup(rt, list, start, tick, base, timing) {
  const key = hash(list[start].scene);
  let end = start + 1;
  while (end < Math.min(start + 8, list.length) && hash(list[end].scene) === key) end++;
  if (end > start + 1) {
    try {
      await rt.call('prepareCameras', tick, base, list.slice(start, end).map(c => c.patch));
      timing.sharedSteps = (timing.sharedSteps ?? 0) + tick;
      return { start, end, shared: true };
    } catch (error) {
      // 単独で再試行し、被写体がいない構図だけを除外する。
      if (!error.missingSubject) throw error;
    }
  }
  return { start, end, shared: false };
}

async function shootCandidates(rt, args, list, take) {
  const { recipe, output } = take;
  let tick = args.time == null ? recipe.tick : ticks(args.time);
  await rt.configure(output);
  let current = recipe.scene, base = recipe.camera, eventChecked = false;
  let group;
  for (let i = take.omitted.length; i < list.length; i++) {
    const { scene, patch, place, keepCamera } = list[i];
    let frame;
    try {
      if (hash(scene) !== hash(current)) {
        const loaded = await rt.call('load', scene);
        base = keepCamera || hash(scene) === hash(recipe.scene) ? recipe.camera : loaded.camera;
        eventChecked = false;
        current = scene;
      }
      if (args.event && !eventChecked) {
        // 照明の変更などでイベント履歴が消えても、シーンの長さを超えて選んだ時点まで再探索する。
        tick = (await locate(rt, args, true, recipe.tick))?.tick;
        eventChecked = true;
        if (tick !== undefined) await rt.call('seek', 0);
      }
      if (tick === undefined) {
        take.omitted.push({ index: i, scene: scene.name, reason: `${args.event} が指定の回数だけ発生しませんでした` });
        continue;
      }
      // 煙やカメラ追従の再計算は readFrame の計測に含まれないため、setCamera の処理時間を別に計測する。
      const start = performance.now();
      try {
        if (tick > 0 && (!group || i >= group.end)) group = await prepareGroup(rt, list, i, tick, base, take.timing);
        if (group?.shared && i < group.end) await rt.call('useCamera', i - group.start);
        else await rt.call('setCamera', patch, false, base);
      } finally { take.timing.cameraMs += performance.now() - start; }
      const subject = args.expect?.clearSubject ?? (place ? undefined : scene.expect?.clearSubject);
      frame = await readFrame(rt, tick, output, take.timing, subject);
    } catch (error) {
      if (place) throw error;
      take.omitted.push(missing(rt, error, scene, i));
      continue;
    }
    const id = candidateId(take, take.candidates.length);
    saveImage(take, id + '.png', frame.data);
    take.frames.push({ ...frame.meta, id });
    const events = (await rt.call('events')).filter(e => e.tick === tick);
    const eventView = args.event && await rt.call('eventView', args.event, args.occurrence ?? 1);
    take.candidates.push({ id, index: i, place, recipe: await rt.call('recipe'), digest: await rt.call('digest'), events, eventView });
  }
}

export async function compare(rt, args, places) {
  const start = performance.now();
  const recipe = args.scenes ? undefined : await rt.call('recipe');
  const list = places ?? compareList(recipe, args);
  range(list.length, '比較枚数', 1, 64, true);
  for (const { scene, patch } of list) {
    if (scene.preset === 'choose' || scene.preset === 'title') throw new Error('題字・継承画面は still で撮ってください');
    await rt.call('validate', scene, args.expect, patch);
    requireLocation(args.event, args.expect, places ? undefined : scene.expect);
  }
  const output = options('compare', args, recipe?.scene ?? list[0].scene);
  const take = { ...createTake('compare'), recipe, output, source: rt.version, platform: rt.platform, events: [],
    frames: [], files: [], candidates: [], omitted: [], timing: { ...startTiming(), cameraMs: 0 }, expect: args.expect ?? {} };
  // 複数のシーンを指定した場合は、最初にロードできたシーンを比較後に復元する。
  if (args.scenes) for (const [i, { scene }] of list.entries()) {
    try {
      take.recipe = subset(await rt.call('load', scene), 'scene camera tick time');
      break;
    } catch (error) { take.omitted.push(missing(rt, error, scene, i)); }
  }
  if (take.recipe) {
    const shoot = () => shootCandidates(rt, args, list, take);
    // 下見ではシードの変更前に survey の呼び出し元がシーンを保存している。
    if (places) await shoot();
    else await bookmark(rt, shoot);
  }
  if (!take.frames.length) {
    finishTake(take);
    return { success: false, id: take.id, omitted: take.omitted, error: `撮影できる候補がありません。${take.omitted[0].reason}` };
  }
  if (args.columns) take.sheetColumns = args.columns;
  else if (!places && !args.scenes && !take.omitted.length) {
    // compareList の最内周から、値を複数指定した最初の項目を横に並べる。
    const group = [args.angles, args.sizes, args.weathers, args.lights]
      .map(v => Array.isArray(v) ? v.length : v).find(n => n > 1);
    if (group === 2 || group === 3) take.sheetColumns = group;
  }
  for (const [i, c] of take.candidates.entries()) {
    const { heroVisible, visibleEnemies, camera, enemyOverlap } = take.frames[i];
    const expect = { ...subset(c.place ? {} : c.recipe.scene.expect ?? {}, 'heroVisible clearSubject minSubjectMargin eventInFrame alive minEnemies maxEnemyOverlap maxOffset minHeight unobstructed'), ...args.expect };
    if (args.event) expect.events = [...new Set([...(expect.events ?? []), args.event])];
    Object.assign(c, { expect, heroVisible, visibleEnemies, enemyOverlap, angle: camera.angle, height: camera.frame });
  }
  await inspectMedia(take, rt.signal);
  for (const [i, c] of take.candidates.entries()) c.brightness = take.frames[i].image.mean;
  take.timing.totalMs = performance.now() - start;
  finishTake(take);
  return { success: take.validation.ok, id: take.id, time: take.frames.every(f => f.tick === take.frames[0].tick) ? take.frames[0].time : undefined, sheet: join(take.dir, take.sheet ?? take.files[0].name),
    manifest: join(take.dir, 'manifest.json'), timing: take.timing, approved: take.validation.approved, omitted: take.omitted,
    candidates: take.candidates.map(({ id, index, angle, place, height, brightness, visibleEnemies, heroVisible, enemyOverlap, eventView, validation, recipe: r }, i) =>
      ({ id, index, angle, place, settlement: r.scene.settlement, gate: r.scene.gate, time: r.time, frame: height, brightness, visibleEnemies, heroVisible, enemyOverlap, eventView, subject: take.frames[i].subject, covered: take.frames[i].hero.screen.covered, light: r.scene.light, weather: r.scene.weather,
        ok: validation.ok, warnings: validation.warnings, errors: validation.errors })) };
}

export async function survey(rt, args) {
  const { scene } = await rt.call('recipe');
  const seeds = args.seeds ?? [scene.seed ?? 12345];
  range(seeds.length, 'seeds', 1, 20, true);
  const request = subset(args, 'kind material minEnemies minBuildings limit offset');
  const candidates = [], places = [];
  for (const seed of seeds) {
    const variant = { ...scene, seed };
    if (seeds.length > 1 || seed !== (scene.seed ?? 12345)) await rt.call('load', variant);
    const found = await rt.call('survey', { limit: args.thumbnails ? 8 : 20, ...request });
    for (const p of found) {
      places.push({ ...p, seed });
      const patch = { x: p.x, y: p.y, keys: [], dx: 0, dy: 0, lag: 0, anchor: [0.5, 0.5],
        angle: args.angle ?? 22.5, frame: args.frame ?? Math.max(0.04, Math.min(0.16, 16 / p.r)) };
      // ゲーム内の時刻と戦闘に影響しないよう、サムネイルの照明だけを変更する。
      const view = args.light != null ? { ...variant, light: args.light } : variant;
      candidates.push({ scene: view, patch, place: p.id });
    }
  }
  if (!args.thumbnails || !places.length) return { places };
  const result = await compare(rt, { ...args, time: seeds.length === 1 && seeds[0] === (scene.seed ?? 12345)
    ? (await rt.call('recipe')).time : 0 }, candidates);
  return { ...result, places: places.map((place, i) => ({ ...place, candidate: result.candidates[i].id })) };
}
