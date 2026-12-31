// 音響エンジン：環境音と効果音は音声ファイルを使わず、すべて WebAudio で合成する（音楽の旋律の楽器だけ録音。music.ts）。
// 環境音（風・雨・雷・遠くの鐘・夜のうめき・夜の重いうねり）と効果音を扱う。音楽は music.ts。
// 鳴らせる前（ブラウザが許すまで・AudioContext が無い環境）は、すべての呼び出しが何もしない。

import { buildingSound, reflection, type Nearby, type Room, type Source } from './air';
import type { Sole } from './tread';
import { DUSK_LEAD, Music, type MusicState } from './music';
import { GROAN_FAR, pickGroan, type Approacher, type GroanSource, type WaterSound } from './sources';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';

export interface AmbientState {
  night: number; // 0 = 昼, 1 = 深夜
  weather: Weather;
  /** 雨音の強さ（嵐 1・雨 0.6）。天気の移る途中は、前の天気との間。省くと weather から決める。 */
  rainAmt?: number;
  /** 風の強さの倍率。移る途中は前の天気との間。省くと weather から決める。 */
  windMul?: number;
  /** 主人公のいる土地の種類（world/terrain の B_*）。土地ごとの環境音に使う。 */
  biome?: number;
  /** 風雨とは別に、建物の内側から聞こえる音と、まだそこにある物の位置。 */
  room?: Room;
  source?: Nearby;
  /** 冬か（凍えた静けさ）。 */
  winter?: boolean;
  /** 夜明けの合唱の強さ 0..1（夜が明けた時に 1、1 分かけて 0）。 */
  dawn?: number;
  /** その日の時刻（秒。夜明けが 0）と昼の長さ。重いうねりの出入りに使う。 */
  dayT?: number;
  dayLen?: number;
  /** 主人公の死・時が流れる間。重いうねりを止める。 */
  calm?: boolean;
  threat: number; // 0..1
  /** 夜のうめき声を出せる、闇の中の本物の亡者（sources.ts）。声はこの中の一体の方向・遠さから鳴る。空なら鳴らさない。 */
  groans?: readonly GroanSource[];
  /** 近くの水の音（sources.ts の waterSound）。なければ鳴らさない。 */
  water?: WaterSound;
  indoors: boolean;
  earsCovered?: boolean;
  paused: boolean;
}

export type SfxName =
  | 'swing'
  | 'two_hand' | 'shaft' | 'maul' | 'wood_bend' | 'bow_heavy' | 'staff_light' | 'pole_drop' | 'pendant' | 'hilt'
  | 'bow' | 'wisp_cast' | 'lamp_spit' | 'throat_spray' | 'drowned_breath'
  | 'hit_mail' | 'hit_wood' | 'hit_spirit' | 'hit_edge' | 'hit_point'
  | 'paper_tear' | 'drape' | 'egg_sack' | 'loose_iron' | 'iron_fall'
  | 'shield_drive' | 'sliding_cut' | 'pulse_draw' | 'braced_iron' | 'iron_sweep' | 'iron_reap'
  | 'hit_flesh'
  | 'hit_bone'
  | 'finish'
  | 'block'
  | 'ribbeat' | 'timber' | 'hide_center' | 'hide_rim' | 'drum_answer'
  | 'iron_draw' | 'fuse' | 'hoof' | 'prism' | 'chisel' | 'leaves' | 'exhale' | 'crosswind' | 'axle' | 'watch_bow' | 'net' | 'clapper' | 'grit' | 'change'
  | 'soil_step' | 'keel_step' | 'iron_step' | 'chains_step'
  | 'tension' | 'skitter' | 'air_pipe' | 'grain_cut'
  | 'buckler'
  | 'ricochet'
  | 'drizzle' | 'orbit_chime'
  | 'windlass' | 'clawbar' | 'well_hook' | 'pan_drop' | 'lamp_wick' | 'current' | 'arc_flash' | 'eel_snap' | 'swarm' | 'millstone'
  | 'mirror_crack' | 'lid' | 'coin_edge'
  | 'pendulum' | 'verdict' | 'bell_fall' | 'tempered'
  | 'coopers_hoop' | 'quench' | 'quench_vat' | 'bow_wave' | 'backwash' | 'bellows' | 'filter' | 'sucker' | 'blood_pull' | 'blood_clot' | 'blood_edge' | 'sheep_bell' | 'brood_bite'
  | 'seal_stamp' | 'ruling' | 'spill' | 'sip' | 'brass_bowl' | 'snuff' | 'lamp_draw' | 'falling_glass'
  | 'relic_drop' | 'leather_drop' | 'iron_drop' | 'steel_drop' | 'silver_drop' | 'gold_drop'
  | 'string_snap'
  | 'wings'
  | 'crossing'
  | 'bolt_release'
  | 'march'
  | 'guard_break'
  | 'dodge'
  | Sole
  | 'shuffle'
  | 'pincers' | 'carapace' | 'hit_shell' | 'bone_step'
  | 'horn'
  | 'great_bell'
  | 'armor_step'
  | 'hurt'
  | 'knight_down'
  | 'bell_dawn'
  | 'bell_dusk'
  | 'bell_low'
  | 'bell_split'
  | 'bell_thin'
  | 'knuckle' | 'reply' | 'drop_bar' | 'flask_down' | 'cabinet' | 'linen' | 'unpin'
  | 'fold_crow' | 'fold_hound' | 'fold_ewe' | 'fold_wolf'
  | 'bell_strike'
  | 'bell_strike_dawn'
  | 'bell_alarm'
  | 'door_break'
  | 'gate_open'
  | 'gate_ajar'
  | 'gate_shut'
  | 'wall_hit' | 'shaft_lock' | 'body_check'
  | 'haft_end' | 'shaft_echo' | 'taut_wire' | 'oil_flash' | 'spilt_lamp' | 'side_drum' | 'last_breath' | 'draw_breath' | 'ankle_iron' | 'cast_off'
  | 'tune_bell' | 'sound_bells' | 'pebbles' | 'tremor'
  | 'build'
  | 'chop'
  | 'mine'
  | 'hammer'
  | 'anvil'
  | 'hoe'
  | 'whittle'
  | 'reap'
  | 'thrust'
  | 'heave'
  | 'claw' | 'talons'
  | 'creak'
  | 'pick_up'
  | 'ui_open'
  | 'ui_close'
  | 'ui_select'
  | 'wraith_shriek'
  | 'skeleton_rattle'
  | 'quills' | 'stopper'
  | 'death'
  | 'birth'
  | 'heal'
  | 'torch_swap'
  | 'crow_caw'
  | 'startle'
  | 'bell_toll'
  | 'howl'
  | 'collapse_wood'
  | 'collapse_stone'
  | 'pot_break'
  | 'crate_break';

export interface PlayOpts {
  volume?: number;
  pan?: number;
  distance?: number;
}

/** 一回分の発音。作ったノードを保持しておき、鳴り終わったら切断する。 */
interface Voice {
  input: GainNode;
  t: number; // 開始時刻（ctx 時間）
  nodes: AudioNode[];
  end: number; // 最後に音が止まる時刻
}

const MAX_VOICES = 40;
const MAX_GROANS = 3;
const EPS = 0.0001;

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** 水の音の大きさ（岸に立った早瀬で）。同じ形の風の音（0.05〜0.1）と同じほどにする。 */
const WATER_VOL = 0.06;
// 雨の録音。ループの始まりと終わり（秒）・大きさ・削る低い帯域。
// 大きさは合成の雨（高い帯域＋低いざわめき）と帯域ごとに比べて決めた：300Hz より下は同じ、300Hz〜1kHz は 2dB 大きく、
// 1〜3kHz は 6dB、3〜8kHz は 8dB 小さい（足音や戦いの音を埋めないよう、これより大きくしない）。
/** 天気ごとの風の強さの倍率。 */
export const WIND_WEATHER: Partial<Record<Weather, number>> = { cloudy: 1.15, storm: 1.9, rain: 1.2, snow: 0.75 };
const RAIN_URL = new URL('../assets/ambience/rain.mp3', import.meta.url).href;
const RAIN_LOOP: readonly [number, number] = [0.1, 26.1];
const RAIN_REC_GAIN = 0.2;
const RAIN_REC_HP = 150;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** 教会鐘の部分音比（ハム・プライム・ティアス・クイント・ノミナル…）と相対音量・減衰係数 */
const BELL_PARTIALS: ReadonlyArray<[number, number, number]> = [
  [0.5, 0.55, 1.0],
  [1.0, 0.8, 0.75],
  [1.19, 0.45, 0.6],
  [1.5, 0.3, 0.5],
  [2.0, 0.5, 0.45],
  [2.52, 0.22, 0.32],
  [2.66, 0.18, 0.3],
  [3.01, 0.14, 0.24],
  [4.08, 0.08, 0.16],
];

/** 金属の打撃（剣の防御）用の非整数倍音 */
const CLANG_PARTIALS: ReadonlyArray<[number, number]> = [
  [1.0, 0.7],
  [2.76, 0.45],
  [5.4, 0.3],
  [8.93, 0.18],
  [13.3, 0.08],
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private failed = false;
  private volume = 0.6;

  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private hearing?: BiquadFilterNode;
  private inside: GainNode | null = null;
  private room?: Room;
  private source?: Source;
  private roomTimer = 0;
  private sourceTimer = 0;
  private ambBus: GainNode | null = null; // 一時停止フェード
  private ambMuffle: BiquadFilterNode | null = null; // 屋内のこもり
  private musicWetMuffle: BiquadFilterNode | null = null; // 音楽の残響の送りも同じようにこもらせる
  private reverbIn: GainNode | null = null;

  private noiseBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;

  // 環境音の常駐ノード
  private windGain: GainNode | null = null;
  /** 水の音：ノイズ → バンドパス → ローパス → パン → ゲイン。早瀬ほど高く広い帯域で、淀みは低いせせらぎ。 */
  private waterGain: GainNode | null = null;
  private waterBand: BiquadFilterNode | null = null;
  private waterLow: BiquadFilterNode | null = null;
  private waterPan: StereoPannerNode | null = null;
  /** 水の音のゆらぎ（せせらぎの粒）。 */
  private gurgle = 0.5;
  private gurgleTarget = 0.5;
  private gurgleTimer = 0;
  private windBand: BiquadFilterNode | null = null;
  private windLow: BiquadFilterNode | null = null;
  private windPan: StereoPannerNode | null = null;
  private rainGain: GainNode | null = null;
  private rainLowGain: GainNode | null = null;
  /** 雨の録音（src/assets/ambience）。読めるまでと読めなかった時は、合成の雨（rainGain）で鳴らす。 */
  private rainRecGain: GainNode | null = null;
  private rainRec = false;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneSwell: GainNode | null = null;
  private breathTimer = 0;
  private musicEngine: Music | null = null;
  private musicVolume = 0.7;

  private activeVoices = 0;
  private activeGroans = 0;

  // 環境音の状態
  private gust = 0.5;
  private gustTarget = 0.5;
  private gustTimer = 0;
  private paramTimer = 0;
  private thunderTimer = rand(10, 25);
  private bellTimer = rand(40, 90);
  private groanTimer = rand(6, 14);
  // 土地ごとの環境音。
  private landTimer = rand(2, 5);
  private land2Timer = rand(4, 9);
  private dripTimer = rand(1, 3);
  // 鳥と虫の波：鳴く 20〜60 秒と黙る 10〜40 秒を交互に。
  private birdOn = Math.random() < 0.5;
  private birdWave = rand(5, 30);
  private bugOn = Math.random() < 0.5;
  private bugWave = rand(5, 30);
  /** 虫が鳴く度合い 0..1。脅威が中くらいから減り、強いで 0（5 秒ほどかけて）。 */
  private bugHush = 1;
  private dawn = 0;

  constructor() {
    // AudioContext は prepare（起動の時）か unlock（ユーザー操作）で作る
  }

  /**
   * 起動の時に AudioContext を作り、音楽の録音を読み始める（起動の画面の間に読み終えるように）。
   * ブラウザが許していれば、このまま鳴り始める。許していなければ止まったまま（suspended）で、最初の操作の unlock で鳴り出す
   * （その時 Chrome はコンソールに「許されなかった」と警告を出すが、そういうものとして受け入れる）。
   * 止まっている間は音を鳴らさない（鳴らす呼び出しは state が running の時だけ働く。音量の変更は鳴り出した時に効く）。
   */
  prepare(): void {
    if (this.failed || this.ctx) return;
    try {
      const w = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
      const Ctor = (w && ((w.AudioContext as typeof AudioContext | undefined) ??
        (w.webkitAudioContext as typeof AudioContext | undefined))) || undefined;
      if (!Ctor) {
        this.failed = true;
        return;
      }
      this.ctx = new Ctor();
      this.build();
    } catch {
      this.failed = true;
      this.ctx = null;
    }
  }

  /** ユーザー操作の時に呼ぶ：まだ作っていなければ作り、止まっていれば鳴らし始める。 */
  unlock(): void {
    this.prepare();
    if (this.ctx?.state !== 'suspended') return;
    void this.ctx.resume().catch(() => undefined);
  }

  /** 音楽の音量（環境音・効果音と分ける。0 で切る）。 */
  setMusicVolume(v: number): void {
    this.musicVolume = clamp(Number.isFinite(v) ? v : 0.7, 0, 1);
    this.musicEngine?.setVolume(this.musicVolume);
  }

  /** 音楽を時刻に合わせて進める（毎フレーム）。 */
  /** 主を弔った時の哀歌。 */
  mourn(): void { this.musicEngine?.mourn(); }
  updateMusic(state: MusicState): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicEngine || ctx.state !== 'running') return;
    this.musicEngine.update(state);
  }

  setVolume(master: number): void {
    this.volume = clamp(Number.isFinite(master) ? master : 0.6, 0, 1);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  // ---------------------------------------------------------------------------
  // 初期化

  private build(): void {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;

    // 白色ノイズ（2秒）と褐色ノイズ（4秒）
    this.noiseBuf = ctx.createBuffer(1, sr * 2, sr);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.brownBuf = ctx.createBuffer(1, sr * 4, sr);
    const bd = this.brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bd.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      bd[i] = last * 3.5;
    }

    // マスター：ゲイン → コンプレッサ（リミッタ寄り）→ 出力
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.hearing = ctx.createBiquadFilter();
    this.hearing.type = 'lowpass';
    this.hearing.frequency.value = 21500;
    this.hearing.Q.value = -2;
    this.master.connect(this.hearing);
    this.hearing.connect(comp);
    comp.connect(ctx.destination);

    // 共有リバーブ（生成ノイズのインパルス応答）
    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(3.4, 2.6);
    this.reverbIn = ctx.createGain();
    this.reverbIn.gain.value = 1;
    const revOut = ctx.createGain();
    revOut.gain.value = 0.55;
    this.reverbIn.connect(conv);
    conv.connect(revOut);
    revOut.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    // 地下で風雨がこもっても、室内の木・紙・石の音はこもらせない。
    this.inside = ctx.createGain();
    this.inside.connect(this.master);

    this.ambMuffle = ctx.createBiquadFilter();
    this.ambMuffle.type = 'lowpass';
    this.ambMuffle.frequency.value = 18000;
    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0;
    this.ambBus.connect(this.ambMuffle);
    this.ambMuffle.connect(this.master);
    // 環境音にも少しだけ残響
    const ambSend = ctx.createGain();
    ambSend.gain.value = 0.15;
    this.ambMuffle.connect(ambSend);
    ambSend.connect(this.reverbIn);

    const t = ctx.currentTime;

    // 水：ノイズ → バンドパス → ローパス → パン → ゲイン（風と同じ形。帯域の高さと広さは update で流れの速さから決める）
    const water = this.loopNoise(this.noiseBuf);
    this.waterBand = ctx.createBiquadFilter();
    this.waterBand.type = 'bandpass';
    this.waterBand.frequency.value = 700;
    this.waterBand.Q.value = 0.7;
    this.waterLow = ctx.createBiquadFilter();
    this.waterLow.type = 'lowpass';
    this.waterLow.frequency.value = 3000;
    this.waterPan = ctx.createStereoPanner();
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0;
    water.connect(this.waterBand);
    this.waterBand.connect(this.waterLow);
    this.waterLow.connect(this.waterPan);
    this.waterPan.connect(this.waterGain);
    this.waterGain.connect(this.ambBus);
    water.start(t);

    // 風：ノイズ → バンドパス → ローパス → パン → ゲイン
    const wind = this.loopNoise(this.noiseBuf);
    this.windBand = ctx.createBiquadFilter();
    this.windBand.type = 'bandpass';
    this.windBand.frequency.value = 400;
    this.windBand.Q.value = 0.9;
    this.windLow = ctx.createBiquadFilter();
    this.windLow.type = 'lowpass';
    this.windLow.frequency.value = 1400;
    this.windPan = ctx.createStereoPanner();
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windBand);
    this.windBand.connect(this.windLow);
    this.windLow.connect(this.windPan);
    this.windPan.connect(this.windGain);
    this.windGain.connect(this.ambBus);
    wind.start(t);

    // 合成の雨：粒の音を重ねて作った雨のループ（makeRain）＋低いざわめき。録音（loadRain）が読めるまでと、読めなかった時に鳴らす。
    // 白色ノイズを帯域で切っただけだとシャーという雑音に聞こえたので、一粒ずつの音を重ねて「ぱらぱら」の肌理を出す。
    const rain = this.loopNoise(this.makeRain(6));
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 600;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 8500;
    rainLp.Q.value = 0.5;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(this.rainGain);
    this.rainGain.connect(this.ambBus);
    rain.start(t);
    const rainLow = this.loopNoise(this.brownBuf);
    const rainLowLp = ctx.createBiquadFilter();
    rainLowLp.type = 'lowpass';
    rainLowLp.frequency.value = 500;
    this.rainLowGain = ctx.createGain();
    this.rainLowGain.gain.value = 0;
    rainLow.connect(rainLowLp);
    rainLowLp.connect(this.rainLowGain);
    this.rainLowGain.connect(this.ambBus);
    rainLow.start(t);

    // 夜の重いうねり：150Hz より下の低い音が、息をするように膨らんでは引く。
    // 雑音は混ぜない（マイクに息を吹きかけた音に聞こえた）。音程のある低い音を少しずらして、うなりで揺らす。
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 100;
    this.droneFilter.Q.value = 0.7;
    // 小さなスピーカーでも少し聞こえるよう、なだらかに歪ませて倍音を足す。
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(2.2 * (i / 511.5 - 1));
    shaper.curve = curve;
    const post = ctx.createBiquadFilter();
    post.type = 'lowpass';
    post.frequency.value = 420;
    this.droneSwell = ctx.createGain();
    this.droneSwell.gain.value = 0.2;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    this.droneFilter.connect(shaper);
    shaper.connect(post);
    post.connect(this.droneSwell);
    this.droneSwell.connect(this.droneGain);
    this.droneGain.connect(this.ambBus);
    // D1・D2・A1 と、少しずらした D2 の鋸歯（D は鐘と音楽の主音）。
    const droneVoices: Array<[number, OscillatorType, number, number]> = [
      [36.71, 'sine', 0.7, 0],
      [73.42, 'sine', 0.5, 0],
      [55.0, 'triangle', 0.22, 0],
      [73.42, 'sawtooth', 0.11, -6],
      [73.42, 'sawtooth', 0.11, 6],
      [110.0, 'sawtooth', 0.04, 3],
    ];
    for (const [f, type, g, dt] of droneVoices) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = dt;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og);
      og.connect(this.droneFilter);
      o.start(t);
    }

    this.musicWetMuffle = ctx.createBiquadFilter();
    this.musicWetMuffle.type = 'lowpass';
    this.musicWetMuffle.frequency.value = 18000;
    this.musicWetMuffle.connect(this.reverbIn);
    this.musicEngine = new Music(ctx, this.ambMuffle, this.musicWetMuffle, this.musicVolume);
    // 雨の録音は、音楽のはじめの組を読み終えてから読む（遅い回線で音楽の鳴り始めを遅らせない）。
    void this.musicEngine.firstLoaded.then(() => this.loadRain());
  }

  /**
   * 重いうねりの一息：脅威が弱い時は約 2.5 秒ごとに浅く、夜襲が近い時は約 1.2 秒ごとに深く膨らむ。
   * 間隔は毎回少しずつ変える。返り値は次の一息までの秒。
   */
  private breathe(threat: number): number {
    const t = this.ctx!.currentTime;
    const P = (2.8 - 1.6 * threat) * rand(0.8, 1.2);
    const depth = 0.3 + 0.6 * threat;
    const rise = P * rand(0.5, 0.65);
    const sw = this.droneSwell!.gain, f = this.droneFilter!.frequency;
    sw.cancelScheduledValues(t);
    sw.setValueAtTime(sw.value, t);
    sw.linearRampToValueAtTime(0.15 + depth, t + rise);
    sw.linearRampToValueAtTime(0.15, t + P);
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    f.linearRampToValueAtTime(110 + 90 * depth, t + rise);
    f.linearRampToValueAtTime(100, t + P);
    return P;
  }

  /** 雨の録音を読んで、合成の雨と入れ替える。読めなければ合成のまま。 */
  private async loadRain(): Promise<void> {
    const ctx = this.ctx!;
    try {
      const buf = await ctx.decodeAudioData(await (await fetch(RAIN_URL)).arrayBuffer());
      if (buf.duration < RAIN_LOOP[1]) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // 前後 0.1 秒はループの続きの余白（mp3 の詰め物を避ける。src/assets/ambience/LICENSE.md）。
      src.loopStart = RAIN_LOOP[0];
      src.loopEnd = RAIN_LOOP[1];
      // 足音や仕事の音と重なる一番低い帯域は少し削る。
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = RAIN_REC_HP;
      this.rainRecGain = ctx.createGain();
      this.rainRecGain.gain.value = 0;
      src.connect(hp);
      hp.connect(this.rainRecGain);
      this.rainRecGain.connect(this.ambBus!);
      src.start(ctx.currentTime, RAIN_LOOP[0] + Math.random() * (RAIN_LOOP[1] - RAIN_LOOP[0]));
      this.rainRec = true;
    } catch {
      // 読めなければ合成の雨のまま。
    }
  }

  private loopNoise(buf: AudioBuffer): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    return src;
  }

  /**
   * 雨のループ（ステレオ、seconds 秒で継ぎ目なく巡る）。
   *   柔らかい桃色ノイズの床（遠くの雨の面）＋細かい粒（高く短い、たくさん）＋近くの粒（低め、ごくまばらで控えめ）。
   *   粒の強さは「小さいものほど多い」偏りにし、左右で別々に落とす。
   */
  private makeRain(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const fade = Math.floor(sr * 0.25);
    const buf = ctx.createBuffer(2, len, sr);
    const tmp = new Float32Array(len + fade);
    for (let ch = 0; ch < 2; ch++) {
      // 床：桃色ノイズ（Kellet の近似）。最後の fade 分を先頭に重ねて継ぎ目を消す。
      tmp.fill(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < tmp.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        tmp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.04;
        b6 = w * 0.115926;
      }
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = tmp[i];
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        d[i] = tmp[len + i] * (1 - k) + d[i] * k;
      }
      // 粒：減衰する短い正弦。ループの終わりをはみ出した分は先頭へ回す。
      const drop = (f0: number, tau: number, amp: number, rise: number): void => {
        const at = Math.floor(Math.random() * len);
        const n = Math.floor(tau * sr * 5);
        const atk = Math.max(1, Math.floor(sr * 0.0003));
        // 一粒ごとに exp・sin を毎サンプル呼ぶと、鳴らし始め（クリックした時）に 0.5 秒ほど固まるので、
        // 減衰は掛け算で、上ずらない粒の正弦は漸化式で進める。
        const dec = Math.exp(-1 / (tau * sr));
        const w0 = (2 * Math.PI * f0) / sr;
        const ph0 = Math.random() * Math.PI * 2;
        let e = 1;
        if (rise === 0) {
          const c = 2 * Math.cos(w0);
          let s1 = Math.sin(ph0 - w0), s0 = Math.sin(ph0 - 2 * w0);
          for (let j = 0; j < n; j++) {
            const s = c * s1 - s0;
            s0 = s1;
            s1 = s;
            d[(at + j) % len] += amp * e * (j < atk ? j / atk : 1) * s;
            e *= dec;
          }
          return;
        }
        let ph = ph0;
        for (let j = 0; j < n; j++) {
          // 近くの粒だけ、鳴りながらわずかに上ずる（強くするとピチャピチャと耳に付く）。
          ph += w0 * (1 + rise * (1 - e));
          d[(at + j) % len] += amp * e * (j < atk ? j / atk : 1) * Math.sin(ph);
          e *= dec;
        }
      };
      const fine = Math.floor(seconds * 1600);
      for (let i = 0; i < fine; i++) {
        const u = Math.random();
        drop(Math.exp(rand(Math.log(2400), Math.log(7000))), rand(0.0012, 0.0035), 0.16 * u * u * u, 0);
      }
      const near = Math.floor(seconds * 7);
      for (let i = 0; i < near; i++) {
        const u = Math.random();
        drop(Math.exp(rand(Math.log(900), Math.log(3200))), rand(0.002, 0.005), 0.04 + 0.14 * u * u, rand(0, 0.08));
      }
    }
    // 帯域（600Hz〜8.5kHz）を通した後で、雨の録音と同じバランスにそろえる：前の帯域で切った白色ノイズより
    // 300Hz〜1kHz は 2dB 大きく、1〜3kHz は 6dB・3〜8kHz は 8dB 小さい（足音や戦いの音を埋めないよう、これを超えない）。
    let sum = 0;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) sum += d[i] * d[i];
    }
    const k = 0.29 / Math.sqrt(sum / (2 * len));
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] *= k;
    }
    return buf;
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len;
        // 時間とともに高域が落ちる（簡易ローパス係数を変化させる）
        const k = 0.6 - 0.5 * x;
        lp += k * (Math.random() * 2 - 1 - lp);
        const pre = i < sr * 0.012 ? i / (sr * 0.012) : 1;
        d[i] = lp * Math.pow(1 - x, decay) * pre;
      }
    }
    return buf;
  }

  // ---------------------------------------------------------------------------
  // 環境音

  update(state: AmbientState, dt: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambBus || ctx.state !== 'running') return;
    if (!(dt > 0) || !Number.isFinite(dt)) dt = 0;
    dt = Math.min(dt, 0.25);
    const t = ctx.currentTime;
    const night = clamp(Number(state.night) || 0, 0, 1);
    const threat = clamp(Number(state.threat) || 0, 0, 1);
    const weather = state.weather;

    // 一時停止／屋内。霧の日は音がこもる。
    this.hearing?.frequency.setTargetAtTime(state.earsCovered && !state.paused ? 435 : 21500, t, 0.12);
    this.ambBus.gain.setTargetAtTime(state.paused ? 0 : state.indoors ? 0.45 : 1, t, state.paused ? 0.12 : 0.6);
    const muffle = state.indoors ? 550 : weather === 'fog' ? 2600 : weather === 'snow' ? 6000 : 18000;
    this.ambMuffle!.frequency.setTargetAtTime(muffle, t, 0.8);
    this.musicWetMuffle!.frequency.setTargetAtTime(muffle, t, 0.8);
    this.inside!.gain.setTargetAtTime(state.paused ? 0 : 1 - threat * 0.84, t, 0.14);
    if (state.paused) return;

    // 突風のランダムウォーク
    this.gustTimer -= dt;
    if (this.gustTimer <= 0) {
      this.gustTarget = Math.random() < 0.18 ? rand(0.8, 1.0) : rand(0.15, 0.6);
      this.gustTimer = rand(1.5, 5);
    }
    this.gust += (this.gustTarget - this.gust) * Math.min(1, dt * 0.6);
    // せせらぎの粒：水の音の大きさと高さを、短い間隔で揺らす。
    this.gurgleTimer -= dt;
    if (this.gurgleTimer <= 0) {
      this.gurgleTarget = rand(0.2, 1);
      this.gurgleTimer = rand(0.08, 0.35);
    }
    this.gurgle += (this.gurgleTarget - this.gurgle) * Math.min(1, dt * 6);

    // パラメータ更新は 10Hz 程度で十分
    this.paramTimer -= dt;
    if (this.paramTimer <= 0) {
      this.paramTimer = 0.1;
      const snow = weather === 'snow';
      const storm = weather === 'storm';
      const rain = weather === 'rain';
      const g = this.gust;
      let windBase = 0.05 + 0.06 * night;
      windBase *= state.windMul ?? WIND_WEATHER[weather] ?? 1;
      const windVol = windBase * (0.35 + 0.95 * g);
      this.windGain!.gain.setTargetAtTime(windVol, t, 0.5);
      // 夜は低く冷たく、突風で上ずる。雪はこもる。
      const centre = (snow ? 260 : 330 - 70 * night) + g * (storm ? 700 : 450);
      this.windBand!.frequency.setTargetAtTime(centre, t, 0.4);
      this.windBand!.Q.setTargetAtTime(snow ? 0.6 : 0.8 + 0.8 * night, t, 0.5);
      this.windLow!.frequency.setTargetAtTime(snow ? 700 : 1200 + 900 * g, t, 0.5);
      this.windPan!.pan.setTargetAtTime(Math.sin(t * 0.07) * 0.5, t, 1);

      // 水の音：早瀬は大きく高く荒く、淀みと湖は低く静かなせせらぎ。近づくほど大きい。
      // 大きさは風と同じほどに留め、足音とうめき声を埋めない。
      const wt = state.water, wl = wt?.loud ?? 0, wr = wt?.rush ?? 0, gu = this.gurgle;
      this.waterGain!.gain.setTargetAtTime(wl * WATER_VOL * (0.55 + 0.45 * wr) * (1 - (1 - wr) * 0.35 * (1 - gu)), t, 0.25);
      this.waterBand!.frequency.setTargetAtTime(380 + 1300 * wr + 260 * (gu - 0.5) * (1 - wr), t, 0.15);
      this.waterBand!.Q.setTargetAtTime(1.4 - 0.9 * wr, t, 0.3);
      this.waterLow!.frequency.setTargetAtTime(1600 + 4200 * wr, t, 0.3);
      this.waterPan!.pan.setTargetAtTime((wt?.pan ?? 0) * 0.7, t, 0.4);

      // 雨音は背景で一番大きいが、仕事や戦いの音を埋めない強さに。
      const rainAmt = state.rainAmt ?? (storm ? 1 : rain ? 0.6 : 0);
      // 風が強まると雨脚も少し強まり、音の面がゆっくり揺れる。
      // 録音が読めていれば録音で、読めるまでは合成の雨で鳴らす。
      // 突風でも「雨音の強さ」で決めた大きさは超えない（1 で止める）。
      const rainSway = rainAmt * Math.min(1, 0.85 + 0.3 * g);
      this.rainGain!.gain.setTargetAtTime(this.rainRec ? 0 : rainSway * 0.045, t, 1.5);
      this.rainRecGain?.gain.setTargetAtTime(rainSway * RAIN_REC_GAIN, t, 1.5);
      // 録音には低いざわめきも入っているので、合成の低いざわめきは録音が読めない時だけ鳴らす。
      this.rainLowGain!.gain.setTargetAtTime(this.rainRec ? 0 : rainAmt * 0.05, t, 1.5);

      // 重いうねりは夜に全面に出て、夕暮れはかすかに始まるだけ。昼・夜明けには鳴らさない。30 秒ほどかけて出入りする。
      const dl = state.dayLen, dt0 = state.dayT;
      const dusk = dl != null && dt0 != null ? dt0 >= dl - DUSK_LEAD && dt0 < dl : false;
      const deep = dl != null && dt0 != null ? dt0 >= dl : night > 0.7;
      this.droneGain!.gain.setTargetAtTime(state.calm ? 0 : deep ? 0.25 : dusk ? 0.1 : 0, t, state.calm ? 1.5 : 10);
    }

    this.breathTimer -= dt;
    if (this.breathTimer <= 0) this.breathTimer = this.breathe(threat);
    // 波と虫の静まりは、声が埋まっている間（大きな戦い）も進める。
    this.waves(dt, threat);
    this.dawn = clamp(Number(state.dawn) || 0, 0, 1);
    if (this.activeVoices >= MAX_VOICES) return;
    this.buildings(state, dt, threat);
    // 通りや大聖堂にも雨だれは落ちるが、農地の雲雀は入ってこない。
    if (!state.indoors) this.landAmbience(dt, state.room ? -1 : state.biome ?? -1, night, weather, !!state.winter);

    // 嵐の雷
    if (weather === 'storm') {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = rand(9, 28);
        this.thunder(this.voice(this.ambBus, { volume: rand(0.35, 0.8), pan: rand(-0.7, 0.7) }, 0.35), rand(0.5, 1));
      }
    } else {
      this.thunderTimer = Math.max(this.thunderTimer, rand(4, 10));
    }

    // 昼：ごくまれに遠くの鐘
    if (night < 0.3) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        this.bellTimer = rand(60, 120);
        const v = this.voice(this.ambBus, { volume: 0.11, pan: rand(-0.8, 0.8) }, 0.9, 2600);
        this.bell(v, 0, rand(150, 190), 7, 0.6);
      }
    }

    // 夜：闇からのうめき声。脅威が高いほど頻繁に。声は闇の中にいる本物の亡者の一体から、その方向と遠さで鳴る。
    if (night > 0.45) {
      this.groanTimer -= dt;
      if (this.groanTimer <= 0) {
        const density = 0.25 + threat * 1.2 + (night - 0.45);
        this.groanTimer = rand(7, 18) / density;
        const src = pickGroan(state.groans ?? []);
        if (src && this.activeGroans < MAX_GROANS) {
          // 遠いほど小さく、こもって、響きが多い。
          const far = clamp((src.d - 100) / (GROAN_FAR - 100), 0, 1);
          const v = this.voice(
            this.ambBus,
            { volume: (0.12 + 0.18 * threat) * night * (1 - 0.55 * far), pan: src.pan },
            0.5 + 0.3 * far,
            900 + (1 - far) * 1400,
          );
          this.groan(v, rand(0.85, 1.25), rand(1.6, 3.2));
        }
      }
    }
  }

  private buildings({ room, source, calm }: AmbientState, dt: number, threat: number): void {
    if (room !== this.room) {
      this.room = room;
      this.roomTimer = rand(2.6, 5.8);
    }
    if (source?.kind !== this.source) {
      this.source = source?.kind;
      this.sourceTimer = rand(0.23, 0.73);
    }
    if (calm || threat > 0.54) return;
    if (source && (this.sourceTimer -= dt) <= 0) {
      this.sourceTimer = rand(4.1, 7.3);
      this.detail(source.kind, source.pan, source.volume, 0.21);
      this.roomTimer = Math.max(this.roomTimer, 1.7);
    } else if (room && (this.roomTimer -= dt) <= 0) {
      this.roomTimer = rand(8.4, 18.2);
      this.detail(room, rand(-0.78, 0.78), rand(0.075, 0.12), 0.09 + reflection[room]);
    }
  }

  private detail(kind: Room | Source, pan: number, volume: number, echo: number): void {
    const v = this.voice(this.inside!, { pan, volume }, echo);
    buildingSound(kind, p => this.noise(v, p, p.dur >= 0.17), p => this.tone(v, p));
  }

  /** 鳥と虫の波を進め、脅威で虫を黙らせる。 */
  private waves(dt: number, threat: number): void {
    this.birdWave -= dt;
    if (this.birdWave <= 0) { this.birdOn = !this.birdOn; this.birdWave = this.birdOn ? rand(20, 60) : rand(10, 40); }
    this.bugWave -= dt;
    if (this.bugWave <= 0) { this.bugOn = !this.bugOn; this.bugWave = this.bugOn ? rand(20, 60) : rand(10, 40); }
    const target = threat <= 0.4 ? 1 : threat >= 0.8 ? 0 : 1 - (threat - 0.4) / 0.4;
    this.bugHush += (target - this.bugHush) * Math.min(1, dt * 0.8);
    if (this.bugHush < 0.02) this.bugHush = 0;
  }

  /** 鳥が鳴くか。夜明けの合唱の間は波に関わらず鳴き、間隔を詰める。黙っている間は短く待って見直す。 */
  private birdSings(interval: number): boolean {
    if (this.dawn > 0) { this.landTimer = interval / (1 + 3 * this.dawn); return true; }
    if (!this.birdOn) { this.landTimer = rand(1, 3); return false; }
    this.landTimer = interval;
    return true;
  }

  /** 虫が鳴くか。黙る波の間はまばらに（2 割ほど）、脅威が強いほど鳴かない。 */
  private bugSings(): boolean {
    return Math.random() < this.bugHush * (this.bugOn ? 1 : 0.2);
  }

  /**
   * 土地と天候の環境音。短い音を間をあけて鳴らす。
   *   沼：蛙の声・泡・夜の虫　森：鳥（昼）・梟（夜）・葉擦れ　荒野：燠の爆ぜる音・乾いた低い風
   *   高地：岩笛のような風・遠い落石　古戦場：錆びた金属の触れ合う音・鴉　農地：雲雀（昼）・こおろぎ（夜）
   *   霧：滴の音　雨：軒の滴
   * 鳥と虫は波をつけ、夜明けは鳥が賑やかに、脅威が強いと虫が黙る（waves）。
   */
  private landAmbience(dt: number, biome: number, night: number, weather: Weather, winter: boolean): void {
    const wet = weather === 'rain' || weather === 'storm';
    const amb = this.ambBus!;
    this.landTimer -= dt;
    this.land2Timer -= dt;
    this.dripTimer -= dt;
    // 霧と雨の滴（どの土地でも）。
    if ((weather === 'fog' || wet) && this.dripTimer <= 0) {
      this.dripTimer = rand(0.6, weather === 'fog' ? 2.4 : 1.2);
      const v = this.voice(amb, { volume: rand(0.04, 0.09), pan: rand(-0.9, 0.9) }, 0.4);
      const f = rand(1400, 2600);
      this.tone(v, { type: 'sine', f0: f, f1: f * 0.55, dur: 0.07, gain: 0.5, attack: 0.002 });
    }
    if (this.landTimer > 0 && this.land2Timer > 0) return;
    const day = night < 0.4;
    const quiet = wet ? 0.5 : 1;
    if (this.landTimer <= 0) {
      switch (biome) {
        case 2: { // 沼：蛙
          this.landTimer = rand(1.5, 4.5) / (night > 0.4 ? 1.6 : 1);
          const v = this.voice(amb, { volume: rand(0.06, 0.12) * quiet, pan: rand(-1, 1) }, 0.3, 1800);
          const f = rand(110, 190), n = 2 + Math.floor(rand(0, 3));
          for (let i = 0; i < n; i++) this.tone(v, { start: i * 0.13, type: 'square', f0: f, f1: f * 0.8, dur: 0.09, gain: 0.35, attack: 0.005 });
          break;
        }
        case 1: { // 森：鳥（昼）・梟（夜）
          if (day && !winter) {
            if (!this.birdSings(rand(2, 6))) break;
            const v = this.voice(amb, { volume: rand(0.04, 0.08) * quiet, pan: rand(-1, 1) }, 0.5);
            const f = rand(2600, 3800), n = 2 + Math.floor(rand(0, 4));
            for (let i = 0; i < n; i++) this.tone(v, { start: i * rand(0.09, 0.16), type: 'sine', f0: f * rand(0.9, 1.1), f1: f * rand(1.15, 1.4), dur: 0.07, gain: 0.4, attack: 0.004 });
          } else if (!day) {
            this.landTimer = rand(9, 20);
            const v = this.voice(amb, { volume: 0.07, pan: rand(-1, 1) }, 0.7, 1200);
            this.tone(v, { type: 'sine', f0: 390, f1: 360, dur: 0.35, gain: 0.5, attack: 0.05 });
            this.tone(v, { start: 0.55, type: 'sine', f0: 380, f1: 330, dur: 0.6, gain: 0.45, attack: 0.06, vibrato: [5, 6] });
          } else this.landTimer = rand(4, 8);
          break;
        }
        case 3: { // 灰の荒野：燠の爆ぜる音
          this.landTimer = rand(0.8, 2.5);
          const v = this.voice(amb, { volume: rand(0.03, 0.07), pan: rand(-0.9, 0.9) }, 0.2);
          for (let i = 0; i < 1 + Math.floor(rand(0, 3)); i++) this.noise(v, { start: i * rand(0.04, 0.12), dur: 0.02, type: 'highpass', f0: rand(2500, 5000), q: 0.7, gain: 0.5, attack: 0.001 });
          break;
        }
        case 4: { // 高地：岩笛のような風
          this.landTimer = rand(5, 12);
          const v = this.voice(amb, { volume: (0.04 + 0.05 * this.gust) * (winter ? 1.4 : 1), pan: rand(-1, 1) }, 0.6);
          const f = rand(700, 1100);
          this.noise(v, { dur: rand(1.8, 3.5), type: 'bandpass', f0: f, f1: f * rand(1.2, 1.5), f2: f * 0.9, q: 18, gain: 0.6, attack: 0.8 });
          break;
        }
        case 5: { // 古戦場：錆びた金属が触れ合う音
          this.landTimer = rand(4, 10);
          const v = this.voice(amb, { volume: rand(0.03, 0.06), pan: rand(-1, 1) }, 0.6, 5000);
          this.clang(v, 0, rand(900, 1500), 0.9, 0.25);
          if (Math.random() < 0.5) this.clang(v, rand(0.15, 0.4), rand(1200, 1800), 0.6, 0.15);
          break;
        }
        case 0: { // 農地：雲雀（昼）・こおろぎ（夜）
          if (day && !winter) {
            if (!this.birdSings(rand(4, 9))) break;
            const v = this.voice(amb, { volume: rand(0.03, 0.05) * quiet, pan: rand(-1, 1) }, 0.6);
            const f = rand(3200, 4200);
            for (let i = 0; i < 6; i++) this.tone(v, { start: i * 0.07, type: 'sine', f0: f * rand(0.85, 1.15), f1: f * rand(0.9, 1.3), dur: 0.05, gain: 0.35, attack: 0.003 });
          } else if (!day && !winter) {
            this.landTimer = rand(0.8, 2);
            if (!this.bugSings()) break;
            const v = this.voice(amb, { volume: rand(0.025, 0.045), pan: rand(-1, 1) }, 0.3);
            for (let i = 0; i < 3; i++) this.tone(v, { start: i * 0.06, type: 'sine', f0: 4400, dur: 0.035, gain: 0.4, attack: 0.002 });
          } else this.landTimer = rand(4, 8);
          break;
        }
        default:
          this.landTimer = rand(4, 8);
      }
    }
    if (this.land2Timer <= 0) {
      this.land2Timer = rand(6, 16);
      if (biome === 2) {
        // 沼の泡と、夜の虫の羽音。
        const v = this.voice(amb, { volume: 0.05, pan: rand(-1, 1) }, 0.3, 900);
        this.tone(v, { type: 'sine', f0: rand(70, 110), f1: rand(160, 220), dur: 0.12, gain: 0.5, attack: 0.01 });
        if (night > 0.4 && this.bugSings()) this.noise(v, { start: 0.2, dur: rand(1.5, 3), type: 'bandpass', f0: rand(3800, 5200), q: 12, gain: 0.25, attack: 0.6 });
      } else if (biome === 1 && this.gust > 0.5) {
        // 森の葉擦れ。
        const v = this.voice(amb, { volume: 0.06 * this.gust, pan: rand(-1, 1) }, 0.3);
        this.noise(v, { dur: rand(1.2, 2.4), type: 'highpass', f0: 2600, q: 0.5, gain: 0.5, attack: 0.5 });
      } else if (biome === 3) {
        // 乾いた低い風。
        const v = this.voice(amb, { volume: 0.06, pan: rand(-1, 1) }, 0.4);
        this.noise(v, { dur: rand(2, 4), type: 'lowpass', f0: 220, f1: 380, f2: 200, q: 0.8, gain: 0.6, attack: 1, brown: true });
      } else if (biome === 4 && Math.random() < 0.3) {
        // 遠い落石。
        const v = this.voice(amb, { volume: 0.05, pan: rand(-1, 1) }, 0.8, 1400);
        for (let i = 0; i < 4; i++) this.noise(v, { start: i * rand(0.08, 0.2), dur: 0.12, type: 'lowpass', f0: rand(400, 900), q: 1, gain: 0.5, attack: 0.004 });
      } else if (biome === 5 || (biome === 0 && day && Math.random() < 0.3)) {
        // 鴉。
        const v = this.voice(amb, { volume: rand(0.04, 0.07), pan: rand(-1, 1) }, 0.6, 3000);
        for (let i = 0; i < 2 + Math.floor(rand(0, 2)); i++) {
          this.noise(v, { start: i * 0.32, dur: 0.22, type: 'bandpass', f0: rand(900, 1200), f1: rand(700, 900), q: 6, gain: 0.6, attack: 0.02 });
          this.tone(v, { start: i * 0.32, type: 'sawtooth', f0: rand(420, 520), f1: rand(330, 400), dur: 0.2, gain: 0.12, attack: 0.02 });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 効果音

  /** 近づいてくる亡者の一体ごとの、次の足音までの秒。 */
  private stepTimers = new Map<number, number>();

  /** 近づいてくる亡者の足音（sources.ts の approachers）。一体ごとに、種類の歩みの拍子で鳴らす。 */
  updateSteps(list: readonly Approacher[], dt: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    dt = Math.min(dt, 0.25);
    const next = new Map<number, number>();
    for (const a of list) {
      let t = this.stepTimers.get(a.id) ?? rand(0, a.every * 0.5); // 聞こえ始めは拍子の途中から
      t -= dt;
      if (t <= 0) {
        this.play(a.sound, { volume: a.volume, pan: a.pan, distance: a.d });
        t += a.every * rand(0.85, 1.15);
      }
      next.set(a.id, t);
    }
    this.stepTimers = next;
  }

  play(name: SfxName, opts?: PlayOpts): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== 'running') return;
    try {
      this.playInner(name, opts ?? {});
    } catch {
      // 音のせいでゲームを止めない
    }
  }

  private playInner(name: SfxName, opts: PlayOpts): void {
    if (this.activeVoices >= MAX_VOICES) return;
    const dist = opts.distance ?? 0;
    let att = 1;
    // 鳴り続ける鐘の音だけは、町の外の遠くまで届く（起きる前に気づける印）。ほかの音は 600 で消える。
    const far = name === 'great_bell' ? 1100 : 600;
    if (dist > 60) att = dist >= far ? 0 : Math.pow((far - dist) / (far - 60), name === 'great_bell' ? 1.2 : 2);
    const vol = clamp(opts.volume ?? 1, 0, 2) * att;
    if (vol <= 0.001) return;
    // 遠いほどこもらせ、残響を増やす
    const farness = clamp((dist - 60) / 540, 0, 1);
    const lp = dist > 60 ? 16000 * Math.pow(0.12, farness) : 0;
    const o: PlayOpts = { volume: vol, pan: opts.pan };
    const r = rand(0.94, 1.06); // 毎回わずかに音程を変える
    const bus = this.sfxBus!;
    const wall = this.room && !name.startsWith('ui_') ? reflection[this.room] : 0;
    const rv = (x: number): number => Math.min(1, x + farness * 0.5 + (1 - x) * wall);

    switch (name) {
      case 'swing': {
        const v = this.voice(bus, o, rv(0.08), lp);
        const d = rand(0.18, 0.26);
        this.noise(v, { dur: d, type: 'bandpass', f0: 500 * r, f1: 2600 * r, f2: 700 * r, q: 1.4, gain: 0.55, attack: d * 0.45 });
        this.noise(v, { dur: d, type: 'lowpass', f0: 300, f1: 600, q: 0.7, gain: 0.25, attack: d * 0.5 });
        break;
      }
      case 'two_hand': {
        // 斧の空振り。刃の広い腹が風を押した直後、薄い縁だけが鳴る。
        const v = this.voice(bus, o, rv(0.11), lp);
        this.noise(v, { type: 'lowpass', f0: 240*r, f1: 770*r, f2: 195, q: 0.91, dur: 0.34, attack: 0.109, gain: 0.72 });
        this.noise(v, { type: 'bandpass', start: 0.024, f0: 490*r, f1: 1630*r, f2: 482, q: 1.65, dur: 0.29, gain: 0.4, attack: 0.105 });
        this.tone(v, { type: 'sine', f0: 548*r, f1: 357*r, dur: 0.22, attack: 0.1, gain: 0.035 });
        break;
      }
      case 'shaft': {
        // 柄が手袋を滑る擦れと、穂先を通る短い風。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { type: 'bandpass', f0: 780*r, f1: 381*r, q: 1.25, dur: 0.079, gain: 0.34, attack: 0.008 });
        this.noise(v, { type: 'bandpass', f0: 1505*r, f1: 3920*r, f2: 1102*r, start: 0.035, q: 2.8, dur: 0.16, gain: 0.41, attack: 0.033 });
        this.tone(v, { type: 'triangle', f0: 318*r, f1: 229*r, dur: 0.082, gain: 0.09, attack: 0.009 });
        break;
      }
      case 'maul': {
        const v = this.voice(bus, o, rv(0.09), lp);
        this.noise(v, { type: 'bandpass', f0: 327*r, f1: 1150*r, f2: 299, q: 1.1, dur: 0.27, gain: 0.5, attack: 0.096 });
        this.tone(v, { type: 'sine', f0: 141*r, f1: 54*r, start: 0.066, dur: 0.21, gain: 0.238, attack: 0.048 });
        this.noise(v, { type: 'lowpass', f0: 958, f1: 371, q: 0.89, start: 0.093, dur: 0.123, gain: 0.33, attack: 0.014 });
        break;
      }
      case 'wood_bend': {
        const v = this.voice(bus, o, rv(0.07), lp);
        this.noise(v, { type: 'bandpass', f0: 940*r, f1: 3100*r, q: 2.7, dur: 0.098, gain: 0.234, attack: 0.058 });
        for (const start of [0,0.047]) this.tone(v, { type: 'triangle', start, f0: (273+start*810)*r, f1: (297+start*1270)*r, dur: 0.052, gain: 0.039, attack: 0.016 });
        break;
      }
      case 'bow_heavy': {
        const v = this.voice(bus, o, rv(0.12), lp);
        this.tone(v, { type: 'triangle', f0: 175*r, f1: 91*r, dur: 0.21, gain: 0.52, attack: 0.003 });
        this.tone(v, { type: 'sine', start: 0.019, f0: 416*r, f1: 240*r, dur: 0.145, gain: 0.12, attack: 0.014 });
        this.noise(v, { type: 'bandpass', f0: 3100*r, f1: 1700*r, f2: 410, q: 2.1, dur: 0.36, attack: 0.068, gain: 0.39 });
        break;
      }
      case 'staff_light': {
        const v = this.voice(bus, o, rv(0.21), lp);
        this.noise(v, { type: 'bandpass', f0: 481*r, f1: 1560*r, f2: 398, q: 1.9, dur: 0.25, attack: 0.039, gain: 0.47 });
        this.clang(v,0,446*r,0.41,0.068);
        this.noise(v, { type: 'highpass', f0: 1765*r, f1: 4127*r, q: 0.93, dur: 0.39, attack: 0.066, gain: 0.061 });
        break;
      }
      case 'pole_drop': {
        const v = this.voice(bus, o, rv(0.17), lp);
        this.tone(v, { type: 'triangle', f0: 205*r, f1: 65, dur: 0.28, gain: 0.396, attack: 0.004 });
        this.noise(v, { type: 'lowpass', f0: 1425*r, f1: 204, q: 1, dur: 0.22, attack: 0.003, gain: 0.57 });
        for (const start of [0.05,0.092,0.17]) this.noise(v, { type: 'bandpass', start, f0: rand(741,1690), f1: 394, q: 2, dur: 0.076, attack: 0.003, gain: 0.27 });
        break;
      }
      case 'pendant': {
        const v = this.voice(bus, o, rv(0.24), lp);
        for (const start of [0,0.041,0.138,0.17]) this.clang(v, start, rand(620,1010), 0.122, 0.143);
        this.noise(v, { type: 'bandpass', start: 0.05, f0: 261*r, f1: 910*r, f2: 129, q: 2, dur: 0.34, gain: 0.42, attack: 0.096 });
        break;
      }
      case 'hilt': {
        const v = this.voice(bus, o, rv(0.11), lp);
        this.clang(v, 0.015, 794*r, 0.139, 0.165);
        this.noise(v, { type: 'bandpass', f0: 1683*r, f1: 581*r, q: 1.4, dur: 0.11, attack: 0.011, gain: 0.53 });
        break;
      }
      case 'bow': {
        // 弦の鳴り（短く低い弾き）と、矢が風を切る音。
        const v = this.voice(bus, o, rv(0.1), lp);
        this.noise(v,{type:'bandpass',f0:1610*r,f1:785*r,q:1.96,dur:0.065,attack:0.003,gain:0.42});
        this.tone(v, { type: 'triangle', f0: 190 * r, f1: 120 * r, dur: 0.14, gain: 0.45, attack: 0.002 });
        this.noise(v, { start: 0.02, dur: 0.22, type: 'bandpass', f0: 2400 * r, f1: 900 * r, q: 2.2, gain: 0.3, attack: 0.04 });
        break;
      }
      case 'wisp_cast': {
        // 遠くへ逃げても回り込む。声を絞る息が、少し遅れて細く持ち上がる。
        const v = this.voice(bus, o, rv(0.39), lp);
        this.noise(v, { type: 'bandpass', f0: 948, f1: 1903, f2: 673, q: 2.13, dur: 0.58, attack: 0.048, gain: 0.98 });
        this.tone(v, { type: 'sine', f0: 385 * r, f1: 483 * r, dur: 0.67, gain: 0.12, attack: 0.092, vibrato: [5.7, 14] });
        this.tone(v, { type: 'triangle', f0: 346 * r, f1: 587 * r, start: 0.047, dur: 0.49, gain: 0.061, attack: 0.097, vibrato: [4.22, 7] });
        break;
      }
      case 'lamp_spit': {
        // 灯りの粒を弾き飛ばす。一斉に離れた後にだけ、灯心をこする音が残る。
        const v = this.voice(bus, o, rv(0.29), lp);
        this.noise(v, { type: 'bandpass', f0: 370, f1: 2330, q: 0.9, dur: 0.26, gain: 0.58, attack: 0.027 });
        for (const f of [1190, 1852, 1998, 3116]) {
          this.tone(v, { type: 'sine', f0: f * r, f1: f * r * 1.06, dur: 0.22 + 225 / f, gain: 159 / f, attack: 0.006 });
        }
        this.noise(v, { type: 'highpass', start: 0.118, f0: 4170, f1: 2757, q: 0.85, dur: 0.17, gain: 0.22, attack: 0.042 });
        break;
      }
      case 'throat_spray': {
        const v = this.voice(bus, o, rv(0.16), lp);
        this.noise(v, { type: 'bandpass', f0: 216, f1: 1080, f2: 420, q: 1.25, dur: 0.36, gain: 0.98, attack: 0.035 });
        this.tone(v, { type: 'triangle', f0: 165 * r, f1: 68, dur: 0.28, gain: 0.29, attack: 0.019 });
        for (const start of [0.057, 0.12, 0.14, 0.21]) {
          this.noise(v, { start, type: 'bandpass', f0: rand(1730, 2940), f1: 456, q: 1.57, dur: 0.095, gain: 0.75, attack: 0.009 });
          this.tone(v, { type: 'sine', start, f0: rand(165, 220), f1: rand(337, 502), dur: 0.051, gain: 0.128, attack: 0.014 });
        }
        break;
      }
      case 'drowned_breath': {
        // 水底で何人もの口が開く。低い帯とは別の速さで喉の震えを広げる。
        const v = this.voice(bus, o, rv(0.46), lp);
        for (const f of [155, 168, 189]) {
          this.tone(v, { type: 'triangle', f0: f * r, f1: (f - 30) * r, dur: 0.72, gain: 0.128, attack: 0.053, vibrato: [f / 28, 6] });
        }
        this.noise(v, { type: 'bandpass', f0: 340, f1: 980, f2: 180, q: 1.46, gain: 0.93, dur: 0.78, attack: 0.1 });
        this.noise(v, { type: 'bandpass', f0: 1240, f1: 264, q: 2.5, gain: 0.78, dur: 0.44, attack: 0.026 });
        break;
      }
      case 'sheep_bell': {
        // 殻を踏み抜いた底で一対の小鈴。鎌の折り畳みが解け、泥が跳ねる。
        const v = this.voice(bus, o, rv(0.12), lp);
        this.noise(v, { type: 'bandpass', f0: 910*r, f1: 277*r, q: 1.5, dur: 0.095, gain: 0.62, attack: 0.004 });
        this.clang(v, 0.012, 878*r, 0.366, 0.143);
        this.clang(v, 0.098, 1046*r, 0.217, 0.108);
        this.noise(v, { type: 'bandpass', start: 0.066, f0: 204*r, f1: 945*r, q: 2.4, dur: 0.184, gain: 0.6, attack: 0.084 });
        break;
      }
      case 'brood_bite': {
        const v = this.voice(bus, o, rv(0.1), lp);
        for (const t of [0, 0.027]) {
          this.noise(v, { type: 'bandpass', start: t, f0: 3130*r, f1: 1476*r, q: 1.6, dur: 0.059, gain: 0.57, attack: 0.002 });
          this.tone(v, { type: 'triangle', start: t, f0: 518*r, f1: 171*r, dur: 0.049, gain: 0.19, attack: 0.001 });
        }
        this.tone(v, { type: 'sine', start: 0.027, f0: 158*r, f1: 62*r, dur: 0.145, gain: 0.33, attack: 0.007 });
        this.noise(v, { type: 'lowpass', start: 0.025, f0: 788*r, f1: 273*r, q: 2.4, dur: 0.173, gain: 0.52, attack: 0.017 });
        break;
      }
      case 'blood_clot': {
        // 着弾の裏で一度脈打ち、空気を吸い込む。返る刃の直前だけ音を切って間を置く。
        const v = this.voice(bus, o, rv(0.09), lp);
        this.tone(v, { type: 'sine', start: 0.061, f0: 164*r, f1: 63*r, dur: 0.136, gain: 0.41, attack: 0.014 });
        this.noise(v, { type: 'lowpass', start: 0.041, f0: 851*r, f1: 280*r, q: 1.8, dur: 0.11, gain: 0.43, attack: 0.011 });
        this.noise(v, { type: 'bandpass', start: 0.073, f0: 433*r, f1: 2275*r, q: 2.2, dur: 0.251, gain: 0.44, attack: 0.177 });
        break;
      }
      case 'blood_edge': {
        // 引き絞る水滴が切れて、刃の擦れる音が手元に戻る。鐘の光線と同じ余韻にしない。
        const v = this.voice(bus, o, rv(0.095), lp);
        this.noise(v, { type: 'bandpass', f0: 447*r, f1: 1250*r, q: 2.7, dur: 0.079, gain: 0.46, attack: 0.019 });
        this.tone(v, { type: 'sine', f0: 281*r, f1: 98*r, dur: 0.096, gain: 0.16, attack: 0.006 });
        this.noise(v, { type: 'bandpass', start: 0.021, f0: 3000*r, f1: 4930*r, f2: 921*r, q: 1.58, dur: 0.142, gain: 0.51, attack: 0.023 });
        this.clang(v, 0.052, 1417*r, 0.135, 0.096);
        break;
      }
      case 'sliding_cut': {
        // 足が地を擦る短い音。その上を細い刃の風が追い越す。
        const v = this.voice(bus, o, rv(0.055), lp);
        this.noise(v, { type: 'bandpass', f0: 755*r, f1: 241, q: 0.92, dur: 0.17, gain: 0.44, attack: 0.009 });
        this.noise(v, { type: 'bandpass', start: 0.019, f0: 1460*r, f1: 4500*r, f2: 1350*r, q: 2.1, dur: 0.158, gain: 0.53, attack: 0.047 });
        this.tone(v, { type: 'sine', start: 0.041, f0: 1002*r, f1: 498*r, dur: 0.088, gain: 0.054, attack: 0.012 });
        break;
      }
      case 'shield_drive': {
        // 革帯が張る。盾の縁が撞着し、中央の板が一度だけ共鳴する。
        const v = this.voice(bus, o, rv(0.18), lp);
        this.noise(v, { type: 'bandpass', f0: 1810*r, f1: 540*r, q: 1.25, dur: 0.121, gain: 0.65, attack: 0.002 });
        this.clang(v, 0.006, 553*r, 0.109, 0.234);
        this.noise(v, { type: 'lowpass', f0: 420*r, f1: 130, q: 0.81, dur: 0.222, gain: 0.62, attack: 0.023 });
        this.tone(v, { type: 'triangle', start: 0.025, f0: 173*r, f1: 111*r, dur: 0.127, gain: 0.38, attack: 0.005 });
        break;
      }
      case 'pulse_draw': {
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { type: 'bandpass', f0: 301*r, f1: 1230*r, q: 2.8, dur: 0.172, gain: 0.4, attack: 0.1 });
        this.tone(v, { type: 'sine', start: 0.109, f0: 144*r, f1: 99, dur: 0.11, gain: 0.31, attack: 0.006 });
        break;
      }
      case 'hit_mail': {
        const v = this.voice(bus, o, rv(0.13), lp);
        this.noise(v, { type: 'highpass', f0: 2254*r, f1: 913*r, q: 0.8, dur: 0.053, gain: 0.28, attack: 0.002 });
        this.clang(v, 0, rand(415,665), 0.155, 0.208);
        this.tone(v, { type: 'triangle', f0: 214*r, f1: 128, dur: 0.14, gain: 0.32, attack: 0.002 });
        break;
      }
      case 'hit_wood': {
        const v = this.voice(bus, o, rv(0.07), lp);
        this.tone(v, { type: 'triangle', f0: 236*r, f1: 148*r, dur: 0.134, gain: 0.51, attack: 0.002 });
        for (let i=0;i<3;i++) this.noise(v, { type: 'bandpass', start: i * 0.014, f0: 855*r+i*635, f1: 590*r, q: 3.8, dur: 0.08-i*0.009, gain: 0.74-i*0.14, attack: 0.001 });
        break;
      }
      case 'hit_spirit': {
        const v = this.voice(bus, o, rv(0.27), lp);
        this.noise(v, { type: 'bandpass', f0: 2125*r, f1: 610*r, f2: 143*r, q: 1.6, dur: 0.23, gain: 0.54, attack: 0.005 });
        this.tone(v, { type: 'sine', f0: 555*r, f1: 166*r, dur: 0.158, gain: 0.127, attack: 0.007 });
        break;
      }
      case 'hit_edge': {
        const v = this.voice(bus, o, rv(0.12), lp);
        // 切っ先、肉、引き抜き。刃の入る深さによって、どの音が後まで残るかを変える。
        const deep = Math.random(), d = 0.022 + deep * 0.042;
        this.noise(v, { type: 'bandpass', f0: 3730*r, f1: 471*r, q: 1.32, dur: 0.087+deep*0.04, gain: 0.64-deep*0.21, attack: 0.002 });
        this.noise(v, { type: 'lowpass', start: 0.007, f0: 1850*r, f1: 243*r, q: 1, dur: 0.146, gain: 0.43+deep*0.26, attack: 0.011 });
        this.tone(v, { type: 'sine', f0: 154*r, f1: 55*r, dur: 0.148, gain: 0.33+deep*0.15, attack: 0.004 });
        this.noise(v, { type: 'bandpass', start: d, f0: 721*r, f1: 3100*r, f2: 1520*r, q: 1.8, dur: 0.114+deep*0.056, gain: 0.41, attack: 0.021 });
        if (deep < 0.44) this.clang(v, d, rand(875,1438), 0.142, 0.051);
        break;
      }
      case 'hit_point': {
        const v = this.voice(bus, o, rv(0.078), lp);
        this.noise(v, { type: 'bandpass', f0: 2175*r, f1: 218*r, dur: 0.056, q: 1.5, gain: 0.97, attack: 0.002 });
        this.tone(v, { type: 'triangle', start: 0.004, f0: 318*r, f1: 87*r, dur: 0.076, gain: 0.46, attack: 0.003 });
        this.noise(v, { type: 'bandpass', start: 0.026, f0: 593*r, f1: 381*r, dur: 0.11, q: 2.4, gain: 0.38, attack: 0.012 });
        break;
      }
      case 'cast_off': {
        const v = this.voice(bus,o,rv(0.14),lp);
        this.noise(v,{type:'bandpass',f0:618*r,f1:1810*r,dur:0.16,q:0.98,gain:0.94,attack:0.025});
        this.noise(v,{type:'bandpass',start:0.117,f0:940*r,f1:156*r,dur:0.224,q:1.2,gain:1.39,attack:0.015});
        for (const start of [0.12,0.187,0.229,0.26]) this.noise(v,{type:'highpass',start,f0:3108*r,dur:0.04,q:1.1,gain:0.081,attack:0.001});
        break;
      }
      case 'ankle_iron': {
        const v = this.voice(bus,o,rv(0.24),lp);
        for (const [start,pitch,gain] of [[0,570,0.07],[0.044,864,0.052],[0.102,612,0.065],[0.134,818,0.04],[0.176,441,0.16]]) {
          this.clang(v,start,pitch*r,0.085,gain);
          this.noise(v,{type:'bandpass',start,f0:2800*r,f1:870*r,q:1.86,dur:0.081,gain:4*gain,attack:0.003});
        }
        this.tone(v,{type:'triangle',start:0.17,f0:207*r,f1:72*r,dur:0.14,gain:0.43,attack:0.007});
        break;
      }
      case 'last_breath': case 'draw_breath': {
        const v = this.voice(bus,o,rv(0.28),lp), take = name === 'draw_breath';
        this.noise(v,{ type:'bandpass', f0:(take?418:1660)*r, f1:(take?1510:407)*r, dur:0.45, q:2.6, gain:1.34, attack:take?0.19:0.034 });
        this.noise(v,{ type:'bandpass', f0:2360*r, f1:(take?3456:690)*r, dur:0.46, q:2.5, gain:0.58, attack:0.12 });
        if (take) this.clang(v,0.205,989*r,0.19,0.084);
        else for (const start of [0,0.08]) this.noise(v,{type:'bandpass',f0:3700*r,f1:590*r,start,dur:0.058,q:3,gain:1,attack:0.001});
        break;
      }
      case 'side_drum': {
        const v = this.voice(bus,o,rv(0.19),lp);
        for (const [start,gain] of [[0,0.61],[0.062,0.28],[0.154,1]]) {
          this.noise(v,{ type:'highpass', start, f0:520*r, f1:2206*r, q:0.75, dur:0.143, gain:0.32*gain, attack:0.002 });
          this.noise(v,{ type:'bandpass', start, f0:1980*r, f1:640*r, dur:0.168, q:0.9, gain:1.17*gain, attack:0.003 });
          this.tone(v,{ type:'sine', start, f0:210*r, f1:111*r, dur:0.148, gain:0.82*gain, attack:0.002 });
        }
        break;
      }
      case 'oil_flash': {
        // 灯心がくすぶる音より速く、樽ほど重くない。破片の音は壺が割れた時にだけ重なる。
        const v = this.voice(bus, o, rv(0.13), lp);
        this.noise(v, { type: 'bandpass', f0: 1800 * r, f1: 310 * r, f2: 154, dur: 0.34, q: 0.57, gain: 1.21, attack: 0.021 });
        this.noise(v, { type: 'lowpass', f0: 185 * r, f1: 660, f2: 120, dur: 0.395, q: 0.9, brown: true, gain: 0.83, attack: 0.05 });
        this.tone(v, { type: 'sine', f0: 114 * r, f1: 41, start: 0.033, dur: 0.234, gain: 0.51, attack: 0.024 });
        for (let i = 0; i < 5; i++) {
          this.noise(v, { type: 'bandpass', start: 0.082 + i * 0.043 + rand(0, 0.03), dur: 0.038,
            f0: rand(1800, 4700), f1: 630, q: 2.1, gain: 0.29 - i * 0.04, attack: 0.003 });
        }
        break;
      }
      case 'spilt_lamp': {
        const v = this.voice(bus,o,rv(0.13),lp);
        this.noise(v, { type:'bandpass',f0:570*r,f1:4840*r,dur:0.245,q:1.2,gain:0.81,attack:0.02 });
        this.noise(v, { type:'bandpass',f0:848*r,f1:217*r,dur:0.181,q:1.4,gain:0.98,attack:0.02 });
        this.clang(v,0.196,813*r,0.25,0.19);
        this.clang(v,0.261,897*r,0.14,0.093);
        break;
      }
      case 'taut_wire': {
        const v = this.voice(bus, o, rv(0.31), lp);
        this.noise(v, { type: 'bandpass', f0: 1190*r, f1: 4530*r, dur: 0.108, q: 2.3, gain: 0.53, attack: 0.028 });
        for (const [f,k] of [[384,0.43],[771,0.21],[1577,0.19],[1998,0.11],[2910,0.09]]) {
          this.tone(v, { type:'sine', f0:f*1.18*r, f1:f*r, start:0.025, gain:k, attack:0.002, dur:0.51-k*0.39 });
        }
        break;
      }
      case 'haft_end': {
        const v = this.voice(bus, o, rv(0.07), lp);
        this.noise(v, { type: 'bandpass', f0: 1600*r, f1: 690*r, q: 1.4, dur: 0.128, gain: 0.71, attack: 0.022 });
        this.tone(v, { type: 'triangle', f0: 398*r, f1: 180*r, start: 0.018, dur: 0.073, gain: 0.58, attack: 0.003 });
        this.clang(v, 0.026, 749*r, 0.183, 0.24);
        this.tone(v, { type: 'sine', f0: 157*r, f1: 59*r, start: 0.027, dur: 0.122, gain: 0.66, attack: 0.003 });
        break;
      }
      case 'shaft_echo': {
        // 実際の柄の音にわずかに遅れて、風を切る音が離れていく。
        const v = this.voice(bus, o, rv(0.25), lp);
        this.noise(v, { type: 'bandpass', f0: 434*r, f1: 2460*r, q: 2.1, dur: 0.23, gain: 0.96, attack: 0.078 });
        this.noise(v, { type: 'bandpass', f0: 3923*r, f1: 816*r, q: 7.2, start: 0.071, dur: 0.26, gain: 0.76, attack: 0.052 });
        this.tone(v, { type: 'sine', f0: 770*r, f1: 200, start: 0.06, dur: 0.233, gain: 0.18, attack: 0.07 });
        break;
      }
      case 'tune_bell': {
        // 槌が縁に触れた瞬間の金属音。手で止めたように短く切る。
        const v = this.voice(bus, o, rv(0.09), lp);
        this.collar(v, 0, 760*r, 0.26, 0.46);
        this.tone(v, { type: 'triangle', f0: 327*r, f1: 231*r, dur: 0.06, gain: 0.24, attack: 0.001 });
        break;
      }
      case 'sound_bells': {
        // 重なった鈴もまとめて一度。低い胴の響きに縁の唸りを残す。
        const v = this.voice(bus, o, rv(0.29), lp);
        this.bell(v, 0, 271*r, 1.01, 0.47);
        this.collar(v, 0.017, 728*r, 0.96, 0.29);
        this.collar(v, 0.063, 743*r, 0.62, 0.18);
        break;
      }
      case 'pebbles': {
        const v = this.voice(bus, o, rv(0.14), lp);
        for (const [i,at] of [0,0.026,0.053,0.132,0.22].entries()) {
          const b = (i%2 ? 1260 : 755)*r;
          this.noise(v, { type: 'bandpass', start: at, f0: b*2, f1: b*0.68, q: 1.66, attack: 0.001, dur: 0.083, gain: 0.93/(1+i*0.44) });
          this.tone(v, { type: 'sine', start: at, f0: b*0.48, f1: b*0.31, dur: 0.055, gain: 0.56/(1+i*0.5), attack: 0.001 });
        }
        this.noise(v, { type: 'lowpass', f0: 830, f1: 220, dur: 0.18, gain: 0.7, attack: 0.004, q: 1.2 });
        break;
      }
      case 'tremor': {
        const v = this.voice(bus, o, rv(0.08), lp);
        this.noise(v, { type: 'bandpass', f0: 679*r, f1: 120, dur: 0.22, q: 1.4, gain: 0.83, attack: 0.011 });
        this.tone(v, { type: 'sine', f0: 119*r, f1: 43, dur: 0.246, gain: 0.88, attack: 0.026 });
        this.noise(v, { type: 'lowpass', start: 0.094, f0: 1320*r, f1: 340*r, dur: 0.178, q: 0.98, gain: 0.61, attack: 0.009 });
        break;
      }
      case 'shaft_lock': {
        // 穿つ乾いた一打の後、壁から突き出した矢柄が短く鳴り返す。
        const v = this.voice(bus, o, rv(0.21), lp);
        this.noise(v, { dur: 0.056, type: 'bandpass', f0: 3270*r, f1: 710, q: 1.9, gain: 1.08, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 179*r, f1: 66, dur: 0.15, gain: 0.71, attack: 0.002 });
        this.tone(v, { type: 'triangle', start: 0.008, f0: 854*r, f1: 651*r, dur: 0.085, gain: 0.32, attack: 0.001 });
        for (const [i, t] of [0.024, 0.069, 0.117, 0.17].entries()) {
          this.tone(v, { type: 'sine', start: t, f0: (330 - 26*i)*r, f1: 202*r, dur: 0.104, gain: 0.34/(i+1), attack: 0.009 });
          this.noise(v, { start: t, type: 'bandpass', f0: 1860*r, q: 3, dur: 0.018, gain: 0.24/(i+1), attack: 0.001 });
        }
        break;
      }
      case 'body_check': {
        // 布と鎖が先に擦れる。二人分の重みはわずかにずれ、後ろの体が足を引きずる。
        const v = this.voice(bus, o, rv(0.07), lp);
        this.noise(v, { type: 'bandpass', f0: 890*r, f1: 3430, dur: 0.05, gain: 0.42, q: 0.68, attack: 0.004 });
        this.tone(v, { type: 'sine', f0: 146*r, f1: 67, dur: 0.156, gain: 0.86, attack: 0.004 });
        this.noise(v, { type: 'lowpass', f0: 1840*r, f1: 480, dur: 0.08, q: 0.74, gain: 0.7, attack: 0.002 });
        this.tone(v, { type: 'sine', start: 0.047, f0: 110*r, f1: 40, dur: 0.21, gain: 0.77, attack: 0.003 });
        this.noise(v, { type: 'bandpass', start: 0.064, f0: 740, f1: 240, dur: 0.25, q: 1.35, gain: 0.54, attack: 0.015 });
        break;
      }
      case 'hit_flesh': {
        const v = this.voice(bus, o, rv(0.1), lp);
        this.tone(v, { type: 'sine', f0: 130 * r, f1: 45, dur: 0.22, gain: 0.95, attack: 0.003 });
        this.noise(v, { dur: 0.1, type: 'lowpass', f0: 1400 * r, f1: 300, q: 1, gain: 0.7, attack: 0.002 });
        this.noise(v, { start: 0.01, dur: 0.06, type: 'bandpass', f0: 900 * r, q: 2, gain: 0.35, attack: 0.002 });
        break;
      }
      case 'finish': {
        // とどめの一撃：当たりの音に重ねる、低く重い打ちと、少し遅れて亡骸が地に落ちる鈍い音。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'sine', f0: 95 * r, f1: 32, dur: 0.38, gain: 0.9, attack: 0.002 });
        this.noise(v, { dur: 0.16, type: 'lowpass', f0: 900 * r, f1: 180, q: 1, gain: 0.6, attack: 0.002 });
        this.tone(v, { type: 'sine', start: 0.16, f0: 70 * r, f1: 38, dur: 0.2, gain: 0.55, attack: 0.004 });
        this.noise(v, { start: 0.16, dur: 0.12, type: 'lowpass', f0: 500, f1: 150, q: 0.8, gain: 0.4, attack: 0.003 });
        break;
      }
      case 'hit_bone': {
        const v = this.voice(bus, o, rv(0.12), lp);
        this.tone(v, { type: 'sine', f0: 160 * r, f1: 70, dur: 0.12, gain: 0.5, attack: 0.002 });
        for (let i = 0; i < 3; i++) {
          const s = i * rand(0.018, 0.035);
          this.noise(v, { start: s, dur: 0.035, type: 'bandpass', f0: rand(1800, 3200) * r, q: 5, gain: 0.7 - i * 0.15, attack: 0.001 });
        }
        this.tone(v, { type: 'square', f0: 820 * r, f1: 600, dur: 0.04, gain: 0.12, attack: 0.001 });
        break;
      }
      case 'braced_iron': {
        // 鉄靴の踵を据え、盾の裏から剣を擦り出す。盾に受けた時の高い響きと分ける。
        const v = this.voice(bus, o, rv(0.18), lp);
        this.tone(v, { type: 'triangle', f0: 139 * r, f1: 73, dur: 0.166, gain: 0.55, attack: 0.003 });
        this.noise(v, { type: 'lowpass', f0: 590 * r, f1: 265, q: 0.65, dur: 0.14, gain: 0.78, attack: 0.003 });
        this.noise(v, { type: 'bandpass', start: 0.06, f0: 870 * r, f1: 2570 * r, q: 2.4, dur: 0.23, gain: 0.5, attack: 0.031 });
        for (const f of [571, 1294, 2291]) this.tone(v, { type: 'sine', start: 0.112, f0: f * r, dur: 0.3, gain: 0.047, attack: 0.004 });
        break;
      }
      case 'iron_sweep': case 'iron_reap': {
        const high = name === 'iron_sweep', v = this.voice(bus, o, rv(0.24), lp);
        this.noise(v, { type: 'bandpass', f0: high ? 820 : 310, f1: high ? 3040 : 1670, f2: high ? 430 : 260,
          dur: 0.31, q: 1.1, gain: 0.78, attack: 0.043 });
        this.tone(v, { type: 'triangle', f0: high ? 267 * r : 167 * r, f1: 75, dur: 0.19, gain: 0.31, attack: 0.027 });
        if (high) for (const f of [718, 1429, 2841]) {
          this.tone(v, { type: 'sine', f0: f * r, f1: f * 0.93 * r, dur: 0.3, gain: 0.049, attack: 0.02 });
        } else for (let i = 0; i < 4; i++) {
          this.noise(v, { start: 0.052 + 0.031 * i, type: 'bandpass', f0: 3160 * r, f1: 1060 * r, q: 2.4,
            dur: 0.074, gain: 0.41 - 0.04 * i, attack: 0.002 });
        }
        break;
      }
      case 'iron_draw': {
        // 乾いた擦れが先に抜け、刃だけが短く鳴る。
        const v = this.voice(bus, o, rv(0.3), lp);
        this.noise(v, { dur: 0.25, type: 'bandpass', f0: 670 * r, f1: 2750 * r, q: 1.8, gain: 0.53, attack: 0.038 });
        for (const f of [592, 931, 2542]) this.tone(v, { type: 'sine', start: 0.13, dur: 0.45, f0: f * r, gain: 0.055, attack: 0.003 });
        this.tone(v, { type: 'triangle', start: 0.12, dur: 0.14, f0: 225, f1: 120, gain: 0.28, attack: 0.006 });
        break;
      }
      case 'fuse': {
        const v = this.voice(bus, o, rv(0.14), lp);
        this.noise(v, { dur: 0.66, type: 'bandpass', f0: 1350, f1: 3300, f2: 750, q: 0.66, gain: 0.33, attack: 0.04 });
        for (let i = 0; i < 9; i++) this.noise(v, { start: 0.03 + i * rand(0.035, 0.067), dur: rand(0.014, 0.03), type: 'highpass', f0: 2400, q: 0.6, gain: 0.17, attack: 0.002 });
        break;
      }
      case 'hoof': {
        const v = this.voice(bus, o, rv(0.17), lp);
        for (const start of [0, 0.116]) {
          this.tone(v, { start, dur: 0.24, type: 'sine', f0: 96 * r, f1: 43, gain: 0.36, attack: 0.003 });
          this.noise(v, { start, dur: 0.086, type: 'bandpass', f0: 525 * r, f1: 313, q: 1.4, gain: 1.02, attack: 0.002 });
          this.noise(v, { start: start + 0.013, dur: 0.078, type: 'highpass', f0: 1200 * r, f1: 2600, q: 1.3, gain: 0.26, attack: 0.002 });
          this.noise(v, { start, dur: 0.27, type: 'lowpass', f0: 304, f1: 120, q: 1.2, gain: 1.2, attack: 0.008 });
        }
        break;
      }
      case 'prism': {
        const v = this.voice(bus, o, rv(0.46), lp);
        // ガラスの切り口同士が触れ、二つの近い音がうなる。
        for (const f of [915, 921, 1535, 2198]) this.tone(v, { dur: 0.67, type: 'sine', f0: f * r, f1: f * r * 0.98, gain: 0.054, attack: 0.014 });
        this.noise(v, { dur: 0.3, type: 'bandpass', f0: 4510, f1: 1250, q: 1, gain: 0.16, attack: 0.008 });
        break;
      }
      case 'chisel': {
        const v = this.voice(bus, o, rv(0.28), lp);
        this.noise(v, { dur: 0.12, type: 'lowpass', f0: 1930, f1: 560, q: 2.2, gain: 0.73, attack: 0.003 });
        this.tone(v, { dur: 0.23, type: 'triangle', f0: 364 * r, f1: 345 * r, gain: 0.14, attack: 0.002 });
        this.tone(v, { dur: 0.28, type: 'sine', f0: 1648 * r, gain: 0.088, attack: 0.002 });
        this.noise(v, { start: 0.029, dur: 0.11, type: 'highpass', f0: 3160, q: 0.5, gain: 0.13, attack: 0.014 });
        break;
      }
      case 'leaves': {
        const v = this.voice(bus, o, rv(0.12), lp);
        for (const start of [0, 0.076, 0.16]) {
          this.noise(v, { start, dur: 0.19, type: 'bandpass', f0: 930 * r, f1: 3450, f2: 1350, q: 1.4, gain: 0.42, attack: 0.092 });
          this.noise(v, { start: start + 0.092, dur: 0.035, type: 'bandpass', f0: 395 * r, f1: 875, q: 1.9, gain: 0.7, attack: 0.007 });
        }
        break;
      }
      case 'watch_bow': {
        const v = this.voice(bus, o, rv(0.23), lp);
        this.noise(v, { dur: 0.041, type: 'bandpass', f0: 2350 * r, f1: 680 * r, q: 1, gain: 0.68, attack: 0.002 });
        for (const f of [411, 893]) this.tone(v, { start: 0.011, type: 'triangle', f0: f * r, f1: f * r * 0.65, dur: 0.124, gain: 0.15, attack: 0.002 });
        this.noise(v, { start: 0.016, dur: 0.24, type: 'bandpass', f0: 520 * r, f1: 2893 * r, f2: 1440 * r, q: 3.2, gain: 0.53, attack: 0.057 });
        break;
      }
      case 'net': {
        const v = this.voice(bus, o, rv(0.19), lp);
        this.noise(v, { dur: 0.16, type: 'bandpass', f0: 522, f1: 1864, q: 1.2, gain: 0.62, attack: 0.054 });
        for (const start of [0.09, 0.15, 0.175]) {
          this.noise(v, { start, dur: 0.061, type: 'lowpass', f0: 651, f1: 136, q: 0.65, gain: 1.11, attack: 0.003 });
          this.tone(v, { start, type: 'sine', f0: 170 * r, f1: 102 * r, dur: 0.065, gain: 0.31, attack: 0.002 });
        }
        break;
      }
      case 'clapper': {
        const v = this.voice(bus, o, rv(0.32), lp);
        this.noise(v, { dur: 0.047, type: 'bandpass', f0: 843, f1: 231, q: 2.5, gain: 0.64, attack: 0.002 });
        this.noise(v, { dur: 0.125, type: 'lowpass', f0: 1798, f1: 237, q: 1.5, gain: 0.88, attack: 0.004 });
        for (const [f, gain, dur] of [[249, 0.12, 1.32], [482, 0.19, 1.77], [486, 0.11, 1.2], [601, 0.135, 1.5], [721, 0.09, 0.91], [941, 0.18, 1.05], [1247, 0.094, 0.73], [2190, 0.083, 0.54], [3134, 0.045, 0.21]]) {
          this.tone(v, { type: 'sine', f0: f * r, f1: f * r, dur, gain, attack: 0.003 });
        }
        break;
      }
      case 'axle': {
        const v = this.voice(bus, o, rv(0.29), lp);
        for (const start of [0, 0.225, 0.31, 0.57]) {
          this.noise(v, { start, dur: 0.26, type: 'lowpass', f0: 520 * r, f1: 123 * r, q: 1.2, gain: 0.81, attack: 0.014 });
          this.tone(v, { start, dur: 0.11, f0: 121 * r, f1: 81 * r, type: 'sine', gain: 0.22, attack: 0.008 });
        }
        for (const f of [472, 903]) this.noise(v, { start: 0.27, dur: 0.33, type: 'bandpass', f0: f * r * 0.86, f1: f * r * 1.17, f2: f * r, q: 24, gain: 0.5, attack: 0.11 });
        break;
      }
      case 'crosswind': {
        const v = this.voice(bus, o, rv(0.31), lp);
        this.noise(v, { dur: 1.78, type: 'bandpass', f0: 156 * r, f1: 473 * r, f2: 220 * r, q: 1, gain: 0.75, attack: 0.55 });
        this.noise(v, { dur: 1.57, type: 'bandpass', f0: 767 * r, f1: 1307 * r, f2: 946 * r, q: 18, gain: 0.61, attack: 0.74 });
        for (let i = 0; i < 6; i++) this.noise(v, { start: rand(0.5, 1.43), dur: 0.047, type: 'bandpass', f0: 1733, f1: rand(613, 1670), q: 2, gain: 0.25, attack: 0.008 });
        break;
      }
      case 'exhale': {
        const v = this.voice(bus, o, rv(0.38), lp);
        for (const f of [372, 735, 1472]) this.noise(v, { dur: 1.17, type: 'bandpass', f0: f * r * 0.79, f1: f * r, f2: f * 0.35, q: 3.1, gain: 0.57, attack: 0.27 });
        this.tone(v, { type: 'triangle', dur: 0.85, f0: 107 * r, f1: 56, gain: 0.13, attack: 0.25 });
        break;
      }
      case 'grit': {
        const v = this.voice(bus, o, rv(0.32), lp);
        this.noise(v, { dur: 0.65, type: 'lowpass', f0: 520, f1: 215, q: 1.1, gain: 0.96, attack: 0.044 });
        for (let i = 0; i < 13; i++) {
          const f = rand(400, 1500);
          this.noise(v, { start: rand(0.03, 0.7), dur: 0.061, type: 'bandpass', f0: f, f1: f * 0.76, q: 4, gain: 0.62, attack: 0.002 });
        }
        break;
      }
      case 'change': {
        const v = this.voice(bus, o, rv(0.23), lp);
        let start = 0;
        for (const gap of [0.162, 0.095, 0.066, 0.04, 0.03]) {
          const f = rand(1140, 1440) * r;
          for (const d of [1, 1.71]) this.tone(v, { start, dur: gap * 2, type: 'sine', f0: f * d, gain: 0.032 + gap * 0.32, attack: 0.001 });
          this.noise(v, { start, dur: 0.032, type: 'bandpass', f0: 1760, f1: 1050, q: 2.5, gain: 0.62, attack: 0.002 });
          start += gap;
        }
        break;
      }
      case 'hide_center': case 'hide_rim': case 'drum_answer': {
        const rim = name === 'hide_rim', room = name === 'drum_answer';
        const v = this.voice(bus, o, rv(room ? 0.41 : 0.24), lp);
        const pitch = r * (rim ? 145 : room ? 111 : 87), dur = room ? 0.58 : rim ? 0.32 : 0.49;
        // 生皮の撓みと撥の木口。手元では低い一打と縁の乾いた一打、離れた所で胴の長い返り。
        this.tone(v, { type: 'sine', f0: pitch * 1.84, f1: pitch * 0.72, dur, gain: rim ? 0.32 : 0.54, attack: 0.004 });
        this.tone(v, { type: 'triangle', f0: pitch * 2.84, f1: pitch * 1.74, dur: dur * 0.76, gain: 0.24, attack: 0.003 });
        this.tone(v, { type: 'sine', f0: pitch * 3.7, f1: pitch * 3.1, dur: 0.17, gain: rim ? 0.26 : 0.14, attack: 0.001 });
        this.noise(v, { dur: 0.16, type: 'bandpass', f0: rim ? 2670 : 1310, f1: 520, q: 1.4, gain: 0.64, attack: 0.002 });
        break;
      }
      case 'ribbeat': {
        const v = this.voice(bus, o, rv(0.29), lp);
        this.tone(v, { type: 'sine', f0: 116 * r, f1: 44, dur: 0.59, gain: 0.6, attack: 0.028 });
        this.tone(v, { type: 'triangle', start: 0.016, f0: 188 * r, f1: 82, dur: 0.34, gain: 0.18, attack: 0.037 });
        this.noise(v, { start: 0.08, dur: 0.41, type: 'bandpass', f0: 340, f1: 140, q: 0.7, gain: 0.81, attack: 0.021 });
        break;
      }
      case 'timber': {
        const v = this.voice(bus, o, rv(0.2), lp);
        // 木馬の脚。接合部のかすれは荷重のかかる途中で詰まり、最後に橇が床を打つ。
        const pitch = r * rand(0.89, 1.09), knock = rand(0.28, 0.37);
        this.noise(v, { dur: knock, type: 'bandpass', f0: 420, f1: 846, f2: 577, q: 4, gain: 0.58, attack: 0.082 });
        this.tone(v, { type: 'triangle', f0: 238 * pitch, f1: 415 * pitch, dur: knock, vibrato: [27, 10], gain: 0.086, attack: 0.066 });
        for (const start of [0.118, 0.156, 0.214]) {
          this.noise(v, { start, dur: 0.078, type: 'bandpass', f0: 694, f1: 540, q: 5.4, gain: 0.54, attack: 0.009 });
          this.tone(v, { type: 'triangle', start, f0: (531 - 790 * start) * pitch, f1: 347 * pitch, dur: 0.125, gain: 0.073, attack: 0.009 });
        }
        this.tone(v, { type: 'sine', start: knock, dur: 0.16, f0: 142 * pitch, f1: 103, gain: 0.093, attack: 0.003 });
        this.noise(v, { start: knock, dur: 0.111, type: 'lowpass', f0: 681, f1: 185, q: 0.6, gain: 0.93, attack: 0.009 });
        break;
      }
      case 'soil_step': case 'keel_step': case 'iron_step': case 'chains_step': {
        // 踏み込みの後に、体重で沈んだ地面と荷の揺れが少しずつ遅れて聞こえる。
        const wet = name === 'keel_step', iron = name === 'iron_step', v = this.voice(bus, o, rv(wet ? 0.14 : 0.22), lp);
        this.tone(v, { type: 'sine', f0: (wet ? 91 : 129) * r, f1: 40, dur: 0.29, gain: 0.54, attack: 0.009 });
        this.noise(v, { dur: 0.32, type: 'lowpass', f0: 550, f1: 100, q: 0.78, gain: 1.34, attack: 0.021 });
        if (wet) {
          this.noise(v, { start: 0.021, dur: 0.46, type: 'bandpass', f0: 450, f1: 1560, f2: 670, q: 1.66, gain: 0.81, attack: 0.055 });
          for (let i = 0; i < 5; i++) this.tone(v, { type: 'sine', start: 0.09 + i * 0.047, dur: 0.067, f0: rand(271, 680), f1: rand(790, 1080), gain: 0.057, attack: 0.008 });
        } else if (iron) {
          this.clang(v, 0.022, 213 * r, 0.45, 0.31);
          this.noise(v, { start: 0.083, dur: 0.31, type: 'bandpass', f0: 222, f1: 1880, q: 0.93, gain: 0.42, attack: 0.064 });
        } else if (name === 'chains_step') {
          this.noise(v, { start: 0.035, type: 'bandpass', f0: 1224, f1: 548, q: 0.76, gain: 0.4, attack: 0.047, dur: 0.32 });
          for (let i = 0; i < 5; i++) this.clang(v, 0.037 + i * rand(0.032, 0.046), rand(407, 737), 0.085, 0.11 - i * 0.017);
        } else {
          this.noise(v, { start: 0.012, type: 'bandpass', dur: 0.22, f0: 2430, f1: 440, q: 0.88, attack: 0.007, gain: 0.66 });
          this.tone(v, { type: 'triangle', start: 0.066, dur: 0.18, f0: 196 * r, f1: 83, gain: 0.31, attack: 0.03 });
        }
        break;
      }
      case 'skitter': {
        const v = this.voice(bus, o, rv(0.08), lp);
        for (let i = 0; i < 3; i++) this.noise(v, { type: 'bandpass', start: 0.032 * i, dur: 0.05, f0: 3500 * r, f1: 1000, q: 1.1 + 0.77 * i, gain: 0.85, attack: 0.001 });
        break;
      }
      case 'tension': case 'grain_cut': {
        const cut = name === 'grain_cut', v = this.voice(bus, o, rv(0.17), lp);
        this.noise(v, { dur: 0.3, type: 'bandpass', f0: 482 * r, f1: cut ? 2940 : 1334, f2: 290, q: cut ? 1.2 : 3.4, gain: 1.27, attack: cut ? 0.061 : 0.025 });
        if (cut) this.clang(v, 0.08, 622 * r, 0.35, 0.22);
        else for (let i = 0; i < 4; i++) this.tone(v, { type: 'triangle', start: i * 0.046, dur: 0.094, f0: 158 * r, f1: 281 + i * 42, gain: 0.23, attack: 0.005 });
        break;
      }
      case 'air_pipe': {
        const v = this.voice(bus, o, rv(0.3), lp);
        this.noise(v, { dur: 0.49, type: 'bandpass', f0: 630, f1: 1540, f2: 390, q: 3.81, gain: 0.82, attack: 0.072 });
        // 破れた蛇腹から洩れる息。旋律を作らず、管のうなりだけを残す。
        for (const freq of [181, 186, 369]) this.tone(v, { type: 'sine', f0: r * freq, f1: r * freq * 0.85, dur: 0.57, gain: 0.18, attack: 0.054 });
        break;
      }
      case 'buckler': {
        // 鋲に金具が触れた直後、盾板だけが鳴る。返し刃の長い金属音と聞き分けられる長さ。
        const v = this.voice(bus, o, rv(0.14), lp);
        this.clang(v, 0.003, 504 * r, 0.2, 0.25);
        this.noise(v, { dur: 0.091, type: 'lowpass', f0: 1220, f1: 290, q: 0.82, gain: 1.27, attack: 0.001 });
        this.noise(v, { start: 0.014, dur: 0.154, type: 'bandpass', f0: 1080, f1: 485, q: 1.65, gain: 0.72, attack: 0.009 });
        this.noise(v, { dur: 0.043, type: 'bandpass', f0: 2400, f1: 830, q: 1.3, gain: 0.6, attack: 0.001 });
        this.tone(v, { type: 'triangle', start: 0.003, f0: 142 * r, f1: 65, dur: 0.16, gain: 0.77, attack: 0.003 });
        this.noise(v, { start: 0.042, dur: 0.074, type: 'bandpass', f0: 440, q: 3, gain: 0.31, attack: 0.002 });
        break;
      }
      case 'ricochet': case 'string_snap': {
        const v = this.voice(bus, o, rv(0.15), lp), cord = name === 'string_snap';
        this.noise(v, { dur: 0.045, type: 'highpass', f0: 1900 * r, q: 1.1, gain: 0.47, attack: 0.001 });
        this.tone(v, { type: 'triangle', f0: (cord ? 760 : 2040) * r, f1: cord ? 148 : 1220, dur: cord ? 0.07 : 0.14, gain: 0.22, attack: 0.005 });
        if (!cord) {
          this.clang(v, 0.005, 1058 * r, 0.19, 0.15);
          this.noise(v, { start: 0.011, dur: 0.16, type: 'bandpass', f0: 3700, f1: 1040, q: 4.3, gain: 0.7, attack: 0.013 });
        } else this.noise(v, { dur: 0.096, type: 'bandpass', f0: 1160, f1: 870, q: 1.04, gain: 0.83, attack: 0.001 });
        break;
      }
      case 'bolt_release': {
        const v = this.voice(bus, o, rv(0.21), lp);
        this.noise(v, { dur: 0.034, type: 'bandpass', f0: 1550, q: 3.2, gain: 0.7, attack: 0.002 });
        this.tone(v, { type: 'triangle', start: 0.023, f0: 201 * r, f1: 65, dur: 0.18, gain: 0.54, attack: 0.002 });
        this.noise(v, { start: 0.033, dur: 0.15, type: 'bandpass', f0: 2400, f1: 540, q: 1.2, gain: 0.53, attack: 0.014 });
        this.clang(v, 0.113, 365 * r, 0.13, 0.11);
        for (const start of [0, 0.032, 0.14]) this.noise(v, { start, dur: 0.14, type: 'lowpass', f0: 1300, f1: 200, q: 1.25, gain: 1.2 - start * 4, attack: 0.003 });
        break;
      }
      case 'drizzle': {
        const v = this.voice(bus, o, rv(0.24), lp);
        this.noise(v, { type: 'bandpass', f0: 3201, f1: 890, q: 3, dur: 0.22, gain: 0.98, attack: 0.076 });
        for (let i = 0; i < 7; i++) {
          const start = 0.09 + i * 0.035, q = Math.cos(i * 2.5) * 117 + 215;
          this.noise(v, { type: 'bandpass', f0: 2567 + q, f1: 120, q: 1.2, start, dur: 0.093, gain: 1.19 - i * 0.11, attack: 0.002 });
          this.tone(v, { type: 'sine', f0: 234 + q * r, f1: 71, start, dur: 0.074, gain: 0.254 - 0.023 * i, attack: 0.003 });
        }
        break;
      }
      case 'orbit_chime': {
        const v = this.voice(bus, o, rv(0.36), lp);
        this.noise(v, { type: 'bandpass', f0: 1794, f1: 181, q: 1.1, dur: 0.19, gain: 1.11, attack: 0.014 });
        this.tone(v, { type: 'sine', f0: 418 * r, f1: 398 * r, dur: 0.36, gain: 0.31, attack: 0.004 });
        this.tone(v, { type: 'sine', f0: 1108 * r, f1: 796 * r, dur: 0.186, gain: 0.19, attack: 0.004 });
        this.clang(v, 0.036, 1439 * r, 0.28, 0.093);
        break;
      }
      case 'eel_snap': {
        const v=this.voice(bus,o,rv(0.17),lp);
        this.noise(v,{type:'bandpass',f0:1821,f1:792,q:0.68,dur:0.084,gain:0.95,attack:0.002});
        this.tone(v,{type:'triangle',f0:371*r,f1:132*r,dur:0.12,gain:0.4,attack:0.005});
        this.noise(v,{type:'lowpass',start:0.027,f0:2488,f1:175,q:0.8,dur:0.175,gain:1.18,attack:0.008});
        break;
      }
      case 'current': {
        const v=this.voice(bus,o,rv(0.17),lp);
        for (let i=0;i<9;i++) {
          const start=0.24*i-0.012*i*i;
          this.noise(v,{type:'bandpass',start,f0:840+i*140,f1:483+i*117,q:2.5,dur:0.055,gain:0.83,attack:0.002});
          this.tone(v,{type:'sine',start,f0:953*r,f1:(337+i*7)*r,dur:0.024,attack:0.004,gain:0.16});
        }
        this.tone(v,{type:'triangle',f0:61*r,f1:166*r,dur:1.42,attack:0.29,gain:0.27});
        break;
      }
      case 'arc_flash': {
        const v=this.voice(bus,o,rv(0.33),lp);
        this.tone(v,{type:'sine',f0:316*r,f1:62*r,dur:0.28,attack:0.002,gain:0.45});
        for (const start of [0,0.039,0.134]) {
          this.noise(v,{type:'highpass',start,f0:2212,f1:4650,q:0.85,dur:0.046,gain:0.48,attack:0.003});
          this.noise(v,{type:'bandpass',start,f0:1800,f1:144,q:1.5,dur:0.34,gain:1.12,attack:0.012});
        }
        break;
      }
      case 'pan_drop': {
        const v = this.voice(bus,o,rv(0.26),lp);
        this.noise(v,{type:'bandpass',f0:975,f1:351,q:2.2,dur:0.11,gain:0.7,attack:0.004});
        this.clang(v,0.019,1048*r,0.43,0.175);
        this.clang(v,0.065,660*r,0.57,0.19);
        this.tone(v,{type:'sine',start:0.017,f0:309*r,f1:291*r,dur:0.42,attack:0.009,gain:0.28});
        break;
      }
      case 'lamp_wick': {
        const v = this.voice(bus,o,rv(0.35),lp);
        for (const [i,t] of [0,0.37].entries()) {
          this.noise(v,{type:'bandpass',start:t,f0:1320+i*210,f1:517,q:6.3,dur:0.56,gain:0.7,attack:0.09});
          this.tone(v,{type:'sine',start:t,f0:(574+i*27)*r,f1:430*r,vibrato:[9,9],dur:0.59,gain:0.12,attack:0.17});
          this.noise(v,{type:'highpass',start:t+0.09,f0:5421,f1:2416,q:1.1,dur:0.18,gain:0.13,attack:0.015});
        }
        break;
      }
      case 'millstone': {
        const v = this.voice(bus, o, rv(0.14), lp);
        this.noise(v, { type: 'lowpass', f0: 365, f1: 110, q: 1.6, dur: 0.38, gain: 1.21, attack: 0.017 });
        for (let i = 0; i < 5; i++) {
          const start = i * 0.056 + (i % 2) * 0.012;
          this.noise(v, { type: 'bandpass', start, f0: 1120, f1: 324, q: 2, dur: 0.066, gain: 0.68 - 0.089 * i, attack: 0.007 });
          this.tone(v, { type: 'triangle', start, f0: (136 - i * 8) * r, f1: (61 + i * 4) * r, dur: 0.128, gain: 0.29 - 0.033 * i, attack: 0.004 });
        }
        break;
      }
      case 'swarm': {
        const v = this.voice(bus, o, rv(0.08), lp);
        // 籠から少しずつ離れる。近い周波数の羽音を重ね、一塊の笛のように揃えない。
        for (const [i, f] of [192, 208, 171, 217].entries()) {
          const start = i * 0.035;
          this.tone(v, { type: 'sawtooth', start, f0: f * r, f1: (f + (i % 2 ? -17 : 14)) * r, dur: 0.54 - start,
            gain: 0.042, attack: 0.054 + i * 0.008, vibrato: [9 + i * 1.29, 5 + i] });
        }
        this.noise(v, { type: 'bandpass', f0: 2030, f1: 1090, q: 1.7, dur: 0.44, gain: 0.23, attack: 0.053 });
        this.noise(v, { type: 'bandpass', start: 0.116, f0: 640, f1: 861, q: 3.8, dur: 0.36, gain: 0.39, attack: 0.036 });
        break;
      }
      case 'well_hook': {
        const v = this.voice(bus, o, rv(0.18), lp);
        this.noise(v, { type: 'lowpass', f0: 762, f1: 163, q: 1.2, dur: 0.13, gain: 0.87, attack: 0.004 });
        for (const [i, start] of [0.032, 0.093, 0.14, 0.171].entries()) {
          const f = (1480 + i * 124) * r;
          this.tone(v, { type: 'sine', start, f0: f, f1: f * 0.936, dur: 0.13, gain: 0.066 - i * 0.013, attack: 0.002 });
          this.noise(v, { type: 'bandpass', start, f0: f * 1.65, f1: f, q: 3, dur: 0.04, gain: 0.81 - 0.14 * i, attack: 0.002 });
        }
        break;
      }
      case 'windlass': {
        const v = this.voice(bus, o, rv(0.22), lp);
        for (let i = 0; i < 6; i++) {
          const start = 0.058 * i - 0.004 * i * i;
          this.noise(v, { type: 'bandpass', start, f0: 1216, f1: 180, q: 1.3, dur: 0.085, gain: 0.97 - i * 0.045, attack: 0.007 });
          this.tone(v, { type: 'triangle', start, f0: (181 + i * 21) * r, f1: (211 + i * 34) * r, dur: 0.119, gain: 0.18, attack: 0.006 });
        }
        this.noise(v, { type: 'bandpass', f0: 306, f1: 1606, q: 3, dur: 0.34, gain: 0.79, attack: 0.12 });
        break;
      }
      case 'clawbar': {
        const v = this.voice(bus, o, rv(0.2), lp);
        this.noise(v, { type: 'bandpass', f0: 168, f1: 1835, q: 1.25, dur: 0.22, gain: 1.38, attack: 0.03 });
        this.tone(v, { type: 'sawtooth', f0: 170 * r, f1: 763 * r, dur: 0.142, gain: 0.11, attack: 0.046 });
        this.noise(v, { type: 'lowpass', f0: 1680, f1: 94, q: 2, start: 0.102, dur: 0.143, gain: 1.21, attack: 0.006 });
        this.clang(v, 0.139, 613 * r, 0.16, 0.117);
        this.noise(v, { type: 'bandpass', f0: 3651, f1: 260, q: 2.1, start: 0.15, dur: 0.163, gain: 0.7, attack: 0.026 });
        break;
      }
      case 'lid': {
        const v = this.voice(bus, o, rv(0.21), lp);
        this.noise(v, { type: 'bandpass', f0: 530, f1: 198, q: 2, dur: 0.13, gain: 0.94, attack: 0.046 });
        for (const start of [0.073, 0.13]) {
          const k = start > 0.1 ? 0.47 : 1;
          this.tone(v, { type: 'triangle', f0: 184 * r, f1: 63 * r, start, dur: 0.156, gain: 0.51 * k, attack: 0.002 });
          this.noise(v, { type: 'lowpass', f0: 3240, f1: 93, q: 1.43, start, dur: 0.116, gain: 1.35 * k, attack: 0.003 });
        }
        this.clang(v, 0.154, 886 * r, 0.13, 0.14);
        break;
      }
      case 'mirror_crack': {
        const v = this.voice(bus, o, rv(0.33), lp);
        this.noise(v, { type: 'bandpass', f0: 4650, f1: 447, q: 0.96, dur: 0.29, gain: 1.07, attack: 0.002 });
        for (let i = 0; i < 14; i++) {
          const start = (i * i + i) * 0.0021, f = (1607 + 2245 * Math.abs(Math.cos(i * 3.77))) * r;
          this.tone(v, { type: 'sine', f0: f, f1: f * 0.953, start, dur: 0.183, gain: 0.134 - 0.007 * i, attack: 0.002 });
          this.noise(v, { type: 'bandpass', f0: f, f1: 1900, q: 4, start, dur: 0.048, gain: 0.61, attack: 0.006 });
        }
        break;
      }
      case 'coin_edge': {
        const v = this.voice(bus, o, rv(0.19), lp);
        for (const start of [0, 0.049]) {
          this.noise(v, { type: 'bandpass', f0: start ? 2053 : 541, f1: start ? 249 : 2314, q: 1.6, start, dur: 0.16, gain: 1.32, attack: 0.01 });
          this.clang(v, start + 0.046, (start ? 1243 : 1013) * r, 0.34, 0.165);
        }
        break;
      }
      case 'pendulum': {
        const v = this.voice(bus, o, rv(0.28), lp);
        this.clang(v, 0, 279 * r, 0.52, 0.46);
        for (const start of [0, 0.41]) {
          this.noise(v, { type: 'bandpass', f0: start ? 280 : 910, f1: start ? 1350 : 195, q: 1.76, start, dur: 0.39, gain: 1.17, attack: 0.12 });
          this.tone(v, { type: 'triangle', f0: start ? 246 : 447, f1: start ? 460 : 252, start: start + 0.118, dur: 0.19, gain: 0.12, attack: 0.07 });
        }
        break;
      }
      case 'verdict': case 'bell_fall': {
        const v = this.voice(bus, o, rv(0.53), lp), broken = name === 'bell_fall';
        this.noise(v, { type: 'lowpass', f0: 1586, f1: 90, q: 1.2, dur: 0.24, gain: 1.14, attack: 0.008 });
        this.tone(v, { type: 'sine', f0: 156 * r, f1: 47, dur: 0.27, gain: 0.61, attack: 0.006 });
        for (const [ratio, level] of [[1, 0.36], [2.04, 0.23], [2.69, 0.27], [5.62, 0.13], [7.93, 0.085]]) {
          const f = r * 184 * ratio;
          this.tone(v, { type: 'sine', f0: f, f1: f * (broken ? 0.94 : 0.998), dur: broken ? 0.34 : 1.37, gain: level * 0.82, attack: 0.013 });
        }
        if (broken) {
          this.noise(v, { type: 'bandpass', f0: 3261, f1: 151, q: 0.82, dur: 0.32, gain: 0.98, attack: 0.033 });
          for (let i = 0; i < 9; i++) {
            const start = 0.05 + i * 0.036, k = 1.2 + 0.55 * Math.cos(i * 2.348);
            this.clang(v, start, 694 * r * k, 0.17, 0.085);
            this.noise(v, { start, type: 'bandpass', f0: 903 * k, f1: 174 * k, q: 1.7, dur: 0.076, gain: 0.73 - i * 0.052, attack: 0.003 });
          }
        }
        break;
      }
      case 'tempered': {
        const v = this.voice(bus, o, rv(0.26), lp);
        this.clang(v, 0.016, 661 * r, 0.58, 0.24);
        this.noise(v, { type: 'bandpass', f0: 710, f1: 4623, f2: 2320, q: 1.31, dur: 0.46, gain: 0.48, attack: 0.067 });
        break;
      }
      case 'coopers_hoop': {
        const v = this.voice(bus, o, rv(0.21), lp);
        // 横倒しになる音、続いて床を打つ箍。転がり始めの数回だけ。
        this.tone(v, { type: 'triangle', f0: 155 * r, f1: 76, dur: 0.15, gain: 0.49, attack: 0.006 });
        this.noise(v, { type: 'lowpass', f0: 870, f1: 110, q: 1.2, dur: 0.51, gain: 0.68, attack: 0.014 });
        for (let i = 0; i < 6; i++) {
          const start = 0.01 + i * 0.079, w = 1 - i * 0.14;
          this.clang(v, start, r * (i % 2 ? 524 : 731), 0.09, 0.16 * w);
          this.noise(v, { type: 'bandpass', f0: 735 * r, f1: 176, q: 1.4, dur: 0.068, gain: 0.84 * w, start, attack: 0.003 });
        }
        break;
      }
      case 'bow_wave': {
        // 水面が盛り上がる低音から遠くへ走る泡へ。船底が地に突き立つ重い音とは切り分ける。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.noise(v, { type: 'lowpass', f0: 98, f1: 510, f2: 208, q: 0.71, dur: 0.88, gain: 1.55, attack: 0.22 });
        this.noise(v, { start: 0.17, type: 'bandpass', f0: 370, f1: 1620, f2: 700, q: 0.83, dur: 0.73, gain: 0.73, attack: 0.16 });
        for (let i = 0; i < 8; i++) {
          const start = 0.24 + i * 0.067 + rand(0, 0.03), hz = rand(231, 620);
          this.tone(v, { type: 'sine', start, f0: hz, f1: hz * 2.3, dur: rand(0.038, 0.067), gain: 0.087, attack: 0.009 });
        }
        break;
      }
      case 'paper_tear': case 'drape': {
        const paper=name==='paper_tear', v=this.voice(bus,o,rv(paper?0.1:0.21),lp);
        // 水を吸った楽譜は一枚ずつ剥がれる。衝立は縫い目が切れると布全部が落ちる。
        this.noise(v,{ type:'bandpass',f0:3800,f1:580,q:0.88,dur:0.16,attack:0.005,gain:0.82 });
        const n=paper?6:2;
        for(let i=0;i<n;i++) {
          const start=0.055+i*(paper?0.064:0.19)+rand(0,0.026);
          this.noise(v,{ start, type:'bandpass',f0:paper?1650:230,f1:paper?5440:1670,f2:paper?623:121,
            q:0.58,dur:paper?0.15:0.43,attack:paper?0.037:0.099,gain:(paper?0.57:1.3)*(1-i/n) });
        }
        break;
      }
      case 'egg_sack': {
        const v=this.voice(bus,o,rv(0.11),lp);
        this.noise(v,{ type:'lowpass',f0:1695,f1:221,q:0.62,dur:0.245,attack:0.007,gain:1.73 });
        for(let i=0;i<6;i++) {
          const f=rand(130,437);
          this.tone(v,{ type:'triangle',start:i*0.04,f0:f,f1:f*0.42,dur:0.085,attack:0.006,gain:0.29-0.036*i });
        }
        this.clang(v,0.19,1470*r,0.35,0.083);
        break;
      }
      case 'iron_fall': {
        const v=this.voice(bus,o,rv(0.29),lp);
        this.clang(v,0.01,241*r,0.27,0.21);
        this.noise(v,{ type:'bandpass', f0:1733, f1:355, q:0.64, dur:0.19, attack:0.004, gain:1.42 });
        this.noise(v,{type:'lowpass',f0:632,f1:184,q:0.68,dur:0.28,attack:0.017,gain:1.52});
        for(let j=0;j<6;j++){
          const t=0.084+0.04*j+rand(0,0.033);
          this.noise(v,{ type:'highpass',start:t,f0:rand(1100,2240),f1:4100,q:0.6,dur:0.072,attack:0.002,gain:0.39-j*0.039 });
          this.clang(v,t,rand(560,920),0.087,0.068-j*0.007);
        }
        this.clang(v,0.359,182*r,0.23,0.18);
        this.noise(v,{ type:'lowpass', start:0.35,f0:1102,f1:96,q:0.69,dur:0.32,attack:0.007,gain:1.6 });
        break;
      }
      case 'loose_iron': {
        const v=this.voice(bus,o,rv(0.24),lp);
        // 鋼を打つ音から少しずらし、折れた数枚の刃が重なって滑る。
        this.noise(v,{ type:'bandpass',f0:848,f1:3710,f2:427,q:1.62,dur:0.53,attack:0.05,gain:0.69 });
        for(const [i,hz] of [578,401,790,461,1107].entries()) this.clang(v,0.01+i*0.051+rand(0,0.034),hz*r,0.41-i*0.043,0.23-i*0.023);
        break;
      }
      case 'quench_vat': case 'quench': {
        // 桶の板が割れる音の後に、水の塊がはじけて広がる音。湯気が立つまでに少し間を置く。
        const vat = name === 'quench_vat', v = this.voice(bus, o, rv(vat ? 0.28 : 0.12), lp);
        if (vat) {
          this.noise(v, { start:0.036, type:'bandpass', f0:235, f1:1070, f2:292, q:1.3, dur:0.65, gain:1.2, attack:0.11 });
          this.noise(v, { start:0.152, type:'highpass', f0:4570, f1:2010, f2:7510, q:0.62, dur:0.83, gain:0.38, attack:0.16 });
          for (let i=0;i<7;i++) {
            const f0=rand(356,1125);
            this.tone(v, { type:'sine', start:0.043+i*0.054, f0, f1:f0*1.78, dur:rand(0.053,0.1), gain:0.128-i*0.009, attack:0.011 });
          }
        }
        this.noise(v, { type: 'bandpass', f0: 416, f1: 245, q: 0.8, dur: 0.14, gain: 0.86, attack: 0.005 });
        this.noise(v, { start: vat ? 0.134 : 0.022, type: 'bandpass', f0: 3900, f1: 5800, f2: 1280, q: 0.63, dur: vat ? 0.85 : 0.68, gain: vat ? 0.69 : 0.46, attack: 0.058 });
        for (let i = 0; i < 5; i++) {
          const start = 0.051 + i * i * 0.019;
          this.noise(v, { start, type: 'highpass', f0: rand(850, 2000), f1: 4150, q: 0.77, dur: 0.013, gain: 0.33 - i * 0.052, attack: 0.001 });
        }
        break;
      }
      case 'sucker': case 'blood_pull': case 'backwash': {
        const v = this.voice(bus, o, rv(0.14), lp), surf = name === 'backwash', feed = name === 'blood_pull';
        const n = surf ? 9 : feed ? 4 : 1;
        if (surf) this.noise(v, { type: 'bandpass', f0: 370, f1: 1870, f2: 290, q: 0.83, dur: 0.67, gain: 0.87, attack: 0.144 });
        for (let i = 0; i < n; i++) {
          const start = 0.053 * i, k = r * (1.1 + 0.44 * Math.sin(2.42 * i));
          this.tone(v, { start, type: 'sine', f0: k * (feed ? 147 + i * 34 : 418), f1: k * (feed ? 518 : 97), dur: surf ? 0.075 : 0.093, gain: surf ? 0.24 : 0.42, attack: 0.007 });
          this.noise(v, { start, type: 'bandpass', f0: k * 1700, f1: k * 350, q: 1.94, dur: 0.086, gain: surf ? 0.33 : 0.58, attack: 0.008 });
        }
        break;
      }
      case 'bellows': case 'filter': {
        const v = this.voice(bus, o, rv(0.26), lp), air = name === 'bellows';
        if (!air) this.clang(v, 0.041, 1167 * r, 0.16, 0.16);
        for (const freq of [374, 852, 1885]) {
          this.noise(v, { type: 'bandpass', f0: freq * (air ? 2.1 : 0.48), f1: freq * (air ? 0.28 : 1.6),
            q: 2.25, start: air ? 0.036 : 0, dur: air ? 0.54 : 0.17, gain: air ? 0.69 : 0.47, attack: air ? 0.046 : 0.067 });
        }
        break;
      }
      case 'seal_stamp': {
        const v = this.voice(bus, o, rv(0.13), lp);
        this.noise(v, { dur: 0.051, type: 'lowpass', f0: 1940, f1: 290, q: 1.2, gain: 1.4, attack: 0.001 });
        this.tone(v, { type: 'triangle', f0: 346 * r, f1: 92, dur: 0.082, gain: 0.67, attack: 0.002 });
        this.clang(v, 0.056, 576 * r, 0.18, 0.12);
        break;
      }
      case 'ruling': {
        const v = this.voice(bus, o, rv(0.31), lp);
        this.noise(v, { dur: 0.22, type: 'bandpass', f0: 620, f1: 4100, q: 2.6, gain: 0.95, attack: 0.015 });
        this.clang(v, 0.082, 831 * r, 0.33, 0.26);
        this.noise(v, { start: 0.087, dur: 0.094, type: 'lowpass', f0: 2180, f1: 470, q: 1.3, gain: 1.26, attack: 0.001 });
        break;
      }
      case 'sip': case 'spill': {
        const v = this.voice(bus, o, rv(0.16), lp), cup = name === 'sip';
        if (cup) {
          this.clang(v, 0, 1196 * r, 0.23, 0.2);
          this.noise(v, { start: 0.03, dur: 0.18, type: 'bandpass', f0: 1110, f1: 370, q: 2.9, gain: 0.53, attack: 0.014 });
        }
        else this.noise(v, { dur: 0.36, type: 'bandpass', f0: 1906, f1: 390, q: 0.71, gain: 0.75, attack: 0.017 });
        for (let i = 0; i < (cup ? 3 : 8); i++) {
          const k = 1 + 0.43 * Math.cos(i * 4.13), start = (cup ? 0.1 : 0) + 0.041 * i * (1 + k * 0.24);
          this.tone(v, { type: 'sine', f0: r * 154 * k, f1: 345 * k, dur: 0.053, gain: 0.25 / (1 + i * 0.24), start, attack: 0.006 });
        }
        break;
      }
      case 'lamp_draw': {
        // 風が火を吸い上げる音。消えた瞬間の短い水音と高さ・向きを分ける。
        const v = this.voice(bus, o, rv(0.38), lp);
        this.noise(v, { type: 'bandpass', f0: 540*r, f1: 1940*r, f2: 1350*r, q: 2.1, gain: 1.26, attack: 0.152, dur: 0.49 });
        this.noise(v, { type: 'bandpass', start: 0.062, f0: 1150*r, f1: 2900*r, q: 3.86, gain: 0.83, attack: 0.096, dur: 0.42 });
        for (const freq of [472,483]) {
          this.tone(v, { type: 'sine', f0: freq*r, f1: freq*r*1.06, gain: 0.15, attack: 0.145,
            dur: 0.54, vibrato: [15,3.7] });
        }
        this.tone(v, { type: 'sine', start: 0.17, f0: 128*r, f1: 84*r, gain: 0.46, attack: 0.085, dur: 0.32 });
        break;
      }
      case 'brass_bowl': case 'snuff': {
        const v = this.voice(bus, o, rv(0.23), lp);
        if (name === 'brass_bowl') {
          this.clang(v, 0.001, 374 * r, 0.48, 0.32);
          this.clang(v, 0.039, 978 * r, 0.32, 0.18);
          this.noise(v, { dur: 0.095, type: 'highpass', f0: 1200, f1: 2760, q: 0.8, gain: 0.35, attack: 0.015 });
        } else {
          this.noise(v, { dur: 0.27, type: 'bandpass', f0: 3270, f1: 355, q: 0.8, gain: 1.14, attack: 0.052 });
          this.tone(v, { type: 'sine', start: 0.032, f0: 177 * r, f1: 58, dur: 0.24, gain: 0.61, attack: 0.087 });
          this.clang(v, 0.108, 388 * r, 0.42, 0.25);
        }
        break;
      }
      case 'falling_glass': {
        const v = this.voice(bus, o, rv(0.27), lp);
        this.noise(v, { dur: 0.19, type: 'bandpass', f0: 3280, f1: 410, q: 4.7, gain: 0.95, attack: 0.006 });
        this.tone(v, { type: 'sine', f0: 828 * r, f1: 138, dur: 0.12, gain: 0.29, attack: 0.006 });
        for (const d of [0.03, 0.092, 0.124]) this.clang(v, d, (996 + d * 7100) * r, 0.19, 0.105);
        break;
      }
      case 'leather_drop': case 'iron_drop': {
        // 普通の品は革包みの着地。良品だけ留め具が転がる。
        const v = this.voice(bus, o, rv(0.055), lp);
        this.noise(v, { type: 'bandpass', f0: 885*r, f1: 261*r, q: 1.06, dur: 0.112, gain: 0.54, attack: 0.004 });
        this.tone(v, { type: 'sine', f0: 157*r, f1: 79*r, dur: 0.09, gain: 0.25, attack: 0.003 });
        if (name === 'iron_drop') {
          this.clang(v, 0.031, 1212*r, 0.146, 0.193);
          this.clang(v, 0.088, 1091*r, 0.082, 0.112);
        }
        break;
      }
      case 'steel_drop': {
        // 逸品は鞘から鋼が少し滑り、硬い地面に当たる。
        const v = this.voice(bus, o, rv(0.16), lp);
        this.noise(v, { type: 'bandpass', f0: 635*r, f1: 3076*r, q: 2.3, dur: 0.093, gain: 0.35, attack: 0.027 });
        this.clang(v, 0.047, 742*r, 0.37, 0.25);
        this.clang(v, 0.065, 1374*r, 0.21, 0.163);
        this.tone(v, { type: 'triangle', start: 0.047, f0: 245*r, f1: 96*r, dur: 0.125, gain: 0.22, attack: 0.004 });
        break;
      }
      case 'silver_drop': case 'gold_drop': {
        // 銀糸の二股、金の三つの細工。薄い金属片が跳ねて止まる。
        const gold = name === 'gold_drop', v = this.voice(bus, o, rv(0.19), lp);
        const f = (gold ? 946 : 1512) * r;
        for (const t of gold ? [0, 0.105, 0.172] : [0, 0.119]) {
          this.clang(v, t, f * (1 + t * 0.33), 0.252, t ? 0.219 : 0.259);
          this.noise(v, { type: 'highpass', start: t, f0: 2732*r, f1: 4430*r, q: 1, dur: 0.058, gain: 0.126, attack: 0.003 });
        }
        if (gold) this.clang(v, 0.154, 461*r, 0.493, 0.211);
        break;
      }
      case 'relic_drop': case 'crossing': {
        const v = this.voice(bus, o, rv(0.32), lp), river = name === 'crossing';
        this.clang(v, 0, (river ? 950 : 609) * r, 0.64, 0.34);
        this.clang(v, 0.072, (river ? 711 : 1034) * r, 0.42, 0.21);
        this.noise(v, { start: 0.023, dur: river ? 0.55 : 0.25, type: 'bandpass', f0: river ? 460 : 1160, f1: river ? 1750 : 3210, q: 1, gain: 0.38, attack: 0.061 });
        break;
      }
      case 'wings': case 'march': {
        const v = this.voice(bus, o, rv(0.17), lp), wings = name === 'wings';
        for (let i = 0; i < 3; i++) {
          const start = i * (wings ? 0.133 : 0.157) + rand(0, 0.018);
          if (!wings) {
            this.tone(v, { start, type: 'sine', f0: 132 * r, f1: 54, dur: 0.118, gain: 0.38, attack: 0.003 });
            this.noise(v, { start, dur: 0.094, type: 'lowpass', f0: 1400, f1: 510, q: 0.79, gain: 0.76, attack: 0.003 });
            this.clang(v, start + 0.036, rand(670, 830), 0.15, 0.061);
          } else this.noise(v, { start, dur: 0.145, type: 'lowpass', f0: 875, f1: 315, q: 1.23, gain: 1.12, attack: 0.046 });
          this.noise(v, { start, dur: wings ? 0.133 : 0.063, type: 'bandpass', f0: (wings ? 702 : 250) * r, f1: wings ? 2680 : 180, q: wings ? 0.8 : 1.5, gain: 0.96 - i * 0.1, attack: wings ? 0.046 : 0.002 });
          this.noise(v, { start: start + 0.033, dur: 0.07, type: 'highpass', f0: 3900, q: 0.8, gain: 0.19, attack: 0.009 });
        }
        break;
      }
      case 'block': {
        const v = this.voice(bus, o, rv(0.3), lp);
        this.clang(v, 0.007, 540 * r, 0.67, 0.33);
        this.clang(v, 0, 847 * r, 0.25, 0.2);
        this.noise(v, { dur: 0.17, type: 'bandpass', f0: 830, f1: 2170, q: 0.85, gain: 1.11, attack: 0.003 });
        this.noise(v, { start: 0.031, dur: 0.1, type: 'lowpass', f0: 690, f1: 160, q: 1, gain: 0.91, attack: 0.005 });
        this.noise(v, { dur: 0.03, type: 'highpass', f0: 3000, q: 0.7, gain: 0.5, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 110 * r, f1: 60, dur: 0.12, gain: 0.4, attack: 0.002 });
        break;
      }
      case 'guard_break': {
        const v = this.voice(bus, o, rv(0.4), lp);
        this.clang(v, 0, 380 * r, 1.3, 0.7);
        this.clang(v, 0.004, 455 * r, 0.9, 0.35);
        this.noise(v, { start: 0.02, dur: 0.18, type: 'highpass', f0: 1400, q: 0.8, gain: 0.6, attack: 0.002 });
        this.noise(v, { start: 0.03, dur: 0.08, type: 'bandpass', f0: 2200, q: 3, gain: 0.5, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 90 * r, f1: 35, dur: 0.4, gain: 0.85, attack: 0.003 });
        break;
      }
      case 'dodge': {
        const v = this.voice(bus, o, rv(0.03), lp);
        this.noise(v, { dur: 0.28, type: 'lowpass', f0: 1500 * r, f1: 350, q: 0.8, gain: 0.35, attack: 0.06 });
        this.noise(v, { start: 0.12, dur: 0.12, type: 'bandpass', f0: 500 * r, q: 1, gain: 0.25, attack: 0.01 });
        break;
      }
      case 'wet_boot': {
        // 泥を踏む膜の音。続く細かな滴は蛙と同じ高さで鳴らさない。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { type: 'lowpass', f0: 1020, f1: 190, q: 0.75, dur: 0.112, gain: 0.35, attack: 0.011 });
        this.tone(v, { type: 'sine', f0: 126 * r, f1: 42, dur: 0.08, gain: 0.23, attack: 0.005 });
        this.noise(v, { start: 0.02, type: 'bandpass', f0: 580, f1: 1830, f2: 650, q: 0.76, dur: 0.163, gain: 0.157, attack: 0.028 });
        for (let i = 0; i < 3; i++) {
          const f = rand(620, 1760);
          this.tone(v, { start: 0.04 + i * rand(0.018, 0.045), type: 'sine', f0: f, f1: f * 1.18, dur: rand(0.012, 0.027), gain: 0.039, attack: 0.002 });
        }
        break;
      }
      case 'boards': {
        // 板を叩いてから荷重で梁が軋む。
        const v = this.voice(bus, o, rv(0.09), lp);
        this.noise(v, { type: 'lowpass', f0: 1320, f1: 260, q: 1, dur: 0.054, gain: 0.31, attack: 0.002 });
        for (const [f, dur, gain] of [[94, 0.135, 0.21], [233, 0.068, 0.105], [415, 0.046, 0.063]])
          this.tone(v, { type: 'sine', f0: f * r, f1: f * r * 0.91, dur, gain, attack: 0.004 });
        this.noise(v, { start: 0.051, type: 'bandpass', f0: 760, f1: 410, q: 14, dur: rand(0.09, 0.185), gain: 0.09, attack: 0.04 });
        break;
      }
      case 'cobbles': {
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'sine', f0: 148 * r, f1: 68, dur: 0.065, gain: 0.23, attack: 0.002 });
        for (const i of [0, 1]) {
          const start = i * rand(0.039, 0.065);
          this.noise(v, { start, type: 'bandpass', f0: i ? 850 : 1820, f1: 510, q: 1.2, dur: 0.039, gain: i ? 0.26 : 0.47, attack: 0.001 });
          this.tone(v, { start, type: 'sine', f0: (i ? 321 : 622) * r, dur: 0.027, gain: 0.061, attack: 0.002 });
        }
        break;
      }
      case 'scree': {
        const v = this.voice(bus, o, rv(0.04), lp);
        this.noise(v, { type: 'lowpass', f0: 690, f1: 310, q: 0.7, dur: 0.097, gain: 0.36, attack: 0.008 });
        this.tone(v, { type: 'sine', f0: 91 * r, f1: 59, dur: 0.071, gain: 0.19, attack: 0.003 });
        for (let i = 0; i < 7; i++)
          this.noise(v, { start: i * rand(0.014, 0.026), type: 'bandpass', f0: rand(830, 3140), dur: rand(0.014, 0.028), q: 2.3, gain: 0.24 - i * 0.022, attack: 0.001 });
        break;
      }
      case 'stubble': {
        const v = this.voice(bus, o, rv(0.02), lp);
        this.noise(v, { type: 'bandpass', f0: 1230, f1: 3400, dur: 0.19, q: 0.82, gain: 0.071, attack: 0.038 });
        this.tone(v, { type: 'sine', f0: 82 * r, f1: 49, dur: 0.073, gain: 0.23, attack: 0.003 });
        for (const start of [0.016, rand(0.037, 0.065)])
          this.noise(v, { start, type: 'highpass', f0: 2370, q: 0.58, dur: 0.033, gain: rand(0.019, 0.032), attack: 0.004 });
        break;
      }
      case 'cinders': {
        const v = this.voice(bus, o, rv(0.018), lp);
        this.noise(v, { type: 'lowpass', f0: 760, f1: 98, q: 0.89, dur: 0.147, gain: 0.45, attack: 0.017 });
        this.noise(v, { start: 0.046, type: 'bandpass', f0: 2080, f1: 420, q: 2, dur: 0.184, gain: 0.09, attack: 0.047 });
        this.tone(v, { type: 'sine', f0: 63 * r, f1: 48, dur: 0.086, gain: 0.156, attack: 0.009 });
        break;
      }
      case 'step': {
        const v = this.voice(bus, o, rv(0.02), lp);
        this.noise(v, { dur: rand(0.05, 0.09), type: 'lowpass', f0: rand(380, 650), f1: 200, q: 0.8, gain: rand(0.22, 0.32), attack: 0.004 });
        this.tone(v, { type: 'sine', f0: rand(70, 95), f1: 45, dur: 0.07, gain: 0.25, attack: 0.003 });
        break;
      }
      case 'shuffle': {
        // 屍者が足を引きずる：湿った土を擦る、ゆっくり立ち上がるこすれと、置いた足の鈍い音。
        const v = this.voice(bus, o, rv(0.1), lp);
        const d = rand(0.28, 0.4);
        this.noise(v, { dur: d, type: 'bandpass', f0: 380 * r, f1: 650 * r, q: 1.2, gain: 0.5, attack: d * 0.4 });
        this.noise(v, { start: 0.05, dur: 0.05, type: 'bandpass', f0: 1100 * r, q: 3, gain: 0.14, attack: 0.01 });
        this.tone(v, { start: d * 0.8, type: 'sine', f0: 85 * r, f1: 50, dur: 0.08, gain: 0.2, attack: 0.004 });
        break;
      }
      case 'hit_shell':
      case 'carapace': {
        const v = this.voice(bus, o, rv(0.08), lp);
        this.noise(v, { dur: 0.048, type: 'bandpass', f0: 1960 * r, q: 1.5, gain: 0.98, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 464 * r, f1: 160 * r, dur: 0.072, gain: 0.39, attack: 0.002 });
        if (name === 'carapace') {
          // 前翅が割れて膜が震える。金具のような長い余韻は残さない。
          for (const start of [0.036, 0.058, 0.115]) {
            this.noise(v, { start, dur: 0.042, type: 'bandpass', f0: rand(1900, 3500) * r, q: 2.4, gain: 1.26 - start * 6, attack: 0.002 });
          }
        }
        break;
      }
      case 'pincers': {
        // 乾いた殻が触れ、刃の先だけが遅れて擦れる。
        const v = this.voice(bus, o, rv(0.065), lp);
        this.noise(v, { dur: 0.035, type: 'bandpass', f0: 2720 * r, q: 2.2, gain: 0.94, attack: 0.003 });
        this.tone(v, { type: 'sine', f0: 1050 * r, f1: 460 * r, dur: 0.049, gain: 0.21, attack: 0.001 });
        this.noise(v, { start: 0.042, dur: 0.054, type: 'highpass', f0: 3380 * r, q: 1, gain: 0.34, attack: 0.002 });
        break;
      }
      case 'bone_step': {
        // 骸骨の歩み：乾いた骨の触れ合う、高く短い二つの音と、骨の足の軽い音。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { dur: 0.018, type: 'bandpass', f0: 2400 * r, q: 4, gain: 1.2, attack: 0.001 });
        this.noise(v, { start: rand(0.03, 0.06), dur: 0.018, type: 'bandpass', f0: 3200 * r, q: 4, gain: 0.7, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 150 * r, f1: 95, dur: 0.04, gain: 0.12, attack: 0.002 });
        break;
      }
      case 'great_bell': {
        // 鳴り続ける鐘：ひびの入った大きな鐘の、低く割れた唸り。打ったところで割れた音が鳴り、長く尾を引いて揺れる。
        const v = this.voice(bus, o, rv(0.6), lp);
        this.noise(v, { dur: 0.12, type: 'bandpass', f0: 900 * r, q: 1.5, gain: 0.5, attack: 0.002 });
        for (const [f, g0, d] of [[58, 0.7, 3.2], [116, 0.4, 2.6], [139, 0.3, 2.2], [187, 0.18, 1.6], [262, 0.12, 1.1]] as const) {
          this.tone(v, { type: 'sine', f0: f * r, f1: f * r * 0.985, dur: d, gain: g0, attack: 0.004 });
        }
        break;
      }
      case 'horn': {
        // 守りの長の角笛：割れた低い音が、少し上がってから長く伸びる（列への号令）。
        const v = this.voice(bus, o, rv(0.4), lp);
        this.tone(v, { type: 'sawtooth', f0: 98 * r, f1: 110 * r, dur: 0.9, gain: 0.35, attack: 0.08 });
        this.tone(v, { type: 'sawtooth', f0: 147 * r, f1: 165 * r, dur: 0.85, gain: 0.18, attack: 0.1 });
        this.noise(v, { dur: 0.9, type: 'bandpass', f0: 420 * r, q: 2, gain: 0.12, attack: 0.1 });
        break;
      }
      case 'armor_step': {
        // 屍騎士の歩み：重い鉄靴の音と、鎧の板が触れ合う金属の鳴り。
        const v = this.voice(bus, o, rv(0.08), lp);
        this.tone(v, { type: 'sine', f0: 72 * r, f1: 45, dur: 0.12, gain: 0.45, attack: 0.003 });
        this.noise(v, { dur: 0.08, type: 'lowpass', f0: 700 * r, f1: 250, q: 0.8, gain: 0.3, attack: 0.004 });
        for (const st of [0.01, 0.045, 0.08]) this.noise(v, { start: st + rand(0, 0.01), dur: 0.03, type: 'bandpass', f0: rand(2600, 3800) * r, q: 7, gain: 0.5, attack: 0.001 });
        break;
      }
      case 'hurt': {
        const v = this.voice(bus, o, rv(0.1), lp);
        this.tone(v, { type: 'sine', f0: 110 * r, f1: 40, dur: 0.3, gain: 0.9, attack: 0.003 });
        this.noise(v, { dur: 0.12, type: 'lowpass', f0: 1100, f1: 250, q: 1, gain: 0.6, attack: 0.002 });
        // 鎧の擦れる金属音
        this.clang(v, 0.01, 720 * r, 0.25, 0.12);
        // 苦悶の息
        this.noise(v, { start: 0.05, dur: 0.3, type: 'bandpass', f0: 650 * r, f1: 420, q: 4, gain: 0.25, attack: 0.03 });
        break;
      }
      case 'startle': {
        // すぐそばの敵にはっとする：胸を打つような低い一打と、鋭く吸い込む息。
        const v = this.voice(bus, o, rv(0.2), lp);
        this.tone(v, { type: 'sine', f0: 62 * r, f1: 38, dur: 0.45, gain: 0.8, attack: 0.004 });
        this.tone(v, { type: 'triangle', f0: 124 * r, f1: 70, dur: 0.2, gain: 0.15, attack: 0.004 });
        this.noise(v, { start: 0.02, dur: 0.22, type: 'bandpass', f0: 1400 * r, f1: 2300, q: 3, gain: 0.18, attack: 0.04 });
        break;
      }
      case 'knight_down': {
        const v = this.voice(bus, o, rv(0.45), lp);
        this.tone(v, { type: 'sine', f0: 80 * r, f1: 30, dur: 0.8, gain: 1.0, attack: 0.004 });
        this.noise(v, { dur: 0.4, type: 'lowpass', f0: 900, f1: 150, q: 0.8, gain: 0.7, attack: 0.003 });
        this.clang(v, 0.05, 420 * r, 0.6, 0.3);
        this.clang(v, 0.22, 360 * r, 0.5, 0.2);
        this.bell(v, 0.4, 73 * r, 5, 0.45);
        break;
      }
      case 'bell_dawn': {
        const v = this.voice(bus, o, rv(0.7), lp);
        const f = 220 * r;
        for (let i = 0; i < 3; i++) this.bell(v, i * 2.3, f, 6, 0.55);
        break;
      }
      case 'bell_dusk': {
        const v = this.voice(bus, o, rv(0.75), lp);
        const f = 155 * r;
        for (let i = 0; i < 2; i++) this.bell(v, i * 3.0, f, 7.5, 0.6);
        break;
      }
      // 聖堂の鐘の一打（揺れる鐘が端に振れるたびに鳴る。game/settlement.ts の stepBells）。音色は夕暮れ・夜明けの鐘と同じ。
      case 'knuckle': case 'reply': case 'drop_bar': {
        const v = this.voice(bus, o, rv(0.18), lp);
        // こちらの拳は近い。戸の裏の返事は高音を落とし、閂だけは土の上で一度跳ねる。
        const wood = (start: number, hz: number, k: number, near: boolean) => {
          const p = hz * r;
          this.noise(v, { start, type: 'bandpass', f0: near ? 1260 : 521, f1: 374, q: 1.4, dur: 0.055, attack: 0.001, gain: 0.67 * k });
          this.tone(v, { start, type: 'sine', f0: p * 1.22, f1: p, dur: 0.142, attack: 0.002, gain: 0.44 * k });
          this.tone(v, { start, type: 'sine', f0: p * 1.83, f1: p * 1.78, dur: 0.094, attack: 0.003, gain: 0.2 * k });
          this.noise(v, { start, type: 'lowpass', f0: 400, f1: 103, q: 1.3, dur: 0.172, attack: 0.005, gain: 0.53 * k });
        };
        if (name === 'drop_bar') {
          this.noise(v, { dur: 0.226, type: 'bandpass', f0: 480, f1: 1062, q: 3, gain: 0.69, attack: 0.058 });
          this.clang(v, 0.14, 746 * r, 0.153, 0.11);
          wood(0.246, 109, 1.08, true); wood(0.34, 134, 0.64, true); wood(0.385, 128, 0.25, false);
          this.noise(v, { start: 0.18, dur: 0.49, type: 'bandpass', f0: 731, f1: 133, q: 1.84, gain: 0.39, attack: 0.069 });
        } else {
          wood(0, 187, 0.92, true);
          if (name === 'knuckle') {
            this.noise(v, { start: 0.162, dur: 0.175, type: 'bandpass', f0: 349, f1: 761, q: 1.1, gain: 0.43, attack: 0.045 });
            wood(0.31, 247, 0.36, false);
          } else {
            wood(0.317, 135, 0.6, false); wood(0.474, 145, 0.51, false);
            this.noise(v, { start: 0.56, dur: 0.28, type: 'bandpass', f0: 3165, f1: 974, q: 0.79, gain: 0.34, attack: 0.056 });
          }
        }
        break;
      }
      case 'linen': {
        const v = this.voice(bus, o, rv(0.19), lp);
        this.noise(v, { type: 'bandpass', f0: 940, f1: 2380, q: 0.78, dur: 0.31, attack: 0.102, gain: 0.46 });
        this.noise(v, { type: 'lowpass', start: 0.054, f0: 443, f1: 232, q: 0.7, dur: 0.44, attack: 0.146, gain: 1.32 });
        this.noise(v, { type: 'bandpass', start: 0.241, f0: 1634, f1: 481, q: 1.32, dur: 0.26, attack: 0.047, gain: 0.44 });
        break;
      }
      case 'unpin': {
        // 布をめくりきった所で、綱の先の鉄の留め金が外れる。
        const v = this.voice(bus, o, rv(0.31), lp);
        this.noise(v, { type: 'bandpass', start: 0.209, f0: 586, f1: 1041, q: 3.7, dur: 0.139, attack: 0.064, gain: 0.44 });
        this.clang(v, 0.316, 926 * r, 0.166, 0.12);
        this.noise(v, { type: 'lowpass', start: 0.364, f0: 1687, f1: 282, q: 1.3, dur: 0.111, attack: 0.002, gain: 0.48 });
        this.clang(v, 0.448, 671 * r, 0.22, 0.077);
        break;
      }
      case 'flask_down': case 'cabinet': {
        const v = this.voice(bus, o, rv(0.21), lp), put = name === 'flask_down';
        this.noise(v, { dur: put ? 0.19 : 0.41, type: 'bandpass', f0: put ? 1267 : 527, f1: 182, q: 1.2, gain: 0.39, attack: 0.046 });
        for (let i = 0; i < (put ? 1 : 4); i++) {
          const start = 0.084 + i * 0.075 + (i % 2) * 0.032;
          const p = r * (put ? 1327 : [1576, 1463, 1622, 1343][i]), k = put ? 1.11 : 0.87;
          this.noise(v, { start, dur: 0.132, type: 'lowpass', f0: 816, f1: 243, q: 1.13, gain: 0.43 * k, attack: 0.004 });
          this.tone(v, { start, dur: 0.24, type: 'sine', f0: p, f1: p * 0.997, gain: 0.104 * k, attack: 0.002 });
          this.tone(v, { start, dur: 0.12, type: 'sine', f0: p * 2.32, gain: 0.046 * k, attack: 0.001 });
          this.noise(v, { start, dur: 0.062, type: 'bandpass', f0: 4380, f1: 1240, q: 0.64, gain: 0.21 * k, attack: 0.001 });
        }
        this.tone(v, { start: put ? 0.112 : 0.377, dur: 0.128, type: 'sine', f0: 215, f1: 426, gain: 0.113, attack: 0.012 });
        break;
      }
      case 'fold_crow': case 'fold_hound': case 'fold_ewe': case 'fold_wolf': {
        // 柵の木栓が抜けた後、丸鈴の玉、首輪の双鈴、銅の鈴、割れた鉄がそれぞれ違う時間だけ鳴る。
        const v = this.voice(bus, o, rv(0.26), lp);
        this.noise(v, { dur: 0.052, type: 'bandpass', f0: 780, f1: 254, q: 2, gain: 0.37, attack: 0.001 });
        if (name === 'fold_crow') {
          for (const [at, w] of [[0.022, 1], [0.087, 0.66], [0.126, 0.29], [0.268, 0.16]]) {
            this.collar(v, at, 1073, 0.39, 0.33 * w);
            this.noise(v, { start: at, dur: 0.025, type: 'highpass', f0: 2890, q: 0.71, gain: 0.16 * w, attack: 0.001 });
          }
        } else if (name === 'fold_hound') {
          this.collar(v, 0.017, 849, 0.58, 0.32);
          this.collar(v, 0.096, 992, 0.46, 0.28);
          this.clang(v, 0.233, 1184, 0.14, 0.12);
          this.collar(v, 0.33, 849, 0.29, 0.15);
        } else if (name === 'fold_ewe') {
          this.collar(v, 0.031, 581, 1.43, 0.36);
          this.tone(v, { start: 0.032, type: 'sine', f0: 1189, dur: 1.29, gain: 0.094, attack: 0.002 });
          this.collar(v, 0.343, 581, 1.12, 0.16);
        } else {
          this.clang(v, 0.063, 331, 0.31, 0.31);
          for (const f of [365, 378]) this.collar(v, 0.064, f, 1.2, 0.24);
          this.noise(v, { start: 0.067, dur: 0.205, type: 'bandpass', f0: 880, f1: 192, q: 2.6, gain: 0.35, attack: 0.004 });
        }
        break;
      }
      case 'bell_low': case 'bell_split': case 'bell_thin': {
        // 修道院の鐘は重みの違いと、ひびの震えで聞き分ける。同じ鐘の音高は変えない。
        const v = this.voice(bus, o, rv(0.72), lp);
        if (name === 'bell_low') this.bell(v, 0, 104, 5.8, 0.44);
        else if (name === 'bell_thin') this.bell(v, 0, 365, 2.6, 0.38);
        else {
          this.bell(v, 0, 180, 1.9, 0.41);
          this.bell(v, 0.034, 186, 1.36, 0.25);
        }
        break;
      }
      case 'bell_strike': {
        const v = this.voice(bus, o, rv(0.75), lp);
        this.bell(v, 0, 155 * r, 7.5, 0.6);
        break;
      }
      case 'bell_strike_dawn': {
        const v = this.voice(bus, o, rv(0.7), lp);
        this.bell(v, 0, 220 * r, 6, 0.55);
        break;
      }
      case 'bell_alarm': {
        const v = this.voice(bus, o, rv(0.4), lp);
        const f = 330 * r;
        for (let i = 0; i < 12; i++) {
          this.bell(v, i * 0.21 + rand(0, 0.02), f * (i % 2 ? 1.0 : 1.012), 1.4, i % 2 ? 0.32 : 0.4);
        }
        break;
      }
      case 'gate_open':
      case 'gate_ajar':
      case 'gate_shut':
      case 'door_break':
      case 'wall_hit': {
        const door = name === 'door_break';
        const v = this.voice(bus, o, rv(0.25), lp);
        this.tone(v, { type: 'sine', f0: (door ? 100 : 75) * r, f1: 35, dur: door ? 0.35 : 0.45, gain: 0.9, attack: 0.003 });
        this.noise(v, { dur: 0.16, type: 'lowpass', f0: 800, f1: 200, q: 1, gain: 0.6, attack: 0.002 });
        this.noise(v, { dur: door ? 0.14 : 0.08, type: 'bandpass', f0: (door ? 1700 : 1100) * r, f1: 600, q: 2.5, gain: door ? 0.75 : 0.45, attack: 0.001 });
        const splinters = door ? 6 : 3;
        for (let i = 0; i < splinters; i++) {
          this.noise(v, { start: 0.02 + rand(0, door ? 0.25 : 0.15), dur: 0.025, type: 'bandpass', f0: rand(1500, 3500), q: 6, gain: rand(0.15, 0.4), attack: 0.001 });
        }
        break;
      }
      case 'collapse_wood':
      case 'collapse_stone': {
        // 建物が崩れ落ちる：低い地鳴りに、木なら梁が裂けて板がばらばら落ちる音、石なら石が転がり落ちる音を重ねる（崩れ落ちるアニメーションと同じ一秒足らず）。
        const stone = name === 'collapse_stone';
        const v = this.voice(bus, o, rv(0.3), lp);
        this.tone(v, { type: 'sine', f0: (stone ? 52 : 64) * r, f1: stone ? 24 : 30, dur: stone ? 1.0 : 0.9, gain: 0.75, attack: 0.02 });
        this.noise(v, { dur: stone ? 1.0 : 0.9, type: 'lowpass', f0: stone ? 320 : 420, f1: stone ? 90 : 120, q: 0.8, gain: 0.65, attack: 0.03, brown: true });
        if (!stone) {
          for (let i = 0; i < 3; i++) {
            const s = rand(0, 0.25);
            this.noise(v, { start: s, dur: 0.06, type: 'bandpass', f0: rand(900, 1600) * r, f1: 500, q: 4, gain: rand(0.35, 0.55), attack: 0.001 });
            this.tone(v, { start: s, type: 'triangle', f0: rand(180, 260) * r, f1: 90, dur: 0.12, gain: 0.3, attack: 0.002 });
          }
        }
        const bits = stone ? 14 : 10;
        for (let i = 0; i < bits; i++) {
          // 後ろほど間遠に、小さく（崩れの勢いが落ちていく）。
          const s = 0.08 + Math.pow(rand(0, 1), 0.8) * 0.8, fade = 1 - s * 0.7;
          if (stone) {
            this.noise(v, { start: s, dur: 0.03, type: 'bandpass', f0: rand(1500, 3200), q: 5, gain: rand(0.12, 0.35) * fade, attack: 0.001 });
            const f = rand(250, 500) * r;
            this.tone(v, { start: s, type: 'sine', f0: f, f1: f * 0.7, dur: 0.05, gain: 0.16 * fade, attack: 0.001 });
          } else {
            this.noise(v, { start: s, dur: 0.04, type: 'bandpass', f0: rand(600, 1400), q: 3, gain: rand(0.12, 0.3) * fade, attack: 0.001 });
            this.tone(v, { start: s, type: 'sine', f0: rand(120, 200) * r, f1: 80, dur: 0.06, gain: 0.2 * fade, attack: 0.002 });
          }
        }
        break;
      }
      case 'build': {
        const v = this.voice(bus, o, rv(0.15), lp);
        for (let i = 0; i < 3; i++) {
          const s = i * rand(0.17, 0.21);
          const hr = r * rand(0.97, 1.03);
          this.tone(v, { start: s, type: 'triangle', f0: 1250 * hr, f1: 1100 * hr, dur: 0.05, gain: 0.25, attack: 0.001 });
          this.noise(v, { start: s, dur: 0.03, type: 'bandpass', f0: 2800 * hr, q: 3, gain: 0.35, attack: 0.001 });
          this.tone(v, { start: s, type: 'sine', f0: 170 * hr, f1: 90, dur: 0.08, gain: 0.45, attack: 0.002 });
        }
        break;
      }
      case 'chop': {
        // 斧が幹に食い込む：硬く短い木の「コッ」（木の胴鳴り）と、繊維の裂ける細かい音。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'sine', f0: 170 * r, f1: 80, dur: 0.12, gain: 0.8, attack: 0.002 });
        this.tone(v, { type: 'triangle', f0: 430 * r, f1: 390 * r, dur: 0.07, gain: 0.35, attack: 0.001 });
        this.noise(v, { dur: 0.06, type: 'bandpass', f0: 950 * r, q: 3.5, gain: 0.6, attack: 0.001 });
        for (let i = 0; i < 3; i++) this.noise(v, { start: 0.02 + rand(0, 0.08), dur: 0.02, type: 'bandpass', f0: rand(2200, 3800), q: 5, gain: rand(0.1, 0.22), attack: 0.001 });
        break;
      }
      case 'mine': {
        // つるはしが石を打つ：高く鋭い「カン」と、こぼれる石くずの粒。
        const v = this.voice(bus, o, rv(0.18), lp);
        this.clang(v, 0, 2100 * r, 0.16, 0.32);
        this.noise(v, { dur: 0.03, type: 'highpass', f0: 3800, q: 0.7, gain: 0.45, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 130 * r, f1: 60, dur: 0.08, gain: 0.45, attack: 0.002 });
        for (let i = 0; i < 4; i++) this.noise(v, { start: 0.04 + rand(0, 0.16), dur: 0.03, type: 'lowpass', f0: rand(700, 1400), q: 1.2, gain: rand(0.12, 0.25), attack: 0.002 });
        break;
      }
      case 'hammer': {
        // 槌で釘と木を打つ：小さな金の「チッ」と、板の鳴る鈍い音。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'triangle', f0: 980 * r, f1: 860 * r, dur: 0.04, gain: 0.22, attack: 0.001 });
        this.noise(v, { dur: 0.025, type: 'bandpass', f0: 1700 * r, q: 3, gain: 0.35, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 220 * r, f1: 110, dur: 0.1, gain: 0.55, attack: 0.002 });
        break;
      }
      case 'anvil': {
        // 鍛冶の槌が金床を打つ：澄んだ金の響きが尾を引く。
        const v = this.voice(bus, o, rv(0.3), lp);
        this.clang(v, 0, 1250 * r, 0.9, 0.42);
        this.clang(v, 0.002, 1870 * r, 0.55, 0.2);
        this.noise(v, { dur: 0.02, type: 'highpass', f0: 5000, q: 0.7, gain: 0.4, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 180 * r, f1: 90, dur: 0.1, gain: 0.35, attack: 0.002 });
        break;
      }
      case 'hoe': {
        // 鍬が土に入る：こもった鈍い音と、ざらつく土の音。
        const v = this.voice(bus, o, rv(0.08), lp);
        this.noise(v, { dur: 0.13, type: 'lowpass', f0: 320 * r, f1: 120, q: 0.8, gain: 0.55, attack: 0.003, brown: true });
        this.tone(v, { type: 'sine', f0: 95 * r, f1: 50, dur: 0.1, gain: 0.3, attack: 0.003 });
        this.noise(v, { start: 0.02, dur: 0.06, type: 'bandpass', f0: 1800 * r, q: 1.5, gain: 0.12, attack: 0.004 });
        break;
      }
      case 'reap': {
        // 実った穂を束ねて引き抜く：乾いた茎がこすれ合うざわめきと、根の土が切れる小さな音。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { dur: 0.22, type: 'bandpass', f0: 1500 * r, f1: 2800 * r, q: 0.9, gain: 0.32, attack: 0.04 });
        this.noise(v, { start: 0.12, dur: 0.05, type: 'lowpass', f0: 420 * r, q: 0.8, gain: 0.25, attack: 0.005, brown: true });
        break;
      }
      case 'whittle': {
        // 小刀で矢柄を削る：刃が木の上を滑る、乾いた短い擦れと、削り屑の離れる小さな音。
        const v = this.voice(bus, o, rv(0.04), lp);
        this.noise(v, { dur: 0.12, type: 'bandpass', f0: 1700 * r, f1: 3000 * r, q: 1.6, gain: 0.7, attack: 0.02 });
        this.noise(v, { start: 0.1, dur: 0.025, type: 'bandpass', f0: 3600 * r, q: 3, gain: 0.35, attack: 0.001 });
        break;
      }
      case 'thrust': {
        // 槍の突き：振りより短く鋭い、空気を裂く音。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { dur: 0.12, type: 'bandpass', f0: 900 * r, f1: 3400 * r, q: 2.2, gain: 1.3, attack: 0.03 });
        break;
      }
      case 'heave': {
        // 重い石を投げ下ろす：息を吐く短い音と、重い物が空を切る低い音。
        const v = this.voice(bus, o, rv(0.08), lp);
        this.noise(v, { dur: 0.2, type: 'bandpass', f0: 520 * r, f1: 320 * r, q: 3, gain: 0.22, attack: 0.03 });
        this.noise(v, { start: 0.05, dur: 0.28, type: 'lowpass', f0: 1100 * r, f1: 280, q: 0.8, gain: 0.3, attack: 0.06 });
        break;
      }
      case 'talons': {
        // 飛び立つ時の三度の羽音と区別する。風が抜ける間に二本の爪が少しずれて引っかかる。
        const v = this.voice(bus, o, rv(0.14), lp);
        this.noise(v, { dur: 0.182, type: 'bandpass', f0: 2850 * r, f1: 790 * r, f2: 410, q: 1.4, attack: 0.014, gain: 0.66 });
        for (const start of [0, rand(0.031, 0.045)]) {
          this.noise(v, { start, dur: 0.058, type: 'bandpass', f0: 4150 * r, f1: 1360, q: 2.3, gain: 0.48, attack: 0.003 });
          this.tone(v, { start: start + 0.009, type: 'triangle', f0: 228 * r, f1: 71, dur: 0.076, gain: 0.29, attack: 0.005 });
        }
        break;
      }
      case 'claw': {
        // 屍の爪が空を掻く：刃の風切りより低く、布と腐った肉の擦れるこもった音。
        const v = this.voice(bus, o, rv(0.06), lp);
        this.noise(v, { dur: 0.2, type: 'lowpass', f0: 900 * r, f1: 260, q: 1.2, gain: 1.0, attack: 0.05 });
        this.noise(v, { start: 0.04, dur: 0.1, type: 'bandpass', f0: 420 * r, q: 2.5, gain: 0.45, attack: 0.02 });
        break;
      }
      case 'creak': {
        // 木と縄のきしみ：低くうねる軋り。
        const v = this.voice(bus, o, rv(0.2), lp);
        const d = rand(0.35, 0.6);
        this.tone(v, { type: 'sawtooth', f0: 210 * r, f1: 150 * r, dur: d, gain: 0.06, attack: d * 0.3, vibrato: [11, 18] });
        this.noise(v, { dur: d, type: 'bandpass', f0: 700 * r, f1: 520 * r, q: 7, gain: 0.3, attack: d * 0.3 });
        break;
      }
      case 'pot_break': {
        // 素焼きの壺が割れる：鈍く短い胴の「ゴッ」と、焼き物の乾いた「カシャン」、散る破片の細かな音。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'sine', f0: 210 * r, f1: 110, dur: 0.07, gain: 0.5, attack: 0.002 });
        this.noise(v, { dur: 0.09, type: 'bandpass', f0: 2400 * r, f1: 1500, q: 1.8, gain: 0.55, attack: 0.001 });
        this.tone(v, { type: 'triangle', f0: 1350 * r, f1: 1200 * r, dur: 0.05, gain: 0.12, attack: 0.001 });
        for (let i = 0; i < 6; i++) {
          const s = 0.03 + Math.pow(rand(0, 1), 0.7) * 0.28, fade = 1 - s * 1.5;
          this.noise(v, { start: s, dur: 0.02, type: 'bandpass', f0: rand(2500, 5000), q: 6, gain: rand(0.15, 0.35) * fade, attack: 0.001 });
          const f = rand(1600, 2800) * r;
          this.tone(v, { start: s, type: 'sine', f0: f, f1: f * 0.9, dur: 0.03, gain: 0.06 * fade, attack: 0.001 });
        }
        break;
      }
      case 'crate_break': {
        // 古い木箱を蹴り割る：板の鳴る「バキッ」と、裂けて落ちる板切れ。
        const v = this.voice(bus, o, rv(0.15), lp);
        this.tone(v, { type: 'sine', f0: 150 * r, f1: 70, dur: 0.14, gain: 0.7, attack: 0.002 });
        this.noise(v, { dur: 0.08, type: 'bandpass', f0: 1300 * r, f1: 700, q: 2.5, gain: 0.6, attack: 0.001 });
        for (let i = 0; i < 4; i++) {
          const s = 0.03 + rand(0, 0.22);
          this.noise(v, { start: s, dur: 0.03, type: 'bandpass', f0: rand(900, 2600), q: 4, gain: rand(0.12, 0.3), attack: 0.001 });
          this.tone(v, { start: s, type: 'sine', f0: rand(140, 230) * r, f1: 90, dur: 0.05, gain: 0.15, attack: 0.002 });
        }
        break;
      }
      case 'pick_up': {
        const v = this.voice(bus, o, rv(0.05), lp);
        this.noise(v, { dur: 0.08, type: 'bandpass', f0: 1800 * r, f1: 2600, q: 1.5, gain: 0.2, attack: 0.01 });
        this.tone(v, { start: 0.03, type: 'sine', f0: 520 * r, f1: 700 * r, dur: 0.1, gain: 0.12, attack: 0.01 });
        break;
      }
      case 'ui_open':
      case 'ui_close': {
        const open = name === 'ui_open';
        const v = this.voice(bus, o, 0.04, lp);
        this.noise(v, { dur: 0.13, type: 'bandpass', f0: (open ? 1100 : 2600) * r, f1: (open ? 2600 : 1100) * r, q: 1.2, gain: 0.18, attack: 0.04 });
        this.noise(v, { start: open ? 0.1 : 0.0, dur: 0.02, type: 'bandpass', f0: 3200 * r, q: 4, gain: 0.15, attack: 0.001 });
        break;
      }
      case 'ui_select': {
        const v = this.voice(bus, o, 0.03, lp);
        this.noise(v, { dur: 0.035, type: 'bandpass', f0: 2600 * r, q: 2.5, gain: 1.1, attack: 0.001 });
        this.tone(v, { type: 'sine', f0: 880 * r, f1: 820 * r, dur: 0.045, gain: 0.08, attack: 0.002 });
        break;
      }
      case 'wraith_shriek': {
        const v = this.voice(bus, o, rv(0.6), lp);
        const d = rand(1.1, 1.5);
        this.tone(v, { type: 'sine', f0: 1500 * r, f1: 320 * r, dur: d, gain: 0.3, attack: 0.08, vibrato: [6.5, 25] });
        this.tone(v, { type: 'sine', f0: 1510 * r * 1.5, f1: 330 * r * 1.5, dur: d * 0.8, gain: 0.08, attack: 0.1, vibrato: [5.3, 30] });
        this.noise(v, { dur: d, type: 'bandpass', f0: 2400 * r, f1: 600, q: 12, gain: 0.35, attack: 0.1 });
        break;
      }
      case 'quills': {
        // 束の根元が二度折れてから、細い棘が風を切る。刺さる音は命中時にだけ鳴らす。
        const v = this.voice(bus, o, rv(0.14), lp);
        for (const [i, t] of [0, 0.017, 0.043].entries()) {
          this.noise(v, { start: t, dur: 0.04, type: 'bandpass', f0: (1440+490*i)*r, f1: 690, q: 2.8, gain: 1.05, attack: 0.001 });
          this.tone(v, { type: 'triangle', start: t, f0: (650+140*i)*r, f1: 276, dur: 0.027, gain: 0.19, attack: 0.001 });
        }
        this.noise(v, { start: 0.029, dur: 0.23, type: 'bandpass', f0: 1640, f1: 4750*r, f2: 1170, q: 2.7, gain: 0.68, attack: 0.034 });
        break;
      }
      case 'stopper': {
        const v = this.voice(bus, o, rv(0.12), lp);
        this.tone(v, { type: 'sine', f0: 410*r, f1: 748*r, dur: 0.061, gain: 0.35, attack: 0.002 });
        this.noise(v, { start: 0.021, dur: 0.55, type: 'bandpass', f0: 2000, f1: 4130, f2: 712, q: 0.81, gain: 0.53, attack: 0.027 });
        this.clang(v, 0.31, 1530*r, 0.085, 0.08);
        break;
      }
      case 'skeleton_rattle': {
        const v = this.voice(bus, o, rv(0.15), lp);
        const n = 8 + Math.floor(Math.random() * 6);
        for (let i = 0; i < n; i++) {
          this.noise(v, { start: rand(0, 0.42), dur: 0.02, type: 'bandpass', f0: rand(1600, 3600) * r, q: 7, gain: rand(0.2, 0.45), attack: 0.001 });
        }
        this.tone(v, { start: 0.05, type: 'square', f0: 700 * r, f1: 520, dur: 0.03, gain: 0.05, attack: 0.001 });
        break;
      }
      case 'death': {
        const v = this.voice(bus, o, rv(0.7), lp);
        this.bell(v, 0, 98 * r, 6, 0.5);
        this.tone(v, { type: 'sine', f0: 49 * r, f1: 46 * r, dur: 3.2, gain: 0.35, attack: 0.4 });
        this.tone(v, { type: 'triangle', f0: 73.4 * r, f1: 69 * r, dur: 2.6, gain: 0.12, attack: 0.6 });
        break;
      }
      case 'birth': {
        const v = this.voice(bus, o, rv(0.6), lp || 4500);
        const f = 660 * r;
        this.tone(v, { type: 'sine', f0: f, dur: 2.0, gain: 0.12, attack: 0.01 });
        this.tone(v, { start: 0.18, type: 'sine', f0: f * 1.25, dur: 1.8, gain: 0.09, attack: 0.01 });
        this.tone(v, { start: 0.36, type: 'sine', f0: f * 1.5 * 1.002, dur: 1.8, gain: 0.08, attack: 0.01 });
        break;
      }
      case 'heal': {
        const v = this.voice(bus, o, rv(0.5), lp || 3500);
        this.tone(v, { type: 'sine', f0: 392 * r, f1: 440 * r, dur: 1.2, gain: 0.12, attack: 0.25 });
        this.tone(v, { type: 'sine', f0: 587 * r, f1: 660 * r, dur: 1.1, gain: 0.07, attack: 0.3 });
        this.noise(v, { dur: 0.8, type: 'bandpass', f0: 1500 * r, f1: 3000, q: 3, gain: 0.05, attack: 0.3 });
        break;
      }
      case 'bell_toll': {
        // 弔い鐘：ひびの入った古い鐘の、鈍く長い音（濁った唸りが残る）。
        const v = this.voice(bus, o, rv(0.8), lp || 2200);
        this.bell(v, 0, 82 * r, 5, 0.55);
        this.tone(v, { type: 'sine', f0: 41 * r, f1: 39 * r, dur: 3.5, gain: 0.3, attack: 0.05 });
        this.tone(v, { type: 'triangle', f0: 82 * r * 2.37, f1: 82 * r * 2.3, dur: 2.2, gain: 0.05, attack: 0.02, vibrato: [3.1, 6] });
        this.noise(v, { dur: 0.08, type: 'bandpass', f0: 900 * r, q: 2, gain: 0.25, attack: 0.002 });
        break;
      }
      case 'crow_caw': {
        // 屍喰い鴉の、しわがれた鳴き声（一声か二声）。
        const v = this.voice(bus, o, rv(0.2), lp);
        const n = Math.random() < 0.5 ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const s0 = i * rand(0.28, 0.36);
          this.tone(v, { start: s0, type: 'sawtooth', f0: 720 * r, f1: 520 * r, dur: 0.22, gain: 0.07, attack: 0.012, vibrato: [34, 30] });
          this.noise(v, { start: s0, dur: 0.22, type: 'bandpass', f0: 1500 * r, f1: 950 * r, q: 3, gain: 0.24, attack: 0.012 });
        }
        break;
      }
      case 'howl': {
        // 人狼の遠吠え：低く始まって長く上がり、震えながら下がる。喉の唸りが混じる。
        const v = this.voice(bus, o, rv(0.7), lp || 3000);
        const d = rand(2.0, 2.6);
        const up = d * 0.55;
        this.tone(v, { type: 'sawtooth', f0: 260 * r, f1: 520 * r, dur: up, gain: 0.07, attack: 0.25, vibrato: [5.2, 14] });
        this.tone(v, { type: 'sine', f0: 262 * r, f1: 525 * r, dur: up, gain: 0.22, attack: 0.25, vibrato: [5.2, 14] });
        this.tone(v, { start: up * 0.95, type: 'sawtooth', f0: 520 * r, f1: 300 * r, dur: d - up, gain: 0.07, attack: 0.03, vibrato: [6.5, 20] });
        this.tone(v, { start: up * 0.95, type: 'sine', f0: 525 * r, f1: 305 * r, dur: d - up, gain: 0.22, attack: 0.03, vibrato: [6.5, 20] });
        this.noise(v, { dur: d * 0.9, type: 'bandpass', f0: 700 * r, f1: 1300 * r, f2: 600, q: 6, gain: 0.18, attack: 0.3 });
        this.tone(v, { type: 'square', f0: 70 * r, f1: 60 * r, dur: 0.5, gain: 0.05, attack: 0.02 });
        break;
      }
      case 'torch_swap': {
        const v = this.voice(bus, o, rv(0.08), lp);
        this.noise(v, { dur: 0.45, type: 'lowpass', f0: 250 * r, f1: 1600 * r, f2: 300, q: 1.2, gain: 0.55, attack: 0.09 });
        this.tone(v, { type: 'sine', f0: 55 * r, f1: 75, dur: 0.35, gain: 0.35, attack: 0.08 });
        for (let i = 0; i < 3; i++) {
          this.noise(v, { start: rand(0.1, 0.4), dur: 0.015, type: 'highpass', f0: 3000, q: 0.7, gain: 0.12, attack: 0.001 });
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 発音の部品

  /**
   * 一回分の出力経路を作る：入力 →（距離ローパス）→ ゲイン → パン → バス、＋残響センド。
   * 呼び出し側で MAX_VOICES を確認しておくこと。
   */
  private voice(dest: AudioNode, opts: PlayOpts, reverb: number, lowpass = 0): Voice {
    const ctx = this.ctx!;
    const input = ctx.createGain();
    const v: Voice = { input, t: ctx.currentTime + 0.005, nodes: [input], end: ctx.currentTime };
    this.activeVoices++;
    let head: AudioNode = input;
    if (lowpass > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = clamp(lowpass, 200, 20000);
      head.connect(f);
      head = f;
      v.nodes.push(f);
    }
    const g = ctx.createGain();
    g.gain.value = opts.volume ?? 1;
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(opts.pan ?? 0, -1, 1);
    head.connect(g);
    g.connect(p);
    p.connect(dest);
    v.nodes.push(g, p);
    if (reverb > 0 && this.reverbIn) {
      const s = ctx.createGain();
      s.gain.value = reverb;
      p.connect(s);
      s.connect(this.reverbIn);
      v.nodes.push(s);
    }
    // 終了予定時刻が決まってから片付けを予約する
    queueMicrotask(() => this.scheduleFinish(v));
    return v;
  }

  private scheduleFinish(v: Voice): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const ms = Math.max(0, (v.end - ctx.currentTime) * 1000 + 300);
    setTimeout(() => this.finish(v), ms);
  }

  private finish(v: Voice): void {
    for (const n of v.nodes) {
      try {
        n.disconnect();
      } catch {
        /* 既に切断済み */
      }
    }
    v.nodes.length = 0;
    this.activeVoices = Math.max(0, this.activeVoices - 1);
  }

  /** 減衰エンベロープ付きゲインを作る */
  private env(v: Voice, start: number, attack: number, dur: number, peak: number, sustained = false): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t0 = v.t + start;
    const a = Math.max(0.001, Math.min(attack, dur * 0.9));
    // 開始が標本の間だと、雑音の最初の一粒だけ予約した時刻より早く出る。
    // GainNode の初期値 1 がその一粒に掛かると、小さな足音にも鋭いクリックが混じる。
    g.gain.value = EPS;
    g.gain.setValueAtTime(EPS, t0);
    if (sustained) {
      // 柱の軋みや水の唸りには、打音の後にすぐ消えず、荷重が抜けるまで響く胴がある。
      g.gain.linearRampToValueAtTime(peak * 0.62, t0 + a);
      g.gain.exponentialRampToValueAtTime(peak * 0.13, t0 + a + (dur - a) * 0.59);
    } else g.gain.exponentialRampToValueAtTime(Math.max(EPS * 2, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(EPS, t0 + dur);
    g.connect(v.input);
    v.nodes.push(g);
    v.end = Math.max(v.end, t0 + dur);
    return g;
  }

  private noise(
    v: Voice,
    p: {
      start?: number;
      dur: number;
      type: BiquadFilterType;
      f0: number;
      f1?: number;
      f2?: number;
      q: number;
      gain: number;
      attack: number;
      brown?: boolean;
    },
    sustained = false,
  ): void {
    const ctx = this.ctx!;
    const start = p.start ?? 0;
    const t0 = v.t + start;
    const src = ctx.createBufferSource();
    src.buffer = p.brown ? this.brownBuf : this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = p.type;
    f.Q.value = p.q;
    f.frequency.setValueAtTime(p.f0, t0);
    if (p.f1 !== undefined) {
      if (p.f2 !== undefined) {
        f.frequency.exponentialRampToValueAtTime(Math.max(20, p.f1), t0 + p.dur * 0.45);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, p.f2), t0 + p.dur);
      } else {
        f.frequency.exponentialRampToValueAtTime(Math.max(20, p.f1), t0 + p.dur);
      }
    }
    const g = this.env(v, start, p.attack, p.dur, p.gain, sustained);
    src.connect(f);
    f.connect(g);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + p.dur + 0.02);
    v.nodes.push(src, f);
  }

  private tone(
    v: Voice,
    p: {
      start?: number;
      type: OscillatorType;
      f0: number;
      f1?: number;
      dur: number;
      gain: number;
      attack: number;
      vibrato?: [number, number]; // [速さHz, 深さHz]
    },
  ): void {
    const ctx = this.ctx!;
    const start = p.start ?? 0;
    const t0 = v.t + start;
    const o = ctx.createOscillator();
    o.type = p.type;
    o.frequency.setValueAtTime(p.f0, t0);
    if (p.f1 !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(10, p.f1), t0 + p.dur);
    const g = this.env(v, start, p.attack, p.dur, p.gain);
    o.connect(g);
    o.start(t0);
    o.stop(t0 + p.dur + 0.02);
    v.nodes.push(o);
    if (p.vibrato) {
      const l = ctx.createOscillator();
      l.frequency.value = p.vibrato[0];
      const la = ctx.createGain();
      la.gain.value = p.vibrato[1];
      l.connect(la);
      la.connect(o.frequency);
      l.start(t0);
      l.stop(t0 + p.dur + 0.02);
      v.nodes.push(l, la);
    }
  }

  /** 青銅の鐘：非整数倍音の加算合成、長い減衰 */
  private bell(v: Voice, start: number, f: number, decay: number, gain: number): void {
    for (const [ratio, amp, dk] of BELL_PARTIALS) {
      const fr = f * ratio * rand(0.998, 1.002);
      if (fr > 9000) continue;
      this.tone(v, { start, type: 'sine', f0: fr, dur: decay * dk, gain: gain * amp, attack: 0.004 });
    }
    // 打撃音
    this.noise(v, { start, dur: 0.04, type: 'bandpass', f0: f * 4, q: 2, gain: gain * 0.3, attack: 0.001 });
  }

  /** 家畜の鈴は教会の大鐘より薄く、低い唸りよりも、口縁のわずかにずれた振動を残す。 */
  private collar(v: Voice, start: number, f: number, decay: number, gain: number): void {
    for (const [ratio, w, length] of [
      [1, 0.78, 0.89], [1.016, 0.39, 0.74], [1.65, 0.48, 1], [2.82, 0.35, 0.62],
      [3.67, 0.26, 0.41], [4.93, 0.21, 0.36], [6.17, 0.17, 0.18],
    ]) {
      this.tone(v, { start, type: 'sine', f0: f * ratio, dur: decay * length, gain: gain * w, attack: 0.0016 });
    }
    this.noise(v, { start, dur: 0.025, type: 'bandpass', f0: f * 3, q: 1.85, gain: gain * 0.52, attack: 0.001 });
  }

  /** 金属のクラン（防御・破砕） */
  private clang(v: Voice, start: number, f: number, decay: number, gain: number): void {
    CLANG_PARTIALS.forEach(([ratio, amp], i) => {
      const fr = f * ratio * rand(0.99, 1.01);
      if (fr > 12000) return;
      this.tone(v, { start, type: 'sine', f0: fr, dur: decay / (1 + i * 0.6), gain: gain * amp, attack: 0.001 });
    });
  }

  /** うめき声：鋸歯状波＋息のノイズを2つのフォルマントに通し、音程をゆらす */
  private groan(v: Voice, r: number, dur: number): void {
    const ctx = this.ctx!;
    this.activeGroans++;
    const t0 = v.t;
    const base = rand(62, 105) * r;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, t0);
    // ゆっくり不規則に揺れて、最後に落ちる
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      o.frequency.linearRampToValueAtTime(base * rand(0.85, 1.15), t0 + (dur * 0.8 * i) / steps);
    }
    o.frequency.linearRampToValueAtTime(base * 0.7, t0 + dur);
    const wob = ctx.createOscillator();
    wob.frequency.value = rand(3, 6);
    const wobA = ctx.createGain();
    wobA.gain.value = base * 0.03;
    wob.connect(wobA);
    wobA.connect(o.frequency);

    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuf;
    breath.loop = true;
    const breathG = ctx.createGain();
    breathG.gain.value = 0.25;
    breath.connect(breathG);

    const mix = ctx.createGain();
    mix.gain.value = 1;
    o.connect(mix);
    breathG.connect(mix);

    const out = this.env(v, 0, dur * 0.35, dur, 0.5);
    // 「お」→「う」へ移る2つのフォルマント
    const formants: Array<[number, number, number, number]> = [
      [rand(450, 560), rand(320, 380), 6, 1.0],
      [rand(850, 1000), rand(650, 760), 8, 0.5],
    ];
    for (const [fa, fb, q, amp] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(fa * r, t0);
      bp.frequency.linearRampToValueAtTime(fb * r, t0 + dur);
      const bg = ctx.createGain();
      bg.gain.value = amp * 2.2;
      mix.connect(bp);
      bp.connect(bg);
      bg.connect(out);
      v.nodes.push(bp, bg);
    }
    o.start(t0);
    wob.start(t0);
    breath.start(t0, Math.random());
    const stopAt = t0 + dur + 0.05;
    o.stop(stopAt);
    wob.stop(stopAt);
    breath.stop(stopAt);
    o.onended = () => {
      this.activeGroans = Math.max(0, this.activeGroans - 1);
    };
    v.nodes.push(o, wob, wobA, breath, breathG, mix);
  }

  /** 雷：低い轟きが何度かうねって遠ざかる */
  private thunder(v: Voice, intensity: number): void {
    const dur = rand(3.5, 6);
    // 近い雷は最初に割れる音
    if (intensity > 0.75) {
      this.noise(v, { dur: 0.35, type: 'lowpass', f0: 2500, f1: 400, q: 0.7, gain: 0.5 * intensity, attack: 0.005 });
    }
    this.noise(v, { dur, type: 'lowpass', f0: 220, f1: 70, q: 0.9, gain: 1.0 * intensity, attack: rand(0.15, 0.4), brown: true });
    const rolls = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < rolls; i++) {
      const s = rand(0.3, dur * 0.6);
      this.noise(v, { start: s, dur: rand(1, 2.2), type: 'lowpass', f0: rand(140, 260), f1: 60, q: 1.2, gain: rand(0.4, 0.8) * intensity, attack: rand(0.08, 0.3), brown: true });
    }
  }
}
