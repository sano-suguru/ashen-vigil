import * as Eq from './equipment';
// 弔いと記憶（設計書 §19）。
//   - 死んだ住民は、死んだ場所に亡骸として残る。弔わなければ、死んだ後の最初の夜明けを越えた次の夕暮れに起き上がる。
//   - 司祭（いなければ大人が火葬だけ）が埋葬（墓地の区画）か火葬（木材 10）で弔う。感染で死んだ人は必ず火葬。
//   - 弔われずに起き上がった死者は、近くの場所の穢れを増やす。浄化した場所の穢れが祭壇の境目に戻ると、再び穢れる（§20）。
//   - 噛まれた住民は 4 割で感染し、3 日目の夕暮れに死んで、その夜のうちに起き上がる。司祭と薬草で治る。
//   - 浄化していない祭壇の周りは日ごとに黒く広がり（穢れの広がり）、浄化すると引いていく。
//   - 焦げた地面（火葬の跡・壊れた建物・陥落した集落の荒れた跡）は、日がたつと草が戻る。
import { USTATS } from './undead';
import type { Game } from './game';
import type { Corpse, Resident, Settlement, Building, Site, DeedHero } from './types';
import { dist } from '../core/math';
import { BUILD_DEFS, GRAVE_SLOTS, isStanding, isHall } from './buildings';
import { RING_R, RAID_RANGE } from './constants';
import { REGROW_DAYS as REGROW_DAYS_, SCORCH_REACH as SCORCH_REACH_, RAGGED_OUT as RAGGED_OUT_, BLIGHT_REACH as BLIGHT_REACH_, SAFE_OUT as SAFE_OUT_, WITHER_FAR as WITHER_FAR_ } from '../world/world';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const REGROW_DAYS = REGROW_DAYS_, SCORCH_REACH = SCORCH_REACH_, RAGGED_OUT = RAGGED_OUT_, BLIGHT_REACH = BLIGHT_REACH_, SAFE_OUT = SAFE_OUT_, WITHER_FAR = WITHER_FAR_;
import { JOB_NAMES, personLabel } from './lines';
import { seasonOf } from './time';
import * as Village from './village';
import { chapelOf, nearestSettlement } from './settlement';
import { landR } from './ring';
import { relicName, grantRelic } from './expedition';
import { reveal } from './lore';
import * as Hero from './hero';
import { laidCorpse } from './body';
import * as Jobs from './jobs';
import { whereIs } from './whereabouts';
import { B_SWAMP } from '../world/terrain';
import * as Miasma from './miasma';
import { fullName } from './kin';
import { tally } from './tally';
import { townLabel } from '../world/history';
import * as Wx from './weather';
import { CHAPEL_GEAR } from './oath';

/** 歴史の町の呼び名（種類つき。見つからなければ空）。 */
function townOf(g: Game, id: number): string {
  const t = g.world.history.towns.find((o) => o.id === id);
  return t ? townLabel(t) : '';
}

/** 司祭が一人を弔うのにかかる秒（司祭がいなければ倍）。 */
export const RITE_SECONDS = 8;
/** 弔われなかった亡骸が、地に伏せたままうごめいてから立ち上がるまでの秒。 */
export const RISE_SECONDS = 2;
/** 火葬に使う木材。 */
export const BURN_WOOD = 10;
/** 屍者に傷を負わされた時に感染する確率。 */
export const INFECT_CHANCE = 0.4;
/** 数字で進める集落で、一人を弔うのにかかる秒（歩く手間の分だけ長い）。 */
const ABSTRACT_RITE = 30;

export type RiteKind = 'burial' | 'cremation';

// ---- 亡骸 ----

export function corpseOf(g: Game, id: number | null | undefined): Corpse | undefined {
  return id == null ? undefined : g.corpses.find((c) => c.id === id);
}

/** 亡骸の名前（行方知れずの騎士は「騎士◯◯」）。 */
export function corpseName(g: Game, c: Corpse): string {
  if (c.bones) return Miasma.boneName(g, { rid: c.rid, town: c.town });
  if (c.knight) {
    const mk = g.world.history.knights.find((k) => k.fate === 'missing');
    return mk ? `騎士${mk.name}` : '名もない騎士';
  }
  return g.resident(c.rid)?.name ?? '誰か';
}

/** 騎士が倒れた時に着けていた剣と鎧の段（NPC の騎士は体の物、主人公の騎士は主人公の物）。 */
function knightGear(g: Game, r: Resident): { sword: number; armor: number } | undefined {
  const n = g.npcs.find((o) => o.rid === r.id);
  const gear = n?.gear ?? (g.body.rid === r.id ? g.body.gear : undefined);
  return gear && { sword: gear.sword, armor: gear.armor };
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
    gear: r.job === 'knight' ? knightGear(g, r) : undefined,
  };
  g.corpses.push(c);
  return c;
}

/** 集落の、まだ弔われていない亡骸（弔う順：先に死んだ人から、同じなら聖堂に近い人から）。 */
export function corpsesOf(g: Game, s: Settlement): Corpse[] {
  const ch = chapelOf(g, s);
  const cx = ch?.x ?? s.x, cy = ch?.y ?? s.y;
  return g.corpses
    .filter((c) => c.sid === s.id && c.carrier !== BODY_CARRIER && dist(c.x, c.y, s.x, s.y) < RING_R + 520)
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

/** 亡骸に塩を撒いた瞬間：白い粒が散り、祈りの音がする（設計書 §41）。塩の輪は描画の側が c.kept を見て描く。 */
export function saltFx(g: Game, c: Corpse): void {
  for (let i = 0; i < 3; i++) g.addFx({ kind: 'chips', x: c.x, y: c.y, z: 6, life: 0.6, color: 'salt', angle: (i * Math.PI * 2) / 3 });
  g.play('heal', c.x, c.y, 0.3);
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

/** 墓地を最初から持たせる（世界の始まりの集落と、新しく開かれた集落）。 */
export function ensureGraveplot(g: Game, s: Settlement): void {
  if (s.fallen || s.holy || g.bOf(s).some((b) => b.type === 'graveplot')) return;
  const b = Village.plan(g, s, 'graveplot');
  if (b) { b.progress = 1; b.supplied = true; b.graves = []; if (g.clock.day > 1) b.builtDay = g.clock.day; }
}

/** 弔いを終える。できなければ false。 */
export function finishRite(g: Game, s: Settlement, c: Corpse, by: Resident | null): boolean {
  if (!g.corpses.includes(c)) return false;
  const priest = !!by && by.job === 'priest' || (!by && g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15));
  const kind = riteKind(g, s, c, priest);
  if (!kind) return false;
  const name = corpseName(g, c);
  const r = g.resident(c.rid);
  if (kind === 'burial') {
    const gp = freePlot(g, s)!;
    if (r) Eq.release(g, r, { x: gp.x, y: gp.y + gp.d / 2 + 6 });
    (gp.graves ??= []).push(c.knight ? -1 : c.bones && c.rid < 0 ? -2 : c.rid);
    // 土を盛る：土くれが跳ね、土埃が上がる。墓標は墓地の描画に立つ（設計書 §41）。
    for (let i = 0; i < 3; i++) g.addFx({ kind: 'chips', x: gp.x + (i - 1) * 6, y: gp.y + 2, z: 1, life: 0.6, color: 'soil', angle: i * 2.1 });
    g.addFx({ kind: 'dust', x: gp.x, y: gp.y + 2, z: 1, life: 1.2 });
    g.play('hoe', gp.x, gp.y, 0.5);
  } else {
    s.stock.wood -= BURN_WOOD;
    let st = ashStele(g, s);
    if (!st) {
      st = Village.plan(g, s, 'ashstele') ?? undefined;
      if (st) { st.progress = 1; st.supplied = true; st.builtDay = g.clock.day; } // 世界の始まりにはなかった物（これまでの早送りで、建った日から見せる）
    }
    if (st) (st.names ??= []).push(c.knight ? -1 : c.bones && c.rid < 0 ? -2 : c.rid);
    const p = riteSpot(g, s, 'cremation');
    if (r) Eq.release(g, r, p);
    scorch(g, p.x, p.y, 12);
    g.addFx({ kind: 'burn', x: p.x, y: p.y, z: 6, life: 1.6 });
    g.play('torch_swap', p.x, p.y, 0.6);
  }
  g.corpses = g.corpses.filter((o) => o !== c);
  tally(s, kind === 'burial' ? 'burials' : 'cremations');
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
  const where = s.id === g.homeSid ? '' : `${s.name}で、`;
  // 主人公が運んだ亡骸と騎士の弔いだけを年代記に残す。できごとには出さない（墓標と灰の碑で見える）。
  if (c.byBody || c.knight) g.addChronicle(`${where}${c.bones ? name : name + 'の亡骸'}を${kind === 'burial' ? '墓地に葬った' : '荼毘に付し、灰の碑に名を刻んだ'}。`, 'info');
  // 骨を弔えば、元の場所の穢れが減る（§20）。
  if (c.bones) Miasma.boneLaid(g, c.site, c.byBody ? Hero.heroCall(g) : by ? by.name : s.name + 'の者', c.byBody ? undefined : by?.id);
  if (c.byBody && r) g.deeds.push({ kind: 'buried', day: g.clock.day, rid: r.id, sid: s.id, hero: Hero.stamp(g) });
  if (c.byBody) Hero.mark(g, 'carried');
  if (c.knight) missingLaidToRest(g, s);
  if (g.detailed.has(s.id)) g.play('heal', c.x, c.y, 0.4);
  // 主人公とつながりのある人の弔いにだけ、哀歌を鳴らす（ふつうの住民には鳴らさない。§35）。
  if (r && g.detailed.has(s.id) && !g.flowing && !g.resting && !g.lifeOver && Hero.tiedToHero(g, r)) g.music.push('lament');
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'funeral', kind, actor: by?.id, target: c.rid, x: c.x, y: c.y, sid: s.id, abstract: by == null });
  return true;
}

// ---- 主人公が担ぐ ----

/** 亡骸の carrier に入れる、主人公が運んでいることを示す特別な値（住民 ID の代わり）。 */
export const BODY_CARRIER = -2;

/** 亡骸を担ぐ。担げなければ理由を返す。 */
export function shoulder(g: Game, c: Corpse): string | null {
  const k = g.body;
  if (k.corpse != null) return 'もう一人を担いでいる。';
  if (c.carrier != null && c.carrier !== BODY_CARRIER) return null;
  k.corpse = c.id;
  c.carrier = BODY_CARRIER;
  c.staged = false;
  c.work = 0;
  g.play('pick_up', c.x, c.y);
  return null;
}

/** 担いでいる亡骸を下ろす。集落の輪の中なら、その集落の弔いの場へ。 */
export function lowerCorpse(g: Game, s?: Settlement): string {
  const k = g.body;
  const c = corpseOf(g, k.corpse);
  k.corpse = null;
  if (!c) return '';
  c.carrier = undefined;
  c.x = k.x + 4;
  c.y = k.y + 4;
  if (s && !s.fallen) {
    c.sid = s.id;
    c.byBody = true;
    const kind = riteKind(g, s, c, g.rOf(s).some((r) => r.job === 'priest' && r.age >= 15)) ?? 'burial';
    const p = riteSpot(g, s, kind);
    c.x = p.x; c.y = p.y;
    c.staged = true;
    const name = corpseName(g, c);
    return `${name}の亡骸を下ろした。${s.name}の${g.rOf(s).some((r) => r.job === 'priest') ? '司祭' : '者たち'}が弔うだろう。`;
  }
  return `${corpseName(g, c)}の亡骸を下ろした。`;
}

/** 毎 tick：運ばれている亡骸を運び手に付いて動かす。 */
export function update(g: Game): void {
  const k = g.body;
  for (const c of g.corpses) {
    if (c.carrier == null) continue;
    if (c.carrier === BODY_CARRIER) {
      if (k.dead || k.corpse !== c.id) { c.carrier = undefined; if (k.corpse === c.id) k.corpse = null; continue; }
      const at = laidCorpse(k) ?? k;
      c.x = at.x; c.y = at.y;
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
  for (const c of g.corpses) if (c.carrier != null && c.carrier !== BODY_CARRIER) c.carrier = undefined;
  for (const c of [...g.corpses]) if (c.riseDay <= day) rise(g, c);
}

/** 亡骸が起き上がる（その人の姿と名前のまま）。 */
export function rise(g: Game, c: Corpse): void {
  g.corpses = g.corpses.filter((o) => o !== c);
  if (g.body.corpse === c.id) g.body.corpse = null;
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
  // 騎士は、授かった剣と鎧を着けたまま屍騎士となって起き上がる。早く弔わないと、強い敵が生まれる。
  const knight = r.job === 'knight';
  const as = knight ? '屍騎士' : '屍者';
  for (const id of [r.spouseId, ...r.children, ...r.parents]) {
    const o = g.resident(id);
    if (o && o.alive) g.note(o, `${r.name}が${as}となって起き上がった。`);
  }
  const where = s ? (s.id === g.homeSid ? '' : `${s.name}で、`) : '';
  const near = dist(c.x, c.y, g.body.x, g.body.y) < 1100 || (!!s && g.detailed.has(s.id));
  const text = `${where}弔われなかった${r.name}が、${as}となって起き上がった。`;
  if (near || s?.id === g.homeSid) g.addLog(text, 'bad', true);
  else g.addChronicle(text, 'bad');
  g.deeds.push({ kind: 'risen', day: g.clock.day, rid: r.id, sid: s?.id });
  Miasma.onRise(g, c.x, c.y);
  // 襲う集落：その人の集落（落ちていれば一番近い集落）。
  const target = s && !s.fallen ? s : nearestSettlement(g, c.x, c.y, (o) => !o.fallen && dist(o.x, o.y, c.x, c.y) < RAID_RANGE);
  const power = knight ? USTATS.deadknight.cost : RISEN_POWER; // 屍騎士は、屍騎士一体の重みで襲撃を強める
  if (near) {
    const u = g.spawnUndead(knight ? 'deadknight' : 'zombie', c.x, c.y, -1);
    u.rid = r.id;
    if (knight) u.gear = { ...(c.gear ?? CHAPEL_GEAR) };
    u.sid = target?.id ?? -1;
    // 見張りだった者は少し手強い。
    if (r.job === 'watchman' && r.age >= 15) { u.maxHp = u.hp = Math.round(u.maxHp * 1.25); u.power = 1.15; }
    // 数字で進むようになったら（畳む時に）、遠くで起き上がった時と同じだけその夜の襲撃を強める（§44）。
    //   一人ずつ動かす間は襲撃の枠に入れない（波の割り振りを変えない）。
    u.adds = power;
    // 亡骸の伏せた姿のまま、うごめいてから立ち上がる（荷車から降ろされた亡骸と同じ見せ方）。
    u.rising = true;
    u.staggerT = RISE_SECONDS;
    g.addFx({ kind: 'dust', x: c.x, y: c.y, z: 2, life: 0.8 });
    g.addFx({ kind: 'text', x: c.x, y: c.y, z: 34, life: 2, text: `${as}となった${r.name}`, color: '#b8c890' });
    g.play('undead_groan', c.x, c.y, 1);
  } else {
    // 数字で進む所：その夜の襲撃が強まり、朝には骨だけが残る。
    if (target?.raid) target.raid.budget += power;
    addRemains(g, r.id, c.x, c.y);
  }
}

/** 弔われずに起き上がった屍者一体が、その夜の襲撃に足す強さ。 */
const RISEN_POWER = 2;

/** 骨を残す（調べると名前が分かる）。 */
export function addRemains(g: Game, rid: number, x: number, y: number): void {
  g.remains.push({ id: g.id(), rid, x, y, site: Miasma.siteOfPoint(g, x, y)?.id });
  if (g.remains.length > 160) {
    const i = g.remains.findIndex(b => !b.head && !g.resident(b.rid)?.outfit); // 杭に晒された首は首切り役人の目なので消さない（設計書 §51）
    if (i >= 0) g.remains.splice(i, 1);
  }
}

// ---- 感染 ----

/**
 * 屍者に傷を負わされた。何も着ていなければ 4 割で感染する。鎧を着ていれば、牙が肌まで通りにくく、
 * 受ける傷の減り（take）に合わせて確率が下がる（板金鎧で半分の 2 割）。盾で受けた一撃は噛まれていないので感染しない（body.ts）。
 */
export function maybeInfect(g: Game, r: Resident, take = 1): void {
  if (!r.alive || r.infectedDay != null) return;
  if (!g.rng.chance(infectChance(take))) return;
  infect(g, r);
}

/** 鎧の受ける傷の倍率 take（1 は何も着ていない）から、噛まれて感染する確率。take 0.65（板金鎧）で半分になり、それより下がらない。 */
export function infectChance(take = 1): number {
  return INFECT_CHANCE * Math.max(0.5, Math.min(1, 1 - (1 - take) / 0.7));
}

export function infect(g: Game, r: Resident): void {
  r.infectedDay = g.clock.day;
  g.note(r, '屍者に噛まれ、傷が黒ずみはじめた。');
  const s = g.settlement(r.sid);
  g.report(s, `${s && s.id !== g.homeSid ? s.name + 'の' : ''}${r.name}が噛まれ、感染した。三日目の夕暮れまでに司祭が治さなければ、死んで起き上がる。`, 'bad');
}

/** 感染の残り日数（今日を含めて、夕暮れが何回来たら死ぬか）。 */
export function infectionLeft(g: Game, r: Resident): number {
  return r.infectedDay == null ? 0 : r.infectedDay + 2 - g.clock.day + 1;
}

/** 司祭が感染を診る。薬草があれば治り、なければ一日だけ延びる（一度の感染につき一度だけ）。 */
export function treatInfection(g: Game, s: Settlement, r: Resident, by: Resident | null): 'cured' | 'delayed' | 'none' {
  if (r.infectedDay == null) return 'none';
  // 薬師のいる集落では、薬草一つで二人を治せる（§26 G）。
  const cost = Jobs.herbCost(g, s);
  if (s.stock.herb >= cost) {
    s.stock.herb -= cost;
    r.infectedDay = undefined;
    tally(s, 'heals');
    r.treatedDay = undefined;
    g.note(r, `${by ? by.name : '司祭'}が薬草を煎じ、感染を治した。`);
    if (r.id === g.heroRid) Hero.mark(g, 'cured');
    // 傷に包帯を巻き、薬草の緑の湯気を見せる（§40）。
    if (g.detailed.has(s.id)) {
      g.bandaged.set(r.id, g.clock.day);
      const at = whereIs(g, r) ?? r; // 主人公・騎士は体の所
      g.addFx({ kind: 'herb', x: at.x, y: at.y, z: 10, life: 1.6 });
    }
    g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}${by ? by.name : '司祭'}が薬草で${r.name}の感染を治した。（薬草 -${cost}）`, 'good');
    return 'cured';
  }
  if (r.treatedDay != null) return 'none';
  r.treatedDay = g.clock.day;
  r.infectedDay += 1;
  g.note(r, '司祭の祈りで、黒ずみの広がりが一日遅れた。薬草があれば治るのだが。');
  g.report(s, `${r.name}の感染は、祈りで一日だけ遅れた。薬草がなければ治せない。`, 'bad');
  return 'delayed';
}

// ---- 再び穢れること ----

// ---- 夜明け：穢れが育つ・引く（§20）・草が戻る ----

export function onDawn(g: Game): void {
  Miasma.onDawn(g);
  updateBlight(g);
  ageScorches(g);
}

/** 地面に描く穢れの広がりを、場所ごとの穢れの数から作り直す（§20）。 */
export function updateBlight(g: Game, _step = false): void {
  const w = g.world;
  const drawn = new Set(w.blights.map((b) => b.site));
  w.blights = [];
  // 生きている集落の柵の内側には、穢れは入らない（聖堂の灯が退ける。灯のない祈りの場の村には入る。§55）。
  const safe = g.settlements.filter((s) => !s.fallen && (s.holy || g.bOf(s).some(isHall))).map((s) => ({ x: s.x, y: s.y, r: landR(s) + 40 }));
  if (JSON.stringify(safe) !== JSON.stringify(w.blightSafe)) {
    // 変わった所だけ焼き直す（縁は SAFE_OUT まで外へ揺れるので範囲が広く、変わらない集落まで焼き直すと重い）。
    const key = (z: { x: number; y: number; r: number }) => `${z.x},${z.y},${z.r}`;
    const now = new Set(safe.map(key)), was = new Set(w.blightSafe.map(key));
    for (const z of safe) if (!was.has(key(z))) w.dirty(z.x, z.y, z.r + SAFE_OUT);
    for (const z of w.blightSafe) if (!now.has(key(z))) w.dirty(z.x, z.y, z.r + SAFE_OUT);
    w.blightSafe = safe;
  }
  for (const s of w.sites) {
    const st = g.siteState[s.id];
    if (!st) continue;
    const prev = st.blight ?? s.r;
    const r = Math.round(Miasma.blightRadius(g, s));
    st.blight = r;
    // 縁は半径の BLIGHT_REACH 倍まで揺れ、その外に枯れかけた草（WITHER_FAR まで）が出るので、そこまで焼き直す。
    // 半径が変わらなくても、穢れが出た・消えた時は焼き直す（穢れがごく少ないと半径は場所の半径のまま）。
    const shown = Miasma.miasma(g, s) > 0;
    if (r !== prev || shown !== drawn.has(s.id)) w.dirty(s.x, s.y, Math.max(r, prev) * BLIGHT_REACH + WITHER_FAR);
    if (shown) w.blights.push({ x: s.x, y: s.y, r, site: s.id });
  }
}

/** 焦げ跡を残す（火葬の跡・壊れた建物）。 */
export function scorch(g: Game, x: number, y: number, r: number, regrow = false): void {
  const w = g.world;
  const near = w.scorches.find((o) => !o.regrow && !regrow && dist(o.x, o.y, x, y) < Math.max(o.r, r) * 0.6);
  if (near) { near.age = 0; near.r = Math.max(near.r, r); }
  else w.scorches.push({ x, y, r, age: 0, regrow: regrow || undefined });
  // 古い焦げ跡を捨てる時は、その跡も焼き直す（地面のテクスチャに残らないように）。
  if (w.scorches.length > 120) { const old = w.scorches.shift()!; w.dirty(old.x, old.y, old.r * SCORCH_REACH); }
  // 縁は半径の SCORCH_REACH 倍まで揺れるので、そこまで焼き直す。
  w.dirty(x, y, (near ? near.r : r) * SCORCH_REACH);
}

function ageScorches(g: Game): void {
  const w = g.world;
  const wet = Wx.wet(g) > 0.5; // 夜明けに一度だけ見るので、移る途中は多い方の天気で
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  for (const s of w.scorches) {
    // 雨の日は早く、冬はほとんど戻らない。
    s.age += winter ? 0.25 : wet ? 2 : 1;
    w.dirty(s.x, s.y, s.r * SCORCH_REACH);
    // 草が戻る焦げ跡は落ちた集落の跡で、荒れ地は同じ半径の、縁をぼかした円（world.burnSettlement）。揺れた縁のいちばん外まで戻す。
    if (s.age >= REGROW_DAYS && s.regrow) w.regreen(s.x, s.y, s.r * RAGGED_OUT + 8);
  }
  w.scorches = w.scorches.filter((s) => s.age < REGROW_DAYS);
}

/** 陥落した集落の跡を浄化した：荒れた跡に少しずつ緑が戻る。 */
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
  // 主人公は自分の体で弔うので、数字の働き手に数えない。時が流れる間は自分の集落で暮らしているので数える（life.ts の abstractTick と同じ）。
  const adults = g.rOf(s).filter((r) => r.age >= 15 && (r.id !== g.heroRid || g.flowing != null));
  const priests = adults.filter((r) => r.job === 'priest').length;
  if (!adults.length) return;
  const c = list[0];
  c.work = (c.work ?? 0) + dt * (priests ? priests : 0.5);
  if (c.work >= ABSTRACT_RITE) {
    if (!finishRite(g, s, c, null)) c.work = ABSTRACT_RITE;
  }
}

// ---- 墓碑 ----

/** 墓碑の一行（「粉挽きのエルザ　畑を耕した人　12日目　屍者に襲われて」）。 */
export function epitaph(g: Game, id: number): string {
  if (id === -2) return '名もない者たち　骨となって見つかり、ここに葬られた';
  if (id === -1) {
    const mk = g.world.history.knights.find((k) => k.fate === 'missing');
    return mk ? `${mk.title}${mk.name}　${townOf(g, mk.town)}の騎士　長い放浪の果てに` : '名もない騎士';
  }
  const r = g.resident(id);
  if (!r) return '名の消えた墓';
  return `${fullName(r)}　${(r.role && r.age >= 15 ? undefined : WORK_OF[r.age < 15 ? 'child' : r.job]) ?? personLabel(r.age, r.job, r.sex, r.role)}　${r.deathDay ?? '?'}日目　${softCause(r.deathCause ?? '')}`;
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

/** 起き上がった住民を討った主人公（記録が残っていれば。§31）。 */
export function slainBy(g: Game, r: Resident): DeedHero | undefined {
  return g.deeds.find((d) => d.kind === 'slain' && d.rid === r.id)?.hero;
}

/** 亡骸の行く末を一言で（手帳・骨を調べた時）。 */
export function restText(g: Game, r: Resident): string {
  const s = g.settlement(r.restSid);
  const as = r.job === 'knight' ? '屍騎士' : '屍者';
  switch (r.rest) {
    case 'buried': return `${s ? s.name + 'の' : ''}墓地に眠る。`;
    case 'burned': return `荼毘に付され、${s ? s.name + 'の' : ''}灰の碑に名が刻まれた。`;
    case 'slain': {
      const h = slainBy(g, r);
      return h ? `${as}となり、${h.knight ? '騎士' : ''}${h.name}に討たれた。` : `${as}となり、討たれた。`;
    }
    case 'risen': return `弔われず、${as}となって起き上がった。`;
    default: return g.corpses.some((c) => c.rid === r.id) ? 'まだ弔われていない。' : '';
  }
}

// ---- 行方知れずの騎士（設計書 §19） ----

/** 弔った：結末の記録と報酬。 */
function missingLaidToRest(g: Game, s: Settlement): void {
  const h = g.world.history;
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (!mk || g.missingRest) return;
  g.missingRest = true;
  const tn = h.towns.find((t) => t.id === mk.town)?.name ?? '町';
  const text = mk.end === 'risen'
    ? `${mk.title}${mk.name}は、${tn}を発ってから${h.yearsAgo - 1}年あまり、最期の野営地のまわりを彷徨っていた。${Hero.sworn(g) ? '騎士' : ''}${Hero.heroOf(g)?.name ?? ''}に討たれ、ようやく${s.name}の墓地に眠った。欠けた鞘の主の盾は、討った者が受け継いだ。`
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
export function addKnightCorpse(g: Game, x: number, y: number): boolean {
  if (g.missingRest || g.corpses.some((c) => c.knight)) return false;
  // 起き上がった騎士は翌晩また野営地で起き上がる。出どころの騎士は、もう起き上がらない。
  const mk = g.world.history.knights.find((k) => k.fate === 'missing');
  g.corpses.push({ id: g.id(), rid: -1, x, y, sid: -1, riseDay: mk?.end === 'risen' ? g.clock.day + 1 : 1e9, knight: true });
  return true;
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
    const nameOf = (id: number): string => {
      if (id === -1) return epitaph(g, -1).split('　')[0];
      if (id === -2) return '名もない者';
      const o = g.resident(id);
      return o ? fullName(o) : '';
    };
    const names = (b.names ?? []).map(nameOf).filter(Boolean);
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
  return r ? `${r.job === 'knight' ? '屍騎士' : '屍者'}となった${r.name}` : null;
}

/** 住民の仕事の名（墓碑の言葉に使う）。 */
export function jobWord(r: Resident): string {
  return (r.role ? '' : JOB_NAMES[r.job]) || personLabel(r.age, r.job, r.sex, r.role); // 聖都の住民は役目の名で
}

/** 沼の水たまりの近くか（溺れ屍が現れる所）。 */
export function swampy(g: Game, x: number, y: number): boolean {
  return g.world.biomeAt(x, y) === B_SWAMP;
}

export { isStanding };
