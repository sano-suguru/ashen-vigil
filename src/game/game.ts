// ゲーム全体の状態と、1 tick の進行。
import { Rng } from '../core/rng';
import { dist } from '../core/math';
import { World } from '../world/world';
import { FlowField } from '../world/nav';
import { RING_R, RING_SEGMENTS, SAVE_KEY } from './constants';
import { type Clock, isNight, dayLen, nightLen, clockText, seasonOf } from './time';
import type { Building, BuildingType, Resident, Undead, Animal, Knight, Stock, LogEntry, Weather, Wanderer, LifeNote, Resource, Drop, ForgeOrder, SiteState } from './types';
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
import { IRON_PER_PILE } from '../world/world';

export interface Fx {
  kind: 'slash' | 'spark' | 'blood' | 'dust' | 'text' | 'burn' | 'heal' | 'sweep';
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

export interface SaveData {
  version: 1;
  seed: number;
  clock: Clock;
  rng: number;
  nextId: number;
  props: number[];
  buildings: Building[];
  residents: Resident[];
  undead: Undead[];
  animals: Animal[];
  knight: Knight;
  stock: Stock;
  log: LogEntry[];
  chronicle: LogEntry[];
  weather: Weather;
  weatherDay: number;
  explored: string;
  priority: BuildingType | null;
  wanderer: Wanderer | null;
  sites: boolean[];
  fallen: boolean;
  raidsSurvived: number;
  nightSpawned: number;
  nightBudget: number;
  stats: { killed: number; deaths: number; births: number };
  // 第2段階（古い保存にはない）。
  piles?: number[];
  drops?: Drop[];
  forge?: ForgeOrder | null;
  siteState?: SiteState[];
}

export class Game {
  world: World;
  rng: Rng;
  clock: Clock = { day: 1, t: 0 };
  nextId = 1;
  buildings: Building[] = [];
  residents: Resident[] = [];
  undead: Undead[] = [];
  animals: Animal[] = [];
  knight: Knight;
  stock: Stock = { food: 18, wood: 16, stone: 6, iron: 0 };
  log: LogEntry[] = [];
  chronicle: LogEntry[] = [];
  weather: Weather = 'cloudy';
  weatherDay = 1;
  /** ミニマップの踏破（32 単位ごと）。 */
  explored: Uint8Array;
  priority: BuildingType | null = null;
  wanderer: Wanderer | null = null;
  fallen = false;
  raidsSurvived = 0;
  nightSpawned = 0;
  nightBudget = 0;
  stats = { killed: 0, deaths: 0, births: 0 };
  /** 瓦礫ごとの、残っている鉄。 */
  piles: number[] = [];
  /** 騎士が倒れて落とした物。 */
  drops: Drop[] = [];
  /** 鍛冶屋が打っている物。 */
  forge: ForgeOrder | null = null;
  /** 場所ごとの状態。 */
  siteState: SiteState[] = [];

  // ---- 保存しない一時的な状態 ----
  flow = new FlowField();
  flowDirty = true;
  flowTimer = 0;
  navDirty = true;
  fx: Fx[] = [];
  sfx: SfxEvent[] = [];
  /** 画面に出す通知（UI が拾う）。 */
  toasts: string[] = [];
  /** 新しい記録（UI が拾う）。 */
  newLog: LogEntry[] = [];
  shake = 0;
  lightning = 0;
  /** 騎士が倒れた直後などの演出用。 */
  banner: { text: string; sub: string; t: number } | null = null;
  /** 休息による早送り中。 */
  resting = false;

  constructor(seed: number, save?: SaveData) {
    this.world = new World(seed);
    this.rng = new Rng(seed ^ 0x5bd1e995);
    this.explored = new Uint8Array(96 * 48);
    this.knight = KnightSys.createKnight(this.world.vx, this.world.vy + 30);
    this.piles = this.world.piles.map(() => IRON_PER_PILE);
    this.siteState = this.world.sites.map(() => ({ wood: 0, stone: 0, guardDay: 0, lordDownDay: 0 }));
    if (save) this.load(save);
    else this.setupNew();
    this.navDirty = true;
  }

  id(): number {
    return this.nextId++;
  }

  get chapel(): Building | undefined {
    return this.buildings.find((b) => b.type === 'chapel');
  }

  get living(): Resident[] {
    return this.residents.filter((r) => r.alive);
  }

  get night(): boolean {
    return isNight(this.clock);
  }

  timeText(): string {
    return clockText(this.clock);
  }

  // ---- 新しい世界 ----

  private setupNew(): void {
    const { vx, vy } = this.world;
    const chapel = this.addBuilding('chapel', vx, vy - 45, 0, true);
    chapel.hp = Math.round(chapel.maxHp * 0.55);
    this.addBuilding('well', vx + 70, vy + 40, 0, true);
    this.addBuilding('noticeboard', vx - 62, vy + 20, 0, true);
    const house = this.addBuilding('house', vx - 100, vy + 82, 0, true);
    house.hp = Math.round(house.maxHp * 0.45);
    const farm = this.addBuilding('farm', vx + 110, vy + 118, 0, true);
    farm.growth = 0.35;

    // 生き残りの住民 4 人。
    const jobs: Job[] = ['priest', 'farmer', 'carpenter', 'gatherer'];
    const sexes: ('m' | 'f')[] = this.rng.chance(0.5) ? ['m', 'f', 'm', 'f'] : ['f', 'm', 'f', 'm'];
    const founders = jobs.map((job, i) => {
      const age = job === 'priest' ? this.rng.int(48, 58) : this.rng.int(19, 40);
      const r = this.makeResident(sexes[i], age, job, 'founder', vx + this.rng.range(-40, 40), vy + 40 + this.rng.range(-10, 20));
      return r;
    });
    // 二人は夫婦として始める。
    const [a, b] = [founders[1], founders[2]];
    if (a.sex !== b.sex) {
      a.spouseId = b.id;
      b.spouseId = a.id;
      this.note(a, `${b.name}と夫婦である。`);
      this.note(b, `${a.name}と夫婦である。`);
    }
    for (const r of founders) {
      this.note(r, '村が落ちた夜を生き延びた。');
      r.homeId = house.id;
    }

    this.addLog('聖堂の鐘が鳴る。生き残りは四人。日が沈むまでに備えを。', 'info', true);
    Wildlife.populate(this);
    this.rollWeather();
  }

  makeResident(sex: 'm' | 'f', age: number, job: Job, origin: Resident['origin'], x: number, y: number, name?: string): Resident {
    const used = new Set(this.residents.filter((r) => r.alive).map((r) => r.name));
    const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !used.has(n));
    const r: Resident = {
      id: this.id(),
      name: name ?? this.rng.pick(pool.length ? pool : sex === 'm' ? MALE_NAMES : FEMALE_NAMES),
      sex,
      age,
      job: age < 15 ? 'none' : job,
      look: {
        sex,
        age: age < 15 ? 'child' : age >= 55 ? 'elder' : 'adult',
        job: age < 15 ? 'none' : job,
        hair: this.rng.int(0, LOOK_COUNTS.hair - 1),
        skin: this.rng.int(0, LOOK_COUNTS.skin - 1),
        cloth: this.rng.int(0, LOOK_COUNTS.cloth - 1),
      },
      x, y, dir: 0, moving: false, anim: 0,
      hp: 100, satiety: 80, energy: 90,
      homeId: null, spouseId: null, parents: [null, null], children: [],
      alive: true, origin, record: [], inside: null,
      state: 'idle', task: null, path: [], carrying: null,
      postX: null, postY: null, cooldown: 0, attackT: 0, hurtT: 0,
      sayText: null, sayT: 0, thinkT: this.rng.range(0, 2), lastAte: 0,
    };
    this.residents.push(r);
    return r;
  }

  addBuilding(type: BuildingType, x: number, y: number, rot: number, done: boolean, ring?: number): Building {
    const def = BUILD_DEFS[type];
    const variant = type === 'house' ? this.rng.int(0, 3) : 0;
    const b: Building = {
      id: this.id(), type, x, y, rot, w: def.w, d: def.d, variant,
      hp: def.maxHp, maxHp: def.maxHp, progress: done ? 1 : 0, supplied: done, broken: false,
      ring, occupants: [], doorX: x, doorY: y + def.d / 2 + 6,
    };
    if (type === 'farm') b.growth = 0;
    if (isWall(type)) {
      b.doorX = x;
      b.doorY = y;
    }
    this.buildings.push(b);
    this.navDirty = true;
    this.flowDirty = true;
    return b;
  }

  removeBuilding(b: Building): void {
    this.buildings = this.buildings.filter((o) => o !== b);
    this.navDirty = true;
    this.flowDirty = true;
  }

  building(id: number | null): Building | undefined {
    return id == null ? undefined : this.buildings.find((b) => b.id === id);
  }
  resident(id: number | null): Resident | undefined {
    return id == null ? undefined : this.residents.find((r) => r.id === id);
  }

  ringPos(i: number): { x: number; y: number; rot: number } {
    const a = ((i + 0.5) / RING_SEGMENTS) * Math.PI * 2;
    return { x: this.world.vx + Math.cos(a) * RING_R, y: this.world.vy + Math.sin(a) * RING_R, rot: a + Math.PI / 2 };
  }

  // ---- 記録 ----

  addLog(text: string, kind: LogEntry['kind'] = 'info', chronicle = false): void {
    const e: LogEntry = { day: this.clock.day, time: this.timeText(), text, kind };
    this.log.push(e);
    if (this.log.length > 200) this.log.shift();
    this.newLog.push(e);
    if (chronicle) this.chronicle.push(e);
  }

  note(r: Resident, text: string): void {
    const n: LifeNote = { day: this.clock.day, text };
    r.record.push(n);
  }

  play(name: SfxName, x: number | null = null, y: number | null = null, volume?: number): void {
    if (this.resting && name !== 'bell_dusk') return;
    this.sfx.push({ name, x, y, volume });
  }

  addFx(f: Omit<Fx, 't'>): void {
    if (this.resting) return;
    this.fx.push({ ...f, t: 0 });
  }

  spawnUndead(kind: UndeadKind, x: number, y: number, siteId: number): Undead {
    return UndeadSys.spawn(this, kind, x, y, siteId);
  }

  addStock(res: Resource, amt: number): void {
    this.stock[res] = Math.max(0, this.stock[res] + amt);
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

    if (this.navDirty) {
      Village.rebuildNav(this);
      this.navDirty = false;
      this.flowDirty = true;
    }
    this.flowTimer -= dt;
    if (this.flowDirty && this.flowTimer <= 0) {
      UndeadSys.computeFlow(this);
      this.flowDirty = false;
      this.flowTimer = 0.8;
    }

    KnightSys.update(this, dt, input);
    Expedition.update(this);
    Village.update(this, dt);
    Residents.update(this, dt);
    UndeadSys.update(this, dt);
    Wildlife.update(this, dt);
    this.updateExplored();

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
    this.play('bell_dusk');
    this.addLog('日が沈む。門を閉ざし、灯りをともせ。', 'info');
    UndeadSys.beginNight(this);
    Residents.onDusk(this);
    KnightSys.onDusk(this);
    if (this.wanderer) {
      this.addLog(`流れ者の${this.wanderer.name}は、闇の中へ去っていった。`, 'bad');
      this.wanderer = null;
    }
  }

  private onDawn(): void {
    this.play('bell_dawn');
    const spawned = this.nightSpawned;
    const lost = UndeadSys.endNight(this);
    this.raidsSurvived++;
    this.addLog(`夜が明けた。${this.clock.day}日目の朝。${lost}`, 'good', true);
    KnightSys.onDawn(this);
    Village.onDawn(this);
    Expedition.trampleOutsideFarms(this, spawned);
    Residents.onDawn(this);
    if ((this.clock.day - 1) % 2 === 0) {
      // 季節の変わり目。
      Residents.ageUp(this);
      const s = seasonOf(this.clock.day);
      const msg = ['春が来た。土が緩む。', '夏が来た。夜が短い。', '秋が来た。刈り入れの時だ。', '冬が来た。畑は凍り、夜が長くなる。'][s];
      this.addLog(msg, 'info', true);
    }
    this.rollWeather();
    Wildlife.populate(this);
  }

  rollWeather(): void {
    const s = seasonOf(this.clock.day);
    const r = this.rng.next();
    let w: Weather;
    if (s === 3) w = r < 0.45 ? 'snow' : r < 0.8 ? 'cloudy' : 'clear';
    else if (s === 1) w = r < 0.45 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.88 ? 'rain' : 'storm';
    else w = r < 0.3 ? 'clear' : r < 0.6 ? 'cloudy' : r < 0.87 ? 'rain' : 'storm';
    this.weather = w;
    this.weatherDay = this.clock.day;
  }

  private updateExplored(): void {
    const k = this.knight;
    const cx = Math.floor(k.x / 32), cy = Math.floor(k.y / 32);
    for (let dy = -6; dy <= 6; dy++)
      for (let dx = -6; dx <= 6; dx++) {
        if (dx * dx + dy * dy > 36) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= 96 || y >= 48) continue;
        this.explored[x + y * 96] = 1;
      }
  }

  /** 住民が全員死んだら陥落。 */
  checkFall(): void {
    if (this.fallen) return;
    if (this.living.length === 0) {
      this.fallen = true;
      this.addLog('最後の住民が息絶えた。村は陥落した。', 'death', true);
    }
  }

  /** 騎士が死んだまま聖堂も壊れていたら終わり。 */
  endByChapel(): void {
    if (this.fallen) return;
    this.fallen = true;
    this.addLog('聖堂は崩れ、騎士はもう目覚めない。村の灯は消えた。', 'death', true);
  }

  nearestStore(x: number, y: number): Building | undefined {
    let best: Building | undefined, bd = 1e9;
    for (const b of this.buildings) {
      if ((b.type !== 'storehouse' && b.type !== 'chapel') || b.progress < 1 || b.broken) continue;
      const d = dist(x, y, b.doorX, b.doorY);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---- 保存 ----

  save(): SaveData {
    return {
      version: 1,
      seed: this.world.seed,
      clock: { ...this.clock },
      rng: this.rng.state,
      nextId: this.nextId,
      props: this.world.props.map((p) => p.amount),
      buildings: this.buildings,
      residents: this.residents,
      undead: this.undead,
      animals: this.animals,
      knight: this.knight,
      stock: this.stock,
      log: this.log.slice(-80),
      chronicle: this.chronicle,
      weather: this.weather,
      weatherDay: this.weatherDay,
      explored: encodeBits(this.explored),
      priority: this.priority,
      wanderer: this.wanderer,
      sites: this.world.sites.map((s) => s.purified),
      fallen: this.fallen,
      raidsSurvived: this.raidsSurvived,
      nightSpawned: this.nightSpawned,
      nightBudget: this.nightBudget,
      stats: this.stats,
      piles: this.piles,
      drops: this.drops,
      forge: this.forge,
      siteState: this.siteState,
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
    this.world.rebuildBaseNav();
    this.buildings = s.buildings;
    this.residents = s.residents;
    this.undead = s.undead;
    this.animals = s.animals;
    this.knight = { ...KnightSys.createKnight(0, 0), ...s.knight };
    this.stock = s.stock;
    this.log = s.log;
    this.chronicle = s.chronicle;
    this.weather = s.weather;
    this.weatherDay = s.weatherDay;
    decodeBits(s.explored, this.explored);
    this.priority = s.priority;
    this.wanderer = s.wanderer;
    s.sites.forEach((p, i) => { if (this.world.sites[i]) this.world.sites[i].purified = p; });
    this.fallen = s.fallen;
    this.raidsSurvived = s.raidsSurvived;
    this.nightSpawned = s.nightSpawned;
    this.nightBudget = s.nightBudget;
    this.stats = s.stats;
    if (s.piles) s.piles.forEach((a, i) => { if (i < this.piles.length) this.piles[i] = a; });
    this.drops = s.drops ?? [];
    this.forge = s.forge ?? null;
    if (s.siteState) s.siteState.forEach((st, i) => { if (this.siteState[i]) this.siteState[i] = { ...this.siteState[i], ...st }; });
    this.knight.gear = { ...KnightSys.createKnight(0, 0).gear, ...this.knight.gear };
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
    return s.version === 1 ? s : null;
  } catch {
    return null;
  }
}
