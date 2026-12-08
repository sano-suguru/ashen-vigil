// 開発用スクショ（スプライトスタッキングの仕組み・モデル一覧・傷み・人物・地図・流れ場）を撮る。
// 先に npm run dev を起動しておく。出力は tools/screens/out/dev/。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out', 'dev');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const view of (process.argv[2] ? process.argv[2].split(',') : ['stack', 'models', 'keepsakes', 'place', 'stage4', 'stage5', 'stage6', 'damage', 'sprites', 'werewolf', 'map', 'flow', 'motions', 'dodge', 'fallen'])) {
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
    p.on('pageerror', (e) => errs.push(view + ': ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
    await p.goto(`${BASE}/tools/screens/devshots.html?view=${view}`);
    await p.waitForFunction(() => window.done, null, { timeout: 120000 });
    const box = await p.evaluate(() => { const c = document.getElementById('c'); return { w: c.width, h: c.height }; });
    await p.setViewportSize({ width: box.w, height: box.h });
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, `${view}.png`), clip: { x: 0, y: 0, width: box.w, height: box.h } });
    await p.close();
  }
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
