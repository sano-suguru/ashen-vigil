// 場面の舞台：ゲームのページの中で、状態を仕込み、人と同じキーとマウスの出来事だけで主人公を動かす。
// 仕込みは自由だが、動き出してからは操作しか渡さない。本編で起こらない動きや威力を映さないためである。
import { makeFoe } from '../../src/game/foe-ai';
import { makeItem, type Roll } from '../../src/game/gear';
import { computeStats } from '../../src/game/hero';
import { setSkill } from '../../src/game/learn';
import { addStruct } from '../../src/game/base';
import { inShape } from '../../src/game/combat';
import { NO_INTENT } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import type { BuildKind, Foe, Item, SlotName, Structure } from '../../src/game/types';
import { FRAME_MAX, FRAME_MIN } from '../../src/render/camera';
import type { Renderer } from '../../src/render/renderer';
import { makeLogo } from '../../src/ui/logo';
import type { Ui } from '../../src/ui/ui';
import { CUTS } from './scenes';

export interface Cut {
  /** 状態を作る。助走（lead 秒）の前に一度だけ呼ぶ。 */
  set(s: Scene): void;
  /** 一コマごとの操作。t は映像の頭からの秒で、助走の間は負。 */
  play?(s: Scene, t: number): void;
  /** play が覚えておく時刻。 */
  at?: number;
}
interface Page { game: Game; renderer: Renderer; ui: Ui }
declare global { interface Window { lychgate: Page; scene: Scene } }

const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', dodge: 'Space', flask: 'Digit1', use: 'KeyF', s2: 'KeyQ', s3: 'KeyE', s4: 'KeyR', s5: 'KeyC', s6: 'KeyX' };
const PADS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

export class Scene {
  readonly g: Game = window.lychgate.game;
  readonly r: Renderer = window.lychgate.renderer;
  readonly ui: Ui = window.lychgate.ui;
  readonly log: { t: number; k: string; far: number }[] = [];
  t = 0;
  private k = 0;
  private want = new Set<string>();
  private down = new Set<string>();
  private lmb = false; private rmb = false; private wasL = false; private wasR = false;
  private mouse: { x: number; y: number } | null = null;
  private at: { x: number; y: number; up: number } | null = null;
  private pointer: HTMLImageElement | null = null;
  private done = new Set<string>();
  constructor(readonly cut: Cut, private lead: number) {}
  get h() { return this.g.hero; }

  // ───── 仕込み

  /** 出てくる者と、地に残る物を片付ける。 */
  clear(): void { const g = this.g; g.foes = []; g.bodies = []; g.shots = []; g.patches = []; g.tells = []; g.drops = []; g.boss = null; g.notes.length = 0; g.asks.length = 0; g.takeFx(); }
  place(x: number, y: number, heading = 0.8): void { const p = this.g.zone.near(x, y, 6), h = this.h; h.x = p.x; h.y = p.y; h.heading = h.aim = heading; h.ghost = 0; this.r.cam.jump(p.x, p.y); }
  /** 段階を上げる。欄の数・知っている技・施設の丈夫さも、その段階の物になる。 */
  level(n: number): void { this.g.level = n; this.g.points = 0; this.g.refresh(); this.full(); }
  full(): void { const { g, h } = this; h.hp = g.stats.hp; h.spirit = g.stats.spirit; h.flasks = g.stats.flask; h.cds = {}; }
  item(slot: SlotName, roll: Partial<Roll> & { virtue?: string } = {}): Item { const kind = (slot === 'weapon' ? 'weapon' : slot.replace(/\d/, '')) as Item['kind'], { virtue, ...o } = roll, it = makeItem(this.g.rng, { level: this.g.level, kind, rank: 0, ...o }); if (virtue) it.virtue = virtue; it.seen = true; return it; }
  wear(slot: SlotName, roll: Partial<Roll> & { virtue?: string } = {}): Item { const it = this.item(slot, roll); this.g.gear[slot] = it; computeStats(this.g); this.g.refresh(); return it; }
  /** 欄の順に、技と、その変化。 */
  skills(...list: (readonly [string, ...string[]])[]): void { const g = this.g; list.forEach(([id, ...mods], i) => { for (const m of mods) g.mods.add(m); g.skillMods[id] = mods; setSkill(g, i, id); }); g.refresh(); this.full(); }
  foe(kind: string, x: number, y: number, o: { level?: number; rank?: number; boss?: string; state?: Foe['state']; heading?: number; hp?: number; horde?: boolean } = {}): Foe {
    const p = this.g.zone.near(x, y, 6), f = makeFoe(this.g, kind, p.x, p.y, o.level ?? this.g.level, { rank: o.rank ?? 0, ...(o.boss ? { boss: o.boss } : { traits: [] }), ...(o.horde ? { horde: true } : {}) } as never);
    f.state = o.state ?? 'chase'; f.leash = 1e9; f.heading = o.heading ?? Math.atan2(this.h.y - p.y, this.h.x - p.x); if (o.hp) f.hp = f.max = o.hp; this.g.foes.push(f); return f;
  }
  struct(kind: BuildKind, x: number, y: number, rot = 0, level = 1): Structure { return addStruct(this.g, kind, x, y, rot, level); }

  /** 主人公から、画面の右へ dx・下へ dy だけ離れた所（世界の単位）。 */
  rel(dx: number, dy: number, o: { x: number; y: number } = this.h): { x: number; y: number } { const d = this.r.cam.screenDirToWorld(dx, dy); return { x: o.x + d.x, y: o.y + d.y }; }
  /** 画面の寄せ具合（遊ぶ人がホイールで変えられる範囲だけ）。 */
  zoom(k: number): void { this.r.cam.frame = Math.max(FRAME_MIN, Math.min(FRAME_MAX, k)); this.r.cam.fit(innerHeight); }
  /** 映す前に、ゲームをそのまま進める（大群が壁まで歩いて来るのを待つ、など）。 */
  run(secs: number, until?: () => boolean): void { for (let i = 0; i < secs * 60 && !until?.(); i++) { this.g.update(NO_INTENT); this.g.takeFx(); } }

  /** 落とす物を決めておく。何が落ちるかは本編でも運なので、その運だけを選ぶ。 */
  loot(f: Foe, item: Item): void { this.loots.push({ f, item }); }
  private loots: { f: Foe; item: Item }[] = [];

  // ───── 操作（一コマごとに押し直す）

  /** いちばん近い敵へ寄って打ち、当たる寸前の攻撃は回避する。人の手の代わりで、敵の動きが少し変わっても殺陣が崩れない。 */
  fight(o: { reach?: number; dodge?: boolean; swing?: boolean; at?: Foe | null } = {}): Foe | null {
    const h = this.h, f = o.at ?? this.near(600); if (!f) return null;
    this.aimAt(f); const d = Math.hypot(f.x - h.x, f.y - h.y), reach = (o.reach ?? 44) + f.r;
    if (o.dodge !== false && this.g.tells.some((t) => !t.safe && t.dur - t.t < 0.16 && inShape(t as never, h.x, h.y, 6))) { this.press('dodge'); this.walk(Math.atan2(h.y - f.y, h.x - f.x) + 1.4); return f; }
    if (d > reach * 0.8) this.walk(Math.atan2(f.y - h.y, f.x - h.x));
    if (o.swing !== false && d < reach) this.attack();
    return f;
  }

  /** 世界の向きへ歩く。キーは八方向しかないので、いちばん近い向きになる。 */
  walk(a: number | null): void {
    if (a === null) return;
    let best = PADS[0] as readonly [number, number], bd = -9;
    for (const p of PADS) { const d = this.r.cam.screenDirToWorld(p[0], p[1]), v = (d.x * Math.cos(a) + d.y * Math.sin(a)) / Math.hypot(d.x, d.y); if (v > bd) { bd = v; best = p; } }
    this.pad(best[0], best[1]);
  }
  /** 画面の向きで歩く。 */
  pad(x: number, y: number): void { if (x > 0) this.want.add(KEYS.right); if (x < 0) this.want.add(KEYS.left); if (y > 0) this.want.add(KEYS.down); if (y < 0) this.want.add(KEYS.up); }
  walkTo(x: number, y: number, near = 8): boolean { const d = Math.hypot(x - this.h.x, y - this.h.y); if (d < near) return true; this.walk(Math.atan2(y - this.h.y, x - this.h.x)); return false; }
  aim(x: number, y: number, up = 0): void { this.at = { x, y, up }; }
  aimAt(f: { x: number; y: number } | null | undefined): void { if (f) this.aim(f.x, f.y); }
  /** 画面の点へマウスを動かす（CSS ピクセル）。 */
  point(x: number, y: number): void { this.mouse = { x, y }; this.at = null; }
  attack(on = true): void { if (on) this.lmb = true; }
  skill(i: number): void { if (i === 0) this.rmb = true; else this.want.add(KEYS[`s${i + 1}` as 's2']); }
  press(a: keyof typeof KEYS): void { this.want.add(KEYS[a]); }
  key(code: string): void { this.want.add(code); }
  /** 名前ごとに、時刻 at を過ぎた最初のコマで一度だけ true。 */
  once(name: string, at = -99): boolean { if (this.t < at || this.done.has(name)) return false; this.done.add(name); return true; }
  /** [a, b) の間か。 */
  in(a: number, b: number): boolean { return this.t >= a && this.t < b; }
  /** いちばん近い、立っている敵。 */
  near(range = 400, x = this.h.x, y = this.h.y): Foe | null { let b: Foe | null = null, d = range; for (const f of this.g.foes) { const q = Math.hypot(f.x - x, f.y - y); if (f.state !== 'dead' && !f.hidden && q < d) { d = q; b = f; } } return b; }

  // ───── 画面の上の物を押す

  /** 目当ての要素へマウスを滑らせ、着いたら（click なら）押す。着くまでは false。 */
  reach(e: Element | null | undefined, secs = 0.35, click = true, key = ''): boolean {
    if (!e) return false;
    const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, name = `reach:${key || e.textContent}`, m = this.mouse ?? { x: innerWidth / 2, y: innerHeight / 2 };
    const q = (this.glide ??= { name, x: m.x, y: m.y, t: this.t }); if (q.name !== name) { this.glide = { name, x: m.x, y: m.y, t: this.t }; return false; }
    const k = Math.min(1, (this.t - q.t) / secs), s = k * k * (3 - 2 * k); this.point(q.x + (x - q.x) * s, q.y + (y - q.y) * s);
    document.querySelectorAll('.film-hover').forEach((h) => h.classList.remove('film-hover')); if (k > 0.8) { e.classList.add('film-hover'); e.dispatchEvent(new MouseEvent('mouseenter')); }
    if (k < 1) return false;
    if (click && !this.done.has(name)) { this.done.add(name); (e as HTMLElement).click(); }
    return true;
  }
  private glide: { name: string; x: number; y: number; t: number } | null = null;
  /** 遊ぶ人に見えている矢印を映す（画面の撮影には OS の矢印が写らないため）。 */
  cursor(): void {
    if (!this.pointer) { this.pointer = document.createElement('img'); this.pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;image-rendering:pixelated'; this.pointer.src = /url\("?(.+?)"?\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--crosshair'))![1]; document.body.append(this.pointer); }
  }

  /** 締めの題字。ゲームの画面を残したまま、操作の表示だけを引いて重ねる。 */
  card(text: string): void {
    const css = document.head.appendChild(document.createElement('style')), box = document.createElement('div');
    css.textContent = `.ui > * { animation: card-out .6s forwards; } .film-card { position: fixed; inset: 0; z-index: 98; display: grid; place-content: center; justify-items: center; gap: calc(var(--s) * 12px); background: radial-gradient(ellipse 75% 70%, rgba(8,7,7,.82), rgba(8,7,7,.5)); animation: card-in 1s both; } .film-card img { width: calc(var(--s) * 360px) !important; height: calc(var(--s) * 96px) !important; image-rendering: pixelated; } .film-card p { margin: 0; font: calc(var(--s) * 18px) K12x10; color: #e2d6b4; letter-spacing: .1em; animation: card-in .8s .7s both; } @keyframes card-in { from { opacity: 0; } } @keyframes card-out { to { opacity: 0; } }`;
    box.className = 'film-card'; box.append(makeLogo(), Object.assign(document.createElement('p'), { textContent: text })); document.querySelector('.ui')!.after(box);
  }

  // ───── 撮影機から呼ぶ

  /** 描かないコマの分の時間は、次に描くコマへ持ち越す（粒と絵の動きが遅れないように）。 */
  private owed = 0; private draw = true;
  thin(): void { const r = this.r, real = r.render.bind(r); r.render = (g, v) => { this.owed += v.dt; if (!this.draw) return; real(g, { ...v, dt: this.owed }); this.owed = 0; }; }
  before(draw: boolean): void {
    this.t = this.k++ / 60 - this.lead; this.want.clear(); this.lmb = this.rmb = false; this.draw = draw;
    this.loots = this.loots.filter(({ f, item }) => { if (f.state === 'dead') this.g.dropItem(f.x, f.y, item); return f.state !== 'dead'; });
    this.cut.play?.(this, this.t);
    for (const c of this.down) if (!this.want.has(c)) { this.down.delete(c); window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); }
    for (const c of this.want) if (!this.down.has(c)) { this.down.add(c); window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); }
    const cv = this.r.canvas; if (this.at) { const p = this.r.toCss(this.at.x, this.at.y, this.at.up); this.mouse = { x: p.x, y: p.y }; }
    const m = this.mouse ?? { x: innerWidth / 2, y: innerHeight / 2 }, o = { clientX: m.x, clientY: m.y };
    cv.dispatchEvent(new MouseEvent('mousemove', o));
    if (this.lmb !== this.wasL) (this.lmb ? cv : window).dispatchEvent(new MouseEvent(this.lmb ? 'mousedown' : 'mouseup', { ...o, button: 0 }));
    if (this.rmb !== this.wasR) (this.rmb ? cv : window).dispatchEvent(new MouseEvent(this.rmb ? 'mousedown' : 'mouseup', { ...o, button: 2 }));
    this.wasL = this.lmb; this.wasR = this.rmb;
    if (this.pointer) this.pointer.style.transform = `translate(${Math.round(m.x - 11)}px,${Math.round(m.y - 11)}px)`;
  }
}

/** 場面を用意する。 */
export function stage(id: string, lead: number): void {
  const cut = CUTS[id]; if (!cut) throw new Error(`場面「${id}」がない（tools/trailer/scenes.ts）`);
  const s = (window.scene = new Scene(cut, lead)), g = s.g;
  // 場面の途中で記録の上書きや、初めて来た土地の名を挟まない。
  g.notes.length = 0; document.querySelectorAll('.bt, .toast, .ln').forEach((e) => e.remove());
  // 作り物の出来事では :hover が付かないので、同じ見た目を .film-hover にも持たせる。
  const css = document.head.appendChild(document.createElement('style'));
  css.textContent = [...document.styleSheets].flatMap((q) => [...q.cssRules]).filter((q) => q instanceof CSSStyleRule && q.selectorText.includes(':hover')).map((q) => q.cssText.replaceAll(':hover', '.film-hover')).join('\n');
  cut.set(s); s.thin();
  const take = g.takeFx.bind(g); g.takeFx = () => { const l = take(); for (const e of l) s.log.push({ t: s.t, k: e.k, far: e.x || e.y ? Math.hypot(e.x - g.hero.x, e.y - g.hero.y) : 0 }); return l; };
}
