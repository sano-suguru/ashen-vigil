// CLI、バッチ処理、Node.js API でコマンド定義を共有し、help にオプションを一覧表示する。
import { readFileSync } from 'node:fs';
import { CAPTURE_EVENTS } from '../../src/game/capture-event.ts';
import { checkedName, historyKinds, object, sceneOf } from './files.mjs';
import { range } from './plan.mjs';

const scene = 'scene set seed';
const camera = 'camera angle frame target anchor fit lag x y dx dy radius keys';
const shot = 'time event before after occurrence';
const output = 'size full fx hud expect';
const movie = `${scene} ${camera} ${shot} ${output} duration end speed fps fresh`;
const query = 'event then within minCount minKills abstract setup near sid kind actor targetId';
const search = `${query} seconds maxMs peak minEnemies cluster minEvents`;

export const commands = {
  start: '', status: '', stop: '', reset: '', help: 'topic', scenes: 'scene', batch: 'steps', recipe: 'id',
  history: 'scene kind limit offset',
  catalog: '', validate: 'scene seed set camera expect', load: scene, edit: 'seed set', save: 'name', restore: 'name', pick: 'id', replay: `id as fps crf ${camera} ${output}`, cache: 'clear limit offset', prune: 'ids apply',
  inspect: 'target visible job limit', camera, pause: '', resume: 'seconds repeat speed',
  step: 'frames', advance: 'seconds until', seek: 'time', events: `${query} limit`,
  find: `${scene} ${search}`, search: `${scene} ${search} variants tries seeds first`,
  survey: `${scene} kind material minEnemies minBuildings limit offset seeds thumbnails angle frame light`,
  still: `${scene} ${camera} ${shot} ${output} fresh times every duration end stills fps`,
  compare: `${scene} ${camera} time event occurrence ${output} angles sizes lights weathers variants scenes columns`,
  preview: `${movie} crf`, render: `${movie} crf`, frames: movie, sheet: 'ids columns', verify: 'id', analyze: 'id limit',
  benchmark: `${scene} repeat videos production stress`,
};

const booleans = new Set('apply abstract setup first peak cluster clear visible thumbnails fresh full hud fit videos production'.split(' '));
const lists = new Set('ids sizes lights weathers seeds times scenes'.split(' '));
const numbers = new Set(('seed frames seconds time within minCount minKills limit maxMs tries minEnemies minBuildings offset sid actor targetId minEvents ' +
  'angle frame lag x y dx dy radius before after occurrence duration end every stills fps crf repeat stress columns').split(' '));

export const help = {
  commands: Object.fromEntries(Object.entries(commands).map(([k, fields]) => [k, fields.split(' ').filter(Boolean)])),
  events: CAPTURE_EVENTS,
  usage: [
    'npm run -s capture -- start',
    'npm run -s capture -- load parry',
    'npm run -s capture -- find --event parry --then hit',
    'npm run -s capture -- compare --angles 8',
    'npm run -s capture -- pick <候補ID>',
    'npm run -s capture -- preview --event parry --before 0.5 --after 1.2 --speed 0.5',
    'npm run -s capture -- render --time 0 --duration 3',
    'npm run -s capture -- stop',
  ],
  files: ['tools/capture/README.md', 'tools/capture/SCENES.md', 'tools/capture/CAMERA.md', 'tools/capture/REFERENCE.md'],
  input: '単発実行には --once を付けます。シーン名の代わりに JSON ファイルのパスも使えます。--set にシーンの変更点、--camera にカメラ設定、--expect に検証条件を JSON オブジェクトで指定します。',
  units: 'angle は度、frame は立った騎士の背丈が画面の高さに占める割合です。time はシーン開始からの秒数、before と after はイベント前後のシーン内の秒数、duration は出力動画の秒数です。',
  eventInFrame: '発生地点のある --event を指定し、true ならその地点が画面内にあるかを検証します。結果の座標は eventView に入ります。',
  minSubjectMargin: 'clearSubject と一緒に、被写体から画面端までの余白の下限を幅・高さに対する割合（0 以上 0.5 未満）で指定します。体の大きさは推定です。',
  clearSubject: 'enemy:番号、resident:番号、npc:番号を指定します。対象の生存・表示状態・投影位置と、建物や木などによる遮蔽の推定結果を全フレームで検証します。',
  unobstructed: 'true で頭・胴・脚、"upper" で頭・胴に建物や木が重なる構図を除外します。判定は推定です。',
  targets: ['hero', 'battle', 'enemies', 'enemy:ID', 'resident:ID', 'npc:ID', 'building:ID', 'home', 'gate', 'holy', 'survey の ID'],
  expect: ['heroVisible', 'clearSubject', 'minSubjectMargin', 'eventInFrame', 'alive', 'minEnemies', 'maxEnemyOverlap', 'events', 'deathAt', 'maxOffset', 'minHeight', 'allowStatic', 'unobstructed'],
};

// help では cmd を加えて、batch や Node.js API にそのまま渡せる例を返す。
const examples = {
  load: { scene: 'winter-raid', set: { enemies: { count: 50 } } },
  edit: { set: { weather: 'snow', season: 'winter' } },
  validate: { scene: 'parry' },
  history: { scene: 'parry', kind: 'render', limit: 5 },
  inspect: { visible: true, limit: 5 },
  camera: { target: 'hero', angle: 22.5, frame: 0.3, anchor: [0.35, 0.5] },
  survey: { kind: 'bridge', material: 'stone', thumbnails: true, limit: 4 },
  resume: { seconds: 2, repeat: 3, speed: 0.5 },
  step: { frames: 1 }, seek: { time: 1.5 }, advance: { until: 'parry', seconds: 3 },
  events: { event: 'parry' },
  find: { scene: 'combo', event: 'combo3' },
  search: { scene: 'parry', event: 'parry', then: 'hit', within: 1,
    variants: [0, 0.1, 0.2].map(parryLead => ({ hero: { parryLead } })) },
  compare: { scene: 'parry', event: 'parry', angles: 8, expect: { unobstructed: true } },
  still: { scene: 'holy', time: 1.5, full: true },
  preview: { scene: 'parry', event: 'parry', before: 0.5, after: 1, speed: 0.5 },
  render: { scene: 'winter-raid', duration: 3, fps: 30 },
  batch: { steps: [{ cmd: 'load', scene: 'parry' }, { cmd: 'find', event: 'parry' }, { cmd: 'still' }] },
  benchmark: { scene: 'clash', repeat: 3, videos: true },
};

export function describe({ cmd, topic, scene }) {
  if (cmd === 'scenes') return { scene: sceneOf(scene) };
  if (!topic) return help;
  if (!Object.hasOwn(commands, topic)) throw new Error('コマンド名は help で確認してください');
  const example = examples[topic] ? { cmd: topic, ...examples[topic] } : undefined;
  const manual = ['compare', 'camera', 'survey', 'inspect'].includes(topic) ? 'CAMERA'
    : ['load', 'edit', 'validate'].includes(topic) ? 'SCENES' : 'REFERENCE';
  return { cmd: topic, options: help.commands[topic], example, kinds: topic === 'history' ? historyKinds : undefined,
    input: help.input, units: help.units, manual: 'tools/capture/' + manual + '.md' };
}

export function subset(args, keys) {
  return Object.fromEntries(keys.split(' ').filter(k => Object.hasOwn(args, k)).map(k => [k, args[k]]));
}

export function cameraArgs(args) {
  const { camera: patch = {}, ...keys } = subset(args, camera);
  return { ...object(patch, 'camera'), ...keys };
}

export function validate(request) {
  object(request, 'コマンド');
  const { cmd, ...args } = request;
  if (typeof cmd !== 'string' || !Object.hasOwn(commands, cmd)) throw new Error(`コマンド「${cmd}」がありません。help で確認してください`);
  const allowed = commands[cmd].split(' ');
  for (const [k, v] of Object.entries(args)) {
    if (!k || !allowed.includes(k)) throw new Error(`${cmd} で ${k} は使えません。指定できる項目は ${allowed.join(', ')} です`);
    if (v == null) throw new Error(`${k} の値を指定してください`);
    if (['set', 'camera', 'expect'].includes(k)) object(v, k);
    if (k === 'scene') {
      if (typeof v !== 'string') object(v, 'scene');
      else if (!v.endsWith('.json')) checkedName(v);
    }
    if (k === 'name') checkedName(v);
    if (k === 'angles') {
      if (Array.isArray(v)) {
        range(v.length, 'angles の件数', 1, 64, true);
        if (!v.every(Number.isFinite)) throw new Error('angles に角度を数値で指定してください');
      } else range(v, 'angles', 1, 32, true);
    }
    if (['event', 'then', 'until'].includes(k) && !CAPTURE_EVENTS.includes(v)) throw new Error(`未知のイベント「${v}」です。 ${CAPTURE_EVENTS.join(', ')}`);
    if (numbers.has(k) && !Number.isFinite(v)) throw new Error(`${k} は数値で指定してください`);
    if (booleans.has(k) && typeof v !== 'boolean') throw new Error(`${k} は true か false で指定してください`);
    if ((lists.has(k) || k === 'variants' || k === 'steps') && (!Array.isArray(v) || !v.length || v.length > 100)) {
      throw new Error(`${k} は 1〜100 件の配列で指定してください`);
    }
  }
  if (args.columns !== undefined) range(args.columns, 'columns', 1, 8, true);
  if (args.crf !== undefined) range(args.crf, 'crf', 1, 51, true);
  if (args.offset !== undefined) range(args.offset, 'offset', 0, 100000, true);
  if (args.limit !== undefined) range(args.limit, 'limit', 1, 200, true);
  if (args.maxMs !== undefined) range(args.maxMs, 'maxMs', 1, 3600000, true);
  if (args.seconds !== undefined) range(args.seconds, 'seconds', 0, 600);
  if (cmd === 'resume') {
    range(args.repeat ?? 1, 'repeat', 1, 100, true);
    range(args.speed ?? 1, 'speed', 0.05, 60);
  }
  if (args.time !== undefined) range(args.time, 'time', 0, 600);
  if (args.event && args.time != null) throw new Error('time と event はどちらかだけを指定してください');
  if (!args.event && [args.before, args.after, args.occurrence, args.then].some(v => v != null)) throw new Error('event を一緒に指定してください');
  if (cmd === 'history') {
    if (args.scene != null) checkedName(args.scene);
    if (args.kind != null && !historyKinds.includes(args.kind)) throw new Error('kind は ' + historyKinds.join(', ') + ' から指定してください');
  }
  if (cmd === 'validate' && args.scene == null) throw new Error('validate にシーン名か JSON ファイルを指定してください');
  if (cmd === 'edit' && !args.set && args.seed == null) throw new Error('edit に --set または --seed を指定してください');
  if (args.occurrence != null) range(args.occurrence, 'occurrence', 1, 10000, true);
  if (args.before != null) range(args.before, 'before', 0, 600);
  if (args.after != null) range(args.after, 'after', 0, 600);
  if (args.after != null && (args.end != null || args.duration != null)) throw new Error('after を使う時は duration と end を外してください');
  if (args.end != null && args.duration != null) throw new Error('end と duration はどちらか一つを指定してください');
  if (args.stills != null && args.every != null) throw new Error('stills と every はどちらか一つを指定してください');
  if (args.angles != null && args.angle != null) throw new Error('angles と angle はどちらか一つを指定してください');
  if (cmd === 'survey' && !args.thumbnails && [args.light, args.angle, args.frame].some(v => v != null)) {
    throw new Error('下見で光・角度・画角を指定するときは --thumbnails も指定してください');
  }
  if (args.scenes && (args.angles || args.sizes || args.lights || args.weathers || args.variants || args.scene || args.set || args.seed != null)) {
    throw new Error('scenes で複数のシーンを指定する場合は scene や条件の組み合わせを外してください');
  }
  for (const id of ['sid', 'actor', 'targetId']) if (args[id] !== undefined) range(args[id], id, 0, Number.MAX_SAFE_INTEGER, true);
  if (args.near !== undefined && (!Array.isArray(args.near) || args.near.length !== 3 ||
      !args.near.every(Number.isFinite) || args.near[2] <= 0)) throw new Error('near は [世界の x, y, 正の半径] で指定してください');
  if (args.kind !== undefined && (typeof args.kind !== 'string' || !args.kind)) throw new Error('kind は名前で指定してください');
  if (args.peak && (args.cluster || query.split(' ').some(k => Object.hasOwn(args, k)))) {
    throw new Error('peak は画面内の敵の数だけで選びます。イベントの指定は外してください');
  }
  if (args.minEnemies !== undefined && cmd !== 'survey') {
    if (!args.peak) throw new Error('画面内の敵を minEnemies で絞る時は peak を指定してください');
    range(args.minEnemies, 'minEnemies', 0, 50000, true);
  }
  if (args.minEvents !== undefined) {
    if (!args.cluster) throw new Error('minEvents は cluster と一緒に指定してください');
    range(args.minEvents, 'minEvents', 1, 50000, true);
  }
  if (['find', 'search'].includes(cmd) && !args.peak && !args.cluster && !args.event) throw new Error('event、peak、cluster のいずれかを指定してください');
  if (['save', 'restore'].includes(cmd) && !args.name) throw new Error(`${cmd} に保存名を指定してください`);
  if (['pick', 'analyze', 'verify', 'replay'].includes(cmd) && !args.id) throw new Error(`${cmd} に ID を指定してください`);
  if (cmd === 'sheet' && (!args.ids || args.ids.length > 64 ||
      !args.ids.every(id => typeof id === 'string' && /^(?:[iprf][a-f0-9]{12}(?:@\d+)?|c[a-f0-9]{12}-\d{2})$/.test(id)))) {
    throw new Error('sheet --ids で撮影 ID（コマ指定は @0 から）か比較候補 ID を1〜64件指定してください');
  }
  if (cmd === 'batch') {
    if (!args.steps) throw new Error('batch にはコマンドの配列を指定してください');
    for (const step of args.steps) {
      if (['batch', 'start', 'stop', 'status', 'reset'].includes(step?.cmd)) throw new Error('batch 内では起動・終了・再初期化と入れ子の batch は使えません');
      validate(step);
    }
  }
  return request;
}

function value(key, text) {
  if (key === 'steps' && !text.trim().startsWith('[')) {
    const input = JSON.parse(readFileSync(text === '-' ? 0 : text, 'utf8'));
    return Array.isArray(input) ? input : input.steps;
  }
  if (!text.trim()) throw new Error(`${key} の値を指定してください`);
  if (numbers.has(key)) return Number(text);
  if (key === 'angles' && !text.trimStart().startsWith('[') && text.includes(',')) {
    return text.split(',').map(v => v.trim() ? Number(v) : NaN);
  }
  if (text.startsWith('[') || text.startsWith('{') || ['speed', 'angles'].includes(key) || booleans.has(key)) {
    try { return JSON.parse(text); } catch { throw new Error(`${key} の JSON を確認してください`); }
  }
  if (lists.has(key)) return text.split(',').map(v => {
    if (!v.trim()) throw new Error(`${key} の各値を指定してください`);
    return ['sizes', 'seeds', 'times'].includes(key) ? Number(v) : v.trim();
  });
  return text;
}

export function parse(argv) {
  const once = argv.includes('--once');
  const [name = 'help', ...tokens] = argv.filter(t => t !== '--once');
  const cmd = name === '--help' ? 'help' : name;
  if (tokens.includes('--help')) return { once, request: validate({ cmd: 'help', topic: cmd }) };
  const args = { cmd };
  const positional = { help: 'topic', batch: 'steps', recipe: 'id', save: 'name', restore: 'name', pick: 'id', replay: 'id', verify: 'id', analyze: 'id' }[cmd] ?? 'scene';
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const key = token.startsWith('--') ? token.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase()) : positional;
    if (Object.hasOwn(args, key) || key === '__proto__') throw new Error(`${key} の指定が重複しています`);
    if (booleans.has(key) && !['true', 'false'].includes(tokens[i + 1])) args[key] = true;
    else {
      const raw = token.startsWith('--') ? tokens[++i] : token;
      if (raw == null || raw.startsWith('--')) throw new Error(`${key} の値を指定してください`);
      args[key] = value(key, raw);
    }
  }
  return { once, request: validate(args) };
}
