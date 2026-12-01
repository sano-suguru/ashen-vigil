// ゲーム全体の状態と、1 tick の進行。
// 世界にはいくつもの集落があり（設計書 §3）、騎士の近くの集落だけを住民一人ずつ動かす（詳しさの切り替え）。
import { Rng } from '../core/rng';
import { dist } from '../core/math';
import { World, GEN_VERSION } from '../world/world';
import { FlowField } from '../world/nav';
import { SAVE_KEY, EXPLORE_W, EXPLORE_H, EXPLORE_CELL } from './constants';
import { ringLv, ringR, segAngle } from './ring';
import { AGE_DAYS, type Clock, isNight, dayLen, nightLen, clockText, seasonOf, seasonStart, setSeasonPlan, setEraBase, eraOf, eraText, yearName } from './time';
import * as Lore from './lore';
import * as Tips from './tips';
import type { BirthKind } from './types';
import type { Building, BuildingType, Resident, Undead, Animal, Knight, LogEntry, Weather, LifeNote, Drop, SiteState, Settlement, NpcKnight, Site, Pile, Corpse, Remains, Deed, Scorch, PersonRecord, YearMark } from './types';
import { kanjiNum, type LoreRecord } from '../world/history';
import type { UndeadKind } from '../art/pixels';
import { BUILD_DEFS, isWall } from './buildings';
import type { SfxName } from '../audio/audio';
import { LOOK_COUNTS, type Job } from '../art/pixels';
import { MALE_NAMES, FEMALE_NAMES } from './lines';
import * as Village from './village';
import * as Residents from './residents';
import * as KnightSys from './knight';
import * as UndeadSys from './undead';
import * as Wildlife from './wildlife';
import * as Expedition from './expedition';
import * as Places from './settlement';
import * as Life from './life';
import * as Travel from './travel';
import * as Npc from './npc';
import * as Funeral from './funeral';
import * as Records from './records';
import * as Birth from './birth';
import * as Miasma from './miasma';
import * as Hero from './hero';
import * as Skills from './skills';
import * as Jobs from './jobs';
import * as Events from './events';
import { IRON_PER_PILE } from '../world/world';
import { KIND_HOUSES } from './character';
import { TRAITS } from '../world/traits';

export interface Fx {
  kind: 'slash' | 'spark' | 'blood' | 'dust' | 'text' | 'burn' | 'heal' | 'sweep' | 'ash' | 'mud' | 'gas';
  x: number;
  y: number;
  z: number;
  t: number;
  life: number;
  angle?: number;
  text?: string;
  color?: string;
}

export interface SfxEvent {
  name: SfxName;
  x: number | null;
  y: number | null;
  volume?: number;
}

/** 新しい世界の始め方（設計書 §26）。 */
export interface GameOpts {
  /** 主人公の生まれ。'lottery' でくじを引く。省略時は「生まれつき縛られた者」（今までの騎士と同じ始まり）。 */
  birth?: BirthKind | 'lottery';
  /** その世界で初めての一生（穏やかな生まれだけを引く。§26 A）。 */
  first?: boolean;
}

/** 一生が終わった（振り返りを待っている）。 */
export interface LifeOver {
  rid: number;
  day: number;
  cause: string;
}

export interface SaveData {
  /** 3 = 第4段階、4 = 第5段階（設計書 §19）、5 = 第6段階（§26）。 */
  version: 3 | 4 | 5;
  seed: number;
  /** 世界の作り方の版（なければ第4段階の 4）。 */
  genVersion?: number;
  clock: Clock;
  rng: number;
  nextId: number;
  props: number[];
  settlements: Settlement[];
  boundSid: number;
  buildings: Building[];
  residents: Resident[];
  npcs: NpcKnight[];
  undead: Undead[];
  animals: Animal[];
  knight: Knight;
  log: LogEntry[];
  chronicle: LogEntry[];
  weather: Weather;
  weatherDay: number;
  explored: string;
  sites: boolean[];
  extraSites: Site[];
  extraPiles: Pile[];
  fallen: boolean;
  stats: { killed: number; deaths: number; births: number };
  piles: number[];
  drops: Drop[];
  siteState: SiteState[];
  nextFoundDay: number;
  loreSeen: string[];
  sighted: number[];
  townBag: number[];
  // ---- 第5段階（設計書 §19） ----
  corpses?: Corpse[];
  remains?: Remains[];
  deeds?: Deed[];
  extraLore?: LoreRecord[];
  missingRest?: boolean;
  scorches?: Scorch[];
  riverMode?: World['riverMode'];
  /** 前の世界から来る人物（まだ門に着いていない）。 */
  incoming?: PersonRecord[];
  /** この世界の記録で開いた頁（陥落した集落の ID）。 */
  fallSeen?: number[];
  /** 名もない骨を置いた（§20）。 */
  bonesPlaced?: boolean;
  /** 住民の助言（§21）：もう聞いた場面と、言う機会を待っている場面。 */
  tipsSeen?: string[];
  tipsPending?: string[];
  // ---- 第6段階（設計書 §26） ----
  lifeOver?: LifeOver | null;
  life?: LifeState;
  // ---- 暦（設計書 §27） ----
  yearMarks?: YearMark[];
}

/** 一生と一生をまたいで覚えること（§26）。 */
export interface LifeState {
  /** この世界で生きた主人公（住民 ID。古い順）。 */
  lives: number[];
  /** 最後に時を流した日（次に流せるのは一年＝二日の後）。 */
  flowDay: number;
  /** 同じ季節の子（住民 ID）。 */
  peers: number[];
  /** 主人公の一生が始まった日（乗り移った日）。 */
  since: number;
  /** 儀式の機会で止めた（集落と、騎士がいなくなった日）。 */
  riteSeen?: string[];
  /** 最後に結婚の申し出が来た日。 */
  proposalDay?: number;
  /** 老いの最期の日（この日の夕暮れに息を引き取る）。 */
  lastDay?: number;
  /** 珍しい経歴が、この世界で何人に出たか。 */
  titles?: Record<string, number>;
  /** 振り返りで経歴を数え終えた人。 */
  counted?: number[];
}

export class Game {
  world: World;
  rng: Rng;
  clock: Clock = { day: 1, t: 0 };
  nextId = 1;
  settlements: Settlement[] = [];
  /** プレイヤーの騎士が縛られている集落。 */
  boundSid = 0;
  buildings: Building[] = [];
  residents: Resident[] = [];
  npcs: NpcKnight[] = [];
  undead: Undead[] = [];
  animals: Animal[] = [];
  knight: Knight;
  log: LogEntry[] = [];
  chronicle: LogEntry[] = [];
  weather: Weather = 'cloudy';
  weatherDay = 1;
  /** ミニマップの踏破（32 単位ごと）。 */
  explored: Uint8Array;
  fallen = false;
  stats = { killed: 0, deaths: 0, births: 0 };
  /** 瓦礫ごとの、残っている鉄。 */
  piles: number[] = [];
  /** 騎士が倒れて落とした物。 */
  drops: Drop[] = [];
  /** 場所ごとの状態。 */
  siteState: SiteState[] = [];
  /** 次に新しい集落が開かれてよい日。 */
  nextFoundDay = 5;
  /** 開いた古い記録（設計書 §17）。 */
  loreSeen: string[] = [];
  /** 見えた目印（場所 ID）。 */
  sighted: number[] = [];
  /** 流れ者の生まれた町のくじ袋。 */
  townBag: number[] = [];
  /** 弔われていない亡骸（設計書 §19）。 */
  corpses: Corpse[] = [];
  /** 骨（起き上がって討たれた者など）。 */
  remains: Remains[] = [];
  /** 遊んでいる間に起きたこと（住民の言葉・流れ者の身の上の元）。 */
  deeds: Deed[] = [];
  /** 遊んでいる間に書き加わった古い記録（行方知れずの騎士の最期・前の世界の言い伝え）。 */
  extraLore: LoreRecord[] = [];
  /** 行方知れずの騎士を弔った。 */
  missingRest = false;
  /** 前の世界・書き出した記録から来る人物（数日のうちに門に来る）。 */
  incoming: PersonRecord[] = [];
  /** 「この世界の記録」に載った、陥落した集落。 */
  fallSeen: number[] = [];
  /** 住民の助言（§21）。 */
  tipsSeen: Tips.TipId[] = [];
  tipsPending: Tips.TipId[] = [];
  /** 主人公の一生が終わり、振り返りを待っている（§26 C）。 */
  lifeOver: LifeOver | null = null;
  /** 一生と一生をまたいで覚えること（§26）。 */
  life: LifeState = { lives: [], flowDay: -99, peers: [], since: 1 };
  /** 年に名前を付ける出来事（§27）。 */
  yearMarks: YearMark[] = [];
  /** 夕暮れの時点で、自分の集落で死んでいた人の数（一夜の死者を数える。保存しない）。 */
  private duskDead = -1;
  /** 時が流れている（§26 D。保存しない）。 */
  flowing: import('./flow').FlowState | null = null;

  // ---- 保存しない一時的な状態 ----
  /** 建てる場所が見つからなかった（集落と種類ごとに、その日）。同じ日に何度も探さない。 */
  planFail = new Map<string, number>();
  jobT = 0;
  /** 主人公が決めるのを待っている、感染した家族（匿うか外へ出すか。§26 K）。 */
  pendingHide: number[] = [];
  /** 集落ごとのアンデッドの流れ場。 */
  flows = new Map<number, FlowField>();
  flowDirty = true;
  flowTimer = 0;
  navDirty = true;
  /** 住民一人ずつ動かしている集落。 */
  detailed = new Set<number>();
  detailT = 0;
  fx: Fx[] = [];
  /** 膨れ屍が破れて広がった瘴気（設計書 §28）。hit は、もう感染の見込みを引いた住民。保存しない。 */
  gas: { x: number; y: number; r: number; t: number; life: number; hit: number[] }[] = [];
  sfx: SfxEvent[] = [];
  /** 画面に出す通知（UI が拾う）。 */
  toasts: string[] = [];
  /** 新しい記録（UI が拾う）。 */
  newLog: LogEntry[] = [];
  shake = 0;
  lightning = 0;
  /** 騎士が倒れた直後などの演出用。 */
  banner: { text: string; sub: string; t: number } | null = null;
  /** 休息による早送り中（夕方まで休む・家で朝まで籠もる。§26）。 */
  resting: false | 'dusk' | 'dawn' = false;
  /** 最近話した言葉（同じ言葉が続かないように。§15 の 4）。 */
  lineBag: string[] = [];
  private bIndex = new Map<number, Building>();
  private rIndex = new Map<number, Resident>();
  private bBySid = new Map<number, Building[]>();
  private rBySid = new Map<number, Resident[]>();
  private bDirty = true;
  private rDirty = true;

  constructor(seed: number, save?: SaveData, opts: GameOpts = {}) {
    Tips.reset();
    this.world = new World(seed, save ? save.genVersion ?? 4 : GEN_VERSION);
    const w = this.world.mods.winterDays;
    setSeasonPlan([2, 2, 2, w]);
    setEraBase(this.world.history.yearsAgo);
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.explored = new Uint8Array(EXPLORE_W * EXPLORE_H);
    this.knight = KnightSys.createKnight(this.world.vx, this.world.vy + 30);
    this.piles = this.world.piles.map((p) => p.iron ?? IRON_PER_PILE);
    this.siteState = this.world.sites.map(() => ({ wood: 0, stone: 0, guardDay: 0, lordDownDay: 0 }));
    if (save) this.load(save);
    else this.setupNew(opts);
    this.navDirty = true;
    Life.updateDetail(this, true);
  }

  id(): number {
    return this.nextId++;
  }

  /** 乗り移っている住民 ID（いなければ -1）。 */
  get heroRid(): number {
    return this.knight.rid ?? -1;
  }

  /** 新しい世界の、最初の一生を始める（§26 A）。 */
  private beginLife(opts: GameOpts): void {
    const birth = opts.birth ?? 'bound';
    if (birth === 'bound') {
      const r = Hero.createBound(this, this.home, 15, `${this.home.name}の焼け残った聖堂で、縛られた騎士として目覚めた。`);
      this.life = { lives: [r.id], flowDay: -99, peers: [], since: this.clock.day };
      return;
    }
    Birth.beginWorld(this, birth, !!opts.first);
  }

  // ---- 集落・建物・住民の引き方 ----

  /** 縛られている集落。 */
  get home(): Settlement {
    return this.settlements[this.boundSid];
  }

  settlement(id: number | null | undefined): Settlement | undefined {
    return id == null || id < 0 ? undefined : this.settlements[id];
  }

  /** 縛られている集落の聖堂。 */
  get chapel(): Building | undefined {
    return Places.chapelOf(this, this.home);
  }

  /** 縛られている集落の、生きている住民。 */
  get living(): Resident[] {
    return this.rOf(this.home);
  }

  /** 集落の建物。 */
  bOf(s: Settlement): Building[] {
    if (this.bDirty) {
      this.bBySid.clear();
      for (const b of this.buildings) {
        let l = this.bBySid.get(b.sid);
        if (!l) this.bBySid.set(b.sid, (l = []));
        l.push(b);
      }
      this.bDirty = false;
    }
    return this.bBySid.get(s.id) ?? [];
  }

  /** 集落の、生きている住民（旅に出ている者を除く）。 */
  rOf(s: Settlement): Resident[] {
    if (this.rDirty) {
      this.rBySid.clear();
      for (const r of this.residents) {
        if (!r.alive || r.sid < 0 || r.trip || r.sworn) continue;
        let l = this.rBySid.get(r.sid);
        if (!l) this.rBySid.set(r.sid, (l = []));
        l.push(r);
      }
      this.rDirty = false;
    }
    return this.rBySid.get(s.id) ?? [];
  }

  /** 住民の集落が変わった・旅に出た・死んだ時に呼ぶ。 */
  residentsChanged(): void {
    this.rDirty = true;
  }

  get night(): boolean {
    return isNight(this.clock);
  }

  timeText(): string {
    return clockText(this.clock);
  }

  // ---- 新しい世界 ----

  private setupNew(opts: GameOpts): void {
    Places.setupWorld(this);
    this.beginLife(opts);
    Lore.reveal(this, 'start', true);
    const home = this.world.history.towns.find((t) => t.home);
    if (home) Lore.reveal(this, `town:${home.id}`, true);
    this.addLog(`この世界は、${this.world.traits.map((t) => TRAITS[t].name).join('であり、')}。`, 'info', true);
    const hs = this.settlement(Hero.heroOf(this)?.sid ?? this.boundSid);
    if (hs === this.settlements[0]) this.addLog(`聖堂の鐘が鳴る。${hs.name}の生き残りは${this.rOf(hs).length}人。日が沈むまでに備えを。`, 'info', true);
    else if (hs) this.addLog(`${hs.name}の朝。昨夜、${this.settlements[0].name}が落ちたという。`, 'info', true);
    Wildlife.populate(this);
    this.rollWeather();
    Miasma.initAll(this);
    Miasma.placeBones(this);
    Funeral.updateBlight(this, false);
    Records.arriveFromPast(this);
  }

  makeResident(sid: number, sex: 'm' | 'f', age: number, job: Job, origin: Resident['origin'], x: number, y: number, name?: string, rng: Rng = this.rng): Resident {
    const used = new Set(this.residents.filter((r) => r.alive).map((r) => r.name));
    const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !used.has(n));
    const r: Resident = {
      id: this.id(),
      sid,
      name: name ?? rng.pick(pool.length ? pool : sex === 'm' ? MALE_NAMES : FEMALE_NAMES),
      sex,
      age,
      job: age < 15 ? 'none' : job,
      look: {
        sex,
        age: age < 15 ? 'child' : age >= 55 ? 'elder' : 'adult',
        job: age < 15 ? 'none' : job,
        hair: rng.int(0, LOOK_COUNTS.hair - 1),
        skin: rng.int(0, LOOK_COUNTS.skin - 1),
        cloth: rng.int(0, LOOK_COUNTS.cloth - 1),
      },
      x, y, dir: 0, moving: false, anim: 0,
      hp: 100, satiety: 80, energy: 90,
      homeId: null, spouseId: null, parents: [null, null], children: [],
      alive: true, origin, record: [], inside: null,
      state: 'idle', task: null, path: [], carrying: null,
      postX: null, postY: null, cooldown: 0, attackT: 0, hurtT: 0,
      sayText: null, sayT: 0, thinkT: rng.range(0, 2), lastAte: 0, bornDay: this.clock.day - Math.round(age * AGE_DAYS),
    };
    // 年齢と務めの分だけ、技が身についている（§26 E）。
    Skills.seedFromLife(r);
    this.residents.push(r);
    this.rIndex.set(r.id, r);
    this.rDirty = true;
    return r;
  }

  addBuilding(s: Settlement, type: BuildingType, x: number, y: number, rot: number, done: boolean, ring?: number): Building {
    const def = BUILD_DEFS[type];
    const variant = type === 'house' ? this.rng.pick(KIND_HOUSES[s.kind] ?? [0, 1, 2, 3]) : 0;
    const b: Building = {
      id: this.id(), sid: s.id, type, x, y, rot, w: def.w, d: def.d, variant,
      hp: def.maxHp, maxHp: def.maxHp, progress: done ? 1 : 0, supplied: done, broken: false,
      ring, occupants: [], doorX: x, doorY: y + def.d / 2 + 6,
    };
    if (type === 'farm') b.growth = 0;
    if (isWall(type)) {
      b.doorX = x;
      b.doorY = y;
    }
    this.buildings.push(b);
    this.bIndex.set(b.id, b);
    this.bDirty = true;
    this.navDirty = true;
    this.flowDirty = true;
    return b;
  }

  removeBuilding(b: Building): void {
    this.buildings = this.buildings.filter((o) => o !== b);
    this.bIndex.delete(b.id);
    this.bDirty = true;
    this.navDirty = true;
    this.flowDirty = true;
  }

  building(id: number | null): Building | undefined {
    return id == null ? undefined : this.bIndex.get(id);
  }
  resident(id: number | null): Resident | undefined {
    return id == null ? undefined : this.rIndex.get(id);
  }
  npc(id: number | null): NpcKnight | undefined {
    return id == null ? undefined : this.npcs.find((n) => n.id === id);
  }

  /** 柵の輪の区画 i の位置（lv は輪の段。既定はいまの輪）。 */
  ringPos(s: Settlement, i: number, lv = ringLv(s)): { x: number; y: number; rot: number } {
    const a = segAngle(i, lv), r = ringR(s, lv);
    return { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, rot: a + Math.PI / 2 };
  }

  // ---- 記録 ----

  addLog(text: string, kind: LogEntry['kind'] = 'info', chronicle = false): void {
    const e: LogEntry = { day: this.clock.day, time: this.timeText(), text, kind };
    this.log.push(e);
    if (this.log.length > 200) this.log.shift();
    this.newLog.push(e);
    if (chronicle) this.chronicle.push(e);
  }

  /** 遠くの集落の出来事：画面のできごとには出さず、年代記にだけ残す。 */
  addChronicle(text: string, kind: LogEntry['kind'] = 'info'): void {
    this.chronicle.push({ day: this.clock.day, time: this.timeText(), text, kind });
  }

  /** 集落の出来事を記す。騎士が近くにいる集落はできごとに出し、遠くの集落は年代記にだけ残す。 */
  report(s: Settlement | undefined, text: string, kind: LogEntry['kind'] = 'info', chronicle = false): void {
    if (!s || this.detailed.has(s.id) || s.id === this.boundSid) this.addLog(text, kind, chronicle);
    else if (chronicle) this.addChronicle(text, kind);
  }

  /** その年の名前の候補を残す（§27）。rank が小さいほど大きな出来事（1 陥落・2 祭壇・3 開く・4 騎士・5 一夜の死者）。 */
  markYear(rank: number, text: string, day = this.clock.day): void {
    this.yearMarks.push({ day, rank, text });
  }

  /** 自分の集落で死んだ人の数。 */
  private ownDead(): number {
    let n = 0;
    for (const r of this.residents) if (!r.alive && (r.sid === this.boundSid || r.restSid === this.boundSid)) n++;
    return n;
  }

  note(r: Resident, text: string): void {
    const n: LifeNote = { day: this.clock.day, text, age: Math.floor(r.age) };
    r.record.push(n);
    if (r.record.length > 60) r.record.splice(1, 1);
  }

  play(name: SfxName, x: number | null = null, y: number | null = null, volume?: number): void {
    if ((this.resting || this.flowing) && name !== 'bell_dusk') return;
    if (this.flowing) return;
    if (x != null && y != null && dist(x, y, this.knight.x, this.knight.y) > 900) return;
    this.sfx.push({ name, x, y, volume });
  }

  addFx(f: Omit<Fx, 't'>): void {
    if (this.resting || this.flowing) return;
    if (dist(f.x, f.y, this.knight.x, this.knight.y) > 900) return;
    this.fx.push({ ...f, t: 0 });
  }

  spawnUndead(kind: UndeadKind, x: number, y: number, siteId: number): Undead {
    return UndeadSys.spawn(this, kind, x, y, siteId);
  }

  // ---- 進行 ----

  /** 1 tick 進める。dt は秒。 */
  update(dt: number, input: KnightSys.KnightInput | null): void {
    if (this.fallen) return;
    const wasNight = this.night;
    const prevDay = this.clock.day;
    this.clock.t += dt;
    const total = dayLen(this.clock.day) + nightLen(this.clock.day);
    if (this.clock.t >= total) {
      this.clock.t -= total;
      this.clock.day++;
    }
    if (this.clock.day !== prevDay) this.onDawn();
    else if (!wasNight && this.night) this.onDusk();

    this.detailT -= dt;
    if (this.detailT <= 0) {
      this.detailT = 0.5;
      Life.updateDetail(this, false);
    }

    if (this.navDirty) {
      Village.rebuildNav(this);
      this.navDirty = false;
      this.flowDirty = true;
    }
    this.flowTimer -= dt;
    if (this.flowDirty && this.flowTimer <= 0) {
      UndeadSys.computeFlows(this);
      this.flowDirty = false;
      this.flowTimer = 0.8;
    }

    KnightSys.update(this, dt, input);
    Hero.update(this, dt);
    Funeral.update(this);
    Npc.update(this, dt);
    Expedition.update(this);
    Village.update(this, dt);
    Residents.update(this, dt);
    Travel.update(this, dt);
    Life.update(this, dt);
    UndeadSys.update(this, dt);
    UndeadSys.updateGas(this, dt);
    Wildlife.update(this, dt);
    this.updateExplored();
    Lore.update(this, dt);
    Tips.update(this, dt);
    this.jobT -= dt;
    if (this.jobT <= 0) { this.jobT = 1; Jobs.ringBells(this); Events.daily(this); }

    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);
    this.shake = Math.max(0, this.shake - dt * 3);
    this.lightning = Math.max(0, this.lightning - dt * 2.5);
    if (this.weather === 'storm' && this.rng.chance(dt / 14)) {
      this.lightning = 1;
      this.play('thunder');
    }
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > 5) this.banner = null;
    }
  }

  private onDusk(): void {
    this.duskDead = this.ownDead();
    this.play('bell_dusk');
    this.addLog('日が沈む。門を閉ざし、灯りをともせ。', 'info');
    UndeadSys.beginNight(this);
    Jobs.keepVigil(this);
    Funeral.onDusk(this, (r, cause) => Residents.die(this, r, cause, true));
    Residents.onDusk(this);
    Travel.onDusk(this);
    KnightSys.onDusk(this);
    Npc.onDusk(this);
    Hero.onDusk(this);
  }

  private onDawn(): void {
    this.play('bell_dawn');
    const lost = UndeadSys.endNight(this);
    this.addLog(`夜が明けた。${this.clock.day}日目の朝。${lost}`, 'good', true);
    // 自分の集落で、一夜に三人以上が死んだ：その年の名前の候補（§27）。
    const own = this.settlement(this.boundSid);
    const n = this.duskDead >= 0 ? this.ownDead() - this.duskDead : 0;
    if (own && n >= 3) this.markYear(5, `${own.name}で、一夜に${kanjiNum(n)}人が死んだ`, this.clock.day - 1);
    this.duskDead = -1;
    KnightSys.onDawn(this);
    Npc.onDawn(this);
    Npc.abstractAssault(this);
    Npc.ritual(this);
    Npc.armKnights(this);
    Npc.haulIron(this);
    Village.onDawn(this);
    Residents.onDawn(this);
    Travel.onDawn(this);
    if (seasonStart(this.clock.day)) {
      // 年の変わり目（一年はひとつの季節。§27）。
      Residents.ageUp(this);
      const s = seasonOf(this.clock.day);
      const msg = ['土が緩む。', '夜が短い。', '刈り入れの時だ。', '畑は凍り、夜が長くなる。'][s];
      this.addLog(`${eraText(eraOf(this.clock.day))}、${yearName(this.clock.day)}が来た。${msg}`, 'info', true);
    }
    Life.onDawn(this);
    Travel.peddle(this);
    Skills.daily(this);
    this.rollWeather();
    Funeral.onDawn(this);
    Events.onDawn(this);
    Events.heroDawn(this);
    // 薬草のない集落の感染者：住民は外の小屋へ移せと求める。主人公の家族なら、主人公が決める（§26 K）。
    for (const r of Events.demands(this)) if (!this.pendingHide.includes(r.id)) this.pendingHide.push(r.id);
    Records.onDawn(this, (rec) => Travel.spawnLegacy(this, rec));
    Wildlife.populate(this);
  }

  rollWeather(): void {
    const s = seasonOf(this.clock.day);
    const r = this.rng.next();
    let w: Weather;
    if (s === 3) w = r < 0.45 ? 'snow' : r < 0.8 ? 'cloudy' : 'clear';
    else if (s === 1) w = r < 0.45 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.88 ? 'rain' : 'storm';
    else w = r < 0.3 ? 'clear' : r < 0.6 ? 'cloudy' : r < 0.87 ? 'rain' : 'storm';
    // 霧（第5段階の新しい天候）：春と秋の朝に多く、霧の世界ではさらに多い（設計書 §19）。
    const pFog = (s === 0 || s === 2 ? 0.14 : s === 3 ? 0.05 : 0.06) * (this.world.traits.includes('fog') ? 2.2 : 1);
    if (w !== 'storm' && this.rng.chance(pFog)) w = 'fog';
    this.weather = w;
    this.weatherDay = this.clock.day;
    this.applyWeather();
  }

  /** 天候と季節を、歩み・川に効かせる（設計書 §19）。 */
  applyWeather(): void {
    const s = seasonOf(this.clock.day);
    this.world.snowMul = this.weather === 'snow' ? 0.85 : 1;
    const mode = s === 3 ? 'frozen' : s === 0 || this.weather === 'storm' ? 'flood' : 'normal';
    if (this.world.setRiverMode(mode)) {
      this.navDirty = true;
      this.flowDirty = true;
      // 解けた川の上にいた者を岸へ。
      KnightSys.unstick(this);
      if (mode === 'frozen') this.addLog('川が凍った。氷の上なら、どこでも渡れる。死者も渡ってくる。', 'info', true);
      else if (mode === 'flood') this.addLog(s === 0 ? '雪解けの水で川が増した。浅瀬は渡れない。橋を探せ。' : '大雨で川が増した。浅瀬は渡れない。', 'info');
      else this.addLog('川の水が引いた。浅瀬がまた渡れる。', 'info');
    }
  }

  private updateExplored(): void {
    const k = this.knight;
    const cx = Math.floor(k.x / EXPLORE_CELL), cy = Math.floor(k.y / EXPLORE_CELL);
    // 画面に見えている広さほど（世界が広くなったので、第2段階より広く）。
    for (let dy = -11; dy <= 11; dy++)
      for (let dx = -11; dx <= 11; dx++) {
        if (dx * dx + dy * dy > 121) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= EXPLORE_W || y >= EXPLORE_H) continue;
        this.explored[x + y * EXPLORE_W] = 1;
      }
  }

  seen(x: number, y: number): boolean {
    const cx = Math.floor(x / EXPLORE_CELL), cy = Math.floor(y / EXPLORE_CELL);
    if (cx < 0 || cy < 0 || cx >= EXPLORE_W || cy >= EXPLORE_H) return false;
    return this.explored[cx + cy * EXPLORE_W] === 1;
  }

  /** 住民が全員死んだ集落は陥落する。すべての集落が落ちたら世界は終わる。 */
  checkFall(s?: Settlement): void {
    if (s && !s.fallen && this.rOf(s).length === 0) Places.fall(this, s);
    if (this.fallen) return;
    if (this.settlements.every((o) => o.fallen) && !this.residents.some((r) => r.alive && r.trip?.kind === 'pioneer')) {
      this.fallen = true;
      this.addLog('生き残りの集落は、すべて落ちた。この世界に、灯はもうない。', 'death', true);
    }
  }

  /** 縛られた騎士が倒れたまま、聖堂も崩れていた：その一生は終わる（§26 C。世界は続く）。 */
  endByChapel(): void {
    const r = Hero.heroOf(this);
    if (!r || !r.alive || this.fallen) return;
    this.addLog('聖堂は崩れ、騎士はもう目覚めない。', 'death', true);
    this.markYear(4, `騎士${r.name}が倒れた`);
    Residents.die(this, r, '聖堂は崩れ、もう目覚めなかった');
  }

  nearestStore(s: Settlement, x: number, y: number): Building | undefined {
    let best: Building | undefined, bd = 1e9;
    for (const b of this.bOf(s)) {
      if ((b.type !== 'storehouse' && b.type !== 'chapel') || b.progress < 1 || b.broken) continue;
      const d = dist(x, y, b.doorX, b.doorY);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---- 保存 ----

  save(): SaveData {
    return {
      version: 5,
      seed: this.world.seed,
      genVersion: this.world.genVersion,
      clock: { ...this.clock },
      rng: this.rng.state,
      nextId: this.nextId,
      props: this.world.props.map((p) => p.amount),
      settlements: this.settlements,
      boundSid: this.boundSid,
      buildings: this.buildings,
      residents: this.residents,
      npcs: this.npcs,
      undead: this.undead,
      animals: this.animals,
      knight: this.knight,
      log: this.log.slice(-80),
      chronicle: this.chronicle,
      weather: this.weather,
      weatherDay: this.weatherDay,
      explored: encodeBits(this.explored),
      sites: this.world.sites.slice(0, this.world.genSiteCount).map((s) => s.purified),
      extraSites: this.world.sites.slice(this.world.genSiteCount),
      extraPiles: this.world.piles.slice(this.world.genPileCount),
      fallen: this.fallen,
      stats: this.stats,
      piles: this.piles,
      drops: this.drops,
      siteState: this.siteState,
      nextFoundDay: this.nextFoundDay,
      loreSeen: this.loreSeen,
      sighted: this.sighted,
      townBag: this.townBag,
      corpses: this.corpses,
      remains: this.remains,
      deeds: this.deeds.slice(-80),
      extraLore: this.extraLore,
      missingRest: this.missingRest,
      scorches: this.world.scorches,
      riverMode: this.world.riverMode,
      incoming: this.incoming,
      fallSeen: this.fallSeen,
      bonesPlaced: true,
      tipsSeen: this.tipsSeen,
      tipsPending: this.tipsPending,
      lifeOver: this.lifeOver,
      life: this.life,
      yearMarks: this.yearMarks,
    };
  }

  private load(s: SaveData): void {
    this.clock = { ...s.clock };
    this.rng.state = s.rng;
    this.nextId = s.nextId;
    s.props.forEach((a, i) => {
      const p = this.world.props[i];
      if (!p) return;
      p.amount = a;
      if ((p.kind === 'tree') && a <= 0) p.kind = 'stump';
    });
    for (const st of s.extraSites) this.world.sites.push(st);
    for (const p of s.extraPiles) this.world.piles.push(p);
    s.sites.forEach((p, i) => { if (this.world.sites[i]) this.world.sites[i].purified = p; });
    this.settlements = s.settlements;
    this.boundSid = s.boundSid;
    // 後から変わった地面（集落の誕生と陥落）を描き直す。
    for (const st of this.settlements) {
      this.world.openSettlement(st.x, st.y, ringR(st) + 30);
      if (st.fallen) this.world.burnSettlement(st.x, st.y);
    }
    this.world.groundDirty.length = 0;
    this.world.rebuildBaseNav();
    this.buildings = s.buildings;
    this.residents = s.residents;
    this.npcs = s.npcs;
    for (const b of this.buildings) this.bIndex.set(b.id, b);
    for (const r of this.residents) this.rIndex.set(r.id, r);
    this.bDirty = this.rDirty = true;
    this.undead = s.undead;
    this.animals = s.animals;
    this.knight = { ...KnightSys.createKnight(0, 0), ...s.knight };
    this.knight.gear = { ...KnightSys.createKnight(0, 0).gear, ...this.knight.gear };
    this.knight.equip = { ...KnightSys.createKnight(0, 0).equip, ...this.knight.equip };
    this.log = s.log;
    this.chronicle = s.chronicle;
    this.weather = s.weather;
    this.weatherDay = s.weatherDay;
    decodeBits(s.explored, this.explored);
    this.fallen = s.fallen;
    this.stats = s.stats;
    this.piles = this.world.piles.map((p, i) => s.piles[i] ?? p.iron ?? IRON_PER_PILE);
    this.drops = s.drops ?? [];
    this.siteState = this.world.sites.map((_, i) => s.siteState[i] ?? { wood: 0, stone: 0, guardDay: 0, lordDownDay: 0 });
    this.nextFoundDay = s.nextFoundDay;
    this.loreSeen = s.loreSeen ?? [];
    this.sighted = s.sighted ?? [];
    this.townBag = s.townBag ?? [];
    // 浄化した崩れた大橋は渡れるまま。
    const bb = this.world.brokenBridge;
    if (bb && this.world.sites[bb.siteId]?.purified) this.world.repairBridge();
    // ---- 第5段階（第4段階の保存には無いので補う。設計書 §19） ----
    this.corpses = s.corpses ?? [];
    this.remains = s.remains ?? [];
    this.deeds = s.deeds ?? [];
    this.extraLore = s.extraLore ?? [];
    this.missingRest = s.missingRest ?? false;
    this.incoming = s.incoming ?? [];
    this.fallSeen = s.fallSeen ?? [];
    this.yearMarks = s.yearMarks ?? [];
    this.tipsSeen = (s.tipsSeen ?? []) as Tips.TipId[];
    this.tipsPending = (s.tipsPending ?? []) as Tips.TipId[];
    this.world.scorches = s.scorches ?? [];
    this.knight.corpse = null;
    for (const c of this.corpses) if (c.carrier != null) c.carrier = undefined;
    if (s.version === 3) this.addLog('（第5段階：死者は弔わなければ起き上がる。集落に墓地ができた。）', 'info');
    // 穢れの数（§20）：浄化済みの場所は 0、それ以外は歴史どおりの濃さ。骨は一度だけ置く。
    Miasma.initAll(this);
    if (!s.bonesPlaced) Miasma.placeBones(this);
    for (const st of this.settlements) Funeral.ensureGraveplot(this, st);
    this.world.riverMode = s.riverMode ?? 'normal';
    this.world.snowMul = this.weather === 'snow' ? 0.85 : 1;
    this.world.rebuildBaseNav();
    Funeral.updateBlight(this, false);
    this.world.groundDirty.length = 0;
    // ---- 第6段階（§26 H）：第5段階までの騎士は「生まれつき縛られた者」として、その世界の一生を続ける ----
    this.lifeOver = s.lifeOver ?? null;
    if (s.life) this.life = s.life;
    // 家に籠もったまま閉じられた：外に出して始める。
    if (this.knight.inside != null) Hero.unshelter(this);
    if (this.knight.rid == null || !this.resident(this.knight.rid)) {
      const r = Hero.createBound(this, this.home, 30, `${this.home.name}の聖堂に縛られた騎士。いつから縛られているのか、もう覚えていない。`);
      this.life = { lives: [r.id], flowDay: -99, peers: [], since: this.clock.day };
      this.addLog('（第6段階：あなたは、この世界に生まれた一人になった。騎士は生き方の一つ。）', 'info');
    }
  }

  persist(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save()));
    } catch {
      /* 保存できない環境では何もしない */
    }
  }
}

function encodeBits(a: Uint8Array): string {
  let s = '';
  for (let i = 0; i < a.length; i += 6) {
    let v = 0;
    for (let j = 0; j < 6; j++) if (a[i + j]) v |= 1 << j;
    s += String.fromCharCode(48 + v);
  }
  return s;
}
function decodeBits(s: string, out: Uint8Array): void {
  for (let i = 0; i < s.length; i++) {
    const v = s.charCodeAt(i) - 48;
    for (let j = 0; j < 6; j++) if (i * 6 + j < out.length) out[i * 6 + j] = (v >> j) & 1;
  }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SaveData;
    // 第4段階（3）の保存も読み込む（設計書 §19）。
    return s.version === 3 || s.version === 4 || s.version === 5 ? s : null;
  } catch {
    return null;
  }
}
