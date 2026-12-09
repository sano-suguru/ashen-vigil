// 人の側（住民の守り手と NPC の騎士）の戦い方（設計書 §47）：狙う敵を選ぶ・敵の振りかぶりを見て下がるか弾く・
// 同じ敵のまわりを分け合い、技の高い人は構えを持つ敵の後ろへ回り込む・技と傷で振りの間が変わる。
// 違いは「戦う」の技・傷・灯り・場の形・敵が誰を狙っているかから出す（§15）。くじを振るのは、弾くか下がるかの一つだけで、
// その重みも同じ原因から決める（§47）。
import type { Game } from './game';
import type { Settlement, Undead } from './types';
import { angleDiff } from '../core/math';
import { wallBetween as wallBetween_ } from '../world/nav';
import { guardsFrom as guardsFrom_, USTATS as USTATS_, parried as parried_ } from './undead';
import { PARRY, PARRIABLE, parryChance } from './arms';
import { lightAt as lightAt_ } from './light';
import { holdsTorch as holdsTorch_ } from './hands';
let holdsTorchL: typeof holdsTorch_ | undefined;
import { bodyLevel as bodyLevel_, H_GROUND as H_GROUND_ } from './height';
// 守り手ごと・敵ごとに毎コマ呼ぶので、手元の値に写す（CLAUDE.md「テストを書く時」）。
const wallBetween = wallBetween_;
let guardsFromL: typeof guardsFrom_ | undefined, lightAtL: typeof lightAt_ | undefined, ustatsL: typeof USTATS_ | undefined;
const guardsFrom: typeof guardsFrom_ = (u, a) => (guardsFromL ??= guardsFrom_)(u, a);
const lightAt: typeof lightAt_ = (g, x, y) => (lightAtL ??= lightAt_)(g, x, y);
const ustats = (): typeof USTATS_ => (ustatsL ??= USTATS_);
let bodyLevelL: typeof bodyLevel_ | undefined;
const bodyLevel: typeof bodyLevel_ = (g) => (bodyLevelL ??= bodyLevel_)(g);

/** 戦う者：住民（守り手）か NPC の騎士。 */
export interface Fighter { kind: 'resident' | 'npc'; id: number; x: number; y: number }

/** 回り込める「戦う」の技（中ほどを越えた人）。騎士は技に関わらず、この技の人と同じに下がり回り込む（§47）。 */
export const FLANK_SKILL = 55;

/**
 * 狙う敵の重み（小さいほど先に狙う。近さ（遠さそのもの）から引く・足す）。近さを大きく崩す重みは、そばで噛んでくる敵に背を向けることになり、
 * 打たれる傷が増えた（同じ守り手と屍者で比べて決めた）。近さを覆すのは、倒れた者を守る時・構えの崩れた時・盾に向かう時だけにする。
 */
export const AIM = {
  /** 倒れた者を襲っている。 */
  down: 90,
  /** 主人公か、自分のほかの味方を襲っている。 */
  friend: 10,
  /** 自分を狙っている（ほかの味方を襲う敵より先。倒れた者を襲う敵よりは後）。 */
  self: 15,
  /** 構えが崩れてよろめいている。 */
  opening: 30,
  /** 盾が自分に向いていて、回り込めない（後回し）。 */
  guarded: 35,
  /** いま狙っている敵（同じくらいの敵の間で目移りしない）。 */
  keep: 3,
};

/** 振りかぶりに気づくまでの秒：技 0 で base、技 100 で base − skill。暗い所では dark まで遅れる。 */
export const REACT = { base: 0.85, skill: 0.6, dark: 0.15 };

/** 同じ敵のまわりで、ほかの者とこれより近い向きには寄らない（ラジアン）。 */
const SPREAD = 0.75;
/** 一度に回り込む角の大きさ（敵の体を抜けずに、横を回る）。 */
const ORBIT_STEP = 1.1;

/** 敵がこの者を狙っているか。 */
export function targetsMe(u: Undead, me: Fighter): boolean {
  return u.targetKind === me.kind && u.targetId === me.id;
}

/** 下がる・回り込むができる技か。 */
export function canFlank(skill: number): boolean {
  return skill >= FLANK_SKILL;
}

/**
 * 狙う敵の重み（小さいほど先に狙う）。cur はいま狙っている敵の ID。
 * 倒れた者を襲う敵が一番先。構えの崩れた敵・自分を狙う敵・主人公や仲間を襲う敵を少し先に。盾が自分に向いた敵は、回り込めなければ後回し。
 */
export function aimScore(g: Game, u: Undead, me: Fighter, skill: number, cur: number, d: number): number {
  let s = d;
  if (u.targetKind === 'body') s -= g.body.down ? AIM.down : AIM.friend;
  else if (u.targetKind === 'resident') {
    if (me.kind === 'resident' && u.targetId === me.id) s -= AIM.self;
    else { const r = g.resident(u.targetId); if (r?.alive) s -= r.down ? AIM.down : AIM.friend; }
  } else if (u.targetKind === 'npc') {
    if (me.kind === 'npc' && u.targetId === me.id) s -= AIM.self;
    else s -= AIM.friend;
  }
  if (u.maxGuard > 0 && u.staggerT > 0) s -= AIM.opening;
  if (!canFlank(skill) && guardsFrom(u, Math.atan2(me.y - u.y, me.x - u.x))) s += AIM.guarded;
  if (u.id === cur) s -= AIM.keep;
  return s;
}

/** 振りかぶりに気づくまでの秒（技が高いほど短く、暗いほど長い）。 */
export function reactOf(g: Game, skill: number, x: number, y: number): number {
  return REACT.base - REACT.skill * Math.min(100, skill) / 100 + REACT.dark * (1 - Math.min(1, lightAt(g, x, y)));
}

/**
 * 自分を狙って振りかぶり、もう気づいた敵（下がって空振りさせる相手）。気づくのは振りかぶってから reactOf の秒が過ぎた所で、
 * 振り下ろしまでに残りがなければ間に合わない。壁の向こうの敵・届かない遠さの敵は数えない。
 */
export function threatOf(g: Game, me: Fighter, skill: number): Undead | null {
  let react = -1;
  for (const u of g.undead) {
    if (!u.winding || u.deadT > 0 || !targetsMe(u, me)) continue;
    const st = ustats()[u.kind];
    if (Math.abs(u.x - me.x) > st.range + 16 || Math.hypot(u.x - me.x, u.y - me.y) > st.range + 16) continue;
    if (react < 0) react = reactOf(g, skill, me.x, me.y);
    if (u.attackT < react || u.attackT >= st.wind) continue;
    if (wallBetween(g.world, me.x, me.y, u.x, u.y)) continue;
    return u;
  }
  return null;
}

/** 下がる先：敵から離れる向きへ step（立てない・壁を越える所なら null）。 */
export function stepAway(g: Game, me: Fighter, u: Undead, step: number, ok: (x: number, y: number) => boolean): { x: number; y: number } | null {
  const dx = me.x - u.x, dy = me.y - u.y, l = Math.hypot(dx, dy) || 1;
  // 真後ろが塞がっていれば、斜め後ろへ。
  for (const t of [0, 0.6, -0.6]) {
    const c = Math.cos(t), s = Math.sin(t);
    const ux = (dx / l) * c - (dy / l) * s, uy = (dx / l) * s + (dy / l) * c;
    const x = me.x + ux * step, y = me.y + uy * step;
    if (ok(x, y) && !wallBetween(g.world, me.x, me.y, x, y)) return { x, y };
  }
  return null;
}

/**
 * 敵に寄る所（敵から reach 離れた所）と、回り込んでいる途中か。
 * 同じ敵に寄る味方（others）のいない向きへ寄ってまわりを分け合う。技が高く、盾が自分に向いていて、その敵に狙われていなければ、
 * 敵の背の側へ回り込む（一度に回る角は限り、敵の体を抜けずに横を回る）。flank は「盾に向かって突かず、まだ回っている」。
 */
export function approach(u: Undead, me: Fighter, skill: number, others: readonly { x: number; y: number }[], reach: number): { x: number; y: number; flank: boolean } {
  const cur = Math.atan2(me.y - u.y, me.x - u.x);
  const shielded = guardsFrom(u, cur);
  const flank = shielded && canFlank(skill) && !targetsMe(u, me);
  let want = flank ? u.heading + Math.PI : cur;
  // ほかの者の向きを避ける（近い者から押し出され、二人の間に挟まれたら広い方へ）。
  for (let k = 0; k < 3; k++) {
    let moved = false;
    for (const o of others) {
      const ao = Math.atan2(o.y - u.y, o.x - u.x);
      const d = angleDiff(ao, want); // ao から want への差
      if (Math.abs(d) >= SPREAD) continue;
      want = ao + (d >= 0 ? SPREAD : -SPREAD);
      moved = true;
    }
    if (!moved) break;
  }
  const turn = angleDiff(cur, want);
  const a = cur + Math.max(-ORBIT_STEP, Math.min(ORBIT_STEP, turn));
  return { x: u.x + Math.cos(a) * reach, y: u.y + Math.sin(a) * reach, flank: flank && Math.abs(turn) > 0.35 };
}

/** 振りの間：技が高いほど短く、深手で長い（§26 E・§47）。base は前の（誰でも同じだった）間。 */
export function swingGap(base: number, skill: number, hurt: boolean): number {
  return base * (1.15 - 0.3 * Math.min(100, skill) / 100) * (hurt ? 1.15 : 1);
}

/** 同じ敵のそばで戦っている味方（まわりを分け合う相手）の居場所：集落 s の戦っている地面の守り手・その敵を向く騎士・主人公。me は除く。 */
export function matesNear(g: Game, s: Settlement, u: Undead, me: Fighter, R = 60): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const o of g.rOf(s)) {
    if (o.state !== 'fight' || o.inside != null || o.down || o.id === g.heroRid || (me.kind === 'resident' && o.id === me.id) || g.watchPerch.has(o.id)) continue;
    if (Math.abs(o.x - u.x) > R || Math.hypot(o.x - u.x, o.y - u.y) > R) continue;
    out.push(o);
  }
  for (const n of g.npcs) {
    if (n.dead || n.gone || n.sid !== s.id || (me.kind === 'npc' && n.id === me.id)) continue;
    // その敵の方を向いている騎士だけ（そばで休んでいる・ほかの敵と戦っている騎士の向きは空いている）。
    if (Math.hypot(n.x - u.x, n.y - u.y) <= R && Math.abs(angleDiff(n.facing, Math.atan2(u.y - n.y, u.x - n.x))) < 0.8) out.push(n);
  }
  const k = g.body;
  if (!k.down && bodyLevel(g) === H_GROUND_ && Math.hypot(k.x - u.x, k.y - u.y) <= R) out.push(k);
  return out;
}

/**
 * 気づいた振りかぶりを弾くかの決め（§44）。一人の守り手について、振りかぶりごとに一度だけ決めた物（foe・start は振りかぶり始めた時・parry）と、
 * 前に弾いた時 last（nowOf の時）を持つ。何体にも狙われていても、振りかぶりごとに決めは一つ。
 */
export interface ParryPlan { last: number; plans: { foe: number; start: number; parry: boolean }[] }

const planKey = (me: Fighter): string => (me.kind === 'npc' ? 'n' : 'r') + me.id;
const nowOf = (g: Game): number => g.clock.day * 1e4 + g.clock.t;
/** 決めた時の振りかぶりが、まだ続いているか。 */
const live = (g: Game, foe: number, start: number, now: number): boolean => {
  const u = g.undead.find((o) => o.id === foe);
  return !!u && u.winding && u.deadT <= 0 && Math.abs(now - u.attackT - start) < 0.1;
};

/** 弾ける敵の一撃か（重すぎる主・人狼・突進・下から来るもの・鴉は弾けない。主人公と同じ）。 */
export function canParry(u: Undead): boolean {
  return PARRIABLE.has(u.kind) && !u.boss;
}

/**
 * 気づいた振りかぶり u を、下がらずにその場で構えて弾きにいくか（§44）。見込みは技・気づいてから振り下ろしまでの余裕・傷から決め
 * （arms.ts の parryChance）、一つの振りかぶりに一度だけくじを振る（毎コマ振り直すと、いつかは必ず弾くことになるため）。
 * ほかの敵の振りかぶりを弾こうと構えている間は、その構えのまま待つ（構えを解いて下がらない）。
 * 前に弾いてから PARRY.cd の間は弾きにいかない（主人公の構え直しと同じ）。
 */
export function willParry(g: Game, me: Fighter, u: Undead, skill: number, hurt: boolean): boolean {
  const now = nowOf(g), start = now - u.attackT, key = planKey(me);
  let book = g.parryPlan.get(key);
  if (!book) g.parryPlan.set(key, (book = { last: -1e9, plans: [] }));
  book.plans = book.plans.filter((p) => live(g, p.foe, p.start, now));
  if (book.plans.some((p) => p.parry)) return true;
  const had = book.plans.find((p) => p.foe === u.id);
  if (had) return had.parry;
  let parry = false;
  // 松明を持つ手では弾けない（気づいたことは覚える：構えている間は持ち替えない。hands.ts）。
  if (canParry(u) && now - book.last >= PARRY.cd && !(holdsTorchL ??= holdsTorch_)(g, key)) parry = g.rng.chance(parryChance(skill, ustats()[u.kind].wind - reactOf(g, skill, me.x, me.y), hurt));
  book.plans.push({ foe: u.id, start, parry });
  return parry;
}

/** 気づいた振りかぶりが、まだ一つでも続いているか（その間は盾と松明を持ち替えない。hands.ts）。 */
export function busy(g: Game, me: Fighter): boolean {
  const book = g.parryPlan.get(planKey(me));
  if (!book) return false;
  const now = nowOf(g);
  return book.plans.some((p) => live(g, p.foe, p.start, now));
}

/** その振りかぶりの一撃に気づいていたか（下がれずに間合いに残っていれば、盾で受ける。§44）。 */
export function noticed(g: Game, u: Undead, me: Fighter): boolean {
  const now = nowOf(g);
  return !!g.parryPlan.get(planKey(me))?.plans.some((o) => o.foe === u.id && Math.abs(now - u.attackT - o.start) < 0.1);
}

/** 弾こうと構えている間か（構えの姿を描くため）。 */
export function parrying(g: Game, me: Fighter): boolean {
  const book = g.parryPlan.get(planKey(me));
  if (!book) return false;
  const now = nowOf(g);
  return book.plans.some((p) => p.parry && live(g, p.foe, p.start, now));
}

/**
 * 弾こうと構えていた者が、その振りかぶりの一撃を正面から受けて弾く（§44）。弾けば true（傷は受けない）。facing はその者の向き。
 * 弾いた敵はよろめき、構えも崩れる（主人公のパリィと同じ。画面の揺れと止めは主人公の時だけ）。
 */
export function parryBlow(g: Game, u: Undead, me: Fighter, facing: number): boolean {
  const book = g.parryPlan.get(planKey(me));
  const now = nowOf(g);
  const p = book?.plans.find((o) => o.foe === u.id && o.parry && Math.abs(now - u.attackT - o.start) < 0.1); // 前の振りかぶりで決めた構えでは弾けない
  if (!book || !p) return false;
  if (Math.abs(angleDiff(facing, Math.atan2(u.y - me.y, u.x - me.x))) >= 1.25) return false;
  p.parry = false;
  book.last = now;
  (parriedL ??= parried_)(g, u, me.x, me.y);
  return true;
}
let parriedL: typeof parried_ | undefined;
