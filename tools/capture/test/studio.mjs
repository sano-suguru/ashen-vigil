// 実環境で CLI を繰り返し起動する。プレイヤーのセーブデータと他の作業の撮影履歴は変更しない。
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const root = resolve(import.meta.dirname, '../../..');
const out = mkdtempSync(join(tmpdir(), 'lychgate-studio-test-'));
const env = { ...process.env, CAPTURE_OUT: out, CAPTURE_IDLE_MS: '600000', CAPTURE_TIMEOUT_MS: '300000' };
const run = promisify(execFile);
const json = path => JSON.parse(readFileSync(path, 'utf8'));

async function cli(args, success = true) {
  let result;
  try {
    result = await run(process.execPath, ['tools/capture/cli.mjs', ...args], { cwd: root, env, timeout: 340000 });
  } catch (error) {
    if (error.code !== 1 || !error.stdout) throw error;
    result = error;
  }
  const data = JSON.parse(result.stdout);
  assert.equal(data.success, success, JSON.stringify({ args, data }));
  assert.equal(result.code ?? 0, success ? 0 : 1);
  return data;
}

async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate(await cli(['status']))) return;
    await wait(100);
  }
  throw new Error('撮影環境の状態が変わりません');
}

try {
  const start = performance.now();
  // 編集時に作業ディレクトリが変わると、相対パスで指定した連番画像を参照できなくなる。
  const editor = mkdtempSync(join(out, 'editor-'));
  copyFileSync(join(root, 'tools/trailer/make.sh'), join(editor, 'make.sh'));
  writeFileSync(join(editor, 'compose.py'),
    'import os, sys\nprint(sys.argv[1], os.path.abspath(os.environ["CAPTURE_OUT"]))\n');
  const pair = await run('bash', [join(editor, 'make.sh')], { cwd: out, env: { ...env, CAPTURE_OUT: 'test frames' } });
  assert.deepEqual(pair.stdout.trim().split('\n'), ['steam', 'x'].map(k => k + ' ' + join(out, 'test frames')));
  assert.equal((await cli(['status'])).running, false);
  const first = await cli(['start']);
  assert.equal(first.healthy, true);
  assert.equal(first.timeoutMs, +env.CAPTURE_TIMEOUT_MS);
  assert.equal((await cli(['start'])).pid, first.pid);

  assert.ok((await cli(['catalog'])).enemies.includes('zombie'));
  assert.equal((await cli(['validate', 'parry'])).valid, true);
  await cli(['validate', 'parry', '--set', '{"enemies":{"kinds":["typo"]}}'], false);
  const pending = cli(['load', 'parry']);
  await until(s => s.busy === 'load');
  assert.match((await cli(['start'], false)).error, /実行中/);
  assert.match((await cli(['seek', '--time', '0'], false)).error, /実行中/);
  assert.equal((await pending).reuse, 'none');
  assert.equal((await cli(['status'])).pid, first.pid);
  assert.equal((await cli(['inspect', '--target', 'hero'])).hero.alive, true);
  await cli(['edit', '--set', '{"typo":123}'], false);
  await cli(['camera', '--target', 'enemy:999999'], false);
  assert.equal((await cli(['recipe'])).scene.name, 'parry');
  assert.equal((await cli(['step', '--frames', '7'])).tick, 7);
  await cli(['resume', '--seconds', '0.1']);
  await until(s => !s.playing);
  assert.equal((await cli(['pause'])).tick, 13);
  const untilParry = await cli(['advance', '--until', 'parry', '--seconds', '2']);
  assert.equal(untilParry.tick, untilParry.found.tick);
  const mid = await cli(['save', 'duel']);
  // 出力設定を間違えたり、実在しない集落を指定したりしても調整中の戦闘とカメラを失わない。
  const beforeFailure = await cli(['recipe']);
  for (const request of [
    ['still', 'holy', '--size', '405x720'], ['preview', 'holy', '--fps', '61'],
    ['compare', 'holy', '--fx', 'typo'], ['frames', 'title', '--hud'],
    ['preview', 'holy', '--speed', '0'], ['preview', 'holy', '--duration', '-1'],
    ['still', 'holy', '--times', '1,0'], ['still', 'holy', '--target', 'enemy:999999'],
  ]) {
    await cli(request, false);
    const current = await cli(['recipe']);
    for (const key of ['scene', 'tick', 'camera']) assert.deepEqual(current[key], beforeFailure[key]);
  }
  await cli(['edit', '--set', '{"settlement":999999}'], false);
  const unchanged = await cli(['recipe']);
  for (const key of ['scene', 'tick', 'camera']) assert.deepEqual(unchanged[key], beforeFailure[key]);
  assert.equal((await cli(['save', 'after-failure'])).digest, mid.digest);
  await cli(['camera', '--target', 'enemies', '--angle', '10']);
  const withEnemies = await cli(['recipe']);
  await cli(['edit', '--set', '{"enemies":null}'], false);
  for (const key of ['scene', 'tick', 'camera']) assert.deepEqual((await cli(['recipe']))[key], withEnemies[key]);
  const search = await cli(['search', '--peak', '--seconds', '0']);
  const chosenPeak = await cli(['pick', search.candidates[0].id]);
  assert.deepEqual(chosenPeak.camera, withEnemies.camera);
  await cli(['restore', 'duel']);
  const end = await cli(['find', '--event', 'parry', '--then', 'hit', '--seconds', '2']);
  assert.equal(end.found.tick, untilParry.tick);
  assert.equal((await cli(['restore', 'duel'])).mode, 'memory');

  const one = await cli(['still', '--fresh']);
  // 反撃まで同じ角度で見える列を比較画像から選び、パリィの瞬間を再現する。
  const sequence = await run(process.execPath, ['tools/capture/examples/compare-events.mjs', 'parry', 'hit'],
    { cwd: root, env, timeout: 340000 });
  const grid = JSON.parse(sequence.stdout);
  assert.deepEqual(grid.rows.map(r => r.event), ['parry', 'hit']);
  assert.equal(grid.rows[0].time, untilParry.found.time);
  assert.ok(grid.rows[1].time > grid.rows[0].time);
  assert.equal(grid.columns.length, 8);
  assert.ok(grid.columns.every(c => c.ok === !!c.pick));
  assert.equal((await cli(['verify', grid.id])).count, 16);
  const view = grid.columns.find(c => c.ok);
  const pickedView = await cli(['pick', view.pick]);
  assert.equal(pickedView.camera.angle, view.angle);
  assert.equal(pickedView.digest, mid.digest);
  await cli(['restore', 'duel']);
  // 門がない村やその場にいない人物が混じっても、撮れる構図の比較は続ける。
  const absent = { camera: { target: 'enemy:99999999' } };
  const mixed = await cli(['compare', '--event', 'parry', '--variants', JSON.stringify([
    { clearEnemies: true, enemies: null }, { buildings: [{ id: 99999999, op: 'break' }] }, absent, {},
  ])]);
  assert.deepEqual(mixed.omitted.map(c => c.index), [0, 1, 2]);
  assert.match(mixed.omitted[1].reason, /建物/);
  assert.match(mixed.omitted[2].reason, /camera.target/);
  assert.equal(mixed.candidates[0].id, mixed.id + '-01');
  assert.equal(mixed.candidates[0].index, 3);
  const empty = await cli(['compare', '--variants', JSON.stringify([absent])], false);
  assert.match(empty.error, /camera.target/);
  assert.equal(empty.omitted.length, 1);
  assert.match((await cli(['compare', '--variants', '[{"bad":1},{}]'], false)).error, /bad/);
  // 初期配置に成功しても、途中で変更する建物がない場合がある。探索中も撮影中もその候補だけを外す。
  const later = { actions: [{ at: 0.5, building: { id: 99999999, op: 'break' } }] };
  for (const when of [['--time', '1'], ['--event', 'parry']]) {
    const result = await cli(['compare', ...when, '--variants', JSON.stringify([later, {}])]);
    assert.deepEqual(result.omitted.map(c => c.index), [0]);
    assert.match(result.omitted[0].reason, /建物/);
    assert.deepEqual(result.candidates.map(c => c.index), [1]);
    assert.equal((await cli(['recipe'])).tick, untilParry.tick);
  }
  // 先頭のシーンを読み込めない場合は最初に読み込めたシーンを保持し、すべて失敗した場合は直前の戦闘を維持する。
  const missing = { name: 'missing', duration: 2, settlement: 99999999 };
  const none = await cli(['compare', '--scenes', JSON.stringify([missing])], false);
  assert.deepEqual(none.omitted.map(c => c.index), [0]);
  assert.equal((await cli(['recipe'])).tick, untilParry.tick);
  const typo = await cli(['compare', '--scenes', JSON.stringify([missing, { ...missing, typo: 1 }, 'parry'])], false);
  assert.match(typo.error, /typo/);
  const listed = await cli(['compare', '--scenes', JSON.stringify([missing, 'parry']), '--event', 'parry']);
  assert.deepEqual(listed.omitted.map(c => c.index), [0]);
  assert.match(listed.omitted[0].reason, /集落/);
  assert.equal(listed.candidates[0].index, 1);
  assert.equal(listed.candidates[0].id, listed.id + '-01');
  assert.equal((await cli(['recipe'])).tick, 0);
  assert.equal((await cli(['pick', listed.candidates[0].id])).digest, mid.digest);
  // 各シーンの最初のフレームにその日付や天候が反映され、比較後は元の時点から再開できる。
  const angles = '22.5,112.5,337.5';
  const hud = await cli(['compare', '--hud', '--time', '0', '--angles', angles, '--variants', '[{"weather":"clear"},{"weather":"snow"}]']);
  const titles = json(hud.manifest).frames.map(f => f.hudText);
  assert.equal(titles.length, 6);
  titles.forEach((title, i) => assert.match(title, i < 3 ? /晴れ/ : /雪/));
  assert.equal((await cli(['recipe'])).tick, untilParry.tick);
  const clearSubject = `enemy:${untilParry.found.target}`;
  const many = await cli(['compare', '--angles', angles, '--expect', JSON.stringify({ unobstructed: true, clearSubject })]);
  assert.ok(many.candidates.every(c => c.subject.id === clearSubject && c.subject.present));
  // 同じ3方向を2種類の天候で撮った比較画像でも、天候の境界をまたがずに1行3枚で並べる。
  const pngWidth = path => readFileSync(path).readUInt32BE(16);
  assert.equal(json(hud.manifest).sheetColumns, 3);
  assert.equal(pngWidth(hud.sheet), pngWidth(many.sheet));
  assert.equal(many.candidates.length, 3);
  assert.equal(many.timing.sharedSteps, untilParry.tick);
  assert.ok(many.timing.cameraMs > 0 && many.timing.cameraMs <= many.timing.totalMs);
  assert.equal(json(many.manifest).timing.cameraMs, many.timing.cameraMs);
  assert.ok(json(many.manifest).candidates.every(c => c.digest === mid.digest));
  const chosen = many.candidates.find(c => c.ok);
  assert.equal((await cli(['pick', chosen.id])).same, true);
  assert.equal((await cli(['recipe'])).camera.angle, chosen.angle);
  assert.equal((await cli(['verify', many.id])).ok, true);
  await cli(['restore', 'duel']);
  const args = ['--event', 'parry', '--before', '0.25', '--end', '2', '--size', '384x216', '--expect', JSON.stringify({ clearSubject })];
  const master = await cli(['render', ...args, '--fps', '30']);
  const backup = readFileSync(master.output);
  // WebGL の画素は下から上に並ぶ。動画の先頭フレームをデコードして通常の PNG と同じ向きであることを確認する。
  const reference = await cli(['still', '--time', String(master.times[0]), '--size', '384x216']);
  const decode = async path => (await run('ffmpeg', ['-v', 'error', '-i', path, '-frames:v', '1',
    '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer' })).stdout;
  const frame = await decode(master.output), image = await decode(reference.output);
  assert.equal(frame.length, 384 * 216 * 3);
  assert.equal(image.length, frame.length);
  const difference = frame.reduce((sum, v, i) => sum + Math.abs(v - image[i]), 0) / frame.length;
  assert.ok(difference < 6, `PNG と本番映像の色・向きが異なります（平均差 ${difference}）`);
  const preview = await cli(['preview', ...args, '--fps', '15', '--angle', '22.5']);
  assert.equal(master.digest, end.endDigest);
  assert.equal(preview.digest, end.endDigest);
  assert.equal(preview.counts.parry, 1);
  for (const result of [master, preview]) {
    assert.ok(json(result.manifest).frames.every(f => f.subject.id === clearSubject && f.subject.screen.inFrame));
    assert.equal(result.eventView.tick, untilParry.tick);
    assert.equal(result.eventView.inFrame, true);
    assert.equal(result.eventView.heroInvolved, true);
  }
  assert.deepEqual(json(master.manifest).events, json(preview.manifest).events);
  assert.deepEqual((await cli(['inspect'])).size, [384, 216]);
  assert.equal((await cli(['still'])).id, one.id);
  assert.deepEqual((await cli(['inspect'])).size, [640, 360]);
  const reused = await cli(['preview', ...args, '--fps', '15', '--angle', '22.5']);
  assert.deepEqual((await cli(['inspect'])).size, [384, 216]);
  assert.equal(reused.cacheHit, true);
  assert.equal(reused.id, preview.id);
  writeFileSync(preview.output, backup.subarray(0, 12));
  await cli(['verify', preview.id], false);
  const fresh = await cli(['preview', ...args, '--fps', '15', '--angle', '22.5']);
  assert.notEqual(fresh.id, preview.id);
  await cli(['prune', '--ids', master.id, '--apply'], false);
  await cli(['prune', '--ids', preview.id, '--apply']);
  assert.deepEqual(readFileSync(master.output), backup);
  assert.equal((await cli(['verify', master.id])).ok, true);
  const missingEnemy = await cli(['still', '--expect', '{"clearSubject":"enemy:9999999"}'], false);
  assert.match(missingEnemy.validation.errors.join(), /enemy:9999999/);
  assert.equal((await cli(['verify', missingEnemy.id], false)).ok, false);
  const failed = await cli(['still', '--expect', '{"minEnemies":10000}'], false);
  assert.match(failed.validation.errors.join(), /敵/);
  assert.equal((await cli(['recipe'])).tick, untilParry.tick);
  // 戦闘は終点まで進むが、10 fps では最終フレーム（tick 60）後のパリィ（tick 65）は映らない。
  const tail = await cli(['preview', '--time', '0.9', '--end', '1.1', '--fps', '10', '--size', '384x216',
    '--expect', '{"events":["parry"]}'], false);
  assert.equal(tail.counts.parry, undefined);
  assert.equal(tail.afterLastFrame.parry, 1);
  assert.equal(json(tail.manifest).tailEvents.find(e => e.type === 'parry').tick, untilParry.tick);
  const smooth = await cli(['replay', tail.id, '--fps', '60']);
  assert.ok(smooth.same);
  assert.equal(smooth.counts.parry, 1);
  assert.equal(smooth.afterLastFrame, undefined);
  assert.equal((await cli(['recipe'])).tick, 54);
  // 先頭フレームを死亡時（tick 48）に合わせると、開始予定時刻（tick 47）の出現イベントは検証対象から外れる。
  const entrance = { at: 0.78, spawn: { count: 1 } };
  const short = { name: '先頭', duration: 1, time: 'morning', clearEnemies: true, actions: [entrance, { at: 0.8, die: true }] };
  const lead = await cli(['preview', JSON.stringify(short), '--event', 'death', '--before', '0.02', '--after', '0.2',
    '--fps', '15', '--size', '384x216', '--expect', '{"events":["spawn"]}'], false);
  assert.equal(lead.times[0], 0.8);
  assert.equal(lead.counts.death, 1);
  assert.equal(lead.counts.spawn, undefined);
  assert.equal(lead.beforeFirstFrame.spawn, 1);
  assert.equal((await cli(['analyze', lead.id])).beforeFirstFrame.spawn, 1);
  assert.equal((await cli(['analyze', tail.id])).afterLastFrame.parry, 1);
  assert.equal(json(lead.manifest).leadEvents.find(e => e.type === 'spawn').tick, 47);
  assert.match((await cli(['verify', lead.id], false)).errors.join(), /spawn/);
  // 30 fps の本番動画には出現イベントが含まれる。15 fps のプレビューでは先頭フレームより前に発生している。
  const leading = await cli(['render', JSON.stringify(short), '--event', 'death', '--before', '0.035', '--after', '0.2', '--size', '320x180']);
  assert.equal(leading.counts.spawn, 1);
  // シーンの既定の長さを超えて検出したイベントも、照明を変えて同じ時刻に撮影できる。
  await cli(['load', JSON.stringify({ ...short, duration: 0.2, light: 'dusk' })]);
  const late = await cli(['find', '--event', 'death', '--seconds', '1']);
  const lights = await cli(['compare', '--event', 'death', '--lights', 'dusk,noon,dusk', '--size', '320x180']);
  assert.deepEqual(lights.candidates.map(c => c.time), [late.found.time, late.found.time, late.found.time]);
  // 先頭フレームより前の出現イベントも、シーン開始からの発生順には含める。
  const twice = { ...short, actions: [entrance, { at: 0.8, spawn: { count: 1 } }] };
  const second = await cli(['still', JSON.stringify(twice), '--event', 'spawn', '--occurrence', '2', '--before', '0.02',
    '--stills', '1', '--size', '384x216']);
  assert.equal(second.counts.spawn, 1);
  assert.equal(second.eventView.tick, json(second.manifest).focus.tick);
  assert.equal(json(second.manifest).priorOccurrences, 1);
  const step = await cli(['batch', JSON.stringify([{ cmd: 'load', scene: 'archer' }, { cmd: 'advance', until: 'arrow' },
    { cmd: 'save', name: 'arrow' }, { cmd: 'advance', until: 'arrowHit' }, { cmd: 'restore', name: 'arrow' }, { cmd: 'advance', until: 'arrowHit' }])]);
  assert.deepEqual(step.results[3].found, step.results[5].found);
  const shots = await cli(['compare', '--event', 'arrowHit', '--target', 'hero', '--keys', '[]',
    '--frame', '0.24', '--anchor', '[0.41,0.32]', '--angles', '67.5,202.5', '--expect', '{"eventInFrame":true}']);
  assert.deepEqual(shots.candidates.map(c => c.ok), [true, false]);
  assert.deepEqual(shots.candidates.map(c => c.eventView.x), Array(2).fill(step.results[3].found.x));
  assert.equal((await cli(['verify', shots.id])).approved, 1);
  await cli(['load', 'holy']);
  // 雲の影が落ちる聖都では、2枚目以降に最初の角度の影を流用すると単独撮影と画素が変わる。
  const clouds = await cli(['compare', '--angles', '22.5,67.5', '--time', '1']);
  assert.equal(clouds.timing.sharedSteps, 60);
  assert.equal((await cli(['pick', clouds.candidates[1].id])).same, true);
  const single = await cli(['still', '--size', '640x360', '--fresh']);
  assert.equal(json(single.manifest).files[0].hash, json(clouds.manifest).files[1].hash);
  await cli(['load', 'holy']);
  assert.equal((await cli(['edit', '--set', '{"duration":8}'])).camera.keys[0].time, 8);
  await cli(['load', 'parry']);
  await cli(['still', '--fx', 'low', '--fresh']);
  await cli(['seek', '--time', String(mid.time)]);
  const high = await cli(['still', '--fx', 'high', '--fresh']);
  assert.deepEqual(readFileSync(high.output), readFileSync(one.output), '前に撮った画面効果で同じ静止画が変わる');
  const same = await cli(['still', 'parry', '--time', String(mid.time), '--fresh']);
  assert.equal(same.digest, one.digest);
  assert.deepEqual(readFileSync(same.output), readFileSync(one.output), '順序・解像度を替えても同じシーンで同じ静止画になる');
  const again = await cli(['replay', master.id, '--as', 'preview', '--angle', '22.5', '--size', '384x216']);
  assert.equal(again.same, true);
  assert.equal(again.fps, 15);
  const script = join(out, 'shot.json');
  writeFileSync(script, JSON.stringify(await cli(['recipe', again.id])));
  assert.equal((await cli(['batch', script])).results[1].digest, again.digest);
  // 読み込めない撮影記録があっても前後の素材を再撮影し、撮影と再現の成否を別々に返す。
  const recheck = await run(process.execPath, ['tools/capture/examples/recheck.mjs', one.id, 'missing', master.id, leading.id],
    { cwd: root, env, timeout: 340000 }).catch(error => error);
  assert.equal(recheck.code, 1);
  const report = JSON.parse(recheck.stdout);
  assert.equal(report.success, false);
  assert.deepEqual(report.results.map(r => r.success), [true, false, true, true]);
  assert.deepEqual(report.sheets[0].originals, [one.id, master.id, leading.id]);
  assert.equal((await cli(['verify', report.sheets[0].id])).count, 6);
  const lower = report.results[3];
  assert.equal((await cli(['analyze', lower.id])).beforeFirstFrame.spawn, 1);
  assert.ok(lower.same && lower.sameTimes && lower.sameEvents);
  assert.equal(report.results[2].sameEvents, true);
  assert.deepEqual(report.results[2].ticks, [untilParry.tick, untilParry.tick]);
  assert.deepEqual(readFileSync(master.output), backup);
  await cli(['reset']);
  assert.equal((await cli(['status'])).scene, undefined);
  assert.equal((await cli(['restore', 'duel'])).same, true);
  const village = ['load', 'village', '--set', '{"grow":1,"resumeVillage":true}'];
  // 保存先を作成できない間は警告し、復旧後は同じシーンの村を育て直さずに保存する。
  const blocked = join(out, 'villages');
  writeFileSync(blocked, '', { flag: 'wx' });
  const failedWrite = await cli(village);
  assert.match(failedWrite.villageWarning, /村の写しを残せません/);
  assert.ok(!('villageData' in failedWrite));
  rmSync(blocked);
  const made = await cli(village);
  assert.equal(made.reuse, 'scene');
  assert.equal(made.growthMs, 0);
  assert.equal(made.villageStored, true);
  assert.ok(!('villageData' in made));
  assert.equal((await cli(village)).villageStored, undefined);
  const morning = await cli(['save', 'morning']);
  assert.equal((await cli(['cache'])).villages.count, 1);
  await cli(['stop']);
  assert.equal((await cli(['status'])).running, false);
  const sheet = await cli(['sheet', '--columns', '2', '--ids', [one.id, master.id + '@2', master.id, chosen.id, master.id + '@2'].join(',')]);
  assert.deepEqual(sheet.candidates.map(x => x.index), [0, 2, json(master.manifest).frames.findIndex(f => f.tick === untilParry.tick),
    many.candidates.indexOf(chosen), 2]);
  assert.equal(json(sheet.manifest).sheetColumns, 2);
  assert.ok(pngWidth(sheet.sheet) < pngWidth(many.sheet));
  assert.equal((await cli(['verify', sheet.id])).count, 5);
  assert.equal((await cli(['status'])).running, false);
  env.CAPTURE_IDLE_MS = '3000';
  const restarted = await cli(['start']);
  assert.notEqual(restarted.pid, first.pid);
  const reusedVillage = await cli(village);
  assert.equal(reusedVillage.reuse, 'village');
  assert.equal(reusedVillage.growthMs, 0);
  assert.equal((await cli(['save', 'morning-again'])).digest, morning.digest);
  assert.equal((await cli(['cache', '--clear'])).villages.removed, 1);
  const fromSheet = await cli(['pick', sheet.candidates[2].id]);
  assert.equal(fromSheet.tick, untilParry.tick);
  assert.equal(fromSheet.digest, mid.digest);
  const restored = await cli(['restore', 'duel']);
  assert.equal(restored.mode, 'replay');
  assert.equal(restored.same, true);
  assert.equal(restored.digest, mid.digest);
  // 再生中はアイドルタイムアウトを超えても撮影プロセスが停止せず、再生後に自動終了する。
  await cli(['resume', '--seconds', '0.5', '--speed', '0.1']);
  await wait(restarted.idleMs + 250);
  assert.equal((await cli(['status'])).running, true);
  await until(s => !s.playing);
  assert.equal((await cli(['status'])).tick, restored.tick + 30);
  await wait(restarted.idleMs + 500);
  assert.equal((await cli(['status'])).running, false);
  env.CAPTURE_IDLE_MS = '600000';
  // reset ではブラウザの再起動にもタイムアウトが適用される。
  env.CAPTURE_TIMEOUT_MS = '30';
  await cli(['start']);
  assert.match((await cli(['reset'], false)).error, /制限時間/);
  await until(s => !s.running);
  env.CAPTURE_TIMEOUT_MS = '300000';
  const solo = await cli(['--once', 'load', 'parry']);
  assert.equal(solo.scene.name, 'parry');
  assert.equal((await cli(['status'])).running, false);
  console.log(JSON.stringify({ success: true, pid: first.pid, parry: untilParry.tick, arrowHit: step.results[3].found.tick,
    digest: end.endDigest, identicalPng: true, elapsedMs: performance.now() - start }));
} finally {
  const s = await cli(['status']);
  if (s.running && !s.busy) await cli(['stop']);
  if (!s.busy) rmSync(out, { recursive: true, force: true });
}
