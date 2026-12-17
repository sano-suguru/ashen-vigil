// 予告編の下見：世界の場所・集落・聖都・濃い野を書き出す。先に npm run dev。node tools/trailer/survey.mjs
import { chromium } from 'playwright';
const SEED = Number(process.env.SEED || 12345);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 800, height: 450 } });
await p.goto(`http://localhost:5173/?seed=${SEED}&birth=knight`);
await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 90000 });
const info = await p.evaluate(async () => {
  const g = window.__av.game, w = g.world;
  const W = await import('/src/game/wander.ts');
  const { WORLD_W, WORLD_H } = await import('/src/game/constants.ts');
  const M = await import('/src/game/miasma.ts');
  const r0 = (v) => Math.round(v);
  const sites = w.sites.map((s) => `${s.id} ${s.kind}${s.special ? '/' + s.special : ''} ${s.name} (${r0(s.x)},${r0(s.y)}) r${r0(s.r)} m${r0(M.miasma ? M.miasma(g, s) : -1)}`);
  const sets = g.settlements.map((s) => `${s.id} ${s.name} (${r0(s.x)},${r0(s.y)})${s.fallen ? ' 落' : ''}${s.id === g.home.id ? ' ◆家' : ''} 建${g.bOf(s).length}`);
  const cells = [];
  for (let y = 100; y < WORLD_H; y += 200) for (let x = 100; x < WORLD_W; x += 200) { const v = W.wildAt(g, x, y); if (v > 0.3) cells.push([v, x, y]); }
  cells.sort((a, b) => b[0] - a[0]);
  const stone = w.bridges.filter((b) => b.kind === 'stone').map((b) => `${r0(b.x)},${r0(b.y)} wild${W.wildAt(g, b.x, b.y).toFixed(2)}`);
  const road = [];
  for (const rd of w.oldRoads) for (let i = 0; i < rd.length; i += 4) { const q = rd[i], v = W.wildAt(g, q.x, q.y); if (v > 0.6) road.push([v, r0(q.x), r0(q.y)]); }
  road.sort((a, b) => b[0] - a[0]);
  return { stone, road: road.slice(0, 12).map((c) => `${c[0].toFixed(2)} (${c[1]},${c[2]})`), size: [WORLD_W, WORLD_H], holy: w.holy && { x: r0(w.holy.x), y: r0(w.holy.y), name: w.holy.name }, home: [r0(g.home.x), r0(g.home.y)], vxy: [r0(w.vx), r0(w.vy)], sites, sets, wild: cells.slice(0, 15).map((c) => `${c[0].toFixed(2)} (${c[1]},${c[2]})`) };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
