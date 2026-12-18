// カメラの投影と画像からの推定を分ける。警告の件数で迫力や美しさの順は決めない。
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileHash, mediaPath, readTake } from './files.mjs';
import { ticks } from './plan.mjs';

function pixel(value, size) { return Math.max(0, Math.min(size - 1, Math.round(value * size))); }

// バージョンが変わると同じ入力でもイベントの発生時刻がずれる場合がある。指定したイベントと撮影フレームの両方を確認する。
function matchFocus({ focus, events, frames, range, priorOccurrences }) {
  if (!focus) return { index: -1 };
  const { type, tick } = focus;
  const occurrence = range?.occurrence ?? 1;
  const fail = (reason, changes) => ({ index: -1, mismatch: { type, tick, occurrence, reason, changes } });
  // 住民による撃破には主人公の ID が付かない。行動者や標的の有無も区別する。
  const keys = ['tick', 'actor', 'target', 'sid', 'kind', 'step', 'count', 'kills', 'stage'];
  const matches = events.filter(e => !e.setup && !e.abstract && e.type === type);
  // 発生順を記録していない旧形式では、完全に一致するイベントがなければ同じ tick のイベントと比較する。
  const actual = priorOccurrences == null
    ? matches.find(e => keys.every(k => e[k] === focus[k])) ?? matches.find(e => e.tick === tick)
    : matches[occurrence - 1 - priorOccurrences];
  if (!actual) return fail('missing');
  const changed = keys.filter(k => focus[k] !== actual[k]);
  if (changed.length) return fail('changed', Object.fromEntries(changed.map(k => [k, [focus[k] ?? null, actual[k] ?? null]])));
  const index = frames.findIndex(f => f.tick === tick);
  return index < 0 ? fail('skipped') : { index };
}

export function focusIndex(take) {
  return matchFocus(take).index;
}

function explainFocus({ type, tick, occurrence, reason, changes }) {
  const label = `${occurrence} 回目の ${type}（指定 tick ${tick}）`;
  if (reason === 'skipped') return `${label}のコマがありません。撮影区間と fps を確認してください`;
  if (reason === 'missing') return `${label}が撮影区間にありません。find で時刻と回数を確認してください`;
  const diff = Object.entries(changes).map(([k, [a, b]]) => `${k} ${a ?? 'なし'} → ${b ?? 'なし'}`);
  return `${label}が元の記録と異なります（${diff.join('、')}）。find で確認し、選び直す時は recipe で条件を取り出し、指定した ID を確かめてから batch で実行してください`;
}

/** 比較画像には、等間隔の抽出で選ばれなかった場合も指定イベントのフレームを含める。 */
export function sheetFrames(take) {
  const frames = take.frames;
  const index = focusIndex(take);
  const selected = new Set();
  if (frames.length > 8 && (['preview', 'render', 'frames'].includes(take.kind) || frames.length > 100)) {
    for (let i = 0; i < 8; i++) selected.add(Math.round(i * (frames.length - 1) / 7));
    if (index >= 0 && !selected.has(index)) {
      const inside = [...selected].slice(1, -1);
      selected.delete(inside.reduce((a, b) => Math.abs(a - index) < Math.abs(b - index) ? a : b));
      selected.add(index);
    }
  }
  return frames.map((f, i) => {
    const c = take.candidates?.[i], scene = c?.recipe.scene ?? take.recipe.scene;
    const moment = index === i ? take.focus.type : null;
    const place = c?.place ?? scene.name;
    const note = [moment, place === moment ? null : place, scene.light ?? scene.time, f.weather, `frame ${f.camera.frame.toFixed(3)}`]
      .filter(v => v != null && /^[ -~]+$/.test(String(v))).join('   ');
    return {
      label: `${f.id ?? '#' + i}   ${f.time.toFixed(3)}s   ${f.camera.angle.toFixed(1)} deg`,
      selected: !selected.size || selected.has(i), note, focus: !!moment,
      check: (c?.validation ?? take.validation)?.ok === false,
      center: [pixel(f.hero.screen.u, 96), pixel(f.hero.screen.v, 54)],
    };
  });
}

const run = promisify(execFile);

export async function analyze(take, makeSheet, signal) {
  const { width, height, fps } = take.output;
  const frames = sheetFrames(take);
  const files = take.files.filter(f => f.name !== 'sheet.png').map(f => mediaPath(take.dir, f.name));
  const sheet = makeSheet ? join(take.dir, 'sheet.png') : undefined;
  return runAnalysis({ width, height, fps, frames, files, sheet, columns: take.sheetColumns }, signal);
}

export async function runAnalysis(input, signal) {
  // デコード中も status に応答できるように非同期で検証し、撮影環境の終了時に検証も中止する。
  const result = run('python3', [join(import.meta.dirname, 'analyze.py')], {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300000, signal,
  });
  // 検証プロセスが先に異常終了した場合は、標準入力の書き込みエラーよりも検証エラーを優先して報告する。
  result.child.stdin.on('error', () => {});
  result.child.stdin.end(JSON.stringify(input));
  try { return JSON.parse((await result).stdout); }
  catch (e) {
    throw new Error(e.stderr?.trim() || `映像を検査できません。Python、Pillow、ffmpeg、ffprobe を確認してください。 ${e.message}`);
  }
}

export function requireLocation(type, ...checks) {
  if ((!type || type === 'season') && checks.some(e => e?.eventInFrame != null)) {
    throw new Error('expect.eventInFrame には発生地点のあるイベントを --event で指定してください。例 --event arrowHit');
  }
}

function occlusion(screen, name, check, error, warn) {
  if (screen.occlusion !== 'possible') return;
  const detail = screen.blocker ? `（${screen.blocker.id}、${screen.blocker.samples}/3点）` : '';
  const legsOnly = screen.covered?.length === 1 && screen.covered[0] === 'legs';
  const reject = check && !(check === 'upper' && legsOnly);
  (reject ? error : warn)(`${name}の${legsOnly ? '脚' : '体'}が建物か木、柵などに隠れる可能性があります` + detail);
}

export function evaluate(take, stats) {
  const { expect, output, frames, events } = take;
  const errors = new Map(), warnings = new Map();
  const add = (list, why, i) => { if (!list.has(why)) list.set(why, i === undefined ? why : `${i} コマ目（${frames[i].time.toFixed(3)} 秒） ${why}`); };
  const card = take.recipe.scene.preset === 'title';
  const choice = take.recipe.scene.preset === 'choose';
  let frozen = 0;
  if (take.plan && (take.plan.samples.length !== frames.length ||
      frames.some((f, i) => f.index !== i || f.tick !== take.plan.samples[i]))) add(errors, '撮影予定と記録のコマ・時刻が異なります');
  if (take.expectedDigest && take.digest !== take.expectedDigest) add(errors, '再生結果が元の戦闘と異なります。イベントと撮影条件を確認してください');
  if (!frames.length || frames.length !== stats.length) add(errors, '予定のコマが不足しています');
  for (const [i, f] of frames.entries()) {
    const stat = stats[i], screen = f.hero.screen;
    const error = reason => add(errors, reason, i);
    const warn = reason => add(warnings, reason, i);
    if (!stat || !f.ready || f.loading) { error('描画が完了していません'); continue; }
    if (f.hud !== output.hud || (!choice && f.menu !== 'none') || (choice && f.menu === 'none')) error('HUD またはメニューが指定と異なります');
    const fading = card && f.time < 0.75;
    if (stat.min > 250 || !fading && (stat.max < 6 || stat.contrast < 0.35)) error('全面がほぼ単色です。光と描画状態を確認してください');
    if (stat.mean < 19 && !card) warn('暗い画面です。松明・時刻・light を確認してください');
    if (stat.mean > 230) warn('明るい画面です。雪や光を確認してください');
    if (f.lost?.length) warn('追従先が画面から消えました。inspect で ID を確認してください');
    if (f.clamped) warn('カメラが世界の端で制限されています');
    if (f.heroVisible && screen.edge < 0.025) warn('主人公の体が画面端にかかる可能性があります');
    if (f.heroVisible && stat.heroContrast < 8) warn('主人公の付近の明暗差が小さく、背景と重なって見える可能性があります');
    if (f.heroVisible) occlusion(screen, '主人公', expect.unobstructed, error, warn);
    if (expect.clearSubject) {
      const id = expect.clearSubject, s = f.subject;
      if (s?.id !== id || !s.present) error(`${id} が見つからないか表示対象外です。inspect で ID、生死、出現時刻、屋内かを確認してください`);
      else if (!s.screen?.inFrame || s.screen.occlusion === 'terrain') error(`${id} が画面外か地形の陰です。角度や target を確認してください`);
      else {
        occlusion(s.screen, id, true, error, warn);
        const margin = s.screen.edge;
        if (expect.minSubjectMargin != null && (!Number.isFinite(margin) || margin < expect.minSubjectMargin)) {
          error(`${id} の画面端までの推定余白が不足しています（${margin ?? '不明'}、下限 ${expect.minSubjectMargin}）。被写体を target に加え、fit か frame を調整してください`);
        } else if (margin < 0) warn(`${id} の体が画面端にかかる可能性があります。画像を確認してください`);
      }
    }
    if (f.heroVisible && f.enemyOverlap > 0) warn('手前の敵が主人公の中心に重なっている可能性があります。画像を確認してください');
    if (expect.maxEnemyOverlap != null) {
      if (!f.heroVisible || f.enemyOverlap == null) error('主人公と敵の重なりを調べられません。主人公が画面に入る構図で撮り直してください');
      else if (f.enemyOverlap > expect.maxEnemyOverlap) error(`主人公に重なる手前の敵が推定${expect.maxEnemyOverlap}体を超えます。角度を変えてください`);
    }
    if (expect.unobstructed && !f.heroVisible) error('主人公が画面外にいます');
    if (expect.heroVisible != null && expect.heroVisible !== f.heroVisible) error('主人公の投影位置が期待と違います。target や frame を確認してください');
    if (expect.alive != null && f.hero.alive !== expect.alive) error('主人公の生死が期待と違います');
    if (f.visibleEnemies < (expect.minEnemies ?? 0)) error(`画面内の敵が ${expect.minEnemies} 体に達していません。frame か radius を調整してください`);
    if (expect.maxOffset != null && Math.hypot(screen.u - 0.5, screen.v - 0.5) > expect.maxOffset) error('主人公が中心から離れすぎています');
    if (expect.minHeight != null && screen.height < expect.minHeight) error('主人公が小さすぎます。frame を大きくしてください');
    if (i && take.kind !== 'compare' && take.kind !== 'still') {
      const a = frames[i - 1].camera, b = f.camera;
      const angle = Math.abs(((b.angle - a.angle) % 360 + 540) % 360 - 180);
      if (Math.hypot(b.x - a.x, b.y - a.y) * b.zoom > output.height * 0.3 || angle > 25 || Math.abs(Math.log(b.frame / a.frame)) > 0.3) {
        warn('カメラが急に動いています。キーの間隔か lag を確認してください');
      }
      frozen = stat.diff < 0.08 ? frozen + 1 : 0;
      if (!expect.allowStatic && !choice && !card && frozen >= Math.min(frames.length - 1, output.fps) &&
          f.tick - frames[i - frozen].tick >= 12) error('映像がほぼ静止しています。意図した静止なら expect.allowStatic を指定してください');
    }
  }
  const distinct = events.filter(e => !e.abstract && !e.setup);
  const { index, mismatch } = matchFocus(take);
  if (mismatch) add(errors, explainFocus(mismatch));
  const view = take.eventView;
  // 比較画像は候補ごとに1枚ずつ検証する。動画では先頭と末尾で主人公が映っていても、指定した瞬間を調べる。
  const at = take.focus ? index : 0;
  if (!view || frames[at]?.tick !== view.tick || take.focus && view.type !== take.focus.type
      || !distinct.some(e => e.type === view.type && e.tick === view.tick)) {
    if (expect.eventInFrame != null) add(errors, '指定イベントの発生地点を確認できません。--event と撮影区間を確認してください');
  } else {
    if (expect.eventInFrame != null && view.inFrame !== expect.eventInFrame) {
      add(errors, `${view.type} の発生地点が指定した範囲にありません。eventView の u, v とカメラの向きを確認してください`, at);
    } else if (expect.eventInFrame == null && !view.inFrame) {
      add(warnings, `${view.type} の発生地点が画面外です。eventView の x, y をカメラの中心に指定できます`, at);
    }
    if (expect.heroVisible == null && view.heroInvolved && !frames[at].heroVisible) {
      add(warnings, `${view.type} に関わる主人公が映っていません。主人公を映すには --target hero --keys '[]' を試してください`, at);
    }
  }
  for (const name of expect.events ?? []) {
    if (name === take.focus?.type) continue;
    if (!distinct.some(e => e.type === name)) add(errors, `撮影区間に ${name} がありません。find で時刻を調べてください`);
  }
  if (expect.alive === true && distinct.some(e => e.type === 'death')) add(errors, '撮影区間で主人公が死亡しました');
  if (expect.deathAt != null && !distinct.some(e => e.type === 'death' && Math.abs(e.tick - ticks(expect.deathAt)) <= 1)) {
    add(errors, `${expect.deathAt} 秒に主人公が死亡していません`);
  }
  return { ok: !errors.size, errors: [...errors.values()], warnings: [...warnings.values()], ...(mismatch && { focusMismatch: mismatch }) };
}

export function fileInfo(dir, name) {
  const path = mediaPath(dir, name);
  return { name, bytes: statSync(path).size, hash: fileHash(path) };
}

// 比較画像は候補ごとに条件を検証し、1 件以上が条件を満たせば成功とする。
export function evaluateComparison(take, stats) {
  if (take.candidates.length !== take.frames.length || stats.length !== take.frames.length) throw new Error('比較画像の枚数が一致しません');
  for (const [i, c] of take.candidates.entries()) {
    const frame = take.frames[i];
    if (c.id !== frame.id || c.recipe.tick !== frame.tick) throw new Error('候補 ID と撮影時刻が一致しません');
    c.validation = evaluate({ ...take, recipe: c.recipe, expect: c.expect, eventView: c.eventView, frames: [frame], events: c.events }, [stats[i]]);
  }
  const approved = take.candidates.filter(c => c.validation.ok).length;
  return { ok: !!approved, approved, errors: approved ? [] : ['条件を満たす候補がありません'], warnings: [] };
}

export function validation(take, stats) {
  return take.kind === 'compare' ? evaluateComparison(take, stats) : evaluate(take, stats);
}

export async function verify(id, signal) {
  const take = readTake(id);
  if (!take.files?.length || !take.frames?.length && take.kind !== 'sheet') throw new Error('静止画・比較画像・動画の ID を指定してください');
  for (const f of take.files) {
    const { hash, bytes } = fileInfo(take.dir, f.name);
    if (hash !== f.hash || bytes !== f.bytes) throw new Error(`${f.name} が保存時と異なります。--fresh で撮り直してください`);
  }
  if (take.kind === 'sheet') {
    await runAnalysis({ checkSheet: join(take.dir, 'sheet.png'), ...take.output }, signal);
    return { id, count: take.candidates.length, ok: true };
  }
  const stats = await analyze(take, false, signal);
  return { id, count: stats.length, ...validation(take, stats) };
}
