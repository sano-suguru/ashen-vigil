// 第3段階：世界を画面なしで何日分も流し、集落が生まれる・育つ・人が行き来する・落ちる様子を日ごとに出す。
// 使い方：npm run sim:world -- [種] [日数] [fight|idle|roam|away]
//   fight：騎士は縛られた集落に近い敵へ向かって斬るだけの単純な自動操作で戦う（npm run sim と同じ）。
//   idle：騎士は縛られた集落の中に立っているだけ。
//   roam：騎士は何日かごとに別の集落へ瞬間移動する（詳しさの切り替えが何度も起きる）。
//   away：騎士は世界の隅に立ち、すべての集落を数字で進める。
import { Game } from '../../src/game/game';
import { tier } from '../../src/game/village';
import { defenseOf } from '../../src/game/life';
import type { KnightInput } from '../../src/game/knight';

/** 縛られた集落に近い敵へ向かって斬るだけの、ごく単純な騎士。 */
function autoKnight(): KnightInput | null {
  const k = g.knight;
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
    return { mx: l > 24 ? dx / l : 0, my: l > 24 ? dy / l : 0, aimX: best.x, aimY: best.y, attack: l < 32 && Math.random() < 0.08, block: false, dodge: false, swap: false };
  }
  const dx = h.x - k.x, dy = h.y + 30 - k.y, l = Math.hypot(dx, dy);
  return { mx: l > 20 ? dx / l : 0, my: l > 20 ? dy / l : 0, aimX: k.x, aimY: k.y + 1, attack: false, block: false, dodge: false, swap: false };
}

const args = process.argv.slice(2);
const seed = Number(args[0] ?? 12345);
const days = Number(args[1] ?? 30);
const mode = args[2] ?? 'fight';
const g = new Game(seed);
const t0 = Date.now();
const STEP = 1 / 20;
let lastDay = 1;
let maxDetailed = 0;
let travelersMax = 0;

function line(): void {
  const parts = g.settlements.map((s) => {
    if (s.fallen) return `${s.name}[廃村]`;
    const npc = g.npc(s.knightId);
    const k = s.id === g.boundSid ? '◆' : npc && !npc.gone ? '騎' : '';
    return `${k}${s.name}(${tier(g, s).name} ${g.rOf(s).length}人 食${Math.floor(s.stock.food)} 守${defenseOf(g, s).toFixed(0)}${g.detailed.has(s.id) ? ' 詳' : ''})`;
  });
  const trav = g.residents.filter((r) => r.alive && r.trip);
  const tk = (k: string) => trav.filter((r) => r.trip!.kind === k).length;
  console.log(`${g.clock.day}日目  ${parts.join('  ')}  旅：開拓${tk('pioneer')}・移住${tk('migrant')}・流れ者${tk('wanderer')}`);
}

if (mode === 'away') { g.knight.x = 150; g.knight.y = 150; }
line();
while (g.clock.day <= days && !g.fallen) {
  if (mode !== 'fight') g.knight.hp = g.knight.maxHp;
  g.update(STEP, autoKnight());
  maxDetailed = Math.max(maxDetailed, g.residents.filter((r) => r.alive && !r.trip && g.detailed.has(r.sid)).length);
  travelersMax = Math.max(travelersMax, g.residents.filter((r) => r.alive && r.trip).length);
  if (g.clock.day !== lastDay) {
    lastDay = g.clock.day;
    if (mode === 'roam' && g.clock.day % 3 === 0) {
      const living = g.settlements.filter((s) => !s.fallen);
      const s = living[(g.clock.day / 3) % living.length];
      g.knight.x = s.x;
      g.knight.y = s.y + 60;
    }
    line();
  }
}
console.log('--- 年代記 ---');
for (const e of g.chronicle) console.log(`${e.day}日目 ${e.text}`);
const counts = { births: g.stats.births, deaths: g.stats.deaths };
console.log(`集落 ${g.settlements.length}（生き残り ${g.settlements.filter((s) => !s.fallen).length}）　一人ずつ動かした住民の最大 ${maxDetailed}人　旅人の最大 ${travelersMax}人　生まれた ${counts.births}・死んだ ${counts.deaths}`);
console.log(`世界の終わり：${g.fallen ? '来た' : 'まだ'}　処理時間 ${Date.now() - t0}ms　保存データ ${JSON.stringify(g.save()).length}バイト`);
