// 人に見せるためのゲーム画面のスクショ（タイトル・昼の村・対話・手帳・夜の襲撃・夜の村）を撮る。
// 先に npm run dev を起動しておく（開発時だけある window.__av を使う）。出力は tools/screens/out/game/。
// 見栄えのため、資材を足して数日分早送りし、夜の襲撃はアンデッドと騎士の位置を並べて撮る。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out', 'game');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/`);
  await p.evaluate(() => { try { localStorage.clear(); } catch {} });
  await p.reload();
  await p.waitForSelector('.howto', { timeout: 30000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, '01_title.png') });
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(500);
  // 数日進めて村を育てる（撮影用に騎士を守り、資材を少し足す）。
  await p.evaluate(() => {
    const g = window.__av.game;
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
  // 2. 昼の村
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.knight.x = g.world.vx + 20; g.knight.y = g.world.vy + 60;
    r.cam.zoom = 2.0; r.cam.rotIndex = 1; r.cam.angle = Math.PI / 4;
    r.cam.x = g.knight.x; r.cam.y = g.knight.y - 20;
  });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, '02_village_day.png') });
  // 3. 住民との対話
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const res = g.residents.find((x) => x.alive && x.inside == null && x.age >= 15) ?? g.residents[0];
    res.task = null; res.moving = false;
    g.knight.x = res.x - 14; g.knight.y = res.y + 10;
    r.cam.zoom = 3.2; r.cam.x = g.knight.x; r.cam.y = g.knight.y;
  });
  await p.waitForTimeout(500);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(1800);
  await p.screenshot({ path: path.join(OUT, '03_dialog.png') });
  await p.keyboard.press('Escape');
  // 4. 住民手帳
  await p.keyboard.press('Tab');
  await p.waitForTimeout(400);
  await p.keyboard.press('KeyS');
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, '04_notebook.png') });
  await p.keyboard.press('Tab');
  // 5. 夜の襲撃（門が破られ、騎士が村の中で迎え撃つ）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const dl = [360, 420, 360, 240][Math.floor((g.clock.day - 1) / 2) % 4];
    while (g.clock.t < dl + 70) { g.update(1 / 30, null); g.knight.hp = 100; }
    g.banner = null;
    const gate = g.world.gates[0];
    const gb = g.buildings.find((b) => b.ring === gate.ring);
    if (gb) { gb.hp = 0; gb.broken = true; g.navDirty = true; }
    const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle); // 内向き
    const kx = gate.x + ox * 70, ky = gate.y + oy * 70;
    g.knight.x = kx; g.knight.y = ky; g.knight.offhand = 'torch'; g.knight.hp = 64;
    g.undead.length = 0;
    const mk = (kind, d, s) => g.undead.push({ id: g.id(), kind, x: kx - ox * d - oy * s, y: ky - oy * d + ox * s, dir: 1, hp: 50, maxHp: 70, guard: kind === 'skeleton' ? 30 : 0, maxGuard: kind === 'skeleton' ? 64 : 0, staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1, anim: Math.random() * 3, moving: true, hurtT: 0, siteId: 0, burnT: 0, deadT: 0, stuckT: 0 });
    mk('zombie', 24, 4); mk('zombie', 34, -22); mk('skeleton', 44, 20); mk('zombie', 62, -6); mk('zombie', 80, 26); mk('wraith', 20, -60);
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    const z = g.undead[0];
    g.knight.x = kx; g.knight.y = ky;
    g.knight.facing = Math.atan2(z.y - ky, z.x - kx);
    g.knight.action = 'attack'; g.knight.actionT = 0.3; g.knight.hitDone = true;
    g.addFx({ kind: 'slash', x: kx, y: ky, z: 10, life: 0.6, angle: g.knight.facing });
    g.addFx({ kind: 'blood', x: z.x, y: z.y, z: 10, life: 0.8 });
    r.cam.zoom = 2.8; r.cam.x = kx - ox * 20; r.cam.y = ky - oy * 20;
  });
  await p.waitForTimeout(150);
  await p.screenshot({ path: path.join(OUT, '05_night_raid.png') });
  // 6. 夜の村
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    g.knight.x = g.world.vx; g.knight.y = g.world.vy + 40;
    r.cam.zoom = 2.0; r.cam.x = g.knight.x; r.cam.y = g.knight.y - 30; r.cam.rotIndex = 7; r.cam.angle = -Math.PI / 4;
  });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(OUT, '06_village_night.png') });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
