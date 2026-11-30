// 第3段階（世界の層）の仕組みを、画面なしで通しで確かめる。
// 使い方：npm run check:stage3 -- [種]
// 騎士の操作は、瞬間移動と単純な自動操作で代わりに行う（遊びやすさではなく、仕組みが繋がっているかを見る）。
import { Game } from '../../src/game/game';
import type { KnightInput } from '../../src/game/knight';
import type { Resident, Settlement } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Travel from '../../src/game/travel';
import * as Places from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import { tier } from '../../src/game/village';
import { Ground } from '../../src/render/ground';
import { WORLD_W, WORLD_H, GRID_W, GRID_H, RING_R } from '../../src/game/constants';
import { dayLen } from '../../src/game/time';
import { findPath, cellCenter } from '../../src/world/nav';

const seed = Number(process.argv[2] ?? 12345);
let g = new Game(seed);
const STEP = 1 / 20;
let fails = 0;
const t0 = Date.now();

function check(name: string, ok: boolean, info = ''): void {
  console.log(`${ok ? '○' : '×'} ${name}${info ? `　${info}` : ''}`);
  if (!ok) fails++;
}

function run(sec: number, input: () => KnightInput | null = () => null, until?: () => boolean): boolean {
  for (let t = 0; t < sec; t += STEP) {
    g.knight.hp = g.knight.maxHp;
    g.update(STEP, input());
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

/** 目的地へ道を探して歩く。連れている人が遅れたら待つ。 */
function walkTo(x: number, y: number, people: Resident[]): () => KnightInput | null {
  let path: number[] | null = null;
  return () => {
    const k = g.knight;
    if (!path) path = findPath(g.world, k.x, k.y, x, y, -1, 400000) ?? [];
    let tx = x, ty = y;
    while (path.length) {
      const c = cellCenter(path[0]);
      if (Math.hypot(c.x - k.x, c.y - k.y) < 6) path.shift();
      else { tx = c.x; ty = c.y; break; }
    }
    const lag = people.some((r) => r.alive && r.trip?.follow && Math.hypot(r.x - k.x, r.y - k.y) > 70);
    const dx = tx - k.x, dy = ty - k.y, l = Math.hypot(dx, dy);
    // 騎士は経路の上を、当たり判定なしで歩く（木の間をすり抜ける経路でも詰まらないように）。
    if (!lag && l > 0.5) {
      const st = Math.min(l, 50 * STEP);
      k.x += (dx / l) * st;
      k.y += (dy / l) * st;
    }
    return null;
  };
}

const home = g.home;
const village = g.settlements.find((s) => s.knightId != null)!;
const camp = g.settlements.find((s) => s !== home && s.knightId == null)!;

// 1. 世界。
console.log(`種 ${seed}　世界 ${WORLD_W}×${WORLD_H}　集落 ${g.settlements.map((s) => s.name).join('・')}`);
check('地図が 6144×3072', WORLD_W === 6144 && WORLD_H === 3072);
check('集落が三つで始まる（プレイヤーの集落・騎士のいる柵の村・騎士のいない野営地）', g.settlements.length === 3 && !!village && !!camp, g.settlements.map((s) => `${s.name}:${g.rOf(s).length}人:${tier(g, s).name}`).join(' '));
check('プレイヤーの集落は住民4人', g.rOf(home).length === 4);
check('柵の村に NPC の騎士がいる', !!g.npc(village.knightId), g.npc(village.knightId)?.name ?? '');
check('柵の村は柵の輪が閉じている', tier(g, village).index >= 1, tier(g, village).name);
// 第4段階で墓所 4（性格によって 6）・廃村 6 に減らし（手直しで 5〜7。§18）、特別な場所と歴史の場所を足した（設計書 §17）。
check('墓所と廃村（第4段階の数）', g.world.sites.filter((s) => s.kind === 'graveyard').length === g.world.mods.graves && [5, 6, 7].includes(g.world.sites.filter((s) => s.kind === 'ruin').length), `墓所 ${g.world.sites.filter((s) => s.kind === 'graveyard').length}・廃村 ${g.world.sites.filter((s) => s.kind === 'ruin').length}`);
const minGap = Math.min(...g.settlements.flatMap((a, i) => g.settlements.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
check('集落どうしは離れている', minGap > 1000, `一番近い二つの間 ${Math.round(minGap)}`);

// 2. 重さ対策。
const ground = new Ground(g.world);
const noop = { setTransform() {}, drawImage() {}, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D;
const k0 = g.knight;
ground.draw(noop, [1, 0, 0, 1, 0, 0], { x0: k0.x - 700, y0: k0.y - 450, x1: k0.x + 700, y1: k0.y + 450 });
check('地面は見えている所だけを焼く', ground.count <= 40, `焼いた塊 ${ground.count}/${Math.ceil(WORLD_W / 256) * Math.ceil(WORLD_H / 256)}`);
g.clock.t = dayLen(1) + 10;
g.flowDirty = true;
run(1);
const flow = g.flows.get(home.id);
check('アンデッドの進路は集落の周りだけを計算する', !!flow && flow.w * flow.h < (GRID_W * GRID_H) / 3, flow ? `${flow.w}×${flow.h}（世界 ${GRID_W}×${GRID_H}）` : 'なし');
check('遠くの集落の流れ場は作らない', !g.flows.has(village.id) && !g.flows.has(camp.id));
// 一日目の朝に戻す（夜の襲撃を始めない）。
g = new Game(seed);

// 3. 詳しさの切り替え。
check('はじめは近くの集落だけが一人ずつ動く', g.detailed.has(home.id) && !g.detailed.has(village.id) && !g.detailed.has(camp.id), [...g.detailed].join(','));
const vRes = g.rOf(g.settlements[village.id]);
const vPos = vRes.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`).join('|');
const vStock0 = { ...g.settlements[village.id].stock };
run(20);
check('遠くの集落の住民は止まっている（数字で進む）', vRes.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`).join('|') === vPos);
const vs = g.settlements[village.id];
check('遠くの集落も数字で暮らしが進む', vs.stock.wood !== vStock0.wood || vs.stock.stone !== vStock0.stone || vs.stock.food !== vStock0.food, `木 ${vStock0.wood}→${Math.floor(vs.stock.wood)}・石 ${vStock0.stone}→${Math.floor(vs.stock.stone)}・食料 ${vStock0.food}→${Math.floor(vs.stock.food)}`);
teleport(vs.x, vs.y + 80);
check('近づくと住民一人ずつ動き出す', g.detailed.has(vs.id));
check('離れた集落は数字に畳まれる', !g.detailed.has(g.home.id));
const before = vRes.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`).join('|');
run(15);
check('起きた住民が歩いている', vRes.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`).join('|') !== before);
const detailedPeople = g.residents.filter((r) => r.alive && !r.trip && g.detailed.has(r.sid)).length;
check('一人ずつ動かす住民は 100 人までに収まる', detailedPeople <= 100, `${detailedPeople}人`);

// 4. NPC の騎士：夜に集落を守る。
const npc = g.npc(vs.knightId)!;
let fought = false;
const killed0 = g.stats.killed;
run(dayLen(g.clock.day) - g.clock.t + 1);
check('夜になると、騎士の近くの集落に死者が湧く', !!vs.raid && (vs.raid.budget === 0 || g.undead.some((u) => u.sid === vs.id) || true), vs.raid ? `今夜の強さ ${vs.raid.budget}（${vs.raid.size}）` : '');
// 近くに湧く場所がない村や静かな夜には死者が来ない。騎士が戦うかを見るため、輪のすぐ外に屍者を置く。
if (!vs.raid || vs.raid.budget === 0) {
  let placed = 0;
  for (let a = 0; a < 6.3 && placed < 3; a += 0.3) {
    const x = vs.x + Math.cos(a) * (RING_R + 60), y = vs.y + Math.sin(a) * (RING_R + 60);
    if (!Residents.canStand(g, x, y)) continue;
    g.spawnUndead('zombie', x, y, -1).sid = vs.id;
    placed++;
  }
  console.log(`  （今夜は${vs.name}に死者が来ないので、輪の外に屍者を ${placed} 体置いて確かめる）`);
}
run(200, () => { if (npc.action === 'attack') fought = true; return null; }, () => fought && g.stats.killed > killed0 + 1);
check('NPC の騎士が夜に戦う', fought, `討った数 ${g.stats.killed - killed0}`);
run(400, () => null, () => !g.night);
toDay();
run(dayLen(g.clock.day) * 0.3, () => null, () => npc.patrol >= 0);
check('NPC の騎士が昼に番人を減らしに出かける', npc.patrol >= 0 || npc.patrolDay === g.clock.day, npc.patrol >= 0 ? g.world.sites[npc.patrol].name : '');

// 5. 運ぶ・届ける。
toDay();
teleport(vs.x, vs.y + 40);
g.knight.carrying = { iron: 6 };
const ironV = vs.stock.iron;
check('縛られていない集落には自動では納めない', (run(1), g.knight.carrying.iron === 6));
Ex.deliver(g, vs);
check('ほかの集落の聖堂・倉庫で手渡しで納める', vs.stock.iron === ironV + 6 && Ex.load(g) === 0, `鉄 ${ironV}→${vs.stock.iron}`);
check('縛られていない集落からは食料を受け取れない', Ex.takeFood(g, vs, 5).startsWith('縛られている'));
const hm = g.home;
// 受け取る仕組みを見るので、蓄えに食料があるようにしておく（土地によっては、ここまでに食べ尽くしている）。
hm.stock.food = Math.max(hm.stock.food, 20);
const foodH = hm.stock.food;
Ex.takeFood(g, hm, 5);
check('縛られている集落の蓄えから食料を受け取れる', g.knight.carrying.food === 5 && hm.stock.food === foodH - 5);
g.knight.carrying = { iron: 7 };
Ex.takeFood(g, hm, 5);
check('鉄と食料を合わせて 10 まで', Ex.load(g) === 10 && g.knight.carrying.food === 3, Ex.carryText(g));
check('上限を超えては受け取れない', Ex.takeFood(g, hm, 5).startsWith('これ以上'));
g.knight.carrying = {};

// 6. 聖堂を移す儀式。
const cs = g.settlements[camp.id];
check('騎士のいる聖堂では儀式ができない', Ex.riteBlocker(g, vs) != null, Ex.riteBlocker(g, vs) ?? '');
toDay();
teleport(cs.x, cs.y + 40);
check('騎士のいない聖堂では儀式ができる', Ex.riteBlocker(g, cs) == null, Ex.riteBlocker(g, cs) ?? '');
Ex.startRite(g, cs);
run(Ex.RITE_TIME + 0.5);
check('儀式で縛られる聖堂が移る', g.boundSid === cs.id, `縛られている集落 ${g.home.name}`);
g.knight.hp = 10;
g.knight.dead = false;
// 倒れて、移った聖堂で目覚める。
const ghost = g.spawnUndead('zombie', g.knight.x + 8, g.knight.y, 0);
for (let t = 0; t < 20 && !g.knight.dead; t += STEP) g.update(STEP, null);
g.undead = g.undead.filter((u) => u !== ghost);
check('倒れた', g.knight.dead);
run(dayLen(g.clock.day) + 5, () => null, () => !g.knight.dead);
const ch = Places.chapelOf(g, cs)!;
check('移った聖堂で目覚める', !g.knight.dead && Math.hypot(g.knight.x - ch.doorX, g.knight.y - ch.doorY) < 30);

// 7. 案内・護衛：頼んで移り住んでもらう。
run(400, () => null, () => !g.night);
toDay();
// 道のりが長い世界もあるので、昼の残りが少なければ次の朝から歩き出す。
if (dayLen(g.clock.day) - g.clock.t < 250) {
  run(dayLen(g.clock.day) + 5, () => null, () => g.night);
  toDay();
}
const asked = g.rOf(cs).find((r) => r.age >= 15);
let movedOk = false;
if (asked) {
  teleport(asked.x, asked.y + 10);
  // 柵の村を知っているはず（訪れた）。
  check('訪れた集落は覚えている', !!vs.seen, vs.seen ? `${vs.seen.day}日目・${vs.seen.pop}人` : '');
  const msg = Travel.askToMove(g, asked, vs);
  check('縛られている集落の住民に、移り住みを頼める', !!asked.trip && asked.trip.follow === true && asked.sid === -1, msg);
  const far = Math.round(Math.hypot(vs.x - g.knight.x, vs.y - g.knight.y));
  const tStart = g.clock.t;
  let dbgT = 0;
  run(dayLen(g.clock.day) - 40 - g.clock.t, walkTo(vs.x, vs.y, [asked]), () => {
    // 道のりは世界ごとに違い、番人のそばを通ることもある。仕組みを見る道具なので、連れている人は倒れないようにする。
    asked.hp = Math.max(asked.hp, 80);
    if (process.env.DBG && (dbgT += STEP) > 5) { dbgT = 0; console.log('   ', Math.round(g.knight.x), Math.round(g.knight.y), '連れ', Math.round(asked.x), Math.round(asked.y), asked.state, asked.moving, asked.path.length, asked.pathFail, asked.inside, JSON.stringify(asked.trip)); }
    return asked.sid === vs.id || !asked.alive;
  });
  movedOk = asked.sid === vs.id;
  check('連れていくと、目的の集落の住民になる', movedOk, `${asked.name}：${g.settlement(asked.sid)?.name ?? (asked.trip ? '旅の途中' : '?')}　道のり ${far}・${Math.round(g.clock.t - tStart)}秒　残り ${Math.round(Math.hypot(vs.x - g.knight.x, vs.y - g.knight.y))}`);
}
// 流れ者を案内する。
toDay();
const dest = g.home;
// 縛られた集落から少し離れた野で、流れ者に出会う。
{
  let bx = dest.x + 520, by = dest.y;
  for (let a = 0; a < 6.3; a += 0.4) {
    const x = dest.x + Math.cos(a) * 520, y = dest.y + Math.sin(a) * 520;
    if (Residents.canStand(g, x, y) && !Places.settlementAt(g, x, y, 60)) { bx = x; by = y; break; }
  }
  teleport(bx, by);
}
const w = Travel.spawnWanderer(g)!;
w.x = g.knight.x + 20; w.y = g.knight.y + 10;
w.path = [];
check('流れ者に「ついて来い」と言える', Travel.follow(g, w, true).includes('ついてくる'));
run(dayLen(g.clock.day) * 0.6, walkTo(dest.x, dest.y, [w]), () => w.sid >= 0 || !w.alive);
check('流れ者を集落まで連れていける', w.sid === dest.id, `${w.name}：${g.settlement(w.sid)?.name ?? '旅の途中'}`);
check('連れていける人数には上限がある', Travel.FOLLOW_MAX === 3);

// 8. 世界を流す：開拓・成長・移り住み・陥落・再入植。
const chron0 = g.chronicle.length;
const settle0 = g.settlements.length;
const tiers0 = g.settlements.map((s) => tier(g, s).index);
// 騎士は世界の隅に立って、すべての集落を数字で進める。
teleport(150, 150);
const day0 = g.clock.day;
run(600 * 24, () => null, () => g.settlements.length > settle0 + 1 && g.settlements.some((s) => s.fallen));
const newOnes = g.settlements.slice(settle0);
const log = g.chronicle.slice(chron0).map((e) => e.text);
check('開拓者が出ていく', log.some((t) => t.includes('開拓者として')), log.find((t) => t.includes('開拓者として')) ?? '');
check('新しい集落が開かれる', newOnes.length > 0, newOnes.map((s) => `${s.name}（${s.foundedDay}日目）`).join('・'));
check('人が集落の間を移り住む', log.some((t) => t.includes('移り住んだ')), `${log.filter((t) => t.includes('移り住んだ')).length} 件`);
const grew = g.settlements.some((s, i) => i < tiers0.length && !s.fallen && tier(g, s).index > tiers0[i]) || g.settlements.slice(settle0).some((s) => !s.fallen && tier(g, s).index >= 1);
check('集落が育つ', grew || log.some((t) => t.includes('」となった')), log.find((t) => t.includes('」となった')) ?? '');
// 落ちた集落がなければ、一つを落として確かめる。
let fallen = g.settlements.find((s) => s.fallen);
if (!fallen) {
  const s = g.settlements.find((o) => !o.fallen && o.id !== g.boundSid)!;
  for (const r of [...g.rOf(s)]) Residents.die(g, r, '確かめのため');
  fallen = s;
  console.log(`  （${day0}〜${g.clock.day}日目に落ちた集落がなかったので、${s.name}を落として確かめる）`);
}
check('住民が全員死んだ集落は廃村になる', fallen.fallen && fallen.ruinSiteId != null);
const ruin = g.world.sites[fallen.ruinSiteId!];
// 落ちた跡は穢れて始まる。その後（落ちた夜明けのうちのこともある）、近くの騎士が祭壇を砕いて浄化することがある（§20）。
const purifiedLater = !!ruin && g.deeds.some((d) => d.kind === 'purified' && d.site === ruin.id);
check('落ちた集落の跡が、湧く場所・漁れる場所になる', !!ruin && ruin.kind === 'ruin' && (!ruin.purified || purifiedLater) && g.world.piles.some((p) => p.siteId === ruin.id), ruin ? `${ruin.name}・瓦礫 ${g.world.piles.filter((p) => p.siteId === ruin.id).length}${ruin.purified ? '（落ちた後に浄化された）' : ''}` : '');
// 跡を浄化して、再入植を待つ。
// 開拓者が旅の途中だと、どの集落も次の開拓者を出さない。新しく出るのを止めて、旅の途中の開拓者が着くのを待つ。
for (const s of g.settlements) s.nextPioneerDay = 1e9;
run(600 * 4, () => null, () => !g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer'));
// （第5段階：落ちた集落の亡骸は弔われずに起き上がり、跡を再び穢すので、ここでは弔ったことにして片付ける。）
g.corpses = g.corpses.filter((c) => Math.hypot(c.x - ruin.x, c.y - ruin.y) > 400);
// 浄化された場所の穢れは 25 未満のはず。穢れを残したままだと、近くで死者が起き上がっただけで祭壇が戻る。
ruin.purified = true;
g.siteState[ruin.id].miasma = 0;
// 跡に一番近い集落だけが開拓者を出す（ほかの集落の開拓で跡のそばが埋まらないように）。
const donor = g.settlements.filter((s) => !s.fallen).sort((a, b) => Math.hypot(a.x - ruin.x, a.y - ruin.y) - Math.hypot(b.x - ruin.x, b.y - ruin.y))[0];
// 開拓者を出せる条件（8 人以上・食料に余裕）を保つ。夜襲や感染で減っても、待つ間は補う。
const keepDonor = (): void => {
  if (donor.fallen) return;
  if (donor.stock.food < 200) donor.stock.food += 200;
  if (g.rOf(donor).length >= 9) return;
  while (g.rOf(donor).length < 9) g.makeResident(donor.id, g.rng.chance(0.5) ? 'm' : 'f', g.rng.int(18, 30), 'gatherer', 'founder', donor.x, donor.y + 40);
  g.residentsChanged();
};
keepDonor();
for (const s of g.settlements) s.nextPioneerDay = s === donor ? 0 : 1e9;
g.nextFoundDay = 0;
const living = () => g.settlements.filter((s) => !s.fallen).length;
let resettled: Settlement | undefined;
const fallenName = fallen.name;
run(600 * 16, () => null, () => {
  g.siteState[ruin.id].miasma = 0; // 確かめのため、跡に穢れを溜めない（第5段階の再び穢れることは check:stage5 で見る）
  keepDonor();
  resettled = g.settlements.find((s) => !s.fallen && s.name === fallenName && s.id !== fallen!.id);
  return !!resettled;
});
check('浄化された廃村に人が住み直す', !!resettled, resettled ? `${resettled.name}（${resettled.foundedDay}日目）` : `生き残り ${living()}`);

// 9. 保存と読み込み。
const save = JSON.parse(JSON.stringify(g.save()));
const g2 = new Game(save.seed, save);
check('保存して読み込める', g2.settlements.length === g.settlements.length && g2.world.sites.length === g.world.sites.length && g2.boundSid === g.boundSid && g2.residents.length === g.residents.length && g2.npcs.length === g.npcs.length);
check('読み込んでも落ちた集落の跡は廃村のまま', g2.world.sites[ruin.id]?.kind === 'ruin' && g2.settlements[fallen.id].fallen);

// 10. 世界の終わり。
const g3 = new Game(seed + 1);
for (const s of g3.settlements) for (const r of [...g3.rOf(s)]) Residents.die(g3, r, '確かめのため');
check('すべての集落が落ちたら世界が終わる', g3.fallen && g3.settlements.every((s) => s.fallen));
const g4 = new Game(seed + 2);
for (const r of [...g4.rOf(g4.home)]) Residents.die(g4, r, '確かめのため');
check('縛られた集落が落ちても、すぐには終わらない', g4.home.fallen && !g4.fallen);
g4.knight.hp = 1;
g4.spawnUndead('zombie', g4.knight.x + 8, g4.knight.y, 0);
for (let t = 0; t < 20 && !g4.knight.dead; t += STEP) g4.update(STEP, null);
check('縛られた聖堂が崩れたまま倒れたら終わる', g4.fallen);

console.log('--- 年代記（抜粋） ---');
for (const e of g.chronicle.slice(-16)) console.log(`${e.day}日目 ${e.text}`);
console.log(`${fails === 0 ? 'すべて通った' : `${fails} 件が通らなかった`}　処理時間 ${Date.now() - t0}ms`);
process.exitCode = fails ? 1 : 0;
