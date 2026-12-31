import { canLoosen, shedLoad } from './loosen';
import { count } from './duel';
import { structureCells } from './structure-cells';
import { BUILDS } from './builds';
import { WALK_THROUGH } from './footprint';
import { freeFraction } from './ground-path';
import { flank, sideHit, type Vertebra } from './eel';
import { GIANTS, joint, jointFaces, openJoint, braced, shell } from './giants';
import { canImpact } from './impact';
import { drawLife, wounded } from './draining';
import { virtueOnHurt } from './virtues';
import { wornHurt } from './accessories';
import { contact, struck } from './weapon-tech';
import { blocked, facesShield } from './shield';
// 当たりと傷。主人公・仲間・罠の一打は hitFoe に、敵の一打は foeStrike に集まる。
import { hypot } from '../core/math';
import { afflict, bleed, burn, rot } from './ailments';
import type { Game } from './game';
import type { Ally, Foe, Hit, Structure, Wound } from './types';
import { FOES, woundHeight } from './foes';
import { LIMITS, armorCut, foeHp, drainK, HARDNESS, DEPTH, depthFactor } from './scale';
import { onHeroHit, onHeroKill, onHeroHurt } from './triggers';
import { foeDied } from './death';
import { drink, escort } from './champions';
import { affinity } from './matchup';
import { duelHit } from './virtues';
import { aid } from './kindling';

export function pushFactor(f: Foe): number {
  return GIANTS[f.kind] ? 0.32 : f.rank === 3 ? 0.12 : f.rank === 2 ? 0.35 : f.rank === 1 ? 0.6 : 1;
}

// 罠や装備を重ねても、次の拘束までに必ず歩ける間を残す。
export function bindFeet(f: Foe, seconds: number): void {
  if (f.rank === 3) return;
  if (!(f.cds.binding > 0)) f.cds.binding = Math.max(2.8, seconds) + 1;
  f.root = Math.max(f.root, Math.min(f.cds.binding - 1, seconds));
}

/** 一打の形。arc の w は開き、line の w は半分の幅、ring の w は内側の半径。 */
export interface Shape { shape: 'arc' | 'circle' | 'line' | 'ring'; x: number; y: number; dir: number; r: number; w: number }
export const arc = (x: number, y: number, dir: number, r: number, w: number): Shape => ({ shape: 'arc', x, y, dir, r, w });
export const circle = (x: number, y: number, r: number): Shape => ({ shape: 'circle', x, y, dir: 0, r, w: 0 });
export const line = (x: number, y: number, dir: number, r: number, w: number): Shape => ({ shape: 'line', x, y, dir, r, w });
export const ring = (x: number, y: number, r: number, w: number): Shape => ({ shape: 'ring', x, y, dir: 0, r, w });

export function inShape(s: Shape, x: number, y: number, r: number): boolean {
  const dx = x - s.x, dy = y - s.y, d = Math.sqrt(dx * dx + dy * dy);
  switch (s.shape) {
    case 'circle': return d <= s.r + r;
    case 'ring': return d <= s.r + r && d >= s.w - r;
    case 'arc': {
      if (d > s.r + r) return false;
      if (d <= r + 4) return true;
      let a = Math.atan2(dy, dx) - s.dir;
      a -= Math.round(a / 6.283185) * 6.283185;
      return Math.abs(a) <= s.w / 2 + Math.asin(Math.min(1, r / d));
    }
    default: {
      const c = Math.cos(s.dir), n = Math.sin(s.dir), u = dx * c + dy * n, v = -dx * n + dy * c;
      return u >= -r && u <= s.r + r && Math.abs(v) <= s.w + r;
    }
  }
}

interface Aim { allow?: (f: Foe) => boolean; originRadius?: number; alongGround?: boolean; max?: number; seen?: Set<number>; los?: boolean; from?: { x: number; y: number } }
type Part = Vertebra | ReturnType<typeof joint>;

// 胴は隠れていても舳先が突き出す。目で追える攻撃も柵を越せない地割れも、当たる部位までを調べる。
function reaches(g: Game, s: Shape, fx: number, fy: number, p: {x: number; y: number; r: number}, o: Aim): boolean {
  // 一つの体が起点の塊と戻る線の両方に触れても、部位・遮蔽・命中は一度だけ調べる。
  return (inShape(s, p.x, p.y, p.r) ||
    o.originRadius !== undefined && hypot(p.x - s.x, p.y - s.y) <= o.originRadius + p.r) &&
    (o.los === false || g.zone.sees(fx, fy, p.x, p.y)) &&
    (!o.alongGround || freeFraction(g, fx, fy, p.x - fx, p.y - fy) >= 1);
}

/** 別の方向が引き受けた敵は手前の障害にもならない。 */
export function otherSide(cross: NonNullable<Hit['cross']>, id: number): boolean {
  const side = cross.struck.get(id);
  return side !== undefined && side !== cross.side;
}

function findHits(g: Game, s: Shape, hit: Hit, o: Aim) {
  const out: Foe[] = [], fx = o.from?.x ?? s.x, fy = o.from?.y ?? s.y;
  let parts: Map<Foe, Part> | undefined;
  for (const f of g.inReach(s.x, s.y, s.r + 40)) {
    if (f.state === 'dead' || f.hidden || o.seen?.has(f.id) || o.allow && !o.allow(f)) continue;
    if (hit.cross && otherSide(hit.cross, f.id)) continue;
    if (hit.ground && f.z > 12 || hit.solid && FOES[f.kind].sound === 'ghost') continue;
    let part: Part | undefined;
    if (GIANTS[f.kind]) {
      const p = joint(f);
      if (jointFaces(f, p, fx, fy) && reaches(g, s, fx, fy, p, o)) part = p;
    }
    if (!part && !reaches(g, s, fx, fy, f, o)) {
      if (!f.spine) continue;
      part = flank(f, q => reaches(g, s, fx, fy, q, o));
      if (!part) continue;
    }
    if (part) (parts ??= new Map()).set(f, part);
    out.push(f);
  }
  if (o.max !== undefined && out.length > o.max) { out.sort((a, b) => hypot(a.x - s.x, a.y - s.y) - hypot(b.x - s.x, b.y - s.y)); out.length = o.max; }
  return { out, parts, fx, fy };
}

/** 重なる複数の範囲も、一打と同じ遮蔽・高さ・巨体の判定で当たる相手を決める。 */
export function strikeTargets(g: Game, s: Shape, hit: Hit, o: Aim = {}): Foe[] {
  return findHits(g, s, hit, o).out;
}

/** 主人公の側の一打。当たった敵を返す。 */
export function strike(g: Game, s: Shape, hit: Hit, o: Aim = {}): Foe[] {
  const { out, parts, fx, fy } = findHits(g, s, hit, o);
  // 一振りで直接打った相手には、同じ一振りが飛ばした別の体を重ねない。
  if (hit.basic && hit.step === 2 && out.length > 0) {
    const kit = hit.kit ?? g.kit;
    if (kit.statFlags['v.toss']) hit = { ...hit, toss: { kit, seen: new Set(out.map(f => f.id)) } };
  }
  for (const f of out) {
    o.seen?.add(f.id);
    const part = parts?.get(f);
    const blow = !part ? hit : 'lift' in part ? sideHit(g, f, hit, part) :
      hit.far ? { ...hit, impact: part } : openJoint(g, f, hit, part);
    hitFoe(g, f, blow, fx, fy);
  }
  if (!hit.hazard) g.landHit(s, hit, undefined, o);
  g.breakPots(s);
  return out;
}

/** 敵一体に一打を当てる。与えた傷を返す。 */
export function hitFoe(g: Game, f: Foe, h: Hit, fx: number, fy: number): number {
  if (f.state === 'dead' || f.hidden) return 0;
  const standing = f.state !== 'stagger';
  const { stats: st, statFlags: flags } = h.kit ?? g.kit;
  const def = FOES[f.kind], dir = Math.atan2(f.y - fy, f.x - fx);
  if (f.immune > 0) { g.fx({ k: 'clang', x: f.x, y: f.y, z: woundHeight(f), a: dir }); return 0; }
  if (h.cross) {
    if (otherSide(h.cross, f.id)) return 0;
    h.cross.struck.set(f.id, h.cross.side);
  }
  if (!h.hazard) h = contact(g, f, h, dir);
  if (f.boss && !f.horde && f.cds.study === undefined && !h.hazard && (h.basic || h.skill)) {
    g.flags['faced:' + f.boss] = 1;
    f.cds.study = 9 + Math.max(0, f.cds.arrived ?? 0);
  }
  const match = affinity(f, h.type);
  let k = 1 + match;
  const breaks = f.giant && canLoosen(f,h,fx,fy);
  if (braced(f)) k *= shell(f, h, dir);
  if (breaks) k *= 1.52;
  // 盾や門扉は、正面からの一打を受け止める。背か、崩れた時に通る。
  if (!h.bypass && !(f.cds.shatter > 0) && f.guard > 0 && f.state !== 'stagger') {
    const d = dir + Math.PI - f.heading;
    if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 1.15) k *= 1 - f.guard;
  }
  // 崩れ・印・油などの付け込みは足し合わせる。掛け合わせると、重なった時だけ桁が膨らむ。
  let edge = 1;
  // 薙ぎ払いで今から崩れる相手は含めない。出血・吸収・戦績にも同じ一打の実ダメージを使う。
  if (f.state === 'stagger') edge += h.skill === 'sweep' ? 1 : 0.4;
  if (f.mark > 0 || f.cds.gong > 0) edge += 0.2;
  if (h.type === 'fire' && f.oil > 0) edge += 0.5;
  if (!h.hazard && f.oil > 0 && flags.oildmg) edge += 0.25;
  if (!h.hazard && flags.fardmg) edge += 0.25 * Math.max(0, Math.min(1, (hypot(f.x - g.hero.x, f.y - g.hero.y) - 60) / 260));
  k *= edge;
  if (f.traits.includes('warded') && escort(g, f)) k *= 0.7;
  // 苦行僧の伏せた盾は近くの列を守る。仲間が何人いても一人分。崩すか、輪の外に誘い出す。
  if (!h.bypass && f.cds.shelter > 0 && f.kind !== 'penitent' && f.rank < 3) k *= 0.61;
  const crit = !h.hazard && (duelHit(g, h, f) || g.rng.next() < (h.crit ?? 0) + (h.far ? 0 : st.crit / 100) + (f.state === 'stagger' ? (flags.stagcrit ?? 0) * 0.2 : 0) + (f.root > 0 ? (flags['snare-crit'] ?? 0) * 0.35 : 0));
  if (crit) k *= 1.6 + st.critDmg / 100;
  let dmg = Math.max(1, h.dmg * k * g.rng.range(0.93, 1.07));
  // 通常の一撃は、すべてが重なっても3桁に収める（設計書「戦い」）。頭打ちにはせず、伸びを緩める。
  if (h.basic && dmg > 700) {
    dmg = 700 + (dmg - 700) * 0.35;
    if (dmg > 900) {
      // 油と雄叫び、崩れ、クリティカルが重なった時にも、強い一打ほど999に近づく。
      const extra = dmg - 900;
      dmg = 900 + extra / Math.sqrt(1 + (extra / 99) ** 2);
    }
  }
  const wound = Math.max(0, Math.min(f.hp, dmg));
  if (g.duel && f === g.boss && !h.hazard && wound > 0) {
    count(g.duel.strikes, h.type, wound);
    if (match < 0) count(g.duel.resisted, h.type, wound);
  }
  f.hp -= dmg;
  if (h.facility && h.station && f.horde && !h.quiet && g.horde) {
    const { hits, posts } = g.horde.record;
    if (posts[h.station]) posts[h.station].hits++;
    hits[h.facility] = (hits[h.facility] ?? 0) + 1;
    if (h.facility === 'tower' && (f.z > 12 || def.sound === 'ghost')) aid(g, h.station);
  }
  f.hitDir = dir;
  if (!h.quiet) { f.hitT = 0.16; f.stop = Math.max(f.stop, h.stop ?? 0); }
  const big = dmg > f.max * 0.25 || crit;
  if (!h.quiet) g.fx({ k: 'hit', x: h.impact?.x ?? f.x, y: h.impact?.y ?? f.y, z: h.impact?.z ?? woundHeight(f), a: dir, n: dmg, type: h.type, r: big ? 1 : 0, id: f.id, text: f.kind, art: h.oil && !h.burn ? 'oildrop' : undefined });
  if (f.bait && !h.hazard) f.cds.bait = 0;
  // 荷車などが遠くで当たると、同じ一歩で起きて眠り直す。仲間に再び起こされても傷を残す。
  if (h.hazard && !h.facility && !f.horde && !f.boss && wound > 0) {
    f.accident = hypot(f.x - g.hero.x, f.y - g.hero.y) > f.leash;
  } else if (f.accident && !h.hazard) f.accident = false;
  if (f.state === 'sleep') g.wake(f);
  const resist = pushFactor(f);
  if (h.push && !def.rooted && f.immune <= 0) {
    const p = h.push * resist / Math.max(0.6, f.r / 7);
    const a = h.scatter ? Math.atan2(f.y - h.scatter.y, f.x - h.scatter.x) : h.drive ?? dir;
    f.vx += Math.cos(a) * p; f.vy += Math.sin(a) * p;
  }
  if (h.facility === 'ballista' && h.pin && f.r < 16 && f.rank < 3 && canImpact(f, true)) {
    f.cds.impact = 0.47;
    f.wallHit = { pin: true, dmg: h.dmg * 0.54, station: h.station };
    f.driven = 0.5;
  }
  if (h.burn || h.bleed || h.rot) {
    const source = h.hazard ? undefined : h.kit ?? g.kit;
    if (h.burn) {
      burn(f, h.burn, source);
      if (f.oil > 0) { f.oil = 0; g.ignite(f, h.hazard ? null : h.kit); }
    }
    if (h.bleed) bleed(f, h.bleed, source);
    if (h.rot) rot(f, h.rot, source);
  }
  if (h.oil) f.oil = Math.max(f.oil, h.oil);
  if (h.slow) f.slow = Math.max(f.slow, h.slow * (f.rank === 3 ? 0.4 : 1));
  if (h.root) bindFeet(f, h.root * resist);
  if (h.mark) f.mark = Math.max(f.mark, h.mark);
  if (breaks) shedLoad(g,f,h);
  pressPoise(g, f, (h.poise ?? 0) * (h.hazard ? 1 : 1 + st.poiseDmg / 100), h);
  if (!h.hazard) {
    if (h.leech || (st.leech > 0 && !h.far)) drain(g, h, wound);
    if (f.hunt && !h.far && f.hp>0) g.errands.get(f.hunt)?.rule?.struck?.(g,h);
    struck(g, f, h);
    h.onHit?.(g, f, dmg);
    onHeroHit(g, f, h, dmg, standing && f.state === 'stagger', dir+Math.PI);
  }
  if (f.hp <= 0) kill(g, f, h, dir);
  return dmg;
}

// 一匹の傷は表示通り吸う。何十匹を薙いでも一振りで全快しないよう、
// 短い間に吸える総量を体力に対する割合で持つ。過剰に与えた傷や満タンの時の分は数えない。
function drain(g: Game, hit: Hit, wound: number): void {
  const st = (hit.kit ?? g.kit).stats;
  // 骨の輪の固有回復だけは主人公の成長に沿う。装備の吸収率を二度伸ばさない。
  const rate = (hit.far ? 0 : st.leech * 0.01) + (hit.leech ? hit.leech * drainK(g.level) : 0);
  drawLife(g, wound * rate);
}

export function pressPoise(g: Game, f: Foe, force: number, hit?: Hit): void {
  // 強い者は、崩れている間は体勢を削られず、立ち直ってからもしばらく踏みとどまる。続けて打つだけで、技を一つも出せないまま終わらせない。
  if (f.hp > 0 && f.immune <= 0 && !((f.rank >= 2 || GIANTS[f.kind]) && (f.state === 'stagger' || (f.cds.steady ?? 0) > 0))) {
    // 四つ足で地面に踏ん張っている間は軽い連打に耐える。吠えて頭を上げたら同じ強さで崩せる。
    const brace = f.pose === 'scent' && !(f.cds.shatter > 0);
    // 水面に映る一撃では女の体勢は崩れない。横へ出るか、装備の鎧割りで目を閉じさせる。
    const held = f.hunt && !(f.cds.shatter > 0) && g.errands.get(f.hunt)?.rule?.holds?.(g);
    if (braced(f) && hit?.unbalance !== f.id) force *= hit?.joint === f.id ? 0.22 : 0.12;
    if (!held) f.poise -= force * (brace ? 0.46 : 1);
    if (f.poise <= 0) stagger(g, f);
  }
}

export function stagger(g: Game, f: Foe, t?: number): void {
  if (f.state === 'dead' || f.state === 'rise' || FOES[f.kind].rooted && f.rank < 3) { f.poise = f.poiseMax; return; }
  g.stopScript(f);
  f.state = 'stagger';
  if (f.cds.calling > 0) {
    f.cds.calling = 0;
    g.fx({ k: 'snap', x:f.x, y:f.y });
  }
  f.stateT = t ?? (GIANTS[f.kind] ? 1.25 : f.rank === 3 ? 2.2 : f.rank === 2 ? 1 : f.rank === 1 ? 0.75 : 0.6);
  f.poise = f.poiseMax;
  if (f.rank >= 2 || GIANTS[f.kind]) f.cds.steady = f.stateT + (f.rank === 3 ? 3 : 2);
  f.pose = 'stagger'; f.poseT = 0; f.poseDur = f.stateT;
  g.fx({ k: 'stagger', x: f.x, y: f.y, z: f.z, id: f.id, r: f.rank, text: f.kind });
}

export function kill(g: Game, f: Foe, h: Hit, dir: number): void {
  if (f.state === 'dead') return;
  g.stopScript(f);
  if (g.works.stitch===f.id) delete g.hero.buffs.stitch;
  f.hp = 0; f.state = 'dead'; f.deadT = 0; f.hitDir = dir;
  g.fx({ k: 'kill', x: f.x, y: f.y, a: dir, id: f.id, text: f.kind, r: f.rank, type: h.type, n: h.push ?? 0 });
  h.onKill?.(g, f);
  if (!h.hazard) onHeroKill(g, f, h);
  foeDied(g, f);
}

// 刃や牙は踏み込んでから打つことがある。振り出した先の中心でなく、持ち主の側から調べる。
// 投石・地中からの突き上げ・鐘の音などはそれぞれの仕組みに任せる。
export function handReach(g: Game, f: Foe) {
  const leaps = FOES[f.kind].walls === 'over';
  return (x: number, y: number, target?: ReadonlySet<number>) => g.zone.swings(f.x, f.y, x, y, leaps && f.z > 0, target) &&
    (!g.relics.walls.length || !g.relics.across(f.x, f.y, x, y));
}

interface FoeBlow {
  /** 施設は飛行中に面で受ける。体に当たった一発が仲間や灯まで抜けない。 */
  missile?: import('./types').Shot;
  approach?: import('./approach').Footfall[];
  incoming?: number; push?: number; heavy?: boolean; slow?: number; burn?: number; rot?: number; root?: number; walls?: number;
  /** 主人公には当てない（同じ一打をもう受けた、印の内にいる）。 */
  spare?: boolean;
  /** 地形や装備で遮れる打撃。人・獣の体と、灯や施設の外縁を確かめる。 */
  reaches?: (x: number, y: number, target?: ReadonlySet<number>) => boolean;
  vault?: boolean;
  /** 突進で一度だけ踏み抜いた床。壁や灯に届く前に一撃を使い切らない。 */
  tread?: Set<Structure>;
}

function reachesEdge(s: { x: number; y: number }, b: { x: number; y: number; r: number }, o: FoeBlow, target?: Structure) {
  if (!o.reaches) return true;
  const dx = s.x - b.x, dy = s.y - b.y;
  const edge = Math.min(1, b.r / Math.max(1, hypot(dx, dy)));
  const x = b.x + dx * edge, y = b.y + dy * edge;
  if (o.reaches(x, y)) return true;
  if (!target || WALK_THROUGH.has(BUILDS[target.kind].model)) return false;
  // 角を突き出した壁や土台は自分で自分をかばえない。手前の別の壁は除かない。
  const cells = new Set<number>();
  structureCells(target.kind, target.x, target.y, target.rot, k => cells.add(k));
  return o.reaches(x, y, cells);
}

/** 建物そのものは遮蔽から外す。手前の墓石の向こうに縄を振り続けない。 */
export function canStrikePost(g: Game, f: Foe, b: Structure): boolean {
  return reachesEdge(f, b, { reaches: handReach(g, f) }, b);
}

/** 敵の一打の相手（主人公・仲間・置いた物）。 */
export function foeStrike(g: Game, f: Foe | null, s: Shape, dmg: number, type: Wound, o: FoeBlow = {}): boolean {
  let any = false;
  const h = g.hero, k = (f?.dmgK ?? 1);
  if (!o.spare && h.dead <= 0 && inShape(s, h.x, h.y, h.r - 1) && (!o.reaches || o.reaches(h.x, h.y))) any = hurtHero(g, dmg * k, type, s.x, s.y, { ...o, foe: f });
  for (const a of g.allies) if ((!any || !o.missile) && inShape(s, a.x, a.y, a.r) && (!o.reaches || o.reaches(a.x, a.y))) { hurtAlly(g, a, dmg*k, f?.id); any = true; }
  if (!o.missile && (f?.horde || o.walls)) for (const b of g.structsNear(s.x, s.y, s.r + 50)) {
    // 跳び越した柵や足の下の杭に牙を使い切ると、内側の主人公や灯には何も届かない。
    if (o.vault && (BUILDS[b.kind].walls || WALK_THROUGH.has(BUILDS[b.kind].model))) continue;
    if (o.tread?.has(b) || !inShape(s, b.x, b.y, Math.max(14, b.r)) || !reachesEdge(s, b, o, b)) continue;
    hurtStruct(g, b, dmg * k * (o.walls ?? 1));
    if (o.tread && WALK_THROUGH.has(BUILDS[b.kind].model)) {
      o.tread.add(b);
      continue;
    }
    any = true;
  }
  if (f?.regiment && !(o.incoming !== undefined && any)) {
    // 同士討ちにも実際の剣先と矢の位置を使う。主人公の装備効果を乗せず、矢は最初の命中で止める。
    for (const q of g.foes) {
      if (!q.regiment || q.regiment === f.regiment || q.hp <= 0 || q.hidden || !inShape(s, q.x, q.y, q.r) || o.reaches && !o.reaches(q.x, q.y)) continue;
      hitFoe(g, q, { hazard: true, type, dmg: dmg * foeHp(f.level), poise: 13, push: (o.push ?? 0) * 0.54 }, f.x, f.y);
      any = true;
      if (o.incoming !== undefined) break;
    }
  }
  // 追跡中と攻撃時に同じ半径を使う。葬列の三管の外側や、人狼が横へ跳んだ時の端を拾わない。
  if ((!any || !o.missile) && f?.horde && g.horde && inShape(s, g.horde.x, g.horde.y, g.horde.r) && reachesEdge(s, g.horde, o)) {
    const shot = o.missile;
    g.hurtLamp(dmg * k, f, o.approach, shot?.nock ? { from: shot.nock, to: {x:shot.x, y:shot.y} } : undefined);
    any = true;
  }
  if (f && f.hp>0 && g.company?.rule?.impact && f.pack===g.company.sight.index+1 && g.company.group.includes(f))
    g.company.rule.impact(g,f,s);
  return any;
}

export function hurtHero(g: Game, raw: number, type: Wound, fx: number, fy: number, o: { incoming?: number; push?: number; heavy?: boolean; slow?: number; burn?: number; rot?: number; root?: number; foe?: Foe | null; dot?: boolean; ailment?: boolean } = {}): boolean {
  const h = g.hero, st = g.stats;
  if (h.dead > 0) return false;
  if (!o.dot && h.ghost > 0) { g.dodged(o.foe ?? null); return false; }
  if (!o.dot && !g.parry && o.foe && g.company?.rule?.intercede && g.company.group.includes(o.foe) &&
    g.company.rule.intercede(g,o.foe))return true;
  const hard = HARDNESS[g.hard], lvl = o.foe?.level ?? g.zoneLevel();
  let d = raw * hard.dmg * (1 + depthFactor(g.depth) * DEPTH.dmg) * (1 + st.taken / 100);
  const incoming = o.incoming ?? Math.atan2(fy - h.y, fx - h.x);
  const directed = !o.dot && (o.incoming !== undefined || fx !== h.x || fy !== h.y);
  if (directed && !g.parry && g.relics.retinue.shatter(g, incoming)) return true;
  const guard = directed && facesShield(g, Math.cos(incoming), Math.sin(incoming));
  if (o.dot) d *= 1 - Math.min(LIMITS.resist, st.resist) / 100;
  else {
    d *= 1 - armorCut(st.armor, lvl);
    if (type === 'fire' || type === 'holy' || type === 'taint') d *= 1 - Math.min(LIMITS.resist, st.resist) / 100;
    // 盾：前からの一打を軽くする。
    if (guard) {
      d *= 0.75;
      blocked(g, incoming);
      const f = o.foe;
      if (f && f.rank < 2 && !o.heavy && o.incoming === undefined && hypot(f.x - h.x, f.y - h.y) < f.r + 52) {
        f.vx += Math.cos(incoming) * 55; f.vy += Math.sin(incoming) * 55;
        f.stop = Math.max(f.stop, 2);
      }
    }
    if (h.act?.armor) d *= 0.7;
  }
  d = onHeroHurt(g, d, type, o);
  if (d <= 0) return true;
  if (h.ward > 0) {
    const w = Math.min(h.ward, d);
    h.ward -= w; d -= w;
    if (g.duel) g.duel.ward += w;
    g.relics.prayers.absorb(g, w); g.fx({ k: 'ward', x: h.x, y: h.y, n: w });
  }
  if (!o.dot && o.foe) drink(g, o.foe, Math.min(d, h.hp));
  if (g.duel && d > 0) {
    const lost = Math.max(0, Math.min(h.hp, d));
    count(g.duel.wounds, type, lost);
    if (o.ailment) g.duel.lingering += lost;
  }
  h.hp -= d;
  // 護りで防げた一撃、毒や火の残り、技の代償では吸収を妨げない。
  if (d > 0 && !o.dot) wounded(g);
  h.lastHitT = 0;
  if (!o.dot) {
    // 射手は着弾までに動いたり倒れたりする。盾が受けた方向と、護りを通った傷だけを渡す。
    if (h.hp > 0) virtueOnHurt(g, d, directed ? incoming : undefined);
    h.hurtT = 0.25;
    const a = incoming + Math.PI;
    const still = wornHurt(g, o.foe ?? null, d, o.push ?? 0);
    if (o.push && !still && !h.act?.armor) { const push = o.push * (guard ? 0.55 : 1); h.vx += Math.cos(a) * push; h.vy += Math.sin(a) * push; }
    if (o.slow) h.statuses.slow = Math.max(h.statuses.slow, o.slow);
    if (o.root) h.statuses.root = Math.max(h.statuses.root, o.root);
    if (o.burn) afflict(h, 'burn', o.burn, 3);
    if (o.rot) afflict(h, 'rot', o.rot, 5);
    // 重い一打だけがのけぞらせる。のけぞりの間は無敵が続き、二度続けては倒されない。
    if (o.heavy && !h.act?.armor && h.hp > 0) g.heroStagger(a);
    g.fx({ k: 'hurt', x: h.x, y: h.y, a, n: d, type, r: o.heavy ? 1 : 0, text: guard ? 'shield' : '' });
    g.tally.hurt += d;
  }
  if (h.hp <= 0) g.heroDown(o.foe ?? null, type);
  return true;
}

export function hurtAlly(g: Game, a: Ally, d: number, source?: number): void {
  if (a.hp <= 0) return;
  a.hp -= d;
  // 最後に傷をつけた敵と、命を奪った者を分ける。落石で倒れたら縛る相手はいない。
  if (a.hp <= 0) a.killer = source;
  g.fx({ k: 'allyhit', x: a.x, y: a.y });
}

export function hurtStruct(g: Game, b: Structure, d: number): void {
  if (b.hp <= 0) return;
  b.hp -= d; b.hitT = 0.2;
  g.fx({ k: 'wallhit', x: b.x, y: b.y });
  if (b.hp <= 0) { b.hp = 0; g.structFell(b); }
}
