// 試しの画面を撮る。先に npm run dev を起動しておく。出力は tools/stacktest/out/。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const view of ['sheet', 'scene', 'scene2']) {
    const p = await b.newPage({ viewport: { width: 2400, height: 1000 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => errs.push(view + ': ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
    await p.goto(`${BASE}/tools/stacktest/people.html?view=${view}`);
    await p.waitForFunction(() => window.done, null, { timeout: 120000 });
    await (await p.$('#c')).screenshot({ path: path.join(OUT, `${view}.png`) });
    await p.close();
  }
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
