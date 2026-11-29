// 世界の広さを変えた時の重さを測る（設計の検討用）。
// 使い方：npm run bench:world（tools/sim/bench-world.mjs が、広さを変えて何度か呼ぶ）
import { Game } from '../../src/game/game';
import { Ground } from '../../src/render/ground';
import { findPath } from '../../src/world/nav';
import * as UndeadSys from '../../src/game/undead';
import { WORLD_W, WORLD_H, GRID_W, GRID_H } from '../../src/game/constants';

const t = () => performance.now();
const mem0 = process.memoryUsage().heapUsed;
let a = t();
const g = new Game(12345);
const genMs = t() - a;
a = t();
const ground = new Ground(g.world);
const groundMs = t() - a;
const groundPx = ground.chunks.length * 256 * 256;
a = t();
UndeadSys.computeFlow(g);
const flowMs = t() - a;
// 村から世界の端近くまでの経路。
a = t();
const p = findPath(g.world, g.world.vx, g.world.vy + 40, WORLD_W * 0.92, WORLD_H * 0.88, -1, 2_000_000);
const pathMs = t() - a;
// 1 日分の進行（10 分 = 600 秒、1/30 秒刻み）。
a = t();
for (let i = 0; i < 600 * 30; i++) g.update(1 / 30, null);
const dayMs = t() - a;
const memMB = (process.memoryUsage().heapUsed - mem0) / 1048576;
console.log(JSON.stringify({
  world: `${WORLD_W}×${WORLD_H}`, grid: `${GRID_W}×${GRID_H}`, cells: GRID_W * GRID_H,
  props: g.world.props.length, genMs: Math.round(genMs), groundMs: Math.round(groundMs),
  groundMB: Math.round((groundPx * 4) / 1048576), flowMs: Math.round(flowMs),
  pathMs: Math.round(pathMs), pathLen: p?.length ?? null, dayMs: Math.round(dayMs), heapMB: Math.round(memMB),
}));
