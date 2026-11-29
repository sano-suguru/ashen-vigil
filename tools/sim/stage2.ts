// 第2段階（遠征・鉄・鍛冶場・浄化）の流れを、画面なしで通しで確かめる。
// 使い方：npm run check:stage2 -- [種]
// 騎士の操作は、瞬間移動と単純な自動操作で代わりに行う（遊びやすさではなく、仕組みが繋がっているかを見る）。
import { Game } from '../../src/game/game';
import type { KnightInput } from '../../src/game/knight';
import * as Ex from '../../src/game/expedition';
import { BUILD_DEFS } from '../../src/game/buildings';
import { dayLen } from '../../src/game/time';
import { priorityBlocker, canAfford } from '../../src/game/village';
import { PILES_PER_RUIN, IRON_PER_PILE } from '../../src/world/world';

const seed = Number(process.argv[2] ?? 12345);
const g = new Game(seed);
const STEP = 1 / 30;
let fails = 0;
const t0 = Date.now();

function check(name: string, ok: boolean, info = ''): void {
  console.log(`${ok ? '○' : '×'} ${name}${info ? `　${info}` : ''}`);
  if (!ok) fails++;
}

function run(sec: number, input: () => KnightInput | null = () => null, until?: () => boolean): boolean {
  for (let t = 0; t < sec; t += STEP) {
    g.update(STEP, input());
    if (until?.()) return true;
  }
  return !!until?.();
}

/** 騎士と村を守る（試しの途中で倒れたり陥落したりしないように）。夜の襲撃は村に着く前に崩す。 */
function guardKnight(): void {
  g.knight.hp = g.knight.maxHp;
  for (const u of g.undead) if (u.leash == null && u.deadT <= 0 && Math.hypot(u.x - g.world.vx, u.y - g.world.vy) < 420) u.deadT = 2.4;
  for (const r of g.residents) if (r.alive) r.hp = Math.max(r.hp, 60);
}

/** 騎士の手が空くまで待つ。 */
function settle(): void {
  run(1, () => { guardKnight(); return null; });
}

function teleport(x: number, y: number): void {
  g.knight.x = x;
  g.knight.y = y;
}

/** 近くの敵へ向かって斬る。 */
const stuck = { t: 0, x: 0, y: 0, side: 0 };
function fight(target?: () => { x: number; y: number } | null): () => KnightInput {
  return () => {
    const k = g.knight;
    let t = target?.() ?? null;
    if (!t) {
      let bd = 1e9;
      for (const u of g.undead) {
        if (u.deadT > 0 || u.burnT > 0) continue;
        const d = Math.hypot(u.x - k.x, u.y - k.y);
        if (d < bd && d < 400) { bd = d; t = u; }
      }
    }
    if (!t) return { mx: 0, my: 0, aimX: k.x, aimY: k.y + 1, attack: false, block: false, dodge: false, swap: false };
    const dx = t.x - k.x, dy = t.y - k.y, l = Math.hypot(dx, dy);
    // 瓦礫や木に引っかかって近づけない時は、しばらく横へよける（人なら回り込む所）。
    stuck.t += STEP;
    if (stuck.t > 1) {
      if (l > 34 && Math.hypot(k.x - stuck.x, k.y - stuck.y) < 6) stuck.side = stuck.side ? 0 : 1.2;
      else if (stuck.side) stuck.side = Math.max(0, stuck.side - 1);
      stuck.t = 0; stuck.x = k.x; stuck.y = k.y;
    }
    let mx = l > 24 ? dx / l : 0, my = l > 24 ? dy / l : 0;
    if (stuck.side) [mx, my] = [mx * 0.3 - my, my * 0.3 + mx];
    return { mx, my, aimX: t.x, aimY: t.y, attack: l < 34 && k.stamina > 30, block: false, dodge: false, swap: false };
  };
}

console.log(`種 ${seed}　廃村 ${g.world.sites.filter((s) => s.kind === 'ruin').length}・墓所 ${g.world.sites.filter((s) => s.kind === 'graveyard').length}・瓦礫 ${g.world.piles.length}`);
// 第4段階から、灰の荒野・古戦場の残骸と、焼けた領主の館の瓦礫も足された（設計書 §17）。廃村の瓦礫だけを数える。
const ruinPiles = g.world.piles.filter((p) => g.world.sites[p.siteId]?.kind === 'ruin');
// 手直しで、瓦礫の数は昔の町の種類で変わる（6〜15。プレイヤーの近くの廃村は 10 以上。設計書 §18）。
const ruinSites = g.world.sites.filter((s) => s.kind === 'ruin');
const pileN = (id: number) => ruinPiles.filter((p) => p.siteId === id).length;
const nearRuin = ruinSites.slice().sort((a, b) => Math.hypot(a.x - g.world.vx, a.y - g.world.vy) - Math.hypot(b.x - g.world.vx, b.y - g.world.vy))[0];
check('瓦礫が廃村ごとに置かれている', ruinSites.every((s) => pileN(s.id) >= 6 && pileN(s.id) <= 15) && pileN(nearRuin.id) >= PILES_PER_RUIN, ruinSites.map((s) => pileN(s.id)).join('・'));

// 1. 廃村へ。番人が出る。
const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
g.clock.t = 20;
teleport(ruin.x - ruin.r - 60, ruin.y);
run(1);
const guards = () => g.undead.filter((u) => u.leash === ruin.id && u.deadT <= 0 && u.kind !== 'altarlord');
check('昼の廃村に番人がいる', guards().length >= 2, `${guards().length} 体`);
// 番人を片付ける。
run(60, () => { guardKnight(); return fight()(); }, () => guards().length === 0);
check('番人を倒せる', guards().length === 0, guards().map((u) => `${u.kind}:${Math.round(u.hp)}@${Math.round(Math.hypot(u.x - g.knight.x, u.y - g.knight.y))}`).join(' '));
// 番人を追ううちに祭壇の主を起こしていたら、いったん下がったことにする。
teleport(ruin.x - ruin.r - 40, ruin.y);
g.undead = g.undead.filter((u) => u.kind !== 'altarlord');

// 2. 瓦礫を漁る。
const myPiles = g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id);
for (const { p, i } of myPiles.slice(0, 4)) {
  settle();
  teleport(p.x, p.y + 6);
  const why = Ex.startSalvage(g, i);
  if (why) { console.log('  ', why); break; }
  const before = Ex.carried(g);
  run(Ex.SALVAGE_TIME + 0.5, () => { guardKnight(); return null; });
  if (Ex.carried(g) === before) console.log('    漁れなかった', i, '祭壇まで', Math.round(Math.hypot(p.x - ruin.altarX, p.y - ruin.altarY)), '主', g.undead.filter((u) => u.kind === 'altarlord').map((u) => `${Math.round(u.x)},${Math.round(u.y)} 騎士まで${Math.round(Math.hypot(u.x - g.knight.x, u.y - g.knight.y))}`).join(' '), '騎士の動き', g.knight.action, '近くの敵', g.undead.filter((u) => u.deadT <= 0 && Math.hypot(u.x - p.x, u.y - p.y) < 60).map((u) => u.kind).join(','));
}
check('鉄を運べる（上限まで）', Ex.carried(g) === Ex.CARRY_MAX, `運んでいる鉄 ${Ex.carried(g)}`);
check('上限なら漁れない', Ex.startSalvage(g, myPiles[5].i) != null);
check('漁った瓦礫の鉄が減る', g.piles[myPiles[0].i] === 0 && g.piles[myPiles[3].i] === IRON_PER_PILE - 1);

// 3. 昼に倒れる → 落とす → 夕方に目覚める。
const fallX = g.knight.x, fallY = g.knight.y;
g.knight.hp = 1;
const ghost = g.spawnUndead('zombie', fallX + 10, fallY, ruin.id);
ghost.leash = ruin.id;
run(10, () => null, () => g.knight.dead);
check('倒れた', g.knight.dead);
check('運んでいた鉄を落とした', Ex.carried(g) === 0 && g.drops.length === 1 && g.drops[0].amt === Ex.CARRY_MAX);
check('昼に倒れたと覚えている', g.knight.downByDay);
g.undead = g.undead.filter((u) => u !== ghost);
run(dayLen(g.clock.day) + 5, () => null, () => !g.knight.dead);
check('夕方に聖堂で目覚めた', !g.knight.dead && g.night, `時刻 ${g.timeText()}`);

// 4. 拾いに戻って、持ち帰る。
const drop = g.drops[0];
teleport(drop.x, drop.y);
const msg = Ex.pickDrop(g, drop.id);
check('落とした鉄を拾える', Ex.carried(g) === Ex.CARRY_MAX && g.drops.length === 0, msg);
const ironBefore = g.home.stock.iron;
teleport(g.world.vx, g.world.vy + 30);
run(0.5);
check('柵の内側で蓄えに納める', g.home.stock.iron === ironBefore + Ex.CARRY_MAX && Ex.carried(g) === 0, `鉄 ${g.home.stock.iron}`);

// 夜を越す（騎士は聖堂のそばで守られる）。
run(400, () => { guardKnight(); return null; }, () => !g.night);
check('夜が明けた（番人は日の光でも崩れない）', !g.night);

// 5. 鍛冶場を建てる → 鍛冶屋が決まる。
g.home.stock.wood += 200; g.home.stock.stone += 120; g.home.stock.iron += 80; g.home.stock.food += 60;
g.home.priority = 'smithy';
run(300, () => { guardKnight(); return null; }, () => !!Ex.smithy(g, g.home));
const sm = Ex.smithy(g, g.home);
check('鍛冶場が建った', !!sm, sm ? `段階 ${sm.tier}` : '');
check('鍛冶屋がいる', Ex.hasBlacksmith(g, g.home), g.living.map((r) => `${r.name}:${r.job}`).join(' '));

// 6. 鉄の剣を頼む → 打ち上がる。
check('鉄の剣を頼める', Ex.forgeBlocker(g, g.home, 'sword', 1) == null, Ex.forgeBlocker(g, g.home, 'sword', 1) ?? '');
check('鎖帷子は一段目では頼めない', Ex.forgeBlocker(g, g.home, 'armor', 1) != null, Ex.forgeBlocker(g, g.home, 'armor', 1) ?? '');
if (Ex.forgeBlocker(g, g.home, 'sword', 1) == null) Ex.orderForge(g, g.home, 'sword', 1);
const forged = run(900, () => { guardKnight(); return null; }, () => g.knight.gear.sword === 1);
check('鉄の剣が打ち上がった', forged, `${g.timeText()}`);

// 7. 増築（二段目・三段目）。
for (const to of [2, 3]) {
  g.home.priority = 'smithy';
  const ok = run(900, () => { guardKnight(); return null; }, () => Ex.smithyTier(g, g.home) >= to);
  if (!ok) { const c = g.living.find((r) => r.job === 'carpenter')!; const ch = g.chapel!; console.log('   大工', Math.round(c.x), Math.round(c.y), c.state, c.inside, JSON.stringify(c.task), 'path', c.path.length, 'fail', c.pathFail, '聖堂扉', Math.round(ch.doorX), Math.round(ch.doorY), '満腹', Math.round(c.satiety), '足元', g.world.nav[g.world.cellOf(c.x, c.y)], '持ち主', g.building(g.world.navOwner[g.world.cellOf(c.x, c.y)])?.type, '村', Math.round(g.world.vx), Math.round(g.world.vy), '騎士', Math.round(g.knight.x), Math.round(g.knight.y)); }
  if (!ok) console.log('   ', g.living.map((r) => `${r.name}:${r.job}:${r.task?.kind ?? '-'}`).join(' '), '優先', g.home.priority, '増築', JSON.stringify(Ex.smithy(g, g.home)?.upgrade), '建設中', g.bOf(g.home).filter((b) => b.progress < 1).map((b) => b.type).join(','), '妨げ', priorityBlocker(g, g.home, 'smithy'), '払える', canAfford(g, g.home, 'smithy'), JSON.stringify(g.home.stock), '傷んだ', g.buildings.filter((b) => b.progress >= 1 && (b.broken || b.hp < b.maxHp * 0.75) && b.maxHp < 9000).map((b) => b.type).join(','));
  check(`鍛冶場が${to}段目になった`, ok, `${g.timeText()}　鉄 ${g.home.stock.iron}　石 ${Math.floor(g.home.stock.stone)}`);
}
check('三段目で長剣を頼める', Ex.forgeBlocker(g, g.home, 'sword', 2) == null || Ex.forgeBlocker(g, g.home, 'sword', 2) === 'いま打っている物がある', Ex.forgeBlocker(g, g.home, 'sword', 2) ?? '');

// 8. 祭壇の主 → 祭壇を壊す → 浄化。
while (g.night) run(5, () => { guardKnight(); return null; });
g.clock.t = Math.max(g.clock.t, 15);
const site = ruin;
teleport(site.altarX, site.altarY + Ex.LORD_WAKE + 10);
run(0.2);
run(3, () => ({ mx: 0, my: -1, aimX: site.altarX, aimY: site.altarY, attack: false, block: false, dodge: false, swap: false }), () => !!Ex.lordOf(g, site.id));
const lord = Ex.lordOf(g, site.id);
check('祭壇に近づくと祭壇の主が現れる', !!lord, lord ? `体力 ${lord.maxHp}（強さ ${(lord.power ?? 1).toFixed(2)}）` : '');
let summoned = false;
const killed = run(240, () => {
  guardKnight();
  if (lord?.summoned) summoned = true;
  return fight(() => (lord && lord.deadT <= 0 ? lord : null))();
}, () => !Ex.lordOf(g, site.id));
check('祭壇の主を倒せる', killed);
run(60, () => { guardKnight(); return fight()(); }, () => !g.undead.some((u) => u.leash === site.id && u.deadT <= 0 && u.burnT <= 0));
check('体力が半分で配下を呼んだ', summoned);
check('倒した日は祭壇を壊せる', Ex.canBreakAltar(g, site));
const spawnable = g.world.sites.filter((s) => !s.purified).length;
settle();
teleport(site.altarX, site.altarY + 20);
Ex.startBreakAltar(g, site);
run(Ex.ALTAR_TIME + 0.5, () => { guardKnight(); return null; });
check('祭壇を壊すと浄化される', site.purified);
check('浄化した場所の番人は消える', g.undead.every((u) => u.leash !== site.id || u.deadT > 0 || u.burnT > 0));
check('湧く場所が減った', g.world.sites.filter((s) => !s.purified).length === spawnable - 1);

// 9. 住民の回収と畑（数日流す）。
teleport(g.world.vx, g.world.vy + 30);
const before = { ...g.siteState[site.id] };
const day0 = g.clock.day;
let salvaging = false;
while (g.clock.day < day0 + 3 && !g.fallen) {
  run(5, () => { guardKnight(); return null; });
  if (g.residents.some((r) => r.alive && r.task?.kind === 'salvage')) salvaging = true;
}
const after = g.siteState[site.id];
check('住民が浄化した場所へ回収に行く', salvaging);
check('浄化した場所の資材が減る', after.wood + after.stone < before.wood + before.stone, `木 ${before.wood}→${after.wood}・石 ${before.stone}→${after.stone}`);
const outside = g.buildings.filter((b) => Ex.isOutsideFarm(g, b));
check('浄化した場所に畑が作られる', outside.length > 0, `${outside.length} 面（完成 ${outside.filter((b) => b.progress >= 1).length}）`);

// 10. 保存と読み込み。
const save = JSON.parse(JSON.stringify(g.save()));
const g2 = new Game(save.seed, save);
check('保存して読み込める', g2.world.sites[site.id].purified && g2.knight.gear.sword === g.knight.gear.sword && g2.piles[myPiles[0].i] === 0 && Ex.smithyTier(g2, g2.home) === Ex.smithyTier(g, g.home));

console.log(`--- 年代記（抜粋） ---`);
for (const e of g.chronicle.slice(-12)) console.log(`${e.day}日目 ${e.text}`);
console.log(`建物：${[...new Set(g.buildings.filter((b) => b.progress >= 1).map((b) => BUILD_DEFS[b.type].name))].join('・')}`);
console.log(`${fails === 0 ? 'すべて通った' : `${fails} 件が通らなかった`}　処理時間 ${Date.now() - t0}ms`);
process.exitCode = fails ? 1 : 0;
