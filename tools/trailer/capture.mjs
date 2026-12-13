// 告知の予告編（15 秒ほど）の絵を撮る。ゲームのループを止め、1 コマずつ世界を進めてカメラを動かし、描かせて撮る。
// 先に npm run dev を起動しておく。出力は tools/trailer/out/frames/<場面>/NNNN.png。動画にまとめるのは make.sh。
// 使い方：node tools/trailer/capture.mjs                 （すべての場面を撮る）
//        node tools/trailer/capture.mjs --preview       （場面ごとに頭・中・尻の 3 コマだけ撮る。確かめ用）
//        node tools/trailer/capture.mjs siege title     （場面の名前で絞る）
// 世界はシードから決まるので、同じシードなら同じ絵になる（粒と揺れの Math.random を除く）。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, 'out', 'frames');
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const PREVIEW = ARGS.includes('--preview');
const PICK = ARGS.filter((a) => !a.startsWith('--'));
const want = (n) => !PICK.length || PICK.includes(n);
const FPS = 30;
const SEED = Number(process.env.SEED || 12345);

// 編集の順の場面。秒は make.sh の字幕・音と合わせる。
const SHOTS = [
  { name: 'siege', sec: 2.8, text: '死者が起き上がり、国は滅んだ。' },
  { name: 'village', sec: 2.6, text: '焼け残った聖堂に、生き残りが身を寄せる。' },
  { name: 'funeral', sec: 2.4, text: 'あなたが倒れても、世は続く。' },
  { name: 'winter', sec: 2.4, text: '次は、子か、縁者か、見知らぬ誰かとして。' },
  { name: 'clash', sec: 1.6, text: '' },
  { name: 'title', sec: 3.2, text: '' },
];

const b = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
// ゲームのループ（requestAnimationFrame）を、こちらの合図で止められるようにする。
await p.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__freeze = false;
  window.requestAnimationFrame = (cb) => (window.__freeze ? 0 : raf(cb));
});
await p.goto(`${BASE}/`);
await p.evaluate(() => { try { localStorage.clear(); } catch {} });
await p.goto(`${BASE}/?seed=${SEED}&birth=knight`);
await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 60000 });
await p.waitForSelector('#loading', { state: 'detached', timeout: 60000 }).catch(() => {});
await p.waitForTimeout(500);

// 道具をページに置く：画面の HUD を隠し、字幕と題字の覆いを足し、1 コマ進めて描く関数を用意する。
await p.evaluate(async () => {
  window.__freeze = true;
  const Ti = await import('/src/game/time.ts');
  const { makeLogo } = await import('/src/ui/logo.ts');
  const st = document.createElement('style');
  st.textContent = `
    #app > .ui { display: none !important; }
    .tr-cap { position: fixed; left: 0; right: 0; bottom: 120px; text-align: center; font: 42px/1 'Shinonome', monospace;
      color: #efe3c4; letter-spacing: 4px; text-shadow: 0 3px 0 #000, 0 0 18px rgba(0,0,0,.9), 0 0 4px #000; opacity: 0; z-index: 50; }
    .tr-band { position: fixed; left: 0; right: 0; bottom: 0; height: 320px; z-index: 45; opacity: 0; pointer-events: none;
      background: linear-gradient(to top, rgba(4,3,4,.78) 0%, rgba(4,3,4,.55) 45%, rgba(4,3,4,0) 100%); }
    .tr-fade { position: fixed; inset: 0; background: #000; opacity: 0; z-index: 40; pointer-events: none; }
    .tr-vig { position: fixed; inset: 0; z-index: 30; pointer-events: none;
      background: radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%); }
    .tr-title { position: fixed; inset: 0; z-index: 60; background: #050405; display: none; flex-direction: column; align-items: center; justify-content: center; }
    .tr-title .logo { width: 1200px !important; height: 320px !important; margin: 0 !important; }
    .tr-title .logo canvas { width: 1200px !important; height: 320px !important; image-rendering: pixelated; display: block; }
    .tr-title .sub { font: 28px/1 'Shinonome', monospace; color: #b9a982; letter-spacing: 6px; margin-top: 18px; }
    .tr-title .cta { margin-top: 84px; font: 42px/1 'Shinonome', monospace; color: #f2e4bd; letter-spacing: 6px; padding: 18px 40px;
      border: 3px solid #8a7445; box-shadow: inset 0 0 0 3px #1b140c, 0 0 30px rgba(210,160,80,.18); background: #120d09; }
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
  const cta = document.createElement('div'); cta.className = 'cta'; cta.textContent = 'ウィッシュリストに追加'; title.appendChild(cta);
  await document.fonts.load("700 30px 'CinzelDeco'", 'LYCHGATE');
  await document.fonts.load("42px 'Shinonome'");

  const g0 = () => window.__av.game;
  const ease = (u) => u * u * (3 - 2 * u);
  let time = 1000;
  const T = (window.__T = {
    Ti, cap, band, fade, title, logo, sub, cta, emb,
    hero: 'idle', walk: null, cam: null, alive: true,
    /** 主人公を動かす：fight は近い死霊へ寄って斬る、walk は向きへ歩く。 */
    input() {
      const g = g0(), k = g.body;
      if (T.hero === 'walk' && T.walk) return { mx: T.walk.x, my: T.walk.y, aimX: k.x + T.walk.x * 40, aimY: k.y + T.walk.y * 40, attack: false, block: false, dodge: false, swap: false };
      if (T.hero !== 'fight') return null;
      let best = null, bd = 1e9;
      for (const u of g.undead) { if (u.hp <= 0 || u.deadT > 0) continue; const d = Math.hypot(u.x - k.x, u.y - k.y); if (d < bd) { bd = d; best = u; } }
      if (!best || bd > 220) return { mx: 0, my: 0, aimX: k.x, aimY: k.y - 10, attack: false, block: false, dodge: false, swap: false };
      const dx = (best.x - k.x) / bd, dy = (best.y - k.y) / bd;
      const near = bd < 20;
      T.swing = (T.swing ?? 0) + 1;
      return { mx: near ? 0 : dx, my: near ? 0 : dy, aimX: best.x, aimY: best.y, attack: bd < 28 && T.swing % 14 === 0, block: false, dodge: false, swap: false };
    },
    /** 世界を dt 秒進める（1/60 刻み）。主人公は撮影のため倒れない。 */
    sim(dt) {
      const g = g0();
      for (let i = 0; i < Math.round(dt * 60); i++) {
        g.update(1 / 60, T.input());
        if (T.alive) { g.body.hp = g.body.maxHp; g.body.dead = false; }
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
        r.cam.fit(innerHeight);
        r.cam.rotIndex = c.rot ?? 0;
        r.cam.angle = r.cam.aim() + (c.a0 ?? 0) + ((c.a1 ?? 0) - (c.a0 ?? 0)) * e;
        let tx = c.x0 + (c.x1 - c.x0) * e, ty = c.y0 + (c.y1 - c.y0) * e;
        if (c.track) {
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
      r.render(g, dt, { prompt: null, tracked: null, time });
    },
    /** 撮る前に、カメラの道筋の絵を焼いておく（地面の塊と積み重ねの絵が、撮っている間に現れないように）。 */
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
});

// 村を数日育てる（撮影用に騎士を守り、資材を少し足す。shots:game と同じ）。
await p.evaluate(() => {
  const g = window.__av.game;
  g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
  let guard = 0;
  while (g.clock.day < 5 && guard++ < 200000) {
    g.update(1 / 30, null);
    g.body.hp = g.body.maxHp; g.body.dead = false;
    if (g.night) for (const u of g.undead) if (u.deadT <= 0 && Math.random() < 0.004) { u.hp = 0; u.deadT = 0.01; }
    if (g.home.stock.wood < 30) g.home.stock.wood += 1;
    if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
  }
  while (g.clock.t < 120) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.(); g.banner = null;
});

/** 一つの場面を撮る。setup はページで場面を作り、カメラを決める。 */
async function shoot(shot, setup, arg) {
  if (!want(shot.name)) return;
  await p.evaluate(setup, arg ?? null);
  await p.evaluate(() => window.__T.preroll());
  const n = Math.round(shot.sec * FPS);
  const dir = path.join(OUT, shot.name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const keep = PREVIEW ? new Set([0, Math.floor(n / 2), n - 1]) : null;
  for (let i = 0; i < n; i++) {
    await p.evaluate(({ i, n, text, name }) => {
      const T = window.__T;
      const t = i / 30;
      // 字幕：入って 0.25 秒で浮かび、終わりの 0.3 秒で消える。
      const fin = Math.min(1, (t - 0.25) / 0.35), fout = Math.min(1, (n / 30 - 0.1 - t) / 0.3);
      T.cap.textContent = text;
      T.cap.style.opacity = text ? String(Math.max(0, Math.min(fin, fout))) : '0';
      // 字幕の下の暗い帯（雪の白の上でも読めるように）。字幕より少し早く入り、少し遅く消える。
      T.band.style.opacity = text ? String(Math.max(0, Math.min(1, t / 0.3, (n / 30 - t) / 0.2))) : '0';
      T.cap.style.transform = `translateY(${Math.round((1 - Math.max(0, Math.min(1, fin))) * 8)}px)`;
      if (name === 'title') {
        T.title.style.display = 'flex';
        T.embers(t);
        const a = (x) => String(Math.max(0, Math.min(1, x)));
        T.logo.style.opacity = a((t - 0.15) / 0.6);
        T.logo.style.transform = `scale(${1.06 - 0.06 * Math.min(1, t / 2.5)})`;
        T.sub.style.opacity = a((t - 0.8) / 0.5);
        T.cta.style.opacity = a((t - 1.3) / 0.4);
        T.fade.style.opacity = a((t - (n / 30 - 0.35)) / 0.35);
        return;
      }
      T.title.style.display = 'none';
      // 最初の場面だけ半ばの闇から入る（最初のコマが自動再生の見出しの絵になるので、真っ黒にしない）。
      T.fade.style.opacity = name === 'siege' ? String(Math.max(0, 0.5 * (1 - t / 0.4))) : '0';
      T.sim(1 / 30);
      T.draw(i / (n - 1), 1 / 30);
    }, { i, n, text: shot.text, name: shot.name });
    if (!keep || keep.has(i)) await p.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.png`) });
  }
  console.log(`撮った：${shot.name}（${n} コマ）`);
}
const S = Object.fromEntries(SHOTS.map((s) => [s.name, s]));

// ---- 2. 昼の村（育った村を、住民が働く昼に、ゆっくり横切る）
await shoot(S.village, () => {
  const { game: g } = window.__av, T = window.__T;
  g.undead.length = 0;
  while (g.clock.t < 150) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.();
  const vx = g.world.vx, vy = g.world.vy;
  g.body.x = vx - 30; g.body.y = vy + 70; g.body.offhand = 'shield';
  T.hero = 'walk'; T.walk = { x: 0.7, y: -0.2 };
  T.cam = { x0: vx - 50, y0: vy + 35, x1: vx + 20, y1: vy + 15, f0: 0.092, f1: 0.102, rot: 1 };
});

// ---- 3. 弔い（墓地で司祭が亡骸を弔う。曇りの朝）
await shoot(S.funeral, async () => {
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

// ---- 1. 夜の襲撃（破られた門から死霊が流れ込み、松明を掲げた騎士が迎え撃つ）
const siegeSetup = (o) => {
  const { game: g } = window.__av, T = window.__T;
  const Ti = T.Ti;
  const dl = Ti.dayLen(g.cal, g.clock.day);
  if (!g.night) while (g.clock.t < dl + 50) g.update(1 / 30, null);
  g.weather = 'clear'; g.applyWeather?.();
  g.undead.length = 0;
  const gate = g.home.gates[0];
  const gb = g.buildings.find((b) => b.ring === gate.ring);
  if (gb) { gb.hp = 0; gb.broken = true; g.navDirty = true; }
  const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle); // 内向き
  const kx = gate.x + ox * o.inner, ky = gate.y + oy * o.inner;
  g.body.x = kx; g.body.y = ky; g.body.offhand = 'torch';
  const kinds = o.kinds;
  kinds.forEach((kind, i) => {
    const d = o.d0 + i * o.step, s = ((i * 37) % 7 - 3) * 12;
    const u = g.spawnUndead(kind, kx - ox * d - oy * s, ky - oy * d + ox * s, g.home.id);
    u.siteId = 0;
  });
  for (let i = 0; i < 6; i++) g.update(1 / 60, null);
  T.hero = 'fight'; T.swing = 0;
  T.track = null;
  T.cam = { track: true, dx: 0, dy: 6, x0: 0, y0: 0, x1: 0, y1: 0, f0: o.f0, f1: o.f1, rot: o.rot ?? 0 };
};
await shoot(S.siege, siegeSetup, { inner: 60, d0: 36, step: 13, kinds: ['zombie', 'zombie', 'skeleton', 'zombie', 'wraith', 'zombie', 'bloated', 'skeleton', 'zombie', 'zombie', 'banner', 'zombie'], f0: 0.115, f1: 0.135 });

// ---- 5. 決戦の寄り（近くで斬り結ぶ）
await shoot(S.clash, siegeSetup, { inner: 40, d0: 24, step: 10, kinds: ['skeleton', 'zombie', 'zombie', 'deadknight', 'zombie', 'skeleton', 'zombie'], f0: 0.15, f1: 0.17, rot: 7 });

// ---- 4. 冬の村（雪の中、主人公が足跡を残して歩く）
await shoot(S.winter, async () => {
  const { game: g } = window.__av, T = window.__T;
  g.undead.length = 0;
  const Ti = T.Ti;
  // 冬の日の昼へ（雪の積もりは季節の進みで決まる）。
  let d = g.clock.day; while (Ti.seasonOf(g.cal, d) !== 3) d++;
  g.clock.day = d + Math.floor(g.cal.plan[3] / 2); g.clock.t = Ti.dayLen(g.cal, g.clock.day) * 0.3;
  g.weather = 'snow'; g.applyWeather?.();
  for (let i = 0; i < 120; i++) g.update(1 / 30, null);
  g.undead.length = 0;
  const vx = g.world.vx, vy = g.world.vy;
  g.body.x = vx + 40; g.body.y = vy + 120; g.body.offhand = 'torch';
  T.hero = 'walk'; T.walk = { x: -0.35, y: -0.94 };
  // 地面の雪の段の替わりを済ませる（替わり目は少しずつ重ねて描くので、時を流しながら描く）。
  for (let i = 0; i < 150; i++) { T.draw(0, 1 / 30); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 20)); }
  g.body.x = vx + 40; g.body.y = vy + 120;
  T.cam = { x0: vx + 30, y0: vy + 80, x1: vx + 20, y1: vy + 40, f0: 0.085, f1: 0.095, rot: 3 };
});

// ---- 6. 題字
await shoot(S.title, () => { window.__T.cam = null; });

console.log(errs.join('\n') || 'no errors');
await b.close();
