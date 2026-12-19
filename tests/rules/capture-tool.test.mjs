// ブラウザを使わず、コマンド・時間制御・検証・保存をテストする。
import { afterAll, describe, expect, it, vi } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { newGame } from '../helpers/game';
import { validateExpect } from '../../src/capture/expect';
import { takeStats } from '../../tools/capture/record.mjs';
import { Timeline } from '../../src/capture/timeline';
import { PixelPipe } from '../../tools/capture/pixels.mjs';
import { benchmark } from '../../tools/capture/benchmark.mjs';
import { frameIndex } from '../../tools/capture/sheet.mjs';
import { cameraArgs, describe as describeCommand, parse, validate } from '../../tools/capture/commands.mjs';
import { highlight, matchEvents, options, schedule, summarize, ticks } from '../../tools/capture/plan.mjs';
import { evaluate, evaluateComparison, sheetFrames } from '../../tools/capture/verify.mjs';
import { metadata, timings, recapture } from '../../tools/capture/api.mjs';
import * as files from '../../tools/capture/files.mjs';

const { hash, json, merge, sceneOf, scenes, writeJson } = files;

it('門の破壊、侵入、主人公が倒れる瞬間までを撮り、同じシーン内でその後の死亡も探せる', () => {
  const batch = json(join(files.root, 'tools/capture/examples/highlights.json'));
  const shot = batch.find(step => step.event === 'gateBroken');
  const scene = sceneOf(shot.scene);
  const timeline = new Timeline(newGame(scene.seed), scene);
  const end = ticks(scene.duration);
  while (timeline.state.tick < end) timeline.step();
  const events = timeline.state.events.filter(e => !e.setup && !e.abstract);
  const focus = events.find(e => e.type === shot.event);
  expect(focus).toBeDefined();
  const { samples } = timings(0, scene, shot, options(shot.cmd, shot, scene).fps, true, focus);
  const recorded = events.filter(e => samples[0] <= e.tick && e.tick <= samples.at(-1)).map(e => e.type);
  expect(recorded).toEqual(expect.arrayContaining(shot.expect.events));
  expect(recorded.indexOf('invasion')).toBeGreaterThan(recorded.indexOf('gateBroken'));
  expect(recorded.indexOf('down')).toBeGreaterThan(recorded.indexOf('invasion'));
  // 倒れた後も救助される場合がある。死亡を指定した撮影では、同じシーンの続きから確定時刻を探す。
  expect(recorded).not.toContain('death');
  const death = events.find(e => e.type === 'death');
  expect(death).toBeDefined();
  expect(death.tick).toBeGreaterThan(samples.at(-1));
  expect(death.actor).toBe(events.find(e => e.type === 'down').actor);
});

it('コマンドの前後に --help を付けると撮影環境を起動せずに有効なコマンド例を JSON で読める', () => {
  const topic = parse(['help', 'compare']);
  expect(parse(['compare', '--help'])).toEqual(topic);
  expect(parse(['--help', 'compare'])).toEqual(topic);
  for (const name of Object.keys(describeCommand({ cmd: 'help' }).commands)) {
    const { example } = describeCommand({ cmd: 'help', topic: name });
    if (example) expect(validate(example).cmd).toBe(name);
  }
  expect(describeCommand(topic.request).example).toMatchObject({ angles: 8 });
  expect(() => parse(['history', '--kind', 'typo'])).toThrow(/saved/);
});

const path = mkdtempSync(join(tmpdir(), 'lychgate-capture-test-'));
afterAll(() => rmSync(path, { recursive: true, force: true }));

describe('撮影コマンド', () => {
  it('CLI と一括実行の設定が同じ。単発、負の値、複数の時刻、JSON を読める', () => {
    const { once, request } = parse(['still', 'parry', '--once', '--angle', '-22.5', '--times', '0,1,2', '--camera', '{"target":"hero"}', '--full']);
    expect(once).toBe(true);
    expect(cameraArgs(request)).toEqual({ target: 'hero', angle: -22.5 });
    expect(request.times).toEqual([0, 1, 2]);
    expect(parse(['batch', JSON.stringify([request])]).request.steps[0]).toEqual(request);
    expect(options('still', request, {})).toMatchObject({ width: 1920, height: 1080, format: 'png' });
    expect(options('preview', {}, {})).toMatchObject({ width: 640, height: 360, fps: 15, format: 'jpeg' });
    expect(options('render', {}, {})).toMatchObject({ width: 1920, height: 1080, fps: 30, format: 'rgba' });
    expect(options('render', { hud: true }, {}).format).toBe('page');
    expect(options('frames', {}, {}).format).toBe('png');
    expect(() => options('preview', { size: '647x360' }, {})).toThrow(/偶数/);
  });

  it('1枚ずつ同じページから受け取り、不足した画像を次のフレームに使わない', async () => {
    const pipe = new PixelPipe();
    let serve, last;
    pipe.plugin().configureServer({ middlewares: { use(f) { serve = f; } } });
    const origin = 'http://127.0.0.1:8080';
    function post(url, data, source = origin) {
      return new Promise(resolve => {
        const req = Object.assign(Readable.from([Buffer.from(data)]), {
          url, method: 'POST', headers: { 'content-length': '4', origin: source },
        });
        serve(req, { writeHead: status => ({ end: () => resolve(status) }) }, () => resolve(404));
      });
    }
    const read = data => pipe.read({
      url: () => origin + '/tools/capture/frame.html',
      async evaluate(_f, [tick, path]) {
        last = path;
        expect(await post(path, data, 'http://127.0.0.1:8081')).toBe(400);
        expect(await post(path, data)).toBe(data.length === 4 ? 204 : 400);
        expect(await post(path, data)).toBe(400);
        return { tick };
      },
    }, 5, { width: 1, height: 1 });
    await expect(read([1])).rejects.toThrow(/一部/);
    const pixels = [0, 1, 2, 255];
    expect(await read(pixels)).toEqual({ tick: 5, image: Buffer.from(pixels) });
    expect(await post(last, pixels)).toBe(404);
  });

  it('不明な指定・矛盾・危険なパス・上限超過を拒む', () => {
    for (const bad of [
      ['prview'], ['preview', '--druation', '2'], ['load', '../example'], ['seek', '--time', 'NaN'],
      ['advance', '--until', 'notAnEvent'], ['render', '--time', '1', '--event', 'parry'],
      ['find', '--event', 'hit', '--peak'], ['search'], ['step', '--frames', '1', '--frames', '2'],
      ['batch', '[{"cmd":"stop"}]'], ['compare', '--angles', '[]'], ['survey', '--limit', '0'],
      ['compare', '--angles', '[1,2]', '--angle', '24'], ['still', '--times', '1,,2'],
    ]) expect(() => parse(bad), bad.join(' ')).toThrow();
    expect(() => validate({ cmd: 'batch', steps: Array(101).fill({ cmd: 'inspect' }) })).toThrow(/100/);
    expect(() => merge({}, JSON.parse('{"__proto__":{"hello":true}}'))).toThrow();
  });

  it('複製の変更が元のシーンに漏れない。配列は差し替え、null は削除', () => {
    const src = sceneOf('parry');
    const copy = merge(src, { time: null, hero: { offhand: 'torch' }, enemies: { kinds: ['zombie'] } });
    expect(copy.time).toBeUndefined();
    expect(copy.hero.mode).toBe(src.hero.mode);
    expect(copy.enemies.kinds).toEqual(['zombie']);
    expect(src).toEqual(sceneOf('parry'));
    expect(scenes().map(s => s.name)).toEqual(expect.arrayContaining(['holy', 'clash', 'parry', 'winter-raid', 'grave']));
  });

  it('場所を門から世界座標に替えた後も、片方の座標だけを変更できる', () => {
    const src = sceneOf('parry');
    const moved = merge(src, { place: { x: 5500, y: 3400 } });
    expect(moved.place).toEqual({ x: 5500, y: 3400 });
    expect(merge(moved, { place: { y: 3410 } }).place).toEqual({ x: 5500, y: 3410 });
    expect(src.place).toBe('gate');
  });

  it('試した設定をそのまま読み込める。下見の昼の光は画像付きのときに指定する', () => {
    for (const name of ['samples', 'scout', 'highlights']) {
      const { request } = parse(['batch', `tools/capture/examples/${name}.json`]);
      expect(request.steps.length).toBeGreaterThan(1);
    }
    expect(parse(['survey', '--light', 'noon', '--thumbnails']).request.light).toBe('noon');
    expect(() => parse(['survey', '--light', 'dusk'])).toThrow(/thumbnails/);
  });

  it('8枚の抜粋には時間を丸めると外れるイベントも残し、光と天気と画角を読める', () => {
    const frames = Array.from({ length: 45 }, (_, i) => ({
      tick: 2 * i, time: i / 30, camera: { frame: 0.17, angle: 22.5 }, weather: 'snow', hero: { screen: { u: 0.5, v: 0.5 } },
    }));
    const focus = { tick: 46, type: 'parry' };
    const rows = sheetFrames({ kind: 'preview', frames, recipe: { scene: { name: 'duel', light: 'dusk' } }, focus, events: [focus] });
    expect(rows.filter(r => r.selected)).toHaveLength(8);
    expect(rows[0].selected && rows.at(-1).selected).toBe(true);
    expect(rows[23]).toMatchObject({ selected: true, focus: true, note: expect.stringMatching(/parry.*dusk.*snow.*0\.170/) });
    const named = sheetFrames({ kind: 'preview', frames, recipe: { scene: { name: 'parry' } }, focus, events: [focus] });
    expect(named[23].note.match(/parry/g)).toHaveLength(1);
  });

  it('素材の一覧で実際のイベントの時刻とフレーム番号、比較の候補番号を区別する', () => {
    const id = 'r1234567890ab', candidate = 'c1234567890ab-02';
    const keys = [id + '@0', id, candidate];
    expect(parse(['sheet', '--ids', keys.join(','), '--columns', '3']).request).toMatchObject({ ids: keys, columns: 3 });
    expect(parse(['compare', '--angles', '8', '--columns', '2']).request.columns).toBe(2);
    for (const value of ['0', '9', '1.5', 'abc']) {
      expect(() => parse(['sheet', '--ids', id, '--columns', value])).toThrow(/columns/);
    }
    for (const key of [id + '@-1', id + '-02', id + '@1.9', 'c1234567890ab', 'file.mp4']) {
      expect(() => parse(['sheet', '--ids', key])).toThrow(/sheet/);
    }
    const focus = { type: 'hit', tick: 15 };
    const shot = { id, kind: 'render', frames: [11, 13, 15].map(tick => ({ tick })), focus, events: [focus] };
    expect(frameIndex(shot, id)).toBe(2);
    expect(frameIndex({ ...shot, events: [] }, id)).toBe(1);
    expect(frameIndex(shot, id + '@0')).toBe(0);
    expect(() => frameIndex(shot, id + '@3')).toThrow(/コマ/);
    expect(frameIndex({ kind: 'compare', candidates: [{}, { id: candidate }] }, candidate)).toBe(1);
  });

  it('エラーでも標準出力は一つの JSON で、終了コードは 1', () => {
    const r = spawnSync(process.execPath, ['tools/capture/cli.mjs', 'find', '--event', 'misspelt'], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout)).toMatchObject({ success: false, error: expect.stringContaining('misspelt') });
  });
});

describe('撮影条件の書き出し', () => {
  async function steps(kind, scene, range, focus) {
    const output = options(kind, {}, scene);
    const plan = timings(0, scene, range, output.fps, kind !== 'still', focus);
    const recipe = { scene, camera: {}, tick: plan.startTick, time: plan.startTick / 60 };
    const read = vi.spyOn(files, 'readTake').mockReturnValue({ kind, output, plan, recipe, range, focus, expect: {} });
    try { return (await metadata({ cmd: 'recipe', id: 'test' })).steps; }
    finally { read.mockRestore(); }
  }

  it('シーンの尺を越えて見つけたイベントも、撮影条件から再び探せる', async () => {
    const scene = { name: 'late', duration: 0.2, actions: [{ at: 0.5, die: true }] };
    const focus = { type: 'death', tick: 30, time: 0.5 };
    const batch = await steps('preview', scene, { event: 'death', before: 0.2, after: 0.3 }, focus);
    expect(batch).toEqual([
      { cmd: 'load', scene },
      { cmd: 'seek', time: 0.5 },
      expect.objectContaining({ cmd: 'preview', event: 'death', crf: 22 }),
    ]);
    validate({ cmd: 'batch', steps: batch });
  });

  it.each(['still', 'frames'])('%s の条件を JSON に変換せず Node API の batch に渡せる', async kind => {
    const batch = await steps(kind, { name: 'duel', duration: 1 }, { time: 0 });
    expect(batch).toHaveLength(2);
    validate({ cmd: 'batch', steps: batch });
  });
});

describe('撮影と探索の時刻', () => {
  it('同じ画質で撮り直す。試写から本番では本番の画質を選び直す', () => {
    const scene = { name: 'duel', duration: 3 };
    const plan = schedule({ start: 0, duration: 3, fps: 30 });
    const output = options('render', parse(['render', '--crf', '19']).request, scene);
    const first = { kind: 'render', output, recipe: { scene, time: 0 }, range: { duration: 3 }, plan };
    expect(output.crf).toBe(19);
    expect(recapture(first, { angle: 20 }).output.crf).toBe(19);
    expect(recapture(first, { crf: 16 }).output.crf).toBe(16);
    const preview = recapture(first, { as: 'preview' });
    expect(preview.output.crf).toBe(22);
    expect(recapture(preview, { as: 'render' }).output.crf).toBe(15);
    expect(() => parse(['preview', '--crf', '80'])).toThrow(/crf/);
    expect(() => parse(['frames', '--crf', '17'])).toThrow(/crf/);
    expect(() => recapture(first, { as: 'frames', crf: 20 })).toThrow(/crf/);
  });

  it('速度が変わっても 15・30・60 fps は同じ実時間に同じ時刻のフレームを撮る', () => {
    const args = { start: 0.5, end: 3, speed: [{ time: 1, speed: 0.25 }, { time: 1.25, speed: 2 }] };
    const reference = schedule({ ...args, fps: 60 });
    for (const fps of [15, 30]) {
      const plan = schedule({ ...args, fps });
      expect(plan.stopTick).toBe(180);
      expect(plan.samples).toEqual(plan.samples.map((_, i) => reference.samples[i * 60 / fps]));
    }
    expect(reference.samples[30]).toBe(60);
    expect(reference.samples[90]).toBe(75);
    expect(() => schedule({ ...args, fps: 30, speed: [{ time: 1, speed: 0 }] })).toThrow(/speed/);
    expect(() => schedule({ start: 0, fps: 60, speed: 6, duration: 110 })).toThrow();
  });

  it('端数が半フレームになる区間でも、終了時刻と長さのどちらで指定しても同じフレームを撮る', () => {
    const args = { start: 0.75, fps: 15 };
    const plan = schedule({ ...args, end: 0.85 });
    expect(plan).toEqual(schedule({ ...args, duration: 0.1 }));
    expect(plan.samples).toEqual([45, 49]);
    expect(schedule({ ...args, end: 0.84999 }).samples).toEqual([45]);
  });

  it('終点が tick の中間でも、終了時刻を指定した場合と長さを指定した場合で最終 tick が一致する', () => {
    const args = { start: 0.02, fps: 15 };
    const plan = schedule({ ...args, end: 0.225 });
    expect(plan).toEqual(schedule({ ...args, duration: 0.205 }));
    expect(plan.stopTick).toBe(14);
  });

  it('遅い演出で次の区間の先頭を取り込まない', () => {
    for (const fps of [15, 30, 60]) {
      const plan = schedule({ start: 0, duration: 1, fps, speed: 0.25 });
      expect(plan.stopTick).toBe(15);
      expect(plan.samples.at(-1)).toBe(14);
    }
  });

  it('三枚の試写は動画の始め、中央、末尾。間隔と絶対時刻は別に指定できる', () => {
    const scene = { duration: 3 };
    expect(timings(0, scene, { stills: 3 }, 15, false).samples).toEqual([0, 88, 176]);
    expect(timings(0, scene, { every: 1 }, 15, false).samples).toEqual([0, 60, 120]);
    expect(timings(0, scene, { times: [0, 0.2, 1] }, 15, false).samples).toEqual([0, 12, 60]);
    expect(() => timings(0, scene, { times: [1, 0] }, 15, false)).toThrow();
    expect(() => timings(0, scene, { stills: 0 }, 15, false)).toThrow();
  });

  it('イベントの瞬間は低 fps でも外さない。直前に同じ時刻を複数回写しても逆行しない', () => {
    const scene = { duration: 4 }, event = { tick: 65, time: 65 / 60 };
    const plan = timings(0, scene, { before: 0.4, after: 1.1, speed: 0.4 }, 15, true, event);
    expect(plan.samples).toContain(65);
    expect(plan.startTick).toBe(41);
    expect(plan.stopTick).toBe(131);
    const mixed = timings(0, scene, { before: 65 / 60, after: 2, speed: [{ time: 0, speed: 0.1 }, { time: 64 / 60, speed: 12 }] }, 15, true, event);
    expect(mixed.samples.every((t, i) => !i || t >= mixed.samples[i - 1])).toBe(true);
  });

  it('試写で選んだイベントと速度は撮り直しの解像度や fps に依存しない', () => {
    const scene = { name: 'parry', duration: 4 };
    const focus = { tick: 65, time: 65 / 60, type: 'parry' };
    const range = { event: 'parry', before: 0.4, after: 1, speed: [{ time: 1, speed: 0.4 }, { time: 1.36, speed: 1 }] };
    const take = { kind: 'preview', recipe: { scene }, expect: { events: ['parry'] }, range, focus, output: options('preview', {}, scene),
      plan: timings(0, scene, range, 15, true, focus) };
    const args = parse(['replay', 'p000000000000', '--as', 'render', '--angle', '55', '--fps', '60']).request;
    const result = recapture(take, args);
    expect(result.output).toMatchObject({ width: 1920, height: 1080, fps: 60, format: 'rgba' });
    expect(result.plan.stopTick).toBe(take.plan.stopTick);
    expect(result.plan.startTick).toBe(take.plan.startTick);
    expect(result.plan.samples).toContain(65);
    expect(result.plan.samples).toEqual(timings(0, scene, range, 60, true, focus).samples);
    expect(recapture(take, { cmd: 'replay' }).plan).toEqual(take.plan);
    expect(() => recapture(take, { as: 'still' })).toThrow();
  });

  it('集落・相手・場所で絞った見せ場にも、元の映像で使える発生順と範囲が付く', () => {
    const raid = (tick, x, actor = 7) => ({ type: 'spawn', tick, x, y: 2, actor, sid: 4, kind: 'skeleton' });
    const events = [raid(0, 11), raid(2, 11), raid(3, 700), raid(10, 200), raid(12, 12), raid(12, 11, 8), raid(14, 10)];
    events[0].setup = events[1].abstract = true;
    const args = parse(['search', '--cluster', '--event', 'spawn', '--near', '[10,2,10]',
      '--within', '0.5', '--min-events', '3', '--sid', '4', '--kind', 'skeleton']).request;
    const found = highlight(events, null, args);
    expect(found).toMatchObject({ tick: 12, occurrence: 3, count: 3, center: [11, 2], radius: 1, lastTick: 14 });
    expect(matchEvents(events, { event: 'spawn' })[found.occurrence - 1]).toBe(events[4]);
    expect(highlight(events, null, { ...args, actor: 7 })).toBeUndefined();
    expect(matchEvents(events, { ...args, sid: 2 })).toHaveLength(0);
    expect(matchEvents(events, { ...args, kind: 'zombie' })).toHaveLength(0);
    expect(highlight(events, null, { setup: true, event: 'spawn' }).occurrence).toBeUndefined();

    const fight = [{ type: 'parry', tick: 7, actor: 1, target: 3, x: 0, y: 0 },
      { type: 'hit', tick: 9, actor: 4, x: 500, y: 0 }, { type: 'hit', tick: 25, actor: 6, x: 0, y: 0 }];
    const query = { event: 'parry', then: 'hit', near: [0, 0, 8], actor: 1, targetId: 3 };
    expect(matchEvents(fight, { ...query, within: 0.25 })).toEqual([]);
    expect(matchEvents(fight, query)).toEqual([fight[0]]);
    expect(matchEvents(fight, { ...query, targetId: 2 })).toEqual([]);
  });

  it.each([
    [2.05, 122, true],
    [2.05, 123, true],
    [2.05, 124, false],
    [2.049999999999, 123, false],
    [2.050000000001, 123, true],
  ])('連続と密度の探索で上限 %s 秒と %i 刻みの間隔を比べる', (within, gap, included) => {
    const events = [1, 1 + gap].map(tick => ({ type: 'spawn', tick, x: 0, y: 0 }));
    const pair = matchEvents(events, { event: 'spawn', then: 'spawn', within });
    const group = highlight(events, null, { event: 'spawn', cluster: true, minEvents: 2, within });
    expect([pair[0]?.tick, group?.tick]).toEqual(included ? [1, 1] : [undefined, undefined]);
  });

  it('画面に敵がいない時や要求した数に届かない時は候補にしない', () => {
    expect(highlight([], { tick: 0, count: 0 }, {})).toBeUndefined();
    expect(highlight([], { tick: 0, count: 9 }, { minEnemies: 10 })).toBeUndefined();
    expect(highlight([], { tick: 0, count: 10 }, { minEnemies: 10 })).toMatchObject({ count: 10 });
    for (const cmd of [
      ['find', '--peak', '--near', '[0,0,1]'], ['find', '--event', 'spawn', '--min-events', '2'],
      ['events', '--near', '[0,1]'], ['events', '--near', '[1,1,-1]'], ['find', '--cluster', '--min-events', '0'],
      ['find', '--peak', '--min-enemies', '-1'], ['search', '--event', 'spawn', '--min-enemies', '3'],
    ]) expect(() => parse(cmd)).toThrow();
  });

  it('準備や遠方のイベントは明示指定がある時だけ。順番・集団・最大密度を扱う', () => {
    const events = [
      { type: 'hit', tick: 0, setup: true }, { type: 'hit', tick: 1, abstract: true },
      { type: 'hit', tick: 58 }, { type: 'parry', tick: 60 }, { type: 'hit', tick: 60, kills: 2, count: 3 },
      { type: 'parry', tick: 150 }, { type: 'hit', tick: 200 },
    ];
    expect(summarize(events)).toEqual({ hit: 3, parry: 2 });
    expect(matchEvents(events, { setup: true, abstract: true })).toHaveLength(7);
    expect(matchEvents(events, { event: 'parry', then: 'hit', within: 0 })).toEqual([events[3]]);
    expect(matchEvents(events, { minKills: 2, minCount: 3 })).toEqual([events[4]]);
    expect(highlight(events, null, { cluster: true, within: 0.1 })).toMatchObject({ tick: 58, count: 3 });
    expect(highlight([], { tick: 30, count: 50 }, {})).toMatchObject({ time: 0.5, count: 50 });
  });
});

it('Mesa のスレッド数を自動で決めた時も、実際に起動した値を計測記録に残す', async () => {
  const dir = mkdtempSync(join(path, 'benchmark-'));
  const create = vi.spyOn(files, 'createTake').mockReturnValue({ id: 'b000000000000', dir });
  vi.stubEnv('LP_NUM_THREADS', undefined);
  try {
    const runtime = {
      platform: { gl: 'mesa', lpThreads: '3' },
      configure() {},
      call(name) { if (name === 'recipe') return { scene: { name: 'duel', duration: 3 }, camera: {} }; },
    };
    const result = await benchmark(runtime, () => ({}), { repeat: 1 });
    expect(json(result.manifest).platform.lpThreads).toBe('3');
  } finally {
    vi.unstubAllEnvs();
    create.mockRestore();
  }
});

const stat = { mean: 80, max: 190, min: 15, contrast: 30, heroContrast: 22, diff: 12 };
const frame = { ready: true, hud: false, menu: 'none', heroVisible: true, visibleEnemies: 2, index: 0, tick: 0, time: 0,
  hero: { alive: true, screen: { u: 0.4, v: 0.5, height: 0.3, edge: 0.3 } }, camera: { x: 10, y: 50, frame: 0.3, zoom: 2, angle: 0 } };
const base = { kind: 'render', recipe: { scene: {}, tick: 0 }, frames: [frame], events: [], expect: {}, output: { height: 360, fps: 15, hud: false } };

describe('画面と映像の検査', () => {
  it('指定した個体を検証し、別の敵が映っていても屋内・画面外・地形や建物の陰は不採用にする', () => {
    const id = 'enemy:12';
    for (const v of [id, 'npc:10', 'resident:264']) validateExpect({ clearSubject: v });
    for (const v of [true, 12, [id], {}, 'enemy', 'hero', 'building:4', 'enemy:-4', 'npc:3.4', 'resident:']) {
      expect(() => validateExpect({ clearSubject: v })).toThrow(/clearSubject/);
    }
    const screen = { inFrame: true, occlusion: 'unknown' };
    const shown = { id, present: true, screen };
    const check = subject => evaluate({ ...base, expect: { clearSubject: id }, frames: [{ ...frame, subject }] }, [stat]);
    expect(check(shown).ok).toBe(true);
    for (const fail of [undefined, { ...shown, id: 'enemy:11' }, { id, present: false }, { ...shown, screen: { inFrame: false } },
      { ...shown, screen: { ...screen, occlusion: 'terrain' } }]) {
      expect(check(fail).ok).toBe(false);
      expect(check(fail).errors.join()).toContain(id);
    }
    const behind = { ...shown, screen: { ...screen, occlusion: 'possible', blocker: { id: 'building:3', samples: 3 } } };
    expect(check(behind).errors.join()).toMatch(/enemy:12.*building:3/);
    const frames = [shown, behind].map((subject, i) => ({ ...frame, subject, id: String(i) }));
    const candidates = frames.map(c => ({ id: c.id, recipe: base.recipe, expect: { clearSubject: id }, events: [] }));
    expect(evaluateComparison({ ...base, kind: 'compare', frames, candidates }, [stat, stat])).toMatchObject({ ok: true, approved: 1 });
    expect(candidates.map(c => c.validation.ok)).toEqual([true, false]);
    expect(sheetFrames({ ...base, kind: 'compare', frames, candidates }).map(f => f.check)).toEqual([false, true]);
  });

  it('被写体の中心が画面内でも、体の大きさを考慮した余白が不足すれば警告か不採用にする', () => {
    const id = 'enemy:100';
    const check = (edge, extra = {}) => {
      const subject = { id, present: true, screen: { inFrame: true, edge, occlusion: 'unknown' } };
      return evaluate({ ...base, expect: { clearSubject: id, ...extra }, frames: [{ ...frame, subject }] }, [stat]);
    };
    validateExpect({ clearSubject: id, minSubjectMargin: 0 });
    expect(() => validateExpect({ minSubjectMargin: 0.1 })).toThrow(/clearSubject/);
    for (const v of [-1, 0.5, NaN, true, '0.1']) {
      expect(() => validateExpect({ clearSubject: id, minSubjectMargin: v })).toThrow(/minSubjectMargin/);
    }
    expect(check(-0.02)).toMatchObject({ ok: true });
    expect(check(-0.02).warnings.join()).toMatch(/enemy:100.*画面端/);
    for (const edge of [-0.1, 0, 0.019, undefined]) {
      expect(check(edge, { minSubjectMargin: 0.02 }).errors.join()).toMatch(/enemy:100.*余白/);
    }
    expect(check(0.02, { minSubjectMargin: 0.02 }).ok).toBe(true);
  });

  it('射手を映すかと矢の命中地点を映すかを分けて検証し、条件を指定しないときは警告する', () => {
    const focus = { type: 'arrowHit', tick: 60, actor: 9, target: 12 };
    const eventView = { type: focus.type, tick: 60, heroInvolved: true, inFrame: true };
    const shot = { ...base, focus, eventView, frames: [frame, { ...frame, tick: 60, time: 1, index: 1, heroVisible: false }, { ...frame, tick: 61, time: 61 / 60, index: 2 }], events: [focus] };
    const check = (change = {}) => evaluate({ ...shot, ...change }, [stat, stat, stat]);
    expect(check()).toMatchObject({ ok: true, warnings: [expect.stringMatching(/1 コマ目.*arrowHit.*主人公/)] });
    expect(check({ eventView: { ...eventView, heroInvolved: false } }).warnings).toEqual([]);
    expect(check({ expect: { heroVisible: true } }).ok).toBe(false);
    const outside = { ...eventView, inFrame: false };
    expect(check({ eventView: outside }).warnings.join()).toMatch(/命中|発生地点/);
    expect(check({ expect: { eventInFrame: true } }).ok).toBe(true);
    expect(check({ expect: { eventInFrame: false } }).ok).toBe(false);
    for (const view of [undefined, { ...eventView, tick: 55 }, outside]) {
      expect(check({ eventView: view, expect: { eventInFrame: true } }).ok).toBe(false);
    }
    expect(takeStats(shot).eventView).toEqual(eventView);
    expect(() => validateExpect({ eventInFrame: true })).not.toThrow();
    expect(() => validateExpect({ eventInFrame: 'true' })).toThrow(/eventInFrame/);
  });

  it('比較画像ではイベントの位置を候補ごとのカメラで検証する', () => {
    const take = { ...base, frames: ['a', 'b'].map(id => ({ ...frame, id })), candidates: ['a', 'b'].map(id => ({
      id, recipe: base.recipe, expect: { eventInFrame: true }, events: [{ type: 'hit', tick: 0 }],
      eventView: { type: 'hit', tick: 0, inFrame: id === 'a' },
    })) };
    expect(evaluateComparison(take, [stat, stat])).toMatchObject({ ok: true, approved: 1 });
    expect(take.candidates[1].validation.errors.join()).toMatch(/hit.*発生地点/);
  });

  it('読み込み中、メニュー、黒や白の画面、フレームの欠落やイベントの不一致を検出する', () => {
    expect(evaluate(base, [stat]).ok).toBe(true);
    for (const patch of [{ loading: true }, { ready: false }, { menu: 'pause' }, { hud: true }]) {
      expect(evaluate({ ...base, frames: [{ ...frame, ...patch }] }, [stat]).ok).toBe(false);
    }
    for (const patch of [{ max: 4 }, { min: 251 }, { contrast: 0.1 }]) expect(evaluate(base, [{ ...stat, ...patch }]).ok).toBe(false);
    expect(evaluate({ ...base, plan: { samples: [1] } }, [stat]).ok).toBe(false);
    expect(evaluate({ ...base, expect: { events: ['parry'] }, events: [{ type: 'parry', setup: true }] }, [stat]).ok).toBe(false);
    expect(evaluate({ ...base, expect: { deathAt: 0.8 }, events: [{ type: 'death', tick: 55 }] }, [stat]).ok).toBe(false);
    expect(evaluate({ ...base, expect: { minEnemies: 3, minHeight: 0.5, maxOffset: 0.05 } }, [stat]).errors).toHaveLength(3);
  });

  it('撮り直しで指定した弾きの時刻がずれたら、同じ区間に別の弾きがあっても成功や一覧の目印にしない', () => {
    const focus = { type: 'parry', tick: 60 };
    const frames = [60, 63].map((tick, index) => ({ ...frame, index, tick, time: tick / 60 }));
    const take = { ...base, focus, frames, expect: { events: ['parry'] }, events: [{ ...focus, tick: 63 }] };
    for (const other of [[], [{ ...focus, setup: true }], [{ ...focus, abstract: true }], [{ type: 'hit', tick: 60 }]]) {
      const replay = { ...take, events: [...other, ...take.events] };
      expect(evaluate(replay, [stat, stat]).ok).toBe(false);
      expect(sheetFrames(replay).some(f => f.focus || f.note.includes('parry'))).toBe(false);
    }
    const exact = { ...take, events: [focus] };
    expect(evaluate(exact, [stat, stat]).ok).toBe(true);
    const skipped = [{ ...frame, tick: 59, time: 59 / 60 }, frames[1]];
    expect(evaluate({ ...exact, frames: skipped }, [stat, stat]).ok).toBe(false);
  });

  it('同じ時刻に同じ種類のイベントがあっても、相手や指定した順が異なる場合は採用しない', () => {
    const focus = { type: 'hit', tick: 60, target: 22, actor: 8, step: 2 };
    const other = { ...focus, target: 21 };
    const take = { ...base, focus, frames: [{ ...frame, index: 0, tick: 60, time: 1 }],
      range: { event: 'hit', occurrence: 2 }, priorOccurrences: 0 };
    for (const events of [[other], [focus, other], [other, { ...focus, actor: 4 }], [other, { ...focus, step: 1 }]]) {
      expect(evaluate({ ...take, events }, [stat]).ok).toBe(false);
      expect(sheetFrames({ ...take, events })[0].focus).toBe(false);
    }
    expect(evaluate({ ...take, events: [other, focus] }, [stat]).ok).toBe(true);
    expect(evaluate({ ...take, priorOccurrences: 1, events: [focus] }, [stat]).ok).toBe(true);
  });

  it('撮り直しで見せ場が一致しないとき、相手の変化・時刻のずれ・イベントやフレームの欠落を区別する', () => {
    const focus = { type: 'parry', tick: 65, actor: 468, target: 1209 };
    const still = { ...frame, tick: 65, time: 65 / 60 };
    const take = { ...base, focus, frames: [still], priorOccurrences: 0 };
    const swapped = { ...focus, target: 1216 };
    const check = patch => evaluate({ ...take, events: [swapped], ...patch }, [stat]);
    const target = check({});
    expect(target).toMatchObject({ ok: false, focusMismatch: {
      type: 'parry', tick: 65, occurrence: 1, reason: 'changed', changes: { target: [1209, 1216] },
    } });
    expect(target.errors.join()).toMatch(/target.*1209.*1216/);
    expect(check({ events: [{ ...focus, tick: 66 }] }).focusMismatch.changes).toEqual({ tick: [65, 66] });
    expect(check({ events: [{ ...focus, setup: true }] }).focusMismatch.reason).toBe('missing');
    expect(check({ events: [focus], frames: [frame] }).focusMismatch.reason).toBe('skipped');
    expect(check({ events: [focus] }).focusMismatch).toBeUndefined();
    // 何番目かの記録がない旧形式では、同じ時刻の別の相手を先に見つけても照合を続ける。
    expect(check({ priorOccurrences: undefined, events: [swapped, focus] }).ok).toBe(true);
  });

  it('撮り直しで集落の段階が違う、または行動者や標的が増えたイベントにも印を付けない', () => {
    for (const [original, change] of [
      [{ type: 'stage', sid: 4, stage: 2 }, { stage: 3 }],
      [{ type: 'kill', target: 22 }, { actor: 8 }],
      [{ type: 'arrow', actor: 8 }, { target: 22 }],
    ]) {
      const focus = { ...original, tick: frame.tick };
      const take = { ...base, focus, priorOccurrences: 0, events: [{ ...focus, ...change }] };
      expect(evaluate(take, [stat]).ok).toBe(false);
      expect(sheetFrames(take)[0].focus).toBe(false);
      expect(evaluate({ ...take, events: [focus] }, [stat]).ok).toBe(true);
    }
  });

  it('題字はフェード中の黒を許し、ロゴが出る時刻の黒・白を失敗にする', () => {
    const title = { ...base, recipe: { scene: { preset: 'title' } } };
    const black = { ...stat, mean: 4, min: 4, max: 4, contrast: 0 };
    expect(evaluate(title, [black]).ok).toBe(true);
    expect(evaluate({ ...title, frames: [{ ...frame, time: 1 }] }, [black]).ok).toBe(false);
    expect(evaluate(title, [{ ...black, mean: 255, min: 255, max: 255 }]).ok).toBe(false);
  });

  it('静止と早すぎる回転を区別し、意図した静止は許可できる', () => {
    const frames = Array.from({ length: 16 }, (_, i) => ({ ...frame, tick: 4 * i, camera: { ...frame.camera, angle: i * 30 } }));
    const stats = frames.map(() => ({ ...stat, diff: 0 }));
    const result = evaluate({ ...base, frames }, stats);
    expect(result.errors.join()).toMatch(/静止/);
    expect(result.warnings.join()).toMatch(/カメラ/);
    expect(evaluate({ ...base, frames, expect: { allowStatic: true } }, stats).ok).toBe(true);
  });

  it('手前の敵が主人公と重なるフレームは警告し、上限を指定した場合だけ除外する', () => {
    validateExpect({ maxEnemyOverlap: 0 });
    for (const n of [-1, 0.5, true, '3']) expect(() => validateExpect({ maxEnemyOverlap: n })).toThrow(/maxEnemyOverlap/);
    const shot = { ...base, frames: [{ ...frame, enemyOverlap: 2 }] };
    expect(evaluate(shot, [stat]).ok).toBe(true);
    expect(evaluate(shot, [stat]).warnings.join()).toMatch(/手前の敵/);
    expect(evaluate({ ...shot, expect: { maxEnemyOverlap: 1 } }, [stat]).ok).toBe(false);
    expect(evaluate({ ...shot, expect: { maxEnemyOverlap: 2 } }, [stat]).ok).toBe(true);
    expect(evaluate({ ...base, expect: { maxEnemyOverlap: 0 } }, [stat]).ok).toBe(false);
    const hidden = { ...frame, heroVisible: false, enemyOverlap: 0 };
    expect(evaluate({ ...base, frames: [hidden], expect: { maxEnemyOverlap: 0 } }, [stat]).ok).toBe(false);
  });

  it('途中のフレームが省略されても、重なりが最大の最初のフレームを確認できる', () => {
    const frames = [0, 2, 3, 3, 0].map((enemyOverlap, index) => ({ ...frame, index, tick: 12 + index * 4, enemyOverlap }));
    expect(takeStats({ ...base, frames }).overlapPeak).toEqual({ index: 2, tick: 20, count: 3 });
    expect(takeStats({ ...base, frames: [frame, frames[0]] }).overlapPeak).toBeUndefined();
  });

  it('上半身を見せる構図では脚だけの遮蔽を許す。部位が記録されていない場合は不合格にする', () => {
    validateExpect({ unobstructed: 'upper' });
    for (const v of ['legs', 'true', 1, []]) expect(() => validateExpect({ unobstructed: v })).toThrow(/unobstructed/);
    const check = (covered, unobstructed = 'upper', heroVisible = true) => {
      const screen = { ...frame.hero.screen, occlusion: 'possible', covered };
      const shot = { ...frame, heroVisible, hero: { ...frame.hero, screen } };
      return evaluate({ ...base, expect: { unobstructed }, frames: [shot] }, [stat]);
    };
    expect(check(['legs']).ok).toBe(true);
    expect(check(['legs']).warnings.join()).toContain('脚');
    expect(check(['legs'], true).ok).toBe(false);
    expect(check(['legs'], 'upper', false).ok).toBe(false);
    for (const hits of [undefined, [], ['head'], ['torso'], ['legs', 'head']]) expect(check(hits).ok).toBe(false);
  });

  it('候補ごとに遮蔽と画面外を判定する。一枚でも採用できれば全体は成功', () => {
    const frames = [frame, { ...frame, heroVisible: false }, { ...frame, hero: { ...frame.hero, screen: { ...frame.hero.screen, occlusion: 'possible' } } }]
      .map((f, i) => ({ ...f, id: String(i) }));
    const candidates = frames.map(({ id }) => ({ id, recipe: base.recipe, expect: { unobstructed: true }, events: [] }));
    expect(evaluateComparison({ ...base, kind: 'compare', frames, candidates }, frames.map(() => stat))).toMatchObject({ ok: true, approved: 1 });
    expect(candidates.map(c => c.validation.ok)).toEqual([true, false, false]);
  });
});

function trailerWith(api) {
  const root = mkdtempSync(join(path, 'studio-')), dir = join(root, 'trailer');
  mkdirSync(join(dir, 'out'), { recursive: true });
  mkdirSync(join(root, 'capture'));
  for (const name of ['capture.mjs', 'captions.mjs', 'edits.json']) copyFileSync(join('tools/trailer', name), join(dir, name));
  copyFileSync('tools/capture/files.mjs', join(root, 'capture/files.mjs'));
  writeFileSync(join(root, 'capture/api.mjs'), api);
  return dir;
}

it('告知映像の撮影中に別の撮影を重ねても本番の索引が書き戻されない。試写は独立して動く', () => {
  // 一件目が索引を読んだ直後に二件目も起動し、実行順を固定する。
  const dir = trailerWith(`
    import { spawnSync } from 'node:child_process';
    import { writeFileSync } from 'node:fs';
    export class Studio {
      static open() {
        if (!process.env.NESTED_CAPTURE) {
          const start = (...args) => spawnSync(process.execPath, [process.argv[1], ...args, 'clash'],
            { encoding: 'utf8', env: { ...process.env, NESTED_CAPTURE: '1' } });
          const other = start(), preview = start('--preview');
          writeFileSync('other.json', JSON.stringify([other.status, other.stderr, preview.status]));
        }
        return new Studio();
      }
      run({ scene }) { return { success: true, id: 'new-' + scene.name }; }
      close() {}
    }
  `);
  const scenes = join(dir, '../capture/scenes');
  mkdirSync(scenes);
  for (const name of ['holy', 'clash']) writeJson(join(scenes, name + '.json'), { name });
  const out = join(dir, 'out'), index = join(out, 'sources.json');
  writeJson(index, { version: 1, seed: 12345, shots: { holy: 'a', clash: 'b' } });
  const first = spawnSync(process.execPath, ['capture.mjs', 'holy'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, SEED: '12345', NESTED_CAPTURE: '' } });
  expect(first.status, first.stderr).toBe(0);
  expect(json(join(dir, 'other.json'))).toEqual([1, expect.stringContaining('撮影中'), 0]);
  expect(json(index).shots).toEqual({ holy: 'new-holy', clash: 'b' });
  expect(json(join(out, 'preview/sources.json')).shots).toEqual({ clash: 'new-clash' });
});

it('告知映像の撮影が起動前に止まっても、依頼した全シーンの旧素材が編集に混ざらない', () => {
  // ブラウザの起動だけ失敗させる。実際の索引には触れない。
  const dir = trailerWith('export class Studio { static open() { throw new Error("起動を中断") } }');
  const file = join(dir, 'out', 'sources.json');
  const interrupt = (...args) => {
    const r = spawnSync(process.execPath, [join(dir, 'capture.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, SEED: '12345' } });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('起動を中断');
  };
  const old = { version: 1, seed: 12345, shots: { holy: 'a', gallows: 'b', clash: 'c' } };
  interrupt('captions');
  expect(existsSync(file)).toBe(false);
  expect(json(join(dir, 'out', 'captions.json')).dir).toBeNull();
  writeJson(file, old);
  interrupt('--preview', 'clash');
  expect(json(file)).toEqual(old);
  interrupt('gallows', 'clash');
  expect(json(file).shots).toEqual({ holy: 'a', gallows: null, clash: null });
});

it('誤った SEED で本番の索引を失わない。0 はシードとして使える', () => {
  const dir = trailerWith('export class Studio { static open() { throw new Error("起動を中断") } }');
  const file = join(dir, 'out', 'sources.json');
  const old = { version: 1, seed: 0, shots: { holy: 'a', clash: 'b' } };
  writeJson(file, old);
  const capture = seed => spawnSync(process.execPath, [join(dir, 'capture.mjs'), 'clash'],
    { encoding: 'utf8', env: { ...process.env, SEED: seed } });
  for (const seed of ['abc', '4294967296', ' ']) {
    expect(capture(seed).stderr).toContain('SEED');
    expect(json(file)).toEqual(old);
  }
  expect(capture('0').stderr).toContain('起動を中断');
  expect(json(file)).toEqual({ version: 1, seed: 0, shots: { holy: 'a', clash: null } });
});

it('字幕は一式が揃ってから編集に渡す。途中で止まっても移行前の字幕と混ざらない', () => {
  const dir = trailerWith(`
    import { writeFileSync } from 'node:fs';
    const page = {
      setViewportSize() {}, addStyleTag() { return { evaluate() {} }; }, evaluate() {},
      screenshot({ path }) {
        writeFileSync(path, '"新"');
        if (process.env.INTERRUPT === '1') throw new Error('一枚目で中断');
      },
    };
    export class Studio { static open() { return { runtime: { page, check() {} }, close() {} }; } }
  `);
  const out = join(dir, 'out'), index = join(out, 'captions.json'), legacy = join(out, 'captions', '0.png');
  mkdirSync(join(out, 'captions'));
  writeJson(legacy, '旧');
  const capture = (interrupt, ...args) => spawnSync(process.execPath, [join(dir, 'capture.mjs'), 'captions', ...args],
    { encoding: 'utf8', env: { ...process.env, INTERRUPT: interrupt ? '1' : '0' } });
  expect(capture(true).stderr).toContain('一枚目で中断');
  expect(json(legacy)).toBe('旧');
  expect(json(index).dir).toBeNull();
  expect(capture(false).status).toBe(0);
  const published = json(index);
  expect(json(join(out, 'captions', published.dir, '1.png'))).toBe('新');
  expect(capture(true, '--preview').status).toBe(1);
  expect(json(index)).toEqual(published);
  expect(json(legacy)).toBe('旧');
});

it('日本語80文字の保存名も使え、拡張子まで含めて255バイトを超える保存名は断る', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { checkedName, history, json, saveFile, writeJson } from './tools/capture/files.mjs';
    const scene = '𠮷'.repeat(63);
    assert.equal(checkedName(scene), scene);
    const data = { version: 1, recipe: { scene: { name: scene } } };
    for (const name of ['夜'.repeat(80), '𠮷'.repeat(62) + 'ab']) {
      const file = saveFile(name);
      writeJson(file, data);
      assert.deepEqual(json(file), data);
    }
    assert.throws(() => saveFile(scene), /255/);
    assert.equal(history({ kind: 'saved', scene }).entries.length, 2);
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: join(path, 'long-names') } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

it('比較の履歴には実際に撮ったシーンと時刻が残り、除外したシーンでは見つからない', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createTake, finishTake, history } from './tools/capture/files.mjs';
    const recipe = (name, time) => ({ scene: { name }, time });
    const take = { ...createTake('compare'), recipe: recipe('holy', 0), omitted: [{ index: 0, scene: 'holy' }],
      candidates: [{ recipe: recipe('parry', 1) }] };
    const rows = scene => history({ kind: 'compare', scene }).entries;
    finishTake(take);
    assert.deepEqual(rows('holy'), []);
    const [one] = rows('parry');
    assert.deepEqual([one.scene, one.time], ['parry', 1]);
    take.candidates.push({ recipe: recipe('bow', 2) }, { recipe: recipe('parry', 1) });
    finishTake(take);
    const all = rows();
    assert.equal(all.length, 1);
    assert.equal(all[0].scene, undefined);
    assert.equal(all[0].time, undefined);
    assert.deepEqual(all[0].moments, [{ scene: 'parry', time: 1 }, { scene: 'bow', time: 2 }]);
    const [bow] = rows('bow');
    assert.deepEqual([bow.scene, bow.time], ['bow', 2]);
    take.candidates.push({ recipe: recipe('parry', 1.5) });
    finishTake(take);
    const [parry] = rows('parry');
    assert.equal(parry.scene, 'parry');
    assert.equal(parry.time, undefined);
    assert.deepEqual(parry.moments, [{ scene: 'parry', time: 1 }, { scene: 'parry', time: 1.5 }]);
    take.candidates = [];
    finishTake(take);
    assert.deepEqual(rows('holy'), []);
    assert.equal(rows()[0].scene, undefined);
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: join(path, 'history') } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

it('一覧の履歴は絞り込み後に残った撮影元と一覧自体の両方で版の違いを知らせる', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createTake, finishTake, history, sourceVersion } from './tools/capture/files.mjs';
    const current = sourceVersion();
    const candidate = (name, source) => ({ recipe: { scene: { name }, time: 1 }, source });
    const take = { ...createTake('sheet'), source: current, candidates: [
      candidate('holy', current), candidate('parry', current), candidate('parry', 'old')
    ] };
    const changed = scene => history({ kind: 'sheet', scene }).entries[0].sourceChanged;
    finishTake(take);
    assert.deepEqual([changed(), changed('parry'), changed('holy')], [true, true, false]);
    take.source = 'old';
    finishTake(take);
    assert.equal(changed('holy'), true);
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: join(path, 'sheet-history') } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

it('試写の目録でファイル名が重複していたら、指定したどの試写も削除しない', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { existsSync, writeFileSync } from 'node:fs';
    import { join } from 'node:path';
    import { createTake, finishTake, prune } from './tools/capture/files.mjs';
    const first = createTake('preview'), broken = createTake('preview');
    for (const take of [first, broken]) {
      take.files = [{ name: 'clip.mp4' }, { name: 'sheet.png' }];
      for (const { name } of take.files) writeFileSync(join(take.dir, name), 'data');
      if (take === broken) take.files[1].name = 'clip.mp4';
      finishTake(take);
    }
    const ids = [first.id, broken.id];
    assert.throws(() => prune({ ids, apply: true }));
    for (const take of [first, broken]) {
      for (const file of ['clip.mp4', 'sheet.png', 'manifest.json']) assert.ok(existsSync(join(take.dir, file)));
    }
    assert.throws(() => prune({ ids }));
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: join(path, 'prune') } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

it('保存先を分離し、キャッシュ破損・変更時は再利用しない。整理できる対象は指定した試写だけ', () => {
  // 別プロセスに試験専用の出力先を渡し、撮影中の保存条件や素材と混ざらないようにする。
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { writeFileSync, existsSync } from 'node:fs';
    import { join } from 'node:path';
    import assert from 'node:assert/strict';
    import { cacheInfo, cached, createTake, finishTake, hash, history, idDir, prune, saveFile, mediaPath } from './tools/capture/files.mjs';
    const make = kind => {
      const take = createTake(kind), data = Buffer.from('image');
      writeFileSync(join(take.dir, 'clip.mp4'), data);
      take.key = hash({ kind });
      Object.assign(take, { files: [{ name: 'clip.mp4', hash: hash(data) }], recipe: { scene: { name: 'parry' } }, validation: { ok: true } });
      finishTake(take, take.key);
      return take;
    };
    assert.throws(() => saveFile('../foo'));
    assert.throws(() => idDir('../../'));
    assert.throws(() => mediaPath('.', '../x.png'));
    const p = make('preview'), r = make('render');
    assert.equal(cached(p.key).id, p.id);
    assert.equal(cached(hash({ kind: 'preview', angle: 90 })), undefined);
    assert.equal(cacheInfo().count, 2);
    const recipe = { scene: { name: 'duel', seed: 42 }, tick: 60, time: 1 };
    writeFileSync(saveFile('夜の門'), JSON.stringify({ version: 1, recipe, source: 'old' }));
    const saved = history({ kind: 'saved' }).entries;
    assert.equal(saved.length, 1);
    assert.deepEqual([saved[0].name, saved[0].scene, saved[0].time, saved[0].sourceChanged], ['夜の門', 'duel', 1, true]);
    assert.equal(history({ scene: 'parry', kind: 'render' }).entries[0].id, r.id);
    const a = history({ scene: 'parry', limit: 1 }), b = history({ scene: 'parry', limit: 1, offset: 1 });
    assert.equal(a.more, true);
    assert.equal(b.more, false);
    assert.notEqual(a.entries[0].id, b.entries[0].id);
    assert.equal(history({ scene: 'other' }).entries.length, 0);
    writeFileSync(saveFile('broken'), '{');
    assert.equal(history({ kind: 'saved' }).entries.find(e => e.name === 'broken').invalid, true);
    assert.throws(() => prune({ ids: [p.id, r.id], apply: true }));
    assert.equal(prune({ ids: [p.id] }).dryRun, true);
    assert.equal(existsSync(p.dir), true);
    writeFileSync(join(p.dir, 'clip.mp4'), 'corrupt');
    assert.equal(cached(p.key), undefined);
    writeFileSync(join(process.env.CAPTURE_OUT, 'cache', p.key + '.json'), '{');
    prune({ ids: [p.id], apply: true });
    assert.equal(existsSync(p.dir), false);
    assert.equal(cached(r.key).id, r.id);
    assert.equal(cacheInfo({ clear: true }).removed, 2);
    assert.equal(existsSync(join(r.dir, 'clip.mp4')), true);
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: path } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
  expect(existsSync(join(path, 'render'))).toBe(true);
  expect(hash({ b: 1, a: 2 })).toBe(hash({ a: 2, b: 1 }));
});

it.skipIf(process.platform === 'win32')('符号化が応答しない時は撮影環境の終了で子プロセスも終了する', () => {
  const dir = mkdtempSync(join(path, 'encoder-'));
  // 映像の入力を消費しない代役。古い実装が待ち続ける場合も2秒で終わらせる。
  writeFileSync(join(dir, 'ffmpeg'), [
    '#!/usr/bin/env node',
    "const fs = require('node:fs'), at = process.env.CAPTURE_OUT;",
    "fs.writeFileSync(at + '/started', '');",
    "setTimeout(() => fs.writeFileSync(at + '/leaked', ''), 2000);",
  ].join('\n'), { mode: 0o700 });
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { existsSync } from 'node:fs';
    import { setTimeout as wait } from 'node:timers/promises';
    import { record } from './tools/capture/record.mjs';
    const cancel = new AbortController();
    const rt = {
      signal: cancel.signal, moviePlatform: () => ({}), check() {},
      pixels: { read: () => ({ meta: { tick: 0 }, image: Buffer.alloc(4 * 1024 * 1024) }) },
      async configure() {
        while (!existsSync(process.env.CAPTURE_OUT + '/started')) await wait(10);
        setTimeout(() => cancel.abort(), 50);
      },
    };
    await record(rt, { kind: 'render', plan: { samples: [0] }, output: { format: 'rgba' } })
      .then(() => process.exitCode = 1, () => {});
  `], { encoding: 'utf8', timeout: 15000, env: { ...process.env, PATH: dir + ':' + process.env.PATH, CAPTURE_OUT: dir } });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(existsSync(join(dir, 'started'))).toBe(true);
  expect(existsSync(join(dir, 'leaked'))).toBe(false);
});

it('村の写しは版・ブラウザ・成長日を区別し、壊れた時は使わず、件数に上限がある', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { writeFileSync, readdirSync } from 'node:fs';
    import { join } from 'node:path';
    import assert from 'node:assert/strict';
    import { villageCache, villages } from './tools/capture/villages.mjs';
    const entry = (day = 2, version = 'a', chromium = 'v1') => villageCache('123/knight/' + day, version, { chromium });
    const save = '{"seed":123}';
    assert.equal(entry().write(save), true);
    assert.equal(entry().read(), save);
    for (const other of [entry(3), entry(2, 'b'), entry(2, 'a', 'v2')]) assert.equal(other.read(), undefined);
    const dir = join(process.env.CAPTURE_OUT, 'villages');
    const file = join(dir, readdirSync(dir)[0]);
    for (const bad of ['{', '{"data":"wrong"}']) {
      writeFileSync(file, bad);
      assert.equal(entry().read(), undefined);
    }
    for (let i = 3; i < 14; i++) entry(i).write(save);
    assert.equal(villages().count, villages().capacity);
    assert.equal(entry(13).read(), save);
    assert.equal(villages(true).removed, villages().capacity);
    assert.equal(villages().bytes, 0);
  `], { encoding: 'utf8', env: { ...process.env, CAPTURE_OUT: path } });
  expect(r.stderr).toBe('');
  expect(r.status).toBe(0);
});

it('区間の繰り返し再生では回数を制限し、速度は一定とする', () => {
  expect(parse(['resume', '--seconds', '1', '--repeat', '3', '--speed', '0.5']).request)
    .toMatchObject({ seconds: 1, repeat: 3, speed: 0.5 });
  for (const repeat of [0, 2.1, 101]) expect(() => validate({ cmd: 'resume', repeat })).toThrow(/repeat/);
  for (const speed of [0, 61, [{ time: 1, speed: 0.5 }]]) expect(() => validate({ cmd: 'resume', speed })).toThrow(/speed/);
});
