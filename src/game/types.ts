// ゲーム状態の型。保存される状態はすべてここにある型で表す。
import type { Job, ResidentLook, UndeadKind, AnimalKind } from '../art/pixels';

export type Resource = 'food' | 'wood' | 'stone' | 'iron';
export type Stock = Record<Resource, number>;

export type BuildingType =
  | 'chapel' | 'house' | 'storehouse' | 'well' | 'farm'
  | 'palisade' | 'palisade_gate' | 'stonewall' | 'stonewall_gate'
  | 'watchtower' | 'brazier' | 'noticeboard' | 'smithy' | 'graveplot';

export interface Building {
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  /** 回転（壁のみ）。ラジアン。 */
  rot: number;
  /** 足場の幅と奥行き（回転前）。 */
  w: number;
  d: number;
  variant: number;
  hp: number;
  maxHp: number;
  /** 0..1。1 で完成。 */
  progress: number;
  /** 資材を運び込み済みか。 */
  supplied: boolean;
  /** 壊れて使えない（大工が直すまで）。 */
  broken: boolean;
  /** 柵の輪の何番目か（壁のみ）。 */
  ring?: number;
  /** 畑の育ち具合 0..1。 */
  growth?: number;
  /** 中にいる住民。 */
  occupants: number[];
  /** 鍛冶場の段階（1..3）。 */
  tier?: number;
  /** 増築中（鍛冶場）。to は増築後の段階。 */
  upgrade?: { to: number; progress: number; supplied: boolean };
  doorX: number;
  doorY: number;
}

export type ResidentState =
  | 'idle' | 'walk' | 'work' | 'sleep' | 'inside' | 'flee' | 'fight' | 'eat' | 'leaving';

export interface LifeNote {
  day: number;
  text: string;
}

export interface Resident {
  id: number;
  name: string;
  sex: 'm' | 'f';
  /** 年齢（歳）。季節ごとに 1 増える。 */
  age: number;
  job: Job;
  look: ResidentLook;
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3;
  moving: boolean;
  anim: number;
  hp: number;
  satiety: number;
  energy: number;
  homeId: number | null;
  spouseId: number | null;
  parents: [number | null, number | null];
  children: number[];
  alive: boolean;
  deathDay?: number;
  deathCause?: string;
  origin: 'founder' | 'born' | 'wanderer';
  record: LifeNote[];
  /** いま中にいる建物。 */
  inside: number | null;
  state: ResidentState;
  /** 行動の目的。 */
  task: Task | null;
  path: number[];
  carrying: { res: Resource; amt: number } | null;
  postX: number | null;
  postY: number | null;
  cooldown: number;
  attackT: number;
  hurtT: number;
  sayText: string | null;
  sayT: number;
  thinkT: number;
  lastAte: number;
  /** 経路の一時記憶。 */
  pathFor?: string;
  pathFail?: number;
}

export type TaskKind = 'chop' | 'mine' | 'farm' | 'build' | 'hunt' | 'heal' | 'guard' | 'wander' | 'home' | 'eat' | 'flee' | 'pray' | 'sleep' | 'forge' | 'salvage';

export interface Task {
  kind: TaskKind;
  /** 0 = 向かっている、1 = 作業中、2 = 運んでいる。 */
  phase: number;
  t: number;
  /** 物の番号・建物 ID・動物 ID・住民 ID。 */
  targetId: number;
  x: number;
  y: number;
  /** 資材を払い済みか（建設・修理）。 */
  paid?: boolean;
}

export interface Undead {
  id: number;
  kind: UndeadKind;
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3;
  hp: number;
  maxHp: number;
  /** 骸骨兵の構え。0 で崩れる。 */
  guard: number;
  maxGuard: number;
  staggerT: number;
  attackT: number;
  /** 攻撃の予備動作中か。 */
  winding: boolean;
  cooldown: number;
  targetKind: 'none' | 'knight' | 'resident' | 'building';
  targetId: number;
  anim: number;
  moving: boolean;
  hurtT: number;
  siteId: number;
  burnT: number;
  /** 倒れてからの秒（0 は生きている）。 */
  deadT: number;
  /** 直進で追っていて詰まった時間。 */
  stuckT: number;
  /** 場所の番人（その場所の周りから離れない）。番人の場所 ID。 */
  leash?: number;
  /** 強さの倍率（祭壇の主は場所によって違う）。 */
  power?: number;
  /** 祭壇の主：配下を呼んだか。 */
  summoned?: boolean;
  /** 祭壇の主：なぎ払いの向き（予備動作の始めに決める）。 */
  sweepA?: number;
}

export interface Animal {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  dir: 0 | 1 | 2 | 3;
  hp: number;
  vx: number;
  vy: number;
  state: 'idle' | 'walk' | 'run' | 'down';
  t: number;
  anim: number;
  homeX: number;
  homeY: number;
}

export type KnightAction = 'none' | 'attack' | 'dodge' | 'hurt' | 'down' | 'stagger';

export interface Knight {
  x: number;
  y: number;
  /** 向き（ラジアン、ワールド座標）。 */
  facing: number;
  dir: 0 | 1 | 2 | 3;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  offhand: 'shield' | 'torch';
  action: KnightAction;
  actionT: number;
  /** 攻撃が当たったか（1 振りに 1 回）。 */
  hitDone: boolean;
  blocking: boolean;
  staminaDelay: number;
  invulnT: number;
  dodgeVx: number;
  dodgeVy: number;
  moving: boolean;
  anim: number;
  /** 倒れて聖堂で目覚めるのを待っている。 */
  dead: boolean;
  eatCd: number;
  healedDay: number;
  carrying: Partial<Stock>;
  /** 武具の段階。剣 0..2、鎧 0..2、盾 0..1。 */
  gear: Gear;
  /** 手を動かしている作業（漁る・祭壇を壊す）。動くと止まる。 */
  channel: Channel | null;
  /** 倒れた日と、昼に倒れたか（昼なら夕方に目覚める）。 */
  downDay: number;
  downByDay: boolean;
}

export interface Gear {
  sword: number;
  armor: number;
  shield: number;
}

export type GearSlot = keyof Gear;

export interface Channel {
  kind: 'salvage' | 'altar';
  /** 瓦礫の番号、または場所 ID。 */
  id: number;
  t: number;
  total: number;
}

/** 騎士が倒れた時に落とした物。 */
export interface Drop {
  id: number;
  x: number;
  y: number;
  res: Resource;
  amt: number;
}

/** 鍛冶屋が打っている物。 */
export interface ForgeOrder {
  slot: GearSlot;
  level: number;
  t: number;
  total: number;
}

/** 場所（墓所・廃村）ごとの、保存される状態。 */
export interface SiteState {
  /** 浄化した後、住民が回収できる資材。 */
  wood: number;
  stone: number;
  /** 番人を出した日（1 日に 1 度だけ出る）。 */
  guardDay: number;
  /** 祭壇の主を倒した日（その日のうちに祭壇を壊せる。翌日にはまた現れる）。 */
  lordDownDay: number;
}

/** 廃村の瓦礫（鉄が埋もれている）。 */
export interface Pile {
  siteId: number;
  x: number;
  y: number;
}

export type SiteKind = 'graveyard' | 'ruin';

export interface Site {
  id: number;
  kind: SiteKind;
  name: string;
  x: number;
  y: number;
  r: number;
  purified: boolean;
  altarX: number;
  altarY: number;
}

export type PropKind = 'tree' | 'rock' | 'bush' | 'stump' | 'gravestone' | 'ruin';

export interface Prop {
  kind: PropKind;
  variant: number;
  x: number;
  y: number;
  /** 当たり判定の半径。0 なら通れる。 */
  r: number;
  /** 採れる量。木と岩のみ。 */
  amount: number;
}

export interface LogEntry {
  day: number;
  time: string;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'death';
}

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow';

export interface Wanderer {
  name: string;
  sex: 'm' | 'f';
  age: number;
  job: Job;
  look: ResidentLook;
  story: string;
  x: number;
  y: number;
  leaveDay: number;
}
