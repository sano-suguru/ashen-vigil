// 撮影条件は JSON で保存する。未知のキーや範囲外の値は世界生成前に検出し、該当する設定項目をエラーに含める。
import type { Job, UndeadKind } from '../art/kinds';
import { START_BIRTHS, type StartBirth } from '../game/birth';
import { WORLD_W, WORLD_H, DAY_LEN, NIGHT_LEN } from '../game/constants';
import { GEAR } from '../game/expedition';
import { JOB_NAMES } from '../game/lines';
import type { BuildingType, Gear, Weather } from '../game/types';
import { USTATS } from '../game/undead';
import { validateCamera, type CameraSpec } from './camera';
import { validateExpect, type Expect } from './expect';
import { BUILT, PLACE_ID } from './survey';

export const PRESETS = ['open', 'holy', 'gallows', 'funeral', 'emerge', 'horde', 'siege', 'archer', 'choose', 'grave', 'lapse', 'title'] as const;
const TIMES = ['dawn', 'morning', 'noon', 'dusk', 'night'] as const;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
const MODES = ['idle', 'walk', 'fight', 'guard', 'counter', 'archer'] as const;
const PLANS = ['house', 'storehouse', 'farm', 'hedge', 'palisade', 'stonewall', 'watchtower', 'brazier', 'smithy', 'graveplot'] as const satisfies readonly BuildingType[];
const CHANGES = ['plan', 'complete', 'damage', 'break', 'repair', 'open', 'close', 'kindle'] as const;

// CLI の一覧と設定の検証で選択肢を共有する。gear は配列のインデックスを装備番号に使う。
export const sceneChoices = {
  presets: PRESETS, times: TIMES, seasons: SEASONS, modes: MODES, buildings: PLANS, changes: CHANGES, births: START_BIRTHS,
  weather: ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'] satisfies Weather[],
  offhand: ['torch', 'shield'], work: ['farm', 'build', 'pray'],
  jobs: Object.keys(JOB_NAMES).filter(k => k !== 'knight'),
  enemies: Object.keys(USTATS).filter(k => !['crow', 'sourcelord', 'tree', 'werewolf'].includes(k)),
  gear: Object.fromEntries(Object.entries(GEAR).map(([slot, items]) => [slot, items.map(item => item.name)])),
} as const;

type Point = { x: number; y: number };
export type TimeOfDay = typeof TIMES[number] | number;
export type Mode = typeof MODES[number];
type Pair = [number, number];

interface Position {
  x?: number; y?: number;
  dx?: number; dy?: number;
  facing?: number;
}
interface Hero extends Position {
  residentId?: number;
  offhand?: typeof sceneChoices.offhand[number];
  gear?: Partial<Gear>;
  hp?: number;
  invincible?: boolean;
  infiniteStamina?: boolean;
  mode?: Mode;
  move?: Pair;
  rest?: number;
  parryLead?: number;
}

export interface Wave {
  kinds?: UndeadKind[];
  count?: number;
  /** (x, y) から angle 方向に distance 進んだ位置を基準に、前後の間隔を step、左右の間隔を spread で指定する。 */
  x?: number; y?: number; angle?: number; facing?: number;
  distance?: number; step?: number; columns?: number; spread?: number;
  /** 各個体の基準位置からのオフセットを [前後, 左右] で指定する。配列が短ければ繰り返し使う。 */
  offsets?: Pair[];
  interval?: number;
  attackDelay?: number;
  rise?: boolean;
  wave?: number;
  /** 初期の攻撃対象を指定する。出現後は通常の敵 AI が対象を選び直す。 */
  target?: string;
}
type BuildingRef = number | `built:${string}`;
export interface ResidentSpec extends Position {
  id?: number;
  job?: Exclude<Job, 'knight'>;
  count?: number;
  walkTo?: Pair;
  work?: typeof sceneChoices.work[number];
  targetId?: BuildingRef;
}
export interface Change {
  id?: BuildingRef | 'gate';
  as?: string;
  build?: typeof PLANS[number];
  untilGate?: boolean;
  op: typeof CHANGES[number];
  amount?: number;
}
export interface Action {
  at: number;
  mode?: Mode;
  move?: Pair;
  aim?: Pair;
  attack?: boolean; block?: boolean; dodge?: boolean; swap?: boolean; draw?: boolean;
  die?: boolean;
  spawn?: Wave;
  building?: Change;
}

export interface Scene {
  name: string;
  duration: number;
  seed?: number;
  birth?: StartBirth;
  grow?: number;
  resumeVillage?: boolean;
  preset?: typeof PRESETS[number];
  place?: string | Point;
  settlement?: number;
  gate?: number;
  inner?: number;
  day?: number;
  season?: typeof SEASONS[number];
  time?: TimeOfDay;
  weather?: Weather;
  light?: TimeOfDay;
  hero?: Hero;
  clearEnemies?: boolean;
  enemies?: Wave;
  residents?: ResidentSpec[];
  buildings?: Change[];
  actions?: Action[];
  daysPerSecond?: number;
  camera?: CameraSpec;
  expect?: Expect;
}

type Check = (v: unknown, key: string) => void;
function fail(key: string, rule: string): never { throw new Error(`${key} は${rule}を指定してください。`); }
function fields<T>(checks: Record<keyof T, Check>, required: (keyof T)[] = [], extra?: (v: T, key: string) => void): Check {
  return (v, key) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) fail(key, 'オブジェクト');
    for (const k of required) if (!Object.hasOwn(v, k)) throw new Error(`${key}.${String(k)} が必要です。`);
    for (const [k, x] of Object.entries(v)) {
      if (!Object.hasOwn(checks, k)) throw new Error(`${key}.${k} は使えません。指定できる項目は ${Object.keys(checks).join(' / ')} です。`);
      checks[k as keyof T](x, `${key}.${k}`);
    }
    if (('x' in v) !== ('y' in v)) throw new Error(`${key} の x, y は両方指定してください。`);
    extra?.(v as T, key);
  };
}
const number = (lo: number, hi: number, integer = false): Check => (v, key) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || (integer && !Number.isInteger(v)) || v < lo || v > hi) fail(key, `${lo}〜${hi} の${integer ? '整数' : '数'}`);
};
const oneOf = (list: readonly string[]): Check => (v, key) => {
  if (typeof v !== 'string' || !list.includes(v)) fail(key, list.join(' / ') + ' のいずれか');
};
const list = (check: Check, max: number, min = 0): Check => (v, key) => {
  if (!Array.isArray(v) || v.length < min || v.length > max) fail(key, `${min}〜${max} 件の配列`);
  v.forEach((item, i) => check(item, `${key}[${i}]`));
};
const bool: Check = (v, key) => { if (typeof v !== 'boolean') fail(key, 'true または false'); };
const time: Check = (v, key) => {
  if (typeof v !== 'number') return oneOf(TIMES)(v, key);
  const day = DAY_LEN[0] + NIGHT_LEN[0];
  if (!(v >= 0 && v < day)) fail(key, `0 以上 ${day} 未満の秒数`);
};
const mode = oneOf(MODES), angle = number(-3600, 3600), id = number(0, 1e9, true);
const buildingRef: Check = (v, key) => {
  if (typeof v === 'number') return id(v, key);
  if (typeof v !== 'string' || !BUILT.test(v)) fail(key, '建物の ID または built:名前');
};
const xy = { x: number(0, WORLD_W - 1), y: number(0, WORLD_H - 1) };
const point: Check = (v, key) => {
  if (!Array.isArray(v) || v.length !== 2) fail(key, '[x, y]');
  xy.x(v[0], key + '[0]'); xy.y(v[1], key + '[1]');
};
const position = { ...xy, dx: number(-WORLD_W, WORLD_W), dy: number(-WORLD_H, WORLD_H), facing: angle };
const move = list(number(-1, 1), 2, 2);
const slot = (k: keyof Gear) => number(0, GEAR[k].length - 1, true);
const hero = fields<Hero>({
  ...position, residentId: id, mode, move, offhand: oneOf(sceneChoices.offhand), gear: fields<Gear>({ sword: slot('sword'), armor: slot('armor'), shield: slot('shield') }),
  hp: number(1, 1e4), invincible: bool, infiniteStamina: bool, rest: number(0, 60), parryLead: number(0, 2),
});
const wave = fields<Wave>({
  ...xy, kinds: list(oneOf(sceneChoices.enemies), 300, 1), count: number(0, 300, true), angle, facing: angle,
  distance: number(-2000, 2000), step: number(0, 500), columns: number(1, 300, true), spread: number(0, 500),
  offsets: list(list(number(-2000, 2000), 2, 2), 300, 1),
  interval: number(0, 600), attackDelay: number(0, 600), rise: bool, wave: id, target: (v, key) => {
    if (typeof v !== 'string' || (!BUILT.test(v) && !/^(hero|gate|auto|(?:building|resident):\d+)$/.test(v))) {
      fail(key, 'hero, gate, auto, building:ID, built:名前, resident:ID のいずれか');
    }
  },
}, [], (w, key) => {
  if (w.rise && w.kinds?.some(k => k === 'cart' || k === 'bell')) {
    throw new Error(`${key}.rise は cart・bell には使えません。別の組に分けてください。`);
  }
});
const resident = fields<ResidentSpec>({
  ...position, id, job: oneOf(sceneChoices.jobs), count: number(1, 50, true),
  walkTo: point, work: oneOf(sceneChoices.work), targetId: buildingRef,
}, [], (r, key) => {
  if ((r.id == null) === (r.job == null)) fail(key, 'id または job のどちらか一方');
  if (r.id != null && r.count != null) throw new Error(`${key} の id と count は併用できません。`);
  if (r.walkTo && r.work) fail(key, 'walkTo または work のどちらか一方');
  if ((r.work === 'farm' || r.work === 'build') !== (r.targetId != null)) throw new Error(`${key}.targetId は farm と build の時だけ必要です。`);
});
const change = fields<Change>({
  id: (v, key) => { if (v !== 'gate') buildingRef(v, key); },
  as: (v, key) => {
    if (typeof v !== 'string' || !BUILT.test('built:' + v)) fail(key, '40 文字以内の文字・数字・_・-');
  },
  op: oneOf(CHANGES), build: oneOf(PLANS), untilGate: bool, amount: number(0.01, 1e6),
}, ['op'], (b, key) => {
  if (b.untilGate && (b.build !== 'palisade' || b.op !== 'complete')) fail(key + '.untilGate', 'build: palisade と op: complete');
  if (b.as && !b.build) fail(key + '.as', 'build で建てる建物の名前');
  if ((b.id == null) === (b.build == null)) fail(key, 'id または build のどちらか一方');
  if (b.build && b.op !== 'plan' && b.op !== 'complete') fail(key + '.op', 'plan または complete');
  if (!b.build && b.op === 'plan') fail(key, '建てる建物の build');
  if ((b.op === 'damage') !== (b.amount != null)) throw new Error(`${key}.amount は damage の時だけ必要です。`);
});
const action = fields<Action>({
  at: number(0, 600), mode, move, aim: point, attack: bool, block: bool, dodge: bool, swap: bool, draw: bool, die: bool, spawn: wave, building: change,
}, ['at'], (a, key) => {
  if (Object.keys(a).length < 2) fail(key, 'at と一緒に実行する操作');
});
// 建物の操作は配列順、続く actions は時刻順。同じ時刻は記述順に実行する。
function validateBuildings(scene: Scene) {
  const names = new Set<string>();
  function check(ref?: number | string) {
    if (typeof ref === 'string' && BUILT.test(ref) && !names.has(ref)) {
      throw new Error(`${ref} は未定義です。参照する前に build と as で名前を付けてください。`);
    }
  }
  function register(b: Change) {
    check(b.id);
    if (!b.as) return;
    const ref = 'built:' + b.as;
    if (names.has(ref)) throw new Error(`建物の名前 ${ref} が重複しています。別の as を指定してください。`);
    names.add(ref);
  }
  for (const b of scene.buildings ?? []) register(b);
  for (const r of scene.residents ?? []) check(r.targetId);
  check(scene.enemies?.target);
  for (const a of [...scene.actions ?? []].sort((a, b) => a.at - b.at)) {
    if (a.building) register(a.building);
    check(a.spawn?.target);
  }
  if (scene.camera) for (const { target } of [scene.camera, ...scene.camera.keys ?? []]) {
    if (Array.isArray(target)) target.forEach(check);
    else check(target);
  }
}

const scene = fields<Scene>({
  name: (v, key) => { if (typeof v !== 'string' || !/^[\p{L}\p{N}_-]{1,80}$/u.test(v)) fail(key, '80 文字以内の文字・数字・_・-'); },
  duration: number(1 / 60, 600), seed: number(-2147483648, 4294967295, true), birth: oneOf(START_BIRTHS), grow: number(0, 30, true), resumeVillage: bool,
  preset: oneOf(PRESETS), place: (v, key) => {
    if (typeof v === 'string') { if (!PLACE_ID.test(v)) fail(key, 'survey の ID'); }
    else fields<Point>(xy, ['x', 'y'])(v, key);
  },
  settlement: id, gate: id, inner: number(-500, 500), day: number(1, 10000, true), season: oneOf(SEASONS),
  time, light: time, weather: oneOf(sceneChoices.weather),
  hero, clearEnemies: bool, enemies: wave, residents: list(resident, 64), buildings: list(change, 100), actions: list(action, 1000),
  daysPerSecond: number(0.001, 30), camera: v => validateCamera(v), expect: v => validateExpect(v),
}, ['name', 'duration'], (s, key) => {
  if (s.resumeVillage && !s.grow) fail(key + '.grow', 'resumeVillage を使う時は育成する日を 1〜30 で指定');
  if (s.day && s.season) fail(key, 'day または season のどちらか一方');
  if (s.daysPerSecond && s.preset !== 'lapse') fail(key + '.preset', 'daysPerSecond を使う時は lapse');
  if (s.inner != null && s.preset !== 'siege') fail(key + '.preset', 'inner を使う時は siege');
  if (s.place && s.preset && s.preset !== 'open') throw new Error('place で主人公を配置するには preset に open を指定してください。');
  if (['choose', 'title', 'lapse'].includes(s.preset ?? '') && (s.actions?.length || s.hero || s.enemies || s.residents?.length)) {
    throw new Error(`${s.preset} では actions, hero, enemies, residents は使えません。`);
  }
  if (s.hero?.residentId != null && s.preset && !['open', 'siege'].includes(s.preset)) {
    throw new Error('hero.residentId で住民を選ぶときは preset を省くか、open または siege を指定してください。');
  }
  if (s.preset === 'archer' && (s.hero?.x != null || s.hero?.dx != null || s.hero?.dy != null)) {
    throw new Error('archer は足場のある場所を選ぶため hero に座標を指定できません。settlement で集落を選んでください。');
  }
  if (s.preset !== 'archer' && (s.hero?.mode === 'archer' || s.actions?.some(a => a.mode === 'archer'))) {
    throw new Error('弓を引くには preset に archer を指定してください。');
  }
  validateBuildings(s);
  const total = (w?: Wave) => w ? w.count ?? w.kinds?.length ?? 1 : 0;
  if (total(s.enemies) + (s.actions ?? []).reduce((n, a) => n + total(a.spawn), 0) > 500) fail(key, '敵の合計を 500 体以下にした条件');
});
export function validateScene(input: unknown): asserts input is Scene {
  scene(input, 'scene');
}
