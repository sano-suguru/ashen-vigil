// 集落：誕生（最初の三つ・開拓者が開く集落・再入植）と陥落。
import type { Game } from './game';
import type { SfxName } from '../audio/audio';
import type { Building, Resident, Settlement, BuildingType } from './types';
import type { Job } from '../art/kinds';
import { dist } from '../core/math';
import { RING_R, RING_RADII, RAID_RANGE, FIELD_R, HOLY_LAND } from './constants';
import { isStanding, isWall, isLine, bodyRect, isHall, chapelTier, setChapelTier, SHRINE, WOOD_CHAPEL, STONE_CHAPEL } from './buildings';
import { IRON_PER_PILE as IRON_PER_PILE_, type WorldStart } from '../world/world';
import { layFallenTown } from './fallen';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const IRON_PER_PILE = IRON_PER_PILE_;
import { sameLand } from '../world/nav';
import { makeGates, gatesAt, ringSegs, insideRim as insideRim_, reachR } from './ring';
/** 集落を探すたびに呼ぶのでローカル変数にコピーする（AGENTS.md）。 */
const insideRim = insideRim_;
import { settlementName, KIND_SUFFIX, type SettlementKind } from '../world/names';
import { kindFor, homeKindFor, KIND_JOB, blessed, BEACON_R } from './character';
import type { Biome } from '../world/terrain';
import { Rng } from '../core/rng';
import * as Village from './village';
import * as Residents from './residents';
import * as Holy from './holy';
import * as Npc from './npc';
import { swornCount } from './oath';
import * as Funeral from './funeral';
import { sourceUp, initialMiasma } from './miasma';
import { townLabel } from '../world/history';
import { causeOfFall } from '../world/source';

/**
 * 鐘の鳴らし方：打つ数・一打の間（秒。左右の端で一度ずつ打つ）・音の高さ・音量。
 * cold は、引き上げた鐘がひとりでに鳴った時（誰も触れないのに、ゆっくり小さく揺れる）。near は、鐘のそばでだけ聞こえる音。
 * whole は、揺らす鐘が見えない時（聖堂がない・壊れた・遠い集落・休んでいる間）に、代わりに鳴らす音。
 */
export const RINGS = {
  dusk: { strikes: 3, beat: 1.5, tone: 'dusk', vol: 1, cold: false, near: false, whole: 'bell_dusk' },
  dawn: { strikes: 2, beat: 1.15, tone: 'dawn', vol: 1, cold: false, near: false, whole: 'bell_dawn' },
  ring: { strikes: 4, beat: 1.5, tone: 'dusk', vol: 1, cold: false, near: false, whole: 'bell_dusk' },
  /** 季節の終わりの大群の夜の早鐘。 */
  alarm: { strikes: 8, beat: 0.5, tone: 'dusk', vol: 1, cold: false, near: false, whole: 'bell_dusk' },
  quiet: { strikes: 1, beat: 1.4, tone: 'dusk', vol: 0.45, cold: true, near: true, whole: 'bell_dusk' },
  restless: { strikes: 3, beat: 1.4, tone: 'dusk', vol: 0.45, cold: true, near: true, whole: 'bell_dusk' },
} as const satisfies Record<string, { strikes: number; beat: number; tone: 'dusk' | 'dawn'; vol: number; cold: boolean; near: boolean; whole: SfxName }>;
export type Ring = keyof typeof RINGS;

/**
 * 聖堂の鐘を鳴らす：鐘楼の鐘を左右へ揺らし、端に振れるたびに一打ずつ鳴らす（stepBells）。音と揺れを別に作ると、打つ数も間も食い違う。
 * 揺らす鐘が見えない時（聖堂がない・壊れた・遠い集落）と、休む・籠もる・時が流れる間（一打の音は鳴らない）は、揺らさずに、
 * 鳴らし方の音（whole）を一度に鳴らす（日暮れ・夜明けの合図は、聖堂がなくても聞こえる）。
 */
export function ringBell(g: Game, s: Settlement | undefined, ring: Ring): void {
  if (!g.resting && !g.flowing && swingBell(g, s, ring)) return;
  wholeBell(g, s, ring);
}

/** 鳴らし方の音を一度に鳴らす。自分の集落の鐘はどこにいても、ほかの集落の鐘とひとりでに鳴る鐘はそのそばでだけ聞こえる。 */
function wholeBell(g: Game, s: Settlement | undefined, ring: Ring): void {
  const rg = RINGS[ring];
  const near = rg.near || !s || s.id !== g.homeSid, ch = near ? chapelOf(g, s) : undefined;
  if (near && !ch) return;
  g.play(rg.whole, ch?.x ?? null, ch?.y ?? null, rg.vol);
}

/** 鐘楼の鐘を揺らし始める（主人公の近くの集落だけ）。揺らせたか（後に回したのも含む）。 */
export function swingBell(g: Game, s: Settlement | undefined, ring: Ring): boolean {
  if (!s || s.fallen || (s.id !== g.homeSid && !g.detailed.has(s.id))) return false;
  // 祈りの場には鐘がない。
  if (!hallOf(g, s)) return false;
  // 人が鳴らしている鐘の揺れの最中に、ひとりでに鳴る鐘が来たら、揺れが収まってから揺らす（大きな揺れを上書きしない）。
  const cur = g.bells.get(s.id);
  if (cur && RINGS[ring].cold && !RINGS[cur.ring].cold) {
    // もう後に回してある鐘があれば、それを残し、ひとりでに鳴る鐘はまとめた音で鳴らす（人の鳴らす鐘を消さない）。
    if (cur.next) wholeBell(g, s, ring);
    else cur.next = ring;
    return true;
  }
  if (cur) {
    const rg = RINGS[cur.ring];
    // 打ち始めた鐘は、打ち終えてから鳴らす（打ち残りを切らない）。後に回してあった鐘は、まとめた音にする。
    if (cur.t >= rg.beat / 2 && cur.t < rg.strikes * rg.beat) {
      if (cur.next) wholeBell(g, s, cur.next);
      cur.next = ring;
      return true;
    }
    // まだ一打も打っていない鐘（夜を一度に飛ばす時の日暮れの鐘など）と、その後に回してあった鐘は、まとめた音で鳴らしてから替える。
    if (cur.t < rg.beat / 2) wholeBell(g, s, cur.ring);
    if (cur.next) wholeBell(g, s, cur.next);
  }
  g.bells.set(s.id, { t: 0, ring });
  return true;
}
/** 打ち終えてから揺れが収まるまで（秒）。 */
const BELL_SETTLE = 2.4;

/** 鐘の揺れを進め、端に振れた所で一打ずつ鳴らす。収まったら外す。Game.update から。 */
export function stepBells(g: Game, dt: number): void {
  for (const [sid, b] of g.bells) {
    const rg = RINGS[b.ring], prev = b.t;
    b.t += dt;
    // 鐘の揺れ（bellFrame）は一打の間の半ばで端に着く。
    const i = Math.floor(b.t / rg.beat - 0.5);
    if (i >= 0 && i < rg.strikes && Math.floor(prev / rg.beat - 0.5) !== i) {
      // 自分の集落の鐘はどこにいても聞こえ、ほかの集落の鐘はそのそばでだけ聞こえる（離れると聞こえなくなる）。
      const ch = chapelOf(g, g.settlement(sid)), near = rg.near || sid !== g.homeSid;
      if (ch) g.play(rg.tone === 'dawn' ? 'bell_strike_dawn' : 'bell_strike', near ? ch.x : null, near ? ch.y : null, rg.vol);
    }
    if (b.t <= rg.strikes * rg.beat + BELL_SETTLE) continue;
    // 後に回してあった鐘は、休む・籠もる・時が流れる間なら揺らさず、まとめた音で鳴らす（ringBell と同じ）。
    if (b.next && (g.resting || g.flowing)) { wholeBell(g, g.settlement(sid), b.next); g.bells.delete(sid); }
    else if (b.next) g.bells.set(sid, { t: 0, ring: b.next });
    else g.bells.delete(sid);
  }
}

/** 今の鐘の傾きの段（聖堂のモデルの Math.floor(v / 20)。0 が真っすぐ。constants の CHAPEL_BELL_TILT）。 */
export function bellFrame(g: Game, sid: number): number {
  const b = g.bells.get(sid);
  if (!b) return 0;
  const { beat, strikes, cold } = RINGS[b.ring], end = strikes * beat;
  // 振り始めは大きくなっていき、打ち終えたら小さくなって止まる。
  const amp = (cold ? 0.6 : 1) * (b.t < end ? Math.min(1, (b.t + 0.2) / beat) : Math.exp(-(b.t - end) / 0.9));
  const q = amp * Math.sin((Math.PI * b.t) / beat);
  const a = Math.abs(q);
  const step = a > 0.7 ? 2 : a > 0.25 ? 1 : 0;
  return step === 0 ? 0 : q > 0 ? step : step + 2;
}

export function chapelOf(g: Game, s: Settlement | undefined): Building | undefined {
  if (!s) return undefined;
  return g.bOf(s).find((b) => b.type === 'chapel');
}

/** 籠もれる聖堂（木の礼拝堂から）が立っていれば、それ。祈りの場と、壊れた聖堂は返さない。 */
export function hallOf(g: Game, s: Settlement | undefined): Building | undefined {
  const ch = chapelOf(g, s);
  return ch && isHall(ch) && isStanding(ch) ? ch : undefined;
}

/** 集落に、籠もれて鐘を吊る聖堂（木の礼拝堂から）が立っているか。落ちた集落の聖堂は崩れたものとみなす。 */
export function chapelStanding(g: Game, s: Settlement | undefined): boolean {
  return !!s && !s.fallen && !!hallOf(g, s);
}

/** 柵の輪の内側（margin だけ広げて）にあるか。 */
export function inRing(s: Settlement, x: number, y: number, margin = 0): boolean {
  return insideRim(s, x, y, margin);
}

/** その地点を囲む、生きている集落。 */
export function settlementAt(g: Game, x: number, y: number, margin = 0): Settlement | undefined {
  return g.settlements.find((s) => !s.fallen && inRing(s, x, y, margin));
}

export function nearestSettlement(g: Game, x: number, y: number, ok: (s: Settlement) => boolean = (s) => !s.fallen && !s.holy): Settlement | undefined {
  let best: Settlement | undefined, bd = 1e9;
  for (const s of g.settlements) {
    if (!ok(s)) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/** その地点から集落まで、今の川の様子で歩いて行けるか（橋と浅瀬は渡れる。増水した浅瀬は渡れず、凍った川はどこでも渡れる）。 */
export function canReach(g: Game, x: number, y: number, s: Settlement): boolean {
  return sameLand(g.world, x, y, s.x, s.y);
}

export function watchCount(g: Game, s: Settlement): number {
  return g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15).length;
}

/** 主人公がいる集落の様子を記録する（集落の一覧に出す）。 */
export function updateSeen(g: Game): void {
  const k = g.body;
  for (const s of g.settlements) {
    if (!inRing(s, k.x, k.y, 60) && !(s.fallen && s.seen && dist(k.x, k.y, s.x, s.y) < RING_R + 60)) continue;
    s.seen = snapshot(g, s);
  }
}

function snapshot(g: Game, s: Settlement): NonNullable<Settlement['seen']> {
  return {
    day: g.clock.day,
    pop: s.fallen ? 0 : g.rOf(s).length,
    stage: s.fallen ? -1 : Village.tier(g, s).index,
    watch: s.fallen ? 0 : watchCount(g, s),
    knight: swornCount(g, s) > 0,
    fallen: s.fallen,
  };
}

/** 狼煙の砦の恵み：狼煙が見える集落の様子が、毎朝手帳に届く。 */
export function beaconNews(g: Game): void {
  for (const s of g.settlements) {
    if (blessed(g, s, 'beacon', BEACON_R)) s.seen = snapshot(g, s);
  }
}

/** 滅んだ町の名を借りる近さ（町の跡のすぐそば）。 */
export const NEAR_TOWN = 1100;
/** 近くの滅んだ町の名を借りる確率（和語の名前が多いままにする）。 */
const NEAR_TOWN_CHANCE = 0.4;

/**
 * 名前を作る。歴史の町の跡なら、その町の名を受け継ぐ。
 * 新しい集落は和語の名前（土地の頭と性格の尾）。カタカナが入るのは本当の事実がある時だけ：
 * 開いた人の名（honor）と、すぐそばの滅んだ町の名（「ハルデ外れの里」）。
 */
export function makeName(g: Game, rng: Rng, x: number, y: number, kind: SettlementKind, biome: Biome, honor?: string): string {
  const used = new Set(g.settlements.map((s) => s.name));
  const town = g.world.history.towns.find((t) => dist(t.x, t.y, x, y) < RING_R + 60);
  if (town) {
    // 始まりの集落は、落ちた町の呼び名をそのまま継ぐ（種類つき。「ノルト宿場」。名前だけだと人の名と見分けにくい）。
    const label = townLabel(town);
    const name = town.home && !used.has(label) ? label : `新${town.name}`;
    if (!used.has(name)) return name;
  }
  const tails = rng.shuffle([...KIND_SUFFIX[kind]]);
  if (honor) {
    for (const t of tails) if (!used.has(honor + t)) return honor + t;
  }
  const near = g.world.history.towns.filter((t) => dist(t.x, t.y, x, y) < NEAR_TOWN).sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
  if (near && rng.chance(NEAR_TOWN_CHANCE)) {
    // 「ハルデ外れの里」のように「の」で始まる尾だけを使う（「ハルデ外れ窪」は読みにくい）。
    const no = tails.filter((t) => t.startsWith('の'));
    for (const t of no.length ? no : ['の里']) if (!used.has(`${near.name}外れ${t}`)) return `${near.name}外れ${t}`;
  }
  return settlementName(rng, biome, kind, used);
}

/** 家族が多い（子と孫が 3 人以上生きている）開拓者は、慕われた人として集落に名を残すことがある。 */
const HONOR_KIN = 3;
const HONOR_CHANCE = 0.5;

/** 開いた人の名を付けるなら、その名と理由（道中で倒れた仲間・慕われた開拓者）。 */
function honorOf(g: Game, rng: Rng, founders: Resident[]): { name: string; why: string } | undefined {
  const mourn = founders.find((r) => r.trip?.mourn)?.trip?.mourn;
  if (mourn) return { name: mourn, why: `道中で倒れた${mourn}の名を、この地に付けた。` };
  const lead = founders[0];
  if (!lead) return undefined;
  const kids = lead.children.map((id) => g.resident(id)).filter((o): o is Resident => !!o);
  const kin = [...kids, ...kids.flatMap((k) => k.children.map((id) => g.resident(id)))].filter((o) => o?.alive).length;
  if (kin >= HONOR_KIN && rng.chance(HONOR_CHANCE)) return { name: lead.name, why: `慕われた${lead.name}の名を、この地に付けた。` };
  return undefined;
}

function createSettlement(g: Game, name: string | null, x: number, y: number, foundedDay: number, leader: Job | null, rng: Rng, kind?: SettlementKind, honor?: string): Settlement {
  const biome = g.world.terrain.biomeAround(x, y, RING_R);
  const k = kind ?? kindFor(biome, leader);
  const s: Settlement = {
    id: g.settlements.length, name: name ?? makeName(g, rng, x, y, k, biome, honor), x, y, kind: k, biome, gates: gatesAt(x, y, RING_RADII[0]), ringRadii: [RING_RADII[0]], ringLv: 0, foundedDay, fallen: false,
    stock: { food: 0, wood: 0, stone: 0, iron: 0, herb: 0 }, forge: null,
    raid: null, raidsSurvived: 0, stages: [], tally: {}, swords: [], bellNights: 0, nextPioneerDay: foundedDay + 6, nextMigrantDay: foundedDay + 3,
  };
  g.settlements.push(s);
  g.world.openSettlement(x, y);
  Village.markOpenSegs(g, s, 0);
  return s;
}

function done(b: Building | null): Building | null {
  if (b) { b.progress = 1; b.supplied = true; }
  return b;
}

function people(g: Game, s: Settlement, jobs: Job[], note: string): Resident[] {
  const out: Resident[] = [];
  for (const job of jobs) {
    const age = job === 'none' ? g.rng.int(6, 13) : job === 'priest' ? g.rng.int(30, 38) : g.rng.int(18, 36);
    const r = g.makeResident(s.id, g.rng.chance(0.5) ? 'm' : 'f', age, job, 'founder', s.x + g.rng.range(-50, 50), s.y + 30 + g.rng.range(-20, 30));
    g.note(r, note);
    out.push(r);
  }
  // 年の近い男女を何組か夫婦にする。
  const adults = out.filter((r) => r.age >= 17 && r.age <= 50);
  for (const m of adults.filter((r) => r.sex === 'm')) {
    const w = adults.find((o) => o.sex === 'f' && o.spouseId == null && Math.abs(o.age - m.age) < 12);
    if (!w || m.spouseId != null || !g.rng.chance(0.6)) continue;
    m.spouseId = w.id;
    w.spouseId = m.id;
    g.note(m, `${w.name}と夫婦である。`);
    g.note(w, `${m.name}と夫婦である。`);
  }
  return out;
}

/** 最初の集落の住民が逃れてきた町（歴史の、近くの滅んだ町）。 */
function fledFrom(g: Game, s: Settlement): string {
  const t = g.world.history.towns.filter((o) => !o.home).sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0];
  return t ? townLabel(t) : '村';
}

/** 始まりの集落の性格：森の村は、川べりに置かれたら木こりの村。 */
function startKind(st: WorldStart, k: SettlementKind): SettlementKind {
  return k === 'hunter' && st.edge === 'water' ? 'woodcut' : k;
}

/** 最初の世界：プレイヤーの集落と、ほかに二つ（広い世界では面積に合わせて増える）。 */
export function setupWorld(g: Game): void {
  const rng = new Rng(g.world.seed ^ 0x2c1b3c6d);
  const [st0, ...others] = g.world.starts;
  // プレイヤーの集落（第2段階と同じ始まり）。
  const homeTown = g.world.history.towns.find((t) => t.home);
  const s0 = createSettlement(g, null, st0.x, st0.y, 1, null, rng, startKind(st0, homeKindFor(g.world.terrain.biomeAround(st0.x, st0.y, RING_R), homeTown?.kind)));
  const { x: vx, y: vy } = s0;
  const chapel = g.addBuilding(s0, 'chapel', vx, vy - 45, 0, true);
  chapel.hp = Math.round(chapel.maxHp * 0.55);
  g.addBuilding(s0, 'well', vx + 70, vy + 40, 0, true);
  g.addBuilding(s0, 'noticeboard', vx - 62, vy + 20, 0, true);
  const house = g.addBuilding(s0, 'house', vx - 100, vy + 82, 0, true);
  house.hp = Math.round(house.maxHp * 0.45);
  // 小さな畑は柵の外、田畑の内に（柵をまたがないように、置き場所は大工と同じ探し方で）。
  const fs = Village.findSpot(g, s0, 'farm') ?? { x: vx + 110, y: vy + 260 };
  const farm = g.addBuilding(s0, 'farm', fs.x, fs.y, 0, true);
  farm.growth = 0.35;
  s0.stock = { food: 18, wood: 16, stone: 6, iron: 0, herb: 0 };
  // 畑を耕す者は、どの土地でも一人は要る（始まりの食料のため）。狩人の里では採集人の代わりに狩人。
  const jobs: Job[] = ['priest', 'farmer', 'carpenter', s0.kind === 'hunter' ? 'hunter' : 'gatherer'];
  const sexes: ('m' | 'f')[] = g.rng.chance(0.5) ? ['m', 'f', 'm', 'f'] : ['f', 'm', 'f', 'm'];
  const founders = jobs.map((job, i) => {
    const age = job === 'priest' ? g.rng.int(32, 38) : g.rng.int(19, 36);
    return g.makeResident(s0.id, sexes[i], age, job, 'founder', vx + g.rng.range(-40, 40), vy + 40 + g.rng.range(-10, 20));
  });
  const [a, b] = [founders[1], founders[2]];
  if (a.sex !== b.sex) {
    a.spouseId = b.id;
    b.spouseId = a.id;
    g.note(a, `${b.name}と夫婦である。`);
    g.note(b, `${a.name}と夫婦である。`);
  }
  for (const r of founders) {
    g.note(r, `${s0.name}が落ちた夜を生き延びた。`);
    r.homeId = house.id;
  }
  g.homeSid = s0.id;

  // ほかの集落は、騎士のいる柵の輪が閉じた集落と、騎士のいない小屋だけの集落を代わる代わる（広い世界では最初の集落が増える）。
  // 聖都のそばに寄せた村は、聖都に寄りかかって暮らす小屋だけの集落。
  others.forEach((st, i) => (st.holy || i % 2 !== 0 ? hutStart : walledStart)(g, st, rng));
  // どの集落も、聖堂のそばに墓地を最初から持つ。始まりの段階を記録する。
  for (const s of g.settlements) {
    Funeral.ensureGraveplot(g, s);
    s.stages = [{ day: s.foundedDay, i: Village.tier(g, s).index }];
  }
  // プレイヤーの集落のまわりに、昨夜落ちた町の跡を置く（墓地と最初の畑の置き場を塞がないよう、その後で）。
  layFallenTown(g, s0);
  holyStart(g);
  g.navDirty = true;
}

/**
 * 聖都：世界のレイアウト（world.holy）のとおりに建物を置き、住民を置く。地面は世界を作る時に塗ってある。
 * 灯る物（町家・門・塔・祠）はレイアウトの決めた所だけ灯す。火の鉢は聖域の者が絶やさない。
 */
function holyStart(g: Game): void {
  const h = g.world.holy;
  const s: Settlement = {
    id: g.settlements.length, name: h.name, x: h.x, y: h.y, kind: 'abbey', biome: g.world.terrain.biomeAround(h.x, h.y, RING_R), gates: [], ringRadii: [], ringLv: 0, foundedDay: -9, fallen: false,
    stock: { food: 0, wood: 0, stone: 0, iron: 0, herb: 0 }, forge: null,
    raid: null, raidsSurvived: 0, stages: [], tally: {}, swords: [], bellNights: 0, nextPioneerDay: 1e9, nextMigrantDay: 1e9, holy: true,
  };
  g.settlements.push(s);
  const LIT = new Set<BuildingType>(['townhouse', 'citygate', 'walltower', 'wayshrine', 'saint']);
  for (const p of h.plan.pieces) {
    const b = g.addBuilding(s, p.type, p.x, p.y, p.rot, true, undefined, p.variant ?? 0);
    if (LIT.has(p.type)) b.unlit = !p.lit;
  }
  Holy.populate(g, s);
}

/** 祈りの場の村の最初の小屋と荷車。荷車は祈りの場の脇、倉庫か礼拝堂が建つまでの食料の置き場。 */
function firstCamp(g: Game, s: Settlement): void {
  done(Village.plan(g, s, 'house'));
  const spot = Village.findSpot(g, s, 'handcart') ?? { x: s.x + 60, y: s.y - 30 };
  g.addBuilding(s, 'handcart', spot.x, spot.y, 0, true);
}

/** 騎士のいる、柵の輪が閉じた集落（二の段。住民 10 人ほど）。 */
function walledStart(g: Game, st: WorldStart, rng: Rng): void {
  const s = createSettlement(g, null, st.x, st.y, -9, null, rng, startKind(st, kindFor(g.world.terrain.biomeAround(st.x, st.y, RING_R), null)));
  s.raidsSurvived = 10;
  // 幾つもの夜を越えた柵の村も、聖堂はまだ木の礼拝堂（石を貯めて建て替える前）。
  setChapelTier(g.addBuilding(s, 'chapel', s.x, s.y - 45, 0, true), WOOD_CHAPEL);
  g.addBuilding(s, 'well', s.x + 70, s.y + 40, 0, true);
  g.addBuilding(s, 'noticeboard', s.x - 62, s.y + 20, 0, true);
  // 幾つもの夜を越えてきた村は、輪を一度広げている。建物は広げた輪に合わせて置く（畑が柵にかからないように）。
  s.ringRadii.push(RING_RADII[1]);
  s.ringLv = 1;
  Village.markOpenSegs(g, s, 1);
  s.gates = makeGates(s);
  g.world.paintVillage(s.x, s.y, reachR(s) + 30);
  for (const t of ['house', 'house', 'house', 'storehouse', 'farm', 'farm', 'farm', 'brazier', 'brazier'] as BuildingType[]) done(Village.plan(g, s, t));
  for (let i = 0; i < ringSegs(s); i++) done(Village.plan(g, s, 'palisade'));
  done(Village.plan(g, s, 'watchtower'));
  s.stock = { food: 40, wood: 30, stone: 20, iron: 4, herb: 2 };
  s.arrows = 30; // 見張り台の射手の矢
  const jobs: Job[] = ['priest', 'carpenter', 'farmer', 'farmer', 'gatherer', 'gatherer', 'hunter', 'watchman', 'watchman', 'none'];
  const sp = KIND_JOB[s.kind];
  if (sp !== 'blacksmith' && sp !== 'gatherer') jobs[5] = sp;
  people(g, s, jobs, `${fledFrom(g, s)}から逃れ、この柵の内で幾つもの夜を越えてきた。`);
  Npc.create(g, s);
  Residents.assignHomes(g, s);
}

/** 騎士のいない、小屋だけの集落（一の段。住民 3 人ほど）。 */
function hutStart(g: Game, st: WorldStart, rng: Rng): void {
  const s = createSettlement(g, null, st.x, st.y, 1, null, rng, startKind(st, kindFor(g.world.terrain.biomeAround(st.x, st.y, RING_R), null)));
  // 前の夜に逃れてきた人々は、祈りの場と小屋一軒と荷車から始める。
  setChapelTier(g.addBuilding(s, 'chapel', s.x, s.y - 45, 0, true), SHRINE);
  g.addBuilding(s, 'noticeboard', s.x - 62, s.y + 20, 0, true);
  firstCamp(g, s);
  done(Village.plan(g, s, 'farm'));
  s.stock = { food: 14, wood: 12, stone: 4, iron: 0, herb: 0 };
  people(g, s, ['priest', 'carpenter', s.kind === 'hunter' ? 'hunter' : 'farmer'], `焼けた${fledFrom(g, s)}から逃れ、ここに火を焚いた。`);
  Residents.assignHomes(g, s);
}

/**
 * 集落を開く（開拓者が着いた）。浄化した廃村なら、そこに住み直す。
 * drifters：誰もいない世界で、廃村に集まった流れ者が住み直す（浄化していなくてもよい）。
 */
export function found(g: Game, x: number, y: number, founders: Resident[], from: Settlement | undefined, siteId?: number, drifters = false): Settlement {
  const rng = new Rng((g.world.seed ^ g.clock.day * 7919) + g.settlements.length);
  // 落ちた集落の跡なら、同じ名で住み直す。同じ所で何度も落ちていれば、一番新しく落ちた集落の名を継ぎ、
  // どの跡の建物も片付ける（一つ目の跡だけを片付けると、後で落ちた集落の掲示板などが重なって残った）。
  const olds = g.settlements.filter((o) => o.fallen && dist(o.x, o.y, x, y) < RING_R);
  const old = olds.reduce<Settlement | undefined>((a, o) => (!a || (o.fallenDay ?? 0) > (a.fallenDay ?? 0) ? o : a), undefined);
  // 石の聖堂は落ちた夜を越えて残り、直して使う。木の礼拝堂と祈りの場は焼けて残らない。
  // 世界ができる前に落ちた廃村には、どれも石の聖堂の跡が残る。
  const oldChapel = old && g.bOf(old).find((b) => b.type === 'chapel');
  const stoneLeft = old ? !!oldChapel && chapelTier(oldChapel) === STONE_CHAPEL : siteId != null;
  if (old) {
    x = old.x;
    y = old.y;
    const ids = new Set(olds.map((o) => o.id));
    for (const b of g.buildings.filter((b) => ids.has(b.sid))) g.removeBuilding(b);
  }
  // 住み直した所は、新しい集落の土地になる。ほかの集落がそこに作っていた畑（浄化した場所の畑）は、輪の内にかかる物を取り払う
  // （聖堂や墓地がその上に建ってしまうため）。持ち主の集落の土地（田畑の内）にある畑には触れない。
  for (const b of g.buildings) {
    if (b.type !== 'farm' || dist(b.x, b.y, x, y) >= RING_R + Math.hypot(b.w, b.d) / 2) continue;
    const owner = g.settlement(b.sid);
    if (owner && !owner.fallen && dist(b.x, b.y, owner.x, owner.y) <= FIELD_R) continue;
    Village.clearFarm(g, b, '跡地の畑は、住み直した人々の土地になった。');
  }
  const leader = founders[0]?.job ?? null;
  const honor = old ? undefined : honorOf(g, rng, founders);
  const s = createSettlement(g, old ? old.name : null, x, y, g.clock.day, leader, rng, undefined, honor?.name);
  const name = s.name;
  const honored = !!honor && name.startsWith(honor.name);
  const ch = g.addBuilding(s, 'chapel', x, y - 45, 0, true);
  ch.hp = Math.round(ch.maxHp * 0.4);
  g.addBuilding(s, 'noticeboard', x - 62, y + 20, 0, true);
  // 空いた土地や木の聖堂の跡に開く村は、祈りの場と、運んできた木材で建てた小屋一軒と、食料を積んだ荷車から始める。
  if (!stoneLeft) {
    setChapelTier(ch, SHRINE);
    ch.hp = ch.maxHp;
    firstCamp(g, s);
  }
  s.stock = { food: 10 + founders.length * 10, wood: 30, stone: 8, iron: 0, herb: 0 };
  // 最初に畑を一面、耕すつもりで縄を張る。墓地は最初から。どちらも続くフレームで一つずつ（Village.update）。
  s.startPlans = ['graveplot', 'farm'];
  s.stages = [{ day: g.clock.day, i: 0 }];
  for (const r of founders) {
    r.sid = s.id;
    r.trip = null;
    r.task = null;
    r.homeId = null;
    r.path = [];
    g.note(r, `${name}${old ? 'に戻り、住み直した' : 'を開いた'}。`);
  }
  g.residentsChanged();
  Residents.assignJobs(g, s);
  Residents.assignHomes(g, s);
  const who = founders[0]?.name ?? '開拓者';
  const text = drifters
    ? `流れ者の${who}たちが、${name}の跡に身を寄せ合い、住み直した。`
    : old
    ? `${who}たちが${from ? from.name + 'を発ち、' : ''}浄化された${name}の跡に戻り、住み直した。`
    : `${who}たちが${from ? from.name + 'を発ち、' : ''}新しい土地に${name}を開いた。${honored ? honor!.why : ''}`;
  g.report(s, text, 'good', true);
  g.markYear(3, old ? `${name}に人が戻った` : `${name}が開かれた`);
  if (siteId != null && !drifters) g.addChronicle(`${g.world.sites[siteId]?.name ?? '廃村'}に、再び人の火がともった。`, 'good');
  g.navDirty = true;
  g.flowDirty = true;
  // 生き残りの集落が、また一つできた。
  if (g.emptySince != null) {
    g.addChronicle(`灯の消えた土地に、${name}の火がともった。${g.clock.day - g.emptySince}日ぶりの灯だった。`, 'good');
    g.emptySince = null;
  }
  return s;
}

/** 集落が落ちた。跡は廃村になる（湧く場所・漁れる場所）。 */
export function fall(g: Game, s: Settlement, captureAbstract?: boolean): void {
  if (s.fallen) return;
  s.fallen = true;
  s.fallenDay = g.clock.day;
  // 近くの村でも、夜明けまでに出現しなかった群れの被害は抽象シミュレーションで決まる。
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'fall', x: s.x, y: s.y, sid: s.id, abstract: captureAbstract || !g.detailed.has(s.id) });
  // 最後の記録：誰がいつ死んだか、最後に死んだのは誰か。
  const dead = g.residents.filter((r) => !r.alive && (r.sid === s.id || r.restSid === s.id)).sort((a, b) => (b.deathDay ?? 0) - (a.deathDay ?? 0));
  const fled = g.residents.filter((r) => r.alive && r.record.some((n) => n.text === `${s.name}が落ちる最後の夜に逃げ延びた。`)).map((r) => r.name);
  s.fallRecord = {
    last: dead[0]?.name ?? '', lastCause: dead[0]?.deathCause ?? '', deaths: dead.length,
    names: dead.slice(0, 8).map((r) => ({ name: r.name, day: r.deathDay ?? 0, cause: r.deathCause ?? '' })),
    fled, founded: s.foundedDay, peak: Math.max(dead.length + fled.length, s.seen?.pop ?? 0),
  };
  g.deeds.push({ kind: 'fell', day: g.clock.day, sid: s.id });
  s.raid = null;
  s.forge = null;
  const fell: Building[] = [];
  for (const b of g.bOf(s)) {
    if (b.maxHp >= 9000) continue;
    for (const id of b.occupants) {
      const r = g.resident(id);
      if (r) r.inside = null;
    }
    b.occupants = [];
    if (b.progress < 1) { g.removeBuilding(b); continue; }
    if (!b.broken) fell.push(b);
    b.broken = true;
    b.plug = undefined;
    b.hp = 0;
  }
  Village.collapseSound(g, fell);
  // 跡は廃村になる。蓄えの鉄は瓦礫に埋もれる。
  const rng = new Rng(g.world.seed ^ (s.id * 104729 + g.clock.day));
  // 穢れの元は、最後に人が籠もる聖堂の跡。落ち方は最後の死因から読む。
  const ch = g.bOf(s).find((b) => b.type === 'chapel');
  // 皆が逃げ延びて絶えた夜は、最後の死が何年も前のことがあるので、その死因でなく襲われて落ちたと読む。
  const overrun = fled.length > 0 && (dead[0]?.deathDay ?? 0) < g.clock.day;
  const cause = overrun ? 'horde' as const : causeOfFall(s.fallRecord.lastCause, s.fallRecord.deaths);
  const core = ch ? { x: ch.doorX, y: ch.doorY, core: 'chapel' as const, cause } : undefined;
  const site = g.world.addSite('ruin', `${s.name}の跡`, s.x, s.y, 150, rng, core);
  // 陥落の跡は穢れて始まる。
  const pileCount = Math.max(3, Math.min(10, 3 + Math.floor(s.stock.iron / IRON_PER_PILE)));
  const before = g.world.piles.length;
  // 瓦礫は崩れた家の脇（壁ぎわ）に寄せる（何が起きたかが読めるように）。
  const spots: { x: number; y: number }[] = [];
  for (const b of rng.shuffle(g.bOf(s).filter((o) => o.broken && !isLine(o.type)))) {
    const r = bodyRect(b), side = rng.chance(0.5) ? 1 : -1;
    spots.push({ x: side > 0 ? r.x1 + 14 : r.x0 - 14, y: (r.y0 + r.y1) / 2 + rng.range(-6, 6) });
  }
  g.world.placePiles(rng, site, pileCount, 'rubble', undefined, spots);
  for (let i = before; i < g.world.piles.length; i++) g.piles.push(IRON_PER_PILE);
  // 崩れた家のそばに、残された壺と木箱。壺か木箱か・中身が残るかは、落ちた時の蓄えから：
  //   食料の尽きて落ちた集落の壺は空で、蓄えを抱えたまま破られた集落には残る。
  const { food, wood } = s.stock;
  const lean = { pot: food >= wood ? 0.65 : 0.4, food: Math.min(0.8, food / 30), wood: Math.min(0.8, wood / 40), amt: [1, food + wood > 40 ? 3 : 2] as const };
  for (const b of g.bOf(s)) {
    if (!b.broken || isLine(b.type) || !rng.chance(0.6)) continue;
    const a = rng.range(0, Math.PI * 2), d = rng.range(22, 34);
    const n = g.world.placeCaches(rng, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, rng.int(1, 2), true, undefined, lean);
    for (let i = 0; i < n; i++) g.cacheOpen.push(false);
  }
  g.siteState.push({ wood: 0, stone: 0, guardDay: 0, lordDownDay: 0, miasma: initialMiasma(g, site) });
  g.wild = null; // 清めが止まり、跡が穢れる：野の濃さを作り直させる
  s.ruinSiteId = site.id;
  s.stock = { food: 0, wood: 0, stone: 0, iron: 0, herb: 0 };
  g.world.burnSettlement(s.x, s.y);
  g.flows.delete(s.id);
  g.navDirty = true;
  g.flowDirty = true;
  g.addLog(`${s.name}は落ちた。最後の灯が消え、跡は廃村となった。`, 'death', true);
  g.markYear(1, `${s.name}が落ちた`);
  if (s.id === g.homeSid) {
    g.banner = { text: `${s.name}は落ちた`, sub: '最後の灯が消えた。生き延びた者は、ほかの集落を頼るしかない。', t: 0 };
  }
  g.checkFall();
}

/** 開拓の行き先で、坂の一段（World.slopeCost）を道のりのいくつ分に数えるか。 */
const FOUND_SLOPE = 300;

/** 新しい集落を開ける場所か（ほかの集落・浄化していない場所から離れている）。 */
export function roomFor(g: Game, x: number, y: number): boolean {
  // 軽い遠さのチェックを先に、土地をなめるチェック（settlementRoom）は後に（開拓の行き先探しは夜明けのフレームに何十か所も調べる）。
  for (const s of g.settlements) {
    const d = dist(x, y, s.x, s.y);
    if (!s.fallen && d < 760) return false;
    if (s.fallen && d < 400 && d > 10) return false;
  }
  // 聖都のまわりの人の土地には、新しい集落を開かない（寄りかかって暮らす村は、世界の始まりに寄せた二つだけ）。
  if (g.world.nearHoly(x, y, HOLY_LAND)) return false;
  for (const st of g.world.sites) {
    // 処刑場の丘は、浄めた後も柵と堀と盛り土の丘が残るので、その上には集落を開かない。
    if (st.purified && !st.enclosure) continue;
    // 新しい集落は小さな輪から始まるので、その広さで離れていればよい。
    if (dist(x, y, st.x, st.y) < st.r + RING_RADII[0] + 140) return false;
  }
  return g.world.settlementRoom(x, y);
}

/** 開拓の行き先を探す。浄化した廃村を空いた土地より優先する。 */
export function pickFoundingSpot(g: Game, from: Settlement): { x: number; y: number; siteId?: number } | null {
  // 出発する集落から歩いて行ける所だけ（川向こうの、渡れない陸には開かない）。
  // 廃村には、門の前の水（gateFrontDry）を見ない。場所が決まっているので、見ると川のそばの廃村に住み直せなくなる。
  const gate = from.gates[0] ?? { x: from.x, y: from.y };
  const ruins = g.world.sites
    .filter((st) => st.kind === 'ruin' && st.purified && dist(st.x, st.y, from.x, from.y) < 2600)
    .filter((st) => sameLand(g.world, gate.x, gate.y, st.x, st.y))
    .filter((st) => !g.settlements.some((s) => !s.fallen && dist(s.x, s.y, st.x, st.y) < 760))
    .filter((st) => g.world.settlementRoom(st.x, st.y))
    .sort((a, b) => dist(a.x, a.y, from.x, from.y) - dist(b.x, b.y, from.x, from.y));
  if (ruins.length) return { x: ruins[0].x, y: ruins[0].y, siteId: ruins[0].id };
  // 空いた土地：浄化していない場所が近くに少ない所を選ぶ。
  let best: { x: number; y: number } | null = null, bs = 1e9;
  for (let t = 0; t < 80; t++) {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(800, 1600);
    const x = from.x + Math.cos(a) * d, y = from.y + Math.sin(a) * d * 0.7;
    if (!roomFor(g, x, y)) continue;
    if (!sameLand(g.world, gate.x, gate.y, x, y)) continue;
    const near = g.world.sites.filter((st) => sourceUp(g, st) && dist(st.x, st.y, x, y) < RAID_RANGE).length;
    // 平らな所を少し好む（坂の一段が 300 遠いのと同じくらい。浄化していない場所の近さよりずっと弱い）。測るのが重いので、一番を置き換えうる所だけ測る。
    let score = near * 1000 + d;
    if (score < bs) score += g.world.slopeCost(x, y) * FOUND_SLOPE;
    // 門の前が水に掛かる所には開かない。いまの一番を置き換える所だけ見ればよい。
    if (score < bs && g.world.gateFrontDry(x, y)) { bs = score; best = { x, y }; }
  }
  return best;
}

export { isWall };
