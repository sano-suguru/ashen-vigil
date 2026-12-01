// 一つの画面の #c を撮る（作り込みの確かめ用）。先に npm run dev。
// 使い方：node tools/stacktest/shot.cjs "http://localhost:5173/tools/stacktest/model.html?kind=farmer&view=big&pose=idle&f=0" out.png
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2400, height: 1400 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(process.argv[2]);
  await p.waitForFunction(() => window.done, null, { timeout: 60000 });
  await (await p.$('#c')).screenshot({ path: process.argv[3] });
  console.log(errs.join('\n') || 'ok'); await b.close();
})();
