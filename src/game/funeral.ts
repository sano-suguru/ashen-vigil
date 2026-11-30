// 弔いと記憶（設計書 §19）。
//   - 死んだ住民は、死んだ場所に亡骸として残る。弔わなければ、死んだ後の最初の夜明けを越えた次の夕暮れに起き上がる。
//   - 司祭（いなければ大人が火葬だけ）が埋葬（墓地の区画）か火葬（木材 10）で弔う。感染で死んだ人は必ず火葬。
//   - 弔われずに起き上がった死者は、近くの浄化した場所に「穢れの溜まり」を積む。5 に達すると再び穢れる。
//   - 噛まれた住民は 4 割で感染し、3 日目の夕暮れに死んで、その夜のうちに起き上がる。司祭と薬草で治る。
//   - 浄化していない祭壇の周りは日ごとに黒く広がり（穢れの広がり）、浄化すると引いていく。
//   - 焦げた地面（火葬の跡・壊れた建物・陥落した集落の灰）は、日がたつと草が戻る。
import type { Game } from './game';
import type { Corpse, Resident, Settlement, Building, Site } from './types';
import { dist } from '../core/math';
import { BUILD_DEFS, GRAVE_SLOTS, isStanding } from './buildings';
import { RING_R, RAID_RANGE } from './constants';
import { REGROW_DAYS } from '../world/world';
import { JOB_NAMES, personLabel } from './lines';
import { seasonOf } from './time';
import * as Village from './village';
import { chapelOf, inRing, nearestSettlement } from './settlement';
import { load, relicName, grantRelic } from './expedition';
import { reveal } from './lore';
import { B_SWAMP } from '../world/terrain';

/** 司祭が一人を弔うのにかかる秒（司祭がいなければ倍）。 */
export const RITE_SECONDS = 8;
/** 火葬に使う木材。 */
export const BURN_WOOD = 10;
/** 弔われずに起き上がった死者が穢れを積む遠さ。 */
export const TAINT_R = 1200;
/** 穢れの溜まりがこれに達すると、再び穢れる。 */
export const TAINT_MAX = 5;
/** 穢れの溜まりが一つ減るまでの日数。 */
export const TAINT_DECAY_DAYS = 7;
/** 屍者に傷を負わされた時に感染する見込み。 */
export const INFECT_CHANCE = 0.4;
/** 穢れの広がり：一日に広がる量・届く半径・浄化した後に一日に引く量。 */
export const BLIGHT_STEP = 40;
export const BLIGHT_MAX = 600;
export const BLIGHT_RECEDE = 80;
/** 数字で進める集落で、一人を弔うのにかかる秒（歩く手間の分だけ長い）。 */
const ABSTRACT_RITE = 30;

export type RiteKind = 'burial' | 'cremation';

// ---- 亡骸 ----

export function corpseOf(g: Game, id: number | null | undefined): Corpse | undefined {
  return id == null ? undefined : g.corpses.find((c) => c.id === id);
}

/** 亡骸の名前（行方知れずの騎士は「騎士◯◯」）。 */
export function corpseName(g: Game, c: Corpse): string {
  if (c.knight) {
    const mk = g.world.history.knights.find((k) => k.fate === 'missing');
    return mk ? `騎士${mk.name}` : '名もない騎士';
  }
  return g.resident(c.rid)?.name ?? '誰か';
}

/** 死んだ住民の亡骸を置く。 */
export function addCorpse(g: Game, r: Resident, infected: boolean): Corpse {
  const s = r.sid >= 0 && !r.trip ? g.settlement(r.sid) : undefined;
  const b = g.building(r.inside);
  const c: Corpse = {
    id: g.id(), rid: r.id, x: b ? b.doorX + g.rng.range(-6, 6) : r.x, y: b ? b.doorY + 4 : r.y,
    sid: s ? s.id : -1,
    // 死んだ後の最初の夜明けを越えた、次の夕暮れ（夜に死んでも昼に死んでも「次の日の夕暮れ」）。
    riseDay: infected ? g.clock.day : g.clock.day + 1,
    infected: infected || undefined,
  };
  g.corpses.push(c);
  return c;
}

/** 集落の、まだ弔われていない亡骸（弔う順：先に死んだ人から、同じなら聖堂に近い人から）。 */
export function corpsesOf(g: Game, s: Settlement): Corpse[] {
  const ch = chapelOf(g, s);
  const cx = ch?.x ?? s.x, cy = ch?.y ?? s.y;
  return g.corpses
    .filter((c) => c.sid === s.id && c.carrier !== -2 && dist(c.x, c.y, s.x, s.y) < RING_R + 520)
    .sort((a, b) => a.riseDay - b.riseDay || dist(a.x, a.y, cx, cy) - dist(b.x, b.y, cx, cy));
}

// ---- 墓地と焼き場 ----

export function graveplots(g: Game, s: Settlement): Building[] {
  return g.bOf(s).filter((b) => b.type === 'graveplot' && b.progress >= 1);
}

/** 空きのある墓地（なければ undefined）。 */
export function freePlot(g: Game, s: Settlement): Building | undefined {
  return graveplots(g, s).find((b) => (b.graves?.length ?? 0) < GRAVE_SLOTS);
}

export function freeSlots(g: Game, s: Settlement): number {
  return graveplots(g, s).reduce((n, b) => n + Math.max(0, GRAVE_SLOTS - (b.graves?.length ?? 0)), 0);
}

export function ashStele(g: Game, s: Settlement): Building | undefined {
  return g.bOf(s).find((b) => b.type === 'ashstele');
}

/** 埋葬か火葬か（司祭の判断）。どちらもできなければ null。 */
export function riteKind(g: Game, s: Settlement, c: Corpse, priest: boolean): RiteKind | null {
  const wood = s.stock.wood >= BURN_WOOD;
  if (c.infected) return wood ? 'cremation' : null;
  if (priest && freePlot(g, s)) return 'burial';
  return wood ? 'cremation' : null;
}

/** 弔いの場（埋葬なら墓地の入り口、火葬なら灰の碑のそば）。 */
export function riteSpot(g: Game, s: Settlement, kind: RiteKind): { x: number; y: number } {
  if (kind === 'burial') {
    const gp = freePlot(g, s) ?? graveplots(g, s)[0];
    if (gp) return { x: gp.x + g.rng.range(-8, 8), y: gp.y + gp.d / 2 + 6 };
  }
  const st = ashStele(g, s);
  if (st) return { x: st.x + 14, y: st.y + st.d / 2 + 10 };
  const gp = graveplots(g, s)[0];
  if (gp) return { x: gp.x + gp.w / 2 + 22, y: gp.y + 10 };
  const ch = chapelOf(g, s);
  return { x: (ch?.x ?? s.x) + 60, y: (ch?.y ?? s.y) + 10 };
}

/** 墓地を最初から持たせる（新しい集落と、古い保存の集落）。 */
export function ensureGraveplot(g: Game, s: Settlement): void {
  if (s.fallen || g.bOf(s).some((b) => b.type === 'graveplot')) return;
  const b = Village.plan(g, s, 'graveplot');
  if (b) { b.progress = 1; b.supplied = true; b.graves = []; }
}

/** 弔いを終える。できなければ false。 */
export function finishRite(g: Game, s: Settlement, c: Corpse, by: Resident | null): boolean {
  const priest = !!by && by.job === 'priest' || (!by && g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15));
  const kind = riteKind(g, s, c, priest);
  if (!kind) return false;
  const name = corpseName(g, c);
  const r = g.resident(c.rid);
  if (kind === 'burial') {
    const gp = freePlot(g, s)!;
    (gp.graves ??= []).push(c.knight ? -1 : c.rid);
  } else {
    s.stock.wood -= BURN_WOOD;
    let st = ashStele(g, s);
    if (!st) {
      st = Village.plan(g, s, 'ashstele') ?? undefined;
      if (st) { st.progress = 1; st.supplied = true; }
    }
    if (st) (st.names ??= []).push(c.knight ? -1 : c.rid);
    const p = riteSpot(g, s, 'cremation');
    scorch(g, p.x, p.y, 12);
    g.addFx({ kind: 'burn', x: p.x, y: p.y, z: 6, life: 1.6 });
    g.play('torch_swap', p.x, p.y, 0.6);
  }
  g.corpses = g.corpses.filter((o) => o !== c);
  if (r) {
    r.rest = kind === 'burial' ? 'buried' : 'burned';
    r.restDay = g.clock.day;
    r.restSid = s.id;
    for (const id of [r.spouseId, ...r.children, ...r.parents]) {
      const o = g.resident(id);
      if (o && o.alive) g.note(o, `${r.name}を${kind === 'burial' ? `${s.name}の墓地に葬った` : '荼毘に付した'}。`);
    }
  }
  if (by) g.note(by, `${name}を${kind === 'burial' ? '葬った' : '荼毘に付した'}。`);
  const where = s.id === g.boundSid ? '' : `${s.name}で、`;
  g.report(s, `${where}${name}の亡骸を${kind === 'burial' ? '墓地に葬った' : '荼毘に付し、灰の碑に名を刻んだ'}。`, 'info', !!c.byKnight || !!c.knight);
  if (c.byKnight && r) g.deeds.push({ kind: 'buried', day: g.clock.day, rid: r.id, sid: s.id });
  if (c.knight) missingLaidToRest(g, s);
  if (g.detailed.has(s.id)) g.play('heal', c.x, c.y, 0.4);
  return true;
}

// ---- 騎士が担ぐ ----

/** 亡骸を担ぐ。担げなければ理由を返す。 */
export function shoulder(g: Game, c: Corpse): string | null {
  const k = g.knight;
  if (k.corpse != null) return 'もう一人を担いでいる。';
  if (load(g) > 0) return '運んでいる物を納めてからでなければ、亡骸は担げない。';
  if (c.carrier != null && c.carrier !== -2) return null;
  k.corpse = c.id;
  c.carrier = -2;
  c.staged = false;
  c.work = 0;
  g.play('pick_up', c.x, c.y);
  return null;
}

/** 担いでいる亡骸を下ろす。集落の輪の中なら、その集落の弔いの場へ。 */
export function lowerCorpse(g: Game, s?: Settlement): string {
  const k = g.knight;
  const c = corpseOf(g, k.corpse);
  k.corpse = null;
  if (!c) return '';
  c.carrier = undefined;
  c.x = k.x + 4;
  c.y = k.y + 4;
  if (s && !s.fallen) {
    c.sid = s.id;
    c.byKnight = true;
    const kind = riteKind(g, s, c, g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15)) ?? 'burial';
    const p = riteSpot(g, s, kind);
    c.x = p.x; c.y = p.y;
    c.staged = true;
    const name = corpseName(g, c);
    g.addLog(`${name}の亡骸を、${s.name}の${kind === 'burial' ? '墓地' : '焼き場'}に下ろした。`, 'info');
    return `${name}の亡骸を下ろした。${s.name}の${g.rOf(s).some((r) => r.job === 'priest') ? '司祭' : '者たち'}が弔うだろう。`;
  }
  return `${corpseName(g, c)}の亡骸を下ろした。`;
}

/** 毎 tick：運ばれている亡骸を運び手に付いて動かす。 */
export function update(g: Game): void {
  const k = g.knight;
  for (const c of g.corpses) {
    if (c.carrier == null) continue;
    if (c.carrier === -2) {
      if (k.dead || k.corpse !== c.id) { c.carrier = undefined; if (k.corpse === c.id) k.corpse = null; continue; }
      c.x = k.x; c.y = k.y;
      continue;
    }
    const r = g.resident(c.carrier);
    if (!r || !r.alive || r.task?.kind !== 'haul' || r.task.targetId !== c.id || r.task.phase !== 2) { c.carrier = undefined; continue; }
    c.x = r.x; c.y = r.y;
  }
}

// ---- 夕暮れ：感染で死ぬ・亡骸が起き上がる ----

export function onDusk(g: Game, die: (r: Resident, cause: string) => void): void {
  const day = g.clock.day;
  // 感染して三日目の夕暮れ（感染した日を 1 日目として）。
  for (const r of g.residents) {
    if (!r.alive || r.infectedDay == null) continue;
    if (day >= r.infectedDay + 2) die(r, '感染に蝕まれた');
  }
  // 運び手は夜には運ばない。
  for (const c of g.corpses) if (c.carrier != null && c.carrier !== -2) c.carrier = undefined;
  for (const c of [...g.corpses]) if (c.riseDay <= day) rise(g, c);
}

/** 亡骸が起き上がる（その人の姿と名前のまま）。 */
export function rise(g: Game, c: Corpse): void {
  g.corpses = g.corpses.filter((o) => o !== c);
  if (g.knight.corpse === c.id) g.knight.corpse = null;
  if (c.knight) {
    // 行方知れずの騎士は、また野営地で起き上がる。
    return;
  }
  const r = g.resident(c.rid);
  if (!r) return;
  r.rest = 'risen';
  r.restDay = g.clock.day;
  const s = g.settlement(c.sid);
  r.restSid = s?.id;
  for (const id of [r.spouseId, ...r.children, ...r.parents]) {
    const o = g.resident(id);
    if (o && o.alive) g.note(o, `${r.name}が屍者となって起き上がった。`);
  }
  const where = s ? (s.id === g.boundSid ? '' : `${s.name}で、`) : '';
  const near = dist(c.x, c.y, g.knight.x, g.knight.y) < 1100 || (!!s && g.detailed.has(s.id));
  const text = `${where}弔われなかった${r.name}が、屍者となって起き上がった。`;
  if (near || s?.id === g.boundSid) g.addLog(text, 'bad', true);
  else g.addChronicle(text, 'bad');
  g.deeds.push({ kind: 'risen', day: g.clock.day, rid: r.id, sid: s?.id });
  taint(g, c.x, c.y);
  // 襲う集落：その人の集落（落ちていれば一番近い集落）。
  const target = s && !s.fallen ? s : nearestSettlement(g, c.x, c.y, (o) => !o.fallen && dist(o.x, o.y, c.x, c.y) < RAID_RANGE);
  if (near) {
    const u = g.spawnUndead('zombie', c.x, c.y, -1);
    u.rid = r.id;
    u.sid = target?.id ?? -1;
    // 見張りだった者は少し手強い。
    if (r.job === 'watchman' && r.age >= 15) { u.maxHp = u.hp = Math.round(u.maxHp * 1.25); u.power = 1.15; }
    g.addFx({ kind: 'text', x: c.x, y: c.y, z: 34, life: 2, text: `屍者となった${r.name}`, color: '#b8c890' });
    g.play('undead_groan', c.x, c.y, 1);
  } else {
    // 数字で進む所：その夜の襲撃が強まり、朝には骨だけが残る。
    if (target?.raid) target.raid.budget += 2;
    addRemains(g, r.id, c.x, c.y);
  }
}

/** 骨を残す（調べると名前が分かる）。 */
export function addRemains(g: Game, rid: number, x: number, y: number): void {
  g.remains.push({ id: g.id(), rid, x, y });
  if (g.remains.length > 160) g.remains.shift();
}

// ---- 感染 ----

/** 屍者に傷を負わされた。4 割で感染する。 */
export function maybeInfect(g: Game, r: Resident): void {
  if (!r.alive || r.infectedDay != null) return;
  if (!g.rng.chance(INFECT_CHANCE)) return;
  infect(g, r);
}

export function infect(g: Game, r: Resident): void {
  r.infectedDay = g.clock.day;
  g.note(r, '屍者に噛まれ、傷が黒ずみはじめた。');
  const s = g.settlement(r.sid);
  g.report(s, `${s && s.id !== g.boundSid ? s.name + 'の' : ''}${r.name}が噛まれ、感染した。三日目の夕暮れまでに司祭が治さなければ、死んで起き上がる。`, 'bad');
}

/** 感染の残り日数（今日を含めて、夕暮れが何回来たら死ぬか）。 */
export function infectionLeft(g: Game, r: Resident): number {
  return r.infectedDay == null ? 0 : r.infectedDay + 2 - g.clock.day + 1;
}

/** 司祭が感染を診る。薬草があれば治り、なければ一日だけ延びる（一度の感染につき一度だけ）。 */
export function treatInfection(g: Game, s: Settlement, r: Resident, by: Resident | null): 'cured' | 'delayed' | 'none' {
  if (r.infectedDay == null) return 'none';
  if (s.stock.herb >= 1) {
    s.stock.herb -= 1;
    r.infectedDay = undefined;
    r.treatedDay = undefined;
    g.note(r, `${by ? by.name : '司祭'}が薬草を煎じ、感染を治した。`);
    g.report(s, `${s.id === g.boundSid ? '' : s.name + 'で、'}${by ? by.name : '司祭'}が薬草で${r.name}の感染を治した。（薬草 -1）`, 'good');
    return 'cured';
  }
  if (r.treatedDay != null) return 'none';
  r.treatedDay = g.clock.day;
  r.infectedDay += 1;
  g.note(r, '司祭の祈りで、黒ずみの広がりが一日遅れた。薬草があれば治るのだが。');
  g.report(s, `${r.name}の感染は、祈りで一日だけ遅れた。薬草がなければ治せない。`, 'bad');
  return 'delayed';
}

// ---- 穢れの溜まりと、再び穢れること ----

/** その場所に人が住み直しているか（集落の輪の中の場所は再び穢れない）。 */
function owned(g: Game, s: Site): boolean {
  return g.settlements.some((o) => !o.fallen && dist(o.x, o.y, s.x, s.y) < RING_R + s.r * 0.5);
}

/** 弔われずに起き上がった死者が、近くの浄化した場所に穢れを積む。 */
export function taint(g: Game, x: number, y: number): void {
  for (const s of g.world.sites) {
    if (!s.purified || owned(g, s) || dist(s.x, s.y, x, y) > TAINT_R) continue;
    const st = g.siteState[s.id];
    st.taint = (st.taint ?? 0) + 1;
    st.taintDay ??= g.clock.day;
    if (st.taint >= TAINT_MAX) defile(g, s);
    else if (st.taint >= TAINT_MAX - 1 && dist(s.x, s.y, g.knight.x, g.knight.y) < 2200) g.addLog(`${s.name}の土が、また黒ずみはじめている。弔われない死者が多すぎる。`, 'bad');
  }
}

/** 再び穢れる：祭壇と主・番人が戻り、回収と畑と恵みが止まる。 */
export function defile(g: Game, s: Site): void {
  if (!s.purified) return;
  s.purified = false;
  const st = g.siteState[s.id];
  st.taint = 0;
  st.taintDay = undefined;
  st.guardDay = 0;
  st.lordDownDay = 0;
  st.blight = Math.max(st.blight ?? 0, s.r);
  st.defiled = (st.defiled ?? 0) + 1;
  // 跡地の畑は荒れる。
  for (const b of g.buildings) {
    if (b.type !== 'farm' || dist(b.x, b.y, s.x, s.y) > s.r + 40) continue;
    const owner = g.settlement(b.sid);
    if (owner && inRing(owner, b.x, b.y, 20)) continue;
    b.growth = 0;
    b.broken = true;
    b.hp = 0;
  }
  // 住民の回収は止める。
  for (const r of g.residents) if (r.alive && r.task?.kind === 'salvage' && r.task.targetId === s.id) r.task = null;
  if (s.special === 'bridge') { g.world.breakBridge(); g.navDirty = true; }
  g.flowDirty = true;
  g.deeds.push({ kind: 'defiled', day: g.clock.day, site: s.id });
  g.addLog(`${s.name}が再び穢れた。弔われぬ死者が多すぎた。祭壇に、また主が戻った。`, 'bad', true);
  if (dist(s.x, s.y, g.knight.x, g.knight.y) < 2600) g.banner = { text: '再び穢れた', sub: `${s.name}に祭壇の主が戻った。亡骸を弔わなければ、浄化はまた失われる。`, t: 0 };
}

// ---- 夜明け：穢れの溜まりが減る・穢れが広がる・草が戻る ----

export function onDawn(g: Game): void {
  const day = g.clock.day;
  for (const s of g.world.sites) {
    const st = g.siteState[s.id];
    if (!s.purified || !st.taint) continue;
    st.taintDay ??= day;
    if (day - st.taintDay >= TAINT_DECAY_DAYS) {
      st.taint = Math.max(0, st.taint - 1);
      st.taintDay = day;
    }
  }
  updateBlight(g, true);
  ageScorches(g);
}

/** 穢れの広がりを一日進めて、地面に描く円を作り直す。step=false なら描く円だけ。 */
export function updateBlight(g: Game, step: boolean): void {
  const w = g.world;
  w.blights = [];
  // 生きている集落の柵の内側には、穢れは入らない（聖堂の灯が退ける）。
  const safe = g.settlements.filter((s) => !s.fallen).map((s) => ({ x: s.x, y: s.y, r: RING_R + 40 }));
  if (JSON.stringify(safe) !== JSON.stringify(w.blightSafe)) {
    for (const z of [...safe, ...w.blightSafe]) w.dirty(z.x, z.y, z.r);
    w.blightSafe = safe;
  }
  for (const s of w.sites) {
    const st = g.siteState[s.id];
    if (!st) continue;
    const prev = st.blight ?? s.r;
    let r = prev;
    if (step) r = s.purified ? Math.max(0, prev - BLIGHT_RECEDE) : Math.min(BLIGHT_MAX, Math.max(prev, s.r) + BLIGHT_STEP);
    st.blight = r;
    if (r !== prev) w.dirty(s.x, s.y, Math.max(r, prev) + 30);
    if (r > s.r * 0.6) w.blights.push({ x: s.x, y: s.y, r, site: s.id });
  }
}

/** 焦げ跡を残す（火葬の跡・壊れた建物）。 */
export function scorch(g: Game, x: number, y: number, r: number, regrow = false): void {
  const w = g.world;
  const near = w.scorches.find((o) => !o.regrow && !regrow && dist(o.x, o.y, x, y) < Math.max(o.r, r) * 0.6);
  if (near) { near.age = 0; near.r = Math.max(near.r, r); }
  else w.scorches.push({ x, y, r, age: 0, regrow: regrow || undefined });
  if (w.scorches.length > 120) w.scorches.shift();
  w.dirty(x, y, r);
}

function ageScorches(g: Game): void {
  const w = g.world;
  const wet = g.weather === 'rain' || g.weather === 'storm';
  const winter = seasonOf(g.clock.day) === 3;
  for (const s of w.scorches) {
    // 雨の日は早く、冬はほとんど戻らない。
    s.age += winter ? 0.25 : wet ? 2 : 1;
    w.dirty(s.x, s.y, s.r);
    if (s.age >= REGROW_DAYS && s.regrow) w.regreen(s.x, s.y, s.r + 8);
  }
  w.scorches = w.scorches.filter((s) => s.age < REGROW_DAYS);
}

/** 陥落した集落の跡を浄化した：灰に少しずつ緑が戻る。 */
export function startRegrow(g: Game, site: Site): void {
  const s = g.settlements.find((o) => o.fallen && o.ruinSiteId === site.id);
  if (!s) return;
  scorch(g, s.x, s.y, RING_R * 0.6, true);
}

// ---- 数字で進む集落の弔い ----

/** 遠くの集落：司祭（いなければ大人）が、亡骸を数字で弔う。 */
export function abstractRites(g: Game, s: Settlement, dt: number): void {
  if (g.night) return;
  const list = corpsesOf(g, s);
  if (!list.length) return;
  const adults = g.rOf(s).filter((r) => r.age >= 15);
  const priests = adults.filter((r) => r.job === 'priest').length;
  if (!adults.length) return;
  const c = list[0];
  c.work = (c.work ?? 0) + dt * (priests ? priests : 0.5);
  if (c.work >= ABSTRACT_RITE) {
    if (!finishRite(g, s, c, null)) c.work = ABSTRACT_RITE;
  }
}

// ---- 墓碑 ----

/** 墓碑の一行（「エルザ　畑を耕した人　12日目　屍者に襲われて」）。 */
export function epitaph(g: Game, id: number): string {
  if (id === -1) {
    const mk = g.world.history.knights.find((k) => k.fate === 'missing');
    return mk ? `${mk.title}${mk.name}　${g.world.history.towns.find((t) => t.id === mk.town)?.name ?? ''}の騎士　長い放浪の果てに` : '名もない騎士';
  }
  const r = g.resident(id);
  if (!r) return '名の消えた墓';
  return `${r.name}　${WORK_OF[r.age < 15 ? 'child' : r.job] ?? personLabel(r.age, r.job, r.sex)}　${r.deathDay ?? '?'}日目　${softCause(r.deathCause ?? '')}`;
}

const WORK_OF: Record<string, string> = {
  farmer: '畑を耕した人', gatherer: '木と石を運んだ人', hunter: '森で獣を追った人', carpenter: '柵と家を建てた人', blacksmith: '炉の火を守った人',
  priest: '死者を弔った人', watchman: '門を守った人', none: '村に生きた人', child: '幼くして',
};

function softCause(c: string): string {
  if (!c) return '';
  if (c.includes('屍者')) return '屍者に襲われて';
  if (c.includes('骸骨')) return '骸骨兵に斬られて';
  if (c.includes('死霊')) return '死霊に命を啜られて';
  if (c.includes('感染')) return '感染に蝕まれて';
  if (c.includes('持ち場')) return '持ち場を守って';
  if (c.includes('飢え')) return '飢えて';
  if (c.includes('老衰')) return '天寿を全うして';
  if (c.includes('旅')) return '旅の途中で';
  return c;
}

/** 亡骸の行く末を一言で（手帳・骨を調べた時）。 */
export function restText(g: Game, r: Resident): string {
  const s = g.settlement(r.restSid);
  switch (r.rest) {
    case 'buried': return `${s ? s.name + 'の' : ''}墓地に眠る。`;
    case 'burned': return `荼毘に付され、${s ? s.name + 'の' : ''}灰の碑に名が刻まれた。`;
    case 'slain': return '屍者となり、騎士に討たれた。';
    case 'risen': return '弔われず、屍者となって起き上がった。';
    default: return g.corpses.some((c) => c.rid === r.id) ? 'まだ弔われていない。' : '';
  }
}

// ---- 行方知れずの騎士（設計書 §19） ----

/** 弔った：結末の記録と報い。 */
function missingLaidToRest(g: Game, s: Settlement): void {
  const h = g.world.history;
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (!mk || g.missingRest) return;
  g.missingRest = true;
  const tn = h.towns.find((t) => t.id === mk.town)?.name ?? '町';
  const text = mk.end === 'risen'
    ? `${mk.title}${mk.name}は、${tn}を発ってから${h.yearsAgo - 1}年あまり、最期の野営地のまわりを彷徨っていた。騎士に討たれ、ようやく${s.name}の墓地に眠った。欠けた鞘の主の盾は、討った者が受け継いだ。`
    : `${mk.title}${mk.name}は、${h.originName}の祭壇を己の刃で抑えたまま息絶えていた。亡骸は${s.name}に運ばれ、弔われた。死者の勢いは、また少し衰えた。`;
  g.extraLore.push({ id: 'missing:end', title: `騎士${mk.name}の最期`, text });
  reveal(g, 'missing:end');
  g.deeds.push({ kind: 'missing', day: g.clock.day, sid: s.id });
  g.addLog(`行方知れずだった騎士${mk.name}を、${s.name}で弔った。`, 'good', true);
  g.banner = { text: `騎士${mk.name}の弔い`, sub: mk.end === 'risen' ? '長い放浪は終わった。盾を受け継いだ。' : '祭壇を抑え続けた騎士は、ようやく眠った。死者の勢いがまた少し衰える。', t: 0 };
  if (mk.end === 'risen') grantRelic(g, 'lostshield');
  void relicName;
}

/** 行方知れずの騎士の亡骸を置く（屍騎士を討った時・出どころを浄化した時）。 */
export function addKnightCorpse(g: Game, x: number, y: number): void {
  if (g.missingRest || g.corpses.some((c) => c.knight)) return;
  // 起き上がった騎士は翌晩また野営地で起き上がる。出どころの騎士は、もう起き上がらない。
  const mk = g.world.history.knights.find((k) => k.fate === 'missing');
  g.corpses.push({ id: g.id(), rid: -1, x, y, sid: -1, riseDay: mk?.end === 'risen' ? g.clock.day + 1 : 1e9, knight: true });
}

/** 一日のうちに、集落の死者がどれだけ弔われずに残っているか（手帳・掲示板の一言）。 */
export function unburiedText(g: Game, s: Settlement): string {
  const n = corpsesOf(g, s).length;
  if (!n) return '';
  const slots = freeSlots(g, s);
  return `弔いを待つ亡骸 ${n}（墓地の空き ${slots}・木材 ${Math.floor(s.stock.wood)}）`;
}

/** 墓地・灰の碑を調べた時の本文。 */
export function graveBody(g: Game, b: Building): string[] {
  if (b.type === 'ashstele') {
    const names = (b.names ?? []).map((id) => (id === -1 ? epitaph(g, -1).split('　')[0] : g.resident(id)?.name ?? '')).filter(Boolean);
    return [BUILD_DEFS.ashstele.desc, names.length ? `刻まれた名：${names.join('、')}` : 'まだ名は刻まれていない。'];
  }
  const out = [BUILD_DEFS.graveplot.desc, `区画：${(b.graves ?? []).length}/${GRAVE_SLOTS}`];
  for (const id of b.graves ?? []) out.push(`† ${epitaph(g, id)}`);
  if (!(b.graves ?? []).length) out.push('まだ誰も眠っていない。');
  return out;
}

/** 起き上がった住民の名札。 */
export function risenName(g: Game, rid: number | undefined): string | null {
  if (rid == null) return null;
  const r = g.resident(rid);
  return r ? `屍者となった${r.name}` : null;
}

/** 住民の仕事の名（墓碑の言葉に使う）。 */
export function jobWord(r: Resident): string {
  return JOB_NAMES[r.job] || personLabel(r.age, r.job, r.sex);
}

/** 沼の水たまりの近くか（溺れ屍が現れる所）。 */
export function swampy(g: Game, x: number, y: number): boolean {
  return g.world.biomeAt(x, y) === B_SWAMP;
}

export { isStanding };
