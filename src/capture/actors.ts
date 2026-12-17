// 主人公の構え・連撃・弓は通常の入力を送る。成功の判定や相手の動きはゲーム本体に任せる。
import type { Game } from '../game/game';
import type { UndeadKind } from '../art/kinds';
import type { Resident, Settlement, Undead } from '../game/types';
import type { BodyInput } from '../game/body';
import { PARRIABLE } from '../game/arms';
import { BOW_DRAW } from '../game/beat';
import { WORLD_H, WORLD_W } from '../game/constants';
import { STEP } from '../game/play-step';
import * as R from '../game/residents';
import * as U from '../game/undead';
import * as Watch from '../game/watch';
import type { Action, ResidentSpec, Scene, Wave } from './scene';
import type { StageState } from './stage';

export const DEG = Math.PI / 180;

export function standing(g: Game, x: number, y: number) {
  if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
    const p = R.standPoint(g, x, y);
    if (R.canStand(g, p.x, p.y)) return p;
  }
  throw new Error(`(${Math.round(x)}, ${Math.round(y)}) の近くに立てる場所がありません。位置や間隔を変えてください。`);
}

export function moveResident(g: Game, r: Resident, x: number, y: number) {
  if (r.id === g.heroRid || r.job === 'knight' || !r.alive || r.down || r.trip || r.task?.kind === 'haul' || r.hidden) {
    throw new Error(`resident:${r.id} は移動できません。主人公・騎士・倒れた人・旅や運搬の途中の人以外を選んでください。`);
  }
  Watch.dropResident(g, r);
  R.leave(g, r);
  Object.assign(r, standing(g, x, y));
  r.task = null;
  r.path = [];
  r.pathFor = '';
  r.moving = false;
  r.state = 'idle';
  r.thinkT = 0;
}

export function placeResidents(g: Game, s: Settlement, requests: ResidentSpec[]) {
  if (!g.detailed.has(s.id)) throw new Error(`集落 ${s.id} に住民を置くには、主人公も集落の近くに配置してください。`);
  for (const o of requests) {
    const n = o.count ?? 1;
    for (let i = 0; i < n; i++) {
      const x = (o.x ?? g.body.x) + (o.dx ?? 0) + (i - (n - 1) / 2) * 12;
      const y = (o.y ?? g.body.y) + (o.dy ?? 0);
      const r = o.job ? g.makeResident(s.id, i % 2 ? 'm' : 'f', 25 + i % 14, o.job, 'founder', x, y) : g.resident(o.id!);
      if (!r || r.sid !== s.id) throw new Error(`集落 ${s.id} に resident:${o.id} がいません。`);
      moveResident(g, r, x, y);
      if (o.facing != null) r.heading = o.facing * DEG;
      if (o.walkTo) R.setTask(g, r, 'wander', ...o.walkTo);
      if (o.work === 'pray') R.setTask(g, r, 'pray', r.x, r.y);
      if (o.work === 'farm' || o.work === 'build') {
        const b = g.building(o.targetId!);
        if (!b || b.sid !== s.id || (o.work === 'farm' ? b.type !== 'farm' || b.progress < 1 : b.progress >= 1 && b.hp >= b.maxHp)) {
          throw new Error(`${o.work} の対象には集落 ${s.id} の${o.work === 'farm' ? '完成した畑' : '未完成か壊れた建物'}を指定してください。`);
        }
        R.setTask(g, r, o.work, b.doorX, b.doorY, b.id);
      }
    }
  }
  R.assignHomes(g, s);
}

export interface Spawn {
  tick: number;
  kind: UndeadKind;
  x: number;
  y: number;
  target?: string;
  heading: number;
  attackDelay?: number;
  rise?: boolean;
}

function spawn(g: Game, state: StageState, o: Spawn) {
  const s = g.settlement(state.sid)!;
  const p = standing(g, o.x, o.y);
  const u = o.kind === 'cart' ? U.spawnCart(g, s, p) : o.kind === 'bell' ? U.spawnBell(g, s, p)
    : g.spawnUndead(o.kind, p.x, p.y, -1);
  u.sid = s.id;
  u.heading = o.heading;
  if (o.attackDelay != null) u.cooldown = o.attackDelay;
  if (o.target === 'hero') u.targetKind = 'body';
  else if (o.target && o.target !== 'auto') {
    const resident = o.target.startsWith('resident:');
    const id = o.target === 'gate' ? state.gateId : Number(o.target.split(':')[1]);
    if (id == null || !(resident ? g.resident(id)?.alive : g.building(id))) throw new Error(`攻撃対象 ${o.target} が見つかりません。`);
    u.targetKind = resident ? 'resident' : 'building';
    u.targetId = id;
  }
  if (o.rise) U.riseFromGround(g, u, 1.5);
}

/** 一波の起点と向きは、命令を受けた時に固定する。撮り直す時に同じ列へ続きが来る。 */
export function wave(g: Game, state: StageState, o: Wave, tick: number, delay = 0) {
  const kinds: UndeadKind[] = o.kinds ?? ['zombie'];
  const n = o.count ?? kinds.length, cols = o.columns ?? 1;
  const a = o.angle == null ? g.body.facing : o.angle * DEG;
  const ax = Math.cos(a), ay = Math.sin(a);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const along = (o.distance ?? (o.x == null ? 40 : 0)) + row * (o.step ?? 14);
    const side = (i % cols - (Math.min(cols, n - row * cols) - 1) / 2) * (o.spread ?? 14);
    const pending = {
      tick: tick + Math.round((delay + (o.interval ?? 0) * i) / STEP), kind: kinds[i % kinds.length],
      x: (o.x ?? g.body.x) + ax * along - ay * side,
      y: (o.y ?? g.body.y) + ay * along + ax * side,
      heading: o.facing == null ? a + Math.PI : o.facing * DEG, target: o.target, rise: o.rise, attackDelay: o.attackDelay,
    };
    if (pending.tick <= tick) spawn(g, state, pending);
    else state.pending.push(pending);
  }
  state.pending.sort((a, b) => a.tick - b.tick);
}

export function due(g: Game, state: StageState, tick: number) {
  while (state.pending[0]?.tick <= tick) spawn(g, state, state.pending.shift()!);
}

function controlled(g: Game, state: StageState, scene: Scene): BodyInput {
  const k = g.body;
  const idle = { mx: 0, my: 0, aimX: k.x + Math.cos(k.facing) * 10, aimY: k.y + Math.sin(k.facing) * 10, attack: false, dodge: false, swap: false, block: false };
  if (state.mode === 'idle') return idle;
  if (state.mode === 'walk') {
    const [mx, my] = state.move;
    return { ...idle, mx, my, aimX: k.x + mx * 40, aimY: k.y + my * 40 };
  }
  const e = state.mode === 'archer' ? Watch.heroAloft(g) : null;
  let best: Undead | null = null, distance = e?.perch.reach ?? 220;
  for (const u of g.undead) {
    if (u.hp <= 0 || u.deadT > 0 || u.burnT > 0) continue;
    const d = Math.hypot(u.x - k.x, u.y - k.y);
    if (k.offhand === 'shield' && (state.mode === 'fight' || state.mode === 'counter') &&
      u.winding && u.targetKind === 'body' && PARRIABLE.has(u.kind) && d < 45) {
      const left = U.USTATS[u.kind].wind - u.attackT;
      if (left > 0 && left <= (scene.hero?.parryLead ?? 0.1)) {
        state.rest = 0;
        return { ...idle, aimX: u.x, aimY: u.y, block: true };
      }
    }
    if (d < distance && (!e || d > 30)) { best = u; distance = d; }
  }
  if (!best) return { ...idle, block: state.mode === 'guard' };
  const aim = { ...idle, aimX: best.x, aimY: best.y };
  if (state.mode === 'archer') {
    if (!e || e.h < 1) return idle;
    return { ...aim, attack: e.draw <= 0 && e.loose === 0, draw: e.draw < BOW_DRAW };
  }
  if (state.mode === 'guard') return { ...aim, block: true };
  if (state.mode === 'counter') return aim; // 弾きが成立した後に fight へ移る。
  if (k.action === 'attack' && (k.combo ?? 0) >= 2) state.tired = true;
  if (k.action !== 'attack' && state.tired) { state.tired = false; state.rest = scene.hero?.rest ?? 0.45; }
  const mx = (best.x - k.x) / (distance || 1), my = (best.y - k.y) / (distance || 1);
  if (state.rest > 0) {
    if (g.hitStop <= 0) state.rest -= STEP;
    return distance < 16 ? { ...aim, mx: -mx * 0.4, my: -my * 0.4 } : aim;
  }
  if (distance > 26) return { ...aim, mx, my };
  return { ...aim, attack: k.action !== 'attack' || ((k.combo ?? 0) < 2 && k.actionT > 0.05) };
}

export function controls(g: Game, state: StageState, scene: Scene, action?: Action): BodyInput {
  const input = controlled(g, state, scene);
  if (action) {
    if (action.aim) [input.aimX, input.aimY] = action.aim;
    for (const key of ['attack', 'block', 'dodge', 'swap', 'draw'] as const) {
      if (action[key] != null) input[key] = action[key];
    }
  }
  return input;
}
