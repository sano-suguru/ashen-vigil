// 人に見せるためのゲーム画面のスクショを撮る（第1〜第6段階のシーン）。
// 先に npm run dev を起動しておく（開発時だけある window.__av を使う）。出力は tools/screens/out/game/。
// 見栄えのため、資材を足して数日分早送りし、夜の襲撃はアンデッドと騎士の位置を並べて撮る。
// シーンごとの寄せは、ゲームと同じ「騎士の背丈が画面の高さに占める割合」（cam.frame。ゲームで選べる 0.09〜0.15 の中）で決め、fit で寄せ具合に直す（設計書 §10）。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const OUT = path.join(import.meta.dirname, 'out', 'game');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
// 使い方：npm run shots:game                 （すべてのシーンを、人に見せる 2 倍の解像度で）
//        npm run shots:game -- 34 43         （名前が 34・43 で始まるシーンだけ。名前の一部でもよい：-- review）
//        npm run shots:game -- --light 41    （テスト用に 1 倍の解像度で軽く撮る。SHOTS_LIGHT=1 でも同じ）
// 選んだシーンがない部分は丸ごと飛ばし、部分の中では最後に選んだシーンを撮ったら打ち切る。
const ARGS = process.argv.slice(2);
const LIGHT = ARGS.includes('--light') || process.env.SHOTS_LIGHT === '1';
const SCALE = LIGHT ? 1 : 2;
// ウィンドウサイズ（SHOTS_SIZE=1920x1080 で変えられる。見た目を等倍で比べる時に）。
const [VW, VH] = (process.env.SHOTS_SIZE || '1600x900').split('x').map(Number);
const PICK = ARGS.filter((a) => !a.startsWith('--'));
const want = (n) => !PICK.length || PICK.some((t) => n.startsWith(t) || n.includes(t));
// 部分ごとのシーン（撮る順）。a：タイトルから新しく始める・b：誓いを立てた騎士の世界・c：第6段階の騎士でない主人公の世界・d：誓いと騎士の死（§29）・e：誰もいない世界（§30）・f：門の開け閉め（§31）。
const PARTS = {
  a: ['01_title', '34a_choose', '34_birth', '35_childhood'],
  b: ['02_village_day', '03_dialog', '04_notebook', '05_night_raid', '06_village_night', '07_ruin_salvage', '08_altar_lord', '09_smithy', '10_purified', '11_other_village', '12_escort', '13_settlements', '14_rite', '15_special_place', '16_legend', '17_old_records', '18_funeral', '19_epitaphs', '20_carry_corpse', '21_infected', '22_risen', '23_blight', '24_fallen_ruin', '25_fall_record', '26_variants_deadknight', '27_fog', '28_frozen_river', '29_world_record', '30_guide', '32_priest_cleansing', '33_altar_ruin', '31_close_world'],
  c: ['36_commoner', '37_self_page', '38_work_farm', '39_proposal', '42_new_jobs', '43_life_review'],
  d: ['44_oath', '45_sworn_knight', '46_knight_death', '46b_knight_death_late', '47_knight_review'],
  e: ['48_all_fallen', '49_ruin_camp', '50_resettled', '51_drifter_choice', '52_drifter_start'],
  f: ['53_gate_day', '54_gate_night', '55_gate_ajar', '56_stone_gate_day', '57_stone_gate_night'],
};
const need = (part) => PARTS[part].some(want);
const done = [];

// 撮り直しても同じ画面になるよう、ページの時計を止めて、フレームを決まった刻みで進める（実時間で待つと、描く速さで住民の位置やセリフが変わる）。
// 刻みはゲームの 1 フレームの上限（main.ts の loop）の 0.05 秒。待ちは、書いた時間と同じだけゲームの時間を進める
// （文字を打ち出し終わるまで待つなど、待ち時間はゲームの中で過ぎる時間として書いてある）。
const FRAME_MS = 50, T0 = Date.UTC(2026, 0, 1);
/** 新しいページを、止めた時計・固定シードの Math.random・音なし（AudioContext を外すと、音は何もしない）で開く。 */
async function openPage(b) {
  const p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: SCALE });
  await p.addInitScript(() => {
    let s = 12345; // mulberry32。新しい世界のシードと、描画・パーティクルの揺れに使われる
    Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.AudioContext = undefined; window.webkitAudioContext = undefined;
  });
  await p.clock.install({ time: T0 });
  await p.clock.pauseAt(T0 + 1000);
  return p;
}
/** ゲームの時間を ms ミリ秒だけ、フレームごとに進める（最低 1 フレーム）。 */
async function wait(p, ms) {
  for (let i = Math.max(1, Math.round(ms / FRAME_MS)); i > 0; i--) await p.clock.fastForward(FRAME_MS);
}
/** 条件が満たされるまでフレームを進める（最大 frames フレーム）。満たされたら true。 */
async function until(p, fn, arg, frames = 600) {
  for (let i = 0; i < frames; i++) {
    if (await p.evaluate(fn, arg)) return true;
    await p.clock.fastForward(FRAME_MS);
    await new Promise((r) => setTimeout(r, 20)); // 読み込み（フォント・モジュール）は実時間で進むので、その分も待つ
  }
  return false;
}
async function untilShown(p, selector, gone = false) {
  if (!await until(p, ([sel, gone]) => !document.querySelector(sel) === gone, [selector, gone])) throw new Error(`${selector} が${gone ? '消え' : '出'}ない`);
}
/** ?seed= で開いた世界ができるまで待つ。フレームは進めない（できた直後のフレームの数を、読み込みの速さで変えないため）。 */
async function ready(p) {
  for (let i = 0; i < 300; i++) {
    if (await p.evaluate(() => !!(window.__av && window.__av.game))) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('世界ができない');
}
/** 選んだシーンなら撮る。この部分に、まだ撮るシーンが残っていなければ true（呼んだ側で打ち切る）。 */
async function shot(p, part, name) {
  if (want(name)) {
    // HUD は 0.25 秒ごとにしか書き換わらない。止めた時計では撮る間にフレームが進まないので、書き換えさせる 1 フレームを進めてから撮る。
    await p.evaluate(() => { window.__av.ui.hudT = 0; });
    await p.clock.fastForward(FRAME_MS);
    // CSS のアニメーション（選んでいる項目の矢印の揺れなど）はページの時計に従わず実時間で進むので、止めて撮る。
    await p.screenshot({ path: path.join(OUT, `${name}.png`), animations: 'disabled' });
    done.push(name);
  }
  const list = PARTS[part];
  return !list.slice(list.indexOf(name) + 1).some(want);
}

/**
 * 開いている画面（話・手帳・選ぶ画面）を閉じる。何も開いていない時に Escape を押すと一時停止が開き、次のシーンのスクリーンショットにかぶるので押さない
 * （F で話しかけても、相手が話しかけられない住民だと話が開かない）。
 */
async function closeUi(p) {
  if (await p.evaluate(() => window.__av.ui.mode !== 'none')) await p.keyboard.press('Escape');
}

/**
 * 地面の焼き直しと雪の段の替わり目が終わるまで待つ（季節を替えたシーンの後）。ヘッドレスの Chromium は 1 秒に数フレームしか描かず、
 * 決めた時間だけ待つと、前の季節の地面（雪のない冬・雪の残る春）のまま写る。待つ間はゲームの更新を止める（時刻が進み、屍者が湧かないように）。
 * 止めたのがここなら、撮った後に呼ぶと戻す関数を返す。待ちきれなければ、そのまま撮るよう errs に書いて進む。
 */
async function settleGround(p, name) {
  // 止めた update は引数のない関数（Game の update は引数が二つ）。
  const froze = await p.evaluate(() => { const g = window.__av.game; if (g.update.length === 0) return false; window.__settleUpd = g.update; g.update = () => {}; return true; });
  // 雪の段の替わり目は、日を替えた後に描くフレームで始まるので、待ち始めてから二フレームは描かれるのを待つ（まだ描いていないと、替わり目も焼き直しもなく、すぐ済んだと見てしまう）。
  const f0 = await p.evaluate(() => window.__av.renderer.ground?.frame ?? 0);
  const ok = await until(p, (f0) => {
    const { game: g, renderer: r } = window.__av, G = r.ground;
    return !G || (G.frame >= f0 + 2 && !g.world.groundDirty.length && !G.swap && ![...G.chunks.values()].some((e) => e.stale && e.used === G.frame));
  }, f0, 3000);
  if (!ok) { errs.push(`${name}：地面の焼き直しを待ちきれずに撮った`); console.log(errs.at(-1)); }
  return () => froze ? p.evaluate(() => { window.__av.game.update = window.__settleUpd; }) : undefined;
}

const b = await chromium.launch();
const errs = [];
if (need('a') || need('b')) {
  const p = await openPage(b);
  p.on('pageerror', (e) => errs.push(e.message));
  if (need('a')) await partA(p);
  if (need('b')) await partB(p);
  // 次の部分を撮る前に閉じる（二つのゲームが同時に動くと、撮るのが倍ほど遅くなる）。
  await p.close();
}
if (need('c')) await sixth(b, errs);
if (need('d')) await oath(b, errs);
if (need('e')) await emptyWorld(b, errs);
if (need('f')) await gates(b, errs);
console.log(`撮った場面 ${done.length}（${LIGHT ? '1 倍・確かめ用' : '2 倍'}）：${done.join('・') || 'なし'}`);
console.log(errs.join('\n') || 'no errors');
await b.close();

/** タイトル・生まれ・これまで（新しく始める）。 */
async function partA(p) {
  await p.goto(`${BASE}/`);
  await p.evaluate(() => { try { localStorage.clear(); } catch {} });
  await p.reload();
  await untilShown(p, '.howto');
  // 起動の画面が閉じるまでは、キーイベントが下の画面に渡らず、スクリーンショットにも覆いが写る。
  await untilShown(p, '#loading', true);
  await wait(p, 800);
  if (await shot(p, 'a', '01_title')) return;
  // 34a〜35. 生まれの候補・生まれ・これまで（第6段階 §26）
  await p.keyboard.press('KeyF');
  await untilShown(p, '.choose');
  await wait(p, 800);
  if (await shot(p, 'a', '34a_choose')) return;
  await p.keyboard.press('KeyF');
  await untilShown(p, '.birth:not(.choose)');
  await wait(p, 2500);
  if (await shot(p, 'a', '34_birth')) return;
  await p.keyboard.press('KeyF'); await wait(p, 300); await p.keyboard.press('KeyF');
  await wait(p, 2500);
  if (await shot(p, 'a', '35_childhood')) return;
}

/** 第1〜第5段階のシーン（始まりの町で誓いを立てた騎士の世界）。 */
async function partB(p) {
  // ここからの第5段階までのシーンは、始まりの町の聖堂で誓いを立てた騎士の世界で撮る（開発とテストの既定の始まり。§29）。
  await p.goto(`${BASE}/?seed=12345&birth=knight`);
  await ready(p);
  // シーンで使うヘルパー関数をここで用意する。__thawDay（23・32 で使う）は雪のない日にする：冬なら次の春の一日目へ進め、冬でなければ日を変えない
  // （時計は戻さない。戻すと、日付の付いた記録が「先の日」になる）。
  // シーンで選ぶ住民の決まりも置く：主人公は選ばない（主人公も住民の一人で、死なせると一生が終わり、後のシーンが撮れない）。
  // 話しかける相手は、F が話しかけられる住民（外にいて、騎士でなく、見張り台に上っていない。interact.ts の findTarget）。
  // 当てはまる住民がいなければ、その集落に一人足す。
  await p.evaluate(() => {
    window.__notHero = (g, x) => x.id !== g.body.rid && x.job !== 'knight'; // 騎士も選ばない（騎士の数が後のシーンに写る）
    window.__talkable = (g, x) => x.alive && x.inside == null && window.__notHero(g, x) && !g.watchPerch.has(x.id);
    window.__adult = (g, ok, sid = g.homeSid) => {
      const s = g.settlement(sid);
      return g.rOf(s).find((x) => x.alive && x.age >= 15 && x.job !== 'priest' && ok(x)) ?? g.makeResident(s.id, 'm', 32, 'farmer', 'founder', s.x + 20, s.y + 40);
    };
    // 夜のシーン（05 の夜襲など）で噛まれた主人公の感染を消す。撮るための感染ではなく、時計を進めるシーン（28 の冬）で死ぬ日を過ぎ、
    // 一生が終わって後のシーンが撮れなくなる。画面の下の「感染」も、後のシーンに写らない。
    window.__cureHero = (g) => { const me = g.resident(g.body.rid); if (me) { me.infectedDay = undefined; me.treatedDay = undefined; } }; // 感染のフラグだけを消す（治した記録は残さない）
    window.__thawDay = async (g) => {
      window.__cureHero(g);
      const { seasonOf, seasonDay } = await import('/src/game/time.ts');
      const d = g.clock.day;
      if (seasonOf(g.cal, d) !== 3) return false;
      g.clock.day = d - seasonDay(g.cal, d) + g.cal.plan[3];
      // 撮るために感染させた住民（21）も消す。時計を大きく進めると、後のシーンの夕暮れに感染で死ぬ。
      for (const x of g.residents) if (x.alive && x.infectedDay != null) { x.infectedDay = undefined; x.treatedDay = undefined; }
      return true;
    };
  });
  await wait(p, 500);
  // 数日進めて村を育てる（撮影用に騎士を守り、資材を少し足す）。
  await p.evaluate(() => {
    const g = window.__av.game;
    g.home.stock.wood += 120; g.home.stock.stone += 60; g.home.stock.food += 40;
    let guard = 0;
    let seed = 1; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); // 撮り直しても同じになるよう、固定シードの乱数を使う
    while (g.clock.day < 5 && guard++ < 200000) {
      g.update(1 / 30, null);
      g.body.hp = g.body.maxHp; g.body.dead = false;
      if (g.night) for (const u of g.undead) if (u.deadT <= 0 && rnd() < 0.004) { u.hp = 0; u.deadT = 0.01; }
      if (g.home.stock.wood < 30) g.home.stock.wood += 1;
      if (g.home.stock.stone < 20) g.home.stock.stone += 0.5;
    }
    while (g.clock.t < 150) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
  });
  // 2. 昼の村
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.body.x = g.world.vx + 20; g.body.y = g.world.vy + 60;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.rotIndex = 1; r.cam.angle = r.cam.aim();
    r.cam.x = g.body.x; r.cam.y = g.body.y - 20;
  });
  await wait(p, 1500);
  if (await shot(p, 'b', '02_village_day')) return;
  // 3. 住民との対話
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const res = window.__adult(g, (x) => window.__talkable(g, x));
    res.task = null; res.moving = false;
    g.body.x = res.x - 14; g.body.y = res.y + 10;
    r.cam.frame = 0.107; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y;
  });
  await wait(p, 500);
  await p.keyboard.press('KeyF');
  await wait(p, 1800);
  if (await shot(p, 'b', '03_dialog')) return;
  await closeUi(p);
  // 4. 住民手帳
  await p.keyboard.press('Tab');
  await wait(p, 400);
  await p.keyboard.press('KeyS');
  await wait(p, 300);
  if (await shot(p, 'b', '04_notebook')) return;
  await closeUi(p); // 手帳を閉じる（Tab は集落のページへ移る）
  // 5. 夜の襲撃（門が破られ、騎士が村の中で迎え撃つ）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    // 夕暮れ（その日の昼の長さ）から 70 秒の夜まで進める。今はどの季節の夜もそれより長いが、夜の長さを変えても日をまたがないよう、その夜のうちに止める
    // （またぐと、次の日の夜まで回る）。
    const Ti = await import('/src/game/time.ts'), d0 = g.clock.day;
    const night = Ti.dayLen(g.cal, d0) + Math.max(1, Math.min(70, Ti.nightLen(g.cal, d0) - 10));
    while (g.clock.day === d0 && g.clock.t < night) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; }
    g.banner = null;
    const gate = g.home.gates[0];
    const gb = g.buildings.find((b) => b.ring === gate.ring);
    if (gb) { gb.hp = 0; gb.broken = true; g.navDirty = true; }
    const ox = -Math.cos(gate.angle), oy = -Math.sin(gate.angle); // 内向き
    const kx = gate.x + ox * 70, ky = gate.y + oy * 70;
    g.body.x = kx; g.body.y = ky; g.body.offhand = 'torch'; g.body.hp = 64;
    g.undead.length = 0;
    let seed = 2; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); // 撮り直しても同じになるよう、固定シードの乱数を使う
    const mk = (kind, d, s) => g.undead.push({ id: g.id(), kind, x: kx - ox * d - oy * s, y: ky - oy * d + ox * s, heading: Math.PI, hp: 50, maxHp: 70, guard: kind === 'skeleton' ? 30 : 0, maxGuard: kind === 'skeleton' ? 64 : 0, staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1, anim: rnd() * 3, moving: true, hurtT: 0, siteId: 0, burnT: 0, deadT: 0, stuckT: 0 });
    mk('zombie', 24, 4); mk('zombie', 34, -22); mk('skeleton', 44, 20); mk('zombie', 62, -6); mk('zombie', 80, 26); mk('wraith', 20, -60);
    mk('bloated', 58, 44);
    mk('banner', 70, 30); // 旗持ちの骸骨（まわりの者の足元に赤い揺らめき）
    // 膨れ屍が破れた跡の瘴気（設計書 §28）
    { const gx = kx - ox * 40 + oy * 46, gy = ky - oy * 40 - ox * 46; g.gas.push({ x: gx, y: gy, r: 40, t: 2, life: 8, hit: [] }); g.addFx({ kind: 'gas', x: gx, y: gy, z: 4, life: 8 }); }
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    const z = g.undead[0];
    g.body.x = kx; g.body.y = ky;
    g.body.facing = Math.atan2(z.y - ky, z.x - kx);
    g.body.action = 'attack'; g.body.actionT = 0.3; g.body.hitDone = true;
    g.addFx({ kind: 'blood', x: z.x, y: z.y, z: 10, life: 0.8 });
    r.cam.frame = 0.093; r.cam.fit(innerHeight); r.cam.x = kx - ox * 20; r.cam.y = ky - oy * 20;
  });
  await wait(p, 150);
  if (await shot(p, 'b', '05_night_raid')) return;
  await p.evaluate(() => window.__cureHero(window.__av.game));
  // 6. 夜の村
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    g.body.x = g.world.vx; g.body.y = g.world.vy + 40;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y - 30; r.cam.rotIndex = 7; r.cam.angle = r.cam.aim();
  });
  await wait(p, 1200);
  if (await shot(p, 'b', '06_village_night')) return;
  // ---- 第2段階 ----
  // 7. 廃村の遠征（昼。瓦礫を漁る騎士と、番人）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    window.__ex = await import('/src/game/expedition.ts');
    window.__travel = await import('/src/game/travel.ts');
    window.__findSpot = (await import('/src/game/village.ts')).findSpot;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 120) g.update(1 / 30, null);
    g.weather = 'cloudy'; g.banner = null;
    const s = g.world.sites.find((o) => o.kind === 'ruin');
    window.__site = s.id;
    const i = g.world.piles.findIndex((pl) => pl.siteId === s.id);
    const pile = g.world.piles[i];
    g.body.x = pile.x - 4; g.body.y = pile.y + 8; g.body.offhand = 'shield'; g.body.hp = 80;
    g.body.carrying = { iron: 6 };
    for (let k = 0; k < 10; k++) g.update(1 / 30, null);
    let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); // 撮り直しても同じになるよう、固定シードの乱数を使う
    for (const u of g.undead) if (u.leash === s.id) { const a = rnd() * 6.28; u.x = pile.x + 50 + Math.cos(a) * 20; u.y = pile.y - 20 + Math.sin(a) * 14; }
    window.__ex.startSalvage(g, i);
    g.body.channel.t = 1.8;
    r.cam.frame = 0.093; r.cam.fit(innerHeight); r.cam.rotIndex = 0; r.cam.angle = r.cam.aim(); r.cam.x = g.body.x + 20; r.cam.y = g.body.y - 10;
  });
  await wait(p, 900);
  if (await shot(p, 'b', '07_ruin_salvage')) return;
  // 8. 祭壇の主（なぎ払いの予兆）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const s = g.world.sites[window.__site];
    g.body.channel = null;
    g.undead = g.undead.filter((u) => u.kind === 'sourcelord');
    const f = g.world.sourceFront(s); // 穢れの元は大きいので、主はその手前に立つ
    g.body.x = f.x; g.body.y = f.y + 46;
    for (let k = 0; k < 5; k++) g.update(1 / 30, null);
    g.body.x = f.x; g.body.y = f.y + 56;
    for (let k = 0; k < 3; k++) g.update(1 / 30, null);
    const lord = window.__ex.lordOf(g, s.id);
    if (lord) { lord.x = f.x; lord.y = f.y + 28; lord.winding = true; lord.attackT = 0.7; lord.sweepA = Math.PI / 2; lord.hp = lord.maxHp * 0.62; lord.heading = Math.PI / 2; }
    g.body.facing = -Math.PI / 2; g.body.blocking = true; g.body.hp = 58;
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = f.x; r.cam.y = f.y + 26;
  });
  await p.evaluate(() => { window.__upd2 = window.__av.game.update; window.__av.game.update = () => {}; });
  await wait(p, 700);
  if (await shot(p, 'b', '08_altar_lord')) return;
  await p.evaluate(() => { window.__av.game.update = window.__upd2; });
  // 9. 鍛冶場（三段目）で武具を頼む
  await p.evaluate(async () => { window.__buildings = await import('/src/game/buildings.ts'); window.__interact = await import('/src/interact.ts'); });
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    g.home.stock.iron = 46; g.home.stock.wood += 40; g.home.stock.stone += 60;
    let sm = g.buildings.find((b) => b.type === 'smithy' && b.sid === g.homeSid);
    if (!sm) {
      // 空きがなければ、畑を一つ取り払って跡（鍛冶場より広い）に置く。決めた位置に置くと、ほかの建物に重なることがある。
      let spot = window.__findSpot(g, g.home, 'smithy');
      if (!spot) { const f = g.bOf(g.home).find((b) => b.type === 'farm'); if (f) { spot = { x: f.x, y: f.y }; g.removeBuilding(f); } else spot = { x: g.world.vx + 90, y: g.world.vy - 70 }; }
      sm = g.addBuilding(g.home, 'smithy', spot.x, spot.y, 0, true);
    }
    sm.tier = 3;
    g.body.gear = { sword: 1, armor: 1, shield: 0 };
    if (!g.residents.some((x) => x.alive && x.job === 'blacksmith' && x.sid === g.homeSid && x.age >= 15)) { const x = window.__adult(g, (o) => window.__notHero(g, o)); x.job = 'blacksmith'; x.look = { ...x.look, job: 'blacksmith' }; }
    g.residents.forEach((x) => { if (Math.hypot(x.x - sm.doorX, x.y - sm.doorY) < 40) { x.x += 60; x.task = null; } }); g.body.offhand = 'shield';
    // 鍛冶場の南の縁の前に立つ。戸口の前に墓地などが重なっていると、F でそちらを調べてしまうので、
    // 縁に沿って戸口に近い所から順に試し、調べる相手が鍛冶場になる所に立つ。
    const { bodyRect } = window.__buildings;
    const br = bodyRect(sm);
    const xs = [];
    for (let dx = 0; dx <= (br.x1 - br.x0) / 2; dx += 4) xs.push(sm.doorX - dx, sm.doorX + dx);
    const at = xs.find((x) => { g.body.x = x; g.body.y = br.y1 + 2; const t = window.__interact.findTarget(g); return t?.kind === 'building' && t.b === sm; });
    if (at == null) { g.body.x = sm.doorX; g.body.y = sm.doorY - 4; }
    r.cam.frame = 0.107; r.cam.fit(innerHeight); r.cam.x = sm.x; r.cam.y = sm.y + 20;
  });
  await wait(p, 600);
  await p.keyboard.press('KeyF');
  await wait(p, 1600);
  if (await shot(p, 'b', '09_smithy')) return;
  await closeUi(p);
  // 10. 浄化した廃村（夕暮れ、畑と回収に来た住民）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const s = g.world.sites[window.__site];
    if (!window.__mi) window.__mi = await import('/src/game/miasma.ts');
    if (!s.purified) { const f = g.world.sourceFront(s); window.__mi.lordFell(g, s, { x: f.x, y: f.y, rot: 0 }, null); window.__mi.sendRemains(g, s, null); } // 主を討ち、骸を火に送った
    if (!s.purified) { g.siteState[s.id].miasma = 25; window.__mi.add(g, s, -1); }
    g.banner = null;
    const f = g.addBuilding(g.home, 'farm', s.x - 20, s.y + 30, 0, true); f.growth = 0.8;
    const res = g.living.filter((x) => window.__notHero(g, x) && x.age >= 15).slice(0, 2);
    res.forEach((x, k) => { x.inside = null; x.x = s.x + 30 + k * 16; x.y = s.y - 10; x.task = null; x.state = 'work'; });
    g.body.x = s.x; g.body.y = s.y + 70; g.body.offhand = 'torch';
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = s.x; r.cam.y = s.y + 20;
  });
  await wait(p, 1000);
  if (await shot(p, 'b', '10_purified')) return;
  // ---- 第3段階：世界の層 ----
  // 11. 騎士のいる柵の村（NPC の騎士と、そこで暮らす住民）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 100) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
    const n = g.npcs.find((o) => !o.gone && g.settlement(o.sid) && !g.settlement(o.sid).fallen);
    const v = n ? g.settlement(n.sid) : g.settlements[1];
    window.__vil = v.id;
    g.body.x = v.x + 40; g.body.y = v.y + 70; g.body.offhand = 'shield';
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    for (let i = 0; i < 30 * 8; i++) g.update(1 / 30, null);
    if (n) { n.x = g.body.x + 24; n.y = g.body.y - 6; n.patrol = -1; }
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.rotIndex = 0; r.cam.angle = r.cam.aim(); r.cam.x = v.x + 20; r.cam.y = v.y + 30;
  });
  await wait(p, 900);
  if (await shot(p, 'b', '11_other_village')) return;
  // 12. 移り住む住民の道中を守って歩く
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const home = g.home;
    const v = g.settlement(window.__vil);
    const who = g.living.filter((x) => window.__notHero(g, x) && x.age >= 15).slice(0, 2);
    for (const x of who) { window.__travel.startTrip(g, x, 'migrant', v, v.x, v.y); window.__travel.follow(g, x, true); }
    const mx = (home.x * 0.6 + v.x * 0.4), my = (home.y * 0.6 + v.y * 0.4);
    g.body.x = mx; g.body.y = my;
    who.forEach((x, k) => { x.inside = null; x.x = mx - 24 - k * 16; x.y = my + 8 + k * 10; x.path = []; });
    for (let i = 0; i < 30; i++) g.update(1 / 30, { mx: 0.6, my: 0.2, aimX: g.body.x + 10, aimY: g.body.y, attack: false, block: false, dodge: false, swap: false });
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = g.body.x - 20; r.cam.y = g.body.y;
  });
  await wait(p, 800);
  if (await shot(p, 'b', '12_escort')) return;
  // 13. 住民手帳の「集落」のページ
  await p.keyboard.press('Tab');
  await wait(p, 400);
  await p.keyboard.press('Tab');
  await wait(p, 800);
  if (await shot(p, 'b', '13_settlements')) return;
  await closeUi(p);
  // 14. 騎士のいない聖堂で、誓いを立て直す（仕える集落を移す。§29）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    for (const x of g.residents) if (x.trip && x.trip.follow) { x.trip.follow = false; }
    const c = g.settlements.find((s) => !s.fallen && s.id !== g.homeSid && !g.npcs.some((n) => !n.gone && n.sid === s.id));
    const ch = g.buildings.find((b) => b.type === 'chapel' && b.sid === c.id);
    g.body.x = ch.doorX; g.body.y = ch.doorY + 4;
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    // 扉の前の住民はよけてもらう。
    window.__upd3 = g.update; g.update = () => {};
    for (const x of g.residents) if (x.alive && Math.hypot(x.x - ch.doorX, x.y - ch.doorY) < 60) { x.x += 90; x.y += 40; x.task = null; x.sayText = null; }
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = ch.x; r.cam.y = ch.y + 30;
  });
  await wait(p, 600);
  await p.keyboard.press('KeyF');
  await wait(p, 3500);
  if (await shot(p, 'b', '14_rite')) return;
  await closeUi(p);
  await p.evaluate(() => { window.__av.game.update = window.__upd3; });
  // ---- 第4段階：世界の個性 ----
  // 15. 特別な場所と、その固有の祭壇の主
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.clock.t = 160; g.weather = 'clear'; g.banner = null;
    const s = g.world.sites.find((o) => o.kind === 'special');
    window.__sp = s.id;
    g.undead = g.undead.filter((u) => u.leash !== s.id);
    g.siteState[s.id].guardDay = g.clock.day; g.siteState[s.id].lordDownDay = 0;
    g.body.x = s.sourceX; g.body.y = s.sourceY + 60;
    for (let i = 0; i < 4; i++) g.update(1 / 30, null);
    g.body.x = s.sourceX + 10; g.body.y = s.sourceY + 70;
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = s.x; r.cam.y = (s.y + s.sourceY) / 2 + 20;
  });
  await wait(p, 1800);
  if (await shot(p, 'b', '15_special_place')) return;
  // 16. 目印を調べて、言い伝えを読む
  await p.evaluate(() => {
    const { game: g } = window.__av;
    const s = g.world.sites[window.__sp];
    g.undead = g.undead.filter((u) => u.leash !== s.id);
    g.siteState[s.id].lordDownDay = g.clock.day;
    const lm = g.world.props.find((q) => q.kind === 'landmark' && Math.hypot(q.x - s.x, q.y - s.y) < 5);
    g.body.x = lm.x; g.body.y = lm.y + lm.r + 12;
  });
  await wait(p, 400);
  await p.keyboard.press('KeyF');
  await wait(p, 3500);
  if (await shot(p, 'b', '16_legend')) return;
  await closeUi(p);
  // 17. 住民手帳の「古い記録」のページ（いくつか場所を訪ねたことにする）
  await p.evaluate(() => {
    const g = window.__av.game;
    let seed = 4; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); // 撮り直しても同じになるよう、固定シードの乱数を使う
    for (const r of g.world.lore) if (!r.id.startsWith('after:') && rnd() < 0.6) if (!g.loreSeen.includes(r.id)) g.loreSeen.push(r.id);
  });
  await p.keyboard.press('Tab');
  await wait(p, 400);
  await p.keyboard.press('Tab');
  await wait(p, 400);
  await p.keyboard.press('Tab');
  await wait(p, 800);
  if (await shot(p, 'b', '17_old_records')) return;
  await closeUi(p);
  // ---- 第5段階：弔いと記憶 ----
  // 18. 墓地で弔う司祭と、弔いを待つ亡骸（昼）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    window.__fu = await import('/src/game/funeral.ts');
    window.__res = await import('/src/game/residents.ts');
    const F = window.__fu;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 110) g.update(1 / 30, null);
    g.weather = 'cloudy'; g.banner = null;
    const h = g.home;
    // 撮影用に住民を足す（ここまでのシーンで減っているため）。
    const jobs = ['farmer', 'gatherer', 'carpenter', 'watchman', 'farmer', 'hunter'];
    if (!g.living.some((x) => x.job === 'priest')) jobs.unshift('priest');
    jobs.forEach((j, i) => { const x = g.makeResident(h.id, i % 2 ? 'm' : 'f', 22 + i * 4, j, 'founder', h.x - 40 + i * 14, h.y + 60); });
    window.__res.assignHomes(g, h);
    const gp = F.graveplots(g, h)[0];
    gp.graves = g.residents.filter((x) => !x.alive).map((x) => x.id).slice(0, 4);
    while (gp.graves.length < 4) {
      const v = g.makeResident(h.id, 'm', 40, 'farmer', 'founder', gp.x, gp.y); v.alive = false; v.deathDay = g.clock.day - 1; v.deathCause = '夜襲で屍者に襲われた'; v.rest = 'buried'; gp.graves.push(v.id);
    }
    // 弔いを待つ二人。
    const vic = g.living.filter((x) => window.__notHero(g, x) && x.age >= 15 && x.job !== 'priest').slice(0, 2);
    vic.forEach((v) => window.__res.die(g, v, '夜襲で屍者に襲われた'));
    const cs = g.corpses.filter((c) => c.sid === h.id);
    cs.forEach((c, i) => { c.x = gp.x - 14 + i * 26; c.y = gp.y + gp.d / 2 + 10; c.staged = true; });
    const pr = g.living.find((x) => x.job === 'priest');
    if (pr) { pr.inside = null; pr.x = cs[0].x + 4; pr.y = cs[0].y + 10; pr.task = { kind: 'rite', phase: 1, t: 2, targetId: cs[0].id, x: cs[0].x, y: cs[0].y }; pr.state = 'work'; pr.heading = -Math.PI / 2; }
    g.body.x = gp.x + 46; g.body.y = gp.y + gp.d / 2 + 30; g.body.offhand = 'shield';
    window.__upd5 = g.update; g.update = () => {};
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.rotIndex = 0; r.cam.angle = r.cam.aim(); r.cam.x = gp.x + 10; r.cam.y = gp.y + 10;
  });
  await wait(p, 900);
  if (await shot(p, 'b', '18_funeral')) return;
  // 19. 墓地の墓碑を読む
  await p.evaluate(() => {
    const { game: g } = window.__av;
    const gp = window.__fu.graveplots(g, g.home)[0];
    g.body.x = gp.x; g.body.y = gp.y + gp.d / 2 + 4;
    g.corpses = g.corpses.filter((c) => c.sid !== g.home.id || !c.staged);
    for (const x of g.residents) if (x.alive && Math.hypot(x.x - g.body.x, x.y - g.body.y) < 60) { x.x += 120; x.task = null; }
  });
  await p.keyboard.press('KeyF');
  await wait(p, 6000);
  if (await shot(p, 'b', '19_epitaphs')) return;
  await closeUi(p);
  await p.evaluate(() => { window.__av.game.update = window.__upd5; });
  // 20. 騎士が亡骸を担いで運ぶ
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const F = window.__fu;
    const h = g.home;
    const v = window.__adult(g, (x) => window.__notHero(g, x), h.id);
    window.__res.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id);
    c.sid = -1;
    g.body.carrying = {};
    g.body.x = h.x + 330; g.body.y = h.y + 60;
    c.x = g.body.x; c.y = g.body.y;
    F.shoulder(g, c);
    for (let i = 0; i < 20; i++) g.update(1 / 30, { mx: -1, my: 0, aimX: g.body.x - 10, aimY: g.body.y, attack: false, block: false, dodge: false, swap: false });
    r.cam.frame = 0.107; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y - 6;
  });
  await wait(p, 700);
  if (await shot(p, 'b', '20_carry_corpse')) return;
  // 21. 感染した住民（顔が青白く、斑が出る）と、その話
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const F = window.__fu;
    const k = g.body;
    if (k.corpse != null) F.lowerCorpse(g, g.home);
    const v = window.__adult(g, (x) => window.__talkable(g, x));
    F.infect(g, v);
    v.task = null; v.moving = false; v.inside = null;
    k.x = v.x - 14; k.y = v.y + 10;
    r.cam.frame = 0.113; r.cam.fit(innerHeight); r.cam.x = k.x; r.cam.y = k.y;
    window.__upd6 = g.update; g.update = () => {};
  });
  await wait(p, 400);
  await p.keyboard.press('KeyF');
  await wait(p, 2600);
  if (await shot(p, 'b', '21_infected')) return;
  await closeUi(p);
  await p.evaluate(() => { window.__av.game.update = window.__upd6; });
  // 22. 夜、弔われなかった住民がその人の姿と名前のまま起き上がる
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const h = g.home;
    // 夕暮れ（その日の昼の長さ）から 50 秒の夜まで進める。今はどの季節の夜もそれより長いが、夜の長さを変えても日をまたがないよう、その夜のうちに止める
    // （またぐと、次の日の夜まで回る）。
    const Ti = await import('/src/game/time.ts'), d0 = g.clock.day;
    const night = Ti.dayLen(g.cal, d0) + Math.max(1, Math.min(50, Ti.nightLen(g.cal, d0) - 10));
    while (g.clock.day === d0 && g.clock.t < night) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; }
    g.banner = null; g.undead.length = 0;
    const dead = g.residents.filter((x) => !x.alive).slice(-3);
    const house = g.buildings.find((b) => b.type === 'house' && b.sid === h.id) ?? g.chapel;
    dead.forEach((x, i) => {
      const u = g.spawnUndead('zombie', house.doorX - 40 + i * 30, house.doorY + 40 + (i % 2) * 14, -1);
      u.rid = x.id; u.sid = h.id; u.heading = -Math.PI / 2; u.moving = true;
    });
    g.body.x = house.doorX + 10; g.body.y = house.doorY + 10; g.body.offhand = 'torch'; g.body.facing = Math.PI / 2;
    for (let i = 0; i < 6; i++) g.update(1 / 30, null);
    window.__upd7 = g.update; g.update = () => {};
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = house.doorX; r.cam.y = house.doorY + 30;
  });
  await wait(p, 900);
  if (await shot(p, 'b', '22_risen')) return;
  await p.evaluate(() => { window.__av.game.update = window.__upd7; });
  // 23. 穢れの広がり（浄化していない祭壇の周りの黒い地面と、枯れた木）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 140) g.update(1 / 30, null);
    window.__thawed23 = await window.__thawDay(g); g.weather = 'clear'; g.applyWeather(); g.banner = null;
    const s = g.world.sites.filter((o) => !o.purified && o.kind === 'graveyard').sort((a, b) => b.r - a.r)[0] ?? g.world.sites.find((o) => !o.purified);
    for (let i = 0; i < 12; i++) window.__fu.updateBlight(g, true);
    g.siteState[s.id].guardDay = g.clock.day;
    g.body.x = s.x + s.r + 200; g.body.y = s.y + 120;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = s.x + s.r * 0.9; r.cam.y = s.y + 40;
  });
  await wait(p, 1500);
  // 冬から春へ進めた時は、雪の溶けた地面になるまで待つ。
  const moved23 = await p.evaluate(() => window.__thawed23);
  const thaw23 = moved23 && PARTS.b.slice(PARTS.b.indexOf('23_blight')).some(want) ? await settleGround(p, '23_blight') : () => {};
  const end23 = await shot(p, 'b', '23_blight');
  await thaw23();
  if (end23) return;
  // 24. 陥落した集落の跡（骨と瓦礫）と、最後の記録
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const life = await import('/src/game/life.ts');
    const v = g.settlements.find((s) => !s.fallen && s.id !== g.homeSid && !g.npcs.some((n) => !n.gone && n.sid === s.id)) ?? g.settlements.find((s) => !s.fallen && s.id !== g.homeSid);
    let n = 0;
    while (!v.fallen && n++ < 30) life.resolveRaid(g, v, 500, 'large');
    for (const c of g.corpses.filter((o) => o.sid === v.id)) { window.__fu.rise(g, c); }
    g.undead = g.undead.filter((u) => u.rid == null);
    let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); // 撮り直しても同じになるよう、固定シードの乱数を使う
    for (const x of g.residents.filter((o) => o.restSid === v.id)) if (!g.remains.some((m) => m.rid === x.id)) window.__fu.addRemains(g, x.id, v.x + (rnd() - 0.5) * 120, v.y + (rnd() - 0.5) * 80);
    g.body.x = v.x + 20; g.body.y = v.y + 70;
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    g.undead = g.undead.filter((u) => u.leash == null || Math.hypot(u.x - v.x, u.y - v.y) > 400);
    window.__fallen = v.id;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = v.x; r.cam.y = v.y + 20;
  });
  await wait(p, 1200);
  if (await shot(p, 'b', '24_fallen_ruin')) return;
  await p.evaluate(() => {
    const { game: g } = window.__av;
    const v = g.settlement(window.__fallen);
    const ch = g.buildings.find((b) => b.sid === v.id && b.type === 'chapel');
    g.body.x = ch.x; g.body.y = ch.y + ch.d / 2 + 6;
    window.__upd8 = g.update; g.update = () => {};
  });
  await p.keyboard.press('KeyF');
  await wait(p, 6000);
  if (await shot(p, 'b', '25_fall_record')) return;
  await closeUi(p);
  await p.evaluate(() => { window.__av.game.update = window.__upd8; });
  // 26. 変わり種と屍騎士（夜、野営地）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    // 夕暮れ（その日の昼の長さ）から 40 秒の夜まで進める。今はどの季節の夜もそれより長いが、夜の長さを変えても日をまたがないよう、その夜のうちに止める
    // （またぐと、次の日の夜まで回る）。
    const Ti = await import('/src/game/time.ts'), d0 = g.clock.day;
    const night = Ti.dayLen(g.cal, d0) + Math.max(1, Math.min(40, Ti.nightLen(g.cal, d0) - 10));
    while (g.clock.day === d0 && g.clock.t < night) { g.update(1 / 30, null); g.body.hp = g.body.maxHp; }
    g.banner = null; g.undead.length = 0;
    const cx = g.world.camp ? g.world.camp.x : g.body.x, cy = g.world.camp ? g.world.camp.y : g.body.y;
    g.body.x = cx; g.body.y = cy + 60; g.body.offhand = 'torch'; g.body.facing = -Math.PI / 2;
    const dk = g.spawnUndead('deadknight', cx, cy + 14, -1); dk.anchor = { x: cx, y: cy, r: 240 }; dk.heading = Math.PI / 2; dk.guard = 50;
    ['drowned', 'ashen', 'frost', 'thorn'].forEach((v, i) => { const u = g.spawnUndead('zombie', cx - 60 + i * 40, cy + 34 + (i % 2) * 10, -1); u.variant = v; u.heading = Math.PI / 2; u.moving = true; });
    for (let i = 0; i < 4; i++) g.update(1 / 30, null);
    window.__upd9 = g.update; g.update = () => {};
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = cx; r.cam.y = cy + 30;
  });
  await wait(p, 900);
  if (await shot(p, 'b', '26_variants_deadknight')) return;
  await p.evaluate(() => { window.__av.game.update = window.__upd9; });
  // 27. 霧の朝の村
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    g.undead.length = 0;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 60) g.update(1 / 30, null);
    g.weather = 'fog'; g.applyWeather(); g.banner = null;
    g.body.x = g.home.x; g.body.y = g.home.y + 50;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y - 20;
  });
  await wait(p, 1500);
  if (await shot(p, 'b', '27_fog')) return;
  // 28. 冬、凍った川
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    // その世界の暦の、今の冬（冬でなければ次の冬）の半ば（雪がいちばん深く、川が凍りきった頃）。季節の日数は世界ごとに違う（長い冬の世界など）。
    const { seasonOf, seasonDay } = await import('/src/game/time.ts');
    let d = g.clock.day;
    while (seasonOf(g.cal, d) !== 3) d++;
    window.__cureHero(g);
    g.clock.day = d - seasonDay(g.cal, d) + Math.floor(g.cal.plan[3] / 2); g.weather = 'snow'; g.applyWeather(); g.banner = null;
    const rv = g.world.rivers[0];
    const pt = rv.pts.reduce((best, q) => (Math.hypot(q.x - g.home.x, q.y - g.home.y) < Math.hypot(best.x - g.home.x, best.y - g.home.y) ? q : best), rv.pts[0]);
    g.body.x = pt.x; g.body.y = pt.y;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = pt.x; r.cam.y = pt.y;
  });
  await wait(p, 1500);
  // 撮らない時は待たない（雪の地面を焼き上げるのに数分かかる。32 は自分で地面を待つ）。
  const thaw28 = want('28_frozen_river') ? await settleGround(p, '28_frozen_river') : () => {};
  const end28 = await shot(p, 'b', '28_frozen_river');
  await thaw28();
  if (end28) return;
  // 29. 住民手帳の「この世界の記録」のページ
  await p.evaluate(() => { const g = window.__av.game; g.fallSeen = g.settlements.filter((s) => s.fallen).map((s) => s.id); });
  await p.keyboard.press('Tab'); await wait(p, 300);
  await p.keyboard.press('Tab'); await wait(p, 300);
  await p.keyboard.press('Tab'); await wait(p, 300);
  await p.keyboard.press('Tab'); await wait(p, 800);
  if (await shot(p, 'b', '29_world_record')) return;
  // 30. 手帳の手引き
  await p.keyboard.press('Tab'); await wait(p, 800);
  if (await shot(p, 'b', '30_guide')) return;
  await closeUi(p);
  // 32. 祭壇の跡（鎮まりかけ）で、司祭が名もない骨を弔う（§20）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const M = window.__mi ?? (window.__mi = await import('/src/game/miasma.ts'));
    g.body.dead = false; g.body.hp = g.body.maxHp; g.body.action = 'none'; g.body.corpse = null;
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 90) g.update(1 / 30, null);
    await window.__thawDay(g); g.weather = 'cloudy'; g.applyWeather(); g.banner = null; g.undead.length = 0;
    const s = g.world.sites.filter((o) => o.kind === 'ruin' && M.sourceUp(g, o) && M.bonesOf(g, o).length >= 3)[0] ?? g.world.sites.find((o) => o.kind === 'ruin');
    const sf = g.world.sourceFront(s);
    M.lordFell(g, s, { x: sf.x, y: sf.y, rot: 0 }, null); M.sendRemains(g, s, null); // 主を討ち、骸を火に送った
    g.siteState[s.id].miasma = Math.max(40, g.siteState[s.id].miasma);
    window.__fu.updateBlight(g);
    const bones = M.bonesOf(g, s);
    const pr = g.living.find((x) => x.job === 'priest') ?? window.__adult(g, (x) => window.__notHero(g, x));
    pr.inside = null; pr.trip = null;
    const b0 = bones[0] ?? { x: s.x, y: s.y };
    pr.x = b0.x + 2; pr.y = b0.y + 8; pr.task = { kind: 'cleanse', phase: 1, t: 2, targetId: s.id, x: pr.x, y: pr.y, n: 0 }; pr.state = 'work'; pr.heading = -Math.PI / 2;
    const f = g.world.sourceFront(s);
    g.body.x = f.x + 30; g.body.y = f.y + 26; g.body.offhand = 'shield';
    window.__upd10 = g.update; g.update = () => {};
    window.__sitec = s.id;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = (b0.x + s.sourceX) / 2; r.cam.y = (b0.y + s.sourceY) / 2 + 10;
  });
  await wait(p, 1400);
  // 28 の冬から次の春の一日目へ進めたので、雪が溶けた地面になるまで待つ（ゲームの更新は上で止めてある）。
  if (want('32_priest_cleansing') || want('33_altar_ruin')) await settleGround(p, '32_priest_cleansing');
  if (await shot(p, 'b', '32_priest_cleansing')) return;
  // 33. 祭壇の跡を調べる（穢れの残りと、弔われていない骨）
  await p.evaluate(() => {
    const { game: g } = window.__av;
    const s = g.world.sites[window.__sitec];
    const f = g.world.sourceFront(s);
    g.body.x = f.x; g.body.y = f.y + 6;
    for (const x of g.residents) if (x.alive && Math.hypot(x.x - g.body.x, x.y - g.body.y) < 60) x.x += 120;
  });
  await p.keyboard.press('KeyF');
  await wait(p, 6000);
  if (await shot(p, 'b', '33_altar_ruin')) return;
  await closeUi(p);
  await p.evaluate(() => { window.__av.game.update = window.__upd10; });
  // 31. この世界を閉じる：次の世界へ引き継ぐ人を選ぶ（§30：世界が閉じるのは、自分で選んだ時だけ）
  await p.evaluate(() => { window.__av.ui.closeWorld(window.__av.game); });
  await wait(p, 1200);
  if (await shot(p, 'b', '31_close_world')) return;
}

/** 第6段階（§26）のシーン：騎士でない主人公の暮らし・手帳・仕事・結婚の申し出・新しい職業・振り返り。 */
async function sixth(b, errs) {
  const p = await openPage(b);
  p.on('pageerror', (e) => errs.push('6: ' + e.message));
  await p.goto(`${BASE}/?seed=777&birth=farmer`);
  await ready(p);
  await answerBirth(p);
  await wait(p, 600);
  // 36. 騎士でない主人公（ランダムに決めた年齢の大人）の昼の集落
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    while (g.clock.t < 120) g.update(1 / 30, null);
    g.weather = 'clear'; g.applyWeather(); g.banner = null;
    const k = g.body;
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = k.x; r.cam.y = k.y;
  });
  await wait(p, 1500);
  if (await shot(p, 'c', '36_commoner')) return;
  // 37. 手帳「あなた」のページ
  await p.evaluate(() => { const r = window.__av.game.resident(window.__av.game.body.rid); r.skills = { ...r.skills, farm: 34, gather: 12, carry: 18 }; window.__av.ui.self(window.__av.game); });
  await wait(p, 1200);
  if (await shot(p, 'c', '37_self_page')) return;
  await closeUi(p);
  // 38. 畑の世話をする（大人になった主人公）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const W = await import('/src/game/work.ts');
    const H = await import('/src/game/hero.ts');
    const h = g.resident(g.body.rid);
    h.age = 24; h.job = 'farmer'; h.look = { ...h.look, age: 'adult', job: 'farmer' }; H.refreshBody(g);
    h.answers = [5, 15].map((a) => ({ age: a, q: '', a: '' }));
    const s = g.settlement(h.sid);
    const farm = g.bOf(s).find((b) => b.type === 'farm' && b.progress >= 1);
    g.body.x = farm.x - 10; g.body.y = farm.y + 14;
    farm.growth = 0.4;
    W.startFarm(g, farm);
    r.cam.frame = 0.107; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y;
  });
  await wait(p, 1500);
  if (await shot(p, 'c', '38_work_farm')) return;
  // 39. 結婚の申し出（遊ぶ中で朝に来る。§33 の 25）
  await p.evaluate(() => {
    const g = window.__av.game;
    g.body.channel = null;
    const h = g.resident(g.body.rid);
    h.spouseId = null;
    const o = g.rOf(g.settlement(h.sid)).find((x) => x.sex !== h.sex && x.age >= 17 && x.spouseId == null && x.id !== h.id);
    if (o) g.life.proposal = o.id;
  });
  await wait(p, 2000);
  if (await shot(p, 'c', '39_proposal')) return;
  await p.evaluate(() => { window.__av.game.life.proposal = undefined; window.__av.ui.closeModal(); });
  // 42. 新しい職業の住民（墓守・薬師・行商人・鐘つき・祓い手）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const h = g.resident(g.body.rid);
    const s = g.settlement(h.sid);
    const jobs = ['gravekeeper', 'herbalist', 'peddler', 'bellringer', 'exorcist'];
    const ad = g.rOf(s).filter((x) => x.age >= 15 && x.id !== h.id).slice(0, 5);
    ad.forEach((x, i) => { x.job = jobs[i]; x.look = { ...x.look, job: jobs[i] }; x.inside = null; x.x = s.x - 60 + i * 28; x.y = s.y + 70; x.task = null; x.heading = Math.PI / 2; });
    window.__upd6 = g.update; g.update = () => {};
    g.body.x = s.x; g.body.y = s.y + 110;
    r.cam.frame = 0.113; r.cam.fit(innerHeight); r.cam.x = s.x; r.cam.y = s.y + 80;
  });
  await wait(p, 1300);
  if (await shot(p, 'c', '42_new_jobs')) return;
  await p.evaluate(() => { window.__av.game.update = window.__upd6; });
  // 43. 一生の振り返り
  await p.evaluate(async () => { const g = window.__av.game; const R = await import('/src/game/residents.ts'); R.die(g, g.resident(g.body.rid), '老衰'); });
  // 倒れてから 3 秒（ゲームの時間）で振り返りが開く。撮影は重く、こま数が少ないので、待たずに開く。
  await wait(p, 3000);
  await p.evaluate(() => { if (!document.querySelector('.review')) window.__av.review(); });
  await untilShown(p, '.review');
  await wait(p, 900);
  if (await shot(p, 'c', '43_life_review')) return;
  await p.close();
}

/** 第6段階の手直し（§29）のシーン：聖堂で誓いを立てる・誓った騎士・騎士の死・騎士の一生の振り返り。 */
async function oath(b, errs) {
  const p = await openPage(b);
  p.on('pageerror', (e) => errs.push('d: ' + e.message));
  await p.goto(`${BASE}/?seed=4242&birth=hunter`);
  await ready(p);
  await answerBirth(p);
  await wait(p, 600);
  // 44. 大人になった主人公が、自分の集落の聖堂で誓いを立てる（得る物と手放す物）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const H = await import('/src/game/hero.ts');
    const O = await import('/src/game/oath.ts');
    const N = await import('/src/game/npc.ts');
    while (g.clock.t < 120) g.update(1 / 30, null);
    g.weather = 'clear'; g.applyWeather(); g.banner = null;
    const h = g.resident(g.body.rid);
    h.age = 22; h.job = 'hunter'; h.spouseId = null; h.look = { ...h.look, age: 'adult', job: 'hunter' }; H.refreshBody(g);
    h.answers = [5, 15].map((a) => ({ age: a, q: '', a: '' }));
    h.skills = { ...h.skills, fight: 34 };
    const s = g.settlement(h.sid);
    for (const n of O.knightsOf(g, s)) N.fall(g, n, '撮影のため');
    const ch = g.bOf(s).find((b) => b.type === 'chapel');
    g.body.x = ch.doorX; g.body.y = ch.doorY + 4;
    window.__updD = g.update; g.update = () => {};
    for (const x of g.residents) if (x.alive && x.id !== h.id && Math.hypot(x.x - ch.doorX, x.y - ch.doorY) < 60) { x.x += 90; x.y += 40; x.task = null; x.sayText = null; }
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = ch.x; r.cam.y = ch.y + 30;
  });
  await wait(p, 600);
  await p.keyboard.press('KeyF');
  await wait(p, 1200);
  // 聖堂の「誓いを立て、この集落を守る騎士になる」まで選びを動かし、F で誓いの画面を開く。
  // 選びは一番下（立ち去る）から始まり、端で折り返さないので、誓いの項目のある向きへ動かす。
  for (let i = 0; i < 12; i++) {
    const move = await p.evaluate(() => {
      const opts = [...document.querySelectorAll('.opt')];
      const at = opts.findIndex((o) => o.classList.contains('sel')), to = opts.findIndex((o) => o.textContent.includes('誓いを立て'));
      return at < 0 || to < 0 || at === to ? 0 : Math.sign(to - at);
    });
    if (!move) break;
    await p.keyboard.press(move < 0 ? 'KeyW' : 'KeyS'); await wait(p, 120);
  }
  // 説明文を打ち出している間の F は、決定ではなく打ち出しを最後まで出す（ui.confirm）。出し終わってから決める。
  await until(p, () => { const t = window.__av.ui.typing; return !t || t.shown >= t.total; });
  await p.keyboard.press('KeyF');
  await wait(p, 5000); // 本文が一文字ずつ出るのを待つ
  if (await shot(p, 'd', '44_oath')) return;
  // 45. 誓いを立てた騎士（聖堂の剣と鎧の姿）と、手帳の「あなた」のページ
  await closeUi(p);
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    g.update = window.__updD;
    const W = await import('/src/game/work.ts');
    const s = g.settlement(g.resident(g.body.rid).sid);
    W.startSwear(g, s);
    for (let i = 0; i < 30 * 8; i++) g.update(1 / 30, null);
    g.banner = null;
    r.cam.frame = 0.113; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y;
    window.__av.ui.self(g);
  });
  await wait(p, 1500);
  if (await shot(p, 'd', '45_sworn_knight')) return;
  await closeUi(p);
  // 46. 騎士の死：夜の門で屍者に倒される（もう聖堂では目覚めない）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const s = g.settlement(g.resident(g.body.rid).sid);
    const gate = s.gates[0];
    g.body.x = gate.x - Math.cos(gate.angle) * 40; g.body.y = gate.y - Math.sin(gate.angle) * 40;
    g.body.hp = 1;
    for (let i = 0; i < 3; i++) g.spawnUndead('zombie', g.body.x + 12 + i * 8, g.body.y + (i - 1) * 10, -1);
    let n = 0;
    while (!g.body.dead && n++ < 30 * 20) g.update(1 / 30, null);
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y;
  });
  await wait(p, 300); // 死んだ知らせ（「〜は死んだ」）が薄れ始める前に撮る
  if (await shot(p, 'd', '46_knight_death')) return;
  // 46b. 死んだ瞬間の見せ方を見終える頃（振り返りが開く少し前。亡骸へ寄り、色が抜けきる）。撮影はこま数が少なく、死んでからの秒が実時間より遅れるので、手で進める。
  await p.evaluate(async () => { const D = await import('/src/game/deathmoment.ts'); window.__av.game.lifeOverT = D.DEATH_HOLD * 0.85; });
  await wait(p, 400);
  if (await shot(p, 'd', '46b_knight_death_late')) return;
  // 47. 騎士として生きた一生の振り返り
  await wait(p, 3000);
  await p.evaluate(() => { if (!document.querySelector('.review')) window.__av.review(); });
  await untilShown(p, '.review');
  await wait(p, 900);
  if (await shot(p, 'd', '47_knight_review')) return;
  await p.close();
}

/** 誰もいない世界（§30）：すべて落ちても世界は続く・廃村に身を寄せる流れ者・住み直し・遠くから流れ着いた誰か。 */
async function emptyWorld(b, errs) {
  const p = await openPage(b);
  p.on('pageerror', (e) => errs.push('e: ' + e.message));
  await p.goto(`${BASE}/?seed=12345`);
  await ready(p);
  await wait(p, 600);
  // 48. 生き残りの集落が、すべて落ちた（主人公は家を失って、落ちた集落の跡に立っている）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const R = await import('/src/game/residents.ts');
    while (g.clock.t < 90) g.update(1 / 30, null);
    g.weather = 'cloudy'; g.applyWeather();
    const h = g.resident(g.body.rid);
    const home = g.settlement(h.sid);
    h.sid = -1; h.homeId = null; g.residentsChanged();
    for (const s of g.settlements) for (const o of [...g.rOf(s)]) R.die(g, o, '撮影のため');
    for (const o of g.residents) if (o.alive && o.trip) R.die(g, o, '撮影のため');
    g.npcs = [];
    g.corpses = [];
    for (const u of g.undead) u.deadT = 2.4;
    g.body.x = home.x + 20; g.body.y = home.y + 40;
    window.__ruin = home.id;
    for (let i = 0; i < 30; i++) g.update(1 / 30, null);
    // 跡に残った屍者は、撮る間だけ遠ざける。
    g.undead = g.undead.filter((u) => Math.hypot(u.x - home.x, u.y - home.y) > 700);
    g.body.hp = g.body.maxHp;
    for (const o of g.residents) if (o.id === g.body.rid) o.infectedDay = null;
    r.cam.frame = 0.09; r.cam.fit(innerHeight); r.cam.x = home.x; r.cam.y = home.y + 20;
  });
  await wait(p, 1500);
  if (await shot(p, 'e', '48_all_fallen')) return;
  // 49. 廃村に身を寄せた流れ者（地図の外から来て、跡で待っている）
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const T = await import('/src/game/travel.ts');
    g.banner = null;
    const s = g.settlement(window.__ruin);
    for (let i = 0; i < 2; i++) {
      const w = T.spawnToRuin(g);
      const t = w.trip;
      t.ruin = s.id; t.tx = s.x; t.ty = s.y; t.camp = true; w.path = [];
      w.x = s.x - 30 + i * 26; w.y = s.y + 52 + i * 6; w.age = 28 + i * 9;
    }
    g.body.x = s.x + 26; g.body.y = s.y + 50;
    for (let i = 0; i < 20; i++) g.update(1 / 30, null);
    g.undead = g.undead.filter((u) => Math.hypot(u.x - s.x, u.y - s.y) > 700);
    r.cam.frame = 0.113; r.cam.fit(innerHeight); r.cam.x = s.x; r.cam.y = s.y + 45;
  });
  await wait(p, 1200);
  if (await shot(p, 'e', '49_ruin_camp')) return;
  // 50. 三人そろった夜明けに、跡に住み直す
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const Ti = await import('/src/game/time.ts');
    g.world.mods.wandererMul = 0;
    const d = g.clock.day;
    g.clock.t = Ti.dayLen(g.cal, d) + Ti.nightLen(g.cal, d) - 0.05;
    let n = 0;
    while (g.clock.day === d && n++ < 200) g.update(1 / 30, null);
    for (let i = 0; i < 60; i++) g.update(1 / 30, null);
    const s = g.settlement(g.homeSid);
    r.cam.frame = 0.093; r.cam.fit(innerHeight); r.cam.x = s.x; r.cam.y = s.y + 10;
  });
  await wait(p, 1500);
  if (await shot(p, 'e', '50_resettled')) return;
  // 51. 主人公が死に、続けられる人が誰もいない：遠くから流れ着いた誰か
  await p.evaluate(async () => {
    const { game: g } = window.__av;
    const R = await import('/src/game/residents.ts');
    for (const s of g.settlements) for (const o of [...g.rOf(s)]) if (o.id !== g.body.rid) R.die(g, o, '撮影のため');
    for (const o of g.residents) if (o.alive && o.trip) R.die(g, o, '撮影のため');
    R.die(g, g.resident(g.body.rid), '屍者に襲われた');
  });
  await wait(p, 3000);
  await p.evaluate(() => { if (!document.querySelector('.review')) window.__av.review(); });
  await untilShown(p, '.review');
  // 振り返りの一番下（続ける人の一覧）を見せる。
  await p.evaluate(() => { const el = document.querySelector('.review'); if (el) el.scrollTop = el.scrollHeight; });
  await wait(p, 900);
  if (await shot(p, 'e', '51_drifter_choice')) return;
  // 52. 流れ着いた誰かとして始まる（朝、廃村の手前に立つ）
  await p.keyboard.press('KeyF');
  await wait(p, 400);
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    for (let i = 0; i < 30; i++) g.update(1 / 30, null);
    r.cam.frame = 0.1; r.cam.fit(innerHeight); r.cam.x = g.body.x; r.cam.y = g.body.y - 30;
  });
  await wait(p, 1200);
  if (await shot(p, 'e', '52_drifter_start')) return;
  await p.close();
}

/** 門の開け閉め（§31）：昼に開いた木の門・夜に閉じた門・夜に人を通すため少し開けた門・石の門の昼と夜。 */
async function gates(b, errs) {
  const p = await openPage(b);
  p.on('pageerror', (e) => errs.push('f: ' + e.message));
  await p.goto(`${BASE}/?seed=12345&birth=knight`);
  await ready(p);
  await wait(p, 500);
  // 53. 昼：木の門は開いている（主人公が門の前に立つと「F：門を閉める」）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    while (g.clock.t < 100) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
    // NPC の騎士のいる柵の村の、建ち上がった門。
    const n = g.npcs.find((o) => !o.gone && g.settlement(o.sid) && !g.settlement(o.sid).fallen);
    const v = n ? g.settlement(n.sid) : g.settlements[1];
    const gate = g.bOf(v).find((o) => (o.type === 'palisade_gate' || o.type === 'stonewall_gate') && o.progress >= 1 && !o.broken);
    window.__gate = gate.id;
    window.__vil = v.id;
    window.__gpos = [gate.x, gate.y];
    // 夜の間に柵が建て替わっても、同じ場所の門を探し直せるように。
    window.__findGate = () => {
      const [x, y] = window.__gpos;
      const list = g.bOf(g.settlement(window.__vil)).filter((o) => (o.type === 'palisade_gate' || o.type === 'stonewall_gate') && o.progress >= 1);
      list.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      const gt = list[0];
      gt.broken = false; gt.hp = gt.maxHp;
      window.__gpos = [gt.x, gt.y];
      return gt;
    };
    const ox = gate.x - v.x, oy = gate.y - v.y, l = Math.hypot(ox, oy);
    window.__out = [ox / l, oy / l];
    g.body.x = gate.x + (ox / l) * 14; g.body.y = gate.y + (oy / l) * 14 + 4; g.body.offhand = 'torch';
    for (let i = 0; i < 4; i++) { g.detailT = 0; g.update(1 / 30, null); }
    r.cam.frame = 0.133; r.cam.fit(innerHeight); r.cam.rotIndex = 2; r.cam.angle = r.cam.aim(); r.cam.x = gate.x; r.cam.y = gate.y;
  });
  await wait(p, 1200);
  if (await shot(p, 'f', '53_gate_day')) return;
  // 54. 夜：門は閉ざされる
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    while (!g.night) g.update(1 / 30, null);
    for (let i = 0; i < 30 * 30; i++) { g.update(1 / 30, null); for (const u of g.undead) u.deadT = Math.max(u.deadT, 2); }
    g.undead.length = 0;
    const gate = window.__findGate();
    const [ux, uy] = window.__out;
    g.body.x = gate.x + ux * 14; g.body.y = gate.y + uy * 14 + 4;
    r.cam.x = gate.x; r.cam.y = gate.y + 6;
  });
  await wait(p, 1200);
  if (await shot(p, 'f', '54_gate_night')) return;
  // 55. 夜に戻る住民のため、見張りが少しだけ開けた門
  await p.evaluate(async () => {
    const { game: g, renderer: r } = window.__av;
    const Gate = await import('/src/game/gate.ts');
    const gate = window.__findGate();
    const v = g.settlement(gate.sid);
    const res = g.rOf(v).find((o) => o.age >= 15 && o.job !== 'knight' && o.job !== 'watchman' && o.id !== g.heroRid);
    const [ux, uy] = window.__out;
    if (res) { if (res.inside != null) { const b = g.building(res.inside); if (b) b.occupants = b.occupants.filter((id) => id !== res.id); res.inside = null; } res.x = gate.x + ux * 12; res.y = gate.y + uy * 12; res.task = null; }
    g.body.x = gate.x + ux * 40 + uy * 30; g.body.y = gate.y + uy * 40 - ux * 30;
    for (let i = 0; i < 24; i++) { Gate.knock(g, gate.id); g.update(1 / 30, null); }
  });
  await wait(p, 300);
  if (await shot(p, 'f', '55_gate_ajar')) return;
  // 56・57. 石の門の昼と夜（撮るため、門を石の門に建て替えた姿で描く）
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    const gate = window.__findGate();
    gate.type = 'stonewall_gate';
    while (g.night) g.update(1 / 30, null);
    while (g.clock.t < 100) g.update(1 / 30, null);
    g.weather = 'clear'; g.banner = null;
    const [ux, uy] = window.__out;
    g.body.x = gate.x + ux * 16; g.body.y = gate.y + uy * 16 + 4;
    r.cam.x = gate.x; r.cam.y = gate.y + 6;
  });
  await wait(p, 1200);
  if (await shot(p, 'f', '56_stone_gate_day')) return;
  await p.evaluate(() => {
    const { game: g, renderer: r } = window.__av;
    while (!g.night) g.update(1 / 30, null);
    for (let i = 0; i < 30 * 30; i++) { g.update(1 / 30, null); for (const u of g.undead) u.deadT = Math.max(u.deadT, 2); }
    g.undead.length = 0;
    const gate = window.__findGate();
    const [ux, uy] = window.__out;
    g.body.x = gate.x + ux * 16; g.body.y = gate.y + uy * 16 + 4;
  });
  await wait(p, 1200);
  if (await shot(p, 'f', '57_stone_gate_night')) return;
  await p.close();
}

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
