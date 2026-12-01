// 試しの画面を撮る（node capture.cjs [people|zombie]）。先に npm run dev を起動しておく。出力は tools/stacktest/out/。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // node capture.cjs model:skeleton sheet scene → model.html?kind=skeleton を撮る。
  const [page, kind] = (process.argv[2] || 'people').split(':');
  const views = process.argv[3] ? process.argv.slice(3) : page === 'zombie' ? ['sheet', 'scene', 'fixes'] : ['sheet', 'scene', 'scene2'];
  for (const view of views) {
    const p = await b.newPage({ viewport: { width: 2400, height: 1000 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => errs.push(view + ': ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
    await p.goto(`${BASE}/tools/stacktest/${page}.html?view=${view}${kind ? '&kind=' + kind : ''}`);
    await p.waitForFunction(() => window.done, null, { timeout: 120000 });
    const res = await p.evaluate(() => window.results);
    if (res) console.log(JSON.stringify(res, null, 1));
    await (await p.$('#c')).screenshot({ path: path.join(OUT, `${kind ? kind + '-' : page === 'zombie' ? 'zombie-' : ''}${view}.png`) });
    await p.close();
  }
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
