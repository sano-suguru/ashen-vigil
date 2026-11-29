// 人に見せるためのゲーム画面のスクショ（タイトル・昼の村・対話・手帳・夜の襲撃・夜の村、
// 第2段階の廃村の遠征・祭壇の主・鍛冶場・浄化した場所）を撮る。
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
    g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
    let guard = 0;
    while (g.clock.day < 5 && guard++ < 200000) {
      g.update(1 / 30, null);
      g.knight.hp = 100; g.knight.dead = false;
      if (g.night) for (const u of g.undead) if (u.deadT <= 0 && Math.random() < 0.004) { u.hp = 0; u.deadT = 0.01; }
      if (g.home.stock.wood < 30) g.home.stock.wood += 1;
      if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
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
    const gate = g.home.gates[0];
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
  // ---- 第2段階 ----
  // 7. 廃村の遠征（昼。瓦礫を漁る騎士と、番人）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    window.__ex = await import('/src/game/expedition.ts');
    window.__travel = await import('/src/game/travel.ts');
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 120) g.update(1 / 30, null);
    g.weather = 'cloudy'; g.banner = null;
    const s = g.world.sites.find((o) => o.kind === 'ruin');
    window.__site = s.id;
    const i = g.world.piles.findIndex((pl) => pl.siteId === s.id);
    const pile = g.world.piles[i];
    g.knight.x = pile.x - 4; g.knight.y = pile.y + 8; g.knight.offhand = 'shield'; g.knight.hp = 80;
    g.knight.carrying = { iron: 6 };
    for (let k = 0; k < 10; k++) g.update(1 / 30, null);
    for (const u of g.undead) if (u.leash === s.id) { const a = Math.random() * 6.28; u.x = pile.x + 50 + Math.cos(a) * 20; u.y = pile.y - 20 + Math.sin(a) * 14; }
    window.__ex.startSalvage(g, i);
    g.knight.channel.t = 1.8;
    r.cam.zoom = 2.8; r.cam.rotIndex = 0; r.cam.angle = 0; r.cam.x = g.knight.x + 20; r.cam.y = g.knight.y - 10;
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(OUT, '07_ruin_salvage.png') });
  // 8. 祭壇の主（なぎ払いの予兆）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const s = g.world.sites[window.__site];
    g.knight.channel = null;
    g.undead = g.undead.filter((u) => u.kind === 'altarlord');
    g.knight.x = s.altarX; g.knight.y = s.altarY + 60;
    for (let k = 0; k < 5; k++) g.update(1 / 30, null);
    g.knight.x = s.altarX; g.knight.y = s.altarY + 70;
    for (let k = 0; k < 3; k++) g.update(1 / 30, null);
    const lord = window.__ex.lordOf(g, s.id);
    if (lord) { lord.x = s.altarX; lord.y = s.altarY + 42; lord.winding = true; lord.attackT = 0.7; lord.sweepA = Math.PI / 2; lord.hp = lord.maxHp * 0.62; lord.dir = 0; }
    g.knight.facing = -Math.PI / 2; g.knight.blocking = true; g.knight.hp = 58;
    r.cam.zoom = 3.0; r.cam.x = s.altarX; r.cam.y = s.altarY + 40;
  });
  await p.evaluate(() => { window.__upd2 = window.__av.game.update; window.__av.game.update = () => {}; });
  await p.waitForTimeout(700);
  await p.screenshot({ path: path.join(OUT, '08_altar_lord.png') });
  await p.evaluate(() => { window.__av.game.update = window.__upd2; });
  // 9. 鍛冶場（三段目）で武具を頼む
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    g.home.stock.iron = 46; g.home.stock.wood += 40; g.home.stock.stone += 60;
    let sm = g.buildings.find((b) => b.type === 'smithy' && b.sid === g.boundSid);
    if (!sm) {
      const spot = { x: g.world.vx + 90, y: g.world.vy - 70 };
      sm = g.addBuilding(g.home, 'smithy', spot.x, spot.y, 0, true);
    }
    sm.tier = 3;
    g.knight.gear = { sword: 1, armor: 1, shield: 0 };
    if (!g.residents.some((x) => x.alive && x.job === 'blacksmith')) { const x = g.living.find((o) => o.age >= 15 && o.job !== 'priest'); x.job = 'blacksmith'; x.look = { ...x.look, job: 'blacksmith' }; }
    g.knight.x = sm.doorX; g.knight.y = sm.doorY - 4; g.residents.forEach((x) => { if (Math.hypot(x.x - sm.doorX, x.y - sm.doorY) < 40) { x.x += 60; x.task = null; } }); g.knight.offhand = 'shield';
    r.cam.zoom = 3.2; r.cam.x = sm.x; r.cam.y = sm.y + 20;
  });
  await p.waitForTimeout(600);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(1600);
  await p.screenshot({ path: path.join(OUT, '09_smithy.png') });
  await p.keyboard.press('Escape');
  // 10. 浄化した廃村（夕暮れ、畑と回収に来た住民）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const s = g.world.sites[window.__site];
    if (!s.purified) window.__ex.purify(g, s);
    g.banner = null;
    const f = g.addBuilding(g.home, 'farm', s.x - 20, s.y + 30, 0, true); f.growth = 0.8;
    const res = g.living.filter((x) => x.age >= 15).slice(0, 2);
    res.forEach((x, k) => { x.inside = null; x.x = s.x + 30 + k * 16; x.y = s.y - 10; x.task = null; x.state = 'work'; });
    g.knight.x = s.x; g.knight.y = s.y + 70; g.knight.offhand = 'torch';
    r.cam.zoom = 2.4; r.cam.x = s.x; r.cam.y = s.y + 20;
  });
  await p.waitForTimeout(1000);
  await p.screenshot({ path: path.join(OUT, '10_purified.png') });
  // ---- 第3段階：世界の層 ----
  // 11. 騎士のいる柵の村（NPC の騎士と、そこで暮らす住民）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 100) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
    const v = g.settlements.find((s) => s.knightId != null && !s.fallen) ?? g.settlements[1];
    window.__vil = v.id;
    g.knight.x = v.x + 40; g.knight.y = v.y + 70; g.knight.offhand = 'shield';
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    for (let i = 0; i < 30 * 8; i++) g.update(1 / 30, null);
    const n = g.npc(v.knightId);
    if (n) { n.x = g.knight.x + 24; n.y = g.knight.y - 6; n.patrol = -1; }
    r.cam.zoom = 2.2; r.cam.rotIndex = 0; r.cam.angle = 0; r.cam.x = v.x + 20; r.cam.y = v.y + 30;
  });
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(OUT, '11_other_village.png') });
  // 12. 移り住みを頼まれた住民を連れて歩く（案内・護衛）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const home = g.home;
    const v = g.settlement(window.__vil);
    const who = g.living.filter((x) => x.age >= 15).slice(0, 2);
    for (const x of who) window.__travel.askToMove(g, x, v);
    const mx = (home.x * 0.6 + v.x * 0.4), my = (home.y * 0.6 + v.y * 0.4);
    g.knight.x = mx; g.knight.y = my;
    who.forEach((x, k) => { x.inside = null; x.x = mx - 24 - k * 16; x.y = my + 8 + k * 10; x.path = []; });
    for (let i = 0; i < 30; i++) g.update(1 / 30, { mx: 0.6, my: 0.2, aimX: g.knight.x + 10, aimY: g.knight.y, attack: false, block: false, dodge: false, swap: false });
    r.cam.zoom = 3.0; r.cam.x = g.knight.x - 20; r.cam.y = g.knight.y;
  });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, '12_escort.png') });
  // 13. 住民手帳の「集落」の頁
  await p.keyboard.press('Tab');
  await p.waitForTimeout(400);
  await p.keyboard.press('Tab');
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, '13_settlements.png') });
  await p.keyboard.press('Escape');
  // 14. 騎士のいない聖堂で、縛られ直す儀式
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    for (const x of g.residents) if (x.trip && x.trip.follow) { x.trip.follow = false; }
    const c = g.settlements.find((s) => !s.fallen && s.id !== g.boundSid && s.knightId == null);
    const ch = g.buildings.find((b) => b.type === 'chapel' && b.sid === c.id);
    g.knight.x = ch.doorX; g.knight.y = ch.doorY + 4;
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    // 扉の前の住民はよけてもらう。
    window.__upd3 = g.update; g.update = () => {};
    for (const x of g.residents) if (x.alive && Math.hypot(x.x - ch.doorX, x.y - ch.doorY) < 60) { x.x += 90; x.y += 40; x.task = null; x.sayText = null; }
    r.cam.zoom = 3.0; r.cam.x = ch.x; r.cam.y = ch.y + 30;
  });
  await p.waitForTimeout(600);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(3500);
  await p.screenshot({ path: path.join(OUT, '14_rite.png') });
  await p.keyboard.press('Escape');
  await p.evaluate(() => { window.__av.game.update = window.__upd3; });
  // ---- 第4段階：世界の個性 ----
  // 15. 特別な場所と、その固有の祭壇の主
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.clock.t = 160; g.weather = 'clear'; g.banner = null;
    const s = g.world.sites.find((o) => o.kind === 'special');
    window.__sp = s.id;
    g.undead = g.undead.filter((u) => u.leash !== s.id);
    g.siteState[s.id].guardDay = g.clock.day; g.siteState[s.id].lordDownDay = 0;
    g.knight.x = s.altarX; g.knight.y = s.altarY + 60;
    for (let i = 0; i < 4; i++) g.update(1 / 30, null);
    g.knight.x = s.altarX + 10; g.knight.y = s.altarY + 70;
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    r.cam.zoom = 2.2; r.cam.x = s.x; r.cam.y = (s.y + s.altarY) / 2 + 20;
  });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: path.join(OUT, '15_special_place.png') });
  // 16. 目印を調べて、言い伝えを読む
  await p.evaluate(() => {
    const { game: g } = window.__av;
    const s = g.world.sites[window.__sp];
    g.undead = g.undead.filter((u) => u.leash !== s.id);
    g.siteState[s.id].lordDownDay = g.clock.day;
    const lm = g.world.props.find((q) => q.kind === 'landmark' && Math.hypot(q.x - s.x, q.y - s.y) < 5);
    g.knight.x = lm.x; g.knight.y = lm.y + lm.r + 12;
  });
  await p.waitForTimeout(400);
  await p.keyboard.press('KeyF');
  await p.waitForTimeout(3500);
  await p.screenshot({ path: path.join(OUT, '16_legend.png') });
  await p.keyboard.press('Escape');
  // 17. 住民手帳の「古い記録」の頁（いくつか場所を訪ねたことにする）
  await p.evaluate(() => {
    const g = window.__av.game;
    for (const r of g.world.lore) if (!r.id.startsWith('after:') && Math.random() < 0.6) if (!g.loreSeen.includes(r.id)) g.loreSeen.push(r.id);
  });
  await p.keyboard.press('Tab');
  await p.waitForTimeout(400);
  await p.keyboard.press('Tab');
  await p.waitForTimeout(400);
  await p.keyboard.press('Tab');
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, '17_old_records.png') });
  await p.keyboard.press('Escape');
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
