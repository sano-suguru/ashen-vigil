// 開発サーバーとブラウザを起動し、ゲームのページを開く。
import { chromium } from 'playwright';
import { createServer } from 'vite';

export async function openGame({ width = 1600, height = 900, scale = 1 } = {}) {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const url = server.resolvedUrls.local[0], browser = await chromium.launch(), page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale }), errors = [];
  page.on('pageerror', (e) => { errors.push(e.stack); console.log(`例外 ${e.stack}`); });
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
  /** 題を飛ばして、指定した場所から始める。 */
  const start = async (q) => { await page.goto(`${url}?${new URLSearchParams(q)}`); await page.waitForFunction('window.lychgate?.game', null, { timeout: 90_000 }); await page.waitForTimeout(1500); };
  return { page, url, errors, start, close: async () => { await browser.close(); await server.close(); } };
}
