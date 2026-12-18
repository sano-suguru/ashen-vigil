// 世界の暮らし：LOD、遠くの集落を数字で進めること、開拓者・移り住み・流れ者、数字の襲撃。設計書 §3・§14。
//   - 主人公の近く（DETAIL_NEAR）の集落は、住民一人ずつ歩いて暮らす（residents.ts）。
//   - 遠く（DETAIL_FAR より遠い）の集落は、住民の位置を止め、仕事の量・食べる量・建てる早さ・夜襲の被害を数字で進める。
//     住民の名前・家族・記録はそのまま残るので、近づけばまた一人ずつ動き出す。
import { abstractClear, remnantsOf, clearable, stoneShort } from './fallen';
import { capOf } from './downed';
import type { Game } from './game';
import type { Settlement, RaidSize, Resident, Building } from './types';
import { dist } from '../core/math';
import { DETAIL_NEAR, DETAIL_FAR, MAX_SETTLEMENTS, RAID_RANGE } from './constants';
import { wallSegs } from './ring';
import { BUILD_DEFS, isStanding, isWall } from './buildings';
import { seasonOf, seasonName } from './time';
import * as Village from './village';
import * as Residents from './residents';
import * as Npc from './npc';
import { chapelOf, pickFoundingSpot, updateSeen, beaconNews, canReach } from './settlement';
import { foldRaid, wraithsOf, USTATS as USTATS_ } from './undead';
import { forgeWork, smithy, SMITHY_UPGRADE_WORK } from './expedition';
import { startTrip, spawnWanderer, flee, ruinDawn } from './travel';
import * as Funeral from './funeral';
import * as Miasma from './miasma';
import { fledStory } from './records';
import { workMul, animalMul } from './character';
import { B_SWAMP } from '../world/terrain';
import { avgMul, skill } from './skills';
import { knightsOf } from './oath';
import { tiedToHero } from './hero';
import * as Jobs from './jobs';
import * as Werewolf from './werewolf';
import { tally } from './tally';
import * as Keepsakes from './keepsakes';
import * as Watch from './watch';
import * as Holy from './holy';

/** 一人ずつ動かす住民の、全体での目安（設計書 §14）。 */
const DETAIL_CAP = 100;
/** 遠くの集落を進める間隔（秒）。 */
const ABSTRACT_STEP = 5;
/**
 * 数字で進める集落の稼ぎ（1 秒あたり）。一人ずつ働く集落で、昼に農夫一人が手入れで畑を育てた量と狩人一人が倉へ持ち帰った食べ物を、いくつものシードで測った平均に合わせる：
 * 農夫一人の手入れで畑が育つ量（手入れしなくても育つ分は village.ts で、どちらの集落も同じ）と、狩人一人が持ち帰る食べ物。
 * 一人ずつ働く時は畑・獲物と倉の間を歩く手間があり、数字の稼ぎがそれより多いと、遠くの集落だけ豊かになる。
 */
const FARM_TEND = 0.0015, HUNT_FOOD = 0.031;

// ---- LOD ----

/** 詳しさを決める中心：主人公。倒れている間は、画面が映している聖堂。 */
export function detailFocus(g: Game): { x: number; y: number } {
  const ch = g.body.dead ? g.chapel : undefined;
  return ch ? { x: ch.x, y: ch.y } : g.body;
}

export function updateDetail(g: Game, force: boolean): void {
  // 時が流れている間は、すべての集落を数字で進める（§26 D）。
  if (g.flowing) {
    for (const s of g.settlements) if (g.detailed.has(s.id)) fold(g, s);
    Holy.setLive(g, Holy.holyOf(g), new Set());
    return;
  }
  // 倒れている間は、画面が映している聖堂のまわりを動かす。
  const k = detailFocus(g);
  const cands = g.settlements
    .filter((s) => !s.fallen)
    .map((s) => ({ s, d: dist(k.x, k.y, s.x, s.y) }))
    .sort((a, b) => a.d - b.d);
  let total = 0;
  const want = new Set<number>();
  // 聖都は、主人公のいる区画と隣だけを一人ずつ動かす（設計書 §56）。数えるのも、その区画の住民だけ。
  let wards = new Set<number>();
  cands.forEach(({ s, d }, i) => {
    const on = g.detailed.has(s.id);
    const inside = on ? d < DETAIL_FAR : d < DETAIL_NEAR;
    if (!inside) return;
    if (s.holy) wards = Holy.liveWards(g, s, k);
    const n = s.holy ? Holy.liveCount(g, s, wards) : g.rOf(s).length;
    if (i > 0 && total + n > DETAIL_CAP) return;
    total += n;
    want.add(s.id);
  });
  for (const s of g.settlements) {
    const on = g.detailed.has(s.id);
    if (s.fallen) { if (on) g.detailed.delete(s.id); continue; }
    if (on && !want.has(s.id)) fold(g, s);
    else if (!on && want.has(s.id)) unfold(g, s, force);
  }
  const hs = Holy.holyOf(g);
  Holy.setLive(g, hs, hs && want.has(hs.id) ? wards : new Set());
  updateSeen(g);
}

/** 数字に畳む。 */
function fold(g: Game, s: Settlement): void {
  g.detailed.delete(s.id);
  // 外にいる人狼は、人の姿に戻って家へ帰る（設計書 §28）。
  Werewolf.fold(g, s);
  Npc.fold(g, s);
  foldRaid(g, s);
  for (const r of g.rOf(s)) {
    // 高い所の見張りは、登り口に下ろす（数字で進める間は高い所の記録を持たない。§36）。
    Watch.dropResident(g, r);
    // 聖都の市へ運んでいた農夫は、荷を村へ戻して家に入る（聖都の市に立ったまま止めない。§56）。
    const toMarket = r.task?.kind === 'market';
    if (r.carrying) Residents.deposit(g, r);
    if (toMarket) { const home = Residents.shelterOf(g, r, s); if (home) Residents.enter(g, r, home); }
    if (r.task?.kind === 'build' || r.task?.kind === 'forge') r.task = null;
    r.task = null;
    r.path = [];
    r.pathFor = '';
    r.moving = false;
    // 止めた所で、働く・構えた・のけぞった姿のまま立たせない（描く姿は r.state・r.attackT・r.hurtT で決まる。motion.ts の groundPose）。
    r.attackT = 0;
    r.hurtT = 0;
    if (r.inside == null) r.state = 'idle';
    r.sayText = null;
  }
  g.flows.delete(s.id);
}

/** 数字から住民を起こす。 */
function unfold(g: Game, s: Settlement, first: boolean): void {
  g.detailed.add(s.id);
  if (!first) {
    const night = g.night;
    for (const r of g.rOf(s)) {
      r.task = null;
      r.path = [];
      r.pathFor = '';
      if (r.inside != null) continue;
      const home = Residents.shelterOf(g, r, s);
      // 騎士の住民は体（npc.ts）が動き、住民の規則では外へ出ないので入れない（中にいる記録が残り、司祭が診に行けなくなる）。
      if (night && home && r.job !== 'watchman' && r.job !== 'knight') { Residents.enter(g, r, home); continue; }
      const base = home ?? chapelOf(g, s);
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(10, 60);
      const x = (base?.doorX ?? s.x) + Math.cos(a) * d, y = (base?.doorY ?? s.y) + 8 + Math.abs(Math.sin(a)) * d * 0.5;
      if (Residents.canStand(g, x, y)) { r.x = x; r.y = y; } else { r.x = base?.doorX ?? s.x; r.y = (base?.doorY ?? s.y) + 4; }
    }
    Npc.unfold(g, s);
  }
  g.flowDirty = true;
}

// ---- 遠くの集落を数字で進める ----

export function update(g: Game, dt: number): void {
  g.abstractT += dt;
  if (g.abstractT < ABSTRACT_STEP) return;
  const step = g.abstractT;
  g.abstractT = 0;
  for (const s of g.settlements) {
    // 聖都は区画ごとに進め、数字の分は夜明けに holy.ts で進める（設計書 §56）。
    if (s.fallen || s.holy || g.detailed.has(s.id)) continue;
    abstractTick(g, s, step);
  }
}

export function abstractTick(g: Game, s: Settlement, dt: number): void {
  const people = g.rOf(s);
  for (const r of [...people]) {
    if (r.id === g.heroRid) continue;
    Residents.needs(g, r, dt);
    if (r.alive) Residents.eatFromStock(g, r);
  }
  if (g.night || s.fallen) return;
  // 主人公は自分の体で動くので、数字の働き手に数えない（遠くにいる間も、務めの分だけ稼いでしまう）。時が流れる間は、自分の集落で
  //   暮らしている（家に籠もって死なないだけ。§33 の 7）ので、務めの分だけ働く。数えないと、主人公のほかに働ける大人のいない家は、
  //   早送りが明けると飢えている。
  // 技の平均や大工の仕事は、元の住民の順で計算する。
  const farmers: Resident[] = [], hunters: Resident[] = [], carps: Resident[] = [];
  let gatherers = 0, smiths = 0, healer = false;
  for (const r of g.rOf(s)) {
    if (r.age < 15 || (r.id === g.heroRid && !g.flowing)) continue;
    switch (r.job) {
      case 'farmer': farmers.push(r); break;
      case 'hunter': hunters.push(r); break;
      case 'carpenter': carps.push(r); break;
      case 'gatherer': gatherers++; break;
      case 'blacksmith': smiths++; break;
      case 'priest': case 'herbalist': healer = true; break;
    }
  }
  const own = g.bOf(s);
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  // 畑。
  const farms = own.filter((b) => b.type === 'farm' && b.progress >= 1 && !b.broken);
  if (farms.length && farmers.length) {
    for (const f of farms) {
      if (f.growth! >= 1) {
        f.growth = 0;
        const amt = (seasonOf(g.cal, g.clock.day) === 2 ? 12 : 9) * workMul(g, s, 'farm') * avgMul(farmers, 'farm');
        s.stock.food += amt;
        tally(s, 'harvest', amt);
        Village.afterHarvest(g, f);
      } else if (!winter && !g.world.blightSpot(f.x, f.y)) f.growth = Math.min(1, f.growth! + dt * FARM_TEND * Math.min(1, farmers.length / farms.length));
    }
  }
  // 採集（冬の農夫と、手の空いた者も）。
  // 鍛冶屋は、頼まれた武具を打つ間のほかは採集に出る（一人ずつ動く時と同じ。鍛冶場のない開拓地でも、ただ食べるだけにしない）。
  // 鍛冶場が壊れている間は打てない（一人ずつ動く時と同じ）。
  const sm = s.forge ? smithy(g, s) : undefined;
  const forging = !!sm && isStanding(sm);
  gatherers += (winter ? farmers.length : 0) + (forging ? 0 : smiths);
  s.stock.food += hunters.length * HUNT_FOOD * dt * workMul(g, s, 'hunt') * Math.min(1.5, animalMul(g, s.x, s.y)) * avgMul(hunters, 'hunt');
  if (!farms.length) gatherers += farmers.length;
  const ratio = s.kind === 'stonefort' ? 0.8 : s.kind === 'woodcut' ? 2.6 : 1.6;
  // 落ちた町の跡が残る間は、採集に出る者は採集の代わりに跡を片付ける（一人ずつ動く時も、採集より先に片付ける。§55）。
  const short = stoneShort(g, s);
  const clearing = remnantsOf(g, s).some((b) => clearable(g, s, b, short)) ? gatherers : 0;
  for (let i = 0; i < gatherers - clearing; i++) {
    // 沼のそばの集落は薬草も摘む。
    if (s.stock.herb < 8 && i === 0 && (s.biome === B_SWAMP || s.kind === 'stilt')) s.stock.herb += 0.004 * dt * workMul(g, s, 'herb');
    if (s.stock.stone * ratio < s.stock.wood) s.stock.stone += 0.13 * dt * workMul(g, s, 'stone');
    else {
      const w = 0.22 * dt * workMul(g, s, 'wood');
      s.stock.wood += w;
      // 採った分は、夜明けに集落の近くの木を切り株にする（growth.ts。早送りの景色で森の縁が退いていく）。
      s.woodCut = (s.woodCut ?? 0) + w;
    }
  }
  // 大工（資材を運ぶ・歩く手間の分だけ、一人ずつ動く時より遅い）。
  let idleCarps = 0;
  for (let i = 0; i < carps.length; i++) {
    const b = Village.chooseConstruction(g, s);
    if (!b) { idleCarps = carps.length - i; break; }
    buildAbstract(g, s, b, dt * 0.5 * avgMul([carps[i]], 'build'));
  }
  // 建てる物のない大工も、跡を片付ける。
  abstractClear(g, s, idleCarps + clearing, dt);
  // 鍛冶屋が、主人公の頼んだ武具と NPC の騎士の武具を打つ。
  if (forging && smiths) forgeWork(g, s, dt);
  // 司祭（と薬師）が傷を癒し、感染を診る（設計書 §19・§26 G）。
  Jobs.abstractHerbalist(g, s, dt);
  if (healer) {
    const sick = g.rOf(s).find((r) => r.infectedDay != null && (s.stock.herb >= Jobs.herbCost(g, s) || r.treatedDay == null));
    if (sick) Funeral.treatInfection(g, s, sick, null);
    // 傷のいちばん深い一人（騎士は体の体力の割合で比べる。§39）を診る。
    const hurt = g.rOf(s).filter((r) => r.hp < 70 && r.job !== 'knight').sort((a, b) => a.hp - b.hp)[0];
    const kn = knightsOf(g, s).filter((n) => !n.dead && n.hp < n.maxHp * 0.7).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const mul = 0.04 * dt * workMul(g, s, 'heal');
    if (kn && (!hurt || kn.hp / kn.maxHp < hurt.hp / 100)) kn.hp = Math.min(kn.maxHp, kn.hp + kn.maxHp * mul);
    else if (hurt) hurt.hp = Math.min(capOf(hurt), hurt.hp + 100 * mul);
  }
  // 亡骸を弔う。司祭は近くの祭壇のない場所へ清めに出向く（§20）。
  Funeral.abstractRites(g, s, dt);
  Miasma.abstractCleanse(g, s);
}

function buildAbstract(g: Game, s: Settlement, b: Building, dt: number): void {
  if (b.upgrade && b.progress >= 1 && !b.broken) {
    if (!Residents.payUpgrade(s, b)) return;
    b.upgrade.progress = Math.min(1, b.upgrade.progress + dt / SMITHY_UPGRADE_WORK);
    if (b.upgrade.progress >= 1) {
      Residents.tierUp(g, b);
      g.addChronicle(`${s.name}の鍛冶場が${['', '', '二', '三'][b.tier ?? 1]}段目になった。`, 'good'); // 見た目で分かるので、できごとには出さない（§41）
    }
    return;
  }
  if (b.progress >= 1) {
    if (!Residents.payFor(g, s, b, null)) return;
    b.hp = b.maxHp;
    if (b.broken) { b.broken = false; g.navDirty = true; Keepsakes.patched(g, b); Village.kindle(g, b); }
    if (b.plug) { b.plug = undefined; Keepsakes.patched(g, b); }
    return;
  }
  if (!Residents.payFor(g, s, b, null)) return;
  b.progress = Math.min(1, b.progress + dt / BUILD_DEFS[b.type].work);
  if (b.progress >= 1) Residents.completed(g, b, null);
}

// ---- 数字の襲撃 ----

/** 守り手一人の値（§29）：2 ＋ 戦う÷30 ＋ 武具の段×0.5。騎士も見張りも、主人公も同じ式。 */
export function guardValue(r: Resident | undefined, gear?: { sword: number; armor: number; shield: number }): number {
  const lv = gear ? gear.sword + gear.armor + gear.shield : 0;
  return 2 + skill(r, 'fight') / 30 + lv * 0.5;
}

/** 集落の守りの強さ（数字の襲撃で使う）。 */
export function defenseOf(g: Game, s: Settlement): number {
  const own = g.bOf(s);
  // 水が凍っている間、付け柵の立っていない水の側は破れ目（輪が閉じていないのと同じ。設計書 §55）。
  const ring = Village.ringComplete(g, s) && !Village.iceBreach(g, s);
  const stone = Village.stoneCount(g, s);
  const towers = own.filter((b) => b.type === 'watchtower' && isStanding(b)).length;
  // 灯っている火（篝火と見張り台の火籠）。見張り台の重みのうち灯りの分は、薪がなく灯らない夜には数えない。
  const fires = litFires(g, s);
  const adults = g.rOf(s).filter((r) => r.age >= 15).length;
  let d = 2 + adults * 0.4 + (ring ? 5 : 0) + (stone / wallSegs(s)) * 10 + towers * 1.1 + fires * 0.4;
  // 守り手：見張りと騎士（§29：騎士も見張りと同じ「守り手の一人」として、技と武具で数える）。主人公も 15 歳以上で、近くにいて自分の体で戦っていない時は一人に数える（heroGuards）。
  for (const r of g.rOf(s)) if (r.job === 'watchman' && r.age >= 15 && r.hp > 30 && r.id !== g.heroRid) d += guardValue(r);
  for (const n of knightsOf(g, s)) if (!n.dead) d += guardValue(Npc.residentOf(g, n), n.gear);
  const hr = g.heroRid >= 0 ? g.resident(g.heroRid) : undefined;
  if (s.id === g.homeSid && hr && hr.alive && hr.age >= 15 && !g.body.dead && heroGuards(g, s)) d += guardValue(hr, g.body.gear);
  return d;
}

/**
 * 主人公が、数字で進める集落 s の守り手に数えられるか。その集落の夜襲の届く範囲にいて（遠くを旅している間は守れない）、
 * s がいちばん近い集落の時だけ（よその集落の守りに立っている間は数えない）。s を一人ずつ動かしている間は、
 * 主人公は自分の体で戦うので、数字の守りには入れない（二重に数えない）。
 */
function heroGuards(g: Game, s: Settlement): boolean {
  const d = dist(g.body.x, g.body.y, s.x, s.y);
  if (g.detailed.has(s.id) || d > RAID_RANGE) return false;
  return !g.settlements.some((o) => !o.fallen && o !== s && dist(g.body.x, g.body.y, o.x, o.y) < d);
}

/**
 * 守り切った夜に一人斃れる見込みの上限と、斃れ始める押され具合（強さ ÷ 守り）。一人ずつ動かす夜を、主人公が何もしないで
 * 22 のシード・20 日流して測った平均に合わせた（押され具合が上がるほど増え、守りと並ぶ頃に一晩 0.3 人ほど）。
 */
const HOLD_LOSS = 0.35, HOLD_FROM = 0.3;

/** 押され具合（柵を叩く強さ power と守り def）から、前に立つ者が一人斃れる見込み（sim:raid の見込みにも使う）。 */
export function holdLossChance(power: number, def: number): number {
  return def <= 0 ? 0 : HOLD_LOSS * Math.min(1, Math.max(0, (power / def - HOLD_FROM) / (1 - HOLD_FROM)));
}

/**
 * 死霊一体が一晩に籠もった人を啜り殺す見込み（灯っている火のない集落で）。一人ずつ動かす集落と同じ数え方（sim:raid の死霊の死者）で
 * 測った死者に合わせる。火（篝火・見張り台の火籠）が灯るほど、1 / (1 + 火の数) で減る。屍者の枠の乱数の細部（屍車・群れなど）は
 * wraithsOf では見ず、この割合に含めて合わせてある。
 */
const WRAITH_KILL = 0.085;

/** 灯っている火（篝火と見張り台の火籠）の数。 */
function litFires(g: Game, s: Settlement): number {
  return g.bOf(s).filter((b) => (b.type === 'brazier' || b.type === 'watchtower') && isStanding(b) && !b.unlit).length;
}

/** 守りの数字に数える守り手か（外の持ち場に立つ）。 */
function guarding(g: Game, r: Resident): boolean {
  return r.job === 'knight' || (r.job === 'watchman' && r.age >= 15 && r.hp > 30 && r.id !== g.heroRid);
}

/** 数字の夜襲で、死霊 wraiths 体に啜り殺される人の見込み（sim:raid の見込みにも使う）。 */
export function wraithDeaths(g: Game, s: Settlement, wraiths: number): number {
  return wraiths * WRAITH_KILL / (1 + litFires(g, s));
}

/**
 * 数字の夜襲の、死霊の分：死霊は柵も壁も抜け、柵も叩かない。そこで守りの数字とは別に、群れに入る死霊の数と灯っている火の数で、家の
 * 中の人を啜り殺す。一人ずつ動かす集落と同じく、籠もっていても助からない夜があり、篝火を足した集落ほど人を失いにくい（死霊に
 * 奪われた人は Residents.die が数え、その集落は篝火を足す）。最後の一人は残す（集落が落ちる夜は、強さと守りの差で決め、逃げ延びる
 * 者も出す）。啜り殺した人数を返す。
 */
function wraithNight(g: Game, s: Settlement, wraiths: number): number {
  const expect = wraithDeaths(g, s, wraiths);
  if (expect <= 0) return 0; // 死霊の来ない夜は、乱数も引かない（ほかの数字の夜の乱数の並びを変えない）
  let deaths = Math.floor(expect + g.rng.next());
  if (deaths <= 0) return 0;
  // 守り手は外の持ち場に立つので、家の中で眠る人から。匿われた・柵の外の小屋の・獣の姿の・倒れ伏した人は、家で眠っていない。
  const pool = g.rOf(s).filter((r) => r.id !== g.heroRid && !guarding(g, r) && !r.hidden && r.exiled == null && r.beast == null && !r.down);
  deaths = Math.min(deaths, g.rOf(s).filter((r) => r.id !== g.heroRid).length - 1);
  // 灯っている火（と聖堂）から遠い家の人ほど狙われやすい（火のそばの家は灯りで弱った死霊しか届かない）。
  const lights = g.bOf(s).filter((b) => isStanding(b) && (b.type === 'chapel' || ((b.type === 'brazier' || b.type === 'watchtower') && !b.unlit)));
  const weight = (r: Resident) => {
    const h = g.building(r.inside ?? r.homeId) ?? r; // 籠もっている所（聖堂へ逃げた人は聖堂）
    return 20 + (lights.length ? Math.min(...lights.map((b) => dist(b.x, b.y, h.x, h.y))) : 200);
  };
  let n = 0;
  while (deaths-- > 0 && pool.length) {
    const ws = pool.map(weight), sum = ws.reduce((a, b) => a + b, 0);
    let x = g.rng.next() * sum, k = 0;
    while (k < pool.length - 1 && x >= ws[k]) x -= ws[k++];
    const r = pool.splice(k, 1)[0];
    Residents.die(g, r, '死霊に命を啜られた', false, true, true);
    n++;
  }
  // 人を失った集落は、しばらく襲撃が和らぐ（夜明けに決まるので、die の夜の記録が付かない。その夜の日付で記録する）。
  if (n) s.lossDay = g.clock.day - 1;
  return n;
}

/**
 * 主人公から遠くの集落の夜襲（と、一人ずつ動かしている集落の、夜明けまでに出なかった群れの残り）を、強さと守りの数字で決める。
 * wraithShare は日暮れに組んだ群れの強さ 1 あたりの死霊の数（夜のうちに場所が浄められても、その夜の群れは変わらない。渡さなければ
 * その夜の日付で見積もる）。wraithBack は、一人ずつ動いた後に畳んで返した死霊の数（もう家の中の人を襲ったので、数え直さない）。
 */
export function resolveRaid(g: Game, s: Settlement, power: number, size: RaidSize, wraithShare?: number, wraithBack = 0): void {
  // 守りは死霊が人を奪う前の夜の守り。柵を叩くのは死霊のほかの分だけ。夜明けに決めるので、群れを組んだ日暮れの日付（前の日）で測る。
  //   一人ずつ動かしている集落では、死霊の分を数字で決めない（籠もった人を襲う死霊は、その場で動いている。出なかった死霊が、見えない
  //   まま人を奪わないように）。
  const def = defenseOf(g, s);
  const night = g.clock.day - 1;
  const wraiths = wraithShare != null ? power * wraithShare : wraithsOf(g, s, power, night);
  if (!g.detailed.has(s.id)) {
    const taken = wraithNight(g, s, Math.max(0, wraiths - wraithBack));
    // 主人公の集落の死は、一人ずつ記録に出る。
    if (taken && s.id !== g.homeSid) g.report(s, `${s.name}で、${taken}人が死霊に命を啜られた。`, 'bad', true);
  }
  power = Math.max(0, power - wraiths * USTATS_.wraith.cost); // 死霊は柵を叩かない。undead.ts とは循環 import なので、使う時に参照する
  const excess = power - def;
  const own = g.bOf(s);
  // 守り切った夜も、押されるほど前に立つ者が斃れることがある（一人ずつ動かす夜は、守りが勝っていても柵のどこかが破られ、そこで
  //   戦った見張りや騎士が斬られる。数字の夜だけ死者が出ないと、主人公のそばの集落だけが厳しくなる）。
  //   一人ずつ動かしている集落の、夜明けに残った群れの分には足さない（その夜の死は、その場で起きている）。
  const holdP = g.detailed.has(s.id) ? 0 : holdLossChance(power, def);
  const holdLoss = holdP > 0 && g.rng.chance(holdP);
  if (excess <= 0) {
    // 守り切った。柵が少し傷む。
    const wall = own.filter((b) => isWall(b.type) && isStanding(b));
    if (wall.length && power > 2) {
      const w = g.rng.pick(wall);
      w.hp = Math.max(1, w.hp - power * 4);
    }
    if (!holdLoss) return;
  }
  const lines: string[] = [];
  // 建物が破られる（柵・門から、次に家）。
  let breaks = excess > 0 ? Math.floor(excess / 5 + g.rng.next()) : 0;
  const walls = own.filter((b) => isWall(b.type) && isStanding(b));
  const houses = own.filter((b) => (b.type === 'house' || b.type === 'storehouse' || b.type === 'smithy') && isStanding(b));
  let broke = 0;
  const fell: Building[] = [];
  while (breaks-- > 0) {
    const pool = walls.length ? walls : houses;
    if (!pool.length) break;
    const b = pool.splice(g.rng.int(0, pool.length - 1), 1)[0];
    b.hp = 0;
    b.broken = true;
    b.plug = undefined;
    if (isWall(b.type)) b.struckNights = (b.struckNights ?? 0) + 1; // 数字で進める夜も、破られた柵を記録する（踏み台を据える所。§36）
    fell.push(b);
    if (b.occupants.length) Residents.evacuate(g, b);
    if (!isWall(b.type)) Funeral.scorch(g, b.x, b.y, Math.max(b.w, b.d) / 2 + 10);
    broke++;
  }
  // 破られたのはその夜（夜明けに決まるので前の日。騎士の誓いがその夜の被害と数える）。
  if (broke) { g.navDirty = true; lines.push(`${broke}か所が破られた`); s.harmDay = g.clock.day - 1; }
  const ch = chapelOf(g, s);
  if (ch && isStanding(ch) && excess > 16 && g.rng.chance(0.3)) {
    ch.hp = 0;
    ch.broken = true;
    fell.push(ch);
    lines.push('聖堂が崩された');
    s.harmDay = g.clock.day - 1;
  }
  if (import.meta.env?.DEV && g.onCapture) for (const b of fell) Village.captureBreak(g, b, true);
  Village.collapseSound(g, fell);
  // 死者。騎士から、次に見張りから倒れる（§29：群れと主に真っ先に立たされる）。
  // 鐘で早く籠もった集落は、死者が一人少ない（§26 G）。
  const lost = excess > 0 ? Math.floor(excess / 9 + g.rng.next() * 0.7) : 0;
  let deaths = Math.max(0, Math.max(lost, holdLoss ? 1 : 0) - (s.belledDay === g.clock.day - 1 || s.belledDay === g.clock.day ? 1 : 0));
  // 大群の夜は、騎士が倒れる確率が上がる。
  // 大群は季節ごとに必ず来るので、前のまれな「大きな群れ」（35%）より確率を下げる（§33 の 13）。
  if (size === 'horde' && deaths === 0 && knightsOf(g, s).length && excess > 4 && g.rng.chance(0.12)) deaths = 1;
  // 主人公の体は、その場にいる（数字の夜襲の的にはならない。§26）。
  const front = (r: Resident) => (r.job === 'knight' ? 2 : r.job === 'watchman' ? 1 : 0);
  const pool = g.rOf(s).filter((r) => r.id !== g.heroRid).sort((a, b) => front(b) - front(a) || g.rng.next() - 0.5);
  // 守り切った夜に斃れるのは、前に立つ騎士か見張りだけ（いなければ誰も斃れない）。最後の一人は残す（守り切った夜に集落は落ちない）。
  if (excess <= 0) deaths = Math.min(deaths, pool.length - 1, pool.filter((r) => front(r) > 0).length);
  let victims: Resident[] = pool.slice(0, Math.min(deaths, pool.length));
  // 最後の夜：0〜2 人が逃げ延び、本物の流れ者になる（設計書 §19）。
  if (victims.length && victims.length >= pool.length) {
    const n = Math.min(g.rng.int(0, 2), victims.filter((r) => r.age >= 12).length);
    const able = victims.filter((r) => r.age >= 12);
    const runners = n > 0 ? able.slice(-n) : [];
    for (const r of runners) flee(g, r, s, fledStory(s, victims.filter((o) => !runners.includes(o))));
    victims = victims.filter((r) => !runners.includes(r));
    if (runners.length) g.report(s, `${runners.map((r) => r.name).join('と')}が、落ちる${s.name}から逃げ延びた。`, 'info', true);
    // 全員が逃げた時も、集落は落ちる。
    if (!victims.length) g.checkFall(s, true);
  }
  // 生き残った者のうち、噛まれた者は感染することがある。
  for (const r of pool) if (!victims.includes(r) && r.alive && !r.trip && g.rng.chance(Math.min(0.25, excess * 0.02))) Funeral.infect(g, r);
  // 大群は「季節の終わりの晩」と、ふつうの言葉で書く（決まった呼び名は作らない。§33 の 29）。
  const text = `${size === 'horde' ? `${seasonName(g.cal, g.clock.day - 1)}の終わりの晩、死者の群れが${s.name}に押し寄せた` : `${s.name}が夜襲を受けた`}。${lines.join('、')}${lines.length ? '。' : ''}${victims.length ? `${victims.length}人が死んだ。` : ''}`;
  if (lines.length || victims.length) g.report(s, text, 'bad', true);
  // 人を失ったのはその夜（夜明けに決まるので前の日。夜明けの日付で記録すると、騎士の誓いがその夜の被害と数えず、和らぎも一晩長くなる）。
  if (victims.length) s.lossDay = g.clock.day - 1;
  for (const r of victims) {
    if (!r.alive) continue;
    // 数字の夜襲は夜明けに決まる（もう夜ではない）。騎士は門で真っ先に立って倒れたので、剣を立てる（§32）。
    Keepsakes.knightFell(g, r, '門');
    Residents.die(g, r, r.job === 'knight' ? '夜襲で真っ先に立ち、斃れた' : r.job === 'watchman' ? '夜襲で持ち場を守って斃れた' : '夜襲で屍者に襲われた', false, true, true);
  }
}

// ---- 夜明け：開拓・移り住み・流れ者 ----

export function onDawn(g: Game): void {
  for (const s of g.settlements) {
    // 聖都からは開拓者も移り住む人も出ない（迎えるだけ。設計書 §56）。
    if (s.fallen || s.holy) continue;
    maybePioneer(g, s);
    maybeMigrate(g, s);
  }
  const wanderers = g.residents.filter((r) => r.alive && r.trip?.kind === 'wanderer').length;
  beaconNews(g);
  // 誰もいない世界の流れ者と住み直し（§30）。生き残りの集落があれば、今までの流れ者。
  ruinDawn(g);
  if (g.clock.day >= 2 && wanderers < 4 && g.settlements.some((s) => !s.fallen && !s.holy) && g.rng.chance(0.45 * g.world.mods.wandererMul)) spawnWanderer(g);
  updateSeen(g);
}

/** r が集落を出てよいか。leaving は一緒に出ていく人（欠かせない役目の残りを数える時に除く）。 */
function canLeave(g: Game, s: Settlement, r: Resident, leaving: Resident[] = []): boolean {
  // 騎士は誓った集落を離れない（§29）。感染した人・外の小屋の人・匿われている人・匿うかを問われている人・主人公への申し出の相手も出ていかない。
  if (r.age < 15 || r.greyDay != null || r.trip || r.inside != null && g.night || r.id === g.heroRid || r.job === 'knight') return false;
  if (r.infectedDay != null || r.exiled != null || r.hidden || g.pendingHide.includes(r.id) || g.life.proposal === r.id) return false;
  // 主人公の家族（連れ合い・親・子・孫・兄弟）、主人公が手当てしている人も、自分からは出ていかない
  // （主人公の手の中で急に消えないように）。
  if (tiedToHero(g, r)) return false;
  if (g.body.channel?.kind === 'tendwound' && g.body.channel.id === r.id) return false;
  const adults = g.rOf(s).filter((o) => o.age >= 15 && !leaving.includes(o));
  // 欠かせない役目の最後の一人は残る。
  for (const j of ['priest', 'carpenter'] as const) if (r.job === j && adults.filter((o) => o.job === j).length <= 1) return false;
  return true;
}

/** 開拓者が出る（設計書 §14：人口 8 人以上で食料に余裕のある集落から、季節に一度ほど）。 */
function maybePioneer(g: Game, s: Settlement): void {
  const day = g.clock.day;
  const living = g.settlements.filter((o) => !o.fallen && !o.holy).length;
  if (living >= MAX_SETTLEMENTS || day < g.nextFoundDay || day < s.nextPioneerDay) return;
  if (g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer')) return;
  const pop = g.rOf(s).length;
  if (pop < 8 || s.stock.food < pop * 3) return;
  if (!g.rng.chance(0.5)) return;
  s.nextPioneerDay = day + 2;
  const spot = pickFoundingSpot(g, s);
  if (!spot) return;
  const pool = g.rOf(s).filter((r) => canLeave(g, s, r)).sort((a, b) => (a.job === 'watchman' ? 1 : 0) - (b.job === 'watchman' ? 1 : 0) || a.age - b.age);
  // 一人ずつ足す（同じ欠かせない役目の二人が、そろって出ていかないように）。
  const group: Resident[] = [];
  for (const r of pool) if (group.length < (pop >= 12 ? 3 : 2) && canLeave(g, s, r, group)) group.push(r);
  const n = group.length;
  if (n < 2) return;
  for (const r of group) {
    g.note(r, `開拓者として${s.name}を発った。`);
    startTrip(g, r, 'pioneer', undefined, spot.x, spot.y, { siteId: spot.siteId });
  }
  g.nextFoundDay = day + 2 * living;
  const where = spot.siteId != null ? `浄化された${g.world.sites[spot.siteId].name}へ` : '新しい土地へ';
  g.report(s, `${group.map((r) => r.name).join('と')}が、開拓者として${s.name}を発った。${where}向かう。`, 'info', true);
  const spouses: Resident[] = [];
  for (const r of group) if (r.spouseId != null) {
    const sp = g.resident(r.spouseId);
    if (sp && sp.alive && !sp.trip && sp.sid === s.id && sp.age >= 15 && !group.includes(sp) && canLeave(g, s, sp, [...group, ...spouses])) {
      spouses.push(sp);
      g.note(sp, `連れ合いの${r.name}と共に、開拓者として${s.name}を発った。`);
      startTrip(g, sp, 'pioneer', undefined, spot.x, spot.y, { siteId: spot.siteId });
    }
  }
  // 連れ合いの分も、旅の食料を持たせる。
  s.stock.food -= (n + spouses.length) * 4;
}

/** 人の多い集落から少ない集落へ、住民が歩いて移り住む。 */
function maybeMigrate(g: Game, s: Settlement): void {
  const day = g.clock.day;
  if (day < s.nextMigrantDay) return;
  const pop = g.rOf(s).length;
  if (pop < 8) return;
  const crowded = pop > Village.housingCapacity(g, s) || pop >= 14;
  const target = g.settlements
    .filter((o) => !o.fallen && !o.holy && o !== s && dist(o.x, o.y, s.x, s.y) < 2600 && canReach(g, s.x, s.y, o))
    .filter((o) => g.rOf(o).length <= pop - 4 && (Village.housingCapacity(g, o) > g.rOf(o).length || g.rOf(o).length < 6))
    .sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0]
    // 移り住む先のない混んだ集落からは、近くの聖都へ移り住む（聖都は迎えるだけ。§56）。
    ?? (crowded ? g.settlements.find((o) => o.holy && dist(o.x, o.y, s.x, s.y) < 2600 && Holy.hasRoom(g, o) && canReach(g, s.x, s.y, o)) : undefined);
  if (!target) return;
  if (!crowded && !g.rng.chance(0.25)) return;
  // 人狼と疑われて行き先を追い出された人は、そこへは移らない（門の外で追い返される）。
  const r = g.rOf(s).filter((o) => canLeave(g, s, o) && o.spouseId == null && o.age >= 16 && !o.banishedFrom?.includes(target.id)).sort(() => g.rng.next() - 0.5)[0];
  if (!r) return;
  s.nextMigrantDay = day + 3;
  g.note(r, `人の多い${s.name}を離れ、${target.name}へ移り住むことにした。`);
  startTrip(g, r, 'migrant', target, target.x, target.y);
  g.report(s, `${r.name}が${s.name}を離れ、${target.name}へ移り住むために旅立った。`, 'info', true);
}
