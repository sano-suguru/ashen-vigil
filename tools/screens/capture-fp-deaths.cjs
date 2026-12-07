// 「最後に見た景色」の試し：一つの世界で一生をいくつも流し、主人公が死んだ瞬間の一人称の絵と、
// 同じ時の見下ろしの画面を撮って、一枚の見比べの頁（index.html）にまとめる。中身は fp-deaths.ts。
// 先に npm run dev を起動しておく。出力は tools/screens/out/fp-deaths/<種>/。
// 使い方：npm run shots:fp-deaths                 （種 12345・6 つの一生）
//        npm run shots:fp-deaths -- --seed 7 --lives 9
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const opt = (k, d) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : d; };
const SEED = Number(opt('--seed', '12345'));
const LIVES = Number(opt('--lives', '6'));
const BUDGET = Number(opt('--budget', '240')); // 一つの一生にかけてよい秒（実時間）
const OUT = path.join(__dirname, 'out', 'fp-deaths', String(SEED));
fs.mkdirSync(OUT, { recursive: true });
const [VW, VH] = (process.env.SHOTS_SIZE || '1600x900').split('x').map(Number);
const WAYS = ['home', 'defend', 'explore'];
const WAY_JA = { home: '家で暮らす', defend: '村を守る', explore: '祭壇へ向かう' };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/?seed=${SEED}&birth=farmer`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  // ゲームの毎コマの進みを止める（こちらで一歩ずつ進める。振り返りの画面や自動保存が割り込まないように）。
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await p.waitForTimeout(200);
  await p.evaluate(async () => { window.__fpd = await import('/tools/screens/fp-deaths.ts'); });

  const deaths = [];
  for (let i = 0; i < LIVES; i++) {
    const way = WAYS[i % WAYS.length];
    const t0 = Date.now();
    const d = await p.evaluate(({ i, way, budget }) => window.__fpd.runLife(i + 1, way, budget), { i, way, budget: BUDGET });
    const sec = Math.round((Date.now() - t0) / 1000);
    if (!d) { console.log(`一生${i + 1}（${WAY_JA[way]}）：${BUDGET}秒で死ななかった。次へ`); }
    else {
      const base = `${String(i + 1).padStart(2, '0')}`;
      fs.writeFileSync(path.join(OUT, `${base}_fp.jpg`), Buffer.from(d.fp.split(',')[1], 'base64'));
      await p.evaluate(() => window.__fpd.drawTopDown());
      await p.screenshot({ path: path.join(OUT, `${base}_top.jpg`), type: 'jpeg', quality: 85 });
      delete d.fp;
      deaths.push({ ...d, base });
      console.log(`一生${i + 1}（${WAY_JA[way]}）：${d.name} ${d.age}歳 ${d.cause}・${d.where}・${d.day}日目${d.night ? '・夜' : ''}（${sec}秒）`);
    }
    const ok = await p.evaluate(() => window.__fpd.nextLife());
    if (!ok) { console.log('続ける人がいない。終わり'); break; }
  }
  fs.writeFileSync(path.join(OUT, 'deaths.json'), JSON.stringify(deaths, null, 2));
  fs.writeFileSync(path.join(OUT, 'index.html'), sheet(deaths));
  if (errs.length) console.log('エラー:', errs.join('\n'));
  console.log(`→ ${path.relative(process.cwd(), OUT)}/index.html`);
  await b.close();
})();

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function sheet(deaths) {
  const rows = deaths.map((d) => `
  <section>
    <h2>${esc(d.name)}<span>${d.age}歳・${esc(d.job)}</span></h2>
    <p class="meta">${esc(d.cause)}　／　${esc(d.where)}　／　${d.day}日目${d.night ? '・夜' : '・昼'}・${esc(d.weather)}　／　生き方：${WAY_JA[d.way]}　／　写した物：${esc(d.look)}</p>
    <div class="pair">
      <figure><img src="${d.base}_fp.jpg" alt="最後に見た景色"><figcaption>最期の一枚（一人称）</figcaption></figure>
      <figure><img src="${d.base}_top.jpg" alt="同じ時の見下ろし"><figcaption>同じ時のゲームの画面</figcaption></figure>
    </div>
  </section>`).join('\n');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>最後に見た景色</title>
<style>
:root { --bg: #f4f1ea; --fg: #2a2622; --muted: #6f675d; --line: #d9d2c5; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #16140f; --fg: #e9e3d6; --muted: #a39a8b; --line: #3a352c; } }
:root[data-theme="dark"] { --bg: #16140f; --fg: #e9e3d6; --muted: #a39a8b; --line: #3a352c; }
body { margin: 0; background: var(--bg); color: var(--fg); font-family: "Hiragino Mincho ProN", "Yu Mincho", serif; }
main { max-width: 1280px; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 1.5rem; margin: 0 0 4px; }
.lead { color: var(--muted); margin: 0 0 24px; line-height: 1.7; }
section { border-top: 1px solid var(--line); padding: 20px 0; }
h2 { font-size: 1.2rem; margin: 0; } h2 span { font-size: .9rem; color: var(--muted); margin-left: .6em; font-weight: normal; }
.meta { color: var(--muted); font-size: .9rem; margin: 4px 0 12px; }
.pair { display: grid; grid-template-columns: 3fr 2fr; gap: 12px; }
@media (max-width: 760px) { .pair { grid-template-columns: 1fr; } }
figure { margin: 0; } img { width: 100%; display: block; border-radius: 4px; }
figcaption { font-size: .8rem; color: var(--muted); margin-top: 4px; }
</style></head><body><main>
<h1>最後に見た景色</h1>
<p class="lead">種 ${SEED} の一つの世界で一生を ${deaths.length} つ流し、主人公が死んだ瞬間に、その場にある物から写す相手を一つ決め（近くの敵（手を下した相手か、そばにいた敵） → 獣の姿で討たれたなら討った人 → 看取りの家族 → 居合わせた人 → 自分の家 → 聖堂 → 倒れた本人の順。最後は高く遠くから見下ろす）、それが収まる所に目の高さで目を置いた絵です（ゲームは変えていない）。右は同じ時のゲームの画面（見下ろし）。主人公の操作は単純な自動操作です（「祭壇へ向かう」一生は、2 夜を越えても死ななければ斬るのをやめて立つので、その死は作り物）。絵の作りはまだ試しのままです（模様・影・炎・天候なし）。</p>
${rows}
</main></body></html>`;
}
