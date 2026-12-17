// 実環境で複数回 CLI を起動する試験。プレイヤーのセーブと、他の作業の撮影履歴には触らない。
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
  // 編集のためにディレクトリを移ると、相対指定した連番が見つからなくなる。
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
  // 構文が正しくても実在しない集落を指定したとき、調整中の戦闘とカメラを失わない。
  const beforeFailure = await cli(['recipe']);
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
  const many = await cli(['compare', '--angles', '22.5,112.5,337.5', '--expect', '{"unobstructed":true}']);
  assert.equal(many.candidates.length, 3);
  assert.ok(json(many.manifest).candidates.every(c => c.digest === mid.digest));
  const chosen = many.candidates.find(c => c.ok);
  assert.equal((await cli(['pick', chosen.id])).same, true);
  assert.equal((await cli(['recipe'])).camera.angle, chosen.angle);
  assert.equal((await cli(['verify', many.id])).ok, true);
  await cli(['restore', 'duel']);
  const args = ['--event', 'parry', '--before', '0.25', '--end', '2', '--size', '384x216'];
  const master = await cli(['render', ...args, '--fps', '30']);
  const backup = readFileSync(master.output);
  // WebGL の画素は下から上に並ぶ。動画の最初のフレームを通常の PNG と同じ向きで復号できること。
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
  const failed = await cli(['still', '--expect', '{"minEnemies":10000}'], false);
  assert.match(failed.validation.errors.join(), /敵/);
  assert.equal((await cli(['recipe'])).tick, untilParry.tick);
  const step = await cli(['batch', JSON.stringify([{ cmd: 'load', scene: 'archer' }, { cmd: 'advance', until: 'arrow' },
    { cmd: 'save', name: 'arrow' }, { cmd: 'advance', until: 'arrowHit' }, { cmd: 'restore', name: 'arrow' }, { cmd: 'advance', until: 'arrowHit' }])]);
  assert.deepEqual(step.results[3].found, step.results[5].found);
  await cli(['load', 'holy']);
  assert.equal((await cli(['edit', '--set', '{"duration":8}'])).camera.keys[0].time, 8);
  await cli(['load', 'parry']);
  await cli(['still', '--fx', 'low', '--fresh']);
  await cli(['seek', '--time', String(mid.time)]);
  const high = await cli(['still', '--fx', 'high', '--fresh']);
  assert.deepEqual(readFileSync(high.output), readFileSync(one.output), '前に撮った画面効果で同じ静止画が変わる');
  const same = await cli(['still', 'parry', '--time', String(mid.time), '--fresh']);
  assert.equal(same.digest, one.digest);
  assert.deepEqual(readFileSync(same.output), readFileSync(one.output), '順序・解像度を替えても同じ場面で同じ静止画になる');
  const again = await cli(['replay', master.id, '--as', 'preview', '--angle', '22.5', '--size', '384x216']);
  assert.equal(again.same, true);
  assert.equal(again.fps, 15);
  const script = join(out, 'shot.json');
  writeFileSync(script, JSON.stringify(await cli(['recipe', again.id])));
  assert.equal((await cli(['batch', script])).results[1].digest, again.digest);
  await cli(['reset']);
  assert.equal((await cli(['status'])).scene, undefined);
  assert.equal((await cli(['restore', 'duel'])).same, true);
  const village = ['load', 'village', '--set', '{"grow":1,"resumeVillage":true}'];
  const made = await cli(village);
  assert.equal(made.villageStored, true);
  assert.ok(!('villageData' in made));
  const morning = await cli(['save', 'morning']);
  assert.equal((await cli(['cache'])).villages.count, 1);
  await cli(['stop']);
  assert.equal((await cli(['status'])).running, false);
  const sheet = await cli(['sheet', '--ids', [one.id, master.id + '@2', master.id, chosen.id, master.id + '@2'].join(',')]);
  assert.deepEqual(sheet.candidates.map(x => x.index), [0, 2, json(master.manifest).frames.findIndex(f => f.tick === untilParry.tick),
    many.candidates.indexOf(chosen), 2]);
  assert.equal((await cli(['verify', sheet.id])).count, 5);
  assert.equal((await cli(['status'])).running, false);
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
  await cli(['stop']);
  // reset はブラウザの再起動にも制限時間を適用する。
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
