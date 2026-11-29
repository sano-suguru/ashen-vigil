// 並べる試し（設計書 §15）：いくつもの種の世界を、地図と実際のゲーム画面（集落・特別な場所・廃村）で撮って並べる。
// 先に npm run dev を起動しておく（開発時だけある ?seed= と window.__av を使う）。
// 使い方：npm run shots:compare -- 1,2,3,4,5,6
// 出力：tools/compare/out/maps.png（地図）と sheet.png（場所の画面を種ごとに一列）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const seeds = (process.argv[2] || '1,2,3,4,5,6').split(',').map(Number);

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // 1. 地図。
  {
    const p = await b.newPage({ viewport: { width: 1640, height: 1200 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => errs.push('maps: ' + e.message));
    await p.goto(`${BASE}/tools/compare/maps.html?seeds=${seeds.join(',')}`);
    await p.waitForFunction(() => window.done, null, { timeout: 240000 });
    const box = await p.evaluate(() => { const c = document.getElementById('c'); return { w: c.width, h: c.height }; });
    await p.setViewportSize({ width: box.w, height: box.h });
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, 'maps.png'), clip: { x: 0, y: 0, width: box.w, height: box.h } });
    await p.close();
  }
  // 2. 実際の画面：種ごとに、プレイヤーの集落・ほかの集落・特別な場所（すべて）・廃村一つ。
  const meta = [];
  const p = await b.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errs.push('game: ' + e.message));
  await p.goto(`${BASE}/?seed=${seeds[0]}`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 60000 });
  await p.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; } body > canvas { visibility: visible !important; }' });
  for (const seed of seeds) {
    const targets = await p.evaluate((seed) => {
      const av = window.__av;
      const g = av.setSeed(seed);
      // 昼の明るい時刻、晴れ。
      g.clock.t = 160; g.weather = 'clear'; g.banner = null;
      const out = [];
      const others = g.settlements.filter((s) => s.id !== g.boundSid);
      out.push({ label: `${g.home.name}`, x: g.home.x, y: g.home.y + 20, zoom: 1.5 });
      for (const s of others) out.push({ label: s.name, x: s.x, y: s.y + 20, zoom: 1.5 });
      for (const s of g.world.sites.filter((o) => o.kind === 'special' || o.kind === 'knightgrave' || o.kind === 'origin')) out.push({ label: s.name, x: s.x, y: s.y + 10, zoom: 2.0 });
      const ruin = g.world.sites.find((o) => o.kind === 'ruin');
      if (ruin) out.push({ label: ruin.name, x: ruin.x, y: ruin.y, zoom: 2.0 });
      const grave = g.world.sites.find((o) => o.kind === 'graveyard' && o.biome !== 0) ?? g.world.sites.find((o) => o.kind === 'graveyard');
      if (grave) out.push({ label: grave.name, x: grave.x, y: grave.y, zoom: 2.2 });
      return out;
    }, seed);
    const row = [];
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      await p.evaluate((t) => {
        const { game: g, renderer: r } = window.__av;
        // 撮影の間は番人も祭壇の主も出さない。
        for (const st of g.siteState) { st.guardDay = g.clock.day; st.lordDownDay = g.clock.day; }
        g.knight.x = t.x; g.knight.y = t.y + 90; g.undead.length = 0;
        r.cam.zoom = t.zoom; r.cam.x = t.x; r.cam.y = t.y; r.cam.angle = Math.PI / 4; r.cam.rotIndex = 1;
      }, t);
      await p.waitForTimeout(900);
      const f = path.join(OUT, 'shots', `${seed}_${i}.png`);
      await p.screenshot({ path: f });
      row.push({ file: f, label: t.label });
    }
    meta.push({ seed, row });
  }
  fs.writeFileSync(path.join(OUT, 'shots.json'), JSON.stringify(meta));
  await b.close();
  execFileSync('python3', [path.join(__dirname, 'compose.py'), OUT], { stdio: 'inherit' });
  console.log(errs.join('\n') || 'no errors');
})();
