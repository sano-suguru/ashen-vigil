// 回して歩く様子を連番で撮る（tools/stacktest/out/spin/）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [page, kind] = (process.argv[2] || 'people').split(':');
const view = process.argv[3] || 'spin';
const OUT = path.join(__dirname, 'out', kind ? kind + '-' + view : page === 'zombie' ? 'z' + view : view);
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 500 }, deviceScaleFactor: 1 });
  await p.goto(`http://localhost:5173/tools/stacktest/${page}.html?view=${view}${kind ? '&kind=' + kind : ''}`);
  await p.waitForFunction(() => window.done);
  const n = (await p.evaluate(() => window.frameCount)) || 64;
  for (let i = 0; i < n; i++) {
    await p.evaluate((i) => window.spinFrame(i), i);
    await (await p.$('#c')).screenshot({ path: path.join(OUT, `${String(i).padStart(3, '0')}.png`) });
  }
  await b.close();
})();
