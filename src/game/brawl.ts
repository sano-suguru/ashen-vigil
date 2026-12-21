// 人の側（住民の守り手と NPC の騎士）の戦い方（設計書 §47）：狙う敵を選ぶ・敵の予兆を見て弾くか跳び退くか盾で受けるか・
// 同じ敵のまわりを分け合い、技の高い人は構えを持つ敵の後ろへ回り込む・技と傷で振りの間が変わる。
// 違いは「戦う」の技・傷・灯り・場の形・敵が誰を狙っているかから出す（§15）。乱数を引くのは、予兆ごとの応じ方の決めだけで、
// その重みも同じ原因から決める（§47）。
import type { Game } from './game';
import { actionTime as actionTime_ } from './time';
import type { Settlement, Undead } from './types';
import { angleDiff } from '../core/math';
import { wallBetween as wallBetween_, residentPassable as residentPassable_ } from '../world/nav';
import { guardsFrom as guardsFrom_, USTATS as USTATS_, parried as parried_, PACK as PACK_, BEAST as BEAST_, CHARGE as CHARGE_, HANG as HANG_, TREE as TREE_, RIDER as RIDER_, HEADSMAN as HEADSMAN_ } from './undead';
import { PARRY, PARRIABLE, DODGE, parryChance, dodgeChance, canDodge, type Dodge, type Tiring } from './arms';
import { lightAt as lightAt_ } from './light';
import { holdsTorch as holdsTorch_ } from './hands';
let holdsTorchL: typeof holdsTorch_ | undefined;
import { bodyLevel as bodyLevel_, H_GROUND as H_GROUND_ } from './height';
import { npcAfoot as npcAfoot_ } from './whereabouts';
const npcAfoot = npcAfoot_;
// 守り手ごと・敵ごとに毎フレーム呼ぶので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。
const wallBetween = wallBetween_, residentPassable = residentPassable_;
const actionTime = actionTime_;
let guardsFromL: typeof guardsFrom_ | undefined, lightAtL: typeof lightAt_ | undefined, ustatsL: typeof USTATS_ | undefined;
const guardsFrom: typeof guardsFrom_ = (u, a) => (guardsFromL ??= guardsFrom_)(u, a);
const lightAt: typeof lightAt_ = (g, x, y) => (lightAtL ??= lightAt_)(g, x, y);
const ustats = (): typeof USTATS_ => (ustatsL ??= USTATS_);
let tellL: { PACK: typeof PACK_; BEAST: typeof BEAST_; CHARGE: typeof CHARGE_; HANG: typeof HANG_; TREE: typeof TREE_; RIDER: typeof RIDER_; HEADSMAN: typeof HEADSMAN_ } | undefined;
const tellK = () => (tellL ??= { PACK: PACK_, BEAST: BEAST_, CHARGE: CHARGE_, HANG: HANG_, TREE: TREE_, RIDER: RIDER_, HEADSMAN: HEADSMAN_ });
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

/** 回り込める技か。 */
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
 * 敵の一撃の予兆（§28：どの一撃にも予兆か、打った後の隙がある）。elapsed は予兆が始まってからの秒、total は予兆の始まりから一撃が届くまでの秒
 * （気づくのがこれに間に合わなければ応じられない）、after は届いた後も決めを保持する秒、reach は気づける遠さ。
 * parry は弾ける形の一撃か、block は盾で受けられるか、side は横へ跳ばないとよけられないか（まっすぐ来る突進）。x・y は一撃の来る所（跳ぶ時に離れる所）。
 * 振りかぶり・身を沈める（屍犬・人狼の飛びかかり）・前脚を上げて嘶く（屍馬の突進）・縄がきしむ（吊られ屍の落下）・地面が盛り上がる（穢れの樹の根）。
 * 鴉は降りながら獲物を選び直すので、ここでは読まない。
 */
export interface Tell { elapsed: number; total: number; after: number; reach: number; parry: boolean; block: boolean; side: boolean; x: number; y: number }
export function tellOf(u: Undead): Tell | null {
  if (u.deadT > 0 || u.hp <= 0) return null;
  const K = tellK();
  if (u.winding) { const st = ustats()[u.kind]; return { elapsed: u.attackT, total: st.wind, after: 0.1, reach: st.range + 16, parry: true, block: true, side: false, x: u.x, y: u.y }; }
  // 身を沈め終えて跳んでいる間・嘶き終えて走り出した間も、同じ予兆の続きとして数える（気づくのが遅れても、届く前なら応じられる）。
  if (((u.crouchT ?? 0) > 0 || (u.leapT ?? 0) > 0) && (u.kind === 'dog' || u.kind === 'werewolf')) {
    const c = u.kind === 'dog' ? K.PACK : K.BEAST;
    const elapsed = (u.crouchT ?? 0) > 0 ? c.crouch - u.crouchT! : c.crouch + c.leap - u.leapT!;
    return { elapsed, total: c.crouch + c.leap, after: 0.2, reach: c.lunge + 20, parry: u.kind === 'dog', block: true, side: false, x: u.x, y: u.y };
  }
  // 火を放った騎手（§51）：嘶いて前足を上げ、駆け抜けるまでが屍馬と同じくまっすぐ来る一撃。前足の踏みつけは盾で受けられる。
  if (u.form === 'rider') {
    const R = K.RIDER;
    if ((u.rearT ?? 0) > 0 || (u.dashT ?? 0) > 0) {
      const elapsed = (u.rearT ?? 0) > 0 ? R.rear - u.rearT! : R.rear + R.dash - u.dashT!;
      return { elapsed, total: R.rear + R.dash, after: 0.2, reach: R.dashSpeed * R.dash, parry: false, block: true, side: true, x: u.x, y: u.y };
    }
    if ((u.stompT ?? 0) > 0) return { elapsed: R.stomp - u.stompT!, total: R.stomp, after: 0.1, reach: R.stompR + 10, parry: false, block: true, side: false, x: u.x, y: u.y };
    return null;
  }
  // 首切り役人（§51）：首の高さの横薙ぎは盾ごと弾かれるので、受けずにくぐる。振り下ろしは盾で受けられる。
  // 穢れが濃いと振りかぶりが縮む分は、予兆の始まりが遅れたものとして数える（速く振られるほど気づくのが間に合いにくい）。
  if (u.form === 'headsman') {
    const H = K.HEADSMAN;
    if ((u.sweepT ?? 0) > 0) return { elapsed: Math.max(0, H.sweep - u.sweepT!), total: H.sweep, after: 0.1, reach: H.sweepR + 10, parry: false, block: false, side: false, x: u.x, y: u.y };
    if ((u.chopT ?? 0) > 0) return { elapsed: Math.max(0, H.chop - u.chopT!), total: H.chop, after: 0.1, reach: H.chopR + 10, parry: false, block: true, side: false, x: u.x, y: u.y };
    return null;
  }
  if (u.kind === 'horse' && ((u.rearT ?? 0) > 0 || (u.dashT ?? 0) > 0)) {
    const elapsed = (u.rearT ?? 0) > 0 ? K.CHARGE.rear - u.rearT! : K.CHARGE.rear + K.CHARGE.time - u.dashT!;
    // 走り抜けるまでが一撃の続き（跳んだ後も、走り終えるまでは持ち場へ戻って通り道に立たない）。
    return { elapsed, total: K.CHARGE.rear + K.CHARGE.time, after: 0.2, reach: K.CHARGE.max + 20, parry: false, block: true, side: true, x: u.x, y: u.y };
  }
  if (u.hang && (u.dropT ?? 0) > 0) return { elapsed: K.HANG.warn - u.dropT!, total: K.HANG.warn, after: 0.2, reach: K.HANG.r, parry: false, block: true, side: false, x: u.x, y: u.y };
  // 根は狙った者の足元から突き出る。下から来るので盾では受けられない（主人公と同じ）。
  if (u.kind === 'tree' && (u.rootWarn ?? 0) > 0) return { elapsed: K.TREE.warn - u.rootWarn!, total: K.TREE.warn, after: 0.2, reach: K.TREE.spike + ROOT_MARGIN, parry: false, block: false, side: false, x: u.rootX!, y: u.rootY! };
  return null;
}

/** 根の出る所からこれだけ外までの者も、自分の足元と見て応じる（盛り上がる土の縁に立つ者）。 */
const ROOT_MARGIN = 6;
/** 突進の通り道の幅（体の当たる近さに、少しの余り）。 */
const PATH_W = 18;

/**
 * その予兆の一撃が自分に来るか。狙われているか、吊られ屍の真下近く・根の出る所にいるか、突進の通り道に立っているか
 * （狙われていなくても、通り道にいれば当たる）。
 */
function aimsAt(u: Undead, t: Tell, me: Fighter): boolean {
  if (targetsMe(u, me)) return true;
  if (u.hang || u.kind === 'tree') return Math.hypot(t.x - me.x, t.y - me.y) < t.reach;
  // 首切り役人の大斧は、狙った者だけでなく、振る扇の内にいる者を皆打つ。
  if (u.form === 'headsman') {
    const H = tellK().HEADSMAN, arc = (u.sweepT ?? 0) > 0 ? H.sweepArc : H.chopArc;
    return Math.hypot(me.x - u.x, me.y - u.y) < t.reach && Math.abs(angleDiff(u.heading, Math.atan2(me.y - u.y, me.x - u.x))) < arc + 0.2;
  }
  if (t.side && (u.dashX || u.dashY)) {
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0, rx = me.x - u.x, ry = me.y - u.y;
    const along = rx * dx + ry * dy;
    return along > 0 && along < t.reach && Math.abs(rx * -dy + ry * dx) < PATH_W;
  }
  return false;
}

/**
 * 自分に来る一撃の予兆に、もう気づいた敵（応じる相手）。気づくのは予兆が始まってから reactOf の秒が過ぎた所で、
 * 一撃が届くまでに残りがなければ間に合わない。壁の向こうの敵・届かない遠さの敵は数えない。いくつもあれば、盾で受けられない・
 * 横へ跳ばないとよけられない一撃を先に選ぶ。
 */
export function threatOf(g: Game, me: Fighter, skill: number): Undead | null {
  let react = -1, first: Undead | null = null;
  for (const u of g.undead) {
    if (!u.winding && !u.crouchT && !u.leapT && !u.rearT && !u.dashT && !u.dropT && !u.rootWarn && !u.stompT && !u.sweepT && !u.chopT) continue;
    const t = tellOf(u);
    if (!t) continue;
    if (Math.abs(t.x - me.x) > t.reach || Math.hypot(t.x - me.x, t.y - me.y) > t.reach || !aimsAt(u, t, me)) continue;
    if (react < 0) react = reactOf(g, skill, me.x, me.y);
    if (t.elapsed < react || t.elapsed >= t.total) continue;
    if (wallBetween(g.world, me.x, me.y, t.x, t.y)) continue;
    // 盾で受けられない・横へ跳ばないとよけられない一撃を先に応じる（受けて済む一撃に構えている間に、根や突進を見落とさない）。
    if (!t.block || t.side) return u;
    first ??= u;
  }
  return first;
}

/** 跳び退く遠さ（跳ぶ間に進むおよその道のり。主人公と同じ跳び方）。 */
const DODGE_REACH = DODGE.speed * DODGE.time * 0.5;

/** 跳んだ先に味方が立っているとみなす近さ。 */
const MATE_GAP = 10;
/** (x, y) に自分でない味方（住民・騎士・主人公）が立っているか。 */
function mateAt(g: Game, me: Fighter, x: number, y: number): boolean {
  const near = (ox: number, oy: number) => Math.abs(ox - x) < MATE_GAP && Math.hypot(ox - x, oy - y) < MATE_GAP;
  const k = g.body;
  if (!k.dead && k.inside == null && near(k.x, k.y)) return true;
  for (const n of g.npcs) if (npcAfoot(g, n) && !(me.kind === 'npc' && n.id === me.id) && near(n.x, n.y)) return true;
  for (const r of g.residents) if (r.alive && r.inside == null && !(me.kind === 'resident' && r.id === me.id) && r.id !== g.heroRid && near(r.x, r.y)) return true;
  return false;
}

/**
 * 跳ぶ向き（長さ 1）。まっすぐ来る突進には横へ（自分のいる側へ）、ほかは敵から離れる向きへ（真後ろが塞がれば斜め後ろ・横へ）。
 * 跳んだ先に立てない・壁を越える・味方が立っている向きしかなければ null（跳べない）。
 */
export function dodgeDir(g: Game, me: Fighter, u: Undead, ok: (x: number, y: number) => boolean): { x: number; y: number } | null {
  const free = (ux: number, uy: number) => {
    const x = me.x + ux * DODGE_REACH, y = me.y + uy * DODGE_REACH;
    return ok(x, y) && ok(me.x + ux * DODGE_REACH * 0.5, me.y + uy * DODGE_REACH * 0.5) && !wallBetween(g.world, me.x, me.y, x, y) && !mateAt(g, me, x, y);
  };
  const tell = tellOf(u);
  if (tell?.side) {
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0;
    const side = (me.x - u.x) * -dy + (me.y - u.y) * dx >= 0 ? 1 : -1;
    for (const sg of [side, -side]) if (free(-dy * sg, dx * sg)) return { x: -dy * sg, y: dx * sg };
    return null;
  }
  // 一撃の来る所から離れる（根の真上に立っていれば、樹から離れる）。
  let fx = tell?.x ?? u.x, fy = tell?.y ?? u.y;
  if (Math.hypot(me.x - fx, me.y - fy) < 1) { fx = u.x; fy = u.y; }
  const dx = me.x - fx, dy = me.y - fy, l = Math.hypot(dx, dy) || 1;
  for (const t of [0, 0.6, -0.6, 1.2, -1.2]) {
    const c = Math.cos(t), sn = Math.sin(t);
    const ux = (dx / l) * c - (dy / l) * sn, uy = (dx / l) * sn + (dy / l) * c;
    if (free(ux, uy)) return { x: ux, y: uy };
  }
  return null;
}

/**
 * いま跳んでよい時か。まっすぐ来る突進は、嘶く間は的の方へ向きを合わせ続けるので、走り出して向きが決まってから横へ跳ぶ
 * （先に跳ぶと、跳んだ先へ向け直されて跳び損になる）。ほかは気づいたらすぐ跳ぶ。
 */
export function dodgeReady(u: Undead): boolean {
  return !tellOf(u)?.side || (u.dashT ?? 0) > 0;
}

/** その予兆の一撃を盾で受けられるか（根のように下から来るものは受けられない）。 */
export function blockable(u: Undead): boolean {
  return tellOf(u)?.block ?? true;
}

/** 跳び始める（主人公の回避と同じスタミナ・速さ・打たれない間。arms.ts の DODGE）。 */
export function startDodge(g: Game, o: Tiring & { x: number; y: number; dodge?: Dodge }, max: number, dir: { x: number; y: number }): void {
  o.dodge = { vx: dir.x * DODGE.speed, vy: dir.y * DODGE.speed, t: 0 };
  o.stamina = Math.max(0, (o.stamina ?? max) - DODGE.cost);
  o.staminaDelay = DODGE.delay;
  g.play('dodge', o.x, o.y, 0.6);
  g.addFx({ kind: 'dust', x: o.x, y: o.y, z: 0, life: 0.5 });
}

/** 跳んでいる間を 1 フレーム進める（だんだん遅くなり、立てない所・壁の手前で止まる）。跳んでいれば true。 */
export function stepDodge(g: Game, o: { x: number; y: number; dodge?: Dodge }, dt: number, ok: (x: number, y: number) => boolean): boolean {
  const d = o.dodge;
  if (!d) return false;
  const f = Math.max(0, 1 - d.t / DODGE.time);
  const nx = o.x + d.vx * f * dt, ny = o.y + d.vy * f * dt;
  if (ok(nx, ny) && !wallBetween(g.world, o.x, o.y, nx, ny)) { o.x = nx; o.y = ny; }
  d.t += dt;
  if (d.t >= DODGE.time) o.dodge = undefined;
  return true;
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
    if (!npcAfoot(g, n) || n.sid !== s.id || (me.kind === 'npc' && n.id === me.id)) continue;
    // その敵の方を向いている騎士だけ（そばで休んでいる・ほかの敵と戦っている騎士の向きは空いている）。
    if (Math.hypot(n.x - u.x, n.y - u.y) <= R && Math.abs(angleDiff(n.facing, Math.atan2(u.y - n.y, u.x - n.x))) < 0.8) out.push(n);
  }
  const k = g.body;
  if (!k.down && bodyLevel(g) === H_GROUND_ && Math.hypot(k.x - u.x, k.y - u.y) <= R) out.push(k);
  return out;
}

/**
 * 気づいた予兆への応じ方の決め（§44）。一人の守り手について、予兆ごとに一度だけ決めた物（foe・start は予兆が始まった時・parry・dodge・
 * end はその一撃が届き終えるまで・jumped はもう跳んだ）と、前に弾いた時 last（nowOf の時）を持つ。何体にも狙われていても、予兆ごとに決めは一つ。
 */
export interface ParryPlan { last: number; plans: { foe: number; start: number; parry: boolean; dodge: boolean; end: number; jumped?: boolean }[] }
type Plan = ParryPlan['plans'][number];

const planKey = (me: Fighter): string => (me.kind === 'npc' ? 'n' : 'r') + me.id;
const nowOf = (g: Game): number => g.clock.day * 1e4 + actionTime(g.clock);
/** 予兆の始まりが同じとみなすずれ（秒）。 */
const SAME_START = 0.1;
/** u がいま予兆の途中なら、決めた時と同じ予兆か（怯んで振りかぶり直した・次の予兆に入ったなら別）。予兆が終わって一撃が届く所なら true。 */
const sameTell = (u: Undead, p: Plan, now: number): boolean => {
  const t = tellOf(u);
  return !t || Math.abs(now - t.elapsed - p.start) < SAME_START;
};
/** 決めた時の予兆（とその一撃）が、まだ続いているか。 */
const live = (g: Game, p: Plan, now: number): boolean => {
  if (now > p.end) return false;
  const u = g.undead.find((o) => o.id === p.foe);
  return !!u && u.deadT <= 0 && sameTell(u, p, now);
};
/** その決めが、いま届いた u の一撃の物か（前の予兆で決めた物では応じられない）。 */
const sameBlow = (u: Undead, p: Plan, now: number): boolean => p.foe === u.id && now <= p.end && sameTell(u, p, now);

/** 弾ける敵の一撃か（重すぎる主・人狼・突進・下から来るもの・鴉は弾けない。主人公と同じ）。 */
export function canParry(u: Undead): boolean {
  return PARRIABLE.has(u.kind) && !u.boss;
}

/** 予兆への応じ方：弾く・跳び退く・盾で受ける。 */
export type Answer = 'parry' | 'dodge' | 'guard';

/**
 * 気づいた予兆 u にどう応じるか（§44）。弾ける一撃なら弾きにいくか（arms.ts の parryChance）、弾かなければ跳び退くか（dodgeChance）を、
 * どちらも技・気づいてから一撃までの余裕・傷から重みを付け、一つの予兆に一度だけ決める（毎フレーム振り直すと、いつかは必ず弾く・跳ぶことになるため）。
 * どちらでもなければ盾で受ける。盾で受けられない時は跳ぶ方へ寄せる。ほかの敵の振りかぶりを弾こうと構えている間は、その構えのまま待つ。
 * 前に弾いてから PARRY.cd の間は弾きにいかず、松明を持つ手では弾かない（主人公と同じ）。
 */
export function decide(g: Game, me: Fighter, u: Undead, skill: number, hurt: boolean): Answer {
  const tell = tellOf(u);
  if (!tell) return 'guard';
  const now = nowOf(g), start = now - tell.elapsed, key = planKey(me);
  let book = g.parryPlan.get(key);
  if (!book) g.parryPlan.set(key, (book = { last: -1e9, plans: [] }));
  book.plans = book.plans.filter((p) => live(g, p, now));
  // 弾こうと構えている間は、ほかの弾ける一撃にもその構えのまま待つ。弾けない一撃（突進・根など）は構えでは防げないので、決め直す。
  if (book.plans.some((p) => p.parry) && tell.parry && canParry(u)) return 'parry';
  const had = book.plans.find((p) => p.foe === u.id);
  if (had) return had.parry ? 'parry' : had.dodge ? 'dodge' : 'guard';
  const slack = tell.total - reactOf(g, skill, me.x, me.y);
  let parry = false;
  // 松明を持つ手では弾けない（気づいたことは覚える：構えている間は持ち替えない。hands.ts）。
  const torch = (holdsTorchL ??= holdsTorch_)(g, key);
  if (tell.parry && canParry(u) && now - book.last >= PARRY.cd && !torch) parry = g.rng.chance(parryChance(skill, slack, hurt));
  // 盾で受けられない時（松明の手・下から来る根）は、受けると決めても打たれるだけなので、跳ぶ方へ寄せる。
  const dodge = !parry && g.rng.chance(dodgeChance(skill, slack, hurt, torch || !tell.block));
  book.plans.push({ foe: u.id, start, parry, dodge, end: start + tell.total + tell.after });
  return parry ? 'parry' : dodge ? 'dodge' : 'guard';
}

/**
 * 自分に来る一撃の予兆に気づいていれば応じる（住民の守り手と騎士で同じ。§44・§47）。弾く・盾で受けるならその場で構えて待ち、
 * 跳ぶなら跳び始める（突進は向きが決まるまで身構えて待つ）。跳べなければ盾で受ける。
 * 足を止めて向き合う敵を返す（呼ぶ側はその敵を向いて、ほかに何もしない）。応じなくてよい（予兆に気づいていない・
 * 松明の手や下から来る根で受けられない）なら null で、そのまま戦う。max はスタミナの上限。
 */
export function answerTell(g: Game, me: Fighter, o: Tiring & { x: number; y: number; dodge?: Dodge }, skill: number, hurt: boolean, max: number): Undead | null {
  const th = threatOf(g, me, skill);
  if (!th) return null;
  let ans = decide(g, me, th, skill, hurt);
  if (ans === 'dodge') {
    if (!dodgeReady(th)) return th;
    const dir = canDodge(o) ? dodgeDir(g, me, th, (x, y) => residentPassable(g.world, g.world.cellOf(x, y))) : null;
    if (dir) {
      startDodge(g, o, max, dir);
      couldNotDodge(g, me, th); // 跳ぶのはこの予兆に一度だけ
      const p = g.parryPlan.get(planKey(me))?.plans.find((q) => q.foe === th.id);
      if (p) p.jumped = true; // 跳んだ者は、その予兆の間も盾を構えた者と数えない（構えの姿・スタミナの戻り）
      return th;
    }
    couldNotDodge(g, me, th); // 跳べなければ盾で受ける
    ans = 'guard';
  }
  // 松明の手・下から来る根は盾で受けられないので、構えずにそのまま戦う。
  if (ans === 'parry' || (!(holdsTorchL ??= holdsTorch_)(g, planKey(me)) && blockable(th))) return th;
  return null;
}

/** 気づいた振りかぶり u を、その場で構えて弾きにいくか（decide の決めのうち、弾くか）。 */
export function willParry(g: Game, me: Fighter, u: Undead, skill: number, hurt: boolean): boolean {
  return decide(g, me, u, skill, hurt) === 'parry';
}

/**
 * 跳ぶと決めたが跳べなかった（スタミナが足りない・跳ぶ所がない）、または跳び終えた：その予兆には、あとは盾で受ける
 * （跳び終えても予兆が続いていれば、もう一度跳んでスタミナを二度使わないように）。
 */
export function couldNotDodge(g: Game, me: Fighter, u: Undead): void {
  const p = g.parryPlan.get(planKey(me))?.plans.find((o) => o.foe === u.id);
  if (p) p.dodge = false;
}

/** 気づいた予兆が、まだ一つでも続いているか（その間は盾と松明を持ち替えない。hands.ts）。 */
export function busy(g: Game, me: Fighter): boolean {
  const book = g.parryPlan.get(planKey(me));
  if (!book) return false;
  const now = nowOf(g);
  return book.plans.some((p) => live(g, p, now));
}

/** 盾を構えて受けると決めた予兆が続いているか（構えの姿を描くため。弾く構えも含む。盾で受けられない一撃には構えない）。 */
export function guarding(g: Game, me: Fighter): boolean {
  const book = g.parryPlan.get(planKey(me));
  if (!book) return false;
  const now = nowOf(g);
  return book.plans.some((p) => !p.dodge && !p.jumped && live(g, p, now) && blockable(g.undead.find((o) => o.id === p.foe)!));
}

/** 松明を持つ手か（手の一撃の火の上乗せに使う）。 */
export function torchHand(g: Game, me: Fighter): boolean {
  return (holdsTorchL ??= holdsTorch_)(g, planKey(me));
}

/** 盾を構えているか（構えている間はスタミナの戻りが遅い。主人公と同じ。§44）。松明の手には盾がない。 */
export function braced(g: Game, me: Fighter): boolean {
  return guarding(g, me) && !torchHand(g, me);
}

/** その一撃の予兆に気づいていたか（跳ばずに間合いに残っていれば、盾で受ける。§44）。 */
export function noticed(g: Game, u: Undead, me: Fighter): boolean {
  const now = nowOf(g);
  return !!g.parryPlan.get(planKey(me))?.plans.some((o) => sameBlow(u, o, now));
}

/** 弾こうと構えている間か（構えの姿を描くため）。 */
export function parrying(g: Game, me: Fighter): boolean {
  const book = g.parryPlan.get(planKey(me));
  if (!book) return false;
  const now = nowOf(g);
  return book.plans.some((p) => p.parry && live(g, p, now));
}

/**
 * 弾こうと構えていた者が、その一撃を正面から受けて弾く（§44）。弾けば true（傷は受けない）。facing はその者の向き。
 * 弾いた敵はよろめき、構えも崩れる（主人公のパリィと同じ。画面の揺れと止めは主人公の時だけ）。
 */
export function parryBlow(g: Game, u: Undead, me: Fighter, facing: number): boolean {
  const book = g.parryPlan.get(planKey(me));
  const now = nowOf(g);
  const p = book?.plans.find((o) => o.parry && sameBlow(u, o, now));
  if (!book || !p) return false;
  if (Math.abs(angleDiff(facing, Math.atan2(u.y - me.y, u.x - me.x))) >= 1.25) return false;
  p.parry = false;
  book.last = now;
  (parriedL ??= parried_)(g, u, me.x, me.y);
  return true;
}
let parriedL: typeof parried_ | undefined;
