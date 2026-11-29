// 画面の文字と枠（DOM）。上部の時刻、下部の体力、できごと、ミニマップ、手帳、メニュー、対話。
import type { Game } from '../game/game';
import type { Resident, LogEntry } from '../game/types';
import { clockText, phaseName, seasonName, yearOf, dayOf } from '../game/time';
import { tier } from '../game/village';
import { personLabel } from '../game/lines';
import { BUILD_DEFS, isWall } from '../game/buildings';
import { WORLD_W, WORLD_H } from '../game/constants';
import { G_WATER, G_FORD, G_BRIDGE, G_ROAD, G_FOREST, G_GRAVE, G_ASH } from '../world/world';
import { GRID_W } from '../game/constants';

const WEATHER_NAMES: Record<string, string> = { clear: '晴れ', cloudy: '曇り', rain: '雨', storm: '雷雨', snow: '雪' };

export interface DialogOption {
  label: string;
  action: () => void;
  disabled?: boolean;
  note?: string;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export class UI {
  readonly root: HTMLElement;
  private top: HTMLElement;
  private bottom: HTMLElement;
  private hpFill: HTMLElement;
  private hpText: HTMLElement;
  private stFill: HTMLElement;
  private offhand: HTMLElement;
  private logBox: HTMLElement;
  private mini: HTMLCanvasElement;
  private miniBase: HTMLCanvasElement | null = null;
  private modal: HTMLElement;
  private bannerEl: HTMLElement;
  private toastEl: HTMLElement;
  private restEl: HTMLElement;
  private toastT = 0;
  private hudT = 0;
  /** 開いている画面の種類。 */
  mode: 'none' | 'dialog' | 'notebook' | 'menu' | 'intro' | 'fallen' = 'none';
  tracked: number | null = null;
  private notebookSel: number | null = null;
  onNewWorld: (() => void) | null = null;
  onVolume: ((v: number) => void) | null = null;
  onClose: (() => void) | null = null;
  volume = 0.6;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'ui');
    parent.appendChild(this.root);

    this.top = el('div', 'hud-top frame');
    this.root.appendChild(this.top);

    this.bottom = el('div', 'hud-bottom');
    const hp = el('div', 'bar hp');
    this.hpFill = el('div', 'fill');
    this.hpText = el('div', 'bar-label');
    hp.append(this.hpFill, this.hpText);
    const st = el('div', 'bar st');
    this.stFill = el('div', 'fill');
    st.append(this.stFill, el('div', 'bar-label', 'スタミナ'));
    this.offhand = el('div', 'offhand frame');
    this.bottom.append(hp, st, this.offhand);
    this.root.appendChild(this.bottom);

    this.logBox = el('div', 'log');
    this.root.appendChild(this.logBox);

    const miniWrap = el('div', 'minimap frame');
    this.mini = el('canvas');
    this.mini.width = 240;
    this.mini.height = 120;
    miniWrap.appendChild(this.mini);
    this.root.appendChild(miniWrap);

    this.bannerEl = el('div', 'banner');
    this.root.appendChild(this.bannerEl);
    this.toastEl = el('div', 'toast');
    this.root.appendChild(this.toastEl);
    this.restEl = el('div', 'resting', '休んでいる……');
    this.root.appendChild(this.restEl);

    this.modal = el('div', 'modal');
    this.root.appendChild(this.modal);
  }

  get blocking(): boolean {
    return this.mode !== 'none';
  }

  // ---- 毎フレーム ----

  update(g: Game, dt: number): void {
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.2;
      this.renderTop(g);
    }
    const k = g.knight;
    this.hpFill.style.width = `${(k.hp / k.maxHp) * 100}%`;
    this.hpText.textContent = k.dead ? '倒れている' : `体力 ${Math.ceil(k.hp)} / ${k.maxHp}`;
    this.stFill.style.width = `${Math.max(0, k.stamina / k.maxStamina) * 100}%`;
    this.offhand.textContent = k.offhand === 'shield' ? '左手：盾' : '左手：松明';
    this.offhand.classList.toggle('torch', k.offhand === 'torch');

    for (const e of g.newLog) this.pushLog(e);
    g.newLog.length = 0;
    // 古い記録は薄れる。
    for (const c of Array.from(this.logBox.children) as HTMLElement[]) {
      const age = (performance.now() - Number(c.dataset.t)) / 1000;
      c.style.opacity = String(Math.max(0, Math.min(1, 1 - (age - 16) / 4)));
      if (age > 20) c.remove();
    }

    if (g.banner) {
      this.bannerEl.innerHTML = '';
      this.bannerEl.append(el('div', 'b-title', g.banner.text), el('div', 'b-sub', g.banner.sub));
      const t = g.banner.t;
      this.bannerEl.style.opacity = String(Math.min(1, t * 1.5, (5 - t) * 0.8));
    } else this.bannerEl.style.opacity = '0';

    if (this.toastT > 0) {
      this.toastT -= dt;
      this.toastEl.style.opacity = String(Math.min(1, this.toastT));
    }
    this.restEl.style.opacity = g.resting ? '1' : '0';
    this.drawMinimap(g);
  }

  private renderTop(g: Game): void {
    const c = g.clock;
    const living = g.living.length;
    const t = tier(g);
    const s = g.stock;
    this.top.innerHTML = '';
    const left = el('div', 'top-left');
    left.append(
      el('span', 'day', `${yearOf(c.day)}年目 ${seasonName(c.day)} ${dayOf(c.day)}日目`),
      el('span', 'time', `${clockText(c)}　${phaseName(c)}`),
      el('span', 'weather', WEATHER_NAMES[g.weather]),
    );
    const mid = el('div', 'top-mid');
    mid.append(el('span', 'tier', t.name), el('span', 'pop', `生存者 ${living}人`));
    const right = el('div', 'top-right');
    const res = (name: string, v: number, cls: string) => {
      const e = el('span', `res ${cls}`, `${name} ${Math.floor(v)}`);
      return e;
    };
    right.append(res('食料', s.food, 'food'), res('木材', s.wood, 'wood'), res('石', s.stone, 'stone'), res('鉄', s.iron, 'iron'));
    this.top.append(left, mid, right);
  }

  private pushLog(e: LogEntry): void {
    const line = el('div', `log-line ${e.kind}`);
    line.dataset.t = String(performance.now());
    line.append(el('span', 'log-time', `${e.day}日 ${e.time}`), el('span', 'log-text', e.text));
    this.logBox.appendChild(line);
    while (this.logBox.children.length > 7) this.logBox.firstElementChild!.remove();
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastT = 3.5;
    this.toastEl.style.opacity = '1';
  }

  // ---- ミニマップ（騎士が踏み入れた所だけ） ----

  private buildMiniBase(g: Game): void {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 120;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(240, 120);
    const sx = WORLD_W / 240, sy = WORLD_H / 120;
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 240; x++) {
        const gx = Math.floor((x * sx) / 8), gy = Math.floor((y * sy) / 8);
        const gr = g.world.ground[gx + gy * GRID_W];
        let col = [70, 74, 56];
        if (gr === G_WATER) col = [36, 48, 56];
        else if (gr === G_FORD || gr === G_BRIDGE) col = [80, 76, 64];
        else if (gr === G_ROAD) col = [104, 96, 78];
        else if (gr === G_FOREST) col = [48, 56, 42];
        else if (gr === G_GRAVE) col = [84, 78, 70];
        else if (gr === G_ASH) col = [58, 54, 52];
        const i = (x + y * 240) * 4;
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    this.miniBase = c;
  }

  private drawMinimap(g: Game): void {
    if (!this.miniBase) this.buildMiniBase(g);
    const ctx = this.mini.getContext('2d')!;
    ctx.fillStyle = '#16151a';
    ctx.fillRect(0, 0, 240, 120);
    // 踏破した所だけ描く。
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 96; x++) if (g.explored[x + y * 96]) ctx.rect(x * 2.5, y * 2.5, 2.6, 2.6);
    ctx.clip();
    ctx.drawImage(this.miniBase!, 0, 0);
    ctx.restore();
    const sx = 240 / WORLD_W, sy = 120 / WORLD_H;
    const seen = (x: number, y: number) => g.explored[Math.floor(x / 32) + Math.floor(y / 32) * 96];
    // 地点。
    for (const s of g.world.sites) {
      if (!seen(s.x, s.y)) continue;
      ctx.fillStyle = s.purified ? '#9c8040' : s.kind === 'graveyard' ? '#8a8f80' : '#6a5a50';
      ctx.fillRect(s.x * sx - 2, s.y * sy - 2, 4, 4);
    }
    // 村。
    ctx.strokeStyle = '#9c8040';
    ctx.beginPath();
    ctx.arc(g.world.vx * sx, g.world.vy * sy, 168 * sx, 0, Math.PI * 2);
    ctx.stroke();
    for (const b of g.buildings) {
      if (b.progress < 1 || isWall(b.type)) continue;
      ctx.fillStyle = b.broken ? '#5a3020' : '#b0a080';
      ctx.fillRect(b.x * sx - 1, b.y * sy - 1, 2, 2);
    }
    // アンデッド（見えている範囲だけ）。
    ctx.fillStyle = '#a04030';
    for (const u of g.undead) {
      if (u.deadT > 0 || !seen(u.x, u.y)) continue;
      if (Math.hypot(u.x - g.knight.x, u.y - g.knight.y) > 500 && Math.hypot(u.x - g.world.vx, u.y - g.world.vy) > 260) continue;
      ctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2, 2);
    }
    // 流れ者。
    if (g.wanderer) {
      ctx.fillStyle = '#d8c8a0';
      ctx.fillRect(g.wanderer.x * sx - 1.5, g.wanderer.y * sy - 1.5, 3, 3);
    }
    // 選んだ住民。
    const tr = g.resident(this.tracked);
    if (tr && tr.alive) {
      const b = tr.inside != null ? g.building(tr.inside) : null;
      const x = b ? b.x : tr.x, y = b ? b.y : tr.y;
      ctx.strokeStyle = '#e0c070';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x * sx, y * sy, 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    // 騎士。
    const k = g.knight;
    ctx.fillStyle = '#f0e0b0';
    ctx.beginPath();
    ctx.arc(k.x * sx, k.y * sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- 対話 ----

  closeModal(): void {
    if (this.mode === 'intro' || this.mode === 'fallen') return;
    this.modal.innerHTML = '';
    this.modal.classList.remove('open');
    this.mode = 'none';
    this.onClose?.();
  }

  private openPanel(cls: string): HTMLElement {
    this.modal.innerHTML = '';
    this.modal.classList.add('open');
    const panel = el('div', `panel frame ${cls}`);
    this.modal.appendChild(panel);
    return panel;
  }

  dialog(title: string, body: (string | HTMLElement)[], options: DialogOption[]): void {
    this.mode = 'dialog';
    const p = this.openPanel('dialog');
    p.appendChild(el('h2', '', title));
    const b = el('div', 'body');
    for (const t of body) b.appendChild(typeof t === 'string' ? el('p', '', t) : t);
    p.appendChild(b);
    const opts = el('div', 'options');
    options.forEach((o, i) => {
      const btn = el('button', 'opt', `${i + 1}. ${o.label}`);
      if (o.note) btn.appendChild(el('span', 'opt-note', o.note));
      btn.disabled = !!o.disabled;
      btn.onclick = () => o.action();
      opts.appendChild(btn);
    });
    p.appendChild(opts);
  }

  /** 数字キーで選ぶ。 */
  pickOption(n: number): boolean {
    if (this.mode !== 'dialog') return false;
    const btns = this.modal.querySelectorAll<HTMLButtonElement>('.opt');
    const b = btns[n - 1];
    if (b && !b.disabled) {
      b.click();
      return true;
    }
    return false;
  }

  // ---- 住民手帳 ----

  notebook(g: Game, select?: number): void {
    this.mode = 'notebook';
    if (select != null) this.notebookSel = select;
    const p = this.openPanel('notebook');
    p.appendChild(el('h2', '', '住民手帳'));
    const wrap = el('div', 'nb');
    const list = el('div', 'nb-list');
    const detail = el('div', 'nb-detail');
    const living = g.residents.filter((r) => r.alive).sort((a, b) => b.age - a.age);
    const dead = g.residents.filter((r) => !r.alive).sort((a, b) => (b.deathDay ?? 0) - (a.deathDay ?? 0));
    if (this.notebookSel == null || !g.resident(this.notebookSel)) this.notebookSel = living[0]?.id ?? dead[0]?.id ?? null;
    const row = (r: Resident) => {
      const e = el('div', `nb-row ${r.alive ? '' : 'dead'} ${r.id === this.notebookSel ? 'sel' : ''}`);
      e.append(el('span', 'nb-name', r.name), el('span', 'nb-job', r.alive ? personLabel(r.age, r.job, r.sex) : '故人'), el('span', 'nb-age', `${Math.floor(r.age)}歳`));
      if (this.tracked === r.id) e.appendChild(el('span', 'nb-track', '◆'));
      e.onclick = () => this.notebook(g, r.id);
      return e;
    };
    list.appendChild(el('div', 'nb-head', `生きている者　${living.length}人`));
    living.forEach((r) => list.appendChild(row(r)));
    if (dead.length) {
      list.appendChild(el('div', 'nb-head', `亡き者　${dead.length}人`));
      dead.forEach((r) => list.appendChild(row(r)));
    }
    const r = g.resident(this.notebookSel);
    if (r) this.renderPerson(g, r, detail);
    wrap.append(list, detail);
    p.appendChild(wrap);
    p.appendChild(el('div', 'hint', 'Tab / Esc で閉じる'));
  }

  private renderPerson(g: Game, r: Resident, d: HTMLElement): void {
    d.appendChild(el('h3', '', r.name));
    const sub = r.alive
      ? `${personLabel(r.age, r.job, r.sex)}・${Math.floor(r.age)}歳・${r.sex === 'm' ? '男' : '女'}`
      : `${r.deathDay}日目に死去（${r.deathCause}）・享年${Math.floor(r.age)}`;
    d.appendChild(el('div', 'nb-sub', sub));
    if (r.alive) {
      const stats = el('div', 'nb-stats');
      const st = (name: string, v: number) => {
        const s = el('div', 'nb-stat');
        const bar = el('div', 'nb-bar');
        const f = el('div', 'nb-fill');
        f.style.width = `${Math.max(0, Math.min(100, v))}%`;
        bar.appendChild(f);
        s.append(el('span', '', name), bar);
        return s;
      };
      stats.append(st('健康', r.hp), st('満腹', r.satiety), st('体力', r.energy));
      d.appendChild(stats);
      const home = g.building(r.homeId);
      const where = r.inside != null ? `${BUILD_DEFS[g.building(r.inside)?.type ?? 'house'].name}の中` : '外';
      d.appendChild(el('div', 'nb-line', `住まい：${home ? BUILD_DEFS[home.type].name : '聖堂に身を寄せている'}　いま：${where}`));
      const btn = el('button', 'opt small', this.tracked === r.id ? '位置を示すのをやめる' : '位置を示す');
      btn.onclick = () => {
        this.tracked = this.tracked === r.id ? null : r.id;
        this.notebook(g, r.id);
      };
      d.appendChild(btn);
    }
    // 家系。
    const fam = el('div', 'nb-family');
    fam.appendChild(el('h4', '', '家系'));
    const link = (id: number | null, rel: string) => {
      const o = g.resident(id);
      if (!o) return;
      const a = el('a', `fam ${o.alive ? '' : 'dead'}`, `${rel}：${o.name}${o.alive ? '' : '（故）'}`);
      a.onclick = () => this.notebook(g, o.id);
      fam.appendChild(a);
    };
    link(r.parents[0], '父');
    link(r.parents[1], '母');
    link(r.spouseId, r.sex === 'm' ? '妻' : '夫');
    for (const c of r.children) {
      const ch = g.resident(c);
      link(c, ch?.sex === 'm' ? '息子' : '娘');
    }
    if (fam.children.length === 1) fam.appendChild(el('div', 'nb-none', '身寄りはない。'));
    d.appendChild(fam);
    // 人物の記録。
    const rec = el('div', 'nb-record');
    rec.appendChild(el('h4', '', '人物の記録'));
    for (const n of r.record.slice().reverse()) rec.appendChild(el('div', 'rec', `${n.day}日目　${n.text}`));
    d.appendChild(rec);
  }

  // ---- メニュー ----

  menu(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('menu');
    p.appendChild(el('h2', '', '一時停止'));
    const opts = el('div', 'options');
    const add = (label: string, fn: () => void) => {
      const b = el('button', 'opt', label);
      b.onclick = fn;
      opts.appendChild(b);
    };
    add('再開する', () => this.closeModal());
    add('村の年代記', () => this.chronicle(g));
    add('遊び方', () => this.howto(false));
    add('設定', () => this.settings(g));
    p.appendChild(opts);
    const t = tier(g);
    p.appendChild(el('div', 'hint', `${t.name}　${g.raidsSurvived}夜を越えた　討ったアンデッド ${g.stats.killed}体`));
  }

  chronicle(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('chronicle');
    p.appendChild(el('h2', '', '村の年代記'));
    const box = el('div', 'chron');
    const items = g.chronicle.slice().reverse();
    if (!items.length) box.appendChild(el('p', '', 'まだ何も記されていない。'));
    for (const e of items) {
      const line = el('div', `chron-line ${e.kind}`);
      line.append(el('span', 'log-time', `${e.day}日目`), el('span', '', e.text));
      box.appendChild(line);
    }
    p.appendChild(box);
    const back = el('button', 'opt', '戻る');
    back.onclick = () => this.menu(g);
    p.appendChild(back);
  }

  settings(g: Game): void {
    this.mode = 'menu';
    const p = this.openPanel('settings');
    p.appendChild(el('h2', '', '設定'));
    const row = el('div', 'set-row');
    row.appendChild(el('span', '', '音量'));
    const vol = el('input');
    vol.type = 'range';
    vol.min = '0';
    vol.max = '1';
    vol.step = '0.05';
    vol.value = String(this.volume);
    vol.oninput = () => {
      this.volume = Number(vol.value);
      this.onVolume?.(this.volume);
    };
    row.appendChild(vol);
    p.appendChild(row);
    const nw = el('button', 'opt danger', '新しい世界を始める');
    nw.onclick = () => {
      this.dialog('新しい世界を始める', ['いまの世界は失われる。村も、住民も、年代記も。', '本当に始めるか。'], [
        { label: '始める', action: () => { this.mode = 'none'; this.onNewWorld?.(); } },
        { label: 'やめる', action: () => this.settings(g) },
      ]);
    };
    p.appendChild(nw);
    const back = el('button', 'opt', '戻る');
    back.onclick = () => this.menu(g);
    p.appendChild(back);
  }

  howto(first: boolean, onStart?: () => void): void {
    this.mode = first ? 'intro' : 'menu';
    const p = this.openPanel('howto');
    p.appendChild(el('h1', 'title', '灰の箱庭'));
    p.appendChild(el('div', 'subtitle', '― 聖堂に縛られた騎士の夜伽 ―'));
    const story = el('div', 'story');
    for (const t of [
      '死者が起き上がり、国は滅んだ。街道の村々は焼け落ち、墓所は口を開けたまま夜を待っている。',
      'ただ一つ、焼け残った聖堂のまわりに、四人の生き残りが身を寄せている。',
      'あなたは聖堂に縛られた不死の騎士。年を取らず、倒れても鐘の音とともに聖堂で目覚める。だが聖堂が崩れれば、もう目覚めることはない。',
      '昼のうちに村の外を歩き、夜ごと押し寄せる死者から村を守れ。終わりはない。村を生き延びさせ続けることだけが、騎士の務めである。',
    ]) story.appendChild(el('p', '', t));
    p.appendChild(story);
    const keys = el('div', 'keys');
    const rows: [string, string][] = [
      ['WASD', '歩く'], ['左クリック', '斬る'], ['右クリック', '盾で守る'], ['Space', '転がって避ける'],
      ['F', '調べる・話す'], ['R', '盾と松明を持ち替える'], ['Q / E', 'カメラを回す'], ['ホイール', '寄る・引く'],
      ['Tab', '住民手帳'], ['Esc', 'メニュー・一時停止'],
    ];
    for (const [k, v] of rows) {
      const r = el('div', 'key-row');
      r.append(el('span', 'key', k), el('span', '', v));
      keys.appendChild(r);
    }
    p.appendChild(keys);
    const tips = el('div', 'tips');
    for (const t of [
      '攻撃・防御・回避はスタミナを使う。振り回せば息が切れる。',
      '体力は自然には戻らない。食料を口にするか、昼のうちに聖堂の司祭に診てもらえ。',
      '松明は闇を払い、死霊を弱らせる。だが盾は持てない。',
      '骸骨兵は盾で身を守る。構えを崩すか、背後を取れ。',
      '住民は自分で働く。騎士が決められるのは、掲示板で「次に建てる物」と、見張りの持ち場だけ。',
      '昼なら家か聖堂で夕方まで休める。夜は休めない。',
    ]) tips.appendChild(el('p', '', '・' + t));
    p.appendChild(tips);
    const btn = el('button', 'opt start', first ? '鐘を鳴らす（始める）' : '戻る');
    btn.onclick = () => {
      if (first) {
        this.mode = 'none';
        this.modal.innerHTML = '';
        this.modal.classList.remove('open');
        onStart?.();
      } else this.closeModal();
    };
    p.appendChild(btn);
  }

  fallen(g: Game): void {
    if (this.mode === 'fallen') return;
    this.mode = 'fallen';
    const p = this.openPanel('fallen');
    p.appendChild(el('h1', 'title', '陥落'));
    const last = g.chronicle[g.chronicle.length - 1];
    p.appendChild(el('p', 'center', last?.text ?? '村は滅んだ。'));
    p.appendChild(el('p', 'center', `${g.clock.day}日目。${g.raidsSurvived}夜を越え、${g.stats.killed}体の死者を討った。生まれた子は${g.stats.births}人、失った命は${g.stats.deaths}人。`));
    const btn = el('button', 'opt start', '新しい世界を始める');
    btn.onclick = () => { this.mode = 'none'; this.onNewWorld?.(); };
    p.appendChild(btn);
  }
}
