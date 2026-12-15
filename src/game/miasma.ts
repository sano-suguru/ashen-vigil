// 穢れと浄化（設計書 §20）。
//   - 穢れは、その土地にたまった「弔われない死」の量。場所ごとに 0〜100 で持ち、地面の黒い広がりで見える。
//   - 穢れが 50 以上の場所には祭壇ができる（主と番人が出て、夜に死者が湧く）。祭壇は砕かれるまで残る。
//   - 祭壇を砕くと −40。まだ 25 以上なら「鎮まりかけ」（湧かないが、拾えず住めない）。25 未満で「浄化された」。
//   - 鎮まりかけ・浄化された場所が再び 50 に達すると、祭壇がまたできる。
//   - 増える：弔われずに起き上がった死者（1200 以内に +8）・陥落（跡に +60）・祭壇のある場所は夜ごとに +1。
//   - 減る：祭壇を砕く −40・骨を弔う −5・司祭が清める −5・近くに生きている集落 一日 −1（祭壇がない時）。
//   - 浄化するのはプレイヤーだけでない。住民の司祭が骨を弔い清め、NPC の騎士が弱い祭壇に挑む。
import type { Game } from './game';
import type { Site, Settlement, Remains, Resident } from './types';
import { townLabel } from '../world/history';
import { hasSourceThing, markSource, markSourceName } from '../world/source';
import { friendlyPassable } from '../world/nav';
import { dist } from '../core/math';
import { RAID_RANGE } from './constants';
import { inRing } from './settlement';
import { landR } from './ring';
import { rewardOf, sitePower, bossOf, smithyTier } from './expedition';
import * as Funeral from './funeral';
import { reveal } from './lore';
import * as Hero from './hero';
import { skill } from './skills';
import { JOB_NAMES } from './lines';
import * as Keepsakes from './keepsakes';

export const MIASMA_MAX = 100;
/** これ以上で祭壇ができる。 */
export const ALTAR_AT = 50;
/** これ未満で浄化された。 */
export const CLEAN_BELOW = 25;
export const RISE_ADD = 8;
export const RISE_R = 1200;
export const FALL_ADD = 60;
export const NIGHT_ADD = 1;
export const BREAK_SUB = 40;
export const BONE_SUB = 5;
export const CLEANSE_SUB = 5;
export const NEAR_SUB = 1;
export const NEAR_R = 800;
/** 司祭が出向く・NPC の騎士が挑む遠さ。 */
export const REACH_R = 900;
/** 地面の黒い広がり：場所の半径＋この値×（穢れ÷100）。 */
export const BLIGHT_EXTRA = 200;

// ---- 状態 ----

export function miasma(g: Game, s: Site): number {
  return g.siteState[s.id]?.miasma ?? 0;
}

/** 穢れの元（祭壇を含む）が生きているか（主と番人が出て、夜に死者が湧く）。 */
export function sourceUp(g: Game, s: Site): boolean {
  return !s.purified && !g.siteState[s.id]?.calming;
}

/** 鎮まりかけ（祭壇は砕かれたが、穢れがまだ残る）。 */
export function calming(g: Game, s: Site): boolean {
  return !s.purified && !!g.siteState[s.id]?.calming;
}

/** 場所の状態の名前。 */
export function stateName(g: Game, s: Site): string {
  return s.purified ? '浄化された' : calming(g, s) ? '鎮まりかけ' : hasSource(s) ? '穢れている' : '祭壇がある';
}

/** 祭壇でなく穢れの元を持つ場所か（設計書 §51。廃村は町の目印か聖堂の跡、特別な場所と歴史の場所は目印。墓所はまだ祭壇）。 */
export function hasSource(s: Site): boolean {
  return hasSourceThing(s);
}

/** 祭壇か穢れの元かの呼び名。 */
export function sourceName(s: Site): string {
  return s.source?.name ?? (markSource(s) ? markSourceName(s.special) : '祭壇');
}

/** 「◯◯の跡の病み死者の水車」「◯◯の祭壇」。 */
export function sourceTitle(s: Site): string {
  return `${s.name}の${sourceName(s)}`;
}

/**
 * 主を討った後の一手の言葉。祭壇は打ち砕く。穢れの元は倒す相手ではない物なので、ひざまずいて祈り鎮める
 * （主の骸を火に送って締める形は §51 の次の段階）。
 */
export function quell(s: Site): { now: string; did: string; can: string; done: string } {
  return hasSource(s) ? { now: '鎮める', did: '鎮めた', can: '鎮められる', done: '鎮められた' } : { now: '砕く', did: '砕いた', can: '砕ける', done: '砕かれた' };
}

/** 最初の濃さ（始まる前の歴史から。§20）。 */
export function initialMiasma(g: Game, s: Site): number {
  let m = 50;
  if (s.kind === 'origin') m = 100;
  else if (s.kind === 'special') m = 70;
  else if (s.kind === 'knightgrave') m = 60;
  else if (s.kind === 'graveyard') m = 50;
  else if (s.kind === 'ruin') {
    const t = g.world.history.towns.find((o) => o.id === s.town);
    m = t ? ({ plague: 80, horde: 80, fire: 70, famine: 65, abandoned: 60 } as const)[t.cause] : FALL_ADD;
  }
  const b = g.world.history.battle;
  if (dist(s.x, s.y, b.x, b.y) < b.r) m = Math.max(m, 80);
  return m;
}

/** 新しい世界の場所に、最初の穢れの濃さを入れる。 */
export function initAll(g: Game): void {
  for (const s of g.world.sites) {
    const st = g.siteState[s.id];
    if (!st || st.miasma != null) continue;
    st.miasma = s.purified ? 0 : initialMiasma(g, s);
  }
}

/** 地面の黒い広がりの半径。 */
export function blightRadius(g: Game, s: Site): number {
  return s.r + BLIGHT_EXTRA * (miasma(g, s) / MIASMA_MAX);
}

// ---- 増える・減る ----

/** 穢れを足す（負なら減る）。境目を越えたら、祭壇ができる・浄化される。 */
export function add(g: Game, s: Site, amt: number): void {
  const st = g.siteState[s.id];
  if (!st) return;
  st.miasma = Math.max(0, Math.min(MIASMA_MAX, (st.miasma ?? 0) + amt));
  g.wild = null; // 野の濃さ（§53）は場所の穢れから作るので、作り直させる
  if (amt > 0 && !sourceUp(g, s) && st.miasma >= ALTAR_AT) raiseAltar(g, s);
  else if (calming(g, s) && st.miasma < CLEAN_BELOW) finishPurify(g, s);
}

/** 弔われずに起き上がった死者：近くの場所に穢れを足す。 */
export function onRise(g: Game, x: number, y: number): void {
  for (const s of g.world.sites) {
    if (owned(g, s) || dist(s.x, s.y, x, y) > RISE_R) continue;
    const before = miasma(g, s);
    add(g, s, RISE_ADD);
    if (!sourceUp(g, s) && before < ALTAR_AT - RISE_ADD && miasma(g, s) >= ALTAR_AT - RISE_ADD && dist(s.x, s.y, g.body.x, g.body.y) < 2200) {
      g.addLog(`${s.name}の土が、また黒ずみはじめている。弔われない死者が多すぎる。`, 'bad');
    }
  }
}

/** 人が住み直した場所（集落の輪の中）は穢れの数を動かさない。 */
function owned(g: Game, s: Site): boolean {
  return g.settlements.some((o) => !o.fallen && dist(o.x, o.y, s.x, s.y) < landR(o) + s.r * 0.5);
}

/** 夜明け：祭壇は穢れを育て、近くに生きている集落があれば少しずつ引く。 */
export function onDawn(g: Game): void {
  for (const s of g.world.sites) {
    if (owned(g, s)) continue;
    if (sourceUp(g, s)) { add(g, s, NIGHT_ADD); continue; }
    if (g.settlements.some((o) => !o.fallen && dist(o.x, o.y, s.x, s.y) < NEAR_R)) add(g, s, -NEAR_SUB);
  }
}

// ---- 祭壇を砕く・浄化される・祭壇ができる ----

/** 祭壇を砕いた（プレイヤーか NPC の騎士か、見張りを率いた見張り＝watch）。穢れが残れば「鎮まりかけ」。 */
export function breakAltar(g: Game, s: Site, by: string | null, byRid?: number, watch = false): void {
  const st = g.siteState[s.id];
  for (const u of g.undead) if (u.leash === s.id && u.deadT <= 0) u.burnT = Math.max(u.burnT, 0.01);
  st.calming = true;
  // 砕けば、いったん祭壇の境目より下まで下がる（濃い場所ほど、仕上げの弔いが多く要る）。
  st.miasma = Math.max(0, Math.min(ALTAR_AT - 1, (st.miasma ?? 0) - BREAK_SUB));
  g.wild = null; // 野の濃さ（§53）も作り直させる
  g.flowDirty = true;
  g.play('bell_dawn', s.sourceX, s.sourceY);
  g.shake = Math.max(g.shake, 0.4);
  g.addFx({ kind: 'heal', x: s.sourceX, y: s.sourceY, z: 10, life: 2 });
  g.deeds.push({ kind: 'altar', day: g.clock.day, site: s.id, by: by ?? undefined, byRid, byWatch: watch || undefined, hero: by ? undefined : Hero.stamp(g) });
  if (!by) Hero.mark(g, 'altar');
  const near = dist(s.x, s.y, g.body.x, g.body.y) < s.r + 400;
  const what = `${s.name}の${sourceName(s)}`, q = quell(s);
  if (by) g.report(nearestLiving(g, s), `${watch ? '見張りの' : '騎士'}${by}が、${what}を${q.did}。`, 'good', true);
  else g.addLog(`${what}を${q.did}。この地からは、もう死者は湧かない。`, 'good', true);
  g.markYear(2, `${what}が${q.done}`);
  if (st.miasma < CLEAN_BELOW) { finishPurify(g, s); return; }
  if (!by || near) {
    g.banner = { text: `${sourceName(s)}を${q.did}`, sub: `${s.name}はまだ鎮まりきっていない（穢れ ${Math.round(st.miasma)}）。骨を弔い、司祭が清めれば鎮まる。`, t: 0 };
    g.addLog(`${s.name}の土には、まだ穢れが残っている（穢れ ${Math.round(st.miasma)}）。骨を弔い、司祭が清めれば鎮まる。`, 'info');
  }
}

/** 浄化された（穢れが 25 を切った）。報酬は、近くにいればプレイヤーが受け取り、いなければ祭壇の跡に残る。 */
export function finishPurify(g: Game, s: Site): void {
  const st = g.siteState[s.id];
  s.purified = true;
  st.calming = false;
  if (!st.everPurified) {
    st.everPurified = true;
    // 鎮まった祭壇は一つにつき一度だけ数える（穢れて鎮まり直しても、灯は増えない。§32）。
    Keepsakes.cleansedNear(g, nearestLiving(g, s));
    st.wood = s.kind === 'ruin' ? 60 : 20;
    st.stone = s.kind === 'ruin' ? 80 : 40;
  }
  for (const u of g.undead) if (u.leash === s.id && u.deadT <= 0) u.burnT = Math.max(u.burnT, 0.01);
  g.deeds.push({ kind: 'purified', day: g.clock.day, site: s.id });
  g.flowDirty = true;
  // 恵みは誰が浄化しても世界に効く。崩れた大橋は渡れるようになる。
  if (s.special === 'bridge') { g.world.repairBridge(); g.navDirty = true; }
  Funeral.startRegrow(g, s);
  // 疫病の出どころの奥に、行方知れずの騎士の亡骸（設計書 §19）。
  const mk = g.world.history.knights.find((k) => k.fate === 'missing');
  if (s.kind === 'origin' && mk?.end === 'origin' && !g.missingRest) {
    // 穢れの元（黒い井戸）は大きく、その上には置けないので、前の立てる所の脇に。前の立てる所から 30 の内は穢れの元を調べる所なので、
    // その外に置く（内に置くと、亡骸の上で F を押しても穢れの元を調べてしまい、担げない）。
    const f = g.world.sourceFront(s), w = g.world;
    let at = { x: f.x + 36, y: f.y + 12 };
    search: for (let d = 36; d < 90; d += 6)
      for (let a = 0; a < Math.PI * 2; a += 0.4) {
        const x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;
        if (friendlyPassable(w.nav[w.cellOf(x, y)])) { at = { x, y }; break search; }
      }
    Funeral.addKnightCorpse(g, at.x, at.y);
  }
  const k = g.body;
  const here = !k.dead && dist(k.x, k.y, s.x, s.y) < s.r + 300;
  let sub = `${s.name}は鎮まった。住民が資材を拾いに来られる。`;
  if (s.special && !st.rewarded) {
    if (here) sub = claimReward(g, s) ?? sub;
    else st.rewardLeft = true;
  } else if (st.rewarded && (st.defiled ?? 0) > 0) sub = `${s.name}は再び鎮まった。（報いは、もう受け取っている。）`;
  g.report(nearestLiving(g, s), `${s.name}は鎮まった。もう死者は湧かない。`, 'good', true);
  if (here) {
    g.banner = { text: '浄化', sub, t: 0 };
    if (s.kind === 'origin' && mk?.end === 'origin' && !g.missingRest) {
      reveal(g, 'missing:journal');
      g.toasts.push(`祭壇の前に、騎士${mk.name}の亡骸があった。F で担ぎ、集落の墓地へ運べ。`);
    }
  } else if (st.rewardLeft) g.addLog(`${s.name}の祭壇の跡に、何かが残されているという。`, 'info', true);
}

/** 祭壇の跡に残された報酬を受け取る。 */
export function claimReward(g: Game, s: Site): string | null {
  const st = g.siteState[s.id];
  if (st.rewarded) return null;
  st.rewarded = true;
  st.rewardLeft = false;
  return rewardOf(g, s);
}

/** 穢れが 50 に戻った：祭壇と主・番人が戻り、回収と畑と恵みが止まる。 */
export function raiseAltar(g: Game, s: Site): void {
  const wasClean = s.purified;
  const st = g.siteState[s.id];
  s.purified = false;
  st.calming = false;
  st.guardDay = 0;
  st.lordDownDay = 0;
  st.defiled = (st.defiled ?? 0) + 1;
  // 跡地の畑は荒れる。
  for (const b of g.buildings) {
    if (b.type !== 'farm' || dist(b.x, b.y, s.x, s.y) > s.r * 1.4 + 40) continue; // 場所の縁の外に置いた畑も含む
    const owner = g.settlement(b.sid);
    if (owner && inRing(owner, b.x, b.y, 20)) continue;
    b.growth = 0;
    b.broken = true;
    b.plug = undefined;
    b.hp = 0;
  }
  for (const r of g.residents) if (r.alive && (r.task?.kind === 'salvage' || r.task?.kind === 'cleanse') && r.task.targetId === s.id) r.task = null;
  if (s.special === 'bridge' && wasClean) { g.world.breakBridge(); g.navDirty = true; }
  g.flowDirty = true;
  g.deeds.push({ kind: 'defiled', day: g.clock.day, site: s.id });
  g.addLog(hasSource(s) ? `${s.name}の${sourceName(s)}が、また穢れた。弔われぬ死が積もりすぎた。主が戻った。` : `${s.name}に、また祭壇ができた。弔われぬ死が積もりすぎた。主が戻った。`, 'bad', true);
  if (dist(s.x, s.y, g.body.x, g.body.y) < 2600) g.banner = { text: '再び穢れた', sub: `${s.name}に${hasSource(s) ? '主' : '祭壇の主'}が戻った。亡骸を弔わなければ、浄化はまた失われる。`, t: 0 };
}

function nearestLiving(g: Game, s: Site): Settlement | undefined {
  let best: Settlement | undefined, bd = 1e9;
  for (const o of g.settlements) {
    if (o.fallen) continue;
    const d = dist(o.x, o.y, s.x, s.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// ---- 骨 ----

/**
 * 名もない骨を置く（落ちた町の跡・古戦場・墓所。§20）。何が起きたかが読めるよう、町の跡では戸口の前・広場・祭壇のまわりに、
 * 墓所では墓石のそばに寄せ、古戦場では真ん中ほど濃くする（設計書 §15 の置き場所の決まり 1）。
 */
export function placeBones(g: Game): void {
  const rng = g.rng;
  const free = (x: number, y: number) => g.world.baseNav[g.world.cellOf(x, y)] === 0;
  const push = (siteId: number, x: number, y: number, town?: number) => g.remains.push({ id: g.id(), rid: -1, x, y, site: siteId, town });
  const put = (siteId: number, cx: number, cy: number, r: number, n: number, town?: number, center = false) => {
    let placed = 0;
    for (let t = 0; t < n * 12 && placed < n; t++) {
      const a = rng.range(0, Math.PI * 2), d = center ? r * 0.85 * Math.min(rng.range(0, 1), rng.range(0, 1)) : rng.range(r * 0.15, r * 0.85);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (!free(x, y)) continue;
      push(siteId, x, y, town);
      placed++;
    }
  };
  /** アンカーのまわりに寄せて n 本置き、置けなかった数を返す。 */
  const nearAnchors = (siteId: number, spots: { x: number; y: number; dir: number; front: boolean; w: number }[], n: number, town?: number): number => {
    let left = n;
    const sum = spots.reduce((a, o) => a + o.w, 0);
    for (let t = 0; t < n * 12 && left > 0 && sum > 0; t++) {
      let r = rng.range(0, sum), sp = spots[0];
      for (const o of spots) { r -= o.w; if (r <= 0) { sp = o; break; } }
      const a = sp.front ? sp.dir + rng.range(-0.6, 0.6) : rng.range(0, Math.PI * 2), d = sp.front ? rng.range(6, 16) : rng.range(14, 34);
      const x = sp.x + Math.cos(a) * d, y = sp.y + Math.sin(a) * d;
      if (!free(x, y)) continue;
      push(siteId, x, y, town);
      left--;
    }
    return left;
  };
  for (const s of g.world.sites.slice(0, g.world.genSiteCount)) {
    if (s.purified) continue;
    if (s.kind === 'ruin') {
      const n = rng.int(6, 10);
      const spots = g.world.anchors.filter((a) => a.site === s.id && (a.kind === 'door' || a.kind === 'square' || a.kind === 'source'))
        .map((a) => ({ x: a.x, y: a.y, dir: a.dir, front: a.kind === 'door', w: a.kind === 'door' ? 1 : 2 }));
      put(s.id, s.x, s.y, s.r, spots.length ? nearAnchors(s.id, spots, n, s.town) : n, s.town);
    } else if (s.kind === 'graveyard') {
      const spots = g.world.props.filter((p) => p.kind === 'gravestone' && dist(p.x, p.y, s.x, s.y) < s.r).map((p) => ({ x: p.x, y: p.y, dir: 0, front: false, w: 1 }));
      put(s.id, s.x, s.y, s.r, spots.length ? nearAnchors(s.id, spots, 4, s.town) : 4, s.town);
    }
  }
  const b = g.world.history.battle;
  const near = g.world.sites.slice().sort((p, q) => dist(p.x, p.y, b.x, b.y) - dist(q.x, q.y, b.x, b.y))[0];
  if (near) put(near.id, b.x, b.y, b.r * 0.7, 10, b.town, true);
}

/** 骨がどの場所の物か（近くの場所）。 */
export function siteOfPoint(g: Game, x: number, y: number): Site | undefined {
  return g.world.sites.find((s) => dist(s.x, s.y, x, y) < s.r + 60);
}

/**
 * 骨の名前。名もない骨は、生まれた町を種類つきで添える（「シュタイン修道院の名もない骨」）。
 * at（骨のある場所）を渡し、それがその町の跡や墓所なら、場所の名がもう町を名指しているので町を繰り返さない
 * （「シュタイン修道院跡の名もない骨」。場所の名と並べて書く所で使う）。
 */
export function boneName(g: Game, r: Pick<Remains, 'rid' | 'town'>, at?: Site): string {
  const res = g.resident(r.rid);
  if (res) return `${res.name}の骨`;
  const t = g.world.history.towns.find((o) => o.id === r.town);
  if (!t || at?.town === t.id) return '名もない骨';
  return `${townLabel(t)}の名もない骨`;
}

/** その場所の骨。 */
export function bonesOf(g: Game, s: Site): Remains[] {
  return g.remains.filter((r) => r.site === s.id);
}

/** 骨を弔った（司祭がその場で・主人公が運んで墓地で）。その場所の穢れが減る。 */
export function boneLaid(g: Game, site: number | undefined, who: string, byRid?: number): void {
  const s = site != null ? g.world.sites[site] : undefined;
  g.deeds.push({ kind: 'bones', day: g.clock.day, site, by: who, byRid });
  if (s) add(g, s, -BONE_SUB);
}

/** 司祭がその場で骨を一つ弔う。 */
export function buryBoneHere(g: Game, r: Remains, by: Resident | null): void {
  g.remains = g.remains.filter((o) => o !== r);
  const res = g.resident(r.rid);
  if (res) { res.rest = 'buried'; res.restDay = g.clock.day; }
  boneLaid(g, r.site, by ? `司祭${by.name}` : '司祭', by?.id);
}

/** 司祭がその場で清める。 */
export function cleanse(g: Game, s: Site, by: Resident | null): void {
  add(g, s, -CLEANSE_SUB);
  g.deeds.push({ kind: 'cleanse', day: g.clock.day, site: s.id, by: by?.name, byRid: by?.id });
  if (by) g.note(by, `${s.name}へ出向いて清めた。`);
}

// ---- 司祭が出向く ----

/** 司祭が出向く場所：集落から 900 以内で、祭壇がなく、穢れが残る場所（濃い順）。 */
export function cleanseTarget(g: Game, s: Settlement, except: Set<number> = new Set()): Site | undefined {
  return g.world.sites
    .filter((o) => !sourceUp(g, o) && !except.has(o.id) && miasma(g, o) > 0 && !owned(g, o) && dist(o.x, o.y, s.x, s.y) < REACH_R)
    .sort((a, b) => miasma(g, b) + bonesOf(g, b).length * 3 - (miasma(g, a) + bonesOf(g, a).length * 3))[0];
}

/** 遠くの集落（数字で進める）：司祭が一日に一度、骨を二つまで弔い、清める。 */
export function abstractCleanse(g: Game, s: Settlement): void {
  if (g.night || s.cleanseDay === g.clock.day) return;
  const priests = g.rOf(s).filter((r) => (r.job === 'priest' || r.job === 'exorcist') && r.age >= 15 && r.infectedDay == null && r.id !== g.heroRid);
  if (!priests.length || g.clock.t < 60) return;
  s.cleanseDay = g.clock.day;
  const used = new Set<number>();
  for (const p of priests.slice(0, 2)) {
    const site = cleanseTarget(g, s, used);
    if (!site) break;
    used.add(site.id);
    for (const b of bonesOf(g, site).slice(0, 2)) buryBoneHere(g, b, p);
    cleanse(g, site, p);
    if (p.job === 'exorcist') { cleanse(g, site, null); if (g.rng.chance(0.08)) Funeral.infect(g, p); }
  }
}

// ---- NPC の騎士が祭壇に挑む ----

/** NPC の騎士の強さ（武具と、その集落の鍛冶場）。 */
export function npcPower(g: Game, s: Settlement, gear: { sword: number; armor: number; shield: number }, n?: { rid?: number; escort?: number }): number {
  // 祓い手がいれば、主は弱る（§26 G）。騎士の「戦う」の技と、連れていく見張りも効く（§26 J）。
  const exo = g.rOf(s).some((r) => r.job === 'exorcist' && r.age >= 15) ? 0.15 : 0;
  const fight = n?.rid != null ? skill(g.resident(n.rid), 'fight') / 200 : 0;
  return 1 + 0.15 * (gear.sword + gear.armor + gear.shield) + 0.1 * smithyTier(g, s) + exo + fight + 0.08 * (n?.escort ?? 0);
}

/** 祭壇の主の強さ。 */
export function lordPower(g: Game, s: Site): number {
  const boss = bossOf(s);
  return sitePower(g, s) * (boss ? boss.hp : 1);
}

/**
 * NPC の騎士が挑む祭壇（自分の集落から 900 以内で、主が自分より弱い）。§26 J：勝てるかだけでなく、
 * 必要か（自分の集落へ死者を送ってくる祭壇か・穢れが濃いか）で選ぶ。
 */
export function assaultTarget(g: Game, s: Settlement, power: number): Site | undefined {
  const need = (o: Site) => (dist(o.x, o.y, s.x, s.y) < RAID_RANGE ? 2 : 0) + miasma(g, o) / 100 - dist(o.x, o.y, s.x, s.y) / 2000;
  return g.world.sites
    .filter((o) => sourceUp(g, o) && dist(o.x, o.y, s.x, s.y) < REACH_R && lordPower(g, o) <= power)
    .sort((a, b) => need(b) - need(a))[0];
}

/** 挑んだ結果（数字で決める）。勝てば true。 */
export function assaultWins(g: Game, power: number, site: Site): boolean {
  const p = Math.max(0.35, Math.min(0.9, 0.5 + (power - lordPower(g, site)) * 1.5));
  return g.rng.chance(p);
}

/** 住民の職の名（記録用）。 */
export function jobName(r: Resident): string {
  return JOB_NAMES[r.job] || '';
}
