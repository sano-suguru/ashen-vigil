// 感染を数える（設計書 §20）：いくつもの種で世界を流し、一晩に何人感染し、何人治り、何人死んだかを数える。
// 使い方：npm run sim:infection -- [日数] [種...]（省略時は 20 日・種 1〜6）
//   騎士は縛られた集落の中に立っているだけ（戦わない）。感染は騎士の近くの実際の戦いと、遠くの集落の数字の夜襲の両方で起きる。
import { Game } from '../../src/game/game';
import { B_SWAMP } from '../../src/world/terrain';
import { dist } from '../../src/core/math';
import { STEP } from '../../tests/helpers/game';

const args = process.argv.slice(2).map(Number).filter((n) => Number.isFinite(n));
const days = args[0] ?? 20;
const seeds = args.length > 1 ? args.slice(1) : [1, 2, 3, 4, 5, 6];
const t0 = Date.now();

interface Row { seed: number; infected: number; maxNight: number; cured: number; delayed: number; died: number; deaths: number; popStart: number; popEnd: number; swampNear: number; homeInfected: number; homeDied: number }
const rows: Row[] = [];

for (const seed of seeds) {
  const g = new Game(seed);
  const seen = new Set<string>();
  const perDay = new Map<number, number>();
  let infected = 0, homeInfected = 0;
  const pop = () => g.residents.filter((r) => r.alive).length;
  const popStart = pop();
  const homeId = g.home.id;
  while (g.clock.day <= days && !g.fallen) {
    g.knight.hp = g.knight.maxHp;
    g.update(STEP, null);
    for (const r of g.residents) {
      if (!r.alive || r.infectedDay == null) continue;
      const key = `${r.id}:${r.infectedDay}`;
      if (seen.has(key) || seen.has(`${r.id}:${r.infectedDay - 1}`)) continue; // 一日延びた時は数えない
      seen.add(key);
      infected++;
      if (r.sid === homeId) homeInfected++;
      perDay.set(g.clock.day, (perDay.get(g.clock.day) ?? 0) + 1);
    }
  }
  const notes = g.residents.flatMap((r) => r.record.map((n) => n.text));
  const died = g.residents.filter((r) => !r.alive && r.deathCause === '感染に蝕まれた');
  rows.push({
    seed, infected, maxNight: Math.max(0, ...perDay.values()),
    cured: notes.filter((t) => t.includes('感染を治した')).length,
    delayed: notes.filter((t) => t.includes('一日遅れた')).length,
    died: died.length, deaths: g.stats.deaths, popStart, popEnd: pop(),
    swampNear: g.settlements.filter((s) => !s.fallen && g.world.terrain.biomeAround(s.x, s.y, 900) === B_SWAMP).length,
    homeInfected, homeDied: died.filter((r) => r.sid === homeId || r.restSid === homeId).length,
  });
  void dist;
}

console.log(`感染を数える（${days} 日・騎士は戦わない）`);
console.log('| 種 | 感染した | 一晩の最大 | 治った | 一日延びた | 感染で死んだ | 死者の合計 | 住民（始め→終わり） | うちプレイヤーの集落：感染・死 |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.seed} | ${r.infected} | ${r.maxNight} | ${r.cured} | ${r.delayed} | ${r.died} | ${r.deaths} | ${r.popStart}→${r.popEnd} | ${r.homeInfected}・${r.homeDied} |`);
const sum = (k: keyof Row) => rows.reduce((a, r) => a + (r[k] as number), 0);
console.log(`合計：感染 ${sum('infected')}・治った ${sum('cured')}・感染で死んだ ${sum('died')}（死者の合計 ${sum('deaths')} のうち ${Math.round((sum('died') / Math.max(1, sum('deaths'))) * 100)}%）　処理時間 ${Date.now() - t0}ms`);
