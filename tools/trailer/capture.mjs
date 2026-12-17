// 告知の予告編の素材を撮る。ゲームのループを止め、1 コマずつ世界を進めてカメラを動かし、描かせて撮る。
// 先に npm run dev を起動しておく。出力は tools/trailer/out/frames/<シーン>/NNNN.png と、字幕の透過 PNG（out/captions/）。
// 字幕は映像に焼かず、編集（compose.py）で重ねる。同じ素材から長さの違うバージョン（Steam 用・X 用）を作るため。
// シーンは編集で使う長さより少し長めに撮る（どこから使うかを編集で選べるように）。
// 使い方：node tools/trailer/capture.mjs                 （すべてのシーンを撮る）
//        node tools/trailer/capture.mjs --preview       （シーンごとに先頭・中・末尾の 3 コマだけ撮る。確かめ用）
//        node tools/trailer/capture.mjs siege title     （シーンの名前で絞る）
// 世界はシードから決まるので、同じシードなら同じ映像になる（パーティクルと揺れの Math.random を除く）。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, 'out', 'frames');
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const PREVIEW = ARGS.includes('--preview');
const PICK = ARGS.filter((a) => !a.startsWith('--'));
// 前のシーンの結果を使うシーンは、そのシーンも一緒に撮る（続ける人を選ぶ・継ぐは、倒れるシーンで閉じた一生から）。
const NEEDS = { choose: ['death'], grave: ['death', 'choose'] };
const want = (n) => !PICK.length || PICK.includes(n) || PICK.some((q) => (NEEDS[q] ?? []).includes(n));
const FPS = 30;
const SEED = Number(process.env.SEED || 12345);

// 撮るシーンと長さ（秒）。どこを使うかは edits.json。
const SHOTS = [
  { name: 'emerge', sec: 4 },
  { name: 'horde', sec: 5 },
  { name: 'holy', sec: 4 },
  { name: 'gallows', sec: 4 },
  { name: 'village', sec: 4.5 },
  { name: 'funeral', sec: 3 },
  { name: 'siege', sec: 4 },
  { name: 'clash', sec: 3.2 },
  { name: 'archer', sec: 3.2 },
  { name: 'death', sec: 3.5 },
  { name: 'choose', sec: 2.5 },
  { name: 'grave', sec: 4.5 },
  { name: 'lapse', sec: 9 },
  { name: 'title', sec: 4.6 },
];
// 字幕（ゲームの遊び方の画面の文から）。編集が番号で指す。
const CAPTIONS = [
  '死者が起き上がり、',
  '国は滅んだ。',
  '焼け残った聖堂のまわりに、生き残りたちが身を寄せている。',
  'あなたが倒れても、世は続く。',
  '次は、子か、縁者か、見知らぬ誰かとして。',
  '死者が起き上がり、国は滅んだ。',
];

const b = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const errs = [];

/** 新しい世界を開き、撮影用の関数を置く。 */
async function openGame() {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  // ゲームのループ（requestAnimationFrame）を、こちらの合図で止められるようにする。
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__freeze = false;
    window.requestAnimationFrame = (cb) => (window.__freeze ? 0 : raf(cb));
    try { localStorage.clear(); } catch {}
  });
  await p.goto(`${BASE}/?seed=${SEED}&birth=knight`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 60000 });
  await p.waitForSelector('#loading', { state: 'detached', timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(500);
  await p.evaluate(TOOLS);
  return p;
}

// ヘルパー：画面の HUD を隠し、字幕と題字の覆いを足し、1 コマ進めて描く関数を用意する。
const TOOLS = async () => {
  window.__freeze = true;
  const Ti = await import('/src/game/time.ts');
  const { makeLogo } = await import('/src/ui/logo.ts');
  const { USTATS } = await import('/src/game/undead.ts');
  const { PARRIABLE } = await import('/src/game/arms.ts');
  const Watch = await import('/src/game/watch.ts');
  const { BOW_DRAW } = await import('/src/game/beat.ts');
  const DeathMoment = await import('/src/game/deathmoment.ts');
  const st = document.createElement('style');
  st.textContent = `
    body:not(.tr-ui) #app > .ui { display: none !important; }
    body.tr-ui #app > .ui > *:not(.modal) { visibility: hidden !important; }
    body.tr-ui .modal { background: rgba(6, 6, 8, 0.62) !important; }
    body.tr-ui .modal .panel { zoom: 1.7; height: auto !important; min-height: 0 !important; animation: none !important; }
    .tr-cap { position: fixed; left: 0; right: 0; bottom: 120px; text-align: center; font: 42px/1 'Shinonome', monospace;
      color: #efe3c4; letter-spacing: 4px; text-shadow: 0 3px 0 #000, 0 0 18px rgba(0,0,0,.9), 0 0 4px #000; opacity: 0; z-index: 50; }
    .tr-band { position: fixed; left: 0; right: 0; bottom: 0; height: 320px; z-index: 45; opacity: 0; pointer-events: none;
      background: linear-gradient(to top, rgba(4,3,4,.78) 0%, rgba(4,3,4,.55) 45%, rgba(4,3,4,0) 100%); }
    .tr-fade { position: fixed; inset: 0; background: #000; opacity: 0; z-index: 40; pointer-events: none; }
    .tr-vig { position: fixed; inset: 0; z-index: 30; pointer-events: none;
      background: radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%); }
    .tr-title { position: fixed; inset: 0; z-index: 60; background: #050405; display: none; flex-direction: column; align-items: center; justify-content: center; }
    .tr-title .logo { width: 1200px !important; height: 320px !important; margin: 0 !important; }
    .tr-title .logo img { width: 1200px !important; height: 320px !important; image-rendering: pixelated; display: block; }
    .tr-title .sub { font: 28px/1 'Shinonome', monospace; color: #b9a982; letter-spacing: 6px; margin-top: 18px; }
    .tr-title .embers { position: absolute; inset: 0; }
  `;
  document.head.appendChild(st);
  const mk = (cls) => { const d = document.createElement('div'); d.className = cls; document.body.appendChild(d); return d; };
  mk('tr-vig');
  const fade = mk('tr-fade');
  const band = mk('tr-band');
  const cap = mk('tr-cap');
  const title = mk('tr-title');
  const emb = document.createElement('canvas'); emb.className = 'embers'; emb.width = 1920; emb.height = 1080; title.appendChild(emb);
  const logo = makeLogo(); title.appendChild(logo);
  const sub = document.createElement('div'); sub.className = 'sub'; sub.textContent = '― 灰の世に生まれ、灰に還る ―'; title.appendChild(sub);
  await document.fonts.load("700 30px 'CinzelDeco'", 'LYCHGATE');
  await document.fonts.load("42px 'Shinonome'");

  const g0 = () => window.__av.game;
  // 主人公は撮影のため倒れない：世界を進める間はいつも体力を大きく持たせる（シーンのセットアップで夜を待つ間も。
  // そこで斬られると、一生が閉じたまま後のシーンを撮ることになる）。倒れるシーンだけ T.alive を下ろす。棒は写真モードで描かない。
  const G = g0(), upd = G.update.bind(G);
  G.update = (dt, inp) => { const T = window.__T; if (T?.alive) G.body.hp = 1e4; upd(dt, inp); if (T?.alive) G.body.hp = G.body.maxHp; };
  const ease = (u) => u * u * (3 - 2 * u);
  let time = 1000;
  const T = (window.__T = {
    Ti, Watch, DeathMoment, cap, band, fade, title, logo, sub, emb,
    stats: { combo3: 0, parry: 0, arrows: 0 }, hero: 'idle', walk: null, cam: null, alive: true, renderT: null, rest: 0,
    /**
     * 主人公を動かす。walk は向きへ歩く。fight は近い死霊へ寄り、三連撃を通し（三段目は群れを薙ぐ）、息を整える間を置き、
     * 盾を持っていれば、自分に来る弾ける一撃を当たる直前に構えて弾く（§44）。archer は高い所から弓を引いて放つ（§36）。
     */
    input() {
      const g = g0(), k = g.body;
      const idle = { mx: 0, my: 0, aimX: k.x, aimY: k.y - 10, attack: false, block: false, dodge: false, swap: false };
      if (T.hero === 'walk' && T.walk) return { ...idle, mx: T.walk.x, my: T.walk.y, aimX: k.x + T.walk.x * 40, aimY: k.y + T.walk.y * 40 };
      const live = g.undead.filter((u) => u.hp > 0 && u.deadT <= 0);
      if (T.hero === 'archer') {
        const e = Watch.heroAloft(g);
        if (!e || e.h < 1) return idle;
        // 柵の外の、いちばん近い死霊を狙う。
        let best = null, bd = 1e9;
        for (const u of live) { const d = Math.hypot(u.x - e.perch.x, u.y - e.perch.y); if (d > 30 && d < 190 && d < bd) { bd = d; best = u; } }
        if (!best) { T.drawT = 0; return idle; }
        const aim = { aimX: best.x, aimY: best.y };
        T.drawT = (T.drawT ?? 0) + 1 / 60;
        if (T.drawT < 1 / 60 + 1e-6) return { ...idle, ...aim, attack: true, draw: true };
        if (T.drawT < BOW_DRAW + 0.12) return { ...idle, ...aim, draw: true };
        if (T.drawT > BOW_DRAW + 0.3) T.drawT = 0; // 放ってから次を番えるまで
        return { ...idle, ...aim };
      }
      if (T.hero !== 'fight') return null;
      // 盾で弾く：自分を狙って振りかぶった、弾ける敵の一撃が当たる直前。
      if (k.offhand === 'shield') {
        for (const u of live) {
          if (!u.winding || u.targetKind !== 'body' || !PARRIABLE.has(u.kind)) continue;
          const left = USTATS[u.kind].wind - u.attackT;
          if (left < 0.1 && left > 0 && Math.hypot(u.x - k.x, u.y - k.y) < 45 && T.parried !== u.id + ':' + u.cooldown) {
            T.parried = u.id + ':' + u.cooldown;
            T.rest = 0;
            return { ...idle, aimX: u.x, aimY: u.y, block: true };
          }
        }
      }
      let best = null, bd = 1e9;
      for (const u of live) { const d = Math.hypot(u.x - k.x, u.y - k.y); if (d < bd) { bd = d; best = u; } }
      if (!best || bd > 220) return idle;
      const dx = (best.x - k.x) / bd, dy = (best.y - k.y) / bd;
      const aim = { aimX: best.x, aimY: best.y };
      // 三段目を振り終えたら、少し息を整える（連打だけに見えないように。その間に盾の構えが入る）。
      if (k.action === 'attack' && (k.combo ?? 0) >= 2) T.tired = true;
      if (k.action !== 'attack' && T.tired) { T.tired = false; T.rest = T.restLen ?? 0.45; }
      if (T.rest > 0) { T.rest -= 1 / 60; return { ...idle, ...aim, mx: bd < 16 ? -dx * 0.4 : 0, my: bd < 16 ? -dy * 0.4 : 0 }; }
      if (bd > 26) return { ...idle, ...aim, mx: dx, my: dy };
      // 振っている間に次の段を溜める（三段目まで）。
      const press = k.action !== 'attack' || ((k.combo ?? 0) < 2 && k.actionT > 0.05);
      return { ...idle, ...aim, attack: press };
    },
    /** 世界を dt 秒進める（1/60 刻み）。主人公は撮影のため倒れない。 */
    sim(dt) {
      const g = g0();
      for (let i = 0; i < Math.round(dt * 60); i++) {
        const inp = T.input();
        if (T.hero === 'fight') { const k = g.body, key = `${k.action}/${k.combo}/${inp?.attack ? 'A' : ''}${inp?.block ? 'B' : ''}${inp?.mx ? 'M' : ''}`; T.stats.h = T.stats.h || {}; T.stats.h[key] = (T.stats.h[key] ?? 0) + 1; }
        g.update(1 / 60, inp);
        if (T.alive) { g.body.hp = g.body.maxHp; g.body.dead = false; g.body.stamina = g.body.maxStamina; }
        // 狙った動きが出たかを数える（撮った後に出力する。--preview では画像が 3 コマしか残らないため）。
        const k = g.body, st = T.stats;
        if (k.action === 'attack' && k.combo === 2 && T.lastCombo !== 2) st.combo3++;
        if (k.parryT > 0 && !(T.lastParry > 0)) st.parry++;
        for (const u of g.undead) { if (u.staggerT > 1.15 && !(u._ps > 1.15) && T.hero === 'fight') { st.parried = (st.parried ?? 0) + 1; (st.pf ??= []).push(T.frame); } u._ps = u.staggerT; }
        const ar = (T.arrowS ?? g.home).arrows ?? 0;
        if (ar < (T.lastArrows ?? ar)) st.arrows++;
        T.lastCombo = k.action === 'attack' ? k.combo : -1; T.lastParry = k.parryT; T.lastArrows = ar;
        g.banner = null;
      }
    },
    /** カメラを u（0..1）の所へ置いて描く。 */
    draw(u, dt) {
      const { game: g, renderer: r } = window.__av;
      const c = T.cam;
      if (c) {
        const e = ease(Math.min(1, Math.max(0, u)));
        r.cam.frame = c.f0 + (c.f1 - c.f0) * e;
        // 主人公が死んだ瞬間の寄せ（ゲームの main が毎フレームしていることを、ここでする）。
        r.cam.close = T.DeathMoment.now(g).close;
        r.cam.fit(innerHeight);
        r.cam.rotIndex = c.rot ?? 0;
        r.cam.angle = r.cam.aim() + (c.a0 ?? 0) + ((c.a1 ?? 0) - (c.a0 ?? 0)) * e;
        let tx = c.x0 + (c.x1 - c.x0) * e, ty = c.y0 + (c.y1 - c.y0) * e;
        if (c.track === 'undead') {
          // 死者の群れを追う：生きている死者の真ん中へ（まだいなければ決めた点）。
          let sx = 0, sy = 0, n = 0;
          for (const m of g.undead) if (m.deadT <= 0 && Math.hypot(m.x - c.x0, m.y - c.y0) < 110) { sx += m.x; sy += m.y; n++; }
          const ax = (n ? sx / n : c.x0) + c.dx, ay = (n ? sy / n : c.y0) + c.dy;
          if (!T.track || dt === 0 && u === 0) T.track = { x: ax, y: ay };
          if (dt > 0) { T.track.x += (ax - T.track.x) * 0.06; T.track.y += (ay - T.track.y) * 0.06; }
          tx = T.track.x; ty = T.track.y;
        } else if (c.track) {
          // 戦いを追う：主人公と、まわりの死霊の真ん中へ、なめらかに寄せる。
          const k = g.body;
          let sx = k.x * 4, sy = k.y * 4, n = 4;
          for (const m of g.undead) if (m.deadT <= 0 && Math.hypot(m.x - k.x, m.y - k.y) < 90) { sx += m.x; sy += m.y; n++; }
          const ax = sx / n + c.dx, ay = sy / n + c.dy;
          if (!T.track || dt === 0 && u === 0) T.track = { x: ax, y: ay };
          if (dt > 0) { T.track.x += (ax - T.track.x) * 0.12; T.track.y += (ay - T.track.y) * 0.12; }
          tx = T.track.x; ty = T.track.y;
        }
        r.cam.jump(tx, ty);
      }
      time += dt;
      // 描く時だけ時刻を差し替える（タイムラプスで、昼と夜の明滅なしに季節と村の育ちを見せる）。
      const saved = g.clock.t;
      if (T.renderT != null) g.clock.t = T.renderT(g);
      // 写真モード（§57）：吹き出し・名札・棒を描かない。main のループを止めているので、ここで立てる。
      r.photo = true;
      r.render(g, dt, { prompt: null, tracked: null, time });
      g.clock.t = saved;
    },
    /** 撮る前に、カメラの道筋の画像を焼いておく（地面のチャンクとスプライトスタッキングの画像が、撮っている間に現れないように）。 */
    async preroll() {
      for (let pass = 0; pass < 3; pass++)
        for (let i = 0; i <= 10; i++) { T.draw(i / 10, 0); await new Promise((r) => setTimeout(r, 30)); }
    },
    /** 題字の残り火（下から上る火の粉）。 */
    embers(t) {
      const c = T.emb.getContext('2d');
      c.clearRect(0, 0, 1920, 1080);
      for (let i = 0; i < 70; i++) {
        const s = (i * 9301 + 49297) % 233280 / 233280, s2 = (i * 7919 + 104729) % 1000 / 1000;
        const sp = 60 + s2 * 90, y = 1080 + 40 - ((t * sp + s * 1400) % 1200);
        const x = s * 1920 + Math.sin(t * (0.6 + s2) + i) * 30;
        const a = Math.max(0, Math.min(1, (1080 - y) / 300)) * (1 - Math.max(0, (700 - y) / 700)) * (0.35 + s2 * 0.5);
        c.fillStyle = `rgba(${230},${120 + s2 * 70 | 0},${50},${a})`;
        const z = s2 > 0.7 ? 4 : 2;
        c.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, z, z);
      }
    },
  });
};

const p = await openGame();

// 村を数日育てる（撮影用に騎士を守り、資材を少し足す。shots:game と同じ）。
await p.evaluate(() => {
  const g = window.__av.game;
  g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
  // 撮るたびに同じ村になるよう、間引きの乱数もシードから引く（Math.random だとシーンの成り行きが撮るたびに変わる）。
  let seed = 1;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let guard = 0;
  while (g.clock.day < 5 && guard++ < 200000) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp; g.body.dead = false;
    if (g.night) for (const u of g.undead) if (u.deadT <= 0 && rnd() < 0.004) { u.hp = 0; u.deadT = 0.01; }
    if (g.home.stock.wood < 30) g.home.stock.wood += 1;
    if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
  }
  while (g.clock.t < 120) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.(); g.banner = null;
});

/** 一つのシーンを撮る。setup はページでシーンを作り、カメラを決める。 */
async function shoot(p, shot, setup, arg) {
  if (!want(shot.name)) return;
  await p.evaluate(() => { const T = window.__T; T.stats = { combo3: 0, parry: 0, arrows: 0 }; T.restLen = null; T.arrowS = null; T.step = null; T.renderT = null; T.rest = 0; T.tired = false; T.drawT = 0; });
  // シーンの場所がこの世界にない時（別のシード）は、setup が理由を返す。そのシーンは撮らずに先へ進む。
  // 前に撮った素材は先に消す（飛ばしたシーンに、別の世界の画像が残らないように）。
  const dir = path.join(OUT, shot.name);
  fs.rmSync(dir, { recursive: true, force: true });
  const skip = await p.evaluate(setup, arg ?? null);
  if (typeof skip === 'string') { console.log(`撮らなかった：${shot.name}（${skip}）`); return; }
  await p.evaluate(() => window.__T.preroll());
  const n = Math.round(shot.sec * FPS);
  fs.mkdirSync(dir, { recursive: true });
  const keep = PREVIEW ? new Set([0, Math.floor(n / 2), n - 1]) : null;
  for (let i = 0; i < n; i++) {
    await p.evaluate(({ i, n, name }) => {
      const T = window.__T;
      const t = i / 30;
      if (name === 'title') {
        T.title.style.display = 'flex';
        T.embers(t);
        const a = (x) => String(Math.max(0, Math.min(1, x)));
        T.logo.style.opacity = a((t - 0.15) / 0.6);
        T.logo.style.transform = `scale(${1.06 - 0.06 * Math.min(1, t / 2.5)})`;
        T.sub.style.opacity = a((t - 0.8) / 0.5);
        return;
      }
      T.title.style.display = 'none';
      T.frame = i;
      if (T.step) T.step(i, n); else T.sim(1 / 30);
      T.draw(i / (n - 1), 1 / 30);
    }, { i, n, name: shot.name });
    if (!keep || keep.has(i)) await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.png`) });
  }
  console.log(`撮った：${shot.name}（${n} コマ）`, JSON.stringify(await p.evaluate(() => window.__T.stats)));
  if (!['death', 'choose', 'grave', 'title'].includes(shot.name) && await p.evaluate(() => !!window.__av.game.lifeOver)) console.log(`！ ${shot.name} の間に主人公の一生が閉じた（後の場面が狂う）`);
  if (process.env.DBG) console.log(await p.evaluate(() => { const g = window.__av.game, k = g.body, r = g.heroRid != null ? g.resident(g.heroRid) : null; return JSON.stringify({ lo: g.lifeOver, down: k.down, dead: k.dead, act: k.action, life: !!g.lifeOver, alive: r?.alive, hp: k.hp, max: k.maxHp }); }));
}
const S = Object.fromEntries(SHOTS.map((s) => [s.name, s]));

// ---- 聖都（昼。聖域の白い台と大聖堂へ、広場の側からゆっくり寄る）
await shoot(p, S.holy, () => {
  const { game: g } = window.__av, T = window.__T;
  const pl = g.world.holy?.plan;
  if (!pl) return '聖都がない';
  g.undead.length = 0;
  g.weather = 'clear'; g.applyWeather?.();
  const cat = pl.pieces.find((q) => q.type === 'cathedral');
  if (!cat) return '大聖堂がない';
  const main = Math.atan2(pl.plaza.y - cat.y, pl.plaza.x - cat.x);
  const ri = ((Math.round((Math.PI / 2 - main) / (Math.PI / 4)) % 8) + 9) % 8;
  g.body.x = pl.plaza.x; g.body.y = pl.plaza.y; // 主人公は広場に（都の住民を動かすため）
  T.hero = 'idle';
  const k = pl.precinct.r;
  const cx = pl.precinct.x + Math.cos(main) * k * 0.55, cy = pl.precinct.y + Math.sin(main) * k * 0.55;
  T.cam = { x0: cx + Math.cos(main) * 60, y0: cy + Math.sin(main) * 60, x1: cx, y1: cy, f0: 0.045, f1: 0.055, rot: ri, a0: 0.22, a1: 0.42 }; // 45° の刻みから外した斜めの向きで、ゆっくり回り込む
});

// ---- 特別な場所：処刑場の丘（絞首台の下で、場所の主に盾と剣で挑む）
await shoot(p, S.gallows, () => {
  const { game: g } = window.__av, T = window.__T;
  const s = g.world.sites.find((x) => x.special === 'gallows');
  if (!s) return '処刑場の丘がない';
  g.undead.length = 0;
  // 場所の主が湧くまで、主人公を場所の中で少し待たせる。
  g.body.x = s.x + 10; g.body.y = s.y + 40;
  for (let i = 0; i < 120; i++) g.update(1 / 60, null);
  g.body.offhand = 'shield';
  T.hero = 'fight';
  T.track = null;
  // 丘の上の絞首台と場所の主が、穢れの暗さと夜に沈まないよう、描く時だけ昼の光にする。
  T.renderT = (gg) => T.Ti.dayLen(gg.cal, gg.clock.day) * 0.35;
  T.cam = { track: true, dx: -50, dy: -60, x0: 0, y0: 0, x1: 0, y1: 0, f0: 0.17, f1: 0.19, rot: 0 };
});

// ---- 村へ寄る（引きから、住民が働く昼の村へ）
await shoot(p, S.village, () => {
  const { game: g } = window.__av, T = window.__T;
  g.undead.length = 0;
  while (g.clock.t < 150) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.();
  const vx = g.world.vx, vy = g.world.vy;
  g.body.x = vx - 30; g.body.y = vy + 70; g.body.offhand = 'shield';
  T.hero = 'walk'; T.walk = { x: 0.7, y: -0.2 };
  T.cam = { x0: vx - 20, y0: vy + 20, x1: vx + 10, y1: vy + 20, f0: 0.05, f1: 0.095, rot: 1 };
});

// ---- 3. 弔い（墓地で司祭が亡骸を弔う。曇りの朝）
await shoot(p, S.funeral, async () => {
  const { game: g } = window.__av, T = window.__T;
  const F = await import('/src/game/funeral.ts');
  const R = await import('/src/game/residents.ts');
  g.undead.length = 0;
  g.weather = 'cloudy'; g.applyWeather?.();
  const h = g.home;
  if (!g.living.some((x) => x.job === 'priest')) g.makeResident(h.id, 'm', 50, 'priest', 'founder', h.x, h.y + 40);
  ['farmer', 'gatherer', 'farmer'].forEach((j, i) => g.makeResident(h.id, i % 2 ? 'm' : 'f', 24 + i * 5, j, 'founder', h.x - 30 + i * 14, h.y + 60));
  R.assignHomes(g, h);
  const gp = F.graveplots(g, h)[0];
  if (!gp) return '墓地がない';
  gp.graves = g.residents.filter((x) => !x.alive).map((x) => x.id).slice(0, 5);
  while (gp.graves.length < 5) {
    const v = g.makeResident(h.id, 'm', 40, 'farmer', 'founder', gp.x, gp.y); v.alive = false; v.deathDay = g.clock.day - 1; v.deathCause = '夜襲で屍者に襲われた'; v.rest = 'buried'; gp.graves.push(v.id);
  }
  const vic = g.living.filter((x) => x.age >= 15 && x.job !== 'priest').slice(0, 2);
  vic.forEach((v) => R.die(g, v, '夜襲で屍者に襲われた'));
  const cs = g.corpses.filter((c) => c.sid === h.id);
  cs.forEach((c, i) => { c.x = gp.x - 14 + i * 26; c.y = gp.y + gp.d / 2 + 10; c.staged = true; });
  const pr = g.living.find((x) => x.job === 'priest');
  if (pr && cs[0]) { pr.inside = null; pr.x = cs[0].x + 4; pr.y = cs[0].y + 10; pr.task = { kind: 'rite', phase: 1, t: 2, targetId: cs[0].id, x: cs[0].x, y: cs[0].y }; pr.state = 'work'; pr.heading = -Math.PI / 2; }
  // 弔いに立ち会う住民。
  g.living.filter((x) => x !== pr && x.alive && x.age >= 12).slice(0, 3).forEach((x, i) => { x.inside = null; x.task = null; x.moving = false; x.x = gp.x - 30 + i * 22; x.y = gp.y + gp.d / 2 + 40; x.heading = -Math.PI / 2; });
  g.body.x = gp.x + 46; g.body.y = gp.y + gp.d / 2 + 34; g.body.offhand = 'shield'; g.body.facing = -Math.PI / 2;
  T.hero = 'idle';
  const fx = cs[0] ? cs[0].x + 10 : gp.x, fy = cs[0] ? cs[0].y + 4 : gp.y + 30;
  T.cam = { x0: fx - 14, y0: fy + 6, x1: fx + 4, y1: fy - 2, f0: 0.14, f1: 0.158, rot: 0 };
});

// ---- 冒頭：夜の墓所で、死者が土の下から一体ずつ這い出す
await shoot(p, S.emerge, async () => {
  const { game: g } = window.__av, T = window.__T;
  const U = await import('/src/game/undead.ts');
  const dl = T.Ti.dayLen(g.cal, g.clock.day);
  if (!g.night) while (g.clock.t < dl + 40) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.();
  g.undead.length = 0;
  const s = g.world.sites.find((x) => x.kind === 'graveyard' && x.name.startsWith(g.home.name)) ?? g.world.sites.find((x) => x.kind === 'graveyard');
  if (!s) return '墓所がない';
  // 主人公は画面の外の近く（墓所のまわりを一人ずつ動かすため）。死者は主人公でなく、集落の方を向いて出る。
  g.body.x = s.x + 160; g.body.y = s.y + 160;
  T.hero = 'idle';
  // 墓の列のあちこちから、間をずらして這い出す（数が増えていく）。
  const spots = [[-10, 8, 0], [22, -6, 12], [-34, -18, 26], [40, 20, 40], [4, -34, 52], [-46, 22, 64], [30, -30, 76], [-20, 36, 88]];
  const kinds = ['zombie', 'skeleton', 'zombie', 'zombie', 'skeleton', 'zombie', 'bloated', 'zombie'];
  T.step = (i) => {
    for (const [j, [dx, dy, at]] of spots.entries()) if (i === at) {
      const u = g.spawnUndead(kinds[j], s.x + dx, s.y + dy, -1);
      u.sid = g.home.id;
      U.riseFromGround(g, u, 1.5);
    }
    T.sim(1 / 30);
  };
  // 夜のまま動かし、描く時だけ暮れきる前の光にする（闇に沈むと這い出す姿が読めない）。
  T.track = null;
  T.renderT = (gg) => T.Ti.dayLen(gg.cal, gg.clock.day) - 3;
  T.cam = { track: 'undead', dx: 0, dy: -72, x0: s.x - 10, y0: s.y + 8, x1: 0, y1: 0, f0: 0.28, f1: 0.31, rot: 0 };
});

// ---- 冒頭：濃い野の石橋。靄の中を、地の下から出た死者の群れがさまよう
await shoot(p, S.horde, async () => {
  const { game: g } = window.__av, T = window.__T;
  const W = await import('/src/game/wander.ts');
  g.undead.length = 0;
  // いちばん濃い野にかかる石の橋。
  let br = null, bw = -1;
  for (const b of g.world.bridges) if (b.kind === 'stone') { const w = W.wildAt(g, b.x, b.y); if (w > bw) { bw = w; br = b; } }
  if (!br) return '石の橋がない';
  // 夜にする（冒頭の墓所のシーンを撮らない時も、夜の群れになるように）。
  const dl = T.Ti.dayLen(g.cal, g.clock.day);
  if (!g.night) while (g.clock.t < dl + 40) g.update(1 / 30, null);
  const src = W.sourceAt(g, br.x, br.y);
  const roster = src ? W.rosterAt(g, src, br.x, br.y) : { w: { zombie: 1 } };
  const ks = Object.keys(roster.w).sort((a, b) => roster.w[b] - roster.w[a]);
  // 橋の手前の岸に群れを置き、橋へ向かってさまよわせる。
  const ax = Math.cos(br.ang), ay = Math.sin(br.ang);
  for (let i = 0; i < 18; i++) {
    const along = -br.half - 30 - (i % 6) * 18, side = ((i * 37) % 11 - 5) * 9;
    const x = br.x + ax * along - ay * side, y = br.y + ay * along + ax * side;
    const kind = i % 5 === 3 && ks[1] ? ks[1] : ks[0];
    const u = g.spawnUndead(kind, x, y, -1);
    u.wander = true; u.anchor = { x: br.x + ax * (br.half + 120), y: br.y + ay * (br.half + 120), r: 60 };
  }
  // 主人公は橋の向こう岸の外に（一人ずつ動かすため。群れは主人公でなく持ち場へ歩く）。
  g.body.x = br.x + ax * (br.half + 520); g.body.y = br.y + ay * (br.half + 520);
  T.hero = 'idle';
  for (let i = 0; i < 30; i++) g.update(1 / 30, null);
  T.renderT = (gg) => T.Ti.dayLen(gg.cal, gg.clock.day) - 3; // 夜のままでは暗すぎて群れが読めない（暮れきる直前の光で描く）
  T.cam = { x0: br.x - ax * 50, y0: br.y - ay * 50 - 30, x1: br.x - ax * 20, y1: br.y - ay * 20 - 30, f0: 0.15, f1: 0.165, rot: 0 };
  T.stats.info = `石橋 ${Math.round(br.x)},${Math.round(br.y)} 濃さ${bw.toFixed(2)} ${ks.join('/')}`;
});

// ---- 1. 夜の襲撃（破られた門から死霊が流れ込み、松明を掲げた騎士が迎え撃つ）
const siegeSetup = async (o) => {
  const { game: g } = window.__av, T = window.__T;
  const Ti = T.Ti;
  const dl = Ti.dayLen(g.cal, g.clock.day);
  if (!g.night) while (g.clock.t < dl + 50) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.();
  g.undead.length = 0;
  const gate = g.home.gates[0];
  if (!gate) return '門がない';
  // 家の集落の、今の輪の門を破る（輪の区画の番号は、ほかの集落やもとの小さな輪でも同じ番号を使う）。
  const Bd = await import('/src/game/buildings.ts'), R = await import('/src/game/ring.ts');
  const gb = g.bOf(g.home).find((b) => b.ring === gate.ring && Bd.isGate(b.type) && R.wallLv(b, g.home) === R.ringLv(g.home));
  if (gb) { gb.hp = 0; gb.broken = true; g.navDirty = true; }
  const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle); // 内向き
  const kx = gate.x + ox * o.inner, ky = gate.y + oy * o.inner;
  g.body.x = kx; g.body.y = ky; g.body.offhand = o.offhand ?? 'torch';
  const kinds = o.kinds;
  kinds.forEach((kind, i) => {
    const d = o.d0 + i * o.step, s = ((i * 37) % 7 - 3) * 12;
    const u = g.spawnUndead(kind, kx - ox * d - oy * s, ky - oy * d + ox * s, g.home.id);
    u.siteId = 0;
  });
  for (let i = 0; i < 6; i++) g.update(1 / 60, null);
  T.hero = 'fight'; T.swing = 0; T.restLen = o.restLen ?? null;
  T.track = null;
  T.cam = { track: true, dx: 0, dy: 6, x0: 0, y0: 0, x1: 0, y1: 0, f0: o.f0, f1: o.f1, rot: o.rot ?? 0 };
  if (o.dieAt) {
    const Body = await import('/src/game/body.ts');
    T.step = (i) => {
      if (i === o.dieAt) { T.alive = false; T.hero = 'idle'; Body.heroDies(g, '夜襲で屍者に倒された'); g.lifeOverT = 0; T.slow = 0; }
      if (!g.lifeOver) { T.sim(1 / 30); return; }
      // 死んだ瞬間は世界の進みを遅くする（main と同じ。1/60 刻みで溜めて進める）。
      T.slow += (1 / 30) * T.DeathMoment.now(g).scale;
      const steps = Math.floor(T.slow * 60); T.slow -= steps / 60;
      if (steps > 0) T.sim(steps / 60);
      g.lifeOverT += 1 / 30;
    };
  }
};
await shoot(p, S.siege, siegeSetup, { inner: 60, d0: 36, step: 13, kinds: ['zombie', 'zombie', 'skeleton', 'zombie', 'wraith', 'zombie', 'bloated', 'skeleton', 'zombie', 'zombie', 'banner', 'zombie'], f0: 0.115, f1: 0.135 });

// ---- 5. 決戦の寄り（近くで斬り結ぶ）
await shoot(p, S.clash, siegeSetup, { inner: 40, d0: 24, step: 10, kinds: ['skeleton', 'zombie', 'zombie', 'skeleton', 'zombie'], restLen: 0.9, f0: 0.2, f1: 0.22, rot: 7, offhand: 'shield' });

// ---- 見張り台から射る（夜。柵の外から寄る群れへ、主人公が弓を引く）
await shoot(p, S.archer, () => {
  const { game: g } = window.__av, T = window.__T;
  const Watch = T.Watch;
  // 夜にする（夜襲のシーンを撮らずに、このシーンだけ撮り直す時も夜になるように）。
  const dl = T.Ti.dayLen(g.cal, g.clock.day);
  if (!g.night) while (g.clock.t < dl + 50) g.update(1 / 30, null);
  g.undead.length = 0;
  // 見張り台か石壁の石段に登らせ、登り切った所から始める。家の集落で登れなければ（村が育って輪が広がると、
  // 前からの台は輪の内に取り残されて登れない）、近い集落から順に探す。
  const sites = [g.home, ...g.settlements.filter((s) => s !== g.home && !s.fallen).sort((a, b) => Math.hypot(a.x - g.home.x, a.y - g.home.y) - Math.hypot(b.x - g.home.x, b.y - g.home.y))];
  // 登れても、足もとの壁が塞がれていたりすると、すぐ降ろされる。少し進めて上に居続けるのを確かめてから決める。
  // 見張り台を先に、石段は後に試す。
  const stays = () => {
    const e = Watch.heroAloft(g);
    if (!e) return false;
    e.h = 1; Watch.placeAloft(g.body, e);
    for (let i = 0; i < 30; i++) g.update(1 / 60, null);
    return !!Watch.heroAloft(g);
  };
  let ok = false, h = g.home;
  for (const pass of ['tower', 'stair']) {
    for (const s of sites) {
      h = s;
      // 前のシーン（夜襲）で壊した建物を直し、建てかけの見張り台は建て終える（壊れた台・建てかけの台には登れない）。
      for (const b of g.bOf(s)) {
        if (b.broken) { b.broken = false; b.hp = b.maxHp; g.navDirty = true; }
        if (b.type === 'watchtower' && b.progress < 1) { b.progress = 1; g.navDirty = true; }
      }
      const feet = pass === 'tower' ? g.bOf(s).filter((b) => b.type === 'watchtower').map((b) => ({ x: b.x, y: b.y }))
        : g.bOf(s).filter((b) => Watch.hasStair(b)).map((b) => Watch.stairOf(b).foot);
      if (!feet.length) continue;
      g.body.x = feet[0].x; g.body.y = feet[0].y;
      for (let i = 0; i < 2; i++) g.update(1 / 60, null); // 歩行グリッドを、直した建物に合わせて作り直す
      for (const f of feet) {
        for (let r = 0; r < 70 && !ok; r += 3) for (let a = 0; a < 24 && !ok; a++) {
          g.body.x = f.x + Math.cos(a / 24 * Math.PI * 2) * r; g.body.y = f.y + Math.sin(a / 24 * Math.PI * 2) * r;
          if (Watch.heroClimbAt(g, g.body.x, g.body.y) && Watch.heroClimb(g)) { ok = stays(); if (!ok) Watch.clearHero(g); }
        }
        if (ok) break;
      }
      if (ok) break;
    }
    if (ok) break;
  }
  if (!ok) return '登れる見張り台・石段がない';
  h.arrows = 60;
  T.arrowS = h;
  const e = Watch.heroAloft(g);
  if (e) { e.h = 1; Watch.placeAloft(g.body, e); }
  const px = e ? e.perch.x : g.body.x, py = e ? e.perch.y : g.body.y;
  // 外向き（輪の中心から見張り台へ）に群れを置く。
  const ax = px - h.x, ay = py - h.y, al = Math.hypot(ax, ay) || 1, ox = ax / al, oy = ay / al;
  ['zombie', 'zombie', 'skeleton', 'zombie', 'zombie', 'wraith', 'zombie', 'bloated', 'zombie', 'skeleton', 'zombie', 'zombie'].forEach((kind, i) => {
    const d = 70 + i * 11, sd = ((i * 37) % 9 - 4) * 14;
    g.spawnUndead(kind, px + ox * d - oy * sd, py + oy * d + ox * sd, h.id).siteId = 0;
  });
  g.body.offhand = 'torch';
  T.hero = 'archer'; T.drawT = 0;
  T.stats.info = `${h.name} で登った ${ok}`;
  // 夜のまま撮る（たいまつの灯りと、死者の輪郭の光で読める）。
  const cx = px + ox * 40, cy = py + oy * 40;
  T.cam = { x0: cx - oy * 10, y0: cy + ox * 10, x1: cx + oy * 10, y1: cy - ox * 10, f0: 0.12, f1: 0.13, rot: 0 };
});

// ---- 見張り台から降ろす
await p.evaluate(() => { const { game: g } = window.__av; window.__T.Watch.clearHero(g); g.undead.length = 0; });

// ---- 倒れる（門の前の乱戦の中で、主人公が倒れ伏す。dieAt のコマまで戦ってから倒れ、倒れた後は守らない。score.py の DIE_AT と合わせる）
await shoot(p, S.death, siegeSetup, { inner: 40, d0: 24, step: 10, kinds: ['skeleton', 'zombie', 'zombie', 'deadknight', 'zombie', 'skeleton', 'zombie', 'zombie'], f0: 0.22, f1: 0.26, rot: 7, offhand: 'shield', dieAt: 24 });

// ---- 続ける人を選ぶ（ゲームの画面そのもの）
await shoot(p, S.choose, async () => {
  const { game: g, ui } = window.__av, T = window.__T;
  if (!g.lifeOver) return '一生が閉じていない（倒れる場面を撮っていない）';
  document.body.classList.add('tr-ui');
  T.stats.info = `lifeOver ${!!g.lifeOver}`;
  ui.successorList(g, () => {}, () => {}, null);
  T.step = () => {}; // 世界は止めて、画面だけ映す
});

// ---- 継ぐ（朝の墓地。新しい墓の前に、続ける人が立つ。引くと村は動いている）
await shoot(p, S.grave, async () => {
  const { game: g, ui } = window.__av, T = window.__T;
  const Review = await import('/src/game/review.ts');
  const F = await import('/src/game/funeral.ts');
  ui.closeModal?.();
  document.body.classList.remove('tr-ui');
  const dead = g.lifeOver ? g.resident(g.lifeOver.rid) : undefined;
  if (!dead) return '一生が閉じていない（倒れる場面を撮っていない）';
  const cs = Review.successors(g, dead).filter((c) => c.rid >= 0);
  const pick = cs.find((c) => c.kind === 'child') ?? cs.find((c) => c.kind === 'kin') ?? cs[0];
  if (!pick) return '続ける人がいない';
  const o = g.resident(pick.rid);
  Review.continueAs(g, dead, o);
  T.alive = true;
  g.undead.length = 0;
  // 朝へ。
  let guard = 0;
  while ((g.night || g.clock.t < T.Ti.dayLen(g.cal, g.clock.day) * 0.3) && guard++ < 60000) { g.update(1 / 30, null); g.undead.length = 0; }
  g.weather = 'clear'; g.applyWeather?.();
  // 前の自分を墓に納める（墓地の一つ目の墓地に）。
  const h = g.home;
  const gp = F.graveplots(g, h)[0];
  if (!gp) return '墓地がない';
  g.corpses = g.corpses.filter((c) => c.rid !== dead.id);
  dead.rest = 'buried';
  gp.graves ??= [];
  // 先に眠る者がいなければ足す（墓石の並びで、ここが墓地だと分かるように）。
  while (gp.graves.length < 4) {
    const v = g.makeResident(h.id, 'm', 40, 'farmer', 'founder', gp.x, gp.y); v.alive = false; v.deathDay = g.clock.day - 3; v.deathCause = '夜襲で屍者に襲われた'; v.rest = 'buried'; gp.graves.push(v.id);
  }
  if (!gp.graves.includes(dead.id)) gp.graves.push(dead.id);
  g.body.x = gp.x + 6; g.body.y = gp.y + gp.d / 2 + 18; g.body.facing = -Math.PI / 2;
  T.hero = 'idle';
  const fx = gp.x, fy = gp.y + 8;
  T.cam = { x0: fx, y0: fy, x1: (fx + h.x) / 2, y1: (fy + h.y) / 2, f0: 0.17, f1: 0.07, rot: 0 };
  T.stats.info = `${o.name}（${pick.kind}）`;
});

// ---- 題字
await shoot(p, S.title, () => { window.__T.cam = null; });

// ---- 字幕を透過 PNG に出力する（ゲームの画面を隠して、字幕だけを撮る）
if (want('captions')) {
  const dir = path.join(import.meta.dirname, 'out', 'captions');
  fs.mkdirSync(dir, { recursive: true });
  await p.addStyleTag({ content: '#app, .tr-vig, .tr-title { display: none !important; } html, body { background: transparent !important; }' });
  for (const [i, text] of CAPTIONS.entries()) {
    await p.evaluate((text) => { const c = window.__T.cap; c.textContent = text; c.style.opacity = '1'; c.style.transform = 'none'; }, text);
    await p.screenshot({ path: path.join(dir, `${i}.png`), omitBackground: true });
  }
  console.log(`字幕：${CAPTIONS.length}`);
}
await p.close();

// ---- タイムラプス（新しい世界の始まりから、人生と人生の間の早送りと同じ流し方で年を流す。§33 の 32）
if (want('lapse')) {
  const q = await openGame();
  await shoot(q, S.lapse, async () => {
    const { game: g } = window.__av, T = window.__T;
    const Flow = await import('/src/game/flow.ts');
    g.home.stock.wood += 300; g.home.stock.stone += 200; g.home.stock.food += 100;
    Flow.start(g, 3);
    // 1 コマで 2.5 日の 30 分の 1 を流す。描くのはいつも昼の同じ頃（昼と夜の明滅で、育つ様子が見えなくならないように）。
    T.step = () => { const d = g.clock.day; Flow.advance(g, 1e9, (T.Ti.dayLen(g.cal, d) + T.Ti.nightLen(g.cal, d)) * 2.5 / 30); };
    T.renderT = (gg) => T.Ti.dayLen(gg.cal, gg.clock.day) * 0.4;
    T.hero = 'idle';
    T.cam = { x0: g.home.x, y0: g.home.y + 10, x1: g.home.x, y1: g.home.y + 10, f0: 0.065, f1: 0.075, rot: 1 };
  });
  await q.close();
}

console.log(errs.join('\n') || 'no errors');
await b.close();
