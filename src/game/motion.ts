// 住民の動きの拍子（描く姿のフレームと、打つ音・木屑が出る瞬間をそろえる）。ゲームの規則には響かない。
// 働く：振り上げる途中 → 振り上げ切る（溜め） → 打つ → 跳ね返り を、拍子ひとつ（r.anim で BEAT）で回す。打つ瞬間に音と木屑・石片を出す。
// 攻撃：溜め → 打つ（ここで当たる） → 振り抜く → 戻る。当たった後の姿は r.strikeT（当てて・放ってからの秒数）で決める。
import { DOWN_BLEED } from './constants';
import type { Game } from './game';
import type { Resident } from './types';
import { onTop } from './height';
import { personAt as personAt_ } from './whereabouts';
import { parrying } from './brawl';
/** 人の居場所（whereabouts.ts）。毎フレーム住民の数だけ呼ぶので、手元に写す。 */
const personAt = personAt_;

/** 手にする物（描く時に、務めの道具の代わりに持たせる。art の Hold と同じ）。 */
export type Hold = 'axe' | 'pick' | 'hammer' | 'bow' | 'stone' | 'tend' | 'knife' | 'pluck' | 'pray' | 'reap' | 'hoe' | 'smith' | 'butcher' | 'rope';

/** 働く拍子ひとつの長さ（r.anim の単位。木を切る・石を割る時は r.anim が 1 秒に 3 進むので、0.8 秒に一振り）。 */
export const BEAT = 2.4;
/** 木を切る・石を割る間に r.anim が 1 秒に進む量（住民と、木を伐る主人公で同じ）。 */
export const WORK_RATE = 3;
/** 主人公の手作業ごとの拍子の速さ（作業の秒数に掛けて、働く姿の拍子 BEAT の単位にする。住民の同じ仕事の r.anim と同じ速さ）。 */
export const CHANNEL_RATE: Record<string, number> = {
  chop: WORK_RATE, mine: WORK_RATE, salvage: WORK_RATE, build: WORK_RATE, forge: WORK_RATE, herb: WORK_RATE, altar: WORK_RATE,
  tend: 2.5, harvest: 2.5, butcher: 2, tendwound: 2,
};
/** 鐘の綱を一度引く秒数（大きな鐘は、何度か引いて揺れを付けてから鳴る）。 */
export const ROPE_PULL = 1.5;

/** 主人公の手作業の姿：手にする物（なければ務めの道具の働く姿）と、働く姿のフレーム。attack は手の武器で打つ（祭壇を砕く）。 */
export interface HeroWork { hold?: Hold; frame: number; attack?: boolean }

/**
 * 主人公の手作業（g.body.channel）の姿。住民の同じ仕事と同じ物を持ち、同じ拍子で動く（描くためだけ）。
 * 司祭の弔い・清めは司祭の祈りの姿、薬師の薬草摘みは鎌のまま（住民と同じ）。手作業でなければ null。
 */
export function heroWork(c: { kind: string; t: number } | null | undefined, job: string | undefined): HeroWork | null {
  if (!c) return null;
  const beat = (rate: number) => workFrame(c.t * rate);
  switch (c.kind) {
    case 'chop': return { hold: 'axe', frame: beat(WORK_RATE) };
    case 'mine': case 'salvage': return { hold: 'pick', frame: beat(WORK_RATE) };
    case 'build': return { hold: 'hammer', frame: beat(WORK_RATE) };
    case 'forge': return { hold: 'smith', frame: beat(WORK_RATE) };
    case 'tend': return { hold: 'hoe', frame: beat(2.5) };
    case 'harvest': return { hold: 'reap', frame: beat(2.5) };
    case 'herb': return { hold: job === 'herbalist' ? undefined : 'pluck', frame: beat(WORK_RATE) };
    case 'butcher': return { hold: 'butcher', frame: beat(2) };
    case 'tendwound': return { hold: 'tend', frame: beat(2) };
    case 'bury': case 'cleanse': return job === 'priest' ? { frame: priestFrame(c.t) } : { hold: 'pray', frame: prayFrame(c.t) };
    case 'keep': case 'swear': case 'unbind': return { hold: 'pray', frame: prayFrame(c.t) };
    case 'bell': return { hold: 'rope', frame: workFrame((c.t * BEAT) / ROPE_PULL) };
    // 祭壇は手の武器で打ち続ける：溜め（振り上げる途中・振り上げ切る）→ 打つ → 振り抜く。
    case 'altar': return { attack: true, frame: [0, 0, 1, 2][beat(WORK_RATE)] };
  }
  return null;
}

/** 道具を握る手作業か（松明を地面に立てる。祭壇は手の武器で打つので、松明は手に持ったまま）。 */
export function plantsTorch(kind: string | undefined): boolean {
  return kind != null && kind !== 'altar';
}

/** 拍子の中で打つ所（0〜1）。ここで「打つ」のフレームに入り、音と木屑が出る。 */
const HIT_AT = 0.55;

/** 働く姿のフレーム（0 振り上げる途中・1 振り上げ切る・2 打つ・3 跳ね返り）。溜めを長く、打つのは一瞬。 */
export function workFrame(anim: number): number {
  const p = (((anim / BEAT) % 1) + 1) % 1;
  return p < 0.25 ? 0 : p < HIT_AT ? 1 : p < 0.68 ? 2 : 3;
}

/** prev から now へ進む間に、打つ瞬間を越えたか。 */
export function beatHit(prev: number, now: number): boolean {
  return Math.floor(prev / BEAT - HIT_AT) !== Math.floor(now / BEAT - HIT_AT);
}

/** 狩り：一矢ごとの秒数（弓を上げてから放つまで）と、放った後に弓を下ろすまでその場に立つ秒数（residents.ts の hunt）。 */
export const HUNT_SHOT = 2.2, HUNT_FOLLOW = 0.4;

/**
 * 狩りの姿のフレーム（0 弓を上げて矢をつがえる・1 引き絞って狙う・2 放つ・3 弓を下ろす）。task.t は弓を上げ始めてから
 * （射た後は放ってから）の秒数、task.n は射た数。引き絞ってからしばらく狙いを定め、放つ。
 */
export function huntFrame(t: { t: number; n?: number }): number {
  const s = t.t;
  if ((t.n ?? 0) > 0) {
    if (s < 0.22) return 2;
    if (s < 0.6) return 3;
  }
  return s < 1.1 ? 0 : 1;
}

/** 祈る姿の一巡りの秒数。 */
export const PRAY_CYCLE = 4;

/**
 * 祈る姿のフレーム（0 手を合わせる・1 頭を垂れていく・2 深く頭を垂れる・3 頭を上げていく）。打つ拍子より遅く、
 * 手を合わせたまま静かにいる間を長くとる。t は祈り始めてからの秒数。
 */
export function prayFrame(t: number): number {
  const p = ((t % PRAY_CYCLE) + PRAY_CYCLE) % PRAY_CYCLE;
  return p < 2.2 ? 0 : p < 2.6 ? 1 : p < 3.5 ? 2 : 3;
}

/**
 * 司祭が弔い・清めで祈る姿のフレーム（0 両手を天へ掲げる・1 手を合わせて頭を垂れる）。祈りの一巡り（PRAY_CYCLE）ごとに、
 * 癒しの音の鳴る時に掲げ、残りは手を合わせて静かにいる。t は祈り始めてからの秒数。
 */
export function priestFrame(t: number): number {
  const p = ((t % PRAY_CYCLE) + PRAY_CYCLE) % PRAY_CYCLE;
  return p < 1.4 ? 0 : 1;
}

/** 働く姿のフレーム（狩りは矢を放つ拍子、祈りはゆっくりの拍子、ほかは打つ拍子）。hold は手にする物（holdOf）。 */
export function workFrameOf(r: Resident, hold?: Hold): number {
  if (r.task?.kind === 'hunt') return huntFrame(r.task);
  if (hold === 'pray' && r.task) return prayFrame(r.task.t);
  if (r.job === 'priest' && (r.task?.kind === 'rite' || r.task?.kind === 'cleanse')) return priestFrame(r.task.t);
  return workFrame(r.anim);
}

/** 地面での一突き・一振り：溜めの秒数と、当たるまでの秒数（residents.ts の夜番・見張りの攻撃）。 */
export const MELEE_WIND = 0.3, MELEE_HIT = 0.45;
/** 弓を引き絞る秒数・石を持ち上げる秒数（residents.ts の shoot と同じ）。 */
export const BOW_DRAW = 0.6, DROP_WIND = 0.5;

/**
 * 攻撃の姿のフレーム。攻撃していなければ -1。
 * 地面：溜め（0）→ 打つ（1）→ 当てた後に振り抜く（2）→ 戻る（3）。弓：つがえる（0）→ 引き絞る（1）→ 放つ（2）→ 下ろす（3）。
 * 石：持ち上げる（0）→ 投げ下ろす（1）→ 振り下ろし切る（2）→ 戻る（3）。
 */
export function attackFrame(r: Resident, hold?: Hold): number {
  const s = r.strikeT ?? 9;
  if (hold === 'bow') {
    if (r.attackT > 0) return r.attackT < BOW_DRAW * 0.3 ? 0 : 1;
    return s < 0.22 ? 2 : s < 0.45 ? 3 : -1;
  }
  if (hold === 'stone') {
    if (r.attackT > 0) return 0;
    return s < 0.18 ? 1 : s < 0.38 ? 2 : s < 0.6 ? 3 : -1;
  }
  if (r.attackT > 0) return r.attackT < MELEE_WIND ? 0 : 1;
  return s < 0.12 ? 2 : s < 0.3 ? 3 : -1;
}

/**
 * 手にする物。見張り台・石壁の上（登り切った所）では弓、矢が尽きたら石。木を切る間は斧、石を割る・瓦礫から拾う間はつるはし、
 * 建てる間は槌（どの務めでも）、司祭のいない弔いと、墓地・聖堂で祈る間は手を合わせ、薬草を摘む間は素手（薬師は鎌のまま）、実った畑を刈り入れる間は素手で穂の束、矢を作る間は小刀と矢柄。運んで帰る途中は、務めの道具に戻す。子どもは持ち替えない。
 */
export function holdOf(g: Game, r: Resident): Hold | undefined {
  if (r.age < 15) return undefined;
  const pe = g.watchPerch.get(r.id);
  if (pe && onTop(pe)) {
    const s = g.settlement(r.sid);
    if (!s) return undefined;
    // 踏み台の上で柵越しに突いている間・矢が尽きた時は、手の武器（§36）。
    if (pe.perch.fence != null) return g.watchFoe.has(r.id) || (s.arrows ?? 0) < 1 ? undefined : 'bow';
    return (s.arrows ?? 0) >= 1 ? 'bow' : s.stock.stone >= 1 ? 'stone' : undefined;
  }
  // 昼に鴉を射る狩人は弓（§28）。
  if ((g.crowShot.get(r.id) ?? -1) > g.clock.day * 1e4 + g.clock.t) return 'bow';
  // 倒れた者のそばで傷を縛る（§45）：手当てと同じく、両手をかざす。
  if (g.rescuers.has(r.id)) return 'tend';
  const t = r.task;
  if (!t || t.phase >= 2) return undefined;
  if (t.kind === 'chop') {
    const k = g.world.props[t.targetId]?.kind;
    // 薬草は、薬師なら鎌で刈り、ほかの者は素手でしゃがんで摘む（鍬・槌・弓で摘まない）。
    return k === 'tree' ? 'axe' : k === 'herb' && r.job !== 'herbalist' ? 'pluck' : undefined;
  }
  if (t.kind === 'mine' || t.kind === 'salvage') return 'pick';
  if (t.kind === 'build') return 'hammer';
  // 手当て：相手のそばで、両手をかざす（§40）。
  if (t.kind === 'heal' && t.phase === 1) return 'tend';
  // 司祭のいない集落で弔う者は、亡骸の前に片膝をつき、手を合わせて祈る（司祭は司祭の祈りの姿のまま）。
  if (t.kind === 'rite' && t.phase === 1 && r.job !== 'priest') return 'pray';
  // 墓守が墓地で、祓い手が聖堂の前で祈る時も、着いてからは同じ姿（t.t は着いてからの秒数）。
  if (t.kind === 'pray' && t.t > 0) return 'pray';
  // 実った畑の刈り入れ：鍬を置き、かがんで穂を束ねて引き抜く（耕す・世話は鍬のまま）。
  if (t.kind === 'farm' && t.phase === 1 && (g.building(t.targetId)?.growth ?? 0) >= 1) return 'reap';
  // 矢を作る：しゃがんで、左手の矢柄を右手の小刀で削る。
  if (t.kind === 'fletch' && t.phase === 1) return 'knife';
  return undefined;
}

/** 地面に立つ住民の描く姿（見張り台・石壁の上と、その登り降りは watch.ts の poseOf がある時に renderer.ts が別に決める）。 */
export type GroundPose = 'idle' | 'walk' | 'work' | 'attack' | 'down' | 'fallen';

/**
 * 地面にいる住民を描く姿とフレームと、手にする物。renderer.ts の drawResident が使う（テストからも、描く姿をこれで見る）。
 * 夜明けに人へ戻って眠る人狼は倒れた姿。攻撃の最中（'fight' で攻撃のフレームがある間）は攻撃、働く間は働く姿、ほかは歩く・立つ。
 */
export function groundPose(g: Game, r: Resident): { pose: GroundPose; frame: number; hold: Hold | undefined } {
  if (r.slumberT != null) return { pose: 'down', frame: Math.floor(r.anim), hold: undefined };
  if (r.down) return { pose: 'fallen', frame: fallenFrame(r.down.since, r.down.t / DOWN_BLEED), hold: undefined };
  const hold = holdOf(g, r);
  const af = r.state === 'fight' ? attackFrame(r, hold) : -1;
  if (af >= 0) return { pose: 'attack', frame: af, hold };
  // 振りかぶりを弾こうと構えている間は、武器を振り上げた溜めの姿で待つ（§44）。
  if (r.state === 'fight' && !hold && parrying(g, { kind: 'resident', id: r.id, x: r.x, y: r.y })) return { pose: 'attack', frame: 0, hold };
  if (r.state === 'work') return { pose: 'work', frame: workFrameOf(r, hold), hold };
  return { pose: r.moving ? 'walk' : 'idle', frame: Math.floor(r.anim), hold };
}

/**
 * 倒れ伏した者のもがくフレーム（§45）：上体を沈める（0）と、片肘で持ち上げて手を伸ばす（1）を、ゆっくり行き来する。
 * 血が減る（left が 0 へ近づく）ほど、持ち上げる間が短く、沈んでいる間が長くなる（弱っていく）。主人公も同じ。
 */
export function fallenFrame(since: number, left: number): 0 | 1 {
  const l = Math.max(0, Math.min(1, left));
  const period = 1.6 + (1 - l) * 2.2, up = 0.5 * l + 0.15;
  return (since / period) % 1 < up ? 1 : 0;
}

/** 屍者が振り下ろす姿を、当たる前に見せる秒数（溜めの短い種類は、溜めの 4 割まで）。 */
export const UNDEAD_STRIKE = 0.12;

/**
 * 屍者の振りの姿のフレーム（0 溜め・1 振り下ろす）。wind は当たるまでの秒（USTATS）。当たる少し前に振り下ろす姿へ移る。
 * 移る時を種類の溜めに合わせる：決まった秒で移すと、溜めの短い者は振り下ろす姿を見せないまま当たり、長い者は振り下ろしたまま待つ。
 */
export function undeadSwingFrame(attackT: number, wind: number): 0 | 1 {
  return attackT < wind - Math.min(UNDEAD_STRIKE, wind * 0.4) ? 0 : 1;
}

/** 地を這う・背の低い敵（槍は斜め下へ突く。§38）。 */
const LOW = new Set(['dog', 'beetle', 'worm']);
/**
 * 槍を突く高さ（§38。描くためだけで、当たりの決まりは変えない）：(x, y) から向き heading の前、reach 以内でいちばん近い敵が、
 * 低い敵なら -1（斜め下）、宙を舞う鴉なら 1（斜め上）、ほかは undefined（胸の高さで水平）。
 */
export function aimAt(g: Game, x: number, y: number, heading: number, reach: number): -1 | 1 | undefined {
  let best: Game['undead'][number] | null = null, bd = reach;
  const c = Math.cos(heading), s = Math.sin(heading);
  for (const u of g.undead) {
    if (u.deadT > 0 || u.hp <= 0 || u.burnT > 0 || u.lurk || u.hang) continue; // 突けない相手（焼け崩れる・潜む・吊られた屍）は見ない
    const dx = u.x - x, dy = u.y - y, d = Math.hypot(dx, dy);
    if (d >= bd || dx * c + dy * s < d * 0.7) continue; // 前のおよそ 45 度の内
    bd = d; best = u;
  }
  if (!best) return undefined;
  if (LOW.has(best.kind)) return -1;
  if (best.kind === 'crow' && (best.fly ?? 0) > 3) return 1;
  return undefined;
}

/**
 * いま手当てしている所（§40。描くためだけ）：手当てする者のいる所 (x, y)、受ける者の体 (px, py)、手当ての経った秒 t。
 * 近くに敵がいて待っている間（t が 0）は数えない。
 */
export function tendings(g: Game): { x: number; y: number; px: number; py: number; t: number }[] {
  const out: { x: number; y: number; px: number; py: number; t: number }[] = [];
  for (const r of g.living) {
    const t = r.task;
    if (!t || t.kind !== 'heal' || t.phase !== 1 || t.t <= 0 || r.inside != null) continue;
    const o = g.resident(t.targetId);
    const at = o && personAt(g, o);
    if (!at) continue;
    out.push({ x: r.x, y: r.y, px: at.x, py: at.y, t: t.t });
  }
  return out;
}

