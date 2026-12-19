// 置き場所の見比べ（設計書 §15「置き場所の決まり」）：同じシーン（町の跡・飢えの町の穢れの元・渡し場の町・冬の村・野原）を、同じ寄せと時刻で撮る。
// 先に npm run dev を起動しておく。出力は tools/screens/out/place/。ウィンドウは 1920×1080 の等倍が既定（SHOTS_SIZE で変えられる）。
// 使い方：npm run shots:place                       （シード 12345・7・99 の町の跡と、飢えの町の穢れの元・冬の村・野原・特別な場所）
//        npm run shots:place -- --seeds 3,4 ruin    （シードを選ぶ・シーンの名前の一部で絞る）
//        npm run shots:place -- --decor on,off      （地面の小物を描いた姿と消した姿を並べて撮る。名前の末尾に付く）
//        npm run shots:place -- --rots 0,2,4,6      （カメラを回した向き（0〜7、45° ずつ）でも撮る。名前の末尾に _r2 のように付く。0 は付かない）
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const OUT = path.join(import.meta.dirname, 'out', 'place');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const opt = (k, d) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : d; };
const SEEDS = opt('--seeds', '12345,7,99').split(',').map(Number);
const DECOR = opt('--decor', '').split(',').filter(Boolean);
const PICK = ARGS.filter((a, i) => !a.startsWith('--') && !ARGS[i - 1]?.startsWith('--'));
const want = (n) => !PICK.length || PICK.some((t) => n.includes(t));
const [VW, VH] = (process.env.SHOTS_SIZE || '1920x1080').split('x').map(Number);
const FRAME = Number(opt('--frame', '0.12'));
const ROTS = opt('--rots', '0').split(',').map(Number);

const b = await chromium.launch();
const errs = [];
const done = [];
for (const seed of SEEDS) {
  const p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/?seed=${seed}&birth=knight`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  if (process.env.PLACE_OLDROAD) await p.evaluate((v) => { globalThis.PLACE_OLDROAD = v; }, process.env.PLACE_OLDROAD);
  const scenes = await p.evaluate(async () => {
    const g = window.__av.game;
    const { seasonOf, seasonDay } = await import('/src/game/time.ts');
    const { WORLD_W, WORLD_H } = await import('/src/game/constants.ts');
    const out = [];
    // 町の跡：いちばん近い二つ。
    const ruins = g.world.sites.filter((s) => s.kind === 'ruin').sort((a, b) => Math.hypot(a.x - g.world.vx, a.y - g.world.vy) - Math.hypot(b.x - g.world.vx, b.y - g.world.vy));
    ruins.slice(0, 2).forEach((s, i) => out.push({ name: `ruin${i}`, x: s.x, y: s.y + 20, winter: false, site: s.id }));
    // 渡し場の町：町の中心と川べりの桟橋の間に寄せる（桟橋は町の円の外のこともある）。
    let fi = 0;
    for (const t of g.world.towns) {
      if (t.kind !== 'ferry') continue;
      const tail = fi++ ? String(fi - 1) : '';
      const s = g.world.sites[t.siteId];
      const L = t.landing ?? t.mark;
      out.push({ name: `ferry${tail}`, x: (s.x + L.x) / 2, y: (s.y + L.y) / 2 + 20, winter: false, site: s.id, frame: 0.05 });
      out.push({ name: `ferry_near${tail}`, x: L.x, y: L.y + 10, winter: false, site: s.id, frame: 0.14, hero: 24 });
      // 桟橋の板の上に立つ主人公（板・杭との前後を見る）：水の上へ、杭の間ほど出た所。
      if (t.landing) {
        const dx = -Math.sin(L.rot), dy = Math.cos(L.rot);
        out.push({ name: `ferry_near_deck${tail}`, x: L.x, y: L.y, winter: false, site: s.id, frame: 0.14, at: { x: L.x + dx * 18, y: L.y + dy * 18 } });
      }
    }
    // 飢えで落ちた町の穢れの元（空の蔵と骸の場面）。
    g.world.sites.filter((s) => s.source?.cause === 'famine').forEach((s, i) => out.push({ name: `famine${i}`, x: s.sourceX, y: s.sourceY + 10, winter: false, site: s.id, frame: 0.14, hero: 70 }));
    // 野原：集落から少し離れた、草地の多い所。
    let fx = g.world.vx + 520, fy = g.world.vy + 160;
    for (let t = 0; t < 200; t++) {
      const a = t * 2.4, d = 500 + (t % 7) * 80;
      const x = g.world.vx + Math.cos(a) * d, y = g.world.vy + Math.sin(a) * d;
      if (g.world.groundAt(x, y) === 0 && !g.world.sites.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 150)) { fx = x; fy = y; break; }
    }
    out.push({ name: 'field', x: fx, y: fy, winter: false });
    // 小物の多い所：水辺・森の際・古戦場・崖のある高地（集落と場所から離れた、いちばん近い所）。
    const W = g.world;
    const away = (x, y) => !W.sites.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 120) && !W.starts.some((s) => Math.hypot(s.x - x, s.y - y) < 500) && x > 300 && y > 300 && x < WORLD_W - 300 && y < WORLD_H - 300;
    const nearest = (test) => {
      for (let d = 300; d < 3000; d += 60)
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2 + d * 0.01, x = W.vx + Math.cos(a) * d, y = W.vy + Math.sin(a) * d;
          if (away(x, y) && test(x, y)) return { x, y };
        }
      return null;
    };
    const water = nearest((x, y) => { const e = W.waterEdge(x, y); return e > 25 && e < 60 && W.groundAt(x, y) !== 1; });
    if (water) out.push({ name: 'water', ...water, winter: false });
    const edge = nearest((x, y) => W.groundAt(x, y) === 0 && [[90, 0], [-90, 0], [0, 70], [0, -70]].some(([dx, dy]) => W.groundAt(x + dx, y + dy) === 2));
    if (edge) out.push({ name: 'forest_edge', ...edge, winter: false });
    const b = W.history.battle;
    out.push({ name: 'battle', x: b.x, y: b.y, winter: false });
    // 古い街道（設計書 §52）：草に埋もれかけた筋の見える所（地面の種類 16）。穢れの暗さで読めなくならないよう、場所から離れた所。PLACE_OLDROAD=x,y で場所を決めて撮れる（前後の見比べ）。
    const fixed = (globalThis.PLACE_OLDROAD ?? '').split(',').map(Number);
    const old = fixed.length === 2 ? { x: fixed[0], y: fixed[1] } : (W.oldRoads ?? []).flat().filter((q) => away(q.x, q.y) && W.groundAt(q.x, q.y) === 16 && !W.sites.some((s) => Math.hypot(s.x - q.x, s.y - q.y) < s.r + 600))
      .sort((p, q) => Math.hypot(p.x - W.vx, p.y - W.vy) - Math.hypot(q.x - W.vx, q.y - W.vy))[0];
    if (old) out.push({ name: 'oldroad', ...old, winter: false, frame: 0.09 });
    const cliff = W.props.filter((p) => p.kind === 'cliff' && away(p.x, p.y)).sort((p, q) => Math.hypot(p.x - W.vx, p.y - W.vy) - Math.hypot(q.x - W.vx, q.y - W.vy))[0];
    if (cliff) out.push({ name: 'highland', x: cliff.x, y: cliff.y + 40, winter: false });
    // シーンの寄り（種類ごとに一つ。浄めた祭壇の花は浄めて撮る）。
    for (const id of ['fallenKnight', 'fled', 'lastStand', 'cart', 'offering', 'flowers']) {
      const sc = (g.world.scenes ?? []).find((o) => o.id === id);
      if (sc) out.push({ name: `scene_${id}`, x: sc.x, y: sc.y, winter: false, site: sc.site >= 0 ? sc.site : undefined, frame: 0.15, hero: 60 });
    }
    // 特別な場所（設計書 §60）：引いて全体と、寄って縁から真ん中を。穢れた姿と、浄めた姿（形を読むため）で撮る。
    // 主人公は場所の真ん中の目印から少し手前に置く（カメラは主人公を追うので、遠くに置くと場所が画面から外れる）。
    for (const s of W.sites.filter((o) => o.kind === 'special')) {
      const fy = s.y + Math.min(140, s.r * 0.5);
      // 浄めた姿は、浄めた状態が後のシーンに残るので、同じ場所の穢れた姿を撮り終えてから撮る。
      out.push({ name: `special_${s.special}`, x: s.x, y: s.y + 20, winter: false, site: s.id, keep: true, frame: 0.05, at: { x: s.x, y: fy } });
      out.push({ name: `special_${s.special}_near`, x: s.x, y: fy - 40, winter: false, site: s.id, keep: true, frame: 0.12, at: { x: s.x, y: fy } });
      out.push({ name: `special_${s.special}_clean`, x: s.x, y: s.y + 20, winter: false, site: s.id, frame: 0.05, at: { x: s.x, y: fy } });
    }
    // 墓所（設計書 §51）：土地の形（列・森・沈む・岩・焼けた）ごとに一つ。穢れた姿で、穢れの元のそばに寄せる。
    const forms = new Set();
    for (const s of W.sites.filter((o) => o.kind === 'graveyard').sort((p, q) => Math.hypot(p.x - W.vx, p.y - W.vy) - Math.hypot(q.x - W.vx, q.y - W.vy))) {
      const form = s.name.replace(/^.*の/, ''); // 名の末尾が土地の形（墓所・森の墓地・沈む墓所など）
      if (forms.has(form)) continue;
      forms.add(form);
      out.push({ name: `grave_${forms.size - 1}`, x: s.x, y: s.y + 10, winter: false, site: s.id, keep: true, frame: 0.12, at: { x: s.x, y: s.y + 70 } });
    }
    // 季節の日数は世界ごとに違う（長い冬の世界など）ので、7 日目のように決め打ちせず、ゲームの暦（g.cal）から今の冬（冬でなければ次の冬）の半ばを求める。
    let wd = g.clock.day;
    while (seasonOf(g.cal, wd) !== 3) wd++;
    out.push({ name: 'village_winter', x: g.world.vx + 10, y: g.world.vy + 40, winter: true, day: wd - seasonDay(g.cal, wd) + Math.floor(g.cal.plan[3] / 2) });
    return out;
  });
  // 村を少し育ててから撮る（冬の村の建物のため）。
  await p.evaluate(() => {
    const g = window.__av.game;
    g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
    let guard = 0;
    while (g.clock.day < 3 && guard++ < 100000) {
      g.update(1 / 30, null);
      g.body.hp = g.body.maxHp; g.body.dead = false;
      if (g.night) for (const u of g.undead) { u.hp = 0; u.deadT = 0.01; }
    }
    while (g.clock.t < 140) g.update(1 / 30, null);
  });
  for (const sc of scenes) {
    for (const lv of DECOR.length ? DECOR : ['']) for (const rot of ROTS) {
      const name = `${seed}_${sc.name}${lv ? '_' + lv : ''}${rot ? '_r' + rot : ''}`;
      if (!want(name)) continue;
      await p.evaluate(({ sc, lv, rot, FRAME }) => {
        const { game: g, renderer: r } = window.__av;
        window.__decorLevel = lv === 'off' ? 'off' : undefined;
        // 町の跡は浄めた姿で撮る（穢れの暗さと番人で、置き方が読めなくならないように）。
        if (sc.site != null && !sc.keep) {
          const s = g.world.sites[sc.site];
          s.purified = true;
          if (g.siteState[sc.site]) g.siteState[sc.site].miasma = 0;
          g.wild = null; // 野の濃さを作り直させる（残ると、浄めた場所の上に手前の野の烏と靄が出る。Wander.invalidate と同じ）
          // 浄めて変わる地面（穢れの広がりと、焼けた町の燠の粒）を焼き直す。穢れの縁は半径の BLIGHT_REACH（1.5 ほど）倍まで揺れ、
          // その外に枯れかけた草（WITHER_FAR の 200 まで）が出る（Funeral.updateBlight）。燠の粒は場所の半径の BURNT_OUT 倍まで。どちらも 2 倍に足して覆う。
          for (const b of g.world.blights) if (b.site === sc.site) g.world.dirty(b.x, b.y, b.r * 2 + 240);
          if (s.source?.cause === 'fire') g.world.dirty(s.x, s.y, s.r * 2);
          g.world.blights = g.world.blights.filter((b) => b.site !== sc.site);
        }
        g.undead.length = 0;
        // 冬は、その世界の暦の冬の半ば（雪がいちばん深い頃）の雪の日（sc.day。シーンを集める時に求める）。冬のシーンは最後に撮る。
        if (sc.winter) g.clock.day = sc.day;
        g.weather = sc.winter ? 'snow' : 'clear'; g.applyWeather();
        g.banner = null;
        g.body.x = sc.at?.x ?? sc.x + (sc.hero ?? 0); g.body.y = sc.at?.y ?? sc.y + (sc.hero ?? 0) * 1.6;
        r.cam.frame = sc.frame ?? FRAME; r.cam.fit(innerHeight); r.cam.rotIndex = rot; r.cam.angle = r.cam.aim();
        r.cam.x = sc.x; r.cam.y = sc.y - 10;
        g.update(1 / 30, null);
        g.undead.length = 0;
        // 撮るまでゲームの更新を止める（地面の焼き直しを待つ間に時刻が進み、屍者が湧き、知らせが出ないように。描くのは続ける）。
        g.update = () => {};
      }, { sc, lv, rot, FRAME });
      await p.waitForTimeout(900);
      // 見えている地面のチャンクが焼き直し待ちのうちは撮らない。焼き直しは 1 フレームに少しずつで、ヘッドレスの Chromium は 1 秒に数フレームしか
      // 描かないので、決めた時間だけ待つと、前に焼いたチャンク（浄める前の穢れの暗さ）と焼き直したチャンクが並んで、チャンクの縁で切れた暗い形が写った。
      // 焼き直す範囲がまだ地面に渡っていない間（groundDirty）と、雪の段の替わり目（新しい段のテクスチャへ溶かし終えるまで）も待つ。
      // 待ちきれなければ、そのまま撮って知らせる。
      // 待ち始めてから二フレームは描かれるのを待つ（まだ描いていないと、雪の替わり目も焼き直しも始まっておらず、すぐ済んだと見てしまう）。
      const f0 = await p.evaluate(() => window.__av.renderer.ground?.frame ?? 0);
      const ready = await p.waitForFunction((f0) => {
        const { game: g, renderer: r } = window.__av, G = r.ground;
        return !G || (G.frame >= f0 + 2 && !g.world.groundDirty.length && !G.swap && ![...G.chunks.values()].some((e) => e.stale && e.used === G.frame));
      }, f0, { timeout: 180000, polling: 500 }).then(() => true, () => false);
      if (!ready) { errs.push(`${name}：地面の焼き直しを待ちきれずに撮った`); console.log(errs.at(-1)); }
      await p.screenshot({ path: path.join(OUT, `${name}.png`) });
      await p.evaluate(() => { delete window.__av.game.update; }); // 止めたゲームの更新を戻す（Game の update に戻る）
      // シーンの寄りは、シーンの画面の上の位置を書き残す（切り出して並べるため）。
      if (sc.name.startsWith('scene_')) {
        const at = await p.evaluate(({ x, y }) => { const r = window.__av.renderer; const q = r.cam.toScreen(x, y); const k = innerWidth / r.canvas.width; return { x: q.x * k, y: q.y * k }; }, { x: sc.x, y: sc.y });
        fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(at));
      }
      done.push(name);
    }
  }
  await p.close();
}
console.log(`撮った場面 ${done.length}：${done.join('・')}`);
console.log(errs.join('\n') || 'no errors');
await b.close();
