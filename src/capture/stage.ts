// 撮影専用。育成済みの世界を出発点とし、シーンごとの下ごしらえと再生中の入力を分ける。
import type { Game } from '../game/game';
import type { CaptureEvent } from '../game/capture-event';
import type { BodyInput } from '../game/body';
import * as Flow from '../game/flow';
import * as Gate from '../game/gate';
import * as Hero from '../game/hero';
import * as Keepsakes from '../game/keepsakes';
import * as Life from '../game/life';
import { nextLightFrame } from '../game/light';
import { STEP } from '../game/play-step';
import * as Residents from '../game/residents';
import { dayLen, nightLen, seasonOf } from '../game/time';
import * as Village from '../game/village';
import * as Wx from '../game/weather';
import * as Werewolf from '../game/werewolf';
import { controls, currentGate, DEG, forceDeath, due, placeResidents, type Spawn, standing, wave } from './actors';
import { mergeCamera, type CameraSpec } from './camera';
import { preparePreset } from './presets';
import { SEASONS, type Action, type Change, type Mode, type Scene, type TimeOfDay } from './scene';
export { validateScene, type Scene } from './scene';

/** Game のオブジェクト・関数への参照は持たない。世界を復元したら ID で引き直す。 */
export interface StageState {
  camera: CameraSpec;
  light?: TimeOfDay;
  sid: number;
  gate: number;
  mode: Mode;
  move: [number, number];
  rest: number;
  tired: boolean;
  pending: Spawn[];
  actions: Action[];
  credit: number;
  hp?: number;
  infiniteStamina?: boolean;
}

function health(g: Game, hp: number) {
  g.body.hp = Math.min(hp, g.body.maxHp);
  const r = Hero.heroOf(g);
  if (r) r.hp = 100 * g.body.hp / g.body.maxHp;
}

/** 旧 trailer の育成。grow は目標の日（5 なら 5 日目の午前）。撮影時だけ物資を補給し夜の敵を間引く。 */
export function grow(g: Game, days: number) {
  if (!days) return;
  if (!Number.isInteger(days) || days < 1 || days > 30) throw new Error('grow は 0〜30 の整数で指定してください。');
  g.home.stock.wood += 120;
  g.home.stock.stone += 60;
  g.home.stock.food += 40;
  let seed = 1;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  while (g.clock.day < days || g.clock.t < 120) {
    const growing = g.clock.day < days;
    g.body.hp = 1e4;
    g.update(1 / 30, null);
    if (g.lifeOver) throw new Error('育成中に主人公の一生が閉じました。grow を短くするか seed を変えてください。');
    health(g, g.body.maxHp);
    g.sfx.length = g.music.length = 0;
    if (!growing) continue;
    if (g.night) for (const u of g.undead) if (u.kind !== 'werewolf' && u.deadT <= 0 && rnd() < 0.004) { u.hp = 0; u.deadT = 0.01; }
    if (g.home.stock.wood < 30) g.home.stock.wood += 1;
    if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
  }
  g.weather = 'clear';
  g.applyWeather();
  g.banner = null;
}

/** 数値は夜明けを 0 とするゲーム内の秒数。light だけなら進行時の時計は変えない。 */
export function lightTime(g: Game, when?: TimeOfDay): number {
  const dl = dayLen(g.cal, g.clock.day);
  switch (when) {
    case 'dawn': return 8;
    case 'morning': return dl * 0.35;
    case 'noon': return dl * 0.5;
    case 'dusk': return dl - 10;
    case 'night': return dl + 50;
    default: return when ?? g.clock.t;
  }
}

/** 日付や季節の変更は撮影の初期条件。経過した日々の暮らしも必要なら grow または lapse を使う。 */
function conditions(g: Game, scene: Scene) {
  const season = scene.season ?? (scene.day == null && scene.weather === 'snow' ? 'winter' : undefined);
  if (scene.day != null) g.clock.day = scene.day;
  if (season) {
    const i = SEASONS.indexOf(season);
    const first = Math.floor((g.clock.day - 1) / g.cal.yearLen) * g.cal.yearLen + 1;
    g.clock.day = first + g.cal.plan.slice(0, i).reduce((n, len) => n + len, 0) + Math.floor(g.cal.plan[i] / 2);
  }
  Wx.turnSeason(g);
  if (scene.weather) {
    const winter = seasonOf(g.cal, g.clock.day) === 3;
    if (winter ? ['rain', 'storm'].includes(scene.weather) : scene.weather === 'snow') {
      throw new Error('季節と天気が合いません。雪は冬だけ、雨と嵐は冬以外に指定できます。');
    }
    g.weather = scene.weather;
    g.wx.left = Math.max(g.wx.left, scene.duration + 5);
    g.lightning = 0;
  }
  g.applyWeather();
  const t = lightTime(g, scene.time), dl = dayLen(g.cal, g.clock.day);
  if (t >= dl && !g.night) {
    // 夕暮れの一歩を通し、襲撃・夜番・門の戸・篝火をゲーム側で切り替える。
    g.clock.t = dl - STEP / 2;
    const closing = Math.ceil(Math.max(Gate.SWING.open.open, Gate.SWING.open.shut) / STEP);
    for (let i = 0; i <= Math.min(closing, Math.floor((t - dl) / STEP)); i++) g.update(STEP, null);
  }
  g.clock.t = t;
  Village.kindleIfDue(g);
}

function change(g: Game, state: StageState, request: Change) {
  const { id, op, build, amount } = request;
  const s = g.settlement(state.sid)!;
  if (build && (s.holy || s.fallen)) throw new Error('聖都や廃村を除く集落を指定してください。');
  const b = build ? Village.plan(g, s, build) : id === 'gate' ? currentGate(g, s, state.gate) : g.building(id!);
  if (!b) throw new Error(build ? `${s.name} に ${build} を建てられません。別の場所か建物を選んでください。`
    : `建物 ${id} が見つかりません。門が未建設なら grow:5 または別の settlement を試してください。`);
  switch (op) {
    case 'plan': break;
    case 'complete':
      if (b.progress < 1) {
        b.progress = 1;
        b.supplied = true;
        Residents.completed(g, b, null, false);
      }
      break;
    case 'break': case 'damage': {
      const hp = b.hp;
      if (Village.damageBuilding(g, b, amount ?? hp)) Residents.evacuate(g, b);
      else if (b.hp === hp && !(op === 'break' && b.broken)) throw new Error(`建物 ${b.id} は損壊させられません。未完成・破壊済み・破壊不能な建物を除いてください。`);
      break;
    }
    case 'repair':
      if (b.progress < 1) throw new Error(`建物 ${b.id} は建設中です。complete を使ってください。`);
      b.hp = b.maxHp;
      b.broken = false;
      b.plug = undefined;
      g.navDirty = true;
      Keepsakes.patched(g, b);
      Village.kindle(g, b);
      break;
    case 'open': case 'close':
      if (!Gate.workingGate(b)) throw new Error(`建物 ${id} は開閉できる門ではありません。`);
      Gate.setOpen(g, b, op === 'open');
      break;
    case 'kindle':
      if (!['brazier', 'watchtower'].includes(b.type) || b.broken || b.progress < 1 || !Village.firesBurning(g)) {
        throw new Error('kindle は暗い時間に使える篝火か見張り台を指定してください。');
      }
      Village.kindle(g, b);
      if (b.unlit) throw new Error(`${s.name} の火が灯りません。時刻と薪を確認してください。`);
  }
}

function syncNav(g: Game) {
  if (g.navDirty) {
    Village.rebuildNav(g);
    g.navDirty = false;
    g.flowDirty = true;
  }
  if (g.flowDirty) g.flowTimer = 0;
}

export function stage(g: Game, scene: Scene): StageState {
  const s = g.settlement(scene.settlement ?? g.homeSid);
  if (!s) throw new Error(`集落 ${scene.settlement} が見つかりません。survey で集落を確認してください。`);
  const h = scene.hero;
  const state: StageState = {
    sid: s.id, gate: scene.gate ?? 0, light: scene.light, camera: {}, credit: 0, pending: [], rest: 0, tired: false,
    mode: h?.mode ?? (h?.move ? 'walk' : 'idle'), move: h?.move ?? [1, 0],
    actions: [...scene.actions ?? []].sort((a, b) => a.at - b.at), infiniteStamina: h?.infiniteStamina,
  };
  conditions(g, scene);
  if (scene.clearEnemies) {
    Werewolf.onLoad(g); // 獣だけを消して、対応する住民を消えたままにしない。
    g.undead.length = 0;
    g.flowDirty = true;
  }
  Hero.unshelter(g);
  const k = g.body;
  const position = () => ({ x: (h?.x ?? k.x) + (h?.dx ?? 0), y: (h?.y ?? k.y) + (h?.dy ?? 0) });
  // 先に主人公の位置を仮決めする。離れた集落でも門の破壊を夜番が知り、警鐘を鳴らせる。
  let view: CameraSpec | undefined;
  if (scene.preset === 'siege' || !scene.preset || scene.preset === 'open') {
    view = preparePreset(g, scene, state);
    Object.assign(k, position());
    Life.updateDetail(g, false);
  }
  for (const b of scene.buildings ?? []) change(g, state, b);
  syncNav(g);
  state.camera = mergeCamera(view ?? preparePreset(g, scene, state), scene.camera);
  if (scene.preset === 'title' || scene.preset === 'choose' || scene.preset === 'lapse') return state;
  if (scene.preset !== 'archer') {
    const p = view ? k : position();
    Object.assign(k, standing(g, p.x, p.y));
  }
  if (h?.facing != null) k.facing = h.facing * DEG;
  if (h?.offhand) k.offhand = h.offhand;
  if (h?.gear) Object.assign(k.gear, h.gear);
  if (h?.hp != null) {
    if (h.hp > k.maxHp) throw new Error(`hero.hp はこの主人公の最大体力 ${k.maxHp} 以下にしてください。`);
    health(g, h.hp);
  }
  if (h?.invincible) state.hp = k.hp;
  const hero = Hero.heroOf(g);
  if (hero) { hero.x = k.x; hero.y = k.y; }
  Life.updateDetail(g, false);
  const town = g.settlement(state.sid)!;
  if (scene.preset === 'funeral' && !g.detailed.has(town.id)) {
    throw new Error('弔いを行う集落の近くに主人公を置いてください。hero の座標を省くと墓地のそばに立ちます。');
  }
  if (scene.residents?.length) placeResidents(g, town, scene.residents);
  if (scene.enemies) wave(g, state, scene.enemies, 0);
  syncNav(g);
  nextLightFrame(g, true);
  // 場所の主が現れるまで待つ。石橋では群れが歩き始めるまで待つ。
  // 敵を指定した場合は、先頭の個体だけが撮影前に行動しないよう待たない。
  const warm = scene.enemies ? 0 : scene.preset === 'gallows' ? 120 : scene.preset === 'horde' ? 60 : 0;
  if (warm && g.clock.t + warm * STEP >= dayLen(g.cal, g.clock.day) + nightLen(g.cal, g.clock.day)) {
    throw new Error(`${scene.preset} の準備中に日付が変わります。time を ${warm * STEP} 秒以上早めてください。`);
  }
  for (let i = 0; i < warm; i++) {
    if (state.hp != null) g.body.hp = 1e4;
    g.update(STEP, null);
    if (state.hp != null) health(g, state.hp);
  }
  if (g.lifeOver) throw new Error('撮影準備中に主人公の一生が閉じました。敵の配置や体力を確認してください。');
  return state;
}

export function beforeTick(g: Game, state: StageState, scene: Scene, tick: number): BodyInput | null {
  due(g, state, tick);
  let input: Action | undefined;
  while (state.actions.length && Math.round(state.actions[0].at / STEP) <= tick) {
    const a = state.actions.shift()!;
    if (a.building) { change(g, state, a.building); syncNav(g); nextLightFrame(g, true); }
    if (a.spawn) wave(g, state, a.spawn, tick);
    if (a.move) { state.move = a.move; state.mode = 'walk'; }
    if (a.mode) state.mode = a.mode;
    if (a.die && !g.lifeOver) {
      forceDeath(g);
      g.lifeOverT = 0;
    }
    input = { ...input, ...a };
  }
  if (g.lifeOver || g.body.dead) return null;
  if (state.hp != null) g.body.hp = 1e4; // invulnT は命中や弾きの判定そのものを消してしまう。
  if (state.infiniteStamina) g.body.stamina = g.body.maxStamina;
  return controls(g, state, scene, input);
}

export function afterTick(g: Game, state: StageState, events: CaptureEvent[] = [], from = 0) {
  if (g.lifeOver || g.body.dead) return;
  if (state.hp != null) health(g, state.hp);
  if (state.infiniteStamina) g.body.stamina = g.body.maxStamina;
  if (state.mode === 'counter') for (let i = from; i < events.length; i++) {
    if (events[i].type === 'parry') state.mode = 'fight';
  }
}

/** 早送り本体は 5 秒ずつ進む。端数を持ち越して出力 fps によらず同じ日数を流す。 */
export function lapseTick(g: Game, state: StageState, scene: Scene) {
  if (g.flowing?.done) throw new Error(`${g.clock.day} 日目に早送りが終わりました。duration または daysPerSecond を短くしてください。`);
  const day = g.clock.day;
  state.credit += (dayLen(g.cal, day) + nightLen(g.cal, day)) * (scene.daysPerSecond ?? 2.5) * STEP;
  if (state.credit > 0) state.credit -= Flow.advance(g, 1e9, state.credit);
}
