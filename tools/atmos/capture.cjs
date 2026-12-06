// 画面の効果（光・にじみ・箱庭のぼかし・霧）を比べる：同じ場面を「効果：切／低／高」で撮り、並べた画像を作る。
// 「切」は第1段階と同じ描き方（場面に闇を重ねるだけ）。設定の「画面の効果」と同じ切り替え。
// 先に npm run dev を起動しておく。出力は tools/atmos/out/。並べる処理は compose.py（Pillow）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const MODES = ['off', 'low', 'high'];

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  // 始まりの町の聖堂で誓いを立てた騎士の世界で撮る（shots:game と同じ始まり）。
  await p.goto(`${BASE}/`);
  await p.evaluate(() => { try { localStorage.clear(); } catch {} });
  await p.goto(`${BASE}/?seed=12345&birth=knight`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  await p.evaluate(async () => {
    window.__time = await import('/src/game/time.ts');
    const g = window.__av.game;
    window.__upd = g.update.bind(g);
    // 村を数日育てる（撮影用に主人公を守り、資材を足す）。
    g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
    let guard = 0;
    while (g.clock.day < 5 && guard++ < 200000) {
      g.update(1 / 30, null);
      g.body.hp = 100; g.body.dead = false;
      if (g.night) for (const u of g.undead) if (u.deadT <= 0 && Math.random() < 0.004) { u.hp = 0; u.deadT = 0.01; }
      if (g.home.stock.wood < 30) g.home.stock.wood += 1;
      if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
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
      await p.evaluate((m) => window.__av.renderer.setFx(m), m);
      await p.waitForTimeout(2200);
      await p.screenshot({ path: path.join(OUT, `${name}_${m}.png`) });
    }
  }

  await scene('1_day', () => {
    const { game: g, renderer: r } = window.__av;
    g.body.x = g.world.vx + 20; g.body.y = g.world.vy + 60; g.body.offhand = 'shield';
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.rotIndex = 1; r.cam.angle = Math.PI / 4;
  });
  await scene('2_dusk', () => {
    const { game: g, renderer: r } = window.__av;
    let n = 0;
    while (window.__time.darkness(g.cal, g.clock) < 0.5 && n++ < 100000) { window.__upd(1 / 30, null); g.body.hp = 100; }
    g.undead.length = 0; g.banner = null;
    g.body.x = g.world.vx - 30; g.body.y = g.world.vy + 50; g.body.offhand = 'torch';
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.rotIndex = 0; r.cam.angle = 0;
  });
  await scene('3_night', () => {
    const { game: g, renderer: r } = window.__av;
    let n = 0;
    while (window.__time.darkness(g.cal, g.clock) < 0.98 && n++ < 100000) { window.__upd(1 / 30, null); g.body.hp = 100; }
    g.undead.length = 0; g.banner = null;
    g.body.x = g.world.vx; g.body.y = g.world.vy + 40; g.body.offhand = 'torch';
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.rotIndex = 7; r.cam.angle = -Math.PI / 4;
  });
  await scene('4_raid', () => {
    const { game: g, renderer: r } = window.__av;
    const gate = g.home.gates[0];
    const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle);
    const kx = gate.x + ox * 60, ky = gate.y + oy * 60;
    g.body.x = kx; g.body.y = ky; g.body.offhand = 'torch'; g.body.hp = 64;
    g.undead.length = 0;
    const mk = (kind, d, s) => g.undead.push({ id: g.id(), kind, x: kx - ox * d - oy * s, y: ky - oy * d + ox * s, dir: 1, heading: Math.PI, hp: 50, maxHp: 70, guard: kind === 'skeleton' ? 30 : 0, maxGuard: kind === 'skeleton' ? 64 : 0, staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1, anim: 1, moving: true, hurtT: 0, siteId: 0, burnT: 0, deadT: 0, stuckT: 0 });
    mk('zombie', 24, 4); mk('zombie', 34, -22); mk('skeleton', 44, 20); mk('zombie', 62, -6); mk('zombie', 80, 26); mk('wraith', 20, -50);
    const z = g.undead[0];
    g.body.facing = Math.atan2(z.y - ky, z.x - kx);
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.rotIndex = 0; r.cam.angle = 0;
  });

  // 重さの目安：各段階で 4 秒間のフレーム間隔を測る（GPU のない環境では、段階どうしの比較にしか使えない）。
  await thaw();
  const perf = {};
  for (const m of MODES) {
    await p.evaluate((m) => window.__av.renderer.setFx(m), m);
    await p.waitForTimeout(800);
    perf[m] = await p.evaluate(() => new Promise((res) => {
      const ts = []; let last = performance.now();
      const step = (t) => { ts.push(t - last); last = t; if (ts.length < 240) requestAnimationFrame(step); else res({ frameMs: ts.slice(10).reduce((a, b) => a + b, 0) / (ts.length - 10) }); };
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
