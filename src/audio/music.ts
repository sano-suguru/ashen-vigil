// 音楽（設計書 §35）。ほとんど鳴らない音楽：時刻だけで性格を変え、一節鳴らしたら長く黙る。
// 旋律の楽器（ハープ・テナーリコーダー・チェロ・ヴィオラ・ルネサンスオルガン）だけ CC0 の短い録音を使い（src/assets/music/LICENSE.md）、
// 夕暮れの低いドローンは発振器で作る。夜の重いうねりは世界のレイヤーなので audio.ts の環境音の側にある。
// 節回しの乱数は音の側なので Math.random でよい（AGENTS.md）。

const SAMPLE_URLS = import.meta.glob('../assets/music/*.mp3', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 鳴らす楽器。録音の組（強さ・奏法の違い）は note() が選ぶ。pizz はチェロのピチカート。 */
type Ins = 'harp' | 'recorder' | 'cello' | 'pizz' | 'viola' | 'organ';
/** 録音の組（ファイル名の先頭）。harpF は強く弾いたハープ、recorderV はビブラートを付けて伸ばしたリコーダー。 */
const SETS = ['harp', 'harpF', 'recorder', 'recorderV', 'cello', 'celloP', 'viola', 'organ'] as const;
type SetName = (typeof SETS)[number];
export type Note = [number | null, number]; // [MIDI の音（null は休み）, 拍]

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
// 旋法（D を主音にした音の集まり。12 で割った余り）。長調の終止は使わない（§35）。
export const DORIAN = [2, 4, 5, 7, 9, 11, 0];
export const AEOLIAN = [2, 4, 5, 7, 9, 10, 0];
export const PHRYGIAN = [2, 3, 5, 7, 9, 10, 0];

// 時刻ごとに別の材料を持つ（同じ主題を時刻の音楽に使い回さない。主題は人生の出来事だけ）。
// 一節＝問いの行（主音以外で終わる）＋答えの行（D で終わる）。続けて同じ行は使わない。
// 夜明け：ハープだけ、高めで上がっていく明るい行（ドリア。B の音が明るさ）。
const DAWN_ASK = [
  N('D5:.5 E5:.5 F5:.5 A5:1.5 G5:.5 F5:.5 E5:1 D5:1 A4:2'),
  N('A4:.5 D5:.5 E5:.5 A5:2 G5:1 E5:1 D5:1 E5:2'),
  N('F5:1 E5:.5 D5:.5 A4:1 B4:.5 C5:.5 D5:1.5 E5:.5 A4:2'),
  N('D5:1 A5:1.5 G5:.5 F5:1 E5:.5 F5:.5 G5:1 A5:2'),
  N('C5:.5 D5:.5 F5:1 E5:.5 D5:.5 B4:1 C5:1 A4:2'),
];
const DAWN_ANS = [
  N('G5:1 F5:.5 E5:.5 D5:1 C5:1 A4:1 B4:.5 C5:.5 D5:3'),
  N('A5:1 G5:.5 F5:.5 E5:1.5 D5:.5 C5:1 E5:1 D5:3'),
  N('F5:.5 E5:.5 D5:1 B4:1 A4:1 C5:1.5 E5:.5 D5:3'),
  N('E5:1 D5:.5 C5:.5 A4:1 G4:1 A4:.5 B4:.5 C5:1 D5:3'),
];
// 昼：歩くような拍の行（ドリア）。リコーダーかハープ。
const ASK = [
  N('A4:1.5 D5:1 C5:.5 A4:1 G4:1 A4:3'),
  N('D5:1.5 E5:.5 D5:1 C5:1 A4:1.5 G4:.5 A4:3'),
  N('A4:1 C5:1 D5:2 C5:.5 A4:.5 G4:1 A4:3'),
  N('E5:1.5 D5:.5 C5:1 A4:1 C5:1 D5:.5 C5:.5 A4:3'),
  N('G4:1 A4:.5 B4:.5 C5:1 A4:1 G4:.5 F4:.5 E4:1 A4:3'),
  N('D5:1 C5:.5 A4:.5 G4:1 A4:1.5 C5:.5 D5:1 A4:3'),
];
const ANS = [
  N('F4:1 G4:.5 A4:.5 C5:1.5 B4:.5 A4:1 G4:1 E4:1 D4:3'),
  N('C5:1 A4:1 G4:1 F4:.5 E4:.5 D4:1 E4:1 D4:3'),
  N('D4:1 E4:.5 F4:.5 G4:1 A4:2 G4:.5 F4:.5 E4:1 D4:3'),
  N('G4:1.5 A4:.5 C5:1 B4:.5 A4:.5 G4:1 E4:1 F4:1 D4:3'),
  N('A4:1.5 G4:.5 F4:1 E4:1 G4:1 F4:.5 E4:.5 D4:3'),
  N('C5:1 D5:.5 C5:.5 A4:1 F4:1 G4:1.5 E4:.5 D4:3'),
];
// 夕暮れ：ゆっくり長い音の行（エオリア。B♭ で少し暗い）。リコーダーは長い音にビブラートが付く。
const DUSK_ASK = [
  N('A4:1.5 As4:.5 A4:1 G4:1 F4:1.5 G4:.5 A4:3'),
  N('D5:2 C5:1 As4:1 A4:1.5 G4:.5 A4:3'),
  N('F4:1 G4:1 A4:2 C5:1 As4:.5 A4:.5 G4:3'),
  N('C5:1.5 D5:.5 C5:1 A4:1 G4:1 F4:1 E4:3'),
  N('A4:1 C5:1 D5:1.5 C5:.5 As4:1 A4:1 G4:1 A4:2'),
];
const DUSK_ANS = [
  N('F4:1.5 G4:.5 A4:1 G4:1 F4:1 E4:1 D4:3'),
  N('As4:1 A4:1 G4:1 F4:.5 G4:.5 E4:2 D4:3'),
  N('A4:1 F4:1 G4:1.5 F4:.5 E4:1 C4:1 D4:3'),
  N('G4:1 As4:1 A4:1 G4:.5 F4:.5 E4:1 F4:1 D4:3'),
];
// 夜：低いハープの欠片（フリギア。E♭ の半音で暗く）。
const NIGHT_FRAG = [
  N('D4:1.5 Ds4:.5 D4:1 C4:1 A3:3'),
  N('A3:1 As3:1 A3:1 G3:.5 F3:.5 G3:1 A3:3'),
  N('F4:1 Ds4:1 D4:2 -:1 A3:3'),
  N('G4:1.5 F4:.5 Ds4:1 D4:3'),
  N('C4:1 D4:1 Ds4:1.5 D4:.5 C4:1 D4:3'),
  N('A4:1 G4:.5 F4:.5 Ds4:1 D4:1 C4:1 D4:3'),
];
// 弔いの哀歌の後半：ヴィオラがフリギアで泣く（チェロの主題に応える）。
const LAMENT = [
  N('F4:1.5 Ds4:.5 D4:1 C4:1 D4:1 F4:1 Ds4:2 D4:3'),
  N('A4:1 G4:1 F4:1.5 Ds4:.5 D4:1 C4:1 D4:3'),
];
const BEAT = 0.82;
const CHORDS = [['D3', 'A3', 'D4', 'F4'], ['C3', 'G3', 'C4', 'E4'], ['D3', 'A3', 'D4', 'F4'], ['A2', 'E3', 'A3', 'C4']].map((c) => c.map(midi));
const DUSK_CHORDS = [['D3', 'A3', 'D4', 'F4'], ['As2', 'F3', 'As3', 'D4'], ['C3', 'G3', 'C4', 'E4'], ['A2', 'E3', 'A3', 'C4']].map((c) => c.map(midi));
// 夜の低い一音は、重いうねり（150Hz より下）の上に出るよう F3〜E4 に置く。
const LOW = ['D4', 'A3', 'F3', 'E4', 'C4', 'G3'].map(midi);
// 主人公の主題（はじめは全員が同じ。§35）と、継ぐ人の主題（前半を受け継ぐ）。人生の出来事とタイトルだけで鳴らす。
const MOTIF = N('A4:1 D5:1.5 C5:.5 A4:1 G4:1 D4:3');
const HEIR = N('A4:1 D5:1.5 E5:.5 D5:1 A4:1 C5:1 A4:3');

const oct = (ph: Note[], d: number, k = 1): Note[] => ph.map(([m, b]): Note => [m === null ? null : m + d, b * k]);
/** 旋法の中で m より上（dir 1）か下（-1）の、いちばん近い音。 */
function stepIn(m: number, dir: 1 | -1, mode: number[]): number {
  let x = m + dir;
  while (!mode.includes(((x % 12) + 12) % 12)) x += dir;
  return x;
}

/**
 * 行の変奏（同じ行でも鳴らすたびに少し違う）。ランダムに 0〜2 個を選ぶ：
 * 付点（1・1 を 1.5・0.5 に）・長い音の終わりの回り音・三度の跳躍を経過音で埋める・最後の音を長く伸ばす。
 * 拍の合計は最後を伸ばした時だけ変わる。最後の音（行の終わりの音）の高さは変えない。旋法の外の音は足さない。
 */
export function vary(ph: Note[], mode: number[], rnd: () => number = Math.random): Note[] {
  let out = ph.map((n): Note => [n[0], n[1]]);
  const kinds = [0, 1, 2, 3].filter(() => rnd() < 0.4).slice(0, 2);
  for (const k of kinds) {
    const last = out.length - 1;
    const idx = (ok: (i: number) => boolean) => {
      const c = out.map((_, i) => i).filter((i) => i < last && ok(i));
      return c.length ? c[Math.floor(rnd() * c.length)] : -1;
    };
    if (k === 0) {
      const i = idx((i) => out[i][1] === 1 && out[i + 1][1] === 1 && out[i][0] !== null && i + 1 < last);
      if (i >= 0) { out[i][1] = 1.5; out[i + 1][1] = 0.5; }
    } else if (k === 1) {
      const i = idx((i) => out[i][1] >= 1.5 && out[i][0] !== null);
      if (i >= 0) {
        const [m, b] = out[i] as [number, number];
        out.splice(i, 1, [m, b - 0.5], [stepIn(m, 1, mode), 0.25], [m, 0.25]);
      }
    } else if (k === 2) {
      const i = idx((i) => {
        const a = out[i][0], c = out[i + 1][0];
        return a !== null && c !== null && out[i][1] >= 1 && Math.abs(c - a) >= 3 && Math.abs(c - a) <= 4;
      });
      if (i >= 0) {
        const [m, b] = out[i] as [number, number];
        const dir = (out[i + 1][0]! > m ? 1 : -1) as 1 | -1;
        out.splice(i, 1, [m, b - 0.5], [stepIn(m, dir, mode), 0.5]);
      }
    } else {
      out = out.map((n, i): Note => (i === last ? [n[0], n[1] + 1] : n));
    }
  }
  return out;
}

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
  private readonly wet: GainNode; // 残響へのセンド。音量の後ろに置き、消した音が残響だけ鳴り続けないようにする
  private readonly duskDrone: GainNode;
  /** 今鳴っている節のレイヤー。主人公の死では、鳴っている節をここで断ち切る。 */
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
  /** 録音の組ごとに、音（MIDI）→ 録音（同じ音を弾き直した録音があれば複数）。 */
  private readonly buf = Object.fromEntries(SETS.map((k) => [k, new Map<number, AudioBuffer[]>()])) as Record<SetName, Map<number, AudioBuffer[]>>;
  private loaded = false;
  private planDayNo = -1;
  private events: MusicEvent[] = [];
  private busyUntil = 0;
  /** 材料の行ごとに、前に使った行（続けて同じ行を使わない）。 */
  private readonly last = new Map<Note[][], number>();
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

  /** 旋律の三つの楽器（はじめに読む組）を読み終えた時に resolve する。読めなかった時も resolve する。 */
  private firstDone!: () => void;
  readonly firstLoaded = new Promise<void>((r) => { this.firstDone = r; });

  private newLayer(): GainNode {
    const l = this.ctx.createGain();
    l.connect(this.bus);
    // 残響は節のレイヤーの後ろから送る（断ち切った節が残響だけ鳴り続けないように）。
    const w = this.ctx.createGain();
    w.gain.value = 0.42;
    l.connect(w);
    w.connect(this.wet);
    return l;
  }

  /** 鳴っている節を短く消して、新しいレイヤーに替える。 */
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

  /**
   * 録音を読む。はじめにハープ・リコーダー・チェロ（タイトルの一曲と時刻の音楽の土台。約 1.4MB）だけを読んで鳴らし始め、
   * 残り（強く弾いたハープ・ビブラート・ピチカート・ヴィオラ・オルガン）は後から読む。読み終わるまでは同じ楽器の別の組で鳴らす（note()）。
   */
  private async load(): Promise<void> {
    const files = Object.entries(SAMPLE_URLS).flatMap(([path, url]) => {
      const m = /\/([a-zA-Z]+)_([A-G]s?\d)(?:_\d)?\.mp3$/.exec(path);
      return m && (SETS as readonly string[]).includes(m[1]) ? [{ set: m[1] as SetName, k: midi(m[2]), url }] : [];
    });
    const read = (list: typeof files) => Promise.all(list.map(async ({ set, k, url }) => {
      try {
        const b = await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        const bank = this.buf[set];
        bank.set(k, [...(bank.get(k) ?? []), b]);
      } catch {
        // 一音読めなくても、ほかの音で鳴らす（近い音の高さを変えて使う。組ごと読めなければ代わりの組。note()）。
      }
    }));
    const first = (s: SetName) => s === 'harp' || s === 'recorder' || s === 'cello';
    await read(files.filter((f) => first(f.set)));
    // 旋律の三つの楽器がそろって読めた時だけ鳴らす（読めなければ旋律は鳴らさない。環境音と効果音はそのまま）。
    this.loaded = this.buf.harp.size > 0 && this.buf.recorder.size > 0 && this.buf.cello.size > 0;
    this.firstDone();
    await read(files.filter((f) => !first(f.set)));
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
        const frag = oct(MOTIF.slice(0, n), 0, 1.5);
        const ins: Ins = Math.random() < 0.7 ? 'harp' : 'recorder';
        this.busyUntil = this.phrase(ins, now + 0.1, frag, ins === 'harp' ? 0.5 : 0.45, Math.random() * 1.2 - 0.6);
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
   * 主人公とつながりのある人の弔い：低い弔いの鐘を二つ、そのあと哀歌。チェロが主題を低くゆっくり弾き、
   * ヴィオラがフリギアの行で応える（チェロは D を低く伸ばして支える）。持続音を下に敷き、鳴り終わったあとも少し黙らせる。
   */
  private lament(t: number): number {
    this.bell(t, hz(midi('D3')), 0.9);
    this.bell(t + 4.3, hz(midi('D3')), 0.8);
    let x = t + 8;
    x = this.phrase('cello', x, oct(MOTIF, -12, 1.6), 0.85);
    const y = x + BEAT * 2;
    x = this.phrase('viola', y, vary(oct(this.pick(LAMENT), 0, 1.3), PHRYGIAN), 0.75, 0.15);
    for (let z = y; z < x; z += 5) this.note('cello', z, midi('D3'), Math.min(5.4, x - z + 1), 0.4, -0.15);
    this.lamentUntil = x + 4;
    return x + 20;
  }

  /** 継ぐ人として始まる時：新しい主題の一節（ハープ、続いてリコーダーが五度下で応える。録音した音域 C4 より下に出ない）。 */
  private heir(t: number): number {
    this.phrase('harp', t, HEIR, 0.6);
    return this.phrase('recorder', t + BEAT * 8.5, oct(HEIR, -7), 0.5) + 10;
  }

  /**
   * タイトルの一曲（§35 の例外：一曲として仕上げる。編成は小さいまま）。一生をなぞる：
   * 鐘 → ハープの主題 → リコーダーの節とハープの伴奏 → チェロの哀歌 → 主題が最後の一音の手前で止まる。1 分ほど。
   */
  private title(t: number): number {
    const slow = (ph: Note[], k: number, d = 0): Note[] => oct(ph, d, k);
    this.bell(t, hz(midi('D3')), 0.7);
    this.bell(t + 4.3, hz(midi('A2')), 0.6);
    let x = this.phrase('harp', t + 9, slow(MOTIF, 1.3), 0.6, -0.2);
    x = this.withArp(x + BEAT * 2, 0.35, CHORDS, (st: number) => this.phrase('recorder', this.phrase('recorder', st, ASK[0], 0.65) + BEAT, ANS[1], 0.65), 6);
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

  /** 材料から一つ選ぶ（続けて同じ行は使わない）。 */
  private pick(pool: Note[][]): Note[] {
    let i: number;
    const l = this.last.get(pool) ?? -1;
    do i = Math.floor(Math.random() * pool.length); while (pool.length > 1 && i === l);
    this.last.set(pool, i);
    return pool[i];
  }

  /**
   * 出来事を鳴らし、鳴り終わる時刻を返す。時刻ごとに性格を変える（§35）：
   * 夜明けはハープだけの高い行、昼は歩く拍の行（ハープだけ・リコーダーとハープの分散和音・リコーダーとチェロのピチカート）、
   * 夕暮れはエオリアでゆっくり（秋はチェロとヴィオラが加わり、冬はハープとオルガン）、夜はフリギアの低い欠片と低い一音。
   */
  private act(a: MusicAction, season: number, t: number): number {
    const winter = season === 3;
    switch (a) {
      case 'dawnHarp':
        return this.line('harp', t, DAWN_ASK, DAWN_ANS, DORIAN, 0.65, -0.2, 0.95);
      case 'dayPhrase': {
        const r = Math.random();
        if (winter || r < 0.35) return this.line('harp', t, ASK, ANS, DORIAN, 0.55, 0);
        if (r < 0.7) return this.withArp(t, 0.28, CHORDS, (x) => this.line('recorder', x, ASK, ANS, DORIAN, 0.65, 0.1), 3);
        // リコーダーの下をチェロのピチカートが歩く。
        const e = this.line('recorder', t + BEAT * 3, ASK, ANS, DORIAN, 0.65, 0.1);
        this.walk(t, Math.ceil((e - t) / (BEAT * 6)), 0.5);
        return e;
      }
      case 'duskPhrase': {
        const k = 1.15; // 夕暮れは少しゆっくり
        const e = this.withArp(t, 0.4, DUSK_CHORDS, (x) => this.line(winter ? 'harp' : 'recorder', x, DUSK_ASK, DUSK_ANS, AEOLIAN, winter ? 0.7 : 0.75, 0.1, k), 6, k);
        if (season === 2) {
          // 秋：チェロが根音を、ヴィオラが三度を長く伸ばす。
          let x = t;
          for (const c of DUSK_CHORDS) {
            this.note('cello', x, c[0], BEAT * 5.5 * k, 0.45, -0.25);
            this.note('viola', x, c[3], BEAT * 5.5 * k, 0.3, 0.3);
            x += BEAT * 6 * k;
          }
        }
        if (winter) {
          // 冬：オルガンが静かに和音を伸ばす。
          let x = t;
          while (x < e - 1) {
            for (const c of DUSK_CHORDS) {
              if (x >= e - 1) break;
              for (const m of c.slice(1)) this.note('organ', x, m, BEAT * 5.8 * k, 0.3, 0);
              x += BEAT * 6 * k;
            }
          }
        }
        return e;
      }
      case 'nightFrag':
        return this.phrase('harp', t, vary(oct(this.pick(NIGHT_FRAG), 0, 1.4), PHRYGIAN), 0.42, 0.3);
      case 'nightLow': {
        const m = LOW[Math.floor(Math.random() * LOW.length)];
        const r = Math.random();
        if (winter && r < 0.5) {
          // 冬の夜：オルガンの空虚五度。
          this.note('organ', t, midi('D4'), BEAT * 6, 0.4, 0);
          this.note('organ', t, midi('A4'), BEAT * 6, 0.32, 0);
          return t + BEAT * 6;
        }
        if (r < 0.35) {
          // ピチカートで二つ（五度下へ。低すぎれば四度上へ）。遠くで弦をはじいたように。
          this.note('pizz', t, m, BEAT * 2, 0.6, -0.2);
          this.note('pizz', t + BEAT * 2.5, m - 7 >= midi('F3') ? m - 7 : m + 5, BEAT * 2, 0.5, -0.2);
          return t + BEAT * 5;
        }
        if (r < 0.55) {
          this.note('viola', t, m, BEAT * 4, 0.55, 0.2);
          return t + BEAT * 4;
        }
        this.note('cello', t, m, BEAT * 4, 0.7, 0);
        return t + BEAT * 4;
      }
    }
  }

  /** 旋律の前にハープの分散和音を lead 拍置き、旋律の終わりまで伴奏する。 */
  private withArp(t: number, vel: number, chords: number[][], melody: (start: number) => number, lead: number, k = 1): number {
    const e = melody(t + BEAT * lead * k);
    this.arp(t, Math.ceil((e - t) / (BEAT * 6 * k)), vel, chords, k);
    return e;
  }

  /** 問いの行と答えの行を材料から選び、変奏して鳴らす。k は拍の長さの倍率（大きいほどゆっくり）。 */
  private line(ins: Ins, t: number, ask: Note[][], ans: Note[][], mode: number[], vel: number, pan: number, k = 1): number {
    const e = this.phrase(ins, t, vary(oct(this.pick(ask), 0, k), mode), vel, pan);
    return this.phrase(ins, e + BEAT * k, vary(oct(this.pick(ans), 0, k), mode), vel * 0.95, pan);
  }

  /** チェロのピチカートが一小節（6 拍）に三つ、根音・五度・根音と歩く。 */
  private walk(t: number, bars: number, vel: number): void {
    let x = t;
    for (let b = 0; b < bars; b++) {
      const c = CHORDS[b % 4];
      const root = c[0] < midi('C3') ? c[0] + 12 : c[0];
      for (const [m, v] of [[root, 1], [root + 7, 0.75], [root, 0.85]] as const) {
        this.note('pizz', x, m, BEAT * 1.8, vel * v * (0.9 + Math.random() * 0.15), -0.3);
        x += BEAT * 2;
      }
    }
  }

  /** 節を鳴らし、終わる時刻を返す。cut は最後の一音の手前で止める（主人公の死）。 */
  private phrase(ins: Ins, t: number, ph: Note[], vel: number, pan = 0, cut = false): number {
    let x = t;
    for (let i = 0; i < ph.length; i++) {
      if (cut && i === ph.length - 1) return x;
      const [m, b] = ph[i];
      const d = b * BEAT * (1 + (Math.random() - 0.5) * 0.08);
      // ハープの強く弾いた録音を使うかは、節の強さで一度だけ決める（一音ごとの揺れで音色が行き来しないように）。
      if (m !== null) this.note(ins, x, m, d * 0.97, vel * (i === 0 ? 1 : 0.85 + Math.random() * 0.15), pan, vel >= 0.6);
      x += d;
    }
    return x;
  }

  private arp(t: number, bars: number, vel: number, chords: number[][], k = 1): void {
    let x = t;
    for (let b = 0; b < bars; b++) {
      const c = chords[b % 4];
      // 小節ごとに上がり方を少し変える（いつも同じ六つの音にしない）。
      const shape = [[0, 1, 2, 3, 2, 1], [0, 2, 1, 3, 2, 1], [0, 1, 2, 3, 1, 2], [0, 1, 3, 2, 1, 2]][Math.floor(Math.random() * 4)];
      for (const i of shape) {
        this.note('harp', x, c[i], BEAT * 1.2 * k, vel * (i === 0 ? 1 : 0.7) * (0.9 + Math.random() * 0.2), -0.25, vel >= 0.6);
        x += BEAT * k;
      }
    }
  }

  /**
   * 録音の一番近い音を、再生の速さで高さを合わせて鳴らす。録音の組は楽器と強さ・長さで選ぶ：
   * ハープは強い節（strong）を強く弾いた録音に、リコーダーは長い音をビブラートを付けた録音にする。
   * 同じ音を弾き直した録音があればランダムに選び、高さもごくわずかに揺らす（同じ音が同じに聞こえないように）。
   * 組が読めていなければ、同じ楽器の別の組で鳴らす（大きさは P の倍率の違いで少しずれる）。
   */
  private note(ins: Ins, t: number, m: number, dur: number, vel: number, pan: number, strong = vel >= 0.6): void {
    let set: SetName =
      ins === 'harp' ? (strong ? 'harpF' : 'harp')
      : ins === 'recorder' ? (dur >= BEAT * 1.8 ? 'recorderV' : 'recorder')
      : ins === 'pizz' ? 'celloP' : ins;
    if (!this.buf[set].size) set = FALLBACK[set] ?? set;
    const bank = this.buf[set];
    let best = -1, bd = 99;
    for (const k of bank.keys()) {
      const d = Math.abs(k - m);
      if (d < bd) { bd = d; best = k; }
    }
    if (best < 0) return;
    const takes = bank.get(best)!;
    const ctx = this.ctx;
    // [音量の倍率, 立ち上がり, いちばん長く鳴らす秒, 消え方]。録音ごとの大きさの違いはここで揃える（測って決めた）。
    const [gainK, att, maxDur, rel] = P[set];
    dur = Math.min(dur, maxDur);
    const v = vel * gainK;
    const s = ctx.createBufferSource();
    s.buffer = takes[Math.floor(Math.random() * takes.length)];
    s.playbackRate.value = 2 ** ((m - best) / 12 + (Math.random() - 0.5) * 0.004);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + att);
    g.gain.setValueAtTime(v, t + Math.max(att, dur - 0.05));
    g.gain.setTargetAtTime(0, t + dur, rel);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    s.connect(g);
    g.connect(p);
    p.connect(this.layer);
    s.start(t);
    s.stop(t + dur + 3);
  }
}

const FALLBACK: Partial<Record<SetName, SetName>> = { harpF: 'harp', recorderV: 'recorder', celloP: 'cello', viola: 'cello' };

const P: Record<SetName, [number, number, number, number]> = {
  harp: [0.9, 0.01, 99, 0.9],
  harpF: [1.1, 0.01, 99, 0.9],
  recorder: [0.155, 0.08, 99, 0.25],
  recorderV: [0.115, 0.08, 99, 0.25],
  cello: [0.32, 0.15, 5.5, 0.25],
  celloP: [0.5, 0.005, 2.4, 0.3],
  viola: [0.47, 0.2, 5.5, 0.3],
  organ: [0.095, 0.06, 6.5, 0.4],
};
