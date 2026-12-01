// 窓の大きさを変えて HUD と窓（対話・手帳・メニュー）を撮る。狭い窓で HUD が崩れないかを見比べる。
// 先に npm run dev を起動しておく（開発時だけある window.__av を使う）。出力は tools/screens/out/sizes/。
// 使い方：npm run shots:sizes                 （決めた大きさすべて）
//        npm run shots:sizes -- 960x540 1100x650 （大きさを選ぶ）
//        npm run shots:sizes -- --hud           （HUD だけ。窓は撮らない）
// 見比べやすいよう、記録を 4 行・告知・運んでいる物を出した、HUD が一番混んだ状態で撮る。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out', 'sizes');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const HUD_ONLY = ARGS.includes('--hud');
const PICK = ARGS.filter((a) => /^\d+x\d+$/.test(a));
const SIZES = PICK.length ? PICK : ['1600x900', '1366x768', '1280x720', '1100x650', '1000x640', '960x540'];

/** HUD の要素どうしの重なりと、画面からのはみ出しを調べる（見た目の確かめの補い）。 */
async function overlaps(p) {
  return p.evaluate(() => {
    const vis = (e) => e && getComputedStyle(e).display !== 'none' && Number(getComputedStyle(e).opacity) > 0;
    const parts = {
      上の欄: document.querySelector('.hud-top'),
      下の欄: document.querySelector('.hud-bottom'),
      記録: document.querySelector('.log'),
      地図: document.querySelector('.minimap'),
      告知: document.querySelector('.toast'),
    };
    const rs = Object.entries(parts).filter(([, e]) => vis(e)).map(([n, e]) => [n, e.getBoundingClientRect()]);
    const out = [];
    const W = innerWidth, H = innerHeight;
    for (let i = 0; i < rs.length; i++) {
      const [a, r] = rs[i];
      if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(`${a}が画面の外へ出ている`);
      for (let j = i + 1; j < rs.length; j++) {
        const [b, q] = rs[j];
        if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) out.push(`${a}と${b}が重なる`);
      }
    }
    // 窓が開いていれば、窓（.panel）が画面に収まっているか。
    for (const e of document.querySelectorAll('.modal.open .panel')) {
      const r = e.getBoundingClientRect();
      if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(`窓（${e.className}）が画面の外へ出ている`);
    }
    return out;
  });
}

/** HUD を混ませる：記録 4 行・告知・運んでいる物。 */
async function busy(p) {
  await p.evaluate(() => {
    const { game: g, ui } = window.__av;
    g.knight.carrying.iron = 3; g.knight.carrying.food = 2; g.knight.carrying.wood = 4;
    if (g.home.stock.herb < 1) g.home.stock.herb = 12; // 上の欄に薬草の数も出して、横に長くする
    g.addLog('夜が明けた。アンデッドは崩れ、灰になった。', 'info');
    g.addLog('ヨハンが畑で麦を刈り入れた。蓄えに食べ物が増えた。', 'good');
    g.addLog('東の森で、獣に襲われた旅人の亡骸が見つかった。', 'bad');
    g.addLog('ゲルトルートが熱を出して寝込んだ。', 'bad');
    ui.toast('遠くに騎士ラインハルトの墓が見える。');
  });
  await p.waitForTimeout(700);
}

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const report = [];
  const p = await b.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/?seed=12345&birth=bound`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  // 昼まで進める（撮影のため騎士を守る）。
  await p.evaluate(() => {
    const g = window.__av.game;
    let guard = 0;
    while (g.clock.t < 150 && guard++ < 200000) { g.update(1 / 30, null); g.knight.hp = 100; g.knight.dead = false; }
    g.weather = 'clear'; g.banner = null;
  });
  for (const size of SIZES) {
    const [w, h] = size.split('x').map(Number);
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(400);
    const shots = [];
    const take = async (name) => {
      const file = `${size}_${name}.png`;
      await p.screenshot({ path: path.join(OUT, file) });
      const bad = await overlaps(p);
      shots.push(`${name}${bad.length ? '（' + bad.join('・') + '）' : ''}`);
    };
    await busy(p);
    await take('hud');
    if (!HUD_ONLY) {
      // 対話
      await p.evaluate(() => {
        const { game: g, renderer: r } = window.__av;
        const res = g.residents.find((x) => x.alive && x.inside == null && x.age >= 15) ?? g.residents[0];
        res.task = null; res.moving = false;
        g.knight.x = res.x - 14; g.knight.y = res.y + 10;
        r.cam.x = g.knight.x; r.cam.y = g.knight.y;
      });
      await p.waitForTimeout(300);
      await p.keyboard.press('KeyF');
      await p.waitForTimeout(1800);
      await take('dialog');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      // 手帳（あなた・住民）
      await p.keyboard.press('Tab');
      await p.waitForTimeout(400);
      await take('notebook_self');
      await p.keyboard.press('Tab');
      await p.waitForTimeout(400);
      await take('notebook_people');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      // メニュー・遊び方・設定
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      await take('menu');
      await p.evaluate(() => window.__av.ui.howto(false));
      await p.waitForTimeout(400);
      await take('howto');
      await p.evaluate(() => window.__av.ui.settings(window.__av.game));
      await p.waitForTimeout(400);
      await take('settings');
      await p.evaluate(() => window.__av.ui.chronicle(window.__av.game));
      await p.waitForTimeout(400);
      await take('chronicle');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
    }
    report.push(`${size}：${shots.join('、')}`);
  }
  console.log(report.join('\n'));
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
