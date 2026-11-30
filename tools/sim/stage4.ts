// 第4段階（世界の個性。設計書 §15・§17）の仕組みを、画面なしで通しで確かめる。
// 使い方：npm run check:stage4 -- [種]
//   1. いくつもの種で世界を作り、§15 の「最低限と上限」が守られているか（性格・土地の割合・場所の数とまれさ・歴史・鉄・道のつながり）。
//   2. 一つの世界で、遊びへの効き目（沼の歩み・薬草と治療・荒野の残骸・特別な場所の主と報い・古い記録・流れ者・長い冬・保存）。
// 騎士の操作は瞬間移動と単純な自動操作で代わりに行う。
import { Game, type SaveData } from '../../src/game/game';
import { World } from '../../src/world/world';
import { TRAITS, type TraitId } from '../../src/world/traits';
import { BIOME_NAMES, B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, type Biome } from '../../src/world/terrain';
import { SPECIALS, type SpecialId } from '../../src/world/specials';
import { findPath } from '../../src/world/nav';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import * as Lore from '../../src/game/lore';
import { spawnWanderer } from '../../src/game/travel';
import { seasonOf, setSeasonPlan } from '../../src/game/time';
import { priestHeal } from '../../src/game/knight';
import { workMul } from '../../src/game/character';
import { KNIGHT } from '../../src/game/knight';
import type { KnightInput } from '../../src/game/knight';
import type { Site } from '../../src/game/types';

const seed = Number(process.argv[2] ?? 12345);
const STEP = 1 / 20;
let fails = 0;
const t0 = Date.now();

function check(name: string, ok: boolean, info = ''): void {
  console.log(`${ok ? '○' : '×'} ${name}${info ? `　${info}` : ''}`);
  if (!ok) fails++;
}

// ---- 1. いくつもの世界 ----
console.log('--- いくつもの種で世界を作る ---');
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const traitCount = new Map<TraitId, number>();
const specialSeen = new Set<SpecialId>();
let bridgeSeed = -1;
const homeBiomes: number[] = [];
const sigs = new Set<string>();
for (const sd of SEEDS) {
  const w = new World(sd);
  for (const t of w.traits) traitCount.set(t, (traitCount.get(t) ?? 0) + 1);
  const conflict = w.traits.length === 2 && TRAITS[w.traits[0]].conflicts.includes(w.traits[1]);
  const shares = w.terrain.shares();
  const specials = w.sites.filter((s) => s.kind === 'special');
  const rare = specials.filter((s) => SPECIALS[s.special as keyof typeof SPECIALS].rarity === 'rare').length;
  const uniq = new Set(specials.map((s) => s.special)).size === specials.length;
  const fit = specials.every((s) => {
    const d = SPECIALS[s.special as keyof typeof SPECIALS];
    return d.biomes.includes('river') ? w.riverDist(s.x, s.y) < 40 : d.biomes.includes(w.terrain.biomeAround(s.x, s.y, s.r) as Biome);
  });
  for (const s of specials) specialSeen.add(s.special!);
  if (w.brokenBridge && bridgeSeed < 0) bridgeSeed = sd;
  const near = w.sites.filter((s) => Math.hypot(s.x - w.vx, s.y - w.vy) < 1000);
  const homeB = w.starts[0].biome;
  homeBiomes.push(homeB);
  const iron = w.piles.reduce((a, p) => a + (p.iron ?? 3), 0);
  // 川は低い所を流れる。
  let hr = 0, nr = 0;
  for (const r of w.rivers) for (const p of r.pts) if (p.y > 0 && p.y < 3072) { hr += w.terrain.hAt(p.x, p.y); nr++; }
  let ha = 0, na = 0;
  for (let i = 0; i < w.terrain.h.length; i += 37) { ha += w.terrain.h[i]; na++; }
  const towns = w.history.towns;
  const ordered = towns.slice().sort((a, b) => a.order - b.order);
  // 道：プレイヤーの集落から、すべての場所と集落へ歩いて行けるか（崖で閉じ込めていないか）。
  const unreachable: string[] = [];
  for (const t of [...w.sites, ...w.starts.slice(1)]) {
    const p = findPath(w, w.vx, w.vy + 30, t.x, t.y + ('r' in t ? (t as Site).r * 0.3 : 30), -1, 600000);
    if (!p) unreachable.push('name' in t ? (t as Site).name : '集落');
  }
  sigs.add(`${w.traits.join()}|${specials.map((s) => s.special).sort().join()}|${w.starts.map((s) => s.biome).join()}`);
  const lab = `種${sd}`;
  check(`${lab} 性格は一つか二つで、ぶつからない`, w.traits.length >= 1 && w.traits.length <= 2 && !conflict, w.traits.map((t) => TRAITS[t].name).join('・'));
  check(`${lab} 土地はどれもあり、偏りすぎない`, shares.slice(0, 5).every((v) => v > 0.03) && shares[0] < 0.55, shares.map((v, i) => `${BIOME_NAMES[i]}${Math.round(v * 100)}%`).join(' '));
  const ruinN = w.sites.filter((s) => s.kind === 'ruin').length;
  check(`${lab} 廃村5〜7・墓所${w.mods.graves}・歴史の場所2`, ruinN >= 5 && ruinN <= 7 && w.sites.filter((s) => s.kind === 'graveyard').length === w.mods.graves && w.sites.some((s) => s.kind === 'knightgrave') && w.sites.some((s) => s.kind === 'origin'));
  check(`${lab} 特別な場所は2〜4、同じ物なし、まれは一つまで、合う土地に`, specials.length >= 2 && specials.length <= 4 && uniq && rare <= 1 && fit, specials.map((s) => s.name).join('・'));
  check(`${lab} プレイヤーの集落は農地・森・高地・沼で、近くに廃村がある`, (homeB === B_FARM || homeB === B_FOREST || homeB === B_HIGH || homeB === B_SWAMP) && near.some((s) => s.kind === 'ruin') && near.length >= 3, `${BIOME_NAMES[homeB]}・近くの場所 ${near.length}`);
  check(`${lab} 最初の三つの集落は同じ土地ばかりでない`, new Set(w.starts.map((s) => s.biome)).size >= 2, w.starts.map((s) => BIOME_NAMES[s.biome]).join('・'));
  const kf = (f: string) => w.history.knights.filter((k) => k.fate === f).length;
  const kTowns = new Set(w.history.knights.map((k) => k.town));
  check(`${lab} 歴史：町は廃村+1、プレイヤーの町が最後に落ちた、騎士2〜4（墓1・戦死1〜2・行方知れず0〜1・町と共に0〜1、別々の町）`,
    towns.length === ruinN + 1 && ordered[ordered.length - 1].home && w.history.knights.length >= 2 && w.history.knights.length <= 4 && kf('grave') === 1 && kf('battle') >= 1 && kf('battle') <= 2 && kf('missing') <= 1 && kf('fell') <= 1 && kTowns.size === w.history.knights.length && new Set(w.history.knights.map((k) => k.name)).size === w.history.knights.length && new Set(w.history.knights.map((k) => k.title)).size === w.history.knights.length,
    w.history.knights.map((k) => `${k.title}${k.name}(${k.fate})`).join(' '));
  check(`${lab} 町と跡の土地が同じ`, w.sites.filter((s) => s.kind === 'ruin').every((s) => towns.find((t) => t.siteId === s.id)?.biome === s.biome && w.terrain.biomeAround(s.x, s.y, s.r) === s.biome));
  const EDGE = 550;
  const edgeBad = w.sites.filter((s) => (s.kind === 'special' || s.kind === 'knightgrave' || s.kind === 'origin') && (s.x < EDGE || s.y < EDGE || s.x > 6144 - EDGE || s.y > 3072 - EDGE));
  check(`${lab} 特別な場所と歴史の場所は世界の端から離れている`, edgeBad.length === 0, edgeBad.map((s) => s.name).join('・'));
  check(`${lab} 廃村の名前は落ちた町から`, w.sites.filter((s) => s.kind === 'ruin').every((s) => towns.some((t) => s.name.startsWith(t.name) && t.siteId === s.id)));
  check(`${lab} 鉄の総量は190〜290`, iron >= 190 && iron <= 290, `鉄 ${iron}`);
  check(`${lab} 川は低い所を流れる`, hr / nr < ha / na, `川の高さ ${(hr / nr).toFixed(2)}・平均 ${(ha / na).toFixed(2)}`);
  check(`${lab} すべての場所と集落へ歩いて行ける`, unreachable.length === 0, unreachable.join('・'));
}
check('性格はいろいろ出る', traitCount.size >= 4, [...traitCount].map(([t, n]) => `${TRAITS[t].name}${n}`).join(' '));
check('特別な場所はいろいろ出る', specialSeen.size >= 6, `${specialSeen.size} 種`);
check('並べた世界はどれも組み合わせが違う', sigs.size === SEEDS.length);

// ---- 2. 一つの世界で遊びへの効き目 ----
console.log(`--- 種 ${seed} で遊びへの効き目を確かめる ---`);
let g = new Game(seed);
const w = g.world;

function run(sec: number, input: () => KnightInput | null = () => null, until?: () => boolean): boolean {
  for (let t = 0; t < sec; t += STEP) {
    g.knight.hp = Math.max(g.knight.hp, 30);
    g.update(STEP, input());
    if (until?.()) return true;
  }
  return !!until?.();
}
function teleport(x: number, y: number): void {
  g.knight.x = x;
  g.knight.y = y;
  g.update(STEP, null);
}

check('集落は性格を持つ', g.settlements.every((s) => !!s.kind), g.settlements.map((s) => `${s.name}:${s.kind}`).join(' '));
check('集落の名前は重ならない', new Set(g.settlements.map((s) => s.name)).size === g.settlements.length);
check('プレイヤーの集落は、最後に落ちた町の名を受け継ぐ', g.home.name === w.history.towns.find((t) => t.home)?.name, g.home.name);
check('始まりに古い記録が開いている', g.loreSeen.includes('start'));

// 沼の歩み。
const swampCell = (() => {
  for (let i = 0; i < 200000; i++) {
    const x = 100 + ((i * 7919) % 5900), y = 100 + ((i * 104729) % 2850);
    if (w.groundAt(x, y) === 9 && w.nav[w.cellOf(x, y)] === 0 && w.nav[w.cellOf(x + 40, y)] === 0 && w.groundAt(x + 40, y) === 9) return { x, y };
  }
  return null;
})();
if (swampCell) {
  teleport(swampCell.x, swampCell.y);
  const x0 = g.knight.x;
  run(0.5, () => ({ mx: 1, my: 0, aimX: g.knight.x + 10, aimY: g.knight.y, attack: false, block: false, dodge: false, swap: false }));
  const moved = g.knight.x - x0;
  check('沼では騎士の歩みが遅い', moved > 0 && moved < KNIGHT.speed * 0.5 * 0.85, `0.5秒で ${moved.toFixed(1)}（ふつう ${(KNIGHT.speed * 0.5).toFixed(1)}）`);
}

// 薬草を摘む → 納める → 治療がよく効く。
const herbI = w.props.findIndex((p) => p.kind === 'herb' && p.amount > 0);
check('沼に薬草が生えている', herbI >= 0, `${w.props.filter((p) => p.kind === 'herb').length} 株`);
if (herbI >= 0) {
  const hp = w.props[herbI];
  g.knight.carrying = {};
  teleport(hp.x, hp.y + 4);
  const why = Ex.startHerb(g, herbI);
  run(Ex.HERB_TIME + 0.3);
  check('薬草を摘める', !why && (g.knight.carrying.herb ?? 0) === 1, why ?? '');
  teleport(g.home.x, g.home.y + 30);
  run(0.3);
  check('縛られた集落に入ると薬草を納める', g.home.stock.herb >= 1 && !g.knight.carrying.herb, `蓄えの薬草 ${g.home.stock.herb}`);
  g.knight.hp = 10;
  g.knight.healedDay = 0;
  const msg = priestHeal(g, g.home);
  check('薬草があると司祭の治療がよく効く', g.knight.hp > 70 && msg.includes('薬草'), msg);
}

// 灰の荒野の残骸。
const scrapI = w.piles.findIndex((p) => p.kind === 'scrap');
check('灰の荒野に錆びた残骸がある', scrapI >= 0, `${w.piles.filter((p) => p.kind === 'scrap').length} 個`);
if (scrapI >= 0) {
  g.knight.carrying = {};
  const p = w.piles[scrapI];
  teleport(p.x, p.y + 6);
  Ex.startSalvage(g, scrapI);
  run(Ex.SALVAGE_TIME + 0.3);
  check('錆びた残骸から鉄を拾える', Ex.carried(g) === 2 && g.piles[scrapI] === 0, `鉄 ${Ex.carried(g)}`);
}
check('古戦場に武具の残骸がある', w.piles.some((p) => p.kind === 'arms'));

// 古い記録：廃村を訪ねる。
const ruin = w.sites.find((s) => s.kind === 'ruin')!;
teleport(ruin.x, ruin.y + ruin.r);
run(1);
check('廃村を訪ねると、その町の記録が開く', g.loreSeen.includes(`town:${ruin.town}`), ruin.name);
const spSite = w.sites.find((s) => s.kind === 'special')!;
teleport(spSite.x + 900, spSite.y);
run(1);
check('特別な場所の目印は、遠くから地図に載る', g.sighted.includes(spSite.id), spSite.name);

/** 祭壇の主を起こして討ち、祭壇を壊す（騎士の剣の強さは試しの道具が肩代わりする）。 */
function cleanse(s: Site): { name: string; boss: string | undefined } {
  while (g.night) run(5);
  g.siteState[s.id].guardDay = g.clock.day;
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  teleport(s.altarX, s.altarY + 40);
  run(1);
  const lord = Ex.lordOf(g, s.id);
  const name = lord ? Ex.lordName(g, s) : '';
  const boss = lord?.boss;
  if (lord) { lord.hp = 0; lord.deadT = 0.01; Ex.onLordDown(g, lord); }
  g.undead = g.undead.filter((u) => u.leash !== s.id);
  // 祭壇を壊す。近くをうろつく死者や獣に手を止められたら、片付けてやり直す（仕組みのつながりを見る道具なので）。
  for (let tries = 0; tries < 3 && !s.purified; tries++) {
    g.undead = g.undead.filter((u) => Math.hypot(u.x - s.x, u.y - s.y) > 700);
    teleport(s.altarX, s.altarY + 10);
    if (Ex.canBreakAltar(g, s)) { Ex.startBreakAltar(g, s); run(Ex.ALTAR_TIME + 0.4); }
  }
  // 第5段階の手直し（§20）：砕いた後は「鎮まりかけ」。司祭の清めで仕上げる（騎士がその場にいるので、報いはその場で受け取る）。
  for (let n = 0; n < 20 && Miasma.calming(g, s); n++) Miasma.cleanse(g, s, null);
  return { name, boss };
}

// 特別な場所の主と報い。どの種類も確かめるため、場所の種類を差し替えて試す（生成ではなく、報いの仕組みを見る）。
const target = w.sites.find((s) => s.kind === 'special')!;
const r1 = cleanse(target);
check('特別な場所には固有の祭壇の主が出る', !!r1.boss && r1.name === w.loreOf(target)?.boss, r1.name);
check('主を討って祭壇を壊すと浄化される', target.purified, target.name);
check('浄化すると言い伝えの続きが記録に残る', g.loreSeen.includes(`after:${target.id}`));
const rw = SPECIALS[target.special as keyof typeof SPECIALS].reward;
if (rw.kind === 'gear') check('武具の報いを受け取った', g.knight.relics.includes(rw.relic), Ex.relicName(g, rw.relic));
// 武具：処刑人の大剣を手に入れて、攻撃が変わる。
const before = Ex.gearDef(g.knight, 'sword').dmg ?? 1;
Ex.grantRelic(g, 'headsman');
check('処刑人の大剣で攻撃が強くなる（振りは遅い）', (Ex.gearDef(g.knight, 'sword').dmg ?? 1) > before && (Ex.gearDef(g.knight, 'sword').slow ?? 1) > 1);
Ex.equipRelic(g, 'sword', null);
check('鍛冶場の剣に持ち替えられる', g.knight.equip.sword === null && g.knight.relics.includes('headsman'));
// 恵み：灯りの礼拝堂（死霊が入りにくい）を近くで浄化したことにする。
const other = w.sites.find((s) => s.kind === 'graveyard' && !s.purified)!;
const saved = { special: other.special, kind: other.kind };
other.special = 'lamp';
other.purified = true;
other.x = g.home.x + 600; other.y = g.home.y;
const { blessed } = await import('../../src/game/character');
check('恵みは近くの集落に届く', blessed(g, g.home, 'lamp'));
other.special = saved.special; other.purified = false;
// 名のある騎士の墓：その騎士の剣を受け継ぐ。
const grave = w.sites.find((s) => s.kind === 'knightgrave')!;
const r2 = cleanse(grave);
const gk = w.history.knights.find((k) => k.fate === 'grave')!;
check('騎士の墓には、その騎士の成れの果てがいる', r2.name.includes(gk.name), r2.name);
check('騎士の墓を浄化すると、その騎士の剣を受け継ぐ', g.knight.relics.includes('knightsword') && Ex.gearName(g, 'sword').includes(gk.name), Ex.gearName(g, 'sword'));
// 疫病の出どころ：世界の襲撃が弱まる。
const origin = w.sites.find((s) => s.kind === 'origin')!;
cleanse(origin);
check('疫病の出どころを浄化すると、世界の襲撃が弱まる', origin.purified && Lore.originCleansed(g));

// 崩れた大橋（ある種を探して確かめる）。
if (bridgeSeed >= 0) {
  const gb = new Game(bridgeSeed);
  const bb = gb.world.brokenBridge!;
  const k = gb.world.cellOf((bb.x0 + bb.x1) / 2, bb.y);
  const blockedBefore = gb.world.baseNav[k] !== 0;
  gb.world.sites[bb.siteId].purified = true;
  gb.world.repairBridge();
  check('崩れた大橋は、浄化すると渡れる', blockedBefore && gb.world.baseNav[k] === 0, `種 ${bridgeSeed}`);
  const save = JSON.parse(JSON.stringify(gb.save())) as SaveData;
  const gb2 = new Game(bridgeSeed, save);
  check('直した橋は読み込んでも渡れる', gb2.world.baseNav[k] === 0);
}

// 流れ者の身の上は歴史から。
const wd = spawnWanderer(g);
const story = wd?.record.map((n) => n.text).join(' ') ?? '';
check('流れ者の身の上は、滅んだ町から作られる', !!wd && w.history.towns.some((t) => !t.home && story.includes(t.name)), story);

// 集落の性格が仕事に効く。
const farmS = g.settlements.find((s) => s.kind === 'farm');
if (farmS) check('畑の村は畑の実りが多い', workMul(g, farmS, 'farm') > 1.2, `×${workMul(g, farmS, 'farm').toFixed(2)}`);

// 長い冬の世界の季節。
setSeasonPlan([2, 2, 2, 3]);
check('長い冬の世界では冬が3日', seasonOf(7) === 3 && seasonOf(9) === 3 && seasonOf(10) === 0);
setSeasonPlan([2, 2, 2, w.mods.winterDays]);

// 何日か流しても壊れない（遠くの集落の数字の暮らし）。
g.knight.x = 60; g.knight.y = 60;
const day0 = g.clock.day;
run(600 * 3, () => null, () => g.clock.day >= day0 + 3);
check('何日か流しても壊れない', g.clock.day >= day0 + 3 && !Number.isNaN(g.home.stock.food), `${g.clock.day}日目・生き残りの集落 ${g.settlements.filter((s) => !s.fallen).length}`);

// 保存と読み込み。
const data = JSON.parse(JSON.stringify(g.save())) as SaveData;
const g2 = new Game(seed, data);
check('保存して読み込める（記録・目印・武具・性格）', g2.loreSeen.length === g.loreSeen.length && g2.sighted.length === g.sighted.length && g2.knight.relics.length === g.knight.relics.length && g2.settlements.every((s, i) => s.kind === g.settlements[i].kind), `記録 ${g2.loreSeen.length}・武具 ${g2.knight.relics.join(',')}`);
g = g2;

console.log(fails ? `${fails} 件が通らなかった` : 'すべて通った', `処理時間 ${Date.now() - t0}ms`);
if (fails) process.exitCode = 1;
void B_SWAMP; void B_ASH; void B_HIGH;
