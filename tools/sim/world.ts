// 第3段階：世界を画面なしで何日分も流し、集落が生まれる・育つ・人が行き来する・落ちる様子を日ごとに出す。
// 世界は終わらない（§30）ので、いつも指定の日数まで流し、すべて落ちた日と住み直しの数を最後に出す。
// 使い方：npm run sim:world -- [シード] [日数] [fight|idle|roam|away]
//   fight：主人公（誓いを立てた騎士）は自分の集落に近い敵へ向かって斬るだけの単純な自動操作で戦う（npm run sim と同じ）。
//   idle：主人公は自分の集落の中に立っているだけ。
//   roam：主人公は何日かごとに別の集落へ瞬間移動する（LOD の切り替えが何度も起きる）。
//   away：主人公は世界の隅に立ち、すべての集落を数字で進める。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import { tier } from '../../src/game/village';
import { defenseOf } from '../../src/game/life';
import type { BodyInput } from '../../src/game/body';
import { Rng } from '../../src/core/rng';
import * as Funeral from '../../src/game/funeral';
import * as Miasma from '../../src/game/miasma';
import * as Oath from '../../src/game/oath';
import { STEP, place } from '../../tests/helpers/game';

/** 自分の集落に近い敵へ向かって斬るだけの、ごく単純な主人公の自動操作。 */
function autoBody(): BodyInput | null {
  const k = g.body;
  if (mode !== 'fight' || k.dead) return null;
  const h = g.home;
  let best: (typeof g.undead)[number] | null = null, bd = 1e9;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0) continue;
    const d = Math.hypot(u.x - h.x, u.y - h.y);
    if (d < 340 && d < bd) { bd = d; best = u; }
  }
  if (best) {
    const dx = best.x - k.x, dy = best.y - k.y, l = Math.hypot(dx, dy);
    return { mx: l > 24 ? dx / l : 0, my: l > 24 ? dy / l : 0, aimX: best.x, aimY: best.y, attack: l < 32 && pilot.chance(0.08), block: false, dodge: false, swap: false };
  }
  const dx = h.x - k.x, dy = h.y + 30 - k.y, l = Math.hypot(dx, dy);
  return { mx: l > 20 ? dx / l : 0, my: l > 20 ? dy / l : 0, aimX: k.x, aimY: k.y + 1, attack: false, block: false, dodge: false, swap: false };
}

const args = process.argv.slice(2);
const seed = Number(args[0] ?? 12345);
const days = Number(args[1] ?? 30);
const mode = args[2] ?? 'fight';
const g = new Game(seed, undefined, gameOpts);
/** 自動操作の乱数。ゲームの g.rng とは別のシードから作り、ゲームの成り行きを変えずに毎回同じ操作にする。 */
const pilot = new Rng(seed ^ 0x5eed);
const t0 = Date.now();
let lastDay = 1;
let maxDetailed = 0;
let travelersMax = 0;

function line(): void {
  const parts = g.settlements.map((s) => {
    if (s.fallen) return `${s.name}[廃村]`;
    const kn = Oath.knightsOf(g, s).length;
    const k = `${s.id === g.homeSid ? '◆' : ''}${kn ? '騎'.repeat(kn) : ''}`;
    return `${k}${s.name}(${tier(g, s).name} ${g.rOf(s).length}人 食${Math.floor(s.stock.food)} 守${defenseOf(g, s).toFixed(0)}${g.detailed.has(s.id) ? ' 詳' : ''})`;
  });
  const trav = g.residents.filter((r) => r.alive && r.trip);
  const tk = (k: string) => trav.filter((r) => r.trip!.kind === k).length;
  // 第5段階：弔いを待つ亡骸・感染・起き上がった者（§19）と、場所の状態（祭壇・鎮まりかけ・浄化。§20）。
  const dead = g.residents.filter((r) => !r.alive);
  const rest = (k: string) => dead.filter((r) => r.rest === k).length;
  const sick = g.residents.filter((r) => r.alive && r.infectedDay != null).length;
  const sources = g.world.sites.filter((s) => Miasma.sourceUp(g, s)).length, calm = g.world.sites.filter((s) => Miasma.calming(g, s)).length, clean = g.world.sites.filter((s) => s.purified).length;
  const taint = `祭壇${sources}・鎮${calm}・浄${clean}`;
  console.log(`${g.clock.day}日目  ${parts.join('  ')}  旅：開拓${tk('pioneer')}・移住${tk('migrant')}・流れ者${tk('wanderer')}  弔：待${g.corpses.length}・埋${rest('buried')}・焼${rest('burned')}・蘇${rest('risen') + rest('slain')}  感染${sick}  ${taint}  ${g.weather}${g.world.riverMode !== 'normal' ? '・川' + (g.world.riverMode === 'frozen' ? '凍' : '増') : ''}`);
}

if (mode === 'away') place(g, 150, 150);
line();
// 世界は終わらない（§30）：生き残りの集落がすべて落ちた日と、そこから住み直された日を数える。
const emptied: number[] = [], relit: number[] = [];
let wasEmpty: number | null = null;
const knownIds = new Set(g.settlements.map((s) => s.id));
const reborn: number[] = []; // 誰もいない世界で、流れ者が住み直した集落
while (g.clock.day <= days) {
  if (mode !== 'fight') g.body.hp = g.body.maxHp;
  g.update(STEP, autoBody());
  maxDetailed = Math.max(maxDetailed, g.residents.filter((r) => r.alive && !r.trip && g.detailed.has(r.sid)).length);
  travelersMax = Math.max(travelersMax, g.residents.filter((r) => r.alive && r.trip).length);
  if (g.emptySince !== wasEmpty) {
    if (g.emptySince != null) emptied.push(g.emptySince);
    else relit.push(g.clock.day);
    wasEmpty = g.emptySince;
  }
  for (const s of g.settlements) if (!knownIds.has(s.id)) {
    knownIds.add(s.id);
    if (g.chronicle.some((e) => e.day === g.clock.day && e.text.includes('流れ者の') && e.text.includes(s.name))) reborn.push(s.id);
  }
  if (g.clock.day !== lastDay) {
    lastDay = g.clock.day;
    if (mode === 'roam' && g.clock.day % 3 === 0) {
      const living = g.settlements.filter((s) => !s.fallen);
      const s = living[(g.clock.day / 3) % living.length];
      place(g, s.x, s.y + 60);
    }
    line();
  }
}
console.log('--- 年代記 ---');
for (const e of g.chronicle) console.log(`${e.day}日目 ${e.text}`);
const counts = { births: g.stats.births, deaths: g.stats.deaths };
console.log(`集落 ${g.settlements.length}（生き残り ${g.settlements.filter((s) => !s.fallen).length}）　一人ずつ動かした住民の最大 ${maxDetailed}人　旅人の最大 ${travelersMax}人　生まれた ${counts.births}・死んだ ${counts.deaths}`);
// 第5段階：世界に残ったもの（設計書 §19）。
console.log('--- 世界に残ったもの ---');
for (const s of g.settlements) {
  const plots = Funeral.graveplots(g, s);
  const graves = plots.reduce((n, b) => n + (b.graves?.length ?? 0), 0);
  const ash = Funeral.ashStele(g, s)?.names?.length ?? 0;
  const fr = s.fallRecord;
  console.log(`${s.name}${s.fallen ? `［${s.fallenDay}日目に陥落・死者${fr?.deaths ?? '?'}・最後は${fr?.last || '?'}・逃げ延びた${fr?.fled.join('と') || 'なし'}］` : ''}  墓 ${graves}/${plots.length * 6}  灰の碑 ${ash}`);
}
const defiled = g.world.sites.filter((s) => (g.siteState[s.id].defiled ?? 0) > 0);
console.log(`再び穢れた場所：${defiled.map((s) => `${s.name}×${g.siteState[s.id].defiled}`).join('・') || 'なし'}`);
console.log(`浄化した場所：${g.world.sites.filter((s) => s.purified).map((s) => s.name).join('・') || 'なし'}`);
console.log(`鎮まりかけの場所：${g.world.sites.filter((s) => Miasma.calming(g, s)).map((s) => `${s.name}(${Math.round(Miasma.miasma(g, s))})`).join('・') || 'なし'}`);
console.log(`場所ごとの穢れ：${g.world.sites.map((s) => Math.round(Miasma.miasma(g, s))).join(' ')}　骨（名もない）${g.remains.filter((r) => r.rid < 0).length}`);
const by = (k: string) => g.deeds.filter((d) => d.kind === k);
console.log(`主を討った：プレイヤー ${by('altar').filter((d) => d.hero).length}・NPC（騎士・見張り） ${by('altar').filter((d) => d.by).length}・名の残らない手 ${by('altar').filter((d) => !d.by && !d.hero).length}　司祭が清めた ${by('cleanse').length}・骨を弔った ${by('bones').length}`);
const bl = g.world.sites.filter((s) => !s.purified).map((s) => Math.round(g.siteState[s.id].blight ?? 0));
console.log(`穢れの広がり（祭壇からの半径）：${bl.join(' ')}`);
console.log(`骨 ${g.remains.length}・焦げ跡 ${g.world.scorches.length}・弔いを待つ亡骸 ${g.corpses.length}・遊んでいる間の出来事 ${g.deeds.length}`);
const dead = g.residents.filter((r) => !r.alive);
console.log(`死者の行く末：埋葬 ${dead.filter((r) => r.rest === 'buried').length}・火葬 ${dead.filter((r) => r.rest === 'burned').length}・起き上がった ${dead.filter((r) => r.rest === 'risen').length}・討たれた ${dead.filter((r) => r.rest === 'slain').length}・不明 ${dead.filter((r) => !r.rest).length}`);
console.log(`生き残りの集落がすべて落ちた日：${emptied.join('・') || 'なし'}　灯がまたともった日：${relit.join('・') || 'なし'}　${g.emptySince != null ? `いまは誰も住んでいない（${g.emptySince}日目から）` : 'いまも集落がある'}`);
console.log(`流れ者が廃村に住み直した：${reborn.length}回${reborn.length ? '（' + reborn.map((id) => { const s = g.settlements[id]; return `${s.name} ${s.foundedDay}日目〜${s.fallen ? `${s.fallenDay}日目に落ちた（${(s.fallenDay ?? 0) - s.foundedDay}日）` : `続いている（${g.rOf(s).length}人）`}`; }).join('・') + '）' : ''}　廃村で待つ流れ者 ${g.residents.filter((r) => r.alive && r.trip?.camp).length}人　生きている人 ${g.residents.filter((r) => r.alive).length}`);
console.log(`処理時間 ${Date.now() - t0}ms　保存データ ${JSON.stringify(g.save()).length}バイト`);
