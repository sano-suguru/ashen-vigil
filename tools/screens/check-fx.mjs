// npm run dev の後に実行。古い設定からの起動と、設定画面からの描画先の切り替えを検査する。
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.contexts = new Map();
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      const ctx = get.call(this, kind, ...args);
      if (ctx) window.contexts.set(this, kind);
      return ctx;
    };
    if (!localStorage.getItem('lychgate-fx')) localStorage.setItem('lychgate-fx', 'off');
  });
  const base = process.env.BASE_URL || 'http://localhost:5173';
  await page.goto(base + '/?seed=12345&birth=knight');
  const check = async (level) => {
    const status = await page.evaluate(() => {
      const { renderer: r, ui } = window.__av;
      return [ui.fxLevel, r.fxLevel, r.scale, r.post.lowQuality, r.post.gl.getError(),
        document.querySelectorAll('canvas').length, r.canvas.width, window.contexts.get(r.canvas),
        Array.from(window.contexts).filter(([c]) => c !== r.canvas).map(([c, kind]) => [kind, c.isConnected, c.width, c.height])];
    });
    const low = level === 'low', w = low ? 800 : 1600;
    assert.deepEqual(status, [level, level, low ? 1 : 2, low, 0, 1, w, 'webgl2', [['2d', false, 160, 160]]]);
  };
  const ready = () => page.waitForFunction(() => window.__av?.game, null, { timeout: 90000 });
  await ready();
  await check('high');
  // 画面の地図は UI の枠の内側に置く。写真モードでは枠と一緒に消す。
  const map = await page.evaluate(() => {
    const { renderer: r, ui, game } = window.__av;
    const { scene, gl } = r.post;
    const box = ui.mini.getBoundingClientRect();
    const center = (photo) => {
      ui.photo = photo;
      scene.begin(null);
      ui.drawMinimap(game);
      const pixel = new Uint8Array(4);
      gl.readPixels((box.left + box.width / 2) * r.scale, r.canvas.height - 1 - (box.top + box.height / 2) * r.scale,
        1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return [...pixel];
    };
    return [center(true), center(false), gl.getError()];
  });
  assert.deepEqual(map, [[0, 0, 0, 0], [255, 255, 255, 255], 0]);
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
  console.log('旧設定での起動、高・低の切り替え、再読み込み後の設定とピクセル比を確認しました。');
} finally {
  await browser.close();
}
