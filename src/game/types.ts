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

export type TaskKind = 'chop' | 'mine' | 'farm' | 'build' | 'hunt' | 'heal' | 'guard' | 'wander' | 'home' | 'eat' | 'flee' | 'pray' | 'sleep';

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
