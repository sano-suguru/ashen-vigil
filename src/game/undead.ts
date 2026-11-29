// アンデッド。設計書 §7。夜ごとに墓所と廃村から湧き、近くの集落を襲う。
// 騎士の近くの集落（住民一人ずつ動かしている集落）にだけ実際に湧く。遠くの集落の襲撃は数字で決める（life.ts）。
import type { Game } from './game';
import type { Undead, Building, Resident, Settlement, RaidSize, NpcKnight } from './types';
import type { UndeadKind } from '../art/pixels';
import { dist, segDist, angleDiff } from '../core/math';
import { N_FREE, N_WALL, N_GATE } from '../world/world';
import { cellCenter } from '../world/nav';
import { isStanding, isWall, BUILD_DEFS } from './buildings';
import { damageBuilding, standingOccupied } from './village';
import { hurtKnight } from './knight';
import { hurtResident, evacuate } from './residents';
import { nightLen, dayLen } from './time';
import { lightAt } from './light';
import { leashRadius, summonMinions, onLordDown, trampleOutsideFarms } from './expedition';
import { FlowField } from '../world/nav';
import { WORLD_W, WORLD_H, RAID_RANGE, RING_R } from './constants';
import { hurtNpc } from './npc';
import { resolveRaid } from './life';
import { blessed } from './character';
import { originCleansed } from './lore';
import { B_SWAMP, B_FOREST, B_BATTLE } from '../world/terrain';

interface UStat {
  name: string;
  hp: number;
  guard: number;
  speed: number;
  dmg: number;
  bdmg: number;
  wind: number;
  cd: number;
  range: number;
  cost: number;
}

export const USTATS: Record<UndeadKind, UStat> = {
  zombie: { name: '屍者', hp: 64, guard: 0, speed: 15, dmg: 12, bdmg: 3, wind: 0.75, cd: 1.1, range: 18, cost: 1 },
  skeleton: { name: '骸骨兵', hp: 70, guard: 64, speed: 21, dmg: 16, bdmg: 4, wind: 0.55, cd: 1.2, range: 20, cost: 2 },
  wraith: { name: '死霊', hp: 46, guard: 0, speed: 27, dmg: 9, bdmg: 0, wind: 0.45, cd: 1.3, range: 16, cost: 2 },
  altarlord: { name: '祭壇の主', hp: 420, guard: 0, speed: 18, dmg: 30, bdmg: 14, wind: 1.0, cd: 1.6, range: 30, cost: 8 },
};

/** アンデッドが通れるか。 */
function passable(g: Game, u: Undead, x: number, y: number): boolean {
  if (x < 8 || y < 8 || x > WORLD_W - 8 || y > WORLD_H - 8) return false;
  if (u.kind === 'wraith') return true;
  return g.world.nav[g.world.cellOf(x, y)] === N_FREE;
}

function moveUndead(g: Game, u: Undead, dx: number, dy: number): boolean {
  let moved = false;
  if (dx !== 0 && passable(g, u, u.x + dx, u.y)) { u.x += dx; moved = true; }
  if (dy !== 0 && passable(g, u, u.x, u.y + dy)) { u.y += dy; moved = true; }
  return moved;
}

/** 道を塞いでいる壁（なければ null）。 */
function blockingWall(g: Game, x: number, y: number): Building | null {
  const k = g.world.cellOf(x, y);
  const v = g.world.nav[k];
  if (v !== N_WALL && v !== N_GATE) return null;
  return g.building(g.world.navOwner[k]) ?? null;
}

/** 流れ場の窓の半径（襲いに来る場所の遠さより少し広く）。 */
const FLOW_HALF = RAID_RANGE + 60;

/** 襲撃を受けている、住民一人ずつ動かしている集落の流れ場を計算し直す。 */
export function computeFlows(g: Game): void {
  for (const id of [...g.flows.keys()]) if (!g.detailed.has(id)) g.flows.delete(id);
  for (const s of g.settlements) {
    if (s.fallen || !g.detailed.has(s.id)) continue;
    if (!g.night && !g.undead.some((u) => u.sid === s.id && u.deadT <= 0)) { g.flows.delete(s.id); continue; }
    computeFlow(g, s);
  }
}

export function computeFlow(g: Game, s: Settlement): void {
  const targets = standingOccupied(g, s).map((b) => ({ x: b.doorX, y: b.doorY }));
  if (!targets.length) targets.push({ x: s.x, y: s.y });
  let f = g.flows.get(s.id);
  if (!f) g.flows.set(s.id, (f = new FlowField()));
  f.compute(g.world, s.x, s.y, FLOW_HALF, targets, (owner) => {
    const b = g.building(owner);
    return b ? 4 + b.hp / 12 : 10;
  });
}

// ---- 夜の始まりと終わり ----

let killedAtDusk = 0;
let deathsAtDusk = 0;

/** 集落の近くの、浄化していない場所。 */
export function raidSites(g: Game, s: Settlement) {
  return g.world.sites.filter((o) => !o.purified && dist(o.x, o.y, s.x, s.y) < RAID_RANGE && dist(o.x, o.y, s.x, s.y) > RING_R);
}

/** 集落が生き延びた日数（襲撃の強さの元）。 */
export function ageOf(g: Game, s: Settlement): number {
  return g.clock.day - s.foundedDay + 1;
}

const SIZE_MUL: Record<RaidSize, number> = { quiet: 0.5, normal: 1, large: 1.8 };

/**
 * 今夜の襲撃の強さ（アンデッドの数の目安。屍者 1・骸骨兵と死霊 2）。設計書 §7・§14。
 * 生き延びた日数と近くの浄化していない場所の数で増え、夜ごとに静かな夜・大きな群れのばらつきがある。
 */
export function rollRaid(g: Game, s: Settlement): { budget: number; size: RaidSize } {
  const near = raidSites(g, s).length;
  if (near === 0) return { budget: 0, size: 'quiet' };
  const age = ageOf(g, s);
  // はじめの 10 日は第2段階と同じ伸び方。その後はゆっくり強くなる。
  const base = 2 + (age <= 10 ? age * 1.1 : 11 + (age - 10) * 0.25) + near * 0.5;
  const pop = g.rOf(s).length;
  const popF = Math.max(0.75, Math.min(1.3, 0.55 + pop * 0.075));
  const pLarge = age <= 2 ? 0 : Math.min(0.3, 0.03 + 0.025 * near + 0.006 * pop);
  const pQuiet = age <= 2 ? 0 : 0.22;
  // 世界の性格・疫病の出どころ・鐘の恵み（設計書 §17）。
  const mods = g.world.mods;
  let mul = mods.raidMul * (originCleansed(g) ? 0.85 : 1);
  let large = pLarge * mods.largeMul * (blessed(g, s, 'bell') ? 0.5 : 1);
  if (s.biome === B_SWAMP) mul *= 1.08;
  large = Math.min(0.4, large);
  const r = g.rng.next();
  const size: RaidSize = r < large ? 'large' : r < large + pQuiet ? 'quiet' : 'normal';
  return { budget: Math.floor(base * popF * SIZE_MUL[size] * mul), size };
}

const OMEN: Record<RaidSize, string[]> = {
  quiet: ['見張りが言う。「今夜の風は凪いでいる。静かな夜になりそうだ」', '墓所の方角が、妙に静まり返っている。'],
  normal: [],
  large: ['見張りが叫ぶ。「墓所が騒がしい！　今夜は群れで来るぞ！」', '遠くで鴉が一斉に飛び立った。死者の群れが動く気配がする。'],
};

export function beginNight(g: Game): void {
  killedAtDusk = g.stats.killed;
  deathsAtDusk = g.stats.deaths;
  for (const s of g.settlements) {
    if (s.fallen) { s.raid = null; continue; }
    const { budget, size } = rollRaid(g, s);
    s.raid = { budget, spawned: 0, size };
    // 夕方に見張りが兆しを知らせる（騎士の近くの集落だけ）。
    // 鐘の恵みがあれば見張りがいなくても鐘が知らせ、深い森の集落では見張りが掴みそこねることがある（設計書 §17）。
    const bell = blessed(g, s, 'bell');
    const blind = s.biome === B_FOREST && !bell && g.rng.chance(0.5);
    if (budget > 0 && (g.detailed.has(s.id) || s.id === g.boundSid) && size === 'large' && blind && s.id === g.boundSid) {
      g.addLog('森が静まり返っている。見張りにも、何が来るのか見えない。', 'info');
    } else if (budget > 0 && bell && (g.detailed.has(s.id) || s.id === g.boundSid) && size !== 'normal') {
      g.report(s, `${s.id === g.boundSid ? '' : s.name + 'で、'}引き上げた鐘が、ひとりでに低く鳴った。${size === 'large' ? '今夜は群れで来る。' : '今夜は静かだろう。'}`, size === 'large' ? 'bad' : 'info');
    } else if (budget > 0 && (g.detailed.has(s.id) || s.id === g.boundSid) && OMEN[size].length && g.rOf(s).some((r) => r.job === 'watchman')) {
      g.report(s, `${s.id === g.boundSid ? '' : s.name + 'で、'}${g.rng.pick(OMEN[size])}`, size === 'large' ? 'bad' : 'info');
    } else if (budget > 0 && s.id === g.boundSid && size === 'large') g.addLog('墓所の方角から、腐臭を乗せた風が吹いてくる。', 'bad');
  }
  const home = g.home;
  const age = ageOf(g, home);
  if (age === 4) g.addLog('墓所の土が蠢いている。今夜は骸骨兵も来るだろう。', 'bad');
  if (age === 6) g.addLog('冷たい風が吹く。死霊が彷徨い出る夜だ。', 'bad');
  g.flowDirty = true;
}

export function endNight(g: Game): string {
  // 夜明けに崩れる。場所の番人（祭壇の主とその配下を含む）は昼も残る。
  for (const u of g.undead) if (u.deadT <= 0 && u.burnT <= 0 && u.leash == null) u.burnT = 0.01;
  const killed = g.stats.killed - killedAtDusk;
  const deaths = g.stats.deaths - deathsAtDusk;
  // 騎士の遠くの集落は、今夜の襲撃を数字で決める。
  for (const s of g.settlements) {
    const raid = s.raid;
    s.raid = null;
    if (!raid || s.fallen) continue;
    const left = raid.budget - raid.spawned;
    if (left > 0) resolveRaid(g, s, left, raid.size);
    if (s.fallen) continue;
    s.raidsSurvived++;
    trampleOutsideFarms(g, s, raid.budget);
  }
  let t = `昨夜は${killed}体を討った。`;
  if (deaths > 0) t += `${deaths}人が死んだ。`;
  return t;
}

function spawnPlan(g: Game, s: Settlement, site?: { biome?: number }): UndeadKind {
  const age = ageOf(g, s);
  const mods = g.world.mods;
  const r = g.rng.next();
  // 沼から来る群れには死霊が、古戦場から来る群れには骸骨兵が多い。灯りの恵みがあれば死霊は入りにくい（設計書 §17）。
  let pW = 0.2 * mods.wraithMul * (site?.biome === B_SWAMP ? 1.8 : 1);
  if (blessed(g, s, 'lamp')) pW *= 0.15;
  const pS = 0.25 * mods.skeletonMul * (site?.biome === B_BATTLE ? 2 : 1);
  if (age >= 6 - mods.earlyWraith && r < Math.min(0.6, pW)) return 'wraith';
  if (age >= 4 - mods.earlySkeleton && r < Math.min(0.85, Math.min(0.6, pW) + pS)) return 'skeleton';
  return 'zombie';
}

export function spawn(g: Game, kind: UndeadKind, x: number, y: number, siteId: number): Undead {
  const st = USTATS[kind];
  const u: Undead = {
    id: g.id(), kind, x, y, dir: 0, hp: st.hp, maxHp: st.hp, guard: st.guard, maxGuard: st.guard,
    staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1,
    anim: g.rng.range(0, 4), moving: false, hurtT: 0, siteId, sid: -1, burnT: 0, deadT: 0, stuckT: 0,
  };
  g.undead.push(u);
  return u;
}

function updateSpawning(g: Game, dt: number): void {
  if (!g.night) return;
  const nl = nightLen(g.clock.day);
  const sinceDusk = g.clock.t - dayLen(g.clock.day);
  // 夜の前半に、3 つの波に分けて出す。
  const waveTimes = [8, nl * 0.28, nl * 0.5];
  const waveShare = [0.4, 0.35, 0.25];
  let allowed = 0;
  waveTimes.forEach((t, i) => { if (sinceDusk >= t) allowed += waveShare[i]; });
  for (const st of g.settlements) {
    const raid = st.raid;
    if (!raid || st.fallen || !g.detailed.has(st.id) || raid.spawned >= raid.budget) continue;
    const target = Math.round(raid.budget * Math.min(1, allowed + 1e-6));
    if (raid.spawned >= target) continue;
    if (!g.rng.chance(dt * 4)) continue;
    const sites = raidSites(g, st);
    if (!sites.length) continue;
    const s = g.rng.pick(sites);
    let kind = spawnPlan(g, st, s);
    if (USTATS[kind].cost > raid.budget - raid.spawned) kind = 'zombie';
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(0, s.r * 0.6);
    let x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (kind !== 'wraith' && g.world.nav[g.world.cellOf(x, y)] !== N_FREE) { x = s.x; y = s.y; }
    const u = spawn(g, kind, x, y, s.id);
    u.sid = st.id;
    raid.spawned += USTATS[kind].cost;
  }
}

/** 集落が遠ざかって数字に畳まれた：その集落を襲いに行くアンデッドは、数字の襲撃に戻す。 */
export function foldRaid(g: Game, s: Settlement): void {
  if (!s.raid) return;
  let back = 0;
  for (const u of g.undead) {
    if (u.sid !== s.id || u.leash != null || u.deadT > 0 || u.burnT > 0) continue;
    back += USTATS[u.kind].cost;
    u.deadT = 2.5;
  }
  s.raid.spawned = Math.max(0, s.raid.spawned - back);
  g.undead = g.undead.filter((u) => !(u.sid === s.id && u.leash == null && u.deadT >= 2.5));
}

// ---- 毎 tick ----

export function update(g: Game, dt: number): void {
  updateSpawning(g, dt);
  const k = g.knight;
  for (const u of g.undead) {
    if (u.deadT > 0) {
      u.deadT += dt;
      continue;
    }
    u.hurtT = Math.max(0, u.hurtT - dt);
    u.cooldown = Math.max(0, u.cooldown - dt);
    if (u.burnT > 0) {
      u.burnT += dt;
      if (g.rng.chance(dt * 6)) g.addFx({ kind: 'burn', x: u.x + g.rng.range(-5, 5), y: u.y, z: g.rng.range(0, 16), life: 0.8 });
      if (u.burnT > 1.6 + (u.id % 7) * 0.3) kill(g, u, false);
      continue;
    }
    if (u.staggerT > 0) {
      u.staggerT -= dt;
      if (u.staggerT <= 0) u.guard = u.maxGuard * 0.5;
      continue;
    }
    if ((u.kind === 'skeleton' || u.boss) && u.maxGuard > 0 && u.guard < u.maxGuard) u.guard = Math.min(u.maxGuard, u.guard + dt * 6);

    // 沼では屍者も足を取られる（死霊は浮いているので遅くならない）。
    let speed = USTATS[u.kind].speed * (u.spd ?? 1) * (u.kind === 'wraith' ? 1 : g.world.walkMul(u.x, u.y));
    // 死霊は灯りの近くで弱る。
    if (u.kind === 'wraith') {
      const light = lightAt(g, u.x, u.y);
      if (light > 0.15) {
        speed *= 1 - 0.55 * light;
        u.hp -= 7 * light * dt;
        if (g.rng.chance(dt * 3 * light)) g.addFx({ kind: 'burn', x: u.x, y: u.y, z: 14, life: 0.6 });
        if (u.hp <= 0) { kill(g, u, true); continue; }
      }
    }

    // 攻撃の予備動作。
    if (u.winding) {
      u.attackT += dt;
      if (u.attackT >= USTATS[u.kind].wind) resolveAttack(g, u);
      continue;
    }

    // 標的を選ぶ。
    u.anim += dt;
    if (Math.floor(u.anim * 2) !== Math.floor((u.anim - dt) * 2)) chooseTarget(g, u);
    if (u.leash != null) {
      // 祭壇の主：体力が半分を切ったら配下を呼ぶ。
      if (u.kind === 'altarlord' && !u.summoned && u.hp < u.maxHp * 0.5) { u.summoned = true; summonMinions(g, u); }
      if (guardBehaviour(g, u, dt, speed)) continue;
    }

    let tx: number | null = null, ty: number | null = null, inRange = false;
    if (u.targetKind === 'knight' && !k.dead) {
      tx = k.x; ty = k.y;
      inRange = dist(u.x, u.y, k.x, k.y) < USTATS[u.kind].range;
    } else if (u.targetKind === 'npc') {
      const n = g.npc(u.targetId);
      if (n && !n.dead && !n.gone) {
        tx = n.x; ty = n.y;
        inRange = dist(u.x, u.y, n.x, n.y) < USTATS[u.kind].range;
      } else u.targetKind = 'none';
    } else if (u.targetKind === 'resident') {
      const r = g.resident(u.targetId);
      if (r && r.alive) {
        if (r.inside != null) {
          const b = g.building(r.inside);
          if (b) { tx = b.doorX; ty = b.doorY; inRange = dist(u.x, u.y, b.doorX, b.doorY) < 16; }
        } else {
          tx = r.x; ty = r.y;
          inRange = dist(u.x, u.y, r.x, r.y) < USTATS[u.kind].range;
        }
      } else u.targetKind = 'none';
    } else if (u.targetKind === 'building') {
      const b = g.building(u.targetId);
      if (b && isStanding(b)) {
        const d = buildingDist(u.x, u.y, b);
        inRange = d < 12;
        if (!inRange) {
          tx = isWall(b.type) ? b.x : b.doorX;
          ty = isWall(b.type) ? b.y : b.doorY;
        }
      } else u.targetKind = 'none';
    }

    if (inRange && u.cooldown <= 0) {
      u.winding = true;
      u.attackT = 0;
      u.moving = false;
      if (tx != null && ty != null) {
        faceTo(u, tx - u.x, ty - u.y);
        u.sweepA = Math.atan2(ty - u.y, tx - u.x);
      }
      if (u.kind === 'altarlord') g.play('swing', u.x, u.y, 0.4);
      continue;
    }
    if (inRange) { u.moving = false; continue; }

    // 移動。
    let mx = 0, my = 0;
    if (tx != null && ty != null && (u.kind === 'wraith' || dist(u.x, u.y, tx, ty) < 160) && u.stuckT < 1.2) {
      mx = tx - u.x; my = ty - u.y;
    } else {
      const st = g.settlement(u.sid);
      const flow = st && !st.fallen ? g.flows.get(st.id) : undefined;
      const nk = flow ? flow.next(g.world, u.x, u.y) : -1;
      if (nk >= 0) {
        const c = cellCenter(nk);
        mx = c.x - u.x; my = c.y - u.y;
      } else if (st && !st.fallen && (!flow || flow.costAt(g.world, u.x, u.y) >= 1e9)) {
        // 流れ場の外（まだ遠い・計算前）：集落へまっすぐ向かう。
        mx = st.x - u.x; my = st.y - u.y;
      } else {
        // 流れ場の終点：扉の前。近くの建物を叩く。
        const b = nearestTargetBuilding(g, u);
        if (b) { u.targetKind = 'building'; u.targetId = b.id; }
      }
    }
    const l = Math.hypot(mx, my);
    if (l > 0.5) {
      const sx = (mx / l) * speed * dt, sy = (my / l) * speed * dt;
      const moved = moveUndead(g, u, sx, sy);
      u.moving = moved;
      faceTo(u, mx, my);
      if (!moved || (Math.abs(sx) > 0 && !passable(g, u, u.x + sx * 3, u.y + sy * 3))) {
        u.stuckT += dt;
        // 壁に阻まれたら壊しにかかる。
        const wall = blockingWall(g, u.x + (mx / l) * 8, u.y + (my / l) * 8);
        if (wall && u.kind !== 'wraith') {
          u.targetKind = 'building';
          u.targetId = wall.id;
        }
      } else u.stuckT = Math.max(0, u.stuckT - dt * 0.5);
    } else u.moving = false;
  }
  separate(g);
  // 倒れた死体を片付ける。
  g.undead = g.undead.filter((u) => u.deadT < 2.5);
}

/** 建物の縁までの距離。 */
function buildingDist(x: number, y: number, b: Building): number {
  if (isWall(b.type)) {
    const ca = Math.cos(b.rot), sa = Math.sin(b.rot), h = b.w / 2;
    return segDist(x, y, b.x - ca * h, b.y - sa * h, b.x + ca * h, b.y + sa * h) - b.d / 2;
  }
  const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dy = Math.max(0, Math.abs(y - b.y) - b.d / 2);
  return Math.hypot(dx, dy);
}

function faceTo(u: Undead, dx: number, dy: number): void {
  if (Math.abs(dx) > Math.abs(dy)) u.dir = dx < 0 ? 1 : 2;
  else u.dir = dy < 0 ? 3 : 0;
}

function nearestTargetBuilding(g: Game, u: Undead): Building | null {
  let best: Building | null = null, bd = 40;
  const st = g.settlement(u.sid);
  for (const b of st ? g.bOf(st) : g.buildings) {
    if (!isStanding(b) || isWall(b.type) || BUILD_DEFS[b.type].walkable || b.maxHp >= 9000) continue;
    const d = dist(u.x, u.y, b.doorX, b.doorY);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/**
 * 場所の番人：持ち場（場所の周り）から離れない。標的が持ち場の外へ出たら戻る。
 * 戻って何もしていない祭壇の主は、傷が癒える。戻る・待つ時は true（通常の動きをしない）。
 */
function guardBehaviour(g: Game, u: Undead, dt: number, speed: number): boolean {
  const s = g.world.sites[u.leash!];
  if (!s) return false;
  const lord = u.kind === 'altarlord';
  const hx = lord ? s.altarX : s.x, hy = lord ? s.altarY : s.y;
  const R = lord ? 150 : leashRadius(s);
  const k = g.knight;
  if (u.targetKind === 'knight' && (k.dead || dist(k.x, k.y, hx, hy) > R + 30)) u.targetKind = 'none';
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (!n || n.dead || n.gone || dist(n.x, n.y, hx, hy) > R + 30) u.targetKind = 'none';
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (!r || !r.alive || r.inside != null || dist(r.x, r.y, hx, hy) > R + 30) u.targetKind = 'none';
  }
  if (u.targetKind === 'building') u.targetKind = 'none';
  if (u.targetKind !== 'none') return false;
  const d = dist(u.x, u.y, hx, hy);
  if (lord && d < 40 && u.hp < u.maxHp) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.15 * dt);
    if (u.hp >= u.maxHp) u.summoned = false;
  }
  if (d > (lord ? 16 : R * 0.6)) {
    const mx = hx - u.x, my = hy - u.y;
    const moved = moveUndead(g, u, (mx / d) * speed * 0.8 * dt, (my / d) * speed * 0.8 * dt);
    u.moving = moved;
    faceTo(u, mx, my);
  } else {
    u.moving = false;
    // ゆっくり彷徨う。
    if (!lord && g.rng.chance(dt * 0.3)) faceTo(u, g.rng.range(-1, 1), g.rng.range(-1, 1));
  }
  return true;
}

function chooseTarget(g: Game, u: Undead): void {
  const k = g.knight;
  if (u.leash != null) {
    // 番人は、持ち場に入った騎士と住民だけを狙う。
    const s = g.world.sites[u.leash];
    const lord = u.kind === 'altarlord';
    const hx = lord ? s.altarX : s.x, hy = lord ? s.altarY : s.y;
    const R = lord ? 150 : leashRadius(s);
    u.targetKind = 'none';
    let bd = lord ? 200 : 150;
    if (!k.dead && dist(k.x, k.y, hx, hy) < R) {
      const d = dist(u.x, u.y, k.x, k.y);
      if (d < bd) { bd = d; u.targetKind = 'knight'; }
    }
    for (const n of g.npcs) {
      if (n.dead || n.gone || dist(n.x, n.y, hx, hy) > R) continue;
      const d = dist(u.x, u.y, n.x, n.y);
      if (d < bd) { bd = d; u.targetKind = 'npc'; u.targetId = n.id; }
    }
    for (const r of g.residents) {
      if (!r.alive || r.inside != null || Math.abs(r.x - hx) > R || dist(r.x, r.y, hx, hy) > R) continue;
      const d = dist(u.x, u.y, r.x, r.y);
      if (d < bd) { bd = d; u.targetKind = 'resident'; u.targetId = r.id; }
    }
    return;
  }
  // 死霊は住民を狙う（壁を抜けて家の中まで）。
  if (u.kind === 'wraith') {
    if (!k.dead && dist(u.x, u.y, k.x, k.y) < 26) { u.targetKind = 'knight'; return; }
    const n = nearNpc(g, u, 26);
    if (n) { u.targetKind = 'npc'; u.targetId = n.id; return; }
    let best: Resident | null = null, bd = 900;
    for (const r of g.residents) {
      if (!r.alive || Math.abs(r.x - u.x) > 900) continue;
      const d = dist(u.x, u.y, r.x, r.y) + (r.inside != null ? 40 : 0);
      if (d < bd) { bd = d; best = r; }
    }
    if (best) { u.targetKind = 'resident'; u.targetId = best.id; }
    else if (!k.dead) u.targetKind = 'knight';
    return;
  }
  let bestD = 150, kind: Undead['targetKind'] = 'none', id = -1;
  if (!k.dead) {
    const d = dist(u.x, u.y, k.x, k.y);
    if (d < bestD) { bestD = d; kind = 'knight'; }
  }
  for (const n of g.npcs) {
    if (n.dead || n.gone) continue;
    const d = dist(u.x, u.y, n.x, n.y);
    if (d < bestD) { bestD = d; kind = 'npc'; id = n.id; }
  }
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || Math.abs(r.x - u.x) > 150) continue;
    const d = dist(u.x, u.y, r.x, r.y);
    if (d < bestD) { bestD = d; kind = 'resident'; id = r.id; }
  }
  if (kind !== 'none') {
    u.targetKind = kind;
    u.targetId = id;
    return;
  }
  if (u.targetKind === 'building') {
    const b = g.building(u.targetId);
    if (b && isStanding(b) && dist(u.x, u.y, b.x, b.y) < Math.max(b.w, b.d) + 20) return;
  }
  u.targetKind = 'none';
  const b = nearestTargetBuilding(g, u);
  if (b && b.occupants.length) { u.targetKind = 'building'; u.targetId = b.id; }
}

function nearNpc(g: Game, u: Undead, r: number): NpcKnight | undefined {
  return g.npcs.find((n) => !n.dead && !n.gone && dist(u.x, u.y, n.x, n.y) < r);
}

function resolveAttack(g: Game, u: Undead): void {
  const st = USTATS[u.kind];
  u.winding = false;
  u.cooldown = st.cd;
  const k = g.knight;
  const dmg = st.dmg * (u.power ?? 1);
  if (u.kind === 'altarlord') {
    // なぎ払い：予備動作の始めに向いた方へ、広く。盾で受けるとスタミナを大きく削られる。
    const a = u.sweepA ?? 0;
    g.addFx({ kind: 'sweep', x: u.x, y: u.y, z: 12, life: 0.3, angle: a });
    g.play('door_break', u.x, u.y, 0.7);
    g.shake = Math.max(g.shake, 0.3);
    if (!k.dead) {
      const d = dist(u.x, u.y, k.x, k.y);
      if (d < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(k.y - u.y, k.x - u.x))) < 1.3) hurtKnight(g, dmg, u.x, u.y, 2.2);
    }
    for (const n of g.npcs) {
      if (n.dead || n.gone) continue;
      if (dist(u.x, u.y, n.x, n.y) < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(n.y - u.y, n.x - u.x))) < 1.3) hurtNpc(g, n, dmg);
    }
    for (const r of g.residents) {
      if (!r.alive || r.inside != null) continue;
      if (dist(u.x, u.y, r.x, r.y) < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(r.y - u.y, r.x - u.x))) < 1.3) hurtResident(g, r, dmg, u.kind);
    }
    return;
  }
  if (u.targetKind === 'knight' && !k.dead) {
    if (dist(u.x, u.y, k.x, k.y) < st.range + 6) hurtKnight(g, dmg, u.x, u.y);
    else g.play('swing', u.x, u.y, 0.5);
    if (u.kind === 'zombie' && g.rng.chance(0.3)) g.play('undead_groan', u.x, u.y);
    return;
  }
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (n && !n.dead && !n.gone && dist(u.x, u.y, n.x, n.y) < st.range + 6) hurtNpc(g, n, dmg);
    else g.play('swing', u.x, u.y, 0.5);
    return;
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (!r || !r.alive) return;
    if (r.inside != null) {
      const b = g.building(r.inside);
      if (!b) return;
      if (u.kind === 'wraith') {
        // 壁越しに、中の住民の命を啜る。
        hurtResident(g, r, st.dmg * 0.6, u.kind);
        g.play('wraith_shriek', u.x, u.y, 0.6);
      } else hitBuilding(g, u, b);
      return;
    }
    if (dist(u.x, u.y, r.x, r.y) < st.range + 6) {
      hurtResident(g, r, st.dmg, u.kind);
      if (u.kind === 'wraith') g.play('wraith_shriek', u.x, u.y, 0.7);
    }
    return;
  }
  if (u.targetKind === 'building') {
    const b = g.building(u.targetId);
    if (b) hitBuilding(g, u, b);
  }
}

function hitBuilding(g: Game, u: Undead, b: Building): void {
  const st = USTATS[u.kind];
  if (st.bdmg <= 0) return;
  u.cooldown = st.cd + 0.9;
  g.play('wall_hit', u.x, u.y, 0.6);
  g.addFx({ kind: 'dust', x: (u.x + b.x) / 2, y: (u.y + b.y) / 2, z: 6, life: 0.4 });
  if (damageBuilding(g, b, st.bdmg)) {
    if (b.occupants.length) evacuate(g, b);
    u.targetKind = 'none';
  }
}

function separate(g: Game): void {
  const us = g.undead;
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (a.deadT > 0) continue;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j];
      if (b.deadT > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < 100) {
        const d = Math.sqrt(d2), push = (10 - d) * 0.25;
        moveUndead(g, a, (-dx / d) * push, (-dy / d) * push);
        moveUndead(g, b, (dx / d) * push, (dy / d) * push);
      }
    }
  }
}

export function damageUndead(g: Game, u: Undead, dmg: number, kx: number, ky: number): void {
  if (u.deadT > 0) return;
  u.hp -= dmg;
  u.hurtT = 0.2;
  if (u.kind === 'zombie') u.winding = false; // 屍者は怯む
  moveUndead(g, u, kx, ky);
  const bone = u.kind === 'skeleton';
  g.play(bone ? 'hit_bone' : 'hit_flesh', u.x, u.y);
  g.addFx({ kind: bone ? 'spark' : 'blood', x: u.x, y: u.y, z: 10, life: 0.5 });
  if (u.hp <= 0) kill(g, u, true);
}

function kill(g: Game, u: Undead, byHand: boolean): void {
  u.deadT = 0.01;
  u.hp = 0;
  u.winding = false;
  if (u.kind === 'altarlord' && u.leash != null) onLordDown(g, u);
  if (byHand) {
    g.stats.killed++;
    g.play(u.kind === 'skeleton' ? 'skeleton_rattle' : u.kind === 'wraith' ? 'wraith_shriek' : 'undead_groan', u.x, u.y, 0.6);
  }
}

/** 脅威の度合い（音のため）。 */
export function threatNear(g: Game, x: number, y: number): number {
  let t = 0;
  for (const u of g.undead) if (u.deadT <= 0 && u.burnT <= 0) t += Math.max(0, 1 - dist(x, y, u.x, u.y) / 260);
  return Math.min(1, t / 4);
}
