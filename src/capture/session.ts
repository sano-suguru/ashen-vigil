// 撮影ページごとにセッションを作る。カメラを変更しても世界を再生成せずに済むよう、世界とシーンを別々にキャッシュする。
import { keep, measured, prepareWorld, worldKey, type PreparedWorld } from './worlds';
import { CAPTURE_EVENTS, type CaptureEvent } from '../game/capture-event';
import * as DeathMoment from '../game/deathmoment';
import { Renderer, type FxLevel } from '../render/renderer';
import { UI } from '../ui/ui';
import { applyCamera, mergeCamera, validateCamera, type CameraSpec, type CameraState } from './camera';
import { CaptureDraw } from './draw';
import { inspect, measure, project, subjectView } from './inspect';
import { sceneChoices } from './scene';
import { lightTime, type Scene, validateScene } from './stage';
import { PLACE_KINDS, survey, type SurveyOptions } from './survey';
import { Timeline, checkTick, type StillPoint } from './timeline';
import { HZ, ticks } from '../core/ticks';
import { validateExpect } from './expect';

interface Mark {
  origin: StillPoint;
  point: StillPoint;
  spec: CameraSpec;
  pose: CameraState;
  picture: string;
  effects: ReturnType<CaptureDraw['save']>;
}

interface Travel {
  until?: CaptureEvent['type'];
  peak?: boolean;
  deadline?: number;
}

export class Session {
  private readonly draw: CaptureDraw;
  private readonly worlds = new Map<string, PreparedWorld>();
  private readonly marks = new Map<string, Mark>();
  private origin?: StillPoint;
  private timeline?: Timeline;
  private camera!: CameraSpec;
  private pose!: CameraState;
  private playing?: number;
  private angles: Array<(() => void) | undefined> = [];
  private stoppedAt = 0;
  private playError?: Error;
  private ready = false;
  private hud = false;

  constructor(private readonly renderer: Renderer, private readonly ui: UI) {
    this.draw = new CaptureDraw(renderer);
    this.ui.photo = this.renderer.photo = true;
    this.renderer.showFps = false;
  }

  info() {
    return { gpu: this.renderer.gpuName, hz: HZ, events: CAPTURE_EVENTS, places: PLACE_KINDS,
      scene: this.timeline?.scene.name, tick: this.timeline?.state.tick, playing: this.playing != null,
      playError: this.playError?.message, worlds: [...this.worlds.keys()], marks: this.marks.size };
  }

  catalog() {
    return { ...sceneChoices, events: CAPTURE_EVENTS, places: PLACE_KINDS };
  }

  private get current(): Timeline {
    if (!this.timeline) throw new Error('シーンが読み込まれていません。load holy などで準備してください');
    if (this.playError) { const error = this.playError; this.playError = undefined; throw error; }
    return this.timeline;
  }

  validate(scene: unknown, expect?: unknown, camera?: unknown) {
    validateScene(scene);
    if (expect !== undefined) validateExpect(expect);
    if (camera !== undefined) validateCamera(camera);
  }

  // メモリにない村と、撮影プロセスへの転送待ちの村だけをディスクキャッシュの対象にする。
  villageKey(scene: Scene) {
    validateScene(scene);
    const key = worldKey(scene), world = this.worlds.get(key);
    if (scene.resumeVillage && (!world || world.pendingVillage)) return key;
  }

  // ディスクへの書き込みに失敗した場合は、次の load で再送できるようセーブデータを保持する。
  retryVillage(key: string, data: string) {
    const world = this.worlds.get(key);
    if (world) world.pendingVillage = data;
  }

  load(scene: Scene, saved?: string) {
    this.pause();
    validateScene(scene);
    this.playError = undefined;
    const start = performance.now();
    const key = worldKey(scene);
    const same = this.origin && (!scene.resumeVillage || this.worlds.has(key))
      && JSON.stringify(this.origin.scene) === JSON.stringify(scene);
    let setupMs = 0, prep = { reuse: 'scene', worldMs: 0, newGameMs: 0, growthMs: 0, restoreMs: 0, saveMs: 0 };
    const previous = this.timeline && this.origin && {
      origin: this.origin, tick: this.timeline.state.tick, camera: this.camera,
    };
    let timeline!: Timeline;
    try {
      if (same) prep.restoreMs = measured(() => { timeline = Timeline.resume(this.origin!); });
      else {
        const { game, ...timing } = prepareWorld(this.worlds, scene, saved);
        prep = timing;
        setupMs = measured(() => { timeline = new Timeline(game, scene); });
        prep.saveMs += measured(() => { this.origin = timeline.save(); });
      }
      this.install(timeline, timeline.state.stage.camera);
      const world = this.worlds.get(key), villageData = world?.pendingVillage;
      if (world) delete world.pendingVillage;
      return { ...this.recipe(), ...prep, villageData, generationMs: prep.worldMs + prep.newGameMs, setupMs, totalMs: performance.now() - start };
    } catch (error) {
      return this.recover(error, previous);
    }
  }

  // 初期配置や再生中の入力に失敗した場合は、次のコマンドに備えてゲームと経路探索、エフェクトの状態を復元する。
  private recover(error: unknown, previous?: { origin: StillPoint; tick: number; camera: CameraSpec }): never {
    this.timeline = this.origin = undefined;
    if (previous) {
      try {
        this.origin = previous.origin;
        this.install(Timeline.resume(previous.origin), previous.camera);
        this.travel(previous.tick, {});
      } catch (recovery) {
        this.timeline = this.origin = undefined;
        throw new Error(`${error}。前のシーンを復元できませんでした。load で準備し直してください（${recovery}）`);
      }
    }
    throw error;
  }

  private prepare(timeline: Timeline, effects?: Mark['effects']) {
    this.angles = [];
    this.timeline = timeline;
    // 継承画面は通常プレイ中の Escape で閉じられないため、シーンのロード時に明示的に閉じる。
    this.ui.mode = 'none';
    this.ui.closeModal();
    this.ui.resetWorld();
    this.draw.reset(timeline.game, effects);
  }

  private install(timeline: Timeline, spec: CameraSpec, pose?: CameraState, effects?: Mark['effects']) {
    this.prepare(timeline, effects);
    this.camera = spec;
    this.view(pose, !effects);
  }

  private view(previous?: CameraState, advance = true) {
    const { game, state } = this.current;
    this.ready = false;
    this.renderer.cam.close = DeathMoment.now(game).close;
    this.pose = applyCamera(game, this.renderer.cam, this.camera, state.tick / HZ, previous);
    if (advance) this.draw.step(game, state.tick, lightTime(game, state.stage.light));
  }

  baseCamera() { return this.current.state.stage.camera; }

  private get picture() { return [innerWidth, innerHeight, this.renderer.fxLevel].join('/'); }

  recipe() {
    const { scene, state } = this.current;
    return { scene, camera: this.camera, tick: state.tick, time: state.tick / HZ };
  }

  save(key: string) {
    this.pause();
    const start = performance.now();
    const point = this.current.state.tick ? this.current.save() : this.origin!;
    keep(this.marks, key, { origin: this.origin!, point, spec: this.camera, pose: this.pose, effects: this.draw.save(), picture: this.picture }, 4);
    return { ...this.recipe(), saveMs: performance.now() - start };
  }

  restore(key: string) {
    const mark = this.marks.get(key);
    if (!mark) return null;
    this.pause();
    const start = performance.now();
    this.playError = undefined;
    this.origin = mark.origin;
    this.install(Timeline.resume(mark.point), mark.spec, mark.pose, mark.effects);
    if (mark.picture !== this.picture) this.reframe(mark.spec);
    return { ...this.recipe(), restoreMs: performance.now() - start };
  }

  clear() {
    this.worlds.clear();
    this.marks.clear();
  }

  // カメラの追従遅延や、画面付近で更新する煙や足跡のエフェクトは、それまでの画角に依存する。
  // 撮り直しでこれらを再現するため、変更後のカメラ設定をシーンの先頭から適用する。
  private reframe(spec: CameraSpec) {
    const tick = this.current.state.tick;
    this.install(tick ? Timeline.resume(this.origin!) : this.current, spec);
    if (tick) this.seek(tick);
  }

  /** 同じ時点を複数のカメラで撮る。シミュレーションだけ共有し、追従や煙、足跡は各カメラで更新する。 */
  prepareCameras(tick: number, base: CameraSpec, patches: CameraSpec[]) {
    checkTick(tick);
    if (patches.length < 2 || patches.length > 8) throw new Error('同時に進めるカメラは2〜8台です');
    const previous = { origin: this.origin!, tick: this.current.state.tick, camera: this.camera };
    const specs = patches.map(patch => mergeCamera(base, patch));
    specs.forEach(spec => validateCamera(spec));
    try {
      const timeline = Timeline.resume(previous.origin);
      this.prepare(timeline);
      const { state } = timeline;
      const views = specs.map(spec => ({ spec, motion: this.renderer.newCameraMotion(), pose: undefined as CameraState | undefined }));
      for (;;) {
        for (const view of views) {
          view.motion.activate();
          this.camera = view.spec;
          this.view(view.pose);
          view.pose = this.pose;
          view.motion.retain();
          if (state.tick === tick) {
            const camera = { ...this.renderer.cam };
            this.angles.push(() => {
              view.motion.activate();
              Object.assign(this.renderer.cam, camera);
              this.camera = view.spec;
              this.pose = view.pose!;
            });
          }
        }
        if (state.tick === tick) break;
        timeline.step();
      }
    } catch (error) { this.recover(error, previous); }
  }

  useCamera(index: number) {
    const activate = this.angles[index];
    if (!activate) throw new Error('比較用のカメラを準備し直してください');
    activate();
    this.ready = false;
    this.angles[index] = undefined;
  }

  setCamera(patch: CameraSpec, replace = false, base?: CameraSpec) {
    validateCamera(patch);
    const before = this.camera, tick = this.current.state.tick;
    const spec = replace ? patch : mergeCamera(base ?? before, patch);
    validateCamera(spec);
    if (JSON.stringify(spec) !== JSON.stringify(before)) {
      try { this.reframe(spec); }
      catch (error) { this.reframe(before); this.seek(tick); throw error; }
    }
    return { camera: this.camera, pose: this.pose };
  }

  inspect(options: Parameters<typeof inspect>[2] = {}) {
    const { game, state, scene } = this.current;
    const info = inspect(game, this.renderer.cam, options, this.renderer, state.tick / HZ);
    if (scene.preset === 'title') {
      info.heroVisible = false;
      info.enemyOverlap = info.visibleEnemies = info.visibleResidents = info.visibleBuildings = 0;
      info.actors = info.actors && [];
      info.buildings = info.buildings && [];
      info.warnings = ['題字で画面が覆われます。背後のゲームの座標は投影の参考値です'];
    }
    return { ...info, scene: scene.name,
      tick: state.tick, time: state.tick / HZ, frame: game.frame, playing: this.playing != null, ready: this.ready,
      hud: this.hud, menu: this.ui.mode, pose: this.pose, size: [innerWidth, innerHeight], fx: this.renderer.fxLevel };
  }

  survey(options: SurveyOptions) {
    return survey(this.current.game, options);
  }

  events() { return this.current.state.events; }

  /** 撮り直しでは座標が変わる場合もある。指定コマの現在のカメラで、今回の発生地点を投影する。 */
  eventView(type: CaptureEvent['type'], occurrence = 1) {
    if (type === 'season') return; // 季節は世界全体で変わる。
    const { game, state } = this.current;
    const event = state.events.filter(e => !e.setup && !e.abstract && e.type === type)[occurrence - 1];
    if (!event || event.tick !== state.tick) return;
    const { x, y, tick } = event;
    const { u, v, inFrame } = project(this.renderer.cam, { x, y });
    const heroInvolved = event.actor === game.heroRid || event.target === game.heroRid;
    return { type, tick, x, y, u, v, inFrame, heroInvolved };
  }

  async digest() {
    const data = new TextEncoder().encode(JSON.stringify(this.current.fingerprint()));
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  seek(tick: number, options: Travel = {}) {
    checkTick(tick);
    if (options.until && !CAPTURE_EVENTS.includes(options.until)) throw new Error('未対応のイベントです。help で一覧を確認してください');
    const previous = { origin: this.origin!, tick: this.current.state.tick, camera: this.camera };
    try { return this.travel(tick, options); }
    catch (error) { return this.recover(error, previous); }
  }

  private travel(tick: number, options: Travel) {
    const start = performance.now();
    if (this.current.state.tick > tick) {
      // 初期状態・カメラ設定・解像度・エフェクト品質が一致するチェックポイントだけを再利用する。
      const closest = [...this.marks.values()].filter(m => m.origin === this.origin && m.point.state.tick <= tick
        && m.picture === this.picture && JSON.stringify(m.spec) === JSON.stringify(this.camera))
        .sort((a, b) => b.point.state.tick - a.point.state.tick)[0];
      if (closest) this.install(Timeline.resume(closest.point), this.camera, closest.pose, closest.effects);
      else this.install(Timeline.resume(this.origin!), this.camera);
    }
    const { state, game, scene } = this.current;
    const initial = state.tick;
    if (tick !== initial) this.angles = [];
    const enemies = () => scene.preset === 'title' ? 0 : measure(game, this.renderer.cam, undefined, state.tick / HZ).visibleEnemies;
    let peak = options.peak ? { count: enemies(), tick: initial } : undefined;
    let found, timedOut = false;
    while (state.tick < tick) {
      if (options.deadline && Date.now() >= options.deadline) { timedOut = true; break; }
      const n = state.events.length;
      this.current.step();
      this.view(this.pose);
      if (peak) {
        const count = enemies();
        if (count > peak.count) peak = { count, tick: state.tick };
      }
      if (options.until && n < state.events.length) {
        found = state.events.slice(n).find(e => e.type === options.until && !e.abstract);
        if (found) break;
      }
    }
    return { tick: state.tick, time: state.tick / HZ, steps: state.tick - initial, frame: game.frame,
      found, peak, timedOut, advanceMs: performance.now() - start };
  }

  /** 再生中はアイドルタイムアウトを無効にする。再生終了・中断・失敗のいずれも pause を通る。 */
  playbackIdleMs() {
    return this.playing == null ? performance.now() - this.stoppedAt : 0;
  }

  pause() {
    if (this.playing != null) {
      window.clearInterval(this.playing);
      this.playing = undefined;
      this.stoppedAt = performance.now();
    }
    return this.info();
  }

  /** 常駐セッションでの明示的な再生だけを実時間で進める。出力時刻は整数の tick で指定する。 */
  resume(seconds: number, repeat = 1, speed = 1) {
    this.pause();
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('seconds は0以上の秒数です');
    if (!Number.isInteger(repeat) || repeat < 1 || repeat > 100) throw new Error('repeat は 1〜100 回です');
    if (!Number.isFinite(speed) || speed < 0.05 || speed > 60) throw new Error('speed は 0.05〜60 倍です');
    const tick = this.current.state.tick;
    const stop = tick + ticks(seconds);
    let start = performance.now();
    checkTick(stop);
    this.playing = window.setInterval(() => {
      try {
        const next = Math.min(stop, tick + Math.floor((performance.now() - start) * HZ * speed / 1000));
        this.seek(next);
        if (next < stop) return;
        if (--repeat === 0) this.pause();
        else {
          // ループ再生の経過時間にチェックポイントの復元時間を含めない。
          this.seek(tick);
          start = performance.now();
        }
      } catch (e) { this.pause(); this.playError = e as Error; }
    }, 1000 / HZ);
    return this.info();
  }

  configure(fx: FxLevel, hud: boolean) {
    this.pause();
    const cam = this.renderer.cam;
    const changeFx = this.renderer.fxLevel !== fx;
    const resize = cam.w !== innerWidth || cam.h !== innerHeight;
    if (resize) { this.renderer.resize(); this.ui.resize(); this.renderer.uiScale = this.ui.scale; }
    if (changeFx) this.renderer.setFx(fx);
    this.hud = hud;
    this.ui.photo = !hud;
    this.renderer.photo = !hud || this.timeline?.scene.preset === 'choose';
    // 雨・雪・火の粉のパーティクル数は解像度とエフェクト品質で変わるため、設定を変更したら再計算する。
    if ((resize || changeFx) && this.timeline) this.reframe(this.camera);
  }

  hideUi() {
    this.hud = false;
    this.ui.photo = this.renderer.photo = true;
    this.ui.mode = 'none';
    this.ui.closeModal();
  }

  /** GPU からの読み戻しと画像圧縮を個別に計測するため、計測時だけメモリ上の Canvas にコピーする。 */
  profile() {
    const t = performance.now();
    const { prepareMs, drawMs } = this.frame(this.current.state.tick, 'page');
    const start = performance.now();
    const source = this.renderer.canvas;
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0);
    ctx.getImageData(0, 0, 1, 1);
    const copied = performance.now();
    const png = copy.toDataURL('image/png').length;
    const compressed = performance.now();
    const jpeg = copy.toDataURL('image/jpeg', 0.92).length;
    return { prepareMs, drawMs, frameMs: start - t, readbackMs: copied - start, pngMs: compressed - copied,
      jpegMs: performance.now() - compressed, pngBase64: png, jpegBase64: jpeg };
  }

  /** WebGL の左下を原点に RGBA データを取得する。上下反転は動画エンコード時に一度だけ行う。 */
  pixels(tick: number, subject?: string) {
    if (this.hud) throw new Error('HUD を含む画面はページごと撮影してください');
    const frame = this.frame(tick, 'page', subject);
    const start = performance.now();
    const gl = this.renderer.post.gl;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('WebGL2 の画素を取得できません。撮影環境を再起動してください');
    return { ...frame, pixels, captureMs: performance.now() - start };
  }

  /** WebGL の描画バッファは次のタスクまで残るとは限らないため、描画と同じタスクで読み取る。 */
  frame(tick: number, format: 'png' | 'jpeg' | 'page', subjectId?: string) {
    const { advanceMs, steps } = this.seek(tick);
    const { game, state, scene } = this.current;
    const ui = this.ui, renderer = this.renderer;
    const t = game.clock.t;
    const displayTime = lightTime(game, state.stage.light);
    const info = measure(game, renderer.cam, renderer, tick / HZ);
    const subject = subjectId && scene.preset !== 'title'
      ? subjectView(game, renderer.cam, subjectId, renderer, tick / HZ) : undefined;
    if (scene.preset === 'title') {
      info.heroVisible = false;
      info.enemyOverlap = info.visibleEnemies = 0;
    }
    // タイトルが画面全体を覆うフレームでは背景の描画を省く。
    const result = scene.preset === 'title' && format === 'page'
      ? { ready: true, prepareMs: 0, drawMs: 0, chunksBaked: 0, modelsBaked: 0, canvas: renderer.canvas }
      : this.draw.frame(game, tick, displayTime);
    if (this.hud) {
      if (scene.preset === 'choose') {
        if (ui.mode === 'none') ui.successorList(game, () => {}, () => {}, null);
      } else {
        ui.camAngle = renderer.cam.angle;
        ui.update(game, 0, state.hud);
      }
    }
    this.ready = result.ready;
    const start = performance.now();
    const image = format === 'page' ? null : result.canvas.toDataURL('image/' + format, 0.92).split(',')[1];
    const encodeMs = performance.now() - start;
    return { image, steps, advanceMs, prepareMs: result.prepareMs, drawMs: result.drawMs, encodeMs,
      chunksBaked: result.chunksBaked, modelsBaked: result.modelsBaked,
      meta: { ...info, subject, tick, time: tick / HZ, frame: game.frame, day: game.clock.day, clock: t, displayTime, weather: game.weather,
        ready: this.ready, menu: ui.mode, hud: getComputedStyle(ui.root).visibility !== 'hidden',
        hudText: this.hud && scene.preset !== 'choose' ? ui.root.querySelector('.hud-top')?.textContent : undefined,
        lost: this.pose.lost, clamped: this.pose.clamped, loading: !!document.querySelector('#loading') } };
  }
}
