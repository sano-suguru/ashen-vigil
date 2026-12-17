// ゲームの進行の 1 歩（Game.update 1 回）ずつの時間を測り、重い歩を並べる。npm run sim:frames -- <シード> <日数> [fight|walk] [--hz=60] [--ms=8]
//   fight：主人公は自分の集落に近い敵へ向かって斬るだけ（npm run sim と同じ自動操作）。
//   walk ：夜ごとに、主人公を自分の集落にいちばん近いほかの集落へ歩かせ、次の夜は家へ戻す（昼は立っているだけ）。
//          夜に詳しさが切り替わる時の負荷（数字の襲撃が屍者になる・フローフィールドを計算し始める）を出す。
//   --hz：1 秒を何歩で進めるか（省略時はブラウザと同じ 60。npm run sim は 30）。
//   --ms：重いとみなす 1 歩の時間（省略時は 8ms）。
// 同じ流れを 2 回流し、2 回とも --ms を超えた歩だけを数える（このマシンの揺れで一度だけ重かった歩を外す）。
// 歩ごとに、ゲームの各仕組みの時間（開発時の ?prof と同じ区切り。Game.timing）の重い順も出す。2 回のうち軽かった方の値。
// 最後の「終わりの状態」は、生き残り・討った数・屍者と住民の位置・乱数から作った値で、前後を比べて成り行きが変わっていないかを見る。
// 時間はマシンと、その時の揺れで変わるので、合否は判定しない。前後を比べる時は同じマシンで続けて流す。
import { Game } from '../../src/game/game';
import { gameOpts } from './opts';
import type { BodyInput } from '../../src/game/body';
import { Rng } from '../../src/core/rng';
import { dayLen } from '../../src/game/time';

const flag = (name: string, def: number): number => {
  const i = process.argv.findIndex((a) => a.startsWith(`--${name}=`));
  if (i < 0) return def;
  const v = Number(process.argv.splice(i, 1)[0].slice(name.length + 3));
  if (!Number.isFinite(v) || v <= 0) {
    console.error(`--${name} は 0 より大きい数`);
    process.exit(1);
  }
  return v;
};
const hz = flag('hz', 60);
const limit = flag('ms', 8);
const seed = Number(process.argv[2] ?? 42);
const days = Number(process.argv[3] ?? 8);
if (!Number.isInteger(seed) || !Number.isInteger(days) || days < 1) {
  console.error('使い方：npm run sim:frames -- <シード（整数）> <日数（1 以上）> [fight|walk] [--hz=60] [--ms=8]');
  process.exit(1);
}
const mode = process.argv[4] ?? 'fight';
if (mode !== 'fight' && mode !== 'walk') {
  console.error(`操作は fight か walk（${mode} は知らない）`);
  process.exit(1);
}
const step = 1 / hz;

/** 1 歩の時間と、区切りごとの時間。 */
interface Heavy { ms: number; day: number; t: number; night: boolean; parts: [string, number][] }

/** 1 回流して、--ms を超えた歩（歩の番号ごと）と、全部の歩の時間と、終わりの状態を返す。 */
function runOnce(): { heavy: Map<number, Heavy>; times: Float64Array; end: string } {
  const g = new Game(seed, undefined, gameOpts);
  // Game.timing にコールバックを差し込んで、区切りごとの時間を取る（計測の仕組みはそのまま）。
  let last = 0;
  const parts: [string, number][] = [];
  g.timing = {
    begin() { parts.length = 0; last = performance.now(); },
    mark(name: string) { const now = performance.now(); parts.push([name, now - last]); last = now; },
  };
  /** 自動操作の乱数。ゲームの g.rng とは別のシードから作り、成り行きを変えずに毎回同じ操作にする（npm run sim と同じ）。 */
  const pilot = new Rng(seed ^ 0x5eed);
  const fight = (): BodyInput | null => {
    const k = g.body;
    if (k.dead) return null;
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
  };
  let nights = 0, wasNight = false;
  let goal: { x: number; y: number } | null = null;
  const walk = (): BodyInput | null => {
    if (g.night && !wasNight) {
      nights++;
      const h = g.home;
      const near = g.settlements.filter((s) => !s.fallen && s !== h).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
      goal = nights % 2 === 1 && near ? near : h;
    }
    wasNight = g.night;
    // 夕暮れから少し経ってから歩き出す（襲撃が始まってから切り替える）。
    if (!g.night || !goal || g.body.dead || g.clock.t - dayLen(g.cal, g.clock.day) <= 20) return null;
    const dx = goal.x - g.body.x, dy = goal.y + 40 - g.body.y, l = Math.hypot(dx, dy);
    return { mx: l > 20 ? dx / l : 0, my: l > 20 ? dy / l : 0, aimX: g.body.x, aimY: g.body.y + 1, attack: false, block: false, dodge: false, swap: false };
  };
  const heavy = new Map<number, Heavy>();
  const times: number[] = [];
  let n = 0;
  while (g.clock.day <= days) {
    const input = mode === 'fight' ? fight() : walk();
    const t0 = performance.now();
    g.update(step, input);
    const ms = performance.now() - t0;
    n++;
    times.push(ms);
    if (ms > limit) {
      const out = parts.map(([k, v]) => [k, v] as [string, number]);
      const inMarks = out.reduce((a, [, v]) => a + v, 0);
      if (ms - inMarks > 0.5) out.push(['区切りの外', ms - inMarks]);
      heavy.set(n, { ms, day: g.clock.day, t: g.clock.t, night: g.night, parts: out });
    }
  }
  let fp = 0;
  for (const u of g.undead) fp = (fp * 31 + Math.round(u.x * 100) + Math.round(u.y * 100) * 7) % 1e9;
  for (const r of g.residents) fp = (fp * 31 + Math.round(r.x * 100) + Math.round(r.y * 100) * 7 + (r.alive ? 1 : 0)) % 1e9;
  const end = `生き残り ${g.living.length}人・屍者 ${g.undead.length}体・討伐 ${g.stats.killed}・位置 ${fp}・乱数 ${g.rng.next().toFixed(12)}`;
  return { heavy, times: Float64Array.from(times), end };
}

const a = runOnce();
const b = runOnce();
console.log(`シード ${seed}・${days} 日・${mode}・1 歩 1/${hz} 秒（2 回流して、2 回とも ${limit}ms を超えた歩）`);
if (a.end !== b.end) console.log(`※ 2 回の終わりの状態が違う（前に流した覚えが残った）。歩の番号が揃わないので、数は当てにならない。\n  1 回目 ${a.end}\n  2 回目 ${b.end}`);
const both: Heavy[] = [];
const steps: number[] = [];
for (const [k, x] of a.heavy) {
  const y = b.heavy.get(k);
  if (!y) continue;
  both.push(x.ms <= y.ms ? x : y);
  steps.push(k);
}
const f1 = (v: number) => v.toFixed(1);
both.forEach((h, i) => {
  const top = [...h.parts].sort((p, q) => q[1] - p[1]).filter(([, v]) => v >= 0.5).slice(0, 3).map(([k, v]) => `${k} ${f1(v)}`).join('・');
  console.log(`  ${String(steps[i]).padStart(7)} 歩目  ${h.day}日目 t=${f1(h.t)} ${h.night ? '夜' : '昼'}  ${f1(h.ms).padStart(5)}ms  ${top}`);
});
const min = Float64Array.from(a.times, (v, i) => Math.min(v, b.times[i] ?? v)).sort();
const q = (p: number) => min[Math.min(min.length - 1, Math.floor(min.length * p))].toFixed(2);
const over = (ms: number) => both.filter((h) => h.ms > ms).length;
const marks = [...new Set([limit, 12, 16])].filter((ms) => ms >= limit).sort((x, y) => x - y).map((ms) => `>${ms}ms ${over(ms)}`).join('・');
// 最大は、歩ごとに 2 回のうち軽かった方の時間の最大（--ms を超えた歩がなくても出す）。
console.log(`歩 ${min.length}・中央 ${q(0.5)}ms・99% ${q(0.99)}ms・最大 ${f1(min[min.length - 1])}ms・2 回とも超えた歩 ${marks}`);
console.log(`終わりの状態：${a.end}`);
