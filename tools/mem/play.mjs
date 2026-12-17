// 長く遊んだ時のブラウザのメモリの増え方を測る（設計の検討用。合否は判定しない）。
// 主人公を大きな四角に歩かせ続け、決めた間隔ごとに、タブ（renderer）・描画（gpu-process）のメモリ、JavaScript のヒープ、
// ゲームが作ったキャンバスの量を 1 行ずつ出す。
// 使い方：先に npm run dev（または npm run build して npm run preview）を起動しておく。
//   npm run mem:play                                  開発サーバー（http://localhost:5173）で 10 分
//   BASE_URL=http://localhost:4173 npm run mem:play   本番ビルド（vite preview）で
//   npm run mem:play -- 20 60                          20 分、60 秒ごとに
// 開発サーバーでは ?seed=12345&birth=knight で始め、公開版では始まりの画面を押して進める（公開版はシードを選べないので、世界は毎回違う）。
// ヘッドレスの Chromium は GPU を使わずに描くので、描画の側の数字は実際の PC と違う。増え方（止まるか、増え続けるか）を見るツールとして使う。
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const [MIN = 10, EVERY = 30] = process.argv.slice(2).map(Number);

// launchServer は立てたブラウザのプロセスを返すので、その子プロセスだけを数えられる（ほかに開いている Chromium を混ぜない）。
const server = await chromium.launchServer({ args: ['--enable-precise-memory-info'] });
const root = server.process().pid;
const browser = await chromium.connect(server.wsEndpoint());
// MEM_DPR=2 で高解像度の画面（Retina など）をエミュレートする。ゲームはピクセル比 2 まで細かく描くので、画面サイズの画像が 4 倍になる。
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(process.env.MEM_DPR) || 1 });
// ゲームが作ったキャンバスを記録する（消えた物は数えない）。MEM_WHERE=1 なら、作ったコードの場所も記録する（スタックトレースを取るので重くなる）。
await page.addInitScript((where) => {
  const list = [];
  window.__memCanvases = list;
  // スタックトレースから、この記録処理の外で最初の場所（開発サーバーなら src のファイルと行）を取る。
  const site = () => {
    if (!where) return '';
    const lines = (new Error().stack ?? '').split('\n').slice(3);
    const l = lines.find((x) => x.includes('/src/')) ?? lines[0] ?? '';
    return l.replace(/^\s*at\s+/, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:)]*/, '');
  };
  // 消えたキャンバスの記録は、記録が倍に増えるたびに外す（キャッシュの入れ替えで作られ続けるので、外さないとツールの記録がページのメモリを押し上げ続ける）。
  let prune = 1024;
  const remember = (e) => {
    list.push({ ref: new WeakRef(e), site: site() });
    if (list.length < prune) return;
    let k = 0;
    for (const r of list) if (r.ref.deref()) list[k++] = r;
    list.length = k;
    prune = Math.max(1024, k * 2);
  };
  const ce = Document.prototype.createElement;
  Document.prototype.createElement = function (t, ...r) {
    const e = ce.call(this, t, ...r);
    if (String(t).toLowerCase() === 'canvas') remember(e);
    return e;
  };
  if (window.OffscreenCanvas) {
    const O = window.OffscreenCanvas;
    window.OffscreenCanvas = class extends O { constructor(w, h) { super(w, h); remember(this); } };
  }
}, !!process.env.MEM_WHERE);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');

/** このツールが立てたブラウザの子プロセスの、種類ごとのメモリ（MB）。 */
function rss() {
  const rows = execSync('ps -e -o pid=,ppid=,rss=,args=').toString().trim().split('\n').map((l) => {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l);
    return { pid: +m[1], ppid: +m[2], kb: +m[3], args: m[4] };
  });
  const mine = new Set([root]);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of rows) if (!mine.has(r.pid) && mine.has(r.ppid)) { mine.add(r.pid); grew = true; }
  }
  const by = {};
  for (const r of rows) {
    if (!mine.has(r.pid)) continue;
    const t = /--type=(\S+)/.exec(r.args)?.[1] ?? 'browser';
    by[t] = (by[t] ?? 0) + r.kb;
  }
  return { renderer: Math.round((by.renderer ?? 0) / 1024), gpu: Math.round((by['gpu-process'] ?? 0) / 1024) };
}

async function sample(t0) {
  const m = (await cdp.send('Performance.getMetrics')).metrics;
  const heap = Math.round(m.find((x) => x.name === 'JSHeapUsedSize').value / 1048576);
  const c = await page.evaluate(() => {
    let n = 0, px = 0;
    for (const r of window.__memCanvases) { const e = r.ref.deref(); if (e) { n++; px += e.width * e.height; } }
    const g = window.__av?.game;
    return { n, mb: Math.round((px * 4) / 1048576), day: g?.clock.day, dead: g?.body.dead };
  });
  const r = rss();
  const min = ((Date.now() - t0) / 60000).toFixed(1);
  console.log([`${min}分`, `タブ ${r.renderer}MB`, `描画 ${r.gpu}MB`, `ヒープ ${heap}MB`, `キャンバス ${c.n}枚 ${c.mb}MB`,
    c.day != null ? `${c.day}日目${c.dead ? '（主人公は死んでいる）' : ''}` : ''].filter(Boolean).join('  '));
}

/** 生きているキャンバスを、作ったコードの場所ごとに、枚数の多い順に出す（MEM_WHERE=1 の時）。 */
async function where() {
  const rows = await page.evaluate(() => {
    const by = new Map();
    for (const r of window.__memCanvases) {
      const e = r.ref.deref();
      if (!e) continue;
      const o = by.get(r.site) ?? { n: 0, px: 0 };
      o.n++; o.px += e.width * e.height;
      by.set(r.site, o);
    }
    return [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 12);
  });
  for (const [site, o] of rows) console.log(`  ${String(o.n).padStart(5)}枚 ${((o.px * 4) / 1048576).toFixed(1).padStart(6)}MB  ${site}`);
}

/**
 * 公開版：始まりの画面を進める。押すと進む言葉（.lbl）があれば押し、なければ Enter を押す（幼い日の問いを選ぶ・飛ばす）。
 * 遊びが始まったかは公開版から読めないので、回数で打ち切る（30 回で遊びに入るのを画面で確かめた）。
 */
async function clickThrough() {
  for (let i = 0; i < 30; i++) {
    const b = page.locator('.lbl:visible').last();
    if (await b.count()) await b.click().catch(() => {});
    else await page.keyboard.press('Enter');
    await page.waitForTimeout(1000);
  }
}

await page.goto(`${BASE}/?seed=12345&birth=knight`);
const dev = await page.waitForFunction(() => !!window.__av?.game, null, { timeout: 15000 }).then(() => true, () => false);
if (!dev) {
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(15000);
  await clickThrough();
}
console.log(dev ? '開発サーバー（シード 12345・騎士）' : '公開版の作り（シードは毎回違う）');
if (process.env.MEM_WHERE) await where();
// 歩き始める前の画面を残す（公開版で、始まりの画面を抜けられたかを確かめる）。
if (process.env.MEM_SHOT) await page.screenshot({ path: process.env.MEM_SHOT });

// 大きな四角を、回るたびに広げて歩く（同じ所ばかりだと、キャッシュの画像が増える様子が見えない）。
const t0 = Date.now();
await sample(t0);
let next = t0 + EVERY * 1000, leg = 0;
const keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
while (Date.now() - t0 < MIN * 60000) {
  const k = keys[leg % 4], ms = 8000 + Math.floor(leg / 2) * 4000;
  await page.keyboard.down(k);
  const end = Date.now() + ms;
  while (Date.now() < end && Date.now() - t0 < MIN * 60000) {
    await page.waitForTimeout(Math.max(100, Math.min(end, next) - Date.now()));
    if (Date.now() >= next) { await sample(t0); next += EVERY * 1000; }
  }
  await page.keyboard.up(k);
  leg++;
}
await sample(t0);
if (process.env.MEM_WHERE) await where();
await browser.close();
await server.close();
