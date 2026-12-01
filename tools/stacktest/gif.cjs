// 回して歩く様子を連番で撮る（tools/stacktest/out/spin/）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const page = process.argv[2] || 'people';
const OUT = path.join(__dirname, 'out', page === 'zombie' ? 'zspin' : 'spin');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 500 }, deviceScaleFactor: 1 });
  await p.goto(`http://localhost:5173/tools/stacktest/${page}.html?view=spin`);
  await p.waitForFunction(() => window.done);
  for (let i = 0; i < 64; i++) {
    await p.evaluate((i) => window.spinFrame(i), i);
    await (await p.$('#c')).screenshot({ path: path.join(OUT, `${String(i).padStart(3, '0')}.png`) });
  }
  await b.close();
})();
