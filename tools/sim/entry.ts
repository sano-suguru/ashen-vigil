// 画面なしでゲームを何日分か進め、村の様子を日ごとに出す。
// 使い方は tools/README.md を参照。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import { tier } from '../../src/game/village';
import { BUILD_DEFS } from '../../src/game/buildings';
import type { BodyInput } from '../../src/game/body';
import { Rng } from '../../src/core/rng';

const args = process.argv.slice(2);
const seed = Number(args[0] ?? 12345);
const days = Number(args[1] ?? 6);
/** fight：主人公が単純な自動操作で戦う。idle：主人公は何もしない。 */
const mode = args[2] ?? 'fight';

const g = new Game(seed, undefined, gameOpts);
/** 自動操作の乱数。ゲームの g.rng とは別のシードから作り、ゲームの成り行きを変えずに毎回同じ操作にする。 */
const pilot = new Rng(seed ^ 0x5eed);
const t0 = Date.now();
const step = 1 / 30;
let lastDay = 1;
let maxUndead = 0;

/** 村に近い敵へ向かって斬るだけの、ごく単純な主人公の自動操作。回復・防御・回避はしない。 */
function autoBody(): BodyInput | null {
  const k = g.body;
  if (mode !== 'fight' || k.dead) return null;
  let best: (typeof g.undead)[number] | null = null, bd = 1e9;
  for (const u of g.undead) {
    if (u.deadT > 0 || u.burnT > 0) continue;
    const d = Math.hypot(u.x - g.world.vx, u.y - g.world.vy);
    if (d < 340 && d < bd) { bd = d; best = u; }
  }
  if (best) {
    const dx = best.x - k.x, dy = best.y - k.y, l = Math.hypot(dx, dy);
    return { mx: l > 24 ? dx / l : 0, my: l > 24 ? dy / l : 0, aimX: best.x, aimY: best.y, attack: l < 32 && pilot.chance(0.08), block: false, dodge: false, swap: false };
  }
  const dx = g.world.vx - k.x, dy = g.world.vy + 30 - k.y, l = Math.hypot(dx, dy);
  return { mx: l > 20 ? dx / l : 0, my: l > 20 ? dy / l : 0, aimX: k.x, aimY: k.y + 1, attack: false, block: false, dodge: false, swap: false };
}

while (g.clock.day <= days) {
  g.update(step, autoBody());
  maxUndead = Math.max(maxUndead, g.undead.length);
  if (g.clock.day !== lastDay) {
    lastDay = g.clock.day;
    const built: Record<string, number> = {};
    for (const b of g.bOf(g.home)) if (b.progress >= 1) built[BUILD_DEFS[b.type].name] = (built[BUILD_DEFS[b.type].name] ?? 0) + 1;
    const stock = Object.fromEntries(Object.entries(g.home.stock).map(([k, v]) => [k, Math.floor(v)]));
    console.log(`${g.clock.day}日目  住民${g.living.length}人  ${JSON.stringify(stock)}  主人公 体力${Math.round(g.body.hp)}${g.body.dead ? '（倒れている）' : ''}  昨夜の敵 最大${maxUndead}  討伐累計${g.stats.killed}  ${tier(g, g.home).name}`);
    console.log(`  建物 ${JSON.stringify(built)}  建設中 ${g.bOf(g.home).filter((b) => b.progress < 1).map((b) => BUILD_DEFS[b.type].name).join('、') || 'なし'}`);
    console.log(`  住民 ${g.living.map((r) => `${r.name}(${r.job},${Math.floor(r.age)}歳,健康${Math.round(r.hp)},満腹${Math.round(r.satiety)})`).join(' ')}`);
    maxUndead = 0;
  }
}
console.log('--- 年代記 ---');
for (const e of g.chronicle) console.log(`${e.day}日目 ${e.text}`);
console.log(`生き残りの集落：${g.emptySince != null ? `なし（${g.emptySince}日目から）` : 'ある'}　処理時間 ${Date.now() - t0}ms　保存データ ${JSON.stringify(g.save()).length}バイト`);
