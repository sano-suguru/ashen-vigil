// 撮影機：本物のゲームのループを、仮想の時計で一コマずつ進めて動画と音に撮る。
// 映像は待てるが、音は実時間でしか鳴らない。そこで AudioContext を OfflineAudioContext に差し替え、
// コマの時刻ごとに書き出しを止めて（suspend）、その間にゲームを一コマ進める。音の時計とコマの時計が同じ物になるので、
// 描画に何秒かかっても、鳴り出しは絵とずれない（ずれは音の一区切り 128 標本 = 2.7 ms まで）。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { writeWav } from './wav.mjs';

export const FPS = 60, RATE = 48000, WIDTH = 1920, HEIGHT = 1080;

/** ページの中（ゲームより先に走る）：時計・タイマー・乱数・音の出口を、撮影の物に差し替える。 */
function install({ seed, rate, secs }) {
  const F = (window.film = { held: false, live: false, now: 1e6, raf: [], timers: new Map(), ids: 1, ctx: null, busy: 0 }), perf = performance.now.bind(performance);
  const raf = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window), drop = window.clearTimeout.bind(window);
  performance.now = () => (F.held ? F.now : perf());
  window.requestAnimationFrame = (f) => { if (F.held) return F.raf.push(f); return raf((t) => { if (F.held) F.raf.push(f); else f(t); }); };
  const timer = (every) => (f, ms = 0, ...a) => {
    const id = F.ids++, q = { at: performance.now() + (+ms || 0), every: every ? Math.max(1, +ms || 0) : 0, run: () => { if (!q.every) F.timers.delete(id); f(...a); } };
    F.timers.set(id, q);
    const arm = () => { q.real = later(() => { if (F.held || !F.timers.has(id)) return; q.at += q.every; q.run(); if (q.every && F.timers.has(id)) arm(); }, Math.max(0, q.at - performance.now())); };
    if (!F.held) arm();
    return id;
  };
  window.setTimeout = timer(false); window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = (id) => { const q = F.timers.get(id); if (q) { drop(q.real); F.timers.delete(id); } };
  // 同じ構成なら同じ絵と音になるよう、見た目と音の揺れの乱数も種から出す。
  let s = seed >>> 0; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  F.reseed = (n) => { s = n >>> 0; };
  const Offline = window.OfflineAudioContext;
  window.AudioContext = class extends Offline {
    constructor() { super(2, Math.ceil(secs * rate), rate); F.ctx = this; }
    get state() { return F.live ? 'running' : 'suspended'; } // 撮り始めるまでは、鳴らす呼び出しを捨てさせる
    resume() { return Promise.resolve(); }
    go() { return super.resume(); }
    async decodeAudioData(b) { F.busy++; try { return await super.decodeAudioData(b); } finally { F.busy--; } }
  };
  // ゲームが出来た瞬間に時計を止める。読み込みにかかる秒は毎回違うので、その間に世界が進むと、同じ種でも敵の動きが変わる。
  let made; Object.defineProperty(window, 'lychgate', { get: () => made, set(v) { made = v; F.held = true; } });
  /** 音の書き出しを始める。 */
  F.hold = async () => { F.reseed(seed); F.live = true; F.k = 0; const at0 = F.ctx.suspend(0); F.done = F.ctx.startRendering(); await at0; };
  /** 一コマ進める：期限の来たタイマー → 描き直し → CSS の動き。 */
  F.tick = () => {
    F.now += 1000 / 60 + 1e-6;
    for (const [id, q] of [...F.timers]) for (let n = 0; F.timers.has(id) && q.at <= F.now && n < 4; n++) { if (q.every) q.at += q.every; q.run(); }
    for (const f of F.raf.splice(0)) f(F.now);
    for (const a of document.getAnimations()) { a.film ??= F.now - 1000 / 60; if (a.playState !== 'paused') a.pause(); const end = a.effect?.getComputedTiming().endTime ?? Infinity, t = F.now - a.film; if (t >= end) a.finish(); else a.currentTime = t; }
  };
  /** 音を次のコマの頭まで進める。 */
  F.listen = async () => { F.k++; const next = F.ctx.suspend(F.k / 60); void F.ctx.go(); await next; };
  /** 書き出した音を [from, to) 秒だけ、16 ビットにせず返す。 */
  F.sound = async (from, to) => {
    void F.ctx.go(); const b = await F.done, a = Math.round(from * rate), n = Math.round((to - from) * rate), out = new Float32Array(n * 2), l = b.getChannelData(0), r = b.getChannelData(1);
    for (let i = 0; i < n; i++) { out[i * 2] = l[a + i] ?? 0; out[i * 2 + 1] = r[a + i] ?? 0; }
    const u = new Uint8Array(out.buffer); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(t);
  };
}

/** 可逆の H.264 へ流し込む口。切り出しと並べ替えを何度しても劣化しない。 */
function encoder(path) {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', '-g', '30', path], { stdio: ['pipe', 'inherit', 'inherit'] });
  const end = once(p, 'close');
  return { write: async (b) => { if (!p.stdin.write(b)) await once(p.stdin, 'drain'); }, close: async () => { p.stdin.end(); const [code] = await end; if (code) throw new Error(`ffmpeg が ${code} で終わった`); } };
}

export class Film {
  static async open() {
    const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
    return Object.assign(new Film(), { server, url: server.resolvedUrls.local[0], errors: [] });
  }
  async close() { await this.server.close(); }

  /** ゲームを開き、録音が読み終わるまで待つ。secs は、助走と余韻を含めた音の長さ。GPU のない機械では描画が一つの芯しか使わないので、並べて撮れるようブラウザを場面ごとに分ける。 */
  async load({ query = {}, seed = 1, secs }) {
    const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => { this.errors.push(e.stack); console.log(`例外 ${e.stack}`); });
    page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
    await page.addInitScript(install, { seed, rate: RATE, secs });
    // 初めて遊ぶ人への案内は消し、描画は細かい方にする。ほかは初めの設定のまま。音楽は別に鳴らして、場面をまたいで敷く。
    await page.addInitScript(() => localStorage.setItem('lychgate.settings', JSON.stringify({ quality: 'high', hints: false, report: false, music: 0 })));
    await page.goto(`${this.url}?${new URLSearchParams(query)}`);
    for (let i = 0; !(await page.evaluate(() => !!window.lychgate)); i++) { if (i > 900) throw new Error('ゲームが始まらない'); await new Promise((r) => setTimeout(r, 100)); }
    await page.evaluate(() => window.lychgate.audio.unlock());
    for (let quiet = 0; quiet < 5;) { await new Promise((r) => setTimeout(r, 100)); quiet = await page.evaluate(() => window.film.busy) ? 0 : quiet + 1; }
    return { page, browser };
  }

  /** 音楽だけを、ゲームの楽器と音源で鳴らして返す（左右交互）。notes は主題（MOTIF）を頭から何音弾くか。 */
  async score({ notes, drone, secs }) {
    const { page, browser } = await this.load({ query: { zone: 'home', origin: 'knight', seed: '42' }, seed: 7, secs: secs + 1 });
    try {
      const b = await page.evaluate(async ({ notes, drone, secs }) => {
        const { MOTIF } = await import('/src/audio/music.ts'), a = window.lychgate.audio, m = a.musicEngine;
        await window.film.hold();
        a.ambBus.disconnect(); a.sfxBus.disconnect(); m.setVolume(1); for (const g of [m.bus, m.wet]) { g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(1, 0); }
        for (const c of notes) m.phrase(c.ins, c.t, MOTIF.slice(0, c.notes).map(([n, d]) => [n === null ? null : n - (c.down ?? 0), d * c.beat]), c.vel, c.pan ?? 0);
        for (const d of drone) m.duskDrone.gain.setTargetAtTime(d.k, d.t, d.slow);
        return window.film.sound(0, secs);
      }, { notes, drone, secs });
      return new Float32Array(Uint8Array.from(Buffer.from(b, 'base64')).buffer);
    } finally { await browser.close(); }
  }

  /**
   * 場面を一つ撮る。lead は映さない助走、tail は映像の後に残す音の秒。
   * every（間隔のコマ数）か at（秒の並び）を渡すと、そのコマだけを描いて画像で返す（下見。描かないコマの分だけ速い）。
   */
  async take({ id, zone = 'home', origin = 'knight', seed = 42, secs, lead = 1, tail = 1.5 }, { out, every = 0, at = null } = {}) {
    const total = lead + secs + tail, { page, browser } = await this.load({ query: { zone, origin, seed: String(seed) }, seed, secs: total + 0.5 }), cdp = await page.context().newCDPSession(page);
    const frames = [], draft = !!(every || at), ks = at?.map((t) => Math.round(t * FPS)), enc = draft ? null : encoder(`${out}/${id}.mkv`), n0 = Math.round(lead * FPS), n1 = n0 + Math.round(secs * FPS), n2 = Math.round(total * FPS);
    try {
      await page.evaluate(async ([id, lead]) => { const { stage } = await import('/tools/trailer/stage.ts'); for (let i = 0; i < 10; i++) window.film.tick(); await stage(id, lead); await window.film.hold(); }, [id, lead]); // 先に数コマ動かし、始まりの表示を済ませる
      for (let k = 0; k < (draft ? n1 : n2); k++) {
        const shoot = k >= n0 && k < n1 && (!draft || (ks ? ks.includes(k - n0) : (k - n0) % every === 0));
        // 助走も、終わりの半秒は描く。地面の焼き込みと粒を、映る前に済ませるため。
        await page.evaluate(async (draw) => { window.scene.before(draw); window.film.tick(); await window.film.listen(); }, draft ? shoot || k === n0 - 1 : k >= n0 - 30 && k < n1);
        if (!shoot) continue;
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }), png = Buffer.from(data, 'base64');
        if (enc) await enc.write(png); else frames.push({ t: (k - n0) / FPS, png });
      }
      const events = await page.evaluate(() => window.scene.log);
      if (enc) {
        const sound = await page.evaluate(([a, b]) => window.film.sound(a, b), [lead, total]);
        await enc.close(); writeWav(`${out}/${id}.wav`, new Float32Array(Uint8Array.from(Buffer.from(sound, 'base64')).buffer), RATE); writeFileSync(`${out}/${id}.json`, JSON.stringify({ id, secs, tail, events }));
      }
      return { frames, events };
    } finally { await browser.close(); }
  }
}
