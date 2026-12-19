// 撮影時刻は 1/60 秒単位の整数 tick で管理する。ゲーム内時刻やヒットストップ・死亡演出で遅れる Game.frame と分ける。
import { advancePlay, playClock } from '../game/play-step';
import { HZ, STEP } from '../core/ticks';
import type { Game } from '../game/game';
import { advanceHud, type HudFrame } from '../ui/hud';
import type { CaptureEvent } from '../game/capture-event';
import { snapshot, restore, type Checkpoint } from './checkpoint';
import { afterTick, beforeTick, lapseTick, stage, type Scene, type StageState } from './stage';

export type Moment = CaptureEvent & { tick: number; time: number; frame: number; day: number; setup?: true };
interface Playback {
  tick: number;
  clock: ReturnType<typeof playClock>;
  stage: StageState;
  events: Moment[];
  hud: HudFrame;
}

export interface StillPoint { world: Checkpoint; state: Playback; scene: Scene }

export const MAX_TICK = 600 * HZ;

export function checkTick(tick: number): void {
  if (!Number.isInteger(tick) || tick < 0 || tick > MAX_TICK) {
    throw new Error(`撮影時刻は 0〜${MAX_TICK / HZ} 秒で指定してください。長い期間は lapse で進められます`);
  }
}

/** 撮影中のゲームからイベントを受け取る。シーン準備中のイベントには setup を付けて撮影区間の検証から除外する。 */
export class Timeline {
  readonly state: Playback;
  readonly scene: Scene;

  constructor(readonly game: Game, scene: Scene, saved?: Playback) {
    this.scene = structuredClone(scene);
    const events: Moment[] = saved?.events ?? [];
    game.onCapture = (event) => {
      if (events.length >= 50_000) throw new Error('イベントが 5 万件を超えました。探索区間を短くしてください');
      const tick = this.state?.tick ?? 0;
      const moment: Moment = { ...event, tick, time: tick / HZ, frame: game.frame, day: game.clock.day };
      if (!this.state) moment.setup = true;
      events.push(moment);
    };
    this.state = saved ?? { tick: 0, stage: stage(game, this.scene), clock: playClock(), events, hud: advanceHud(game, 0) };
    game.toasts.length = game.newLog.length = 0;
    game.sfx.length = game.music.length = 0;
  }

  save(): StillPoint {
    return { world: snapshot(this.game), scene: structuredClone(this.scene), state: structuredClone(this.state) };
  }

  static resume(point: StillPoint): Timeline {
    return new Timeline(restore(point.world), point.scene, structuredClone(point.state));
  }

  step(): void {
    const { game: g, state: s, scene } = this;
    s.tick++;
    if (scene.preset === 'title' || scene.preset === 'choose') return;
    if (scene.preset === 'lapse') lapseTick(g, s.stage, scene);
    else {
      const eventIndex = s.events.length;
      const input = beforeTick(g, s.stage, scene, s.tick);
      advancePlay(g, s.clock, STEP, input);
      afterTick(g, s.stage, s.events, eventIndex);
      g.lifeOverT = g.lifeOver ? g.lifeOverT + STEP : 0;
    }
    advanceHud(g, STEP, s.hud);
    g.toasts.length = g.newLog.length = 0;
    // 撮影ページでは AudioEngine を起動しないため、通常プレイと同じくフレーム末尾で音声キューをクリアする。
    g.sfx.length = g.music.length = 0;
  }

  /** リプレイの途中でも位置・行動・戦闘結果を比較できるように、カメラや描画専用の値を除外する。 */
  fingerprint() {
    const { game: g, state: s } = this;
    const k = g.body;
    return {
      tick: s.tick, frame: g.frame, day: g.clock.day, t: g.clock.t, rng: g.rng.state, noticeRng: g.noticeRng.state,
      hero: [g.heroRid, k.x, k.y, k.facing, k.action, k.actionT, k.combo, k.hp, k.stamina, k.dead],
      pinned: k.pinned,
      enemies: g.undead.map(u => {
        const state = [u.id, u.kind, u.x, u.y, u.heading, u.hp, u.targetKind, u.targetId, u.attackT, u.staggerT];
        // 穢れの主の専用攻撃は通常の攻撃タイマーを使わない。
        return u.form ? [...state, u.form, u.crouchT, u.leapT, u.pin, u.chainT, u.eat, u.feeding,
          u.slamT, u.slamX, u.slamY, u.landT, u.grabT, u.armT, u.spawnT] : state;
      }),
      residents: g.residents.map(r => [r.id, r.x, r.y, r.hp, r.alive, r.state, r.task?.kind, r.task?.targetId]),
      knights: g.npcs.map(n => [n.id, n.x, n.y, n.facing, n.hp, n.action, n.actionT]),
      hitStop: g.hitStop, effects: g.fx.map(f => [f.kind, f.x, f.y, f.z, f.t, f.life]),
      heroShots: g.heroShots.map(a => [a.uid, a.rid, a.x, a.y, a.t, a.dmg, a.stone]),
      shots: g.shots.map(a => [a.uid, a.rid, a.t, a.hit, a.dmg]),
      buildings: g.buildings.map(b => [
        b.id, b.type, b.x, b.y, b.hp, b.progress, b.broken, b.open, b.tier,
        b.upgrade?.to, b.upgrade?.progress, b.upgrade?.supplied, b.left?.wood, b.left?.stone,
      ]),
      clearWork: g.settlements.map(s => [s.id, s.clearWork]),
      corpses: g.corpses.map(c => [c.id, c.rid, c.sid, c.x, c.y, c.carrier, c.staged, c.work, c.riseDay]),
      events: s.events,
    };
  }
}
