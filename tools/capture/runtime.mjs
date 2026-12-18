// 撮影専用のエントリーポイントを使う。プレイヤーのプロファイルやセーブデータ、外部の開発サーバーには依存しない。
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { root, sourceVersion } from './files.mjs';
import { villageCache } from './villages.mjs';
import { PixelPipe } from './pixels.mjs';

const startSize = { width: 640, height: 360 };

export class Runtime {
  #cancel = new AbortController();
  get signal() { return this.#cancel.signal; }
  pixels = new PixelPipe();
  errors = [];
  timing = {};
  async open() {
    this.version = sourceVersion();
    const t = performance.now();
    this.server = await createServer({
      root, logLevel: 'silent', clearScreen: false,
      plugins: [this.pixels.plugin()],
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, cors: false },
    });
    await this.server.listen();
    this.timing.serverMs = performance.now() - t;
    const gl = process.env.CAPTURE_GL || 'auto';
    const mesa = process.platform === 'linux' && !existsSync('/dev/dri') && !process.env.DISPLAY;
    const choices = gl === 'auto' ? [mesa ? 'mesa' : 'native', 'swiftshader'] : [gl];
    for (const choice of choices) {
      try {
        await this.launch(choice);
        return this;
      } catch (e) {
        await this.browser?.close().catch(() => {});
        if (choice === choices.at(-1)) { await this.server.close(); throw e; }
        this.fallback = e.message;
        this.errors = [];
      }
    }
  }

  async launch(gl) {
    if (!['mesa', 'swiftshader', 'native'].includes(gl)) throw new Error('CAPTURE_GL に auto, mesa, swiftshader, native のいずれかを指定してください');
    const args = ['--ignore-gpu-blocklist'];
    if (gl !== 'native') args.push('--use-gl=angle', '--use-angle=' + (gl === 'mesa' ? 'gl-egl' : 'swiftshader'));
    if (gl === 'swiftshader') args.push('--enable-unsafe-swiftshader');
    const env = gl === 'mesa' ? { ...process.env, EGL_PLATFORM: 'surfaceless', LIBGL_ALWAYS_SOFTWARE: '1',
      LP_NUM_THREADS: process.env.LP_NUM_THREADS || String(availableParallelism()) } : process.env;
    const t = performance.now();
    this.browser = await chromium.launch({ args, env });
    this.timing.browserMs = performance.now() - t;
    const opening = performance.now();
    const p = await this.browser.newPage({ viewport: startSize, deviceScaleFactor: 1 });
    this.timing.pageMs = performance.now() - opening;
    this.page = p;
    const report = message => { if (this.errors.length < 20) this.errors.push(message); };
    p.on('pageerror', e => report(e.message));
    p.on('crash', () => report('Chromium の撮影ページが終了しました'));
    p.on('console', m => { if (m.type() === 'error' || /WebGL: (INVALID|OUT_OF_MEMORY|CONTEXT_LOST)/.test(m.text())) report(m.text()); });
    p.on('response', r => { if (r.status() >= 400) report(`${r.status()} ${r.url()}`); });
    const start = performance.now();
    await p.goto(`http://127.0.0.1:${this.server.httpServer.address().port}/tools/capture/frame.html`, { timeout: 90000 });
    this.check();
    if (!await p.evaluate(() => !!window.__av?.capture)) {
      await p.waitForFunction(() => !!window.__av?.capture, null, { timeout: 5000 }).catch(() => {});
      this.check();
    }
    this.capabilities = await this.call('info');
    this.timing.gameMs = performance.now() - start;
    this.platform = { chromium: this.browser.version(), gl, gpu: this.capabilities.gpu, os: process.platform,
      arch: process.arch, lpThreads: gl === 'mesa' ? env.LP_NUM_THREADS : undefined };
    this.platform.fallback = this.fallback;
  }

  moviePlatform() {
    if (!this.ffmpeg) {
      try { this.ffmpeg = execFileSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 5000 }).split('\n')[0]; }
      catch { throw new Error('動画には ffmpeg と ffprobe が必要です。PATH を確認してください'); }
    }
    return { ...this.platform, ffmpeg: this.ffmpeg };
  }

  get healthy() { return this.browser?.isConnected() && !this.page?.isClosed() && !this.errors.length; }
  check() {
    if (this.errors.length) throw new Error('ブラウザの例外を検出しました。 ' + this.errors.join(' / '));
  }

  async call(name, ...args) {
    if (name !== 'load' || !args[0]?.resumeVillage) return this.#invoke(name, args);
    const key = await this.#invoke('villageKey', args);
    if (!key) return this.#invoke(name, args);
    const cache = villageCache(key, this.version, this.platform);
    const { villageData, ...result } = await this.#invoke('load', [args[0], cache.read()]);
    if (villageData) {
      try {
        if (cache.write(villageData)) result.villageStored = true;
        else result.villageWarning = '村の写しが8 MiBを超えたためメモリだけで使います';
      } catch (error) {
        await this.#invoke('retryVillage', [key, villageData]);
        result.villageWarning = '村の写しを残せません。' + error.message;
      }
    }
    return result;
  }

  async #invoke(name, args) {
    this.check();
    const result = await this.page.evaluate(([name, args]) => {
      // Playwright は例外の追加プロパティを転送しないため、被写体がない場合は missingSubject を戻り値に含める。
      try { return window.__av.capture[name](...args); }
      catch (error) {
        if (error?.missingSubject && ['load', 'setCamera', 'prepareCameras', 'seek', 'frame'].includes(name)) return { missingSubject: error.message };
        throw error;
      }
    }, [name, args]);
    this.check();
    if (result?.missingSubject) throw Object.assign(new Error(result.missingSubject), { missingSubject: true });
    return result;
  }

  async configure({ width, height, fx, hud }) {
    const size = this.page.viewportSize();
    if (size.width !== width || size.height !== height) await this.page.setViewportSize({ width, height });
    await this.call('configure', fx, hud);
  }

  async close() {
    this.#cancel.abort();
    await this.browser?.close().catch(() => {});
    await this.server?.close();
  }
}
