// 坂（崖のない等高線。見た目の高さは CliffMap.lift）に開いた集落と、坂に建った物を数える。
// 使い方：npm run sim:slope -- [年数] [シード...]（省略時は 6 年・シード 1〜8）
//   集落ごとの「輪の中の高さの差」と、年を流した後の建物の足元の高さの差を、種類ごとに数える。通る・通らないはない。
import { Game } from '../../src/game/game';
import * as Flow from '../../src/game/flow';
import { RING_RADII } from '../../src/game/constants';
import { isWall } from '../../src/game/buildings';
import { BIOME_NAMES } from '../../src/world/terrain';
import { gameOpts } from './opts';

const years = Number(process.argv[2] ?? 6);
const seeds = process.argv.slice(3).map(Number);
if (!seeds.length) seeds.push(1, 2, 3, 4, 5, 6, 7, 8);
/** 足元の高さの差がこれを超える物を「坂の上」と数える。 */
const STEP = 10;

/** 回した四角（中心・幅・奥行き・向き）の上を 6 おきに測った、見た目の高さの差。 */
function footRise(g: Game, x: number, y: number, w: number, d: number, rot: number): number {
  const c = Math.cos(rot), s = Math.sin(rot);
  let lo = Infinity, hi = -Infinity;
  for (let ly = -d / 2; ly <= d / 2 + 0.01; ly += Math.max(1, Math.min(6, d / 2)))
    for (let lx = -w / 2; lx <= w / 2 + 0.01; lx += Math.max(1, Math.min(6, w / 2))) {
      const h = g.world.cliffs.lift(x + c * lx - s * ly, y + s * lx + c * ly);
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
  return hi - lo;
}

/** 円（中心・半径）の中の見た目の高さの差。 */
function ringRise(g: Game, x: number, y: number, r: number): number {
  let lo = Infinity, hi = -Infinity;
  for (let dy = -r; dy <= r; dy += 10)
    for (let dx = -r; dx <= r; dx += 10) {
      if (dx * dx + dy * dy > r * r) continue;
      const h = g.world.cliffs.lift(x + dx, y + dy);
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
  return hi - lo;
}

const onRuin = (g: Game, x: number, y: number) => g.world.sites.some((st) => st.kind === 'ruin' && Math.hypot(st.x - x, st.y - y) < 5);

const total = new Map<string, [number, number]>();
let setN = 0, setSloped = 0, setLate = 0, setLateSloped = 0, setRuin = 0, setRuinSloped = 0;
for (const seed of seeds) {
  const g = new Game(seed, undefined, gameOpts);
  const first = new Set(g.settlements.map((s) => s.id));
  const startLine = g.settlements.map((s) => `${s.name}(${BIOME_NAMES[s.biome]})${Math.round(ringRise(g, s.x, s.y, RING_RADII[0]))}`).join(' ');
  for (let y = 0; y < years; y++) { g.life.flowDay = -99; Flow.run(g, 1); }
  const per = new Map<string, [number, number]>();
  for (const b of g.buildings) {
    const r = footRise(g, b.x, b.y, b.w, b.d, b.rot);
    const k = isWall(b.type) || b.type === 'fencestep' ? '石壁と柵' : b.type;
    for (const m of [per, total]) { const v = m.get(k) ?? [0, 0]; v[1]++; if (r > STEP) v[0]++; m.set(k, v); }
  }
  for (const s of g.settlements) {
    const r = ringRise(g, s.x, s.y, RING_RADII[0]);
    setN++; if (r > STEP) setSloped++;
    // 浄化した廃村に開き直した集落は、場所が廃村で決まっている。空いた土地に開いた集落と分けて数える。
    if (first.has(s.id)) continue;
    if (onRuin(g, s.x, s.y)) { setRuin++; if (r > STEP) setRuinSloped++; } else { setLate++; if (r > STEP) setLateSloped++; }
  }
  const late = g.settlements.filter((s) => !first.has(s.id));
  console.log(`■ シード ${seed}  始まり：${startLine}  後から開いた（廃＝廃村に開き直した）${late.length}（${late.map((s) => `${onRuin(g, s.x, s.y) ? '廃' : ''}${BIOME_NAMES[s.biome]}${Math.round(ringRise(g, s.x, s.y, RING_RADII[0]))}`).join(' ')}）  生きている集落 ${g.settlements.filter((s) => !s.fallen).length}`);
  console.log('   ' + [...per].map(([k, [a, n]]) => `${k} ${a}/${n}`).join('  '));
}
console.log(`\n合計（${years} 年・${seeds.length} シード。足元の差が ${STEP} を超える物 / 全部）`);
console.log('   ' + [...total].sort((a, b) => b[1][1] - a[1][1]).map(([k, [a, n]]) => `${k} ${a}/${n}`).join('  '));
console.log(`   集落（最初の輪の中の差が ${STEP} を超える）${setSloped}/${setN}　うち後から空いた土地に開いた ${setLateSloped}/${setLate}・廃村に開き直した ${setRuinSloped}/${setRuin}`);
