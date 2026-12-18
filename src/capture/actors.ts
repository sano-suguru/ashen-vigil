// 主人公の構え・連撃・弓には通常プレイと同じ入力を使い、成否の判定と敵の行動はゲーム本体に任せる。
import type { Game } from '../game/game';
import type { UndeadKind } from '../art/kinds';
import type { Building, Resident, Settlement, Undead } from '../game/types';
import { heroDies, type BodyInput } from '../game/body';
import { PARRIABLE } from '../game/arms';
import { isGate, isRemnant } from '../game/buildings';
import { ringLv, wallLv } from '../game/ring';
import { seasonOf } from '../game/time';
import { BOW_DRAW } from '../game/beat';
import { WORLD_H, WORLD_W } from '../game/constants';
import { STEP, ticks } from '../core/ticks';
import * as Holy from '../game/holy';
import * as R from '../game/residents';
import * as U from '../game/undead';
import * as Watch from '../game/watch';
import type { Action, ResidentSpec, Scene, Wave } from './scene';
import { MissingSubject, sceneBuilding } from './survey';
import type { StageState } from './stage';

export const DEG = Math.PI / 180;

/** 町の壁の残りは、石が取れる残骸であると同時に、崩れるまでは破壊も修理もできる防壁（§55）。 */
export function checkRemnant(b: Building) {
  if (!isRemnant(b.type)) return;
  if (b.type !== 'wallstub') throw new Error(`残骸 ${b.id} は修理・攻撃できません。ほかの建物を指定してください。`);
  if (b.broken) throw new Error(`町の壁 ${b.id} は崩れています。立っている壁を指定してください。`);
}

export function forceDeath(g: Game) {
  g.body.hp = 0;
  heroDies(g, '夜襲で屍者に倒された');
}

export function standing(g: Game, x: number, y: number) {
  if (x >= 0 && x < WORLD_W && y >= 0 && y < WORLD_H) {
    const p = R.standPoint(g, x, y);
    if (R.canStand(g, p.x, p.y)) return p;
  }
  throw new Error(`(${Math.round(x)}, ${Math.round(y)}) の近くに立てる場所がありません。位置や間隔を変えてください。`);
}

function stopTask(g: Game, r: Resident) {
  r.task = null;
  r.path = [];
  r.pathFor = '';
  g.pathWaits.delete(r.id);
  r.moving = false;
  r.state = r.inside == null ? 'idle' : 'inside';
}

/** 育成中の畑仕事を冬へ持ち越さない。収穫後の運搬（Residents.runTask の phase 2）は続ける。 */
export function stopFarmWork(g: Game) {
  for (const s of g.settlements) {
    for (const r of g.rOf(s)) if (r.task?.kind === 'farm' && r.task.phase < 2) stopTask(g, r);
  }
}

/** 既存の住民を主人公にする場合だけ使う。役目で生活圏が決まる聖都や旅の途中の人は除く。 */
export function canCast(g: Game, r: Resident): boolean {
  const s = g.settlement(r.sid);
  return !!s && !s.fallen && !s.holy && r.id !== g.heroRid && r.job !== 'knight' && r.age >= 15
    && r.alive && r.hp > 0 && !r.hidden && !r.down && r.beast == null && !r.trip && !r.carrying && r.task?.kind !== 'haul';
}

export function moveResident(g: Game, r: Resident, x: number, y: number) {
  if (r.beast != null) throw new Error(`resident:${r.id} は人狼です。別の住民を選ぶか clearEnemies で人に戻してください。`);
  if (r.id === g.heroRid || r.job === 'knight' || !r.alive || r.down || r.trip || r.task?.kind === 'haul' || r.hidden) {
    throw new Error(`resident:${r.id} は移動できません。主人公・騎士・倒れた人・旅や運搬の途中の人以外を選んでください。`);
  }
  Watch.dropResident(g, r);
  R.leave(g, r);
  Object.assign(r, standing(g, x, y));
  stopTask(g, r);
  r.thinkT = 0;
}

export function placeResidents(g: Game, s: Settlement, requests: ResidentSpec[]) {
  if (!g.detailed.has(s.id)) throw new Error(`集落 ${s.id} に住民を置くには、主人公も集落の近くに配置してください。`);
  if (s.holy && requests.some(o => o.job)) {
    throw new Error('聖都の住民には区画と役目が必要なため、job で追加できません。近くの区画に住む人を id で指定してください。');
  }
  for (const o of requests) {
    const n = o.count ?? 1;
    for (let i = 0; i < n; i++) {
      const x = (o.x ?? g.body.x) + (o.dx ?? 0) + (i - (n - 1) / 2) * 12;
      const y = (o.y ?? g.body.y) + (o.dy ?? 0);
      const r = o.job ? g.makeResident(s.id, i % 2 ? 'm' : 'f', 25 + i % 14, o.job, 'founder', x, y) : g.resident(o.id!);
      if (!r || r.sid !== s.id) throw new MissingSubject(`集落 ${s.id} に resident:${o.id} がいません。`);
      // 聖都の住民を個別にシミュレートするかは、移動後も自宅のある区画で決まる。
      if (r.role != null && !Holy.live(g, r)) {
        throw new Error(`resident:${r.id} の住む区画は今は動いていません。主人公をその区画に近づけるか、近くに住む人を選んでください。`);
      }
      if (r.carrying) throw new Error(`resident:${r.id} は荷物を運搬中です。別の住民を選んでください。`);
      moveResident(g, r, x, y);
      if (o.facing != null) r.heading = o.facing * DEG;
      if (o.walkTo) R.setTask(g, r, 'wander', ...o.walkTo);
      if (o.work === 'pray') R.setTask(g, r, 'pray', r.x, r.y);
      if (o.work === 'farm' || o.work === 'build') {
        const b = sceneBuilding(g, o.targetId!);
        if (o.work === 'farm') {
          if (seasonOf(g.cal, g.clock.day) === 3) throw new Error('冬は畑仕事を指示できません。season を変えてください。');
          if (!b || b.sid !== s.id || b.type !== 'farm' || b.progress < 1 || b.broken) {
            throw new Error(`farm の対象には集落 ${s.id} の完成した壊れていない畑を指定してください。`);
          }
          R.setTask(g, r, o.work, b.x + g.rng.range(-8, 8), b.y, b.id);
        } else {
          if (!b || b.sid !== s.id || (b.progress >= 1 && b.hp >= b.maxHp)) {
            throw new Error(`build の対象には集落 ${s.id} の未完成か壊れた建物を指定してください。`);
          }
          checkRemnant(b);
          const p = R.workSpot(g, b);
          R.setTask(g, r, o.work, p.x, p.y, b.id);
        }
      }
    }
  }
  R.assignHomes(g, s);
}

// 柵の拡張や石門の完成で建物 ID が変わるため、建て替え中は完成済みの門を優先する。
export function currentGate(g: Game, s: Settlement, index: number) {
  const gate = s.gates[index];
  if (!gate) return;
  const at = g.bOf(s).filter(b => b.ring === gate.ring && isGate(b.type) && wallLv(b, s) === ringLv(s));
  return at.find(b => b.progress >= 1) ?? at[0];
}

export interface Spawn {
  tick: number;
  kind: UndeadKind;
  x: number;
  y: number;
  target?: string;
  heading?: number;
  wave?: number;
  packSize?: number;
  attackDelay?: number;
  rise?: boolean;
}

function spawn(g: Game, state: StageState, o: Spawn) {
  const s = g.settlement(state.sid)!;
  const p = standing(g, o.x, o.y);
  const first = g.undead.length;
  const group = o.kind === 'dog' ? U.spawnPack(g, s, { ...p, r: 20 }, o.packSize ?? 1)
    : [o.kind === 'cart' ? U.spawnCart(g, s, p, o.heading) : o.kind === 'bell' ? U.spawnBellAt(g, s, p.x, p.y, -1)
      : g.spawnUndead(o.kind, p.x, p.y, -1)];
  for (const u of group) {
    u.sid = s.id;
    if (o.rise) U.riseFromGround(g, u, 1.5);
    if (o.heading != null) u.heading = o.heading;
    if (o.attackDelay != null) u.cooldown = o.attackDelay;
    if (o.target === 'hero') u.targetKind = 'body';
    else if (o.target && o.target !== 'auto') {
      const resident = o.target.startsWith('resident:');
      const building = resident ? undefined : o.target === 'gate' ? currentGate(g, s, state.gate) : sceneBuilding(g, o.target);
      const id = resident ? Number(o.target.split(':')[1]) : building?.id;
      if (building) checkRemnant(building);
      if (id == null || (resident && !g.resident(id)?.alive)) throw new MissingSubject(`攻撃対象 ${o.target} が見つかりません。`);
      u.targetKind = resident ? 'resident' : 'building';
      u.targetId = id;
    }
  }
  // 本来の夜襲と同じく荷車の引き手も数え、その場に留まる弔い鐘と護衛は数えない。
  if (o.wave != null && o.kind !== 'bell') for (let i = first; i < g.undead.length; i++) g.undead[i].wave = o.wave;
  g.flowDirty = true;
  g.flowTimer = 0;
}

/** 後続の敵を同じ隊列に配置するため、出現コマンドの実行時に起点と向きを固定する。 */
export function wave(g: Game, state: StageState, o: Wave, tick: number, delay = 0) {
  const kinds: UndeadKind[] = o.kinds ?? ['zombie'];
  const n = o.count ?? kinds.length, cols = o.columns ?? 1;
  const a = o.angle == null ? g.body.facing : o.angle * DEG;
  const ax = Math.cos(a), ay = Math.sin(a);
  const at = (i: number) => tick + ticks(delay + (o.interval ?? 0) * i);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const shift = o.offsets?.[i % o.offsets.length];
    const along = (o.distance ?? (o.x == null ? 40 : 0)) + row * (o.step ?? 14) + (shift?.[0] ?? 0);
    const side = (i % cols - (Math.min(cols, n - row * cols) - 1) / 2) * (o.spread ?? 14) + (shift?.[1] ?? 0);
    const pending: Spawn = {
      tick: at(i), kind: kinds[i % kinds.length], wave: o.wave,
      x: (o.x ?? g.body.x) + ax * along - ay * side,
      y: (o.y ?? g.body.y) + ay * along + ax * side,
      heading: o.facing != null ? o.facing * DEG : o.rise ? undefined : a + Math.PI,
      target: o.target, rise: o.rise, attackDelay: o.attackDelay,
    };
    if (pending.kind === 'dog') {
      // 同じ tick に連続する屍犬は、先頭の座標を中心にゲーム本体の群れとして生成する。
      let size = 1;
      while (size < 4 && i + size < n && kinds[(i + size) % kinds.length] === 'dog' && at(i + size) === pending.tick) size++;
      pending.packSize = size;
      i += size - 1;
    }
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
  if (state.mode === 'counter') return aim; // パリィ成功時に afterTick で fight に切り替える。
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
