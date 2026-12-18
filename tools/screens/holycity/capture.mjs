// 聖都の試作を撮る。node capture.mjs <半径> [--light] [--seed=N] [撮る番号…]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const R = Number(process.argv[2] || 500);
const LIGHT = process.argv.includes('--light');
const ONLY = process.argv.filter((a) => /^[0-9a-z]$/.test(a));
const SEED = Number(process.argv.find((a) => a.startsWith('--seed='))?.slice(7) ?? 9);
const OUT = path.join(import.meta.dirname, '..', 'out', 'holycity'); // 先に npm run dev
fs.mkdirSync(OUT, { recursive: true });
const VW = 1600, VH = 900;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: LIGHT ? 1 : 2 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:5173/?seed=12345&birth=knight');
await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 60000 });
await p.waitForTimeout(800);
const info = await p.evaluate(async ([R, SEED]) => {
  const { game: g } = window.__av;
  const dev = await import('/src/dev/holycity.ts');
  while (g.clock.t < 185) g.update(1 / 30, null);
  g.weather = 'clear'; g.banner = null;
  const plan = dev.placeHolyCity(g, R, undefined, SEED);
  window.__plan = plan;
  for (const gt of plan.gates) g.world.clearAround(gt.x + (gt.x - plan.cx) / R * 120, gt.y + (gt.y - plan.cy) / R * 120, 140, true);
  g.update(1 / 30, null);
  window.__upd = g.update; g.update = () => {};
  window.__av.renderer.cam.update = () => {};
  const n = {};
  for (const pc of plan.pieces) n[pc.type] = (n[pc.type] || 0) + 1;
  return { cx: plan.cx, cy: plan.cy, gap: plan.gap, n, home: [g.home.x, g.home.y] };
}, [R, SEED]);
console.log(JSON.stringify(info));
const tag = `r${R}`;
async function view(name, fn, wait = 2500, arg) {
  if (ONLY.length && !ONLY.includes(name[0])) return;
  await p.evaluate(fn, arg);
  await p.waitForTimeout(wait);
  await p.screenshot({ path: path.join(OUT, `${tag}_${name}.png`) });
}
/** 型 type の k 番目の物に、戸口の側から寄って撮る（下の町の家・祠・火刑台を間近に）。 */
async function closeUp(name, type, k = 0, frame = 0.14) {
  await view(name, ([type, k, frame]) => {
    const { game: g, renderer: r } = window.__av; const pl = window.__plan;
    const list = pl.pieces.filter((q) => q.type === type);
    const q = list[Math.min(k, list.length - 1)];
    if (!q) return;
    // 戸口（モデルの南）の側から見る。
    const door = q.rot + Math.PI / 2;
    const ri = ((Math.round((Math.PI / 2 - door) / (Math.PI / 4)) % 8) + 8) % 8;
    g.body.x = q.x + Math.cos(door) * 40; g.body.y = q.y + Math.sin(door) * 40; g.body.facing = door + Math.PI;
    r.cam.frame = frame; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
    r.cam.x = q.x; r.cam.y = q.y;
  }, 3000, [type, k, frame]);
}
// 1. 本門の外から（標準の寄せ）
await view('1_gate', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan, gt = pl.gates[0];
  const oa = Math.atan2(gt.y - pl.cy, gt.x - pl.cx);
  const x = gt.x + Math.cos(oa) * 80, y = gt.y + Math.sin(oa) * 80;
  g.body.x = x; g.body.y = y; g.body.facing = oa + Math.PI;
  const ri = ((Math.round((Math.PI / 2 - oa) / (Math.PI / 4)) % 8) + 8) % 8;
  r.cam.frame = 0.085; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.x = gt.x - Math.cos(oa) * 40; r.cam.y = gt.y - Math.sin(oa) * 40;
});
// 0. 聖域の台（昼、広場の側から斜めに。台の縁と大階段が見える寄せ）
await view('0_terrace', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const cat = pl.pieces.find((q) => q.type === 'cathedral');
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const ri = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 9) % 8;
  g.body.x = pl.plaza.x; g.body.y = pl.plaza.y; g.body.facing = main + Math.PI;
  r.cam.frame = 0.045; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.x = pl.precinct.x + Math.cos(main) * pl.precinct.r * 0.55; r.cam.y = pl.precinct.y + Math.sin(main) * pl.precinct.r * 0.55;
}, 4000);
// 2. 大聖堂の前の広場
await view('2_plaza', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const cat = pl.pieces.find((q) => q.type === 'cathedral');
  const x = (pl.plaza.x + cat.x) / 2, y = (pl.plaza.y + cat.y) / 2;
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const ri = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 8) % 8;
  const bx = pl.plaza.x, by = pl.plaza.y; // 主人公は広場から見上げる
  g.body.x = bx; g.body.y = by; g.body.facing = main + Math.PI;
  r.cam.frame = 0.075; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4; r.cam.x = cat.x + Math.cos(main) * 20; r.cam.y = cat.y + Math.sin(main) * 20;
});
// 6. 市の広場（環状の通りに沿って横から。手前に聖域の塔も市壁も来ない向き）
await view('6_market', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const mk = pl.squares[1], h = pl.pieces.find((q) => q.type === 'markethall');
  const toQ = Math.atan2(pl.precinct.y - mk.y, pl.precinct.x - mk.x);
  // 館が画面の奥に来る向き（館がなければ通りに沿う向き）
  const a = toQ + Math.PI / 2; // 通りに沿う向き（館は h、なくても撮れる）
  void h;
  const ri = ((Math.round((Math.PI / 2 - a) / (Math.PI / 4)) % 8) + 8) % 8;
  g.body.x = mk.x + Math.cos(a) * 30; g.body.y = mk.y + Math.sin(a) * 30;
  r.cam.frame = 0.08; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.x = mk.x + Math.cos(a) * 20; r.cam.y = mk.y + Math.sin(a) * 20;
});
// 7. 参道（聖人の像と町家の並び）
await view('7_street', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const s = pl.avenue[1], mx = (s.ax * 0.6 + s.bx * 0.4), my = (s.ay * 0.6 + s.by * 0.4);
  const a = Math.atan2(s.by - s.ay, s.bx - s.ax);
  const ri = ((Math.round((Math.PI / 2 - a + Math.PI / 4) / (Math.PI / 4)) % 8) + 8) % 8;
  g.body.x = mx; g.body.y = my;
  r.cam.frame = 0.095; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4; r.cam.x = mx; r.cam.y = my;
});
// 3. 都の全体（引いて）
await view('3_whole', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const cat = pl.pieces.find((q) => q.type === 'cathedral');
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const ri = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 8) % 8;
  g.body.x = pl.cx + Math.cos(main) * (pl.R + 400); g.body.y = pl.cy + Math.sin(main) * (pl.R + 400); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.frame = 0.09 * (900 / ((2 * pl.R + 260) * 0.72)) * 0.3; r.cam.fit(innerHeight); r.cam.x = pl.cx; r.cam.y = pl.cy;
}, 6000);
// 8. 夜：聖域の門の前から（灯るのは大聖堂と篝火だけ）
await view('8_night', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  const cat = pl.pieces.find((q) => q.type === 'cathedral');
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const ri = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 8) % 8;
  g.clock.t = 420; g.night = true;
  g.body.x = pl.plaza.x; g.body.y = pl.plaza.y; g.body.facing = main + Math.PI;
  r.cam.frame = 0.06; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.x = cat.x + Math.cos(main) * 60; r.cam.y = cat.y + Math.sin(main) * 60;
}, 4000);
// 9. 破れ目と焼けた区画
await view('9_breach', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  g.clock.t = 190; g.night = false;
  const a = Math.atan2(pl.breach.y - pl.cy, pl.breach.x - pl.cx);
  const ri = ((Math.round((Math.PI / 2 - a) / (Math.PI / 4)) % 8) + 8) % 8;
  g.body.x = pl.cx + Math.cos(a) * (pl.R + 300); g.body.y = pl.cy + Math.sin(a) * (pl.R + 300);
  r.cam.frame = 0.06; r.cam.fit(innerHeight); r.cam.rotIndex = ri; r.cam.angle = ri * Math.PI / 4;
  r.cam.x = pl.breach.x * 0.8 + pl.cx * 0.2; r.cam.y = pl.breach.y * 0.8 + pl.cy * 0.2;
}, 4000);
// 4. 比べる：同じ寄せで始まりの集落
await view('4_village_same_scale', () => {
  const { game: g, renderer: r } = window.__av; const pl = window.__plan;
  // いちばん建物の多い集落（育った集落）を、聖都と同じ寄せで。
  const cnt = (s) => g.buildings.filter((b) => b.sid === s.id).length;
  const v = g.settlements.filter((s) => s.id !== pl.sid && !s.fallen).sort((a, b) => cnt(b) - cnt(a))[0];
  g.body.x = v.x; g.body.y = v.y; r.cam.rotIndex = 0; r.cam.angle = 0;
  r.cam.frame = 0.09 * (900 / ((2 * pl.R + 260) * 0.72)) * 0.21; r.cam.fit(innerHeight); r.cam.x = v.x; r.cam.y = v.y - 60;
}, 6000);
await closeUp('a_house', 'townhouse', 6, 0.14);
await closeUp('b_shrine', 'wayshrine', 0, 0.2);
await closeUp('c_pyre', 'pyre', 0, 0.2);
await closeUp('d_pyre', 'pyre', 1, 0.2);
await closeUp('e_gibbet', 'gibbet', 1, 0.16);
// 5. 世界全体での占め方（地面の種類を 1 マス 1 点で）
const png = await p.evaluate(() => {
  const { game: g } = window.__av; const w = g.world, pl = window.__plan;
  const GW = 768, GH = 384, k = 2;
  const c = document.createElement('canvas'); c.width = GW * k; c.height = GH * k;
  const x = c.getContext('2d');
  const col = { 0: '#5f6b45', 1: '#8a7f68', 2: '#3d4a30', 3: '#3a5568', 4: '#55504a', 5: '#6b5d4b', 6: '#7a6a52', 7: '#4f6a78', 8: '#7a6a52', 9: '#4d5540', 10: '#6b6358', 11: '#77746d', 12: '#5e5648', 13: '#8b8a52' };
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { x.fillStyle = col[w.ground[gx + gy * GW]] || '#555'; x.fillRect(gx * k, gy * k, k, k); }
  const s = (GW * k) / 6144;
  x.lineWidth = 3;
  for (const st of g.settlements) {
    if (st.id === pl.sid) continue;
    x.strokeStyle = st.fallen ? '#a33' : '#fff'; x.beginPath(); x.arc(st.x * s, st.y * s, 330 * s, 0, 7); x.stroke();
  }
  for (const site of w.sites) { x.strokeStyle = '#c77'; x.lineWidth = 2; x.beginPath(); x.arc(site.x * s, site.y * s, site.r * s, 0, 7); x.stroke(); }
  x.strokeStyle = '#ffd24a'; x.lineWidth = 5; x.beginPath();
  pl.wall.forEach((q, i) => (i ? x.lineTo(q.x * s, q.y * s) : x.moveTo(q.x * s, q.y * s))); x.closePath(); x.stroke();
  x.font = '28px sans-serif'; x.fillStyle = '#ffd24a'; x.fillText('聖都', pl.cx * s - 28, pl.cy * s + 10);
  x.fillStyle = '#fff'; x.fillText('白い輪＝集落の柵（最大）  赤＝廃村・墓所など  黄＝聖都の市壁', 20, GH * k - 20);
  return c.toDataURL('image/png').split(',')[1];
});
fs.writeFileSync(path.join(OUT, `${tag}_5_worldmap.png`), Buffer.from(png, 'base64'));
console.log(errs.join('\n') || 'no errors');
await b.close();
