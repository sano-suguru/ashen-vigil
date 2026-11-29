// 雰囲気の見本を撮る：同じ場面を「いま」「案A（Canvas 2D）」「案B（WebGL 後処理）」で撮り、並べた画像を作る。
// 先に npm run dev を起動しておく。出力は tools/atmos/out/。並べる処理は compose.py（Pillow）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const MODES = ['off', 'a', 'b'];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`${BASE}/`);
  await p.evaluate(() => { try { localStorage.clear(); } catch {} });
  await p.reload();
  await p.waitForSelector('.howto', { timeout: 30000 });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(500);
  await p.evaluate(async () => {
    window.__mock = await import('/tools/atmos/mock.ts');
    window.__time = await import('/src/game/time.ts');
    const g = window.__av.game;
    window.__upd = g.update.bind(g);
    // 村を数日育てる（撮影用に騎士を守り、資材を足す）。
    g.stock.wood += 120; g.stock.stone += 60; g.stock.food += 40;
    let guard = 0;
    while (g.clock.day < 5 && guard++ < 200000) {
      g.update(1 / 30, null);
      g.knight.hp = 100; g.knight.dead = false;
      if (g.night) for (const u of g.undead) if (u.deadT <= 0 && Math.random() < 0.004) { u.hp = 0; u.deadT = 0.01; }
      if (g.stock.wood < 30) g.stock.wood += 1;
      if (g.stock.stone < 20) g.stock.stone += 0.5;
    }
    while (g.clock.t < 150) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
  });

  const freeze = () => p.evaluate(() => { window.__av.game.update = () => {}; });
  const thaw = () => p.evaluate(() => { window.__av.game.update = window.__upd; });

  async function scene(name, setup) {
    await thaw();
    await p.evaluate(setup);
    await freeze();
    for (const m of MODES) {
      await p.evaluate((m) => window.__mock.install(m), m);
      await p.waitForTimeout(2200);
      await p.screenshot({ path: path.join(OUT, `${name}_${m}.png`) });
    }
  }

  await scene('1_day', () => {
    const { game: g, renderer: r } = window.__av;
    g.knight.x = g.world.vx + 20; g.knight.y = g.world.vy + 60; g.knight.offhand = 'shield';
    r.cam.zoom = 2.0; r.cam.rotIndex = 1; r.cam.angle = Math.PI / 4;
  });
  await scene('2_dusk', () => {
    const { game: g, renderer: r } = window.__av;
    let n = 0;
    while (window.__time.darkness(g.clock) < 0.5 && n++ < 100000) { window.__upd(1 / 30, null); g.knight.hp = 100; }
    g.undead.length = 0; g.banner = null;
    g.knight.x = g.world.vx - 30; g.knight.y = g.world.vy + 50; g.knight.offhand = 'torch';
    r.cam.zoom = 2.4; r.cam.rotIndex = 0; r.cam.angle = 0;
  });
  await scene('3_night', () => {
    const { game: g, renderer: r } = window.__av;
    let n = 0;
    while (window.__time.darkness(g.clock) < 0.98 && n++ < 100000) { window.__upd(1 / 30, null); g.knight.hp = 100; }
    g.undead.length = 0; g.banner = null;
    g.knight.x = g.world.vx; g.knight.y = g.world.vy + 40; g.knight.offhand = 'torch';
    r.cam.zoom = 2.0; r.cam.rotIndex = 7; r.cam.angle = -Math.PI / 4;
  });
  await scene('4_raid', () => {
    const { game: g, renderer: r } = window.__av;
    const gate = g.world.gates[0];
    const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle);
    const kx = gate.x + ox * 60, ky = gate.y + oy * 60;
    g.knight.x = kx; g.knight.y = ky; g.knight.offhand = 'torch'; g.knight.hp = 64;
    g.undead.length = 0;
    const mk = (kind, d, s) => g.undead.push({ id: g.id(), kind, x: kx - ox * d - oy * s, y: ky - oy * d + ox * s, dir: 1, hp: 50, maxHp: 70, guard: kind === 'skeleton' ? 30 : 0, maxGuard: kind === 'skeleton' ? 64 : 0, staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1, anim: 1, moving: true, hurtT: 0, siteId: 0, burnT: 0, deadT: 0, stuckT: 0 });
    mk('zombie', 24, 4); mk('zombie', 34, -22); mk('skeleton', 44, 20); mk('zombie', 62, -6); mk('zombie', 80, 26); mk('wraith', 20, -50);
    const z = g.undead[0];
    g.knight.facing = Math.atan2(z.y - ky, z.x - kx);
    r.cam.zoom = 3.0; r.cam.rotIndex = 0; r.cam.angle = 0;
  });

  // 重さの目安：各案で 4 秒間のフレーム間隔と後処理の時間を測る。
  await thaw();
  const perf = {};
  for (const m of MODES) {
    await p.evaluate((m) => window.__mock.install(m), m);
    await p.waitForTimeout(800);
    perf[m] = await p.evaluate(() => new Promise((res) => {
      const ts = []; let last = performance.now();
      const step = (t) => { ts.push(t - last); last = t; if (ts.length < 240) requestAnimationFrame(step); else res({ frameMs: ts.slice(10).reduce((a, b) => a + b, 0) / (ts.length - 10), postMs: window.__mock.stats.postMs }); };
      requestAnimationFrame(step);
    }));
  }
  const gpu = await p.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const e = c && c.getExtension('WEBGL_debug_renderer_info');
    return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify({ gpu, perf }, null, 2));
  console.log('GPU:', gpu);
  console.log(JSON.stringify(perf, null, 2));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
  execFileSync('python3', [path.join(__dirname, 'compose.py'), OUT], { stdio: 'inherit' });
})();
