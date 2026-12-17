// ウィンドウサイズを変えて HUD とウィンドウ（対話・手帳・メニュー）を撮る。狭いウィンドウで HUD が崩れないかを見比べる。
// 先に npm run dev を起動しておく（開発時だけある window.__av を使う）。出力は tools/screens/out/sizes/。
// 使い方：npm run shots:sizes                 （決めた大きさすべて）
//        npm run shots:sizes -- 960x540 1100x650 （大きさを選ぶ）
//        npm run shots:sizes -- --hud           （HUD だけ。ウィンドウは撮らない）
//        npm run shots:sizes -- day night commoner （シーンを選ぶ。省けばすべて）
// シーン：day＝誓った騎士の昼（HUD とウィンドウ）・night＝誓った騎士の夜（松明）・commoner＝騎士でない主人公の昼（空腹・感染。HUD と手帳）。
// 見比べやすいよう、記録を 4 行・告知・運んでいる物を出した、HUD が一番混んだ状態で撮る。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const OUT = path.join(import.meta.dirname, 'out', 'sizes');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const HUD_ONLY = ARGS.includes('--hud');
const PICK = ARGS.filter((a) => /^\d+x\d+$/.test(a));
const SIZES = PICK.length ? PICK : ['1600x900', '1366x768', '1280x720', '1100x650', '1000x640', '960x540'];
const SCENES_ALL = ['day', 'night', 'commoner'];
const SCENE_PICK = ARGS.filter((a) => SCENES_ALL.includes(a));
const SCENES = SCENE_PICK.length ? SCENE_PICK : SCENES_ALL;

/** HUD の要素どうしの重なりと、画面からのはみ出しを調べる（見た目のチェックの補い）。 */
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
    // ウィンドウが開いていれば、ウィンドウ（.panel）が画面に収まっているか。
    for (const e of document.querySelectorAll('.modal.open .panel')) {
      const r = e.getBoundingClientRect();
      if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(`ウィンドウ（${e.className}）が画面の外へ出ている`);
    }
    return out;
  });
}

/** HUD を混ませる：記録 4 行・告知・運んでいる物。 */
async function busy(p, hungry = false) {
  await p.evaluate((hungry) => {
    const { game: g, ui } = window.__av;
    // 空腹を見せる時は食べ物を持たせない（持っていると自分で食べて空腹が消える）。
    g.body.carrying.iron = 3; g.body.carrying.food = hungry ? 0 : 2; g.body.carrying.wood = 4;
    if (g.home.stock.herb < 1) g.home.stock.herb = 12; // 上の欄に薬草の数も出して、横に長くする
    g.addLog('夜が明けた。アンデッドは崩れ、灰になった。', 'info');
    g.addLog('ヨハンが畑で麦を刈り入れた。蓄えに食べ物が増えた。', 'good');
    g.addLog('東の森で、獣に襲われた旅人の亡骸が見つかった。', 'bad');
    g.addLog('ゲルトルートが熱を出して寝込んだ。', 'bad');
    ui.toast('遠くに騎士ラインハルトの墓が見える。');
  }, hungry);
  await p.waitForTimeout(700);
}


/** 誓った騎士の世界を開き、昼（t=150）まで進める（撮影のため騎士を守る）。 */
async function openBound(p) {
  await p.goto(`${BASE}/?seed=12345&birth=knight`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    const g = window.__av.game;
    let guard = 0;
    while (g.clock.t < 150 && guard++ < 200000) { g.update(1 / 30, null); g.body.hp = 100; g.body.dead = false; }
    g.weather = 'clear'; g.banner = null;
  });
}

/** 夜になるまで進める（主人公を守る）。 */
async function toNight(p) {
  await p.evaluate(() => {
    const g = window.__av.game;
    let guard = 0;
    while (!g.night && guard++ < 200000) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; g.body.dead = false; }
    // 夜が始まって少し経ち、アンデッドが寄ってくるころまで。
    for (let i = 0; i < 30 * 40; i++) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; g.body.dead = false; }
    g.banner = null;
  });
}

/** 騎士でない主人公（24 歳の農夫）にして、空腹と感染を付ける。
 * 空腹は村の蓄えから自分で食べて、感染は司祭の手当てで、すぐ消えるので、撮っている間は少しごとに付け直す（撮影のためだけ）。 */
async function makeCommoner(p) {
  await p.evaluate(async () => {
    const g = window.__av.game;
    const H = await import('/src/game/hero.ts');
    const h = g.resident(g.body.rid);
    h.age = 24; h.job = 'farmer'; h.look = { ...h.look, age: 'adult', job: 'farmer' }; H.refreshBody(g);
    setInterval(() => { h.satiety = 20; if (h.infectedDay == null) h.infectedDay = g.clock.day; }, 30);
  });
}

const SETUP = {
  day: openBound,
  night: async (p) => { await openBound(p); await toNight(p); },
  commoner: async (p) => {
    await p.goto(`${BASE}/?seed=777&birth=farmer`);
    await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
    await answerBirth(p);
    await p.waitForTimeout(600);
    await p.evaluate(() => {
      const g = window.__av.game;
      while (g.clock.t < 150) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; }
      g.weather = 'clear'; g.applyWeather(); g.banner = null;
    });
    await makeCommoner(p);
  },
};

const SHOOT = {
  day: async (p, take) => {
    await busy(p);
    await take('hud');
    if (HUD_ONLY) return;
    // 対話
    await p.evaluate(() => {
      const { game: g, renderer: r } = window.__av;
      const res = g.residents.find((x) => x.alive && x.inside == null && x.age >= 15) ?? g.residents[0];
      res.task = null; res.moving = false;
      g.body.x = res.x - 14; g.body.y = res.y + 10;
      r.cam.x = g.body.x; r.cam.y = g.body.y;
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
    // メニュー・遊び方・設定・年代記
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
  },
  night: async (p, take) => {
    await p.evaluate(() => { const g = window.__av.game; g.body.offhand = 'torch'; });
    await busy(p);
    await take('night_hud');
  },
  commoner: async (p, take) => {
    await busy(p, true);
    await take('commoner_day_hud');
    if (HUD_ONLY) return;
    await p.keyboard.press('Tab');
    await p.waitForTimeout(400);
    await take('commoner_notebook_self');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
  },
};

const b = await chromium.launch();
const errs = [];
const report = [];
for (const scene of SCENES) {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errs.push(`${scene}: ${e.message}`));
  await SETUP[scene](p);
  for (const size of SIZES) {
    const [w, h] = size.split('x').map(Number);
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(400);
    const shots = [];
    const take = async (name) => {
      await p.screenshot({ path: path.join(OUT, `${size}_${name}.png`) });
      const bad = await overlaps(p);
      shots.push(`${name}${bad.length ? '（' + bad.join('・') + '）' : ''}`);
    };
    await SHOOT[scene](p, take);
    report.push(`${size}：${shots.join('、')}`);
  }
  await p.close();
}
console.log(report.join('\n'));
console.log(errs.join('\n') || 'no errors');
await b.close();

/** ?birth= で始めた主人公の、生まれの問い（§26 K）に先に答えておく（問いのウィンドウがシーンを覆わないように）。 */
async function answerBirth(p) {
  await p.evaluate(async () => {
    const g = window.__av.game;
    const M = await import('/src/game/milestones.ts');
    const r = g.resident(g.body.rid);
    if (!r) return;
    if (!M.rememberedOldest(r)) M.answer(g, r, M.memoryQuestion(g, r), 0);
    if (r.purpose == null) M.answer(g, r, M.purposeQuestion(g, r), 1);
  });
}
