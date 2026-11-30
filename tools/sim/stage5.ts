// 第5段階（弔いと記憶。設計書 §19）の仕組みを、画面なしで通しで確かめる。
// 使い方：npm run check:stage5 -- [種]（STAGE5_PART=main・gen4・gen5 で一部だけ。省略時はすべて）
//   死ぬ → 弔う（埋葬・火葬）／弔わない → 起き上がる → 討つ → 骨、騎士が担いで運ぶ、感染 → 治療・死・起き上がる、
//   再び穢れる・穢れの広がり・焦げ跡、陥落した跡と最後の記録・逃げ延びた流れ者、行方知れずの騎士の結末、変わり種、
//   天候と川、人物の記録の書き出しと読み込み・世界の終わりの引き継ぎ、住民の言葉、保存と読み込み（第4段階の保存も）。
// 騎士の操作は瞬間移動で代わりに行う。遊びやすさではなく、仕組みが繋がっているかを見る道具。
import { Game, type SaveData } from '../../src/game/game';
import { World } from '../../src/world/world';
import * as Funeral from '../../src/game/funeral';
import * as Miasma from '../../src/game/miasma';
import * as Npc from '../../src/game/npc';
import { raidSites } from '../../src/game/undead';
import * as Records from '../../src/game/records';
import * as Residents from '../../src/game/residents';
import * as Ex from '../../src/game/expedition';
import * as Places from '../../src/game/settlement';
import { resolveRaid } from '../../src/game/life';
import { damageUndead, variantFor, applyVariant, USTATS } from '../../src/game/undead';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { dayLen, seasonOf } from '../../src/game/time';
import { B_SWAMP, B_ASH, B_FOREST, B_HIGH } from '../../src/world/terrain';
import { G_WATER, G_FORD, N_BLOCK } from '../../src/world/world';
import { GRAVE_SLOTS } from '../../src/game/buildings';
import { GRID_W, GRID_H } from '../../src/game/constants';
import type { Resident, Settlement, Site } from '../../src/game/types';

// 書き出し・引き継ぎを確かめるため、localStorage を覚える物にする。
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
} as unknown as Storage;

const seed = Number(process.argv[2] ?? 12345);
const STEP = 1 / 20;
let fails = 0;
const t0 = Date.now();
/** どの部分を走らせるか（check:all が同時に走らせるために分ける）。main：第1〜13・15・16節、gen4・gen5：第14節。 */
const PART = process.env.STAGE5_PART ?? 'all';
if (!['all', 'main', 'gen4', 'gen5'].includes(PART)) throw new Error(`STAGE5_PART は all・main・gen4・gen5 のどれか：${PART}`);

function check(name: string, ok: boolean, info = ''): void {
  console.log(`${ok ? '○' : '×'} ${name}${info ? `　${info}` : ''}`);
  if (!ok) fails++;
}

let g = new Game(seed);
g.knight.hp = g.knight.maxHp;

/** 毎 tick に行う確かめ用の手当て（蓄えを空に保つなど）。 */
let everyStep: (() => void) | null = null;
function run(sec: number, until?: () => boolean): boolean {
  for (let t = 0; t < sec; t += STEP) {
    g.knight.hp = g.knight.maxHp;
    everyStep?.();
    g.update(STEP, null);
    if (until?.()) return true;
  }
  return !!until?.();
}
function teleport(x: number, y: number): void {
  g.knight.x = x;
  g.knight.y = y;
  g.update(STEP, null);
  g.detailT = 0;
  g.update(STEP, null);
}
function toDay(): void {
  while (g.night) run(5);
  if (g.clock.t < 20) run(20 - g.clock.t);
}
function toDusk(): void {
  const d = g.clock.day;
  run(1200, () => g.night && g.clock.day === d || g.clock.day > d);
}
function toDawn(): void {
  const d = g.clock.day;
  run(1200, () => g.clock.day > d);
}
function raidSitesOf(s: Settlement): Site[] {
  return raidSites(g, s);
}
function adultOf(s: Settlement, notJob?: string): Resident | undefined {
  return g.rOf(s).find((r) => r.age >= 15 && r.job !== notJob && r.job !== 'priest');
}

if (PART === 'main' || PART === 'all') {
  console.log(`種 ${seed}　世界の作り方 ${g.world.genVersion}　集落 ${g.settlements.map((s) => s.name).join('・')}`);
  const home = g.home;
  /** 確かめのために、集落に大人を足す（はじめの四人だけでは足りない）。 */
  function addAdults(sx: Settlement, n: number): void {
    const jobs = ['farmer', 'gatherer', 'carpenter', 'hunter', 'watchman', 'farmer', 'gatherer', 'farmer'] as const;
    for (let i = 0; i < n; i++) g.makeResident(sx.id, i % 2 ? 'm' : 'f', 20 + i * 3, jobs[i % jobs.length], 'founder', sx.x + (i % 4) * 12 - 20, sx.y + 50);
    g.addBuilding(sx, 'house', sx.x + 90, sx.y - 90, 0, true);
    g.addBuilding(sx, 'house', sx.x - 90, sx.y - 90, 0, true);
    Residents.assignHomes(g, sx);
  }
  addAdults(home, 8);
  teleport(home.x, home.y + 40);
  toDay();

  // ---- 1. 墓地 ----
  console.log('--- 墓地と亡骸 ---');
  check('どの集落も墓地（6 区画）を持っている', g.settlements.every((s) => Funeral.graveplots(g, s).length >= 1) && GRAVE_SLOTS === 6, g.settlements.map((s) => `${s.name}${Funeral.freeSlots(g, s)}`).join(' '));

  // ---- 2. 死ぬ → 亡骸 → 司祭が埋葬する ----
  home.stock.wood = 40;
  const v1 = adultOf(home)!;
  Residents.die(g, v1, '屍者に襲われた');
  const c1 = g.corpses.find((c) => c.rid === v1.id);
  check('死んだ住民は、死んだ場所に亡骸として残る', !!c1 && Math.hypot(c1.x - v1.x, c1.y - v1.y) < 30, c1 ? `起き上がる日 ${c1.riseDay}（死んだ日 ${v1.deathDay}）` : '');
  check('起き上がるのは「死んだ後の最初の夜明けを越えた次の夕暮れ」', !!c1 && c1.riseDay === g.clock.day + 1);
  const buried = run(240, () => v1.rest === 'buried');
  check('司祭が亡骸を墓地に運び、埋葬する', buried && Funeral.graveplots(g, home).some((b) => b.graves?.includes(v1.id)), `行く末：${Funeral.restText(g, v1)}`);
  check('墓碑が読める（名前・仕事・日・死に方）', Funeral.epitaph(g, v1.id).includes(v1.name) && Funeral.epitaph(g, v1.id).includes(`${v1.deathDay}日目`), Funeral.epitaph(g, v1.id));

  // ---- 3. 感染で死んだ人は火葬 ----
  const v2 = adultOf(home)!;
  const wood0 = home.stock.wood;
  v2.infectedDay = g.clock.day;
  Residents.die(g, v2, '感染に蝕まれた', true);
  g.corpses.find((c) => c.rid === v2.id)!.riseDay = g.clock.day + 1;
  const burned = run(260, () => v2.rest === 'burned');
  check('感染で死んだ人は、木材 10 で火葬する', burned && home.stock.wood <= wood0 - 10 + 1, `木材 ${wood0}→${Math.floor(home.stock.wood)}`);
  check('灰の碑に名が刻まれ、焼き場に焦げ跡が残る', !!Funeral.ashStele(g, home)?.names?.includes(v2.id) && g.world.scorches.length > 0);

  // ---- 4. 弔えないと起き上がる → 討つ → 骨 ----
  console.log('--- 弔われない死者 ---');
  const plots = Funeral.graveplots(g, home);
  const savedGraves = plots.map((b) => b.graves!.slice());
  for (const b of plots) while ((b.graves ??= []).length < GRAVE_SLOTS) b.graves.push(-99);
  home.stock.wood = 0;
  const stone0 = home.stock.stone;
  home.stock.stone = 0; // 大工が墓地を広げないように
  everyStep = () => { home.stock.wood = 0; home.stock.stone = 0; };
  const v3 = adultOf(home)!;
  Residents.die(g, v3, '屍者に襲われた');
  check('墓地が埋まり木材もなければ、弔えずに残る', Funeral.riteKind(g, home, g.corpses.find((c) => c.rid === v3.id)!, true) === null);
  toDusk();
  check('翌日の夕暮れまでは起き上がらない', g.corpses.some((c) => c.rid === v3.id));
  toDawn();
  toDusk();
  const risen = g.undead.find((u) => u.rid === v3.id);
  check('弔われなかった亡骸は、その人の姿と名前のまま起き上がる', !!risen && v3.rest === 'risen', risen ? Funeral.risenName(g, risen.rid)! : '');
  if (risen) damageUndead(g, risen, 999, 0, 0);
  check('起き上がった者を討つと骨が残り、墓碑に「討たれた」と刻まれる', v3.rest === 'slain' && g.remains.some((r) => r.rid === v3.id), Funeral.restText(g, v3));
  everyStep = null;
  plots.forEach((b, i) => { b.graves = savedGraves[i]; });
  home.stock.wood = 40;
  home.stock.stone = stone0;
  toDawn();
  toDay();

  // ---- 5. 騎士が担いで運ぶ ----
  const v4 = g.rOf(home).find((r) => r.age >= 15 && r.job !== 'priest')!;
  Residents.die(g, v4, '旅の夜に屍者に襲われた');
  const c4 = g.corpses.find((c) => c.rid === v4.id)!;
  c4.x = home.x + 600; c4.y = home.y; c4.sid = -1;
  teleport(c4.x, c4.y);
  check('何も運んでいない時に亡骸を担げる', Funeral.shoulder(g, c4) === null && g.knight.corpse === c4.id);
  check('担いでいる間はほかの物を拾えない', Ex.startHerb(g, 0) !== null);
  const gp = Funeral.graveplots(g, home)[0];
  teleport(gp.x, gp.y + gp.d / 2 + 14);
  check('担いだ亡骸は騎士と一緒に動く', Math.hypot(c4.x - g.knight.x, c4.y - g.knight.y) < 2);
  Funeral.lowerCorpse(g, home);
  check('集落の墓地で下ろすと、その集落の死者として弔いの場に置かれる', c4.sid === home.id && !!c4.staged && g.knight.corpse == null);
  run(400, () => v4.rest != null);
  check('騎士が運んだ亡骸を司祭が弔い、住民の言葉に残る', (v4.rest === 'buried' || v4.rest === 'burned') && g.deeds.some((d) => d.kind === 'buried' && d.rid === v4.id) && Records.memoryLines(g, home).some((l) => l.includes(v4.name) && l.includes('騎士様')), `${Funeral.restText(g, v4)}　${Records.memoryLines(g, home).find((l) => l.includes(v4.name) && l.includes('騎士様')) ?? ''}`);

  // ---- 6. 感染と治療 ----
  console.log('--- 感染 ---');
  const zombieHits = (() => { let n = 0; for (let i = 0; i < 400; i++) { const r = g.rng.chance(Funeral.INFECT_CHANCE); if (r) n++; } return n / 400; })();
  check('屍者に傷を負わされると約 4 割で感染する', Math.abs(zombieHits - 0.4) < 0.08, `${Math.round(zombieHits * 100)}%`);
  const sick = adultOf(home)!;
  const herb0 = home.stock.herb = 0;
  Funeral.infect(g, sick);
  check('感染すると手帳に残り日数が出る', Funeral.infectionLeft(g, sick) === 3, `あと${Funeral.infectionLeft(g, sick)}日`);
  const r1 = Funeral.treatInfection(g, home, sick, null);
  check('薬草がなければ、治療しても一日延びるだけ（一度の感染につき一度）', r1 === 'delayed' && Funeral.infectionLeft(g, sick) === 4 && Funeral.treatInfection(g, home, sick, null) === 'none');
  home.stock.herb = 2;
  check('薬草があれば司祭が治す（薬草 -1）', Funeral.treatInfection(g, home, sick, null) === 'cured' && sick.infectedDay == null && home.stock.herb === 1);
  void herb0;
  const doomed = adultOf(home)!;
  home.stock.herb = 0;
  Funeral.infect(g, doomed);
  doomed.treatedDay = g.clock.day; // 祈りで延ばす一度は使い切った
  for (const p of g.rOf(home).filter((r) => r.job === 'priest')) p.job = 'farmer'; // 司祭に治させない
  const raidMul0 = g.world.mods.raidMul;
  (g.world.mods as { raidMul: number }).raidMul = 0; // 夜襲で先に死なないように
  const day0 = g.clock.day;
  toDusk(); toDawn(); toDusk(); toDawn(); toDusk();
  (g.world.mods as { raidMul: number }).raidMul = raidMul0;
  check('三日目の夕暮れに死に、その夜のうちに起き上がる', !doomed.alive && g.clock.day === day0 + 2 && doomed.rest === 'risen' && g.undead.some((u) => u.rid === doomed.id), `${doomed.deathDay}日目・${doomed.deathCause}`);
  const priestBack = g.rOf(home).find((r) => r.age >= 15);
  if (priestBack) priestBack.job = 'priest';
  toDawn();
  toDay();

  // ---- 7. 司祭がいない集落では大人が火葬だけ ----
  const other = g.settlements.find((s) => s.id !== home.id && !s.fallen)!;
  teleport(other.x, other.y + 40);
  toDay();
  other.stock.wood = 30;
  for (const p of g.rOf(other).filter((r) => r.job === 'priest')) p.job = 'gatherer';
  const priestAway = () => { for (const p of g.rOf(other).filter((r) => r.job === 'priest')) p.job = 'gatherer'; };
  const v5 = adultOf(other)!;
  Residents.die(g, v5, '屍者に襲われた');
  const burnedNoPriest = run(300, () => { priestAway(); return v5.rest != null; });
  check('司祭のいない集落では、大人が火葬だけをする', burnedNoPriest && v5.rest === 'burned', Funeral.restText(g, v5));
  Residents.assignJobs(g, other);
  teleport(home.x, home.y + 40);

  // ---- 8. 穢れの数（§20） ----
  console.log('--- 穢れと浄化（§20） ---');
  const M = Miasma;
  const byKind = (k: string) => g.world.sites.filter((o) => o.kind === k && !o.purified).map((o) => M.miasma(g, o));
  const init = (k: string) => g.world.sites.filter((o) => o.kind === k && !o.purified).map((o) => M.initialMiasma(g, o));
  check('最初の濃さは歴史から（出どころ 100・特別な場所 70・騎士の墓 60・墓所 50・町の跡 60〜80。古戦場の中は 80）', init('origin').every((v) => v === 100) && init('special').every((v) => v >= 70) && init('knightgrave').every((v) => v >= 60) && init('graveyard').every((v) => v >= 50) && init('ruin').every((v) => v >= 60 && v <= 80) && g.world.sites.every((o) => o.purified || M.miasma(g, o) >= M.initialMiasma(g, o)), `町の跡 ${init('ruin').join(',')}（いま ${byKind('ruin').join(',')}）`);
  check('はじめはどの場所にも祭壇がある（50 以上）', g.world.sites.every((o) => o.purified || M.altarUp(g, o)));
  const boneCount = g.remains.filter((r) => r.rid === -1).length;
  check('落ちた町の跡・墓所・古戦場に、名もない骨がある', boneCount >= 30 && g.world.sites.filter((o) => o.kind === 'ruin').every((o) => M.bonesOf(g, o).length >= 4), `${boneCount} の骨`);
  const site = g.world.sites.filter((o) => o.kind === 'ruin' && M.altarUp(g, o) && !g.settlements.some((q) => !q.fallen && Math.hypot(q.x - o.x, q.y - o.y) < 400)).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
  const m0 = M.miasma(g, site);
  M.onDawn(g);
  check('祭壇は夜ごとに穢れを育てる（+1）', M.miasma(g, site) === Math.min(100, m0 + 1));
  teleport(site.altarX, site.altarY + 40);
  g.siteState[site.id].lordDownDay = g.clock.day;
  g.undead = [];
  Ex.purify(g, site);
  check('祭壇を砕くと −40（境目より下へ）、穢れが残れば「鎮まりかけ」', M.calming(g, site) && M.miasma(g, site) <= 49 && M.miasma(g, site) >= M.CLEAN_BELOW, `穢れ ${M.miasma(g, site)}`);
  check('鎮まりかけの場所からは、死者が湧かない', !raidSitesOf(home).includes(site) && !g.undead.some((u) => u.leash === site.id && u.deadT <= 0 && u.burnT <= 0));
  const farm = g.addBuilding(home, 'farm', site.x + 30, site.y + 20, 0, true);
  const mb = M.miasma(g, site);
  M.onRise(g, site.x + 50, site.y);
  check('弔われずに起き上がった死者で、近くの場所の穢れが 8 増える', M.miasma(g, site) === Math.min(100, mb + 8) || !M.calming(g, site), `穢れ ${mb}→${M.miasma(g, site)}`);
  while (M.calming(g, site)) M.onRise(g, site.x + 50, site.y);
  check('祭壇のない場所が 50 に達すると、祭壇と主がまた戻る', M.altarUp(g, site) && (g.siteState[site.id].defiled ?? 0) === 1 && g.siteState[site.id].lordDownDay === 0);
  check('祭壇が戻ると、跡地の畑は荒れる', farm.broken && farm.growth === 0);
  g.removeBuilding(farm);
  const far0 = M.miasma(g, site);
  M.onRise(g, site.x + 1400, site.y);
  check('遠く（1200 より先）の死者では増えない', M.miasma(g, site) === far0);
  // 砕き直して、骨と清めで仕上げる。
  g.siteState[site.id].lordDownDay = g.clock.day;
  Ex.purify(g, site);
  const mc = M.miasma(g, site);
  const bones = M.bonesOf(g, site);
  if (bones[0]) M.buryBoneHere(g, bones[0], null);
  check('骨を一つ弔うと −5', M.miasma(g, site) === Math.max(0, mc - 5) || site.purified);
  let guard = 0;
  while (M.calming(g, site) && guard++ < 20) M.cleanse(g, site, null);
  check(`${M.CLEAN_BELOW} を切ると「浄化された」になり、資材が拾える`, site.purified && !M.calming(g, site) && g.siteState[site.id].wood > 0, `穢れ ${M.miasma(g, site)}`);
  const nearSite = g.world.sites.find((o) => !M.altarUp(g, o) && g.settlements.some((q) => !q.fallen && Math.hypot(q.x - o.x, q.y - o.y) < M.NEAR_R && Math.hypot(q.x - o.x, q.y - o.y) > 400));
  if (nearSite) {
    g.siteState[nearSite.id].miasma = 10;
    M.onDawn(g);
    check('近くに生きている集落があれば、祭壇のない場所の穢れは一日 1 引く', M.miasma(g, nearSite) === 9);
  }
  // 司祭が出向く（一人ずつ動かしている集落で）。
  const ruin2 = g.world.sites.filter((o) => o !== site && M.altarUp(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
  if (ruin2) {
    g.siteState[ruin2.id].lordDownDay = g.clock.day;
    Ex.purify(g, ruin2);
    g.siteState[ruin2.id].miasma = 45;
    for (let i = 0; i < 3; i++) g.remains.push({ id: g.id(), rid: -1, x: ruin2.x + i * 10, y: ruin2.y + 10, site: ruin2.id });
  }
  if (site.purified) { g.siteState[site.id].miasma = 0; }
  teleport(home.x, home.y + 40);
  toDawn(); toDay();
  const target = M.cleanseTarget(g, home);
  const bonesBefore = target ? M.bonesOf(g, target).length : 0;
  const mt0 = target ? M.miasma(g, target) : 0;
  const went = run(300, () => g.deeds.some((d) => d.kind === 'cleanse' && d.day === g.clock.day));
  check('集落の司祭が、近くの祭壇のない場所へ出向いて骨を弔い清める', !!target && went && M.miasma(g, target) < mt0 && M.bonesOf(g, target).length <= bonesBefore, target ? `${target.name}：穢れ ${mt0}→${M.miasma(g, target)}・骨 ${bonesBefore}→${M.bonesOf(g, target).length}` : '（出向く先なし）');
  check('司祭は祭壇のある場所には出向かない', !g.deeds.some((d) => (d.kind === 'cleanse' || d.kind === 'bones') && d.site != null && M.altarUp(g, g.world.sites[d.site])));
  // 遠くの集落の司祭・NPC の騎士。
  const other2 = g.settlements.find((o) => !o.fallen && o.knightId != null && o.id !== g.boundSid);
  if (other2) {
    const npc = g.npc(other2.knightId)!;
    npc.assaultDay = -99; npc.hp = npc.maxHp; npc.dead = false;
    const weak = g.world.sites.filter((o) => M.altarUp(g, o) && Math.hypot(o.x - other2.x, o.y - other2.y) < M.REACH_R).sort((a, b) => M.lordPower(g, a) - M.lordPower(g, b))[0];
    if (weak) {
      npc.gear = { sword: 2, armor: 2, shield: 1 };
      teleport(150, 150);
      let tries = 0, broke = false;
      while (!broke && tries++ < 30) {
        npc.assaultDay = -99; npc.hp = npc.maxHp; npc.dead = false;
        Npc.abstractAssault(g);
        broke = !M.altarUp(g, weak) || g.deeds.some((d) => d.kind === 'altar' && d.by === npc.name);
      }
      const d = g.deeds.find((o) => o.kind === 'altar' && o.by === npc.name);
      check('NPC の騎士も、近くの弱い祭壇に挑んで砕く（負けることもある）', !!d, d ? `騎士${npc.name}が${g.world.sites[d.site!].name}を砕いた（${tries} 回目）` : '');
      check('NPC の騎士は、自分より強い主には挑まない', M.assaultTarget(g, other2, 0.5) == null);
    }
  }
  // 報いは祭壇の跡に残る。
  const sp0 = g.world.sites.find((o) => o.kind === 'knightgrave')!;
  teleport(150, 150);
  g.siteState[sp0.id].miasma = 20;
  g.siteState[sp0.id].calming = true;
  M.add(g, sp0, -1);
  check('プレイヤーのいない所で浄化されると、報いは祭壇の跡に残る', sp0.purified && !!g.siteState[sp0.id].rewardLeft && !g.knight.relics.includes('knightsword'));
  const claimed = M.claimReward(g, sp0);
  check('祭壇の跡を訪ねれば受け取れる（一度だけ）', !!claimed && g.knight.relics.includes('knightsword') && M.claimReward(g, sp0) == null);
  teleport(home.x, home.y + 40);

  // ---- 9. 穢れの広がりと焦げ跡 ----
  console.log('--- 世界の目に見える変化 ---');
  const dirtySite = g.world.sites.find((o) => M.altarUp(g, o))!;
  Funeral.updateBlight(g);
  check('黒い広がりの半径は「場所の半径＋200×穢れ÷100」', Math.abs((g.siteState[dirtySite.id].blight ?? 0) - (dirtySite.r + 200 * M.miasma(g, dirtySite) / 100)) <= 1, `半径 ${g.siteState[dirtySite.id].blight}`);
  const edgeX = dirtySite.x + dirtySite.r + 200 * M.miasma(g, dirtySite) / 100 * 0.5;
  check('穢れた地面の上と分かる（畑は実らない）', g.world.blightAt(edgeX, dirtySite.y) && !g.world.blightAt(dirtySite.x + dirtySite.r + 260, dirtySite.y));
  const sc0 = g.world.scorches.length;
  Funeral.scorch(g, home.x + 300, home.y + 300, 20);
  check('焦げ跡が残る', g.world.scorches.length === sc0 + 1);
  for (let i = 0; i < 9; i++) { g.weather = 'rain'; g.clock.day = 3; Funeral.onDawn(g); }
  check('日がたつと草が戻る（雨の日は早い）', !g.world.scorches.some((s) => s.x === home.x + 300));

  // ---- 10. 天候と川 ----
  console.log('--- 天候と川 ---');
  let fogs = 0;
  for (let i = 0; i < 200; i++) { g.clock.day = 1 + (i % 8); g.rollWeather(); if (g.weather === 'fog') fogs++; }
  check('霧の日がある', fogs > 4, `200 日のうち ${fogs} 日`);
  g.weather = 'clear'; g.night; nextLightFrame();
  const lit0 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
  g.weather = 'rain'; nextLightFrame();
  const lit1 = lightSources(g).filter((l) => l.fire).map((l) => l.r);
  check('雨の日は篝火・松明の照らす範囲が 0.75 倍', lit0.length > 0 && Math.abs(lit1[0] / lit0[0] - 0.75) < 0.01);
  g.weather = 'snow'; g.applyWeather();
  check('雪の日は歩みが 0.85 倍', Math.abs(g.world.walkMul(home.x, home.y) - 0.85) < 0.01);
  const inner = (k: number) => { const gx = k % GRID_W, gy = Math.floor(k / GRID_W); return gx > 4 && gy > 4 && gx < GRID_W - 5 && gy < GRID_H - 5; };
  const waterCell = g.world.ground.findIndex((v, k) => v === G_WATER && inner(k));
  const fordCell = g.world.ground.findIndex((v, k) => v === G_FORD && inner(k));
  g.clock.day = 7; g.weather = 'cloudy'; g.applyWeather();
  check('冬は川が凍り、どこでも歩いて渡れる', g.world.riverMode === 'frozen' && g.world.baseNav[waterCell] !== N_BLOCK);
  g.clock.day = 1; g.weather = 'cloudy'; g.applyWeather();
  check('春（と嵐の日）は浅瀬が渡れない', g.world.riverMode === 'flood' && (fordCell < 0 || g.world.baseNav[fordCell] === N_BLOCK), fordCell < 0 ? '（浅瀬なし）' : '');
  g.clock.day = 3; g.weather = 'clear'; g.applyWeather();
  check('ふだんは浅瀬が渡れ、川は渡れない', g.world.riverMode === 'normal' && g.world.baseNav[waterCell] === N_BLOCK && (fordCell < 0 || g.world.baseNav[fordCell] !== N_BLOCK));
  g = new Game(seed);

  // ---- 11. 変わり種 ----
  console.log('--- アンデッドの変わり種 ---');
  const vcount = (b: number, winter = false) => {
    g.clock.day = winter ? 7 : 3;
    const m = new Map<string, number>();
    for (let i = 0; i < 300; i++) { const v = variantFor(g, b, 0, 0) ?? 'なし'; m.set(v, (m.get(v) ?? 0) + 1); }
    return m;
  };
  check('沼は溺れ屍', (vcount(B_SWAMP).get('drowned') ?? 0) > 60);
  check('灰の荒野は灰被り', (vcount(B_ASH).get('ashen') ?? 0) > 60);
  check('深い森は枝絡み', (vcount(B_FOREST).get('thorn') ?? 0) > 50);
  check('高地と冬は凍え屍', (vcount(B_HIGH).get('frost') ?? 0) > 50 && (vcount(B_HIGH, true).get('frost') ?? 0) > (vcount(B_HIGH).get('frost') ?? 0));
  g.clock.day = 1;
  const fz = g.spawnUndead('zombie', home.x + 500, home.y, -1);
  applyVariant(g, fz, 'frost');
  check('凍え屍は硬くて遅い', fz.maxHp > USTATS.zombie.hp * 1.3 && (fz.spd ?? 1) < 1);
  g.undead = [];

  // ---- 12. 陥落した跡・最後の記録・逃げ延びた流れ者 ----
  console.log('--- 陥落した集落の跡 ---');
  teleport(home.x, home.y + 40);
  const camp = g.settlements.find((s) => s.id !== g.boundSid && !s.fallen && g.rOf(s).length <= 4) ?? g.settlements.find((s) => s.id !== g.boundSid && !s.fallen)!;
  const pop0 = g.rOf(camp).length;
  const wanderers0 = g.residents.filter((r) => r.alive && r.trip?.kind === 'wanderer').length;
  let tries = 0;
  while (!camp.fallen && tries++ < 20) resolveRaid(g, camp, 400, 'large');
  const fled = g.residents.filter((r) => r.alive && r.record.some((n) => n.text.includes(`${camp.name}が落ちる最後の夜に逃げ延びた`)));
  check('住民が全員死んだ集落は陥落し、最後の記録が残る', camp.fallen && !!camp.fallRecord && camp.fallRecord.deaths + fled.length >= pop0 - 1, camp.fallRecord ? `死んだ者 ${camp.fallRecord.deaths}・最後は${camp.fallRecord.last}・逃げ延びた ${fled.length}` : '');
  check('逃げ延びた人は本物の流れ者になる（名前と記録はそのまま）', fled.every((r) => r.trip?.kind === 'wanderer' && r.record.length > 2) && g.residents.filter((r) => r.alive && r.trip?.kind === 'wanderer').length >= wanderers0 + fled.length, fled.map((r) => r.name).join('・') || '（逃げ延びた者なし）');
  check('跡は元の名前の廃村になり、亡骸が残る', g.world.sites.some((s) => s.name === `${camp.name}の跡`) && g.corpses.some((c) => c.sid === camp.id));
  const fellLine = Records.memoryLines(g, home).find((l) => l.includes(camp.name));
  check('ほかの集落の住民が、落ちた集落の名を口にする', !!fellLine, fellLine ?? '');
  toDusk(); toDawn(); toDusk();
  check('落ちた集落の亡骸は弔われずに起き上がる（遠くでは骨が残る）', !g.corpses.some((c) => c.sid === camp.id) && g.residents.filter((r) => r.restSid === camp.id && (r.rest === 'risen' || r.rest === 'slain')).length > 0);
  let story: string | null = null;
  for (let i = 0; i < 20 && !story; i++) story = Records.eventStory(g);
  check('流れ者の身の上を、遊んでいる間に起きたことから作る', !!story && (story.includes(camp.name) || g.residents.some((r) => story!.includes(r.name))), story ?? '');

  // ---- 13. 人物の記録 ----
  console.log('--- 人物の記録 ---');
  const who = g.rOf(g.home).find((r) => r.age >= 15)!;
  g.note(who, `${camp.name}が落ちたと聞き、泣いた。`);
  const rec = Records.makeRecord(g, who);
  const text = Records.serialize(rec);
  check('人物の記録を書き出せる（数 KB に収まる）', text.length < 4096 && typeof Records.validate(JSON.parse(text)) !== 'string', `${text.length} 字`);
  const bad = JSON.parse(text);
  bad.age = 99;
  check('書き換えた記録は読み込めない', typeof Records.validate(bad) === 'string', String(Records.validate(bad)));
  const g2 = new Game(seed + 1);
  const msg = Records.importText(g2, text);
  check('別の世界で読み込むと、流れ者として来る', g2.incoming.length === 1, msg);
  check('同じ人を二度は迎えない', Records.importText(g2, text).includes('もう'));
  g2.clock.day = 2;
  Records.onDawn(g2, (r) => { (globalThis as unknown as { __sp: unknown }).__sp = r; });
  const legacyGame = new Game(seed + 2);
  store.clear();
  Records.bequeath(g, who);
  const g3 = new Game(seed + 3);
  check('世界の終わりに選んだ人は、次の世界へ引き継がれる', g3.incoming.length === 1 && g3.incoming[0].name === who.name);
  g3.clock.day = 2;
  g3.update(STEP, null);
  const arrived = (() => { (g3 as unknown as { onDawnTest?: () => void }); Records.onDawn(g3, (r) => { (g3 as unknown as { __r: unknown }).__r = r; }); return true; })();
  void arrived; void legacyGame;
  const g4 = new Game(seed + 4);
  const lg = g.residents.find((r) => !r.alive && r.age >= 15)!;
  Records.bequeath(g, lg);
  const g5 = new Game(seed + 5);
  check('生き残りがいなければ、亡くなった人が言い伝えとして古い記録に残る', g5.extraLore.some((r) => r.id === 'legend' && r.text.includes(lg.name)) && g5.loreSeen.includes('legend'));
  void g4;
  check('世界の終わりに選べるのは、生きていて名前を知っている人', Records.endCandidates(g).every((r) => r.alive));
}

// ---- 14. 行方知れずの騎士の結末 ----
// 世界を 40 個ずつ作るので重い。第4段階の作り方（gen4）と第5段階の作り方（gen5）は別々にも走らせられる。
if (PART === 'gen4' || PART === 'all') {
  console.log('--- 行方知れずの騎士（第4段階の作り方の 40 世界） ---');
  let gen4 = 0;
  for (let sd = 1; sd <= 40; sd++) if (new World(sd, 4).history.knights.some((k) => k.fate === 'missing')) gen4++;
  check('行方知れずの騎士は、第4段階の作り方で約 3 割', gen4 >= 6 && gen4 <= 18, `40 世界のうち ${gen4}`);
}
if (PART === 'gen5' || PART === 'all') {
  console.log('--- 行方知れずの騎士（第5段階の作り方の 40 世界） ---');
  let gen5 = 0, risenSeed = -1, originSeed = -1;
  // 騎士の人数も、同じ 40 世界から数える（世界の生成は重いので作り直さない）。
  const counts = [0, 0, 0, 0, 0];
  for (let sd = 1; sd <= 40; sd++) {
    const w = new World(sd, 5);
    counts[w.history.knights.length]++;
    const mk = w.history.knights.find((k) => k.fate === 'missing');
    if (mk) gen5++;
    if (mk?.end === 'risen' && risenSeed < 0) risenSeed = sd;
    if (mk?.end === 'origin' && originSeed < 0) originSeed = sd;
  }
  check('行方知れずの騎士は、第5段階の作り方で約 7 割', gen5 >= 22 && gen5 <= 34, `40 世界のうち ${gen5}`);
  check('騎士の人数の出やすさは §18 のまま（2 人 3・3 人 5・4 人 2）', counts[2] >= 6 && counts[2] <= 18 && counts[3] >= 13 && counts[3] <= 27 && counts[4] >= 3 && counts[4] <= 14, `2 人 ${counts[2]}・3 人 ${counts[3]}・4 人 ${counts[4]}`);
  check('結末は二通り（道半ばで起き上がった・出どころで息絶えた）', risenSeed > 0 && originSeed > 0, `起き上がった：種${risenSeed}　出どころ：種${originSeed}`);
  if (risenSeed > 0) {
    g = new Game(risenSeed);
    const cp = g.world.camp!;
    check('最期の野営地が地図にあり、日誌が読める', !!cp && g.world.props.some((p) => p.kind === 'camp') && g.world.lore.some((r) => r.id === 'missing:camp'));
    run(dayLen(1) - g.clock.t + 2);
    teleport(cp.x, cp.y + 60);
    run(1);
    const dk = g.undead.find((u) => u.kind === 'deadknight');
    check('夜、野営地に近づくと屍騎士が起き上がる', !!dk);
    if (dk) damageUndead(g, dk, 9999, 0, 0);
    const kc = g.corpses.find((c) => c.knight);
    check('屍騎士を討つと、騎士の亡骸が残る', !!kc);
    if (kc) {
      toDawn(); toDay();
      teleport(kc.x, kc.y);
      Funeral.shoulder(g, kc);
      const h = g.home;
      const gp2 = Funeral.graveplots(g, h)[0];
      teleport(gp2.x, gp2.y + gp2.d / 2 + 14);
      Funeral.lowerCorpse(g, h);
      run(240, () => g.missingRest);
      check('亡骸を弔うと結末の記録と、その騎士の盾が手に入る', g.missingRest && g.loreSeen.includes('missing:end') && g.knight.relics.includes('lostshield'), g.extraLore.find((r) => r.id === 'missing:end')?.text.slice(0, 40) ?? '');
      check('弔った後、住民の言葉が変わる', Records.memoryLines(g, h).some((l) => l.includes('眠りにつかれた')));
    }
  }
  if (originSeed > 0) {
    g = new Game(originSeed);
    const o = g.world.sites[g.world.history.originSiteId];
    teleport(o.altarX, o.altarY + 40);
    g.siteState[o.id].lordDownDay = g.clock.day;
    g.undead = [];
    Ex.purify(g, o);
    check('出どころ（穢れ 100）は、砕いても鎮まりかけで、仕上げの弔いが要る', Miasma.calming(g, o) && Miasma.miasma(g, o) === 49);
    let n = 0;
    while (!o.purified && n++ < 20) Miasma.cleanse(g, o, null);
    check('出どころが鎮まると、祭壇の前に騎士の亡骸と日誌が見つかる', g.corpses.some((c) => c.knight && c.riseDay > 1e8) && g.loreSeen.includes('missing:journal'));
  }
}

if (PART === 'main' || PART === 'all') {
  // ---- 15. 報いは一度だけ ----
  g = new Game(seed);
  const sp = g.world.sites.find((s) => s.kind === 'knightgrave') as Site;
  teleport(sp.altarX, sp.altarY + 40);
  g.siteState[sp.id].lordDownDay = g.clock.day;
  Ex.purify(g, sp);
  const relics0 = g.knight.relics.length;
  Miasma.raiseAltar(g, sp);
  g.siteState[sp.id].lordDownDay = g.clock.day;
  Ex.purify(g, sp);
  while (!sp.purified) Miasma.cleanse(g, sp, null);
  check('再び穢れた場所を浄化し直しても、報いは二度もらえない', relics0 > 0 && g.knight.relics.length === relics0 && sp.purified);

  // ---- 16. 保存と読み込み ----
  console.log('--- 保存と読み込み ---');
  teleport(g.home.x, g.home.y + 40);
  toDay();
  const vs = adultOf(g.home)!;
  Residents.die(g, vs, '屍者に襲われた');
  const live = g.rOf(g.home).find((r) => r.age >= 15)!;
  Funeral.infect(g, live);
  g.siteState[sp.id].miasma = 33;
  const save = JSON.parse(JSON.stringify(g.save())) as SaveData;
  const back = new Game(save.seed, save);
  check('亡骸・感染・穢れ・骨・焦げ跡が保存される', back.corpses.some((c) => c.rid === vs.id) && back.resident(live.id)?.infectedDay === live.infectedDay && back.siteState[sp.id].miasma === 33 && back.remains.length === g.remains.length && back.world.genVersion === g.world.genVersion);
  // 第4段階の保存（版 3）から読み込む。
  const old = JSON.parse(JSON.stringify(save)) as SaveData & Record<string, unknown>;
  old.version = 3;
  for (const k of ['genVersion', 'corpses', 'remains', 'deeds', 'extraLore', 'missingRest', 'scorches', 'riverMode', 'incoming', 'fallSeen', 'bonesPlaced']) delete old[k];
  for (const st of old.siteState) { delete st.miasma; delete st.calming; }
  for (const b of old.buildings) if (b.type === 'graveplot' || b.type === 'ashstele') b.type = 'well';
  old.buildings = old.buildings.filter((b) => b.type !== 'well' || b.maxHp >= 9000);
  const fromOld = new Game(old.seed, old);
  check('第4段階の保存も読み込め、第4段階の作り方で世界を作り直す', fromOld.world.genVersion === 4 && fromOld.settlements.filter((s) => !s.fallen).every((s) => Funeral.graveplots(fromOld, s).length > 0) && fromOld.corpses.length === 0);
  check('第4段階の保存では、浄化済みの場所は穢れ 0、それ以外は歴史どおりの濃さになり、骨が置かれる', fromOld.world.sites.every((o) => (o.purified ? Miasma.miasma(fromOld, o) === 0 : Miasma.miasma(fromOld, o) >= 50)) && fromOld.remains.some((r) => r.rid === -1));
}

console.log(fails ? `× が ${fails} 件` : 'すべて通った', `処理時間 ${Date.now() - t0}ms`);
void seasonOf; void Places; void dayLen;
if (fails) process.exit(1);
