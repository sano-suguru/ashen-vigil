// NPC の騎士。聖堂ごとに 0〜1 人。夜は自分の集落を守り、昼は集落の近くの番人を減らしに行く。設計書 §5・§14。
// 騎士の近くの集落（住民一人ずつ動かしている集落）にいる時だけ動く。遠くでは、集落の守りの数字に効く（life.ts）。
import type { Game } from './game';
import type { NpcKnight, Settlement, Undead } from './types';
import { dist, angleDiff } from '../core/math';
import { findPath, cellCenter, residentPassable } from '../world/nav';
import { dayLen } from './time';
import { RING_R } from './constants';
import { chapelOf, chapelStanding } from './settlement';
import { damageUndead } from './undead';
import { altarUp } from './miasma';
import * as Miasma from './miasma';
import { leashRadius, lordName } from './expedition';

const NAMES = ['ヴァルト', 'ギーゼラ', 'エックハルト', 'ルートガー', 'ハーデヴィヒ', 'ゲーアハルト', 'イルムガルト', 'ヴィガント'];
const SPEED = 50;
const DAMAGE = 34;
const REACH = 30;

export function create(g: Game, s: Settlement): NpcKnight {
  const used = new Set(g.npcs.map((n) => n.name));
  const name = NAMES.find((n) => !used.has(n)) ?? NAMES[g.npcs.length % NAMES.length];
  const ch = chapelOf(g, s);
  const n: NpcKnight = {
    id: g.id(), name, sid: s.id, x: ch ? ch.doorX : s.x, y: ch ? ch.doorY + 10 : s.y, facing: Math.PI / 2, dir: 0,
    hp: 100, maxHp: 100, action: 'none', actionT: 0, hitDone: false, cooldown: 0, anim: 0, moving: false,
    dead: false, downByDay: false, gone: false, gear: { sword: 1, armor: 1, shield: 0 }, patrol: -1, patrolDay: 0, pathFor: '', path: [], healedDay: 0,
  };
  g.npcs.push(n);
  s.knightId = n.id;
  return n;
}

/** 二度と戻らない。 */
export function lose(g: Game, n: NpcKnight, text: string): void {
  if (n.gone) return;
  n.gone = true;
  n.dead = true;
  n.action = 'down';
  const s = g.settlement(n.sid);
  if (s && s.knightId === n.id) { s.knightId = null; s.knightGoneDay = g.clock.day; }
  g.report(s, text, 'death', true);
}

export function hurtNpc(g: Game, n: NpcKnight, dmg: number): void {
  if (n.dead || n.gone) return;
  n.hp = Math.max(0, n.hp - dmg * 0.8);
  if (n.action !== 'attack') { n.action = 'hurt'; n.actionT = 0; }
  g.play('hurt', n.x, n.y, 0.6);
  g.addFx({ kind: 'blood', x: n.x, y: n.y, z: 10, life: 0.5 });
  if (n.hp <= 0) down(g, n);
}

function down(g: Game, n: NpcKnight): void {
  n.dead = true;
  n.action = 'down';
  n.actionT = 0;
  n.downByDay = !g.night;
  n.patrol = -1;
  g.play('knight_down', n.x, n.y, 0.8);
  const s = g.settlement(n.sid);
  if (!chapelStanding(g, s)) {
    lose(g, n, `騎士${n.name}が倒れた。${s?.name ?? ''}の聖堂は崩れており、もう目覚めることはない。`);
    return;
  }
  g.report(s, `${s!.name}の騎士${n.name}が倒れた。`, 'bad', true);
}

function wake(g: Game, n: NpcKnight): void {
  const s = g.settlement(n.sid);
  if (!s || s.fallen) { lose(g, n, `騎士${n.name}は、もう目覚めない。`); return; }
  if (!chapelStanding(g, s)) {
    lose(g, n, `${s.name}の聖堂は崩れたまま。騎士${n.name}は、もう目覚めない。`);
    return;
  }
  const ch = chapelOf(g, s)!;
  n.dead = false;
  n.action = 'none';
  n.hp = Math.round(n.maxHp * 0.5);
  n.x = ch.doorX;
  n.y = ch.doorY + 8;
  n.path = [];
  n.pathFor = '';
  g.report(s, `${s.name}の騎士${n.name}が、聖堂で目覚めた。`, 'info');
}

export function onDusk(g: Game): void {
  for (const n of g.npcs) {
    n.patrol = -1;
    if (n.dead && !n.gone && n.downByDay) wake(g, n);
  }
}

export function onDawn(g: Game): void {
  for (const n of g.npcs) {
    if (n.gone) continue;
    if (n.dead) wake(g, n);
    if (n.dead || n.gone) continue;
    n.assault = undefined;
    // 司祭がいれば傷を診てもらう。
    const s = g.settlement(n.sid);
    if (s && n.hp < n.maxHp && g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15)) {
      n.hp = Math.min(n.maxHp, n.hp + 60);
      n.healedDay = g.clock.day;
    }
  }
}

/** 祭壇に挑めるか（数日に一度・傷が浅い・聖堂が立っている。§20）。 */
function readyToAssault(g: Game, n: NpcKnight, s: Settlement): boolean {
  return !n.dead && !n.gone && n.hp >= n.maxHp * 0.8 && g.clock.day - (n.assaultDay ?? -99) >= 3 && chapelStanding(g, s);
}

/** 祭壇の主との戦いを数字で決める。勝てば祭壇を砕き、負ければ倒れる。 */
function resolveAssault(g: Game, n: NpcKnight, s: Settlement, st: import('./types').Site): void {
  n.assault = undefined;
  const lord = lordName(g, st);
  if (Miasma.assaultWins(g, Miasma.npcPower(g, s, n.gear), st)) {
    n.hp = Math.max(20, n.hp - g.rng.range(20, 45));
    g.addFx({ kind: 'slash', x: n.x, y: n.y, z: 10, life: 0.4, angle: n.facing });
    Miasma.breakAltar(g, st, n.name);
  } else {
    g.report(s, `${s.name}の騎士${n.name}は、${st.name}の${lord}に敗れた。`, 'bad', true);
    n.hp = 0;
    down(g, n);
  }
}

/** 遠くの集落の騎士：朝に、挑むかどうかと結果を数字で決める。 */
export function abstractAssault(g: Game): void {
  for (const n of g.npcs) {
    const s = g.settlement(n.sid);
    if (!s || s.fallen || g.detailed.has(s.id) || !readyToAssault(g, n, s)) continue;
    const target = Miasma.assaultTarget(g, s, Miasma.npcPower(g, s, n.gear));
    if (!target || g.rng.chance(0.4)) continue;
    n.assaultDay = g.clock.day;
    resolveAssault(g, n, s, target);
  }
}

/** 集落が住民一人ずつ動き出した時：騎士を聖堂の前に置く。 */
export function unfold(g: Game, s: Settlement): void {
  const n = g.npc(s.knightId);
  if (!n || n.dead || n.gone) return;
  const ch = chapelOf(g, s);
  if (!ch) return;
  n.x = ch.doorX + g.rng.range(-10, 10);
  n.y = ch.doorY + 12;
  n.patrol = -1;
  n.path = [];
  n.pathFor = '';
  n.action = 'none';
}

function move(g: Game, n: NpcKnight, dx: number, dy: number): boolean {
  const w = g.world;
  const ox = n.x, oy = n.y;
  const trapped = !residentPassable(w, w.cellOf(n.x, n.y));
  if (dx !== 0 && (trapped || residentPassable(w, w.cellOf(n.x + dx, n.y)))) n.x += dx;
  if (dy !== 0 && (trapped || residentPassable(w, w.cellOf(n.x, n.y + dy)))) n.y += dy;
  return n.x !== ox || n.y !== oy;
}

/** 目的地へ歩く。着いたら true。 */
function walk(g: Game, n: NpcKnight, x: number, y: number, dt: number, near = 6): boolean {
  const d = dist(n.x, n.y, x, y);
  if (d <= near) { n.moving = false; return true; }
  const key = `${Math.round(x / 16)},${Math.round(y / 16)},${g.world.navVersion}`;
  if (n.pathFor !== key) {
    n.pathFor = key;
    n.path = findPath(g.world, n.x, n.y, x, y, -1, 20000) ?? [];
  }
  let tx = x, ty = y;
  while (n.path.length) {
    const c = cellCenter(n.path[0]);
    if (dist(n.x, n.y, c.x, c.y) < 4) n.path.shift();
    else { tx = c.x; ty = c.y; break; }
  }
  const dx = tx - n.x, dy = ty - n.y, l = Math.hypot(dx, dy) || 1;
  const step = Math.min(SPEED * dt, l);
  n.moving = move(g, n, (dx / l) * step, (dy / l) * step);
  if (!n.moving) n.pathFor = '';
  n.facing = Math.atan2(dy, dx);
  n.anim += dt * 7;
  return false;
}

function nearestFoe(g: Game, n: NpcKnight, s: Settlement, night: boolean): Undead | null {
  let best: Undead | null = null, bd = 1e9;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0) continue;
    const dn = dist(u.x, u.y, n.x, n.y);
    const near = dn < (n.patrol >= 0 ? 170 : 120) || (night && u.sid === s.id && dist(u.x, u.y, s.x, s.y) < RING_R + 160);
    if (!near) continue;
    // 祭壇の主には挑まない。
    if (u.kind === 'altarlord') continue;
    if (dn < bd) { bd = dn; best = u; }
  }
  return best;
}

function swing(g: Game, n: NpcKnight, u: Undead): void {
  const a = Math.atan2(u.y - n.y, u.x - n.x);
  if (dist(n.x, n.y, u.x, u.y) > REACH + 6) { g.play('swing', n.x, n.y, 0.4); return; }
  if (u.kind === 'skeleton' && u.guard > 0 && u.staggerT <= 0) {
    u.guard -= DAMAGE;
    g.play('block', u.x, u.y, 0.6);
    if (u.guard <= 0) { u.guard = 0; u.staggerT = 2.2; u.winding = false; g.play('guard_break', u.x, u.y); }
    return;
  }
  damageUndead(g, u, DAMAGE, Math.cos(a) * 8, Math.sin(a) * 8);
  g.addFx({ kind: 'slash', x: n.x, y: n.y, z: 10, life: 0.18, angle: a });
}

export function update(g: Game, dt: number): void {
  for (const n of g.npcs) {
    if (n.gone || !g.detailed.has(n.sid)) continue;
    const s = g.settlement(n.sid);
    if (!s || s.fallen) continue;
    if (n.dead) { n.actionT += dt; continue; }
    n.cooldown = Math.max(0, n.cooldown - dt);
    if (n.action !== 'none') {
      n.actionT += dt;
      if (n.action === 'attack') {
        if (!n.hitDone && n.actionT >= 0.28) {
          n.hitDone = true;
          const u = g.undead.find((o) => o.deadT <= 0 && o.burnT <= 0 && dist(o.x, o.y, n.x, n.y) < REACH + 8 && Math.abs(angleDiff(n.facing, Math.atan2(o.y - n.y, o.x - n.x))) < 1.2);
          if (u) swing(g, n, u);
        }
        if (n.actionT >= 0.7) n.action = 'none';
        continue;
      }
      if (n.action === 'hurt' && n.actionT >= 0.28) n.action = 'none';
      if (n.action === 'hurt') continue;
    }
    const night = g.night;
    const ch = chapelOf(g, s);
    const home = ch ? { x: ch.doorX + 14, y: ch.doorY + 16 } : { x: s.x, y: s.y };
    // 深手なら聖堂の前に退く。
    if (n.hp < 28) {
      n.patrol = -1;
      walk(g, n, home.x, home.y, dt, 8);
      continue;
    }
    const foe = nearestFoe(g, n, s, night);
    if (foe) {
      const d = dist(n.x, n.y, foe.x, foe.y);
      if (d > REACH - 4) walk(g, n, foe.x, foe.y, dt, REACH - 6);
      else {
        n.moving = false;
        n.facing = Math.atan2(foe.y - n.y, foe.x - n.x);
        if (n.cooldown <= 0) {
          n.action = 'attack';
          n.actionT = 0;
          n.hitDone = false;
          n.cooldown = 1.0;
          g.play('swing', n.x, n.y, 0.5);
        }
      }
      continue;
    }
    // 昼：数日に一度、近くの弱い祭壇に挑む（§20）。
    const dl = dayLen(g.clock.day);
    if (!night && n.assault == null && g.clock.t > 20 && g.clock.t < dl * 0.35 && readyToAssault(g, n, s)) {
      const target = Miasma.assaultTarget(g, s, Miasma.npcPower(g, s, n.gear));
      if (target) {
        n.assault = target.id;
        n.assaultDay = g.clock.day;
        n.patrol = -1;
        g.report(s, `${s.name}の騎士${n.name}が、${target.name}の祭壇に挑みに出た。`, 'info');
      }
    }
    if (n.assault != null) {
      const st = g.world.sites[n.assault];
      if (!st || night || g.clock.t > dl * 0.7 || !altarUp(g, st)) { n.assault = undefined; }
      else {
        const a = Math.atan2(s.y - st.altarY, s.x - st.altarX);
        if (walk(g, n, st.altarX + Math.cos(a) * 40, st.altarY + Math.sin(a) * 40, dt, 16)) resolveAssault(g, n, s, st);
        continue;
      }
    }
    // 昼：朝のうちに、集落の近くの浄化していない場所へ番人を減らしに行く。
    if (!night && n.patrol < 0 && g.clock.t > 20 && g.clock.t < dl * 0.4 && n.hp >= 60 && n.patrolDay !== g.clock.day) {
      let best = -1, bd = 900;
      for (const st of g.world.sites) {
        if (!altarUp(g, st)) continue;
        const d = dist(st.x, st.y, s.x, s.y);
        if (d < bd && g.siteState[st.id].guardDay !== g.clock.day) { bd = d; best = st.id; }
      }
      n.patrol = best;
      n.patrolDay = g.clock.day;
    }
    if (n.patrol >= 0) {
      const st = g.world.sites[n.patrol];
      const late = night || g.clock.t > dl * 0.62;
      const guards = g.undead.some((u) => u.leash === st.id && u.kind !== 'altarlord' && u.deadT <= 0 && u.burnT <= 0);
      if (late || !altarUp(g, st) || (g.siteState[st.id].guardDay === g.clock.day && !guards)) {
        if (!late && altarUp(g, st)) g.report(s, `${s.name}の騎士${n.name}が、${st.name}の番人を討ち払った。`, 'good');
        n.patrol = -1;
      } else {
        // 祭壇には近づかず、場所の手前の縁まで行く。
        const a = Math.atan2(s.y - st.y, s.x - st.x);
        const tx = st.x + Math.cos(a) * leashRadius(st) * 0.55, ty = st.y + Math.sin(a) * leashRadius(st) * 0.55;
        walk(g, n, tx, ty, dt, 20);
        continue;
      }
    }
    // 聖堂の前で番をする。
    if (walk(g, n, home.x, home.y, dt, 10)) n.facing = Math.PI / 2;
  }
}
