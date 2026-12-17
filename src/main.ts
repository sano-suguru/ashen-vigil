// ゲームの本体：初期化と、毎フレームの進行。エントリーポイントの src/loading.ts が、起動の画面を出してから import する。
import './style.css';
import { Game, loadSave } from './game/game';
import { Renderer } from './render/renderer';
import { bakeCount } from './render/stack';
import { UI } from './ui/ui';
import { PhotoMode, type PhotoContext } from './ui/photo';
import { Input } from './input';
import type { MusicState } from './audio/music';
import { AudioEngine, WIND_WEATHER } from './audio/audio';
import { findTarget, promptText, interact, type Target } from './interact';
import { duskTime, darkness, seasonOf, dayLen, nightLen } from './game/time';
import { threatNear } from './game/undead';
import { clamp, dist } from './core/math';
import { SQ } from './render/stack';
import * as Watch from './game/watch';
import { SAVE_KEY } from './game/constants';
import { tipSettings } from './game/tips';
import type { Building } from './game/types';
import type { BodyInput } from './game/body';
import { clampToWorld, lightRadius } from './game/body';
import { approachers, groanSources, waterSound } from './audio/sources';
import { riverLooks } from './render/shore';
import { WORLD_W, WORLD_H, RING_R } from './game/constants';
import { TRAITS } from './world/traits';
import * as Hero from './game/hero';
import * as Funeral from './game/funeral';
import * as Birth from './game/birth';
import * as Review from './game/review';
import * as DeathMoment from './game/deathmoment';
import * as Flow from './game/flow';
import * as Memory from './game/memorylapse';
import * as Past from './game/past';
import * as Events from './game/events';
import * as Milestones from './game/milestones';
import * as Werewolf from './game/werewolf';
import { World, type WorldStage } from './world/world';
import * as Loading from './loading';
import { LoadMap, LAYERS, BEAT, type MapLayer } from './ui/loadmap';
import * as Report from './report/report';
import { PerfRecorder, type FrameCtx } from './perf/record';
import * as Wx from './game/weather';

/** 風の音の強さの倍率：天気の移る途中は、前の天気との間（§49）。 */
function windMul(g: Game): number {
  const w = Wx.weights(g);
  let m = 0;
  for (const k in w) m += w[k as keyof typeof w] * (WIND_WEATHER[k as keyof typeof w] ?? 1);
  return m;
}

/** 川の点の流れの速さ（白波の描画と同じ値。水の音に渡す）。世界が変わった時だけ作り直す。 */
let speedWorld: World | null = null;
let speedFn: (river: number, i: number) => number = () => 0;
function waterSpeedOf(w: World): (river: number, i: number) => number {
  if (w !== speedWorld) {
    const L = riverLooks(w);
    speedFn = (r, i) => L.rivers[r]?.speed[i] ?? 0;
    speedWorld = w;
  }
  return speedFn;
}

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.className = 'view';
app.appendChild(canvas);

const renderer = new Renderer(canvas);
document.fonts.addEventListener('loadingdone', () => renderer.clearOverlay());
const ui = new UI(app, (img, box) => renderer.overlay.minimap(img, box, renderer.scale));
const input = new Input(canvas);
const audio = new AudioEngine();

let game: Game;
let started = false;
let saveT = 0;

/**
 * 振り返りの後、時を流す（§33 の 7・20）。流す前の状態を保存しておき、途中で閉じられたら、
 * 次に開いた時に流した後まで一気に進めて、続ける人を選ぶ所から始める。
 */
function startInterlude(): void {
  const dead = game.resident(game.lifeOver?.rid ?? null);
  if (!dead) return;
  const years = Flow.betweenYears(game, dead.id);
  game.life.interlude = { years };
  game.persist();
  beginLapse(years);
}

/**
 * 早送りの景色（§33 の 32）。速さは一日 1 秒ほど。大きな出来事（家族の死・子の誕生・集落の陥落）の行では
 * しばらくゆっくりにし、Space を押している間は速く、飛ばすと残りを急いで流す（流れた結果は変わらない）。
 */
const LAPSE = { daysPerSec: 1, fast: 5, slow: 0.2, slowFor: 3.5, budget: 14, skipBudget: 200 };
let lapse: { credit: number; slowT: number; skip: boolean; last: number; x: number; y: number; r: number; frame0: number } | null = null;

/** 早送りで映す円（半径 r）が、いまのウィンドウの縦にも横にも収まる寄せ具合（cam.frame の値。ウィンドウの大きさが変わっても毎フレーム測り直す）。 */
function lapseFrame(r: number): number {
  const zoom = 0.92 * Math.min(window.innerWidth / (2 * r), window.innerHeight / (2 * r * SQ));
  return (zoom * 30) / window.innerHeight;
}

/** 集落を、家と墓地が入る引きの絵で映す時の真ん中と半径。 */
function lapseView(sid: number | null): { x: number; y: number; r: number } {
  const s = game.settlement(sid);
  const cx = s ? s.x : game.body.x, cy = s ? s.y : game.body.y;
  let r = RING_R;
  if (s) for (const b of game.bOf(s)) r = Math.max(r, dist(cx, cy, b.x, b.y) + 30);
  return { x: cx, y: cy, r };
}

function beginLapse(years: number): void {
  Flow.startBetween(game, years);
  // 亡くなった人の集落を映す（落ちていても、その場所を映したまま）。
  const v = lapseView(game.flowing!.snap.sid);
  renderer.cam.lift = 0; // 高い所で引いていた分は持ち越さない（§45）
  renderer.cam.close = 0; // 死んだ瞬間の寄せも持ち越さない（引きの絵がウィンドウに収まるように。fit は毎フレーム呼ばれる）
  lapse = { credit: 0, slowT: 0, skip: false, last: performance.now(), ...v, frame0: renderer.cam.frame };
  ui.timelapse();
}

/**
 * これまでの早送り（§33 の 31・C3b）。世界の時は進めず、今の集落の景色に季節だけを巡らせ、年ごとに思い出の行を重ねる。
 * 一年はおよそ 2 秒、思い出の行が出た年はしばらく止まる。5 歳の所で止めて問いを出す。Space で速く、Enter で飛ばす。
 */
let memory: { m: Memory.MemoryLapse; onStart: () => void; last: number; x: number; y: number; r: number; frame0: number; plan: Map<number, number>; pastDay?: number; pastList?: Building[] } | null = null;


/** 写真モード（§57）。見せ方の状態なので Game に置かず、セーブデータにも入れない（ui/photo.ts）。 */
const photo = new PhotoMode();
function photoCtx(): PhotoContext {
  return { started, uiIdle: ui.mode === 'none', busy: !!lapse || !!memory || !!game.flowing || !!game.lifeOver || Loading.isOpen() };
}
/** 写真モードを描画と UI に渡す。 */
function syncPhoto(): void {
  renderer.photo = photo.on;
  ui.photo = photo.on;
}

function beginMemory(onStart: () => void): void {
  const hero = Hero.heroOf(game);
  const m = hero ? Memory.start(game, hero) : null;
  if (!hero || !m) { ui.memoryEnd(onStart); return; }
  renderer.cam.lift = 0; // 高い所で引いていた分は持ち越さない（§45）
  renderer.cam.close = 0; // 死んだ瞬間の寄せも持ち越さない（引きの絵がウィンドウに収まるように。fit は毎フレーム呼ばれる）
  memory = { m, onStart, last: performance.now(), ...lapseView(hero.sid), frame0: renderer.cam.frame, plan: Past.pastPlan(game) };
  ui.memoryLapse();
  ui.memoryHead(Memory.eraAt(game, m), Memory.seasonAt(game, m), 0);
}

function showMemory(res: { lines: Birth.StoryLine[]; ask: boolean }): void {
  if (res.lines.length) ui.memoryLines(res.lines);
  if (res.ask) ui.memoryAsk(game, () => { if (memory) { Memory.answered(memory.m); memory.last = performance.now(); } });
}

function endMemory(): void {
  if (!memory) return;
  const { onStart, frame0 } = memory;
  memory = null;
  renderer.scenery = false;
  input.clear();
  renderer.cam.frame = frame0;
  renderer.cam.fit(window.innerHeight);
  const hero = Hero.heroOf(game);
  if (hero) renderer.cam.jump(game.body.x, game.body.y);
  ui.memoryEnd(onStart);
}

function endLapse(): void {
  if (lapse) { renderer.cam.frame = lapse.frame0; renderer.cam.fit(window.innerHeight); }
  lapse = null;
  ui.timelapseEnd();
}

/** 振り返りの後、選んだ人として続ける。 */
function pickSuccessor(c: Review.Successor): void {
  const dead = game.resident(game.lifeOver?.rid ?? null);
  if (!dead) return;
  ui.startLifeQuiet();
  if (c.kind === 'drifter') {
    Review.continueAsDrifter(game, dead);
    ui.tracked = null;
    game.lifeOverT = 0;
    game.play('bell_dawn');
    game.persist();
    return;
  }
  if (c.kind === 'lottery') {
    if (c.cand) Birth.beginAs(game, c.cand);
    else Birth.lotteryLife(game);
    game.lifeOverT = 0;
    ui.birth(game, () => { lifeBanner(game); game.persist(); });
    return;
  }
  const o = game.resident(c.rid);
  if (!o) return;
  const text = Review.continueAs(game, dead, o);
  ui.tracked = null;
  game.lifeOverT = 0;
  // 続ける人のこれまでを、年代記から見せてから始める（§33 の 31）。知らせは、早送りが終わって遊び始める時に出す。
  ui.memoryScreen(game, () => { if (text) ui.toast(text); lifeBanner(game); game.persist(); });
}
let time = 0;
let acc = 0;
/** ヒットストップの間に押された攻撃・身かわし・持ち替え（§38）。 */
let held = { attack: false, dodge: false, swap: false, blockTap: false };
/** 前のフレームに構えのボタンが押されていたか（止まりの間に押した瞬間を見つけるため）。 */
let lastBlock = false;
const STEP = 1 / 60;

try {
  ui.volume = Number(localStorage.getItem('lychgate-volume') ?? '0.6');
} catch { /* なし */ }
audio.setVolume(ui.volume);
ui.onVolume = (v) => {
  audio.setVolume(v);
  try { localStorage.setItem('lychgate-volume', String(v)); } catch { /* なし */ }
};
// 音楽の音量は環境音・効果音と分ける（設計書 §35）。
try {
  const mv = localStorage.getItem('lychgate-music');
  if (mv != null && Number.isFinite(Number(mv))) ui.musicVolume = clamp(Number(mv), 0, 1);
} catch { /* なし */ }
audio.setMusicVolume(ui.musicVolume);
ui.onMusicVolume = (v) => {
  audio.setMusicVolume(v);
  try { localStorage.setItem('lychgate-music', String(v)); } catch { /* なし */ }
};
input.onGesture = () => audio.unlock();

// 画面エフェクト（光・にじみ・箱庭のぼかし・霧）と fps の表示。URL に ?fps を付けても fps が出る。
// 選んだことがなければ、WebGL を CPU で描く環境（GPU がない）では「低」から始める（設計書 §10）。
// ツール（Playwright のスクリーンショット・計測）が動かす時は除く（「高」の見た目でスクリーンショットを撮る・比べるため）。
if (renderer.post.software && !navigator.webdriver) ui.fxLevel = 'low';
try {
  const fx = localStorage.getItem('lychgate-fx');
  if (fx === 'high' || fx === 'low') ui.fxLevel = fx;
  ui.showFps = localStorage.getItem('lychgate-fps') === '1';
  tipSettings.on = localStorage.getItem('lychgate-tips') !== '0';
} catch { /* なし */ }
if (/[?&]fps/.test(location.search)) ui.showFps = true;
renderer.setFx(ui.fxLevel);
renderer.showFps = ui.showFps;
ui.onFx = (level) => {
  renderer.setFx(level);
  try { localStorage.setItem('lychgate-fx', level); } catch { /* なし */ }
};
ui.tipsOn = tipSettings.on;
ui.onTips = (on) => {
  tipSettings.on = on;
  try { localStorage.setItem('lychgate-tips', on ? '1' : '0'); } catch { /* なし */ }
};
ui.onFps = (on) => {
  renderer.showFps = on;
  try { localStorage.setItem('lychgate-fps', on ? '1' : '0'); } catch { /* なし */ }
};
// 開発者に送る記録（§43）。送るのはステージングのビルドだけ（report/report.ts）。いまは負荷の記録（perf/record.ts）だけ。
let perf: PerfRecorder | null = null;
function setReport(on: boolean): void {
  if (on && Report.available && !perf) {
    const rec = new PerfRecorder({
      screen: () => ({ gpu: renderer.gpuName, fx: renderer.fxLevel, w: innerWidth, h: innerHeight, dpr: renderer.scale }),
      now: () => performance.now(),
    });
    perf = rec;
    renderer.setMarks(rec.render);
    Report.start({ perf: () => rec.take() });
  } else if (!on && perf) {
    Report.stop();
    renderer.setMarks(null);
    perf = null;
  }
}
ui.reportOn = Report.loadSetting();
ui.onReport = (on) => { Report.saveSetting(on); setReport(on); };
setReport(ui.reportOn);
// 隠れていた間は、次のフレームとの間を負荷に数えない。
document.addEventListener('visibilitychange', () => perf?.skip());
/** 最後にカメラを回した時刻・保存を数えた回数と時刻・前のフレームのカメラの位置（負荷の記録が読む）。 */
const perfSeen = { rotate: -1e9, game: null as Game | null, persists: 0, save: -1e9, camX: NaN, camY: NaN };

/** 始まりの画面の、この世界の一言（性格と、滅びの始まり）。 */
function worldIntro(g: Game): string {
  const h = g.world.history;
  const home = h.towns.find((t) => t.home);
  return `この世界は、${g.world.traits.map((t) => TRAITS[t].name).join('であり、')}。${h.yearsAgo}年前に${h.originName}から始まった疫病は、街道の町を順に呑み、${home?.name ?? '最後の町'}も昨夜落ちた。`;
}

function newSeed(): number {
  return (Math.random() * 2 ** 31) | 0;
}

/** 新しい世界を作り、生まれの候補を待つ。初めて遊ぶプレイヤーの候補は、よくある生まれだけ（設計書 §26 A）。 */
function newGame(seed: number, world?: World): Game {
  let first = true;
  try { first = localStorage.getItem(LIVED_KEY) !== '1'; } catch { /* なし */ }
  // 候補を選ぶまでは保存しないので、世界のシードだけを残す。リロードしても同じ世界・同じ候補が出る（引き直しはない。§26 A）。
  try { localStorage.setItem(PENDING_KEY, String(seed)); } catch { /* なし */ }
  return new Game(seed, undefined, { birth: 'choose', first }, world);
}

/**
 * 世界の一日目に、生まれの候補を選んでから生まれの場面へ（§26 A・B）。初めて遊んだフラグと、選びかけの世界のシードは、
 * 遊び始めて世界を初めて残した時に片付ける（それまでにリロードしたら、同じ世界の同じ候補から、まだ初めてのまま選び直す）。
 */
function chooseFirstLife(onStart: () => void): void {
  ui.chooseBirth(Birth.firstCandidates(game), (c) => {
    Birth.beginAs(game, c);
    ui.birth(game, () => {
      onStart();
      game.persist();
      try { localStorage.setItem(LIVED_KEY, '1'); localStorage.removeItem(PENDING_KEY); } catch { /* なし */ }
    });
  });
}
const LIVED_KEY = 'lychgate-lived';
/** 生まれの候補を選んでいる世界のシード（選ぶ前にリロードした時に、同じ世界で開き直す）。 */
const PENDING_KEY = 'lychgate-pending-seed';

/** 候補を選びかけの世界のシード（なければ undefined）。 */
function pendingSeed(): number | undefined {
  try {
    const v = localStorage.getItem(PENDING_KEY);
    return v != null && /^-?\d+$/.test(v) ? Number(v) : undefined;
  } catch { return undefined; }
}

/** 一生の始まりの一言。 */
function lifeBanner(g: Game): void {
  const r = Hero.heroOf(g);
  const s = g.settlement(r?.sid ?? g.homeSid);
  g.banner = { text: r ? r.name : '一日目', sub: r ? `${Math.floor(r.age)}歳。${s?.name ?? ''}。${g.world.traits.map((t) => TRAITS[t].name).join('・')}。` : '', t: 0 };
  g.play('bell_dawn');
}

/**
 * 起動の画面の進み具合：その段に入る時の割合。段ごとにかかる時を測って割り振った
 * （世界を作るのが 6 割、最初のフレームに見える地面を焼くのが 3 割ほど、残りが最初のフレーム）。
 */
const PROGRESS: Record<WorldStage | 'people' | 'light' | 'lamp', number> = {
  land: 0.04, rivers: 0.1, biomes: 0.12, settle: 0.22, history: 0.28, roads: 0.34, things: 0.46, dead: 0.56, people: 0.6, light: 0.68, lamp: 0.94,
};
/** 地図のレイヤーと一緒に出す語り（世界を作る段の順。§17 の「原因から結果」）。 */
const NARRATION: Record<MapLayer, string> = {
  land: '大地が盛り上がり、谷が刻まれる……',
  rivers: '川が、低い所をたどって流れる……',
  biomes: '森と沼と荒野が、それぞれの地を得る……',
  settle: '生き残りたちが、聖堂のまわりに身を寄せる……',
  history: '町が興り、やがて滅ぶ……',
  roads: '人の行き来が、道を踏み固める……',
};
/** 地図が灰に沈む時の、最後の一行（残る）。 */
const LAST_LINE = '聖堂に、灯がともる……';
/** セーブデータから続ける時の語り（世界はもう知っているので、一行だけ）。 */
const RESUME_LINE = '眠っていた世界を、ふたたび起こす……';
/** 灰に沈み始めてから閉じるまで（窓が寄り、灯が残るのを見せ切る）。 */
const SINK_HOLD = 1000;

/**
 * 世界を作り、最初のフレームに見える地面を焼く。段ごとに進み具合を描き直す（画面が固まって見えないように）。
 * 地図のレイヤーと語りは、出来た時に用意し、拍（BEAT）ごとに一つずつ現れるよう遅れを付ける。作るのが速くても見せ場は拍の分だけ見せ、
 * 遅ければ出来た順にすぐ出す。返すのは、作った Game と、起動の画面を閉じてよい時刻。
 * 作る物と順は、一気に作る時と同じ（同じシードなら同じ世界）。
 */
/** カメラが映す所。倒れている間は聖堂を映す（起動の画面で前もって焼く範囲も、これに合わせる）。 */
function follow(g: Game): { x: number; y: number } {
  const k = g.body, ch = g.chapel;
  return k.dead && k.action !== 'down' && ch ? ch : k;
}

async function build(seed: number, resume: boolean, make: (world: World) => Game): Promise<{ game: Game; closeAt: number }> {
  const step = async (key: keyof typeof PROGRESS) => {
    Loading.progress(PROGRESS[key]);
    await Loading.paint();
  };
  if (resume) Loading.say(RESUME_LINE, 0, true);
  const world = new World(seed, true);
  const host = document.querySelector<HTMLElement>('.loading-map');
  const map = host ? new LoadMap(host) : null;
  // 次の拍の時刻（前の拍から BEAT 空ける。遅れて出来た物は、出来た時にすぐ出す）。
  let lastBeat = -Infinity;
  const beat = () => {
    const now = performance.now(), at = Math.max(now, lastBeat + BEAT);
    lastBeat = at;
    return at - now;
  };
  let prev: WorldStage | null = null;
  const show = (done: WorldStage | null) => {
    if (!done || !(LAYERS as readonly string[]).includes(done)) return;
    const layer = done as MapLayer, delay = beat();
    map?.layer(world, layer, delay);
    if (!resume) Loading.say(NARRATION[layer], delay);
  };
  for (const stage of world.build()) {
    show(prev);
    prev = stage;
    await step(stage);
  }
  show(prev);
  await step('people');
  const g = make(world);
  renderer.setWorld(g);
  const at = follow(g);
  renderer.cam.jump(at.x, at.y);
  // 地図は灰に沈み、主人公が始まる所の灯だけが残る。
  const sinkDelay = beat();
  map?.sink(at.x, at.y, sinkDelay);
  if (!resume) Loading.say(LAST_LINE, sinkDelay, true);
  const closeAt = performance.now() + sinkDelay + SINK_HOLD;
  await step('light');
  // 地面のチャンクは一つずつ焼き、50ms ほどたまるごとに画面を描き直す。
  const from = PROGRESS.light, to = PROGRESS.lamp;
  let t = performance.now();
  for (const { done, total } of renderer.warm()) {
    if (performance.now() - t < 50) continue;
    Loading.progress(from + (to - from) * (done / total));
    await Loading.paint();
    t = performance.now();
  }
  await step('lamp');
  return { game: g, closeAt };
}

/** 起動の画面を閉じてよい時刻（build が決める）。 */
let closeAt = 0;

async function boot(): Promise<void> {
  // 開発時だけ：?seed=N で、そのシードの新しい世界を開く（並べる試しのツールが使う）。
  const devSeed = import.meta.env.DEV ? new URLSearchParams(location.search).get('seed') : null;
  if (devSeed != null) {
    const b = new URLSearchParams(location.search).get('birth');
    // 知らない生まれは止める（通すと、手帳の「あなた」のページで落ちる）。空なら既定の騎士。
    const birth = b && Birth.isStartBirth(b) ? b : undefined;
    if (b && !birth) throw new Error(`?birth=${b} は知らない生まれ。使えるのは ${Birth.START_BIRTHS.join('・')}`);
    game = new Game(Number(devSeed), undefined, birth ? { birth } : {});
    renderer.setWorld(game);
    Loading.dismiss();
    started = true;
    return;
  }
  const loaded = loadSave();
  const save = loaded.save;
  const seed = save ? save.seed : pendingSeed() ?? newSeed();
  const built = await build(seed, !!save, (world) => (save ? new Game(seed, save, {}, world) : newGame(seed, world)));
  game = built.game;
  closeAt = built.closeAt;
  if (save) {
    started = true;
    game.banner = { text: `${game.clock.day}日目`, sub: '鐘の音が、ふたたび一日を告げる。', t: 0 };
  } else {
    // バージョンの違うセーブデータは捨てた（§29：開発中は古いセーブデータとの互換性を持たない）。
    // 知らせは起動の画面が閉じてから出す（オーバーレイの下で時間が過ぎないように）。
    if (loaded.discarded) void Loading.closed.then(() => ui.toast('ゲームの更新で前のセーブデータが使えなくなったので、新しい世界から始める。'));
    ui.worldIntro = worldIntro(game);
    ui.howto(true, () => chooseFirstLife(() => {
      started = true;
      lifeBanner(game);
    }));
  }
}

// 開発時のみ：テストから状態にアクセスできるようにする。
if (import.meta.env.DEV) {
  (window as unknown as { __av: unknown }).__av = {
    get game() { return game; }, renderer, ui, audio,

    /** 別のシードの世界に切り替える（並べる試し用）。 */
    setSeed(seed: number) { game = new Game(seed); renderer.setWorld(game); ui.resetWorld(); return game; },
    /** 第6段階の場面を開く（スクリーンショットのツールが使う）。 */
    birth() { ui.birth(game, () => { started = true; }); },
    /** 生まれの候補の画面（世界の一日目。スクリーンショットのツールが使う）。 */
    choose() { chooseFirstLife(() => { started = true; }); },
    review() { ui.lifeReview(game, pickSuccessor, startInterlude); },
    /** 早送りの景色の状態（テストのツールが速さを測る）。 */
    get lapse() { return lapse; },
    /** これまでの早送りの状態。 */
    get memory() { return memory; },
    /** これまでにスプライトスタッキングの画像を焼いた数（カメラを回した時の焼き直しを数える）。 */
    get bakeCount() { return bakeCount; },
    /** 写真モード（§57。スクリーンショットのツールが使う）。入れない時（対話が開いている・早送りの間）は false のまま。 */
    get photo() { return photo.on; },
    set photo(on: boolean) { if (on) photo.enter(photoCtx()); else photo.on = false; syncPhoto(); },
    /** 1 フレームの描画の内訳を、コピーできるテキストで（?prof を付けて開いた時。render/prof.ts）。 */
    prof() { return renderer.profText(); },
  };
}

function newWorld(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* なし */ }
  game = newGame(newSeed());
  renderer.setWorld(game);
  renderer.cam.closeTo(0, window.innerHeight); // 前の世界で死んだ瞬間の寄せを、題字の間に持ち越さない
  ui.tracked = null;
  ui.resetWorld();
  ui.closeModal();
  started = false;
  ui.worldIntro = worldIntro(game);
  chooseFirstLife(() => {
    started = true;
    lifeBanner(game);
    game.persist();
  });
}
ui.onNewWorld = newWorld;
ui.onLapseSkip = () => {
  if (memory) { if (!memory.m.waiting) showMemory(Memory.skip(memory.m)); return; }
  if (lapse && !lapse.skip) { lapse.skip = true; ui.timelapseSkipping(); }
};
ui.onMemories = beginMemory;

function screenToWorld(cx: number, cy: number): { x: number; y: number } {
  const cam = renderer.cam;
  const z = cam.zoom;
  cam.zoom = z * renderer.scale;
  const p = cam.toWorld(cx * renderer.scale, cy * renderer.scale);
  cam.zoom = z;
  return p;
}

// ---- キー（UI が開いている時の扱い） ----
/** メニュー・手帳を開け閉めする音。世界の音（game.play）を通さないので、休む間でも鳴る。 */
const uiSound = (name: 'ui_open' | 'ui_close') => audio.play(name);
input.onKey = (code) => {
  // 早送りの景色の間：Space は押している間速く（ゲームへ渡す）、Enter で飛ばす。これまでの早送りで 5 歳の問いに答えている間は、選ぶ操作をそのまま通す。
  if (memory && !memory.m.waiting) {
    if (code === 'Enter') { ui.onLapseSkip?.(); return true; }
    return code !== 'Space';
  }
  // 5 歳の問いは取り消せないので、速めるために押していた Space では答えない（開いた直後に選べないのは ui.memoryAsk）。
  if (memory?.m.waiting && code === 'Space') return true;
  if (lapse) {
    if (code === 'Enter') { ui.onLapseSkip?.(); return true; }
    return code !== 'Space';
  }
  // 写真モード（§57）：P で入る・戻る。入っている間の Esc は戻るだけ。
  if (photo.key(code, photoCtx())) { syncPhoto(); return true; }
  // 開始画面・陥落画面は、始まる前でも操作できる。
  const menuLike = ui.mode !== 'none';
  if (menuLike) {
    if (code === 'KeyW' || code === 'ArrowUp') { ui.moveCursor(-1); ui.notebookCursorChanged(); return true; }
    if (code === 'KeyS' || code === 'ArrowDown') { ui.moveCursor(1); ui.notebookCursorChanged(); return true; }
    if (code === 'KeyF' || code === 'Space' || code === 'Enter') { ui.confirm(); return true; }
    // ←→（A/D）：選んでいる行の値を上げ下げする（設定の音量）。
    if ((code === 'ArrowLeft' || code === 'KeyA') && ui.adjust(-1)) return true;
    if ((code === 'ArrowRight' || code === 'KeyD') && ui.adjust(1)) return true;
    if (/^Digit[1-9]$/.test(code)) { ui.pickOption(Number(code.slice(5))); return true; }
  }
  if (!started) return menuLike;
  // 休んでいる・籠もっている間は、F で目を覚ます（F をゲームに渡さないので、起きた所で戸にもう一度触れない）。Esc はいつもどおりメニューを開いて止める。
  if (game.resting && ui.mode === 'none' && code === 'KeyF' && Hero.wake(game)) return true;
  if (code === 'Escape') {
    if (ui.mode === 'none') { ui.menu(game); uiSound('ui_open'); }
    else if (ui.mode !== 'closing' && ui.mode !== 'intro') { ui.closeModal(); uiSound('ui_close'); }
    return true;
  }
  if (code === 'Tab') {
    if (ui.mode === 'none') { ui.self(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'self') { ui.notebook(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'people') { ui.places(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'places') { ui.mapPage(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'map') { ui.lore(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'lore') { ui.worldRecord(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook' && ui.notebookPage === 'world') { ui.guide(game); uiSound('ui_open'); }
    else if (ui.mode === 'notebook') { ui.closeModal(); uiSound('ui_close'); }
    return true;
  }
  return ui.blocking;
};
ui.onPhoto = () => { photo.enter(photoCtx()); syncPhoto(); };
ui.onSound = (kind) => audio.play(kind === 'move' ? 'ui_select' : 'ui_open', { volume: kind === 'move' ? 0.7 : 0.6 });
ui.onClose = () => input.clear();

function startRest(): void {
  if (game.night) return;
  // 担いできた亡骸は下ろしてから休む（籠もる時と同じ。担いだまま夕暮れを迎えない）。
  if (game.body.corpse != null) ui.toast(Funeral.lowerCorpse(game));
  game.resting = 'dusk';
}

/** 家で朝まで籠もる（騎士でない主人公。夜だけ）。 */
function startShelter(buildingId: number): void {
  if (!game.night) return;
  Hero.shelter(game, buildingId);
  game.resting = 'dawn';
}

const hooks = {
  rest: startRest,
  shelter: startShelter,
};

function bodyInput(): BodyInput {
  let mx = 0, my = 0;
  if (input.isDown('KeyW')) my -= 1;
  if (input.isDown('KeyS')) my += 1;
  if (input.isDown('KeyA')) mx -= 1;
  if (input.isDown('KeyD')) mx += 1;
  const w = renderer.cam.screenDirToWorld(mx, my);
  const l = Math.hypot(w.x, w.y);
  const aim = screenToWorld(input.mouseX, input.mouseY);
  return {
    mx: l > 0 ? w.x / l : 0,
    my: l > 0 ? w.y / l : 0,
    aimX: aim.x,
    aimY: aim.y,
    attack: input.lmbPressed,
    draw: input.lmb, cancelDraw: input.lmbLost,
    block: input.rmb,
    dodge: input.wasPressed('Space'),
    swap: input.wasPressed('KeyR'),
  };
}

let target: Target | null = null;

/** 音楽に渡す状態（§35）。時刻の音楽は遊んでいる間だけ（時が流れる間・一生の終わり・眠っている間は黙る）。 */
function musicState(): MusicState {
  return {
    started,
    time: !game.flowing && !game.lifeOver && !game.resting && !memory,
    // これまでの早送り（§33 の 31）も、人生の間の早送りと同じ音楽（持続音と主題の欠片）。いまの時刻の音楽は鳴らさない。
    // 新しい世界の最初の一生（題字の間）では、題字の一曲のまま。
    between: !!game.flowing?.between || (!!memory && started),
    paused: document.hidden,
    day: game.clock.day,
    t: game.clock.t,
    dayLen: dayLen(game.cal, game.clock.day),
    nightLen: nightLen(game.cal, game.clock.day),
    season: seasonOf(game.cal, game.clock.day),
  };
}

/**
 * これまでの早送りの 1 フレーム：集落を引きで映し、その年の建物を景色の季節と時刻（昼と夜が巡る）で描き（世界の時は進めない）、思い出の行を進める。
 */
function memoryFrame(dt: number): void {
  const mem = memory!;
  const cam = renderer.cam;
  const k = 1 - Math.exp(-dt * 1.5);
  cam.frame += (lapseFrame(mem.r) - cam.frame) * k;
  cam.fit(window.innerHeight);
  cam.x += (mem.x - cam.x) * k;
  cam.y += (mem.y - cam.y) * k;
  // 描く間だけ、時計を景色の季節と時刻に、建物をその年に建っていた物にする（描き終えたら戻す。ゲームの時は進まない）。
  const clock = game.clock;
  const day = Memory.dayOfSeason(game, Memory.seasonAt(game, mem.m));
  const wx = game.wx, lightning = game.lightning;
  const past = Memory.dayAt(game, mem.m);
  // 差し替える物を先に作ってから差し替える（差し替えた後に投げても、finally で必ず戻す）。
  // 年が変わった時だけ作り直す（墓の数え直しやコピーを、フレームごとにしない）。
  if (mem.pastDay !== past || !mem.pastList) { mem.pastDay = past; mem.pastList = Past.buildingsAt(game, mem.plan, past); }
  const pastBuildings = mem.pastList;
  const t = Memory.clockT(game, mem.m, day);
  const swords = game.settlements.map((s) => s.swords);
  const buildings = game.swapBuildings(pastBuildings);
  try {
    for (const s of game.settlements) s.swords = s.swords.filter((w) => w.day <= past);
    game.clock = { ...clock, day, t };
    game.wx = { ...wx, plan: [] };
    game.weather = 'clear';
    game.lightning = 0;
    game.lights.scenery = { day: past, x: cam.x, y: cam.y };
    renderer.scenery = true;
    renderer.sceneryDay = past;
    renderer.render(game, dt, { prompt: null, tracked: null, time });
  } finally {
    game.clock = clock;
    game.wx = wx;
    game.lightning = lightning;
    game.lights.scenery = null;
    game.swapBuildings(buildings);
    game.settlements.forEach((s, i) => { s.swords = swords[i]; });
  }
  const now = performance.now();
  const realDt = Math.min(0.25, (now - mem.last) / 1000);
  mem.last = now;
  showMemory(Memory.step(mem.m, realDt, input.isDown('Space')));
  ui.typingTick(dt);
  if (!memory) return;
  ui.memoryHead(Memory.eraAt(game, mem.m), Memory.seasonAt(game, mem.m), Math.floor(mem.m.age));
  if (mem.m.done) endMemory();
}

function frame(dt: number): void {
  // 早送りの景色の間は下の描画まで来ないので、ここでも写真モードから戻す。
  photo.update(photoCtx());
  syncPhoto();
  time += dt;
  if (memory) {
    memoryFrame(dt);
    // 新しい世界の始まり（題字の間）なら、環境音は消したまま（§35）。
    audio.update({ night: 0, weather: 'clear', threat: 0, indoors: false, paused: !started }, dt);
    audio.updateMusic(musicState());
    // 早送りの間のキーやクリックを、遊び始めた時に持ち越さない（Space の回避・クリックの攻撃）。
    input.endFrame();
    return;
  }
  if (!started) {
    renderer.cam.update(dt, game.body.x, game.body.y);
    renderer.render(game, dt, { prompt: null, tracked: null, time });
    // ui.update は遊び始めてから呼ぶので、生まれの場面の本文は、ここで打ち進める（呼ばないと空の羊皮紙のまま止まる）。
    ui.typingTick(dt);
    // 題字の間はタイトルの一曲だけ（§35）。前の世界の環境音（風・夜のうねり・虫）は消す。
    audio.update({ night: 0, weather: 'clear', threat: 0, indoors: false, paused: true }, dt);
    audio.updateMusic(musicState());
    return;
  }
  // 起動の画面が覆っている間（続きから始めて、薄れ終えるまで）は、時を進めない（操作できないまま襲われないように）。
  const paused = ui.blocking || document.hidden || Loading.isOpen();
  // 止まっている間に離されたボタンは見えないので、引いていた弓は放たずにやめる（次に押すまで）。
  if (paused) input.lmbLost = true;

  if (!paused) {
    if (input.wasPressed('KeyQ')) { renderer.cam.rotate(1); perfSeen.rotate = performance.now(); }
    if (input.wasPressed('KeyE')) { renderer.cam.rotate(-1); perfSeen.rotate = performance.now(); }
    if (input.wheel && renderer.cam.lift === 0) renderer.cam.zoomBy(input.wheel, window.innerHeight); // 高い所で引いている間はホイールでズームしない（§45）

    if (game.resting) {
      // 夕方まで早送り。
      const until = game.resting;
      for (let i = 0; i < 360 && game.resting; i++) {
        game.update(1 / 30, null);
        if (game.lifeOver) game.resting = false;
        else if (until === 'dusk' && (game.night || game.clock.t >= duskTime(game.cal, game.clock.day))) game.resting = false;
        else if (until === 'dawn' && !game.night) game.resting = false;
      }
      if (!game.resting) {
        game.sfx.length = 0;
        // 獣の姿で夜を過ごした主人公は、野で目を覚ます（設計書 §28。werewolf.ts が知らせる）。
        if (until !== 'dusk' && !Werewolf.takeWoke(game)) Hero.unshelter(game);
      }
    } else {
      const inp = bodyInput();
      // ヒットストップ（§38）：主人公の一撃が当たった瞬間、世界の進みをわずかに止める。止まっている間に押した攻撃・身かわし・構え（§44）は、動き出す時に使う。
      if (game.hitStop > 0) {
        game.hitStop -= dt;
        held = { attack: held.attack || inp.attack, dodge: held.dodge || inp.dodge, swap: held.swap || inp.swap, blockTap: held.blockTap || (inp.block && !lastBlock) };
      } else {
        // 主人公が死んだ瞬間は、世界の進みを遅くする（deathmoment.ts）。
        acc += dt * DeathMoment.now(game).scale;
        let first = true;
        while (acc >= STEP) {
          const now = first ? { ...inp, attack: inp.attack || held.attack, dodge: inp.dodge || held.dodge, swap: inp.swap || held.swap, blockTap: held.blockTap } : { ...inp, attack: false, dodge: false, swap: false };
          game.update(STEP, now);
          if (first) held = { attack: false, dodge: false, swap: false, blockTap: false };
          first = false;
          acc -= STEP;
          if (game.hitStop > 0) { acc = 0; break; } // 当たったフレームで止める
        }
      }
      lastBlock = inp.block;
      clampToWorld(game.body, WORLD_W, WORLD_H);
      target = findTarget(game);
      if (input.wasPressed('KeyF') && target) {
        interact(game, ui, target, hooks);
        input.clear();
      }
    }
  }

  // カメラ。倒れている間は聖堂を映す。
  const k = game.body;
  const { x: fx, y: fy } = follow(game);
  // 主人公が死んだ瞬間は、亡骸へ寄せる（deathmoment.ts。遊んでいる間と早送りの間は 0）。その場で次の一生へ移る時（流れ着いた誰か・生まれを選ぶ誰か）は、跳ばずに引き戻す（早送りへ移る時は beginLapse・beginMemory で 0 にする）。
  const close = DeathMoment.now(game).close, cam0 = renderer.cam.close;
  renderer.cam.closeTo(close >= cam0 || cam0 - close < 0.002 ? close : cam0 + (close - cam0) * (1 - Math.exp(-dt * 3)), window.innerHeight);
  if (lapse) {
    // 早送りの間は、亡くなった人の集落を引きの絵で（寄せ具合も、ゆっくり引いていく）。
    const cam = renderer.cam;
    cam.frame += (lapseFrame(lapse.r) - cam.frame) * (1 - Math.exp(-dt * 1.5));
    cam.fit(window.innerHeight);
    cam.x += (lapse.x - cam.x) * (1 - Math.exp(-dt * 1.5));
    cam.y += (lapse.y - cam.y) * (1 - Math.exp(-dt * 1.5));
  } else {
    // 見張り台・石壁の上（登り降りの途中も）では、描いている所（高い所）と、その下の射る地面との間を画面の真ん中に。
    const hp = Watch.heroPose(game);
    // 登っている間は、射手の目で見渡せるよう自動で引く（§45）。
    renderer.cam.liftTo(!!hp && !k.dead, dt, window.innerHeight);
    if (hp && !k.dead) {
      const up = renderer.cam.screenDirToWorld(0, -hp.z * 0.5 / SQ);
      renderer.cam.update(dt, hp.x + up.x, hp.y + up.y);
    } else renderer.cam.update(dt, fx, fy);
  }

  let prompt = null;
  if (target && !paused && !game.resting) {
    const p = promptText(target, game);
    prompt = p;
  }
  // F で開いた対話などを、このフレームから見せる。
  photo.update(photoCtx());
  syncPhoto();
  renderer.render(game, paused && !lapse ? 0 : dt, { prompt, tracked: ui.tracked, time });
  ui.camAngle = renderer.cam.angle;
  ui.update(game, dt);

  // 音。
  const panOf = (x: number, y: number) => clamp((renderer.cam.toScreen(x, y).x - renderer.cam.w / 2) / (renderer.cam.w / 2), -1, 1);
  for (const s of game.sfx) {
    const opts = s.x == null || s.y == null ? { volume: s.volume } : { volume: s.volume, pan: panOf(s.x, s.y), distance: dist(s.x, s.y, k.x, k.y) };
    if (s.delay) setTimeout(() => audio.play(s.name, opts), s.delay * 1000);
    else audio.play(s.name, opts);
  }
  const night = darkness(game.cal, game.clock);
  game.sfx.length = 0;
  // 近づいてくる亡者の足音（§37）。止まっている間・休む間・主人公の死と時が流れる間は鳴らさない。
  audio.updateSteps(paused || game.resting || game.lifeOver || game.flowing ? [] : approachers(game.undead, k.x, k.y, panOf), dt);
  audio.update({
    night,
    weather: Wx.main(game), // 音色・滴る音・こもりは、見た目で勝っている天気で（§49）
    rainAmt: Wx.amount(game, 'storm') + 0.6 * Wx.amount(game, 'rain'),
    windMul: windMul(game),
    biome: game.world.biomeAt(k.x, k.y),
    winter: seasonOf(game.cal, game.clock.day) === 3,
    dawn: game.clock.t < 60 ? 1 - game.clock.t / 60 : 0,
    dayT: game.clock.t,
    dayLen: dayLen(game.cal, game.clock.day),
    threat: threatNear(game, k.x, k.y),
    // 夜のうめき声は、闇の中にいる本物の亡者から（§37）。昼は数えない。
    groans: night > 0.45 ? groanSources(game.undead, k.x, k.y, lightRadius(k), panOf) : [],
    // 近くの水の音（§48）。速さは白波の描画と同じ値で、見た目の早瀬と音の大きい所をそろえる。
    water: waterSound(game.world, k.x, k.y, panOf, waterSpeedOf(game.world)),
    indoors: !!game.resting || (ui.mode === 'menu' && !ui.panel.startsWith('settings')) || ui.mode === 'notebook',
    paused: document.hidden,
    // 主人公の死と、時が流れる間は重いうねりを鳴らさない（§35。悲しみの場面に恐怖の音は混ぜない）。
    calm: !!game.lifeOver || !!game.flowing,
  }, dt);
  // 音楽（§35）：時刻の音楽は遊んでいる間だけ（時が流れる間・一生の終わり・眠っている間は黙る）。
  // 人生の出来事（弔い・死・継ぐ人）は game.music から拾う。人生と人生の間の早送りには持続音と主題の欠片。
  for (const c of game.music) audio.musicCue(c);
  game.music.length = 0;
  audio.updateMusic(musicState());

  // 生まれの問いと、感染した家族を匿うか（§26 K）。
  if (started && ui.mode === 'none' && !game.flowing && !game.lifeOver && !game.resting) {
    const q = Milestones.pendingQuestion(game);
    if (q) ui.birthQuestion(game, q, () => { input.clear(); game.persist(); });
    else if (Events.pendingProposal(game)) ui.proposalChoice(game, () => input.clear());
    else if (game.pendingHide.length) {
      const id = game.pendingHide.shift()!;
      ui.hideChoice(game, id, () => input.clear());
    }
  }

  // 人生と人生の間に時が流れている（§33 の 20・32）：景色を見せながら、一日 1 秒ほどで進める。
  if (game.flowing?.between && lapse) {
    const f = game.flowing;
    // 1 フレームの長さは 0.05 秒で切られている（loop）ので、遅いマシンでも一日 1 秒になるよう、本当に過ぎた時間で測る。
    const now = performance.now();
    const realDt = Math.min(0.25, (now - lapse.last) / 1000);
    lapse.last = now;
    if (!f.done) {
      if (lapse.skip) Flow.advance(game, LAPSE.skipBudget, Infinity);
      else {
        const speed = lapse.slowT > 0 ? LAPSE.slow : input.isDown('Space') ? LAPSE.fast : LAPSE.daysPerSec;
        const day = game.clock.day;
        // 借りが溜まりすぎない（重いマシンで遅れても、後で一度に走らない）よう、1 フレームぶんの上限を置く。
        const daySec = dayLen(game.cal, day) + nightLen(game.cal, day);
        lapse.credit = Math.min(lapse.credit + realDt * speed * daySec, daySec * 0.5);
        if (lapse.credit > 0) lapse.credit -= Flow.advance(game, LAPSE.budget, lapse.credit);
      }
    }
    const big = ui.timelapseTick(game);
    // 大きな出来事の行が来たら、溜まった分も捨てて、すぐにゆっくりにする。
    if (big && !lapse.skip) { lapse.slowT = LAPSE.slowFor; lapse.credit = 0; }
    lapse.slowT = Math.max(0, lapse.slowT - realDt);
    const res = Flow.endBetween(game);
    if (res) {
      endLapse();
      game.sfx.length = 0;
      game.persist();
      ui.successorList(game, pickSuccessor, startInterlude, res);
    }
  }

  // 一生の終わり（§26 C）：振り返り、誰として続けるかを選ぶ。
  if (game.lifeOver) {
    if (game.lifeOverT === 0 && !game.flowing) game.persist();
    game.lifeOverT += dt;
    if (game.lifeOverT > DeathMoment.DEATH_HOLD && !game.flowing && (ui.mode === 'none' || ui.mode === 'dialog' || ui.mode === 'notebook' || ui.mode === 'menu')) {
      ui.closeModal();
      // 時を流す途中で閉じられていた：流す前の状態から、同じ年数をもう一度流す（一つのフレームで流し切ると画面が長く固まるので、毎フレーム少しずつ）。
      const pending = game.life.interlude;
      if (pending && !pending.done) beginLapse(pending.years);
      else ui.lifeReview(game, pickSuccessor, startInterlude);
    }
  } else game.lifeOverT = 0;

  // 自動保存。
  saveT += dt;
  if (saveT > 15 && !game.flowing && ui.mode !== 'closing') {
    saveT = 0;
    game.persist();
  }
}

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  perf?.frameStart(now);
  if (game) game.timing = perf ? perf.game : null;
  frame(dt);
  input.endFrame();
  if (perf) perf.frameEnd(perfCtx());
  requestAnimationFrame(loop);
}

/** 負荷の記録に添える、このフレームの状況。隠れている間は数えない（null）。 */
function perfCtx(): FrameCtx | null {
  if (document.hidden || !game) return null;
  const now = performance.now(), cam = renderer.cam;
  // 世界を作り直した時は、数え直しを保存と見なさない。
  if (perfSeen.game !== game) perfSeen.game = game;
  else if (game.persists !== perfSeen.persists) perfSeen.save = now;
  perfSeen.persists = game.persists;
  const moving = Math.abs(cam.x - perfSeen.camX) + Math.abs(cam.y - perfSeen.camY) > 0.5;
  perfSeen.camX = cam.x;
  perfSeen.camY = cam.y;
  return {
    phase: memory ? 'memory' : !started ? 'title' : game.flowing ? 'lapse' : game.resting ? 'rest' : ui.blocking ? 'menu' : 'play',
    night: game.night,
    sinceRotate: Math.min(600, (now - perfSeen.rotate) / 1000),
    sinceSave: Math.min(600, (now - perfSeen.save) / 1000),
    moving,
  };
}

function onResize(): void {
  renderer.resize();
  ui.resize();
  renderer.uiScale = ui.scale;
}
window.addEventListener('resize', onResize);
onResize();
// これまでの早送りの間は保存しない（続ける人の知らせと、これまでを見せる前の世界を保存しないように。始まる時に保存する）。
const saveNow = () => { if (game && started && !game.flowing && !memory && ui.mode !== 'closing') game.persist(); };
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// フォントの読み込みを少し待ってから世界を作る（重い処理の前に文字を出すため）。
// ドットのフォントを読み込んでから世界を作る（画面内の文字にも使うため）。
// 最初のフレーム（見える物の画像を焼くので重い）は起動の画面の下で描き、描き終えてから起動の画面を消す。
Promise.all([document.fonts.load('28px Shinonome'), document.fonts.load('16px Misaki'), document.fonts.load('20px K12x10')]).catch(() => undefined)
  .then(() => {
    // 世界を作る間に音楽の音声ファイルを読み込んでおき、最初に押した時（ブラウザが許していれば開いた時）から鳴らせるようにする。
    // フォントの後にするのは、起動の画面の文字を出すのを、音声ファイルの読み込みで遅らせないため。
    audio.prepare();
    return boot();
  })
  .then(() => requestAnimationFrame((t) => {
    try {
      last = t;
      loop(t);
      // 閉じる時は、タイトルと添え書きが遊び方の画面のタイトルの所へ動いて重なる（続きからの時は、全体が薄れる）。
      Loading.finish(closeAt, { logo: document.querySelector<HTMLElement>('.howto .logo'), sub: document.querySelector<HTMLElement>('.howto .subtitle') });
    } catch (e) {
      // 最初のフレームで落ちた時も、起動の画面のまま黙って止まらず、そう伝える。
      Loading.fail();
      throw e;
    }
  }))
  .catch((e: unknown) => { Loading.fail(); throw e; });
