// 音楽（設計書 §35）。ほとんど鳴らない音楽：時刻だけで性格を変え、一節鳴らしたら長く黙る。
// 旋律の楽器（ハープ・テナーリコーダー・チェロ）だけ CC0 の短い録音を使い（src/assets/music/LICENSE.md）、
// 夕暮れの低いドローンは発振器で作る。夜の重いうねりは世界の層なので audio.ts の環境音の側にある。
// 節回しのくじは音の側なので Math.random でよい（CLAUDE.md）。

const SAMPLE_URLS = import.meta.glob('../assets/music/*.mp3', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

type Ins = 'harp' | 'recorder' | 'cello';
type Note = [number | null, number]; // [MIDI の音（null は休み）, 拍]

export type MusicAction = 'dawnHarp' | 'dayPhrase' | 'duskPhrase' | 'nightFrag' | 'nightLow';
export interface MusicEvent {
  t: number; // その日の時刻（秒。夜明けが 0）
  a: MusicAction;
  done?: boolean;
}

/** 夕暮れの鐘（鐘つきが日没の 75 秒前に鳴らす。jobs.ts）。音楽の夕暮れはここから。 */
export const DUSK_LEAD = 75;
/** 鳴っている時刻より、これ以上遅れて気づいた出来事は鳴らさない（休んで時が飛んだ時など）。 */
const LATE = 5;

/**
 * 一日の音楽の予定（設計書 §35「場面ごとの鳴り方」）。季節は 0 春・1 夏・2 秋・3 冬。
 * 夜明けに鐘のあとハープの一節。昼は一節のあと 40〜80 秒黙り、2〜3 節（夏 3〜4・冬 1〜2）。日没の前 100 秒は鳴らさない。
 * 夕暮れは鐘のあとに 2 節。夜は旋律を止め、ハープの欠片（6 割・冬 4 割）と低い弦の一音（1〜2 回・冬 2 回）。
 */
export function planDay(season: number, dl: number, nl: number, rnd: () => number = Math.random): MusicEvent[] {
  const winter = season === 3;
  const r = (a: number, b: number) => a + rnd() * (b - a);
  const ev: MusicEvent[] = [{ t: 9, a: 'dawnHarp' }];
  const nDay = season === 1 ? 3 + (rnd() < 0.5 ? 1 : 0) : winter ? 1 + (rnd() < 0.5 ? 1 : 0) : 2 + (rnd() < 0.5 ? 1 : 0);
  let x = 40;
  for (let i = 0; i < nDay; i++) {
    const t = x + r(0, 15);
    if (t > dl - 100) break;
    ev.push({ t, a: 'dayPhrase' });
    x = t + 22 + r(40, 80); // 一節（20 秒ほど）のあと 40〜80 秒黙る
  }
  ev.push({ t: dl - DUSK_LEAD + 9, a: 'duskPhrase' }, { t: dl - 32, a: 'duskPhrase' });
  if (rnd() < (winter ? 0.4 : 0.6)) ev.push({ t: r(dl + 40, dl + nl - 40), a: 'nightFrag' });
  const nLow = winter ? 2 : 1 + (rnd() < 0.5 ? 1 : 0);
  const span = (nl - 60) / nLow;
  for (let i = 0; i < nLow; i++) ev.push({ t: r(dl + 30 + i * span, dl + 30 + (i + 1) * span - 15), a: 'nightLow' });
  return ev.sort((a, b) => a.t - b.t);
}

// ---- 旋律の材料（D ドリアン）
const NI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n: string): number {
  const m = /^([A-G])(s?)(\d)$/.exec(n)!;
  return 12 * (Number(m[3]) + 1) + NI[m[1]] + (m[2] ? 1 : 0);
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const N = (s: string): Note[] => s.split(' ').map((x) => {
  const [n, b] = x.split(':');
  return [n === '-' ? null : midi(n), Number(b)];
});
// 一節＝問いの行（A で終わる）＋答えの行（D で終わる）。続けて同じ行は使わない。
const ASK = [
  N('A4:1.5 D5:1 C5:.5 A4:1 G4:1 A4:3'),
  N('D5:1.5 E5:.5 D5:1 C5:1 A4:1.5 G4:.5 A4:3'),
  N('A4:1 C5:1 D5:2 C5:.5 A4:.5 G4:1 A4:3'),
  N('E5:1.5 D5:.5 C5:1 A4:1 C5:1 D5:.5 C5:.5 A4:3'),
];
const ANS = [
  N('F4:1 G4:.5 A4:.5 C5:1.5 B4:.5 A4:1 G4:1 E4:1 D4:3'),
  N('C5:1 A4:1 G4:1 F4:.5 E4:.5 D4:1 E4:1 D4:3'),
  N('D4:1 E4:.5 F4:.5 G4:1 A4:2 G4:.5 F4:.5 E4:1 D4:3'),
  N('G4:1.5 A4:.5 C5:1 B4:.5 A4:.5 G4:1 E4:1 F4:1 D4:3'),
];
const BEAT = 0.82;
const CHORDS = [['D3', 'A3', 'D4', 'F4'], ['C3', 'G3', 'C4', 'E4'], ['D3', 'A3', 'D4', 'F4'], ['A2', 'E3', 'A3', 'C4']].map((c) => c.map(midi));
// 夜の低い一音は、重いうねり（150Hz より下）の上に出るよう F3〜E4 に置く。
const LOW = ['D4', 'A3', 'F3', 'E4', 'C4', 'G3'].map(midi);
const AUTUMN_ROOTS = ['D3', 'C3', 'D3', 'A2'].map(midi);
// 主人公の主題（はじめは全員が同じ。§35）と、継ぐ人の主題（前半を受け継ぐ）。
const MOTIF = N('A4:1 D5:1.5 C5:.5 A4:1 G4:1 D4:3');
const HEIR = N('A4:1 D5:1.5 E5:.5 D5:1 A4:1 C5:1 A4:3');

const pickOther = (n: number, last: number) => {
  let i: number;
  do i = Math.floor(Math.random() * n); while (n > 1 && i === last);
  return i;
};

export interface MusicState {
  /** 遊び始めたか（題字の間は何も鳴らさない）。 */
  started: boolean;
  /** 時刻の音楽を鳴らしてよいか（時が流れる間・一生の終わり・眠っている間は黙る）。 */
  time: boolean;
  /** 人生と人生の間の早送り（持続音の上を主題の欠片が通り過ぎる）。 */
  between: boolean;
  paused: boolean;
  day: number;
  /** その日の時刻（秒。夜明けが 0）。 */
  t: number;
  dayLen: number;
  nightLen: number;
  season: number;
}

export class Music {
  private readonly bus: GainNode; // 鳴らすかどうかのフェード
  private readonly vol: GainNode; // 音楽の音量（設定）
  private readonly wet: GainNode; // 残響へ送る口。音量の後ろに置き、消した音が残響だけ鳴り続けないようにする
  private readonly duskDrone: GainNode;
  /** 今鳴っている節の層。主人公の死では、鳴っている節をここで断ち切る。 */
  private layer: GainNode;
  /** 人生の出来事の、鳴らすのを待っている知らせ（前の一節が終わるまで待つ。死だけは待たない）。 */
  private pending: Array<'lament' | 'heir'> = [];
  /** 弔いの持続音を止める時刻。 */
  private lamentUntil = 0;
  private nextFrag = 0;
  /** タイトルの一曲：次に鳴らし始める時刻と、鳴り終わる時刻。 */
  private titleNext = 0;
  private titleUntil = 0;
  private wasStarted = false;
  private lastDrone = -1;
  private readonly buf: Record<Ins, Map<number, AudioBuffer>> = { harp: new Map(), recorder: new Map(), cello: new Map() };
  private loaded = false;
  private planDayNo = -1;
  private events: MusicEvent[] = [];
  private busyUntil = 0;
  private lastAsk = -1;
  private lastAns = -1;
  private wasOn = false;
  private readonly wetVol: GainNode;
  private lastOn: boolean | null = null;

  constructor(private readonly ctx: AudioContext, out: AudioNode, reverb: AudioNode, volume: number) {
    this.vol = ctx.createGain();
    this.vol.gain.value = volume;
    this.vol.connect(out);
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(this.vol);
    const wetVol = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0;
    this.wet.connect(wetVol);
    wetVol.connect(reverb);
    wetVol.gain.value = volume;
    this.wetVol = wetVol;
    this.layer = this.newLayer();

    // 夕暮れの低いドローン（D2・A2。少しずらした鋸歯をこもらせ、ゆっくり揺らす）。
    this.duskDrone = ctx.createGain();
    this.duskDrone.gain.value = 0;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    f.Q.value = 0.8;
    f.connect(this.duskDrone);
    this.duskDrone.connect(this.bus);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const la = ctx.createGain();
    la.gain.value = 180;
    lfo.connect(la);
    la.connect(f.frequency);
    lfo.start();
    for (const n of [midi('D2'), midi('A2')]) for (const dt of [-5, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(n);
      o.detune.value = dt;
      const og = ctx.createGain();
      og.gain.value = 0.05;
      o.connect(og);
      og.connect(f);
      o.start();
    }
    void this.load();
  }

  private newLayer(): GainNode {
    const l = this.ctx.createGain();
    l.connect(this.bus);
    // 残響は節の層の後ろから送る（断ち切った節が残響だけ鳴り続けないように）。
    const w = this.ctx.createGain();
    w.gain.value = 0.42;
    l.connect(w);
    w.connect(this.wet);
    return l;
  }

  /** 鳴っている節を短く消して、新しい層に替える。 */
  private cutLayer(tau = 0.12): void {
    const old = this.layer, t = this.ctx.currentTime;
    old.gain.setTargetAtTime(0, t, tau);
    setTimeout(() => old.disconnect(), 3000 + tau * 6000);
    this.layer = this.newLayer();
  }

  /** 人生の出来事を知らせる（game.music から）。 */
  cue(kind: 'lament' | 'death' | 'heir'): void {
    if (!this.loaded) return;
    if (kind === 'death') {
      // 主人公の死：鳴っている節も待っている知らせも断ち、主題を最後の一音の手前で止める。少し黙る。
      this.pending = [];
      this.cutLayer();
      const t = this.ctx.currentTime + 0.3;
      const e = this.phrase('harp', t, MOTIF, 0.85, 0, true);
      this.phrase('recorder', t, MOTIF, 0.45, 0, true);
      this.busyUntil = e + 8;
      this.lamentUntil = 0;
      return;
    }
    this.pending.push(kind);
  }

  setVolume(v: number): void {
    const t = this.ctx.currentTime;
    this.vol.gain.setTargetAtTime(v, t, 0.05);
    this.wetVol.gain.setTargetAtTime(v, t, 0.05);
  }

  private async load(): Promise<void> {
    const jobs = Object.entries(SAMPLE_URLS).map(async ([path, url]) => {
      const m = /\/(harp|recorder|cello)_([A-G]s?\d)\.mp3$/.exec(path);
      if (!m) return;
      const ab = await (await fetch(url)).arrayBuffer();
      const b = await this.ctx.decodeAudioData(ab);
      this.buf[m[1] as Ins].set(midi(m[2]), b);
    });
    try {
      await Promise.all(jobs);
      this.loaded = true;
    } catch {
      // 読み込めなければ旋律は鳴らさない（環境音と効果音はそのまま）。
    }
  }

  update(s: MusicState): void {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // 題字の間はタイトルの一曲だけを鳴らす。遊び始めたら、その一曲を 2 秒ほどで消して時刻の音楽へ移る。
    const on = !s.paused;
    if (s.started && !this.wasStarted && now < this.titleUntil) {
      this.cutLayer(0.7);
      this.titleUntil = 0;
      this.busyUntil = now + 4;
    }
    // 題字に戻った（新しい世界）：鳴っている節も待っている知らせも断ち、消え切ってからタイトルの一曲を始める。
    if (!s.started && this.wasStarted) {
      this.cutLayer(0.7);
      this.pending = [];
      this.busyUntil = 0;
      this.lamentUntil = 0;
      this.titleNext = now + 3;
    }
    this.wasStarted = s.started;
    if (on !== this.lastOn) {
      this.lastOn = on;
      this.bus.gain.setTargetAtTime(on ? 1 : 0, now, on ? 1.5 : 0.4);
      this.wet.gain.setTargetAtTime(on ? 1 : 0, now, on ? 1.5 : 0.4);
    }
    // 低い持続音：夕暮れ・弔いの間・人生と人生の間の早送り。出入りは 30 秒ほどかけてゆっくり（弔いは少し早く）。
    const dusk = s.time && s.t >= s.dayLen - DUSK_LEAD && s.t < s.dayLen;
    const lament = now < this.lamentUntil;
    const title = !s.started && now < this.titleUntil;
    const drone = lament ? 0.45 : s.between || title ? 0.3 : s.started && dusk ? 0.3 : 0;
    if (drone !== this.lastDrone) {
      this.lastDrone = drone;
      this.duskDrone.gain.setTargetAtTime(drone, now, lament ? 3 : 10);
    }

    if (s.day !== this.planDayNo) {
      this.planDayNo = s.day;
      this.events = planDay(s.season, s.dayLen, s.nightLen);
      for (const e of this.events) e.done = e.t < s.t - 1;
    }
    if (!on || !this.loaded) {
      // 黙っている間に来た時刻の出来事は捨てる（戻った時にまとめて鳴らさない）。人生の出来事は、
      // 画面を隠していた間も待たせておく（題字に戻った時だけ捨てる）。
      for (const e of this.events) if (e.t <= s.t) e.done = true;
      if (!s.started) this.pending = [];
      this.wasOn = false;
      return;
    }
    // 題字の間：タイトルの一曲を一度だけ鳴らす（曲を繰り返し流さない。§35）。あとは黙る。
    if (!s.started) {
      if (now >= this.titleNext) {
        this.titleUntil = this.title(now + 1.5);
        this.titleNext = Infinity;
      }
      for (const e of this.events) if (e.t <= s.t) e.done = true;
      this.wasOn = false;
      return;
    }
    this.titleNext = 0;
    // 人生の出来事は、前の一節が鳴り終わってから（曲の途中で切り替えない）。
    if (this.pending.length && now >= this.busyUntil) {
      const k = this.pending.shift()!;
      this.busyUntil = k === 'lament' ? this.lament(now + 0.2) : this.heir(now + 0.5);
    }
    // 人生と人生の間：主題の欠片が、ときどき通り過ぎる。
    if (s.between) {
      if (now >= this.nextFrag && now >= this.busyUntil) {
        const n = 3 + Math.floor(Math.random() * 2);
        const frag = MOTIF.slice(0, n).map(([m, b]): Note => [m, b * 1.5]);
        this.busyUntil = this.phrase('harp', now + 0.1, frag, 0.5, Math.random() * 1.2 - 0.6);
        this.nextFrag = this.busyUntil + 6 + Math.random() * 8;
      }
    } else this.nextFrag = now + 4;
    if (!s.time) {
      for (const e of this.events) if (e.t <= s.t) e.done = true;
      this.wasOn = false;
      return;
    }
    if (!this.wasOn) {
      this.wasOn = true;
      for (const e of this.events) if (e.t <= s.t) e.done = true;
      return;
    }
    for (const e of this.events) {
      if (e.done || s.t < e.t) continue;
      e.done = true;
      // 遅れて気づいた出来事と、前の一節がまだ鳴っている間の出来事は鳴らさない（曲の途中で切り替えない）。
      if (s.t - e.t > LATE || now < this.busyUntil) continue;
      this.busyUntil = this.act(e.a, s.season, now + 0.1);
    }
  }

  /**
   * 主人公とつながりのある人の弔い：低い弔いの鐘を二つ、そのあと哀歌（主題をチェロで低くゆっくり）。
   * 持続音を下に敷き、鳴り終わったあとも少し黙らせる。
   */
  private lament(t: number): number {
    this.bell(t, hz(midi('D3')), 0.9);
    this.bell(t + 4.3, hz(midi('D3')), 0.8);
    let x = t + 8;
    x = this.phrase('cello', x, MOTIF.map(([m, b]): Note => [m === null ? null : m - 12, b * 1.6]), 0.85);
    x = this.phrase('cello', x + BEAT * 2, ANS[0].map(([m, b]): Note => [m === null ? null : m - 12, b * 1.3]), 0.8);
    this.lamentUntil = x + 4;
    return x + 20;
  }

  /** 継ぐ人として始まる時：新しい主題の一節（ハープ、続いてリコーダーが五度下で応える。録音した音域 C4 より下に出ない）。 */
  private heir(t: number): number {
    this.phrase('harp', t, HEIR, 0.6);
    return this.phrase('recorder', t + BEAT * 8.5, HEIR.map(([m, b]): Note => [m === null ? null : m - 7, b]), 0.5) + 10;
  }

  /**
   * タイトルの一曲（§35 の例外：一曲として仕上げる。編成は小さいまま）。一生をなぞる：
   * 鐘 → ハープの主題 → リコーダーの節とハープの伴奏 → チェロの哀歌 → 主題が最後の一音の手前で止まる。1 分ほど。
   */
  private title(t: number): number {
    const slow = (ph: Note[], k: number, oct = 0): Note[] => ph.map(([m, b]): Note => [m === null ? null : m + oct, b * k]);
    this.bell(t, hz(midi('D3')), 0.7);
    this.bell(t + 4.3, hz(midi('A2')), 0.6);
    let x = this.phrase('harp', t + 9, slow(MOTIF, 1.3), 0.6, -0.2);
    x = this.withArp(x + BEAT * 2, 0.35, (st) => this.phrase('recorder', this.phrase('recorder', st, ASK[0], 0.65) + BEAT, ANS[1], 0.65), 6);
    x = this.phrase('cello', x + BEAT * 3, slow(MOTIF, 1.6, -12), 0.8);
    return this.phrase('harp', x + BEAT * 4, slow(MOTIF, 1.3), 0.55, 0.2, true) + 6;
  }

  /** 弔いの鐘（部分音を重ねた低い鐘）。 */
  private bell(t: number, f: number, v: number): void {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    lp.connect(this.layer);
    for (const [r, a] of [[0.5, 0.5], [1, 1], [1.19, 0.55], [1.5, 0.4], [2, 0.5], [2.51, 0.25], [3.01, 0.15]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f * r;
      const g = ctx.createGain();
      const decay = 9 / (r > 1 ? r * 0.8 : 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * a * 0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g);
      g.connect(lp);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  /** 出来事を鳴らし、鳴り終わる時刻を返す。 */
  private act(a: MusicAction, season: number, t: number): number {
    const winter = season === 3;
    switch (a) {
      case 'dawnHarp':
        return this.tune('harp', t, 0.6, -0.2);
      case 'dayPhrase':
        if (winter || Math.random() < 0.5) return this.tune('harp', t, 0.55);
        return this.withArp(t, 0.28, (x) => this.tune('recorder', x, 0.65), 3);
      case 'duskPhrase': {
        const e = this.withArp(t, 0.42, (x) => (winter ? this.tune('harp', x, 0.7) : this.tune('recorder', x, 0.75)), 6);
        if (season === 2) {
          let x = t;
          for (const r of AUTUMN_ROOTS) { this.note('cello', x, r, BEAT * 5.5, 0.45, 0.25); x += BEAT * 6; }
        }
        return e;
      }
      case 'nightFrag': {
        const q = ASK[Math.floor(Math.random() * ASK.length)].slice(0, 4).map(([m, b]): Note => [m, b * 1.4]);
        return this.phrase('harp', t, q, 0.4, 0.3);
      }
      case 'nightLow':
        this.note('cello', t, LOW[Math.floor(Math.random() * LOW.length)], BEAT * 4, 0.7, 0);
        return t + BEAT * 4;
    }
  }

  /** 旋律の前にハープの分散和音を lead 拍置き、旋律の終わりまで伴奏する。 */
  private withArp(t: number, vel: number, melody: (start: number) => number, lead: number): number {
    const e = melody(t + BEAT * lead);
    this.arp(t, Math.ceil((e - t) / (BEAT * 6)), vel);
    return e;
  }

  private tune(ins: Ins, t: number, vel: number, pan = 0): number {
    this.lastAsk = pickOther(ASK.length, this.lastAsk);
    this.lastAns = pickOther(ANS.length, this.lastAns);
    const e = this.phrase(ins, t, ASK[this.lastAsk], vel, pan);
    return this.phrase(ins, e + BEAT, ANS[this.lastAns], vel, pan);
  }

  /** 節を鳴らし、終わる時刻を返す。cut は最後の一音の手前で止める（主人公の死）。 */
  private phrase(ins: Ins, t: number, ph: Note[], vel: number, pan = 0, cut = false): number {
    let x = t;
    for (let i = 0; i < ph.length; i++) {
      if (cut && i === ph.length - 1) return x;
      const [m, b] = ph[i];
      const d = b * BEAT * (1 + (Math.random() - 0.5) * 0.08);
      if (m !== null) this.note(ins, x, m, d * 0.97, vel * (i === 0 ? 1 : 0.85 + Math.random() * 0.15), pan);
      x += d;
    }
    return x;
  }

  private arp(t: number, bars: number, vel: number): void {
    let x = t;
    for (let b = 0; b < bars; b++) {
      const c = CHORDS[b % 4];
      for (const i of [0, 1, 2, 3, 2, 1]) {
        this.note('harp', x, c[i], BEAT * 1.2, vel * (i === 0 ? 1 : 0.7), -0.25);
        x += BEAT;
      }
    }
  }

  /** 録音の一番近い音を、再生の速さで高さを合わせて鳴らす。 */
  private note(ins: Ins, t: number, m: number, dur: number, vel: number, pan: number): void {
    const set = this.buf[ins];
    let best = -1, bd = 99;
    for (const k of set.keys()) {
      const d = Math.abs(k - m);
      if (d < bd) { bd = d; best = k; }
    }
    if (best < 0) return;
    const ctx = this.ctx;
    const [gainK, att, maxDur] = ins === 'harp' ? [0.9, 0.01, 99] : ins === 'recorder' ? [0.75, 0.08, 99] : [0.32, 0.15, 5.5];
    dur = Math.min(dur, maxDur);
    const v = vel * gainK;
    const s = ctx.createBufferSource();
    s.buffer = set.get(best)!;
    s.playbackRate.value = 2 ** ((m - best) / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + att);
    g.gain.setValueAtTime(v, t + Math.max(att, dur - 0.05));
    g.gain.setTargetAtTime(0, t + dur, ins === 'harp' ? 0.9 : 0.25);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    s.connect(g);
    g.connect(p);
    p.connect(this.layer);
    s.start(t);
    s.stop(t + dur + 3);
  }
}
