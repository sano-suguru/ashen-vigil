// 鉄の流れを数える。npm run sim:iron -- <日数> <種…>
//   主人公は立っているだけ（鉄は掘らない）。世界の鉄の山がどう減り（NPC の騎士の持ち帰り）、どう増えるか（陥落の跡）を種ごとに表で出す。
//   通る・通らないはない。鉄の量や出どころ、NPC の鉄の扱いを変えた時に前後を比べる。
import { Game } from '../../src/game/game';

const days = Number(process.argv[2] ?? 60);
const seeds = (process.argv.length > 3 ? process.argv.slice(3) : ['1', '2', '3', '42', '12345']).map(Number);
const marks = [10, 20, 30, 40, 60, 90, 120].filter((d) => d <= days);
/** 主人公の集落から、この遠さまでの鉄の山を「近くの鉄」として数える。 */
const NEAR = 1500;

console.log(`| 種 | 始めの鉄 | ${marks.map((d) => `${d}日目`).join(' | ')} | 騎士が持ち帰った | 陥落で増えた | NPC の蓄え | 騎士の武具が上がった | 落ちた集落 | 近くの鉄（始め→最後） |`);
console.log(`|${'---|'.repeat(9 + marks.length)}`);
for (const seed of seeds) {
  const g = new Game(seed);
  const home = g.home;
  const sum = () => g.piles.reduce((a, b) => a + Math.max(0, b), 0);
  const near = () => g.piles.reduce((a, b, i) => {
    const p = g.world.piles[i];
    return a + (p && Math.hypot(p.x - home.x, p.y - home.y) < NEAR ? Math.max(0, b) : 0);
  }, 0);
  const gear = () => g.npcs.reduce((a, n) => a + (n.gear.sword ?? 0) + (n.gear.armor ?? 0) + (n.gear.shield ?? 0), 0);
  const start = sum(), near0 = near(), gear0 = gear();
  let len = g.piles.length, prev = start, taken = 0, added = 0, day = g.clock.day;
  const at: Record<number, number> = {};
  while (g.clock.day <= days) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp;
    g.body.dead = false;
    // 増えた山は陥落の跡、減った分は（主人公が掘らないので）NPC の騎士が持ち帰った分。
    if (g.piles.length > len) {
      const fresh = g.piles.slice(len).reduce((a, b) => a + b, 0);
      added += fresh;
      prev += fresh;
      len = g.piles.length;
    }
    const now = sum();
    if (now < prev) taken += prev - now;
    prev = now;
    if (g.clock.day !== day) {
      day = g.clock.day;
      if (marks.includes(day - 1)) at[day - 1] = now;
    }
  }
  const stock = g.settlements.filter((s) => !s.fallen && s.id !== g.homeSid).reduce((a, s) => a + s.stock.iron, 0);
  const fallen = g.settlements.filter((s) => s.fallen).length;
  console.log(`| ${seed} | ${start} | ${marks.map((d) => at[d] ?? '-').join(' | ')} | ${taken} | ${added} | ${stock} | ${gear() - gear0} | ${fallen} | ${near0}→${near()} |`);
}
