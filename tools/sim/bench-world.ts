// 世界の広さを変えた時の負荷を測る（設計の検討用）。
// 使い方：npm run bench:world（tools/sim/bench-world.mjs が、広さを変えて何度か呼ぶ）
// 第3段階から：地面は見えている所だけを焼き、アンデッドの進路は集落の周りだけを計算する。
import { Game } from '../../src/game/game';
import { Ground } from '../../src/render/ground';
import { findPath } from '../../src/world/nav';
import * as UndeadSys from '../../src/game/undead';
import * as Wander from '../../src/game/wander';
import * as Flow from '../../src/game/flow';
import { WORLD_W, WORLD_H, GRID_W, GRID_H } from '../../src/game/constants';

const t = () => performance.now();
// 型付き配列（世界の升）は heapUsed に入らないので arrayBuffers も足す。--expose-gc で掃除してから測る。
const gc = (globalThis as { gc?: () => void }).gc;
const mem = () => { gc?.(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; };
const mem0 = mem();
let a = t();
const g = new Game(12345);
const genMs = t() - a;
// 地面：主人公のまわりの一画面分（およそ 1400×900）を焼く時間と、塊の数。
a = t();
const ground = new Ground(g.world);
const k = g.body;
const noop = { setTransform() {}, drawImage() {}, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D;
ground.draw(noop, [1, 0, 0, 1, 0, 0], { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 });
const groundMs = t() - a;
const groundChunks = ground.count;
// 進路：集落一つの周りのフローフィールド。
a = t();
UndeadSys.computeFlow(g, g.home);
const flowMs = t() - a;
// 集落から世界の端近くまでの経路。
a = t();
const p = findPath(g.world, g.home.x, g.home.y + 40, WORLD_W * 0.92, WORLD_H * 0.88, -1, 2_000_000);
const pathMs = t() - a;
// 1 日分の進行（10 分 = 600 秒、1/30 秒刻み）。
a = t();
for (let i = 0; i < 600 * 30; i++) g.update(1 / 30, null);
const dayMs = t() - a;
const memMB = (mem() - mem0) / 1048576;
// 野の濃さの升を作り直す時間（場所の穢れが変わるたび・夜と昼の境ごと）。
a = t();
for (let i = 0; i < 5; i++) { Wander.invalidate(g); Wander.wildAt(g, 0, 0); }
const wildMs = (t() - a) / 5;
// 夜の濃い野に主人公を置き、1 歩（1/60 秒）の重さを測る（さまよう死者が這い出し、追ってくる）。
const g3 = new Game(12345);
while (!g3.night) g3.update(1 / 30, null);
let best = { x: g3.body.x, y: g3.body.y, w: -1 };
for (let y = 300; y < WORLD_H - 300; y += 150)
  for (let x = 300; x < WORLD_W - 300; x += 150) {
    const w = Wander.wildAt(g3, x, y);
    if (w > best.w && g3.world.nav[g3.world.cellOf(x, y)] === 0) best = { x, y, w };
  }
g3.body.x = best.x; g3.body.y = best.y;
const steps: number[] = [];
let marks: [string, number][] = [], last = 0;
g3.timing = { begin() { marks = []; last = t(); }, mark(name) { const n = t(); marks.push([name, n - last]); last = n; } };
const spikes: string[] = [];
for (let i = 0; i < 60 * 90 && g3.night; i++) {
  const t0 = t(); g3.update(1 / 60, null); const ms = t() - t0; steps.push(ms);
  if (ms > 3 && process.env.SPIKES) spikes.push(`${i}: ${ms.toFixed(1)} ` + marks.filter((m) => m[1] > 0.5).map((m) => `${m[0]} ${m[1].toFixed(1)}`).join(' '));
}
if (spikes.length) console.error(spikes.join('\n'));
steps.sort((p, q) => p - q);
const wildFrame = { median: +steps[steps.length >> 1].toFixed(2), p99: +steps[Math.floor(steps.length * 0.99)].toFixed(2), max: +steps[steps.length - 1].toFixed(1), undead: g3.undead.length };
// 保存の大きさ。
const saveKB = JSON.stringify(g.save()).length / 1024;
// 時が流れる間の 1 日の重さ（すべての集落を数字で進める）。1 日立っているだけの主人公は死んでいることがあるので、作り直した世界で流す。
// 途中で止まる（節目・申し込み）ことがあるので、進んだ日数で割る。
const g2 = new Game(12345), day0 = g2.clock.day;
a = t();
Flow.run(g2, 3);
const flowDayMs = (t() - a) / Math.max(1, g2.clock.day - day0);
console.log(JSON.stringify({
  world: `${WORLD_W}×${WORLD_H}`, grid: `${GRID_W}×${GRID_H}`, cells: GRID_W * GRID_H,
  props: g.world.props.length, sites: g.world.sites.length, settlements: g.settlements.length, wildMs: Math.round(wildMs), saveKB: Math.round(saveKB), flowDayMs: +flowDayMs.toFixed(1), wildFrame, flowDays: g2.clock.day - day0, settlementsAfter: g2.settlements.length, genMs: Math.round(genMs), groundMs: Math.round(groundMs),
  groundChunks, groundMB: Math.round((groundChunks * 256 * 256 * 4) / 1048576), flowMs: Math.round(flowMs),
  pathMs: Math.round(pathMs), pathLen: p?.length ?? null, dayMs: Math.round(dayMs), heapMB: Math.round(memMB),
}));
