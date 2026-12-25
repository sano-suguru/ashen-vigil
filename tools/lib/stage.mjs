// 舞台：本物の画面を一コマずつ止めながら進め、同じ条件のコマを切り抜いて一枚に並べる。
// ページの中で動く部分（install）と、並べて書き出す部分（Stage）からなる。
import { writeFileSync } from 'node:fs';
import { openGame } from './page.mjs';

/** ページの中：遊びのループを止め、更新と描画を手で進める。 */
function install() {
  Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); // main.ts のループはここで何もせずに戻る
  const L = window.lychgate, S = (window.stage = { clock: 0 });
  const idle = () => ({ ...L.NO_INTENT, ax: L.game.hero.x + 100, ay: L.game.hero.y });
  L.renderer.level = 'high'; L.renderer.resize();
  S.draw = (dt = 0) => { S.clock += dt; L.renderer.render(L.game, { time: S.clock, dt, real: Math.max(dt, 0.001), hint: false }); };
  S.step = (n = 1, it = {}) => { for (let i = 0; i < n; i++) { L.game.update({ ...idle(), ...(typeof it === 'function' ? it(i) : it) }); for (const e of L.game.takeFx()) L.renderer.fx.on(e, L.game); L.renderer.fx.step(1 / 60); S.clock += 1 / 60; } };
  /** 焼き込みを待つ：一コマに焼ける数に限りがあるので、同じコマを何度か描く。 */
  S.settle = (n = 3) => { for (let i = 0; i < n; i++) S.draw(0); };
  S.cam = (x, y, zoom) => { const c = L.renderer.cam; if (zoom) c.zoom = zoom; c.jump(x, y); };
  /** 画面の世界の点 (x, y) のまわり w×h（CSS ピクセル）を切り抜く。 */
  S.crop = (x, y, w, h, up = 0) => {
    const c = L.renderer.canvas, d = L.renderer.dpr, p = L.renderer.toCss(x, y, up), o = document.createElement('canvas'); o.width = w * d; o.height = h * d;
    o.getContext('2d').drawImage(c, Math.round((p.x - w / 2) * d), Math.round((p.y - h / 2) * d), w * d, h * d, 0, 0, w * d, h * d); return o;
  };
  S.cells = [];
  S.sheet = (cols, title = '') => {
    const cs = S.cells, W = Math.max(...cs.map((c) => c.img.width)), H = Math.max(...cs.map((c) => c.img.height)), lab = cs.some((c) => c.label) ? 20 : 0, top = title ? 26 : 0, o = document.createElement('canvas');
    o.width = cols * (W + 4) + 4; o.height = Math.ceil(cs.length / cols) * (H + lab + 4) + 4 + top; const x = o.getContext('2d'); x.fillStyle = '#15161a'; x.fillRect(0, 0, o.width, o.height); x.fillStyle = '#d8d2c0'; x.font = '15px sans-serif';
    if (title) x.fillText(title, 6, 18);
    cs.forEach((c, i) => { const px = 4 + (i % cols) * (W + 4), py = 4 + top + Math.floor(i / cols) * (H + lab + 4); x.drawImage(c.img, px, py); if (c.label) x.fillText(c.label, px + 3, py + H + 15); });
    S.cells = []; return o.toDataURL('image/png');
  };
  S.whole = () => (S.draw(0), L.renderer.canvas.toDataURL('image/png'));
  /** 何もない所に立ち、敵を片付ける。 */
  S.clear = () => { const g = L.game; g.foes = []; g.bodies = []; g.shots = []; g.patches = []; g.tells = []; g.allies = []; g.orbs = []; g.traps = []; g.kegs = []; g.queue.length = 0; g.spans.length = 0; g.stuck.length = 0; g.lobs.length = 0; g.boss = null; L.renderer.fx.clear(); const h = g.hero; h.act = null; h.cds = {}; h.hp = g.stats.hp; h.spirit = 1e6; h.hurtT = 0; h.dead = 0; h.buffs = {}; h.ghost = 0; h.ward = 0; h.dodges = 2; g.toggles = {}; };
}

export class Stage {
  constructor(g) { this.g = g; this.page = g.page; }
  static async open(o = {}) { const g = await openGame({ width: 1280, height: 800, ...o }); return new Stage(g); }
  async start(q) { await this.g.start({ seed: '42', ...q }); await this.page.evaluate(install); }
  run(f, a) { return this.page.evaluate(f, a); }
  async sheet(path, cols, title) { this.save(path, await this.page.evaluate(([c, t]) => window.stage.sheet(c, t), [cols, title])); }
  async whole(path) { this.save(path, await this.page.evaluate(() => window.stage.whole())); }
  /** HUD ごと撮る。 */
  async hud(path) { await this.page.screenshot({ path }); console.log(path); }
  save(path, url) { writeFileSync(path, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); console.log(path); }
  close() { return this.g.close(); }
}
