/**
 * 倒れ伏す・助け起こす（設計書 §45）。
 *
 * 体力が尽きた主人公と住民は、すぐには死なずにその場に倒れ伏す。起こされなければ血を流し尽くして死に、倒れている間に
 * また打たれても死ぬ。屍者は立っている者を先に狙い、そばに立っている味方がいなければ倒れた者を襲う（前線が持てば生き、
 * 崩れれば死ぬ）。倒れるたびに最大体力が減り、夜明けに戻る。
 * 住民が倒れるのは一人ずつ動かす集落だけ（数字で進める集落では、倒れている者は仲間に起こされたことにする）。
 */
import type { Game } from './game';
import type { Down, Resident, Undead } from './types';
import { dist as dist_, angleDiff as angleDiff_ } from '../core/math';
import { wallBetween as wallBetween_ } from '../world/nav';
import * as Hedge from './hedge';
import { dayLen } from './time';
import { DOWN_BLEED, DOWN_HERO_BLEED } from './constants';
import * as Watch from './watch';
import * as Height from './height';
import * as Residents from './residents';
import * as Body from './body';
import * as Hero from './hero';
import * as Funeral from './funeral';
import { outdoorsOf as outdoorsOf_, npcAfoot as npcAfoot_ } from './whereabouts';
import * as Wx from './weather';
import { lordDeathText, lordSiteNear } from './expedition';

// 毎フレーム使うのでローカル変数にコピーする（AGENTS.md）。
const dist = dist_, angleDiff = angleDiff_, wallBetween = wallBetween_, outdoorsOf = outdoorsOf_, npcAfoot = npcAfoot_;
const hits = Height.hits, W_FOOT = Height.W_FOOT, H_GROUND = Height.H_GROUND;

/**
 * bleed は住民が血を流し尽くすまでの秒、heroBleed は主人公の秒（前線が持っていれば、波の合間に誰かが届く長さ）。
 * raise はその場で傷を縛って起こす秒、raiseHp は起きた時の体力（最大の割合）、herbHp は薬草を使った時。
 * cut は倒れるたびに減る最大体力（割合）、minCap は最大体力の下限（割合）。
 * guardR は倒れた者を守る味方の近さ（この内に立つ味方がいれば屍者は倒れた者を狙わない）。
 * foeR は起こしに行かない、倒れた者のそばの敵の近さ。seeR は住民が倒れた者に気づいて起こしに行く遠さ、callR は助けを呼ばれた時。
 * crawl は主人公が這う速さ、drag は引きずる時の歩みの倍率、gap は血の跡を置く間隔。
 * stain は、動き出した所に血だまりを残すのに要る、そこに留まっていた秒（這い続ける間に血だまりを並べない）。
 */
export const DOWN = {
  bleed: DOWN_BLEED, heroBleed: DOWN_HERO_BLEED, raise: 3.5, raiseHp: 0.25, herbHp: 0.45, cut: 0.2, minCap: 0.3,
  guardR: 60, foeR: 55, seeR: 160, callR: 320, callT: 6, crawl: 9, drag: 0.45, gap: 5, stain: 1.5, tether: 12,
} as const;
/** 起こしに来ている者に入れる、主人公であることを示す特別な値。 */
export const HERO = -2;

/** 住民の最大体力（倒れて減った分を引く）。 */
export function capOf(r: Resident): number {
  return 100 - (r.cut ?? 0);
}
/** 主人公の最大体力（倒れて減った分を引く）。 */
export function bodyCap(g: Game): number {
  const k = g.body;
  return Math.max(1, k.maxHp - (k.cut ?? 0));
}

// ---- 血の跡 ----

/**
 * 引きずった跡・這った跡・倒れた所の血だまり（§45）。見せるだけの物で、保存しない。夜は消えず、朝の光の中で薄れる。
 * a は筋が進んだ向き、血だまりでは倒れていた体の向き（血は体に沿って広がる）。len は筋の、前の跡までの長さ。flow は、這い出す・引きずられて血だまりを離れた向き（血だまりがその向きへ尾を引く）。
 */
export interface Trail { x: number; y: number; a: number; kind: 'drag' | 'crawl' | 'pool'; size: number; alpha: number; len?: number; flow?: number }
const TRAIL_MAX = 600;

function addTrail(g: Game, t: Trail): void {
  g.trails.push(t);
  if (g.trails.length > TRAIL_MAX) g.trails.splice(0, g.trails.length - TRAIL_MAX);
}

/** 動いた者の足元に、前の跡から gap 以上離れていれば跡を一つ置く。last は前の跡を置いた所（動いた者ごとに持つ）。 */
function trailStep(g: Game, last: { x: number; y: number } | undefined, x: number, y: number, kind: 'drag' | 'crawl', size: number): { x: number; y: number } {
  if (last && dist(last.x, last.y, x, y) < DOWN.gap) return last;
  const a = last ? Math.atan2(y - last.y, x - last.x) : 0;
  if (last) addTrail(g, { x, y, a, kind, size, alpha: 1, len: Math.min(dist(last.x, last.y, x, y), DOWN.gap * 3) });
  return { x, y };
}
const trailLast = new WeakMap<object, { x: number; y: number }>();

/** 血の溜まっていた所に血だまりを残す（起きた・死んだ時と、そこから動いた時）。広がりはそこに留まっていた長さから。 */
function leavePool(g: Game, d: Down, flow?: number): void {
  addTrail(g, { x: d.pool.x, y: d.pool.y, a: d.pool.lie, kind: 'pool', size: poolSize(d.pool.t), alpha: 1, flow });
}
/** 一つ所に留まった秒で広がる血だまりの大きさ（1 で並の大きさ）。 */
export function poolSize(t: number): number {
  return Math.min(1.6, 0.4 + t / 40);
}
/** 倒れている者の足元に血が溜まる。溜まっていた所から離れたら、しばらく留まっていた所なら血だまりを残し、今いる所で溜まり直す。lie は今の体の向き（溜まり直す時に記録し、這う間に形が回らないように）。 */
function bleed(g: Game, d: Down, x: number, y: number, lie: number, dt: number): void {
  if (dist(d.pool.x, d.pool.y, x, y) >= DOWN.gap) {
    if (d.pool.t >= DOWN.stain) leavePool(g, d, Math.atan2(y - d.pool.y, x - d.pool.x));
    d.pool = { x, y, t: 0, lie };
  }
  d.pool.t += dt;
}

// ---- 倒れる ----

/** 住民が、体力が尽きた時に死なずに倒れ伏すか。 */
export function canFall(g: Game, r: Resident, by: string): boolean {
  return r.alive && !r.down && r.age >= 15 && r.inside == null && r.sid >= 0 && !r.trip && r.job !== 'knight'
    && by !== 'wraith' && r.id !== g.heroRid && g.detailed.has(r.sid) && !g.flowing;
}

const FALL_CRY = ['うっ…！', 'ぐあっ…', 'やられた…！', '足が…！', 'まだ…', ''];
const WEAK_CRY = ['助けてくれ…', '誰か…', 'ここだ…', '置いて行かないでくれ…', '…', '血が…止まらない…'];

/** 主に倒されたなら、その主の場所の ID（死因を、倒れた後に動かされても倒された場所で言うため）。 */
function lordSiteAt(g: Game, by: string, x: number, y: number): number | undefined {
  return by === 'sourcelord' ? lordSiteNear(g, x, y)?.id : undefined;
}

/** 住民が倒れ伏す（体力が尽きた）。最大体力を減らし、狙っていた屍者は狙い直す。 */
export function fall(g: Game, r: Resident, by: string): void {
  Watch.dropResident(g, r); // 高い所で倒れた者は、登り口に落ちる
  r.hp = 0;
  r.cut = Math.min(100 * (1 - DOWN.minCap), (r.cut ?? 0) + 100 * DOWN.cut);
  g.setResidentDown(r, { t: DOWN.bleed, by, lordSite: lordSiteAt(g, by, r.x, r.y), raise: 0, since: 0, pool: { x: r.x, y: r.y, t: 0, lie: r.heading }, cryT: g.rng.range(4, 8) });
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'residentDown', actor: r.id, kind: by, sid: r.sid, x: r.x, y: r.y });
  trailLast.delete(r); // 前に倒れた時の跡から筋をつながない
  r.task = null;
  r.attackT = 0;
  r.moving = false;
  r.state = 'idle';
  const line = Watch.drawLine(g, 'fall', FALL_CRY);
  if (line) { r.sayText = line; r.sayT = 2.5; }
  untarget(g, 'resident', r.id);
  if (dist(r.x, r.y, g.body.x, g.body.y) < 400) g.addLog(`${r.name}が倒れた。まだ息がある。`, 'info');
}

/** 主人公が倒れ伏すか（倒れたまま待つ間がある）。高い所・建物の中・時が流れる間は倒れない。 */
export function bodyCanFall(g: Game): boolean {
  const k = g.body;
  return !k.dead && !k.down && k.inside == null && !g.flowing && !!Hero.heroOf(g)?.alive;
}

/** 主人公が倒れ伏す。 */
export function bodyFall(g: Game, by: string): void {
  const k = g.body;
  Watch.dropHero(g);
  k.hp = 0;
  k.cut = Math.min(k.maxHp * (1 - DOWN.minCap), (k.cut ?? 0) + k.maxHp * DOWN.cut);
  k.down = { t: DOWN.heroBleed, by, lordSite: lordSiteAt(g, by, k.x, k.y), raise: 0, since: 0, pool: { x: k.x, y: k.y, t: 0, lie: k.facing }, callT: 0 };
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'down', actor: g.heroRid, kind: by, sid: Hero.heroOf(g)?.sid, x: k.x, y: k.y });
  trailLast.delete(k); // 前に倒れた時の跡から筋をつながない
  k.action = 'none';
  k.actionT = 0;
  k.blocking = false;
  k.parryT = 0;
  k.channel = null;
  k.grip = null;
  k.binding = false;
  k.moving = false;
  // 担いでいた亡骸は、倒れた所に落ちる（倒れたまま担いで這わない）。
  if (k.corpse != null) Funeral.lowerCorpse(g);
  untarget(g, 'body', -1);
  g.addLog('倒れた。血が流れていく。誰かが来てくれれば……', 'bad');
  g.play('hurt', k.x, k.y, 1.2);
}

/** 狙っていた屍者に狙い直させる（倒れた者は、そばに味方が立っていれば狙われない）。 */
function untarget(g: Game, kind: Undead['targetKind'], id: number): void {
  for (const u of g.undead) if (u.targetKind === kind && (kind === 'body' || u.targetId === id)) { u.targetKind = 'none'; u.attackT = 0; u.winding = false; }
}

// ---- 起きる ----

/** 倒れた住民が起きる（助け起こされた）。by は起こした者（主人公なら HERO）。herb は薬草を使ったか。 */
export function raise(g: Game, r: Resident, by: number, herb = false): void {
  const d = r.down;
  if (!d) return;
  leavePool(g, d);
  g.setResidentDown(r, undefined);
  r.hp = Math.min(capOf(r), 100 * (herb ? DOWN.herbHp : DOWN.raiseHp));
  r.hurtT = 0;
  const who = by === HERO ? Hero.heroOf(g) : g.resident(by);
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'rescue', actor: who?.id, target: r.id, x: r.x, y: r.y });
  if (who) {
    g.note(r, `夜の戦いで倒れ、${who.name}に助け起こされた。`);
    g.note(who, `倒れた${r.name}を助け起こした。`);
    r.sayText = Watch.drawLine(g, 'thanks', ['すまない…', '助かった…', '恩に着る', 'まだ戦える…', 'ありがとう…']) || 'すまない…';
    r.sayT = 3;
  }
  g.play('heal', r.x, r.y, 0.6);
}

/** 倒れた主人公が起きる（住民に助け起こされた）。 */
export function bodyRaise(g: Game, by: Resident): void {
  const k = g.body;
  const d = k.down;
  if (!d) return;
  leavePool(g, d);
  k.down = undefined;
  k.hp = Math.min(bodyCap(g), k.maxHp * DOWN.raiseHp);
  k.invulnT = 1;
  k.action = 'none';
  const hr = Hero.heroOf(g);
  if (hr) {
    g.note(hr, `倒れたところを、${by.name}に助け起こされた。`);
    g.note(by, `倒れた${hr.name}を助け起こした。`);
  }
  g.addLog(`${by.name}に助け起こされた。`, 'info', true);
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'rescue', actor: by.id, target: g.heroRid, x: k.x, y: k.y });
  by.sayText = Watch.drawLine(g, 'raiseHero', ['立てるか！', 'しっかりしろ！', 'まだ死ぬな！', '掴まれ、起こすぞ！', '目を開けろ！']) || '立てるか！';
  by.sayT = 3;
  g.play('heal', k.x, k.y, 0.8);
}

/** 主人公の死（倒れたまま血を流し尽くした・倒れている間に打たれた）。 */
function bodyDies(g: Game, cause: string): void {
  const k = g.body;
  if (k.down) leavePool(g, k.down);
  k.down = undefined;
  Body.heroDies(g, cause);
}

/** 住民の死（倒れたまま）。 */
function residentDies(g: Game, r: Resident, cause: string): void {
  if (r.down) leavePool(g, r.down);
  g.setResidentDown(r, undefined);
  Residents.die(g, r, cause, false, true); // 倒れ伏したのは敵に打たれたから
}

const DEATH_OF: Record<string, string> = {
  zombie: '屍者に襲われた', skeleton: '骸骨兵に斬られた', deadknight: '屍騎士に斬られた', crow: '屍喰い鴉につつかれた',
  worm: '背骨の長虫に噛まれた', tree: '穢れの樹の根に貫かれた', beetle: '墓虫に食われた', armor: '空の鎧に斬られた', werewolf: '獣に裂かれた',
  wraith: '死霊に命を啜られた',
  // 主（sourcelord）に打ち倒された時は、場所と主の名前で言う（lordDeathText）。
};
/**
 * 倒れたまま死んだ時の死因。bled は血を流し尽くした（倒れている間に打たれたのは、ふつうの死因のまま）。
 * 主に倒された者が引きずられ・這って場所を離れても、倒した主の場所で言う（d.lordSite）。
 */
export function causeOf(g: Game, by: string, bled: boolean, d: Down | undefined, x: number, y: number): string {
  const lordSite = bled && d?.lordSite != null ? g.world.sites[d.lordSite] : undefined;
  const first = by === 'sourcelord' ? lordDeathText(g, lordSite ?? lordSiteNear(g, x, y)) : DEATH_OF[by] ?? '倒れた';
  return bled ? `${first}。倒れたまま、血を流し尽くした` : first;
}

/** 倒れている者が、また打たれた（死ぬ）。by はとどめを刺した者（死因はそれで言う）。 */
export function struckDown(g: Game, r: Resident, by = r.down?.by ?? 'zombie'): void {
  residentDies(g, r, causeOf(g, by, false, r.down, r.x, r.y));
}
export function bodyStruckDown(g: Game, by = g.body.down?.by ?? 'zombie'): void {
  bodyDies(g, causeOf(g, by, false, g.body.down, g.body.x, g.body.y));
}

// ---- 毎フレーム ----

/** 倒れた者のそばに立っている味方（地面に立つ大人の住民・騎士・主人公）がいるか。屍者はその間、倒れた者を狙わない。 */
function guarded(g: Game, x: number, y: number, self: number): boolean {
  const R = DOWN.guardR;
  for (const o of g.residents) {
    if (o.id === self || !o.alive || o.down || o.age < 15 || o.trip || o.id === g.heroRid) continue;
    const at = outdoorsOf(g, o); // 騎士は体の所（whereabouts.ts）
    if (!at || Math.abs(at.x - x) > R || Math.abs(at.y - y) > R || dist(at.x, at.y, x, y) > R || g.watchPerch.has(o.id)) continue;
    if (!wallBetween(g.world, at.x, at.y, x, y)) return true;
  }
  const k = g.body;
  return self !== HERO && !k.dead && !k.down && k.inside == null && Height.bodyLevel(g) === H_GROUND && dist(k.x, k.y, x, y) <= R && !wallBetween(g.world, k.x, k.y, x, y);
}

/** 屍者などが近くにいるか（起こしに行かない・手当てを止める）。 */
export function foeAt(g: Game, x: number, y: number, R: number = DOWN.foeR): boolean {
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || u.hp <= 0 || u.kind === 'crow' || u.hang || u.lurk) continue;
    if (Math.abs(u.x - x) < R && Math.abs(u.y - y) < R && dist(u.x, u.y, x, y) < R) return true;
  }
  return false;
}

/** 倒れた者の血・守り・呼ぶ声と、血の跡の薄れ、「後ろだ！」、囲まれた主人公（Game.update から）。 */
export function update(g: Game, dt: number): void {
  for (const r of g.downedResidents) {
    const d = r.down;
    if (!d) continue;
    if (!r.alive) { g.setResidentDown(r, undefined); continue; }
    // 数字で進める集落（主人公が離れた・時が流れる）では、倒れている者は仲間に起こされたことにする。
    if (!g.detailed.has(r.sid) || g.flowing) { g.setResidentDown(r, undefined); r.hp = Math.min(capOf(r), 100 * DOWN.raiseHp); continue; }
    d.since += dt;
    bleed(g, d, r.x, r.y, r.heading, dt);
    d.t -= dt;
    if (d.t <= 0) { residentDies(g, r, causeOf(g, d.by, true, d, r.x, r.y)); continue; }
    d.safe = guarded(g, r.x, r.y, r.id);
    dropClaim(g, d, r.x, r.y, dt);
    if (d.who === HERO && g.body.grip !== r.id) d.who = undefined;
    // 弱く助けを呼ぶ（起こされている間は呼ばない）。
    if (d.who == null && (d.cryT = (d.cryT ?? 6) - dt) <= 0) {
      d.cryT = g.rng.range(7, 12);
      const line = Watch.drawLine(g, 'weak', WEAK_CRY);
      if (line) { r.sayText = line; r.sayT = 2.5; }
    }
  }
  const k = g.body;
  if (k.down) { k.down.safe = guarded(g, k.x, k.y, HERO); dropClaim(g, k.down, k.x, k.y, dt); }
  fadeTrails(g, dt);
  warnHero(g, dt);
  beset(g);
}

/**
 * 起こしに来ている住民が、向かうのをやめた（敵に寄られて戦い始めた・退いた・倒れた・離れた）なら、印を外して、ほかの者が来られるようにする。
 * 向かっている間は、住民が毎フレーム claimT を満たし直す（residents.ts の rescue）。
 */
function dropClaim(g: Game, d: Down, x: number, y: number, dt: number): void {
  if (d.tendT) d.tendT = Math.max(0, d.tendT - dt);
  if (d.who == null || d.who === HERO) return;
  d.claimT = (d.claimT ?? 0) - dt;
  const w = g.resident(d.who);
  if (d.claimT <= 0 || !w || !w.alive || w.down || w.inside != null || dist(w.x, w.y, x, y) > DOWN.seeR + 40) { d.who = undefined; d.raise = 0; d.tendT = 0; }
}

/** 起こしに来ている住民の印を、この先 CLAIM 秒は保つ（向かっている・縛っている間、毎フレーム呼ぶ）。 */
const CLAIM = 0.5;
export function claim(d: Down, rid: number): void {
  d.who = rid;
  d.claimT = CLAIM;
}

/** 血の跡：夜のうちは消さず、朝の光の中で薄れて昼のうちに消える。雨の日は早く流れる。 */
function fadeTrails(g: Game, dt: number): void {
  if (!g.trails.length || g.night) return;
  const wet = 1 + 1.5 * Wx.wet(g); // 降り始めは、前の天気との間（§49）
  const rate = (dt * wet) / (dayLen(g.cal, g.clock.day) * 0.45);
  let n = 0;
  for (const t of g.trails) { t.alpha -= rate; if (t.alpha > 0) g.trails[n++] = t; }
  g.trails.length = n;
}

// ---- 主人公の体（body.ts から） ----

/** 倒れている主人公：血が流れ、這い、呼ぶ。打つ・守る・避けることはできない。 */
export function bodyUpdate(g: Game, dt: number, mx: number, my: number): void {
  const k = g.body;
  const d = k.down!;
  d.since += dt;
  bleed(g, d, k.x, k.y, k.facing, dt);
  d.t -= dt;
  if (d.callT > 0) d.callT = Math.max(0, d.callT - dt);
  if (d.t <= 0) { bodyDies(g, causeOf(g, d.by, true, d, k.x, k.y)); return; }
  k.moving = false;
  const len = Math.hypot(mx, my);
  // 傷を縛られている間は這わない（手当てを受ける）。向かってくる者を待つ間は這える。
  if (len > 0.01 && !(d.tendT ?? 0)) {
    const sp = DOWN.crawl * g.world.walkMul(k.x, k.y);
    k.moving = Body.moveFriendly(g, k, (mx / Math.max(1, len)) * sp * dt, (my / Math.max(1, len)) * sp * dt);
    if (k.moving) {
      k.facing = Math.atan2(my, mx);
      k.anim += dt * 2;
      trailLast.set(k, trailStep(g, trailLast.get(k), k.x, k.y, 'crawl', 0.6));
    }
  }
  // 鼓動：血が減るほど遅く、弱くなる。
  const beat = 0.75 + (1 - d.t / DOWN.heroBleed) * 0.9;
  if (Math.floor(d.since / beat) !== Math.floor((d.since - dt) / beat)) g.play('heartbeat', k.x, k.y, 0.5 + 0.5 * (d.t / DOWN.heroBleed));
}

/** 倒れている主人公が助けを呼ぶ（声の届く守り手が来やすくなる）。 */
export function call(g: Game): string {
  const k = g.body;
  if (!k.down) return '';
  if (k.down.callT > 0) return '';
  k.down.callT = DOWN.callT;
  g.play('heave', k.x, k.y, 0.8);
  return '「助けてくれ！」';
}

/** 主人公が倒れた住民をつかむ（止まっていれば傷を縛り、歩けば引きずる）。 */
export function grip(g: Game, r: Resident): string | null {
  const k = g.body;
  if (!r.down) return null;
  if (k.corpse != null) return '亡骸を担いでいる間は、つかめない。';
  // 住民がそばで傷を縛っている最中だけ断る（向かっているだけなら、主人公が代わる）。
  if (r.down.who != null && r.down.who !== HERO && (r.down.tendT ?? 0) > 0) { const w = g.resident(r.down.who); if (w) return `${w.name}が手当てしている。`; }
  k.grip = r.id;
  r.down.who = HERO;
  k.action = 'none';
  k.blocking = false;
  g.play('pick_up', r.x, r.y, 0.6);
  return null;
}

/** つかんでいた手を放す。 */
export function release(g: Game): void {
  const k = g.body;
  const r = k.grip != null ? g.resident(k.grip) : undefined;
  if (r?.down?.who === HERO) r.down.who = undefined;
  k.grip = null;
  k.binding = false;
}

/**
 * 倒れた住民をつかんでいる主人公（body.ts から）：立ち止まっていれば傷を縛り（済めば起きる）、歩けば引きずる（遅く、跡が残る）。
 * 打つ・守る・避けると放す。つかんでいる間は true（体のほかの動きはしない）。
 */
export function gripUpdate(g: Game, dt: number, mx: number, my: number, act: boolean): boolean {
  const k = g.body;
  const r = k.grip != null ? g.resident(k.grip) : undefined;
  if (!r || !r.alive || !r.down || act || k.down || k.dead || k.inside != null || dist(r.x, r.y, k.x, k.y) > DOWN.tether * 3) { release(g); return false; }
  r.down.who = HERO;
  const len = Math.hypot(mx, my);
  k.moving = false;
  k.binding = false;
  if (len > 0.01) {
    const sp = Body.BODY.speed * DOWN.drag * g.world.walkMul(k.x, k.y);
    k.moving = Body.moveFriendly(g, k, (mx / Math.max(1, len)) * sp * dt, (my / Math.max(1, len)) * sp * dt);
    if (k.moving) k.anim += dt * 4;
    // 引きずる者は後ろ向きに歩く（倒れた者の方を向く）。倒れた者は紐でつながったように後を付いてくる。
    const dd = dist(k.x, k.y, r.x, r.y);
    if (dd > DOWN.tether) {
      const nx = k.x + ((r.x - k.x) / dd) * DOWN.tether, ny = k.y + ((r.y - k.y) / dd) * DOWN.tether;
      // 引きずられる者は、主人公と同じ通れる所の決まりで動く（主人公が通った所を通れるように）。
      Body.moveFriendly(g, r, nx - r.x, ny - r.y);
      trailLast.set(r, trailStep(g, trailLast.get(r), r.x, r.y, 'drag', 1));
    }
    k.facing = Math.atan2(r.y - k.y, r.x - k.x);
    return true;
  }
  // 立ち止まって傷を縛る。近くに敵が来ても続けられる（そこで手を止めるかはプレイヤーが決める）。
  k.facing = Math.atan2(r.y - k.y, r.x - k.x);
  k.binding = true;
  const hr = Hero.heroOf(g);
  const quick = hr && (hr.job === 'priest' || hr.job === 'herbalist') ? 1.4 : 1;
  r.down.raise += (dt / DOWN.raise) * quick;
  if (r.down.raise >= 1) {
    const herb = (k.carrying.herb ?? 0) >= 1;
    if (herb) k.carrying.herb! -= 1;
    raise(g, r, HERO, herb);
    if (hr) g.addLog(`${r.name}の傷を縛って起こした。${herb ? '薬草を使った。' : ''}`, 'info');
    release(g);
  }
  return true;
}

// ---- 住民が起こしに行く（residents.ts から） ----

let hedgesOnly: typeof Hedge.hedgesOnly | undefined;
/** 住民 r から倒れた者 (x, y) が、柵・石壁・閉じた門に隔てられているか。腰ほどの垣は見通せて両端から回り込めるので、隔てない（§55）。 */
function walledOff(g: Game, r: { x: number; y: number }, x: number, y: number): boolean {
  if (!wallBetween(g.world, r.x, r.y, x, y)) return false;
  hedgesOnly ??= Hedge.hedgesOnly; // import が循環するので、初めて呼ぶ時にローカル変数にコピーする（AGENTS.md）
  return !hedgesOnly(g, r.x, r.y, x, y);
}

/** 住民が起こしに行く倒れた者（住民か主人公）。いなければ null。 */
export function rescueOf(g: Game, r: Resident): { x: number; y: number; who: Resident | null } | null {
  if (r.age < 15 || r.down || r.inside != null || r.hp < 40 || r.exiled != null || r.task?.kind === 'flee' || g.watchPerch.has(r.id)) return null;
  // 自分のそばに敵がいれば、戦う方が先（起こしに行って背中を打たれない）。
  if (foeAt(g, r.x, r.y, 45)) return null;
  const k = g.body;
  let best: { x: number; y: number; who: Resident | null } | null = null, bd = 1e9;
  if (k.down && !k.dead && k.inside == null) {
    const R = k.down.callT > 0 ? DOWN.callR : DOWN.seeR;
    const d = dist(r.x, r.y, k.x, k.y);
    if (d < R && (k.down.who == null || k.down.who === r.id) && !foeAt(g, k.x, k.y) && !walledOff(g, r, k.x, k.y)) { best = { x: k.x, y: k.y, who: null }; bd = d * 0.5; } // 主人公は少し優先
  }
  for (const o of g.downedResidents) {
    const d0 = o.down;
    if (!d0 || o === r || !o.alive || o.sid !== r.sid) continue;
    if (Math.abs(o.x - r.x) > DOWN.seeR || Math.abs(o.y - r.y) > DOWN.seeR) continue;
    if (d0.who != null && d0.who !== r.id) continue;
    const d = dist(r.x, r.y, o.x, o.y);
    if (d >= DOWN.seeR || d >= bd || foeAt(g, o.x, o.y) || walledOff(g, r, o.x, o.y)) continue;
    bd = d; best = { x: o.x, y: o.y, who: o };
  }
  return best;
}

/** 住民が倒れた者のそばで傷を縛る（着いていれば進める）。起こし終えたら true。 */
export function tend(g: Game, r: Resident, who: Resident | null, dt: number): boolean {
  const k = g.body;
  const d = who ? who.down : k.down;
  if (!d) return true;
  claim(d, r.id);
  d.tendT = 0.2;
  const quick = r.job === 'priest' || r.job === 'herbalist' ? 1.4 : 1;
  d.raise += (dt / DOWN.raise) * quick;
  if (d.raise < 1) return false;
  if (who) raise(g, who, r.id);
  else bodyRaise(g, r);
  return true;
}

// ---- 「後ろだ！」と、囲まれた主人公 ----

const BEHIND = ['後ろだ！', '後ろ！', '後ろから来るぞ！', '振り向け、後ろだ！'];
const RIGHT = ['右だ！', '右から来るぞ！', '右！'];
const LEFT = ['左だ！', '左から来るぞ！', '左！'];
const WARN_R = 70, WATCHER_R = 170, WARN_GAP = 5;
/** 柵・石壁に止められない者（壁を抜ける死霊・柵を跳び越える人狼。§28）。 */
const overWall = (u: Undead): boolean => u.kind === 'wraith' || u.kind === 'werewolf';

/** 主人公が向いていない側から屍者が近づいたら、主人公を見ている守り手が向きを叫ぶ（向きは主人公の向きから言う）。 */
function warnHero(g: Game, dt: number): void {
  const k = g.body;
  if (g.warnT > 0) { g.warnT -= dt; return; }
  if (k.dead || k.down || k.inside != null || Height.bodyLevel(g) !== H_GROUND) return;
  let foe: Undead | null = null, rel = 0, fd = WARN_R;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || u.hp <= 0 || u.targetKind !== 'body' || u.kind === 'crow' || u.kind === 'wraith' || u.hang || u.lurk) continue;
    if (Math.abs(u.x - k.x) > WARN_R || Math.abs(u.y - k.y) > WARN_R || g.warned.has(u.id)) continue;
    const d = dist(u.x, u.y, k.x, k.y);
    const a = angleDiff(k.facing, Math.atan2(u.y - k.y, u.x - k.x));
    // 柵・石壁・閉じた門の向こうの者は打って来られないので叫ばない（§31）。記録にも入れず、破って入って来たら叫ぶ。
    //   柵を跳び越える人狼は叫ぶ（§28）。
    if (d < fd && Math.abs(a) > 1.2 && (overWall(u) || !wallBetween(g.world, k.x, k.y, u.x, u.y))) { fd = d; foe = u; rel = a; }
  }
  if (!foe) return;
  // 叫ぶのは、主人公を見ている（そばの外に立つ）守り手。主人公の集落の者でなくても叫ぶ。
  // NPC の騎士は住民の記録（位置が古い）ではなく体で測り、体の頭の上で叫ぶ。
  const best: { who: { sayText?: string | null; sayT?: number } | null; d: number } = { who: null, d: WATCHER_R };
  const near = (o: { sayText?: string | null; sayT?: number }, x: number, y: number) => {
    if (Math.abs(x - k.x) > WATCHER_R || Math.abs(y - k.y) > WATCHER_R) return;
    const d = dist(x, y, k.x, k.y);
    if (d < best.d) { best.d = d; best.who = o; }
  };
  for (const o of g.residents) {
    if (!o.alive || o.down || o.inside != null || o.age < 15 || o.id === g.heroRid || o.trip || o.job === 'knight' || o.slumberT != null) continue;
    near(o, o.x, o.y);
  }
  for (const n of g.npcs) if (npcAfoot(g, n)) near(n, n.x, n.y);
  g.warned.add(foe.id);
  const who = best.who;
  if (!who) return;
  // 画面の y は下向きなので、向きから時計回り（正）は主人公の右。
  const list = Math.abs(rel) > 2.1 ? BEHIND : rel > 0 ? RIGHT : LEFT;
  who.sayText = Watch.drawLine(g, list === BEHIND ? 'behind' : list === RIGHT ? 'right' : 'left', list);
  who.sayT = 2;
  g.warnT = WARN_GAP;
}

/**
 * 囲まれた主人公（屍者が何体も寄っている・深手で敵がそば・倒れた者を手当てしている・倒れている）：近くの守り手が助けに入る所。
 * Game.heroBeset に置く（residents.ts の夜番が読む）。
 */
function beset(g: Game): void {
  const k = g.body;
  g.heroBeset = null;
  if (k.dead || k.inside != null || Height.bodyLevel(g) !== H_GROUND) return;
  let near = 0, close = 0;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0 || u.hp <= 0 || !hits(W_FOOT, u)) continue;
    if (Math.abs(u.x - k.x) > 90 || Math.abs(u.y - k.y) > 90) continue;
    const d = dist(u.x, u.y, k.x, k.y);
    // 柵の向こうの者には囲まれていない（§31）。壁を抜ける死霊・柵を跳び越える人狼（§28）は数える。
    if (d >= 90 || (!overWall(u) && wallBetween(g.world, k.x, k.y, u.x, u.y))) continue;
    near++;
    if (d < 45) close++;
  }
  const busy = k.down != null || k.grip != null;
  if (close >= 3 || (close >= 1 && k.hp < bodyCap(g) * 0.35) || (busy && near >= 1)) g.heroBeset = { x: k.x, y: k.y };
}

/** 夜明け：倒れて減った最大体力が戻る。「後ろだ！」の記録を空にする。 */
export function onDawn(g: Game): void {
  for (const r of g.residents) if (r.cut) r.cut = 0;
  g.body.cut = 0;
  g.warned.clear();
}

/** 復元後も前の血痕から血の筋が続くようにする。 */
export function copyTrailMemory(g: Game, copy: import('../core/deep-clone').CopyMemory): void {
  copy(g.body, trailLast);
  for (const r of g.residents) copy(r, trailLast);
}
