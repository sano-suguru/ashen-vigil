// npm run dev の後に実行。古い設定からの起動と、設定画面からの描き先の切り替えを検査する。
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('lychgate-fx')) localStorage.setItem('lychgate-fx', 'off');
  });
  const base = process.env.BASE_URL || 'http://localhost:5173';
  await page.goto(base + '/?seed=12345&birth=knight');
  const check = async (level) => {
    const status = await page.evaluate(() => {
      const { renderer: r, ui } = window.__av;
      return [ui.fxLevel, r.fxLevel, r.scale, r.post.lowQuality, r.post.gl.getError(),
        document.querySelectorAll('canvas.view').length, r.canvas.width, r.overlay.width];
    });
    const low = level === 'low', w = low ? 800 : 1600;
    assert.deepEqual(status, [level, level, low ? 1 : 2, low, 0, 2, w, w]);
  };
  const ready = () => page.waitForFunction(() => window.__av?.game, null, { timeout: 90000 });
  await ready();
  await check('high');
  await page.evaluate(() => window.__av.ui.settings(window.__av.game));
  const row = page.locator('.settings .opt').filter({ hasText: '画面エフェクト' });
  for (const level of ['low', 'high', 'low']) {
    await row.evaluate(el => el.click());
    assert.equal(await row.locator('.opt-val').textContent(), level === 'low' ? '低（軽くする）' : '高');
    assert.equal(await page.evaluate(() => localStorage.getItem('lychgate-fx')), level);
    await check(level);
  }
  await page.reload();
  await ready();
  await check('low');
  assert.deepEqual(errors, []);
  console.log('旧設定での起動、高・低の切り替え、再読み込み後の設定と画素比を確認しました。');
} finally {
  await browser.close();
}
